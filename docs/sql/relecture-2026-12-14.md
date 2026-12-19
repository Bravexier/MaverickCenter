# Relecture complète de la base — 2026-12-14

Demande du propriétaire : « J'aimerai faire un audit complet sur la qualité de la base de données. Je veux que les tables soient les mieux organisées possible pour une architecture globale rest. Je ne veux pas de valeurs doublées ni de tables qui soient trop imbriquées de façon indirecte. »

La relecture suit la compétence `relecture-db` (`.claude/skills/relecture-db/SKILL.md`) et juge trois axes, dans cet ordre :
1. **REST** : chaque table est une ressource ou une sous-ressource à parent unique, reliée à lui par une clé étrangère directe, adressable par `/parent/{id}/enfant`.
2. **Valeurs doublées** : un fait n'est écrit qu'à un seul endroit (pas de copie, de calcul stocké ni de texte qui redit une valeur typée).
3. **Imbrication indirecte** : pas de table intermédiaire inutile, pas de chaîne de trois niveaux ou plus, pas de table à plusieurs parents exclusifs.

**Base lue.** Extrait du site de dev du 2026-12-12T18:36:39Z (`var/extrait/maverick-dev.db`), site 0.8.36, schéma 143 : 222 tables, 32 vues, 572 index, 465 clés étrangères, 52 579 lignes. `integrity_check` : ok ; clés étrangères : 0 violation.
**Relation à la relecture du [2026-11-19](relecture-2026-11-19.md)** (schéma 130, migrations 0131 à 0143 depuis) : les tables dérivées (0139) et six vues (0138) sont retirées ; la structure des tables n'a presque pas bougé, et la plupart des constats de novembre restent ouverts (statuts, §5). Novembre portait sur les optimisations ; celle-ci porte sur la **forme** des tables.

**Méthode** (lecture seule, **rien n'est corrigé** : ce document est la liste de travail) : audit automatique (`node --no-warnings .claude/skills/relecture-db/audit.mjs --sortie <dossier>/audit.md`, plus `--json`) et relevé d'architecture par lot (`node --no-warnings .claude/skills/relecture-db/architecture.mjs --sortie <dossier>/architecture-lot-X.md --lot X [--json]`) ; **six lots relus en parallèle**, indépendamment, par des agents `tech-db`, chaque constat prouvé par une requête rejouable (`node:sqlite`, lecture seule) ; sections 13 et 14 vides dans l'extrait, prouvées par le schéma et le code. Lots : A = sections 0, 1, 10, 11 ; B = 2 à 5 bis ; C = 6, 7 ; D = 8, 8 bis ; E = 9 ; F = 13 à 15. Contrôles de départ (depuis `client/`) : `npm run db:extrait`, `npm run db:check`, `db-export-pages --verifier`, `npm run db:doc -- --check`.

## Bilan

| Lot | Sections | Bloquant | À corriger | Suggestion | Question | Total |
| --- | --- | --- | --- | --- | --- | --- |
| A | 0, 1, 10, 11 | 0 | 4 | 7 | 1 | 12 |
| B | 2, 3, 4, 5, 5 bis | 0 | 6 | 5 | 1 | 12 |
| C | 6, 7 | 0 | 7 | 4 | 1 | 12 |
| D | 8, 8 bis | 0 | 6 | 4 | 2 | 12 |
| E | 9 | 0 | 6 | 6 | 0 | 12 |
| F | 13, 14, 15 | 0 | 5 | 7 | 0 | 12 |
| **Total** | | **0** | **34** | **33** | **5** | **72** |

**Les 72 constats sont tous gardés** dans les tableaux par lot (§5), sans fusion ; au moins cinq recoupent un autre lot (A2, C8, D10, E5 ; A3, B2 ; B7, E11), soit environ 67 problèmes distincts. Les thèmes T1 à T10 (§1) les regroupent.

**Avis d'ensemble.** Aucun bloquant, aucune intégrité rompue : les défauts sont de **forme**, sauf quelques écarts de contenu, qui sont des questions (§8). Trois faits dominent :
- **Page ↔ élément par deux mécanismes** (id partagé et table `page_entite`), plus un troisième dans quelques tables : 80 % de `page_entite` se déduit déjà d'une clé étrangère.
- **Des sous-ressources reliées à leur parent par une table intermédiaire ou sans clé étrangère**, qui contredisent le registre REST.
- **Des valeurs écrites deux ou trois fois** (JSON de `page.donnees`, prix, bornes, colonnes calculées, historique plat) dont la copie se « refait » par le service à chaque écriture.

## 1. Vue d'ensemble

### Les trois axes

- **REST.** Le registre déclare des parents que le schéma ne connaît pas (`race_don` vise `race_onglet`, `monstre_capacite_valeur` une clé composite d'intermédiaire, `amelioration_total` n'a aucune clé étrangère). Une table sert parfois deux ressources (`mode_hyper_effet`, `page`), et 24 ressources de l'équipement sur 42, 13 de 20 du bestiaire invoqué, une trentaine de tables de règles sont en lecture seule. **Cible** : un parent par table, clé étrangère directe, `id` propre à chaque sous-ressource, une ressource par table (une vue pour une lecture dérivée), un seul mécanisme page ↔ élément.
- **Valeurs doublées.** Colonne recopiée (`race_onglet`, prix des matériaux, `arme.de`), calcul stocké (totaux, 12 colonnes de `sort`), texte à côté de la valeur typée sans règle de préséance, JSON qui redit des colonnes (`page.donnees`, `parties`). Le service « refait » les copies : elles ne divergent pas aujourd'hui, mais chaque fait coûte deux écritures. **Cible** : une valeur par fait ; la copie devient jointure, vue ou colonne générée ; `*_brut` seulement s'il porte une information de plus (convention « rien n'est déduit »).
- **Imbrication indirecte.** Tables à plusieurs parents exclusifs (`synonyme`, `maitrise_arme_part`, `mode_hyper_effet`), chaînes de trois niveaux (cellule → colonne et ligne → onglet → race), extensions 1:1 presque vides (`race_onglet`, `classe_annexe`, `magie_npm_plafond`, 4 extensions de `capacite` pour 7 lignes). **Cible** : parent exclusif à clé directe ; extension 1:1 = colonne nullable ; chaîne raccourcie par clé composite (patron : `personnage_specialisation_magie`).

### Thèmes transversaux

| T | Thème (constats) | Tables | Preuve | Structure cible |
| --- | --- | --- | --- | --- |
| T1 | **Page ↔ élément par plusieurs mécanismes** (A2, A3, B1, B2, B6, C8, D10, E5) | `page_entite`, `page.donnees`, `magie.mot_cle_id`, `dieu`, `affinite`, `ressource` | 784 lignes indépendantes sur 3 957 ; 739 pages à JSON de copies ; 22 dieux sur 28 sans lien | un mécanisme (id partagé ou `page_id`) ; `page.donnees` retirée ; `dieu.mot_cle_id`, `affinite.magie_id` |
| T2 | **Sous-ressource reliée par un intermédiaire ou sans clé** (C2, C7, D1, E1, F7) | `race_don*`, `classe_annexe_entree`, `monstre_capacite_valeur`, `amelioration_total` | 7 sous-ressources visent un intermédiaire ; 531 lignes à clé composite ; 5 totaux sans clé | clé directe vers le parent, `id` propre, `amelioration_cible`, `parties` en sous-ressource |
| T3 | **Colonne recopiée ou calcul stocké** (B3, B8, C1, D2, D3, E2, E3, E4) | `race_onglet`, `sort`, `monstre`, `materiau_*`, `arme` | 0 lecteur de 12 colonnes de `sort` ; prix écrit 3 fois, 8/14 divergent | jointure, vue ou colonne générée ; NULL = « celle du type » |
| T4 | **Texte tel qu'écrit à côté de la valeur typée** (B3, B10, C3, C9, D4, E7) | `*_brut`, textes de classe, rubriques de monstre | 69 `*_brut` en section 9, dont 8 recodages sans perte ; 5 617 lignes refaites de 3 453 rubriques | une règle (Q1), puis texte source et lignes en vues, ou l'inverse |
| T5 | **Vocabulaire sans clé étrangère** (B4, D6, D7, E6) | `sort_type.type`, `monstre_defense.cible_cle`, `monstre_espece_lieu` | 253 cibles sur 2 725 ni dégât ni état ; 75 lieux, 5 à deux casses | `lieu`, clés vers `type_degats`, `type_sort`, `competence` |
| T6 | **Plusieurs parents exclusifs** (A1, C4, B5) | `synonyme`, `maitrise_arme_part`, `mode_hyper_effet` | `synonyme` : 3 clés nullables, 54 lignes ; `source_id` redit le parent 154/154 | un parent par table |
| T7 | **Table partagée par une condition** (A4, B5) | `page`, `mode_hyper_effet` | 58 lignes modifiables, 217 en lecture, une table | une table ou un champ explicite par ressource |
| T8 | **Ressources en lecture seule** (B9, D12, E12) | tables de règles, invocations, équipement | 24 ressources sur 42 de l'équipement | Q2, puis un service d'édition par ressource |
| T9 | **Journal et historique** (F1, F2, F3, F7, F8, F10) | `historique_modification`, `modification`, `lot_de_changements`, `note_version_ligne` | 7 482 lignes pour 391 lots : 777 311 caractères d'en-tête contre 33 672 | `historique_lot` + lignes ; une table de modifications |
| T10 | **Tables de même forme** (B7, E11, F11, C12, D5) | `constante_equipement` ~ `regle_constante`, inventaire ~ ceinture, `creature_*` ~ `monstre_*` | 9 et 48 lignes de forme identique, 0 id commun | une table à discriminant si le parent est le même |

## 2. Les dix constats les plus importants

| # | Objet | Preuve | Structure cible |
| --- | --- | --- | --- |
| 1 | **Page ↔ élément** : `page_entite` + id partagé (A2, C8, D10, E5, B6) | 919 + 912 + 1 342 lignes de 3 957 se déduisent d'ailleurs ; 784 indépendantes ; aucune clé étrangère | Un mécanisme ; `page_entite` pour les 784 seulement |
| 2 | **`page.donnees`** (A3, B2) | 695/695 capacités égales à leurs colonnes ; 29 races : 263 noms contre 435 lignes | Retirer le JSON ; `magie.nom_court` ; frontmatter calculé |
| 3 | **Journal et historique** (F1, F2, F3) | 7 482 lignes pour 391 lots ; une ligne de modification vit en 3 endroits | `historique_lot` + lignes ; une table de modifications ; lot sans en-tête dupliqué |
| 4 | **Sous-ressources sans parent direct** (C2, D1, E1, C7) | `race_don.race_id` vise `race_onglet` ; `monstre_capacite_valeur` : clé `(monstre_id, rang)` | Clé étrangère directe, `id` propre |
| 5 | **12 colonnes de `sort` sans lecteur** (B3) | 0 lecteur dans le code ; `ic_direct` 35 contre 37 modes `ic` | Retirer (Q7) ; `sort_mode` et `sort_bonus_maitrise` restent |
| 6 | **`race_onglet`, `race_magie_onglet`** (C1, C6) | 29/29 en 1:1, 5 colonnes copiées ; 44/44 lignes déjà dans `race_magie` | Fondre ; colonne `rang_onglet` ; vue qui applique R11 une fois |
| 7 | **Prix et totaux d'équipement** (E2, E1) | prix écrit 3 fois, 8/14 `prix_brut` divergent ; 5 totaux refaits | Lire `ressource` ; `amelioration_cible` + vue des totaux |
| 8 | **`synonyme` à trois parents** (A1) | page 52, sort 0, repère 2 ; vue sans index | `synonyme.mot_cle_id` |
| 9 | **`mode_hyper_effet` : une table, deux ressources, quatre cibles** (B5) | 58 modifiables, 217 en lecture ; id recomposable 275/275 | `mode_hyper_effet` (éditable) et `mode_hyper_lecture` |
| 10 | **Bestiaire : faits triplés** (D3, D6, D7) | bornes d'EP écrites 3 fois (311/311, 124/124) ; `monstre_defense.cible_cle` sans clé ; lieux en texte | Type, alignement et échelle sur l'espèce (Q14) ; `lieu` ; clé vers `type_degats` |

## 3. Chantiers proposés

Ordre : d'abord ce qui n'a aucune question et ne change rien d'exposé (1 à 4), puis ce qui change l'API ou le format des lots. **Un chantier = une branche = une PR.** « Migrations » : estimation, structure seule. « Casse » : adresses de l'API, format des lots (les lots passés qui nomment une colonne retirée se traduisent, comme en 0137), fiches (section 13), registre REST, modules `lib/*-db.mjs`. Les questions « technique » se tranchent par `leader-technique` ; Q1 à Q20 sont celles du propriétaire (§8).

| # | Chantier | Constats | Structure cible | Taille, migrations | Casse | Qui | À trancher avant |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Ménage : colonnes et lignes mortes** | B10 (`dieu.dans_liste_magie`), A11, B11 (`magie_role`, 0 ligne), `invocation.tableau_*` (0 valeur), `lieu_cle=''`, `chose_a_savoir_lien` | Retraits ; 12 alias en double par lot de site | P ; 1 | sous-ressource `roles` ; `magies-db`, `corps-magies` | tech-db, tech-back | rien |
| 2 | **Index et vues sans lecteur** | statuts de novembre : 3 clés étrangères sans index, `groupe_id` (SCAN), `monstre_attaque_type.type`, `modification_etat`, index sans requête (équipement, bestiaire, `capacite_*`), `v_capacite_partagee`, `v_niveau.puissance_magique_max_feuille` | Chaque index se justifie par une requête et `EXPLAIN QUERY PLAN`, sinon retrait | P–M ; 1 | onglet DB | tech-db | rien |
| 3 | **Garde-fous : CHECK, clés étrangères, vocabulaires** | A9, B4, B12, D6, D11, E9, E10, F8, F9, F10 | CHECK et clés là où l'égalité tient déjà (0 écart) | M ; 2 à 3 | format : `libelle` de `sort_type`, `creature_attaque_type` | tech-db, tech-back | rien |
| 4 | **Copies pures retirées** | B1, C9, C10, D2, D9, E4, E8 (sauf `potion.rang`), B10 (`libelle_fiche`) | Colonne retirée, jointure ; `monstre_butin_tranche` | M ; 2 | format des lots (colonnes) ; `libelle_fiche`, `effets-d-accessoire` | tech-db, tech-back | rien (`capacite_condition_emplacements` reste : le moteur la lit) |
| 5 | **Sous-ressources à parent direct** (T2) | C2, C7, D1, E1, F7 | `race_id → race` ; `classe_annexe` fondue ; `id` à `monstre_capacite` et `monstre_attaque` ; `amelioration_cible` + vue ; `note_version_ligne_partie` | G ; 4 à 5 | adresses `/races/{id}/…` inchangées ; format : id composite des monstres, `amelioration_total` retirée, `parties` nouvelle | tech-db, tech-back, tech-front | Q18 pour E1 |
| 6 | **Page ↔ élément : un seul mécanisme** (T1) | A2, C8, D10, E5, B6, A4 | id partagé ou `page_id` ; `page_entite` à 784 lignes ; `v_page_entite` ; `dieu.mot_cle_id`, `affinite.magie_id` | G ; 3 à 4 | `entites-des-pages` (contenu), ~49 occurrences, `controles-du-contenu.mjs`, importeurs ; adresses non | tech-db, tech-back, tech-sources | **technique** : mécanisme retenu, par `leader-technique` ; Q4 (A4) |
| 7 | **Retirer `page.donnees`** | A3, B2 | tables seules ; frontmatter calculé ; `magie.nom_court` | G ; 1 à 2 | contenu fourni, collection Astro, `magie/*.astro` | tech-db, tech-back, tech-front | chantier 6 |
| 8 | **Synonymes et éléments du glossaire** | A1, A8, A12 | `synonyme.mot_cle_id` ; `mot_cle_id` NOT NULL sur `page`, `sort` | M ; 1 à 2 | clés des lignes `synonyme` des lots passés ; `mots-cles/synonymes` | tech-db, tech-back | Q3, Q6 |
| 9 | **Races et classes : une valeur par fait** | C1, C3, C4, C5, C6, C11, C12 | `race_onglet` fondue ; `race_magie.rang_onglet` + vue R11 ; `maitrise_arme_part` à `id` entier ; tableaux de race en vues | G ; 3 à 4 | extension `race_onglet`, 3 sous-ressources `…-tableau-*`, `source_id` **des fiches** | tech-db, tech-back, tech-front | Q1, Q11, Q12 ; **technique** : C3, source = texte ou lignes |
| 10 | **Bestiaire** | D3, D4, D5, D6, D7, D8 | type, alignement, échelle sur l'espèce ; `lieu` ; `monstre_defense.cible` à clé | G ; 3 à 4 | colonnes de `monstres`, ressource `lieux`, `v_creature_*` | tech-db, tech-back | Q1, Q14, Q15 |
| 11 | **Équipement** | E2, E3, E7, E11, B7 | prix lus dans `ressource` ; `arme.de` en surcharge ; `constante_equipement` dans `regle_constante` | M–G ; 3 | `de`, `de_faces`, `de_source` ; `constantes-d-equipement` ; format des lots | tech-db, tech-back | Q1, Q8, Q16, Q17 |
| 12 | **Magie** | B3, B4, B5, B8, B11 | retrait ou garde des 12 colonnes de `sort` ; `types-de-sort` ; `mode_hyper_effet` scindée ; `magie.npm_plafond` | G ; 3 | `effets-mode-hyper` et `…-autres-lectures` + ids de lot ; `fiche-regles.mjs` | tech-db, tech-back | Q1, Q7 |
| 13 | **Journal, historique, notes, fiches** (T9) | F1, F2, F3, F4, F5, F11, F12 | `historique_lot` + lignes ; modifications en une table ; `contenu` sans en-tête ; `personnage_sort_prepare`, `personnage_objet`, `personnage_portrait` | G ; 4 à 6 | `/api/v1/historique/`, paquet, extrait, **fiches enregistrées** | tech-db, tech-back, tech-front | Q19 ; **technique** : fiches en dernier |
| 14 | **Ressources en lecture seule** (T8) | B9, D12, E12 | un service d'édition par ressource demandée | G ; 0 | verbes de l'API | tech-back | Q2 |
| 15 | **Sources et traces de classeur** | A6, A7, F6 | `classeur` + `source.classeur_id` ; retrait de `note_cellule` et de `utilisateur_role` | M ; 2 | `sources`, `notes-de-cellule` | tech-db, tech-back | Q5, Q20 |

**Suite donnée** : les réponses du propriétaire, le cadre commun des chantiers et les rapports détaillés des six lots sont dans [`relecture-2026-12-14/`](relecture-2026-12-14/chantier.md).

`tech-skills` écrit ce qui doit être retenu : après les chantiers 6 et 7, les skills `base-sqlite`, `zone-api-rest` et ceux des zones touchées (le mécanisme page ↔ élément).

## 4. Légende des tableaux par lot

Légende : gravité C = à corriger, S = suggestion, Q = question ; axe R = REST, D = doublon, I = imbrication ; taille P/M/G ; colonne T = taille ; « API/format » : adresse de l'API, format des lots, des fiches ou du contenu fourni qui changerait.

## 5. Constats par lot

### Lot A : pages, mots-clés, sources (sections 0, 1, 10, 11)

| # | Gr. | Axe | Objet | Constat | Preuve | Structure cible | T | API/format |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | C | I, R | `synonyme`, `v_mot_cle_synonyme` | Trois parents exclusifs (page, sort, repère) au lieu du mot-clé ; la vue joint deux fois, plan SCAN | 54 synonymes : page 52, sort 0, repère 2 | `mot_cle_id` NOT NULL, retrait des 3 clés et des index | M | format (clés des lots) ; R309 (14), Q3 |
| A2 | C | R, D | `page_entite` (3 957 lignes) | Table polymorphe sans clé étrangère, 80 % déductible ; deux mécanismes page ↔ élément | 919 par id partagé, 912 par clé du parent, 1 342 d'une table à page unique ; 784 indépendantes ; 0 orpheline | garder les 784 (ou `page_id` sur 6 tables) ; `v_page_entite` ; `page_table` | G | API `entites-des-pages` |
| A3 | C | D, R | `page.donnees` (739 pages) | Copie JSON de colonnes typées, réécrite par le service ; `nom_court` n'existe que là | capacité : 4 champs égaux 695/695 ; races 263 noms contre 435 lignes | retirer ; `magie.nom_court` ; frontmatter calculé | G | format du contenu fourni |
| A4 | C | R, D | ressources `pages-du-codex` / `pages` | La frontière est un texte de provenance (`page.source_ref`, colonne retirée à la 1.0), copie de `page_source` | 1 page lore hors Codex ; 0/1 319 sans ligne `page_source` | condition par `page_source` ou champ de type ; retrait de `source_ref` | P–M | une page change de ressource (Q4) |
| A5 | S | I | `regles_onglet.ouverture_page_id` | Cycle onglet → entrée → onglet, page d'ouverture copiée | 4/4 égales | `regles_onglet_entree.ouverture` + index unique partiel | P | champ API |
| A6 | S | D | `source` (162) | Trois niveaux dans une table, `onglets` en JSON | 13 classeurs pour 162 lignes ; 109 avec onglets | `classeur` + `source.classeur_id` | M | colonnes `sources` |
| A7 | S | D | `note_cellule` (168) | Texte déjà dans `remarque` ; le service tient les deux | sort 102/110, capacité 38/43 ; `nature` NULL 54 | retrait après Q5 | M | `notes-de-cellule` |
| A8 | S | I | `mot_cle` et ses 3 éléments | Libellé, définition, couleur, icône dans 3 tables ; clés inverses nullables | 1 765 = 1 319 + 420 + 26, 0 sans élément ; `sort.definition…` 0 | `mot_cle_id` NOT NULL ; option : colonnes sur `mot_cle` | P / G | non |
| A9 | S | D | `page.id` | `type/slug` sans garde | 0 écart | CHECK | P | non |
| A10 | S | I | 4 tables à clé composite en rowid | Index automatique qui recopie la clé | 236 + 96 + 40 + 4 Kio | `WITHOUT ROWID` à la reconstruction | P | non |
| A11 | S | D | `alias` | 12 alias redisent le titre | 12 | retrait (lot de site) | P | non |
| A12 | Q | D | `alias` / `synonyme` | « IC », « Action rapide » : alias d'une page et synonymes d'une autre | 2 | Q6 | – | – |

### Lot B : règles de la fiche, magies, dieux, chronologie (sections 2 à 5 bis)

| # | Gr. | Axe | Objet | Constat | Preuve | Structure cible | T | API/format |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B1 | C | D | `magie.mot_cle_id` | Le mot-clé est écrit sur la magie et sur sa page (id partagé), avec deux index uniques | 15/15 égaux ; 0 trace de lot | retirer ; lire `page.mot_cle_id` | M | non |
| B2 | C | D | `page.donnees` des 15 magies | JSON qui recopie `nom_court`, résistances, incompatibilités | 15/15/15 ; 5 listes égales | frontmatter depuis `magie`, `magie_resistance`, `magie_incompatibilite` | M | clés JSON de `pages` |
| B3 | C | D | `sort` (12 colonnes) | Colonnes typées calculées du texte, sans lecteur ; 3 drapeaux doublent `sort_mode`, 1 sort diffère | 0 lecteur ; 35 `ic_direct` contre 37 modes `ic` ; 4 index sans requête | retirer (ou garder si Q7 = oui) | G | non ; lot de 560 traces à vérifier |
| B4 | C | R, D | `sort_type.type`, `type_sort`, `libelle` | Liste fermée de 10 types écrite deux fois sans clé ; `libelle` fonction de `type` ; `type_sort` sans route | 9 types, 0 libellé égal, 11 « Météo » ; 483 lignes | `sort_type.type → type_sort`, `libelle` retiré ; `type_sort` en sous-ressource | M | nouvelle ressource ; format |
| B5 | C | R, I | `mode_hyper_effet` | Une table, deux ressources par `version` (58 + 217) ; 4 cibles, 3 clés nullables ; id recomposable ; `commentaire` double `remarque` | 275/275 ; `commentaire` 1 ligne | `mode_hyper_effet` et `mode_hyper_lecture` | G | 2 adresses et ids de lot |
| B6 | C | R | `dieu`, `affinite`, `competence`, `caracteristique` | Trois façons de relier à une page ou une magie, deux sans clé | 22/28 dieux ont une page ; 14/34 affinités = magie ; 30/30 compétences par `mot_cle_id` | `dieu.mot_cle_id` ; `affinite.magie_id` | M | non |
| B7 | S | R, D | `constante_equipement` ~ `regle_constante` | Même forme (8 contre 9 colonnes) ; phrase `texte` périmée | 9 et 48 lignes, 0 id commun ; 27/37 phrases absentes de la page | une table, colonne `domaine` | M | ressource retirée |
| B8 | S | D | `magie_resistance` (états) | 50 lignes « état » = image des lignes « magie » ; 4 manquantes | 50/50 ; 2 voulues (R250), 2 à expliquer (Q9) | vue + 4 exceptions, ou statu quo | P | non |
| B9 | Q | R | tables de règles en lecture seule | Une trentaine hors `edition-modele.mjs` | 0 dans `TABLES` | Q2 | G | verbes |
| B10 | S | D | `*_brut` sans écart, `libelle_fiche`, `dieu.dans_liste_magie` | Copies jamais différentes ; calcul stocké ; colonne constante | 28/28 ; 30/30 ; 21/21, 66/66 | retrait ; `*_brut` selon Q1 | P | `libelle_fiche` |
| B11 | S | I | `magie_npm_plafond`, `magie_role` | Extension 1:1 à 1 ligne ; table à 0 ligne | 1 ; 0 | `magie.npm_plafond` ; `DROP magie_role` | M | sous-ressource `roles` |
| B12 | S | I | `sort.specialisation_id` + `magie_id` | Deux clés vers la magie, gardées par un CHECK de préfixe | 280/280 ; 140 sorts communs sans spécialisation | clé composée vers `magie_specialisation(id, magie_id)` | M | non |

### Lot C : classes et races (sections 6, 7)

| # | Gr. | Axe | Objet | Constat | Preuve | Structure cible | T | API/format |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | C | D, I | `race` / `race_onglet` | Extension 1:1 qui redit 5 colonnes et le don de base | 29/29 ; égales 26 à 27 sur 29 ; Drakos permutés, Fongoïde et Gémidien NULL (R239) | fondre, ou retirer les copies (Q10) | M | extension `race_onglet` |
| C2 | C | R, I | `race_don`, `race_don_tableau_*`, `race_magie_onglet`, `classe_annexe_entree` | 7 sous-ressources dont la clé étrangère vise un intermédiaire ; cellule : 2 parents, 3 niveaux | `race_don.race_id → race_onglet` ; 29 races ont un onglet | `race_id → race` partout | M | non |
| C3 | C | D | `classe.maitrise_arme`, `maitrise_armure`, `inventaire_depart` ↔ tables typées | Même fait en texte et en lignes, refait à chaque modification ; `bouclier_classe_max` calculé | 0 écart sur 41 ; texte = lignes 39/41, 40/41, 22/41 | (a) tables source ; (b) texte source, tables calculées (choix d'équipe, Q1) | G | (a) oui, (b) non |
| C4 | C | D, I, R | `maitrise_arme_part`, `_famille`, `classe_maitrise_arme.arme_cle` | Deux parents exclusifs, `source_id` redit le parent, expansion stockée, famille en texte et en clé | 154/154 ; 19 jeux de familles pour 105 parts, 1 020 lignes ; `arme_cle` ∈ familles 12/30 | `id` entier ; expansion en vue ; `arme_famille_id` | G | `source_id` enregistré (fiches) |
| C5 | C | D | `race_don_tableau_*`, `race_don.texte` | Le tableau re-saisit des valeurs déjà typées sur `ethnie` | 15/15, 14/15, 12/15 ; `race_don.texte = ethnie.descriptif` 57/69 | vue sur `ethnie` ; ne garder que « Bonus compétence » ; Q12 | M | 3 sous-ressources |
| C6 | C | D, I | `race_magie_onglet` ↔ `race_magie` | Drapeau + rang déjà dans `race_magie` ; R11 recodée en 6 endroits | 44/44 ; 13 races sur 14 égales (Nain : 5 contre 15) | `race_magie.rang_onglet` ; vue `v_race_magie_innee` | M | sous-ressource retirée |
| C7 | C | D, I | `classe_annexe` / `classe_annexe_entree` | Intermédiaire inutile ; texte brut dont les entrées sont le découpage | 14 lignes, 14 magies distinctes ; 54/54 entrées retrouvées | `classe_annexe_entree(classe_id, magie_id, …)` | M | `tableau-annexe` |
| C8 | S | R, D | `page_entite` (1 113 lignes du lot) | Redondante : 695 capacités + 418 déductibles | 695/695 ; 100/100, 72/72, 80/80, 54/54 | ne plus écrire ces lignes (T1) | M | non |
| C9 | S | D | 8 colonnes `*_brut` | 5 redisent une colonne typée | 1 189/1 189, 435/435, 44/44, 66/66 ; 29/29 | retirer 5 ; garder `type_brut` | P | format |
| C10 | S | D | `ethnie_resistance.cible_type` | Se déduit des deux clés (CHECK) | 66/66, 16/16 | retirer | P | format |
| C11 | Q | D | `peuple` ~ `ethnie` | Deux listes de sous-races sans clé commune | 49 noms sur 69 ; 0 contradiction | `peuple.ethnie_id` (Q11) | P | non |
| C12 | S | R | 4 extensions 1:1 de `capacite` | 7 lignes pour 695 ; `capacite_condition_emplacements` à 0 ligne, lue par le moteur (R345 (6)) | 0 / 1 / 1 / 5 | colonnes nullables ou statu quo | P | `derivees` du registre |

### Lot D : bestiaire (sections 8, 8 bis)

| # | Gr. | Axe | Objet | Constat | Preuve | Structure cible | T | API/format |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | C | R, I | `monstre_capacite_valeur`, `monstre_attaque_type` | Clé composite vers un intermédiaire sans `id` : valeur → capacité → monstre → espèce | 32 et 499 lignes | `id` à `monstre_capacite` et `monstre_attaque`, enfants à `capacite_id` | M | id composite des lots ; adresses |
| D2 | C | D | `monstre_butin.score_*` | Tranche recopiée sur chaque ligne, `score_brut` récrit | 8 valeurs pour 737 lignes | `monstre_butin_tranche` | P | colonnes |
| D3 | C | D | `monstre.ep_*`, `*_brut` ~ `monstre_espece` | Le fait s'écrit trois fois ; type, alignement, `variable` fonction de l'espèce | 311/311 ; 124/124 ; 187 répétées | sur l'espèce (a) ou sur la carte (b) : Q14 | M | colonnes |
| D4 | Q | D | `monstre_rubrique.texte` ↔ 6 tables typées | Le texte est la source, les valeurs sont refaites | 271/271 ; 5 617 lignes pour 3 453 rubriques ; 40 attaques sans type sur 462 | statu quo ou typé source (Q1, R66, R299) | G si (b) | si (b) |
| D5 | Q | D, R | `creature_*` ~ `monstre_*` | `creature_capacite` redit 72 des 98 noms communs sans clé ; résistances de même forme | texte identique 53/121, différent 68 | `capacite_commune_id` (Q15) ; garder deux tables de résistances | G | oui |
| D6 | C | D | `creature_attaque_type`, `monstre_defense.cible_cle` | Colonne jumelle ; vocabulaire sans clé étrangère | 89/89 ; 1 298 types de dégâts, 1 174 états, 253 ni l'un ni l'autre | clé vers `type_degats` ; `cible_type` + clé | M | non |
| D7 | C | D, R | `monstre_espece_lieu`, `lieu_brut` | Lieux en texte répété ; pas de table `lieu` | 245 lignes, 75 libellés, 5 clés à deux casses ; 1 `lieu_cle=''` | `lieu` + association | M | ressource `lieux` |
| D8 | S | D | `monstre.type_brut`, `alignement_brut`, `categorie_brut`, `nom_brut` | Vocabulaires en texte libre, casses différentes ; `nom_brut` calculable | 19 contre 18 ; 12 contre 10 ; 0/311 | tables de vocabulaire avec D3 | M | colonnes |
| D9 | S | D | `texte_brut`, `rang`, `fpvsia_brut` | Valeurs calculées stockées ; deux ordres de caractéristiques | 113/113 ; 540/1 620 | retirer `texte_brut` ; `ordre_carte` | P | colonnes |
| D10 | C | R | `creature`, `invocation`, `monstre.id` | Deux mécanismes page ↔ élément ; l'espèce écrite dans l'id | 63/63 ; 3/3 ; 311/311 | un mécanisme (T1) ; id opaque | M | non |
| D11 | S | R | `*_resistance` | Arc exclusif, `cible_degat` sans clé | 20 + 5 lignes | clé vers `type_degats` ; CHECK | P | non |
| D12 | S | R | 13 ressources sur 20 en lecture seule | Le bestiaire invoqué dépend d'un import qui n'existe plus | relevé § 1.5 | Q2 | G | verbes |

### Lot E : équipement, ressources, craft, métiers (section 9)

| # | Gr. | Axe | Objet | Constat | Preuve | Structure cible | T | API/format |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| E1 | C | D, R | `amelioration_total`, `amelioration_equipement.cible`, `.page_id` | Total calculé stocké, sans clé étrangère, cible en nom de table | 5 totaux = sommes ; 1 page par cible | `amelioration_cible` + `v_amelioration_total` | M | ressource dérivée ; format |
| E2 | C | D | `materiau_arme`, `materiau_armure`, `materiau_bouclier` (prix) | Prix écrit 3 fois, copies divergentes | 8/14 `prix_brut` diffèrent ; 9 `prix_rf` NULL ; 21/21 et 20/20 | lire `ressource` (Q16, Q17) | P | colonnes |
| E3 | C | D | `arme.de`, `de_faces`, `de_source`, `portee_*` | Dé et portée recopiés du type ; deux patrons pour une même chose | 143/143 égaux, 4 surcharges ; 48/75 portées | NULL = celle du type ; `de_effectif` en vue | M | `armes`, format |
| E4 | C | D | `accessoire_effet.bonus_*`, `caracteristique_id`, `niveau_brut`, `prix_brut` | Redit `accessoire_effet_cible` ; le moteur lit les deux | 18/18 ; 122/122 ; 116/116 | retirer | M | colonnes |
| E5 | C | D, R | `page_id` de 4 tables ~ `page_entite` | Deux mécanismes, identiques là où ils coexistent | 553/553, 123/123, 25/25, 7/7 | T1 | G | colonne |
| E6 | C | D | `metier_bonus.cible`, `cible_cle`, `*_brut` | Compétence écrite 3 fois sur 4 colonnes | 139/139 ; 126/139 ; 57/72 et 69/72 | jointure `competence` ; Q1 | P | colonnes |
| E7 | S | D | 69 `*_brut` de la section 9 | 8 recodages sans perte, ~10 textes de saisie dont les lignes sont dérivées | 149/149, 122/122, 5/5, 197/197 | retirer les 8 ; le reste selon Q1 | P / G | non / oui |
| E8 | S | D | `potion.rang`, `materiau_armure.type`/`ordre`, `categorie`, `recette.test_*` | Petites copies | 185/185 ; 21/21 ; 149/149 | retirer (sauf `potion.rang`, lue par le service) | P | non |
| E9 | S | R | `ressource` (12 genres) et 9 extensions | Genre et extension sans garde ; produit de recette par deux mécanismes | 0 incohérence | clé composée `(ressource_id, genre)` | M | non |
| E10 | S | I | `bouclier.materiau_id`, `armure.materiau_*`, `accessoire_*` | Clés vers `ressource` au lieu de l'extension | 0 écart | clés vers les extensions | P | non |
| E11 | S | R | `materiau_armure` ~ `materiau_bouclier`, `constante_equipement` | Tables parallèles ; 19/20 aux valeurs différentes | 20 communes ; 0 id commun | `materiau_piece` ou statu quo ; fusion de constantes (B7) | M | 2 ressources |
| E12 | S | R | 24 ressources sur 42 en lecture seule | Non modifiables sur le site | relevé § 1.5 | Q2 | G | verbes |

### Lot F : fiches, édition, notes de version (sections 13 à 15)

Les sections 13 et 14 sont vides dans l'extrait : preuves par le schéma et le code.

| # | Gr. | Axe | Objet | Constat | Preuve | Structure cible | T | API/format |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F1 | C | D, R | `historique_modification` | Table plate : en-tête recopié sur chaque ligne ; `lot_id` sans clé ; `version` NULL a deux sens | 7 482 lignes, 391 lots ; 777 311 caractères contre 33 672 ; 1 430 NULL | `historique_lot` + lignes à `(lot_id, rang)` | M | `/api/v1/historique/`, extrait |
| F2 | C | D | `modification` / `historique_modification` / `lot.contenu` | Une ligne en 3 endroits ; rien ne purge | 7 colonnes communes ; `base-vivante.mjs:579-585` | une table dont `etat` gagne `livree` | G | format du journal |
| F3 | C | D | `lot_de_changements.titre/nature/decision/auteur` | Copies de l'en-tête que `contenu` garde | `edition-lots.mjs:2190-2192` | `contenu` = `{operations}` | M | format du lot |
| F4 | S | R | `personnage_*_choix.source` | Clé polymorphe en texte, sans clé étrangère | 68 sur 154 hors `capacite` | `source_capacite_id` / `source_race_don_id` | G | format des fiches ; **écarté au chantier 13** : gros, pseudo-identifiants (`<classe>#maitrise-arme:<rang>`, `entree:<id>`) et moteur de la fiche qui les fabrique ; à reprendre seulement sur demande |
| F5 | S | R, I | `personnage_sort.prepare*` | 6 colonnes et 7 CHECK pour une ligne par fiche | schéma | `personnage_sort_prepare` | M | format de la fiche ; **fait, migration 0183** |
| F6 | S | D | `utilisateur_role` | Table morte depuis R318 ; `utilisateur.niveau` porte le fait | 0 requête | `DROP` (Q20) | P | non |
| F7 | C | R | `note_version_ligne.parties` (JSON) | Liste d'objets dans un texte : sous-ressource cachée | 260 lignes, 25 à plusieurs parties | `note_version_ligne_partie` | M | sous-ressource ; format |
| F8 | C | R, D | `note_version_ligne.cle` | `'{}'` au lieu de NULL ; effectif dans le texte | 14 lignes, toutes `ajoute` | `cle` NULL ; `effectif` | P | format |
| F9 | S | R | `note_version.lot` | Nom trompeur, ni clé ni unicité | 0 correspondance sur 7 | `livraison_id` unique | P | colonne API |
| F10 | S | R | `cle` JSON des deux tables | Deux sérialisations du même identifiant | 195 correspondances contre 191 | forme canonique | P | format |
| F11 | S | D | `personnage_inventaire` ~ `personnage_ceinture` | Même forme | schéma | `personnage_objet(lieu)` | M | fiche ; **fait, migration 0183** (deux tables fondues ; le doublon `nom` est gardé, R89 : la fiche garde l'ancien nom d'une ressource renommée) |
| F12 | S | R | `personnage.portrait*` | Sous-objet 1:1 dans une ligne de 53 colonnes | 53 colonnes | `personnage_portrait` | M | `/api/personnages/` ; **fait, migration 0183** |

### Statut des constats « à corriger » du 2026-11-19

- **A** : 3 corrigés (`page_fts`, `lien*`, `exporter.py`), 1 partiel, 8 ouverts (`note_cellule.nature` NULL 54/168, `v_capacite_partagee` sans lecteur, `WITHOUT ROWID`, NFC de Squelrail, documentation…).
- **B** : ouverts, B1 pire (27 phrases sur 37 absentes, 20 en novembre) ; `magie_role` à 0 ligne, code présent ; 3 index de clé étrangère manquants.
- **C** : C4 (vue qui ignore R11) et C12 ouverts ; C15 (Majin) corrigé en structure, valeur à trancher (§13 C6) ; C11 à vérifier par `tech-back`.
- **D** : D1, D2, D3 ouverts (index `groupe_id` en SCAN, index `monstre_attaque_type.type`, CHECK de `nom_cle`).
- **E** : E3 corrigé (0138, R325) ; E2, E4, E5, E7, E8, E10 ouverts ; E6 close ; E9 corrigé en apparence.
- **F** : tous ouverts (`valeursDAvant`, `noteEnPreparation`, purge de `modification`, `'{}'`, `note_version.lot`…) ; F17 et F18 restent des questions (§4 de `a-valider.md`).

## 6. Pistes transversales

1. **Deux mécanismes page ↔ élément, liens polymorphes** : confirmée (A2, C8, D10, E5, B6 ; `amelioration_equipement.cible`, E1). Écartés : `note_cellule` et `ecart_source` (0 orpheline), pointeurs de journal et de notes (voulus).
2. **Sous-ressource sans clé étrangère vers le parent** : confirmée (C2, D1, E1). `historique` écartée (83 % de lots sans version).
3. **Clé directe qui double un chemin** : écartée (`arme.type_id`, `ethnie_resistance`, `creature.invocation_id` : garde-fous) ; `sort.magie_id` devient clé composée (B12).
4. **Colonne jumelle parent / enfant** : confirmée (C1, D3, E3, E2, F1).
5. **Lignes et colonnes en double** : confirmée en partie (D6 `type = libelle` 89/89, A11). Écartées : `nom_lecture` (R159), `panneau_regles_bloc.rang`/`ordre`, `capacite_variable`.
6. **Mêmes libellés sans clé** : confirmée (B6, C11, D5, D6) ; butin ~ ressources : question (Q15) ; équipement : écartée.
7. **Familles parallèles** : confirmée (B7, E11, D5, F11, F2) ; `classe_objet_depart` ~ `metier_objet_depart` écartée (deux parents).
8. **`*_brut` et JSON dans du texte** : confirmée (A3, B2, A6, F7, B10, C9, D8, D9, E7) ; écartés : `historique_modification.cle/avant/apres`, `lot.contenu` (lot atomique, R275).
9. **Table partagée par condition** : confirmée (A4, B5) ; `ressource` par genre cohérente mais sans garde (E9) ; aucune dans F.
10. **Chaînes à trois niveaux** : confirmée (A1, C2, C4, D1) ; écartée pour E et F (chaînes de référence, un parent par table).

## 7. Constats écartés (à ne pas relire)

- **A** : `mot_cle.cle` ≈ `page.titre_cle` (espace de noms commun) ; `*_cle` calculés (convention) ; `regles_onglet_entree.id` (CHECK) ; tables logiques de lots ; `page_tag` contre `page.mot_cle_id` ; `mot_cle_ancienne_cle`.
- **B** : `sort.mot_cle_id` contre `sort_mot_cle` (R309, R114) ; `sort.definition/couleur/icone` à 0 (R309 (14)(17)) ; `evenement.annee`, `magie.onglet/ordre`, `evenement_extrait.texte` (conventions) ; `evenement.rang`.
- **C** : `race_magie.ordre`, `race_classe.ordre` ; matrices complètes (R8) ; `capacite.ligne` ; `ethnie.slug` ; `capacite.classe_id` + `specialite_id` (clé composée) ; `capacite_variable`.
- **D** : `creature.invocation_id` (garde-fou) ; sections 8 et 8 bis (R67) ; rubrique « capacités » (R66) ; `monstre_espece_bloc`, `monstre_echelle.*_brut` ; trous de rang, portraits NULL (R69, R65).
- **E** : `arme.type_id` (deux sens) ; `arme_famille.nom` = `nom_lecture` (R159) ; prix calculés (R207) ; `bonus_degats` (R167) ; `recette_ingredient` ; `bouclier.nom`, `armure.nom` (R10) ; id de `accessoire_effet`.
- **F** : tables logiques des lots ; `lot_id` sans clé ; `numero_donne`, `modification.apercu` ; `bourse_*` (R193, R218) ; `alignement_*` ; `v_personnage_controle`, `v_personnage_visible` ; `action_id` ; `personnage.race_id`/`ethnie_id` (migration 0038).

**Refaire cette relecture** : les commandes de l'en-tête (contrôles, audit, relevé par lot), puis six lots `tech-db` en lecture seule (`relecture-db` §3). Chaque « preuve » dit quoi rejouer.

## 8. Questions au propriétaire

Elles sont aussi dans [`a-valider.md`](a-valider.md), §14 (Qn ici = RLn là-bas). Questions de jeu seulement ; rien n'est changé avant ta réponse. La technique pure est au §3. **Valeur** = instruite par `game-design` le 2026-12-14 (sources et décisions R…) : Q9 et Q10 étaient déjà tranchées, Q13 et Q17 restent à poser, Q16 reste à appliquer.

| Q | Constats | Question | Options |
| --- | --- | --- | --- |
| Q1 | B10, C3, D4, E7 | Quand le texte d'une règle tel qu'écrit et sa valeur chiffrée peuvent s'écarter, lequel fait foi ? | (a) le texte, les valeurs se refont du texte ; (b) la valeur chiffrée, le texte se rend |
| Q2 | B9, D12, E12, F | Quelles règles et listes aujourd'hui non modifiables sur le site doivent le devenir (constantes de la fiche, paliers, états, dieux, invocations, maladies, familiers, bâtiments…) ? | (a) toutes ; (b) aucune ; (c) celles que tu nommes |
| Q3 | A1 | Un synonyme du glossaire appartient-il au terme (qui garde son identité si sa page change) ou à la page, au sort ou au repère, comme dans R309 (14) ? | (a) au terme ; (b) à l'élément |
| Q4 | A4 | La page « Relations entre les races » (tirée d'un classeur, hors Codex) doit-elle se modifier comme les pages du Codex ? | (a) oui ; (b) non |
| Q5 | A7 | Les 168 notes de cellule des classeurs, déjà copiées dans les remarques, se gardent-elles comme trace ? | (a) oui ; (b) on les retire |
| Q6 | A12 | « IC » et « Action rapide » désignent-ils « Instant Cast » ou « Actions et mouvements » ? | (a) Instant Cast ; (b) Actions et mouvements ; (c) les deux, avec une page de choix |
| Q7 | B3 | Veux-tu trier ou filtrer les sorts par coût de chakra, portée ou zone ? | (a) oui, on garde les valeurs chiffrées ; (b) non, le texte suffit |
| Q8 | B7 | La phrase recopiée dans les constantes de règle (27 sur 37 ne sont plus dans leur page) sert-elle encore ? | (a) trace d'import, gardée ; (b) retirée, seule la valeur chiffrée fait foi |
| Q9 | B8 — **valeur**, **déjà décidée** | Surcharge magique : R163 dit « Arcane ou Corruption : Surcharge magique à +2 » et « l'Arcane et la Corruption n'en ont pas » (de faiblesses). La base est conforme : les deux résistances y sont, et les 2 lignes que la déduction de B8 ajouterait les contrediraient. L'exception est voulue, comme celle de la Somnolence (R250) | rien à répondre ; B8 garde les deux exceptions |
| Q10 | C1 — **valeur**, **déjà décidée** | Drakos : R13 fait de l'onglet de la race la source, soit santé de départ 13 et chakra 10 ; le moteur de la fiche lit déjà l'onglet. Seule la copie tirée de la fiche V15.2.2 (10 et 13) est périmée : elle part avec la fusion de C1 | rien à répondre |
| Q11 | C11 | Un « peuple » de la matrice des relations est-il une « ethnie » de la fiche (49 noms communs sur 69) ? | (a) oui, on les relie ; (b) non, deux listes |
| Q12 | C5 | Le texte d'un don d'ethnie se modifie-t-il à un seul endroit ? | (a) sur le don de la race ; (b) sur l'ethnie |
| Q13 | C — **valeur** | Une corde de départ de 5 m, 10 m ou ×5 (15 classes) est-elle la « Corde (5-10m) » du catalogue ? Aucune décision ne le dit | (a) oui, on relie les 15 et la longueur reste écrite sur la ligne de la classe ; (b) non, on garde le texte seul |
| Q14 | D3 | Une carte de monstre peut-elle avoir un autre type, alignement ou échelle de puissance que son espèce (jamais aujourd'hui) ? | (a) non, ils montent à l'espèce ; (b) oui, ils restent sur la carte |
| Q15 | D5 | Les capacités des créatures invoquées (Bond, Folie de guerre…) sont-elles celles des monstres (texte différent pour 68 noms sur 121) ? Le glossaire du butin reste-t-il séparé des objets d'équipement (R57) ? | (a) une seule liste / (b) deux ; glossaire : (a) séparé / (b) relié aux 64 objets de même nom |
| Q16 | E2 — **valeur**, **déjà décidée** | Prix de l'Os : R328 (2026-12-03) tranche « 800 RF, soit 8 RO ; le 80 RO de la source est faux », à appliquer par lot de site. L'extrait du 12-12 dit toujours « 800 RF / 80 RO », sans ligne d'historique sur l'Os : le lot n'est pas passé | rien à répondre ; lot à déposer (nature `decision`, R328), avec la réponse à Q17 |
| Q17 | E2 — **valeur** | Acier d'arme : le tableau des Armes dit « 200 RF / 20 RO », celui des Armures « 2 000 RF / 20 RO ». Même écart pour 7 autres matériaux d'arme. Le prix en RO est le même dans les deux tableaux ; R49 et R328 ne permettent pas de conclure. Quel prix ? | (a) 2 000 RF, soit 20 RO, comme les Armures ; (b) 200 RF, soit 2 RO, comme le tableau des Armes |
| Q18 | E1 | Si les totaux d'amélioration se calculent, le bouclier affichera « 1 550 RO + 2 matériaux » au lieu de « 1550 ». Cas de Q1 | (a) calculer ; (b) garder le texte de la source |
| Q19 | F1 | Garde-t-on pour toujours la mention « livré à la main » des 320 lots d'avant la version 0.7 ? | (a) oui, une colonne dédiée ; (b) non, on les rattache à la version qui les contient |
| Q20 | F6 | La table des rôles d'utilisateur (vide, plus lue depuis R318) peut-elle être supprimée ? | (a) oui ; (b) on la garde pour des rôles à venir |

**Déjà posées, toujours ouvertes** (non reposées) : F2, F10, F11 du §4 de `a-valider.md` ; C6 du §13 (bornes des races) ; Q27 du §3 (Drakos orange) ; E6 du §4 (armures composées) ; Golem de corail (`docs/bestiaire.md:387`). **Proches** : Q8 prolonge B1 et B1-1 du §13 ; Q16 est E4 du §13, décidée en R328 ; Q17 recoupe E6 du §4 ; `page_entite` et `page.donnees` reviennent sur les choix de forme F5 à F7 du §1.
