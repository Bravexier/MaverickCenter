// Les ancres de la liste des objets légendaires dans le menu latéral du site, sous l'entrée « Objets légendaires » (lib/nav.mjs, `page`), sur les pages de
// la rubrique seulement (R321 (2), lib/menu-sous-entrees.mjs#poserLesAncres) : « Armes » et « Autres », les deux groupes de la liste.
export const PAGE_DU_MENU = 'objets-legendaires';

export const ancresDesObjets = ({ armes, autres }) => ({
  page: PAGE_DU_MENU,
  entrees: [
    ...(armes ? [{ ancre: '#armes', libelle: 'Armes' }] : []),
    ...(autres ? [{ ancre: '#autres', libelle: 'Autres' }] : []),
  ],
});
