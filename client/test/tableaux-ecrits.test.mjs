// Les tableaux écrits dans le texte des pages, prêts pour un cadre étroit (décision R491 ; lib/tableaux-ecrits.mjs, posé par src/middleware.mjs) : la forme de
// chacun d'après ses titres, la largeur qu'il demande d'après ses mots, et rien du texte retiré ni réécrit. Ce qu'on en voit, à chaque largeur :
// test/navigateur/tableaux-ecrits.test.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { versMarkdown } from '../src/lib/markdown-edition.mjs';
import { htmlDePiece } from '../src/lib/monnaies.mjs';
import { splitFrontmatter } from '../src/lib/wikilinks.mjs';
import { pageAvecTableauxEcrits } from '../src/lib/tableaux-ecrits.mjs';
import { reponseAvecMotsCles } from '../src/middleware.mjs';
import { DOSSIER_DU_WIKI, enfantsDuHtml, rendreLeMarkdown } from './aide-rendu-du-site.mjs';

const texte = (html) => `<div class="prose">${html}</div>`;
const rangee = (nom, cases) => `<tr>${cases.map((c) => `<${nom} align="left">${c}</${nom}>`).join('')}</tr>`;
const tableau = (tete, ...lignes) => `<table><thead>${rangee('th', tete)}</thead><tbody>${lignes.map((l) => rangee('td', l)).join('')}</tbody></table>`;
/** Le tableau tel que la page le reçoit : sa forme, sa largeur (rem), le nom posé sur chaque case, ligne par ligne, et les colonnes longues. */
function pose(...rangees) {
  const html = pageAvecTableauxEcrits(texte(tableau(...rangees)));
  const [, forme, place] = /<div class="tableau-ecrit(?: tableau-ecrit--(\w+))?" style="--place: ([\d.]+)rem"><table>/.exec(html);
  const cases = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].slice(1).map(([, l]) => [...l.matchAll(/<td([^>]*)>/g)].map(([, a]) => a));
  return { html, forme, place: Number(place), noms: cases.map((l) => l.map((a) => / data-label="([^"]*)"/.exec(a)?.[1])), longues: cases[0].map((a) => / data-longue\b/.test(a)) };
}
const motCle = (nom, balise = 'strong') => `<${balise} class="mot-cle" data-mot-cle="9001">${nom}</${balise}>`;

test('R491 : chaque case porte le nom de sa colonne, et la forme suit les titres du tableau', () => {
  const nomme = ['Nom', 'Relation'];
  assert.deepEqual([pose(nomme, ['a', 'b'], ['c', 'd'])].map(({ forme, noms }) => ({ forme, noms })), [{ forme: 'titres', noms: [nomme, nomme] }]);
  assert.equal(pose(nomme, ['a', 'b']).forme, undefined, 'une seule ligne : des cases nommées, sans titre');

  // les recettes : un seul titre, les noms des colonnes en première ligne
  const recette = pose(['Recettes', '', ''], ['Solvant', 'Essence', 'Catalyseur'], ['Fiole', 'Eau', 'Sel'], ['Fiole', 'Sel', 'Eau']);
  assert.equal(recette.forme, 'noms');
  assert.deepEqual(recette.noms.at(-1), ['Solvant', 'Essence', 'Catalyseur']);
  assert.equal(pose(['Recettes', ''], ['Solvant', 'Essence']).forme, undefined, 'une ligne sous un seul titre : ses valeurs, pas des noms');

  // des colonnes qui sont autant de listes : numérotées, ou des mots-clés seuls
  assert.equal(pose(['Ingrédient 1', 'Ingrédient 2'], ['Solvant', 'Essence'], ['Eau', 'Gelée']).forme, 'colonnes');
  assert.equal(pose(['Stade 1', 'Niveau 2'], ['a', 'b'], ['c', 'd']).forme, 'titres');
  const [force, arc] = [motCle('Force'), motCle('Arc', 'a')];
  assert.equal(pose([force, force], [arc, arc], [arc, arc]).forme, 'colonnes');
  assert.equal(pose([force, force], [arc, `${arc} et ${arc}`], [arc, arc]).forme, 'titres', 'une case de texte : ce n’est plus une liste de mots-clés');
  assert.equal(pose(Array(9).fill(force), Array(9).fill(arc), Array(9).fill(arc)).forme, 'titres', 'plus de colonnes que la feuille n’en range');
});

test('R491 : un nom de colonne est le texte de son titre, un titre vide n’en donne pas ; une longue valeur prend toute la largeur', () => {
  const { noms, longues, html } = pose([`${motCle('Force')} &amp; <em>« "x" »</em>`, '', 'Description'], ['1', '2', 'court'], ['1', '2', 'un texte bien plus long que les autres valeurs du tableau']);
  assert.deepEqual(noms[0], ['Force &amp; « &quot;x&quot; »', undefined, 'Description']);
  assert.deepEqual(longues, [false, false, true]);
  // une monnaie est une icône, sans texte : le nom de la colonne reprend son abréviation, et la colonne a bien un titre
  const ro = htmlDePiece('RO');
  assert.deepEqual(pose(['Niveau', `Coût (${ro})`], ['1', '2']).noms, [['Niveau', 'Coût (RO)']]);
  assert.equal(pose(['Objet', ro], ['Corde', '2'], ['Torche', '1']).forme, 'titres');
  // une adresse web écrite en toutes lettres passera à la ligne ; un lien qui a un texte garde ses mots entiers
  const lien = (contenu) => `<a href="https://exemple.invalid/page">${contenu}</a>`;
  assert.match(pose(['Lien'], [lien('https://exemple.invalid/page')]).html, /<a data-adresse href="https:\/\/exemple\.invalid\/page">/);
  assert.match(pose(['Lien'], [lien('www.exemple.invalid/page')]).html, /<a data-adresse /);
  assert.doesNotMatch(pose(['Lien'], [lien('La page')]).html, /data-adresse/);
  assert.match(html, /^<div class="prose"><div class="tableau-ecrit[\s\S]*<\/table><\/div><\/div>$/);
});

test('R491 : un tableau sans aucune ligne garde ses titres : il ne demande aucune largeur, donc ne passe jamais en fiches', () => {
  assert.match(pageAvecTableauxEcrits(texte(`<table><thead>${rangee('th', ['Nom', 'Prix'])}</thead></table>`)), /<div class="tableau-ecrit" style="--place: 0rem"><table>/);
});

test('R491 : la largeur demandée suit le plus long mot de chaque colonne', () => {
  const place = (...cases) => pose(cases.map(() => 'x'), cases).place;
  assert.ok(place('Anticonstitutionnellement') > place('Constitution'));
  assert.equal(place('un deux Constitution'), place('Constitution'), 'une espace coupe la ligne');
  assert.ok(place('10\u00a0000') > place('10 000'), 'une espace insécable ne la coupe pas');
  assert.equal(place('Feu-Eau'), place('Feu- Eau'), 'le trait d’union coupe la ligne');
  assert.equal(place('680–729'), place('680– 729'), 'le tiret coupe la ligne');
  assert.ok(place('&amp;&amp;') < place('&amp;amp;&amp;amp;'), 'une entité compte pour le caractère qu’elle écrit');
  assert.ok(place('<strong>Force</strong>') > place('Force'), 'le gras est plus large');
  assert.ok(place(`7${htmlDePiece('RO')}`) > place('7'), 'une monnaie en icône prend de la place');
  assert.equal(place('<a href="https://exemple.invalid/une-page">https://exemple.invalid/une-page</a>'), place(''), 'une adresse passe à la ligne n’importe où');
  assert.ok(place('a', 'b') > place('a') && place('a', 'b', 'c') > place('a', 'b'), 'chaque colonne a ses marges');
});

test('R491 : seul le texte des pages est concerné ; une page sans tableau écrit passe telle quelle', () => {
  const nu = tableau(['Nom'], ['a']);
  for (const html of [nu, texte('<p>Aucun tableau</p>'), texte(nu.replace('<table>', '<table class="table-donnees">')), texte('<pre><code>&lt;table&gt;&lt;thead&gt;</code></pre>')]) {
    assert.equal(pageAvecTableauxEcrits(html), html);
  }
  assert.match(pageAvecTableauxEcrits(`<blockquote class="chrono-extrait">${nu}</blockquote>`), /<blockquote class="chrono-extrait"><div class="tableau-ecrit"/);
  assert.equal(pageAvecTableauxEcrits(texte(nu + nu)).match(/<div class="tableau-ecrit/g).length, 2, 'chaque tableau a son enveloppe');
});

test('R491 : le middleware prépare les tableaux après les mots-clés : un nom de colonne a leur texte, jamais leur balise', async () => {
  const vocabulaire = [{ id: 9001, cle: 'essai', libelle: 'Mot d’essai', description: '', url: null, couleur: null }];
  const page = (html) => reponseAvecMotsCles(async () => new Response(html, { headers: { 'content-type': 'text/html' } }), vocabulaire).then((r) => r.text());
  assert.match(await page(texte(tableau(['{{essai}}', 'Prix'], ['a', 'b']))), /<td data-label="Mot d’essai"/);
  assert.match(await page(texte(tableau(['Nom', 'Prix'], ['a', 'b']))), /<td data-label="Nom"/, 'une page sans mot-clé aussi');
});

test('R491 : dans tous les textes du site, rien n’est retiré ni réécrit, et l’éditeur relit le même Markdown', async () => {
  let nombre = 0;
  for (const fichier of readdirSync(DOSSIER_DU_WIKI, { recursive: true }).filter((f) => f.endsWith('.md'))) {
    const { body } = splitFrontmatter(readFileSync(join(DOSSIER_DU_WIKI, fichier), 'utf8'));
    if (!/^\|/m.test(body)) continue;
    for (const [ecrit] of (await rendreLeMarkdown(body)).matchAll(/<table>\s*<thead>[\s\S]*?<\/table>/g)) {
      nombre += 1;
      const pret = pageAvecTableauxEcrits(texte(ecrit));
      assert.match(pret, /<div class="tableau-ecrit/, fichier);
      const sans = pret.replace(/<div class="tableau-ecrit[^>]*>([\s\S]*)<\/div>(?=<\/div>$)/, '$1').replace(/ data-label="[^"]*"| data-longue\b| data-adresse\b/g, '');
      assert.equal(sans, texte(ecrit), fichier);
      assert.equal(versMarkdown(enfantsDuHtml(pret)), versMarkdown(enfantsDuHtml(ecrit)), fichier);
    }
  }
  assert.ok(nombre > 0, 'des tableaux écrits');
});
