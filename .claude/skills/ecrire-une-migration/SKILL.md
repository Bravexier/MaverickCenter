---
name: ecrire-une-migration
description: "Changer la structure de la base par une migration data/migrations/NNNN-<nom>.sql (`npm run db:controler-migrations`) : structure seule, jamais de données, appliquée sur place par le service du site de dev ; doc, contrôles et test. À charger par tech-db avant tout changement de data/schema.sql."
---

# Écrire une migration

Un changement de structure passe par une migration, et une migration ne porte que de la structure. Un contenu (texte, valeur, ligne) se propose en lot de changements sur le site de dev (skills `modifier-une-page-wiki`, `zone-edition-lots`). Le service du site de dev applique la migration sur place au démarrage, après un essai sur une copie (skill `zone-service`) ; la production, sans marqueur, refait sa base depuis les règles. Détail : `docs/sql/remplissage.md` (« Changer le schéma ») et `docs/sql/conception.md` §10.1.

1. **Le schéma.** Modifier `data/schema.sql` : une colonne ajoutée se place **en dernier**, et `PRAGMA user_version` monte d'un cran. Commenter chaque table ou colonne nouvelle comme ses voisines.
2. **La migration.** Écrire `data/migrations/NNNN-<nom>.sql`, numérotée au-dessus du `user_version` de `data/schema.sql` (le plancher de structure), puis du dernier fichier. Ce qu'une migration mixte laisse au code qui tourne vit dans `data/references/` (fichiers de référence, sans texte de règle : skill `base-sqlite`). Le fichier ne gère ni transaction ni PRAGMA.
   - Une migration additive se contente d'un `ADD COLUMN` nullable ou d'une nouvelle table.
   - Une migration cassante écrit son SQL explicite (table reconstruite, valeurs recopiées). Une vue qui lit la table reconstruite se retire avant, puis se recrée à l'identique après le renommage : SQLite refuse sinon `RENAME` (exemple : `0132-connexion-discord.sql`, vue `v_personnage_visible`).
   - Une migration qui supprime des lignes retire elle-même leurs dépendants : `serveur/structure-sur-place.mjs` suspend les clés étrangères pendant le bloc, donc aucune cascade ne joue, et refuse la migration si `PRAGMA foreign_key_check` trouve une ligne orpheline.
3. **L'application.** Plus de `db:migrate` ni de `migrer.py` : la migration ne réécrit aucun fichier de contenu. Le service du site de dev l'applique sur place au démarrage (`serveur/structure-sur-place.mjs`, essai sur une copie, structure comparée à `data/schema.sql`). Contrôle avant le push : `npm run db:controler-migrations -- --base origin/dev --contenu <extrait.db>` (règles de l'étape 6, puis la migration jouée sur l'extrait ; `--sans-essai` pour les règles seules) et les tests qui l'épinglent.
4. **La doc**, depuis `client/` : `npm run db:doc` (régénère `docs/sql/structure.md` et `apercu.md`). **Les contrôles** (`db:check`, `db-export-pages --verifier`, `db:doc -- --check`, `npm run test:cible`) sont passés par `tech-qualite` en fin de lot (`controles-avant-rendu`) : l'auteur ne lance que le fichier de test qu'il écrit (`node --test test/<fichier>`).
5. **Les suites dans le code.**
   - Une table ajoutée se range dans le registre de l'API (`client/src/lib/ressources/` ou `HORS_RESSOURCE` : `zone-api-rest`).
   - Toute table nouvelle se classe dans `client/src/lib/tables-de-la-base.mjs` (contenu, propre au site ou calculée ; `TABLES_DE_REGLES` pour les règles) : sinon `test/tables-de-la-base.test.mjs` échoue. Une table des sections 13, 14 ou 15 va en plus dans ses listes (`zone-fiches-base`, `zone-edition`).
   - Une migration qui retire une table de contenu l'ajoute à `lib/tables-de-la-base.mjs#TABLES_DE_CONTENU_RETIREES` : la production la porte et l'atteste jusqu'à sa mise à jour. Sinon le site de dev dit que la production ne publie pas ce qu'elle atteste (`pas_appliquee`) et la mise à jour est refusée (409). Test : `serveur-attestation`. Ce n'est pas `TABLES_RETIREES` (`lib/fiche-format.mjs`, tables de la section 13).
   - Elle doit passer des deux façons : sur place, sur la base du site de dev (base source), et par reconstruction, sur la production (`COLONNES_RETIREES`, `TABLES_RETIREES`, conversions : `zone-service`). La migration change déjà l'empreinte des règles : `VERSION_DE_LA_RECONSTRUCTION` ne monte que si le CODE de reconstruction change sans les règles (skill `zone-service`, « Reconstruction »).
   - Le compteur de tables, de vues et de clés étrangères suit dans `base-sqlite` et dans les tests qui l'épinglent.
   - Une migration qui change `page`, `alias`, `source` ou `page_source` corrige `data/pages-d-exemple.sql` à la main (fichier figé, plus de script : skill `base-sqlite`). `test/pages-d-exemple.test.mjs` en garde la forme.
6. **Les règles des jobs `controle-des-migrations` et `controle-du-contenu-ecrit`**, checks requis (R282 ; détail : `docs/flux-git.md`, « Règles des migrations » ; code `client/scripts/controler-les-migrations*.mjs`) :
   - Une migration fusionnée ne se modifie, ne se renomme ni ne se supprime : pour corriger, on en écrit une nouvelle. Ni `BEGIN`, `COMMIT`, `END`, `ROLLBACK` ni `PRAGMA`.
   - À partir de 0130, une migration de structure (avec du DDL) ne porte aucun texte de règle : ses seuls littéraux sont des codes, des nombres et NULL, y compris dans `ADD COLUMN … DEFAULT` et `CREATE TABLE … AS SELECT`. Des données nécessaires : la structure par migration, puis les données par un lot de changements sur le site de dev.
   - Une migration sans DDL est « de données » : refusée (`controle-du-contenu-ecrit`, `REFUS_DES_DONNEES`, sous l'interrupteur `bascule-1.json`, allumé ; il accepte le retrait des migrations de données par `scripts/migrations-retirees-lot-12.mjs`, liste inerte). Aucun fichier ne s'ajoute sous `data/rows/` ni `sources/raw/` (`docs/flux-git.md`, « Contenu écrit à la main »).
   - Un `RENAME` de table ou de colonne exige, dans la même migration, les `UPDATE` de `modification`, `historique_modification`, `lot_de_changements` et `numero_donne`.
   - Elle doit passer sur la base remplie du merge-base sans perdre de fiche ni de journal (`db:controler-migrations`, étape 3).
7. **Le test.** Un test dans `client/test/` épingle la migration (ce qu'elle change, et la décision R… si elle en applique une). `tech-qualite` le relit avec la grille `revue-sql`.

Le dépôt ne porte aucun contenu : `data/rows`, les migrations de données et mixtes retirés n'existent plus ; un contenu se dépose sur le site de dev.
