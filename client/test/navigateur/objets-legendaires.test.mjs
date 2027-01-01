// Le lore à écrire d'un objet légendaire, dans un vrai navigateur : une page sans lore dont la ligne est en attente (le site de dev la rend à la page) garde
// son invite et son bouton, sans le texte d'attente ; le lore écrit là est enregistré tel quel et se lit avant la prochaine mise à jour. Titre et paragraphe
// d'essai inventés ; la page est celle d'un des objets sans lore du site construit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { adresseDeLaPageEnBase } from '../../src/lib/adresses-db.mjs';
import { ouvrirBase } from '../../src/lib/donnees.mjs';
import { armesDOrigine } from '../../src/lib/objets-legendaires-db.mjs';
import { LORE_A_ECRIRE, pasDeLore } from '../../src/lib/objets-legendaires.mjs';
import { ouvrirLeSite } from './aide-navigateur.mjs';

let site;
let objet; // { id, adresse } ; absent : tous les objets du site construit ont leur lore

before(async () => {
  site = await ouvrirLeSite({
    edition: true,
    preparer: (db) => {
      const page = db.prepare('SELECT p.* FROM page p JOIN objet_legendaire o ON o.page_id = p.id ORDER BY p.id').all().find((p) => pasDeLore(p.corps_md));
      if (!page) return;
      objet = { id: page.id, adresse: adresseDeLaPageEnBase(db, page.id) };
      const lot = 'lot-d-essai';
      db.prepare("INSERT INTO modification_lot (id, fait_le, page_id, resume, nature) VALUES (?, '2026-01-01T00:00:00Z', ?, 'Page d’essai', 'saisie')").run(lot, page.id);
      db.prepare("INSERT INTO modification (lot_id, rang, table_nom, cle, operation, apres, etat) VALUES (?, 1, 'page', ?, 'inserer', ?, 'en_attente')")
        .run(lot, JSON.stringify({ id: page.id }), JSON.stringify(page));
    },
  });
});
after(() => site?.fermer());

/** La page de l'objet, une fois la surcouche des lignes en attente passée. */
async function ouvrir(t, niveau) {
  const { page, erreurs } = await site.page(t, { niveau });
  page.setDefaultTimeout(60_000); // le service prépare les listes de l'éditeur à la première page
  const enAttente = page.waitForResponse((r) => r.url().includes('/api/edition/en-attente/'));
  await page.goto(objet.adresse);
  await enAttente;
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  return { page, erreurs, invite: page.locator('.obj-lore__invite'), texte: page.locator('.obj-lore__texte') };
}

test('lore à écrire : l’invite reste, le texte écrit est enregistré seul, un Joueur le lit ensuite', async (t) => {
  if (!objet) return t.skip('aucun objet sans lore dans le site construit');
  const maitre = await ouvrir(t, 'createur');
  const ecrire = maitre.invite.getByRole('button');
  assert.equal((await maitre.texte.textContent()).includes(LORE_A_ECRIRE), false, 'le texte d’attente ne se montre pas');
  assert.equal(await maitre.invite.isVisible(), true, 'l’invite');
  await ecrire.waitFor();

  await ecrire.click();
  await maitre.page.locator('.obj-lore__texte[contenteditable="true"]').waitFor();
  await maitre.page.getByRole('button', { name: 'Titre de section' }).click();
  await maitre.page.keyboard.type('Titre d’essai');
  await maitre.page.keyboard.press('Enter');
  await maitre.page.keyboard.type('Paragraphe d’essai.');
  await maitre.page.locator('.ed-confirmer').click();
  await maitre.page.waitForFunction(() => !document.body.classList.contains('ed-mode'));
  const { lignes } = await (await maitre.page.request.get('/api/edition/en-attente/')).json();
  const ligne = lignes.find((l) => l.table === 'page' && l.cle.id === objet.id).ligne;
  assert.equal(ligne.corps_md.trim(), '## Titre d’essai\n\nParagraphe d’essai.');

  const joueur = await ouvrir(t, 'joueur');
  await joueur.texte.getByText('Paragraphe d’essai.').waitFor();
  assert.equal(await joueur.invite.isVisible(), false, 'plus d’invite');
  assert.deepEqual([...maitre.erreurs, ...joueur.erreurs], []);
});

test('arme d’origine : le tag de la case « Famille » et le dé suivent l’arme choisie', async (t) => {
  const db = ouvrirBase();
  const origine = db.prepare('SELECT page_id AS id FROM objet_legendaire WHERE arme_origine IS NOT NULL ORDER BY page_id').get();
  const familles = armesDOrigine(db);
  if (!origine || familles.length < 2) return t.skip('aucun objet à arme d’origine dans le site construit');
  const { page, erreurs } = await site.page(t, { niveau: 'createur' });
  await page.goto(adresseDeLaPageEnBase(db, origine.id));
  const tag = page.locator('[data-obj-famille] .obj-tag:visible');
  for (const famille of [familles.at(-1), familles[0]]) {
    await page.locator('[data-obj-arme]').selectOption(famille.armes[0].id);
    assert.equal(await tag.count(), 1, famille.id);
    assert.ok((await tag.getAttribute('href')).endsWith(`#famille-${famille.id}`), famille.id);
    assert.equal((await page.locator('[data-obj-de]').textContent()).trim(), famille.armes[0].de ?? '—', 'le dé seul, sans le bonus de l’arme');
  }
  assert.deepEqual(erreurs, []);
});
