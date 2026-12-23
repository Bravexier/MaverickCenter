# Relevé des index et des vues sans lecteur (migration 0145)

Chantier 2 de la correction de la base (2026-12-14). Base lue : extrait du site de dev du **2026-12-14T18:31:59Z** (site 0.8.43, schéma 144 : 221 tables, 32 vues dont `extrait_meta`, propre à l'extrait (le schéma en déclare 31), 463 index dont 214 déclarés et 249 automatiques, 462 clés étrangères).
Après la migration 0145 (schéma 145) : 221 tables, **31 vues** dans l'extrait, dont `extrait_meta` (30 dans `schema.sql`, contre 31 avant), **424 index** (175 déclarés), mêmes 462 clés étrangères. Ce fichier est la référence des chantiers suivants : méthode, preuves, mesures et exceptions.
Les constats d'origine : `relecture-2026-11-19.md` (A7, B4, B8, C1, C2, D1, D2, D4, E2, F3) et `relecture-2026-12-14.md` §3 ligne 2, rejoués sur l'extrait du jour (les relevés cités dataient du schéma 143).

## 1. Méthode

Une preuve rejouable par constat, jamais un jugement sur le nom d'un index.

1. **Les requêtes réelles.** Le SQL émis est relevé en enveloppant `DatabaseSync.prepare` (module chargé par `node --import`, journal des textes distincts) pendant : `db-export-pages` ; le service sur une copie de l'extrait (`MAVERICK_CONTENU`, une liste et trois fiches de chaque ressource de `/api/v1/` et leurs sous-collections, 626 requêtes) ; `npm run build` (1 948 pages) ; `db:check`. S'y ajoutent les chaînes SQL littérales du code (`client/src`, `client/serveur`, `client/scripts`, `tools/`, 1 064 textes, `${…}` remplacé par `?`) et, à part, celles de `client/test/` (3 531). Au total 5 667 textes distincts pour le code, dont 4 684 ont pu être expliqués (les autres : DDL, `PRAGMA`, `INSERT`, 273 fragments ou noms de table construits que l'EXPLAIN refuse).
2. **Le plan de chacune.** `EXPLAIN QUERY PLAN` de chaque texte sur la copie ; un index est « utilisé » s'il apparaît (`USING [COVERING] INDEX`) dans au moins un plan. Un parcours complet d'une table (`SELECT count(*) FROM "t"`, `SELECT * FROM "t"` de la fabrication de l'extrait ou de `db:check`) ne compte pas comme lecteur : n'importe quel index couvrant convient.
3. **Ce qui ne part jamais** : un index UNIQUE ou clé primaire (contrainte), un index qui sert une clé étrangère (vérification à la suppression ou au changement du parent) tant qu'aucun autre ne la sert, et tout index dont un lecteur dynamique existe (`serveur/edition.mjs#synchroniser`, `serveur/controles-du-contenu.mjs`) : le relevé statique ne voit pas les noms de table construits.
4. **Comparaison avant/après** sur deux copies de la même extrait (schéma 144 : arbre `git archive` de `e1bac79` ; schéma 145 : l'arbre de travail) : plans de 4 654 textes, résultats de 3 878 requêtes sans paramètre (ordre compris), 626 réponses de `/api/v1/`, 1 324 pages fabriquées, `db:check`, empreinte de chaque table et vue.
5. **Mesures.** Médiane de ≥ 5 exécutions (7 à 15 selon la lecture), même machine, mêmes conditions, avant et après **alternés** (A/B/B/A) pour écarter la dérive du cache ; un écart sous ±8 % est du bruit (A/B de `chargerMonstres` : −7,7 %, de `chargerComposants` : −7,9 %, sans changement de plan).
6. Les scripts de mesure étaient dans le scratchpad de la session ; chaque preuve ci-dessous donne la requête à rejouer.

## 2. Index retirés (48)

Preuve commune : aucun des 4 684 plans du code ne choisit l'index ; aucun SQL du code, des vues ni des déclencheurs ne filtre ni ne trie sur ses colonnes ; aucun n'est UNIQUE ni ne sert une clé étrangère seul ; aucun `INDEXED BY`. Les lectures par `count(*)` passent sur un autre index couvrant, sans changement de résultat. 304 Kio libérés (hors réorganisation).
Exceptions de la règle « sans lecteur dans le code », retirées quand même : `armure_type`, `capacite_type`, `evenement_titre`, `potion_famille`, `ressource_prix` n'ont pour lecteurs que des requêtes de `client/test/` (leur plan change, pas leur résultat). Deux sont des **préfixes** d'un autre index : `capacite_specialite (specialite_id)` ⊂ `capacite_specialite_classe_fk (specialite_id, classe_id)` ; `monstre_par_espece (espece_id)` ⊂ clé unique `(espece_id, rang)` de `monstre` (ses trois lecteurs : `count(*)` et existence, sans ordre).

**race et ethnie** (14)

| Index | Table | Colonnes | Lignes | Kio |
| --- | --- | --- | ---: | ---: |
| `ethnie_bonus_am` | `ethnie` | bonus_am (partiel) | 100 | 4 |
| `ethnie_bonus_ap` | `ethnie` | bonus_ap (partiel) | 100 | 4 |
| `ethnie_bonus_barriere` | `ethnie` | bonus_barriere (partiel) | 100 | 4 |
| `ethnie_bonus_chakra` | `ethnie` | bonus_chakra (partiel) | 100 | 4 |
| `ethnie_bonus_pv` | `ethnie` | bonus_pv (partiel) | 100 | 4 |
| `ethnie_bonus_vitesse` | `ethnie` | bonus_vitesse (partiel) | 100 | 4 |
| `race_am` | `race` | am | 29 | 4 |
| `race_ap` | `race` | ap | 29 | 4 |
| `race_barriere_bonus` | `race` | barriere_bonus | 29 | 4 |
| `race_chakra_depart` | `race` | chakra_depart | 29 | 4 |
| `race_don_base_nom` | `race` | don_base_nom | 29 | 4 |
| `race_sante` | `race` | sante | 29 | 4 |
| `race_vitesse_nage` | `race` | vitesse_nage | 29 | 4 |
| `race_vitesse_terre` | `race` | vitesse_terre | 29 | 4 |

**magie (sort)** (4)

| Index | Table | Colonnes | Lignes | Kio |
| --- | --- | --- | ---: | ---: |
| `sort_cout_chakra` | `sort` | cout_chakra (partiel) | 420 | 4 |
| `sort_nom_cle` | `sort` | nom_cle | 420 | 16 |
| `sort_portee` | `sort` | portee_nature, portee_valeur | 420 | 12 |
| `sort_zone_forme` | `sort` | zone_forme | 420 | 12 |

**classes (capacite)** (4)

| Index | Table | Colonnes | Lignes | Kio |
| --- | --- | --- | ---: | ---: |
| `capacite_limite` | `capacite` | limite_periode, limite_nombre (partiel) | 695 | 4 |
| `capacite_nom_cle` | `capacite` | nom_cle | 695 | 20 |
| `capacite_specialite` | `capacite` | specialite_id (partiel) | 695 | 32 |
| `capacite_type` | `capacite` | type | 695 | 16 |

**bestiaire** (8)

| Index | Table | Colonnes | Lignes | Kio |
| --- | --- | --- | ---: | ---: |
| `creature_attaque_nom` | `creature_attaque` | nom_cle | 75 | 4 |
| `creature_capacite_nom` | `creature_capacite` | nom_cle | 171 | 4 |
| `creature_capacite_npm` | `creature_capacite` | npm_min (partiel) | 171 | 4 |
| `creature_sante` | `creature` | sante_valeur | 63 | 4 |
| `creature_vitesse` | `creature` | vitesse_sol, vitesse_nage | 63 | 4 |
| `monstre_categorie` | `monstre` | categorie | 311 | 12 |
| `monstre_ep` | `monstre` | ep_min, ep_max | 311 | 4 |
| `monstre_par_espece` | `monstre` | espece_id | 311 | 16 |

**équipement** (12)

| Index | Table | Colonnes | Lignes | Kio |
| --- | --- | --- | ---: | ---: |
| `accessoire_effet_bonus` | `accessoire_effet` | bonus_cible, bonus_valeur (partiel) | 130 | 4 |
| `arme_cout` | `arme` | cout_ro (partiel) | 161 | 4 |
| `arme_nom_cle` | `arme` | nom_cle | 161 | 4 |
| `armure_ap_am` | `armure` | ap, am | 242 | 4 |
| `armure_nom_cle` | `armure` | nom_cle | 242 | 12 |
| `armure_type` | `armure` | type | 242 | 4 |
| `bouclier_ap_am` | `bouclier` | ap, am | 100 | 4 |
| `familier_nom_cle` | `familier` | nom_cle | 54 | 4 |
| `machine_guerre_degats` | `machine_guerre` | degats (partiel) | 9 | 4 |
| `maladie_nom_cle` | `maladie` | nom_cle | 17 | 4 |
| `materiau_arme_bonus` | `materiau_arme` | bonus_degats | 14 | 4 |
| `materiau_armure_type` | `materiau_armure` | type | 21 | 4 |

**artisanat** (3)

| Index | Table | Colonnes | Lignes | Kio |
| --- | --- | --- | ---: | ---: |
| `metier_peut_fabriquer` | `metier` | peut_fabriquer | 72 | 4 |
| `potion_famille` | `potion` | famille, niveau_id | 185 | 4 |
| `ressource_prix` | `ressource` | prix_rf (partiel) | 553 | 4 |

**règles, chronologie, comptes** (3)

| Index | Table | Colonnes | Lignes | Kio |
| --- | --- | --- | ---: | ---: |
| `evenement_titre` | `evenement` | titre_cle | 79 | 4 |
| `utilisateur_role_role` | `utilisateur_role` | role | 0 | 4 |
| `etat_type` | `etat` | type | 21 | 4 |

## 3. Index ajoutés (9)

Chacun répond à une requête nommée ; le plan passe d'un parcours à une recherche (`EXPLAIN QUERY PLAN` de la requête, mesure : 3 000 exécutions, valeur absente, sur la copie de l'extrait).

| Index | Requête nommée | Lignes | Plan avant | Plan après | Avant | Après |
| --- | --- | ---: | --- | --- | ---: | ---: |
| `historique_modification_version` (partiel) | `serveur/paquet.mjs` (modifications livrées par une version : `WHERE version = ?`), `scripts/mise-a-jour-paquet.mjs`, et la clé étrangère vers `note_version` | 7 512 | SCAN | SEARCH (COVERING) | 1 126 µs | 2,8 µs |
| `monstre_attaque_type_type_fk` | suppression d'un type de dégâts : `monstre_attaque_type WHERE type = ?` (D2) | 499 | SCAN d'un index automatique | SEARCH | 20,7 µs | 3,5 µs |
| `monstre_espece_groupe_fk` (partiel) | suppression d'un groupe d'espèces : `monstre_espece WHERE groupe_id = ?` (D1) | 144 | SCAN | SEARCH | 11,2 µs | 3,1 µs |
| `maitrise_arme_part_sauf_famille_fk` (partiel) | suppression d'une famille d'armes : `maitrise_arme_part WHERE sauf_arme_famille_id = ?` | 154 | SCAN | SEARCH | 7,6 µs | 2,9 µs |
| `arme_famille_type_elementaire_fk` (partiel) | suppression d'un type d'arme élémentaire | 12 | SCAN | SEARCH | 5,4 µs | 4,0 µs |
| `arme_elementaire_type_competence_fk` | suppression d'une compétence | 21 | SCAN | SEARCH | 4,6 µs | 3,7 µs |
| `posture_critique_competence_fk` | suppression d'une compétence (B4) | 8 | SCAN | SEARCH | 3,1 µs | 2,7 µs |
| `type_degats_magie_fk` (partiel) | suppression d'une magie (B4) | 19 | SCAN | SEARCH | 3,6 µs | 2,8 µs |
| `type_degats_mot_cle_fk` (partiel) | suppression d'un mot-clé (B4) | 19 | SCAN | SEARCH | 3,5 µs | 2,8 µs |

Seul le premier a un gain mesurable en absolu (400 fois, un `count(*)` par livraison de version) ; les huit clés étrangères suivent la règle « une clé étrangère, un index » (`conception.md`, « Index, clés étrangères ») et leur gain tient à un parcours évité sur des tables petites. `historique_modification_version` pèse environ 120 Kio et s'écrit à chaque ligne du journal des modifications : si ce coût paraît supérieur au gain, le retirer ne casse rien (seule la clé étrangère perdrait son index).
Taille : 136 Kio ajoutés, 304 Kio retirés : la base passe de 31 948 800 à 31 776 768 octets (après `VACUUM` des deux copies), l'extrait fabriqué de 32 436 224 à 32 264 192 octets.

## 4. Gardés malgré tout

- **Clés étrangères sans plan dans le code (46 index, dont les UNIQUE de la ligne suivante)** : `bouclier_par_poids`, `classe_magie_innee_exclue`, `ethnie_magie`, `peuple_race`, `sort_specialisation`, `synonyme_repere`, les `*_fk`, etc. Ils servent la vérification à la suppression du parent ; on ne les retire pas (règle du chantier).
- **UNIQUE ou clé** sans plan : `capacite_emplacement`, `accessoire_effet_cle`, `mode_hyper_effet_rang`, `mode_hyper_effet_rang_race`, `classe_magie_innee`, `page_entite_principale`, `personnage_sort_prepare`, `lot_de_changements_lot`, `lot_de_changements_annulation`.
- **`capacite_ligne (classe_id, ligne)`**, préfixe de `capacite_emplacement` : essayé en retrait : le plan de `v_capacite_exclusive` et de plusieurs `capacite WHERE classe_id = ?` (`serveur/edition.mjs`, `lib/fiche-regles.mjs`) passe sur `capacite_emplacement`, et l'ordre de leurs lignes, qu'aucun `ORDER BY` ne fixe, change. Conservé tant que ces lectures n'ordonnent pas.
- **`ecart_source_entite`** : lecteurs dynamiques (`serveur/edition.mjs#synchroniser` sur `{entite_table, entite_id}`, `serveur/controles-du-contenu.mjs:143`), invisibles au relevé statique. Sans lui, `db:check` et l'édition d'un métier, d'une arme ou d'une ressource parcourent la table.
- **`modification_etat (etat)`** (F3) : `count(*) … WHERE etat = 'en_attente'` (`serveur/service.mjs:498`, `serveur/notes-de-version.mjs:245`, `:409`) est une recherche couvrante. Le `EXISTS … lot_id` qui motivait `(etat, lot_id)` n'existe plus (`edition-conflits.mjs` retiré) : rien à changer.
- **`historique_modification_ligne`, `modification_ligne`** : `lib/mots-cles-ancrage.mjs:71-72`.
- **`monstre_espece_nom`, `monstre_capacite_commune_nom`** : `serveur/edition-bestiaire.mjs:151` et `:315` (vérification de doublon à la création).
- **`accessoire_effet_propriete (propriete_id, jet)`** (E2) : un plan le choisit (`ORDER BY`) ; préfixe en partie de `accessoire_effet_cle`, mais l'ordre n'est pas le même : gardé.
- **Clés étrangères sans index, par choix** : `origine` vers `famille` (152 ; provenance retirée à la 1.0, `revue-sql`), les 39 des tables des fiches `personnage_*` (chaque enregistrement réécrit toutes les lignes de la fiche, F11), `regles_onglet (id, ouverture_page_id)` (clé composite différée, 4 lignes), `modification_lot (auteur_id)` et `(resolu_par)` (journal, 0 ligne dans l'extrait : aucune mesure possible). Le test `db-0145-index-et-vues-sans-lecteur.test.mjs` épingle cette liste.

## 5. Vue et colonne retirées

- **`v_capacite_partagee`** : aucun lecteur dans `client/src`, `client/serveur`, `client/scripts`, `tools/`, `client/test/`, les docs fabriquées ni l'onglet DB (qui liste les vues d'après `sqlite_master`). Elle regroupait `note_cellule`, une trace, par `group_concat`. Une page de moins à la construction (`/donnees/v_capacite_partagee/` : 1 948 pages avant, 1 947 après ; `dist/donnees/` ne l'a plus).
- **`v_niveau.puissance_magique_max_feuille`** : aucun lecteur (`lib/fiche-regles.mjs:134` nomme ses colonnes, `v_personnage_controle` ne la lit pas) ; la colonne ignorait la règle R16 et coûtait une sous-requête corrélée par ligne. La vue est recréée sans elle (`SELECT * FROM v_niveau` : 66 → 62 µs, 20 lignes). La ligne `seuil_niveau` de la règle `puissance_magique_max` reste (contenu).
- **Format des lots.** Une vue n'a ni ligne ni lot : aucun registre à tenir. `COLONNES_DE_CONTENU_RETIREES` et `TABLES_DE_CONTENU_RETIREES` (`lib/tables-de-la-base.mjs`) ne portent que des tables et des colonnes de contenu (leçon de la 0144) ; la 0138 avait retiré six vues sans registre. La production se reconstruit depuis `data/schema.sql` : ni vue ni index de plus à nommer.

## 6. Mesures avant/après (schéma 144 → 145)

Même extrait, même machine, avant et après alternés. Médianes ; les modules de `lib/*-db.mjs` sont lus par `DatabaseSync` en lecture seule, après 1 passe d'échauffement.

| Lecture | Avant | Après | Écart |
| --- | ---: | ---: | --- |
| `db-export-pages` (processus complet, 9 exécutions × 3 séries) | 213 ms | 214 ms | bruit |
| Fabrication de l'extrait (`serveur/extrait.mjs#fabriquerExtrait`, 7 à 9 exécutions × 2 séries) | 541 ms | 537 ms | bruit |
| `npm run build` (1 948 → 1 947 pages ; une mesure chacune, non comparable à 10 % près) | 41,1 s | 34,9 s | — |
| `/api/v1/` : 109 listes (`limite=500`), somme des médianes | 248 ms | 243 ms | bruit |
| `/api/v1/` : 481 fiches et sous-collections, somme des médianes | 589 ms | 585 ms | bruit |
| `chargerReglesDeFiche` (règles d'une fiche de personnage) | 329 ms | 327 ms | bruit |
| `lirePages` | 23,2 ms | 25,0 ms | bruit (A/B : +0,2 %) |
| `chargerMonstres` | 45,3 ms | 51,1 ms | bruit (A/B : −7,7 %) |
| `chargerInvocations` | 11,2 ms | 12,6 ms | bruit (A/B : +4,7 %) |
| `chargerComposants` | 51,3 ms | 44,9 ms | bruit |
| `chargerClasses`, `chargerMagies`, `chargerArmures`, `chargerArmes`, `motsClesDeLaBase`, `chargerRaces`, `chargerObjetsDeCeinture`, `chargerChronologie` | de 0 à 15 ms | idem | ±5 % |
| `historique_modification WHERE version = ?` | 1 126 µs | 2,8 µs | **−99,8 %** |
| `monstre_attaque_type WHERE type = ?` (contrôle de clé) | 20,7 µs | 3,5 µs | −83 % |
| `monstre_espece WHERE groupe_id = ?` (contrôle de clé) | 11,2 µs | 3,1 µs | −72 % |

API par groupe de ressources (listes / fiches, ms) : artisanat 23/66 → 23/61, bestiaire 16/36 → 18/37, création 19/80 → 18/82, équipement 31/86 → 31/82, magie 17/79 → 19/85, règles 23/88 → 22/87, univers 17/20 → 15/20, wiki 102/133 → 97/129. Seul ralentissement apparent (> 2 ms et > 25 %) : `/api/v1/monstres/?limite=500` 4,4 → 6,9 ms ; rejoué en alternance (36 mesures) : 4,0 / 3,9 ms, donc du bruit.
Aucune lecture ne ralentit nettement. Les gains attendus sont dans la taille (−172 Kio) et les écritures (48 index de moins à tenir sur `race`, `ethnie`, `sort`, `capacite`, `monstre`, `armure`…), pas dans les lectures du site, qui n'avaient jamais choisi ces index.

## 7. Plans significatifs

- Le plan de **toutes** les requêtes du code, avant et après, est identique pour 4 609 des 4 654 comparées ; 45 changent, dont **aucun plus mauvais** (aucun parcours ni index temporaire de plus) : 16 `count(*)` sans filtre qui passent sur un autre index couvrant ; 9 lectures entières (`SELECT *`, contrôles `instr`) de trois tables à clé composite sans rowid, qui lisent leur nouvel index couvrant ; 6 sur `monstre` (la clé unique `(espece_id, rang)` remplace `monstre_par_espece`) ; 5 sur `v_niveau` et `v_personnage_controle` (numéros de sous-requêtes, colonne retirée) ; 9 autres, dont `historique_modification WHERE version = ?` (parcours puis recherche).
- Résultats de 3 878 requêtes sans paramètre du code, ordre compris : identiques sauf deux `SELECT *` sans `ORDER BY` (`posture_critique`, `arme_elementaire_type_competence`), dont l'ordre suit désormais le nouvel index couvrant, et une moitié de requête concaténée dont le texte relevé n'est pas la requête exécutée (`bestiaire-db.mjs:120`, qui ordonne). Avec les requêtes de `client/test/` : quatre de plus (deux `type_degats`, une `capacite`, `v_niveau` pour sa colonne), des lectures de tests qui bouclent sans compter sur l'ordre. Les lectures du site (`armes-db.mjs:80`, `fiche-regles.mjs:759`, `bestiaire-db.mjs:120`) ordonnent.
- **`v_capacite_exclusive`** : `SEARCH b USING INDEX capacite_ligne (classe_id=? AND ligne=?)`, inchangé parce que l'index est gardé.
- **`SELECT count(*) FROM "capacite"`** passait par `capacite_type` : il passe par la clé primaire.

## 8. Les statistiques (`ANALYZE`, `PRAGMA optimize`)

`grep` de `ANALYZE`, `PRAGMA optimize`, `analysis_limit` dans `client/serveur/`, `client/src/lib/`, `client/scripts/` et `tools/db/` : **aucun** (la base n'est jamais analysée ; `sqlite_stat1` absent).
Mesure sur une copie de l'extrait : `ANALYZE` prend 31 ms et remplit `sqlite_stat1` de 522 lignes ; les 20 lectures de `lib/*-db.mjs` de plus de 0,3 ms ne gagnent rien (de −30 % à +25 %, médiane +8 %, bruit) ; 75 plans sur 3 147 changent, 21 d'entre eux avec un parcours ou un index temporaire de plus. **Pas de gain : proposition de ne rien ajouter.** Si le service veut les tenir à jour un jour, `PRAGMA optimize` à la fermeture d'une connexion longue (avec `PRAGMA analysis_limit = 1000`) est la forme sûre ; ce n'est pas dans la migration.

## 9. Non-régression (copie migrée contre copie d'origine)

| Contrôle | Résultat |
| --- | --- |
| `db-export-pages` | 1 324 pages, `diff -r` : 0 ligne d'écart |
| `/api/v1/` (109 listes en pages entières, fiches de la première, du milieu et de la dernière ligne de chaque ressource et leurs sous-collections) | 626 réponses, octet pour octet identiques, ordre compris ; 6 `405` (actions `POST`) égaux |
| `db:check` | même sortie (hors chemin), 0 problème, 0 avertissement |
| Empreinte de chaque table et vue (221 tables ; 31 vues de l'extrait, `extrait_meta` comprise) | identiques ; seules `posture_critique` et `arme_elementaire_type_competence` diffèrent par l'**ordre** d'un `SELECT *` (même contenu une fois triées) ; `v_niveau` hors colonne retirée identique ; `v_capacite_partagee` absente |
| Comptes de lignes par table | identiques (221 tables) |
| `PRAGMA integrity_check` / `foreign_key_check` | `ok` / 0 ligne |
| `db:controler-migrations --base origin/dev --contenu <extrait>` | accepté en 964 ms : schéma obtenu = `data/schema.sql`, aucune fiche ni journal perdu |
| Plans et résultats des requêtes du code | § 7 |

## 10. Vu hors périmètre

- `docs/api.md:552`, `.claude/agents/gd-dons.md:24` et `.claude/skills/base-sqlite/SKILL.md` (31 vues, `v_capacite_partagee`, `PRAGMA user_version = 142`) étaient périmés : corrigés dans ce lot.
- `conception.md` (l. 255, 271, 280) décrit encore le refus d'un filtre sur colonne sans index (`colonne_non_indexee`) de l'ancienne API `api/` ; `/api/v1/` filtre sur toute colonne (`serveur/ressources.mjs`).
- Lectures sans index qui comptent peu : `historique_modification WHERE operation = 'supprimer'` (parcours de 7 512 lignes, `serveur/controles-du-contenu.mjs:235`, une fois par `db:check`) ; `regles_onglet WHERE ouverture_page_id = ?` (4 lignes) ; `note_version WHERE lot = ?`.
- `modification_lot.auteur_id` et `resolu_par` : à indexer le jour où l'effacement d'un compte (R312, R313) devient fréquent ; à mesurer sur une base qui porte des lots (l'extrait n'en a aucun).

## Corps de PR

**Base : index et vues sans lecteur (migration 0145)**

Chantier 2 de la correction de la base. Structure seule : aucune valeur écrite, aucune page ni réponse d'API changée.

- Retire 48 index sans lecteur (relevé sur l'extrait du 2026-12-14 : aucun plan des 4 684 requêtes expliquées du site, du service, des importeurs et des vues ne les choisit ; aucun ne sert une contrainte ni une clé étrangère seul), la vue `v_capacite_partagee` et la colonne `v_niveau.puissance_magique_max_feuille`.
- Ajoute 9 index, chacun pour une requête nommée : les clés étrangères `monstre_espece.groupe_id`, `monstre_attaque_type.type`, `type_degats.magie_id` et `mot_cle_id`, `posture_critique.competence_id`, `maitrise_arme_part.sauf_arme_famille_id`, `arme_famille.type_elementaire_id`, `arme_elementaire_type_competence.competence_id`, et `historique_modification.version` (1 126 µs → 2,8 µs).
- Mesures avant/après (même extrait, alternées) : pages, extrait, `/api/v1/`, modules `lib/*-db.mjs`, règles de la fiche, sans écart au-delà du bruit ; base −172 Kio. `ANALYZE` ne gagne rien : rien à ajouter au service.
- Non-régression : 1 324 pages et 626 réponses d'API identiques, `db:check` identique, `integrity_check` et `foreign_key_check` propres.
- Test : `client/test/db-0145-index-et-vues-sans-lecteur.test.mjs` ; compteurs de vues de `schema.sql` ajustés (31 → 30) dans `donnees`, `debug-schema`, `serveur-debug-tables`, `debug-page`.
- Relevé, méthode et exceptions : `docs/sql/index-releve-0145.md`.
