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
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { TABLES_HORS_REGLES } from '../src/lib/tables-de-la-base.mjs';
import { baseDImport } from './aide-base-d-import.mjs';
import { ecrituresReecrites } from './aide-textes-reecrits.mjs';
import { fonduParLa0122 } from './aide-migration-0122.mjs';
import { fonduParLa0124 } from './aide-migration-0124.mjs';
import { REGISTRES_GARDES } from './aide-registres-sortis.mjs';
import { testRetireAvecLeContenu } from './aide-sortie-du-contenu.mjs';

const outils = fileURLToPath(new URL('../../tools/db/', import.meta.url));
const sansPython = spawnSync('python3', ['--version']).error ? 'python3 absent' : false;
const lireRegistre = (nom) => JSON.parse(readFileSync(new URL(`../../data/migrations/${nom}.json`, import.meta.url), 'utf8'));
// Le registre de la 0114 sort du dépôt avec elle le jour J du lot 12 (R296), et les tests qui le comparent à l'import avec lui
// (src/lib/sortie-du-contenu.mjs#RETIRES_AVEC_LE_CONTENU) : lu à la demande ; les tests de la règle de la clé (R232) restent.
const testDuRegistre = testRetireAvecLeContenu(import.meta.url);
let registre0114;
const registre = () => (registre0114 ??= lireRegistre('0114-mots-cles-categories-assignees'));
// lu à la demande par les seuls tests du registre de la 0114 (retirés avec le contenu) : le registre de la 0113 sort avec les migrations mixtes
let lu0113;
const registre0113 = () => (lu0113 ??= lireRegistre('0113-mots-cles-id-entier'));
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

testDuRegistre('registre : une ligne par mot-clé, son id et son ancien id du registre 0113, ses catégories par id croissant, l’équipe qui les a proposées', () => {
  const ancien = new Map(registre0113().motsCles.map((e) => [e.id, e.ancienId]));
  const a = registre().assignations;
  assert.ok(a.length > 0);
  assert.equal(new Set(a.map((e) => e.id)).size, a.length, 'un mot-clé une seule fois');
  for (const e of a) {
    assert.equal(ancien.get(e.id), e.ancienId, `${e.id} : ancien id du registre 0113`);
    assert.ok(['game-design', 'worldbuilding'].includes(e.auteur), `${e.ancienId} : équipe`);
    assert.ok(e.categories.length > 0, `${e.ancienId} : au moins une catégorie`);
    const ids = e.categories.map((c) => c.id);
    assert.deepEqual(ids, [...new Set(ids)].sort((x, y) => x - y), `${e.ancienId} : catégories par id croissant, sans doublon`);
  }
  // R233 (5) : les deux mots-clés fondus dans Instant Cast par la migration 0115 ne reçoivent rien ; les classes raciales gardent la seule catégorie de la 0113
  const fondus = new Set(lireRegistre('0115-mots-cles-synonymes').fusions.map((f) => f.id));
  const raciales = new Set(registre0113().motsCles.filter((e) => e.libelleAvant).map((e) => e.id));
  assert.deepEqual(a.filter((e) => fondus.has(e.id) || raciales.has(e.id)), []);
});

testDuRegistre('import : les catégories des mots-clés sont celles du registre, plus Classe sur les 13 classes raciales (0113) ; libellés des catégories du registre', () => {
  const h = historiqueSite(db);
  const categories = new Map(h.lignesDImport('categorie_mot_cle').map((c) => [c.id, c.libelle]));
  for (const e of registre().assignations) {
    for (const c of e.categories) assert.equal(categories.get(c.id), c.libelle, `${e.ancienId} : catégorie ${c.id}`);
  }
  const classe = h.lignesDImport('categorie_mot_cle').find((c) => c.libelle_cle === 'classe').id;
  // Depuis la 0137 un mot-clé n'a qu'un type (mot_cle.categorie_id), celui de l'import (baseDImport) : les catégories que le registre assigne ne sont plus des lignes, elles se
  // lisent par ce type. Un mot-clé à une seule catégorie assignée a exactement celle-là. À plusieurs, le site en a retiré par des lignes de mot_cle_categorie de son
  // historique (celles que la 0137 ne gardait pas) : le type d'import est ce qui reste des assignées une fois ces retraits (et les ajouts) appliqués dans l'ordre quand il n'en
  // reste qu'une ; sans retrait lisible, ou quand le site les a toutes retirées, l'une d'elles.
  const attendu = [
    // les mots-clés que la 0122 et la 0124 fondent dans un autre (« La montée de niveau », « Fiche de personnage : Accessoires et Ceinture » ; leurs
    // registres) ont perdu leurs catégories avec eux
    ...registre().assignations.filter((e) => !fonduParLa0122(e.id) && !fonduParLa0124(e.id)).flatMap((e) => e.categories.map((c) => `${e.id}:${c.id}`)),
    ...registre0113().motsCles.filter((e) => e.libelleAvant).map((e) => `${e.id}:${classe}`),
  ].sort();
  const typesDImport = new Map(baseDImport().prepare('SELECT id, categorie_id FROM mot_cle').all().map((m) => [m.id, m.categorie_id]));
  const assignees = new Map();
  for (const l of attendu) {
    const [id, categorie] = l.split(':').map(Number);
    assignees.set(id, [...(assignees.get(id) ?? []), categorie]);
  }
  assert.ok(assignees.size > 0);
  const lignesDuSite = h.entrees.filter((e) => e.table === 'mot_cle_categorie');
  let sansTypeDImport = 0;
  for (const [id, categories] of assignees) {
    if (!typesDImport.has(id)) {
      // absent de l'import : le site l'a créé (l'historique le dit), l'import n'en a pas de type à comparer
      assert.ok(h.creee('mot_cle', { id }), `mot-clé ${id} : absent de l'import, il est créé par le site`);
      sansTypeDImport += 1;
      continue;
    }
    const type = typesDImport.get(id);
    if (categories.length === 1) {
      assert.equal(type, categories[0], `mot-clé ${id} : son type d'import est sa catégorie assignée`);
      continue;
    }
    const restantes = new Set(categories);
    for (const l of lignesDuSite.filter((x) => x.cle.mot_cle_id === id)) {
      if (l.operation === 'supprimer') restantes.delete(l.cle.categorie_id);
      else if (l.operation === 'inserer') restantes.add(l.cle.categorie_id);
    }
    const gardees = categories.filter((c) => restantes.has(c));
    if (gardees.length === 1) assert.equal(type, gardees[0], `mot-clé ${id} : le site n'a gardé que la catégorie ${gardees[0]} des assignées (${categories}), c'est son type d'import`);
    else assert.ok(categories.includes(type), `mot-clé ${id} : son type d'import (${type}) est l'une des catégories assignées (${categories})`);
  }
  assert.ok(sansTypeDImport < assignees.size, 'la plupart des mots-clés ont un type d’import à comparer');
});

testDuRegistre('import : les clés que la migration a changées sont celles de la règle, l’ancienne mène au mot-clé (mot_cle_ancienne_cle)', () => {
  const h = historiqueSite(db);
  const cles = new Map(h.lignesDImport('mot_cle').map((m) => [m.id, m.cle]));
  const quittees = new Map(h.lignesDImport('mot_cle_ancienne_cle').map((a) => [a.cle, a.mot_cle_id]));
  assert.ok(registre().cles.length > 0);
  for (const { id, avant, apres } of registre().cles) {
    assert.notEqual(avant, apres);
    assert.equal(cles.get(id), apres, `${id} : clé après la migration`);
    assert.equal(quittees.get(avant), id, `${avant} : clé quittée`);
  }
  // les 13 races homonymes d'une classe raciale (registre 0113) sont celles dont la clé change, et seulement elles
  const libelles = new Map(registre0113().motsCles.map((e) => [e.id, e.libelle]));
  const homonymesDeClasse = registre0113().motsCles.filter((e) => e.libelleAvant).map((e) => e.libelle);
  const races = registre0113().motsCles.filter((e) => !e.libelleAvant && homonymesDeClasse.includes(e.libelle)).map((e) => e.id).sort((a, b) => a - b);
  assert.equal(races.length, 13);
  assert.deepEqual(registre().cles.map((c) => c.id).sort((a, b) => a - b), races);
  for (const { id } of registre().cles) assert.ok(registre().assignations.some((e) => e.id === id), `${libelles.get(id)} : catégories assignées`);
});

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

testDuRegistre('textes : la balise réécrite l’est à l’import (registre de la 0114)', () => {
  const h = historiqueSite(db);
  const ecritures = ecrituresReecrites('0114-mots-cles-categories-assignees');
  assert.ok(registre().textes.length > 0);
  for (const t of registre().textes) {
    const valeur = h.valeurDImport(t.table, t.cle, t.col);
    if (valeur === undefined) continue; // ligne créée par le site : rien d'importé
    assert.ok(ecritures(t.table, t.cle, t.col, valeur)[1].includes(t.apres), `${t.table} ${JSON.stringify(t.cle)} ${t.col}`);
  }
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

testDuRegistre('registre gardé : test/fixtures/registres-sortis.json recopie tel quel ce que les tests lisent encore du registre de la 0114', () => {
  // la réécriture de {{orios}} dans guide/bienvenue (R232 (7)) : test/db-liens-en-mots-cles.test.mjs et test/aide-base-d-import.mjs la lisent encore
  assert.deepEqual(REGISTRES_GARDES['0114-mots-cles-categories-assignees'], { textes: registre().textes });
});
