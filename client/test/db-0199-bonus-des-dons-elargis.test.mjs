// Migration 0199 (décisions R506 à R512) : la table des bonus des dons élargie (armes visées par un genre, posture, mesure du « tous les N », endroit du
// corps, type de dégâts, nouvelles cibles et conditions). Lignes d'essai sur la structure de data/schema.sql, aucun contenu lu.
//   node --test test/db-0199-bonus-des-dons-elargis.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { rejouerLaMigration } from './aide-migration-rejouee.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const NEUVES = ['arme_genre', 'posture_id', 'mesure', 'zone', 'type_degats_id'];

/** Une base neuve en mémoire, clés étrangères suspendues : les dons, familles, postures et types cités n'y sont que des identifiants. */
function baseNeuve() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}

const bonus = (db, plus) => {
  const o = { capacite_id: 'don', cible: 'armure_ap', valeur: 5, ...plus };
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO don_bonus (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
};
const passe = (db, plus) => {
  db.exec('BEGIN');
  try {
    bonus(db, plus);
  } finally {
    db.exec('ROLLBACK');
  }
};

test('0199 : rejouée sur la base d’avant, la migration garde les lignes et leurs numéros et rend la structure de data/schema.sql', () => {
  const db = baseNeuve();
  try {
    db.exec('DROP TABLE don_bonus');
    db.exec('BEGIN');
    rejouerLaMigration(db, '0198-bonus-des-dons.sql');
    bonus(db, { id: 3, condition: 'sans_armure' });
    bonus(db, { id: 12, cible: 'degats_armes', arme_famille_id: 'arc', pas: 1, niveaux: 5 });
    const avant = db.prepare('SELECT * FROM don_bonus ORDER BY id').all();
    rejouerLaMigration(db, '0199-bonus-des-dons-elargis.sql');
    db.exec('COMMIT');
    assert.deepEqual(comparerLesSchemas(db, baseNeuve()), []);
    assert.deepEqual(db.prepare('SELECT * FROM don_bonus ORDER BY id').all().map((l) => ({ ...l })), avant.map((l) => ({ ...l, ...Object.fromEntries(NEUVES.map((c) => [c, null])) })));
    assert.deepEqual(db.prepare('SELECT name FROM pragma_table_info(\'don_bonus\')').all().map((c) => c.name).slice(-NEUVES.length), NEUVES, 'en dernier');
  } finally {
    db.close();
  }
});

test('0199 : les nouvelles cibles, conditions, genres d’armes, mesures et zones sont admis (R507 à R510)', () => {
  const db = baseNeuve();
  try {
    for (const cible of ['degats_sorts', 'portee_sorts', 'degats_subis', 'degats_magiques_subis']) passe(db, { cible });
    for (const condition of ['avec_armure', 'deux_armes', 'sante_sous_moitie', 'chakra_sur_moitie']) passe(db, { cible: 'vitesse_sol', condition });
    for (const cible of ['degats_subis', 'degats_magiques_subis']) passe(db, { cible, valeur: -4, condition: 'premier_coup_du_tour' });
    for (const arme_genre of ['contact', 'distance', 'legeres', 'elementaires', 'choisie']) {
      passe(db, { cible: 'degats_armes', arme_genre });
      passe(db, { cible: 'portee_armes', arme_genre });
    }
    for (const zone of ['tete', 'torse', 'bras', 'jambes', 'choisie']) for (const cible of ['armure_ap', 'armure_am']) passe(db, { cible, zone });
    for (const mesure of ['sante_perdue', 'chakra']) passe(db, { cible: 'degats_armes', valeur: 0, pas: 2, niveaux: 10, mesure });
    passe(db, { cible: 'degats_armes', posture_id: 'posture' });
    passe(db, { cible: 'degats_subis', valeur: -6, type_degats_id: 'glace' });
  } finally {
    db.close();
  }
});

test('0199 : ce que les contraintes nommées refusent', () => {
  const db = baseNeuve();
  try {
    const refus = (plus, regle) => assert.throws(() => passe(db, plus), new RegExp(regle), JSON.stringify(plus));
    refus({ cible: 'degats_armes', arme_genre: 'lance' }, 'don_bonus_arme_genre');
    refus({ cible: 'degats_armes', arme_genre: 'contact', arme_famille_id: 'arc' }, 'don_bonus_famille_ou_genre');
    refus({ cible: 'degats_sorts', arme_genre: 'contact' }, 'don_bonus_famille');
    refus({ cible: 'degats_armes', mesure: 'chakra' }, 'don_bonus_mesure_avec_pas');
    refus({ cible: 'degats_armes', pas: 1, niveaux: 5, mesure: 'xp' }, 'don_bonus_mesure');
    refus({ cible: 'sante', zone: 'tete' }, 'don_bonus_zone_armure');
    refus({ cible: 'armure_ap', zone: 'pieds' }, 'don_bonus_zone');
    refus({ cible: 'degats_magiques_subis', type_degats_id: 'glace' }, 'don_bonus_type_de_degats');
    refus({ cible: 'degats_armes', condition: 'premier_coup_du_tour' }, 'don_bonus_premier_coup');
    // ce qui dépend du moment ne joue jamais sur un maximum que ce moment mesure, ni sur la posture Symbiose (R509)
    for (const cible of ['sante', 'chakra', 'barriere', 'symbiose_am']) {
      const valeur = 2;
      for (const moment of [{ posture_id: 'posture' }, { pas: 1, niveaux: 5, mesure: 'chakra' }, { condition: 'sante_sous_moitie' }, { condition: 'chakra_sur_moitie' }]) {
        refus({ cible, valeur, ...moment }, cible === 'symbiose_am' ? 'don_bonus_(moment|symbiose)' : 'don_bonus_moment');
      }
    }
  } finally {
    db.close();
  }
});

test('0199 : un bonus est le même quand toutes ses dimensions le sont ; une de plus en fait un autre', () => {
  const db = baseNeuve();
  try {
    for (const parent of [{}, { capacite_id: null, entree_id: 'entree' }, { capacite_id: null, race_don_id: 'race-don' }]) {
      const lignes = [
        { cible: 'degats_armes' }, { cible: 'degats_armes', arme_genre: 'contact' }, { cible: 'degats_armes', arme_genre: 'distance' },
        { cible: 'degats_armes', posture_id: 'neutre' }, { cible: 'degats_armes', pas: 1, niveaux: 5, mesure: 'chakra' },
        { cible: 'armure_ap', zone: 'jambes' }, { cible: 'armure_ap', zone: 'choisie' },
        { cible: 'degats_subis', type_degats_id: 'glace' }, { cible: 'degats_subis', type_degats_id: 'feu' }, { cible: 'degats_subis' },
      ];
      for (const l of lignes) bonus(db, { ...parent, ...l });
      for (const l of lignes) assert.throws(() => bonus(db, { ...parent, ...l, valeur: 9 }), /UNIQUE/, JSON.stringify(l));
    }
  } finally {
    db.close();
  }
});
