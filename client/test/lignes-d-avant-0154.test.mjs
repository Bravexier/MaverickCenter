// Migrations 0153 et 0154 (chantier 5, tranche 1) : les lots, le journal et l'historique d'avant citent les capacités, attaques et types de carte de monstre par
// leur ancienne clé ({ monstre_id, rang }, { monstre_id, attaque_rang, rang }, { monstre_id, rang, numero }) ; lib/lignes-d-avant-0154.mjs les traduit vers la
// clé d'aujourd'hui (id du parent), pour que l'historique se lise (lireHistorique ne doit pas lever « clé incomplète ») et que les lots restent rejouables
// et annulables (R291). Aucun texte de règle : seulement des identifiants et des rangs.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { attaquesDesCartes } from '../src/lib/bestiaire-db.mjs';
import { cleDeLigne, lireHistorique } from '../src/lib/historique-site.mjs';
import { idDeSousLigneDeMonstre, ligneDAujourdhui, operationDAujourdhui } from '../src/lib/lignes-d-avant-0154.mjs';
import { controlerLeLot, FORMAT_DU_LOT, lireUnLot } from '../src/lib/lot-de-changements.mjs';

const M = 'monstres/essai#carte:essai';

test('traduction d’une ligne : les anciennes clés deviennent l’id du parent, les clés d’aujourd’hui passent telles quelles', () => {
  assert.equal(idDeSousLigneDeMonstre(M, 'attaque', 3), `${M}#attaque:3`);
  assert.deepEqual(ligneDAujourdhui('monstre_attaque_type', { monstre_id: M, attaque_rang: 2, rang: 1, type: 'estoc', libelle: 'estoc' }),
    { attaque_id: `${M}#attaque:2`, rang: 1, type: 'estoc', libelle_ecriture: null });
  // la 0192 : un libellé qui diffère du type est l'écriture d'origine ; une ligne d'aujourd'hui passe telle quelle
  assert.deepEqual(ligneDAujourdhui('monstre_attaque_type', { attaque_id: `${M}#attaque:2`, rang: 1, type: 'foudre', libelle: 'Foudre' }),
    { attaque_id: `${M}#attaque:2`, rang: 1, type: 'foudre', libelle_ecriture: 'Foudre' });
  const deAujourdhui = { attaque_id: `${M}#attaque:2`, rang: 1, type: 'foudre', libelle_ecriture: 'Foudre' };
  assert.equal(ligneDAujourdhui('monstre_attaque_type', deAujourdhui), deAujourdhui);
  assert.deepEqual(ligneDAujourdhui('monstre_capacite_valeur', { monstre_id: M, rang: 4, numero: 2, valeur: 7 }), { capacite_id: `${M}#capacite:4`, numero: 2, valeur: 7 });
  // une attaque ou une capacité : sa clé n'est plus que l'id ; sa ligne garde tout et gagne l'id
  assert.deepEqual(ligneDAujourdhui('monstre_attaque', { monstre_id: M, rang: 2 }, { cle: true }), { id: `${M}#attaque:2` });
  assert.deepEqual(ligneDAujourdhui('monstre_capacite', { monstre_id: M, rang: 2 }, { cle: true }), { id: `${M}#capacite:2` });
  assert.deepEqual(ligneDAujourdhui('monstre_capacite', { monstre_id: M, rang: 2, prefixe: null }), { id: `${M}#capacite:2`, monstre_id: M, rang: 2, prefixe: null });
  // déjà à la forme d'aujourd'hui, autre table, ou pas une ligne : inchangé (même objet)
  for (const [table, ligne] of [['monstre_attaque_type', { attaque_id: `${M}#attaque:2`, rang: 1 }], ['monstre_capacite_valeur', { capacite_id: `${M}#capacite:1`, numero: 1 }],
    ['monstre_capacite', { id: `${M}#capacite:1` }], ['monstre', { id: M }], ['monstre_attaque_type', null]]) {
    assert.equal(ligneDAujourdhui(table, ligne), ligne, table);
  }
  // un rang qui n'est pas un entier ne se traduit pas (rien n'est deviné)
  const bizarre = { monstre_id: M, attaque_rang: 'x', rang: 1 };
  assert.equal(ligneDAujourdhui('monstre_attaque_type', bizarre), bizarre);
});

test('traduction d’une opération : clé, avant et après ; idempotente', () => {
  const ancienne = {
    table: 'monstre_capacite_valeur', operation: 'modifier', cle: { monstre_id: M, rang: 3, numero: 1 },
    avant: { monstre_id: M, rang: 3, numero: 1, valeur: 5, origine: 'monstres', source_ref: 'x' }, apres: { monstre_id: M, rang: 3, numero: 1, valeur: 6, origine: 'monstres', source_ref: 'x' },
  };
  const neuve = operationDAujourdhui(ancienne);
  assert.deepEqual(neuve.cle, { capacite_id: `${M}#capacite:3`, numero: 1 });
  assert.deepEqual(Object.keys(neuve.apres), ['capacite_id', 'numero', 'valeur', 'origine', 'source_ref']);
  assert.equal(operationDAujourdhui(neuve), neuve, 'déjà traduite : le même objet');
  const entree = operationDAujourdhui({ table_nom: 'monstre_attaque', cle: { monstre_id: M, rang: 1 }, avant: null, apres: { monstre_id: M, rang: 1, nom: 'a', texte: 'b' } });
  assert.deepEqual(entree.cle, { id: `${M}#attaque:1` });
  assert.equal(entree.apres.id, `${M}#attaque:1`);
});

/** Une petite base à la structure d'aujourd'hui, avec un historique dont les traces portent l'ancienne clé (comme les 499 lignes de monstre_attaque_type). */
function baseAvecHistorique() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE monstre_attaque (id TEXT NOT NULL PRIMARY KEY, monstre_id TEXT NOT NULL, rang INTEGER NOT NULL, nom TEXT NOT NULL, texte TEXT NOT NULL) STRICT;
    CREATE TABLE monstre_attaque_type (attaque_id TEXT NOT NULL, rang INTEGER NOT NULL, type TEXT NOT NULL, libelle_ecriture TEXT, PRIMARY KEY (attaque_id, rang)) STRICT, WITHOUT ROWID;
    CREATE TABLE monstre_capacite_valeur (capacite_id TEXT NOT NULL, numero INTEGER NOT NULL, valeur INTEGER NOT NULL, PRIMARY KEY (capacite_id, numero)) STRICT, WITHOUT ROWID;
    CREATE TABLE historique_modification (lot_id TEXT NOT NULL, rang INTEGER NOT NULL, fait_le TEXT NOT NULL, resume TEXT, version TEXT, table_nom TEXT NOT NULL, cle TEXT NOT NULL,
      operation TEXT NOT NULL, avant TEXT, apres TEXT, nature TEXT NOT NULL DEFAULT 'saisie', decision TEXT, PRIMARY KEY (lot_id, rang)) STRICT;`);
  const poser = db.prepare('INSERT INTO historique_modification (lot_id, rang, fait_le, resume, table_nom, cle, operation, avant, apres) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  poser.run('lot-1', 1, '2026-01-01T00:00:00Z', 'essai', 'monstre_attaque_type', JSON.stringify({ monstre_id: M, attaque_rang: 1, rang: 1 }), 'inserer', null,
    JSON.stringify({ monstre_id: M, attaque_rang: 1, rang: 1, type: 'estoc', libelle: 'estoc' }));
  poser.run('lot-1', 2, '2026-01-01T00:00:00Z', 'essai', 'monstre_capacite_valeur', JSON.stringify({ monstre_id: M, rang: 2, numero: 1 }), 'inserer', null,
    JSON.stringify({ monstre_id: M, rang: 2, numero: 1, valeur: 9 }));
  // une trace d'aujourd'hui, à côté
  poser.run('lot-2', 1, '2026-01-02T00:00:00Z', 'essai', 'monstre_attaque_type', JSON.stringify({ attaque_id: `${M}#attaque:2`, rang: 1 }), 'inserer', null,
    JSON.stringify({ attaque_id: `${M}#attaque:2`, rang: 1, type: 'taille', libelle: 'taille' }));
  return db;
}

test('historique : une trace d’avant la 0154 se lit (clé traduite), au lieu de lever « clé incomplète » ; la clé d’aujourd’hui est celle de la table', () => {
  const db = baseAvecHistorique();
  const traces = lireHistorique(db);
  assert.equal(traces.length, 3);
  const [type, valeur, recent] = traces;
  assert.deepEqual(type.cle, { attaque_id: `${M}#attaque:1`, rang: 1 });
  assert.deepEqual(valeur.cle, { capacite_id: `${M}#capacite:2`, numero: 1 });
  assert.deepEqual(recent.cle, { attaque_id: `${M}#attaque:2`, rang: 1 });
  assert.deepEqual(Object.keys(type.apres), ['attaque_id', 'rang', 'type', 'libelle_ecriture'], 'les valeurs de la trace suivent la structure');
  assert.equal(type.texte, JSON.stringify(type.cle));
  // la clé d'une ligne citée à l'ancienne ou à la nouvelle est la même
  assert.equal(JSON.stringify(cleDeLigne(db, 'monstre_attaque_type', { monstre_id: M, attaque_rang: 2, rang: 1 })), recent.texte);
  db.close();
});

test('historique de la base réelle : aucune trace de monstre ne lève, et chaque clé de sous-ligne de carte est celle d’aujourd’hui', () => {
  const db = ouvrirBase({ sansExemples: false });
  const traces = lireHistorique(db, { natures: null }).filter((t) => ['monstre_attaque_type', 'monstre_capacite_valeur', 'monstre_attaque', 'monstre_capacite'].includes(t.table));
  for (const t of traces) {
    const attendu = { monstre_attaque_type: ['attaque_id', 'rang'], monstre_capacite_valeur: ['capacite_id', 'numero'], monstre_attaque: ['id'], monstre_capacite: ['id'] }[t.table];
    assert.deepEqual(Object.keys(t.cle), attendu, `${t.table} ${t.texte}`);
  }
});

test('lot déposé avant la 0154 : lireUnLot traduit les clés, le contrôle du format l’accepte ; un lot déjà à la forme d’aujourd’hui est inchangé', () => {
  const db = ouvrirBase({ sansExemples: false });
  const structure = (t) => {
    const lignes = db.prepare(`PRAGMA table_info("${t}")`).all();
    return lignes.length ? { colonnes: lignes.map((c) => c.name), cle: lignes.filter((c) => c.pk).sort((a, b) => a.pk - b.pk).map((c) => c.name) } : null;
  };
  const base = { format: FORMAT_DU_LOT, titre: 'Essai', nature: 'saisie' };
  const ancien = { ...base, operations: [{ table: 'monstre_attaque_type', cle: { monstre_id: M, attaque_rang: 1, rang: 1 }, operation: 'supprimer',
    avant: { monstre_id: M, attaque_rang: 1, rang: 1, type: 'estoc', libelle: 'estoc' } }] };
  const lu = lireUnLot(JSON.stringify(ancien));
  assert.deepEqual(lu.operations[0].cle, { attaque_id: `${M}#attaque:1`, rang: 1 });
  assert.deepEqual(lu.operations[0].avant, { attaque_id: `${M}#attaque:1`, rang: 1, type: 'estoc', libelle_ecriture: null });
  assert.equal(lireUnLot(JSON.stringify(lu)).operations[0].cle.attaque_id, lu.operations[0].cle.attaque_id, 'idempotent');
  // l'ancienne clé, telle quelle, est refusée par le contrôle du format (colonnes inconnues) : c'est la traduction qui la rend valable
  const refus = controlerLeLot(ancien, { structure, ouvertHorsEdition: true });
  assert.equal(refus.valide, false);
  const accepte = controlerLeLot(lu, { structure, ouvertHorsEdition: true });
  assert.deepEqual(accepte.erreurs.filter((e) => /attaque_id|attaque_rang|monstre_id/.test(e.message)), []);
  assert.equal(lireUnLot(JSON.stringify({ ...base, operations: [] })).operations.length, 0);
  assert.throws(() => lireUnLot('pas du JSON'), /lot illisible/);
});

test('un rang à deux chiffres ne trie pas avant le rang 2 : les attaques d’une carte et leurs types suivent le rang numérique, jamais l’ordre des textes d’id', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE type_degats (id TEXT PRIMARY KEY, magie_id TEXT) STRICT;
    CREATE TABLE monstre_attaque (id TEXT NOT NULL PRIMARY KEY, monstre_id TEXT NOT NULL, rang INTEGER NOT NULL, nom TEXT NOT NULL, texte TEXT NOT NULL) STRICT;
    CREATE TABLE monstre_attaque_type (attaque_id TEXT NOT NULL, rang INTEGER NOT NULL, type TEXT NOT NULL, libelle_ecriture TEXT, PRIMARY KEY (attaque_id, rang)) STRICT, WITHOUT ROWID;
    INSERT INTO type_degats VALUES ('taille', NULL), ('estoc', NULL);`);
  for (let rang = 1; rang <= 11; rang += 1) db.prepare('INSERT INTO monstre_attaque VALUES (?, ?, ?, ?, ?)').run(`${M}#attaque:${rang}`, M, rang, `a${rang}`, `texte ${rang}`);
  // les types de l'attaque 10 et de l'attaque 2 : « …#attaque:10 » < « …#attaque:2 » comme texte
  for (const [rang, type] of [[10, 'estoc'], [2, 'taille']]) db.prepare('INSERT INTO monstre_attaque_type VALUES (?, 1, ?, ?)').run(`${M}#attaque:${rang}`, type, null);
  const attaques = attaquesDesCartes(db)[M];
  assert.deepEqual(attaques.map((a) => a.rang), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(attaques.filter((a) => a.types.length).map((a) => [a.rang, a.types[0].type]), [[2, 'taille'], [10, 'estoc']]);
  db.close();
});
