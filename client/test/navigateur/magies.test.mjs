// La carte de /magies/ dans un vrai navigateur (aide-navigateur.mjs), à toute largeur, menu latéral ouvert ou réduit : sa légende (« Survolez une magie… ») se
// lit en entier (décision R492), sur une ligne là où elle tient, sinon sur deux, à la même taille de texte ; aucun nom n'est coupé en plein mot dans sa
// pastille (R493).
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
/** Les pastilles telles qu'on les lit : noms coupés en plein mot, noms qui sortent de leur pastille, pastilles à moins de 4 px l'une de l'autre, taille du texte (en px). */
const pastilles = (page) => page.evaluate(() => {
  const lues = [...document.querySelectorAll('.magies-orbite__noeud')].map((noeud) => {
    const texte = noeud.querySelector('.magies-orbite__nom').firstChild;
    const mots = [...texte.data.matchAll(/\p{L}+/gu)].map(({ 0: mot, index }) => {
      const plage = document.createRange();
      plage.setStart(texte, index);
      plage.setEnd(texte, index + mot.length);
      return [...plage.getClientRects()]; // un rectangle par ligne : un mot entier n'en a qu'une
    });
    return { nom: texte.data, mots, boite: noeud.getBoundingClientRect() };
  });
  const dehors = (a, b) => a.left < b.left - 0.5 || a.right > b.right + 0.5 || a.top < b.top - 0.5 || a.bottom > b.bottom + 0.5;
  const ecart = (a, b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
  return {
    coupes: lues.filter(({ mots }) => mots.some((lignes) => new Set(lignes.map(({ top }) => Math.round(top))).size > 1)).map(({ nom }) => nom),
    sortent: lues.filter(({ mots, boite }) => mots.flat().some((ligne) => dehors(ligne, boite))).map(({ nom }) => nom),
    serrees: lues.flatMap((a, i) => lues.slice(i + 1).filter((b) => ecart(a.boite, b.boite) < 4).map((b) => `${a.nom} et ${b.nom}`)),
    texte: parseFloat(getComputedStyle(document.querySelector('.magies-orbite__noeud')).fontSize),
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

test('R493 : aucun nom n’est coupé en plein mot dans les pastilles de la carte des magies, et aucune pastille n’en touche une autre', async (t) => {
  const { page, erreurs } = await site.page(t);
  const mesures = { // sous 961 px, la carte est sur deux colonnes, et le menu passe au-dessus de la page
    ouvert: [320, 333, 360, 390, 768, 960, 961, 980, 1024, 1060, 1100, 1173, 1200, 1269, 1280, 1536, 1920],
    réduit: [961, 997, 1060, 1093, 1130, 1280, 1536, 1920],
  };
  for (const [menu, largeurs] of Object.entries(mesures)) {
    await ouvrir(page, menu);
    const { texte: grand } = await pastilles(page);
    for (const largeur of largeurs) {
      await page.setViewportSize({ width: largeur, height: 900 });
      const cas = `à ${largeur} px, menu ${menu}`;
      const { texte, ...vue } = await pastilles(page);
      assert.deepEqual(vue, { coupes: [], sortent: [], serrees: [] }, cas);
      assert.ok(texte >= 12, `${cas}, texte de ${texte} px : aucun texte du site sous 12 px`);
      if ((largeur >= 360 && largeur < 961) || largeur >= 1280) assert.equal(texte, grand, `${cas}, le texte garde sa taille`);
    }
  }
  assert.deepEqual(erreurs, []);
});

test('R493 : un texte agrandi dans les réglages du navigateur ne fait pas se toucher les pastilles, ni se couper un nom sur la carte large', async (t) => {
  const { page, contexte, erreurs } = await site.page(t);
  const reglages = await contexte.newCDPSession(page);
  for (const taille of [20, 24]) { // 16 px par défaut : un texte à 125 et à 150 % ; les seuils en rem suivent
    await reglages.send('Page.setFontSizes', { fontSizes: { standard: taille } });
    await ouvrir(page, 'ouvert');
    for (const largeur of [320, 360, 390, 768, 1024, 1280, 1536, 1920]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      const { coupes, serrees } = await pastilles(page);
      assert.deepEqual(serrees, [], `à ${largeur} px, texte de ${taille} px`);
      if (largeur > 60 * taille) assert.deepEqual(coupes, [], `à ${largeur} px, texte de ${taille} px`);
    }
  }
  assert.deepEqual(erreurs, []);
});
