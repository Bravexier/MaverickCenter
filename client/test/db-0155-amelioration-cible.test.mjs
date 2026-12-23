// Migrations 0155 et 0156 (chantier 5 de la correction de la base, tranche 2, 2026-12-15 : relecture du 2026-12-14, constats E1 et F7 ; décision R380).
//   - 0155 : amelioration_cible(id, page_id, ordre) porte la page de chaque tableau d'améliorations ; amelioration_equipement.cible la vise et perd page_id ;
//     amelioration_total est supprimée, la vue v_amelioration_total calcule la somme de chaque cible (R380 : « Ils se calculent ») ;
//   - 0156 : le détail JSON `note_version_ligne.parties` passe dans note_version_ligne_partie(version, rang, n, …), dans l'ordre, sans toucher au `sens` de la ligne.
// Le test ne lit aucun contenu : il pose une petite base DANS LA STRUCTURE D'AVANT (le DDL d'avant est écrit ici), y rejoue les migrations publiées, vérifie les
// valeurs, les gardes (une copie qui s'écarte arrête la migration sans rien écrire) et que les tables obtenues sont celles de data/schema.sql.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';

const racine = trouverRacine();
const lire = (chemin) => readFileSync(join(racine, ...chemin), 'utf8');
const M0155 = lire(['data', 'migrations', '0155-amelioration-cible-et-totaux-calcules.sql']);
const M0156 = lire(['data', 'migrations', '0156-note-version-ligne-partie.sql']);

const AVANT_0155 = `
  CREATE TABLE famille (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE page (id TEXT PRIMARY KEY) STRICT;
  CREATE VIEW v_personnage_controle AS SELECT 1 AS x;
  CREATE TABLE amelioration_equipement (id TEXT NOT NULL PRIMARY KEY,
    cible TEXT NOT NULL CHECK (cible IN ('arme', 'armure', 'bouclier', 'armure_elementaire')), niveau INTEGER NOT NULL, cout_brut TEXT NOT NULL, cout_ro INTEGER,
    cout_materiaux INTEGER, cout_gemmes INTEGER, cout_gemmes_qualite TEXT, cout_pieces_elementaires INTEGER, effet_brut TEXT NOT NULL, bonus_degats INTEGER,
    bonus_ap INTEGER, bonus_am INTEGER, bonus_cran INTEGER, page_id TEXT NOT NULL REFERENCES page(id), origine TEXT NOT NULL REFERENCES famille(id),
    source_ref TEXT NOT NULL, remarque TEXT, cout_elementaire_brut TEXT, UNIQUE (cible, niveau)) STRICT;
  CREATE INDEX amelioration_equipement_page_fk ON amelioration_equipement (page_id);
  CREATE TABLE amelioration_total (cible TEXT NOT NULL PRIMARY KEY, total_brut TEXT, origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL) STRICT;
`;

const niveau = (db, id, cible, n, page, v = {}) => db.prepare(`INSERT INTO amelioration_equipement (id, cible, niveau, cout_brut, cout_ro, cout_materiaux, cout_gemmes,
  cout_gemmes_qualite, cout_pieces_elementaires, effet_brut, page_id, origine, source_ref, cout_elementaire_brut) VALUES (?, ?, ?, 'x', ?, ?, ?, ?, ?, 'e', ?, 'equipement', 's', ?)`)
  .run(id, cible, n, v.ro ?? null, v.mat ?? null, v.gemmes ?? null, v.qualite ?? null, v.piece ?? null, page, cible === 'arme' ? 'x' : null); // le CHECK de la table d'après : coût élémentaire écrit pour l'arme seule

/** Une base d'avant 0155 : une cible par tableau, des coûts de chaque sorte, les totaux écrits. Les clés étrangères sont suspendues, comme pour le service. */
function baseDAvant0155() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(AVANT_0155);
  db.exec(`INSERT INTO famille VALUES ('equipement'); INSERT INTO page VALUES ('p/armes'), ('p/armures'), ('p/bouclier'), ('p/pieces');`);
  niveau(db, 'a1', 'arme', 1, 'p/armes', { ro: 20, mat: 1, gemmes: 2, qualite: 'commune' });
  niveau(db, 'a2', 'arme', 2, 'p/armes', { ro: 30, gemmes: 3, qualite: 'commune' });
  niveau(db, 'a3', 'arme', 3, 'p/armes', { ro: 50, mat: 2, gemmes: 4, qualite: 'parfaite', piece: 1 });
  niveau(db, 'r1', 'armure', 1, 'p/armures', { ro: 100, mat: 1 });
  niveau(db, 'b1', 'bouclier', 1, 'p/bouclier', { ro: 500, mat: 2 });
  niveau(db, 'e1', 'armure_elementaire', 1, 'p/pieces', { gemmes: 2, qualite: 'raffinee' });
  db.exec(`INSERT INTO amelioration_total VALUES ('arme', 't', 'equipement', 's'), ('arme_elementaire', 't', 'equipement', 's'), ('bouclier', 't', 'equipement', 's')`);
  return db;
}

/** Les colonnes et les clés étrangères d'une table, telles que data/schema.sql la crée. */
function structureDuSchema(table) {
  const ref = new DatabaseSync(':memory:');
  ref.exec(lire(['data', 'schema.sql']));
  return structure(ref, table);
}
const structure = (db, table) => ({
  colonnes: db.prepare(`SELECT name, type, "notnull", pk FROM pragma_table_info('${table}')`).all().map((c) => `${c.name} ${c.type} ${c.notnull} ${c.pk}`),
  cles: db.prepare(`SELECT "from", "table", "to", on_delete FROM pragma_foreign_key_list('${table}')`).all().map((f) => `${f.from}>${f.table}.${f.to} ${f.on_delete}`).sort(),
});

test('0155 : les niveaux sont gardés, la page se lit de la cible, la clé étrangère remplace le CHECK, les totaux sont retirés', () => {
  const db = baseDAvant0155();
  const avant = db.prepare('SELECT id, cible, niveau, cout_ro, cout_gemmes_qualite FROM amelioration_equipement ORDER BY rowid').all();
  db.exec(M0155);
  assert.deepEqual(db.prepare('SELECT id, cible, niveau, cout_ro, cout_gemmes_qualite FROM amelioration_equipement ORDER BY rowid').all(), avant, 'mêmes niveaux, même ordre');
  const cibles = db.prepare('SELECT id, page_id, ordre FROM amelioration_cible ORDER BY ordre').all();
  assert.deepEqual(cibles.map((c) => c.id), ['arme', 'armure', 'bouclier', 'armure_elementaire']);
  assert.deepEqual(cibles.map((c) => c.page_id), ['p/armes', 'p/armures', 'p/bouclier', 'p/pieces']);
  assert.ok(!db.prepare(`SELECT name FROM pragma_table_info('amelioration_equipement')`).all().some((c) => c.name === 'page_id'), 'plus de page_id sur les niveaux');
  assert.equal(db.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE name = 'amelioration_total'`).get().n, 0, 'amelioration_total supprimée');
  for (const t of ['amelioration_cible', 'amelioration_equipement']) assert.deepEqual(structure(db, t), structureDuSchema(t), `${t} : structure de data/schema.sql`);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('R380 : v_amelioration_total est la somme des niveaux de chaque cible (une somme sans valeur est NULL, les gemmes se comptent par qualité)', () => {
  const db = baseDAvant0155();
  db.exec(M0155);
  const t = (cible) => db.prepare('SELECT * FROM v_amelioration_total WHERE cible = ?').get(cible);
  const somme = (cible, colonne) => db.prepare(`SELECT sum(${colonne}) AS s FROM amelioration_equipement WHERE cible = ?`).get(cible).s;
  for (const cible of ['arme', 'armure', 'bouclier', 'armure_elementaire']) {
    assert.equal(t(cible).cout_ro, somme(cible, 'cout_ro'), `${cible} : RO`);
    assert.equal(t(cible).cout_materiaux, somme(cible, 'cout_materiaux'), `${cible} : matériaux`);
    assert.equal(t(cible).pieces_elementaires, somme(cible, 'cout_pieces_elementaires'), `${cible} : pièces élémentaires`);
    assert.equal(t(cible).niveaux, db.prepare('SELECT count(*) AS n FROM amelioration_equipement WHERE cible = ?').get(cible).n);
  }
  const arme = t('arme');
  assert.deepEqual([arme.gemmes_communes, arme.gemmes_raffinees, arme.gemmes_parfaites], [5, null, 4], 'gemmes par qualité, NULL quand la qualité n\'est pas là');
  assert.equal(t('armure').gemmes_communes, null);
  assert.equal(t('armure_elementaire').cout_ro, null, 'rien en RO : NULL, non 0');
  assert.equal(t('armure_elementaire').gemmes_raffinees, 2);
  assert.deepEqual(db.prepare('SELECT cible FROM v_amelioration_total ORDER BY ordre').all().map((r) => r.cible), ['arme', 'armure', 'bouclier', 'armure_elementaire']);
});

test('0155 : la garde arrête la migration quand une cible a deux pages ou une cible inconnue', () => {
  const deuxPages = baseDAvant0155();
  niveau(deuxPages, 'a4', 'arme', 4, 'p/pieces');
  assert.throws(() => deuxPages.exec(M0155), /CHECK constraint failed/);
  assert.equal(deuxPages.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE name = 'amelioration_cible'`).get().n, 0, 'les gardes passent avant toute création : rien n\'est écrit');
  const totalInconnu = baseDAvant0155();
  totalInconnu.exec(`INSERT INTO amelioration_total VALUES ('autre', NULL, 'equipement', 's')`);
  assert.throws(() => totalInconnu.exec(M0155), /CHECK constraint failed/);
});

const AVANT_0156 = `
  CREATE TABLE note_version (version TEXT NOT NULL PRIMARY KEY) STRICT;
  CREATE TABLE note_version_ligne (version TEXT NOT NULL REFERENCES note_version(version) ON DELETE CASCADE, rang INTEGER NOT NULL, sens TEXT NOT NULL,
    parties TEXT CHECK (parties IS NULL OR (json_valid(parties) AND json_type(parties) = 'array')), PRIMARY KEY (version, rang)) STRICT;
`;
function baseDAvant0156(parties) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(AVANT_0156);
  db.exec(`INSERT INTO note_version VALUES ('0.1'), ('0.2')`);
  const poser = db.prepare('INSERT INTO note_version_ligne (version, rang, sens, parties) VALUES (?, ?, ?, ?)');
  poser.run('0.1', 1, 'neutre', null);
  poser.run('0.1', 2, 'amelioration', JSON.stringify(parties));
  poser.run('0.2', 1, 'affaiblissement', JSON.stringify([{ partie: 'valeur', avant: 'a', apres: null, sens: 'affaiblissement' }]));
  return db;
}
const DEUX = [{ partie: 'valeur', avant: '3', apres: '4', sens: 'amelioration' }, { partie: 'nm', avant: null, apres: '+1 NM', sens: 'neutre' }];

test('0156 : chaque morceau du JSON devient une ligne (rang n dans l\'ordre), le sens de la ligne est intact, la colonne est retirée', () => {
  const db = baseDAvant0156(DEUX);
  db.exec(M0156);
  assert.deepEqual(db.prepare('SELECT version, rang, n, partie, avant, apres, sens FROM note_version_ligne_partie ORDER BY version, rang, n').all().map((r) => ({ ...r })), [
    { version: '0.1', rang: 2, n: 1, partie: 'valeur', avant: '3', apres: '4', sens: 'amelioration' },
    { version: '0.1', rang: 2, n: 2, partie: 'nm', avant: null, apres: '+1 NM', sens: 'neutre' },
    { version: '0.2', rang: 1, n: 1, partie: 'valeur', avant: 'a', apres: null, sens: 'affaiblissement' },
  ]);
  assert.deepEqual(db.prepare('SELECT version, rang, sens FROM note_version_ligne ORDER BY version, rang').all().map((r) => ({ ...r })),
    [{ version: '0.1', rang: 1, sens: 'neutre' }, { version: '0.1', rang: 2, sens: 'amelioration' }, { version: '0.2', rang: 1, sens: 'affaiblissement' }], 'le sens de la ligne n\'est pas altéré');
  assert.ok(!db.prepare(`SELECT name FROM pragma_table_info('note_version_ligne')`).all().some((c) => c.name === 'parties'), 'colonne retirée');
  assert.deepEqual(structure(db, 'note_version_ligne_partie'), structureDuSchema('note_version_ligne_partie'), 'structure de data/schema.sql');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('0156 : la garde arrête la migration pour un morceau hors vocabulaire, à clé en trop ou une liste vide', () => {
  for (const mauvais of [[{ partie: 'autre', avant: null, apres: null, sens: 'neutre' }], [{ partie: 'nm', avant: 1, apres: null, sens: 'neutre' }],
    [{ partie: 'nm', avant: null, apres: null, sens: 'neutre', en_trop: 1 }], [{ partie: 'nm', avant: null, apres: null, sens: 'rouge' }], []]) {
    const db = baseDAvant0156(mauvais);
    assert.throws(() => db.exec(M0156), /CHECK constraint failed/, JSON.stringify(mauvais));
  }
});
