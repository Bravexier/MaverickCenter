// Les bonus des dons qui dépendent du moment (santé, chakra, posture : décision R509), les dégâts et la portée des sorts, et les montants retirés ou
// ajoutés à la toute fin des dégâts reçus (R508). Les bonus sont posés par le test sur une copie de l'état d'import, les fiches et les sorts fabriqués ici.
//   node --test test/fiche-bonus-du-moment.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { cellulesDeLaFiche } from '../src/lib/fiche-tableur-export.mjs';
import { reglesAvecDesBonus } from './aide-bonus-des-dons.mjs';

const don = (id, cible, valeur, reste = {}) => ({ capacite_id: `capacites/${id}`, cible, valeur, ...reste });
const deRace = (id, cible, valeur, reste = {}) => ({ race_don_id: id, cible, valeur, ...reste });
const NEUTRE = 'guide/postures#posture:neutre';
const DEFENSIF = 'guide/postures#posture:defensif';
const parTranche = (mesure, pas, niveaux) => ({ pas, niveaux, mesure });

const sans = reglesAvecDesBonus('sans-moment', []);
const xpDuNiveau = (n) => sans.niveaux.find((l) => l.niveau === n).xp_min;
const fiche = (classe, niveau, reste = {}) => ({
  ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', magie_innee_id: 'magies/magie-du-feu', xp: xpDuNiveau(niveau), mode_classe: 'bi',
  classes: [{ rang: 1, classe_id: `classes/${classe}`, specialite_id: null }], capacites: [], ...reste,
});
const moine = (reste) => fiche('moine', 5, reste);
const epee = () => sans.armes.find((a) => a.famille_id === 'epees').id;
const armes = () => ({ armes: [{ rang: 1, arme_id: epee() }] });
const sort = (types, reste = {}) => ({ id: 'essai#sort', nom: 'Essai', magie_id: 'magies/magie-du-feu', niveau: 1, types, attaque: types.includes('attaque'), ...reste });
const ecrit = (dsb, portee = '5') => ({ dsb, portee, cout: '4', effets: '' });
const lancer = (regles, f, s, v) => M.sortDuMoment(regles, f, s, v);
const somme = (lignes) => lignes.reduce((t, l) => t + l.valeur, 0);

const FLAGELLEUR = [
  don('moine-fidelite', 'degats_armes', 0, parTranche('sante_perdue', 2, 10)),
  don('moine-fidelite', 'degats_sorts', 0, parTranche('sante_perdue', 2, 10)),
  don('moine-reste-en-vie', 'degats_armes', 0, parTranche('sante_perdue', 1, 10)),
  don('moine-reste-en-vie', 'degats_sorts', 0, parTranche('sante_perdue', 1, 10)),
];

test('R509 : la santé perdue se compte par tranches entières, sur le maximum donné, sans erreur de virgule', () => {
  const regles = reglesAvecDesBonus('flagelleur', FLAGELLEUR);
  const armesDe = (actuelle, max) => somme(M.bonusDuMomentDesDons(regles, moine({ sante_actuelle: actuelle }), { sante: max, chakra: 10 }).filter((b) => b.cible === 'degats_armes'));
  assert.deepEqual([100, 60, 59, 5, 0].map((s) => armesDe(s, 100)), [0, 12, 12, 27, 30]);
  // sur 37 : 0 / — / — / 86 % / 100 % de santé perdue ; 60 et 59 dépassent le maximum, rien n'est perdu
  assert.deepEqual([37, 60, 59, 5, 0, -12].map((s) => armesDe(s, 37)), [0, 0, 0, 24, 30, 30]);
  assert.equal(armesDe(null, 100), 0, 'santé non enregistrée : pleine');
  assert.equal(armesDe(0, 0), 0, 'maximum à 0 : rien');
  const lus = M.bonusDuMomentDesDons(regles, moine({ sante_actuelle: 60 }), { sante: 100, chakra: 10 });
  assert.deepEqual(lus.map((b) => [b.cible, b.valeur, b.raison]), [
    ['degats_armes', 4, '40 % de santé perdue'], ['degats_sorts', 4, '40 % de santé perdue'],
    ['degats_armes', 8, '40 % de santé perdue'], ['degats_sorts', 8, '40 % de santé perdue'],
  ]);
});

test('R509 : « sous 50 % » et « au-dessus de 50 % » sont stricts, sur le maximum de la fiche, corruption non retirée', () => {
  const regles = reglesAvecDesBonus('moitie', [don('moine-fidelite', 'vitesse_sol', 1, { condition: 'sante_sous_moitie' }), don('moine-fidelite', 'portee_sorts', 3, { condition: 'chakra_sur_moitie' })]);
  const cibles = (f, max) => M.bonusDuMomentDesDons(regles, f, max).map((b) => b.cible);
  assert.deepEqual([50, 49].map((s) => cibles(moine({ sante_actuelle: s, chakra_actuel: 0 }), { sante: 100, chakra: 20 })), [[], ['vitesse_sol']]);
  assert.deepEqual([10, 11].map((c) => cibles(moine({ chakra_actuel: c }), { sante: 100, chakra: 20 })), [[], ['portee_sorts']]);
  assert.deepEqual(cibles(moine({ chakra_actuel: 20, corruption: 11 }), { sante: 100, chakra: 20 }), [], 'la corruption prend la place du chakra');
});

test('R509 : le chakra du moment compte par points entiers', () => {
  const regles = reglesAvecDesBonus('tension', [don('moine-fidelite', 'degats_armes', 0, parTranche('chakra', 1, 15))]);
  const de = (c) => M.bonusDuMomentDesDons(regles, moine({ chakra_actuel: c }), { sante: 50, chakra: 45 }).map((b) => [b.valeur, b.raison]);
  assert.deepEqual([0, 14, 15, 45].map(de), [[], [], [[1, '15 de chakra']], [[3, '45 de chakra']]]);
});

test('R509 : un bonus de posture joue dans sa posture, et dans toutes au Mode Hyper 100 %', () => {
  const regles = reglesAvecDesBonus('colere', [don('moine-fidelite', 'degats_armes', 8, { arme_genre: 'contact', posture_id: NEUTRE })]);
  const lire = (reste) => M.bonusDuMomentDesDons(regles, moine(reste)).map((b) => [b.valeur, b.raison]);
  assert.deepEqual(lire({ posture_id: NEUTRE }), [[8, 'posture Neutre']]);
  assert.deepEqual(lire({ posture_id: DEFENSIF }), []);
  assert.deepEqual(lire({}), []);
  assert.deepEqual(lire({ xp: xpDuNiveau(20), posture_id: DEFENSIF, mode_hyper: 1, mode_hyper_100: 1 }), [[8, 'posture Neutre']]);
});

test('R509 : les bonus du moment s’ajoutent à l’arme du moment, à la défense et, à part, aux attributs ; les valeurs de la fiche ne changent pas', () => {
  const regles = reglesAvecDesBonus('partout', [
    ...FLAGELLEUR,
    don('moine-fidelite', 'armure_ap', 3, { condition: 'sante_sous_moitie' }),
    don('moine-fidelite', 'armure_am', 2, { zone: 'jambes', condition: 'sante_sous_moitie' }),
    don('moine-fidelite', 'vitesse_sol', 1, { condition: 'sante_sous_moitie' }),
    don('moine-fidelite', 'vitesse_nage', 2, { condition: 'sante_sous_moitie' }),
    don('moine-fidelite', 'initiative', 4, { condition: 'sante_sous_moitie' }),
    don('moine-fidelite', 'portee_armes', 2, { condition: 'sante_sous_moitie' }),
  ]);
  const plein = moine(armes());
  const blesse = moine({ ...armes(), sante_actuelle: 0 });
  const [d, dp] = [M.degatsDArmeDuMoment(regles, blesse, 1), M.degatsDArmeDuMoment(regles, plein, 1)];
  assert.deepEqual([d.moment.map((l) => l.valeur), dp.moment], [[10, 20], []]);
  assert.ok(d.texte.endsWith(`+${d.total + 30}`), d.texte);
  assert.equal(d.porteeEnPlus - dp.porteeEnPlus, 2);
  assert.equal(somme(d.porteeDetail), d.porteeEnPlus);
  assert.deepEqual(M.degatsDArme(regles, blesse, 1), M.degatsDArme(regles, plein, 1));
  const [a, b] = [M.attributsDe(regles, blesse), M.attributsDe(sans, blesse)];
  assert.deepEqual([a.vitesseSol, a.vitesseNage, a.initiativeBonus, a.ap, a.am], [b.vitesseSol, b.vitesseNage, b.initiativeBonus, b.ap, b.am]);
  assert.deepEqual([a.vitesseDonsDuMoment, a.vitesseNageDonsDuMoment, a.initiativeDonsDuMoment], [1, 2, 4]);
  assert.equal(a.donsDuMoment.length, 10);
  assert.deepEqual(M.attributsDe(regles, plein).donsDuMoment, []);
  const ap = (partie) => M.defenseDe(regles, blesse, undefined, { partie }).ap.total - M.defenseDe(sans, blesse, undefined, { partie }).ap.total;
  const am = (partie) => M.defenseDe(regles, blesse, undefined, { partie }).am.total - M.defenseDe(sans, blesse, undefined, { partie }).am.total;
  assert.deepEqual([ap('torse'), am('torse'), am('jambe-droit')], [3, 0, 2]);
});

test('R509 : le tableur écrit les valeurs de la fiche : celui d’un Flagelleur blessé est celui qu’il aurait sans ses bonus du moment', () => {
  const bonus = [...FLAGELLEUR, don('moine-fidelite', 'vitesse_sol', 3, { condition: 'sante_sous_moitie' })];
  const regles = reglesAvecDesBonus('tableur', bonus);
  // le témoin : les mêmes dons et les mêmes cibles, qui ne jouent jamais (la table l'emporte sur leur texte des deux côtés)
  const temoin = reglesAvecDesBonus('tableur-temoin', bonus.map(({ capacite_id, cible }) => ({ capacite_id, cible, valeur: 1, condition: 'avec_armure' })));
  const blesse = moine({ ...armes(), sante_actuelle: 0 });
  assert.deepEqual(cellulesDeLaFiche(regles, blesse), cellulesDeLaFiche(temoin, blesse));
});

test('R102, R500 : les dégâts des sorts des dons, permanents et du moment, sur les seuls sorts d’attaque', () => {
  const regles = reglesAvecDesBonus('sorts', [...FLAGELLEUR, don('moine-fidelite', 'degats_sorts', 5)]);
  const f = moine({ sante_actuelle: 0 });
  const attaque = lancer(regles, f, sort(['attaque']), ecrit('3d6 dégâts'));
  assert.equal(attaque.dsb.texte, '3d6 + 35 dégâts');
  assert.deepEqual(attaque.dsb.detail.map((l) => l.valeur), [5, 10, 20]);
  for (const [types, dsb] of [[['soin'], '2d6 soin'], [['entrave'], '2d6 dégâts'], [['amplification'], '+2 dégâts']]) {
    assert.deepEqual(lancer(regles, f, sort(types), ecrit(dsb)).dsb, lancer(sans, f, sort(types), ecrit(dsb)).dsb, types[0]);
  }
});

test('la portée des sorts des dons s’ajoute à la portée écrite, jamais à « Soi-même »', () => {
  const regles = reglesAvecDesBonus('portee', [don('moine-fidelite', 'portee_sorts', 3, { condition: 'chakra_sur_moitie' }), don('moine-reste-en-vie', 'portee_sorts', 1)]);
  const lu = (f, portee) => lancer(regles, f, sort(['attaque']), ecrit('3d6 dégâts', portee)).portee.texte;
  assert.equal(lu(moine(), '5'), '9');
  assert.equal(lu(moine({ chakra_actuel: 0 }), '5'), '6');
  assert.equal(lu(moine(), 'Soi-même'), 'Soi-même');
});

test('un don compté en données n’est plus lu dans son texte, ni dit « non compté » : la table l’emporte', () => {
  const regles = reglesAvecDesBonus('table', [don('moine-fidelite', 'degats_sorts', 5), don('moine-fidelite', 'portee_sorts', 1)]);
  const ecrits = (r) => M.bonusDeSortsDuPersonnage(r, moine()).filter((b) => b.cible === 'degats' || b.cible === 'portee');
  const avecTexte = (r) => {
    const copie = structuredClone(r);
    const d = copie.classes.flatMap((c) => c.dons).find((x) => x.id === 'capacites/moine-fidelite');
    d.sorts = [{ cible: 'degats', valeur: 99, vises: { attaque: true } }, { cible: 'portee', valeur: 99, vises: { tous: true } }];
    return copie;
  };
  assert.equal(ecrits(avecTexte(sans)).length, 2);
  assert.deepEqual(ecrits(avecTexte(regles)), []);
});

test('R115 : le sort préparé prend les bonus de posture de sa préparation', () => {
  const regles = reglesAvecDesBonus('prepare', [don('moine-fidelite', 'degats_sorts', 4, { posture_id: NEUTRE })]);
  const contexte = M.contexteDesSorts(regles, moine({ posture_id: DEFENSIF }));
  const prepare = M.contexteDesSorts(regles, moine({ posture_id: NEUTRE }));
  const prepareEnNeutre = { ...contexte, prepare: { sort_id: 'essai#sort', posture: prepare.posture, dons: prepare.dons, modeHyper: null } };
  assert.equal(M.sortDuMoment(regles, moine(), sort(['attaque']), ecrit('3d6 dégâts'), prepareEnNeutre).dsb.texte, '3d6 + 4 dégâts');
});

const AURA = (type, element) => [don('moine-fidelite', 'degats_subis', -6, { type_degats_id: type ?? element })];
const coup = (entrants, reste) => ({ entrants, type: 'magique', element: 'magies/magie-de-la-glace', ...reste });

test('R508 : un montant fixe s’applique à la toute fin, après l’armure et les ÷ 2, avant l’arrondi', () => {
  const regles = reglesAvecDesBonus('aura', AURA('glace'));
  const f = moine({ magie_innee_id: null });
  const am = M.defenseDe(sans, f).am.total;
  const r = M.degatsRecus(regles, f, coup(30 + am - 4 + 4, { don: true }));
  assert.equal(r.recus, 30 / 2 - 6);
  assert.equal(r.etapes.at(-1).valeur, 9);
  assert.ok(r.etapes.at(-1).texte.includes('−6'), r.etapes.at(-1).texte);
  assert.equal(M.degatsRecus(regles, f, coup(am + 13, { don: true })).recus, 0, '6,5 − 6 = 0,5, arrondi à l’inférieur');
  assert.equal(M.degatsRecus(regles, f, coup(am + 3)).recus, 0, 'jamais sous 0');
  assert.equal(M.degatsRecus(regles, f, coup(am + 30, { element: 'magies/magie-du-vide' })).recus, 30, 'un autre type');
});

test('R508 : un type de dégâts vise le coup de ce type physique ou de l’élément de sa magie ; « magiques », tout coup qui a un élément', () => {
  const regles = reglesAvecDesBonus('types', [
    don('moine-fidelite', 'degats_subis', -6, { type_degats_id: 'estoc' }),
    don('moine-fidelite', 'degats_subis', -5, { type_degats_id: 'glace' }),
    don('moine-reste-en-vie', 'degats_magiques_subis', -4),
  ]);
  const f = moine({ magie_innee_id: null });
  const retire = (c) => M.degatsRecus(sans, f, { entrants: 100, ...c }).recus - M.degatsRecus(regles, f, { entrants: 100, ...c }).recus;
  assert.equal(retire({ type: 'estoc' }), 6);
  assert.equal(retire({ type: 'taille' }), 0);
  assert.equal(retire({ type: 'taille', element: 'magies/magie-de-la-glace' }), 9);
  assert.equal(retire({ type: 'estoc', element: 'magies/magie-de-la-glace' }), 15);
  assert.equal(retire({ type: 'magique', element: 'magies/magie-du-vide' }), 4);
});

test('R508 : le type « physique » vise tout coup physique (estoc, frappe, taille), jamais un coup seulement magique', () => {
  const regles = reglesAvecDesBonus('physiques', [don('moine-fidelite', 'degats_subis', -6, { type_degats_id: 'physique' })]);
  const f = moine({ magie_innee_id: null });
  const retire = (c) => M.degatsRecus(sans, f, { entrants: 100, ...c }).recus - M.degatsRecus(regles, f, { entrants: 100, ...c }).recus;
  for (const type of ['estoc', 'taille', 'frappe']) assert.equal(retire({ type }), 6, type);
  assert.equal(retire({ type: 'taille', element: 'magies/magie-du-vide' }), 6, 'physique avec un élément');
  assert.equal(retire({ type: 'magique', element: 'magies/magie-du-vide' }), 0);
});

test('R508 : un montant en plus s’ajoute, mais un coup nul ou immunisé reste à 0', () => {
  const regles = reglesAvecDesBonus('vivre', [don('moine-fidelite', 'degats_subis', 2)]);
  const f = moine({ magie_innee_id: null });
  const ap = M.defenseDe(sans, f).ap.total;
  assert.equal(M.degatsRecus(regles, f, { entrants: ap + 10, type: 'taille' }).recus, 12);
  assert.equal(M.degatsRecus(regles, f, { entrants: 0, type: 'taille' }).recus, 0);
  assert.equal(M.degatsRecus(regles, f, { entrants: ap, type: 'taille' }).recus, 0);
  const symbiose = moine({ posture_id: 'guide/postures#posture:symbiose' });
  const immunise = M.degatsRecus(regles, symbiose, coup(60, { element: 'magies/magie-du-feu' }));
  assert.equal(immunise.recus, 0);
});

test('R508 : « premier coup du tour » est compté par défaut, se décoche, et le résultat le dit', () => {
  const regles = reglesAvecDesBonus('mucus', [don('moine-fidelite', 'degats_magiques_subis', -4, { condition: 'premier_coup_du_tour' })]);
  const f = moine({ magie_innee_id: null });
  const c = coup(100, { type: 'frappe' });
  const nu = M.degatsRecus(sans, f, c).recus;
  const [premier, second] = [M.degatsRecus(regles, f, c), M.degatsRecus(regles, f, { ...c, premierCoup: false })];
  assert.deepEqual([premier.recus, second.recus], [nu - 4, nu]);
  assert.deepEqual(premier.uneFoisParTour.map((l) => [l.valeur, l.compte]), [[-4, true]]);
  assert.deepEqual(second.uneFoisParTour.map((l) => [l.valeur, l.compte]), [[-4, false]]);
  assert.deepEqual(M.degatsRecus(regles, f, { entrants: 100, type: 'frappe' }).uneFoisParTour, [], 'un coup sans élément');
});

test('la barrière et la santé perdent le résultat final des dégâts reçus', () => {
  const regles = reglesAvecDesBonus('aura-barriere', AURA('glace'));
  const f = moine({ magie_innee_id: null });
  const { recus } = M.degatsRecus(regles, f, coup(M.defenseDe(sans, f).am.total + 10));
  const { barriere, sante } = M.appliquerDegatsRecus(regles, f, recus);
  assert.equal(barriere.avant - barriere.apres + sante.avant - sante.apres, 4);
});

test('R509, R510 : l’Elfe argenté gagne ses dégâts de sorts d’attaque et d’arme élémentaire au niveau global', () => {
  const argente = sans.races.find((r) => r.id === 'races/elfe-argente').dons[0];
  const regles = reglesAvecDesBonus('argente', [
    deRace(argente.id, 'degats_sorts', 2, { pas: 2, niveaux: 5 }),
    deRace(argente.id, 'degats_armes', 2, { pas: 2, niveaux: 5, arme_genre: 'elementaires' }),
  ]);
  const de = (niveau) => fiche('moine', niveau, { race_id: 'races/elfe-argente', ethnie_id: argente.ethnie_id });
  for (const [niveau, valeur] of [[1, 2], [5, 4], [10, 6]]) {
    const f = de(niveau);
    // la table remplace la phrase du don : le bonus n'est compté qu'une fois
    assert.equal(somme(lancer(regles, f, sort(['attaque']), ecrit('3d6 dégâts')).dsb.detail), valeur, `niveau ${niveau}`);
    assert.deepEqual(lancer(regles, f, sort(['soin']), ecrit('2d6 soin')).dsb, lancer(sans, f, sort(['soin']), ecrit('2d6 soin')).dsb);
    assert.deepEqual(lancer(regles, f, sort(['entrave']), ecrit('2d6 dégâts')).dsb, lancer(sans, f, sort(['entrave']), ecrit('2d6 dégâts')).dsb);
    const armee = { ...f, ...armes() };
    assert.deepEqual(M.degatsDArmeDuMoment(regles, armee, 1).bonus, M.degatsDArmeDuMoment(sans, armee, 1).bonus, 'une arme ordinaire ne gagne rien');
  }
});
