// Migration 0192 (R366 : la valeur chiffrée ou typée fait foi, le texte se rend à partir d'elle ; copie sans écart retirée, écart réel gardé) : `monstre.categorie_ecriture`,
// `monstre_attaque_type.libelle_ecriture` et `creature_attaque.type_ecriture` ne gardent l'écriture d'origine que si elle diffère de la valeur de référence ; la garde
// de la migration vérifie le retour exact avant chaque retrait. Le test joue la migration sur une structure d'avant bâtie ici (lignes d'essai, aucun contenu lu).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { CATEGORIES } from '../src/lib/bestiaire-db.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0192-ecritures-d-origine-du-bestiaire-seulement-si-elles-different.sql'), 'utf8');
const lignes = (db, sql, ...a) => db.prepare(sql).all(...a).map((r) => ({ ...r }));
const colonnes = (db, table) => lignes(db, `SELECT name FROM pragma_table_info('${table}')`).map((c) => c.name);

/** La structure d'avant la 0192, réduite à ce que la migration lit ou refait. */
function baseAvant() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(`CREATE TABLE monstre (id TEXT PRIMARY KEY, categorie_brut TEXT NOT NULL, categorie TEXT NOT NULL CHECK (categorie IN ('ennemi_simple', 'mini_boss', 'boss')), description TEXT) STRICT;
    CREATE TABLE monstre_attaque_type (attaque_id TEXT NOT NULL, rang INTEGER NOT NULL, type TEXT NOT NULL, libelle TEXT NOT NULL CHECK (length(libelle) > 0),
      PRIMARY KEY (attaque_id, rang), UNIQUE (attaque_id, type)) STRICT, WITHOUT ROWID;
    CREATE TABLE creature_attaque (id TEXT PRIMARY KEY, type_brut TEXT, remarque TEXT) STRICT;
    CREATE TABLE creature_attaque_type (attaque_id TEXT NOT NULL, rang INTEGER NOT NULL, type TEXT NOT NULL, PRIMARY KEY (attaque_id, rang)) STRICT, WITHOUT ROWID;`);
  return db;
}

test('0192 : la catégorie n’est gardée que si son écriture diffère du libellé de `categorie` (casse et trait d’union comptent), rien de perdu', () => {
  const db = baseAvant();
  const ajout = db.prepare('INSERT INTO monstre (id, categorie_brut, categorie) VALUES (?, ?, ?)');
  const essais = [['a', CATEGORIES.ennemi_simple, 'ennemi_simple'], ['b', CATEGORIES.mini_boss, 'mini_boss'], ['c', CATEGORIES.boss, 'boss'], ['d', 'Mini-Boss', 'mini_boss'],
    ['e', 'Mini boss', 'mini_boss'], ['f', 'boss', 'boss'], ['g', 'Ennemi Simple', 'ennemi_simple']];
  for (const e of essais) ajout.run(...e);
  db.exec(MIGRATION);
  assert.deepEqual(colonnes(db, 'monstre'), ['id', 'categorie', 'description', 'categorie_ecriture']);
  const ecritures = Object.fromEntries(lignes(db, 'SELECT id, categorie_ecriture AS e FROM monstre').map((r) => [r.id, r.e]));
  assert.deepEqual(ecritures, { a: null, b: null, c: null, d: 'Mini-Boss', e: 'Mini boss', f: 'boss', g: 'Ennemi Simple' });
  const rendu = lignes(db, 'SELECT id, coalesce(categorie_ecriture, categorie) AS c FROM monstre ORDER BY id');
  assert.equal(rendu.length, essais.length);
});

test('0192 : le libellé d’un type d’attaque de carte n’est gardé que s’il diffère de `type` ; coalesce(libelle_ecriture, type) le restitue', () => {
  const db = baseAvant();
  const ajout = db.prepare('INSERT INTO monstre_attaque_type (attaque_id, rang, type, libelle) VALUES (?, ?, ?, ?)');
  const essais = [['x', 1, 'foudre', 'foudre'], ['x', 2, 'taille', 'tailles'], ['y', 1, 'feu', 'Feu']];
  for (const e of essais) ajout.run(...e);
  db.exec(MIGRATION);
  assert.deepEqual(colonnes(db, 'monstre_attaque_type'), ['attaque_id', 'rang', 'type', 'libelle_ecriture']);
  assert.deepEqual(lignes(db, 'SELECT attaque_id, rang, libelle_ecriture AS e FROM monstre_attaque_type ORDER BY attaque_id, rang'),
    [{ attaque_id: 'x', rang: 1, e: null }, { attaque_id: 'x', rang: 2, e: 'tailles' }, { attaque_id: 'y', rang: 1, e: 'Feu' }]);
  assert.deepEqual(lignes(db, 'SELECT coalesce(libelle_ecriture, type) AS l FROM monstre_attaque_type ORDER BY attaque_id, rang').map((r) => r.l), essais.map((e) => e[3]));
});

test('0192 : le type d’une attaque de créature n’est gardé que s’il diffère de « de » + les types liés dans l’ordre de `rang` ; NULL sans type reste NULL', () => {
  const db = baseAvant();
  const attaque = db.prepare('INSERT INTO creature_attaque (id, type_brut) VALUES (?, ?)');
  const type = db.prepare('INSERT INTO creature_attaque_type (attaque_id, rang, type) VALUES (?, ?, ?)');
  const essais = [['a1', 'de taille/estoc', [['estoc', 2], ['taille', 1]]], ['a2', 'de feu', [['feu', 1]]], ['a3', 'd\'eau', [['eau', 1]]], ['a4', 'de estoc/taille', [['taille', 1], ['estoc', 2]]],
    ['a5', null, []], ['a6', 'sans type', []]];
  for (const [id, brut, types] of essais) { attaque.run(id, brut); for (const [t, r] of types) type.run(id, r, t); }
  db.exec(MIGRATION);
  assert.deepEqual(colonnes(db, 'creature_attaque'), ['id', 'remarque', 'type_ecriture']);
  assert.deepEqual(Object.fromEntries(lignes(db, 'SELECT id, type_ecriture AS e FROM creature_attaque').map((r) => [r.id, r.e])),
    { a1: null, a2: null, a3: 'd\'eau', a4: 'de estoc/taille', a5: null, a6: 'sans type' });
  const reference = (id) => lignes(db, `SELECT 'de' || char(32) || group_concat(type, char(47)) AS r FROM (SELECT type FROM creature_attaque_type WHERE attaque_id = ? ORDER BY rang)`, id)[0].r;
  for (const [id, brut] of essais) {
    const e = lignes(db, 'SELECT type_ecriture AS e FROM creature_attaque WHERE id = ?', id)[0].e;
    assert.equal(e ?? reference(id), brut, id);
  }
});

test('0192 : une attaque sans écriture mais avec un type lié (rien à restituer par NULL) arrête la migration par sa garde', () => {
  const db = baseAvant();
  db.prepare("INSERT INTO creature_attaque (id, type_brut) VALUES ('a', NULL)").run();
  db.prepare("INSERT INTO creature_attaque_type (attaque_id, rang, type) VALUES ('a', 1, 'feu')").run();
  assert.throws(() => db.exec(MIGRATION), /CHECK constraint failed: lignes = attendu/);
});

test('0192 : une écriture vide arrête la migration (CHECK), aucune colonne n’est retirée avant', () => {
  const db = baseAvant();
  db.prepare("INSERT INTO monstre (id, categorie_brut, categorie) VALUES ('z', '', 'boss')").run();
  assert.throws(() => db.exec(MIGRATION), /CHECK constraint failed/);
  assert.ok(colonnes(db, 'monstre').includes('categorie_brut'));
});

test('0192 : la structure de data/schema.sql porte les trois écritures nullables et plus les anciennes colonnes ; une écriture vide est refusée', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  assert.ok(lignes(db, 'PRAGMA user_version')[0].user_version >= 192);
  for (const [table, nouvelle, ancienne] of [['monstre', 'categorie_ecriture', 'categorie_brut'], ['monstre_attaque_type', 'libelle_ecriture', 'libelle'], ['creature_attaque', 'type_ecriture', 'type_brut']]) {
    const c = lignes(db, `SELECT name, "notnull" AS n FROM pragma_table_info('${table}')`);
    assert.equal(c.find((x) => x.name === nouvelle)?.n, 0, `${table}.${nouvelle} nullable`);
    assert.equal(c.some((x) => x.name === ancienne), false, `${table}.${ancienne} retirée`);
  }
  assert.throws(() => db.prepare("INSERT INTO monstre_attaque_type (attaque_id, rang, type, libelle_ecriture) VALUES ('a', 1, 'feu', '')").run(), /CHECK constraint failed/);
});
