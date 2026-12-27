// Les bonus permanents élargis des dons comptés par la fiche (décisions R506 à R510, migration 0199 ; lib/fiche-moteur.mjs#bonusDesDons) : armes visées par
// genre, « deux armes », « avec une armure », famille ou endroit choisi sur la fiche, zones du corps. Les bonus sont posés sur une copie de l'état d'import
// (test/aide-bonus-des-dons.mjs), avec les valeurs que le site de dev doit recevoir, sur des dons quelconques : seul le calcul est essayé.
//   node --test test/fiche-bonus-permanents.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { reglesAvecDesBonus } from './aide-bonus-des-dons.mjs';

const DON = 'capacites/moine-fidelite';
const RACE_DON = 'races/orios#don:terre-en-innee';
const don = (cible, valeur, reste = {}) => ({ capacite_id: DON, cible, valeur, ...reste });
const deRace = (cible, valeur, reste = {}) => ({ race_don_id: RACE_DON, cible, valeur, ...reste });
const sans = reglesAvecDesBonus('permanents-sans', []);
let numero = 0;
const avec = (...bonus) => reglesAvecDesBonus(`permanents-${numero += 1}`, bonus);

const xpDuNiveau = (n) => sans.niveaux.find((l) => l.niveau === n).xp_min;
/** Un moine de niveau 5 au moins (le don d'essai est acquis), ses armes dans l'ordre des rangs. */
const fiche = ({ niveau = 5, armes = [], ...reste } = {}) => ({
  ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', magie_innee_id: 'magies/magie-du-feu', xp: xpDuNiveau(niveau), mode_classe: 'bi',
  classes: [{ rang: 1, classe_id: 'classes/moine', specialite_id: null }],
  armes: armes.map((a, i) => ({ rang: i + 1, ...(a.elementaire ? { arme_elementaire_id: a.id } : { arme_id: a.id }) })), ...reste,
});
const orios = (reste) => fiche({ race_id: 'races/orios', ethnie_id: 'races/orios#ethnie:orios-de-terre', magie_innee_id: 'magies/magie-de-la-terre', ...reste });

const categorie = (a) => sans.familles_armes.find((f) => f.id === a.famille_id)?.categorie;
const armeDe = (famille) => sans.armes.find((a) => a.famille_id === famille);
const EPEE = armeDe('epees');
const DAGUE = armeDe('dagues');
const ARC = armeDe('arc');
const ARBALETE = armeDe('arbalete');
const PUGILAT = armeDe('pugilat');
const LEGERE = sans.armes.find((a) => a.competences.includes('arme-legere'));
const PAS_LEGERE = sans.armes.find((a) => !a.competences.includes('arme-legere'));
const MONSTRE = armeDe('arme-de-monstres');
const ELEMENTAIRE = { ...sans.armes_elementaires[0], elementaire: true };

/** Ce que les bonus ajoutent aux dégâts de l'arme du rang donné. */
const degats = (regles, f, rang = 1) => M.degatsDArme(regles, f, rang).total - M.degatsDArme(sans, f, rang).total;
const portee = (regles, f) => M.degatsDArme(regles, f, 1).porteeEnPlus - M.degatsDArme(sans, f, 1).porteeEnPlus;

test('R507 : « +3 dégâts » d’un Archer ou d’un Arbalétrier ne vaut que pour l’arme de sa famille, pas pour la dague', () => {
  for (const [famille, arme] of [['arc', ARC], ['arbalete', ARBALETE]]) {
    const regles = avec(don('degats_armes', 3, { arme_famille_id: famille }));
    assert.equal(degats(regles, fiche({ armes: [arme] })), 3, famille);
    assert.equal(degats(regles, fiche({ armes: [DAGUE] })), 0, `${famille} : à la dague, rien`);
  }
});

test('R507 : les armes de contact (Guerrier +3) et à distance suivent la catégorie de leur famille ; une famille sans catégorie n’est ni l’une ni l’autre', () => {
  const contact = avec(don('degats_armes', 3, { arme_genre: 'contact' }));
  const distance = avec(don('degats_armes', 3, { arme_genre: 'distance' }));
  for (const arme of [EPEE, DAGUE, PUGILAT, ARC, ARBALETE, MONSTRE]) {
    assert.equal(degats(contact, fiche({ armes: [arme] })), categorie(arme) === 'contact' ? 3 : 0, `contact : ${arme.famille_id}`);
    assert.equal(degats(distance, fiche({ armes: [arme] })), categorie(arme) === 'distance' ? 3 : 0, `distance : ${arme.famille_id}`);
  }
  assert.deepEqual([categorie(EPEE), categorie(ARC), categorie(MONSTRE)], ['contact', 'distance', null]);
});

test('R507 : les armes légères (Barde +2) sont celles dont une compétence est l’Arme Légère ; le pugilat (Pugiliste +3, +6) est sa famille', () => {
  const legeres = avec(don('degats_armes', 2, { arme_genre: 'legeres' }));
  assert.equal(degats(legeres, fiche({ armes: [LEGERE] })), 2);
  assert.equal(degats(legeres, fiche({ armes: [PAS_LEGERE] })), 0);
  for (const valeur of [3, 6]) {
    const pugiliste = avec(don('degats_armes', valeur, { arme_famille_id: 'pugilat' }));
    assert.deepEqual([degats(pugiliste, fiche({ armes: [PUGILAT] })), degats(pugiliste, fiche({ armes: [EPEE] }))], [valeur, 0]);
  }
});

test('R507 : un don de race aux armes élémentaires (Elfe argenté 2, +2 tous les 5) ne touche pas une arme ordinaire', () => {
  const regles = avec(deRace('degats_armes', 2, { pas: 2, niveaux: 5, arme_genre: 'elementaires' }));
  assert.equal(degats(regles, orios({ niveau: 10, armes: [ELEMENTAIRE] })), 6);
  assert.equal(degats(regles, orios({ niveau: 10, armes: [EPEE] })), 0);
});

test('R507 : la portée suit les mêmes armes : +2 à l’arc (Archer), +1 au contact (Hujin)', () => {
  const archer = avec(don('portee_armes', 2, { arme_famille_id: 'arc' }));
  assert.deepEqual([portee(archer, fiche({ armes: [ARC] })), portee(archer, fiche({ armes: [ARBALETE] }))], [2, 0]);
  const hujin = avec(deRace('portee_armes', 1, { arme_genre: 'contact' }));
  assert.deepEqual([portee(hujin, orios({ armes: [EPEE] })), portee(hujin, orios({ armes: [ARC] }))], [1, 0]);
  assert.equal(M.degatsDArme(hujin, orios({ armes: [EPEE] }), 1).porteeDetail.length, 1);
});

test('R507 : « +4 dégâts avec les deux armes » (Bimane) vaut pour chacune quand les deux rangs en portent une, et pas avec une seule', () => {
  const regles = avec(don('degats_armes', 4, { condition: 'deux_armes' }));
  assert.equal(degats(regles, fiche({ armes: [EPEE] })), 0);
  const deux = fiche({ armes: [EPEE, ELEMENTAIRE] });
  assert.deepEqual([degats(regles, deux, 1), degats(regles, deux, 2)], [4, 4]);
  assert.equal(degats(regles, { ...deux, armes: [deux.armes[1]] }, 2), 0, 'la seconde seule');
});

test('R510 : « +2 AP si une armure est équipée » (Cuirassé) compte avec une armure de base ou élémentaire ; un bouclier n’en est pas une', () => {
  const regles = avec(don('armure_ap', 2, { condition: 'avec_armure' }));
  const ecart = (f) => M.attributsDe(regles, f).ap - M.attributsDe(sans, f).ap;
  assert.equal(ecart(fiche()), 0);
  assert.equal(ecart(fiche({ bouclier_classe_id: sans.boucliers?.[0]?.id ?? 'bouclier' })), 0);
  const armee = fiche({ armure_id: sans.armures[0].id });
  assert.equal(ecart(armee), 2);
  assert.equal(ecart(fiche({ armure_elementaire_id: sans.armures_elementaires[0].id })), 2);
  assert.equal(M.defenseDe(regles, armee).ap.total, M.defenseDe(sans, armee).ap.total + 2);
});

test('R507 : la famille choisie sur la fiche (Mercenaire +15, Mage Rouge +6) : rien avant le choix, toutes les armes de la famille après', () => {
  for (const valeur of [15, 6]) {
    const regles = avec(don('degats_armes', valeur, { arme_genre: 'choisie' }));
    const f = fiche({ armes: [EPEE, ARC] });
    assert.deepEqual([degats(regles, f, 1), degats(regles, f, 2)], [0, 0], 'pas choisie');
    assert.deepEqual(M.bonusDesDons(regles, f), []);
    const choisie = { ...f, don_choix: [{ source: DON, arme_famille_id: 'epees' }] };
    assert.deepEqual([degats(regles, choisie, 1), degats(regles, choisie, 2)], [valeur, 0]);
    const [b] = M.bonusDesDons(regles, choisie);
    assert.deepEqual([b.don, b.arme_famille_id, b.arme_genre], [DON, 'epees', null]);
    // le choix d'un autre don, ou d'un autre genre (un endroit), ne sert pas
    assert.equal(degats(regles, { ...f, don_choix: [{ source: RACE_DON, arme_famille_id: 'epees' }] }), 0);
    assert.equal(degats(regles, { ...f, don_choix: [{ source: DON, zone: 'torse' }] }), 0);
  }
});

/** La défense d'une partie avec les bonus, moins la même sans eux : [AP, AM]. */
const parPartie = (regles, f, partie) => ['ap', 'am'].map((k) => M.defenseDe(regles, f, undefined, { partie })[k].total - M.defenseDe(sans, f, undefined, { partie })[k].total);
const PARTIES = ['casque', 'torse', 'bras-droit', 'bras-gauche', 'jambe-droit', 'jambe-gauche'];
const apParPartie = (regles, f) => PARTIES.map((p) => parPartie(regles, f, p)[0]);

test('R510 : « Écaille solide » (Lamia) protège les jambes et l’endroit choisi, 2 puis +2 tous les 5 niveaux, sans entrer dans le total', () => {
  const lamia = [{ zone: 'jambes' }, { zone: 'choisie' }].map((z) => don('armure_ap', 2, { pas: 2, niveaux: 5, ...z }));
  const regles = avec(...lamia);
  const f = fiche({ niveau: 10 });
  assert.deepEqual(apParPartie(regles, f), [0, 0, 0, 0, 6, 6], 'endroit pas choisi : les jambes seules');
  for (const [zone, attendu] of [['tete', [6, 0, 0, 0, 6, 6]], ['torse', [0, 6, 0, 0, 6, 6]], ['bras', [0, 0, 6, 6, 6, 6]]]) {
    assert.deepEqual(apParPartie(regles, { ...f, don_choix: [{ source: DON, zone }] }), attendu, zone);
  }
  const choisie = { ...f, don_choix: [{ source: DON, zone: 'torse' }] };
  const attributs = M.attributsDe(regles, choisie);
  assert.equal(attributs.ap, M.attributsDe(sans, choisie).ap, 'rien dans le total');
  assert.deepEqual(attributs.dons.map((b) => [b.cible, b.zone, b.valeur]), [['armure_ap', 'jambes', 6], ['armure_ap', 'torse', 6]], 'la page les lit, avec leur zone');
  // sous le nom du don, et dans les dégâts reçus de la partie touchée
  const classe = sans.classes.find((c) => c.id === 'classes/moine');
  const ligne = { nom: `${classe.dons.find((d) => d.id === DON).nom} (${classe.nom})`, valeur: 6 };
  assert.deepEqual(M.defenseDe(regles, choisie, undefined, { partie: 'jambe-droit' }).ap.detail.at(-1), ligne);
  const coup = (partie) => ({ entrants: 40, type: 'estoc', partie });
  for (const [partie, attendu] of [['jambe-droit', 6], ['torse', 6], ['casque', 0]]) {
    assert.equal(M.degatsRecus(regles, choisie, coup(partie)).armure - M.degatsRecus(sans, choisie, coup(partie)).armure, attendu, partie);
  }
});

test('R510 : un bonus à zone compte avec ou sans armure, et sur une partie dont l’armure est cassée ; l’AM suit la même règle', () => {
  const regles = avec(don('armure_am', 4, { zone: 'tete' }), deRace('armure_ap', 3, { zone: 'choisie' }));
  const choix = [{ source: RACE_DON, zone: 'bras' }];
  const armure = sans.armures.find((a) => !Number(a.solidite_uni));
  for (const reste of [{}, { armure_id: armure.id }, { armure_id: armure.id, armure_parties: PARTIES.map((emplacement_id) => ({ emplacement_id, solidite: 0 })) }]) {
    const f = orios({ don_choix: choix, ...reste });
    assert.deepEqual(parPartie(regles, f, 'casque'), [0, 4]);
    assert.deepEqual(parPartie(regles, f, 'bras-gauche'), [3, 0]);
    assert.deepEqual(parPartie(regles, f, 'torse'), [0, 0]);
  }
});

test('R509 : un bonus du moment (posture, mesure, santé, chakra, premier coup) n’est pas un bonus permanent', () => {
  const regles = avec(
    don('degats_armes', 8, { arme_genre: 'contact', posture_id: sans.postures[0].id }),
    don('degats_armes', 0, { pas: 2, niveaux: 10, mesure: 'sante_perdue' }),
    don('degats_sorts', 0, { pas: 1, niveaux: 15, mesure: 'chakra' }),
    don('vitesse_sol', 1, { condition: 'sante_sous_moitie' }),
    don('portee_sorts', 3, { condition: 'chakra_sur_moitie' }),
    don('degats_magiques_subis', -4, { condition: 'premier_coup_du_tour' }),
  );
  const f = fiche({ armes: [EPEE], posture_id: sans.postures[0].id });
  assert.deepEqual(M.bonusDesDons(regles, f), []);
  assert.equal(degats(regles, f), 0);
  assert.equal(M.attributsDe(regles, f).vitesseSol, M.attributsDe(sans, f).vitesseSol);
});

test('R506 à R510 : les bonus permanents arrivent avec toutes leurs dimensions', () => {
  const physique = avec(don('degats_subis', -6, { type_degats_id: 'estoc' }), don('degats_armes', 2, { arme_genre: 'legeres', condition: 'sans_armure' }));
  assert.deepEqual(M.bonusDesDons(physique, fiche()).map(({ nom, ...b }) => { assert.ok(nom); return b; }), [
    { don: DON, cible: 'degats_subis', valeur: -6, arme_famille_id: null, arme_genre: null, zone: null, type_degats_id: 'estoc', element: null, condition: null },
    { don: DON, cible: 'degats_armes', valeur: 2, arme_famille_id: null, arme_genre: 'legeres', zone: null, type_degats_id: null, element: null, condition: 'sans_armure' },
  ]);
});

test('R502, R507 : un don dont les dégâts d’arme sont devenus une donnée n’est plus cité parmi les « non comptés »', () => {
  const lu = sans.classes.flatMap((c) => c.dons.map((d) => ({ ...d, classe: c }))).find((d) => d.nature === 'classe' && d.type === 'passif' && !d.choix && d.degats?.raison);
  const f = { ...fiche({ niveau: 20, armes: [EPEE] }), classes: [{ rang: 1, classe_id: lu.classe.id, specialite_id: lu.specialite_id ?? null }] };
  const cite = (regles) => M.degatsDArme(regles, f, 1).nonComptes.some((x) => x.nom.startsWith(lu.nom));
  assert.ok(cite(sans), `${lu.id} : acquis et cité tant qu'il n'a que son texte`);
  assert.equal(cite(avec({ capacite_id: lu.id, cible: 'degats_armes', valeur: 1, posture_id: sans.postures[0].id })), false);
});
