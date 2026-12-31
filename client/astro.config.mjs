import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import { fileURLToPath } from 'node:url';
import { buildIndex, remarkWikilinks, scanContent } from './src/lib/wikilinks.mjs';
import { remarkCouleursDeCase } from './src/lib/markdown-couleurs.mjs';
import { remarkMonnaies } from './src/lib/markdown-monnaies.mjs';
import { remarkAncresFigees } from './src/lib/ancres-figees.mjs';
import { remarkOnglets } from './src/lib/markdown-onglets.mjs';
import { rmSync } from 'node:fs';
import { dossiersRetiresDuBuild } from './src/lib/mode-site.mjs';
import { ecrireLeReferencement } from './src/lib/referencement.mjs';
import { remarkTexteSur } from './src/lib/markdown-rendu.mjs';
import { integrationServeur } from './serveur/livraison.mjs';
import { installerLesAdresses } from './src/lib/adresses-renommees.mjs';
import { slugsDAdresse } from './src/lib/adresses-db.mjs';
import { ouvrirBase } from './src/lib/donnees.mjs';

// Déploiement sous un sous-chemin (ex. GitHub Pages) : SITE_BASE=/MaverickCenter/ SITE_URL=https://…
const base = process.env.SITE_BASE ?? '/';
// Service des personnages (mode client / serveur, docs/serveur.md) : en développement, `npm run serveur` écoute ici et `npm run dev` lui transmet /api/.
const service = `http://127.0.0.1:${process.env.PORT_SERVICE ?? 8787}`;
const contentDir = fileURLToPath(new URL('./src/content/wiki', import.meta.url));

// HIDE_EXAMPLES=1 : version à montrer, sans les pages de démonstration (`status: example`).
// Même filtre dans src/lib/wiki.ts, sinon les liens pointeraient vers des pages absentes.
const includeExamples = process.env.HIDE_EXAMPLES !== '1';

// Les segments d'adresse renommés (R316, page.slug_adresse) : le plugin des [[liens]] (lib/wikilinks-remark.mjs#entryUrl) lit l'adresse d'une page par son id
// (lib/metiers.mjs#cheminDePage). Ce fichier et les pages (lib/wiki.ts, qui les installe aussi) sont chargés dans deux graphes de modules qui ne partagent
// pas l'état de lib/adresses-renommees.mjs : chacun installe le sien, d'après la même base.
installerLesAdresses(slugsDAdresse(ouvrirBase()));

// L'index est lu au démarrage : relancer `npm run dev` après l'ajout d'une nouvelle page.
const index = buildIndex(scanContent(contentDir, { includeExamples }));

export default defineConfig({
  base,
  // OUT_DIR / INLINE_CSS : utilisés par tools/build-artifact.mjs (version publiable sans dépendances externes).
  outDir: process.env.OUT_DIR ?? './dist',
  build: { inlineStylesheets: process.env.INLINE_CSS === '1' ? 'always' : 'auto' },
  site: process.env.SITE_URL,
  trailingSlash: 'always',
  // Le service est livré avec le site, dans dist/_serveur/ (serveur/livraison.mjs).
  integrations: [
    integrationServeur(),
    // R356 : la page Debug (Créateur, site de dev) n'existe pas en production : son dossier est retiré de dist/ (src/lib/mode-site.mjs#dossiersRetiresDuBuild)
    { name: 'pages-du-site-de-dev', hooks: { 'astro:build:done': ({ dir }) => { for (const d of dossiersRetiresDuBuild(process.env)) rmSync(new URL(`${d}/`, dir), { recursive: true, force: true }); } } },
    // R476 : description des pages qui n'en ont pas et, en production, sitemap.xml (src/lib/referencement.mjs), sur le site fini
    { name: 'referencement', hooks: { 'astro:build:done': ({ dir }) => ecrireLeReferencement(fileURLToPath(dir), { base }) } },
  ],
  vite: {
    // CSP `script-src 'self'` : aucun script en ligne. Astro met en ligne un script court (sous assetsInlineLimit) : hors version portable (qui met tout en ligne
    // exprès, tools/build-artifact.mjs), les scripts sortent toujours en fichier ; les images et polices gardent la règle par défaut.
    build: { assetsInlineLimit: process.env.INLINE_CSS === '1' ? 4096 : (chemin) => (/\.(?:m?js|ts)$/.test(chemin) ? false : undefined) },
    // version portable : le chargeur du mode modification (components/edition/Edition.astro) devient un module vide (src/scripts/edition-absente.mjs), comme le
    // script de la galerie (pages/galeries.astro), celui de sa partie de l'accueil et le dessin des objets légendaires, sans service là-bas et qui partageraient leurs modules avec la fiche
    resolve: {
      alias: process.env.INLINE_CSS === '1'
        ? [/^\.\.\/\.\.\/scripts\/edition\.mjs$/, /^\.\.\/scripts\/galeries\.mjs$/, /^\.\.\/\.\.\/scripts\/galerie-accueil\.mjs$/, /^\.\.\/\.\.\/scripts\/objets-illustration\.mjs$/]
          .map((find) => ({ find, replacement: fileURLToPath(new URL('./src/scripts/edition-absente.mjs', import.meta.url)) }))
        : [],
    },
    server: {
      proxy: { [`${base}api/`]: { target: service, rewrite: (chemin) => chemin.slice(base.length - 1) } },
    },
  },
  markdown: {
    // Sätteri est le processeur par défaut d'Astro 7 mais n'exécute pas les plugins remark :
    // on garde unified pour le plugin des [[liens]] (et ceux de la couleur des cases de tableau, lib/markdown-couleurs.mjs, des monnaies en icônes, lib/markdown-monnaies.mjs,
    // et des ancres figées des intertitres, lib/ancres-figees.mjs).
    // remarkTexteSur d'abord (décision du propriétaire, 2026-12-09) : un HTML brut du contenu (hors <br>) s'affiche en texte, un lien non sûr perd son adresse,
    // comme dans le navigateur du site de dev (lib/markdown-rendu.mjs) ; en complément de la CSP et du contrôle à l'écriture (lib/markdown-sur.mjs).
    processor: unified({ remarkPlugins: [remarkTexteSur, [remarkWikilinks, { index, base }], remarkCouleursDeCase, remarkMonnaies, remarkAncresFigees, remarkOnglets] }),
  },
});
