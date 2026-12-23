// Migration 0195 (décision R457) : une illustration se retire de la galerie comme les autres images ; galerie_image est refaite sans rien perdre. La base est
// faite de data/schema.sql seul.
//   node --test test/db-0195-illustration-retiree.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';

const lire = (chemin) => readFileSync(new URL(`../../data/${chemin}`, import.meta.url), 'utf8');
const T = '2026-12-23T10:00:00Z';
const ID = 'illustration:0123456789abcdef';
const RETRAIT = "UPDATE galerie_image SET retiree_le = '2026-12-23T11:00:00Z', moderee_le = '2026-12-23T11:00:00Z' WHERE id = ?";

const baseDuSchema = () => {
  const db = new DatabaseSync(':memory:');
  db.exec(lire('schema.sql'));
  return db;
};
/** La base telle que la 0194 l'a laissée : sa table, ses index, et les lignes de deux images. */
function baseAvant() {
  const db = baseDuSchema();
  db.exec('PRAGMA foreign_keys = OFF; DROP TABLE galerie_fichier; DROP TABLE galerie_lien; DROP TABLE galerie_image');
  db.exec(lire('migrations/0194-galerie.sql'));
  db.prepare("INSERT INTO galerie_image (id, source, empreinte, titre, genre, nom, modifiee_le) VALUES (?, 'illustration', '0123456789abcdef', 'Titre', 'artiste', 'Nom', ?)").run(ID, T);
  db.prepare("INSERT INTO galerie_image (id, source, empreinte, floutee, moderee_le) VALUES ('portrait:aaaaaaaaaaaaaaaa', 'portrait', 'aaaaaaaaaaaaaaaa', 1, ?)").run(T);
  db.prepare("INSERT INTO galerie_lien (image_id, rang, url) VALUES (?, 1, 'https://exemple.test/x')").run(ID);
  db.prepare("INSERT INTO galerie_fichier (image_id, type, largeur, hauteur, vignette, contenu) VALUES (?, 'image/webp', 10, 10, ?, ?)").run(ID, Buffer.from('v'), Buffer.from('c'));
  return db;
}

test('0195 : la table refaite est celle du schéma, avec ses lignes, leurs liens et leurs fichiers', () => {
  const db = baseAvant();
  const contenu = () => ['galerie_image', 'galerie_lien', 'galerie_fichier'].map((t) => db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all());
  const avant = contenu();
  assert.throws(() => db.prepare(RETRAIT).run(ID), /galerie_image_retrait/);
  db.exec(lire('migrations/0195-illustration-retiree.sql'));
  assert.deepEqual(contenu(), avant);
  assert.deepEqual(comparerLesSchemas(db, baseDuSchema()), []);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  // les filles suivent toujours la table refaite
  db.exec('PRAGMA foreign_keys = ON');
  db.prepare('DELETE FROM galerie_image WHERE id = ?').run(ID);
  assert.deepEqual(contenu().slice(1), [[], []]);
});

test('0195 (R457) : une illustration se retire, comme les autres images', () => {
  const db = baseAvant();
  db.exec(lire('migrations/0195-illustration-retiree.sql'));
  for (const id of [ID, 'portrait:aaaaaaaaaaaaaaaa']) assert.equal(db.prepare(RETRAIT).run(id).changes, 1);
});
