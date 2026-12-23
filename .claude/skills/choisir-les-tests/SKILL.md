---
name: choisir-les-tests
description: "Quels tests lancer en local : un passage par lot, en fin de lot ; au-delà de 100 fichiers choisis par npm run test:cible, seuls ceux écrits ou modifiés par le lot et les *-html des pages touchées, la suite entière passant en CI avant fusion. À charger avant de lancer des tests pour un lot, un correctif ou un rebase."
user-invocable: false
---

# Choisir les tests à lancer

**Principe.** En local, les tests ne passent qu'**une fois par lot, par `tech-qualite`, en fin de lot**, avec les contrôles de `controles-avant-rendu`, avant la validation du `leader-technique` (demande du propriétaire). La CI lance la suite entière : c'est le filet.

## Compter d'abord : le seuil de 100

Depuis `client/`, sur tout le diff du lot :

```
npm run test:cible -- --liste | grep -E '^Tests choisis|^Suite entière|^  client/test/.*\.test\.mjs$'
```

Elle donne le nombre de tests choisis (ou « Suite entière ») et ceux que le lot écrit ou modifie.

- **Plus de 100, ou « Suite entière »** (le cas courant ; demande du propriétaire) : en local, seulement les tests que le lot écrit ou modifie (sauf supprimés) et ceux du site construit de la zone (`*-html` des pages touchées), par `node --test test/<fichier> …`. Pas `--fichiers`, qui ajoute les tests qui les citent. Les `*-html` exigent `npm run build` (sans `dist/` ils se sautent, sur un vieux `dist/` ils jugent l'ancien code) ; `npm run pretest` ne suffit qu'aux tests qui ne lisent pas `dist/`. Puis la PR s'ouvre, la CI passe la suite entière, et la fusion attend la CI verte.
- **100 au plus** : `npm run test:cible` (tests des fichiers modifiés : imports transitifs, tests qui citent le fichier, règles de `scripts/tests-cibles-regles.mjs`).

Le seuil vaut pour tout passage (fin de lot, après correction, rebase, circuit court ou direct). Il ne réduit que les tests, pas les contrôles (build, `db:check`, migrations…).

## Quoi lancer

| Situation | Commande |
| --- | --- |
| Fin de lot | Selon le seuil. Un correctif commence par un test qui échoue, écrit par son auteur. |
| **Après une correction** | Les tests en échec (CI ou local) et ceux du diff de la correction : `npm run test:cible -- --fichiers <fichiers corrigés>`. Au-delà du seuil : `node --test` sur les tests en échec, toujours, même ni écrits par le lot ni `*-html`, sur ceux que la correction écrit ou modifie et sur les `*-html` de la zone. |
| Voir sans lancer | `npm run test:cible -- --liste`, et `--pourquoi <test>` pour la raison d'un choix. |
| **Simple rebase** (conflit sur Git) | `tech-publication` ne lance rien : il donne le **recouvrement** (fichiers changés par la base et par le lot) par `npm run test:cible -- --apres-rebase --liste`. Vide : il pousse, marqueurs de conflit vérifiés. Il rapporte la pointe d'avant le rebase (`ORIG_HEAD` ne reste pas fiable) et les fichiers résolus à la main. Sinon `tech-qualite` passe ce seul jeu, sous le même seuil : `npm run test:cible -- --apres-rebase --avant <sha> [--fichiers <fichiers résolus à la main>]`. |
| Rendu changé : un `.astro`, un style (`src/styles/**`) ou `public/**` | La sélection choisit tous les tests qui lisent `dist/` (règle `rendu`). `npm run build` d'abord. |
| `client/package.json`, verrou npm, `astro.config.mjs`, `.nvmrc`, `tsconfig.json` | « Suite entière » (règle `outillage`) : passage réduit. |
| Fichier qu'aucune règle ne couvre | « Suite entière » : passage réduit ; elle dit d'ajouter une règle. |
| Index des décisions modifié | `npm run decisions:index -- --verifier`. |

- **Les auteurs** (`tech-front`, `tech-back`, `tech-db`, `tech-sources`) ne lancent que le fichier de test qu'ils écrivent ou corrigent (`node --test test/<fichier>`), jamais `npm test` ni `test:cible`. `tech-skills` ne lance aucun test.
- **Un test ne se relance que** si un fichier qu'il couvre a changé, ou une fois réparé l'environnement qui l'a fait échouer.
- Les tests lisent l'extrait du jour du site de dev (`MAVERICK_CONTENU`, obligatoire) : un lot de changements n'y est qu'une fois appliqué.

**Circuit court.** Le `leader-technique` fait ce passage lui-même, une fois, juste avant de relire.

## Le rapport

`tech-qualite` donne les fichiers considérés, le nombre de tests choisis et pourquoi, le résultat et, au-delà du seuil, ce qui est laissé à la CI. Jamais un test sauté ou désactivé pour obtenir du vert.

## Affiner la politique

Ses règles (`client/scripts/tests-cibles-regles.mjs`) se changent par un lot relu :
- **La CI échoue sur un test que la sélection n'avait pas choisi** (`--pourquoi <test>`) : ajoute la règle qui l'aurait choisi (fichier modifié → test), et un cas dans `test/tests-cibles.test.mjs`. Seule façon d'élargir. Un test choisi mais laissé à la CI n'est pas un manque.
- **Un test choisi à tort, systématiquement** : resserre la règle qui le choisit, avec son cas de test.
