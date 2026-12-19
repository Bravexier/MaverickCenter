// Migration 0176 (R366 : la valeur typée fait foi, le texte se rend ; E7 cas (a) de la relecture du 2026-12-14) : `affinite.libelle` n'est plus écrit pour une
// affinité liée à une magie (NULL = le nom de sa magie, vue `v_affinite`) ; `ingredient_alchimie.type_brut` et `affinite_brut` sont retirées et rendues par
// `v_ingredient_alchimie` (type suivi de « (majeur) », libellé de l'affinité). Le test joue la migration sur une structure d'avant bâtie ici (lignes d'essai, aucun
// contenu lu), puis éprouve la structure de data/schema.sql, l'état courant et les colonnes servies par l'API.
//   node --test test/db-0176-copies-des-ingredients-d-alchimie.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBase, trouverRacine } from '../src/lib/donnees.mjs';
import { COLONNES_VIRTUELLES_SERVIES } from '../src/lib/ressources.mjs';
import { COLONNES_VIRTUELLES } from '../src/lib/edition-modele.mjs';
import { LECTURES_REMPLACEES } from '../serveur/ressources.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0176-copies-des-ingredients-d-alchimie.sql'), 'utf8');
const colonnes = (db, table) => db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => c.name);
const tout = (db, sql) => db.prepare(sql).all().map((x) => ({ ...x }));

/**
 * La structure d'avant la 0176 : celle de data/schema.sql, sans ses deux vues, `affinite` refaite avec son libellé obligatoire et sans le CHECK, les deux colonnes
 * retirées remises ; des lignes d'essai : une magie (« Feu »), son affinité, une affinité composée sans magie, un ingrédient de chacune (l'un majeur).
 * `ecart` : surcharges des écritures d'avant (libellé de l'affinité de magie, type et affinité écrits du premier ingrédient).
 */
function baseAvant(ecart = {}) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  db.exec(`DROP VIEW v_affinite; DROP VIEW v_ingredient_alchimie; DROP VIEW v_page_entite; DROP TABLE affinite;
    CREATE TABLE affinite (id TEXT NOT NULL PRIMARY KEY, libelle TEXT NOT NULL, nb_composantes INTEGER NOT NULL, origine TEXT NOT NULL, source_ref TEXT NOT NULL,
      remarque TEXT, magie_id TEXT) STRICT;
    CREATE VIEW v_page_entite AS SELECT 1 AS x;
    ALTER TABLE ingredient_alchimie ADD COLUMN type_brut TEXT; ALTER TABLE ingredient_alchimie ADD COLUMN affinite_brut TEXT;`);
  // une magie d'essai (seules ses colonnes obligatoires ; clés étrangères suspendues)
  db.exec("INSERT INTO magie (id, nom, nom_cle, onglet, ordre, origine, source_ref, mono_magie) VALUES ('magies/feu', 'Feu', 'feu', 'Feu', 1, 'magies', 'essai', 0)");
  const a = db.prepare("INSERT INTO affinite (id, libelle, nb_composantes, origine, source_ref, magie_id) VALUES (?, ?, ?, 'docs_typees', 'essai', ?)");
  a.run('feu', ecart.libelle ?? 'Feu', 1, 'magies/feu');
  a.run('chakra+sante', 'Santé + Chakra', 2, null);
  const r = db.prepare("INSERT INTO ressource (id, genre, section, nom, nom_cle, page_id, ordre, origine, source_ref) VALUES (?, 'ingredient_alchimie', ?, ?, ?, 'p', ?, 'docs_typees', 'essai')");
  r.run('r1', 'Amplificateur', 'R1', 'r1', 1);
  r.run('r2', 'Solvant', 'R2', 'r2', 2);
  const i = db.prepare(`INSERT INTO ingredient_alchimie (ressource_id, type, majeur, affinite_id, origine, source_ref, type_brut, affinite_brut)
    VALUES (?, ?, ?, ?, 'docs_typees', 'essai', ?, ?)`);
  i.run('r1', 'Fruit', 1, 'feu', ecart.type_brut ?? 'Fruit (majeur)', ecart.affinite_brut ?? 'Feu');
  i.run('r2', 'Liquide', 0, 'chakra+sante', 'Liquide', 'Santé + Chakra');
  return db;
}

test('0176 : le libellé d’une affinité de magie passe à NULL ; le type et l’affinité écrits des ingrédients se rendent à l’identique (0 écart)', () => {
  const db = baseAvant();
  const avant = tout(db, 'SELECT ressource_id, type_brut, affinite_brut FROM ingredient_alchimie ORDER BY ressource_id');
  db.exec(MIGRATION);
  assert.deepEqual(tout(db, 'SELECT id, libelle FROM affinite ORDER BY id'), [{ id: 'chakra+sante', libelle: 'Santé + Chakra' }, { id: 'feu', libelle: null }]);
  assert.deepEqual(tout(db, 'SELECT id, libelle FROM v_affinite ORDER BY id'), [{ id: 'chakra+sante', libelle: 'Santé + Chakra' }, { id: 'feu', libelle: 'Feu' }]);
  assert.deepEqual(tout(db, 'SELECT ressource_id, type_brut, affinite_brut FROM v_ingredient_alchimie ORDER BY ressource_id'), avant);
  assert.equal(colonnes(db, 'ingredient_alchimie').some((c) => c === 'type_brut' || c === 'affinite_brut'), false);
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'affinite_magie'").get(), 'index recréé');
  // une affinité de magie qui écrirait un libellé, une affinité sans magie qui n'en écrirait pas : refusées (un fait, un endroit)
  assert.throws(() => db.exec("UPDATE affinite SET libelle = 'Feu' WHERE id = 'feu'"), /CHECK constraint failed/);
  assert.throws(() => db.exec("UPDATE affinite SET libelle = NULL WHERE id = 'chakra+sante'"), /CHECK constraint failed/);
  assert.deepEqual(tout(db, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }]);
});

test('0176 : un libellé d’affinité autre que le nom de sa magie, un type ou une affinité écrits qui ne se rendent pas arrêtent la migration', () => {
  assert.throws(() => baseAvant({ libelle: 'Feux' }).exec(MIGRATION), /CHECK constraint failed: lignes = attendu/);
  assert.throws(() => baseAvant({ type_brut: 'Fruit' }).exec(MIGRATION), /CHECK constraint failed: lignes = attendu/);
  assert.throws(() => baseAvant({ affinite_brut: 'feu' }).exec(MIGRATION), /CHECK constraint failed: lignes = attendu/);
});

test('0176 : la structure de data/schema.sql, les colonnes qu’un lot passé peut encore nommer, la saisie et les colonnes servies par l’API', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 176);
  for (const c of ['type_brut', 'affinite_brut']) {
    assert.equal(colonnes(db, 'ingredient_alchimie').includes(c), false, `ingredient_alchimie.${c}`);
    assert.ok(COLONNES_DE_CONTENU_RETIREES.ingredient_alchimie.includes(c), 'un lot passé qui la nomme reste rejouable');
    assert.ok(COLONNES_VIRTUELLES.ingredient_alchimie.includes(c), 'la saisie garde le champ');
    assert.match(COLONNES_VIRTUELLES_SERVIES.ingredient_alchimie[c].sql, /v_ingredient_alchimie/, "l'API le sert");
  }
  assert.equal(LECTURES_REMPLACEES.affinite.libelle.vue, 'v_affinite');
  assert.deepEqual(colonnes(db, 'v_affinite'), ['id', 'libelle', 'nb_composantes', 'magie_id']);
  assert.deepEqual(colonnes(db, 'v_ingredient_alchimie'), ['ressource_id', 'type_brut', 'affinite_brut']);
});

test('0176 : sur l’état courant, aucune affinité de magie ne recopie son nom ; chaque ingrédient a son type et son affinité rendus', () => {
  const base = ouvrirBase({ sansExemples: false });
  // une base d'avant la 0176 (extrait du site de dev pas encore migré) porte encore les copies : on ne les compte comme écart que si la structure est celle d'après
  if (colonnes(base, 'ingredient_alchimie').includes('type_brut')) return;
  assert.equal(base.prepare('SELECT count(*) AS n FROM affinite WHERE magie_id IS NOT NULL AND libelle IS NOT NULL').get().n, 0);
  const lignes = base.prepare(`SELECT v.type_brut, v.affinite_brut, i.type, i.majeur FROM v_ingredient_alchimie v
    JOIN ingredient_alchimie i ON i.ressource_id = v.ressource_id`).all();
  assert.equal(lignes.length, base.prepare('SELECT count(*) AS n FROM ingredient_alchimie').get().n, 'une ligne de la vue par ingrédient');
  for (const l of lignes) {
    assert.ok(l.affinite_brut, 'une affinité rendue');
    assert.equal(l.type_brut, l.majeur ? `${l.type} (majeur)` : l.type);
  }
});
