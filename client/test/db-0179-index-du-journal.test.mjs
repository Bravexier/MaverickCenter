// Migration 0179 (chantier 13 de la correction de la base, première PR : requêtes du journal) : deux index, chacun pour une requête nommée, et la note de version
// d'un lot lue par l'index partiel note_version_livraison. Le plan d'une requête se lit sur le schéma vide : la base n'est jamais analysée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { viderBrouillonLivre } from '../serveur/base-vivante.mjs';

const racine = trouverRacine();
const MIGRATION = readFileSync(join(racine, 'data', 'migrations', '0179-index-du-journal.sql'), 'utf8');
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');

function schemaVide() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return db;
}
const plan = (db, sql, ...p) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...p).map((l) => l.detail).join(' | ');
const instructions = MIGRATION.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);

test('0179 : la migration n\'ajoute que deux index, sans valeur écrite', () => {
  assert.deepEqual(instructions.map((i) => i.split(' ').slice(0, 3).join(' ')),
    ['CREATE INDEX historique_modification_suppression', 'CREATE INDEX modification_lot_auteur']);
  assert.ok(!/\b(INSERT|UPDATE|DELETE)\b/i.test(instructions.join(';')));
});

test('0179 : rejouée sur le schéma 178, elle redonne les index de data/schema.sql', () => {
  const db = schemaVide();
  const attendu = schemaVide();
  try {
    db.exec('DROP INDEX historique_modification_suppression; DROP INDEX modification_lot_auteur');
    db.exec(MIGRATION);
    const index = (b) => b.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name").all().map((o) => ({ ...o }));
    assert.deepEqual(index(db), index(attendu));
  } finally {
    db.close();
    attendu.close();
  }
});

test('0179 : les requêtes nommées passent par leur index, sans parcours complet', () => {
  const db = schemaVide();
  try {
    // controles-du-contenu.mjs : les lignes supprimées par le site
    assert.match(plan(db, "SELECT avant FROM historique_modification WHERE operation = 'supprimer' AND avant IS NOT NULL"), /USING INDEX historique_modification_suppression/);
    // utilisateurs.mjs#referencesBloquantes : les lots d'un compte
    assert.match(plan(db, 'SELECT count(*) AS n FROM "modification_lot" WHERE "auteur_id" = ?', 'u'), /USING (COVERING )?INDEX modification_lot_auteur/);
    // base-vivante.mjs#viderBrouillonLivre : la note réelle d'un lot
    assert.match(plan(db, 'SELECT 1 FROM note_version WHERE livraison_id = ? AND exemple = 0', 'l'), /USING (COVERING )?INDEX note_version_livraison/);
  } finally {
    db.close();
  }
});

test('0179 : l\'effacement d\'un compte vérifie la clé du journal par l\'index (pas de parcours de modification_lot)', () => {
  const db = schemaVide();
  try {
    const p = db.prepare('EXPLAIN DELETE FROM utilisateur WHERE id = ?').all('u');
    // la vérification de la clé étrangère ouvre l'index de modification_lot.auteur_id, jamais la table pour la parcourir
    const racineIndex = db.prepare("SELECT rootpage FROM sqlite_master WHERE name = 'modification_lot_auteur'").get().rootpage;
    assert.ok(p.some((l) => l.opcode === 'OpenRead' && l.p2 === racineIndex), 'index ouvert pour la clé étrangère');
  } finally {
    db.close();
  }
});

test('viderBrouillonLivre : seule la note réelle du lot vide le brouillon, pas une note d\'exemple', () => {
  const db = schemaVide();
  try {
    db.exec("INSERT INTO note_version_brouillon (id, texte, livraison_id) VALUES (1, 'x', 'lot-a')");
    db.exec("INSERT INTO note_version (version, publiee_le, livraison_id, exemple) VALUES ('0.1', '2026-10-11', 'lot-a', 1)");
    viderBrouillonLivre(db);
    assert.equal(db.prepare('SELECT count(*) AS n FROM note_version_brouillon').get().n, 1, 'une note d\'exemple ne livre rien');
    db.exec("INSERT INTO note_version (version, publiee_le, livraison_id, exemple) VALUES ('0.2', '2026-10-12', 'lot-a', 0)");
    viderBrouillonLivre(db);
    assert.equal(db.prepare('SELECT count(*) AS n FROM note_version_brouillon').get().n, 0, 'la note réelle du lot le vide');
  } finally {
    db.close();
  }
});
