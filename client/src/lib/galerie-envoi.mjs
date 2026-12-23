// L'envoi des images ajoutées à la galerie, une à une (décision R447) : la limite du site se patiente, un refus se note, une porte fermée arrête tout.
// Module pur, sans import : scripts/galeries.mjs fournit l'envoi et l'attente.

export const SANS_REPONSE = 'Le service du site ne répond pas : rien n’a été enregistré.';

/** La raison d'un refus, telle que le service la dit. */
export const raisonDuRefus = (corps) => [corps?.erreur, ...(corps?.problemes ?? [])].filter(Boolean).join(' ') || SANS_REPONSE;

/**
 * `envoyer(element)` → { statut, corps, retry_apres }. 429 : `attendre(retry_apres)` puis le même élément. 401 ou 403 : `arret`, le reste n'est pas envoyé.
 * `deja: true` (les mêmes octets étaient là) suit la réussite. Autre refus, ou envoi qui échoue : noté dans `echecs`, on continue. `surAvancement(n, total)` avant chaque envoi.
 */
export async function envoyerUneAUne(elements, { envoyer, attendre, surAvancement = () => {} }) {
  const reussies = [];
  const echecs = [];
  for (let i = 0; i < elements.length; i += 1) {
    const element = elements[i];
    let reponse;
    try {
      surAvancement(i + 1, elements.length);
      reponse = await envoyer(element);
      while (reponse.statut === 429) {
        await attendre(reponse.retry_apres);
        surAvancement(i + 1, elements.length);
        reponse = await envoyer(element);
      }
    } catch (e) {
      echecs.push({ element, raison: e?.raison ?? SANS_REPONSE });
      continue;
    }
    const { statut, corps } = reponse;
    if (statut === 200 || statut === 201) reussies.push({ element, image: corps.image, ...(corps.deja ? { deja: true } : {}) });
    else if (statut === 401 || statut === 403) return { reussies, echecs, arret: raisonDuRefus(corps) };
    else echecs.push({ element, raison: raisonDuRefus(corps) });
  }
  return { reussies, echecs, arret: null };
}
