// Dons de l'Omnittant qui lisent le chakra courant ou la réserve de chakra, pour la fiche (décision R333 (9) et (16) : « La fiche » calcule). Lus dans
// le texte de l'effet, jamais par l'id ni par le nom du don ; un texte illisible ne rend rien (null) :
// - « +x à tous les dégâts. » puis « x = +1/15 chakra courant » (Tension dorée) : +1 dégât par tranche de 15 points de chakra courant, arrondi à
//   l'inférieur (0 à 14 : +0, 15 à 29 : +1…) ;
// - « Tant que la réserve de chakra est au dessus de 50% = … » (Perçeuse, Localisation, Tempus Figus) : la condition se compare au chakra MAXIMUM.
//   Ce que la suite du texte donne (« ignorent 3AP », « portée +3 ») n'est jamais lu ni appliqué : aucun mécanisme existant.
// Sans dépendance : importé par lib/fiche-moteur.mjs (test/chakra-texte.test.mjs).

const espaces = (t) => String(t ?? '').replace(/[ \t]+/g, ' ').trim();
const lignesDe = (texte) => String(texte ?? '').split('\n').map(espaces).filter(Boolean);

const DEGATS_DE_X = /^\+x à tous les dégâts\.?$/i;
const VALEUR_DE_X = /^x\s*=\s*\+?(\d+)\s*\/\s*(\d+)\s*chakra courant\.?$/i;
const RESERVE = /^Tant que la réserve de chakra est au[\s-]*dessus de (\d+)\s*%\s*=/i;

/** Le bonus de dégâts par tranche de chakra courant écrit dans un texte : { montant, tranche } (« +1/15 » : 1, 15), ou null. */
export function degatsDeChakraEcrits(texte) {
  const lignes = lignesDe(texte);
  if (!lignes.some((l) => DEGATS_DE_X.test(l))) return null;
  const m = lignes.map((l) => VALEUR_DE_X.exec(l)).find(Boolean);
  const montant = m ? Number(m[1]) : 0;
  const tranche = m ? Number(m[2]) : 0;
  return montant > 0 && tranche > 0 ? { montant, tranche } : null;
}

/** Le bonus de dégâts : montant × (chakra courant divisé par la tranche, arrondi à l'inférieur). */
export function degatsDeChakra({ montant, tranche }, chakraCourant) {
  return montant * Math.floor(Math.max(0, Number(chakraCourant) || 0) / tranche);
}

/** Le seuil (en % du chakra maximum) d'une condition « Tant que la réserve de chakra est au dessus de N% = … » : N, ou null. */
export function seuilDeReserveEcrit(texte) {
  const m = RESERVE.exec(lignesDe(texte)[0] ?? '');
  const seuil = m ? Number(m[1]) : null;
  return seuil !== null && seuil > 0 && seuil <= 100 ? seuil : null;
}

/** La condition est remplie quand le chakra courant dépasse strictement `seuil` % du chakra maximum (50 % pile : non remplie). */
export function reserveAuDessus(seuil, chakraCourant, chakraMax) {
  const max = Number(chakraMax) || 0;
  return max > 0 && Number(chakraCourant) * 100 > seuil * max;
}
