// Les tableaux écrits dans les pages (lore, règles, recettes : du Markdown) dans un vrai navigateur (aide-navigateur.mjs) : tous ceux du site montrent toutes
// leurs colonnes du téléphone au grand écran (décision R491) : un tableau là où il tient, sinon une fiche par ligne, chaque valeur sous le nom de sa colonne.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les tableaux du site se lisent sur ses pages, les formes se vérifient sur des tableaux d'essai.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { pageAvecTableauxEcrits } from '../../src/lib/tableaux-ecrits.mjs';
import { defautsDesListes, ouvrirLeSite, pagesConstruites } from './aide-navigateur.mjs';

const TEXTES = '.prose, .chrono-extrait'; // le texte des pages et des extraits de la chronologie
const TABLEAUX = `:is(${TEXTES}) table:not([class]):has(td)`;
const GRAND_ECRAN = 1280; // px : la page y a toute sa largeur
let site;
let adresses; // les pages du site qui ont un tableau écrit
before(async () => { site = await ouvrirLeSite(); adresses = pagesConstruites(/class="[^"]*\b(?:prose|chrono-extrait)\b[\s\S]*<table>/); });
after(() => site?.fermer());

/** Pose dans le texte d'une même page, l'un sous l'autre, tous les tableaux écrits du site ; chacun a pour id la page d'où il vient et son rang. */
async function rassembler(page) {
  await page.goto(adresses[0]);
  await page.evaluate(async ({ adresses, TABLEAUX }) => {
    const pages = await Promise.all(adresses.map(async (adresse) => new DOMParser().parseFromString(await (await fetch(adresse)).text(), 'text/html')));
    document.querySelector('.prose').replaceChildren(...pages.flatMap((lue, i) => [...lue.querySelectorAll(TABLEAUX)].map((table, rang) => {
      table.id = `${adresses[i]} n° ${rang + 1}`;
      return document.adoptNode(table.closest('.tableau-ecrit') ?? table);
    })));
    await document.fonts.ready;
  }, { adresses, TABLEAUX });
}

// Des tableaux d'essai, un par forme : des mots plus longs que ceux d'aujourd'hui, une adresse web écrite en toutes lettres, toutes les lettres dans les cases
// et dans les titres ; chacun tient sur un grand écran
const LONG = 'Anticonstitutionnellement';
const ADRESSE = `https://exemple.invalid/document/${'a1B2c3'.repeat(12)}/edit?usp=sharing`;
const PHRASE = 'Une description qui tient sur plusieurs lignes dès que son cadre est un peu étroit.';
const ALPHABETS = ['abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '0123456789'];
const ESSAIS = {
  titres: [['Nom', 'Élément', 'Prix', 'Description'], [LONG, 'Foudre', '12', PHRASE], ['Nom court', LONG, '', PHRASE]],
  noms: [['Recettes', '', '', ''], ['Solvant', 'Essence', LONG, 'Sel'], ['Fiole', LONG, 'Sel', 'Eau'], ['Fiole', 'Eau', 'Sel', 'Gelée']],
  colonnes: [['Ingrédient 1', 'Ingrédient 2', 'Ingrédient 3'], ['Solvant', 'Essence', LONG], [PHRASE, LONG, 'Gelée']],
  'une seule ligne': [['Stade 1', 'Stade 2', 'Stade 3'], [LONG, PHRASE, LONG]],
  lettres: [['Minuscules', 'Majuscules', 'Chiffres'], ALPHABETS, ALPHABETS.map((lettres) => `<strong>${lettres}</strong>`)],
  'lettres en titre': [ALPHABETS, ['Eau', 'Sel', '1'], ['Feu', 'Or', '2']],
  adresse: [['Nom', 'Prix', 'Description'], ['Fiole', '50', `<a href="${ADRESSE}">${ADRESSE}</a>`], ['Flacon', '2', `<a href="${ADRESSE}">${ADRESSE}</a>`]],
};
const rangee = (balise, cases) => `<tr>${cases.map((c) => `<${balise}>${c}</${balise}>`).join('')}</tr>`;
const enHtml = (id, [tete, ...lignes]) => pageAvecTableauxEcrits(`<div class="prose"><table><thead>${rangee('th', tete)}</thead><tbody>${lignes.map((l) => rangee('td', l)).join('')}</tbody></table></div>`)
  .replace('<table>', `<table id="${id}">`);
async function poserLesEssais(page) {
  await page.goto(adresses[0]);
  await page.locator('.prose').first().evaluate((el, html) => { el.innerHTML = html; }, Object.entries(ESSAIS).map(([id, rangees]) => enHtml(id, rangees)).join(''));
  await page.evaluate(() => document.fonts.ready);
}

/** Pour chaque tableau : sa forme, ce que son cadre cache encore, à faire défiler (px), et s'il demande plus que toute la largeur d'une page (46rem). */
const formes = (page) => page.locator(TABLEAUX).evaluateAll((tables) => tables.map((table) => ({
  id: table.id,
  forme: getComputedStyle(table.tBodies[0]).display === 'table-row-group' ? 'tableau' : 'fiches',
  cache: table.scrollWidth - table.clientWidth,
  tropLarge: table.parentElement.clientWidth >= 46 * 16 && parseFloat(table.parentElement.style.getPropertyValue('--place')) > 46,
})));
/** Les tableaux dont une colonne reste cachée. Celui que le site écrirait plus large que la page elle-même y défile, comme avant. */
const caches = (vues) => vues.filter((v) => v.cache > 0 && !v.tropLarge).map((v) => `${v.id} : ${v.cache} px`);

/** De combien (rem) la largeur estimée pour chaque tableau (`--place`, lib/tableaux-ecrits.mjs) dépasse celle qu'il prend, tous ses mots entiers. */
const surplusEstimes = (page) => page.locator(TABLEAUX).evaluateAll((tables) => Object.fromEntries(tables.map((table) => {
  table.style.cssText = 'display: table; width: min-content; max-width: none';
  const largeur = table.offsetWidth / 16;
  table.removeAttribute('style');
  return [table.id, parseFloat(table.parentElement.style.getPropertyValue('--place')) - largeur];
})));

/** Ce qu'un lecteur lit de chaque tableau : ses valeurs, chacune sous son nom (en tête de colonne, en première ligne ou devant la valeur). */
const valeursLues = (page) => page.locator(TABLEAUX).evaluateAll((tables) => tables.map((table) => {
  const lu = (el) => { const texte = el.textContent.replace(/\s+/g, ' ').trim(); return texte === '' || el.checkVisibility() ? texte : 'n’est pas affiché'; };
  const devant = (el) => { const { content } = getComputedStyle(el, '::before'); return /^"/.test(content) ? JSON.parse(content) : null; };
  const tete = [...table.tHead.rows[0].cells];
  const lignes = [...table.tBodies[0].rows];
  // un seul titre, et les noms des colonnes écrits en première ligne (les recettes)
  const nomsEnLigne = tete.length > 1 && lignes.length > 1 && lu(tete[0]) !== '' && tete.slice(1).every((el) => el.textContent.trim() === '');
  const noms = nomsEnLigne ? [...lignes.shift().cells] : tete;
  return { id: table.id, titre: nomsEnLigne ? lu(tete[0]) : '', lignes: lignes.map((ligne) => [...ligne.cells].map((el, j) => `${devant(el) ?? lu(noms[j])} : ${lu(el)}`)) };
}));

/** Ce qui sort du cadre, se chevauche ou ne s'affiche pas. En fiches, le titre resté en tête ne dit pas la place des cases, et les noms sont devant les valeurs. */
const SANS_OBJET_EN_FICHES = 'thead > tr, .tableau-ecrit--noms tbody > tr:first-child';
const defauts = async (page, enFiches) => (await defautsDesListes(page, TABLEAUX, enFiches ? SANS_OBJET_EN_FICHES : undefined))
  .filter((d) => !(enFiches && /n’est pas à la place de son en-tête$/.test(d)));

test('R491 : du téléphone au grand écran et sur papier, chaque tableau écrit du site montre toutes ses colonnes, chaque valeur sous son nom', async (t) => {
  const { page, erreurs } = await site.page(t, { largeur: 1920 });
  await rassembler(page);
  const attendues = await valeursLues(page);
  assert.ok(attendues.length > 0, 'des tableaux écrits');
  for (const largeur of [320, 360, 390, 470, 560, 640, 768, 1024, GRAND_ECRAN, 1536, 1920]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    const vues = await formes(page);
    assert.deepEqual(caches(vues), [], `à ${largeur} px, des colonnes restent cachées`);
    if (largeur >= GRAND_ECRAN) assert.deepEqual(vues.filter((v) => v.forme !== 'tableau').map((v) => v.id), [], `à ${largeur} px, ce n’est plus un tableau`);
    assert.deepEqual(await valeursLues(page), attendues, `à ${largeur} px`);
  }
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 718, height: 1000 }); // une feuille A4 et ses marges
  assert.deepEqual(caches(await formes(page)), [], 'imprimés');
  assert.deepEqual(await valeursLues(page), attendues, 'imprimés');
  assert.deepEqual(erreurs, []);
});

test('R491 : dans chaque forme, des mots plus longs que ceux d’aujourd’hui ou un texte agrandi par le lecteur passent à la ligne sans rien couper ni recouvrir', async (t) => {
  const { page, erreurs } = await site.page(t, { largeur: 1920 });
  await poserLesEssais(page);
  const attendues = await valeursLues(page);
  assert.deepEqual(await defauts(page, false), [], 'sur un grand écran, l’adresse passe à la ligne dans sa case');
  // sous-estimée, un tableau défilerait dans un cadre à peine trop étroit pour lui ; surestimée, il passerait en fiches là où il tient
  for (const [id, surplus] of Object.entries(await surplusEstimes(page))) assert.ok(surplus >= 0 && surplus < 2, `${id} : ${surplus} rem de trop ; la police ou les marges des cases ont-elles changé ?`);
  for (const [largeur, taille] of [[390, 100], [320, 100], [390, 125], [360, 150]]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.evaluate((pourcent) => { document.documentElement.style.fontSize = `${pourcent}%`; }, taille);
    const cas = `à ${largeur} px, texte à ${taille} %`;
    const vues = await formes(page);
    assert.deepEqual(caches(vues), [], cas);
    assert.deepEqual(vues.filter((v) => v.forme !== 'fiches' && v.id !== 'adresse'), [], cas); // les autres mots de celui de l'adresse sont courts : il tient
    assert.deepEqual(await defauts(page, true), [], cas);
    assert.deepEqual(await valeursLues(page), attendues, cas);
  }
  assert.deepEqual(erreurs, []);
});

test('R491 : en mode modification, un tableau écrit reste un tableau, qui défile sur un écran étroit', async (t) => {
  const { page, erreurs } = await site.page(t, { largeur: 390 });
  await poserLesEssais(page);
  await page.evaluate(() => document.body.classList.add('ed-mode'));
  const vues = await formes(page);
  assert.deepEqual(vues.filter((v) => v.forme !== 'tableau' || v.cache === 0), []);
  assert.deepEqual(erreurs, []);
});
