// Migration data/migrations/0142-mots-cles-caracs-competences.sql (lot « fiche-caracs-competences ») : la colonne `mot_cle_id` de `caracteristique` et de
// `competence` (nullable, ajoutée en dernier, index unique partiel comme magie_mot_cle) et ses liens posés d'après les identifiants figés par la 0113
// (data/references/ids-des-mots-cles-0113.json). Le glossaire est modifiable sur le site de dev : l'état courant ne garde que des invariants ; les liens que
// la migration pose s'éprouvent sur une base neuve où les mots-clés sont posés par leur id entier figé. Calme est l'ancien « Prouesse » (R204).
//   node --test test/db-0142-mots-cles-caracs-competences.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0142-mots-cles-caracs-competences.sql', import.meta.url), 'utf8');
const REFERENCE = JSON.parse(readFileSync(new URL('../../data/references/ids-des-mots-cles-0113.json', import.meta.url), 'utf8')).ids;
const idFige = new Map(REFERENCE);
const UPDATES = MIGRATION.split('\n').filter((l) => l.startsWith('UPDATE '));

const CARACS = { force: 'force', volonte: 'volonte', intelligence: 'intelligence', perception: 'perception', social: 'social', agilite: 'agilite' };
// compétence -> ancien id texte du mot-clé (le même, sauf `magie`, dont le mot-clé du glossaire est « magie-competence »)
const COMPETENCES = ['arc', 'arme-lourde', 'athletisme', 'parade', 'stabilite', 'calme', 'concentration', 'fermete', 'survie', 'vigueur', 'connaissance',
  'magie', 'medecine', 'psychologie', 'vie-en-nature', 'arbalete', 'distinction', 'observation', 'orientation', 'sabotage', 'diplomatie', 'dressage',
  'intimidation', 'manipulation', 'negociation', 'arme-legere', 'equilibre', 'esquive', 'reflexe', 'ruse'];
const ancienId = (competence) => (competence === 'magie' ? 'magie-competence' : competence);

/** Une base neuve (clés étrangères coupées) : les caractéristiques et compétences du test, et les mots-clés de `ids` seulement. */
function baseNeuve(ids) {
  const essai = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  essai.exec(SCHEMA);
  const carac = essai.prepare("INSERT INTO caracteristique (id, nom, lettre, ordre, origine, source_ref) VALUES (?, ?, ?, ?, 'fiche', 'essai')");
  Object.keys(CARACS).forEach((id, i) => carac.run(id, id, 'FVIPSA'[i], i + 1));
  const comp = essai.prepare("INSERT INTO competence (id, nom, caracteristique_id, ordre, origine, source_ref) VALUES (?, ?, 'force', ?, 'fiche', 'essai')");
  COMPETENCES.forEach((id, i) => comp.run(id, id, i + 1));
  for (const id of ids) essai.prepare("INSERT INTO mot_cle (id, cle, categorie_id) VALUES (?, ?, 1)").run(id, `essai-${id}`);
  return essai;
}

test('structure : mot_cle_id nullable, dernière colonne, clé étrangère sans cascade, index unique partiel', () => {
  const essai = baseNeuve([]);
  for (const table of ['caracteristique', 'competence']) {
    // la 0150 ajoute caracteristique.ordre_carte après lui
    assert.equal(essai.prepare(`PRAGMA table_info(${table})`).all().at(table === 'caracteristique' ? -2 : -1).name, 'mot_cle_id', `${table}.mot_cle_id en dernier`);
    assert.equal(essai.prepare(`SELECT "notnull" AS n FROM pragma_table_info('${table}') WHERE name = 'mot_cle_id'`).get().n, 0);
    const cle = essai.prepare(`SELECT * FROM pragma_foreign_key_list('${table}') WHERE "from" = 'mot_cle_id'`).get();
    assert.deepEqual([cle.table, cle.to, cle.on_delete], ['mot_cle', 'id', 'NO ACTION']);
    const index = essai.prepare(`SELECT name, "unique" AS u, partial FROM pragma_index_list('${table}') WHERE name = ?`).get(`${table}_mot_cle`);
    assert.deepEqual([index.u, index.partial], [1, 1], `${table}_mot_cle : unique et partiel`);
  }
  essai.close();
});

test('unicité : deux lignes n\'ont jamais le même mot-clé, NULL autant qu\'il faut', () => {
  const essai = baseNeuve([9001]);
  essai.exec("UPDATE caracteristique SET mot_cle_id = 9001 WHERE id = 'force'");
  assert.throws(() => essai.exec("UPDATE caracteristique SET mot_cle_id = 9001 WHERE id = 'volonte'"), /UNIQUE/);
  assert.doesNotThrow(() => essai.exec('UPDATE caracteristique SET mot_cle_id = NULL'));
  essai.exec("UPDATE competence SET mot_cle_id = 9001 WHERE id = 'arc'");
  assert.throws(() => essai.exec("UPDATE competence SET mot_cle_id = 9001 WHERE id = 'ruse'"), /UNIQUE/);
  essai.close();
});

test('la migration : une ligne par caractéristique et par compétence, aucun texte, chaque lien suit l\'id figé par la 0113', () => {
  assert.equal(UPDATES.length, Object.keys(CARACS).length + COMPETENCES.length);
  const tout = new Set([...Object.keys(CARACS), ...COMPETENCES.map(ancienId)]);
  for (const id of tout) assert.ok(idFige.has(id), `${id} : un mot-clé figé par la 0113`);
  const essai = baseNeuve([...tout].map((id) => idFige.get(id)));
  for (const u of UPDATES) essai.exec(u);
  for (const [id, ancien] of Object.entries(CARACS)) {
    assert.equal(essai.prepare('SELECT mot_cle_id AS m FROM caracteristique WHERE id = ?').get(id).m, idFige.get(ancien), id);
  }
  for (const id of COMPETENCES) {
    assert.equal(essai.prepare('SELECT mot_cle_id AS m FROM competence WHERE id = ?').get(id).m, idFige.get(ancienId(id)), id);
  }
  assert.equal(essai.prepare('SELECT count(*) AS n FROM competence WHERE mot_cle_id IS NULL').get().n, 0);
  assert.deepEqual(essai.prepare("SELECT * FROM pragma_foreign_key_check WHERE parent = 'mot_cle'").all(), []);
  essai.close();
});

test('la migration est gardée : sans le mot-clé dans la base, la ligne reste à NULL', () => {
  const essai = baseNeuve([idFige.get('calme')]);
  for (const u of UPDATES) essai.exec(u);
  assert.equal(essai.prepare("SELECT mot_cle_id AS m FROM competence WHERE id = 'calme'").get().m, idFige.get('calme'));
  assert.equal(essai.prepare('SELECT count(*) AS n FROM competence WHERE mot_cle_id IS NOT NULL').get().n, 1);
  assert.equal(essai.prepare('SELECT count(*) AS n FROM caracteristique WHERE mot_cle_id IS NOT NULL').get().n, 0);
  essai.close();
});

test('état courant : chaque lien existe et un mot-clé n\'a qu\'une caractéristique ou compétence', () => {
  const db = ouvrirBase({ sansExemples: false });
  for (const table of ['caracteristique', 'competence']) {
    const liens = db.prepare(`SELECT id, mot_cle_id FROM ${table} WHERE mot_cle_id IS NOT NULL`).all();
    assert.equal(new Set(liens.map((l) => l.mot_cle_id)).size, liens.length, `${table} : mots-clés distincts`);
    for (const l of liens) assert.ok(db.prepare('SELECT 1 FROM mot_cle WHERE id = ?').get(l.mot_cle_id), `${table} ${l.id} : mot-clé ${l.mot_cle_id}`);
    assert.deepEqual(db.prepare(`SELECT * FROM pragma_foreign_key_check('${table}')`).all(), []);
  }
});
