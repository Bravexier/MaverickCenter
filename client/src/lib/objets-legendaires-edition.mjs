// Ce que le mode modification dessine et demande pour un objet légendaire (src/scripts/edition/objets.mjs) : les champs des formulaires, les magies d'un objet
// d'après les lignes en attente, son écu, la carte d'une forme et la page d'un objet que le site construit n'a pas encore. Pur, sans DOM ni Node ni Astro.
// Les champs sont écrits vides avec leurs attributs `data-ed` : l'éditeur les remplit par les rendus partagés (lib/objets-legendaires-rendu.mjs#RENDUS_DES_OBJETS).
import { ENTITES, TABLES, attributEd } from './edition-modele.mjs';
import { IDS_DES_ECUS, svgDeLEcuDObjet } from './ecus.mjs';
import { echapperHtml } from './edition-rendu.mjs';
import { COLONNES_DES_CARACTERISTIQUES, pasDeLore, LORE_A_ECRIRE } from './objets-legendaires.mjs';
import { classeDeMagie, classeDeSecondeMagie } from './palette-css.mjs';
import { cleDeMagieConnue } from './sort-format.mjs';

const SANS_MAGIE = 'Aucune magie dans la base.';

/** Un champ d'ENTITES ou de TABLES tel que le formulaire le demande (aide et valeur de départ comprises ; la liste d'un choix vient du service). */
function champDeFormulaire(nom, champ, listes, valeur) {
  const choix = champ.choix ?? (champ.liste ? listes?.[champ.liste] ?? [] : null);
  return {
    nom, libelle: champ.libelle, type: champ.type, requis: champ.requis, aide: champ.aide,
    valeur: valeur ?? champ.defaut ?? (champ.type === 'categories' ? [] : ''),
    ...(choix && (champ.type === 'choix' || champ.type === 'categories') ? { choix } : {}),
    ...(champ.type === 'categories' ? { vide: SANS_MAGIE } : {}),
  };
}

/** Le formulaire « Nouvel objet légendaire » : les champs d'ENTITES.objet_legendaire. */
export const champsDeCreationDObjet = (listes) => Object.entries(ENTITES.objet_legendaire.champs).map(([nom, c]) => champDeFormulaire(nom, c, listes));

/** Le formulaire « Catégorie et magies » d'un objet, avec ce qu'il a : `etat` = { categorie, magies: [id] }. */
export const champsDeCategorieEtMagies = (listes, { categorie, magies }) => [
  champDeFormulaire('categorie', ENTITES.objet_legendaire.champs.categorie, listes, categorie),
  champDeFormulaire('magies', ENTITES.objet_legendaire.champs.magies, listes, magies),
];

/** Le formulaire « Nouvelle forme » : son titre. */
export const champsDeForme = () => [champDeFormulaire('titre', ENTITES.objet_legendaire_bloc.champs.titre, {})];

/** Les magies d'un objet ([[rang, id]], dans l'ordre des rangs) une fois une ligne d'objet_legendaire_magie appliquée (`ligne` null : supprimée). */
export function magiesApres(magies, rang, ligne) {
  const autres = magies.filter(([r]) => r !== rang);
  return (ligne ? [...autres, [rang, ligne.magie_id]] : autres).sort((a, b) => a[0] - b[0]);
}

const nomDeMagie = (listes, id) => listes?.magiesDesEcus?.find((m) => m.id === id)?.libelle ?? id;

/** L'écu d'un objet en adresse `data:` (le fichier de `ecus/` n'existe qu'à la construction). `magies` : leurs ids. */
export function adresseDeLEcu(listes, magies, figure = null) {
  const cles = magies.map((id) => cleDeMagieConnue(nomDeMagie(listes, id)) ?? id).filter((cle) => IDS_DES_ECUS.includes(cle));
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgDeLEcuDObjet({ magies: cles, figure }, { relief: true }))}`;
}

/** Les deux classes de teintes d'une fiche sans figure (celles de ses deux premières magies), ou la teinte neutre. */
export const classesDeCouleur = (listes, magies) =>
  magies.length
    ? [classeDeMagie(nomDeMagie(listes, magies[0])), classeDeSecondeMagie(nomDeMagie(listes, magies[1] ?? magies[0]))]
    : ['obj-fiche--figure-neutre'];

const champ = (table, cle, colonne, rendu) => `data-ed="${echapperHtml(attributEd(table, cle, colonne))}"${rendu ? ` data-ed-rendu="${rendu}"` : ''}`;

/** La case du tag de la famille d'un bloc (R524), vide. */
export const caseDeFamille = (pageId, rang) =>
  `<div class="obj-famille" data-ed-cadre><span ${champ('objet_legendaire_bloc', { page_id: pageId, rang }, 'famille_id', 'objet-famille')}></span></div>`;

const caracteristiques = (pageId, rang) => `<dl class="obj-faits" data-ed-cadre>${COLONNES_DES_CARACTERISTIQUES.map((c) =>
  `<div data-ed-cadre><dt>${echapperHtml(TABLES.objet_legendaire_bloc.colonnes[c].libelle)}</dt><dd ${champ('objet_legendaire_bloc', { page_id: pageId, rang }, c, c === 'competence' ? 'objet-competence' : 'objet-valeur')}></dd></div>`).join('')}</dl>`;

const effets = (pageId, rang) => `<div class="obj-texte-bloc" data-ed-cadre ${champ('objet_legendaire_bloc', { page_id: pageId, rang }, 'texte', 'objet-effets')}></div>`;

const typeDObjet = (pageId, rang, classe) => `<p class="${classe}" data-ed-cadre><span ${champ('objet_legendaire_bloc', { page_id: pageId, rang }, 'type_objet', 'objet-valeur')}></span></p>`;

/** La carte d'une forme (rang 2 et plus), comme components/objets/BlocObjet.astro, sans son écu : ses champs vides. */
export function htmlDUneForme(pageId, rang, categorie) {
  const cle = { page_id: pageId, rang };
  return `<div class="obj-forme">
    <div class="obj-forme__tete"><div>
      <h3 class="obj-forme__titre" data-ed-cadre><span ${champ('objet_legendaire_bloc', cle, 'titre', 'objet-titre')}></span></h3>
      ${typeDObjet(pageId, rang, 'obj-forme__type')}
      ${categorie === 'arme' ? caseDeFamille(pageId, rang) : ''}
    </div></div>
    ${caracteristiques(pageId, rang)}
    ${effets(pageId, rang)}
  </div>`;
}

const ligneDuLore = (pageId, colonne) =>
  `<div data-ed-cadre><dt>${echapperHtml(TABLES.objet_legendaire.colonnes[colonne].libelle)}</dt><dd ${champ('objet_legendaire', { page_id: pageId }, colonne, 'objet-valeur')}></dd></div>`;

/**
 * La page d'un objet que le site construit n'a pas encore : sa fiche, tous ses champs modifiables, et les cartes de ses formes. `formes` : les rangs (2 et plus)
 * déjà écrits ; `corps` : son lore (pour dire s'il est à écrire) ; `magies` : [[rang, id]].
 */
export function htmlDeLaPageDObjet({ id, titre, base, categorie, magies, formes, corps }) {
  const cle = { page_id: id };
  const aEcrire = pasDeLore(corps);
  return `<p class="muted obj-fil"><a href="${echapperHtml(base)}">Accueil</a> › <a href="${echapperHtml(`${base}objets-legendaires/`)}">Objets légendaires</a></p>
    <p class="banner" role="note">Objet créé sur le site de dev : sa page sera construite comme les autres à la prochaine version du site. Complétez-la ici (crayon).</p>
    <div class="obj obj--fiche">
      <article class="obj-fiche obj-fiche--figure-neutre" data-obj-fiche data-obj-categorie="${echapperHtml(categorie)}" data-obj-magies="${echapperHtml(JSON.stringify(magies))}">
        <header class="obj-fiche__tete">
          <img class="obj-fiche__ecu" alt="" width="96" height="108" />
          <div>
            <h1 class="obj-fiche__nom"><span ${champ('page', { id }, 'titre')}>${echapperHtml(titre)}</span></h1>
            ${typeDObjet(id, 1, 'obj-type')}
            ${categorie === 'arme' ? caseDeFamille(id, 1) : ''}
          </div>
        </header>
        ${caracteristiques(id, 1)}
        <div class="obj-origine" data-ed-cadre data-obj-sans-arme><div class="obj-origine__choix"><label><span ${champ('objet_legendaire', cle, 'arme_origine', 'objet-valeur')}></span></label></div></div>
        ${effets(id, 1)}
        <div class="obj-formes" data-obj-formes-ajoutees>${formes.map((rang) => htmlDUneForme(id, rang, categorie)).join('')}</div>
        <section class="obj-super" aria-label="Mode Super"><div class="obj-super__bord"><div class="obj-super__corps">
          <img class="obj-super__ecu" alt="" width="64" height="72" />
          <div class="obj-super__tete"><h2 class="obj-super__titre">Mode Super</h2></div>
          <div class="obj-super__suite">
            <div class="obj-super__effet" ${champ('objet_legendaire', cle, 'mode_super_effet', 'blocs')}></div>
            <p class="obj-super__manque">Pas encore d’effet écrit pour cet objet.</p>
            <div class="obj-super__apparence" data-ed-cadre><b>Apparence :</b><div ${champ('objet_legendaire', cle, 'mode_super_apparence', 'blocs')}></div></div>
          </div>
        </div></div></section>
        <section class="obj-lore" aria-labelledby="obj-lore-titre">
          <div class="obj-lore__tete"><h2 class="obj-lore__titre" id="obj-lore-titre">Lore</h2></div>
          <dl class="obj-etat" data-ed-cadre>${['lore_origine', 'lore_rarete', 'lore_statut'].map((c) => ligneDuLore(id, c)).join('')}</dl>
          ${aEcrire ? '<div class="obj-lore__invite"><p>Pas encore de lore pour cet objet.</p></div>' : ''}
          <div class="prose obj-lore__texte" data-ed-corps="${echapperHtml(id)}" data-ed-morceau${aEcrire ? ` data-obj-invite="${echapperHtml(`Écrire ici le lore de ${titre}.`)}" data-obj-attente="${echapperHtml(LORE_A_ECRIRE)}"` : ''}></div>
        </section>
      </article>
    </div>`;
}
