// Migration 0196 : plusieurs dieux choisis et une biographie sur la fiche. Aucune fiche ne perd son dieu en passant sur place. La base est faite de
// data/schema.sql seul, remise dans sa forme d'avant.
//   node --test test/db-0196-fiche-dieux-et-biographie.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { appliquerLa0200, remettreLesFichesDAvant0200 } from './aide-migration-rejouee.mjs';

const lire = (chemin) => readFileSync(new URL(`../../data/${chemin}`, import.meta.url), 'utf8');
const MIGRATION = lire('migrations/0196-fiche-dieux-et-biographie.sql');
const T = '2026-12-24T10:00:00Z';
const EMPREINTE = '0123456789abcdef';

const baseDuSchema = () => {
  const db = new DatabaseSync(':memory:');
  db.exec(lire('schema.sql'));
  return db;
};
const lignes = (db, sql) => db.prepare(sql).all().map((l) => ({ ...l }));
const dieux = (db) => lignes(db, 'SELECT personnage_id, dieu_id, rang FROM personnage_dieu ORDER BY personnage_id, rang');

/** Un prétiré, avec les seules colonnes obligatoires. */
const poserUneFiche = (db, id) => db.prepare(`INSERT INTO personnage (id, nature, visibilite, nom, mode_classe, xp, alignement_loyal, alignement_chaotique, alignement_bon,
  alignement_mauvais, bourse_pp, bourse_ro, bourse_rf, ambidextrie, cree_le, modifie_le) VALUES (?, 'pretire', 'tous', 'Essai', 'mono', 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)`).run(id, T, T);

/** La base d'avant 0196, avec des fiches : un dieu, « Pas de Dieu choisi », rien. Clés étrangères suspendues, comme à l'application sur place. */
function baseAvant() {
  const db = baseDuSchema();
  remettreLesFichesDAvant0200(db); // postérieure : défaite ici, rejouée avant de comparer au schéma courant
  db.exec(`PRAGMA foreign_keys = OFF; DROP TABLE personnage_dieu; DROP TABLE personnage_biographie_image;
    ALTER TABLE personnage DROP COLUMN biographie; ALTER TABLE personnage ADD COLUMN dieu_choisi_id TEXT REFERENCES dieu(id)`);
  // la famille citée par `dieu.origine` n'est pas lue : clés étrangères suspendues
  const dieu = db.prepare("INSERT INTO dieu (id, nom, origine, source_ref) VALUES (?, ?, 'fiche', 'essai')");
  for (const id of ['mora', 'pas-de-dieu-choisi']) dieu.run(id, id);
  for (const [id, choisi] of [['avec', 'mora'], ['pas-de-dieu', 'pas-de-dieu-choisi'], ['rien', null]]) {
    poserUneFiche(db, id);
    db.prepare('UPDATE personnage SET dieu_choisi_id = ? WHERE id = ?').run(choisi, id);
  }
  return db;
}

test('0196 : chaque dieu choisi passe au rang 1, « rien choisi » reste sans ligne, aucune fiche perdue', () => {
  const db = baseAvant();
  const avant = lignes(db, 'SELECT * FROM personnage ORDER BY id').map(({ dieu_choisi_id: _, ...reste }) => reste);
  db.exec(MIGRATION);
  assert.deepEqual(dieux(db), [
    { personnage_id: 'avec', dieu_id: 'mora', rang: 1 },
    { personnage_id: 'pas-de-dieu', dieu_id: 'pas-de-dieu-choisi', rang: 1 },
  ]);
  assert.deepEqual(lignes(db, 'SELECT * FROM personnage ORDER BY id'), avant.map((f) => ({ ...f, biographie: null })));
  appliquerLa0200(db);
  assert.deepEqual(comparerLesSchemas(db, baseDuSchema()), []);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check(personnage_dieu)').all(), []);
});

test('0196 : un dieu une seule fois par fiche, un rang une seule fois ; biographie et images bornées, parties avec la fiche', () => {
  const db = baseAvant();
  db.exec(MIGRATION);
  db.exec('PRAGMA foreign_keys = ON');
  const dieu = db.prepare('INSERT INTO personnage_dieu (personnage_id, dieu_id, rang) VALUES (?, ?, ?)');
  assert.throws(() => dieu.run('avec', 'mora', 2), /UNIQUE/);
  assert.throws(() => dieu.run('avec', 'pas-de-dieu-choisi', 1), /UNIQUE/);
  assert.throws(() => dieu.run('avec', 'inconnu', 2), /FOREIGN KEY/);

  const bio = db.prepare("UPDATE personnage SET biographie = ? WHERE id = 'avec'");
  for (const texte of ['', 'é'.repeat(6001)]) assert.throws(() => bio.run(texte), /personnage_biographie_longueur/);
  bio.run('é'.repeat(6000));

  const image = db.prepare('INSERT INTO personnage_biographie_image (personnage_id, empreinte, image) VALUES (?, ?, ?)');
  const uneImage = (taille) => 'data:image/webp;base64,'.padEnd(taille, 'A');
  assert.throws(() => image.run('avec', EMPREINTE, uneImage(300001)), /CHECK/);
  assert.throws(() => image.run('avec', EMPREINTE, 'https://exemple.test/i.webp'), /CHECK/);
  assert.throws(() => image.run('avec', 'ABCDEF', uneImage(100)), /CHECK/);
  image.run('avec', EMPREINTE, uneImage(300000));
  assert.throws(() => image.run('avec', EMPREINTE, uneImage(100)), /UNIQUE/);

  db.prepare("DELETE FROM personnage WHERE id = 'avec'").run();
  assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_biographie_image').get().n, 0);
  assert.deepEqual(dieux(db).map((l) => l.personnage_id), ['pas-de-dieu']);
});
