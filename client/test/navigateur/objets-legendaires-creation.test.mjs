// Un Créateur crée une arme légendaire et la suit jusqu'à la fiche d'un autre compte (demande du propriétaire, 2027-01-01), dans un vrai navigateur, sur une
// base jetable : la liste, la page dessinée d'un objet pas encore construit, ses formes, ses magies et sa suppression. Noms et valeurs d'essai inventés.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { adresseDeLaPageEnBase } from '../../src/lib/adresses-db.mjs';
import { ouvrirLeSite } from './aide-navigateur.mjs';

const NOM = 'Lame d’essai inventée';
const FORME = 'Forme d’essai';
let site;
let verrouille; // l'adresse d'un objet construit dont le mot-clé est verrouillé, s'il y en a un
let adresse; // celle de l'objet créé

before(async () => {
  site = await ouvrirLeSite({
    edition: true,
    preparer: (db) => {
      const o = db.prepare(`SELECT p.id FROM objet_legendaire o JOIN page p ON p.id = o.page_id JOIN mot_cle m ON m.id = p.mot_cle_id
        WHERE m.verrou = 1 ORDER BY p.id LIMIT 1`).get();
      if (o) verrouille = adresseDeLaPageEnBase(db, o.id);
    },
  });
});
after(() => site?.fermer());

async function ouvrir(t, niveau = 'createur') {
  const { page, erreurs } = await site.page(t, { niveau, largeur: 1440, hauteur: 900 });
  page.setDefaultTimeout(30_000);
  page.on('dialog', (d) => d.accept());
  return { page, erreurs };
}

async function modifier(page) {
  await page.locator('.ed-crayon').click();
  await page.waitForFunction(() => document.body.classList.contains('ed-mode'));
}

const reponse = (page) => page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/edition\/$/.test(r.url()));

async function envoyer(page, geste) {
  const attente = reponse(page);
  await geste();
  const r = await attente;
  return { statut: r.status(), corps: await r.json() };
}

// au clavier : après le clic du crayon, son infobulle couvre le bouton « Enregistrer » tant que la souris n'a pas bougé
const enregistrer = (page) => envoyer(page, () => page.keyboard.press('Control+s'));
const dialogue = (page) => page.locator('dialog.ed-dialogue[open]');
const valider = (page) => envoyer(page, () => dialogue(page).locator('button[type="submit"]').click());

/** La première valeur non vide d'une liste déroulante. */
const premierChoix = (select) => select.evaluate((s) => [...s.options].find((o) => o.value)?.value);

const dansLaListe = (page) => page.locator('[data-obj-liste] [data-obj]', { hasText: NOM });
const forme = (page) => page.locator('[data-obj-fiche] .obj-forme', { hasText: FORME });

test('créer une arme : elle est aussitôt dans la liste, même après rechargement', async (t) => {
  const { page, erreurs } = await ouvrir(t);
  await page.goto('/objets-legendaires/');
  await modifier(page);
  await page.getByRole('button', { name: '+ Ajouter un objet légendaire' }).click();
  await dialogue(page).locator('[name="nom"]').fill(NOM);
  assert.match(await dialogue(page).innerText(), /famille d’armes et des dégâts/);
  const r = await valider(page);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  await dansLaListe(page).waitFor();
  await page.reload();
  await dansLaListe(page).waitFor();
  adresse = await dansLaListe(page).locator('a').getAttribute('href');
  assert.deepEqual(erreurs.filter((e) => !/404/.test(e)), []);
});

test('sa page, pas encore construite, se complète : champs, magies et forme', async (t) => {
  const { page } = await ouvrir(t);
  await page.goto(adresse);
  await page.locator('[data-obj-fiche]').waitFor();
  assert.equal(await page.locator('.obj-fiche__nom').innerText(), NOM);
  await modifier(page);
  const famille = page.locator('.obj-fiche__tete select[aria-label="Famille d’armes"]');
  await famille.selectOption(await premierChoix(famille));
  await page.locator('[data-obj-fiche] > .obj-faits [aria-label="Dégâts"]').fill('+7');
  const r = await enregistrer(page);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));

  await modifier(page);
  await page.getByRole('button', { name: 'Catégorie et magies' }).click();
  await dialogue(page).locator('input[type="checkbox"]').first().check();
  assert.equal((await valider(page)).statut, 200);
  await page.getByRole('button', { name: '+ Ajouter une forme' }).click();
  await dialogue(page).locator('[name="titre"]').fill(FORME);
  assert.equal((await valider(page)).statut, 200);
  await page.locator('[data-obj-fiche] .obj-forme').waitFor();
  await page.reload();
  await forme(page).waitFor();
  assert.equal(await page.locator('[data-obj-fiche] > .obj-faits [data-ed]', { hasText: '+7' }).count(), 1);
});

test('un autre compte la choisit sur sa fiche, sous sa famille, avec ses dégâts', async (t) => {
  const { page, erreurs } = await ouvrir(t, 'joueur');
  await page.goto('/fiche/');
  const arme = page.locator('#armes select[aria-label="Arme 1"]');
  await arme.locator('option', { hasText: NOM }).first().waitFor({ state: 'attached' });
  const valeur = await arme.evaluate((s, nom) => [...s.options].find((o) => o.textContent.includes(nom)).value, NOM);
  await arme.selectOption(valeur, { force: true });
  await page.waitForFunction(() => document.querySelector('#armes')?.textContent.includes('+7'));
  assert.deepEqual(erreurs, []);
});

test('sur une page construite : une forme ajoutée puis supprimée se voit aussitôt, les magies se retirent', async (t) => {
  const { page } = await ouvrir(t);
  await page.goto('/objets-legendaires/');
  await modifier(page);
  const blocs = page.locator('[data-obj-fiche] .obj-forme, [data-obj-fiche] .obj-phase');
  const avant = await blocs.count();
  await page.getByRole('button', { name: '+ Ajouter une forme' }).click();
  await dialogue(page).locator('[name="titre"]').fill(FORME);
  assert.equal((await valider(page)).statut, 200);
  // en mode modification, le titre de la forme est dans sa saisie
  await blocs.nth(avant).locator('[aria-label="Titre"]').waitFor();
  assert.equal(await blocs.nth(avant).locator('[aria-label="Titre"]').inputValue(), FORME);
  await page.reload();
  await forme(page).waitFor();
  await modifier(page);
  await blocs.nth(avant).getByRole('button', { name: 'Supprimer cette forme' }).click();
  const r = await enregistrer(page);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  await forme(page).waitFor({ state: 'detached' });
  assert.equal(await blocs.count(), avant);

  await modifier(page);
  await page.getByRole('button', { name: 'Catégorie et magies' }).click();
  for (const caseCochee of await dialogue(page).locator('input[type="checkbox"]:checked').all()) await caseCochee.uncheck();
  assert.equal((await valider(page)).statut, 200);
  await page.waitForFunction(() => document.querySelector('[data-obj-fiche]').dataset.objMagies === '[]');
});

test('un objet au mot-clé verrouillé ne se supprime pas : le message du service s’affiche', async (t) => {
  if (!verrouille) return t.skip('aucun objet au mot-clé verrouillé dans le contenu fourni');
  const { page } = await ouvrir(t);
  await page.goto(verrouille);
  await modifier(page);
  await page.getByRole('button', { name: 'Supprimer cet objet légendaire' }).click();
  const r = await enregistrer(page);
  assert.equal(r.statut, 409);
  await page.locator('.ed-annonce--erreur', { hasText: 'Non enregistré' }).waitFor();
});

test('supprimer l’objet créé : il quitte la liste', async (t) => {
  const { page } = await ouvrir(t);
  await page.goto(adresse);
  await page.locator('[data-obj-fiche]').waitFor();
  await modifier(page);
  await page.getByRole('button', { name: 'Supprimer cet objet légendaire' }).click();
  const r = await enregistrer(page);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  await page.getByText('Cet objet légendaire est supprimé.').waitFor();
  await page.goto('/objets-legendaires/');
  await page.locator('.ed-crayon').waitFor();
  await dansLaListe(page).waitFor({ state: 'detached' });
});
