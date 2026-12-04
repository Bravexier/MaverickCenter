// Le lot de nature `source` du classeur Magie V10 (déposé le 2026-12-04, « NM ajoutés au classeur ») : 23 cellules de sorts réécrites par le site depuis le
// classeur, où le propriétaire a ajouté les NM qui manquaient. Une source fait partie de l'état d'import (R275, aide-base-d-import.mjs : seules les
// saisies et les décisions sont défaites) : pour ces sorts, les lignes de bonus et de mode, et le Markdown des pages de leur magie (refait avec le lot,
// donc avec ce que le site portait alors), ne sont plus ceux que la 0004 et la 0117 ont écrits. Les tests qui comparent l'import à un registre de
// migration écartent ces sorts et ces pages, par ces listes nommées d'après le classeur (patron : RENOMMES_PAR_LE_CLASSEUR_V10).
export const SORTS_AVEC_NM_AJOUTES_PAR_LE_CLASSEUR_V10 = new Set([
  'magies/magie-de-larcane#sort:inhalation-magique',
  'magies/magie-de-larcane#sort:surdechirure',
  'magies/magie-de-larcane#sort:effondrement-terne',
  'magies/magie-de-la-corruption#sort:blessure-poisseuse',
  'magies/magie-de-la-corruption#sort:pour-moi',
  'magies/magie-de-la-corruption#sort:desintegration',
  'magies/magie-de-leau#sort:geyser',
  'magies/magie-de-lespace-temps#sort:principe-dincertitude',
  'magies/magie-de-lespace-temps#sort:vision-dephase',
  'magies/magie-du-feu#sort:fumerolle',
  'magies/magie-de-la-foudre#sort:repulsion-reflexe',
  'magies/magie-de-la-foudre#sort:turbine',
  'magies/magie-de-la-lumiere#sort:revelation',
  'magies/magie-de-la-necromancie#sort:plaie-toxique',
  'magies/magie-de-la-necromancie#sort:venin-corrosif',
  'magies/magie-de-la-necromancie#sort:ame-sacrifice',
  'magies/magie-de-la-necromancie#sort:eclatement-mortuaire',
  'magies/magie-de-la-necromancie#sort:pandemie',
  'magies/magie-de-lombre#sort:prophetie',
  'magies/magie-de-la-terre#sort:epine-perforante',
  'magies/magie-du-vent#sort:onde-de-choc',
  'magies/magie-du-vent#sort:courant-ecrasant',
  'magies/magie-du-vide#sort:fissure-de-faiblesse',
]);

/** Les pages des magies dont le lot a refait le Markdown. */
export const PAGES_REFAITES_PAR_LE_CLASSEUR_V10 = new Set([...SORTS_AVEC_NM_AJOUTES_PAR_LE_CLASSEUR_V10].map((id) => id.split('#')[0]));
