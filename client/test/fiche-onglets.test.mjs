// La fiche /fiche/ en bandeau et quatre onglets (refonte visuelle du 2026-12-05, maquette validée par le propriétaire ; aucun calcul, aucune règle ni aucun
// format enregistré ne change) : « En jeu », « Équipement », « Identité », « Progression ». Ce que la refonte ajoute : la pastille « N choix » de l'onglet
// « Progression » (le nombre de choix en attente, `choixEnAttente`, remplace le tiroir « Choix à faire » fixé en bas de l'écran), les onglets et leurs panneaux,
// les identifiants que le script lit, conservés. Source de la page et du script (aucun site construit, aucune base : le test tourne partout) ; le rendu construit
// est contrôlé par fiche-html.test.mjs.
//   node --test test/fiche-onglets.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const lire = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const page = lire('src/pages/fiche/index.astro');
const script = lire('src/scripts/fiche.mjs');
const css = lire('src/styles/fiche/fiche.css');
const source = (nom) => script.match(new RegExp(`\\nfunction ${nom}\\([^)]*\\) \\{\\n[\\s\\S]*?\\n\\}\\n`))?.[0];
const ids = new Set([...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

test('la pastille de l’onglet « Progression » : « N choix », cachée sans choix en attente', () => {
  assert.ok(source('pastilleDesChoix'), 'pastilleDesChoix introuvable dans src/scripts/fiche.mjs');
  const contexte = {};
  vm.runInNewContext(`${source('pastilleDesChoix')}\nglobalThis.f = pastilleDesChoix;`, contexte);
  const pastille = contexte.f;
  assert.deepEqual(JSON.parse(JSON.stringify(pastille(0))), { hidden: true, texte: '', titre: '' });
  for (const n of [1, 2, 7]) {
    const p = pastille(n);
    assert.equal(p.hidden, false);
    assert.equal(p.texte, `${n} choix`, 'le nombre de choix en attente');
    assert.ok(p.titre.includes(String(n)), 'l’infobulle le dit aussi');
  }
  // la pastille compte les choix du même calcul que la liste (choixEnAttente), et pas d'autre état
  const corps = source('construireChoixEnAttente');
  assert.match(corps, /const attente = calcul\?\.attente \?\? choixEnAttente\(regles, fiche\);/);
  assert.match(corps, /pastilleDesChoix\(attente\.length\)/);
  assert.match(corps, /compte\.hidden = pastille\.hidden;/);
});

test('le tiroir « Choix à faire » du bas de l’écran n’existe plus : ni boutons, ni observateur de la zone IV, ni classe de tiroir', () => {
  for (const id of ['choix-aller', 'choix-reduire']) assert.ok(!ids.has(id), id);
  assert.doesNotMatch(script, /IntersectionObserver|zoneParametresVisible|tiroirReduit|allerAuxChoix|focusApresRangement|est-tiroir|zone-parametres|onglet-choix/);
  assert.doesNotMatch(css, /est-tiroir|tiroir-sort/);
  // la liste des choix (avec leurs bulles) reste, en tête du cadre « Choix » de l'onglet « Progression »
  assert.ok(ids.has('choix-tete') && ids.has('choix-attente') && ids.has('choix-titre'));
  assert.ok(page.indexOf('id="choix-tete"') > page.indexOf('id="zone-progression"'), 'dans l’onglet « Progression »');
});

test('quatre onglets (components/Onglets.astro), chacun vers son panneau ; les sous-onglets d’« En jeu » (R173 : actions puis passifs)', () => {
  const groupe = (nom) => page.match(new RegExp(`<nav class="[^"]*" data-onglets="${nom}"[^>]*>([^]*?)</nav>`))?.[1] ?? '';
  const liens = (html) => [...html.matchAll(/<a class="onglet[^"]*" id="onglet-([a-z]+)" href="#([a-z-]+)">([^<]*)/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(liens(groupe('Parties de la fiche')), [['jeu', 'zone-jeu'], ['equipement', 'zone-equipement'], ['identite', 'zone-identite'], ['progression', 'zone-progression']]);
  assert.deepEqual(liens(groupe('Armes, sorts, actions et passifs')), [['armes', 'etape-armes'], ['sorts', 'etape-sorts'], ['actions', 'etape-actions'], ['passifs', 'etape-passifs']]);
  for (const html of [groupe('Parties de la fiche'), groupe('Armes, sorts, actions et passifs')]) {
    assert.equal([...html.matchAll(/class="onglet is-active"/g)].length, 1, 'un seul onglet ouvert au départ');
    for (const [, cible] of liens(html)) assert.ok(ids.has(cible), `${cible} : le panneau existe`);
  }
  assert.ok(page.includes('<Onglets />'), 'le composant partagé, posé une fois, avant les onglets');
  assert.equal([...page.matchAll(/<Onglets \/>/g)].length, 1);
  assert.ok(page.indexOf('<Onglets />') < page.indexOf('data-onglets="Parties de la fiche"'));
  // le panneau fermé reste dans la page (les éléments se calculent comme avant) : masqué sous `html.js` seulement, visible sans JavaScript et à l'impression
  assert.match(css, /html\.js \.fiche-panneau:not\(\.is-active\), html\.js \.jeu-panneau:not\(\.is-active\) \{ display: none; \}/);
  assert.match(css, /@media print \{[^]*html\.js \.fiche-panneau:not\(\.is-active\), html\.js \.jeu-panneau:not\(\.is-active\) \{ display: block; \}/);
  // la pastille des choix est sur l'onglet « Progression », cachée au départ
  assert.match(page, /id="onglet-progression" href="#zone-progression">Progression <span class="onglet__compte onglet__compte--attente" id="choix-compte" hidden><\/span><\/a>/);
});

test('chaque bloc est dans son onglet, avec ses identifiants (le script les lit, les tests aussi)', () => {
  const panneau = (id) => {
    const debut = page.indexOf(`id="zone-${id}"`);
    assert.ok(debut > 0, id);
    const suite = page.slice(debut + 1).search(/<section class:list=\{\['fiche-zone|\n    \{\/\* « Importer »|<dialog/);
    return page.slice(debut, debut + 1 + (suite < 0 ? page.length : suite));
  };
  const attendus = {
    jeu: ['etape-caracteristiques', 'caracs', 'competences', 'etape-jeu-onglets', 'etape-armes', 'armes', 'etape-sorts', 'sorts', 'etape-actions', 'actions', 'fin-de-combat',
      'etape-passifs', 'dons-race', 'dons-classes', 'passifs-equipement', 'etape-ceinture', 'ceinture', 'etape-posture', 'postures', 'postures-hyper'],
    equipement: ['etape-armure', 'armures', 'etape-bouclier', 'bouclier', 'etape-resistances', 'resistances', 'etape-accessoires', 'accessoires', 'etape-bourse', 'etape-inventaire', 'inventaire'],
    identite: ['etape-portrait', 'portrait', 'alignement-resultat', 'etape-identite', 'metiers', 'dieux', 'etape-race', 'choix-race', 'choix-magie-innee', 'choix-classe-1', 'bi-classe'],
    progression: ['etape-progression', 'xp', 'gains-sante', 'etape-controles', 'controles', 'controles-compte', 'etape-choix', 'maitrises', 'dons', 'etape-entrainement', 'entrainement', 'etape-jeu'],
  };
  for (const [onglet, liste] of Object.entries(attendus)) {
    const html = panneau(onglet);
    for (const id of liste) assert.ok(html.includes(`id="${id}"`), `${id} dans l’onglet « ${onglet} »`);
  }
  // le bandeau, toujours visible : attributs, 2ᵉ ligne (AP, AM, initiative, vitesse, nage) et dégâts reçus (R98, R171), niveau, portrait
  const bandeau = page.slice(page.indexOf('id="zone-bandeau"'), page.indexOf('<Onglets />'));
  for (const id of ['attributs-barres', 'attributs-corruption', 'defense-tuiles', 'attributs-pastilles', 'defense', 'identite-niveau', 'bandeau-portrait', 'bandeau-nom', 'bandeau-pastilles']) {
    assert.ok(bandeau.includes(`id="${id}"`), `${id} dans le bandeau`);
  }
  // un identifiant, un seul : la page ne dédouble aucun id lu par le script
  const tous = [...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tous.filter((id, i) => tous.indexOf(id) !== i), [], 'aucun identifiant en double');
});

test('le script lit seulement des identifiants que la page pose (ou qu’il crée lui-même) : aucun bloc déplacé n’a perdu son id', () => {
  const lus = new Set([...script.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map((m) => m[1]));
  // posés par le script lui-même, pas par la page
  const crees = new Set([...script.matchAll(/\bid: '([a-z0-9-]+)'/g)].map((m) => m[1]));
  const manquants = [...lus].filter((id) => !ids.has(id) && !crees.has(id));
  assert.deepEqual(manquants, [], 'des identifiants lus par src/scripts/fiche.mjs et absents de pages/fiche/index.astro');
});

test('le bandeau : le script le remplit sans rien calculer (copies des pastilles des menus, nom, surnom, lieu, métier)', () => {
  const corps = source('construireBandeau');
  assert.ok(corps, 'construireBandeau');
  assert.match(corps, /\$\('bandeau-nom'\)/);
  assert.match(corps, /\$\('bandeau-pastilles'\)\.replaceChildren/);
  assert.match(script, /^  construireBandeau\(\);$/m, 'refait à chaque rafraîchissement');
  // le portrait de l'onglet « Identité » et celui du bandeau montrent le même carré cadré
  assert.match(source('poserLeVisuel'), /\$\('portrait-image'\)\.src = src;\s*\$\('bandeau-portrait'\)\.src = src;/);
});
