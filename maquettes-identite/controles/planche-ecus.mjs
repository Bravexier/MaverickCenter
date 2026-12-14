// Planche de contrôle des quinze écus de F : en grand, puis aux tailles de la maquette (54 et 38 px).
//   node controles/planche-ecus.mjs     → out/_ecus.html (servir out/ sur le port 4599, puis controles/capture-ecus.js)
import { writeFileSync } from 'node:fs';
import { ecuLuisant } from '../signatures.mjs';
const NOMS = ['Potentiel Illimité', 'Sang', 'Arcane', 'Corruption', 'Espace-Temps', 'Vide', 'Nécromancie', 'Feu', 'Eau', 'Glace', 'Terre', 'Vent', 'Foudre', 'Lumière', 'Ombre'];
const cle = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const magies = NOMS.map((nom) => ({ nom, cls: `c-m-${cle(nom)}`, c: '#888888' }));
const html = `<!doctype html><meta charset="utf-8"><title>Écus</title><link rel="icon" href="data:,"><style>
body{margin:0;padding:28px;background:#120E0C;color:#F2E8DB;font:15px system-ui}
.grand{display:grid;grid-template-columns:repeat(5,200px);gap:26px 30px}
.grand figure{margin:0;text-align:center}.grand svg{width:200px;height:auto;display:block}
.petit{display:flex;gap:14px;margin-top:30px;align-items:flex-end}.petit svg{width:54px;height:auto}.petit.s svg{width:38px}
</style><div class="grand">${magies.map((m) => `<figure>${ecuLuisant(m)}<figcaption>${m.nom}</figcaption></figure>`).join('')}</div>
<div class="petit">${magies.map((m) => ecuLuisant(m)).join('')}</div><div class="petit s">${magies.map((m) => ecuLuisant(m)).join('')}</div>`;
writeFileSync(new URL('../out/_ecus.html', import.meta.url), html);
console.log('planche : out/_ecus.html · ' + html.length + ' octets');
