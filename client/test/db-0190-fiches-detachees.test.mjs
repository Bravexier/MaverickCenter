// Migration 0190 (R313 (2), E8) : la fiche détachée (compte effacé) : nature 'detachee', sans propriétaire, distincte d'un prétiré.
//   node --test test/db-0190-fiches-detachees.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { appliquerLa0197, appliquerLa0200, appliquerLa0206, remettreLeBouclierDAvant0197, remettreLesFichesDAvant0200 } from './aide-migration-rejouee.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0190-fiches-detachees.sql', import.meta.url), 'utf8');
/** Postérieure : défaite dans la base d'avant, rejouée avant de comparer au schéma courant (R478, R479). */
const MIGRATION_0196 = readFileSync(new URL('../../data/migrations/0196-fiche-dieux-et-biographie.sql', import.meta.url), 'utf8');

/** Le schéma tel qu'il était avant la 0190 : le schéma courant dont `personnage`, les déclencheurs et les vues sont remis dans leur forme de la 0188. */
function baseAvant() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  remettreLesFichesDAvant0200(db);
  remettreLeBouclierDAvant0197(db);
  db.exec('PRAGMA foreign_keys = OFF');
  const vues = db.prepare("SELECT name, sql FROM sqlite_master WHERE type='view' AND sql LIKE '%personnage%' ORDER BY rowid").all();
  for (const v of [...vues].reverse()) db.exec(`DROP VIEW ${v.name}`);
  const gardes = db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND tbl_name='groupe_membre' AND name LIKE 'groupe_membre_fiche_d_un_autre%'").all();
  for (const g of db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='groupe_membre'").all()) db.exec(`DROP TRIGGER ${g.name}`); // 0188 et 0193 (qui lit personnage)
  db.exec(`DROP TABLE personnage_biographie_image; DROP TABLE personnage_dieu;
    ALTER TABLE personnage DROP COLUMN biographie; ALTER TABLE personnage ADD COLUMN dieu_choisi_id TEXT REFERENCES dieu(id)`);
  const t = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='personnage'").get().sql;
  const ancien = t.replace("'joueur', 'pretire', 'detachee'", "'joueur', 'pretire'")
    .replace("CHECK ((nature = 'joueur') = (proprietaire_id IS NOT NULL))", "CHECK ((nature = 'pretire') = (proprietaire_id IS NULL))")
    .replace("CHECK (nature <> 'pretire' OR visibilite = 'tous')", "CHECK (nature = 'joueur' OR visibilite = 'tous')");
  assert.notEqual(ancien, t);
  db.exec(`ALTER TABLE personnage RENAME TO personnage__nouveau`);
  db.exec(ancien);
  db.exec('DROP TABLE personnage__nouveau');
  for (const g of gardes) db.exec(g.sql.replaceAll("p.nature <> 'pretire'", "p.nature = 'joueur'"));
  for (const v of vues) db.exec(v.sql);
  return db;
}

const COLONNES = (db) => db.prepare('PRAGMA table_info(personnage)').all();
function poser(db, id, { nature, proprietaire = null, visibilite = 'tous' }) {
  const obligatoires = COLONNES(db).filter((c) => c.notnull && c.dflt_value === null && c.pk === 0).map((c) => c.name);
  const valeurs = {
    nature, proprietaire_id: proprietaire, visibilite, nom: `Fiche ${id}`, mode_classe: 'mono', xp: 0,
    alignement_loyal: 0, alignement_chaotique: 0, alignement_bon: 0, alignement_mauvais: 0,
    bourse_pp: 0, bourse_ro: 0, bourse_rf: 0, ambidextrie: 0,
    cree_le: '2026-01-01T00:00:00Z', modifie_le: '2026-01-01T00:00:00Z',
  };
  for (const c of obligatoires) if (!(c in valeurs) && c !== 'id') throw new Error(`colonne obligatoire inconnue du test : ${c}`);
  const noms = ['id', ...Object.keys(valeurs)];
  db.prepare(`INSERT INTO personnage (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(id, ...Object.values(valeurs));
}
const utilisateur = (db, id, niveau) => db.prepare(`INSERT INTO utilisateur (id, discord_id, nom_affichage, cree_le, niveau, avatar_url, derniere_connexion_le)
  VALUES (?, ?, ?, '2026-01-01T00:00:00Z', ?, 'https://cdn.discordapp.com/a.png', '2026-01-01T00:00:00Z')`).run(id, String(id.length) + id.charCodeAt(2), id, niveau);

test('0190 (R313 (2)) : les contraintes de personnage distinguent joueur, prétiré et fiche détachée', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('PRAGMA foreign_keys = OFF');
  poser(db, 'p-det', { nature: 'detachee' });
  poser(db, 'p-det-privee', { nature: 'detachee', visibilite: 'privee' });
  poser(db, 'p-pre', { nature: 'pretire' });
  poser(db, 'p-joueur', { nature: 'joueur', proprietaire: 'u-a', visibilite: 'privee' });
  assert.throws(() => poser(db, 'x1', { nature: 'joueur' }), /CHECK/);
  assert.throws(() => poser(db, 'x2', { nature: 'detachee', proprietaire: 'u-a' }), /CHECK/);
  assert.throws(() => poser(db, 'x3', { nature: 'pretire', proprietaire: 'u-a' }), /CHECK/);
  assert.throws(() => poser(db, 'x4', { nature: 'pretire', visibilite: 'mj' }), /CHECK/);
  assert.throws(() => poser(db, 'x5', { nature: 'inconnue' }), /CHECK/);
});

test('0190 : une fiche détachée ne s’inscrit pas dans un groupe, un prétiré et sa propre fiche oui', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('PRAGMA foreign_keys = OFF');
  poser(db, 'p-det', { nature: 'detachee' });
  poser(db, 'p-pre', { nature: 'pretire' });
  poser(db, 'p-a', { nature: 'joueur', proprietaire: 'u-a' });
  const inserer = (u, p) => db.prepare("INSERT INTO groupe_membre (groupe_id, utilisateur_id, role, personnage_id, rejoint_le) VALUES ('g', ?, 'joueur', ?, '2026-01-01T00:00:00Z')").run(u, p);
  assert.throws(() => inserer('u-a', 'p-det'), /groupe_membre/);
  assert.throws(() => inserer('u-b', 'p-a'), /groupe_membre/);
  inserer('u-a', 'p-a');
  inserer('u-c', 'p-pre');
  assert.throws(() => db.prepare("UPDATE groupe_membre SET personnage_id = 'p-det' WHERE utilisateur_id = 'u-c'").run(), /groupe_membre/);
});

test('0190 : la migration reconstruit personnage sans perdre de ligne et donne le schéma courant', () => {
  const avant = baseAvant();
  avant.exec('PRAGMA foreign_keys = OFF');
  assert.throws(() => poser(avant, 'x', { nature: 'detachee' }), /CHECK/);
  utilisateur(avant, 'u-a', 'joueur');
  poser(avant, 'p-pre', { nature: 'pretire' });
  poser(avant, 'p-a', { nature: 'joueur', proprietaire: 'u-a', visibilite: 'privee' });
  const lignes = avant.prepare('SELECT * FROM personnage ORDER BY id').all();
  const vuesAvant = avant.prepare("SELECT name FROM sqlite_master WHERE type='view' ORDER BY name").all();
  avant.exec(MIGRATION);
  assert.deepEqual(avant.prepare('SELECT * FROM personnage ORDER BY id').all(), lignes);
  avant.exec(MIGRATION_0196);
  poser(avant, 'p-det', { nature: 'detachee', visibilite: 'privee' });
  assert.deepEqual(avant.prepare("SELECT name FROM sqlite_master WHERE type='view' ORDER BY name").all(), vuesAvant);
  assert.equal(avant.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='index' AND name = 'personnage_proprietaire'").get().n, 1);
  appliquerLa0197(avant);
  appliquerLa0200(avant);
  appliquerLa0206(avant);
  // Mêmes colonnes dans le même ordre, mêmes déclencheurs et mêmes vues que le schéma.
  const courant = new DatabaseSync(':memory:');
  courant.exec(SCHEMA);
  const forme = (db) => ({
    colonnes: db.prepare('PRAGMA table_info(personnage)').all(),
    objets: db.prepare("SELECT type, name, sql FROM sqlite_master WHERE type IN ('view', 'trigger') AND name NOT LIKE 'groupe_membre_partage_retire%' ORDER BY type, name").all(), // sans les déclencheurs de la 0193, postérieure
  });
  assert.deepEqual(forme(avant), forme(courant));
  assert.deepEqual(avant.prepare('PRAGMA foreign_key_check').all(), []);
});

test('0190 : v_personnage_visible garde la fiche détachée : visibilité « tous », « mj », ou les Créateurs seuls si privée', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec('PRAGMA foreign_keys = OFF');
  for (const [id, niveau] of [['u-j', 'joueur'], ['u-m', 'mj'], ['u-c', 'createur']]) utilisateur(db, id, niveau);
  poser(db, 'd-priv', { nature: 'detachee', visibilite: 'privee' });
  poser(db, 'd-mj', { nature: 'detachee', visibilite: 'mj' });
  poser(db, 'd-tous', { nature: 'detachee', visibilite: 'tous' });
  const qui = (id) => db.prepare(`SELECT DISTINCT utilisateur_id AS u FROM v_personnage_visible WHERE personnage_id = ? ORDER BY 1`).all(id).map((r) => r.u);
  assert.deepEqual(qui('d-priv'), ['u-c']);
  assert.deepEqual(qui('d-mj'), ['u-c', 'u-m']);
  assert.deepEqual(qui('d-tous'), ['u-c', 'u-j', 'u-m']);
});
