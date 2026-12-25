// La page Armures dans un vrai navigateur (aide-navigateur.mjs) : les deux tableaux de matériaux, côte à côte ou l'un sous l'autre, montrent toutes leurs
// colonnes, prix compris.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les matériaux choisis se lisent sur la page.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ouvrirLeSite } from './aide-navigateur.mjs';

const PAGE = '/ressources/armures/';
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
    // 692, 1012 et 1512 px : les fenêtres où les deux tableaux, côte à côte, ont le cadre le plus étroit
    for (const largeur of [320, 360, 390, 692, 768, 820, 1012, 1279, 1280, 1366, 1440, 1512, 1536, 1600, 1680, 1920, 2560]) {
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
