// La recherche et les filtres de la liste des objets légendaires (rubrique « Objets légendaires »). Sans aucun import : le script de la page l'importe seul
// (deux scripts de page n'importent jamais le même module) ; le build s'en sert pour fabriquer le texte cherché (lib/objets-legendaires-db.mjs).

/** Le texte comparé par la recherche : sans accent ni casse, apostrophes droites, espaces réduites. */
export const normaliserPourChercher = (texte) =>
  String(texte ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/** Les valeurs de `?filtre=` : les objets sans lore, ceux sans effet de Mode Super. */
export const FILTRES_DES_OBJETS = Object.freeze(['lore', 'super']);

/**
 * L'objet reste-t-il dans la liste ? `objet` : { cherche, sans_lore, sans_mode_super } (cherche déjà normalisé) ; `q` : le texte saisi, dont tous les mots
 * doivent se trouver ; `filtre` : « lore », « super », sinon aucun filtre.
 */
export function objetGarde(objet, { q = '', filtre = '' } = {}) {
  if (filtre === 'lore' && !objet.sans_lore) return false;
  if (filtre === 'super' && !objet.sans_mode_super) return false;
  return normaliserPourChercher(q).split(' ').filter(Boolean).every((mot) => objet.cherche.includes(mot));
}
