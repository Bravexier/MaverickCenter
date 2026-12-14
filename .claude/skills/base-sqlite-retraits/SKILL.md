---
name: base-sqlite-retraits
description: "Retirer ou refaire une colonne, une table ou une vue de la base (migrations 0135 à 0139, repères, type et synonymes, copies pures retirées, tables refaites) : déclaration dans tables-de-la-base.mjs, tests à compteurs, rejeu des lots passés. À charger avant une migration qui retire ou refait de la structure."
paths: ["client/src/lib/tables-de-la-base.mjs", "client/test/db-0135-*.test.mjs", "client/test/db-0136-*.test.mjs", "client/test/db-0137-*.test.mjs", "client/test/db-0138-*.test.mjs", "client/test/db-0139-*.test.mjs"]
user-invocable: false
---
# Base SQLite : retirer ou refaire de la structure

Noyau : skill `base-sqlite`. Écrire une migration : skill `ecrire-une-migration`. Autres invariants de migration : skill `base-sqlite-migrations`.

## Leçons du retrait des colonnes copiées (une ligne chacune)
- Un retrait (table ou colonne) se déclare dans `lib/tables-de-la-base.mjs` : `test/tables-de-la-base.test.mjs` le compare au schéma.
- Une extension de ressource nouvelle entre dans `COLONNES_INTERNES` (`serveur/edition-journal.mjs`) et `EXTENSIONS_DE_RESSOURCE` (`lib/composants-db.mjs`).
- Une table refaite change l'ordre de `sqlite_master` : rien ne doit en dépendre.
- Les tests à compteurs bougent avec les tables : `donnees`, `debug-schema`, `serveur-debug-tables`, `debug-page`.
- Un test de migration part de la « base d'avant » (le plancher, `test/aide-structure-sur-place.mjs`) : la migration doit s'y appliquer, y compris sur les colonnes qu'elle retire.
- Une table `WITHOUT ROWID` n'a pas d'ordre d'insertion : toujours un `ORDER BY` explicite.
- Un lot passé qui nomme une colonne retirée reste rejouable : le rejeu et l'annulation le traduisent (comme en 0137).

## Invariants
- Repères et retrait des colonnes (chantier 4 des mots-clés, `docs/chantier-retrait-des-colonnes.md` ; tests `db-0135-reperes.test.mjs`, `db-0136-retrait-des-colonnes.test.mjs`) : 0135 crée `repere` (`mot_cle_id` clé primaire `ON DELETE CASCADE`, `nom`, `adresse`, `definition`, `couleur`, `icone`, contraintes recopiées de l'ancien `mot_cle`), vide. 0136 retire de `mot_cle` `libelle`, `url`, `description`, `couleur`, `icone` (table refaite par `mot_cle__0136`, pas par `DROP COLUMN`) : restent `id`, `cle`, `verrou`, `monnaie_id`. Définition, couleur et icône passent sur `page` ou `sort` (colonnes `definition`, `couleur`, `icone` nouvelles, R309 (14) et (17)), les autres mots-clés gardent leurs cinq valeurs dans un repère ; un mot-clé a un repère si et seulement s'il n'a ni page ni sort (`db:check` : `mot_cle_sans_element`, `repere_en_double`). `v_mot_cle` est refaite sur l'élément, sans l'adresse.
- Type et synonymes (0137, `docs/chantier-type-et-synonymes.md` ; test `db-0137-type-et-synonymes.test.mjs`) : `mot_cle.categorie_id` (`NOT NULL`, `ON DELETE RESTRICT` ; table refaite par `mot_cle__0137`, index `mot_cle_par_categorie`) remplace `mot_cle_categorie` ; `synonyme` (exactement un de `page_id`, `sort_id`, `repere_id`, `ON DELETE CASCADE` ; `libelle`, `libelle_cle` UNIQUE sur toute la base, `ordre` ; ids gardés) remplace `mot_cle_synonyme`. Vue `v_mot_cle_synonyme` : le mot-clé d'un synonyme, par l'élément. Une garde arrête la migration si un mot-clé n'a pas exactement une catégorie ou si un synonyme n'a pas d'élément. Les lignes anciennes du journal gardent le nom des tables retirées : le rejeu et l'annulation les traduisent (skills `zone-edition-rejeu`, `zone-edition-lots`).
- Vues sans lecteur (R325, migration 0138) : 0138 retire les six vues que rien ne lisait (`v_arme_composee`, `v_armure_piece`, `v_metier_recette`, `v_potion`, `v_ingredient_possible`, `v_ressource_recette`).
- Tables calculées retirées (R326, 0139) : `lien`, `lien_candidat`, `page_fts`, `entite_fts`, vues `lien_a_creer` et `lien_page`. Un test qui rejoue une migration antérieure à 0139 et touche `lien` passe par `aide-migration-rejouee.mjs#executerUneAncienneMigration`.

## Tests
`db-0135-reperes`, `db-0136-retrait-des-colonnes`, `db-0137-type-et-synonymes`, `db-0138-retrait-de-six-vues`, `db-0139-retrait-fts-et-liens`.
