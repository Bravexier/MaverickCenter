// Les écus des quinze magies (maquette F « Braise et blason », validée par le propriétaire le 2026-12-14 ; conception :
// docs/superpowers/specs/2026-12-14-identite-f-design.md, § 4). Un écu émaillé qui porte le symbole de sa magie : son champ et les deux calques du
// symbole viennent de lib/ecus-symboles.mjs (tracés, jamais retapés). Le dessin est de l'illustration, comme le tracé d'un logo : ses émaux ne sont
// pas les couleurs de règle (lib/sort-format.mjs#COULEURS_DES_MAGIES), qui restent dans la palette.
// Deux variantes d'un même écu :
//   - relief : l'effet de la maquette (`ecuLuisant`), reflet de l'émail, filtre de relief sur chaque calque, cercle de bronze à l'arête éclairée ;
//     pour les grands écus (cercle de l'accueil, sceau d'une page de magie) ;
//   - simple : sans filtre ni flou (champ, calques, cerne et cercle de bronze plat), lisible à 16 px ; pour l'icône dans le texte (styles/global/icones.css).
// SVG autonome (xmlns, viewBox 100 × 112), ids internes déterministes préfixés par l'id de la magie : aucun compteur global.
// Pur, sans dépendance navigateur ni Astro ; n'importe que ecus-symboles.mjs.
import { SYMBOLES_DES_MAGIES } from './ecus-symboles.mjs';

/** Le tracé de l'écu, dans un repère de 100 × 112. */
export const ECU = 'M6,6 H94 V56 C94,84 72,100 50,108 C28,100 6,84 6,56 Z';

/** Les ids des magies qui ont un écu, dans l'ordre du module des symboles. */
export const IDS_DES_ECUS = Object.freeze(Object.keys(SYMBOLES_DES_MAGIES));

/** Le filtre de relief de chaque calque : liseré clair en haut à gauche, sombre en bas à droite, ombre portée (id : celui du filtre). */
const RELIEF = (id) => `<filter id="${id}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
<feOffset in="SourceAlpha" dx=".9" dy=".9" result="a"></feOffset><feComposite in="SourceAlpha" in2="a" operator="out" result="b"></feComposite>
<feGaussianBlur in="b" stdDeviation=".3" result="b1"></feGaussianBlur><feComposite in="b1" in2="SourceAlpha" operator="in" result="b2"></feComposite>
<feFlood flood-color="#fff" flood-opacity=".7"></feFlood><feComposite in2="b2" operator="in" result="clair"></feComposite>
<feOffset in="SourceAlpha" dx="-.9" dy="-.9" result="c"></feOffset><feComposite in="SourceAlpha" in2="c" operator="out" result="d"></feComposite>
<feGaussianBlur in="d" stdDeviation=".3" result="d1"></feGaussianBlur><feComposite in="d1" in2="SourceAlpha" operator="in" result="d2"></feComposite>
<feFlood flood-color="#000" flood-opacity=".55"></feFlood><feComposite in2="d2" operator="in" result="sombre"></feComposite>
<feGaussianBlur in="SourceAlpha" stdDeviation=".8" result="o"></feGaussianBlur><feOffset in="o" dx="1.1" dy="1.4" result="o1"></feOffset>
<feFlood flood-color="#000" flood-opacity=".6"></feFlood><feComposite in2="o1" operator="in" result="ombre"></feComposite>
<feMerge><feMergeNode in="ombre"></feMergeNode><feMergeNode in="SourceGraphic"></feMergeNode><feMergeNode in="sombre"></feMergeNode><feMergeNode in="clair"></feMergeNode></feMerge></filter>`;

const XMLNS = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 112" aria-hidden="true"';

/** Le SVG complet de l'écu d'une magie, ou `null` pour un id inconnu. `relief: true` = l'écu luisant de la maquette ; sinon la variante simple. */
export const svgDeLEcu = (idDeLaMagie, { relief = false } = {}) => {
  const symbole = Object.hasOwn(SYMBOLES_DES_MAGIES, idDeLaMagie) ? SYMBOLES_DES_MAGIES[idDeLaMagie] : null;
  if (!symbole) return null;
  const id = `ecu-${idDeLaMagie}`;
  const calques = symbole.calques.map((c) => c.replaceAll('§', id));
  if (!relief) {
    return `<svg ${XMLNS}>
<path d="${ECU}" fill="${symbole.champ}"></path>
${calques.join('\n')}
<path d="${ECU}" fill="none" stroke="#0B0807" stroke-width="9" stroke-linejoin="round"></path>
<path d="${ECU}" fill="none" stroke="#B8935A" stroke-width="5" stroke-linejoin="round"></path></svg>`;
  }
  return ecuLuisant(id, `<rect width="100" height="112" fill="${symbole.champ}"></rect>`, calques.map((calque) => `<g filter="url(#${id}e)">${calque}</g>`).join('\n'));
};

/** L'écu luisant : le champ (`champ`), sa lumière, des traits de partition, puis les figures (chacune pose son relief `#<id>e`), sous le cercle de bronze. */
const ecuLuisant = (id, champ, figures, traits = '') => `<svg ${XMLNS}>
<defs><clipPath id="${id}c"><path d="${ECU}"></path></clipPath>
<radialGradient id="${id}r" cx="30%" cy="22%" r="95%"><stop offset="0" stop-color="#fff" stop-opacity=".38"></stop><stop offset=".45" stop-color="#fff" stop-opacity="0"></stop><stop offset="1" stop-color="#000" stop-opacity=".5"></stop></radialGradient>
<linearGradient id="${id}s" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"></stop><stop offset=".38" stop-color="#fff" stop-opacity="0"></stop></linearGradient>
<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0D8A8"></stop><stop offset=".5" stop-color="#6B5437"></stop><stop offset="1" stop-color="#C9A56C"></stop></linearGradient>
<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF6DC" stop-opacity=".9"></stop><stop offset=".5" stop-color="#FFF6DC" stop-opacity="0"></stop><stop offset="1" stop-color="#000" stop-opacity=".55"></stop></linearGradient>
<filter id="${id}i" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6"></feGaussianBlur></filter>
${RELIEF(`${id}e`)}</defs>
<g clip-path="url(#${id}c)">${champ}
<rect width="100" height="112" fill="url(#${id}r)"></rect>
<path d="${ECU}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="13" stroke-linejoin="round" filter="url(#${id}i)" transform="translate(1.2 1.6)"></path>
${traits}${figures}
<rect width="100" height="112" fill="url(#${id}s)"></rect></g>
<path d="${ECU}" fill="none" stroke="#0B0807" stroke-width="9" stroke-linejoin="round"></path>
<path d="${ECU}" fill="none" stroke="url(#${id}b)" stroke-width="5" stroke-linejoin="round"></path>
<path d="${ECU}" fill="none" stroke="url(#${id}a)" stroke-width="1.3" stroke-linejoin="round"></path></svg>`;

/** Les `n` positions d'un cercle, en pour cent de la boîte (premier en haut, sens horaire), à `rayon` pour cent du centre. */
export const positionsDuCercle = (n, rayon = 43) => Array.from({ length: n }, (_, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return { x: Number((50 + rayon * Math.cos(a)).toFixed(2)), y: Number((50 + rayon * Math.sin(a)).toFixed(2)) };
});

/** Une règle par magie : l'écu simple en image de fond de `.icone--magie-<id>`. `adresse(id)` donne l'adresse du fichier `<id>.svg`. */
export const cssDesEcus = (adresse) => IDS_DES_ECUS.map((id) => `.icone--magie-${id}{background-image:url(${adresse(id)})}`).join('');

// ---------------------------------------------------------------------------------------------------------------------------- écus des objets légendaires
// Un écu par objet (R523, docs/superpowers/specs/2026-12-31-objets-legendaires-design.md §6) : une magie = écu plein, deux = parti, quatre = écartelé, les autres
// nombres = un secteur par magie autour de la figure ; sans magie, la figure sur son champ, ou l'écu neutre. Les symboles sont ceux des magies.

/** Les champs des écus sans magie : par figure, et neutre. */
const CHAMPS_DES_FIGURES = { epee: '#24405e', champignon: '#aeb7c2', baton: '#3a2f26', batons: '#3a2f26', gemme: '#3a2f26' };
const CHAMP_NEUTRE = '#4a3f36';

/** Les deux teintes d'une fiche dont l'objet a une figure, avec ou sans magies (celles de la maquette) : des émaux, comme ceux des écus. */
const TEINTES_DES_FIGURES = {
  epee: ['#9fd3ff', '#e6f4ff'], champignon: ['#a782ff', '#86f09a'], baton: ['#cf6bff', '#ff5a2a'], batons: ['#5fe08a', '#4fe3ea'], gemme: ['#ffab2e', '#ff6be6'],
};
export const cssDesFigures = () => Object.entries(TEINTES_DES_FIGURES).map(([f, [a, b]]) => `.obj-fiche--figure-${f}{--couleur:${a};--couleur-2:${b}}`).join('');

const trait = (d) => `<path d="${d}" fill="none" stroke="#0B0807" stroke-width="3.4"></path><path d="${d}" fill="none" stroke="#B8935A" stroke-width="1.5"></path>`;

/* Les figures : trait noir épais puis couleur, comme les symboles. Bâton, bâtons en sautoir, bâton à sept branches, gemme, champignon, épée. */
const baton = (t, boule) => `<g transform="${t}" stroke-linecap="round" stroke-linejoin="round"><path d="M0 34V-14" stroke="#000" stroke-width="9" fill="none"></path><circle cx="0" cy="-22" r="11" fill="#000"></circle><path d="M0 34V-14" stroke="#e2c48c" stroke-width="5" fill="none"></path><circle cx="0" cy="-22" r="7.6" fill="${boule}" stroke="#e2c48c" stroke-width="2.4"></circle><path d="M-3.4 -25.4a4.6 4.6 0 0 1 3 -1.4" stroke="#fff" stroke-width="1.8" fill="none"></path></g>`;
const RAMURES = 'M0 40V-12M0 18L-13 9M0 18L13 9M0 6L-15 -5M0 6L15 -5M0 28L-10 21M0 28L10 21';
const FIGURES = {
  baton: `<g transform="translate(50 52)" stroke-linecap="round" stroke-linejoin="round"><path d="${RAMURES}M0 -4L0 -12" stroke="#000" stroke-width="8.4" fill="none"></path><circle cx="0" cy="-22" r="13" fill="#000"></circle><path d="${RAMURES}" stroke="#e2c48c" stroke-width="4.2" fill="none"></path><circle cx="0" cy="-22" r="9.4" fill="#0c0a0c" stroke="#e2c48c" stroke-width="2.4"></circle><path d="M-4.4 -26a6 6 0 0 1 4 -2" stroke="#fff" stroke-width="2" fill="none"></path></g>`,
  batons: baton('translate(50 50) rotate(38)', '#fff1b0') + baton('translate(50 50) rotate(-38)', '#fff1b0'),
  gemme: `<g transform="translate(50 51)" stroke-linejoin="round"><path d="M-15 -22H15L27 -7L0 29L-27 -7Z" fill="#fff" stroke="#000" stroke-width="6"></path><path d="M-15 -22H15L27 -7H-27Z" fill="#fff8ea"></path><path d="M-27 -7H27L0 29Z" fill="#e9ddc8"></path><path d="M-10 -7H10L0 29Z" fill="#fffdf7"></path><path d="M-15 -22L-10 -7L0 -22L10 -7L15 -22" fill="none" stroke="#9a8259" stroke-width="1.7"></path><path d="M-27 -7H27M-10 -7L0 29L10 -7" fill="none" stroke="#9a8259" stroke-width="1.7"></path></g>`,
  champignon: `<g transform="translate(50 52)" stroke-linejoin="round" stroke-linecap="round"><path d="M-7 -2C-6 12 -9 22 -12 30H12C9 22 6 12 7 -2Z" fill="#eef2f6" stroke="#000" stroke-width="5"></path><path d="M-31 2C-31 -20 -16 -32 0 -32C16 -32 31 -20 31 2C20 7 -20 7 -31 2Z" fill="#7b4fd0" stroke="#000" stroke-width="5"></path><path d="M-7 4C-6 12 -9 22 -12 30H12C9 22 6 12 7 4Z" fill="#eef2f6"></path><path d="M-3 8C-3 16 -4 22 -6 28M3 8C3 16 4 22 5 28" stroke="#9aa4b0" stroke-width="1.6" fill="none"></path><circle cx="-14" cy="-10" r="4.6" fill="#86f09a"></circle><circle cx="3" cy="-20" r="5.4" fill="#86f09a"></circle><circle cx="17" cy="-7" r="4" fill="#86f09a"></circle><circle cx="1" cy="-4" r="2.7" fill="#86f09a"></circle></g>`,
  epee: `<g transform="translate(50 47)" stroke-linecap="round" stroke-linejoin="round"><path d="M0 -37L7.5 -27V17H-7.5V-27Z" fill="#000" stroke="#000" stroke-width="6"></path><path d="M-20 13Q-10 19 0 18Q10 19 20 13" stroke="#000" stroke-width="11" fill="none"></path><path d="M0 20V35" stroke="#000" stroke-width="11"></path><circle cx="0" cy="40" r="7.4" fill="#000"></circle><path d="M0 -37L-7.5 -27V17H0Z" fill="#f1f6fb"></path><path d="M0 -37L7.5 -27V17H0Z" fill="#a9bdd2"></path><path d="M0 -24V12" stroke="#6f86a0" stroke-width="1.8"></path><path d="M-20 13Q-10 19 0 18Q10 19 20 13" stroke="#dbe4ee" stroke-width="5.4" fill="none"></path><path d="M0 22V34" stroke="#8a6f4a" stroke-width="5.4"></path><circle cx="0" cy="40" r="4.4" fill="#dbe4ee"></circle></g>`,
};

/** L'écu d'un objet : `magies` (les clés des magies, dans l'ordre de ses écus ; une clé sans symbole est ignorée), `figure` (son dessin propre, ou null). */
export const svgDeLEcuDObjet = ({ magies = [], figure = null } = {}, { relief = false } = {}) => {
  const cles = magies.filter((c) => Object.hasOwn(SYMBOLES_DES_MAGIES, c));
  const id = 'ecu-objet';
  const champDe = (c) => SYMBOLES_DES_MAGIES[c].champ;
  const fond = (x, y, l, h, couleur) => `<rect x="${x}" y="${y}" width="${l}" height="${h}" fill="${couleur}"></rect>`;
  const calques = (c, suffixe) => SYMBOLES_DES_MAGIES[c].calques.map((calque) => calque.replaceAll('§', `${id}${suffixe}`));
  const poses = (liste) => (relief ? liste.map((c) => `<g filter="url(#${id}e)">${c}</g>`).join('') : liste.join(''));
  const symbole = (c, x, y, echelle, n) => `<g transform="translate(${x} ${y}) scale(${echelle}) translate(-50 -49.5)">${poses(calques(c, n))}</g>`;
  let champ;
  let figures = '';
  let traits = '';
  if (cles.length === 1) {
    champ = fond(0, 0, 100, 112, champDe(cles[0]));
    figures = poses(calques(cles[0], 0));
  } else if (cles.length === 2) {
    const [a, b] = cles;
    champ = fond(0, 0, 50, 112, champDe(a)) + fond(50, 0, 50, 112, champDe(b));
    figures = symbole(a, 29.5, 48, 0.46, 0) + symbole(b, 70.5, 48, 0.46, 1);
    traits = trait('M50 0V112');
  } else if (cles.length === 4) {
    const [a, b, c, d] = cles;
    champ = fond(0, 0, 50, 54, champDe(a)) + fond(50, 0, 50, 54, champDe(b)) + fond(0, 54, 50, 60, champDe(c)) + fond(50, 54, 50, 60, champDe(d));
    figures = symbole(a, 29.5, 31, 0.42, 0) + symbole(b, 70.5, 31, 0.42, 1) + symbole(c, 32.5, 71, 0.39, 2) + symbole(d, 67.5, 71, 0.39, 3);
    traits = trait('M50 0V112') + trait('M0 54H100');
  } else {
    if (cles.length) {
      const pas = (2 * Math.PI) / cles.length;
      const point = (a) => `${(50 + 110 * Math.cos(a)).toFixed(2)} ${(52 + 110 * Math.sin(a)).toFixed(2)}`;
      const debut = -Math.PI / 2;
      champ = cles.map((c, i) => `<path d="M50 52L${point(debut + i * pas)}L${point(debut + (i + 0.5) * pas)}L${point(debut + (i + 1) * pas)}Z" fill="${champDe(c)}"></path>`).join('');
      traits = cles.map((_, i) => `<path d="M50 52L${point(debut + i * pas)}" stroke="#0B0807" stroke-width="1.6" stroke-opacity=".75"></path>`).join('');
    } else champ = fond(0, 0, 100, 112, CHAMPS_DES_FIGURES[figure] ?? CHAMP_NEUTRE);
    const dessin = Object.hasOwn(FIGURES, figure ?? '') ? FIGURES[figure] : '';
    figures = dessin && relief ? `<g filter="url(#${id}e)">${dessin}</g>` : dessin;
  }
  if (relief) return ecuLuisant(id, champ, figures, traits);
  return `<svg ${XMLNS}>
<defs><clipPath id="${id}c"><path d="${ECU}"></path></clipPath></defs>
<g clip-path="url(#${id}c)">${champ}${traits}${figures}</g>
<path d="${ECU}" fill="none" stroke="#0B0807" stroke-width="9" stroke-linejoin="round"></path>
<path d="${ECU}" fill="none" stroke="#B8935A" stroke-width="5" stroke-linejoin="round"></path></svg>`;
};

/** Le nom de fichier de l'écu d'un objet (pages/ecus/) : `objet-<slug de la page>`. */
export const fichierDeLEcuDObjet = (pageId, { relief = false } = {}) => `objet-${String(pageId).slice(String(pageId).indexOf('/') + 1)}${relief ? '-relief' : ''}.svg`;
/** L'écu d'un bloc qui cite plusieurs magies : un fichier par bloc. */
export const fichierDeLEcuDeBloc = (pageId, rang, { relief = false } = {}) => fichierDeLEcuDObjet(`${pageId}-bloc-${rang}`, { relief });
