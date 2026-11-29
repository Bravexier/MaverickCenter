// Mots-clés d'essai posés sur des pages, pour les tests du vocabulaire (fusion, suppression, rejeu, rapatriement) : depuis la migration 0056 (les mots-clés
// deviennent un glossaire), le vocabulaire importé ne garde presque plus de mot-clé sur les pages, et le site de dev ne pose sur une page créée que les
// mots-clés dont il se sert. Ces tests ont donc leurs propres mots-clés, ajoutés à une copie de data/rows (lignes de mot_cle et de page_tag écrites comme
// l'exporteur, triées par clé), dont on construit les règles (db-build, db-derive) : la base vivante, les reconstructions et le rapatriement partent des
// mêmes lignes. Chaque mot-clé d'essai a une définition (valable que la colonne soit NOT NULL DEFAULT '' ou nullable, CHECK length > 0).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireUnMotCle } from '../src/lib/mots-cles-db.mjs';
import { REFERENCES } from '../src/lib/references-des-migrations.mjs';
import { normalize } from '../src/lib/text.mjs';
import { copieDesRowsDeDepart } from './aide-base-de-depart.mjs';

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

const sql = (v) => `'${String(v).replace(/'/g, "''")}'`;

/**
 * Ajoute les mots-clés d'essai aux fichiers mot_cle.sql et page_tag.sql de `rows` (une copie de data/rows), et les étiquettes de l'étiquette d'essai à
 * sort_mot_cle.sql, triés comme l'exporteur.
 */
export function ajouterLesMotsClesDEssai(rows) {
  // une instruction par élément : une valeur peut tenir sur plusieurs lignes (une définition écrite sur le site de dev avec un retour à la ligne,
  // que l'export garde telle quelle) ; une ligne continue l'instruction tant que ses apostrophes ne sont pas appariées
  const lire = (table) => {
    const instructions = [];
    let enCours = null;
    for (const ligne of readFileSync(join(rows, `${table}.sql`), 'utf8').split('\n')) {
      enCours = enCours === null ? ligne : `${enCours}\n${ligne}`;
      if ((enCours.match(/'/g) ?? []).length % 2 === 0) {
        instructions.push(enCours);
        enCours = null;
      }
    }
    if (enCours !== null) instructions.push(enCours);
    return instructions;
  };
  const ecrire = (table, lignes, cle) => {
    const [tete, ...corps] = lignes.filter(Boolean);
    corps.sort((a, b) => {
      const x = cle(a);
      const y = cle(b);
      for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
      return 0;
    });
    writeFileSync(join(rows, `${table}.sql`), `${[tete, ...corps].join('\n')}\n`);
  };
  const motsCles = lire('mot_cle');
  // depuis la migration 0136, le nom et la définition d'un mot-clé sans page ni sort sont dans son repère ; avant, dans sa ligne
  const ancienne = !existsSync(join(rows, 'repere.sql')) || motsCles.some((l) => /^INSERT INTO mot_cle \([^)]*\blibelle\b/.test(l));
  const reperes = ancienne ? null : lire('repere');
  // depuis la migration 0137, le type est la colonne obligatoire `categorie_id` : la première catégorie du fichier des catégories
  const typee = motsCles.some((l) => /^INSERT INTO mot_cle \([^)]*\bcategorie_id\b/.test(l));
  const categorie = typee ? Number(/VALUES \((\d+),/.exec(lire('categorie_mot_cle').find((l) => /^INSERT INTO categorie_mot_cle/.test(l)))[1]) : null;
  for (const { id, cle, libelle } of Object.values(TOUS_LES_MOTS_CLES_D_ESSAI)) {
    if (ancienne) {
      motsCles.push(`INSERT INTO mot_cle (id, libelle, cle, description) VALUES (${id}, ${sql(libelle)}, ${sql(cle)}, ${sql(DEFINITION_D_ESSAI)});`);
    } else {
      motsCles.push(typee ? `INSERT INTO mot_cle (id, cle, categorie_id) VALUES (${id}, ${sql(cle)}, ${categorie});` : `INSERT INTO mot_cle (id, cle) VALUES (${id}, ${sql(cle)});`);
      reperes.push(`INSERT INTO repere (mot_cle_id, nom, definition) VALUES (${id}, ${sql(libelle)}, ${sql(DEFINITION_D_ESSAI)});`);
    }
  }
  ecrire('mot_cle', motsCles, (l) => [Number(/VALUES \((\d+),/.exec(l)[1])]);
  if (reperes) ecrire('repere', reperes, (l) => [Number(/VALUES \((\d+),/.exec(l)[1])]);
  const tags = lire('page_tag');
  const ordres = new Map();
  for (const l of tags) {
    const m = /VALUES \('((?:[^']|'')*)', (\d+),/.exec(l);
    if (m) ordres.set(m[1], Math.max(ordres.get(m[1]) ?? -1, Number(m[2])));
  }
  for (const { id, pages } of Object.values(TOUS_LES_MOTS_CLES_D_ESSAI)) {
    for (const page of pages) {
      const ordre = (ordres.get(page) ?? -1) + 1;
      ordres.set(page, ordre);
      tags.push(`INSERT INTO page_tag (page_id, ordre, tag_id) VALUES (${sql(page)}, ${ordre}, ${id});`);
    }
  }
  ecrire('page_tag', tags, (l) => {
    const m = /VALUES \('((?:[^']|'')*)', (\d+),/.exec(l);
    return [m[1], Number(m[2])];
  });
  const etiquettes = lire('sort_mot_cle');
  for (const sort of ETIQUETTE_D_ESSAI.sorts) etiquettes.push(`INSERT INTO sort_mot_cle (sort_id, mot_cle_id) VALUES (${sql(sort)}, ${ETIQUETTE_D_ESSAI.id});`);
  ecrire('sort_mot_cle', etiquettes, (l) => {
    const m = /VALUES \('((?:[^']|'')*)', (\d+)\)/.exec(l);
    return m ? [m[1], Number(m[2])] : [];
  });
}

/**
 * Des règles (base construite, comme cheminBase de lib/donnees.mjs) tirées d'une copie de data/rows qui a les mots-clés d'essai : { rows, base }.
 * Avec MAVERICK_CONTENU, la copie est l'export du contenu fourni (test/aide-base-de-depart.mjs#rowsDeDepart). `sansExemples` : sans les pages
 * d'exemple (le site de dev).
 */
export function reglesAvecDesMotsClesDEssai(dossier, { sansExemples = false } = {}) {
  mkdirSync(dossier, { recursive: true });
  const rows = join(dossier, 'rows');
  copieDesRowsDeDepart(rows);
  ajouterLesMotsClesDEssai(rows);
  const base = join(dossier, 'regles.db');
  for (const [script, args] of [['db-build.mjs', ['--out', base, '--rows', rows]], ['db-derive.mjs', [base, ...(sansExemples ? ['--sans-exemples'] : [])]]]) {
    const r = spawnSync(process.execPath, ['--no-warnings', join(RACINE, 'client', 'scripts', script), ...args], { encoding: 'utf8', cwd: RACINE });
    if (r.status !== 0) throw new Error(`${script} a échoué : ${r.stderr || r.stdout}`);
  }
  return { rows, base };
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
