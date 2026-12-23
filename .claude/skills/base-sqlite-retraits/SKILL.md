---
name: base-sqlite-retraits
description: "Retirer ou refaire une colonne, une table ou une vue de la base (migrations 0135 à 0139, 0150 à 0154, repères, type et synonymes, copies pures retirées, tables refaites) : déclaration dans tables-de-la-base.mjs, tests à compteurs, rejeu des lots passés. À charger avant une migration qui retire ou refait de la structure."
paths: ["client/src/lib/tables-de-la-base.mjs", "client/test/db-0135-*.test.mjs", "client/test/db-0136-*.test.mjs", "client/test/db-0137-*.test.mjs", "client/test/db-0138-*.test.mjs", "client/test/db-0139-*.test.mjs", "client/test/db-0150-*.test.mjs"]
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
- `DROP COLUMN` échoue quand un index, un UNIQUE ou un CHECK de la table cite la colonne : on refait la table.
- Une garde qui lit du texte passe par une vue temporaire, supprimée avant le `DROP`.
- Un nom de table ne doit pas égaler un nom d'index.
- Un test de retrait défait la structure sur la base d'import (patron `db-0150-copies-pures.test.mjs`) ; une migration antérieure rejouée dans un test demande de remettre d'abord les colonnes retirées.
- Un CHECK qui cite une colonne retirée se redit par un déclencheur `BEFORE INSERT` et `BEFORE UPDATE` avec `RAISE(ABORT, …)`, plus un déclencheur sur la table lue (0151, cas 9) ; le message se traduit dans `GARDES_DE_LA_BASE` (skill `zone-edition`).
- Déclencheurs 0166 `ethnie_descriptif_ajout`/`_maj` et `race_don_ethnie_ajout`/`_maj` : refusent un descriptif stocké pour une ethnie à don (erreur `ethnie_descriptif_deja_dans_le_don`, traduite dans `GARDES_DE_LA_BASE`).
- Les 14 tables de copies pures (0150, 0151) sont dans `COLONNES_DE_CONTENU_RETIREES` ; test du rejeu : `serveur-edition-lots-passes-copies-pures.test.mjs`.
- Un lot passé qui nomme une colonne retirée reste rejouable : le rejeu et l'annulation le traduisent (comme en 0137).
- Un test qui rejoue une migration refaisant `materiau_armure` ou `ingredient_alchimie` (ex. 0148 dans `db-0146-garde-fous.test.mjs`) retire d'abord les six déclencheurs de la 0151 (`materiau_armure_type_ajout`, `materiau_armure_type_maj`, `materiau_type_armure`, `ingredient_alchimie_majeur_ajout`, `ingredient_alchimie_majeur_maj`, `ressource_section_majeur`), puis les recrée à l'identique après : sinon « no such table: main.materiau_armure ».

## Invariants
- Repères et retrait des colonnes (chantier 4 des mots-clés, `docs/chantier-retrait-des-colonnes.md` ; tests `db-0135-reperes.test.mjs`, `db-0136-retrait-des-colonnes.test.mjs`) : 0135 crée `repere` (`mot_cle_id` clé primaire `ON DELETE CASCADE`, `nom`, `adresse`, `definition`, `couleur`, `icone`, contraintes recopiées de l'ancien `mot_cle`), vide. 0136 retire de `mot_cle` `libelle`, `url`, `description`, `couleur`, `icone` (table refaite par `mot_cle__0136`, pas par `DROP COLUMN`) : restent `id`, `cle`, `verrou`, `monnaie_id`. Définition, couleur et icône passent sur `page` ou `sort` (colonnes `definition`, `couleur`, `icone` nouvelles, R309 (14) et (17)), les autres mots-clés gardent leurs cinq valeurs dans un repère ; un mot-clé a un repère si et seulement s'il n'a ni page ni sort (`db:check` : `mot_cle_sans_element`, `repere_en_double`). `v_mot_cle` est refaite sur l'élément, sans l'adresse.
- Type et synonymes (0137, `docs/chantier-type-et-synonymes.md` ; test `db-0137-type-et-synonymes.test.mjs`) : `mot_cle.categorie_id` (`NOT NULL`, `ON DELETE RESTRICT` ; table refaite par `mot_cle__0137`, index `mot_cle_par_categorie`) remplace `mot_cle_categorie` ; `synonyme` (exactement un de `page_id`, `sort_id`, `repere_id`, `ON DELETE CASCADE` ; `libelle`, `libelle_cle` UNIQUE sur toute la base, `ordre` ; ids gardés) remplace `mot_cle_synonyme`. Vue `v_mot_cle_synonyme` : le mot-clé d'un synonyme, par l'élément. Une garde arrête la migration si un mot-clé n'a pas exactement une catégorie ou si un synonyme n'a pas d'élément. Les lignes anciennes du journal gardent le nom des tables retirées : le rejeu et l'annulation les traduisent (skills `zone-edition-rejeu`, `zone-edition-lots`).
- Vues sans lecteur (R325, migration 0138) : 0138 retire les six vues que rien ne lisait (`v_arme_composee`, `v_armure_piece`, `v_metier_recette`, `v_potion`, `v_ingredient_possible`, `v_ressource_recette`).
- Tables calculées retirées (R326, 0139) : `lien`, `lien_candidat`, `page_fts`, `entite_fts`, vues `lien_a_creer` et `lien_page`. Un test qui rejoue une migration antérieure à 0139 et touche `lien` passe par `aide-migration-rejouee.mjs#executerUneAncienneMigration`.
- `classe_annexe` et ses 2 index sont retirés (0153) ; colonnes retirées : `classe_annexe_entree.annexe_rang`, `monstre_id` et `rang` des valeurs de capacité, `monstre_id` et `attaque_rang` des types d'attaque (0154).
- Retraits de la race (0162, 0163) : tables `race_magie_onglet` (devenue `race_magie.rang_onglet`) et `race_onglet` (fondue dans `race`) ; colonnes `sante`, `vitesse_terre`, `don_base_brut`, `don_base_nom`, `don_base_type`, `don_base_effets` de `race` (les deux premières servies par `COLONNES_CALCULEES.race`). `lib/lignes-d-avant-0163.mjs` traduit les lots passés, comme ci-dessous.
- Une clé qui change de forme se traduit par `client/src/lib/lignes-d-avant-0154.mjs` AVANT le retrait des colonnes : les lots passés restent rejouables et annulables (comme 0137, 0150). `classe_annexe` n'a pas de traduction : ces lots sont refusés au contrôle.

- Retraits de 0165 (R401) : tables `arme_elementaire_type` et `arme_elementaire_type_degats`, colonne `arme_famille.type_elementaire_id` (déclarés dans `tables-de-la-base.mjs`, `arme_elementaire` refaite). `personnage_arme.type_degats_choisi` reste, inerte et remise à NULL : la retirer reconstruirait une table de fiches.
- Retraits de 0168 (R366) : colonnes `classe.maitrise_arme`, `maitrise_armure`, `inventaire_depart`, `bouclier_classe_max` (rendues par `v_classe_depart`), `classe_maitrise_arme.arme_cle` et `sauf_cle` (remplacées par les familles). `lib/lignes-d-avant-0168.mjs` traduit les lots passés ; la clé de lot de `classe_objet_depart` est `(classe_id, rang, option)`, son `id` n'y figure pas.

## Tests
`db-0135-reperes`, `db-0136-retrait-des-colonnes`, `db-0137-type-et-synonymes`, `db-0138-retrait-de-six-vues`, `db-0139-retrait-fts-et-liens`, `db-0150-copies-pures`, `db-0166-armes-elementaires-r401`, `serveur-edition-lots-passes-copies-pures`, `lignes-d-avant-0154`.
