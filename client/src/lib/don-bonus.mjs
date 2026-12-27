// Les bonus chiffrés d'un don (table don_bonus, migrations 0198 et 0199 ; décisions R502, R506 à R510) : ce qu'un bonus peut changer, ses noms sur le site de dev, et son
// écriture en une ligne (« Armure magique (AM) de base +5 »). Module pur, lu par le modèle de l'édition (lib/edition-modele.mjs) et par le service ; le moteur
// de la fiche ne l'importe pas (deux scripts de page n'importent jamais le même module) : test/don-bonus.test.mjs vérifie qu'il compte chacune de ces cibles.

/**
 * Ce qu'un bonus peut changer (don_bonus.cible). Les drapeaux disent ce que la table admet d'une cible, et donc ce que le formulaire montre :
 * `armes` : il vise des armes (arme_famille_id ou arme_genre ; sans eux, toutes) ; `endroit` : il protège un endroit du corps (zone ; sans lui, partout) ;
 * `typeDeDegats` : il vise un type de dégâts (type_degats_id ; sans lui, tous les coups) ; `recus` : dégâts reçus, seuls à admettre « premier coup du tour » ;
 * `sansMoment` : aucun bonus du moment (posture, mesure, santé, chakra : la cible est un maximum que ce moment mesure, ou la posture Symbiose) ;
 * `multiplie` : la valeur multiplie au lieu de s'ajouter, sans niveau ni condition.
 */
export const CIBLES_DES_BONUS = Object.freeze([
  { valeur: 'armure_ap', libelle: 'Armure physique (AP) de base', endroit: true },
  { valeur: 'armure_am', libelle: 'Armure magique (AM) de base', endroit: true },
  { valeur: 'sante', libelle: 'Santé', sansMoment: true },
  { valeur: 'chakra', libelle: 'Chakra', sansMoment: true },
  { valeur: 'barriere', libelle: 'Barrière', sansMoment: true },
  { valeur: 'initiative', libelle: 'Initiative' },
  { valeur: 'vitesse_sol', libelle: 'Vitesse au sol' },
  { valeur: 'vitesse_nage', libelle: 'Vitesse de nage' },
  { valeur: 'portee_armes', libelle: 'Portée des armes', armes: true },
  { valeur: 'degats_armes', libelle: 'Dégâts des armes', armes: true },
  { valeur: 'symbiose_am', libelle: 'Armure magique de la posture Symbiose', multiplie: true, sansMoment: true },
  { valeur: 'degats_sorts', libelle: 'Dégâts des sorts d’attaque' },
  { valeur: 'portee_sorts', libelle: 'Portée des sorts' },
  { valeur: 'degats_subis', libelle: 'Dégâts reçus', typeDeDegats: true, recus: true },
  { valeur: 'degats_magiques_subis', libelle: 'Dégâts magiques reçus', recus: true },
].map(Object.freeze));

/**
 * Quand un bonus compte (don_bonus.condition) ; sans condition : toujours. `moment` : la santé ou le chakra du moment en décident (R509) ; `recus` :
 * seulement pour les dégâts reçus. Une autre situation reste écrite dans le texte du don (R128).
 */
export const CONDITIONS_DES_BONUS = Object.freeze([
  { valeur: 'sans_armure', libelle: 'Sans armure portée' },
  { valeur: 'avec_armure', libelle: 'Avec une armure portée' },
  { valeur: 'deux_armes', libelle: 'Deux armes portées' },
  { valeur: 'sante_sous_moitie', libelle: 'Santé sous 50 %', moment: true },
  { valeur: 'chakra_sur_moitie', libelle: 'Chakra au-dessus de 50 %', moment: true },
  { valeur: 'premier_coup_du_tour', libelle: 'Premier coup du tour', recus: true },
].map(Object.freeze));

/** Les armes visées quand le don ne nomme pas une famille (don_bonus.arme_genre, R507) ; `choisie` : la famille que le joueur choisit sur sa fiche. */
export const GENRES_D_ARMES = Object.freeze([
  { valeur: 'contact', libelle: 'De contact' },
  { valeur: 'distance', libelle: 'À distance' },
  { valeur: 'legeres', libelle: 'Légères' },
  { valeur: 'elementaires', libelle: 'Élémentaires' },
  { valeur: 'choisie', libelle: 'Famille choisie sur la fiche' },
].map(Object.freeze));

/** Ce que « tous les N » compte (don_bonus.mesure, R509) ; sans mesure : les niveaux. `tranche` et `unite` écrivent la progression d'un bonus. */
export const MESURES_DES_BONUS = Object.freeze([
  { valeur: 'sante_perdue', libelle: '% de santé perdue', tranche: (n) => (n === 1 ? 'à chaque % de santé perdue' : `tous les ${n} % de santé perdue`) },
  { valeur: 'chakra', libelle: 'Points de chakra', tranche: (n) => (n === 1 ? 'à chaque point de chakra' : `tous les ${n} points de chakra`) },
].map(Object.freeze));

/** L'endroit du corps protégé (don_bonus.zone, R510) ; sans zone : partout ; `choisie` : l'endroit que le joueur choisit sur sa fiche. */
export const ZONES_DES_BONUS = Object.freeze([
  { valeur: 'tete', libelle: 'Tête' },
  { valeur: 'torse', libelle: 'Torse' },
  { valeur: 'bras', libelle: 'Bras' },
  { valeur: 'jambes', libelle: 'Jambes' },
  { valeur: 'choisie', libelle: 'Endroit choisi sur la fiche' },
].map(Object.freeze));

/** La description d'une cible (CIBLES_DES_BONUS), ou null. */
export const cibleDuBonus = (cible) => CIBLES_DES_BONUS.find((c) => c.valeur === cible) ?? null;

/** Les conditions qu'une cible admet : aucune si elle multiplie, ni du moment sur un maximum qu'il mesure, « premier coup » sur les seuls dégâts reçus. */
export function conditionsDeLaCible(cible) {
  const { multiplie = false, sansMoment = false, recus = false } = cibleDuBonus(cible) ?? {};
  return multiplie ? [] : CONDITIONS_DES_BONUS.filter((c) => !(sansMoment && c.moment) && (recus || !c.recus));
}

/** Les mesures du moment qu'une cible admet à la place des niveaux, et si une posture peut la limiter (R509). */
export const mesuresDeLaCible = (cible) => (admetLeMoment(cible) ? MESURES_DES_BONUS : []);
export function admetLeMoment(cible) {
  const { multiplie = false, sansMoment = false } = cibleDuBonus(cible) ?? {};
  return !multiplie && !sansMoment;
}

/** Le nom d'un type de dégâts : celui de sa magie (`magie`), sinon son identifiant avec une majuscule (« Estoc », « Sonore »). */
export const nomDuTypeDeDegats = (id, magie = null) => magie ?? (id ? `${id.charAt(0).toLocaleUpperCase('fr')}${id.slice(1)}` : null);

/** « +5 », « −2 » : un nombre toujours signé, avec le signe moins typographique, comme les autres bonus du site. */
const signe = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
/** Une famille d'armes dans une phrase : la base l'écrit en capitales (« BOMBES »), seule l'initiale les garde ; une autre écriture reste telle quelle. */
const nomDeFamille = (nom) => (nom === nom.toLocaleUpperCase('fr') ? `${nom.charAt(0)}${nom.slice(1).toLocaleLowerCase('fr')}` : nom);
const enMinuscule = (texte) => `${texte.charAt(0).toLocaleLowerCase('fr')}${texte.slice(1)}`;

const libelleDans = (liste, valeur) => liste.find((c) => c.valeur === valeur)?.libelle ?? valeur;

/** Ce qu'un bonus change, sans combien : « Armure magique (AM) de base », « Portée des armes (Bombes) », « Dégâts reçus (Glace) ». Mêmes options que texteDuBonus. */
export function sujetDuBonus(bonus, { famille = null, type = null } = {}) {
  const armes = famille ?? bonus.arme_famille_id ?? null;
  const precision = armes ? nomDeFamille(armes)
    : bonus.arme_genre ? enMinuscule(libelleDans(GENRES_D_ARMES, bonus.arme_genre))
      : bonus.zone ? enMinuscule(libelleDans(ZONES_DES_BONUS, bonus.zone))
        : type ?? bonus.type_degats_id ?? null;
  return `${cibleDuBonus(bonus.cible)?.libelle ?? bonus.cible}${precision ? ` (${precision})` : ''}`;
}

/** La condition et la posture d'un bonus à la suite d'une phrase (« , sans armure portée », « , posture Neutre ») ; rien s'il compte toujours. */
export function conditionDuBonus(bonus, { posture = null } = {}) {
  const condition = bonus.condition ? `, ${enMinuscule(libelleDans(CONDITIONS_DES_BONUS, bonus.condition))}` : '';
  const dans = posture ?? bonus.posture_id ?? null;
  return `${condition}${dans ? `, posture ${dans}` : ''}`;
}

/**
 * Un bonus en une ligne : ce qu'il change, sa valeur, sa progression avec le niveau (R110) ou avec la mesure du moment (R509), sa condition et sa posture
 * (« Initiative +1, puis +1 tous les 5 niveaux », « Portée des armes (Bombes) +2 »). Une cible ou une condition que ce vocabulaire n'a pas garde son nom de
 * colonne.
 * @param {{ cible: string, valeur: number, arme_famille_id?: string | null, arme_genre?: string | null, pas?: number | null, niveaux?: number | null,
 *   mesure?: string | null, condition?: string | null, posture_id?: string | null, zone?: string | null, type_degats_id?: string | null }} bonus
 * @param {{ famille?: string | null, posture?: string | null, type?: string | null }} [o] les noms que l'appelant lit : la famille d'armes
 *   (arme_famille.nom), la posture (posture.nom), le type de dégâts ; à défaut, l'identifiant
 */
export function texteDuBonus(bonus, { famille = null, posture = null, type = null } = {}) {
  const sujet = sujetDuBonus(bonus, { famille, type });
  if (cibleDuBonus(bonus.cible)?.multiplie) return `${sujet} × ${bonus.valeur}`;
  const progresse = bonus.pas !== null && bonus.pas !== undefined;
  const depart = bonus.valeur || !progresse ? ` ${signe(bonus.valeur)}` : '';
  const tranche = MESURES_DES_BONUS.find((m) => m.valeur === bonus.mesure)?.tranche
    ?? ((n) => (n === 1 ? 'à chaque niveau' : `tous les ${n} niveaux`));
  const suite = progresse ? `${depart ? ', puis' : ''} ${signe(bonus.pas)} ${tranche(bonus.niveaux)}` : '';
  return `${sujet}${depart}${suite}${conditionDuBonus(bonus, { posture })}`;
}
