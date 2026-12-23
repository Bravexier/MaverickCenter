// Migration 0191 (décision R416) : le nom de l'auteur d'un lot survit à son compte ; l'effacement du compte n'est plus bloqué par ses lots.
//   node --test test/db-0191-auteur-du-lot-garde-son-nom.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { poserUnCompte } from './aide-compte-d-essai.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0191-auteur-du-lot-garde-son-nom.sql', import.meta.url), 'utf8');
const NOMS = ['modification_lot_auteur_nom_ajout', 'utilisateur_garde_le_nom_des_lots'];

function baseDuSchema() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}
let n = 0;
function poserUnLot(db, auteur, nom) {
  const id = `lot-${(n += 1)}`;
  db.prepare("INSERT INTO modification_lot (id, fait_le, auteur_id, auteur_nom, resume) VALUES (?, '2026-12-01T00:00:00Z', ?, ?, 'essai')").run(id, auteur, nom);
  return id;
}
const lire = (db, id) => db.prepare('SELECT auteur_id, auteur_nom FROM modification_lot WHERE id = ?').get(id);

test('0191 (R416) : effacer le compte d’un auteur ne bloque pas ; le nom reste, auteur_id devient NULL', () => {
  const db = baseDuSchema();
  poserUnCompte(db, 'u-auteur', 'Nom du moment');
  poserUnCompte(db, 'u-autre', 'Autre');
  const lot = poserUnLot(db, 'u-auteur', 'Nom du moment');
  const lotAutre = poserUnLot(db, 'u-autre', 'Autre');
  db.prepare("INSERT INTO modification (lot_id, rang, table_nom, cle, operation, apres, etat) VALUES (?, 1, 'page', '{\"id\":\"x\"}', 'inserer', '{}', 'en_attente')").run(lot);
  db.prepare("DELETE FROM utilisateur WHERE id = 'u-auteur'").run();
  assert.deepEqual({ ...lire(db, lot) }, { auteur_id: null, auteur_nom: 'Nom du moment' });
  assert.deepEqual({ ...lire(db, lotAutre) }, { auteur_id: 'u-autre', auteur_nom: 'Autre' }, 'le lot d’un autre compte est intact');
  assert.equal(db.prepare('SELECT count(*) AS c FROM modification WHERE lot_id = ?').get(lot).c, 1, 'les lignes du lot restent');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('0191 (R416) : le nom posé à l’ouverture est gardé même si le compte a été renommé depuis', () => {
  const db = baseDuSchema();
  poserUnCompte(db, 'u-a', 'Ancien nom');
  const lot = poserUnLot(db, 'u-a', 'Ancien nom');
  db.prepare("UPDATE utilisateur SET nom_affichage = 'Nouveau nom' WHERE id = 'u-a'").run();
  db.prepare("DELETE FROM utilisateur WHERE id = 'u-a'").run();
  assert.equal(lire(db, lot).auteur_nom, 'Ancien nom');
});

test('0191 (R416) : un lot ajouté sans nom reçoit celui du compte ; sans auteur, il reste sans nom', () => {
  const db = baseDuSchema();
  poserUnCompte(db, 'u-a', 'Le nom');
  assert.deepEqual({ ...lire(db, poserUnLot(db, 'u-a', null)) }, { auteur_id: 'u-a', auteur_nom: 'Le nom' });
  assert.deepEqual({ ...lire(db, poserUnLot(db, null, null)) }, { auteur_id: null, auteur_nom: null });
  assert.throws(() => poserUnLot(db, null, ''), /CHECK/);
  // Un lot dont le compte est effacé sans nom posé reçoit le nom du compte (secours du déclencheur d’effacement).
  const lot = poserUnLot(db, 'u-a', null);
  db.prepare('UPDATE modification_lot SET auteur_nom = NULL WHERE id = ?').run(lot);
  db.prepare("DELETE FROM utilisateur WHERE id = 'u-a'").run();
  assert.deepEqual({ ...lire(db, lot) }, { auteur_id: null, auteur_nom: 'Le nom' });
});

test('0191 : la migration, jouée sur l’ancienne forme, remplit les lots existants et donne les mêmes déclencheurs que le schéma', () => {
  const ancien = new DatabaseSync(':memory:');
  ancien.exec('PRAGMA foreign_keys = ON');
  ancien.exec(SCHEMA.replace(/,((?:\n\s*--[^\n]*)*)\n  auteur_nom TEXT[\s\S]*?\) STRICT;/, '$1\n) STRICT;').replace(/CREATE TRIGGER (modification_lot_auteur_nom_ajout|utilisateur_garde_le_nom_des_lots)[\s\S]*?\nEND;\n/g, ''));
  assert.ok(!ancien.prepare('PRAGMA table_info(modification_lot)').all().some((c) => c.name === 'auteur_nom'), 'l’essai part de la forme d’avant');
  poserUnCompte(ancien, 'u-a', 'Un nom');
  ancien.prepare("INSERT INTO modification_lot (id, fait_le, auteur_id, resume) VALUES ('ancien-1', '2026-12-01T00:00:00Z', 'u-a', 'essai')").run();
  ancien.prepare("INSERT INTO modification_lot (id, fait_le, resume) VALUES ('ancien-2', '2026-12-01T00:00:00Z', 'essai')").run();
  ancien.exec(MIGRATION);
  assert.deepEqual({ ...lire(ancien, 'ancien-1') }, { auteur_id: 'u-a', auteur_nom: 'Un nom' });
  assert.deepEqual({ ...lire(ancien, 'ancien-2') }, { auteur_id: null, auteur_nom: null });
  const neuf = baseDuSchema();
  const lister = (db) => db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND name IN (?, ?) ORDER BY name").all(...NOMS).map((t) => ({ ...t }));
  assert.equal(lister(neuf).length, 2);
  assert.deepEqual(lister(ancien), lister(neuf));
});
