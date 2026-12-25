// La page Boucliers dans un vrai navigateur (aide-navigateur.mjs) : composer un bouclier amalgame (décision R481) au clavier et à la souris, le partager par son
// adresse.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les formes, les matériaux et la limite se lisent sur la page.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ouvrirLeSite } from './aide-navigateur.mjs';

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
