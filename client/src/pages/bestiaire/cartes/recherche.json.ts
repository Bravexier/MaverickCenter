// Le texte des cartes du bestiaire, demandé à la première recherche (lib/bestiaire-fragments.mjs#indexDeRecherche). Vide dans la version portable, dont la
// page porte les cartes entières et ne le demande pas.
import type { APIRoute } from 'astro';
import { CARTES_DANS_LA_PAGE, cartesDuBestiaire } from '../../../components/bestiaire/rendu-des-cartes';
import { indexDeRecherche } from '../../../lib/bestiaire-fragments.mjs';
import { ouvrirBase } from '../../../lib/donnees.mjs';
import { chargerVocabulaire } from '../../../lib/mots-cles-db.mjs';

export const GET: APIRoute = async () =>
  Response.json(CARTES_DANS_LA_PAGE ? {} : indexDeRecherche(await cartesDuBestiaire(), chargerVocabulaire(ouvrirBase())));
