// La fiche /fiche/ en bandeau et cinq onglets (refonte visuelle du 2026-12-05, maquette validée par le propriétaire ; aucun calcul, aucune règle ni aucun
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

test('cinq onglets, « Notes » en dernier (R474) (components/Onglets.astro), chacun vers son panneau ; les sous-onglets d’« En jeu » (R173 : actions puis passifs)', () => {
  const groupe = (nom) => page.match(new RegExp(`<nav class="[^"]*" data-onglets="${nom}"[^>]*>([^]*?)</nav>`))?.[1] ?? '';
  const liens = (html) => [...html.matchAll(/<a class="onglet[^"]*" id="onglet-([a-z]+)" href="#([a-z-]+)">([^<]*)/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(liens(groupe('Parties de la fiche')), [['identite', 'zone-identite'], ['jeu', 'zone-jeu'], ['equipement', 'zone-equipement'], ['progression', 'zone-progression'], ['notes', 'zone-notes']]);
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
    jeu: ['etape-caracteristiques', 'budget-caracs', 'budget-competences', 'competences', 'etape-jeu-onglets', 'etape-armes', 'armes', 'etape-sorts', 'sort-prepare-bloc', 'sorts-tuiles', 'sorts-annonce', 'etape-actions', 'actions', 'fin-de-combat',
      'etape-passifs', 'dons-race', 'dons-classes', 'passifs-equipement', 'etape-ceinture', 'ceinture', 'etape-posture', 'postures', 'postures-hyper'],
    equipement: ['etape-armure', 'armures', 'etape-bouclier', 'bouclier', 'etape-resistances', 'resistances', 'etape-accessoires', 'accessoires', 'etape-bourse', 'etape-inventaire', 'inventaire', 'etape-preparer', 'sorts', 'budget-sorts', 'budget-nm', 'nm-mj'],
    identite: ['etape-portrait', 'portrait', 'alignement-resultat', 'etape-identite', 'metiers', 'dieux', 'etape-race', 'choix-race', 'choix-magie-innee', 'choix-classe-1', 'bi-classe'],
    progression: ['etape-progression', 'xp', 'gains-sante', 'etape-controles', 'controles', 'controles-compte', 'etape-choix', 'maitrises', 'dons', 'etape-entrainement', 'entrainement', 'etape-jeu'],
    notes: ['etape-notes'],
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

test('R474 : les notes ont leur onglet, les événements restent dans « Progression » ; le lien de la bannière des retraits mène aux notes', () => {
  const place = (champ) => [...page.matchAll(new RegExp(`data-champ="${champ}"`, 'g'))].map((m) => page.slice(0, m.index).match(/id="zone-([a-z]+)"(?![^]*id="zone-)/)[1]);
  assert.deepEqual(place('notes'), ['notes']);
  assert.deepEqual(place('evenements'), ['progression']);
  const cible = source('construireRetraits').match(/href: '#([a-z-]+)'/)[1];
  assert.ok(page.indexOf(`id="${cible}"`) > page.indexOf('id="zone-notes"'), `#${cible} est dans l’onglet « Notes »`);
});

test('R474 : le cadre des notes grandit avec le texte (le calque reçoit ce que montre la case)', () => {
  const contexte = {};
  vm.runInNewContext(`${source('poser')}\nglobalThis.f = poser;`, contexte);
  const cadre = { dataset: {} };
  const champ = { type: 'textarea', value: '', closest: (s) => (s === '.champ-extensible' ? cadre : null) };
  contexte.f(champ, 'une ligne\nune autre');
  assert.deepEqual([champ.value, cadre.dataset.texte], ['une ligne\nune autre', 'une ligne\nune autre']);
  champ.value = 'saisi';   // la frappe a déjà changé la case : le calque suit quand même
  contexte.f(champ, 'saisi');
  assert.equal(cadre.dataset.texte, 'saisi');
  contexte.f(champ, null);
  assert.equal(cadre.dataset.texte, '');
  assert.match(page, /<div class="champ-extensible"><textarea data-champ="notes"/);
  assert.match(css, /\.champ-extensible::after \{ content: attr\(data-texte\) ' '; visibility: hidden; \}/);
});

test('le script lit seulement des identifiants que la page pose (ou qu’il crée lui-même) : aucun bloc déplacé n’a perdu son id', () => {
  const lus = new Set([...script.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map((m) => m[1]));
  // posés par le script lui-même, pas par la page
  const crees = new Set([...script.matchAll(/\bid: '([a-z0-9-]+)'/g)].map((m) => m[1]));
  const manquants = [...lus].filter((id) => !ids.has(id) && !crees.has(id));
  assert.deepEqual(manquants, [], 'des identifiants lus par src/scripts/fiche.mjs et absents de pages/fiche/index.astro');
});

test('le bandeau : nom, surnom, lieu, métier, puis race, magies, classes et alignement (demande du propriétaire, 2026-12-05)', () => {
  const corps = source('construireBandeau');
  assert.ok(corps, 'construireBandeau');
  assert.match(corps, /\$\('bandeau-nom'\)/);
  assert.match(corps, /\$\('bandeau-pastilles'\)\.replaceChildren/);
  // la race seule, son ethnie dans l'infobulle
  assert.match(corps, /pastilleDuBandeau\(\[\{ contenu: race\.nom, teinte: race \}\], ethnie \? `Ethnie : \$\{ethnie\.nom\}`/);
  // les magies sur une pastille, chacune par le mot-clé de sa magie (regles.liens), sans spécialisation
  assert.match(corps, /typeDeDegatsAffiche\(regles, m\.id, m\.nom\)/);
  assert.match(corps, /motCleAffiche\(/);
  assert.doesNotMatch(corps, /specialisations_magie|specialisation-(innee|acquise)/, 'pas de spécialisation magique dans le bandeau');
  // les classes sur une pastille : le nom de la spécialité, l'initiale seule en majuscule, à la place de celui de la classe
  assert.match(corps, /specialite \? nomDeSpecialisation\(specialite\.nom\) : c\.classe\.nom/);
  // deux couleurs : la classe de la première, la classe de second rang de la seconde, jamais une couleur écrite ; dégradé dans la feuille
  const pastille = source('pastilleDuBandeau');
  assert.match(pastille, /second\.classe !== premier\.classe/, 'une seule couleur quand les deux sont de la même');
  assert.match(pastille, /i \? ' \/ ' : null/, 'les noms séparés par « / »');
  assert.match(pastille, /'choix__pastille--duo', secondRang\(second\)/);
  assert.match(css, /\.bandeau__pastilles \.choix__morceau \{ color: var\(--couleur-texte\); \}/, 'chaque nom lisible sur sa moitié');
  assert.match(css, /\.bandeau__pastilles \.choix__pastille--duo \{ background: linear-gradient\(90deg, var\(--couleur\), var\(--couleur-2/);
  assert.match(page, /set:html=\{cssDesSecondsRangs\('classe'\)\}/, 'les catégories de classes au second rang');
  assert.match(script, /^  construireBandeau\(\);$/m, 'refait à chaque rafraîchissement');
  // le portrait de l'onglet « Identité » et celui du bandeau montrent le même carré cadré
  assert.match(source('poserLeVisuel'), /\$\('portrait-image'\)\.src = src;\s*\$\('bandeau-portrait'\)\.src = src;/);
});

// Le sous-onglet d'« En jeu » ouvert en dernier (demande du propriétaire, 2026-12-05) : gardé au clic comme au clavier, rouvert au chargement sans ancre ;
// une ancre dans l'adresse l'emporte, une valeur gardée qui n'est plus un sous-onglet est ignorée.
function essaiDuSousOnglet({ hash = '', garde = null, actif = 'etape-sorts' } = {}) {
  const cle = script.match(/\nconst CLE_DU_SOUS_ONGLET = '([^']+)';/)?.[1];
  assert.ok(cle, 'CLE_DU_SOUS_ONGLET introuvable dans src/scripts/fiche.mjs');
  assert.ok(source('retenirLeSousOnglet'), 'retenirLeSousOnglet introuvable dans src/scripts/fiche.mjs');
  const stock = new Map(garde ? [[cle, garde]] : []);
  const ouverts = [];
  const ecouteurs = {};
  const onglets = ['etape-armes', 'etape-sorts', 'etape-actions', 'etape-passifs'].map((id) => ({ hash: `#${id}`, id }));
  const barre = {
    querySelector: (s) => (s === '.onglet.is-active' ? onglets.find((o) => o.id === actif) : null),
    querySelectorAll: () => onglets,
    addEventListener: (type, f) => { ecouteurs[type] = f; },
  };
  const contexte = {
    racine: { querySelector: (s) => (s === '.jeu-onglets__barre' ? barre : null) },
    $: (id) => ({ dispatchEvent: (e) => ouverts.push([id, e.type, e.bubbles]) }),
    location: { hash },
    document: { readyState: 'complete' },
    CustomEvent: class { constructor(type, o) { this.type = type; this.bubbles = o?.bubbles; } },
    localStorage: { getItem: (k) => stock.get(k) ?? null, setItem: (k, v) => stock.set(k, v) },
  };
  vm.runInNewContext(`const CLE_DU_SOUS_ONGLET = '${cle}';\n${source('retenirLeSousOnglet')}\nretenirLeSousOnglet();`, contexte);
  return { cle, stock, ouverts, ecouteurs, changer: (id) => { actif = id; } };
}

test('« En jeu » rouvre le dernier sous-onglet ouvert, sauf ancre dans l’adresse', () => {
  assert.deepEqual(essaiDuSousOnglet({ garde: 'etape-actions' }).ouverts, [['etape-actions', 'onglets:ouvrir', true]]);
  assert.deepEqual(essaiDuSousOnglet({ garde: 'etape-actions', hash: '#zone-equipement' }).ouverts, [], 'l’ancre l’emporte');
  assert.deepEqual(essaiDuSousOnglet({ garde: 'zone-identite' }).ouverts, [], 'une valeur qui n’est pas un sous-onglet est ignorée');
  assert.deepEqual(essaiDuSousOnglet().ouverts, [], 'rien de gardé : le sous-onglet par défaut');
});

test('« En jeu » garde le sous-onglet choisi, au clic comme au clavier', () => {
  const essai = essaiDuSousOnglet();
  essai.changer('etape-passifs');
  essai.ecouteurs.click();
  assert.equal(essai.stock.get(essai.cle), 'etape-passifs');
  essai.changer('etape-armes');
  essai.ecouteurs.keydown();
  assert.equal(essai.stock.get(essai.cle), 'etape-armes');
  assert.ok(lire('src/pages/confidentialite.astro').includes(`<code>${essai.cle}</code>`), 'la clé est déclarée sur la page Confidentialité');
});

test('le bandeau est collé sous la barre d’enregistrement, à l’écran seulement', () => {
  const regle = css.match(/@media screen and \([^{]*\{\s*#zone-bandeau \{([^}]*)\}/)?.[1];
  assert.ok(regle, 'règle collante de #zone-bandeau, réservée à l’écran');
  assert.match(regle, /position: sticky/);
  assert.match(regle, /top: calc\(var\(--fiche-hauteur-barre\b/);
  assert.match(css, /scroll-margin-top: calc\(var\(--fiche-hauteur-barre[^;]*var\(--fiche-hauteur-bandeau/, 'une ancre ne cache pas un bloc sous le bandeau');
  for (const v of ['--fiche-hauteur-barre', '--fiche-hauteur-bandeau']) {
    assert.ok((source('collerLeBandeau') ?? '').includes(`setProperty('${v}'`), `${v} est mesurée par le script`);
  }
  assert.match(source('demarrer') ?? script, /collerLeBandeau\(\);[\s\S]*retenirLeSousOnglet\(\);/);
});

// Le bandeau resserré (demande du propriétaire du 2026-12-05 : « Le bandeau est trop haut ») : le nom, le sous-titre et les pastilles sur une ligne ; AP, AM,
// initiative, vitesse et nage à droite de la corruption ; les dégâts reçus dessous, sur toute la largeur.
test('le bandeau resserré : pastilles sur la ligne du nom, tuiles à droite de la corruption, dégâts reçus dessous', () => {
  const debut = page.indexOf('id="zone-bandeau"');
  const bandeau = page.slice(debut, page.indexOf('</section>', debut));
  const tete = bandeau.slice(bandeau.indexOf('class="bandeau__tete"'), bandeau.indexOf('id="etape-attributs"'));
  for (const id of ['bandeau-nom', 'bandeau-sous', 'bandeau-pastilles']) assert.ok(tete.includes(`id="${id}"`), `#${id} sur la ligne du nom`);
  const ligne = bandeau.slice(bandeau.indexOf('class="attributs-ligne"'), bandeau.indexOf('class="attributs-ligne2"'));
  assert.ok(ligne.indexOf('class="attributs-tuiles"') > ligne.indexOf('id="attributs-corruption"'), 'les tuiles à droite de la corruption');
  assert.ok(bandeau.slice(bandeau.indexOf('class="attributs-ligne2"')).includes('id="defense"'), 'les dégâts reçus dessous');
  assert.match(css, /grid-template-areas: 'portrait tete' 'portrait attributs' 'degats degats'/);
  assert.match(css, /\.fiche-bandeau \.attributs-ligne \{ grid-template-columns: [^}]*\bauto; \}/, 'une 3ᵉ colonne pour les tuiles, sur grand écran');
});
