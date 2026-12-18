// La clé d'une ligne dans le journal, l'historique et les lots, pour les tables dont la clé primaire n'est pas la clé des lots passés.
// 0168 (chantier 9, PR 4, R376) : `classe_objet_depart` a un `id` entier (identité stable d'un objet de départ) ; ses lots passés citent {classe_id, rang, option},
// qui reste UNIQUE. La clé de lot reste donc (classe_id, rang, option) : les lots passés se rejouent et s'annulent, et un lot nouveau cite la même clé.
// Pur : aucune dépendance (skill site-version-portable).

/** table -> colonnes de la clé de lot, dans l'ordre. */
export const CLES_DE_LOT = Object.freeze({
  classe_objet_depart: Object.freeze(['classe_id', 'rang', 'option']),
});

/**
 * La clé de lot de la table (colonnes dans l'ordre), quand elle diffère de la clé primaire `cle` et que la table porte bien ces colonnes ; sinon `cle`.
 * `colonnes` : les noms de colonnes de la table.
 */
export function cleDeLotDe(table, cle, colonnes) {
  const c = CLES_DE_LOT[table];
  return c && c.every((n) => colonnes.includes(n)) ? [...c] : cle;
}
