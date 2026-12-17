// Ce que le journal, l'historique et les lots déjà déposés citent sur les parts de maîtrise d'arme d'AVANT la migration 0167 (chantier 9, PR 3, constat C4 : « un
// fait, un endroit »). Avant, une part avait pour clé (source_id, rang) et chaque famille proposée une ligne de maitrise_arme_part_famille ; depuis, la part a un `id`
// (attribué par le service), sa règle d'options tient en deux colonnes (choix_base, choix_sauf_arme_famille_id), et la liste écrite d'une part de base `liste` est dans
// maitrise_arme_part_liste (la vue v_maitrise_arme_part_famille rend les familles proposées).
// Ces deux tables sont DÉRIVÉES : le lecteur de lib/maitrise-arme.mjs les refait à chaque écriture du texte d'une classe ou d'un don (serveur/edition-maitrises.mjs), et
// les lots qui les écrivaient notaient aussi la ligne de classe ou le don qui les produit. Une ligne d'avant n'a donc rien à écrire de plus : elle est IGNORÉE, jamais
// refusée (R291), comme les lignes de `page_entite` (0159) :
//   - au rejeu, elle est « sans effet » (intégrée) et le service refait les sources de la classe ou du don que le lot touche (sourcesRefaitesParLeLot) ;
//   - à l'annulation, il n'y a rien à remettre (`menage0144`) : les opérations de l'annulation passent par le service, qui refait les sources ;
//   - à la lecture de l'historique (base d'import des tests), la ligne garde sa clé d'avant et nomme sa source (`sourceDeLaLigneDAvant0167`) : defaireLeSite refait ces
//     sources depuis la ligne de classe ou le don remis à son état d'avant.
// Pur : aucune dépendance (skill site-version-portable).

const estUnObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * La ligne est une écriture d'avant la 0167 sur les parts de maîtrise : une ligne de `maitrise_arme_part_famille` (table retirée), ou une part citée par sa
 * clé d'alors (`source_id`, sans `id`). `cle` : la clé de la ligne, déjà lue (objet).
 */
export function estUneLigneDAvant0167(table, cle) {
  if (table === 'maitrise_arme_part_famille') return true;
  return table === 'maitrise_arme_part' && estUnObjet(cle) && cle.source_id !== undefined && cle.id === undefined;
}

/** L'identifiant de la source (le don, ou « <classe>#maitrise-arme:<rang> ») que nomme la clé d'une ligne d'avant la 0167, ou null. */
export function sourceDeLaLigneDAvant0167(table, cle) {
  return estUneLigneDAvant0167(table, cle) && typeof cle.source_id === 'string' ? cle.source_id : null;
}
