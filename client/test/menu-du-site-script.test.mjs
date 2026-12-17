// Le script du menu latéral du site (components/MenuDuSite.astro, R319 (2)) : exécuté dans un faux navigateur, tel qu'écrit dans le composant (en ligne, sans import).
//   - écran étroit : le tiroir (bouton à trois barres, voile, page inerte, Échap, focus piégé et rendu, une rubrique touchée l'ouvre) ;
//   - le bouton réduit et rouvre le menu ; cliquer une rubrique de l'en-tête change la liste montrée sans changer de page, et rouvre un menu réduit ;
//   - une entrée à sous-pages se plie et se déplie ; un seul sous-menu ouvert à la fois, au chargement celui de la page courante (R394) ;
//   - le choix réduit / ouvert est gardé en localStorage (l'état des entrées ne l'est plus, R394) (`menu-du-site:etat`), le stockage absent ou illisible est toléré ;
//   - le menu démarre réduit, sans l'écrire, sur une page qui a déjà son menu de gauche et sur un écran étroit ;
//   - les animations ne commencent qu'après le premier affichage ;
//   - les niveaux (R319 (3), lot 4) : une fois le niveau du compte annoncé (`maverick:niveau`), la rubrique de la page est montrée si elle est devenue visible et que le visiteur n'a
//     pas choisi de rubrique, une rubrique devenue cachée est quittée.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { scriptPublic } from './aide-scripts-publics.mjs';

const composant = readFileSync(new URL('../src/components/MenuDuSite.astro', import.meta.url), 'utf8');
const SCRIPT = scriptPublic('menu-du-site');
const CLE = 'menu-du-site:etat';

class Element {
  constructor(attributs = {}, parent = null) {
    this.attributs = new Map(Object.entries(attributs));
    this.parentNode = parent;
    this.ecouteurs = {};
    this.hidden = false;
    this.inert = false;
    this.focuse = 0;
  }
  getAttribute(n) { return this.attributs.has(n) ? this.attributs.get(n) : null; }
  setAttribute(n, v) { this.attributs.set(n, String(v)); }
  hasAttribute(n) { return this.attributs.has(n); }
  addEventListener(type, f) { (this.ecouteurs[type] ??= []).push(f); }
  emettre(type, evenement = {}) { for (const f of this.ecouteurs[type] ?? []) f(evenement); }
  clic(cible = this) { this.emettre('click', { target: cible }); }
  closest(sel) { return sel === 'a[href]' && this.lien ? this : null; }
  getClientRects() { return [1]; }
  focus() { this.focuse += 1; this.document.activeElement = this; }
  scrollIntoView() {}
}

/**
 * Un menu : deux rubriques (jeu, regles), une entrée à sous-pages `jeu/introduction` (contient la page quand `dedans`), une autre `regles/avancees` ; `proprePage` : la
 * page a son menu de gauche ; `etroit` : écran étroit ; `stockage` : le contenu de localStorage (`null` : absent, 'casse' : illisible, 'refuse' : il lève).
 */
function ouvrir({ stockage = {}, proprePage = false, etroit = false, dedans = false, ongletDedans = false, categories = false, categorieDedans = null, ressourcesCourante = false, niveauConnu = undefined, ressourcesLevee = false } = {}) {
  const document = { activeElement: null };
  const nouveau = (attributs, parent) => Object.assign(new Element(attributs, parent), { document });
  const menu = nouveau({ 'data-menu-site': '' });
  const bouton = nouveau({ 'data-menu-reduire': '', 'aria-expanded': 'true', 'aria-label': 'Réduire le menu latéral' }, menu);
  const burger = nouveau({ 'data-menu-burger': '', 'aria-expanded': 'false' });
  burger.hidden = true;
  const voile = nouveau({ 'data-menu-voile': '' });
  voile.hidden = true;
  const groupe = (cle, contient = false, ferme = false, accordeon = null) => {
    const li = nouveau({ 'data-cle': cle, ...(contient ? { 'data-contient-la-page': '' } : {}), ...(ferme ? { 'data-ferme-au-depart': '' } : {}), ...(accordeon ? { 'data-accordeon': accordeon } : {}) }, menu);
    const b = nouveau({ 'data-menu-replier': cle, 'aria-expanded': 'true' }, li);
    return { li, b };
  };
  // R321 (6) : Introduction est repliée au départ comme les autres entrées (`data-ferme-au-depart`), ouverte d'office quand la page courante est dedans ; `avancees` est un
  // groupe sans `data-ferme-au-depart`, ouvert au départ (l'état par défaut d'avant R321 (6) : le script le gère toujours)
  const intro = groupe('jeu/introduction', dedans, true);
  const avancees = groupe('regles/avancees');
  // R321 : une entrée à lien et à chevron (un onglet des Règles), repliée au départ ; `ongletDedans` : la page courante est dans ses sous-entrées
  const onglet = groupe('regles/combat', ongletDedans, true);
  // R321 (6) : les catégories de classes (`data-accordeon="classes"`), repliées au départ, une seule ouverte à la fois ; la catégorie `categorieDedans` contient la page
  const cats = categories ? ['melee', 'distance', 'magiques'].map((k) => groupe(`jeu/classes-${k}`, categorieDedans === k, true, 'classes')) : [];
  const groupes = [intro, avancees, onglet, ...cats];
  const titreJeu = nouveau({ 'data-group': 'jeu' }, menu);
  const titreRegles = nouveau({ 'data-group': 'regles' }, menu);
  titreRegles.hidden = true;
  const listeJeu = nouveau({ 'data-group': 'jeu' }, menu);
  const listeRegles = nouveau({ 'data-group': 'regles' }, menu);
  listeRegles.hidden = true;
  const lienDuMenu = nouveau({ href: '/races/' }, menu);
  lienDuMenu.lien = true;
  const courante = nouveau({ 'aria-current': 'page' }, menu);
  const rubriqueJeu = nouveau({ 'data-group': 'jeu', 'aria-pressed': 'true' });
  const rubriqueRegles = nouveau({ 'data-group': 'regles', 'aria-pressed': 'false' });
  // une rubrique à niveau : cachée au départ (le menu d'un Observateur), la courante de la page quand `ressourcesCourante`
  const rubriqueRessources = nouveau({ 'data-group': 'ressources', 'aria-pressed': 'false', 'data-niveau-menu': 'joueur', ...(ressourcesCourante ? { 'aria-current': 'true' } : {}) });
  rubriqueRessources.hidden = !ressourcesLevee; // `ressourcesLevee` : scripts/compte.mjs a déjà annoncé le niveau avant ce script
  const titreRessources = nouveau({ 'data-group': 'ressources' }, menu);
  titreRessources.hidden = true;
  const listeRessources = nouveau({ 'data-group': 'ressources' }, menu);
  listeRessources.hidden = true;
  const entete = nouveau({});
  entete.getBoundingClientRect = () => ({ bottom: 133 });
  entete.querySelectorAll = () => [burger, rubriqueJeu];
  menu.querySelector = (sel) => {
    if (sel === '[data-menu-reduire]') return bouton;
    if (sel === '[aria-current="page"]') return dedans ? courante : null;
    const m = sel.match(/^\[data-cle="([^"]+)"\]$/);
    return m ? groupes.find((g) => g.li.getAttribute('data-cle') === m[1])?.li ?? null : null;
  };
  menu.querySelectorAll = (sel) => (sel === '[data-menu-replier]' ? groupes.map((g) => g.b) : sel === '[data-group]' ? [titreJeu, titreRegles, titreRessources, listeJeu, listeRegles, listeRessources] : []);
  menu.getBoundingClientRect = () => ({ bottom: 800 });
  // le reste de la page, que le tiroir rend inerte
  const principal = nouveau({});
  const pied = nouveau({});
  const ecrits = [];
  const memoire = { ...stockage };
  const frames = [];
  const classes = new Set();
  const proprietes = {};
  const racine = { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) }, style: { setProperty: (n, v) => { proprietes[n] = v; } } };
  const changements = [];
  const mq = { matches: etroit, addEventListener: (type, f) => changements.push(f) };
  const fenetre = {
    maverickNiveau: niveauConnu,
    localStorage: stockage === null ? undefined : {
      getItem: (k) => {
        if (stockage === 'refuse') throw new Error('stockage refusé');
        return stockage === 'casse' ? '{pas du json' : memoire[k] ?? null;
      },
      setItem: (k, v) => { if (stockage === 'refuse') throw new Error('stockage refusé'); ecrits.push([k, v]); memoire[k] = v; },
    },
    matchMedia: () => mq,
    requestAnimationFrame: (f) => frames.push(f),
    getComputedStyle: () => ({ visibility: 'visible' }),
    addEventListener: () => {},
  };
  if (stockage === null) Object.defineProperty(fenetre, 'localStorage', { get() { throw new Error('pas de stockage'); } });
  const evenements = [];
  Object.assign(document, {
    documentElement: racine,
    querySelector: (sel) => {
      if (sel === '[data-menu-site]') return menu;
      if (sel === '[data-menu-burger]') return burger;
      if (sel === '[data-menu-voile]') return voile;
      if (sel === '.site-header') return entete;
      return sel.includes('main >') ? (proprePage ? nouveau({}) : null) : null;
    },
    querySelectorAll: (sel) => (sel === '.nav-group__toggle' ? [rubriqueJeu, rubriqueRegles, rubriqueRessources] : sel.startsWith('.site-corps') ? [principal, pied] : []),
    addEventListener: (type, f) => { (document.ecouteurs ??= {})[type] ??= []; document.ecouteurs[type].push(f); },
    dispatchEvent: (e) => { evenements.push(e.type); for (const f of document.ecouteurs?.[e.type] ?? []) f(e); },
    emettre: (type, e = {}) => { for (const f of document.ecouteurs?.[type] ?? []) f(e); },
  });
  vm.runInNewContext(SCRIPT, { window: fenetre, document, Event: class { constructor(type) { this.type = type; } }, setTimeout: (f) => frames.push(f), Array });
  const etat = () => JSON.parse(memoire[CLE] ?? 'null');
  const affiche = () => ({ reduit: menu.getAttribute('data-reduit'), bouton: [bouton.getAttribute('aria-expanded'), bouton.getAttribute('aria-label')] });
  return {
    menu, bouton, burger, voile, intro, avancees, rubriqueJeu, rubriqueRegles, rubriqueRessources, titreJeu, titreRegles, titreRessources, listeJeu, listeRegles, listeRessources, ecrits, etat, affiche, frames, principal, pied,
    document, classes, proprietes, evenements, changements, mq, lienDuMenu, courante, entete, onglet, cats,
  };
}

test('R319 (2) : le bouton réduit puis rouvre le menu (aria-expanded et nom du bouton à jour) et l’état est gardé en localStorage', () => {
  const m = ouvrir();
  assert.deepEqual(m.affiche(), { reduit: 'non', bouton: ['true', 'Réduire le menu latéral'] }, 'ouvert au départ');
  m.bouton.clic();
  assert.deepEqual(m.affiche(), { reduit: 'oui', bouton: ['false', 'Afficher le menu latéral'] });
  assert.equal(m.etat().reduit, true, 'gardé d’une page à l’autre');
  m.bouton.clic();
  assert.deepEqual(m.affiche(), { reduit: 'non', bouton: ['true', 'Réduire le menu latéral'] });
  assert.equal(m.etat().reduit, false);
  // une autre page : l'état gardé est relu, sans rien écrire
  m.bouton.clic();
  const suite = ouvrir({ stockage: { [CLE]: JSON.stringify({ reduit: true, replie: [] }) } });
  assert.equal(suite.affiche().reduit, 'oui', 'réduit comme on l’avait laissé');
  assert.deepEqual(suite.ecrits, [], 'rien n’est écrit au chargement');
});

test('R319 (2) : cliquer une rubrique change la liste montrée (sans changer de page), marque la rubrique enfoncée, et rouvre un menu réduit', () => {
  const m = ouvrir({ stockage: { [CLE]: JSON.stringify({ reduit: true, replie: [] }) } });
  assert.equal(m.affiche().reduit, 'oui');
  m.rubriqueRegles.clic();
  assert.deepEqual([m.rubriqueJeu.getAttribute('aria-pressed'), m.rubriqueRegles.getAttribute('aria-pressed')], ['false', 'true'], 'la rubrique dont le menu est montré est enfoncée');
  assert.deepEqual([m.listeJeu.hidden, m.listeRegles.hidden, m.titreJeu.hidden, m.titreRegles.hidden], [true, false, true, false], 'la liste et le nom de la rubrique');
  assert.equal(m.affiche().reduit, 'non', 'rouvert');
  assert.equal(m.etat().reduit, false, 'et gardé');
  // une rubrique cliquée quand le menu est ouvert : il reste ouvert
  m.rubriqueJeu.clic();
  assert.deepEqual([m.listeJeu.hidden, m.listeRegles.hidden], [false, true]);
  assert.equal(m.affiche().reduit, 'non');
});

test('R394 : au chargement, seule l’entrée qui contient la page courante est ouverte ; toutes les autres sont fermées, même celles qu’on avait ouvertes ailleurs', () => {
  const ferme = (g) => [g.b.getAttribute('aria-expanded'), g.li.getAttribute('data-replie')];
  const m = ouvrir();
  for (const g of [m.intro, m.avancees, m.onglet]) assert.deepEqual(ferme(g), ['false', 'oui'], 'sans page dedans : tout est fermé');
  const dedans = ouvrir({ dedans: true, stockage: { [CLE]: JSON.stringify({ reduit: false, replie: ['jeu/introduction'], ouvert: ['regles/avancees', 'regles/combat'] }) } });
  assert.deepEqual(ferme(dedans.intro), ['true', 'non'], 'ouverte d’office : la page courante est dedans, quoi que dise l’ancienne mémoire');
  for (const g of [dedans.avancees, dedans.onglet]) assert.deepEqual(ferme(g), ['false', 'oui'], 'l’ancienne mémoire n’ouvre plus rien');
  assert.deepEqual(dedans.ecrits, [], 'rien n’est écrit au chargement');
  const onglet = ouvrir({ ongletDedans: true });
  assert.deepEqual([ferme(onglet.onglet), ferme(onglet.intro)], [['true', 'non'], ['false', 'oui']]);
});

test('R394 : un seul sous-menu ouvert à la fois : en ouvrir un referme l’autre ; le refermer laisse tout fermé ; rien ne se garde d’une page à l’autre', () => {
  const ouverte = (g) => g.b.getAttribute('aria-expanded') === 'true';
  const m = ouvrir({ dedans: true, categories: true });
  m.avancees.b.clic();
  assert.deepEqual([ouverte(m.avancees), ouverte(m.intro)], [true, false], 'ouvrir une entrée referme celle de la page');
  m.onglet.b.clic();
  assert.deepEqual([ouverte(m.onglet), ouverte(m.avancees), ouverte(m.intro)], [true, false, false]);
  m.cats[1].b.clic();
  assert.deepEqual(m.cats.map(ouverte).concat(ouverte(m.onglet)), [false, true, false, false], 'les catégories de classes suivent la même règle');
  m.cats[1].b.clic();
  assert.deepEqual([m.intro, m.avancees, m.onglet, ...m.cats].map(ouverte), [false, false, false, false, false, false], 'refermée : tout est fermé');
  assert.deepEqual(m.ecrits, [], 'ouvrir ou refermer une entrée n’écrit rien');
  // le choix réduit / ouvert du menu, lui, se garde encore, sans l'état des entrées
  m.bouton.clic();
  assert.deepEqual(m.etat(), { reduit: true });
});

test('R394 : une entrée et sa propre sous-entrée peuvent être ouvertes ensemble ; refermer l’entrée referme aussi sa sous-entrée', () => {
  const ouverte = (g) => g.b.getAttribute('aria-expanded') === 'true';
  const m = ouvrir({ categories: true });
  // les catégories de classes rangées DANS l'entrée `avancees` (comme dans le menu réel : sous-entrées d'une entrée)
  for (const c of m.cats) c.li.parentNode = m.avancees.li;
  m.avancees.b.clic();
  m.cats[0].b.clic();
  assert.deepEqual([ouverte(m.avancees), ouverte(m.cats[0])], [true, true], 'l’entrée reste ouverte quand on ouvre sa sous-entrée');
  m.cats[2].b.clic();
  assert.deepEqual([ouverte(m.avancees), ...m.cats.map(ouverte)], [true, false, false, true], 'entre sous-entrées sœurs : une seule ouverte');
  m.intro.b.clic();
  assert.deepEqual([ouverte(m.intro), ouverte(m.avancees), ...m.cats.map(ouverte)], [true, false, false, false, false], 'ouvrir une autre entrée referme l’entrée et sa sous-entrée');
});

test('R321 (3) : le mode modification ouvre le menu (réduit ou tiroir fermé) le temps de son passage, sans écraser l’état gardé du visiteur, et le remet comme il était', () => {
  const m = ouvrir({ stockage: { [CLE]: JSON.stringify({ reduit: true, replie: [] }) } });
  assert.equal(m.affiche().reduit, 'oui');
  m.document.emettre('menu-du-site:edition', { detail: { actif: true } });
  assert.equal(m.affiche().reduit, 'non', 'ouvert pour modifier');
  m.avancees.b.clic(); // un geste du visiteur pendant le mode : l'état gardé garde SON choix de réduction
  assert.equal(m.etat().reduit, true, 'le choix gardé n’est pas écrasé');
  m.document.emettre('menu-du-site:edition', { detail: { actif: true } });
  m.document.emettre('menu-du-site:edition', { detail: { actif: false } });
  assert.equal(m.affiche().reduit, 'oui', 'remis comme avant');
  // un menu ouvert reste ouvert ; l'écran étroit : le tiroir s'ouvre une fois, puis se referme
  const ouvert = ouvrir();
  ouvert.document.emettre('menu-du-site:edition', { detail: { actif: true } });
  ouvert.document.emettre('menu-du-site:edition', { detail: { actif: false } });
  assert.equal(ouvert.affiche().reduit, 'non');
  const etroit = ouvrir({ etroit: true });
  assert.equal(etroit.classes.has('menu-ouvert'), false);
  etroit.document.emettre('menu-du-site:edition', { detail: { actif: true } });
  assert.equal(etroit.classes.has('menu-ouvert'), true, 'le tiroir s’ouvre');
  etroit.document.emettre('menu-du-site:edition', { detail: { actif: false } });
  assert.equal(etroit.classes.has('menu-ouvert'), false, 'puis se referme');
  assert.deepEqual(etroit.ecrits, [], 'rien d’écrit sur un écran étroit');
  // l'événement sans détail (autre usage) est sans effet
  m.document.emettre('menu-du-site:edition', {});
  assert.equal(m.affiche().reduit, 'oui');
});

test('R319 (2) : sur une page qui a déjà son menu de gauche, et sur écran étroit, le menu démarre réduit sans que cela s’écrive ; la mémoire ne garde pas un choix fait là', () => {
  for (const [nom, options] of [['page à menu propre', { proprePage: true }], ['écran étroit', { etroit: true }]]) {
    const m = ouvrir({ ...options, stockage: { [CLE]: JSON.stringify({ reduit: false, replie: [] }) } });
    assert.equal(m.affiche().reduit, 'oui', `${nom} : réduit, quoi que dise la mémoire`);
    assert.deepEqual(m.ecrits, [], `${nom} : rien d’écrit`);
    m.bouton.clic();
    assert.equal(m.affiche().reduit, 'non', `${nom} : on peut l’ouvrir`);
    m.bouton.clic();
    m.rubriqueRegles.clic();
    assert.equal(m.affiche().reduit, 'non', `${nom} : une rubrique le rouvre`);
    assert.deepEqual(m.ecrits, [], `${nom} : ce choix n’est pas gardé (les autres pages gardent le leur)`);
    // ouvrir une entrée n'écrit rien non plus (R394)
    m.avancees.b.clic();
    assert.deepEqual(m.ecrits, [], `${nom} : l’état des entrées ne se garde pas`);
  }
});

test('le stockage absent, refusé ou illisible est toléré : le menu marche, ouvert, sans rien garder', () => {
  for (const stockage of [null, 'refuse', 'casse', { [CLE]: '"texte"' }, { [CLE]: JSON.stringify({ reduit: 'oui', replie: 'x' }) }]) {
    const m = ouvrir({ stockage });
    assert.equal(m.affiche().reduit, 'non', JSON.stringify(stockage));
    m.bouton.clic();
    assert.equal(m.affiche().reduit, 'oui', 'le bouton marche quand même');
    m.avancees.b.clic();
    assert.equal(m.avancees.li.getAttribute('data-replie'), 'non', 'une entrée s’ouvre quand même');
  }
});

test('les animations ne commencent qu’après le premier affichage (le menu ne se referme pas sous les yeux au chargement)', () => {
  const m = ouvrir({ stockage: { [CLE]: JSON.stringify({ reduit: true, replie: [] }) } });
  assert.equal(m.menu.hasAttribute('data-anime'), false, 'au chargement : pas d’animation');
  assert.equal(m.frames.length, 1);
  m.frames.shift()();
  assert.equal(m.menu.hasAttribute('data-anime'), false, 'pas avant le second affichage');
  m.frames.shift()();
  assert.equal(m.menu.hasAttribute('data-anime'), true);
});

test('le script est en ligne dans le composant, sans import, et ne touche qu’à ce qu’il pose (skill site-version-portable)', () => {
  assert.doesNotMatch(SCRIPT, /\bimport\b|\brequire\(|\bfetch\(/);
  assert.equal((composant.match(/<script\b/g) ?? []).length, 1, 'un seul script');
  assert.match(composant, /<script is:inline src=\{url\('js\/menu-du-site\.js'\)\}><\/script>/, 'un fichier de public/js/ (CSP sans script en ligne)');
  assert.match(SCRIPT, /menu-du-site:etat/, 'la clé du localStorage (à dire sur la page Confidentialité)');
});

// --- le tiroir (écran étroit, R319 (2)) -----------------------------------------------------------------------------------------------------------

test('écran étroit : le bouton à trois barres est montré ; il ouvre le tiroir (page inerte, voile, défilement bloqué, sous l’en-tête), le focus va à l’entrée courante, ou au bouton de fermeture', () => {
  const m = ouvrir({ etroit: true });
  assert.equal(m.menu.hasAttribute('data-js'), true, 'le tiroir demande JavaScript : sans lui, le menu est un bloc ouvert');
  assert.equal(m.burger.hidden, false);
  assert.deepEqual([m.affiche().reduit, m.burger.getAttribute('aria-expanded'), m.voile.hidden, m.classes.has('menu-ouvert')], ['oui', 'false', true, false], 'fermé au départ');
  m.burger.clic();
  assert.deepEqual([m.affiche().reduit, m.burger.getAttribute('aria-expanded'), m.burger.getAttribute('aria-label')], ['non', 'true', 'Fermer le menu latéral']);
  assert.equal(m.voile.hidden, false);
  assert.equal(m.classes.has('menu-ouvert'), true, 'le défilement de la page est bloqué');
  assert.equal(m.proprietes['--entete-bas'], '133px', 'sous l’en-tête');
  assert.deepEqual([m.principal.inert, m.pied.inert], [true, true], 'le reste de la page est inerte');
  assert.equal(m.entete.inert, false, 'l’en-tête, dont les rubriques se touchent, ne l’est pas');
  assert.equal(m.bouton.focuse, 1, 'le focus au bouton de fermeture (pas d’entrée courante)');
  assert.equal(m.bouton.getAttribute('aria-label'), 'Fermer le menu latéral');
  assert.deepEqual(m.evenements, ['menu-du-site:tiroir-ouvert'], 'annoncé (le menu du profil se referme)');
  assert.deepEqual(m.ecrits, [], 'rien d’écrit : un tiroir n’est pas une préférence');
  const courante = ouvrir({ etroit: true, dedans: true });
  courante.burger.clic();
  assert.equal(courante.courante.focuse, 1, 'le focus sur l’entrée courante');
});

test('le tiroir se ferme par le bouton à trois barres, son bouton, le voile, Échap ou le choix d’une entrée, rend le focus au bouton qui l’a ouvert et libère la page', () => {
  const fermetures = [
    ['le bouton à trois barres', (m) => m.burger.clic()],
    ['son bouton', (m) => m.bouton.clic()],
    ['le voile', (m) => m.voile.clic()],
    ['Échap', (m) => m.document.emettre('keydown', { key: 'Escape' })],
    ['le choix d’une entrée', (m) => m.menu.emettre('click', { target: m.lienDuMenu })],
  ];
  for (const [nom, fermer] of fermetures) {
    const m = ouvrir({ etroit: true });
    m.burger.document.activeElement = m.burger;
    m.burger.clic();
    assert.equal(m.principal.inert, true, nom);
    fermer(m);
    assert.deepEqual([m.affiche().reduit, m.voile.hidden, m.classes.has('menu-ouvert'), m.principal.inert, m.pied.inert, m.burger.getAttribute('aria-expanded')], ['oui', true, false, false, false, 'false'], nom);
    assert.ok(m.burger.focuse >= 1, `${nom} : le focus revient au bouton`);
  }
  // une touche autre qu'Échap, ou Échap tiroir fermé : rien
  const m = ouvrir({ etroit: true });
  m.document.emettre('keydown', { key: 'Escape' });
  assert.equal(m.affiche().reduit, 'oui');
  m.burger.clic();
  m.document.emettre('keydown', { key: 'a' });
  assert.equal(m.affiche().reduit, 'non');
});

test('toucher une rubrique ouvre le tiroir sur sa liste ; le focus reste piégé dans l’en-tête et le tiroir (Tab boucle, Maj+Tab aussi)', () => {
  const m = ouvrir({ etroit: true });
  m.rubriqueRegles.clic();
  assert.equal(m.affiche().reduit, 'non', 'ouvert par la rubrique');
  assert.deepEqual([m.listeJeu.hidden, m.listeRegles.hidden], [true, false]);
  assert.equal(m.principal.inert, true);
  // le piège : Tab sur le dernier élément de l'ensemble en-tête + tiroir revient au premier
  const dedans = [m.burger, m.rubriqueJeu, m.bouton];
  m.entete.querySelectorAll = () => [m.burger, m.rubriqueJeu];
  m.menu.querySelectorAll = ((ancien) => (sel) => (sel.startsWith('a[href]') ? [m.bouton] : ancien(sel)))(m.menu.querySelectorAll);
  m.document.activeElement = m.bouton;
  let evite = 0;
  m.document.emettre('keydown', { key: 'Tab', shiftKey: false, preventDefault: () => { evite += 1; } });
  assert.deepEqual([evite, m.burger.focuse], [1, 1], 'après le dernier : le premier');
  m.document.activeElement = m.burger;
  m.document.emettre('keydown', { key: 'Tab', shiftKey: true, preventDefault: () => { evite += 1; } });
  assert.deepEqual([evite, m.bouton.focuse >= 1], [2, true], 'avant le premier : le dernier');
  m.document.activeElement = m.rubriqueJeu;
  m.document.emettre('keydown', { key: 'Tab', shiftKey: false, preventDefault: () => { evite += 1; } });
  assert.equal(evite, 2, 'au milieu : la tabulation suit son cours');
  assert.equal(dedans.length, 3);
});

test('le profil du compte s’ouvre : le tiroir se referme ; passage à un écran large : le tiroir se ferme et l’état gardé revient', () => {
  const m = ouvrir({ etroit: true });
  m.burger.clic();
  m.document.emettre('menu-du-profil:ouvert');
  assert.deepEqual([m.affiche().reduit, m.principal.inert], ['oui', false]);
  m.burger.clic();
  assert.equal(m.affiche().reduit, 'non');
  m.mq.matches = false;
  for (const f of m.changements) f();
  assert.deepEqual([m.affiche().reduit, m.classes.has('menu-ouvert'), m.principal.inert, m.voile.hidden], ['non', false, false, true], 'grand écran : le menu latéral ouvert (rien de gardé)');
  m.mq.matches = true;
  for (const f of m.changements) f();
  assert.equal(m.affiche().reduit, 'oui', 'étroit : le tiroir fermé');
});

// --- Les niveaux (R319 (3), lot 4) -------------------------------------------------------------------------------------------------------------------
// scripts/compte.mjs montre ou cache les éléments à `data-niveau-menu` (les rubriques ici : `hidden` ôté), puis annonce le niveau (`maverick:niveau`) : le script du menu s'y fie.

/** Le niveau est connu et la rubrique Ressources est visible (un Joueur ou plus) : ce que scripts/compte.mjs fait avant d'annoncer. */
function annoncer(m, { ressourcesVisible = true } = {}) {
  m.rubriqueRessources.hidden = !ressourcesVisible; // le bouton seul : compte.mjs ne touche ni la liste ni le titre
  m.document.emettre('maverick:niveau', { detail: ressourcesVisible ? 'joueur' : 'observateur' });
}
const montree = (m) => [m.rubriqueJeu, m.rubriqueRegles, m.rubriqueRessources].filter((r) => r.getAttribute('aria-pressed') === 'true').map((r) => r.getAttribute('data-group'));
const listesMontrees = (m) => [m.listeJeu, m.listeRegles, m.listeRessources].filter((l) => !l.hidden).map((l) => l.getAttribute('data-group'));

test('R319 (3) : le niveau du compte rend visible la rubrique de la page, et l’on n’a rien choisi : son menu est montré (le build montrait Le Jeu)', () => {
  const m = ouvrir({ ressourcesCourante: true });
  assert.deepEqual([montree(m), listesMontrees(m)], [['jeu'], ['jeu']], 'le menu d’un Observateur au départ');
  annoncer(m);
  assert.deepEqual([montree(m), listesMontrees(m)], [['ressources'], ['ressources']], 'la liste de la rubrique de la page, les autres cachées');
  assert.deepEqual([m.titreJeu.hidden, m.titreRessources.hidden], [true, false], 'son titre aussi');
  assert.deepEqual(m.ecrits, [], 'rien n’est écrit : ce n’est pas un choix du visiteur');
});

test('R319 (3) : un Observateur garde le menu du build (la rubrique de la page lui est cachée), sans erreur', () => {
  const m = ouvrir({ ressourcesCourante: true });
  annoncer(m, { ressourcesVisible: false });
  assert.deepEqual([montree(m), listesMontrees(m)], [['jeu'], ['jeu']]);
  assert.equal(m.rubriqueRessources.hidden, true);
});

test('R319 (3) : une rubrique que le visiteur a choisie n’est pas quittée quand le niveau arrive ; une page sans rubrique (accueil) ne change rien', () => {
  const choisi = ouvrir({ ressourcesCourante: true });
  choisi.rubriqueRegles.clic();
  annoncer(choisi);
  assert.deepEqual(montree(choisi), ['regles'], 'son choix l’emporte sur la rubrique de la page');
  const accueil = ouvrir();
  annoncer(accueil);
  assert.deepEqual([montree(accueil), listesMontrees(accueil)], [['jeu'], ['jeu']], 'aucune rubrique courante : Le Jeu reste montré');
});

test('R319 (3) : une rubrique montrée qui devient cachée (un Créateur se voit Observateur) est quittée pour celle de la page si elle est visible, sinon la première visible ; revenir la rend', () => {
  const m = ouvrir({ ressourcesCourante: true });
  annoncer(m);
  m.rubriqueRessources.clic();
  assert.deepEqual(montree(m), ['ressources']);
  annoncer(m, { ressourcesVisible: false });
  assert.deepEqual([montree(m), listesMontrees(m)], [['jeu'], ['jeu']], 'la première visible (celle de la page est cachée)');
  // la rubrique choisie par clic puis cachée : même sans choix, la première visible
  const autre = ouvrir({ ressourcesCourante: false });
  autre.rubriqueRessources.hidden = false;
  autre.rubriqueRegles.clic();
  autre.rubriqueRegles.hidden = true;
  autre.document.emettre('maverick:niveau', { detail: 'observateur' });
  assert.deepEqual(montree(autre), ['jeu']);
  // choisir ensuite la rubrique de la page : elle reste montrée
  m.rubriqueRessources.hidden = false;
  m.rubriqueRessources.clic();
  assert.deepEqual(montree(m), ['ressources']);
});

test('R319 (3) : le niveau annoncé avant le chargement du menu (propriété `maverickNiveau`) s’applique aussitôt ; sans niveau annoncé, rien ne change', () => {
  const sans = ouvrir({ ressourcesCourante: true });
  assert.deepEqual(montree(sans), ['jeu']);
  const deja = ouvrir({ ressourcesCourante: true, niveauConnu: 'joueur', ressourcesLevee: true });
  assert.deepEqual([montree(deja), listesMontrees(deja)], [['ressources'], ['ressources']], 'la rubrique de la page, sans attendre l’événement');
  const cachee = ouvrir({ ressourcesCourante: true, niveauConnu: 'observateur' });
  assert.deepEqual(montree(cachee), ['jeu']);
});

