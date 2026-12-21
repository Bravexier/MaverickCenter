// Migration data/migrations/0127-nature-des-traces.sql (chantier « la base du site de dev devient la source de vérité », R274, R275 ; lot 6,
// garde-fou 11 : « Chaque trace porte sa nature ») : modification_lot et historique_modification gagnent `nature` (saisie, source, decision,
// migration, code ; 'saisie' par défaut) et `decision` (le numéro « R… » de la décision, présent si et seulement si nature = 'decision').
// Les contraintes se vérifient sur une base neuve en mémoire (data/schema.sql), jamais sur la base ; la migration se rejoue sur des tables
// remises dans leur forme d'avant (les deux colonnes retirées), avec une ligne d'avant.
//   node --test test/db-0127-nature-des-traces.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { rejouerLaMigration } from './aide-migration-rejouee.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
// depuis la migration 0180 l'en-tête d'un lot de l'historique est historique_lot (nature et decision n'ont plus quitté la ligne de historique_modification que pour elle)
const TABLES = ['modification_lot', 'historique_lot'];
/** Les deux colonnes `nature`, `decision` d'une table, dans l'ordre où la 0127 les a ajoutées : en dernier, sauf `version` qui clôt historique_lot (0180). */
const colonnesDeNature = (colonnes) => ['nature', 'decision'].map((nom) => colonnes.find((c) => c.name === nom)); // par nom : modification_lot porte `auteur_nom` après elles (0192)
const NATURES = ['saisie', 'source', 'decision', 'migration', 'code'];
const FAIT_LE = '2026-11-14T10:00:00Z';

function baseNeuve() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return db;
}

/** Pose une trace de chaque table ; `nature` absente : la colonne prend sa valeur par défaut. */
function poser(db, table, { nature, decision = null } = {}) {
  const avecNature = nature === undefined ? '' : ', nature';
  const valeurNature = nature === undefined ? '' : ', ?';
  const params = nature === undefined ? [decision] : [decision, nature];
  if (table === 'modification_lot') {
    db.prepare(`INSERT INTO modification_lot (id, fait_le, resume, decision${avecNature}) VALUES ('lot-essai', '${FAIT_LE}', 'essai', ?${valeurNature})`).run(...params);
  } else {
    db.prepare(`INSERT INTO historique_lot (lot_id, fait_le, resume, decision${avecNature}) VALUES ('lot-essai', '${FAIT_LE}', 'essai', ?${valeurNature})`).run(...params);
  }
}

test('structure (data/schema.sql) : nature puis decision, en dernier (avant version pour historique_lot), dans les deux tables', () => {
  const db = baseNeuve();
  try {
    for (const table of TABLES) {
      const colonnes = db.prepare(`PRAGMA table_info(${table})`).all();
      const [nature, decision] = colonnesDeNature(colonnes);
      assert.deepEqual([nature.name, nature.type, nature.notnull, nature.dflt_value], ['nature', 'TEXT', 1, "'saisie'"], table);
      assert.deepEqual([decision.name, decision.type, decision.notnull, decision.dflt_value], ['decision', 'TEXT', 0, null], table);
    }
  } finally {
    db.close();
  }
});

test('contrainte (base neuve) : une des cinq natures, saisie par défaut ; le numéro « R… » si et seulement si decision (R275)', () => {
  const db = baseNeuve();
  try {
    for (const table of TABLES) {
      const vider = () => db.exec(`DELETE FROM ${table}`);
      poser(db, table);
      assert.deepEqual({ ...db.prepare(`SELECT nature, decision FROM ${table}`).get() }, { nature: 'saisie', decision: null }, table);
      vider();
      for (const nature of NATURES.filter((n) => n !== 'decision')) {
        assert.doesNotThrow(() => poser(db, table, { nature }), `${table} ${nature}`);
        vider();
        assert.throws(() => poser(db, table, { nature, decision: 'R275' }), /CHECK/, `${table} ${nature} avec un numéro`);
      }
      for (const decision of ['R1', 'R275', 'R1000']) {
        assert.doesNotThrow(() => poser(db, table, { nature: 'decision', decision }), `${table} ${decision}`);
        vider();
      }
      for (const decision of [null, '', 'R', '275', 'r275', 'R27a', 'R 275', 'R275 ', 'R275(2)', 'RR275']) {
        assert.throws(() => poser(db, table, { nature: 'decision', decision }), /CHECK/, `${table} ${JSON.stringify(decision)}`);
      }
      for (const nature of ['', 'Saisie', 'décision', 'import', 'site']) {
        assert.throws(() => poser(db, table, { nature }), /CHECK/, `${table} ${JSON.stringify(nature)}`);
      }
      assert.throws(() => poser(db, table, { nature: null }), /NOT NULL/, `${table} nature NULL`);
    }
  } finally {
    db.close();
  }
});

test('migration rejouée : les traces d’avant valent « saisie », sans numéro ; modification_lot reprend la forme de data/schema.sql', () => {
  const db = baseNeuve();
  try {
    const attendu = db.prepare('PRAGMA table_xinfo(modification_lot)').all().map((c) => ({ ...c }));
    // forme d'avant la 0127 : decision d'abord (sa contrainte lit nature)
    // `auteur_nom` (0192, postérieure) et ses déclencheurs sont retirés avec elles, puis remis après le rejeu : la forme comparée est celle du schéma
    db.exec('DROP TRIGGER modification_lot_auteur_nom_ajout; DROP TRIGGER utilisateur_garde_le_nom_des_lots; ALTER TABLE modification_lot DROP COLUMN auteur_nom');
    db.exec('ALTER TABLE modification_lot DROP COLUMN decision; ALTER TABLE modification_lot DROP COLUMN nature');
    // l'historique d'alors : un lot par ligne, sans nature (la 0180 en a fait historique_lot + historique_modification)
    db.exec(`DROP TABLE historique_modification; DROP TABLE historique_lot;
      CREATE TABLE historique_modification (lot_id TEXT NOT NULL, rang INTEGER NOT NULL, fait_le TEXT NOT NULL, resume TEXT NOT NULL, version TEXT, table_nom TEXT NOT NULL,
        cle TEXT NOT NULL, operation TEXT NOT NULL, avant TEXT, apres TEXT, PRIMARY KEY (lot_id, rang)) STRICT`);
    db.prepare(`INSERT INTO modification_lot (id, fait_le, resume) VALUES ('lot-avant', '${FAIT_LE}', 'avant')`).run();
    db.prepare(`INSERT INTO historique_modification (lot_id, rang, fait_le, resume, table_nom, cle, operation, avant, apres)
      VALUES ('lot-avant', 1, '${FAIT_LE}', 'avant', 'page', '{"id":"x"}', 'modifier', '{}', '{}')`).run();
    db.exec('BEGIN');
    rejouerLaMigration(db, '0127-nature-des-traces.sql');
    db.exec('COMMIT');
    db.exec('ALTER TABLE modification_lot ADD COLUMN auteur_nom TEXT CHECK (auteur_nom IS NULL OR length(auteur_nom) > 0)');
    assert.deepEqual(db.prepare('PRAGMA table_xinfo(modification_lot)').all().map((c) => ({ ...c })), attendu, 'modification_lot');
    for (const table of ['modification_lot', 'historique_modification']) {
      assert.deepEqual(db.prepare(`SELECT nature, decision FROM ${table}`).all().map((r) => ({ ...r })), [{ nature: 'saisie', decision: null }], table);
      assert.throws(() => db.prepare(`UPDATE ${table} SET nature = 'decision'`).run(), /CHECK/, `${table} : decision sans numéro`);
    }
  } finally {
    db.close();
  }
});
