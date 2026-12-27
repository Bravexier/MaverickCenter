// Migration 0200 (décisions R510, R511) : le « Sexe » facultatif d'une fiche (il décide du coup de patte de l'Anansi) et le choix qu'un don demande
// (famille d'armes ou endroit du corps). Lignes d'essai sur la structure de data/schema.sql, aucun contenu lu.
//   node --test test/db-0200-sexe-et-choix-des-dons.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { rejouerLaMigration } from './aide-migration-rejouee.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const baseNeuve = () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
};
/** Une fiche d'essai, clés étrangères suspendues : les colonnes obligatoires reçoivent un remplissage, contraintes suspendues. */
function poserUneFiche(db, id) {
  db.exec('PRAGMA ignore_check_constraints = ON');
  const o = { id };
  for (const c of db.prepare('SELECT name, type, "notnull" AS n, dflt_value AS d FROM pragma_table_info(\'personnage\')').all()) {
    if (c.n && c.d === null && !(c.name in o)) o[c.name] = c.type === 'TEXT' ? 'x' : 1;
  }
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO personnage (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
  db.exec('PRAGMA ignore_check_constraints = OFF');
}

test('0200 : rejouée sur la base d’avant, la migration rend la structure de data/schema.sql, sans toucher aux fiches', () => {
  const db = baseNeuve();
  try {
    db.exec('DROP TABLE personnage_don_choix');
    db.exec('ALTER TABLE personnage DROP COLUMN sexe');
    poserUneFiche(db, 'a');
    // l'ajout d'une colonne contrôlée revérifie les lignes en place : la fiche d'essai, remplie sans égard aux autres contraintes, les suspend encore
    db.exec('PRAGMA ignore_check_constraints = ON');
    db.exec('BEGIN');
    rejouerLaMigration(db, '0200-sexe-et-choix-des-dons.sql');
    db.exec('COMMIT');
    db.exec('PRAGMA ignore_check_constraints = OFF');
    assert.deepEqual(comparerLesSchemas(db, baseNeuve()), []);
    assert.equal(db.prepare('SELECT sexe FROM personnage').get().sexe, null);
    assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_don_choix').get().n, 0, 'structure seule');
  } finally {
    db.close();
  }
});

test('0200 : « Sexe » est F, M ou vide ; il est la dernière colonne de la fiche', () => {
  const db = baseNeuve();
  try {
    assert.equal(db.prepare('SELECT name FROM pragma_table_info(\'personnage\')').all().at(-1).name, 'sexe');
    poserUneFiche(db, 'a');
    for (const sexe of ['F', 'M', null]) db.prepare('UPDATE personnage SET sexe = ?').run(sexe);
    assert.throws(() => db.prepare('UPDATE personnage SET sexe = ?').run('X'), /CHECK constraint/);
  } finally {
    db.close();
  }
});

test('0200 : un choix retient une famille d’armes ou un endroit, jamais les deux ni aucun ; un par don ; il part avec sa fiche', () => {
  const db = baseNeuve();
  try {
    poserUneFiche(db, 'a');
    const poser = (source, plus) => db.prepare('INSERT INTO personnage_don_choix (personnage_id, source, arme_famille_id, zone) VALUES (?, ?, ?, ?)')
      .run('a', source, plus.arme_famille_id ?? null, plus.zone ?? null);
    poser('don-1', { arme_famille_id: 'arc' });
    for (const [i, zone] of ['tete', 'torse', 'bras'].entries()) poser(`don-zone-${i}`, { zone });
    for (const zone of ['jambes', 'choisie']) assert.throws(() => poser('don-2', { zone }), /CHECK constraint/, zone);
    assert.throws(() => poser('don-2', {}), /CHECK constraint/, 'ni l’un ni l’autre');
    assert.throws(() => poser('don-2', { arme_famille_id: 'arc', zone: 'tete' }), /CHECK constraint/, 'les deux');
    assert.throws(() => poser('don-1', { zone: 'tete' }), /UNIQUE/, 'un choix par don');
    assert.throws(() => poser('', { zone: 'tete' }), /CHECK constraint/, 'sans don');
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('DELETE FROM personnage');
    assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_don_choix').get().n, 0, 'cascade');
  } finally {
    db.close();
  }
});
