// Migration 0181 (chantier 13 de la correction de la base, constats F3, F8 et F10 de la relecture du 2026-12-14) : lot_de_changements.contenu ne recopie plus
// l'en-tête que portent ses colonnes (F3) ; note_version_ligne.cle est NULL pour une ligne agrégée (F8) et ses clés suivent l'ordre de la clé primaire
// de leur table (F10). La migration se rejoue sur une base remise dans sa forme d'avant (schéma 180), avec des lignes d'essai : aucune valeur de l'extrait.
//   node --test test/db-0181-journal-sans-doublons.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { contenuADeposer, lireUnLot, texteDuLotDepose } from '../src/lib/lot-de-changements.mjs';
import { cleCanonique, ecrireUneLigneDeNote } from '../src/lib/notes-de-version.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0181-journal-sans-doublons.sql', import.meta.url), 'utf8');

/** La définition de note_version_ligne dans le schéma courant, puis telle que la 0180 la laissait (sans le refus de l'objet vide). */
const NOTE_LIGNE = SCHEMA.match(/CREATE TABLE note_version_ligne \([\s\S]*?\) STRICT;/)[0];
const NOTE_LIGNE_AVANT = NOTE_LIGNE.replace(" AND cle <> '{}'", '');

function baseAvant() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.notEqual(NOTE_LIGNE, NOTE_LIGNE_AVANT, 'le schéma courant refuse l’objet vide');
  db.exec('DROP TABLE note_version_ligne_partie; DROP TABLE note_version_ligne');
  db.exec(NOTE_LIGNE_AVANT);
  db.exec(SCHEMA.match(/CREATE TABLE note_version_ligne_partie \([\s\S]*?\) STRICT, WITHOUT ROWID;/)[0]);
  db.exec('PRAGMA foreign_keys = OFF');
  return db;
}

const LOT = { format: 'maverick-lot/1', operations: [{ table: 'page', cle: { id: 'p' }, operation: 'modifier', avant: { titre: 'a' }, apres: { titre: 'b' } }] };

function jeuDEssai() {
  const db = baseAvant();
  const lot = db.prepare(`INSERT INTO lot_de_changements (id, depose_le, titre, nature, decision, auteur, contenu, etat)
    VALUES (?, '2026-12-01T10:00:00Z', ?, ?, ?, ?, ?, 'propose')`);
  lot.run('l1', 'Titre', 'decision', 'R381', 'Claude', JSON.stringify({ titre: 'Titre', nature: 'decision', decision: 'R381', auteur: 'Claude', ...LOT }));
  lot.run('l2', 'Titre', 'source', null, null, JSON.stringify({ titre: ' Titre ', nature: 'source', decision: null, auteur: '  ', ...LOT }));
  lot.run('l3', 'Titre', 'code', null, null, JSON.stringify({ titre: 'Titre', nature: 'code', ...LOT }));
  db.prepare("INSERT INTO note_version (version, publiee_le, exemple) VALUES ('0.4', '2026-10-24', 0)").run();
  const ligne = db.prepare(`INSERT INTO note_version_ligne (version, rang, domaine, entite, champ, nature, avant, apres, sens, table_nom, cle)
    VALUES ('0.4', ?, 'bestiaire', ?, NULL, 'ajoute', NULL, 'x', 'neutre', ?, ?)`);
  ligne.run(1, '3 monstres', 'monstre', '{}');
  ligne.run(2, 'Butin', 'monstre_butin', JSON.stringify({ categorie: 'boss', espece_id: 'e', rang: 8 }));
  ligne.run(3, 'Onglet', 'race_onglet', JSON.stringify({ race_id: 'r', rang: 2 }));
  ligne.run(4, 'Sans clé', null, null);
  ligne.run(5, 'Clé vraie', 'monstre', JSON.stringify({ id: 'm', drapeau: true, n: 1.5 }));
  db.prepare("INSERT INTO note_version_ligne_partie (version, rang, n, partie, avant, apres, sens) VALUES ('0.4', 2, 1, 'valeur', NULL, 'x', 'neutre')").run();
  return db;
}

const cleDe = (db, rang) => db.prepare("SELECT cle FROM note_version_ligne WHERE version = '0.4' AND rang = ?").get(rang).cle;

test('0181 : le contenu d’un lot perd l’en-tête que disent ses colonnes, garde ce qui en diffère au caractère près', () => {
  const db = jeuDEssai();
  db.exec(MIGRATION);
  const contenu = (id) => JSON.parse(db.prepare('SELECT contenu FROM lot_de_changements WHERE id = ?').get(id).contenu);
  assert.deepEqual(contenu('l1'), LOT);
  assert.deepEqual(contenu('l2'), { titre: ' Titre ', auteur: '  ', ...LOT });
  assert.deepEqual(contenu('l3'), LOT);
  // relu par le service : le même lot qu'avant, en-tête compris
  const relu = (id) => lireUnLot(texteDuLotDepose(db.prepare('SELECT * FROM lot_de_changements WHERE id = ?').get(id)));
  assert.deepEqual(relu('l1'), { titre: 'Titre', nature: 'decision', decision: 'R381', auteur: 'Claude', ...LOT });
  assert.equal(relu('l2').titre, ' Titre ');
  assert.equal(relu('l2').auteur, '  ');
  assert.equal(relu('l2').nature, 'source');
});

test('0181 : clé NULL pour une ligne agrégée, clés rangées dans l’ordre de la clé primaire, rien de perdu', () => {
  const db = jeuDEssai();
  db.exec(MIGRATION);
  assert.equal(db.prepare('SELECT count(*) AS n FROM note_version_ligne').get().n, 5);
  assert.equal(cleDe(db, 1), null);
  assert.equal(cleDe(db, 2), JSON.stringify({ espece_id: 'e', rang: 8, categorie: 'boss' }));
  assert.equal(cleDe(db, 3), JSON.stringify({ race_id: 'r', rang: 2 }), 'table retirée : ordre gardé');
  assert.equal(cleDe(db, 4), null);
  assert.equal(cleDe(db, 5), JSON.stringify({ id: 'm', drapeau: true, n: 1.5 }), 'types JSON gardés');
  assert.equal(db.prepare('SELECT count(*) AS n FROM note_version_ligne_partie').get().n, 1);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.throws(() => db.prepare("UPDATE note_version_ligne SET cle = '{}' WHERE rang = 2").run(), /CHECK/);
});

test('0181 : la table refaite est celle du schéma', () => {
  const db = jeuDEssai();
  db.exec(MIGRATION);
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'note_version_ligne'").get().sql;
  const net = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').replace(/note_version_ligne_nouvelle|"note_version_ligne"/g, 'note_version_ligne').replace(/ STRICT;?$/, '').trim();
  assert.equal(net(sql), net(NOTE_LIGNE));
});

test('contenuADeposer et texteDuLotDepose : l’aller-retour rend le lot déposé', () => {
  for (const corps of [
    { titre: 'T', nature: 'source', ...LOT },
    { titre: ' T', nature: 'decision', decision: 'R1', auteur: 'A', ...LOT },
    { titre: 'T', nature: 'code', decision: null, auteur: '', operations: [] },
  ]) {
    const colonnes = { titre: corps.titre.trim(), nature: corps.nature, decision: corps.decision ?? null, auteur: corps.auteur?.trim() || null };
    const contenu = JSON.parse(contenuADeposer(corps, colonnes));
    for (const k of ['titre', 'nature', 'decision', 'auteur']) if (k in contenu) assert.notEqual(contenu[k] ?? null, colonnes[k], `${k} gardé seulement s’il diffère`);
    const relu = JSON.parse(texteDuLotDepose({ ...colonnes, contenu: JSON.stringify(contenu) }));
    const attendu = Object.fromEntries(Object.entries(corps).filter(([k, v]) => !(['decision', 'auteur'].includes(k) && v === null)));
    assert.deepEqual(relu, attendu);
  }
  assert.equal(texteDuLotDepose({ titre: 'T', nature: 'code', contenu: 'pas du JSON' }), 'pas du JSON');
});

test('cleCanonique et ecrireUneLigneDeNote : forme enregistrée d’une clé de note (paquet neuf ou ancien)', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.equal(cleCanonique(db, 'monstre', '{}'), null);
  assert.equal(cleCanonique(db, 'monstre', null), null);
  assert.equal(cleCanonique(db, 'monstre_butin', { rang: 1, categorie: 'boss', espece_id: 'e' }), '{"espece_id":"e","rang":1,"categorie":"boss"}');
  assert.equal(cleCanonique(db, 'table_retiree', '{"b":1,"a":2}'), '{"b":1,"a":2}');
  db.prepare("INSERT INTO note_version (version, publiee_le, exemple) VALUES ('0.9', '2026-12-19', 0)").run();
  const base = { version: '0.9', domaine: 'bestiaire', entite: 'x', nature: 'ajoute', apres: 'x', sens: 'neutre', table_nom: 'monstre_butin' };
  ecrireUneLigneDeNote(db, { ...base, rang: 1, cle: '{}' });
  ecrireUneLigneDeNote(db, { ...base, rang: 2, cle: '{"categorie":"boss","espece_id":"e","rang":1}' });
  assert.equal(db.prepare("SELECT cle FROM note_version_ligne WHERE version = '0.9' AND rang = 1").get().cle, null);
  assert.equal(db.prepare("SELECT cle FROM note_version_ligne WHERE version = '0.9' AND rang = 2").get().cle, '{"espece_id":"e","rang":1,"categorie":"boss"}');
});
