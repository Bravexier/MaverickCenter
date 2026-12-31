// Migration 0204 : objet_legendaire.illustration, l'identifiant d'une image de la galerie. Objets d'essai inventés sur la structure de data/schema.sql,
// aucun contenu lu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';

const lire = (...chemin) => readFileSync(join(trouverRacine(), 'data', ...chemin), 'utf8');
const SCHEMA = lire('schema.sql');
const MIGRATION = lire('migrations', '0204-illustration-des-objets-legendaires.sql');

// Les clés étrangères restent éteintes : les pages d'essai ne sont pas créées.
function base() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}
const poser = (db, page_id, illustration) => db.prepare("INSERT INTO objet_legendaire (page_id, categorie, illustration) VALUES (?, 'arme', ?)").run(page_id, illustration);

test('0204 sur une base d’avant : un objet déjà là reçoit une colonne vide, même structure que data/schema.sql', () => {
  const avant = base();
  avant.exec('ALTER TABLE objet_legendaire DROP COLUMN illustration');
  avant.exec("INSERT INTO objet_legendaire (page_id, categorie) VALUES ('lore/objet-d-essai', 'arme')");
  avant.exec(MIGRATION);
  assert.deepEqual(comparerLesSchemas(avant, base()), []);
  assert.equal(avant.prepare('SELECT illustration FROM objet_legendaire').get().illustration, null);
});

test('objet_legendaire.illustration : facultative, sinon « illustration: » suivi d’une empreinte de 16 caractères', () => {
  const db = base();
  poser(db, 'lore/sans-dessin', null);
  poser(db, 'lore/avec-dessin', 'illustration:0123456789abcdef');
  const refusees = [
    '', 'illustration:', '0123456789abcdef', 'portrait:0123456789abcdef', 'illustration:0123456789abcde', 'illustration:0123456789abcdef0',
    'illustration:Z123456789abcdef', 'illustration:0123456789abcdeZ', 'illustration:0123456789ABCDEF',
  ];
  for (const [i, valeur] of refusees.entries()) assert.throws(() => poser(db, `lore/refus-${i}`, valeur), /CHECK/, valeur);
});
