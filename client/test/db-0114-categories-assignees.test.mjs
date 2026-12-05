// Migration data/migrations/0114-mots-cles-categories-assignees.sql (décision R232 (7), lot « mots-clés : ID entier, clé, catégories, synonymes ») :
// les catégories des mots-clés existants, assignées par game-design et worldbuilding (registre 0114-mots-cles-categories-assignees.json, une ligne
// par mot-clé, avec l'équipe), puis les clés recalculées par la règle de R232 (2), (9), (10), sans écart admis : les 13 races homonymes d'une classe
// raciale ont la catégorie Race et la clé « x-race », leur ancienne clé mène encore à elles (mot_cle_ancienne_cle), et la balise qui la citait est
// réécrite.
// Le site de dev est la source de ce qu'il modifie (catégories posées ou retirées, libellés) : le registre se compare à l'état d'import
// (lib/historique-site.mjs#lignesDImport) ; l'état courant ne porte que les invariants de R232 (clé recalculée, homonymes distingués, balises).
//   node --test test/db-0114-categories-assignees.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { TABLES_HORS_REGLES } from '../src/lib/tables-de-la-base.mjs';
import { baseDImport } from './aide-base-d-import.mjs';

const outils = fileURLToPath(new URL('../../tools/db/', import.meta.url));
const sansPython = spawnSync('python3', ['--version']).error ? 'python3 absent' : false;
const db = ouvrirBase({ sansExemples: false });

/** Lance `script` (Python : `maverick as T`, `entree` = la valeur JSON donnée) et rend son JSON. */
function python(script, entree = null) {
  const p = spawnSync('python3', ['-X', 'utf8', '-I', '-c', `
import json, sys
sys.path.insert(0, ${JSON.stringify(outils)})
import maverick as T
entree = json.loads(sys.stdin.read())
${script}`], { encoding: 'utf8', input: JSON.stringify(entree) });
  assert.equal(p.status, 0, p.stderr);
  return JSON.parse(p.stdout);
}

/**
 * Les clés que la règle donne à des mots-clés et à leurs catégories (tools/db/maverick.py#cles_des_mots_cles, strict : un refus lève). `parents` :
 * { id du mot-clé → parent } (R309, la magie du sort qu'il ancre ; aucun à l'import, les ancres viennent par des lots du site).
 */
function clesDeLaRegle(motsCles, liaisons, categories, parents = {}) {
  const entree = {
    mots: motsCles.map((m) => [m.id, m.libelle, liaisons.filter((c) => c.mot_cle_id === m.id).map((c) => c.categorie_id)]),
    categories: categories.map((c) => [c.id, c.libelle]),
    parents,
  };
  return python(`
try:
    print(json.dumps({'cles': T.cles_des_mots_cles(entree['mots'], dict(entree['categories']), strict=True, parents={int(k): v for k, v in entree['parents'].items()})}))
except T.HomonymesRefuses as e:
    print(json.dumps({'refus': [[f[0], f[1], f[2]] for f in e.fautes]}))`, entree);
}

test('import : la règle de la clé, stricte, donne exactement les clés de l’état d’import (R232 : plus d’écart admis)', { skip: sansPython }, () => {
  // le nom se lit sur l'élément du mot-clé (migration 0136) : la vue v_mot_cle de la base d'import
  const imp = baseDImport();
  const motsCles = imp.prepare('SELECT id, libelle, cle FROM v_mot_cle').all();
  const r = clesDeLaRegle(motsCles, imp.prepare('SELECT id AS mot_cle_id, categorie_id FROM mot_cle').all(), imp.prepare('SELECT id, libelle FROM categorie_mot_cle').all());
  assert.deepEqual(r.refus, undefined, 'aucun homonyme sans catégorie propre, aucune clé prise');
  for (const m of motsCles) assert.equal(m.cle, r.cles[String(m.id)], `mot-clé ${m.id}`);
});

test('état courant (R232 (2), (9), (10)) : chaque clé est celle de la règle stricte ; aucun homonyme sans catégorie propre', { skip: sansPython }, () => {
  const motsCles = db.prepare('SELECT id, libelle, cle FROM v_mot_cle').all(); // le nom se lit sur l'élément (migration 0136)
  const r = clesDeLaRegle(motsCles, db.prepare('SELECT id AS mot_cle_id, categorie_id FROM mot_cle').all(),
    db.prepare('SELECT id, libelle FROM categorie_mot_cle').all(), Object.fromEntries(motsClesDeLaBase(db).filter((m) => m.parent).map((m) => [m.id, m.parent])));
  assert.deepEqual(r.refus, undefined);
  for (const m of motsCles) assert.equal(m.cle, r.cles[String(m.id)], `mot-clé ${m.id}`);
});

test('textes : aucune balise des règles ne cite une clé quittée à l’import (mot_cle_ancienne_cle, dont celles de la 0114), hors sections 13 à 15', () => {
  // les clés quittées se lisent dans la base (mot_cle_ancienne_cle, telle que les migrations l'ont laissée), sans le registre de la 0114
  const courantes = new Set(db.prepare('SELECT cle FROM mot_cle').all().map((m) => m.cle));
  const quittees = new Set(historiqueSite(db).lignesDImport('mot_cle_ancienne_cle').map((a) => a.cle).filter((c) => !courantes.has(c)));
  assert.ok(quittees.size > 0, 'des clés quittées à l’import');
  const balise = /\{\{([^{}|\n]+?)(?:\\?\|[^{}\n]*?)?\}\}/g;
  const hors = new Set(TABLES_HORS_REGLES);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND sql NOT LIKE 'CREATE VIRTUAL%'").all()
    .map((t) => t.name).filter((t) => !hors.has(t) && !/_fts(_|$)/.test(t));
  const fautes = [];
  for (const table of tables) {
    for (const { name } of db.prepare(`PRAGMA table_info("${table}")`).all().filter((c) => c.type === 'TEXT')) {
      for (const { v } of db.prepare(`SELECT "${name}" AS v FROM "${table}" WHERE instr("${name}", '{{') > 0`).all()) {
        for (const [, ref] of v.matchAll(balise)) if (quittees.has(ref.replace(/:$/, '').trim())) fautes.push(`${table}.${name} : ${ref}`);
      }
    }
  }
  assert.deepEqual(fautes, []);
});
