// Migration 0160 (chantier 7, 2026-12-15) : la colonne page.donnees (JSON) est retirée ; le frontmatter se recalcule des tables. Le test épingle : la migration (structure
// seule, un DROP COLUMN), le schéma (plus de colonne, mais creature_capacite.donnees, autre colonne, gardée), la conversion d'une base d'avant (pages portant donnees :
// toutes les autres colonnes et lignes identiques) et la base remplie. Aucune valeur de contenu n'est lue.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { baseDeDepart } from './aide-base-de-depart.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = trouverRacine();
const lire = (chemin) => readFileSync(join(racine, ...chemin), 'utf8');
const MIGRATION = lire(['data', 'migrations', '0160-retrait-page-donnees.sql']);
const SCHEMA = lire(['data', 'schema.sql']);
const colonnes = (db, table) => db.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`).all().map((c) => c.name);

test('0160 : la migration ne fait qu\'un DROP COLUMN, sans donnée', () => {
  const instructions = MIGRATION.replace(/--.*$/gm, '').split(';').map((i) => i.trim()).filter(Boolean);
  assert.deepEqual(instructions, ['ALTER TABLE page DROP COLUMN donnees']);
});

test('0160 : data/schema.sql n\'a plus page.donnees ; creature_capacite.donnees (autre colonne) est gardée', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    db.exec(SCHEMA);
    assert.ok(!colonnes(db, 'page').includes('donnees'));
    assert.ok(colonnes(db, 'creature_capacite').includes('donnees'));
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 160);
  } finally {
    db.close();
  }
});

test('0160 : sur une base d\'avant (pages portant donnees), la colonne disparaît, les autres colonnes et lignes restent identiques', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    db.exec(SCHEMA);
    db.exec(`ALTER TABLE page ADD COLUMN donnees TEXT CHECK (donnees IS NULL OR (json_valid(donnees) AND json_type(donnees) = 'object'))`);
    db.exec(`INSERT INTO famille (id, libelle, ordre) VALUES ('docs', 'Docs', 1);
      INSERT INTO type_page (id, libelle, singulier, salon_discord, description, ordre) VALUES ('guide', 'Guide', 'Guide', 's', 'd', 1);`);
    const ajouter = db.prepare(`INSERT INTO page (id, type, slug, titre, titre_cle, corps_md, statut, origine, donnees) VALUES (?, 'guide', ?, ?, ?, 'corps', 'draft', 'docs', ?)`);
    ajouter.run('guide/a', 'a', 'A', 'a', '{"niveau":3,"classe":"x"}');
    ajouter.run('guide/b', 'b', 'B', 'b', null);
    const avant = db.prepare('SELECT id, type, slug, titre, titre_cle, resume, corps_md, statut, origine FROM page ORDER BY id').all();
    const colonnesAvant = colonnes(db, 'page').filter((c) => c !== 'donnees');
    db.exec(MIGRATION);
    assert.deepEqual(colonnes(db, 'page'), colonnesAvant);
    assert.deepEqual(db.prepare('SELECT id, type, slug, titre, titre_cle, resume, corps_md, statut, origine FROM page ORDER BY id').all(), avant);
    assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check), ['ok']);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('0160 : sur la base remplie (contenu fourni, migrations appliquées), la colonne n\'existe plus et la base est saine', (t) => {
  const dossier = dossierTemporaire('retrait-page-donnees', { t });
  const db = new DatabaseSync(baseDeDepart(join(dossier, 'b.db')));
  try {
    assert.ok(!colonnes(db, 'page').includes('donnees'));
    assert.ok(db.prepare('SELECT count(*) AS n FROM page').get().n > 0);
    assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check), ['ok']);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});
