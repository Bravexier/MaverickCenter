// Migration data/migrations/0140-maitrise-arme-sauf-famille.sql (décision R346 (6) : « -1 point de maîtrise de l'autre arme (sauf si c'est dague) ») :
// la colonne maitrise_arme_part.sauf_arme_famille_id, la famille pour laquelle une part 'suit' ne retire rien. Migration de structure seule : aucune ligne
// n'est écrite (la famille exceptée vient du lecteur lib/maitrise-arme.mjs, posée par le service ou un lot du site de dev). Le test rejoue la migration sur
// une base de la version précédente (le schéma d'où la colonne est retirée), sans figer aucune valeur modifiable : les familles et les dons posés sont inventés.
//   node --test test/db-0140-maitrise-arme-sauf-famille.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0140-maitrise-arme-sauf-famille.sql', import.meta.url), 'utf8');
const COLONNE = 'sauf_arme_famille_id';

const colonnes = (db) => db.prepare("SELECT name, type, \"notnull\" n, dflt_value d FROM pragma_table_info('maitrise_arme_part') ORDER BY cid").all();

/**
 * La table de la version 139 (maitrise_arme_part avant la colonne de la 0140, clé source_id : la 0167 l'a refaite depuis), seule avec arme_famille : la
 * migration est un ALTER TABLE, elle se rejoue sur cette structure-là (data/schema.sql a bougé depuis).
 */
function baseAvant() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(`CREATE TABLE arme_famille (id TEXT PRIMARY KEY) STRICT;
    CREATE TABLE maitrise_arme_part (
      source_id TEXT NOT NULL, rang INTEGER NOT NULL, capacite_id TEXT, classe_id TEXT, classe_rang INTEGER,
      genre TEXT NOT NULL CHECK (genre IN ('imposee', 'choix', 'suit')), points INTEGER NOT NULL, arme_famille_id TEXT REFERENCES arme_famille(id), limite_famille INTEGER,
      PRIMARY KEY (source_id, rang)
    ) STRICT, WITHOUT ROWID;
    INSERT INTO arme_famille (id) VALUES ('essai-a'), ('essai-b');`);
  return db;
}

/** Une base neuve du schéma, clés étrangères coupées le temps de poser le décor (familles et dons inventés), puis rétablies. */
function baseNeuve() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  poserLeDecor(db);
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

function poserLeDecor(db) {
  db.exec(`INSERT INTO arme_famille (id, libelle_brut, nom, cout_libelle, ordre, origine, source_ref, maitrisable, categorie)
    VALUES ('essai-a', 'ESSAI A', 'Essai A', 'Coût', 9001, 'equipement', 'essai', 1, 'contact'),
           ('essai-b', 'ESSAI B', 'Essai B', 'Coût', 9002, 'equipement', 'essai', 1, 'contact')`);
  db.exec(`INSERT INTO capacite (id, classe_id, niveau, nature, ligne, rang, nom, nom_cle, origine, source_ref)
    VALUES ('capacites/essai-don', 'classes/essai', 1, 'classe', 1, 1, 'Essai', 'essai', 'classes', 'essai')`);
}

/** Insère une part du don d'essai ; `autres` complète ou remplace les colonnes. */
function poser(db, autres, { ancienne = false } = {}) {
  // 0167 : la part a un `id` (attribué ici) et plus de source_id ; la base d'avant (baseAvant) a encore source_id
  const part = ancienne
    ? { source_id: 'capacites/essai-don', rang: 1, capacite_id: 'capacites/essai-don', genre: 'suit', points: -1, ...autres }
    : { id: db.prepare('SELECT coalesce(max(id), 0) + 1 AS n FROM maitrise_arme_part').get().n, rang: 1, capacite_id: 'capacites/essai-don', genre: 'suit', points: -1, ...autres };
  const noms = Object.keys(part);
  return db.prepare(`INSERT INTO maitrise_arme_part (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...Object.values(part));
}

test('0140 (R346 (6)) : la migration ajoute la colonne en dernier, nullable, sans défaut, avec sa clé étrangère et son CHECK', () => {
  const ancienne = baseAvant();
  const avant = colonnes(ancienne).map((c) => c.name);
  ancienne.exec(MIGRATION);

  const apres = colonnes(ancienne);
  assert.deepEqual(apres.map((c) => c.name), [...avant, COLONNE], 'ajoutée en dernier, rien d’autre ne change');
  const colonne = apres.at(-1);
  assert.equal(colonne.type, 'TEXT');
  assert.equal(colonne.n, 0, 'NULL permis');
  assert.equal(colonne.d, null, 'aucune valeur par défaut : NULL = aucune exception');
  const cles = ancienne.prepare("SELECT \"from\" f, \"table\" t, \"to\" a FROM pragma_foreign_key_list('maitrise_arme_part') ORDER BY \"from\"").all().map((l) => ({ ...l }));
  const sauf = cles.find((c) => c.f === COLONNE);
  assert.ok(sauf && sauf.t === 'arme_famille' && sauf.a === 'id', 'clé étrangère vers arme_famille(id), comme arme_famille_id');
  ancienne.exec('PRAGMA foreign_keys = ON');
  assert.throws(() => poser(ancienne, { genre: 'imposee', points: 1, arme_famille_id: 'essai-a', [COLONNE]: 'essai-b' }, { ancienne: true }), /CHECK/, 'jamais sur une part imposée');
  // la table de data/schema.sql garde la colonne (la 0167 a refait la table : elle n'y est plus en dernier)
  const neuve = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  neuve.exec(SCHEMA);
  assert.ok(colonnes(neuve).some((c) => c.name === COLONNE && c.type === 'TEXT' && c.n === 0 && c.d === null), 'la table courante garde la colonne, nullable, sans défaut');
  ancienne.close();
  neuve.close();
});

test('0140 : les parts d’avant gardent leurs valeurs, la colonne est NULL ; la migration n’écrit aucune ligne', () => {
  const ancienne = baseAvant();
  poser(ancienne, {}, { ancienne: true });
  poser(ancienne, { rang: 2, genre: 'imposee', points: 2, arme_famille_id: 'essai-a' }, { ancienne: true });
  const lignesAvant = ancienne.prepare('SELECT * FROM maitrise_arme_part ORDER BY rang').all().map((l) => ({ ...l }));
  ancienne.exec(MIGRATION);
  const lignesApres = ancienne.prepare('SELECT * FROM maitrise_arme_part ORDER BY rang').all().map((l) => ({ ...l }));
  assert.deepEqual(lignesApres, lignesAvant.map((l) => ({ ...l, [COLONNE]: null })));
  assert.deepEqual(ancienne.prepare("SELECT * FROM pragma_foreign_key_check('maitrise_arme_part')").all(), []);
  ancienne.close();
});

test('0140 : une part « suit » peut porter la famille exceptée ; une famille inconnue est refusée (clé étrangère)', () => {
  const db = baseNeuve();
  poser(db, { [COLONNE]: 'essai-b' });
  assert.equal(db.prepare(`SELECT ${COLONNE} s FROM maitrise_arme_part WHERE capacite_id = 'capacites/essai-don'`).get().s, 'essai-b');
  assert.throws(() => poser(db, { rang: 2, [COLONNE]: 'famille-inconnue' }), /FOREIGN KEY/, 'une famille absente d’arme_famille est refusée');
  poser(db, { rang: 3 });
  assert.equal(db.prepare('SELECT count(*) n FROM maitrise_arme_part WHERE sauf_arme_famille_id IS NULL').get().n, 1, 'sans exception écrite : NULL');
  db.close();
});

test('0140 : la famille exceptée ne se pose que sur une part « suit » (CHECK)', () => {
  const db = baseNeuve();
  assert.throws(() => poser(db, { genre: 'imposee', points: 1, arme_famille_id: 'essai-a', [COLONNE]: 'essai-b' }), /CHECK/, 'jamais sur une part imposée');
  assert.throws(() => poser(db, { genre: 'choix', points: 1, choix_base: 'toutes', [COLONNE]: 'essai-b' }), /CHECK/, 'jamais sur une part à choisir');
  // sans la famille, ces deux parts restent permises : c'est bien la colonne que le CHECK refuse
  poser(db, { rang: 2, genre: 'imposee', points: 1, arme_famille_id: 'essai-a' });
  poser(db, { rang: 3, genre: 'choix', points: 1, choix_base: 'toutes' });
  assert.throws(() => db.prepare("UPDATE maitrise_arme_part SET sauf_arme_famille_id = 'essai-b' WHERE rang = 2").run(), /CHECK/, 'ni par une modification');
  db.close();
});

test('0140 : les vues qui lisent maitrise_arme_part se créent et se lisent avec la colonne ajoutée', () => {
  const db = baseNeuve();
  const vues = db.prepare("SELECT name FROM sqlite_master WHERE type = 'view' AND sql LIKE '%maitrise_arme_part%' ORDER BY name").all().map((v) => v.name);
  assert.ok(vues.includes('v_personnage_maitrise_part') && vues.includes('v_personnage_maitrise_arme'), 'les vues de maîtrise lisent la table');
  for (const nom of vues) assert.doesNotThrow(() => db.prepare(`SELECT * FROM ${nom} LIMIT 1`).all(), `${nom} se lit`);
  db.close();
});
