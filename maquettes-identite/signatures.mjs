// La signature de chaque identité : ce qui lui est propre et ne se réduit pas à des jetons.
// `hero` : le visuel de l'accueil, toujours construit sur les quinze magies du jeu ; `sceau` : l'emblème d'une page colorée.

import { readFileSync } from 'node:fs';

const PLOMB = '#12141D';
const p = (r, a, c = 220) => `${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`;

// ---------- A. Vitrail : la rosace des quinze magies ----------
function rosace(magies) {
  const n = magies.length; const pas = (2 * Math.PI) / n; const r1 = 58; const r2 = 140;
  const corde = (r2 * Math.sin(pas / 2)).toFixed(1);
  const petales = magies.map((m, i) => {
    const a0 = -Math.PI / 2 + i * pas; const a1 = a0 + pas;
    return `<path d="M${p(r1, a0)} L${p(r2, a0)} A${corde},${corde} 0 0 1 ${p(r2, a1)} L${p(r1, a1)} A${r1},${r1} 0 0 0 ${p(r1, a0)} Z" fill="${m.c}"><title>${m.nom}</title></path>`;
  }).join('');
  const JOYAUX = ['#F2A900', '#C8102E', '#1B3FB5'];
  const ecoincons = magies.map((_, i) => `<circle cx="${p(183, -Math.PI / 2 + i * pas).split(',')[0]}" cy="${p(183, -Math.PI / 2 + i * pas).split(',')[1]}" r="8" fill="${JOYAUX[i % 3]}"></circle>`).join('');
  const m = 2 * n; const pas2 = (2 * Math.PI) / m;
  const couronne = Array.from({ length: m }, (_, i) => {
    const a0 = -Math.PI / 2 + i * pas2; const a1 = a0 + pas2;
    return `<path d="M${p(195, a0)} A195,195 0 0 1 ${p(195, a1)} L${p(210, a1)} A210,210 0 0 0 ${p(210, a0)} Z" fill="${i % 2 ? '#F6E7B0' : '#1B3FB5'}"></path>`;
  }).join('');
  const coeur = Array.from({ length: 8 }, (_, i) => `<path d="M220,220 L${p(46, (i * Math.PI) / 4 - 0.28)} L${p(54, (i * Math.PI) / 4)} L${p(46, (i * Math.PI) / 4 + 0.28)} Z" fill="${i % 2 ? '#F2A900' : '#C8102E'}"></path>`).join('');
  return `<svg class="rosace" viewBox="0 0 440 440" role="img" aria-label="Rosace des quinze magies">
<circle cx="220" cy="220" r="214" fill="#39405E" stroke="${PLOMB}" stroke-width="6"></circle>
<g stroke="${PLOMB}" stroke-width="3.5" stroke-linejoin="round">${couronne}${petales}${ecoincons}
<circle cx="220" cy="220" r="58" fill="#FBFCFE"></circle>${coeur}<circle cx="220" cy="220" r="17" fill="#1B3FB5"></circle></g>
</svg>`;
}
const gemme = () => `<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="${PLOMB}" stroke-width="4" stroke-linejoin="round">
<polygon points="50,4 96,50 50,96 4,50" style="fill:var(--c)"></polygon>
<polygon points="50,4 50,30 27,50 4,50" fill="#fff" fill-opacity=".38"></polygon>
<polygon points="96,50 73,50 50,70 50,96" fill="#000" fill-opacity=".22"></polygon>
<polygon points="50,30 73,50 50,70 27,50" fill="#fff" fill-opacity=".16"></polygon></g></svg>`;

// ---------- B. Heures noires : la miniature et la frise des quinze médaillons ----------
const miniature = () => `<div class="miniature"><img src="__LOGO__" alt="" width="319" height="320"></div>`;
const frise = (magies) => `<section class="bloc"><h2 class="t2">Les quinze magies</h2><ul class="frise">${magies.map((m) => `<li class="${m.cls}"><a href="#"><i class="medaillon"></i><span>${m.nom}</span></a></li>`).join('')}</ul></section>`;

// ---------- C. Blason : l'armorial des quinze magies ----------
const ECU = 'M6,6 H94 V56 C94,84 72,100 50,108 C28,100 6,84 6,56 Z';
const MEUBLES = [
  '', // plain
  '<rect x="50" y="0" width="50" height="112"></rect>', // parti
  '<polygon points="0,84 50,40 100,84 100,104 50,60 0,104"></polygon>', // chevron
  '<rect x="0" y="56" width="100" height="56"></rect>', // coupé
  '<rect x="37" y="0" width="26" height="112"></rect>', // pal
  '<polygon points="0,0 100,0 100,112"></polygon>', // tranché
  '<rect x="0" y="42" width="100" height="24"></rect>', // fasce
  '<path d="M39,0h22v38h39v22h-39v52h-22v-52h-39v-22h39z"></path>', // croix
  '<rect x="0" y="0" width="100" height="36"></rect>', // chef
  '<polygon points="0,0 22,0 100,88 100,112 82,112 0,22"></polygon>', // bande
  '<rect x="50" y="0" width="50" height="56"></rect><rect x="0" y="56" width="50" height="56"></rect>', // écartelé
  '<polygon points="50,20 80,56 50,94 20,56"></polygon>', // losange
  '<polygon points="0,0 20,0 50,40 80,0 100,0 100,18 64,56 100,96 100,112 84,112 50,72 16,112 0,112 0,96 36,56 0,18"></polygon>', // sautoir
  '<polygon points="0,0 100,0 0,112"></polygon>', // taillé
  '<rect x="0" y="0" width="100" height="36"></rect><rect x="37" y="0" width="26" height="112"></rect>', // chef-pal
];
const ecu = (m, i = 2) => `<svg viewBox="0 0 100 112" aria-hidden="true">
<rect x="0" y="0" width="100" height="112" fill="${m.c}"></rect>
<g fill="${m.ct === '#ffffff' ? '#FFFFFF' : '#15161C'}">${MEUBLES[i % MEUBLES.length]}</g>
<path d="M-2,-2 H102 V114 H-2 Z ${ECU}" fill-rule="evenodd" style="fill:var(--ecu-fond,var(--fond))"></path>
<path d="${ECU}" fill="none" stroke-width="5" stroke-linejoin="round" style="stroke:var(--ecu-trait,#15161C)"></path></svg>`;
const armorial = (magies) => `<ul class="armorial" aria-label="Armorial des quinze magies">${magies.map((m, i) => `<li><a href="#">${ecu(m, i)}<span>${m.nom}</span></a></li>`).join('')}</ul>`;

// ---------- D. Braise et givre : le cercle des quinze orbes ----------
const cercle = (magies) => `<div class="cercle" role="img" aria-label="Le cercle des quinze magies"><div class="cercle__anneau"></div><img class="cercle__logo" src="__LOGO__" alt="" width="319" height="320">${magies.map((m, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / magies.length;
  return `<i class="orbe ${m.cls}" style="left:${(50 + 43 * Math.cos(a)).toFixed(2)}%;top:${(50 + 43 * Math.sin(a)).toFixed(2)}%" title="${m.nom}"></i>`;
}).join('')}</div>`;

// ---------- F. Braise et blason : les écus de C dans la lumière de D, posés en cercle autour du logo ----------
// Un écu émaillé qui porte la vraie icône de la magie : son champ et les calques de son symbole viennent de icones/icones.json, tracé par
// icones/tracer.py depuis les images du propriétaire. Le relief (« qu'on ait pour toutes l'effet relief ») : chaque calque passe par le même
// filtre — un liseré clair en haut à gauche, un liseré sombre en bas à droite, une ombre portée — sous la lumière du reflet de l'émail.
// Le cercle de bronze a son arête, et son ombre tombe sur l'émail. Rien autour : la lueur vient du CSS.
const ICONES = JSON.parse(readFileSync(new URL('./icones/icones.json', import.meta.url), 'utf8'));
const RELIEF = (id) => `<filter id="${id}e" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
<feOffset in="SourceAlpha" dx=".9" dy=".9" result="a"></feOffset><feComposite in="SourceAlpha" in2="a" operator="out" result="b"></feComposite>
<feGaussianBlur in="b" stdDeviation=".3" result="b1"></feGaussianBlur><feComposite in="b1" in2="SourceAlpha" operator="in" result="b2"></feComposite>
<feFlood flood-color="#fff" flood-opacity=".7"></feFlood><feComposite in2="b2" operator="in" result="clair"></feComposite>
<feOffset in="SourceAlpha" dx="-.9" dy="-.9" result="c"></feOffset><feComposite in="SourceAlpha" in2="c" operator="out" result="d"></feComposite>
<feGaussianBlur in="d" stdDeviation=".3" result="d1"></feGaussianBlur><feComposite in="d1" in2="SourceAlpha" operator="in" result="d2"></feComposite>
<feFlood flood-color="#000" flood-opacity=".55"></feFlood><feComposite in2="d2" operator="in" result="sombre"></feComposite>
<feGaussianBlur in="SourceAlpha" stdDeviation=".8" result="o"></feGaussianBlur><feOffset in="o" dx="1.1" dy="1.4" result="o1"></feOffset>
<feFlood flood-color="#000" flood-opacity=".6"></feFlood><feComposite in2="o1" operator="in" result="ombre"></feComposite>
<feMerge><feMergeNode in="ombre"></feMergeNode><feMergeNode in="SourceGraphic"></feMergeNode><feMergeNode in="sombre"></feMergeNode><feMergeNode in="clair"></feMergeNode></feMerge></filter>`;
let rang = 0;
const ecuLuisant = (m) => {
  const id = `ecu${++rang}`;
  const icone = ICONES[m.cls.replace(/^c-m-/, '')];
  return `<svg class="ecu" viewBox="0 0 100 112" aria-hidden="true">
<defs><clipPath id="${id}c"><path d="${ECU}"></path></clipPath>
<radialGradient id="${id}r" cx="30%" cy="22%" r="95%"><stop offset="0" stop-color="#fff" stop-opacity=".38"></stop><stop offset=".45" stop-color="#fff" stop-opacity="0"></stop><stop offset="1" stop-color="#000" stop-opacity=".5"></stop></radialGradient>
<linearGradient id="${id}s" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"></stop><stop offset=".38" stop-color="#fff" stop-opacity="0"></stop></linearGradient>
<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0D8A8"></stop><stop offset=".5" stop-color="#6B5437"></stop><stop offset="1" stop-color="#C9A56C"></stop></linearGradient>
<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF6DC" stop-opacity=".9"></stop><stop offset=".5" stop-color="#FFF6DC" stop-opacity="0"></stop><stop offset="1" stop-color="#000" stop-opacity=".55"></stop></linearGradient>
<filter id="${id}i" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6"></feGaussianBlur></filter>
${RELIEF(id)}</defs>
<g clip-path="url(#${id}c)"><rect width="100" height="112" fill="${icone?.champ ?? m.c}"></rect>
<rect width="100" height="112" fill="url(#${id}r)"></rect>
<path d="${ECU}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="13" stroke-linejoin="round" filter="url(#${id}i)" transform="translate(1.2 1.6)"></path>
${(icone?.calques ?? []).map((calque) => `<g filter="url(#${id}e)">${calque.replaceAll('§', id)}</g>`).join('\n')}
<rect width="100" height="112" fill="url(#${id}s)"></rect></g>
<path d="${ECU}" fill="none" stroke="#0B0807" stroke-width="9" stroke-linejoin="round"></path>
<path d="${ECU}" fill="none" stroke="url(#${id}b)" stroke-width="5" stroke-linejoin="round"></path>
<path d="${ECU}" fill="none" stroke="url(#${id}a)" stroke-width="1.3" stroke-linejoin="round"></path></svg>`;
};
const cercleDesEcus = (magies) => `<div class="cercle" role="img" aria-label="Le cercle des quinze magies"><div class="cercle__anneau"></div><img class="cercle__logo" src="__LOGO__" alt="" width="319" height="320">${magies.map((m, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / magies.length;
  return `<i class="ecu-pose ${m.cls}" style="left:${(50 + 43 * Math.cos(a)).toFixed(2)}%;top:${(50 + 43 * Math.sin(a)).toFixed(2)}%" title="${m.nom}">${ecuLuisant(m)}</i>`;
}).join('')}</div>`;

const fontes = (familles) => `https://fonts.googleapis.com/css2?${familles.map((f) => `family=${f}`).join('&')}&display=swap`;
const FONTES_BLASON = fontes(['Rozha+One', 'Schibsted+Grotesk:ital,wght@0,400..800;1,400']);
const FONTES_BRAISE = fontes(['Marcellus', 'Proza+Libre:ital,wght@0,400;0,500;0,600;0,700;1,400']);

// `base` : l'identité dont celle-ci reprend le kit et les polices ; son propre kit ne porte alors que ce qui change.
export { ecuLuisant };
export const IDENTITES = [
  {
    id: 'vitrail', lettre: 'A', nom: 'Vitrail', fichier: 'Vitrail',
    fontes: fontes(['Grenze+Gotisch:wght@500..900', 'Alegreya+Sans:ital,wght@0,400;0,500;0,700;0,800;1,400']),
    polices: 'Titres en Grenze Gotisch, texte en Alegreya Sans.',
    couleurs: [['Pierre', '#E9ECF2'], ['Verre clair', '#FBFCFE'], ['Plomb', '#161927'], ['Cobalt', '#1B3FB5'], ['Rubis', '#C8102E'], ['Ambre', '#F2A900'], ['Émeraude', '#0B7A55'], ['Améthyste', '#6B35A8']],
    hero: rosace, sceau: gemme,
  },
  {
    id: 'heures', lettre: 'B', nom: 'Heures noires', fichier: 'Heures',
    fontes: fontes(['Fondamento:ital@0;1', 'EB+Garamond:ital,wght@0,400..700;1,400..600']),
    polices: 'Titres en Fondamento, texte en EB Garamond.',
    couleurs: [['Vélin noir', '#0F1018'], ['Page', '#161824'], ['Encre d’argent', '#EAE5D8'], ['Feuille d’or', '#D9A441'], ['Or pâle', '#F1D58A'], ['Vermillon', '#E8553A'], ['Lapis', '#23408F'], ['Lien', '#A9C0FF']],
    hero: miniature, apresHero: frise, sceau: () => '<i class="medaillon medaillon--grand"></i>',
  },
  {
    id: 'blason', lettre: 'C', nom: 'Blason', fichier: 'Blason',
    fontes: FONTES_BLASON,
    polices: 'Titres en Rozha One, texte en Schibsted Grotesk.',
    couleurs: [['Argent', '#F3F4F7'], ['Sable', '#15161C'], ['Gueules', '#C1272D'], ['Azur', '#1D4E9E'], ['Sinople', '#1E7B4C'], ['Pourpre', '#6E3A8E'], ['Or', '#E7B416'], ['Blanc', '#FFFFFF']],
    hero: armorial, sceau: (m) => ecu(m, 2),
  },
  {
    id: 'braise', lettre: 'D', nom: 'Braise et givre', fichier: 'Braise',
    fontes: FONTES_BRAISE,
    polices: 'Titres en Marcellus, texte en Proza Libre.',
    couleurs: [['Roche', '#120E0C'], ['Panneau', '#1D1613'], ['Ivoire', '#F2E8DB'], ['Braise', '#FF7A1A'], ['Givre', '#35D0C5'], ['Bronze', '#B8935A'], ['Cendre', '#B9A894'], ['Tison', '#C8430E']],
    hero: cercle, sceau: () => '<i class="orbe orbe--grand"></i>',
  },
  // Deuxième tour (2026-12-14), d'après l'avis du chef : « Blason […] en sombre », et ses deux favorites D et C réunies.
  {
    id: 'nuit', base: 'blason', lettre: 'E', nom: 'Blason de nuit', fichier: 'Nuit',
    fontes: FONTES_BLASON,
    polices: 'Titres en Rozha One, texte en Schibsted Grotesk, comme C.',
    couleurs: [['Sable', '#111219'], ['Panneau', '#1A1C26'], ['Argent', '#F1F2F6'], ['Gueules', '#C1272D'], ['Azur', '#1D4E9E'], ['Sinople', '#1E7B4C'], ['Pourpre', '#6E3A8E'], ['Or', '#E7B416']],
    hero: armorial, sceau: (m) => ecu(m, 2),
  },
  {
    id: 'ecus', base: 'braise', lettre: 'F', nom: 'Braise et blason', fichier: 'Ecus',
    fontes: FONTES_BRAISE,
    polices: 'Titres en Marcellus, texte en Proza Libre, comme D.',
    couleurs: [['Roche', '#120E0C'], ['Panneau', '#1D1613'], ['Ivoire', '#F2E8DB'], ['Braise', '#FF7A1A'], ['Givre', '#35D0C5'], ['Bronze', '#B8935A'], ['Cendre', '#B9A894'], ['Tison', '#C8430E'],
      ['Gueules', '#94281F'], ['Azur', '#1E4A8C'], ['Sinople', '#1C6340'], ['Pourpre', '#5E3282'], ['Or', '#D2A032']],
    hero: cercleDesEcus, sceau: (m) => ecuLuisant(m),
  },
];
