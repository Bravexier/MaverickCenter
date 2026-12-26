// La page /magies/ dans un vrai navigateur (aide-navigateur.mjs) : la légende de la carte (« Survolez une magie… ») se lit en entier à toute largeur, menu
// latéral ouvert ou réduit (décision R492) : sur une ligne là où elle tient, sinon sur deux, à la même taille de texte.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ouvrirLeSite } from './aide-navigateur.mjs';

let site;
before(async () => { site = await ouvrirLeSite(); });
after(() => site?.fermer());

async function ouvrir(page, menu) {
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto('/magies/');
  if (menu === 'ouvert') return;
  await page.locator('[data-menu-reduire]').click();
  await page.locator('[data-menu-site][data-reduit="oui"]').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
}

/** La légende telle qu'on la lit : ses rangs, la taille de son texte, si une seule ligne lui suffirait, et de combien une partie sort de sa colonne. */
const legende = (page) => page.locator('.magies-legende').evaluate((el) => {
  const colonne = el.getBoundingClientRect();
  const parties = [...el.children].map((partie) => partie.getBoundingClientRect());
  const uneLigne = parties.reduce((total, { width }) => total + width, (parties.length - 1) * parseFloat(getComputedStyle(el).columnGap));
  return {
    rangs: new Set(parties.map(({ top }) => Math.round(top))).size,
    texte: getComputedStyle(el).fontSize,
    tient: uneLigne <= colonne.width,
    sort: Math.max(0, ...parties.map(({ left, right }) => Math.round(Math.max(right - colonne.right, colonne.left - left)))),
  };
});
const debord = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('R492 : la légende de la carte des magies se lit en entier, sur une ligne là où elle tient, sinon sur deux', async (t) => {
  const { page, erreurs } = await site.page(t);
  const rangs = {};
  for (const menu of ['ouvert', 'réduit']) {
    await ouvrir(page, menu);
    const { texte } = await legende(page);
    for (const largeur of [961, 1024, 1072, 1100, 1130, 1280, 1536, 1920]) { // sous 961 px, la carte n'a ni relations ni légende
      await page.setViewportSize({ width: largeur, height: 900 });
      const cas = `à ${largeur} px, menu ${menu}`;
      const { tient, ...vue } = await legende(page);
      assert.equal(await debord(page), 0, `${cas}, la page déborde de l’écran`);
      assert.deepEqual(vue, { rangs: tient ? 1 : 2, texte, sort: 0 }, cas);
      rangs[cas] = vue.rangs;
    }
  }
  assert.equal(rangs['à 1024 px, menu ouvert'], 2);
  assert.equal(rangs['à 1024 px, menu réduit'], 1);
  assert.equal(rangs['à 1280 px, menu ouvert'], 1);
  assert.deepEqual(erreurs, []);
});

test('R492 : un texte agrandi par le lecteur ne fait pas sortir la légende de sa colonne', async (t) => {
  const { page, erreurs } = await site.page(t);
  await ouvrir(page, 'ouvert');
  for (const largeur of [1280, 1024, 961]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    for (const taille of [125, 150, 200]) {
      await page.evaluate((pourcent) => { document.documentElement.style.fontSize = `${pourcent}%`; }, taille);
      assert.equal((await legende(page)).sort, 0, `à ${largeur} px, texte à ${taille} %`);
    }
  }
  assert.deepEqual(erreurs, []);
});
