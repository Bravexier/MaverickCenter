// Les paramètres communs aux deux sites (docs/serveur.md, « Paramètres communs » ; décision R… du registre : « page de paramètres à coté de debug sur le site de
// dev. Ces paramètres seront communs aux deux sites de façon à ce que changer sur le site de dev l'applique instantanément sur le site de prod »).
//
// UN fichier JSON sur l'hôte (`parametres.json`, dans un dossier monté dans les deux conteneurs : écriture sur le site de dev, lecture seule en production).
// Le site de dev l'écrit (page Paramètres, Créateur seulement) de façon atomique (fichier temporaire du même dossier, puis rename) ; les deux services le
// relisent dès qu'il change (date, inode, taille : jamais un redémarrage), comme serveur/acces.mjs relit `acces.json`.
//
// Fichier absent, illisible ou invalide : le service garde ses DERNIERS BONS réglages, sinon les valeurs prudentes par défaut (DEFINITIONS). Jamais d'arrêt.
// Un fichier écrit par le site de dev est de la matière donnée, pas de confiance : taille plafonnée, schéma validé réglage par réglage, nom inconnu ignoré.
//
// Un réglage se déclare dans DEFINITIONS (type, bornes, défaut, libellé) : la page, l'API et la validation en dérivent. Les limites de demandes par minute (serveur/limites.mjs)
// y sont ; la durée de session et la taille d'un portrait aussi (R363).
// Node seulement (node:…), sans dépendance.
import { closeSync, fsyncSync, openSync, readFileSync, renameSync, rmSync, statSync, writeSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export const FORMAT_DES_PARAMETRES = 'maverick-parametres/1';
export const NOM_DU_FICHIER = 'parametres.json';
/** Un fichier plus gros est refusé sans être lu (il en pèse moins de 2 Kio). */
export const PLAFOND_DU_FICHIER = 16384;

/**
 * Les réglages connus. `type: 'entier'` : un entier de `min` à `max` (`unite` : pour la page) ; `type: 'oui_non'` : un booléen (case à cocher). `defaut` : la valeur
 * prudente tant que rien n'est posé.
 */
export const DEFINITIONS = Object.freeze({
  plafond_fiches_par_joueur: Object.freeze({
    type: 'entier', min: 1, max: 10000, defaut: 50, unite: 'fiches',
    libelle: 'Fiches par joueur',
    aide: 'Nombre maximal de fiches de joueur qu’un compte peut posséder (création au compte et copie d’un prétiré). Au-delà, la création est refusée.',
  }),
  duree_max_session_jours: Object.freeze({
    type: 'entier', min: 1, max: 366, defaut: 30, unite: 'jours',
    libelle: 'Durée maximale d’une session de connexion',
    aide: 'Durée absolue d’une session depuis la connexion par Discord, quelle que soit sa prolongation par l’activité (R344, R357). Elle vaut aussitôt pour les sessions déjà ouvertes : en la raccourcissant, celles qui l’ont dépassée sont refusées à leur prochaine requête.',
  }),
  taille_max_portrait_ko: Object.freeze({
    type: 'entier', min: 50, max: 700, defaut: 700, unite: 'Ko',
    libelle: 'Taille maximale d’un portrait',
    aide: 'Taille maximale de l’image d’un portrait (data URL, 1 Ko = 1 000 caractères) acceptée à l’enregistrement. La base refuse au-delà de 700 Ko : on ne peut que baisser. La page réduit déjà l’image sous 690 Ko ; une limite plus basse refuse l’enregistrement avec un message clair. Les portraits déjà enregistrés ne changent pas.',
  }),
  limite_enregistrements_par_minute: Object.freeze({
    type: 'entier', min: 5, max: 10000, defaut: 30, unite: 'par minute',
    libelle: 'Enregistrements par minute et par visiteur',
    aide: 'Nombre maximal de demandes qui écrivent (POST, PUT, PATCH, DELETE sur /api/, hors connexion) qu’une adresse peut faire en une minute. Au-delà : refus (429) jusqu’à la minute suivante. Les clés de lecture et de dépôt ne sont pas comptées.',
  }),
  limite_connexions_par_minute: Object.freeze({
    type: 'entier', min: 3, max: 1000, defaut: 10, unite: 'par minute',
    libelle: 'Tentatives de connexion par minute et par visiteur',
    aide: 'Nombre maximal de demandes de connexion par Discord (/api/connexion/, départ et retour) qu’une adresse peut faire en une minute. Au-delà : refus (429) jusqu’à la minute suivante.',
  }),
  limite_lectures_par_minute: Object.freeze({
    type: 'entier', min: 30, max: 100000, defaut: 300, unite: 'par minute',
    libelle: 'Lectures par minute et par visiteur',
    aide: 'Nombre maximal de lectures (GET, HEAD, OPTIONS sur /api/) qu’une adresse peut faire en une minute ; les pages ouvertes en font quelques-unes par minute chacune. Au-delà : refus (429) jusqu’à la minute suivante. Les clés de lecture et de dépôt ne sont pas comptées.',
  }),
  limite_images_par_minute: Object.freeze({
    type: 'entier', min: 300, max: 100000, defaut: 1200, unite: 'par minute',
    libelle: 'Images de la galerie par minute et par visiteur',
    aide: 'Nombre maximal d’images et de vignettes de la galerie qu’une adresse peut demander en une minute ; elles ne comptent pas dans les lectures. Au-delà : refus (429) jusqu’à la minute suivante. Les clés de lecture et de dépôt ne sont pas comptées.',
  }),
  commandes_discord: Object.freeze({
    type: 'oui_non', defaut: false,
    libelle: 'Commandes du robot Discord',
    aide: 'Le robot répond à /personnage et /roll pour tout le serveur Discord (lu par le site public). Décoché : les commandes sont retirées. Attention : un autre robot peut avoir déjà une commande /roll ; Discord accepte les deux, et les joueurs en verraient deux. Pris en compte en une trentaine de secondes.',
  }),
  commandes_discord_essai: Object.freeze({
    type: 'oui_non', defaut: false,
    libelle: 'Commandes d’essai du robot Discord',
    aide: 'Le robot répond à /personnage-essai et /roll-essai (lu par le site de dev), visibles des seuls administrateurs du serveur Discord et servies aux MJ et Créateurs. Décoché : les commandes sont retirées. Pris en compte en une trentaine de secondes.',
  }),
});

export const NOMS = Object.freeze(Object.keys(DEFINITIONS));

/** Les valeurs par défaut : { nom: défaut }. */
export const VALEURS_PAR_DEFAUT = Object.freeze(Object.fromEntries(NOMS.map((n) => [n, DEFINITIONS[n].defaut])));

/** Valide la valeur d'un réglage : rend la valeur, ou lève une Error au message clair (nom inconnu, type, bornes). */
export function validerValeur(nom, valeur) {
  const d = Object.hasOwn(DEFINITIONS, nom) ? DEFINITIONS[nom] : null;
  if (!d) throw new Error(`Réglage inconnu : « ${nom} ».`);
  if (d.type === 'entier') {
    if (typeof valeur !== 'number' || !Number.isInteger(valeur)) throw new Error(`« ${d.libelle} » : un nombre entier est attendu.`);
    if (valeur < d.min || valeur > d.max) throw new Error(`« ${d.libelle} » : une valeur de ${d.min} à ${d.max} est attendue.`);
    return valeur;
  }
  if (d.type === 'oui_non') {
    if (typeof valeur !== 'boolean') throw new Error(`« ${d.libelle} » : oui ou non est attendu.`);
    return valeur;
  }
  throw new Error(`Type de réglage inconnu : ${d.type}.`);
}

/** Valide le contenu d'un fichier : { valeurs } (seulement les réglages connus du fichier ; les inconnus sont ignorés), ou lève une Error. */
export function validerFichier(contenu) {
  if (!contenu || typeof contenu !== 'object' || Array.isArray(contenu)) throw new Error('le fichier n’est pas un objet');
  if (contenu.format !== FORMAT_DES_PARAMETRES) throw new Error(`format inattendu (${FORMAT_DES_PARAMETRES} attendu)`);
  const brut = contenu.valeurs;
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) throw new Error('« valeurs » n’est pas un objet');
  const valeurs = {};
  for (const nom of NOMS) if (Object.hasOwn(brut, nom)) valeurs[nom] = validerValeur(nom, brut[nom]);
  const texte = (v) => (typeof v === 'string' ? v.slice(0, 200) : null);
  return { valeurs, modifie_le: texte(contenu.modifie_le), modifie_par: texte(contenu.modifie_par) };
}

/**
 * Les paramètres d'un service. `fichier` : le chemin de `parametres.json` (null : valeurs par défaut seulement, tests) ; `ecriture` : vrai sur le site de dev
 * (le dossier est monté en écriture), faux en production (`regler` y refuse) ; `journal` reçoit des lignes sans secret.
 * @param {{ fichier: string|null, ecriture?: boolean, journal?: ((m: string) => void)|null, maintenant?: () => Date }} o
 */
export function creerParametres({ fichier, ecriture = false, journal = null, maintenant = () => new Date() }) {
  let vu = null; // { cle, bon } : le dernier état lu (bon : { valeurs, modifie_le, modifie_par } ou null si ce fichier est invalide)
  let derniersBons = null; // { valeurs, modifie_le, modifie_par } : le dernier fichier valide lu
  let source = 'defaut';

  function absent() {
    if (vu) journal?.('paramètres : fichier retiré, derniers réglages gardés');
    vu = null;
  }

  /** Relit le fichier s'il a changé ; met à jour `derniersBons` et `source`. */
  function relire() {
    if (!fichier) return;
    let s;
    try {
      s = statSync(fichier);
    } catch (e) {
      if (vu) absent();
      source = derniersBons ? 'derniers-bons' : 'defaut';
      return;
    }
    const cle = `${s.mtimeMs}:${s.ino}:${s.size}`;
    if (vu?.cle === cle) return;
    try {
      if (!s.isFile() || s.size > PLAFOND_DU_FICHIER) throw new Error('pas un fichier ordinaire ou trop gros');
      const lu = validerFichier(JSON.parse(readFileSync(fichier, 'utf8')));
      vu = { cle, bon: lu };
      derniersBons = lu;
      source = 'fichier';
      journal?.(`paramètres : fichier relu (${NOMS.map((n) => `${n} = ${(lu.valeurs[n] ?? DEFINITIONS[n].defaut)}`).join(', ')})`);
    } catch (e) {
      vu = { cle, bon: null };
      source = derniersBons ? 'derniers-bons' : 'defaut';
      journal?.(`paramètres : fichier invalide (${e?.message ?? 'erreur'}), ${derniersBons ? 'derniers bons réglages gardés' : 'valeurs par défaut'}`);
    }
  }

  /** Toutes les valeurs courantes : { nom: valeur }, le défaut pour un réglage que le fichier ne pose pas. */
  function valeurs() {
    relire();
    return { ...VALEURS_PAR_DEFAUT, ...(derniersBons?.valeurs ?? {}) };
  }

  /** La valeur courante d'un réglage connu. */
  const valeur = (nom) => valeurs()[nom];

  /** L'état pour la page : { format, ecriture, source, modifie_le, modifie_par, reglages: [{ nom, type, min, max, defaut, unite, libelle, aide, valeur }] }. */
  function etat() {
    const v = valeurs();
    return {
      format: FORMAT_DES_PARAMETRES,
      ecriture,
      source,
      modifie_le: derniersBons?.modifie_le ?? null,
      modifie_par: derniersBons?.modifie_par ?? null,
      reglages: NOMS.map((nom) => ({ nom, ...DEFINITIONS[nom], valeur: v[nom] })),
    };
  }

  /**
   * Pose des réglages : `changements` { nom: valeur } (tout ou rien : un réglage invalide n'écrit rien), `par` : l'identifiant du compte (journal, jamais un nom).
   * Écriture atomique. Lève une Error au message clair (production en lecture seule, réglage invalide, disque). Rend l'état.
   */
  function regler(changements, par) {
    if (!ecriture || !fichier) throw new Error('Les paramètres ne se changent que sur le site de dev.');
    if (!changements || typeof changements !== 'object' || Array.isArray(changements) || !Object.keys(changements).length) throw new Error('Aucun réglage à changer.');
    const avant = valeurs();
    const apres = { ...avant };
    for (const [nom, v] of Object.entries(changements)) apres[nom] = validerValeur(nom, v);
    const modifies = NOMS.filter((n) => apres[n] !== avant[n]);
    if (!modifies.length) return etat();
    const contenu = { format: FORMAT_DES_PARAMETRES, valeurs: apres, modifie_le: maintenant().toISOString(), modifie_par: String(par ?? 'inconnu').slice(0, 100) };
    const provisoire = join(dirname(fichier), `.${basename(fichier)}.${process.pid}.tmp`);
    try {
      const fd = openSync(provisoire, 'w', 0o644);
      try {
        writeSync(fd, `${JSON.stringify(contenu, null, 2)}\n`);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      renameSync(provisoire, fichier);
    } catch (e) {
      try { rmSync(provisoire, { force: true }); } catch { /* le dossier est peut-être en lecture seule */ }
      throw new Error(`Les paramètres n’ont pas pu être écrits (${e?.code ?? 'erreur'}).`);
    }
    for (const n of modifies) journal?.(`paramètres : ${n} ${avant[n]} → ${apres[n]} (par ${contenu.modifie_par})`);
    vu = null;
    return etat();
  }

  return { valeurs, valeur, etat, regler, fichier };
}
