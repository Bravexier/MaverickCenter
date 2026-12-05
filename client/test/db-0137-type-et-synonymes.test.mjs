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
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { categoriesDesMotsCles, elementDuSynonyme, lireUnMotCle, motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { poserUnMotCle } from './aide-mots-cles.mjs';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const VUE_DES_SYNONYMES = ['id', 'mot_cle_id', 'libelle', 'libelle_cle', 'ordre'];

 // un « -- » collé à un caractère est dans un motif GLOB ('*--*'), pas un commentaire
const colonnesDe = (db, table) => db.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`).all().map((c) => c.name);
const objet = (db, nom) => db.prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(nom) !== undefined;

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

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// La copie du dépôt et la copie ancrée.
