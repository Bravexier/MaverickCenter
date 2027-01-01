// Le HTML des objets légendaires, pour la fiche construite (components/objets/) et pour le mode modification (lib/edition-rendu.mjs#RENDUS) : un seul module
// rend les textes d'effet (docs/superpowers/specs/2026-12-31-objets-legendaires-design.md §6). Pur, sans DOM ni Node ni Astro ; tout texte est échappé, les
// balises {{…}} restent écrites (le middleware du site, puis le mode modification, les transforment en mots-clés).
import { COMPETENCES_PAR_CHOIX, avecCapitale, structurerLesEffets } from './objets-legendaires.mjs';
import { htmlDeCompetencesElementaires } from './armes-rendu.mjs';
import { htmlAvecMonnaies } from './monnaies.mjs';
import { cleDeMagieConnue, morceauxAvecLiens } from './sort-format.mjs';

const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ENTITES[c]);

/** L'apostrophe courbe d'un titre affiché (le texte enregistré ne change pas). */
export const titreAffiche = (t) => String(t ?? '').replace(/'/g, '’');

/** Un nombre jamais séparé de son mot : espace insécable entre un chiffre et une lettre, hors des balises {{…}} (dont la clé ne change pas). */
export const nombresLies = (t) => String(t ?? '').split(/(\{\{[^{}]*\}\})/).map((m, i) => (i % 2 ? m : m.replace(/(\d) (?=\p{L})/gu, '$1\u00a0'))).join('');

const enTexte = (t) => morceauxAvecLiens(nombresLies(t))
  .map((m) => (m.lien ? `<a href="${e(m.lien)}" rel="noopener noreferrer">${e(m.lien)}</a>` : htmlAvecMonnaies(m.texte)))
  .join('');

/** La clé de la magie que nomme le titre d'une puce, pour son écu, ou null. */
const cleDeLaPuce = (p) => (p.magie ? cleDeMagieConnue(p.magie.nom) : null);

const ecuDeMagie = (cle, classe) => `<span class="icone icone--magie icone--magie-${cle} couleur-magie-${cle} ${classe}" aria-hidden="true"></span>`;

const puce = (p) => {
  const cle = cleDeLaPuce(p);
  return cle ? `<li class="obj-effets__magie">${ecuDeMagie(cle, 'obj-effets__ecu')}${effet(p)}</li>` : `<li>${effet(p)}</li>`;
};

const effet = ({ titre, suite }) => (titre ? `<strong>${enTexte(titre)}\u00a0:</strong> ${enTexte(suite)}` : enTexte(suite));

/**
 * Le HTML des effets d'un bloc : paragraphes, puces à losange (l'écu de la magie que nomme le titre à sa place), et, à partir de huit puces à titre d'affilée, deux colonnes (titre à gauche, valeur à droite,
 * l'écu de la magie que nomme le titre, sinon un losange). `magies` : [{ id, nom }] du site.
 */
export function htmlDesEffets(texte, magies = []) {
  return structurerLesEffets(texte, magies).map((m) => {
    if (m.type === 'paragraphe') return `<p class="obj-paragraphe">${effet(m)}</p>`;
    if (m.type === 'puces') return `<ul class="obj-effets">${m.puces.map(puce).join('')}</ul>`;
    const lignes = m.puces.map((p) => {
      const cle = cleDeLaPuce(p);
      const marque = cle ? ecuDeMagie(cle, 'obj-gemme__ecu') : '<span class="obj-gemme__losange" aria-hidden="true"></span>';
      return `<li>${marque}<span class="obj-gemme__titre">${enTexte(p.titre)}</span><b class="obj-gemme__valeur">${enTexte(p.suite)}</b></li>`;
    });
    return `<ul class="obj-gemmes">${lignes.join('')}</ul>`;
  }).join('');
}

/** Le HTML d'une caractéristique ou d'une ligne du lore : la valeur, première lettre en capitale à l'affichage seulement. */
export const htmlDeValeur = (valeur) => (valeur ? enTexte(avecCapitale(valeur)) : '');

/** Les pastilles de compétence d'un bloc (celles des armes du site, une par compétence), ou rien. `ctx.caracteristiques` : les noms, pour l'infobulle. */
export function htmlDeCompetence(valeur, ctx = {}) {
  const ids = COMPETENCES_PAR_CHOIX[valeur];
  return ids ? `<span class="obj-comps">${ids.map((id) => htmlDeCompetencesElementaires([id], ctx)).join('')}</span>` : '';
}

/**
 * Le tag de la famille d'une arme légendaire (R524) : le nom de la famille puis son dé, lien vers le tableau de la famille sur la page Armes.
 * `famille` : { id, libelle, de, infobulle } (lib/objets-legendaires-db.mjs#famillesDuTag) ; `base` : la racine du site, « / » final compris.
 */
export function htmlDuTagDeFamille(famille, base = '/') {
  if (!famille) return '';
  const de = famille.de ? `<span class="obj-tag__de" title="${e(famille.infobulle)}">${e(famille.de)}</span>` : '';
  return `<a class="obj-tag" href="${e(base)}ressources/armes/#famille-${e(famille.id)}"><span class="obj-tag__nom">${e(famille.libelle)}</span>${de}</a>`;
}

/** Le tag d'une arme à arme d'origine : pas de famille propre, pas de lien. */
export const TAG_SELON_L_ORIGINE = '<span class="obj-tag"><span class="obj-tag__nom">Selon l’arme d’origine</span></span>';

/** Le tag refait par le mode modification : `ctx.famillesDuTag`, la liste du service ({ id, libelle, de, infobulle }), `ctx.base`. */
function tagDeLaFamille(valeur, ctx) {
  return htmlDuTagDeFamille((ctx.famillesDuTag ?? []).find((f) => f.id === valeur), ctx.base);
}

/** Les rendus nommés (attribut `data-ed-rendu`) que lib/edition-rendu.mjs ajoute aux siens. `ctx.magies`, `ctx.famillesDuTag` : les listes du service. */
export const RENDUS_DES_OBJETS = {
  'objet-effets': (valeur, _ligne, ctx = {}) => htmlDesEffets(valeur, ctx.magies ?? []),
  'objet-valeur': (valeur) => htmlDeValeur(valeur),
  'objet-competence': (valeur, _ligne, ctx) => htmlDeCompetence(valeur, ctx),
  'objet-titre': (valeur) => e(titreAffiche(valeur)),
  'objet-famille': (valeur, _ligne, ctx = {}) => tagDeLaFamille(valeur, ctx),
};

const EN_LETTRES = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf', 'vingt'];
const nombre = (n, feminin) => (feminin && n === 1 ? 'une' : EN_LETTRES[n] ?? String(n));

/** La phrase d'introduction, qui compte les objets de la base : « Quinze armes et sept autres objets : … » ; vide sans objet. */
export function introduction(armes, autres) {
  const parties = [];
  if (armes) parties.push(`${nombre(armes, true)} arme${armes > 1 ? 's' : ''}`);
  if (autres) parties.push(armes ? `${nombre(autres)} autre${autres > 1 ? 's' : ''} objet${autres > 1 ? 's' : ''}` : `${nombre(autres)} objet${autres > 1 ? 's' : ''}`);
  const debut = parties.join(' et ');
  return debut ? `${debut.charAt(0).toUpperCase()}${debut.slice(1)}\u00a0: leurs effets, leur Mode Super et leur lore.` : '';
}

/** Les parties d'une page du Codex qu'on peut ajouter au lore. */
export const PARTIES_DU_LORE = Object.freeze(['Présentation', 'Histoire et création', 'Apparence', 'Utilisation et Symbolique', 'Rareté et Héritage']);
