// Migration 0189 (relecture finale du 2026-12-20, A10) : alias, page_tag, page_source et source_onglet passent en WITHOUT ROWID ; rien d'autre ne change.
//   node --test test/db-0189-sans-rowid-pages-sources-tags-alias.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0189-sans-rowid-pages-sources-tags-alias.sql', import.meta.url), 'utf8');
const TABLES = ['alias', 'page_tag', 'page_source', 'source_onglet'];

// Le schéma courant, mais ces quatre tables telles qu'elles étaient avant la migration (avec rowid).
function baseAvant() {
  let texte = SCHEMA;
  for (const t of TABLES) {
    const m = new RegExp(`CREATE TABLE ${t} \\([\\s\\S]*?\\n\\) STRICT, WITHOUT ROWID;`).exec(texte);
    assert.ok(m, `${t} est sans rowid dans le schéma`);
    texte = texte.replace(m[0], m[0].replace(', WITHOUT ROWID;', ';'));
  }
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(texte);
  return db;
}
const sansRowid = (db) => Object.fromEntries(db.prepare('PRAGMA table_list').all().map((t) => [t.name, t.wr]));

test('0189 : les quatre tables sont refaites sans rowid, lignes et index gardés', () => {
  const db = baseAvant();
  assert.deepEqual(TABLES.map((t) => sansRowid(db)[t]), [0, 0, 0, 0], 'avant : avec rowid');
  db.exec(`INSERT INTO alias VALUES ('p2', 1, 'Zéta', 'zeta'), ('p1', 0, 'Alpha', 'alpha'), ('p1', 1, 'Bêta', 'beta');
    INSERT INTO page_tag VALUES ('p2', 0, 7), ('p1', 0, 9), ('p1', 3, 7);
    INSERT INTO source_onglet VALUES ('s2', 0, 'Elfe'), ('s1', 1, 'Orc'), ('s1', 0, 'Nain');
    INSERT INTO page_source VALUES ('p2', 0, 's2'), ('p1', 1, 's2'), ('p1', 0, 's1');`);
  const avant = Object.fromEntries(TABLES.map((t) => [t, db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all()]));
  db.exec(MIGRATION);
  assert.deepEqual(TABLES.map((t) => sansRowid(db)[t]), [1, 1, 1, 1], 'après : sans rowid');
  for (const t of TABLES) assert.deepEqual(db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all(), avant[t], `${t} : mêmes lignes`);
  // Une lecture sans ORDER BY suit désormais la clé primaire, plus l'insertion : c'est pourquoi les lecteurs trient.
  assert.deepEqual(db.prepare('SELECT page_id, ordre FROM alias').all().map((a) => `${a.page_id}/${a.ordre}`), ['p1/0', 'p1/1', 'p2/1']);
  for (const [nom, table] of [['alias_cle', 'alias'], ['page_tag_tag', 'page_tag'], ['page_source_source', 'page_source']]) {
    assert.equal(db.prepare("SELECT tbl_name FROM sqlite_master WHERE type = 'index' AND name = ?").get(nom)?.tbl_name, table, `index ${nom}`);
  }
  assert.throws(() => db.exec("INSERT INTO alias VALUES ('p1', 0, 'Autre', 'autre')"), /UNIQUE|PRIMARY/);
  assert.throws(() => db.exec("INSERT INTO page_tag VALUES ('p1', 9, 9)"), /UNIQUE/);
  assert.throws(() => db.exec("INSERT INTO source_onglet VALUES ('s1', -1, 'x')"), /CHECK/);
});

test('0189 : les deux vues qui lisent ces tables sont recréées à l’identique et répondent', () => {
  const db = baseAvant();
  db.exec("INSERT INTO alias VALUES ('p1', 0, 'Alpha', 'alpha'); INSERT INTO page_tag VALUES ('p1', 0, 9);");
  db.exec(MIGRATION);
  const schema = new DatabaseSync(':memory:');
  schema.exec(SCHEMA);
  for (const v of ['cle_page', 'v_mot_cle']) {
    const voulu = schema.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = ?").get(v).sql;
    assert.equal(db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = ?").get(v).sql, voulu, `${v} : corps identique`);
  }
  assert.deepEqual(db.prepare("SELECT cle, page_id FROM cle_page WHERE nature = 'alias'").all().map((r) => ({ ...r })), [{ cle: 'alpha', page_id: 'p1' }]);
  db.prepare('SELECT * FROM v_mot_cle').all();
});

test('0189 : le schéma obtenu par la migration est celui de data/schema.sql (colonnes, index, clés étrangères)', () => {
  const db = baseAvant();
  db.exec(MIGRATION);
  const schema = new DatabaseSync(':memory:');
  schema.exec(SCHEMA);
  const forme = (d, t) => ({
    colonnes: d.prepare(`PRAGMA table_xinfo(${t})`).all().map((c) => ({ ...c })),
    index: d.prepare(`PRAGMA index_list(${t})`).all().map((i) => `${i.name}|${i.unique}|${i.origin}|${i.partial}`).sort(),
    cles: d.prepare(`PRAGMA foreign_key_list(${t})`).all().map((f) => `${f.from}>${f.table}.${f.to}:${f.on_delete}`).sort(),
  });
  for (const t of TABLES) assert.deepEqual(forme(db, t), forme(schema, t), t);
  assert.equal(schema.prepare('PRAGMA user_version').get().user_version >= 189, true);
});
