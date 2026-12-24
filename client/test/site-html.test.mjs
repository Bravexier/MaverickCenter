// Site CONSTRUIT (client/dist/) : adresses sans le préfixe /wiki/ (demande du propriétaire), logo officiel dans l'en-tête et en icône.
// Ce test lit le site construit : il ne tourne qu'après `npm run build` (la CI l'exécute juste après) et se saute sinon.
//   node --test test/site-html.test.mjs
import { codesDesModules, scriptPublic } from './aide-scripts-publics.mjs';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { IDS_DES_ECUS } from '../src/lib/ecus.mjs';
import { estExclue, TITRE_DE_L_ACCUEIL } from '../src/lib/referencement.mjs';
import { adresseDeLaPageEnBase, anciennesAdresses } from '../src/lib/adresses-db.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { morceauxDuChapitre } from '../src/lib/guide.mjs';
import { htmlAvecMotsCles, htmlDeLIcone, lireBalises, pageAvecMotsCles, texteSansBalises, vocabulaireDesMotsCles } from '../src/lib/mots-cles-balises.mjs';
import { chargerVocabulaire, elementsDesMotsCles, lireUnMotCle } from '../src/lib/mots-cles-db.mjs';
import { classeDuMotCle } from '../src/lib/mots-cles-liens.mjs';
import { cssDesMotsClesDuSite } from '../src/lib/couleur-de-la-page.mjs';
import { lignesDeNotes, trierVersions } from '../src/lib/notes-de-version.mjs';
import {
  ADRESSES_DU_PLAN_PRECEDENT, ANCRES_DES_PAGES_ABSORBEES, PAGES_ABSORBEES, PAGES_DE_LA_CREATION, PAGES_ECLATEES_DU_GUIDE, pageDuGuideALAdresse, pagesEclateesDuGuide, PAGES_RETIREES, PAGES_SUPPRIMEES, PAR_OU_COMMENCER, partieDeLaPage,
} from '../src/lib/livres.mjs';
import { cheminDePage } from '../src/lib/metiers.mjs';
import { classeDePartie, classesDeLaPalette, cssDeLaPalette, cssDesFamilles, cssDuMenu } from '../src/lib/palette-css.mjs';
import { cssDesAttributs } from '../src/lib/attributs-couleurs.mjs';
import { htmlDeLaNote } from '../src/lib/notes-de-version-rendu.mjs';
import { htmlAvecMonnaies, MONNAIES_DU_JEU } from '../src/lib/monnaies.mjs';
import { rendreCommeLeGuide } from './aide-rendu-du-site.mjs';
import { idDuMotCleNomme } from './aide-mots-cles.mjs';
import { entreesDeLaListe, listeDeLaRubrique, menuLateral, rubriquesAuNiveau, rubriquesDeLEntete, sousEntreesDeLaListe } from './aide-menu-html.mjs';
import { MENU_DU_PROFIL, NAV, entreesAPlat } from '../src/lib/nav.mjs';
import { lirePageConstruite } from './aide-bestiaire.mjs';

const dist =fileURLToPath(new URL('../dist/', import.meta.url));
const present = existsSync(join(dist, 'index.html'));
const options = present ? {} : { skip: 'site non construit (npm run build)' };

/**
 * Les ids des intertitres que la page du guide `id` tire de son texte courant, calculés comme au build : le texte coupé à ses blocs
 * (lib/guide.mjs#morceauxDuChapitre, comme components/guide/PageDuGuide.astro), chaque morceau rendu par le processeur du site
 * (test/aide-rendu-du-site.mjs#rendreCommeLeGuide : l'id vient du texte affiché de l'intertitre, lien, emphase ou monnaie compris). Une page absente de la
 * base échoue (jamais une liste vide qui ferait passer le contrôle sans rien vérifier).
 */
async function intertitresRendus(id) {
  const ligne = id ? ouvrirBase().prepare('SELECT corps_md FROM page WHERE id = ?').get(id) : undefined;
  assert.ok(ligne, `${id} : la page du guide visée par le renvoi, dans la base`);
  const ids = [];
  for (const m of morceauxDuChapitre(ligne.corps_md ?? '')) {
    if ('markdown' in m) ids.push(...[...(await rendreCommeLeGuide(m.markdown)).matchAll(/<h[2-6] id="([^"]+)"/g)].map((x) => x[1]));
  }
  return ids;
}
/**
 * L'ancre `ancre` d'un renvoi vers la page construite `rel` (page du guide `id`) : un intertitre de la page porte cet id si et seulement si le texte
 * courant de la page a cet intertitre (le site de dev renomme et retire les intertitres : leur existence se contrôle sur l'état d'import,
 * test/livres.test.mjs). Toujours une assertion, jamais un saut.
 */
async function verifierLAncre(rel, id, ancre, quoi) {
  const echappee = ancre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dansLaPage = new RegExp(`<h[2-6] id="${echappee}"`).test(lire(rel));
  assert.equal(dansLaPage, (await intertitresRendus(id)).includes(ancre), `${quoi} : #${ancre} sur /${rel} si et seulement si le texte courant de ${id} a cet intertitre`);
}

const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
// /bestiaire/ charge ses cartes à la demande (lib/bestiaire-fragments.mjs) : les contrôles du site construit la lisent toutes cartes ouvertes
const lirePage = (fichier) => lirePageConstruite(dist, fichier);
const lire = (rel) => lirePage(join(dist, rel));
/** R356 : un build de production ne construit pas /debug/ (lib/mode-site.mjs#dossiersRetiresDuBuild) : son absence dit le mode du site construit. */
const construitEnProduction = () => !existsSync(join(dist, 'debug', 'index.html'));

test('les pages sont à la racine du site, plus sous /wiki/', options, () => {
  assert.ok(!existsSync(join(dist, 'wiki')), 'dossier dist/wiki/');
  for (const rel of ['races/index.html', 'races/nain/index.html', 'magies/magie-du-feu/index.html', 'classes/index.html', 'pages/index.html']) {
    assert.ok(existsSync(join(dist, rel)), rel);
  }
  const avecWiki = walk(dist)
    .filter((f) => f.endsWith('.html') || f.endsWith('.json'))
    .filter((f) => /(?:href|action|src)="\/wiki\/|"path":"wiki\//.test(lirePage(f)));
  assert.deepEqual(avecWiki, [], 'aucun lien vers /wiki/');
  assert.match(lire('races/nain/index.html'), /<a href="\/">Accueil<\/a> › <a href="\/races\/">Races<\/a>/, 'fil d’Ariane');
});

test('plus rien sous /guide/ (éclatement du guide, 2026-10-18) : ni page, ni lien, ni adresse dans l’index de la recherche', options, () => {
  assert.ok(!existsSync(join(dist, 'guide')), 'dossier dist/guide/');
  const avecGuide = walk(dist)
    .filter((f) => f.endsWith('.html') || f.endsWith('.json'))
    .filter((f) => /(?:href|action|src)="\/guide\/|"path":"guide\//.test(lirePage(f)));
  assert.deepEqual(avecGuide.map((f) => relative(dist, f)), [], 'aucun lien vers /guide/');
  const guide = JSON.parse(lire('search-index.json')).filter((e) => e.type === 'Guide');
  // une entrée par page du guide de la base (le site de dev en crée et en supprime : le nombre suit la base, pas un seuil) ; une page d'exemple ne
  // compte que si elle est construite (le build de la CI tourne avec HIDE_EXAMPLES=1, que `node --test` ne reçoit pas)
  const duGuide = ouvrirBase({ sansExemples: false }).prepare("SELECT id, statut FROM page WHERE type = 'guide'").all()
    .filter((p) => p.statut !== 'example' || existsSync(join(dist, cheminDePage(p.id), 'index.html')));
  assert.ok(guide.length > 0 && guide.length === duGuide.length, `${guide.length} pages du guide dans l’index, ${duGuide.length} dans la base`);
  assert.ok(guide.every((e) => /^(?:decouvrir|regles|mj)\//.test(e.path)), 'les pages du guide à leurs nouvelles adresses');
});

test('la page 404 renvoie les anciennes adresses /wiki/… vers les nouvelles', options, async () => {
  const html = lire('404.html');
  assert.match(html, /<p id="introuvable" data-base="\/" data-renvois="[^"]*" data-eclatees="[^"]*">/);
  assert.ok(codesDesModules(html, dist).some((c) => /location\.replace/.test(c)), 'le script de la page (un fichier de _astro/) redirige');
  // les anciennes adresses du guide (/guide/, /guide/<slug>/) : une par page du guide de l'index de la recherche, vers sa nouvelle adresse ; puis
  // /guide/<slug>/ de chaque page fusionnée dans une autre, les adresses des plans précédents (dont /decouvrir/<étape>/ et /regles/avancees/<slug>/,
  // R184) et celles du Lexique
  const decoder = (nom) => JSON.parse(html.match(new RegExp(`data-${nom}="([^"]*)"`))[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
  const renvois = decoder('renvois');
  assert.equal(renvois['guide/'], 'decouvrir/');
  const guide = JSON.parse(lire('search-index.json')).filter((e) => e.type === 'Guide');
  for (const e of guide) {
    const slug = Object.keys(renvois).find((k) => renvois[k] === e.path);
    assert.ok(slug && slug.startsWith('guide/'), `${e.path} : renvoi absent`);
  }
  const adressesRetirees = Object.values(PAGES_RETIREES).flatMap((p) => p.adresses);
  // une adresse des plans précédents n'est renvoyée que si sa page (ou celle qui l'absorbe) est construite : sans les pages d'exemple
  // (HIDE_EXAMPLES=1, build de la CI), /regles/avancees/utiliser-ce-wiki/ (la fixture) ne l'est pas
  const construite = (id) => existsSync(join(dist, cheminDePage(PAGES_ABSORBEES[id] ?? id), 'index.html'));
  const precedentes = Object.entries(ADRESSES_DU_PLAN_PRECEDENT).filter(([, id]) => construite(id)).length;
  // les pages renommées (R316) : chaque ancienne adresse sans ancre de page_ancienne_adresse dont la page est construite renvoie à son adresse d'aujourd'hui
  // (lue en base) quand les deux diffèrent ; une adresse déjà renvoyée par un autre plan n'est comptée qu'une fois
  const dejaRenvoyees = new Set([...Object.keys(PAGES_ABSORBEES).map((a) => `${a}/`), ...Object.keys(ADRESSES_DU_PLAN_PRECEDENT), ...adressesRetirees]);
  const baseDesAdresses = ouvrirBase({ sansExemples: false });
  const renommees = new Set(anciennesAdresses(baseDesAdresses).filter(({ adresse, page_id: id }) => {
    const aujourdhui = adresseDeLaPageEnBase(baseDesAdresses, id).replace(/^\//, '');
    return !adresse.includes('#') && !adresse.startsWith('guide/') && !dejaRenvoyees.has(adresse) && adresse !== aujourdhui && existsSync(join(dist, aujourdhui, 'index.html'));
  }).map((a) => a.adresse)).size;
  assert.equal(Object.keys(renvois).length, guide.length + 1 + Object.keys(PAGES_ABSORBEES).length + precedentes + adressesRetirees.length + renommees);
  for (const [adresse, id] of Object.entries(ADRESSES_DU_PLAN_PRECEDENT)) assert.equal(Object.hasOwn(renvois, adresse), construite(id), `${adresse} : renvoyée si et seulement si ${id} est construite`);
  // le Lexique, devenu des mots-clés (migration 0090, « Supprime la page lexique. ») : ses adresses menaient à /recherche/ (« Rediriger vers
  // /recherche/ »), elles mènent au Glossaire depuis qu'il a sa page (réponses du propriétaire du 2026-11-06)
  assert.equal(renvois['regles/lexique/'], 'regles/glossaire/');
  assert.equal(renvois['guide/lexique/'], 'regles/glossaire/');
  assert.ok(!existsSync(join(dist, 'regles', 'lexique')), '/regles/lexique/ n’est plus construite');
  for (const ancienne of Object.keys(PAGES_ABSORBEES)) {
    const slug = ancienne.slice('guide/'.length);
    // chaque ancienne adresse du plan précédent de la page (/decouvrir/le-jeu-de-role/, /regles/avancees/resistance-faiblesse-magie/) mène au même endroit
    for (const [adresse, id] of Object.entries(ADRESSES_DU_PLAN_PRECEDENT)) {
      if (id === ancienne) assert.equal(renvois[adresse], renvois[`${ancienne}/`], `${ancienne} : ${adresse} et /guide/${slug}/ mènent au même endroit`);
    }
    // … à la page qui l'absorbe, à l'intertitre où se lit son contenu s'il est nommé (ANCRES_DES_PAGES_ABSORBEES)
    const [chemin, ancre] = renvois[`${ancienne}/`].split('#');
    assert.equal(chemin, cheminDePage(PAGES_ABSORBEES[ancienne]), ancienne);
    assert.equal(ancre, ANCRES_DES_PAGES_ABSORBEES[ancienne], ancienne);
    // la page construite ; l'intertitre visé y porte son id tant que le texte courant de la page l'a (verifierLAncre)
    assert.ok(existsSync(join(dist, chemin, 'index.html')), `${ancienne} : /${chemin} construite`);
    if (ancre) await verifierLAncre(join(chemin, 'index.html'), PAGES_ABSORBEES[ancienne], ancre, ancienne);
    for (const dossier of ['decouvrir', 'regles', join('regles', 'avancees')]) assert.ok(!existsSync(join(dist, dossier, slug)), `${ancienne} : plus construite sous /${dossier}/`);
  }
  // R184 : plus de Règles avancées ; /regles/avancees/ mène au Mode Hyper, chacune de ses pages à son adresse à plat ; les six étapes de la création, de
  // nouveau des pages, depuis leurs adresses de Découvrir
  assert.ok(!existsSync(join(dist, 'regles', 'avancees')), '/regles/avancees/ n’est plus construite');
  assert.equal(renvois['regles/avancees/'], 'regles/le-mode-hyper/');
  assert.equal(renvois['regles/avancees/meteo/'], 'regles/meteo/');
  assert.equal(renvois['regles/avancees/resistance-faiblesse-magie/'], 'regles/resistances-et-faiblesses/');
  assert.equal(renvois['decouvrir/premiers-sorts/'], 'regles/premiers-sorts/');
  // les pages supprimées (R184 (9), R185 (6) : « page 404 ») : ni construites ni renvoyées
  for (const supprimee of PAGES_SUPPRIMEES) {
    const slug = supprimee.slice('guide/'.length);
    // un segment d'adresse, pas une sous-chaîne : « postures » (supprimée le 2026-11-06, migration 0094) est dans « les-postures », qui garde ses adresses
    const aPourSegment = (adresse) => adresse.split(/[/?#]/).includes(slug);
    assert.ok(Object.keys(renvois).every((k) => !aPourSegment(k)) && Object.values(renvois).every((v) => !aPourSegment(v)), `${supprimee} : aucun renvoi`);
    assert.ok(!existsSync(join(dist, 'regles', slug)), `${supprimee} : plus construite`);
  }
  // les pages découpées en plusieurs (data-eclatees, avec celles de l'équipement) : « Créer son personnage » des six étapes, « Les situations avancées »
  const eclatees = decoder('eclatees');
  // sans les cibles absentes (une page des Règles supprimée sur le site de dev : son ancienne adresse donne la 404, R185 (6) ; pagesEclateesDuGuide)
  const presentes = pagesEclateesDuGuide((id) => construite(id));
  for (const adresse of Object.keys(PAGES_ECLATEES_DU_GUIDE)) assert.deepEqual(eclatees[adresse], presentes[adresse], adresse);
  for (const { defaut, anciennesAncres } of Object.values(presentes)) {
    for (const cible of [defaut, ...Object.values(anciennesAncres)]) {
      const [chemin, ancre] = cible.split('#');
      assert.ok(existsSync(join(dist, chemin, 'index.html')), `${cible} : page construite`);
      // l'intertitre visé y porte son id tant que le texte courant de sa page l'a (verifierLAncre)
      if (ancre) await verifierLAncre(join(chemin, 'index.html'), pageDuGuideALAdresse(chemin), ancre, cible);
    }
  }
  // « Les boss et leurs postures », supprimée le 2026-11-06 (migration 0094) : son ancienne section mène à « ## Les boss » de la page des postures
  assert.equal(eclatees['guide/situations-avancees/'].anciennesAncres['les-boss-et-leurs-postures'], 'regles/les-postures/#les-boss');
  assert.ok(!existsSync(join(dist, 'decouvrir', 'creer-son-personnage')), '/decouvrir/creer-son-personnage/ n’est plus construite');
  assert.equal(renvois['decouvrir/campagne-ou-scenario-one-shot/'], 'mj/campagne-ou-scenario-one-shot/');
  // la page Liens, supprimée le 2026-10-22 : son ancienne adresse n'est plus renvoyée nulle part (réponse du propriétaire du 2026-10-23 : « supprimer ce
  // lien ») ; ses blocs, aux mêmes ancres, sont sur l'accueil (« Ces 3 blocs auraient plus leur place dans l'onglet d'acceuil. »), plus sur Bienvenue
  assert.equal(Object.hasOwn(renvois, 'decouvrir/liens/'), false, 'plus de renvoi de /decouvrir/liens/');
  assert.ok(!existsSync(join(dist, 'decouvrir', 'liens')), '/decouvrir/liens/ n’est plus construite');
  // « Rejoindre une partie », effacée le 2026-11-05 (« Efface la page "Rejoindre une partie" et son lien. ») : plus construite, son adresse n'est
  // renvoyée nulle part (réponse du propriétaire : « Page 404 (Recommandé) »), comme celle de la page Liens
  assert.ok(!existsSync(join(dist, 'decouvrir', 'rejoindre-une-partie')), '/decouvrir/rejoindre-une-partie/ n’est plus construite');
  assert.ok(Object.keys(renvois).every((k) => !k.includes('rejoindre-une-partie')), 'aucun renvoi de « Rejoindre une partie »');
  for (const ancre of ['lien-discord', 'lien-tipeee', 'prochaine-rencontre']) {
    assert.match(lire('index.html'), new RegExp(` id="${ancre}"`), `${ancre} : sur l’accueil`);
    assert.doesNotMatch(lire('decouvrir/index.html'), new RegExp(` id="${ancre}"`), `${ancre} : plus sur Bienvenue`);
  }
  assert.ok(Object.values(renvois).every((c) => !c.startsWith('guide/') && existsSync(join(dist, c.split('#')[0], 'index.html'))), 'chaque renvoi mène à une page construite');
});

test('en-tête : le logo à la place du titre, les rubriques à côté sur une seule ligne ; le menu latéral hors de la bande, à gauche de la page ; le logo en icône', options, () => {
  const html = lire('index.html');
  const entete = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.match(entete, /<a class="brand" href="\/"><img src="\/logo\.webp" alt="Maverick Center" width="\d+" height="\d+"\s*\/?><\/a>/);
  assert.ok(entete.indexOf('class="site-nav"') > entete.indexOf('class="site-header__menu"'), 'les rubriques dans la même bande que le logo');
  assert.ok(!entete.includes('site-nav__items') && !entete.includes('<nav class="menu-site'), 'R319 (1) : plus de deuxième ligne dans l’en-tête');
  // le bouton à trois barres du tiroir (écran étroit) est dans l'en-tête, avant le logo, caché jusqu'à ce que le script du menu le montre
  assert.ok(entete.indexOf('data-menu-burger') >= 0 && entete.indexOf('data-menu-burger') < entete.indexOf('class="brand"'));
  assert.match(entete, /<button type="button" class="menu-site__burger" aria-expanded="false" aria-controls="menu-du-site" aria-label="[^"]+" data-menu-burger hidden>/);
  assert.ok(html.includes('data-menu-voile'), 'le voile du tiroir, avant le menu');
  // le menu latéral : après l'en-tête, avant la page, dans le même cadre
  assert.match(html, /<\/header><div class="site-corps"><div class="menu-site__voile" data-menu-voile hidden><\/div><nav class="menu-site" id="menu-du-site" aria-label="[^"]+" data-menu-site>/);
  assert.ok(html.indexOf('<nav class="menu-site"') < html.indexOf('<main') && html.indexOf('</main>') < html.indexOf('<footer'));
  assert.equal(html.match(/<script src="[^"]*\/js\/menu-du-site\.js"><\/script>/g).length, 1, 'un seul script du menu (fichier public/js/, CSP sans script en ligne)');
  assert.doesNotMatch(scriptPublic('menu-du-site'), /\bimport\b/, 'sans import (version portable : remis en ligne)');
  assert.match(scriptPublic('menu-du-site'), /menu-du-site:etat/);
  assert.match(html, /<link rel="icon" type="image\/png" sizes="32x32" href="\/favicon\.png"/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png"/);
  for (const fichier of ['logo.webp', 'favicon.png', 'apple-touch-icon.png']) assert.ok(existsSync(join(dist, fichier)), fichier);
  assert.ok(!existsSync(join(dist, 'favicon.svg')), 'ancienne icône retirée');
});

test('R319 : plus de barre de recherche, cinq rubriques ; une liste par rubrique rendue côté serveur, la bonne montrée ; entrées de la rubrique de la page marquées', options, () => {
  const html = lire('index.html');
  const entete = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.ok(!/<form|type="search"/.test(entete), 'aucun formulaire de recherche dans l’en-tête');
  assert.deepEqual(rubriquesDeLEntete(html).map((r) => `${r.cle} ${r.libelle}`), NAV.map((g) => `${g.key} ${g.label}`));
  // R319 (3), lot 4 : le build écrit le menu d'un Observateur ; le bouton d'une rubrique à niveau et une entrée à niveau portent data-niveau-menu et hidden (jamais la liste ni le titre : le script du menu latéral les règle seul), que scripts/compte.mjs lève selon le niveau du compte
  assert.deepEqual(rubriquesAuNiveau(html), NAV.map((g) => ({ cle: g.key, niveau: g.niveau ?? null, cachee: Boolean(g.niveau) })));
  assert.ok(!/<(?:p|ul) class="menu-site__(?:titre|liste)"[^>]*data-niveau-menu/.test(menuLateral(html)), 'ni les listes ni les titres du menu latéral : ils suivent la rubrique montrée');
  for (const g of NAV) {
    // une entrée du site de dev seulement (`devSeulement`, Debug et Paramètres) n'est pas au menu d'un build de production
    const voulues = g.items.filter((i) => i.niveau && !(i.devSeulement && construitEnProduction()));
    const lues = entreesDeLaListe(listeDeLaRubrique(html, g.key)).filter((e) => e.niveau);
    assert.deepEqual(lues.map((e) => e.niveau), voulues.map((i) => i.niveau), `${g.key} : les entrées à niveau, cachées au départ`);
    assert.deepEqual(lues.map((e) => e.href), voulues.map((i) => (i.path ? `/${i.path}` : null)), `${g.key} : leurs liens sont dans la page (cachés, jamais retirés : le navigateur les montre)`);
  }
  // le menu du profil : ses entrées à niveau, et le choix du Créateur (niveau réel)
  assert.match(html, /<li data-categorie="connecte" data-niveau-menu="createur" data-niveau-reel hidden><label class="site-compte__choix">[^<]+<select class="site-compte__niveau" data-voir-en-tant-que>/);
  assert.equal([...html.matchAll(/<li data-categorie="connecte" data-niveau-menu="(?:joueur|mj|createur)"/g)].length, MENU_DU_PROFIL.flat().filter((e) => e.niveau && !(e.prodSeulement && !construitEnProduction())).length, 'chaque entrée à niveau du profil (« Site de dev » : la production seulement)');
  // l'accueil et les pages du menu du profil : aucune rubrique courante, le menu des Règles montré (R385 : la première rubrique)
  for (const rel of ['index.html', 'recherche/index.html', 'regles/glossaire/index.html']) {
    assert.deepEqual(rubriquesDeLEntete(lire(rel)).filter((r) => r.montree || r.courante), [{ cle: 'regles', libelle: 'Règles', montree: true, courante: false }], rel);
  }
  // une liste par rubrique, toutes rendues, une seule visible (`hidden` sur les autres)
  assert.deepEqual([...menuLateral(html).matchAll(/<ul class="menu-site__liste" data-group="([^"]+)"( hidden)?/g)].map((m) => `${m[1]}${m[2] ? ' caché' : ''}`),
    ['regles', 'personnages caché', 'ressources caché', 'monde caché', 'taverne caché']);
  // le bouton de réduction, ouvert au départ (sans JavaScript, le menu est ouvert) ; le titre de la rubrique montrée
  assert.match(menuLateral(html), /<button type="button" class="menu-site__reduire" aria-expanded="true" aria-controls="menu-du-site-contenu" aria-label="[^"]+" data-menu-reduire>/);
  assert.match(menuLateral(html), /<p class="menu-site__titre" data-group="regles">Règles<\/p>/);
  // la Taverne : ses pages, par adresse ; Debug au menu du site de dev seulement (lib/nav.mjs#entreesVisibles) ; un build de production (SITE_MODE=prod) a la page réservée
  const production = construitEnProduction();
  assert.deepEqual(entreesDeLaListe(listeDeLaRubrique(html, 'taverne')).filter((e) => e.href).map((e) => e.href), ['/galeries/', '/archives/', ...(production ? [] : ['/debug/', '/parametres/'])]);
  // une entrée « bientôt » : ni lien ni page
  assert.ok(entreesDeLaListe(listeDeLaRubrique(html, 'taverne')).some((e) => e.bientot && e.href === null));
  // les entrées à sous-pages : un bouton qui déplie, les sous-pages dans un bloc nommé par lui
  const regles = listeDeLaRubrique(html, 'regles');
  const personnages = listeDeLaRubrique(html, 'personnages');
  assert.match(regles, /<li class="menu-site__groupe" data-cle="regles\/introduction"( data-contient-la-page)? data-ferme-au-depart><button type="button" class="menu-site__replier" aria-expanded="true" aria-controls="(menu-du-site-regles-introduction)" data-menu-replier="regles\/introduction">/);
  assert.ok(regles.includes('<div class="menu-site__sous" id="menu-du-site-regles-introduction">'));
  assert.ok(entreesDeLaListe(regles).slice(0, 2).every((e) => e.href && e.motCle), 'Découvrir et L’univers : des liens de mot-clé, sous Introduction');
  // un lien de mot-clé (R319 (4)) : la balise d'un texte, l'infobulle sur le côté ; un lien simple pour une entrée sans mot-clé
  assert.match(personnages, /<a data-placement="cote" class="mot-cle[^"]*" href="\/races\/" data-mot-cle="[^"]+"/);
  assert.match(personnages, /<a class="menu-site__lien" href="\/pretires\/">/, 'R395 : Personnages prétirés ouvre la page des prétirés');
  // une ressource hors menu ouvre les Ressources ; Autres en dernière entrée
  // R319 (3) : Ressources est une rubrique [J] : le build écrit le menu d'un Observateur (Règles montré) ; scripts/compte.mjs montre celle de la page à un Joueur
  assert.deepEqual(rubriquesDeLEntete(lire('ressources/alchimie/index.html')).filter((r) => r.montree || r.courante), [{ cle: 'regles', libelle: 'Règles', montree: true, courante: false }, { cle: 'ressources', libelle: 'Ressources', montree: false, courante: true }]);
  const autres = lire('ressources/index.html');
  assert.deepEqual(rubriquesDeLEntete(autres).filter((r) => r.courante).map((r) => r.cle), ['ressources'], 'la liste des pages de ressources ouvre les Ressources');
  const ressources = entreesDeLaListe(listeDeLaRubrique(autres, 'ressources'));
  assert.deepEqual([ressources.at(-1).href, ressources.at(-1).courant], ['/ressources/', 'page'], 'Autres, en dernière entrée, courante');
  assert.equal(ressources.filter((e) => e.courant).length, 1);
  // Les familiers : adresse plus longue que ressources/, donc Personnages ; son entrée est courante
  const familiers = lire('ressources/familiers/index.html');
  assert.deepEqual(rubriquesDeLEntete(familiers).filter((r) => r.montree || r.courante).map((r) => [r.cle, r.montree, r.courante]), [['personnages', true, true]]);
  assert.deepEqual(entreesDeLaListe(listeDeLaRubrique(familiers, 'personnages')).filter((e) => e.courant).map((e) => [e.href, e.courant]), [['/ressources/familiers/', 'page']]);
  // le générateur de fiche n'a pas d'entrée (R319 (6)) : aucune entrée n'y mène, et sa page est des Personnages
  assert.ok(!NAV.flatMap((g) => entreesAPlat(g.items)).some((e) => e.path === 'fiche/'));
  assert.ok(!entreesDeLaListe(menuLateral(html)).some((e) => e.href === '/fiche/'));
  assert.deepEqual(rubriquesDeLEntete(lire('fiche/index.html')).filter((r) => r.courante).map((r) => r.cle), ['personnages']);
  // l'Artisanat (une page de l'onglet Exploration) : une entrée des Ressources, courante ; l'onglet du plan est marqué dans sa liste (`aria-current="true"`)
  const artisanat = lire('regles/artisanat/index.html');
  assert.deepEqual(rubriquesDeLEntete(artisanat).filter((r) => r.courante).map((r) => r.cle), ['ressources']);
  assert.deepEqual(entreesDeLaListe(listeDeLaRubrique(artisanat, 'ressources')).filter((e) => e.courant).map((e) => [e.href, e.courant]), [['/regles/artisanat/', 'page']]);
  assert.deepEqual(entreesDeLaListe(listeDeLaRubrique(artisanat, 'regles')).filter((e) => e.courant).map((e) => e.courant), ['true'], 'l’onglet Exploration, qui y mène');
});

test('R321 : sur toutes les pages, les entrées d’onglet des Règles et « Les races » portent leurs sous-entrées, repliées (chevron) sauf celle qui contient la page ; la chronologie garde son menu propre', options, () => {
  const sous = (rel) => sousEntreesDeLaListe(menuLateral(lire(rel)));
  const accueil = sous('index.html');
  // les listes sont les mêmes sur toutes les pages, une par onglet des Règles et une pour les races ; l'accueil n'en ouvre aucune
  const menus = (listes) => listes.map((g) => g.menu);
  assert.equal(accueil.length, ouvrirBase().prepare('SELECT COUNT(*) AS n FROM regles_onglet').get().n + 1);
  assert.ok(menus(accueil).includes('races') && menus(accueil).filter((m) => m.startsWith('onglet:')).length === accueil.length - 1);
  assert.deepEqual(accueil.filter((g) => g.contientLaPage), [], 'aucune sous-entrée courante sur l’accueil');
  for (const rel of ['regles/glossaire/index.html', 'chronologie/index.html', 'magies/index.html']) assert.deepEqual(menus(sous(rel)), menus(accueil), `${rel} : les mêmes listes`);
  // chaque entrée qui les porte garde son lien et un chevron : un bouton par liste, lien d'abord
  const html = menuLateral(lire('index.html'));
  // les onglets et les races (listes modifiables), plus « Les magies » et « Les classes » (étapes 3 et 4 : leurs sous-entrées ne se réordonnent pas)
  assert.equal((html.match(/menu-site__replier--chevron/g) ?? []).length, accueil.length + 2);
  assert.equal((html.match(/<li class="menu-site__groupe"[^>]* data-ferme-au-depart><div class="menu-site__ligne">/g) ?? []).length, accueil.length + 2, 'repliées au départ');
  // les catégories de classes : des sous-groupes sans lien, repliés eux aussi, en accordéon (R321 (6) : une seule ouverte à la fois, `data-accordeon`, script de MenuDuSite.astro)
  const categories = html.match(/<li class="menu-site__groupe" data-cle="personnages\/classes-[a-z]+" data-ferme-au-depart data-accordeon="classes"><button/g) ?? [];
  assert.ok(categories.length >= 1, 'les catégories de classes, repliées, en accordéon');
  assert.equal((html.match(/data-accordeon="/g) ?? []).length, categories.length, 'l’accordéon : les catégories de classes seules');
  // la chronologie : sa frise et son tiroir, hors du lot (R321 (4)) ; plus aucun ancien menu de page ailleurs
  assert.match(lire('chronologie/index.html'), /<div class="chrono\b/);
  for (const rel of ['regles/creer-son-personnage/index.html', 'races/index.html']) assert.doesNotMatch(lire(rel), /lateral-menu|data-lateral-repli/, rel);
});

test('R184, R319 (5) : les onglets des Règles (Fiche de personnage aux Personnages, les autres aux Règles), lus dans la table : leurs pages ouvrent leur rubrique et marquent l’entrée de leur onglet, tirée du plan', options, () => {
  // (`entree` de layouts/Base.astro) elle seule ; l'adresse de l'onglet (ouverte sur sa page d'ouverture) en est la page ; /regles/ montre la page d'ouverture du
  // premier onglet. Les onglets sont fixes ; le site de dev range une page dans un autre onglet (regles_onglet_entree.onglet_id) : la page d'un onglet est lue dans la base
  const base = ouvrirBase();
  const onglets = base.prepare('SELECT id FROM regles_onglet ORDER BY ordre, id').all().map((o) => o.id);
  const rubriqueDe = (id) => (['creation-de-personnage', 'fiche-de-personnage', 'progresser'].includes(id) ? 'personnages' : 'regles');
  const pageDuMenu = (onglet) => base.prepare(`SELECT e.page_id FROM regles_onglet_entree e JOIN regles_onglet o ON o.id = e.onglet_id
    WHERE e.onglet_id = ? AND e.page_id IS NOT NULL AND e.page_id <> o.ouverture_page_id ORDER BY e.rang, e.id`).get(onglet)?.page_id;
  for (const [rel, onglet, courant] of [
    ['regles/index.html', onglets[0], 'true'],
    ...onglets.flatMap((o) => [[`regles/${o}/index.html`, o, 'page'], [`${cheminDePage(pageDuMenu(o))}index.html`, o, 'true']]),
  ]) {
    const page = lire(rel);
    const courantes = rubriquesDeLEntete(page).filter((r) => r.courante || r.montree);
    assert.deepEqual(courantes.map((r) => [r.cle, r.montree, r.courante]), [[rubriqueDe(onglet), true, true]], `${rel} : la rubrique de l’onglet ${onglet}`);
    const marquees = entreesDeLaListe(menuLateral(page)).filter((e) => e.href?.startsWith('/regles/') && e.courant);
    assert.deepEqual(marquees.map((e) => [e.href, e.courant]), [[`/regles/${onglet}/`, courant]], `${rel} : une seule entrée des onglets marquée`);
  }
  // l'ouverture d'un onglet n'est pas une seconde page : son adresse canonique est celle de la page montrée
  // (la page d'ouverture de chaque onglet se lit dans la table : elle se change sur le site de dev, R385)
  const ouvertureDe = (onglet) => base.prepare('SELECT ouverture_page_id AS p FROM regles_onglet WHERE id = ?').get(onglet).p;
  for (const [rel, onglet] of [['regles/index.html', onglets[0]], ...onglets.map((o) => [`regles/${o}/index.html`, o])]) {
    assert.ok(lire(rel).includes(`<link rel="canonical" href="https://maverick-jdr.com/${cheminDePage(ouvertureDe(onglet))}">`), `${rel} : l’adresse canonique de sa page d’ouverture`);
  }
});

test('accueil : texte de bienvenue et cercle des quinze écus (à la place du défilement des images de la galerie)', options, () => {
  const html = lire('index.html');
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  assert.match(main, /<h1 id="titre-accueil">Bienvenue sur Maverick JDR<\/h1>/);
  // la phrase de la première visite ne dit que la navigation (plus de livre : « Découvrir », la rubrique)
  // (plus de « Rejoindre une partie », effacée le 2026-11-05 ; réponse du propriétaire : « Phrase raccourcie (Recommandé) »)
  assert.match(main, /<p>Première visite \? Commencez par Découvrir : le jeu, son univers et la création d’un personnage\.<\/p>/);
  assert.match(main, /<a class="accueil__bouton accueil__bouton--principal" href="\/decouvrir\/">Découvrir Maverick<\/a>/);
  assert.doesNotMatch(main, /Lire le guide|pas à pas/);
  // « Par où commencer ? » : trois cartes, le titre et le résumé de chaque page tels que la base les écrit, liés à leur adresse, chacune dans la couleur
  // de son groupe (la classe de sa partie, jamais un style)
  assert.match(main, /<h2 id="titre-par-ou-commencer">Par où commencer \?<\/h2>/);
  const cartes = [...main.matchAll(/<li class="accueil-debut__carte (couleur-partie-[a-z-]+)"><div class="accueil-debut__chef"><a class="accueil-debut__lien" href="([^"]+)">([^<]+)<\/a><\/div>(?:<p class="accueil-debut__resume">([\s\S]*?)<\/p>)?<\/li>/g)]
    .map(([, classe, href, titre, resume]) => Object.assign([undefined, href, titre, resume], { classe }));
  const base = ouvrirBase();
  const pages = PAR_OU_COMMENCER.map((id) => base.prepare('SELECT id, titre, resume FROM page WHERE id = ?').get(id));
  assert.deepEqual(cartes.map((m) => m[1]), pages.map((p) => `/${cheminDePage(p.id)}`));
  assert.deepEqual(cartes.map((m) => m[2].replace(/&#39;/g, "'")), pages.map((p) => p.titre));
  assert.ok(cartes.every((m, i) => Boolean(m[3]) === Boolean(pages[i].resume)), 'un résumé quand la page en a un');
  assert.deepEqual(cartes.map((m) => m.classe), PAR_OU_COMMENCER.map((id) => classeDePartie(partieDeLaPage(id))), 'la classe de la partie de chaque page');
  assert.doesNotMatch(main, /accueil-debut__carte[^>]*style=/, 'aucune couleur de carte en style');
  // Identité F (accord du propriétaire, 2026-12-14 : maquette F « Braise et blason » retenue, « Le cercle le remplace (Recommandé) », « Tout ce qui est en
  // contradiction avec le site, et la maquette soit se faire comme la maquette. »). Ce test épinglait le carrousel (le logo, son badge « En construction ») ;
  // il épingle le cercle des écus : un lien par magie qui a son écu, dans l'ordre de la base, vers sa page, avec l'écu en relief, sans couleur écrite ;
  // /galeries/ reste (test plus bas).
  assert.ok(!main.includes('class="carrousel"'), 'le carrousel a quitté l’accueil');
  const cercle = main.match(/<div class="cercle"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? '';
  const attendues = base.prepare('SELECT id, nom_cle FROM magie ORDER BY ordre').all().filter((m) => IDS_DES_ECUS.includes(m.nom_cle));
  assert.ok(attendues.length > 0);
  const ecus = [...cercle.matchAll(/<a class="cercle__ecu [^"]*"[^>]*href="([^"]+)"[^>]*>\s*<img src="([^"]+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(ecus, attendues.map((m) => [`/${cheminDePage(m.id)}`, `/ecus/${m.nom_cle}-relief.svg`]));
  for (const [, img] of ecus) assert.ok(existsSync(join(dist, img.slice(1))), `${img} fabriqué`);
  assert.doesNotMatch(main, /class="cercle__ecu[^>]*style="[^"]*(#|rgb|hsl)/, 'aucune couleur écrite sur un écu');
  assert.ok(!main.includes('class="card"'), 'plus la grille des rubriques');
});

test('plus de sources sous une page : seules les Archives les montrent (réponse du propriétaire du 2026-10-22)', options, () => {
  // « Plus de sources ailleurs que dans les archives. On va épurer un peu ce qui est redondant. » : ni pied « Sources » (pages du wiki, guide, Codex…)
  // ni autre gabarit ; les données restent (frontmatter `sources:`, page_source, source), /archives/ les lit
  const pages = walk(dist).filter((f) => f.endsWith('.html') && relative(dist, f) !== join('archives', 'index.html'));
  assert.ok(pages.length > 200, `${pages.length} pages`);
  const avecSources = pages.filter((f) => /<h[1-6][^>]*>\s*Sources\s*<\/h[1-6]>/.test(lirePage(f)));
  assert.deepEqual(avecSources.map((f) => relative(dist, f)), []);
});

test('le retour arrière du navigateur au glissement horizontal est empêché pour tout le site (feuille globale)', options, () => {
  // réponses du propriétaire du 2026-10-22 (« Supprime juste le swipe. ») : html { overscroll-behavior-x: none } dans la feuille de toutes les pages
  const feuilles = [...lire('index.html').matchAll(/<link rel="stylesheet" href="([^"]+\.css)"/g)].map((m) => m[1]);
  assert.ok(feuilles.length, 'la feuille globale de l’accueil');
  assert.ok(feuilles.some((h) => /html\{overscroll-behavior-x:none\}/.test(lire(h.replace(/^\//, '')))), 'html { overscroll-behavior-x: none }');
  for (const chemin of ['decouvrir/index.html', 'chronologie/index.html', 'races/nain/index.html']) {
    for (const h of feuilles) assert.ok(lire(chemin).includes(h), `${chemin} : ${h}`);
  }
});

test('/galeries/ : la page que le service remplit (R454) ; /archives/ : les documents sources et l’ancien wiki', options, () => {
  const galeries = lire('galeries/index.html');
  assert.match(galeries, /<div class="galeries" data-api="\/api\/" data-base="\/"/);
  assert.match(galeries, /<noscript><p class="banner">Cette page a besoin de JavaScript pour lire la galerie\.<\/p><\/noscript>/);
  assert.match(galeries, /<button[^>]*id="ajouter"[^>]* hidden/);
  assert.ok(!galeries.includes('id="image-logo"'), 'plus de liste écrite au build');
  const archives = lire('archives/index.html');
  for (const titre of ['Classeurs et documents du jeu', 'Fiches de personnage automatiques', 'L’ancien wiki']) assert.ok(archives.includes(`>${titre}</h2>`), titre);
  assert.ok(!archives.includes('Documents introuvables') && !archives.includes('sans titre'), 'chaque document a son titre');
  assert.match(archives, /<a href="https:\/\/docs\.google\.com\/spreadsheets\/d\/1Pyg4GSUlFrvNaTg3bi6uXlehg1MuRHmkyfPO6s5K72I\/edit[^"]*" rel="noopener noreferrer" target="_blank">Classe Maverick V7<\/a>/);
  // CODEX Maverick et Bestiaire 2.0 : les copies du propriétaire (2026-10-11), l'original en « Document d'origine »
  assert.match(archives, /<a href="https:\/\/docs\.google\.com\/document\/d\/1tH-T9k-a3sADBtKWHxcuMcN94_VA8-Zo2BTzee9O7Tg\/edit[^"]*" rel="noopener noreferrer" target="_blank">CODEX Maverick<\/a>/);
  assert.match(archives, /<a href="https:\/\/docs\.google\.com\/document\/d\/1CwDqDKurMOdqig3ozX4NQETbBW9sggsxEqM1WfbOG5M\/edit[^"]*" rel="noopener noreferrer" target="_blank">Document d’origine<\/a>/);
  assert.match(archives, /<a href="https:\/\/docs\.google\.com\/document\/d\/1WWCmI4nwkBnLcvkEsQEd-Cd_P5rb22NDJllCTO5yhsE\/edit[^"]*" rel="noopener noreferrer" target="_blank">Bestiaire 2\.0<\/a>/);
  assert.match(archives, /<a href="https:\/\/docs\.google\.com\/document\/d\/1vn5Tq11U6LG2T3X9Yobu5E_3DCKrg2jFoPFisvLYXK8\/edit[^"]*" rel="noopener noreferrer" target="_blank">Document d’origine<\/a>/);
  assert.match(archives, /href="https:\/\/maverick-jdr\.fandom\.com\/fr\/wiki\/Progression"/);
  assert.ok(!archives.includes('payoumorfot'), 'pas d’adresse de courriel du registre');
});

test('aucun lien vers les classeurs « Familiers » et « Prototype » (demande du propriétaire, migration 0019)', options, () => {
  const registre = JSON.parse(readFileSync(new URL('../../sources/copies-drive.json', import.meta.url), 'utf8'));
  const ids = registre.copies.filter((c) => ['Familiers', 'Prototype'].includes(c.titre)).flatMap((c) => [c.avant, c.apres]);
  assert.equal(ids.length, 4);
  const avecLien = walk(dist)
    .filter((f) => f.endsWith('.html') || f.endsWith('.json'))
    .filter((f) => ids.some((id) => lirePage(f).includes(id)));
  assert.deepEqual(avecLien, []);
});

test('/recherche/ : la recherche et le glossaire des mots-clés (tous, liens ?mot-cle=<clé>, nombre de pages, définition en infobulle) ; plus de /tags/ (la page 404 y renvoie) ; les pastilles des pages y mènent', options, () => {
  const html = lire('recherche/index.html');
  assert.match(html, /<form id="search-form" action="\/recherche\/"/);
  assert.match(html, /<div class="recherche" data-recherche data-lien-mot-cle="\/recherche\/\?mot-cle=">/);
  assert.match(html, /<noscript><p class="banner">La recherche [^<]*JavaScript[^<]*<a href="\/pages\/">index de toutes les pages<\/a>/, 'sans JavaScript : l’index des pages');
  // plus de « Sans catégorie (à trier) » ni d'événements dans la vue d'un mot-clé : les événements ont des catégories (filtre de la frise), pas de mot-clé
  for (const reste of ['data-sans-categorie', 'data-libelle-sans-categorie', 'data-reserve', 'badge--sans-categorie', 'mot-cle-evenements']) assert.ok(!html.includes(reste), reste);
  assert.match(html, /<ul id="vue-du-mot-cle-pages" class="entry-list" hidden><\/ul>/, 'la vue d’un mot-clé : ses pages');
  // R309 §8 : la vue montre d'abord l'élément du mot-clé (avant le compte et ses pages) ; les éléments sont lus dans search-elements.json
  assert.match(html, /<div id="vue-du-mot-cle-element" class="recherche-element" hidden>\s*<h3 id="titre-element">Élément<\/h3>\s*<ul id="vue-du-mot-cle-element-liste" class="entry-list"><\/ul>\s*<\/div>\s*<p id="vue-du-mot-cle-compte"/, 'l’élément, avant le compte et les pages');
  assert.match(html, /<form id="search-form" action="\/recherche\/" data-index-url="\/search-index\.json" data-elements-url="\/search-elements\.json" data-base="\/"/);
  // l'index : chaque page porte les ids de ses mots-clés (étiquettes, et ceux que citent ses balises) ; un événement n'a pas d'étiquette, ses `tags`
  // sont les libellés de ses catégories ; aucun texte de l'index n'a de balise brute
  const index = JSON.parse(lire('search-index.json'));
  assert.ok(index.every((e) => Array.isArray(e.motsCles) && !('evenement' in e)), 'motsCles partout, plus de drapeau `evenement`');
  const evenements = index.filter((e) => e.type === 'Événement');
  const base = ouvrirBase();
  // une entrée par événement de la base (lib/recherche-index.ts#chargerChronologie ; le site de dev en crée et en supprime : le nombre suit la base)
  assert.equal(evenements.length, base.prepare('SELECT count(*) AS n FROM evenement').get().n, 'un événement de l’index par événement de la base');
  assert.ok(evenements.every((e) => e.path.startsWith('chronologie/')), 'les événements de la chronologie');
  const ids = new Set(base.prepare('SELECT id FROM mot_cle').all().map((m) => m.id));
  assert.ok(evenements.every((e) => e.motsCles.every((id) => ids.has(id))), 'un événement : seulement les mots-clés que citent ses descriptions');
  assert.ok(index.every((e) => ![e.title, e.summary, e.text, ...e.tags, ...e.aliases].some((t) => /\{\{[^{}\n]+\}\}/.test(t ?? ''))), 'aucune balise brute dans l’index');
  const categories = new Map();
  for (const c of base.prepare('SELECT ec.evenement_id AS id, c.libelle FROM evenement_categorie ec JOIN categorie_chronologie c ON c.id = ec.categorie_id').all()) {
    categories.set(c.id, [...(categories.get(c.id) ?? []), c.libelle]);
  }
  for (const e of evenements) {
    const id = e.path.slice('chronologie/'.length, -1);
    assert.deepEqual([...e.tags].sort(), [...(categories.get(id) ?? [])].sort(), `${id} : ses tags = les libellés de ses catégories`);
  }
  const comptes = new Map();
  for (const e of index) for (const id of new Set(e.motsCles)) comptes.set(id, (comptes.get(id) ?? 0) + 1);
  // la liste : le glossaire, tout le vocabulaire (même un mot-clé qu'aucune page visible ne porte), chaque mot-clé décrit avec sa définition en infobulle ;
  // un mot-clé : son id entier, sa clé (celle de l'adresse et de sa bulle, décision R232 (3)), ses synonymes et ses clés quittées en JSON (R233 (1)) ;
  // son nom peut porter l’icône que le propriétaire lui a donnée (R235, lib/icones.mjs) : toute famille admise ici, le dessin exact est vérifié plus bas
  const vocabulaire = new Map(chargerVocabulaire(base).map((m) => [m.id, m]));
  const liste = html.slice(html.indexOf('<ul class="tags" id="liste-mots-cles">'), html.indexOf('id="aucun-mot-cle"'));
  const motsCles = [...liste.matchAll(/<li data-id="(\d+)" data-cle="([^"]+)" data-n="(\d+)" data-libelle="[^"]*"( data-synonymes="[^"]*")?( data-anciennes-cles="[^"]*")?( data-definition="[^"]*")?( hidden)?>\s*<a class="badge" href="\/recherche\/\?mot-cle=([^"]+)"( data-bulle="mot-cle-[^"]+" aria-describedby="mot-cle-[^"]+")?>(<span class="recherche-nom">(?:[^<]|<span class="[^"]+"[^>]*><\/span>)*<\/span>(?: · \d+)?)<\/a>\s*<\/li>/g)];
  assert.equal(motsCles.length, (liste.match(/<li /g) ?? []).length, 'chaque mot-clé a la forme attendue');
  assert.ok(motsCles.length > 0, `${motsCles.length} mots-clés`);
  const echappe = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // dans un attribut entre guillemets doubles, Astro écrit l'apostrophe telle quelle ou en &#39; selon le chemin de rendu : même valeur pour le
  // navigateur, on compare donc l'attribut sans tenir compte de cette écriture (« Faiblesse d'Armure », lot de mise à jour du 2026-11-14)
  const apostrophes = (t) => t?.replace(/&#39;/g, '\'');
  const attribut = (nom, liste) => (liste?.length ? apostrophes(` ${nom}="${echappe(JSON.stringify(liste))}"`) : undefined);
  for (const [, idTexte, cle, n, synonymes, anciennes, definition, , lien, bulle, texte] of motsCles) {
    const id = Number(idTexte);
    const m = vocabulaire.get(id);
    assert.equal(lien, encodeURIComponent(cle), 'le lien porte la clé (R232 (3)), pas l’id');
    assert.equal(m?.cle, cle, `${id} : sa clé`);
    assert.equal(Number(n), comptes.get(id) ?? 0, `${id} : nombre de pages de l’index`);
    assert.ok(Number(n) > 0 ? texte.endsWith(` · ${n}`) : !/ · \d+$/.test(texte), texte);
    assert.equal(apostrophes(synonymes), attribut('data-synonymes', m.synonymes), `${id} : ses synonymes (la recherche les lit)`);
    assert.equal(apostrophes(anciennes), attribut('data-anciennes-cles', m.anciennes_cles), `${id} : ses clés quittées`);
    // la pastille : le libellé seul (R233 (9)), suivi de son icône quand il en a une (R235 (3) : le RF, le RO, la PP ; R63)
    const nom = m.icone ? `${echappe(m.libelle)} ${htmlDeLIcone(m.icone)}` : echappe(m.libelle);
    assert.equal(texte, `<span class="recherche-nom">${nom}</span>${Number(n) > 0 ? ` · ${n}` : ''}`, `${id} : sa pastille`);
    const decrit = Boolean(m.description);
    assert.equal(Boolean(definition), decrit, `${id} : sa définition`);
    assert.equal(Boolean(bulle), decrit, `${id} : l’infobulle de sa définition`);
    if (decrit) assert.equal(bulle, ` data-bulle="mot-cle-${cle}" aria-describedby="mot-cle-${cle}"`, `${id} : sa bulle, par sa clé`);
    // sa bulle, habillée de sa couleur (migration 0098 : la classe du mot-clé coloré) ; son titre, le nom de sa pastille
    const bulleDe = `<span class="${['bulle', classeDuMotCle(m)].filter(Boolean).join(' ')}" role="tooltip" id="mot-cle-${cle}" hidden>`;
    if (decrit) assert.equal(html.split(bulleDe).length - 1, 1, `${id} : sa bulle, une fois`);
    if (decrit) assert.ok(html.includes(`${bulleDe}<strong class="bulle__titre">${nom}</strong>`), `${id} : le titre de sa bulle`);
    // la définition rendue que recopie la vue du mot-clé (monnaies en icônes, R63 ; balises rendues par le middleware), une par mot-clé décrit
    assert.equal((html.match(new RegExp(`<div data-definition-de="${id}">`, 'g')) ?? []).length, decrit ? 1 : 0, `${id} : sa définition rendue`);
  }
  for (const abr of Object.keys(MONNAIES_DU_JEU)) {
    const motCle = [...vocabulaire.values()].find((x) => x.icone === `monnaie:${MONNAIES_DU_JEU[abr].id}`);
    if (!motCle) continue; // l'icône d'une monnaie est verrouillée (R235 (5)) : posée à l'import (mots-cles-balises.test.mjs)
    const m = motsCles.find((x) => Number(x[1]) === motCle.id);
    assert.ok(m && m[10].includes(`class="piece piece--${MONNAIES_DU_JEU[abr].id}"`) && !m[10].includes(`(${abr})`), `${abr} : libellé + icône`);
  }
  // R309 §9 : la page construite ne montre que la première page de 100 pastilles ; les autres portent `hidden`, qu'un <noscript> annule (sans JavaScript, tout
  // s'affiche) ; la navigation est créée par le script : sans lui, elle n'existe pas
  assert.deepEqual(motsCles.map((m) => Number(m[1])), [...vocabulaire.keys()], 'les pastilles dans l’ordre du vocabulaire');
  assert.deepEqual(motsCles.map((m) => Boolean(m[7])), motsCles.map((_, i) => i >= 100), 'la première page seule est visible');
  assert.match(html, /<noscript><style>html \.recherche-mots-cles \.tags li\[hidden\] \{ display: list-item; \}<\/style><\/noscript>/);
  assert.doesNotMatch(html, /<nav[^>]*recherche-navigation|aria-label="Pages des mots-clés"/, 'aucune navigation sans JavaScript');
  // R309 §8 : la liste ne garde que les définitions écrites ; le texte des éléments est dans search-elements.json, par id de mot-clé : { nom, type, adresse?, texte? },
  // le texte sans balises et seulement quand le mot-clé n'a pas de définition écrite
  const elements = JSON.parse(lire('search-elements.json'));
  const lexique = vocabulaireDesMotsCles(chargerVocabulaire(base));
  const attendus = new Map([...elementsDesMotsCles(base)].filter(([, [premier]]) => premier).map(([id, [premier]]) => [id, premier]));
  assert.deepEqual(Object.keys(elements).map(Number).sort((x, y) => x - y), [...attendus.keys()].sort((x, y) => x - y), 'un élément par mot-clé ancré');
  for (const [id, premier] of attendus) {
    const ecrite = Boolean(vocabulaire.get(id)?.description);
    const voulu = { nom: texteSansBalises(premier.nom, lexique), ...(premier.adresse && { adresse: premier.adresse.replace(/^\//, '') }), type: elements[id].type,
      ...(!ecrite && premier.texte && texteSansBalises(premier.texte, lexique).trim() && { texte: texteSansBalises(premier.texte, lexique).trim() }) };
    assert.deepEqual(Object.fromEntries(Object.entries(elements[id]).sort()), Object.fromEntries(Object.entries(voulu).sort()), `${id} : son élément`);
    assert.ok(['Page', 'Sort', 'Type de sort', 'Magie', 'Type de dégâts', 'Monnaie'].includes(elements[id].type), `${id} : son type`);
    assert.doesNotMatch(JSON.stringify(elements[id]), /\{\{[^{}\n]+\}\}/, `${id} : aucune balise brute`);
  }
  assert.match(html, /<div id="definitions-des-mots-cles" hidden>/);
  const definitions = html.slice(html.indexOf('<div id="definitions-des-mots-cles" hidden>'), html.indexOf('<section class="recherche-pages"'));
  assert.doesNotMatch(definitions.replace(/<[^>]+>/g, ''), /\{\{[^{}\n]+\}\}/, 'les balises des définitions rendues (le texte ; data-balise les garde)');
  // en gras, ou un lien quand le mot-clé mène à une page (sa page de notion comprise, R309 (7))
  assert.match(definitions, /<(?:strong class="mot-cle"|a class="mot-cle" href="[^"]+") data-mot-cle="[^"]+"/, 'un mot-clé cité dans une définition : en gras, comme partout');
  assert.deepEqual(motsCles.map((m) => Number(m[1])).sort((x, y) => x - y), [...vocabulaire.keys()].sort((x, y) => x - y), 'tout le vocabulaire, rien d’autre');
  assert.match(html, new RegExp(`<small id="nombre-mots-cles" class="muted">\\(${motsCles.length}\\)</small>`), 'le nombre de mots-clés');
  assert.match(html, /<p id="vue-du-mot-cle-definition" class="recherche-definition" hidden><\/p>/, 'la vue d’un mot-clé : sa définition');
  // plus de pages /tags/ : la page 404 renvoie /tags/<clé>/ vers /recherche/?mot-cle=<clé>
  assert.ok(!existsSync(join(dist, 'tags')), 'dossier dist/tags/');
  // les pastilles d'une page du wiki mènent à la recherche, par la clé du mot-clé, et montrent son libellé (sans « (classe) » : R232 (4))
  const nain = lire('races/nain/index.html');
  const pastilles = [...nain.slice(nain.indexOf('<ul class="tags" aria-label="Mots-clés">')).split('</ul>')[0].matchAll(/<a class="badge" href="\/recherche\/\?mot-cle=([^"]+)">([^<]+)<\/a>/g)];
  assert.ok(pastilles.length > 0, 'pastilles de la page du Nain');
  const parCle = new Map([...vocabulaire.values()].map((m) => [m.cle, m]));
  for (const [, cle, libelle] of pastilles) assert.equal(parCle.get(decodeURIComponent(cle))?.libelle, libelle.replaceAll('&#39;', "'").replaceAll('&amp;', '&'), cle);
  const avecTags = walk(dist).filter((f) => f.endsWith('.html')).filter((f) => /href="\/tags\//.test(lirePage(f)));
  assert.deepEqual(avecTags, [], 'aucun lien vers /tags/');
});

/** Éléments dont le texte n'est pas montré tel quel (code, modèles, scripts…) ou garde ses balises (zones brutes) : comme lib/mots-cles-balises.mjs. */
const ZONES_BRUTES = new Set(['script', 'style', 'textarea', 'template', 'code', 'pre', 'kbd', 'samp', 'svg', 'math']);
const ATTRIBUTS_VISIBLES = ['title', 'alt', 'placeholder', 'aria-label', 'aria-description', 'data-infobulle'];
/**
 * Le texte visible d'une page (nœuds de texte, <title>, attributs montrés ou lus à l'écran), hors zones brutes (ZONES_BRUTES, [data-mots-cles-bruts]) :
 * ce qu'une balise du glossaire restée brute montrerait. `data-balise` (la balise d'un mot-clé rendu) n'est pas visible.
 */
function texteVisible(html) {
  const morceaux = [];
  const pile = [];
  let bruts = 0;
  let i = 0;
  const JETON = /<!--[\s\S]*?-->|<![^>]*>|<\?[^>]*>|<\/?([a-zA-Z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  for (let m = JETON.exec(html); m; m = JETON.exec(html)) {
    if (!bruts) morceaux.push(html.slice(i, m.index));
    i = JETON.lastIndex;
    const [jeton, nomBrut, attributs] = m;
    if (!nomBrut) continue;
    const nom = nomBrut.toLowerCase();
    if (jeton[1] === '/') {
      const k = pile.map((e) => e.nom).lastIndexOf(nom);
      if (k >= 0) for (const e of pile.splice(k)) bruts -= e.brut ? 1 : 0;
      continue;
    }
    const brut = ZONES_BRUTES.has(nom) || /\sdata-mots-cles-bruts(?=[\s=>/]|$)/i.test(attributs);
    if (!bruts && !brut) {
      for (const a of ATTRIBUTS_VISIBLES) {
        const v = new RegExp(`\\s${a}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(attributs);
        if (v) morceaux.push(v[2] ?? v[3]);
      }
    }
    if (['script', 'style', 'textarea', 'title'].includes(nom)) {
      const fin = html.toLowerCase().indexOf(`</${nom}`, i);
      if (nom === 'title' && !bruts) morceaux.push(html.slice(i, fin < 0 ? html.length : fin));
      i = fin < 0 ? html.length : fin;
      JETON.lastIndex = i;
      continue;
    }
    if (/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(nom) || /\/\s*$/.test(attributs)) continue;
    pile.push({ nom, brut });
    bruts += brut ? 1 : 0;
  }
  if (!bruts) morceaux.push(html.slice(i));
  return morceaux.join('\n');
}

test('glossaire des mots-clés : aucune balise brute sur le site construit (le middleware est passé sur chaque page, bulles comprises) ; /donnees/ montre les valeurs telles qu’enregistrées', options, () => {
  const vocabulaire = chargerVocabulaire(ouvrirBase());
  const pages = walk(dist).filter((f) => f.endsWith('.html'));
  const restes = pages.filter((f) => {
    const html = lirePage(f);
    return pageAvecMotsCles(html, vocabulaire) !== html;
  }).map((f) => relative(dist, f));
  assert.deepEqual(restes, [], 'une seconde passe du middleware ne change aucune page');
  // le texte VISIBLE de chaque page (hors zones brutes et data-balise) n'a aucune balise : « {{ » ne s'y lit nulle part
  const visibles = pages.flatMap((f) => {
    const t = texteVisible(lirePage(f));
    const k = t.indexOf('{{');
    return k < 0 ? [] : [`${relative(dist, f)} : « ${t.slice(Math.max(0, k - 40), k + 60).replace(/\s+/g, ' ')} »`];
  });
  assert.deepEqual(visibles, [], 'aucune balise brute dans le texte visible');
  assert.equal(texteVisible('<p title="a">b</p><code>{{x}}</code><div data-mots-cles-bruts><p>{{y}}</p></div><strong data-balise="{{z}}">Z</strong><title>T</title>'),
    '\na\nb\n\n\n\nZ\n\nT\n\n', 'l’aide du test : ni code, ni zone brute, ni data-balise');
  // « mot-cle-<id> » : l'id des bulles du glossaire, de nul autre élément (une page qui en aurait un autre le confondrait avec la bulle d'un mot-clé) ;
  // la bulle d'un mot-clé coloré et décrit porte aussi sa classe de couleur (lib/mots-cles-balises.mjs#htmlDeLaBulle ; R231, migration 0112)
  const autres = pages.flatMap((f) => [...lirePage(f).matchAll(/<([a-z]+)([^>]*) id="mot-cle-[^"]*"/g)]
    .filter((m) => !(m[1] === 'span' && / class="bulle(?: [^"]+)?"/.test(m[2]))).map((m) => `${relative(dist, f)} : ${m[0]}`));
  assert.deepEqual(autres, []);
  // les blocs des panneaux de règles écrivent des balises (migration 0056) : la table brute les garde
  const brute = 'donnees/panneau_regles_bloc/index.html';
  if (existsSync(join(dist, brute))) {
    const html = lire(brute);
    assert.match(html, /<div class="donnees-wrap" data-mots-cles-bruts>/);
    assert.match(html, /\{\{recharge-longue:\}\}/, 'la balise telle qu’enregistrée');
    assert.ok(!html.slice(html.indexOf('data-mots-cles-bruts')).includes('class="mot-cle-definition"'), 'pas rendue dans la table');
  }
});

// Maquette F (accord du propriétaire, 2026-12-14 : « Tout ce qui est en contradiction avec le site, et la maquette soit se faire comme la maquette. ») : cède la bande à la hauteur du
// menu et le logo reculé à gauche de la colonne (R323, R329, R317 (3)) ; épingle l'en-tête de la maquette (logo de 100 px débordant en flux, 60 px sur téléphone).
test('en-tête (maquette F, cède R323, R329) : le logo de 100 px en flux déborde sous la barre ; sur téléphone, 80 px (demande du propriétaire, 2026-12-17) et les rubriques sur une rangée qui défile (R393)', options, () => {
  const css = readdirSync(join(dist, '_astro'))
    .filter((f) => f.endsWith('.css'))
    .map((f) => lire(`_astro/${f}`))
    .find((c) => c.includes('.brand img{'));
  assert.ok(css, 'feuille de style de l’en-tête');
  /** Déclarations des règles `selecteur{…}` d'un morceau de CSS minifié (l'ordre des propriétés n'est pas garanti). */
  const regles = (morceau, selecteur) => [...morceau.matchAll(new RegExp(`(?:^|[}{])${selecteur.replace(/[.*]/g, '\\$&')}\\{([^}]*)\\}`, 'g'))].map((m) => m[1].split(';'));
  const telephone = css.indexOf('@media (width<=53.75rem){');
  assert.ok(telephone > 0, 'règles du téléphone');
  const [bureau, petit] = [css.slice(0, telephone), css.slice(telephone)];
  assert.ok(regles(bureau, '.brand img').some((d) => d.some((x) => /^height:6\.25rem$/.test(x))), 'logo de 100 px');
  assert.ok(regles(bureau, '.brand').some((d) => d.includes('position:relative') && d.some((x) => /^margin:\.375rem \.5rem -2\.875rem 0$/.test(x))), 'le logo, dans le flux, déborde sous la barre');
  assert.ok(!bureau.includes('--logo-recul') && !bureau.includes('--pointe-epee'), 'plus de recul calculé ni de bande réduite');
  assert.ok(regles(bureau, '.site-header__inner').some((d) => d.includes('max-width:none') && d.some((x) => x.startsWith('min-height:'))), 'l’en-tête pleine largeur, de la hauteur de la maquette');
  assert.ok(regles(petit, '.brand img').some((d) => d.some((x) => /^height:5rem$/.test(x))), 'logo de 80 px sur téléphone');
});

test('le service des personnages est livré avec le site, dans _serveur/ (mode client / serveur, docs/serveur.md)', options, async () => {
  const { DOSSIER_LIVRE, ENTREE, modulesDuServeur } = await import('../serveur/livraison.mjs');
  const info = JSON.parse(lire(`${DOSSIER_LIVRE}/version.json`));
  assert.equal(info.version, JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  assert.deepEqual(info.modules, modulesDuServeur());
  assert.ok(existsSync(join(dist, DOSSIER_LIVRE, ENTREE)));
  assert.ok(existsSync(join(dist, 'donnees', 'maverick.db')), 'la base des règles qu’il recopie');
});

test('/mise-a-jour/ : la note de la dernière version, l’historique, la place de la note en préparation ; la base de la production à côté', options, () => {
  const html = lire('mise-a-jour/index.html');
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  assert.match(main, /<h1>Mise à jour<\/h1>/);
  assert.match(main, /<div class="mise-a-jour" data-mise-a-jour data-api="\/api\/" data-maintenance="\/maintenance\/" data-version="\d+\.\d+\.\d+">/);
  assert.match(main, /<section class="nv-dev" data-nv-dev hidden aria-live="polite"><\/section>/, 'note en préparation : remplie par le script sur le site de dev');
  // les notes de la base, lues et non supposées : les notes d'exemple (lorem ipsum) tant qu'aucune livraison n'a eu lieu, puis les vraies — la
  // première mise à jour retire les exemples, et pendant une mise à jour (job controles) data/rows porte la note du lot, pas encore livrée
  const db = ouvrirBase();
  const notes = db.prepare('SELECT * FROM note_version').all();
  const lignesDe = (v) => lignesDeNotes(db, v); // détail en morceaux (note_version_ligne_partie depuis 0156)
  const [derniere, ...anciennes] = trierVersions(notes.map((n) => n.version)).map((v) => notes.find((n) => n.version === v));
  assert.ok(derniere, 'data/rows porte au moins une note (d’exemple ou livrée)');
  // une ligne de note peut citer un texte qui porte une balise du glossaire (« 2 crans de {{solidite|solidité}} ») : le site construit la rend
  // (le middleware : src/middleware.mjs), comme partout ; on compare donc au rendu pur passé par le même rendu des mots-clés
  const vocabulaire = chargerVocabulaire(db);
  const htmlDeLaNoteRendue = (...args) => htmlAvecMotsCles(htmlDeLaNote(...args), vocabulaire).html;
  // les montants des textes cités convertis comme sur la page (htmlAvecMonnaies, R61, R63)
  // la plus récente en premier, telle que le rendu pur la donne ; les autres dans l'historique, de la plus récente à la plus ancienne
  assert.ok(main.includes(htmlDeLaNoteRendue(derniere, lignesDe(derniere.version), { niveau: 2, texte: htmlAvecMonnaies })), `la note de la V${derniere.version}`);
  assert.equal(main.indexOf('<article class="nv-note"'), main.indexOf(`<article class="nv-note" id="v${derniere.version.replace('.', '-')}">`));
  assert.equal(main.includes('<h2 id="nv-historique">Historique</h2>'), anciennes.length > 0);
  for (const n of anciennes) assert.ok(main.includes(htmlDeLaNoteRendue(n, lignesDe(n.version), { niveau: 3, texte: htmlAvecMonnaies })), `la V${n.version} dans l’historique`);
  const positions = [derniere, ...anciennes].map((n) => main.indexOf(`id="v${n.version.replace('.', '-')}"`));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  assert.equal(/class="nv-exemple" role="note"/.test(main), notes.some((n) => n.exemple === 1), 'le bandeau « donnée d’exemple » sur les seules notes d’exemple');
  const production = main.slice(main.indexOf('<section class="nv-production" data-nv-production>')); // sans la feuille de style insérée avant
  assert.ok(production.length > 0 && production.length < main.length);
  for (const sens of ['amelioration', 'affaiblissement']) {
    const present = db.prepare(`SELECT 1 FROM note_version_ligne WHERE sens = ?
      UNION ALL SELECT 1 FROM note_version_ligne_partie WHERE sens = ?`).get(sens, sens); // morceaux : note_version_ligne_partie (0156)
    assert.equal(production.includes(`nv-sens--${sens}`), present !== undefined, `couleur « ${sens} » si une ligne l’a`);
  }
  assert.match(html, /<script type="module"[^>]*>|<script type="module" src="/, 'le script du site de dev');
  if (existsSync(join(dist, 'donnees', 'reference.json'))) {
    const ref = JSON.parse(lire('donnees/reference.json'));
    assert.match(ref.commit, /^[0-9a-f]{40}$/);
    assert.ok(existsSync(join(dist, 'donnees', 'reference.db')), 'base de la production (master)');
  }
});

test('maintenance pendant une mise à jour : chaque page (sauf /maintenance/) demande au service et part vers /maintenance/ ; sinon rien', options, async () => {
  const pages = walk(dist).filter((f) => f.endsWith('.html')).map((f) => relative(dist, f).split('\\').join('/'));
  const SCRIPT = /<script data-maintenance-api="([^"]+)" data-maintenance-page="([^"]+)" src="[^"]*\/js\/maintenance\.js"><\/script>/;
  assert.deepEqual(pages.filter((rel) => !SCRIPT.test(lire(rel))), ['maintenance/index.html'], 'toutes les pages, page 404 comprise');
  const [, api, page] = lire('races/index.html').match(SCRIPT);
  const code = scriptPublic('maintenance');
  assert.deepEqual([api, page], ['/api/maintenance/', '/maintenance/']);
  assert.ok(lire('races/index.html').indexOf(SCRIPT.exec(lire('races/index.html'))[0]) < lire('races/index.html').indexOf('</head>'), 'dans <head> : la question part tôt');
  /** Exécute le script de la page dans un faux navigateur ; `reponse` : ce que rend fetch. */
  const executer = async (reponse) => {
    const vu = { appels: [], remplacements: [], attributs: {}, entete: { inert: false }, lateral: { inert: false } };
    vm.runInNewContext(code, {
      document: {
        currentScript: { getAttribute: (n) => ({ 'data-maintenance-api': api, 'data-maintenance-page': page })[n] },
        hidden: false,
        documentElement: { setAttribute: (n, v) => { vu.attributs[n] = v; } },
        querySelector: (sel) => ({ '.site-header__inner': vu.entete, '.menu-site': vu.lateral })[sel] ?? null,
        addEventListener: () => {},
      },
      location: { pathname: '/races/elfe/', search: '?a=1', hash: '#don', replace: (u) => vu.remplacements.push(u) },
      fetch: async (url, o) => { vu.appels.push([url, o.cache]); return reponse(); },
      setInterval: () => 0,
      addEventListener: () => {},
    });
    await new Promise((ok) => setTimeout(ok, 20));
    return vu;
  };
  const en = await executer(() => ({ ok: true, json: async () => ({ active: true, version_cible: '0.3', etape: 'preparation' }) }));
  assert.deepEqual(en.appels, [['/api/maintenance/', 'no-store']]);
  assert.deepEqual(en.remplacements, ['/maintenance/?retour=%2Fraces%2Felfe%2F%3Fa%3D1%23don'], 'retour à la même page, paramètres et ancre compris');
  assert.equal(en.attributs['data-maintenance'], '', 'menus grisés tout de suite');
  assert.equal(en.entete.inert, true);
  assert.equal(en.lateral.inert, true, 'le menu latéral aussi');
  for (const [nom, reponse] of [['pas en maintenance', () => ({ ok: true, json: async () => ({ active: false }) })],
    ['service arrêté (502)', () => ({ ok: false, json: async () => ({}) })], ['site sans service', () => { throw new Error('réseau'); }],
    ['réponse inattendue', () => ({ ok: true, json: async () => 'oui' })]]) {
    const vu = await executer(reponse);
    assert.deepEqual([vu.remplacements, vu.attributs, vu.entete.inert, vu.lateral.inert], [[], {}, false, false], nom);
  }
});

test('balise des pages (métriques du navigateur, page Debug) : sur chaque page sauf /maintenance/, production comprise, avec le chemin construit de la page', options, async () => {
  // décision du propriétaire du 2026-10-15 : « Active-le aussi en prod dans un premier temps » ; SITE_METRIQUES_PAGES=0 au build la retire
  const pages = walk(dist).filter((f) => f.endsWith('.html')).map((f) => relative(dist, f).split('\\').join('/'));
  const BALISE = /<script data-metriques-page="([^"]+)" data-metriques-chemin="([^"]+)" src="[^"]*\/js\/metriques\.js"><\/script>/;
  if (process.env.SITE_METRIQUES_PAGES === '0') {
    assert.deepEqual(pages.filter((rel) => BALISE.test(lire(rel))), [], 'SITE_METRIQUES_PAGES=0 : aucune page ne mesure');
    return;
  }
  assert.deepEqual(pages.filter((rel) => !BALISE.test(lire(rel))), ['maintenance/index.html'], 'toutes les pages, page 404 comprise, sauf la maintenance');
  for (const rel of pages.filter((r) => r !== 'maintenance/index.html')) {
    const [, adresse, chemin] = lire(rel).match(BALISE);
    assert.equal(adresse, '/api/metriques/page/', rel);
    // le chemin construit : autant de valeurs que de pages construites (une adresse inconnue sert la page 404, qui se dit « 404 »)
    if (rel.endsWith('index.html')) assert.equal(chemin, `/${rel.slice(0, -'index.html'.length)}`, rel);
    else assert.match(chemin, /^\/[^?#"]*$/, rel);
  }
  assert.match(lire('404.html').match(BALISE)[2], /^\/404\/?$/, 'la page 404 : un seul chemin, quelle que soit l’adresse demandée');
  // exécutée dans un faux navigateur : une seule mesure, en texte JSON, vers le service de CE serveur
  const [, adresse, chemin] = lire('races/index.html').match(BALISE);
  const code = scriptPublic('metriques');
  const envois = [];
  const evenements = {};
  vm.runInNewContext(code, {
    document: { currentScript: { getAttribute: (n) => ({ 'data-metriques-page': adresse, 'data-metriques-chemin': chemin })[n] }, readyState: 'loading', visibilityState: 'hidden', addEventListener: () => {} },
    navigator: { sendBeacon: (a, corps) => envois.push([a, corps]) },
    performance: { getEntriesByType: () => [{ responseStart: 12.345, domContentLoadedEventEnd: 50, loadEventEnd: 80 }] },
    addEventListener: (type, f) => { evenements[type] = f; },
    setTimeout: () => 0,
    clearTimeout: () => {},
  });
  evenements.pagehide();
  evenements.pagehide();
  assert.equal(envois.length, 1);
  assert.deepEqual([envois[0][0], JSON.parse(envois[0][1])], ['/api/metriques/page/', { page: '/races/', ttfb_ms: 12.35, dom_ms: 50, charge_ms: 80 }]);
});

test('/maintenance/ : « En travaux, merci de revenir dans quelques minutes », menus grisés et inertes, les étapes ; hors du menu', options, () => {
  const html = lire('maintenance/index.html');
  assert.match(html, /<title>(\[TEST\] )?Maintenance en cours — Maverick JDR<\/title>/);
  assert.match(html, /<header class="site-header site-header--maintenance"><div class="site-header__inner" inert>/, 'ni clic ni clavier dans l’en-tête');
  assert.match(html, /<h1>Maintenance en cours<\/h1>/);
  assert.match(html, /<p class="maintenance__message">En travaux, merci de revenir dans quelques minutes\.<\/p>/);
  assert.deepEqual([...html.matchAll(/<li data-etape="([^"]+)">/g)].map((m) => m[1]), ['preparation', 'livraison', 'installation']);
  assert.match(html, /data-maintenance data-api="\/api\/" data-accueil="\/"/);
  assert.match(html, /<script type="module"/, 'le script qui ramène à la page quand c’est fini');
  const css = readdirSync(join(dist, '_astro')).filter((f) => f.endsWith('.css')).map((f) => lire(`_astro/${f}`)).join('\n');
  const grise = css.match(/\.site-header--maintenance \.site-nav,html\[data-maintenance\] \.site-nav\{([^}]*)\}/);
  assert.ok(grise && /opacity:/.test(grise[1]) && /pointer-events:none/.test(grise[1]), 'menu grisé, sur la page de maintenance et sur une page qui y part');
  // le menu latéral : inerte et grisé de même (R319)
  assert.match(html, /<nav class="menu-site menu-site--maintenance" id="menu-du-site" aria-label="[^"]+" data-menu-site inert>/);
  const lateralGrise = css.match(/\.menu-site--maintenance,html\[data-maintenance\] \.menu-site\{([^}]*)\}/);
  assert.ok(lateralGrise && /opacity:/.test(lateralGrise[1]) && /pointer-events:none/.test(lateralGrise[1]), 'menu latéral grisé');
  assert.ok(!lire('index.html').includes('href="/maintenance/"'), 'pas dans le menu');
});

// Les couleurs des magies en classes (lot des magies de la palette, demande du propriétaire du 2026-10-22 : « Aucune couleur en dur. », choix « Module JS
// → classe » : skill ui-couleurs, lib/palette-css.mjs) : sur toute page construite, aucune couleur de magie en style ; chaque classe de couleur posée
// existe (la palette de chaque page, ou une combinaison que la page émet).
/** Les éléments que les pages posent sur la couleur d'une magie (lot des magies de la palette). */
const ELEMENTS_DES_MAGIES = new Set([
  'magie', 'magie-teinte', 'autre-magie__onglet', 'creature__bouton', 'magies-orbite__position', 'magies-orbite__noeud', 'magies-orbite__pastille', 'magies-relation',
  'tableau-magies__col-magie', 'tableau-magies__entete', 'tableau-magies__ligne', 'tableau-magies__point', 'race-magie', 'annexe-classe__carte',
  'guide-magie', 'guide-magie__point', 'bmagie', 'bcible--magie', 'comp-magie', 'composant--magie', 'acc-gemme', 'bulle--gemme', 'perso',
]);

test('couleurs des magies : jamais en style sur une page construite, toujours par une classe de la palette qui existe', options, () => {
  const palette = classesDeLaPalette();
  const VARIABLES_DES_MAGIES = /style="[^"]*(?:--couleur-magie|--couleur-texte-magie|--mag:|--mag-texte:|--m:|--m-texte:|--g:|--g-texte:|--creature-[12]:|--magie-[12]:)/;
  const avecMagie = new Map();
  for (const fichier of walk(dist).filter((f) => f.endsWith('.html'))) {
    const rel = relative(dist, fichier).split('\\').join('/');
    const html = lirePage(fichier);
    assert.doesNotMatch(html, VARIABLES_DES_MAGIES, `${rel} : une couleur de magie en style`);
    // un élément de la palette, ou un élément d'une magie (même sans sa classe : une régression qui remettrait `style="--c: #…"`), n'a aucune couleur
    // en style
    for (const [balise, classe] of html.matchAll(/<[a-z][a-z0-9]*\b[^>]*\bclass="([^"]*)"[^>]*>/g)) {
      const jetons = classe.split(/\s+/);
      if (!jetons.some((c) => c.startsWith('couleur-') || ELEMENTS_DES_MAGIES.has(c))) continue;
      assert.doesNotMatch(balise, /style="[^"]*(?:#[0-9a-f]{3,6}\b|\b(?:rgba?|hsla?)\()/i, `${rel} : une couleur en style sur un élément d'une magie : ${balise}`);
    }
    const classes = new Set([...html.matchAll(/\bclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)).filter((c) => c.startsWith('couleur-')));
    for (const c of classes) assert.ok(palette.has(c) || html.includes(`.${c}{`), `${rel} : la classe ${c} n’existe pas`);
    if ([...classes].some((c) => c.startsWith('couleur-magie-'))) avecMagie.set(rel, html);
  }
  // chaque zone du lot pose bien les classes de ses magies
  const zones = {
    'magies/index.html': /class="magies-orbite__position [^"]* couleur-magie-feu"[\s\S]*<tr class="tableau-magies__ligne couleur-magie-feu">/,
    'magies/magie-du-feu/index.html': /<div class="magie couleur-magie-feu">/,
    'magies/potentiel-illimite/index.html': /class="onglet autre-magie__onglet couleur-magie-feu"/,
    'magies/magie-de-la-terre/index.html': /class="chip creature__bouton creature__bouton--magie couleur-magie-[\w-]+ couleur-2-magie-[\w-]+"[\s\S]*class="bmagie couleur-magie-terre"/,
    'races/index.html': /<col class="tableau-magies__col-magie couleur-magie-feu">/,
    'races/nain/index.html': /<a class="chip race-magie couleur-magie-[\w-]+"/,
    'classes/mage-bleu/index.html': /<article class="annexe-classe__carte annexe-classe__carte--magie couleur-magie-sang">/,
    'bestiaire/index.html': /class="bcible bcible--[a-z_]+ bcible--magie(?: bcible--deux)? couleur-magie-[\w-]+ couleur-2-magie-[\w-]+"/,
    'ressources/composants/index.html': /<tr class="composant composant--magie couleur-magie-[\w-]+"[\s\S]*<span class="comp-magie couleur-magie-[\w-]+">/,
    'ressources/accessoires/index.html': /<span class="acc-gemme couleur-magie-[\w-]+" data-bulle=[\s\S]*<span class="bulle bulle--gemme couleur-magie-[\w-]+"/,
  };
  for (const [rel, attendu] of Object.entries(zones)) assert.match(avecMagie.get(rel) ?? '', attendu, rel);
  // « L’univers » ne liste plus les quinze magies (le bloc `guide:magies` a quitté la page) : son texte renvoie aux magies par la balise de leur mot-clé
  // (un lien du texte est la balise d'un mot-clé à adresse depuis la migration 0098 : `a.mot-cle`). Le texte est au site de dev (il a réécrit la phrase
  // de la « carte des magies ») : le mot-clé se lit par son id figé, et chaque balise qui le cite dans le texte courant est un lien vers son adresse.
  const univers = readFileSync(join(dist, 'decouvrir/l-univers/index.html'), 'utf8');
  const base = ouvrirBase();
  const corpsUnivers = base.prepare("SELECT corps_md FROM page WHERE id = 'guide/l-univers'").get()?.corps_md ?? '';
  const motCleMagies = lireUnMotCle(base, idDuMotCleNomme('magies')); // son adresse se lit sur son élément (migration 0136)
  if (motCleMagies?.url && lireBalises(corpsUnivers, { markdown: true }).some((b) => b.ref === motCleMagies.cle)) {
    const echappe = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(univers, new RegExp(`<a class="mot-cle[^"]*" href="[^"]*${echappe(motCleMagies.url)}" data-mot-cle="${echappe(motCleMagies.cle)}"`),
      'L’univers : la balise des magies est un lien vers leur page');
  }
  if (!corpsUnivers.includes('guide:magies')) assert.doesNotMatch(univers, /<ul class="guide-magies"/, 'L’univers : plus de liste des magies');
  assert.ok([...avecMagie.values()].some((html) => /<tr class="couleur-magie-[\w-]+">\s*<th scope="row">\s*<a class="guide-magie guide-magie--ligne"/.test(html)), 'le tableau de ce que donne chaque magie (guide)');
  // la fiche et les personnages posent leurs classes au navigateur : leurs noms viennent de la page ou de regles.json (test/fiche-html.test.mjs)
  const regles = JSON.parse(lire('fiche/regles.json'));
  assert.ok(regles.magies.every((m) => palette.has(m.classe) && palette.has(m.classe_2)), 'regles.json : des classes de la palette');
});

// Lot des caractéristiques (et de leurs compétences), des postures et des alignements (même demande, mêmes choix de cadrage : skill ui-couleurs) : sur
// toute page construite, aucune de ces couleurs en style ; chaque classe posée existe (contrôle commun ci-dessus : la palette de chaque page, ou une
// feuille que la page émet, les familles d'une zone et les seconds rangs des caractéristiques compris).
/** Les éléments que les pages posent sur la couleur d'une caractéristique, d'une compétence, d'une posture ou d'un alignement. */
const ELEMENTS_DU_LOT_DES_CARACTERISTIQUES = new Set([
  'guide-carac', 'guide-competences__groupe', 'guide-posture', 'bcarac', 'arme-comp', 'metier-cible', 'metier-carac', 'alignement__resultat',
]);

test('couleurs des caractéristiques, compétences, postures et alignements : jamais en style sur une page construite, toujours par une classe qui existe', options, () => {
  const parZone = new Map();
  for (const fichier of walk(dist).filter((f) => f.endsWith('.html'))) {
    const rel = relative(dist, fichier).split('\\').join('/');
    const html = lirePage(fichier);
    // les variables de ces couleurs ne sont plus posées en style, nulle part
    assert.doesNotMatch(html, /style="[^"]*(?:--c-texte:|--texte-sur-c:|--c1:|--c2:)/, `${rel} : une variable de couleur du lot en style`);
    for (const [balise, classe] of html.matchAll(/<[a-z][a-z0-9]*\b[^>]*\bclass="([^"]*)"[^>]*>/g)) {
      const jetons = classe.split(/\s+/);
      if (!jetons.some((c) => /^couleur-(?:2-)?(?:caracteristique|posture|alignement)-/.test(c) || ELEMENTS_DU_LOT_DES_CARACTERISTIQUES.has(c))) continue;
      assert.doesNotMatch(balise, /\bstyle="/, `${rel} : un style sur un élément du lot : ${balise}`);
      for (const c of jetons.filter((x) => /^couleur-(?:2-)?(?:caracteristique|posture|alignement)-/.test(x))) parZone.set(c, [...(parZone.get(c) ?? []), rel]);
    }
  }
  // chaque zone du lot pose bien ses classes
  const zones = {
    'regles/les-postures/index.html': /<section class="guide-posture couleur-posture-offensif" aria-labelledby/,
    'regles/caracteristiques-et-competences/index.html': /<section class="guide-competences__groupe couleur-caracteristique-force" aria-labelledby/,
    'ressources/armes/index.html': /<span class="arme-comp couleur-caracteristique-force couleur-2-caracteristique-force" data-competences="arme-lourde"/,
    'bestiaire/index.html': /<span class="bcarac couleur-caracteristique-force" title="Force">/,
    'fiche/index.html': /<output class="alignement__resultat teinte-palette couleur-alignement-neutre" id="alignement-resultat"/,
  };
  for (const [rel, attendu] of Object.entries(zones)) assert.match(existsSync(join(dist, rel)) ? lire(rel) : '', attendu, rel);
  assert.ok([...parZone.keys()].some((c) => c.startsWith('couleur-caracteristique-')) && parZone.has('couleur-posture-focus'), 'classes trouvées');
  assert.ok(!parZone.has('couleur-caracteristique-par-defaut'), `aucune caractéristique inconnue : ${parZone.get('couleur-caracteristique-par-defaut')}`);
  // la fiche pose ses classes au navigateur, d'après regles.json : des classes de la palette de chaque page (caractéristiques) ou de la feuille de la
  // fiche (postures, alignements)
  const regles = JSON.parse(lire('fiche/regles.json'));
  const palette = classesDeLaPalette();
  const fiche = lire('fiche/index.html');
  assert.ok([...regles.caracteristiques, regles.caracteristique_par_defaut].every((k) => palette.has(k.classe)), 'regles.json : caractéristiques');
  for (const x of [...regles.postures, ...Object.values(regles.alignements), regles.alignement_par_defaut]) assert.ok(fiche.includes(`.${x.classe}{`), `${x.classe} : dans la feuille de la fiche`);
});

// Lot des catégories de classe, des races et du reste de la fiche (même demande, mêmes choix de cadrage : skill ui-couleurs) : sur toute page construite,
// aucune de ces couleurs en style ; chaque classe posée existe (contrôle commun des magies ci-dessus : la palette de chaque page, ou une feuille que la
// page émet, les familles `classe` et `race` comprises).
/** Les éléments que les pages posent sur la couleur d'une catégorie de classe ou d'une race. */
const ELEMENTS_DU_LOT_DES_CLASSES_ET_RACES = new Set(['classe', 'classes-groupe', 'race', 'races-groupe']);
const CLASSE_DU_LOT_DES_CLASSES_ET_RACES = /^couleur-(?:classe|race|palier|mode|neutre)-/;

test('couleurs des catégories de classe, des races, des paliers, du Mode Hyper et neutre : jamais en style sur une page construite, toujours par une classe qui existe', options, () => {
  // `parPage` : les classes que la page pose hors du menu latéral ; `duMenu` : celles du menu latéral (R321 : le point des catégories de classes sous « Les classes »,
  // sur chaque page qui a le menu, leur feuille étant celle du menu, cssDuMenu)
  const parPage = new Map();
  const duMenu = new Map();
  const feuilleDuMenu = `<style>${cssDuMenu()}</style>`;
  for (const fichier of walk(dist).filter((f) => f.endsWith('.html'))) {
    const rel = relative(dist, fichier).split('\\').join('/');
    const html = lirePage(fichier);
    const menu = menuLateral(html);
    // les variables de ces couleurs ne sont plus posées en style, nulle part
    assert.doesNotMatch(html, /style="[^"]*(?:--couleur-classe|--couleur-texte-classe|--couleur-race|--cla:|--rac:|--r:)/, `${rel} : une variable de couleur du lot en style`);
    for (const [morceau, recueil] of [[html.replace(menu, ''), parPage], [menu, duMenu]]) {
      for (const [balise, classe] of morceau.matchAll(/<[a-z][a-z0-9]*\b[^>]*\bclass="([^"]*)"[^>]*>/g)) {
        const jetons = classe.split(/\s+/);
        if (!jetons.some((c) => CLASSE_DU_LOT_DES_CLASSES_ET_RACES.test(c) || ELEMENTS_DU_LOT_DES_CLASSES_ET_RACES.has(c))) continue;
        assert.doesNotMatch(balise, /\bstyle="/, `${rel} : un style sur un élément du lot : ${balise}`);
        for (const c of jetons.filter((x) => CLASSE_DU_LOT_DES_CLASSES_ET_RACES.test(x))) {
          assert.ok(html.includes(`.${c}{`), `${rel} : la classe ${c} n’est pas dans une feuille de la page`);
          recueil.set(rel, [...(recueil.get(rel) ?? []), c]);
        }
      }
    }
    // le menu pose les catégories de classes avec leur feuille, la sienne, dans le menu lui-même (palette-css.mjs#FAMILLES_DU_MENU), une fois
    if (duMenu.has(rel)) {
      for (const c of duMenu.get(rel)) assert.ok(cssDuMenu().includes(`.${c}{`), `${rel} : ${c}, dans le menu, est de la feuille du menu`);
      assert.equal(menu.split(feuilleDuMenu).length - 1, 1, `${rel} : la feuille du menu, dans le menu, une fois`);
    }
  }
  // le menu latéral, sur chaque page qui l'a : les cinq catégories de classes (R321)
  assert.deepEqual([...new Set(duMenu.get('index.html'))], ['couleur-classe-melee', 'couleur-classe-distance', 'couleur-classe-magiques', 'couleur-classe-raciales', 'couleur-classe-speciales'], 'le menu : les cinq catégories');
  for (const rel of ['races/index.html', 'archives/index.html']) assert.deepEqual(duMenu.get(rel), duMenu.get('index.html'), `${rel} : le même menu`);
  // chaque zone du lot pose bien ses classes
  const zones = {
    'classes/index.html': ['couleur-classe-melee', 'couleur-classe-distance', 'couleur-classe-magiques', 'couleur-classe-raciales', 'couleur-classe-speciales'],
    // la page d'une classe, hors du menu latéral (R321 : son ancien menu des cinq types est celui du site, compté à part) : celle de sa catégorie
    'classes/guerrier/index.html': ['couleur-classe-melee'],
    'races/index.html': ['couleur-race-pure', 'couleur-race-hybride'],
    'races/humain/index.html': ['couleur-race-pure'],
  };
  for (const [rel, attendues] of Object.entries(zones)) {
    assert.ok(existsSync(join(dist, rel)), `page construite : ${rel}`);
    assert.deepEqual([...new Set(parPage.get(rel))], attendues, rel);
  }
  // la fiche pose ses classes au navigateur, d'après regles.json : toutes dans la feuille de la fiche (familles d'une zone)
  const regles = JSON.parse(lire('fiche/regles.json'));
  const fiche = lire('fiche/index.html');
  const classes = [...regles.races, ...regles.classes, ...Object.values(regles.race_par_nature), regles.neutre, ...regles.resistance_paliers,
    regles.mode_hyper, regles.mode_hyper.cent].map((x) => x.classe);
  assert.ok(classes.length > 60, `${classes.length} classes`);
  for (const c of classes) assert.ok(CLASSE_DU_LOT_DES_CLASSES_ET_RACES.test(c) && fiche.includes(`.${c}{`), `${c} : dans la feuille de la fiche`);
  assert.ok([...regles.races, ...regles.classes].every((x) => !('couleur' in x) && !('texte' in x)), 'regles.json : aucune couleur de race ni de classe');
});

// Lot des matériaux, des armes de départ, des types d'armure et des poids des boucliers (même demande, mêmes choix de cadrage : skill ui-couleurs) : sur
// toute page construite, aucune de ces couleurs en style ; chaque classe posée existe dans une feuille de la page (familles d'une zone, émises par les
// onglets Armes, Armures et Boucliers, la page Composants et la fiche).
/** Les éléments que les pages posent sur la couleur d'un matériau, des armes de départ, d'un type d'armure ou d'un poids de bouclier. */
const ELEMENTS_DU_LOT_DES_ARMES_ET_ARMURES = new Set(['materiau', 'arme-fiche__materiau', 'armes', 'pmat__nom', 'ptype', 'pmat-pastille', 'ppoids', 'poids', 'comp-teinte']);
const CLASSE_DU_LOT_DES_ARMES_ET_ARMURES = /^couleur-(?:materiau|arme|armure|poids)-/;

test('couleurs des matériaux, des armes de départ, des types d’armure et des poids des boucliers : jamais en style sur une page construite, toujours par une classe qui existe', options, () => {
  const parPage = new Map();
  for (const fichier of walk(dist).filter((f) => f.endsWith('.html'))) {
    const rel = relative(dist, fichier).split('\\').join('/');
    const html = lirePage(fichier);
    // les variables de ces couleurs ne sont plus posées en style, nulle part
    assert.doesNotMatch(html, /style="[^"]*(?:--mat:|--mat-texte:|--t:|--depart:)/, `${rel} : une variable de couleur du lot en style`);
    for (const [balise, classe] of html.matchAll(/<[a-z][a-z0-9]*\b[^>]*\bclass="([^"]*)"[^>]*>/g)) {
      const jetons = classe.split(/\s+/);
      if (!jetons.some((c) => CLASSE_DU_LOT_DES_ARMES_ET_ARMURES.test(c) || ELEMENTS_DU_LOT_DES_ARMES_ET_ARMURES.has(c))) continue;
      assert.doesNotMatch(balise, /\bstyle="/, `${rel} : un style sur un élément du lot : ${balise}`);
      for (const c of jetons.filter((x) => CLASSE_DU_LOT_DES_ARMES_ET_ARMURES.test(x))) {
        assert.ok(html.includes(`.${c}{`), `${rel} : la classe ${c} n’est pas dans une feuille de la page`);
        parPage.set(rel, new Set([...(parPage.get(rel) ?? []), c]));
      }
    }
  }
  // chaque zone du lot pose bien ses classes : les pages Armes (matériaux, armes de départ), Armures (types), Boucliers (types, poids), la page
  // Composants (matériaux)
  const pagesDuLot = { armes: 'ressources/armes/index.html', armures: 'ressources/armures/index.html', boucliers: 'ressources/bouclier/index.html' };
  const classesDe = (cle) => parPage.get(pagesDuLot[cle]) ?? new Set();
  for (const c of ['couleur-arme-depart', 'couleur-materiau-fer', 'couleur-materiau-titane']) assert.ok(classesDe('armes').has(c), `les armes : ${c}`);
  for (const c of ['couleur-armure-leger', 'couleur-armure-intermediaire', 'couleur-armure-lourd']) assert.ok(classesDe('armures').has(c), `les armures : ${c}`);
  for (const c of ['couleur-poids-leger', 'couleur-poids-tres-lourd']) assert.ok(classesDe('boucliers').has(c), `les boucliers : ${c}`);
  const composants = parPage.get('ressources/composants/index.html') ?? new Set();
  assert.ok(composants.has('couleur-materiau-fer') && composants.has('couleur-materiau-par-defaut'), 'les composants : un matériau d’arme et un d’armure');
  assert.ok(![...parPage.keys()].some((rel) => ![...Object.values(pagesDuLot), 'ressources/composants/index.html'].includes(rel)), `ailleurs : ${[...parPage.keys()]}`);
  // la fiche pose la classe du poids au navigateur, d'après regles.json : dans la feuille de la fiche, sans couleur
  const regles = JSON.parse(lire('fiche/regles.json'));
  const fiche = lire('fiche/index.html');
  assert.ok(regles.poids_bouclier.length >= 4);
  for (const p of regles.poids_bouclier) {
    assert.ok(/^couleur-poids-/.test(p.classe) && fiche.includes(`.${p.classe}{`), `${p.classe} : dans la feuille de la fiche`);
    assert.ok(!('couleur' in p) && !('texte' in p), `regles.json : aucune couleur de poids (${p.id})`);
  }
});

// Lot des niveaux des accessoires (même demande, mêmes choix de cadrage : skill ui-couleurs) : sur toute page construite, aucune couleur de niveau en
// style (ni `--niv`, en style comme dans data-niveaux) ; chaque classe posée existe dans une feuille de la page (famille d'une zone, émise par la page
// Accessoires, et seulement là).
/** Les éléments que la page Accessoires pose sur la couleur d'un niveau. */
const ELEMENTS_DU_LOT_DES_ACCESSOIRES = new Set(['acc-niveau-pastille', 'acc-effet', 'acc-competence', 'acc-monture', 'acc-produit']);
const CLASSE_DU_LOT_DES_ACCESSOIRES = /^couleur-niveau-/;

test('couleurs des niveaux des accessoires : jamais en style sur une page construite, toujours par une classe qui existe', options, () => {
  const parPage = new Map();
  for (const fichier of walk(dist).filter((f) => f.endsWith('.html'))) {
    const rel = relative(dist, fichier).split('\\').join('/');
    const html = lirePage(fichier);
    // la variable de ces couleurs n'est plus posée, nulle part (ni en style, ni dans l'attribut data-niveaux d'une ligne de compétence)
    assert.doesNotMatch(html, /--niv\b/, `${rel} : --niv`);
    for (const [balise, classe] of html.matchAll(/<[a-z][a-z0-9]*\b[^>]*\bclass="([^"]*)"[^>]*>/g)) {
      const jetons = classe.split(/\s+/);
      if (!jetons.some((c) => CLASSE_DU_LOT_DES_ACCESSOIRES.test(c) || ELEMENTS_DU_LOT_DES_ACCESSOIRES.has(c))) continue;
      assert.doesNotMatch(balise, /\bstyle="/, `${rel} : un style sur un élément du lot : ${balise}`);
      for (const c of jetons.filter((x) => CLASSE_DU_LOT_DES_ACCESSOIRES.test(x))) {
        assert.ok(html.includes(`.${c}{`), `${rel} : la classe ${c} n’est pas dans une feuille de la page`);
        parPage.set(rel, new Set([...(parPage.get(rel) ?? []), c]));
      }
    }
  }
  // la page Accessoires pose les cinq niveaux (pastilles de l'étape 3, lignes d'effet et de monture), et elle seule
  assert.deepEqual([...(parPage.get('ressources/accessoires/index.html') ?? [])].sort(), [1, 2, 3, 4, 5].map((n) => `couleur-niveau-${n}`));
  assert.deepEqual([...parPage.keys()], ['ressources/accessoires/index.html'], 'ailleurs : aucune');
  // les classes que le script reprend d'une ligne de compétence (data-niveaux) : des classes de la feuille de la page, jamais une couleur
  const equipement = lire('ressources/accessoires/index.html');
  const niveaux = [...equipement.matchAll(/data-niveaux="([^"]+)"/g)].flatMap((m) => JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')));
  assert.ok(niveaux.length >= 20, `${niveaux.length} niveaux de compétence`);
  for (const n of niveaux) {
    assert.ok(CLASSE_DU_LOT_DES_ACCESSOIRES.test(n.classe) && equipement.includes(`.${n.classe}{`), `data-niveaux : ${n.classe}`);
    assert.ok(!('style' in n), 'plus de style dans data-niveaux');
  }
});

// Lot de la chronologie (même demande, mêmes choix de cadrage : skill ui-couleurs) : sur toute page construite, aucune couleur d'événement en style (ni
// `--c`, `--c-avant`, `--c-apres` dans un style des pages de la chronologie, ni `--couleur-evenement`, nulle part) ; chaque classe `couleur-evenement-…` posée existe dans la feuille
// des couleurs des événements de la page (`<style data-couleurs-chronologie>`), émise par les pages de la chronologie seules.
/** Les éléments que la chronologie pose sur la couleur d'un événement. */
const ELEMENTS_DE_LA_CHRONOLOGIE = new Set(['chrono', 'frise__evenement', 'frise__barre', 'frise__morceau']);
const CLASSE_DE_LA_CHRONOLOGIE = /^couleur-evenement-/;

test('couleurs des événements de la chronologie : jamais en style sur une page construite, toujours par une classe de la feuille de la page', options, () => {
  const avecFeuille = [];
  let posees = 0;
  for (const fichier of walk(dist).filter((f) => f.endsWith('.html'))) {
    const rel = relative(dist, fichier).split('\\').join('/');
    const html = lirePage(fichier);
    assert.doesNotMatch(html, /--couleur-evenement/, `${rel} : --couleur-evenement`);
    // (depuis le lot des parties du guide, l'accueil ne pose plus de `--c` en style : le contrôle vaut pour toute page)
    assert.doesNotMatch(html, /style="[^"]*--c(?:-avant|-apres)?:/, `${rel} : une couleur en style (--c)`);
    const feuilles = [...html.matchAll(/<style data-couleurs-chronologie>([^<]*)<\/style>/g)].map((m) => m[1]);
    assert.ok(feuilles.length <= 1, `${rel} : une seule feuille des couleurs des événements`);
    if (feuilles.length) avecFeuille.push(rel);
    for (const [balise, classe] of html.matchAll(/<[a-z][a-z0-9]*\b[^>]*\bclass="([^"]*)"[^>]*>/g)) {
      const jetons = classe.split(/\s+/);
      if (!jetons.some((c) => CLASSE_DE_LA_CHRONOLOGIE.test(c) || ELEMENTS_DE_LA_CHRONOLOGIE.has(c))) continue;
      assert.doesNotMatch(balise, /\bstyle="/, `${rel} : un style sur un élément de la chronologie : ${balise.slice(0, 160)}`);
      for (const c of jetons.filter((x) => CLASSE_DE_LA_CHRONOLOGIE.test(x))) {
        posees += 1;
        assert.ok(feuilles[0]?.includes(`.${c}{`), `${rel} : la classe ${c} n’est pas dans la feuille des couleurs des événements de la page`);
      }
    }
  }
  // la feuille : /chronologie/ et la page de chaque événement, et seulement elles
  const pagesDeLaChronologie = walk(join(dist, 'chronologie')).filter((f) => f.endsWith('index.html')).map((f) => relative(dist, f).split('\\').join('/')).sort();
  // /chronologie/ et une page par événement de la base (le site de dev en crée et en supprime : le nombre suit la base)
  const nEvenements = ouvrirBase().prepare('SELECT count(*) AS n FROM evenement').get().n;
  assert.equal(pagesDeLaChronologie.length, nEvenements + 1, `${pagesDeLaChronologie.length} pages de la chronologie`);
  assert.deepEqual(avecFeuille.sort(), pagesDeLaChronologie);
  assert.ok(posees >= nEvenements * 100, `${posees} classes posées`);
});

// Lot des parties du guide (même demande, mêmes choix de cadrage : skill ui-couleurs) : sur toute page construite, aucune couleur d'une partie en style
// (ni `--couleur-partie`, ni `--sommaire-couleur`, ni `--etape`, ni le `--c` des cartes de l'accueil) ; chaque classe `couleur-partie-…` posée existe dans
// une feuille de la page (famille d'une zone : une page de Découvrir, l'accueil, la fiche, et seulement elles ; plus les pages des Bases, à l'accent du
// site depuis le 2026-11-05 : « Accent du site »).
/** Les éléments que les pages posent sur la couleur d'une partie. */
const ELEMENTS_DES_PARTIES = new Set(['guide-reference', 'sommaire', 'accueil-debut__carte', 'fiche-zone']);
const CLASSE_DES_PARTIES = /^couleur-partie-/;

test('couleurs des parties du guide : jamais en style sur une page construite, toujours par une classe d’une feuille de la page', options, () => {
  const parPage = new Map();
  const feuille = cssDesFamilles(['partie']);
  for (const fichier of walk(dist).filter((f) => f.endsWith('.html'))) {
    const rel = relative(dist, fichier).split('\\').join('/');
    const html = lirePage(fichier);
    assert.doesNotMatch(html, /--couleur-partie|--sommaire-couleur|style="[^"]*--etape/, `${rel} : une couleur de partie en style`);
    for (const [balise, classe] of html.matchAll(/<[a-z][a-z0-9]*\b[^>]*\bclass="([^"]*)"[^>]*>/g)) {
      const jetons = classe.split(/\s+/);
      if (!jetons.some((c) => CLASSE_DES_PARTIES.test(c) || ELEMENTS_DES_PARTIES.has(c))) continue;
      assert.doesNotMatch(balise, /\bstyle="/, `${rel} : un style sur un élément d’une partie : ${balise.slice(0, 160)}`);
      // un mot-clé coloré d'une partie (migration 0098 : sa balise, sa tuile, sa bulle) : sa classe vient de la feuille des mots-clés colorés, sur chaque
      // page ; il n'est pas une page qui pose la couleur d'une partie
      // (et sa ligne dans le tableau du Glossaire, le liseré de sa couleur : décision R234 (1))
      const motCle = jetons.some((c) => ['mot-cle', 'mot-cle-definition', 'bulle', 'glossaire-mot__ligne', 'glossaire-mot__suite'].includes(c));
      for (const c of jetons.filter((x) => CLASSE_DES_PARTIES.test(x))) {
        assert.ok(html.includes(`.${c}{`), `${rel} : la classe ${c} n’est pas dans une feuille de la page`);
        if (!motCle) parPage.set(rel, new Set([...(parPage.get(rel) ?? []), c]));
      }
    }
    // la feuille des parties d'une page, hors de celle des mots-clés colorés (layouts/Base.astro, sur chaque page) ; le Glossaire émet toutes les
    // familles d'une zone, pour le liseré et le choix de la couleur d'un mot-clé (pages/regles/glossaire.astro, test/palette-css.test.mjs)
    const sansMotsCles = html.replace(/<style data-couleurs-mots-cles>[^<]*<\/style>/, '');
    if (/\.couleur-partie-[a-z-]+\{/.test(sansMotsCles) && rel !== 'regles/glossaire/index.html') {
      assert.ok(parPage.has(rel), `${rel} : la feuille des parties sans aucune classe posée`);
      // (la fiche l'émet avec ses autres familles d'une zone, FAMILLES_DE_LA_FICHE : test/palette-css.test.mjs)
      if (rel !== 'fiche/index.html') assert.equal(html.split(`<style>${feuille}</style>`).length - 1, 1, `${rel} : la feuille des parties, une fois`);
      assert.equal(sansMotsCles.split('.couleur-partie-creer{').length - 1, 1, `${rel} : une seule feuille des parties`);
    }
  }
  // les pages qui les posent : les deux de Découvrir, l'accueil, la fiche, et la création du personnage (introduction et six étapes, PAGES_DE_LA_CREATION,
  // partie « creer », défaut confirmé par le propriétaire), montrée aussi à l'adresse de l'onglet qu'une page de la création ouvre, et à /regles/ si
  // cet onglet est le premier (page d'ouverture ; le plan se lit dans la base, R385) ; aucune autre page des onglets des Règles : l'accent du site
  // (« Accent du site », réponse du 2026-11-05)
  const creation = PAGES_DE_LA_CREATION.pages.map((id) => [`${cheminDePage(id)}index.html`, ['creer']]);
  const ongletsDuPlan = ouvrirBase().prepare('SELECT id, ouverture_page_id AS ouverture FROM regles_onglet ORDER BY ordre, id').all();
  const ouvertures = [['regles/index.html', ongletsDuPlan[0]], ...ongletsDuPlan.map((o) => [`regles/${o.id}/index.html`, o])]
    .filter(([, o]) => PAGES_DE_LA_CREATION.pages.includes(o.ouverture)).map(([rel]) => [rel, ['creer']]);
  const attendues = { 'index.html': ['decouvrir', 'creer'],
    'fiche/index.html': ['creer', 'jouer', 'decouvrir', 'progresser', 'plus-loin'], 'decouvrir/index.html': ['decouvrir'], 'decouvrir/l-univers/index.html': ['decouvrir'],
    ...Object.fromEntries(creation), ...Object.fromEntries(ouvertures) };
  for (const [rel, parties] of Object.entries(attendues)) {
    assert.deepEqual([...(parPage.get(rel) ?? [])].sort(), [...new Set(parties)].map((p) => `couleur-partie-${p}`).sort(), rel);
  }
  assert.deepEqual([...parPage.keys()].filter((rel) => !(rel in attendues)), [], 'ailleurs');
  assert.equal(parPage.size, 2 + 2 + 7 + ouvertures.length, 'l’accueil, la fiche, les deux pages de Découvrir, les sept de la création et les adresses d’ouverture qui en montrent une');
  assert.ok(!parPage.has('regles/meteo/index.html') && !parPage.has('regles/les-degats/index.html') && !parPage.has('mj/index.html'), 'une autre page : l’accent du site');
});

// Lot des archives et de la mise à jour (même demande, mêmes choix de cadrage : skill ui-couleurs) : aucune famille de la palette ; leurs couleurs sont des
// jetons du thème (styles/global/base.css). Les trois pages n'émettent que la feuille de chaque page (Base.astro), aucune d'une zone, ne posent aucun style,
// et leur feuille insérée (?raw) n'écrit aucune couleur, hors le noir de mélange du voile des boîtes de dialogue.
test('/archives/, /mise-a-jour/ et /maintenance/ : aucune feuille de zone de la palette, aucun style, aucune couleur écrite dans leur feuille', options, () => {
  const palette = cssDeLaPalette();
  for (const [rel, source] of [['archives/index.html', 'archives/archives.css'], ['mise-a-jour/index.html', 'mise-a-jour/mise-a-jour.css'],
    ['maintenance/index.html', 'maintenance/maintenance.css']]) {
    const html = lire(rel);
    assert.doesNotMatch(html, /\bstyle="/, `${rel} : un style`);
    assert.equal(html.split(`<style>${palette}</style>`).length - 1, 1, `${rel} : la feuille de chaque page, une fois`);
    // la feuille des mots-clés colorés (migration 0098), sur chaque page aussi (layouts/Base.astro)
    const motsCles = cssDesMotsClesDuSite();
    assert.equal(html.split(`<style data-couleurs-mots-cles>${motsCles}</style>`).length - 1, 1, `${rel} : la feuille des mots-clés colorés, une fois`);
    // toute classe de couleur de la page est dans l'une de ces deux feuilles : aucune autre famille d'une zone, ni second rang des caractéristiques, ni
    // combinaison de potion, ni événement de la chronologie
    const classes = [...html.matchAll(/\.(couleur-[a-z0-9-]+)\{/g)].map((m) => m[1]);
    assert.ok(classes.length > 30, `${rel} : ${classes.length} classes`);
    // (et la feuille du menu latéral, posée dans le menu de chaque page : les catégories de classes, palette-css.mjs#FAMILLES_DU_MENU, R321)
    const menu = cssDuMenu();
    assert.equal(html.split(`<style>${menu}</style>`).length - 1, 1, `${rel} : la feuille du menu latéral, une fois`);
    for (const c of classes) assert.ok(palette.includes(`.${c}{`) || motsCles.includes(`.${c}{`) || menu.includes(`.${c}{`), `${rel} : ${c} n’est pas de la feuille de chaque page`);
    assert.doesNotMatch(html, /data-couleurs-chronologie/, rel);
    // la feuille de la page, insérée telle quelle : sans hex ni fonction de couleur écrite (le voile : noir de mélange)
    const feuille = readFileSync(new URL(`../src/styles/${source}`, import.meta.url), 'utf8');
    assert.ok(html.includes(feuille.trim()), `${rel} : la feuille ${source} insérée`);
    const autres = [...html.matchAll(/<style>([^<]*)<\/style>/g)].map((m) => m[1]).filter((css) => css !== palette && css !== cssDesAttributs() && css !== menu);
    assert.ok(autres.length >= 1, rel);
    for (const css of autres) {
      const sansMelange = css.replace(/color-mix\(in srgb, #000 \d+%, transparent\)/g, '');
      assert.deepEqual(sansMelange.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(\s*\d/gi) ?? [], [], `${rel} : une couleur écrite dans la feuille de la page`);
    }
  }
  // les jetons lus par les feuilles
  assert.ok(lire('archives/index.html').includes('var(--doc-google)') && lire('mise-a-jour/index.html').includes('var(--texte-sur-good)'));
});

// « Posé une fois par page » (skill ui-onglets ; R277, onglets écrits dans un texte : lib/pose-unique.mjs) : la feuille des groupes d'onglets
// (`<style data-onglets-feuille>`, components/SupportDuMarkdown.astro) n'est pas écrite deux fois dans une page construite, même quand plusieurs textes
// de la page ont un groupe. (Le script en ligne de la classe `js` n'est pas compté ici : ClassePage.astro et ArmesPage.astro ont le leur, en plus de
// celui d'Onglets.astro, sans marque qui les distingue.)
const FEUILLE_DES_ONGLETS = /<style\b[^>]*\sdata-onglets-feuille[\s>=]/g;
/** Le nombre de feuilles des onglets écrites dans une page. */
const feuillesDesOnglets = (html) => (html.match(FEUILLE_DES_ONGLETS) ?? []).length;

test('feuillesDesOnglets : compte chaque feuille des onglets d’une page, rien d’autre', () => {
  const feuille = '<style data-onglets-feuille>.onglets-md{}</style>';
  assert.equal(feuillesDesOnglets(`<head>${feuille}</head>`), 1);
  assert.equal(feuillesDesOnglets(`${feuille}<p>x</p>${feuille}`), 2, 'un doublon se voit');
  assert.equal(feuillesDesOnglets('<style data-couleurs-texte>.x{}</style><p>data-onglets-feuille</p>'), 0, 'ni une autre feuille, ni le mot dans le texte');
});

test('chaque page construite écrit au plus une fois la feuille des onglets', options, () => {
  const doubles = walk(dist).filter((f) => f.endsWith('.html')).flatMap((f) => {
    const n = feuillesDesOnglets(lirePage(f));
    return n > 1 ? [`${relative(dist, f)} : × ${n}`] : [];
  });
  assert.deepEqual(doubles, []);
});

test('R476 : référencement — noindex, canonique unique et absolue, titres distincts, descriptions, sitemap de la seule production', options, () => {
  const prod = construitEnProduction();
  const titres = new Map();
  const indexables = [];
  const fautes = [];
  const pages = readdirSync(dist, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.html') && !f.startsWith('_'));
  for (const rel of pages) {
    const html = readFileSync(join(dist, rel), 'utf8');
    const tete = html.slice(0, html.indexOf('</head>'));
    const chemin = rel.replace(/index\.html$/, '');
    const noindex = tete.includes('<meta name="robots" content="noindex, follow">');
    const canoniques = [...tete.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
    if (noindex !== (!prod || estExclue(chemin))) fautes.push(`${rel} : noindex = ${noindex}`);
    if (rel === '404.html') { if (canoniques.length) fautes.push(`${rel} : canonique`); continue; }
    if (canoniques.length !== 1 || !canoniques[0].startsWith('https://maverick-jdr.com/')) fautes.push(`${rel} : canonique ${canoniques}`);
    if (!/<meta name="description" content="[^"]+">/.test(tete)) fautes.push(`${rel} : sans description`);
    if (noindex || canoniques[0] !== new URL(chemin, 'https://maverick-jdr.com/').href) continue;
    indexables.push(canoniques[0]);
    const titre = tete.match(/<title>([^<]*)<\/title>/)[1];
    // entre types de page : deux fiches d'un même type au même nom sont un homonyme du contenu, pas un défaut du code
    const autre = titres.get(titre);
    if (autre && autre.split('/')[0] !== rel.split('/')[0]) fautes.push(`titre « ${titre} » : ${autre} et ${rel}`);
    titres.set(titre, rel);
  }
  assert.deepEqual(fautes, []);
  const accueil = lire('index.html');
  assert.ok(accueil.includes(`${TITRE_DE_L_ACCUEIL}</title>`));
  assert.match(accueil, /<meta name="description" content="[^"]*Maverick JDR/);
  assert.equal(existsSync(join(dist, 'sitemap.xml')), prod);
  if (prod) {
    const listees = [...readFileSync(join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    assert.deepEqual(listees.sort(), indexables.sort());
    assert.ok(listees.includes('https://maverick-jdr.com/') && listees.includes('https://maverick-jdr.com/fiche/'));
  }
});
