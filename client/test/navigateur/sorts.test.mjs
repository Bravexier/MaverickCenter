// Les tableaux de sorts dans un vrai navigateur (aide-navigateur.mjs) : ceux de chaque magie montrent leurs six colonnes de la tablette au grand écran, les deux
// spécialisations côte à côte, sans défiler (décision R496) : un tableau là où il tient, sinon le Type sous le Nom, puis trois rangs. Un téléphone garde ses cartes ;
// imprimés ou en mode modification, ils restent des tableaux.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { defautsDUnePage, montrerTout, ouvrirLeSite, pagesConstruites } from './aide-navigateur.mjs';

const SORTS = '.sorts';
const GROUPES = '.sorts-communs, .specialisations'; // les tableaux d'un groupe changent de forme ensemble
const LARGEURS = [705, 768, 900, 930, 960, 1024, 1151, 1152, 1200, 1240, 1280, 1320, 1366, 1400, 1440, 1536, 1920];
let site;
let toutes; // la page du Potentiel Illimité, qui réunit les sorts de toutes les magies, un onglet chacune
let pages; // celle de chaque magie
before(async () => {
  site = await ouvrirLeSite();
  [toutes] = pagesConstruites(/class="autre-magie\b/);
  pages = pagesConstruites(/<table class="sorts\b/).filter((adresse) => adresse !== toutes);
});
after(() => site?.fermer());

async function ouvrir(t, adresse, options) {
  const { page, erreurs } = await site.page(t, options);
  await page.goto(adresse);
  await page.evaluate(() => document.fonts.ready);
  return { page, erreurs };
}
async function ouvrirToutesLesMagies(t, options) {
  const ouverte = await ouvrir(t, toutes, options);
  await montrerTout(ouverte.page, SORTS);
  return ouverte;
}
/** La ou les formes des tableaux de chaque groupe. */
const formes = (page) => page.locator(GROUPES).evaluateAll((groupes) => groupes.map((groupe) => [...new Set([...groupe.querySelectorAll('.sort__main')].map((ligne) => {
  const { display, gridTemplateAreas } = getComputedStyle(ligne);
  if (display === 'table-row') return 'tableau';
  if (getComputedStyle(ligne.closest('table').tHead).position === 'absolute') return 'cartes'; // l'en-tête est caché
  return gridTemplateAreas === 'none' ? 'deux rangs' : 'trois rangs';
}))].join(' et ')));
/** Les défauts vus à chaque largeur (`[largeur, texte en %]`), sous leur cas ; aucun : `{}`. Les détails d'un sort fermé sont cachés exprès. */
async function defautsAuxLargeurs(page, largeurs) {
  const defauts = {};
  for (const [largeur, texte] of largeurs) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate((taille) => {
      document.documentElement.style.fontSize = `${taille}%`;
      for (const detail of document.querySelectorAll('.sort__detail')) detail.toggleAttribute('data-cache', detail.hidden);
    }, texte);
    const vus = await defautsDUnePage(page, SORTS);
    const coteACote = await page.locator('.specialisations').evaluateAll((groupes) => groupes.every(({ children: [premiere, seconde] }) => {
      const [a, b] = [premiere, seconde].map((el) => el.getBoundingClientRect());
      return a.top === b.top && a.right < b.left;
    }));
    if (coteACote !== largeur >= 1152) vus.push(`les spécialisations ${coteACote ? '' : 'ne '}sont ${coteACote ? '' : 'pas '}côte à côte`);
    if (vus.length) defauts[`à ${largeur} px, texte à ${texte} %`] = vus;
  }
  return defauts;
}

test('R496 : les sorts de toutes les magies, de la tablette au grand écran, montrent leurs six colonnes sans défiler, même avec un texte agrandi', async (t) => {
  const { page, erreurs } = await ouvrirToutesLesMagies(t);
  assert.deepEqual(await defautsAuxLargeurs(page, [...LARGEURS.map((largeur) => [largeur, 100]), [900, 125], [1152, 125], [1280, 125], [900, 150], [1152, 150], [1366, 150]]), {});
  assert.deepEqual(erreurs, []);
});

test('R496 : la page de chaque magie montre ses deux spécialisations côte à côte, chaque sort en entier', async (t) => {
  const { page, erreurs } = await site.page(t);
  assert.ok(pages.length > 1);
  for (const adresse of pages) {
    await page.goto(adresse);
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(await defautsAuxLargeurs(page, [[1152, 100], [1280, 100], [1366, 100]]), {}, adresse);
  }
  assert.deepEqual(erreurs, []);
});

test('R496 : les tableaux d’un groupe ont toujours la même forme ; sur un grand écran, ce sont des tableaux, sur un téléphone, des cartes', async (t) => {
  const { page } = await ouvrirToutesLesMagies(t);
  const vues = new Set();
  for (const largeur of LARGEURS) {
    await page.setViewportSize({ width: largeur, height: 900 });
    for (const forme of await formes(page)) vues.add(forme);
  }
  assert.deepEqual([...vues].sort(), ['deux rangs', 'tableau', 'trois rangs']);
  for (const [largeur, forme] of [[1920, 'tableau'], [390, 'cartes']]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    assert.deepEqual([...new Set(await formes(page))], [forme], `à ${largeur} px`);
  }
});

test('R497 : sur un téléphone, une carte de sort et son détail se voient en entier, même sur le plus étroit ou avec un texte agrandi', async (t) => {
  const { page, erreurs } = await ouvrirToutesLesMagies(t);
  const defauts = {};
  for (const ouverts of [false, true]) {
    await page.locator('.sort__detail').evaluateAll((details, ouverts) => details.forEach((detail) => { detail.hidden = !ouverts; }), ouverts);
    for (const [largeur, texte] of [[320, 100], [340, 100], [360, 100], [390, 100], [430, 100], [700, 100], [360, 125], [390, 125]]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      await page.evaluate((taille) => { document.documentElement.style.fontSize = `${taille}%`; }, texte);
      const [cache, coupees] = await page.evaluate(() => {
        const place = document.createRange();
        return [Math.max(...[...document.querySelectorAll('.sorts-wrap')].map((cadre) => cadre.scrollWidth - cadre.clientWidth)),
          [...document.querySelectorAll('.sort__main > *')].filter((el) => { place.selectNodeContents(el); return place.getBoundingClientRect().right > el.getBoundingClientRect().right + 1; }).length];
      });
      if (cache || coupees) defauts[`${ouverts ? 'détails ouverts, ' : ''}à ${largeur} px, texte à ${texte} %`] = `${cache} px cachés à droite, ${coupees} cases débordent`;
    }
  }
  assert.deepEqual(defauts, {});
  assert.deepEqual(erreurs, []);
});

test('R496 : la place estimée d’un groupe de tableaux n’est jamais plus petite que la vraie, et la dépasse de peu', async (t) => {
  const { page } = await ouvrirToutesLesMagies(t);
  const estimees = await page.locator(GROUPES).evaluateAll((groupes) => groupes.map((groupe) => ({
    id: groupe.querySelector('.npm').id,
    coteACote: groupe.matches('.specialisations'),
    ...Object.fromEntries(['--place', '--place-cote', '--place-rangs'].map((nom) => [nom, parseFloat(groupe.style.getPropertyValue(nom))])),
  })));
  for (const largeur of [1100, 1400]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    for (const forme of ['table', 'grid']) {
      // la largeur (rem) sous laquelle le plus large d'un groupe ne descend pas, dans la forme imposée
      const vraies = await page.locator(GROUPES).evaluateAll((groupes, forme) => {
        for (const groupe of groupes) {
          for (const nom of ['--place', '--place-cote']) groupe.style.setProperty(nom, forme === 'table' ? '0rem' : '999rem');
          groupe.style.setProperty('--place-rangs', '0rem');
          for (const table of groupe.querySelectorAll('.sorts')) table.style.width = '1px';
        }
        return groupes.map((groupe) => Math.max(...[...groupe.querySelectorAll('.sorts')]
          .map((table) => (getComputedStyle(table).display === forme ? Math.max(table.offsetWidth, table.scrollWidth) / 16 : NaN))));
      }, forme);
      const surplus = estimees.map(({ id, coteACote, ...places }, i) => [id, places[forme === 'grid' ? '--place-rangs' : coteACote && largeur >= 1152 ? '--place-cote' : '--place'] - vraies[i]]);
      assert.deepEqual(surplus.filter(([, rem]) => !(rem >= 0 && rem <= 2)), [], `${forme} à ${largeur} px`);
    }
  }
});

test('R496 : un nom, une zone et des dégâts plus longs que ceux d’aujourd’hui se lisent en entier, sans rien recouvrir', async (t) => {
  const { page, erreurs } = await ouvrir(t, pages[0]);
  await page.locator(GROUPES).evaluateAll((groupes) => groupes.forEach((groupe) => {
    const [ligne] = groupe.querySelector('.sorts').tBodies[0].rows;
    ligne.querySelector('.sort__choisir').textContent = 'Phosphorescence crépusculaire';
    ligne.cells[4].textContent = 'Circonvolution';
    ligne.cells[5].textContent = 'Phosphorescence, incandescence';
  }));
  assert.deepEqual(await defautsAuxLargeurs(page, [705, 900, 1024, 1152, 1280, 1366, 1536, 1920].map((largeur) => [largeur, 100])), {});
  assert.deepEqual(erreurs, []);
});

test('R496 : un sort s’ouvre sous sa ligne, sur toute la largeur, sans déplacer les colonnes ; sans JavaScript, tous sont ouverts', async (t) => {
  const { page, erreurs } = await ouvrir(t, pages[0]);
  const colonnes = () => page.locator(`.specialisations ${SORTS}`).first().evaluate((table) => [...table.tHead.rows[0].cells, ...table.tBodies[0].rows[0].cells]
    .map((el) => { const { left, width } = el.getBoundingClientRect(); return [left, width].map(Math.round); }));
  // de combien chaque détail montré est moins large que le cadre de son tableau (px)
  const retraits = (ouverte) => ouverte.locator('.sort__detail').evaluateAll((details) => details.filter((detail) => detail.getClientRects().length)
    .map((detail) => Math.round(detail.closest('.sorts-wrap').getBoundingClientRect().width - detail.cells[0].getBoundingClientRect().width)));
  const { page: sansScript } = await ouvrir(t, pages[0], { javaScriptEnabled: false });
  const tous = Array(await page.locator('.sort__detail').count()).fill(0);
  for (const largeur of [900, 1152, 1280, 1920]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    const avant = await colonnes();
    const bouton = page.locator('.specialisations .sort__choisir').first();
    await bouton.click();
    assert.deepEqual(await colonnes(), avant, `à ${largeur} px`);
    assert.deepEqual(await retraits(page), [0], `à ${largeur} px`);
    await bouton.click();
    await sansScript.setViewportSize({ width: largeur, height: 900 });
    assert.deepEqual(await retraits(sansScript), tous, `sans JavaScript, à ${largeur} px`);
  }
  assert.deepEqual(erreurs, []);
});

test('R496 : imprimés ou en mode modification, les sorts restent des tableaux', async (t) => {
  const { page, erreurs } = await ouvrir(t, pages[0]);
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 718, height: 1000 }); // une feuille A4 et ses marges
  assert.deepEqual([...new Set(await formes(page))], ['tableau']);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => document.body.classList.add('ed-mode'));
  for (const largeur of [900, 1152, 1280]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    assert.deepEqual([...new Set(await formes(page))], ['tableau'], `à ${largeur} px`);
  }
  assert.deepEqual(erreurs, []);
});
