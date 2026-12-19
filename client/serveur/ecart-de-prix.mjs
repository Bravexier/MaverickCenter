// L'écart `prix_incoherent` d'une ressource (table ecart_source) : présent quand son prix est écrit en RF et en RO et que les deux ne s'accordent pas (1 RO = 100 RF ;
// `prix_rf` reste alors vide, lib/composants-champs.mjs#prixEnRf), absent sinon. Plus aucun code ne recalcule la table `ecart_source` depuis le retrait de
// l'importeur (R296) : le service tient cet écart à chaque création et à chaque changement de `prix_brut` d'une ressource (composants, consommables).
// Les outils communs (synchroniser) sont donnés par l'appelant, sans import en retour de serveur/edition.mjs.
import { prixContradictoire } from '../src/lib/composants-champs.mjs';

/** La ligne `ecart_source` d'une ressource dont le prix se contredit, ou null. */
export function ecartDePrix(ressource) {
  if (!prixContradictoire(ressource.prix_brut)) return null;
  const source = 'ressources_craft';
  return {
    id: `ressource:${ressource.id}:prix_brut:prix_incoherent:${source}`,
    entite_table: 'ressource', entite_id: ressource.id, champ: 'prix_brut', nature: 'prix_incoherent', source_a: source, valeur_a: null, source_b: null, valeur_b: null,
    detail: `« ${ressource.prix_brut} » : les montants RF et RO ne s'accordent pas (1 RO = 100 RF) ; prix_rf laissé vide`,
    origine: ressource.origine, source_ref: ressource.source_ref,
  };
}

/**
 * Remet l'écart de prix de la ressource (apres : sa ligne après l'écriture) en accord avec son prix : inséré, mis à jour ou retiré, chaque changement au journal.
 * @param {Function} synchroniser  l'outil commun de serveur/edition.mjs
 */
export function tenirEcartDePrix(ctx, synchroniser, ressource) {
  const ligne = ecartDePrix(ressource);
  synchroniser(ctx, 'ecart_source', { entite_table: 'ressource', entite_id: ressource.id, champ: 'prix_brut', nature: 'prix_incoherent' }, ligne ? [ligne] : []);
}
