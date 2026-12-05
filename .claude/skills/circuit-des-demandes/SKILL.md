---
name: circuit-des-demandes
description: "Protocole des trois chefs (leader-technique, game-design, worldbuilding) et de leurs équipes : un agent, une tâche ; routage, briefs, rapports, relances, questions au propriétaire, profondeur. À charger par la session principale et par chaque chef avant de répartir un travail."
---

# Circuit des demandes

## Routage (session principale)

La session principale ne lance que les trois chefs (`docs/equipe.md`) et leur transmet la demande du propriétaire **mot pour mot**, avec ce qu'elle sait déjà (fichiers, PR, échanges précédents).

| Demande | Chef qui pilote |
| --- | --- |
| Règle ou mécanisme du jeu à créer, changer, vérifier, expliquer (sorts, dons, races, objets, combat, fiche) | `game-design` |
| Lore : histoire, chronologie, nations, factions, dieux, temples, légendes, cohérence du monde | `worldbuilding` |
| Le site : affichage, bug, base, import, outils, tests, CI, publication | `leader-technique` (**circuit court** si c'est un petit lot : il fait tout lui-même, voir sa fiche) |
| Événement d'une PR (CI rouge, revue, conflit) | `leader-technique` |

Un agent, une tâche (demande du propriétaire) : le cache d'un sous-agent tient 5 minutes ; le réveiller par `SendMessage` plus tard repaie tout son contexte. Aucun chef n'en lance un autre.

Une demande mixte est pilotée par le chef du domaine d'origine. Sa synthèse dit ce qu'il attend des autres chefs, et la session principale les lance. Une simple question dont la réponse est dans le contexte ou dans un fichier connu n'a pas besoin d'un chef.

**Un seul lot qui écrit à la fois** dans l'arbre de travail : deux migrations prendraient le même numéro, et deux passages de tests se gêneraient. La seconde demande qui écrit attend la première. Des analyses en lecture peuvent tourner.

## Circuit d'une règle (demande du propriétaire)

1. La session principale confie la demande à `game-design`.
2. `game-design` cadre : sources, décisions R… en jeu, domaines touchés. Il ne lance que les membres concernés, chacun avec un brief.
3. Chaque membre analyse son domaine et rend un rapport (`format-de-rapport`).
4. `game-design` en fait une spécification unique : la règle exacte, sa source ou les mots du propriétaire, les valeurs, ce qui change. Il consigne la décision s'il y en a une (`consigner-une-decision`).
5. Si le site doit changer, la synthèse de `game-design` donne la spécification ; la session principale lance `leader-technique` avec elle, mot pour mot, comme cahier des charges.
6. `leader-technique` fait réaliser le travail jusqu'à la branche poussée (lot de changements pour le contenu, code, tests, relecture de `tech-qualite` comprise), puis rend son rapport à la session principale.
7. La session principale lance de nouveau `game-design`, dans un nouveau lancement, avec la spécification et la liste des fichiers changés : il rend le verdict de conformité. Un écart repart au `leader-technique` par la même voie. La PR s'ouvre après un verdict conforme.

Le lore suit le même circuit avec `worldbuilding`. Un travail purement technique part directement à `leader-technique`.

**Une décision de contenu** (valeur, texte, nom, ligne) s'applique par un lot de changements déposé sur le site de dev (skill `modifier-une-page-wiki`), jamais par un fichier du dépôt ni par une migration : il entre aussitôt dans la base s'il passe les contrôles, le propriétaire pouvant annuler chaque ligne (R291) ; sans clé de dépôt posée, il reste une proposition qui attend son clic.

**Contrôle du fond.** Un lot technique peut changer une valeur, un texte ou un nom de règle ou du lore sans venir d'une spécification de `game-design` ou de `worldbuilding` : lot de changements, réimport, texte d'une page. `leader-technique` signale le lot dans sa synthèse (domaine, fichiers ou lot). La session principale le fait juger par le chef du domaine, avant d'ouvrir la PR : il fait vérifier le lot (sources, décisions R…) par le membre concerné et rend son verdict, conforme ou à corriger avec les R… en cause.

Une saisie du propriétaire sur le site de dev n'est pas jugée (le site est la source du contenu) ; au plus en tire-t-on des questions.

**L'ordre des vérifications.** Ce verdict, ou la conformité vérifiée par le chef qui a commandé, passe **après** la relecture de `tech-qualite` et avant l'ouverture de la PR. Une correction faite ensuite (écart de conformité, CI rouge) a sa propre relecture courte, limitée à son diff.

## Le rôle d'un chef

- **Cadrer avant de lancer.** Lire juste ce qu'il faut pour découper. `game-design` et `worldbuilding` n'ont pas Bash : le `leader-technique` leur fournit, dans son rapport, la liste des fichiers changés et `git diff --stat`, et ils lisent les fichiers par Read.
- **Ne lancer que les membres utiles.** Les tâches dépendantes partent dans l'ordre : le résultat de l'une va dans le brief de la suivante. Les analyses en lecture seule partent en parallèle (plusieurs appels `Agent` dans un même message). Le mode de lancement : puce « Les membres qui passent en arrière-plan ».
- **Un seul arbre de travail.** Deux membres qui écrivent ou qui lancent des outils ou des contrôles se suivent, jamais en même temps : le passage de tests refabrique les pages du wiki depuis l'extrait. Les analystes interrogent l'extrait du jour (`interroger-la-base`), qui n'est jamais réécrit pendant qu'ils lisent.
- **Écrire un brief autonome :**
  - l'objectif ;
  - le périmètre (fichiers, tables, pages), avec les sections ou plages à lire pour un gros document : `decisions-regles.md` (243 Ko), `content-guide.md` (195 Ko), `serveur.md` (167 Ko) et `character-generator.md` (124 Ko) ne se lisent jamais en entier. On repère les titres par `grep -n '^## '`, puis on lit par plage ; pour les décisions, `docs/decisions-index.md`, puis le numéro par Grep ;
  - ce qui est déjà établi ;
  - le livrable attendu ;
  - les contraintes : décisions R…, choix du propriétaire, skill de zone à charger. Le skill d'une zone n'est proposé qu'après la lecture d'un fichier de la zone : le brief donne donc son chemin (`.claude/skills/<nom>/SKILL.md`), que le membre lit au besoin.

  Ne pas recopier `CLAUDE.md`, que chaque agent reçoit.
- **Relayer entre membres.** Les membres d'une équipe se parlent par leur chef : il transmet à l'un ce dont il a besoin du travail de l'autre. `SendMessage` à un membre seulement dans les cinq minutes qui suivent son rapport ; sinon un nouveau lancement, dont le brief reprend ce qui est établi (constats, chemins, lignes). Une petite correction, le chef la fait lui-même s'il en a l'outil.
- **Répondre aux doutes.** Un membre bloqué rend un rapport qui finit par ses questions. Le chef y répond (même règle des cinq minutes) ou, sinon, pose la question à celui qui lui a fait la demande.
- **Les membres qui passent en arrière-plan.** Un chef lance ses membres avec `run_in_background: false`. Un travail long passe pourtant en arrière-plan, et son rapport arrive alors à la session principale, pas au chef.
  - **Le chef** rend un point d'étape court : ce qui est fait, le membre attendu, et ce qu'il fera de son rapport. Il ne devine jamais un rapport qu'il n'a pas reçu.
  - **La session principale** lui transmet le rapport mot pour mot, dès qu'il arrive. On ne demande jamais à un agent en arrière-plan où il en est (cela rapatrie sa transcription) : on attend sa notification.
- **Synthétiser.** Le chef rend une synthèse, pas la copie des rapports. Elle contient : ce qui est fait (fichiers, décisions, branche), ce qui reste, les questions ouvertes, et qui doit agir ensuite.

## Entre chefs

Aucun chef ne lance un autre chef (demande du propriétaire). Ce qu'un chef attend d'un autre va dans sa synthèse ; la session principale lance ce chef, puis relaie la réponse. Une valeur à lire sur un original Google (R83) va aussi dans la synthèse : la session principale la confie au `leader-technique`, qui la fait lire par `tech-sources` (document, onglet, case).

Profondeur : la session principale est au niveau 0, un chef au niveau 1, un membre au niveau 2, la limite (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` = 2).

## Questions au propriétaire

Seul le propriétaire tranche une règle, un nom ou un choix d'affichage absent des sources et des décisions (règle d'or). La question remonte : membre → chef → session principale. La session principale la pose avec `AskUserQuestion`, puis transmet la réponse mot pour mot au chef (nouveau lancement si son rapport date de plus de cinq minutes). Format et registre : skill `poser-une-question`.

## Publication

Tout fichier modifié du dépôt se publie, y compris les registres qu'écrivent les chefs (`docs/decisions-regles.md`, `docs/sql/a-valider.md`, `docs/sql/orthographe-a-valider.md`).
- **Les fichiers des chefs.** Un chef qui a écrit en donne la liste au `leader-technique`. Ils partent avec le lot technique qui applique la décision, ou seuls si le site ne change pas.
- **La branche.** `tech-publication` commite. Juste après le dernier commit, il rebase sur la base et résout les conflits (`resoudre-un-conflit`), puis pousse.
- **La PR.** La session principale ouvre la PR vers `dev`, s'y abonne et la fusionne une fois la CI verte (`publier-une-branche`).
- **Correction automatique.** Les événements de la PR (CI rouge, conflit, revue) arrivent à la session principale, qui les confie aussitôt à `leader-technique`. La PR se corrige sans attendre le propriétaire, jusqu'à la fusion (`corriger-une-pr`).

**Le travail commence sur sa branche.** Avant le premier fichier écrit d'un lot, `tech-publication` crée la `feature/<nom>` depuis `origin/dev` à jour : le schéma part du dernier commit, et le numéro d'une migration se lit dans l'arbre.

**Les skills n'ont qu'un seul rédacteur : `tech-skills`** (demande du propriétaire), zones et procédures comprises. Un auteur qui ajoute ou change un invariant ou un choix du propriétaire le signale dans son rapport (« skill `x` — ce qui change — pourquoi — où »). Le `leader-technique` réunit ces demandes et les envoie en un seul appel en fin de lot ; `tech-skills` décide aussi s'il faut condenser ou éclater un skill (`eclater-un-skill`). `tech-qualite` relit son diff.

**Les instructions générales** (`CLAUDE.md`, `.claude/agents/`, `docs/equipe.md` hors section « Les skills ») sont tenues par la session principale, à la demande du propriétaire. `tech-qualite` les relit, `tech-publication` les publie.

## Économie

- Un rapport tient en quelques dizaines de lignes : des chemins et des lignes, pas de fichiers recopiés.
- Une seule relecture complète par `tech-qualite`, en fin de lot, puis des relectures courtes (diff de la correction, constats bloquants : `revue-de-diff`) ; une seule vérification de conformité.
- **Un seul passage de tests par lot** (demande du propriétaire), par `tech-qualite`, en fin de lot, avant la validation du `leader-technique` : les tests pertinents (`choisir-les-tests`) et les contrôles (`controles-avant-rendu`), dans le même tour que la relecture. Les auteurs ne lancent que le test qu'ils écrivent. Les reprises sont limitées aux tests en échec et à ceux du diff de la correction, ou au recouvrement d'un rebase.
- La synthèse d'un chef finit par une ligne de suivi : circuit, membres lancés, relances, arrière-plan. Le coût se mesure avec elle.
- Un chef ne refait pas le travail d'un membre. En cas de doute sur un rapport, il confie le point précis à ce membre (relance ou nouveau lancement, voir « Relayer entre membres »).
- Un agent rend son résultat et s'arrête, sans attendre de suite. On délègue si la conclusion suffit, sans la sortie brute des outils.
- Après deux corrections ratées d'un membre, pas de troisième relance : un brief réécrit.
- On compte le coût par demande terminée, pas par message.
