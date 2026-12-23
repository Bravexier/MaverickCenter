# Dépendances npm du site et du service

État au 2026-12-22 (chantier « Sécurité 6 », audit du 2026-12-09). Seul `client/package.json` déclare des dépendances : dix directes, environ 330 paquets installés en tout (`npm ls --all --omit=dev`), aucune dépendance de développement. À part : `playwright-core`, épinglé dans `client/test/navigateur/package.json`, pour les tests dans un vrai navigateur ([`docs/depot.md`](depot.md)) ; il ne part ni dans le site ni dans l'installateur.

**Le service (`client/serveur/`) n'importe aucun paquet npm** : il n'utilise que les modules intégrés de Node (`node:sqlite`, `node:http`, `node:crypto`…). Une faille d'un paquet npm ne touche donc le site servi que par le code qu'il a produit (pages fabriquées) ou par ce qui part dans le navigateur.

## Ce que chaque dépendance apporte

| Paquet | Apport | Où il sert |
| --- | --- | --- |
| `astro` | Fabrique le site statique (pages `.astro`, routage, regroupement des scripts de page par Vite) | Build seul : poste, CI, atelier du site de dev (conteneur sans réseau). Rien d'Astro ne tourne dans le service. Tire la plus grosse part des ~330 paquets (Vite, zod, undici via unifont, sharp…) |
| `@astrojs/markdown-remark` | Rendu Markdown d'Astro (`astro.config.mjs`, `src/lib/guide-rendu.ts`) | Build seul |
| `unified`, `remark-parse`, `remark-gfm`, `remark-smartypants`, `remark-rehype`, `rehype-stringify` | Chaîne de rendu Markdown → HTML de `src/lib/markdown-rendu.mjs` | Build, **et navigateur** : l'éditeur du site de dev (`src/scripts/edition/guide.mjs`) l'embarque pour l'aperçu |
| `github-slugger` | Ancres des intertitres (`markdown-rendu.mjs`, `markdown-onglets.mjs`) | Build et navigateur (éditeur) |
| `yaml` | Lecture du frontmatter (`src/lib/wikilinks.mjs`, `scripts/instructions-lib.mjs`) | Build et outils |

## Failles corrigées le 2026-12-09

`npm audit fix`, puis plancher `astro@^7.4.14` dans `package.json` : astro 7.3.5 → 7.4.14 (XSS par nom de balise dynamique ; lecture de fichier par le point d'images de `@astrojs/node`, adaptateur que le site n'utilise pas), undici 8.11.2 → 8.14.1, zod 4.6.5 → 4.6.7 (dépendances d'Astro). `npm audit` : 0 faille. Les trois touchaient l'outil de fabrication, pas le service ni le navigateur.

## Failles corrigées le 2026-12-21

`npm update hast-util-raw hast-util-from-html parse5 semver`, sans toucher à `package.json` ni à astro (R362) : parse5 7.3.0 → 8.1.1 (déni de service, faille haute), et ce qui l'exige : hast-util-raw 9.1.0 → 9.2.2, hast-util-from-html 2.0.3 → 2.1.0, entities 6.0.1 → 9.0.0 ; semver 7.8.5 → 7.8.6 (modérée). Ces paquets ne servent qu'à la fabrication : aucun script envoyé au navigateur ne change. Seul écart du HTML : dans les tableaux Markdown, les retours à la ligne restent dans `<table>` au lieu d'être rejetés devant, sans effet à l'affichage.

## Failles corrigées le 2026-12-22

`overrides` limité à `svgo` dans `client/package.json` (R362) : css-select 6.0.0 → 7.0.0, css-what 7.0.0 → 8.1.0, domutils 3.2.2 → 4.1.2 (dénis de service, failles hautes) et ce qu'ils tirent (domhandler, dom-serializer, domelementtype, nth-check, boolbase, entities). `npm audit` : 0 faille, astro et svgo inchangés.

- **Pourquoi forcer.** `astro` → `svgo` → `css-select` → `domutils` : la dernière version de svgo (4.1.0) demande css-select 6 et css-what 7, et la dernière d'astro (7.5.3) demande ce svgo. `npm audit fix --force` ferait reculer astro à la version 5 : à ne pas faire.
- **Le risque.** Ces versions majeures passent en ESM seul et demandent Node 20.19 au moins (le site : Node 22, `.nvmrc`). svgo propose la même montée dans sa PR [svg/svgo#2357](https://github.com/svg/svgo/pull/2357), sans changer son code, hors l'assemblage de sa version CommonJS. Le site n'appelle pas svgo lui-même : seul astro en dépend.
- **Quand le retirer.** Dès qu'une version de svgo demande css-select 7 et css-what 8.1 : retirer le bloc `overrides`, `npm update svgo`, puis vérifier que `npm audit --omit=dev` reste à 0.

## Ce qu'on pourrait remplacer ou recoder, par ordre d'intérêt

Proposition pour le propriétaire, rien n'est engagé.

1. **`github-slugger`** — une fonction d'une vingtaine de lignes (minuscules, retrait de la ponctuation, espaces → tirets, suffixe `-2`, `-3` pour les doublons). Gain faible en sécurité, mais nul en risque : à recoder dans `src/lib/` avec un test qui compare quelques titres accentués. Les ancres existantes doivent rester identiques (liens profonds, `ancres-figees`).
2. **`yaml`** — le frontmatter des pages n'utilise qu'un sous-ensemble (clés, chaînes, listes). Un lecteur restreint d'une centaine de lignes suffirait et refuserait le reste ; à faire si l'on fige ce sous-ensemble.
3. **La chaîne Markdown (`unified` + `remark-*` + `rehype-stringify`)** — c'est la seule partie tierce qui tourne dans le navigateur (aperçu de l'éditeur) ; elle compte près de 90 paquets (micromark, mdast, hast, unist, vfile…), en partie partagés avec Astro. Un rendu maison limité à la syntaxe réellement employée (titres, listes, tableaux GFM, emphase, liens, `[[liens]]`, onglets, couleurs de case, monnaies) donnerait un contrôle complet du HTML produit. Gros chantier : la sortie doit rester identique, page par page (comparer le HTML fabriqué avant/après sur tout l'extrait), et la typographie de `remark-smartypants` est à reproduire.
4. **`astro`** — en garder le contrôle reviendrait à écrire un générateur de pages statiques (gabarits, routage, regroupement des scripts). C'est la plus grosse surface (la quasi-totalité des ~330 paquets), mais elle ne sert qu'à la fabrication, dans un conteneur sans réseau, et le remplacer coûterait le plus. Mesure moins chère : suivre ses versions correctives (`npm audit` en CI) et n'activer aucune intégration dont on n'a pas besoin.

Depuis le 2026-12-09, le job `audit-des-dependances` de la CI (`.github/workflows/ci.yml`) lance `npm audit --omit=dev --audit-level=high` sur chaque PR, chaque fusion et chaque nuit : une faille haute le rend rouge. Il est **check requis** pour `dev` et `master` (R362 : `.github/rulesets/`, `CHECKS_REQUIS` de `client/scripts/mise-a-jour-github.mjs`) ; il n'a pas de `if` (un job sauté compterait pour vert) et tourne sur toute PR (`pull_request` sans filtre de chemin). Une nuit rouge ouvre, ou réécrit, une issue au label `audit-dependances` (job `issue-audit-nocturne`, même script que la CI nocturne : `client/scripts/ci-nocturne-issue.mjs`, profil `audit`), fermée à la première nuit verte : elle demande une **session dédiée** à la mise à jour de la dépendance. Une PR bloquée par une faille nouvelle ne la corrige jamais : la mise à jour passe par sa propre branche, puis la PR bloquée se rebase.
