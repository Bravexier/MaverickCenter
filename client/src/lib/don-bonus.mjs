// Les bonus chiffrés d'un don (table don_bonus, migration 0198 ; décision R502) : ce qu'un bonus peut changer, ses noms sur le site de dev, et son
// écriture en une ligne (« Armure magique (AM) de base +5 »). Module pur, lu par le modèle de l'édition (lib/edition-modele.mjs) et par le service ; le moteur
// de la fiche ne l'importe pas (deux scripts de page n'importent jamais le même module) : test/don-bonus.test.mjs vérifie qu'il compte chacune de ces cibles.

/**
 * Ce qu'un bonus peut changer (don_bonus.cible). `armes` : le bonus porte sur les armes, celles d'une seule famille ou toutes (arme_famille_id) ; `multiplie` :
 * la valeur multiplie au lieu de s'ajouter, sans niveau ni condition.
 */
export const CIBLES_DES_BONUS = Object.freeze([
  { valeur: 'armure_ap', libelle: 'Armure physique (AP) de base' },
  { valeur: 'armure_am', libelle: 'Armure magique (AM) de base' },
  { valeur: 'sante', libelle: 'Santé' },
  { valeur: 'chakra', libelle: 'Chakra' },
  { valeur: 'barriere', libelle: 'Barrière' },
  { valeur: 'initiative', libelle: 'Initiative' },
  { valeur: 'vitesse_sol', libelle: 'Vitesse au sol' },
  { valeur: 'vitesse_nage', libelle: 'Vitesse dans l’eau' },
  { valeur: 'portee_armes', libelle: 'Portée des armes', armes: true },
  { valeur: 'degats_armes', libelle: 'Dégâts des armes', armes: true },
  { valeur: 'symbiose_am', libelle: 'Armure magique de la posture Symbiose', multiplie: true },
].map(Object.freeze));

/** Quand un bonus compte (don_bonus.condition) ; sans condition : toujours. Une autre situation reste écrite dans le texte du don (R128). */
export const CONDITIONS_DES_BONUS = Object.freeze([
  Object.freeze({ valeur: 'sans_armure', libelle: 'Sans armure portée' }),
]);

/** La description d'une cible (CIBLES_DES_BONUS), ou null. */
export const cibleDuBonus = (cible) => CIBLES_DES_BONUS.find((c) => c.valeur === cible) ?? null;

/** « +5 », « −2 » : un nombre toujours signé, avec le signe moins typographique, comme les autres bonus du site. */
const signe = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
/** Une famille d'armes dans une phrase : la base l'écrit en capitales (« BOMBES »), seule l'initiale les garde ; une autre écriture reste telle quelle. */
const nomDeFamille = (nom) => (nom === nom.toLocaleUpperCase('fr') ? `${nom.charAt(0)}${nom.slice(1).toLocaleLowerCase('fr')}` : nom);
const enMinuscule = (texte) => `${texte.charAt(0).toLocaleLowerCase('fr')}${texte.slice(1)}`;

/** Ce qu'un bonus change, sans combien : « Armure magique (AM) de base », « Portée des armes (Bombes) ». Mêmes options que texteDuBonus. */
export function sujetDuBonus(bonus, { famille = null } = {}) {
  const armes = famille ?? bonus.arme_famille_id ?? null;
  return `${cibleDuBonus(bonus.cible)?.libelle ?? bonus.cible}${armes ? ` (${nomDeFamille(armes)})` : ''}`;
}

/** La condition d'un bonus à la suite d'une phrase (« , sans armure portée ») ; rien s'il compte toujours. */
export const conditionDuBonus = (bonus) => (bonus.condition
  ? `, ${enMinuscule(CONDITIONS_DES_BONUS.find((c) => c.valeur === bonus.condition)?.libelle ?? bonus.condition)}` : '');

/**
 * Un bonus en une ligne : ce qu'il change, sa valeur, son augmentation avec le niveau (R110) et sa condition (« Initiative +1, puis +1 tous les 5 niveaux »,
 * « Portée des armes (Bombes) +2 »). Une cible ou une condition que ce vocabulaire n'a pas garde son nom de colonne.
 * @param {{ cible: string, valeur: number, arme_famille_id?: string | null, pas?: number | null, niveaux?: number | null, condition?: string | null }} bonus
 * @param {{ famille?: string | null }} [o] `famille` : le nom de la famille d'armes, que l'appelant lit (arme_famille.nom) ; à défaut, son identifiant
 */
export function texteDuBonus(bonus, { famille = null } = {}) {
  const sujet = sujetDuBonus(bonus, { famille });
  if (cibleDuBonus(bonus.cible)?.multiplie) return `${sujet} × ${bonus.valeur}`;
  const progresse = bonus.pas !== null && bonus.pas !== undefined;
  const depart = bonus.valeur || !progresse ? ` ${signe(bonus.valeur)}` : '';
  const suite = progresse ? `${depart ? ', puis' : ''} ${signe(bonus.pas)} ${bonus.niveaux === 1 ? 'à chaque niveau' : `tous les ${bonus.niveaux} niveaux`}` : '';
  return `${sujet}${depart}${suite}${conditionDuBonus(bonus)}`;
}
