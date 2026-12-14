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
  return `<svg ${XMLNS}>
<defs><clipPath id="${id}c"><path d="${ECU}"></path></clipPath>
<radialGradient id="${id}r" cx="30%" cy="22%" r="95%"><stop offset="0" stop-color="#fff" stop-opacity=".38"></stop><stop offset=".45" stop-color="#fff" stop-opacity="0"></stop><stop offset="1" stop-color="#000" stop-opacity=".5"></stop></radialGradient>
<linearGradient id="${id}s" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"></stop><stop offset=".38" stop-color="#fff" stop-opacity="0"></stop></linearGradient>
<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0D8A8"></stop><stop offset=".5" stop-color="#6B5437"></stop><stop offset="1" stop-color="#C9A56C"></stop></linearGradient>
<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF6DC" stop-opacity=".9"></stop><stop offset=".5" stop-color="#FFF6DC" stop-opacity="0"></stop><stop offset="1" stop-color="#000" stop-opacity=".55"></stop></linearGradient>
<filter id="${id}i" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6"></feGaussianBlur></filter>
${RELIEF(`${id}e`)}</defs>
<g clip-path="url(#${id}c)"><rect width="100" height="112" fill="${symbole.champ}"></rect>
<rect width="100" height="112" fill="url(#${id}r)"></rect>
<path d="${ECU}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="13" stroke-linejoin="round" filter="url(#${id}i)" transform="translate(1.2 1.6)"></path>
${calques.map((calque) => `<g filter="url(#${id}e)">${calque}</g>`).join('\n')}
<rect width="100" height="112" fill="url(#${id}s)"></rect></g>
<path d="${ECU}" fill="none" stroke="#0B0807" stroke-width="9" stroke-linejoin="round"></path>
<path d="${ECU}" fill="none" stroke="url(#${id}b)" stroke-width="5" stroke-linejoin="round"></path>
<path d="${ECU}" fill="none" stroke="url(#${id}a)" stroke-width="1.3" stroke-linejoin="round"></path></svg>`;
};

/** Les `n` positions d'un cercle, en pour cent de la boîte (premier en haut, sens horaire), à `rayon` pour cent du centre. */
export const positionsDuCercle = (n, rayon = 43) => Array.from({ length: n }, (_, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return { x: Number((50 + rayon * Math.cos(a)).toFixed(2)), y: Number((50 + rayon * Math.sin(a)).toFixed(2)) };
});

/** Une règle par magie : l'écu simple en image de fond de `.icone--magie-<id>`. `adresse(id)` donne l'adresse du fichier `<id>.svg`. */
export const cssDesEcus = (adresse) => IDS_DES_ECUS.map((id) => `.icone--magie-${id}{background-image:url(${adresse(id)})}`).join('');
