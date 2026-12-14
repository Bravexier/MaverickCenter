// Planche de propositions pour le symbole de l'Espace-Temps : plusieurs dessins différents, dans le même écu que la maquette F.
// Ne touche ni à icones/icones.json ni à la maquette : c'est une planche à choisir.
//   node controles/propositions-espace-temps.mjs     → out/_ecus.html (servir out/ sur le port 4599, puis controles/capture-ecus.js)
import { writeFileSync } from 'node:fs';
import { ecuLuisant } from '../signatures.mjs';

const CERNE = 1.5;
const n = (x) => String(Math.round(x * 100) / 100);
const pts = (liste) => liste.map(([x, y], i) => (i ? 'L' : 'M') + n(x) + ' ' + n(y)).join('');
const cercle = (cx, cy, r) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
const polaire = (r, degres, cx = 0, cy = 0) => [cx + r * Math.cos(degres * Math.PI / 180), cy + r * Math.sin(degres * Math.PI / 180)];
const P = (r, degres) => polaire(r, degres).map(n).join(' ');
const etoile4 = (cx, cy, r) => `M${n(cx)} ${n(cy - r)}Q${n(cx + r * 0.17)} ${n(cy - r * 0.17)} ${n(cx + r)} ${n(cy)}Q${n(cx + r * 0.17)} ${n(cy + r * 0.17)} ${n(cx)} ${n(cy + r)}Q${n(cx - r * 0.17)} ${n(cy + r * 0.17)} ${n(cx - r)} ${n(cy)}Q${n(cx - r * 0.17)} ${n(cy - r * 0.17)} ${n(cx)} ${n(cy - r)}Z`;

const GRIS = '#6d7079', CLAIR = '#f1ecf7', NOIR = '#16171b';
const VERRE = 'M-12 -24C-12 -10 -2.5 -5 -2.5 0C-2.5 5 -12 10 -12 24H12C12 10 2.5 5 2.5 0C2.5 -5 12 -10 12 -24Z';
const heures = (r0, r1) => Array.from({ length: 12 }, (_, k) => `M${P(k % 3 ? r0 : r0 - 1.6, 30 * k)}L${P(r1, 30 * k)}`).join('');
const aiguilles = (grande, petite) => `M0 0L${P(grande, -60)}M0 0L${P(petite, 160)}`;
const bras = (depart) => pts(Array.from({ length: 49 }, (_, i) => polaire(4 * Math.pow(24 / 4, i / 48), depart + 330 * i / 48)));
const infini = pts(Array.from({ length: 97 }, (_, i) => {
  const t = (i / 96) * 2 * Math.PI, d = 1 + Math.sin(t) ** 2;
  return [26 * Math.cos(t) / d, 36 * Math.sin(t) * Math.cos(t) / d];
})) + 'Z';
const hexagramme = pts(Array.from({ length: 12 }, (_, k) => polaire(k % 2 ? 28 / Math.sqrt(3) : 28, 30 * k - 90))) + 'Z';
const PENCHE = 'rotate(-24)';

const PROPOSITIONS = [
  { nom: '1. Sablier', elements: [
    { d: VERRE, f: CLAIR },
    { d: 'M-8.8 -12C-6 -7 -2.6 -4.5 -1.6 -1H1.6C2.6 -4.5 6 -7 8.8 -12Z', f: GRIS, nu: 1 },
    { d: 'M0 -1V15', s: GRIS, w: 1.1, nu: 1 },
    { d: 'M-10.6 22.4C-7 15 -3 13 0 12C3 13 7 15 10.6 22.4Z', f: GRIS, nu: 1 },
    { d: 'M-15.5 -26H15.5M-15.5 26H15.5', s: GRIS, w: 3.8 },
  ] },
  { nom: '2. Sablier en orbite', elements: [
    { d: 'M-27 0a27 9.5 0 1 0 54 0a27 9.5 0 1 0 -54 0Z', s: CLAIR, w: 1.8, t: PENCHE },
    { d: VERRE, f: GRIS, t: 'scale(0.78)' },
    { d: 'M-15.5 -26H15.5M-15.5 26H15.5', s: GRIS, w: 3.8, t: 'scale(0.78)' },
    { d: 'M-27 0a27 9.5 0 0 0 54 0', s: CLAIR, w: 1.8, t: PENCHE },
    { d: cercle(19, 6.75, 3), f: CLAIR, t: PENCHE },
  ] },
  { nom: '3. Horloge', elements: [
    { d: cercle(0, 0, 23), f: GRIS },
    { d: cercle(0, 0, 23), s: CLAIR, w: 2.4, nu: 1 },
    { d: heures(17.5, 20), s: CLAIR, w: 1.5, nu: 1 },
    { d: aiguilles(15, 10), s: CLAIR, w: 2.4, nu: 1 },
    { d: cercle(0, 0, 2), f: CLAIR, nu: 1 },
  ] },
  { nom: '4. Galaxie', elements: [
    { d: bras(0), s: CLAIR, w: 3.2 }, { d: bras(180), s: CLAIR, w: 3.2 },
    { d: cercle(0, 0, 5), f: CLAIR },
    { d: etoile4(-21, -19, 4), f: CLAIR }, { d: etoile4(22, 18, 3.4), f: CLAIR },
  ] },
  { nom: '5. Étoile et horloge', elements: [
    { d: hexagramme, f: GRIS },
    { d: cercle(0, 0, 11.5), f: CLAIR },
    { d: heures(8.4, 10), s: NOIR, w: 1, nu: 1 },
    { d: aiguilles(7.6, 5), s: NOIR, w: 1.5, nu: 1 },
    { d: cercle(0, 0, 1.2), f: NOIR, nu: 1 },
  ] },
  { nom: '6. Tunnel', elements: [
    { d: cercle(0, 0, 26), s: GRIS, w: 2.6 }, { d: cercle(2.2, 2.6, 19.5), s: GRIS, w: 2.4 },
    { d: cercle(4.2, 5, 13.5), s: CLAIR, w: 2.2 }, { d: cercle(5.8, 7, 8), s: CLAIR, w: 2 },
    { d: cercle(6.8, 8.2, 2.6), f: CLAIR },
  ] },
  { nom: '7. Infini', elements: [
    { d: infini, s: CLAIR, w: 4 },
    { d: etoile4(0, -17, 4.4), f: CLAIR }, { d: etoile4(0, 17, 4.4), f: CLAIR },
  ] },
  { nom: '8. Astrolabe', elements: [
    { d: cercle(0, 0, 25), s: GRIS, w: 2.6 },
    { d: Array.from({ length: 4 }, (_, k) => `M${P(15, 45 + 90 * k)}L${P(21, 45 + 90 * k)}`).join(''), s: CLAIR, w: 1.8 },
    { d: 'M0 -27Q3 -3 18 0Q3 3 0 27Q-3 3 -18 0Q-3 -3 0 -27Z', f: CLAIR },
    { d: cercle(0, 0, 2.2), f: NOIR, nu: 1 },
  ] },
];

// Deuxième série, autour de l'astrolabe (proposition 8) :   node controles/propositions-espace-temps.mjs astrolabe
const etoile = (rv, rh, a = 3) => `M0 ${n(-rv)}Q${a} ${-a} ${n(rh)} 0Q${a} ${a} 0 ${n(rv)}Q${-a} ${a} ${n(-rh)} 0Q${-a} ${-a} 0 ${n(-rv)}Z`;
const graduations = (nombre, r0, r1, cx = 0, cy = 0) => Array.from({ length: nombre }, (_, k) => `M${polaire(r0, 360 * k / nombre, cx, cy).map(n).join(' ')}L${polaire(r1, 360 * k / nombre, cx, cy).map(n).join(' ')}`).join('');
const ASTROLABES = [
  { nom: '1. Astrolabe (rappel)', elements: [
    { d: cercle(0, 0, 25), s: GRIS, w: 2.6 },
    { d: Array.from({ length: 4 }, (_, k) => `M${P(15, 45 + 90 * k)}L${P(21, 45 + 90 * k)}`).join(''), s: CLAIR, w: 1.8 },
    { d: etoile(27, 18), f: CLAIR },
    { d: cercle(0, 0, 2.2), f: NOIR, nu: 1 },
  ] },
  { nom: '2. Limbe gradué', elements: [
    { d: cercle(0, 0, 24.5), f: GRIS },
    { d: cercle(0, 0, 24.5), s: CLAIR, w: 2, nu: 1 }, { d: cercle(0, 0, 18.5), s: CLAIR, w: 1, nu: 1 },
    { d: graduations(24, 19.5, 23), s: CLAIR, w: 1, nu: 1 },
    { d: etoile(11.5, 11.5, 2.4), f: '#b9bcc6', nu: 1, t: 'rotate(45)' },
    { d: etoile(17.5, 17.5, 2.6), f: CLAIR, nu: 1 },
    { d: cercle(0, 0, 1.8), f: NOIR, nu: 1 },
  ] },
  { nom: '3. Astrolabe à alidade', elements: [
    { d: cercle(0, -25, 3.4), s: GRIS, w: 2 },
    { d: cercle(0, 3, 22.5), f: GRIS },
    { d: cercle(0, 3, 22.5), s: CLAIR, w: 2, nu: 1 },
    { d: graduations(12, 18.5, 21, 0, 3), s: CLAIR, w: 1, nu: 1 },
    { d: cercle(0, -3, 11.5), s: CLAIR, w: 1.4, nu: 1 },
    { d: `M${polaire(21, -38, 0, 3).map(n).join(' ')}L${polaire(21, 142, 0, 3).map(n).join(' ')}`, s: CLAIR, w: 2.6, nu: 1 },
    { d: cercle(0, 3, 2.6), f: CLAIR, nu: 1 }, { d: cercle(0, 3, 1), f: NOIR, nu: 1 },
    { d: etoile4(9, 12.5, 3.6), f: CLAIR, nu: 1 },
  ] },
  { nom: '4. Astrolabe-horloge', elements: [
    { d: cercle(0, 0, 24.5), f: GRIS },
    { d: cercle(0, 0, 24.5), s: CLAIR, w: 2.2, nu: 1 },
    { d: etoile(20, 20, 3), f: '#8f929d', nu: 1 },
    { d: graduations(12, 19, 22), s: CLAIR, w: 1.4, nu: 1 },
    { d: aiguilles(16, 10.5), s: CLAIR, w: 2.4, nu: 1 },
    { d: cercle(0, 0, 2), f: CLAIR, nu: 1 },
  ] },
  { nom: '5. Sphère armillaire', elements: [
    { d: 'M0 -29V29', s: CLAIR, w: 1.6, t: 'rotate(23)' },
    { d: cercle(0, 0, 24), s: GRIS, w: 2.6 },
    { d: 'M-24 0a24 8.5 0 1 0 48 0a24 8.5 0 1 0 -48 0Z', s: CLAIR, w: 1.8 },
    { d: 'M-8.5 0a8.5 24 0 1 0 17 0a8.5 24 0 1 0 -17 0Z', s: CLAIR, w: 1.8 },
    { d: etoile4(0, 0, 6), f: CLAIR },
  ] },
  { nom: '6. Étoile en orbite', elements: [
    { d: 'M-27 0a27 9.5 0 1 0 54 0a27 9.5 0 1 0 -54 0Z', s: GRIS, w: 2.2, t: PENCHE },
    { d: etoile(27, 17), f: CLAIR },
    { d: 'M-27 0a27 9.5 0 0 0 54 0', s: GRIS, w: 2.2, t: PENCHE },
    { d: cercle(19, 6.75, 3), f: CLAIR, t: PENCHE },
    { d: cercle(0, 0, 2), f: NOIR, nu: 1 },
  ] },
  { nom: '7. Étoile perçant deux cercles', elements: [
    { d: cercle(0, 0, 21), s: GRIS, w: 2.6 }, { d: cercle(0, 0, 13.5), s: GRIS, w: 1.8 },
    { d: etoile(29, 29, 2.2), f: CLAIR },
    ...[45, 135, 225, 315].map((a) => ({ d: etoile4(...polaire(21, a), 3.2), f: CLAIR })),
    { d: cercle(0, 0, 1.8), f: NOIR, nu: 1 },
  ] },
  { nom: '8. Rose des heures', elements: [
    ...Array.from({ length: 12 }, (_, k) => ({ d: cercle(...polaire(26, 30 * k), 1.5), f: CLAIR })),
    { d: cercle(0, 0, 19), s: GRIS, w: 2.4 },
    { d: etoile(13, 13, 2.4), f: GRIS, t: 'rotate(45)' },
    { d: etoile(22, 22, 2.6), f: CLAIR },
    { d: cercle(0, 0, 1.8), f: NOIR, nu: 1 },
  ] },
];
const SERIE = process.argv[2] === 'astrolabe' ? ASTROLABES : PROPOSITIONS;

const calques = ({ elements, echelle = 1.2 }) => {
  const pose = (e) => (e.t ? ` transform="${e.t}"` : '');
  const dessous = elements.filter((e) => !e.nu).map((e) => (e.f
    ? `<path d="${e.d}"${pose(e)} fill="#000" stroke="#000" stroke-width="${n(2 * CERNE)}"></path>`
    : `<path d="${e.d}"${pose(e)} fill="none" stroke="#000" stroke-width="${n(e.w + 2 * CERNE)}"></path>`)).join('');
  const dessus = elements.map((e) => (e.f
    ? `<path d="${e.d}"${pose(e)} fill="${e.f}"></path>`
    : `<path d="${e.d}"${pose(e)} fill="none" stroke="${e.s}" stroke-width="${n(e.w)}"></path>`)).join('');
  return [dessous, dessus].map((c) => `<g transform="translate(50 49.5) scale(${echelle})" stroke-linecap="round" stroke-linejoin="round">${c}</g>`);
};

// L'écu de la maquette (champ, émail, relief, cercle de bronze), où le symbole en place est remplacé par celui de la proposition.
const ecu = (proposition) => {
  const svg = ecuLuisant({ nom: 'Espace-Temps', cls: 'c-m-espace-temps', c: '#888888' });
  const id = svg.match(/id="(ecu\d+)c"/)[1];
  const debut = svg.indexOf(`<g filter="url(#${id}e)">`), fin = svg.indexOf(`<rect width="100" height="112" fill="url(#${id}s)">`);
  return svg.slice(0, debut) + calques(proposition).map((c) => `<g filter="url(#${id}e)">${c}</g>`).join('\n') + '\n' + svg.slice(fin);
};

const html = `<!doctype html><meta charset="utf-8"><title>Écus</title><link rel="icon" href="data:,"><style>
body{margin:0;padding:28px;background:#120E0C;color:#F2E8DB;font:15px system-ui}
.grand{display:grid;grid-template-columns:repeat(4,200px);gap:26px 30px}
.grand figure{margin:0;text-align:center}.grand svg{width:200px;height:auto;display:block}
.petit{display:flex;gap:14px;margin-top:30px;align-items:flex-end}.petit svg{width:54px;height:auto}.petit.s svg{width:38px}
</style><div class="grand">${SERIE.map((p) => `<figure>${ecu(p)}<figcaption>${p.nom}</figcaption></figure>`).join('')}</div>
<div class="petit">${SERIE.map(ecu).join('')}</div><div class="petit s">${SERIE.map(ecu).join('')}</div>`;
writeFileSync(new URL('../out/_ecus.html', import.meta.url), html);
console.log(`${SERIE.length} propositions · out/_ecus.html · ${html.length} octets`);
