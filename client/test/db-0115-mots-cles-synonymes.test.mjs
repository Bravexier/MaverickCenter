// Migration data/migrations/0115-mots-cles-synonymes.sql (décision R233, lot « mots-clés : ID entier, clé, catégories, synonymes ») : la table
// mot_cle_synonyme (écriture telle qu'enregistrée, écriture normalisée unique, ordre, cascade) ; les abréviations de mot_cle.abreviation, colonne
// retirée, deviennent le premier synonyme de leur mot-clé (R233 (7)) ; « Action bonus » et « Action rapide » sont fondus dans « Instant Cast », dont
// ils deviennent les synonymes, et leurs clés mènent à lui (R233 (5)) ; monnaie.abreviation ne change pas.
// Le site de dev est la source de ce qu'il modifie (synonymes d'un mot-clé non verrouillé, libellés) : le registre
// 0115-mots-cles-synonymes.json se compare à l'état d'import (lib/historique-site.mjs#lignesDImport) ; l'état courant ne porte que les invariants de
// R233 (4) que le SQL ne lit pas (normalize). Les contraintes se vérifient sur une base neuve en mémoire (data/schema.sql), jamais sur la base.
//   node --test test/db-0115-mots-cles-synonymes.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { TABLES_HORS_REGLES } from '../src/lib/tables-de-la-base.mjs';
import { poserUnMotCle } from './aide-mots-cles.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

const outils = fileURLToPath(new URL('../../tools/db/', import.meta.url));
const sansPython = spawnSync('python3', ['--version']).error ? 'python3 absent' : false;
const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
// Le registre sort avec les migrations mixtes, et les tests qui le comparent à l'import avec lui (RETIRES_AVEC_LES_MIXTES) ; les tests de l'état courant
// n'en lisent que les ids et clés des fusions, gardés dans test/fixtures/registres-sortis.json (aide-registres-sortis.mjs).
const REGISTRE = registreDeMigration('0115-mots-cles-synonymes');
const db = ouvrirBase({ sansExemples: false });

/** normalize() de tools/db/maverick.py (la référence de la base) sur une liste d'écritures. */
function normaliser(ecritures) {
  const p = spawnSync('python3', ['-X', 'utf8', '-I', '-c', `
import json, sys
sys.path.insert(0, ${JSON.stringify(outils)})
import maverick as T
print(json.dumps([T.normalize(e) for e in json.loads(sys.stdin.read())]))`], { encoding: 'utf8', input: JSON.stringify(ecritures) });
  assert.equal(p.status, 0, p.stderr);
  return JSON.parse(p.stdout);
}

const colonnes = (base, table) => base.prepare(`PRAGMA table_info("${table}")`).all();

test('structure : mot_cle sans abreviation, v_mot_cle non plus ; monnaie.abreviation inchangée (R233 (7))', () => {
  assert.ok(!colonnes(db, 'mot_cle').some((c) => c.name === 'abreviation'));
  assert.ok(!colonnes(db, 'v_mot_cle').some((c) => c.name === 'abreviation'));
  const monnaie = colonnes(db, 'monnaie').find((c) => c.name === 'abreviation');
  assert.deepEqual([monnaie?.type, monnaie?.notnull], ['TEXT', 1]);
});

// La table mot_cle_synonyme de la 0115 est devenue `synonyme` à la 0137 (tenue par l'élément du mot-clé : page, sort ou repère) ; ce qu'elle gardait de la 0115
// (id entier, écriture, écriture normalisée unique, ordre, cascade, index par propriétaire) se vérifie sur elle, le mot-clé se lisant par v_mot_cle_synonyme.
test('structure : synonyme (id entier, élément en cascade, écriture, écriture normalisée unique, ordre) et ses index ; mot_cle_synonyme retirée (0137)', () => {
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'mot_cle_synonyme'").get(), undefined);
  assert.deepEqual(colonnes(db, 'synonyme').map((c) => [c.name, c.type, c.notnull, c.pk]), [
    ['id', 'INTEGER', 1, 1], ['page_id', 'TEXT', 0, 0], ['sort_id', 'TEXT', 0, 0], ['repere_id', 'INTEGER', 0, 0],
    ['libelle', 'TEXT', 1, 0], ['libelle_cle', 'TEXT', 1, 0], ['ordre', 'INTEGER', 1, 0],
  ]);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_list(synonyme)').all().map((f) => [f.from, f.table, f.to, f.on_delete]).sort(),
    [['page_id', 'page', 'id', 'CASCADE'], ['repere_id', 'repere', 'mot_cle_id', 'CASCADE'], ['sort_id', 'sort', 'id', 'CASCADE']]);
  const uniques = db.prepare("SELECT name FROM pragma_index_list('synonyme') WHERE \"unique\" = 1").all()
    .map((i) => db.prepare('SELECT name FROM pragma_index_info(?)').all(i.name).map((x) => x.name).join(','));
  assert.deepEqual(uniques, ['libelle_cle']);
  for (const [index, colonne] of [['synonyme_page', 'page_id'], ['synonyme_sort', 'sort_id'], ['synonyme_repere', 'repere_id']]) {
    assert.deepEqual(db.prepare('SELECT name FROM pragma_index_info(?)').all(index).map((x) => x.name), [colonne, 'ordre']);
  }
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check(synonyme)').all(), []);
});

test('contraintes (base neuve) : écriture normalisée unique sur toute la table, écritures vides ou mal formées refusées, un seul élément, cascade du mot-clé', () => {
  const essai = new DatabaseSync(':memory:');
  essai.exec(SCHEMA);
  essai.exec('PRAGMA foreign_keys = ON');
  // depuis la migration 0136, le nom d'un mot-clé sans page ni sort est dans son repère
  poserUnMotCle(essai, { id: 1, libelle: 'Essai un', cle: 'essai-un' });
  poserUnMotCle(essai, { id: 2, libelle: 'Essai deux', cle: 'essai-deux' });
  // ici sur le repère du mot-clé (son id est celui du mot-clé) ; la page et le sort suivent les mêmes contraintes (test/db-0137-type-et-synonymes.test.mjs)
  const ajouter = essai.prepare('INSERT INTO synonyme (id, repere_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, ?)');
  ajouter.run(1, 1, 'ZQ', 'zq', 0);
  ajouter.run(2, 1, 'Zq bis', 'zq-bis', 0); // même ordre : admis (pas d'UNIQUE, l'id départage)
  assert.throws(() => ajouter.run(3, 2, 'zq', 'zq', 0), /UNIQUE/, 'la même écriture normalisée sur un autre mot-clé');
  assert.throws(() => ajouter.run(4, 1, 'Zq', 'zq', 1), /UNIQUE/, 'la même écriture normalisée sur le même mot-clé');
  assert.throws(() => ajouter.run(5, 2, '', 'vide', 0), /CHECK/, 'écriture vide');
  assert.throws(() => ajouter.run(6, 2, 'Zq ter', 'Zq ter', 0), /CHECK/, 'écriture normalisée mal formée');
  assert.throws(() => ajouter.run(7, 2, 'Zq', 'zq-quater', -1), /CHECK/, 'ordre négatif');
  assert.throws(() => ajouter.run(8, 9, 'Zq', 'zq-quinquies', 0), /FOREIGN KEY/, 'mot-clé absent');
  assert.throws(() => essai.prepare('INSERT INTO synonyme (id, libelle, libelle_cle, ordre) VALUES (9, ?, ?, 0)').run('Sans élément', 'sans-element'), /CHECK/, 'aucun élément');
  assert.equal(essai.prepare('SELECT mot_cle_id FROM v_mot_cle_synonyme WHERE id = 1').get().mot_cle_id, 1, 'la vue rend son mot-clé au synonyme');
  essai.exec('DELETE FROM mot_cle WHERE id = 1');
  assert.equal(essai.prepare('SELECT count(*) AS n FROM synonyme').get().n, 0, 'supprimer le mot-clé retire ses synonymes');
  essai.close();
});

test('état courant : la clé d’un mot-clé fondu mène à sa cible (mot_cle_ancienne_cle), sauf si elle est devenue la clé d’un mot-clé', () => {
  const courantes = new Set(db.prepare('SELECT cle FROM mot_cle').all().map((m) => m.cle));
  const presents = new Set(db.prepare('SELECT id FROM mot_cle').all().map((m) => m.id));
  const quittees = new Map(db.prepare('SELECT cle, mot_cle_id FROM mot_cle_ancienne_cle').all().map((a) => [a.cle, a.mot_cle_id]));
  for (const f of REGISTRE.fusions) {
    if (!presents.has(f.cible.id) || courantes.has(f.cle)) continue; // cible supprimée depuis (cascade), ou clé reprise : la clé courante d'abord
    assert.equal(quittees.get(f.cle), f.cible.id, f.cle);
  }
});

test('état courant (R233 (4)) : l’écriture normalisée est normalize(libelle), et n’égale ni le libellé ni la clé d’un autre mot-clé, ni son propre libellé', { skip: sansPython }, () => {
  const synonymes = db.prepare('SELECT id, mot_cle_id, libelle, libelle_cle FROM v_mot_cle_synonyme ORDER BY id').all();
  assert.deepEqual(synonymes.map((s) => s.libelle_cle), normaliser(synonymes.map((s) => s.libelle)));
  const motsCles = db.prepare('SELECT id, libelle, cle FROM v_mot_cle').all(); // le nom se lit sur l'élément (migration 0136)
  const libelles = normaliser(motsCles.map((m) => m.libelle));
  const fautes = [];
  for (const s of synonymes) {
    motsCles.forEach((m, i) => {
      if (m.id !== s.mot_cle_id && (m.cle === s.libelle_cle || libelles[i] === s.libelle_cle)) fautes.push(`${s.libelle} : mot-clé ${m.id}`);
      if (m.id === s.mot_cle_id && libelles[i] === s.libelle_cle) fautes.push(`${s.libelle} : son propre libellé`);
    });
  }
  assert.deepEqual(fautes, []);
});

test('traces et textes : aucune trace de mot_cle ne porte abreviation ; aucune balise des règles ne cite un mot-clé fondu, hors sections 13 à 15', () => {
  for (const t of db.prepare("SELECT avant, apres FROM historique_modification WHERE table_nom = 'mot_cle'").all()) {
    for (const o of [JSON.parse(t.avant ?? 'null'), JSON.parse(t.apres ?? 'null')].filter(Boolean)) assert.ok(!('abreviation' in o));
  }
  const courantes = new Set(db.prepare('SELECT cle FROM mot_cle').all().map((m) => m.cle));
  const fondues = new Set(REGISTRE.fusions.map((f) => f.cle).filter((c) => !courantes.has(c)));
  const balise = /\{\{([^{}|\n]+?)(?:\\?\|[^{}\n]*?)?\}\}/g;
  const hors = new Set(TABLES_HORS_REGLES);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND sql NOT LIKE 'CREATE VIRTUAL%'").all()
    .map((t) => t.name).filter((t) => !hors.has(t) && !/_fts(_|$)/.test(t));
  const fautes = [];
  for (const table of tables) {
    for (const { name } of colonnes(db, table).filter((c) => c.type === 'TEXT')) {
      for (const { v } of db.prepare(`SELECT "${name}" AS v FROM "${table}" WHERE instr("${name}", '{{') > 0`).all()) {
        for (const [, ref] of v.matchAll(balise)) if (fondues.has(ref.replace(/:$/, '').trim())) fautes.push(`${table}.${name} : ${ref}`);
      }
    }
  }
  assert.deepEqual(fautes, []);
});
