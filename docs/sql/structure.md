# Structure de la base de données

> **Document généré** depuis [`data/schema.sql`](../../data/schema.sql) par `npm run db:doc` (dans `client/`) : ne pas l'éditer à la main, la CI vérifie qu'il est à jour (`npm run db:doc -- --check`).
> Schéma version 208 : 239 tables, 0 tables de recherche plein texte (FTS5) et 30 vues. Les conventions de nommage et de typage sont en tête du schéma ; le raisonnement est dans [`conception.md`](conception.md) (les commentaires du schéma l'appellent `design.md`).

« Obligatoire » = `NOT NULL` ou clé primaire. Une colonne `*_brut` garde le texte de la source quand la colonne typée voisine n'a pas pu être déduite sans ambiguïté. Une table **dérivée** serait recalculée au build : elle n'est jamais éditée (aucune aujourd'hui, R326).

## Sommaire

- [0. FAMILLES D'IMPORT](#0-familles-dimport) : `famille`
- [1. PAGES, LIENS, MOTS-CLÉS, SOURCES (couche générique)](#1-pages-liens-mots-clés-sources-couche-générique) : `type_page`, `page`, `alias`, `page_ancienne_adresse`, `mot_cle`, `categorie_mot_cle`, `mot_cle_ancienne_cle`, `repere`, `synonyme`, `page_tag`, `classeur`, `source`, `source_onglet`, `page_source`, `page_table`, `panneau_regles`, `panneau_regles_bloc`, `composant_onglet`, `annonce`, `regles_onglet`, `regles_onglet_entree`
- [2. RÈGLES DE LA FICHE : caractéristiques, compétences, niveaux, constantes, postures (famille « fiche »)](#2-règles-de-la-fiche--caractéristiques-compétences-niveaux-constantes-postures-famille--fiche) : `caracteristique`, `competence`, `niveau_global`, `niveau_deblocage`, `seuil_niveau`, `regle_constante`, `entrainement_palier`, `initiative_agilite`, `type_don`, `posture`, `posture_effet`, `posture_critique`
- [3. MAGIES ET SORTS (famille « magies »)](#3-magies-et-sorts-famille--magies) : `magie`, `magie_resistance`, `magie_incompatibilite`, `magie_ethnie_secondaire`, `magie_dieu`, `magie_specialisation`, `sort`, `sort_type`, `type_sort`, `sort_mode`, `sort_bonus_maitrise`, `sort_etat`, `sort_mot_cle`, `type_degats`, `cible_defense_generique`, `commentaire_orphelin`, `legende_sort`, `regle_magie`
- [4. ANNEXES DES MAGIES : états, résistances, météo, modes hyper et super (famille « annexes »)](#4-annexes-des-magies--états-résistances-météo-modes-hyper-et-super-famille--annexes) : `resistance_palier`, `etat`, `etat_magie`, `etat_stade`, `etat_palier`, `meteo`, `meteo_effet`, `mode_texte`, `mode_hyper_depassement`, `mode_super_objet`, `mode_hyper_effet`, `mode_hyper_lecture`
- [5. DIEUX](#5-dieux) : `dieu`
- [5 bis. CHRONOLOGIE : les événements datés du Codex et des races (famille « chronologie » ; migration 0035, docs/chronologie.md)](#5-bis-chronologie--les-événements-datés-du-codex-et-des-races-famille--chronologie---migration-0035-docschronologiemd) : `evenement`, `evenement_extrait`, `categorie_chronologie`, `evenement_categorie`
- [6. CLASSES, SPÉCIALITÉS, CAPACITÉS (famille « classes »)](#6-classes-spécialités-capacités-famille--classes) : `categorie_classe`, `classe`, `specialite`, `capacite`, `objet_depart`, `classe_objet_depart`, `classe_maitrise_armure`, `classe_maitrise_arme`, `maitrise_arme_part`, `maitrise_arme_part_liste`, `capacite_nm_gagne`, `classe_annexe_entree`, `capacite_variable`, `capacite_npm_plafond`, `capacite_condition_emplacements`, `don_bonus`
- [7. RACES, ETHNIES, ACCESSIBILITÉS (famille « races »)](#7-races-ethnies-accessibilités-famille--races) : `race`, `race_restriction_carac`, `race_mensuration`, `ethnie`, `ethnie_resistance`, `race_classe`, `race_magie`, `race_don`, `race_don_tableau_colonne`, `race_don_tableau_ligne`, `race_don_tableau_cellule`, `echelle_relation`, `peuple`, `relation_peuple`
- [8. BESTIAIRE : invocations et créatures (famille « bestiaire »)](#8-bestiaire--invocations-et-créatures-famille--bestiaire) : `invocation`, `invocation_capacite_commune`, `invocation_resistance`, `invocation_bloc`, `invocation_bloc_magie`, `creature`, `creature_ressource`, `creature_caracteristique`, `creature_bonus_npm`, `creature_attaque`, `creature_attaque_type`, `creature_capacite`, `creature_capacite_sort`, `creature_capacite_resistance`, `creature_effet`
- [8 bis. BESTIAIRE 2.0 : monstres, butin, échelles de puissance (famille « monstres »)](#8-bis-bestiaire-20--monstres-butin-échelles-de-puissance-famille--monstres) : `monstre_regle`, `monstre_echelle`, `monstre_butin_objet`, `monstre_groupe`, `monstre_type`, `alignement`, `monstre_espece`, `lieu`, `monstre_espece_lieu`, `monstre_espece_bloc`, `monstre_butin_tranche`, `monstre_butin`, `monstre`, `monstre_rubrique`, `monstre_caracteristique`, `monstre_attaque`, `monstre_attaque_type`, `monstre_capacite_commune`, `monstre_capacite`, `monstre_capacite_valeur`, `monstre_defense`
- [9. ÉQUIPEMENT, RESSOURCES, CRAFT, MÉTIERS (familles « equipement », « craft », « docs_typees »)](#9-équipement-ressources-craft-métiers-familles--equipement---craft---docstypees) : `monnaie`, `niveau_alchimie`, `affinite`, `arme_famille`, `arme_type`, `ressource`, `materiau_arme`, `materiau_armure`, `materiau_bouclier`, `materiau`, `gemme`, `bois`, `ingredient_alchimie`, `potion`, `potion_etat`, `kit_alchimie`, `fiole_verre`, `recette`, `recette_genre_test`, `recette_produit`, `recette_ingredient`, `baton_magique`, `metier`, `metier_bonus`, `metier_recette_famille`, `metier_objet_depart`, `arme`, `arme_degats`, `arme_prerequis`, `arme_elementaire`, `arme_elementaire_degats`, `arme_elementaire_type_competence`, `armure_emplacement`, `armure`, `armure_degats`, `armure_elementaire`, `armure_elementaire_effet`, `bouclier_classe`, `bouclier_poids`, `bouclier`, `amelioration_cible`, `amelioration_equipement`, `accessoire_emplacement`, `accessoire_propriete`, `accessoire_effet`, `accessoire_effet_gemme`, `accessoire_effet_cible`, `accessoire_monture`, `familier`, `familier_effet`, `batiment`, `machine_guerre`, `maladie`, `maladie_methode`, `objet_legendaire`, `objet_legendaire_magie`, `objet_legendaire_bloc`
- [10. TRANSVERSAL : écarts entre sources](#10-transversal--écarts-entre-sources) : `ecart_source`, `correction`
- [12. VUES (toujours à jour : rien à recalculer)](#12-vues-toujours-à-jour--rien-à-recalculer) : `v_page_entite`, `v_affinite`, `v_ingredient_alchimie`, `cle_page`, `v_mot_cle`, `v_mot_cle_synonyme`, `v_magie_incompatible`, `v_race_carac_borne`, `v_race_magie_innee`, `v_ethnie_descriptif`, `v_race_don_tableau_cellule`, `v_regard_peuple`, `v_creature_magie`, `v_creature_resistance`, `v_creature_cout_invocation`, `v_creature_meme_bloc`, `v_arme`, `v_amelioration_total`, `v_objet_ceinture`, `v_niveau`, `v_classe_depart`, `v_capacite_exclusive`, `v_maitrise_arme_part_famille`
- [13. PERSONNAGES : les vraies fiches (joueurs et prétirés), les groupes de jeu et la visibilité (saisie, jamais importée ; migration 0011)](#13-personnages--les-vraies-fiches-joueurs-et-prétirés-les-groupes-de-jeu-et-la-visibilité-saisie-jamais-importée--migration-0011) : `utilisateur`, `utilisateur_role`, `personnage`, `personnage_portrait`, `personnage_dieu`, `personnage_biographie_image`, `personnage_partage`, `personnage_classe`, `personnage_specialisation_magie`, `personnage_caracteristique`, `personnage_competence`, `personnage_entrainement`, `personnage_acquis_choix`, `personnage_resistance_choix`, `personnage_don_choix`, `personnage_metier_bonus`, `personnage_capacite`, `personnage_don_obtenu`, `personnage_sort`, `personnage_sort_prepare`, `personnage_livre_sort`, `personnage_maitrise_choix`, `v_personnage_maitrise_choix`, `personnage_arme`, `personnage_armure_partie`, `personnage_bouclier_materiau`, `personnage_accessoire`, `personnage_objet`, `personnage_action_usage`, `groupe`, `groupe_membre`, `personnage_choisi`, `galerie_image`, `galerie_lien`, `galerie_fichier`, `v_personnage_niveau`, `v_personnage_don_acquis`, `v_personnage_maitrise_part`, `v_personnage_maitrise_arme`, `v_personnage_visible`, `v_personnage_controle`
- [14. ÉDITION : le journal des modifications faites depuis le site de dev (saisie, jamais importée ; migration 0017)](#14-édition--le-journal-des-modifications-faites-depuis-le-site-de-dev-saisie-jamais-importée--migration-0017) : `modification_lot`, `modification`, `lot_de_changements`, `numero_donne`, `note_version_brouillon`, `migration_recue`
- [15. NOTES DE VERSION : ce que chaque version a changé dans les règles, et l'historique des modifications faites sur le site de dev](#15-notes-de-version--ce-que-chaque-version-a-changé-dans-les-règles-et-lhistorique-des-modifications-faites-sur-le-site-de-dev) : `note_version`, `note_version_ligne`, `note_version_ligne_partie`, `historique_lot`, `historique_modification`

## 0. FAMILLES D'IMPORT

### `famille`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'magies', 'classes', 'docs', 'docs_typees'… |
| `libelle` | TEXT | oui | unique |  |
| `importeur` | TEXT | non |  | script qui écrit la famille (tools/…) ; NULL = saisie directe (docs, exemple) |
| `sources` | TEXT | non |  | classeurs / Docs d'origine, en clair |
| `ordre` | INTEGER | oui | unique | rang de livraison des importeurs (design.md §11). PAS un ordre de dépendance : fiche, annexes, magies, classes et races se citent mutuellement (noyau des règles) et se réimportent ENSEMBLE (design.md §4.2) |

## 1. PAGES, LIENS, MOTS-CLÉS, SOURCES (couche générique)

### `type_page`

Registre des catégories du wiki : reprend client/src/lib/types.mjs (aujourd'hui une constante JavaScript). Les 10 clés existent même quand aucune page n'y est encore rangée (cartes).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | clé = nom de dossier : 'races', 'guide', 'metiers'… |
| `libelle` | TEXT | oui |  | 'Races', 'Ressources & craft'     (types.mjs : label) |
| `singulier` | TEXT | oui |  | 'Race', 'Ressource'                (types.mjs : singular) |
| `salon_discord` | TEXT | oui |  | salon source dans « L'univers de Maverick » (types.mjs : discord) |
| `description` | TEXT | oui |  | phrase d'accueil                   (types.mjs : blurb) |
| `ordre` | INTEGER | oui | unique | rang d'affichage (ordre de déclaration dans types.mjs) |

### `page`

Une page du wiki = un fichier client/src/content/wiki/<type>/<slug>.md d'aujourd'hui.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<type>/<slug>' ; identique à l'id de la collection Astro |
| `type` | TEXT | oui | → type_page.id |  |
| `slug` | TEXT | oui |  |  |
| `titre` | TEXT | oui |  | frontmatter `title` |
| `titre_cle` | TEXT | oui |  | normalize(titre) (text.mjs) : clé de tri et de comparaison. Calculée par l'importeur ; client/scripts/db-derive.mjs refuse la base si elle diffère. |
| `resume` | TEXT | non |  | frontmatter `summary` ; NULL = absent de la source |
| `corps_md` | TEXT | oui |  | corps Markdown, octet pour octet. Le fichier .md ajoute seulement la ligne vide qui suit l'en-tête (présente dans les 330 pages). |
| `statut` | TEXT | oui |  | frontmatter `status` (valeurs de zod) |
| `origine` | TEXT | oui | → famille.id | clé de l'importeur : docs, magies, classes, races, bestiaire, equipement, craft, annexes ; 'exemple' pour les fixtures de démo |
| `source_ref` | TEXT | non |  | provenance fine, lisible : « Google Sheet « Magie Maverick V8 », onglet « Feu » ». NULL quand la source n'en cite aucune (pages d'exemple). |
| `mot_cle_id` | INTEGER | non | → mot_cle.id, unique | le mot-clé que la page ancre (R309) ; NULL = page pas encore ancrée |
| `slug_adresse` | TEXT | non |  |  |
| `definition` | TEXT | non |  | la définition du glossaire : texte simple, balises du glossaire comprises ; NULL : aucune |
| `couleur` | TEXT | non |  |  |
| `icone` | TEXT | non |  |  |

### `alias`

Alias d'une page (frontmatter `aliases`) : autres noms utilisables dans [[ ]]. `texte` garde l'écriture d'origine ; `cle` est sa forme normalisée (casse, accents, apostrophes ignorés), celle qui sert à retrouver la page (vue cle_page).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `page_id` | TEXT | oui | PK 1, → page.id |  |
| `ordre` | INTEGER | oui | PK 2 | rang dans la liste `aliases:` (0 = premier) : l'ordre est conservé |
| `texte` | TEXT | oui |  |  |
| `cle` | TEXT | oui |  | normalize(texte), calculé par l'importeur ; client/scripts/db-derive.mjs le vérifie |

### `page_ancienne_adresse`

Les anciennes adresses d'une page (décision R316, migration 0133) : une ligne par adresse que la page a eue, telle que `cheminDePage` la donnait, relative à la racine du site et sans barre initiale (« capacites/anansi-anti-corps/ », « metiers/#metier-forgeron » : la forme des clés de data-renvois). Elle mène toujours à la page vivante (la page 404 en fait un renvoi) ; elle part avec sa page (ON DELETE CASCADE). Écrite par le service au renommage, jamais à la main. Pas d'index UNIQUE entre pages : l'unicité des adresses est un contrôle du contenu (service et db:check). Même idée que mot_cle_ancienne_cle.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `adresse` | TEXT | oui | PK | 'capacites/x/' ou 'metiers/#metier-x' |
| `page_id` | TEXT | oui | → page.id |  |

### `mot_cle`

Vocabulaire des mots-clés, devenu un glossaire : un mot-clé = son id, son libellé et sa définition (migrations 0043 et 0056). Demandes du propriétaire : en mode modification, « supprimer / ajouter / modifier des mots clés » (page Glossaire, /regles/glossaire/) ; une suppression le retire de tous les endroits qui le citent (0043 : les pages qui le portent, page_tag, par ON DELETE CASCADE) ; le 2026-10-16, la refonte en glossaire (0056) : `description` est la définition, texte simple, balises du glossaire comprises (forme canonique) ; NULL : pas encore décrit. Dans un texte (corps d'une page, bloc d'un panneau de règles, définition…), le mot-clé n'est jamais repéré tout seul : une balise explicite le cite, « {{<ref>}} » (le mot-clé en gras, sa définition en infobulle), « {{<ref>|<texte>}} » (un autre texte affiché) ou « {{<ref>:}} » (« mode complet » : le libellé, « : », la définition) ; <ref> est l'id ou l'écriture du mot-clé, le service enregistre la forme canonique par l'id (« {{<id>|<texte>}} », « {{<id>:}} ») ; le rendu est celui du site. Depuis la migration 0113, la forme canonique cite la clé (mot_cle.cle) ; depuis la 0115, <ref> peut aussi être un synonyme (mot_cle_synonyme). Ces balises ne sont PAS des clés étrangères : à la suppression d'un mot-clé, le service les retire des textes (à la fusion, il les recible vers le mot-clé qui reçoit) par le chemin normal d'une modification, et db:check contrôle qu'aucune ne vise un mot-clé absent (règle du site). Depuis 0056, le vocabulaire ne garde que les mots-clés dont le site se sert pour ranger ses pages (client/src/lib/mots-cles.mjs#MOTS_CLES_PROTEGES) et ceux du glossaire ; les autres ont été retirés des pages. Un mot-clé existe ici même sans page (créé sur le site de dev). Il est posé sur les pages (page_tag) et, en étiquette, sur les sorts (sort_mot_cle, migration 0067 : décision R114 ; sans cascade : un mot-clé qui étiquette un sort ne se supprime pas) ; les événements de la chronologie ont leurs catégories (categorie_chronologie). Jusqu'à la migration 0113 (plus bas) : id = normalize(libelle) à la création, puis FIGÉ : un renommage ne change que `libelle` (et `libelle_cle`), les liens restent ; un id n'est jamais réutilisé (historique du site), sauf ceux des 400 mots-clés que la migration 0056 a retirés, qui peuvent resservir (une nouvelle entrée du glossaire « Feu » reprend `feu`, et l'ancienne adresse /recherche/?mot-cle=feu mène à elle : voulu). libelle_cle = normalize(libelle) : les écritures « espace/temps », « espace temps » et « espace-temps » sont UN seul mot-clé. Pas de provenance : dictionnaire partagé (comme `source`). Le vocabulaire est celui du site de dev (le service le crée et le modifie : serveur/edition.mjs) : un import ne CRÉE jamais de mot-clé (0056). Les importeurs (tools/db/maverick.py#mot_cle, pages_md.py) cherchent un libellé par libelle_cle et ne posent qu'un mot-clé qui existe (une écriture inconnue n'est pas posée) ; aucun import ne supprime un mot-clé, ni ne repose une écriture que le site a renommée, fusionnée ou supprimée (historique_modification : tools/db/maverick.py#mot_cle). Le 2026-11-05, le Lexique du guide (page « Lexique », retirée) est devenu des mots-clés (migration 0090, demande du propriétaire : « Toutes les informations comprises dedans doivent être converties en mot-clés ») : une entrée = un mot-clé, un doublon fusionné dans le mot-clé existant (id gardé), un renvoi (« voir … ») = une définition qui cite l'autre mot-clé ; l'abréviation que l'entrée écrivait (« AM », « INI ») était la colonne `abreviation`, devenue un synonyme (migration 0115, R233 (7) : mot_cle_synonyme). « CR » y a rejoint « Corruption » (réponse du propriétaire : « Fusionner dans Corruption ») : l'id `cr` n'existe plus, « CR » est un synonyme de `corruption`. Le 2026-11-06, les liens des textes sont devenus des balises (migration 0098, générée par client/scripts/liens-en-mots-cles.mjs ; réponses du propriétaire : `couleur` et `url`, « NULL par défaut, ajoutées en dernier », « URL interne seulement » ; les [[…]] et les liens Markdown internes [texte](/…) deviennent des balises ; un mot-clé par page visée, libellé = titre de la page, url = son adresse, sans définition ni abréviation ; un mot-clé existant de même écriture garde id et définition et ne reçoit que l'url, « alignement », « artisanat », « bouclier », « ceinture », « codex » (« Le mot-clé existant prend l'URL ») ; 13 pages ou routes fondues dans un mot-clé existant qui prend leur url, sans mot-clé nouveau, les balises gardant le texte affiché (« Fusionner dans l'existant » : « posture », « mode-hyper », « classe », « race », « metier », « tenaille », « des »… : client/scripts/liens-en-mots-cles.mjs#FUSIONS_DANS_L_EXISTANT) ; « il ne faut pas de changement par rapport à avant en terme de résultat. Tu feras donc en sorte que le mot clé reprenne la couleur de la page d'avant » ; « Un mot-clé par page colorée » ; une route sans page (/fiche/, /magies/…) a le mot-clé du libellé de son menu ; homonymes race/classe : « La race garde le nom », la classe prenait le suffixe de classe, retiré par R232 (4)). Les pages d'exemple gardent leurs liens ; lib/liens-en-mots-cles.mjs#convertirLesLiens convertit un texte avec la table du registre de la migration. Le 2026-11-08, identifiant entier, clé et catégories (migration 0113, demande du propriétaire : « ID devrait être un nombre ou un GUID », « Libelle ne devrai pas être unique », « Libelle_cle devrai être renommée Key », « la table Keyword_category qui liste toutes les catégories possibles de mots clés » ; réponses : un entier auto-incrémenté ; noms français mot_cle, categorie_mot_cle, cle ; les 13 classes raciales suffixées de R191 redeviennent « X » avec la catégorie Classe). `id` est un entier attribué à la création, jamais réutilisé ni changé ; les 407 mots-clés d'avant ont reçu 1 à 407 dans l'ordre de leur ancien id texte, les 40 ajoutés par les migrations 0111 et 0112 de dev après les autres (registre data/migrations/0113-mots-cles-id-entier.json). `cle` remplace libelle_cle : c'est ce que citent les balises « {{<cle>}} » et l'adresse /recherche/?mot-cle=<cle>, et elle SUIT le libellé et les catégories (réponse du propriétaire : chaque renommage ou changement de catégorie réécrit les textes qui citent le mot-clé). Règle (réponse du propriétaire) : sans homonyme, cle = normalize(libelle) ; des homonymes (même normalize(libelle)) ont chacun au moins une catégorie propre face à chacun des autres (refusés : un homonyme sans catégorie, ou dont les catégories sont incluses dans celles d'un autre, sauf si son parent le distingue : R309), et chacun a pour clé normalize(libelle) suivi, après un tiret, du normalize du libellé de chacune de SES catégories qui n'est pas commune à tous ses homonymes, dans l'ordre croissant de l'id de catégorie (« namazu-race », « namazu-classe »), puis, pour un homonyme de même type, du normalize du nom de son parent (la magie d'un sort ancré : « contre-sort-arcane », R309) ; une clé déjà prise est refusée. Refus du service et de db:check ; référence de la règle : tools/db/maverick.py#cles_des_mots_cles. Aucun écart admis depuis la migration 0114 (catégories assignées, R232 (7) : les 13 races homonymes des classes raciales, sans catégorie à la 0113, ont reçu Race et la clé « x-race », la classe garde « x-classe »). Le libellé n'est plus unique : une écriture que portent plusieurs homonymes est ambiguë, la saisie écrit alors la clé. Une clé quittée (renommage, catégorie changée, ancien id texte) mène encore au mot-clé par mot_cle_ancienne_cle. Le 2026-11-28, le retrait des colonnes (migration 0136 ; chantier 4 des mots-clés, docs/chantier-retrait-des-colonnes.md) : le mot-clé ne porte plus ni nom (libelle), ni adresse (url), ni définition (description), ni couleur, ni icône. Ces cinq valeurs se lisent sur son ÉLÉMENT : sa page (page.mot_cle_id : page.titre, l'adresse de la page, page.definition, page.couleur, page.icone), sinon son sort (sort.mot_cle_id : sort.nom, la place du sort dans la page de sa magie ; ni définition, ni couleur, ni icône), sinon son repère (repere : nom, adresse, definition, couleur, icone). Un mot-clé a un repère si et seulement s'il n'a ni page ni sort. Ce qui précède, quand il parle du libellé, de l'adresse, de la définition, de la couleur ou de l'icône d'un mot-clé, parle depuis lors de ceux de son élément ; le code les lit par client/src/lib/mots-cles-db.mjs#lireUnMotCle et client/src/lib/mots-cles-db.mjs#motsClesDeLaBase, le SQL par la vue v_mot_cle (sans l'adresse, qui ne se calcule pas en SQL pour une page).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK | entier attribué à la création (le suivant), FIGÉ, jamais réutilisé (migration 0113) |
| `cle` | TEXT | oui | unique |  |
| `verrou` | INTEGER | oui |  | 1 : le mot-clé est verrouillé (décisions R218, R219) ; le site de dev n'en modifie aucun champ (libellé, définition, synonymes (R233 (6)), adresse, couleur) et ne le supprime pas, ni par fusion dans un autre ; il se pose, se cite et reçoit une fusion. Aucune route n'écrit verrou : il ne change que par une migration (« seul un admin », à venir). 0 par défaut : un mot-clé créé plus tard n'est pas verrouillé (R219 (5)), sauf race-hybride (R220 (2)). Le rejeu du journal ne le contrôle pas (R219 (6)). Migration 0110 |
| `monnaie_id` | TEXT | non | → monnaie.id, unique |  |
| `categorie_id` | INTEGER | oui | → categorie_mot_cle.id |  |

### `categorie_mot_cle`

Les catégories des mots-clés (migration 0113, demande du propriétaire : « la table Keyword_category qui liste toutes les catégories possibles de mots clés (ID + libelle) », « Il sera possible d'en ajouter par la suite ») : un vocabulaire géré sur le site de dev (ajout, renommage, suppression d'une catégorie vide). Les 11 premières, dans l'ordre des réponses du propriétaire (ids 1 à 11) : Règles, Magie, Race, Combat, Fiche de personnage, Classe, Équipement, Événement, Objet légendaire, puis Métier et Bestiaire. id entier attribué à la création, figé, jamais réutilisé. Deux catégories n'ont jamais la même écriture (libelle_cle, comme categorie_chronologie) : le normalize du libellé entre dans la clé d'un mot-clé homonyme (mot_cle.cle).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK |  |
| `libelle` | TEXT | oui | unique |  |
| `libelle_cle` | TEXT | oui | unique |  |

### `mot_cle_ancienne_cle`

Les clés qu'un mot-clé a quittées (migration 0113 ; « une correspondance des anciennes clés est bienvenue ») : une balise d'un ancien lot du journal ou une ancienne adresse /recherche/?mot-cle=<clé> mène encore à lui. La clé courante (mot_cle.cle) se cherche d'abord, puis celle-ci. À la migration, les anciens ids texte qui ne sont pas la nouvelle clé : 'pp', 'rf', 'ro', 'attaque-et-defense', 'attaquer-et-se-defendre', 'reussites-echecs-et-critiques' (la clé suit le libellé : « pierre-precieuse », « se-defendre »…) ; à la 0114, les 13 clés des races devenues « x-race » (« orios »…) ; le service y ajoute la clé quittée à chaque renommage ou changement de catégorie, et retire celle qui redevient la clé courante d'un mot-clé. Supprimer le mot-clé retire ses lignes (ON DELETE CASCADE). La correspondance figée des 407 anciens ids, pour le rejeu des lots d'avant la 0113, est le registre data/migrations/0113-mots-cles-id-entier.json.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `cle` | TEXT | oui | PK |  |
| `mot_cle_id` | INTEGER | oui | → mot_cle.id |  |

### `repere`

Le repère d'un mot-clé (migration 0135 ; chantier 4 des mots-clés, « le retrait des colonnes », docs/chantier-retrait-des-colonnes.md §2) : l'élément d'un mot-clé que ne désigne ni une page (page.mot_cle_id) ni un sort (sort.mot_cle_id). Il mène à un endroit du site qui n'est pas une ligne de la base (une rubrique, une page calculée, une section de page), ou nomme une notion dont le nom attend un arbitrage. Une ligne par mot-clé au plus (mot_cle_id est la clé primaire) ; supprimer le mot-clé retire son repère (ON DELETE CASCADE). Les contraintes de `adresse`, `definition`, `couleur` et `icone` sont celles qu'avaient les colonnes url, description, couleur et icone du mot-clé, recopiées. Qu'un mot-clé à repère n'ait ni page ni sort ne se lit pas dans un CHECK : le service le refuse à l'écriture d'un lot (client/serveur/edition-mots-cles.mjs#refusDuRepere) et db:check le contrôle. Depuis la migration 0136, le repère FAIT FOI : les colonnes du mot-clé sont retirées, tout mot-clé sans page ni sort a le sien (la migration l'a posé depuis les colonnes), aucun autre n'en a ; son nom, sa définition et le reste se lisent par client/src/lib/mots-cles-db.mjs#lireUnMotCle et la vue v_mot_cle.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `mot_cle_id` | INTEGER | oui | PK, → mot_cle.id | le mot-clé dont c'est l'élément |
| `nom` | TEXT | oui |  | le nom du mot-clé (l'écriture affichée) : ce qu'était la colonne libelle du mot-clé |
| `adresse` | TEXT | non |  |  |
| `definition` | TEXT | non |  | la définition du glossaire ; NULL : pas encore décrit. Ce qu'était sa colonne description |
| `couleur` | TEXT | non |  |  |
| `icone` | TEXT | non |  |  |

### `synonyme`

Les synonymes d'un mot-clé (décision R233, migration 0115, table mot_cle_synonyme ; demande du propriétaire : « Il faudra aussi prévoir plieurs labelles secondaires pour les cas des tages avec des synonymes (exemple : Action bonus / Action rapide / Instant Cast) »), tenus depuis la migration 0137 (chantier 4 des mots-clés, lot 2 : docs/chantier-type-et-synonymes.md ; R309 (14) « Synonymes, couleurs et icônes passent sur l'élément ; rien n'est perdu ») par l'ÉLÉMENT du mot-clé : exactement un de page_id (sa page), sort_id (son sort) ou repere_id (son repère, la clé primaire de repere). Ses libellés secondaires (aucun, un ou plusieurs) servent à la saisie d'une balise, à la recherche et à l'affichage (« Aussi appelé », R233 (8)) ; la clé du mot-clé n'en dépend pas (R232 (2)). Une balise saisie par un synonyme s'enregistre « {{<clé>|<synonyme>}} » et affiche le synonyme (R233 (2)) ; le libellé principal reste celui de l'infobulle, du Glossaire et des étiquettes (R233 (3)). L'abréviation (colonne mot_cle.abreviation, migrations 0090 à 0114, R183 (2)) est un synonyme parmi d'autres (R233 (7)) ; la table monnaie garde la sienne. « Action bonus » et « Action rapide » sont fondus dans « Instant Cast », dont ils sont les synonymes, après « IC » (R233 (5)). Le verrou du mot-clé (R218) couvre ses synonymes (R233 (6)). Unicité (R233 (4)) : deux synonymes, du même mot-clé ou de deux, n'ont jamais la même écriture normalisée (libelle_cle UNIQUE, globale : une seule table pour les trois sortes d'élément) ; le reste de la règle (un synonyme n'égale, après normalize, ni le libellé ni la clé d'un autre mot-clé, ni le libellé de son propre mot-clé) compare au libellé d'un mot-clé, qui n'a pas de colonne normalisée : client/scripts/db-check.mjs et le service le vérifient. Le synonyme suit son élément : supprimer la page, le sort ou le repère le retire (ON DELETE CASCADE) ; le service l'emporte avec la définition quand le mot-clé change d'élément (un synonyme ne part jamais quand son mot-clé survit). Le mot-clé d'un synonyme se lit par la vue v_mot_cle_synonyme (section 12) ou client/src/lib/mots-cles-db.mjs#elementDuSynonyme. Les lots déposés avant la 0137 nomment encore mot_cle_synonyme : le service la traduit vers cette table (mot_cle_synonyme reste une table LOGIQUE des lots).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK | entier attribué à la création, figé (celui qu'avait la ligne de mot_cle_synonyme) |
| `page_id` | TEXT | non | → page.id | la page du mot-clé (page.mot_cle_id) |
| `sort_id` | TEXT | non | → sort.id | ou son sort (sort.mot_cle_id) |
| `repere_id` | INTEGER | non | → repere.mot_cle_id | ou son repère |
| `libelle` | TEXT | oui |  | l'écriture telle qu'enregistrée (« AM », « Nat. », « Action bonus ») |
| `libelle_cle` | TEXT | oui | unique |  |
| `ordre` | INTEGER | oui |  | rang parmi les synonymes du mot-clé (0 = premier) ; sans UNIQUE, pour échanger deux places dans un même lot : à égalité, l'id départage |

### `page_tag`

Mots-clés d'une page (frontmatter `tags`, dans l'ordre) : l'écriture est celle du vocabulaire (mot_cle.libelle ; jusqu'à la migration 0043, chaque page gardait la sienne). Supprimer un mot-clé retire ses lignes (ON DELETE CASCADE : le service les note une à une ; au rejeu du journal, clés coupées, la cascade retire aussi celles des pages d'exemple, absentes de la base du site de dev). La migration 0056 a retiré des pages les mots-clés qu'elle a retirés du vocabulaire (les ordres des autres ne changent pas : un trou reste).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `page_id` | TEXT | oui | PK 1, → page.id |  |
| `ordre` | INTEGER | oui | PK 2 | rang dans la liste `tags:` (un mot-clé supprimé laisse un trou : l'ordre des autres ne change pas) |
| `tag_id` | INTEGER | oui | → mot_cle.id | mot_cle.id (entier depuis la migration 0113) |

### `classeur`

Fichier Google cité par une source (migration 0184, chantier 15, constat A6) : un document (`doc`) ou un classeur (`sheet`), une ligne par fichier. Il se dit par son identifiant Google (source par adresse) OU par son titre (source par libellé « Google Sheet « Les races », onglet « Elfe » ») : l'appariement titre <-> identifiant n'est PAS dans la source, il n'est pas déduit (un seul des deux est renseigné). Extraits mécaniques du texte, jamais une interprétation.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK |  |
| `genre` | TEXT | oui |  | « Google Doc » / « Google Sheet », ou /document/d/ / /spreadsheets/d/ |
| `google_id` | TEXT | non | unique | identifiant du fichier Google extrait de l'URL (clé `id` de sources/sources.json) |
| `titre` | TEXT | non |  | titre du fichier cité par « Google Doc\|Sheet « … » » |

### `source`

Provenance au niveau de la page : une entrée de frontmatter `sources` = une ligne (texte exact). Deux natures : une URL (https://docs.google.com/…) ou un libellé (« Google Sheet « Invocation », onglet « Appel aux golems » »). L'appariement libellé <-> URL n'est PAS dans la source (un libellé peut précéder plusieurs URL) : il n'est pas déduit. Le fichier cité est dans `classeur` (classeur_id : NULL pour une source qui ne cite aucun fichier Google), ses onglets dans `source_onglet`.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'google-doc:<id>' \| 'google-sheet:<id>' \| 'url:<url>' \| 'ref:<normalize(texte)>' |
| `nature` | TEXT | oui |  |  |
| `texte` | TEXT | oui | unique | entrée exacte de `sources:` |
| `url` | TEXT | non |  | = texte pour une URL, NULL sinon |
| `classeur_id` | INTEGER | non | → classeur.id | le fichier Google cité, sinon NULL |

### `source_onglet`

Onglets cités par une source (« onglet(s) « … » »), un par ligne, dans l'ordre du texte.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `source_id` | TEXT | oui | PK 1, → source.id |  |
| `ordre` | INTEGER | oui | PK 2 |  |
| `onglet` | TEXT | oui |  |  |

### `page_source`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `page_id` | TEXT | oui | PK 1, → page.id |  |
| `ordre` | INTEGER | oui | PK 2 | rang dans la liste `sources:` |
| `source_id` | TEXT | oui | → source.id |  |

### `page_table`

Page constante d'une table (migration 0157) : les tables dont toutes les lignes pointent la même page (armure, arme, bouclier, peuple, objet_depart…, 32 tables en 2026-12-15) la disent ici, une fois, au lieu d'une ligne par élément (page_entite, retirée en 0159). `entite_table` n'est pas une clé étrangère (SQLite ne vise pas une table variable) : db:check vérifie que (entite_table, entite_id) existe.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `entite_table` | TEXT | oui | PK |  |
| `page_id` | TEXT | oui | → page.id |  |

### `panneau_regles`

Panneaux de règles : l'encart replié en tête de chaque page de l'équipement (migration 0056). Pages /ressources/armes/, /ressources/armures/, /ressources/bouclier/, /ressources/accessoires/, et sous-onglet Bâtons magiques (#batons-magiques) de la page Ceinture /ressources/objets-a-la-ceinture/ (client/src/lib/equipement.mjs#PAGES_SERVIES_PAR_L_EQUIPEMENT) ; jusqu'au 2026-10-29, les onglets de la page /ressources/equipement/, éclatée en ces pages. Demandes du propriétaire du 2026-10-16, pour les onglets Armes, Armures, Boucliers, Bâtons magiques et Accessoires : sans chapeau (la première phrase n'est plus répétée au-dessus du panneau), un titre et un contenu qui se modifient sur le site de dev, un contenu qui peut comprendre des tuiles (insérées et modifiées en mode modification). À la création, le texte des blocs est COPIÉ, jamais réécrit, des règles que le site tirait du corps de la page (page.corps_md, qui reste tel quel : la trace de l'import, pour la recherche) ; depuis, le site de dev en est la source. Pas de provenance (origine, source_ref : feuille de route, retirées à la 1.0).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | l'id de sa page ou de son sous-onglet ('armes', 'armures', 'boucliers', 'batons-magiques', 'accessoires') |
| `titre` | TEXT | oui |  | le titre du panneau replié |
| `page_id` | TEXT | oui | → page.id | la page dont le texte se lit (contexte des [[liens]], recherche) : 'ressources/armes'… |

### `panneau_regles_bloc`

Un bloc d'un panneau, dans l'ordre de lecture : du texte (tuile = 0), qui suit les colonnes du panneau, ou une tuile (tuile = 1 : encadrée, titre facultatif). `texte` : le Markdown des pages ([[liens]], gras, listes, monnaies…), balises du glossaire comprises (« {{<id>}} », « {{<id>|<texte>}} », « {{<id>:}} » : mot_cle) ; une tuile qui n'écrit que « {{recharge-longue:}} » montre la définition du mot-clé en mode complet.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `panneau_id` | TEXT | oui | PK 1, → panneau_regles.id |  |
| `rang` | INTEGER | oui | PK 2 | identifiant du bloc dans son panneau, jamais redonné (un bloc créé prend le plus grand + 1, journal et historique compris) |
| `ordre` | INTEGER | oui |  | place de lecture ; pas UNIQUE : déplacer un bloc échange deux ordres dans un même lot (à égalité, le rang) |
| `tuile` | INTEGER | oui |  | 1 : une tuile (encadrée, titre facultatif) ; 0 : du texte qui suit les colonnes |
| `titre` | TEXT | non |  | le titre d'une tuile ; NULL : sans titre (toujours NULL pour du texte) |
| `texte` | TEXT | oui |  | Markdown des pages, balises du glossaire comprises |

### `composant_onglet`

Onglets de la page « Composants » (/ressources/composants/, migration 0057) : un onglet par tableau de la page. Demande du propriétaire du 2026-10-17 : « à l'image de la page d'équipement avoir des onglets pour chaque table. Il faudrait aussi qu'elles soient modifiables et directement liées en base ». Son id est l'ancre de l'onglet et l'id de son panneau, et désigne le tableau qu'il montre (client/src/lib/composants-db.mjs : 'monnaie', 'materiaux', 'gemmes', 'bois', 'fruits', 'ingredients-<catégorie>', 'objets-<section>') : le build s'arrête si un tableau n'a pas son onglet ou un onglet pas son tableau. Le titre et la note se modifient sur le site de dev ; les lignes des tableaux, elles, sont celles de leurs tables (monnaie, ressource, gemme…). Pas de provenance (origine, source_ref : feuille de route, retirées à la 1.0).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | l'ancre de l'onglet et l'id du panneau de son tableau (client/src/lib/composants-db.mjs#TABLEAUX_DES_COMPOSANTS) |
| `titre` | TEXT | oui |  | le nom de l'onglet |
| `note` | TEXT | non |  | le texte au-dessus du tableau ; NULL : sans note |
| `ordre` | INTEGER | oui |  | place dans la barre d'onglets (pas encore modifiable) ; pas UNIQUE, pour qu'un futur réordonnancement puisse échanger deux ordres dans un même lot (à égalité, l'id départage) |

### `annonce`

Annonces placées par le site (migration 0068) : aujourd'hui l'encart « Notre prochaine rencontre IRL » sur l'accueil (/, components/accueil/LiensEtRencontre.astro, depuis le 2026-10-23 ; sur la page Liens jusqu'au 2026-10-22, puis sous le texte de Bienvenue). Demande du propriétaire du 2026-10-18 : « un encart « Notre prochaine rencontre IRL » pour faire la place à une annonce dédiée aux prochaines conventions où Maverick sera présent » ; titre fixe et texte d'attente (« Aucune rencontre annoncée pour le moment. ») écrits par le site (client/src/lib/livres.mjs#LIENS_ET_RENCONTRE.rencontre), l'annonce seule ici, modifiable sur le site de dev et livrée par la mise à jour. Pas de provenance (origine, source_ref : feuille de route, retirées à la 1.0).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | l'annonce que le site place ('prochaine-rencontre-irl') |
| `texte` | TEXT | non |  | Markdown des pages, balises du glossaire comprises ; NULL : rien d'annoncé (le texte d'attente s'affiche) |

### `regles_onglet`

Plan des onglets de la rubrique Règles (migration 0091, décisions R184 et R185 : « Fiche de personnage », « Mécaniques générales », « Les combats », « Exploration », après Découvrir et L'univers, que le site écrit lui-même) : un onglet, son titre, sa place et la page qu'il ouvre. Son menu latéral est la liste de ses entrées (regles_onglet_entree), dans l'ordre de `rang`. Depuis R385 (2026-12-14, qui remplace « Non, fixe » de R184 et R319 (5)), l'édition du site de dev crée un onglet (entité `onglet_des_regles`), change leur ordre et leur page d'ouverture, en plus de leurs entrées et de leur titre (R319 (5), domaine `onglet`) ; aucun onglet ne s'y supprime. Les invariants (jamais vide, ouverture dans l'onglet, ordres sans doublon) se jugent à la fin de l'écriture (serveur/edition-plan.mjs#verifierLesOnglets) ; l'adresse `regles/<id>/` ne suit pas encore le titre, et l'id, figé, ne heurte aucune adresse de page (adresses à plat). La page d'ouverture est une entrée page de l'onglet (clé étrangère composée vers regles_onglet_entree, vérifiée à la fin de la transaction : un onglet et ses entrées s'écrivent ensemble) : déplacer cette page dans un autre onglet, ou la supprimer, est refusé tant qu'une autre page n'ouvre pas l'onglet. Pas de provenance (origine, source_ref : feuille de route, retirées à la 1.0).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK, → regles_onglet_entree.onglet_id |  |
| `titre` | TEXT | oui |  | le nom de l'onglet (« Les combats ») ; modifiable sur le site de dev (R319 (5)) |
| `ordre` | INTEGER | oui |  | place parmi ces onglets (1 = le premier après L'univers) ; modifiable sur le site de dev (R385) ; pas UNIQUE, pour qu'un réordonnancement puisse échanger deux ordres dans un même lot (à égalité, l'id) |
| `ouverture_page_id` | TEXT | oui | → regles_onglet_entree.page_id | la page montrée à l'adresse de l'onglet, qui n'est pas forcément la première du menu (« Fiche de personnage » ouvre sur guide/creer-son-personnage) |

### `regles_onglet_entree`

Une entrée du menu latéral d'un onglet des Règles, à sa place (`rang`). Trois sortes, exactement une par ligne : * une page (`page_id`, une page `guide/…`) : son titre est celui de la page ; id 'page:<id de la page>' ; une page n'est que dans un onglet (UNIQUE) ; * un lien vers une adresse du site qui n'est pas une page du guide (`libelle` et `adresse`) : « Artisanat » (regles/artisanat/), id 'lien:<adresse sans la barre finale>' ; * une entrée grisée « bientôt » (`libelle` seul) : une puce du propriétaire sans texte encore (R184 (1)) ; aucune aujourd'hui, id 'bientot:<clé>'. `rang` n'est pas UNIQUE dans l'onglet (comme panneau_regles_bloc.ordre) : SQLite contrôle une contrainte UNIQUE ligne par ligne, et un déplacement par glisser-déposer renumérote plusieurs entrées dans un même lot ; à égalité, l'id départage. Retirer une page retire son entrée (ON DELETE CASCADE), sauf la page d'ouverture d'un onglet (regles_onglet). Les entrées se modifient par l'édition du site de dev (choix du propriétaire, lot de l'édition des menus) : leur ordre par glisser-déposer (entrées « bientôt » comprises), l'onglet d'une page, une page des Règles créée (en fin de menu, ou à la place d'une entrée « bientôt » qu'elle remplit) ou supprimée. Pas de provenance (origine, source_ref : feuille de route, retirées à la 1.0).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `onglet_id` | TEXT | oui | → regles_onglet.id |  |
| `rang` | INTEGER | oui |  | place dans le menu latéral de l'onglet (1 = en haut) |
| `page_id` | TEXT | non | → page.id, unique | la page de l'entrée ; NULL : un lien ou une entrée « bientôt » |
| `libelle` | TEXT | non |  | le texte d'un lien ou d'une entrée « bientôt » ; NULL pour une page (son titre) |
| `adresse` | TEXT | non |  |  |

## 2. RÈGLES DE LA FICHE : caractéristiques, compétences, niveaux, constantes, postures (famille « fiche »)

### `caracteristique`

Les six caractéristiques (Personnage!B18:R19). Valeurs de base, bornes et bonus : voir regle_constante, seuil_niveau et, pour les restrictions par race, race_restriction_carac / v_race_carac_borne (domaine races).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique | « Force » (étiquette de la fiche) |
| `lettre` | TEXT | oui | unique | suffixe des compétences : « Arc (F) » : F V I P S A |
| `ordre` | INTEGER | oui | unique | ordre de la fiche : Force, Volonté, Intelligence, Perception, Social, Agilité |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `mot_cle_id` | INTEGER | non | → mot_cle.id, unique | le mot-clé du glossaire de la caractéristique (migration 0142) ; NULL = pas de mot-clé |
| `ordre_carte` | INTEGER | non | unique | rang de la caractéristique dans la cellule F.P.V.S.I.A. d'une carte de créature ou de monstre (Force 1, Perception 2, Volonté 3, Social 4, Intelligence 5, Agilité 6), à ne pas confondre avec `ordre`, celui de la fiche (migration 0150, D9) |

### `competence`

Les 30 compétences : 5 par caractéristique (Personnage!B22:B36 et O22:O36). Le libellé de la fiche (« Arme Lourde (F) ») n'est plus stocké (migration 0150, B10) : le service le calcule (nom, puis la lettre de la caractéristique entre parenthèses). « Nat. » et « Acquis » sont saisis par le joueur : ils ne sont pas des données de règle (plafonds : seuil_niveau 'competence_naturel_max' et regle_constante 'competence.acquis_max_par_point_caracteristique').

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | normalize(nom) : 'arme-lourde' |
| `nom` | TEXT | oui | unique | libellé de la fiche sans le suffixe : « Arme Lourde » |
| `caracteristique_id` | TEXT | oui | → caracteristique.id |  |
| `ordre` | INTEGER | oui | unique | ordre de la fiche (blocs de 5 par caractéristique) |
| `description` | TEXT | non |  | phrase du guide « Compétences » (italiques retirés, [[liens]] conservés) ; NULL quand le guide ne décrit pas cette compétence. Calme : le guide décrit « Prouesse », son ancien nom (décision R204, migration 0102) : sa phrase est celle de Calme ; l'écart des deux noms reste dans ecart_source |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `mot_cle_id` | INTEGER | non | → mot_cle.id, unique | le mot-clé du glossaire de la compétence (migration 0142) ; NULL = pas de mot-clé |

### `niveau_global`

Table « Expérience / Niveau global » du guide, une ligne par niveau, recoupée avec BDD!G2:H21 (même 20 paliers). Les colonnes typées sont les « Dons » du guide ; NULL = le guide n'écrit pas ce don à ce niveau (pas « 0 »). Pour les cumuls et les valeurs de la fiche à un niveau donné : vue v_niveau.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `niveau` | INTEGER | oui | PK |  |
| `xp_min` | INTEGER | oui | unique | « Xp nécessaire » = BDD!G « Palier XP » ; niveau = dernier palier <= XP (VLOOKUP approché) |
| `points_competences` | INTEGER | non |  | « 100 points de compétences » (niveau 1), 20, ou 40 aux niveaux 5, 10, 15, 20 |
| `points_attributs` | INTEGER | non |  | « 15 points d'attributs à répartir » |
| `caracteristiques_a_repartir` | INTEGER | non |  |  |
| `maximum_naturel_bonus` | INTEGER | non |  | « +10 maximum naturel » (niveaux 5 et 10) |
| `niveaux_classe` | INTEGER | non |  | « +2 Niveaux de classe » |
| `niveaux_maitrise` | INTEGER | non |  | « 1 Niveau de maîtrise pour un sort » |
| `puissance_magique` | INTEGER | non |  | « Puissance magique niveau N » obtenue à ce niveau (version du GUIDE : 5 au niveau 16) |
| `puissance_magique_note` | TEXT | non |  | parenthèse du guide : « non disponible pour les personnages avec une magie acquise » |
| `de_attributs_bonus` | TEXT | non |  | « 1d8 santé OU 1d8 chakra OU 1d4 pour les deux » (niveaux 5, 10, 15, 20), texte du guide |
| `dons_brut` | TEXT | oui |  | cellule « Dons » telle qu'écrite (les <br> sont conservés) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `de_attributs_min` | INTEGER | non |  | au moins : 1 (le joueur fait 1) |
| `de_attributs_max` | INTEGER | non |  | au plus : 8 (1d8 sur l'un, ou 4 sur chacun avec « 1d4 pour les deux ») |

### `niveau_deblocage`

Déblocages écrits dans la colonne « Dons » qui ne sont pas des quantités : mode hyper (niveau 2), mode hyper 100 % et récupération par Méditation / Repos (niveau 10). `code` est un vocabulaire fermé : le chargeur s'arrête devant une ligne inconnue.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `niveau` | INTEGER | oui | PK 1, → niveau_global.niveau |  |
| `rang` | INTEGER | oui | PK 2 | rang du don dans la cellule |
| `code` | TEXT | oui |  |  |
| `texte` | TEXT | oui |  | ligne du guide, sans le tiret : « Mode Hyper débloqué ! » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `seuil_niveau`

Valeurs par palier de niveau global lues dans les formules de la fiche (BDD!K28, K36, AK2:AK6) : « à partir du niveau `niveau_min` (inclus), la valeur est `valeur` ». Le chargeur lit la FORMULE (IF imbriqués) ; elle est recopiée dans `formule`. valeur au niveau N = valeur de la ligne de plus grand niveau_min <= N (voir v_niveau). regle 'caracteristiques_total' : total des 6 bases à répartir (BDD!K36, « Caractéristiques Max ») : 14, 15, 16, 17 regle 'competence_naturel_max' : plafond de la colonne « Nat. » de chaque compétence (BDD!K28, « Maximum naturel ») : 20, 30, 40 regle 'puissance_magique_max' : niveau de puissance magique maximal de la FEUILLE (BDD!AK2:AK6) : 1, 2, 3, 4, 5. Le guide dit 16 pour le niveau 5 de puissance, la feuille 17 (voir ecart_source).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `regle` | TEXT | oui | PK 1 |  |
| `niveau_min` | INTEGER | oui | PK 2 |  |
| `valeur` | INTEGER | oui |  |  |
| `condition` | TEXT | non |  | puissance 5 : « AND(W8>16, S3="") » : refusée avec une magie acquise |
| `libelle` | TEXT | oui |  | étiquette de la cellule dans la fiche : « Caractéristiques Max » |
| `formule` | TEXT | oui |  | cellule et formule d'origine |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `regle_constante`

Constantes chiffrées de règle, de la fiche, du guide et de l'équipement (la table `regle_constante` y est fondue, migration 0175 : une règle chiffrée à un seul endroit, R366). Une ligne = un nombre dont une règle a besoin : `valeur`, avec son unité ; la phrase qui l'écrit est dans la page citée (nature 'texte' : page du guide, de la fiche ou des ressources, `page_id`) ou dans la formule de la cellule de la fiche (nature 'formule', `source_ref`). La phrase n'est pas recopiée ici (R373 : seule la valeur chiffrée fait foi). Le code les lit par leur identifiant. Les douze constantes `mode_hyper.*` et `mode_hyper_100.*` (classeur « Mode hyper et co ») sont rattachées à guide/le-mode-hyper depuis le retrait de la page « Liste des effets mode hyper » (migration 0095) : leur phrase se lit dans la cellule citée (mode_texte.texte, ou la cellule du tableau pour les dégâts et le soin), pas dans le corps de la page.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'caracteristique.base_min', 'competence.acquis_max_par_point_caracteristique', 'arme.solidite_base'… |
| `valeur` | INTEGER | oui |  |  |
| `unite` | TEXT | non |  | 'points', '%', 'tours', 'crans', 'unites', 'materiaux'… ; NULL si le nombre n'a pas d'unité propre |
| `nature` | TEXT | oui |  | 'texte' : écrite dans une page (page_id) ; 'formule' : facteur d'une formule de la fiche |
| `page_id` | TEXT | non | → page.id | page qui présente la phrase (nature 'texte') ; NULL pour une formule |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `entrainement_palier`

Table d'entraînement (guide « Capacités/Don » : un D100 donne un bonus d'Acquis). Une ligne = une plage de dé.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `de_min` | INTEGER | oui | PK |  |
| `de_max` | INTEGER | oui |  |  |
| `bonus_acquis_pct` | INTEGER | non |  | « 5% d'acquis » -> 5 ; NULL quand l'entraînement est raté |
| `rate` | INTEGER | oui |  | 1 = « Entraînement raté ! » |
| `valeur_brut` | TEXT | oui |  | « 1-20 » |
| `resultat_brut` | TEXT | oui |  | « 5% d'acquis » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `initiative_agilite`

Bonus d'initiative selon l'Agilité (guide « Attributs » : « D20 + … »). L'Agilité 5 n'est atteignable qu'avec une magie précise.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `agilite` | INTEGER | oui | PK |  |
| `bonus` | INTEGER | oui |  | « -2 initiative » -> -2 ; « +0 initiative » -> 0 |
| `note` | TEXT | non |  | parenthèse de l'en-tête : « Atteignable uniquement avec la magie du Vent ou de la Foudre/Vent » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `type_don`

Les quatre types de don (guide « Capacités/Don »). Le domaine classes écrit capacite.type avec les mêmes clés (+ 'variable', qui n'est pas dans le guide) ; une clé étrangère pourra les relier.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique | « Réaction » |
| `definition` | TEXT | oui |  | phrase du guide après les deux-points |
| `ordre` | INTEGER | oui | unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `posture`

▸ POSTURES DE COMBAT Six postures. Trois textes coexistent : le tableau de la fiche (Personnage!BA16:BR25, versions courtes), la page « Tableau Posture » du Google Doc de la fiche et la page « Postures » du Google Doc « Guide pour MJ ». Ils diffèrent par endroits (voir ecart_source). La page du wiki qui transcrivait celle du guide MJ (guide/postures) est retirée (migration 0094, demande du propriétaire : un doublon de guide/les-postures) ; les ids gardent son préfixe (identifiants figés) et la vue v_page_entite rattache les postures à guide/les-postures (page_table).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique | « Offensif » (titre de la page « Postures » du guide MJ) |
| `ordre` | INTEGER | oui | unique | ordre de la page « Postures » du guide MJ |
| `libelle_fiche` | TEXT | oui | unique | libellé du tableau de la fiche : « OFFENSIF », « DEFENSIF » |
| `description` | TEXT | oui |  | paragraphe de présentation de la page « Postures » du guide MJ (avant « Ses effets sont : ») |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `posture_effet`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `posture_id` | TEXT | oui | PK 1, → posture.id |  |
| `version` | TEXT | oui | PK 2 |  |
| `rang` | INTEGER | oui | PK 3 |  |
| `intitule` | TEXT | non |  | partie en gras du guide : « +5% à la réussite critique » ; NULL pour la version 'fiche' (une ligne de texte) |
| `texte` | TEXT | oui |  | version 'fiche' : la ligne sans le tiret ; versions guide : l'explication après « : » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `inconvenient` | INTEGER | non |  | version 'fiche' : 1 = un inconvénient de la posture (en rouge sur la fiche), 0 = un avantage (en vert), décision R47 ; NULL pour les versions du guide |

### `posture_critique`

Jets sur lesquels compte un bonus de réussite critique lié à une posture (décision R180, migration 0087). Une ligne = une compétence où le bonus compte. `bonus` dit d'où vient le bonus : 'posture' : l'effet de la posture elle-même (« +5% à la réussite critique », posture_effet) : Offensif sur toutes les compétences (« Oui, tous les jets », décision R473, qui remplace R180 (3) : les seuls jets d'attaque) ; Défensif sur Esquive et Parade (« quand on esquive ou pare », R180 (4), confirmé par R182 (2)). Liste propre au critique : le −10 % de l'Offensif reste sur ses cinq compétences (R100, lib/posture-texte.mjs#COMPETENCES_D_ATTAQUE). La valeur 'don_de_posture' (un don passif écrit « (Posture X) », « Sci du Crit » : les six jets de l'Offensif, choix provisoire de R180) est retirée par la décision R182 (migration 0089, Q90) : Sci du Crit ne compte que pour les jets d'attaque faits avec une arme de contact (R151, R127), jamais sur un sort ; il dépend de l'arme utilisée (R128) et n'est donc que mentionné sur la fiche, jamais compté : aucune ligne ne le dit. Les nombres du critique (base 5, paliers 96 et 103, +2 et +5, plafond 15) sont dans regle_constante ('critique.*').

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `posture_id` | TEXT | oui | PK 1, → posture.id |  |
| `bonus` | TEXT | oui | PK 2 |  |
| `competence_id` | TEXT | oui | PK 3, → competence.id |  |

## 3. MAGIES ET SORTS (famille « magies »)

### `magie`

MAGIE : une ligne par onglet de magie (15 : Potentiel Illimité + 14 magies)

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK, → page.id | = id de la page (entité typée qui a SA page) |
| `nom` | TEXT | oui | unique | nom court tel qu'écrit dans les listes de résistances et d'incompatibilités : 'Sang', 'Espace/Temps', 'Potentiel Illimité' (onglet « Magie » de la fiche) |
| `nom_cle` | TEXT | oui | unique | normalize(nom) comme text.mjs : 'sang', 'espace-temps', 'potentiel-illimite' |
| `onglet` | TEXT | oui |  | nom exact de l'onglet du classeur de la magie (V8, puis le classeur de Décembre depuis la migration 0117 : « EspaceTemps » ; le dump tronque 'Potentiel illimité (magie diffi') |
| `ordre` | INTEGER | oui | unique | rang de l'onglet dans le classeur (1 = Potentiel illimité) |
| `banniere` | TEXT | non |  | texte d'avertissement de la bannière d'en-tête (Potentiel : « MAGIE DIFFICILE A JOUER !! ») |
| `description` | TEXT | non |  | texte d'introduction (A4), paragraphes séparés par des lignes vides |
| `description_physique` | TEXT | non |  | bloc « Description physique » |
| `explication` | TEXT | non |  | bloc « Explication » (Arcane, Corruption, Potentiel Illimité seulement) |
| `sante_offerte` | INTEGER | non |  | « Santé offert » (valeurs entières dans la source) |
| `chakra_offert` | INTEGER | non |  | « Chakra offert » |
| `caracteristique_id` | TEXT | non | → caracteristique.id | « Caractéritiques bonus » reconnue ; NULL pour « AU CHOIX ou ALEATOIRE » |
| `caracteristique_brut` | TEXT | non |  | cellule telle qu'écrite (« FORCE », « AU CHOIX ou ALEATOIRE ») |
| `barre4_ressource` | TEXT | non |  | ressource de la « 4ème barre » (Sang, Nécromancie) ; NULL = pas de 4ème barre |
| `barre4_texte` | TEXT | non |  | cellule « 4ème barre » telle qu'écrite |
| `barre4_max` | INTEGER | non |  | « maximum de 10 Sang » : extrait du texte ci-dessus (NULL si la forme ne correspond pas) |
| `barre4_regen` | INTEGER | non |  | « la régénère de 1 par tour » : idem |
| `incompatibilite_note` | TEXT | non |  | bloc « Magie non compatible » quand ce n'est PAS une liste de noms de magies (Corruption : phrase de la source, gardée comme trace : la page affiche « Mono-magie uniquement », voir mono_magie) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `mono_magie` | INTEGER | oui |  | 1 = « Mono-magie uniquement » : ne se combine avec aucune autre magie, sauf pour les ethnies de magie_ethnie_secondaire (décision R15 du propriétaire : Potentiel Illimité et Corruption ; migration 0010) |
| `npm_plafond` | INTEGER | non |  |  |

### `magie_resistance`

Résistances et vulnérabilités de la magie (4 blocs de l'onglet : « Résistance magique », « Vulnérabilité magique », « Résistance altération d'état », « Vulnérabilité altération d'état » ; « Aucune » = aucune ligne). Une ligne = un nom de la liste, dans l'ordre de la source (rang). cible_type = 'magie' : cible_magie_id renseigné (liste de noms de magies). cible_type = 'etat' : cible_etat_id renseigné. La source écrit « Gelé » et « Pétrification » là où la liste des altérations dit « Gel » et « Pétrifié » : le rapprochement est fait par l'importeur (table d'alias explicite) ; cible_brut garde l'écriture d'origine, sauf « Gelé », écrit « Gel » depuis la décision R205 (migration 0103, registre 0103-r205-etat-gel.json). Les lignes 'etat' sont, d'après la fiche (spécification resist.total-etat), l'image des lignes 'magie' par la colonne « Magie Liée » de la liste des altérations ; elles sont conservées parce que la source les écrit : la ligne « état » est une SAISIE du classeur, pas un calcul (constat B8 de la relecture du 2026-12-14, statu quo : aucune vue v_magie_resistance_etat). L'image n'est pas exacte : la Somnolence n'a pas de résistance (R250, ses deux lignes d'exception) ; en sens inverse, la résistance de l'Arcane et de la Corruption à la Surcharge magique est voulue (R408, 2026-12-19 : « non, résistants », ni vulnérables ni sans ligne) et c'est une saisie que porte le classeur de Décembre (« Nouveauté mise à jour Décembre », R237 : les lignes ont ce classeur pour source_ref). Une vue rendrait la première fausse et ne verrait pas la seconde, ou demanderait des exceptions que la source ne dit pas. cible_type = 'physique' : cible_physique renseigné, un des trois types de dégâts physiques (estoc, taille, frappe : le vocabulaire de creature_attaque_type). Décision R174 (migration 0083) : le malus « Surtension corporelle » du Potentiel Illimité (magie.explication : « Surtension corporelle (Vulnérabilité contre les dégâts physiques ») est un palier personnel, un cran de moins à chacun des trois types (sens 'vulnerabilite', rangs 1 à 3 : estoc, taille, frappe) ; cible_brut garde ce texte, le même sur les trois lignes. Ses crans s'additionnent comme ceux d'une magie (resistance_palier, R155) ; leur annulation en Mode Hyper (R172, R174) n'est pas une donnée de cette table.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `magie_id` | TEXT | oui | PK 1, → magie.id |  |
| `sens` | TEXT | oui | PK 2 |  |
| `cible_type` | TEXT | oui | PK 3 |  |
| `rang` | INTEGER | oui | PK 4 |  |
| `cible_magie_id` | TEXT | non | → magie.id |  |
| `cible_etat_id` | TEXT | non | → etat.id |  |
| `cible_brut` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `cible_physique` | TEXT | non |  | 'physique' : type de dégâts physiques visé (R174) |

### `magie_incompatibilite`

Magies qu'on ne peut pas combiner. Une ligne = « magie_id cite autre_magie_id » dans sa liste d'incompatibilités, telle que la source la porte (donc dirigée) : la liste structurée de l'onglet V8 quand il y en a une (Sang, Arcane, Espace/Temps, Vide, Nécromancie), sinon la colonne « Incompatible » de la fiche (`Magie!T`) : Corruption (l'onglet V8 n'a qu'une phrase, voir magie.incompatibilite_note), Potentiel Illimité (pas de bloc) et les 8 magies élémentaires/lumière/ombre (pas de bloc : elles ne citent que Potentiel Illimité). Les 15 listes de la fiche sont symétriques (22 paires) : la vue v_magie_incompatible donne la relation symétrique, c'est elle qu'il faut interroger (une paire citée d'un seul côté compte dans les deux sens).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `magie_id` | TEXT | oui | PK 1, → magie.id |  |
| `autre_magie_id` | TEXT | oui | PK 2, → magie.id |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `magie_ethnie_secondaire`

Ethnies pour lesquelles une magie secondaire reste possible malgré les incompatibilités (fiche `Magie!U5`, colonne « Magie secondaire si Race » : « Elfe Noir Charbon, Elfe Noir Salé, Felfe Noir » pour Corruption). `ethnie_id` est l'ethnie rapprochée (0187 : le nom écrit n'est plus copié ; les noms de la source se résolvent exactement : « Felfe Noir » = races/felfe#ethnie:felfe-noir). L'Elfe Noir Salé de la cellule est une erreur (décision R15 du propriétaire, comme le dit la phrase de l'onglet : « Seuls les Elfes noirs (Charbon) et les Felfes noirs ») : sa ligne est retirée par la migration 0010.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `magie_id` | TEXT | oui | PK 1, → magie.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `ethnie_id` | TEXT | oui | → ethnie.id | ethnie de la table `ethnie` (domaine races) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `magie_dieu`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `magie_id` | TEXT | oui | PK 1, → magie.id |  |
| `dieu_id` | TEXT | oui | PK 2, → dieu.id |  |
| `rang` | INTEGER | oui |  | ordre d'écriture dans la cellule (« Notix & Capse » : 1 et 2) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `magie_specialisation`

SPÉCIALISATIONS MAGIQUES (décision R236 (1), migration 0117, classeur de Décembre « Nouveauté mise à jour Décembre », onglets 03 à 16) : deux par magie, sauf le Potentiel Illimité (28). Chacune porte les sorts de NPM 3, 4 et 5 d'un des deux tableaux « SPÉCIALISATION <nom> » de l'onglet (sort.specialisation_id) ; les sorts de NPM 1 et 2 restent communs à la magie. Qui y a accès (mono-magie : les deux ; bi-magie : une par magie, R236 (2), (3)) est une règle de la fiche, pas une donnée de cette table.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<magie.id>#specialisation:<nom_cle à la création>' ; figé : un renommage change nom et nom_cle, jamais l'id |
| `magie_id` | TEXT | oui | → magie.id |  |
| `ordre` | INTEGER | oui |  | 1 = tableau de gauche de l'onglet, 2 = tableau de droite |
| `nom` | TEXT | oui |  | tel qu'écrit dans le bandeau, en capitales (« SANGUILONANT », « DÉFERLANTE ») |
| `nom_cle` | TEXT | oui |  | normalize(nom) |
| `description` | TEXT | non |  | texte sous le bandeau, tel qu'écrit ; NULL = aucun |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Nouveauté mise à jour Décembre › Sang › M70:AK73 » (bandeau et description) |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `sort`

SORT : une ligne par sort des tables de sorts du classeur de Décembre (migration 0117, R237 : 14 magies x 30 sorts = 420 ; ils étaient 23 par magie dans le classeur V8). Par magie : 10 sorts communs (NPM 1 et 2), puis 10 par spécialisation (NPM 3 à 5). Potentiel Illimité n'a pas de table propre : il pioche dans les 14 autres, règle de la fiche, hors de ce domaine.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<magie.id>#sort:<clé du nom à l'import>' ; gelé : un renommage change nom et nom_cle, jamais l'id (0006) |
| `magie_id` | TEXT | oui | → magie.id |  |
| `nom` | TEXT | oui |  | espaces insécables remplacés par des espaces (identifiant) |
| `nom_cle` | TEXT | oui |  | normalize(nom) comme text.mjs : 'boule-de-sang' ; recherche d'un sort par son nom |
| `niveau` | INTEGER | oui |  | colonne « Niveau » : niveau de PUISSANCE du sort (palier 1 à 5), à ne pas confondre avec le niveau de maîtrise (NM, 0 à 3) |
| `ordre` | INTEGER | oui |  | rang dans la magie, l'ordre de lecture (migration 0117) : 1 à 10 le tableau commun, 11 à 20 la spécialisation de gauche (ordre 1), 21 à 30 celle de droite (ordre 2) |
| `type_brut` | TEXT | oui |  | « Amplification (IC pour 3 NM) », « Attaque\n(Imparable) »… tel qu'écrit |
| `cout_brut` | TEXT | oui |  | « 3 », « 55 (-5/NM) », « 0 », « X », « N/A » ; les coûts du classeur de Décembre que repartirLeCout ne sait pas lire (« 8xN/tour », « 5/boule ») sont répartis par la décision R244 (migration 0117) ; Projectile arcanique (« *4 / projectile ») : « 4/projectile » et son coût secondaire, décision R251 (migration 0118 ; le calcul par projectile est celui de la fiche, R248) |
| `cout_chakra` | INTEGER | non |  | la consommation de chakra quand la forme est « N » ou « N (-k/NM) » ; sinon NULL |
| `cout_ressource` | TEXT | non |  | ressource de la 4ème barre quand le coût secondaire est « M Sang » ou « M âme(s) » |
| `cout_ressource_valeur` | INTEGER | non |  | sa quantité ; NULL si « X » ou absente |
| `portee_brut` | TEXT | oui |  | « 6 », « Soi même », « 5 (+1/NM) », « Vue »… |
| `portee_nature` | TEXT | oui |  |  |
| `portee_valeur` | INTEGER | non |  | valeur de base quand portee_nature = 'nombre' (unité non écrite dans la cellule : des cases, cf. guide/vitesse-et-portee pour les armes) |
| `zone_brut` | TEXT | oui |  | « 1 », « Cercle de 5 », « 3x1 », « Carré 4x4 », « Cône »… |
| `zone_forme` | TEXT | oui |  |  |
| `zone_taille` | INTEGER | non |  | premier nombre de « Cercle de N », « Ligne de N », « Carré … N », « Croix de N », « N cibles » |
| `dsb_brut` | TEXT | non |  | NULL quand la cellule vaut « / » (la fiche la traite comme vide) |
| `effets` | TEXT | non |  | colonne « Effets secondaires » |
| `texte_niveau5` | TEXT | non |  | texte du pied d'onglet (« Textes des sorts de niveau 5 ») titré du nom de ce sort ; NULL quand l'onglet n'en porte pas (ou quand le titre est sans texte). Classeur de Décembre : un titre qui n'est plus un sort est rattaché au sort de niveau 5 de sa spécialisation (R237 (9)) ; les six textes de Glace et de Terre, absents de ce classeur, restent (R243 (1)) et citent le V8 dans source_ref |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Magie Maverick V8 › Sang › AL4:BR6 » |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `mode_brut` | TEXT | non |  | le MODE du sort : ce qui est entre parenthèses dans la colonne « Type » (« IC pour 3 NM », « Imparable », « IC » puis « IC x 2 si 3NM » à la ligne) ; NULL quand le type n'a pas de parenthèses. Le TYPE (attaque, entrave…) est dans sort_type, le mode dans sort_mode (valeur de base) et sort_bonus_maitrise (condition de NM) |
| `cout_secondaire` | TEXT | non |  | « 1 Sang », « 2 âmes », « X Sang », « 20% PV », « Par tour et par cible », « Pour 1 barrière » ; NULL = pas de second coût |
| `specialisation_id` | TEXT | non | → magie_specialisation.id |  |
| `mot_cle_id` | INTEGER | non | → mot_cle.id, unique | le mot-clé que le sort ancre (R309) ; NULL = sort pas encore ancré |
| `definition` | TEXT | non |  | la définition du glossaire : texte simple, balises du glossaire comprises ; NULL : aucune |
| `couleur` | TEXT | non |  |  |
| `icone` | TEXT | non |  |  |

### `sort_type`

Types d'un sort : « Attaque/ Entrave (Imparable) » = deux types. Les parenthèses sont retirées avant de couper sur « / ». Le libellé affiché d'un type est celui du mot-clé que type_sort ancre (v_mot_cle.libelle) : `libelle`, qui le redisait (483 lignes sur 483), n'est plus stocké (migration 0178, constat B4). L'écriture d'origine de la source reste dans sort.type_brut.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `sort_id` | TEXT | oui | PK 1, → sort.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `type` | TEXT | oui | → type_sort.id | migration 0146 : la liste fermée des types est celle de type_sort (son CHECK), plus écrite deux fois |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `type_sort`

Les types de sort (migration 0131, décision R309 : un type de sort = un mot-clé) : une ligne par code, dans l'ordre du CHECK de `id` ; sort_type.type y renvoie par une clé étrangère (migration 0146). `id` est le code (identifiant figé : le CHECK fait foi, ajouter un type = migration), `mot_cle_id` le mot-clé que le type ancre, dont le nom suivra le type ; NULL tant que le type n'est pas ancré. Un mot-clé ancre au plus un type (index UNIQUE type_sort_ancre_mot_cle) ; la même clé peut aussi être celle d'une page (Météo : sa page et son type de sort). Pas de cascade. La migration pose les dix lignes sans mot-clé : les mots-clés viennent plus tard par des lots de changements.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `mot_cle_id` | INTEGER | non | → mot_cle.id, unique | le mot-clé que le type ancre (R309) ; NULL = type pas encore ancré |

### `sort_mode`

Mode d'un sort : ce que la colonne « Type » écrit entre parenthèses (« Amplification (IC) », « Attaque\n(Imparable) »), séparé du TYPE (sort_type : attaque, entrave…). Valeur de BASE seulement : « IC », « Imparable », « Inesquivable », « IC x 2 », « IC x 3 ». Un mode qui dépend d'un niveau de maîtrise (« IC pour 3 NM », « IC x 2 si 3NM », « IC x 1/NM ») est un bonus de maîtrise : voir sort_bonus_maitrise (champ 'type'). `libelle` garde l'écriture d'origine ; `fois` = N de « IC x N » (NULL sinon). Rien n'est déduit : « IC x 2 » n'est pas expliqué par la source, sa valeur est seulement typée.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `sort_id` | TEXT | oui | PK 1, → sort.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `mode` | TEXT | oui |  |  |
| `libelle` | TEXT | oui |  |  |
| `fois` | INTEGER | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `sort_bonus_maitrise`

Bonus de niveau de maîtrise (NM) d'un sort : chaque renforcement que les cellules du classeur écrivent, quelle que soit la colonne. Un sort cumule 3 NM au plus ; il est renforcé à chaque NM ou quand il atteint un palier (en général 3 NM) : devenir IC, coût en chakra qui baisse, portée, zone, dégâts / soins / barrière, effet secondaire en plus. Trois natures : 'par_nm' : « (+1d6/NM) », « (-5/NM) », « (+1d/3NM) », « 1%/NM », « IC x 1/NM » : increment_brut = ce qui précède la barre (« +1d6 », « -5 »), pas_nm = 1 (« /NM ») ou 3 (« /3NM »), increment_entier = l'entier signé quand l'incrément en est un (-5, +2 ; « –1 » avec tiret demi-cadratin = -1) ; 'palier' : « 3NM = Sur un coup critique… », « IC pour 3 NM », « … à 3NM », « … au niveau 3 de maîtrise » : seuil_nm = N, l'effet vaut à partir de N NM ; 'texte' : une mention de NM qui n'est ni l'un ni l'autre (« Les NM sont utiles pour le sort aléatoire ») : rien de typé. Rien n'est calculé : `texte_brut` est l'expression recopiée de la cellule, `contexte` le passage de la cellule qui dit ce qu'elle modifie (« Dure 2 tours (+1/NM) » ; identique à texte_brut quand la colonne le dit déjà : « -5/NM » dans un coût). Les valeurs typées ne sont posées que quand l'écriture est sans ambiguïté. Les sorts sans NM écrit n'ont aucune ligne. Ce qui s'applique à un niveau de maîtrise donné (0 à 3) se calcule dans lib/sort-maitrise.mjs. Remplace sort_progression_nm (migration 0004) : même contenu, désormais exhaustif (champs type et remarque, natures complétées).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `sort_id` | TEXT | oui | PK 1, → sort.id |  |
| `champ` | TEXT | oui | PK 2 | colonne de la source où l'expression est écrite |
| `rang` | INTEGER | oui | PK 3 | ordre d'apparition dans la cellule |
| `nature` | TEXT | oui |  |  |
| `texte_brut` | TEXT | oui |  | l'expression de NM, exacte : « +1d6/NM », « 3NM = Croix 1x1 », « IC pour 3 NM » |
| `contexte` | TEXT | oui |  | le passage de la cellule qui la contient et dit ce qu'elle modifie |
| `increment_brut` | TEXT | non |  |  |
| `increment_entier` | INTEGER | non |  |  |
| `pas_nm` | INTEGER | non |  |  |
| `seuil_nm` | INTEGER | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `sort_etat`

Sort <-> altération d'état. INDEX DÉRIVÉ DU TEXTE (la source n'a pas de colonne « états ») : l'importeur ne retient que les tournures explicites, et `relation` redit la tournure, pas une règle : 'inflige' : « Inflige / infliger / Rend la cible / État « … » <état> [n] » ; 'prend' : « pour ne pas prendre / ne pas être <état> [n] » (état subi en cas d'échec du jet ; qui le subit — la cible ou le lanceur — se lit dans l'extrait) ; 'soigne' : « soigner [un état de] <état>, <état>… ». `extrait` donne la phrase d'où la ligne est tirée, `forme_trouvee` le mot rapproché de l'état (table d'alias de l'importeur). Non exhaustif : une mention libre (« Coma. », « lien de gel », « Peur 3 pour la cible ») n'est pas retenue.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `sort_id` | TEXT | oui | PK 1, → sort.id |  |
| `etat_id` | TEXT | oui | PK 2, → etat.id |  |
| `relation` | TEXT | oui | PK 3 |  |
| `rang` | INTEGER | oui | PK 4 | occurrence dans le sort (un même état peut revenir : stade 1 puis stade 2) |
| `stade` | INTEGER | non |  | nombre qui suit le nom (« brûlure 2 », « gel 1 »), sinon NULL |
| `champ` | TEXT | oui |  |  |
| `forme_trouvee` | TEXT | oui |  |  |
| `extrait` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `sort_mot_cle`

Étiquettes d'un sort : un mot-clé du glossaire (mot_cle) posé sur un sort (décision R114 du propriétaire, migration 0067 : « Il faudra d'ailleurs redéfinir ce qu'est un sort "grenade" autrement que pas juste son nom (un tag en base par exemple, qu'on pourrait utiliser pour d'autres choses ») : le site reconnaît un sort à son étiquette, jamais à son nom (les +11 dégâts de « Pardon ?!? » du Grenadier vont aux sorts étiquetés « Sort grenade »). 0067 pose « Sort grenade » (id `sort-grenade`) sur les 14 sorts « Grenade… », un dans chaque magie (réponse du propriétaire à la question Q20, 1) ; 0079 pose « Sort fer » (id `sort-fer`, décision R164 : les +2 dégâts de « ... Brutale » en posture Focus vont aux sorts étiquetés) sur les 13 sorts « Fer… », un par magie sauf l'Arcane et le Potentiel Illimité. Pas d'ordre (un sort se lit avec ses étiquettes dans l'ordre de leur libellé) ni de provenance (origine, source_ref : une décision du propriétaire, pas une cellule ; feuille de route). Une étiquette est une règle posée par décision : pas de cascade vers mot_cle (à la différence de page_tag), la clé étrangère refuse de supprimer un mot-clé qui étiquette encore un sort ; le site refuse aussi de le supprimer ou de le fusionner (409 : client/serveur/edition-chronologie.mjs#verifierSansSort) et protège « Sort grenade » et « Sort fer » (décision R164), dont il se sert (client/src/lib/mots-cles.mjs#MOTS_CLES_PROTEGES).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `sort_id` | TEXT | oui | PK 1, → sort.id |  |
| `mot_cle_id` | INTEGER | oui | PK 2, → mot_cle.id | mot_cle.id (entier depuis la migration 0113) |

### `type_degats`

Types de dégâts : une ligne par valeur fermée des colonnes de type de dégâts (arme_degats.type_degats, arme_elementaire_degats.type_degats, armure_degats.type_degats, personnage_arme.type_degats_choisi, magie_resistance.cible_physique, invocation_resistance.cible_degat, creature_capacite_resistance.cible_degat, creature_attaque_type.type), et ce qui la lie au glossaire (migration 0125, demande du propriétaire du 2026-11-14 : « les armes et armures référencera leur type ou résistance (taille, estoc et frappe) via ce mot clé », « Si ils existent! »). Ces colonnes gardent leur valeur et leur CHECK, sans clé étrangère vers cette table (choix du propriétaire : leurs données et leur format ne changent pas). Pas de libellé ici : le mot-clé (ou la magie) donne le nom affiché. Migration 0130 (R298) : onze types écrits par les attaques des cartes de monstre (monstre_attaque_type.type, clé étrangère vers cette table), chacun lié à la magie du même nom : foudre, lumiere, arcane, sang, terre, ombre, corruption, espace-temps, vide, vent, necromancie. La liste des id ne s'élargit que par migration : un type hors liste sans magie du même nom reste une question au propriétaire (R298). Migration 0173 (R406) : `acide`, sans magie ni mot-clé (les défenses de 9 cartes le citent). mot_cle_id : le mot-clé du type (Taille, Estoc, Frappe) ; NULL quand le glossaire n'en a pas (physique, sonore). Pas de cascade, comme sort_mot_cle : la clé étrangère refuse de supprimer un mot-clé qui définit un type de dégâts. magie_id : un type élémentaire se lie à la magie du même nom (choix du propriétaire pour feu, eau, glace, attaques de créature, comme creature_attaque_type, dont la magie se lit ici depuis la 0170 ; R298 pour les onze de 0130) ; son mot-clé est celui de la magie (magie.mot_cle_id). Le CHECK fixe la magie de chaque id (les id de magie sont figés) : NULL pour les autres, jamais avec mot_cle_id.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `mot_cle_id` | INTEGER | non | → mot_cle.id |  |
| `magie_id` | TEXT | non | → magie.id |  |

### `cible_defense_generique`

Les cibles génériques des défenses de monstre (migration 0173, R406) : celles qui ne sont ni un état ni un type de dégâts, liste fermée comme `type_degats` (elle ne s'élargit que par migration). Pas de libellé : l'écriture de la source est le texte `cible` de la défense (« Magie », « Arme physique », « Toutes les altérations d’états », « Maladie », « Contrôle mentale »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |

### `commentaire_orphelin`

Fils de commentaires du Sommaire ancrés en A1 : commentaires de cellules supprimées, sans sort identifiable (certains portent des textes de règle). Conservés tels quels, sans rattachement inventé.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'magies#commentaire-orphelin:<empreinte>' ; '…~2' si le même texte figure dans deux fils (6 cas) (le rang du fil dans le .xlsx n'entre pas dans l'identifiant) |
| `empreinte` | TEXT | oui |  |  |
| `occurrence` | INTEGER | oui |  | n° d'apparition de ce texte parmi les fils : 1, sauf texte répété |
| `onglet` | TEXT | oui |  |  |
| `cellule` | TEXT | oui |  |  |
| `resolu` | INTEGER | oui |  |  |
| `texte` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `legende_sort`

Légende commune des 14 tables de sorts (identique dans chaque onglet) : « IC = Instant Cast » et les trois modes d'obtention d'un niveau de maîtrise (N, L, C).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `code` | TEXT | oui | PK | 'IC', 'N', 'L', 'C', 'NM' |
| `groupe` | TEXT | oui |  |  |
| `libelle` | TEXT | oui |  | « Instant Cast », « Par Niveau »… |
| `description` | TEXT | non |  | complément de la source (IC : « Le sort ne consomme pas le Tour du joueur… ») |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `regle_magie`

Règles de magie qui valent pour toutes les magies (Sommaire!A31 du classeur V8 : « Règle spéciale pour sort niveau 5 », gardée par R237 (7) ; Sommaire!AP1 du classeur de Décembre : « CHOSES A SAVOIR », les spécialisations, R236, migration 0117, titre = sa première ligne).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'magies#regle:<slug du titre>' ('magies#regle:regle-speciale-pour-sort-niveau-5') |
| `titre` | TEXT | oui |  | début du texte jusqu'à « : » |
| `niveau_sort` | INTEGER | non |  | niveau de sort concerné quand le titre le dit |
| `texte` | TEXT | oui |  | cellule entière, telle qu'écrite |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

## 4. ANNEXES DES MAGIES : états, résistances, météo, modes hyper et super (famille « annexes »)

### `resistance_palier`

Les 6 paliers de la fiche (Personnage!BA2:BA12) : une valeur de résistance V (somme des crans) donne un palier. V >= 3 immunité, 2 grande résistance, 1 résistance, -1 vulnérabilité, -2 grande vulnérabilité, V <= -3 sensibilité ; V = 0 : neutre (aucune ligne). Les bornes sont lues dans les formules BI2:BI12 (BDD!V > 2, = 2, = 1, = -1, = -2, < -2). Les multiplicateurs sont ceux de la décision R155 (migration 0074, remplace R70) : =0, ÷3, ÷2, x2, x3, x4 ; la fiche auto V15.2.2 écrit ÷4, x4 et x8.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `libelle` | TEXT | oui | unique | « Grande résistance » |
| `valeur_min` | INTEGER | non |  | V >= valeur_min ; NULL = pas de borne basse |
| `valeur_max` | INTEGER | non |  | V <= valeur_max ; NULL = pas de borne haute |
| `multiplicateur` | REAL | oui |  | « dégâts subis ÷3 » -> 1/3 ; « =0 » -> 0 ; « x4 » -> 4 (R155) |
| `effet_brut` | TEXT | oui |  | « dégâts subis ÷3 » |
| `ordre` | INTEGER | oui | unique | ordre d'affichage de la fiche (immunité en premier) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `etat`

▸ ALTÉRATIONS D'ÉTAT (classeur V8, onglet « Altération détats » : 20 blocs de 5 lignes)

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique | « Pétrifié », « Surcharge Magique » (retours à la ligne de la cellule remplacés par une espace) |
| `ordre` | INTEGER | oui | unique | ordre de l'onglet |
| `type` | TEXT | oui |  |  |
| `magie_liee_brut` | TEXT | non |  | cellule « Magie Liée » sur une ligne : « Temps/ Espace », « Arcane/ Corruption » ; NULL pour « / » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `etat_magie`

Magie(s) liée(s) d'une altération : 14 altérations sur 21 en ont (Surcharge Magique : deux, Arcane et Corruption ; Somnolence, « Ombre (Songe) » : l'Ombre, la spécialisation SONGE restant dans magie_liee_brut, migration 0117). Les 7 autres ont « / » dans la source et aucune ligne ici. R417 : une altération liée par magie (la Somnolence de la spécialité Songe n'est pas une altération liée ; `magie_liee_brut` garde « Ombre (Songe) » comme texte de la source) ; aucune contrainte d'unicité sur `magie_id` : R417 dit « en principe », et une ligne encore posée par le contenu ne doit pas arrêter une migration.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `etat_id` | TEXT | oui | PK 1, → etat.id |  |
| `magie_id` | TEXT | oui | PK 2, → magie.id |  |
| `rang` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `etat_stade`

Effet d'une altération par stade (colonnes « Stade 1 », « Stade 2 », « Stade 3 »). Pour 6 altérations la source fusionne les trois colonnes en une seule cellule : une ligne, stade NULL (la source ne distingue pas de stade). Texte tel que dans la cellule.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `etat_id` | TEXT | oui | PK 1, → etat.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `stade` | INTEGER | non |  | NULL = cellule fusionnée sur les trois stades |
| `effet` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `etat_palier`

Effet d'une altération selon la résistance ou la vulnérabilité de la cible (colonnes AQ / AV : une paire « libellé / effet » par ligne du bloc). Les paliers sont ceux de resistance_palier (« Résistances » de la source = 'resistance'). Une paire dont l'effet est vide dans la source n'a pas de ligne.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `etat_id` | TEXT | oui | PK 1, → etat.id |  |
| `palier_id` | TEXT | oui | PK 2, → resistance_palier.id |  |
| `libelle_brut` | TEXT | oui |  | « Résistances », « Grande vulnérabilité » |
| `effet` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `meteo`

▸ MÉTÉO (classeur V8, onglet « Météo » : une entrée de 7 lignes par météo)

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique | « Pluie diluvienne » |
| `ordre` | INTEGER | oui | unique |  |
| `description` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `meteo_effet`

Effets d'une météo : une ligne « - … » de la cellule « Effet(s) » = une ligne. Pour la forme « Élément X = +N dégâts, +M Soin » (ou « Magie X = … ») les colonnes typées sont renseignées (élément = magie, bonus signés) ; la forme « (TOUR PAIR) +10 dégâts | (TOUR IMPAIR) -10 dégâts » (Éclipse) remplit les deux colonnes par tour. Toute autre ligne reste du texte (type 'autre'), y compris « Toutes les autres magies = -3 dégâts ».

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `meteo_id` | TEXT | oui | PK 1, → meteo.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `type` | TEXT | oui |  |  |
| `texte` | TEXT | oui |  | la ligne, sans le tiret : « Élément Lumière = +6 dégâts, +6 Soin » |
| `element_magie_id` | TEXT | non | → magie.id | type 'element' : la magie visée |
| `degats` | INTEGER | non |  | « +6 dégâts » -> 6 ; « -5 dégâts » -> -5 ; NULL si la ligne n'en dit pas |
| `soin` | INTEGER | non |  | « +6 Soin » -> 6 |
| `degats_tour_pair` | INTEGER | non |  | « (TOUR PAIR) +10 dégâts » -> 10 (Éclipse) |
| `degats_tour_impair` | INTEGER | non |  | « (TOUR IMPAIR) -10 dégâts » -> -10 |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `mode_texte`

Textes d'explication du classeur « Mode hyper et co » (Mode Hyper!AA1, AA14, AA30 ; Mode Super!AI1) : cellule entière, telle quelle. Les chiffres qu'ils contiennent (niveau 2, 10 %, durée = niveau ÷ 2…) sont aussi dans regle_constante. Les trois textes du Mode Hyper gardent le préfixe de la page « Liste des effets mode hyper » (guide/liste-des-effets-mode-hyper, identifiants figés : les registres de corrections les citent) ; la page est retirée (migration 0095, demande du propriétaire : un doublon de guide/le-mode-hyper) et ils sont rattachés à guide/le-mode-hyper. Le dernier CHECK n'admet que cette exception.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<page>#texte:<normalize(intitule)>' (db:check recalcule la fin) |
| `mode` | TEXT | oui |  |  |
| `rang` | INTEGER | oui |  |  |
| `intitule` | TEXT | oui |  | première ligne de la cellule : « Au delà des limites » |
| `texte` | TEXT | oui |  | cellule entière |
| `page_id` | TEXT | oui | → page.id |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `mode_hyper_depassement`

« Au delà des limites » (Mode Hyper!AA14) : conséquences d'un mode hyper maintenu N tours de plus, une fois relâché.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `tours` | INTEGER | oui | PK | « 3 tours supplémentaires » -> 3 |
| `effet` | TEXT | oui |  | « 3 croix caractéristiques aléatoires pendant 24h. » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `mode_super_objet`

Mode super : objets légendaires ou enchantés (Mode Super!A3:T59). Cellule « Effets mode super » = « Effet passif = … / Effet actif = … » ; la partie après le « = » est NULL quand elle est vide dans la source (10 objets sur 15 n'ont encore aucun effet écrit).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique | colonne « Objet » : « Excalibur/ Joyeuse » ; le premier est la cellule numérique 400.0, conservée telle quelle |
| `ordre` | INTEGER | oui | unique |  |
| `effet_passif` | TEXT | non |  |  |
| `effet_actif` | TEXT | non |  |  |
| `effets_brut` | TEXT | oui |  | cellule « Effets mode super » entière |
| `description` | TEXT | non |  | colonne « Description/apparence » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `mode_hyper_effet`

Effets du mode hyper que le site de dev tient (migration 0178, constat B5 : l'ancienne table mêlait ces 58 lignes modifiables et 217 lectures archivées, désormais dans mode_hyper_lecture). Une ligne par cible, selon `version` : version 'onglet_magie' : classeur V8, bloc « Capacité Mode Hyper » de chaque onglet de magie (15 magies : mono, bi ou forme complète) ; clé `magie_id` ; version 'onglet_race' : classeur « Les races », bloc « Capacité Mode Hyper » de l'onglet de chaque race (décision du propriétaire : PRIME sur la fiche pour les races ; migration 0007, `nom` = nom de la capacité ; la cible est le nom de la race, lié par `race_id` : la copie `libelle`, retirée à la 0186, ne le doublait plus) ; clé `race_id` ; Fongoïde et Gémidien : onglets 21 et 22 de la mise à jour de Décembre (migration 0120, R239 ; rang 28 et 29, après l'index du classeur). variante 'mono' / 'bi' : colonnes « Mono magie » / « Bi magie » ; 'mono_et_bi' : cellule fusionnée sur les deux ; 'forme_complete' : Potentiel Illimité (« Forme Complète ») ; NULL pour une race (la source n'en distingue pas). `variante_brut` : libellé de colonne écrit.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | magie : 'onglet_magie:magies/magie-du-sang:mono' ; race : 'onglet_race:races/humain' |
| `version` | TEXT | oui |  |  |
| `rang` | INTEGER | oui |  | rang de la cible dans la source au sein de la version : mono et bi d'une même magie ont le même rang |
| `magie_id` | TEXT | non | → magie.id |  |
| `race_id` | TEXT | non | → race.id |  |
| `variante` | TEXT | non |  |  |
| `variante_brut` | TEXT | non |  | libellé de colonne : « Mono-Magie », « Bi-magie », « Forme Complète » ; NULL si la source n'en écrit pas |
| `effet` | TEXT | oui |  | cellule telle quelle |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `nom` | TEXT | non |  | nom de la capacité quand la source en écrit un (version 'onglet_race' : « Sang du condamné ») ; NULL sinon |

### `mode_hyper_lecture`

Les LECTURES archivées du mode hyper (migration 0178, constat B5), en lecture seule : plusieurs lectures du même sujet coexistent et ne disent pas toujours la même chose ; elles sont TOUTES conservées, une ligne par (version, cible), et la requête choisit sa version (aucune source ne dit laquelle prévaut, voir ecart_source). Aucune n'est écrite par le site de dev ; les deux lectures qu'il tient sont dans mode_hyper_effet. version 'classeur_modes' : classeur « Mode hyper et co », onglet Mode Hyper (général, 15 magies mono / bi, 27 races) ; version 'magie_masque' : classeur V8, onglet masqué « Mode Hyper (Magie) » (14 magies seules + 73 couples + « Avantages de base ») ; version 'fiche' : fiche auto V15.2.2 : Magie!V2:W16 (15 magies mono / bi), Personnage!BI32 (« Effets de base »), Race!W (races). portee 'general' : effet commun (libelle = « Général » ou le titre de l'encadré) ; 'magie' : une magie ; 'duo' : un couple de magies (version 'magie_masque') ; 'race' : une race (variante NULL : la source n'en distingue pas). variante : comme mode_hyper_effet ; le couple d'une version 'magie_masque' est une variante 'bi'.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | general : 'classeur_modes:general:2:mono' ; magie : 'classeur_modes:magies/magie-du-sang:mono' ; duo : 'magie_masque:duo:magies/magie-du-sang+magies/magie-du-feu' ; race : 'fiche:races/humain' |
| `version` | TEXT | oui |  |  |
| `portee` | TEXT | oui |  |  |
| `rang` | INTEGER | oui |  | rang de la cible dans la source au sein de (version, portee) : mono et bi d'une même magie ont le même rang |
| `libelle` | TEXT | oui |  | cible telle qu'écrite : « Général », « Temps/Espace », « Sang + Vide », « Namazus » |
| `magie_id` | TEXT | non | → magie.id |  |
| `magie2_id` | TEXT | non | → magie.id | portee 'duo' : seconde magie du couple (ordre de la source) |
| `race_id` | TEXT | non | → race.id |  |
| `variante` | TEXT | non |  |  |
| `variante_brut` | TEXT | non |  | libellé de colonne : « Mono-Magie », « Bi-magie », « Forme Complète » ; NULL si la source n'en écrit pas |
| `effet` | TEXT | oui |  | cellule telle quelle |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne et, depuis la 0178, le commentaire de cellule du .xlsx (colonne `commentaire` retirée) |

## 5. DIEUX

### `dieu`

Noms de la liste déroulante « Dieu choisi » (Personnage!S5, 26 valeurs) et de la colonne « Dieux » de la feuille Magie (X2:X29). Les sources ne disent pas quelles entrées sont des divinités (« Pas de Dieu choisi », « Agnostique »… figurent dans les deux listes) : aucune classification n'est ajoutée. Le dieu inné d'une magie est dans magie_dieu (domaine magies).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique |  |
| `ordre_choix` | INTEGER | non | unique | rang dans la liste S5 ; NULL = absent de cette liste (Eirnn, Onir) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `mot_cle_id` | INTEGER | non | → mot_cle.id, unique | le mot-clé de la page du dieu (migration 0158 : la page de même titre que le nom) ; NULL : le dieu n'a pas de page |

## 5 bis. CHRONOLOGIE : les événements datés du Codex et des races (famille « chronologie » ; migration 0035, docs/chronologie.md)

### `evenement`

Un événement, dans l'ordre de lecture (`rang`) : un fait que le Codex ou une page de race date, plus l'ouverture « Au début » (Origine du monde, les trois premières races), les « Date inconnue » de la liste des Impacts et « Aujourd'hui » (Situation actuelle). Le titre d'un événement de la page « Les Impacts mineur et majeur » est la ligne de la liste, telle quelle ; les autres titres sont du site, faits des mots de leurs extraits.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `rang` | INTEGER | oui | unique | ordre à date égale (la frise trie par époque, année, rang : lib/chronologie.mjs#ordonner) ; un événement créé sur le site prend le plus grand + 1 (migration 0043 : plus forcément contigu) |
| `titre` | TEXT | oui |  |  |
| `titre_cle` | TEXT | oui |  |  |
| `epoque` | TEXT | oui |  | place dans la frise (EPOQUES de lib/chronologie.mjs) |
| `annee` | INTEGER | non |  | année écrite par la source (signe moins compris) ; NULL hors de l'époque 'datee' |
| `annee_fin` | INTEGER | non |  | seconde année d'un intervalle écrit (« dans les ans -400 à -350 ») ; NULL sinon |
| `portee` | TEXT | non |  | « Impact majeur » / « Impact mineur » : liste de la page « Les Impacts mineur et majeur » |
| `lieu` | TEXT | non |  | le lieu entre parenthèses de cette liste, tel quel (« Erisia », « Ici et là ») |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | provenance du premier extrait |

### `evenement_extrait`

Les blocs de description d'un événement, dans l'ordre (la « Description » et le « Lien » de la demande du propriétaire : le texte d'un bloc et sa page). À l'import, un bloc est un extrait : un passage contigu d'une page, copié de page.corps_md (Markdown) tel qu'il était à l'import ; une modification de la page sur le site de dev ne refait pas l'extrait (test/chronologie.test.mjs relit les pages dans leur état d'import). Depuis la migration 0043, un bloc se modifie, s'ajoute et se retire sur le site de dev (serveur/edition-chronologie.mjs) : son texte, et son lien vers une page du wiki (ou aucun).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `evenement_id` | TEXT | oui | PK 1, → evenement.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `page_id` | TEXT | non | → page.id | le lien du bloc (légende sous le texte) ; NULL : aucun (bloc écrit sur le site de dev) |
| `section` | TEXT | non |  | titre de la section de la page où commence le passage ; NULL = avant tout titre, ou lien changé sur le site de dev |
| `texte` | TEXT | oui |  |  |
| `date_brut` | TEXT | non |  | l'expression de date du passage, surlignée ; NULL = aucune |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « CODEX Maverick › <page> › <section> », « Les races › <onglet> › <section> », « Site de dev › édition du AAAA-MM-JJ » |

### `categorie_chronologie`

Les catégories de la chronologie (migration 0043, demande du propriétaire : « Les mots clés sont trop nombreux et trop libres pour faire de vraies catégories stables. Le filtre sera donc sous forme de liste déroulante sur un champ catégorie. On peut choisir plusieurs catégories pour chaque entrée, mais pas pour le filtre. Le mode édition ajoute un bouton pour pouvoir créer, modifier et supprimer une catégorie. Une catégorie supprimée la retire de l'entrée. ») : un vocabulaire à part, créé sur le site de dev (aucune à l'import : rien dans les sources ne range les événements). id = normalize(libelle) à la création, puis FIGÉ (adresse /chronologie/?filtre=<id>) ; jamais « sans-categorie », la valeur du filtre « Sans catégorie (à trier) » (site de dev seulement) ; un id n'est jamais réutilisé (historique du site). Deux catégories n'ont jamais la même écriture (libelle_cle). Affichées dans l'ordre de leur libellé.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `libelle` | TEXT | oui |  |  |
| `libelle_cle` | TEXT | oui | unique |  |

### `evenement_categorie`

Les catégories d'un événement (plusieurs au choix). Un événement sans catégorie est « Sans catégorie (à trier) ». Supprimer une catégorie retire ses lignes (ON DELETE CASCADE : le service les note une à une).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `evenement_id` | TEXT | oui | PK 1, → evenement.id |  |
| `categorie_id` | TEXT | oui | PK 2, → categorie_chronologie.id |  |

## 6. CLASSES, SPÉCIALITÉS, CAPACITÉS (famille « classes »)

### `categorie_classe`

CATÉGORIES DU SOMMAIRE Les six en-têtes de colonne du Sommaire (A1, C1, E1, G1, I1, K1) : « Classe Physique Corps à Corps », « Classe Physique Distance », « Classe Magique », « Classe Hybride », « Classe Hybride Animal », « Classe spéciale ».

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | normalize(libelle) |
| `libelle` | TEXT | oui | unique | en-tête du Sommaire, tel quel |
| `ordre` | INTEGER | oui | unique | rang de la colonne dans le Sommaire (1 = la plus à gauche) |
| `note` | TEXT | non |  | texte posé sous la liste des classes de la catégorie (Sommaire!E10 pour « Classe Magique ») |
| `am_base` | INTEGER | non |  | « Octroie 4 AM de base par classe magique » -> 4 ; NULL = la note n'en dit rien. Extrait du texte de `note` uniquement ; la fiche auto applique une liste de classes écrite en dur (BDD!H40) qui diffère : voir design.md §12, points ouverts. |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `classe`

CLASSE : une ligne par onglet de classe (41 : les 39 du classeur V7, le Boxeur et le Porte-étendard de la migration 0119, décision R238 (1))

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK, → page.id | = id de la page (entité typée qui a SA page) |
| `nom` | TEXT | oui | unique | nom de l'onglet = nom dans le Sommaire (« Cuirassé », « Orios ») = titre de la page. Les 13 classes « Hybride Animal » portent le nom de leur race, sans suffixe (migration 0009). |
| `nom_cle` | TEXT | oui | unique | normalize(nom) : 'cuirasse', 'mage-bleu' ; sert aux jointures par nom avec les autres domaines |
| `categorie_id` | TEXT | oui | → categorie_classe.id | colonne du Sommaire où la classe est listée |
| `ordre` | INTEGER | oui | unique | rang dans le Sommaire : catégories de gauche à droite, puis de haut en bas |
| `sante_depart` | INTEGER | oui |  |  |
| `chakra_depart` | INTEGER | oui |  |  |
| `barriere_depart` | INTEGER | oui |  |  |
| `arme_depart` | TEXT | non |  | « Arme de départ » : G7 (« Arme en acier selon la maîtrise ») |
| `armure_depart` | TEXT | non |  | « Armure de départ » : G11 |
| `chose_a_savoir` | TEXT | non |  | bloc « CHOSE A SAVOIR » (colonne Z) : note libre de règle ; NULL = bloc absent OU intitulé sans texte (Bimane) |
| `description_titre` | TEXT | non |  | titre du texte de présentation de la classe (AM1) : « Description Guerrier » |
| `description` | TEXT | non |  | texte de présentation (AM2). NULL : Anansi, Goleois (titre sans texte), Grenadier (pas de zone de description) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | onglet + zones lues (départ, à savoir, description) + cellule du Sommaire |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `magie_innee_id` | TEXT | non | → magie.id, unique | magie innée qui RÉSERVE la classe : sans elle on ne prend pas la classe (elle ne l'impose plus, décision R238 (5), migration 0119). Archimage : Potentiel Illimité (« CHOSE A SAVOIR » de son onglet, décision R23, migration 0015) ; NULL pour les autres classes. Contrôlé par v_personnage_controle (classe_reservee) |
| `magie_innee_exclue_id` | TEXT | non | → magie.id | magie innée qui FERME la classe, à tous les rangs. Mage Bleu : Potentiel Illimité (« CHOSE A SAVOIR » de son onglet : « Un potentiel illimité ne peut pas avoir cette classe. », décision R25, migration 0020) ; NULL pour les autres. Contrôlé par v_personnage_controle (classe_exclue) |

### `specialite`

SPÉCIALITÉ : deux par classe, choisies au niveau de classe 10 Onglet normal : bannières en majuscules de la ligne 17 (A17 = rang 1, X17 = rang 2) ; description = titre + texte dans la zone AM. Archimage (pas de bannières) : les deux cartouches « Lvl 10 » J18 (Élémentaliste) et U18 (Occultiste), que la fiche auto lit comme spécialités (BDD!I2, I3 : Archimage!L18, W18) ; pas de description.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `classe_id` | TEXT | oui | → classe.id |  |
| `rang` | INTEGER | oui |  | 1 = bannière de gauche (A17), 2 = bannière de droite (X17) |
| `nom` | TEXT | oui |  | telle qu'écrite dans la bannière (« ÉPÉISTE », « MAÎTRE D'ARME ») ; Archimage : nom du cartouche |
| `nom_cle` | TEXT | oui |  | normalize(nom) |
| `description_titre` | TEXT | non |  | « Description Épéiste » |
| `description` | TEXT | non |  | NULL : titre sans texte (Tueur, Archer/Grand Archer, Mage Bleu, Anansi, Goleois) ou pas de zone |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `capacite`

CAPACITÉ (aptitude) : une ligne par page `capacites/<slug>` (694 depuis la migration 0119, 660 avant). Une aptitude du classeur = cellule « Lvl N » + nom + bloc d'effet + cellule de type. Les choix « l'un OU l'autre » ne sont pas un attribut : ils se lisent dans la mise en page (view v_capacite_exclusive) : nature = 'classe' : colonne P de l'onglet (Lvl 1, Lvl 5, Lvl 20) ; specialite_id NULL ; reçue sans choix. nature = 'specialite' : le cartouche « Lvl 10 » qui porte le nom de la spécialité ; les DEUX cartouches sont sur la même ligne et s'excluent. nature = 'choix' : les colonnes d'aptitudes (Lvl 10, 15, 20). Onglet normal : deux colonnes sous chaque bannière (specialite_id renseignée), côte à côte sur la même ligne : l'une OU l'autre. Archimage : groupes de 2 ou 3 colonnes sans spécialité (specialite_id NULL), y compris les deux cartouches « Lvl 10 » (Élémentaliste, Occultiste : règle du site, capacites.mjs ; la fiche V15.2.2 les lit comme des spécialités, d'où les deux lignes `specialite` de l'Archimage, sans capacité rattachée). ligne = ligne de la cellule « Lvl N » dans l'onglet (ordre de haut en bas) ; rang = position de gauche à droite sur la ligne, parmi les capacités du même groupe (même specialite_id ; NULL = sans spécialité). « Niveau de classe >= N » est la lecture de la fiche, le classeur ne l'écrit pas. Cinq capacités sont écrites mot pour mot dans deux classes (Contre-attaque, Rage, Gigantisme, Glissade, Sang contrôlé) : deux lignes, deux pages.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK, → page.id | 'capacites/anansi-anti-corps' |
| `classe_id` | TEXT | oui | → classe.id |  |
| `specialite_id` | TEXT | non | → specialite.id |  |
| `niveau` | INTEGER | oui |  | N de « Lvl N » |
| `nature` | TEXT | oui |  |  |
| `ligne` | INTEGER | oui |  |  |
| `rang` | INTEGER | oui |  |  |
| `nom` | TEXT | oui |  | tel qu'écrit : « Contact », « Puni-moi ... », « ... plus fort ! » |
| `nom_cle` | TEXT | oui |  | normalize(nom) ; NON unique (noms portés par des effets différents) ; '' si aucun caractère ASCII |
| `type` | TEXT | non |  |  |
| `type_brut` | TEXT | non |  | cellule de type telle qu'écrite : « Actif (2 fois/combat) », « Réaction (1/combat) » |
| `limite_nombre` | INTEGER | non |  | N de « (N fois/période) » ou « (N/période) » ; NULL pour toute autre forme |
| `limite_periode` | TEXT | non |  | période de cette limite, minuscules (« combat », « 24h », « jour », « tour »…) ; NULL avec limite_nombre |
| `effet` | TEXT | non |  | bloc d'effet, texte libre (retours à la ligne et listes « - » conservés) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | plage de l'aptitude dans l'onglet : « Classe Maverick V7 › Guerrier › P4:U9 » |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `objet_depart`

OBJETS DE DÉPART Glossaire « OBJETS DES INVENTAIRES DE DEPART » (Sommaire!A21, une grande cellule : un objet par paragraphe, « nom : description »). Rangé aussi dans la page ressources/objets-de-depart-des-classes (dont les objets sont les sous-entités).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui |  | « P fiole rouge », « KDR Arme », « Corde (5-10m) » |
| `nom_cle` | TEXT | oui | unique | normalize(nom) |
| `description` | TEXT | oui |  |  |
| `ordre` | INTEGER | oui | unique | rang dans la cellule du glossaire |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `classe_objet_depart`

Inventaire de départ : une ligne par objet de la cellule « Inventaire de départ » (G3), dans l'ordre. Le texte de chaque objet est conservé tel qu'écrit (« P fiole rouge », « corde (5m) », « Bandage (x3) ») : les noms ne sont pas normalisés dans le classeur. « A OU B » (« KDR Arme OU carquois N ») est écrit par la source : une ligne par option (option 1, 2). objet_depart_id n'est renseigné que si le texte de l'option, sans un éventuel suffixe « (xN) », est le nom d'un objet du glossaire (casse, accents et tirets ignorés) ; sinon NULL (« corde (5m) » : le glossaire dit « Corde (5-10m) »). Ces lignes sont la source : le texte de la cellule se rend par la vue v_classe_depart (migration 0168).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK | identité stable d'un objet de départ (migration 0168, R376) : l'édition du texte de la classe le garde quand l'objet ne change pas |
| `classe_id` | TEXT | oui | → classe.id |  |
| `rang` | INTEGER | oui |  | position dans la liste de la cellule (1 à 5) |
| `option` | INTEGER | oui |  | 1 sauf pour « A OU B » (A = 1, B = 2) |
| `texte` | TEXT | oui |  |  |
| `objet_depart_id` | TEXT | non | → objet_depart.id |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `classe_maitrise_armure`

MAÎTRISES DE DÉPART : cellules « Maîtrise Arme » (A7:F9) et « Maîtrise Armures » (A11:F13) de l'onglet de la classe. Chaque ligne de la liste à tirets est une ligne de ces deux tables (la cellule se rend par la vue v_classe_depart, migration 0168). Règle d'or : une colonne typée n'est remplie que pour une forme SANS AMBIGUÏTÉ (même analyseur à l'import et dans db:check : tools/db/classes_maitrise.py) ; une ligne qui ne ressemble à aucune forme reconnue garde son texte (`brut`) et le reste est NULL. Aucun ordre « Légère < Intermédiaire < Lourde » n'est écrit ici : seules les bornes écrites sont stockées (« Légère à Lourde »). `arme_depart`, `armure_depart` (« Arme en acier selon la maîtrise », « Armure de Peau, Bocle cuir ») restent du texte : ce sont des phrases de règle qui dépendent d'autres cellules, pas des listes (design.md §12).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `classe_id` | TEXT | oui | PK 1, → classe.id |  |
| `rang` | INTEGER | oui | PK 2 | position dans la liste (1 = première ligne) |
| `brut` | TEXT | oui |  | la ligne sans son tiret de liste : « Légère à Intermédiaire », « Bouclier classe 1 à 5 » |
| `objet` | TEXT | non |  | NULL = forme non reconnue (« Aucun », « Comment ça une armure ? ») |
| `poids_min` | TEXT | non |  | armure : bornes écrites ; « Légère » seul = min et max |
| `poids_max` | TEXT | non |  |  |
| `classe_min` | INTEGER | non |  | bouclier : « Bouclier classe 1 à 3 » ; « Bouclier de classe 1 » = 1 à 1 |
| `classe_max` | INTEGER | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Classe Maverick V7 › Guerrier › A11:F13 » |

### `classe_maitrise_arme`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `classe_id` | TEXT | oui | PK 1, → classe.id |  |
| `rang` | INTEGER | oui | PK 2 | position dans la liste (1 = première ligne) |
| `brut` | TEXT | oui |  | la ligne sans son tiret de liste : « 1 maîtrise Épée », « 1 maîtrise au choix (sauf Épée) » |
| `forme` | TEXT | non |  |  |
| `nombre` | INTEGER | non |  | N de « N maîtrise(s) » |
| `arme` | TEXT | non |  | forme nommee : l'arme telle qu'écrite (« Épée », « Hast », « Arme Jet ») ; NULL sinon |
| `arme_famille_id` | TEXT | non | → arme_famille.id | forme nommee : la famille d'armes que l'écriture désigne (« Hast » : lance-arme-dhast), jamais ARME DE MONSTRES (R45) ; NULL sinon |
| `categorie` | TEXT | non |  | forme au_choix : « arme contact au choix », « arme à distance au choix » ; les familles de chaque catégorie : arme_famille.categorie (décision R127) |
| `sauf` | TEXT | non |  | forme au_choix : « (sauf épée) » -> « épée » (tel qu'écrit) |
| `sauf_arme_famille_id` | TEXT | non | → arme_famille.id | forme au_choix : la famille que désigne le « sauf » ; NULL sans « sauf » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Classe Maverick V7 › Guerrier › A7:F9 » |

### `maitrise_arme_part`

SOURCES DE MAÎTRISE D'ARME (décisions R148 à R151, migration 0076) : ce que donne chaque ligne de classe_maitrise_arme et chaque don (capacite.effet), en parts, telles que les lit client/src/lib/maitrise-arme.mjs (lireLigneDeClasse, lireDon), que test/maitrise-arme-sources.test.mjs rejoue sur toute la base (un changement du lecteur ou d'un texte demande de réécrire ces lignes). Rien n'est déduit : seul ce que le texte écrit compte, jamais le nom du don ni celui de la classe ; une source qui ne donne aucun point de maîtrise d'arme n'a pas de ligne. Une fiche enregistre le choix d'une famille par point à choisir (personnage_maitrise_choix, sous la source : don ou ligne de classe) ; les points de chaque famille se calculent (v_personnage_maitrise_arme). Tables de règles tirées des textes, sans provenance (`origine`, `source_ref` : retirées à la 1.0) ; une source supprimée emporte ses parts. Depuis la migration 0167 (chantier 9, constat C4) : une part a un `id` entier, sa source se lit par ses deux parents exclusifs (`capacite_id`, ou `classe_id` + `classe_rang`), jamais par un texte qui les redit ; la liste des familles proposées à une part à choisir se calcule (v_maitrise_arme_part_famille) d'après `choix_base` et `choix_sauf_arme_famille_id`, et n'est plus stockée. genre 'imposee' : `points` sur une famille fixe (`arme_famille_id`), sans choix (« 1 maîtrise Épée », « +2 points de maîtrise Arcs » ; R151 : chaque nom d'une ligne nommée désigne sa famille, comme les « sauf » de R138) ; genre 'choix' : `points` choix d'un point, chacun parmi les options de la part (v_maitrise_arme_part_famille) ; au plus `limite_famille` points de la part sur une même famille quand la source l'écrit (Maître d'arme 2, Combattant libre 3, lignes Bimane, Frappeur, Mercenaire 1 ; « catégorie » = famille, la limite ne compte que les points de cette source : R150) ; NULL = rien d'écrit, répartition libre (R150) ; genre 'suit' : `points` (signés : le −1 de l'Épéiste) sur la famille choisie pour la ligne `au_choix` de la classe du don (« avec l'arme déterminée avant », « de l'autre arme choisie » : R151), sans choix ; `sauf_arme_famille_id` : la famille pour laquelle la part ne retire rien quand c'est elle qui est choisie (« -1 point de maîtrise de l'autre arme (sauf si c'est dague) » : R346 (6), migration 0140). `rang` est le rang de la part dans le texte de sa source (1 = la première) ; une source a au plus une part 'choix' (test/maitrise-arme.test.mjs).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK | clé de la part (migration 0167) ; la source d'une fiche n'en dépend pas (voir personnage_maitrise_choix) |
| `rang` | INTEGER | oui |  | rang de la part dans le texte de la source |
| `capacite_id` | TEXT | non | → capacite.id | la source est un don ; NULL pour une ligne de classe |
| `classe_id` | TEXT | non | → classe_maitrise_arme.classe_id | la source est une ligne de classe_maitrise_arme (classe_id, classe_rang) ; NULL pour un don |
| `classe_rang` | INTEGER | non | → classe_maitrise_arme.rang |  |
| `genre` | TEXT | oui |  |  |
| `points` | INTEGER | oui |  | points de la part, signés (le −1 de l'Épéiste, R151) ; toujours > 0 pour une part à choisir |
| `arme_famille_id` | TEXT | non | → arme_famille.id | la famille imposée ('imposee' seulement ; jamais ARME DE MONSTRES, R45 : test) |
| `limite_famille` | INTEGER | non |  | 'choix' : au plus N points de la part sur une même famille, quand la source l'écrit (R150) |
| `sauf_arme_famille_id` | TEXT | non | → arme_famille.id |  |
| `choix_base` | TEXT | non |  |  |
| `choix_sauf_arme_famille_id` | TEXT | non | → arme_famille.id | 'choix' : la famille retirée de la base (« (sauf épée) », R138) ; jamais avec `liste` |

### `maitrise_arme_part_liste`

La liste que d'une part `choix_base = 'liste'` écrit (R148 à R151 : « 2 maîtrises à répartir entre Masse, Pugilat, Bâton combat » du Frappeur) ; les autres parts n'ont aucune ligne ici : leurs familles se calculent d'après leur base (v_maitrise_arme_part_famille). Jamais ARME DE MONSTRES (R45 : test).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `part_id` | INTEGER | oui | PK 1, → maitrise_arme_part.id |  |
| `arme_famille_id` | TEXT | oui | PK 2, → arme_famille.id |  |

### `capacite_nm_gagne`

NM de sorts gagnés qu'écrit un don (décision R154, migration 0076) : le N de « Gagne N niveaux de maîtrise (NM) » (lib/maitrise-arme.mjs#nmGagnesDuDon, rejoué sur toute la base par test/maitrise-arme-sources.test.mjs ; l'Ocultomancien « Maîtrise », 4, seul à l'écrire). Un don acquis (v_personnage_don_acquis) les ajoute aux NM gagnés par les niveaux : règle sorts_nm_total de v_personnage_controle (sort_nm_max ne les lit pas).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_id` | TEXT | oui | PK, → capacite.id |  |
| `nm` | INTEGER | oui |  |  |

### `classe_annexe_entree`

TABLEAU LIBRE D'UN ONGLET Tableau sans titre sous les aptitudes de Mage Bleu (A58:AR127, 14 lignes de 5 rangées : libellé en A, texte en G). Chaque libellé est un nom de magie en majuscules (SANG, ESPACE/TEMPS, NÉCROMANCIE…) et chaque texte une ou plusieurs lignes « (Passif) Nom. Effet. ». Le classeur ne donne pas de titre à ce tableau : rien n'est déduit de son rôle. Depuis la migration 0153 (relecture du 2026-12-14, constat C7), le tableau n'a plus de table propre : une ligne est une magie de la classe (classe_annexe_entree.magie_id), son libellé le nom de la magie en majuscules, son texte les entrées de cette magie jointes par un saut de ligne (type_brut || ' ' || nom || '. ' || effet, dans l'ordre de `rang`), et les lignes se rangent dans l'ordre des magies (magie.ordre) : les 14 lignes de Mage Bleu se retrouvaient ainsi à l'identique. Les entrées du tableau libre, une par ligne « (Type) Nom. Effet » du texte d'une ligne du tableau (décision R181, migration 0088 : « Il devra choisir l'un dons disponible en bas de la fiche de la classe du mage bleu, limité sa magie innée (sauf mention contraire) pour le don "secondaire". »). Mage Bleu : 54 entrées, 3 ou 4 par magie (Arcane et Espace/Temps en ont 3). Découpage sans rien réécrire : la ligne de la source est exactement type_brut || ' ' || nom || '. ' || effet (test/db-r181-dons-variables.test.mjs). Le texte parle de « cette créature » : il est cité tel quel. La magie d'une entrée est celle de sa ligne du tableau (migration 0153 : clé étrangère directe, comme la classe). R67 laisse ce tableau à part des capacités de monstre communes. id = '<classe_id>#entree:<libelle_cle de la ligne>:<normalize(nom) à la création>' (« classes/mage-bleu#entree:sang:temeraire »), figé : un nom corrigé garde son id. Les choix des fiches : personnage_don_obtenu.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `classe_id` | TEXT | oui | → classe.id |  |
| `magie_id` | TEXT | oui | → magie.id | la magie de la ligne du tableau |
| `rang` | INTEGER | oui |  | position de l'entrée dans le texte de la ligne, de haut en bas |
| `nom` | TEXT | oui |  | tel qu'écrit, entre la parenthèse et le premier « . » : « Attrape-moi ! », « 25h » |
| `nom_cle` | TEXT | oui |  | normalize(nom) |
| `type` | TEXT | oui |  | premier mot de type_brut, sans accent ni casse (comme capacite.type) |
| `type_brut` | TEXT | oui |  | l'en-tête tel qu'écrit, parenthèses comprises : « (Actif 2 fois/combat) », « (Passif] » (Terre) |
| `limite_brute` | TEXT | non |  | la limite de l'en-tête, telle qu'écrite : « 2 fois/combat », « 1 fois/tour » ; NULL sans limite |
| `limite_nombre` | INTEGER | non |  | N de « N fois/période » (comme capacite.limite_nombre) ; NULL pour toute autre forme |
| `limite_periode` | TEXT | non |  | période de cette limite, telle qu'écrite (« combat », « tour ») ; NULL avec limite_nombre |
| `effet` | TEXT | oui |  | le reste de la ligne, tel qu'écrit (« cette créature »…) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | la plage de la ligne du tableau |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `capacite_variable`

La liste d'un don « Variable » (capacite.type = 'variable' ; décision R181, migration 0088) : le don obtient une entrée du tableau libre de sa classe (classe_annexe_entree), sur la ligne de la magie que son texte vise. `magie` : 'innee' (« lié à sa magie innée » : Mimétisme, Mime, Principale, Ultime raison) ou 'acquise' (« lié à sa magie acquise » : Secondaire, la « mention contraire » de R181 ; sans magie acquise, il ne se choisit pas : règle don_obtenu_sans_magie_acquise de v_personnage_controle). Écrite par la migration d'après le texte du don, relu par test/db-r181-dons-variables.test.mjs. Le site de dev l'écrit, noté au journal : à la création d'un don « Variable » (réponse du propriétaire « Demander la magie » : la magie est exigée, serveur/edition.mjs#magieDuDonVariable) et au changement de type (« Demander ou retirer » : passer à « Variable » demande la magie, quitter « Variable » retire la ligne, serveur/edition.mjs#suivreLaMagieDuDon). Quand un don quitte « Variable » ou que sa magie visée change (innée ↔ acquise), l'entrée qu'il a obtenue est retirée des fiches (personnage_don_obtenu), avec une note datée, comme pour un don supprimé (R42 ; décision R192 (3) : serveur/fiches-retraits.mjs#retirerLesChoixDesDonsChanges).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_id` | TEXT | oui | PK, → capacite.id |  |
| `magie` | TEXT | oui |  |  |

### `capacite_npm_plafond`

Plafond de NPM qu'un don acquis relève (décision R188, migration 0097) : « Semi-complet » de l'Archimage, 4 (« Permet d'utiliser les sorts de lvl 4 de puissance. »). N'a d'effet que si la magie innée du personnage a un plafond (magie.npm_plafond) : plafond effectif = max(plafond de la magie innée, plafonds des dons acquis, v_personnage_don_acquis) ; il relève le plafond sans ouvrir un NPM que le niveau n'ouvre pas (R188 (1) : min avec la puissance magique du niveau, R16). Règle sort_puissance de v_personnage_controle ; lib/fiche-regles.mjs, `classes[].dons[].npm_plafond`. Écrite par la migration, jamais relue du texte du don ; le site de dev ne l'écrit pas, mais un don supprimé sur le site retire sa ligne, notée au journal (serveur/edition.mjs#retirerDon, qui appelle serveur/edition.mjs#retirerLesReglesDuDon).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_id` | TEXT | oui | PK, → capacite.id |  |
| `npm` | INTEGER | oui |  |  |

### `capacite_condition_emplacements`

Dons acquis qui comptent comme une condition de plus dans le nombre d'emplacements de sorts, exactement comme une magie acquise (décision R189, migration 0097) : « Grimoire » de l'Archimage (« Permet de débloquer les emplacements de sorts de magie acquise. »). R189 est ABROGÉE (R345 (6)) : Grimoire a disparu avec l'Omnittant, qui remplace l'Archimage, et la table n'a plus de ligne (R236 (5) se lit sans lui) ; la structure reste. Il ne donnait pas de seconde magie (R176) : ni Mode Hyper, ni Symbiose, ni palier NPM 5 réservé aux personnages sans magie acquise. Lu par le moteur seulement (lib/fiche-regles.mjs, `classes[].dons[].condition_emplacements` ; lib/fiche-moteur.mjs#emplacementsDeSorts) : aucune règle de v_personnage_controle (aucun contrôle ne compte les emplacements). Écrite par la migration, jamais relue du texte du don ; le site de dev ne l'écrit pas, mais un don supprimé sur le site retire sa ligne, notée au journal (serveur/edition.mjs#retirerDon, qui appelle serveur/edition.mjs#retirerLesReglesDuDon).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_id` | TEXT | oui | PK, → capacite.id |  |

### `don_bonus`

Bonus chiffrés d'un don, comptés par la fiche (décision R502, migration 0198 ; demande du propriétaire : « Il faudra repenser la table des dons pour inclure ce type de bonus. ») : ce que le don donne tout le temps et que la fiche additionne (l'AM de base du Moine, la santé du Lutteur, l'initiative du Myrmidon…), rangé comme une donnée du don et jamais relu de son texte. Un bonus de situation (« contre les non-morts ») n'a pas de ligne : le texte du don le mentionne (R128) ; ni un don de classe ou une entrée qui n'est pas un passif. Posé sur un don de race, il remplace ce que l'ethnie porte déjà (ethnie.bonus_ap…). Écrits et modifiés sur le site de dev, avec le don ; lus par lib/fiche-regles.mjs (`bonus` d'un don), comptés par lib/fiche-moteur.mjs#bonusDesDons ; le vocabulaire et ses noms : lib/don-bonus.mjs#CIBLES_DES_BONUS. Un bonus appartient à un seul don : un don de classe (`capacite_id`), une entrée du tableau annexe d'une classe (`entree_id`, les dons « Variable » du Mage Bleu, R181) ou un don de race (`race_don_id`). cible : armure_ap, armure_am (de base), sante, chakra, barriere, initiative, vitesse_sol, vitesse_nage ; portee_armes et degats_armes : les armes de la famille `arme_famille_id` (une ligne par famille quand le don en cite plusieurs) ou du genre `arme_genre`, ou toutes sans eux ; symbiose_am : l'armure magique que donne la posture Symbiose (R100), multipliée par `valeur` ; degats_sorts (les sorts d'attaque, R102, R500), portee_sorts, degats_subis et degats_magiques_subis (dégâts reçus, montant fixe retiré à la toute fin du calcul, R508) ; arme_genre (R507) : contact, distance (catégorie de la famille), legeres (une compétence de l'arme est l'Arme Légère), elementaires, choisie (la famille que le joueur choisit sur sa fiche pour ce don : personnage_don_choix) ; jamais avec `arme_famille_id` ; posture_id : le bonus ne joue que dans cette posture ; mesure (R509) : « tous les N » compte N % de santé perdue ou N points de chakra du moment au lieu de N niveaux ; zone (R510) : l'endroit du corps protégé (armure_ap, armure_am), `choisie` = choisi sur la fiche ; type_degats_id : degats_subis contre ce seul type ; ce qui dépend du moment (posture, mesure, santé, chakra) ne vise jamais santé, chakra, barrière ni Symbiose ; valeur : signée (« perd -2 mouvement sur l'eau ») ; avec `pas` et `niveaux`, elle augmente de `pas` tous les `niveaux` niveaux, à l'inférieur (R110) : valeur + pas × ⌊N ÷ niveaux⌋, N le niveau de la classe du don, ou le niveau global pour un don de race (avec `mesure`, N la santé perdue en % ou le chakra du moment) ; condition : sans_armure, avec_armure, deux_armes, sante_sous_moitie, chakra_sur_moitie, premier_coup_du_tour (dégâts reçus seulement) ; NULL = toujours.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK |  |
| `capacite_id` | TEXT | non | → capacite.id |  |
| `entree_id` | TEXT | non | → classe_annexe_entree.id |  |
| `race_don_id` | TEXT | non | → race_don.id |  |
| `cible` | TEXT | oui |  |  |
| `arme_famille_id` | TEXT | non | → arme_famille.id | portee_armes, degats_armes : la seule famille visée ; NULL avec arme_genre NULL = toutes les armes |
| `valeur` | INTEGER | oui |  |  |
| `pas` | INTEGER | non |  | NULL : le bonus ne change pas avec le niveau ni la mesure |
| `niveaux` | INTEGER | non |  |  |
| `condition` | TEXT | non |  |  |
| `arme_genre` | TEXT | non |  |  |
| `posture_id` | TEXT | non | → posture.id | le bonus ne joue que dans cette posture ; NULL = toutes |
| `mesure` | TEXT | non |  | ce que « tous les N » (niveaux) compte ; NULL = le niveau |
| `zone` | TEXT | non |  | armure_ap, armure_am : NULL = partout |
| `type_degats_id` | TEXT | non | → type_degats.id | degats_subis : le seul type visé ; NULL = tous les coups |

## 7. RACES, ETHNIES, ACCESSIBILITÉS (famille « races »)

### `race`

RACE : une ligne par race (29 : les 27 des cinq onglets du classeur, plus Fongoïde et Gémidien, races pures de la mise à jour de Décembre, décision R239, migration 0120 ; le guide dit « 23 disponibles », voir design.md §12). Une seule ligne porte tout ce que la fiche V15.2.2 (onglet « Race ») et l'onglet de la race du classeur « Les races » disent de la race : décision R13, l'onglet est la SOURCE, la fiche un dérivé fait à la main ; la migration 0163 a fondu l'ancienne race_onglet dans race (relecture du 2026-12-14, constat C1) et retiré les copies de la fiche (sante, vitesse_terre, don_base_brut/nom/type/effets).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK, → page.id | = id de la page 'races/<slug>' |
| `nom` | TEXT | oui | unique | « Race » col. A, identique dans les 5 onglets, l'index et le titre de la page : 'Elfe noir', « Drassah'thac » |
| `ordre` | INTEGER | oui | unique | rang dans l'onglet « Race » (1 = Humain) : c'est l'ordre d'affichage de la fiche ; Fongoïde 13 et Gémidien 14, à la fin des races pures, les suivantes décalées de 2 (migration 0120) |
| `presentation` | TEXT | non |  | phrase de présentation du classeur « Les races » (première feuille, col. B) ; NULL si absente |
| `sante_depart` | INTEGER | oui |  | « Santé de départ » : PV de départ apportés par la race |
| `chakra_depart` | INTEGER | oui |  | « Chakra de départ » |
| `barriere_bonus` | INTEGER | oui |  | « Barrière bonus » (s'ajoute à la moitié du chakra : règle de la fiche, hors de cette table) |
| `vitesse_sol` | INTEGER | oui |  | « Vitesse Sol/Nage » : première valeur (unité non écrite dans la cellule) |
| `vitesse_nage` | INTEGER | oui |  | « Vitesse Sol/Nage » : seconde valeur ; 0 pour Olwman et Rokh (leur « Divers » dit « ne peut pas nager ») |
| `ap` | INTEGER | non |  | « AP » : armure physique naturelle de la race (0 partout sauf Namazu) |
| `am` | INTEGER | non |  | « AM » : armure magique naturelle de la race (0 partout) |
| `divers` | TEXT | non |  | « Divers » (col. G) : texte libre d'information, jamais lu par une formule de la fiche. 13 races. Non typé : « Peut voler » et « Ne peut pas voler » y cohabitent, aucune recherche par LIKE n'est fiable. |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Fiche auto V15.2.2 › Race › A3:W3 ; Les races › première feuille › A2:B2 » |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `mono_magie` | INTEGER | oui |  | 1 = « Une seule magie autorisé » (inconvénients de l'onglet de la race) : pas de magie acquise, quelle que soit l'innée (décision R28 du propriétaire : la Lamia ; migration 0022) |
| `rang_liste` | INTEGER | non |  | ordre du menu latéral des races, de la liste /races/ et du tableau des magies innées en bas de /races/ (migration 0092 ; réponse du propriétaire) ; distinct de `ordre`. La fiche et /magies/ gardent l'ordre du code (client/src/lib/race-kinds.mjs#ORDRE_DES_RACES). NULL : pas encore rangée, en fin de liste, par nom. Pas UNIQUE : un réordonnancement renumérote plusieurs races dans un même lot (à égalité, le nom). Valeur d'import : celle de ORDRE_DES_RACES, pures puis hybrides, de 1 à 27 ; la migration 0120 range Fongoïde (14) et Gémidien (15) à la fin des pures et décale les hybrides de 2 (1 à 29). |
| `onglet` | TEXT | oui | unique | nom de l'onglet : « Elfe Noir », « Namazus » |
| `description_generale` | TEXT | oui |  | description générale (A4) |
| `histoire` | TEXT | oui |  | « HISTOIRE » (AK3) |
| `description` | TEXT | non |  | « DESCRIPTION » (AK30) : physique et culture, un bloc pour toute la race |
| `avantages` | TEXT | oui |  | « Avantage(s) » |
| `inconvenients` | TEXT | oui |  | « Inconvénient(s) » |
| `don_base` | TEXT | oui |  | « Don B (Base) » : le texte de l'onglet, seul écrit du don de base (R13) |
| `dons_rubrique` | TEXT | non |  | 1re colonne : ce qui distingue l'ethnie |
| `dons_rubrique_nom` | TEXT | non |  | colonne du nom du don (« Nom ») ; NULL si absente |
| `dons_rubrique_don` | TEXT | non |  | colonne du don (« Don ») |
| `dons_tableau_titre` | TEXT | non |  | nom écrit sur le tableau en panneaux (Drakos : « Écaille draconique ») |
| `nom_masculin` | TEXT | non |  | nom d'un membre masculin de la race |
| `nom_feminin` | TEXT | non |  | nom d'un membre féminin (« Farfadette ») |
| `nom_pluriel` | TEXT | non |  | nom au pluriel |
| `note_noms` | TEXT | non |  | précision sur ces noms (différence seulement à l'écrit…) |
| `esperance_de_vie` | TEXT | non |  | texte court, un nombre compris : jamais typé |
| `culture_reference` | TEXT | non |  | culture du monde réel prise pour référence |
| `informations` | TEXT | non |  | texte libre, blocs Markdown comme `description` |

### `race_restriction_carac`

RACE_RESTRICTION_CARAC : restrictions de caractéristique d'une race (onglet « Race », 6 paires de colonnes « < ou > » / « Restrictions <caractéristique> »). Une ligne par restriction RENSEIGNÉE : 17 lignes pour 13 races (les 14 autres races n'ont rien : pas de ligne, donc aucune restriction). Remplace 12 colonnes presque toujours vides.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | oui | PK 1, → race.id |  |
| `caracteristique_id` | TEXT | oui | PK 2, → caracteristique.id |  |
| `operateur` | TEXT | oui |  | cellule « < ou > » : les trois textes de la source |
| `valeur` | INTEGER | oui |  | cellule « Restrictions <caractéristique> » (4.0 -> 4) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Fiche auto V15.2.2 › Race › J3:K3 » |

### `race_mensuration`

RACE_MENSURATION : tailles et poids d'une race (encart « Informations générales », migration 0202, demande du propriétaire). Une ligne par race et par public : 'commun' (valeur sans distinction de sexe), 'F' ou 'M' (mêmes codes que personnage.sexe). Seules les valeurs écrites sont posées : pas de ligne vide, chaque borne est facultative. Une ligne 'commun' et des lignes par sexe peuvent coexister (taille commune, poids par sexe).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | oui | PK 1, → race.id |  |
| `sexe` | TEXT | oui | PK 2 |  |
| `taille_min_cm` | INTEGER | non |  | tailles en centimètres entiers (1m85 = 185) |
| `taille_moy_cm` | INTEGER | non |  |  |
| `taille_max_cm` | INTEGER | non |  |  |
| `poids_min_kg` | INTEGER | non |  | poids en kilogrammes entiers |
| `poids_moy_kg` | INTEGER | non |  |  |
| `poids_max_kg` | INTEGER | non |  |  |

### `ethnie`

ETHNIE : une ligne par ligne de l'onglet « Bonus Race » (96) : sous-race, origine ou variété d'une race ; plus les ethnies uniques « Fongoïde » et « Gémidien » (décision R239 (3), migration 0120 : sans don d'ethnie, descriptif NULL, race_brut = le nom de la race) (« Elfe Noir Charbon », « Drakos Rouge », « Mort-Vivant Eau », « Orios de Terre »…). La clé de la source est le nom (col. B).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<race.id>#ethnie:<slug>' |
| `race_id` | TEXT | oui | → race.id | race de rattachement, déduite de la col. A (« Race ») après rapprochement des noms |
| `slug` | TEXT | oui |  |  |
| `nom` | TEXT | oui | unique | col. B (sans en-tête dans la source) : valeur que le joueur choisit dans la fiche |
| `ordre` | INTEGER | oui | unique | rang de la ligne dans l'onglet (ligne 2 = 1) ; ordre d'affichage |
| `libelle` | TEXT | non |  | col. C « Nom », telle qu'écrite ('Adaptation humaine', 'Sang corrompu', 'Terre ' avec son espace final) ; NULL pour Elfe Doré, Majin, Hujin, Lamia (cellule vide). Pour 14 races c'est le nom de la magie innée liée. |
| `magie_id` | TEXT | non | → magie.id | magie dont le nom est `libelle` (comparaison sans casse, sans accent, sans espace parasite) ; NULL sinon. La fiche s'en sert pour imposer l'ethnie par la magie innée choisie (BDD!X2). |
| `descriptif` | TEXT | non |  | col. D « Descriptif », texte multiligne tel qu'écrit (puces « - » comprises) ; seule description de l'effet, POUR LES ETHNIES SANS DON (Drakos, Mort-vivant, Fongoïde, Gémidien). Migration 0166 (décision R375) : NULL quand un `race_don` vise l'ethnie, dont `texte` fait foi ; quatre déclencheurs refusent d'écrire les deux ('ethnie_descriptif_deja_dans_le_don'). Lecture des deux cas : v_ethnie_descriptif |
| `race_brut` | TEXT | oui |  | col. A « Race » telle qu'écrite : 'Felfle' (coquille), 'Satyre ' (espace final), 'Elfe Forestier' (casse). Conservée pour que les anomalies de la source restent visibles (voir design.md §12, points ouverts). |
| `bonus_pv` | INTEGER | non |  |  |
| `bonus_chakra` | INTEGER | non |  |  |
| `bonus_barriere` | INTEGER | non |  |  |
| `bonus_ap` | INTEGER | non |  |  |
| `bonus_am` | INTEGER | non |  |  |
| `bonus_vitesse` | INTEGER | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Fiche auto V15.2.2 › Bonus Race › A6:N6 » |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `ethnie_resistance`

Résistances d'une ethnie (col. E/F = résistance 1, G/H = résistance 2 : un nom et une valeur). Le nom est soit une magie (« Sang », « Espace/Temps »), soit une altération d'état (« Brûlure », « Surcharge magique », « Pétrification ») : la clé étrangère renseignée le dit (l'une des deux, jamais les deux ; `cible_type` est retiré, migration 0150, C10). `valeur` est le nombre de crans écrit dans la cellule (+1 = un cran de résistance, -1 = un cran de vulnérabilité : les Mort-Vivant ont +1 à une magie et -1 à la magie opposée). 78 lignes : 65 ethnies ont au moins une résistance, dont 13 en ont deux (12 Mort-Vivant et Drassah'thac Nord). Drakos Orange (« résistance à l'altération choisie parmi toutes ») et Anansi d'Arcane (« sur une magie aléatoire ») n'ont rien de codé : pas de ligne, le choix reste dans le descriptif. La résistance que le joueur d'un Drakos orange choisit (décision R124 : une de celles des autres lignes du tableau « Écaille draconique ») est gardée dans sa fiche : personnage_resistance_choix (section 13, migration 0069).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ethnie_id` | TEXT | oui | PK 1, → ethnie.id |  |
| `rang` | INTEGER | oui | PK 2 | 1 = colonnes E/F, 2 = colonnes G/H |
| `cible_magie_id` | TEXT | non | → magie.id |  |
| `cible_etat_id` | TEXT | non | → etat.id | rapprochement explicite fait par l'importeur : « Pétrification » = l'état « Pétrifié » |
| `cible_brut` | TEXT | non |  | nom tel qu'écrit dans la cellule, pour une altération d'état seulement ; NULL pour une magie : son nom est celui de la magie (migration 0150, C9) |
| `valeur` | INTEGER | oui |  | 1.0 -> 1, -1.0 -> -1 |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Fiche auto V15.2.2 › Bonus Race › E27:F27 » |

### `race_classe`

RACE_CLASSE : matrice « Accessibilité de Classe » : 27 races x 39 classes = 1 053 lignes (712 à 1, 341 à 0) ; plus les colonnes 40 (Boxeur) et 41 (Porte-étendard), absentes de la fiche, ouvertes à toutes les races (décision R238 (1), migration 0119) ; plus Fongoïde et Gémidien (décision R239 (4), migration 0120 : comme les races pures, le Fongoïde sans Barde ni Parleur ; Boxeur et Porte-étendard ouverts) : 29 x 41 = 1 189 lignes (820 à 1, 369 à 0). 26 classes générales (colonnes B à AA) + 13 classes raciales (AB à AN). La légende 0/1 n'est pas écrite dans le classeur : 1 = accessible est la lecture de la source (le « 1 » d'Orios sur la classe Orios et le « Classe possible : Orios » de Race!G14 la confirment). AUCUNE formule du classeur ne lit cet onglet (donnée d'information) ; voir design.md §12 pour ses contradictions avec la fiche.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | oui | PK 1, → race.id |  |
| `classe_id` | TEXT | oui | PK 2, → classe.id | classe de la colonne, rapprochée par son nom d'en-tête (normalize(« Mage Bleu ») = 'mage-bleu') |
| `ordre` | INTEGER | oui |  | rang de la colonne dans la matrice (B = 1 ... AN = 39) : ordre des classes de la fiche |
| `accessible` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Fiche auto V15.2.2 › Accessibilité de Classe › AB2 » |

### `race_magie`

RACE_MAGIE : matrice « Accessibilité Magie » : 27 races x 15 magies = 405 lignes (245 à 1, 160 à 0), plus Fongoïde (14 à 1, sans le Potentiel Illimité) et Gémidien (13 à 1, ni Potentiel Illimité ni Corruption) de la migration 0120 (décision R239) : 435 lignes (272 à 1). Une case corrigée par le propriétaire : Lamia × Corruption, à 0 dans la fiche (E24), vaut 1 (décision R22, migration 0013 ; source_ref le dit). Selon les formules de la fiche, elle ne restreint que la magie INNÉE (BDD!D2 -> liste de Personnage!S2) ; la liste des magies acquises ne la lit pas. Elle remplace le champ de frontmatter `magies_innees` des pages de race.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | oui | PK 1, → race.id |  |
| `magie_id` | TEXT | oui | PK 2, → magie.id | magie de la colonne, rapprochée par son nom d'en-tête (« Espace/Temps », « Potentiel Illimité ») |
| `ordre` | INTEGER | oui |  | rang de la colonne dans la matrice (B = 1 ... P = 15) : la fiche liste les magies dans cet ordre |
| `accessible` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Fiche auto V15.2.2 › Accessibilité Magie › C2 » |
| `rang_onglet` | INTEGER | non |  | migration 0162 (constat C6) : rang de la magie dans la liste que l'onglet de la race donne en « Inconvénient(s) » (« Magie du Feu, Terre, Foudre, Arcane, Potentiel illimité en inné uniquement »), dans l'ordre où il les cite ; NULL = la case n'est pas dans cette liste. Quand une race a une liste, elle PRIME sur la matrice (décision R11 : le Nain, 5 magies) ; sans liste, la matrice fait foi (décision R8). La liste fait foi sur la phrase (décision R31) et ne se vide pas (R210). Une magie de la liste est accessible dans la matrice. Lue par v_race_magie_innee, jamais recodée. |

### `race_don`

RACE_DON : dons raciaux de l'onglet, dans son ordre. forme 'ethnie' = une ligne du tableau des ethnies (étiquette = 1re colonne : « Elfe Charbon », « Londolor Est », « Eau en innée ») ; 'unique' = le don de toute la race, sans tableau (Elfe doré, Majin, Hujin, Lamia, et « Trompe-mort » du Mort-vivant). Les ethnies de l'onglet ne portent pas le nom des sous-races de la fiche : `ethnie_id` est la correspondance explicite de l'importeur (ETHNIE_FICHE). Migration 0152 (relecture du 2026-12-14, constat C2) : race_don, race_don_tableau_colonne, race_don_tableau_ligne et race_don_tableau_cellule visent race(id), leur parent d'API ; une cellule garde en plus ses deux clés vers sa ligne et sa colonne.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<race_id>#don:<slug>' |
| `race_id` | TEXT | oui | → race.id |  |
| `slug` | TEXT | oui |  | normalize(etiquette) ou, pour un don unique, normalize(nom) |
| `rang` | INTEGER | oui |  | ordre de l'onglet |
| `forme` | TEXT | oui |  |  |
| `etiquette` | TEXT | non |  | 1re colonne du tableau des ethnies (retours à la ligne réduits à une espace) ; NULL pour un don unique |
| `nom` | TEXT | non |  | nom du don (« Sang corrompu ») ; NULL quand l'onglet n'en écrit pas |
| `texte` | TEXT | oui |  | le don, tel qu'écrit |
| `ethnie_id` | TEXT | non | → ethnie.id, unique | sous-race de la fiche qui lui correspond ; NULL = aucune (Trompe-mort) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `race_don_tableau_colonne`

RACE_DON_TABLEAU_* : le tableau en panneaux du bloc « Don R (Race) » (Drakos : magie innée -> AP/AM, bonus de compétence, cran de résistance ; Mort-vivant : lieu de résurrection / raison de la mort -> don), cellule par cellule. Une race en a au plus un ; son titre est race.dons_tableau_titre.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | oui | PK 1, → race.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `libelle` | TEXT | oui |  | en-tête tel qu'écrit (« Lieu de résurrection\nRaison de la mort ») |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `derive` | TEXT | non |  | migration 0166 (décision R402 « Rendre depuis valeurs ») : NULL = colonne stockée ; sinon les cellules se rendent depuis l'ethnie de la ligne (v_race_don_tableau_cellule) : 'libelle' = ethnie.libelle, 'ap_am' = bonus_ap \|\| 'AP/' \|\| bonus_am \|\| 'AM', 'resistance' = cible_brut de la résistance de rang 1 |

### `race_don_tableau_ligne`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | oui | PK 1, → race.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `ethnie_id` | TEXT | non | → ethnie.id | sous-race de la fiche qui correspond à la ligne (« Drakos Rouge » pour Feu) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `race_don_tableau_cellule`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | oui | PK 1, → race.id |  |
| `ligne` | INTEGER | oui | PK 2, → race_don_tableau_ligne.rang |  |
| `colonne` | INTEGER | oui | PK 3, → race_don_tableau_colonne.rang |  |
| `valeur` | TEXT | oui |  | texte de la cellule tel qu'écrit (puces « - » et retours à la ligne conservés) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `echelle_relation`

▸ RELATIONS ENTRE PEUPLES : classeur « Les races », onglet « Relation entre les races » (page lore/relations-entre-les-races). Matrice carrée de 69 peuples en lignes et en colonnes ; chaque case porte un niveau de l'échelle (de « Même peuple » à « Ennemie »). La matrice n'est PAS symétrique. SENS (décision R12 du propriétaire) : la case (ligne A, colonne B) dit comment A voit B ; la légende de l'onglet (« Verticale = Comment le peuple voit les autres », « Horizontale = Comment le peuple est vu par les autres ») vise les étiquettes. Les colonnes gardent les noms de l'axe (ligne = étiquette de gauche, colonne = étiquette du haut) ; la vue v_regard_peuple les nomme « qui voit qui ».

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | normalize(libelle) : 'meme-peuple', 'alliee', 'appreciee', 'acceptee', 'neutre', 'evitee', 'haine', 'ennemie' |
| `libelle` | TEXT | oui | unique | « Même peuple », « Alliée »… tel qu'écrit |
| `ordre` | INTEGER | oui | unique | ordre de l'onglet, de gauche à droite : du plus favorable au plus défavorable |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `peuple`

Un peuple = une étiquette de l'onglet (« Elfe Forestier Forêt », « Humain Central »…) : recopiée telle qu'écrite (coquilles comprises : « Supprémaciste »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'lore/relations-entre-les-races#peuple:elfe-noir-charbon' |
| `nom` | TEXT | oui | unique |  |
| `nom_cle` | TEXT | oui | unique | normalize(nom) |
| `ordre` | INTEGER | oui | unique | rang de l'étiquette dans l'onglet (1 à 69) |
| `race_id` | TEXT | non | → race.id | rapprochement INFORMATIF : l'unique race dont le titre commence le nom ; NULL sinon |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `ethnie_id` | TEXT | non | → ethnie.id | migration 0164 (décision R374) : l'ethnie de la fiche que ce peuple est ; NULL = le peuple n'est pas une ethnie |

### `relation_peuple`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ligne_peuple_id` | TEXT | oui | PK 1, → peuple.id | étiquette de GAUCHE de la case : le peuple qui voit (R12) |
| `colonne_peuple_id` | TEXT | oui | PK 2, → peuple.id | étiquette du HAUT de la case : le peuple vu (R12) |
| `echelle_id` | TEXT | oui | → echelle_relation.id |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Les races › Relation entre les races › E23:H26 » |

## 8. BESTIAIRE : invocations et créatures (famille « bestiaire »)

### `invocation`

INVOCATION : une ligne par onglet du classeur (3) Une « invocation » est un TYPE de créatures qu'un sort permet d'invoquer : golems (Appel aux golems), non-morts (Animation des morts), marionettes d'ombre (Marionette de lombre).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK, → page.id | = id de la page d'introduction de l'onglet |
| `nom` | TEXT | oui | unique | nom de l'onglet = titre de la page : 'Appel aux golems', « Marionnette de l'ombre » (onglet « Marionette de lombre », nom corrigé par 0006) |
| `nom_cle` | TEXT | oui | unique | normalize(nom) |
| `ordre` | INTEGER | oui | unique | rang de l'onglet dans le classeur |
| `bandeau` | TEXT | oui |  | bandeau de l'onglet (AJ1, AP1, Z1) : 'INVOCATION GOLEM', 'INVOCATION NON-MORT' |
| `genre` | TEXT | oui |  |  |
| `sort_id` | TEXT | non | → sort.id |  |
| `texte_general` | TEXT | non |  | texte général de l'onglet (AJ3, AP3, Z3), tel qu'écrit, paragraphes séparés par une ligne vide |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `invocation_capacite_commune`

Capacités communes d'une invocation : la liste « ▸ Toutes ces créatures ont ceci en capacité commune » du texte général (golems : Inerte, Élémentaire ; non-morts : Non-Mort, Élémentaire). Une ligne = un élément de la liste « - Nom. Texte ». Reconstruction : '- ' || nom || '. ' || texte = l'élément de liste de texte_general.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<invocation.id>#commune:<clé du nom à l'import>' ; gelé : un renommage change nom et nom_cle, jamais l'id (0006) |
| `invocation_id` | TEXT | oui | → invocation.id |  |
| `rang` | INTEGER | oui |  | ordre dans la liste |
| `nom` | TEXT | oui |  | « Inerte », « Non-Mort », « Élémentaire » : jusqu'au premier « . » |
| `nom_cle` | TEXT | oui |  | normalize(nom) : 'inerte', 'non-mort', 'elementaire' |
| `texte` | TEXT | oui |  | le reste de l'élément |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `invocation_resistance`

Résistances / vulnérabilités / immunités écrites dans une capacité COMMUNE (aujourd'hui : « Non-Mort » : immunisée à la peur, à la couardise, à la fatigue, au poison, à la maladie). INDEX DÉRIVÉ DU TEXTE par une table explicite de l'importeur (RESISTANCES_COMMUNES) : `extrait` est la tournure exacte de la capacité (contrôlée à l'import : elle doit figurer dans `texte`). La règle « Élémentaire » n'est PAS ici : elle se déduit de la magie de la créature (vue v_creature_resistance). Les lignes s'appliquent à CHAQUE créature de l'invocation (vue v_creature_resistance).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_commune_id` | TEXT | oui | PK 1, → invocation_capacite_commune.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `sens` | TEXT | oui |  |  |
| `sens_brut` | TEXT | oui |  | mot de la source : « immunisée », « résistante », « faiblesse », « sensibilité »… |
| `cible_type` | TEXT | oui |  |  |
| `cible_magie_id` | TEXT | non | → magie.id | 'magie' : « résistante contre le Feu » |
| `cible_etat_id` | TEXT | non | → etat.id | 'etat'  : « faiblesse contre la paralysie » |
| `cible_degat` | TEXT | non | → type_degats.id | 'degat' : « aux attaques d'estoc » ; migration 0170 : tout type de dégâts (type_degats), plus de CHECK de vocabulaire |
| `cible_brut` | TEXT | oui |  | la cible comme écrite (« la peur », « Acide », « maladie ») |
| `extrait` | TEXT | oui |  | tournure exacte de la capacité d'où la ligne est tirée |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `invocation_bloc`

BLOC : une ligne de marge du classeur (A13:C16, A42:C45…) = une combinaison de magies avec ses deux créatures Onglets « Appel aux golems » (15 blocs) et « Animation des morts » (14) : la marge dit la ou les magies (« Terre Mono », « Terre + Sang », « Nécromancie + Espace/Temps »), la carte de gauche et celle de droite sont les deux créatures du bloc. Onglet « Marionette de lombre » (5 blocs) : la marge écrit « EP1 » à « EP5 », une faute du classeur pour le NPM de la créature, « NPM 1 » à « NPM 5 » (décision R53 : les créatures invoquées n'ont pas d'échelle de puissance) ; UNE créature par bloc.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<invocation.id>#bloc:<cle>' |
| `invocation_id` | TEXT | oui | → invocation.id |  |
| `rang` | INTEGER | oui |  | ordre des blocs dans l'onglet (de haut en bas) |
| `cle` | TEXT | oui |  | normalize(marge_brut) à l'import : 'terre-feu', 'terre-mono', 'ep3' (dans l'id : ne change plus) |
| `marge_brut` | TEXT | oui |  | libellé de marge tel qu'écrit, espaces compactés : 'Terre + Sang', 'Terre Mono', 'EP1' (trace de la source) |
| `npm` | INTEGER | non |  | niveau de puissance magique de la créature du bloc (onglet Marionette seulement) : N de « EPN », une faute du classeur pour « NPM N » (décision R53, migration 0036 : les créatures invoquées n'ont pas d'échelle de puissance, leur rang est le NPM) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `invocation_bloc_magie`

Magies de la marge d'un bloc, dans l'ordre d'écriture. « Terre Mono » = une ligne ; « Terre + Feu » = deux lignes ; « Terre + Terre » = deux lignes identiques (double magie de la même magie : pas d'UNIQUE sur magie_id). Le classeur dit que l'utilisateur de la Terre (resp. de la Nécromancie) lance le sort et que la seconde magie vient de lui ou d'un allié : la première magie de la marge est donc celle du sort (vérifié à l'import contre invocation.sort_id). Aucune ligne pour l'onglet Marionette (marge « EPN »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `bloc_id` | TEXT | oui | PK 1, → invocation_bloc.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `magie_id` | TEXT | oui | → magie.id |  |
| `magie_brut` | TEXT | oui |  | écriture dans la marge : 'Terre', 'Espace/Temps' (sans « Mono ») |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `creature`

CREATURE : une ligne par carte (63 = 30 golems/poupées + 28 non-morts + 5 marionettes)

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK, → page.id | = id de la page (entité typée qui a SA page) |
| `nom` | TEXT | oui | unique | nom de la carte (D1 / T1) = titre de la page ; orthographe corrigée par 0006 (l'id garde la clé d'origine) |
| `nom_cle` | TEXT | oui | unique | normalize(nom) : 'golem-de-magma' ; jointures par nom avec les autres domaines |
| `invocation_id` | TEXT | oui | → invocation.id |  |
| `bloc_id` | TEXT | oui | → invocation_bloc.id | bloc de marge (combinaison de magies ou NPM de la marionnette) ; FK composite plus bas |
| `rang` | INTEGER | oui |  | 1 = carte de gauche, 2 = carte de droite du bloc (2 seulement en onglets « duo ») |
| `description` | TEXT | non |  | cellule de description (D3 / T3) ; NULL = absente |
| `sante_brut` | TEXT | oui |  |  |
| `sante_forme` | TEXT | oui |  |  |
| `sante_valeur` | INTEGER | oui |  |  |
| `chakra_brut` | TEXT | non |  | NULL : pas de ligne « Chakra » (onglet Marionette) |
| `chakra_forme` | TEXT | non |  |  |
| `chakra_valeur` | INTEGER | non |  |  |
| `barriere_brut` | TEXT | non |  |  |
| `barriere_forme` | TEXT | non |  |  |
| `barriere_valeur` | INTEGER | non |  |  |
| `defense_brut` | TEXT | non |  |  |
| `defense_forme` | TEXT | non |  |  |
| `armure_physique` | INTEGER | non |  |  |
| `armure_physique_par_npm` | INTEGER | non |  |  |
| `armure_magique` | INTEGER | non |  |  |
| `armure_magique_par_npm` | INTEGER | non |  |  |
| `vitesse_brut` | TEXT | non |  |  |
| `vitesse_sol` | INTEGER | non |  |  |
| `vitesse_nage` | INTEGER | non |  |  |
| `fpvsia_brut` | TEXT | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | « Invocation › Appel aux golems › D1:R28 » (la carte entière) |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `creature_ressource`

Ligne facultative « ressource supplémentaire » de la carte (D9 + ligne suivante : Sang, Corruption, Âme) : 3 poupées seulement.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `creature_id` | TEXT | oui | PK 1, → creature.id |  |
| `ressource` | TEXT | oui | PK 2 | normalize(libelle) |
| `libelle` | TEXT | oui |  | « Sang », « Corruption », « Âme » tel qu'écrit |
| `brut` | TEXT | oui |  | « 10 » ou « 10/NPM » |
| `forme` | TEXT | oui |  |  |
| `valeur` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `creature_caracteristique`

Les six nombres de la cellule FPVSIA, dans l'ordre d'écriture (caracteristique.ordre_carte, 1 à 6 ; plus de colonne `rang`, migration 0150). Le classeur n'explicite pas le sigle : l'importeur lit F, P, V, S, I, A comme Force, Perception, Volonté, Social, Intelligence, Agilité (constante FPVSIA_ORDRE). Indices dans la source : l'ordre « 1 Force, 2 Perception, 3 Volonté, 4 Social, 5 Intelligence, 6 Agilité » de la table des accessoires, la capacité commune des golems « Inerte. Boost la volonté à 10 » (3e nombre = 10 pour les 30 golems/poupées), et les bonus « +1 Force au niveau 2 magique » toujours posés sur une caractéristique de valeur supérieure à 1 (contrôle à l'import). À confirmer par le propriétaire (design.md §12, points ouverts) : en cas d'erreur, seule la constante de l'importeur change, pas le schéma.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `creature_id` | TEXT | oui | PK 1, → creature.id |  |
| `caracteristique_id` | TEXT | oui | PK 2, → caracteristique.id | domaine fiche : 'force', 'perception', 'volonte', 'social', 'intelligence', 'agilite' |
| `valeur` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `creature_bonus_npm`

Bonus écrits entre parenthèses après les six nombres : « (+1 Force au niveau 2 magique, +1 Force au niveau 4 magique) ». Une ligne par « +N <caractéristique(s)> au niveau M magique ». `niveau_magique` est le M écrit (la capacité écrit « NPM M » : même échelle probable, non dite). `caracteristique_id` n'est renseigné que si la cible est UNE caractéristique ; « Force/Agilité » (Zombinox, Embrasé) reste dans cible_brut avec caracteristique_id NULL : le classeur ne dit pas « l'une ou l'autre » ou « les deux ».

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `creature_id` | TEXT | oui | PK 1, → creature.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `niveau_magique` | INTEGER | oui |  |  |
| `increment` | INTEGER | oui |  | « +1 » -> 1 |
| `cible_brut` | TEXT | oui |  | « Force », « Force/Agilité » |
| `caracteristique_id` | TEXT | non | → caracteristique.id |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `creature_attaque`

ATTAQUES : ligne « Dégâts » de la carte, une ligne de texte par attaque « Poing - 1d10/NPM dégâts de frappe », « Canon magma - 1d10/NPM dégâts de frappe/feu (portée 4-18|zone 2x2|Coûte 10% de santé) ». `brut` = la ligne entière (reconstruction : nom || ' - ' || reste ; contrôlée à l'import). Les colonnes typées ne sont remplies que pour les formes sans ambiguïté ; `precisions` garde TOUTES les parenthèses (zone, cône, coût en santé, « 2Po-Cône »…).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<creature.id>#attaque:<clé du nom à l'import>' ; gelé : un renommage change nom et nom_cle, jamais l'id (0006) ; '…~2' pour une attaque écrite deux fois à l'identique (Golem d'ombre) |
| `creature_id` | TEXT | oui | → creature.id |  |
| `rang` | INTEGER | oui |  | ligne dans la cellule « Dégâts » (position : n'entre pas dans l'identifiant) |
| `nom` | TEXT | oui |  | avant le premier « - » : « Poing », « Arbalécho », « L'arme du lanceur » |
| `nom_cle` | TEXT | oui |  | normalize(nom) |
| `occurrence` | INTEGER | oui |  | n° d'apparition de ce nom dans la cellule : 1, sauf attaque écrite deux fois |
| `brut` | TEXT | oui |  |  |
| `formule_brut` | TEXT | oui |  | avant « dégâts » : « 1d10/NPM », « 1d10+2/NPM », « (1d4/NPM)x1d4 », « 6d6 » |
| `des_nombre` | INTEGER | non |  | « 1d10+2/NPM » -> 1 ; NULL si la formule n'est pas « NdM[+K][/NPM] » |
| `des_faces` | INTEGER | non |  | 10 |
| `bonus_fixe` | INTEGER | non |  | 2 (NULL si pas de « +K ») |
| `par_npm` | INTEGER | oui |  | 1 si « /NPM » est écrit dans la formule OU juste après le type (« 1d6 dégâts d'eau/NPM ») |
| `precisions` | TEXT | non |  | parenthèses telles qu'écrites : « (portée 1-8) », « (4Po-Cône) (5 chakra) », « (sans type) » |
| `portee_min` | INTEGER | non |  | « portée 4-18 », « Portée 1 - 6 », « Po = 1 - 8 » ; NULL pour « 2Po-Cône » (ambigu) |
| `portee_max` | INTEGER | non |  |  |
| `cout_chakra` | INTEGER | non |  | « (5 chakra) » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | plage de la cellule « Dégâts » (G11:R12) |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `type_ecriture` | TEXT | non |  |  |

### `creature_attaque_type`

Types de dégâts d'une attaque : « de taille/estoc » = deux lignes ; « de frappe/feu » = frappe + feu. Aucune ligne si la ligne n'a pas de type (« 6d6 dégâts », « (sans type) »). Les vocabulaires physique (frappe, taille, estoc) et élémentaire (feu, eau, glace : lié à la magie du même nom par type_degats) sont ceux du classeur ; « sonore » n'est ni l'un ni l'autre.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `attaque_id` | TEXT | oui | PK 1, → creature_attaque.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `type` | TEXT | oui | → type_degats.id | migration 0170 : le vocabulaire est celui de type_degats ; sa magie (feu, eau, glace) se lit par type_degats.magie_id, son mot par type_degats |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `creature_capacite`

CAPACITÉS : cellule « Capacité(s) », un paragraphe (séparé par une ligne vide) = une capacité Forme du paragraphe : « [(NPM n) ][[étiquette] ]Nom. Texte ». Reconstruction exacte : ['(NPM ' || npm_min || ') '] || ['[' || etiquette || '] '] || nom || '. ' || texte (contrôlée à l'import)

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<creature.id>#capacite:<clé du nom à l'import>' ; gelé : un renommage change nom et nom_cle, jamais l'id (0006) ; '…#capacite:sort-supplementaire:npm3' quand le nom se répète à un autre NPM |
| `creature_id` | TEXT | oui | → creature.id |  |
| `rang` | INTEGER | oui |  | ordre des paragraphes |
| `npm_min` | INTEGER | non |  | préfixe « (NPM 3) » : niveau de puissance magique à partir duquel la capacité s'ajoute ; NULL = capacité de base |
| `etiquette` | TEXT | non |  | « [Non enflammé] » (Golem de pétrole, NPM 3) : sans les crochets ; NULL = aucune |
| `nom` | TEXT | oui |  | jusqu'au premier « . » : « Bouclier de feu », « Lanceur de sorts », « Annule 12 » |
| `nom_cle` | TEXT | oui |  | normalize(nom) |
| `texte` | TEXT | oui |  | le reste du paragraphe, retours à la ligne conservés |
| `donnees` | TEXT | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | plage de la cellule « Capacité(s) » (G19:R28) |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `creature_capacite_sort`

Sorts cités par une capacité « Lanceur de sorts » (« avec les niveaux de maîtrises maximum : Boule de feu, Cautérisation ») ou « Sort supplémentaire » (« obtient de nouveaux sorts en plus des autres : … »). Une ligne par nom de la liste. sort_id = le sort de la table `sort` (domaine magies) de même nom (normalize) parmi les sorts des magies du bloc ; NULL (et sort_nom_brut seul) quand aucun ne porte ce nom : 6 cas sur 105 (« Boule de foudre » pour « Boules de foudre », « Veilliessement »…) sont laissés NULL : rapprocher serait deviner (voir design.md §12). Le niveau de maîtrise « maximum » n'est pas stocké : il est dans le texte de la capacité.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_id` | TEXT | oui | PK 1, → creature_capacite.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `sort_nom_brut` | TEXT | oui |  | nom écrit dans la liste |
| `sort_id` | TEXT | non | → sort.id |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `creature_capacite_resistance`

Résistances / vulnérabilités / immunités déclarées par le texte d'une capacité de la créature (« Fait de verre. Cette créature est résisantante contre le Feu, Terre… », « Gluant… faiblesse contre la paralysie », « Squelettique. … immunisée aux attaques d'estoc »). INDEX DÉRIVÉ DU TEXTE par une table explicite de l'importeur (RESISTANCES_CAPACITES) : `extrait` est la tournure exacte, contrôlée à l'import (elle doit figurer dans le texte de la capacité). NON exhaustif : les résistances chiffrées (« la moitié des dégâts… », « 4 fois moins de dégâts de foudre ») et dynamiques (« une résistance à l'élément du dernier sort subi ») restent dans le texte. `sens` : 'sensibilite' est gardé distinct de 'vulnerabilite' (le classeur des états distingue « Sensibilité » et « Vulnérabilité »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_id` | TEXT | oui | PK 1, → creature_capacite.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `sens` | TEXT | oui |  |  |
| `sens_brut` | TEXT | oui |  | « résisantante » (coquille conservée), « immunisée », « faiblesse », « sensibilité »… |
| `cible_type` | TEXT | oui |  |  |
| `cible_magie_id` | TEXT | non | → magie.id |  |
| `cible_etat_id` | TEXT | non | → etat.id |  |
| `cible_degat` | TEXT | non | → type_degats.id | migration 0170 : tout type de dégâts (type_degats), plus de CHECK de vocabulaire |
| `cible_brut` | TEXT | oui |  |  |
| `extrait` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `creature_effet`

AUTRES BLOCS DE LA CARTE Panneau « Effet "Manteau noir" » de la carte des marionettes (S12 / S13 : libellé puis texte) : les bonus que procure la créature quand on la sacrifie avec le sort « Manteau noir » (domaine magies : « Permet de sacrifier l'invocation de l'ombre pour avoir des bonus pendant 3 tours (voir invocation) »). sort_id = le sort de la magie de l'invocation dont le nom est celui des guillemets.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `creature_id` | TEXT | oui | PK 1, → creature.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `libelle` | TEXT | oui |  | « Effet "Manteau noir" » tel qu'écrit |
| `nom` | TEXT | oui |  | ce qui est entre guillemets : « Manteau noir » |
| `sort_id` | TEXT | non | → sort.id | le sort de ce nom dans la magie du sort d'invocation ; NULL si introuvable |
| `texte` | TEXT | oui |  | « - +2 dégâts\n- Chaque attaque qui touche… » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

## 8 bis. BESTIAIRE 2.0 : monstres, butin, échelles de puissance (famille « monstres »)

### `monstre_regle`

Règles générales de l'introduction (« Quelques règles qui marchent dans toutes les échelles de puissance »), dans l'ordre de la liste.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `rang` | INTEGER | oui | PK |  |
| `texte` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_echelle`

Échelles de puissance (EP 1 à 10) : les deux tableaux de l'introduction. Cellules telles qu'écrites (*_brut) ; les nombres de « Ennemi simple : 35 / Mini boss : 70 / Boss : 140 » (attributs moyens à répartir, expérience reçue) sont repris par catégorie.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ep` | INTEGER | oui | PK |  |
| `regle_brut` | TEXT | oui |  | cellule « Règle carac/comp » (points de carac à répartir, plafond, bonus de compétences) |
| `degats_brut` | TEXT | oui |  | cellule « Dégâts moyen » |
| `niveau_min` | INTEGER | oui |  | « (Niveau 1-2) » |
| `niveau_max` | INTEGER | oui |  |  |
| `attributs_brut` | TEXT | oui |  | cellule « Attributs moyens » |
| `xp_brut` | TEXT | oui |  | cellule « Expérience reçu » |
| `attributs_ennemi_simple` | INTEGER | non |  |  |
| `attributs_mini_boss` | INTEGER | non |  |  |
| `attributs_boss` | INTEGER | non |  |  |
| `xp_ennemi_simple` | INTEGER | non |  |  |
| `xp_mini_boss` | INTEGER | non |  |  |
| `xp_boss` | INTEGER | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_butin_objet`

Glossaire du butin (fin du doc, « GLOSSAIRE BUTIN ») : « Nom. Définition ».

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | normalize(nom) |
| `rang` | INTEGER | oui | unique |  |
| `nom` | TEXT | oui | unique |  |
| `texte` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_groupe`

GROUPE D'ESPÈCES (décision R64, migration 0042) : des espèces du doc qui n'en font qu'une pour le propriétaire (« regrouper tous les Ottar (et le presqu'Ottar) sous la même espèce d'Ottar, dont la description était auparavant perdue dans la mauvaise fiche ») ; un titre « Nom (explication) » du doc, sa description (les paragraphes qui le suivent), et les espèces qui le suivent dont le nom contient le sien (aujourd'hui : « Ottar », 22 espèces). Ni carte ni ligne à lui : le tableau écrit son nom dans la colonne Espèce de ses espèces, la carte de chacune montre sa description.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | « monstres/<nom_cle> » |
| `nom` | TEXT | oui |  | titre tel qu'écrit, sans « (explication) » |
| `nom_cle` | TEXT | oui |  |  |
| `description` | TEXT | non |  | paragraphes qui suivent le titre, jusqu'au trait, séparés par une ligne vide |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_type`

Types de créature (« Vermine », « Non-mort », « Mécanique ») : le vocabulaire des espèces (migration 0170, D8). `id` : l'écriture en minuscules sans accent, espaces en tirets ; `nom` : l'écriture la plus fréquente. Une espèce qui l'écrit autrement garde son écriture dans monstre_espece.type_ecriture.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique |  |

### `alignement`

Alignements des espèces (« Neutre », « Chaotique Mauvais »), même forme que monstre_type ; « Chaotique Mauvaise » est une valeur à part, telle qu'écrite par la source.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique |  |

### `monstre_espece`

ESPÈCE : un titre « Nom (EPx) » du doc, rangé sous sa lettre ; sa description, son lieu de rencontre, puis ses cartes (de 0 à 3 : ennemi simple, mini-boss, boss), les blocs qui suivent les cartes et le tableau du butin ; son groupe éventuel (« Ottar »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui |  | titre tel qu'écrit, sans « (EPx) » |
| `nom_cle` | TEXT | oui |  |  |
| `ordre` | INTEGER | oui | unique | rang du titre dans le doc |
| `lettre` | TEXT | oui |  | lettre de l'index sous laquelle le titre est rangé |
| `ep_brut` | TEXT | oui |  | « EP2 », « EP1 - 10 », « EP3, 5, 7 » |
| `ep_min` | INTEGER | non |  |  |
| `ep_max` | INTEGER | non |  |  |
| `description` | TEXT | non |  | paragraphes avant « Lieu de rencontre », séparés par une ligne vide |
| `lieu_brut` | TEXT | non |  | « Marais », « Mer, Océan, Lac, Plage » ; NULL = pas de ligne « Lieu de rencontre » |
| `complement` | TEXT | non |  | texte entre le lieu de rencontre et la première carte (rare) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `portrait` | TEXT | non |  |  |
| `portrait_x` | REAL | non |  |  |
| `portrait_y` | REAL | non |  |  |
| `portrait_zoom` | REAL | non |  |  |
| `groupe_id` | TEXT | non | → monstre_groupe.id | son groupe (décision R64, migration 0042) ; NULL = aucun |
| `variable` | INTEGER | non |  | 1 : « Ses stats varient selon son échelle de puissance. » |
| `type_id` | TEXT | non | → monstre_type.id |  |
| `type_ecriture` | TEXT | non |  |  |
| `alignement_id` | TEXT | non | → alignement.id |  |
| `alignement_ecriture` | TEXT | non |  |  |

### `lieu`

Lieux de rencontre (migration 0171, R366) : un vocabulaire, comme monstre_type. L'id est la clé de l'écriture (minuscules, sans accent), `nom` l'écriture la plus fréquente : « Champs » et « champs » sont un seul lieu.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui | unique |  |

### `monstre_espece_lieu`

Lieux de rencontre d'une espèce : `lieu_brut` découpé aux virgules. `lieu_id` cite le vocabulaire ; l'écriture d'origine n'est gardée dans `lieu_ecriture` que si elle diffère du nom (casse), et se retrouve par `coalesce(lieu_ecriture, nom)`. « ??? » (Golem de maverium, R389) est accepté : `lieu_id` NULL, `lieu_ecriture` seule.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `espece_id` | TEXT | oui | PK 1, → monstre_espece.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `lieu_id` | TEXT | non | → lieu.id |  |
| `lieu_ecriture` | TEXT | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_espece_bloc`

Blocs qui suivent les cartes d'une espèce, ouverts par un titre en capitales (aujourd'hui : les quinze tableaux du Presque-Ottar, un par magie).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `espece_id` | TEXT | oui | PK 1, → monstre_espece.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `titre` | TEXT | oui |  | « POTENTIEL ILLIMITÉ », « SANG » |
| `texte` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_butin_tranche`

Les tranches de score du butin (« 3-15 », « 16-60 »…), une ligne par rang : les mêmes pour toutes les espèces (migration 0150, D2 ; l'écriture « 3-15 » se recompose).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `rang` | INTEGER | oui | PK | rang de la tranche dans le tableau |
| `score_min` | INTEGER | oui |  |  |
| `score_max` | INTEGER | oui |  |  |

### `monstre_butin`

Butin d'une espèce : le tableau « Score (3d100) | Butin possible », une ligne par (tranche de score, catégorie) ; une cellule vide n'a pas de ligne.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `espece_id` | TEXT | oui | PK 1, → monstre_espece.id |  |
| `rang` | INTEGER | oui | PK 2, → monstre_butin_tranche.rang | rang de la tranche dans le tableau |
| `categorie` | TEXT | oui | PK 3 |  |
| `texte` | TEXT | oui |  | « Petite chitine x 2d8 », « RIEN ! » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre`

MONSTRE : une carte « NOM Créature échelle N » ; « Type | Alignement | Catégorie » sur la ligne suivante. Valeurs typées seulement quand l'écriture est sans ambiguïté (sinon NULL ; la rubrique garde le texte) : sante / chakra / barriere : la ligne « Santé : 70 Chakra : 0 Barrière : 0 » (pas les valeurs « EP 1 : 20 … » d'une carte qui varie selon l'échelle) ; armure_physique / armure_magique : « 4 armure physique / 2 armure magique » ou « 4 AP / 2 AM » ; « points d'armure » et « résistance magique » sont les anciens noms de l'AP et de l'AM (décision R209 (5) : la migration 0106 les a réécrits, lib/monstre-champs.mjs#defense lit aussi l'ancienne écriture) ; NULL sans nombre (« ? », « ∞ », une valeur par EP) ; vitesse_sol / vitesse_nage : « 4 cases sol / 4 cases nage ».

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `espece_id` | TEXT | oui | → monstre_espece.id |  |
| `rang` | INTEGER | oui |  | rang de la carte dans l'espèce |
| `nom` | TEXT | oui |  | nom de la carte remis en minuscules (voir tools/bestiaire/extraire.mjs) : « Amblypyge de brai » |
| `nom_cle` | TEXT | oui |  |  |
| `categorie` | TEXT | oui |  |  |
| `sante` | INTEGER | non |  |  |
| `chakra` | INTEGER | non |  |  |
| `barriere` | INTEGER | non |  |  |
| `armure_physique` | INTEGER | non |  |  |
| `armure_magique` | INTEGER | non |  |  |
| `vitesse_sol` | INTEGER | non |  |  |
| `vitesse_nage` | INTEGER | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `portrait` | TEXT | non |  |  |
| `portrait_x` | REAL | non |  |  |
| `portrait_y` | REAL | non |  |  |
| `portrait_zoom` | REAL | non |  |  |
| `description` | TEXT | non |  |  |
| `categorie_ecriture` | TEXT | non |  |  |

### `monstre_rubrique`

Rubriques d'une carte, dans l'ordre du doc, TOUT leur texte (rien de la carte n'est perdu) : 'attributs' = la ligne « Santé : … Chakra : … Barrière : … » (ou « [EP3] Santé : 330 … ») ; 'sante' / 'chakra' / 'barriere' = les mêmes, par échelle, sous un titre seul ; les autres rubriques suivent leur titre (`titre` tel qu'écrit, NULL pour 'attributs' qui n'en a pas). Sauf 'capacites', qui n'est qu'un repère (texte vide) : la place et le titre du bloc des capacités de la carte, qui sont dans monstre_capacite -> monstre_capacite_commune (décision R66 ; texte du doc : sources/raw et l'extracteur). 'double_resistance' n'est plus écrite depuis la migration 0075 (R155 : remplacée par 'grande_resistance') ; le CHECK l'admet encore (rien à reconstruire).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `monstre_id` | TEXT | oui | PK 1, → monstre.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `rubrique` | TEXT | oui |  |  |
| `titre` | TEXT | non |  | « Vulnérabilité(s) Dégâts x2 », « Grande(s) Résistance(s) Dégâts ÷3 » |
| `texte` | TEXT | oui |  | paragraphes séparés par une ligne vide ; '' = rubrique vide |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_caracteristique`

F.P.V.S.I.A. d'une carte quand la rubrique est UNE ligne « F : 6 / P : 4 / V : 6 / S : 2 / I : 3 / A : 6 » (le sigle est écrit en clair sur la carte ; même ordre que creature_caracteristique : caracteristique.ordre_carte). Une carte qui varie selon l'échelle n'a pas de ligne ici.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `monstre_id` | TEXT | oui | PK 1, → monstre.id |  |
| `caracteristique_id` | TEXT | oui | PK 2, → caracteristique.id |  |
| `valeur` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_attaque`

Attaques : les lignes « Nom - texte » (ou « Nom: texte ») de la rubrique Dégâts dont le texte porte un nombre (« Pince - 2d10 + 2 dégâts d’estoc »). id = '<monstre.id>#attaque:<rang>' (migration 0154, comme creature_attaque) : refaite depuis le texte de la carte, une attaque retrouve le même.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `monstre_id` | TEXT | oui | → monstre.id |  |
| `rang` | INTEGER | oui |  |  |
| `nom` | TEXT | oui |  |  |
| `texte` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_attaque_type`

Types de dégâts d'une attaque de carte (migration 0130 ; R288, R295, R298 à R300) : zéro, un ou plusieurs par attaque, dans l'ordre où le texte de l'attaque les écrit (`rang` : « taille/estoc » = taille 1, estoc 2 ; R299). Un type n'est posé que si le texte copié du doc le nomme (R295) : aucune ligne pour une attaque qui n'en écrit pas, « neutre » ou « élémentaire » (R300) ; la ligne « Arme de la créature » reste du texte (R301). Le vocabulaire est celui de type_degats (clé étrangère, pas de CHECK recopié) ; son mot-clé ou sa magie s'y lisent (une information à un seul endroit). Pas de cascade : la carte qui supprime ou refait ses attaques retire d'abord leurs types (au journal), comme ses autres tables de détail. libelle_ecriture : l'écriture d'origine du mot dans le texte de l'attaque (« Foudre », « tailles »), seulement si elle diffère de `type` (migration 0192, R366) ; le libellé se lit par coalesce(libelle_ecriture, type) ; le nom affiché vient du mot-clé ou de la magie.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `attaque_id` | TEXT | oui | PK 1, → monstre_attaque.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `type` | TEXT | oui | → type_degats.id |  |
| `libelle_ecriture` | TEXT | non |  |  |

### `monstre_capacite_commune`

Capacités de monstre communes (décision R66 : « notées dans des tables à part (pour l'instant juste Nom et Description) histoire de mutualiser les capacités communes », « Elle change pour tous ») : le nom et la description d'une capacité, écrits une fois et cités par chaque carte qui l'a (monstre_capacite). Les capacités des créatures invoquées et les bonus du Mage Bleu restent à part (R67). Deux capacités peuvent porter le même nom avec deux textes (« Les textes doivent rester différents », R68). Registre : tools/bestiaire/capacites.json (chaque écriture du doc -> sa capacité), lu par l'extracteur. Une description peut porter des emplacements « {N} » (décision R69 : « si l'effet ne diffère que d'un chiffre, le mettre modifiable par un slider ») : N, un entier, est la valeur commune ; une carte qui en a une autre l'écrit dans monstre_capacite_valeur. id : normalize(nom) à la création (« + » écrit « plus »), suffixe -2, -3… si l'id est pris ou a déjà servi ; FIGÉ (un renommage ne le change pas).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui |  | « Inerte », « Science du critique+ », « Tome de l’ombre niv. 1 » |
| `nom_cle` | TEXT | oui |  | normalize(nom) ; non unique (deux textes d'une même capacité, R68) |
| `description` | TEXT | oui |  | paragraphes séparés par une ligne vide ; « {N} » = emplacement de valeur commune N (R69) |
| `liste_de_sorts` | INTEGER | oui |  | 1 : chaque carte écrit sa liste de sorts (monstre_capacite.sorts) : « Lanceur de sorts », seule capacité à liste (R66 : « Tout doit être unifié, sauf "Lanceur de sort" ») |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  | la première carte du doc qui l'écrit ; « Décision R68 » pour un texte du propriétaire ; « Site de dev › … » pour une capacité créée sur le site |

### `monstre_capacite`

Capacités d'une carte : la place d'une capacité commune sur la carte (ordre du doc, préfixe « [EP2] Nom. ») ; son nom et sa description sont ceux de monstre_capacite_commune (R66). Le bloc s'affiche à la place de la rubrique 'capacites' de la carte. `rang` n'est jamais renuméroté : une capacité retirée laisse un trou, une capacité ajoutée va à la fin. id = '<monstre.id>#capacite:<rang>' (migration 0154, comme creature_capacite) : figé comme le rang.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `monstre_id` | TEXT | oui | → monstre.id |  |
| `rang` | INTEGER | oui |  |  |
| `prefixe` | TEXT | non |  | crochets et parenthèses avant le nom : « [EP2] », « [Gauche] », « (Neige) [EP3] » |
| `ep_min` | INTEGER | non |  | N du premier « [EPN] » du préfixe (R56) ; recalculé, jamais saisi |
| `capacite_commune_id` | TEXT | oui | → monstre_capacite_commune.id |  |
| `sorts` | TEXT | non |  | la liste de CETTE carte, telle qu'écrite (« Boule de feu, Souffle chaud. »), pour une capacité à liste_de_sorts seulement ; affichée après la description |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_capacite_valeur`

Valeur d'un emplacement « {N} » de la description pour une carte qui n'a pas la valeur commune (R69 : « Minus » à 15 % pour le Gobelin demi-vie, la description écrivant {10}) ; sans ligne, la carte a la valeur commune. numero = le rang de l'emplacement dans la description (1 = le premier « {…} »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_id` | TEXT | oui | PK 1, → monstre_capacite.id |  |
| `numero` | INTEGER | oui | PK 2 |  |
| `valeur` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `monstre_defense`

Cibles des vulnérabilités, résistances, immunités et réflexions : la rubrique quand elle est UNE liste « Brûlure, Paralysie » de noms courts (« Varie selon la magie », un tableau ou plusieurs lignes : aucune ligne ici, la rubrique fait foi). `sens` = la rubrique d'où vient la cible. 'double_resistance' n'est plus écrite depuis la migration 0075 (R155 : remplacée par 'grande_resistance') ; le CHECK l'admet encore (rien à reconstruire).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `monstre_id` | TEXT | oui | PK 1, → monstre.id |  |
| `sens` | TEXT | oui | PK 2 |  |
| `rang` | INTEGER | oui | PK 3 |  |
| `cible` | TEXT | oui |  | « Brûlure », « Terre », « Estoc » |
| `cible_cle` | TEXT | oui |  | migration 0173 (R406) : un id de type_degats, le slug d'une altération d'état (etat.id = '…#etat:<slug>') ou un id de cible_defense_generique ; gardée par les déclencheurs ci-dessous |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

## 9. ÉQUIPEMENT, RESSOURCES, CRAFT, MÉTIERS (familles « equipement », « craft », « docs_typees »)

### `monnaie`

Monnaies de l'onglet « Équipement inventaire » (MONNAIE A3:D7 et CONVERTISSEUR A12:D16).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | abréviation en minuscules : 'rf', 'ro', 'pp' |
| `nom` | TEXT | oui | unique | « Ricken de fer », « Ricken d'or », « Pierre précieuse » |
| `abreviation` | TEXT | oui | unique | « RF », « RO », « PP » |
| `valeur_rf` | INTEGER | oui |  | valeur en RF : 1 / 100 / 100 000. Le RF est l'unité du CONVERTISSEUR (valeur 1 par définition) |
| `convertisseur_brut` | TEXT | non |  | ligne du CONVERTISSEUR telle qu'écrite (« 1 RO : 100 RF ») ; NULL pour le RF (aucune ligne) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `niveau_alchimie`

Niveaux de difficulté des recettes d'alchimie : Novice < Apprenti < Avancé < Expert < Maître (colonne « Niveau » des potions et table des kits : « Faire les recettes novice / apprentis ou moins / avancées ou moins… »). L'ordre est celui de la table des kits.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'novice', 'apprenti', 'avance', 'expert', 'maitre' |
| `nom` | TEXT | oui | unique | « Novice », « Apprenti », « Avancé », « Expert », « Maître » |
| `rang` | INTEGER | oui | unique | 1 = Novice |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `affinite`

Affinités alchimiques (colonne « Affinité » des listes d'ingrédients et cellules des tables « Recette »). Une affinité composée (« Santé + Chakra ») est UNE affinité : elle a sa propre ligne, dont la clé est l'ensemble de ses composantes, triées (« Barrière + Chakra » des ingrédients et « Chakra + Barrière » d'une recette désignent donc la même ligne).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | composantes normalisées, triées, jointes par '+' : 'sante', 'chakra+sante', 'regeneration-chakra', '4eme-barre', 'espace-temps' |
| `libelle` | TEXT | non |  | première écriture rencontrée (ordre des listes d'ingrédients) : « Santé + Chakra » ; NULL = celui de sa magie (migration 0176) : voir v_affinite |
| `nb_composantes` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `magie_id` | TEXT | non | → magie.id, unique | la magie de même nom, là où l'id de l'affinité est la clé du nom de la magie (migration 0158 : 'feu', 'arcane'…) ; NULL : pas de magie |

### `arme_famille`

Familles d'armes = bandeaux de l'onglet « Armes » (12 : ÉPÉES - D10, DAGUES - D6, … ARME DE MONSTRES). Une arme est listée sous UN bandeau ; les armes à deux catégories (Crochet grappin, Étendard de guerre…) apparaissent sous deux bandeaux, avec deux lignes distinctes. Arme de contact ou à distance (décision R127 du propriétaire, migration 0069 : « Arc / arbalète / arme de jet ou Bombe sont bien les 4 types d'armes à distance. ») : `categorie`, dans le vocabulaire de classe_maitrise_arme.categorie ; ce sont les familles que propose une maîtrise « arme à distance au choix » ou « arme contact au choix » d'une classe (décision R119 ; la répartition des points de maîtrise, R32, ne la lit pas).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | slug du nom du bandeau : 'epees', 'masse-marteau', 'lance-arme-dhast', 'arme-de-monstres' |
| `libelle_brut` | TEXT | oui |  | bandeau complet tel qu'écrit : « ARME DE JET - D6 [Un matériau permet d'en faire 10 sauf pour la fronde qui elle est unique] » |
| `nom` | TEXT | oui |  | partie avant « - » : « ARME DE JET » |
| `de_brut` | TEXT | non |  | dé(s) écrit(s) après « - » : « D10 », « D6/D8/D10 » ; NULL pour ARME DE MONSTRES (renvoi à la catégorie d'arme) |
| `note_brut` | TEXT | non |  | le reste du bandeau sans ses parenthèses ni crochets : « D6 1-2 Force, D8 3-4 Force, D10 5 Force », « Disponible en l'an 150 » ; NULL sinon |
| `cout_libelle` | TEXT | oui |  | en-tête de la colonne de coût du bandeau : « Coût » (Épées) ou « Coût en plus/moins » ; « … (unité) » : coût d'une pièce de munition ou de bombe |
| `ordre` | INTEGER | oui | unique | rang du bandeau de gauche à droite |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `maitrisable` | INTEGER | oui |  | 1 = une maîtrise d'arme peut s'y mettre (personnage_maitrise_choix) ; 0 = ARME DE MONSTRES : des armes exclusives aux monstres, pas de maîtrise (décision R45 du propriétaire, migration 0030) |
| `categorie` | TEXT | non |  | R127 (migration 0069) : 'distance' = ARC, ARBALÈTE, ARME DE JET, BOMBES ; 'contact' = les 7 autres familles maîtrisables (ÉPÉES, DAGUES, MASSE/MARTEAU, HACHE, LANCE/ARME D'HAST, PUGILAT, BÂTON DE COMBAT) ; NULL = ARME DE MONSTRES (maitrisable = 0) : la décision ne classe que les familles maîtrisables, et le bandeau renvoie chaque arme à sa propre catégorie (« Se référer à la catégorie d'arme ») ; le CHECK garantit « classée ⇒ maîtrisable », l'inverse est tenu par la garde de 0069 et par client/test/fiche-arme-choisie.test.mjs (pas de CHECK possible par ADD COLUMN) |
| `nom_lecture` | TEXT | non |  | R159 (migration 0077) : nom de lecture, figé ; le `nom` du bandeau à l'import (les 12 familles), ou à la création sur le site de dev (une famille créée reçoit son nom de création), jamais modifié ensuite, même quand le site renomme la famille ; client/src/lib/maitrise-arme.mjs le lit en plus de `nom` pour que les « sauf » et les lignes nommées (« 1 maîtrise Épée », « (sauf épée) » : R138, R151) désignent toujours la même famille ; jamais NULL ni vide : garde de 0077 et client/test/db-arme-famille-nom-lecture.test.mjs (pas de NOT NULL sans DEFAULT par ADD COLUMN) |

### `arme_type`

Types d'armes = table BDD!AD2:AF14 de la fiche automatique (13 types) : dé de dégâts et portée par défaut. C'est le « type » que la fiche lit (première ligne de la cellule Catégorie : « Épée / Arme Lourde » -> Épée). Dé du Pugilat : il dépend de la Force (D6 jusqu'à 2, D8 à 3-4, D10 à 5 : bandeau PUGILAT de l'onglet Armes) : `de` est NULL et la règle est dans `de_regle`.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | slug : 'epee', 'arme-dhast', 'arme-dhast-baton', 'masse-hache', 'baton-de-combat' |
| `nom` | TEXT | oui | unique | écriture de la fiche : « Épée », « Bâton de Combat », « Arme d'Hast/Baton » |
| `de` | TEXT | non |  | « D10 » ; NULL pour le Pugilat |
| `de_regle` | TEXT | non |  | règle du dé quand il n'est pas fixe (Pugilat), recopiée du bandeau |
| `portee_min` | INTEGER | oui |  | portée par défaut (« 1-2 » -> 1) |
| `portee_max` | INTEGER | oui |  |  |
| `portee_brut` | TEXT | oui |  | « 1-2 » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `ressource`

▸ CATALOGUE : RESSOURCES Tout ce qui porte un nom et un prix dans les listes de la source et peut entrer dans une recette ou en sortir : matériaux, gemmes, bois, ingrédients d'alchimie, potions, matériel, produits non monétaires, parchemins, livres, kits, matériaux de construction. Genre 'mentionne' : nom rencontré UNIQUEMENT dans le texte d'une recette (« minerais de fer », « Bas Fourneau ») : la source n'en dit rien d'autre ; la ligne existe pour que « les recettes qui utilisent X » se joigne par clé et non par LIKE.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<page>#<sorte>:<slug>', sorte ∈ materiau, gemme, bois, ingredient, potion, produit, materiel, parchemin, livre, kit, materiau-construction, mentionne ; ingrédients : '<page>#ingredient:<catégorie>:<slug>' (« Gelée orange » existe en Essence ET en Stabilisateur) ; un matériau a l'id de la page Armures (ou Armes pour « Os ») |
| `genre` | TEXT | oui |  |  |
| `section` | TEXT | non |  | rubrique de la source : 'VEGETAUX', 'MATOS AVENTURES', 'Essence', 'PARCHEMIN'… ; NULL si la liste n'en a pas |
| `nom` | TEXT | oui |  | tel qu'écrit (espaces de bord retirés) |
| `nom_cle` | TEXT | oui |  | normalize(nom) : clé de jointure par nom |
| `description` | TEXT | non |  | colonne « Description » quand la liste en a une ; NULL sinon |
| `prix_brut` | TEXT | non |  | « 100 RF / 1 RO », « 2 Ro », « 0,6 Ro » ; NULL si la source n'en donne pas |
| `prix_rf` | INTEGER | non |  | voir règles communes ; 0,6 Ro = 60 |
| `page_id` | TEXT | oui | → page.id | page du wiki où la ressource est définie |
| `ordre` | INTEGER | non |  | rang dans sa liste (de haut en bas) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `materiau_arme`

Matériau d'arme : onglet Armes › MATERIAUX (14 matières ; effet = « Dégâts +N pour l'arme » puis lignes d'effets secondaires). Le prix d'un matériau (d'arme, d'armure ou de bouclier) est celui de sa `ressource` (prix_brut, prix_rf), seul endroit où il s'écrit (migration 0172, R366, R379, R397 : copies retirées).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `effet_brut` | TEXT | oui |  | cellule « Effets » entière |
| `bonus_degats` | INTEGER | non |  | N de « Dégâts +N pour l'arme » ; NULL pour « rien de particulier » (Fer) |
| `cran_solidite` | INTEGER | non |  | ±N de « ±N cran de solidité » ; NULL si la ligne est absente |
| `effet_secondaire` | TEXT | non |  | lignes de l'effet autres que le bonus et le cran (« 1d4 de corruption a chaque coup qui touche ») ; NULL si aucune |
| `ordre` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `materiau_armure`

Matériau d'armure : « Fiches des matières de la grille » (en-têtes de colonne de l'onglet Armures, 21 matières). Son type est celui de `materiau` et son ordre celui de sa `ressource` (colonnes retirées, migration 0151, E8 ; son prix en RO est ressource.prix_rf / 100 : migration 0172).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `stats_brut` | TEXT | oui |  | « +2AP +4AM » |
| `ap` | INTEGER | non |  | N de « +NAP » ; NULL si « AP » n'est pas écrit (la fiche compte 0) |
| `am` | INTEGER | non |  |  |
| `solidite` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `materiau_bouclier`

Matériau de bouclier : « Fiches des matières pour boucliers » (20 matières : pas de Peau). « Les matériaux n'ont pas les mêmes stats pour les boucliers par rapport aux armures. »

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `stats_brut` | TEXT | oui |  |  |
| `ap` | INTEGER | non |  |  |
| `am` | INTEGER | non |  |  |
| `solidite` | INTEGER | oui |  |  |
| `ordre` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `materiau`

La fiche d'un matériau sur la page « Composants » (décision R62, migration 0041 : « La table des matériaux de l'onglet Composants devient désormais la seule source de vérité ») : son type, d'après l'armure (« Léger, Intermédiaire, Lourd et autres pour tout ce qui ne rentre pas dans ces catégories » ; inutile pour l'arme). Une ligne par ressource de genre 'materiau' ; le type d'un matériau d'armure est aussi materiau_armure.type, que l'édition suit.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `type` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `gemme`

Gemmes précieuses (14, une par magie sauf le Potentiel Illimité : décision R160, « Il n'existe aucune gemme ni aucune piece élémentaire du PI » ; la contrainte gemme_sans_potentiel_illimite le refuse, migration 0078) : onglet Bâton magique (prix de la gemme entière) et onglet Accessoires (prix d'un QUART de gemme, « Chaque accessoire possède des morceaux de gemmes, ce sont des quarts de gemmes »). Qualités : commune (= « normal » / « classique »), raffinée, parfaite (= « Prix (Parfait) » / « parfaite »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `magie_id` | TEXT | oui | → magie.id, unique | gemme « liée à une magie » |
| `prix_commune_brut` | TEXT | non |  | Bâton magique : gemme entière |
| `prix_commune_rf` | INTEGER | non |  |  |
| `prix_raffinee_brut` | TEXT | non |  |  |
| `prix_raffinee_rf` | INTEGER | non |  |  |
| `prix_parfaite_brut` | TEXT | non |  |  |
| `prix_parfaite_rf` | INTEGER | non |  |  |
| `quart_commune_brut` | TEXT | non |  | Accessoires : quart de gemme |
| `quart_commune_rf` | INTEGER | non |  |  |
| `quart_raffinee_brut` | TEXT | non |  |  |
| `quart_raffinee_rf` | INTEGER | non |  |  |
| `quart_parfaite_brut` | TEXT | non |  |  |
| `quart_parfaite_rf` | INTEGER | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `bois`

Bois pour bâton magique (14, un par magie) : onglet Bâton magique › MATERIAUX NECESSAIRE PAR MAGIE (Bois : Matière, Description, Prix). Aucun bois du Potentiel Illimité (décision R160, étendue au bois par le propriétaire : « Oui, aucun bois du PI » ; « Même garde-fou que les gemmes : la base refuse un bois du PI et le site de dev ne le propose plus. ») : contrainte bois_sans_potentiel_illimite, migration 0078.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `magie_id` | TEXT | oui | → magie.id, unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `ingredient_alchimie`

Ingrédients d'alchimie (Google Doc « Alchimie » › Liste d'ingrédient : 5 tables Solvant, Essence, Amplificateur, Catalyseur, Stabilisateur). La catégorie est la rubrique de la ressource (`ressource.section`, en minuscules : solvant, essence, amplificateur, catalyseur, stabilisateur ; colonne retirée, migration 0151, E8).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `type` | TEXT | oui |  | colonne « Type » sans la mention « (majeur) » : « Fruit » ; l'écriture entière (« Fruit (majeur) ») se lit sur v_ingredient_alchimie (migration 0176) |
| `majeur` | INTEGER | oui |  | 1 si « (majeur) » : « utiles pour faire les potions ultimes » (sixième emplacement « Amplificateur majeur ») |
| `affinite_id` | TEXT | oui | → affinite.id | colonne « Affinité » (« Santé + Chakra ») ; son libellé se lit sur v_ingredient_alchimie (migration 0176) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `potion`

Potions (une ligne par palier : « Petite fiole rouge », « Grande huile givrante »…). Le prix est dans ressource.prix_*.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `famille` | TEXT | oui |  | famille de la recette (solvant : Fiole, Huile, Philtre, Remède ; sans solvant : alchimie primitive) |
| `rang` | INTEGER | oui |  | rang du palier dans la page (1 = premier tableau Prix/Niveau/Effet) |
| `niveau_id` | TEXT | oui | → niveau_alchimie.id | colonne « Niveau » |
| `effet` | TEXT | oui |  | colonne « Effet », lignes séparées par des retours à la ligne |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `potion_etat`

État d'altération cité par l'effet d'une potion : « Inflige gel 1 » (huiles) ou « Réduit d'un cran la brûlure » (remèdes).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK 1, → ressource.id |  |
| `etat_id` | TEXT | oui | PK 2, → etat.id |  |
| `action` | TEXT | oui | PK 3 | « Inflige … », « Réduit … cran(s) », « Soigne totalement … » |
| `valeur` | INTEGER | non |  | niveau infligé (« gel 1 » -> 1) ou nombre de crans retirés (« deux crans » -> 2) ; NULL pour « Soigne totalement » |
| `texte` | TEXT | oui |  | fragment de l'effet analysé |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `kit_alchimie`

Kits d'alchimie du Doc (table « Kit d'alchimie | Prix | Permet … »). Les kits de l'onglet « Équipement inventaire » (MATOS FABRICATION) ont d'autres noms et d'autres prix : ce sont d'autres ressources (genre 'materiel').

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | oui | PK, → ressource.id |  |
| `niveau_id` | TEXT | oui | → niveau_alchimie.id | niveau cité par « Permet … » : « Faire les recettes avancées ou moins » -> avance |
| `permet_brut` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `genre` | TEXT | oui | → ressource.genre | migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous |

### `fiole_verre`

Types de fioles de verre du Doc (table « Type de fiole en verre | Niveau | Nombre d'ingrédient »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/alchimie#fiole-verre:petite-fiole' |
| `nom` | TEXT | oui | unique | « Petite fiole » |
| `niveau_brut` | TEXT | oui |  | « Novice », « Expert, Maître » |
| `nb_ingredients_brut` | TEXT | oui |  | « 2 ingrédients », « 5 ou plus ingrédients » |
| `nb_ingredients_min` | INTEGER | oui |  | premier nombre du texte |
| `nb_ingredients_ou_plus` | INTEGER | oui |  | 1 si « ou plus » |
| `ordre` | INTEGER | oui | unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `recette`

Une recette = une façon d'obtenir un ou plusieurs produits. genre 'materiau' : « Fabrication (Pour obtenir une matière) » de l'onglet Armures (la table de l'onglet Bouclier est identique mot pour mot : pas de seconde ligne) ; genre 'alchimie' : table « Recette » d'une page de potions (une ligne de la table = une variante) ; `famille` obligatoire ; genre 'baton_magique' : « 1 Gemme <qualité> + 1 bois [magie] » d'un niveau de bâton (onglet Bâton magique).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | alchimie : '<page>#recette:<slug nom>:<variante>' ; matériaux : '…#recette:materiau:<matière>' ; bâtons : '…#recette:<magie>:<niveau>' |
| `genre` | TEXT | oui |  |  |
| `famille` | TEXT | non |  |  |
| `nom` | TEXT | oui |  | libellé de la source (titre de page ou de section, matière, « Sang › Niveau 1 ») |
| `variante` | INTEGER | non |  | alchimie : numéro de la ligne de la table « Recette » (1 s'il n'y en a qu'une) ; NULL pour les autres genres |
| `page_id` | TEXT | oui | → page.id |  |
| `texte_brut` | TEXT | non |  | recette telle qu'écrite quand c'est une phrase (« 10 minerais de fer + 1 charbon + Bas Fourneau ») |
| `produit_brut` | TEXT | non |  | produit tel qu'écrit quand il n'a pas de ligne ressource (« Bâton élémentaire vierge ») |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `recette_genre_test`

Le test d'artisanat d'un genre de recette (migration 0151, E8 : il était recopié sur chaque recette du genre ; constant par genre). « Test de Perception + Volonté » pour les bâtons magiques, « jet de FORCE + INTELLIGENCE » pour les matériaux ; l'alchimie n'en a pas (son test est celui du métier : pas de ligne).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `genre` | TEXT | oui | PK |  |
| `test_brut` | TEXT | oui |  | le test tel qu'écrit dans la source |
| `test_carac_1_id` | TEXT | oui | → caracteristique.id |  |
| `test_carac_2_id` | TEXT | oui | → caracteristique.id |  |

### `recette_produit`

Produits d'une recette (une page de potions : tous les paliers Petite … Ultime ; un matériau : lui-même).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `recette_id` | TEXT | oui | PK 1, → recette.id |  |
| `ressource_id` | TEXT | oui | PK 2, → ressource.id |  |
| `ordre` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `recette_ingredient`

Éléments d'une recette. `rang` = position (emplacement d'alchimie, ou terme séparé par « + » d'une phrase) ; `option` = alternative (« A ou B » : une ligne par option, comme classe_objet_depart). Deux formes, exclusives : * ressource_id : un élément nommé (« 10 minerais de fer », « Herbe rouge (Ingrédient précis) », « 1 gemme commune ») ; * affinite_id : exigence d'un emplacement d'alchimie (« Essence : Santé ») : n'importe quel ingrédient de la catégorie et de l'affinité. Alchimie : « Chaque ingrédient indiqué dans une recette représente deux unités de cet ingrédient » (règle du Doc, non recopiée dans chaque ligne : quantite NULL).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `recette_id` | TEXT | oui | PK 1, → recette.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `option` | INTEGER | oui | PK 3 |  |
| `texte` | TEXT | oui |  | fragment exact de la source |
| `role` | TEXT | non |  |  |
| `emplacement` | TEXT | non |  | en-tête de colonne tel qu'écrit (« Amplificateur 1 », « Amplificateur majeur ») ; alchimie seulement |
| `quantite` | INTEGER | non |  | « 10 » de « 10 minerais de fer » ; NULL si aucun nombre n'est écrit (« Bas Fourneau ») |
| `unite` | TEXT | non |  | « 2L acide » -> 2, 'L' |
| `qualite` | TEXT | non |  | gemmes des bâtons |
| `ressource_id` | TEXT | non | → ressource.id |  |
| `affinite_id` | TEXT | non | → affinite.id |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `baton_magique`

Bâtons magiques (onglet Bâton magique › « Bonus passifs » : 14 magies x 3 niveaux). La source ne leur donne pas de nom propre. Aucun bâton du Potentiel Illimité (décision R160 : il « n'a pas d'élement propre », ni gemme ni pièce élémentaire) : contrainte baton_magique_sans_potentiel_illimite, migration 0078.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/baton-magique#baton:feu:2' |
| `magie_id` | TEXT | oui | → magie.id |  |
| `niveau` | INTEGER | oui |  |  |
| `bonus_brut` | TEXT | oui |  | « Dégâts sort +6 », « ampli am = +2 am donné⏎protection = +5 dégâts bloqué » |
| `recette_id` | TEXT | oui | → recette.id, unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `metier`

Métiers (Google Doc « MÉTIER » : une page par métier, 72). `bonus_brut`, `artisanat_brut`, `equipement_brut`, `avantage_brut` sont les quatre champs de la page, tels qu'écrits (liens [[…]] et échappements Markdown retirés ; depuis la migration 0098, le lien « alchimie primitive » d'Alchimiste et d'Apothicaire y est la balise du mot-clé de sa page, « {{alchimie-primitive|alchimie primitive}} », dans `artisanat_brut` comme dans `artisanat_texte`, et le corps de leur page la rend : lib/corps-metiers.mjs#corpsDeMetier). Artisanat (décision R34) : un texte libre (ce que le métier fabrique, `artisanat_texte`) et deux caractéristiques (`test_carac_1_id`, `test_carac_2_id`) ; la compétence d'artisanat vaut 10 × la première + 10 × la seconde (regle_constante 'metier.artisanat_par_point_caracteristique'). Sur le site de dev, ce sont ces trois colonnes qui se modifient ; `artisanat_brut`, `test_brut` et `peut_fabriquer` en sont recalculés.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK, → page.id | id de la page : 'metiers/forgeron' |
| `nom` | TEXT | oui | unique | titre de la page : « Éleveur (choix animal) » |
| `nom_cle` | TEXT | oui | unique | normalize(nom) |
| `description` | TEXT | oui |  | « Description du métier » |
| `bonus_brut` | TEXT | oui |  | « Bonus » : « +3% Arme lourde OU Arme légère » |
| `artisanat_brut` | TEXT | oui |  | « Artisanat possible » entier : « Peut faire des armes métalliques [FORCE  + VOLONTÉ] » |
| `peut_fabriquer` | INTEGER | oui |  | 0 si « Artisanat possible : Rien » |
| `artisanat_texte` | TEXT | non |  | partie avant le crochet : « Peut faire des armes métalliques » ; NULL si « Rien » |
| `test_brut` | TEXT | non |  | contenu du crochet : « FORCE  + VOLONTÉ », « PERCEPTION x2 », « Artisanat SOCIAL + INTELLIGENCE » ; NULL si aucun |
| `test_carac_1_id` | TEXT | non | → caracteristique.id | les deux caractéristiques de la compétence d'artisanat (décision R34) : « CARAC + CARAC », |
| `test_carac_2_id` | TEXT | non | → caracteristique.id | « Artisanat CARAC + CARAC », et « CARAC x2 » = deux fois la même ; NULL sans crochet |
| `equipement_brut` | TEXT | oui |  | « Équipement supplémentaire possible » : « Kit de réparation d'arme, Maillet en fer » ; « Rien ». Ses objets de départ (décision R35) : metier_objet_depart |
| `avantage_brut` | TEXT | non |  | « Avantage possible » ; NULL si vide (Artisan) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `metier_bonus`

Bonus d'un métier : le champ « Bonus » découpé sur les virgules suivies d'un signe (« +3% Esquive, +3% Réflexe » -> 2 rangs ; « Diplomatie OU Intimidation » -> 2 options du même rang). `valeur`/`unite` ne sont renseignés que pour la forme « +N% Cible » ou « +N Cible » ; tout autre fragment garde son texte et valeur NULL. (0187, R366 : la cible et sa clé, redites de `competence_id` ou `attribut`, ne sont plus stockées.) Lien de règle (décision R33) : `competence_id` quand la cible est une compétence de la fiche (le bonus s'ajoute à son Acquis, au plus jusqu'au plafond : décision R38), `attribut` pour un attribut de la fiche : 'initiative' (« +N INI »), 'vitesse' (« +1 Vitesse au sol pour le sprint ») et 'vitesse_nage' (« +1 Vitesse nage ») (décision R37) ; « +N% dans une compétence sociale au choix » donne une option par compétence de la caractéristique Social. Un rang à plusieurs options liées est un choix, fait dans la fiche (personnage_metier_bonus).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `metier_id` | TEXT | oui | PK 1, → metier.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `option` | INTEGER | oui | PK 3 |  |
| `texte` | TEXT | oui |  | fragment exact |
| `valeur` | INTEGER | non |  | 3 de « +3% Esquive » |
| `unite` | TEXT | non |  | '%' si le nombre est suivi de « % » ; NULL sinon (« +1 INI ») |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `competence_id` | TEXT | non | → competence.id | compétence que le bonus augmente (Acquis), décision R33 |
| `attribut` | TEXT | non |  | attribut que le bonus augmente (décisions R33, R37) |

### `metier_recette_famille`

Familles de recettes qu'un métier dit pouvoir fabriquer : le champ « Artisanat possible » cite « fioles », « philtres », « remèdes », « huiles », « alchimie primitive ». Seuls ces cinq mots désignent une famille de recettes de la base ; les autres artisanats (« armes métalliques », « lingots »…) restent dans metier.artisanat_texte.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `metier_id` | TEXT | oui | PK 1, → metier.id |  |
| `famille` | TEXT | oui | PK 2 |  |
| `mot_source` | TEXT | oui |  | mot repéré dans le champ : « fioles », « alchimie primitive » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `metier_objet_depart`

Objets de départ d'un métier (décision R35 : l'« Équipement supplémentaire possible » s'ajoute à l'inventaire à la création du personnage) : le champ découpé comme l'inventaire de départ d'une classe (classe_objet_depart, lib/classe-champs.mjs#decouperInventaire) : un rang par objet séparé par « , », une option par « OU » (un choix, fait dans la fiche) ; « Rien » : aucun objet. Le texte reste tel qu'écrit (« Crochet (x3) ») ; objet_depart_id quand il est, sans « (xN) », le nom d'un objet du glossaire des inventaires de départ.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `metier_id` | TEXT | oui | PK 1, → metier.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `option` | INTEGER | oui | PK 3 |  |
| `texte` | TEXT | oui |  |  |
| `objet_depart_id` | TEXT | non | → objet_depart.id |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `arme`

Une ligne par arme listée (161 : 147 + 14 armes de monstres). Les colonnes typées sont extraites des clauses du texte d'effet (séparées par des virgules ou des retours à la ligne) ; une clause qui n'a pas exactement la forme attendue n'est pas interprétée (« +4 dégâts estoc » n'est PAS un bonus de dégâts : il ne vaut que pour l'estoc). Effet à plusieurs modes (« Ouvert = … » / « Fermé = … », « Une main = … » / « Deux main = … ») : une valeur n'est retenue que si TOUS les modes la donnent (Éventail : NULL, écart consigné). L'effet complet reste dans `effet`.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/armes#arme:<famille>:<slug du nom>' |
| `famille_id` | TEXT | oui | → arme_famille.id | bandeau sous lequel la ligne est écrite |
| `type_id` | TEXT | oui | → arme_type.id | 1re ligne de la cellule Catégorie (« Épée ») |
| `nom` | TEXT | oui |  | cellule Nom sans la mention de mains : « Flamberge » |
| `nom_cle` | TEXT | oui |  |  |
| `nom_brut` | TEXT | oui |  | cellule Nom entière : « Flamberge⏎(deux mains) » |
| `mains` | TEXT | non |  | « (une main) », « (deux mains) », « (une ou deux mains) » ; NULL si non écrit |
| `categorie_brut` | TEXT | oui |  | cellule Catégorie entière : « Épée⏎Arme Lourde » |
| `competence_brut` | TEXT | non |  | 2e ligne de la Catégorie : « Arme Lourde », « Arme Lourde/Légère », « Arc », « Arc / Arme Légère » |
| `cout_brut` | TEXT | non |  | colonne « Coût » / « Coût en plus/moins » : « 10 Ro » ; NULL pour les armes de monstres |
| `cout_ro` | INTEGER | non |  | N de « N Ro » |
| `effet` | TEXT | non |  | colonne « Effet » entière ; NULL pour les armes de monstres |
| `description` | TEXT | non |  | colonne « Description » |
| `de` | TEXT | non |  | dé PROPRE de l'arme (surcharge) : « D8 au lieu du D10 » / « tape dans le D6 » de l'effet ; NULL = celui de son type (arme_type.de, Pugilat : aucun) ; le dé effectif se lit COALESCE(arme.de, arme_type.de), v_arme (migration 0174) |
| `portee_min` | INTEGER | non |  | portée ÉCRITE dans l'effet (« 1 - 7 portée », « portée 1-2 », « la portée est de 2-3 ») ; NULL = non écrite : voir v_arme |
| `portee_max` | INTEGER | non |  |  |
| `bonus_degats` | INTEGER | non |  | clause « +N dégâts » / « -N dégâts » ; NULL si absente (la fiche compte 0) |
| `ignore_ap` | INTEGER | non |  | clause « ignore N AP » (« ignore N PA » dans la source) ; NULL si absente ou conditionnelle |
| `recharge` | TEXT | non |  |  |
| `solidite_fixee` | INTEGER | non |  | « 1 seul cran / point de solidité » -> 1 (les armes ont 2 crans de base, règle générale de l'onglet) |
| `solidite_delta` | INTEGER | non |  | « -1 cran de solidité » / « +1 cran de solidité » |
| `provenance_mot` | TEXT | non |  | « Origine Majin » / « Facture Fenrir » |
| `provenance` | TEXT | non |  | « Majin », « Temple du Sang », « inconnue » |
| `depart_possible` | INTEGER | oui |  | 1 : nom sur fond bleu dans la source (« Les armes en bleu sont les armes possible en arme de départ ») |
| `ordre` | INTEGER | oui |  | rang dans le bandeau |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `de_monstre` | INTEGER | oui |  | 1 : arme de monstre, rangée dans sa famille comme les autres, avec la mention (décision R517, migration 0201) |

### `arme_degats`

Types de dégâts de l'arme : première clause « Dégâts taille/estoc » (ou « dégâts de frappe » des bombes) -> 1 ligne par type. Les armes dont la clause n'a pas la forme attendue ou dont les modes divergent (Éventail : taille ouvert, estoc fermé) n'ont pas de ligne.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `arme_id` | TEXT | oui | PK 1, → arme.id |  |
| `type_degats` | TEXT | oui | PK 2 |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `arme_prerequis`

Minimums de caractéristique cités par l'effet : « 4 de Force minimum », « 3 de Force et Agilité minimum », « 5 d'Agilité obligatoire ». Pas de ligne = aucun minimum écrit (la fiche compte 1). Pour 5 armes la fiche lit 1 en Agilité alors que le texte dit 2 à 5 : la valeur du texte est conservée, l'écart est dans ecart_source.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `arme_id` | TEXT | oui | PK 1, → arme.id |  |
| `caracteristique_id` | TEXT | oui | PK 2, → caracteristique.id |  |
| `minimum` | INTEGER | oui |  |  |
| `exigence` | TEXT | non |  | mot écrit après la caractéristique ; NULL si aucun |
| `texte` | TEXT | oui |  | clause exacte |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `arme_elementaire`

Armes élémentaires (décision R401, migration 0165 : onglet « Pièces élémentaires », colonnes Q Magie, V Nom, AB Arme de base, AF Effet) : 42 armes, 3 par magie (les 14 magies sauf le Potentiel Illimité, décision R160 : contrainte arme_elementaire_sans_potentiel_illimite, migration 0078), chacune issue d'UNE arme de base du catalogue (arme_id) : « Il est nécessaire de posséder la bonne arme de base pour avoir sa version élémentaire » (contrôle de la fiche, pas de la base : l'inventaire est du texte libre). Remplace R167 côté armes (les armures restent sous R99, R165, R166 : armure_elementaire). Dégâts = dé de l'arme de base (arme.de) + bonus_degats + l'effet de la ligne d'amélioration (amelioration_equipement, cible 'arme') ; portée = celle du tableau (portee_min, portee_max) si elle y est écrite, sinon celle de l'arme de base ; solidité = piece_elementaire.solidite_base de regle_constante (4 crans) + bonus_cran de la ligne d'amélioration. Types de dégâts physiques : ceux du tableau (arme_elementaire_degats), puis celui de la magie. Compétence : arme_elementaire_type_competence, selon le type de l'arme de base (arme.type_id). Nom, magie, arme de base, mention « (deux mains) » et effet : tels que dans le tableau.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/pieces-elementaires#arme-elementaire:<arme de base>:<magie>' |
| `arme_id` | TEXT | oui | → arme.id | l'arme de base (colonne « Arme de base ») : la seule qui se transforme en celle-ci |
| `magie_id` | TEXT | oui | → magie.id | colonne « Magie » (SANG, ARCANE, … OMBRE) |
| `nom` | TEXT | oui |  | « Pugilat de grenat », sans la mention « (deux mains) » |
| `deux_mains` | INTEGER | oui |  | 1 : le nom du tableau porte « (deux mains) » ; 0 sinon (aucune mention) |
| `bonus_degats` | INTEGER | oui |  | N de « +N dégâts » de l'effet : remplace le « +8 » de R167 |
| `portee_min` | INTEGER | non |  | portée ÉCRITE dans l'effet (« 2 - 13 portée », « portée 1-2 ») ; NULL = celle de l'arme de base |
| `portee_max` | INTEGER | non |  |  |
| `effet_brut` | TEXT | oui |  | 1re ligne de la case Effet telle qu'écrite : « Dégâts frappe, +13 dégâts, … » |
| `capacite_nom` | TEXT | non |  | 2e ligne : « Exanguination » de « Exanguination (passif) : … » |
| `capacite_mode` | TEXT | non |  | le mot entre parenthèses, en minuscules |
| `capacite_texte` | TEXT | non |  | ce qui suit « : » |
| `ordre` | INTEGER | oui |  | rang dans le tableau |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `arme_elementaire_degats`

Type(s) de dégâts physiques d'une arme élémentaire, ceux que le tableau écrit (« Dégâts frappe », « taille/estoc » : une ligne par type) ; celui de sa magie s'y ajoute (arme_elementaire.magie_id, qui n'est pas ici). Le porteur n'en choisit plus (R401 : les bombes perdent le choix).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `arme_elementaire_id` | TEXT | oui | PK 1, → arme_elementaire.id |  |
| `type_degats` | TEXT | oui | PK 2 | comme arme_degats.type_degats |

### `arme_elementaire_type_competence`

Compétence d'une arme élémentaire, au choix du porteur parmi celles du TYPE de son arme de base (arme.type_id ; R401 : « la métamorphose s'adapte au porteur », R167, migration 0081 : « Mêlée / arme de jets / bombes => Légère / Lourde, Arc => Arc / Légère, Arbalète => Arbalète »). Une ligne par compétence possible ; depuis 0165, la clé est arme_type(id) (et non plus un type élémentaire, retiré).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `type_id` | TEXT | oui | PK 1, → arme_type.id |  |
| `competence_id` | TEXT | oui | PK 2, → competence.id |  |

### `armure_emplacement`

Emplacements d'armure = onglet Armures › FABRICATION (« Armure | Coût ») : Armure Complète, Casque, Torse, Bras Gauche, Bras Droit, Jambe Gauche, Jambe Droit (coquille de la source), Bouclier. La source ne donne pas d'AP/AM par emplacement : une armure a UNE valeur (la fiche la recopie sur les six pièces) ; seul le coût de fabrication varie par pièce.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'armure-complete', 'casque', 'torse', 'bras-gauche', 'bras-droit', 'jambe-gauche', 'jambe-droit', 'bouclier' |
| `nom` | TEXT | oui | unique | tel qu'écrit : « Jambe Droit » |
| `cout_brut` | TEXT | oui |  | « 150 RF / 1,5 RO », « 250 RF / Classe » |
| `cout_rf` | INTEGER | non |  | NULL pour « 250 RF / Classe » (dépend de la classe) |
| `ordre` | INTEGER | oui | unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `armure`

Armures : 231 combinaisons de deux matières (grille matière x matière de l'onglet Armures) + 11 armures particulières (vêtements, cottes de mailles, armure montagne, armures de familiers). Décision R207 (1), E6 (migration 0105) : le type, l'AP, l'AM et le prix d'une combinaison se calculent d'après ses deux matériaux : type = le plus lourd (materiau_armure.type) ; ap, am = la somme de ceux des deux matériaux (R75) ; prix = « Armure Complète » (armure_emplacement 'armure-complete') + regle_constante 'armure.unites_par_materiau' (6) x le prix de chaque matériau (ressource, R62 ; R93). Une armure particulière garde ses valeurs écrites (R80). Registres : data/migrations/0105-r207-armures-boucliers-et-fabrication.json (AP, AM), 0108-r207-prix-des-armures.json (prix).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/armures#armure:peau-peau', '…#armure:cuir-peau', '…#armure:tenue-du-flagelleur' |
| `sorte` | TEXT | oui |  |  |
| `nom` | TEXT | oui |  | « Armure Cuir/Peau », « Cotte de maille (Fer) » |
| `nom_cle` | TEXT | oui |  |  |
| `materiau_ligne_id` | TEXT | non | → materiau_armure.ressource_id | combinaison : matière en tête de ligne de la grille (migration 0148 : une matière d'armure, plus une ressource quelconque) |
| `materiau_colonne_id` | TEXT | non | → materiau_armure.ressource_id | combinaison : matière en tête de colonne |
| `type` | TEXT | oui |  |  |
| `prix` | REAL | non |  | « Prix : 2 050 » -> 2050.0 ; « ???? » -> NULL ; en RO (R79, R207 (2)) |
| `prix_brut` | TEXT | non |  |  |
| `stats_brut` | TEXT | oui |  | « +10AP +14AM », « Aucune » |
| `ap` | INTEGER | non |  | N de « +NAP » ; NULL si AP n'est pas écrit (« Aucune » aussi) : la fiche compte 0 |
| `am` | INTEGER | non |  |  |
| `solidite` | INTEGER | oui |  |  |
| `solidite_uni` | INTEGER | non |  | 1 pour « Solidité uni : N » (« Si un cran de solidité est perdu, c'est TOUTE l'armure qui est abîmée ») ; NULL pour « Solidité : N » |
| `resistance_brut` | TEXT | non |  | « x2 Frappe », « Taille » ; NULL pour les armures particulières |
| `faiblesse_brut` | TEXT | non |  |  |
| `effet` | TEXT | non |  | « Effet : … » des armures particulières (« Aucun », « Rien » conservés) |
| `ordre` | INTEGER | oui | unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `armure_degats`

Résistances et faiblesses d'une armure : « Résistance : x2 Frappe », « Faiblesse : Estoc/Frappe » -> une ligne par type de dégâts. Le sens de « x2 » n'est pas défini par la source : le multiplicateur est conservé tel quel.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `armure_id` | TEXT | oui | PK 1, → armure.id |  |
| `sens` | TEXT | oui | PK 2 | même vocabulaire que magie_resistance |
| `sens_brut` | TEXT | oui |  | « Résistance » / « Faiblesse » tel qu'écrit dans la fiche d'armure |
| `type_degats` | TEXT | oui | PK 3 |  |
| `multiplicateur` | INTEGER | non |  | 2 de « x2 » ; NULL si non écrit |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `armure_elementaire`

Armures élémentaires (onglet Pièces élémentaires : 4 catégories x 14 éléments = 56) : vêtement, armure légère, intermédiaire, lourde. Les 14 éléments sont les magies sauf le Potentiel Illimité (décision R160 : aucune pièce élémentaire du PI) : contrainte armure_elementaire_sans_potentiel_illimite, migration 0078.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/pieces-elementaires#armure-elementaire:leger:sang' |
| `categorie` | TEXT | oui |  |  |
| `magie_id` | TEXT | oui | → magie.id |  |
| `colonne_brut` | TEXT | oui |  |  |
| `nom` | TEXT | oui |  | « Garde coeur », « Tissu du saigneur » |
| `ap` | INTEGER | non |  | « 7.0 » -> 7 |
| `am` | INTEGER | non |  |  |
| `effets_brut` | TEXT | oui |  | cellule « Effet(s) » entière (lignes « - … ») |
| `ordre` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `armure_elementaire_effet`

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `armure_elementaire_id` | TEXT | oui | PK 1, → armure_elementaire.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `texte` | TEXT | oui |  | une ligne « - … » sans le tiret |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `bouclier_classe`

Classes de boucliers (onglet Bouclier › « Classes de boucliers » : Bocle, Targe, Bouclier Rond, Écu, Pavoi).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'bocle', 'targe', 'bouclier-rond', 'ecu', 'pavoi' |
| `nom` | TEXT | oui | unique |  |
| `classe` | INTEGER | oui | unique | « Catégorie : Classe 4 » : un bouclier de classe 4 demande 4 matériaux |
| `prix` | REAL | oui |  | « Prix : 2,5 » (unité non écrite ; « Coût (RO) : 2,5 / Classe » dans FABRICATION) |
| `prix_brut` | TEXT | oui |  |  |
| `categorie_brut` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `bouclier_poids`

Poids de boucliers (onglet Bouclier, liste « Léger / Moyen / Lourd / Très lourd » sous la mention « A refaire » : « il est necessaire d'avoir le score de Force ou plus »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'leger', 'moyen', 'lourd', 'tres-lourd' |
| `nom` | TEXT | oui | unique |  |
| `force_min` | INTEGER | oui |  |  |
| `force_brut` | TEXT | oui |  | « 1 de Force minimum » |
| `ordre` | INTEGER | oui | unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `bouclier`

Boucliers préfabriqués (100 : 5 classes x 20 matériaux). Le poids de chacun est la couleur de fond de sa case dans l'onglet (vert Léger, jaune Moyen, orange Lourd, rouge Très lourd : décision R92, migration 0054) ; la liste des poids elle-même n'est pas reliée aux classes : aucun lien n'est déduit. Décision R207 (1), E6 (migration 0105) : ap, am = classe x AP ou AM du matériau (materiau_bouclier) ; prix = classe x prix du matériau (ressource, R62) + le prix de sa forme (bouclier_classe.prix, RO par classe : « Coût (RO) : 2,5 / Classe » ; R49, R79). « 250 RF / Classe » d'armure_emplacement 'bouclier' n'en est qu'une autre écriture.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/bouclier#bouclier:ecu:fer-noir' |
| `classe_id` | TEXT | oui | → bouclier_classe.id |  |
| `materiau_id` | TEXT | oui | → materiau_bouclier.ressource_id | migration 0148 : une matière de bouclier, plus une ressource quelconque |
| `nom` | TEXT | oui |  | « Bocle Corne » (sic : la matière s'écrit Corne/Os ailleurs) |
| `prix` | REAL | non |  | en RO (R79) ; « Prix : » vide du Bouclier Rond Argent : le prix calculé (R207, migration 0105) |
| `prix_brut` | TEXT | non |  |  |
| `defense_brut` | TEXT | oui |  | « +20AP +25AM » |
| `ap` | INTEGER | non |  |  |
| `am` | INTEGER | non |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `poids_id` | TEXT | non | → bouclier_poids.id | la couleur de fond de la case du bouclier dans l'onglet (décision R92) ; NULL = pas de couleur dans la source |

### `amelioration_cible`

Les quatre tableaux d'améliorations (migration 0155, constat E1 de la relecture du 2026-12-14) : la cible d'un niveau d'amélioration et la page qui porte son tableau (constante par cible : les niveaux de la cible 'arme' sont tous sur ressources/armes). `amelioration_equipement.cible` vise cette table ; la page d'un niveau se lit ici, plus sur chaque ligne. `ordre` : celui des tableaux (arme, armure, bouclier, armure élémentaire). Les totaux de chaque tableau ne s'écrivent plus (décision R380) : la vue v_amelioration_total les calcule.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'arme', 'armure', 'bouclier', 'armure_elementaire' |
| `page_id` | TEXT | oui | → page.id |  |
| `ordre` | INTEGER | oui | unique |  |

### `amelioration_equipement`

Améliorations (+1 à +10) : armes (Armes et Pièces élémentaires), armures (Armures), boucliers (Bouclier), armures élémentaires (Pièces élémentaires). Les coûts sont écrits « 20 RO », « 1 Matériel + 50 RO », « 100 + 1 Matériau », « 100.0 », « 2 gemmes communes », « 1 pièce élémentaire », les effets « +2 dégâts », « +10 dégâts, +1 cran de solidité », « +4 AP/AM », « +2 AP, +1 cran de solidité ». Armes : UN tableau pour l'arme du catalogue et l'arme élémentaire (décision R167, migration 0081 : « il faudrai mélanger les deux tableaux d'amélioration (dans la DB uniquement) pour avoir "Niveau|Coût matériel|Coût élémentaire| effet" ») : une ligne par niveau, de cible 'arme', qui garde l'id de la ligne de l'onglet Armes ; son coût matériel (cout_brut, cout_ro, cout_materiaux : Armes › O35:T53), son coût élémentaire (cout_elementaire_brut, cout_gemmes, cout_gemmes_qualite, cout_pieces_elementaires : Pièces élémentaires › A60:F78, les deux plages dans source_ref) et son effet, le même dans les deux tableaux niveau par niveau (dégâts, crans ; épinglé par client/test/db-armes-elementaires.test.mjs). R167 : le coût est cumulatif (du 0 au +N, les lignes 1 à N), l'effet est celui de la ligne ; les gemmes sont celles de la magie de l'arme élémentaire (gemme.magie_id). Les dix lignes 'arme_elementaire' (ids '…/pieces-elementaires#amelioration:arme-elementaire:N') sont fondues ici.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | '<page>#amelioration:<cible>:<niveau>' |
| `cible` | TEXT | oui | → amelioration_cible.id |  |
| `niveau` | INTEGER | oui |  |  |
| `cout_brut` | TEXT | oui |  | le coût écrit ; d'une arme : le coût matériel (« 1 Matériel + 50 RO ») |
| `cout_ro` | INTEGER | non |  | montant en RO écrit dans le coût ; NULL si le coût n'en contient pas |
| `cout_materiaux` | INTEGER | non |  | nombre de « Matériel(s) » / « Matériau(x) » |
| `cout_gemmes` | INTEGER | non |  |  |
| `cout_gemmes_qualite` | TEXT | non |  |  |
| `cout_pieces_elementaires` | INTEGER | non |  |  |
| `effet_brut` | TEXT | oui |  |  |
| `bonus_degats` | INTEGER | non |  |  |
| `bonus_ap` | INTEGER | non |  |  |
| `bonus_am` | INTEGER | non |  |  |
| `bonus_cran` | INTEGER | non |  | crans de solidité gagnés (« +2 cran de solidité » -> 2) |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `cout_elementaire_brut` | TEXT | non |  | d'une arme (et d'elle seule) : le coût élémentaire tel qu'écrit dans l'onglet Pièces élémentaires (« 2 gemmes communes », « 1 pièce élémentaire ») |

### `accessoire_emplacement`

Étape 1 de la création (1d4) : emplacement de l'accessoire.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'tete', 'collier', 'anneau', 'bracelet' |
| `nom` | TEXT | oui | unique | « Tête », « Collier », « Anneau », « Bracelet » |
| `jet` | INTEGER | oui | unique | résultat du 1d4 |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `accessoire_propriete`

Étape 2 (1d100) : propriété de l'accessoire. 8 plages : 1-5 Caractéristique, 6-20 Compétence, 21-35 Attributs, 36-50 Attaque, 51-66 Défense, 67-80 Jet de dé, 81-95 Autre, 96-100 Malédiction.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'caracteristique', 'competence', 'attributs', 'attaque', 'defense', 'jet-de-de', 'autre', 'malediction' |
| `nom` | TEXT | oui | unique | « Caractéristique », « Jet de dé » |
| `jet_min` | INTEGER | oui |  |  |
| `jet_max` | INTEGER | oui |  |  |
| `ordre` | INTEGER | oui | unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `accessoire_effet`

Étape 3 : effets possibles, par propriété (« SI CARACTERISTIQUE / COMPETENCE / ATTRIBUTS / ATTAQUE / DÉFENSE / JET DE DÉS / AUTRE »). Caractéristique : 6 lignes (1d6). Compétence : 6 caractéristiques x 4 niveaux (1d6 puis 1d20 « bonus d'acquis » 1-5 %, 6-10 %…). Autres : 20 lignes (1d20), dont la ligne « MALÉDICTION » (jet 10) et quelques lignes vides. Ce que l'effet change (la caractéristique tirée d'une propriété Caractéristique ou Compétence, la valeur et la cible d'un attribut « +N Santé ») est dans accessoire_effet_cible (colonnes caracteristique_id, bonus_cible et bonus_valeur retirées, migration 0151, E4).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/accessoires#effet:attributs:5', '…#effet:caracteristique:force', '…#effet:competence:force:2' |
| `propriete_id` | TEXT | oui | → accessoire_propriete.id |  |
| `jet` | INTEGER | oui |  | résultat du dé de la table (1d6 ou 1d20) |
| `libelle` | TEXT | non |  | cellule « Effet » : « +25 Santé », « Force », « Compétence F » ; NULL si la ligne est vide dans la source |
| `niveau` | INTEGER | non |  | « Niveau 4 » -> 4 ; NULL si « Niveau ? » ou vide |
| `niveau_brut` | TEXT | non |  |  |
| `bonus_min` | INTEGER | non |  | compétence : « 6% -10% » -> 6 |
| `bonus_max` | INTEGER | non |  | compétence : -> 10 |
| `gemmes_brut` | TEXT | non |  | « Grenat + Malachite », « Onix + Grenat/Malachite » ; NULL si vide |
| `prix_brut` | TEXT | non |  | « 189 Ro », « A calculer », « ? » |
| `prix_ro` | INTEGER | non |  | N de « N Ro » ; NULL pour « A calculer » / « ? » |
| `malediction` | INTEGER | oui |  | 1 pour la ligne « MALÉDICTION » |
| `ordre` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `usage` | TEXT | non |  | rappel sous les dons de la fiche (décision R54, migration 0037) : 'action' = effet écrit « (Action) … » ; 'limite' = usage compté (« 1 fois par combat », « l'objet se brise »…) |

### `accessoire_effet_gemme`

Gemmes d'un effet d'accessoire (« Grenat + Malachite » : 2 rangs ; « Grenat/Malachite » ou « Turquoise ou + Perle ou … » : options d'un même rang). `nom_source` = écriture de la source ; les coquilles (Gyspe, Emmeraude, Diament rose, Onyx) sont rapprochées du nom de gemme (liste fermée du chargeur, chaque rapprochement est dans ecart_source).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `effet_id` | TEXT | oui | PK 1, → accessoire_effet.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `option` | INTEGER | oui | PK 3 |  |
| `gemme_id` | TEXT | oui | → gemme.ressource_id | migration 0148 : une gemme, plus une ressource quelconque |
| `nom_source` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `accessoire_effet_cible`

Ce que l'effet d'un accessoire change sur la fiche de personnage (demande du propriétaire, migration 0037 ; « une table adaptée, à l'instar des armes » : comme arme_degats, tirée de l'effet écrit par client/src/lib/accessoire-champs.mjs, que test/accessoire-champs.test.mjs rejoue sur toute la base). Une ligne par valeur que l'effet écrit sans ambiguïté ; un effet qui ne change aucune valeur de la fiche n'a pas de ligne. Décision R54 : Caractéristique = +1 à cette caractéristique (plafonné à 4 et aux bornes de la race) ; Compétence = la valeur tirée (personnage_accessoire.valeur) en Acquis d'UNE compétence de cette caractéristique, choisie dans la fiche ; « Dégâts magie » : les sorts d'attaque. Malédiction : la valeur change de signe. cible : caracteristique, competence (cible_id = la caractéristique), sante, chakra, barriere, initiative, vitesse, barre4_max (sang ou âme), armure_ap, armure_am (de base), degats_physiques (toutes les armes), degats_magie (sorts d'attaque), degats_famille (une famille d'armes choisie), portee_distance, portee_sorts, maitrise_arme (points, sur une famille choisie : R151, migration 0076), mode_hyper_tours, resistance (cible_id = une magie ou une altération d'état : un cran), cran_des_sorts (le dé des sorts d'un cran), de_maximum (un dé de dégâts au maximum), des_soins (un dé de plus aux soins) : décision R102, migration 0061 valeur : NULL = la valeur tirée de l'accessoire (compétence) choix : 1 = la cible exacte se choisit dans la fiche (personnage_accessoire.competence_id ; .arme_famille_id pour degats_famille et, depuis la migration 0076, maitrise_arme : « Un point de maîtrise d'arme », dont la famille se choisit, R151)

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `effet_id` | TEXT | oui | PK 1, → accessoire_effet.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `cible` | TEXT | oui |  |  |
| `cible_id` | TEXT | non |  |  |
| `valeur` | INTEGER | non |  |  |
| `choix` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `accessoire_monture`

Montures d'accessoires (onglet Accessoires › Monture : 5 niveaux ; « Un lingot permet de faire 2 montures d'anneau, 2 de collier… »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `niveau` | INTEGER | oui | PK |  |
| `materiau_id` | TEXT | oui | → materiau.ressource_id | « Fer », « Argent », « Bronze », « Or », « Mythril » ; migration 0148 : un matériau, plus une ressource quelconque |
| `prix_brut` | TEXT | oui |  | « 5 Ro » |
| `prix_ro` | INTEGER | non |  |  |
| `effet_brut` | TEXT | oui |  | « Petit effet » … « Effet suprème » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `familier`

Familiers (onglet Familiers : petits familiers, gros familiers, montures).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/familiers#familier:petit:chat' |
| `categorie` | TEXT | oui |  |  |
| `nom` | TEXT | oui |  |  |
| `nom_cle` | TEXT | oui |  |  |
| `effet_brut` | TEXT | non |  | colonne « Effet » (petits familiers seulement) entière |
| `description` | TEXT | oui |  |  |
| `ordre` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `familier_effet`

Effets d'un petit familier : une ligne « - … » de la cellule « Effet » = une ligne.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `familier_id` | TEXT | oui | PK 1, → familier.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `texte` | TEXT | oui |  | sans le tiret : « +5% Vie en nature » |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `batiment`

Bâtiments standard (onglet Maison › BATIMENT STANDARD). Les matériaux de construction (Bois, Pierre, Brique) sont des ressources (genre 'materiau_construction').

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/maison#batiment:manoir' |
| `nom` | TEXT | oui | unique |  |
| `surface_brut` | TEXT | oui |  | « 600 mètres² » |
| `surface_m2` | INTEGER | non |  |  |
| `materiaux_brut` | TEXT | oui |  | « 80 000 kg » |
| `materiaux_kg` | INTEGER | non |  |  |
| `prix_brut` | TEXT | oui |  | « 40 000 - 50 000 Ro » |
| `prix_min_ro` | INTEGER | non |  |  |
| `prix_max_ro` | INTEGER | non |  |  |
| `description` | TEXT | oui |  |  |
| `ordre` | INTEGER | oui | unique |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `machine_guerre`

Machines de guerre et de siège (onglet « Machine de GuerreSiège » : ATTAQUE AU SOL, ATTAQUE AU MUR, DEFENSE AU SOL).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/machine-de-guerresiege#machine:attaque-au-sol:belier' |
| `categorie` | TEXT | oui |  |  |
| `nom` | TEXT | oui |  |  |
| `description` | TEXT | oui |  |  |
| `effet` | TEXT | oui |  |  |
| `degats` | INTEGER | non |  | N de « N dégâts » / « N points de dégâts » quand l'effet n'en cite qu'un seul |
| `points_de_vie` | INTEGER | non |  | N de « Possède N points de vie » |
| `ordre` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |

### `maladie`

Maladies : onglet « Maladie » (une ligne par maladie) et gabarit « Maladie V2 » (une seule maladie, Fièvre des marais, avec des champs en plus).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | 'ressources/maladie#maladie:botulisme-bleu', 'ressources/fievre-des-marais#maladie:fievre-des-marais' |
| `version` | TEXT | oui |  |  |
| `nom` | TEXT | oui |  |  |
| `nom_cle` | TEXT | oui |  |  |
| `effets` | TEXT | non |  | champ « Effets » entier (retours à la ligne conservés) |
| `nature` | TEXT | non |  |  |
| `lieu_contraction` | TEXT | non |  | « Où le contracter ? » |
| `incubation_brut` | TEXT | non |  | « 24h à 72h », « 72 heures » |
| `incubation_h_min` | INTEGER | non |  | heures, seulement pour « Nh » / « N heures » / « Nh à Mh » |
| `incubation_h_max` | INTEGER | non |  |  |
| `soin_methode_brut` | TEXT | non |  | champ « Méthode de soin » entier |
| `temps_soin_brut` | TEXT | non |  | champ « Temps de soin » entier |
| `conseil` | TEXT | non |  | gabarit V2 : champ « Conseil » |
| `description` | TEXT | non |  | gabarit V2 : cellule A5 entière (description, symptômes, puis les trois lignes « Race … : ») |
| `race_plus_sensible` | TEXT | non |  | gabarit V2 : ligne « Race plus sensible : X » de A5 (X tel qu'écrit : « Aucune ») ; NULL hors V2 |
| `race_resistante` | TEXT | non |  |  |
| `race_immunisee` | TEXT | non |  |  |
| `ordre` | INTEGER | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |
| `remarque` | TEXT | non |  | remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne |
| `page_id` | TEXT | non | → page.id | la page de la maladie : « ressources/maladie » (la liste) ou « ressources/fievre-des-marais » (migration 0157 ; lue par v_page_entite) |

### `maladie_methode`

Listes du champ « Méthode de contraction » et « Méthode de soin » (lignes « - … » ou texte unique).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `maladie_id` | TEXT | oui | PK 1, → maladie.id |  |
| `sorte` | TEXT | oui | PK 2 |  |
| `rang` | INTEGER | oui | PK 3 |  |
| `texte` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `objet_legendaire`

OBJET_LEGENDAIRE : ce que fait en jeu un objet légendaire (rubrique « Objets légendaires », migration 0203, demande du propriétaire). Une ligne par objet ; son nom, son adresse et son lore sont ceux de sa page du Codex (page.titre, page.corps_md), rien n'est recopié. Les textes acceptent les mots-clés « {{…}} » ; une colonne facultative vide vaut NULL.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `page_id` | TEXT | oui | PK, → page.id | la page du Codex de l'objet |
| `categorie` | TEXT | oui |  | arme ou autre objet |
| `figure` | TEXT | non |  | dessin propre de l'écu ; NULL : ses seules magies |
| `arme_origine` | TEXT | non |  | légende du choix de l'arme d'origine ; remplie, la fiche propose les armes |
| `lore_origine` | TEXT | non |  | ligne « Origine » en tête du lore |
| `lore_rarete` | TEXT | non |  | ligne « Rareté » en tête du lore |
| `lore_statut` | TEXT | non |  | ligne « Statut » en tête du lore |
| `mode_super_effet` | TEXT | non |  | effet du Mode Super de l'objet ; NULL : « à écrire » |
| `mode_super_apparence` | TEXT | non |  | apparence de l'objet en Mode Super |
| `illustration` | TEXT | non |  | dessin de l'objet : galerie_image.id d'une illustration, sans clé étrangère (la galerie est propre à chaque site) ; posé par un lot de changements, comme figure : pas de champ sur le site (migration 0204) |

### `objet_legendaire_magie`

Magies d'un objet légendaire, dans l'ordre de ses écus (migration 0203) ; une magie une seule fois par objet.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `page_id` | TEXT | oui | PK 1, → objet_legendaire.page_id | l'objet |
| `rang` | INTEGER | oui | PK 2 | ordre des écus |
| `magie_id` | TEXT | oui | → magie.id | la magie |

### `objet_legendaire_bloc`

Ce que fait un objet légendaire, en blocs (migration 0203). Le rang 1 est l'objet lui-même, sans titre ; les suivants ont un titre : une forme, une phase, une liste. Les caractéristiques sont des textes, tels que le document les écrit (aucun nombre calculé) ; vide vaut NULL.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `page_id` | TEXT | oui | PK 1, → objet_legendaire.page_id | l'objet |
| `rang` | INTEGER | oui | PK 2 | ordre des blocs ; 1 : l'objet lui-même. Le rang d'un bloc ne change plus : des fiches le citent (personnage_arme, R524) |
| `titre` | TEXT | non |  | titre du bloc ; NULL au seul rang 1 |
| `mode_super` | INTEGER | oui |  | 1 : la forme prise en Mode Super (encart du Mode Super), jamais au rang 1 |
| `type_objet` | TEXT | non |  | type, sous le nom |
| `degats` | TEXT | non |  | dégâts |
| `bonus` | TEXT | non |  | bonus |
| `solidite` | TEXT | non |  | solidité |
| `competence` | TEXT | non |  | compétence d'arme |
| `magie_requise` | TEXT | non |  | magie requise |
| `element` | TEXT | non |  | « Tape dans l'élément » |
| `alignement` | TEXT | non |  | alignement |
| `prise` | TEXT | non |  | prise en main |
| `bouclier` | TEXT | non |  | bouclier |
| `poids` | TEXT | non |  | poids |
| `texte` | TEXT | non |  | effets : une puce « - » par ligne, ou des paragraphes |
| `famille_id` | TEXT | non | → arme_famille.id | famille d'arme (dé et maîtrise), modifiable par le tag de la fiche ; NULL : pas une arme, ou arme d'origine à choisir (migration 0205) |

## 10. TRANSVERSAL : écarts entre sources

### `ecart_source`

Écarts constatés entre deux sources, ou anomalies d'une source (coquille, prix incohérent, forme non reconnue). AUCUNE correction n'est appliquée : la valeur retenue reste dans la colonne typée de l'entité, l'autre est ici avec sa source. Calculés par l'importeur, jamais saisis. source_a = la source dont la valeur est dans la table typée ; source_b = l'autre source, NULL pour une anomalie interne à source_a. `id` est la clé naturelle écrite en clair (CHECK) : entite_table:entite_id:champ:nature:source_a[:source_b].

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `entite_table` | TEXT | oui |  |  |
| `entite_id` | TEXT | oui |  |  |
| `champ` | TEXT | oui |  | colonne ou notion concernée |
| `nature` | TEXT | oui |  |  |
| `source_a` | TEXT | oui |  | 'fiche', 'guide', 'v8', 'modes', 'ressources_craft'… |
| `valeur_a` | TEXT | non |  |  |
| `source_b` | TEXT | non |  |  |
| `valeur_b` | TEXT | non |  |  |
| `detail` | TEXT | oui |  |  |
| `origine` | TEXT | oui | → famille.id |  |
| `source_ref` | TEXT | oui |  |  |

### `correction`

Corrections de coquilles et de fautes d'orthographe : TRACE MIROIR du registre versionné `tools/sheets/corrections.json` (décision du propriétaire : le registre est la source, il est appliqué au dump AVANT les extracteurs par `tools/sheets/corriger-dump.py` ; les colonnes typées, les *_brut et les index plein texte portent donc déjà le texte corrigé). La table n'est jamais saisie à la main : l'importeur de la famille qui lit le dump la remplit (`Famille.corrections(registre)`, `origine` = cette famille) et elle est effacée / recréée avec elle. Elle permet de répondre « qu'a-t-on corrigé, où, pourquoi, et quel était le texte d'origine ? » sans rouvrir le classeur. Colonnes alignées sur le registre. dump = section du registre (classes-v7, magie-v8, les-races, les-races-annexes, fiche-auto-v15, ressources-craft, invocation, mode-hyper, races-index) champ = 'v' (valeur de la cellule) ou 'note' (note de la cellule) ; occurrences = nombre de remplacements attendus dans la cellule. Garde-fous (db:check) : `avant` ne figure plus dans une table typée dont la `source_ref` couvre la cellule ; les chiffres, dés et signes de `avant` et `apres` sont identiques (une correction n'est jamais une règle).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `dump` | TEXT | oui | PK 1 |  |
| `classeur` | TEXT | oui |  | libellé du classeur : « Classe Maverick V7 » |
| `onglet` | TEXT | oui | PK 2 |  |
| `cellule` | TEXT | oui | PK 3 |  |
| `champ` | TEXT | oui | PK 4 |  |
| `avant` | TEXT | oui | PK 5 | extrait EXACT de la source |
| `apres` | TEXT | oui |  |  |
| `occurrences` | INTEGER | oui |  |  |
| `nature` | TEXT | oui |  |  |
| `note` | TEXT | oui |  | pourquoi (le propriétaire confirme / la bannière dit…) |
| `origine` | TEXT | oui | → famille.id | famille dont l'importeur lit le dump corrigé |
| `source_ref` | TEXT | oui |  | « Classe Maverick V7 › Mercenaire › AC22 » (même forme que les autres source_ref) |

## 12. VUES (toujours à jour : rien à recalculer)

### `v_page_entite`

*vue*

La page de chaque élément (migration 0157), sans la colonne `origine` : l'unique forme de la page d'un élément (la table page_entite est retirée, 0159), calculée de la structure des éléments par quatre voies. 1. id partagé : l'élément a l'id de sa page (capacite, classe, creature, invocation, magie, metier, race) ; principale = 1. 2. clé étrangère vers l'élément parent qui a sa page (sort.magie_id, specialite.classe_id, ethnie.race_id, race_don.race_id, creature_attaque / creature_capacite .creature_id, invocation_bloc / invocation_capacite_commune.invocation_id, magie_specialisation.magie_id) ; amelioration_equipement : la page de sa cible. 3. page constante de la table : page_table (cf. ci-dessus). 4. colonne page_id de la table (ressource, recette, regle_constante, mode_texte, maladie). principale : 1 pour la voie 1 et pour la maladie seule sur sa page, 0 ailleurs. Lecture par (entite_table, entite_id) : le branchement de la table seul répond ; par page_id : chaque voie lit sa clé (index), les tables à page constante ne sont lues que si leur page est celle demandée, et les 25 niveaux d'amélioration se parcourent (leur page est celle de leur cible). Une table qui n'est pas dans page_table n'a pas de ligne dans la vue (le filtre extérieur écarte la page NULL ; il laisse les lectures par table et par id aussi rapides que la table). Une table reconstruite par migration retire la vue avant et la recrée après (elle lit ses tables).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `entite_table` | — | non |  |  |
| `entite_id` | TEXT | non |  |  |
| `page_id` | TEXT | non |  |  |
| `principale` | — | non |  |  |

### `v_affinite`

*vue*

Le libellé effectif d'une affinité alchimique (migration 0176, R366) : celui qu'elle écrit, sinon le nom de sa magie (affinite.libelle est NULL quand magie_id est posé).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | non |  |  |
| `libelle` | — | non |  |  |
| `nb_composantes` | INTEGER | non |  |  |
| `magie_id` | TEXT | non |  |  |

### `v_ingredient_alchimie`

*vue*

Les colonnes « Type » et « Affinité » d'un ingrédient d'alchimie telles que la liste les écrit (migration 0176, R366 : rendues des colonnes typées) : le type suivi de « (majeur) » pour un amplificateur majeur, le libellé de son affinité. Lues par la page des composants, le corps de la « Liste d'ingrédients » et l'API.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ressource_id` | TEXT | non |  |  |
| `type_brut` | — | non |  |  |
| `affinite_brut` | — | non |  |  |

### `cle_page`

*vue*

Index de résolution des [[liens]] = buildIndex() de wikilinks.mjs : toute clé normalisée -> pages qui la portent (slug, titre ou alias). Une clé qui mène à plusieurs pages = nom ambigu. Les clés vides sont écartées comme dans le site. Retrouver une page à partir d'un nom saisi : WHERE cle = normalize(saisie) (normalize = text.mjs, côté application).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `cle` | TEXT | non |  |  |
| `page_id` | TEXT | non |  |  |
| `nature` | — | non |  |  |

### `v_mot_cle`

*vue*

Le vocabulaire des mots-clés et les pages qui les portent (page Glossaire du site de dev, /regles/glossaire/ : un mot-clé supprimé est retiré de nb_pages pages). Refaite par la migration 0136 (le retrait des colonnes) : le nom (`libelle`), la définition (`description`), la couleur et l'icône se lisent sur l'élément du mot-clé. `libelle` : le titre de sa page, sinon le nom de son sort, sinon le nom de son repère. `description`, `couleur`, `icone` : ceux de la page si le mot-clé en a une, sinon ceux de son sort, sinon ceux du repère. Sans l'adresse : celle d'une page ne se calcule pas en SQL (client/src/lib/adresses-db.mjs#adresseDeLaPage ; client/src/lib/mots-cles-db.mjs#lireUnMotCle la rend). Une ligne par mot-clé (un mot-clé ancre au plus une page et au plus un sort, et n'a qu'un repère). Le type est la colonne mot_cle.categorie_id (migration 0137) ; les synonymes se lisent par v_mot_cle_synonyme. Le corps de la vue est sans commentaire : il reste identique à celui de la migration.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | non |  |  |
| `cle` | TEXT | non |  |  |
| `libelle` | — | non |  |  |
| `description` | — | non |  |  |
| `couleur` | — | non |  |  |
| `icone` | — | non |  |  |
| `verrou` | INTEGER | non |  |  |
| `monnaie_id` | TEXT | non |  |  |
| `nb_pages` | — | non |  |  |

### `v_mot_cle_synonyme`

*vue*

Les synonymes avec leur mot-clé (migration 0137, réécrite par la 0161) : chacun rejoint le mot-clé de son élément (page.mot_cle_id, sort.mot_cle_id, ou repere_id, qui est le mot_cle_id du repère). UNION ALL des trois parents, sans ordre garanti (les lecteurs trient) : un filtre sur mot_cle_id passe par les index d'ancrage et par synonyme_repere. Le corps de la vue est sans commentaire : il reste identique à celui de la migration.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | non |  |  |
| `mot_cle_id` | INTEGER | non |  |  |
| `libelle` | TEXT | non |  |  |
| `libelle_cle` | TEXT | non |  |  |
| `ordre` | INTEGER | non |  |  |

### `v_magie_incompatible`

*vue*

Relation d'incompatibilité symétrique : (a, b) est présent dans les deux sens dès que l'un des deux cite l'autre.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `a` | TEXT | non |  |  |
| `b` | TEXT | non |  |  |

### `v_race_carac_borne`

*vue*

Bornes de saisie d'une caractéristique selon la race, telles que la fiche les calcule (BDD!K2:K24) : '>' est strict (« > 2 » = au moins 3), '<' est strict (« < 4 » = au plus 3), '=' fixe la valeur ; le minimum ne descend jamais sous 1 et le maximum ne monte jamais au-dessus de 4 (« minimum de 1 et maximum de 4 de manière générale », guide/fiche-caracteristiques) ; sans restriction : 1 à 4. La vue produit une ligne par (race, caracteristique) : 29 x 6 = 174. Les bornes portent sur la BASE saisie, avant le bonus de la magie innée (règle de la fiche, hors de ce domaine). operateur/valeur sont NULL quand la race n'a pas de restriction.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | non |  |  |
| `caracteristique_id` | TEXT | non |  |  |
| `operateur` | TEXT | non |  |  |
| `valeur` | INTEGER | non |  |  |
| `minimum` | — | non |  |  |
| `maximum` | — | non |  |  |

### `v_race_magie_innee`

*vue*

Magies innées possibles d'une race (décisions R11, R31, R210) : la liste de l'onglet quand la race en a une (rang = son rang, dans_la_liste = 1), sinon les cases accessibles de la matrice (rang = leur ordre, dans_la_liste = 0). `ordre` est toujours l'ordre de la matrice (celui des magies). Une race « a une liste » quand l'une de ses cases porte un rang_onglet : la lecture passe par l'index partiel race_magie_rang_onglet.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | non |  |  |
| `magie_id` | TEXT | non |  |  |
| `rang` | — | non |  |  |
| `ordre` | INTEGER | non |  |  |
| `dans_la_liste` | — | non |  |  |

### `v_ethnie_descriptif`

*vue*

Descriptif d'une ethnie, quel que soit l'endroit où il vit (migration 0166, décision R375) : le texte du don de l'ethnie (race_don.ethnie_id, `don_id`) quand elle en a un, sinon son propre descriptif (Drakos, Mort-vivant, Fongoïde, Gémidien). Une ligne par ethnie ; NULL = sans descriptif (Fongoïde, Gémidien).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `ethnie_id` | TEXT | non |  |  |
| `descriptif` | — | non |  |  |
| `don_id` | TEXT | non |  |  |

### `v_race_don_tableau_cellule`

*vue*

Cellules du tableau en panneaux d'une race (migration 0166, décision R402) : celles qui sont stockées (derivee = 0 : Mort-vivant, « Bonus compétence » du Drakos, et « Au choix parmi les autres » du Drakos orange, R124, qui n'a pas de résistance typée) et celles que la colonne `derive` fait rendre depuis l'ethnie de la ligne (derivee = 1 : magie innée, AP/AM, résistance du Drakos). La cellule stockée l'emporte ; une cellule dérivée sans valeur typée n'existe pas.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `race_id` | TEXT | non |  |  |
| `ligne` | INTEGER | non |  |  |
| `colonne` | INTEGER | non |  |  |
| `valeur` | TEXT | non |  |  |
| `derivee` | — | non |  |  |

### `v_regard_peuple`

*vue*

Regard d'un peuple sur un autre (décision R12 : la case (ligne A, colonne B) de « Relation entre les races » dit comment A voit B). « Comment les Elfes Noirs Charbon voient-ils les autres ? » : WHERE peuple_id = ? ; « Comment sont-ils vus ? » : WHERE vu_peuple_id = ?. echelle_ordre : 1 = Même peuple, 2 = Alliée … 8 = Ennemie (du plus favorable au plus défavorable).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `peuple_id` | TEXT | non |  |  |
| `vu_peuple_id` | TEXT | non |  |  |
| `echelle_id` | TEXT | non |  |  |
| `echelle_ordre` | INTEGER | non |  |  |

### `v_creature_magie`

*vue*

Magies d'une créature : celles de la marge de son bloc (« Terre + Feu » -> Terre et Feu) ET celle du sort qui invoque son invocation (Terre pour tous les golems, Nécromancie pour les non-morts, Ombre pour les marionettes, dont la marge « EPN » ne nomme aucune magie). Une ligne par (créature, magie) ; dans_marge / par_sort disent d'où vient le lien.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `creature_id` | TEXT | non |  |  |
| `magie_id` | TEXT | non |  |  |
| `dans_marge` | — | non |  |  |
| `par_sort` | — | non |  |  |

### `v_creature_resistance`

*vue*

Résistances, vulnérabilités, immunités et sensibilités d'une créature, toutes provenances confondues (une ligne par fait) : provenance 'capacite' : écrit dans une capacité de la créature (creature_capacite_resistance) ; source_id = capacite.id provenance 'commune' : écrit dans une capacité commune de son invocation (invocation_resistance) ; source_id = capacité commune provenance 'element' : règle « Élémentaire » des capacités communes (« Chaque créature possède la/les résistances magiques ainsi que la/les vulnérabilités magiques de son élément ») appliquée à CHAQUE magie de la marge du bloc, avec les listes de la table magie_resistance (cible_type 'magie' seulement) ; via_magie_id = la magie d'où vient la ligne. NE FAIT PAS la synthèse de deux magies : pour « Terre + Feu » on a les lignes de Terre ET celles de Feu, éventuellement contradictoires (Terre vulnérable au Feu, Feu résistante au Feu) ; le classeur ne dit pas comment on les combine (design.md §12, points ouverts). Seules les invocations dont les capacités communes nomment « Élémentaire » sont concernées (pas les marionettes). PRIORITÉ : la source n'en donne une que pour les non-morts (« Élémentaire … (sauf capacité lui donnant autre chose) »). Une capacité peut contredire la règle (Golem de verre : « résisantante contre le Feu » alors que la Terre est vulnérable au Feu) : les lignes de provenance 'capacite' sont plus précises que celles de provenance 'element' ; le consommateur choisit (design.md §12, points ouverts).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `creature_id` | TEXT | non |  |  |
| `sens` | TEXT | non |  |  |
| `sens_brut` | TEXT | non |  |  |
| `cible_type` | TEXT | non |  |  |
| `cible_magie_id` | TEXT | non |  |  |
| `cible_etat_id` | TEXT | non |  |  |
| `cible_degat` | TEXT | non |  |  |
| `cible_brut` | TEXT | non |  |  |
| `provenance` | — | non |  |  |
| `source_id` | TEXT | non |  |  |
| `npm_min` | INTEGER | non |  |  |
| `via_magie_id` | TEXT | non |  |  |

### `v_creature_cout_invocation`

*vue*

Coût d'invocation : il n'est PAS sur la carte, il est écrit sur le SORT qui invoque (colonnes « Coût » et « Coût secondaire », décisions R105 et R106 : « 6 » et « Par NPM de la créature invoquée », « 5 » et « Par NPM de la créature invoquée. +1 Âme par NPM de la créature invoquée. », « 5 » et « Par NPM de la créature invoquée. +10% Barrière » ; lus en une case par lib/bestiaire-db.mjs, lib/sort-cout.mjs#coutEnUneCase). Le commentaire du sort (sa colonne remarque) précise que « chaque niveau de puissance de la créature invoqué double de le coût précédent ».

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `creature_id` | TEXT | non |  |  |
| `invocation_id` | TEXT | non |  |  |
| `sort_id` | TEXT | non |  |  |
| `sort_nom` | TEXT | non |  |  |
| `cout_brut` | TEXT | non |  |  |
| `cout_chakra` | INTEGER | non |  |  |
| `cout_ressource` | TEXT | non |  |  |
| `cout_ressource_valeur` | INTEGER | non |  |  |
| `npm` | INTEGER | non |  |  |
| `cout_secondaire` | TEXT | non |  |  |

### `v_creature_meme_bloc`

*vue*

« Autre créature du bloc » (ligne de la page actuelle) : la ou les autres cartes du même bloc.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `creature_id` | TEXT | non |  |  |
| `autre_creature_id` | TEXT | non |  |  |

### `v_arme`

*vue*

Arme avec les valeurs « effectives » : portée écrite dans l'effet, sinon portée par défaut du type (BDD!AF de la fiche) ; solidité de l'arme nue (2 crans de base, règle de l'onglet, corrigée par « 1 seul cran » / « ±1 cran » de l'effet : sans matériau ni amélioration), jamais moins de 1 (décision R51 : « il est impossible de descendre à moins de 1 », sur la valeur fixée comme sur la valeur corrigée ; la même que lib/arme-champs.mjs#durabiliteDeLArme, migration 0099). Ce plancher n'est plus qu'une sécurité : une arme a toujours au moins 1 cran propre (décision R194 (1) : l'édition, l'API v1 et le rejeu refusent un effet qui en donnerait moins, lib/arme-champs.mjs#refusDesCransPropres, serveur/edition.mjs#armesSansCranPropre) ; le plancher de R51 joue sur le total, arme + matériau + amélioration (R194 (2), lib/arme-forge.mjs#forgerArme) ; libellés de famille et de type.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | non |  |  |
| `nom` | TEXT | non |  |  |
| `famille` | TEXT | non |  |  |
| `type` | TEXT | non |  |  |
| `competence_brut` | TEXT | non |  |  |
| `mains` | TEXT | non |  |  |
| `cout_ro` | INTEGER | non |  |  |
| `de` | — | non |  |  |
| `bonus_degats_ou_0` | — | non |  |  |
| `bonus_degats` | INTEGER | non |  |  |
| `portee_min_effective` | — | non |  |  |
| `portee_max_effective` | — | non |  |  |
| `portee_source` | — | non |  |  |
| `solidite_sans_composition` | — | non |  |  |
| `ignore_ap` | INTEGER | non |  |  |
| `recharge` | TEXT | non |  |  |
| `provenance` | TEXT | non |  |  |
| `depart_possible` | INTEGER | non |  |  |
| `effet` | TEXT | non |  |  |

### `v_amelioration_total`

*vue*

Le total de chaque tableau d'améliorations, calculé des niveaux (migration 0155, décision R380 : « ils se calculent » ; la ligne « TOTAL » des classeurs, texte recopié dans l'ancienne table amelioration_total, n'est plus stockée). Une ligne par cible (lire avec ORDER BY ordre) ; une somme sans valeur est NULL, non 0. cout_ro, cout_materiaux : le coût matériel des niveaux (R167 : cumulatif, la somme des lignes +1 à +10) ; gemmes_*, pieces_elementaires : le coût élémentaire (cible 'arme' : le « total d'arme élémentaire » de l'ancienne table, 6 communes + 6 raffinées + 6 parfaites + 1 pièce élémentaire ; cible 'armure_elementaire' : ses gemmes et sa pièce). La lecture du texte est au code (client/src/lib/arme-champs.mjs#totalDesAmeliorations, armure-champs.mjs).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `cible` | TEXT | non |  |  |
| `ordre` | INTEGER | non |  |  |
| `niveaux` | — | non |  |  |
| `cout_ro` | — | non |  |  |
| `cout_materiaux` | — | non |  |  |
| `gemmes_communes` | — | non |  |  |
| `gemmes_raffinees` | — | non |  |  |
| `gemmes_parfaites` | — | non |  |  |
| `pieces_elementaires` | — | non |  |  |

### `v_objet_ceinture`

*vue*

Objets à la ceinture (décision R81 ; page « Ceinture » /ressources/objets-a-la-ceinture/, onglet « Ceinture » de /ressources/equipement/ jusqu'au 2026-10-29) : les objets du catalogue que la page liste parmi ceux qu'un personnage met dans les 3 emplacements de sa ceinture (guide « Fiche de personnage : Accessoires et Ceinture », dont la liste est « non exhaustive » : « Voyez avec votre mj » ; section Ceinture dans la page « Inventaire/Sac à dos » depuis la migration 0124, décision R272). Une ligne par objet, `famille` : 'fiole', 'philtre', 'remede', 'primitive', 'huile' : toutes les potions (table potion, famille de leur recette ; la panacée est un remède) ; 'contenant' : les carquois, sacs de bombes et sacs de pierres du matériel (« Les carquois, sac de bombe ou sac de pierre DOIVENT être mis dans la ceinture pour être utilisés ») : une ressource 'materiel' dont la clé du nom (normalize(nom)) écrit l'un d'eux ; 'baton' : les bâtons magiques (onglet « Bâton magique » : « Ces objets peuvent être portés à la ceinture ou dans un emplacement d'arme pour que l'effet soit actif »). `ressource_id` (potion, contenant) ou `baton_id` (bâton magique) : l'un des deux. Le bouclier n'en est pas (décision R82 : son emplacement est dans l'armure). Le matériel que le guide cite aussi (briquet, torche, corde, kits) va à la ceinture mais n'est pas listé (décision R81 : il reste dans « Composants »).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `famille` | TEXT | non |  |  |
| `ressource_id` | TEXT | non |  |  |
| `baton_id` | TEXT | non |  |  |

### `v_niveau`

*vue*

Le moteur de la fiche, niveau par niveau : cumuls des dons du guide et valeurs par palier de la fiche. *_cumul : somme des dons des niveaux <= niveau (un don NULL compte 0 dans la SOMME : c'est un calcul, pas une donnée) caracteristiques_total / competence_naturel_max : seuil_niveau (formules de la fiche) puissance_magique_max_guide : plus haute puissance écrite par le guide aux niveaux <= niveau de_attributs_min_cumul / de_attributs_max_cumul : bornes des dés bonus des niveaux <= niveau (santé + chakra, décision R73) ; avec points_attributs_cumul, la plage des gains de niveau à saisir (règle gains_niveau de v_personnage_controle)

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `niveau` | INTEGER | non |  |  |
| `xp_min` | INTEGER | non |  |  |
| `xp_max` | — | non |  |  |
| `points_competences_cumul` | — | non |  |  |
| `points_attributs_cumul` | — | non |  |  |
| `caracteristiques_a_repartir_cumul` | — | non |  |  |
| `maximum_naturel_bonus_cumul` | — | non |  |  |
| `niveaux_classe_cumul` | — | non |  |  |
| `niveaux_maitrise_cumul` | — | non |  |  |
| `des_attributs_cumul` | — | non |  |  |
| `de_attributs_min_cumul` | — | non |  |  |
| `de_attributs_max_cumul` | — | non |  |  |
| `caracteristiques_total` | INTEGER | non |  |  |
| `competence_naturel_max` | INTEGER | non |  |  |
| `puissance_magique_max_guide` | — | non |  |  |

### `v_classe_depart`

*vue*

Les textes de départ d'une classe, calculés d'après ses lignes typées (migration 0168) : « - » + la ligne de classe_maitrise_arme ou de classe_maitrise_armure, jointes par un retour à la ligne ; l'inventaire : les objets d'un même rang joints par « OU », les rangs par une virgule ; le plafond de bouclier : le plus grand classe_max des lignes d'armure (NULL sans ligne de bouclier).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `classe_id` | TEXT | non |  |  |
| `maitrise_arme` | — | non |  |  |
| `maitrise_armure` | — | non |  |  |
| `inventaire_depart` | — | non |  |  |
| `bouclier_classe_max` | — | non |  |  |

### `v_capacite_exclusive`

*vue*

Choix exclusifs, lus dans la mise en page (règle du propriétaire, client/src/lib/capacites.mjs) : deux capacités sont des alternatives quand elles sont côte à côte sur la même ligne de l'onglet : deux colonnes sous la même bannière (nature 'choix'), les deux cartouches de spécialité (nature 'specialite'), les trois colonnes de l'Archimage (specialite_id NULL). La relation est symétrique : une ligne par sens.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `capacite_id` | TEXT | non |  |  |
| `autre_id` | TEXT | non |  |  |

### `v_maitrise_arme_part_famille`

*vue*

Les familles proposées à chaque point d'une part 'choix' (R148 à R151), calculées (migration 0167 ; la table maitrise_arme_part_famille, 1 020 lignes pour 19 jeux de familles, est retirée) : la base de la part (`choix_base`) lue dans arme_famille (maîtrisable, et catégorie quand la base en est une : R127), moins `choix_sauf_arme_famille_id` (R138) ; pour `liste`, les lignes de maitrise_arme_part_liste. Une famille créée sur le site (R159) y entre d'office quand sa catégorie ou la base `toutes` le veut. Jamais ARME DE MONSTRES (maîtrisable = 0 : R45). Une famille hors de cette liste est signalée (règle maitrise_hors_choix de v_personnage_controle). Une seule requête, sans UNION : le lecteur la joint par (part, famille) en deux recherches par clé.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `part_id` | INTEGER | non |  |  |
| `arme_famille_id` | TEXT | non |  |  |

## 13. PERSONNAGES : les vraies fiches (joueurs et prétirés), les groupes de jeu et la visibilité (saisie, jamais importée ; migration 0011)

### `utilisateur`

Personne qui s'est connectée au site, toujours par Discord (décision R310, migration 0132 ; plus de compte local : docs/feuille-de-route.md, E7). On ne garde que ce que dit R310 (5) : l'identifiant Discord (immuable), le nom affiché, l'avatar et la bannière, la date d'arrivée sur le serveur et le niveau ; jamais l'e-mail, ni les serveurs, ni les connexions, ni les rôles Discord bruts, ni de mot de passe ou de jeton. Le service réécrit la ligne à chaque connexion. Le niveau dit aussi qui voit quelle fiche (décision R318, migration 0134 : v_personnage_visible).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | identifiant stable du site, jamais réutilisé |
| `discord_id` | TEXT | oui | unique | « snowflake » Discord (`id`), chiffres seuls |
| `nom_affichage` | TEXT | oui |  | surnom sur le serveur, sinon `global_name`, sinon `username` (R310 (5)) |
| `cree_le` | TEXT | oui |  | première connexion |
| `niveau` | TEXT | oui |  | R310 (2), recalculé à chaque connexion |
| `avatar_url` | TEXT | oui |  | image complète : celle du serveur, sinon du compte, sinon l'avatar par défaut ; chargée par le navigateur |
| `banniere_url` | TEXT | non |  | de même ; NULL = pas de bannière |
| `serveur_rejoint_le` | TEXT | non |  | `joined_at` du membre, tronqué à la seconde ; NULL hors du serveur |
| `derniere_connexion_le` | TEXT | oui |  | date du niveau affiché |
| `version_session` | INTEGER | oui |  | numéro de version des sessions du compte (R357) : le cookie de session le porte ; un cookie d'une autre version est refusé ; il monte pour retirer une personne seule |

### `utilisateur_role`

Rôles d'un utilisateur, cumulables : 'mj', 'editeur' (modifie les règles), 'admin'. Rien ne l'écrit ni ne la lit plus : depuis la décision R318 (migration 0134), la visibilité des fiches suit utilisateur.niveau (v_personnage_visible), plus ces rôles. La table reste, vide.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `utilisateur_id` | TEXT | oui | PK 1, → utilisateur.id |  |
| `role` | TEXT | oui | PK 2 |  |

### `personnage`

Une fiche de personnage : le haut de l'onglet Personnage (identité, magies, alignement, bourse, expérience) et les choix uniques. Trois natures (demande du propriétaire ; R313 (2), migration 0190) : la fiche d'un JOUEUR, qu'il crée pour son personnage (visible de lui seul et des comptes Créateur, sauf ce qu'il ouvre : visibilité, partage, inscription dans un groupe) ; le PRÉTIRÉ, qui n'appartient à personne et que tout le monde voit ; la fiche DÉTACHÉE, celle d'un joueur dont le compte a été effacé : gardée, sans propriétaire, avec sa visibilité (« privée » : seuls les Créateurs la voient), et jamais inscrite dans un groupe (déclencheurs de groupe_membre).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | identifiant stable, jamais réutilisé (un personnage renommé le garde) |
| `nature` | TEXT | oui |  |  |
| `proprietaire_id` | TEXT | non | → utilisateur.id | joueur qui l'a créée ; NULL pour un prétiré et une fiche détachée, jamais pour une fiche de joueur |
| `visibilite` | TEXT | oui |  |  |
| `nom` | TEXT | oui |  | « NOM » (F1) |
| `surnom` | TEXT | non |  | « Surnom » (P1) |
| `lieu_origine` | TEXT | non |  | « Lieu origine » (F3) |
| `race_id` | TEXT | non | → race.id | « RACE » (I2) ; NULL tant que la fiche ne l'a pas choisie (contrôle race_manquante) |
| `ethnie_id` | TEXT | non | → ethnie.id | don racial de la ligne « R » (C40, onglet « Bonus Race ») : l'ethnie, de la race choisie |
| `magie_innee_id` | TEXT | non | → magie.id | « Magie inn » (S2) |
| `magie_acquise_id` | TEXT | non | → magie.id | « Magie acq » (S3) ; NULL = pas de magie acquise (facultative, guide « Personnage ») |
| `caracteristique_magie_id` | TEXT | non | → caracteristique.id | point de caractéristique de la magie innée quand elle ne le fixe pas (magie.caracteristique_id NULL : Potentiel Illimité, « AU CHOIX ou ALEATOIRE ») ; NULL sinon |
| `metier_id` | TEXT | non | → metier.id | don de la ligne « M » (C41, « Métier ? ») ; NULL = sans métier |
| `mode_classe` | TEXT | oui |  | « Mono classe » / « Bi classe » (BDD!K26) : figé à la création (la fiche le fige dès 201 XP) ; règle de progression : décision R2 |
| `xp` | INTEGER | oui |  | « TOTAL XP » (S11) ; le niveau global s'en déduit (v_personnage_niveau) |
| `alignement_loyal` | INTEGER | oui |  | scores L, C, B, M (L5:O5, guide « Alignement ») ; |
| `alignement_chaotique` | INTEGER | oui |  | le libellé (« Neutre Pur »…, I4) se calcule |
| `alignement_bon` | INTEGER | oui |  |  |
| `alignement_mauvais` | INTEGER | oui |  |  |
| `bourse_pp` | INTEGER | oui |  | « Bourse » : Précieuse (I6), Or (N6), Fer (T6) = monnaie 'pp', 'ro', 'rf' |
| `bourse_ro` | INTEGER | oui |  |  |
| `bourse_rf` | INTEGER | oui |  |  |
| `ambidextrie` | INTEGER | oui |  | case « Ambidextrie » (AU8) |
| `bouclier_classe_id` | TEXT | non | → bouclier_classe.id | « Nom Bouclier » (AA26) : la forme du bouclier (Bocle, Targe…) ; ses matériaux sont dans personnage_bouclier_materiau ; son amélioration et sa solidité du moment : bouclier_amelioration_id, bouclier_solidite |
| `sante_actuelle` | INTEGER | non |  |  |
| `chakra_actuel` | INTEGER | non |  |  |
| `barriere_actuelle` | INTEGER | non |  |  |
| `corruption` | INTEGER | non |  | « Corruption » (K15), guide « Attributs » |
| `barre4_actuelle` | INTEGER | non |  | Sang / Âme, la « 4ème barre » (A15:F15) |
| `notes` | TEXT | non |  | « NOTE » (BA53) |
| `evenements` | TEXT | non |  | « ÉVÉNEMENTS » (B71) |
| `cree_le` | TEXT | oui |  |  |
| `modifie_le` | TEXT | oui |  |  |
| `posture_id` | TEXT | non | → posture.id | posture du moment (sélecteur des 6 postures de la page /fiche/, demande du propriétaire ; migration 0027) ; NULL = aucune choisie |
| `gains_sante` | INTEGER | oui |  |  |
| `gains_chakra` | INTEGER | oui |  |  |
| `armure_id` | TEXT | non | → armure.id |  |
| `armure_amelioration_id` | TEXT | non | → amelioration_equipement.id |  |
| `armure_elementaire_id` | TEXT | non | → armure_elementaire.id |  |
| `armure_amelioration_elementaire_id` | TEXT | non | → amelioration_equipement.id |  |
| `bouclier_amelioration_id` | TEXT | non | → amelioration_equipement.id |  |
| `bouclier_solidite` | INTEGER | non |  |  |
| `symbiose_magie_id` | TEXT | non | → magie.id |  |
| `nm_mj` | INTEGER | oui |  | NM donnés par le MJ, pour toute la fiche (R118) |
| `mode_hyper` | INTEGER | oui |  |  |
| `mode_hyper_100` | INTEGER | oui |  |  |
| `mode_hyper_semaine` | INTEGER | non |  |  |
| `biographie` | TEXT | non |  |  |
| `sexe` | TEXT | non |  |  |

### `personnage_portrait`

Portrait d'une fiche (demande du propriétaire, migration 0031 ; migration 0183, relecture du 2026-12-14, F12 : avant, quatre colonnes de personnage) : l'image choisie, réduite par la page /fiche/ (`image`, data URL WebP ou JPEG, 700 000 caractères au plus), et son cadrage, pour la recadrer plus tard : centre du cadre carré dans l'image (`x`, `y`, de 0 à 1) et `zoom` (de 1 à 4), NULL tant que l'image n'a pas été cadrée. Une ligne par fiche qui a une image ; sans ligne, le logo. Table à rowid : la ligne porte une grosse image. Le portrait du bestiaire (monstre, monstre_espece) reste dans sa table.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK, → personnage.id |  |
| `image` | TEXT | oui |  |  |
| `x` | REAL | non |  |  |
| `y` | REAL | non |  |  |
| `zoom` | REAL | non |  |  |

### `personnage_dieu`

Dieux choisis par le personnage (« Dieu choisi », S5) : une ligne par dieu, dans l'ordre de `rang`, un dieu au plus une fois par fiche ; aucune ligne : rien de choisi (« Pas de Dieu choisi » est un dieu de la table `dieu`, donc une ligne). Quelles réponses restent seules : le service. Le dieu inné se déduit de la magie innée (magie_dieu), il n'est pas stocké.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `dieu_id` | TEXT | oui | PK 2, → dieu.id |  |
| `rang` | INTEGER | oui |  |  |

### `personnage_biographie_image`

Images de la biographie d'une fiche, une ligne par image ; le texte (personnage.biographie) la cite par `empreinte` (lib/portrait.mjs#empreinte de la data URL). La même image citée deux fois n'a qu'une ligne. Le nombre d'images au plus par fiche se vérifie dans le service : une image déposée avant l'enregistrement du texte peut y être en plus de celles qu'il cite encore.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `empreinte` | TEXT | oui | PK 2 |  |
| `image` | TEXT | oui |  |  |

### `personnage_partage`

Utilisateurs à qui le propriétaire montre sa fiche en plus de sa visibilité (« un utilisateur spécifique », plusieurs possibles).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `utilisateur_id` | TEXT | oui | PK 2, → utilisateur.id |  |

### `personnage_classe`

Classes du personnage : « CLASSE » 1 (A9) et 2 (A11), chacune avec sa spécialité (I9, I11 : choisie au niveau de classe 10). Les niveaux de classe se déduisent de l'XP et du mode (v_personnage_niveau), ils ne sont pas stockés.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `classe_id` | TEXT | oui | → classe.id |  |
| `specialite_id` | TEXT | non | → specialite.id | NULL tant qu'elle n'est pas choisie |

### `personnage_specialisation_magie`

Spécialisation magique choisie (décision R236, migration 0118) : une ligne par magie de la fiche dont la spécialisation est choisie ; aucune ligne = pas encore choisie. Seul le bi-magie choisit (R236 (3) : une par magie) ; le mono-magie a les deux (R236 (2)) et le Potentiel Illimité les sorts des deux spécialisations de chaque magie (R236 (7)) : une ligne de leur fiche est gardée, sans effet. Le choix reste modifiable (R236 (6), comme personnage_classe.specialite_id). Contrôlé par v_personnage_controle (sort_hors_specialisation, specialisation_hors_magie).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `magie_id` | TEXT | oui | PK 2, → magie.id |  |
| `specialisation_id` | TEXT | oui | → magie_specialisation.id |  |

### `personnage_caracteristique`

Valeur de base de chaque caractéristique (E18, M18, U18, E19, M19, U19), choisie dans les bornes de la race (v_race_carac_borne) ; le total suit seuil_niveau 'caracteristiques_total' (décision R3 : exactement). Le point de la magie innée (G18…) et les bonus d'accessoires se calculent.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `caracteristique_id` | TEXT | oui | PK 2, → caracteristique.id |  |
| `base` | INTEGER | oui |  |  |
| `croix` | INTEGER | oui |  | croix sous la caractéristique (cases H18, I18…), décision R19 : handicap ou malus (blessure grave, trauma, maladie, mauvaise nuit) ; 1 = −20 % à tout test de la caractéristique, 2 = ses compétences ne sont plus utilisables (regle_constante 'competence.croix_1_malus', 'competence.croix_2_malus') |

### `personnage_competence`

Points de compétence : « Nat. » (naturel, budget de niveau_global, plafond seuil_niveau 'competence_naturel_max'). L'« Acquis » ne se saisit plus (décision R104, migration 0062 : il se calcule, de l'entraînement, des dons, du métier et des accessoires, au plus 5 par point de caractéristique), ni le total (K22…). Compétence absente = 0.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `competence_id` | TEXT | oui | PK 2, → competence.id |  |
| `naturel` | INTEGER | oui |  |  |

### `personnage_entrainement`

« Entraînement » (L42 du modèle ordinateur ; décision R104, migration 0062, qui remplace personnage.entrainement, un texte libre : décision R71) : des lignes qu'on ajoute, chacune un entraînement de compétence — la compétence et ses points (« Vous ne pouvez monter que 15 compétences maximum grâce à cette case et à hauteur maximum 10% de bonus » : constantes entrainement.competences_max, entrainement.bonus_max_pct, contrôlées par v_personnage_controle), qui s'ajoutent à l'Acquis — ou un texte libre (« dons évènementiels »). Les livres de sort sont dans personnage_livre_sort (décision R169, migration 0082 ; jusque-là la colonne personnage_sort.nm_livre) ; la page les montre avec l'entraînement (le curseur de NM d'un sort choisi qui a son livre part de 1 : R118).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `competence_id` | TEXT | non | → competence.id |  |
| `valeur` | INTEGER | non |  |  |
| `texte` | TEXT | non |  |  |

### `personnage_acquis_choix`

Acquis à choisir (décision R104 : « Armes légères ou lourdes » dans le texte d'un don devient un choix du tiroir) : pour un don débloqué de la fiche (capacite.id ou race_don.id, `source` : pas de clé étrangère, un don disparu laisse un choix sans effet, que la page retire) et le rang de ce choix dans son texte (lib/acquis-texte.mjs, 1 = le premier), la compétence retenue (`valeur` NULL : le bonus du don), ou, pour « 10% de compétence en acquis à répartir au choix », chaque compétence et ses points (`valeur`, leur somme au plus le bonus : la page le garde). « +N% de la compétence de l'arme choisie » (décision R119 : « La classe choisi une maîtrise pour une arme. C'est cette arme qui détermine le bonus. En cas d'arme qui peu tout aussi bien avoir des armes lourdes et légère, ça reste au choix. » ; Tueur Flétrisseur et Sicaire, Mage Bleu Mage saphir, Mage Vert Mage émeraude et Mage jade, Barde Ménestrel) : l'arme du bonus est la famille choisie pour la ligne `au_choix` de la classe du don (personnage_maitrise_choix, décision R152 : « Un seul choix », migration 0076, qui retire la colonne arme_famille_id posée par 0067 : elle doublait ce choix) ; `competence_id` est la compétence qui reçoit le bonus, celle de l'arme (R48 : arme.competence_brut), au choix quand l'arme peut être lourde ou légère (R119, R126). Le choix d'une compétence est celui d'un don, comme « X ou Y » : une ligne, `valeur` NULL.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `source` | TEXT | oui | PK 2 |  |
| `rang` | INTEGER | oui | PK 3 |  |
| `competence_id` | TEXT | oui | PK 4, → competence.id |  |
| `valeur` | INTEGER | non |  |  |

### `personnage_resistance_choix`

Résistance à choisir (décision R124, migration 0069) : Drakos orange, tableau « Écaille draconique » de l'onglet de la race, colonne « +1 cran de résistance » : « Au choix parmi les autres » = « au choix entre les bonus de compétence listés des autres possiblité, pareil pour les résistance » ; les deux choix de la ligne sont indépendants (« Tu peux en avoir un avec +5% Ruse et résisstance Poison »). La compétence (« 5% parmi les autres ») est un choix d'acquis (personnage_acquis_choix) ; la résistance, un choix à part, sur le même modèle : la source du choix (`source` : celle de personnage_acquis_choix, pour la ligne d'une ethnie dans le tableau de dons de sa race l'identifiant que la fiche lui donne, `<race>#tableau:<ethnie>` ; pas de clé étrangère, une source disparue laisse un choix sans effet, que la page retire), le rang de ce choix de résistance dans la source (1 = le premier) et l'altération d'état retenue, +1 cran. Les options sont les résistances des autres lignes du tableau (race_don_tableau_cellule, que ethnie_resistance type déjà pour leurs ethnies : 13 altérations, de Saignement à Peur), lues par la fiche, jamais écrites ici ; une seule résistance par choix (clé primaire). Résistance à une magie au choix (décision R137, migration 0071 : « Q43: Oui ») : Ocultomancien « Résilience » (« Augmente de 1 cran la résistance à une magie au choix », Arcane et Corruption comprises depuis R346 (3) ; source = l'identifiant du don, capacite.id) et Anansi d'Arcane (« 1 cran de résistance sur une magie aléatoire (sauf arcane et corruption) et son altération d'état », source = race_don.id) : la magie choisie ou tirée (`magie_id`), dont l'altération d'état (etat_magie) se lit dans les règles quand le don l'écrit, jamais gardée ici. Une ligne retient une altération (`etat_id`) ou une magie (`magie_id`), jamais les deux ni aucune. Flagelleur au Potentiel Illimité (décision R163 : « A chaque choix de don, tu choisi la résistance / altération associée », « Les 14 magies ») : « Punis-moi ... » et « ... plus fort ! » (source = capacite.id, rang 1) retiennent une magie hors PI (`magie_id`), qui tient lieu de magie innée pour ces deux dons seulement ; le choix est retiré par la page et l'import du tableur quand la magie innée n'est plus le Potentiel Illimité (lib/fiche-moteur.mjs#resistanceChoixValables), ni la base ni le service ne le retirent : une ligne restée est ignorée par le moteur (comme R137). Vulnérabilité réduite (décision R505) : Ocultomancien « Adaptation » (« Réduit de 1 cran une vulnérabilité magique possédée en raison de la magie innée », source = capacite.id) retient la magie (`magie_id`) quand la magie innée est vulnérable à plusieurs ; une seule se compte sans choix.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `source` | TEXT | oui | PK 2 |  |
| `rang` | INTEGER | oui | PK 3 |  |
| `etat_id` | TEXT | non | → etat.id | l'altération d'état retenue (R124) ; NULL pour une magie |
| `magie_id` | TEXT | non | → magie.id | la magie choisie ou tirée (R137, migration 0071) ; NULL pour une altération |

### `personnage_don_choix`

Ce qu'un don fait choisir sur la fiche (décisions R507, R510 ; migration 0200) : la famille d'armes qu'il vise (don_bonus.arme_genre = 'choisie') ou l'endroit du corps qu'il protège en plus des jambes (don_bonus.zone = 'choisie'), `source` = l'id du don (de classe, d'entrée ou de race) ; une ligne retient l'un ou l'autre, jamais les deux (un don ne demande qu'un choix par fiche). Un choix devenu sans effet est ignoré par la fiche.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `source` | TEXT | oui | PK 2 |  |
| `arme_famille_id` | TEXT | non | → arme_famille.id |  |
| `zone` | TEXT | non |  |  |

### `personnage_metier_bonus`

Bonus de métier choisis (décision R33 : « En cas de choix c'est à saisir dans la fiche de personnage ») : pour chaque rang de metier_bonus du métier de la fiche qui propose plusieurs compétences (« +3% Diplomatie OU Intimidation »), la compétence retenue. Un rang à une seule option ne se choisit pas ; le bonus de métier se calcule (lib/fiche-moteur.mjs), comme tout l'Acquis depuis la migration 0062 (décision R104).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `rang` | INTEGER | oui | PK 2 | rang du bonus dans metier_bonus (métier de la fiche) |
| `competence_id` | TEXT | oui | → competence.id |  |

### `personnage_capacite`

Dons de classe choisis (lignes « CLASSE 1 » / « CLASSE 2 », C43:L67) : seulement ceux qui demandent un CHOIX (v_capacite_exclusive : options d'une même ligne, une spécialité contre l'autre, paliers de l'Archimage). Les dons sans alternative se déduisent de la classe, du niveau et de la spécialité.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `capacite_id` | TEXT | oui | PK 2, → capacite.id |  |

### `personnage_don_obtenu`

Don obtenu par un don « Variable » du Mage Bleu (décision R181, migration 0088 ; pas de case dans la fiche auto V15.2.2) : une ligne par don « Variable » (capacite_variable) qui a son choix : `source`, l'id du don, et `entree_id`, l'entrée du tableau libre de la classe (classe_annexe_entree) qu'il obtient. Un choix par don (clé primaire) ; « chaque entrée ne se prend qu'une fois » (R181) : une entrée par fiche (UNIQUE). Rien d'autre n'est refusé ici, car la magie et le niveau changent : la bonne liste (sa magie innée, ou acquise pour Secondaire) et le don encore acquis sont des règles de v_personnage_controle (don_obtenu_hors_liste, don_obtenu_source_perdue), qui signalent un choix gardé sans effet, comme les maîtrises (R148). « (Ne peut pas être changé une fois choisi) » n'est qu'un rappel (R181) : le choix reste modifiable.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `source` | TEXT | oui | PK 2, → capacite.id | le don « Variable » (capacite_variable.capacite_id) |
| `entree_id` | TEXT | oui | → classe_annexe_entree.id | l'entrée obtenue |

### `personnage_sort`

« LISTE DE SORTS » (AA55:AY74) : sorts de la magie innée ou acquise, avec leur niveau de maîtrise (« NM », AY). Un NM vient d'un niveau (au plus niveau global − 1 sur un sort, BDD!BB6, et au plus les NM gagnés en tout), d'un livre de sort (un seul par sort, lié à ce sort : page « Livre / Parchemin ») ou d'un cadeau du MJ ; un sort a au plus 3 NM en tout (regle_constante 'sort.nm_max', décision R26). Type, coût, portée, zone et effets se lisent dans `sort`. Le livre de sort se note à part, indépendamment de la liste (personnage_livre_sort, décision R169, migration 0082, qui retire la colonne nm_livre) : un sort choisi qui a son livre compte ce NM dans niveau_maitrise, mais pas dans le décompte des NM (décision R118, migration 0066 ; les NM du MJ sont ceux de la fiche, personnage.nm_mj).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `sort_id` | TEXT | oui | PK 2, → sort.id |  |
| `rang` | INTEGER | oui |  | ligne de la liste sur la fiche |
| `niveau_maitrise` | INTEGER | oui |  | NM du sort, toutes origines comprises, livre compris (un curseur de 0 à 3 sur la fiche : R118) |

### `personnage_sort_prepare`

Sort préparé (décision R115, migration 0067 : « Le don niveau 1 (et son équivalent mage vert) permettrai de choisir le sort qui est préparé et de noter le résultat du jet de magie si réussi » ; pas de case dans la fiche auto V15.2.2 ; migration 0183, relecture du 2026-12-14, F5 : les colonnes `prepare*` de personnage_sort deviennent cette table) : un des sorts de la fiche, chargé par « Préparation » (Mage Rouge : « Permet de charger un sort d'attaque lvl1 ou lvl2 le premier tour… ») ou « Chargement » (Mage Vert). Une ligne par fiche qui en a un (clé primaire : un seul par fiche), jamais pour un sort qui ne serait pas de la fiche (clé étrangère composite vers personnage_sort) ; « Lâcher le sort » retire la ligne, un sort retiré des fiches (R42) l'emporte avec lui (ON DELETE CASCADE). Il se lance, même répété (un don de niveau 20 de Mage Rouge ou Mage Vert), avec la posture du moment où il a été préparé (« préparé en posture offensive, fera les dégâts maximals, même si l'attaque physique a lieu en posture défensive ») ; les sorts « non préparés » (« … ou rapide ») sont tous les autres. `jet` : le résultat du jet de magie (un D100, de 1 à 100 ; NULL tant qu'il n'est pas noté) ; `posture_id` : la posture au moment de la préparation (NULL quand aucune n'était choisie : personnage.posture_id NULL). Sort préparé en Mode Hyper (décision R172, migration 0086 : « un sort préparé pendant le Mode Hyper 100 % reste "préparé au 100 %", même après la sortie du 100 % », « Aussi le +15/+7 » ; réponse à Q82 pour le Mode Hyper normal : « Oui : 2d6+20 ») : la posture de préparation ne peut pas le dire, deux cases le disent, comme personnage.mode_hyper et mode_hyper_100 (migration 0084). hyper = 1 : préparé pendant le Mode Hyper, le sort garde le +15 (ou +7) du Mode Hyper ; cent = 1 : préparé pendant le Mode Hyper 100 %, il garde en plus le cumul des postures sans inconvénients et le +10 du 100 % (contrainte nommée personnage_sort_prepare_cent_avec_hyper). Dans les deux cas jusqu'au lancer, à « Lâcher le sort » ou à une nouvelle préparation (R115), même une fois le Mode Hyper (ou le 100 %) terminé ; une nouvelle préparation les réécrit selon le moment. Ce que vaut le sort se calcule (lib/fiche-moteur.mjs), rien n'en est stocké. Réussite critique du sort préparé (décision R182, migration 0089, Q91 : « c'est le critique au moment de la préparation qui va taper quand le sort est relaché ») : le jet se fait et se note à la préparation, la cible se défend contre ce nombre. critique = N de « Réussite critique : 1 à N (figée à la préparation) », la plage de critique de Concentration au moment de la préparation (posture, score du moment et sources permanentes de R180), enregistrée à la préparation, jamais recalculée ; NULL tant qu'elle n'est pas notée (une fiche d'avant 0089 la garde NULL). Bornes (personnage_sort_prepare_critique_bornes) : de 1, regle_constante 'critique.plancher' (décision R203, migration 0101 : la plage ne descend jamais sous « 1 à 1 » ; des accessoires maudits qui retirent de la réussite critique, R180 et R54, la ramènent au plus à 1 à 1, le moteur borne le bonus total : une plage calculée sous 1 n'existe plus, la préparation n'est donc jamais refusée pour elle), à 15, regle_constante 'critique.plafond' ; un CHECK ne lit pas une autre table, les bornes sont écrites ici et test/db-r182-critique-du-sort-prepare.test.mjs compare le plafond à regle_constante (une constante changée demande une migration). Le rappel « seul le premier relâchement peut être un critique » d'un ancien « Double coup » (R182 (5)) est abandonné (R346 (2)) : rien n'est stocké.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK, → personnage_sort.personnage_id |  |
| `sort_id` | TEXT | oui | → personnage_sort.sort_id |  |
| `jet` | INTEGER | non |  | jet de magie (D100) |
| `posture_id` | TEXT | non | → posture.id | posture du moment de la préparation |
| `hyper` | INTEGER | oui |  | 1 = préparé en Mode Hyper (R172) |
| `cent` | INTEGER | oui |  |  |
| `critique` | INTEGER | non |  | N de « 1 à N », figé (R182) |

### `personnage_livre_sort`

Livres de sort lus (ligne « Livre de sort » de l'entraînement, décision R104 ; décision R169, migration 0082 : « on peux apprendre n'importe quel "entainement" livre de sort pour n'importe quel sort de sa magie, même si on l'a pas sélectionné. Son NM ne sera juste pas utilisé si le sort n'est pas choisi. »). Page « Livre / Parchemin » (classeur « Ressources et craft ») : « le NM obtenu par un livre reste lié au sort concerné […] Si un personnage retire un sort auquel est lié un NM provenant d'un livre, ce NM est mis en attente tant que le sort n'est pas réintégré dans la liste du personnage. Une fois le sort repris, le NM est automatiquement réactivé. C'est qu'un seul NM par sort obtenable par les livres. » Un livre par sort au plus (clé primaire ; décision R26). Le livre se note indépendamment de la liste des sorts (personnage_sort) : sur un sort non choisi, il est en attente, son NM n'est pas utilisé et le décompte des NM ne change pas ; sur un sort choisi, son NM est compris dans personnage_sort.niveau_maitrise sans compter dans le décompte (décision R118 : règles sort_nm_max et sorts_nm_total de v_personnage_controle) ; le sort retiré de la liste, le livre reste. Jusqu'à la migration 0082, la colonne personnage_sort.nm_livre (0 ou 1), sur un sort choisi seulement.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `sort_id` | TEXT | oui | PK 2, → sort.id |  |
| `rang` | INTEGER | oui |  | ordre des livres dans l'entraînement de la fiche |

### `personnage_maitrise_choix`

« Maîtrise d'armes » (AA2:AV7 de la fiche auto : des dés saisis par famille, jusqu'à la migration 0076, table personnage_maitrise_arme) : depuis la décision R148 (« la valeur ne sera plus des sliders mais une valeur calculée », migration 0076), plus rien ne se saisit par famille. Les points de chaque famille sont la somme de ses sources (lignes des classes prises, dons acquis, accessoire « Un point de maîtrise d'arme » : R32, R54, R148), au moins 0, au plus 4 comptés (R149 : 5 dés ; au-delà, signalé), calculés par v_personnage_maitrise_arme et par la page, jamais stockés. La fiche garde seulement le choix d'une famille pour chaque point à choisir : une ligne par point d'une part 'choix' (maitrise_arme_part) d'une source acquise — la source (un don : `capacite_id` ; une ligne de classe : `classe_id` + `classe_rang`, la ligne de classe_maitrise_arme ; ni l'une ni l'autre n'est une clé étrangère, comme personnage_acquis_choix.source : une source disparue ou perdue laisse un choix sans effet, signalé par maitrise_source_perdue ; la source ne passe pas par l'`id` de la part, qui change quand la ligne de classe est refaite), le numéro du point dans cette part (`rang`, de 1 à ses points ; une source a au plus une part à choisir) et la famille choisie, parmi les options de la part (v_maitrise_arme_part_famille ; R150 : la même famille peut revenir, sauf limite écrite ; jamais ARME DE MONSTRES, R45). La famille choisie pour la ligne `au_choix` d'une classe est aussi celle des dons qui la suivent (R151) et l'arme du bonus « de l'arme choisie » (R152). L'accessoire garde la sienne dans personnage_accessoire.arme_famille_id. Les fiches d'avant 0076 : tout est à rechoisir, l'ancien tableau noté dans les notes (R153 : base vivante).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK | clé de substitution : l'identité d'un choix est son index unique (don ou ligne de classe) |
| `personnage_id` | TEXT | oui | → personnage.id |  |
| `capacite_id` | TEXT | non |  | la source est un don (capacite.id, sans clé étrangère) ; NULL pour une ligne de classe |
| `classe_id` | TEXT | non |  | la source est une ligne de classe (classe_maitrise_arme (classe_id, classe_rang), sans clé étrangère) |
| `classe_rang` | INTEGER | non |  |  |
| `rang` | INTEGER | oui |  | le numéro du point dans la part à choisir de la source (de 1 à ses points) |
| `arme_famille_id` | TEXT | oui | → arme_famille.id | la famille choisie pour ce point |

### `v_personnage_maitrise_choix`

*vue*

Les choix de maîtrise d'une fiche avec leur source écrite comme le texte des règles de la fiche : l'id du don, ou '<classe_id>#maitrise-arme:<rang de la ligne>' (lib/maitrise-arme.mjs#idDeSourceDeClasse) ; calculée, jamais stockée (migration 0167).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | non |  |  |
| `source` | — | non |  |  |
| `rang` | INTEGER | non |  |  |
| `arme_famille_id` | TEXT | non |  |  |

### `personnage_arme`

« ARMES » (AA9:AY18) : deux emplacements. Un seul modèle d'arme (décision R167, migration 0081, qui reconstruit la table) : une ligne porte SOIT une arme du catalogue (arme_id, avec sa composition), SOIT une arme élémentaire (arme_elementaire_id, sans matériau : une pièce élémentaire transforme l'arme, qui perd tout ce qu'elle avait), SOIT une arme légendaire (objet_legendaire_id et le rang de son bloc, décision R524, migration 0206 ; avec une arme d'origine du catalogue, arme_origine_id, pour Champicer et Foudre étincelante), et UN seul niveau d'amélioration (amelioration_id, cible 'arme' : le tableau fondu de R167), qui ne sert dans la fiche qu'aux dégâts et à la solidité (R401, migration 0165 : l'arme élémentaire est l'une des 42 du tableau, issue d'une arme de base). Avant 0081, l'élément (arme_elementaire_id) se posait sur une arme du catalogue, avec sa propre amélioration (amelioration_elementaire_id, cible 'arme_elementaire') : la base vivante convertit ses fiches à sa reconstruction (serveur/base-vivante.mjs : la ligne refusée, LIGNES_ECARTEES, et la colonne retirée, COLONNES_CONVERTIES, réécrites par serveur/base-vivante.mjs#convertirLesArmesDAvant). Les cases de la fiche auto V15.2.2 (client/src/lib/fiche-tableur-cases.mjs) : arme 1 Nom AA10, Composition AE10, Amélioration AI13, Élément AI17 ; arme 2 AN10, AR10, AV13, AV17.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `rang` | INTEGER | oui | PK 2 | arme 1 (AA10) ou 2 (AN10) |
| `arme_id` | TEXT | non | → arme.id | arme du catalogue (« Nom » AA10) ; NULL pour une arme élémentaire ou légendaire |
| `materiau_id` | TEXT | non | → materiau_arme.ressource_id | « Composition » (AE10) : d'une arme du catalogue, ou de l'arme d'origine d'une arme légendaire |
| `amelioration_id` | TEXT | non | → amelioration_equipement.id | « Amélioration » (AI13) : le niveau, cible 'arme', pour toutes les armes |
| `arme_elementaire_id` | TEXT | non | → arme_elementaire.id | l'arme élémentaire (« Élément » AI17 de la fiche auto) ; NULL pour les autres |
| `effet_en_plus` | TEXT | non |  | « Effet en plus » (AA12), texte libre |
| `durabilite` | INTEGER | non |  |  |
| `objet_legendaire_id` | TEXT | non | → objet_legendaire.page_id |  |
| `objet_legendaire_rang` | INTEGER | non |  |  |
| `arme_origine_id` | TEXT | non | → arme.id | arme d'origine, du catalogue, de Champicer et de Foudre étincelante |
| `nombre` | INTEGER | non |  | le nombre que demandent ses dégâts écrits (gemmes-étoiles portées, mains) |

### `personnage_armure_partie`

« ARMURE / DÉFENSE » (AA19:AX23) : la solidité du moment des parties de l'armure portée, de base (personnage.armure_id) ou élémentaire (personnage.armure_elementaire_id, décision R165) ; décision R95, migration 0055 : « L'armure peut casser à certains endroits seulement. (sauf si comme pour les armures spéciales, elle disposent de durabilité unifiée) . Chaque partie est à réparer individuellement pour remonter (utilisation d'un kit de réparation ou métier adapté + matériau) » ; ligne « Sol. » de la grille T C BG BD JG JD du modèle ordinateur, AI24:AN24) : une ligne par partie abîmée (casque, torse, bras, jambes), de 0 (cassée) au maximum de l'armure, calculé par la page, pas ici : pour une armure de base, sa solidité et les crans de son amélioration ; pour une armure élémentaire, 4 crans (« Chaque pièce élémentaire possède 4 crans de solidité/durabilité », regle_constante 'piece_elementaire.solidite_base') et les crans de son amélioration (+1 au +4 et au +5, R165). Une partie sans ligne est à son maximum. Une armure de base à solidité unifiée (armure.solidite_uni) n'a qu'une solidité, sous l'emplacement « armure-complete » ; une armure élémentaire a toujours ses six parties (R165). Avant 0055, personnage_armure portait une armure par emplacement : la base vivante la convertit à sa reconstruction (serveur/base-vivante.mjs, CONVERSIONS).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `emplacement_id` | TEXT | oui | PK 2, → armure_emplacement.id |  |
| `solidite` | INTEGER | oui |  |  |

### `personnage_bouclier_materiau`

Matériaux du bouclier porté (décision R481) : la forme (personnage.bouclier_classe_id) prend autant d'unités que sa classe, d'un à trois matériaux différents (regle_constante 'bouclier.materiaux_differents_max'), dans la limite de sa classe. Une ligne par matériau, `quantite` = son nombre d'unités, `rang` = sa place dans la composition (1 = le matériau principal). Un seul matériau : le bouclier de la liste (table bouclier). La base ne refuse pas une composition anormale : v_personnage_controle la signale.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `materiau_id` | TEXT | oui | → materiau_bouclier.ressource_id |  |
| `quantite` | INTEGER | oui |  |  |

### `personnage_accessoire`

« ACCESSOIRES » (AA28:AY37) : Chef, Collier, Bracelet 1 et 2, Bague 1 et 2 (décision R97, migration 0060 : plus de Ceinture ni d'Autre, ni de nom donné à l'objet, ni d'effet hors table). Chacun porte un effet de la table des accessoires (propriété en AD29…, effet en AA30…), sa valeur tirée quand l'effet est une fourchette (une « Compétence X »), et la case « Malédiction » (AD31…).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `emplacement` | TEXT | oui | PK 2 |  |
| `accessoire_effet_id` | TEXT | oui | → accessoire_effet.id |  |
| `valeur` | INTEGER | non |  | valeur tirée dans [bonus_min, bonus_max] de l'effet ; NULL si l'effet n'a pas de fourchette |
| `maudit` | INTEGER | oui |  |  |
| `competence_id` | TEXT | non | → competence.id | effet « Compétence X » : la compétence choisie, de cette caractéristique (décision R54, migration 0037) |
| `arme_famille_id` | TEXT | non | → arme_famille.id | effet « +5 dégâts avec une catégorie d'arme » : la famille choisie (migration 0037) ; effet « Un point de maîtrise d'arme » : la famille du point (R151, migration 0076 ; « ne peut changer une fois décidé » n'est qu'un rappel), +1, −1 maudit (R54) : v_personnage_maitrise_arme |

### `personnage_objet`

Les objets du personnage (migration 0183, relecture du 2026-12-14, F11 ; avant, personnage_inventaire et personnage_ceinture, deux tables du même dessin), un par emplacement : `lieu` 'sac' (« INVENTAIRE | SAC », AA39:AY… : une ligne par objet, `rang` de la ligne, quantité d'au moins 1) ou 'ceinture' (demande du propriétaire, migration 0031 : ses 3 emplacements d'objets rapides, utilisables en IC ; guide « Fiche de personnage : Accessoires et Ceinture » : « La ceinture […] possède 3 emplacements d'objets rapides », « Les objets dans la ceinture ne peuvent pas dépasser le nombre de 3 » ; section Ceinture dans la page « Inventaire/Sac à dos » depuis la migration 0124, décision R272 ; `rang` de 1 à 3 = l'emplacement, un objet par emplacement ; quantité de 0 : un carquois ou un sac de projectiles vide, décision R89, migration 0052). `ressource_id` : l'objet du catalogue ; `nom` : le nom écrit sur la fiche, toujours écrit (doublon voulu de ressource.nom : un carquois renommé sur le site de dev se reconnaît à son identifiant et la fiche garde l'ancien nom, R89 ; il ne suit jamais le catalogue). Quand le catalogue retire la ressource (R42), l'objet reste sous son nom : le service détache seulement `ressource_id`.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `lieu` | TEXT | oui | PK 2 |  |
| `rang` | INTEGER | oui | PK 3 |  |
| `ressource_id` | TEXT | non | → ressource.id |  |
| `nom` | TEXT | oui |  |  |
| `quantite` | INTEGER | oui |  |  |

### `personnage_action_usage`

Compteurs d'usage des actions (décision R173, migration 0085 : « Il faudrait lister toutes les actions utilisables […]. Il faudrai pouvoir les sélectionner pour les "consommer" (et griser si plus utilisable). Un bouton "fin de combat" permet de remettre tous les compteur X/combat au maximum. Le compteur 1/ jour / semainee lui ne peut que remonter manuellement. » ; « les compteurs s'enregistrent avec la fiche »). Une ligne par action à limite lisible dont le compteur est entamé : `action_id`, la clé de l'action fabriquée par le moteur de la fiche (lib/fiche-moteur.mjs : un don de classe, le don de base de la race, l'effet d'un accessoire, une capacité d'une arme élémentaire, un effet de l'armure élémentaire, une entrée du tableau du Mage Bleu obtenue par un don « Variable » (`entree:<id>`, décision R181) ; un don présent dans deux classes d'un bi-classé a un compteur par identifiant de don) ; pas de clé étrangère : l'action dépend de l'équipement porté et de l'état de la fiche, et une clé sans action correspondante est ignorée par la page. `restants` : les utilisations qui restent (entier >= 0 ; 0 = action grisée). Une ligne absente = compteur au maximum, comme personnage.mode_hyper_semaine NULL (R172) : le maximum est une règle (limite lue dans le texte du don, de l'accessoire, de l'arme ou de l'armure), jamais stocké. « Fin de combat » remonte au maximum les compteurs « par combat », les autres ne remontent qu'à la main (R173).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | oui | PK 1, → personnage.id |  |
| `action_id` | TEXT | oui | PK 2 | clé de l'action du moteur de la fiche (sans clé étrangère) |
| `restants` | INTEGER | oui |  | utilisations restantes ; ligne absente = au maximum |

### `groupe`

Groupe de jeu : la table d'un one-shot (« OS ») ou d'une campagne. Ses membres voient les fiches qui y sont inscrites.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `nom` | TEXT | oui |  |  |
| `nature` | TEXT | oui |  |  |
| `cree_le` | TEXT | oui |  |  |

### `groupe_membre`

Membres d'un groupe et fiche inscrite (demande du propriétaire) : un joueur peut être dans plusieurs groupes et avoir plusieurs fiches, mais n'inscrit qu'UNE fiche par groupe : une ligne par (groupe, membre), et inscrire une autre fiche remplace `personnage_id` (la précédente est désinscrite). La fiche inscrite devient visible de tous les membres du groupe, et d'eux seuls : ses autres fiches restent cachées (v_personnage_visible). On inscrit sa propre fiche ou un prétiré (décision R410) : les déclencheurs groupe_membre_fiche_d_un_autre_ajout et _maj, ci-dessous, refusent la fiche d'un autre joueur.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `groupe_id` | TEXT | oui | PK 1, → groupe.id |  |
| `utilisateur_id` | TEXT | oui | PK 2, → utilisateur.id |  |
| `role` | TEXT | oui |  | MJ de la table ou joueur |
| `personnage_id` | TEXT | non | → personnage.id | fiche inscrite ; NULL = aucune (membre qui n'a pas encore inscrit de fiche, MJ) |
| `rejoint_le` | TEXT | oui |  |  |

### `personnage_choisi`

Personnage avec lequel un compte lance les dés depuis le robot Discord (`/personnage`) : un choix par compte au plus, propre à chaque site (la synchro des fiches ne le copie pas). Effacer le compte ou la fiche emporte le choix ; que la fiche soit bien celle du compte, le service le vérifie à chaque lecture.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `utilisateur_id` | TEXT | oui | PK, → utilisateur.id |  |
| `personnage_id` | TEXT | oui | → personnage.id |  |

### `galerie_image`

Image de la galerie : qui l'a faite, qui l'a mise en ligne, si elle est floutée, retirée ou supprimée ; jamais le fichier. L'identifiant dit l'image, et les deux sites parlent de la même ligne : portrait:<empreinte> (un prétiré ou le bestiaire la porte, ou l'a portée : une seule ligne, où qu'elle serve), fiche:<fiche>:<empreinte> (portrait ou image de biographie d'une autre fiche), illustration:<empreinte>, site:<clé>. Une ligne dont l'image n'est plus en place est sans effet. Deux dates, une par groupe de champs, départagent les deux sites : le tag d'un côté (`modifiee_le` : titre, genre, nom, proprietaire et les liens), ce qu'un Créateur décide de l'autre (`moderee_le` : floutee, retiree_le, supprimee_le).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK |  |
| `source` | TEXT | oui |  | 'site' : le logo et les écus, des fichiers du code |
| `personnage_id` | TEXT | non | → personnage.id | source 'fiche' : la fiche dont c'est (ou c'était) le portrait ou une image de biographie |
| `empreinte` | TEXT | non |  | portrait et fiche : lib/portrait.mjs#empreinte de la data URL ; illustration : début du sha256 des octets reçus ; NULL : image du code |
| `titre` | TEXT | non |  | d'une illustration ; NULL : sans titre |
| `genre` | TEXT | non |  | NULL : aucun tag écrit, le service le calcule |
| `nom` | TEXT | non |  | de l'artiste ou de l'outil ; NULL : inconnu |
| `proprietaire` | TEXT | non |  | d'une image faite par une IA |
| `modifiee_le` | TEXT | non |  | du tag |
| `floutee` | INTEGER | oui |  |  |
| `retiree_le` | TEXT | non |  | hors de la galerie, toujours où elle sert |
| `supprimee_le` | TEXT | non |  | trace d'une image effacée du site |
| `moderee_le` | TEXT | non |  | des trois précédents |
| `mise_en_ligne_par` | TEXT | non | → utilisateur.id | NULL : inconnu, compte effacé ou absent de ce site |
| `mise_en_ligne_le` | TEXT | non |  | NULL : inconnu |

### `galerie_lien`

Liens du tag d'une image, dans l'ordre où ils s'affichent : l'adresse seule, http ou https.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `image_id` | TEXT | oui | PK 1, → galerie_image.id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `url` | TEXT | oui |  |  |

### `galerie_fichier`

Fichier d'une illustration (déposée dans la galerie) : l'image et sa vignette, les seuls BLOB de la base ; à part, pour que la liste ne les lise jamais. Une illustration supprimée n'a plus de ligne ici (la trace reste dans galerie_image) ; les images des fiches et du bestiaire restent dans leurs tables.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `image_id` | TEXT | oui | PK, → galerie_image.id |  |
| `type` | TEXT | oui |  | de l'image et de sa vignette |
| `largeur` | INTEGER | oui |  |  |
| `hauteur` | INTEGER | oui |  |  |
| `vignette` | BLOB | oui |  | avant `contenu` : la lire ne parcourt pas l'image entière |
| `contenu` | BLOB | oui |  | octets : la limite des portraits (700 000 caractères de data URL) |

### `v_personnage_niveau`

*vue*

Niveau global et niveaux de classe d'un personnage. Niveau global = plus haut niveau dont l'XP minimale est atteinte (Personnage!W8 : VLOOKUP(S11; BDD!G2:H21; 2; 1)). Niveaux de classe : décision R2 (« un "monoclasse" choisit automatiquement sa 2e classe au niveau 11 ») : mono-classe : classe 1 = min(20, 2 × niveau global), classe 2 = 2 × niveau global − classe 1 ; bi-classe : chacune = niveau global (G9, G11).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | non |  |  |
| `niveau_global` | INTEGER | non |  |  |
| `niveau_classe_1` | — | non |  |  |
| `niveau_classe_2` | — | non |  |  |

### `v_personnage_don_acquis`

*vue*

Dons acquis d'une fiche (décision R32, migration 0076) : le miroir de lib/fiche-moteur.mjs#donsAcquis. Pour chaque classe prise qui a des niveaux (niveau de classe >= 1, v_personnage_niveau ; la seconde d'un mono-classe n'en a qu'au niveau global 11, R2), ses dons jusqu'au niveau de classe atteint, de sa spécialité quand ils en ont une (celle de la fiche), et, pour un don à choix (nature 'choix'), seulement s'il est choisi (personnage_capacite). Sert aux sources de maîtrise d'arme (R148), aux NM gagnés des dons (R154), aux dons « Variable » du Mage Bleu (R181) et au plafond de NPM relevé par un don (R188).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | non |  |  |
| `classe_rang` | INTEGER | non |  |  |
| `classe_id` | TEXT | non |  |  |
| `capacite_id` | TEXT | non |  |  |

### `v_personnage_maitrise_part`

*vue*

Sources de maîtrise d'arme acquises par une fiche (décisions R32, R148) : les parts (maitrise_arme_part) des lignes de classe_maitrise_arme des classes prises, dès le niveau de classe 1, et des dons acquis (v_personnage_don_acquis). `classe_id` : la classe de la source (celle du don pour un don) ; `classe_rang` : son rang sur la fiche (1 ou 2). Une ligne par part ; ce que chaque part donne, avec les choix de la fiche : v_personnage_maitrise_arme. `sauf_arme_famille_id` (migration 0141, R346 (6)) : la famille pour laquelle une part 'suit' ne retire rien ; NULL = aucune exception. `source_id` (calculé, migration 0167) : l'id du don, ou '<classe_id>#maitrise-arme:<rang de la ligne>' ; `part_id` : maitrise_arme_part.id.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | non |  |  |
| `source_id` | BLOB | non |  |  |
| `rang` | INTEGER | non |  |  |
| `classe_rang` | INTEGER | non |  |  |
| `classe_id` | TEXT | non |  |  |
| `capacite_id` | TEXT | non |  |  |
| `genre` | TEXT | non |  |  |
| `points` | INTEGER | non |  |  |
| `arme_famille_id` | TEXT | non |  |  |
| `limite_famille` | INTEGER | non |  |  |
| `sauf_arme_famille_id` | TEXT | non |  |  |
| `part_id` | INTEGER | non |  |  |

### `v_personnage_maitrise_arme`

*vue*

Points de maîtrise d'arme d'une fiche, par famille (décisions R148, R149, R151, R54, migration 0076) : le pendant SQL du calcul de la page /fiche/. Une ligne par famille qui reçoit au moins une source : * les parts imposées des sources acquises (v_personnage_maitrise_part) ; * chaque point choisi (personnage_maitrise_choix) d'une part à choisir acquise, de rang au plus ses points, sur une de ses options (v_maitrise_arme_part_famille) ; un choix hors de la liste ou d'une source perdue ne compte pas (règles maitrise_hors_choix, maitrise_source_perdue) ; * les parts qui suivent (« avec l'arme déterminée avant », le −1 de l'Épéiste : R151) : leurs points sur la famille choisie pour le point 1 de la ligne `au_choix` de la classe du don ; rien tant qu'elle n'est pas choisie, ni quand c'est la famille exceptée de la part (sauf_arme_famille_id : « -1 point de maîtrise de l'autre arme (sauf si c'est dague) » de l'Épéiste, R346 (6), migration 0141) ; * l'accessoire « Un point de maîtrise d'arme » (accessoire_effet_cible 'maitrise_arme') : sa valeur sur sa famille (personnage_accessoire.arme_famille_id), de signe contraire s'il est maudit (R54) ; jamais ARME DE MONSTRES (R45). `points` : leur somme, au moins 0 (« sans descendre sous 0 », R151), sans plafond ; `points_comptes` : au plus le plafond (maitrise_arme.des_max − maitrise_arme.des_sans_maitrise = 4 points, R149 ; au-delà, règle maitrise_plafond de v_personnage_controle) ; `des` : maitrise_arme.des_sans_maitrise + points_comptes (5 dés au plus). Une limite écrite dépassée (maitrise_meme_famille, R150) ne retire aucun point : la vue compte, le contrôle signale.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | non |  |  |
| `arme_famille_id` | TEXT | non |  |  |
| `points` | — | non |  |  |
| `points_comptes` | — | non |  |  |
| `des` | — | non |  |  |

### `v_personnage_visible`

*vue*

Qui voit quelle fiche (demande du propriétaire) : une ligne par (fiche, utilisateur, motif) ; un utilisateur voit une fiche s'il a au moins une ligne. Motifs, d'après utilisateur.niveau (décision R318, migration 0134) : 'proprietaire' ; 'admin' (niveau 'createur' : toutes les fiches) ; 'tous' (visibilité 'tous' : niveaux 'joueur', 'mj' et 'createur', jamais l'Observateur) ; 'mj' (visibilité 'mj' : niveaux 'mj' et 'createur') ; 'groupe' (membres du groupe `groupe_id` où la fiche est inscrite) ; 'partage' (utilisateur désigné par le propriétaire). La vue ne connaît que les comptes : le prétiré, ouvert à tout visiteur connecté ou non (R307), l'est par le service (`nature = 'pretire'`, serveur/fiches.mjs), pas par elle.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | non |  |  |
| `utilisateur_id` | TEXT | non |  |  |
| `motif` | — | non |  |  |
| `groupe_id` | TEXT | non |  |  |

### `v_personnage_controle`

*vue*

Contrôle d'une fiche : une ligne par règle enfreinte (vide = fiche conforme pour ces règles). `regle` est une clé stable ; `detail` dit quoi. Seules des règles écrites dans la base sont vérifiées (matrices de la fiche, onglets, guide, décisions R2, R3, R8, R11, R15, R16, R20, R23, R24, R25, R26, R33, R45, R73, R95, R96, R481, R100, R104, R118, les maîtrises d'armes de R148 à R151, R154, l'armure de R165, les armes élémentaires de R167, les dons « Variable » de R181, le plafond de NPM de R188, la santé du Potentiel Illimité de R225 et les spécialisations magiques de R236) ; ce qui demande le moteur (bonus de classe, d'équipement, nombre de sorts, poids d'armure portable de R165) n'est pas ici. Toute fiche est contrôlée, même inachevée : il n'y a plus de statut (demande du propriétaire, migration 0038) ; une ligne signale, elle n'empêche pas d'enregistrer.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `personnage_id` | TEXT | non |  |  |
| `regle` | — | non |  |  |
| `detail` | BLOB | non |  |  |

## 14. ÉDITION : le journal des modifications faites depuis le site de dev (saisie, jamais importée ; migration 0017)

### `modification_lot`

Un enregistrement fait depuis une page (le bouton de confirmation) : toutes ses modifications passent ou aucune. Un lot en conflit est résolu sur /mise-a-jour/ : resolu_le, resolu_par, resolution (migration 0072). Ses lignes de `modification` restent 'conflit', avec leur `detail`, comme trace : le lot n'est jamais effacé ; ce qui en est gardé passe par un NOUVEAU lot normal du journal.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | UUID tiré par le service |
| `fait_le` | TEXT | oui |  |  |
| `auteur_id` | TEXT | non | → utilisateur.id | NULL avant la connexion Discord (1.0) : quiconque ouvre le site de dev |
| `page_id` | TEXT | non |  | page d'où l'enregistrement est fait (« races/elfe-noir ») ; sans clé étrangère : une page créée par l'édition peut ne pas encore être dans les règles livrées |
| `resume` | TEXT | oui |  | « Métier Forgeron : bonus_brut » : ce que le service a fait, lisible |
| `resolu_le` | TEXT | non |  |  |
| `resolu_par` | TEXT | non | → modification_lot.id |  |
| `resolution` | TEXT | non |  |  |
| `nature` | TEXT | oui |  |  |
| `decision` | TEXT | non |  |  |
| `auteur_nom` | TEXT | non |  |  |

### `modification`

Une ligne de table touchée par un lot. `cle` = la clé primaire de la ligne ({"id": "metiers/forgeron"}) ; `avant` / `apres` = les colonnes modifiées (toute la ligne pour une insertion ou une suppression). État : 'en_attente' (dans la base vivante, pas encore dans les règles livrées), 'integree' (les règles contiennent déjà la ligne, sans qu'une livraison l'ait apportée : le rejeu l'a trouvée faite), 'conflit' (les règles livrées ont changé la ligne autrement : elle n'est pas rejouée, `detail` dit pourquoi). Un lot en conflit le reste en entier jusqu'à sa résolution (modification_lot.resolu_le), qui écrit un nouveau lot ; ses lignes restent alors 'conflit', comme trace. Une ligne LIVRÉE (sa clé (lot_id, rang) est dans historique_modification, section 15) quitte ce journal : elle ne vit plus que dans l'historique (migration 0182, serveur/base-vivante.mjs#integrerLivrees) ; l'en-tête du lot (modification_lot) reste.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `lot_id` | TEXT | oui | PK 1, → modification_lot.id |  |
| `rang` | INTEGER | oui | PK 2 | ordre d'application dans le lot |
| `table_nom` | TEXT | oui |  |  |
| `cle` | TEXT | oui |  |  |
| `operation` | TEXT | oui |  |  |
| `avant` | TEXT | non |  |  |
| `apres` | TEXT | non |  |  |
| `etat` | TEXT | oui |  |  |
| `detail` | TEXT | non |  | raison d'un conflit ; NULL sinon |
| `apercu` | TEXT | non |  |  |

### `lot_de_changements`

Un lot de changements déposé par une session de Claude (lot 6 du chantier « la base du site de dev devient la source de vérité », R274, R275 ; migration 0128 ; format : client/src/lib/lot-de-changements.mjs). Le dépôt n'écrit rien dans le contenu : le service l'essaie à blanc sur une copie, puis le propriétaire l'applique ou le refuse. L'application écrit les tables et un lot du journal (`lot_id`, de la nature du lot) d'un seul bloc ; une valeur changée entre-temps n'est pas écrite. « Annuler ce lot » écrit un autre lot du journal (`annulation_lot_id`). Une proposition n'est jamais effacée. Sans index sur `etat` : petite table, lue par id ou en entier.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | TEXT | oui | PK | UUID tiré par le service |
| `depose_le` | TEXT | oui |  |  |
| `titre` | TEXT | oui |  | l'en-tête du lot, tiré du dépôt (titre, nature, decision, auteur : les colonnes font foi, 0181) |
| `nature` | TEXT | oui |  |  |
| `decision` | TEXT | non |  |  |
| `auteur` | TEXT | non |  | texte libre de l'en-tête ; NULL : non dit |
| `contenu` | TEXT | oui |  |  |
| `etat` | TEXT | oui |  |  |
| `essai` | TEXT | non |  |  |
| `essaye_le` | TEXT | non |  |  |
| `decide_le` | TEXT | non |  |  |
| `lot_id` | TEXT | non | → modification_lot.id, unique | le lot du journal écrit à l'application ; présent ssi appliqué ou annulé |
| `verrous_ouverts` | TEXT | non |  |  |
| `annule_le` | TEXT | non |  |  |
| `annulation_lot_id` | TEXT | non | → modification_lot.id, unique | le lot du journal qui annule celui-ci ; présent ssi etat = 'annule' |
| `bilan` | TEXT | non |  |  |

### `numero_donne`

Le plus haut numéro jamais donné, par table et colonne de clé entière (lot 6 du chantier, garde-fou 11 : « Un numéro n'est jamais redonné, même par un lot ou après une restauration » ; migration 0128). Jamais diminué : le service le monte quand il donne un numéro (application d'un lot). Le numéro suivant dépasse le maximum de ce plafond, de la table et des traces du journal (`modification`) et de l'historique (`historique_modification`) : une ligne retirée, un lot annulé ou une base restaurée ne font pas redonner un numéro.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `table_nom` | TEXT | oui | PK 1 |  |
| `colonne` | TEXT | oui | PK 2 |  |
| `plafond` | INTEGER | oui |  |  |

### `note_version_brouillon`

La note de version en préparation sur le site de dev (page /mise-a-jour/ : le champ libre que les admins remplissent, en plus de la liste calculée ; migration 0023). Une seule ligne. `livraison_id` : la livraison figée quand « Effectuer la mise à jour » est lancée (son texte part avec elle ; migration 0182, ex-`lot`) ; la ligne est vidée quand une livraison apporte la note de version de cette livraison (client/serveur/base-vivante.mjs).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | oui | PK |  |
| `texte` | TEXT | non |  | Markdown ; NULL : rien d'écrit |
| `modifie_le` | TEXT | non |  |  |
| `livraison_id` | TEXT | non |  |  |
| `majeure` | INTEGER | non |  | la case « Version majeure » (migration 0070) : 1 = cochée, la prochaine mise à jour est la X+1.0 (PR de livraison avec [V: X+1]) ; NULL = décochée ; part avec le lot |

### `migration_recue`

Ce que la base a reçu : une ligne par migration data/migrations/NNNN-<nom>.sql reçue par CETTE base (lot 7 du chantier « la base du site de dev devient la source de vérité », R274, R275 ; migration 0129). Propre à chaque base : un extrait la garde VIDE, le service remplit celle de sa base vivante, jamais dans un extrait ni un paquet (lib/tables-de-la-base.mjs#TABLES_DU_JOURNAL). Une ligne n'est jamais réécrite : une migration reçue l'est une fois, sur place ou par une reconstruction. Sans index : petite table, lue par numéro ou en entier.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `numero` | INTEGER | oui | PK | le NNNN du fichier (« 129 » pour 0129-…) |
| `fichier` | TEXT | oui |  |  |
| `empreinte` | TEXT | oui |  |  |
| `recue_le` | TEXT | oui |  |  |
| `mode` | TEXT | oui |  |  |
| `version_du_site` | TEXT | non |  |  |

## 15. NOTES DE VERSION : ce que chaque version a changé dans les règles, et l'historique des modifications faites sur le site de dev

### `note_version`

Une version livrée (dev → master) : « 0.2 » (X.Y : la production ne porte que deux chiffres), sa date, le champ libre des admins.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `version` | TEXT | oui | PK |  |
| `publiee_le` | TEXT | oui |  |  |
| `depuis` | TEXT | non |  |  |
| `texte` | TEXT | non |  | champ libre des admins (Markdown) ; NULL : rien d'écrit |
| `livraison_id` | TEXT | non | unique |  |
| `exemple` | INTEGER | oui |  | 1 : donnée de démonstration (lorem ipsum, demande du propriétaire tant qu'aucune version n'a été livrée), retirée par la première vraie mise à jour |

### `note_version_ligne`

Une ligne de la liste calculée : une modification d'un champ d'une entité entre la production et la nouvelle version. `domaine` range la ligne (sorts, magies, classes et leurs dons, races, métiers, guide, Codex, bestiaire : migration 0032 ; armes : 0034 ; composants : 0040 ; chronologie, mots-clés : 0043 ; armures et boucliers : 0046 ; équipement, les panneaux de règles des pages de l'équipement : 0056), `groupe` et `entite` la nomment (« Lumière » › « Flash »), au nom qu'elle porte dans la nouvelle version (l'ancien pour une entité retirée). `sens` : la couleur (vert, rouge, gris) d'après les critères du propriétaire (client/src/lib/notes-de-version.mjs) ; le détail d'une case qui se lit en morceaux (valeur de base, expression de NM), chacun avec son sens : note_version_ligne_partie (migration 0156 : c'était la colonne JSON `parties`). `table_nom`, `cle`, `colonne` : la trace de la ligne de la base d'où elle vient.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `version` | TEXT | oui | PK 1, → note_version.version |  |
| `rang` | INTEGER | oui | PK 2 | ordre d'affichage |
| `domaine` | TEXT | oui |  |  |
| `groupe` | TEXT | non |  |  |
| `entite` | TEXT | oui |  |  |
| `champ` | TEXT | non |  | libellé de la colonne (« Coût ») ; NULL : l'entité entière (ajoutée, retirée) |
| `nature` | TEXT | oui |  |  |
| `avant` | TEXT | non |  |  |
| `apres` | TEXT | non |  |  |
| `sens` | TEXT | oui |  |  |
| `table_nom` | TEXT | non |  |  |
| `cle` | TEXT | non |  | clés dans l'ordre de la clé primaire de table_nom (0181, F10) ; NULL : ligne agrégée (F8) |
| `colonne` | TEXT | non |  |  |

### `note_version_ligne_partie`

Un morceau du détail d'une ligne (migration 0156, constat F7 de la relecture du 2026-12-14) : `n` son rang dans la ligne (1, 2…), `partie` ce qu'il détaille ('valeur' : la valeur de base de la case ; 'nm' : l'expression de NM), avant et après tels qu'écrits (NULL : rien de ce côté), `sens` la couleur de ce morceau. Le `sens` de la ligne est calculé de ses morceaux (client/src/lib/notes-de-version-sens.mjs#sensDuChangement) et reste stocké sur la ligne. Une ligne sans détail n'a aucun morceau. Lire avec ORDER BY version, rang, n.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `version` | TEXT | oui | PK 1, → note_version_ligne.version |  |
| `rang` | INTEGER | oui | PK 2, → note_version_ligne.rang |  |
| `n` | INTEGER | oui | PK 3 |  |
| `partie` | TEXT | oui |  |  |
| `avant` | TEXT | non |  |  |
| `apres` | TEXT | non |  |  |
| `sens` | TEXT | oui |  |  |

### `historique_lot`

Le journal du site de dev une fois livré : qui a changé quoi, quand, avant et après (docs/feuille-de-route.md : modifications historisées). Les tests qui vérifient l'import (effectifs, textes cités, fidélité d'une page à son onglet) s'en servent pour ne plus contrôler ce que le site a modifié : le propriétaire a fait du site la source des règles. Deux tables (migration 0180, constat F1 de la relecture du 2026-12-14) : l'en-tête du lot, puis ses lignes. Un lot : son en-tête (comme modification_lot). `version` : la note de version qui le contient ; NULL : pas encore livré, rien d'autre (R381 : les lots d'avant la 0.7, « rapatriés à la main », sont rattachés à la version qui les contient, la mention n'est pas gardée).

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `lot_id` | TEXT | oui | PK |  |
| `fait_le` | TEXT | oui |  |  |
| `resume` | TEXT | oui |  | résumé du lot (modification_lot.resume) |
| `nature` | TEXT | oui |  |  |
| `decision` | TEXT | non |  |  |
| `version` | TEXT | non | → note_version.version | version qui l'a livré ; NULL : pas encore livré |

### `historique_modification`

Une ligne d'un lot (une ligne de table touchée, comme `modification`) : lue par rang dans son lot.

| Colonne | Type | Obligatoire | Clé | Description |
| --- | --- | --- | --- | --- |
| `lot_id` | TEXT | oui | PK 1, → historique_lot.lot_id |  |
| `rang` | INTEGER | oui | PK 2 |  |
| `table_nom` | TEXT | oui |  |  |
| `cle` | TEXT | oui |  |  |
| `operation` | TEXT | oui |  |  |
| `avant` | TEXT | non |  |  |
| `apres` | TEXT | non |  |  |
