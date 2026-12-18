// Migration 0171 (R366 : une information à un seul endroit ; D7 de la relecture du 2026-12-14) : `lieu(id, nom)` est le vocabulaire des lieux de rencontre,
// `monstre_espece_lieu` le cite par `lieu_id` et ne garde l'écriture d'origine (`lieu_ecriture`) que si elle diffère du nom. Le lieu « ??? » (R389) reste accepté.
// Le test joue la migration sur une structure d'avant bâtie ici (lignes d'essai, aucun contenu lu), puis éprouve la structure de data/schema.sql.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { lireHistorique } from '../src/lib/historique-site.mjs';
import { COLONNES_DE_CONTENU_RETIREES, TABLES_DE_REGLES } from '../src/lib/tables-de-la-base.mjs';
import { HORS_RESSOURCE } from '../src/lib/ressources/bestiaire.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0171-lieux-du-bestiaire-en-table.sql'), 'utf8');
const lignes = (db, sql, ...a) => db.prepare(sql).all(...a).map((r) => ({ ...r }));

/** La structure d'avant la 0171, réduite à ce que la migration lit ou refait. */
function baseAvant(lieuxEssai) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(`CREATE TABLE famille (id TEXT PRIMARY KEY) STRICT;
    CREATE TABLE monstre_espece (id TEXT PRIMARY KEY) STRICT;
    CREATE TABLE monstre_espece_lieu (espece_id TEXT NOT NULL, rang INTEGER NOT NULL, lieu TEXT NOT NULL, lieu_cle TEXT NOT NULL, origine TEXT NOT NULL, source_ref TEXT NOT NULL,
      PRIMARY KEY (espece_id, rang)) STRICT, WITHOUT ROWID;
    CREATE INDEX monstre_espece_lieu_cle ON monstre_espece_lieu (lieu_cle);`);
  const ajout = db.prepare("INSERT INTO monstre_espece_lieu VALUES (?, ?, ?, ?, 'monstres', 'essai')");
  for (const [espece, rang, lieu, cle] of lieuxEssai) ajout.run(espece, rang, lieu, cle);
  return db;
}

test('0171 : un lieu par clé (l’écriture la plus fréquente pour nom), l’écriture d’origine à part seulement si elle diffère, « ??? » sans lieu, rien de perdu', () => {
  const db = baseAvant([['e1', 1, 'Champs', 'champs'], ['e2', 1, 'champs', 'champs'], ['e3', 1, 'Champs', 'champs'], ['e1', 2, 'Ruines', 'ruines'], ['e2', 2, '???', ''],
    ['e3', 2, 'ici et là', 'ici-et-la'], ['e4', 1, 'Ici et là', 'ici-et-la']]);
  const avant = lignes(db, 'SELECT espece_id, rang, lieu FROM monstre_espece_lieu ORDER BY espece_id, rang');
  db.exec(MIGRATION);
  assert.deepEqual(lignes(db, 'SELECT id, nom FROM lieu ORDER BY id'), [{ id: 'champs', nom: 'Champs' }, { id: 'ici-et-la', nom: 'Ici et là' }, { id: 'ruines', nom: 'Ruines' }]);
  assert.deepEqual(lignes(db, 'SELECT espece_id, rang, lieu_id, lieu_ecriture FROM monstre_espece_lieu ORDER BY espece_id, rang'), [
    { espece_id: 'e1', rang: 1, lieu_id: 'champs', lieu_ecriture: null }, { espece_id: 'e1', rang: 2, lieu_id: 'ruines', lieu_ecriture: null },
    { espece_id: 'e2', rang: 1, lieu_id: 'champs', lieu_ecriture: 'champs' }, { espece_id: 'e2', rang: 2, lieu_id: null, lieu_ecriture: '???' },
    { espece_id: 'e3', rang: 1, lieu_id: 'champs', lieu_ecriture: null }, { espece_id: 'e3', rang: 2, lieu_id: 'ici-et-la', lieu_ecriture: 'ici et là' },
    { espece_id: 'e4', rang: 1, lieu_id: 'ici-et-la', lieu_ecriture: null },
  ]);
  const apres = lignes(db, `SELECT l.espece_id, l.rang, coalesce(l.lieu_ecriture, v.nom) AS lieu FROM monstre_espece_lieu l LEFT JOIN lieu v ON v.id = l.lieu_id ORDER BY l.espece_id, l.rang`);
  assert.deepEqual(apres, avant, 'chaque écriture d’origine se retrouve');
  assert.deepEqual(lignes(db, "SELECT name FROM pragma_table_info('monstre_espece_lieu')").map((c) => c.name), ['espece_id', 'rang', 'lieu_id', 'lieu_ecriture', 'origine', 'source_ref']);
});

test('0171 : une clé hors forme arrête la migration', () => {
  const db = baseAvant([['e1', 1, 'Forêt-', 'foret-']]);
  assert.throws(() => db.exec(MIGRATION), /CHECK constraint failed/);
});

test('0171 : la structure de data/schema.sql (lieu, lieu_id, lieu_ecriture) ; R389 : « ??? » n’est refusé par aucune contrainte, une ligne sans rien à citer l’est', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.equal(lignes(db, 'PRAGMA user_version')[0].user_version >= 171, true);
  assert.deepEqual(lignes(db, "SELECT name FROM pragma_table_info('monstre_espece_lieu')").map((c) => c.name), ['espece_id', 'rang', 'lieu_id', 'lieu_ecriture', 'origine', 'source_ref']);
  db.exec('PRAGMA foreign_keys = OFF');
  const ajout = db.prepare("INSERT INTO monstre_espece_lieu (espece_id, rang, lieu_id, lieu_ecriture, origine, source_ref) VALUES ('e', ?, ?, ?, 'monstres', 'essai')");
  assert.doesNotThrow(() => ajout.run(1, null, '???'));
  assert.throws(() => ajout.run(2, null, null), /CHECK constraint failed/);
  assert.throws(() => ajout.run(3, 'a', ''), /CHECK constraint failed/);
  assert.throws(() => db.prepare("INSERT INTO lieu (id, nom) VALUES ('', 'x')").run(), /CHECK constraint failed/);
  db.prepare("INSERT INTO lieu (id, nom) VALUES ('ruines', 'Ruines')").run();
  assert.throws(() => db.prepare("INSERT INTO lieu (id, nom) VALUES ('ruines-2', 'Ruines')").run(), /UNIQUE/);
});

test('0171 : la table lieu est une table de contenu, hors ressource (jamais écrite par une route), et ses anciennes colonnes sont des colonnes retirées', () => {
  assert.ok(TABLES_DE_REGLES.includes('lieu'));
  assert.ok(Object.hasOwn(HORS_RESSOURCE, 'lieu'));
  assert.deepEqual([...COLONNES_DE_CONTENU_RETIREES.monstre_espece_lieu], ['lieu', 'lieu_cle']);
});

test('traces d’avant la 0170 (historique-site) : type_brut et alignement_brut d’une espèce se lisent sur les vocabulaires, jamais ôtés', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  db.exec("INSERT INTO monstre_type (id, nom) VALUES ('vermine', 'Vermine')");
  const trace = db.prepare("INSERT INTO historique_modification (lot_id, rang, fait_le, resume, table_nom, cle, operation, avant, apres) VALUES (?, 1, '2026-01-01T00:00:00Z', 'essai', 'monstre_espece', '{\"id\":\"e\"}', 'modifier', ?, ?)");
  trace.run('l1', '{"type_brut":"Vermine"}', '{"type_brut":"VERMINE","alignement_brut":null}');
  const [t] = lireHistorique(db);
  assert.deepEqual(t.avant, { type_id: 'vermine', type_ecriture: null });
  assert.deepEqual(t.apres, { type_id: 'vermine', type_ecriture: 'VERMINE', alignement_id: null, alignement_ecriture: null });
});
