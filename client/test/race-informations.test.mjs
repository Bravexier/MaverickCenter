// Tailles et poids de l'encart « Informations générales » (R521 ; lib/race-informations.mjs) : écriture de chaque combinaison, éditeur et opérations.
// Valeurs d'essai inventées.
//   node --test test/race-informations.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { htmlDeMesure, htmlEditeurDesMensurations, operationsDeMensurations, tailleEcrite, texteDeMesure } from '../src/lib/race-informations.mjs';
import { COLONNES_DE_MENSURATION, MESURES } from '../src/lib/race-mensurations.mjs';

const [taille, poids] = MESURES;
const ligne = (sexe, valeurs = {}) => ({ sexe, ...Object.fromEntries(COLONNES_DE_MENSURATION.map((c) => [c, null])), ...valeurs });
const dit = (mesure, [min, moy, max]) => texteDeMesure(ligne('commun', Object.fromEntries(mesure.colonnes.map((c, i) => [c, [min, moy, max][i]]))), mesure);

test('une taille s’écrit en mètres à partir d’un mètre', () => {
  assert.deepEqual([80, 100, 105, 130, 200].map(tailleEcrite), ['80 cm', '1m00', '1m05', '1m30', '2m00']);
});

test('chaque combinaison de minimum, moyenne et maximum a son écriture', () => {
  assert.equal(dit(taille, [null, null, null]), '');
  assert.equal(dit(taille, [130, null, 160]), '1m30 à 1m60');
  assert.equal(dit(taille, [130, null, null]), 'à partir de 1m30');
  assert.equal(dit(taille, [null, null, 160]), 'jusqu’à 1m60');
  assert.equal(dit(taille, [null, 145, null]), '1m45 en moyenne');
  assert.equal(dit(taille, [130, 145, 160]), '1m30 à 1m60, 1m45 en moyenne');
  assert.equal(dit(taille, [130, 145, null]), 'à partir de 1m30, 1m45 en moyenne');
  assert.equal(dit(taille, [null, 145, 160]), 'jusqu’à 1m60, 1m45 en moyenne');
  assert.equal(dit(taille, [150, null, 150]), '1m50');
  assert.equal(dit(poids, [40, null, 60]), '40 à 60 kg');
  assert.equal(dit(poids, [null, 50, null]), '50 kg en moyenne');
});

test('le public n’est tu que pour une mesure commune seule', () => {
  const texte = (html) => html.replace(/<\/span><span class="race-infos__mesure">/g, ' | ').replace(/<[^>]+>/g, '');
  const lignes = [ligne('commun', { taille_moy_cm: 170 }), ligne('F', { poids_moy_kg: 90 }), ligne('M', { poids_moy_kg: 110 })];
  assert.equal(texte(htmlDeMesure(lignes, taille)), '1m70 en moyenne');
  assert.equal(texte(htmlDeMesure(lignes, poids)), 'Femelle : 90 kg en moyenne | Mâle : 110 kg en moyenne');
  assert.equal(texte(htmlDeMesure([ligne('commun', { poids_moy_kg: 50 }), lignes[2]], poids)), 'Commun : 50 kg en moyenne | Mâle : 110 kg en moyenne');
  assert.equal(texte(htmlDeMesure([lignes[2]], poids)), 'Mâle : 110 kg en moyenne');
  assert.equal(htmlDeMesure([lignes[1]], taille), '');
  assert.equal(htmlDeMesure([], poids), '');
});

test('l’éditeur a six saisies par public, préremplies', () => {
  const html = htmlEditeurDesMensurations([ligne('M', { taille_min_cm: 150 })]);
  assert.equal(html.match(/<input /g).length, 3 * COLONNES_DE_MENSURATION.length);
  assert.match(html, /data-sexe="M"[\s\S]*data-colonne="taille_min_cm" value="150"/);
});

test('seuls les publics et les colonnes changés partent ; une case vidée part à null', () => {
  const avant = [ligne('commun', { taille_min_cm: 130, poids_moy_kg: 50 })];
  const saisie = (valeurs = {}) => Object.fromEntries(COLONNES_DE_MENSURATION.map((c) => [c, valeurs[c] ?? '']));
  const saisies = new Map([['commun', saisie({ taille_min_cm: '130', poids_moy_kg: '50' })], ['F', saisie()], ['M', saisie()]]);
  assert.deepEqual(operationsDeMensurations('races/essai', avant, saisies), []);
  saisies.set('commun', saisie({ taille_min_cm: '135' }));
  saisies.set('M', saisie({ poids_max_kg: '90' }));
  assert.deepEqual(operationsDeMensurations('races/essai', avant, saisies), [
    { op: 'mensurations_de_race', race: 'races/essai', sexe: 'commun', taille_min_cm: 135, poids_moy_kg: null },
    { op: 'mensurations_de_race', race: 'races/essai', sexe: 'M', poids_max_kg: 90 },
  ]);
});
