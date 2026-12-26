// Le malus de vitesse d'une armure lourde (décision R503) : « Les Armures de la catégorie "Lourd" retirent 1 point dans la vitesse et rendent la vitesse de nage
// nulle (donc 0) » (guide, « La Vitesse et la Portée »). Le malus au sol est une constante de règle (`armure.malus_vitesse_lourde`), qui entre par un lot de
// changements : l'état d'import ne l'a pas, chaque essai la pose. Armures, races et dons sont pris par leur identifiant, leurs valeurs lues dans les règles.
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { cellulesDeLaFiche } from '../src/lib/fiche-tableur-export.mjs';
import { fautesDeLaConstante } from '../src/lib/valeurs-du-moteur.mjs';
import { cheminDImport, reglesDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const CONSTANTE = 'armure.malus_vitesse_lourde';
const sansLaConstante = reglesDImport();
const avec = (malus) => ({ ...sansLaConstante, constantes: { ...sansLaConstante.constantes, [CONSTANTE]: malus } });
const regles = avec(-1);
const HUMAIN = { race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central' };
const NAIN = { race_id: 'races/nain', ethnie_id: 'races/nain#ethnie:nain-est' };
const xp = (niveau) => regles.niveaux.find((n) => n.niveau === niveau).xp_min;
const fiche = (x = {}) => ({ ...ficheVide('Essai'), ...HUMAIN, magie_innee_id: 'magies/magie-du-feu', ...x });
const classe = (id, specialite) => ({ xp: xp(10), classes: [{ rang: 1, classe_id: `classes/${id}`, specialite_id: `classes/${id}#specialite:${specialite}` }] });
const armure = (type, uni = false) => regles.armures.find((a) => a.type === type && (Number(a.solidite_uni) === 1) === uni);
const lourde = armure('Lourd');
const montagne = regles.armures.find((a) => a.id === 'ressources/armures#armure:armure-montagne');
const elementaire = (poids, magie) => ({ armure_elementaire_id: `ressources/pieces-elementaires#armure-elementaire:${poids}:${magie}` });
const vitesses = (x, r = regles) => { const a = M.attributsDe(r, fiche(x)); return [a.vitesseSol, a.vitesseNage]; };

test('R503 : une armure du poids Lourd, de base ou élémentaire, change la vitesse au sol du malus de la constante et met la nage à 0 ; une plus légère ne change rien', () => {
  const [sol, nage] = vitesses({});
  assert.ok(sol > 1 && nage > 0, 'une race qui marche et qui nage');
  for (const x of [{ armure_id: lourde.id }, { armure_id: montagne.id }, elementaire('lourd', 'feu')]) {
    assert.deepEqual(vitesses(x), [sol - 1, 0], JSON.stringify(x));
    assert.deepEqual(vitesses(x, avec(-2)), [sol - 2, 0], 'la valeur vient de la constante');
    assert.deepEqual(vitesses(x, avec(-99)), [0, 0], 'jamais sous 0');
  }
  for (const x of [{ armure_id: armure('Intermédiaire').id }, { armure_id: armure('Léger').id }, elementaire('intermediaire', 'feu')]) assert.deepEqual(vitesses(x), [sol, nage], JSON.stringify(x));
});

test('R158, R503 : cassée, une armure lourde pèse toujours, à cran uni comme à six parties', () => {
  const [sol] = vitesses({});
  const entiere = { armure_parties: [{ emplacement_id: M.ARMURE_ENTIERE, solidite: 0 }] };
  assert.equal(M.armureCassee(regles, fiche({ armure_id: montagne.id, ...entiere })), true);
  assert.deepEqual(vitesses({ armure_id: montagne.id, ...entiere }), [sol - 1, 0]);
  const toutes = { armure_parties: M.partiesDuCorps(regles).map((p) => ({ emplacement_id: p.id, solidite: 0 })) };
  assert.deepEqual(vitesses({ armure_id: lourde.id, ...toutes }), [sol - 1, 0]);
});

test('R503 : la nage est nulle quels que soient les bonus de nage (« rendent la vitesse de nage nulle ») ; ceux de la vitesse au sol restent', () => {
  const nageur = regles.metiers.find((m) => m.bonus.some((b) => b.options.length === 1 && b.options[0].attribut === 'vitesse_nage'));
  const marcheur = regles.metiers.find((m) => m.bonus.some((b) => b.options.length === 1 && b.options[0].attribut === 'vitesse'));
  const [sol, nage] = vitesses({});
  assert.ok(vitesses({ metier_id: nageur.id })[1] > nage, nageur.nom);
  assert.equal(vitesses({ metier_id: nageur.id, armure_id: lourde.id })[1], 0);
  assert.equal(vitesses({ metier_id: marcheur.id, armure_id: lourde.id })[0], vitesses({ metier_id: marcheur.id })[0] - 1);
  assert.ok(vitesses({ metier_id: marcheur.id })[0] > sol, marcheur.nom);
});

test('R503 : « ne ralentit plus » (Vindicatif) et « ne les ralentissent pas » (Nain) lèvent le malus au sol, pas la nage nulle ; « lors de cette action » (Lancier) ne lève rien', () => {
  const vindicatif = classe('cuirasse', 'vindicatif');
  assert.deepEqual(vitesses({ ...vindicatif, armure_id: lourde.id }), [vitesses(vindicatif)[0], 0]);
  assert.equal(M.attributsDe(regles, fiche({ ...vindicatif, armure_id: lourde.id })).armureLourde.leve, 'Vindicatif (Cuirassé)');
  const defensif = regles.classes.find((c) => c.id === 'classes/cuirasse').specialites.find((s) => !s.id.endsWith(':vindicatif'));
  const autre = classe('cuirasse', defensif.id.split(':').pop());
  assert.deepEqual(vitesses({ ...autre, armure_id: lourde.id }), [vitesses(autre)[0] - 1, 0], 'une autre spécialité du Cuirassé');
  assert.deepEqual(vitesses({ ...NAIN, armure_id: lourde.id }), [vitesses(NAIN)[0], 0]);
  assert.equal(M.attributsDe(regles, fiche({ ...NAIN, armure_id: lourde.id })).armureLourde.leve, 'Nain');
  const charge = { ...classe('lancier', 'maitre-dhast'), capacites: [{ capacite_id: 'capacites/lancier-ou-charger' }] };
  assert.deepEqual(vitesses({ ...charge, armure_id: lourde.id }), [vitesses(charge)[0] - 1, 0]);
});

test('R503 : le relevé des textes qui lèvent le malus au sol, sur toute la base — les avantages du Nain et « Vindicatif », rien d’autre', () => {
  assert.deepEqual(regles.races.filter((r) => M.armureLourdeSansRalentir(r.avantages)).map((r) => r.id), ['races/nain']);
  assert.deepEqual(regles.races.flatMap((r) => r.dons).filter((d) => M.armureLourdeSansRalentir(d.texte)), []);
  assert.deepEqual(regles.classes.flatMap((c) => c.dons).filter((d) => M.armureLourdeSansRalentir(d.effet)).map((d) => d.id), ['capacites/cuirasse-vindicatif']);
  for (const t of ['L’armure lourde ne ralentit plus.', 'L\'armure lourde ne ralentit plus le personnage', 'Les armures lourdes ne ralentissent pas', 'L’armure lourde ne le ralentit plus.',
    'Une armure lourde ne ralentit plus.', 'L’armure lourde ne ralentit plus\nLors d’une charge, +2 dégâts', 'Si la santé est basse, +2 AP. L’armure lourde ne ralentit plus.']) {
    assert.equal(M.armureLourdeSansRalentir(t), true, t);
  }
  // une occasion, où qu'elle soit dans la phrase, est un cas particulier (R128) : elle ne lève rien tout le temps
  for (const t of [null, '', 'L\'armure ne ralentit pas lors de cette action.', 'L\'armure lourde ne ralentit pas lors de cette action.', 'L’armure lourde ne ralentit plus pendant 2 tours', 'Maîtrise les armures lourdes',
    'Si santé en dessous de 50%, l’armure lourde ne ralentit plus.', '(Rage) L’armure lourde ne ralentit plus.', '(Posture offensive)\nL’armure lourde ne ralentit plus.',
    'L’armure lourde ne ralentit plus lorsque la santé est sous 50%.', 'Pendant 2 tours, l’armure lourde ne ralentit plus.', 'L’armure lourde ne ralentit plus (pendant 2 tours).',
    'L’armure lourde ne ralentit plus à partir du niveau 15.', 'Après une charge, l’armure lourde ne ralentit plus.', 'L’armure lourde ne ralentit plus contre un monstre']) {
    assert.equal(M.armureLourdeSansRalentir(t), false, String(t));
  }
});

// un Cuirassé Vindicatif au niveau global `n`, et ses règles avec un « Vindicatif » modifié
const VINDICATIF = { classe_id: 'classes/cuirasse', specialite_id: 'classes/cuirasse#specialite:vindicatif' };
const vindicatifAu = (n) => ({ xp: xp(n), classes: [{ rang: 1, ...VINDICATIF }] });
const donVindicatif = (r) => r.classes.find((c) => c.id === VINDICATIF.classe_id).dons.find((d) => d.id === 'capacites/cuirasse-vindicatif');
const avecVindicatif = (x) => { const r = structuredClone(regles); Object.assign(donVindicatif(r), x); return r; };

test('R503 : seul un don acquis et passif lève le malus, dans la seconde classe comme dans la première', () => {
  const niveauDeClasse = (n) => M.classesDe(regles, fiche(vindicatifAu(n)))[0].niveau;
  const avant = vindicatifAu(regles.niveaux.map((x) => x.niveau).findLast((n) => niveauDeClasse(n) < donVindicatif(regles).niveau));
  assert.deepEqual(vitesses({ ...avant, armure_id: lourde.id }), [vitesses(avant)[0] - 1, 0], 'pas encore débloqué');
  const seconde = { xp: xp(20), classes: [{ rang: 1, classe_id: 'classes/guerrier', specialite_id: null, niveau: 10 }, { rang: 2, ...VINDICATIF, niveau: 10 }] };
  assert.deepEqual(vitesses({ ...seconde, armure_id: lourde.id }), [vitesses(seconde)[0], 0], 'la seconde classe');
  const enAction = avecVindicatif({ type: 'action', effet: 'L’armure lourde ne ralentit plus.' });
  const x = vindicatifAu(10);
  assert.deepEqual(vitesses({ ...x, armure_id: lourde.id }, enAction), [vitesses(x, enAction)[0] - 1, 0], 'une action');
});

test('R503 : la nage reste nulle malgré le bonus d’une ethnie ou d’un don (R502)', () => {
  const ethnie = regles.ethnies.find((e) => e.vitesse > 0);
  const deLEthnie = { race_id: ethnie.race_id, ethnie_id: ethnie.id };
  assert.ok(vitesses(deLEthnie)[1] > 0, ethnie.nom);
  assert.equal(vitesses({ ...deLEthnie, armure_id: lourde.id })[1], 0);
  const nageur = avecVindicatif({ bonus: [{ cible: 'vitesse_nage', valeur: 2, pas: null, niveaux: null, condition: null, arme_famille_id: null }] });
  const x = vindicatifAu(10);
  assert.equal(vitesses(x, nageur)[1], vitesses(x)[1] + 2);
  assert.equal(vitesses({ ...x, armure_id: lourde.id }, nageur)[1], 0);
});

test('R165, R503 : une armure et un élément à la fois (fiche d’avant R165), l’élément décide ; en Mode Hyper, le malus ne compte qu’une fois ; sans race, pas de vitesse', () => {
  const [sol, nage] = vitesses({});
  assert.deepEqual(vitesses({ armure_id: lourde.id, ...elementaire('leger', 'feu') }), [sol, nage]);
  assert.deepEqual(vitesses({ armure_id: armure('Léger').id, ...elementaire('lourd', 'feu') }), [sol - 1, 0]);
  const hyper = { xp: xp(10), mode_hyper: 1 };
  assert.ok(M.attributsDe(regles, fiche(hyper)).vitesseModeHyper > 0, 'le Mode Hyper de l’Humain ajoute à la vitesse');
  assert.deepEqual(vitesses({ ...hyper, armure_id: lourde.id }), [vitesses(hyper)[0] - 1, 0]);
  assert.deepEqual(vitesses({ race_id: null, ethnie_id: null, armure_id: lourde.id }), [null, null]);
});

test('R503 : l’armure élémentaire lourde de l’Eau « permet de nager » : la nage du personnage reste, le malus au sol aussi ; incomplète (R413), elle ne le permet plus', () => {
  const eau = { magie_innee_id: 'magies/magie-de-leau', ...elementaire('lourd', 'eau') };
  const [sol, nage] = vitesses({ magie_innee_id: eau.magie_innee_id });
  assert.deepEqual(vitesses(eau), [sol - 1, nage]);
  assert.deepEqual(vitesses({ ...eau, armure_parties: [{ emplacement_id: 'casque', solidite: 0 }] }), [sol - 1, 0]);
  const quiNagent = regles.armures_elementaires.filter((a) => vitesses({ armure_elementaire_id: a.id })[1] > 0 && a.categorie === 'Lourd').map((a) => a.magie_id);
  assert.deepEqual(quiNagent, ['magies/magie-de-leau']);
});

test('R503 : sans la constante (une base d’avant son lot), aucun malus ; les règles de la page la lisent dès que la base l’a', () => {
  assert.equal(sansLaConstante.constantes[CONSTANTE], undefined, 'l’état d’import ne l’a pas');
  assert.deepEqual(vitesses({ armure_id: lourde.id }, sansLaConstante), vitesses({}, sansLaConstante));
  assert.equal(M.attributsDe(sansLaConstante, fiche({ armure_id: lourde.id })).armureLourde, null);
  const copie = fichierTemporaire('regles-armure-lourde.db', 'regles');
  copyFileSync(cheminDImport(), copie);
  const db = new DatabaseSync(copie);
  try {
    db.prepare("INSERT INTO regle_constante (id, valeur, unite, nature, page_id, origine, source_ref) VALUES (?, -3, 'points', 'texte', 'guide/vitesse-deplacement-et-portee', 'fiche', 'essai')").run(CONSTANTE);
    assert.equal(chargerReglesDeFiche(db).constantes[CONSTANTE], -3);
  } finally {
    db.close();
  }
});

test('R503 : la constante s’écrit négative ou nulle, comme les autres malus : le service refuse un malus positif', () => {
  const fautes = (valeur) => fautesDeLaConstante({ id: CONSTANTE, valeur, unite: 'points' }).map((f) => f.genre);
  assert.deepEqual([fautes(-1), fautes(0), fautes(1), fautes(-0.5)], [[], [], ['borne'], ['borne']]);
});

test('R503 : le tableur de la fiche écrit les vitesses avec le malus', () => {
  const cellules = (x) => { const { cellules: c } = cellulesDeLaFiche(regles, fiche(x)); return [c.R15, c.T15]; };
  const [sol, nage] = vitesses({});
  assert.deepEqual(cellules({ armure_id: lourde.id }), [sol - 1, 0]);
  assert.deepEqual(cellules({}), [sol, nage]);
});
