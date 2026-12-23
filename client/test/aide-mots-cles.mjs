// Mots-clés d'essai posés sur des pages, pour les tests du vocabulaire (fusion, suppression, rejeu) : depuis la migration 0056 (les mots-clés
// deviennent un glossaire), le vocabulaire importé ne garde presque plus de mot-clé sur les pages, et le site de dev ne pose sur une page créée que les
// mots-clés dont il se sert. Ces tests ont donc leurs propres mots-clés, ajoutés par requêtes à une copie du contenu fourni (test/aide-base-de-depart.mjs#baseDeDepart),
// dont on dérive les règles (db-derive) : la base vivante et les reconstructions partent de la même base. Chaque mot-clé d'essai a une définition (CHECK length > 0).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireUnMotCle } from '../src/lib/mots-cles-db.mjs';
import { REFERENCES } from '../src/lib/references-des-migrations.mjs';
import { normalize } from '../src/lib/text.mjs';
import { baseDeDepart } from './aide-base-de-depart.mjs';

export { lireUnMotCle };

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
export const DEFINITION_D_ESSAI = 'Mot-clé d’essai des tests (test/aide-mots-cles.mjs).';

/** Le premier id entier des mots-clés d'essai (migration 0113 : un id entier ; loin après ceux de data/rows, que le site de dev ne rejoint pas). */
export const PREMIER_ID_D_ESSAI = 9001;

/**
 * Les mots-clés d'essai (clé → { id, cle, libelle, pages } ; `id` : l'entier, à partir de PREMIER_ID_D_ESSAI ; `cle` : normalize du libellé, sans
 * homonyme) : sur des pages du Codex (vraies pages, au site de dev comme dans data/rows) et sur des pages d'exemple (absentes du site de dev construit
 * sans exemples). C et D partagent une page ; « démo » n'est que sur des exemples ; « personnage », « magie » et « aide » sur une vraie page et des
 * exemples.
 */
export const MOTS_CLES_D_ESSAI = Object.fromEntries([
  ['Essai glossaire A', ['lore/400', 'lore/academie-de-larcane', 'lore/anna']],
  ['Essai glossaire C', ['lore/balogne']],
  ['Essai glossaire D', ['lore/balogne', 'lore/bardiche-du-bourreau-dechire']],
  ['Essai démo', ['bestiaire/exemple-creature', 'classes/exemple-classe']],
  ['Essai personnage', ['lore/aurora', 'races/exemple-race', 'classes/exemple-classe']],
  ['Essai magie', ['magies/exemple-magie', 'lore/aurora']],
  ['Essai aide', ['races/exemple-race', 'lore/anna']],
  ['Essai guide', ['lore/barrage-argente']],
].map(([libelle, pages], i) => [normalize(libelle), { id: PREMIER_ID_D_ESSAI + i, cle: normalize(libelle), libelle, pages }]));

/**
 * Un mot-clé d'essai qui étiquette des sorts (sort_mot_cle, migration 0067 : décision R114), sans être un mot-clé dont le site se sert : il ne se supprime ni
 * ne se fusionne (serveur/edition-chronologie.mjs#verifierSansSort). Posé sur deux sorts, sur aucune page (les tests du vocabulaire choisissent leurs
 * mots-clés parmi ceux des pages).
 */
export const ETIQUETTE_D_ESSAI = Object.freeze({
  id: PREMIER_ID_D_ESSAI + Object.keys(MOTS_CLES_D_ESSAI).length, cle: normalize('Essai étiquette de sort'), libelle: 'Essai étiquette de sort', pages: [],
  sorts: ['magies/magie-du-feu#sort:boule-de-feu', 'magies/magie-du-feu#sort:cauterisation'],
});
const TOUS_LES_MOTS_CLES_D_ESSAI = { ...MOTS_CLES_D_ESSAI, [ETIQUETTE_D_ESSAI.cle]: ETIQUETTE_D_ESSAI };

/** L'id entier du mot-clé d'essai de clé `cle` (MOTS_CLES_D_ESSAI, ETIQUETTE_D_ESSAI). */
export const idDEssai = (cle) => TOUS_LES_MOTS_CLES_D_ESSAI[cle]?.id;

/**
 * Pose les mots-clés d'essai dans `db` (une copie de la base de départ) : leur ligne de mot_cle et leur repère (nom, définition), leurs étiquettes de page
 * (page_tag, à la suite des rangs de chaque page) et les étiquettes de sort de l'étiquette d'essai (sort_mot_cle). Les pages et les sorts cités sont ceux du contenu fourni.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function ajouterLesMotsClesDEssai(db) {
  for (const { id, cle, libelle } of Object.values(TOUS_LES_MOTS_CLES_D_ESSAI)) poserUnMotCle(db, { id, libelle, cle, description: DEFINITION_D_ESSAI });
  const ordres = new Map(db.prepare('SELECT page_id, max(ordre) AS n FROM page_tag GROUP BY page_id').all().map((l) => [l.page_id, l.n]));
  const poser = db.prepare('INSERT INTO page_tag (page_id, ordre, tag_id) VALUES (?, ?, ?)');
  for (const { id, pages } of Object.values(TOUS_LES_MOTS_CLES_D_ESSAI)) {
    for (const page of pages) {
      const ordre = (ordres.get(page) ?? -1) + 1;
      ordres.set(page, ordre);
      poser.run(page, ordre, id);
    }
  }
  for (const sort of ETIQUETTE_D_ESSAI.sorts) db.prepare('INSERT INTO sort_mot_cle (sort_id, mot_cle_id) VALUES (?, ?)').run(sort, ETIQUETTE_D_ESSAI.id);
}

/**
 * Des règles (une base construite, comme cheminBase de lib/donnees.mjs : le contenu fourni, préparé, dérivé) qui ont les mots-clés d'essai : { base }.
 * `sansExemples` : sans les pages d'exemple (le site de dev).
 */
export function reglesAvecDesMotsClesDEssai(dossier, { sansExemples = false } = {}) {
  mkdirSync(dossier, { recursive: true });
  const base = baseDeDepart(join(dossier, 'regles.db'));
  const db = new DatabaseSync(base);
  try {
    ajouterLesMotsClesDEssai(db);
  } finally {
    db.close();
  }
  const r = spawnSync(process.execPath, ['--no-warnings', join(RACINE, 'client', 'scripts', 'db-derive.mjs'), base, ...(sansExemples ? ['--sans-exemples'] : [])], { encoding: 'utf8', cwd: RACINE });
  if (r.status !== 0) throw new Error(`db-derive.mjs a échoué : ${r.stderr || r.stdout}`);
  return { base };
}

/** La correspondance figée de la migration 0113 (ancien id texte → id entier), lue une fois dans sa référence (data/references/, lib/references-des-migrations.mjs). */
let registre0113 = null;
/**
 * L'id entier, figé, du mot-clé dont l'ancien id texte était `ancienId` (« solidite », « recharge-longue » : correspondance de la migration 0113) ; undefined
 * pour un id que le registre n'a pas. Un test cherche un mot-clé par cet id (figé), jamais par son libellé ni par sa clé, que le site de dev change
 * (décision R232 (2) ; skill tests-conventions).
 */
export function idDuMotCleNomme(ancienId) {
  registre0113 ??= new Map(JSON.parse(readFileSync(join(RACINE, REFERENCES.idsDesMotsCles), 'utf8')).ids);
  return registre0113.get(ancienId);
}

/**
 * `texte`, écrit avant la migration 0113 (ses balises citent l'ancien id texte d'un mot-clé), tel que la base `db` l'écrit : chaque ref qui est un
 * ancien id du registre de la 0113 devient la clé courante de son mot-clé dans `db` (les migrations 0113 à 0115 ont réécrit ces balises : R232 (3),
 * R233 (5)) ; celle d'un mot-clé fondu depuis, la clé du mot-clé qui l'a reçu (`mot_cle_ancienne_cle`). Le texte affiché ne change pas ; une ref que
 * le registre ignore reste telle quelle. Pont entre l'état d'une migration d'avant la 0113 (registres, fragments) et la base d'aujourd'hui.
 */
export function avecLesClesDe(db, texte) {
  return texte.replace(/\{\{([^{}|\\\n]+?)(\}\}|:\}\}|\\?\|)/g, (tout, ref, fin) => {
    const id = idDuMotCleNomme(ref.trim());
    if (id === undefined) return tout;
    const cle = db.prepare('SELECT cle FROM mot_cle WHERE id = ?').get(id)?.cle
      ?? db.prepare('SELECT m.cle FROM mot_cle_ancienne_cle a JOIN mot_cle m ON m.id = a.mot_cle_id WHERE a.cle = ?').get(ref.trim())?.cle;
    return cle ? `{{${cle}${fin}` : tout;
  });
}

/**
 * Une catégorie qui existe dans la base `db` (la première par son id), ou, la table étant vide, une catégorie d'essai créée au besoin : le type obligatoire
 * d'un mot-clé d'essai (migration 0137, mot_cle.categorie_id). Rend son id.
 */
export function uneCategorieDEssai(db) {
  const existante = db.prepare('SELECT min(id) AS id FROM categorie_mot_cle').get().id;
  if (existante !== null) return existante;
  const id = 1;
  db.prepare('INSERT INTO categorie_mot_cle (id, libelle, libelle_cle) VALUES (?, ?, ?)').run(id, 'Catégorie d’essai', normalize('Catégorie d’essai'));
  return id;
}

/**
 * Pose un mot-clé d'essai sans page ni sort dans la base `db` (une copie) : sa ligne de mot_cle et, depuis la migration 0136, son repère (nom, adresse,
 * définition, couleur, icône) ; sur une base à l'ancienne structure (colonne mot_cle.libelle), ces valeurs vont dans les colonnes du mot-clé que la base
 * a, et aucun repère n'est posé. `id` : par défaut le suivant, à partir de PREMIER_ID_D_ESSAI ; `cle` : normalize du libellé. `categorie_id` : son type
 * (migration 0137, colonne obligatoire) ; par défaut une catégorie qui existe dans la base (uneCategorieDEssai), ignoré avant la 0137. Rend l'id.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ id?: number, libelle: string, cle?: string, url?: string|null, description?: string|null, couleur?: string|null, icone?: string|null, verrou?: 0|1, categorie_id?: number }} motCle
 */
export function poserUnMotCle(db, { id, libelle, cle = normalize(libelle), url = null, description = null, couleur = null, icone = null, verrou = 0, categorie_id }) {
  const numero = id ?? Math.max(PREMIER_ID_D_ESSAI - 1, db.prepare('SELECT coalesce(max(id), 0) AS n FROM mot_cle').get().n) + 1;
  const colonnes = db.prepare('SELECT name FROM pragma_table_info(?)').all('mot_cle').map((c) => c.name);
  const inserer = (table, valeurs) => {
    const noms = Object.keys(valeurs);
    db.prepare(`INSERT INTO ${table} (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...Object.values(valeurs));
  };
  const type = colonnes.includes('categorie_id') ? { categorie_id: categorie_id ?? uneCategorieDEssai(db) } : {};
  if (colonnes.includes('libelle')) {
    const valeurs = { id: numero, libelle, cle, url, description, couleur, icone, verrou, ...type };
    inserer('mot_cle', Object.fromEntries(Object.entries(valeurs).filter(([c]) => colonnes.includes(c))));
  } else {
    inserer('mot_cle', { id: numero, cle, verrou, ...type });
    inserer('repere', { mot_cle_id: numero, nom: libelle, adresse: url, definition: description, couleur, icone });
  }
  return numero;
}
