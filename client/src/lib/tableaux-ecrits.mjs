// Les tableaux écrits dans le texte des pages (Markdown : wiki, guide, extraits de la chronologie) montrent toutes leurs colonnes à toute largeur (décision
// R491). Le middleware (src/middleware.mjs) pose ici, dans le HTML de la page, ce que la feuille commune (styles/global/tableaux.css) demande pour en faire des
// fiches, une par ligne, là où un tableau ne tient plus : autour de lui, une enveloppe qui dit la largeur qu'il demande (`--place`) et sa forme étroite ; sur
// chaque case, le nom de sa colonne (`data-label`). Rien n'est retiré ni réécrit, et l'éditeur en place en relit le même Markdown (lib/markdown-edition.mjs).
import { decoderHtml } from './mots-cles-balises.mjs';

// Un tableau demande, par colonne, les marges d'une case et son plus long mot. La largeur des lettres de la police du texte (Proza Libre), en centièmes d'em,
// mesurée dans Chromium ; une lettre accentuée a celle de la lettre nue, un mot en gras GRAS fois plus, un signe absent AUTRE (la largeur d'un émoji, le plus
// large). Les tailles et les marges sont celles de la feuille commune. test/navigateur/tableaux-ecrits.test.mjs compare l'estimation à la largeur réelle.
const LETTRES = new Map(('a56 b63 c51 d63 e57 f42 g60 h61 i27 j26 k57 l26 m94 n61 o63 p63 q63 r43 s48 t47 u60 v54 w85 x54 y54 z52 '
  + 'A71 B63 C70 D80 E60 F57 G77 H79 I31 J31 K71 L54 M98 N82 O86 P62 Q85 R65 S61 T63 U76 V71 W106 X70 Y66 Z64 071 146 260 358 463 554 664 752 865 964 '
  + '\u00a022 \u202f11 .30 ,30 ;34 :34 !32 ?47 \'29 ’29 "50 “50 ”50 «57 »57 (38 )38 [44 ]44 /44 |31 -48 –51 —103 _53 …83 •37 *52 °55 ²41 +63 =67 ×58 <57 >57 →86 %98 &74 #87 €82 œ99')
  .split(' ').map((l) => [l[0], Number(l.slice(1)) / 100]));
const AUTRE = 1.4;
export const GRAS = 1.08;
export const TITRE = 0.84; // rem, thead th
export const CASE = 0.92; // rem, --fs-lg
const MARGES = 1.5; // rem, 0,75 de chaque côté d'une case
const FILETS = 0.25; // rem, les deux bords du tableau et deux pixels de jeu
/** Une colonne dont une valeur dépasse ce nombre de caractères prend toute la largeur de la fiche. */
const LONGUE = 42;
/** La feuille commune range l'une sous l'autre autant de colonnes, au plus. */
const LISTES = 8;

const BALISES = /<(?:"[^"]*"|'[^']*'|[^'">])*>/g;
const MONNAIES = /<span class="piece\b[^>]*\bdata-monnaie="([^"]*)"[^>]*>/g;
/** Le texte d'une case ; une monnaie, une icône sans texte (lib/monnaies.mjs), y reprend son abréviation (RO). */
const sansBalises = (html) => html.replace(/<br\b[^>]*>/g, ' ').replace(MONNAIES, '$1').replace(BALISES, '').trim();
const texteDe = (html) => decoderHtml(sansBalises(html));
/** Le texte d'une case, prêt pour un attribut (ses autres caractères sont déjà échappés). */
const nomDe = (html) => sansBalises(html).replace(/\s+/g, ' ').replace(/"/g, '&quot;');

// une ligne passe après une espace (pas une insécable), un tiret, le trait d'union de deux lettres, une barre oblique devant une lettre accentuée ; une adresse web
// écrite en toutes lettres, n'importe où
const COUPURES = /[ \t\r\n]+|(?<=[\p{L}\p{N}]-)(?=\p{L})|(?<=[–—])(?=[\p{L}\p{N}])|(?<=\/)(?=[^\P{L}A-Za-z])/u;
const ADRESSES = /(?:https?:\/\/|www\.)\S*/g;
const LIENS_EN_ADRESSE = /<a (?=[^>]*>\s*(?:https?:\/\/|www\.))/g;
const largeurDuMot = (mot) => [...mot.normalize('NFD').replace(/\p{M}/gu, '')].reduce((somme, lettre) => somme + (LETTRES.get(lettre) ?? AUTRE), 0);
/** Le plus long mot d'un texte, en em. */
export const plusLongMotDuTexte = (texte) => Math.max(...texte.replace(ADRESSES, '').split(COUPURES).map(largeurDuMot));
/** Le plus long mot d'une case, en em (une monnaie en icône : la largeur d'un M). */
const plusLongMot = (html) => plusLongMotDuTexte(texteDe(html.replace(MONNAIES, 'M')));
/** La largeur (rem) que demande un tableau dont le HTML des cases est donné ligne par ligne, l'en-tête d'abord ; un tableau d'une autre feuille donne ses tailles et ses marges. */
export const placeDe = ([tete, ...lignes], { tailleDesTitres = TITRE, taille = CASE, marges = MARGES, filets = FILETS } = {}) => tete.reduce((place, titre, j) => place + marges
  + Math.max(tailleDesTitres * GRAS * plusLongMot(titre), ...lignes.map((ligne) => taille * (/<(?:strong|b|a)\b/.test(ligne[j]) ? GRAS : 1) * plusLongMot(ligne[j]))), filets);

const estUnMotCleSeul = (html) => html !== '' && html.replace(/<(strong|a)\b[^>]*\bmot-cle\b[\s\S]*?<\/\1>/, '') === '';
const sansNumero = (nom) => nom.replace(/\d+/, '');
/** Des colonnes qui sont autant de listes : des mots-clés seuls (les compétences sous leur caractéristique), ou « Ingrédient 1 », « Ingrédient 2 »… */
const sontDesListes = (toutes, noms) => noms.length <= LISTES
  && (toutes.every((ligne) => ligne.every(estUnMotCleSeul)) || noms.every((nom) => /\d/.test(nom) && sansNumero(nom) === sansNumero(noms[0])));

const LIGNES = /<tr>([\s\S]*?)<\/tr>/g;
const CASES = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g;
function tableauEcrit(html) {
  const lues = [...html.matchAll(LIGNES)].map(([, ligne]) => [...ligne.matchAll(CASES)].map(([, contenu]) => contenu.trim()));
  const toutes = lues.map((ligne) => lues[0].map((_, j) => ligne[j] ?? ''));
  const [tete, ...lignes] = toutes;
  // un seul titre pour tout le tableau : ses colonnes ont leur nom en première ligne (les recettes)
  const nomsEnLigne = tete.length > 1 && lignes.length > 1 && tete.every((titre, j) => (texteDe(titre) === '') === (j > 0));
  const noms = (nomsEnLigne ? lignes.shift() : tete).map(nomDe);
  const forme = nomsEnLigne ? 'noms' : lignes.length < 2 ? '' : sontDesListes(toutes, noms) ? 'colonnes' : 'titres';
  const marques = noms.map((nom, j) => `${nom && ` data-label="${nom}"`}${lignes.some((ligne) => texteDe(ligne[j]).length > LONGUE) ? ' data-longue' : ''}`);
  const marque = html.replace(LIENS_EN_ADRESSE, '<a data-adresse ')
    .replace(LIGNES, (ligne) => { let j = 0; return ligne.replace(/<td\b/g, (td) => `${td}${marques[j++] ?? ''}`); });
  const place = lignes.length ? Math.ceil(placeDe(toutes) * 10) / 10 : 0; // sans aucune ligne, rien à mettre en fiches : les titres restent
  return `<div class="tableau-ecrit${forme && ` tableau-ecrit--${forme}`}" style="--place: ${place}rem">${marque}</div>`;
}

/** Le HTML d'une page, ses tableaux écrits prêts pour un cadre étroit. Les autres tableaux du site ont une classe, ou sont dans une page sans texte écrit. */
export const pageAvecTableauxEcrits = (html) => (/class="[^"]*\b(?:prose|chrono-extrait)\b/.test(html)
  ? html.replace(/<table>\s*<thead>\s*<tr>[\s\S]*?<\/table>/g, tableauEcrit) : html);
