// Migration data/migrations/0125-types-de-degats-et-magies-en-mots-cles.sql (lot « liens glossaire : types de dégâts et magies », demande du
// propriétaire du 2026-11-14 : « les armes et armures référencera leur type ou résistance (taille, estoc et frappe) via ce mot clé. De même pour les
// magies. », « Si ils existent! ») : la table type_degats (une ligne par valeur fermée des colonnes de type de dégâts, son mot-clé, ou la magie du même
// nom pour feu, eau, glace) et la colonne magie.mot_cle_id (retirée à la 0150 : le mot-clé d'une magie est celui de sa page, page.mot_cle_id, l'id étant
// partagé ; ce test le lit là). Les colonnes qui portent les valeurs gardent leurs données et leur CHECK.
// Le site de dev peut changer ces références : une fusion de mots-clés les reporte sur le mot-clé gardé (serveur/edition-mots-cles.mjs#reporterLesReferences),
// et l'adresse d'un mot-clé se modifie. Ce que la migration a posé se lit donc dans l'état de la migration (test/aide-base-d-import.mjs,
// baseDImport({ garder: lotsAvant('0125') }) : Frappe, Taille et Estoc, créés sur le site avant elle, y restent) ; l'état courant ne garde que des
// invariants (chaque valeur des CHECK a sa ligne, chaque référence existe, CHECK de forme). À l'import sans lot gardé (baseDImport()), ces trois
// mots-clés n'existent pas et la référence vaut NULL.
//   node --test test/db-0125-types-de-degats-et-magies.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { baseDImport, lotsAvant } from './aide-base-d-import.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const db = ouvrirBase({ sansExemples: false });

/** Les colonnes dont le CHECK énumère des types de dégâts (une liste qui contient 'estoc'), hors type_degats : `table.colonne` -> valeurs admises. */
function colonnesDeTypeDeDegats(base) {
  const colonnes = new Map();
  for (const { name, sql } of base.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql IS NOT NULL").all()) {
    for (const [, colonne, liste] of sql.matchAll(/CHECK \((\w+) IN \(([^)]*)\)\)/g)) {
      const valeurs = [...liste.matchAll(/'([^']*)'/g)].map((m) => m[1]);
      if (name !== 'type_degats' && valeurs.includes('estoc')) colonnes.set(`${name}.${colonne}`, valeurs);
    }
  }
  return colonnes;
}

test('les colonnes de type de dégâts : les huit du lot, et chacune de leurs valeurs a sa ligne dans type_degats', () => {
  const colonnes = colonnesDeTypeDeDegats(db);
  assert.deepEqual([...colonnes.keys()].sort(), [
    'arme_degats.type_degats', 'arme_elementaire_degats.type_degats', 'armure_degats.type_degats', 'magie_resistance.cible_physique', 'personnage_arme.type_degats_choisi',
  ], 'une colonne de type de dégâts ajoutée au schéma : ses valeurs ont leur ligne dans type_degats');
  // 0170 (R366) : les trois colonnes du bestiaire n'ont plus de CHECK de vocabulaire, la clé étrangère vers type_degats le dit
  for (const cle of ['creature_attaque_type.type', 'creature_capacite_resistance.cible_degat', 'invocation_resistance.cible_degat']) {
    const [table, colonne] = cle.split('.');
    assert.ok(db.prepare(`PRAGMA foreign_key_list(${table})`).all().some((f) => f.from === colonne && f.table === 'type_degats' && f.to === 'id'), `${cle} : clé vers type_degats`);
    colonnes.set(cle, [...new Set(db.prepare(`SELECT DISTINCT "${colonne}" AS v FROM "${table}" WHERE "${colonne}" IS NOT NULL`).all().map((r) => r.v))]);
  }
  const lignes = new Set(db.prepare('SELECT id FROM type_degats').all().map((l) => l.id));
  const valeurs = new Set([...colonnes.values()].flat());
  for (const v of valeurs) assert.ok(lignes.has(v), `${v} : une ligne par valeur admise`);
  // migration 0130 (R298) : les autres lignes sont les types des attaques de carte (monstre_attaque_type.type, clé étrangère), que le CHECK de
  // type_degats.id énumère ; le test db-0130-types-des-attaques-de-monstre.test.mjs les éprouve
  const admis = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'type_degats'").get().sql.match(/CHECK \(id IN \(([^)]*)\)\)/)[1];
  for (const l of lignes) assert.ok(valeurs.has(l) || admis.includes(`'${l}'`), `${l} : une valeur admise par type_degats`);
  // les données en place : chaque valeur écrite a sa ligne (le CHECK de la colonne le garantit déjà ; la table et le CHECK disent la même liste)
  for (const cle of colonnes.keys()) {
    const [table, colonne] = cle.split('.');
    for (const { v } of db.prepare(`SELECT DISTINCT "${colonne}" AS v FROM "${table}" WHERE "${colonne}" IS NOT NULL`).all()) assert.ok(lignes.has(v), `${cle} = ${v}`);
  }
});

test('contraintes (base neuve) : magie_id pour feu, eau, glace seulement, jamais avec mot_cle_id ; aucune autre valeur', () => {
  // sans clés étrangères : seuls les CHECK et l'index unique sont éprouvés (ni page ni famille à poser)
  const essai = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  essai.exec(SCHEMA);
  const magie = (id, ordre) => essai.prepare('INSERT INTO magie (id, nom, nom_cle, onglet, ordre, origine, source_ref, mono_magie) ' +
    "VALUES (?, ?, ?, ?, ?, 'magies', 'essai', 0)").run(id, id, id.replace('/', '-'), id, ordre);
  magie('magies/essai', 1);
  const poser = (id, motCle, magie) => {
    essai.prepare('INSERT INTO type_degats (id, mot_cle_id, magie_id) VALUES (?, ?, ?)').run(id, motCle, magie);
    essai.prepare('DELETE FROM type_degats WHERE id = ?').run(id);
  };
  for (const id of ['taille', 'estoc', 'frappe', 'physique', 'sonore']) {
    assert.doesNotThrow(() => poser(id, 9001, null), id);
    assert.doesNotThrow(() => poser(id, null, null), id);
    assert.throws(() => poser(id, null, 'magies/essai'), /CHECK/, `${id} : pas de magie`);
  }
  // la magie du même nom (migration 0130 : le CHECK fixe la magie de chaque id ; sans clés étrangères, la magie n'a pas à exister ici)
  for (const [id, m] of [['feu', 'magies/magie-du-feu'], ['eau', 'magies/magie-de-leau'], ['glace', 'magies/magie-de-la-glace']]) {
    assert.doesNotThrow(() => poser(id, null, m), id);
    assert.throws(() => poser(id, null, null), /CHECK/, `${id} : sa magie`);
    assert.throws(() => poser(id, null, 'magies/essai'), /CHECK/, `${id} : pas une autre magie`);
    assert.throws(() => poser(id, 9001, m), /CHECK/, `${id} : le mot-clé passe par la magie`);
  }
  // migration 0173 (R406) : l'acide est un type sans magie ni mot-clé ; un id hors liste reste refusé
  assert.doesNotThrow(() => poser('acide', null, null));
  assert.throws(() => poser('acide', null, 'magies/essai'), /CHECK/);
  assert.throws(() => poser('inconnu', null, null), /CHECK/);
  // le mot-clé d'une magie est celui de sa page (0150) : la table magie n'a plus la colonne ni l'index ; deux pages n'ont jamais le même mot-clé (page_ancre_mot_cle)
  assert.ok(!essai.prepare("SELECT name FROM pragma_table_info('magie')").all().some((c) => c.name === 'mot_cle_id'));
  assert.equal(essai.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'magie_mot_cle'").get().n, 0);
  assert.equal(essai.prepare("SELECT \"unique\" AS u FROM pragma_index_list('page') WHERE name = 'page_ancre_mot_cle'").get()?.u, 1);
  essai.close();
});

test('sans cascade, comme sort_mot_cle : un mot-clé qui définit un type de dégâts ou une magie (par sa page) ne se supprime pas', () => {
  for (const [table, colonne] of [['type_degats', 'mot_cle_id'], ['page', 'mot_cle_id']]) {
    const cle = db.prepare(`SELECT * FROM pragma_foreign_key_list('${table}') WHERE "from" = ?`).get(colonne);
    assert.deepEqual([cle.table, cle.to, cle.on_delete], ['mot_cle', 'id', 'NO ACTION'], `${table}.${colonne}`);
    assert.equal(db.prepare(`SELECT "notnull" AS n FROM pragma_table_info('${table}') WHERE name = ?`).get(colonne).n, 0, `${table}.${colonne} nullable`);
  }
});

test('état courant : chaque référence existe, chaque magie a un mot-clé distinct, feu, eau, glace ont une magie qui a le sien', () => {
  for (const { id, mot_cle_id: m } of db.prepare('SELECT id, mot_cle_id FROM type_degats WHERE mot_cle_id IS NOT NULL').all()) {
    assert.ok(db.prepare('SELECT 1 FROM mot_cle WHERE id = ?').get(m), `type_degats ${id} : mot-clé ${m}`);
  }
  for (const { id, magie_id: m } of db.prepare('SELECT id, magie_id FROM type_degats WHERE magie_id IS NOT NULL').all()) {
    assert.ok(db.prepare('SELECT 1 FROM magie WHERE id = ?').get(m), `type_degats ${id} : magie ${m}`);
  }
  const poses = db.prepare('SELECT p.mot_cle_id FROM magie m JOIN page p ON p.id = m.id WHERE p.mot_cle_id IS NOT NULL').all().map((l) => l.mot_cle_id);
  assert.equal(new Set(poses).size, poses.length, 'deux magies n\'ont jamais le même mot-clé');
  for (const m of poses) assert.ok(db.prepare('SELECT 1 FROM mot_cle WHERE id = ?').get(m), `magie : mot-clé ${m}`);
  assert.deepEqual(db.prepare('SELECT * FROM pragma_foreign_key_check(\'type_degats\')').all(), []);
});

test('état de la migration : Taille 440, Estoc 441, Frappe 439 ; physique et sonore sans mot-clé ; feu, eau, glace par la magie de leurs attaques', () => {
  const base = baseDImport({ garder: lotsAvant('0125') });
  const lignes = Object.fromEntries(base.prepare('SELECT id, mot_cle_id, magie_id FROM type_degats').all().map((l) => [l.id, { ...l }]));
  // ids figés des mots-clés (data/rows/mot_cle.sql), créés sur le site avant la migration
  assert.deepEqual({ taille: lignes.taille.mot_cle_id, estoc: lignes.estoc.mot_cle_id, frappe: lignes.frappe.mot_cle_id }, { taille: 440, estoc: 441, frappe: 439 });
  for (const id of ['physique', 'sonore']) assert.deepEqual([lignes[id].mot_cle_id, lignes[id].magie_id], [null, null], `${id} : le glossaire n'a pas ce mot-clé`);
  for (const id of ['taille', 'estoc', 'frappe']) assert.ok(base.prepare('SELECT 1 FROM mot_cle WHERE id = ?').get(lignes[id].mot_cle_id), id);
  // feu, eau, glace : la magie du même nom, celle que portent leurs attaques de créature (0170, R366 : la magie d'une attaque se lit sur type_degats, plus sur
  // creature_attaque_type.magie_id)
  for (const id of ['feu', 'eau', 'glace']) {
    assert.ok(base.prepare('SELECT 1 FROM creature_attaque_type WHERE type = ?').get(id), `${id} : des attaques de ce type`);
    assert.ok(lignes[id].magie_id, `${id} : la magie de ses attaques, celle de type_degats`);
    // le mot-clé d'une magie est celui de sa page (0150) ; la page le porte par une décision du site, absente de l'état d'import : l'état courant le dit
    assert.ok(db.prepare('SELECT mot_cle_id FROM page WHERE id = ?').get(lignes[id].magie_id)?.mot_cle_id != null, `${id} : son mot-clé est celui de la page de la magie`);
  }
});

test('état courant : le mot-clé de la page d\'une magie (page.mot_cle_id) est celui qui mène à cette page', () => {
  const base = db; // la page porte son mot-clé par une décision du site (R309), que l'état d'import n'a pas
  // l'adresse d'un mot-clé se lit sur son élément (migration 0136)
  const motsCles = motsClesDeLaBase(base, { elements: false });
  for (const m of base.prepare('SELECT m.id, p.mot_cle_id FROM magie m JOIN page p ON p.id = m.id ORDER BY m.id').all()) {
    const versLaPage = motsCles.find((k) => k.url === `/${m.id}/`);
    assert.ok(versLaPage, `${m.id} : un mot-clé mène à sa page`);
    assert.equal(m.mot_cle_id, versLaPage.id, `${m.id} : le mot-clé de sa page`);
  }
});

test('chaque magie a son mot-clé (page.mot_cle_id) ; à l\'import, un mot-clé créé par le site n\'existe pas et la référence d\'un type de dégâts vaut NULL', () => {
  const dImport = baseDImport();
  assert.deepEqual(db.prepare('SELECT m.id FROM magie m JOIN page p ON p.id = m.id WHERE p.mot_cle_id IS NULL').all(), [], 'les magies ont leur mot-clé (verrouillé, R218)');
  for (const l of dImport.prepare('SELECT id, mot_cle_id FROM type_degats WHERE mot_cle_id IS NOT NULL').all()) {
    assert.ok(dImport.prepare('SELECT 1 FROM mot_cle WHERE id = ?').get(l.mot_cle_id), `${l.id} : mot-clé ${l.mot_cle_id} présent à l'import`);
  }
  assert.deepEqual(dImport.prepare('PRAGMA foreign_key_check').all(), []);
});
