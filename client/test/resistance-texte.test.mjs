// Résistances écrites dans les dons (lib/resistance-texte.mjs), lues pour le tableau « Résistance / Faiblesse » de la fiche : entrées synthétiques qui
// imitent l'onglet des races et les dons de classe, puis toute la base ; et, sur les textes de l'import, l'accord avec les résistances des ethnies de la
// fiche auto V15.2.2 (ethnie_resistance, onglet « Bonus Race »).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { lecteurDeResistances } from '../src/lib/resistance-texte.mjs';
import { baseDImport } from './aide-base-d-import.mjs';

const db = ouvrirBase({ sansExemples: false });
const historique = historiqueSite(db);
const etat = (slug) => `guide/liste-des-alterations-d-etat#etat:${slug}`;
/** Le lecteur de la fiche sur les noms d'une base (magies, altérations, écritures rapprochées par les importeurs). */
const lecteurDe = (base) => lecteurDeResistances([
  ...base.prepare('SELECT id, nom FROM magie').all().map((m) => ({ type: 'magie', id: m.id, nom: m.nom })),
  ...base.prepare('SELECT id, nom FROM etat').all().map((e) => ({ type: 'etat', id: e.id, nom: e.nom })),
  ...base.prepare(`SELECT DISTINCT cible_type AS type, COALESCE(cible_magie_id, cible_etat_id) AS id, cible_brut AS nom FROM magie_resistance
                 WHERE cible_type IN ('magie', 'etat')   -- comme lib/fiche-regles.mjs : pas de cible physique (R174)
                 UNION SELECT DISTINCT 'etat', cible_etat_id, cible_brut FROM ethnie_resistance WHERE cible_etat_id IS NOT NULL`).all(),
], base.prepare('SELECT nom FROM race').all().map((r) => r.nom));
// les exemples et les règles écrites dans les textes (le site de dev les réécrit librement, noms compris) : lus avec les noms de l'import, sur les
// textes de l'import (test/aide-base-d-import.mjs) ; l'état courant, par des invariants (chaque texte est lu, ou porte une raison)
const lire = lecteurDe(baseDImport());
const lireCourant = lecteurDe(db);
const rien = { effets: [], choix: false };

test('crans écrits : la magie innée et son altération, l’altération seule, des cibles nommées, une colonne « +1 cran de résistance »', () => {
  const inneeEtAlteration = { effets: [{ type: 'magie_innee', id: null, crans: 1 }, { type: 'etat_magie_innee', id: null, crans: 1 }], choix: false };
  assert.deepEqual(lire("- Distinction, Observation et Magie = 5% en acquis\n- 1 cran de résistance en plus à la magie innée et son altération d'état."), inneeEtAlteration);
  assert.deepEqual(lire("Augmente d'un cran la résistance à la magie innée et à son altération d'état."), inneeEtAlteration);
  // « Punis-moi ... » (Flagelleur, décision R163) : chaque altération de la liste de résistances de la magie innée, plus seulement la sienne
  assert.deepEqual(lire("Augmente d'un cran la résistance aux altérations d'état lié à la magie innée."), { effets: [{ type: 'etats_resistes_magie_innee', id: null, crans: 1 }], choix: false });
  assert.deepEqual(lire('- +1 santé, +1 chakra\n- 1 cran de résistance au gel et à la brûlure.'),
    { effets: [{ type: 'etat', id: etat('gel'), crans: 1 }, { type: 'etat', id: etat('brulure'), crans: 1 }], choix: false });
  assert.deepEqual(lire('- Résistance à la magie du Sang\n- Vulnérabilité à la magie de la Nécromancie'),
    { effets: [{ type: 'magie', id: 'magies/magie-du-sang', crans: 1 }, { type: 'magie', id: 'magies/magie-de-la-necromancie', crans: -1 }], choix: false });
  assert.deepEqual(lire('Brûlure', { colonne: '+1 cran de résistance' }), { effets: [{ type: 'etat', id: etat('brulure'), crans: 1 }], choix: false });
  assert.deepEqual(lire('Pétrification', { colonne: '+1 cran de résistance' }), { effets: [{ type: 'etat', id: etat('petrifie'), crans: 1 }], choix: false },
    'l’écriture rapprochée par l’importeur');
  assert.deepEqual(lire('Feu', { colonne: 'Magie innée' }), rien, 'une autre colonne se lit comme un texte');
});

test('immunités écrites : seules les cibles connues (« la maladie » n’est ni une magie ni une altération)', () => {
  assert.deepEqual(lire('Immunisé contre le poison et la maladie. Son acquis max en Social est augmenté de +20.'),
    { effets: [{ type: 'etat', id: etat('poison'), immunite: true }], choix: false });
  assert.deepEqual(lire('Totalement immunisé à l\'altération d\'état "Couardise"'), { effets: [{ type: 'etat', id: etat('couardise'), immunite: true }], choix: false });
  assert.deepEqual(lire('Immunisé aux poisons et à toutes les fioles "offensive"'), { effets: [{ type: 'etat', id: etat('poison'), immunite: true }], choix: false });
  assert.deepEqual(lire('Totalement immunisé à l’aveuglement.'), { effets: [{ type: 'etat', id: etat('aveuglement'), immunite: true }], choix: false });
});

/** Ce que donne une phrase qui met le porteur à l'abri des altérations nommées. */
const immunise = (...slugs) => ({ effets: slugs.map((s) => ({ type: 'etat', id: etat(s), immunite: true })), choix: false });

test('décision R505 (Q59 : « Oui, dans un lot à part (Recommandé) ») : « Immunité à X » se lit comme « Immunisé à X », d’un don comme d’une armure élémentaire ; l’altération liée à la magie innée', () => {
  for (const [texte, attendu] of [
    ['Immunité au saignement.', immunise('saignement')], // Minotaure et Orios « Sang contrôlé »
    ['Immunité à la paralysie.', immunise('paralysie')], // Rokh « Isolant »
    ['- Immunité totale aux poisons et au saignement', immunise('poison', 'saignement')],
    ['Permet d’obtenir une immunité à l’altération d’état « Couardise »', immunise('couardise')],
    ['Donne une immunité au gel, à la brûlure et à la surdité. +2 AP', immunise('gel', 'brulure', 'surdite')],
    ['Est immunisé à la surcharge magique', immunise('surcharge-magique')],
    ['Immunité au gel. Doit être choisi lors de l’obtention du don.', immunise('gel')],
    ['Vous êtes immunisé au poison.', immunise('poison')],
    ['Immunité permanente au gel.', immunise('gel')],
    ['Immunisé en permanence à la peur.', immunise('peur')],
    // une cible que la fiche ne connaît pas, à côté d'une autre : seule la connue compte
    ['Immunité aux poisons et maladies.', immunise('poison')],
    ["Immunisé au poison ainsi qu'à la maladie.", immunise('poison')],
    ['Immunité à la magie du Sang', { effets: [{ type: 'magie', id: 'magies/magie-du-sang', immunite: true }], choix: false }],
    // Vêtement Glace « Tissu du froid » (R166), sans option : chaque proposition se lit seule, dans une armure comme dans un don
    ['+1 cran de résistance au Feu et immunité à la brûlure', { effets: [{ type: 'magie', id: 'magies/magie-du-feu', crans: 1 }, { type: 'etat', id: etat('brulure'), immunite: true }], choix: false }],
    // Tueur « Anticorps ... » : l'altération de la magie innée du personnage, comme « 1 cran de résistance à la magie innée et son altération d'état »
    ["Permet d'obtenir une immunité à l'altération d'état lié à la magie innée.", { effets: [{ type: 'etat_magie_innee', id: null, immunite: true }], choix: false }],
  ]) assert.deepEqual(lire(texte), attendu, texte);
  // une cible inconnue n'est rien (Minotaure « Sabot dur », Olwman « Acuité ») ; au pluriel, aucune décision ne dit lesquelles
  for (const texte of [
    'Immunité aux pièges au sol.', 'Peut voir à 360°. Ce qui immunise aux attaques discrètes et sournoises.', 'Immunité à la maladie.',
    'Immunité aux altérations d’état liées à la magie innée.',
  ]) assert.deepEqual(lire(texte), rien, texte);
});

test('décision R505 : une immunité écrite avec d’autres gains dans la même phrase, chacun lu seul ; rien de ce qui suit une circonstance', () => {
  const ligne = (type, id, effet) => ({ type, id, ...effet });
  const [GEL, BRULURE, PEUR, FEU] = [etat('gel'), etat('brulure'), etat('peur'), 'magies/magie-du-feu'];
  for (const [texte, ...effets] of [
    ['+2 AP et immunité à la peur.', ligne('etat', PEUR, { immunite: true })],
    ['+5% Calme, immunité à la peur.', ligne('etat', PEUR, { immunite: true })],
    ['Donne +2 AP, l’immunité à la peur.', ligne('etat', PEUR, { immunite: true })],
    ['Vision nocturne et immunité à la peur.', ligne('etat', PEUR, { immunite: true })],
    ['1 cran de résistance au gel et une immunité à la brûlure.', ligne('etat', GEL, { crans: 1 }), ligne('etat', BRULURE, { immunite: true })],
    ['1 cran de résistance en plus au Feu et immunité à la brûlure.', ligne('magie', FEU, { crans: 1 }), ligne('etat', BRULURE, { immunite: true })],
    ['Immunité au gel et +2 crans de résistance au Feu.', ligne('etat', GEL, { immunite: true }), ligne('magie', FEU, { crans: 2 })],
    ["Immunité au gel et à la brûlure, augmente d'un cran la résistance au Feu.", ligne('etat', GEL, { immunite: true }), ligne('etat', BRULURE, { immunite: true }), ligne('magie', FEU, { crans: 1 })],
    ["1 cran de résistance au gel et ne peut pas subir l'état « Peur ».", ligne('etat', GEL, { crans: 1 }), ligne('etat', PEUR, { immunite: true })],
    ["Immunité au gel ; ne subit plus l'état « Peur ».", ligne('etat', GEL, { immunite: true }), ligne('etat', PEUR, { immunite: true })],
  ]) assert.deepEqual(lire(texte), { effets, choix: false }, texte);
  for (const texte of [
    'Transformé, immunisé au poison.', 'Transformé : +2 AP, immunité à la peur.', 'En armure lourde, 1 cran de résistance au gel et immunité à la brûlure.', 'Dans le noir, +2 AP et immunité à la peur.', 'Se change en brume et immunité au gel.',
    'Se pétrifie et devient immunisé aux poisons.', '+2 AP et immunité à 50% au poison.', 'Immunité au gel, partielle.', 'Ne donne pas de résistance au gel et immunité à la peur.',
    'Ne donne ni cran de résistance au gel ni immunité à la brûlure.',
  ]) assert.deepEqual(lire(texte), rien, texte);
});

test('décisions R505, R128 : une immunité d’un moment, d’une situation, d’un autre que le porteur, partielle ou laissée au choix n’est jamais permanente', () => {
  for (const texte of [
    'Immunité au saignement pendant 2 tours.', 'Immunité au saignement jusqu’au prochain tour.', 'Immunisé au poison durant la Rage.', 'Immunité à la peur en combat.',
    'Immunité à la brûlure en cas de pluie.', 'En cas de coma, immunité au poison.', 'Si la santé tombe à 0, immunisé au saignement.', 'Immunité au gel, sauf la nuit.',
    'Immunité à la confusion lorsque le personnage médite.', 'Immunité à la surdité tant que le bouclier tient.', 'Une fois transformé, immunisé au poison.',
    'Immunité à la peur en posture Focus.', '(Rage)\nImmunité à la peur.', '(Posture Symbiose)\nTotalement immunisé au poison.', '(Posture Focus) Immunité au poison.',
    '(Posture Défense) Encaisse sans broncher. Immunité à la peur.', 'Immunité au gel.\nDoit être dans l’eau.', 'Immunité au gel. Doit être dans l’eau.',
    'Donne une immunité au poison à un allié.', 'Donne une immunité au poison aux alliés.', 'La cible obtient une immunité au feu.', 'Immunité au poison contre un ennemi empoisonné.',
    'Les golems sont immunisés au poison.', 'Le sort influé donne une immunité au poison.', 'Le sort influé rend immunisé au poison.', 'Permet d’infliger une altération d’état à une cible immunisée.',
    'Ignore l’immunité au feu.', 'Brise l’immunité à la magie du Feu.', 'Ne brise pas l’immunité de la posture symbiose et du mode hyper',
    'Immunité au Poison 1.', 'Immunité au saignement des armes maudites.', 'Immunité à 50% au poison.', 'Immunité au saignement ou au poison.', 'Immunité au gel, à la brûlure ou au poison.',
  ]) assert.deepEqual(lire(texte), rien, texte);
  assert.deepEqual(lire('Permet d’obtenir une immunité à une altération d’état au choix.'), { effets: [], choix: true }, 'laissée au choix : signalée, comme un cran');
});

test('décision R505 : « Ne peut pas subir l’état X » (Pugiliste « Infatigable ») est une immunité à cet état ; une phrase négative ne donne ni cran ni immunité', () => {
  // le texte entier : la première phrase telle qu'écrite, rien de la seconde (lue avant comme un cran de résistance à la Fatigue)
  assert.deepEqual(lire("Ne peut pas subir l'état « Fatigue ». N'immunise pas de la fatigue due à des combats trop longs.").effets.map(({ type, id }) => ({ type, id })), [{ type: 'etat', id: etat('fatigue') }]);
  assert.deepEqual(lire("Ne peut pas subir l'état « Fatigue »"), immunise('fatigue'));
  assert.deepEqual(lire('- Ne peut plus subir les états Fatigue, Peur et Poison.'), immunise('fatigue', 'peur', 'poison'));
  assert.deepEqual(lire('Ne peut pas subir l’altération d’état "Couardise"'), immunise('couardise'));
  for (const texte of [
    "Ne peut pas subir l'état « Fatigue » pendant 3 tours.", "(Rage)\nNe peut pas subir l'état « Peur ».", "Ne peut pas subir l'état « Fatigue » en combat.",
    // Mage Bleu « Maître du silence » : ni un état, ni une cible connue ; une magie n'est pas un état
    "Ne peut pas subir les sorts ou effets qui empêchent d'utiliser la magie.", "Ne peut pas subir l'état Feu.", 'Cette créature ne subit aucun dégât de recul avec toute attaque de charge',
    "N'immunise pas de la fatigue due à des combats trop longs.", "N'immunise pas au poison.", "N'est plus immunisé au poison.", "Ne peut pas être immunisé au saignement.",
    "Ne donne pas d'immunité à la brûlure.", 'Ne donne aucune immunité au saignement.', "Pas d'immunité au saignement.",
    'Ne donne pas 1 cran de résistance au gel.', 'Ne donne aucun cran de résistance à la magie du Feu.', 'Aucun cran de résistance au gel.', "N'augmente jamais d'un cran la résistance à la magie innée.",
  ]) assert.deepEqual(lire(texte), rien, texte);
  // une négation qui parle d'autre chose ne retire rien à la phrase
  assert.deepEqual(lire('1 cran de résistance au gel, ne craint plus le froid.'), { effets: [{ type: 'etat', id: etat('gel'), crans: 1 }], choix: false });
});

test('décision R505 : « Il », « Elle » et le nom d’une race nomment le porteur ; un autre nom, non', () => {
  for (const texte of ['Il est immunisé au saignement.', 'Elle est immunisée au saignement.', 'Le Minotaure est immunisé au saignement.', 'L’Orios est immunisé au saignement.', 'Il ne peut pas subir l’état « Saignement ».']) {
    assert.deepEqual(lire(texte), immunise('saignement'), texte);
  }
  for (const texte of ['Le familier est immunisé au saignement.', 'Sa monture est immunisée au saignement.', 'La cible du Minotaure est immunisée au saignement.', 'Son allié, il est immunisé au saignement.']) {
    assert.deepEqual(lire(texte), rien, texte);
  }
});

test('décision R505 (R128) : une immunité qu’accompagne une durée ou une limite d’usage n’est pas permanente ; la phrase négative qui la précise est gardée en réserve', () => {
  for (const texte of [
    'Immunité au saignement.\nDure 2 tours.', 'Immunité au saignement. Dure 2 tours.', 'Immunité à la fatigue. Peut être utilisé une fois par jour.',
    'Immunité au gel. Une fois par combat.', 'Immunité au gel. Pendant 3 tours.', '1 cran de résistance au gel. Utilisable 2 fois par jour.',
    'Immunité au gel. Cet effet dure 2 tours.', 'Immunité au gel. Dure jusqu’à la fin du combat.', 'Immunité au gel. Ne fonctionne qu’une fois par jour.',
    'Immunité au gel. Durée : 2 tours.', 'Immunité au gel. Utilisable en combat 1 fois.',
  ]) assert.deepEqual(lire(texte), rien, texte);
  const reserve = 'N’immunise pas de la fatigue due à des combats trop longs.';
  assert.deepEqual(lire(`Ne peut pas subir l’état « Fatigue ». ${reserve}`).effets, [{ type: 'etat', id: etat('fatigue'), immunite: true, reserve }]);
  assert.deepEqual(lire(`Immunité au gel. ${reserve}`), immunise('gel'), 'une réserve sur une autre altération ne s’y rattache pas');
});

test('décision R505 (R128) : « Il » et « Elle » ne nomment pas le porteur quand une phrase précédente nomme un autre que lui', () => {
  for (const texte of [
    'Invoque un familier. Il est immunisé au saignement.', 'Le personnage invoque un golem de pierre. Il est immunisé au saignement.',
    'La cible est gelée. Elle est immunisée au saignement.', 'Sa monture le suit partout.\nElle ne peut pas subir l’état « Saignement ».',
    'Vous avez un allié. Il est robuste. Il est immunisé au saignement.',
  ]) assert.deepEqual(lire(texte), rien, texte);
  assert.deepEqual(lire('+2 AP. Il est immunisé au saignement.'), immunise('saignement'));
  assert.deepEqual(lire('Invoque un familier. Immunité au saignement.'), immunise('saignement'), 'sans sujet, l’immunité reste celle du porteur');
});

test('décision R505 (R128) : une phrase qui commence comme une durée ou une limite d’usage mais dit autre chose n’efface pas ce que le don écrit', () => {
  const feu = { effets: [{ type: 'magie', id: 'magies/magie-du-feu', crans: 1 }], choix: false };
  assert.deepEqual(lire('+1 cran de résistance au Feu. Une fois par jour, vous pouvez cracher des flammes.'), feu);
  assert.deepEqual(lire('+1 cran de résistance au Feu. Utilisable une fois par jour, le souffle brûle tout.'), feu);
  assert.deepEqual(lire('Immunité au saignement. Une fois par combat, le personnage peut charger.'), immunise('saignement'));
  assert.deepEqual(lire('Immunité au saignement.\nDure 2 tours de moins pour les autres.'), immunise('saignement'));
  assert.deepEqual(lire('Immunité au saignement. Peut être utilisé pour frapper deux fois.'), immunise('saignement'));
});

test('décision R505 : « Réduit de 1 cran une vulnérabilité magique possédée en raison de la magie innée » (Ocultomancien « Adaptation ») : une magie au choix parmi les vulnérabilités de la magie innée', () => {
  const parmiLesVulnerabilites = (crans) => ({ effets: [], choix: false, magies_au_choix: [{ crans, sauf: [], alteration: false, aleatoire: false, vulnerabilites_magie_innee: true }] });
  assert.deepEqual(lire('Réduit de 1 cran une vulnérabilité magique possédée en raison de la magie innée.'), parmiLesVulnerabilites(1), 'réduire une vulnérabilité, c’est un cran de plus');
  assert.deepEqual(lire("Réduit d'un cran une vulnérabilité magique due à la magie innée"), parmiLesVulnerabilites(1));
  assert.deepEqual(lire('Réduit de 2 crans une vulnérabilité magique possédée en raison de la magie innée.'), parmiLesVulnerabilites(2));
  // une vulnérabilité qui ne vient pas de la magie innée : laissée au choix, signalée ; un moment, un autre : rien
  assert.deepEqual(lire('Réduit de 1 cran une vulnérabilité magique.'), { effets: [], choix: true });
  assert.deepEqual(lire('Réduit de 1 cran une vulnérabilité magique possédée en raison de la magie innée pendant 2 tours.'), rien);
  assert.deepEqual(lire('Réduit de 1 cran une vulnérabilité magique de la cible possédée en raison de la magie innée.'), rien);
});

test('décision R137 (révisée par R346 (3)) : une magie au choix (Ocultomancien « Résilience ») ou tirée (phrase « aléatoire », texte fixture), avec son altération d’état : un choix de la fiche, sans exception quand le texte n’en écrit pas, sauf celles qu’il nomme sinon', () => {
  const sauf = ['magies/magie-de-larcane', 'magies/magie-de-la-corruption'];
  assert.deepEqual(lire("- 1 cran de résistance sur une magie aléatoire (sauf arcane et corruption) et son altération d'état."),
    { effets: [], choix: false, magies_au_choix: [{ crans: 1, sauf, alteration: true, aleatoire: true }] });
  // R346 (3) : « Résilience » sans exception écrite ; le lecteur lit toujours une exception quand un texte en écrit une
  assert.deepEqual(lire('Augmente de 1 cran la résistance à une magie au choix.'),
    { effets: [], choix: false, magies_au_choix: [{ crans: 1, sauf: [], alteration: false, aleatoire: false }] }, 'R346 (3) : aucune magie exclue');
  assert.deepEqual(lire('Augmente de 1 cran la résistance à une magie au choix, à l’exception de l’arcane et de la corruption.'),
    { effets: [], choix: false, magies_au_choix: [{ crans: 1, sauf, alteration: false, aleatoire: false }] }, 'une exception écrite reste lue');
  // sans exception écrite, rien n'est exclu ; sur un autre (« un adversaire ») : rien
  assert.deepEqual(lire('Augmente de 2 crans la résistance à une magie au choix.'), { effets: [], choix: false, magies_au_choix: [{ crans: 2, sauf: [], alteration: false, aleatoire: false }] });
  assert.deepEqual(lire('Inflige 1 cran de faiblesse à une magie au choix sur un adversaire au corps à corps pendant 3 tours'), rien);
});

test('décision R339 : l’Anansi d’Arcane lit « 1 cran de résistance en plus à la magie innée et son altération d’état » (texte fixture du classeur), comme l’Anansi de Nécromancie et d’Ombre : plus de choix', () => {
  const phrase = "- 1 cran de résistance en plus à la magie innée et son altération d'état.";
  assert.deepEqual(lire(phrase), { effets: [{ type: 'magie_innee', id: null, crans: 1 }, { type: 'etat_magie_innee', id: null, crans: 1 }], choix: false });
  assert.equal(lire(phrase).magies_au_choix, undefined, 'aucune magie tirée');
});

test('décision R163 : « Punis-moi ... » (les altérations auxquelles la magie innée résiste), « ... plus fort ! » (les faiblesses aux altérations de la magie innée annulées) et la remarque du D14 du Potentiel Illimité', () => {
  const D14 = 'Dans le cas du potentiel illimité, lancer un D14 pour déterminer une résistance magique aléatoire';
  // les deux textes et leur remarque, tels que l'import les a écrits (le site de dev modifie les dons)
  const dImport = new Map(historique.lignesDImport('capacite').map((c) => [c.id, c]));
  assert.deepEqual(['capacites/flagelleur-puni-moi', 'capacites/flagelleur-plus-fort'].map((id) => [dImport.get(id).effet, dImport.get(id).remarque]), [
    ["Augmente d'un cran la résistance aux altérations d'état lié à la magie innée.", D14],
    ["Annule les faiblesses aux altérations d'état liées à la magie innée.", D14],
  ]);
  const PI = 'magies/potentiel-illimite';
  assert.deepEqual(lire("Augmente d'un cran la résistance aux altérations d'état lié à la magie innée.", { remarque: D14 }),
    { effets: [{ type: 'etats_resistes_magie_innee', id: null, crans: 1 }], choix: false, si_magie_innee: PI, de: 'D14' });
  assert.deepEqual(lire("Annule les faiblesses aux altérations d'état liées à la magie innée.", { remarque: D14 }),
    { effets: [{ type: 'faiblesses_etats_magie_innee', id: null, annule: true }], choix: false, si_magie_innee: PI, de: 'D14' });
  assert.deepEqual(lire("Annule les faiblesses aux altérations d'état liées à la magie innée."), { effets: [{ type: 'faiblesses_etats_magie_innee', id: null, annule: true }], choix: false });
  // la remarque seule ne donne aucun effet ; une remarque qui ne nomme pas une magie connue, rien
  assert.deepEqual(lire('Prend 50% de dégâts en moins des altérations d\'états.', { remarque: D14 }), { effets: [], choix: false, si_magie_innee: PI, de: 'D14' });
  assert.deepEqual(lire('', { remarque: 'Dans le cas du truc, lancer un D14 pour déterminer une résistance magique aléatoire' }), rien);
  // « Punition ! » (Sadique) vise la cible : toujours rien ; le Clerc et les ethnies hybrides (au singulier) : inchangés plus haut
  assert.deepEqual(lire("Diminue d'un cran la résistance aux altérations d'état lié à la magie innée au cible. (S'il est neutre ou plus bas, ça aggrave l'altération d'état)"), rien);
  assert.deepEqual(lire("Annule les faiblesses aux altérations d'état liées à la magie innée de la cible."), rien);
});

test('pas compté : au choix ou aléatoire (signalé), passager, visant un autre, partiel ; ni ce qui ne parle pas de résistance', () => {
  for (const choix of [
    'Donne 1 cran de résistance à une altération d’état au choix.',
  ]) assert.deepEqual(lire(choix), { effets: [], choix: true }, choix);
  // « Au choix parmi les autres » (Drakos orange) : un choix parmi les autres lignes de la colonne, +1 cran (décision R124 : lib/fiche-regles.mjs en tire les options)
  assert.deepEqual(lire('Au choix parmi les autres', { colonne: '+1 cran de résistance' }), { effets: [], choix: true, autres: 1 });
  assert.deepEqual(lire('Au choix', { colonne: '+1 cran de résistance' }), { effets: [], choix: true }, 'un autre choix : signalé');
  for (const autre of [
    "Permet de se téléporter dans un feu magique, permet d'être immunisé à la brûlure le temps de la téléportation (1 tour)",
    'Insensible à la douleur, Immunisé aux Peurs pendant 2 tours. Tombe dans le coma une fois terminé.',
    "Le piège va baisser d'un cran la résistance à la magie innée* du lanceur pendant 2 tours.",
    "Diminue d'un cran la résistance aux altérations d'état lié à la magie innée au cible.",
    'Inflige 1 cran de faiblesse à une magie au choix sur un adversaire au corps à corps pendant 3 tours',
    'Les sorts d’attaque de la magie innée ignorent 1 cran de résistance de la cible, si elle en possède.',
    'Immunise un allié de toutes les altérations d’état pendant 3 tours.',
    'Augmente les AM de base de 5 et immunise à 95% au contrôle mental.',
    "permet de sacrifier 25% de réussite pour pouvoir ignorer d'un cran la résistance à l'estoc d'une armure.",
    "La prochaine attaque va faire perdre un cran de solidité à l'arme de cible",
    'Si une attaque de CAC est encaissée, un tentacule inflige Poison 1 pendant 1 tour.',
    null,
  ]) assert.deepEqual(lire(autre), rien, String(autre));
});

/** Textes des dons d'une base, avec la colonne d'une cellule de tableau. */
function textesDesDons(base = db) {
  return [
    ...base.prepare('SELECT id, texte FROM race_don').all().map((d) => ({ id: d.id, texte: d.texte })),
    ...base.prepare(`SELECT c.race_id || ' L' || c.ligne || ' C' || c.colonne AS id, c.valeur AS texte, k.libelle AS colonne FROM race_don_tableau_cellule c
                   JOIN race_don_tableau_colonne k ON k.race_id = c.race_id AND k.rang = c.colonne`).all(),
    ...base.prepare('SELECT id, effet AS texte, remarque FROM capacite').all(),
  ];
}

/** Les phrases d'un texte de don : une ligne, ou ce qui précède « . ». */
const phrasesDe = (texte) => String(texte ?? '').split(/\n|\.\s+/).map((p) => p.trim()).filter(Boolean);
const plier = (t) => String(t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/’/g, "'");
/** Ce qu'un moment, une situation ou un autre que le porteur écrit dans une phrase (texte plié) : elle n'est jamais comptée (R128). */
const SITUATION = /pendant|durant|le temps|\blors|\bquand\b|\bsi\b|en cas|\btours?\b|combat|cible|allie|adversaire|ennemi|lanceur|piege|\bsauf\b|\d+\s*%/;
const NEGATION = /\bn(?:e |')|\b(?:pas|jamais|aucune?)\b/;

test('toute la base : un don qui parle de cran de résistance donne quelque chose, laisse un choix, ou ne vaut qu’un temps ou pour un autre ; une immunité écrite seule est lue, jamais celle d’une situation', () => {
  const noms = db.prepare('SELECT id, nom FROM magie UNION SELECT id, nom FROM etat').all().map((r) => ({ id: r.id, seule: new RegExp(`^-?\\s*(?:totalement )?immun(?:ite|isee?) (?:a|aux?|contre) (?:la |le |les |l')?${plier(r.nom).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\.?$`) }));
  for (const d of textesDesDons()) {
    const lecture = lireCourant(d.texte, d.colonne === undefined ? { remarque: d.remarque } : { colonne: d.colonne });
    for (const e of lecture.effets) {
      assert.ok(['magie', 'etat', 'magie_innee', 'etat_magie_innee', 'etats_resistes_magie_innee', 'faiblesses_etats_magie_innee'].includes(e.type), d.id);
      // « ... plus fort ! » (décision R163) : une annulation, sans crans
      assert.ok(e.immunite === true || (e.annule === true && e.type === 'faiblesses_etats_magie_innee') || (Number.isInteger(e.crans) && e.crans !== 0), `${d.id} : ${JSON.stringify(e)}`);
      assert.equal(e.id === null, e.type.endsWith('innee'), d.id);
    }
    if (lecture.si_magie_innee) {
      assert.ok(lecture.effets.some((e) => e.id === null), `${d.id} : la remarque du D14 sur un don qui vise la magie innée`);
    }
    const t = plier(d.texte);
    const parle = /\bcrans? de (?:resistance|vulnerabilite)|^- (?:resistance|vulnerabilite) a la magie/m.test(t) || /cran de resistance/.test(plier(d.colonne));
    // non lu : passager, pour un autre, partiel, dans un mode (« (Rage) » en tête du don) ou nié
    if (parle && !lecture.effets.length && !lecture.choix && !lecture.magies_au_choix) assert.ok(SITUATION.test(t) || NEGATION.test(t) || /^\(|doit etre/m.test(t), `${d.id} : « ${d.texte} » n’est pas lu`);
    // décision R505 : une immunité qui ne dit que sa cible est lue ; celle qu'écrit une situation, un autre que le porteur ou une négation ne l'est jamais
    // (« ne peut pas subir l'état X » : la seule phrase négative qui en donne une)
    if (d.colonne !== undefined) continue;
    for (const p of phrasesDe(d.texte)) {
      const seules = noms.filter((n) => n.seule.test(plier(p))).map((n) => n.id);
      if (seules.length && !/^\(|doit etre/m.test(t)) assert.ok(lecture.effets.some((e) => e.immunite && seules.includes(e.id)), `${d.id} : « ${p} » n’est pas lue`);
      if (!lireCourant(p).effets.some((e) => e.immunite)) continue;
      assert.ok(!SITUATION.test(plier(p)) && !(NEGATION.test(plier(p)) && !/ne peut (?:pas|plus|jamais) subir l/.test(plier(p))), `${d.id} : « ${p} » n’est pas une immunité de tout le temps`);
    }
  }
  // à l'import : des dons lus, des choix, et une magie au choix ou tirée (décision R137) — « Résilience », aucun autre sauf le don de l'Anansi d'Arcane
  // tant que le lot de la décision R339 ne l'a pas remplacé par « en plus à la magie innée » (le test passe avant et après)
  const lectures = textesDesDons(baseDImport()).map((d) => ({ id: d.id, ...lire(d.texte, d.colonne === undefined ? { remarque: d.remarque } : { colonne: d.colonne }) }));
  assert.ok(lectures.some((l) => l.effets.length) && lectures.some((l) => l.choix));
  assert.deepEqual(lectures.filter((l) => l.magies_au_choix && l.id !== 'races/anansi#don:arcane-en-innee').map((l) => [l.id, Boolean(l.magies_au_choix[0].vulnerabilites_magie_innee)]).sort(),
    [['capacites/archimage-choix', false], // « deux magies » (décision R512)
    ['capacites/ocultomancien-adaptation', true], ['capacites/ocultomancien-resilience', false]], '« Adaptation », décision R505 : parmi les vulnérabilités de la magie innée');
  // les immunités, à l'import (décision R505) : celles des dons de classe et du Mort-Vivant, une seule cible chacune
  assert.deepEqual(lectures.filter((l) => l.effets.some((e) => e.immunite)).map((l) => `${l.id} : ${l.effets.map((e) => e.id?.split(':').at(-1) ?? e.type).join(', ')}`).sort(), [
    'capacites/anansi-anti-corps : poison', 'capacites/guerrier-brave : couardise', 'capacites/jackalope-oreille-dacier : surdite', 'capacites/kitsune-vue-claire : aveuglement',
    'capacites/minotaure-sang-controle : saignement', 'capacites/orios-sang-controle : saignement', 'capacites/pugiliste-infatigable : fatigue', 'capacites/rokh-isolant : paralysie',
    'capacites/tueur-anti-corps : etat_magie_innee', 'races/mort-vivant#don:trompe-mort : poison',
  ]);
  // la remarque du D14 (décision R163), à l'import : les dons dont la remarque la porte, « Punis-moi ... » et « ... plus fort ! »
  assert.deepEqual(lectures.filter((l) => l.si_magie_innee).map((l) => l.id).sort(),
    baseDImport().prepare("SELECT id FROM capacite WHERE remarque LIKE '%lancer un D14 pour déterminer une résistance magique aléatoire%' ORDER BY id").all().map((r) => r.id));
  assert.deepEqual(lectures.filter((l) => l.si_magie_innee).map((l) => l.id).sort(), ['capacites/flagelleur-plus-fort', 'capacites/flagelleur-puni-moi']);
});

test('import : chaque ethnie a, d’après son onglet, les crans que la fiche auto lui donne (ethnie_resistance), plus l’altération de sa magie quand l’onglet l’écrit', () => {
  // tout se lit à l'import : le lot de contenu R340 ajoute des ethnies et leurs lignes ethnie_resistance, absentes des dons de l'import
  const ethnies = historique.lignesDImport('ethnie');
  const deLaFiche = new Map();
  for (const r of baseDImport().prepare("SELECT ethnie_id, CASE WHEN cible_magie_id IS NOT NULL THEN 'magie' ELSE 'etat' END AS cible_type, COALESCE(cible_magie_id, cible_etat_id) AS cible, valeur FROM ethnie_resistance").all()) {
    if (!deLaFiche.has(r.ethnie_id)) deLaFiche.set(r.ethnie_id, []);
    deLaFiche.get(r.ethnie_id).push(`${r.cible_type}:${r.cible}:${r.valeur}`);
  }
  const etatDeMagie = new Map(db.prepare('SELECT magie_id, etat_id FROM etat_magie').all().map((r) => [r.magie_id, r.etat_id]));
  const dons = historique.lignesDImport('race_don');
  const lignes = historique.lignesDImport('race_don_tableau_ligne');
  // 0166 : les cases de résistance (colonne « derive ») ne sont plus des lignes, la vue les lit sur l'ethnie : on les lit par elle, dans l'état d'import
  const cellules = baseDImport().prepare('SELECT race_id, ligne, colonne, valeur FROM v_race_don_tableau_cellule').all().map((c) => ({ ...c }));
  const colonnes = historique.lignesDImport('race_don_tableau_colonne');
  let avecChoix = 0;
  for (const e of ethnies) {
    const lectures = [
      ...dons.filter((d) => d.ethnie_id === e.id).map((d) => lire(d.texte)),
      ...lignes.filter((l) => l.ethnie_id === e.id).flatMap((l) => cellules.filter((c) => c.race_id === l.race_id && c.ligne === l.rang)
        .map((c) => lire(c.valeur, { colonne: colonnes.find((k) => k.race_id === c.race_id && k.rang === c.colonne)?.libelle }))),
    ];
    const lues = lectures.flatMap((l) => l.effets).map((x) => {
      const type = x.type === 'magie_innee' ? 'magie' : x.type === 'etat_magie_innee' ? 'etat' : x.type;
      const cible = x.type === 'magie_innee' ? e.magie_id : x.type === 'etat_magie_innee' ? etatDeMagie.get(e.magie_id) : x.id;
      return { type, cible, valeur: x.crans, alteration: x.type === 'etat_magie_innee' };
    });
    // l'Anansi d'Arcane n'a plus de choix depuis R339 : son état d'import, avant ou après le lot, n'entre pas dans le compte
    if (e.id !== 'races/anansi#ethnie:anansi-darcane' && lectures.some((l) => l.choix || l.magies_au_choix)) avecChoix += 1;
    // la fiche auto V15.2.2 ne donne rien à l'Anansi d'Arcane ; le classeur « Les races » (R339) lui donne +1 à la magie innée : aucun accord à vérifier
    if (e.id === 'races/anansi#ethnie:anansi-darcane') continue;
    const attendu = (deLaFiche.get(e.id) ?? []).sort();
    assert.deepEqual(lues.filter((x) => !x.alteration).map((x) => `${x.type}:${x.cible}:${x.valeur}`).sort(), attendu, e.id);
    // « … et son altération d'état » : la fiche donne le cran à la magie seule (l'altération suit sa magie dans le tableau de la fiche)
    for (const x of lues.filter((y) => y.alteration)) assert.ok(attendu.includes(`magie:${e.magie_id}:${x.valeur}`), `${e.id} : l’altération de sa magie`);
  }
  assert.equal(avecChoix, 1, 'Drakos Orange (« Au choix parmi les autres », décision R124)');
});

test('R512 : « N magies auxquelles vous allez être résistant » laisse N magies différentes au choix, et rien pour une autre phrase', () => {
  const lire = lecteurDeResistances([]);
  const une = { crans: 1, sauf: [], alteration: false, aleatoire: false, differentes: true };
  assert.deepEqual(lire('Choisissez 2 magies auxquelles vous allez être résistant.').magies_au_choix, [une, une]);
  for (const autre of ['Choisissez 2 magies auxquelles vous allez être vulnérable.', 'Choisissez 2 magies.', 'Choisissez 2 sorts auxquels vous allez être résistant.']) {
    assert.equal(lire(autre).magies_au_choix, undefined, autre);
  }
});
