// Migration 0182 (chantier 13 de la correction de la base, constats F2 et F9 de la relecture du 2026-12-14) : une ligne de modification livrée quitte le journal
// (elle ne vit plus que dans historique_modification, F2) ; note_version.lot et note_version_brouillon.lot deviennent livraison_id (F9). La migration se rejoue
// sur une base remise dans sa forme d'avant (schéma 181), avec des lignes d'essai : aucune valeur de l'extrait.
//   node --test test/db-0182-journal-livre-et-livraison.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { integrerLivrees } from '../serveur/base-vivante.mjs';
import { colonneDeLaLivraison, noteLivree } from '../serveur/paquet.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0182-journal-livre-et-livraison.sql', import.meta.url), 'utf8');

/** Une base dans sa forme d'avant la 0182 : la colonne `lot` et l'index `note_version_lot`. */
function baseAvant() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('DROP INDEX note_version_livraison');
  db.exec('ALTER TABLE note_version RENAME COLUMN livraison_id TO lot; ALTER TABLE note_version_brouillon RENAME COLUMN livraison_id TO lot');
  db.exec('CREATE UNIQUE INDEX note_version_lot ON note_version (lot) WHERE lot IS NOT NULL AND exemple = 0');
  return db;
}

const INSTANT = '2026-12-01T10:00:00Z';

/** Un journal d'essai : une ligne de chaque sorte, livrée (dans l'historique) ou non. Rend le nombre de lignes par (état, livrée). */
function jeuDEssai() {
  const db = baseAvant();
  const lot = db.prepare('INSERT INTO modification_lot (id, fait_le, resume) VALUES (?, ?, ?)');
  const ligne = db.prepare(`INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat, detail)
    VALUES (?, ?, 'page', '{"id":"a"}', 'modifier', '{"titre":"x"}', '{"titre":"y"}', ?, ?)`);
  const trace = db.prepare(`INSERT INTO historique_modification (lot_id, rang, table_nom, cle, operation, avant, apres)
    VALUES (?, ?, 'page', '{"id":"a"}', 'modifier', '{"titre":"x"}', '{"titre":"y"}')`);
  for (const id of ['l1', 'l2', 'l3', 'l4']) lot.run(id, INSTANT, `Lot ${id}`);
  db.prepare("INSERT INTO historique_lot (lot_id, fait_le, resume, nature, decision, version) VALUES ('l1', ?, 'Lot l1', 'saisie', NULL, NULL), ('l2', ?, 'Lot l2', 'saisie', NULL, NULL)").run(INSTANT, INSTANT);
  // l1 : lignes livrées (historique), l'une encore « en attente » ou en « conflit » dans le journal, l'autre « integree » ; l2 : « integree » livrée
  ligne.run('l1', 1, 'integree', null); trace.run('l1', 1);
  ligne.run('l1', 2, 'en_attente', null); trace.run('l1', 2);
  ligne.run('l1', 3, 'conflit', 'raison'); trace.run('l1', 3);
  ligne.run('l2', 1, 'integree', null); trace.run('l2', 1);
  // l3 : « integree » trouvée déjà faite par le rejeu, jamais livrée ; l4 : en attente et en conflit, jamais livrées
  ligne.run('l3', 1, 'integree', null);
  ligne.run('l4', 1, 'en_attente', null);
  ligne.run('l4', 2, 'conflit', 'autre raison');
  db.prepare("INSERT INTO note_version (version, publiee_le, lot, exemple) VALUES ('0.4', '2026-10-24', 'liv-1', 0), ('0.5', '2026-10-25', 'liv-1', 1), ('0.6', '2026-10-26', NULL, 0)").run();
  db.prepare("INSERT INTO note_version_brouillon (id, texte, lot) VALUES (1, 'texte', 'liv-2')").run();
  return db;
}

const compte = (db, etat) => db.prepare('SELECT count(*) AS n FROM modification WHERE etat = ?').get(etat).n;
const lignes = (db) => db.prepare('SELECT lot_id, rang, etat FROM modification ORDER BY lot_id, rang').all().map((l) => ({ ...l }));

test('0182 : seules les lignes « integree » déjà dans l’historique quittent le journal', () => {
  const db = jeuDEssai();
  const enAttente = compte(db, 'en_attente');
  const conflits = compte(db, 'conflit');
  db.exec(MIGRATION);
  assert.equal(compte(db, 'en_attente'), enAttente, 'aucune ligne en attente touchée, livrée ou non');
  assert.equal(compte(db, 'conflit'), conflits, 'aucune ligne en conflit touchée, livrée ou non');
  assert.deepEqual(lignes(db), [
    { lot_id: 'l1', rang: 2, etat: 'en_attente' }, { lot_id: 'l1', rang: 3, etat: 'conflit' },
    { lot_id: 'l3', rang: 1, etat: 'integree' }, // trouvée déjà faite, jamais livrée : elle reste
    { lot_id: 'l4', rang: 1, etat: 'en_attente' }, { lot_id: 'l4', rang: 2, etat: 'conflit' },
  ]);
  assert.equal(db.prepare('SELECT count(*) AS n FROM historique_modification').get().n, 4, 'l’historique garde toutes ses lignes');
  assert.equal(db.prepare('SELECT count(*) AS n FROM modification_lot').get().n, 4, 'les en-têtes des lots restent');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('0182 : note_version.lot et note_version_brouillon.lot deviennent livraison_id, l’index partiel est refait à l’identique', () => {
  const db = jeuDEssai();
  db.exec(MIGRATION);
  for (const table of ['note_version', 'note_version_brouillon']) {
    const colonnes = db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map((c) => c.name);
    assert.ok(colonnes.includes('livraison_id') && !colonnes.includes('lot'), table);
  }
  assert.deepEqual(db.prepare('SELECT version, livraison_id FROM note_version ORDER BY version').all().map((n) => [n.version, n.livraison_id]),
    [['0.4', 'liv-1'], ['0.5', 'liv-1'], ['0.6', null]], 'les valeurs sont gardées');
  assert.equal(db.prepare('SELECT livraison_id FROM note_version_brouillon').get().livraison_id, 'liv-2');
  // la base migrée a la structure du schéma courant (index compris)
  const neuve = new DatabaseSync(':memory:');
  neuve.exec(SCHEMA);
  const objets = (b) => Object.fromEntries(b.prepare("SELECT type || ':' || name AS k, sql FROM sqlite_master WHERE name IN ('note_version', 'note_version_brouillon', 'note_version_livraison', 'note_version_lot')").all().map((o) => [o.k, o.sql.replace(/\s+/g, ' ')]));
  assert.deepEqual(Object.keys(objets(db)).sort(), Object.keys(objets(neuve)).sort());
  assert.equal(objets(db)['index:note_version_livraison'], objets(neuve)['index:note_version_livraison']);
  // le garde-fou tient : une livraison n'a qu'une note réelle
  assert.throws(() => db.prepare("INSERT INTO note_version (version, publiee_le, livraison_id, exemple) VALUES ('0.7', '2026-10-27', 'liv-1', 0)").run(), /UNIQUE/);
  // la lecture par livraison est une recherche par l'index
  const plan = db.prepare('EXPLAIN QUERY PLAN SELECT 1 FROM note_version WHERE livraison_id = ? AND exemple = 0').all('liv-1').map((r) => r.detail).join();
  assert.match(plan, /USING (COVERING )?INDEX note_version_livraison/);
});

test('0182 : integrerLivrees retire du journal les lignes que l’historique a (en attente, en conflit ou intégrées) et dit combien', () => {
  const db = jeuDEssai();
  db.exec(MIGRATION); // les « integree » livrées sont déjà parties
  // une livraison apporte l1 rang 2 (en attente), l1 rang 3 (en conflit) et l4 rang 1 (en attente)
  db.prepare("INSERT INTO historique_lot (lot_id, fait_le, resume, nature, decision, version) VALUES ('l4', ?, 'Lot l4', 'saisie', NULL, '0.4') ON CONFLICT DO NOTHING").run(INSTANT);
  db.prepare(`INSERT INTO historique_modification (lot_id, rang, table_nom, cle, operation, avant, apres) VALUES ('l4', 1, 'page', '{"id":"a"}', 'modifier', '{"titre":"x"}', '{"titre":"y"}')`).run();
  assert.equal(integrerLivrees(db), 3);
  assert.deepEqual(lignes(db), [{ lot_id: 'l3', rang: 1, etat: 'integree' }, { lot_id: 'l4', rang: 2, etat: 'conflit' }]);
  assert.equal(integrerLivrees(db), 0, 'idempotent');
  assert.equal(db.prepare('SELECT count(*) AS n FROM modification_lot').get().n, 4, 'les en-têtes restent');
});

test('0182 : le DELETE est servi par la clé primaire de historique_modification', () => {
  const db = jeuDEssai();
  const plan = db.prepare(`EXPLAIN QUERY PLAN DELETE FROM modification
    WHERE EXISTS (SELECT 1 FROM historique_modification h WHERE h.lot_id = modification.lot_id AND h.rang = modification.rang)`).all().map((r) => r.detail).join(' | ');
  assert.match(plan, /SEARCH h USING (COVERING )?INDEX sqlite_autoindex_historique_modification_1 \(lot_id=\? AND rang=\?\)|SEARCH h USING PRIMARY KEY \(lot_id=\? AND rang=\?\)/);
});

test('0182 : une production ou un paquet d\'avant la 0182 (colonne `lot`) se lit encore (colonneDeLaLivraison, noteLivree)', () => {
  const ancienne = jeuDEssai();
  const neuve = new DatabaseSync(':memory:');
  neuve.exec(SCHEMA);
  assert.equal(colonneDeLaLivraison(ancienne), 'lot');
  assert.equal(colonneDeLaLivraison(neuve), 'livraison_id');
  for (const [nom, base] of [['avant', ancienne], ['apres', neuve]]) {
    if (nom === 'apres') base.prepare("INSERT INTO note_version (version, publiee_le, livraison_id, exemple) VALUES ('0.4', '2026-10-24', 'liv-1', 0)").run();
    const chemin = fichierTemporaire(`production-${nom}.db`, 'livraison-0182');
    base.exec(`VACUUM INTO '${chemin.replace(/'/g, "''")}'`);
    assert.equal(noteLivree({ disponible: true, chemin, source: 'production' }, 'liv-1'), '0.4', nom);
    assert.equal(noteLivree({ disponible: true, chemin, source: 'production' }, 'liv-inconnue'), null, nom);
  }
});
