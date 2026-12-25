// La page Armures dans un vrai navigateur (aide-navigateur.mjs) : les deux tableaux de matériaux, côte à côte ou l'un sous l'autre, et les listes d'armures montrent
// toutes leurs colonnes, prix compris.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les matériaux choisis se lisent sur la page.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { allongerLesListes, defautsDesListes, ouvrirLeSite } from './aide-navigateur.mjs';

const PAGE = '/ressources/armures/';
// 692, 1012 et 1512 px : les fenêtres où les deux tableaux, côte à côte, ont le cadre le plus étroit
const LARGEURS = [320, 360, 390, 692, 768, 820, 1012, 1279, 1280, 1366, 1440, 1512, 1536, 1600, 1680, 1920, 2560];
let site;
before(async () => { site = await ouvrirLeSite(); });
after(() => site?.fermer());

test('du téléphone au grand écran, armure choisie ou non : ni page qui déborde ni colonne coupée dans les tableaux de matériaux', async (t) => {
  const { page, erreurs } = await site.page(t);
  await page.goto(PAGE);
  // le nom le plus long de chaque tableau : la coche du choix l'allonge encore
  const [premier, second] = await page.locator('.armures-choix .tableau__defile').evaluateAll((l) => l.map((e) => [...e.querySelectorAll('tr.pmat')]
    .sort((a, b) => b.querySelector('.pmat__choisir').textContent.length - a.querySelector('.pmat__choisir').textContent.length)[0].dataset.materiau));
  for (const [cas, adresse, choisis] of [['sans choix', PAGE, 0], ['armure choisie', `${PAGE}?materiau1=${premier}&materiau2=${second}`, 2]]) {
    await page.goto(adresse);
    assert.equal(await page.locator('.armures-choix .est-choisie').count(), choisis, cas);
    for (const largeur of LARGEURS) {
      await page.setViewportSize({ width: largeur, height: 900 });
      const { deborde, coupes } = await page.evaluate(() => ({
        deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        coupes: [...document.querySelectorAll('.armures-choix .tableau__defile')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.closest('[id]').id),
      }));
      assert.equal(deborde, 0, `${cas}, à ${largeur} px, la page déborde de l’écran`);
      // en dessous de 360 px, le cadre d'un tableau défile (dernier recours, comme partout sur le site)
      if (largeur >= 360) assert.deepEqual(coupes, [], `${cas}, à ${largeur} px, un tableau dépasse de son cadre`);
    }
  }
  assert.deepEqual(erreurs, []);
});

test('du téléphone au grand écran, les listes d’armures montrent toutes leurs colonnes, prix compris ; en carte, une valeur porte le nom de la sienne', async (t) => {
  const { page, erreurs } = await site.page(t);
  await page.goto(PAGE);
  await page.locator('.armures-listes details').evaluateAll((l) => l.forEach((e) => { e.open = true; }));
  const etiquettes = () => page.locator('.armures-table--liste td[data-label]').evaluateAll((l) => l.map((e) => getComputedStyle(e, '::before').content !== 'none'));
  for (const largeur of LARGEURS) {
    await page.setViewportSize({ width: largeur, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `à ${largeur} px, la page déborde de l’écran`);
    assert.deepEqual(await defautsDesListes(page, '.armures-table--liste'), [], `à ${largeur} px`);
  }
  assert.ok((await etiquettes()).every((ecrite) => !ecrite), 'en tableau, l’en-tête suffit');
  await page.setViewportSize({ width: 390, height: 900 });
  const enCarte = await etiquettes();
  assert.ok(enCarte.length > 0 && enCarte.every(Boolean), 'sur un téléphone, le nom de la colonne devant sa valeur');
  // à l'impression, un tableau répète son en-tête d'une page à l'autre, pas les rangs : une valeur y porte alors le nom de sa colonne
  await page.emulateMedia({ media: 'print' });
  for (const largeur of [1100, 860, 700]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    const cases = await page.locator('.armures-table--liste td[data-label]').evaluateAll((l) => l.map((e) => [getComputedStyle(e.parentElement).display === 'grid', getComputedStyle(e, '::before').content !== 'none']));
    assert.ok(cases.every(([enRangs, nommee]) => enRangs === nommee), `imprimée à ${largeur} px`);
  }
  assert.deepEqual(erreurs, []);
});

test('listes d’armures : un contenu plus long que celui d’aujourd’hui, ou un texte agrandi par le lecteur, passe à la ligne sans rien couper ni recouvrir', async (t) => {
  const { page, erreurs } = await site.page(t);
  await page.goto(PAGE);
  await page.locator('.armures-listes details').evaluateAll((l) => l.forEach((e) => { e.open = true; }));
  await allongerLesListes(page);
  for (const [largeur, texte] of [[2560, 100], [1920, 100], [1366, 100], [1280, 100], [360, 100], [390, 125], [360, 150]]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate((taille) => { document.documentElement.style.fontSize = `${taille}%`; }, texte);
    assert.deepEqual(await defautsDesListes(page, '.armures-table--liste'), [], `à ${largeur} px, texte à ${texte} %`);
  }
  assert.deepEqual(erreurs, []);
});

test('en carte ou sur deux rangs, un clic n’importe où dans une ligne choisit l’armure, comme dans un tableau', async (t) => {
  for (const largeur of [390, 1366, 1920]) {
    const { page, erreurs } = await site.page(t, { largeur, hauteur: 900 });
    await page.goto(PAGE);
    await page.locator('.armures-listes details').evaluateAll((l) => l.forEach((e) => { e.open = true; }));
    const ligne = page.locator('tr.armure[data-m1]').nth(1);
    await ligne.locator('.armure__prix').click();
    assert.deepEqual(await page.locator('tr.armure.est-choisie').evaluateAll((l) => l.map((e) => e.id)), [await ligne.getAttribute('id')], `à ${largeur} px`);
    assert.deepEqual(erreurs, []);
  }
});
