// Les rubriques d'une carte rendues depuis les valeurs typées (R421 : R366 appliqué « prudemment » au bestiaire ; lib/monstre-rubriques-valeurs.mjs).
// Fonctionnement seulement : aucun texte de monstre figé. Les valeurs sont construites ; la concordance sur l'extrait se lit sur l'état d'import.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attributs, caracteristiques, FPVSIA, vitesse } from '../src/lib/monstre-champs.mjs';
import { chargerMonstres } from '../src/lib/bestiaire-db.mjs';
import { concorde, RUBRIQUES_DEPUIS_LES_VALEURS, rubriquesDepuisLesValeurs, texteDepuisLesValeurs } from '../src/lib/monstre-rubriques-valeurs.mjs';
import { baseDImport } from './aide-base-d-import.mjs';

const FPVSIA_VALEURS = (valeurs) => FPVSIA.map((id, k) => ({ caracteristique_id: id, valeur: valeurs[k] }));
const CARTE = { sante: 70, chakra: 0, barriere: 12, vitesse_sol: 4, vitesse_nage: 0, caracteristiques: FPVSIA_VALEURS([6, 4, 6, 2, 3, 6]) };

test('les trois rubriques de la décision R421, et aucune autre', () => {
  assert.deepEqual(Object.keys(RUBRIQUES_DEPUIS_LES_VALEURS).sort(), ['attributs', 'caracteristiques', 'vitesse']);
  for (const autre of ['defense', 'degats', 'resistance', 'sante', 'capacites']) assert.equal(texteDepuisLesValeurs(autre, CARTE), null, autre);
  assert.equal(texteDepuisLesValeurs('constructor', CARTE), null, 'un nom de propriété d’objet n’est pas une rubrique');
});

test('attributs : « Santé : N Chakra : N Barrière : N » depuis les trois valeurs ; une valeur manquante : texte', () => {
  const texte = texteDepuisLesValeurs('attributs', CARTE);
  assert.equal(texte, 'Santé : 70 Chakra : 0 Barrière : 12');
  assert.deepEqual(attributs(texte), { sante: 70, chakra: 0, barriere: 12 }, 'le texte se relit en les mêmes valeurs (aller-retour)');
  assert.equal(texteDepuisLesValeurs('attributs', { ...CARTE, chakra: null }), null);
  assert.equal(texteDepuisLesValeurs('attributs', { ...CARTE, sante: undefined }), null);
  assert.equal(texteDepuisLesValeurs('attributs', { ...CARTE, barriere: -1 }), null);
});

test('vitesse : « case » seulement pour 1, « cases » sinon (0 compris) ; aller-retour', () => {
  assert.equal(texteDepuisLesValeurs('vitesse', CARTE), '4 cases sol / 0 cases nage');
  assert.equal(texteDepuisLesValeurs('vitesse', { ...CARTE, vitesse_sol: 1, vitesse_nage: 1 }), '1 case sol / 1 case nage');
  for (const [sol, nage] of [[0, 0], [1, 5], [7, 1], [10, 10]]) {
    const texte = texteDepuisLesValeurs('vitesse', { ...CARTE, vitesse_sol: sol, vitesse_nage: nage });
    assert.deepEqual(vitesse(texte), { vitesse_sol: sol, vitesse_nage: nage }, texte);
  }
  assert.equal(texteDepuisLesValeurs('vitesse', { ...CARTE, vitesse_nage: null }), null);
});

test('caracteristiques : « F : 6 / P : 4 / V : 6 / S : 2 / I : 3 / A : 6 » dans l’ordre FPVSIA, quel que soit l’ordre des lignes', () => {
  const texte = texteDepuisLesValeurs('caracteristiques', CARTE);
  assert.equal(texte, 'F : 6 / P : 4 / V : 6 / S : 2 / I : 3 / A : 6');
  assert.deepEqual(caracteristiques(texte), CARTE.caracteristiques);
  assert.equal(texteDepuisLesValeurs('caracteristiques', { ...CARTE, caracteristiques: [...CARTE.caracteristiques].reverse() }), texte);
  // une carte aux valeurs par échelle n'a pas de ligne : texte ; cinq lignes seulement : texte
  assert.equal(texteDepuisLesValeurs('caracteristiques', { ...CARTE, caracteristiques: [] }), null);
  assert.equal(texteDepuisLesValeurs('caracteristiques', { ...CARTE, caracteristiques: CARTE.caracteristiques.slice(1) }), null);
  assert.equal(texteDepuisLesValeurs('caracteristiques', { ...CARTE, caracteristiques: undefined }), null);
});

test('concorde : le texte stocké est exactement celui des valeurs ; sans valeurs, jamais', () => {
  assert.equal(concorde('vitesse', '4 cases sol / 0 cases nage', CARTE), true);
  assert.equal(concorde('vitesse', '4 cases sol / 0 case nage', CARTE), false);
  assert.equal(concorde('attributs', 'Santé : 70 Chakra : 0 Barrière : 12 ', CARTE), false);
  assert.equal(concorde('attributs', 'EP 1 : 20', { ...CARTE, sante: null }), false);
  assert.equal(concorde('defense', '2 AP / 1 AM', CARTE), false);
});

test('rubriquesDepuisLesValeurs : la première rubrique de chaque clé est rendue, les autres, les cartes sans valeurs et l’entrée restent intactes', () => {
  const rubriques = [
    { rang: 1, rubrique: 'attributs', texte: 'ancien' },
    { rang: 2, rubrique: 'vitesse', texte: 'ancienne' },
    { rang: 3, rubrique: 'vitesse', texte: 'seconde' },
    { rang: 4, rubrique: 'defense', texte: 'inchangée' },
    { rang: 5, rubrique: 'caracteristiques', texte: 'F : 1' },
  ];
  const copie = structuredClone(rubriques);
  const rendues = rubriquesDepuisLesValeurs(rubriques, CARTE);
  assert.deepEqual(rendues.map((r) => r.texte), ['Santé : 70 Chakra : 0 Barrière : 12', '4 cases sol / 0 cases nage', 'seconde', 'inchangée', 'F : 6 / P : 4 / V : 6 / S : 2 / I : 3 / A : 6']);
  assert.deepEqual(rendues.map((r) => r.rang), [1, 2, 3, 4, 5]);
  assert.deepEqual(rubriques, copie, 'l’entrée n’est pas modifiée');
  // aucune valeur : tout reste du texte
  assert.deepEqual(rubriquesDepuisLesValeurs(rubriques, { sante: null, chakra: null, barriere: null, vitesse_sol: null, vitesse_nage: null, caracteristiques: [] }), rubriques);
});

test('sur l’état d’import : le texte rendu depuis les valeurs est le texte stocké, au caractère près, pour toute carte qui a ses valeurs (zéro écart, R421)', () => {
  const db = baseDImport();
  const cartes = db.prepare('SELECT * FROM monstre').all();
  const lignes = new Map(chargerMonstres(db).lignes.filter((l) => l.carte).map((l) => [l.id, l.carte]));
  let rendus = 0;
  for (const c of cartes) {
    const caracs = db.prepare('SELECT caracteristique_id, valeur FROM monstre_caracteristique WHERE monstre_id = ?').all(c.id);
    const stockees = db.prepare('SELECT rubrique, texte FROM monstre_rubrique WHERE monstre_id = ? ORDER BY rang').all(c.id);
    for (const rubrique of Object.keys(RUBRIQUES_DEPUIS_LES_VALEURS)) {
      const stocke = stockees.find((r) => r.rubrique === rubrique);
      const rendu = texteDepuisLesValeurs(rubrique, { ...c, caracteristiques: caracs });
      if (rendu === null || !stocke) continue;
      rendus += 1;
      assert.equal(rendu, stocke.texte, `${c.id} › ${rubrique}`);
      // la lecture (chargerMonstres) sert ce même texte
      assert.equal(lignes.get(c.id).rubriques.find((r) => r.rubrique === rubrique).texte, stocke.texte, `${c.id} › ${rubrique} (lecture)`);
    }
  }
  assert.ok(rendus > 0, 'au moins une rubrique rendue depuis ses valeurs');
});
