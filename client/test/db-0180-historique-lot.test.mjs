// Migration 0180 (chantier 13 de la correction de la base, constat F1 de la relecture du 2026-12-14 ; R381) : l'en-tête d'un lot de l'historique a sa table
// (historique_lot) ; historique_modification ne porte plus que les lignes (lot_id, rang, table_nom, cle, operation, avant, apres), clé étrangère vers le lot.
// Les lots d'avant la dernière livraison sans version sont rattachés à la première note réelle publiée à leur date ou après (R381) ; les lots pas encore livrés
// restent à NULL. La migration se rejoue sur une base remise dans sa forme d'avant (schéma 179), avec des lots d'essai : aucune valeur de l'extrait en dur.
//   node --test test/db-0180-historique-lot.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0180-historique-lot.sql', import.meta.url), 'utf8');

/** historique_modification telle que la 0179 la laissait (en-tête recopié sur chaque ligne). */
const AVANT = `
CREATE TABLE historique_modification (
  lot_id      TEXT    NOT NULL CHECK (length(lot_id) > 0),
  rang        INTEGER NOT NULL CHECK (rang >= 1),
  fait_le     TEXT    NOT NULL CHECK (fait_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  resume      TEXT    NOT NULL CHECK (length(resume) > 0),
  version     TEXT    REFERENCES note_version(version),
  table_nom   TEXT    NOT NULL CHECK (length(table_nom) > 0 AND table_nom NOT GLOB '*[^a-z0-9_]*'),
  cle         TEXT    NOT NULL CHECK (json_valid(cle) AND json_type(cle) = 'object'),
  operation   TEXT    NOT NULL CHECK (operation IN ('inserer', 'modifier', 'supprimer')),
  avant       TEXT    CHECK (avant IS NULL OR (json_valid(avant) AND json_type(avant) = 'object')),
  apres       TEXT    CHECK (apres IS NULL OR (json_valid(apres) AND json_type(apres) = 'object')),
  nature      TEXT    NOT NULL DEFAULT 'saisie' CHECK (nature IN ('saisie', 'source', 'decision', 'migration', 'code')),
  decision    TEXT    CHECK ((nature = 'decision') = (decision IS NOT NULL) AND (decision IS NULL OR (decision GLOB 'R[0-9]*' AND decision NOT GLOB 'R*[^0-9]*'))),
  PRIMARY KEY (lot_id, rang),
  CHECK ((operation = 'inserer') = (avant IS NULL)),
  CHECK ((operation = 'supprimer') = (apres IS NULL))
) STRICT;
CREATE INDEX historique_modification_ligne ON historique_modification (table_nom, cle);
CREATE INDEX historique_modification_version ON historique_modification (version) WHERE version IS NOT NULL;
CREATE INDEX historique_modification_suppression ON historique_modification (lot_id) WHERE operation = 'supprimer';
`;

/** Une base à la forme d'avant la 0180 (schéma courant, sauf l'historique), clés étrangères suspendues comme le fait le service pour une migration. */
function baseAvant() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('DROP TABLE historique_modification; DROP TABLE historique_lot');
  db.exec(AVANT);
  db.exec('PRAGMA foreign_keys = OFF');
  return db;
}

/** Les notes de version d'essai : 0.2 (réelle), 0.4 (réelle), 0.5 (réelle), 0.6 (note d'exemple, jamais choisie), 0.7 (réelle, la dernière livrée). */
function poserLesNotes(db) {
  const n = db.prepare('INSERT INTO note_version (version, publiee_le, exemple) VALUES (?, ?, ?)');
  n.run('0.2', '2026-10-11', 0);
  n.run('0.4', '2026-10-24', 0);
  n.run('0.5', '2026-11-17', 0);
  n.run('0.6', '2026-10-12', 1);
  n.run('0.7', '2026-12-04', 0);
}

/** Pose un lot de `lignes` lignes d'essai (en-tête recopié sur chacune, comme avant la 0180). */
function poserUnLot(db, lot, faitLe, version, lignes = 2, { nature = 'saisie', decision = null, resume = `résumé ${lot}` } = {}) {
  const ins = db.prepare(`INSERT INTO historique_modification (lot_id, rang, fait_le, resume, version, table_nom, cle, operation, avant, apres, nature, decision)
    VALUES (?, ?, ?, ?, ?, 'page', ?, 'modifier', '{"corps_md":"a"}', '{"corps_md":"b"}', ?, ?)`);
  for (let rang = 1; rang <= lignes; rang += 1) ins.run(lot, rang, faitLe, resume, version, JSON.stringify({ id: `${lot}-${rang}` }), nature, decision);
}

const versionDuLot = (db, lot) => db.prepare('SELECT version FROM historique_lot WHERE lot_id = ?').get(lot).version;
const compter = (db, table) => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;
const plan = (db, sql, ...p) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...p).map((l) => l.detail).join(' | ');

function jeuDEssai() {
  const db = baseAvant();
  poserLesNotes(db);
  poserUnLot(db, 'lot-a', '2026-10-01T09:00:00Z', null, 3);                 // avant toute note réelle : la première (0.2)
  poserUnLot(db, 'lot-b', '2026-10-20T09:00:00Z', null);                    // entre 0.2 et 0.4 : 0.4
  poserUnLot(db, 'lot-c', '2026-10-12T08:00:00Z', null);                    // le jour de la note d'exemple : ignorée, 0.4
  poserUnLot(db, 'lot-d', '2026-11-17T08:00:00Z', null, 1);                 // le jour même de 0.5 : 0.5
  poserUnLot(db, 'lot-e', '2026-12-04T22:00:00Z', '0.7', 2, { nature: 'decision', decision: 'R381' });   // le dernier livré
  poserUnLot(db, 'lot-f', '2026-12-04T22:00:00Z', null);                    // même instant que le dernier livré : pas antérieur, reste NULL
  poserUnLot(db, 'lot-g', '2026-12-10T10:00:00Z', null, 4, { nature: 'source' });   // postérieur : en attente, reste NULL
  poserUnLot(db, 'lot-h', '2026-11-20T10:00:00Z', '0.5');                   // déjà livré : sa version ne change pas
  return db;
}

test('structure (data/schema.sql) : historique_lot (en-tête) et historique_modification (lignes, clé étrangère vers le lot)', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(SCHEMA);
    const colonnes = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
    assert.deepEqual(colonnes('historique_lot'), ['lot_id', 'fait_le', 'resume', 'nature', 'decision', 'version']);
    assert.deepEqual(colonnes('historique_modification'), ['lot_id', 'rang', 'table_nom', 'cle', 'operation', 'avant', 'apres']);
    assert.deepEqual(db.prepare('PRAGMA table_info(historique_lot)').all().filter((c) => c.pk).map((c) => c.name), ['lot_id']);
    const cles = (t) => db.prepare(`PRAGMA foreign_key_list(${t})`).all().map((f) => `${f.from}->${f.table}.${f.to} ${f.on_delete}`);
    assert.deepEqual(cles('historique_lot'), ['version->note_version.version NO ACTION']);
    assert.deepEqual(cles('historique_modification'), ['lot_id->historique_lot.lot_id CASCADE']);
    const index = (t) => db.prepare(`PRAGMA index_list(${t})`).all().filter((i) => i.origin === 'c').map((i) => i.name).sort();
    assert.deepEqual(index('historique_lot'), ['historique_lot_version']);
    assert.deepEqual(index('historique_modification'), ['historique_modification_ligne', 'historique_modification_suppression']);
    assert.ok(db.prepare("SELECT 1 FROM pragma_index_list('historique_lot') WHERE name = 'historique_lot_version' AND partial = 1").get(), 'index partiel sur version');
  } finally {
    db.close();
  }
});

test('0180 : la migration ne porte aucun texte écrit (littéraux : codes, nombres, NULL) ni transaction ni PRAGMA', () => {
  const code = MIGRATION.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
  assert.ok(!/\b(BEGIN|COMMIT|ROLLBACK|PRAGMA)\b/i.test(code));
  // hors définitions de colonnes (CHECK, GLOB), aucune valeur de règle : le rattachement lit note_version, pas de version littérale
  assert.ok(!/'\d+\.\d+'/.test(code), 'aucune version littérale');
});

test('0180 : les lots se remplissent par leur en-tête, les lignes gardent leur contenu', () => {
  const db = jeuDEssai();
  try {
    const lignesAvant = db.prepare('SELECT lot_id, rang, table_nom, cle, operation, avant, apres FROM historique_modification ORDER BY lot_id, rang').all().map((o) => ({ ...o }));
    db.exec(MIGRATION);
    assert.equal(compter(db, 'historique_lot'), 8);
    assert.deepEqual(db.prepare('SELECT lot_id, rang, table_nom, cle, operation, avant, apres FROM historique_modification ORDER BY lot_id, rang').all().map((o) => ({ ...o })), lignesAvant);
    const e = db.prepare("SELECT fait_le, resume, nature, decision, version FROM historique_lot WHERE lot_id = 'lot-e'").get();
    assert.deepEqual({ ...e }, { fait_le: '2026-12-04T22:00:00Z', resume: 'résumé lot-e', nature: 'decision', decision: 'R381', version: '0.7' });
    assert.equal(db.prepare("SELECT nature FROM historique_lot WHERE lot_id = 'lot-g'").get().nature, 'source');
    assert.deepEqual(db.prepare("SELECT name FROM pragma_table_info('historique_modification')").all().map((c) => c.name), ['lot_id', 'rang', 'table_nom', 'cle', 'operation', 'avant', 'apres']);
  } finally {
    db.close();
  }
});

test('R381 : un lot sans version antérieur à la dernière livraison reçoit la première note réelle publiée à sa date ou après ; un lot en attente reste NULL', () => {
  const db = jeuDEssai();
  try {
    db.exec(MIGRATION);
    assert.equal(versionDuLot(db, 'lot-a'), '0.2');
    assert.equal(versionDuLot(db, 'lot-b'), '0.4');
    assert.equal(versionDuLot(db, 'lot-c'), '0.4', 'une note d\'exemple ne reçoit aucun lot');
    assert.equal(versionDuLot(db, 'lot-d'), '0.5');
    assert.equal(versionDuLot(db, 'lot-e'), '0.7');
    assert.equal(versionDuLot(db, 'lot-f'), null, 'pas antérieur à la dernière livraison : en attente');
    assert.equal(versionDuLot(db, 'lot-g'), null);
    assert.equal(versionDuLot(db, 'lot-h'), '0.5', 'un lot déjà livré garde sa version');
    // plus de lot rapatrié : tout lot sans version est postérieur ou égal au dernier lot livré
    assert.equal(db.prepare('SELECT count(*) AS n FROM historique_lot WHERE version IS NULL AND fait_le < (SELECT max(fait_le) FROM historique_lot WHERE version IS NOT NULL)').get().n, 0);
  } finally {
    db.close();
  }
});

test('R381 : sans aucun lot livré, aucun lot n\'est rattaché', () => {
  const db = baseAvant();
  try {
    poserLesNotes(db);
    poserUnLot(db, 'lot-a', '2026-10-01T09:00:00Z', null);
    db.exec(MIGRATION);
    assert.equal(versionDuLot(db, 'lot-a'), null);
  } finally {
    db.close();
  }
});

test('0180 : un lot à deux en-têtes différents fait échouer la migration', () => {
  const db = baseAvant();
  try {
    poserLesNotes(db);
    poserUnLot(db, 'lot-a', '2026-10-01T09:00:00Z', null, 1, { resume: 'premier' });
    db.prepare(`INSERT INTO historique_modification (lot_id, rang, fait_le, resume, version, table_nom, cle, operation, avant, apres)
      VALUES ('lot-a', 2, '2026-10-01T09:00:00Z', 'second', NULL, 'page', '{"id":"x"}', 'inserer', NULL, '{"a":1}')`).run();
    assert.throws(() => db.exec(MIGRATION), /UNIQUE|PRIMARY|constraint/i);
  } finally {
    db.close();
  }
});

test('0180 : intégrité, clés étrangères, modifications en attente intactes, schéma obtenu = data/schema.sql', () => {
  const db = jeuDEssai();
  try {
    db.prepare(`INSERT INTO modification_lot (id, fait_le, resume) VALUES ('lot-attente', '2026-12-11T10:00:00Z', 'en attente')`).run();
    db.prepare(`INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat)
      VALUES ('lot-attente', 1, 'page', '{"id":"p"}', 'modifier', '{"corps_md":"a"}', '{"corps_md":"b"}', 'en_attente')`).run();
    const avant = db.prepare('SELECT * FROM modification ORDER BY lot_id, rang').all().map((o) => ({ ...o }));
    const lots = compter(db, 'modification_lot');
    db.exec(MIGRATION);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    assert.deepEqual(db.prepare('SELECT * FROM modification ORDER BY lot_id, rang').all().map((o) => ({ ...o })), avant);
    assert.equal(compter(db, 'modification_lot'), lots);

    const attendu = new DatabaseSync(':memory:');
    try {
      attendu.exec(SCHEMA);
      const forme = (b) => ({
        tables: ['historique_lot', 'historique_modification'].map((t) => [t,
          b.prepare(`PRAGMA table_xinfo(${t})`).all().map((c) => [c.name, c.type, c.notnull, c.dflt_value, c.pk]),
          b.prepare(`PRAGMA foreign_key_list(${t})`).all().map((f) => [f.from, f.table, f.to, f.on_delete])]),
        index: b.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name IN ('historique_lot', 'historique_modification') AND sql IS NOT NULL ORDER BY name").all().map((o) => ({ ...o })),
      });
      assert.deepEqual(forme(db), forme(attendu));
    } finally {
      attendu.close();
    }
  } finally {
    db.close();
  }
});

test('CASCADE : retirer un lot retire ses lignes ; une ligne sans lot est refusée ; un lot sans version existe', () => {
  const db = jeuDEssai();
  try {
    db.exec(MIGRATION);
    db.exec('PRAGMA foreign_keys = ON');
    const n = db.prepare("SELECT count(*) AS n FROM historique_modification WHERE lot_id = 'lot-g'").get().n;
    assert.ok(n > 0);
    const total = compter(db, 'historique_modification');
    db.prepare("DELETE FROM historique_lot WHERE lot_id = 'lot-g'").run();
    assert.equal(compter(db, 'historique_modification'), total - n);
    assert.equal(db.prepare("SELECT count(*) AS n FROM historique_modification WHERE lot_id = 'lot-g'").get().n, 0);
    assert.throws(() => db.prepare(`INSERT INTO historique_modification (lot_id, rang, table_nom, cle, operation, avant, apres)
      VALUES ('inconnu', 1, 'page', '{"id":"x"}', 'inserer', NULL, '{"a":1}')`).run(), /FOREIGN KEY/);
    assert.throws(() => db.prepare("INSERT INTO historique_lot (lot_id, fait_le, resume, version) VALUES ('lot-z', '2026-12-10T10:00:00Z', 'x', '9.9')").run(), /FOREIGN KEY/, 'la version doit être une note');
    assert.throws(() => db.prepare("INSERT INTO historique_lot (lot_id, fait_le, resume, nature) VALUES ('lot-z', '2026-12-10T10:00:00Z', 'x', 'decision')").run(), /CHECK/, 'une décision exige son numéro');
  } finally {
    db.close();
  }
});

test('plans : les lectures par lot, par version, par ligne de table et des suppressions passent par un index, sans parcours complet', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(SCHEMA);
    const sansParcours = (sql, motif, ...p) => {
      const p1 = plan(db, sql, ...p);
      assert.match(p1, motif, sql);
      // un SCAN sans index est un parcours complet ; « SCAN … USING INDEX » (index partiel) ne lit que ses lignes
      assert.ok(p1.split(' | ').every((e) => !e.startsWith('SCAN') || e.includes('USING')), `${sql} : ${p1}`);
    };
    // les lignes d'un lot, dans l'ordre des rangs (clé primaire)
    sansParcours('SELECT rang, table_nom, cle, operation, avant, apres FROM historique_modification WHERE lot_id = ? ORDER BY rang', /USING (COVERING )?INDEX sqlite_autoindex_historique_modification_1/, 'x');
    // un lot, par son identifiant ; les lots d'une version
    sansParcours('SELECT fait_le, resume, nature, decision, version FROM historique_lot WHERE lot_id = ?', /USING (COVERING )?INDEX sqlite_autoindex_historique_lot_1/, 'x');
    sansParcours('SELECT lot_id FROM historique_lot WHERE version = ?', /USING (COVERING )?INDEX historique_lot_version/, 'x');
    // les lignes qu'une version a livrées
    sansParcours('SELECT m.lot_id, m.rang FROM historique_lot l JOIN historique_modification m ON m.lot_id = l.lot_id WHERE l.version = ?', /historique_lot_version/, 'x');
    // les traces d'une ligne de table ; en les ordonnant par la date du lot, l'en-tête se lit par sa clé primaire
    sansParcours('SELECT m.avant FROM historique_modification m JOIN historique_lot l ON l.lot_id = m.lot_id WHERE m.table_nom = ? AND m.cle = ? ORDER BY l.fait_le, m.lot_id, m.rang', /INDEX historique_modification_ligne/, 'page', '{}');
    // les lignes supprimées par le site (controles-du-contenu.mjs)
    sansParcours("SELECT avant FROM historique_modification WHERE operation = 'supprimer' AND avant IS NOT NULL", /INDEX historique_modification_suppression/);
    // la ligne d'un lot déjà versé (serveur/base-vivante.mjs#integrerLivrees)
    sansParcours('SELECT 1 FROM historique_modification h WHERE h.lot_id = ? AND h.rang = ?', /USING (COVERING )?INDEX sqlite_autoindex_historique_modification_1/, 'x', 1);
  } finally {
    db.close();
  }
});
