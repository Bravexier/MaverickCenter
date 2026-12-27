// Le format d'un lot de changements (lot 6 du chantier « la base du site de dev devient la source de vérité » : docs/chantier-base-de-dev.md, R274, R275 ;
// docs/serveur.md, « Lots de changements »). Un lot est un fichier d'opérations : table, ligne, valeur attendue avant, valeur après. Il vaut pour toute
// colonne que le site ne sait pas écrire, pas seulement pour les tables hors de l'édition ; il est essayé à blanc puis appliqué d'un bloc par le service
// (la suite du chantier) : ce module ne fait que le DÉCRIRE et le VALIDER, sans rien écrire ni ouvrir de base.
//
//   {
//     "format": "maverick-lot/1",                    // facultatif ; s'il est là, il vaut FORMAT_DU_LOT
//     "titre": "Redonner à la Corruption sa couleur", // lisible : c'est le résumé du lot au journal
//     "nature": "decision",                           // source | decision | migration | code (jamais « saisie » : un lot n'est pas une saisie du site)
//     "decision": "R275",                             // le numéro de la décision : présent si et seulement si nature = « decision »
//     "auteur": "…",                                  // libre, facultatif
//     "operations": [                                 // ordonnée ; le rang d'une opération (1, 2…) est sa place dans cette liste
//       { "table": "page", "cle": { "id": "magies/magie-de-la-corruption" }, "operation": "modifier", "avant": { "couleur": "rouge" }, "apres": { "couleur": "violet" } },
//       { "table": "page_tag", "cle": { "page_id": "a", "tag_id": 12 }, "operation": "inserer", "apres": { "page_id": "a", "tag_id": 12 } },
//       { "table": "alias", "cle": { "alias": "x" }, "operation": "supprimer", "avant": { "alias": "x", "page_id": "a" } }
//     ]
//   }
// Un numéro à donner : la clé entière d'une insertion (clé simple de type entier) s'écrit `{ "$numero": "a" }` ; le service donne le numéro à l'application
// (jamais avant : donnerLesNumeros) et le même jeton se réutilise ensuite, dans `apres` ou la clé d'une insertion à clé composée, d'une opération suivante
// du même lot. Un jeton n'est donné qu'une fois, et ne figure jamais dans `avant` ni dans la clé d'une modification ou d'une suppression.
// `cle` : l'objet de la clé primaire (toutes ses colonnes). `avant` : les valeurs attendues des colonnes touchées (la ligne entière pour « supprimer », hors
// les colonnes venues après le lot, qui valent alors NULL : COLONNES_VENUES_APRES ;
// absent pour « inserer »). `apres` : les valeurs écrites (absent pour « supprimer »). Même forme que `avant` / `apres` d'une ligne de `modification`
// (serveur/edition-journal.mjs) : les colonnes touchées seulement pour « modifier », la ligne entière pour « inserer ».
// Un mot-clé (migration 0136, docs/chantier-retrait-des-colonnes.md, §1 et §5) : la table `mot_cle` ne garde que `id`, `cle`, `verrou` et `monnaie_id`. Son nom,
// son adresse, sa définition, sa couleur et son icône sont ceux de son élément : sa page (`page.titre`, `definition`, `couleur`, `icone`), sinon son sort
// (`sort.nom`), sinon son repère (`repere.nom`, `adresse`, `definition`, `couleur`, `icone`), et un lot les corrige là. Une opération sur `mot_cle` garde
// pourtant `libelle`, `url`, `description`, `couleur` et `icone` comme colonnes LOGIQUES (COLONNES_LOGIQUES_DU_MOT_CLE), dans `avant` comme dans `apres` : un
// lot écrit avant la migration reste valide, le service compare ces valeurs à celles de l'élément et les écrit sur lui (insérer un mot-clé nu crée son
// repère ; le nom et l'adresse d'un mot-clé qui a une page ou un sort ne s'écrivent pas ; la définition, la couleur et l'icône d'un mot-clé de sort vont sur
// son sort, R309 (17)).
// `ancrage: { "redirige_vers": "<id de page>" }` sur la SUPPRESSION d'une `page` (R316) : son adresse et ses anciennes adresses mènent à cette page vivante.
// `ancrage` (décision R309, sur une opération de `mot_cle`, ou sur l'insertion d'une page de notion) : à l'insertion d'un mot-clé, `{ "table": "page" | "sort" |
// "type_sort", "id": …, "type": <id de catégorie> }` crée le mot-clé de cet élément, avec son type et son ancre (`apres` : id ; pour un type de sort, qui n'a
// pas de nom à lui, aussi libelle, le nom de son repère ; un lot d'avant la migration 0136 y donne libelle et url, qui doivent valoir ceux du mot-clé créé) ; sur « modifier » d'un mot-clé, `{ "aligner": true }` (lots d'avant la migration 0136
// seulement : plus rien ne se recopie) vérifie que le nom et l'adresse du mot-clé sont ceux de son élément (`apres` : libelle, url). À l'insertion
// d'une `page`, `{ "notion": true }` crée la page de notion d'un mot-clé (docs/chantier-pages-de-notion.md, §3) : `cle` { id: "guide/<nom>" }, `apres` : id, titre
// (le nom du mot-clé), mot_cle_id (son id, ou le jeton qu'une opération précédente donne), et rien d'autre ; le service écrit le reste (la définition, la
// couleur et l'icône du repère du mot-clé passent sur la page, et le repère part).
// Le type et les synonymes d'un mot-clé (migration 0137, docs/chantier-type-et-synonymes.md, §3) : le type est la colonne `mot_cle.categorie_id` (obligatoire), les synonymes
// sont ceux de l'élément du mot-clé (table `synonyme`). Un lot garde pourtant `mot_cle_categorie` et `mot_cle_synonyme` comme tables LOGIQUES (TABLES_LOGIQUES_DES_LOTS) :
// il les décrit comme avant (une ligne par type, une ligne par synonyme avec son `mot_cle_id`), et le service les traduit. Un mot-clé a toujours un seul type : la ligne
// insérée remplace la ligne retirée, et un mot-clé créé par le lot porte la ligne de son type.
//
// Pur : aucune dépendance au navigateur, à Astro ni à node:… (skill site-version-portable). La structure d'une table (colonnes, clé) vient de l'appelant,
// qui la lit dans sa base (PRAGMA table_info : serveur/edition-journal.mjs#structure) ; les valeurs actuelles aussi (comparerAvecLaBase).
import { CLASSES_DE_TABLES, classeDeLaTable, TABLES_HORS_REGLES } from './tables-de-la-base.mjs';
import { COLONNES_VIRTUELLES, ENTITES, TABLES } from './edition-modele.mjs';
import { operationDAujourdhui } from './lignes-d-avant-0154.mjs';
import { sansLesOperationsRetirees0159 } from './lignes-d-avant-0159.mjs';

/** Le format du fichier (un lot est refusé s'il en annonce un autre). */
export const FORMAT_DU_LOT = 'maverick-lot/1';

/**
 * Les natures d'une trace, au journal et à l'historique (migration 0127) : « saisie » (faite sur le site de dev), « source » (réimport d'une source),
 * « decision » (application d'une décision du propriétaire, avec son numéro), « migration » (changement de données du dépôt), « code » (recalcul après un
 * changement de code). La même liste que le CHECK de `modification_lot.nature` et de `historique_lot.nature` (test `lot-de-changements`).
 */
export const NATURES = Object.freeze(['saisie', 'source', 'decision', 'migration', 'code']);

/** La nature d'un lot de changements : toutes sauf « saisie », qui est une modification du site de dev, pas un fichier. */
export const NATURES_D_UN_LOT = Object.freeze(NATURES.filter((n) => n !== 'saisie'));

/** Les trois opérations d'un lot. */
export const OPERATIONS = Object.freeze(['inserer', 'modifier', 'supprimer']);

/**
 * Le lot reste ÉTEINT pour les tables que le service d'édition ne sait pas écrire (« Elle passe par le service d'édition dès que la table lui est
 * connue », chantier de la base de dev, lot 6, risque ; « Le lot reste éteint pour les tables hors édition jusqu'au lot 8 »). C'est le défaut de ce module
 * pur ; le service donne `ouvertHorsEdition: true` à `controlerLeLot` quand sa base est la source (le marqueur db/source du lot 8 : serveur/api.mjs#traiterLots),
 * et `controlerLeLot` refuse alors seulement ce que les contrôles de structure refusent.
 */
export const LOT_OUVERT_AUX_TABLES_HORS_EDITION = false;

/** Le numéro d'une décision : « R » et des chiffres (le CHECK de `modification_lot.decision`). */
const FORME_D_UNE_DECISION = /^R[0-9]+$/;

const CLES_DU_LOT = Object.freeze(['format', 'titre', 'nature', 'decision', 'auteur', 'operations']);
const CLES_D_UNE_OPERATION = Object.freeze(['table', 'cle', 'operation', 'avant', 'apres', 'ancrage']);
const TITRE_MAX = 200;

/** Les tables dont une ligne ancre un mot-clé par sa colonne `mot_cle_id` (décision R309, migration 0131). */
export const TABLES_ANCRABLES = Object.freeze(['page', 'sort', 'type_sort']);
const COLONNES_D_UNE_CREATION_ANCREE = Object.freeze(['id', 'libelle', 'url']);
const COLONNES_D_UN_ALIGNEMENT = Object.freeze(['libelle', 'url']);
/**
 * Les tables LOGIQUES d'un lot (migration 0137, docs/chantier-type-et-synonymes.md, §3) : le type d'un mot-clé et ses synonymes s'écrivent toujours comme des lignes de
 * `mot_cle_categorie` et de `mot_cle_synonyme`, que la base n'a plus (le type est la colonne `mot_cle.categorie_id`, les synonymes sont ceux de l'élément du mot-clé, table
 * `synonyme`) : les lots déjà déposés restent valides, et le service les traduit (serveur/edition-lots.mjs#traduire). Leur structure, quand la base ne l'a pas : colonnes, types,
 * clé et clés étrangères d'alors.
 */
export const TABLES_LOGIQUES_DES_LOTS = Object.freeze({
  mot_cle_categorie: Object.freeze({
    colonnes: Object.freeze(['mot_cle_id', 'categorie_id']),
    types: Object.freeze({ mot_cle_id: 'INTEGER', categorie_id: 'INTEGER' }),
    cle: Object.freeze(['mot_cle_id', 'categorie_id']),
    etrangeres: Object.freeze({ mot_cle_id: 'mot_cle', categorie_id: 'categorie_mot_cle' }),
  }),
  mot_cle_synonyme: Object.freeze({
    colonnes: Object.freeze(['id', 'mot_cle_id', 'libelle', 'libelle_cle', 'ordre']),
    types: Object.freeze({ id: 'INTEGER', mot_cle_id: 'INTEGER', libelle: 'TEXT', libelle_cle: 'TEXT', ordre: 'INTEGER' }),
    cle: Object.freeze(['id']),
    etrangeres: Object.freeze({ mot_cle_id: 'mot_cle' }),
  }),
});
/**
 * Les colonnes LOGIQUES d'une opération sur `mot_cle` (voir l'en-tête) : la migration 0136 les a retirées de la table, leur valeur se lit et s'écrit sur
 * l'élément du mot-clé (sa page, sinon son sort, sinon son repère). Un lot peut toujours les nommer ; une ligne ancienne du journal les porte encore.
 */
export const COLONNES_LOGIQUES_DU_MOT_CLE = Object.freeze(['libelle', 'url', 'description', 'couleur', 'icone']);
/**
 * Les colonnes qu'une migration a ajoutées, NULL permise, après que des lots ont été écrits et appliqués (migration 0136 : la définition, la couleur et
 * l'icône d'une page et d'un sort ; migration 0199 : les limites d'un bonus de don) : l'`avant` d'une suppression écrite avant elle ne les porte pas. Absentes de cet `avant`, elles valent NULL : le lot
 * ancien reste valide et annulable (R291), et un lot neuf qui les omet attend NULL, comparé comme s'il l'écrivait (`comparerAvecLaBase`).
 */
export const COLONNES_VENUES_APRES = Object.freeze({
  page: Object.freeze(['definition', 'couleur', 'icone']),
  sort: Object.freeze(['definition', 'couleur', 'icone']),
  don_bonus: Object.freeze(['arme_genre', 'posture_id', 'mesure', 'zone', 'type_degats_id']), // les limites d'un bonus (0199)
});
/**
 * Les colonnes OBLIGATOIRES qu'une migration a ajoutées après que des lots ont été écrits : l'`avant` d'une suppression d'avant ne les porte pas, et elles ne valent jamais
 * NULL (le type d'un mot-clé, migration 0137) : absentes de l'`avant`, elles ne se comparent pas (le lot ancien reste valide, comme pour `COLONNES_VENUES_APRES`).
 */
export const COLONNES_OBLIGATOIRES_VENUES_APRES = Object.freeze({ mot_cle: Object.freeze(['categorie_id']) });
/** Les colonnes que l'`avant` de la suppression d'une ligne de `table` doit nommer : toutes, hors celles venues après (`COLONNES_VENUES_APRES`). */
const colonnesDeLaSuppression = (table, s) => s.colonnes.filter((c) => !(COLONNES_VENUES_APRES[table] ?? []).includes(c) && !(COLONNES_OBLIGATOIRES_VENUES_APRES[table] ?? []).includes(c));
/**
 * Les colonnes d'une table telles qu'un lot peut les nommer : celles de la base, et pour `mot_cle` ses colonnes logiques ; pour une modification, les champs
 * virtuels de la saisie (lib/edition-modele.mjs#COLONNES_VIRTUELLES : le service les découpe vers les colonnes typées, 0168, 0170, 0176).
 */
const colonnesNommables = (table, s, operation) => {
  if (table === 'mot_cle') return [...new Set([...s.colonnes, ...COLONNES_LOGIQUES_DU_MOT_CLE])];
  return operation === 'modifier' && COLONNES_VIRTUELLES[table] ? [...new Set([...s.colonnes, ...COLONNES_VIRTUELLES[table]])] : s.colonnes;
};
/** Les colonnes qu'un lot donne à une page de notion (`ancrage: { notion: true }`) : le service écrit les autres. */
export const COLONNES_D_UNE_PAGE_DE_NOTION = Object.freeze(['id', 'titre', 'mot_cle_id']);

const estUnObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const estAbsent = (v) => v === undefined || v === null;
const egal = (a, b) => (a ?? null) === (b ?? null);
/** Un numéro à donner à l'application : `{ "$numero": "<jeton>" }`. */
export const estUnJeton = (v) => estUnObjet(v) && Object.keys(v).length === 1 && typeof v.$numero === 'string';
const FORME_D_UN_JETON = /^[A-Za-z0-9_-]{1,40}$/;
/** Deux valeurs d'un lot : égales, ou le même jeton. */
const memeValeur = (a, b) => (estUnJeton(a) && estUnJeton(b) ? a.$numero === b.$numero : egal(a, b));
const valeurSimple = (v) => v === null || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
const liste = (noms) => noms.map((n) => `« ${n} »`).join(', ');

/**
 * Les tables que le service d'édition sait écrire : celles de `TABLES` (colonnes modifiables) et d'`ENTITES` (création, suppression) de
 * `lib/edition-modele.mjs`, la seule liste : elle n'est pas recopiée ici.
 * @returns {Set<string>}
 */
export function tablesDeLEdition() {
  return new Set([...Object.keys(TABLES), ...Object.values(ENTITES).map((e) => e.table)]);
}

/**
 * Contrôle une nature et son numéro de décision (un lot, ou une trace du journal). Rend les messages (vide : valide). `saisie` : la nature « saisie »
 * est admise (une trace du journal) ; refusée pour un lot de changements.
 * @param {{ nature?: unknown, decision?: unknown }} trace
 * @param {{ saisie?: boolean }} [options]
 * @returns {string[]}
 */
export function controlerLaNature({ nature, decision } = {}, { saisie = false } = {}) {
  if (typeof nature !== 'string' || !NATURES.includes(nature)) return [`nature ${JSON.stringify(nature)} inconnue (attendu : ${liste(NATURES)})`];
  if (nature === 'saisie' && !saisie) {
    return [`nature « saisie » refusée : un lot de changements n'est pas une saisie du site de dev (attendu : ${liste(NATURES_D_UN_LOT)})`];
  }
  if (nature === 'decision') {
    if (typeof decision !== 'string' || !FORME_D_UNE_DECISION.test(decision)) {
      return [`nature « decision » : le numéro de la décision est attendu (« R » suivi de chiffres, ex. « R275 »), reçu ${JSON.stringify(decision ?? null)}`];
    }
    return [];
  }
  if (!estAbsent(decision)) return [`decision ${JSON.stringify(decision)} : un numéro de décision n'accompagne que la nature « decision » (reçu : « ${nature} »)`];
  return [];
}

/** Lit le texte d'un fichier de lot. Rend l'objet, ou lève une `Error` qui dit pourquoi le texte n'est pas du JSON. */
export function lireUnLot(texte) {
  let lot;
  try {
    lot = JSON.parse(texte);
  } catch (e) {
    throw new Error(`lot illisible : ce n'est pas du JSON (${e.message})`);
  }
  // un lot déposé avant les migrations 0153 et 0154 cite les capacités, attaques et types de carte de monstre par leur ancienne clé : traduite (lib/lignes-d-avant-0154.mjs) ; ses lignes sur une table retirée (page_entite, 0159) sont ôtées (lib/lignes-d-avant-0159.mjs)
  if (Array.isArray(lot?.operations)) return { ...lot, operations: sansLesOperationsRetirees0159(lot.operations.map(operationDAujourdhui)) };
  return lot;
}

/** Les clés de l'en-tête que `lot_de_changements` range en colonnes (migration 0181, constat F3 de la relecture du 2026-12-14) : elles font foi. */
const EN_TETE_EN_COLONNES = Object.freeze(['titre', 'nature', 'decision', 'auteur']);

/**
 * Le texte de `lot_de_changements.contenu` pour le lot déposé `corps` : le lot sans les clés d'en-tête que disent déjà les `colonnes` (titre, nature,
 * decision, auteur, telles qu'écrites dans la ligne). Une clé dont la valeur diffère de sa colonne au caractère près (un titre avec des blancs autour,
 * un auteur vide) reste dans le contenu ; une clé absente vaut NULL.
 */
export function contenuADeposer(corps, colonnes) {
  const contenu = { ...corps };
  for (const k of EN_TETE_EN_COLONNES) if (k in contenu && (contenu[k] ?? null) === (colonnes[k] ?? null)) delete contenu[k];
  return JSON.stringify(contenu);
}

/**
 * Le lot déposé d'une ligne de `lot_de_changements`, en texte JSON : l'en-tête lu dans ses colonnes (decision et auteur seulement s'ils sont dits), puis
 * `contenu`, qui l'emporte (une ligne d'avant la 0181 porte encore l'en-tête entier, identique ; une écriture qui diffère y est restée). Rend le contenu
 * tel quel s'il n'est pas un objet JSON (lireUnLot dira pourquoi).
 */
export function texteDuLotDepose(ligne) {
  let contenu;
  try {
    contenu = JSON.parse(ligne.contenu);
  } catch {
    return ligne.contenu;
  }
  if (!contenu || typeof contenu !== 'object' || Array.isArray(contenu)) return ligne.contenu;
  const enTete = {};
  for (const k of EN_TETE_EN_COLONNES) if (ligne[k] !== null && ligne[k] !== undefined) enTete[k] = ligne[k];
  return JSON.stringify({ ...enTete, ...contenu });
}

/**
 * Valide un lot de changements, sans rien écrire. Rend toutes les erreurs d'un coup, chacune avec le rang de l'opération à corriger (1 = la première ;
 * `null` : l'en-tête ou la liste).
 * @param {unknown} lot le lot (objet lu du fichier)
 * @param {object} options
 * @param {(table: string) => ({ colonnes: string[], cle: string[], etrangeres?: Record<string, string> } | null | undefined)} options.structure colonnes d'une table (dans l'ordre) et colonnes
 *   de sa clé primaire (dans l'ordre) ; `etrangeres` (facultatif) : colonne → table citée ; rend null pour une table qui n'existe pas
 * @param {Set<string>} [options.tablesEdition] les tables que le service d'édition sait écrire (défaut : `tablesDeLEdition()`)
 * @param {boolean} [options.ouvertHorsEdition] défaut `LOT_OUVERT_AUX_TABLES_HORS_EDITION`
 * @returns {{ valide: boolean, erreurs: { rang: number | null, message: string }[] }}
 */
export function controlerLeLot(lot, { structure, tablesEdition = tablesDeLEdition(), ouvertHorsEdition = LOT_OUVERT_AUX_TABLES_HORS_EDITION } = {}) {
  const erreurs = [];
  const refuser = (rang, message) => erreurs.push({ rang, message });
  const termine = () => ({ valide: erreurs.length === 0, erreurs });
  if (!estUnObjet(lot)) {
    refuser(null, 'le lot doit être un objet (titre, nature, operations)');
    return termine();
  }
  for (const cle of Object.keys(lot)) if (!CLES_DU_LOT.includes(cle)) refuser(null, `clé « ${cle} » inconnue dans l'en-tête (attendu : ${liste(CLES_DU_LOT)})`);
  if (lot.format !== undefined && lot.format !== FORMAT_DU_LOT) refuser(null, `format ${JSON.stringify(lot.format)} inconnu (attendu : « ${FORMAT_DU_LOT} »)`);
  if (typeof lot.titre !== 'string' || !lot.titre.trim()) refuser(null, 'titre : un texte lisible est attendu');
  else if (lot.titre.length > TITRE_MAX) refuser(null, `titre : ${TITRE_MAX} caractères au plus (reçu ${lot.titre.length})`);
  if (!estAbsent(lot.auteur) && (typeof lot.auteur !== 'string' || lot.auteur.length > TITRE_MAX)) refuser(null, `auteur : un texte de ${TITRE_MAX} caractères au plus, ou rien`);
  for (const message of controlerLaNature(lot)) refuser(null, message);
  if (!Array.isArray(lot.operations) || !lot.operations.length) {
    refuser(null, 'operations : une liste d\'au moins une opération est attendue');
    return termine();
  }

  const lignes = new Map(); // ligne (table + clé) → les opérations déjà vues dessus : { rang, operation, colonnes }
  const numeros = new Map(); // jeton → l'opération qui le donne (rang) : un jeton se donne une fois, avant de servir
  const tablesDesNumeros = new Map(); // jeton → la table dont il est la clé
  lot.operations.forEach((o, i) => {
    const rang = i + 1;
    const dit = (message) => refuser(rang, `opération ${rang} : ${message}`);
    if (!estUnObjet(o)) return dit('un objet est attendu (table, cle, operation…)');
    for (const cle of Object.keys(o)) if (!CLES_D_UNE_OPERATION.includes(cle)) dit(`clé « ${cle} » inconnue (attendu : ${liste(CLES_D_UNE_OPERATION)})`);
    if (!OPERATIONS.includes(o.operation)) dit(`operation ${JSON.stringify(o.operation ?? null)} inconnue (attendu : ${liste(OPERATIONS)})`);
    if (typeof o.table !== 'string' || !o.table) return dit('table : le nom d\'une table est attendu');
    // une table logique (migration 0137) que la base n'a plus se décrit par sa structure d'alors
    const s = structure(o.table) ?? TABLES_LOGIQUES_DES_LOTS[o.table] ?? null;
    if (!s) return dit(`table « ${o.table} » inexistante`);
    const classe = Object.hasOwn(TABLES_LOGIQUES_DES_LOTS, o.table) ? CLASSES_DE_TABLES.CONTENU : classeDeLaTable(o.table);
    if (classe !== CLASSES_DE_TABLES.CONTENU) return dit(`table « ${o.table} » : seules les tables de contenu se modifient par un lot (celle-ci est ${classe === null ? 'hors classement' : `« ${classe} »`})`);
    if (TABLES_HORS_REGLES.includes(o.table)) return dit(`table « ${o.table} » : les notes de version et l'historique sont des traces, jamais modifiées par un lot`);
    if (!ouvertHorsEdition && !tablesEdition.has(o.table)) {
      return dit(`table « ${o.table} » : le service d'édition ne sait pas encore l'écrire, et un lot ne vaut pour les tables hors édition qu'à partir du lot 8 du chantier de la base de dev`);
    }
    if (!s.cle.length) return dit(`table « ${o.table} » : sans clé primaire, une ligne ne peut pas être désignée`);

    // la clé : toutes les colonnes de la clé primaire, et elles seules, de valeurs simples et non nulles
    let cleValide = false;
    if (!estUnObjet(o.cle)) dit(`cle : l'objet de la clé primaire de « ${o.table} » est attendu (${liste(s.cle)})`);
    else {
      const manque = s.cle.filter((c) => !(c in o.cle));
      const enTrop = Object.keys(o.cle).filter((c) => !s.cle.includes(c));
      if (manque.length) dit(`cle : la clé primaire de « ${o.table} » est incomplète (manque ${liste(manque)})`);
      if (enTrop.length) dit(`cle : ${liste(enTrop)} ne ${enTrop.length > 1 ? 'sont' : 'est'} pas dans la clé primaire de « ${o.table} » (${liste(s.cle)})`);
      // un jeton `$numero` n'est admis que dans la clé d'une insertion
      const nulles = s.cle.filter((c) => c in o.cle && (o.cle[c] === null || !(valeurSimple(o.cle[c]) || (o.operation === 'inserer' && estUnJeton(o.cle[c])))));
      if (nulles.length) dit(`cle : ${liste(nulles)} doit être un texte ou un nombre${o.operation === 'inserer' ? ' (ou un numéro à donner : { "$numero": "a" })' : ''}`);
      cleValide = !manque.length && !enTrop.length && !nulles.length;
      // la clé entière simple d'une insertion se donne à l'application : jamais un numéro écrit à la main (un numéro n'est jamais redonné) ; sauf la clé qui
      // cite une autre table (`repere.mot_cle_id`, migration 0135 : l'id d'un mot-clé qui existe, pas un numéro à donner)
      if (cleValide && o.operation === 'inserer' && s.cle.length === 1 && s.types && /INT/.test(s.types[s.cle[0]] ?? '') && !s.etrangeres?.[s.cle[0]] && !estUnJeton(o.cle[s.cle[0]])) {
        return dit(`cle : la clé entière « ${s.cle[0]} » de « ${o.table} » se donne à l'application (un numéro n'est jamais redonné) : écrivez { "$numero": "a" } à la place de ${JSON.stringify(o.cle[s.cle[0]])}`);
      }
      if (cleValide) {
        for (const c of s.cle.filter((k) => estUnJeton(o.cle[k]))) {
          const jeton = o.cle[c].$numero;
          const entier = /INT/.test(s.types?.[c] ?? 'INTEGER');
          // une clé composée ne DONNE pas un numéro : elle reprend celui qu'une insertion précédente a donné (la table de liaison d'une ligne créée par le même lot)
          const repris = s.cle.length > 1 && numeros.has(jeton);
          // la colonne qui reprend le numéro cite la table qui l'a donné (quand l'appelant donne les clés étrangères : `structure(table).etrangeres`, colonne → table citée)
          const donneur = tablesDesNumeros.get(jeton);
          const autreTable = repris && s.etrangeres && s.etrangeres[c] !== donneur;
          const faute = autreTable ? `le numéro « ${jeton} » est donné pour « ${donneur} » : la colonne « ${c} » de « ${o.table} » ne cite pas cette table`
            : !FORME_D_UN_JETON.test(jeton) ? `le numéro « ${jeton} » s'écrit avec des lettres, des chiffres, « _ » ou « - » (40 au plus)`
            : repris ? null
              : s.cle.length !== 1 || !entier ? `un numéro ne se donne que pour la clé entière d'une table à clé simple (« ${o.table} » : ${liste(s.cle)})`
                : numeros.has(jeton) ? `le numéro « ${jeton} » est déjà donné par l'opération ${numeros.get(jeton)}` : null;
          if (faute) return dit(`cle : ${faute}`); // la suite de l'opération n'est pas jugée : une seule erreur par faute
          if (!repris) {
            numeros.set(jeton, rang);
            tablesDesNumeros.set(jeton, o.table);
          }
        }
      }
    }

    // les valeurs, selon l'opération
    const colonnesTouchees = controlerLesValeurs(o, s, dit, numeros, rang);
    if (o.ancrage !== undefined) controlerLAncrage(o, dit);
    if (!cleValide || !colonnesTouchees) return;

    // deux opérations ne touchent pas la même ligne et colonne (une insertion ou une suppression touche toute la ligne)
    const ligne = JSON.stringify([o.table, ...s.cle.map((c) => o.cle[c])]);
    for (const vue of lignes.get(ligne) ?? []) {
      const commune = [...colonnesTouchees].find((c) => vue.colonnes.has(c));
      if (vue.operation !== 'modifier' || o.operation !== 'modifier') {
        dit(`la ligne de « ${o.table} » ${JSON.stringify(o.cle)} est déjà touchée par l'opération ${vue.rang} (${vue.operation}) : une seule opération par ligne, hors deux « modifier » de colonnes différentes`);
      } else if (commune !== undefined) {
        dit(`la colonne « ${commune} » de « ${o.table} » ${JSON.stringify(o.cle)} est déjà modifiée par l'opération ${vue.rang}`);
      }
    }
    if (!lignes.has(ligne)) lignes.set(ligne, []);
    lignes.get(ligne).push({ rang, operation: o.operation, colonnes: colonnesTouchees });
  });
  // la cible d'une redirection ne part pas dans le même lot
  lot.operations.forEach((o, i) => {
    const cible = estUnObjet(o) && o.table === 'page' && o.operation === 'supprimer' && estUnObjet(o.ancrage) ? o.ancrage.redirige_vers : null;
    if (typeof cible !== 'string') return;
    const rang = lot.operations.findIndex((x) => estUnObjet(x) && x.table === 'page' && x.operation === 'supprimer' && x.cle?.id === cible);
    if (rang >= 0) refuser(i + 1, `opération ${i + 1} : ancrage : la page « ${cible} », cible de la redirection, est supprimée par l'opération ${rang + 1}`);
  });
  return termine();
}

/** `ancrage` d'une opération (voir l'en-tête) : une création ancrée ou un alignement de `mot_cle`, ou une page de notion, rien d'autre. Dit chaque faute. */
function controlerLAncrage(o, dit) {
  const a = o.ancrage;
  const horsDe = (permises) => Object.keys(estUnObjet(o.apres) ? o.apres : {}).filter((c) => !permises.includes(c));
  if (o.table === 'page') {
    controlerLaPageDeNotion(o, dit, horsDe);
  } else if (o.table !== 'mot_cle' || !['inserer', 'modifier'].includes(o.operation)) {
    dit('ancrage : il ne se pose que sur l\'insertion ou la modification d\'un mot-clé, ou sur l\'insertion d\'une page de notion');
  } else if (!estUnObjet(a)) {
    dit('ancrage : un objet est attendu');
  } else if (o.operation === 'modifier') {
    if (Object.keys(a).length !== 1 || a.aligner !== true) dit('ancrage : sur une modification, seul { "aligner": true } est admis');
    const autres = horsDe(COLONNES_D_UN_ALIGNEMENT);
    if (autres.length) dit(`ancrage : un alignement n'écrit que ${liste(COLONNES_D_UN_ALIGNEMENT)} (reçu ${liste(autres)})`);
  } else {
    const enTrop = Object.keys(a).filter((c) => !['table', 'id', 'type'].includes(c));
    if (enTrop.length) dit(`ancrage : ${liste(enTrop)} inconnu (attendu : « table », « id », « type »)`);
    if (!TABLES_ANCRABLES.includes(a.table)) dit(`ancrage : table ${JSON.stringify(a.table ?? null)} (attendu : ${liste(TABLES_ANCRABLES)})`);
    if (typeof a.id !== 'string' || !a.id) dit('ancrage : « id » est l\'identifiant de l\'élément (un texte)');
    if (!Number.isInteger(a.type) || a.type < 1) dit('ancrage : « type » est l\'id d\'une catégorie (un entier)');
    const autres = horsDe(COLONNES_D_UNE_CREATION_ANCREE);
    if (autres.length) dit(`ancrage : une création ancrée n'écrit que ${liste(COLONNES_D_UNE_CREATION_ANCREE)} (reçu ${liste(autres)})`);
  }
}

/**
 * `ancrage` sur la SUPPRESSION d'une page (R316) : `{ "redirige_vers": "<id d'une page>" }` — l'adresse de la page supprimée, et celles qu'elle avait eues, mènent à cette
 * page vivante (lignes de `page_ancienne_adresse` écrites par le service). La cible est une autre page ; le service refuse si elle n'existe pas (contrôlé à l'application).
 */
function controlerLaRedirection(o, dit) {
  const a = o.ancrage;
  if (!estUnObjet(a) || Object.keys(a).length !== 1 || typeof a.redirige_vers !== 'string' || !a.redirige_vers) {
    return dit('ancrage : sur la suppression d\'une page, seul { "redirige_vers": "<id de la page vivante>" } est admis');
  }
  if (a.redirige_vers === o.cle?.id) dit('ancrage : une page ne se redirige pas vers elle-même');
}

/** `ancrage` sur une `page` : seule l'insertion d'une page de notion, `{ "notion": true }`, avec son id dans le guide, son titre et son mot-clé. Dit chaque faute. */
function controlerLaPageDeNotion(o, dit, horsDe) {
  const a = o.ancrage;
  if (o.operation === 'supprimer') return controlerLaRedirection(o, dit);
  if (o.operation !== 'inserer') return dit('ancrage : sur une page, seule l\'insertion d\'une page de notion est admise ({ "notion": true })');
  if (!estUnObjet(a) || Object.keys(a).length !== 1 || a.notion !== true) dit('ancrage : sur une page, seul { "notion": true } est admis');
  const autres = horsDe(COLONNES_D_UNE_PAGE_DE_NOTION);
  if (autres.length) dit(`ancrage : une page de notion n'écrit que ${liste(COLONNES_D_UNE_PAGE_DE_NOTION)} (reçu ${liste(autres)}), le service écrit le reste`);
  const apres = estUnObjet(o.apres) ? o.apres : {};
  if (typeof o.cle?.id !== 'string' || !/^guide\/[a-z0-9]/.test(o.cle.id)) dit('ancrage : une page de notion est une page du guide (« id » : guide/<nom>)');
  if (typeof apres.titre !== 'string' || !apres.titre.trim()) dit('ancrage : « titre » est le nom du mot-clé (un texte)');
  if (!(Number.isInteger(apres.mot_cle_id) && apres.mot_cle_id >= 1) && !estUnJeton(apres.mot_cle_id)) {
    dit('ancrage : « mot_cle_id » est l\'id du mot-clé de la page (un entier, ou le numéro qu\'une opération précédente donne)');
  }
}

/**
 * Les valeurs `avant` et `apres` d'une opération contre les colonnes de la table. Rend l'ensemble des colonnes touchées (toutes, pour une insertion ou une
 * suppression), ou null si une erreur a été dite.
 */
function controlerLesValeurs(o, s, dit, numeros, rang) {
  const { operation } = o;
  // un jeton déjà donné par une opération précédente se réutilise dans `apres` (jamais dans `avant`, qui dit ce que la base porte AVANT le lot)
  const jetonDonne = (v) => estUnJeton(v) && numeros.has(v.$numero) && numeros.get(v.$numero) <= rang;
  const decrire = (valeurs, nom) => {
    if (!estUnObjet(valeurs) || !Object.keys(valeurs).length) {
      dit(`${nom} : un objet de valeurs est attendu (les colonnes de « ${o.table} »)`);
      return null;
    }
    let bon = true;
    // les colonnes logiques d'un mot-clé sont admises : le service les traduit vers l'élément, un lot d'avant la migration 0136 n'est pas refusé avant
    const nommables = colonnesNommables(o.table, s, operation);
    const inconnues = Object.keys(valeurs).filter((c) => !nommables.includes(c));
    if (inconnues.length) {
      dit(`${nom} : colonne ${liste(inconnues)} inexistante dans « ${o.table} »`);
      bon = false;
    }
    const permis = (v) => valeurSimple(v) || (nom === 'apres' && jetonDonne(v));
    const mal = Object.keys(valeurs).filter((c) => !permis(valeurs[c]));
    if (mal.length) {
      const jetons = mal.filter((c) => estUnJeton(valeurs[c]));
      if (jetons.length) dit(`${nom} : ${liste(jetons)} ${jetons.length > 1 ? 'portent' : 'porte'} un numéro que ${nom === 'apres' ? 'nulle opération précédente ne donne' : 'cette valeur ne peut pas citer (il se donne à l\'application)'}`);
      if (mal.length > jetons.length) dit(`${nom} : ${liste(mal.filter((c) => !estUnJeton(valeurs[c])))} doit valoir un texte, un nombre ou null`);
      bon = false;
    }
    return bon ? Object.keys(valeurs) : null;
  };
  const cleEgale = (valeurs, nom) => {
    const autres = s.cle.filter((c) => estUnObjet(o.cle) && c in o.cle && c in valeurs && !memeValeur(valeurs[c], o.cle[c]));
    if (autres.length) dit(`${nom} : ${liste(autres)} ne valent pas la clé de l'opération`);
    return !autres.length;
  };
  if (operation === 'inserer') {
    if (!estAbsent(o.avant)) dit('avant : une insertion n\'a pas de valeur attendue avant (à retirer)');
    const colonnes = decrire(o.apres, 'apres');
    if (!colonnes) return null;
    const manque = s.cle.filter((c) => !colonnes.includes(c));
    if (manque.length) {
      dit(`apres : la ligne insérée doit porter sa clé (manque ${liste(manque)})`);
      return null;
    }
    return cleEgale(o.apres, 'apres') && estAbsent(o.avant) ? new Set(s.colonnes) : null;
  }
  if (operation === 'supprimer') {
    if (!estAbsent(o.apres)) dit('apres : une suppression n\'a pas de valeur après (à retirer)');
    const colonnes = decrire(o.avant, 'avant');
    if (!colonnes) return null;
    const manque = colonnesDeLaSuppression(o.table, s).filter((c) => !colonnes.includes(c));
    if (manque.length) {
      dit(`avant : la ligne supprimée est attendue en entier (manque ${liste(manque)})`);
      return null;
    }
    return cleEgale(o.avant, 'avant') && estAbsent(o.apres) ? new Set(s.colonnes) : null;
  }
  if (operation === 'modifier') {
    const colonnesAvant = decrire(o.avant, 'avant');
    const colonnesApres = decrire(o.apres, 'apres');
    if (!colonnesAvant || !colonnesApres) return null;
    const sansAvant = colonnesApres.filter((c) => !colonnesAvant.includes(c));
    const sansApres = colonnesAvant.filter((c) => !colonnesApres.includes(c));
    if (sansAvant.length) dit(`avant : la valeur attendue de ${liste(sansAvant)} manque (chaque colonne de apres a la sienne)`);
    if (sansApres.length) dit(`apres : la valeur écrite de ${liste(sansApres)} manque (chaque colonne de avant a la sienne)`);
    const dansLaCle = colonnesApres.filter((c) => s.cle.includes(c));
    if (dansLaCle.length) dit(`apres : ${liste(dansLaCle)} fait partie de la clé primaire, qui ne change pas`);
    const inchangees = colonnesApres.filter((c) => colonnesAvant.includes(c) && egal(o.avant[c], o.apres[c]));
    if (inchangees.length) dit(`${liste(inchangees)} : avant et apres sont identiques, il n'y a rien à modifier`);
    return sansAvant.length || sansApres.length || dansLaCle.length || inchangees.length ? null : new Set(colonnesApres);
  }
  return null; // operation inconnue : déjà dite
}

const APPLICABLE = 'applicable';
const CHANGEE = 'changee';
/** Ce que `comparerAvecLaBase` rend pour chaque opération : écrivable telle quelle, ou « changée entre-temps » (le site prime : elle n'est pas écrite). */
export const ETATS_D_UNE_OPERATION = Object.freeze({ APPLICABLE, CHANGEE });

/**
 * Compare les valeurs attendues d'un lot (`avant`) à la base actuelle : c'est ce que l'essai à blanc montrera. Le site prime : une opération dont la
 * ligne ou la valeur a changé depuis n'est pas écrite, elle est listée avec ce que la base porte maintenant. Le lot est supposé valide (`controlerLeLot`).
 *   - « inserer » : applicable si la ligne n'existe pas, sinon changée (`raison: 'ligne_existante'`) ;
 *   - « modifier » : applicable si la ligne existe et que chaque colonne de `avant` vaut ce qui est attendu, sinon changée (`ligne_absente` ou
 *     `valeur_changee`, avec `ecarts`) ;
 *   - « supprimer » : applicable si la ligne existe et vaut encore `avant` en entier, sinon changée.
 * @param {{ operations: object[] }} lot
 * @param {(table: string, cle: object) => (object | null | undefined)} lireLigne la ligne actuelle de la table (null si elle n'existe pas)
 * @returns {{ operations: { rang: number, table: string, cle: object, operation: string, etat: string, raison: string | null,
 *   ecarts: { colonne: string, attendue: unknown, actuelle: unknown }[] }[], applicables: number, changees: number }}
 */
export function comparerAvecLaBase(lot, lireLigne) {
  const operations = lot.operations.map((o, i) => {
    const actuelle = lireLigne(o.table, o.cle) ?? null;
    const sortie = { rang: i + 1, table: o.table, cle: o.cle, operation: o.operation, etat: APPLICABLE, raison: null, ecarts: [] };
    const changee = (raison) => ({ ...sortie, etat: CHANGEE, raison });
    if (o.operation === 'inserer') return actuelle ? changee('ligne_existante') : sortie;
    if (!actuelle) return changee('ligne_absente');
    // une colonne venue après le lot, absente de l'avant d'une suppression, est attendue NULL (COLONNES_VENUES_APRES)
    const venues = o.operation === 'supprimer' ? (COLONNES_VENUES_APRES[o.table] ?? []).filter((c) => !Object.hasOwn(o.avant, c) && Object.hasOwn(actuelle, c)) : [];
    for (const [colonne, attendue] of [...Object.entries(o.avant), ...venues.map((c) => [c, null])]) {
      if (!egal(actuelle[colonne], attendue)) sortie.ecarts.push({ colonne, attendue, actuelle: actuelle[colonne] ?? null });
    }
    return sortie.ecarts.length ? changee('valeur_changee') : sortie;
  });
  const changees = operations.filter((o) => o.etat === CHANGEE).length;
  return { operations, applicables: operations.length - changees, changees };
}

/** Le lot porte-t-il des numéros à donner ? */
export const aDesNumeros = (lot) => (lot?.operations ?? []).some((o) => estUnObjet(o?.cle) && Object.values(o.cle).some(estUnJeton));

/**
 * Donne les numéros d'un lot (valide : `controlerLeLot`) : chaque jeton `{ "$numero": "a" }` devient le numéro suivant de sa table et de sa colonne, dans
 * l'ordre des opérations (un lot qui insère trois lignes d'une table reçoit trois numéros consécutifs). Rend le lot résolu (un nouvel objet, le lot reçu
 * n'est pas touché) et la liste des numéros donnés. Aucun numéro n'est choisi ici : `depart(table, colonne)` rend le plus haut numéro déjà connu (le
 * service y met son plafond `numero_donne`, le maximum de la colonne et les traces du journal et de l'historique : un numéro n'est jamais redonné).
 * @param {{ operations: object[] }} lot
 * @param {(table: string, colonne: string) => number} depart
 * @returns {{ lot: object, numeros: { jeton: string, table: string, colonne: string, numero: number }[] }}
 */
export function donnerLesNumeros(lot, depart) {
  const derniers = new Map(); // table + colonne → le dernier numéro donné par ce lot
  const donnes = new Map(); // jeton → numéro
  const numeros = [];
  for (const o of lot.operations) {
    if (o.operation !== 'inserer' || !estUnObjet(o.cle)) continue;
    for (const [colonne, v] of Object.entries(o.cle)) {
      if (!estUnJeton(v) || donnes.has(v.$numero)) continue; // une clé composée reprend le numéro déjà donné (controlerLeLot)
      const cle = JSON.stringify([o.table, colonne]);
      const numero = (derniers.get(cle) ?? depart(o.table, colonne)) + 1;
      derniers.set(cle, numero);
      donnes.set(v.$numero, numero);
      numeros.push({ jeton: v.$numero, table: o.table, colonne, numero });
    }
  }
  const remplacer = (valeurs) => (estUnObjet(valeurs) ? Object.fromEntries(Object.entries(valeurs).map(([c, v]) => [c, estUnJeton(v) ? donnes.get(v.$numero) : v])) : valeurs);
  const operations = lot.operations.map((o) => ({ ...o, ...(o.cle === undefined ? {} : { cle: remplacer(o.cle) }), ...(o.apres === undefined ? {} : { apres: remplacer(o.apres) }) }));
  return { lot: { ...lot, operations }, numeros };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Annuler un lot (lot 6 du chantier de la base de dev, R274, R275, garde-fou 11 ; serveur/edition-lots.mjs#annuler)
// ---------------------------------------------------------------------------------------------------------------------------------------------

/**
 * L'effet net d'un lot du journal, ligne par ligne : ce que le lot a fait de chaque ligne de table entre le début et la fin (le service écrit plusieurs
 * fois la même ligne : une clé recalculée après une insertion, deux colonnes écrites par deux opérations). Les lignes sont celles de `modification` (ou de
 * `historique_modification`) du lot, dans l'ordre des rangs : { rang, table, cle, operation, avant, apres } (`avant` / `apres` : objets, ou null).
 *   - `inserer` : le lot a créé la ligne (`fin` : la ligne entière telle que le lot l'a laissée) ; annuler la supprime ;
 *   - `supprimer` : le lot a retiré la ligne (`origine` : la ligne entière d'avant) ; annuler la réinsère ;
 *   - `modifier` : le lot a changé des colonnes (`origine` : leur valeur d'avant le lot, `fin` : celle que le lot a laissée) ; annuler les remet ;
 *   - rien : une ligne créée puis supprimée par le même lot, ou dont chaque colonne est revenue à sa valeur, n'est pas rendue.
 * `rang` est celui de la première ligne du journal qui touche la ligne de table (l'ordre de l'annulation s'en sert).
 * @param {{ rang: number, table: string, cle: object, operation: string, avant: object | null, apres: object | null }[]} lignes
 * @returns {{ rang: number, table: string, cle: object, genre: 'inserer' | 'supprimer' | 'modifier', origine: object | null, fin: object | null }[]}
 */
export function effetNetDuLot(lignes) {
  const parLigne = new Map();
  for (const l of [...lignes].sort((a, b) => a.rang - b.rang)) {
    const k = JSON.stringify([l.table, l.cle]);
    let e = parLigne.get(k);
    const premiere = !e;
    if (premiere) parLigne.set(k, (e = { rang: l.rang, table: l.table, cle: l.cle, origine: null, fin: null }));
    if (l.operation === 'inserer') {
      if (premiere) e.origine = null;
      e.fin = { ...l.apres };
    } else if (l.operation === 'modifier') {
      if (premiere) e.origine = {};
      if (e.origine !== null) for (const [c, v] of Object.entries(l.avant ?? {})) if (!(c in e.origine)) e.origine[c] = v;
      e.fin = { ...(e.fin ?? {}), ...l.apres };
    } else {
      if (premiere) e.origine = { ...l.avant };
      else if (e.origine !== null) for (const [c, v] of Object.entries(l.avant ?? {})) if (!(c in e.origine)) e.origine[c] = v;
      e.fin = null;
    }
  }
  const nets = [];
  for (const e of parLigne.values()) {
    if (e.origine === null && e.fin === null) continue;
    if (e.origine === null) nets.push({ ...e, genre: 'inserer' });
    else if (e.fin === null) nets.push({ ...e, genre: 'supprimer' });
    else {
      const colonnes = Object.keys(e.fin).filter((c) => !egal(e.origine[c], e.fin[c]));
      if (colonnes.length) {
        nets.push({ ...e, genre: 'modifier', origine: Object.fromEntries(colonnes.map((c) => [c, e.origine[c] ?? null])), fin: Object.fromEntries(colonnes.map((c) => [c, e.fin[c] ?? null])) });
      }
    }
  }
  return nets.sort((a, b) => a.rang - b.rang);
}

/**
 * L'effet net d'un lot (`effetNetDuLot`) sur une base où `mot_cle` n'a plus les colonnes `retirees` (migration 0136 ; le journal, lui, n'est jamais
 * réécrit : docs/chantier-retrait-des-colonnes.md, §6). Chaque ligne de `mot_cle` qui en porte une est ramenée aux colonnes que la table a encore : la
 * comparaison (`jugerLAnnulation`) et l'écriture de l'annulation les ignorent. Elle garde `retirees` (les colonnes écartées) et `brut` ({ origine, fin } tels
 * que le journal les note : ce que la page montre, ce dont le repère d'un mot-clé remis se refait). Une ligne modifiée qui n'écrivait que ces colonnes reste
 * dans la liste, sans rien à remettre sur le mot-clé (`neResteRienARemettre`) : son numéro ne change pas, et l'annulation la remet sur l'élément du mot-clé
 * (serveur/edition-lots.mjs#versLElementDuMotCle, R291), ou dit pourquoi il n'y a rien à remettre.
 * @param {ReturnType<typeof effetNetDuLot>} nets
 * @param {readonly string[]} [retirees] les colonnes que `mot_cle` n'a plus dans cette base (aucune : la liste est rendue telle quelle)
 */
export function sansLesColonnesRetirees(nets, retirees = COLONNES_LOGIQUES_DU_MOT_CLE) {
  if (!retirees.length) return nets;
  const garder = (valeurs) => (valeurs === null ? null : Object.fromEntries(Object.entries(valeurs).filter(([c]) => !retirees.includes(c))));
  return nets.map((n) => {
    if (n.table !== 'mot_cle') return n;
    const ecartees = retirees.filter((c) => Object.hasOwn(n.origine ?? {}, c) || Object.hasOwn(n.fin ?? {}, c));
    return ecartees.length ? { ...n, origine: garder(n.origine), fin: garder(n.fin), retirees: ecartees, brut: { origine: n.origine, fin: n.fin } } : n;
  });
}

/**
 * Une ligne modifiée de `mot_cle`, d'avant la migration 0136, dont l'annulation n'a plus rien à remettre SUR LE MOT-CLÉ : elle n'écrivait que des colonnes
 * retirées, et au plus la clé, qui se calcule d'après le nom (R232) et ne s'écrit jamais. Ses champs se remettent sur l'élément du mot-clé quand il les reçoit.
 */
export const neResteRienARemettre = (net) => net.table === 'mot_cle' && net.genre === 'modifier' && Boolean(net.retirees?.length) && Object.keys(net.fin).every((c) => c === 'cle');

/**
 * Juge ce que l'annulation ferait d'une ligne de `effetNetDuLot`, d'après la ligne actuelle de la base : une valeur n'est remise que si elle vaut encore ce que
 * le lot a écrit (le site prime : une valeur changée depuis est gardée, avec ce que la base porte).
 *   - `modifier` : colonne par colonne : `remises` (vaut `fin` : on remet `origine`), `deja` (vaut déjà `origine`), `gardees` (autre chose : `trouvee`) ;
 *   - `inserer` : la ligne est supprimée seulement si elle vaut encore, en entier, ce que le lot a inséré (`remises` = toutes les colonnes) ; absente :
 *     `deja` ; différente : `gardees` ;
 *   - `supprimer` : la ligne est réinsérée seulement si elle est encore absente (`remises` = toutes les colonnes) ; présente et identique : `deja` ;
 *     présente et différente : `gardees`.
 * `etat` : `remise` (au moins une valeur à remettre), `gardee` (rien à remettre, au moins une valeur gardée), `deja` (rien à faire).
 * @param {{ genre: string, origine: object | null, fin: object | null }} net une ligne de `effetNetDuLot`
 * @param {object | null | undefined} actuelle la ligne actuelle de la table (null : absente)
 * @returns {{ etat: 'remise' | 'gardee' | 'deja', remises: string[], deja: string[], gardees: { colonne: string, ecrite: unknown, avant: unknown, trouvee: unknown }[], raison: string | null }}
 */
export function jugerLAnnulation(net, actuelle) {
  const remises = [];
  const deja = [];
  const gardees = [];
  let raison = null;
  const classer = (colonne, courante, ecrite, avant) => {
    if (egal(courante, ecrite)) remises.push(colonne);
    else if (egal(courante, avant)) deja.push(colonne);
    else gardees.push({ colonne, ecrite: ecrite ?? null, avant: avant ?? null, trouvee: courante ?? null });
  };
  if (net.genre === 'modifier') {
    if (!actuelle) raison = 'ligne_absente';
    for (const c of Object.keys(net.fin)) {
      if (!actuelle) gardees.push({ colonne: c, ecrite: net.fin[c] ?? null, avant: net.origine[c] ?? null, trouvee: null });
      else classer(c, actuelle[c], net.fin[c], net.origine[c]);
    }
  } else if (net.genre === 'inserer') {
    const colonnes = Object.keys(net.fin);
    if (!actuelle) {
      raison = 'ligne_absente';
      deja.push(...colonnes);
    } else {
      const ecarts = colonnes.filter((c) => !egal(actuelle[c], net.fin[c]));
      if (ecarts.length) {
        raison = 'ligne_changee';
        for (const c of ecarts) gardees.push({ colonne: c, ecrite: net.fin[c] ?? null, avant: null, trouvee: actuelle[c] ?? null });
      } else remises.push(...colonnes);
    }
  } else if (!actuelle) {
    remises.push(...Object.keys(net.origine));
  } else {
    const colonnes = Object.keys(net.origine);
    const ecarts = colonnes.filter((c) => !egal(actuelle[c], net.origine[c]));
    if (ecarts.length) {
      raison = 'ligne_existante';
      for (const c of ecarts) gardees.push({ colonne: c, ecrite: null, avant: net.origine[c] ?? null, trouvee: actuelle[c] ?? null });
    } else deja.push(...colonnes);
  }
  return { etat: remises.length ? 'remise' : gardees.length ? 'gardee' : 'deja', remises, deja, gardees, raison };
}
