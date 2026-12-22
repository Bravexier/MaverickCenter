---
name: controles-avant-rendu
description: "Contrôles d'un lot technique, selon ce qui a changé (tests ciblés, build, db:check, db-export-pages --verifier, db:doc --check, version portable), passés une seule fois par tech-qualite en fin de lot, ou par le leader-technique en circuit court. Les auteurs ne lancent que leurs outils de fabrication. À charger par tech-qualite avant de valider un lot."
user-invocable: false
---

# Contrôles d'un lot

**Passés une seule fois par lot, par `tech-qualite`, en fin de lot** (avant la validation du `leader-technique`), ou par le `leader-technique` en circuit court (demande du propriétaire). Les auteurs ne lancent que leur test et les outils qui fabriquent leur livrable (`db:doc`, `--verifier` des extracteurs). Reprises : `choisir-les-tests`.

Depuis `client/`, Node ≥ 22.12 (`npm ci` si `node_modules` manque). Le dépôt ne porte plus le contenu : build, `db:check` et `db-export-pages` exigent `MAVERICK_CONTENU` (l'extrait, `npm run db:extrait`). La suite entière est laissée à la CI. « Dans `npm test` » : la sélection les choisit quand leurs fichiers changent.

Le seuil vaut aussi pour les tests nommés dans le tableau (`serveur-*`, `deploy-vps`, `flux-git`, `mise-a-jour-*`), pas pour les autres contrôles.

**Attendre une commande longue** sans se bloquer : par son PID, ou par une ligne de son fichier de sortie, jamais par `pgrep -f` sur son propre texte (la boucle se trouve elle-même). `tools/sobre.mjs` n'écrit qu'à la fin (`OK — …` ou `ÉCHEC (code N) — …`).

```
node ../tools/sobre.mjs npm run build > <sortie> 2>&1 &
while kill -0 $! 2>/dev/null; do sleep 5; done; cat <sortie>
```

| Ce qui a changé | Contrôles |
| --- | --- |
| Tout changement | Les tests, selon le seuil de `choisir-les-tests` |
| Rendu d'une page, composant, style, script, `src/lib` lu au build | `npm run build`, puis les tests (même seuil). Pour un `.astro`, un style ou `public/`, la sélection prend tous les tests qui lisent `dist/` (règle `rendu`) ; pour un script de page ou un module de rendu, elle ne les prend pas : ajouter les tests `*-html` et de `dist/` de la zone, cités par son skill (nommés par `--fichiers` ; au-delà du seuil, par `node --test`) ; ce qui diffère entre dev et production (page Debug, éléments du site de dev) : aussi `HIDE_EXAMPLES=1 SITE_MODE=prod npm run build`, puis `node --test test/debug-page.test.mjs test/site-html.test.mjs`, comme la CI (`.github/workflows/ci.yml`) |
| Notes de version, service d'édition, paquet | les tests `serveur-*`, `mise-a-jour-paquet` et `mise-a-jour-github` (dans `npm test`) |
| `data/schema.sql`, `data/migrations/` | `npm run db:controler-migrations -- --base origin/dev --contenu <extrait>`, `npm run db:check`, `db-export-pages --verifier`, `npm run db:doc -- --check` (`docs/sql/structure.md` à jour) |
| Pages du wiki (`.md` fabriqués) | `node scripts/db-export-pages.mjs --verifier src/content/wiki` (une page ne change que par un lot de changements sur le site de dev). Toujours après `db:export-pages` ou le build (`prebuild` l'enchaîne) : sur des `.md` périmés il est rouge à tort |
| Scripts de page, imports entre modules de `src/lib` | `node ../tools/build-artifact.mjs --out <scratchpad>` (depuis `client/`) (version portable : `site-version-portable`) |
| Tests qui lisent la base réelle (lot qui les touche) | `npm run mutation -- temoin`, puis `npm run mutation -- suppressions --une-sur 2` : on retranche les échecs du témoin (skill `tests-conventions`, hors CI) |
| Service `client/serveur/` | les tests `serveur-*` (dans `npm test`) |
| `deploy/` | `test/deploy-vps.test.mjs` (dans `npm test`) ; fins de ligne LF |
| `tools/flux-git/` | `test/flux-git.test.mjs` et `test/flux-git-etat.test.mjs` (dans `npm test`) |

Les contrôles de `db:check` sont ceux du service d'édition (`client/serveur/controles-du-contenu.mjs`, test `controles-du-contenu`).

`db:check` rend aussi une clé `avertissements` (R207 : divergence de coût de fabrication du bouclier) : elle se lit dans le rapport, elle ne fait pas échouer le contrôle.

Un contrôle rouge se corrige à sa cause, jamais en sautant le test : l'échec revient à son auteur, via le `leader-technique`. Le rapport (de `tech-qualite`) donne la commande et le résultat. Un échec que le changement n'explique pas se signale : `diagnostiquer-la-ci`.
