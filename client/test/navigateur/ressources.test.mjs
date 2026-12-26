// Les pages Accessoires, Composants et Objets à la ceinture dans un vrai navigateur (aide-navigateur.mjs) : leurs tableaux montrent toutes leurs colonnes du
// téléphone au grand écran (décision R494) : un tableau là où il tient, sinon chaque ligne sur plusieurs rangs. En mode modification, ils défilent.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { defautsDUnePage, lignesDUnMot, montrerTout, ouvrirLeSite } from './aide-navigateur.mjs';

/** Par page, ses tableaux (R494), et ses noms et ses prix, qu'un contenu à venir peut allonger. */
const PAGES = {
  '/ressources/accessoires/': { tableaux: '.acc-effets .acc-table', noms: '.acc-choisir', prix: '.acc-effet__prix' },
  '/ressources/composants/': { tableaux: '.comp-table', noms: '.comp-nom', prix: '.comp-prix-case' },
  '/ressources/objets-a-la-ceinture/': { tableaux: '.ceint-table, .batons-table', noms: '.ceint-nom, .baton__nom', prix: '.ceint-prix, .baton-niv' },
};
const LARGEURS = [320, 360, 390, 430, 480, 640, 768, 820, 1024, 1180, 1280, 1366, 1440, 1536, 1680, 1920];
let site;
before(async () => { site = await ouvrirLeSite(); });
after(() => site?.fermer());

async function ouvrir(t, adresse, options) {
  const { page, erreurs } = await site.page(t, options);
  await page.goto(adresse);
  await montrerTout(page, PAGES[adresse].tableaux);
  await page.evaluate(() => document.fonts.ready);
  return { page, erreurs };
}
/** Les défauts vus à chaque largeur (`[largeur, texte en %]`), sous leur cas ; aucun : `{}`. */
async function defautsAuxLargeurs(page, tableaux, largeurs) {
  const defauts = {};
  for (const [largeur, texte] of largeurs) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate((taille) => { document.documentElement.style.fontSize = `${taille}%`; }, texte);
    const vus = await defautsDUnePage(page, tableaux);
    if (vus.length) defauts[`à ${largeur} px, texte à ${texte} %`] = vus;
  }
  return defauts;
}
/** Les formes des tableaux : `rangs`, ou `tableau`. */
const formes = (page, tableaux) => page.locator(tableaux).evaluateAll((tables) => [...new Set(tables.map((table) => (getComputedStyle(table.tBodies[0].rows[0]).display === 'grid' ? 'rangs' : 'tableau')))]);

for (const [adresse, { tableaux, noms, prix }] of Object.entries(PAGES)) {
  test(`R494 : ${adresse}, du téléphone au grand écran, montre toutes les colonnes de ses tableaux`, async (t) => {
    const { page, erreurs } = await ouvrir(t, adresse);
    assert.deepEqual(await defautsAuxLargeurs(page, tableaux, LARGEURS.map((largeur) => [largeur, 100])), {});
    assert.deepEqual(await formes(page, tableaux), ['tableau'], 'sur un grand écran, chacun est un tableau');
    assert.deepEqual(erreurs, []);
  });

  test(`R494 : ${adresse}, un nom ou un prix plus longs que ceux d’aujourd’hui, ou un texte agrandi par le lecteur, passent à la ligne sans rien couper ni recouvrir`, async (t) => {
    const { page, erreurs } = await ouvrir(t, adresse);
    await page.locator(tableaux).evaluateAll((tables, [noms, prix]) => tables.forEach((table) => {
      const ligne = table.tBodies[0].rows[0];
      ligne.querySelector(noms).textContent = 'Phosphorescence crépusculaire';
      for (const el of ligne.querySelectorAll(prix)) el.textContent = 'Sur commande uniquement';
    }), [noms, prix]);
    assert.deepEqual(await defautsAuxLargeurs(page, tableaux, [[320, 100], [390, 100], [390, 125], [640, 100], [1024, 100], [1280, 100], [1280, 125], [1536, 100]]), {});
    assert.deepEqual(erreurs, []);
  });

  test(`R494 : ${adresse}, imprimée, montre toutes ses colonnes ; en mode modification, ses tableaux restent des tableaux`, async (t) => {
    const { page, erreurs } = await ouvrir(t, adresse);
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: 718, height: 1000 }); // une feuille A4 et ses marges
    assert.deepEqual(await defautsDUnePage(page, tableaux), []);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => document.body.classList.add('ed-mode'));
    for (const largeur of [390, 1280]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      assert.deepEqual(await formes(page, tableaux), ['tableau'], `à ${largeur} px`);
    }
    assert.deepEqual(erreurs, []);
  });
}

test('R497 : sur un téléphone, un long nom de bois tient sur sa ligne dans le tableau des bâtons magiques', async (t) => {
  const { page } = await ouvrir(t, '/ressources/objets-a-la-ceinture/');
  for (const largeur of [320, 360, 390]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    assert.equal(await lignesDUnMot(page.locator('.batons-table .baton__nom').first(), 'Marronniers'), 1, `à ${largeur} px`);
  }
});

test('R494 : sur un téléphone, la recherche des composants cache toujours les autres lignes et un effet d’accessoire se choisit toujours', async (t) => {
  const composants = await site.page(t, { largeur: 390 });
  await composants.page.goto('/ressources/composants/#gemmes');
  const lignes = composants.page.locator('#gemmes tbody > tr');
  const nom = (await lignes.nth(1).locator('.comp-nom').textContent()).trim();
  await composants.page.fill('[data-composants-recherche]', nom);
  await lignes.nth(0).waitFor({ state: 'hidden' });
  assert.ok(await lignes.nth(1).isVisible(), 'la gemme cherchée reste');
  const accessoires = await site.page(t, { largeur: 390 });
  await accessoires.page.goto('/ressources/accessoires/');
  await montrerTout(accessoires.page, '#effets-attaque .acc-table');
  const effet = accessoires.page.locator('#effets-attaque tr[data-choix]').first();
  await effet.locator('.acc-choisir').click();
  assert.match(await effet.getAttribute('class'), /est-choisi/);
  assert.deepEqual([...composants.erreurs, ...accessoires.erreurs], []);
});
