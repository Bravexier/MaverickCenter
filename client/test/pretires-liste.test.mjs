// R395 : la page des prétirés (/pretires/), séparée de « Mes personnages » (/personnages/) : colonnes sans niveau, tri par nom, race, magies ou classes, aucun filtre,
// accord avec les copies de lib/personnages-liste.mjs (deux scripts de page n'importent jamais le même module), menu, titre d'une fiche vierge (lib/fiche-copie.mjs#titreDeLaFiche).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as pretires from '../src/lib/pretires-liste.mjs';
import * as personnages from '../src/lib/personnages-liste.mjs';
import { titreDeLaFiche } from '../src/lib/fiche-copie.mjs';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const optionsSite = existsSync(join(dist, 'pretires', 'index.html')) ? {} : { skip: 'site non construit (npm run build)' };

const jeu = [
  { id: 'a', nature: 'pretire', nom: 'Zed', race: 'Elfe', magie_innee: 'Feu', magie_innee_specialisation: 'CENDRE', magie_acquise: 'Ombre', classes: [{ classe: 'Mage', rang: 2 }, { classe: 'Guerrier', specialite: 'ÉPÉISTE', rang: 1 }] },
  { id: 'b', nature: 'pretire', nom: 'Alma', race: 'Humain', magie_innee: 'Eau', classes: [] },
  { id: 'c', nature: 'pretire', nom: 'Bob', race: null, classes: [{ classe: 'Archer', rang: 1 }] },
  { id: 'd', nature: 'joueur', nom: 'Joueur', race: 'Orc', classes: [] },
];

test('R395 : colonnes de /pretires/ : portrait, nom, race, magies, classes ; ni niveau ni visibilité ni joueur ; tout se trie sauf le portrait', () => {
  assert.deepEqual(pretires.COLONNES.map((c) => c.cle), ['portrait', 'nom', 'race', 'magies', 'classes']);
  assert.deepEqual(pretires.COLONNES.filter((c) => !c.tri).map((c) => c.cle), ['portrait']);
});

test('R395 : seuls les prétirés, triés dans les deux sens, cases vides à la fin, tri stable ; colonne inconnue ou portrait : le nom', () => {
  assert.deepEqual(pretires.pretiresDe(jeu).map((p) => p.id), ['a', 'b', 'c']);
  assert.deepEqual(pretires.pretiresDe([{ id: 'vieux' }, ...jeu]).map((p) => p.id), ['vieux', 'a', 'b', 'c'], 'sans nature (service d’avant) : un prétiré');
  const p = pretires.pretiresDe(jeu);
  const ids = (cle, sens) => pretires.trier(p, cle, sens).map((x) => x.id);
  assert.deepEqual(ids('nom', 'asc'), ['b', 'c', 'a']);
  assert.deepEqual(ids('nom', 'desc'), ['a', 'c', 'b']);
  assert.deepEqual(ids('race', 'asc'), ['a', 'b', 'c'], 'Elfe, Humain, puis la race absente');
  assert.deepEqual(ids('race', 'desc'), ['b', 'a', 'c'], 'la race absente reste à la fin');
  assert.deepEqual(ids('magies', 'asc'), ['b', 'a', 'c']);
  assert.deepEqual(ids('classes', 'asc'), ['c', 'a', 'b']);
  assert.deepEqual(ids('portrait'), ids('nom'));
  assert.deepEqual(ids('niveau'), ids('nom'), 'plus de tri par niveau');
});

test('R395 : le tri vit dans l’adresse (seulement ce qui diffère du défaut) ; une colonne inconnue redevient le nom', () => {
  assert.deepEqual(pretires.triDepuisAdresse(''), { tri: 'nom', sens: 'asc' });
  assert.deepEqual(pretires.triDepuisAdresse('?tri=classes&sens=desc'), { tri: 'classes', sens: 'desc' });
  assert.deepEqual(pretires.triDepuisAdresse('?tri=niveau&sens=zz'), { tri: 'nom', sens: 'asc' });
  assert.equal(pretires.adresseDuTri({ tri: 'nom', sens: 'asc' }), '');
  assert.equal(pretires.adresseDuTri({ tri: 'race', sens: 'desc' }), '?tri=race&sens=desc');
  for (const t of [{ tri: 'magies', sens: 'asc' }, { tri: 'nom', sens: 'desc' }]) assert.deepEqual(pretires.triDepuisAdresse(pretires.adresseDuTri(t)), t);
});

test('R395 : les copies de lib/personnages-liste.mjs s’accordent (classes, magies, bordure, portrait, niveau, copie)', () => {
  for (const p of jeu) {
    assert.equal(pretires.classesDe(p), personnages.classesDe(p));
    assert.equal(pretires.magiesDe(p), personnages.magiesDe(p));
  }
  const couleurs = { feu: ['a', 'b'], eau: ['c', 'd'] };
  for (const p of [{}, { magie_innee_id: 'feu' }, { magie_innee_id: 'feu', magie_acquise_id: 'eau' }, { magie_innee_id: 'inconnue' }]) {
    assert.deepEqual(pretires.classesDeBordure(p, couleurs), personnages.classesDeBordure(p, couleurs));
  }
  for (const p of [{ id: 'x y' }, { id: 'x', portrait: { empreinte: 'e/1' } }]) assert.equal(pretires.adresseDuPortrait('/api/', p), personnages.adresseDuPortrait('/api/', p));
  for (const moi of [null, { connecte: false }, { connecte: true, utilisateur: { niveau: 'mj' } }, { connecte: true, utilisateur: { niveau: 'roi' } }]) {
    assert.equal(pretires.niveauDeLaSession(moi), personnages.niveauDeLaSession(moi));
  }
  assert.deepEqual([...pretires.NIVEAUX_QUI_COPIENT], [...personnages.NIVEAUX_QUI_COPIENT]);
  for (const corps of [null, { niveau_requis: 'mj' }, { niveau_requis: 'createur' }]) assert.equal(pretires.phraseDeLaPorte(corps), personnages.phraseDeLaPorte(corps));
});

test('R395 : /personnages/ n’a plus de section de prétirés ; le menu mène à /pretires/', () => {
  assert.deepEqual(personnages.sectionsDeLaListe(jeu.map((p) => ({ ...p, a_moi: p.id === 'd' }))).autres, []);
  assert.deepEqual(personnages.sectionsDeLaListe(jeu).autres.map((p) => p.id), ['d']);
  assert.match(lire('../src/lib/nav.mjs'), /label: 'Personnages prétirés', path: 'pretires\/'/);
  assert.match(lire('../src/scripts/personnages.mjs'), /personnagesDeLaPage\(/, 'R433 : la page garde les fiches de joueur et les détachées');
  assert.deepEqual(personnages.personnagesDeLaPage(jeu).map((p) => p.nature).filter((n) => n === 'pretire'), [], 'jamais un prétiré');
});

test('R395 : modules propres à leur page (pas de module partagé), purs, sans filtre ni niveau dans la page des prétirés', () => {
  const scripts = readdirSync(new URL('../src/scripts/', import.meta.url)).filter((f) => f.endsWith('.mjs'));
  const importeurs = (module) => scripts.filter((f) => new RegExp(`^import [^;]*from '[^']*lib/${module}\\.mjs'`, 'm').test(lire(`../src/scripts/${f}`)));
  assert.deepEqual(importeurs('pretires-liste'), ['pretires.mjs']);
  assert.deepEqual(importeurs('personnages-liste'), ['personnages.mjs']);
  assert.deepEqual([...lire('../src/lib/pretires-liste.mjs').matchAll(/^import .*$/gm)], [], 'le module n’importe rien');
  const page = lire('../src/pages/pretires.astro');
  assert.ok(!/<form|<select|<input|niveau/i.test(page.replace(/<!--[\s\S]*?-->|^\/\/.*$/gm, '').replace(/---[\s\S]*?---/, '')), 'ni filtre ni colonne de niveau');
});

test('R395 : /pretires/ construite : l’en-tête a un bouton de tri par colonne triable, et la page ne porte ni filtre ni niveau', optionsSite, () => {
  // Balisage seul : la feuille partagée avec /personnages/ (col--niveau) est inlinée ou non selon sa taille (inlineStylesheets 'auto', INLINE_CSS).
  const html = readFileSync(join(dist, 'pretires', 'index.html'), 'utf8').replace(/<(style|script)\b[\s\S]*?<\/\1>/g, '');
  const tete = html.match(/<div class="personnages-tete" id="tete">([\s\S]*?)<\/div>/)?.[1] ?? '';
  assert.deepEqual([...tete.matchAll(/data-cle="([a-z]+)"/g)].map((m) => m[1]), ['nom', 'race', 'magies', 'classes']);
  assert.ok(html.includes('id="lignes-pretires"') && !html.includes('id="filtres"') && !html.includes('col--niveau'));
});

test('R395 : titre d’une fiche : son nom ; vierge « Nouveau personnage » (joueur) ou « Nouveau prétiré » ; enregistrée sans nom, selon sa nature', () => {
  assert.equal(titreDeLaFiche({ nom: ' Aria ' }, null, 'joueur'), 'Aria', 'le nom dès qu’il y en a un, même sur une fiche vierge');
  assert.equal(titreDeLaFiche({ nom: 'Aria', nature: 'joueur' }, 'x', null), 'Aria');
  const nouveau = (mode) => titreDeLaFiche({ nom: '' }, null, mode);
  assert.notEqual(nouveau('joueur'), nouveau(null), 'une fiche vierge de joueur n’a pas le titre d’un prétiré');
  assert.equal(nouveau('joueur'), 'Nouveau personnage');
  assert.equal(nouveau(null), 'Nouveau prétiré');
  assert.equal(titreDeLaFiche({ nom: '  ' }, null, 'joueur'), 'Nouveau personnage');
  assert.equal(titreDeLaFiche({ nom: '', nature: 'joueur' }, 'x'), 'Personnage sans nom');
  assert.equal(titreDeLaFiche({ nom: '', nature: 'pretire' }, 'x'), 'Prétiré sans nom');
  assert.equal(titreDeLaFiche(undefined, null), 'Nouveau prétiré');
});

test('R395 : sur /fiche/, le titre (bandeau, fiche-titre, onglet) vient de titreDeLaFiche, avec le mode de la fiche vierge', () => {
  const code = lire('../src/scripts/fiche.mjs');
  assert.equal([...code.matchAll(/titreDeLaFiche\(/g)].length, 2, 'bandeau et onglet');
  assert.ok(!/'Nouveau prétiré'|'Prétiré sans nom'/.test(code), 'plus de titre écrit en dur');
  assert.match(code, /document\.title = `\$\{titre\}/);
});
