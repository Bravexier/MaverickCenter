// Gains de niveau de la fiche (R73) : le détail des dés bonus, montré dans l'infobulle de « Dé bonus en Santé et / ou Chakra ».
//   node --test test/fiche-des-bonus.test.mjs
// Les textes et bornes sont des valeurs d'essai : ceux du jeu viennent de la base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { detailDesDesBonus } from '../src/lib/fiche-moteur.mjs';

const de = (niveau, texte = 'dé A', min = 1, max = 8) => ({ niveau, texte, min, max });

test('sans dé atteint : aucun détail', () => {
  assert.equal(detailDesDesBonus([]), '');
});

test('les niveaux d’un même dé se regroupent, avec son texte et ses bornes', () => {
  const t = detailDesDesBonus([de(5), de(10), de(15)]);
  assert.equal(t.split('\n').length, 1);
  for (const bout of ['5, 10 et 15', '(dé A)', 'de 1 à 8']) assert.ok(t.includes(bout), bout);
});

test('un dé différent a sa ligne ; une valeur fixe se dit sans intervalle ; un texte vide n’ouvre pas de parenthèse', () => {
  const lignes = detailDesDesBonus([de(5), de(10, '', 3, 3)]).split('\n');
  assert.equal(lignes.length, 2);
  assert.ok(lignes[1].includes('10') && lignes[1].includes(' 3 ') && !lignes[1].includes('(') && !lignes[1].includes(' à 3'));
});
