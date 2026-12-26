// L'annonce du mode modification (« Non enregistré… ») dans un vrai navigateur (aide-navigateur.mjs) : sur un téléphone, debout ou couché, elle ne couvre ni
// le crayon, ni « Enregistrer », ni son propre « × » ; sur un grand écran, elle reste en bas à droite.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : le refus du service est simulé, avec un message d'essai.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ouvrirLeSite, pagesConstruites } from './aide-navigateur.mjs';

const MESSAGES = { court: 'Refus d’essai.', long: 'Une raison d’essai, assez longue pour remplir plusieurs lignes d’un petit écran. '.repeat(10).trim() };
const TELEPHONES = [[320, 568], [390, 844], [568, 320], [667, 375], [844, 390], [915, 412]];
let site;
before(async () => { site = await ouvrirLeSite({ edition: true }); });
after(() => site?.fermer());

/** Le mode modification de la page, une case changée, et le service qui refusera d'enregistrer avec `refus.texte`. */
async function ouvrirEnModification(t, adresse) {
  const { page } = await site.page(t, { niveau: 'createur', largeur: 390, hauteur: 844, hasTouch: true });
  page.setDefaultTimeout(60_000); // le service prépare les listes de l'éditeur à la première page
  const refus = { texte: '' };
  await page.route('**/api/edition/', (route) => (route.request().method() === 'POST'
    ? route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ erreur: refus.texte }) }) : route.continue()));
  await page.goto(adresse);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.ed-crayon').click();
  await page.waitForFunction(() => document.body.classList.contains('ed-mode'));
  await page.keyboard.press('Escape'); // sur un écran étroit, le menu du site s'est ouvert, à modifier lui aussi : il recouvre la page
  const saisie = page.locator('main :is(input.ed-saisie:not([type]), input.ed-saisie[type="text"], textarea.ed-saisie, [contenteditable="true"]):visible').first();
  await saisie.evaluate((el) => {
    if (el.isContentEditable) el.append(' (essai)'); else el.value += ' (essai)';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return { page, refus };
}

/** Ctrl+S, et l'annonce du refus. */
async function refuser(page, refus, texte) {
  refus.texte = texte;
  await page.locator('.ed-annonce').evaluateAll((l) => l.forEach((a) => { a.hidden = true; }));
  await page.keyboard.press('Control+s');
  await page.locator('.ed-annonce:visible', { hasText: texte.slice(0, 30) }).waitFor();
}

/** Ce qui ne reçoit pas l'appui en son centre, parmi le crayon, « Enregistrer » et le « × » de l'annonce. */
const couverts = (page) => page.evaluate(async () => {
  for (let image = 0; image < 3; image += 1) await new Promise(requestAnimationFrame);
  return ['.ed-crayon', '.ed-confirmer', '.ed-annonce button'].filter((selecteur) => {
    const bouton = document.querySelector(selecteur);
    const { x, y, width, height } = bouton.getBoundingClientRect();
    return document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button') !== bouton;
  });
});

for (const [nom, adresse] of [['des métiers', () => '/metiers/'], ['d’un événement de la chronologie', () => pagesConstruites(/class="[^"]*chrono--evenement/)[0]]]) {
  test(`R498 : mode modification, page ${nom} : sur un téléphone, debout ou couché, l’annonce laisse l’appui au crayon, à « Enregistrer » et à son « × »`, async (t) => {
    const { page, refus } = await ouvrirEnModification(t, adresse());
    const defauts = {};
    for (const [taille, texte] of Object.entries(MESSAGES)) {
      for (const [largeur, hauteur] of TELEPHONES) {
        await page.setViewportSize({ width: largeur, height: hauteur });
        await refuser(page, refus, texte);
        const vus = await couverts(page);
        if (vus.length) defauts[`${largeur}×${hauteur}, message ${taille}`] = vus;
      }
    }
    assert.deepEqual(defauts, {});
    // le « × » ferme toujours l'annonce
    await page.locator('.ed-annonce button').click();
    assert.equal(await page.locator('.ed-annonce').isVisible(), false);
  });
}

test('R498 : mode modification, grand écran : l’annonce reste en bas à droite de la fenêtre', async (t) => {
  const { page, refus } = await ouvrirEnModification(t, '/metiers/');
  for (const [largeur, hauteur] of [[768, 1024], [1280, 800], [1920, 1080]]) {
    await page.setViewportSize({ width: largeur, height: hauteur });
    for (const texte of Object.values(MESSAGES)) {
      await refuser(page, refus, texte);
      const ecarts = await page.locator('.ed-annonce').evaluate((a) => {
        const { right, bottom } = a.getBoundingClientRect();
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        return [Math.round(document.documentElement.clientWidth - right - rem), Math.round(document.documentElement.clientHeight - bottom - rem)];
      });
      assert.deepEqual(ecarts, [0, 0], `à ${largeur} px`);
    }
  }
});
