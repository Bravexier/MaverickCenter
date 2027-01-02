// Les jets de dés du robot Discord (src/lib/jet-de-des.mjs ; décision R526) : formules, compétences, préparation de la fiche, verdict d'un D100, lignes du résultat.
// Les compétences d'essai sont fabriquées ici ; les règles du moteur sont celles du contenu fourni, et toute valeur attendue en vient (jamais un chiffre du site).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { echecCritiqueDuDon } from '../src/lib/critique-texte.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { competencesDe } from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { effetsDuModeHyper } from '../src/lib/mode-hyper-texte.mjs';
import {
  BORNES, ECHEC_CRITIQUE_DEPUIS, avecLaPosture, echapper, estUneFormule, jugerLeD100, lancerD100, lancerFormule, lignesDeLaFormule, lignesDuJet, lireFormule,
  preparerLaFiche, preparerLeJet, proposerCompetences, refusDuJet, trouverCompetence,
} from '../src/lib/jet-de-des.mjs';

/** Un hasard d'essai : rend les valeurs données, dans l'ordre. */
const desDonnes = (...valeurs) => () => valeurs.shift();

test('R526 : une formule se lit (espaces, majuscules, d20 = 1d20, signe moins) et se réécrit depuis ce qui a été lu', () => {
  assert.equal(lireFormule('2d20+6').texte, '2D20+6');
  assert.equal(lireFormule(' d20 ').texte, '1D20');
  assert.equal(lireFormule('2 D 6 + 1d8 − 2').texte, '2D6+1D8-2');
  for (const mauvaise of ['', '2d', 'd', '2d6+', '+2d6', '2d6*3', '1 2d6', '0d6', '2d6 plus 1', 'abc1d6', '@everyone d6']) assert.ok(lireFormule(mauvaise).erreur, mauvaise);
});

test('R526 : les bornes d’une formule (nombre de dés, faces, nombres, longueur)', () => {
  const ok = [`${BORNES.des}d6`, `1d${BORNES.faces_min}`, `1d${BORNES.faces_max}`, `1d6+${BORNES.nombre}`];
  const trop = [`${BORNES.des + 1}d6`, `${BORNES.des}d6+1d6`, `1d${BORNES.faces_min - 1}`, `1d${BORNES.faces_max + 1}`, `1d6+${BORNES.nombre + 1}`, `1d6${'+1'.repeat(BORNES.longueur)}`];
  for (const f of ok) assert.ok(lireFormule(f).termes, f);
  for (const f of trop) assert.ok(lireFormule(f).erreur, f);
});

test('R526 : chaque dé, le total ; une ou deux lignes de dés, jamais de résultat en texte pour une formule', () => {
  const une = lireFormule('2D20+6');
  assert.deepEqual(lignesDeLaFormule(une, lancerFormule(une, desDonnes(14, 3))), ['2D20+6', 'Dés : 14, 3', 'Total : 23']);
  const seul = lireFormule('d20');
  assert.deepEqual(lignesDeLaFormule(seul, lancerFormule(seul, desDonnes(12))), ['1D20', 'Dé : 12', 'Total : 12']);
  const groupes = lireFormule('2d6+1d8-1d4');
  assert.deepEqual(lignesDeLaFormule(groupes, lancerFormule(groupes, desDonnes(4, 2, 7, 3))), ['2D6+1D8-1D4', 'Dés : 2D6 : 4, 2 · 1D8 : 7 · −1D4 : 3', 'Total : 10']);
  assert.ok(estUneFormule('3 D 6'));
  assert.ok(!estUneFormule('Dressage'));
});

const COMPETENCES = [{ id: 'a', nom: 'Arme Légère' }, { id: 'b', nom: 'Arme Lourde' }, { id: 'c', nom: 'Observation' }, { id: 'd', nom: 'Arc' }];

test('R526 : la compétence par son nom exact sans accent ni majuscule, sinon par un début sans ambiguïté', () => {
  assert.equal(trouverCompetence(COMPETENCES, 'ARME legere').competence.id, 'a');
  assert.equal(trouverCompetence(COMPETENCES, 'obs').competence.id, 'c');
  assert.equal(trouverCompetence(COMPETENCES, 'arc').competence.id, 'd');
  assert.deepEqual(trouverCompetence(COMPETENCES, 'arme').ambigu.map((k) => k.id), ['a', 'b']);
  for (const saisie of ['', 'zzz']) assert.equal(trouverCompetence(COMPETENCES, saisie).inconnue, true);
  assert.deepEqual(proposerCompetences(COMPETENCES, 'lo').map((k) => k.id), ['b']);
  assert.equal(proposerCompetences(Array.from({ length: 40 }, (_, i) => ({ id: i, nom: `c${i}` })), '').length, 25);
});

test('R526, R182 (1) : le verdict aux bords (1, N, N+1, score, score+1, 93 à 96, 100)', () => {
  const jet = { score: 60, plage: 5 };
  assert.equal(jugerLeD100(1, jet), 'Réussite critique');
  assert.equal(jugerLeD100(5, jet), 'Réussite critique');
  assert.equal(jugerLeD100(6, jet), 'Réussite');
  assert.equal(jugerLeD100(60, jet), 'Réussite');
  assert.equal(jugerLeD100(61, jet), 'Échec');
  assert.equal(jugerLeD100(95, jet), 'Échec');
  assert.equal(jugerLeD100(96, jet), 'Échec critique');
  assert.equal(jugerLeD100(100, jet), 'Échec critique');
  // « même pour un score au-delà de 95 % » (R182 (1)) ; un score nul n'empêche pas le critique, le dé seul compte
  assert.equal(jugerLeD100(96, { score: 130, plage: 15 }), 'Échec critique');
  assert.equal(jugerLeD100(3, { score: 0, plage: 5 }), 'Réussite critique');
  assert.equal(jugerLeD100(6, { score: 0, plage: 5 }), 'Échec');
  // avec « Science du critique »
  assert.equal(jugerLeD100(93, { score: 130, plage: 5, echecDepuis: 94 }), 'Réussite');
  assert.equal(jugerLeD100(94, { score: 130, plage: 5, echecDepuis: 94 }), 'Échec critique');
  assert.equal(ECHEC_CRITIQUE_DEPUIS, 96);
});

test('R526 : l’échec critique en plus ne se lit que dans le texte qui le dit', () => {
  assert.equal(echecCritiqueDuDon('Cette créature a +2 à la réussite critique et à l\'échec critique.'), 2);
  assert.equal(echecCritiqueDuDon('Cette créature a +2 à la réussite critique.'), 0);
  assert.equal(echecCritiqueDuDon('(Posture Offensif)\nAugmente la réussite critique de +5%.'), 0);
});

test('R526 : avantage et désavantage gardent le plus bas et le plus haut de deux D100', () => {
  assert.deepEqual(lancerD100(desDonnes(87, 12), 'avantage'), { des: [87, 12], garde: 12 });
  assert.deepEqual(lancerD100(desDonnes(87, 12), 'desavantage'), { des: [87, 12], garde: 87 });
  assert.deepEqual(lancerD100(desDonnes(40)), { des: [40], garde: 40 });
});

test('R526 : les lignes d’un jet de compétence, avec bonus, avantage, mention et nom échappé', () => {
  const jet = { nom: 'Magie', base: 110, bonus: -20, score: 90, plage: 15, echecDepuis: 96, posture: 'Mode Hyper 100 %', mentions: [] };
  assert.deepEqual(lignesDuJet('Aria', jet, { des: [12], garde: 12 }), ['Aria · Magie 90 % (110 % − 20) · critique de 1 à 15 · Mode Hyper 100 %', 'Dé : 12', 'Total : 12', 'Réussite critique']);
  const sans = { ...jet, bonus: 0, score: 110, posture: 'sans posture', mentions: [{ nom: 'Sci du Crit', valeur: 5 }] };
  const lignes = lignesDuJet('**@everyone**\nx', sans, { des: [12, 87], garde: 12 }, 'avantage');
  assert.equal(lignes.length, 4);
  assert.equal(lignes[1], 'Dés : 12, 87 (avantage)');
  assert.ok(lignes[0].includes('\\*\\*@everyone\\*\\* x'));
  assert.ok(lignes[0].endsWith('Sci du Crit +5 % avec une arme de contact (non compté)'));
  assert.equal(echapper('[a](http://x)'), '\\[a\\](http://x)');
  // Un nom sans borne en base ne fait pas dépasser les 2 000 caractères d'un message Discord.
  assert.ok(lignesDuJet('*'.repeat(3000), jet, { des: [12], garde: 12 }).join('\n').length < 2000);
});

test('R526 : un nom ne retourne pas la ligne (contrôles et marques de sens d’écriture retirés, attache des émojis gardée) ; vide, il se dit « Sans nom »', () => {
  const jet = { nom: 'Magie', base: 50, bonus: 0, score: 50, plage: 5, posture: 'sans posture', mentions: [] };
  assert.equal(echapper('A\u202Eri\u2066a\u200B\u0007'), 'Aria');
  assert.equal(echapper('👩\u200D🚀 Aria'), '👩\u200D🚀 Aria');
  for (const nom of ['', '  ', '\u200B\u202E', null]) assert.ok(lignesDuJet(nom, jet, { des: [12], garde: 12 })[0].startsWith('Sans nom · Magie '), JSON.stringify(nom));
});

const db = ouvrirBase();
const regles = chargerReglesDeFiche(db);
const constante = (id) => regles.constantes[id];
const COMPETENCE = regles.competences[0];
const neuve = () => preparerLaFiche(regles, { ...ficheVide('Essai') });

test('R526 : la fiche se prépare comme sur la page (caractéristiques au minimum) sans toucher à la fiche reçue', () => {
  const brute = { ...ficheVide('Essai'), caracteristiques: [] };
  const prete = preparerLaFiche(regles, brute);
  assert.deepEqual(brute.caracteristiques, []);
  assert.equal(prete.caracteristiques.length, regles.caracteristiques.length);
  const score = competencesDe(regles, prete).find((c) => c.id === COMPETENCE.id).scoreDuMoment;
  assert.equal(score, constante('competence.base_par_point_caracteristique') * constante('caracteristique.base_min'));
  assert.equal(preparerLaFiche(regles, { ...brute, symbiose_magie_id: 'magies/essai' }).symbiose_magie_id, null);
});

test('R526, R180, R203 : le critique de la commande reste sous le plafond et au-dessus du plancher ; les paliers se lisent sur le score du jet', () => {
  const de = (o) => preparerLeJet(regles, neuve(), COMPETENCE.id, o);
  assert.equal(de({ critique: BORNES.critique }).plage, constante('critique.plafond'));
  assert.equal(de({ critique: -BORNES.critique }).plage, constante('critique.plancher'));
  assert.equal(de({}).plage, constante('critique.base'));
  const monte = de({ bonus: constante('critique.palier_2_score_min') });
  assert.equal(monte.score, monte.base + constante('critique.palier_2_score_min'));
  assert.equal(monte.plage, Math.min(constante('critique.plafond'), constante('critique.base') + constante('critique.palier_2_bonus')));
});

test('R526 : deux croix, pas de jet ; « Science du critique » abaisse l’échec critique', () => {
  const fiche = neuve();
  fiche.caracteristiques = fiche.caracteristiques.map((c) => ({ ...c, croix: 2 }));
  assert.equal(preparerLeJet(regles, fiche, COMPETENCE.id).inutilisable, true);
  // un don de race d'essai qui porte le texte de « Science du critique »
  const race = regles.races[0];
  const don = { id: 'essai/science', forme: 'unique', nom: 'Science', texte: 'Cette créature a +2 à la réussite critique et à l’échec critique.', critique: { valeur: 2 } };
  const avec = { ...regles, races: [{ ...race, dons: [don] }, ...regles.races.slice(1)] };
  const fiche2 = preparerLaFiche(avec, { ...ficheVide('Essai'), race_id: race.id });
  const jet = preparerLeJet(avec, fiche2, COMPETENCE.id);
  assert.equal(jet.echecDepuis, ECHEC_CRITIQUE_DEPUIS - 2);
  assert.equal(preparerLeJet(avec, fiche2, COMPETENCE.id, { echec: 5 }).echecDepuis, ECHEC_CRITIQUE_DEPUIS - 7, 'le don et la commande se cumulent');
  const large = preparerLeJet(avec, fiche2, COMPETENCE.id, { echec: BORNES.echec_max, critique: BORNES.critique });
  assert.ok(large.echecDepuis > large.plage, 'au plus large de la saisie, l’échec critique ne rejoint pas la réussite critique');
});

test('R526 : l’échec critique écrit dans la commande s’élargit ou se réduit ; aux bornes, 100 reste un échec critique ; la ligne de contexte ne le dit que s’il change', () => {
  const de = (echec) => preparerLeJet(regles, neuve(), COMPETENCE.id, { echec });
  const contexte = (jet) => lignesDuJet('Aria', jet, { des: [50], garde: 50 })[0];
  assert.equal(de(0).echecDepuis, ECHEC_CRITIQUE_DEPUIS);
  assert.ok(!contexte(de(0)).includes('échec critique'));
  assert.equal(de(5).echecDepuis, ECHEC_CRITIQUE_DEPUIS - 5);
  assert.ok(contexte(de(5)).includes(` · échec critique de ${ECHEC_CRITIQUE_DEPUIS - 5} à 100 · `), contexte(de(5)));
  assert.equal(jugerLeD100(ECHEC_CRITIQUE_DEPUIS - 5, { ...de(5), score: 130 }), 'Échec critique');
  assert.equal(jugerLeD100(ECHEC_CRITIQUE_DEPUIS, { ...de(-2), score: 130 }), 'Réussite');
  const reduit = de(BORNES.echec_min);
  assert.equal(reduit.echecDepuis, 100);
  assert.equal(jugerLeD100(100, { ...reduit, score: 130 }), 'Échec critique');
  assert.ok(contexte(reduit).includes(' · échec critique à 100 · '), contexte(reduit));
});

test('R528 : « se fait à 95% » sans malus — le jet est au minimum, nomme l’effet, écarte le malus du MJ et compte son bonus avant le minimum', () => {
  const race = regles.races[0];
  const [carac, autre] = regles.caracteristiques;
  const de = (k) => regles.competences.find((c) => c.caracteristique_id === k.id).id;
  const effet = `Chaque test de ${carac.nom} se fait à 95% et impossible d'imposer de malus dessus.`;
  const avec = { ...regles, mode_hyper: { ...regles.mode_hyper, races: { [race.id]: { nom: 'Don *ultime*', effet, chiffres: effetsDuModeHyper(effet) } } } };
  const fiche = preparerLaFiche(avec, { ...ficheVide('Essai'), race_id: race.id, xp: 10 ** 9, mode_hyper: 1 });
  const jet = (o, f = fiche, k = carac) => preparerLeJet(avec, f, de(k), o);
  const contexte = (j) => lignesDuJet('Aria', j, { des: [50], garde: 50 })[0];
  assert.equal(jet().score, 95);
  assert.ok(contexte(jet()).includes('Aria · ') && contexte(jet()).includes(' 95 % · '), contexte(jet()));
  assert.ok(contexte(jet()).endsWith(' · effet « Don \\*ultime\\* » : 95 % au moins'), contexte(jet()));
  assert.equal(jet({ bonus: -10 }).score, 95);
  assert.ok(contexte(jet({ bonus: -10 })).endsWith(' : 95 % au moins, sans compter le malus du MJ (−10)'), contexte(jet({ bonus: -10 })));
  assert.ok(contexte(jet({ bonus: -10 })).includes(' 95 % · '));
  assert.equal(jet({ bonus: 10 }).score, 95, 'le bonus ne s’ajoute pas par-dessus le minimum');
  assert.ok(jet({}, { ...fiche, mode_hyper: 0 }).score < 95);
  assert.equal(jet({}, fiche, autre).modeHyper, null);
  assert.equal(jet({}, { ...fiche, mode_hyper: 0 }).modeHyper, null);
  // un score déjà au-dessus : il reste, le malus est écarté, le bonus du MJ s’ajoute
  const haute = { ...fiche, competences: [{ competence_id: de(carac), naturel: 100 }] };
  const ordinaire = jet({}, { ...haute, mode_hyper: 0 }).score;
  assert.ok(ordinaire > 95);
  assert.equal(jet({ bonus: -10 }, haute).score, ordinaire);
  assert.equal(jet({ bonus: 10 }, haute).score, ordinaire + 10);
  assert.ok(contexte(jet({ bonus: 10 }, haute)).includes(`${ordinaire + 10} % (${ordinaire} % + 10)`), contexte(jet({ bonus: 10 }, haute)));
  // une croix : écartée, et nommée comme le malus du MJ
  const avecCroix = (n) => ({ ...fiche, caracteristiques: fiche.caracteristiques.map((c) => ({ ...c, croix: c.caracteristique_id === carac.id ? n : 0 })) });
  assert.equal(jet({}, avecCroix(1)).score, 95);
  assert.ok(contexte(jet({}, avecCroix(1))).endsWith(' : 95 % au moins, sans compter la croix'), contexte(jet({}, avecCroix(1))));
  assert.ok(contexte(jet({ bonus: -10 }, avecCroix(1))).endsWith(', sans compter la croix et le malus du MJ (−10)'), contexte(jet({ bonus: -10 }, avecCroix(1))));
  // deux croix : toujours pas de jet
  const brisee = avecCroix(2);
  assert.equal(jet({}, brisee).inutilisable, true);
  assert.ok(refusDuJet(jet({}, brisee)).endsWith('ne sont utilisables.'), refusDuJet(jet({}, brisee)));
});

test('R528 : « Ne peut pas subir de croix » — à deux croix le jet part au Mode Hyper, la fiche reçue n’est pas écrite', () => {
  const race = regles.races[0];
  const carac = regles.caracteristiques[0];
  const competence = regles.competences.find((c) => c.caracteristique_id === carac.id).id;
  const effet = 'Ne peut pas subir de croix, les soigne si il en possède.';
  const avec = { ...regles, mode_hyper: { ...regles.mode_hyper, races: { [race.id]: { nom: 'Unité', effet, chiffres: effetsDuModeHyper(effet) } } } };
  const fiche = preparerLaFiche(avec, { ...ficheVide('Essai'), race_id: race.id, xp: 10 ** 9 });
  fiche.caracteristiques = fiche.caracteristiques.map((c) => ({ ...c, croix: c.caracteristique_id === carac.id ? 2 : 0 }));
  const avant = structuredClone(fiche);
  assert.equal(preparerLeJet(avec, fiche, competence).inutilisable, true);
  const cent = avecLaPosture(avec, fiche, 'cent').fiche;
  const jet = preparerLeJet(avec, cent, competence);
  assert.equal(jet.inutilisable, undefined);
  assert.ok(lignesDuJet('Aria', jet, { des: [50], garde: 50 })[0].endsWith(' · effet « Unité » : croix non comptées'));
  assert.equal(lignesDuJet('Aria', jet, { des: [50], garde: 50 }).length, 4);
  assert.deepEqual(fiche, avant);
});

test('R526 : la posture écrite remplace celle de la fiche et coupe le Mode Hyper 100 % ; le 100 % doit être débloqué', () => {
  const fiche = { ...neuve(), posture_id: null, mode_hyper: 1, mode_hyper_100: 1 };
  const posture = regles.postures[0];
  assert.deepEqual(avecLaPosture(regles, fiche, undefined).fiche, fiche);
  const posee = avecLaPosture(regles, fiche, posture.id).fiche;
  assert.equal(posee.posture_id, posture.id);
  assert.equal(posee.mode_hyper_100, 0);
  assert.equal(preparerLeJet(regles, posee, COMPETENCE.id).posture, `posture ${posture.nom}`);
  assert.equal(preparerLeJet(regles, avecLaPosture(regles, fiche, 'aucune').fiche, COMPETENCE.id).posture, 'sans posture');
  assert.ok(avecLaPosture(regles, fiche, 'cent').erreur, 'niveau 1 : pas débloqué');
  assert.ok(avecLaPosture(regles, fiche, 'inconnue').erreur);
  const haute = { ...fiche, xp: 10 ** 9 };
  const cent = avecLaPosture(regles, haute, 'cent').fiche;
  assert.deepEqual([cent.mode_hyper, cent.mode_hyper_100], [1, 1]);
  assert.equal(preparerLeJet(regles, cent, COMPETENCE.id).posture, 'Mode Hyper 100 %');
});
