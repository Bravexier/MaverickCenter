// Migration 0149 (chantier 3 de la correction de la base, 2026-12-14 : constat F9 de la relecture du 2026-12-14) : un lot de livraison n'a qu'une note de version
// réelle. Index UNIQUE partiel note_version_livraison (lot) WHERE livraison_id IS NOT NULL AND exemple = 0 ; structure seule, aucune valeur écrite.
// Les lectures de serveur/paquet.mjs (« WHERE livraison_id = ? AND exemple = 0 ») s'y appuient. Les notes sans lot et les notes d'exemple (exemple = 1) ne sont pas concernées.
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { createHash } from 'node:crypto';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = trouverRacine();
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');
const NOM = '0149-garde-fou-lot-des-notes.sql';
const MIGRATION = readFileSync(join(racine, 'data', 'migrations', NOM), 'utf8');
const LECTURE = 'SELECT version FROM note_version WHERE livraison_id = ? AND exemple = 0';

const schemaVide = () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return db;
};
const plan = (db, sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((l) => l.detail);
let n = 0;
/** Une note : version libre (X.Y), lot et exemple au choix. */
const note = (db, lot, exemple = 0) => db.prepare("INSERT INTO note_version (version, publiee_le, depuis, texte, livraison_id, exemple) VALUES (?, '2026-12-14', NULL, NULL, ?, ?)")
  .run(`9${++n}.0`, lot, exemple);

test('0149 : data/schema.sql porte l\'index UNIQUE partiel note_version_livraison (lot) WHERE livraison_id IS NOT NULL AND exemple = 0, et user_version 149 ou plus', () => {
  const db = schemaVide();
  try {
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 149);
    const i = db.prepare("PRAGMA index_list(note_version)").all().find((x) => x.name === 'note_version_livraison');
    assert.equal(i?.unique, 1, 'unique');
    assert.equal(i?.partial, 1, 'partiel');
    assert.deepEqual(db.prepare('PRAGMA index_info(note_version_livraison)').all().map((c) => c.name), ['livraison_id']);
    assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name = 'note_version_livraison'").get().sql, /WHERE livraison_id IS NOT NULL AND exemple = 0$/);
  } finally {
    db.close();
  }
});

test('0149 : un lot nouveau passe, un second report du même lot (sous une autre version) est refusé, une version libre ne change rien', () => {
  const db = schemaVide();
  try {
    note(db, 'lot-a');
    note(db, 'lot-b'); // un autre lot : passe
    assert.throws(() => note(db, 'lot-a'), /UNIQUE constraint failed: note_version\.livraison_id/);
    assert.equal(db.prepare('SELECT count(*) AS n FROM note_version').get().n, 2, 'rien d\'écrit par l\'insertion refusée');
    // la mise à jour d'une note vers le lot d'une autre est refusée de même
    assert.throws(() => db.prepare("UPDATE note_version SET livraison_id = 'lot-a' WHERE livraison_id = 'lot-b'").run(), /UNIQUE/);
  } finally {
    db.close();
  }
});

test('0149 : les notes sans lot (NULL) passent à plusieurs, et un lot vide reste refusé par le CHECK existant', () => {
  const db = schemaVide();
  try {
    note(db, null);
    note(db, null);
    note(db, null);
    assert.equal(db.prepare('SELECT count(*) AS n FROM note_version WHERE livraison_id IS NULL').get().n, 3);
    assert.throws(() => note(db, ''), /CHECK/);
  } finally {
    db.close();
  }
});

test('0149 : une note d\'exemple (exemple = 1) ne gêne ni n\'est gênée : même lot que la note réelle, ou entre exemples', () => {
  const db = schemaVide();
  try {
    note(db, 'lot-a', 1); // l'exemple d'abord, puis la réelle (la première vraie mise à jour les retire : serveur/paquet.mjs)
    note(db, 'lot-a', 0);
    note(db, 'lot-a', 1);
    note(db, 'lot-a', 1);
    assert.throws(() => note(db, 'lot-a', 0), /UNIQUE/, 'une seconde réelle reste refusée');
    // un exemple ne devient réel que si le lot est libre
    assert.throws(() => db.prepare("UPDATE note_version SET exemple = 0 WHERE livraison_id = 'lot-a' AND exemple = 1").run(), /UNIQUE/);
    assert.equal(db.prepare("SELECT count(*) AS n FROM note_version WHERE livraison_id = 'lot-a'").get().n, 4);
    // le retrait des exemples (version par version, comme paquet.mjs) laisse la réelle
    db.prepare('DELETE FROM note_version WHERE exemple = 1').run();
    assert.equal(db.prepare('SELECT count(*) AS n FROM note_version WHERE livraison_id = ? AND exemple = 0').get('lot-a').n, 1);
  } finally {
    db.close();
  }
});

test('0149 : la lecture « WHERE livraison_id = ? AND exemple = 0 » de serveur/paquet.mjs est une recherche par note_version_livraison (EXPLAIN QUERY PLAN), jamais un parcours', () => {
  const db = schemaVide();
  try {
    for (const sql of [LECTURE, 'SELECT 1 FROM note_version WHERE livraison_id = ? AND exemple = 0', 'SELECT version, publiee_le, depuis, texte, livraison_id FROM note_version WHERE livraison_id = ? AND exemple = 0']) {
      const detail = plan(db, sql);
      assert.deepEqual(detail.length, 1, detail.join(' | '));
      assert.match(detail[0], /^SEARCH note_version USING (COVERING )?INDEX note_version_livraison \(livraison_id=\?\)$/, sql);
    }
    // la lecture par version reste servie par la clé primaire
    assert.match(plan(db, 'SELECT livraison_id FROM note_version WHERE version = ? AND exemple = 0').join(), /^SEARCH note_version USING (COVERING )?INDEX sqlite_autoindex_note_version_1/);
  } finally {
    db.close();
  }
});

// --- la migration, rejouée sur la base d'import (7 notes) ---------------------------------------------------------------------------------------------

const chemin = fichierTemporaire('maverick.db', 'garde-fou-lot-des-notes');
copyFileSync(cheminDImport(), chemin);
const base = new DatabaseSync(chemin, { enableForeignKeyConstraints: false }); // comme le service : clés étrangères suspendues
after(() => base.close());

function empreinte(db, table) {
  const colonnes = db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map((c) => c.name);
  const lignes = db.prepare(`SELECT ${colonnes.map((c) => `quote("${c}")`).join(" || char(31) || ")} AS r FROM ${table}`).all().map((l) => l.r).sort();
  const h = createHash('sha256');
  for (const l of lignes) h.update(`${l}\n`);
  return { lignes: lignes.length, hachage: h.digest('hex') };
}
const objets = (db) => Object.fromEntries(db.prepare("SELECT type || ':' || name AS k, sql FROM sqlite_master WHERE sql IS NOT NULL").all().map((o) => [o.k, o.sql]));
/** Dans une transaction annulée : la base d'avant (sans l'index), puis `corps`. */
function avantLaMigration(corps) {
  base.exec('BEGIN');
  try {
    base.exec('DROP INDEX note_version_livraison'); // la base d'import porte déjà les migrations du dépôt
    base.exec('ALTER TABLE note_version RENAME COLUMN livraison_id TO lot'); // la forme d'avant la 0182 (F9)
    corps();
  } finally {
    base.exec('ROLLBACK');
  }
}

test('0149 : rejouée sur la base d\'import, elle ne change aucune ligne de note_version ni de note_version_ligne, ajoute le seul index, et laisse une base saine', () => {
  const avant = { n: empreinte(base, 'note_version'), l: empreinte(base, 'note_version_ligne') };
  const objetsAvant = objets(base);
  assert.ok(avant.n.lignes > 0, 'des notes réelles dans l\'import');
  avantLaMigration(() => {
    const sans = objets(base);
    assert.deepEqual(Object.keys(objetsAvant).filter((k) => !(k in sans)), ['index:note_version_livraison']);
    base.exec(MIGRATION);
    assert.deepEqual(Object.keys(objets(base)).filter((k) => !(k in sans)), ['index:note_version_lot'], 'le seul index ajouté');
    assert.deepEqual({ n: empreinte(base, 'note_version'), l: empreinte(base, 'note_version_ligne') }, avant);
    assert.deepEqual(base.prepare('PRAGMA foreign_key_check').all(), []);
    assert.deepEqual(base.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check), ['ok']);
    assert.match(plan(base, LECTURE.replace('livraison_id', 'lot')).join(), /USING INDEX note_version_lot/);
    // data/schema.sql : même définition
    const attendu = schemaVide();
    try {
      const sansNoms = (sql) => sql.replace(/\s+/g, ' ').replace(/note_version_(lot|livraison)/, 'IDX').replace(/\b(lot|livraison_id)\b/g, 'COL');
      assert.equal(sansNoms(objets(attendu)['index:note_version_livraison']), sansNoms(objets(base)['index:note_version_lot']), 'la même définition que le schéma, au nom de la colonne près');
    } finally {
      attendu.close();
    }
  });
});

test('0149 : la garde arrête la migration, sans rien écrire, quand un lot porte déjà deux notes réelles ; deux notes d\'exemple ou sans lot ne l\'arrêtent pas', () => {
  const avant = empreinte(base, 'note_version');
  // doublon réel : refus, l'index n'est pas créé
  avantLaMigration(() => {
    base.exec("INSERT INTO note_version (version, publiee_le, depuis, texte, lot, exemple) SELECT '98.0', publiee_le, depuis, texte, lot, 0 FROM note_version WHERE lot IS NOT NULL AND exemple = 0 LIMIT 1");
    assert.throws(() => base.exec(MIGRATION), /CHECK constraint failed/);
    assert.ok(!('index:note_version_lot' in objets(base)), 'aucun index créé');
  });
  assert.deepEqual(empreinte(base, 'note_version'), avant, 'rien d\'écrit');
  // des NULL et des exemples en double : la migration passe
  avantLaMigration(() => {
    base.exec("INSERT INTO note_version (version, publiee_le, depuis, texte, lot, exemple) VALUES ('97.0', '2026-12-14', NULL, NULL, NULL, 0), ('97.1', '2026-12-14', NULL, NULL, NULL, 0), ('97.2', '2026-12-14', NULL, NULL, 'lot-ex', 1), ('97.3', '2026-12-14', NULL, NULL, 'lot-ex', 1)");
    base.exec(MIGRATION);
    assert.ok('index:note_version_lot' in objets(base));
  });
});

test('0149 : structure seule : la seule écriture est la table de garde, aucun littéral de texte', () => {
  const sansCommentaires = MIGRATION.replace(/('(?:[^']|'')*')|--[^\n]*/g, (x, litteral) => litteral ?? '');
  assert.deepEqual(sansCommentaires.match(/'(?:[^']|'')*'/g) ?? [], ["'lot_avec_deux_notes_reelles'"], 'seul le nom de la garde est un littéral');
  for (const instruction of sansCommentaires.split(';').map((i) => i.trim()).filter((i) => /^(INSERT|UPDATE|DELETE)\b/i.test(i))) {
    assert.match(instruction, /^INSERT INTO garde_0149 /, instruction.slice(0, 80));
  }
});
