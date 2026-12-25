// Le bouclier d'une fiche d'essai, tel que le service l'enregistre (décision R481) : sa forme et ses matériaux, le premier étant le principal.

/**
 * Un bouclier d'un seul matériau, à étaler dans une fiche : autant d'unités que la classe de sa forme. `regles` : celles de la fiche ; `materiau` null :
 * la forme seule, sans matériau.
 */
export const bouclierDUn = (regles, forme, materiau) => ({
  bouclier_classe_id: forme,
  bouclier_materiaux: materiau ? [{ rang: 1, materiau_id: materiau, quantite: regles.boucliers.find((f) => f.id === forme).classe }] : [],
});

/** Un bouclier amalgame, à étaler dans une fiche : `materiaux` = [[identifiant, unités], …], dans l'ordre (le principal d'abord). */
export const bouclierAmalgame = (forme, materiaux) => ({
  bouclier_classe_id: forme, bouclier_materiaux: materiaux.map(([materiau_id, quantite], i) => ({ rang: i + 1, materiau_id, quantite })),
});
