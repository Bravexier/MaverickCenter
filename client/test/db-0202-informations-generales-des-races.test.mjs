// Migration 0202 (R521) : l'encart « Informations générales » d'une race, colonnes de race et table race_mensuration (tailles et
// poids par public). Lignes d'essai sur la structure de data/schema.sql, aucun contenu lu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';

const lire = (...chemin) => readFileSync(join(trouverRacine(), 'data', ...chemin), 'utf8');
const SCHEMA = lire('schema.sql');
const MIGRATION = lire('migrations', '0202-informations-generales-des-races.sql');
const COLONNES = ['nom_masculin', 'nom_feminin', 'nom_pluriel', 'note_noms', 'esperance_de_vie', 'culture_reference', 'informations'];

function inserer(db, table, o) {
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO ${table} (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
}

/** Une race d'essai ; les clés étrangères sont suspendues (ni page ni famille). */
function poserUneRace(db, extra = {}) {
  inserer(db, 'race', {
    id: 'races/essai', nom: 'Essai', ordre: 1, sante_depart: 1, chakra_depart: 1, barriere_bonus: 0, vitesse_sol: 1, vitesse_nage: 1,
    origine: 'races', source_ref: 'essai', mono_magie: 0, onglet: 'Essai', description_generale: 'x', histoire: 'x', avantages: 'x',
    inconvenients: 'x', don_base: 'x', ...extra,
  });
}

const base = (options = {}) => {
  const db = new DatabaseSync(':memory:', options);
  db.exec(SCHEMA);
  return db;
};

test('migration 0202 : la race en place garde ses textes, les nouveautés naissent vides, la structure est celle de data/schema.sql', () => {
  const avant = base({ enableForeignKeyConstraints: false });
  avant.exec('DROP TABLE race_mensuration');
  for (const c of COLONNES) avant.exec(`ALTER TABLE race DROP COLUMN ${c}`);
  poserUneRace(avant, { description: 'Texte en place.' });
  avant.exec(MIGRATION);
  const race = avant.prepare('SELECT * FROM race').get();
  assert.equal(race.description, 'Texte en place.');
  assert.deepEqual(COLONNES.map((c) => race[c]), COLONNES.map(() => null));
  assert.equal(avant.prepare('SELECT count(*) AS n FROM race_mensuration').get().n, 0);
  assert.deepEqual(comparerLesSchemas(base(), avant), []);
});

test('encart de race : chaque champ est facultatif et indépendant, un texte vide est refusé (vide = NULL)', () => {
  const db = base({ enableForeignKeyConstraints: false });
  poserUneRace(db, { nom_feminin: 'Essaie' }); // le féminin seul
  for (const c of COLONNES) {
    assert.throws(() => db.prepare(`UPDATE race SET ${c} = ''`).run(), /CHECK/, c);
    db.prepare(`UPDATE race SET ${c} = ?`).run('a\n\nb'.repeat(2000));
    db.prepare(`UPDATE race SET ${c} = NULL`).run();
  }
});

test('race_mensuration : une ligne par race et par public, bornes partielles admises, entiers positifs ordonnés', () => {
  const db = base({ enableForeignKeyConstraints: false });
  const poser = (sexe, o) => inserer(db, 'race_mensuration', { race_id: 'races/essai', sexe, ...o });
  poser('commun', { taille_min_cm: 180, taille_max_cm: 210 });
  poser('M', { poids_moy_kg: 110 });
  poser('F', { poids_moy_kg: 90, poids_min_kg: 90, poids_max_kg: 90 });
  assert.throws(() => poser('F', { poids_moy_kg: 1 }), /UNIQUE/);
  const refus = (o) => {
    db.exec("DELETE FROM race_mensuration WHERE sexe = 'M'");
    assert.throws(() => poser('M', o), /CHECK|cannot store/, JSON.stringify(o));
  };
  refus({}); // pas de ligne vide
  for (const unite of ['taille_%_cm', 'poids_%_kg']) {
    const [min, moy, max] = ['min', 'moy', 'max'].map((b) => unite.replace('%', b));
    for (const colonne of [min, moy, max]) { refus({ [colonne]: 0 }); refus({ [colonne]: 1.5 }); }
    refus({ [min]: 2, [moy]: 1 });
    refus({ [moy]: 2, [max]: 1 });
    refus({ [min]: 2, [max]: 1 }); // sans moyenne
  }
  assert.throws(() => poser('X', { poids_moy_kg: 1 }), /CHECK/);
});

test('race_mensuration suit sa race : une race inconnue est refusée, une race qui a des mesures ne se supprime pas seule', () => {
  const db = base();
  db.exec('PRAGMA foreign_keys = OFF');
  poserUneRace(db);
  db.exec('PRAGMA foreign_keys = ON');
  inserer(db, 'race_mensuration', { race_id: 'races/essai', sexe: 'commun', poids_moy_kg: 50 });
  assert.throws(() => inserer(db, 'race_mensuration', { race_id: 'races/inconnue', sexe: 'commun', poids_moy_kg: 50 }), /FOREIGN KEY/);
  assert.throws(() => db.exec("DELETE FROM race WHERE id = 'races/essai'"), /FOREIGN KEY/);
});
