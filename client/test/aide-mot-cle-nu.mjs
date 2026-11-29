// Un lot du service d'édition hors des routes du site (serveur/edition.mjs#enregistrer sans `voie`) : un mot-clé y naît encore nu, sans page de notion, comme
// dans un lot rejoué. Par une route (POST /api/edition/, /api/v1/), il naît avec sa page et n'est plus modifiable au Glossaire (docs/chantier-pages-de-notion.md,
// §4) : les tests qui créent un mot-clé d'essai pour le renommer, le fusionner ou le supprimer le créent ici. La réponse a la forme de serveur/api.mjs#traiter.
// Un mot-clé a toujours un type (migration 0137) : celui qui n'en reçoit pas dans son opération prend la première catégorie de la base (le service, lui, le refuse).
import { enregistrer, ErreurEdition } from '../serveur/edition.mjs';

/** Les `operations` avec, pour chaque création de mot-clé sans catégorie, la première catégorie de la base (le type d'un mot-clé d'essai). */
function avecUnType(db, operations) {
  if (!Array.isArray(operations) || !operations.some((o) => o?.op === 'creer' && o.entite === 'mot_cle' && !o.valeurs?.categories?.length)) return operations;
  const categorie = db.prepare('SELECT min(id) AS id FROM categorie_mot_cle').get()?.id;
  if (!categorie) return operations;
  return operations.map((o) => (o?.op === 'creer' && o.entite === 'mot_cle' && !o.valeurs?.categories?.length ? { ...o, valeurs: { ...o.valeurs, categories: [categorie] } } : o));
}

/** `operations` jouées par le service d'édition hors route : { statut: 200, corps: le résultat du lot } ou { statut, corps: { erreur, …details } } d'un refus. */
export function lotHorsRoute(db, operations, page = 'essai/') {
  try {
    return { statut: 200, corps: enregistrer(db, { page, operations: avecUnType(db, operations) }) };
  } catch (e) {
    if (e instanceof ErreurEdition) return { statut: e.statut, corps: { erreur: e.message, ...(e.details ?? {}) } };
    throw e;
  }
}
