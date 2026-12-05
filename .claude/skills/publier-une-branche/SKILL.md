---
name: publier-une-branche
description: "Publier un travail selon le flux Git du projet — branche feature/<nom> parlante depuis origin/dev, rebase automatique et conflits résolus juste après le dernier commit, push avec reprises, puis PR vers dev ouverte, corrigée automatiquement et fusionnée par la session principale. Préchargé par tech-publication ; à charger par la session principale avant d'ouvrir, de corriger ou de fusionner une PR."
---

# Publier une branche

Règles du propriétaire, en détail dans `docs/flux-git.md` (code : `tools/flux-git/`, workflows `garde-branches.yml`, `livraison.yml`, `ci.yml`).

## La branche (`tech-publication`)

- **Création.** Après `git fetch --prune origin` :
  - `feature/<nom>` depuis `origin/dev`, pour une PR vers `dev` ;
  - `hotfix/<nom>` depuis `origin/master`, pour une PR vers `master`, seulement à la demande du propriétaire ; il ne porte ni contenu ni structure (rien dans `data/rows/`, `data/migrations/`, `data/schema.sql`) ni `data/paquet.json` (règle `correctif-urgent`).

  Toute autre branche poussée est supprimée par la garde (`claude/…`, `dev/…`, `main`…). `dev/…` ne peut même pas exister à côté de `dev`.
- **Le nom.** `<nom>` dit l'évolution ou le correctif, en minuscules et tirets (`feature/npm5-info-apres-titre`). Jamais le nom aléatoire que propose l'environnement (`feature/awesome-pascal-…`) : renommer la branche avant le premier push (`git branch -m`).
- **Les commits.** Ils contiennent les fichiers du lot que donne le chef, registres des chefs compris (`docs/decisions-regles.md`, `docs/sql/a-valider.md`…). Les messages disent quoi et pourquoi, en français ou en anglais comme l'historique. Une décision appliquée porte « décision » (`consigner-une-decision`). Jamais de fichier fabriqué (`client/src/content/wiki/`, `var/`, `dist/`), ni `data/rows/` : c'est une copie du site de dev (contrôle `controle-du-contenu-ecrit`), sauf l'export des tables que nomme une migration de structure du lot. Ni `data/paquet.json` : il ne change que dans un commit du workflow de mise à jour (règle `paquet-a-la-main`, active : `actif` dans `tools/flux-git/bascule-2.json`).
- **La version.** Ne jamais modifier celle de `client/package.json` : le bot la tient après chaque fusion.
- **Juste après le dernier commit, et avant chaque push**, même sans conflit. La base est `origin/dev`, ou `origin/master` pour un hotfix.
  1. `git fetch --prune origin`, puis reprendre les commits que la branche distante aurait reçus (`resoudre-un-conflit`, étape 1) ;
  2. si la base a bougé (`git merge-base --is-ancestor <base> HEAD` échoue), et seulement à son tour (« L'ordre de passage »), `git rebase <base>`. La branche de refusion de `master` dans `dev` ne se rebase jamais (`docs/flux-git.md`) ;
  3. résoudre les conflits aussitôt : mécaniques par `tech-publication`, schéma, migration et sens par leur auteur (`resoudre-un-conflit`) ;
  4. après un rebase, donner le recouvrement (`npm run test:cible -- --apres-rebase --liste`, sans rien lancer) : vide, on pousse ; sinon le chef le fait passer par `tech-qualite` avant le push (`choisir-les-tests`) ;
  5. pousser.

  **Jamais de fusion de la base dans la branche.** La seule exception est la refusion de `master` dans `dev`, décrite dans `docs/flux-git.md`.
- **Le push.** Après un `git fetch --prune origin` juste avant : `git push -u --force-with-lease origin <branche>` la première fois, `git push --force-with-lease origin <branche>` ensuite. Le push forcé de SA PROPRE branche (`feature/<nom>` ou `hotfix/<nom>` créée par nous) après un rebase est TOUJOURS autorisé (choix du propriétaire, 2026-10-29) : on ne le lui redemande pas. Sans `--force-if-includes` : cette forme n'est pas dans la liste autorisée de `.claude/settings.json`. Jamais de push forcé sur `dev`, `master` ni sur la branche d'un autre, jamais `--force` ou `-f` seuls, jamais de rebase d'une branche qui n'est pas la nôtre. Branche distante supprimée (le bot la retire après une fusion) : il n'y a plus rien à écraser, un push simple (`git push -u origin <branche>`) la recrée. En cas d'erreur réseau, jusqu'à 4 reprises, après 2 s, 4 s, 8 s puis 16 s.
- **Le rapport** donne : la branche, le commit, le résumé du diff (`git diff --stat <base>...HEAD`), et s'il y a eu un rebase, le recouvrement à tester, la pointe d'avant le rebase (`--avant <sha>`) et les fichiers résolus à la main (`resoudre-un-conflit`).

## L'ordre de passage

Règle du propriétaire (`CLAUDE.md`, « Git ») : éviter une suite de rebases quand `dev` avance sous plusieurs sessions.
- **L'ordre** : parmi les PR ouvertes vers `dev` dont les fichiers se recoupent, numéro croissant. Une PR sans recouvrement n'attend personne : elle est fusionnée dès que sa CI est verte.
- **Exception** : demande explicite et urgente du propriétaire → cette PR passe en tête, les autres s'alignent derrière elle sans changer leur ordre entre elles.
- **Qui impose** : la session principale (seule à avoir les outils GitHub). Elle liste les PR ouvertes vers dev et leurs fichiers, calcule les recouvrements, et pose UN commentaire par PR concernée : l'ordre complet, et « ne rebase ni ne pousse avant la fusion de #N ; ensuite un seul rebase sur dev à jour ». Elle n'en repose un que si l'ordre change. Les autres sessions le reçoivent par leur abonnement à leur PR.
- **Chaque PR, à son tour** : un seul rebase sur l'état actuel de dev, le recouvrement (`--apres-rebase --liste`, passé par `tech-qualite` s'il n'est pas vide), push, CI, fusion par la session principale, qui prévient la suivante (commentaire « à toi »).
- **Pas de rebase « pour suivre dev » pendant l'attente.** Si la PR en tête est bloquée (CI rouge qu'elle corrige, ou plus de réponse), la session principale le dit au propriétaire plutôt que de réordonner seule.
- **Commentaires GitHub** : footer d'attribution habituel.

## La PR (session principale)

- **Ouverture.** Ouvrir la PR `feature/<nom>` → `dev` par les outils GitHub de la session, en français : quoi et pourquoi, contrôles passés. S'abonner à son activité.
- **Fusion.** Une fois la CI verte (les cinq checks requis, R282 et R305 : `docs/flux-git.md`), la fusionner sans attendre le propriétaire, par « Create a merge commit » (ni squash, ni rebase). C'est une consigne permanente.
- **Gel des fusions** (`gel-des-fusions`, check requis, R305 ; `docs/flux-git.md`, « Gel des fusions pendant une mise à jour »). Tant qu'un run de `mise-a-jour.yml` tourne, ce check est rouge sur toute PR vers `dev` ou `master`, sauf pour les fusions du workflow : ce n'est pas un défaut de la PR, on ne la corrige pas. Une fois la mise à jour finie, la session principale relance le job (« Re-run »), puis fusionne.
- **Correction automatique.** Une CI rouge, une revue, un conflit ou un constat d'un robot se corrigent sans attendre le propriétaire, jusqu'à la fusion (`corriger-une-pr`). La session confie l'événement au `leader-technique`, et la correction est poussée par `tech-publication`.
- **Ce qui ne se fait qu'à la demande du propriétaire :** une livraison `dev` → `master`, un hotfix → `master`. Jamais `[V: X+1]` de soi-même : le passage en 1.0 est son signal.
- **Après la fusion**, le bot supprime la branche. Une suite de travail repart d'une nouvelle branche, depuis `origin/dev` à jour.
