// Migration data/migrations/0137-type-et-synonymes-sur-l-element.sql (chantier 4 des mots-clés, lot 2 : docs/chantier-type-et-synonymes.md, §1, §2 et §6) : le
// type d'un mot-clé est sa colonne `mot_cle.categorie_id` (obligatoire, ON DELETE RESTRICT) et ses synonymes sont tenus par son ÉLÉMENT (table `synonyme` :
// page_id, sort_id ou repere_id, exactement un ; vue `v_mot_cle_synonyme`). Les tables mot_cle_categorie et mot_cle_synonyme n'existent plus.
// Le test lit la structure sur une base neuve du schéma, les contraintes et la lecture sur des bases d'essai aux noms inventés, et rejoue la migration sur trois
// contenus : une base fabriquée à la structure 136 (toujours, CI comprise), la copie du dépôt à la structure 136 (lue dans l'historique git : le parent du
// commit qui ajoute la migration, sinon HEAD) et la copie ancrée var/ancree/contenu-ancre.db (hors dépôt ; ramenée à la structure 136 par les migrations 0135 et
// 0136 si elle est plus ancienne). Pour chaque mot-clé, l'objet lu avant et après est le même, champ par champ ; chaque synonyme garde son id, son écriture, sa
// clé et son ordre : aucune valeur n'est perdue. Les deux derniers sautent, en disant pourquoi, quand leur source manque (historique superficiel de la CI,
// fichier non fabriqué) ou n'a pas un type par mot-clé (copie du dépôt restée à l'ancien état : la garde de la migration l'arrêterait) ; la base fabriquée couvre
// alors chaque cas, gardes comprises.
//   node --test test/db-0137-type-et-synonymes.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { categoriesDesMotsCles, elementDuSynonyme, lireUnMotCle, motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';
import { poserUnMotCle } from './aide-mots-cles.mjs';
import { testRetireAvecLesMixtes } from './aide-sortie-du-contenu.mjs';

const testDeLaMixte = testRetireAvecLesMixtes(import.meta.url);

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const NOM_DE_LA_MIGRATION = '0137-type-et-synonymes-sur-l-element.sql';
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const lireMigration = (nom) => readFileSync(join(RACINE, 'data', 'migrations', nom), 'utf8');
/** Les migrations mixtes (0136, 0137) sortent du dépôt avec les mixtes : seuls les tests déclarés dans RETIRES_AVEC_LES_MIXTES les lisent. */
const migration = () => lireMigration(NOM_DE_LA_MIGRATION);
const MIGRATION_0135 = lireMigration('0135-reperes.sql');
const migration0136 = () => lireMigration('0136-retrait-des-colonnes-du-mot-cle.sql');
const ANCREE = join(RACINE, 'var', 'ancree', 'contenu-ancre.db');
const VUE_DES_SYNONYMES = ['id', 'mot_cle_id', 'libelle', 'libelle_cle', 'ordre'];

const sansCommentaires = (sql) => sql.replace(/(^|\s)--[^\n]*/g, '$1'); // un « -- » collé à un caractère est dans un motif GLOB ('*--*'), pas un commentaire
const colonnesDe = (db, table) => db.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`).all().map((c) => c.name);
const tablesDe = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name);
const objet = (db, nom) => db.prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(nom) !== undefined;
/** Le SQL de la vue `v_mot_cle`, tel que la migration la refait (la structure 136 la porte à l'identique). */
const vueDuMotCle = () => /CREATE VIEW v_mot_cle AS[^;]*;/.exec(migration())[0];

/** Une base neuve du schéma, sans clés étrangères (les noms posés sont inventés). */
function baseNeuve() {
  const essai = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  essai.exec(SCHEMA);
  return essai;
}

/** Une catégorie d'essai (id et libellé donnés). */
const poserUneCategorie = (db, id, libelle) => db.prepare('INSERT INTO categorie_mot_cle (id, libelle, libelle_cle) VALUES (?, ?, ?)').run(id, libelle, normalize(libelle));
const poserUnePage = (db, { slug, titre, motCle = null }) => db.prepare(`INSERT INTO page (id, type, slug, titre, titre_cle, corps_md, statut, origine, mot_cle_id)
  VALUES (?, 'guide', ?, ?, ?, '', 'draft', 'docs', ?)`).run(`guide/${slug}`, slug, titre, normalize(titre), motCle);
const poserUnSort = (db, { cle, nom, motCle = null }) => db.prepare(`INSERT INTO sort (id, magie_id, nom, nom_cle, niveau, ordre, type_brut, ic_direct, imparable,
  inesquivable, cout_brut, cout_chakra, portee_brut, portee_nature, zone_brut, zone_forme, origine, source_ref, mot_cle_id)
  VALUES (?, 'magies/magie-d-essai', ?, ?, 1, (SELECT count(*) + 1 FROM sort), 'Attaque', 0, 0, 0, '3', 3, 'Vue', 'vue', '1', 'unique', 'magies', 'essai', ?)`)
  .run(`magies/magie-d-essai#sort:${cle}`, nom, normalize(nom), motCle);
const poserUnSynonyme = (db, element, { id, libelle, ordre = 0 }) => db.prepare(`INSERT INTO synonyme (id, ${Object.keys(element)[0]}, libelle, libelle_cle, ordre)
  VALUES (?, ?, ?, ?, ?)`).run(id, Object.values(element)[0], libelle, normalize(libelle), ordre);

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// La structure et les contraintes, sur une base neuve du schéma.

test('0137 : mot_cle gagne categorie_id (en dernier) ; mot_cle_categorie et mot_cle_synonyme disparaissent ; synonyme et v_mot_cle_synonyme apparaissent', () => {
  const essai = baseNeuve();
  assert.deepEqual(colonnesDe(essai, 'mot_cle'), ['id', 'cle', 'verrou', 'monnaie_id', 'categorie_id']);
  assert.deepEqual(colonnesDe(essai, 'synonyme'), ['id', 'page_id', 'sort_id', 'repere_id', 'libelle', 'libelle_cle', 'ordre']);
  assert.deepEqual(colonnesDe(essai, 'v_mot_cle_synonyme'), VUE_DES_SYNONYMES);
  for (const nom of ['mot_cle_categorie', 'mot_cle_synonyme', 'mot_cle_categorie_categorie', 'mot_cle_synonyme_mot_cle']) assert.ok(!objet(essai, nom), `${nom} : retiré`);
  for (const nom of ['synonyme_page', 'synonyme_sort', 'synonyme_repere', 'mot_cle_par_categorie']) assert.ok(objet(essai, nom), `${nom} : un index`);
  assert.ok(objet(essai, 'v_mot_cle'), 'la vue v_mot_cle reste');
  const typeDeCategorie = essai.prepare("SELECT \"notnull\" AS obligatoire FROM pragma_table_info('mot_cle') WHERE name = 'categorie_id'").get();
  assert.equal(typeDeCategorie.obligatoire, 1, 'le type est obligatoire');
  const cle = essai.prepare("SELECT \"table\", on_delete FROM pragma_foreign_key_list('mot_cle') WHERE \"from\" = 'categorie_id'").get();
  assert.deepEqual({ ...cle }, { table: 'categorie_mot_cle', on_delete: 'RESTRICT' });
  essai.close();
});

testDeLaMixte('0137 : la migration ne gère ni transaction ni PRAGMA, retire et refait v_mot_cle, garde avant d’écrire, et ne réécrit pas mot_cle par DROP COLUMN', () => {
  const sql = sansCommentaires(migration());
  assert.doesNotMatch(sql, /\b(BEGIN|COMMIT|ROLLBACK|PRAGMA)\b/i);
  assert.match(sql, /^DROP VIEW v_mot_cle;/m, 'la vue part avant que la table ne soit refaite');
  assert.doesNotMatch(sql, /DROP\s+COLUMN/i, 'la table est refaite (SQLite ancien : « error in table mot_cle after drop column »)');
  assert.match(sql, /CREATE TEMP TABLE garde_0137 [^;]*CHECK \(lignes = attendu\)/, 'la garde du motif de la 0122 : une requête qui échoue si la condition manque');
  assert.ok(sql.indexOf('garde_0137') < sql.indexOf('CREATE TABLE synonyme'), 'les gardes précèdent toute écriture');
});

test('0137 : un synonyme a exactement un élément (CHECK) ; l’écriture est unique pour tous les éléments (UNIQUE) ; la cascade suit l’élément ; RESTRICT sur le type', () => {
  const essai = baseNeuve();
  poserUneCategorie(essai, 1, 'Essai un');
  poserUneCategorie(essai, 2, 'Essai deux');
  const a = poserUnMotCle(essai, { libelle: 'Essai a', categorie_id: 1 });
  const b = poserUnMotCle(essai, { libelle: 'Essai b', categorie_id: 2 });
  poserUnePage(essai, { slug: 'essai-p', titre: 'Essai p' });
  poserUnSort(essai, { cle: 'essai-s', nom: 'Essai s' });
  const inserer = (valeurs) => essai.prepare(`INSERT INTO synonyme (id, page_id, sort_id, repere_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, ?, ?, 0)`)
    .run(valeurs.id, valeurs.page ?? null, valeurs.sort ?? null, valeurs.repere ?? null, String(valeurs.id), `essai-${valeurs.cle ?? valeurs.id}`);
  assert.throws(() => inserer({ id: 1 }), /CHECK/, 'aucun élément');
  assert.throws(() => inserer({ id: 2, page: 'guide/essai-p', sort: 'magies/magie-d-essai#sort:essai-s' }), /CHECK/, 'deux éléments');
  assert.throws(() => inserer({ id: 3, page: 'guide/essai-p', repere: a }), /CHECK/, 'une page et un repère');
  assert.throws(() => inserer({ id: 4, page: 'guide/essai-p', sort: 'magies/magie-d-essai#sort:essai-s', repere: a }), /CHECK/, 'trois éléments');
  inserer({ id: 10, page: 'guide/essai-p', cle: 'un' });
  inserer({ id: 11, sort: 'magies/magie-d-essai#sort:essai-s', cle: 'deux' });
  inserer({ id: 12, repere: a, cle: 'trois' });
  assert.throws(() => inserer({ id: 13, repere: b, cle: 'un' }), /UNIQUE/, 'l’écriture normalisée est unique, d’un élément à l’autre (R233 (4))');
  assert.throws(() => inserer({ id: 14, sort: 'magies/magie-d-essai#sort:essai-s', cle: 'trois' }), /UNIQUE/);
  assert.throws(() => inserer({ id: 0, repere: b }), /CHECK/, 'l’id est au moins 1');
  assert.throws(() => essai.prepare("UPDATE synonyme SET libelle = '' WHERE id = 10").run(), /CHECK/, 'un libellé vide');
  assert.throws(() => essai.prepare("UPDATE synonyme SET ordre = -1 WHERE id = 10").run(), /CHECK/, 'un ordre négatif');

  essai.exec('PRAGMA foreign_keys = ON');
  assert.throws(() => essai.prepare('DELETE FROM categorie_mot_cle WHERE id = 1').run(), /FOREIGN KEY/, 'RESTRICT : une catégorie qui range un mot-clé ne se supprime pas');
  assert.throws(() => essai.prepare('INSERT INTO mot_cle (id, cle, categorie_id) VALUES (9999, ?, 99)').run('essai-sans-type'), /FOREIGN KEY/, 'le type est une catégorie qui existe');
  assert.throws(() => essai.prepare('INSERT INTO mot_cle (id, cle) VALUES (9998, ?)').run('essai-sans-categorie'), /NOT NULL/, 'le type est obligatoire');
  essai.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(a);
  assert.deepEqual(essai.prepare('SELECT id FROM synonyme ORDER BY id').all().map((s) => s.id), [10, 11], 'le repère retiré emporte son synonyme (CASCADE)');
  essai.prepare("DELETE FROM sort WHERE id = 'magies/magie-d-essai#sort:essai-s'").run();
  essai.prepare("DELETE FROM page WHERE id = 'guide/essai-p'").run();
  assert.equal(essai.prepare('SELECT count(*) AS n FROM synonyme').get().n, 0, 'la page et le sort retirés emportent les leurs');
  essai.close();
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// La lecture : l'objet d'un mot-clé garde sa forme ; la vue et elementDuSynonyme disent comme lui.

test('0137 : motsClesDeLaBase lit type et synonymes (un type en tableau d’un élément, synonymes dans l’ordre), la vue dit pareil, elementDuSynonyme suit page > sort > repère', () => {
  const essai = baseNeuve();
  poserUneCategorie(essai, 1, 'Essai un');
  poserUneCategorie(essai, 2, 'Essai deux');
  const surPage = 9101;
  const surSort = 9102;
  const surRepere = poserUnMotCle(essai, { libelle: 'Essai de repère', categorie_id: 2 });
  const sansElement = 9103;
  const double = 9104;
  for (const [id, cle, categorie] of [[surPage, 'essai-de-page', 1], [surSort, 'essai-de-sort', 2], [sansElement, 'essai-sans-element', 1], [double, 'essai-double', 2]]) {
    essai.prepare('INSERT INTO mot_cle (id, cle, categorie_id) VALUES (?, ?, ?)').run(id, cle, categorie);
  }
  poserUnePage(essai, { slug: 'essai-de-page', titre: 'Essai de page', motCle: surPage });
  poserUnSort(essai, { cle: 'essai-de-sort', nom: 'Essai de sort', motCle: surSort });
  poserUnePage(essai, { slug: 'essai-double', titre: 'Essai double', motCle: double });
  poserUnSort(essai, { cle: 'essai-double', nom: 'Essai double', motCle: double });
  poserUnSynonyme(essai, { page_id: 'guide/essai-de-page' }, { id: 31, libelle: 'Essai p2', ordre: 1 });
  poserUnSynonyme(essai, { page_id: 'guide/essai-de-page' }, { id: 32, libelle: 'Essai p1', ordre: 0 });
  poserUnSynonyme(essai, { sort_id: 'magies/magie-d-essai#sort:essai-de-sort' }, { id: 33, libelle: 'Essai s1' });
  poserUnSynonyme(essai, { repere_id: surRepere }, { id: 34, libelle: 'Essai r1', ordre: 5 });

  const vocabulaire = new Map(motsClesDeLaBase(essai).map((m) => [m.id, m]));
  assert.deepEqual(vocabulaire.get(surPage).synonymes, ['Essai p1', 'Essai p2'], 'dans l’ordre (puis l’id), pas dans celui des ids');
  assert.deepEqual(vocabulaire.get(surSort).synonymes, ['Essai s1']);
  assert.deepEqual(vocabulaire.get(surRepere).synonymes, ['Essai r1']);
  assert.deepEqual(vocabulaire.get(sansElement).synonymes, []);
  assert.deepEqual([surPage, surSort, surRepere, sansElement, double].map((id) => vocabulaire.get(id).categories), [[1], [2], [2], [1], [2]], 'le type : un tableau d’un élément');
  assert.deepEqual(Object.keys(vocabulaire.get(surPage)), ['id', 'libelle', 'cle', 'description', 'couleur', 'url', 'monnaie_id', 'icone', 'verrou', 'synonymes', 'categories',
    'anciennes_cles', 'parent', 'element'], 'l’objet garde sa forme');

  const vue = essai.prepare('SELECT * FROM v_mot_cle_synonyme ORDER BY mot_cle_id, ordre, id').all().map((l) => [l.mot_cle_id, l.libelle]);
  assert.deepEqual(vue, [[surRepere, 'Essai r1'], [surPage, 'Essai p1'], [surPage, 'Essai p2'], [surSort, 'Essai s1']], 'la vue rend à chaque synonyme le mot-clé de son élément');

  assert.deepEqual(elementDuSynonyme(essai, surPage), { page_id: 'guide/essai-de-page', sort_id: null, repere_id: null });
  assert.deepEqual(elementDuSynonyme(essai, surSort), { page_id: null, sort_id: 'magies/magie-d-essai#sort:essai-de-sort', repere_id: null });
  assert.deepEqual(elementDuSynonyme(essai, surRepere), { page_id: null, sort_id: null, repere_id: surRepere });
  assert.deepEqual(elementDuSynonyme(essai, double), { page_id: 'guide/essai-double', sort_id: null, repere_id: null }, 'la page l’emporte sur le sort');
  assert.equal(elementDuSynonyme(essai, sansElement), null, 'sans élément, nulle part où écrire');
  assert.equal(elementDuSynonyme(essai, 99999), null, 'un mot-clé absent');

  const comptes = new Map(categoriesDesMotsCles(essai).map((c) => [c.id, c.mots_cles]));
  assert.deepEqual([comptes.get(1), comptes.get(2)], [2, 3], 'les mots-clés de chaque catégorie, comptés par mot_cle.categorie_id');
  assert.equal(lireUnMotCle(essai, surPage).libelle, 'Essai de page');
  essai.close();
});

test('0137 : poserUnMotCle prend un type (celui qu’on donne, sinon une catégorie de la base, sinon une catégorie d’essai créée)', () => {
  const vide = baseNeuve();
  assert.equal(vide.prepare('SELECT count(*) AS n FROM categorie_mot_cle').get().n, 0);
  const premier = poserUnMotCle(vide, { libelle: 'Essai sans catégorie' });
  assert.equal(vide.prepare('SELECT count(*) AS n FROM categorie_mot_cle').get().n, 1, 'une catégorie d’essai créée au besoin');
  assert.equal(vide.prepare('SELECT categorie_id AS c FROM mot_cle WHERE id = ?').get(premier).c, vide.prepare('SELECT id FROM categorie_mot_cle').get().id);
  poserUneCategorie(vide, 7, 'Essai sept');
  const donne = poserUnMotCle(vide, { libelle: 'Essai donné', categorie_id: 7 });
  const defaut = poserUnMotCle(vide, { libelle: 'Essai par défaut' });
  assert.equal(vide.prepare('SELECT categorie_id AS c FROM mot_cle WHERE id = ?').get(donne).c, 7);
  assert.equal(vide.prepare('SELECT categorie_id AS c FROM mot_cle WHERE id = ?').get(defaut).c, vide.prepare('SELECT min(id) AS c FROM categorie_mot_cle').get().c, 'sinon la première de la base');
  vide.close();
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// La migration rejouée : rien ne se perd.

/** Applique la migration (clés étrangères suspendues, comme tools/db/maverick.py#migrer et le service) et rend { avant, apres, synonymesAvant } : ce qu'on lit. */
function rejouer(db) {
  db.exec('PRAGMA foreign_keys = OFF');
  assert.ok(objet(db, 'mot_cle_categorie') && objet(db, 'mot_cle_synonyme'), 'la base part de la structure 136');
  const avant = motsClesDeLaBase(db);
  const synonymesAvant = db.prepare('SELECT id, mot_cle_id, libelle, libelle_cle, ordre FROM mot_cle_synonyme ORDER BY id').all().map((s) => ({ ...s }));
  const typesAvant = db.prepare('SELECT mot_cle_id, categorie_id FROM mot_cle_categorie ORDER BY mot_cle_id').all().map((t) => ({ ...t }));
  db.exec('BEGIN');
  db.exec(migration());
  db.exec('COMMIT');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [], 'aucune référence rompue');
  return { avant, apres: motsClesDeLaBase(db), synonymesAvant, typesAvant };
}

/** Aucune valeur perdue : le même objet pour chaque mot-clé, chaque type, chaque synonyme (id, écriture, clé, ordre) ; la structure est celle du schéma. */
function verifierSansPerte(db, { avant, apres, synonymesAvant, typesAvant }) {
  assert.ok(avant.length > 0, 'des mots-clés');
  assert.deepEqual(apres.map((m) => m.id), avant.map((m) => m.id), 'les mêmes mots-clés');
  const parId = new Map(apres.map((m) => [m.id, m]));
  for (const m of avant) assert.deepEqual(parId.get(m.id), m, `mot-clé ${m.id} (${m.cle}) : le même objet avant et après`);
  assert.deepEqual(db.prepare('SELECT id AS mot_cle_id, categorie_id FROM mot_cle ORDER BY id').all().map((t) => ({ ...t })), typesAvant, 'un type par mot-clé, celui de sa ligne d’avant');
  const apresSynonymes = db.prepare('SELECT id, mot_cle_id, libelle, libelle_cle, ordre FROM v_mot_cle_synonyme ORDER BY id').all().map((s) => ({ ...s }));
  assert.deepEqual(apresSynonymes, synonymesAvant, 'chaque synonyme : mêmes id, mot-clé, écriture, clé et ordre');
  assert.equal(db.prepare('SELECT count(*) AS n FROM synonyme').get().n, synonymesAvant.length, 'autant de synonymes');
  for (const t of ['mot_cle', 'synonyme']) assert.deepEqual(colonnesDe(db, t), colonnesDe(baseNeuve(), t), `${t} : la structure du schéma`);
  for (const nom of ['mot_cle_categorie', 'mot_cle_synonyme', 'mot_cle_categorie_categorie', 'mot_cle_synonyme_mot_cle', 'garde_0137']) assert.ok(!objet(db, nom), `${nom} : retiré`);
  assert.deepEqual(colonnesDe(db, 'v_mot_cle'), ['id', 'cle', 'libelle', 'description', 'couleur', 'icone', 'verrou', 'monnaie_id', 'nb_pages']);
  assert.equal(db.prepare('SELECT count(*) AS n FROM v_mot_cle').get().n, avant.length, 'une ligne de la vue par mot-clé');
  // chaque synonyme est sur l'élément d'où le mot-clé le lit : la page, sinon le sort, sinon le repère
  for (const s of synonymesAvant) {
    const ligne = db.prepare('SELECT page_id, sort_id, repere_id FROM synonyme WHERE id = ?').get(s.id);
    assert.deepEqual({ ...ligne }, elementDuSynonyme(db, s.mot_cle_id), `synonyme ${s.id}`);
  }
}

/**
 * Une base à la structure 136, fabriquée depuis le schéma d'aujourd'hui (sans historique git ni fichier hors dépôt : elle tourne en CI) : mot_cle sans
 * categorie_id, les tables mot_cle_categorie et mot_cle_synonyme remises, la table synonyme et sa vue retirées. Elle porte, aux noms inventés, chaque cas :
 * mots-clés de page, de sort, de page et de sort, à repère (avec et sans synonyme, ordres et ids non croissants ensemble), deux homonymes de types différents.
 */
function baseFabriquee136(fichier) {
  // fabriquée une fois (le schéma entier se rejoue en une seconde), puis copiée pour chaque test
  if (!modele136) {
    modele136 = fichierTemporaire('modele-136.db', 'db-0137-');
    fabriquer136(modele136);
  }
  copyFileSync(modele136, fichier);
  return { db: new DatabaseSync(fichier, { enableForeignKeyConstraints: false }), ids: IDS_FABRIQUES };
}
let modele136 = null;
const IDS_FABRIQUES = Object.freeze({ page: 1, sort: 2, double: 3, repere: 4, sansSynonyme: 5, homonymeA: 6, homonymeB: 7 });

function fabriquer136(fichier) {
  const db = new DatabaseSync(fichier, { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  db.exec(`DROP VIEW v_mot_cle;
    DROP VIEW v_mot_cle_synonyme;
    DROP TABLE synonyme;
    DROP INDEX mot_cle_par_categorie;
    CREATE TABLE mot_cle__136 (
      id INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),
      cle TEXT NOT NULL UNIQUE CHECK (length(cle) > 0 AND cle NOT GLOB '*[^a-z0-9-]*' AND cle NOT GLOB '*--*' AND cle NOT GLOB '-*' AND cle NOT GLOB '*-'),
      verrou INTEGER NOT NULL DEFAULT 0 CHECK (verrou IN (0,1)),
      monnaie_id TEXT UNIQUE REFERENCES monnaie(id) ON DELETE SET NULL
    ) STRICT;
    DROP TABLE mot_cle;
    ALTER TABLE mot_cle__136 RENAME TO mot_cle;
    CREATE TABLE mot_cle_categorie (
      mot_cle_id INTEGER NOT NULL REFERENCES mot_cle(id) ON DELETE CASCADE,
      categorie_id INTEGER NOT NULL REFERENCES categorie_mot_cle(id) ON DELETE RESTRICT,
      PRIMARY KEY (mot_cle_id, categorie_id)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX mot_cle_categorie_categorie ON mot_cle_categorie (categorie_id);
    CREATE TABLE mot_cle_synonyme (
      id INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),
      mot_cle_id INTEGER NOT NULL REFERENCES mot_cle(id) ON DELETE CASCADE,
      libelle TEXT NOT NULL CHECK (length(libelle) > 0),
      libelle_cle TEXT NOT NULL UNIQUE CHECK (length(libelle_cle) > 0 AND libelle_cle NOT GLOB '*[^a-z0-9-]*' AND libelle_cle NOT GLOB '*--*' AND libelle_cle NOT GLOB '-*' AND libelle_cle NOT GLOB '*-'),
      ordre INTEGER NOT NULL CHECK (ordre >= 0)
    ) STRICT;
    CREATE INDEX mot_cle_synonyme_mot_cle ON mot_cle_synonyme (mot_cle_id, ordre);
    ${vueDuMotCle()}`);
  // ce que les lignes d'essai référencent (la migration est jugée sans référence rompue) : familles, types de page, la magie d'essai et sa page
  db.exec(`INSERT INTO famille (id, libelle, ordre) VALUES ('docs', 'Essai docs', 1), ('magies', 'Essai magies', 2);
    INSERT INTO type_page (id, libelle, singulier, salon_discord, description, ordre) VALUES ('guide', 'Essai', 'essai', 'essai', 'Essai.', 1), ('magies', 'Essai', 'essai', 'essai', 'Essai.', 2);
    INSERT INTO page (id, type, slug, titre, titre_cle, corps_md, statut, origine) VALUES ('magies/magie-d-essai', 'magies', 'magie-d-essai', 'Magie d’essai', 'magie-d-essai', '', 'draft', 'magies');
    INSERT INTO magie (id, nom, nom_cle, onglet, ordre, origine, source_ref, mono_magie) VALUES ('magies/magie-d-essai', 'Magie d’essai', 'magie-d-essai', 'Essai', 1, 'magies', 'essai', 0);`);
  for (const [id, libelle] of [[1, 'Essai un'], [2, 'Essai deux'], [3, 'Essai trois']]) poserUneCategorie(db, id, libelle);
  const motCle = (id, cle, categories) => {
    db.prepare('INSERT INTO mot_cle (id, cle) VALUES (?, ?)').run(id, cle);
    for (const c of categories) db.prepare('INSERT INTO mot_cle_categorie (mot_cle_id, categorie_id) VALUES (?, ?)').run(id, c);
  };
  const synonyme = (id, motCle, libelle, ordre) => db.prepare('INSERT INTO mot_cle_synonyme (id, mot_cle_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, ?)')
    .run(id, motCle, libelle, normalize(libelle), ordre);
  const ids = IDS_FABRIQUES;
  motCle(ids.page, 'essai-de-page', [1]);
  poserUnePage(db, { slug: 'essai-de-page', titre: 'Essai de page', motCle: ids.page });
  motCle(ids.sort, 'essai-de-sort', [2]);
  poserUnSort(db, { cle: 'essai-de-sort', nom: 'Essai de sort', motCle: ids.sort });
  motCle(ids.double, 'essai-double', [3]);
  poserUnePage(db, { slug: 'essai-double', titre: 'Essai double', motCle: ids.double });
  poserUnSort(db, { cle: 'essai-double', nom: 'Essai double', motCle: ids.double });
  motCle(ids.repere, 'essai-de-repere', [1]);
  db.prepare("INSERT INTO repere (mot_cle_id, nom, adresse) VALUES (?, 'Essai de repère', '/fiche/')").run(ids.repere);
  motCle(ids.sansSynonyme, 'essai-sans-synonyme', [2]);
  db.prepare("INSERT INTO repere (mot_cle_id, nom) VALUES (?, 'Essai sans synonyme')").run(ids.sansSynonyme);
  motCle(ids.homonymeA, 'essai-homonyme-un', [1]);
  db.prepare("INSERT INTO repere (mot_cle_id, nom) VALUES (?, 'Essai homonyme')").run(ids.homonymeA);
  motCle(ids.homonymeB, 'essai-homonyme-deux', [2]);
  db.prepare("INSERT INTO repere (mot_cle_id, nom) VALUES (?, 'Essai homonyme')").run(ids.homonymeB);
  // les ids et les ordres ne croissent pas ensemble ; deux synonymes sur un mot-clé de page ET de sort (ils vont sur la page)
  synonyme(50, ids.page, 'Essai p-deux', 1);
  synonyme(20, ids.page, 'Essai p-un', 0);
  synonyme(30, ids.sort, 'Essai s-un', 0);
  synonyme(40, ids.double, 'Essai d-un', 0);
  synonyme(41, ids.double, 'Essai d-deux', 1);
  synonyme(10, ids.repere, 'Essai r-trois', 2);
  synonyme(11, ids.repere, 'Essai r-un', 0);
  synonyme(12, ids.homonymeB, 'Essai h-un', 0);
  db.close();
}

testDeLaMixte('0137 : rejouée sur une base fabriquée à la structure 136 (toujours, CI comprise), aucune valeur perdue ; chaque type et chaque synonyme sur son élément', () => {
  const { db, ids } = baseFabriquee136(fichierTemporaire('fabriquee-136.db', 'db-0137-'));
  const lu = rejouer(db);
  verifierSansPerte(db, lu);
  const element = (id) => ({ ...db.prepare('SELECT page_id, sort_id, repere_id FROM synonyme WHERE id = ?').get(id) });
  assert.deepEqual(element(20), { page_id: 'guide/essai-de-page', sort_id: null, repere_id: null }, 'mot-clé de page : sur la page');
  assert.deepEqual(element(30), { page_id: null, sort_id: 'magies/magie-d-essai#sort:essai-de-sort', repere_id: null }, 'mot-clé de sort : sur le sort');
  assert.deepEqual(element(40), { page_id: 'guide/essai-double', sort_id: null, repere_id: null }, 'page et sort : sur la page');
  assert.deepEqual(element(10), { page_id: null, sort_id: null, repere_id: ids.repere }, 'mot-clé à repère : sur le repère');
  const types = new Map(db.prepare('SELECT id, categorie_id FROM mot_cle').all().map((m) => [m.id, m.categorie_id]));
  assert.deepEqual([...Object.values(ids)].map((id) => types.get(id)), [1, 2, 3, 1, 2, 1, 2], 'le type de chaque mot-clé');
  assert.deepEqual(lu.apres.find((m) => m.id === ids.page).synonymes, ['Essai p-un', 'Essai p-deux'], 'les synonymes, dans l’ordre');
  assert.deepEqual(lu.apres.find((m) => m.id === ids.repere).synonymes, ['Essai r-un', 'Essai r-trois']);
  const comptes = new Map(categoriesDesMotsCles(db).map((c) => [c.id, c.mots_cles]));
  assert.deepEqual([comptes.get(1), comptes.get(2), comptes.get(3)], [3, 3, 1], 'categoriesDesMotsCles compte par mot_cle.categorie_id');
  db.close();
});

/** Rejoue la migration sur la base `db` modifiée par `abimer` : elle doit refuser (la garde), sans rien écrire. Rend le message. */
function refusee(abimer) {
  const { db } = baseFabriquee136(fichierTemporaire('fabriquee-136-refusee.db', 'db-0137-'));
  abimer(db);
  const synonymes = db.prepare('SELECT count(*) AS n FROM mot_cle_synonyme').get().n;
  db.exec('PRAGMA foreign_keys = OFF');
  let message = null;
  db.exec('BEGIN');
  try {
    db.exec(migration());
  } catch (e) {
    message = e.message;
  }
  db.exec('ROLLBACK');
  assert.ok(objet(db, 'mot_cle_categorie') && objet(db, 'mot_cle_synonyme') && !objet(db, 'synonyme'), 'rien n’a été écrit : la structure d’avant reste');
  assert.equal(db.prepare('SELECT count(*) AS n FROM mot_cle_synonyme').get().n, synonymes, 'aucun synonyme perdu');
  db.close();
  return message;
}

testDeLaMixte('0137 : la garde arrête la migration, sans rien écrire, si un mot-clé n’a pas exactement une catégorie ou si un synonyme n’a pas d’élément', () => {
  assert.match(refusee((db) => db.exec('DELETE FROM mot_cle_categorie WHERE mot_cle_id = 1')) ?? '', /CHECK constraint failed/, 'un mot-clé sans catégorie');
  assert.match(refusee((db) => db.exec('INSERT INTO mot_cle_categorie (mot_cle_id, categorie_id) VALUES (4, 3)')) ?? '', /CHECK constraint failed/, 'un mot-clé à deux catégories');
  assert.match(refusee((db) => db.exec('DELETE FROM repere WHERE mot_cle_id = 4')) ?? '', /CHECK constraint failed/, 'des synonymes sur un mot-clé sans page, sans sort et sans repère');
  assert.match(refusee((db) => db.exec("INSERT INTO mot_cle (id, cle) VALUES (8, 'essai-orphelin'); INSERT INTO mot_cle_categorie (mot_cle_id, categorie_id) VALUES (8, 1);"
    + " INSERT INTO mot_cle_synonyme (id, mot_cle_id, libelle, libelle_cle, ordre) VALUES (60, 8, 'Orphelin', 'orphelin', 0)")) ?? '', /CHECK constraint failed/, 'un synonyme sans élément');
  // un mot-clé sans élément ni synonyme n'arrête rien : son type est recopié, il n'a pas de synonyme à placer
  assert.equal(refusee(() => {}), null, 'la base saine passe, gardes comprises');
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// La copie du dépôt et la copie ancrée.

/** Le commit dont data/rows est à la structure 136 : le parent de celui qui ajoute la migration (HEAD tant qu'elle n'est pas commitée), ou une raison. */
function commitA136() {
  const git = (args, input) => spawnSync('git', args, { cwd: RACINE, input, maxBuffer: 1 << 30 });
  const ajout = git(['log', '--diff-filter=A', '--format=%H', '-1', '--', `data/migrations/${NOM_DE_LA_MIGRATION}`]);
  if (ajout.status !== 0) return { raison: `historique git illisible : ${ajout.stderr}` };
  const sha = ajout.stdout.toString().trim();
  const rev = sha ? `${sha}^` : 'HEAD';
  const version = git(['show', `${rev}:data/rows/VERSION`]);
  if (version.status !== 0 || !/schema_version=136\b/.test(version.stdout.toString())) return { raison: `${rev} : data/rows n’est pas à la structure 136 (historique superficiel, ou lignes déjà migrées ?)` };
  return { git, rev };
}

/** La copie du dépôt à la structure 136 (schéma et data/rows du commit `rev`), construite dans `fichier`. */
function depotA136(fichier, { git, rev }) {
  const noms = git(['ls-tree', '--name-only', rev, 'data/rows/']).stdout.toString().split('\n').filter((n) => n.endsWith('.sql'));
  const lot = git(['cat-file', '--batch'], [`${rev}:data/schema.sql`, ...noms.map((n) => `${rev}:${n}`)].join('\n') + '\n');
  assert.equal(lot.status, 0, String(lot.stderr));
  const contenus = [];
  for (let i = 0; i < lot.stdout.length;) {
    const fin = lot.stdout.indexOf(0x0a, i);
    const taille = Number(lot.stdout.subarray(i, fin).toString().split(' ')[2]);
    contenus.push(lot.stdout.subarray(fin + 1, fin + 1 + taille).toString('utf8'));
    i = fin + 1 + taille + 1;
  }
  const db = new DatabaseSync(fichier, { enableForeignKeyConstraints: false });
  db.exec(contenus[0]);
  db.exec('BEGIN');
  for (const sql of contenus.slice(1)) db.exec(sql);
  db.exec('COMMIT');
  return db;
}

/** Vrai quand chaque mot-clé de `db` a exactement une catégorie (la garde de la migration passe). */
const unTypeParMotCle = (db) => db.prepare(`SELECT count(*) AS n FROM mot_cle m WHERE (SELECT count(*) FROM mot_cle_categorie c WHERE c.mot_cle_id = m.id) <> 1`).get().n === 0;

const depot = commitA136();
testDeLaMixte('0137 : rejouée sur la copie du dépôt à la structure 136, aucune valeur perdue (ou refusée par la garde si elle a encore plusieurs types)', { skip: depot.raison ?? false }, (t) => {
  const db = depotA136(fichierTemporaire('depot-136.db', 'db-0137-'), depot);
  if (!unTypeParMotCle(db)) {
    // la copie du dépôt est celle d'un site de dev d'avant « un seul type par mot-clé » (R309 (13)) : la migration le refuse, sans rien écrire
    db.exec('BEGIN');
    assert.throws(() => db.exec(migration()), /CHECK constraint failed/);
    db.exec('ROLLBACK');
    assert.ok(objet(db, 'mot_cle_categorie'), 'rien n’a été écrit');
    db.close();
    return t.skip('la copie du dépôt n’a pas un type par mot-clé : la garde l’arrête (copie du site de dev à rafraîchir)');
  }
  verifierSansPerte(db, rejouer(db));
  db.close();
});

testDeLaMixte('0137 : rejouée sur la copie ancrée (ramenée à la structure 136), aucune valeur perdue', { skip: existsSync(ANCREE) ? false : `${ANCREE} absente (var/ancree/fabriquer.mjs)` }, () => {
  const fichier = fichierTemporaire('ancree.db', 'db-0137-');
  copyFileSync(ANCREE, fichier);
  const db = new DatabaseSync(fichier, { enableForeignKeyConstraints: false });
  for (const [portee, sql] of [[() => !objet(db, 'repere'), MIGRATION_0135], [() => colonnesDe(db, 'mot_cle').includes('libelle'), migration0136()]]) {
    if (!portee()) continue;
    db.exec('BEGIN');
    db.exec(sql);
    db.exec('COMMIT');
  }
  assert.ok(unTypeParMotCle(db), 'la copie ancrée a un type par mot-clé');
  const lu = rejouer(db);
  assert.ok(lu.avant.length > 400, 'les mots-clés du site');
  assert.ok(lu.synonymesAvant.length > 0, 'des synonymes');
  verifierSansPerte(db, lu);
  db.close();
});
