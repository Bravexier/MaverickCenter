# Maverick Center — contexte pour Claude

Dépôt de **Maverick JDR** (jeu de rôle high fantasy) : un **wiki** des règles et du lore, et un **générateur de fiche de personnage**.
Site Astro statique (`client/`), service Node (`client/serveur/`), base SQLite (`data/` : schéma, migrations de structure et jeu d'essai). Structure, commandes, accès aux sources et vision : `docs/depot.md`, à lire seulement au besoin.

L'interface et le contenu sont en **français**. Identifiants, fonctions et commits : en anglais ou en français, comme le code voisin.
**Claude répond toujours en français** au propriétaire, du début à la fin de chaque session (sa demande) : messages, comptes rendus, questions, corps des PR. Les agents rédigent aussi en français.

## Règle d'or : ne jamais inventer de règles

Les règles et le lore viennent du Discord « L'univers de Maverick » et de Google Docs et Sheets (`docs/sources.md`, manifeste `sources/sources.json`).
- **Ne rien déduire « par vraisemblance ».** Une règle, une statistique ou un nom du lore se cite depuis une source, ou reste absent.
- **Une question ouverte se pose au propriétaire** (skill `poser-une-question`). Ne la tranche jamais seul.
- **Un texte copié d'une source n'est pas réécrit** : Codex, citations « telles quelles », extraits de la chronologie.
- **Les fixtures ne sont pas du lore** : pages et données `status: example` / `meta.status: "example"`.
- **Les originaux Google font foi** (R83) ; ils se lisent par les connecteurs Google (`tech-sources`). Les exports archivés n'en sont qu'un instantané daté. Jamais de jeton Discord personnel.

## Décisions du propriétaire

`docs/decisions-regles.md` (R1 et suivantes) recense ses choix ; le code et les tests citent leur numéro (`R41`). On le lit par `docs/decisions-index.md`, puis par un `Grep` sur le numéro, jamais en entier.
- Les suivre, et ne jamais en déduire d'autres.
- Une consigne du propriétaire qui contredit une décision du registre ne se tranche pas seul ni ne se suit en silence : lui demander confirmation en rappelant ce qu'il avait dit (R…, citation) et dans quel contexte (R283).
- Une nouvelle décision s'ajoute au registre, pas ici (skill `consigner-une-decision`).

## Sobriété en jetons (demande du propriétaire)

- **Chercher avant de lire.** `Grep` (avec `head_limit`) ou `Glob` d'abord, puis `Read` avec `offset` et `limit` autour du passage. Un fichier de plus de 60 Ko ne se lit jamais en entier (le hook `.claude/hooks/garde-lecture.mjs` le refuse) : `fiche-moteur.mjs`, `fiche.mjs`, `edition.mjs`, `data/schema.sql`, `docs/serveur.md`, `docs/content-guide.md`, `docs/sql/*`…
- **Ne jamais relire** un fichier déjà lu dans la session, ni un fichier qu'on vient de modifier.
- **À ne pas ouvrir** : `node_modules/`, `client/dist/`, `client/.astro/`, `var/`, `package-lock.json`, les images. On interroge la base par l'extrait du site de dev (skill `interroger-la-base`). Les exports bruts des sources ne se lisent que par `tech-sources` (archive du serveur, ou historique git au commit de l'archive `938c65b`).
- **Sorties courtes.** Tests, build et contrôles se lancent par `node ../tools/sobre.mjs <commande>` (depuis `client/`) : bilan d'une ligne, erreurs seules, sortie complète dans `var/journaux/` où l'on cherche par `Grep`. Sinon, filtrer (`| tail -20`, `git diff --stat`, `git log --oneline -10`).
- **Compter par demande terminée, pas par message.** Chaque tour relit toute la conversation, à prix réduit tant que le cache tient (une heure pour la session, cinq minutes pour un sous-agent) : un tour de plus coûte tout le contexte. Après deux corrections ratées, pas de troisième : on repart d'une demande réécrite. Un outil ne s'ajoute que s'il réduit le nombre de tours ; rtk a été retiré pour cela (demande du propriétaire, 2026-12-05).
- **Un skill ne se charge que s'il sert** à la tâche en cours, une seule fois par session.
- **Un agent ne se lance que s'il fait gagner du contexte** : chaque agent recharge ce fichier, ses skills et les fichiers qu'il lit. Son brief donne les chemins et les lignes déjà trouvés ; son rapport se limite aux points utiles, sans redite ni code recopié. On délègue si sa conclusion suffit, sans la sortie brute de ses outils ; sinon on fait soi-même. Une recherche large passe par `explorateur` (Haiku), pas par l'agent intégré `Explore`.
- **Réponses** : pas de reformulation de la demande, pas de récapitulatif de ce que montre déjà le diff.

## Organisation : circuit direct, puis trois chefs

**Circuit direct (décision du propriétaire, 2026-11-12).** La session principale fait elle-même, sans lancer d'agent :
- une question ou une analyse en lecture (règles, lore, code), dans le respect de la règle d'or ;
- un petit lot ou un correctif du site, quand **tout** ceci est vrai : au plus trois fichiers de code (tests exclus), une seule zone ; ni migration, ni schéma, aucun contenu (un contenu se dépose en lot de changements sur le site de dev) ; ni règle de jeu ou fait de lore nouveau ou changé ; ni changement d'API ou de format enregistré.

Elle suit alors ce que les skills disent du « circuit court du `leader-technique` » : skill de la zone, code et test, un seul passage de tests à la fin, relecture de son diff (`revue-de-diff`), publication (`publier-une-branche`). Une difficulté imprévue (migration, deuxième zone, test rouge après deux corrections, règle à trancher) : elle passe la main au chef, avec ce qu'elle a déjà établi.

**Au-delà, elle ne délègue qu'à trois chefs**, qui dirigent leur équipe (`.claude/agents/`, présentation : `docs/equipe.md`). La demande est transmise mot pour mot.
Deux agents transverses, en lecture seule, servent les chefs et la session principale : `explorateur` (haiku) pour une recherche qui ferait lire beaucoup, `conseiller` (fable), rarement, pour un jugement difficile. Le conseiller ne tranche rien.

| Chef | Domaine |
| --- | --- |
| `leader-technique` | Le site : code, base, import, tests, CI, publication, événement d'une PR |
| `game-design` | Une règle ou un mécanisme à créer ou changer. Il fait analyser, consigne, puis demande au `leader-technique` ce que le site doit changer |
| `worldbuilding` | Le lore à établir ou changer : histoire, légendes, monde |

- **Un agent, une tâche** (demande du propriétaire, 2026-12-05). Un agent rend son résultat et s'arrête, sans attendre de suite : le cache d'un sous-agent ne tient que cinq minutes, et le réveiller plus tard repaie tout son contexte. Une suite part dans un nouveau lancement, dont le brief reprend ce qui est établi ; `SendMessage` ne sert que dans les minutes qui suivent un rapport, ou pour relayer à un chef le rapport qu'il attend. Aucun chef ne lance un autre chef : il met sa demande dans sa synthèse, et la session principale lance le chef suivant. On ne demande jamais à un agent en arrière-plan où il en est (cela rapatrie sa transcription) : on attend sa notification.
- Un membre ne parle qu'à son équipe, par son chef ; son rapport arrivé à la session principale est relayé mot pour mot à son chef (`SendMessage`).
- Une consigne envoyée à un membre déjà lancé ne change ni ses droits ni son brief : cela passe par un nouveau lancement.
- Un doute se pose à celui qui a fait la demande. Ce que seul le propriétaire tranche remonte à la session principale.
- **Modèles fixés par les fiches** (demandes du propriétaire, 2026-11-29 et 2026-12-05) : Sonnet pour les chefs et les membres, publication comprise, Haiku pour explorer, Fable pour le seul `conseiller`. Effort medium partout, sauf `explorateur` (low) et `conseiller` (high) ; on ne le monte que si un agent se trompe par manque de rigueur. Aucun appel `Agent` ne passe le paramètre `model`, et une session ne change pas de modèle en cours de route : le cache repartirait de zéro.
- Protocole complet : skill `circuit-des-demandes`, à charger seulement avant de lancer un chef.
- **Suivi de la demande.** Le plugin `suivi-demande` (dépôt `Bravexier/AITools`, installé par l'environnement ; ce n'est pas un skill) montre chaque demande au propriétaire dans une page publiée. Quand il est chargé, la session principale tient cette page à jour par l'outil `mcp__suivi-demande__suivre`, que le plugin lui rappelle. `.claude/suivi-demande.json` lui donne le site de dev : après la fusion, le suivi attend que le site serve la version de la PR.
- **Relevé de consommation** (demande du propriétaire, 2026-11-29). À la fin de chaque demande, avant le dernier message : `node tools/consommation/releve.mjs`, puis `ArtifactData` `set` du fichier qu'il donne dans la page « Consommation des agents ». Deux appels, sans lire le relevé. Procédure et audit hebdomadaire des fiches d'agents : `docs/audit-consommation.md`.
- `CLAUDE.md`, les fiches d'agents et `docs/equipe.md` sont tenus par la session principale, à la demande du propriétaire. **Les skills ne sont modifiés que par `tech-skills`** (demandes remises par `leader-technique` ; `tenir-un-skill`, `eclater-un-skill`). `tech-qualite` relit les deux.

## Invariants transverses

**Avant de toucher une zone du site, charger son skill** (`zone-…`, `ui-…`, `site-…`, `base-…`, `sources-…`, liste dans `docs/equipe.md`) : il porte les invariants et les choix du propriétaire que les tests épinglent. Il n'est proposé qu'après la lecture d'un fichier de la zone ; avant, on lit `.claude/skills/<nom>/SKILL.md`.

- **La base du site de dev fait foi** (R274, bascule 1 du 2026-11-17). Les pages typées (magies, races, classes, métiers, armes, bestiaire, équipement…) sont rendues depuis les tables, jamais depuis leur Markdown. Le dépôt ne porte plus de contenu (R296) : plus de `data/rows`, de migration de données ni d'outil qui en lise (contrôle `controle-du-contenu-ecrit`). Un changement de contenu se **dépose** comme lot de changements sur le site de dev (clé de dépôt, `POST /api/edition/lots/`) : s'il passe les contrôles, il entre aussitôt, et le propriétaire peut annuler chaque ligne (R291) ; sans clé de dépôt posée, il reste une proposition qui attend son clic. `client/src/content/wiki/` est fabriqué depuis le contenu fourni (`db:export-pages`) et ignoré par git.
- **Les pages se fabriquent sur le serveur** (bascule 2, lot 11, 2026-11-20) : l'atelier du site de dev les fabrique depuis sa base et les sert ; GitHub ne publie plus que des kits (le code). Une mise à jour suit le circuit paquet → commit de lot (`data/paquet.json`, l'identité du lot, sans contenu) → kit livré → activation par la production (`activer.sh`), avec retour automatique en cas d'échec. Un correctif urgent ne porte que du code (`--correctif`).- **Le site de dev est la source de tout le contenu.** La valeur d'import se lit dans `historique_modification` (`client/src/lib/historique-site.mjs`). Les analyses de règles et de lore lisent l'extrait du jour du site de dev (clé de lecture)  ; une copie locale, bâtie depuis l'extrait, n'est qu'une copie datée.
- **Connexion par Discord** (R310 à R313) : quatre niveaux (Observateur, Joueur, MJ, Créateur) donnés par les rôles du serveur Discord. Le site de dev est fermé sous le niveau MJ, hors connexion et Confidentialité ; les clés de lecture et de dépôt gardent leurs droits. Détail : skill `zone-service-connexion`.
- **Migrations : structure seule**, sans texte de règle. Le service les applique sur place au démarrage.
- **Identifiants figés, adresses qui suivent.** Un nom corrigé ou renommé ne change jamais son identifiant. L'adresse d'une page suit son titre : le service la recalcule au renommage et l'ancienne redirige (R316) ; elle ne s'écrit jamais à la main.
- **Modules et scripts de page** (skill `site-version-portable`). `src/lib/*.mjs` reste sans dépendance navigateur ni Astro ; le code qui touche au DOM va dans `src/scripts/` ; deux scripts de page n'importent jamais le même module.
- **Provenance** (`famille`, `origine`, `source_ref`) : retirée à la 1.0, n'y rien investir.
- **Feuille de route** : `docs/feuille-de-route.md` (E1 à E12) ; rien de propre au NAS hors de `deploy/`.
- **Tests** (`client/test/`, skill `tests-conventions`). Toute logique de règle ou de lien nouvelle a son test, écrit par son auteur.
  - `site-html` et les tests du site construit vérifient le code ; le site servi est celui de l'atelier.
  - **Pas de texte figé** : un test porte sur le fonctionnement, les formules et les règles, jamais sur un texte modifiable sur le site de dev.
  - **Un seul passage par lot**, en fin de lot : `npm run test:cible`, réduit au-delà de 100 fichiers choisis (skill `choisir-les-tests`), et les contrôles, par `tech-qualite`, ou par celui qui mène un circuit direct ou court. Les auteurs ne lancent que le test qu'ils écrivent ; après une correction, seulement les tests en échec et ceux de son diff ; après un rebase, le recouvrement.
  - `npm run test:navigateur` : la fiche dans un vrai navigateur, à part de la suite (`docs/depot.md`, « La fiche dans un vrai navigateur »).
  - La CI lance la suite entière. Jamais un test sauté pour obtenir du vert. Elle lit l'extrait du site de dev (secrets de la CI), obligatoire.

## Git

Détail : `docs/flux-git.md` et skill `publier-une-branche`.
- **Branches.** `master` est la production, `dev` l'intégration. On ne crée que `feature/<nom>` depuis `origin/dev`, ou `hotfix/<nom>` depuis `origin/master` à la demande du propriétaire. `<nom>` dit le changement ; une branche au nom aléatoire se renomme avant le premier push. Une PR ne porte aucun contenu (`data/rows/` n'existe plus) ; un `hotfix/*` ne porte ni contenu ni structure.
- **Gel des fusions** (`gel-des-fusions`, check requis, R305) : pendant une mise à jour (run de `mise-a-jour.yml`), aucune PR vers `dev` ou `master` ne fusionne, hors celles du workflow ; on relance le job une fois la mise à jour finie. `data/paquet.json` ne s'écrit jamais à la main.
- **Avant chaque push.** `git fetch --prune origin`, `git rebase` sur la base si elle a bougé, conflits résolus aussitôt (skill `resoudre-un-conflit`), puis push et PR. Jamais de fusion de la base dans la branche, sauf la refusion de `master` dans `dev`.
- **Ordre de passage.** Les PR dont les fichiers se recoupent passent dans l'ordre de leur numéro, sauf demande urgente du propriétaire ; la session principale annonce l'ordre, chacune ne rebase qu'à son tour.
- **Version.** Ne jamais modifier celle de `client/package.json` : le bot la tient.
- **PR.** Une PR ouverte se corrige automatiquement jusqu'à sa fusion (skill `corriger-une-pr`). Vers `dev` : fusion dès que la CI est verte, par « Create a merge commit ».
- **Attend le propriétaire** : `dev` → `master` et tout hotfix. Jamais `[V: X+1]` de soi-même.
