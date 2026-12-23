// Migration 0175 (R366 : une information à un seul endroit ; R373 : la phrase recopiée dans les constantes de règle est retirée ; B7 et E11 de la relecture du
// 2026-12-14) : `constante_equipement` est fondue dans `regle_constante`, dont la colonne `texte` part ; les écarts de prix périmés sont retirés. Le test joue la
// migration sur une structure d'avant bâtie ici (lignes d'essai, aucun contenu lu), puis éprouve la structure de data/schema.sql et les listes de retraits.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { COLONNES_DE_CONTENU_RETIREES, TABLES_DE_CONTENU_RETIREES, classeDeLaTable } from '../src/lib/tables-de-la-base.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0175-constantes-d-equipement-dans-les-regles.sql'), 'utf8');
const colonnes = (db, table) => db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => c.name);
const objets = (db) => new Set(db.prepare('SELECT name FROM sqlite_master').all().map((o) => o.name));

/** La structure d'avant la 0175, réduite à ce que la migration lit ou refait (les vues, vides : elle les retire puis les recrée). */
function baseAvant({ communes = false } = {}) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(`CREATE TABLE page (id TEXT PRIMARY KEY) STRICT;
    CREATE TABLE regle_constante (id TEXT NOT NULL PRIMARY KEY, valeur INTEGER NOT NULL, unite TEXT, nature TEXT NOT NULL CHECK (nature IN ('texte', 'formule')),
      texte TEXT NOT NULL, page_id TEXT REFERENCES page(id), origine TEXT NOT NULL CHECK (origine IN ('fiche', 'annexes')), source_ref TEXT NOT NULL, remarque TEXT,
      CHECK ((nature = 'texte') = (page_id IS NOT NULL))) STRICT;
    CREATE INDEX regle_constante_page ON regle_constante (page_id) WHERE page_id IS NOT NULL;
    CREATE TABLE constante_equipement (id TEXT NOT NULL PRIMARY KEY, valeur INTEGER NOT NULL, unite TEXT, texte TEXT NOT NULL, page_id TEXT NOT NULL REFERENCES page(id),
      origine TEXT NOT NULL CHECK (origine IN ('equipement', 'craft', 'docs_typees')), source_ref TEXT NOT NULL, remarque TEXT) STRICT;
    CREATE INDEX constante_equipement_page_fk ON constante_equipement (page_id);
    CREATE TABLE ressource (id TEXT PRIMARY KEY, prix_rf INTEGER) STRICT;
    CREATE TABLE ecart_source (id TEXT PRIMARY KEY, entite_table TEXT, entite_id TEXT, champ TEXT, nature TEXT) STRICT;
    CREATE TABLE modification (table_nom TEXT);
    CREATE TABLE historique_modification (table_nom TEXT);
    CREATE TABLE numero_donne (table_nom TEXT, colonne TEXT);
    CREATE VIEW v_arme AS SELECT 1 AS x; CREATE VIEW v_page_entite AS SELECT 1 AS x;
    CREATE VIEW v_personnage_controle AS SELECT 1 AS x; CREATE VIEW v_personnage_maitrise_arme AS SELECT 1 AS x;`);
  db.exec(`INSERT INTO page VALUES ('guide/a'), ('ressources/armes');
    INSERT INTO regle_constante VALUES ('sort.nm_max', 3, NULL, 'texte', 'phrase', 'guide/a', 'fiche', 'ref', 'note'), ('f.facteur', 2, NULL, 'formule', 'B2*2', NULL, 'fiche', 'ref', NULL);
    INSERT INTO constante_equipement VALUES ('${communes ? 'sort.nm_max' : 'arme.solidite_base'}', 2, 'crans', 'phrase', 'ressources/armes', 'equipement', 'ref2', NULL);
    INSERT INTO ressource VALUES ('r1', 800), ('r2', NULL);
    INSERT INTO ecart_source VALUES ('e1', 'materiau_arme', 'x', 'prix_brut', 'prix_incoherent'), ('e2', 'ressource', 'r1', 'prix_brut', 'prix_incoherent'),
      ('e3', 'ressource', 'r2', 'prix_brut', 'prix_incoherent'), ('e4', 'ressource', 'r1', 'nom', 'nom_different');
    INSERT INTO modification VALUES ('constante_equipement'), ('page');`);
  return db;
}

test('0175 : les constantes d’équipement passent dans regle_constante (valeur, unité, page, origine, source intactes), la phrase n’y est plus et la table disparaît', () => {
  const db = baseAvant();
  db.exec(MIGRATION);
  assert.equal(objets(db).has('constante_equipement'), false);
  assert.equal(objets(db).has('constante_equipement_page_fk'), false);
  assert.equal(colonnes(db, 'regle_constante').includes('texte'), false);
  const c = db.prepare("SELECT * FROM regle_constante WHERE id = 'arme.solidite_base'").get();
  assert.deepEqual({ ...c }, { id: 'arme.solidite_base', valeur: 2, unite: 'crans', nature: 'texte', page_id: 'ressources/armes', origine: 'equipement', source_ref: 'ref2', remarque: null });
  assert.deepEqual({ ...db.prepare("SELECT * FROM regle_constante WHERE id = 'sort.nm_max'").get() }, { id: 'sort.nm_max', valeur: 3, unite: null, nature: 'texte', page_id: 'guide/a', origine: 'fiche', source_ref: 'ref', remarque: 'note' });
  assert.equal(db.prepare('SELECT count(*) AS n FROM regle_constante').get().n, 3);
  assert.deepEqual(db.prepare("SELECT table_nom FROM modification ORDER BY table_nom").all().map((m) => m.table_nom), ['page', 'regle_constante']);
  // la table garde sa règle : le CHECK d'origine est élargi, une constante 'texte' a toujours sa page
  assert.throws(() => db.exec("INSERT INTO regle_constante VALUES ('x', 1, NULL, 'texte', NULL, 'equipement', 'r', NULL)"), /CHECK constraint failed/);
  assert.throws(() => db.exec("INSERT INTO regle_constante VALUES ('y', 1, NULL, 'formule', NULL, 'craft', 'r', NULL)"), /CHECK constraint failed/);
});

test('0175 : un identifiant commun aux deux tables arrête la migration', () => {
  assert.throws(() => baseAvant({ communes: true }).exec(MIGRATION), /CHECK constraint failed|UNIQUE constraint failed/);
});

test('0175 : les écarts de prix sans objet partent (colonne retirée, prix qui s’accorde), les autres restent', () => {
  const db = baseAvant();
  db.exec(MIGRATION);
  assert.deepEqual(db.prepare('SELECT id FROM ecart_source ORDER BY id').all().map((e) => e.id), ['e3', 'e4']);
});

test('0175 : la structure de data/schema.sql, la table retirée et la colonne retirée sont déclarées', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version >= 175, true);
  assert.equal(objets(db).has('constante_equipement'), false);
  assert.equal(colonnes(db, 'regle_constante').includes('texte'), false);
  assert.ok(TABLES_DE_CONTENU_RETIREES.includes('constante_equipement'));
  assert.ok(COLONNES_DE_CONTENU_RETIREES.regle_constante.includes('texte'));
  assert.equal(classeDeLaTable('constante_equipement'), null);   // plus de classe : rien ne l'écrit ni ne la recopie
  assert.equal(classeDeLaTable('regle_constante') !== null, true);
});
