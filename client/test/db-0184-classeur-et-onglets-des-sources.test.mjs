// Migration 0184 (chantier 15 de la correction de la base, constat A6 de la relecture du 2026-12-14) : les sources ne mêlent plus trois niveaux dans une table.
// Le fichier Google cité est une ligne de `classeur` (source.classeur_id), les onglets une ligne chacun de `source_onglet` ; genre, google_id, fichier et
// onglets ne sont plus dans `source`. La migration se rejoue sur une base remise dans sa forme d'avant (schéma 183), avec des lignes d'essai.
//   node --test test/db-0184-classeur-et-onglets-des-sources.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0184-classeur-et-onglets-des-sources.sql', import.meta.url), 'utf8');

const SOURCE_AVANT = `CREATE TABLE source (
  id TEXT NOT NULL PRIMARY KEY, nature TEXT NOT NULL CHECK (nature IN ('url', 'libelle')), texte TEXT NOT NULL UNIQUE,
  url TEXT CHECK ((nature = 'url') = (url IS NOT NULL)), genre TEXT CHECK (genre IN ('doc', 'sheet')), google_id TEXT, fichier TEXT,
  onglets TEXT CHECK (onglets IS NULL OR json_valid(onglets)), CHECK (google_id IS NULL OR genre IS NOT NULL)) STRICT`;

function baseAvant() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('DROP TABLE source_onglet; DROP TABLE source; DROP TABLE classeur');
  db.exec(SOURCE_AVANT);
  const s = db.prepare('INSERT INTO source (id, nature, texte, url, genre, google_id, fichier, onglets) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  s.run('google-sheet:AAA', 'url', 'https://docs.google.com/spreadsheets/d/AAA/edit', 'https://docs.google.com/spreadsheets/d/AAA/edit', 'sheet', 'AAA', null, null);
  s.run('ref:un', 'libelle', 'Google Sheet « Classeur un », onglet « Elfe »', null, 'sheet', null, 'Classeur un', '["Elfe"]');
  s.run('ref:deux', 'libelle', 'Google Sheet « Classeur un », onglets « Nain », « Orc »', null, 'sheet', null, 'Classeur un', '["Nain", "Orc"]');
  s.run('ref:doc', 'libelle', 'Google Doc « Document un »', null, 'doc', null, 'Classeur un', null);   // même titre, autre genre : un autre fichier
  s.run('ref:libre', 'libelle', 'Une provenance libre', null, null, null, null, null);
  return db;
}

test('0184 : un classeur par fichier cité, la source en garde la clé, les onglets passent chacun à leur ligne', () => {
  const db = baseAvant();
  db.exec(MIGRATION);
  const colonnes = db.prepare("SELECT name FROM pragma_table_info('source') ORDER BY cid").all().map((c) => c.name);
  assert.deepEqual(colonnes, ['id', 'nature', 'texte', 'url', 'classeur_id']);
  assert.equal(db.prepare('SELECT count(*) AS n FROM classeur').get().n, 3, 'un par adresse, un par couple genre-titre');
  const de = (id) => db.prepare('SELECT c.genre, c.google_id, c.titre FROM source s JOIN classeur c ON c.id = s.classeur_id WHERE s.id = ?').get(id);
  assert.deepEqual({ ...de('google-sheet:AAA') }, { genre: 'sheet', google_id: 'AAA', titre: null });
  assert.deepEqual({ ...de('ref:un') }, { genre: 'sheet', google_id: null, titre: 'Classeur un' });
  assert.equal(db.prepare("SELECT classeur_id FROM source WHERE id = 'ref:un'").get().classeur_id, db.prepare("SELECT classeur_id FROM source WHERE id = 'ref:deux'").get().classeur_id);
  assert.notEqual(de('ref:doc') && db.prepare("SELECT classeur_id FROM source WHERE id = 'ref:doc'").get().classeur_id, db.prepare("SELECT classeur_id FROM source WHERE id = 'ref:un'").get().classeur_id);
  assert.equal(db.prepare("SELECT classeur_id FROM source WHERE id = 'ref:libre'").get().classeur_id, null, 'sans fichier Google : pas de classeur');
  const onglets = (id) => db.prepare('SELECT onglet FROM source_onglet WHERE source_id = ? ORDER BY ordre').all(id).map((o) => o.onglet);
  assert.deepEqual([onglets('ref:un'), onglets('ref:deux'), onglets('ref:doc')], [['Elfe'], ['Nain', 'Orc'], []]);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('0184 : le schéma refuse un classeur qui dit à la fois son identifiant et son titre (l’appariement n’est pas déduit), ou aucun', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.throws(() => db.exec("INSERT INTO classeur (genre, google_id, titre) VALUES ('sheet', 'X', 'Titre')"), /CHECK/);
  assert.throws(() => db.exec("INSERT INTO classeur (genre) VALUES ('sheet')"), /CHECK/);
  db.exec("INSERT INTO classeur (genre, google_id) VALUES ('sheet', 'X')");
});
