// Migration 0156 (chantier 5 de la correction de la base, tranche 2 ; constat F7) : le détail d'une ligne de note de version (une case lue en morceaux, valeur de
// base et expression de NM) n'est plus un JSON dans `note_version_ligne.parties` mais des lignes de `note_version_ligne_partie` (version, rang, n), dans l'ordre.
//   - lib/notes-de-version.mjs#lignesDeNotes lit les deux structures et rend `parties` en liste (le rendu, lib/notes-de-version-rendu.mjs, est inchangé) ;
//   - #ecrireUneLigneDeNote écrit dans la table (ou en JSON dans une base d'avant) : le calculateur produit toujours une liste ;
//   - serveur/paquet.mjs#reporterPaquet : un paquet bâti avant la 0156 (JSON) et un paquet neuf (table) donnent les mêmes morceaux dans la base vivante, sans perte ;
//   - la base courante : chaque morceau a sa ligne, aucune ligne n'a de morceaux sans eux, l'ordre est celui de n.
//   node --test test/notes-de-version-parties.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { reporterPaquet } from '../serveur/paquet.mjs';
import { cheminBase, ouvrirBase } from '../src/lib/donnees.mjs';
import { ecrireUneLigneDeNote, lignesDeNotes } from '../src/lib/notes-de-version.mjs';
import { htmlDeLaNote } from '../src/lib/notes-de-version-rendu.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { versionLibre } from './aide-mise-a-jour.mjs';

const racine = dossierTemporaire('notes-de-version-parties');
let n = 0;

const PARTIES = [
  { partie: 'valeur', avant: '10', apres: '12', sens: 'amelioration' },
  { partie: 'nm', avant: null, apres: '(NM 2)', sens: 'neutre' },
  { partie: 'nm', avant: '(NM 1)', apres: null, sens: 'affaiblissement' },
];
const ligneDEssai = (version, rang, parties) => ({ version, rang, domaine: 'sorts', groupe: 'G', entite: `E${rang}`, champ: 'Coût', nature: 'modifie', avant: 'a', apres: 'b', sens: 'neutre',
  parties, table_nom: 'sort', cle: JSON.stringify({ id: `s${rang}` }), colonne: 'cout' });

/** Une base minimale, dans la structure d'AVANT la 0156 (colonne JSON `parties`) ou d'APRÈS (table des morceaux). */
function petiteBase(avant) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(`CREATE TABLE note_version (version TEXT PRIMARY KEY, publiee_le TEXT, depuis TEXT, texte TEXT, lot TEXT, exemple INTEGER NOT NULL DEFAULT 0) STRICT;
    CREATE TABLE note_version_ligne (version TEXT NOT NULL REFERENCES note_version(version) ON DELETE CASCADE, rang INTEGER NOT NULL, domaine TEXT NOT NULL, groupe TEXT,
      entite TEXT NOT NULL, champ TEXT, nature TEXT NOT NULL, avant TEXT, apres TEXT, sens TEXT NOT NULL, ${avant ? 'parties TEXT, ' : ''}table_nom TEXT, cle TEXT, colonne TEXT,
      PRIMARY KEY (version, rang)) STRICT;`);
  if (!avant) {
    db.exec(`CREATE TABLE note_version_ligne_partie (version TEXT NOT NULL, rang INTEGER NOT NULL, n INTEGER NOT NULL, partie TEXT NOT NULL, avant TEXT, apres TEXT, sens TEXT NOT NULL,
      PRIMARY KEY (version, rang, n), FOREIGN KEY (version, rang) REFERENCES note_version_ligne (version, rang) ON DELETE CASCADE) STRICT, WITHOUT ROWID`);
  }
  db.prepare("INSERT INTO note_version (version, publiee_le, lot) VALUES ('9.1', '2026-12-01', 'l')").run();
  return db;
}

test('lignesDeNotes et ecrireUneLigneDeNote : la liste de morceaux fait l’aller-retour, dans l’ordre, dans les deux structures ; une ligne sans détail n’en a pas', () => {
  for (const avant of [true, false]) {
    const db = petiteBase(avant);
    ecrireUneLigneDeNote(db, ligneDEssai('9.1', 1, PARTIES));
    ecrireUneLigneDeNote(db, ligneDEssai('9.1', 2, null));
    const lues = lignesDeNotes(db);
    assert.deepEqual(lues.map((l) => l.parties), [PARTIES, null], avant ? 'structure d’avant (JSON)' : 'structure d’après (table)');
    assert.deepEqual(lignesDeNotes(db, '9.1').length, 2);
    assert.deepEqual(lignesDeNotes(db, '8.8'), []);
    if (!avant) {
      assert.deepEqual(db.prepare('SELECT n, partie, avant, apres, sens FROM note_version_ligne_partie WHERE rang = 1 ORDER BY n').all().map((r) => ({ ...r })),
        PARTIES.map((p, i) => ({ n: i + 1, partie: p.partie, avant: p.avant, apres: p.apres, sens: p.sens })));
      db.prepare('DELETE FROM note_version_ligne WHERE rang = 1').run();
      assert.equal(db.prepare('SELECT count(*) AS c FROM note_version_ligne_partie').get().c, 0, 'les morceaux partent avec leur ligne (cascade)');
    }
    db.close();
  }
});

test('le rendu de la note ne change pas : les morceaux lus de la table sont ceux de la liste', () => {
  const dessus = petiteBase(true);
  const dessous = petiteBase(false);
  for (const db of [dessus, dessous]) ecrireUneLigneDeNote(db, ligneDEssai('9.1', 1, PARTIES));
  const note = { version: '9.1', publiee_le: '2026-12-01', depuis: null, texte: null };
  const html = (db) => htmlDeLaNote(note, lignesDeNotes(db, '9.1'), { niveau: 2 });
  assert.equal(html(dessous), html(dessus));
  assert.match(html(dessous), /nv-partie/);
  dessus.close();
  dessous.close();
});

test('reporterPaquet : un paquet d’avant la 0156 (JSON) et un paquet neuf (table) reportent les mêmes morceaux dans la base vivante remplie, sans perte', () => {
  const { chemin } = preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'vivante') });
  const vivante = ouvrirBaseVivante(chemin);
  const avantTout = vivante.prepare('SELECT count(*) AS c FROM note_version_ligne_partie').get().c;
  const lignesDAvant = vivante.prepare('SELECT count(*) AS c FROM note_version_ligne').get().c;
  const versions = [];
  for (const avant of [true, false]) {
    const version = versionLibre(vivante, versions.at(-1) ?? '0.2');
    versions.push(version);
    const lot = `lot-0156-${(n += 1)}`;
    const fichier = join(racine, `paquet-${n}.db`);
    paquetFichier(avant, version, lot, fichier);
    const bilan = reporterPaquet(vivante, fichier, { lot });
    assert.deepEqual([bilan.version, bilan.deja], [version, false]);
    const lues = lignesDeNotes(vivante, version);
    assert.deepEqual(lues.map((l) => l.rang), [1, 2, 3]);
    assert.deepEqual(lues.map((l) => l.parties), [PARTIES, null, PARTIES.slice(0, 1)], avant ? 'paquet d’avant (JSON converti)' : 'paquet neuf (table)');
    assert.equal(vivante.prepare('SELECT count(*) AS c FROM note_version_ligne_partie WHERE version = ?').get(version).c, PARTIES.length + 1, 'aucun morceau perdu ni doublé');
    // idempotent : un second report ne réécrit rien
    assert.equal(reporterPaquet(vivante, fichier, { lot }).deja, true);
    assert.equal(vivante.prepare('SELECT count(*) AS c FROM note_version_ligne_partie WHERE version = ?').get(version).c, PARTIES.length + 1);
  }
  assert.equal(vivante.prepare('SELECT count(*) AS c FROM note_version_ligne_partie').get().c, avantTout + 2 * (PARTIES.length + 1), 'les notes déjà là n’ont pas bougé');
  assert.equal(vivante.prepare('SELECT count(*) AS c FROM note_version_ligne').get().c, lignesDAvant + 6);
  assert.deepEqual(vivante.prepare('PRAGMA foreign_key_check').all(), []);
  vivante.close();
});

/** Écrit à `fichier` le paquet d'essai : la note de `version` (lot `lot`) et ses lignes, dans la structure d'avant la 0156 (JSON) ou d'après (table). */
function paquetFichier(avant, version, lot, fichier) {
  const db = petiteBase(avant);
  db.prepare('DELETE FROM note_version').run();
  db.prepare('INSERT INTO note_version (version, publiee_le, depuis, texte, lot, exemple) VALUES (?, ?, NULL, NULL, ?, 0)').run(version, '2026-12-02', lot);
  ecrireUneLigneDeNote(db, ligneDEssai(version, 1, PARTIES));
  ecrireUneLigneDeNote(db, ligneDEssai(version, 2, null));
  ecrireUneLigneDeNote(db, ligneDEssai(version, 3, PARTIES.slice(0, 1)));
  db.exec(`CREATE TABLE historique_modification (lot_id TEXT, rang INTEGER, fait_le TEXT, resume TEXT, version TEXT, table_nom TEXT, cle TEXT, operation TEXT, avant TEXT, apres TEXT,
    nature TEXT, decision TEXT)`);
  db.exec(`VACUUM INTO '${fichier.replace(/'/g, "''")}'`);
  db.close();
}

test('la base courante : chaque ligne qui a un détail l’a en morceaux consécutifs 1, 2…, et lignesDeNotes les lit dans l’ordre', () => {
  const db = ouvrirBase({ sansExemples: false });
  const morceaux = db.prepare('SELECT version, rang, n FROM note_version_ligne_partie ORDER BY version, rang, n').all();
  const parLigne = new Map();
  for (const m of morceaux) parLigne.set(`${m.version}/${m.rang}`, [...(parLigne.get(`${m.version}/${m.rang}`) ?? []), m.n]);
  for (const [ligne, ns] of parLigne) assert.deepEqual(ns, ns.map((_, i) => i + 1), `${ligne} : n consécutifs`);
  assert.deepEqual(db.prepare('SELECT m.version FROM note_version_ligne_partie m LEFT JOIN note_version_ligne l ON l.version = m.version AND l.rang = m.rang WHERE l.version IS NULL').all(), []);
  const lues = lignesDeNotes(db);
  assert.equal(lues.filter((l) => l.parties).length, parLigne.size);
  assert.ok(!db.prepare('PRAGMA table_info("note_version_ligne")').all().some((c) => c.name === 'parties'), 'plus de colonne JSON');
});
