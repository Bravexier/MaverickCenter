// Migration 0159 (chantier 6 « Page ↔ élément », tranche 2, 2026-12-15) : la table page_entite et ses deux index sont retirés ; la vue v_page_entite (0157), calculée
// de la structure des éléments, est l'unique forme. Le test épingle : la migration (structure seule, trois DROP), le schéma (plus d'objet qui la cite), la vue qui répond
// sans elle, et la base remplie (contenu fourni, migration appliquée) saine. Aucune valeur de contenu n'est lue.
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
const MIGRATION = lire(['data', 'migrations', '0159-retrait-page-entite.sql']);
const SCHEMA = lire(['data', 'schema.sql']);
const CITE = /\bpage_entite\b/; // « v_page_entite » n'y répond pas : « _ » est un caractère de mot

test('0159 : la migration ne fait que trois DROP (les deux index puis la table), sans donnée', () => {
  const instructions = MIGRATION.replace(/--.*$/gm, '').split(';').map((i) => i.trim()).filter(Boolean);
  assert.deepEqual(instructions, ['DROP INDEX page_entite_page', 'DROP INDEX page_entite_principale', 'DROP TABLE page_entite']);
});

test('0159 : data/schema.sql n\'a plus la table, ses index, ni vue, déclencheur ou index qui la lisent ; la vue v_page_entite est gardée', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    db.exec(SCHEMA);
    const objets = db.prepare('SELECT type, name, sql FROM sqlite_master').all();
    assert.deepEqual(objets.filter((o) => CITE.test(o.name)).map((o) => o.name), []);
    assert.deepEqual(objets.filter((o) => o.sql && CITE.test(o.sql)).map((o) => o.name), [], 'aucun objet du schéma ne lit page_entite');
    assert.ok(objets.some((o) => o.type === 'view' && o.name === 'v_page_entite'));
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 159);
  } finally {
    db.close();
  }
});

test('0159 : sur la base remplie (contenu fourni, migrations du dépôt appliquées), la table n\'existe plus, la vue répond, la base est saine', (t) => {
  const dossier = dossierTemporaire('retrait-page-entite', { t });
  const db = new DatabaseSync(baseDeDepart(join(dossier, 'b.db')));
  try {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'page_entite%'`).get().n, 0, 'ni table ni index');
    assert.ok(db.prepare('SELECT count(*) AS n FROM v_page_entite').get().n > 0, 'la vue répond');
    assert.ok(db.prepare('SELECT 1 FROM v_page_entite WHERE page_id = ? LIMIT 1').get(db.prepare('SELECT page_id FROM page_table LIMIT 1').get().page_id), 'lecture par page');
    assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check), ['ok']);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});
