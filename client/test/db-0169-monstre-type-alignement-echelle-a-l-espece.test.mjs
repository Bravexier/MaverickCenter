// Migration 0169 (R377 : « Type, alignement et échelle de puissance montent à l'espèce : une carte n'en a pas d'autre que son espèce »).
//   - monstre_espece reçoit type_brut, alignement_brut et variable, reportés à l'identique depuis ses cartes ; NULL pour une espèce sans carte (rien n'est déduit) ;
//   - monstre perd echelle_brut, ep_min, ep_max, type_brut, alignement_brut, variable et le CHECK ep_min <= ep_max ; le reste de la carte est intact.
// Le test bâtit la structure d'avant (monstre d'avant écrite ici), y pose des espèces d'essai, joue la migration, puis compare ; aucun contenu n'est lu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';

const SCHEMA = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(trouverRacine(), 'data', 'migrations', '0169-monstre-type-alignement-echelle-a-l-espece.sql'), 'utf8');
const RETIREES = ['echelle_brut', 'ep_min', 'ep_max', 'type_brut', 'alignement_brut', 'variable'];

const lignes = (db, sql, ...args) => db.prepare(sql).all(...args).map((r) => ({ ...r }));
const colonnes = (db, table) => lignes(db, `PRAGMA table_info(${table})`).map((c) => c.name);

/**
 * La structure d'avant 0169 : le schéma courant, avec `variable` retirée de l'espèce et la table monstre refaite à l'ancienne. Le schéma courant est celui d'après la 0170,
 * qui a retiré `monstre.nom_brut` et `type_brut` / `alignement_brut` de l'espèce : la table monstre d'avant garde `nom_brut`, et la migration remet les deux colonnes de l'espèce.
 */
function baseAvant() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  db.exec('ALTER TABLE monstre_espece DROP COLUMN variable');
  db.exec(`DROP TABLE monstre;
    CREATE TABLE monstre_avant (
      id TEXT NOT NULL PRIMARY KEY, espece_id TEXT NOT NULL REFERENCES monstre_espece(id), rang INTEGER NOT NULL CHECK (rang >= 1),
      nom TEXT NOT NULL, nom_brut TEXT NOT NULL, nom_cle TEXT NOT NULL,
      echelle_brut TEXT NOT NULL, ep_min INTEGER CHECK (ep_min BETWEEN 1 AND 10), ep_max INTEGER CHECK (ep_max BETWEEN 1 AND 10),
      type_brut TEXT, alignement_brut TEXT, categorie_brut TEXT NOT NULL, categorie TEXT NOT NULL,
      variable INTEGER NOT NULL CHECK (variable IN (0, 1)),
      sante INTEGER, chakra INTEGER, barriere INTEGER, armure_physique INTEGER, armure_magique INTEGER, vitesse_sol INTEGER, vitesse_nage INTEGER,
      origine TEXT NOT NULL, source_ref TEXT NOT NULL, portrait TEXT, portrait_x REAL, portrait_y REAL, portrait_zoom REAL, description TEXT,
      UNIQUE (espece_id, rang), CHECK (ep_min IS NULL OR ep_min <= ep_max)
    ) STRICT;
    ALTER TABLE monstre_avant RENAME TO monstre;`);
  const ins = (table, ligne) => {
    const cles = Object.keys(ligne);
    db.prepare(`INSERT INTO ${table} (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`).run(...Object.values(ligne));
  };
  ins('famille', { id: 'monstres', libelle: 'Monstres', ordre: 1 });
  const espece = (n, extra) => ins('monstre_espece', {
    id: `e-${n}`, nom: `Espèce ${n}`, nom_cle: `espece-${n}`, ordre: n, lettre: 'E', ep_brut: 'EP1 - 10', ep_min: 1, ep_max: 10, origine: 'monstres', source_ref: 'essai', ...extra,
  });
  const carte = (e, rang, extra) => ins('monstre', {
    id: `e-${e}#${rang}`, espece_id: `e-${e}`, rang, nom: `carte ${e}-${rang}`, nom_brut: `CARTE ${e}-${rang}`, nom_cle: `carte-${e}-${rang}`, echelle_brut: '1-10',
    ep_min: 1, ep_max: 10, categorie_brut: 'Boss', categorie: 'boss', variable: 0, sante: 10, chakra: 5, barriere: 0, origine: 'monstres', source_ref: 'essai', ...extra,
  });
  espece(1); carte(1, 1, { type_brut: 'Vermine', alignement_brut: 'Neutre', variable: 1 }); carte(1, 2, { type_brut: 'Vermine', alignement_brut: 'Neutre', variable: 1, portrait_zoom: 2 });
  espece(2); carte(2, 1, { type_brut: null, alignement_brut: null, variable: 0, sante: null, chakra: null, barriere: null });
  espece(3, { ep_brut: 'EP2', ep_min: 2, ep_max: 2 }); carte(3, 1, { echelle_brut: '2', ep_min: 2, ep_max: 2, type_brut: 'Non-mort', alignement_brut: 'Chaotique Mauvais' });
  espece(4); // sans carte
  ins('monstre_rubrique', { monstre_id: 'e-1#1', rang: 1, rubrique: 'tactique', texte: 'x', origine: 'monstres', source_ref: 'essai' });
  return db;
}

test('0169 (R377) : type, alignement et variable montent à l\'espèce, NULL sans carte, la carte perd ses six colonnes', () => {
  const db = baseAvant();
  const avant = lignes(db, 'SELECT * FROM monstre ORDER BY id');
  db.exec(MIGRATION);
  db.exec('PRAGMA foreign_keys = ON');

  const apres = lignes(db, 'SELECT * FROM monstre ORDER BY id');
  for (const c of RETIREES) assert.ok(!colonnes(db, 'monstre').includes(c), `monstre.${c} retirée`);
  assert.equal(apres.length, avant.length);
  for (const [i, a] of apres.entries()) {
    for (const [k, v] of Object.entries(a)) assert.deepEqual(v, avant[i][k], `${a.id}.${k} intacte`);
  }

  const especes = Object.fromEntries(lignes(db, 'SELECT * FROM monstre_espece').map((e) => [e.id, e]));
  assert.deepEqual([especes['e-1'].type_brut, especes['e-1'].alignement_brut, especes['e-1'].variable], ['Vermine', 'Neutre', 1]);
  assert.deepEqual([especes['e-2'].type_brut, especes['e-2'].alignement_brut, especes['e-2'].variable], [null, null, 0], 'carte sans type : NULL, variable 0');
  assert.deepEqual([especes['e-3'].type_brut, especes['e-3'].alignement_brut, especes['e-3'].variable], ['Non-mort', 'Chaotique Mauvais', 0]);
  assert.deepEqual([especes['e-4'].type_brut, especes['e-4'].alignement_brut, especes['e-4'].variable], [null, null, null], 'espèce sans carte : rien n\'est inventé');
  assert.deepEqual([especes['e-3'].ep_brut, especes['e-3'].ep_min, especes['e-3'].ep_max], ['EP2', 2, 2], 'l\'échelle reste celle de l\'espèce');
});

test('0169 : le CHECK ep_min <= ep_max a quitté monstre, variable reste bornée à 0 ou 1 sur l\'espèce, structure = schema.sql, intégrité propre', () => {
  const db = baseAvant();
  db.exec(MIGRATION);
  db.exec('PRAGMA foreign_keys = ON');
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'monstre'").get().sql;
  assert.ok(!/ep_min/.test(sql));
  assert.throws(() => db.exec("UPDATE monstre_espece SET variable = 2 WHERE id = 'e-1'"), /CHECK/);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.deepEqual(lignes(db, 'PRAGMA foreign_key_check'), []);
  assert.equal(lignes(db, 'SELECT count(*) AS n FROM monstre_rubrique')[0].n, 1, 'les rubriques gardent leur carte');

  const reference = new DatabaseSync(':memory:');
  reference.exec(SCHEMA);
  // schema.sql est d'après la 0170 : elle a retiré `monstre.nom_brut` et `monstre_espece.type_brut` / `alignement_brut`, que la 0169 laisse en place ; la 0192 a fait de
  // `monstre.categorie_brut` la `categorie_ecriture` d'aujourd'hui
  const attendues = { monstre: ['nom_brut', 'categorie_brut'], monstre_espece: ['type_brut', 'alignement_brut'] };
  const apresLa0192 = { monstre: ['categorie_ecriture'], monstre_espece: [] };
  for (const t of ['monstre', 'monstre_espece']) {
    assert.deepEqual([...colonnes(db, t)].sort(), [...colonnes(reference, t).filter((c) => !apresLa0192[t].includes(c)), ...attendues[t]].sort(), `colonnes de ${t} = schema.sql, avant la 0170`);
  }
});
