// Migration 0205 (R524) : objet_legendaire_bloc.famille_id et arme_id. Lignes d'essai inventées sur la structure de data/schema.sql, aucun contenu lu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';

const lire = (...chemin) => readFileSync(join(trouverRacine(), 'data', ...chemin), 'utf8');
const SCHEMA = lire('schema.sql');
const MIGRATION = lire('migrations', '0205-armes-legendaires-famille.sql');

function base() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}

test('0205 sur une base d’avant : un bloc déjà là reçoit deux colonnes vides, même structure que data/schema.sql', () => {
  const avant = base();
  for (const index of ['objet_legendaire_bloc_famille', 'objet_legendaire_bloc_arme']) avant.exec(`DROP INDEX ${index}`);
  for (const colonne of ['famille_id', 'arme_id']) avant.exec(`ALTER TABLE objet_legendaire_bloc DROP COLUMN ${colonne}`);
  avant.exec("INSERT INTO objet_legendaire_bloc (page_id, rang) VALUES ('lore/objet-d-essai', 1)");
  avant.exec(MIGRATION);
  assert.deepEqual(comparerLesSchemas(avant, base()), []);
  assert.deepEqual({ ...avant.prepare('SELECT famille_id, arme_id FROM objet_legendaire_bloc').get() }, { famille_id: null, arme_id: null });
});

test('famille_id et arme_id : facultatives, sinon une famille et une arme de la base', () => {
  const db = base();
  db.exec("INSERT INTO objet_legendaire_bloc (page_id, rang) VALUES ('lore/objet-d-essai', 1)");
  db.exec('PRAGMA foreign_keys = ON');
  for (const colonne of ['famille_id', 'arme_id']) assert.throws(() => db.exec(`UPDATE objet_legendaire_bloc SET ${colonne} = 'inconnu'`), /FOREIGN KEY|constraint/i, colonne);
});
