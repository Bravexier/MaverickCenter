// R366 (migration 0192) : l'écriture d'origine du bestiaire n'est gardée que si elle diffère de la valeur de référence. Trois colonnes, une lecture chacune :
// monstre.categorie_ecriture (référence : le libellé de CATEGORIES), monstre_attaque_type.libelle_ecriture (référence : le type), creature_attaque.type_ecriture
// (référence : « de » + les types liés, dans l'ordre de rang). Le test lit par les mêmes expressions que l'API (ressources.mjs#COLONNES_CALCULEES) sur de petites
// tables d'essai, avec et sans écart ; aucun contenu lu.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { CATEGORIES } from '../src/lib/monstre-champs.mjs';
import { COLONNES_CALCULEES } from '../src/lib/ressources.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';

function base() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE monstre (id TEXT PRIMARY KEY, categorie TEXT NOT NULL, categorie_ecriture TEXT) STRICT;
    CREATE TABLE monstre_attaque_type (attaque_id TEXT NOT NULL, rang INTEGER NOT NULL, type TEXT NOT NULL, libelle_ecriture TEXT, PRIMARY KEY (attaque_id, rang)) STRICT;
    CREATE TABLE creature_attaque (id TEXT PRIMARY KEY, type_ecriture TEXT) STRICT;
    CREATE TABLE creature_attaque_type (attaque_id TEXT NOT NULL, rang INTEGER NOT NULL, type TEXT NOT NULL, PRIMARY KEY (attaque_id, rang)) STRICT;`);
  return db;
}
const lire = (db, table, colonne, cle, valeur) =>
  db.prepare(`SELECT ${COLONNES_CALCULEES[table][colonne].sql} AS v FROM ${table} t WHERE t.${cle} = ?`).get(valeur).v;

test('R366 : la catégorie se lit de categorie_ecriture, à défaut du libellé de la catégorie (un test par catégorie, avec et sans écart)', () => {
  const db = base();
  const ajout = db.prepare('INSERT INTO monstre (id, categorie, categorie_ecriture) VALUES (?, ?, ?)');
  for (const [cle, libelle] of Object.entries(CATEGORIES)) {
    ajout.run(`${cle}-sans`, cle, null);
    ajout.run(`${cle}-avec`, cle, `${libelle} (écrit autrement)`);
    assert.equal(lire(db, 'monstre', 'categorie_brut', 'id', `${cle}-sans`), libelle, 'sans écart : la référence');
    assert.equal(lire(db, 'monstre', 'categorie_brut', 'id', `${cle}-avec`), `${libelle} (écrit autrement)`, 'avec écart : l’écriture d’origine');
  }
});

test('R366 : le libellé d’un type d’attaque de carte se lit de libelle_ecriture, à défaut du type', () => {
  const db = base();
  const ajout = db.prepare('INSERT INTO monstre_attaque_type (attaque_id, rang, type, libelle_ecriture) VALUES (?, ?, ?, ?)');
  ajout.run('a', 1, 'feu', null);
  ajout.run('a', 2, 'eau', 'Eaux');
  assert.equal(lire(db, 'monstre_attaque_type', 'libelle', 'rang', 1), 'feu');
  assert.equal(lire(db, 'monstre_attaque_type', 'libelle', 'rang', 2), 'Eaux');
});

test('R366 : le type d’une attaque de créature se lit de type_ecriture, à défaut de « de » + ses types liés dans l’ordre de rang', () => {
  const db = base();
  db.prepare("INSERT INTO creature_attaque (id, type_ecriture) VALUES ('sans', NULL), ('avec', 'd''estoc'), ('aucun', NULL)").run();
  const type = db.prepare('INSERT INTO creature_attaque_type (attaque_id, rang, type) VALUES (?, ?, ?)');
  // posés dans le désordre : le rang décide
  type.run('sans', 2, 'estoc');
  type.run('sans', 1, 'taille');
  type.run('avec', 1, 'estoc');
  assert.equal(lire(db, 'creature_attaque', 'type_brut', 'id', 'sans'), 'de taille/estoc');
  assert.equal(lire(db, 'creature_attaque', 'type_brut', 'id', 'avec'), 'd\'estoc', 'avec écart : l’écriture d’origine (élision)');
  assert.equal(lire(db, 'creature_attaque', 'type_brut', 'id', 'aucun'), null, 'sans écriture ni type : rien');
});

test('R366 : les trois colonnes retirées sont déclarées (un lot passé qui les écrit reste lu) et calculées', () => {
  for (const [table, colonne] of [['monstre', 'categorie_brut'], ['monstre_attaque_type', 'libelle'], ['creature_attaque', 'type_brut']]) {
    assert.ok(COLONNES_DE_CONTENU_RETIREES[table].includes(colonne), `${table}.${colonne} : retirée`);
    assert.ok(COLONNES_CALCULEES[table][colonne], `${table}.${colonne} : servie calculée`);
  }
});
