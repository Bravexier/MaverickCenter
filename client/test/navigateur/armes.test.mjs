// La page Armes dans un vrai navigateur (aide-navigateur.mjs) : le tableau « Armes élémentaires » (décision R485) et ceux des familles (R487) montrent toutes
// leurs colonnes et les effets de chaque arme, du téléphone au grand écran ; sous toutes leurs formes, un filtre cache les autres armes et une ligne ouvre sa
// fiche. En mode modification, les familles gardent leur tableau.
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

const FAMILLES = '.armes-tableaux > [id^="famille-"]';
/** Dans une famille, ce que la page cache exprès : une arme élémentaire repliée, les effets d'une arme qui n'en a pas, les colonnes du mode modification. */
const CACHEES = '.arme--elementaire:not(.est-depliee), .arme--elementaire:not(.est-depliee) + tr, .arme-suite:has(> .arme__effets > .vide:only-child), .ed-seul';

/** Toutes les familles l'une sous l'autre (un lecteur n'en voit qu'une) : une seule mesure par largeur. */
const montrerLesFamilles = (page) => page.locator(FAMILLES).evaluateAll((familles) => familles.forEach((f) => f.classList.add('is-active')));
async function ouvrirLesFamilles(t, options) {
  const { page, erreurs } = await site.page(t, options);
  await page.goto('/ressources/armes/');
  await montrerLesFamilles(page);
  return { page, erreurs };
}
const deplierLesElementaires = (page) => page.locator(`${FAMILLES} [data-arme-elementaire]`).evaluateAll((boutons) => boutons.forEach((b) => b.click()));
const vues = (page, selecteur) => page.locator(selecteur).evaluateAll((l) => l.filter((e) => e.getClientRects().length > 0).length);

test('R487 : du téléphone au grand écran, chaque famille montre toutes ses colonnes, armes élémentaires repliées ou dépliées', async (t) => {
  const { page, erreurs } = await ouvrirLesFamilles(t);
  for (const depliees of [false, true]) {
    if (depliees) await deplierLesElementaires(page);
    // la fenêtre la plus étroite de chaque forme du tableau (cartes, deux rangs, serré, large), puis les écrans courants
    for (const largeur of [320, 663, 807, 1271, 390, 768, 1024, 1280, 1366, 1403, 1440, 1536, 1920]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      const cas = `à ${largeur} px, armes élémentaires ${depliees ? 'dépliées' : 'repliées'}`;
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `${cas}, la page déborde de l’écran`);
      assert.deepEqual(await defautsDesListes(page, `${FAMILLES} table`, CACHEES), [], cas);
      assert.equal(await vues(page, `${FAMILLES} :is(${CACHEES})`), 0, `${cas} : ce qui est caché le reste`);
    }
  }
  assert.deepEqual(erreurs, []);
});

test('R487 : dans une famille, un contenu plus long que celui d’aujourd’hui, ou un texte agrandi par le lecteur, passe à la ligne sans rien couper ni recouvrir', async (t) => {
  const { page, erreurs } = await ouvrirLesFamilles(t);
  await deplierLesElementaires(page);
  const controler = async (type, origine, tailles) => {
    await page.locator(`${FAMILLES} tbody > tr.arme:first-child`).evaluateAll((lignes, [type, origine]) => lignes.forEach((ligne) => {
      ligne.querySelector('.arme__choisir').textContent = 'Arbalète à répétition de lapis-lazuli';
      ligne.querySelector('.arme__type').textContent = type;
      ligne.querySelector('.arme__origine').innerHTML = origine;
    }), [type, origine]);
    for (const [largeur, texte] of tailles) {
      await page.setViewportSize({ width: largeur, height: 900 });
      await page.evaluate((taille) => { document.documentElement.style.fontSize = `${taille}%`; }, texte);
      assert.deepEqual(await defautsDesListes(page, `${FAMILLES} table`, CACHEES), [], `à ${largeur} px, texte à ${texte} %`);
    }
  };
  // en tableau, une colonne garde au moins son mot le plus long ; sur deux rangs et en carte, sa largeur ne dépend plus de ses mots
  await controler('Arbalète de siège', 'Temple de l’Espace/<wbr>Temps', [[1920, 100], [1536, 100], [1271, 100], [807, 100]]);
  await controler('Arbalète de siège des profondeurs', 'Temple de l’Espace/Temps des Profondeurs', [[663, 100], [320, 100], [1280, 125], [390, 125], [360, 150]]);
  assert.deepEqual(erreurs, []);
});

test('R487 : en cartes, sur deux rangs comme en tableau, le filtre Compétence, l’écu d’une arme élémentaire et le choix d’une arme marchent dans une famille', async (t) => {
  for (const largeur of [390, 1024, 1536]) {
    const { page, erreurs } = await ouvrirLesFamilles(t, { largeur, hauteur: 900 });
    // une arme sans la compétence choisie ne se voit plus, ni ses effets
    let filtrees = 0;
    for (const bouton of await page.locator('[data-armes-filtre] [data-competence]').all()) {
      await bouton.click();
      await montrerLesFamilles(page);
      assert.equal(await vues(page, `${FAMILLES} .est-filtree, ${FAMILLES} .est-filtree + .arme-suite`), 0, `à ${largeur} px, filtre « ${await bouton.textContent()} »`);
      filtrees += await page.locator(`${FAMILLES}:not(.est-filtree) tr.est-filtree`).count();
      await bouton.click();
    }
    assert.ok(filtrees > 0, `à ${largeur} px : le filtre cache des armes dans une famille qui en garde`);
    // l'écu montre les deux lignes de son arme élémentaire, seules
    const elementaires = `${FAMILLES} .arme--elementaire, ${FAMILLES} .arme-suite--elementaire`;
    await montrerLesFamilles(page);
    assert.equal(await vues(page, elementaires), 0, `à ${largeur} px : repliées au départ`);
    await page.locator(`${FAMILLES} [data-arme-elementaire]`).first().click();
    assert.equal(await vues(page, elementaires), 2, `à ${largeur} px : l’arme élémentaire et ses effets`);
    // un clic sur les effets choisit l'arme et ouvre sa fiche ; sur deux rangs ou en carte, son liseré (une ombre de la ligne) s'arrête avant son nom
    const arme = page.locator(`${FAMILLES} .arme--elementaire.est-depliee`);
    await page.locator(`${FAMILLES} .arme--elementaire.est-depliee + tr .arme__effets`).click();
    assert.ok(await arme.evaluate((l) => l.classList.contains('est-choisie')), `à ${largeur} px : l’arme choisie`);
    assert.equal(await page.locator('#arme-fiche-titre').textContent(), await arme.locator('.arme__choisir').textContent());
    const [forme, lisere, nom] = await arme.evaluate((l) => [
      getComputedStyle(l).display,
      Math.max(0, ...[...getComputedStyle(l).boxShadow.matchAll(/ (\d+)px 0px 0px 0px inset/g)].map((m) => Number(m[1]))),
      l.querySelector('.arme__choisir').getBoundingClientRect().left - l.getBoundingClientRect().left,
    ]);
    assert.equal(forme, largeur === 1536 ? 'table-row' : 'grid', `à ${largeur} px`);
    if (forme === 'grid') assert.ok(lisere > 0 && lisere < nom, `à ${largeur} px : un liseré de ${lisere} px, le nom à ${nom} px`);
    assert.deepEqual(erreurs, []);
  }
});

test('R487 : imprimée sur deux rangs ou en cartes, une valeur que rien d’autre ne nomme porte le nom de sa colonne ; en mode modification, les familles gardent leur tableau', async (t) => {
  const { page, erreurs } = await ouvrirLesFamilles(t);
  const formes = () => page.locator(`${FAMILLES} tr.arme:not(.arme--elementaire) > td[data-label]`).evaluateAll((l) => [...new Set(l.map((e) => `${getComputedStyle(e.parentElement).display}, ${getComputedStyle(e, '::before').content === 'none' ? 'sans' : 'avec'} nom`))]);
  // à l'écran, l'en-tête des deux rangs suffit ; à l'impression, il ne se répète pas d'une page à l'autre
  const attendues = async (cas, attendu) => {
    for (const [largeur, forme] of attendu) {
      await page.setViewportSize({ width: largeur, height: 900 });
      assert.deepEqual(await formes(), [forme], `${cas}, à ${largeur} px`);
    }
  };
  await attendues('à l’écran', [[390, 'grid, avec nom'], [768, 'grid, sans nom'], [1920, 'table-row, sans nom']]);
  await page.emulateMedia({ media: 'print' });
  await attendues('imprimée', [[390, 'grid, avec nom'], [718, 'grid, avec nom'], [1100, 'table-row, sans nom']]);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => document.body.classList.add('ed-mode'));
  await attendues('en mode modification', [[390, 'table-row, sans nom'], [1280, 'table-row, sans nom'], [1920, 'table-row, sans nom']]);
  assert.deepEqual(erreurs, []);
});
