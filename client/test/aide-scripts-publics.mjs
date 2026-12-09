// Les scripts de page classiques posés en `<script is:inline src={url('js/x.js')}>` sont des fichiers de `public/js/` (CSP `script-src 'self'`) :
// un test qui exécute ou lit leur code les lit ici, plus dans le composant.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Le code du script `public/js/<nom>.js`. */
export function scriptPublic(nom) {
  return readFileSync(fileURLToPath(new URL(`../public/js/${nom}.js`, import.meta.url)), 'utf8');
}

/** Les adresses `js/…` que porte un source Astro (`src={url('js/x.js')}`), dans l'ordre. */
export function scriptsPublicsDe(source) {
  return [...source.matchAll(/src=\{url\('js\/([\w.-]+)\.js'\)\}/g)].map((m) => m[1]);
}

/** Une page construite dont les scripts classiques `<script … src="/js/x.js">` sont remis en ligne (comme la version portable) : pour lire leur code dans le HTML. */
export function htmlAvecScriptsEnLigne(html) {
  return html.replace(/<script((?:\s+[\w:-]+(?:="[^"]*")?)*?) src="[^"]*\/js\/([\w.-]+)\.js"><\/script>/g, (_, attrs, nom) => `<script${attrs}>${scriptPublic(nom)}</script>`);
}

/** Le code des scripts `<script type="module">` d'une page construite : en ligne (version portable) ou fichier de `_astro/` (site servi sous `script-src 'self'`). `dist` : le dossier construit. */
export function codesDesModules(html, dist) {
  return [...html.matchAll(/<script type="module"(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)]
    .map((m) => (m[1] ? readFileSync(join(dist, m[1].replace(/^\/+/, '')), 'utf8') : m[2]));
}
