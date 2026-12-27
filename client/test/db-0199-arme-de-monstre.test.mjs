// Migration 0199 (décision R517) : la mention « arme de monstre » d'une arme, colonne arme.de_monstre. Lignes d'essai sur la structure de
// data/schema.sql, aucun contenu lu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';

const lire = (...chemin) => readFileSync(join(trouverRacine(), 'data', ...chemin), 'utf8');
const SCHEMA = lire('schema.sql');
const MIGRATION = lire('migrations', '0199-arme-de-monstre.sql');

/** Une arme d'essai ; les clés étrangères sont suspendues (seule la colonne ajoutée est jugée). */
function poserUneArme(db, id, extra = {}) {
  const o = {
    id, famille_id: 'f', type_id: 't', nom: id, nom_cle: id, nom_brut: id, categorie_brut: 'c', depart_possible: 0, ordre: 1,
    origine: 'equipement', source_ref: 'essai', ...extra,
  };
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO arme (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
}

test('R517, migration 0199 : les armes en place ne sont pas des armes de monstres, la structure est celle de data/schema.sql', () => {
  const avant = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  avant.exec(SCHEMA);
  avant.exec('ALTER TABLE arme DROP COLUMN de_monstre');
  poserUneArme(avant, 'en-place');
  avant.exec(MIGRATION);
  assert.equal(avant.prepare("SELECT de_monstre FROM arme WHERE id = 'en-place'").get().de_monstre, 0);
  const attendu = new DatabaseSync(':memory:');
  attendu.exec(SCHEMA);
  assert.deepEqual(comparerLesSchemas(attendu, avant), []);
});

test('R517 : de_monstre vaut 0 ou 1, jamais NULL, 0 par défaut', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  poserUneArme(db, 'ordinaire');
  poserUneArme(db, 'de-monstre', { de_monstre: 1 });
  assert.deepEqual(db.prepare('SELECT de_monstre FROM arme ORDER BY id DESC').all().map((l) => l.de_monstre), [0, 1]);
  assert.throws(() => poserUneArme(db, 'deux', { de_monstre: 2 }), /CHECK/);
  assert.throws(() => poserUneArme(db, 'vide', { de_monstre: null }), /NOT NULL/);
});
