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
const LIGNE_DE_LA_COLONNE = new RegExp(`^ *${COLONNE} TEXT[^\\n]*\\n`, 'm');
// L'index de sa clé étrangère (migration 0145) nomme la colonne : la base d'avant ne l'a pas non plus.
const LIGNE_DE_SON_INDEX = new RegExp(`^CREATE INDEX [^\\n]*\\(${COLONNE}\\)[^\\n]*\\n`, 'm');

const colonnes = (db) => db.prepare("SELECT name, type, \"notnull\" n, dflt_value d FROM pragma_table_info('maitrise_arme_part') ORDER BY cid").all();

/** Le schéma de la version 139 : celui de data/schema.sql sans la colonne ajoutée par la 0140. */
function baseAvant() {
  assert.match(SCHEMA, LIGNE_DE_LA_COLONNE, 'la colonne est écrite sur sa propre ligne de data/schema.sql');
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA.replace(LIGNE_DE_LA_COLONNE, '').replace(LIGNE_DE_SON_INDEX, ''));
  assert.ok(!colonnes(db).some((c) => c.name === COLONNE), 'la base d’avant n’a pas la colonne');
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
function poser(db, autres) {
  const part = { source_id: 'capacites/essai-don', rang: 1, capacite_id: 'capacites/essai-don', genre: 'suit', points: -1, ...autres };
  const noms = Object.keys(part);
  return db.prepare(`INSERT INTO maitrise_arme_part (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...Object.values(part));
}

test('0140 (R346 (6)) : la migration ajoute la colonne en dernier, nullable, sans défaut, et la table devient celle de data/schema.sql', () => {
  const ancienne = baseAvant();
  const avant = colonnes(ancienne).map((c) => c.name);
  ancienne.exec(MIGRATION);

  const apres = colonnes(ancienne);
  assert.deepEqual(apres.map((c) => c.name), [...avant, COLONNE], 'ajoutée en dernier, rien d’autre ne change');
  const colonne = apres.at(-1);
  assert.equal(colonne.type, 'TEXT');
  assert.equal(colonne.n, 0, 'NULL permis');
  assert.equal(colonne.d, null, 'aucune valeur par défaut : NULL = aucune exception');

  const neuve = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  neuve.exec(SCHEMA);
  assert.deepEqual(apres, colonnes(neuve), 'mêmes colonnes que la base neuve du schéma');
  const cles = (db) => db.prepare("SELECT \"from\" f, \"table\" t, \"to\" a, on_delete d FROM pragma_foreign_key_list('maitrise_arme_part') ORDER BY \"from\"").all().map((l) => ({ ...l }));
  assert.deepEqual(cles(ancienne), cles(neuve), 'mêmes clés étrangères que la base neuve');
  const sauf = cles(ancienne).find((c) => c.f === COLONNE);
  assert.ok(sauf && sauf.t === 'arme_famille' && sauf.a === 'id', 'clé étrangère vers arme_famille(id), comme arme_famille_id');
  ancienne.close();
  neuve.close();
});

test('0140 : les parts d’avant gardent leurs valeurs, la colonne est NULL ; la migration n’écrit aucune ligne', () => {
  const ancienne = baseAvant();
  poserLeDecor(ancienne);
  poser(ancienne, {});
  poser(ancienne, { rang: 2, genre: 'imposee', points: 2, arme_famille_id: 'essai-a' });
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
  assert.equal(db.prepare(`SELECT ${COLONNE} s FROM maitrise_arme_part WHERE source_id = 'capacites/essai-don'`).get().s, 'essai-b');
  assert.throws(() => poser(db, { rang: 2, [COLONNE]: 'famille-inconnue' }), /FOREIGN KEY/, 'une famille absente d’arme_famille est refusée');
  poser(db, { rang: 3 });
  assert.equal(db.prepare('SELECT count(*) n FROM maitrise_arme_part WHERE sauf_arme_famille_id IS NULL').get().n, 1, 'sans exception écrite : NULL');
  db.close();
});

test('0140 : la famille exceptée ne se pose que sur une part « suit » (CHECK)', () => {
  const db = baseNeuve();
  assert.throws(() => poser(db, { genre: 'imposee', points: 1, arme_famille_id: 'essai-a', [COLONNE]: 'essai-b' }), /CHECK/, 'jamais sur une part imposée');
  assert.throws(() => poser(db, { genre: 'choix', points: 1, [COLONNE]: 'essai-b' }), /CHECK/, 'jamais sur une part à choisir');
  // sans la famille, ces deux parts restent permises : c'est bien la colonne que le CHECK refuse
  poser(db, { rang: 2, genre: 'imposee', points: 1, arme_famille_id: 'essai-a' });
  poser(db, { rang: 3, genre: 'choix', points: 1 });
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
