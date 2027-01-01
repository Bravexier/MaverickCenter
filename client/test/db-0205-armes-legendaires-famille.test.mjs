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

// arme_id est retirée par la 0207 (R525) : data/schema.sql ne la porte plus, la 0205 se juge suivie de la 0207
const MIGRATION_0207 = lire('migrations', '0207-armes-legendaires-sans-arme-de-base.sql');

function baseDAvant() {
  const db = base();
  db.exec('DROP INDEX objet_legendaire_bloc_famille');
  db.exec('ALTER TABLE objet_legendaire_bloc DROP COLUMN famille_id');
  db.exec("INSERT INTO objet_legendaire_bloc (page_id, rang) VALUES ('lore/objet-d-essai', 1)");
  return db;
}

test('0205 sur une base d’avant : un bloc déjà là reçoit deux colonnes vides ; avec la 0207, la structure de data/schema.sql', () => {
  const db = baseDAvant();
  db.exec(MIGRATION);
  assert.deepEqual({ ...db.prepare('SELECT famille_id, arme_id FROM objet_legendaire_bloc').get() }, { famille_id: null, arme_id: null });
  db.exec(MIGRATION_0207);
  assert.deepEqual(comparerLesSchemas(db, base()), []);
});

test('famille_id et arme_id : facultatives, sinon une famille et une arme de la base', () => {
  const db = baseDAvant();
  db.exec(MIGRATION);
  db.exec('PRAGMA foreign_keys = ON');
  for (const colonne of ['famille_id', 'arme_id']) assert.throws(() => db.exec(`UPDATE objet_legendaire_bloc SET ${colonne} = 'inconnu'`), /FOREIGN KEY|constraint/i, colonne);
});
