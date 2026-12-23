// Libellés des règles de v_personnage_controle (data/schema.sql, section 13), pour la page /fiche/ : le service rend, avec chaque fiche, la liste
// des règles qu'elle enfreint (`regle`, `detail`) ; la page les dit en français. Chaque clé de la vue a son libellé (test fiche-controles).
// Sans dépendance : importé par le navigateur.

export const LIBELLES_DES_CONTROLES = Object.freeze({
  race_manquante: 'Race à choisir',
  magie_innee_manquante: 'Magie innée à choisir',
  classe_inaccessible: 'Classe que la race ne permet pas',
  classe_reservee: 'Classe réservée à une autre magie innée',
  classe_exclue: 'Classe fermée à la magie innée',
  magie_innee_inaccessible: 'Magie innée que la race ne permet pas',
  magies_incompatibles: 'Magie innée et magie acquise incompatibles',
  mono_magie: 'Magie mono-magie avec une seconde magie',
  race_mono_magie: 'Magie acquise pour une race à une seule magie',
  ethnie_hors_race: 'Ethnie d’une autre race',
  ethnie_manquante: 'Ethnie à choisir',
  ethnie_magie: 'Ethnie liée à une autre magie innée',
  caracteristique_magie: 'Caractéristique de la magie innée (au choix seulement quand la magie la laisse au choix)',
  caracteristique_manquante: 'Caractéristique non renseignée',
  caracteristique_hors_bornes: 'Caractéristique hors des bornes de la race',
  caracteristiques_total: 'Total des caractéristiques différent de celui du niveau',
  competence_naturel_max: 'Points naturels au-dessus du maximum du niveau',
  competences_total: 'Total des points naturels différent de celui du niveau',
  entrainement_competences: 'Plus de 15 compétences entraînées',
  entrainement_valeur: 'Entraînement d’une compétence au-delà de 10 points',
  metier_bonus_hors_choix: 'Bonus de métier choisi qui n’est pas une option du métier',
  metier_bonus_manquant: 'Bonus de métier à choisir',
  gains_niveau: 'Gains de niveau (santé + chakra) hors du total à saisir',
  // décision R225 : le détail donne la santé et son plafond calculé (« santé / plafond ») ; la règle elle-même est une donnée, jamais écrite ici
  gains_sante_potentiel: 'Santé gagnée au-delà du plafond du Potentiel Illimité',
  classe_2_manquante: 'Seconde classe à choisir',
  classe_2_en_trop: 'Seconde classe sans niveau',
  classe_1_manquante: 'Classe à choisir',
  specialite_trop_tot: 'Spécialité avant le niveau de classe 10',
  capacite_hors_classe: 'Don d’une autre classe ou d’une autre spécialité',
  capacites_exclusives: 'Deux dons qui s’excluent',
  sort_hors_magie: 'Sort d’une autre magie',
  // spécialisations magiques (décision R236 (3), migration 0118) : seul le bi-magie choisit, une par magie ; le détail nomme le sort, ou la spécialisation
  sort_hors_specialisation: 'Sort d’une spécialisation que le bi-magie n’a pas choisie (une par magie)',
  specialisation_hors_magie: 'Spécialisation d’une magie que le personnage n’a ni en innée ni en acquise',
  sort_puissance: 'Sort au-dessus de la puissance magique',
  sort_nm_plafond: 'Plus de 3 NM sur un sort',
  sort_nm_max: 'NM au-dessus du maximum sur un sort (niveau − 1, plus les NM du MJ ; le NM d’un livre ne compte pas)',
  sorts_nm_total: 'Plus de NM que ceux gagnés par les niveaux et les dons et ceux du MJ (le NM d’un livre ne compte pas)',
  bouclier_manquant: 'Matière, amélioration ou solidité de bouclier sans sa forme',
  bouclier_matiere_manquante: 'Bouclier sans sa matière',
  bouclier_inconnu: 'Forme et matière de bouclier absentes de la liste des boucliers',
  symbiose_magie: 'Magie de la symbiose hors des magies du personnage',
  maitrise_arme_exclue: 'Maîtrise sur des armes de monstres (pas de maîtrise)',
  // maîtrises d'armes (décisions R148 à R151) : messages du cahier des charges de la refonte ; le détail nomme la source, la famille, les points
  maitrise_a_choisir: 'Maîtrise à choisir',
  maitrise_hors_choix: 'Famille de maîtrise que sa source ne propose pas',
  maitrise_meme_famille: 'Plus de points d’une source dans la même famille que sa limite',
  maitrise_plafond: 'Maîtrise au-delà du plafond de 4 points (5 dés) : les points en trop ne comptent pas',
  maitrise_source_perdue: 'Choix de maîtrise d’une source qui n’est plus valable',
  amelioration_cible: 'Amélioration d’un autre genre d’objet',
  armure_double: 'Armure de base et armure élémentaire à la fois',
  armure_manquante: 'Amélioration d’armure sans son armure',
  armure_familier: 'Armure de familier sur une fiche de personnage',
  armure_magie_absente: 'Armure élémentaire d’une magie que le personnage n’a pas',
  // décision R167 : une arme élémentaire d'une magie que le personnage n'a ni en innée ni en acquise (le Potentiel Illimité n'en ouvre aucune) ; le
  // détail nomme l'arme et son rang
  arme_elementaire_hors_magie: 'Arme élémentaire d’une magie que le personnage n’a pas (ni innée ni acquise)',
  // dons « Variable » du Mage Bleu (décision R181) : l'entrée du tableau du bas de la classe qu'obtient chacun ; le détail nomme le don (« source = entrée »
  // pour un choix)
  don_obtenu_sans_magie_acquise: 'Don « Variable » qui vise la magie acquise, sans magie acquise : il ne peut pas être choisi',
  don_obtenu_a_choisir: 'Don obtenu à choisir (don « Variable » du Mage Bleu)',
  don_obtenu_source_perdue: 'Don obtenu gardé sans effet : son don « Variable » n’est plus acquis',
  don_obtenu_hors_liste: 'Don obtenu hors de la liste de son don « Variable » (une entrée de la magie visée)',
  armure_partie_hors_armure: 'Solidité d’une partie que l’armure n’a pas',
  accessoire_valeur: 'Valeur d’accessoire hors de la fourchette de son effet',
});

const sansAccents = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Le contrôle de la fiche « arme de base non possédée » (décision R401 (3) : « Il est nécessaire de posséder la bonne arme de base pour avoir sa version
 * élémentaire ») : une arme élémentaire de la fiche (`arme_elementaire_id`) dont l'arme de base (`arme_id` de la ligne de regles.armes_elementaires) n'est ni
 * l'autre arme de la fiche, ni une ligne de l'inventaire (`inventaire[].nom`, texte libre : le nom de l'arme de base, sans tenir compte des accents ni de
 * la casse). Un avertissement (GRAVITES_DES_CONTROLES : un inventaire écrit à la main ne prouve rien). Pure : `regles` = { armes_elementaires, armes }.
 * [{ regle, detail }], un par arme élémentaire concernée.
 */
export function controlesDArmeDeBase(fiche, regles) {
  const armes = fiche?.armes ?? [];
  const noms = new Set((fiche?.inventaire ?? []).map((x) => sansAccents(x?.nom)).filter(Boolean));
  return armes.flatMap((ligne) => {
    const element = ligne?.arme_elementaire_id ? (regles?.armes_elementaires ?? []).find((a) => a.id === ligne.arme_elementaire_id) : null;
    if (!element) return [];
    const base = (regles?.armes ?? []).find((a) => a.id === element.arme_id);
    const possedee = armes.some((x) => x !== ligne && x?.arme_id === element.arme_id) || (base && noms.has(sansAccents(base.nom)));
    return possedee ? [] : [{ regle: 'arme_elementaire_sans_arme_de_base', detail: `${ligne.rang} : ${element.nom} (arme de base : ${base?.nom ?? element.arme_id})` }];
  });
}

/**
 * Les règles que la fiche seule contrôle (jamais la base : elles lisent du texte libre) : décision R401 (3), « Il est nécessaire de posséder la bonne arme de
 * base pour avoir sa version élémentaire » (controlesDArmeDeBase) ; le détail : « rang : arme élémentaire (arme de base : …) ».
 */
export const LIBELLES_DES_CONTROLES_DE_LA_FICHE = Object.freeze({
  arme_elementaire_sans_arme_de_base: 'Arme élémentaire dont l’arme de base n’est pas possédée (ni dans l’autre arme, ni dans l’inventaire)',
  bouclier_sans_classe: 'Bouclier que la classe ne permet pas',
});

/** Libellé d'une règle (la clé elle-même si elle est inconnue : une règle ajoutée à la vue reste visible). */
export const libelleDuControle = (regle) => LIBELLES_DES_CONTROLES[regle] ?? LIBELLES_DES_CONTROLES_DE_LA_FICHE[regle] ?? regle;

/**
 * La gravité des règles qui ne sont pas des erreurs (la vue ne la porte pas : elle signale, la page dit comment) : `maitrise_plafond`, un
 * avertissement (décision R170 : « La mention de points de maitrise au delà du plafond ne devrai pas remonter une erreur. Juste un avertissement ,
 * surtout quand ils sont imposées ») ; toute autre règle, connue ou non, est une erreur.
 */
export const GRAVITES_DES_CONTROLES = Object.freeze({ maitrise_plafond: 'avertissement', arme_elementaire_sans_arme_de_base: 'avertissement' });

/** Gravité d'une règle : 'avertissement' (GRAVITES_DES_CONTROLES) ou 'erreur'. */
export const graviteDuControle = (regle) => GRAVITES_DES_CONTROLES[regle] ?? 'erreur';

/**
 * Les contrôles rendus par le service, rangés pour l'onglet « Contrôle » : les erreurs d'abord, puis les avertissements, chacun avec sa gravité, et
 * leurs nombres. { erreurs, avertissements, lignes: [{ regle, detail, gravite }] }.
 */
export function controlesParGravite(controles) {
  const lignes = (controles ?? []).map((c) => ({ ...c, gravite: graviteDuControle(c.regle) }));
  const erreurs = lignes.filter((c) => c.gravite === 'erreur');
  const avertissements = lignes.filter((c) => c.gravite === 'avertissement');
  return { erreurs: erreurs.length, avertissements: avertissements.length, lignes: [...erreurs, ...avertissements] };
}
