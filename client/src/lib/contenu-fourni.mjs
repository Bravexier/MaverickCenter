// Le contenu fourni au build (lot 9 du chantier « la base du site de dev devient la source de vérité », docs/chantier-base-de-dev.md ; docs/serveur.md,
// « Fabriquer le site depuis un fichier de contenu ») : la variable MAVERICK_CONTENU=<fichier SQLite> (un extrait du contenu du site de dev,
// serveur/extrait.mjs) est la source de tout ce qui lit la base au build : le dépôt ne porte plus le contenu (lot 12). Le fichier fourni n'est jamais
// modifié (chaque lecteur en prend une copie dans son dossier temporaire). Absente (ou vide), un build échoue (src/lib/donnees.mjs#ouvrirBase).
// La copie de travail est préparée (lot 10, `preparerLaCopie`) : la vue `extrait_meta` d'un extrait (`paquet_meta` d'un paquet) en est retirée (jamais du fichier fourni), et un
// contenu d'une structure plus ancienne que celle du dépôt (une PR qui ajoute une migration) reçoit les migrations manquantes du dépôt
// (scripts/db-preparer-contenu.mjs, le code du service : serveur/structure-sur-place.mjs#appliquerSurPlace) ; plus récente : une erreur (« rebasez sur dev »).
// Le site de dev n'a pas les pages d'exemple (des fixtures, pas du lore) : une copie qui n'en a aucune reçoit celles du dépôt (FICHIER_DES_PAGES_D_EXEMPLE), sauf pour la variante qui les retire (HIDE_EXAMPLES=1) : rien à ajouter pour rien.
// Module Node seulement (node:fs, node:path, node:sqlite), sans dépendance navigateur ni Astro.
import { copyFileSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const VARIABLE_DU_CONTENU = 'MAVERICK_CONTENU';
/**
 * Variable interne de la fabrication « en deux temps » (serveur/fabrication-depuis-contenu.mjs) : le fichier fourni a déjà passé db-derive, dans son propre processus
 * (mémoire mesurée à part). Sa valeur dit pour quelle variante : `complete` ou `sans-exemples` (HIDE_EXAMPLES=1). `ouvrirBase` le copie alors tel quel, sans relancer db-derive,
 * mais seulement pour la variante demandée (sinon une erreur : une base sans ses pages d'exemple ne redevient pas complète).
 */
export const VARIABLE_DU_CONTENU_DERIVE = 'MAVERICK_CONTENU_DERIVE';

/**
 * Le chemin absolu du fichier de contenu posé par la variable, ou null quand elle est absente ou vide. Une variable posée sur un fichier qui n'existe
 * pas est une erreur (jamais un repli silencieux : on fabriquerait un autre site que celui qu'on a demandé).
 * @param {Record<string, string|undefined>} [env]
 * @returns {string|null}
 */
export function contenuFourni(env = process.env) {
  const brut = env[VARIABLE_DU_CONTENU];
  if (brut === undefined || String(brut).trim() === '') return null;
  const chemin = resolve(String(brut).trim());
  let fichier;
  try {
    fichier = statSync(chemin);
  } catch {
    throw new Error(`${VARIABLE_DU_CONTENU} : le fichier de contenu « ${chemin} » est introuvable.`);
  }
  if (!fichier.isFile()) throw new Error(`${VARIABLE_DU_CONTENU} : « ${chemin} » n’est pas un fichier.`);
  return chemin;
}

/** La variante du fichier fourni quand il est déjà dérivé (`complete` ou `sans-exemples`), ou null. Une autre valeur est une erreur. */
export function contenuDejaDerive(env = process.env) {
  const brut = env[VARIABLE_DU_CONTENU_DERIVE];
  if (brut === undefined || String(brut).trim() === '') return null;
  if (brut !== 'complete' && brut !== 'sans-exemples') throw new Error(`${VARIABLE_DU_CONTENU_DERIVE} : « ${brut} » n’est ni « complete » ni « sans-exemples ».`);
  return brut;
}

/** Copie le contenu fourni vers `destination` (un fichier d'un dossier temporaire du lecteur) : l'original n'est jamais ouvert en écriture. */
export function copierLeContenu(fichier, destination) {
  copyFileSync(fichier, destination);
}

/** La vue que porte un extrait du site de dev (serveur/extrait.mjs) : elle dit d'où vient le fichier, et n'est pas du schéma (data/schema.sql ne l'a pas). */
export const VUE_DE_L_EXTRAIT = 'extrait_meta';
/**
 * Les vues qui décrivent un contenu fourni sans être du schéma : celle d'un extrait, et celle d'un paquet (serveur/paquet.mjs#VUE_DU_PAQUET, un nom recopié : ce module
 * n'importe pas le service), que le workflow mise-a-jour.yml donne comme contenu à tous les contrôles.
 */
export const VUES_DU_FICHIER_FOURNI = Object.freeze([VUE_DE_L_EXTRAIT, 'paquet_meta']);

/** Retire de `db`, une COPIE de travail, les vues qui décrivent le fichier fourni (VUES_DU_FICHIER_FOURNI). Rend vrai s'il y en avait une. */
export function retirerLesVuesDuFichierFourni(db) {
  const presentes = VUES_DU_FICHIER_FOURNI.filter((vue) => db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'view' AND name = ?").get(vue));
  for (const vue of presentes) db.exec(`DROP VIEW "${vue}"`);
  return presentes.length > 0;
}

export class ErreurContenuFourni extends Error {}

/** Les pages d'exemple du dépôt et leurs dépendants (des INSERT), relatif à la racine : jeu d'essai inventé que le dépôt garde. */
export const FICHIER_DES_PAGES_D_EXEMPLE = Object.freeze(['data', 'pages-d-exemple.sql']);

const compterLesExemples = (db) => db.prepare("SELECT count(*) AS n FROM page WHERE statut = 'example'").get().n;

/** Le numéro de structure (`PRAGMA user_version = N`) d'un texte de data/schema.sql. */
export function versionDuSchemaSql(sql) {
  const m = /^PRAGMA user_version\s*=\s*(\d+)/m.exec(sql);
  if (!m) throw new ErreurContenuFourni('data/schema.sql ne porte pas « PRAGMA user_version = N »');
  return Number(m[1]);
}

/**
 * Prépare la COPIE de travail d'un contenu fourni (jamais le fichier fourni lui-même) pour qu'elle ait la structure du dépôt `racine` :
 *   - la vue `extrait_meta` d'un extrait, ou `paquet_meta` d'un paquet, est retirée (les lecteurs qui listent les vues ou refont un extrait la refuseraient) ;
 *   - structure plus ancienne que data/schema.sql : `migrer(copie)` applique les migrations manquantes (scripts/db-preparer-contenu.mjs#migrerLaCopie) ;
 *   - plus récente : ErreurContenuFourni (le site de dev a reçu des migrations que la branche n'a pas : rebaser sur dev) ;
 *   - `exemples` (vrai par défaut ; faux pour HIDE_EXAMPLES=1) et aucune page d'exemple, migrations faites : `injecter(copie)` ajoute celles du dépôt
 *     (scripts/db-preparer-contenu.mjs#injecterLesPagesDExemple). Un contenu qui en a déjà n'est pas touché.
 * `migrer` et `injecter` ne sont appelés que s'il y a quelque chose à faire (lib/donnees.mjs#ouvrirBase les lance dans un processus à part, qui fait toute
 * la préparation : après une migration, la copie a déjà ses exemples et `injecter` n'est pas rappelé).
 * @param {string} copie
 * @param {{ racine: string, migrer: (copie: string) => void, injecter?: (copie: string) => void, exemples?: boolean }} o
 * @returns {{ vue_retiree: boolean, avant: number, apres: number, exemples_ajoutes: number }}
 */
export function preparerLaCopie(copie, { racine, migrer, injecter, exemples = true }) {
  const attendu = versionDuSchemaSql(readFileSync(join(racine, 'data', 'schema.sql'), 'utf8'));
  const db = new DatabaseSync(copie);
  let avant;
  let vue;
  let presents;
  try {
    vue = retirerLesVuesDuFichierFourni(db);
    avant = db.prepare('PRAGMA user_version').get().user_version;
    presents = compterLesExemples(db);
  } finally {
    db.close();
  }
  if (avant > attendu) {
    throw new ErreurContenuFourni(`${VARIABLE_DU_CONTENU} : le contenu fourni a la structure ${avant}, ce dépôt la structure ${attendu} : le site de dev a reçu des migrations `
      + 'que cette branche n’a pas. Rebasez la branche sur dev.');
  }
  if (avant < attendu) {
    migrer(copie);
    const relue = new DatabaseSync(copie, { readOnly: true });
    let apres;
    try {
      apres = relue.prepare('PRAGMA user_version').get().user_version;
    } finally {
      relue.close();
    }
    if (apres !== attendu) throw new ErreurContenuFourni(`${VARIABLE_DU_CONTENU} : la copie du contenu fourni est restée à la structure ${apres} après les migrations (attendu : ${attendu})`);
    presents = lireLesExemples(copie);
  }
  let ajoutes = 0;
  if (exemples && presents === 0) {
    if (!injecter) throw new ErreurContenuFourni(`${VARIABLE_DU_CONTENU} : le contenu fourni n’a aucune page d’exemple, et rien n’est prévu pour ajouter celles du dépôt`);
    injecter(copie);
    ajoutes = lireLesExemples(copie);
    if (ajoutes === 0) throw new ErreurContenuFourni(`${VARIABLE_DU_CONTENU} : les pages d’exemple du dépôt (${FICHIER_DES_PAGES_D_EXEMPLE.join('/')}) n’ont pas été ajoutées à la copie`);
  }
  return { vue_retiree: vue, avant, apres: attendu, exemples_ajoutes: ajoutes };
}

function lireLesExemples(copie) {
  const db = new DatabaseSync(copie, { readOnly: true });
  try {
    return compterLesExemples(db);
  } finally {
    db.close();
  }
}
