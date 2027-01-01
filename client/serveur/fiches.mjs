// Fiches de personnages dans la base vivante, au format de src/lib/fiche-format.mjs (docs/serveur.md, « Une fiche en JSON »).
// Deux natures (décision R318, étape E8) : le PRÉTIRÉ, qui n'est à personne et que tout visiteur voit et écrit comme avant (R307 ; la porte du site de dev
// reste celle des écritures), et la fiche d'un JOUEUR, rangée à un compte (`proprietaire_id`) et vue de qui `v_personnage_visible` l'ouvre (d'après
// `utilisateur.niveau` et la visibilité « Visible par » : tous, mj, privée). L'appelant est la session de la requête (`appelantDe`) ; sans session
// (SANS_SESSION : clé de lecture, visiteur de la production), il ne voit et n'écrit que les prétirés, exactement comme avant. Une fiche de joueur qu'il
// ne voit pas n'existe pas pour lui (404). Ce que la base contrôle (types, bornes, références aux règles) refuse
// l'enregistrement ; les règles de v_personnage_controle sont rendues avec la fiche : elles signalent, elles n'empêchent jamais d'enregistrer (la fiche
// n'a plus de statut « validé » qui les rendait bloquantes : demande du propriétaire, migration 0038).
import { randomUUID } from 'node:crypto';
import {
  CHAMPS_DU_SORT_PREPARE, COLONNES_JSON_DE_PARTIE, LIEUX_DES_OBJETS, SOUS_OBJETS_DE_LA_FICHE, TABLES_D_OBJETS_D_AVANT, colonnesDeLaSourceDeMaitrise, armuresAvecArmure, bouclierAvecMatiere, bouclierSansSesMateriaux, entrainementAvecLignes, CHAMP_VERSION, COLONNES_DU_SERVICE, COLONNES_RETIREES, PARTIES_DE_FICHE, ficheVide, livresAvecLivresDesSorts,
  maitrisesAvecChoix, materiauxDuBouclierDAvant, nmDuMjAvecCadeaux, progressionAvecGains, sansPartiesRetirees, IMAGES_DE_LA_FICHE, dieuChoisiHorsDesDieux,
} from '../src/lib/fiche-format.mjs';
import { melangeDeDieux, estReponseSeule } from '../src/lib/dieux-seuls.mjs';
import { memeTag, verifierLeTag } from '../src/lib/galerie.mjs';
import { ecrireLaBiographie, lireLImage, purgerLesImages, rangerLImage, refusDeLImage } from './fiches-biographie.mjs';
import { cadrageDe, dimensionsDuPortrait, empreinte, estUnPortrait, octetsDuPortrait, styleDuCadrage } from '../src/lib/portrait.mjs';
import { clesRompues } from './base-vivante.mjs';
import { noterLesRetraits, nouveauxRetraitsDeFiches, retirerLesArmuresHorsRegle } from './fiches-retraits.mjs';
import { poidsPortableDeLaBase } from '../src/lib/poids-portable-db.mjs';
import { aLaGalerie, ecrireLeTag, idDeLaPlace, lireLaLigne, moderer, noterLeDepot, peutChangerLeTag, placeDeLImage, placeDuPortrait, retenirLImageDuSite, retenirLesImagesDeBiographie, tagDe, tagDuPortrait } from './galerie-tags.mjs';
import { instant } from './instant.mjs';
import { ErreurHttp, empreinteCourte } from './partage.mjs';

/**
 * Valeur de départ d'une colonne que les règles ont retirée (COLONNES_RETIREES) quand la base vivante l'a encore : le service retombe sur sa base
 * d'avant si la reconstruction échoue (docs/serveur.md), et cette base exigerait la colonne (NOT NULL) à chaque création.
 */
const DEPART_DES_COLONNES_RETIREES = Object.freeze({ statut: 'brouillon' });
/** De même pour une table de détail : l'acquis saisi d'une compétence (décision R104, migration 0062 : il se calcule), NOT NULL dans une base d'avant. */
const DEPART_DES_COLONNES_RETIREES_DE_DETAIL = Object.freeze({ personnage_competence: Object.freeze({ acquis: 0 }) });

/**
 * Colonnes que les règles ont ajoutées à la section 13, par table, avec leur valeur de départ (celle d'une fiche vide) : celles de la migration 0045
 * (gains de niveau en deux totaux, R73 ; durabilité d'une arme, R74 ; son entraînement en texte, R71, retiré par la migration 0062 :
 * COLONNES_RETIREES), de la migration 0055 (l'armure de la fiche, R95), de la migration 0060 (le bouclier : amélioration et solidité, R96) et de la migration
 * 0061 (la magie de la Symbiose, R100), de la migration 0081 (le type de dégâts choisi d'une arme élémentaire, R167), de la migration 0066 (les NM du MJ de la fiche, R118) et de la migration 0067 (le sort préparé, son jet et sa
 * posture, R115) et de la migration 0071 (la magie d'une résistance au choix, R137), et de la migration 0084 (le Mode Hyper, le Mode Hyper 100 % et le compteur de la semaine, R172), et de la migration 0086 (un sort préparé en Mode Hyper ou au Mode Hyper 100 %, R172, Q82), et de la migration 0089 (la réussite critique figée du sort préparé, R182) et de la migration 0200 (« Sexe », R511). L'arme choisie d'un choix d'acquis (R119, migration 0067) n'en est
 * plus : la migration 0076 l'a retirée (R152, COLONNES_RETIREES).
 * Quand le service retombe sur sa base d'avant (reconstruction échouée, docs/serveur.md), la page à jour les envoie quand même (ficheVide met les gains à 0) :
 * une de ces colonnes que la base n'a pas est ignorée tant qu'elle ne porte rien (sa valeur de départ, ou vide : null, « "" ») ; autrement, « champ
 * inconnu » (ce qu'elle porte serait perdu). De même une table de la fiche que la base n'a pas encore (personnage_armure_partie, 0055 ;
 * personnage_entrainement et personnage_acquis_choix, 0062 ; personnage_resistance_choix, 0069, la résistance au choix du Drakos orange, R124 ;
 * personnage_maitrise_choix, 0076, les choix de maîtrise d'armes, R148 ; personnage_livre_sort, 0082, les livres de sort, R169 ; personnage_action_usage, 0085, les compteurs d'actions, R173 ; personnage_don_obtenu, 0088,
 * les dons obtenus des dons « Variable » du Mage Bleu, R181 ; personnage_don_choix, 0200, le choix d'un don, R507 ; personnage_specialisation_magie, 0118, la spécialisation magique choisie par magie, R236 : partiesDeLaBase) se lit vide, et une liste non vide pour elle est refusée.
 */
export const DEPART_DES_COLONNES_AJOUTEES = Object.freeze({
  personnage: Object.freeze({
    gains_sante: 0, gains_chakra: 0,
    armure_id: null, armure_amelioration_id: null, armure_elementaire_id: null, armure_amelioration_elementaire_id: null,
    bouclier_amelioration_id: null, bouclier_solidite: null,
    symbiose_magie_id: null,
    nm_mj: 0,
    mode_hyper: 0, mode_hyper_100: 0, mode_hyper_semaine: null,
    biographie: null,
    sexe: null,
  }),
  // (type_degats_choisi : colonne retirée par la migration 0206, qu'une page ouverte avant la mise à jour envoie encore, toujours vide)
  personnage_arme: Object.freeze({ durabilite: null, type_degats_choisi: null, objet_legendaire_id: null, objet_legendaire_rang: null, arme_origine_id: null, nombre: null }),
  // (le sort préparé : table personnage_sort_prepare depuis la migration 0183, mais les champs du JSON restent ceux-ci : une base d'avant les a en colonnes)
  personnage_sort: Object.freeze({ prepare: 0, prepare_jet: null, prepare_posture_id: null, prepare_hyper: 0, prepare_cent: 0, prepare_critique: null }),
  personnage_resistance_choix: Object.freeze({ magie_id: null }),
});

/** Vrai si `valeur`, reçue pour la colonne `colonne` de `table` que la base vivante n'a pas, ne porte rien (DEPART_DES_COLONNES_AJOUTEES). */
function ajouteeSansRien(table, colonne, valeur) {
  const departs = DEPART_DES_COLONNES_AJOUTEES[table] ?? {};
  if (!Object.hasOwn(departs, colonne)) return false;
  return valeur === null || valeur === undefined || valeur === '' || valeur === departs[colonne];
}

/** Message d'un envoi qui porte les deux formes des gains de niveau (progressionAvecGains de src/lib/fiche-format.mjs). */
export const PAGE_D_AVANT = 'La page vient d’une version précédente du site : rien n’a été enregistré. Rechargez-la, puis saisissez de nouveau ce '
  + 'que vous avez changé depuis le dernier enregistrement (les gains de niveau se saisissent désormais en deux totaux, santé et chakra ; '
  + 'l’armure est une seule armure complète, avec la solidité de chacune de ses parties ; le bouclier a une forme et ses matériaux ; '
  + 'les accessoires n’ont plus que six emplacements, sans nom ni effet hors table ; l’entraînement se note en lignes et l’acquis se calcule ; '
  + 'les NM du MJ se notent pour toute la fiche, à côté de la limite des NM, et plus sort par sort ; les maîtrises d’armes se choisissent '
  + 'désormais par source, une famille par point à choisir, et leurs dés se calculent ; un livre de sort se note à part de la liste des sorts).';

/** Au plus tant de lignes par liste (une fiche en a quelques dizaines) : un envoi aberrant est refusé avant d'écrire. */
export const LIGNES_MAX = 500;

/** @param {number} statut code HTTP @param {string} message @param {object} [details] ajoutés à la réponse */
export class ErreurFiche extends ErreurHttp {}

export { instant };

const infos = (db, table) => db.prepare(`PRAGMA table_info("${table}")`).all();
const colonnesDe = (db, table) => infos(db, table).map((c) => c.name);
const colonnesDeDetail = (db, table) => infos(db, table).map((c) => c.name).filter((c) => c !== 'personnage_id');
/** Les colonnes du JSON d'une partie : celles de sa table, sauf `personnage_maitrise_choix` (le JSON garde `source`, la table a des colonnes typées : migration 0167). */
const colonnesDuJson = (db, table) => {
  if (COLONNES_JSON_DE_PARTIE[table] && infos(db, table).length) return [...COLONNES_JSON_DE_PARTIE[table]];
  // personnage_objet : le JSON d'un objet (rang, nom, quantite, ressource_id) sans `lieu`, qui est la liste elle-même (LIEUX_DES_OBJETS) ; l'ordre d'avant
  if (table === 'personnage_objet') return ['rang', 'nom', 'quantite', 'ressource_id'];
  // personnage_sort : plus les six champs du sort préparé, recomposés depuis personnage_sort_prepare
  if (table === 'personnage_sort' && sortPrepareEnTable(db)) return [...colonnesDeDetail(db, table), ...CHAMPS_DU_SORT];
  return colonnesDeDetail(db, table);
};
const aLaTable = (db, table) => infos(db, table).length > 0;
/** Les champs du portrait à la racine du JSON (`portrait`, `portrait_x`…) : rangés dans personnage_portrait (migration 0183) ; sinon colonnes de `personnage` (base d'avant). */
const CHAMPS_DU_PORTRAIT = SOUS_OBJETS_DE_LA_FICHE.personnage_portrait.racine;
const portraitEnTable = (db) => aLaTable(db, 'personnage_portrait');
const sortPrepareEnTable = (db) => aLaTable(db, 'personnage_sort_prepare');
/** Les champs de `sorts[]` qui viennent de personnage_sort_prepare : la marque `prepare` et les cinq autres. */
const CHAMPS_DU_SORT = Object.freeze(['prepare', ...Object.keys(CHAMPS_DU_SORT_PREPARE)]);
const colonnesModifiables = (db) => infos(db, 'personnage').map((c) => c.name).filter((c) => !COLONNES_DU_SERVICE.includes(c));
/** Les champs de la racine qui ne sont pas des colonnes de `personnage` (portraitEnTable) : acceptés comme elles, écrits à part. */
const champsDeRacineEnTable = (db) => (portraitEnTable(db) ? Object.keys(CHAMPS_DU_PORTRAIT) : []);
/**
 * La table où la base lit et écrit la partie `cle` : `personnage_objet` (migration 0183) pour le sac et la ceinture, ou, dans une base d'avant, leur ancienne
 * table ; celle de PARTIES_DE_FICHE pour les autres.
 */
const tableDeLaPartie = (db, cle) => {
  const table = PARTIES_DE_FICHE[cle];
  return cle in LIEUX_DES_OBJETS && !aLaTable(db, table) ? TABLES_D_OBJETS_D_AVANT[cle] : table;
};
/**
 * Les parties de la fiche (PARTIES_DE_FICHE) dont la base a la table : toutes, sauf dans une base vivante d'avant qu'une nouvelle table de la section
 * 13 ne connaît pas encore (le service y retombe si la reconstruction échoue : DEPART_DES_COLONNES_AJOUTEES).
 */
const partiesDeLaBase = (db) => Object.keys(PARTIES_DE_FICHE).map((cle) => [cle, tableDeLaPartie(db, cle)]).filter(([, table]) => aLaTable(db, table));
const annuler = (db) => {
  try {
    db.exec('ROLLBACK');
  } catch {
    // déjà annulée par SQLite (erreur grave) : rien à faire
  }
};

/**
 * Ordre de lecture d'une liste (une fiche relue est toujours écrite pareil, sa version aussi) : un ordre total, son rang quand elle en a un, puis les
 * autres colonnes de sa clé, sans `personnage_id`, dans l'ordre de la clé ; sinon sa clé. Un rang qui n'est pas unique (un choix d'acquis : plusieurs
 * sources au même rang, une répartition sur plusieurs compétences ; une résistance au choix) est départagé par la clé : `"rang", "source",
 * "competence_id"`, `"rang", "source"` (exporté pour les tests).
 */
export function ordreDe(db, table) {
  // les choix de maîtrise (migration 0167) : clé de substitution `id` (hors du JSON), lus par leur vue (`source` calculée) ; l'ordre d'avant, le rang puis la source
  if (table === 'personnage_maitrise_choix') return '"rang", "source"';
  const cols = infos(db, table);
  const cle = cols.filter((c) => c.pk && c.name !== 'personnage_id').sort((a, b) => a.pk - b.pk).map((c) => c.name);
  const ordre = cols.some((c) => c.name === 'rang') ? ['rang', ...cle.filter((c) => c !== 'rang')] : cle;
  return ordre.map((c) => `"${c}"`).join(', ');
}

function versionDe(fiche) {
  const { [CHAMP_VERSION]: _ignoree, ...contenu } = fiche;
  return empreinteCourte(JSON.stringify(contenu));
}

/** Les visibilités d'une fiche de joueur (menu « Visible par », R318) : tous (Joueurs et +), mj (MJ et Créateur), privée (le propriétaire et les Créateurs). */
export const VISIBILITES = Object.freeze(['tous', 'mj', 'privee']);

/**
 * R313 (2), E8 : la fiche d'un compte effacé (nature `detachee`, sans propriétaire) se lit selon sa visibilité mais ne s'écrit, ne se supprime, ne se copie ni ne change
 * de visibilité par personne, Créateur compris ; le Créateur seul la range au compte d'un autre joueur (R431, `transfererFiche`).
 */
export const MESSAGE_FICHE_DETACHEE = 'Cette fiche est détachée d’un compte effacé : elle se lit, mais personne ne la modifie, ne la supprime ni ne la copie ; seul un Créateur la range au compte d’un joueur.';
export const MESSAGE_RANGER_A_UN_JOUEUR = 'Une fiche détachée se range au compte d’un joueur (niveau Joueur, MJ ou Créateur), pas à celui d’un Observateur.';

export const MESSAGE_PRETIRE_AU_CREATEUR = 'Créer, modifier ou supprimer un prétiré demande une session de niveau Créateur ; vous pouvez le copier.';

/** Qui appelle : le compte de la session (identifiant de `utilisateur`, ou null) et le niveau de sa session (le cookie : celui que la porte applique). */
export const SANS_SESSION = Object.freeze({ utilisateur: null, niveau: null });

/** Vrai si `appelant` a une session de niveau Créateur (R355 : seul à créer, modifier ou supprimer un prétiré ; la copie reste ouverte dès le niveau Joueur). */
export const estCreateur = (appelant) => Boolean(appelant?.utilisateur) && appelant.niveau === 'createur';

/** L'appelant d'une requête d'après sa session (`{ u, n }` de serveur/discord.mjs, ou null) ; une session sans compte (non-membre, `u` null) ne vaut aucune. */
export function appelantDe(session) {
  return session?.u ? Object.freeze({ utilisateur: String(session.u), niveau: session.n ?? null }) : SANS_SESSION;
}

/**
 * Ce que `appelant` peut faire de la fiche `id`, ou null (fiche absente, ou fiche de joueur qu'il ne voit pas : pour lui, elle n'existe pas) :
 * `{ nature, proprietaire_id, visibilite, a_moi, peut_ecrire }`. Une fiche détachée (R313 (2)) se voit selon `v_personnage_visible` (jamais de motif propriétaire) et
 * ne s'écrit de personne (`peut_ecrire` faux, `a_moi` faux). Un prétiré se voit de tous et ne s'écrit que d'une session de niveau Créateur (R355) ; une
 * fiche de joueur se voit si `v_personnage_visible` l'ouvre à son compte (R318), et ne s'écrit que du joueur qui l'a créée, son propriétaire (R351 : plus
 * d'un Créateur).
 */
export function droitsSurLaFiche(db, id, appelant = SANS_SESSION) {
  const f = db.prepare('SELECT nature, proprietaire_id, visibilite FROM personnage WHERE id = ?').get(id);
  if (!f) return null;
  if (f.nature === 'pretire') return { nature: f.nature, proprietaire_id: null, visibilite: f.visibilite, a_moi: false, peut_ecrire: estCreateur(appelant) };
  if (!appelant.utilisateur) return null;
  if (!db.prepare('SELECT 1 FROM v_personnage_visible WHERE personnage_id = ? AND utilisateur_id = ? LIMIT 1').get(id, appelant.utilisateur)) return null;
  const aMoi = f.proprietaire_id === appelant.utilisateur;
  return { nature: f.nature, proprietaire_id: f.proprietaire_id, visibilite: f.visibilite, a_moi: aMoi, peut_ecrire: aMoi };
}

/** R431 : vrai si `appelant` (session Créateur) peut ranger une fiche de cette nature à un compte : un prétiré (R318) ou une fiche détachée (R431). Jamais la fiche d'un joueur (R351). */
export const peutRanger = (nature, appelant) => estCreateur(appelant) && (nature === 'pretire' || nature === 'detachee');

/** Le propriétaire de la fiche `id` : `{ id, nom_affichage }`, ou null (un prétiré, une fiche absente). */
export function proprietaireDe(db, id) {
  const p = db.prepare('SELECT u.id, u.nom_affichage FROM personnage p JOIN utilisateur u ON u.id = p.proprietaire_id WHERE p.id = ?').get(id);
  return p ? { id: p.id, nom_affichage: p.nom_affichage } : null;
}

/**
 * La ligne de `personnage` avec les quatre champs du portrait recomposés (migration 0183 : personnage_portrait), à la place qu'ils avaient dans la table
 * (après `posture_id`) : le JSON, et donc la `version`, restent ceux d'avant. Sans ligne de portrait, les quatre valent null (le logo).
 */
function ligneAvecLePortrait(db, ligne) {
  if (!portraitEnTable(db)) return { ...ligne };
  const p = db.prepare('SELECT image, x, y, zoom FROM personnage_portrait WHERE personnage_id = ?').get(ligne.id);
  const champs = Object.fromEntries(Object.entries(CHAMPS_DU_PORTRAIT).map(([champ, colonne]) => [champ, p?.[colonne] ?? null]));
  const sortie = {};
  for (const [c, v] of Object.entries(ligne)) {
    sortie[c] = v;
    if (c === 'posture_id') Object.assign(sortie, champs);
  }
  return 'portrait' in sortie ? sortie : { ...sortie, ...champs };
}

/** Les lignes d'une partie de la fiche `id`, au format du JSON (SELECT de lireLaFiche) : les objets d'un lieu, les sorts avec leur préparation, ou la table. */
function lignesDeLaPartie(db, id, cle, table) {
  const cols = colonnesDuJson(db, table).map((c) => `"${c}"`).join(', ');
  if (table === 'personnage_objet') {
    // le nom écrit sur la fiche (R89 : il ne suit pas un renommage de la ressource)
    return db.prepare(`SELECT o.rang, o.nom, o.quantite, o.ressource_id FROM personnage_objet o
      WHERE o.personnage_id = ? AND o.lieu = ? ORDER BY o.rang`).all(id, LIEUX_DES_OBJETS[cle]).map((r) => ({ ...r }));
  }
  if (table === 'personnage_sort' && sortPrepareEnTable(db)) {
    const propres = colonnesDeDetail(db, table).map((c) => `s."${c}"`).join(', ');
    const ordre = ordreDe(db, table).split(', ').map((c) => `s.${c}`).join(', ');
    // la ligne de personnage_sort_prepare est le sort préparé : sans elle, `prepare` vaut 0 et les cinq autres champs leurs valeurs de départ
    return db.prepare(`SELECT ${propres}, p.personnage_id IS NOT NULL AS prepare, p.jet AS prepare_jet, p.posture_id AS prepare_posture_id,
        coalesce(p.hyper, 0) AS prepare_hyper, coalesce(p.cent, 0) AS prepare_cent, p.critique AS prepare_critique
      FROM personnage_sort s LEFT JOIN personnage_sort_prepare p ON p.personnage_id = s.personnage_id AND p.sort_id = s.sort_id
      WHERE s.personnage_id = ? ORDER BY ${ordre}`).all(id).map((r) => ({ ...r }));
  }
  // les choix de maîtrise se lisent par leur vue, qui redonne `source` (le JSON ne change pas)
  const de = table === 'personnage_maitrise_choix' ? 'v_personnage_maitrise_choix' : table;
  return db.prepare(`SELECT ${cols} FROM "${de}" WHERE personnage_id = ? ORDER BY ${ordreDe(db, table)}`).all(id).map((r) => ({ ...r }));
}

/** Les unités de matériau que demande la forme de bouclier `id` (bouclier_classe.classe, R481), ou null. */
const classeDuBouclier = (db, id) => (typeof id === 'string' ? db.prepare('SELECT classe FROM bouclier_classe WHERE id = ?').get(id)?.classe ?? null : null);

/**
 * Une base d'avant la migration 0197 (le service y retombe si la reconstruction échoue) garde le matériau unique du bouclier en colonne
 * (`bouclier_materiau_id`) : lireLaFiche le rend comme la liste d'aujourd'hui, et la liste d'une fiche y retourne quand la colonne sait la dire (aucun
 * matériau, ou un seul qui donne toute la classe). Une autre reste dans l'envoi : verifierForme la refuse plutôt que d'en perdre.
 */
function materiauEnColonne(db, entree, formeEnregistree) {
  const liste = entree?.bouclier_materiaux;
  if (!Array.isArray(liste) || !colonnesDe(db, 'personnage').includes('bouclier_materiau_id')) return entree;
  const forme = 'bouclier_classe_id' in entree ? entree.bouclier_classe_id : formeEnregistree;
  const dite = materiauxDuBouclierDAvant(liste[0]?.materiau_id, classeDuBouclier(db, forme));
  if (liste.length !== dite.length || dite.some((l, i) => Number(liste[i].quantite) !== l.quantite)) return entree;
  const { bouclier_materiaux: _liste, ...reste } = entree;
  return { ...reste, bouclier_materiau_id: dite[0]?.materiau_id ?? null };
}

/** La fiche `id` (colonnes à la racine, listes, `version`), sans regarder qui la demande, ou null. */
function lireLaFiche(db, id) {
  const ligne = db.prepare('SELECT * FROM personnage WHERE id = ?').get(id);
  if (!ligne) return null;
  const fiche = { ...ligneAvecLePortrait(db, ligne), ...Object.fromEntries(Object.keys(PARTIES_DE_FICHE).map((cle) => [cle, []])) };
  for (const [cle, table] of partiesDeLaBase(db)) fiche[cle] = lignesDeLaPartie(db, id, cle, table);
  // base d'avant la migration 0196 (le service y retombe si la reconstruction échoue) : le dieu choisi est une colonne, rendu comme la liste
  if (!aLaTable(db, 'personnage_dieu') && 'dieu_choisi_id' in fiche) {
    fiche.dieux = fiche.dieu_choisi_id === null ? [] : [{ dieu_id: fiche.dieu_choisi_id, rang: 1 }];
    delete fiche.dieu_choisi_id;
  }
  if ('bouclier_materiau_id' in fiche) {
    fiche.bouclier_materiaux = materiauxDuBouclierDAvant(fiche.bouclier_materiau_id, classeDuBouclier(db, fiche.bouclier_classe_id));
    delete fiche.bouclier_materiau_id;
  }
  fiche[CHAMP_VERSION] = versionDe(fiche);
  return fiche;
}

/** La fiche `id` au format d'échange (colonnes à la racine, listes, `version`) si `appelant` la voit (sans appelant : un prétiré seulement), ou null. */
export function lireFiche(db, id, appelant = SANS_SESSION) {
  return droitsSurLaFiche(db, id, appelant) ? lireLaFiche(db, id) : null;
}

/** La fiche `id` que `appelant` peut écrire (et ses droits), sinon l'erreur : 404 si elle n'existe pas pour lui, 403 si elle se voit sans s'écrire. */
function ficheAEcrire(db, id, appelant) {
  const droits = droitsSurLaFiche(db, id, appelant);
  if (!droits) throw new ErreurFiche(404, 'Fiche introuvable.');
  if (droits.nature === 'detachee') throw new ErreurFiche(403, MESSAGE_FICHE_DETACHEE);
  // un prétiré : le niveau Créateur est exigé par l'API (api.mjs, R355), ce module reste celui des appelants de confiance (scripts, tests)
  if (!droits.peut_ecrire && droits.nature !== 'pretire') throw new ErreurFiche(403, 'Cette fiche n’est pas à vous : seul le joueur qui l’a créée la modifie.');
  return droits;
}

/**
 * Supprime la fiche `id` (demande du propriétaire) et toutes ses lignes : les tables de la fiche sont en ON DELETE CASCADE, une inscription dans un
 * groupe passe à NULL (groupe_membre). Exige la `version` lue, comme une modification : si la fiche a changé depuis, rien n'est supprimé (409). Un
 * prétiré s'efface de tous ; la fiche d'un joueur, de son seul propriétaire (R351).
 * Erreurs : ErreurFiche (403, 404, 409).
 */
export function supprimerFiche(db, id, version, appelant = SANS_SESSION) {
  db.exec('BEGIN IMMEDIATE');
  try {
    ficheAEcrire(db, id, appelant);
    const avant = lireLaFiche(db, id);
    if (version !== avant[CHAMP_VERSION]) {
      throw new ErreurFiche(409, 'Cette fiche a été modifiée entre-temps : rechargez-la avant de la supprimer.', { personnage: avant });
    }
    retenirLImageDuSite(db, id);
    retenirLesImagesDeBiographie(db, id); // un prétiré : ses images restent « du site » sur les copies (R447)
    db.prepare('DELETE FROM personnage WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/**
 * Range la fiche `id` au compte `utilisateurId`. Deux cas (la session de niveau Créateur est exigée par la route, pas ici) :
 *  - un prétiré (décision R318 : « Assigne-les à mon profil ») : il devient une fiche de joueur (nature `joueur`) de ce compte ; sa visibilité ne change pas ;
 *  - une fiche détachée (R431 : « le Créateur peut la ranger au compte d'un autre joueur ») : elle redevient une fiche de joueur de ce compte, qui doit être de
 *    niveau Joueur, MJ ou Créateur (jamais un Observateur), en visibilité `privee` (le propriétaire l'ouvre ensuite s'il le veut). Elle reste, tant qu'elle est
 *    détachée, interdite de toute autre opération (R313 (2)).
 * La fiche d'un joueur ne change plus de main (R351 : seul le joueur qui l'a créée la modifie).
 * Erreurs : ErreurFiche (400 compte inconnu ou de niveau Observateur pour une fiche détachée, 403 fiche de joueur, 404 fiche inconnue).
 * @returns {{ id: string, nature: string, proprietaire: { id: string, nom_affichage: string }, visibilite: string }}
 */
export function transfererFiche(db, id, utilisateurId) {
  if (typeof utilisateurId !== 'string' || !utilisateurId) throw new ErreurFiche(400, 'Un compte est attendu : { "utilisateur_id": "<identifiant du compte>" }.');
  db.exec('BEGIN IMMEDIATE');
  try {
    const f = db.prepare('SELECT nature FROM personnage WHERE id = ?').get(id);
    if (!f) throw new ErreurFiche(404, 'Fiche introuvable.');
    const compte = db.prepare('SELECT niveau FROM utilisateur WHERE id = ?').get(utilisateurId);
    if (!compte) throw new ErreurFiche(400, 'Ce compte n’existe pas.');
    retenirLImageDuSite(db, id);
    retenirLesImagesDeBiographie(db, id); // avant de quitter les prétirés, sinon ses images deviendraient celles d'un joueur
    if (f.nature === 'detachee') {
      if (!NIVEAUX_QUI_COPIENT.includes(compte.niveau)) throw new ErreurFiche(400, MESSAGE_RANGER_A_UN_JOUEUR);
      db.prepare("UPDATE personnage SET nature = 'joueur', proprietaire_id = ?, visibilite = 'privee' WHERE id = ?").run(utilisateurId, id);
    } else {
      if (f.nature !== 'pretire') throw new ErreurFiche(403, 'Seul un prétiré ou une fiche détachée se range à un compte : la fiche d’un joueur reste à celui qui l’a créée.');
      db.prepare("UPDATE personnage SET nature = 'joueur', proprietaire_id = ? WHERE id = ?").run(utilisateurId, id);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  const { visibilite } = db.prepare('SELECT visibilite FROM personnage WHERE id = ?').get(id);
  return { id, nature: 'joueur', proprietaire: proprietaireDe(db, id), visibilite };
}

/** Les niveaux de session qui copient un prétiré (R320 (2) : Joueur, MJ et Créateur, comme « Mes personnages » ; ni l'Observateur ni le visiteur). */
export const NIVEAUX_QUI_COPIENT = Object.freeze(['joueur', 'mj', 'createur']);

/**
 * Vrai si `appelant` peut posséder une fiche neuve : une session (un compte) d'un niveau de NIVEAUX_QUI_COPIENT — jamais une clé, un visiteur ni un
 * Observateur. Ne lit pas la base : la route s'en sert pour refuser (403) avant toute lecture du corps ; `rattachementAuCompte` la reprend.
 */
export const peutSeRattacher = (appelant) => Boolean(appelant?.utilisateur) && NIVEAUX_QUI_COPIENT.includes(appelant.niveau);

/** Le refus de la création d'une fiche vide au compte (R322), dit par la route comme par `enregistrerFiche`. */
export const MESSAGE_CREATION_AU_COMPTE = 'Créer une fiche de joueur demande une session de niveau Joueur, MJ ou Créateur.';

/**
 * Les Créateurs sont-ils exemptés du plafond de fiches par joueur ? QUESTION OUVERTE au propriétaire (chantier « Sécurité 3 ») : par défaut non, le plafond vaut
 * pour tous. Le choix tient en cette seule constante.
 */
export const CREATEURS_EXEMPTES_DU_PLAFOND = false;

/** Le refus d'une fiche de plus : le compte a déjà `plafond` fiches de joueur (réglage commun aux deux sites, serveur/parametres.mjs). */
export const messageDuPlafond = (plafond) => `Ce compte a atteint la limite de ${plafond} fiche${plafond > 1 ? 's' : ''} de joueur : supprimez-en une avant d’en créer une autre.`;

/**
 * Le plafond de fiches de joueur d'un compte (réglage `plafond_fiches_par_joueur`) : ErreurFiche 409 si le compte en a déjà `plafond`. Sans plafond (null), aucun
 * contrôle. À appeler DANS la transaction d'écriture, avant d'insérer.
 */
export function verifierLePlafond(db, appelant, plafond) {
  if (!Number.isInteger(plafond) || plafond < 1) return;
  if (CREATEURS_EXEMPTES_DU_PLAFOND && appelant?.niveau === 'createur') return;
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM personnage WHERE nature = 'joueur' AND proprietaire_id = ?").get(appelant.utilisateur);
  if (n >= plafond) throw new ErreurFiche(409, messageDuPlafond(plafond));
}

/**
 * Le rattachement d'une fiche neuve au compte connecté, UN SEUL pour « Copier le prétiré » (R320) et la création d'une fiche vide (R322) : la nature
 * `joueur`, le compte de la session, la visibilité PRIVÉE (visible du joueur et d'un Créateur, jusqu'à ce qu'il l'ouvre aux autres). Les niveaux sont ceux de
 * NIVEAUX_QUI_COPIENT (Joueur, MJ, Créateur). À appeler DANS la transaction d'écriture : le compte est relu dans la base au moment d'écrire.
 * Erreurs : ErreurFiche 403 (`message403` sans session de ces niveaux ; « Ce compte n’existe pas. » si le compte a disparu).
 * @returns {{ nature: 'joueur', proprietaire_id: string, visibilite: 'privee' }}
 */
export function rattachementAuCompte(db, appelant, message403, plafond = null) {
  if (!peutSeRattacher(appelant)) throw new ErreurFiche(403, message403);
  if (!db.prepare('SELECT 1 FROM utilisateur WHERE id = ?').get(appelant.utilisateur)) throw new ErreurFiche(403, 'Ce compte n’existe pas.');
  verifierLePlafond(db, appelant, plafond);
  return { nature: 'joueur', proprietaire_id: appelant.utilisateur, visibilite: 'privee' };
}

/**
 * « Copier le prétiré » (décision R320) : crée une fiche de joueur au compte de `appelant`, copie complète du prétiré `id` — la ligne `personnage` (portrait
 * et cadrage compris) et toutes ses parties (PARTIES_DE_FICHE) —, sous un nouvel identifiant. La copie est de nature `joueur`, rangée à l'appelant, PRIVÉE
 * (R320 (3) : visible de lui et d'un Créateur jusqu'à ce qu'il la change), son nom reste celui du prétiré ; `cree_le` et `modifie_le` sont l'instant de
 * la copie. Le prétiré ne change pas. Une seule transaction : une erreur n'écrit rien.
 * Erreurs : ErreurFiche (403 sans session de niveau Joueur, MJ ou Créateur, ou sans compte ; 404 fiche absente ou fiche de joueur qu'il ne voit pas ;
 * 400 la source n'est pas un prétiré).
 * @returns {{ id: string, nature: 'joueur', proprietaire: { id: string, nom_affichage: string }, visibilite: 'privee', copie_de: string }}
 */
export function copierUnPretire(db, id, appelant = SANS_SESSION, { maintenant = new Date(), plafond = null } = {}) {
  db.exec('BEGIN IMMEDIATE');
  try {
    // le rattachement au compte (R322 : le même que la création d'une fiche vide) : 403 sans session de niveau Joueur ou plus, ou sans compte
    const rattachement = rattachementAuCompte(db, appelant, 'Copier un prétiré demande une session de niveau Joueur, MJ ou Créateur.', plafond);
    const droits = droitsSurLaFiche(db, id, appelant);
    if (!droits) throw new ErreurFiche(404, 'Fiche introuvable.');
    if (droits.nature === 'detachee') throw new ErreurFiche(403, MESSAGE_FICHE_DETACHEE);
    if (droits.nature !== 'pretire') throw new ErreurFiche(400, 'Seul un prétiré se copie : cette fiche est celle d’un joueur.');
    const nouvelle = randomUUID();
    const t = instant(maintenant);
    // la ligne : les colonnes du service reçoivent leur valeur, les autres sont recopiées telles quelles (noms lus par PRAGMA table_info)
    const colonnes = colonnesDe(db, 'personnage');
    const valeursDuService = { id: nouvelle, ...rattachement, cree_le: t, modifie_le: t };
    const jetons = colonnes.filter((c) => c in valeursDuService).map((c) => valeursDuService[c]);
    db.exec('PRAGMA defer_foreign_keys = ON'); // les parties se posent après la ligne, et se relisent ensemble à la fin
    db.prepare(`INSERT INTO personnage (${colonnes.map((c) => `"${c}"`).join(', ')}) SELECT ${colonnes.map((c) => (c in valeursDuService ? '?' : `"${c}"`)).join(', ')} FROM personnage WHERE id = ?`)
      .run(...jetons, id);
    // les tables de détail, une fois chacune (personnage_objet porte le sac et la ceinture), puis les sous-objets 1:1 (le sort préparé, le portrait) et les images de la biographie
    const tables = new Set([...partiesDeLaBase(db).map(([, table]) => table), ...[...Object.keys(SOUS_OBJETS_DE_LA_FICHE), ...IMAGES_DE_LA_FICHE].filter((t) => aLaTable(db, t))]);
    for (const table of tables) {
      const cols = colonnesDeDetail(db, table).map((c) => `"${c}"`).join(', ');
      db.prepare(`INSERT INTO "${table}" (personnage_id${cols ? `, ${cols}` : ''}) SELECT ?${cols ? `, ${cols}` : ''} FROM "${table}" WHERE personnage_id = ?`).run(nouvelle, id);
    }
    db.exec('COMMIT');
    return { id: nouvelle, nature: rattachement.nature, proprietaire: proprietaireDe(db, nouvelle), visibilite: rattachement.visibilite, copie_de: id };
  } catch (e) {
    annuler(db);
    throw e;
  }
}

/**
 * Règle le menu « Visible par » de la fiche de joueur `id` (décision R318 : Tous, MJ, Privé). Pour le seul propriétaire de la fiche (R351). « MJ » n'est accepté que d'une session de niveau MJ ou Créateur (« option accessible que pour les MJ ») : un Joueur qui la demande est refusé.
 * Un prétiré n'a pas de menu (toujours visible de tous : CHECK de la base).
 * Erreurs : ErreurFiche (400 valeur ou prétiré, 403, 404).
 * @returns {{ id: string, visibilite: string }}
 */
export function reglerLaVisibilite(db, id, visibilite, appelant = SANS_SESSION) {
  if (!VISIBILITES.includes(visibilite)) throw new ErreurFiche(400, `Visibilité inconnue : « tous », « mj » ou « privee » sont attendus ({ "visibilite": … }).`);
  db.exec('BEGIN IMMEDIATE');
  try {
    const droits = ficheAEcrire(db, id, appelant);
    if (droits.nature !== 'joueur') throw new ErreurFiche(400, 'Un prétiré est toujours visible de tous : le menu « Visible par » est celui d’une fiche de joueur.');
    if (visibilite === 'mj' && !['mj', 'createur'].includes(appelant.niveau)) {
      throw new ErreurFiche(403, 'La visibilité « MJ » est réservée aux MJ (niveau MJ ou Créateur).');
    }
    db.prepare('UPDATE personnage SET visibilite = ? WHERE id = ?').run(visibilite, id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return { id, visibilite };
}

/**
 * R432 : les comptes à qui `appelant` peut montrer une fiche : les membres d'au moins un groupe (`groupe_membre`) où il est lui-même membre, sans lui, de niveau
 * Joueur, MJ ou Créateur (jamais un Observateur). `{ id, nom_affichage }` seulement : ni le niveau, ni l'identifiant Discord, ni le courriel. Sans groupe : liste vide.
 */
export function destinatairesPossibles(db, appelant = SANS_SESSION) {
  if (!appelant.utilisateur) return [];
  return db.prepare(`
    SELECT DISTINCT u.id, u.nom_affichage
    FROM groupe_membre moi
    JOIN groupe_membre autre ON autre.groupe_id = moi.groupe_id AND autre.utilisateur_id <> moi.utilisateur_id
    JOIN utilisateur u ON u.id = autre.utilisateur_id
    WHERE moi.utilisateur_id = ? AND u.niveau IN ('joueur', 'mj', 'createur')
    ORDER BY u.nom_affichage COLLATE NOCASE, u.id`).all(appelant.utilisateur).map((l) => ({ ...l }));
}

export const MESSAGE_PARTAGE_PRETIRE = 'Un prétiré est visible de tous : le partage à des joueurs est celui d’une fiche de joueur.';
export const MESSAGE_PARTAGE_FORME = 'Une liste de comptes est attendue : { "utilisateurs": ["<identifiant du compte>", …] }.';
export const MESSAGE_PARTAGE_HORS_GROUPE = 'Une fiche ne se montre qu’aux membres des groupes dont vous êtes membre : ce compte n’est dans aucun de vos groupes.';

/** La fiche de joueur `id` dont `appelant` règle le partage : son seul propriétaire (R351) ; 404 fiche non vue, 403 non propriétaire ou fiche détachée, 400 prétiré. */
function ficheDePartage(db, id, appelant) {
  const droits = ficheAEcrire(db, id, appelant);
  if (droits.nature !== 'joueur') throw new ErreurFiche(400, MESSAGE_PARTAGE_PRETIRE);
  return droits;
}

/** `{ id, destinataires, possibles }` : l'état du partage de `id` (`destinataires` : `{ id, nom_affichage }`, R435 : un partage est retiré par la base dès que le compte n'est plus dans un groupe du propriétaire). */
function etatDuPartage(db, id, appelant) {
  const possibles = destinatairesPossibles(db, appelant);
  const destinataires = db.prepare(`
    SELECT u.id, u.nom_affichage FROM personnage_partage s JOIN utilisateur u ON u.id = s.utilisateur_id
    WHERE s.personnage_id = ? ORDER BY u.nom_affichage COLLATE NOCASE, u.id`).all(id);
  return { id, destinataires, possibles };
}

/** R432 : GET /api/personnages/<id>/partage/ : les joueurs à qui le propriétaire montre sa fiche et ceux qu'il peut choisir. Erreurs : ErreurFiche (400, 403, 404). */
export function lirePartage(db, id, appelant = SANS_SESSION) {
  ficheDePartage(db, id, appelant);
  return etatDuPartage(db, id, appelant);
}

/**
 * R432 : remplace la liste des destinataires de la fiche `id` par `utilisateurs` (identifiants de compte ; liste vide : plus de partage). Le propriétaire seul (R351) ;
 * chaque compte doit exister et être un des `destinatairesPossibles` (membre d'un de ses groupes) : sinon 400, rien n'est écrit. Les doublons comptent pour un.
 * Erreurs : ErreurFiche (400, 403, 404).
 */
export function remplacerLePartage(db, id, utilisateurs, appelant = SANS_SESSION) {
  if (!Array.isArray(utilisateurs) || utilisateurs.some((u) => typeof u !== 'string' || !u)) throw new ErreurFiche(400, MESSAGE_PARTAGE_FORME);
  const voulus = [...new Set(utilisateurs)];
  db.exec('BEGIN IMMEDIATE');
  try {
    ficheDePartage(db, id, appelant);
    const permis = new Set(destinatairesPossibles(db, appelant).map((p) => p.id));
    for (const u of voulus) {
      if (u === appelant.utilisateur) throw new ErreurFiche(400, 'Inutile de montrer une fiche à son propre compte.');
      if (!db.prepare('SELECT 1 FROM utilisateur WHERE id = ?').get(u)) throw new ErreurFiche(400, 'Un de ces comptes n’existe pas.');
      if (!permis.has(u)) throw new ErreurFiche(400, MESSAGE_PARTAGE_HORS_GROUPE);
    }
    db.prepare('DELETE FROM personnage_partage WHERE personnage_id = ?').run(id);
    const ajout = db.prepare('INSERT INTO personnage_partage (personnage_id, utilisateur_id) VALUES (?, ?)');
    for (const u of voulus) ajout.run(id, u);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return etatDuPartage(db, id, appelant);
}

/** Règles de v_personnage_controle enfreintes par la fiche (vide : conforme à ce que la base sait contrôler). */
export function controlesDe(db, id) {
  return db.prepare('SELECT regle, detail FROM v_personnage_controle WHERE personnage_id = ? ORDER BY regle, detail').all(id).map((r) => ({ ...r }));
}

/** Niveau global et niveaux de classe (v_personnage_niveau, décision R2). */
export function niveauDe(db, id) {
  const n = db.prepare('SELECT niveau_global, niveau_classe_1, niveau_classe_2 FROM v_personnage_niveau WHERE personnage_id = ?').get(id);
  return n ? { ...n } : null;
}

/**
 * Clé SQL de l'image d'un portrait, sans la lire : l'instant de la dernière modification de la fiche (chaque enregistrement par le service le change)
 * et la taille de l'image en octets (octet_length la tire de l'en-tête de la ligne ; length ou substr reliraient les 700 000 caractères). NULL sans
 * portrait.
 */
const CLE_DU_PORTRAIT = "p.modifie_le || ':' || octet_length(pp.image)";
/** Les colonnes du portrait : personnage_portrait (alias `pp`, jointe à `p`), ou celles de `personnage` dans une base d'avant la migration 0183. */
const sqlDuPortrait = (db) => (portraitEnTable(db)
  ? { jointure: 'LEFT JOIN personnage_portrait pp ON pp.personnage_id = p.id', cle: CLE_DU_PORTRAIT, image: 'pp.image', x: 'pp.x', y: 'pp.y', zoom: 'pp.zoom' }
  : { jointure: '', cle: "p.modifie_le || ':' || octet_length(p.portrait)", image: 'p.portrait', x: 'p.portrait_x', y: 'p.portrait_y', zoom: 'p.portrait_zoom' });

/**
 * Ce que la liste et l'adresse d'un portrait tirent de l'image — lisible ou non, empreinte, type, dimensions —, gardé d'un appel à l'autre par fiche :
 * le calcul relit toute la data URL (jusqu'à 700 000 caractères, une quinzaine de millisecondes par fiche, pendant lesquelles le service ne répond à
 * rien d'autre), la clé (CLE_DU_PORTRAIT) ne la lit pas. Une entrée par fiche, refaite quand son image change ; null sans image lisible.
 */
const IMAGES = new Map();
export function imageDuPortrait(db, id, cle) {
  if (cle === null || cle === undefined) return null;
  const connue = IMAGES.get(id);
  if (connue?.cle === cle) return connue.image;
  const { portrait } = db.prepare(`SELECT ${sqlDuPortrait(db).image} AS portrait FROM personnage p ${sqlDuPortrait(db).jointure} WHERE p.id = ?`).get(id) ?? {};
  const image = estUnPortrait(portrait)
    ? { empreinte: empreinte(portrait), type: portrait.slice('data:'.length, portrait.indexOf(';')), dimensions: dimensionsDuPortrait(portrait) }
    : null;
  IMAGES.set(id, { cle, image });
  return image;
}

/**
 * Le portrait d'une fiche dans la liste des personnages : l'empreinte de l'image (adresse de portraitDeFiche, qui change avec elle) et le style qui en
 * montre le carré cadré dans un cadre carré (lib/portrait.mjs#styleDuCadrage, comme les cartes du bestiaire), et `floute` (R484 : la galerie floute cette
 * image, `floutees` = les identifiants de imagesFlouteesDeLaGalerie) ; null sans image lisible (le logo).
 */
function portraitDansLaListe(db, ligne, floutees) {
  const image = imageDuPortrait(db, ligne.id, ligne.portrait_cle);
  if (!image) return null;
  const cadrage = cadrageDe({ x: ligne.portrait_x, y: ligne.portrait_y, zoom: ligne.portrait_zoom });
  const floute = placesDeLImage(ligne.id, image.empreinte).some((place) => floutees.has(idDeLaPlace(place)));
  return { empreinte: image.empreinte, style: styleDuCadrage(cadrage, image.dimensions), floute };
}

/** Les identifiants des images que la galerie floute, lus une fois pour toute la liste (jamais gardés : un flou posé ou levé se voit à la demande suivante). */
const imagesFlouteesDeLaGalerie = (db) => new Set(aLaGalerie(db) ? db.prepare('SELECT id FROM galerie_image WHERE floutee = 1').all().map((l) => l.id) : []);

/**
 * Résumé de chaque fiche que `appelant` voit, pour la recherche : tous les prétirés, plus les fiches de joueur que `v_personnage_visible` ouvre à son
 * compte (R318 ; sans compte, les prétirés seuls). Identité, `nature`, `proprietaire` (`{ id, nom_affichage }` ou null), `visibilite`, `a_moi` (la fiche est
 * à l'appelant), `peut_ranger` (R431 : un Créateur range ce prétiré ou cette fiche détachée à un compte), portrait (portraitDansLaListe : l'image elle-même se lit par portraitDeFiche), race, magies et leur spécialisation choisie (bi-magie, R330 :
 * `magie_innee_specialisation`, `magie_acquise_specialisation`, le nom ou null), classes, niveau, nombre de règles enfreintes.
 */
export function listerFiches(db, appelant = SANS_SESSION) {
  const portrait = sqlDuPortrait(db);
  const floutees = imagesFlouteesDeLaGalerie(db);
  const fiches = db.prepare(`
    SELECT p.id, p.nom, p.surnom, p.lieu_origine, p.xp, p.mode_classe, ${portrait.cle} AS portrait_cle, ${portrait.x} AS portrait_x, ${portrait.y} AS portrait_y, ${portrait.zoom} AS portrait_zoom,
           p.nature, p.visibilite, p.proprietaire_id, pu.nom_affichage AS proprietaire_nom,
           p.race_id, r.nom AS race, p.ethnie_id, e.nom AS ethnie,
           p.magie_innee_id, mi.nom AS magie_innee, p.magie_acquise_id, ma.nom AS magie_acquise,
           msi.nom AS magie_innee_specialisation, msa.nom AS magie_acquise_specialisation,
           p.metier_id, me.nom AS metier,
           n.niveau_global, n.niveau_classe_1, n.niveau_classe_2, p.cree_le, p.modifie_le
    FROM personnage p
    ${portrait.jointure}
    LEFT JOIN race r ON r.id = p.race_id
    LEFT JOIN ethnie e ON e.id = p.ethnie_id
    LEFT JOIN magie mi ON mi.id = p.magie_innee_id
    LEFT JOIN magie ma ON ma.id = p.magie_acquise_id
    LEFT JOIN personnage_specialisation_magie psi ON psi.personnage_id = p.id AND psi.magie_id = p.magie_innee_id
    LEFT JOIN magie_specialisation msi ON msi.id = psi.specialisation_id AND msi.magie_id = psi.magie_id
    LEFT JOIN personnage_specialisation_magie psa ON psa.personnage_id = p.id AND psa.magie_id = p.magie_acquise_id
    LEFT JOIN magie_specialisation msa ON msa.id = psa.specialisation_id AND msa.magie_id = psa.magie_id
    LEFT JOIN metier me ON me.id = p.metier_id
    LEFT JOIN v_personnage_niveau n ON n.personnage_id = p.id
    LEFT JOIN utilisateur pu ON pu.id = p.proprietaire_id
    WHERE p.nature = 'pretire' OR p.id IN (SELECT personnage_id FROM v_personnage_visible WHERE utilisateur_id = ?)
    ORDER BY p.nom COLLATE NOCASE, p.id`).all(appelant.utilisateur).map(({ portrait_cle, portrait_x, portrait_y, portrait_zoom, proprietaire_id, proprietaire_nom, ...r }) => ({
    ...r,
    proprietaire: proprietaire_id === null ? null : { id: proprietaire_id, nom_affichage: proprietaire_nom },
    a_moi: proprietaire_id !== null && proprietaire_id === appelant.utilisateur,
    peut_ranger: peutRanger(r.nature, appelant),
    portrait: portraitDansLaListe(db, { id: r.id, portrait_cle, portrait_x, portrait_y, portrait_zoom }, floutees), dieux: [], classes: [], anomalies: 0,
  }));
  const parId = new Map(fiches.map((f) => [f.id, f]));
  // fiches supprimées : leur entrée part (pas celle d'une fiche que cet appelant ne voit pas : un autre la demandera)
  for (const id of IMAGES.keys()) if (!parId.has(id) && !db.prepare('SELECT 1 FROM personnage WHERE id = ?').get(id)) IMAGES.delete(id);
  // les dieux choisis, dans leur ordre (R478) ; base d'avant la migration 0196 : la colonne
  const dieux = aLaTable(db, 'personnage_dieu')
    ? 'SELECT x.personnage_id AS id, x.dieu_id, d.nom FROM personnage_dieu x JOIN dieu d ON d.id = x.dieu_id ORDER BY x.personnage_id, x.rang'
    : 'SELECT p.id, d.id AS dieu_id, d.nom FROM personnage p JOIN dieu d ON d.id = p.dieu_choisi_id';
  for (const { id, dieu_id, nom } of db.prepare(dieux).all()) parId.get(id)?.dieux.push({ dieu_id, nom });
  for (const c of db.prepare(`
    SELECT pc.personnage_id, pc.rang, pc.classe_id, c.nom AS classe, pc.specialite_id, s.nom AS specialite
    FROM personnage_classe pc JOIN classe c ON c.id = pc.classe_id LEFT JOIN specialite s ON s.id = pc.specialite_id
    ORDER BY pc.personnage_id, pc.rang`).all()) {
    const { personnage_id: id, ...classe } = c;
    parId.get(id)?.classes.push({ ...classe });
  }
  for (const a of db.prepare('SELECT personnage_id AS id, count(*) AS n FROM v_personnage_controle GROUP BY personnage_id').all()) {
    if (parId.has(a.id)) parId.get(a.id).anomalies = a.n;
  }
  return fiches;
}

/**
 * L'image du portrait du prétiré `id` (GET /api/personnages/<id>/portrait/ : la liste des personnages la montre sans recevoir les data URL de toutes
 * les fiches) : son empreinte et son type (imageDuPortrait), et `octets()`, qui ne la décode que si on la sert (pas pour un 304) ; null sans fiche,
 * sans portrait ou si l'image ne se décode pas.
 */
export function portraitDeFiche(db, id, appelant = SANS_SESSION) {
  const portrait = sqlDuPortrait(db);
  const ligne = droitsSurLaFiche(db, id, appelant) ? db.prepare(`SELECT ${portrait.cle} AS cle FROM personnage p ${portrait.jointure} WHERE p.id = ?`).get(id) : null;
  const image = imageDuPortrait(db, id, ligne?.cle);
  if (!image) return null;
  return {
    empreinte: image.empreinte,
    type: image.type,
    octets: () => octetsDuPortrait(db.prepare(`SELECT ${portrait.image} AS portrait FROM personnage p ${portrait.jointure} WHERE p.id = ?`).get(id)?.portrait),
  };
}

/**
 * Dépose une image de la biographie de la fiche `id` (R479), avec les droits d'écriture de la fiche (404 invisible, 403 sinon). Idempotent ; l'image non citée
 * par le texte disparaît au prochain enregistrement de la fiche (purgerLesImages). Elle n'entre pas dans la `version`.
 * Erreurs : ErreurFiche (400 image refusée, 403, 404, 409 trop d'images, 503 base sans la table).
 * @returns {{ empreinte: string, nouvelle: boolean }}
 */
export function deposerImageDeBiographie(db, id, image, appelant = SANS_SESSION, { tag: recu = null, remise = false, maintenant = new Date() } = {}) {
  db.exec('BEGIN IMMEDIATE');
  try {
    ficheAEcrire(db, id, appelant);
    if (!aLaTable(db, 'personnage_biographie_image') || !aLaGalerie(db)) throw new ErreurFiche(503, 'Les images de biographie ne sont pas disponibles pour le moment.');
    const refus = refusDeLImage(image);
    if (refus) throw new ErreurFiche(400, `L’image n’a pas été enregistrée : ${refus}.`, { problemes: [refus] });
    // R449 : une image que la page remet d'elle-même (Ctrl+Z, fiche rechargée) ne revient pas d'une suppression ; un choix neuf de l'image, si
    if (remise && placesDeLImage(id, empreinte(image)).some((place) => lireLaLigne(db, place)?.supprimee_le)) {
      throw new ErreurFiche(410, 'Cette image a été supprimée de la galerie.');
    }
    const { tag, problemes } = recu === null ? { tag: null, problemes: [] } : verifierLeTag(recu);
    // R446 : une image neuve sur cette fiche dit qui l'a faite ; la redéposer ne le redemande pas
    if (!problemes.length && !tag && !lireLImage(db, id, empreinte(image))) problemes.push('Dites qui a fait cette image : un artiste ou une IA.');
    if (problemes.length) throw new ErreurFiche(400, `L’image n’a pas été enregistrée : ${problemes.join(' ; ')}`, { problemes });
    const rangee = rangerLImage(db, id, image);
    if (rangee.refus) throw new ErreurFiche(409, `L’image n’a pas été enregistrée : ${rangee.refus}.`, { problemes: [rangee.refus] });
    if (rangee.nouvelle) noterLImageDeposee(db, id, image, tag, appelant, maintenant);
    else if (tag) {
      // un redépôt ne remplace jamais un tag écrit (corrigé depuis dans la galerie) ; il n'écrit que celui qui manque
      const { place, ligne, peut } = imageEnPlace(db, id, image, appelant);
      if (peut && !ligne?.tag && !memeTag(tag, tagDe(db, place, ligne))) ecrireLeTag(db, place, { tag }, { maintenant });
    }
    db.exec('COMMIT');
    return rangee;
  } catch (e) {
    annuler(db);
    throw e;
  }
}

/** Les deux places qu'une image de biographie peut prendre dans la galerie (R447). */
const placesDeLImage = (id, ref) => [{ source: 'portrait', empreinte: ref }, { source: 'fiche', personnage_id: id, empreinte: ref }];

/**
 * R452 : les empreintes des images de biographie de la fiche `id` que la galerie floute, retirées de la galerie comprises (sa liste les tait) ; null si
 * `appelant` ne voit pas la fiche.
 */
export function imagesFlouteesDeBiographie(db, id, appelant = SANS_SESSION) {
  if (!droitsSurLaFiche(db, id, appelant)) return null;
  if (!aLaTable(db, 'personnage_biographie_image')) return [];
  return db.prepare('SELECT empreinte FROM personnage_biographie_image WHERE personnage_id = ? ORDER BY empreinte').all(id)
    .map((l) => l.empreinte)
    .filter((ref) => placesDeLImage(id, ref).some((place) => lireLaLigne(db, place)?.floutee));
}

/** R482 : vrai si la galerie floute le portrait de la fiche `id`, dont la visibilité est déjà vérifiée ; faux sans portrait ni galerie. */
export function portraitFloute(db, id) {
  if (!aLaGalerie(db) || !portraitEnTable(db)) return false;
  const image = db.prepare('SELECT image FROM personnage_portrait WHERE personnage_id = ?').get(id)?.image;
  return Boolean(image) && placesDeLImage(id, empreinte(image)).some((place) => lireLaLigne(db, place)?.floutee);
}

/** L'image `ref` de la biographie de la fiche `id` si `appelant` voit la fiche : `{ empreinte, type, octets() }`, ou null (R451 : invisible = absente). */
export function imageDeBiographie(db, id, ref, appelant = SANS_SESSION) {
  if (!droitsSurLaFiche(db, id, appelant)) return null;
  const image = lireLImage(db, id, ref);
  if (!image) return null;
  return { empreinte: ref, type: image.slice('data:'.length, image.indexOf(';')), octets: () => octetsDuPortrait(image) };
}

/** Valeur d'une cellule : texte, nombre, booléen (0/1) ou null ; « "" » vaut null (champ laissé vide). */
function valeurDeCellule(v, ou, problemes) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  problemes.push(`${ou} : valeur refusée (texte, nombre, booléen ou null attendu)`);
  return null;
}

/** Les refus du sort préparé qu'une ligne de personnage_sort_prepare ne dit plus (elle n'existe que pour le sort préparé) : dits par le service, avec les mêmes mots. */
const MESSAGE_HYPER_HORS_PREPARE = 'seul le sort préparé se prépare en Mode Hyper (décision R172)';
const MESSAGE_CENT_SANS_HYPER = 'un sort préparé au Mode Hyper 100 % l’est aussi en Mode Hyper (décision R172)';
const MESSAGE_CRITIQUE_HORS_PREPARE = 'seul le sort préparé a une réussite critique figée à sa préparation (décision R182)';

/**
 * Clés uniques d'une table de la fiche dont « en double (…) » ne dit pas la règle, par leurs colonnes telles que SQLite les nomme : ce qu'elles
 * refusent. Un index unique partiel qui ne nomme que la fiche (« UNIQUE constraint failed: personnage_sort.personnage_id ») ; les dons obtenus des dons
 * « Variable » du Mage Bleu (décision R181, migration 0088 : un choix par don, clé primaire ; « chaque entrée ne se prend qu'une fois », UNIQUE).
 */
const UNIQUES_DE_LA_FICHE = Object.freeze({
  'personnage_sort_prepare.personnage_id': 'un seul sort préparé par fiche (décision R115)',
  // le sac et la ceinture se rangent dans la même table (migration 0183) ; le JSON, lui, a deux listes d'objets numérotées chacune par `rang`
  'personnage_objet.personnage_id, personnage_objet.lieu, personnage_objet.rang': 'en double (rang)',
  'personnage_bouclier_materiau.personnage_id, personnage_bouclier_materiau.materiau_id':
    'un matériau ne figure qu’une fois dans le bouclier : ses unités vont sur la même ligne (décision R481)',
  'personnage_specialisation_magie.personnage_id, personnage_specialisation_magie.magie_id': 'une seule spécialisation par magie de la fiche (décision R236)',
  'personnage_don_obtenu.personnage_id, personnage_don_obtenu.source': 'un don « Variable » n’obtient qu’une entrée (décision R181)',
  'personnage_don_obtenu.personnage_id, personnage_don_obtenu.entree_id':
    'cette entrée du tableau du Mage Bleu est déjà obtenue par un autre don « Variable » de la fiche : chaque entrée ne se prend qu’une fois (décision R181)',
});

/**
 * Les CHECK d'une table de la fiche qui disent une règle de forme, par leur texte (tel que SQLite le rend) : ce qu'ils refusent. personnage_arme
 * (décisions R167 et R524, migrations 0081 et 0206) : une arme du catalogue, une arme élémentaire ou une arme légendaire, l'une des trois ; le rang du bloc
 * avec l'objet ; l'arme d'origine et le nombre à une arme légendaire seulement ; un matériau à une arme du catalogue ou à une arme d'origine.
 */
const CHECKS_DE_LA_FICHE = Object.freeze({
  '(arme_id IS NOT NULL) + (arme_elementaire_id IS NOT NULL) + (objet_legendaire_id IS NOT NULL) = 1': 'une arme est une arme du catalogue (arme_id), une arme élémentaire (arme_elementaire_id) ou une arme légendaire (objet_legendaire_id), l’une des trois (décisions R167, R524)',
  '(objet_legendaire_id IS NULL) = (objet_legendaire_rang IS NULL)': 'une arme légendaire se désigne par son objet et le rang de son bloc, ensemble (décision R524)',
  'arme_origine_id IS NULL OR objet_legendaire_id IS NOT NULL': 'seule une arme légendaire a une arme d’origine (décision R524)',
  'nombre IS NULL OR objet_legendaire_id IS NOT NULL': 'seule une arme légendaire demande un nombre (décision R524)',
  'materiau_id IS NULL OR arme_id IS NOT NULL OR arme_origine_id IS NOT NULL': 'une arme élémentaire, ou légendaire sans arme d’origine, n’a pas de matériau (décisions R167, R524)',
  // les matériaux du bouclier (migration 0197, R481) : le rang et la quantité de chaque ligne
  "sexe IN ('F', 'M')": 'le sexe d’un personnage est F, M ou vide (décision R511)',
  "zone IN ('tete', 'torse', 'bras')": 'l’endroit choisi pour un don est Tête, Torse ou Bras (décision R510)',
  '(arme_famille_id IS NULL) <> (zone IS NULL)': 'le choix d’un don est une famille d’armes ou un endroit du corps, l’un des deux (décisions R507, R510)',
  'rang BETWEEN 1 AND 5': 'le rang d’un matériau du bouclier va de 1 à 5',
  'quantite >= 1': 'valeur hors des bornes (la quantité est d’au moins 1)',
  // un sort préparé en Mode Hyper ou au 100 % (migration 0086, contrainte nommée : SQLite donne son nom ; depuis la 0183, la ligne de personnage_sort_prepare
  // n'existe que pour le sort préparé : les messages MESSAGE_HYPER_HORS_PREPARE et MESSAGE_CRITIQUE_HORS_PREPARE sont dits par le service, avant d'écrire)
  personnage_sort_prepare_cent_avec_hyper: MESSAGE_CENT_SANS_HYPER,
  // la plage ne descend jamais sous « 1 à 1 » (décision R203) : le moteur y ramène le bonus total, une préparation n'est donc jamais refusée pour une
  // plage calculée sous 1 ; seule une valeur envoyée hors des bornes l'est
  personnage_sort_prepare_critique_bornes: 'la réussite critique figée d’un sort préparé (1 à N) a un N de 1 à 15 : jamais sous « 1 à 1 » (décision R203), '
    + 'jamais au-delà du plafond (décisions R180, R182)',
  // les CHECK de colonne de personnage_sort_prepare et de personnage_portrait (migration 0183) : les messages d'avant, avec les noms de colonne d'avant
  'jet IS NULL OR jet BETWEEN 1 AND 100': 'valeur hors des bornes (prepare_jet IS NULL OR (prepare = 1 AND prepare_jet BETWEEN 1 AND 100))',
  "image GLOB 'data:image/*' AND length(image) <= 700000": "valeur hors des bornes (portrait IS NULL OR (portrait GLOB 'data:image/*' AND length(portrait) <= 700000))",
  'x IS NULL OR x BETWEEN 0 AND 1': 'valeur hors des bornes (portrait_x IS NULL OR portrait_x BETWEEN 0 AND 1)',
  'y IS NULL OR y BETWEEN 0 AND 1': 'valeur hors des bornes (portrait_y IS NULL OR portrait_y BETWEEN 0 AND 1)',
  'zoom IS NULL OR zoom BETWEEN 1 AND 4': 'valeur hors des bornes (portrait_zoom IS NULL OR portrait_zoom BETWEEN 1 AND 4)',
  // un objet du sac ou de la ceinture (R89 : un carquois vide, quantité 0, à la ceinture seulement)
  "(lieu = 'sac' AND rang >= 1 AND quantite >= 1) OR (lieu = 'ceinture' AND rang BETWEEN 1 AND 3 AND quantite >= 0)":
    'valeur hors des bornes (un objet du sac : rang et quantité d’au moins 1 ; un objet de la ceinture : rang de 1 à 3, quantité d’au moins 0, décision R89)',
});

/** Message d’une contrainte de la base, en français (exporté pour les tests). */
export function expliquer(message) {
  let m;
  if ((m = /^NOT NULL constraint failed: \w+\.(\w+)$/.exec(message))) return `« ${m[1]} » est obligatoire`;
  if ((m = /^CHECK constraint failed: ([\s\S]+)$/.exec(message))) {
    const texte = m[1].replace(/\s+/g, ' ').trim();
    return CHECKS_DE_LA_FICHE[texte] ?? `valeur hors des bornes (${texte})`;
  }
  if ((m = /^UNIQUE constraint failed: (.+)$/.exec(message))) {
    // un index unique partiel sur la seule fiche (personnage_sort_prepare, migration 0067) : SQLite ne nomme que personnage_id ; une clé qui dit une règle (R181)
    if (Object.hasOwn(UNIQUES_DE_LA_FICHE, m[1].trim())) return UNIQUES_DE_LA_FICHE[m[1].trim()];
    const noms = m[1].split(',').map((c) => c.trim());
    const cols = noms.map((c) => c.replace(/^\w+\./, '')).filter((c) => c !== 'personnage_id');
    // un autre index sur la seule fiche : sa table, plutôt que « en double () »
    if (!cols.length) return `une seule ligne par fiche (${/^(\w+)\./.exec(noms[0])?.[1] ?? noms[0]})`;
    return `en double (${cols.join(', ')})`;
  }
  // un choix que les règles n'ont plus (don ou spécialité supprimé depuis le site de dev, D11) : la page a été construite avant
  if (/FOREIGN KEY constraint failed/.test(message)) return 'un choix de la fiche (don, spécialité…) n’existe plus dans les règles : rechargez la page';
  if ((m = /^cannot store (\w+) value in (\w+) column \w+\.(\w+)$/.exec(message))) {
    return `« ${m[3]} » : ${m[2] === 'INTEGER' ? 'un nombre entier' : m[2] === 'TEXT' ? 'un texte' : m[2]} est attendu`;
  }
  return message;
}

/**
 * Un objet du sac ou de la ceinture du JSON, en colonnes de personnage_objet (migration 0183) : { lieu (posé par l'appelant), rang, ressource_id, nom, quantite }.
 * Le `nom` du JSON est obligatoire et écrit tel quel (NOT NULL : la fiche garde son nom après un renommage de la ressource, R89). Rend null (et un problème) si une valeur est refusée.
 */
function ligneDObjet(db, l, ou, problemes) {
  const dejaVus = problemes.length;
  const v = Object.fromEntries(['rang', 'nom', 'quantite', 'ressource_id'].filter((c) => c in l).map((c) => [c, valeurDeCellule(l[c], `${ou}.${c}`, problemes)]));
  if (problemes.length > dejaVus) return null;
  if (v.nom === null || v.nom === undefined) {
    problemes.push(`${ou} : « nom » est obligatoire`);
    return null;
  }
  return v;
}

/**
 * Le sort préparé d'une ligne de `sorts[]` du JSON (les six champs `prepare*`), en colonnes de personnage_sort_prepare : null si la ligne n'est pas le sort
 * préparé (`prepare` = 0 ou absent). Ce que la ligne portait de préparation sans l'être est refusé comme avant (les CHECK de personnage_sort : le jet et la
 * posture, le Mode Hyper, le 100 %, la réussite critique) ; une valeur hors de 0 ou 1 pour une case, ou nulle, aussi.
 */
function ligneDeSortPrepare(l, ou, problemes) {
  const dejaVus = problemes.length;
  const v = Object.fromEntries(CHAMPS_DU_SORT.filter((c) => c in l).map((c) => [c, valeurDeCellule(l[c], `${ou}.${c}`, problemes)]));
  if (problemes.length > dejaVus) return null;
  const obligatoire = (c) => {
    if (c in v && v[c] === null) problemes.push(`${ou} : « ${c} » est obligatoire`);
    else if (c in v && v[c] !== 0 && v[c] !== 1) problemes.push(`${ou} : valeur hors des bornes (${c} IN (0, 1))`);
  };
  for (const c of ['prepare', 'prepare_hyper', 'prepare_cent']) obligatoire(c);
  if (problemes.length > dejaVus) return null;
  const hyper = v.prepare_hyper ?? 0;
  const cent = v.prepare_cent ?? 0;
  if (!(v.prepare ?? 0)) {
    // pas le sort préparé : rien de la préparation ne se garde (les messages d'avant les CHECK de personnage_sort)
    if ((v.prepare_jet ?? null) !== null) problemes.push(`${ou} : valeur hors des bornes (prepare_jet IS NULL OR (prepare = 1 AND prepare_jet BETWEEN 1 AND 100))`);
    if ((v.prepare_posture_id ?? null) !== null) problemes.push(`${ou} : valeur hors des bornes (prepare_posture_id IS NULL OR prepare = 1)`);
    if (hyper) problemes.push(`${ou} : ${MESSAGE_HYPER_HORS_PREPARE}`);
    else if (cent) problemes.push(`${ou} : ${MESSAGE_CENT_SANS_HYPER}`);
    if ((v.prepare_critique ?? null) !== null) problemes.push(`${ou} : ${MESSAGE_CRITIQUE_HORS_PREPARE}`);
    return null;
  }
  return { jet: v.prepare_jet ?? null, posture_id: v.prepare_posture_id ?? null, hyper, cent, critique: v.prepare_critique ?? null };
}

/**
 * Écrit le portrait de la fiche `id` (migration 0183 : personnage_portrait) d'après les champs `portrait`, `portrait_x`, `portrait_y`, `portrait_zoom` de
 * l'envoi : un champ absent garde sa valeur, un champ présent la remplace (null : le logo, ou un cadrage non encore fait). Une ligne existe seulement pour une
 * fiche qui a une image : sans image, la ligne est retirée (un cadrage seul ne se lit nulle part). Sans personnage_portrait (base d'avant), ce sont des colonnes de
 * `personnage`, écrites avec la ligne.
 */
function ecrireLePortrait(db, id, entree, problemes) {
  if (!portraitEnTable(db) || !Object.keys(CHAMPS_DU_PORTRAIT).some((c) => c in entree)) return;
  const avant = db.prepare('SELECT image, x, y, zoom FROM personnage_portrait WHERE personnage_id = ?').get(id);
  const valeurs = {};
  for (const [champ, colonne] of Object.entries(CHAMPS_DU_PORTRAIT)) {
    valeurs[colonne] = champ in entree ? valeurDeCellule(entree[champ], champ, problemes) : avant?.[colonne] ?? null;
  }
  if (problemes.length) return;
  if (valeurs.image === null) {
    db.prepare('DELETE FROM personnage_portrait WHERE personnage_id = ?').run(id);
    return;
  }
  try {
    db.prepare('INSERT OR REPLACE INTO personnage_portrait (personnage_id, image, x, y, zoom) VALUES (?, ?, ?, ?, ?)').run(id, valeurs.image, valeurs.x, valeurs.y, valeurs.zoom);
  } catch (e) {
    // les champs de la fiche gardent leur nom d'avant (portrait, portrait_x…)
    problemes.push(expliquer(e.message).replace(/^« (image|x|y|zoom) »/, (_, c) => `« ${Object.keys(CHAMPS_DU_PORTRAIT).find((k) => CHAMPS_DU_PORTRAIT[k] === c)} »`));
  }
}

/** Contrôle de forme du JSON reçu (avant toute écriture) : champs connus, listes d'objets, valeurs simples. */
function verifierForme(db, entree, problemes) {
  if (!entree || typeof entree !== 'object' || Array.isArray(entree)) {
    throw new ErreurFiche(400, 'Une fiche est un objet JSON.');
  }
  const modifiables = new Set([...colonnesModifiables(db), ...champsDeRacineEnTable(db)]);
  for (const cle of Object.keys(entree)) {
    if (modifiables.has(cle) || COLONNES_DU_SERVICE.includes(cle) || cle === CHAMP_VERSION) continue;
    if (COLONNES_RETIREES.personnage.includes(cle)) continue; // colonne que les règles ont retirée (fichier exporté avant, page restée ouverte) : ignorée
    // colonne ajoutée par les règles, absente d'une base vivante d'avant (le service y retombe si la reconstruction échoue) : ignorée si elle ne porte rien
    if (ajouteeSansRien('personnage', cle, entree[cle])) continue;
    if (cle in PARTIES_DE_FICHE) {
      const liste = entree[cle];
      const table = tableDeLaPartie(db, cle);
      if (!Array.isArray(liste)) problemes.push(`${cle} : une liste est attendue`);
      else if (liste.length > LIGNES_MAX) problemes.push(`${cle} : ${liste.length} lignes, au plus ${LIGNES_MAX}`);
      else if (!infos(db, table).length) {
        // une table que la base vivante n'a pas encore (base d'avant) : une liste vide ne porte rien, une autre serait perdue
        if (liste.length) problemes.push(`${cle} : pas encore dans cette base, ses lignes seraient perdues`);
      } else {
        const colonnes = new Set(colonnesDuJson(db, table));
        liste.forEach((l, i) => {
          if (!l || typeof l !== 'object' || Array.isArray(l)) problemes.push(`${cle}[${i}] : un objet est attendu`);
          else for (const c of Object.keys(l)) if (!colonnes.has(c) && !ajouteeSansRien(table, c, l[c])) problemes.push(`${cle}[${i}] : champ inconnu « ${c} »`);
        });
      }
      continue;
    }
    problemes.push(`champ inconnu « ${cle} »`);
  }
}

/** Le refus d'un tag changé sur une image inchangée par qui ne le peut pas (R448). */
const TAG_D_UN_AUTRE = 'Seuls un Créateur et la personne qui a mis cette image en ligne changent son tag.';

/** La place de l'image `image` posée sur la fiche `id`, sa ligne, et si `appelant` peut en changer le tag. */
function imageEnPlace(db, id, image, appelant) {
  const { nature, proprietaire_id: joueur } = db.prepare('SELECT nature, proprietaire_id FROM personnage WHERE id = ?').get(id);
  const place = placeDeLImage(db, id, image, nature);
  const ligne = lireLaLigne(db, place);
  const peut = peutChangerLeTag({ ligne, joueurId: place.source === 'fiche' ? joueur : null }, appelant);
  return { nature, place, ligne, peut };
}

/** Une image neuve sur la fiche `id`, portrait ou biographie (R447) : le dépôt est noté dans la galerie, avec le tag reçu. */
function noterLImageDeposee(db, id, image, tag, appelant, maintenant) {
  const { nature, place, ligne, peut } = imageEnPlace(db, id, image, appelant);
  // une image du site sur la fiche d'un joueur n'est pas à lui : aucun dépôt ne s'y note (ni ligne, ni date : le bestiaire ne retient rien, et qui la
  // met en ligne ensuite reste à noter) ; supprimée auparavant, elle revient (C2, 8)
  if (place.source === 'portrait' && nature !== 'pretire') {
    if (ligne?.supprimee_le) moderer(db, place, { supprimee: false }, { maintenant });
    return;
  }
  // le tag montré, renvoyé tel quel, ne s'écrit pas (C2, 6) ; un tag déjà écrit ne se remplace que par qui le peut (la clé de dépôt, qui crée des
  // prétirés, ne modifie pas : R456)
  const garde = !tag || (ligne?.tag && !peut) || memeTag(tag, tagDe(db, place, ligne));
  noterLeDepot(db, place, garde ? {} : { tag }, { auteur: appelant.utilisateur, maintenant });
}

/**
 * Le tag du portrait enregistré (R447), après ecrireLePortrait et dans sa transaction ; il n'entre pas dans la fiche, donc pas dans sa `version`. Image
 * neuve : le dépôt est noté. La même image : seul un tag différent de celui montré s'écrit (sinon le tag par défaut se figerait), et seulement de qui le peut.
 */
function ecrireLeTagDuPortrait(db, id, imageDAvant, tag, appelant, maintenant) {
  const image = db.prepare('SELECT image FROM personnage_portrait WHERE personnage_id = ?').get(id)?.image ?? null;
  const neuve = image !== imageDAvant;
  if (!image || (!neuve && !tag)) return; // rien à chercher : un enregistrement ordinaire n'écrit rien de plus
  if (neuve) {
    noterLImageDeposee(db, id, image, tag, appelant, maintenant);
    return;
  }
  const { place, ligne, peut } = imageEnPlace(db, id, image, appelant);
  if (memeTag(tag, tagDe(db, place, ligne))) return;
  if (!peut) throw new ErreurFiche(403, TAG_D_UN_AUTRE);
  ecrireLeTag(db, place, { tag }, { maintenant });
}

/**
 * Crée (sans `id`) un prétiré, ou modifie (avec `id`) la fiche `id` — un prétiré, ou la fiche d'un joueur que `appelant` écrit (son propriétaire ou un
 * Créateur, R318 ; sans lui, un prétiré seulement) — à partir du JSON `entree`. La nature, le propriétaire et la visibilité ne changent jamais ici : ils ont
 * leurs routes (transfererFiche, reglerLaVisibilite). Une colonne absente du JSON garde sa valeur (création : celle
 * d'une fiche vide) ; une liste présente remplace toute la liste, une liste absente ne change pas. Modifier exige la `version` lue : si la fiche a
 * changé depuis, rien n'est écrit (409). Rend { personnage, controles, niveau }. Erreurs : ErreurFiche (400 forme ou contrainte, 403, 404, 409).
 * La clé d'une table que les règles ont retirée est convertie d'abord (sansPartiesRetirees de src/lib/fiche-format.mjs) : une page restée ouverte
 * qui envoie encore `progression` enregistre ses gains de niveau en deux totaux (décision R73), sans « champ inconnu ». Une `progression` non vide
 * envoyée AVEC les deux totaux (progressionAvecGains : page d'avant 0045 qui a repris les totaux d'une réponse) ne se concilie pas avec eux : refus
 * 409 (PAGE_D_AVANT), rien n'est écrit, plutôt que d'en jeter une sans le dire. De même une liste `armures` (une armure par emplacement, avant la
 * migration 0055) donne l'armure de la fiche, chaque autre pièce une ligne datée dans les notes (décision R95) ; envoyée avec les nouvelles clés de
 * l'armure (armuresAvecArmure) : refus 409. `bouclier_materiau_id` (avant la migration 0197) devient la liste `bouclier_materiaux`, une ligne avec
 * autant d'unités que la classe de la forme (R481 ; avec une liste qui le contredit, bouclierAvecMatiere : refus 409), et les accessoires d'avant (nom,
 * effet hors table, Ceinture, Autre) sont convertis (R97). Une page d'avant 0197 rechargée avec la fiche d'aujourd'hui ne lit pas les matériaux du bouclier :
 * un envoi qui les ferait perdre est refusé (bouclierSansSesMateriaux : 409).
 * Des sorts qui portent leurs NM du MJ (`nm_cadeau`, avant la migration 0066) donnent les NM du MJ de la fiche (R118) ; avec `nm_mj` et des NM du MJ
 * sur un sort (nmDuMjAvecCadeaux) : refus 409. Des sorts qui portent leur livre (`nm_livre`, avant la migration 0082) donnent les livres de la fiche,
 * `livres_sorts` (R169 : livresDesSorts) ; avec `livres_sorts` et un livre sur un sort (livresAvecLivresDesSorts) : refus 409. Des maîtrises d'avant la migration 0076 (`maitrises_armes`, l'arme choisie d'un choix d'acquis) sont notées
 * en une ligne datée, aucun choix posé (R153) ; avec les choix de maîtrise `maitrise_choix` (maitrisesAvecChoix) : refus 409. Des armes d'avant la
 * migration 0081 (un élément posé sur une arme du catalogue, `amelioration_elementaire_id`) prennent la forme de la décision R167 (une arme du catalogue
 * OU une arme élémentaire, un seul niveau d'amélioration : armesDAvant), ce qu'elles perdent noté, daté. Les choix de maîtrise
 * eux-mêmes ne sont refusés que par les contraintes de la base : un choix hors de sa source, une limite écrite ou le plafond dépassés sont signalés
 * par v_personnage_controle (R148 à R150), jamais refusés.
 * L'armure (décision R165) : la fiche enregistrée (l'envoi, avec ce qu'il ne change pas) qui porte une armure ET une armure élémentaire, l'« élément »
 * d'une page d'avant (R95), est convertie comme à la reconstruction de la base vivante (l'élément devient l'armure, avec son amélioration ; l'armure
 * d'origine notée) plutôt que refusée : c'est la forme d'avant elle-même, que R165 (8) convertit, et non deux formes qu'on ne sait pas concilier
 * (armuresAvecArmure). Une armure « Familier », une armure élémentaire d'une magie absente et une armure trop lourde pour le poids portable (R165 (6),
 * (7) : le calcul du moteur de la fiche sur la fiche enregistrée, lib/poids-portable-db.mjs#poidsPortableDeLaBase) ne sont jamais enregistrées : retirées
 * et notées, datées (serveur/fiches-retraits.mjs#retirerLesArmuresHorsRegle). `poidsPortable` ((db, id) => 0 à 3 ou null) remplace ce calcul (tests) ;
 * null : pas d'étape du poids.
 * `auCompte` (R322, création seulement ; sans effet sur une modification) : la fiche neuve n'est pas un prétiré mais une fiche de joueur privée du compte
 * de `appelant` (rattachementAuCompte, comme « Copier le prétiré ») ; 403 sans session de niveau Joueur, MJ ou Créateur, avant toute validation.
 * `plafond` (entier ou null) : le plafond de fiches de joueur du compte (verifierLePlafond) ; 409 au-delà.
 * `portrait_tag` (R447), à la racine de `recue` : l'auteur du portrait, rangé dans la galerie (ecrireLeTagDuPortrait), jamais dans la fiche ; 400 tag
 * invalide, 403 tag d'un autre, 503 base sans galerie. Le 409 le rend à côté de `personnage`.
 */
export function enregistrerFiche(db, recue, { id = null, maintenant = new Date(), poidsPortable = undefined, appelant = SANS_SESSION, auCompte = false, plafond = null } = {}) {
  const problemes = [];
  // R322 : `auCompte` (création seulement) range la fiche neuve au compte de `appelant` (rattachementAuCompte : nature joueur, privée) au lieu d'un prétiré ;
  // refusée (403) avant toute validation d'une session qui ne peut pas posséder de fiche
  const rattacher = auCompte && id === null;
  if (rattacher && !peutSeRattacher(appelant)) throw new ErreurFiche(403, MESSAGE_CREATION_AU_COMPTE);
  if (progressionAvecGains(recue) || armuresAvecArmure(recue) || bouclierAvecMatiere(recue) || entrainementAvecLignes(recue) || nmDuMjAvecCadeaux(recue)
    || maitrisesAvecChoix(recue) || livresAvecLivresDesSorts(recue) || dieuChoisiHorsDesDieux(recue)) {
    throw new ErreurFiche(409, PAGE_D_AVANT);
  }
  const nomDans = (table) => (x) => db.prepare(`SELECT nom FROM "${table}" WHERE id = ?`).get(x)?.nom ?? null;
  // le tag du portrait sort du corps avant tout le reste : ce n'est pas un champ de la fiche
  let tag = null;
  if (recue && typeof recue === 'object' && 'portrait_tag' in recue) {
    const { portrait_tag: recuTag, ...reste } = recue;
    recue = reste;
    if (recuTag !== null && recuTag !== undefined) {
      if (!aLaGalerie(db)) throw new ErreurFiche(503, 'La galerie n’est pas disponible pour le moment : la fiche n’a pas été enregistrée, l’auteur de son portrait serait perdu.');
      const verifie = verifierLeTag(recuTag);
      tag = verifie.tag;
      problemes.push(...verifie.problemes);
    }
  }
  // les notes enregistrées : une ligne de conversion s'y ajoute quand l'envoi (partiel) n'a pas les siennes ; la version, contrôlée plus bas, garantit
  // qu'elles n'ont pas changé depuis
  // (la forme enregistrée du bouclier aussi : la quantité d'un matériau d'avant quand l'envoi n'a pas la forme, R481)
  const enregistree = id === null ? null : db.prepare('SELECT notes, bouclier_classe_id FROM personnage WHERE id = ?').get(id);
  const notes = enregistree?.notes ?? null;
  const libelle = db.prepare('SELECT libelle FROM accessoire_effet WHERE id = ?');
  const famille = db.prepare('SELECT nom, de_brut AS de, ordre FROM arme_famille WHERE id = ?');
  const don = db.prepare('SELECT k.nom, c.nom AS classe FROM capacite k LEFT JOIN classe c ON c.id = k.classe_id WHERE k.id = ?');
  const objet = (l) => (l ? { ...l } : null);
  // (une armure et son « élément », avant la décision R165 : convertie après l'écriture, sur la fiche enregistrée, plus bas)
  // une arme d'avant la migration 0081 (décisions R167, R401 : fiche-format.mjs#armeDAvant) : son nom et sa famille, celui de l'élément posé, les niveaux
  const arme = db.prepare('SELECT a.nom, f.nom AS famille FROM arme a LEFT JOIN arme_famille f ON f.id = a.famille_id WHERE a.id = ?');
  const armeElementaire = db.prepare('SELECT nom FROM arme_elementaire WHERE id = ?');
  const niveau = db.prepare('SELECT niveau FROM amelioration_equipement WHERE id = ?');
  const forme = enregistree?.bouclier_classe_id ?? null;
  let entree = materiauEnColonne(db, sansPartiesRetirees(recue, {
    instant: instant(maintenant), notes, forme, armureDouble: false,
    noms: {
      classeDuBouclier: (x) => classeDuBouclier(db, x),
      armure: nomDans('armure'), emplacement: nomDans('armure_emplacement'), ressource: nomDans('ressource'), accessoire: (x) => libelle.get(x)?.libelle ?? null,
      competence: nomDans('competence'), famille: (x) => objet(famille.get(x)), don: (x) => objet(don.get(x)),
      arme: (x) => objet(arme.get(x)), armeElementaire: (x) => objet(armeElementaire.get(x)), niveau: (x) => niveau.get(x)?.niveau ?? null,
    },
  }), forme);
  // base d'avant la migration 0196 : la liste des dieux redevient la colonne, qui n'en garde qu'un
  if (Array.isArray(entree?.dieux) && !aLaTable(db, 'personnage_dieu') && colonnesDe(db, 'personnage').includes('dieu_choisi_id')) {
    if (entree.dieux.length > 1) problemes.push('dieux : cette base n’en garde qu’un pour le moment, les autres seraient perdus');
    const { dieux, ...reste } = entree;
    entree = { ...reste, dieu_choisi_id: dieux[0]?.dieu_id ?? null };
  }
  verifierForme(db, entree, problemes);
  if (problemes.length) throw new ErreurFiche(400, 'La fiche n’a pas été enregistrée.', { problemes });

  const creation = id === null;
  db.exec('BEGIN IMMEDIATE');
  let ouverte = true;
  try {
    db.exec('PRAGMA defer_foreign_keys = ON'); // références contrôlées à la fin, avec le détail (clesRompues)
    if (!creation) ficheAEcrire(db, id, appelant);
    const avant = creation ? null : lireLaFiche(db, id);
    if (!creation) {
      if (!avant) throw new ErreurFiche(404, 'Fiche introuvable.');
      if (entree[CHAMP_VERSION] !== avant[CHAMP_VERSION]) {
        throw new ErreurFiche(409, 'Cette fiche a été modifiée entre-temps : rechargez-la avant de l’enregistrer.', { personnage: avant, portrait_tag: tagDuPortrait(db, id, appelant), portrait_floute: portraitFloute(db, id) });
      }
      if (bouclierSansSesMateriaux(recue, avant.bouclier_materiaux)) throw new ErreurFiche(409, PAGE_D_AVANT);
    }
    const t = instant(maintenant);
    const modifiables = colonnesModifiables(db);
    const ligne = {};
    for (const c of modifiables) {
      // la biographie s'écrit à part (R479) : refusée, la précédente reste et le reste de la fiche s'enregistre
      if (c !== 'biographie' && c in entree) ligne[c] = valeurDeCellule(entree[c], c, problemes);
    }
    if (problemes.length) throw new ErreurFiche(400, 'La fiche n’a pas été enregistrée.', { problemes });
    if (creation) {
      id = randomUUID();
      const depart = { ...ficheVide(), ...Object.fromEntries(COLONNES_RETIREES.personnage.map((c) => [c, DEPART_DES_COLONNES_RETIREES[c] ?? null])) };
      const complete = { ...Object.fromEntries(modifiables.filter((c) => c in depart).map((c) => [c, valeurDeCellule(depart[c], c, problemes)])), ...ligne };
      const rattachement = rattacher ? rattachementAuCompte(db, appelant, MESSAGE_CREATION_AU_COMPTE, plafond) : { nature: 'pretire', proprietaire_id: null, visibilite: 'tous' };
      const valeurs = { id, ...rattachement, cree_le: t, modifie_le: t, ...complete };
      const cols = Object.keys(valeurs);
      try {
        db.prepare(`INSERT INTO personnage (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...Object.values(valeurs));
      } catch (e) {
        problemes.push(expliquer(e.message));
      }
    } else {
      const valeurs = { ...ligne, modifie_le: t > avant.cree_le ? t : avant.cree_le };
      const cols = Object.keys(valeurs);
      try {
        db.prepare(`UPDATE personnage SET ${cols.map((c) => `"${c}" = ?`).join(', ')} WHERE id = ?`).run(...Object.values(valeurs), id);
      } catch (e) {
        problemes.push(expliquer(e.message));
      }
    }

    // un prétiré qui change ou perd son image : elle reste « du site » sur les copies (R447)
    if (!creation && !problemes.length && 'portrait' in entree && (entree.portrait || null) !== avant.portrait) retenirLImageDuSite(db, id);
    if (!problemes.length) ecrireLePortrait(db, id, entree, problemes);
    if (!problemes.length && portraitEnTable(db) && aLaGalerie(db)) ecrireLeTagDuPortrait(db, id, avant?.portrait ?? null, tag, appelant, maintenant);

    if (!problemes.length) {
      for (const [cle, table] of partiesDeLaBase(db)) {
        if (!(cle in entree)) continue;
        // le sac et la ceinture se rangent dans personnage_objet (migration 0183) : seul le lieu de la liste est remplacé ; les lignes de sort préparé
        // partent avec leur sort (clé étrangère en cascade, effacée aussi ici : une base sans les clés étrangères)
        if (table === 'personnage_objet') db.prepare('DELETE FROM personnage_objet WHERE personnage_id = ? AND lieu = ?').run(id, LIEUX_DES_OBJETS[cle]);
        else {
          if (table === 'personnage_sort' && sortPrepareEnTable(db)) db.prepare('DELETE FROM personnage_sort_prepare WHERE personnage_id = ?').run(id);
          db.prepare(`DELETE FROM "${table}" WHERE personnage_id = ?`).run(id);
        }
        const colonnes = colonnesDeDetail(db, table);
        const enColonnes = (l, i) => {
          // personnage_maitrise_choix : la `source` du JSON devient capacite_id ou classe_id + classe_rang (migration 0167)
          if (table !== 'personnage_maitrise_choix') return l;
          const { source, ...reste } = l;
          const c = colonnesDeLaSourceDeMaitrise(source);
          if (!c) {
            problemes.push(`${cle}[${i}] : « source » est obligatoire (le don, ou « <classe>#maitrise-arme:<rang> »)`);
            return null;
          }
          return { ...reste, ...c };
        };
        // une colonne que les règles ont retirée et que cette base (d'avant) exige encore : sa valeur de départ
        const departs = Object.entries(DEPART_DES_COLONNES_RETIREES_DE_DETAIL[table] ?? {}).filter(([c]) => colonnes.includes(c));
        entree[cle].forEach((l0, i) => {
          const l = enColonnes(departs.length ? { ...Object.fromEntries(departs), ...l0 } : l0, i);
          if (!l) return; // source illisible : le problème est noté
          const dejaVus = problemes.length;
          // personnage_objet : le lieu de la liste, et son nom tel quel (migration 0183, R89)
          const objet = table === 'personnage_objet' ? ligneDObjet(db, l, `${cle}[${i}]`, problemes) : null;
          if (table === 'personnage_objet' && !objet) return; // valeur refusée ou nom absent : le problème est noté
          const cols = objet ? ['lieu', ...Object.keys(objet)] : colonnes.filter((c) => c in l);
          const valeurs = objet ? [LIEUX_DES_OBJETS[cle], ...Object.values(objet)] : cols.map((c) => valeurDeCellule(l[c], `${cle}[${i}].${c}`, problemes));
          if (problemes.length > dejaVus) return; // valeur refusée : la ligne n'est pas tentée
          const sortPrepare = table === 'personnage_sort' && sortPrepareEnTable(db) ? ligneDeSortPrepare(l, `${cle}[${i}]`, problemes) : null;
          if (problemes.length > dejaVus) return;
          try {
            db.prepare(`INSERT INTO "${table}" (personnage_id${cols.map((c) => `, "${c}"`).join('')}) VALUES (?${', ?'.repeat(cols.length)})`).run(id, ...valeurs);
          } catch (e) {
            problemes.push(`${cle}[${i}] : ${expliquer(e.message)}`);
            return;
          }
          if (sortPrepare) {
            try {
              db.prepare('INSERT INTO personnage_sort_prepare (personnage_id, sort_id, jet, posture_id, hyper, cent, critique) VALUES (?, ?, ?, ?, ?, ?, ?)')
                .run(id, l.sort_id, sortPrepare.jet, sortPrepare.posture_id, sortPrepare.hyper, sortPrepare.cent, sortPrepare.critique);
            } catch (e) {
              problemes.push(`${cle}[${i}] : ${expliquer(e.message)}`);
            }
          }
        });
      }
    }
    if (!problemes.length) {
      for (const r of clesRompues(db, 'personnage', { ou: 't.id = ?', valeurs: [id] })) {
        problemes.push(`« ${r.colonnes.join(', ')} » : « ${r.valeur} » n’existe pas dans les règles (${r.parent})`);
      }
      for (const [cle, table] of partiesDeLaBase(db)) {
        // un lieu d'objets à la fois (le sac, la ceinture) : la liste qui porte la référence rompue est nommée
        const ou = table === 'personnage_objet' ? { ou: 't.personnage_id = ? AND t.lieu = ?', valeurs: [id, LIEUX_DES_OBJETS[cle]] } : { ou: 't.personnage_id = ?', valeurs: [id] };
        for (const r of clesRompues(db, table, ou)) {
          problemes.push(`${cle} : « ${r.colonnes.join(', ')} » = « ${r.valeur} » n’existe pas dans les règles (${r.parent})`);
        }
      }
      // la posture du sort préparé (personnage_sort_prepare) : nommée comme le champ du JSON
      if (sortPrepareEnTable(db)) {
        for (const r of clesRompues(db, 'personnage_sort_prepare', { ou: 't.personnage_id = ?', valeurs: [id] })) {
          if (r.colonnes.length === 1 && r.colonnes[0] === 'posture_id') problemes.push(`sorts : « prepare_posture_id » = « ${r.valeur} » n’existe pas dans les règles (${r.parent})`);
        }
      }
    }
    // R478 : une réponse seule (« Pas de Dieu choisi », « Agnostique »…) ne se mêle à aucun autre choix
    if (!problemes.length && 'dieux' in entree && aLaTable(db, 'personnage_dieu')) {
      const choisis = db.prepare('SELECT x.dieu_id, d.nom FROM personnage_dieu x JOIN dieu d ON d.id = x.dieu_id WHERE x.personnage_id = ? ORDER BY x.rang').all(id);
      if (melangeDeDieux(choisis.map((c) => c.dieu_id))) {
        const seule = choisis.find((c) => estReponseSeule(c.dieu_id));
        problemes.push(`dieux : « ${seule.nom} » reste seul, sans autre dieu (décision R478)`);
      }
    }
    if (problemes.length) throw new ErreurFiche(400, 'La fiche n’a pas été enregistrée.', { problemes });
    // décision R165 : jamais deux armures (l'élément d'une fiche d'avant devient l'armure), ni une armure « Familier », ni une armure élémentaire d'une
    // magie que le personnage n'a pas, ni une armure trop lourde (le poids portable de la fiche enregistrée : classe, niveau, dons, race, magie innée
    // de l'envoi) : retirées et notées, datées, dans la fiche enregistrée (envoi complet ou partiel, qui garde les colonnes absentes) ; la réponse
    // rend la fiche et ses notes
    let biographieRefusee = null;
    if ('biographie' in entree && colonnesDe(db, 'personnage').includes('biographie')) {
      const refus = ecrireLaBiographie(db, id, entree.biographie);
      if (refus.length) biographieRefusee = { message: 'La biographie n’a pas été enregistrée ; le reste de la fiche l’est.', problemes: refus };
    }
    purgerLesImages(db, id);
    const portable = poidsPortable === undefined ? poidsPortableDeLaBase(db) : poidsPortable;
    noterLesRetraits(db, retirerLesArmuresHorsRegle(db, nouveauxRetraitsDeFiches(), { personnage: id, poidsPortable: portable }), t);

    const controles = controlesDe(db, id);
    try {
      db.exec('COMMIT');
    } catch (e) {
      throw new ErreurFiche(400, 'La fiche n’a pas été enregistrée.', { problemes: [expliquer(e.message)] });
    }
    ouverte = false;
    return { personnage: lireLaFiche(db, id), controles, niveau: niveauDe(db, id), ...(biographieRefusee ? { biographie_refusee: biographieRefusee } : {}) };
  } finally {
    if (ouverte) annuler(db);
  }
}
