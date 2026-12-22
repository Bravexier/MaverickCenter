// Le contenu d'une carte du bestiaire, demandé à sa première ouverture (lib/bestiaire-fragments.mjs, src/scripts/bestiaire.mjs).
import type { APIRoute, GetStaticPaths } from 'astro';
import { CARTES_DANS_LA_PAGE, cartesDuBestiaire } from '../../../components/bestiaire/rendu-des-cartes';
import { fragmentDeCarte } from '../../../lib/bestiaire-fragments.mjs';
import { ouvrirBase } from '../../../lib/donnees.mjs';
import { chargerVocabulaire } from '../../../lib/mots-cles-db.mjs';

export const getStaticPaths = (async () =>
  CARTES_DANS_LA_PAGE ? [] : (await cartesDuBestiaire()).map((c) => ({ params: { ancre: c.ancre }, props: { html: c.html } }))) satisfies GetStaticPaths;

let vocabulaire: ReturnType<typeof chargerVocabulaire> | null = null;
export const GET: APIRoute = ({ props }) => {
  vocabulaire ??= chargerVocabulaire(ouvrirBase());
  return Response.json(fragmentDeCarte(props.html as string, vocabulaire, { base: import.meta.env.BASE_URL }));
};
