// La page Boucliers dans un vrai navigateur (aide-navigateur.mjs) : composer un bouclier amalgame (décision R481) au clavier et à la souris, le partager par son
// adresse, l'améliorer quand la fiche couvre la page (écran étroit) ; aucune colonne coupée à côté de la fiche.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les formes, les matériaux et la limite se lisent sur la page.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { allongerLesListes, defautsDesListes, ouvrirLeSite } from './aide-navigateur.mjs';

const PAGE = '/ressources/bouclier/';
let site;
before(async () => { site = await ouvrirLeSite(); });
after(() => site?.fermer());

/** La page, avec une forme de la plus grande classe : { page, erreurs, classe, limite }. */
async function pageDesBoucliers(t, options) {
  const o = await site.page(t, options);
  await o.page.goto(PAGE);
  const formes = await o.page.locator('tr.forme').evaluateAll((l) => l.map((e) => ({ id: e.dataset.forme, classe: Number(e.dataset.classe) })));
  const { id, classe } = formes.sort((a, b) => b.classe - a.classe)[0];
  const materiaux = await o.page.locator('tr.pmat').evaluateAll((l) => l.map((e) => e.dataset.materiau));
  const limite = Number(await o.page.locator('[data-composition]').getAttribute('data-differents-max'));
  return { ...o, forme: id, classe, materiaux, limite };
}

/** La composition affichée : [[identifiant, unités], …], et où se trouve le focus. */
const composition = (page) => page.locator('.pcompo__ligne').evaluateAll((l) => l.map((e) => [e.querySelector('select').value, Number(e.querySelector('strong').textContent)]));
const focus = (page) => page.evaluate(() => [document.activeElement.dataset.geste ?? null, document.activeElement.dataset.ligne ?? null]);

test('R481 : au clavier, la liste « Ajouter » choisit un matériau, que les flèches continuent de changer ; le compte reste celui de la classe', async (t) => {
  const { page, erreurs, forme, classe, materiaux } = await pageDesBoucliers(t);
  await page.goto(`${PAGE}?forme=${forme}&matiere=${materiaux[0]}`);
  assert.deepEqual(await composition(page), [[materiaux[0], classe]]);
  await page.locator('.pcompo__ajout').focus();
  await page.keyboard.press('ArrowDown');
  assert.deepEqual(await focus(page), ['materiau', '1'], 'le focus est sur la liste du matériau ajouté');
  const ajoute = (await composition(page))[1];
  await page.keyboard.press('ArrowDown');
  const ensuite = (await composition(page))[1];
  assert.notEqual(ensuite[0], ajoute[0], 'la flèche suivante change ce matériau, sans quitter sa liste');
  assert.deepEqual(await composition(page), [[materiaux[0], classe - 1], [ensuite[0], 1]]);
  assert.deepEqual(await focus(page), ['materiau', '1']);
  assert.deepEqual(erreurs, []);
});

test('R481 : au-delà des matériaux différents permis, la page dit d’en retirer un, et ne change rien ; ses unités et son adresse se rouvrent telles quelles', async (t) => {
  const { page, erreurs, forme, classe, materiaux, limite } = await pageDesBoucliers(t);
  await page.goto(`${PAGE}?forme=${forme}&matiere=${materiaux[0]}`);
  const cliquer = (cle) => page.locator(`tr.pmat[data-materiau="${cle}"] .pmat__choisir`).click();
  // d'un seul matériau, un clic en choisit un autre ; l'amalgame commence par « Ajouter », puis chaque clic y ajoute le sien
  await cliquer(materiaux[1]);
  assert.deepEqual(await composition(page), [[materiaux[1], classe]]);
  await cliquer(materiaux[0]);
  await page.locator('.pcompo__ajout').selectOption(materiaux[1]);
  for (const cle of materiaux.slice(2, limite)) await cliquer(cle);
  const pleine = await composition(page);
  assert.deepEqual(pleine.map(([cle]) => cle), materiaux.slice(0, limite));
  assert.equal(pleine.reduce((n, [, unites]) => n + unites, 0), classe);
  await cliquer(materiaux[limite]);
  assert.deepEqual(await composition(page), pleine, 'rien n’a changé');
  assert.notEqual(await page.locator('[data-annonce]').textContent(), '', 'la raison est annoncée');
  // l'adresse porte la composition : rouverte, la page montre la même
  await page.reload();
  assert.deepEqual(await composition(page), pleine);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'la page déborde de l’écran');
  assert.deepEqual(erreurs, []);
});

test('R481 : à égalité, le matériau des améliorations se choisit, et l’adresse le garde ; sans égalité, elle ne dit rien', async (t) => {
  const { page, erreurs, materiaux } = await pageDesBoucliers(t);
  // une forme de classe paire : deux matériaux à égalité
  const paire = await page.locator('tr.forme').evaluateAll((l) => ({ ...l.find((e) => Number(e.dataset.classe) % 2 === 0).dataset }));
  const moitie = Number(paire.classe) / 2;
  const [a, b] = materiaux;
  await page.goto(`${PAGE}?forme=${paire.forme}&matiere=${a}.${moitie}_${b}.${moitie}&amelioration-bouclier=2`);
  const renfort = page.locator('[data-geste="renfort"]');
  assert.equal(await renfort.inputValue(), a, 'le premier, sans choix');
  assert.doesNotMatch(page.url(), /renfort-bouclier/);
  const avec = async () => page.locator('[data-fiche="bouclier"]').innerText();
  const premier = await avec();
  await renfort.selectOption(b);
  assert.match(page.url(), /renfort-bouclier=/);
  const second = await avec();
  await page.reload();
  assert.equal(await renfort.inputValue(), b);
  assert.equal(await avec(), second);
  await renfort.selectOption(a);
  assert.doesNotMatch(page.url(), /renfort-bouclier/);
  assert.equal(await avec(), premier);
  assert.deepEqual(erreurs, []);
});

/** Les améliorations que propose la fiche ouverte : leurs niveaux, et le bouton de l'un d'eux. */
const niveauxDuPanneau = (page) => page.locator('[data-geste="amelioration"]').evaluateAll((l) => l.map((e) => e.dataset.niveau));
const niveauDuPanneau = (page, niveau) => page.locator(`[data-geste="amelioration"][data-niveau="${niveau}"]`);

test('sur un téléphone, l’amélioration se change dans la fiche ouverte, sans rien perdre de la composition ; l’adresse la garde', async (t) => {
  const { page, erreurs, forme, classe, materiaux } = await pageDesBoucliers(t, { largeur: 360, hauteur: 740, isMobile: true, hasTouch: true });
  await page.goto(`${PAGE}?forme=${forme}&matiere=${materiaux[0]}.${classe - 1}_${materiaux[1]}.1`);
  const etat = async () => ({ composition: await composition(page), fiche: await page.locator('[data-fiche="bouclier"]').innerText(), adresse: page.url() });
  const sans = await etat();
  const niveaux = await page.locator('tr.pamelioration').evaluateAll((l) => l.map((e) => e.dataset.niveau));
  assert.deepEqual(await niveauxDuPanneau(page), niveaux, 'les niveaux du tableau, que la fiche couvre');
  const dernier = niveaux.at(-1);
  await niveauDuPanneau(page, dernier).tap();
  const avec = await etat();
  assert.deepEqual(avec.composition, sans.composition);
  assert.notEqual(avec.fiche, sans.fiche);
  assert.equal(new URL(avec.adresse).searchParams.get('amelioration-bouclier'), dernier);
  assert.equal(await niveauDuPanneau(page, dernier).evaluate((b) => b === document.activeElement && b.getAttribute('aria-pressed') === 'true'), true, 'le bouton touché est pressé et garde le focus');
  await page.reload();
  assert.deepEqual(await etat(), avec);
  await niveauDuPanneau(page, 0).tap();
  assert.deepEqual(await etat(), sans);
  assert.deepEqual(erreurs, []);
});

test('fiche ouverte, du téléphone au grand écran : ni page qui déborde ni colonne coupée dans les tableaux de choix ; l’amélioration se choisit dans son tableau, ou dans la fiche qui le couvre', async (t) => {
  const { page, erreurs, forme, materiaux, limite } = await pageDesBoucliers(t);
  // un bouclier amalgame : le tableau des matériaux écrit aussi les unités de chacun
  await page.goto(`${PAGE}?forme=${forme}&matiere=${materiaux.slice(0, limite).map((cle) => `${cle}.1`).join('_')}`);
  assert.equal((await composition(page)).length, limite);
  for (const largeur of [320, 360, 390, 768, 1024, 1279, 1280, 1536, 1600, 1680, 1920]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    const { deborde, coupes, couvert } = await page.evaluate(() => {
      const ligne = document.querySelector('tr.pamelioration button');
      ligne.scrollIntoView({ block: 'center' });
      const { x, y, width, height } = ligne.getBoundingClientRect();
      return {
        deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        coupes: [...document.querySelectorAll('.armures-choix .tableau__defile')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.closest('[id]').id),
        couvert: document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button') !== ligne,
      };
    });
    assert.equal(deborde, 0, `à ${largeur} px, la page déborde de l’écran`);
    // en dessous de 360 px, le cadre d'un tableau défile (dernier recours, comme partout sur le site)
    if (largeur >= 360) assert.deepEqual(coupes, [], `à ${largeur} px, un tableau dépasse de son cadre`);
    assert.equal(await niveauDuPanneau(page, 1).isVisible(), couvert, `à ${largeur} px, tableau des améliorations ${couvert ? 'couvert' : 'visible'}`);
  }
  assert.deepEqual(erreurs, []);
});

test('la liste des boucliers montre toutes ses colonnes, prix compris, du téléphone au grand écran ; sur un téléphone, elle se trie et se choisit au doigt', async (t) => {
  const { page, erreurs } = await site.page(t, { hasTouch: true });
  await page.goto(PAGE);
  await page.locator('#liste-des-boucliers').evaluate((e) => { e.open = true; });
  for (const largeur of [2560, 1920, 1680, 1600, 1536, 1440, 1366, 1280, 1279, 1024, 768, 692, 390, 320, 360]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `à ${largeur} px, la page déborde de l’écran`);
    assert.deepEqual(await defautsDesListes(page, '#liste-des-boucliers table'), [], `à ${largeur} px`);
  }
  // à 360 px, chaque en-tête, assez haut pour un doigt, trie dans un sens puis dans l'autre, et le troisième appui rend l'ordre de la liste
  const ordre = () => page.locator('tr.bouclier').evaluateAll((l) => l.map((e) => e.id));
  const initial = await ordre();
  for (const colonne of await page.locator('#liste-des-boucliers th[data-tri]').all()) {
    assert.ok((await colonne.locator('.ptri').boundingBox()).height >= 24, `« ${await colonne.getAttribute('data-tri')} » : au moins 24 px sous le doigt`);
    const sens = [];
    for (let appui = 0; appui < 3; appui += 1) {
      await colonne.locator('.ptri').tap();
      sens.push(await colonne.getAttribute('aria-sort'));
    }
    assert.deepEqual([...sens.slice(0, 2), await ordre()], ['ascending', 'descending', initial], await colonne.getAttribute('data-tri'));
  }
  await page.locator('#liste-des-boucliers th[data-tri="prix"] .ptri').tap();
  const prix = (await page.locator('.bouclier__prix .pprix[data-ro]').evaluateAll((l) => l.map((e) => Number(e.dataset.ro))));
  assert.deepEqual(prix, prix.toSorted((a, b) => a - b), 'les prix, du plus petit au plus grand');
  const ligne = page.locator('tr.bouclier').nth(1);
  await ligne.locator('.bouclier__poids').tap();
  assert.deepEqual(await page.locator('tr.bouclier.est-choisie').evaluateAll((l) => l.map((e) => e.id)), [await ligne.getAttribute('id')]);
  // à l'impression, un tableau répète son en-tête d'une page à l'autre, pas les rangs : une valeur y porte alors le nom de sa colonne
  await page.emulateMedia({ media: 'print' });
  for (const largeur of [1100, 860, 700]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    const cases = await page.locator('.armures-table--liste td[data-label]').evaluateAll((l) => l.map((e) => [getComputedStyle(e.parentElement).display === 'grid', getComputedStyle(e, '::before').content !== 'none']));
    assert.ok(cases.every(([enRangs, nommee]) => enRangs === nommee), `imprimée à ${largeur} px`);
  }
  assert.deepEqual(erreurs, []);
});

test('liste des boucliers : un contenu plus long que celui d’aujourd’hui, ou un texte agrandi par le lecteur, passe à la ligne sans rien couper ni recouvrir', async (t) => {
  const { page, erreurs } = await site.page(t);
  await page.goto(PAGE);
  await page.locator('#liste-des-boucliers').evaluate((e) => { e.open = true; });
  await allongerLesListes(page);
  for (const [largeur, texte] of [[2560, 100], [1920, 100], [1600, 100], [1366, 100], [1280, 100], [360, 100], [390, 125], [360, 150]]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate((taille) => { document.documentElement.style.fontSize = `${taille}%`; }, texte);
    assert.deepEqual(await defautsDesListes(page, '#liste-des-boucliers table'), [], `à ${largeur} px, texte à ${texte} %`);
  }
  assert.deepEqual(erreurs, []);
});
