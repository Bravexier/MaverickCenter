// Migration 0197 (décision R481) : un bouclier à plusieurs matériaux. La matière d'une fiche (personnage.bouclier_materiau_id) devient la ligne de rang 1
// de personnage_bouclier_materiau, avec autant d'unités que la classe de sa forme ; v_personnage_controle signale les compositions anormales sans rien
// refuser ni réparer. Lignes d'essai sur la structure de data/schema.sql, aucun contenu lu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { appliquerLa0197, appliquerLa0206, remettreLeBouclierDAvant0197 } from './aide-migration-rejouee.mjs';

const SCHEMA = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
const INSTANT = '2026-01-01T00:00:00Z';
const FORMES = { bocle: 1, targe: 2, ecu: 4, pavoi: 5 };
const MATERIAUX = ['m-1', 'm-2', 'm-3', 'm-4'];
const tous = (db, sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));

/** La base d'essai : les formes, les matériaux, les boucliers de chaque couple (sans ('ecu', 'm-4')) et la constante (3). Clés étrangères suspendues. */
function baseNeuve() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}
function poserLesRegles(db) {
  db.exec('PRAGMA ignore_check_constraints = ON'); // colonnes de provenance des règles : sans objet pour ces lignes d'essai
  const ligne = (table, valeurs) => {
    const cols = db.prepare(`SELECT name, type, "notnull" AS n, dflt_value AS d FROM pragma_table_info('${table}')`).all();
    const o = { ...valeurs };
    for (const c of cols) if (c.n && c.d === null && !(c.name in o)) o[c.name] = c.type === 'TEXT' ? `${table}-${Object.values(valeurs).join('-')}` : 1;
    const noms = Object.keys(o);
    db.prepare(`INSERT INTO ${table} (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
  };
  Object.entries(FORMES).forEach(([id, classe]) => ligne('bouclier_classe', { id, classe }));
  MATERIAUX.forEach((ressource_id) => ligne('materiau_bouclier', { ressource_id }));
  for (const forme of Object.keys(FORMES)) {
    for (const m of MATERIAUX) if (!(forme === 'ecu' && m === 'm-4')) ligne('bouclier', { id: `${forme}:${m}`, classe_id: forme, materiau_id: m });
  }
  ligne('regle_constante', { id: 'bouclier.materiaux_differents_max', valeur: 3 });
  db.exec('PRAGMA ignore_check_constraints = OFF');
}
function poserUneFiche(db, id, colonnes = {}) {
  const o = {
    id, nature: 'pretire', visibilite: 'tous', nom: `Fiche ${id}`, mode_classe: 'mono', xp: 0, alignement_loyal: 0, alignement_chaotique: 0,
    alignement_bon: 0, alignement_mauvais: 0, bourse_pp: 0, bourse_ro: 0, bourse_rf: 0, ambidextrie: 0, cree_le: INSTANT, modifie_le: INSTANT, ...colonnes,
  };
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO personnage (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
}
const poserUnMateriau = (db, personnage, rang, materiau, quantite) => db
  .prepare('INSERT INTO personnage_bouclier_materiau (personnage_id, rang, materiau_id, quantite) VALUES (?, ?, ?, ?)').run(personnage, rang, materiau, quantite);
const controles = (db, id) => tous(db, "SELECT regle, detail FROM v_personnage_controle WHERE personnage_id = ? AND regle LIKE 'bouclier%' ORDER BY regle, detail", id);

test('0197 : la matière de chaque fiche devient la ligne de rang 1 avec la classe de sa forme, aucune fiche ni valeur perdue, structure de data/schema.sql', () => {
  const db = baseNeuve();
  poserLesRegles(db);
  remettreLeBouclierDAvant0197(db);
  poserUneFiche(db, 'sans');
  poserUneFiche(db, 'pavois', { bouclier_classe_id: 'pavoi', bouclier_materiau_id: 'm-1' });
  poserUneFiche(db, 'forme', { bouclier_classe_id: 'ecu' });
  poserUneFiche(db, 'matiere', { bouclier_materiau_id: 'm-2' });
  poserUneFiche(db, 'tout', { bouclier_classe_id: 'targe', bouclier_materiau_id: 'm-3', bouclier_amelioration_id: 'a-1', bouclier_solidite: 2 });
  const avant = tous(db, 'SELECT * FROM personnage ORDER BY id').map(({ bouclier_materiau_id, ...reste }) => reste);
  appliquerLa0197(db);
  assert.deepEqual(tous(db, 'SELECT * FROM personnage ORDER BY id'), avant);
  assert.deepEqual(tous(db, 'SELECT * FROM personnage_bouclier_materiau ORDER BY personnage_id'), [
    { personnage_id: 'matiere', rang: 1, materiau_id: 'm-2', quantite: 1 },
    { personnage_id: 'pavois', rang: 1, materiau_id: 'm-1', quantite: FORMES.pavoi },
    { personnage_id: 'tout', rang: 1, materiau_id: 'm-3', quantite: FORMES.targe },
  ]);
  assert.deepEqual(controles(db, 'pavois'), []);
  assert.deepEqual(controles(db, 'tout'), []);
  assert.deepEqual(controles(db, 'forme'), [{ regle: 'bouclier_matiere_manquante', detail: 'ecu' }]);
  assert.deepEqual(controles(db, 'matiere'), [{ regle: 'bouclier_manquant', detail: 'm-2' }]);
  appliquerLa0206(db); // postérieure, elle recrée la même vue : rejouée avant de comparer au schéma courant
  assert.deepEqual(comparerLesSchemas(db, baseNeuve()), [], 'la structure obtenue est celle de data/schema.sql (vues et index compris)');
});

test('0197 (R481) : un amalgame juste ne signale rien ; forme ou matériau manquant, couple inconnu, quantités et trop de matériaux sont signalés', () => {
  const db = baseNeuve();
  poserLesRegles(db);
  poserUneFiche(db, 'amalgame', { bouclier_classe_id: 'pavoi' });
  [['m-1', 2], ['m-2', 1], ['m-3', 2]].forEach(([m, q], i) => poserUnMateriau(db, 'amalgame', i + 1, m, q));
  assert.deepEqual(controles(db, 'amalgame'), []);

  poserUneFiche(db, 'sans-forme');
  poserUnMateriau(db, 'sans-forme', 1, 'm-1', 1);
  assert.deepEqual(controles(db, 'sans-forme'), [{ regle: 'bouclier_manquant', detail: 'm-1' }]);
  poserUneFiche(db, 'solidite', { bouclier_solidite: 1 });
  assert.deepEqual(controles(db, 'solidite'), [{ regle: 'bouclier_manquant', detail: '1' }]);
  poserUneFiche(db, 'forme', { bouclier_classe_id: 'targe' });
  assert.deepEqual(controles(db, 'forme'), [{ regle: 'bouclier_matiere_manquante', detail: 'targe' }]);

  poserUneFiche(db, 'inconnu', { bouclier_classe_id: 'ecu' });
  poserUnMateriau(db, 'inconnu', 1, 'm-1', 3);
  poserUnMateriau(db, 'inconnu', 2, 'm-4', 1);
  assert.deepEqual(controles(db, 'inconnu'), [{ regle: 'bouclier_inconnu', detail: 'ecu + m-4' }]);

  for (const [id, quantite] of [['manque', 3], ['exces', 6]]) {
    poserUneFiche(db, id, { bouclier_classe_id: 'pavoi' });
    poserUnMateriau(db, id, 1, 'm-1', quantite - 1);
    poserUnMateriau(db, id, 2, 'm-2', 1);
    assert.deepEqual(controles(db, id), [{ regle: 'bouclier_quantites', detail: `${quantite} / ${FORMES.pavoi}` }]);
  }

  poserUneFiche(db, 'quatre', { bouclier_classe_id: 'pavoi' });
  MATERIAUX.forEach((m, i) => poserUnMateriau(db, 'quatre', i + 1, m, i === 0 ? 2 : 1));
  assert.deepEqual(controles(db, 'quatre'), [{ regle: 'bouclier_trop_de_materiaux', detail: '4 / 3' }]);
  // la limite est la constante de la base, jamais un nombre écrit dans la vue
  db.exec("UPDATE regle_constante SET valeur = 4 WHERE id = 'bouclier.materiaux_differents_max'");
  assert.deepEqual(controles(db, 'quatre'), []);
});

test('0197 : un matériau une seule fois par bouclier, une quantité d’au moins 1, et les lignes partent avec la fiche', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('PRAGMA foreign_keys = OFF');
  poserUneFiche(db, 'f');
  poserUnMateriau(db, 'f', 1, 'm-1', 2);
  assert.throws(() => poserUnMateriau(db, 'f', 2, 'm-1', 1), /UNIQUE/);
  assert.throws(() => poserUnMateriau(db, 'f', 2, 'm-2', 0), /CHECK/);
  const cascade = tous(db, "SELECT \"table\", on_delete FROM pragma_foreign_key_list('personnage_bouclier_materiau') WHERE \"table\" = 'personnage'");
  assert.deepEqual(cascade, [{ table: 'personnage', on_delete: 'CASCADE' }]);
});
