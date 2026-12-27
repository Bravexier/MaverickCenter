// Site CONSTRUIT (client/dist/) : la fiche de personnage (/fiche/, création et modification d'un prétiré) et la recherche des personnages
// (/personnages/), demandes du propriétaire ; l'ancien générateur (/generateur/) a disparu et son adresse mène à la fiche (page 404) ; le menu met
// la fiche à droite, après les métiers ; la fiche se télécharge et s'importe en classeur au modèle V15.2.2 (/fiche/modele.xlsx), s'exporte en feuille
// Google Sheets et s'importe d'une feuille partagée par lien (demandes du propriétaire, 2026-10-15). Ne tourne qu'après `npm run build` (la CI
// l'exécute juste après, sans identifiant client Google) et se saute sinon.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { classesDeLaPalette } from '../src/lib/palette-css.mjs';
import { modeleXlsx } from '../src/lib/fiche-modele.mjs';
import { aideDeLEntrainement } from '../src/lib/fiche-regles.mjs';
import { dispositionDe } from '../src/lib/fiche-tableur-cases.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { COLONNES, FILTRES_PAR_DEFAUT, sectionsDeLaListe } from '../src/lib/personnages-liste.mjs';
import { lireClasseur } from '../src/lib/tableur-lecture.mjs';
import { RACES_DE_LA_0120 } from './aide-races-0120.mjs';
import { entreesDeLaListe, menuLateral, rubriquesDeLEntete } from './aide-menu-html.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const present = existsSync(join(dist, 'fiche', 'index.html'));
const options = present ? {} : { skip: 'site non construit (npm run build)' };
const lire = (rel) => readFileSync(join(dist, rel), 'utf8');

const BLOC = /<(?:section|div) class="fiche-etape[^"]*" id="etape-([a-z]+)"/g;

test('/fiche/ : le bandeau et cinq onglets dans la couleur de leur partie du guide, les données à lire (règles, service) et le script', options, () => {
  const html = lire('fiche/index.html');
  assert.match(html, /<div class="fiche" id="fiche" data-regles="\/fiche\/regles\.json" data-modele="\/fiche\/modele\.xlsx" data-api="\/api\/" data-personnages="\/personnages\/" data-pretires="\/pretires\/" data-fiche="\/fiche\/">/);
  // la couleur du bandeau et de chaque panneau d'onglet (refonte visuelle du 2026-12-05) : la classe de sa partie (lib/palette-css.mjs#classeDePartie), dans la
  // feuille de la page, jamais un style (ni --etape)
  const zones = [...html.matchAll(/<section class="fiche-zone(?: fiche-panneau)?(?: is-active)? (couleur-partie-[a-z-]+)" id="zone-([a-z]+)" aria-labelledby/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(zones, [['bandeau', 'couleur-partie-jouer'], ['identite', 'couleur-partie-creer'], ['jeu', 'couleur-partie-jouer'], ['equipement', 'couleur-partie-decouvrir'], ['progression', 'couleur-partie-progresser'], ['notes', 'couleur-partie-plus-loin']]);
  for (const [, classe] of zones) assert.ok(html.includes(`.${classe}{`), `${classe} : dans une feuille de la page`);
  assert.doesNotMatch(html, /style="[^"]*--etape/, 'plus de --etape en style');
  for (const champ of ['nom', 'surnom', 'lieu_origine', 'xp', 'metier_id', 'caracteristique_magie_id', 'bourse_pp', 'notes', 'evenements', 'gains_sante', 'gains_chakra']) {
    assert.match(html, new RegExp(`data-champ="${champ}"`), champ);
  }
  // plus de statut (brouillon, validé, archivé : demande du propriétaire, migration 0038) : les contrôles signalent, n'empêchent jamais d'enregistrer
  assert.ok(!html.includes('data-champ="statut"') && !html.includes('id="fiche-statut"'), 'plus de sélecteur « Statut » dans la barre');
  assert.ok(!/brouillon|« validée »/i.test(html), 'ni brouillon ni fiche « validée » dans les textes de la page (aide du cadre « Contrôle des règles »)');
  assert.match(html, /Toute fiche est contrôlée, même inachevée : une règle enfreinte est signalée, elle n’empêche pas d’enregistrer\./);
  assert.ok(!html.includes('data-champ="ambidextrie"'), 'plus de case « Ambidextrie » : l’attaque à deux armes est calculée (décision R46)');
  assert.match(html, /<style>[^<]*\.fiche-etape/, 'feuille de style de la fiche insérée dans la page');
  assert.match(html, /<script type="module" src="\/_astro\/[^"]+\.js"><\/script>/);
  assert.match(html, /<button type="button" class="fiche-barre__principal" id="fiche-enregistrer" disabled>Enregistrer<\/button>/);
  // les éléments que les règles ont retirés de la fiche (décision R42) : une bannière, remplie par le script d'après les notes, cachée à l'impression
  assert.ok(html.includes('<p class="banner fiche-retraits" id="fiche-retraits" role="status" hidden></p>'), 'bannière des retraits');
  assert.ok(html.indexOf('id="fiche-retraits"') > html.indexOf('id="fiche-indisponible"'), 'sous la bannière du service');
  assert.match(html, /@media print\s*\{[^}]*\.fiche-retraits[^}]*display:\s*none/, 'masquée à l’impression');
});

test('/fiche/ en bandeau et cinq onglets (refonte visuelle du 2026-12-05, ordre de R350, « Notes » de R474) : identité, détails, équipement, progression, notes ; les blocs gardent leurs identifiants', options, () => {
  const html = lire('fiche/index.html');
  const fiche = html.slice(html.indexOf('<div class="fiche" id="fiche"'));
  const jetons = [...fiche.matchAll(/<(?:section|div) class="[^"]*" id="(zone|etape)-([a-z-]+)"/g)].map((m) => (m[1] === 'zone' ? `[${m[2]}]` : m[2]));
  assert.deepEqual(jetons, ['[bandeau]', 'attributs',
    '[identite]', 'portrait', 'identite', 'race', 'biographie',
    '[jeu]', 'caracteristiques', 'jeu-onglets', 'armes', 'sorts', 'actions', 'passifs', 'ceinture', 'posture',
    '[equipement]', 'armure', 'bouclier', 'resistances', 'accessoires', 'bourse', 'inventaire', 'preparer',
    '[progression]', 'progression', 'choix', 'entrainement', 'jeu',
    '[notes]', 'notes']);
  assert.ok(!fiche.includes('fiche-zones-nav') && !fiche.includes('fiche-etapes'), 'ni pastilles des zones ni sommaire des blocs');
  assert.doesNotMatch(fiche, /id="choix-(?:aller|reduire)"|est-tiroir|zone-parametres|zone-portee|zone-situation/, 'plus de tiroir « Choix à faire » ni de zones empilées');
  // les onglets (components/Onglets.astro) : les cinq parties, puis les sous-onglets d'« En jeu » (R173 : les actions, puis les passifs) ; chacun mène à son panneau
  const onglets = [...fiche.matchAll(/<a class="onglet[^"]*" id="onglet-([a-z]+)" href="#([a-z-]+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(onglets, [['identite', 'zone-identite'], ['jeu', 'zone-jeu'], ['equipement', 'zone-equipement'], ['progression', 'zone-progression'], ['notes', 'zone-notes'],
    ['armes', 'etape-armes'], ['sorts', 'etape-sorts'], ['actions', 'etape-actions'], ['passifs', 'etape-passifs']]);
  assert.match(fiche, /<nav class="fiche-onglets" data-onglets="Parties de la fiche"/);
  assert.match(fiche, /<nav class="jeu-onglets__barre" data-onglets="Armes, sorts, actions et passifs"/);
  // la pastille « N choix » est sur l'onglet « Progression », cachée tant que le script n'a rien compté ; le contrôle des règles, en ligne avant le bandeau
  assert.match(fiche, /id="onglet-progression" href="#zone-progression">Progression <span class="onglet__compte onglet__compte--attente" id="choix-compte" hidden><\/span>/);
  assert.ok(fiche.indexOf('id="fiche-controles"') > 0 && fiche.indexOf('id="fiche-controles"') < fiche.indexOf('id="zone-bandeau"'), 'au-dessus du bandeau');
  // un onglet fermé reste dans la page (ses éléments se calculent comme avant), seulement masqué sous `html.js` ; sans JavaScript, les panneaux se suivent
  assert.match(html, /html\.js \.fiche-panneau:not\(\.is-active\)[^{]*\{\s*display:\s*none/);
  assert.ok(!/class="num"/.test(fiche), 'aucun numéro de bloc');
});

test('/fiche/, onglet « En jeu » : caractéristiques et compétences | armes, sorts, actions, passifs puis la ceinture | postures ; les maîtrises dans « Choix » (demande du propriétaire du 2026-10-23)', options, () => {
  const html = lire('fiche/index.html');
  const fiche = html.slice(html.indexOf('<div class="fiche" id="fiche"'));
  // l'ordre du DOM est celui des écrans moyens et des téléphones : le bandeau (attributs), les compétences, le cadre à sous-onglets (armes, sorts, actions puis
  // passifs : décision R173), la ceinture dessous, les postures
  const ordre = ['attributs', 'caracteristiques', 'jeu-onglets', 'armes', 'sorts', 'actions', 'passifs', 'ceinture', 'posture'].map((id) => fiche.indexOf(`id="etape-${id}"`));
  assert.ok(ordre.every((i, n) => i > 0 && (n === 0 || i > ordre[n - 1])), `ordre du DOM de l’onglet « En jeu » : ${ordre}`);
  const zone = fiche.slice(fiche.indexOf('id="zone-jeu"'), fiche.indexOf('id="zone-equipement"'));
  // les sous-panneaux sont dans le cadre à sous-onglets, la ceinture et les postures en dehors
  const cadre = zone.slice(zone.indexOf('id="etape-jeu-onglets"'), zone.indexOf('id="etape-ceinture"'));
  for (const id of ['armes', 'sorts', 'actions', 'passifs']) assert.match(cadre, new RegExp(`<section class="jeu-panneau[^"]*" id="etape-${id}" aria-labelledby="titre-${id}">`), `${id} : un sous-panneau`);
  assert.match(zone, /id="etape-ceinture"/);
  // les maîtrises ne sont plus dans cet onglet
  assert.ok(zone.length > 0 && !/id="(?:maitrises|budget-maitrises|maitrises-sources|maitrises-familles)"|Maîtrises d’armes/.test(zone), 'plus de maîtrises dans l’onglet « En jeu »');
  // le tableau des familles à côté des cartes dès que le bloc a la place, dessous sinon (sans défilement horizontal de la page)
  assert.match(html, /\.maitrises\s*\{\s*container-type:\s*inline-size/);
  assert.match(html, /@container \(min-width:\s*44rem\)\s*\{\s*\.maitrises__grille\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1\.1fr\) minmax\(0,\s*1fr\)/);
});

test('/fiche/, cadre « Choix » : les maîtrises d’armes en bas du cadre, sous ses deux piles (demande du propriétaire du 2026-10-23 : « La partie maitrise d’arme vont déscendre dans l’encart des \"choix\" »)', options, () => {
  const html = lire('fiche/index.html');
  const debut = html.indexOf('id="etape-choix"');
  const choix = html.slice(debut, html.indexOf('</section>', debut));
  // le bloc entier, ids inchangés (le script les lit) : l'en-tête et son compteur, les cartes des sources, puis le tableau calculé
  const bloc = choix.slice(choix.indexOf('<div class="choix-maitrises">'));
  assert.ok(bloc.length < choix.length, 'le bloc des maîtrises est dans le panneau « Choix »');
  assert.match(bloc, /^<div class="choix-maitrises">\s*<div class="fiche-entete-bloc"><h4 class="fiche-sous-titre">Maîtrises d’armes<\/h4><span class="budget" id="budget-maitrises" aria-live="polite"><\/span><\/div>\s*<div id="maitrises" class="maitrises">/);
  // après les deux piles (spécialités, dons à choisir), sur toute la largeur de la grille du panneau
  assert.ok(choix.indexOf('<div class="choix-maitrises">') > choix.indexOf('id="dons"'), 'sous les dons de classe à choisir');
  assert.equal([...choix.matchAll(/class="parametres__pile"/g)].length, 2);
  // décision R181 : les dons obtenus des dons « Variable » du Mage Bleu, juste sous les dons à choisir, cachés tant qu'il n'y en a pas (le script les remplit)
  assert.match(choix, /<div id="dons-obtenus-bloc" hidden><h4 class="fiche-sous-titre">Dons obtenus \(dons « Variable »\)<\/h4><div id="dons-obtenus" class="fiche-etape__dons"><\/div><\/div>/);
  assert.ok(choix.indexOf('id="dons-obtenus-bloc"') > choix.indexOf('id="dons"') && choix.indexOf('id="dons-obtenus-bloc"') < choix.indexOf('<div class="choix-maitrises">'));
  assert.equal([...html.matchAll(/id="maitrises"/g)].length, 1, 'un seul bloc des maîtrises');
});

test('/fiche/ : chaque champ dans son bloc (demandes du propriétaire)', options, () => {
  const html = lire('fiche/index.html');
  const bloc = (id) => {
    const debut = html.indexOf(`id="etape-${id}"`);
    return html.slice(debut, html.indexOf('</section>', debut));
  };
  // l'onglet « Identité » : trois cadres, portrait et alignement | nom, surnom, lieu, métier, dieu | race, magies, classes
  const portrait = bloc('portrait');
  const identite = bloc('identite');
  const race = bloc('race');
  for (const champ of ['nom', 'surnom', 'sexe', 'lieu_origine', 'metier_id']) assert.match(identite, new RegExp(`data-champ="${champ}"`), `identité : ${champ}`);
  assert.match(identite, /id="dieux-choisis"/, 'identité : les dieux choisis, une liste par dieu (R478)');
  for (const champ of ['alignement_loyal', 'alignement_chaotique', 'alignement_bon', 'alignement_mauvais']) assert.match(portrait, new RegExp(`data-champ="${champ}"`), `alignement : ${champ}`);
  // la mise en page du 2026-11-13 (demande du propriétaire) : le métier à droite du lieu d'origine, l'alignement sous le portrait, chaque classe avec sa
  // spécialité à côté, chaque magie avec sa spécialisation à côté (montrée pour un bi-magie seul, R236 (3))
  const ligne = identite.slice(identite.indexOf('class="identite__ligne"'));
  assert.ok(ligne.indexOf('id="metiers"') > ligne.indexOf('data-champ="lieu_origine"'), 'le métier, facultatif, à droite du lieu d’origine');
  assert.ok(portrait.indexOf('<fieldset class="alignement">') > portrait.indexOf('id="portrait"'), 'l’alignement sous le portrait');
  // chaque paire : de son début à celui de la suivante (ses menus contiennent des <div>)
  const paires = race.split('<div class="identite__paire">').slice(1);
  for (const [menu, voisin] of [['magie-innee', 'specialisation-innee'], ['magie-acquise', 'specialisation-acquise'], ['classe-1', 'specialite-1'], ['classe-2', 'specialite-2']]) {
    assert.ok(paires.some((p) => p.includes(`id="choix-${menu}"`) && p.includes(`id="choix-${voisin}"`)), `${voisin} à côté de ${menu}`);
  }
  assert.match(race, /<details class="choix" id="choix-specialisation-innee" hidden>/, 'cachée hors bi-magie');
  assert.match(identite, /<option value="">Sans métier \(facultatif\)<\/option>/);
  // portrait (le logo en attendant une image), niveau seul dans le bandeau (l'XP est dans l'onglet « Progression »), case « Bi-classé »
  assert.match(portrait, /<img class="portrait__image" id="portrait-image" src="\/logo\.webp" data-defaut="\/logo\.webp"/);
  assert.match(portrait, /<input type="file" id="portrait-fichier" accept="image\/\*" hidden>/);
  assert.match(html, /<img class="bandeau__image" id="bandeau-portrait" src="\/logo\.webp"/);
  assert.match(html, /<strong id="identite-niveau">1<\/strong>/);
  assert.ok(!identite.includes('data-champ="xp"'), 'pas d’XP dans l’identité');
  assert.match(race, /<input type="checkbox" id="bi-classe">/);
  assert.ok(!html.includes('id="modes"') && !html.includes('id="classe-imposee"'), 'plus de boutons « Une classe / Deux classes » ni de texte de classe imposée');
  // l'alignement, dans la couleur de la classe de son alignement (Neutre avant le script : lib/palette-css.mjs, famille émise par la page)
  assert.match(portrait, /<fieldset class="alignement">[\s\S]*?<output class="alignement__resultat teinte-palette couleur-alignement-neutre" id="alignement-resultat" aria-live="polite">Neutre<\/output>/);
  // le bandeau : les attributs, puis leur 2ᵉ ligne
  const attributs = bloc('attributs');
  assert.match(attributs, /<div id="attributs-barres" class="attributs"><\/div>/, 'valeurs du moment et maximums fusionnés');
  assert.match(attributs, /<div id="attributs-corruption" class="attributs-corruption"><\/div>/);
  assert.ok(!attributs.includes('fiche-aide'), 'pas de texte de calcul');
  // la 2ᵉ ligne (demande du propriétaire du 2026-10-29 : « une 2em ligne où tu y déplacera : les AP / AM / Vitesse et initiative , ainsi que
  // l'interface pour les dégâts reçu ») : l'AP et l'AM, puis initiative, vitesse et nage, puis les dégâts reçus (décisions R98, R171)
  // depuis le 2026-12-05 (demande du propriétaire : « Le bandeau est trop haut ») : les cinq tuiles à droite de la corruption, dans la ligne des attributs,
  // puis les dégâts reçus sur toute la largeur
  assert.match(attributs, /<div class="attributs-tuiles">\s*<ul id="defense-tuiles" class="defense__tuiles" aria-label="Armure totale"><\/ul>\s*<ul id="attributs-pastilles" class="fiche-resume attributs-pastilles" aria-label="Initiative et vitesses"><\/ul>\s*<\/div>/);
  const ligneDesAttributs = attributs.slice(attributs.indexOf('class="attributs-ligne"'), attributs.indexOf('class="attributs-ligne2"'));
  assert.ok(ligneDesAttributs.indexOf('class="attributs-tuiles"') > ligneDesAttributs.indexOf('id="attributs-corruption"'), 'à droite de la corruption, dans la ligne des attributs');
  assert.match(attributs, /<div class="attributs-ligne2">\s*<div id="defense" class="defense"><\/div>/, 'les dégâts reçus dessous');
  for (const id of ['defense', 'defense-tuiles', 'attributs-pastilles']) assert.equal([...html.matchAll(new RegExp(`id="${id}"`, 'g'))].length, 1, `un seul #${id}`);
  assert.ok(!html.includes('id="etape-mouvement"'), 'plus de bloc « Initiative et vitesses » dans l’onglet « Équipement »');
  const armes = bloc('armes');
  assert.match(armes, /<div id="armes" class="equipement equipement--armes"><\/div>/);
  assert.doesNotMatch(armes, /maitrise/, 'le bloc des armes n’a plus les maîtrises (panneau « Choix »)');
  // les maîtrises d'armes, dans le panneau « Choix » (demande du propriétaire du 2026-10-23 ; décision R148, variante A de la maquette, « Bloc des
  // sources ») : le compteur « N points · M à choisir » dans le coin, une carte par source et, à côté, le tableau calculé des familles (remplis par le
  // script) ; plus de curseur de maîtrise ni de quota, pas de points du MJ
  const maitrises = bloc('choix').slice(bloc('choix').indexOf('<div class="choix-maitrises">'));
  assert.match(maitrises, /<span class="budget" id="budget-maitrises" aria-live="polite"><\/span>/, 'le compteur');
  assert.match(maitrises, /<div id="maitrises" class="maitrises">\s*<div class="maitrises__grille">\s*<div class="maitrises__sources">/);
  assert.match(maitrises, /<ul id="maitrises-sources" class="maitrises-sources" aria-labelledby="titre-maitrises-sources"><\/ul>/, 'une carte par source');
  assert.match(maitrises, /<div class="fiche-defile"><table class="fiche-table fiche-table--maitrises" aria-labelledby="titre-maitrises-familles"><caption class="fiche-aide" id="maitrises-legende"><\/caption><thead><tr><th scope="col">Famille<\/th><th scope="col" class="nombre">Points<\/th><th scope="col" class="nombre">Dés<\/th><th scope="col">Sources<\/th><\/tr><\/thead><tbody id="maitrises-familles"><\/tbody><\/table><\/div>/, 'le tableau des familles');
  assert.ok(maitrises.indexOf('id="maitrises-sources"') < maitrises.indexOf('id="maitrises-familles"'), 'les sources, puis le résultat');
  assert.doesNotMatch(maitrises, /type="range"|class="maitrise"|Points du MJ|à confirmer/i, 'ni curseur, ni points du MJ, ni « à confirmer »');
  assert.doesNotMatch(html, /Points du MJ/);
  assert.match(bloc('ceinture'), /<ol id="ceinture" class="ceinture"/, 'les 3 emplacements de la ceinture');
  // les actions (décision R173) : la liste, puis « Fin de combat » (montré par le script quand une action a un compteur par combat)
  const actions = bloc('actions');
  assert.match(actions, /<ul id="actions" class="dons-liste actions-liste" aria-labelledby="titre-actions"><\/ul>\s*<p class="actions__pied"><button type="button" id="fin-de-combat"[^>]*>Fin de combat<\/button><\/p>/);
  // les passifs (décision R173 ; ils remplacent les « Dons débloqués ») : la race, puis les classes, puis l'équipement
  const dons = bloc('passifs');
  assert.match(dons, /<h3 class="visuellement-cache" id="titre-passifs">Passifs<\/h3>/);
  assert.ok(!html.includes('id="etape-dons"') && !html.includes('Dons débloqués'), 'plus de bloc « Dons débloqués »');
  assert.ok(dons.indexOf('id="dons-classes"') > dons.indexOf('id="dons-race"'), 'les dons de la race, puis ceux des classes');
  assert.ok(dons.indexOf('id="passifs-equipement"') > dons.indexOf('id="dons-classes"'), 'puis l’équipement');
  // « Entraînement » (décision R104 ; un texte libre avant, R71) : des lignes, dans son cadre de l'onglet « Progression », à côté de « Choix » (demande du
  // propriétaire du 2026-10-29), plus dans les dons ; les boutons d'ajout dessous, avec l'aide du guide (le paragraphe que la base écrit) ; les acquis à
  // choisir et les bonus non comptés restent dans les dons
  assert.ok(!dons.includes('id="entrainement"') && !dons.includes('titre-entrainement'), 'plus dans les dons débloqués');
  const entrainement = bloc('entrainement');
  assert.match(entrainement, /^id="etape-entrainement" aria-labelledby="titre-entrainement">\s*<h3 id="titre-entrainement">Entraînement<\/h3>\s*<div class="fiche-etape__corps entrainement-panneau">\s*<ul id="entrainement" class="entrainement" aria-labelledby="titre-entrainement"><\/ul>\s*<p class="entrainement__ajouts" id="entrainement-ajouts"><\/p>/);
  assert.ok(html.indexOf('id="etape-entrainement"') > html.indexOf('id="etape-choix"') && html.indexOf('id="etape-entrainement"') < html.indexOf('id="etape-jeu"'));
  assert.equal([...html.matchAll(/id="entrainement"/g)].length, 1, 'un seul bloc de l’entraînement');
  assert.ok(!html.includes('data-champ="entrainement"') && !html.includes('id="fiche-entrainement"'), 'plus de texte libre d’entraînement');
  assert.match(dons, /<div id="acquis-choix-bloc" hidden>/);
  // « Sexe » (R511) : vide, F ou M ; le choix d'un don (R507, R510) a sa liste dans les passifs
  assert.match(identite, /<select data-champ="sexe"[^>]*><option value=""><\/option><option value="F">F<\/option><option value="M">M<\/option><\/select>/);
  assert.match(dons, /<div id="dons-choix-bloc" hidden>/);
  assert.match(dons, /<div id="acquis-non-comptes-bloc" hidden>/);
  const aide = /<p class="fiche-aide" id="entrainement-aide">([\s\S]*?)<\/p>/.exec(entrainement)?.[1] ?? '';
  const guide = aideDeLEntrainement(ouvrirBase());
  const html_ = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // le titre de la page, puis le paragraphe tel que la base l'écrit ; plus de numéro de chapitre (refonte des pages du guide, 2026-10-18), et pas de lien :
  // la fiche reste sans lien vers le guide (demande du propriétaire, docs/character-generator.md, « Compacte »)
  if (guide) assert.ok(aide.startsWith(`<cite>${html_(guide.titre)}</cite> : « ${html_(guide.texte)} »`), 'le titre de la page, puis le paragraphe du guide');
  assert.doesNotMatch(aide, /<a /);
  assert.doesNotMatch(aide, /chapitre \d/);
  assert.match(aide, /Les points d’une compétence s’ajoutent à son acquis ; un livre de sort donne un NM à son sort, qui ne compte pas dans le décompte des NM, et attend tant que le sort n’est pas choisi ; un texte libre note un don évènementiel ou ce que le MJ accorde\./);
  // « Préparer les sorts » (Équipement) : le tableau des emplacements d'avant, avec ses décomptes ; l'onglet Sorts n'a que les tuiles
  assert.match(bloc('preparer'), /<table class="fiche-table fiche-table--sorts" id="sorts"><\/table>/);
  assert.ok(!bloc('sorts').includes('id="sorts"'), 'plus de tableau dans l’onglet Sorts');
  assert.match(bloc('sorts'), /<ul class="sort-tuiles" id="sorts-tuiles"[^>]*><\/ul>/);
  assert.match(bloc('sorts'), /id="sorts-annonce" role="status" aria-live="polite"/);
  // les NM du MJ, pour toute la fiche, juste après le décompte des NM (décision R118 : « noté à coté de la limit de NM »)
  assert.match(bloc('preparer'), /<span class="budget" id="budget-nm"><\/span><label class="budget budget--mj"[^>]*><span aria-hidden="true">\+ MJ<\/span><input type="number" min="0" step="1" inputmode="numeric" data-champ="nm_mj" data-entier id="nm-mj"/);
  // postures (onglet « En jeu »), résistances et armure (onglet « Équipement »)
  const posture = bloc('posture');
  assert.match(posture, /<div id="postures" class="postures__cartes" role="group" aria-labelledby="titre-postures"><\/div>/, 'les six postures en cases');
  assert.match(posture, /<div id="postures-hyper" class="postures__hyper" hidden><\/div>/, 'le Mode Hyper et le Mode Hyper 100 %, une fois débloqués');
  assert.match(bloc('resistances'), /<table class="resistances__table" aria-labelledby="titre-resistances"><tbody id="resistances"><\/tbody><\/table>/);
  assert.match(bloc('resistances'), /<p class="fiche-aide" id="resistances-choix" hidden><\/p>/);
  // une armure complète et la solidité de ses parties (décision R95), remplies par le script comme le bouclier ; la défense totale et les dégâts reçus
  // sont dans la 2ᵉ ligne des attributs (demande du propriétaire du 2026-10-29)
  assert.match(bloc('armure'), /<div id="armures" class="equipement"><\/div>/);
  assert.ok(!bloc('armure').includes('id="defense"'), 'plus la défense dans l’armure');
  assert.match(bloc('bouclier'), /<div id="bouclier" class="equipement"><\/div>/);
  // onglet « Progression »
  const progression = bloc('progression');
  for (const id of ['xp-bloc', 'xp-niveau', 'xp-jauge', 'xp-plus', 'xp-ajout']) assert.match(progression, new RegExp(`id="${id}"`), `progression : ${id}`);
  // gains de niveau (décision R73) : deux totaux, santé et chakra, jamais négatifs ; le total attribué et le total à saisir (rempli par le script)
  const gains = progression.slice(progression.indexOf('<div id="progression" class="gains">'));
  assert.ok(gains.length < progression.length, 'le bloc des gains');
  assert.match(gains, /<label class="gains__champ gains__champ--sante"><span>Santé<\/span><input type="number" min="0" step="1" inputmode="numeric" data-champ="gains_sante" data-entier id="gains-sante"><\/label>/);
  assert.match(gains, /<label class="gains__champ gains__champ--chakra"><span>Chakra<\/span><input type="number" min="0" step="1" inputmode="numeric" data-champ="gains_chakra" data-entier id="gains-chakra"><\/label>/);
  assert.match(gains, /<output class="gains__total" id="gains-total" for="gains-sante gains-chakra"><\/output>/);
  // décision R225 : la santé et son plafond d'un Potentiel Illimité inné, cachés au chargement (le script les montre pour cette magie innée seulement)
  assert.match(gains, /<output class="gains__total" id="gains-sante-potentiel" for="gains-sante" hidden><\/output>/);
  assert.ok(progression.indexOf('id="progression-aide"') < progression.indexOf('id="progression"'), 'l’aide au-dessus des deux champs');
  assert.equal([...html.matchAll(/data-champ="gains_(sante|chakra)"/g)].length, 2, 'un champ chacun, pas un par niveau');
  const choix = bloc('choix');
  for (const id of ['choix-tete', 'choix-attente', 'metier-bloc', 'bloc-carac-magie', 'choix-specialites', 'choix-specialisations-magie', 'dons']) {
    assert.match(choix, new RegExp(`id="${id}"`), `choix : ${id}`);
  }
  // onglet « Équipement » : accessoires, la bourse dessous (même colonne), puis le sac
  assert.ok(html.indexOf('id="etape-bourse"') > html.indexOf('id="etape-accessoires"') && html.indexOf('id="etape-inventaire"') > html.indexOf('id="etape-bourse"') && html.indexOf('id="etape-inventaire"') < html.indexOf('id="zone-progression"'));
  assert.match(bloc('inventaire'), /<table class="fiche-table" id="inventaire"><\/table>/, 'le sac');
  for (const champ of ['bourse_pp', 'bourse_ro', 'bourse_rf']) assert.match(bloc('bourse'), new RegExp(`data-champ="${champ}"`), champ);
  // les événements dans « Progression », les notes seules dans leur onglet (décision R474)
  assert.match(bloc('jeu'), /data-champ="evenements"/);
  assert.doesNotMatch(bloc('jeu'), /data-champ="notes"/);
  assert.match(bloc('notes'), /data-champ="notes"/);
  assert.doesNotMatch(bloc('notes'), /data-champ="evenements"/);
  assert.match(html, /<ul class="controles" id="controles">/);
  // le recadrage du portrait
  assert.match(html, /<dialog class="recadrage" id="recadrage" aria-labelledby="titre-recadrage">/);
});

test('/fiche/, bloc « Sort préparé » (décision R182 (4)) : la plage de réussite critique figée, cachée jusqu’au remplissage ; plus de rappel (R182 (5) abandonnée)', options, () => {
  const html = lire('fiche/index.html');
  const debut = html.indexOf('id="sort-prepare-bloc"');
  assert.ok(debut >= 0, 'bloc du sort préparé');
  const bloc = html.slice(debut, html.indexOf('id="sort-prepare-critique"', debut) + 200);
  assert.match(bloc, /<p[^>]*id="sort-prepare-critique"[^>]*hidden/, 'plage figée, cachée tant que NULL');
  assert.ok(!html.includes('sort-prepare-rappel'), 'plus de rappel de Double coup');
});

test('/fiche/ compacte (demandes du propriétaire) : pas de lien vers le guide, choix en menus déroulants, jauge d’XP avec ajout, suppression', options, () => {
  const html = lire('fiche/index.html');
  const fiche = html.slice(html.indexOf('<div class="fiche" id="fiche"'));
  assert.ok(!/Le guide</.test(fiche) && !/href="\/guide\//.test(fiche), 'aucun lien vers le guide dans la fiche (le menu du site garde le sien)');
  const menus = [...html.matchAll(/<details class="choix" id="choix-([a-z0-9-]+)"( hidden)?>/g)].map((m) => m[1]);
  assert.deepEqual(menus, ['race', 'ethnie', 'magie-innee', 'specialisation-innee', 'magie-acquise', 'specialisation-acquise', 'classe-1', 'specialite-1', 'classe-2', 'specialite-2']);
  for (const conteneur of ['races', 'ethnies', 'magies-innees', 'magies-acquises', 'classe-1', 'classe-2', 'specialite-1', 'specialite-2']) {
    assert.match(html, new RegExp(`<div class="choix__panneau"><(div|ul) id="${conteneur}"`), `${conteneur} dans un menu`);
  }
  assert.match(html, /<input type="number" min="0" step="1" data-champ="xp" data-entier id="xp" aria-label="Expérience \(XP\)">/);
  assert.match(html, /<div class="xp__jauge" id="xp-jauge" role="progressbar"/);
  assert.match(html, /<button type="button" class="xp__plus" id="xp-plus" aria-expanded="false" aria-controls="xp-ajout"/);
  assert.match(html, /<form class="xp__ajout" id="xp-ajout" hidden>/);
  assert.equal([...html.matchAll(/data-champ="xp"/g)].length, 1, 'un seul champ d’XP : celui de la jauge');
  assert.match(html, /<button type="button" class="fiche-barre__danger" id="fiche-supprimer" hidden>Supprimer<\/button>/);
  assert.ok(!html.includes('id="ajout-sort"'), 'les sorts se choisissent dans le tableau, ligne par ligne');
});

test('/fiche/ : la barre Retour, Importer, Télécharger | Supprimer, Assigner à, Visible par, Enregistrer (demande du propriétaire, 2026-12-04) ; les dialogues de choix, « import-cible » et « import-en-ligne »', options, () => {
  const html = lire('fiche/index.html');
  // la barre s'arrête avant la bannière « indisponible »
  const barre = html.slice(html.indexOf('<div class="fiche-barre"'), html.indexOf('id="fiche-indisponible"'));
  // l'ordre de gauche à droite : les contrôles de la barre, dans l'ordre du HTML (Copier et Supprimer : cachés quand ils ne s'appliquent pas)
  const ordre = [...barre.matchAll(/<(?:a|button|label)[^>]* id="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ordre, ['fiche-retour', 'fiche-importer-choix', 'fiche-telecharger-choix', 'fiche-copier',
    'fiche-supprimer', 'fiche-rangement-champ', 'fiche-visibilite-champ', 'fiche-enregistrer']);
  const [gauche, droite] = barre.split('id="fiche-message"');
  assert.ok(gauche.includes('id="fiche-telecharger-choix"') && droite.includes('id="fiche-supprimer"'), 'le message entre les deux groupes');
  assert.match(barre, /<label class="fiche-reglage" id="fiche-rangement-champ" hidden>Assigner à <select id="fiche-rangement"><\/select><\/label>/);
  // plus de « Nouveau », de badge du niveau, ni de JSON ou d'Imprimer
  assert.ok(!/fiche-nouvelle|fiche-niveau|fiche-imprimer|fiche-exporter-tableur|Exporter \(JSON\)|\.json/.test(barre), 'ni Nouveau, ni badge, ni JSON, ni Imprimer');
  assert.match(barre, /<button type="button" id="fiche-importer-choix" aria-haspopup="dialog" aria-controls="importer-choix">Importer<\/button>/);
  assert.match(barre, /<button type="button" id="fiche-telecharger-choix" aria-haspopup="dialog" aria-controls="telecharger-choix" disabled title="Enregistrez la fiche pour la télécharger">Télécharger<\/button>/);
  // les deux dialogues : chaque option garde l'id de l'ancien bouton (le script et la version portable s'en servent)
  const choix = (id) => html.match(new RegExp(`<dialog class="import-cible choix-format" id="${id}" aria-labelledby="titre-${id}">([\\s\\S]*?)</dialog>`))?.[1];
  const importer = choix('importer-choix');
  const telecharger = choix('telecharger-choix');
  assert.ok(importer && telecharger, 'dialogues « importer-choix » et « telecharger-choix »');
  const options_ = (d) => [...d.matchAll(/<button type="button" id="([a-z-]+)"[^>]*>([^<]+)<\/button>|<input type="file" id="(fiche-importer)"[^>]*><span[^>]*>([^<]+)<\/span>/g)]
    .map((m) => (m[1] ? `${m[1]} ${m[2]}` : `${m[3]} ${m[4]}`));
  assert.deepEqual(options_(importer), ['fiche-importer Fichier du PC (.xlsx)', 'fiche-importer-en-ligne Google Sheets (lien)']);
  assert.deepEqual(options_(telecharger), ['fiche-telecharger Fichier pour le PC (.xlsx)', 'fiche-exporter Google Sheets (dans votre Drive)']);
  for (const d of [importer, telecharger]) assert.match(d, /<button type="submit" value="annuler">Annuler<\/button>/);
  // `id` juste après `type="button"` : la version portable (tools/build-artifact.mjs) masque ainsi Télécharger (la barre et ses options) et Importer (en ligne)
  const portable = readFileSync(new URL('../../tools/build-artifact.mjs', import.meta.url), 'utf8').match(/html\.replace\((\/<button type="button" id="[^/]+"\/g), /)?.[1];
  assert.equal(portable, '/<button type="button" id="(fiche-telecharger-choix|fiche-telecharger|fiche-exporter|fiche-importer-en-ligne)"/g');
  for (const id of ['fiche-telecharger-choix', 'fiche-telecharger', 'fiche-exporter', 'fiche-importer-en-ligne']) assert.match(html, new RegExp(`<button type="button" id="${id}"`), id);
  // Télécharger et Exporter grisés dans la page construite (une fiche neuve n'est pas enregistrée ; le script les recalcule) ; la CI construit sans
  // identifiant client Google (SITE_GOOGLE_CLIENT_ID) : Exporter dit qu'il n'est pas configuré
  assert.match(telecharger, /<button type="button" id="fiche-telecharger" disabled title="Enregistrez la fiche pour la télécharger">/);
  // (un attribut vide est écrit sans valeur : le script lit dataset.clientGoogle = '')
  assert.match(telecharger, /<button type="button" id="fiche-exporter" data-client-google(?:="")? disabled title="Export vers Google Sheets pas encore configuré">/);
  assert.ok(!/<script[^>]+src="https:\/\/accounts\.google\.com/.test(html), 'le script de Google n’est pas dans la page : la page le crée au besoin');
  // Importer, fichier du PC : un .xlsx
  const accept = importer.match(/<input type="file" id="fiche-importer" accept="([^"]+)" hidden>/)?.[1].split(',');
  assert.deepEqual(accept, ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);
  assert.match(importer, /<span role="button" tabindex="0" title="Un classeur \.xlsx au modèle de la fiche V15\.2\.2, ordinateur ou auto \(depuis Google Sheets : Fichier › Télécharger › Microsoft Excel\)">/);
  assert.match(importer, /<button type="button" id="fiche-importer-en-ligne" title="Le lien d’une feuille Google Sheets partagée à « Tous les utilisateurs disposant du lien »">/);
  // la connexion à Google : la fenêtre de Google reçoit l'origine du site (cette page seulement ; le reste du site garde Referrer-Policy same-origin)
  const tete = html.slice(0, html.indexOf('</head>'));
  assert.match(tete, /<meta name="referrer" content="strict-origin-when-cross-origin">/);
  assert.ok(!lire('index.html').includes('name="referrer"'), 'pas sur les autres pages');
  // où va une fiche importée quand un prétiré est ouvert : le mettre à jour, en créer un nouveau, ou annuler ; caché à l'impression
  const dialogue = html.match(/<dialog class="import-cible" id="import-cible" aria-labelledby="titre-import-cible">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialogue, 'dialogue « import-cible »');
  assert.match(dialogue, /<form method="dialog"/);
  assert.match(dialogue, /<p>La fiche du classeur remplace celle de la page\.<\/p>/);
  assert.match(dialogue, /<p class="import-cible__perte" id="import-cible-perte" hidden>Les modifications non enregistrées seront perdues\.<\/p>/);
  assert.deepEqual([...dialogue.matchAll(/<button type="submit"[^>]* id="([a-z-]+)" value="([a-z-]+)">([^<]+)<\/button>/g)].map((m) => [m[1], m[2], m[3]]), [
    ['import-cible-maj', 'mettre-a-jour', 'Mettre à jour le prétiré'], ['import-cible-creer', 'creer', 'Créer un nouveau prétiré'], ['import-cible-annuler', 'annuler', 'Annuler'],
  ]);
  // « Importer (en ligne) » : le lien de la feuille (requis), Annuler sans validation ; même classe, donc caché à l'impression
  const enLigne = html.match(/<dialog class="import-cible import-en-ligne" id="import-en-ligne" aria-labelledby="titre-import-en-ligne">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(enLigne, 'dialogue « import-en-ligne »');
  assert.match(enLigne, /<form method="dialog" class="import-cible__corps" id="import-en-ligne-formulaire">/);
  assert.match(enLigne, /<input type="url" id="import-en-ligne-adresse" name="adresse" required inputmode="url" autocomplete="off" spellcheck="false" placeholder="https:\/\/docs\.google\.com\/spreadsheets\/d\/…">/);
  assert.match(enLigne, /Tous les utilisateurs disposant du lien/);
  assert.match(enLigne, /<p class="import-en-ligne__erreur" id="import-en-ligne-erreur" role="alert" hidden><\/p>/);
  assert.deepEqual([...enLigne.matchAll(/<button type="submit"[^>]* id="([a-z-]+)" value="([a-z-]+)"( formnovalidate)?>([^<]+)<\/button>/g)].map((m) => [m[1], m[2], Boolean(m[3]), m[4]]), [
    ['import-en-ligne-importer', 'importer', false, 'Importer'], ['import-en-ligne-annuler', 'annuler', true, 'Annuler'],
  ]);
  assert.match(html, /@media print\s*\{[^}]*\.import-cible[^}]*display:\s*none/, 'dialogues cachés à l’impression');
});

test('/fiche/modele.xlsx : le modèle V15.2.2 ordinateur assemblé au build (lib/fiche-modele.mjs), que la page remplit et relit', options, async () => {
  const octets = new Uint8Array(readFileSync(join(dist, 'fiche', 'modele.xlsx')));
  assert.deepEqual(octets, await modeleXlsx(), 'les octets de lib/fiche-modele.mjs (sortie identique d’un build à l’autre)');
  const classeur = await lireClasseur(octets, { nom: 'modele.xlsx' });
  assert.deepEqual([classeur.format, classeur.feuilles], ['xlsx', ['Personnage']]);
  const feuille = classeur.feuille('Personnage');
  assert.equal(dispositionDe((a) => feuille.cellules.get(a)?.texte ?? '')?.disposition, 'ordinateur');
  assert.deepEqual(feuille.images.map((i) => [i.de, i.a, i.type]), [['A1', 'E5', 'image/png']], 'le logo, en haut à gauche');
});

test('/fiche/regles.json : les règles de la base que lit la page (races et classes : celles de la base, 29 et 41 à l’import)', options, () => {
  const regles = JSON.parse(lire('fiche/regles.json'));
  // le site de dev crée des races et des classes : la page a celles de la base, l'effectif d'import se lit dans l'historique (R1 : 27 races ; R239 : 29)
  const db = ouvrirBase({ sansExemples: false });
  try {
    const historique = historiqueSite(db);
    assert.equal(regles.races.length, db.prepare('SELECT count(*) AS n FROM race').get().n);
    assert.equal(historique.effectifDImport('race'), 27 + RACES_DE_LA_0120.size);
    assert.equal(regles.classes.length, db.prepare('SELECT count(*) AS n FROM classe').get().n);
    assert.equal(historique.effectifDImport('classe'), 41);
  } finally {
    db.close();
  }
  assert.equal(regles.niveaux.length, 20);
  assert.ok(regles.sorts.length > 300);
  assert.ok(regles.classes.every((c) => /^couleur-classe-[a-z]+$/.test(c.classe) && !('couleur' in c) && Number.isInteger(c.groupe.ordre)));
  assert.equal(regles.resistance_paliers.length, 6);
  // décision R155 : les multiplicateurs et les effets que la page applique et affiche
  assert.deepEqual(regles.resistance_paliers.map((p) => [p.id, p.multiplicateur, p.effet]), [['immunite', 0, 'dégâts subis =0'],
    ['grande_resistance', 1 / 3, 'dégâts subis ÷3'], ['resistance', 0.5, 'dégâts subis ÷2'], ['vulnerabilite', 2, 'dégâts subis x2'],
    ['grande_vulnerabilite', 3, 'dégâts subis x3'], ['sensibilite', 4, 'dégâts subis x4']]);
  assert.ok(regles.magies.some((m) => m.resistances.length) && regles.etats.length > 0);
  // la couleur d'une magie : les noms de ses classes de la palette (lib/palette-css.mjs), que la page porte ; jamais une couleur
  const palette = classesDeLaPalette();
  for (const m of regles.magies) assert.ok(palette.has(m.classe) && palette.has(m.classe_2) && !('couleur' in m) && !('texte' in m), m.id);
});

test('/personnages/ (demandes du propriétaire) : filtres sans statut, puis la liste (portrait, nom, race, magies, classes, niveau) dont chaque colonne sauf le portrait se trie (un bouton par en-tête) ; ni phrase d’introduction ni bouton « Nouveau prétiré »', options, () => {
  const html = lire('personnages/index.html');
  // les adresses du service, de la fiche et du logo (portrait par défaut), et les couleurs des magies pour la bordure des lignes (data-couleurs : du
  // JSON, guillemets échappés par Astro)
  const racine = html.match(/<div class="personnages" id="personnages" data-api="\/api\/" data-fiche="\/fiche\/" data-logo="\/logo\.webp" data-couleurs="([^"]+)">/);
  assert.ok(racine, 'racine de la page et ses données');
  const couleurs = JSON.parse(racine[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
  const regles = JSON.parse(lire('fiche/regles.json'));
  // les couleurs : les classes de la palette de chaque magie (la classe de la magie, sa classe de second rang : lib/palette-css.mjs), jamais un hex
  assert.deepEqual(couleurs, Object.fromEntries(regles.magies.map((m) => [m.id, [m.classe, m.classe_2]])), 'les classes de chaque magie de la base, celles de la fiche');
  const palette = classesDeLaPalette();
  assert.ok(Object.values(couleurs).flat().every((c) => palette.has(c)), 'des classes de la palette');
  assert.doesNotMatch(racine[1], /#[0-9a-f]{3,6}\b/i, 'aucune couleur');
  // le titre, puis directement les filtres : plus de phrase d'introduction ni de bouton « Nouveau prétiré » (le seul lien de création est le « + » de « Mes personnages », R322)
  assert.match(html, /<h1>Personnages<\/h1>\s*<form class="personnages-filtres" id="filtres" role="search" aria-label="Filtres">/);
  assert.ok(!html.includes('personnages-nouveau') && !html.includes('Nouveau prétiré'), 'plus de bouton « + Nouveau prétiré »');
  assert.ok(!html.includes('Cliquez sur un en-tête') && !html.includes('des personnages qui ne sont à personne'), 'plus de phrase d’introduction');
  // filtres : ceux de lib/personnages-liste.mjs, plus de statut
  for (const cle of Object.keys(FILTRES_PAR_DEFAUT).filter((c) => !['tri', 'sens'].includes(c))) assert.match(html, new RegExp(`name="${cle}"`), `filtre ${cle}`);
  assert.ok(!html.includes('name="statut"'), 'plus de filtre de statut');
  // l'en-tête de la liste : un bouton par colonne triable, le portrait en simple libellé, dans l'ordre de COLONNES ; plus de tableau
  const tete = html.match(/<div class="personnages-tete" id="tete">([\s\S]*?)<\/div>/);
  assert.ok(tete, 'en-tête de la liste');
  const entetes = [...tete[1].matchAll(/<button type="button" class="col col--([a-z_]+)" data-cle="([a-z_]+)"(?: data-seulement="(?:mes|tous)")?>([^<]+)<span class="fleche" aria-hidden="true">[^<]*<\/span><\/button>|<span class="col col--([a-z_]+)">([^<]+)<\/span>/g)]
    .map((m) => (m[1] ? { cle: m[2], titre: m[3], triable: true, classe: m[1] } : { cle: m[4], titre: m[5], triable: false, classe: m[4] }));
  assert.deepEqual(entetes.map(({ classe, ...e }) => e), COLONNES.map((c) => ({ cle: c.cle, titre: c.titre, triable: Boolean(c.tri) })));
  assert.ok(entetes.every((e) => e.classe === e.cle), 'la classe de chaque en-tête suit sa clé');
  assert.deepEqual(entetes.filter((e) => !e.triable).map((e) => e.cle), ['portrait'], 'seul le portrait ne se trie pas');
  assert.ok(!/data-cle="statut"/.test(html) && !/<th scope="col"/.test(html), 'ni colonne de statut ni tableau');
  // les lignes, remplies par le script de la page (chacune tout entière un lien vers la fiche), rangées en deux sections (R318 ; les prétirés ont leur page, R395) : une liste par section, nommée
  // par son titre ; « Mes personnages » porte l'ancre (id) que vise l'entrée du menu Espace joueur
  const sections = [...html.matchAll(/<section class="personnages-section" id="([a-z-]+)" aria-labelledby="([a-z-]+)" hidden>\s*<h2 id="([a-z-]+)">[^<]+<\/h2>\s*<ol class="personnages-lignes" id="([a-z-]+)" aria-labelledby="([a-z-]+)"><\/ol>(?:\s*<a class="personnages-nouvelle" id="nouvelle-fiche"[^>]*>[\s\S]*?<\/a>)?\s*<\/section>/g)];
  assert.deepEqual(sections.map((m) => m[1]), ['mes-personnages', 'fiches-des-joueurs', 'fiches-sans-joueur'], 'les sections de sectionsDeLaListe (R433 : avec les fiches sans joueur), dans l’ordre');
  assert.equal(Object.keys(sectionsDeLaListe([])).length, sections.length, 'une section par clé de sectionsDeLaListe');
  for (const m of sections) assert.ok(m[2] === m[3] && m[5] === m[3], `la liste de ${m[1]} est nommée par son titre`);
  assert.equal(new Set(sections.map((m) => m[4])).size, sections.length, 'une liste (id) par section');
  assert.ok(html.includes('id="mes-personnages"'), 'l’ancre #mes-personnages, que vise le menu Espace joueur');
  assert.ok(!html.includes('id="lignes"'), 'plus de liste unique');
  // R322 : le « + » est le dernier élément de « Mes personnages » seulement, caché au HTML (le script le montre selon le niveau), nommé pour les lecteurs d'écran
  assert.equal(html.match(/id="nouvelle-fiche"/g)?.length, 1, 'un seul « + »');
  const plus = html.match(/<section class="personnages-section" id="mes-personnages"[\s\S]*?(<a class="personnages-nouvelle" id="nouvelle-fiche"[^>]*>)[\s\S]*?<\/a>\s*<\/section>/)?.[1];
  assert.ok(plus, 'le « + » en bas de la section « Mes personnages »');
  assert.match(plus, /\shidden(?=[\s>])/, 'caché tant que le niveau n’est pas connu');
  assert.match(plus, /aria-label="[^"]+"/, 'un libellé accessible');
  assert.match(plus, /title="[^"]+"/, 'une infobulle');
  assert.ok(!/\shref=/.test(plus), 'l’adresse est posée par le script (adresseDeLaNouvelleFiche), pas écrite en dur');
});

test('plus de /generateur/ : la page 404 renvoie l’ancienne adresse vers /fiche/ ; le générateur n’a pas d’entrée au menu (R319 (6)), mais sa page est du Jeu', options, () => {
  assert.ok(!existsSync(join(dist, 'generateur')), 'dossier dist/generateur/');
  // le script de la page 404 est inséré dans la page (petit) ou dans un fichier de _astro/
  const scripts = [lire('404.html'), ...readdirSync(join(dist, '_astro')).filter((f) => f.endsWith('.js')).map((f) => lire(`_astro/${f}`))];
  assert.ok(scripts.some((s) => /"generateur\/":`fiche\/`|"generateur\/":"fiche\/"/.test(s)), 'correspondance /generateur/ → /fiche/ dans le script de la page 404');
  // R319 (6) : pas d'entrée pour /fiche/ ; on y arrive par « Personnages prétirés » (/personnages/, dont chaque ligne mène à fiche/?id=…) et par l'onglet des Règles
  const hrefs = entreesDeLaListe(menuLateral(lire('index.html'))).map((e) => e.href);
  assert.ok(!hrefs.includes('/fiche/'), 'aucune entrée vers /fiche/');
  assert.ok(hrefs.includes('/pretires/') && hrefs.includes('/regles/fiche-de-personnage/'), 'Personnages prétirés et l’onglet Fiche de personnage');
  // la section « Mes personnages » de /personnages/ (R318, étape E8) est au menu du profil (R319), pas à une rubrique
  assert.match(lire('index.html'), /<a class="site-compte__entree" href="\/personnages\/#mes-personnages">/);
  assert.ok(!hrefs.includes('/personnages/#mes-personnages'));
  assert.deepEqual(rubriquesDeLEntete(lire('fiche/index.html')).filter((r) => r.montree || r.courante).map((r) => [r.cle, r.montree, r.courante]), [['personnages', true, true]], 'rubrique des Personnages sur la fiche');
});
