// Une petite base d'essai pour le calcul de l'ancrage (lib/mots-cles-ancrage.mjs, décision R309) : la structure de data/schema.sql, en mémoire, sans
// aucune ligne de contenu ; chaque test y pose ses pages, sorts et mots-clés, aux noms inventés. Les clés étrangères et les CHECK sont coupés : une ligne
// d'essai ne porte que ce que le calcul lit, les autres colonnes obligatoires prennent une valeur de remplissage.
// `appliquerEnSql` simule l'application d'un lot, en SQL, sur cette base : le vrai rejeu par le service est testé avec l'action (tâche 6 du chantier).
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { adresseDeLaPage, adresseDuSort } from '../src/lib/adresses-db.mjs';
import { CATEGORIES_NOUVELLES } from '../src/lib/mots-cles-ancrage.mjs';
import { clesDesMotsCles } from '../src/lib/mots-cles-cles.mjs';
import { categoriesDesMotsCles, motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { poserUnMotCle } from './aide-mots-cles.mjs';

const SCHEMA = fileURLToPath(new URL('../../data/schema.sql', import.meta.url));
const CODES_DES_TYPES = ['attaque', 'entrave', 'soin', 'amplification', 'placement', 'invocation', 'construction', 'protection', 'meteo', 'aleatoire'];
const CATEGORIES_EN_PLACE = ['Règles', 'Magie', 'Race', 'Combat', 'Fiche de personnage', 'Classe', 'Équipement', 'Événement', 'Métier', 'Bestiaire', 'Faction', 'Sort', 'Don', 'Dégâts', 'Alignement'];

/** Le premier id des mots-clés d'essai, loin des ids que citent TYPE_UNIQUE et REPRISES. */
const PREMIER_ID = 9001;

let remplissage = 0;

/** Insère une ligne : les colonnes obligatoires que `valeurs` ne donne pas prennent une valeur de remplissage, chaque fois différente (index UNIQUE). */
function inserer(db, table, valeurs) {
  const ligne = { ...valeurs };
  for (const c of db.prepare(`PRAGMA table_info("${table}")`).all()) {
    if (c.notnull && c.dflt_value === null && !(c.name in ligne)) ligne[c.name] = /INT/i.test(c.type) ? (remplissage += 1) : `essai-${(remplissage += 1)}`;
  }
  const colonnes = Object.keys(ligne);
  db.prepare(`INSERT INTO "${table}" (${colonnes.map((c) => `"${c}"`).join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`).run(...colonnes.map((c) => ligne[c]));
}

/** Une base d'essai vide : la structure, les dix codes de `type_sort` et des catégories (sans les quatre nouvelles). */
export function baseDAncrage() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(readFileSync(SCHEMA, 'utf8'));
  db.exec('PRAGMA ignore_check_constraints = ON');
  for (const id of CODES_DES_TYPES) db.prepare('INSERT INTO type_sort (id) VALUES (?)').run(id);
  CATEGORIES_EN_PLACE.forEach((libelle) => poserCategorie(db, libelle));
  return db;
}

/** L'id de la catégorie `libelle`, ou undefined. */
export const idDeCategorie = (db, libelle) => db.prepare('SELECT id FROM categorie_mot_cle WHERE libelle = ?').get(libelle)?.id;

function poserCategorie(db, libelle) {
  const id = db.prepare('SELECT coalesce(max(id), 0) + 1 AS n FROM categorie_mot_cle').get().n;
  db.prepare('INSERT INTO categorie_mot_cle (id, libelle, libelle_cle) VALUES (?, ?, ?)').run(id, libelle, normalize(libelle));
  return id;
}

/** Crée les quatre catégories de l'ancrage (sans elles, le plan ne rend que le lot 1). */
export const poserLesCategoriesNouvelles = (db) => CATEGORIES_NOUVELLES.forEach((libelle) => poserCategorie(db, libelle));

/**
 * Un mot-clé sans page ni sort : `categories` par libellé (au plus une : un seul type par mot-clé, migration 0137 ; sans elle, une catégorie de la base :
 * test/aide-mots-cles.mjs#uneCategorieDEssai) ; `id` : le suivant à partir de 9001 s'il n'est pas donné. Depuis la migration 0136, son nom et son adresse
 * sont dans son repère (test/aide-mots-cles.mjs#poserUnMotCle) ; ses synonymes, depuis la 0137, sur ce repère. Rend son id.
 */
export function poserMotCle(db, { id, libelle, url = null, categories = [], synonymes = [] }) {
  if (categories.length > 1) throw new Error(`poserMotCle : un mot-clé n'a qu'un type depuis la migration 0137 (${categories.join(', ')})`);
  const suivant = Math.max(PREMIER_ID - 1, db.prepare('SELECT coalesce(max(id), 0) AS n FROM mot_cle').get().n) + 1;
  const categorie_id = categories.length ? idDeCategorie(db, categories[0]) : undefined;
  const numero = poserUnMotCle(db, { id: id ?? suivant, libelle, cle: `essai-${id ?? suivant}`, url, categorie_id });
  synonymes.forEach((s, i) => inserer(db, 'synonyme', { id: numero * 100 + i, repere_id: numero, libelle: s, libelle_cle: normalize(s), ordre: i + 1 }));
  return numero;
}

/** Une page (son type : ce qui précède le « / » de son id). */
export function poserPage(db, id, titre, { resume = null } = {}) {
  inserer(db, 'page', { id, type: id.split('/')[0], titre, resume, statut: 'draft' });
  return id;
}

/**
 * Une page que le service d'édition relit et réécrit (un renommage, R316) : son slug tiré de l'id, la clé de son titre et un corps, que poserPage laisse au
 * remplissage. Rend son id.
 */
export function poserPageLisible(db, id, titre, { corps = 'Texte.\n', resume = null } = {}) {
  poserPage(db, id, titre, { resume });
  db.prepare('UPDATE page SET slug = ?, titre_cle = ?, corps_md = ? WHERE id = ?').run(id.slice(id.indexOf('/') + 1), normalize(titre), corps, id);
  return id;
}

/** Le mot-clé ancré d'une page ou d'un sort : le nom et l'adresse de l'élément (sans segment renommé), ses catégories ; `verrou` : verrouillé. Rend son id. */
export function ancrerUnMotCle(db, table, id, { categories = [], verrou = false } = {}) {
  const nom = db.prepare(`SELECT ${table === 'page' ? 'titre' : 'nom'} AS nom FROM "${table}" WHERE id = ?`).get(id).nom;
  const motCle = poserMotCle(db, { libelle: nom, url: table === 'page' ? adresseDeLaPage(id, null) : adresseDuSort(id, null), categories });
  db.prepare(`UPDATE "${table}" SET mot_cle_id = ? WHERE id = ?`).run(motCle, id);
  sansRepere(db, motCle); // un repère ne double jamais une page ni un sort (migration 0136)
  if (verrou) db.prepare('UPDATE mot_cle SET verrou = 1 WHERE id = ?').run(motCle);
  return motCle;
}

/**
 * Retire le repère du mot-clé `id` (il vient de recevoir une page ou un sort), en passant ses synonymes sur ce nouvel élément (migration 0137 : ils suivent
 * la définition) ; sans effet sur une base d'avant la migration 0136.
 */
function sansRepere(db, id) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'repere'").get()) return;
  const page = db.prepare('SELECT id FROM page WHERE mot_cle_id = ? ORDER BY id LIMIT 1').get(id)?.id ?? null;
  const sort = page === null ? db.prepare('SELECT id FROM sort WHERE mot_cle_id = ? ORDER BY id LIMIT 1').get(id)?.id ?? null : null;
  if (page !== null || sort !== null) db.prepare('UPDATE synonyme SET repere_id = NULL, page_id = ?, sort_id = ? WHERE repere_id = ?').run(page, sort, id);
  db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(id);
}

/** Une entité typée et sa page (même id : la vue v_page_entite la rattache) : `table` (metier, race, classe, capacite), ses colonnes en plus du nom ; `titre`, celui de la page. */
function poserElement(db, table, id, nom, { titre = nom, ...colonnes } = {}) {
  poserPageLisible(db, id, titre);
  inserer(db, table, { id, nom, ...colonnes });
  return id;
}

/** Un métier et sa page : une ligne du tableau de /metiers/ (son adresse est une ancre). */
export const poserMetier = (db, id, nom) => poserElement(db, 'metier', id, nom, {
  nom_cle: normalize(nom), description: '', bonus_brut: '', artisanat_brut: '', equipement_brut: '', origine: 'docs_typees',
});

/** Une race et sa page. */
export const poserRace = (db, id, nom) => poserElement(db, 'race', id, nom);

/** Une classe et sa page : `titre`, celui de la page (son nom par défaut ; un autre : un titre retouché à la main) ; `categorie` (classe-champs.mjs#CATEGORIE_RACIALE : une classe raciale). */
export const poserClasse = (db, id, nom, { titre = nom, categorie = 'essai' } = {}) => poserElement(db, 'classe', id, nom, { titre, nom_cle: normalize(nom), categorie_id: categorie });

/** Un don de la classe `classe` et sa fiche « Nom (Classe) », de niveau `niveau` et de rang `rang`, seul sur sa ligne ; `colonnes` : les autres (nature, specialite_id, type_brut, effet…). */
export function poserCapacite(db, id, { classe, nom, niveau = 1, rang = 1, ...colonnes }) {
  const titre = `${nom} (${db.prepare('SELECT nom FROM classe WHERE id = ?').get(classe).nom})`;
  return poserElement(db, 'capacite', id, nom, { titre, classe_id: classe, niveau, rang, nature: 'classe', nom_cle: normalize(nom), type: 'passif', type_brut: 'Passif', origine: 'classes', ...colonnes });
}

/** Une spécialité de la classe `classe`, au nom écrit en capitales comme dans sa bannière. Rend son id. */
export function poserSpecialite(db, classe, nom) {
  const id = `${classe}#specialite:${normalize(nom)}`;
  inserer(db, 'specialite', { id, classe_id: classe, nom: nom.toUpperCase(), nom_cle: normalize(nom), origine: 'classes' });
  return id;
}

/** Un onglet des Règles (son id est un nom réservé : /regles/<onglet>/). */
export function poserOnglet(db, id, titre) {
  inserer(db, 'regles_onglet', { id, titre });
  return id;
}

/** Une magie (sans page : le calcul lit son nom). */
export function poserMagie(db, id, nom, { mot_cle_id = null } = {}) {
  inserer(db, 'magie', { id, nom });
  // le mot-clé d'une magie est celui de sa page (migration 0150) : la page de même id le porte, quand la base d'essai en a une
  if (mot_cle_id !== null) {
    if (!db.prepare('SELECT 1 FROM page WHERE id = ?').get(id)) poserPage(db, id, nom);
    db.prepare('UPDATE page SET mot_cle_id = ? WHERE id = ?').run(mot_cle_id, id);
  }
  return id;
}

/** Un sort de la magie `magieId`, de types `types` (codes de `type_sort`, écrits en libellé avec une majuscule). Rend son id. */
export function poserSort(db, magieId, nom, { effets = null, types = ['attaque'] } = {}) {
  const id = `${magieId}#sort:${normalize(nom)}`;
  // la colonne « Type » du sort porte l'écriture de ses types (sort_type.libelle n'existe plus : migration 0178, lib/mots-cles-ancrage.mjs#libellesDesTypes la lit ici)
  inserer(db, 'sort', { id, magie_id: magieId, nom, nom_cle: normalize(nom), effets, type_brut: types.map((t) => t[0].toUpperCase() + t.slice(1)).join(' / ') });
  types.forEach((type, i) => inserer(db, 'sort_type', { sort_id: id, rang: i + 1, type, origine: 'magies', source_ref: 'essai' }));
  return id;
}

/** Sur un contenu ancré, une page créée sur le site reçoit son mot-clé (R309) : le retire de cette copie, pour un test qui parle d'une page sans mot-clé. Sans effet sur une base sans ancre. */
export function retirerLeMotCleDeLaPage(db, pageId) {
  const motCle = db.prepare('SELECT mot_cle_id AS id FROM page WHERE id = ?').get(pageId)?.id ?? null;
  if (motCle === null) return;
  db.prepare('UPDATE page SET mot_cle_id = NULL WHERE id = ?').run(pageId);
  db.prepare('DELETE FROM synonyme WHERE page_id = ?').run(pageId); // ses synonymes suivent la page (migration 0137)
  db.prepare('DELETE FROM mot_cle WHERE id = ?').run(motCle);
}

/** Les opérations de la famille `famille` du plan (vide si le lot est absent). */
export const operationsDe = (plan, famille) => plan.lots.find((l) => l.famille === famille)?.operations ?? [];

const donnees = (valeurs, numeros) => Object.fromEntries(Object.entries(valeurs ?? {}).map(([c, v]) => [c, v && typeof v === 'object' ? numeros.get(v.$numero) : v]));

function ecrire(db, table, cle, valeurs) {
  const colonnes = Object.keys(valeurs);
  const cles = Object.keys(cle);
  db.prepare(`UPDATE "${table}" SET ${colonnes.map((c) => `"${c}" = ?`).join(', ')} WHERE ${cles.map((c) => `"${c}" = ?`).join(' AND ')}`)
    .run(...colonnes.map((c) => valeurs[c]), ...cles.map((c) => cle[c]));
}

/**
 * Recalcule la clé de chaque mot-clé, comme le service en fin de lot (en deux passes : `mot_cle.cle` est unique). Dans une transaction quand l'appelant n'en a pas
 * ouvert : sur une base en fichier, une écriture par mot-clé validée une à une coûtait plusieurs secondes par fichier de test (B5 de la relecture R309).
 */
export function recalculerLesCles(db) {
  const motsCles = motsClesDeLaBase(db);
  const cles = clesDesMotsCles(motsCles, new Map(categoriesDesMotsCles(db).map((c) => [c.id, c.libelle])));
  let ouvrir = true;
  try {
    db.exec('BEGIN');
  } catch (e) {
    if (!/within a transaction/.test(e.message)) throw e;
    ouvrir = false; // l'appelant tient déjà une transaction
  }
  try {
    const ecrire = db.prepare('UPDATE mot_cle SET cle = ? WHERE id = ?');
    for (const m of motsCles) ecrire.run(`provisoire-${m.id}`, m.id);
    for (const m of motsCles) ecrire.run(cles.get(m.id), m.id);
    if (ouvrir) db.exec('COMMIT');
  } catch (e) {
    if (ouvrir) db.exec('ROLLBACK');
    throw e;
  }
}

/**
 * Simule l'application d'un lot du plan, en SQL : numéros suivants, création, type et ancre, modifications, page de notion (la page, son mot-clé pour ancre,
 * le repère du mot-clé repris par elle), puis les clés recalculées.
 */
export function appliquerEnSql(db, lot) {
  const numeros = new Map();
  const suivant = (table) => db.prepare(`SELECT coalesce(max(id), 0) + 1 AS n FROM "${table}"`).get().n;
  for (const o of lot.operations) {
    if (o.table === 'page' && o.ancrage?.notion === true) {
      // la page reprend le repère du mot-clé (migration 0136) : sa définition, sa couleur et son icône, puis le repère part
      poserPage(db, o.apres.id, o.apres.titre);
      ecrire(db, 'page', { id: o.apres.id }, { mot_cle_id: o.apres.mot_cle_id });
      const r = db.prepare('SELECT definition, couleur, icone FROM repere WHERE mot_cle_id = ?').get(o.apres.mot_cle_id);
      if (r) ecrire(db, 'page', { id: o.apres.id }, { ...r });
      sansRepere(db, o.apres.mot_cle_id);
    } else if (o.operation === 'inserer' && o.table === 'categorie_mot_cle') {
      numeros.set(o.cle.id.$numero, poserCategorie(db, o.apres.libelle));
    } else if (o.operation === 'inserer' && o.table === 'mot_cle') {
      const id = Math.max(suivant('mot_cle'), PREMIER_ID);
      numeros.set(o.cle.id.$numero, id);
      // le nom d'un type de sort est dans le lot ; celui d'une page ou d'un sort se lit sur l'élément, qui ne laisse pas de repère
      const { table } = o.ancrage;
      const nom = o.apres.libelle ?? db.prepare(`SELECT ${table === 'page' ? 'titre' : 'nom'} AS nom FROM "${table}" WHERE id = ?`).get(o.ancrage.id).nom;
      poserUnMotCle(db, { id, libelle: nom, cle: `provisoire-${id}`, categorie_id: o.ancrage.type });
      ecrire(db, o.ancrage.table, { id: o.ancrage.id }, { mot_cle_id: id });
      if (table !== 'type_sort') sansRepere(db, id);
    } else if (o.operation === 'modifier' && ['page', 'sort'].includes(o.table) && Object.hasOwn(o.apres, 'mot_cle_id')) {
      ecrire(db, o.table, o.cle, o.apres);
      sansRepere(db, o.apres.mot_cle_id);
    } else if (o.operation === 'inserer') {
      // une ligne de la table logique mot_cle_categorie : le type du mot-clé (migration 0137, colonne mot_cle.categorie_id)
      const { mot_cle_id, categorie_id } = donnees(o.apres, numeros);
      db.prepare('UPDATE mot_cle SET categorie_id = ? WHERE id = ?').run(categorie_id, mot_cle_id);
    } else if (o.operation === 'supprimer') {
      // retirer une catégorie : le type ne se vide pas (colonne obligatoire) ; il change quand une ligne de la même opération en pose une autre
      // (le service, lui, refuse de retirer la seule catégorie sans en poser une autre : tâche C2)
    } else {
      ecrire(db, o.table, o.cle, o.apres);
    }
  }
  recalculerLesCles(db);
}
