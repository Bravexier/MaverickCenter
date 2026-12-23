// Migration 0161 (chantier 8, 2026-12-17) : v_mot_cle_synonyme devient l'UNION ALL des trois parents de `synonyme` (page, sort, repère) ; mêmes colonnes, mêmes lignes
// que l'ancienne vue (coalesce de deux LEFT JOIN), mais un filtre sur mot_cle_id passe par les index (plus de SCAN y). La cible synonyme.mot_cle_id de A1 est abandonnée
// (R368) : `synonyme` garde ses trois parents. Le test épingle : la migration (une vue, aucune donnée), le schéma, l'équivalence avec l'ancienne vue sur la base remplie
// (page sans mot-clé comprise) et le plan de requête. Aucune valeur de contenu n'est lue.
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
const MIGRATION = lire(['data', 'migrations', '0161-vue-synonymes-par-parent.sql']);
const SCHEMA = lire(['data', 'schema.sql']);
// le corps de la vue d'avant (migration 0146)
const ANCIENNE = `SELECT y.id, coalesce(p.mot_cle_id, s.mot_cle_id, y.repere_id) AS mot_cle_id, y.libelle, y.libelle_cle, y.ordre
  FROM synonyme y LEFT JOIN page p ON p.id = y.page_id LEFT JOIN sort s ON s.id = y.sort_id`;
const plan = (db, sql, ...args) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...args).map((l) => l.detail);
const NOUVELLE = 'SELECT * FROM v_mot_cle_synonyme';
const ecarts = (db, a, b) => db.prepare(`SELECT count(*) AS n FROM (SELECT * FROM ${a} EXCEPT SELECT * FROM ${b})`).get().n;

test('0161 : la migration ne recrée qu\'une vue, sans donnée', () => {
  const instructions = MIGRATION.replace(/--.*$/gm, '').split(';').map((i) => i.trim()).filter(Boolean);
  assert.equal(instructions.length, 2);
  assert.match(instructions[0], /^DROP VIEW v_mot_cle_synonyme$/);
  assert.match(instructions[1], /^CREATE VIEW v_mot_cle_synonyme AS/);
  assert.equal((instructions[1].match(/UNION ALL/g) ?? []).length, 2);
});

test('0161 : data/schema.sql porte la vue de la migration, et synonyme garde ses trois parents (R368)', () => {
  const corps = (sql) => /CREATE VIEW v_mot_cle_synonyme AS([\s\S]*?);/.exec(sql)[1].replace(/\s+/g, ' ').trim();
  assert.equal(corps(SCHEMA), corps(MIGRATION));
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    db.exec(SCHEMA);
    const colonnes = db.prepare("SELECT name FROM pragma_table_info('synonyme') ORDER BY cid").all().map((c) => c.name);
    for (const c of ['page_id', 'sort_id', 'repere_id']) assert.ok(colonnes.includes(c));
    assert.ok(!colonnes.includes('mot_cle_id'));
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 161);
    assert.deepEqual(db.prepare("SELECT name FROM pragma_table_info('v_mot_cle_synonyme') ORDER BY cid").all().map((c) => c.name), ['id', 'mot_cle_id', 'libelle', 'libelle_cle', 'ordre']);
  } finally {
    db.close();
  }
});

test('0161 : sur la base remplie, la nouvelle vue rend les mêmes lignes que l\'ancienne, même pour une page sans mot-clé, et un filtre passe par les index', (t) => {
  const dossier = dossierTemporaire('vue-synonymes-par-parent', { t });
  const db = new DatabaseSync(baseDeDepart(join(dossier, 'b.db')));
  try {
    db.exec(`CREATE TEMP VIEW ancienne AS ${ANCIENNE}`);
    const comparer = (message) => {
      assert.equal(ecarts(db, 'ancienne', 'v_mot_cle_synonyme'), 0, `${message} : une ligne de l'ancienne vue manque`);
      assert.equal(ecarts(db, 'v_mot_cle_synonyme', 'ancienne'), 0, `${message} : une ligne de plus`);
      assert.equal(db.prepare('SELECT count(*) AS n FROM v_mot_cle_synonyme').get().n, db.prepare('SELECT count(*) AS n FROM ancienne').get().n);
      assert.equal(db.prepare('SELECT count(*) AS n FROM v_mot_cle_synonyme').get().n, db.prepare('SELECT count(*) AS n FROM synonyme').get().n, 'un synonyme, une ligne');
    };
    comparer('état courant');
    // un synonyme dont le parent n'a pas (ou plus) de mot-clé reste rendu, avec mot_cle_id NULL, comme avant
    const parent = db.prepare('SELECT y.id, y.page_id FROM synonyme y WHERE y.page_id IS NOT NULL LIMIT 1').get();
    if (parent) {
      db.prepare('UPDATE page SET mot_cle_id = NULL WHERE id = ?').run(parent.page_id);
      assert.equal(db.prepare('SELECT mot_cle_id FROM v_mot_cle_synonyme WHERE id = ?').get(parent.id).mot_cle_id, null);
      comparer('page sans mot-clé');
    }
    const motCle = db.prepare('SELECT mot_cle_id AS id FROM v_mot_cle_synonyme WHERE mot_cle_id IS NOT NULL LIMIT 1').get()?.id ?? 1;
    for (const detail of [plan(db, 'SELECT * FROM v_mot_cle_synonyme WHERE mot_cle_id = ?', motCle), plan(db, 'SELECT id FROM v_mot_cle_synonyme WHERE mot_cle_id = ? ORDER BY ordre, id', motCle)]) {
      assert.ok(!detail.some((d) => /^SCAN y/.test(d)), `plus de parcours complet de synonyme : ${detail.join(' | ')}`);
      assert.ok(detail.some((d) => /page_ancre_mot_cle/.test(d)) && detail.some((d) => /sort_ancre_mot_cle/.test(d)) && detail.some((d) => /synonyme_repere/.test(d)), detail.join(' | '));
    }
    assert.ok(plan(db, NOUVELLE.concat(' WHERE id = 1')).some((d) => /SEARCH y USING INTEGER PRIMARY KEY/.test(d)), 'le filtre par id reste direct');
  } finally {
    db.close();
  }
});
