// Migration 0170 (R366 : une information à un seul endroit ; R377 : type et alignement sont ceux de l'espèce) : `monstre_type` et `alignement` sont des vocabulaires,
// `monstre_espece` les cite (`type_id`, `alignement_id`) et ne garde l'écriture d'origine (`*_ecriture`) que si elle diffère du nom ; `monstre.nom_brut`,
// `creature_attaque_type.libelle` et `magie_id` et les CHECK de vocabulaire de `cible_degat` sont retirés. Le test joue la migration sur une structure d'avant bâtie ici
// (lignes d'essai, aucun contenu lu), puis éprouve la structure de data/schema.sql, la normalisation (la même en SQL et en JavaScript), la lecture des lots passés
// et l'API. Le contenu courant ne sert qu'à des invariants.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { adaptateurDuJournal } from '../serveur/edition.mjs';
import { lireTables } from '../serveur/notes-de-version.mjs';
import { ouvrirBase, trouverRacine } from '../src/lib/donnees.mjs';
import { COLONNES_CALCULEES, COLONNES_VIRTUELLES_SERVIES } from '../src/lib/ressources.mjs';
import { COLONNES_DE_CONTENU_RETIREES, TABLES_DE_REGLES } from '../src/lib/tables-de-la-base.mjs';
import { ecritureDAvant0170, ligneDEspeceDAujourdhui } from '../src/lib/lignes-d-avant-0170.mjs';
import { cleDeVocabulaire, colonnesDeLEcriture, estUneCleDeVocabulaire } from '../src/lib/vocabulaires-du-bestiaire.mjs';
import { baseDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0170-vocabulaires-du-bestiaire-en-tables.sql'), 'utf8');
const lignes = (db, sql, ...a) => db.prepare(sql).all(...a).map((r) => ({ ...r }));
const colonnes = (db, t) => lignes(db, `PRAGMA table_info(${t})`).map((c) => c.name);
const schema = () => { const d = new DatabaseSync(':memory:'); d.exec(SCHEMA); return d; };

const RESISTANCE = (nom, parent) => `CREATE TABLE ${nom} (${parent} TEXT NOT NULL, rang INTEGER NOT NULL, sens TEXT NOT NULL, sens_brut TEXT NOT NULL, cible_type TEXT NOT NULL,
  cible_magie_id TEXT, cible_etat_id TEXT, cible_degat TEXT REFERENCES type_degats(id) CHECK (cible_degat IN ('physique', 'frappe', 'taille', 'estoc', 'sonore')),
  cible_brut TEXT NOT NULL, extrait TEXT NOT NULL, origine TEXT NOT NULL, source_ref TEXT NOT NULL, PRIMARY KEY (${parent}, rang)) STRICT, WITHOUT ROWID`;

/** La structure d'avant la 0170, réduite à ce que la migration lit ou refait, avec des lignes d'essai. */
function baseAvant({ libelle = (t) => t } = {}) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(`CREATE TABLE type_degats (id TEXT PRIMARY KEY, magie_id TEXT) STRICT;
    INSERT INTO type_degats VALUES ('frappe', NULL), ('feu', 'magies/feu');
    CREATE TABLE monstre_espece (id TEXT PRIMARY KEY, nom TEXT NOT NULL, type_brut TEXT, alignement_brut TEXT) STRICT;
    CREATE TABLE monstre (id TEXT PRIMARY KEY, nom TEXT NOT NULL, nom_brut TEXT NOT NULL, categorie_brut TEXT NOT NULL) STRICT;
    CREATE TABLE creature_attaque_type (attaque_id TEXT NOT NULL, rang INTEGER NOT NULL, type TEXT NOT NULL CHECK (type IN ('frappe', 'feu')), libelle TEXT NOT NULL, magie_id TEXT,
      origine TEXT NOT NULL, source_ref TEXT NOT NULL, PRIMARY KEY (attaque_id, rang)) STRICT, WITHOUT ROWID;
    ${RESISTANCE('creature_capacite_resistance', 'capacite_id')};
    ${RESISTANCE('invocation_resistance', 'capacite_commune_id')};
    CREATE VIEW v_creature_resistance AS SELECT 1 AS creature_id;
    INSERT INTO monstre_espece VALUES ('e1', 'E1', 'Non-mort', 'Neutre mauvais'), ('e2', 'E2', 'Non-Mort', 'Neutre Mauvais'), ('e3', 'E3', 'Non-mort', 'Chaotique Mauvaise'),
      ('e4', 'E4', 'Bête ailée', NULL), ('e5', 'E5', NULL, NULL), ('e6', 'E6', 'Non-mort', 'Neutre mauvais');
    INSERT INTO monstre VALUES ('m1', 'Œil de la bête', 'ŒIL DE LA BÊTE', 'Boss');
    INSERT INTO creature_attaque_type VALUES ('a1', 1, 'frappe', '${libelle('frappe')}', NULL, 'bestiaire', 'x'), ('a1', 2, 'feu', '${libelle('feu')}', 'magies/feu', 'bestiaire', 'x');
    INSERT INTO creature_capacite_resistance VALUES ('c1', 1, 'resistance', 'r', 'degat', NULL, NULL, 'frappe', 'frappe', 'x', 'bestiaire', 'x');`);
  return db;
}

test('0170 : les vocabulaires (id = écriture normalisée, nom = la plus fréquente), l’écriture d’origine à part seulement si elle diffère, rien de perdu', () => {
  const db = baseAvant();
  const avant = lignes(db, 'SELECT id, type_brut, alignement_brut FROM monstre_espece ORDER BY id');
  db.exec(MIGRATION);
  assert.deepEqual(lignes(db, 'SELECT * FROM monstre_type ORDER BY id'), [{ id: 'bete-ailee', nom: 'Bête ailée' }, { id: 'non-mort', nom: 'Non-mort' }]);
  assert.deepEqual(lignes(db, 'SELECT * FROM alignement ORDER BY id').map((a) => a.id), ['chaotique-mauvaise', 'neutre-mauvais']);
  assert.equal(lignes(db, "SELECT nom FROM alignement WHERE id = 'neutre-mauvais'")[0].nom, 'Neutre mauvais', 'l’écriture la plus fréquente');
  const apres = lignes(db, `SELECT e.id, e.type_id, e.type_ecriture, e.alignement_id, e.alignement_ecriture,
    coalesce(e.type_ecriture, t.nom) AS type_brut, coalesce(e.alignement_ecriture, a.nom) AS alignement_brut
    FROM monstre_espece e LEFT JOIN monstre_type t ON t.id = e.type_id LEFT JOIN alignement a ON a.id = e.alignement_id ORDER BY e.id`);
  for (const [i, e] of apres.entries()) assert.deepEqual([e.type_brut, e.alignement_brut], [avant[i].type_brut, avant[i].alignement_brut], `${e.id} : écriture d’origine restituée`);
  const parId = Object.fromEntries(apres.map((e) => [e.id, e]));
  assert.deepEqual([parId.e1.type_ecriture, parId.e2.type_ecriture], [null, 'Non-Mort'], 'seule l’écriture qui diffère du nom est gardée');
  assert.equal(parId.e5.type_id, null);
  assert.equal(parId.e5.type_ecriture, null);
  assert.deepEqual(colonnes(db, 'monstre_espece'), ['id', 'nom', 'type_id', 'type_ecriture', 'alignement_id', 'alignement_ecriture']);
  assert.deepEqual(colonnes(db, 'monstre'), ['id', 'nom', 'categorie_brut'], 'nom_brut retirée, categorie_brut gardée');
});

test('0170 : creature_attaque_type ne garde que la clé vers type_degats ; les résistances perdent le CHECK de vocabulaire et gardent celui de l’arc', () => {
  const db = baseAvant();
  db.exec(MIGRATION);
  assert.deepEqual(colonnes(db, 'creature_attaque_type'), ['attaque_id', 'rang', 'type', 'origine', 'source_ref']);
  assert.equal(lignes(db, 'SELECT count(*) AS n FROM creature_attaque_type')[0].n, 2);
  assert.ok(!/CHECK \(type IN/.test(lignes(db, "SELECT sql FROM sqlite_master WHERE name = 'creature_attaque_type'")[0].sql));
  assert.ok(lignes(db, 'PRAGMA foreign_key_list(creature_attaque_type)').some((f) => f.from === 'type' && f.table === 'type_degats' && f.to === 'id'), 'type : clé vers type_degats');
  for (const t of ['creature_capacite_resistance', 'invocation_resistance']) {
    assert.ok(!/cible_degat IN \(/.test(lignes(db, 'SELECT sql FROM sqlite_master WHERE name = ?', t)[0].sql), `${t} : plus de CHECK de cinq valeurs`);
    const col = t === 'invocation_resistance' ? 'capacite_commune_id' : 'capacite_id';
    assert.throws(() => db.exec(`INSERT INTO ${t} (${col}, rang, sens, sens_brut, cible_type, cible_degat, cible_brut, extrait, origine, source_ref) VALUES ('z', 1, 'resistance', 'r', 'degat', NULL, 'x', 'x', 'bestiaire', 'x')`), /CHECK/, `${t} : l’arc reste gardé`);
  }
  assert.equal(lignes(db, "SELECT count(*) AS n FROM sqlite_master WHERE type = 'view' AND name = 'v_creature_resistance'")[0].n, 1);
});

test('0170 : la garde arrête la migration sur un libellé différent du type, ou une clé de vocabulaire vide', () => {
  assert.throws(() => baseAvant({ libelle: (t) => `${t} x` }).exec(MIGRATION), /CHECK/);
  const db = baseAvant();
  db.exec("UPDATE monstre_espece SET type_brut = '' WHERE id = 'e1'");
  assert.throws(() => db.exec(MIGRATION), /CHECK/);
});

test('normalisation : la clé d’une écriture est la même en SQL (la migration) et en JavaScript (cleDeVocabulaire)', () => {
  const instruction = MIGRATION.match(/UPDATE ecriture_0170 SET cle = (.*?);\n/s)[1];
  const essais = ['Non-mort', 'Non-Mort', 'Bête ailée', 'BÊTE AILÉE', 'Élémentaire', 'Œuf', 'œuvre', 'Chaotique Mauvaise', 'Neutre', 'Canon à eau', 'Çà et là', 'Dragon', 'Ûber', 'Ïo', 'Hôte', 'Épée-noire'];
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE ecriture_0170 (ecriture TEXT PRIMARY KEY, cle TEXT)');
  for (const e of essais) db.prepare('INSERT INTO ecriture_0170 (ecriture) VALUES (?)').run(e);
  db.exec(`UPDATE ecriture_0170 SET cle = ${instruction}`);
  for (const l of lignes(db, 'SELECT ecriture, cle FROM ecriture_0170')) assert.equal(cleDeVocabulaire(l.ecriture), l.cle, l.ecriture);
  assert.equal(cleDeVocabulaire('Non-Mort'), 'non-mort');
  assert.ok(estUneCleDeVocabulaire('bete-ailee'));
  assert.ok(!estUneCleDeVocabulaire('bete-d’essai') && !estUneCleDeVocabulaire('a--b') && !estUneCleDeVocabulaire('-a'));
  // un `id` de vocabulaire accepté par la table est une clé valide, et inversement
  const s = schema();
  for (const [id, ok] of [['non-mort', true], ['Non-mort', false], ['a--b', false], ['a b', false], ['x-', false]]) {
    assert.equal(estUneCleDeVocabulaire(id), ok, id);
    if (ok) s.prepare("INSERT INTO monstre_type (id, nom) VALUES (?, ?)").run(id, id); else assert.throws(() => s.prepare('INSERT INTO monstre_type (id, nom) VALUES (?, ?)').run(id, id), /CHECK/, id);
  }
  assert.throws(() => s.prepare("INSERT INTO monstre_type (id, nom) VALUES ('autre', 'non-mort')").run(), /UNIQUE/, 'nom unique');
});

test('colonnesDeLEcriture : clé, et écriture à part seulement si elle diffère du nom ; rien si vide', () => {
  const nomDe = (c) => ({ 'non-mort': 'Non-mort' })[c] ?? null;
  assert.deepEqual(colonnesDeLEcriture('type', 'Non-mort', nomDe), { type_id: 'non-mort', type_ecriture: null });
  assert.deepEqual(colonnesDeLEcriture('type', 'Non-Mort', nomDe), { type_id: 'non-mort', type_ecriture: 'Non-Mort' });
  assert.deepEqual(colonnesDeLEcriture('alignement', 'Neuf', nomDe), { alignement_id: 'neuf', alignement_ecriture: null });
  assert.deepEqual(colonnesDeLEcriture('type', '  ', nomDe), { type_id: null, type_ecriture: null });
  assert.deepEqual(colonnesDeLEcriture('type', null, nomDe), { type_id: null, type_ecriture: null });
});

test('structure de data/schema.sql : vocabulaires, clés, CHECK d’une écriture sans clé, colonnes retirées, tables rangées', () => {
  const db = schema();
  for (const t of ['monstre_type', 'alignement']) {
    assert.deepEqual(colonnes(db, t), ['id', 'nom']);
    assert.ok(TABLES_DE_REGLES.includes(t), `${t} : classée comme table de règles`);
  }
  const fk = (t) => lignes(db, `PRAGMA foreign_key_list(${t})`).map((f) => `${f.from}->${f.table}`);
  assert.ok(fk('monstre_espece').includes('type_id->monstre_type') && fk('monstre_espece').includes('alignement_id->alignement'));
  for (const c of ['type_brut', 'alignement_brut']) assert.ok(!colonnes(db, 'monstre_espece').includes(c));
  assert.ok(!colonnes(db, 'monstre').includes('nom_brut') && !colonnes(db, 'monstre').includes('categorie_brut') && colonnes(db, 'monstre').includes('categorie_ecriture'), 'categorie_brut devenue categorie_ecriture à la 0192');
  assert.ok(!colonnes(db, 'creature_attaque_type').some((c) => ['libelle', 'magie_id'].includes(c)));
  assert.throws(() => db.exec("INSERT INTO monstre_espece (id, nom, nom_cle, ordre, lettre, ep_brut, origine, source_ref, type_ecriture) VALUES ('x', 'X', 'x', 1, 'X', 'EP1', 'monstres', 'x', 'Vermine')"), /CHECK/, 'une écriture sans clé est refusée');
  assert.ok(lignes(db, "SELECT 1 FROM sqlite_master WHERE type = 'index' AND name IN ('monstre_espece_type_fk', 'monstre_espece_alignement_fk')").length === 2);
});

test('R366, R377 : registres du code (colonnes retirées, calculées, virtuelles) d’accord avec la structure', () => {
  const db = schema();
  for (const [table, cols] of Object.entries({ monstre: ['nom_brut'], monstre_espece: ['type_brut', 'alignement_brut'], creature_attaque_type: ['libelle', 'magie_id'] })) {
    for (const c of cols) {
      assert.ok(COLONNES_DE_CONTENU_RETIREES[table].includes(c), `${table}.${c} : déclarée retirée`);
      assert.ok(!colonnes(db, table).includes(c), `${table}.${c} : absente du schéma`);
    }
  }
  for (const c of ['nom_brut', 'type_brut', 'alignement_brut']) assert.ok(COLONNES_CALCULEES.monstre[c], `monstre.${c} servie calculée`);
  for (const c of ['libelle', 'magie_id']) assert.ok(COLONNES_CALCULEES.creature_attaque_type[c]);
  assert.deepEqual(Object.keys(COLONNES_VIRTUELLES_SERVIES.monstre_espece), ['type_brut', 'alignement_brut']);
});

test('l’import et l’état courant : id = clé du nom à l’import ; une écriture à part ne répète jamais le nom ; l’API sert encore type_brut et alignement_brut', () => {
  for (const t of lignes(baseDImport(), 'SELECT id, nom FROM monstre_type UNION ALL SELECT id, nom FROM alignement')) assert.equal(cleDeVocabulaire(t.nom), t.id, t.nom);
  const db = ouvrirBase({ sansExemples: false });
  const copies = lignes(db, `SELECT e.id FROM monstre_espece e LEFT JOIN monstre_type t ON t.id = e.type_id LEFT JOIN alignement a ON a.id = e.alignement_id
    WHERE e.type_ecriture IS t.nom OR e.alignement_ecriture IS a.nom`).filter((e) => lignes(db, 'SELECT type_ecriture, alignement_ecriture FROM monstre_espece WHERE id = ?', e.id)[0].type_ecriture !== null || lignes(db, 'SELECT alignement_ecriture FROM monstre_espece WHERE id = ?', e.id)[0].alignement_ecriture !== null);
  assert.deepEqual(copies, [], 'une écriture à part qui répète le nom du vocabulaire');
});

test('lots et traces d’avant la 0170 : type_brut et alignement_brut d’une espèce se lisent sur les vocabulaires, une clé nouvelle l’ajoute d’abord', () => {
  const dossier = dossierTemporaire('db-0170');
  const chemin = join(dossier, 'copie.db');
  const source = ouvrirBase({ sansExemples: false });
  source.exec(`VACUUM INTO '${chemin.replaceAll("'", "''")}'`);
  const db = new DatabaseSync(chemin);
  try {
    const t = lignes(db, 'SELECT id, nom FROM monstre_type ORDER BY id')[0];
    const ligne = ligneDEspeceDAujourdhui(db, { nom: 'X', type_brut: t.nom.toUpperCase(), alignement_brut: null });
    assert.deepEqual(ligne, { nom: 'X', type_id: t.id, type_ecriture: t.nom.toUpperCase() === t.nom ? null : t.nom.toUpperCase(), alignement_id: null, alignement_ecriture: null });
    const m = { lot_id: 'l', rang: 1, table_nom: 'monstre_espece', cle: '{"id":"e"}', operation: 'modifier', avant: '{"type_brut":null}', apres: JSON.stringify({ type_brut: t.nom }) };
    assert.deepEqual(JSON.parse(ecritureDAvant0170(db, m).apres), { type_id: t.id, type_ecriture: null });
    assert.equal(ecritureDAvant0170(db, { ...m, table_nom: 'monstre' }).apres, m.apres, 'une autre table : telle quelle');
    // une écriture nouvelle : la tête ajoute la ligne de vocabulaire, la suite modifie l'espèce
    const neuve = ecritureDAvant0170(db, { ...m, apres: '{"type_brut":"Type d essai"}' });
    assert.deepEqual([neuve.table_nom, neuve.operation, JSON.parse(neuve.apres)], ['monstre_type', 'inserer', { id: 'type-d-essai', nom: 'Type d essai' }]);
    assert.deepEqual([neuve.suite[0].table_nom, JSON.parse(neuve.suite[0].apres)], ['monstre_espece', { type_id: 'type-d-essai', type_ecriture: null }]);
    // par la chaîne du rejeu
    const rendues = adaptateurDuJournal(db).eclate({ ...m, apres: '{"alignement_brut":"Alignement d essai"}' });
    assert.deepEqual(rendues.map((r) => r.table_nom), ['alignement', 'monstre_espece']);
    // la note de version lit l'écriture d'origine
    const lu = lireTables(db, ['monstre_espece']).tables.monstre_espece;
    assert.ok(lu.length > 0 && lu.every((e) => 'type_brut' in e && 'alignement_brut' in e && !('type_id' in e)));
  } finally {
    db.close();
  }
});
