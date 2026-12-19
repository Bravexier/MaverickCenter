// D'où la page /fiche/ prend ses règles (R367, chantier 14) : la route du service `GET /api/fiche/regles/` d'abord, lue dans la base vivante, donc à jour
// d'une valeur du moteur modifiée sur le site de dev ; puis le document statique /fiche/regles.json, fabriqué au build, quand la route manque (version
// portable, production sans service, hors ligne), répond en erreur, ou ne rend pas le document attendu. Pur et sans DOM : `fetch` se donne en paramètre (le
// seul script de page qui l'importe est src/scripts/fiche.mjs).

/** Vrai si `x` a la forme des règles de la fiche (lib/fiche-regles.mjs#chargerReglesDeFiche) : un objet qui porte ses niveaux. */
export const sontDesReglesDeFiche = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x) && Array.isArray(x.niveaux) && x.niveaux.length > 0;

async function lire(fetch, adresse) {
  const reponse = await fetch(adresse, { headers: { Accept: 'application/json' } });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  const regles = await reponse.json();
  if (!sontDesReglesDeFiche(regles)) throw new Error('document de règles inattendu');
  return regles;
}

/**
 * Les règles de la fiche et leur origine : { regles, origine: 'service' | 'statique' }. `api` : l'adresse de base de l'API (« …/api/ », vide ou absente : pas
 * de route à essayer) ; `statique` : celle de regles.json. Une erreur du statique remonte (rien d'autre à essayer).
 * @param {{ api?: string | null, statique: string, fetch?: typeof globalThis.fetch }} o
 */
export async function chargerLesReglesDeLaFiche({ api, statique, fetch = globalThis.fetch }) {
  if (api) {
    try {
      return { regles: await lire(fetch, `${api}fiche/regles/`), origine: 'service' };
    } catch {
      // la route manque (404 d'un hébergement statique), le service est arrêté, la réponse n'est pas du JSON : le document statique
    }
  }
  return { regles: await lire(fetch, statique), origine: 'statique' };
}
