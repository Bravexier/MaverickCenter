// Migration 0172 (R366 : une information à un seul endroit ; R379, R397 ; E2 de la relecture du 2026-12-14) : le prix d'un matériau n'est écrit que sur sa
// ressource ; materiau_arme (prix_brut, prix_rf), materiau_armure et materiau_bouclier (prix, prix_brut) n'en recopient plus. Le test joue la migration sur une
// structure d'avant bâtie ici (lignes d'essai, aucun contenu lu), puis éprouve la structure de data/schema.sql et les colonnes servies par l'API.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { COLONNES_CALCULEES } from '../src/lib/ressources.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0172-prix-des-materiaux-a-la-ressource.sql'), 'utf8');
const colonnes = (db, table) => db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => c.name);

/** La structure d'avant la 0172, réduite à ce que la migration lit ou refait ; `prixArme`, `prixArmure` : { prix_brut, prix_rf } et { prix } des copies d'essai. */
function baseAvant({ ressource = [1000, '1 000 RF / 10 RO'], arme = ['100 RF / 10 RO', 100], armure = 10, bouclier = 10 } = {}) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(`CREATE TABLE ressource (id TEXT PRIMARY KEY, prix_rf INTEGER, prix_brut TEXT) STRICT;
    CREATE TABLE materiau_arme (ressource_id TEXT PRIMARY KEY, prix_brut TEXT NOT NULL, prix_rf INTEGER CHECK (prix_rf IS NULL OR prix_rf >= 0), effet_brut TEXT NOT NULL) STRICT;
    CREATE TABLE materiau_armure (ressource_id TEXT PRIMARY KEY, prix REAL CHECK (prix IS NULL OR prix >= 0), prix_brut TEXT, stats_brut TEXT NOT NULL) STRICT;
    CREATE TABLE materiau_bouclier (ressource_id TEXT PRIMARY KEY, prix REAL CHECK (prix IS NULL OR prix >= 0), prix_brut TEXT, stats_brut TEXT NOT NULL) STRICT;`);
  db.prepare("INSERT INTO ressource VALUES ('m', ?, ?)").run(...ressource);
  db.prepare("INSERT INTO materiau_arme VALUES ('m', ?, ?, 'Dégâts +1 pour l''arme')").run(...arme);
  db.prepare("INSERT INTO materiau_armure VALUES ('m', ?, ?, '+1AP')").run(armure, String(armure));
  db.prepare("INSERT INTO materiau_bouclier VALUES ('m', ?, ?, '+1AP')").run(bouclier, String(bouclier));
  return db;
}

test('0172 : les six copies de prix partent, le reste des fiches est intact ; la ressource garde le prix (R379 : celui de la ressource, non la copie qui divergeait)', () => {
  const db = baseAvant();
  db.exec(MIGRATION);
  assert.deepEqual(colonnes(db, 'materiau_arme'), ['ressource_id', 'effet_brut']);
  assert.deepEqual(colonnes(db, 'materiau_armure'), ['ressource_id', 'stats_brut']);
  assert.deepEqual(colonnes(db, 'materiau_bouclier'), ['ressource_id', 'stats_brut']);
  assert.deepEqual({ ...db.prepare('SELECT * FROM ressource').get() }, { id: 'm', prix_rf: 1000, prix_brut: '1 000 RF / 10 RO' });
  assert.equal(db.prepare('SELECT effet_brut FROM materiau_arme').get().effet_brut, "Dégâts +1 pour l'arme");
});

test('0172 : un matériau d’arme sans prix de ressource, ou un prix d’armure ou de bouclier qui n’est pas celui de la ressource, arrête la migration', () => {
  assert.throws(() => baseAvant({ ressource: [null, null] }).exec(MIGRATION), /CHECK constraint failed/);
  assert.throws(() => baseAvant({ armure: 11 }).exec(MIGRATION), /CHECK constraint failed/);
  assert.throws(() => baseAvant({ bouclier: 11 }).exec(MIGRATION), /CHECK constraint failed/);
});

test('0172 : la structure de data/schema.sql, les colonnes servies par l’API (calculées d’après la ressource) et celles qu’un lot passé peut encore nommer', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version >= 172, true);
  for (const t of ['materiau_arme', 'materiau_armure', 'materiau_bouclier']) {
    const retirees = t === 'materiau_arme' ? ['prix_brut', 'prix_rf'] : ['prix', 'prix_brut'];
    for (const c of retirees) {
      assert.equal(colonnes(db, t).includes(c), false, `${t}.${c}`);
      assert.ok(COLONNES_CALCULEES[t][c], `${t}.${c} reste servie`);
      assert.ok(COLONNES_DE_CONTENU_RETIREES[t].includes(c), `${t}.${c} : un lot passé la nomme encore`);
    }
  }
  // le prix en RO d'une matière est ressource.prix_rf / 100, écrit comme la fiche (« 1,5 », « 20 »)
  db.exec('PRAGMA foreign_keys = OFF');
  db.prepare("CREATE TEMP TABLE t_essai AS SELECT 'a' AS ressource_id").run();
  db.exec("CREATE TEMP TABLE ressource_essai (id TEXT, prix_rf INTEGER)");
  const sql = (colonne, rf) => {
    db.exec('DELETE FROM ressource_essai'); db.prepare('INSERT INTO ressource_essai VALUES (?, ?)').run('a', rf);
    return db.prepare(`SELECT ${COLONNES_CALCULEES.materiau_armure[colonne].sql.replaceAll('FROM ressource r', 'FROM ressource_essai r')} AS v FROM t_essai t`).get().v;
  };
  assert.deepEqual([sql('prix', 150), sql('prix_brut', 150), sql('prix_brut', 2000), sql('prix', 2000), sql('prix_brut', null)], [1.5, '1,5', '20', 20, null]);
});
