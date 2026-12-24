// La fiche de personnage dans un vrai navigateur (aide-navigateur.mjs) : ce que les tests au faux DOM ne peuvent pas voir, du premier clic à la fiche rouverte.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : on compare la page à elle-même, avant et après un geste.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { REPONSES_SEULES } from '../../src/lib/dieux-seuls.mjs';
import { ouvrirLeSite } from './aide-navigateur.mjs';

const TELEPHONE = { largeur: 360, hauteur: 740, isMobile: true, hasTouch: true };
const NOM = '[data-champ="nom"]';

let site;
before(async () => { site = await ouvrirLeSite(); });
after(() => site?.fermer());

/** Une fiche de joueur vierge, ses règles chargées. */
async function ficheVierge(t, options) {
  const o = await site.page(t, options);
  await o.page.goto('/fiche/?nouvelle=joueur');
  await o.page.locator('#fiche-enregistrer:enabled').waitFor();
  await o.page.locator('#races button').first().waitFor({ state: 'attached' });
  return o;
}

/** Ouvre un menu de la fiche et clique son n-ième choix, à la souris ; rend le nom cliqué. */
async function choisir(page, menu, n = 0) {
  await page.locator(`#${menu} > summary`).click();
  const choix = page.locator(`#${menu} button[aria-pressed]:visible`).nth(n);
  const nom = (await choix.innerText()).trim();
  await choix.click();
  return nom;
}

/** Un personnage nommé, avec sa race, sa magie innée et sa classe ; rend les trois noms choisis. */
async function remplir(page, nom) {
  await page.locator(NOM).fill(nom);
  return [await choisir(page, 'choix-race'), await choisir(page, 'choix-magie-innee', 1), await choisir(page, 'choix-classe-1')];
}

async function enregistrer(page) {
  await page.locator('#fiche-enregistrer').click();
  await page.waitForURL(/[?&]id=/);
}

for (const [ecran, options] of [['un ordinateur', { largeur: 1280 }], ['une tablette', { largeur: 768, hauteur: 1024, hasTouch: true }], ['un téléphone', TELEPHONE]]) {
  test(`la fiche s’ouvre sans erreur sur ${ecran} ; chacun de ses onglets montre son seul panneau, sans que la page défile de côté`, async (t) => {
    const { page, erreurs } = await ficheVierge(t, options);
    const onglets = await page.locator('nav[data-onglets] a[href^="#zone-"]').evaluateAll((l) => l.map((a) => a.hash));
    assert.ok(onglets.length > 1, 'les onglets de la fiche');
    for (const cible of onglets) {
      await page.locator(`a[href="${cible}"]`).click();
      assert.deepEqual(await page.locator('.fiche-panneau:visible').evaluateAll((l) => l.map((z) => `#${z.id}`)), [cible]);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `${cible} déborde de l’écran`);
    }
    assert.deepEqual(erreurs, []);
  });
}

test('créer un personnage à la souris : le bandeau suit chaque choix ; enregistrée puis rouverte, la fiche est la même, et la liste la montre', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  const bandeau = page.locator('#zone-bandeau');
  const jauges = await page.locator('#attributs-barres').innerText();
  const choisis = await remplir(page, 'Essai du navigateur');
  for (const nom of ['Essai du navigateur', ...choisis]) assert.ok((await bandeau.innerText()).includes(nom), `${nom} dans le bandeau`);
  assert.notEqual(await page.locator('#attributs-barres').innerText(), jauges, 'les attributs sont recalculés');
  await enregistrer(page);
  const avant = await bandeau.innerText();
  await page.reload();
  await page.waitForFunction((champ) => document.querySelector(champ).value !== '', NOM);
  assert.equal(await bandeau.innerText(), avant);
  await page.locator('#fiche-retour').click();
  await page.waitForURL(/\/personnages\/$/);
  await page.getByText('Essai du navigateur').first().waitFor();
  assert.deepEqual(erreurs, []);
});

test('le métier se choisit au clavier sur un téléphone : la liste tient dans l’écran, Échap ne change rien, Entrée choisit et rend le focus', async (t) => {
  const { page, erreurs } = await ficheVierge(t, TELEPHONE);
  const metier = page.locator('#metiers');
  const bouton = page.locator(':has(> #metiers) > [aria-haspopup="listbox"]');
  const liste = page.locator('[role="listbox"]:visible');
  const aLeFocus = () => bouton.evaluate((b) => b === document.activeElement);
  await bouton.focus();
  await page.keyboard.press('Enter');
  const cadre = await liste.boundingBox();
  assert.ok(cadre.x >= 0 && cadre.y >= 0 && cadre.x + cadre.width <= TELEPHONE.largeur && cadre.y + cadre.height <= TELEPHONE.hauteur, `la liste sort de l’écran : ${JSON.stringify(cadre)}`);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  assert.deepEqual([await liste.count(), await metier.inputValue(), await aLeFocus()], [0, '', true]);
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  const vise = await page.evaluate(() => document.activeElement.textContent.trim());
  await page.keyboard.press('Enter');
  assert.notEqual(await metier.inputValue(), '');
  assert.deepEqual([await liste.count(), (await bouton.innerText()).trim(), await aLeFocus()], [0, vise, true]);
  assert.deepEqual(erreurs, []);
});

test('le classeur téléchargé, importé dans une fiche vierge, rend le même personnage', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  await remplir(page, 'Essai du classeur');
  await enregistrer(page);
  await page.locator('#fiche-telecharger-choix').click();
  const [fichier] = await Promise.all([page.waitForEvent('download'), page.locator('#fiche-telecharger').click()]);
  const autre = await ficheVierge(t);
  await autre.page.locator('#fiche-importer-choix').click();
  const [choix] = await Promise.all([autre.page.waitForEvent('filechooser'), autre.page.locator('#importer-choix .fiche-bouton-fichier').click()]);
  await choix.setFiles(await fichier.path());
  await autre.page.waitForFunction((champ) => document.querySelector(champ).value !== '', NOM);
  assert.equal(await autre.page.locator('#zone-bandeau').innerText(), await page.locator('#zone-bandeau').innerText());
  assert.deepEqual([...erreurs, ...autre.erreurs], []);
});

test('R474 : le cadre des notes grandit avec le texte, sans ascenseur ; enregistrées puis rouvertes, elles tiennent encore dans leur cadre', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  await remplir(page, 'Notes longues');
  const notes = page.locator('[data-champ="notes"]');
  const mesure = () => notes.evaluate((e) => ({ haut: e.offsetHeight, reste: e.scrollHeight - e.clientHeight }));
  const texte = Array.from({ length: 60 }, (_, i) => `ligne ${i + 1}`).join('\n');
  await page.locator('a[href="#zone-notes"]').click();
  const vide = await mesure();
  await notes.fill(texte);
  const plein = await mesure();
  assert.ok(plein.haut > vide.haut, `${vide.haut} px vide, ${plein.haut} px rempli`);
  assert.ok(plein.reste <= 1, `${plein.reste} px de texte caché`);
  await enregistrer(page);
  await page.goto(`${page.url().split('#')[0]}#etape-notes`);
  await page.reload();
  await page.locator('#fiche-enregistrer:enabled').waitFor();
  assert.equal(await notes.isVisible(), true, 'l’ancre d’un bloc de l’onglet « Notes » l’ouvre');
  assert.equal(await notes.inputValue(), texte);
  assert.ok((await mesure()).reste <= 1);
  assert.deepEqual(erreurs, []);
});

test('quitter une fiche modifiée demande confirmation ; une fois enregistrée, non', async (t) => {
  const { page } = await ficheVierge(t);
  const demandes = [];
  page.on('dialog', async (d) => { demandes.push(d.type()); await d.dismiss(); });
  await page.locator(NOM).fill('Essai du départ');
  const demande = page.waitForEvent('dialog');
  await page.locator('#fiche-retour').click({ noWaitAfter: true });
  await demande;
  assert.deepEqual([demandes, await page.locator(NOM).inputValue()], [['beforeunload'], 'Essai du départ']);
  await enregistrer(page);
  await page.locator('#fiche-retour').click();
  await page.waitForURL(/\/personnages\/$/);
  assert.equal(demandes.length, 1);
});

test('sans réseau, Enregistrer garde la saisie et le dit ; le réseau revenu, la fiche s’enregistre', async (t) => {
  const { page, contexte } = await ficheVierge(t);
  await page.locator(NOM).fill('Essai sans réseau');
  await contexte.setOffline(true);
  await page.locator('#fiche-enregistrer').click();
  await page.locator('#fiche-message[data-ton="erreur"]').waitFor();
  assert.ok(await page.locator('#fiche-indisponible').isVisible());
  assert.equal(await page.locator(NOM).inputValue(), 'Essai sans réseau');
  await contexte.setOffline(false);
  await enregistrer(page);
  await page.reload();
  await page.waitForFunction((champ) => document.querySelector(champ).value === 'Essai sans réseau', NOM);
});

test('R475 : « + » ajoute un dieu, « ✕ » le retire ; une réponse seule, parcourue au clavier, n’efface rien une fois dépassée ; choisie, elle reste seule', async (t) => {
  const { page, erreurs } = await ficheVierge(t, TELEPHONE);
  await remplir(page, 'Essai des dieux');
  const listes = page.locator('#dieux-choisis select:visible');
  const plus = page.locator('#dieux-choisis button[aria-label="Ajouter un dieu"]:visible');
  const choisis = () => listes.evaluateAll((l) => l.map((s) => s.value));
  const options = await listes.first().locator('option').evaluateAll((l) => l.map((o) => o.value).filter(Boolean));
  const [a, b] = options.filter((v) => !REPONSES_SEULES.includes(v));
  const [seule] = REPONSES_SEULES;
  await page.locator('a[href="#zone-identite"]').click();
  assert.equal(await plus.count(), 0, 'pas de « + » sans dieu choisi');
  await listes.first().selectOption(a);
  await plus.focus();
  await page.keyboard.press('Enter');
  assert.equal(await listes.nth(1).evaluate((e) => e === document.activeElement), true, 'la liste ajoutée a le focus');
  assert.equal(await listes.nth(1).locator(`option[value="${a}"]`).count(), 0, 'pas deux fois le même dieu');
  await listes.nth(1).selectOption(b);
  assert.deepEqual(await choisis(), [a, b]);
  await listes.nth(1).selectOption(seule);
  assert.deepEqual(await choisis(), [seule]);
  await listes.first().selectOption(b);   // le focus n'a pas quitté la ligne : la liste d'avant revient
  assert.deepEqual(await choisis(), [a, b]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'déborde de l’écran');
  await enregistrer(page);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#dieux-choisis select').length === 2);
  await page.locator('a[href="#zone-identite"]').click();
  assert.deepEqual(await choisis(), [a, b]);
  await page.locator('#dieux-choisis button[aria-label^="Retirer"]:visible').first().click();
  assert.deepEqual(await choisis(), [b]);
  await listes.first().selectOption(seule);
  await page.locator(NOM).focus();
  assert.deepEqual([await choisis(), await plus.count()], [[seule], 0]);
  assert.deepEqual(erreurs, []);
});
