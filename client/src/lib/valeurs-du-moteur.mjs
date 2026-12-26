// Les valeurs chiffrées que le moteur de la fiche lit dans la base (R367, chantier 14 : « Toutes celles que le site ne laisse pas modifier doivent le devenir ») :
// niveaux (niveau_global), seuils par niveau (seuil_niveau), constantes de règle (regle_constante), paliers d'entraînement (entrainement_palier), bonus
// d'initiative (initiative_agilite) et paliers de résistance (resistance_palier). Ces valeurs se modifient depuis le site de dev (lib/edition-modele.mjs#TABLES) ;
// ce module est le SEUL endroit où se tiennent leurs bornes et les cohérences que le moteur suppose, et où se refont les écritures « brutes » tirées d'un nombre
// (« 5% d'acquis », « +2 initiative », « dégâts subis ÷3 »). Pur, sans dépendance : le service d'édition (serveur/edition-valeurs-du-moteur.mjs) le lit ; il ne
// tranche aucune règle de jeu (une borne est une plage plausible du type et du signe, jamais une valeur de règle).
// Chaque `fautes…` rend une liste de { genre: 'borne' | 'coherence', message } (vide si l'état est valable) : « borne » une valeur hors de sa plage (refus 400),
// « coherence » un désaccord entre lignes (refus 409). Elles jugent l'état APRÈS le lot, sur les lignes lues dans la base.

const borne = (message) => ({ genre: 'borne', message });
const coherence = (message) => ({ genre: 'coherence', message });

// ▸ Constantes de règle ----------------------------------------------------------------------------------------------------------------------------------------

/**
 * Les bornes propres à une constante (au lieu de celles de son unité). Un nombre d'emplacements, de colonnes, de tours, de dés, de matériaux ou d'exemplaires vaut
 * au moins 1 ; un diviseur aussi (jamais 0) ; un malus s'écrit négatif ou nul ; le score d'un palier de critique n'est pas un pourcentage borné par 100.
 * Une constante absente d'ici et d'unité « % » va de 0 à 100 ; toute autre, d'au moins 0 (type et signe seulement : aucune règle n'est inventée).
 */
export const BORNES_DES_CONSTANTES = Object.freeze({
  'accessoire.caracteristique_max': { min: 1 },
  'alchimie.unites_par_ingredient': { min: 1 },
  'alignement.ecart_axe': { min: 1 },
  'armure.malus_vitesse_lourde': { max: 0, min: -100000 },
  'armure.materiaux_par_piece': { min: 1 },
  'armure.unites_par_materiau': { min: 1 },
  'barriere.diviseur_chakra': { min: 1 },
  'bouclier.materiaux_differents_max': { min: 1 },
  'caracteristique.base_max': { min: 1 },
  'ceinture.exemplaires_par_emplacement': { min: 1 },
  'classe.mono_niveau_max': { min: 1, max: 20 },
  'classe.mono_niveaux_par_niveau_global': { min: 1 },
  'competence.base_par_point_caracteristique': { min: 1 },
  'competence.croix_1_malus': { max: 0, min: -100000 },
  'competence.croix_2_malus': { max: 0, min: -100000 },
  'critique.palier_1_score_min': { min: 1 },
  'critique.palier_2_score_min': { min: 1 },
  'entrainement.bonus_max_pct': { min: 1, max: 100 },
  'entrainement.competences_max': { min: 1 },
  'inventaire.colonnes_de_depart': { min: 1 },
  'inventaire.colonnes_max': { min: 1 },
  'inventaire.force_tout_l_inventaire': { min: 1 },
  'inventaire.lignes_par_colonne': { min: 1 },
  'maitrise_arme.des_max': { min: 1 },
  'maitrise_arme.des_sans_maitrise': { min: 1 },
  'mode_hyper.duree_diviseur_niveau': { min: 1 },
  'mode_hyper.niveau_100': { min: 1, max: 20 },
  'mode_hyper.niveau_deblocage': { min: 1, max: 20 },
  'mode_hyper_100.duree_tours': { min: 1 },
  'mode_super.duree_diviseur_niveau': { min: 1 },
  'sort.nm_ecart_niveau_global': { min: 1 },
  'sort.nm_max': { min: 1 },
});

/** Les cohérences que le moteur suppose entre deux constantes : `petit` est au plus (`strict` faux) ou strictement moins que (`strict`) `grand`. */
export const COHERENCES_DES_CONSTANTES = Object.freeze([
  { petit: 'caracteristique.base_min', grand: 'caracteristique.base_max' },
  { petit: 'competence.croix_2_malus', grand: 'competence.croix_1_malus' },
  { petit: 'critique.palier_1_score_min', grand: 'critique.palier_2_score_min', strict: true },
  { petit: 'critique.plancher', grand: 'critique.base' },
  { petit: 'critique.base', grand: 'critique.plafond' },
  { petit: 'inventaire.colonnes_de_depart', grand: 'inventaire.colonnes_max' },
  { petit: 'maitrise_arme.des_sans_maitrise', grand: 'maitrise_arme.des_max' },
]);

/** Les bornes d'une constante : les siennes, sinon celles de son unité (« % » : de 0 à 100), sinon au moins 0. */
export function bornesDeLaConstante(id, unite) {
  return BORNES_DES_CONSTANTES[id] ?? (unite === '%' ? { min: 0, max: 100 } : { min: 0 });
}

/** Les fautes d'une constante seule : { id, valeur, unite } → liste de { genre, message } ; la valeur est un entier dans ses bornes. */
export function fautesDeLaConstante({ id, valeur, unite }) {
  if (!Number.isInteger(valeur)) return [borne(`${id} : nombre entier attendu`)];
  const { min, max } = bornesDeLaConstante(id, unite);
  const fautes = [];
  if (min !== undefined && valeur < min) fautes.push(borne(`${id} : au moins ${min} (reçu ${valeur})`));
  if (max !== undefined && valeur > max) fautes.push(borne(`${id} : au plus ${max} (reçu ${valeur})`));
  return fautes;
}

/**
 * Les fautes de toutes les constantes lues : chacune dans ses bornes, puis les cohérences entre constantes (COHERENCES_DES_CONSTANTES) dont les deux existent.
 * @param {{ id: string, valeur: number, unite: string | null }[]} lignes
 */
export function fautesDesConstantes(lignes) {
  const fautes = lignes.flatMap(fautesDeLaConstante);
  const valeur = new Map(lignes.map((l) => [l.id, l.valeur]));
  for (const { petit, grand, strict } of COHERENCES_DES_CONSTANTES) {
    if (!valeur.has(petit) || !valeur.has(grand)) continue;
    const a = valeur.get(petit);
    const b = valeur.get(grand);
    if (strict ? a >= b : a > b) fautes.push(coherence(`${petit} (${a}) doit être ${strict ? 'strictement inférieure' : 'inférieure ou égale'} à ${grand} (${b})`));
  }
  return fautes;
}

// ▸ Niveaux et seuils ------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Les niveaux : l'XP minimal croît strictement avec le niveau (le niveau 1 à 0) ; la puissance magique obtenue ne décroît jamais d'un niveau à l'autre
 * (les niveaux qui n'en donnent pas, NULL, sont sautés) ; le dé bonus a un minimum d'au plus son maximum (R73), et les deux vont ensemble.
 * @param {{ niveau: number, xp_min: number, puissance_magique: number | null, de_attributs_min: number | null, de_attributs_max: number | null }[]} lignes
 */
export function fautesDesNiveaux(lignes) {
  const fautes = [];
  const rangees = [...lignes].sort((a, b) => a.niveau - b.niveau);
  rangees.forEach((n, i) => {
    if (n.xp_min < 0) fautes.push(borne(`Niveau ${n.niveau} : l’XP minimal ne peut pas être négatif`));
    if (n.niveau === 1 && n.xp_min !== 0) fautes.push(coherence(`Niveau 1 : l’XP minimal reste 0 (reçu ${n.xp_min})`));
    const avant = rangees[i - 1];
    if (avant && n.xp_min <= avant.xp_min) fautes.push(coherence(`Niveau ${n.niveau} : l’XP minimal (${n.xp_min}) doit dépasser celui du niveau ${avant.niveau} (${avant.xp_min})`));
    if ((n.de_attributs_min === null) !== (n.de_attributs_max === null)) fautes.push(coherence(`Niveau ${n.niveau} : les bornes du dé bonus vont ensemble (minimum et maximum, ou aucun)`));
    else if (n.de_attributs_min !== null && n.de_attributs_min > n.de_attributs_max) {
      fautes.push(coherence(`Niveau ${n.niveau} : le minimum du dé bonus (${n.de_attributs_min}) dépasse son maximum (${n.de_attributs_max})`));
    }
  });
  let derniere = null;
  for (const n of rangees) {
    if (n.puissance_magique === null || n.puissance_magique === undefined) continue;
    if (derniere && n.puissance_magique < derniere.puissance_magique) {
      fautes.push(coherence(`Niveau ${n.niveau} : la puissance magique (${n.puissance_magique}) ne peut pas être inférieure à celle du niveau ${derniere.niveau} (${derniere.puissance_magique})`));
    }
    derniere = n;
  }
  return fautes;
}

/** Les bornes de la valeur d'un seuil, par règle (la puissance magique va de 1 à 5, CHECK de niveau_global.puissance_magique) ; les autres, au moins 0. */
export const BORNES_DES_SEUILS = Object.freeze({ puissance_magique_max: { min: 1, max: 5 } });

/**
 * Les seuils par niveau : pour chaque règle, la valeur ne décroît pas quand le niveau minimal croît (« la valeur vaut à partir de niveau_min »).
 * @param {{ regle: string, niveau_min: number, valeur: number }[]} lignes
 */
export function fautesDesSeuils(lignes) {
  const fautes = [];
  for (const s of lignes) {
    const { min = 0, max } = BORNES_DES_SEUILS[s.regle] ?? {};
    if (s.valeur < min) fautes.push(borne(`Seuil ${s.regle} (niveau ${s.niveau_min}) : au moins ${min} (reçu ${s.valeur})`));
    if (max !== undefined && s.valeur > max) fautes.push(borne(`Seuil ${s.regle} (niveau ${s.niveau_min}) : au plus ${max} (reçu ${s.valeur})`));
  }
  const parRegle = Map.groupBy(lignes, (s) => s.regle);
  for (const [regle, seuils] of parRegle) {
    const rangs = [...seuils].sort((a, b) => a.niveau_min - b.niveau_min);
    rangs.forEach((s, i) => {
      const avant = rangs[i - 1];
      if (avant && s.valeur < avant.valeur) {
        fautes.push(coherence(`Seuil ${regle} : la valeur du niveau ${s.niveau_min} (${s.valeur}) ne peut pas être inférieure à celle du niveau ${avant.niveau_min} (${avant.valeur})`));
      }
    });
  }
  return fautes;
}

// ▸ Entraînement ----------------------------------------------------------------------------------------------------------------------------------------------

/** L'écriture du résultat d'une ligne d'entraînement non ratée, tirée du bonus : « 5% d'acquis » (R104). */
export const resultatDeLEntrainement = (pct) => `${pct}% d'acquis`;

/**
 * Les paliers d'entraînement : un bonus entier d'au moins 1 sur une ligne non ratée, aucun sur la ligne ratée (CHECK du schéma), et jamais au-delà du plafond
 * d'entraînement `entrainement.bonus_max_pct` (R104 : « à hauteur maximum 10% de bonus » : un jet ne donne pas plus que ce que la compétence peut garder).
 * `plafond` : la valeur de cette constante (null : pas de plafond lu).
 * @param {{ de_min: number, bonus_acquis_pct: number | null, rate: number }[]} lignes
 */
export function fautesDeLEntrainement(lignes, plafond = null) {
  const fautes = [];
  for (const p of lignes) {
    if (p.rate === 1) {
      if (p.bonus_acquis_pct !== null) fautes.push(coherence(`Entraînement (dé à partir de ${p.de_min}) : la ligne « raté » ne donne aucun bonus`));
      continue;
    }
    if (!Number.isInteger(p.bonus_acquis_pct) || p.bonus_acquis_pct < 1) fautes.push(borne(`Entraînement (dé à partir de ${p.de_min}) : un bonus d’au moins 1 est attendu`));
    else if (plafond !== null && p.bonus_acquis_pct > plafond) {
      fautes.push(coherence(`Entraînement (dé à partir de ${p.de_min}) : le bonus (${p.bonus_acquis_pct}) dépasse le plafond d’entraînement entrainement.bonus_max_pct (${plafond})`));
    }
  }
  return fautes;
}

// ▸ Initiative ------------------------------------------------------------------------------------------------------------------------------------------------

/** L'écriture d'un bonus d'initiative tirée du nombre : « -2 initiative », « +0 initiative », « +4 initiative » (le signe est toujours écrit). */
export const bonusBrutDInitiative = (bonus) => `${bonus >= 0 ? '+' : ''}${bonus} initiative`;

/**
 * Le bonus d'initiative ne décroît pas quand l'Agilité croît.
 * @param {{ agilite: number, bonus: number }[]} lignes
 */
export function fautesDeLInitiative(lignes) {
  const fautes = [];
  const rangees = [...lignes].sort((a, b) => a.agilite - b.agilite);
  rangees.forEach((l, i) => {
    const avant = rangees[i - 1];
    if (avant && l.bonus < avant.bonus) fautes.push(coherence(`Initiative : le bonus de l’Agilité ${l.agilite} (${l.bonus}) ne peut pas être inférieur à celui de l’Agilité ${avant.agilite} (${avant.bonus})`));
  });
  return fautes;
}

// ▸ Résistance ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * L'écriture « dégâts subis … » tirée d'un multiplicateur, ou null quand le format du site n'en dit rien de sûr : « dégâts subis =0 » (0), « ÷n » (1/n, n entier
 * d'au moins 2), « xn » (n entier d'au moins 1). Un autre nombre (0,4 ; 2,5) n'a pas d'écriture sûre : le texte est alors celui que le propriétaire écrit.
 */
export function effetDeResistance(multiplicateur) {
  if (multiplicateur === 0) return 'dégâts subis =0';
  if (multiplicateur >= 1) return Number.isInteger(multiplicateur) ? `dégâts subis x${multiplicateur}` : null;
  const n = Math.round(1 / multiplicateur);
  return n >= 2 && Math.abs(1 / n - multiplicateur) < 1e-9 ? `dégâts subis ÷${n}` : null;
}

/**
 * Les paliers de résistance, pris par ordre (le premier est le plus haut) : chacun a ses bornes (une extrémité peut manquer), un multiplicateur d'au moins 0 ;
 * l'immunité (le premier) n'a pas de borne haute, la sensibilité (le dernier) pas de borne basse ; deux paliers ne se recouvrent jamais, et rien ne manque
 * entre deux paliers, sauf la zone neutre, qui contient 0 (aucune ligne : V = 0 ne change rien, schéma) : une seule, entre un palier positif et un négatif.
 * La somme des crans (lib/fiche-moteur.mjs, parCrans) mène ainsi toujours à un palier, ou à aucun pour la zone neutre.
 * @param {{ id: string, libelle: string, valeur_min: number | null, valeur_max: number | null, multiplicateur: number, ordre: number }[]} lignes
 */
export function fautesDesPaliersDeResistance(lignes) {
  const fautes = [];
  const rangs = [...lignes].sort((a, b) => a.ordre - b.ordre);
  for (const p of rangs) {
    if (!(p.multiplicateur >= 0)) fautes.push(borne(`Palier ${p.libelle} : le multiplicateur est un nombre d’au moins 0`));
    if (p.valeur_min === null && p.valeur_max === null) fautes.push(borne(`Palier ${p.libelle} : au moins une borne est attendue`));
    if (p.valeur_min !== null && p.valeur_max !== null && p.valeur_min > p.valeur_max) fautes.push(coherence(`Palier ${p.libelle} : la borne basse (${p.valeur_min}) dépasse la borne haute (${p.valeur_max})`));
  }
  if (fautes.length) return fautes;
  if (rangs.length && rangs[0].valeur_max !== null) fautes.push(coherence(`Palier ${rangs[0].libelle} : le premier palier n’a pas de borne haute`));
  if (rangs.length && rangs.at(-1).valeur_min !== null) fautes.push(coherence(`Palier ${rangs.at(-1).libelle} : le dernier palier n’a pas de borne basse`));
  let zonesNeutres = 0;
  for (let i = 1; i < rangs.length; i += 1) {
    const haut = rangs[i - 1];
    const bas = rangs[i];
    if (haut.valeur_min === null || bas.valeur_max === null) {
      fautes.push(coherence(`Paliers ${haut.libelle} et ${bas.libelle} : une borne manque entre eux`));
      continue;
    }
    if (bas.valeur_max >= haut.valeur_min) fautes.push(coherence(`Paliers ${haut.libelle} et ${bas.libelle} : ils se recouvrent (de ${haut.valeur_min} à ${bas.valeur_max})`));
    else if (bas.valeur_max + 1 < haut.valeur_min) {
      zonesNeutres += 1;
      // le seul écart permis : la zone neutre, qui contient 0
      if (!(bas.valeur_max < 0 && haut.valeur_min > 0)) {
        fautes.push(coherence(`Paliers ${haut.libelle} et ${bas.libelle} : un trou entre ${bas.valeur_max} et ${haut.valeur_min} (seule la zone neutre autour de 0 reste sans palier)`));
      }
    }
  }
  if (zonesNeutres > 1) fautes.push(coherence('Paliers de résistance : une seule zone neutre (sans palier) est permise'));
  return fautes;
}
