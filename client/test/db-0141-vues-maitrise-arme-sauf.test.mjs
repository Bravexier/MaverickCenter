// Migration data/migrations/0141-vues-maitrise-arme-sauf.sql (décision R334 (6) : « -1 point de maîtrise de l'autre arme (sauf si c'est dague) ») : les vues SQL
// v_personnage_maitrise_part et v_personnage_maitrise_arme suivent le moteur de la fiche. Une part 'suit' dont le sauf_arme_famille_id (0140) est la famille
// suivie ne retire rien ; sans sauf, ou avec un sauf sur une autre famille, elle retire ses points. Migration de structure seule : aucune ligne n'est écrite.
// Les familles, la classe, le don et la fiche posés ci-dessous sont inventés ; v_personnage_niveau et v_personnage_don_acquis sont remplacées par des
// vues d'essai (une fiche de personnage demande une quarantaine de colonnes qui ne comptent pas ici), les deux vues éprouvées sont celles de data/schema.sql.
//   node --test test/db-0141-vues-maitrise-arme-sauf.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../../data/migrations/0141-vues-maitrise-arme-sauf.sql', import.meta.url), 'utf8');
const VUES = ['v_personnage_maitrise_part', 'v_personnage_maitrise_arme'];

const ligne = (db, sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
const vueDe = (db, nom) => db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = ?").get(nom)?.sql;

/** Une base neuve du schéma, clés étrangères coupées, avec la classe, ses deux familles, le don 'suit' (sauf = `sauf`) et une fiche qui a choisi `choisie`. */
function baseDEssai({ sauf = null, choisie }) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  for (const v of ['v_personnage_maitrise_arme', 'v_personnage_niveau', 'v_personnage_don_acquis']) db.exec(`DROP VIEW IF EXISTS ${v}`);
  db.exec(`CREATE VIEW v_personnage_niveau AS SELECT personnage_id, 1 AS niveau_classe_1, 0 AS niveau_classe_2 FROM personnage_classe WHERE rang = 1`);
  db.exec(`CREATE VIEW v_personnage_don_acquis AS SELECT pc.personnage_id, pc.rang AS classe_rang, pc.classe_id, c.id AS capacite_id
    FROM personnage_classe pc JOIN capacite c ON c.classe_id = pc.classe_id`);
  db.exec(SCHEMA.match(/^CREATE VIEW v_personnage_maitrise_arme AS\n.*?;\n/ms)[0]);
  db.exec(`INSERT INTO arme_famille (id, libelle_brut, nom, cout_libelle, ordre, origine, source_ref, maitrisable, categorie)
    VALUES ('essai-a', 'ESSAI A', 'Essai A', 'Coût', 9001, 'equipement', 'essai', 1, 'contact'),
           ('essai-b', 'ESSAI B', 'Essai B', 'Coût', 9002, 'equipement', 'essai', 1, 'contact')`);
  db.exec(`INSERT INTO classe_maitrise_arme (classe_id, rang, brut, forme, nombre, origine, source_ref)
    VALUES ('classes/essai', 1, '1 maîtrise au choix', 'au_choix', 1, 'classes', 'essai')`);
  db.exec(`INSERT INTO capacite (id, classe_id, niveau, nature, ligne, rang, nom, nom_cle, origine, source_ref)
    VALUES ('capacites/essai-don', 'classes/essai', 1, 'classe', 1, 1, 'Essai', 'essai', 'classes', 'essai')`);
  // la ligne de la classe : un point à choisir parmi les deux familles ; le don : +2 imposés sur essai-a, puis la part qui suit (−1)
  db.exec(`INSERT INTO maitrise_arme_part (source_id, rang, classe_id, classe_rang, genre, points)
      VALUES ('classes/essai#maitrise-arme:1', 1, 'classes/essai', 1, 'choix', 1);
    INSERT INTO maitrise_arme_part_famille (source_id, rang, arme_famille_id)
      VALUES ('classes/essai#maitrise-arme:1', 1, 'essai-a'), ('classes/essai#maitrise-arme:1', 1, 'essai-b');
    INSERT INTO maitrise_arme_part (source_id, rang, capacite_id, genre, points, arme_famille_id)
      VALUES ('capacites/essai-don', 1, 'capacites/essai-don', 'imposee', 2, 'essai-a');`);
  db.prepare("INSERT INTO maitrise_arme_part (source_id, rang, capacite_id, genre, points, sauf_arme_famille_id) VALUES ('capacites/essai-don', 2, 'capacites/essai-don', 'suit', -1, ?)").run(sauf);
  db.exec("INSERT INTO personnage_classe (personnage_id, rang, classe_id) VALUES ('fiche-essai', 1, 'classes/essai')");
  db.prepare("INSERT INTO personnage_maitrise_choix (personnage_id, source, rang, arme_famille_id) VALUES ('fiche-essai', 'classes/essai#maitrise-arme:1', 1, ?)").run(choisie);
  return db;
}

const points = (db) => Object.fromEntries(ligne(db, "SELECT arme_famille_id f, points p FROM v_personnage_maitrise_arme WHERE personnage_id = 'fiche-essai'").map((l) => [l.f, l.p]));

test('0141 (R334 (6)) : sans sauf, la part « suit » retire ses points à la famille choisie', () => {
  const db = baseDEssai({ choisie: 'essai-a' });
  assert.deepEqual(points(db), { 'essai-a': 2 }, '1 (le choix) + 2 (imposés) − 1 (la part qui suit)');
  db.close();
});

test('0141 (R334 (6)) : un sauf égal à la famille choisie ne retire rien', () => {
  const db = baseDEssai({ sauf: 'essai-a', choisie: 'essai-a' });
  assert.deepEqual(points(db), { 'essai-a': 3 }, '1 + 2, la part qui suit ne retire rien');
  db.close();
});

test('0141 (R334 (6)) : un sauf sur une autre famille que la choisie retire comme sans sauf', () => {
  const db = baseDEssai({ sauf: 'essai-b', choisie: 'essai-a' });
  assert.deepEqual(points(db), { 'essai-a': 2 });
  db.close();
});

test('0141 (R334 (6)) : choisie = sauf sur une famille sans autre apport : un point, jamais moins ; choisie ≠ sauf : 0, sans descendre sous 0 (R151)', () => {
  const exception = baseDEssai({ sauf: 'essai-b', choisie: 'essai-b' });
  assert.deepEqual(points(exception), { 'essai-a': 2, 'essai-b': 1 }, 'le choix compte, la part qui suit ne retire rien');
  exception.close();
  const retrait = baseDEssai({ choisie: 'essai-b' });
  assert.deepEqual(points(retrait), { 'essai-a': 2, 'essai-b': 0 }, '1 − 1 = 0');
  retrait.close();
});

test('0141 : v_personnage_maitrise_part porte sauf_arme_famille_id, en dernier, pour une part de don', () => {
  const db = baseDEssai({ sauf: 'essai-a', choisie: 'essai-a' });
  const colonnes = db.prepare("SELECT name FROM pragma_table_info('v_personnage_maitrise_part') ORDER BY cid").all().map((c) => c.name);
  assert.equal(colonnes.at(-1), 'sauf_arme_famille_id');
  assert.deepEqual(ligne(db, "SELECT genre, sauf_arme_famille_id s FROM v_personnage_maitrise_part WHERE genre = 'suit'"), [{ genre: 'suit', s: 'essai-a' }]);
  assert.deepEqual(ligne(db, "SELECT DISTINCT sauf_arme_famille_id s FROM v_personnage_maitrise_part WHERE genre <> 'suit'"), [{ s: null }], 'NULL hors d’une part « suit » (CHECK 0140)');
  db.close();
});

test('0141 : la migration recrée les deux vues telles que data/schema.sql les écrit ; v_personnage_controle, qui les lit, n’est pas recréée', () => {
  const neuve = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  neuve.exec(SCHEMA);
  const rejouee = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  rejouee.exec(SCHEMA);
  const controleAvant = vueDe(rejouee, 'v_personnage_controle');
  rejouee.exec(MIGRATION);
  for (const nom of VUES) assert.equal(vueDe(rejouee, nom), vueDe(neuve, nom), `${nom} : même définition que le schéma`);
  assert.equal(vueDe(rejouee, 'v_personnage_controle'), controleAvant);
  assert.doesNotThrow(() => rejouee.prepare('SELECT * FROM v_personnage_controle LIMIT 1').all(), 'v_personnage_controle se lit encore');
  assert.doesNotMatch(MIGRATION.replace(/--[^\n]*/g, ''), /\b(INSERT|UPDATE|DELETE)\b/i, 'structure seule');
  neuve.close();
  rejouee.close();
});
