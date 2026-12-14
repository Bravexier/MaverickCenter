// Embarque les polices d'une identité pour la maquette transportable : la feuille Google Fonts (sous-ensemble latin, qui couvre le français),
// chaque fichier woff2 en data URI. Usage : node polices.mjs braise heures   → polices/<id>.css
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IDENTITES } from './signatures.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
// Un navigateur récent, pour recevoir du woff2 ; rien d'autre n'est envoyé.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
mkdirSync(join(ICI, 'polices'), { recursive: true });

for (const id of process.argv.slice(2)) {
  const I = IDENTITES.find((x) => x.id === id);
  if (!I) throw new Error(`identité inconnue : ${id}`);
  const reponse = await fetch(I.fontes, { headers: { 'User-Agent': UA } });
  if (!reponse.ok) throw new Error(`${reponse.status} pour la feuille de ${id}`);
  const css = await reponse.text();
  // La feuille range ses blocs par sous-ensemble : « /* latin */ @font-face {…} ».
  const blocs = [...css.matchAll(/\/\*\s*([a-z-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)].filter((m) => m[1] === 'latin').map((m) => m[2]);
  if (!blocs.length) throw new Error(`aucun bloc latin pour ${id}`);
  const fichiers = new Map(); // adresse → { donnees, blocs }
  for (const bloc of blocs) {
    const url = bloc.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
    if (!url) throw new Error(`bloc sans woff2 : ${bloc.slice(0, 80)}`);
    if (!fichiers.has(url)) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} pour ${url}`);
      fichiers.set(url, { donnees: Buffer.from(await r.arrayBuffer()), blocs: [] });
    }
    fichiers.get(url).blocs.push(bloc);
  }
  const sortie = [];
  let octets = 0;
  for (const { donnees, blocs: lies } of fichiers.values()) {
    octets += donnees.length;
    // Un même fichier (police variable) servi pour plusieurs graisses : un seul bloc, sur toute la plage.
    const graisses = lies.flatMap((b) => (b.match(/font-weight:\s*([^;]+);/)?.[1] ?? '400').trim().split(/\s+/).map(Number));
    const plage = Math.min(...graisses) === Math.max(...graisses) ? `${graisses[0]}` : `${Math.min(...graisses)} ${Math.max(...graisses)}`;
    sortie.push(lies[0]
      .replace(/font-weight:\s*[^;]+;/, `font-weight: ${plage};`)
      .replace(/src:[^;]+;/, `src: url(data:font/woff2;base64,${donnees.toString('base64')}) format('woff2');`)
      .replace(/font-display:\s*[^;]+;/, 'font-display: block;')
      .replace(/\s+/g, ' '));
  }
  writeFileSync(join(ICI, 'polices', `${id}.css`), `${sortie.join('\n')}\n`);
  console.log(id, `${blocs.length} blocs latins`, `${fichiers.size} fichiers`, `${Math.round(octets / 1024)} Ko`);
}
