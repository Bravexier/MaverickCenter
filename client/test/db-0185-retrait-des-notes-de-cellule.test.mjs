// Migration 0185 (chantier 15 de la correction de la base, constat A7 ; décision R370) : la table `note_cellule` est retirée, leur texte étant déjà dans les remarques.
//   node --test test/db-0185-retrait-des-notes-de-cellule.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { TABLES_DE_CONTENU_RETIREES, classeDeLaTable } from '../src/lib/tables-de-la-base.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0185-retrait-des-notes-de-cellule.sql', import.meta.url), 'utf8');

test('0185 : la table des notes de cellule n’est plus au schéma, la production l’atteste retirée, aucune ressource ne la sert', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'note_cellule' OR sql LIKE '%note_cellule%'").get().n, 0);
  assert.ok(TABLES_DE_CONTENU_RETIREES.includes('note_cellule'));
  assert.equal(classeDeLaTable('note_cellule'), null, 'plus classée parmi les tables de la base');
});

test('0185 : la migration ne retire que cette table, et aucune autre table n’en dépend', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('CREATE TABLE note_cellule (entite_table TEXT, entite_id TEXT, rang INTEGER, PRIMARY KEY (entite_table, entite_id, rang))');
  db.exec(MIGRATION);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'note_cellule'").get().n, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM pragma_foreign_key_list('ecart_source')").get().n, 1, 'le reste du schéma est intact');
});
