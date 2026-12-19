// Migration 0178 (chantier 12, constats B5, B11, B4) : `mode_hyper_effet` ne garde que les lignes que le site tient (onglets de magie et de race), les lectures
// archivées passent dans `mode_hyper_lecture` ; `magie_npm_plafond` monte en colonne `magie.npm_plafond` ; `sort_type.libelle` n'est plus stockée. Le test rejoue
// la migration sur une base d'essai (data/schema.sql ramené à la forme d'avant, lignes d'essai : aucun contenu lu) et épingle ce qui est déplacé, sans perte.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0178-magie-sans-doublons-de-structure.sql'), 'utf8');
const colonnes = (db, table) => db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => c.name);
const tous = (db, sql, ...p) => db.prepare(sql).all(...p).map((r) => ({ ...r }));

const baseNeuve = () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
};

/** La forme d'avant la 0178 : l'ancienne `mode_hyper_effet` (cinq versions), `magie_npm_plafond`, `sort_type.libelle` ; des vues vides que la migration retire. */
function baseDAvant() {
  const db = baseNeuve();
  db.exec(`DROP VIEW v_personnage_controle; DROP VIEW v_mode_hyper_lectures; DROP TABLE mode_hyper_effet; DROP TABLE mode_hyper_lecture;
    ALTER TABLE magie DROP COLUMN npm_plafond;
    ALTER TABLE sort_type ADD COLUMN libelle TEXT NOT NULL DEFAULT 'x';
    CREATE TABLE magie_npm_plafond (magie_id TEXT NOT NULL PRIMARY KEY REFERENCES magie(id), npm INTEGER NOT NULL CHECK (npm BETWEEN 1 AND 5)) STRICT, WITHOUT ROWID;
    CREATE VIEW v_personnage_controle AS SELECT 1 AS x; CREATE VIEW v_mode_hyper_lectures AS SELECT 1 AS x;
    CREATE TABLE mode_hyper_effet (
      id TEXT NOT NULL PRIMARY KEY,
      version TEXT NOT NULL CHECK (version IN ('classeur_modes', 'magie_masque', 'onglet_magie', 'fiche', 'onglet_race')),
      portee TEXT NOT NULL CHECK (portee IN ('general', 'magie', 'duo', 'race')),
      rang INTEGER NOT NULL CHECK (rang >= 1), libelle TEXT NOT NULL,
      magie_id TEXT REFERENCES magie(id), magie2_id TEXT REFERENCES magie(id), race_id TEXT REFERENCES race(id),
      variante TEXT CHECK (variante IN ('mono', 'bi', 'mono_et_bi', 'forme_complete')), variante_brut TEXT,
      effet TEXT NOT NULL, commentaire TEXT,
      origine TEXT NOT NULL REFERENCES famille(id) CHECK (origine IN ('annexes', 'magies', 'races')),
      source_ref TEXT NOT NULL CHECK (length(source_ref) > 0), remarque TEXT, nom TEXT,
      CHECK ((portee = 'race') = (variante IS NULL))
    ) STRICT;
    CREATE UNIQUE INDEX mode_hyper_effet_rang ON mode_hyper_effet (version, portee, rang, variante) WHERE variante IS NOT NULL;
    CREATE UNIQUE INDEX mode_hyper_effet_rang_race ON mode_hyper_effet (version, portee, rang) WHERE variante IS NULL;
    CREATE INDEX mode_hyper_effet_magie ON mode_hyper_effet (magie_id, version, variante) WHERE magie_id IS NOT NULL;
    CREATE INDEX mode_hyper_effet_magie2 ON mode_hyper_effet (magie2_id) WHERE magie2_id IS NOT NULL;
    CREATE INDEX mode_hyper_effet_race ON mode_hyper_effet (race_id) WHERE race_id IS NOT NULL;
    CREATE INDEX mode_hyper_effet_version ON mode_hyper_effet (version, portee, rang);`);
  return db;
}

function poserDesLignes(db) {
  const hyper = db.prepare(`INSERT INTO mode_hyper_effet (id, version, portee, rang, libelle, magie_id, magie2_id, race_id, variante, effet, commentaire, origine, source_ref, remarque, nom)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const ligne = (id, version, portee, rang, cible, variante, extra = {}) => hyper.run(id, version, portee, rang, id, cible.magie ?? null, cible.magie2 ?? null, cible.race ?? null,
    variante, `effet ${id}`, extra.commentaire ?? null, 'magies', 'essai', extra.remarque ?? null, extra.nom ?? null);
  ligne('onglet_magie:m1:mono', 'onglet_magie', 'magie', 1, { magie: 'm1' }, 'mono');
  ligne('onglet_race:r1', 'onglet_race', 'race', 1, { race: 'r1' }, null, { nom: 'Don de r1', remarque: 'rem' });
  ligne('classeur_modes:general:1:mono', 'classeur_modes', 'general', 1, {}, 'mono');
  ligne('classeur_modes:m1:mono', 'classeur_modes', 'magie', 1, { magie: 'm1' }, 'mono');
  ligne('fiche:r1', 'fiche', 'race', 1, { race: 'r1' }, null);
  ligne('magie_masque:duo:m1+m2', 'magie_masque', 'duo', 1, { magie: 'm1', magie2: 'm2' }, 'bi', { commentaire: 'commentaire de cellule' });
  ligne('magie_masque:duo:m2+m3', 'magie_masque', 'duo', 2, { magie: 'm2', magie2: 'm3' }, 'bi', { commentaire: 'a', remarque: 'b' });
  for (const [i, id] of ['m1', 'm2', 'm3'].entries()) {
    db.prepare("INSERT INTO magie (id, nom, nom_cle, onglet, ordre, origine, source_ref, mono_magie) VALUES (?, ?, ?, ?, ?, 'magies', 'essai', 0)").run(id, id, id, id, i + 1);
  }
  const ecart = db.prepare(`INSERT INTO ecart_source (id, entite_table, entite_id, champ, nature, source_a, source_b, detail, origine, source_ref)
    VALUES ('mode_hyper_effet:' || ?1 || ':effet:texte_different:modes:fiche', 'mode_hyper_effet', ?1, 'effet', 'texte_different', 'modes', 'fiche', 'essai', 'annexes', 'essai')`);
  const trace = db.prepare(`INSERT INTO historique_modification (lot_id, rang, fait_le, resume, table_nom, cle, operation, avant, apres)
    VALUES (?, 1, '2026-01-01T00:00:00Z', 'essai', 'mode_hyper_effet', json_object('id', ?), 'modifier', '{"effet":"a"}', '{"effet":"b"}')`);
  for (const id of ['classeur_modes:m1:mono', 'onglet_magie:m1:mono']) { ecart.run(id); trace.run(`lot-${id}`, id); }
  db.exec("INSERT INTO magie_npm_plafond (magie_id, npm) VALUES ('m1', 3)");
}

function migrer() {
  const db = baseDAvant();
  poserDesLignes(db);
  const avant = tous(db, 'SELECT id FROM mode_hyper_effet ORDER BY id').map((r) => r.id);
  db.exec(MIGRATION);
  return { db, avant };
}

test('0178 (B5) : les lignes que le site tient restent dans mode_hyper_effet, les lectures archivées passent dans mode_hyper_lecture ; mêmes identifiants, aucune perte', () => {
  const { db, avant } = migrer();
  assert.deepEqual(comparerLesSchemas(db, baseNeuve()), [], 'la structure obtenue est celle de data/schema.sql (vues et index compris)');
  const effets = tous(db, 'SELECT id, version FROM mode_hyper_effet ORDER BY id');
  assert.deepEqual(effets.map((e) => e.version).sort(), ['onglet_magie', 'onglet_race']);
  const lectures = tous(db, 'SELECT id, version FROM mode_hyper_lecture ORDER BY id');
  assert.deepEqual(lectures.map((l) => l.version).sort(), ['classeur_modes', 'classeur_modes', 'fiche', 'magie_masque', 'magie_masque']);
  assert.deepEqual([...effets, ...lectures].map((l) => l.id).sort(), avant, 'chaque id est dans une seule des deux tables');
  assert.deepEqual(colonnes(db, 'mode_hyper_effet').filter((c) => ['portee', 'magie2_id', 'commentaire'].includes(c)), []);
  assert.deepEqual(colonnes(db, 'mode_hyper_lecture').filter((c) => ['nom', 'commentaire'].includes(c)), []);
  assert.equal(tous(db, "SELECT nom FROM mode_hyper_effet WHERE id = 'onglet_race:r1'")[0].nom, 'Don de r1');
});

test('0178 (B5) : le commentaire de cellule est reporté dans remarque (réunis par une ligne vide quand la remarque existe déjà), puis retiré', () => {
  const { db } = migrer();
  const remarque = (id) => tous(db, 'SELECT remarque FROM mode_hyper_lecture WHERE id = ?', id)[0].remarque;
  assert.equal(remarque('magie_masque:duo:m1+m2'), 'commentaire de cellule');
  assert.equal(remarque('magie_masque:duo:m2+m3'), 'b\n\na');
  assert.equal(remarque('fiche:r1'), null);
  assert.equal(tous(db, "SELECT remarque FROM mode_hyper_effet WHERE id = 'onglet_race:r1'")[0].remarque, 'rem');
});

test('0178 (B5) : mode_hyper_effet refuse une ligne qui n’est ni un onglet de magie (magie_id, variante) ni un onglet de race (race_id, sans variante)', () => {
  const { db } = migrer();
  const poser = (version, magie, race, variante) => db.prepare(`INSERT INTO mode_hyper_effet (id, version, rang, libelle, magie_id, race_id, variante, effet, origine, source_ref)
    VALUES ('x' || abs(random()), ?, 50, 'x', ?, ?, ?, 'x', 'magies', 'essai')`).run(version, magie, race, variante);
  assert.throws(() => poser('classeur_modes', 'm1', null, 'mono'), /CHECK/);
  assert.throws(() => poser('onglet_magie', 'm1', 'r1', 'mono'), /CHECK/);
  assert.throws(() => poser('onglet_magie', null, null, 'mono'), /CHECK/);
  assert.throws(() => poser('onglet_magie', 'm1', null, null), /CHECK/);
  assert.throws(() => poser('onglet_race', null, 'r1', 'mono'), /CHECK/);
  poser('onglet_magie', 'm1', null, 'bi');
  poser('onglet_race', null, 'r2', null);
});

test('0178 (B5) : v_mode_hyper_lectures rend les cinq lectures d’une cible, celles des deux tables ensemble', () => {
  const { db } = migrer();
  const m1 = tous(db, "SELECT * FROM v_mode_hyper_lectures WHERE portee = 'magie' AND cible_id = 'm1'");
  assert.equal(m1.length, 1);
  assert.deepEqual([m1[0].classeur_modes, m1[0].onglet_magie, m1[0].nb_lectures, m1[0].nb_textes], ['effet classeur_modes:m1:mono', 'effet onglet_magie:m1:mono', 2, 2]);
  const r1 = tous(db, "SELECT * FROM v_mode_hyper_lectures WHERE portee = 'race' AND cible_id = 'r1'");
  assert.deepEqual([r1[0].fiche, r1[0].onglet_race, r1[0].nb_lectures], ['effet fiche:r1', 'effet onglet_race:r1', 2]);
  assert.equal(tous(db, "SELECT * FROM v_mode_hyper_lectures WHERE portee = 'general'").length, 0, 'les effets généraux n’ont pas de clé commune');
  assert.equal(tous(db, "SELECT * FROM v_mode_hyper_lectures WHERE portee = 'duo'").length, 2);
});

test('0178 (B11) : le plafond de NPM monte dans magie.npm_plafond (NULL = aucun) ; magie_npm_plafond est retirée ; v_personnage_controle lit la colonne', () => {
  const { db } = migrer();
  assert.deepEqual(tous(db, 'SELECT id, npm_plafond FROM magie WHERE npm_plafond IS NOT NULL'), [{ id: 'm1', npm_plafond: 3 }]);
  assert.equal(tous(db, "SELECT count(*) AS n FROM sqlite_master WHERE name IN ('magie_npm_plafond', 'magie_role')")[0].n, 0);
  assert.throws(() => db.exec("UPDATE magie SET npm_plafond = 6 WHERE id = 'm1'"), /CHECK/);
  assert.throws(() => db.exec("UPDATE magie SET npm_plafond = 0 WHERE id = 'm1'"), /CHECK/);
  const vue = tous(db, "SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'")[0].sql;
  assert.match(vue, /magie mi ON mi\.id = p\.magie_innee_id/);
  assert.match(vue, /s\.niveau > mi\.npm_plafond/);
  assert.doesNotMatch(vue, /magie_npm_plafond\s+mp/);
});

test('0178 (B4) : sort_type n’a plus de libelle ; le type renvoie à type_sort par clé étrangère, sans CHECK de liste fermée', () => {
  const { db } = migrer();
  assert.deepEqual(colonnes(db, 'sort_type'), ['sort_id', 'rang', 'type', 'origine', 'source_ref']);
  const fk = tous(db, "SELECT \"table\" AS cible, \"from\" AS colonne, \"to\" AS vers FROM pragma_foreign_key_list('sort_type') WHERE \"from\" = 'type'");
  assert.deepEqual(fk, [{ cible: 'type_sort', colonne: 'type', vers: 'id' }]);
  const sql = tous(db, "SELECT sql FROM sqlite_master WHERE name = 'sort_type'")[0].sql;
  assert.doesNotMatch(sql, /CHECK \(type IN/);
});

test('0178 (B5) : les écarts entre sources et les traces du journal d’une lecture archivée suivent sa table ; ceux d’une ligne du site restent', () => {
  const { db } = migrer();
  assert.deepEqual(tous(db, "SELECT id, entite_table, entite_id FROM ecart_source ORDER BY id"), [
    { id: 'mode_hyper_effet:onglet_magie:m1:mono:effet:texte_different:modes:fiche', entite_table: 'mode_hyper_effet', entite_id: 'onglet_magie:m1:mono' },
    { id: 'mode_hyper_lecture:classeur_modes:m1:mono:effet:texte_different:modes:fiche', entite_table: 'mode_hyper_lecture', entite_id: 'classeur_modes:m1:mono' },
  ]);
  assert.deepEqual(tous(db, "SELECT table_nom, json_extract(cle, '$.id') AS id FROM historique_modification ORDER BY lot_id"), [
    { table_nom: 'mode_hyper_lecture', id: 'classeur_modes:m1:mono' },
    { table_nom: 'mode_hyper_effet', id: 'onglet_magie:m1:mono' },
  ]);
});
