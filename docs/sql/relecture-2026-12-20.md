# Relecture finale de la base — 2026-12-20

Relecture de contrôle après les quinze chantiers ouverts par la [relecture du 2026-12-14](relecture-2026-12-14.md) (suivi : [chantier.md](relecture-2026-12-14/chantier.md)). Lecture et mesure seulement : **rien n'est corrigé ici**.

Demande du propriétaire (2026-12-14) : « J'aimerai faire un audit complet sur la qualité de la base de données. Je veux que les tables soient les mieux organisées possible pour une architecture globale rest . Je ne veux pas de valeurs doublées ni de tables qui soient trop imbriquées de façon indirecte. » Objectifs : aucune régression, une base stable, des requêtes rapides.

## Synthèse pour le propriétaire

**En une phrase : la base est saine, stable et rapide ; sur les 72 problèmes relevés le 14 décembre, 52 sont réglés, 13 sont gardés exprès (par vos décisions ou parce que les régler changerait des adresses ou le moteur de la fiche) et 7 restent à faire, tous mineurs.**

- **Aucune régression, aucune donnée cassée.** Le moteur SQLite ne trouve aucune corruption, aucun lien ne pointe dans le vide, tous les contrôles du site passent.
- **Mieux rangée.** La base a 65 colonnes de moins, 28 index de moins, et chaque page est reliée à son élément par un seul chemin au lieu de deux. Les copies les plus lourdes (le JSON des pages, les prix recopiés, l'historique à plat) ont disparu.
- **Toujours rapide.** Fabriquer les 1 323 pages du wiki prend 0,2 seconde. Les 111 listes de l'API se lisent en moins de 0,1 seconde à elles toutes. Aucune requête ne relit une grande table en boucle.
- **Ce qui reste** : un vrai défaut à corriger (un message d'erreur du bestiaire mal traduit, D-1), une poignée de colonnes et d'index qui ne servent plus, et dix vues que plus aucun code ne lit. Quelques points demandent votre avis (§6).

| | Le 14 décembre | Aujourd'hui |
| --- | --- | --- |
| Problèmes ouverts | 72 | 7 (plus 13 gardés exprès) |
| Défauts graves (« bloquant ») | 0 | 0 |
| Défauts « à corriger » | 34 | 1 nouveau (D-1) |
| Intégrité, liens | ok, 0 erreur | ok, 0 erreur |

## 1. Base lue et méthode

**Base.** Extrait du site de dev du 2026-12-20T02:40:02Z (`var/extrait/maverick-dev.db`), site 0.8.126, schéma 185 ; 30,3 Mo.
**Méthode** (skill `relecture-db`) : audit automatique (`node --no-warnings .claude/skills/relecture-db/audit.mjs --sortie <dossier>/audit.md`, plus `--json`) et relevé d'architecture par lot (`architecture.mjs --lot X`) ; six lots relus en parallèle par des agents `tech-db`, en lecture seule, chaque statut prouvé par une requête rejouable (`node:sqlite`, `readOnly`) ; sections 13 et 14 vides dans l'extrait, jugées par le schéma, le code et une copie en mémoire remplie de 150 puis 600 fiches d'essai. Lots : A = sections 0, 1, 10, 11 ; B = 2 à 5 bis ; C = 6, 7 ; D = 8, 8 bis ; E = 9 ; F = 13 à 15.

## 2. Bilan des 72 constats initiaux

| Lot | Fait | Laissé volontairement | Ouvert |
| --- | --- | --- | --- |
| A | 8 | 2 (A1, A8) | 2 (A5, A10) |
| B | 8 | 3 (B3, B8, B9) | 1 (B10) |
| C | 11 (dont C4, C9 avec un reste laissé) | 1 (C12) | 0 |
| D | 7 | 3 (D5, D10, D12) | 2 (D4, D8) |
| E | 8 | 2 (E4, E12) | 2 (E6, E9) |
| F | 10 (dont F8 en partie) | 2 (F4, F6) | 0 |
| **Total** | **52** | **13** | **7** |

**Nouveaux constats** (§4) : 0 bloquant, 1 à corriger, 18 suggestions, 8 questions.

## 3. Statut par constat

### Lot A : pages, mots-clés, sources

| # | Statut | Preuve ou raison |
| --- | --- | --- |
| A1 | laissé | Q3 (R368, R309 (14)) : le synonyme appartient à l'élément. `v_mot_cle_synonyme` à trois branches (0161), 54 lignes en 0,1 ms, `SEARCH` seulement. |
| A2 | fait | `page_entite` absente (0159) ; `v_page_entite` 3 884 lignes, lecture par `(entite_table, entite_id)` sans parcours (0,7 ms). |
| A3 | fait | `page.donnees` absente (0160). |
| A4 | fait | `ressources/wiki.mjs:54` filtre sur `type` (R369). `page.source_ref` reste (provenance, rien à y investir). |
| A5 | laissé (choix) | `regles_onglet.ouverture_page_id` = `entree.page_id` pour 6 onglets sur 6 ; cycle `DEFERRABLE` intact. Suggestion. **Laissé** : la copie n'est pas dérivable. `ouverture_page_id` dit quelle page du menu ouvre l'onglet, et ce n'est pas toujours la première (« Fiche de personnage » ouvre sur `guide/creer-son-personnage`) ; depuis R385, l'édition la change indépendamment de `rang` (`edition-plan.mjs`, domaine `onglet`). `entree.page_id` n'en dit rien : retirer la copie perdrait un choix. Le cycle reste `DEFERRABLE`. |
| A6 | fait | `classeur` (0184) : 26 classeurs, 161 sources, 0 `source.id` incohérent. |
| A7 | fait | `note_cellule` absente (0185, R370). |
| A8 | laissé en partie | Définition, couleur, icône portées par les éléments (`v_mot_cle`). NOT NULL de `mot_cle_id` non posé (R309) ; prêt : 0 page et 0 sort sans mot-clé. |
| A9 | fait | `CHECK (id = type || '/' || slug)` : 0 écart. |
| A10 | fait (0189) | `page_source`, `page_tag`, `alias`, `source_onglet` restent en rowid : gain possible ~160 Kio. Suggestion, à joindre à une migration de ces tables. `alias`, `page_tag`, `page_source`, `source_onglet` en `WITHOUT ROWID`. Leçon : ces lectures portent un `ORDER BY`. |
| A11 | fait | Restent les 4 écritures d'origine (Mordhau, R184/R185, etc.) sur 79 alias. |
| A12 | fait | 0 alias en double d'un synonyme ; `guide/action-rapides-ic` supprimée et redirigée (R383, R386). |

### Lot B : règles de la fiche, magies, dieux, chronologie

| # | Statut | Preuve ou raison |
| --- | --- | --- |
| B1 | fait | `magie.mot_cle_id` absente (0178). |
| B2 | fait | `page.donnees` absente ; frontmatter calculé (`pages-db.mjs#donneesDesPages`). |
| B3 | laissé | R372 (Q7) : colonnes chiffrées de `sort` gardées ; les 5 copies retirées (0177). |
| B4 | fait | `sort_type.type` → `type_sort` ; libellé par `v_mot_cle`. |
| B5 | fait | `mode_hyper_effet` (58) séparée de `mode_hyper_lecture` (217) ; id composite figé. |
| B6 | fait | `dieu.mot_cle_id`, `affinite.magie_id`, `competence`/`caracteristique.mot_cle_id`. |
| B7 | fait | `constante_equipement` fondue dans `regle_constante` (57 lignes, R373). |
| B8 | laissé (tranché) | R163, R250 ; une vue serait fausse sur 4 combinaisons sur 54. Question en suspens (§6). R408 : « non, résistants » ; commentaire de `schema.sql` reformulé (0189). |
| B9 | laissé | R367 ; 4 ressources en lecture seule avec raison (chantier.md §5, chantier 14). |
| B10 | fait en partie (0187) | 7 colonnes `*_brut` sans écart (R366 demande leur retrait) : `etat.type_brut` 21/21, `meteo_effet.element_brut` 66/66, `magie_ethnie_secondaire.ethnie_brut` 2/2, `initiative_agilite.bonus_brut` 5/5, `mode_hyper_depassement.tours_brut` 5/5, `magie_resistance.cible_brut` 95/105, `etat_palier.libelle_brut` 52/65. 5 `*_brut` retirés ; restent `magie_resistance.cible_brut` (10/105) et `etat_palier.libelle_brut` (13/65), écarts réels. |
| B11 | fait | `magie_npm_plafond`, `magie_role` absentes ; `magie.npm_plafond` présente. |
| B12 | fait | Clé composite `sort(specialisation_id, magie_id)` : 280/280 cohérents. |

### Lot C : classes et races

| # | Statut | Preuve ou raison |
| --- | --- | --- |
| C1 | fait | `race_onglet` fondue dans `race` (0162). |
| C2 | fait | Enfants de race et `classe_annexe_entree` reliés directement à leur parent. |
| C3 | fait | `v_classe_depart` rend maîtrises et inventaire (R366, R376). |
| C4 | fait, reste laissé | `maitrise_arme_part.id` entier, vue `v_maitrise_arme_part_famille`. Les 68 parts de classe redisent `classe_maitrise_arme` (68/68) tant que le moteur lit `maitrise_arme_part` (`fiche-regles.mjs:447`). |
| C5 | fait | 44 cellules stockées, le reste dérivé (`v_race_don_tableau_cellule`) ; `ethnie.descriptif` NULL pour les 69 ethnies à don (R375). |
| C6 | fait | `race_magie.rang_onglet`, `v_race_magie_innee` (R11, Nain = 5). |
| C7 | fait | `classe_annexe` absente ; `UNIQUE(classe_id, magie_id, rang)`. |
| C8 | fait | `page_entite` absente. |
| C9 | fait, reste laissé | 7 `*_brut` gardés (écritures de source) ; `ethnie.race_brut` : 29 écarts (chantier 4). |
| C10 | fait | `ethnie_resistance.cible_type` retirée. |
| C11 | fait | `peuple.ethnie_id` nullable (0164, R374) : 49/69. |
| C12 | laissé | Le moteur lit la structure (chantier.md §5, chantier 9). |
| Cordes (R376) | fait | 15/15 lignes liées à « Corde (5-10m) ». |

### Lot D : bestiaire

| # | Statut | Preuve ou raison |
| --- | --- | --- |
| D1 | fait | Clés directes des valeurs de capacités et des types d'attaque (0154). |
| D2 | fait | `monstre_butin` sans `score_*`. |
| D3 | fait | R377 : `monstre_espece.type_id`, `alignement_id` (0170). |
| D4 | **laissé** (lot 2, 2026-12-21) | `monstre_rubrique.texte` est la source éditable de la carte : le rendu (échelles EP, panneau « Attention », cibles par ligne) et le rejeu d'un lot en dépendent, et les 6 tables typées en sont dérivées (`monstre-champs.mjs`). Rendre le texte des tables inverserait ce sens (réécriture du rendu, du rejeu et de l'éditeur), sans extrait pour mesurer les écarts texte/valeurs dans cette session. Plan : mesurer d'abord les écarts sur l'extrait (rubrique par rubrique : `sante`, `chakra`, `barriere`, `vitesse` d'abord, sans échelles), puis ne rendre depuis les tables que les rubriques sans écart ; les textes libres (`tactique`, `competences`) restent. À décider avec le propriétaire. |
| D5 | laissé | R388, R67, R378. |
| D6 | fait | `monstre_defense.cible_cle` à clé (0173, R406) : 0 orphelin sur 2 725. |
| D7 | fait | Table `lieu` (68) ; seul « ??? » sans lien (R389). |
| D8 | fait (0191) | `monstre.categorie_brut` -> `categorie_ecriture`, gardée seulement si elle diffère du libellé de `CATEGORIES` ; `categorie_brut` servie calculée. |
| D9 | fait | Plus de `texte_brut` ; `creature.fpvsia_brut` gardé (test). |
| D10 | laissé | `monstre.id` porte l'espèce : le changer changerait les adresses d'API. |
| D11 | fait | `cible_degat` → `type_degats`, arc exclusif. |
| D12 | laissé | R367 ; section 8 en lecture seule (chantier 14 : textes recopiés dans `corps_md`). |

### Lot E : équipement, ressources, craft, métiers

| # | Statut | Preuve ou raison |
| --- | --- | --- |
| E1 | fait | `amelioration_cible` + clé ; total par `v_amelioration_total`. |
| E2 | fait | Prix lus dans `ressource` (0172) ; 0 `prix_incoherent` dans `ecart_source` (mais aucun code ne recalcule la table). |
| E3 | fait | Dé en surcharge (4/161) par `v_arme` ; portées laissées (R50). |
| E4 | laissé | R366 : `accessoire_effet.niveau_brut` et `prix_brut` ont des écarts. |
| E5 | fait | `page_entite` absente. |
| E6 | fait (0187) | `metier_bonus.cible` et `cible_cle` redisent `competence_id` (139/139), jamais lues. |
| E7 | fait en partie | `*_brut` de la section 9 : 69 → 60, les restants tenus par R366. |
| E8 | fait | Copies retirées ; `potion.rang` et `armure.type` gardés comme prévu. |
| E9 | **ouvert** (en partie) | Garde de genre posée sur les 9 extensions ; les bâtons gardent `baton_magique.recette_id` (42) à côté de `recette_produit`. |
| E10 | fait | Matériaux reliés par clé à leur table. |
| E11 | fait | `constante_equipement` fondue (0175, R373) ; `materiau_armure` et `materiau_bouclier` gardés séparés. |
| E12 | laissé | R367 ; 6 ressources en lecture seule avec raison (chantier 14). |

### Lot F : fiches, édition, notes de version

| # | Statut | Preuve ou raison |
| --- | --- | --- |
| F1 | fait | `historique_lot` (R381) : 415 lots, 7 783 lignes, `resume` stocké 35 Ko contre 777 Ko. |
| F2 | fait | Modifications livrées purgées (0182). |
| F3 | fait | En-tête de lot non redit (0181). |
| F4 | laissé | Gros lot sur le moteur, écarté au chantier 13 ; restent `personnage_acquis_choix.source` et `personnage_resistance_choix.source` polymorphes. |
| F5, F11, F12 | fait | `personnage_sort_prepare`, `personnage_objet`, `personnage_portrait` (0183) ; `personnage` 53 → 49 colonnes. |
| F6 | laissé | Q20, R382 : `utilisateur_role` gardée. |
| F7 | fait | `note_version_ligne_partie` : 285 lignes. |
| F8 | fait en partie | `cle <> '{}'` ; l'effectif dans le texte reste (texte publié). |
| F9 | fait | `note_version.livraison_id`, index unique partiel ; l'API garde `lot`, calculé. |
| F10 | fait | 2 745 jointures identiques entre notes et historique. |

## 4. Constats nouveaux

| # | Gravité | Objet | Constat | Preuve | Proposition |
| --- | --- | --- | --- | --- | --- |
| D-1 | fait (#662) | `GARDES_DE_LA_BASE` (`client/serveur/edition.mjs:174`) | Le message des 5 déclencheurs de la 0173 (`monstre_defense_cible_cle_etat_degat_ou_generique`) n'y est pas : `refuseeParLaBase` ne le reconnaît pas, une cible inconnue donne le message brut, probablement une erreur 500 au lieu d'un refus 422 lisible. | `Grep` du message dans `client/` : 0 hors migration. | Ajouter l'entrée et un test (`tech-back`). |
| A-1 | suggestion | `source.url` | Égale à `texte` pour les 14 sources `nature = 'url'`. | 14/14. | Retirer, ou garder pour la lisibilité. |
| A-2 | question | `correction.classeur` | Texte libre ; 70/71 lignes citent un classeur absent de `classeur`. | 70/71. | Relier ou laisser (provenance). |
| A-3 | suggestion | `cle_page` | `UNION` imbriqué, 3 tris temporaires, lu en boucle (`mots-cles-ancrage.mjs:295`). | 0,06 à 0,14 ms par appel. | À mesurer si les candidats grossissent. |
| B-1 | fait (0187) | index `sort_mode_mode`, `sort_bonus_maitrise_champ`, `niveau_deblocage_code`, `sort_niveau` | Sans requête nommée ; `sort_niveau` ne sert que `db:check` (420 lignes). | `Grep` + `EXPLAIN`. | Retirer (règle 0145), ou nommer le lecteur. |
| B-2 | fait (0186) | vues `v_mode_hyper_lectures`, `v_sort_bonus_au_nm`, `v_competence`, `v_resistance_combinaison` | Aucun lecteur hors tests et commentaires. | `Grep`. | Retirer ou garder comme documentation (§5). |
| B-3 | suggestion | `magies-db.mjs:161` | Matérialise `v_mot_cle` (1 764 lignes) pour 9 types de sort. | `EXPLAIN` : `MATERIALIZE`, index automatique. | Joindre `mot_cle` directement ; gain faible. |
| B-4 | fait (0186) | `mode_hyper_effet.libelle` | Copie du nom : 29/29 magies, 24/29 races ; 5 écarts d'orthographe (« Elfe Noir », « Namazus », « Fongoïde »…). | Jointure. | Lire le nom lié (R366) ou aligner. |
| B-6 | question | R367 | 4 ressources du lot B, 6 du lot E et la section 8 restent en lecture seule, chacune avec sa raison (chantier 14). | Registre REST. | Confirmer ces raisons. |
| B-7 | fait (R408, 0189) | B8 | « Arcane et Corruption sont-elles vulnérables à la Surcharge magique ? » reste posée ; le commentaire de `schema.sql` (vers la ligne 740) est à reformuler en citant R408 (la décision « non, résistants » est R408 ; R407 est la puce des familiers). | chantier.md §5. | Au propriétaire. |
| C-1 | suggestion | `peuple.race_id` | Égal à `ethnie.race_id` pour les 49 peuples à ethnie ; sert aux 20 autres. | 49/49. | Garder. |
| C-2 | fait (0186) | vues `v_classe_capacite`, `v_race_classe_accessible`, `v_race_magie_accessible` | Lues seulement par des tests ; `v_race_magie_accessible` ignore R11. | `Grep`. | Retirer avec les tests (§5). |
| D-2 | fait (0186) | `v_creature_sort` | Sans lecteur, déjà relevée en novembre. | `Grep`. | Retirer. |
| D-3 | fait (0191) | `monstre_attaque_type.libelle` | Redit `type` 481/499 (18 écarts d'accent). | Requête. | Écriture d'origine ou libellé du mot-clé, comme 0170. |
| D-4 | fait (0191) | `creature_attaque.type_brut` | Redit les types (73 lignes, 17 écrites autrement). | Requête. | Idem D-3. |
| D-5 | suggestion | arc de `monstre_defense.cible_cle` | Rien n'interdit qu'une clé existe dans deux vocabulaires (0 aujourd'hui). | 3 requêtes de chevauchement : 0. | Documenter l'invariant ou le contrôler dans `db:check`. |
| D-6 | gardé | `monstre_espece_lieu.lieu_ecriture` | 6/7 valeurs redisent `lieu.nom`. | Jointure. | Gardée : déjà « écriture seulement si elle diffère de `lieu.nom` » (0171, casse) ; rien à retirer. |
| D-7 | question | REST : `valeurs-de-capacites`, types d'attaque | Restent enfants calculés de `monstres` ; changer l'imbrication change les adresses. | `bestiaire.mjs:57-78`. | Statu quo, sauf demande. |
| E-1 | fait (0187) | index `metier_bonus_cible` | Sans lecteur ; lié à E6. | `Grep` : 0. | Retirer avec E6. |
| E-2 | fait (0187) | index `ressource_nom_cle` | Sans lecteur : les recherches donnent aussi le genre et prennent `ressource_genre_section_cle`. | `EXPLAIN`. | Retirer. |
| E-3 | fait (0186) | index `accessoire_effet_cible_par_cible` | Index sur une clé polymorphe, sans lecteur. | `Grep` : 0. | Usage prévu ? Sinon retirer. |
| F13 | suggestion | `modification_lot` / `historique_lot` | 4 colonnes redites pour un lot livré (déjà laissé au chantier 13 : le rejeu lit l'en-tête). | `edition.mjs:3199`. | Garder. |
| F14 | suggestion | ressource `parties` | Enfant de `note_version` alors que sa clé vise `note_version_ligne` : un niveau sauté. | `wiki.mjs:439-449`. | Parent composite ; change des adresses. |
| F15 | suggestion | `edition-lots.mjs:2323` | `SELECT *` charge le JSON de tous les lots, alors que le commentaire dit « sans contenu ». | Code. | Nommer les colonnes (`tech-back`). |
| F16 | fait (0186) | vues `v_groupe_controle`, `v_personnage_metier_bonus` | Sans lecteur hors tests. | `Grep`. | Retirer ou garder (§5). |
| F17 | suggestion | `personnage` (49 colonnes) | Groupes 1:1 restants (`armure_*`, `bouclier_*`, `mode_hyper*`). | `table_info`. | Seulement sur demande (format des fiches). |
| F18 | question | `personnage.proprietaire_id` | Effacer un compte qui a une fiche est refusé (R313 (2), état provisoire). | `utilisateurs.mjs:105-108`. | Échéance des fiches détachées. |

**Écartés** (conventions) : clés étrangères `origine → famille` sans index (provenance, `index-releve-0145.md`) ; clés composites `(ressource_id, genre)` couvertes par la clé primaire ; 39 clés de `personnage_*` sans index et `modification_lot.resolu_par` (choix consignés) ; colonnes jumelles gardées par clé composée (`race_don.race_id`, `creature.invocation_id`, `capacite.classe_id`) ; `ethnie.slug` (convention d'id) ; `regle_constante` à valeurs égales (ids sémantiques) ; `page_tag.tag_id` ≠ `page.mot_cle_id` (deux rôles) ; trous de rang des onglets ; index automatiques sur des tables de moins de 200 lignes ; `capacite_ligne` couvert par `capacite_emplacement` mais documenté (`base-sqlite`).

## 5. Thèmes transversaux qui restent

1. **Dix vues sans lecteur dans le code** (règle 0145 : une vue sans lecteur se retire) : `v_classe_capacite`, `v_race_classe_accessible`, `v_race_magie_accessible`, `v_mode_hyper_lectures`, `v_sort_bonus_au_nm`, `v_competence`, `v_resistance_combinaison`, `v_creature_sort`, `v_groupe_controle`, `v_personnage_metier_bonus`. Plusieurs servent de miroir à un test ou de documentation (onglet DB) : à garder en le disant, ou à retirer avec leurs tests.
2. **Sept index sans requête nommée** : B-1 (4), E-1, E-2, E-3.
3. **Copies restantes** : `*_brut` sans écart (B10), `metier_bonus.cible*` (E6), `mode_hyper_effet.libelle` (B-4), `monstre_attaque_type.libelle` et `creature_attaque.type_brut` (D-3, D-4), parts de classe de `maitrise_arme_part` (C4).
4. **`ecart_source`** n'est recalculée par aucun code après une édition (E2) : son contenu vaut à la date de l'import.

## 6. Stabilité

| Contrôle | Résultat |
| --- | --- |
| `PRAGMA integrity_check` | ok |
| `PRAGMA foreign_key_check` | 0 violation |
| `npm run db:check` (extrait) | vert, 0 problème, 0 avertissement |
| `npm run db:controler-migrations` | vert |
| `npm run db:doc -- --check` (`docs/sql` à jour) | vert |
| `schema.sql` contre l'extrait | identiques (seule `extrait_meta`, propre à l'extrait, en plus) ; `user_version` 185 = dernière migration (0185) |
| Tables non STRICT, sans clé primaire | aucune |
| Vues en erreur | aucune |
| Déclencheurs | 15 (0151, 0166, 0173), tous des gardes ; le message de la 0173 manque au service (D-1) |

## 7. Performance

**Avant / après.** L'extrait du 2026-12-12 n'est pas archivé : les chiffres « avant » viennent des PR des chantiers, mesurés sur la même base avant et après chaque migration.

| Mesure | Avant | Après | Source |
| --- | --- | --- | --- |
| Pages fabriquées (`db-export-pages`) | 1 324, identiques à chaque chantier | 1 323 en **0,21 s** (3 essais : 0,210 / 0,221 / 0,218 s) | PR #570, #580, #585, #620, #630 ; mesure du jour |
| Fabrication de l'extrait | — | **0,48 s** (2 essais : 493 / 477 ms), 30,3 Mo | mesure du jour |
| `db:check` : suppressions du journal | 1,23 ms (parcours complet) | 0,115 ms (index partiel) | PR #641 |
| `v_page_entite` entière | 2,1 ms (table) | 2,5 ms (vue) ; 7 ms aujourd'hui, 3 884 lignes ; par clé 0,7 ms | PR #585 ; lot A |
| `v_personnage_maitrise_arme` | 0,23 ms | 0,21 ms | PR #616 |
| Options de maîtrise pour la fiche (une fois par build) | 0,66 ms | 1,02 ms | PR #616 |
| `v_classe_depart` | — | 0,06 ms par classe | PR #618 |
| Insertion d'une note de version | 15 µs | 14 µs | PR #578 |
| Index (méthode de l'audit) | 572 | 545 | rapports |

**Requêtes les plus lues, aujourd'hui** (médiane de 5 lectures) :
- `/api/v1/` : les **111 ressources** listées (limite 500) en **88,5 ms au total**, 0 erreur. Les plus lentes : `mots-cles` 34,6 ms (1 764), `relations-entre-peuples` 8,0 ms (4 761), `entites-des-pages` 6,9 ms (3 884), `pages` 4,6 ms, `dons-de-classe` 2,8 ms, `sorts` 2,6 ms, `monstres` 2,5 ms.
- `GET /api/fiche/regles/` (règles de la fiche lues dans la base vivante, chantier 14) : 390 à 610 ms au premier calcul, puis 0,1 ms tant que la clé de changement ne bouge pas.
- Fiches (copie en mémoire, 150 et 600 fiches d'essai) : `v_personnage_controle` pour une fiche 11 à 12,6 ms, constant ; lecture d'une fiche par `v_personnage_visible` 0,3 ms ; liste d'un compte 0,7 ms.

**Plans de requête** (`EXPLAIN QUERY PLAN`, vues de la section 12 et requêtes ajoutées par les chantiers) : **aucun parcours complet d'une grande table en boucle interne**. Index automatiques seulement sur de petites tables (`maitrise_arme_part` 154 lignes, `classe_maitrise_arme` 68, `v_niveau` 20, `utilisateur`, tables de fiches) ; tris temporaires sur 14 à 480 lignes, en lecture unique. À surveiller : `mots-cles` dans l'API (34,6 ms), `cle_page` lue en boucle (A-3) ; à remesurer sur une base de production remplie de fiches.

**Comptes** (schéma 143 rebâti depuis `data/schema.sql` du commit qui précède la migration 0144, puis schéma 185 ; lignes et index de l'audit lus sur les extraits) :

| | Schéma 143 (2026-12-12) | Schéma 185 (2026-12-20) | Écart |
| --- | --- | --- | --- |
| Tables | 222 | 226 | +4 |
| Vues | 31 (+1 de l'extrait) | 40 (+1 de l'extrait) | +9 |
| Index déclarés | 216 | 188 | −28 |
| Index implicites (clés uniques) | 250 | 260 | +10 |
| Colonnes | 1 898 | 1 833 | −65 |
| Clés étrangères | 465 | 464 | −1 |
| Déclencheurs | 0 | 15 | +15 |
| Lignes (extrait) | 52 579 | 48 477 | −4 102 |

## 8. Questions au propriétaire

1. D4 : faut-il appliquer R366 au bestiaire (les valeurs typées font foi, le texte des rubriques se rend depuis elles), ou garder le texte comme source ?
2. B-7 (B8) : Arcane et Corruption sont-elles vulnérables à la Surcharge magique ?
3. F18 : quand les fiches détachées d'un compte effacé se font-elles (R313 (2)) ?
4. B-6 : les raisons qui laissent 11 ressources et la section 8 en lecture seule (chantier 14) vous conviennent-elles ?
5. Dix vues sans lecteur (§5) : les garder comme documentation ou les retirer ?

Les autres questions (A-2, B-2, B-4, D-3, D-4, D-6, D-7, E-3) sont techniques : le `leader-technique` les tranche en lançant le lot correctif.

## 9. Lots correctifs proposés

| Lot | Contenu | Qui |
| --- | --- | --- |
| 1 (urgent, petit) | D-1 : message de la 0173 dans `GARDES_DE_LA_BASE`, avec un test | `tech-back` (circuit direct possible) |
| 2 | Ménage : 7 index (B-1, E-1, E-2, E-3), vues sans lecteur retenues, `metier_bonus.cible*` (E6), `*_brut` sans écart (B10), une migration | `tech-db` |
| 3 | Lecture : `SELECT *` de `edition-lots.mjs` (F15), `magies-db.mjs:161` (B-3) | `tech-back` |
| 4 (sur décision) | D4, parts de classe (C4, après passage du moteur), bâtons (E9), adresses REST (D-7, F14) | selon les réponses |
