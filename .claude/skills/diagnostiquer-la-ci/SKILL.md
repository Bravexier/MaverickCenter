---
name: diagnostiquer-la-ci
description: "Diagnostiquer un échec de la CI ou d'un contrôle local (reproduire, trouver la cause, distinguer ce qui vient de la PR de ce qui vient de la base, jamais de test sauté). À charger par tech-qualite ou leader-technique quand un check est rouge."
user-invocable: false
---

# Diagnostiquer une CI rouge

Les jobs sont décrits dans `.github/workflows/ci.yml` (`tests` en 8 lots, `site`, `client` qui constate leur résultat, `controle-des-migrations`, `controle-du-contenu-ecrit`, `gel-des-fusions`) et dans `garde-branches.yml` (le check `regles-de-branches`, job `pull-request`). Checks requis (R282, R305 pour le gel) : `client` (donc tous les lots et le site), `regles-de-branches`, `controle-des-migrations`, `controle-du-contenu-ecrit`, `gel-des-fusions`. Un `client` rouge se lit dans le journal du lot (`tests (i/8)`) ou de `site` en échec. Un run annulé sur une PR : un commit plus récent l'a remplacé, rien à corriger. Le commit « chore: version » du bot n'a pas de run sur `dev` (`paths-ignore`) : lire celui du commit de fusion. Un gel rouge n'est pas un défaut de la PR : un run de `mise-a-jour.yml` tourne ; on relance le job une fois ce run fini (skill `corriger-une-pr`). Les règles de branches sont dans `docs/flux-git.md`.

**Le contenu lu par la CI** (R278 ; détail : `docs/flux-git.md`, « Contenu lu par les tests »). Le dépôt ne porte plus le contenu : les tests et le build lisent l'extrait du site de dev, obligatoire pour toute PR (pas de repli).
- Seul le job `extrait-du-site-de-dev` porte `MAVERICK_EXTRAIT_CLE`. Il ne lance pas npm et exécute le `db-extrait.mjs` de la branche de base, jamais celui de la PR.
- L'artefact est chiffré (`MAVERICK_CONTENU_CHIFFREMENT`, openssl aes-256-cbc pbkdf2) et gardé un jour. Les jobs `tests` et `site` n'ont que la phrase de chiffrement, à l'étape `dechiffrement`.
- Les étapes `dechiffrement` et `contenu` ne sont pas des contrôles (`CONTROLES_DE_LA_CI` les ignore).
- `ci.yml` a un `schedule` nocturne (cron `23 3 * * *`) sur `dev`, la branche par défaut : seuls `extrait-du-site-de-dev`, `tests`, `site` et `client` tournent, les autres jobs sont sautés (`github.event_name != 'schedule'`). Un run nocturne rouge signale que le contenu du jour casse un test (`docs/flux-git.md`, « Contenu lu par les tests »).
- Secret `MAVERICK_EXTRAIT_CLE` absent (PR d'un fork), site de dev injoignable après les essais ou délai dépassé : le job `extrait-du-site-de-dev` est rouge, rien d'autre n'est jugé. Un test rouge se lit d'abord avec la date de l'extrait (résumé), puis « Rebasez la branche sur dev » si le site de dev a une migration de plus que la branche.

1. **Le journal.** La session principale fournit, par les outils GitHub, le journal du job et l'état du même check sur le dernier commit de `dev`. Garder l'erreur exacte, le test et le fichier.
2. **Reproduire en local** sur la tête de la branche, en commençant par le **seul fichier de test en échec** (`node --test test/<fichier>`), avec la même commande que le job pour le reste (`npm run build` puis les tests `*-html`, `db:check`…). Une fois la correction faite, seulement les tests en échec et ceux du diff de la correction (`npm run test:cible -- --fichiers <fichiers corrigés>`, sous le seuil de `choisir-les-tests`), pas toute la sélection ni la suite entière.
3. **Est-ce la PR ?**
   - Le même check est-il rouge sur `origin/dev` ? Si oui, l'échec vient de la base. Le dire avec la preuve. S'il existe un correctif (une PR ouverte, un revert), le reporter dans la branche ; il deviendra sans effet une fois la base corrigée.
   - Sinon, l'échec est à la PR : trouver la cause racine dans le diff.
4. **« Flaky » n'est pas une cause.** On ne relance un job que dans trois cas : il est mort avant tout test (checkout, installation, machine perdue) ; il est passé sur ce même commit ; ou on confirme un échec venu de la base. Une fois au plus. Un second échec est réel. C'est la session principale qui relance, à la demande du `leader-technique`.
5. **Jamais** sauter, désactiver ni mettre en quarantaine un test. Jamais de commit vide ni de PR refermée et rouverte pour relancer la CI.
6. **Le rapport** donne : le check, l'erreur, la cause (`fichier:ligne`), la correction proposée et le membre qui la fait : l'auteur de la zone (`tech-front`, `tech-back`, `tech-db`, `tech-sources`), ou `tech-qualite` pour un test transverse ou une aide. Puis `tech-publication` pousse la correction après un rebase. La boucle se répète d'elle-même jusqu'à la fusion (`corriger-une-pr`).
