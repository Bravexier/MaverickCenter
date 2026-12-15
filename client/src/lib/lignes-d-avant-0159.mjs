// Les lignes que le journal, l'historique et les lots déjà déposés citent sur une table que la migration 0159 a retirée (chantier 6, tranche 2) : `page_entite`.
// La page d'un élément se lit désormais par la seule vue v_page_entite, calculée de la structure des éléments (id partagé, clé étrangère, page_table,
// colonne page_id) : une ligne `page_entite` d'un lot ancien n'a plus rien à écrire, la vue la recalcule. Elle est donc IGNORÉE, jamais refusée : un lot
// passé reste rejouable (la ligne est « sans effet », comme magie_role depuis la 0144) et annulable (rien à remettre : `menage0144`), et un lot encore
// à déposer ou à lire perd ses opérations sur la table. Pur : aucune dépendance (skill site-version-portable).

/** Les tables de contenu retirées sans équivalent écrit : la structure des éléments les remplace (migration 0159). */
export const TABLES_RETIREES_0159 = Object.freeze(['page_entite']);

/** La table citée est une de celles que la 0159 a retirées : une ligne qui la cite n'a rien à écrire. */
export const estUneTableRetiree0159 = (table) => TABLES_RETIREES_0159.includes(table);

/** Les opérations d'un lot sans celles qui visent une table retirée par la 0159 (les autres gardent leur ordre). */
export function sansLesOperationsRetirees0159(operations) {
  if (!Array.isArray(operations)) return operations;
  const gardees = operations.filter((o) => !(o !== null && typeof o === 'object' && estUneTableRetiree0159(o.table ?? o.table_nom)));
  return gardees.length === operations.length ? operations : gardees;
}
