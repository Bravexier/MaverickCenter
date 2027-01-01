// Migration 0203 : les objets légendaires (objet_legendaire, ses magies et ses blocs). Objets d'essai inventés sur la structure de data/schema.sql,
// aucun contenu lu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';

const lire = (...chemin) => readFileSync(join(trouverRacine(), 'data', ...chemin), 'utf8');
const SCHEMA = lire('schema.sql');
const MIGRATION = lire('migrations', '0203-objets-legendaires.sql');
const TABLES = ['objet_legendaire', 'objet_legendaire_magie', 'objet_legendaire_bloc'];
const OBJET = 'lore/objet-d-essai';

function inserer(db, table, o) {
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO ${table} (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
}

function base() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}

// Une base où un objet d'essai existe ; les clés étrangères ne sont allumées qu'ensuite (la page et les magies d'essai ne sont pas créées).
function baseAvecObjet() {
  const db = base();
  inserer(db, 'objet_legendaire', { page_id: OBJET, categorie: 'arme' });
  return db;
}

test('0203 sur une base d’avant : les trois tables naissent vides, même structure que data/schema.sql', () => {
  const avant = base();
  for (const table of [...TABLES].reverse()) avant.exec(`DROP TABLE ${table}`);
  avant.exec(MIGRATION);
  avant.exec(lire('migrations', '0204-illustration-des-objets-legendaires.sql')); // les colonnes ajoutées ensuite
  avant.exec(lire('migrations', '0205-armes-legendaires-famille.sql'));
  avant.exec(lire('migrations', '0207-armes-legendaires-sans-arme-de-base.sql')); // la colonne arme_id, retirée depuis (R525)
  assert.deepEqual(comparerLesSchemas(avant, base()), []);
  for (const table of TABLES) assert.equal(avant.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0, table);
});

test('objet_legendaire : page du Codex seulement, catégorie fermée, une ligne par objet, aucune chaîne vide', () => {
  const db = baseAvecObjet();
  const poser = (o) => inserer(db, 'objet_legendaire', { page_id: 'lore/autre-essai', categorie: 'autre', ...o });
  assert.throws(() => poser({ page_id: 'races/essai' }), /CHECK/);
  assert.throws(() => poser({ page_id: 'lore/' }), /CHECK/);
  assert.throws(() => poser({ categorie: 'armure' }), /CHECK/);
  assert.throws(() => poser({ categorie: null }), /NOT NULL/);
  for (const colonne of ['arme_origine', 'lore_origine', 'lore_rarete', 'lore_statut', 'mode_super_effet', 'mode_super_apparence']) {
    assert.throws(() => poser({ [colonne]: '' }), /CHECK/, colonne);
  }
  assert.throws(() => poser({ figure: 'lance' }), /CHECK/);
  assert.throws(() => poser({ figure: '' }), /CHECK/);
  poser({ figure: 'epee', arme_origine: 'Légende d’essai' });
  for (const [i, figure] of ['champignon', 'baton', 'batons', 'gemme', null].entries()) poser({ page_id: `lore/figure-${i}`, figure });
  assert.throws(() => poser({}), /UNIQUE/);
});

test('objet_legendaire_magie : rang à partir de 1, une magie une seule fois par objet', () => {
  const db = baseAvecObjet();
  const poser = (rang, magie_id) => inserer(db, 'objet_legendaire_magie', { page_id: OBJET, rang, magie_id });
  poser(1, 'magies/essai-a');
  poser(2, 'magies/essai-b');
  assert.throws(() => poser(0, 'magies/essai-c'), /CHECK/);
  assert.throws(() => poser(1, 'magies/essai-c'), /UNIQUE/);
  assert.throws(() => poser(3, 'magies/essai-a'), /UNIQUE/);
});

test('objet_legendaire_bloc : le rang 1 seul est sans titre et jamais en Mode Super ; codes et textes contraints', () => {
  const db = baseAvecObjet();
  const poser = (o) => inserer(db, 'objet_legendaire_bloc', { page_id: OBJET, rang: 2, titre: 'Forme d’essai', ...o });
  inserer(db, 'objet_legendaire_bloc', { page_id: OBJET, rang: 1 });
  assert.equal(db.prepare('SELECT mode_super FROM objet_legendaire_bloc WHERE rang = 1').get().mode_super, 0);
  db.exec('DELETE FROM objet_legendaire_bloc');
  assert.throws(() => poser({ rang: 1 }), /CHECK/, 'titre au rang 1');
  assert.throws(() => poser({ titre: null }), /CHECK/, 'rang 2 sans titre');
  assert.throws(() => poser({ rang: 1, titre: null, mode_super: 1 }), /CHECK/);
  assert.throws(() => poser({ rang: 0 }), /CHECK/);
  assert.throws(() => poser({ mode_super: 2 }), /CHECK/);
  assert.throws(() => poser({ competence: 'arme-de-jet' }), /CHECK/);
  const textes = ['titre', 'type_objet', 'degats', 'bonus', 'solidite', 'magie_requise', 'element', 'alignement', 'prise', 'bouclier', 'poids', 'texte'];
  for (const colonne of textes) assert.throws(() => poser({ [colonne]: '' }), /CHECK/, colonne);
  for (const [i, competence] of ['arme-lourde', 'arme-legere', 'les-deux'].entries()) poser({ rang: i + 2, competence, mode_super: 1 });
  assert.throws(() => poser({}), /UNIQUE/);
});

test('magies et blocs suivent leur objet : objet inconnu refusé, un objet qui en a ne se supprime pas seul', () => {
  for (const [table, ligne] of [['objet_legendaire_magie', { rang: 1, magie_id: 'magies/essai' }], ['objet_legendaire_bloc', { rang: 1 }]]) {
    const db = baseAvecObjet();
    inserer(db, table, { page_id: OBJET, ...ligne });
    db.exec('PRAGMA foreign_keys = ON');
    assert.throws(() => inserer(db, table, { page_id: 'lore/inconnu', ...ligne }), /FOREIGN KEY/, table);
    assert.throws(() => db.prepare('DELETE FROM objet_legendaire WHERE page_id = ?').run(OBJET), /FOREIGN KEY/, table);
  }
});
