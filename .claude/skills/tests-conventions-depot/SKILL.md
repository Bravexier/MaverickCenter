---
name: tests-conventions-depot
description: "Tests liés au dépôt : contenu fourni obligatoire, registres sortis, exports de sources, production d'essai, essai mécanique des tests (passe C), contrôle du contenu écrit, base remplie, sauvegardes. À charger avant d'écrire ou de corriger l'un d'eux. Règles générales : `tests-conventions`."
user-invocable: false
---

# Tests : dépôt, essai mécanique

Règles générales des tests (état d'import, service, dossiers temporaires) : skill `tests-conventions`.

- **Le dépôt ne porte plus le contenu** (`data/rows`, migrations de données et mixtes, `sources/raw` : retirés). Tout test lit le contenu fourni (`MAVERICK_CONTENU`, l'extrait du site de dev) : la CI lance `npm test` sous l'extrait, obligatoire. Plus de test de nature « dépôt », ni de liste `LIT_LE_DEPOT_PAR_NATURE`, `RETIRES_AVEC_*`, `testRetire*`, `aide-sortie-du-contenu`.
- **Registres sortis.** Un registre de migration retiré que des tests d'invariants lisent encore se lit par `test/aide-registres-sortis.mjs#registreDeMigration(nom)` (gardé dans `test/fixtures/registres-sortis.json` : ids, clés, balises, cellules, jamais un texte de règle), jamais par `data/migrations/<nom>.json`. `data/references/` reste : ce que le code qui tourne lit d'un registre (skill `base-sqlite-migrations`). `aide-textes-reecrits.mjs#textesReecrits` refuse des fragments `avant`/`apres` manquants.
- **Exports de sources.** Un test qui lit des exports passe par `dossierDesExportsDonne` (`tools/sources/dossier-des-exports.mjs` : `--raw` ou `MAVERICK_SOURCES_RAW`, plus de défaut dans le dépôt) et se saute sans eux.
- **Production d'essai.** `test/aide-production-d-essai.mjs` pose une production publiée, son attestation et la référence `{ production, propre }` du service : les tests de la page Mise à jour (`serveur-mise-a-jour-*`) l'utilisent, jamais une copie de master.
- **Essai mécanique** (`scripts/essai-mecanique-tests.mjs`, `docs/essai-mecanique-des-tests.md`) : chaque fichier de test est lancé seul sur plusieurs contenus ; la passe C (l'extrait du site de dev, comme la CI) est le critère de fin, tout échec y est rouge ; les passes D et S n'existent plus ; variantes V1 à V4.
  - Les variantes sont des saisies fidèles au site (service ou trace `saisie`), sur ce que `edition-modele.mjs` rend modifiable seulement : un test qui casse sur une Vn fige une valeur modifiable. V5 (hors des voies du site) est informative ; la preuve qu'une donnée n'est pas modifiable est un test de refus par `enregistrer` (`serveur-edition-nom-de-magie`).
  - `kit-suffit-au-build.test.mjs` fait un vrai build (~1 min) et tourne dans toutes les passes ; si `node_modules` est un lien, il refait la racine du kit.
  - `--passe <P> --controles` construit le site dans la copie et y lance les tests du site construit.
- **Aucune PR n'écrit de contenu** : `controle-du-contenu-ecrit` accepte le retrait des données (`scripts/migrations-retirees-lot-12.mjs`, liste inerte), puis refuse tout ajout sous `data/rows/` et `sources/raw/` et toute migration de données (`REFUS_DES_DONNEES`) ; `docs/flux-git.md`, « Contenu écrit à la main ».
- **Base remplie.** `client/scripts/base-remplie-lib.mjs` génère une base avec fiches, journal et historique (le contrôle des migrations et `test/aide-structure-sur-place.mjs` l'importent ; `annulerLesMigrations(db)` défait la structure des migrations livrées depuis `NUMERO`, calculé : une migration de structure nouvelle ne demande rien à ces tests). Les migrations livrées à ces tests sont `aide-structure-sur-place.mjs#LIVRAISON` (`lireLesMigrations(LIVRAISON)`, jamais la valeur par défaut : `data/schema.sql` est le plancher et la livraison est une copie). `aide-structure-sur-place.mjs#baseDesRegles` vide les tables et colonnes ajoutées depuis `NUMERO` (une table que le site remplit ne fait pas rougir l'essai) et suit les colonnes de `personnage` et `utilisateur`.
- **Sauvegardes** (`deploy-sauvegardes*.test.mjs`). `test/aide-sauvegardes.mjs` fournit un monde factice, un faux docker et un restic espion ; les tests restic se sautent sans restic, ceux de bash, sqlite3 et flock aussi.
- **Discord** (`deploy-discord`). Sautés sous Windows (`SEUL_LINUX`) ; le test « refus sans rien modifier » y échoue sur l'import du faux docker (`ERR_UNSUPPORTED_ESM_URL_SCHEME`), sans lien avec le code : seule la CI (Linux) les vérifie.
