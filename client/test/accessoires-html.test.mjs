// La page Accessoires construite, /ressources/accessoires/ (dist/ ; une page à elle depuis le 2026-10-29, « Cinq pages séparées » ; avant, l'onglet
// Accessoires de la page « Équipement » : test/equipement-html.test.mjs pour le cadre des pages) : le générateur d'accessoire (demande du propriétaire) — pas de tableau Markdown, les règles en tête,
// un tableau par étape avec une case au dé, un tableau d'effets par propriété dans son onglet, la compétence en une ligne par compétence (bonus d'acquis
// au curseur), la monture, l'encart de l'accessoire créé ; les lignes d'effet et de monture dans la couleur de leur niveau (la classe du niveau, émise
// par l'onglet) ; pas de tableau des gemmes,
// une infobulle par gemme, la gemme dans la couleur de sa magie, une case à cocher par gemme au choix. Se saute sans dist/ (npm run build) ; la CI le
// lance après le build.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { bulleDeGemme, chargerAccessoires, cleDeRessource } from '../src/lib/accessoires-db.mjs';
import { cleDEffet, gemmesAuChoix } from '../src/lib/accessoires-generateur.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { classeDeMagie, classeDeNiveau, cssDeLaPalette, cssDesFamilles } from '../src/lib/palette-css.mjs';
import { verifierLeTexteDuPanneau } from './aide-texte-affiche.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const fichier = join(dist, 'ressources', 'accessoires', 'index.html');
const present = existsSync(fichier);
const options = present ? {} : { skip: 'site non construit (npm run build)' };
const html = present ? readFileSync(fichier, 'utf8') : '';
// le panneau de la page Accessoires (components/equipement/EquipementPage.astro)
const main = html.slice(html.indexOf('<section class="equipement-panneau" id="accessoires"'), html.indexOf('</main>'));
const db = present ? ouvrirBase({ sansExemples: process.env.HIDE_EXAMPLES === '1' }) : null;
const a = present ? chargerAccessoires(db) : null;

test('pas de tableau Markdown : le gabarit du générateur, avec les règles de l’onglet', options, () => {
  assert.ok(main.length > 1000, 'le panneau de l’onglet Accessoires');
  assert.match(main, /<div class="acc" data-accessoires>/);
  // le panneau de règles de l'onglet (migration 0056), en tête, déplié au départ comme avant, sans phrase au-dessus
  assert.match(main, /<div class="acc" data-accessoires><details class="preg" id="regles-accessoires" data-panneau-regles="accessoires" open>/);
  assert.ok(!main.includes('acc__chapo'), 'plus de chapeau');
  assert.equal((main.match(/<table>/g) ?? []).length, 0, 'aucun tableau rendu depuis le Markdown');
  assert.ok(!main.includes('Gemme précieuse'), 'pas de tableau des gemmes');
  assert.match(main, /data-acc-produit/, 'l’encart de l’accessoire créé');
  assert.match(main, /data-acc-tout-tirer/);
});

test('malédiction (décision R94) : l’aide du générateur dit la relance depuis l’étape 2, même emplacement, et la destruction à la seconde', options, async () => {
  const aide = main.match(/<span class="acc-aide acc-aide--malediction">([^<]+)<\/span>/)?.[1] ?? '';
  assert.match(aide, /depuis l’étape 2/);
  assert.match(aide, /même emplacement/);
  assert.match(aide, /une seconde le détruit/);
  // le texte des règles de l'onglet (le site de dev le réécrit, le vide) : celui de la base, rendu comme au build (test/aide-texte-affiche.mjs ; le
  // script, lui : test/accessoires-script.test.mjs)
  await verifierLeTexteDuPanneau(main, db, 'accessoires', 'les règles de l’onglet');
});

test('une case au dé par tableau des étapes : identité, propriété, chaque propriété à effets ; pas la monture', options, () => {
  const tables = (main.match(/<table class="table-donnees table-donnees--serree acc-table/g) ?? []).length;
  const des = [...main.matchAll(/<button type="button" class="acc-de js-seul" data-de="(\d+)"(?: data-de-bonus="(\d+)")?/g)];
  assert.equal(tables, 2 + a.proprietes.filter((p) => p.effets.length).length + 1);
  // pas de dé sur la Monture (« Pas de random à faire sur la table des Montures »)
  assert.equal(des.length, tables - 1);
  const monture = main.slice(main.indexOf('data-table="monture"'), main.indexOf('</section>', main.indexOf('data-table="monture"')));
  assert.ok(!monture.includes('data-de='), 'pas de dé sur la Monture');
  assert.deepEqual(des.map((d) => [d[1], d[2] ?? null]).slice(0, 2), [['4', null], ['100', null]]);
  assert.ok(des.some((d) => d[1] === '6' && d[2] === '20'), 'compétence : 1d6 puis 1d20');
});

test('une ligne à choisir par emplacement, propriété, effet (une par compétence) et monture ; effets et montures dans la couleur de leur niveau (sa classe)', options, () => {
  const choix = [...main.matchAll(/data-choix="(\w+)" data-valeur="([^"]+)"/g)];
  const compte = (s) => choix.filter((c) => c[1] === s).length;
  assert.equal(compte('emplacement'), a.emplacements.length);
  assert.equal(compte('propriete'), a.proprietes.length);
  const autres = a.proprietes.filter((p) => p.id !== 'competence').flatMap((p) => p.effets);
  assert.equal(compte('effet'), autres.length + a.competences.lignes.length);
  assert.equal(compte('monture'), a.montures.length);
  for (const e of autres) {
    const i = main.indexOf(`data-valeur="${cleDEffet(e.id)}"`);
    const debut = main.lastIndexOf('<t', i);
    const balise = main.slice(debut, main.indexOf('>', i));
    const classes = (balise.match(/ class="([^"]*)"/)?.[1] ?? '').split(' ');
    assert.deepEqual(classes.filter((c) => c.startsWith('couleur-')), e.niveau ? [classeDeNiveau(e.niveau)] : [], `${e.id} : la classe de son niveau, aucune sans niveau`);
    assert.ok(!balise.includes('style='), `${e.id} : aucun style`);
  }
  for (const m of a.montures) assert.match(main, new RegExp(`<tr class="acc-ligne acc-monture ${classeDeNiveau(m.niveau)}" data-choix="monture" data-valeur="${m.niveau}"`));
  // les pastilles des niveaux de l'étape 3 : une par niveau, de sa classe
  assert.deepEqual([...main.matchAll(/<span class="acc-niveau-pastille ([\w-]+)">Niveau (\d)<\/span>/g)].map((m) => [m[1], m[2]]),
    [1, 2, 3, 4, 5].map((n) => [classeDeNiveau(n), String(n)]));
  // la feuille des niveaux : émise par l'onglet (une famille d'une zone), jamais par la palette de chaque page ; plus aucune couleur de niveau en style
  assert.equal(html.split(`<style>${cssDesFamilles(['niveau'])}</style>`).length, 2, 'la feuille des niveaux, une fois');
  assert.ok(!cssDeLaPalette().includes('.couleur-niveau-'));
  assert.doesNotMatch(main, /--niv\b/, 'plus de --niv, ni en style ni dans data-niveaux');
  assert.doesNotMatch(main, /<(?:tr|span) class="[^"]*\b(?:acc-ligne|acc-niveau-pastille)\b[^"]*"[^>]*\bstyle="/, 'aucune ligne ni pastille en style');
});

test('gemmes : une infobulle par gemme, chaque mention dans la couleur de sa magie et reliée à son infobulle', options, () => {
  for (const g of a.gemmes) {
    const id = bulleDeGemme(g.id);
    assert.equal((main.match(new RegExp(` id="${id}"`, 'g')) ?? []).length, 1, id);
  }
  // la pastille et l'infobulle portent la classe de la magie (lib/palette-css.mjs), jamais une couleur en style
  const mentions = [...main.matchAll(/<span class="acc-gemme (couleur-magie-[a-z0-9-]+)" data-bulle="([^"]+)"/g)];
  assert.ok(mentions.length > 200);
  for (const [, classe, bulle] of mentions) {
    const g = a.gemmes.find((x) => bulleDeGemme(x.id) === bulle);
    assert.equal(classeDeMagie(g?.magie.nom), classe, bulle);
    assert.ok(cssDeLaPalette().includes(`.${classe}{`), `${classe} : une classe de la palette`);
  }
  assert.doesNotMatch(main, /class="acc-gemme[^"]*"[^>]*style=/, 'aucune pastille en style');
  for (const g of a.gemmes) assert.ok(main.includes(`<span class="bulle bulle--gemme ${classeDeMagie(g.magie.nom)}" role="tooltip" id="${bulleDeGemme(g.id)}" hidden`), `infobulle : ${g.nom}`);
  assert.doesNotMatch(main, /style="[^"]*--(?:g|g-texte|mag):/, 'ni --g ni --mag en style');
  const ids = [...main.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'identifiants uniques');
});

test('le script de la page n’importe que lib/accessoires-generateur.mjs et lib/monnaies.mjs (le prix calculé), qu’aucun autre script de page n’importe', () => {
  const imports = (chemin) => [...readFileSync(chemin, 'utf8').matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  assert.deepEqual(imports(new URL('../src/scripts/accessoires.mjs', import.meta.url)), ['../lib/accessoires-generateur.mjs', '../lib/monnaies.mjs']);
  assert.deepEqual(imports(new URL('../src/lib/accessoires-generateur.mjs', import.meta.url)), [], 'module sans import');
  assert.deepEqual(imports(new URL('../src/lib/monnaies.mjs', import.meta.url)), [], 'module sans import');
  // les couleurs des niveaux : leur module (lib/accessoires-couleurs.mjs) n'est importé que par la palette (au build), jamais par un script de page ;
  // le script reprend la classe de la ligne choisie
  assert.deepEqual(imports(new URL('../src/lib/accessoires-couleurs.mjs', import.meta.url)), [], 'module sans import');
  const scripts = new URL('../src/scripts/', import.meta.url);
  for (const nom of readdirSync(scripts, { recursive: true }).filter((n) => n.endsWith('.mjs') && n !== 'accessoires.mjs')) {
    assert.deepEqual(imports(new URL(nom, scripts)).filter((m) => /(accessoires-generateur|monnaies|accessoires-couleurs)\.mjs$/.test(m)), [], nom);
  }
});

const decoder = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

test('compétences : une ligne par compétence (« Compétence Force »), le bonus d’acquis au curseur, au dé ou saisi, qui donne le niveau, la couleur et le prix', options, () => {
  const debut = main.indexOf('<table class="table-donnees table-donnees--serree acc-table acc-table--competences table-donnees--rangs">');
  const table = main.slice(debut, main.indexOf('</table>', debut));
  // une ligne : ses attributs (les valeurs ne contiennent pas de « " », échappé) et son contenu
  const lignes = table.split('<tr class="acc-ligne acc-effet acc-competence').slice(1).map((t) => {
    const fin = t.indexOf('><td class="acc-jet">');
    const attributs = Object.fromEntries([...t.slice(0, fin).matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1], decoder(m[2])]));
    return { ...attributs, classe: t.slice(0, t.indexOf('"')).trim(), contenu: t.slice(fin, t.indexOf('</tr>')) };
  });
  assert.equal(lignes.length, a.competences.lignes.length, 'une ligne par compétence, et non plus une par niveau');
  assert.equal((table.match(/<tr class="acc-ligne/g) ?? []).length, a.competences.lignes.length);
  const min = Math.min(...a.competences.colonnes.map((c) => c.min));
  const max = Math.max(...a.competences.colonnes.map((c) => c.max));
  assert.deepEqual([min, max], [1, 20]);
  a.competences.lignes.forEach((l, i) => {
    const { style, classe, 'data-valeur': valeur, 'data-jet': jet, 'data-acquis': acquis, 'data-libelle': libelle, 'data-niveaux': niveaux, contenu } = lignes[i];
    assert.equal(lignes[i]['data-choix'], 'effet');
    assert.equal(libelle, `Compétence ${l.caracteristique}`, 'la caractéristique dans le titre');
    assert.ok(contenu.includes(`>Compétence ${l.caracteristique}</button>`));
    assert.ok(!contenu.includes('acc-effet__sous'), 'plus de caractéristique sous le titre');
    // la ligne telle que construite : le plus petit bonus, son niveau, la classe de sa couleur (aucun style), son prix
    assert.deepEqual([valeur, jet, acquis, classe, style], [cleDEffet(l.effets[0].id), String(l.jet), String(min), classeDeNiveau(l.effets[0].niveau), undefined]);
    // les effets de ses niveaux : plages et prix écrits, la classe de la couleur du niveau (le script la pose : scripts/accessoires.mjs#reglerLAcquis)
    assert.deepEqual(JSON.parse(niveaux).map((n) => [n.valeur, n.niveau, n.min, n.max, n.prix, n.classe, n.style]),
      l.effets.map((e) => [cleDEffet(e.id), e.niveau, e.bonus_min, e.bonus_max, e.prix_brut, classeDeNiveau(e.niveau), undefined]));
    assert.match(contenu, new RegExp(`<input type="range" class="acc-acquis__curseur" min="${min}" max="${max}" step="1" value="${min}" data-acc-acquis`));
    assert.match(contenu, new RegExp(`<input type="number" class="acc-acquis__saisie" min="${min}" max="${max}" step="1" value="${min}"`));
    assert.match(contenu, /data-acc-acquis-de="20"/, 'un dé (1d20) par ligne');
    // sans JavaScript : chaque plage écrite du bonus, son niveau et son prix écrit
    const plages = contenu.slice(contenu.indexOf('<ul class="acc-plages sans-js">'), contenu.indexOf('</ul>'));
    assert.deepEqual([...plages.matchAll(/<li>(\d+) % à (\d+) % : (Niveau \d)/g)].map((m) => [Number(m[1]), Number(m[2]), m[3]]),
      l.effets.map((e) => [e.bonus_min, e.bonus_max, e.niveau_brut]));
    assert.match(contenu, new RegExp(`aria-valuetext="${min} % : ${l.effets[0].niveau_brut}"`));
  });
});

test('effets : un onglet par propriété à effets, qui mène à son tableau ; plus de menus déroulants', options, () => {
  const proprietes = a.proprietes.filter((p) => p.effets.length);
  const onglets = [...main.matchAll(/<a class="onglet( is-active)?" id="onglet-effets-([^"]+)" href="#effets-([^"]+)" data-onglet-propriete="([^"]+)">/g)];
  assert.deepEqual(onglets.map((o) => [o[2], o[3], o[4]]), proprietes.map((p) => [p.id, p.id, p.id]));
  assert.deepEqual(onglets.map((o) => Boolean(o[1])), proprietes.map((_, i) => i === 0), 'le premier ouvert');
  for (const [i, p] of proprietes.entries()) assert.match(main, new RegExp(`<section class="tableau acc-famille${i === 0 ? ' is-active' : ''}" id="effets-${p.id}" data-propriete="${p.id}" data-table="effet"`));
  assert.ok(main.includes('data-onglets="Effets par propriété"'));
  assert.ok(!/<details class="acc-famille/.test(main), 'plus de <details>');
});

test('gemmes au choix : une case à cocher dans la ligne de l’effet, pour chaque gemme au choix', options, () => {
  const effets = a.proprietes.flatMap((p) => p.effets);
  const attendues = [];
  for (const p of a.proprietes) {
    const lignesDe = p.id === 'competence' ? a.competences.lignes.map((l) => ({ id: l.effets[0].id, gemmes: l.gemmes })) : p.effets;
    for (const e of lignesDe) {
      const { auChoix, max } = gemmesAuChoix(e.gemmes.map((r) => r.map((g) => cleDeRessource(g.id))));
      if (!max) continue;
      const i = main.indexOf(`data-valeur="${cleDEffet(e.id)}"`);
      const tr = main.slice(main.lastIndexOf('<tr', i), main.indexOf('</tr>', i));
      assert.ok(tr.includes(`data-au-choix="${max}"`), e.id);
      assert.deepEqual([...tr.matchAll(/data-acc-gemme="([^"]+)"/g)].map((m) => m[1]), auChoix, e.id);
      attendues.push(...auChoix);
    }
  }
  assert.ok(effets.some((e) => e.id.endsWith('competence:intelligence:1')), 'l’Intelligence de la compétence');
  // la ligne de l'Intelligence : ses quatre gemmes au choix, deux à cocher (« au moins deux » lu « deux », comme le 2026-10-14 : question posée au propriétaire)
  const i = main.indexOf('data-valeur="competence:intelligence:1"');
  const intelligence = main.slice(main.lastIndexOf('<tr', i), main.indexOf('</tr>', i));
  assert.equal((intelligence.match(/<input type="checkbox" class="js-seul" data-acc-gemme="/g) ?? []).length, 4);
  assert.ok(intelligence.includes('data-au-choix="2"'));
  assert.ok(intelligence.includes('role="group" aria-label="Gemmes au choix, 2 en tout"'));
  assert.ok(!/<label class="acc-gemme-choix"/.test(main), 'la case à côté de la gemme, pas autour');
  assert.equal((main.match(/data-acc-gemme="/g) ?? []).length, attendues.length, 'aucune autre case');
});
