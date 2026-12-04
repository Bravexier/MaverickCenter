// Dons qui lisent le chakra (décision R344 (9), (16) : « La fiche » calcule) : lecteur lib/chakra-texte.mjs sur des textes littéraux écrits ici, puis
// le moteur (fiche-moteur.mjs#passifsDeLaFiche) sur une classe synthétique : aucun don réel, aucun id ni nom de don lu.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { degatsDeChakra, degatsDeChakraEcrits, reserveAuDessus, seuilDeReserveEcrit } from '../src/lib/chakra-texte.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { reglesDImport } from './aide-base-d-import.mjs';

const DEGATS = '+x à tous les dégâts.\nx = +1/15 chakra courant';
const RESERVE = 'Tant que la réserve de chakra est au dessus de 50% = les sorts ignorent 3AP.';

test('degatsDeChakraEcrits : +1 par tranche de 15, lu dans le texte ; illisible : null', () => {
  assert.deepEqual(degatsDeChakraEcrits(DEGATS), { montant: 1, tranche: 15 });
  assert.deepEqual(degatsDeChakraEcrits('+x à tous les dégâts.\nx = +2/10 chakra courant.'), { montant: 2, tranche: 10 });
  assert.equal(degatsDeChakraEcrits('+x à tous les dégâts.'), null, 'x non défini');
  assert.equal(degatsDeChakraEcrits('x = +1/15 chakra courant'), null, 'sans la ligne des dégâts');
  assert.equal(degatsDeChakraEcrits('+x à tous les dégâts.\nx = +1/0 chakra courant'), null);
  assert.equal(degatsDeChakraEcrits(null), null);
});

test('degatsDeChakra : arrondi à l’inférieur aux bornes 0, 14, 15, 29, 30', () => {
  const lu = degatsDeChakraEcrits(DEGATS);
  assert.deepEqual([0, 14, 15, 29, 30].map((c) => degatsDeChakra(lu, c)), [0, 0, 1, 1, 2]);
});

test('seuilDeReserveEcrit : la condition en tête du texte ; illisible : null', () => {
  assert.equal(seuilDeReserveEcrit(RESERVE), 50);
  assert.equal(seuilDeReserveEcrit('Tant que la réserve de chakra est au-dessus de 30 % = portée +3.'), 30);
  assert.equal(seuilDeReserveEcrit('Quand la réserve de chakra est haute = portée +3.'), null);
  assert.equal(seuilDeReserveEcrit('Une phrase.\nTant que la réserve de chakra est au dessus de 50% = x'), null, 'pas en tête');
  assert.equal(seuilDeReserveEcrit(undefined), null);
});

test('reserveAuDessus : 50 % pile non remplie, 51 % remplie, 0 non remplie', () => {
  assert.equal(reserveAuDessus(50, 50, 100), false);
  assert.equal(reserveAuDessus(50, 51, 100), true);
  assert.equal(reserveAuDessus(50, 0, 100), false);
  assert.equal(reserveAuDessus(50, 0, 0), false, 'sans chakra maximum');
  assert.equal(reserveAuDessus(50, 15, 30), false);
  assert.equal(reserveAuDessus(50, 16, 30), true);
});

// ------------------------------------------------------------------ le moteur, sur une classe synthétique
const base = reglesDImport();
const modele = base.classes.find((c) => c.dons?.length) ?? base.classes[0];
const don = (id, effet, extra = {}) => ({ id: `essai/${id}`, nom: id, nature: 'fixe', niveau: 1, specialite_id: null, type: 'passif', effet, ...extra });
const regles = {
  ...base,
  classes: [...base.classes, {
    ...modele, id: 'classes/essai-chakra', specialites: [],
    dons: [don('degats', DEGATS), don('reserve', RESERVE), don('illisible', 'Tant que la réserve est haute = rien.'), don('sans-chakra', 'Un effet.')],
  }],
};
const fiche = (x = {}) => ({
  ...ficheVide('Essai'), race_id: base.races[0].id, xp: base.niveaux.at(-1).xp_min,
  gains_chakra: 40, classes: [{ rang: 1, classe_id: 'classes/essai-chakra', specialite_id: null }], ...x,
});
const dons = (f) => Object.fromEntries(M.passifsDeLaFiche(regles, f).classes.flatMap((c) => c.dons).map((d) => [d.don.id.slice(6), d]));
const jauge = (f) => M.valeursDuMoment(regles, f).find((j) => j.champ === 'chakra_actuel');

test('moteur : le bonus de dégâts suit le chakra actuel de la fiche (floor de 15)', () => {
  const max = jauge(fiche()).max;
  assert.ok(max >= 30, `chakra maximum d’essai : ${max}`);
  for (const [chakra, attendu] of [[0, 0], [14, 0], [15, 1], [29, 1], [30, 2]]) {
    const f = fiche({ chakra_actuel: chakra });
    assert.equal(jauge(f).valeur, chakra);
    assert.deepEqual(dons(f).degats.degatsDeChakra, { bonus: attendu, chakra }, `chakra ${chakra}`);
  }
});

test('moteur : la réserve se compare au chakra MAXIMUM (jauge max), 50 % pile non remplie', () => {
  const max = jauge(fiche()).max;
  const demi = max / 2;
  const cas = [[0, false], [Math.floor(demi), false], [Math.floor(demi) + 1, true], [max, true]];
  if (Number.isInteger(demi)) cas.push([demi, false]);
  for (const [chakra, remplie] of cas) {
    const lu = dons(fiche({ chakra_actuel: chakra })).reserve.reserveDeChakra;
    assert.deepEqual(lu, { seuil: 50, remplie, chakra, max }, `chakra ${chakra}/${max}`);
  }
});

test('moteur : texte illisible ou sans chakra : rien ; fiche sans le don : rien', () => {
  const d = dons(fiche({ chakra_actuel: 20 }));
  for (const id of ['illisible', 'sans-chakra']) {
    assert.equal(d[id].degatsDeChakra, undefined);
    assert.equal(d[id].reserveDeChakra, undefined);
  }
  assert.equal(d.degats.reserveDeChakra, undefined);
  assert.equal(d.reserve.degatsDeChakra, undefined);
  const sans = M.passifsDeLaFiche(regles, fiche({ classes: [], chakra_actuel: 20 }));
  assert.deepEqual(sans.classes, []);
});
