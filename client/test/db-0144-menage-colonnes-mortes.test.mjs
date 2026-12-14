// Migration 0144 (chantier 1 de la correction de la base, 2026-12-14) : retrait de dieu.dans_liste_magie, de la table magie_role,
// d'invocation.tableau_titre et tableau_sort_id, de classe.chose_a_savoir_lien. Structure seule : aucune valeur n'est écrite ni déplacée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { trouverRacine } from '../src/lib/donnees.mjs';

const racine = trouverRacine();
const MIGRATION = readFileSync(join(racine, 'data', 'migrations', '0144-menage-colonnes-mortes.sql'), 'utf8');
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');
const COLONNES = { dieu: ['dans_liste_magie'], invocation: ['tableau_titre', 'tableau_sort_id'], classe: ['chose_a_savoir_lien'] };

const instructions = MIGRATION.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);

test('0144 : la migration ne fait que des DROP (index, table, colonne), tableau_sort_id avant tableau_titre', () => {
  assert.ok(instructions.every((i) => /^(DROP (INDEX|TABLE) \w+|ALTER TABLE \w+ DROP COLUMN \w+)$/.test(i)), 'une instruction n\'est pas un DROP simple');
  const i = (texte) => instructions.indexOf(texte);
  assert.ok(i('ALTER TABLE invocation DROP COLUMN tableau_sort_id') < i('ALTER TABLE invocation DROP COLUMN tableau_titre'), 'le CHECK de tableau_sort_id lit tableau_titre');
  assert.ok(i('DROP INDEX invocation_tableau_sort') < i('ALTER TABLE invocation DROP COLUMN tableau_sort_id'));
  assert.ok(i('DROP INDEX magie_role_role') < i('DROP TABLE magie_role'));
});

test('0144 : rejouée sur les anciennes définitions, elle retire ces objets et garde les autres colonnes et leurs valeurs', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`PRAGMA foreign_keys = ON;
      CREATE TABLE sort (id TEXT PRIMARY KEY) STRICT; INSERT INTO sort VALUES ('s');
      CREATE TABLE magie (id TEXT PRIMARY KEY) STRICT; INSERT INTO magie VALUES ('m');
      CREATE TABLE magie_role (magie_id TEXT NOT NULL REFERENCES magie(id), rang INTEGER NOT NULL, role TEXT NOT NULL, PRIMARY KEY (magie_id, rang)) STRICT, WITHOUT ROWID;
      CREATE INDEX magie_role_role ON magie_role (role);
      CREATE TABLE dieu (id TEXT PRIMARY KEY, nom TEXT NOT NULL, dans_liste_magie INTEGER NOT NULL CHECK (dans_liste_magie IN (0, 1))) STRICT;
      INSERT INTO dieu VALUES ('d', 'Dieu', 1);
      CREATE TABLE classe (id TEXT PRIMARY KEY, nom TEXT NOT NULL, chose_a_savoir_lien TEXT, description TEXT) STRICT;
      INSERT INTO classe VALUES ('c', 'Classe', NULL, 'texte');
      CREATE TABLE invocation (id TEXT PRIMARY KEY, nom TEXT NOT NULL, sort_id TEXT REFERENCES sort(id), tableau_titre TEXT, remarque TEXT,
        tableau_sort_id TEXT REFERENCES sort(id) CHECK (tableau_sort_id IS NULL OR tableau_titre IS NOT NULL)) STRICT;
      CREATE INDEX invocation_sort ON invocation (sort_id) WHERE sort_id IS NOT NULL;
      CREATE INDEX invocation_tableau_sort ON invocation (tableau_sort_id) WHERE tableau_sort_id IS NOT NULL;
      INSERT INTO invocation (id, nom, sort_id) VALUES ('i', 'Invocation', 's');`);
    db.exec(MIGRATION);
    const objets = db.prepare('SELECT name FROM sqlite_master').all().map((o) => o.name);
    for (const nom of ['magie_role', 'magie_role_role', 'invocation_tableau_sort']) assert.ok(!objets.includes(nom), `${nom} reste`);
    assert.ok(objets.includes('invocation_sort'), 'l\'index des sorts d\'invocation reste');
    for (const [table, colonnes] of Object.entries(COLONNES)) {
      const presentes = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
      for (const c of colonnes) assert.ok(!presentes.includes(c), `${table}.${c} reste`);
    }
    assert.deepEqual(db.prepare('SELECT id, nom, sort_id, remarque FROM invocation').all().map((r) => ({ ...r })), [{ id: 'i', nom: 'Invocation', sort_id: 's', remarque: null }]);
    assert.equal(db.prepare('SELECT description FROM classe').get().description, 'texte');
    assert.equal(db.prepare('SELECT nom FROM dieu').get().nom, 'Dieu');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('0144 : data/schema.sql ne porte plus ces objets ni leur nom, et la version du schéma a monté', () => {
  const schema = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    schema.exec(SCHEMA);
    const objets = new Set(schema.prepare('SELECT name FROM sqlite_master').all().map((o) => o.name));
    for (const nom of ['magie_role', 'magie_role_role', 'invocation_tableau_sort']) assert.ok(!objets.has(nom), `${nom} reste dans le schéma`);
    for (const [table, colonnes] of Object.entries(COLONNES)) {
      const presentes = schema.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
      assert.ok(presentes.length > 3, `${table} a disparu`);
      for (const c of colonnes) assert.ok(!presentes.includes(c), `${table}.${c} reste dans le schéma`);
    }
    for (const mot of ['magie_role', 'dans_liste_magie', 'tableau_sort_id', 'chose_a_savoir_lien']) assert.ok(!SCHEMA.includes(mot), `${mot} est encore cité dans data/schema.sql`);
    assert.ok(schema.prepare('PRAGMA user_version').get().user_version >= 144);
    assert.ok(objets.has('magie_resistance') && objets.has('invocation'), 'les tables voisines restent');
  } finally {
    schema.close();
  }
});
