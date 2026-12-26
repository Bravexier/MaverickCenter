// Ce que donne chaque magie (Choisir ses magies), le Mode Hyper, le Glossaire, les tableaux de dons des races et les métiers, dans un vrai navigateur
// (aide-navigateur.mjs) : ces tableaux montrent toutes leurs colonnes à toute largeur (décision R497) : un tableau là où il tient, sinon chaque ligne sur plusieurs
// rangs. Les métiers gardent leurs cartes sur un téléphone ; en mode modification, tous restent des tableaux.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { defautsDUnePage, lignesDUnMot, montrerTout, ouvrirLeSite, pagesConstruites } from './aide-navigateur.mjs';

const TABLEAUX = '.guide-table:has(.guide-magie--ligne), .guide-table--hyper, .glossaire-table, .race-tableau .race-table, .metiers-table';
const NOMS = '.guide-magie__nom, .guide-table--hyper th a, .glossaire-mot__nom, .race-tableau tbody th .texte, .race-tableau tbody th li, .metier__choisir';
const LARGEURS = [320, 360, 390, 430, 500, 540, 600, 705, 768, 900, 930, 960, 1024, 1100, 1180, 1280, 1440, 1920];
const METIERS = '/metiers/';
const GLOSSAIRE = '/regles/glossaire/';
let site;
let pages; // celles qui portent un de ces tableaux
before(async () => {
  site = await ouvrirLeSite();
  pages = pagesConstruites(/class="(?:guide-magie guide-magie--ligne|race-tableau)"|<table class="[^"]*\b(?:glossaire-table|metiers-table)\b/);
});
after(() => site?.fermer());

async function ouvrir(t, options) {
  const { page, erreurs } = await site.page(t, options);
  return { page, erreurs, async aller(adresse) { await page.goto(adresse); await montrerTout(page, TABLEAUX); await page.evaluate(() => document.fonts.ready); } };
}
/** Les défauts vus à chaque largeur (`[largeur, texte en %]`), sous leur cas ; aucun : `{}`. Une ligne repliée est cachée exprès ; un métier, en carte sur un téléphone. */
async function defautsAuxLargeurs(page, adresse, largeurs) {
  const defauts = {};
  for (const [largeur, texte] of largeurs) {
    if (adresse === METIERS && largeur < 705) continue;
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate((taille) => {
      document.documentElement.style.fontSize = `${taille}%`;
      for (const el of document.querySelectorAll('tbody, tbody > tr')) el.toggleAttribute('data-cache', el.hidden);
    }, texte);
    const vus = await defautsDUnePage(page, TABLEAUX);
    if (vus.length) defauts[`${adresse} à ${largeur} px, texte à ${texte} %`] = vus;
  }
  return defauts;
}
/** La forme de chaque tableau : `rangs`, `cartes` (l'en-tête est caché) ou `tableau`. */
const formes = (page) => page.locator(TABLEAUX).evaluateAll((tables) => tables.map((table) => {
  if (getComputedStyle(table.tHead).position === 'absolute') return 'cartes';
  return getComputedStyle(table.tHead.rows[0]).display === 'grid' ? 'rangs' : 'tableau';
}));

test('R497 : du téléphone au grand écran, chaque tableau montre toutes ses colonnes', async (t) => {
  const { page, erreurs, aller } = await ouvrir(t);
  assert.ok([METIERS, GLOSSAIRE].every((adresse) => pages.includes(adresse)) && pages.length >= 4, pages.join(', '));
  const defauts = {};
  for (const adresse of pages) {
    await aller(adresse);
    Object.assign(defauts, await defautsAuxLargeurs(page, adresse, LARGEURS.map((largeur) => [largeur, 100])));
    assert.deepEqual([...new Set(await formes(page))], ['tableau'], `${adresse} : sur un grand écran, chacun est un tableau`);
  }
  assert.deepEqual(defauts, {});
  await aller(METIERS);
  await page.setViewportSize({ width: 390, height: 900 });
  assert.deepEqual(await formes(page), ['cartes'], 'un téléphone garde les cartes des métiers');
  assert.deepEqual(erreurs, []);
});

test('R497 : un nom plus long que ceux d’aujourd’hui, ou un texte agrandi par le lecteur, passent à la ligne sans rien couper ni recouvrir', async (t) => {
  const { page, erreurs, aller } = await ouvrir(t);
  const defauts = {};
  for (const adresse of pages) {
    await aller(adresse);
    await page.locator(TABLEAUX).evaluateAll((tables, noms) => tables.forEach((table) => {
      table.querySelector(noms).textContent = 'Phosphorescence crépusculaire';
      const derniere = [...table.tBodies[0].rows[0].cells].at(-1);
      derniere.textContent = 'Affaiblissement supplémentaire';
    }), NOMS);
    Object.assign(defauts, await defautsAuxLargeurs(page, adresse, [[320, 100], [390, 100], [390, 125], [600, 100], [768, 125], [900, 100], [900, 125], [1024, 100], [1280, 125], [1440, 150]]));
  }
  assert.deepEqual(defauts, {});
  assert.deepEqual(erreurs, []);
});

test('R497 : sur un petit téléphone, un long mot d’un nom ou d’un type tient sur sa ligne dans le Glossaire', async (t) => {
  const { page, aller } = await ouvrir(t);
  await aller(GLOSSAIRE);
  for (const largeur of [320, 340, 360]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    assert.equal(await lignesDUnMot(page.locator('.glossaire-mot__nom').first(), 'Contournement'), 1, `un nom, à ${largeur} px`);
    assert.equal(await lignesDUnMot(page.locator('.glossaire-mot__categories').first(), 'Hurlements'), 1, `un type, à ${largeur} px`);
  }
});

test('R497 : « Initiative selon l’Agilité » montre toutes ses valeurs, chacune sous son Agilité, sur un petit téléphone ou avec un texte agrandi', async (t) => {
  const { page, erreurs } = await site.page(t);
  const tableau = '[aria-label="Initiative selon l’Agilité"] table';
  const [adresse] = pagesConstruites(/aria-label="Initiative selon l’Agilité"/);
  await page.goto(adresse);
  await montrerTout(page, tableau);
  await page.evaluate(() => document.fonts.ready);
  for (const [largeur, texte] of [[320, 100], [340, 100], [360, 150], [320, 150], [1280, 100]]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate((taille) => { document.documentElement.style.fontSize = `${taille}%`; }, texte);
    assert.deepEqual(await defautsDUnePage(page, tableau), [], `à ${largeur} px, texte à ${texte} %`);
  }
  // là où il n'était pas coupé, il reste un tableau : un téléphone courant comme un grand écran
  await page.evaluate(() => { document.documentElement.style.fontSize = '100%'; });
  for (const largeur of [390, 480, 1280]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    assert.equal(await page.locator(tableau).evaluate((table) => getComputedStyle(table.tBodies[0].rows[0]).display), 'table-row', `à ${largeur} px, un tableau`);
  }
  assert.deepEqual(erreurs, []);
});

test('R497 : imprimé, chaque tableau montre toutes ses colonnes', async (t) => {
  const { page, erreurs, aller } = await ouvrir(t);
  await page.emulateMedia({ media: 'print' });
  for (const adresse of pages) {
    await aller(adresse);
    assert.deepEqual(await defautsAuxLargeurs(page, adresse, [[718, 100]]), {}); // une feuille A4 et ses marges
  }
  assert.deepEqual(erreurs, []);
});

test('R497 : en mode modification, chacun reste un tableau ; un titre réécrit d’un tableau de dons suit dans les cases de sa colonne', async (t) => {
  const dev = await ouvrirLeSite({ edition: true });
  t.after(() => dev.fermer());
  const { page, erreurs } = await dev.page(t, { niveau: 'createur' });
  page.setDefaultTimeout(60_000); // le service prépare les listes de l'éditeur à la première page
  const crayon = page.locator('.ed-crayon');
  const enEdition = (attendu) => page.waitForFunction((voulu) => document.body.classList.contains('ed-mode') === voulu, attendu);
  const lesFormes = async () => [...new Set(await formes(page))];
  // une page par forme, chacune prenant plusieurs secondes au service : la règle, celle du gabarit commun, est la même pour toutes
  for (const adresse of [METIERS, pages.find((a) => a.startsWith('/races/')), pages.find((a) => a.startsWith('/regles/') && a !== GLOSSAIRE)].filter(Boolean)) {
    await page.setViewportSize({ width: adresse === METIERS ? 768 : 320, height: 900 });
    await page.goto(adresse);
    await montrerTout(page, TABLEAUX);
    assert.deepEqual(await lesFormes(), ['rangs'], adresse);
    await crayon.click();
    await enEdition(true);
    assert.deepEqual(await lesFormes(), ['tableau'], `${adresse}, en mode modification`);
    await page.keyboard.press('Escape'); // sur un écran étroit, le menu du site s'est ouvert, à modifier lui aussi : il recouvre la page
    const titre = page.locator('.race-tableau thead th').nth(1);
    const reecrit = await titre.count() > 0;
    if (reecrit) await titre.locator('.ed-saisie').fill('Titre réécrit');
    await (reecrit ? page.locator('.ed-confirmer') : crayon).click();
    await enEdition(false);
    assert.deepEqual(await lesFormes(), ['rangs'], `${adresse}, revenu en lecture`);
    if (!reecrit) continue;
    await page.locator('.ed-annonce', { hasText: 'Enregistré' }).waitFor();
    assert.deepEqual([...new Set(await page.locator('.race-tableau tbody td:nth-child(2)').evaluateAll((cases) => cases.map((c) => c.dataset.label)))], ['Titre réécrit'], adresse);
  }
  assert.deepEqual(erreurs, []);
});

test('R497 : la place estimée d’un tableau de dons suit la vraie de près, sans la dépasser d’un demi-rem', async (t) => {
  const { page, erreurs, aller } = await ouvrir(t);
  for (const adresse of pages) {
    await aller(adresse);
    const ecarts = await page.locator('.race-tableau .race-table').evaluateAll((tables) => tables.map((table) => {
      const cadre = table.parentElement;
      const estimee = parseFloat(cadre.style.getPropertyValue('--place'));
      cadre.style.cssText = 'container: none; width: 1px'; // aussi étroit que ses mots le permettent
      return estimee - table.offsetWidth / 16;
    }));
    assert.deepEqual(ecarts.filter((ecart) => !(ecart > -1 && ecart < 0.5)), [], adresse);
  }
  assert.deepEqual(erreurs, []);
});

test('R497 : sur une tablette, les métiers se trient toujours et une description s’ouvre sous sa ligne, sur toute la largeur ; sans JavaScript, toutes, comme les mots-clés du Glossaire', async (t) => {
  const { page, erreurs, aller } = await ouvrir(t, { largeur: 900 });
  await aller(METIERS);
  assert.deepEqual(await formes(page), ['rangs']);
  const noms = () => page.locator('.metier:not([hidden]) .metier__choisir').allTextContents();
  const avant = await noms();
  await page.locator('.metiers-tri').first().click();
  await page.locator('.metiers-tri').first().click();
  assert.deepEqual(await noms(), avant.toReversed());
  // de combien chaque ligne montrée est moins large que le cadre de son tableau (px)
  const retraits = (ouverte, lignes) => ouverte.locator(lignes).evaluateAll((vues) => [...new Set(vues.filter((ligne) => ligne.getClientRects().length)
    .map((ligne) => Math.round(ligne.closest('.tableau__defile, .tableau--defile').clientWidth - ligne.getBoundingClientRect().width)))]);
  await page.locator('.metier__choisir').first().click();
  assert.deepEqual(await retraits(page, '.metier__detail'), [0]);
  assert.equal(await page.locator('.metier__detail:visible').count(), 1);
  const sansScript = await ouvrir(t, { largeur: 900, javaScriptEnabled: false });
  await sansScript.page.goto(METIERS);
  assert.deepEqual(await retraits(sansScript.page, '.metier__detail'), [0]);
  assert.equal(await sansScript.page.locator('.metier__detail:visible').count(), avant.length);
  await sansScript.page.goto(GLOSSAIRE);
  for (const largeur of [390, 640, 700, 1024]) { // tous ses mots-clés, dont de plus longs que ceux de sa première page : il passe sur plusieurs rangs plus tôt
    await sansScript.page.setViewportSize({ width: largeur, height: 900 });
    assert.deepEqual([await formes(sansScript.page), await retraits(sansScript.page, '.glossaire-mot > tr')], [['rangs'], [0]], `le Glossaire sans JavaScript, à ${largeur} px`);
  }
  assert.equal(await sansScript.page.locator('.glossaire-mot:visible').count(), await sansScript.page.locator('.glossaire-mot').count());
  assert.deepEqual(erreurs, []);
});
