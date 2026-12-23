// Le HTML brut du contenu est filtré à la fabrication des pages (décision du propriétaire, 2026-12-09, chantier « Sécurité 5 ») : remarkTexteSur
// (lib/markdown-rendu.mjs) est le premier plugin remark d'astro.config.mjs (pages du Codex et du wiki) et de lib/guide-rendu.ts (guide). Un HTML brut
// autre qu'un saut <br> s'affiche en texte ; un lien ou une image vers une adresse non sûre (javascript:, data:, //hôte) perd son adresse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rendreCommeLeGuide, rendreLeMarkdown } from './aide-rendu-du-site.mjs';

test('astro.config.mjs et lib/guide-rendu.ts passent remarkTexteSur en premier plugin', () => {
  for (const fichier of ['../astro.config.mjs', '../src/lib/guide-rendu.ts']) {
    const source = readFileSync(new URL(fichier, import.meta.url), 'utf8');
    const depuis = source.slice(source.indexOf('remarkPlugins:'));
    assert.match(depuis, /^remarkPlugins:\s*\[remarkTexteSur,/, `${fichier} : remarkTexteSur en tête de remarkPlugins`);
  }
});

for (const [nom, rendre] of [['Codex', rendreLeMarkdown], ['guide', rendreCommeLeGuide]]) {
  test(`rendu comme au build (${nom}) : HTML brut en texte, liens non sûrs sans adresse, <br> gardé`, async () => {
    const html = await rendre([
      'Avant <script>alert(1)</script> après.',
      '',
      '<img src="x" onerror="alert(1)">',
      '',
      '[piège](javascript:alert(1)) et [ailleurs](//exemple.invalid/) et [site](/races/)',
      '',
      '![image](data:image/svg+xml,abc)',
      '',
      'ligne<br>suivante',
    ].join('\n'));
    assert.doesNotMatch(html, /<script/i);
    assert.doesNotMatch(html, /<img/i);
    assert.doesNotMatch(html, /javascript:|data:image|\/\/exemple\.invalid/i);
    assert.match(html, /&#x3C;script>|&lt;script&gt;/, 'la balise reste lisible, en texte');
    assert.match(html, /href="\/races\/"/, 'un lien du site reste un lien');
    assert.match(html, /ligne<br>suivante/, 'un saut <br> reste un saut');
  });
}
