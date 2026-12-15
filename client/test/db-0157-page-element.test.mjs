// Migrations 0157 et 0158 (chantier 6 « Page ↔ élément », tranche 1, 2026-12-15 : relecture du 2026-12-14, constats A2 et B6).
//   - 0157 : la page d'un élément se dit une fois, par la structure de l'élément ; la vue v_page_entite(entite_table, entite_id, page_id, principale) la lit par quatre
//     voies (id partagé, clé étrangère vers l'élément parent, page constante de la table dans page_table, colonne page_id de la table). page_entite reste stockée :
//     la vue doit rendre ses lignes à l'identique (pendant la transition, db:check comparera les deux) ;
//   - 0158 : dieu.mot_cle_id et affinite.magie_id (liens par clé, uniques quand ils sont posés).
// Le test ne lit aucune valeur précise du contenu : il rejoue les migrations sur une petite base DANS LA STRUCTURE D'AVANT (le DDL d'avant est écrit ici), puis vérifie la
// vue sur la base remplie (contenu fourni, migrations du dépôt appliquées) et sur la base d'essai du build : mêmes lignes que page_entite, aucun doublon, plans sans
// parcours ni index temporaire.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { baseDeDepart } from './aide-base-de-depart.mjs';
import { copieDEssai } from './aide-contenu-fourni.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = trouverRacine();
const lire = (chemin) => readFileSync(join(racine, ...chemin), 'utf8');
const M0157 = lire(['data', 'migrations', '0157-page-element-vue.sql']);
const M0158 = lire(['data', 'migrations', '0158-dieu-affinite-liens.sql']);
const SCHEMA = lire(['data', 'schema.sql']);

const schemaEnMemoire = () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
};
const structure = (db, table) => ({
  colonnes: db.prepare(`SELECT name, type, "notnull", pk FROM pragma_table_info('${table}')`).all().map((c) => `${c.name} ${c.type} ${c.notnull} ${c.pk}`),
  cles: db.prepare(`SELECT "from", "table", "to", on_delete FROM pragma_foreign_key_list('${table}')`).all().map((f) => `${f.from}>${f.table}.${f.to} ${f.on_delete}`).sort(),
  index: db.prepare(`SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = '${table}' AND sql IS NOT NULL ORDER BY name`).all().map((i) => `${i.name} ${i.sql.replace(/\s+/g, ' ')}`),
});

// ---------- les migrations, sur une petite base d'avant ----------

const AVANT_0157 = `
  CREATE TABLE page (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE page_entite (entite_table TEXT NOT NULL, entite_id TEXT NOT NULL, page_id TEXT NOT NULL REFERENCES page(id), principale INTEGER NOT NULL, origine TEXT NOT NULL,
    PRIMARY KEY (entite_table, entite_id)) STRICT;
  CREATE TABLE maladie (id TEXT NOT NULL PRIMARY KEY, nom TEXT NOT NULL, remarque TEXT) STRICT;
`;
function baseDAvant0157() {
  const db = new DatabaseSync(':memory:');
  db.exec(AVANT_0157);
  db.exec(`INSERT INTO page VALUES ('p/armes'), ('p/armures'), ('p/maladies'), ('p/fievre'), ('p/autre')`);
  const ligne = db.prepare(`INSERT INTO page_entite VALUES (?, ?, ?, ?, 'x')`);
  for (const id of ['a1', 'a2', 'a3']) ligne.run('arme', id, 'p/armes', 0);
  ligne.run('armure', 'r1', 'p/armures', 0);
  ligne.run('maladie', 'p/maladies#maladie:m1', 'p/maladies', 0);
  ligne.run('maladie', 'p/maladies#maladie:m2', 'p/maladies', 0);
  ligne.run('maladie', 'p/fievre#maladie:f', 'p/fievre', 1);
  ligne.run('ressource', 'res1', 'p/armes', 0); // une table à page_id propre : page_table ne la reprend pas
  db.exec(`INSERT INTO maladie (id, nom) VALUES ('p/maladies#maladie:m1', 'm1'), ('p/maladies#maladie:m2', 'm2'), ('p/fievre#maladie:f', 'f'), ('sans-ligne', 'z')`);
  return db;
}

test('0157 : page_table reprend la page des tables à page constante, maladie.page_id celle de chaque maladie ; structure et vue sont celles de data/schema.sql', () => {
  const db = baseDAvant0157();
  db.exec(M0157);
  assert.deepEqual(db.prepare('SELECT entite_table, page_id FROM page_table ORDER BY entite_table').all().map((l) => `${l.entite_table}>${l.page_id}`), ['arme>p/armes', 'armure>p/armures'],
    'seules les tables de la liste à page constante ; ressource et maladie ont leur propre page_id');
  assert.deepEqual(db.prepare('SELECT id, page_id FROM maladie ORDER BY id').all().map((m) => `${m.id}>${m.page_id}`),
    ['p/fievre#maladie:f>p/fievre', 'p/maladies#maladie:m1>p/maladies', 'p/maladies#maladie:m2>p/maladies', 'sans-ligne>null'],
    'la page de chaque maladie vient de page_entite ; sans ligne, NULL');
  const schema = schemaEnMemoire();
  assert.deepEqual(structure(db, 'page_table'), structure(schema, 'page_table'), 'page_table : colonnes, clés étrangères, index de data/schema.sql');
  const colonne = (d) => d.prepare(`SELECT name, type, "notnull" FROM pragma_table_info('maladie') WHERE name = 'page_id'`).get();
  assert.deepEqual(colonne(db), colonne(schema), 'maladie.page_id : même colonne que data/schema.sql');
  assert.deepEqual(db.prepare(`SELECT "table" FROM pragma_foreign_key_list('maladie') WHERE "from" = 'page_id'`).all().map((f) => f.table), ['page']);
  assert.ok(db.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'maladie_page'`).get(), 'index de la clé étrangère');
  const vue = (d) => d.prepare(`SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_page_entite'`).get().sql;
  assert.equal(vue(db), vue(schema), 'v_page_entite : le texte de la migration est celui de data/schema.sql');
  assert.equal(db.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE name = 'garde_0157'`).get().n + db.prepare(`SELECT count(*) AS n FROM sqlite_temp_master WHERE name = 'garde_0157'`).get().n, 0, 'la garde est retirée');
});

test('0157 : une table à page constante qui a deux pages arrête la migration sans rien écrire', () => {
  const db = baseDAvant0157();
  db.exec(`INSERT INTO page_entite VALUES ('arme', 'a9', 'p/autre', 0, 'x')`);
  assert.throws(() => db.exec(M0157), /CHECK constraint failed/);
  assert.equal(db.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE name = 'page_table'`).get().n, 0, 'page_table non créée');
});

const AVANT_0158 = `
  CREATE TABLE mot_cle (id INTEGER PRIMARY KEY) STRICT;
  CREATE TABLE page (id TEXT PRIMARY KEY, titre TEXT NOT NULL, mot_cle_id INTEGER REFERENCES mot_cle(id)) STRICT;
  CREATE TABLE magie (id TEXT PRIMARY KEY, nom_cle TEXT NOT NULL) STRICT;
  CREATE TABLE dieu (id TEXT NOT NULL PRIMARY KEY, nom TEXT NOT NULL UNIQUE) STRICT;
  CREATE TABLE affinite (id TEXT NOT NULL PRIMARY KEY, libelle TEXT NOT NULL) STRICT;
`;
function baseDAvant0158() {
  const db = new DatabaseSync(':memory:');
  db.exec(AVANT_0158);
  db.exec(`INSERT INTO mot_cle VALUES (10), (11);
    INSERT INTO page VALUES ('lore/d1', 'Un', 10), ('lore/d2', 'Deux', 11), ('lore/trois', 'Trois', NULL), ('lore/sans-mot', 'Quatre', NULL);
    INSERT INTO dieu VALUES ('d1', 'Un'), ('d2', 'Deux'), ('d3', 'Trois'), ('d4', 'Quatre'), ('d5', 'Cinq');
    INSERT INTO magie VALUES ('magies/feu', 'feu'), ('magies/eau', 'eau');
    INSERT INTO affinite VALUES ('feu', 'Feu'), ('eau', 'Eau'), ('sante', 'Santé'), ('chakra', 'Chakra')`);
  return db;
}

test('0158 : dieu.mot_cle_id se remplit du mot-clé de la page de même titre, affinite.magie_id de la magie de même clé ; le reste est NULL', () => {
  const db = baseDAvant0158();
  db.exec(M0158);
  assert.deepEqual(db.prepare('SELECT id, mot_cle_id FROM dieu ORDER BY id').all().map((d) => [d.id, d.mot_cle_id]),
    [['d1', 10], ['d2', 11], ['d3', null], ['d4', null], ['d5', null]], 'une page sans mot-clé ou sans page : NULL');
  assert.deepEqual(db.prepare('SELECT id, magie_id FROM affinite ORDER BY id').all().map((a) => [a.id, a.magie_id]),
    [['chakra', null], ['eau', 'magies/eau'], ['feu', 'magies/feu'], ['sante', null]]);
  assert.equal(db.prepare(`SELECT libelle FROM affinite WHERE id = 'feu'`).get().libelle, 'Feu', 'affinite.libelle ne bouge pas');
  const schema = schemaEnMemoire();
  for (const [table, colonne] of [['dieu', 'mot_cle_id'], ['affinite', 'magie_id']]) {
    const c = (d) => d.prepare(`SELECT type, "notnull", dflt_value FROM pragma_table_info('${table}') WHERE name = ?`).get(colonne);
    assert.deepEqual(c(db), c(schema), `${table}.${colonne} : même colonne que data/schema.sql`);
    const f = (d) => d.prepare(`SELECT "table", "to" FROM pragma_foreign_key_list('${table}') WHERE "from" = ?`).all(colonne);
    assert.deepEqual(f(db), f(schema));
  }
  const unique = (d, nom) => d.prepare(`SELECT sql FROM sqlite_master WHERE type = 'index' AND name = ?`).get(nom).sql.replace(/\s+/g, ' ');
  assert.equal(unique(db, 'dieu_mot_cle'), unique(schema, 'dieu_mot_cle'));
  assert.equal(unique(db, 'affinite_magie'), unique(schema, 'affinite_magie'));
});

test('0158 : deux dieux n\'ont jamais le même mot-clé, deux affinités jamais la même magie ; plusieurs NULL sont permis', () => {
  const db = baseDAvant0158();
  db.exec(M0158);
  assert.throws(() => db.exec(`UPDATE dieu SET mot_cle_id = 10 WHERE id = 'd2'`), /UNIQUE constraint failed/);
  assert.throws(() => db.exec(`UPDATE affinite SET magie_id = 'magies/feu' WHERE id = 'eau'`), /UNIQUE constraint failed/);
  db.exec(`UPDATE dieu SET mot_cle_id = NULL WHERE id = 'd2'; UPDATE affinite SET magie_id = NULL WHERE id = 'eau'`); // deux NULL côte à côte
});

test('0158 : un doublon dans la base du jour arrête la création de l\'index unique, donc la migration', () => {
  const db = baseDAvant0158();
  db.exec(`INSERT INTO page VALUES ('lore/d1-bis', 'Cinq', 10); UPDATE dieu SET nom = 'Cinq' WHERE id = 'd5'`);
  assert.throws(() => db.exec(M0158), /UNIQUE constraint failed/);
});

// ---------- la vue, sur la base remplie et sur la base d'essai ----------

const COLONNES = 'entite_table, entite_id, page_id, principale';
const VOIE_1 = ['capacite', 'classe', 'creature', 'invocation', 'magie', 'metier', 'race'];

/** Les invariants de la vue sur une base qui porte du contenu (page_entite, page_table et les éléments). */
function verifierLaVue(db, nom) {
  const manquantes = db.prepare(`SELECT ${COLONNES} FROM page_entite EXCEPT SELECT ${COLONNES} FROM v_page_entite`).all();
  assert.deepEqual(manquantes, [], `${nom} : chaque ligne de page_entite est dans la vue, à l'identique (table, id, page, principale)`);
  // Une ligne de plus est admise quand la table porte elle-même sa page (voie 4) : l'élément existe et sa page est dite, mais page_entite l'a oublié. Jamais une voie 1 à 3.
  const enPlus = db.prepare(`SELECT ${COLONNES} FROM v_page_entite EXCEPT SELECT ${COLONNES} FROM page_entite`).all();
  const voie4 = new Set(['ressource', 'recette', 'constante_equipement', 'mode_texte', 'maladie']);
  assert.deepEqual(enPlus.filter((l) => !voie4.has(l.entite_table)), [], `${nom} : aucune ligne en trop hors des tables qui portent leur page_id`);
  assert.ok(enPlus.every((l) => l.principale === 0), `${nom} : une ligne en trop n'est jamais principale`);
  assert.equal(db.prepare(`SELECT count(*) AS n FROM (SELECT entite_table, entite_id FROM v_page_entite GROUP BY 1, 2 HAVING count(*) > 1)`).get().n, 0, `${nom} : pas de doublon`);
  assert.equal(db.prepare(`SELECT count(*) AS n FROM v_page_entite v WHERE NOT EXISTS (SELECT 1 FROM page p WHERE p.id = v.page_id)`).get().n, 0, `${nom} : chaque page_id est une page`);
  assert.equal(db.prepare(`SELECT count(*) AS n FROM (SELECT page_id FROM v_page_entite WHERE principale = 1 GROUP BY page_id HAVING count(*) > 1)`).get().n, 0, `${nom} : au plus une entité principale par page`);
  // Voie 1 : l'id partagé est la page, et c'est la seule voie qui le fait.
  const voie1 = db.prepare(`SELECT entite_table, count(*) AS n, sum(entite_id = page_id) AS memes FROM v_page_entite WHERE principale = 1 GROUP BY 1`).all();
  assert.ok(voie1.every((t) => t.memes === t.n || t.entite_table === 'maladie'), `${nom} : une entité principale a l'id de sa page (sauf la maladie seule sur sa page)`);
  for (const t of VOIE_1) {
    const n = db.prepare(`SELECT count(*) AS n FROM "${t}"`).get().n;
    assert.equal(db.prepare(`SELECT count(*) AS n FROM v_page_entite WHERE entite_table = ? AND principale = 1 AND entite_id = page_id`).get(t).n, n, `${nom} : chaque ${t} est sa page`);
  }
  // Les éléments d'une table à page constante ne sont lus que si la table est dans page_table.
  const constantes = db.prepare('SELECT entite_table FROM page_table').all().map((l) => l.entite_table);
  assert.ok(constantes.length > 0, `${nom} : page_table porte des tables`);
  for (const t of constantes) {
    const lignes = db.prepare(`SELECT count(*) AS n, count(DISTINCT page_id) AS pages FROM v_page_entite WHERE entite_table = ?`).get(t);
    assert.equal(lignes.n, db.prepare(`SELECT count(*) AS n FROM "${t}"`).get().n, `${nom} : chaque ligne de ${t} a sa page`);
    assert.equal(lignes.pages, db.prepare(`SELECT count(*) AS n FROM page_table WHERE entite_table = ?`).get(t).n, `${nom} : ${t} n'a que la page de page_table`);
  }
}

/** Les plans des deux lectures de la vue : jamais d'index temporaire ni de tri, et la lecture par (table, id) ne parcourt aucune table. */
function verifierLesPlans(db, nom) {
  const plan = (sql, ...params) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params).map((l) => l.detail);
  const parTableEtId = plan('SELECT * FROM v_page_entite WHERE entite_table = ? AND entite_id = ?', 'sort', 'x');
  const parPage = plan('SELECT * FROM v_page_entite WHERE page_id = ?', 'ressources/armes');
  for (const [lecture, details] of [['par (table, id)', parTableEtId], ['par page', parPage]]) {
    assert.ok(!details.some((d) => /TEMP B-TREE|AUTOMATIC/.test(d)), `${nom} : lecture ${lecture} sans index ni tri temporaire`);
  }
  assert.ok(!parTableEtId.some((d) => /^SCAN /.test(d)), `${nom} : lecture par (table, id) : aucune table parcourue (${parTableEtId.filter((d) => /^SCAN /.test(d)).join(' ; ')})`);
  // Par page : seules les tables à page constante se parcourent (une fois leur page reconnue), les autres voies lisent leur clé.
  const constantes = new Set(db.prepare('SELECT entite_table FROM page_table').all().map((l) => l.entite_table));
  const parcourues = parPage.filter((d) => /^SCAN /.test(d)).map((d) => d.match(/^SCAN (\w+)/)[1]);
  assert.ok(parcourues.length > 0 && parcourues.every((t) => constantes.has(t) || t === 'amelioration_equipement'),
    `${nom} : par page, seules les tables à page constante (et les niveaux d'amélioration, 25 lignes) sont parcourues (${parcourues.join(', ')})`);
}

for (const [nom, ouvrir] of [
  ['base remplie (contenu fourni)', (dossier) => baseDeDepart(join(dossier, 'remplie.db'))],
  ['base d\'essai (build)', (dossier) => copieDEssai(dossier)],
]) {
  test(`v_page_entite sur la ${nom} : les lignes de page_entite, par les quatre voies, sans doublon ni parcours évitable`, (t) => {
    const dossier = dossierTemporaire('page-element', { t });
    const db = new DatabaseSync(ouvrir(dossier), { readOnly: true });
    try {
      verifierLaVue(db, nom);
      verifierLesPlans(db, nom);
    } finally {
      db.close();
    }
  });
}

test('v_page_entite : une table retirée de page_table n\'a plus de ligne (jamais une page NULL) ; une maladie seule sur sa page est principale, une maladie sans page est absente', (t) => {
  const dossier = dossierTemporaire('page-element-mutation', { t });
  const db = new DatabaseSync(baseDeDepart(join(dossier, 'm.db')));
  try {
    const table = db.prepare('SELECT entite_table FROM page_table ORDER BY entite_table LIMIT 1').get().entite_table;
    assert.ok(db.prepare('SELECT count(*) AS n FROM v_page_entite WHERE entite_table = ?').get(table).n > 0);
    db.prepare('DELETE FROM page_table WHERE entite_table = ?').run(table);
    assert.equal(db.prepare('SELECT count(*) AS n FROM v_page_entite WHERE entite_table = ?').get(table).n, 0, 'plus de ligne pour la table retirée');
    assert.equal(db.prepare('SELECT count(*) AS n FROM v_page_entite WHERE page_id IS NULL').get().n, 0, 'aucune page NULL');
    // Maladies : deux maladies sur la même page ne sont plus principales ; une seule sur sa page l'est ; sans page_id, hors de la vue.
    const maladies = db.prepare('SELECT id, page_id FROM maladie ORDER BY id').all();
    const [m1, m2] = maladies;
    db.prepare('UPDATE maladie SET page_id = ?').run(m1.page_id);
    assert.equal(db.prepare(`SELECT count(*) AS n FROM v_page_entite WHERE entite_table = 'maladie' AND principale = 1`).get().n, 0, 'plusieurs maladies sur la page : aucune principale');
    db.prepare('UPDATE maladie SET page_id = NULL WHERE id <> ?').run(m1.id);
    assert.equal(db.prepare(`SELECT principale FROM v_page_entite WHERE entite_table = 'maladie' AND entite_id = ?`).get(m1.id).principale, 1, 'seule sur sa page : principale');
    assert.equal(db.prepare(`SELECT count(*) AS n FROM v_page_entite WHERE entite_table = 'maladie' AND entite_id = ?`).get(m2.id).n, 0, 'sans page_id : hors de la vue');
  } finally {
    db.close();
  }
});
