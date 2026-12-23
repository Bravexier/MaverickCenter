// Migration 0174 (R366 : une information à un seul endroit ; E3 de la relecture du 2026-12-14, partie « dé ») : `arme.de` ne garde que le dé PROPRE de l'arme (la
// surcharge écrite dans son effet) ; NULL = celui de son type. Le dé effectif se lit COALESCE(arme.de, arme_type.de) (`v_arme.de`, l'API). `de_faces` (arme, arme_type)
// et `de_source` (arme) sont retirées : « D10 » = 10, la source est `arme.de IS NOT NULL`. Le test joue la migration sur une structure d'avant bâtie ici (lignes d'essai,
// aucun contenu lu), puis éprouve la structure de data/schema.sql, l'état courant et les colonnes servies par l'API.
//   node --test test/db-0174-de-d-arme-surcharge-seule.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBase, trouverRacine } from '../src/lib/donnees.mjs';
import { LECTURES_REMPLACEES } from '../serveur/ressources.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0174-de-d-arme-surcharge-seule.sql'), 'utf8');
const colonnes = (db, table) => db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => c.name);

/**
 * La structure d'avant la 0174 : celle de data/schema.sql, avec les colonnes retirées ajoutées (sans leurs CHECK), et des lignes d'essai : un type à dé (`epee`, D10),
 * le Pugilat (sans dé : règle selon la Force), une arme au dé du type, une arme au dé de son effet, une arme du Pugilat. `arme` : surcharges des colonnes de l'arme.
 */
function baseAvant({ type = {}, du_type = {}, de_l_effet = {} } = {}) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  db.exec('DROP VIEW v_arme; ALTER TABLE arme ADD COLUMN de_faces INTEGER; ALTER TABLE arme ADD COLUMN de_source TEXT; ALTER TABLE arme_type ADD COLUMN de_faces INTEGER;');
  db.exec('CREATE VIEW v_arme AS SELECT id FROM arme');
  const t = db.prepare("INSERT INTO arme_type (id, nom, de, de_regle, portee_min, portee_max, portee_brut, origine, source_ref, de_faces) VALUES (?, ?, ?, ?, 1, 1, '1', 'equipement', 'essai', ?)");
  t.run('epee', 'Épée', 'D10', null, 10);
  t.run('pugilat', 'Pugilat', null, 'D6 1-2 Force', null);
  const a = db.prepare(`INSERT INTO arme (id, famille_id, type_id, nom, nom_cle, nom_brut, categorie_brut, depart_possible, ordre, origine, source_ref, de, de_faces, de_source)
    VALUES (?, 'f', ?, ?, ?, ?, 'c', 0, ?, 'equipement', 'essai', ?, ?, ?)`);
  const l = { de: 'D10', faces: 10, source: 'type', ...du_type };
  a.run('a1', 'epee', 'A1', 'a1', 'A1', 1, l.de, l.faces, l.source);
  const e = { de: 'D8', faces: 8, source: 'effet', ...de_l_effet };
  a.run('a2', 'epee', 'A2', 'a2', 'A2', 2, e.de, e.faces, e.source);
  a.run('a3', 'pugilat', 'A3', 'a3', 'A3', 3, null, null, null);
  if (type.de) db.prepare('UPDATE arme_type SET de = ?, de_faces = ? WHERE id = ?').run(type.de, type.faces, 'epee');
  return db;
}

test('0174 : les copies du dé du type passent à NULL, le dé propre reste, le Pugilat reste sans dé ; le dé effectif de chaque arme est inchangé (0 écart)', () => {
  const db = baseAvant();
  const effectif = () => db.prepare('SELECT a.id, COALESCE(a.de, t.de) AS de FROM arme a JOIN arme_type t ON t.id = a.type_id ORDER BY a.id').all().map((x) => ({ ...x }));
  const avant = effectif();
  db.exec(MIGRATION);
  assert.deepEqual(db.prepare('SELECT id, de FROM arme ORDER BY id').all().map((x) => ({ ...x })), [{ id: 'a1', de: null }, { id: 'a2', de: 'D8' }, { id: 'a3', de: null }]);
  assert.deepEqual(effectif(), avant, 'le dé effectif de chaque arme est celui d’avant');
  assert.equal(colonnes(db, 'arme').includes('de_faces') || colonnes(db, 'arme').includes('de_source') || colonnes(db, 'arme_type').includes('de_faces'), false);
  assert.deepEqual(db.prepare('SELECT id, de FROM arme_type ORDER BY id').all().map((x) => ({ ...x })), [{ id: 'epee', de: 'D10' }, { id: 'pugilat', de: null }]);
  assert.equal(db.prepare('SELECT count(*) AS n FROM sqlite_master WHERE name IN (\'v_arme\', \'v_page_entite\', \'arme_type_bonus\', \'arme_famille_ordre\')').get().n, 4, 'vues et index recréés');
  assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map((x) => ({ ...x })), [{ integrity_check: 'ok' }]);
});

test('0174 : un dé « du type » qui n’est pas celui du type, un dé de l’effet égal à celui du type, un nombre de faces faux arrêtent la migration', () => {
  assert.throws(() => baseAvant({ du_type: { de: 'D12', faces: 12 } }).exec(MIGRATION), /CHECK constraint failed/);
  assert.throws(() => baseAvant({ de_l_effet: { de: 'D10', faces: 10 } }).exec(MIGRATION), /CHECK constraint failed/);
  assert.throws(() => baseAvant({ de_l_effet: { de: 'D8', faces: 6 } }).exec(MIGRATION), /CHECK constraint failed/);
  assert.throws(() => baseAvant({ type: { de: 'D10', faces: 12 } }).exec(MIGRATION), /CHECK constraint failed/);
});

test('0174 : la structure de data/schema.sql, les colonnes qu’un lot passé peut encore nommer et le dé servi par l’API (effectif)', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 174);
  for (const c of ['de_faces', 'de_source']) assert.equal(colonnes(db, 'arme').includes(c), false, `arme.${c}`);
  assert.equal(colonnes(db, 'arme_type').includes('de_faces'), false);
  assert.deepEqual(COLONNES_DE_CONTENU_RETIREES.arme, ['de_faces', 'de_source']);
  assert.deepEqual(COLONNES_DE_CONTENU_RETIREES.arme_type, ['de_faces']);
  assert.equal(LECTURES_REMPLACEES.arme.de.vue, 'v_arme');
  assert.ok(colonnes(db, 'v_arme').includes('de'));
  assert.equal(colonnes(db, 'v_arme').includes('de_faces'), false);
});

test('0174 : sur l’état courant, une arme au dé de son type n’en porte pas de copie ; le dé effectif de v_arme et de l’API est celui de la ligne, sinon celui du type', () => {
  const base = ouvrirBase({ sansExemples: false });
  const copies = base.prepare('SELECT count(*) AS n FROM arme a JOIN arme_type t ON t.id = a.type_id WHERE a.de IS t.de AND a.de IS NOT NULL').get().n;
  // une base d'avant la 0174 (extrait du site de dev pas encore migré) porte encore les copies : on ne les compte comme écart que si la structure est celle d'après
  if (colonnes(base, 'arme').includes('de_source')) return;
  assert.equal(copies, 0, 'aucune arme ne recopie le dé de son type');
  const vue = base.prepare('SELECT v.id, v.de, a.de AS propre, t.de AS du_type FROM v_arme v JOIN arme a ON a.id = v.id JOIN arme_type t ON t.id = a.type_id').all();
  assert.ok(vue.length > 100);
  for (const l of vue) assert.equal(l.de, l.propre ?? l.du_type, l.id);
});
