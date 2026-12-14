// Contrôle du contenu d'un fichier transportable : rien d'extérieur, rien de personnel, rien d'oublié.
import { readFileSync } from 'node:fs';
const fichier = process.argv[2];
const html = readFileSync(fichier, 'utf8');
const compter = (re) => (html.match(re) || []).length;
const liste = (re) => [...new Set(html.match(re) || [])];
const adresses = liste(/https?:\/\/[^\s"'<>)]+/g);
const horsNorme = adresses.filter((a) => !/^http:\/\/www\.w3\.org\//.test(a));
const urls = liste(/url\(\s*["']?[^)"']{0,40}/g).filter((u) => !/url\(\s*["']?(data:|#)/.test(u));
const src = liste(/\ssrc=["'][^"']{0,40}/g).filter((s) => !/src=["']data:/.test(s));
const href = liste(/\shref=["'][^"']{0,60}/g).filter((h) => !/href=["'](#|data:)/.test(h));
const perso = liste(/xavier|lodjay|bravexier|payou|morfot|[A-Za-z]:[\\/](?:Users|Git|IA)[^\s"'<]{0,30}|@[a-z0-9-]+\.(?:com|fr)/gi);
const rapport = {
  fichier,
  octets: Buffer.byteLength(html),
  vues: compter(/class="vue vue--/g),
  identites: liste(/id="i-[a-z]+"/g),
  pages: liste(/id="e-[a-z]+"/g),
  polices: compter(/@font-face/g),
  scripts: compter(/<script/g),
  'adresses hors norme SVG': horsNorme,
  'url() non embarquées': urls,
  'src non embarqués': src,
  'href qui sortent du fichier': href,
  'restes de gabarit': liste(/__[A-Z_]+__/g),
  'détails personnels': perso,
  '<link> ou @import': liste(/<link[^>]*>|@import[^;]*;/g).filter((l) => !/^<link rel="icon" href="data:/.test(l)).map((l) => l.slice(0, 80)),
};
console.log(JSON.stringify(rapport, null, 1));
const defauts = horsNorme.length + urls.length + src.length + href.length + rapport['restes de gabarit'].length + perso.length + rapport['<link> ou @import'].length;
console.log(defauts === 0 && rapport.vues === rapport.identites.length * rapport.pages.length && rapport.vues > 0 ? 'CONTENU OK' : 'CONTENU À REVOIR (' + defauts + ')');
