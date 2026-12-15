// Migration 0139 (décision R326) : la recherche plein texte (page_fts, entite_fts) et les liens (lien, lien_candidat) quittent la base.
// Structure seule : aucune table de contenu ne change, et aucun fichier de data/rows ne leur correspondait (tables dérivées, jamais exportées).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { trouverRacine } from '../src/lib/donnees.mjs';

const racine = trouverRacine();
const MIGRATION = readFileSync(join(racine, 'data', 'migrations', '0139-retrait-fts-et-liens.sql'), 'utf8');
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');
const TABLES = ['page_fts', 'entite_fts', 'lien', 'lien_candidat'];
const VUES = ['lien_page', 'lien_a_creer'];
const INDEX = ['lien_cible', 'lien_etat', 'lien_candidat_candidat_page_fk'];

const instructions = MIGRATION.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);

test('0139 (R326) : la migration ne fait que des DROP, un par objet retiré, les vues et lien_candidat avant lien', () => {
  const attendus = [...VUES.map((n) => `VIEW ${n}`), ...INDEX.map((n) => `INDEX ${n}`), ...TABLES.map((n) => `TABLE ${n}`)].sort();
  const faits = instructions.map((i) => /^DROP (VIEW|INDEX|TABLE) (\w+)$/.exec(i)).map((m) => (m ? `${m[1]} ${m[2]}` : null));
  assert.ok(!faits.includes(null), 'une instruction n\'est pas un DROP simple');
  assert.deepEqual([...faits].sort(), attendus);
  const rang = (o) => faits.indexOf(o);
  for (const v of VUES) assert.ok(rang(`VIEW ${v}`) < rang('TABLE lien'), `${v} doit partir avant lien`);
  assert.ok(rang('TABLE lien_candidat') < rang('TABLE lien'), 'lien_candidat (clé étrangère vers lien) part avant lien');
});

test('0139 (R326) : rejouée sur une base qui porte ces objets, elle les retire sans toucher à la table page', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`PRAGMA foreign_keys = ON;
      CREATE TABLE page (id TEXT PRIMARY KEY) STRICT; INSERT INTO page VALUES ('a'), ('b');
      CREATE TABLE lien (page_id TEXT NOT NULL REFERENCES page(id), position INTEGER NOT NULL, etat TEXT NOT NULL, cible_page_id TEXT REFERENCES page(id), PRIMARY KEY (page_id, position)) STRICT;
      CREATE INDEX lien_cible ON lien (cible_page_id) WHERE cible_page_id IS NOT NULL;
      CREATE INDEX lien_etat ON lien (etat) WHERE etat <> 'resolu';
      CREATE TABLE lien_candidat (page_id TEXT NOT NULL, position INTEGER NOT NULL, candidat_page_id TEXT NOT NULL REFERENCES page(id), PRIMARY KEY (page_id, position, candidat_page_id), FOREIGN KEY (page_id, position) REFERENCES lien (page_id, position)) STRICT;
      CREATE INDEX lien_candidat_candidat_page_fk ON lien_candidat (candidat_page_id);
      CREATE VIEW lien_page AS SELECT page_id, cible_page_id FROM lien;
      CREATE VIEW lien_a_creer AS SELECT page_id, position FROM lien WHERE etat <> 'resolu';
      CREATE VIRTUAL TABLE page_fts USING fts5(page_id UNINDEXED, titre);
      CREATE VIRTUAL TABLE entite_fts USING fts5(entite_id UNINDEXED, nom);
      INSERT INTO lien VALUES ('a', 0, 'resolu', 'b'), ('a', 1, 'introuvable', NULL);
      INSERT INTO lien_candidat VALUES ('a', 1, 'b');
      INSERT INTO page_fts VALUES ('a', 'Titre'); INSERT INTO entite_fts VALUES ('x', 'Nom');`);
    db.exec(MIGRATION);
    const objets = db.prepare('SELECT name FROM sqlite_master').all().map((o) => o.name);
    for (const nom of [...TABLES, ...VUES, ...INDEX]) assert.ok(!objets.includes(nom), `${nom} reste`);
    assert.ok(!objets.some((n) => n.startsWith('page_fts_') || n.startsWith('entite_fts_')), 'une table d\'ombre FTS5 reste');
    assert.equal(db.prepare('SELECT count(*) AS n FROM page').get().n, 2);
  } finally {
    db.close();
  }
});

test('0139 (R326) : data/schema.sql ne porte plus aucun de ces objets ni leur nom, et garde page, alias et v_page_entite (page_entite est retirée en 0159)', () => {
  const schema = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    schema.exec(SCHEMA);
    const objets = new Set(schema.prepare('SELECT name FROM sqlite_master').all().map((o) => o.name));
    for (const nom of [...TABLES, ...VUES, ...INDEX]) {
      assert.ok(!objets.has(nom), `${nom} reste dans le schéma`);
      if (nom !== 'lien') assert.ok(!SCHEMA.includes(nom), `${nom} est encore cité dans data/schema.sql`);   // « lien » est aussi un mot courant des commentaires
    }
    for (const nom of ['page', 'alias', 'v_page_entite']) assert.ok(objets.has(nom), `${nom} a disparu`);
    assert.ok(![...objets].some((n) => /_fts/.test(n)), 'une table FTS5 reste');
    assert.ok(schema.prepare('PRAGMA user_version').get().user_version >= 139);
  } finally {
    schema.close();
  }
});

test('0139 (R326) : data/derive.sql n\'existe plus (rien à dériver en SQL), et data/rows n\'a aucun fichier pour ces tables', () => {
  assert.ok(!existsSync(join(racine, 'data', 'derive.sql')), 'data/derive.sql existe encore');
  for (const nom of TABLES) assert.ok(!existsSync(join(racine, 'data', 'rows', `${nom}.sql`)), `data/rows/${nom}.sql existe`);
});
