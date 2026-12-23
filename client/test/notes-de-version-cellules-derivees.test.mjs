// Migration 0166 : la note de version lit les cases du tableau des dons rendues (vue), pas seulement stockées ; sans la vue (base d'avant), la table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { lireTables } from '../serveur/notes-de-version.mjs';

const base = (avecVue) => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE race_don_tableau_cellule (race_id TEXT, ligne INTEGER, colonne INTEGER, valeur TEXT)');
  db.exec("INSERT INTO race_don_tableau_cellule VALUES ('r', 1, 3, 'stockee')");
  if (avecVue) {
    db.exec(`CREATE VIEW v_race_don_tableau_cellule (race_id, ligne, colonne, valeur, derivee) AS
      SELECT race_id, ligne, colonne, valeur, 0 FROM race_don_tableau_cellule UNION ALL SELECT 'r', 1, 1, 'rendue', 1`);
  }
  return db;
};

test('0166 : une case rendue par la vue est lue par la note de version', () => {
  const t = lireTables(base(true), ['race_don_tableau_cellule']).tables.race_don_tableau_cellule;
  assert.deepEqual(t.map((c) => [c.colonne, c.valeur]), [[1, 'rendue'], [3, 'stockee']]);
});

test('0166 : sans la vue, la table stockée est lue telle quelle', () => {
  const t = lireTables(base(false), ['race_don_tableau_cellule']).tables.race_don_tableau_cellule;
  assert.deepEqual(t.map((c) => c.colonne), [3]);
});
