# Le dépôt : structure, commandes, sources, vision

Descriptif sorti de `CLAUDE.md` le 2026-11-12 pour alléger le contexte de chaque agent. Les règles restent dans `CLAUDE.md` ; on lit ce document quand on a besoin d'une adresse ou d'une commande.

## Structure

| Chemin | Rôle |
| --- | --- |
| `client/` | Le site Astro 7 statique (wiki, fiche, outils) : `src/pages`, `components`, `layouts`, `styles`, `scripts` (navigateur), `lib` (modules purs, sans navigateur ni Astro) |
| `client/serveur/` | Le service Node (sans paquet npm) : personnages `/api/`, édition du site de dev, API REST `/api/v1/` (dev seulement), mise à jour, métriques (`docs/serveur.md`, `docs/api.md`) |
| `client/src/content/wiki/` | Pages du wiki **fabriquées** depuis le contenu fourni (`MAVERICK_CONTENU` : un extrait du site de dev, `npm run db:extrait`) par `npm run db:export-pages` (avant `dev`, `build`, `test`), ignorées par git (skill `modifier-une-page-wiki`) |
| `client/scripts/` | Scripts `db:*` et de mise à jour |
| `client/test/` | Tests `node:test` (`npm test`) |
| `data/schema.sql`, `data/migrations/`, `data/pages-d-exemple.sql` | La base SQLite : schéma (skill `base-sqlite`), migrations de structure (les migrations de données et le contenu — `data/rows/` — sont sortis du dépôt au lot 12, R296 : le contenu vit sur le site de dev), jeu d'essai des pages d'exemple |
| `data/references/` | Ce que le service, le build et les outils lisent encore d'un registre `.json` de migration mixte (ids, correspondances, anciens noms), recopié tel quel, sans texte de règle, et figé comme sa migration : on lit toujours la référence, jamais le registre, qui peut quitter le dépôt (R296). Fabriqué par `client/src/lib/references-des-migrations.mjs` (liste `REFERENCES`, calcul) et écrit par `node scripts/references-des-migrations.mjs --ecrire` ; `--verifier` le compare aux registres tant qu'ils sont là. Jamais modifié à la main ; emporté dans le kit de l'atelier |
| `tools/` | Importeurs et extracteurs (`sheets/`, `bestiaire/`, `chronologie/`, `docs/`, `sources/`), outils de la base (`db/`), flux Git (`flux-git/`), version portable (`build-artifact.mjs`) |
| `sources/` | Manifeste des sources (les exports bruts, `sources/raw/`, sont sortis du dépôt : `docs/sources.md`, « Après le lot 12 ») |
| `deploy/` | Hébergement NAS et VPS (fichiers en LF) |
| `.github/` | CI, garde des branches, livraison, mise à jour |
| `docs/` | La documentation : `content-guide.md`, `serveur.md`, `api.md`, `character-generator.md`, `bestiaire.md`, `chronologie.md`, `codex.md`, `sources.md`, `flux-git.md`, `feuille-de-route.md`, `dependances.md`, `sql/` |
| `.claude/` | Agents (`agents/`) et skills (`skills/`) |

**Avant de toucher une zone du site, charger son skill.** Chaque zone a le sien (`zone-…`, `ui-…`, `site-…`, `base-…`, `sources-…`, liste dans `docs/equipe.md`). Il porte les invariants et les choix du propriétaire que les tests épinglent.
Le skill d'une zone n'est proposé qu'après la lecture d'un fichier de cette zone (champ `paths`). Avant, pour un brief ou une analyse, on lit directement `.claude/skills/<nom>/SKILL.md`.

## Commandes (depuis `client/`, Node ≥ 22.12)

```bash
npm install
npm run dev        # http://localhost:4321 — relancer après l'ajout d'un NOUVEAU fichier de contenu
npm run serveur    # le service (http://127.0.0.1:8787/api/, base vivante dans var/serveur/) : `npm run dev` lui transmet /api/
npm run build      # build statique dans dist/ ; un [[lien]] cassé produit un avertissement [wikilinks]
npm test           # tests (unitaires, service, règles de la base, site construit si dist/ existe)
npm run test:navigateur   # la fiche et les tableaux des pages dans un vrai navigateur, sur le site construit (voir plus bas)
npm run db:extrait # l'extrait du jour du site de dev (var/extrait/maverick-dev.db) ; le build, les pages et les tests le lisent par MAVERICK_CONTENU
npm run db:check   # puis db:pages-check, db:doc, db:migrate (sur un extrait : MAVERICK_CONTENU)
HIDE_EXAMPLES=1 npm run build   # version à montrer, sans les pages `status: example`
```

Déploiement sous un sous-chemin : `SITE_BASE=/MaverickCenter/ SITE_URL=https://… npm run build`.

## La fiche dans un vrai navigateur

`client/test/navigateur/` ouvre la fiche de personnage dans un vrai navigateur sans fenêtre, sur le site construit et le vrai service (base neuve dans un dossier temporaire, en-têtes de `deploy/nginx.conf`). Il voit ce que le faux DOM ne voit pas : la mise en page sur téléphone, un fichier vraiment choisi ou téléchargé, le clavier, la politique de contenu. Il ouvre aussi la page Boucliers (`boucliers.test.mjs`) : composer un bouclier de plusieurs matériaux, son adresse, le clavier, l'améliorer sur un téléphone, ses tableaux sans colonne coupée, sa liste triée et choisie au doigt ; et la page Armures (`armures.test.mjs`) : ses deux tableaux de matériaux et ses listes sans colonne coupée, une ligne choisie sous chaque forme ; et la page Armes (`armes.test.mjs`) : le tableau « Armes élémentaires » et ceux des familles sans colonne coupée, leurs filtres et une arme choisie sous chaque forme. Les pages de race (`races.test.mjs`) montrent tous les regards entre leurs peuples, et tous les tableaux écrits en Markdown toutes leurs colonnes (`tableaux-ecrits.test.mjs`) ; sur la page Magies (`magies.test.mjs`), la légende de la carte et les noms de ses pastilles se lisent en entier, menu latéral ouvert ou réduit. Les tableaux rendus depuis la base montrent aussi toutes leurs colonnes, du téléphone au grand écran (`ressources.test.mjs`, `bestiaire.test.mjs`, `sorts.test.mjs`, `regles-et-metiers.test.mjs`). En mode modification, un bonus d'un don s'ajoute, se change et se retire sur la page d'une classe et sur celle d'une race, du téléphone au grand écran (`bonus-des-dons.test.mjs`). Le score affiché de chaque compétence est celui du robot Discord (`score-du-robot.test.mjs`), un Fongeoïde qui coche le Mode Hyper voit ses croix se vider et se griser (`mode-hyper.test.mjs`, R528), et la page Paramètres coche ses réglages oui ou non (`parametres.test.mjs`). À lancer après un changement de la fiche, de ces pages ou de `styles/global/tableaux.css` qui touche à l'un de ces points.

Le build demande le contenu : un extrait du site de dev, désigné par `MAVERICK_CONTENU`.

```bash
npm run db:extrait                     # session cloud : NODE_USE_ENV_PROXY=1 npm run db:extrait
export MAVERICK_CONTENU="$PWD/../var/extrait/maverick-dev.db"
npm run build                          # après chaque changement de src/ : ces tests lisent dist/
npm ci --prefix test/navigateur        # une fois ; inutile dans une session cloud, qui a déjà Playwright et Chromium
npm run test:navigateur                # une à deux minutes
```

- **Dans une session cloud**, le `fetch` de Node ignore le proxy, qui ajoute la clé de lecture : sans `NODE_USE_ENV_PROXY=1`, `db:extrait` répond 401. Aucune clé n'est à poser.
- **Le navigateur** est celui de la machine (Chromium des sessions cloud, Chrome, Edge, ou `MAVERICK_NAVIGATEUR`). Ne jamais lancer `playwright install`.
- **Hors de `npm test` et de `test:cible`**, qui ne prennent que `client/test/*.test.mjs`. En CI, le job `navigateur` le lance sur chaque PR, hors du check requis `client` : un échec se lit, il ne bloque pas la fusion.
- **Playwright est à part** (`client/test/navigateur/package.json`) : `client/node_modules` part en entier dans l'installateur (`deploy/installateur/kit.mjs`), pas `client/test`.
- **Un scénario de plus** : seulement ce qu'un test sans navigateur ne peut pas voir. Comparer la page à elle-même avant et après un geste, jamais à un texte du contenu ; attendre un état, jamais une durée. `ouvrirLeSite({ edition: true })` ouvre le mode modification à un Créateur ; `preparer: (db) => …` met la base dans l'état dont le scénario part (une table vidée, par exemple), pour qu'un contenu écrit plus tard sur le site de dev ne le fasse pas échouer.

## Accès aux sources

- **Réseau.** Depuis une session cloud, Discord et `docs.google.com` sont bloqués par la politique réseau (le propriétaire peut les autoriser dans les paramètres de l'environnement), et aucun connecteur Discord n'existe. Ne jamais utiliser un jeton Discord personnel (alternatives : `docs/sources.md`).
- **Copies et originaux.** Les documents Google cités sont des copies dans le Drive du propriétaire, mais **les originaux font foi** pour vérifier une table ou appliquer une mise à jour (R83). Ils se lisent par les connecteurs Google de la session (`tech-sources`).
- **Exports bruts.** Ils ne sont plus dans le dépôt : ils se lisent dans l'archive restaurée (`MAVERICK_SOURCES_RAW`, `docs/sources.md`, « Après le lot 12 ») ou dans l'historique git ; `sources/discord/` reste. La fiche auto corrigée V1.2 est décrite dans `docs/fiche-auto.md`.

## Vision à long terme

Le site doit devenir une source rapide et navigable des règles et du lore. Ensuite, il doit permettre de modifier sorts, dons, classes et races pour remplacer à terme les Google Docs et Sheets. Enfin, il doit simuler des combats pour juger l'équilibrage.

Le NAS est temporaire. `docs/feuille-de-route.md` fixe les exigences : identifiants stables, SQL portable, modifications historisées, règles en données, moteur pur partagé, rien de propre au NAS hors de `deploy/`. Les évolutions voulues y sont numérotées **E1 à E12**, avec leurs questions.

La provenance des données (`famille`, colonnes `origine` et `source_ref`) sera retirée à la 1.0 (décision du propriétaire) : n'y rien investir, ne pas réparer les références incomplètes.
