// Le HTML d'une ancre propre à une page dans le menu latéral du site (R321 (2) et (6) : les sections d'une page de magie ou de classe, sous l'entrée de la page courante,
// sur sa page seulement) : un `<li>` d'un lien vers `#…`, jamais « courant ». Pur, sans DOM ni Astro, sans import : lib/menu-rendu.mjs le pose au build, le mode modification
// des classes (scripts/edition/classes.mjs) redessine les ancres d'une classe avec le même balisage.
const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const echapper = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ENTITES[c]);

/**
 * Le `<li>` d'une ancre : `ancre` (« #presentation »), `libelle` (le nom montré), `enfants` (ses sous-ancres, toujours dépliées : R321 (6), les spécialités sous « Dons »).
 */
export const htmlDUneAncre = ({ ancre, libelle, enfants, famille }) => {
  if (famille) return htmlDeLEntreeDeFamille({ ancre, libelle, ...famille });
  const sous = enfants?.length ? `<ul class="menu-site__sous-liste menu-site__sous-ancres">${enfants.map(htmlDUneAncre).join('')}</ul>` : '';
  return `<li><a class="menu-site__lien menu-site__lien--ancre" href="${echapper(ancre)}">${echapper(libelle)}</a>${sous}</li>`;
};

/**
 * Le `<li>` d'une famille d'armes (R321 (2) : ses ancres n'apparaissent que sur la page Armes, sous l'entrée « Armes ») : le lien `#famille-<id>` vers son tableau
 * (`id` du lien `armes-menu-famille-<id>`, que le script de la page, src/scripts/armes.mjs, déplace en `aria-current="true"`), son nom, la pastille de son dé (toujours
 * écrite, `hidden` si `de` est vide) et son nombre d'armes (`compte`, « 3 armes » ; `[data-armes-menu-compte]`). `edNom` et `edDe` : les `data-ed-lecture` du nom et du dé
 * (le mode modification les suit : ils se modifient dans l'en-tête du tableau, jamais dans le menu, R159). `actif` : la famille affichée au départ. Rendu aussi, pour la
 * famille fictive du modèle d'une famille créée (lib/armes-rendu.mjs#MODELE_DE_FAMILLE), dans le `<template>` de la page.
 */
export const htmlDeLEntreeDeFamille = ({ ancre, libelle, id, edNom, edDe, de, infobulle, compte, actif }) => {
  const lecture = (ed) => (ed ? ` data-ed-lecture="${echapper(ed)}"` : '');
  return `<li class="armes-menu__entree"><a class="menu-site__lien menu-site__lien--ancre menu-site__lien--famille" id="${echapper(id)}" href="${echapper(ancre)}"${actif ? ' aria-current="true"' : ''}>`
    + `<span class="armes-menu__nom"${lecture(edNom)}>${echapper(libelle)}</span>`
    + `<span class="armes-menu__de" title="${echapper(infobulle)}"${lecture(edDe)}${de ? '' : ' hidden'}>${echapper(de)}</span>`
    + `<span class="armes-menu__compte" data-armes-menu-compte>${echapper(compte)}</span></a></li>`;
};
