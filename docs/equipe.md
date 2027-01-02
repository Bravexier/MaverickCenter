# L'équipe d'agents

L'organisation est voulue par le propriétaire le 2026-10-22. La session principale ne délègue qu'à **trois chefs**, et chaque chef dirige une équipe de membres spécialisés. Depuis le 2026-11-12, elle traite elle-même les petits lots (circuit direct), pour économiser les jetons.

- **Les agents** sont dans `.claude/agents/`.
- **Les procédures et les connaissances par zone** sont des skills (`.claude/skills/`), chargés seulement par l'agent qui en a besoin.
- **`CLAUDE.md`** garde le contexte commun : il est lu par tous les agents, il reste donc court.
- **Ce document** est la seule présentation de l'équipe. Les consignes détaillées sont dans le fichier de chaque agent, et le protocole dans le skill `circuit-des-demandes`.

## Les chefs

| Agent | Rôle | Écrit | Modèle, effort | Outils |
| --- | --- | --- | --- | --- |
| `leader-technique` | Le site : code, base, import, tests, CI, publication. Répartit, relance, tranche le technique, rend la synthèse. **Circuit court** : un petit lot ou un correctif, il le fait lui-même et ne délègue que sur une difficulté imprévue | un petit lot en circuit court (jamais un skill) | sonnet, medium | Agent, SendMessage, Read, Grep, Glob, Edit, Write, Bash, Skill |
| `game-design` | Les règles du jeu : garant de la règle d'or, consigne les décisions, rédige la spécification, demande au `leader-technique` ce que le site doit changer et vérifie la conformité ; juge le fond d'un lot technique qui touche une règle | `docs/decisions-regles.md`, questions de règles de `docs/sql/a-valider.md` et `orthographe-a-valider.md` | sonnet, medium | Agent, SendMessage, Read, Grep, Glob, Edit, Skill |
| `worldbuilding` | Le lore : histoire, légendes, monde ; consigne les décisions de lore ; juge le fond d'un lot technique qui touche le lore | `docs/decisions-regles.md` (lore), questions de lore de `docs/sql/a-valider.md` et `orthographe-a-valider.md` | sonnet, medium | Agent, SendMessage, Read, Grep, Glob, Edit, Skill |

Chaque chef précharge `circuit-des-demandes`. Les registres qu'écrit un chef sont publiés par `tech-publication`, à sa demande, par le `leader-technique`.

Les instructions générales (`CLAUDE.md`, fiches d'agents, ce document hors sa section « Les skills ») sont tenues par la session principale, à la demande du propriétaire. **Les skills** (procédures comme zones) ne sont modifiés que par `tech-skills` : l'auteur d'un changement signale ce qui doit y entrer dans son rapport, et le `leader-technique` remet les demandes du lot à `tech-skills` en une fois. `tech-qualite` relit les deux, et `tech-publication` les publie.

## Les membres

| Équipe | Agent | Domaine | Écrit | Modèle, effort |
| --- | --- | --- | --- | --- |
| Technique | `tech-front` | Affichage, UX et UI : pages, composants, styles, scripts navigateur, modules de rendu, fiche côté page, version portable | `client/src/` sauf les modules du back, `client/public/`, `astro.config.mjs`, `client/package.json`, `tools/build-artifact.mjs`, docs des pages, ses tests | sonnet, medium |
| Technique | `tech-back` | Service, API, édition et mise à jour du site de dev, modules qui lisent ou écrivent la base, performance, hébergement, CI | `client/serveur/`, `client/scripts/`, les modules de base de `src/lib` (liste fermée dans `leader-technique`), `deploy/`, `.github/`, `tools/flux-git/`, `.gitignore`, `.nvmrc`, `docs/serveur.md`, `api.md`, `flux-git.md`, ses tests | sonnet, medium |
| Technique | `tech-db` | La base : schéma, migrations de structure, vues, index, intégrité, optimisation (le dépôt ne porte plus de contenu) | `data/`, `tools/db/`, `docs/sql/` (hors questions des chefs et rapprochement), ses tests | sonnet, medium |
| Technique | `tech-sources` | Import des sources : originaux Google (R83), exports bruts, importeurs et extracteurs, rapprochement des classeurs | `sources/`, `tools/` (hors `db/`, `flux-git/`, `build-artifact.mjs`), `docs/sources.md`, `codex.md`, `fiche-auto.md`, `sql/rapprochement-classeurs.md`, ses tests | sonnet, medium |
| Technique | `tech-qualite` | Tests et qualité : seul à lancer les tests et contrôles d'un lot, une fois en fin de lot ; relecture indépendante de chaque lot et des instructions, couverture, diagnostic de la CI | `client/test/` : aides, tests transverses (`site-html`, `defilement`, `tableaux`, `infobulles`), tests manquants | sonnet, medium |
| Technique | `tech-skills` | Les skills : seul habilité à les créer, modifier, resserrer ou éclater ; décide s'il faut éclater (`eclater-un-skill`) ; tient la section « Les skills » de ce document | `.claude/skills/**`, la section « Les skills » de ce document | sonnet, medium |
| Technique | `tech-publication` | Git : branche, commits, rebase automatique juste après le dernier commit et résolution des conflits, push | git, et la résolution des conflits mécaniques | sonnet, medium |
| Game Design | `gd-dons` | Classes, spécialités, dons de classe ; monstres et leurs capacités | rien (rapport) | sonnet, medium |
| Game Design | `gd-magies` | Magies, sorts, NM, NPM, coûts, résistances entre magies, invocations | rien (rapport) | sonnet, medium |
| Game Design | `gd-races` | Races, ethnies, peuples, magies innées ; combinaisons race × classe × magie | rien (rapport) | sonnet, medium |
| Game Design | `gd-objets` | Armes, armures, boucliers, accessoires, consommables, bâtons, composants, artisanat, monnaies | rien (rapport) | sonnet, medium |
| Game Design | `gd-mecaniques` | Combat, dégâts, postures, Mode Hyper et Super, altérations d'état, résistances, maladies, glossaire des règles | rien (rapport) | sonnet, medium |
| Game Design | `gd-fiche` | Fiche de personnage et ses règles : création, compétences, acquis, niveaux, métiers, équipement porté, contrôles | rien (rapport) | sonnet, medium |
| WorldBuilding | `wb-chronologie` | Chronologie : événements datés, Impacts, ordre, catégories | rien (rapport) | sonnet, medium |
| WorldBuilding | `wb-nations` | Continents, nations, régions, guildes et ordres, peuples et leurs relations | rien (rapport) | sonnet, medium |
| WorldBuilding | `wb-divinites` | Dieux, primordiaux, cosmologie, temples et cultes, races non jouables, objets légendaires | rien (rapport) | sonnet, medium |
| WorldBuilding | `wb-coherence` | Pertinence globale : contradictions, graphies, lore et règles, relecture de ce que l'équipe livre | rien (rapport) | sonnet, medium |

## Les agents transverses

Demande du propriétaire, 2026-11-17 : chaque modèle à son rôle, Haiku pour explorer et Fable pour conseiller. Ces deux agents sont lancés par les chefs ou par la session principale, jamais par un membre. Ils ne modifient aucun fichier et rendent leur rapport à qui les a lancés.

| Agent | Rôle | Écrit | Modèle, effort | Outils |
| --- | --- | --- | --- | --- |
| `explorateur` | Trouver des fichiers, des passages, des usages ; rendre des `chemin:ligne`, sans conclure | rien (rapport) | haiku, low | Read, Grep, Glob |
| `conseiller` | Avis argumenté sur un jugement difficile : architecture, migration risquée, diagnostic qui résiste, contradiction entre sources à exposer, plan d'un gros lot. Ne tranche rien | rien (rapport) | fable, high | Read, Grep, Glob, Skill |

## Les outils des membres

Chaque agent n'a que les outils de son rôle :
- **Pas de lancement d'agent.** Aucun membre n'a l'outil `Agent`.
- **Analystes.** Les membres de Game Design et de WorldBuilding ont Read, Grep, Glob, Bash (pour lire la base en lecture seule : `interroger-la-base`) et Skill. Ils n'écrivent aucun fichier.
- **Équipe technique.** Read, Grep, Glob, Edit, Write, Bash, Skill.
  - `tech-sources` a en plus `ToolSearch` et les outils Google en lecture seule (Drive, Sheets, Docs), pour les originaux.
  - `tech-publication` n'a que Read, Grep, Glob, Edit (pour résoudre un conflit mécanique) et Bash.
  - `tech-skills` n'a pas d'outil de lancement ni de git ; il lance des scripts (`wc`, `skills-ecarts.mjs`), pas de test.
- **Skills préchargés.** Tous les membres préchargent `format-de-rapport`. Les analystes préchargent aussi `verifier-une-source`, l'équipe technique `tests-conventions`. Quelques membres préchargent en plus le skill de leur rôle : `base-sqlite`, `revue-de-diff`, `publier-une-branche`, `resoudre-un-conflit`, et pour `tech-skills` `tenir-un-skill` et `eclater-un-skill`.

## Choix des modèles

Le critère est le rapport qualité / jetons. Les modèles sont fixés par les fiches (demandes du propriétaire, 2026-11-29 : les modèles les plus efficients ; 2026-12-05 : effort medium et publication en Sonnet) : aucun appel `Agent` ne passe le paramètre `model`.
- **Sonnet** pour les trois chefs et pour tous les membres, publication git comprise : un petit modèle qui s'y reprend sur un conflit coûte plus qu'un modèle moyen. Effort medium pour tous ; on ne le monte que pour l'agent qui se trompe par manque de rigueur, d'après la ligne de suivi.
- **Sonnet aussi** pour la session principale au départ (`model` de `.claude/settings.json`) et pour les agents sans fiche (`CLAUDE_CODE_SUBAGENT_MODEL`).
- **Fable** pour le `conseiller`, consulté rarement : le modèle le plus fort sert aux jugements qui engagent la suite, pas au travail courant.
- **Haiku** pour l'`explorateur` (recherche et lecture), à préférer à l'agent intégré `Explore`. La publication suit un script (`tools/flux-git/etat-branche.mjs` classe l'état de la branche) ; devant un cas que le script ne classe pas, elle s'arrête et le dit (« bloqué ») plutôt que de deviner.
- **L'évaluation** s'appuie sur la « ligne de suivi » que le `leader-technique` ajoute à chaque synthèse (agents lancés, relances, échecs de CI). Un modèle se change quand cette ligne montre des reprises répétées. Elle compte aussi les appels à l'`explorateur` et au `conseiller` : ce dernier peut augmenter la consommation au lieu de la réduire, on l'ajuste selon ce qu'elle montre.

## Le circuit

Le détail est dans le skill `circuit-des-demandes`.

0. **Le circuit direct** (décision du propriétaire du 2026-11-12). Une question, une analyse en lecture, un petit lot ou un correctif du site : la session principale le fait elle-même, sans lancer d'agent (critères et conduite dans `CLAUDE.md`).
1. **Le routage.** Au-delà, la session principale confie la demande, mot pour mot, au chef du domaine :
   - une règle à `game-design` ;
   - le lore à `worldbuilding` ;
   - le site et les événements des PR à `leader-technique`.
2. **Le travail d'équipe.** Le chef cadre et ne lance que les membres concernés, en parallèle si leurs tâches sont indépendantes. Il fait circuler entre eux ce qui touche plusieurs domaines, puis rend une synthèse.
3. **Une règle qui change le site.** La synthèse de `game-design` donne sa spécification ; la session principale la confie au `leader-technique` comme cahier des charges, puis fait vérifier le livré par un nouveau lancement de `game-design`. À l'inverse, un lot technique qui change une règle ou le lore sans spécification passe, avant publication, au chef du domaine pour un verdict.
4. **Côté technique.** Un petit lot suit le circuit court (voir `leader-technique`). Les tests ne passent qu'une fois par lot, par `tech-qualite`, en fin de lot et avant la validation du `leader-technique` : ceux que sélectionne `npm run test:cible` (au-delà de 100 fichiers, seulement ceux que le lot écrit ou modifie et ceux des pages touchées : la CI passe le reste avant la fusion), avec les contrôles (skill `choisir-les-tests`). Les auteurs ne lancent que le test qu'ils écrivent ; une correction ne relance que les tests en échec et ceux de son diff, un rebase que le recouvrement. `tech-qualite` relit le lot dans le même tour. Juste après le dernier commit, `tech-publication` rebase sur la base et résout les conflits (ceux de données ou de sens par leur auteur), puis pousse. La session principale ouvre la PR vers `dev`, la corrige automatiquement avec le `leader-technique` (CI rouge, conflit, revue) et la fusionne dès que la CI est verte.
5. **Les doutes.** Un doute se pose à celui qui a fait la demande. Ce que seul le propriétaire peut trancher remonte jusqu'à la session principale, qui le lui demande. La réponse est consignée (`consigner-une-decision`).

**Un agent, une tâche** (demande du propriétaire, 2026-12-05). Un agent rend son résultat et s'arrête : le cache d'un sous-agent ne tient que cinq minutes, et le réveiller plus tard repaie tout son contexte. Les membres d'une équipe se parlent par leur chef : il relaie, par `SendMessage` dans les minutes qui suivent un rapport, sinon par un nouveau lancement dont le brief reprend ce qui est établi. Aucun chef ne lance un autre chef : il met sa demande dans sa synthèse, et la session principale lance le chef suivant. La profondeur est donc de deux niveaux sous la session principale (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`).

Un seul lot écrit à la fois dans l'arbre de travail, sur sa branche créée d'abord. Deux membres qui écrivent ou lancent des contrôles se suivent, et seules les analyses en lecture partent en parallèle. Le verdict de fond, ou la conformité, passe avant la relecture de `tech-qualite`.

## Les skills

**Procédures :**

| Skill | Pour | Qui |
| --- | --- | --- |
| `circuit-des-demandes` | Routage, briefs, rapports, relances, questions, profondeur | session principale, chefs |
| `format-de-rapport` | Le rapport d'un membre à son chef | membres |
| `poser-une-question` | Une question au propriétaire, et le registre `docs/sql/a-valider.md` | tous |
| `consigner-une-decision` | Ajouter R… à `docs/decisions-regles.md` | `game-design`, `worldbuilding` |
| `verifier-une-source` | Trouver et citer la source d'une règle ou d'un fait du lore | Game Design, WorldBuilding, `tech-sources` |
| `interroger-la-base` | Requêtes SQL en lecture seule | analystes, équipe technique |
| `ecrire-une-migration` | Changer la structure (jamais les données) | `tech-db` |
| `modifier-une-page-wiki` | Changer le contenu : un lot de changements proposé sur le site de dev | `tech-db` |
| `tests-conventions` | Écrire un test | équipe technique |
| `tests-conventions-depot` | Tests de dépôt (contenu fourni obligatoire, registres sortis, exports), essai mécanique, base remplie, sauvegardes | équipe technique (à charger) |
| `choisir-les-tests` | Un seul passage de tests par lot, par `tech-qualite` (`npm run test:cible`, sous le seuil de `choisir-les-tests`) ; reprises et rebase limités | `tech-qualite`, `leader-technique`, `tech-publication`, session principale |
| `tenir-un-skill` | Créer, modifier, resserrer un skill : contenu, budget, format | `tech-skills` |
| `eclater-un-skill` | Décider d'éclater, condenser ou fusionner un skill | `tech-skills` |
| `controles-avant-rendu` | Contrôles d'un lot selon le changement, passés une fois en fin de lot | `tech-qualite` (`leader-technique` en circuit court) |
| `revue-de-diff` | Relire un lot | `tech-qualite` |
| `revue-sql` | Juger du SQL et la base | `tech-db`, `tech-qualite` |
| `diagnostiquer-la-ci` | Une CI rouge | `tech-qualite`, `leader-technique` |
| `publier-une-branche` | Branche, push, PR, fusion | `tech-publication`, session principale |
| `resoudre-un-conflit` | Rebase automatique après le dernier commit et résolution des conflits selon leur nature | `tech-publication`, auteurs appelés sur un conflit |
| `canvas-design` | Créer un visuel ou une affiche (png, pdf) ; skill tiers, texte inchangé | `tech-front`, session principale |
| `theme-factory` | Appliquer un thème à un artefact (diapos, doc, page) ; skill tiers, texte inchangé | `tech-front`, session principale |
| `corriger-une-pr` | Correction automatique d'une PR ouverte jusqu'à sa fusion | session principale, `leader-technique` |
| `relecture-db` | Relire toute la base, section par section | `leader-technique` (avec `tech-db`) |

**Connaissance d'une zone du site.** Ces skills ne sont pas proposés dans le menu `/`, et chacun déclare les fichiers de sa zone (`paths`) :
- **Apparition.** Le skill n'est proposé, et ne peut être invoqué, qu'après la lecture d'un fichier de sa zone. Avant, pour un brief ou une analyse, on lit directement `.claude/skills/<nom>/SKILL.md`.
- **Économie.** Un agent qui ne touche pas une zone ne paie rien pour elle.

Les skills :
- `zone-magies`, `zone-races`, `zone-classes`, `zone-metiers`, `zone-bestiaire` (et `zone-bestiaire-extraction`, l'extracteur du doc et les corrections de l'import) ;
- `zone-equipement`, `zone-armes` (et `zone-armes-edition`, le site de dev), `zone-armures`, `zone-accessoires`, `zone-composants`, `zone-ceinture` ;
- `zone-chronologie`, `zone-guide` (et ses sous-skills `zone-guide-adresses`, anciennes adresses et liens ; `zone-guide-blocs`, blocs tirés de la base et textes réécrits par les migrations), `zone-mots-cles` (et ses sous-skills `zone-mots-cles-service`, ce que le service écrit et refuse sur le vocabulaire ; `zone-mots-cles-ancrage`, un mot-clé par page, sort et type de sort (R309) ; `zone-mots-cles-liens`, liens et couleurs des mots-clés ; `zone-mots-cles-balisage`, l'outil qui balise un mot), `zone-glossaire`, `zone-recherche` ;
- `zone-fiche` (noyau, avec ses sous-skills `zone-fiche-tiroir`, `zone-fiche-acquis`, `zone-fiche-sorts`, `zone-fiche-equipement`, `zone-fiche-armes-legendaires`, `zone-fiche-armure`, `zone-fiche-situation`, `zone-fiche-identite`, `zone-fiche-dons`), `zone-fiche-tableur`, `zone-fiches-base`, `zone-personnages-liste` ;
- `zone-menu`, `zone-accueil`, `zone-galerie`, `zone-archives`, `zone-objets-legendaires` ;
- `zone-service` (et `zone-service-connexion`, la porte d'accès, la connexion Discord et les commandes du robot ; `zone-service-sorties`, le classeur en ligne et Tipeee ; `zone-service-extrait`, l'extrait du contenu et l'attestation de la production ; `zone-service-base-vivante`, la base vivante des fiches, ses retraits et ses conversions), `zone-edition` (et `zone-edition-texte`, l'éditeur de texte et le Markdown ; `zone-edition-maitrises`, les sources de maîtrise d'arme ; `zone-edition-menus`, les menus latéraux et les pages des Règles ; `zone-edition-rejeu`, le rejeu du journal et ses conflits ; `zone-edition-lots`, les lots de changements), `zone-mise-a-jour` (et ses sous-skills `zone-mise-a-jour-paquet`, le paquet, le workflow et les interrupteurs de la bascule 2 ; `zone-mise-a-jour-lots`, la section « Modifications de l'équipe » ; `zone-maintenance`), `zone-api-rest`, `zone-debug-metriques`, `zone-hebergement` (et `zone-hebergement-atelier`, l'atelier du site de dev et le kit de l'installateur de test ; `zone-hebergement-activation`, le gel, la répétition, le kit seul et l'activation de la bascule 2) ;
- l'interface commune : `ui-tableaux`, `ui-infobulles`, `ui-defilement`, `ui-monnaies`, `ui-couleurs` (et `ui-couleurs-theme`, jetons du thème et dérogations), `ui-onglets` ;
- le socle et les données : `site-wiki-liens`, `site-version-portable`, `base-sqlite` (préchargé par `tech-db`, toujours proposé) et ses sous-skills `base-sqlite-migrations` (ce que chaque migration a fixé, proposé à la lecture d'une migration), `base-sqlite-retraits` (retirer ou refaire une colonne, une table ou une vue) et `base-sqlite-migrations-donnees` (texte et données écrits par des migrations passées), `base-orthographe`, `sources-codex`, `sources-rapprochement`.

Chacun garde les invariants (« pièges ») et les choix du propriétaire de sa zone, et renvoie à la section de `docs/` qui la décrit.

## Règles communes

- **Les réponses** sont en français.
- **Jamais de règle inventée.** Une question ouverte se pose au propriétaire.
- **Les livraisons.** `dev` → `master` et les hotfix se font seulement à sa demande.
