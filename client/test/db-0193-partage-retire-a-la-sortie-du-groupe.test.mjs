// Migration 0193 (décision R435) : le partage d'une fiche est retiré dès que son destinataire n'est plus membre d'aucun groupe du propriétaire.
//   node --test test/db-0193-partage-retire-a-la-sortie-du-groupe.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0193-partage-retire-a-la-sortie-du-groupe.sql', import.meta.url), 'utf8');
const NOMS = ['groupe_membre_partage_retire_maj', 'groupe_membre_partage_retire_sortie'];

/** Base minimale (les colonnes lues par la migration et les déclencheurs, clés étrangères actives pour la cascade). */
function base({ migration = true, schema = false } = {}) {
  const db = new DatabaseSync(':memory:');
  if (schema) { db.exec(SCHEMA); return db; }
  db.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE groupe (id TEXT PRIMARY KEY);
    CREATE TABLE personnage (id TEXT PRIMARY KEY, proprietaire_id TEXT);
    CREATE TABLE groupe_membre (groupe_id TEXT NOT NULL REFERENCES groupe(id) ON DELETE CASCADE, utilisateur_id TEXT NOT NULL, PRIMARY KEY (groupe_id, utilisateur_id));
    CREATE TABLE personnage_partage (personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE, utilisateur_id TEXT NOT NULL, PRIMARY KEY (personnage_id, utilisateur_id));
    INSERT INTO personnage VALUES ('p-a', 'u-a'), ('p-sans', NULL);`);
  if (migration) db.exec(MIGRATION);
  return db;
}
const membre = (db, g, u) => { db.prepare('INSERT OR IGNORE INTO groupe VALUES (?)').run(g); db.prepare('INSERT INTO groupe_membre VALUES (?, ?)').run(g, u); };
const partage = (db, p, u) => db.prepare('INSERT INTO personnage_partage VALUES (?, ?)').run(p, u);
const partages = (db) => db.prepare('SELECT personnage_id AS p, utilisateur_id AS u FROM personnage_partage ORDER BY 1, 2').all().map((l) => ({ ...l }));

function scenario() {
  const db = base();
  membre(db, 'g1', 'u-a'); membre(db, 'g1', 'u-b'); membre(db, 'g1', 'u-c');
  partage(db, 'p-a', 'u-b'); partage(db, 'p-a', 'u-c');
  return db;
}

test('0193 (R435) : le destinataire qui quitte le groupe perd le partage, les autres le gardent', () => {
  const db = scenario();
  db.prepare("DELETE FROM groupe_membre WHERE utilisateur_id = 'u-b'").run();
  assert.deepEqual(partages(db), [{ p: 'p-a', u: 'u-c' }]);
});

test('0193 (R435) : le propriétaire qui quitte le groupe retire ses partages', () => {
  const db = scenario();
  db.prepare("DELETE FROM groupe_membre WHERE utilisateur_id = 'u-a'").run();
  assert.deepEqual(partages(db), []);
});

test('0193 (R435) : la suppression du groupe (cascade vers groupe_membre) retire les partages', () => {
  const db = scenario();
  db.prepare("DELETE FROM groupe WHERE id = 'g1'").run();
  assert.deepEqual(partages(db), []);
});

test('0193 (R435) : un autre groupe commun garde le partage (u-b est aussi avec u-a dans g2 ; u-c n’y est pas)', () => {
  const cas = [
    ["DELETE FROM groupe_membre WHERE groupe_id = 'g1' AND utilisateur_id = 'u-b'", ['u-b', 'u-c']],
    ["DELETE FROM groupe_membre WHERE groupe_id = 'g1' AND utilisateur_id = 'u-a'", ['u-b']],
    ["DELETE FROM groupe WHERE id = 'g1'", ['u-b']],
  ];
  for (const [sql, attendus] of cas) {
    const db = scenario();
    membre(db, 'g2', 'u-a'); membre(db, 'g2', 'u-b');
    db.exec(sql);
    assert.deepEqual(partages(db).map((l) => l.u), attendus, sql);
  }
});

test('0193 (R435) : changer un membre de groupe retire le partage sans groupe commun', () => {
  const db = scenario();
  membre(db, 'g3', 'u-x');
  db.prepare("UPDATE groupe_membre SET groupe_id = 'g3' WHERE utilisateur_id = 'u-b'").run();
  assert.deepEqual(partages(db), [{ p: 'p-a', u: 'u-c' }]);
});

test('0193 : la fiche sans propriétaire (prétiré, détachée) garde ses partages', () => {
  const db = base();
  membre(db, 'g1', 'u-b'); partage(db, 'p-sans', 'u-b');
  db.prepare("DELETE FROM groupe_membre WHERE utilisateur_id = 'u-b'").run();
  assert.deepEqual(partages(db), [{ p: 'p-sans', u: 'u-b' }]);
});

test('0193 : la migration purge les partages déjà sans groupe commun et garde les autres', () => {
  const db = base({ migration: false });
  membre(db, 'g1', 'u-a'); membre(db, 'g1', 'u-b');
  partage(db, 'p-a', 'u-b'); partage(db, 'p-a', 'u-hors'); partage(db, 'p-sans', 'u-hors');
  db.exec(MIGRATION);
  assert.deepEqual(partages(db), [{ p: 'p-a', u: 'u-b' }, { p: 'p-sans', u: 'u-hors' }]);
});

test('0193 : le schéma porte les mêmes déclencheurs que la migration', () => {
  const lus = (db) => db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'groupe_membre_partage_retire%' ORDER BY name").all();
  const s = lus(base({ schema: true }));
  assert.deepEqual(s.map((t) => t.name), NOMS);
  assert.deepEqual(s, lus(base()));
});
