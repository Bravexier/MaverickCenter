// Les pages de race dans un vrai navigateur (aide-navigateur.mjs) : « Entre ses peuples », le tableau croisé des regards (en ligne, le peuple qui voit ; en
// colonne, le peuple vu : R12), montre chaque regard du téléphone au grand écran (décision R489) : un tableau là où il tient, sinon une fiche par peuple qui
// voit et une tuile par peuple vu. En mode modification, il garde son tableau, qui défile.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les races, leurs peuples et leurs regards se lisent sur les pages.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { defautsDesListes, ouvrirLeSite } from './aide-navigateur.mjs';

const MATRICE = '.regards__matrice';
const SANS_OBJET_EN_FICHES = 'thead > tr, .regards__soi'; // chaque tuile nomme le peuple vu ; un peuple ne se regarde pas lui-même
let site;
let races; // les pages de race qui ont un tableau croisé : { adresse, peuples }
before(async () => { site = await ouvrirLeSite(); races = await racesAuxPeuplesMultiples(); });
after(() => site?.fermer());

async function racesAuxPeuplesMultiples() {
  const lire = async (adresse) => (await fetch(`${site.adresse}${adresse}`)).text();
  const adresses = new Set([...(await lire('/races/')).matchAll(/href="(\/races\/[^"/#]+\/)"/g)].map((m) => m[1]));
  const matrices = await Promise.all([...adresses].map(async (adresse) => [adresse, /<table class="[^"]*regards__matrice[\s\S]*?<\/table>/.exec(await lire(adresse))?.[0]]));
  return matrices.filter(([, matrice]) => matrice).map(([adresse, matrice]) => ({ adresse, peuples: matrice.match(/<th scope="row"/g).length }));
}
/** Une race par nombre de peuples. */
const uneParNombre = () => [...new Map(races.map((race) => [race.peuples, race])).values()];
const ouvrir = async (page, adresse) => { await page.setViewportSize({ width: 1920, height: 900 }); await page.goto(adresse); };

/**
 * Les regards qu'un lecteur lit : pour chaque peuple qui voit, chaque peuple vu et son niveau. Le peuple vu se lit en tête de colonne, sinon dans sa tuile.
 * Un peuple ne se regarde pas lui-même : sa propre case ne dit rien.
 */
const regardsLus = (page) => page.locator(MATRICE).evaluate((table) => {
  const lu = (el) => (el.checkVisibility() ? el.textContent.trim() : 'n’est pas affiché');
  const dansLaTuile = (el) => { const { content } = getComputedStyle(el, '::before'); return content === 'none' ? 'n’est pas nommé' : JSON.parse(content); };
  const tetes = table.tHead.rows[0].cells;
  return [...table.tBodies[0].rows].map((ligne) => ({ [lu(ligne.cells[0])]: [...ligne.querySelectorAll('td:not(.regards__soi)')]
    .map((el) => `${tetes[el.cellIndex].checkVisibility() ? lu(tetes[el.cellIndex]) : dansLaTuile(el)} : ${lu(el)}`) }));
});

/** La forme du tableau croisé, et ce que son cadre cache encore, à faire défiler. */
const forme = (page) => page.locator(MATRICE).evaluate((table) => ({
  forme: getComputedStyle(table.rows[1]).display === 'grid' ? 'fiches' : 'tableau',
  cache: table.parentElement.scrollWidth - table.parentElement.clientWidth,
}));

test('R489 : du téléphone au grand écran, chaque race montre tous les regards entre ses peuples', async (t) => {
  const { page, erreurs } = await site.page(t);
  const vues = new Map();
  for (const { adresse, peuples } of races) {
    await ouvrir(page, adresse);
    const attendus = await regardsLus(page);
    // des téléphones, la fenêtre la plus étroite où tient le tableau de trois, quatre et cinq peuples, puis les écrans courants
    for (const largeur of [320, 390, 470, 566, 742, 768, 1024, 1280, 1536, 1920]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      const cas = `${adresse}, à ${largeur} px`;
      const vue = await forme(page);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `${cas}, la page déborde de l’écran`);
      assert.equal(vue.cache, 0, `${cas}, des colonnes restent cachées`);
      assert.deepEqual(await defautsDesListes(page, MATRICE, vue.forme === 'fiches' ? SANS_OBJET_EN_FICHES : undefined), [], cas);
      assert.deepEqual(await regardsLus(page), attendus, cas);
      vues.set(`${peuples} peuples, ${largeur} px`, vue.forme);
    }
  }
  // un tableau croisé de quatre peuples ne tient pas sur un téléphone ; aucun ne change de forme sur un grand écran
  assert.equal(vues.get('4 peuples, 390 px'), 'fiches');
  assert.deepEqual([...vues].filter(([cas, vue]) => /(1280|1536|1920) px$/.test(cas) && vue !== 'tableau'), []);
  assert.deepEqual(erreurs, []);
});

test('R489 : en fiches, un nom de peuple plus long que ceux d’aujourd’hui, ou un texte agrandi par le lecteur, passe à la ligne sans rien couper ni recouvrir', async (t) => {
  const { page, erreurs } = await site.page(t);
  for (const { adresse } of uneParNombre().filter((race) => race.peuples >= 4)) {
    await ouvrir(page, adresse);
    await page.locator(MATRICE).evaluate((table) => {
      const nom = 'Peuple Anticonstitutionnellement-Crépusculaire';
      table.tHead.rows[0].cells[1].textContent = nom;
      for (const ligne of table.tBodies[0].rows) if (!ligne.cells[1].matches('.regards__soi')) ligne.cells[1].dataset.label = nom;
      table.tBodies[0].rows[0].cells[0].textContent = nom;
    });
    for (const [largeur, texte] of [[390, 100], [320, 100], [390, 125], [360, 150]]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      await page.evaluate((taille) => { document.documentElement.style.fontSize = `${taille}%`; }, texte);
      const cas = `${adresse}, à ${largeur} px, texte à ${texte} %`;
      assert.deepEqual(await forme(page), { forme: 'fiches', cache: 0 }, cas);
      assert.deepEqual(await defautsDesListes(page, MATRICE, SANS_OBJET_EN_FICHES), [], cas);
    }
  }
  assert.deepEqual(erreurs, []);
});

test('R489 : sur papier, les regards se lisent tous ; en mode modification, le tableau croisé reste un tableau, qui défile sur un écran étroit', async (t) => {
  const { page, erreurs } = await site.page(t);
  for (const { adresse } of uneParNombre()) {
    await ouvrir(page, adresse);
    const attendus = await regardsLus(page);
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: 718, height: 1000 }); // une feuille A4 et ses marges
    assert.equal((await forme(page)).cache, 0, `${adresse}, imprimée`);
    assert.deepEqual(await regardsLus(page), attendus, `${adresse}, imprimée`);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => document.body.classList.add('ed-mode'));
    for (const largeur of [390, 1920]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      assert.equal((await forme(page)).forme, 'tableau', `${adresse}, à ${largeur} px, en mode modification`);
    }
  }
  assert.deepEqual(erreurs, []);
});
