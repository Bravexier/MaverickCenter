// Décision R172 du propriétaire, lot F : « un sort préparé pendant le Mode Hyper 100 % reste "préparé au 100 %", même après la sortie du 100 % »
// (« Aussi le +15/+7 ») ; réponse à Q82 (docs/sql/a-valider.md) : préparé pendant le Mode Hyper normal, il garde aussi son +15 (ou +7), « Oui : 2d6+20 ».
// Migration data/migrations/0086-r172-sort-prepare-en-mode-hyper.sql : personnage_sort.prepare_hyper et prepare_cent (0/1, 0 par défaut), calquées
// sur personnage.mode_hyper et mode_hyper_100 (0084). Depuis la migration 0183, le sort préparé est la table personnage_sort_prepare (colonnes hyper, cent) : sa
// ligne n'existe que pour le sort préparé (la contrainte « hyper seulement sur le sort préparé » est la table elle-même), et « au 100 % seulement en Mode
// Hyper » est la contrainte personnage_sort_prepare_cent_avec_hyper (R115, migration 0067, pour le reste). Les écritures se font dans une COPIE de la base construite, jamais dans var/maverick.db ni dans data/rows.
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { cheminBase, ouvrirBase } from '../src/lib/donnees.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const CENT = 'personnage_sort_prepare_cent_avec_hyper';
const CLAUSES = ['CHECK (hyper IN (0, 1))', 'CHECK (cent IN (0, 1))', `CONSTRAINT ${CENT} CHECK (cent = 0 OR hyper = 1)`];
const INSTANT = '2026-10-30T12:00:00Z';
const lire = (chemin) => readFileSync(new URL(`../../${chemin}`, import.meta.url), 'utf8');
const sqlDeLaTable = (db) => db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'personnage_sort_prepare'").get().sql;

/** Une copie de la base construite, ouverte en écriture, fermée à la fin du test `t`, avec un prétiré minimal `p`. */
function copie(t) {
  const chemin = fichierTemporaire('maverick.db', 'r172-prepare', { t });
  copyFileSync(cheminBase({ sansExemples: false }), chemin);
  const db = new DatabaseSync(chemin);
  db.exec('PRAGMA foreign_keys = ON');
  t.after(() => db.close());
  db.prepare(`INSERT INTO personnage (id, nature, proprietaire_id, visibilite, nom, mode_classe, xp, alignement_loyal, alignement_chaotique,
    alignement_bon, alignement_mauvais, bourse_pp, bourse_ro, bourse_rf, ambidextrie, cree_le, modifie_le)
    VALUES ('p', 'pretire', NULL, 'tous', 'Essai R172 sort préparé', 'mono', 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)`).run(INSTANT, INSTANT);
  return db;
}

/** Deux sorts quelconques de la base (les colonnes ne dépendent pas du sort). */
const deuxSorts = (db) => db.prepare('SELECT id FROM sort ORDER BY id LIMIT 2').all().map((s) => s.id);

/** Insère le sort `sortId` au rang `rang` de la fiche `p` ; avec `plus` (les colonnes de personnage_sort_prepare), c'est le sort préparé. */
function inserer(db, sortId, rang, plus = null) {
  db.prepare('INSERT INTO personnage_sort (personnage_id, sort_id, rang, niveau_maitrise) VALUES (?, ?, ?, 0)').run('p', sortId, rang);
  if (!plus) return;
  const ligne = { personnage_id: 'p', sort_id: sortId, ...plus };
  const cols = Object.keys(ligne);
  db.prepare(`INSERT INTO personnage_sort_prepare (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...Object.values(ligne));
}
/** L'état d'un sort : `prepare` (une ligne de préparation), `prepare_hyper`, `prepare_cent` (0 sans ligne, comme les valeurs de départ du JSON). */
const etat = (db, sortId) => {
  const p = db.prepare('SELECT hyper, cent FROM personnage_sort_prepare WHERE personnage_id = ? AND sort_id = ?').get('p', sortId);
  return { prepare: p ? 1 : 0, prepare_hyper: p?.hyper ?? 0, prepare_cent: p?.cent ?? 0 };
};
const REPOS = { prepare: 0, prepare_hyper: 0, prepare_cent: 0 };

test('R172 : personnage_sort_prepare a hyper et cent (0/1, 0 par défaut, NOT NULL) après le jet et la posture de 0067, sans ligne dans data/rows', () => {
  const db = ouvrirBase({ sansExemples: false });
  const colonnes = db.prepare('PRAGMA table_xinfo(personnage_sort_prepare)').all();
  // suivies de critique (migration 0089, R182 : test/db-r182-critique-du-sort-prepare.test.mjs)
  const fin = colonnes.findIndex((c) => c.name === 'cent') + 1;
  assert.equal(colonnes[fin - 3].name, 'posture_id');
  assert.deepEqual(colonnes.slice(fin - 2, fin).map(({ name, type, notnull, dflt_value: defaut }) => ({ name, type, notnull, defaut })), [
    { name: 'hyper', type: 'INTEGER', notnull: 1, defaut: '0' },
    { name: 'cent', type: 'INTEGER', notnull: 1, defaut: '0' },
  ]);
  assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 86, 'schéma d’au moins la version de la migration 0086');
  // section 13 : data/rows garde la table des fiches vide
  assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_sort_prepare').get().n, 0);
  for (const [nom, sql] of [['data/schema.sql', lire('data/schema.sql')], ['base construite', sqlDeLaTable(db)]]) {
    for (const clause of CLAUSES) assert.ok(sql.includes(clause), `${nom} : ${clause}`);
  }
});

test('R172 (Q82) : « au 100 % » seulement sur un sort préparé en Mode Hyper ; « préparé en Mode Hyper » est la ligne du sort préparé, qui part quand on lâche le sort', (t) => {
  const db = copie(t);
  const [a, b] = deuxSorts(db);
  inserer(db, a, 1);
  assert.deepEqual(etat(db, a), REPOS, 'défauts : ni préparé, ni en Mode Hyper, ni au 100 %');

  // le sort et sa préparation s'insèrent en deux ordres : un refus de la préparation laisse le sort, retiré ici
  const refusee = (plus, message, quoi) => {
    assert.throws(() => inserer(db, b, 2, plus), { message }, quoi);
    db.prepare('DELETE FROM personnage_sort WHERE sort_id = ?').run(b);
  };
  refusee({ cent: 1 }, `CHECK constraint failed: ${CENT}`, 'au 100 % sans Mode Hyper');
  refusee({ hyper: 2 }, /CHECK constraint failed: hyper IN/, 'case Mode Hyper à 2');
  refusee({ hyper: 1, cent: 2 }, /CHECK constraint failed: cent IN/, 'case 100 % à 2');
  refusee({ hyper: null }, /NOT NULL constraint failed: personnage_sort_prepare\.hyper/, 'case Mode Hyper nulle');
  refusee({ cent: null }, /NOT NULL constraint failed: personnage_sort_prepare\.cent/, 'case 100 % nulle');

  // témoins : préparé au 100 % ; « Lâcher le sort » retire la ligne, et les cases avec elle
  inserer(db, b, 2, { hyper: 1, cent: 1, jet: 42 });
  assert.deepEqual(etat(db, b), { prepare: 1, prepare_hyper: 1, prepare_cent: 1 });
  assert.throws(() => db.prepare('UPDATE personnage_sort_prepare SET hyper = 0 WHERE sort_id = ?').run(b), { message: `CHECK constraint failed: ${CENT}` });
  db.prepare('DELETE FROM personnage_sort_prepare WHERE sort_id = ?').run(b);
  assert.deepEqual(etat(db, b), REPOS);
  // préparé en Mode Hyper normal (2d6+20 : Q82), puis hors du Mode Hyper : les deux sont permis
  db.prepare('INSERT INTO personnage_sort_prepare (personnage_id, sort_id, hyper) VALUES (?, ?, 1)').run('p', a);
  assert.deepEqual(etat(db, a), { prepare: 1, prepare_hyper: 1, prepare_cent: 0 });
  db.prepare('UPDATE personnage_sort_prepare SET hyper = 0 WHERE sort_id = ?').run(a);
  assert.deepEqual(etat(db, a), { prepare: 1, prepare_hyper: 0, prepare_cent: 0 });
});
