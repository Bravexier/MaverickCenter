// Migration 0194 (décisions R445 et suivantes) : les trois tables de la galerie des images (section 13). La base est faite de data/schema.sql seul : aucun
// contenu n'est lu.
//   node --test test/db-0194-galerie.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { rejouerLaMigration } from './aide-migration-rejouee.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const TABLES = ['galerie_image', 'galerie_lien', 'galerie_fichier'];
const T = '2026-12-23T10:00:00Z';
const E = '0123456789abcdef';

function baseNeuve() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

/** Une fiche minimale, clés étrangères coupées (aucune référence au contenu). */
function poserUneFiche(db, id) {
  db.exec('PRAGMA foreign_keys = OFF');
  db.prepare(`INSERT INTO personnage (id, nature, visibilite, nom, mode_classe, xp, alignement_loyal, alignement_chaotique, alignement_bon, alignement_mauvais, bourse_pp,
    bourse_ro, bourse_rf, ambidextrie, cree_le, modifie_le) VALUES (?, 'pretire', 'tous', 'Essai', 'mono', 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)`).run(id, T, T);
  db.exec('PRAGMA foreign_keys = ON');
}

function inserer(db, table, ligne) {
  const cols = Object.keys(ligne);
  db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => ligne[c]));
}
const image = (db, plus) => inserer(db, 'galerie_image', plus);
const illustration = (e = E, plus = {}) => ({ id: `illustration:${e}`, source: 'illustration', empreinte: e, genre: 'artiste', modifiee_le: T, ...plus });
const deFiche = (plus = {}) => ({ id: `fiche:P1:${E}`, source: 'fiche', personnage_id: 'P1', empreinte: E, ...plus });
const duSite = (e = E, plus = {}) => ({ id: `portrait:${e}`, source: 'portrait', empreinte: e, ...plus });

test('0194 : rejouée, puis la 0195 qui refait galerie_image, la migration rend les tables et les index du schéma', () => {
  const db = baseNeuve();
  try {
    const forme = () => Object.fromEntries(TABLES.map((t) => [t, {
      colonnes: db.prepare(`PRAGMA table_xinfo(${t})`).all().map((c) => ({ ...c })),
      index: db.prepare('SELECT name, "unique", partial FROM pragma_index_list(?) ORDER BY name').all(t).map((i) => ({ ...i })),
      cles: db.prepare('SELECT * FROM pragma_foreign_key_list(?) ORDER BY id').all(t).map((c) => ({ ...c })),
    }]));
    const attendu = forme();
    db.exec('DROP TABLE galerie_fichier; DROP TABLE galerie_lien; DROP TABLE galerie_image');
    db.exec('BEGIN');
    for (const fichier of ['0194-galerie.sql', '0195-illustration-retiree.sql']) rejouerLaMigration(db, fichier);
    db.exec('COMMIT');
    assert.deepEqual(forme(), attendu);
    // CHECK, STRICT, WITHOUT ROWID et colonnes des index : seul le SQL des objets les porte.
    assert.deepEqual(comparerLesSchemas(db, baseNeuve()), []);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('0194 : ce que les contraintes admettent et refusent', () => {
  const db = baseNeuve();
  try {
    poserUneFiche(db, 'P1');
    poserUnCompte(db, 'u1', 'Essai');
    // admises
    image(db, illustration());
    image(db, deFiche({ mise_en_ligne_par: 'u1', mise_en_ligne_le: T }));
    image(db, duSite('aaaaaaaaaaaaaaaa'));
    db.prepare("UPDATE galerie_image SET floutee = 1, moderee_le = ? WHERE id = 'portrait:aaaaaaaaaaaaaaaa'").run(T);
    image(db, duSite('bbbbbbbbbbbbbbbb', { supprimee_le: T, moderee_le: T }));
    inserer(db, 'galerie_lien', { image_id: `illustration:${E}`, rang: 1, url: 'https://exemple.test/x' });

    const refus = (ligne, nom) => assert.throws(() => image(db, ligne), new RegExp(`CHECK constraint failed: ${nom}`), JSON.stringify(ligne));
    const F = 'ffffffffffffffff';
    refus(duSite(F, { id: 'portrait:eeeeeeeeeeeeeeee' }), 'galerie_image_id_de_sa_place');
    refus(deFiche({ personnage_id: null }), 'galerie_image_place');
    refus(deFiche({ id: `fiche:P1:${F}`, empreinte: F, genre: 'ia', modifiee_le: T, titre: 'Titre' }), 'galerie_image_titre_d_une_illustration');
    refus(illustration(F, { proprietaire: 'Quelqu’un' }), 'galerie_image_proprietaire_d_une_ia');
    refus(duSite(F, { genre: 'artiste' }), 'galerie_image_tag_date');
    refus(illustration(F, { genre: null, modifiee_le: null }), 'galerie_image_sans_tag');
    refus(duSite(F, { nom: 'Nom' }), 'galerie_image_sans_tag');
    refus(duSite(F, { floutee: 1 }), 'galerie_image_moderation_datee');
    refus(duSite(F, { retiree_le: T }), 'galerie_image_moderation_datee');
    refus({ id: 'site:logo', source: 'site', supprimee_le: T, moderee_le: T }, 'galerie_image_trace');

    assert.throws(() => inserer(db, 'galerie_lien', { image_id: `illustration:${E}`, rang: 2, url: 'javascript:alert(1)' }), /CHECK constraint failed/);
    const fichier = (plus) => inserer(db, 'galerie_fichier', { image_id: `illustration:${E}`, type: 'image/webp', largeur: 10, hauteur: 10, vignette: Buffer.from('v'), contenu: Buffer.from('c'), ...plus });
    assert.throws(() => fichier({ image_id: `fiche:P1:${E}` }), /CHECK constraint failed/, 'fichier d’une fiche');
    assert.throws(() => fichier({ contenu: Buffer.alloc(525001) }), /CHECK constraint failed/);
    assert.throws(() => fichier({ contenu: 'du texte' }), /cannot store TEXT value in BLOB column/);
    fichier({ contenu: Buffer.alloc(525000) });
  } finally {
    db.close();
  }
});

test('0194 : fiche supprimée, sa ligne et ses liens partent ; compte effacé, la ligne garde son tag et perd son compte', () => {
  const db = baseNeuve();
  try {
    poserUneFiche(db, 'P1');
    poserUnCompte(db, 'u1', 'Essai');
    image(db, deFiche({ genre: 'ia', nom: 'Outil', modifiee_le: T }));
    inserer(db, 'galerie_lien', { image_id: `fiche:P1:${E}`, rang: 1, url: 'https://exemple.test/x' });
    image(db, illustration('cccccccccccccccc', { mise_en_ligne_par: 'u1', mise_en_ligne_le: T }));

    db.prepare("DELETE FROM utilisateur WHERE id = 'u1'").run();
    const restee = db.prepare("SELECT genre, mise_en_ligne_par, mise_en_ligne_le FROM galerie_image WHERE source = 'illustration'").get();
    assert.deepEqual({ ...restee }, { genre: 'artiste', mise_en_ligne_par: null, mise_en_ligne_le: T });

    db.prepare("DELETE FROM personnage WHERE id = 'P1'").run();
    assert.equal(db.prepare("SELECT count(*) AS n FROM galerie_image WHERE source = 'fiche'").get().n, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM galerie_lien').get().n, 0);
  } finally {
    db.close();
  }
});
