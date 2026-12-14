// Symboles des magies, redessinés de zéro en formes géométriques (cercles, arcs, courbes), d'après les descriptions du propriétaire
// (2026-12-14, huit tours de remarques). Plus aucun tracé automatique des images d'origine : chaque forme est écrite ici à la main.
//
//   node icones/symboles.mjs     écrit icones/icones.json, lu par signatures.mjs
//
// Un symbole est une liste d'éléments, dans un repère centré (0, 0), d'environ ±28 :
//   { d, f }         une forme pleine de couleur f, cernée de noir
//   { d, s, w }      un trait de couleur s et d'épaisseur w, cerné de noir (bouts ronds)
//   { ..., nu: 1 }   un détail posé sur le dessin, sans cerne (orbite, reflet, facette)
//   { ..., t }       une transformation SVG de l'élément (une larme tournée autour de l'œil)
// Le dessin est posé au centre de l'écu, agrandi de 1,2 (`echelle`, avec au besoin un décalage vertical `dy`) pour tenir la même place que le Potentiel.
// Deux calques par écu, comme pour le Potentiel Illimité : le cerne noir dessous, la couleur dessus ; signatures.mjs donne à chacun son relief.
// Le Potentiel Illimité n'est pas touché (« il est nickel ») : ses mesures sur le logo sont reprises telles quelles.
import { writeFileSync } from 'node:fs';

const CERNE = 1.5;   // ce que le noir déborde de chaque côté, comme pour le Potentiel
const n = (x) => String(Math.round(x * 100) / 100);
const pts = (liste) => liste.map(([x, y], i) => (i ? 'L' : 'M') + n(x) + ' ' + n(y)).join('');
const cercle = (cx, cy, r) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
const losange = (cx, cy, rx, ry = rx) => pts([[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]]) + 'Z';
// Une goutte, pointe en haut : (cx, cy) le centre de son ventre rond de rayon r, h la hauteur de la pointe au-dessus du centre.
const goutte = (cx, cy, r, h) => `M${n(cx)} ${n(cy - h)}C${n(cx + r * 0.35)} ${n(cy - h * 0.55)} ${n(cx + r)} ${n(cy - r * 0.75)} ${n(cx + r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 1 ${n(cx - r)} ${n(cy)}C${n(cx - r)} ${n(cy - r * 0.75)} ${n(cx - r * 0.35)} ${n(cy - h * 0.55)} ${n(cx)} ${n(cy - h)}Z`;
const polaire = (r, degres, cx = 0, cy = 0) => [cx + r * Math.cos(degres * Math.PI / 180), cy + r * Math.sin(degres * Math.PI / 180)];
const P = (r, degres, cx, cy) => polaire(r, degres, cx, cy).map(n).join(' ');
// Un cil : un triangle qui part du rayon r0 (base de largeur l) et finit en pointe au rayon r1, autour de (cx, cy).
const rayon = (cx, cy, degres, r0, r1, l) => pts([polaire(r1, degres, cx, cy), polaire(r0, degres - Math.atan2(l / 2, r0) * 180 / Math.PI, cx, cy), polaire(r0, degres + Math.atan2(l / 2, r0) * 180 / Math.PI, cx, cy)]) + 'Z';
// L'œil du Vide (un anneau, un point au centre, pas d'iris), repris pour l'Arcane et la Corruption.
const oeil = (cx, cy, couleur, r = 6.6) => [{ d: cercle(cx, cy, r), s: couleur, w: 2.4 }, { d: cercle(cx, cy, 2.1), f: couleur }];

// Espace-Temps : l'étoile à six branches de l'image d'origine (deux triangles, l'un pointe en haut, l'autre pointe en bas), grise,
// dont le centre seul est déformé en spirale : chaque point du contour tourne autour du centre, d'autant plus qu'il en est près ;
// le bout des six branches reste droit.
const CREUX = 10.5, TORSION = 80, DROIT = 20;   // au-delà du rayon DROIT, le bout des branches reste droit
const etoile = (() => {
  const coins = Array.from({ length: 13 }, (_, k) => polaire(k % 2 ? CREUX : 29, 30 * k - 90)), contour = [];
  for (let k = 0; k < 12; k++) {
    for (let i = 0; i < 24; i++) {
      const x = coins[k][0] + (coins[k + 1][0] - coins[k][0]) * i / 24, y = coins[k][1] + (coins[k + 1][1] - coins[k][1]) * i / 24;
      const r = Math.hypot(x, y);
      const u = Math.min(1, Math.max(0, (r - CREUX) / (DROIT - CREUX))), reste = 1 - u * u * (3 - 2 * u);
      contour.push(polaire(r, Math.atan2(y, x) * 180 / Math.PI - TORSION * reste));
    }
  }
  return pts(contour) + 'Z';
})();

// Nécromancie : une âme courbée sur le cercle, à la silhouette de squelette : un crâne vu de profil (une orbite, la mâchoire ouverte) et une échine effilée barrée de côtes.
// Les deux âmes se font face de part et d'autre du cercle et se pourchassent, comme un ouroboros.
const ame = (depart) => {
  const R = 18, L = 5.8, tours = 138;
  const dehors = [], dedans = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, l = L * Math.pow(1 - t, 0.75);
    dehors.push(polaire(R + l, depart - t * tours));
    dedans.push(polaire(R - l, depart - t * tours));
  }
  // Le crâne, vu de profil : x vers l'avant (dans le sens de la course), y vers l'extérieur du cercle (le dessus du crâne).
  const rad = (depart * Math.PI) / 180, [cx, cy] = polaire(R, depart);
  const pose = ([x, y]) => [cx - x * Math.sin(rad) + y * Math.cos(rad), cy + x * Math.cos(rad) + y * Math.sin(rad)];
  const voute = [];
  for (let a = 8; a <= 90; a += 8.2) voute.push([L * Math.cos((a * Math.PI) / 180) + 0.6, L * Math.sin((a * Math.PI) / 180)]);
  // du bord intérieur au bord extérieur : la mâchoire du bas, la gueule ouverte, la mâchoire du haut, puis la voûte du crâne
  const avant = [[0, -L], [3.2, -6], [6.4, -5.9], [7.2, -4.6], [5.2, -3.6], [1.6, -1.9], [5.6, -1.3], [8, -1.1], [8.3, 0.4], [7.4, 1.6], ...voute].map(pose);
  const cotes = [0.2, 0.31, 0.42, 0.53, 0.64].map((t) => {
    const l = L * Math.pow(1 - t, 0.75) * 0.72;
    return `M${P(R + l, depart - t * tours)}L${P(R - l, depart - t * tours)}`;
  }).join('');
  const orbites = cercle(...pose([2.4, 2.3]), 1.7);
  return { corps: pts([...avant, ...dehors.slice(1), ...dedans.reverse().slice(1)]) + 'Z', cotes, orbites };
};
// Le cercle est resserré en largeur et retourné : l'âme claire tient le côté gauche, tête en bas ; la sombre le côté droit, tête en haut.
const CYCLE = 'scale(-0.85 1)', vie = ame(75), mort = ame(-105);

// Ombre : une nappe de brouillard à une seule ondulation.
const nappe = (y) => `M-25 ${n(y + 3)}C-10 ${n(y - 10)} 8 ${n(y + 10)} 25 ${n(y - 3)}`;

// Lumière : un rai du soleil, détaché du disque, droit dans l'axe et ondulé comme une vaguelette ; le même pour les huit.
const RAI = 'M0 -12C3.4 -15.4 -3.4 -19.1 0 -22.5';

// Feu : une étincelle, toute petite étoile à quatre branches.
const ETINCELLE = 'M0 -4.6Q0.8 -0.8 4.6 0Q0.8 0.8 0 4.6Q-0.8 0.8 -4.6 0Q-0.8 -0.8 0 -4.6Z';
const VENT = '#5cff70', BLANC = '#ffffff', ARGENT = '#a8adb5', SANG = '#e3131b';
const SYMBOLES = {
  // Une goutte de sang tassée vers le bas, aux épaules creusées, tenue entre deux traits de sa couleur : ils épousent son ventre,
  // se resserrent au col puis repartent vers les coins ; ils s'arrêtent à la hauteur du bas de la goutte.
  sang: { champ: '#7a0505', elements: [
    { d: 'M-15.9 22A20.5 20.5 0 0 1 -20.5 9C-20.5 -2 -9.5 -8 -9.5 -15C-9.5 -20 -15 -24 -22 -25', s: SANG, w: 3.2 },
    { d: 'M15.9 22A20.5 20.5 0 0 0 20.5 9C20.5 -2 9.5 -8 9.5 -15C9.5 -20 15 -24 22 -25', s: SANG, w: 3.2 },
    { d: 'M0 -17C0.7 -5 11.3 0.5 11.3 9.5A11.3 11.3 0 1 1 -11.3 9.5C-11.3 0.5 -0.7 -5 0 -17Z', f: SANG },
    { d: 'M-6 9.5a6.4 6.4 0 0 0 3.6 5.7', s: '#ffb3ad', w: 2.1, nu: 1 },
  ] },
  // Une sphère qui irradie vers le haut : un œil et cinq triangles, celui du milieu bien plus grand.
  arcane: { champ: ARGENT, echelle: 1.38, dy: 3.5, elements: [
    ...[[-90, 41], [-55, 27], [-125, 27], [-20, 20], [-160, 20]].map(([a, r]) => ({ d: rayon(0, 14, a, 10.5, r, 6.4), f: BLANC })),
    ...oeil(0, 14, BLANC),
  ] },
  // L'opposée : un œil à trois larmes. Chacune s'étire en fil depuis l'œil, se courbe vers le bas et pend en goutte, la plus grosse au centre.
  corruption: { champ: '#000000', cerne: '#4b4e57', echelle: 1.42, dy: -3.5, elements: [
    { d: 'M0 -6V9M5.4 -8Q13 -5 14 4M-5.4 -8Q-13 -5 -14 4', s: ARGENT, w: 1.5 },
    { d: goutte(0, 21, 5.6, 14), f: ARGENT },
    { d: goutte(14, 12.5, 4.4, 10.5), f: ARGENT }, { d: goutte(-14, 12.5, 4.4, 10.5), f: ARGENT },
    ...oeil(0, -14, ARGENT),
  ] },
  // L'étoile à six branches de l'image d'origine, grise, le centre déformé en spirale, le bout des branches droit.
  'espace-temps': { champ: '#fb00ff', elements: [
    { d: etoile, f: '#6d7079' },
  ] },
  // Un œil au-dessus, un œil en dessous, la marque au centre (le dessin d'origine, remis au net) ; marque et triangles en blanc
  // cerné de noir, comme le Potentiel, intérieurs remplis.
  vide: { champ: '#ffffff', cerne: '#000000', trait: '#8b8e99', echelle: 1.3, elements: [
    { d: cercle(0, -16, 6.2), s: 1, w: 0.4 }, { d: cercle(0, 16, 6.2), s: 1, w: 0.4 },
    { d: cercle(0, -16, 2), f: '#000000', nu: 1 }, { d: cercle(0, 16, 2), f: '#000000', nu: 1 },
    { d: 'M-12.5 -19Q-11 -4.5 0 -4.5Q11 -4.5 12.5 -19L14 -19V-16Q14 -11.5 11 -7.5L6.6 -2.2Q4.8 0 6.6 2.2L11 7.5Q14 11.5 14 16V19L12.5 19Q11 4.5 0 4.5Q-11 4.5 -12.5 19L-14 19V16Q-14 11.5 -11 7.5L-6.6 2.2Q-4.8 0 -6.6 -2.2L-11 -7.5Q-14 -11.5 -14 -16V-19Z', f: BLANC, nu: 1 },
    { d: 'M-12.5 -19Q-11 -4.5 0 -4.5Q11 -4.5 12.5 -19', s: BLANC, w: 2.2 },
    { d: 'M-12.5 19Q-11 4.5 0 4.5Q11 4.5 12.5 19', s: BLANC, w: 2.2 },
    { d: 'M-14 -21V-16Q-14 -11.5 -11 -7.5L-6.6 -2.2Q-4.8 0 -6.6 2.2L-11 7.5Q-14 11.5 -14 16V21', s: BLANC, w: 2.2 },
    { d: 'M14 -21V-16Q14 -11.5 11 -7.5L6.6 -2.2Q4.8 0 6.6 2.2L11 7.5Q14 11.5 14 16V21', s: BLANC, w: 2.2 },
    { d: 'M-22 -11V11Q-18.5 2.5 -12 0Q-18.5 -2.5 -22 -11Z', f: BLANC }, { d: 'M-22 -11V11Q-18.5 2.5 -12 0Q-18.5 -2.5 -22 -11Z', s: BLANC, w: 2.2 },
    { d: 'M22 -11V11Q18.5 2.5 12 0Q18.5 -2.5 22 -11Z', f: BLANC }, { d: 'M22 -11V11Q18.5 2.5 12 0Q18.5 -2.5 22 -11Z', s: BLANC, w: 2.2 },
  ] },
  // Deux âmes à la silhouette de squelette, côte à côte et courbées en cercle, l'une pourchassant l'autre : la claire (vie) tête en bas,
  // la sombre (mort) tête en haut.
  necromancie: { champ: '#096a09', elements: [
    { d: vie.corps, f: '#e6ffe0', t: CYCLE }, { d: mort.corps, f: '#10281a', t: CYCLE },
    { d: vie.cotes, s: '#0b4a0b', w: 1.1, nu: 1, t: CYCLE }, { d: vie.orbites, f: '#0b4a0b', nu: 1, t: CYCLE },
    { d: mort.cotes, s: '#8fd98a', w: 1.1, nu: 1, t: CYCLE }, { d: mort.orbites, f: '#8fd98a', nu: 1, t: CYCLE },
  ] },
  // Une simple flamme rouge et deux étincelles, toutes petites étoiles à quatre branches.
  feu: { champ: '#ff0000', elements: [
    { d: 'M1 -28C5 -17 17 -9 17 7C17 18 9 26 0 26C-9 26 -17 19 -17 8C-17 0 -13 -5 -10 -10C-9 -5 -7 -2 -4 -1C-6 -10 -3 -20 1 -28Z', f: '#c1121a' },
    { d: 'M1 -4C5 2 9 8 8 14C7 19 4 22 0 22C-4 22 -8 19 -8 14C-8 10 -6 7 -4 5C-3 7 -2 8 0 8C-1 4 0 0 1 -4Z', f: '#ff6a2a', nu: 1 },
    { d: ETINCELLE, f: '#c1121a', t: 'translate(-21.5 -14)' },
    { d: ETINCELLE, f: '#c1121a', t: 'translate(22.5 -4)' },
  ] },
  // Trois gouttes d'eau.
  eau: { champ: '#0000ff', echelle: 1.42, elements: [
    { d: goutte(0, 10, 11.5, 27), f: '#58b8ff' },
    { d: goutte(-18, -8, 6.5, 15.5), f: '#58b8ff' },
    { d: goutte(18, -8, 6.5, 15.5), f: '#58b8ff' },
    { d: 'M-6 10a6.4 6.4 0 0 0 3.6 5.7', s: BLANC, w: 2.1, nu: 1 },
    { d: 'M-21.4 -8a3.6 3.6 0 0 0 2 3.2', s: BLANC, w: 1.5, nu: 1 },
    { d: 'M14.6 -8a3.6 3.6 0 0 0 2 3.2', s: BLANC, w: 1.5, nu: 1 },
  ] },
  // Un cristal de glace.
  glace: { champ: '#00ced1', elements: [
    { d: pts([[0, -29], [13.5, -14], [13.5, 14], [0, 29], [-13.5, 14], [-13.5, -14]]) + 'Z', f: '#c9f7ff' },
    { d: pts([[0, -29], [5, -11], [5, 11], [0, 29], [-5, 11], [-5, -11]]) + 'Z', f: BLANC, nu: 1 },
    { d: 'M13.5 -14L5 -11M13.5 14L5 11M-13.5 -14L-5 -11M-13.5 14L-5 11', s: '#0a8f9a', w: 1.1, nu: 1 },
    { d: losange(-22, -17, 3.4, 5), f: '#c9f7ff' }, { d: losange(22, -17, 3.4, 5), f: '#c9f7ff' },
    { d: losange(-22, 17, 3.4, 5), f: '#c9f7ff' }, { d: losange(22, 17, 3.4, 5), f: '#c9f7ff' },
  ] },
  // Un losange de roche au cœur, six éclats autour, dont un en haut et un en bas dans l'axe de ses pointes.
  terre: { champ: '#7e3300', elements: [
    { d: losange(0, 0, 10, 13.5), f: '#d9a066' },
    { d: 'M0 -13.5L-3 -2.4L0 13.5L4 1.7Z', f: '#f1c890', nu: 1 },
    { d: 'M-10 0L-3 -2.4M10 0L4 1.7', s: '#6b3a10', w: 1, nu: 1 },
    ...[30, 90, 150, 210, 270, 330].map((a) => ({ d: losange(...polaire(22.5, a), 3.3, 4.6), f: '#d9a066' })),
  ] },
  // Les formes de l'image d'origine, en vert vif : trois chevrons aux angles adoucis (deux petits à gauche, un grand à droite) et quatre points.
  vent: { champ: '#32cd32', elements: [
    { d: 'M-6 -22L-12.5 -18.3Q-20 -14 -12.5 -9.7L-6 -6', s: VENT, w: 3.4 },
    { d: 'M-6 6L-12.5 9.7Q-20 14 -12.5 18.3L-6 22', s: VENT, w: 3.4 },
    { d: 'M-2 -12L11 -5.8Q23 0 11 5.8L-2 12', s: VENT, w: 3.4 },
    { d: cercle(8, -20, 2.9), f: VENT }, { d: cercle(-21, 0, 2.9), f: VENT },
    { d: cercle(0, 0, 2.9), f: VENT }, { d: cercle(8, 20, 2.9), f: VENT },
  ] },
  // Un éclair jaune, en pointe en haut comme en bas.
  foudre: { champ: '#fed800', elements: [
    { d: pts([[11, -24.5], [3, -6], [16, -6], [-9, 24], [-2, 2.5], [-15, 2.5]]) + 'Z', f: '#fff200' },
  ] },
  // Un soleil : un petit disque et huit rais détachés, tous pareils, de sa couleur, droits dans l'axe et ondulés en vaguelette.
  lumiere: { champ: '#f2dbb9', echelle: 1.48, elements: [
    ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => ({ d: RAI, s: '#fff6c9', w: 2.6, t: `rotate(${a})` })),
    { d: cercle(0, 0, 7.5), f: '#fff6c9' },
  ] },
  // Un brouillard : trois nappes sombres alignées l'une au-dessus de l'autre, à une seule ondulation.
  ombre: { champ: '#800080', elements: [
    { d: nappe(-13), s: '#2b0a3f', w: 5 }, { d: nappe(0), s: '#2b0a3f', w: 5 }, { d: nappe(13), s: '#2b0a3f', w: 5 },
  ] },
};

const calques = ({ elements, cerne = '#000000', trait, echelle = 1.2, dy = 0 }) => {
  const pose = (e) => (e.t ? ` transform="${e.t}"` : '');
  const dessous = elements.filter((e) => !e.nu).map((e) => (e.f
    ? `<path d="${e.d}"${pose(e)} fill="${cerne}" stroke="${cerne}" stroke-width="${n(2 * CERNE)}"></path>`
    : `<path d="${e.d}"${pose(e)} fill="none" stroke="${cerne}" stroke-width="${n(e.w + 2 * CERNE)}"></path>`)).join('');
  const dessus = elements.map((e) => (e.f
    ? `<path d="${e.d}"${pose(e)} fill="${e.f}"></path>`
    : `<path d="${e.d}"${pose(e)} fill="none" stroke="${e.s === 1 ? trait : e.s}" stroke-width="${n(e.s === 1 ? 0.9 : e.w)}"></path>`)).join('');
  const groupe = (contenu) => `<g transform="translate(50 ${n(49.5 + dy)}) scale(${echelle})" stroke-linecap="round" stroke-linejoin="round">${contenu}</g>`;
  return [groupe(dessous), groupe(dessus)];
};

// Le Potentiel Illimité : le symbole blanc du logo, mesuré sur l'image 1000 × 1000 fournie. Anneau centré en (472, 414), rayon moyen 64,7 ;
// barre haute de x = 350 à 594 à y = 414,5, avec à chaque bout un retour vers le bas jusqu'à y = 435,5 (celui de droite est caché par le
// « I » du logo : confirmé par le propriétaire) ; hampe à x = 472 ; barre basse de x = 350 à 594 à y = 601.
const potentiel = () => {
  const e = 0.23, X = (x) => 50 + (x - 472) * e, Y = (y) => 47.5 + (y - 474.5) * e, t = 3.4, f = (v) => v.toFixed(2);
  const traits = (couleur, plus) => `<g fill="none" stroke="${couleur}" stroke-width="${f(t + 2 * plus)}">`
    + `<circle cx="${f(X(472))}" cy="${f(Y(414))}" r="${f(64.7 * e)}"></circle>`
    + `<path d="M${f(X(350) - plus)} ${f(Y(414.5))}H${f(X(594) + plus)}"></path>`
    + `<path d="M${f(X(350) + t / 2)} ${f(Y(414.5))}V${f(Y(435.5) + plus)}M${f(X(594) - t / 2)} ${f(Y(414.5))}V${f(Y(435.5) + plus)}"></path>`
    + `<path d="M${f(X(472))} ${f(Y(414.5))}V${f(Y(601))}"></path>`
    + `<path d="M${f(X(350) - plus)} ${f(Y(601))}H${f(X(594) + plus)}"></path></g>`;
  return [traits('#000000', CERNE), traits('#ffffff', 0)];
};

const icones = { 'potentiel-illimite': { champ: '#ff9900', calques: potentiel() } };
for (const [nom, s] of Object.entries(SYMBOLES)) icones[nom] = { champ: s.champ, calques: calques(s) };
writeFileSync(new URL('./icones.json', import.meta.url), JSON.stringify(icones, null, 0));
console.log(`${Object.keys(icones).length} symboles · icones.json : ${JSON.stringify(icones).length} octets`);
