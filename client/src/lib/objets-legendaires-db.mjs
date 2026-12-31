// Lecture des objets légendaires (tables de la migration 0203 : objet_legendaire, objet_legendaire_magie, objet_legendaire_bloc). Node seulement.

/**
 * Le texte de chaque objet que la recherche du site ajoute à celui de sa page (Map page_id → texte) : par bloc, dans l'ordre, son titre, son type et ses
 * effets ; puis l'effet et l'apparence du Mode Super. Les mots-clés restent écrits `{{…}}` : l'index les rend (lib/recherche-index.ts).
 * @param {import('node:sqlite').DatabaseSync} db
 * @returns {Map<string, string>}
 */
export function textesDeRechercheDesObjets(db) {
  const morceaux = new Map();
  const ajouter = (page, textes) => morceaux.set(page, [...(morceaux.get(page) ?? []), ...textes.filter(Boolean)]);
  for (const b of db.prepare('SELECT page_id, titre, type_objet, texte FROM objet_legendaire_bloc ORDER BY page_id, rang').all()) {
    ajouter(b.page_id, [b.titre, b.type_objet, b.texte]);
  }
  for (const o of db.prepare('SELECT page_id, mode_super_effet, mode_super_apparence FROM objet_legendaire ORDER BY page_id').all()) {
    ajouter(o.page_id, [o.mode_super_effet, o.mode_super_apparence]);
  }
  return new Map([...morceaux].map(([page, textes]) => [page, textes.join('\n\n')]));
}
