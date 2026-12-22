// Le site se sert sous la CSP `script-src 'self'` (deploy/) : aucune page construite ne porte de script exécutable en ligne (`<script>` sans `src`
// d'un type exécutable) ni de gestionnaire d'événement en ligne (`onclick=`…). Les données (`<script type="application/json">`, `application/ld+json`)
// ne s'exécutent pas : permises. Les scripts de page sont des fichiers (`_astro/`, `public/js/`). Se saute sans dist/ (npm run build) ; la CI le lance
// après le build. La version portable (tools/build-artifact.mjs) met tout en ligne exprès : elle n'est pas servie sous cette CSP.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lirePageConstruite } from './aide-bestiaire.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const NON_EXECUTABLES = /^(?:application\/(?:ld\+)?json|application\/importmap|speculationrules|text\/(?:template|html|plain|x-template))$/i;

function* pages(dossier) {
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) { if (e.name !== '_serveur') yield* pages(chemin); } else if (e.name.endsWith('.html')) yield chemin;
  }
}

/** Les violations d'une page : scripts exécutables en ligne et attributs on…=. */
export function violationsDeLaPage(html) {
  const trouvees = [];
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = m[1];
    if (/\ssrc\s*=/i.test(` ${attrs}`)) continue;
    const type = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(` ${attrs}`)?.[1];
    if (type && NON_EXECUTABLES.test(type)) continue;
    trouvees.push(`script en ligne ${m[0].slice(0, 80)}`);
  }
  // hors du texte des scripts et des styles (un gestionnaire est un attribut de balise)
  const balises = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  for (const m of balises.matchAll(/<[a-z][^<>]*?\s(on[a-z]+)\s*=/gi)) trouvees.push(`attribut ${m[1]}= dans ${m[0].slice(0, 60)}`);
  return trouvees;
}

test('l\'inspecteur reconnaît un script en ligne, un gestionnaire, et laisse passer les données et les fichiers', () => {
  assert.equal(violationsDeLaPage('<script>a()</script>').length, 1);
  assert.equal(violationsDeLaPage('<script type="module">a()</script>').length, 1);
  assert.equal(violationsDeLaPage('<a href="#" onclick="x()">a</a>').length, 1);
  assert.deepEqual(violationsDeLaPage('<script type="application/json" id="d">{"a":1}</script><script src="/x.js"></script><script type="application/ld+json">{}</script><style>.a::before{content:"onclick="}</style>'), []);
});

test('aucune page construite ne porte de script exécutable ni de gestionnaire en ligne', { skip: !existsSync(dist) && 'sans dist/ (npm run build)' }, () => {
  const fautes = [];
  let n = 0;
  for (const f of pages(dist)) {
    n += 1;
    const v = violationsDeLaPage(lirePageConstruite(dist, f));
    if (v.length) fautes.push(`${f.slice(dist.length)} : ${v.join(' ; ')}`);
  }
  assert.ok(n > 0, 'aucune page dans dist/');
  assert.deepEqual(fautes.slice(0, 10), [], `${fautes.length} page(s) avec du code en ligne`);
});
