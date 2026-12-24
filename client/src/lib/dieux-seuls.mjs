// Les réponses qui restent seules quand une fiche choisit ses dieux (R478 ; propriétaire, 2026-12-24 : « Oui, seuls aussi » pour « Athée » et « Ni Dieu Ni
// Maître ») : les choisir retire les autres dieux, et aucun ne s'ajoute à côté. UNE seule liste, lue par la page /fiche/ et par le service (qui refuse un
// mélange). Des identifiants figés de la table `dieu`, jamais des noms. Sans dépendance.
export const REPONSES_SEULES = Object.freeze(['pas-de-dieu-choisi', 'agnostique', 'atheiste', 'ni-dieu-ni-maitre']);

/** Vrai si `id` est une réponse qui reste seule. */
export const estReponseSeule = (id) => REPONSES_SEULES.includes(id);

/** Vrai si la liste d'identifiants `ids` mêle une réponse seule à un autre choix. */
export const melangeDeDieux = (ids) => ids.length > 1 && ids.some(estReponseSeule);

/** La liste après avoir choisi `id` en plus : une réponse seule remplace tout, un dieu retire une réponse seule, un doublon ne change rien. */
export function ajouterUnDieu(ids, id) {
  if (estReponseSeule(id)) return [id];
  const gardes = ids.filter((d) => !estReponseSeule(d));
  return gardes.includes(id) ? gardes : [...gardes, id];
}

/**
 * La liste après avoir choisi `id` à la position `index` (comptée de 0 ; `ids.length` : une ligne ajoutée) : un choix vide retire la ligne, une réponse
 * seule remplace tout, un dieu prend la place de l'ancien (l'ordre reste), un dieu déjà choisi à une autre ligne ne change rien.
 */
export function choisirAuRang(ids, index, id) {
  if (!id) return ids.filter((_, i) => i !== index);
  if (estReponseSeule(id)) return [id];
  if (index >= ids.length) return ajouterUnDieu(ids, id);
  if (ids.some((d, i) => d === id && i !== index)) return [...ids];
  return ids.map((d, i) => (i === index ? id : d)).filter((d, i) => i === index || !estReponseSeule(d));
}

/** Les identifiants de la liste `dieux` d'une fiche ({ dieu_id, rang }), dans l'ordre choisi. */
export const idsDesDieux = (dieux) => [...(dieux ?? [])].sort((a, b) => (a.rang ?? 0) - (b.rang ?? 0)).map((d) => d.dieu_id);

/** La liste `dieux` d'une fiche : les identifiants dans l'ordre, rangs comptés de 1. */
export const lignesDeDieux = (ids) => ids.map((dieu_id, i) => ({ dieu_id, rang: i + 1 }));
