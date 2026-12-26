// La page Armes dans un vrai navigateur (aide-navigateur.mjs) : le tableau « Armes élémentaires » (décision R485) montre toutes ses colonnes et les effets de
// chaque arme, du téléphone au grand écran ; sous toutes ses formes, son filtre par magie cache les autres armes et une ligne ouvre sa fiche.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les magies et les armes se lisent sur la page.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { defautsDesListes, ouvrirLeSite } from './aide-navigateur.mjs';

const TABLEAU = '#armes-elementaires';
const PAGE = `/ressources/armes/${TABLEAU}`;
let site;
before(async () => { site = await ouvrirLeSite(); });
after(() => site?.fermer());

test('du téléphone au grand écran, le tableau « Armes élémentaires » montre toutes ses colonnes et les effets de chaque arme', async (t) => {
  const { page, erreurs } = await site.page(t);
  await page.goto(PAGE);
  // la fenêtre la plus étroite de chaque forme du tableau (cartes, serré, puis deux marges), puis les écrans où la fiche est à côté de lui
  for (const largeur of [320, 663, 807, 1223, 1280, 1536, 1920]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `à ${largeur} px, la page déborde de l’écran`);
    assert.deepEqual(await defautsDesListes(page, `${TABLEAU} table`), [], `à ${largeur} px`);
  }
  assert.deepEqual(erreurs, []);
});

test('« Armes élémentaires » : un nom plus long que ceux d’aujourd’hui, ou un texte agrandi par le lecteur, passe à la ligne sans rien couper ni recouvrir', async (t) => {
  const { page, erreurs } = await site.page(t);
  await page.goto(PAGE);
  await page.locator(`${TABLEAU} tbody tr.arme`).first().evaluate((ligne) => {
    ligne.querySelector('.arme__choisir').textContent = 'Arbalète à répétition de lapis-lazuli';
    ligne.querySelector('.arme__type').textContent = 'Arbalète de siège des profondeurs';
  });
  for (const [largeur, texte] of [[1536, 100], [663, 100], [320, 100], [1280, 125], [360, 150]]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate((taille) => { document.documentElement.style.fontSize = `${taille}%`; }, texte);
    assert.deepEqual(await defautsDesListes(page, `${TABLEAU} table`), [], `à ${largeur} px, texte à ${texte} %`);
  }
  assert.deepEqual(erreurs, []);
});

test('en cartes comme en tableau, le filtre par magie ne laisse que ses armes, et un clic sur les effets d’une arme ouvre sa fiche', async (t) => {
  for (const largeur of [390, 1280]) {
    const { page, erreurs } = await site.page(t, { largeur, hauteur: 900 });
    await page.goto(PAGE);
    // la magie de chaque ligne affichée, une arme ou ses effets (la ligne qui la suit)
    const affichees = () => page.locator(`${TABLEAU} tbody tr`).evaluateAll((lignes) => lignes.filter((l) => l.getClientRects().length > 0)
      .map((l) => (l.matches('.arme-suite') ? l.previousElementSibling : l).dataset.cleMagie));
    const toutes = await affichees();
    const bouton = page.locator(`${TABLEAU} [data-armes-magie]`).nth(1);
    const magie = await bouton.getAttribute('data-armes-magie');
    await bouton.click();
    assert.deepEqual(await affichees(), toutes.filter((m) => m === magie), `à ${largeur} px : ses armes et leurs effets, seuls`);
    const arme = page.locator(`${TABLEAU} tbody tr.arme:visible`).first();
    await page.locator(`${TABLEAU} tbody tr.arme-suite:visible .arme__effets`).first().click();
    assert.ok(await arme.evaluate((l) => l.classList.contains('est-choisie')), `à ${largeur} px : l’arme choisie`);
    // le liseré d'une arme choisie (le choix, puis la magie : une ombre de la ligne en carte, de la case du nom en tableau) s'arrête avant son nom
    const [lisere, nom] = await arme.evaluate((l) => [
      Math.max(...[l, l.querySelector('.arme__nom')].flatMap((e) => [...getComputedStyle(e).boxShadow.matchAll(/ (\d+)px 0px 0px 0px inset/g)].map((m) => Number(m[1])))),
      l.querySelector('.arme__choisir').getBoundingClientRect().left - l.getBoundingClientRect().left,
    ]);
    assert.ok(lisere > 0 && lisere < nom, `à ${largeur} px : un liseré de ${lisere} px, le nom à ${nom} px`);
    assert.equal(await page.locator('#arme-fiche-titre').textContent(), await arme.locator('.arme__choisir').textContent());
    assert.deepEqual(erreurs, []);
  }
});
