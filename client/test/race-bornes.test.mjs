// Limites de caractéristiques d'une race (R324) : rendu, éditeur et opérations de lot (logique pure ; aucune valeur de la base figée).
import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlDesBornes, htmlEditeurDesBornes, intervalleDeBorne, operationsDeBornes } from '../src/lib/race-bornes.mjs';

const carac = [{ id: 'c1', nom: 'Force', baseMin: 1, baseMax: 10 }, { id: 'c2', nom: 'Agilité', baseMin: 1, baseMax: 10 }];
const bornes = [{ caracteristiqueId: 'c1', caracteristique: 'Force', operateur: '<', valeur: 6, minimum: 1, maximum: 5 }];

test('la borne se dit avec son minimum et son maximum, échappée', () => {
  assert.equal(intervalleDeBorne(bornes[0]), 'de 1 à 5');
  const html = htmlDesBornes([{ ...bornes[0], caracteristique: '<b>x</b>' }]);
  assert.match(html, /de 1 à 5/);
  assert.doesNotMatch(html, /<b>x/);
  assert.equal((html.match(/<li /g) ?? []).length, 1);
  assert.doesNotMatch(html, /\(&lt; 6\)|\(< 6\)/);
});

test("l'éditeur a une ligne par caractéristique, préremplie par la borne", () => {
  const html = htmlEditeurDesBornes(carac, bornes);
  assert.equal((html.match(/<li /g) ?? []).length, carac.length);
  assert.match(html, /<option value="&lt;" selected>/);
  assert.match(html, /value="6"/);
});

test('seules les lignes changées donnent une opération', () => {
  const inchange = new Map([['c1', { operateur: '<', valeur: '6' }], ['c2', { operateur: '', valeur: '' }]]);
  assert.deepEqual(operationsDeBornes('r', bornes, inchange), []);
  const change = new Map([['c1', { operateur: '>', valeur: '3' }], ['c2', { operateur: '=', valeur: '4' }]]);
  assert.deepEqual(operationsDeBornes('r', bornes, change), [
    { op: 'bornes_de_race', race: 'r', caracteristique: 'c1', operateur: '>', valeur: 3 },
    { op: 'bornes_de_race', race: 'r', caracteristique: 'c2', operateur: '=', valeur: 4 },
  ]);
});

test('retirer une borne écrit un opérateur nul ; une valeur vidée vaut « aucune » (op nulle si la borne existait), sans borne antérieure rien', () => {
  const saisies = new Map([['c1', { operateur: '', valeur: '6' }], ['c2', { operateur: '<', valeur: '' }]]);
  assert.deepEqual(operationsDeBornes('r', bornes, saisies), [{ op: 'bornes_de_race', race: 'r', caracteristique: 'c1', operateur: null, valeur: null }]);
  const videe = new Map([['c1', { operateur: '<', valeur: '' }]]);
  assert.deepEqual(operationsDeBornes('r', bornes, videe), [{ op: 'bornes_de_race', race: 'r', caracteristique: 'c1', operateur: null, valeur: null }]);
});
