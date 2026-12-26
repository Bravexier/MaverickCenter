// Le bestiaire dans un vrai navigateur (aide-navigateur.mjs) : la liste des monstres, les attributs moyens et le butin de chaque fiche montrent toutes leurs
// colonnes du téléphone au grand écran (décision R495) : un tableau là où il tient, sinon plusieurs rangs. En mode modification, ils défilent.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fichesDeMonstres } from '../../src/lib/bestiaire-fiches.mjs';
import { htmlDeFiche } from '../../src/lib/bestiaire-rendu.mjs';
import { defautsDUnePage, ouvrirLeSite, pagesConstruites } from './aide-navigateur.mjs';

const LISTE = '#monstres .btable';
const MOYENS = '.bregles__table';
const BUTINS = '.bbutin';
const LARGEURS = [320, 360, 390, 430, 480, 560, 640, 768, 900, 1024, 1121, 1180, 1280, 1366, 1440, 1536, 1920];
let site;
let fiches; // les pages de monstre qui ont un butin
before(async () => { site = await ouvrirLeSite(); fiches = pagesConstruites(/class="bbutin"/); });
after(() => site?.fermer());

async function ouvrir(t, adresse, options) {
  const { page, erreurs } = await site.page(t, options);
  await page.goto(adresse);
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
const formes = (page, tableaux) => page.locator(tableaux).evaluateAll((tables) => [...new Set(tables.map((table) => (getComputedStyle(table.tBodies[0]).display === 'table-row-group' ? 'tableau' : 'rangs')))].sort());

/** Pose dans une même page, l'un sous l'autre, les butins différents de toutes les fiches ; chacun a pour id la page d'où il vient. */
async function rassemblerLesButins(page) {
  await page.goto(fiches[0]);
  await page.evaluate(async (adresses) => {
    const pages = await Promise.all(adresses.map(async (adresse) => new DOMParser().parseFromString(await (await fetch(adresse)).text(), 'text/html')));
    const vus = new Set();
    const butins = pages.flatMap((lue, i) => [...lue.querySelectorAll('.bbutin')].filter((table) => !vus.has(table.textContent) && vus.add(table.textContent)).map((table) => {
      table.id = adresses[i];
      return document.adoptNode(table.parentElement);
    }));
    document.querySelector('.bbutin').closest('.bcarte__section').replaceChildren(...butins);
    await document.fonts.ready;
  }, fiches);
}

for (const [nom, tableaux] of Object.entries({ 'la liste des monstres': LISTE, 'les attributs moyens': MOYENS })) {
  test(`R495 : ${nom}, du téléphone au grand écran, montre toutes ses colonnes, même avec un texte agrandi`, async (t) => {
    const { page, erreurs } = await ouvrir(t, '/bestiaire/');
    assert.deepEqual(await defautsAuxLargeurs(page, tableaux, [...LARGEURS.map((largeur) => [largeur, 100]), [390, 125], [1024, 125], [1280, 125], [1536, 150]]), {});
    assert.deepEqual(erreurs, []);
  });
}

test('R497 : sur le téléphone le plus étroit, un long mot d’un nom ou d’un type tient sur sa ligne dans la liste des monstres', async (t) => {
  const { page } = await ouvrir(t, '/bestiaire/', { largeur: 320 });
  assert.deepEqual(await page.locator(`${LISTE} tbody tr`).first().evaluate((ligne) => {
    const place = document.createRange();
    return [[ligne.cells[0].querySelector('a'), 'Tourbillonnant'], [ligne.cells[1], 'Crépusculaire']].map(([el, mot]) => {
      el.textContent = mot;
      place.selectNodeContents(el);
      return [mot, new Set([...place.getClientRects()].map(({ top }) => Math.round(top))).size];
    });
  }), [['Tourbillonnant', 1], ['Crépusculaire', 1]]);
});

test('R495 : le butin de chaque monstre, du téléphone au grand écran, montre ses trois catégories, même avec un texte agrandi', async (t) => {
  const { page, erreurs } = await site.page(t);
  await rassemblerLesButins(page);
  assert.deepEqual(await defautsAuxLargeurs(page, BUTINS, [...LARGEURS.map((largeur) => [largeur, 100]), [390, 125], [768, 150]]), {});
  assert.deepEqual(erreurs, []);
});

test('R495 : le butin tient aussi dans la fiche ouverte à côté de la liste', async (t) => {
  const { page, erreurs } = await ouvrir(t, '/bestiaire/');
  const liens = await page.locator(`${LISTE} .bligne__ouvrir`).evaluateAll((els) => els.map((a) => a.getAttribute('href')));
  await page.locator(`${LISTE} [href="${liens.find((lien) => fiches.includes(lien))}"]`).click();
  const butin = page.locator('.bcarte.est-ouverte .bbutin').first();
  await butin.waitFor();
  assert.deepEqual(await defautsAuxLargeurs(page, '.bcarte.est-ouverte .bbutin', [1121, 1180, 1280, 1366, 1536, 1920].map((largeur) => [largeur, 100])), {});
  assert.deepEqual(erreurs, []);
});

test('R495 : des noms plus longs que ceux d’aujourd’hui passent à la ligne sans rien couper ni recouvrir', async (t) => {
  const LONG = 'Phosphorescence crépusculaire';
  const largeurs = [[320, 100], [390, 100], [390, 125], [560, 100], [1024, 100], [1180, 100], [1280, 100], [1366, 100], [1536, 100]];
  const { page, erreurs } = await ouvrir(t, '/bestiaire/');
  await page.locator(LISTE).evaluate((table, long) => {
    const [nom, type, , , lieux] = table.tBodies[0].rows[0].cells;
    nom.querySelector('a').textContent = long;
    type.textContent = 'Phosphorescence';
    lieux.textContent = `${long}, ${long}`;
  }, LONG);
  assert.deepEqual(await defautsAuxLargeurs(page, LISTE, largeurs), {});
  // un butin d'essai, rendu comme sur le site, puis un mot écrit sur place dans un butin du site
  const butin = [{ rang: 1, score: '3-150', ennemi_simple: `${LONG} x 1`, mini_boss: `${LONG} x 2`, boss: `${LONG} x 4` }, { rang: 2, score: '151-300', ennemi_simple: 'Encre', mini_boss: null, boss: 'Encre x 2' }];
  const espece = { id: 'monstres/essai', nom: 'Essai', groupe: null, ep: '3', description: '', lieu: '', complement: '', lieux: [], blocs: [], butin };
  const [fiche] = fichesDeMonstres([{ id: espece.id, ancre: 'monstre-essai', nom: 'Essai', portrait: null, espece, carte: null, facettes: { espece: ['Essai'], ep: [3], lieu: [] }, tri: { espece: 'Essai', nom: 'Essai', ep: 3, lieu: null } }]);
  await page.goto(fiches[0]);
  await page.locator(BUTINS).first().evaluate((table, html) => {
    const essai = new DOMParser().parseFromString(html, 'text/html').querySelector('.bbutin').parentElement;
    table.parentElement.after(document.adoptNode(essai));
  }, htmlDeFiche(fiche, { logo: '/logo.webp' }));
  await page.locator('.bbutin td[data-categorie="boss"]').first().evaluate((el, long) => { el.textContent = long; }, LONG);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator(BUTINS).count(), 2);
  assert.deepEqual(await defautsAuxLargeurs(page, BUTINS, largeurs), {});
  assert.deepEqual(erreurs, []);
});

test('R495 : la largeur estimée d’un butin n’est jamais plus petite que la vraie, et la dépasse de peu ; sur un grand écran, chacun est un tableau', async (t) => {
  const { page } = await site.page(t, { largeur: 1280 });
  await rassemblerLesButins(page);
  assert.deepEqual(await formes(page, BUTINS), ['tableau']);
  const surplus = await page.locator(BUTINS).evaluateAll((tables) => tables.map((table) => {
    table.style.width = 'min-content';
    return [table.id, parseFloat(table.parentElement.style.getPropertyValue('--place')) - table.offsetWidth / 16];
  }));
  assert.deepEqual(surplus.filter(([, rem]) => !(rem >= 0 && rem <= 2)), []);
});

test('R495 : imprimés, la liste, les attributs moyens et le butin montrent toutes leurs colonnes ; en mode modification, ils restent des tableaux', async (t) => {
  for (const [adresse, tableaux] of [['/bestiaire/', `${LISTE}, ${MOYENS}`], [fiches[0], BUTINS]]) {
    const { page, erreurs } = await ouvrir(t, adresse);
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: 718, height: 1000 }); // une feuille A4 et ses marges
    assert.deepEqual(await defautsDUnePage(page, tableaux), [], adresse);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => document.body.classList.add('ed-mode'));
    for (const largeur of [390, 1280]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      assert.deepEqual(await formes(page, tableaux), ['tableau'], `${adresse} à ${largeur} px`);
    }
    assert.deepEqual(erreurs, []);
  }
});

test('R495 : sur un téléphone, la liste se trie et se filtre toujours, son en-tête reste en haut, et le retour d’une fiche remontre sa ligne', async (t) => {
  const { page, erreurs } = await ouvrir(t, '/bestiaire/', { largeur: 390, hauteur: 780 });
  assert.deepEqual(await formes(page, LISTE), ['rangs']);
  const noms = () => page.locator(`${LISTE} tbody tr:not([hidden]) .bligne__nom`).allTextContents();
  const avant = await noms();
  await page.locator(`${LISTE} thead button`).first().click();
  await page.locator(`${LISTE} thead button`).first().click();
  assert.notDeepEqual(await noms(), avant, 'triée dans l’autre sens');
  const cible = page.locator(`${LISTE} .bligne__ouvrir`).nth(40);
  const nom = await cible.textContent();
  await cible.click();
  await page.waitForURL(/\/bestiaire\/monstres\//);
  await page.goBack();
  const ligne = page.locator(`${LISTE} tr.est-montree`);
  await ligne.waitFor();
  assert.equal(await ligne.locator('.bligne__nom').textContent(), nom);
  const [entete, montree] = [await page.locator(`${LISTE} thead`).boundingBox(), await ligne.boundingBox()];
  assert.ok(entete.y >= 0 && entete.y + entete.height <= montree.y + 1, 'l’en-tête, en haut, ne couvre pas la ligne remontrée');
  assert.deepEqual(erreurs, []);
});
