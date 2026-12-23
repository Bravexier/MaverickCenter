// Migration 0188 (décision R410) : on n'inscrit dans un groupe que sa propre fiche ou un prétiré ; deux déclencheurs refusent la fiche d'un autre joueur.
//   node --test test/db-0188-groupe-membre-fiche-d-un-autre.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0188-groupe-membre-fiche-d-un-autre.sql', import.meta.url), 'utf8');
const NOMS = ['groupe_membre_fiche_d_un_autre_ajout', 'groupe_membre_fiche_d_un_autre_maj'];

// Base minimale : les colonnes lues par les déclencheurs, sans les autres colonnes obligatoires de `personnage`.
function baseMinimale() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE personnage (id TEXT PRIMARY KEY, nature TEXT NOT NULL, proprietaire_id TEXT);
    CREATE TABLE groupe_membre (groupe_id TEXT NOT NULL, utilisateur_id TEXT NOT NULL, role TEXT NOT NULL, personnage_id TEXT, PRIMARY KEY (groupe_id, utilisateur_id));
    INSERT INTO personnage VALUES ('p-a', 'joueur', 'u-a'), ('p-b', 'joueur', 'u-b'), ('p-pre', 'pretire', NULL);`);
  db.exec(MIGRATION);
  return db;
}
const inserer = (db, u, p) => db.prepare("INSERT INTO groupe_membre VALUES ('g', ?, 'joueur', ?)").run(u, p);

test('0188 (R410) : sa propre fiche, un prétiré ou aucune fiche sont acceptés', () => {
  const db = baseMinimale();
  inserer(db, 'u-a', 'p-a');
  inserer(db, 'u-c', 'p-pre');
  inserer(db, 'u-d', null);
  assert.equal(db.prepare('SELECT count(*) AS n FROM groupe_membre').get().n, 3);
});

test('0188 (R410) : la fiche d’un autre joueur est refusée à l’insertion et à la mise à jour', () => {
  const db = baseMinimale();
  assert.throws(() => inserer(db, 'u-a', 'p-b'), /pas la fiche d'un autre joueur/);
  inserer(db, 'u-a', 'p-a');
  assert.throws(() => db.prepare("UPDATE groupe_membre SET personnage_id = 'p-b' WHERE utilisateur_id = 'u-a'").run(), /autre joueur/);
  assert.throws(() => db.prepare("UPDATE groupe_membre SET utilisateur_id = 'u-b' WHERE utilisateur_id = 'u-a'").run(), /autre joueur/);
  // Le remplacement par un prétiré ou le retrait de la fiche restent permis.
  db.prepare("UPDATE groupe_membre SET personnage_id = 'p-pre' WHERE utilisateur_id = 'u-a'").run();
  db.prepare("UPDATE groupe_membre SET personnage_id = NULL WHERE utilisateur_id = 'u-a'").run();
});

test('0188 : le schéma porte les mêmes déclencheurs que la migration (la 0190 en a élargi la condition : toute fiche qui n’est pas un prétiré, la fiche détachée comprise)', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  const lus = db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'groupe_membre' AND name LIKE 'groupe_membre_fiche_d_un_autre%' ORDER BY name").all();
  assert.deepEqual(lus.map((t) => t.name), NOMS);
  const base = baseMinimale();
  const migres = base.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name").all()
    .map((t) => Object.assign(Object.create(null), t, { sql: t.sql.replaceAll("p.nature = 'joueur'", "p.nature <> 'pretire'") })); // 0190 : seul changement de la condition
  assert.deepEqual(lus, migres);
});

test('0188 (R410) : le refus est dit en français par le service (GARDES_DE_LA_BASE : refus 422, pas une erreur 500)', async () => {
  const { GARDES_DE_LA_BASE, messageSqlite } = await import('../serveur/edition.mjs');
  const db = baseMinimale();
  let erreur;
  try { inserer(db, 'u-a', 'p-b'); } catch (e) { erreur = e; }
  assert.ok(Object.hasOwn(GARDES_DE_LA_BASE, erreur.message), 'le message du déclencheur est connu du service');
  assert.equal(messageSqlite(erreur), GARDES_DE_LA_BASE[erreur.message]);
});
