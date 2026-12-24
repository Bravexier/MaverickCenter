// Les réponses qui restent seules quand une fiche choisit ses dieux (R475 ; propriétaire, 2026-12-24 : « Oui, seuls aussi » pour « Athée » et « Ni Dieu Ni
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
