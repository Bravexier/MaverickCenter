// Migration 0198 (décision R502) : les bonus chiffrés d'un don, rangés comme des données (don_bonus). Un don de classe, une entrée du tableau annexe d'une
// classe ou un don de race en a autant qu'il en donne ; la fiche les compte (lib/fiche-moteur.mjs#bonusDesDons). Lignes d'essai sur la structure de
// data/schema.sql, aucun contenu lu.
//   node --test test/db-0198-bonus-des-dons.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { rejouerLaMigration } from './aide-migration-rejouee.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');

function baseNeuve() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}

/** Une ligne d'essai d'une table de règles : les colonnes obligatoires sans valeur donnée reçoivent un remplissage (contraintes de provenance suspendues). */
let numero = 0;
function poser(db, table, valeurs) {
  db.exec('PRAGMA ignore_check_constraints = ON');
  numero += 1; // un nombre par ligne : certaines colonnes de rang sont uniques
  const o = { ...valeurs };
  for (const c of db.prepare('SELECT name, type, "notnull" AS n, dflt_value AS d FROM pragma_table_info(?)').all(table)) {
    if (c.n && c.d === null && !(c.name in o)) o[c.name] = c.type === 'TEXT' ? `${table}-${valeurs.id}` : numero;
  }
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO ${table} (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
  db.exec('PRAGMA ignore_check_constraints = OFF');
}

/** Une base neuve avec un don de chaque genre et une famille d'armes, clés étrangères contrôlées. */
function baseDEssai() {
  const db = baseNeuve();
  poser(db, 'capacite', { id: 'don' });
  poser(db, 'classe_annexe_entree', { id: 'entree' });
  poser(db, 'race_don', { id: 'race-don' });
  for (const id of ['arc', 'bombes']) poser(db, 'arme_famille', { id });
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

const bonus = (db, plus) => {
  const o = { capacite_id: 'don', cible: 'armure_am', valeur: 5, ...plus };
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO don_bonus (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
};
const combien = (db) => db.prepare('SELECT count(*) AS n FROM don_bonus').get().n;

test('0198 : rejouée sur la base d’avant, la migration rend la structure de data/schema.sql', () => {
  const db = baseNeuve();
  try {
    db.exec('DROP TABLE don_bonus');
    db.exec('BEGIN');
    rejouerLaMigration(db, '0198-bonus-des-dons.sql');
    rejouerLaMigration(db, '0199-bonus-des-dons-elargis.sql'); // la table élargie (décisions R506 à R510), pour rejoindre la structure d'aujourd'hui
    db.exec('COMMIT');
    assert.deepEqual(comparerLesSchemas(db, baseNeuve()), []);
    assert.equal(combien(db), 0, 'structure seule : aucune ligne');
  } finally {
    db.close();
  }
});

test('0198 : un bonus appartient à un seul don, de classe, d’entrée de tableau ou de race', () => {
  const db = baseDEssai();
  try {
    bonus(db, {});
    bonus(db, { capacite_id: null, entree_id: 'entree' });
    bonus(db, { capacite_id: null, race_don_id: 'race-don' });
    assert.throws(() => bonus(db, { capacite_id: null }), /don_bonus_un_seul_don/, 'sans don');
    assert.throws(() => bonus(db, { race_don_id: 'race-don' }), /don_bonus_un_seul_don/, 'deux dons');
    assert.throws(() => bonus(db, { capacite_id: 'inconnu' }), /FOREIGN KEY/, 'don inconnu');
  } finally {
    db.close();
  }
});

test('0198 : ce que les contraintes d’un bonus admettent et refusent', () => {
  const db = baseDEssai();
  try {
    // une valeur fixe, signée ; une progression « B, puis +P tous les M niveaux » (R110), même sans base ; « sans armure » ; une famille d'armes
    bonus(db, { cible: 'vitesse_nage', valeur: -2 });
    bonus(db, { cible: 'initiative', valeur: 1, pas: 1, niveaux: 5 });
    bonus(db, { cible: 'sante', valeur: 0, pas: 2, niveaux: 5 });
    bonus(db, { cible: 'armure_ap', valeur: 2, condition: 'sans_armure' });
    bonus(db, { cible: 'portee_armes', valeur: 2, arme_famille_id: 'bombes' });
    bonus(db, { cible: 'portee_armes', valeur: 1, arme_famille_id: 'arc' });
    bonus(db, { cible: 'degats_armes', valeur: 3 });
    bonus(db, { cible: 'symbiose_am', valeur: 2 });

    const refus = (plus, regle) => assert.throws(() => bonus(db, plus), new RegExp(regle), JSON.stringify(plus));
    refus({ cible: 'esquive' }, 'don_bonus_cible');
    refus({ cible: 'chakra', valeur: 0 }, 'don_bonus_valeur');
    refus({ cible: 'chakra', pas: 1 }, 'don_bonus_progression');
    refus({ cible: 'chakra', niveaux: 5 }, 'don_bonus_progression');
    refus({ cible: 'chakra', pas: 1, niveaux: 0 }, 'don_bonus_progression');
    refus({ cible: 'chakra', pas: 0, niveaux: 5 }, 'don_bonus_progression');
    refus({ cible: 'chakra', arme_famille_id: 'arc' }, 'don_bonus_famille');
    refus({ cible: 'chakra', condition: 'en_l_air' }, 'don_bonus_condition');
    refus({ cible: 'symbiose_am', valeur: 1 }, 'don_bonus_symbiose');
    refus({ cible: 'symbiose_am', valeur: 2, pas: 1, niveaux: 5 }, 'don_bonus_symbiose');
    refus({ cible: 'symbiose_am', valeur: 2, condition: 'sans_armure' }, 'don_bonus_symbiose');
  } finally {
    db.close();
  }
});

test('0198 : un don ne donne pas deux fois le même bonus ; une condition ou une famille d’armes de plus en fait un autre', () => {
  const db = baseDEssai();
  try {
    for (const parent of [{}, { capacite_id: null, entree_id: 'entree' }, { capacite_id: null, race_don_id: 'race-don' }]) {
      bonus(db, { ...parent, cible: 'armure_ap', valeur: 1 });
      bonus(db, { ...parent, cible: 'armure_ap', valeur: 2, condition: 'sans_armure' });
      bonus(db, { ...parent, cible: 'degats_armes', valeur: 1 });
      bonus(db, { ...parent, cible: 'degats_armes', valeur: 2, arme_famille_id: 'arc' });
      assert.throws(() => bonus(db, { ...parent, cible: 'armure_ap', valeur: 3 }), /UNIQUE/);
      assert.throws(() => bonus(db, { ...parent, cible: 'armure_ap', valeur: 3, condition: 'sans_armure' }), /UNIQUE/);
      assert.throws(() => bonus(db, { ...parent, cible: 'degats_armes', valeur: 3, arme_famille_id: 'arc' }), /UNIQUE/);
    }
  } finally {
    db.close();
  }
});

test('0198 : un don supprimé emporte ses bonus', () => {
  const db = baseDEssai();
  try {
    bonus(db, {});
    bonus(db, { capacite_id: null, entree_id: 'entree' });
    bonus(db, { capacite_id: null, race_don_id: 'race-don' });
    for (const [table, reste] of [['capacite', 2], ['classe_annexe_entree', 1], ['race_don', 0]]) {
      db.exec(`DELETE FROM ${table}`);
      assert.equal(combien(db), reste, table);
    }
  } finally {
    db.close();
  }
});
