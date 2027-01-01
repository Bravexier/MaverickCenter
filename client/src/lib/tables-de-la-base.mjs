// Les tables de la base qui ne sont pas des règles, ou pas des textes à lire comme tels, chacune dans une seule liste (data/schema.sql ;
// test/tables-de-la-base.test.mjs les compare au schéma) :
//   - hors des règles (TABLES_HORS_REGLES), sections 13 à 15 : les fiches de personnages et les groupes de jeu (section 13 :
//     lib/fiche-format.mjs#TABLES_FICHES), le journal de l'édition et le brouillon de la note de version (section 14 : TABLES_DU_JOURNAL), les notes de
//     version et l'historique des modifications du site (section 15 : TABLES_DES_NOTES) — jamais modifiées par l'édition
//     (serveur/edition-journal.mjs#TABLES_INTERDITES) ;
//   - dérivées (TABLES_DERIVEES : section 11, `-- @derivee`, hors tables de recherche plein texte) : recalculées par le build depuis les autres ;
//   - les traces gardées telles quelles (TRACES_TELLES_QUELLES) : l'écriture d'une source, jamais corrigée ni réécrite (skill base-orthographe).
// Le repère d'un mot-clé (`repere`, migrations 0135 et 0136) est un texte de règles comme un autre : il porte le nom, l'adresse et la définition du
// mot-clé qui n'a ni page ni sort, et se lit donc (mentions, balises réécrites, note de version).
// Aucune n'est lue comme un texte de règles par les balises du glossaire des mots-clés (lib/mots-cles-db.mjs#textesDeLaBase : ni contrôlée par
// db:check, ni réécrite au rejeu du journal).
// Le classement en trois classes (contenu, propre au site, calculée) est en bas de ce fichier. Sans dépendance (sauf lib/fiche-format.mjs, pur).
import { TABLES_FICHES } from './fiche-format.mjs';

/**
 * Section 14 : le journal des modifications du site de dev, les lots de changements déposés et le plafond des numéros donnés (migration 0128), le
 * brouillon de la note de version, et les migrations que cette base a reçues (migration 0129, propre à chaque base) — dans l'ordre de data/schema.sql
 * (la base vivante les recopie dans cet ordre : serveur/base-vivante.mjs#TABLES_EDITION).
 */
export const TABLES_DU_JOURNAL = Object.freeze([
  'modification_lot', 'modification', 'lot_de_changements', 'numero_donne', 'note_version_brouillon', 'migration_recue',
]);

/** Section 15 : les notes de version et l'historique des modifications faites sur le site de dev (des traces qui citent la production d'avant). */
export const TABLES_DES_NOTES = Object.freeze(['note_version', 'note_version_ligne', 'note_version_ligne_partie', 'historique_lot', 'historique_modification']);

/** Sections 13 à 15 : tout ce qui n'est pas une règle. */
export const TABLES_HORS_REGLES = Object.freeze([...TABLES_FICHES, ...TABLES_DU_JOURNAL, ...TABLES_DES_NOTES]);

/** Section 11 : les tables dérivées (`-- @derivee`), hors tables de recherche plein texte (FTS5). Aucune depuis la migration 0139 (décision R326). */
export const TABLES_DERIVEES = Object.freeze([]);

/**
 * Les tables calculées que la migration 0139 (décision R326) a retirées (la table des liens, ses candidats, la recherche plein texte des pages et des entités) et
 * que porte encore une base d'avant : la production reste à l'ancienne structure jusqu'à sa mise à jour. Elles gardent leur classe « calculée » (jamais copiées ni
 * comparées) ; une base d'après la 0139 n'en a plus.
 */
export const TABLES_CALCULEES_RETIREES = Object.freeze(['lien', 'lien_candidat', 'page_fts', 'entite_fts']);

/**
 * Les traces de l'import gardées telles qu'écrites : écarts entre sources, corrections, commentaires orphelins (empreinte de leur
 * texte), alias des pages, dictionnaire des sources.
 */
export const TRACES_TELLES_QUELLES = Object.freeze(['ecart_source', 'correction', 'commentaire_orphelin', 'alias', 'source', 'classeur', 'source_onglet']);

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Le classement de TOUTES les tables (lot 5 du chantier « la base du site de dev devient la source de vérité » : docs/chantier-base-de-dev.md, R274,
// garde-fou 9). Chaque table de la base est de l'une de trois classes, et une table que le classement ne connaît pas est refusée par le test
// (test/tables-de-la-base.test.mjs : ses listes sont comparées à data/schema.sql, section par section) — une migration qui ajoute une table l'ajoute
// ici, à la liste de sa classe :
//   - « contenu » : ce que le site de dev est la source de (les règles des sections 0 à 10, les notes de version et l'historique, section 15) ;
//     l'extrait pour les sessions de Claude et l'attestation de la production en recopient ou en comptent l'empreinte (serveur/extrait.mjs) ;
//   - « propre au site » : ce qu'un visiteur ou le service écrit (fiches, comptes, groupes : section 13 ; journal, brouillon de la note et migrations
//     reçues par la base : section 14) ;
//     jamais dans un extrait ni un paquet : une table de cette classe y est vide ;
//   - « calculée » : recalculée par le build depuis le contenu (tables dérivées, recherche plein texte et ses tables d'ombre, tables internes de SQLite) ;
//     hors de toute empreinte.
// ---------------------------------------------------------------------------------------------------------------------------------------------------

/** Les trois classes d'une table. */
export const CLASSES_DE_TABLES = Object.freeze({ CONTENU: 'contenu', PROPRE_AU_SITE: 'propre_au_site', CALCULEE: 'calculee' });

/** Sections 0 à 10 de data/schema.sql : les règles, le lore et leurs traces (la section 11 est calculée ; la 12 est faite de vues). */
export const TABLES_DE_REGLES = Object.freeze([
  'famille', 'type_page', 'page', 'alias', 'mot_cle', 'categorie_mot_cle', 'mot_cle_ancienne_cle', 'repere', 'synonyme',
  'page_ancienne_adresse', 'page_tag', 'classeur', 'source', 'source_onglet', 'page_source', 'page_table', 'panneau_regles', 'panneau_regles_bloc', 'composant_onglet', 'annonce', 'regles_onglet',
  'regles_onglet_entree', 'caracteristique', 'competence', 'niveau_global', 'niveau_deblocage', 'seuil_niveau', 'regle_constante',
  'entrainement_palier', 'initiative_agilite', 'type_don', 'posture', 'posture_effet', 'posture_critique', 'magie', 'magie_resistance',
  'magie_incompatibilite', 'magie_ethnie_secondaire', 'magie_dieu', 'magie_specialisation', 'sort', 'sort_type', 'sort_mode', 'sort_bonus_maitrise',
  'sort_etat', 'sort_mot_cle', 'type_degats', 'cible_defense_generique', 'type_sort', 'commentaire_orphelin', 'legende_sort', 'regle_magie', 'resistance_palier',
  'etat', 'etat_magie', 'etat_stade', 'etat_palier', 'meteo', 'meteo_effet', 'mode_texte', 'mode_hyper_depassement', 'mode_super_objet',
  'mode_hyper_effet', 'mode_hyper_lecture', 'dieu', 'evenement', 'evenement_extrait', 'categorie_chronologie', 'evenement_categorie', 'categorie_classe', 'classe',
  'specialite', 'capacite', 'objet_depart', 'classe_objet_depart', 'classe_maitrise_armure', 'classe_maitrise_arme', 'maitrise_arme_part',
  'maitrise_arme_part_liste', 'capacite_nm_gagne', 'classe_annexe_entree', 'capacite_variable', 'capacite_npm_plafond',
  'capacite_condition_emplacements', 'don_bonus', 'objet_legendaire', 'objet_legendaire_magie', 'objet_legendaire_bloc', 'race', 'race_mensuration', 'race_restriction_carac', 'ethnie', 'ethnie_resistance', 'race_classe', 'race_magie',
  'race_don', 'race_don_tableau_colonne', 'race_don_tableau_ligne', 'race_don_tableau_cellule', 'echelle_relation', 'peuple',
  'relation_peuple', 'invocation', 'invocation_capacite_commune', 'invocation_resistance', 'invocation_bloc', 'invocation_bloc_magie', 'creature',
  'creature_ressource', 'creature_caracteristique', 'creature_bonus_npm', 'creature_attaque', 'creature_attaque_type', 'creature_capacite',
  'creature_capacite_sort', 'creature_capacite_resistance', 'creature_effet', 'monstre_regle', 'monstre_echelle', 'monstre_butin_objet',
  'monstre_groupe', 'monstre_type', 'alignement', 'lieu', 'monstre_espece', 'monstre_espece_lieu', 'monstre_espece_bloc', 'monstre_butin_tranche', 'monstre_butin', 'monstre', 'monstre_rubrique',
  'monstre_caracteristique', 'monstre_attaque', 'monstre_attaque_type', 'monstre_capacite_commune', 'monstre_capacite', 'monstre_capacite_valeur', 'monstre_defense',
  'monnaie', 'niveau_alchimie', 'affinite', 'arme_famille', 'arme_type', 'ressource', 'materiau_arme', 'materiau_armure',
  'materiau_bouclier', 'materiau', 'gemme', 'bois', 'ingredient_alchimie', 'potion', 'potion_etat', 'kit_alchimie', 'fiole_verre', 'recette', 'recette_genre_test',
  'recette_produit', 'recette_ingredient', 'baton_magique', 'metier', 'metier_bonus', 'metier_recette_famille', 'metier_objet_depart', 'arme',
  'arme_degats', 'arme_prerequis', 'arme_elementaire', 'arme_elementaire_degats', 'arme_elementaire_type_competence',
  'armure_emplacement', 'armure', 'armure_degats', 'armure_elementaire', 'armure_elementaire_effet', 'bouclier_classe', 'bouclier_poids', 'bouclier',
  'amelioration_cible', 'amelioration_equipement', 'accessoire_emplacement', 'accessoire_propriete', 'accessoire_effet', 'accessoire_effet_gemme',
  'accessoire_effet_cible', 'accessoire_monture', 'familier', 'familier_effet', 'batiment', 'machine_guerre', 'maladie', 'maladie_methode',
  'ecart_source', 'correction',
]);

/** Classe « contenu » : les règles, plus les notes de version et l'historique des modifications du site (section 15). */
export const TABLES_DE_CONTENU = Object.freeze([...TABLES_DE_REGLES, ...TABLES_DES_NOTES]);

/**
 * Classe « propre au site » : les fiches, les comptes et les groupes (section 13), le journal de l'édition, le brouillon de la note et les migrations
 * reçues par la base (section 14).
 */
export const TABLES_PROPRES_AU_SITE = Object.freeze([...TABLES_FICHES, ...TABLES_DU_JOURNAL]);

/** Les tables de recherche plein texte (FTS5, section 11) : aucune depuis la migration 0139 (décision R326) ; leurs tables d'ombre : OMBRES_DE_RECHERCHE. */
export const TABLES_DE_RECHERCHE = Object.freeze([]);

/** Classe « calculée » : les tables dérivées et la recherche plein texte (leurs ombres et les tables internes de SQLite sont reconnues par le nom). */
export const TABLES_CALCULEES = Object.freeze([...TABLES_DERIVEES, ...TABLES_DE_RECHERCHE]);

/** Les tables d'ombre qu'un FTS5 crée pour lui-même (<table>_data, _idx, _content, _docsize, _config). */
export const OMBRES_DE_RECHERCHE = new RegExp(`^(?:${[...TABLES_DE_RECHERCHE, ...TABLES_CALCULEES_RETIREES].join('|')})_(?:data|idx|content|docsize|config)$`);

/**
 * Les tables de contenu qu'une migration a retirées, et que porte encore une base d'avant : la production reste à l'ancienne structure jusqu'à sa mise à jour, et
 * son attestation en compte l'empreinte. Elles n'ont plus de classe (rien ne les écrit ni ne les recopie) ; seules les empreintes du contenu les comptent
 * (serveur/empreintes.mjs#empreintesDuContenu), sinon le site de dev dirait que la production ne publie pas ce qu'elle atteste (0137, puis magie_role : 0144).
 */
export const TABLES_DE_CONTENU_RETIREES = Object.freeze(['mot_cle_categorie', 'mot_cle_synonyme', 'magie_role', 'classe_annexe', 'amelioration_total', 'page_entite', 'race_onglet', 'race_magie_onglet',
  // 0165 (R401) : plus de type élémentaire par famille d'armes
  'arme_elementaire_type', 'arme_elementaire_type_degats',
  // 0167 : les familles proposées d'une part de maîtrise se lisent par la vue v_maitrise_arme_part_famille
  'maitrise_arme_part_famille',
  // 0175 (R366) : les constantes d'équipement sont des constantes de règle (regle_constante)
  'constante_equipement',
  // 0178 (B11) : le plafond de NPM d'une magie est `magie.npm_plafond`
  'magie_npm_plafond',
  // 0185 (R370, A7) : les notes de cellule des classeurs ne sont plus gardées (leur texte est dans les remarques)
  'note_cellule']);

/**
 * Les colonnes de contenu que les migrations 0144 (jamais renseignées), 0150 et 0151 (copies pures : la valeur se lit ailleurs, chantier 4 de la correction de la base)
 * ont retirées, par table : un lot ou une ligne d'historique d'avant qui les nomme est lu sans elles (serveur/edition.mjs#ancienneEcritureDuMenage0144 au rejeu,
 * serveur/edition-lots.mjs à l'annulation), jamais refusé (R291). Une copie dont la valeur DOIT suivre (ex. `magie.mot_cle_id` : `page.mot_cle_id`) se traduit
 * avant d'être ôtée, par le code qui lit la colonne (skill `base-sqlite-retraits`).
 */
export const COLONNES_DE_CONTENU_RETIREES = Object.freeze({
  // 0207 (R525) : une arme légendaire n'a plus d'arme de base
  objet_legendaire_bloc: Object.freeze(['arme_id']),
  // 0184 (A6) : le genre, l'identifiant Google et le titre du fichier cité sont ceux de `classeur` (source.classeur_id) ; les onglets sont dans `source_onglet`
  source: Object.freeze(['genre', 'google_id', 'fichier', 'onglets']),
  // 0178 (B5, B4) : `mode_hyper_effet` ne garde que les versions que le site de dev tient (onglet_magie, onglet_race : ni portée, ni deuxième magie) et son `commentaire`
  // est dans `remarque` ; une ligne archivée est dans `mode_hyper_lecture` (un lot passé qui la cite est d'abord traduit : lib/lignes-d-avant-0178.mjs) ;
  // le libellé d'un type de sort est celui du mot-clé du type (type_sort.mot_cle_id, v_mot_cle.libelle)
  // 0186 (B-4) : `libelle` (la cible telle qu'écrite) est le nom de la magie ou de la race liée (`magie_id`, `race_id`)
  mode_hyper_effet: Object.freeze(['portee', 'magie2_id', 'commentaire', 'libelle']),
  // 0187 (B10, E6, R366) : les copies `*_brut` sans écart avec la valeur typée ou liée, et la cible redite d'un bonus de métier (competence_id, attribut)
  etat: Object.freeze(['type_brut']),
  meteo_effet: Object.freeze(['element_brut']),
  magie_ethnie_secondaire: Object.freeze(['ethnie_brut']),
  initiative_agilite: Object.freeze(['bonus_brut']),
  mode_hyper_depassement: Object.freeze(['tours_brut']),
  metier_bonus: Object.freeze(['cible', 'cible_cle']),
  sort_type: Object.freeze(['libelle']),
  // 0177 (B3, R372) : les drapeaux du mode et la recopie des bonus de maîtrise, que le service calculait (jamais saisis) ; l'API les rend calculés
  sort: Object.freeze(['ic_direct', 'ic_nm_min', 'imparable', 'inesquivable', 'bonus_maitrise']),
  // 0175 (R373) : la phrase recopiée de la page (ou le fragment de formule) n'est plus stockée, seule la valeur chiffrée fait foi
  regle_constante: Object.freeze(['texte']),
  // 0165 (R401) : la table des armes élémentaires est refaite (une arme de base, un tableau de 42 armes)
  arme_elementaire: Object.freeze(['type_id', 'colonne_brut', 'element_brut', 'capacite_brut', 'origine', 'source_ref']),
  arme_famille: Object.freeze(['type_elementaire_id']),
  dieu: Object.freeze(['dans_liste_magie']),
  invocation: Object.freeze(['tableau_titre', 'tableau_sort_id']),
  // 0168 (R366) : les textes de maîtrises et d'inventaire redisaient les lignes typées, le plafond de bouclier se calcule : la vue v_classe_depart les rend
  classe: Object.freeze(['chose_a_savoir_lien', 'maitrise_arme', 'maitrise_armure', 'inventaire_depart', 'bouclier_classe_max']),
  // 0168 : les clés de texte (jamais jointes) sont remplacées par les familles d'armes que la ligne nomme (arme_famille_id, sauf_arme_famille_id)
  classe_maitrise_arme: Object.freeze(['arme_cle', 'sauf_cle']),
  // 0169 (R377) : le type, l'alignement et l'échelle de puissance sont ceux de l'espèce (monstre_espece)
  // 0170 : le nom en capitales (calculé), le type et l'alignement écrits (vocabulaires monstre_type et alignement, colonnes type_id, alignement_id et leurs écritures d'origine)
  // et, sur les attaques de créature invoquée, le libellé du type et sa magie (ceux de type_degats) ne sont plus stockés ; un lot passé qui note `type_brut` ou
  // `alignement_brut` d'une espèce est d'abord traduit (lib/lignes-d-avant-0170.mjs) : la retirée ne sert qu'aux lignes que la traduction n'a pas vues
  // 0192 (R366) : categorie_brut, le libellé de la catégorie, est la référence (CATEGORIES) sauf écriture d'origine qui en diffère (categorie_ecriture)
  monstre: Object.freeze(['echelle_brut', 'ep_min', 'ep_max', 'type_brut', 'alignement_brut', 'variable', 'nom_brut', 'categorie_brut']),
  monstre_espece: Object.freeze(['type_brut', 'alignement_brut']),
  // 0171 : le lieu de rencontre s'écrit par sa clé (lieu_id) et son écriture d'origine (lieu_ecriture) ; ces lignes dérivées de `lieu_brut` ne sont jamais écrites par un lot
  monstre_espece_lieu: Object.freeze(['lieu', 'lieu_cle']),
  creature_attaque_type: Object.freeze(['libelle', 'magie_id']),
  // 0192 (R366) : le type écrit d'une attaque de créature est « de » + ses types liés sauf écriture d'origine (type_ecriture)
  creature_attaque: Object.freeze(['type_brut']),
  // 0150
  magie: Object.freeze(['mot_cle_id']),
  competence: Object.freeze(['libelle_fiche']),
  race_classe: Object.freeze(['valeur_brut']),
  race_magie: Object.freeze(['valeur_brut']),
  // 0163 : les copies de la fiche V15.2.2 (R13 : l'onglet de la race fait foi) ; sante et vitesse_terre sont sante_depart et vitesse_sol, que race_onglet portait
  race: Object.freeze(['sante', 'vitesse_terre', 'don_base_brut', 'don_base_nom', 'don_base_type', 'don_base_effets']),
  // 0167 : l'id de la part remplace sa clé (source_id, rang) ; la source se lit de capacite_id, ou classe_id et classe_rang (lib/lignes-d-avant-0167.mjs)
  maitrise_arme_part: Object.freeze(['source_id']),
  ethnie_resistance: Object.freeze(['cible_type']),
  monstre_butin: Object.freeze(['score_min', 'score_max', 'score_brut']),
  creature_bonus_npm: Object.freeze(['texte_brut']),
  creature_caracteristique: Object.freeze(['rang']),
  monstre_caracteristique: Object.freeze(['rang']),
  // 0153 et 0154 (chantier 5) : la ligne du tableau (rang dans classe_annexe) est la magie de l'entrée ; la clé d'une capacité, d'une attaque et de leurs sous-lignes est l'id du parent
  classe_annexe_entree: Object.freeze(['annexe_rang']),
  // 0192 : libelle = coalesce(libelle_ecriture, type)
  monstre_attaque_type: Object.freeze(['monstre_id', 'attaque_rang', 'libelle']),
  monstre_capacite_valeur: Object.freeze(['monstre_id', 'rang']),
  // 0155 et 0156 (chantier 5, tranche 2) : la page d'un niveau d'amélioration est celle de sa cible (amelioration_cible) ; le détail d'une ligne de note est dans note_version_ligne_partie
  amelioration_equipement: Object.freeze(['page_id']),
  note_version_ligne: Object.freeze(['parties']),
  // 0151
  accessoire_effet: Object.freeze(['caracteristique_id', 'bonus_cible', 'bonus_valeur']),
  materiau_armure: Object.freeze(['type', 'ordre', 'prix', 'prix_brut']),
  // 0172 (R366, R379) : le prix d'un matériau est celui de sa ressource (prix_brut, prix_rf) ; le prix en RO d'une matière d'armure ou de bouclier est ressource.prix_rf / 100
  materiau_arme: Object.freeze(['prix_brut', 'prix_rf']),
  // 0174 (R366) : le dé d'une arme n'est écrit que s'il lui est propre (surcharge) ; le nombre de faces se tire de « D10 », la source du dé est `arme.de IS NOT NULL`
  arme: Object.freeze(['de_faces', 'de_source']),
  arme_type: Object.freeze(['de_faces']),
  materiau_bouclier: Object.freeze(['prix', 'prix_brut']),
  // 0176 (R366) : le type écrit (« Fruit (majeur) ») et l'affinité écrite d'un ingrédient se rendent de type, majeur et affinite_id (v_ingredient_alchimie)
  ingredient_alchimie: Object.freeze(['categorie', 'type_brut', 'affinite_brut']),
  recette: Object.freeze(['test_brut', 'test_carac_1_id', 'test_carac_2_id']),
  // 0160 (chantier 7) : le frontmatter en plus d'une page (capacités, magies, races) se calcule des tables à l'export (lib/pages-db.mjs#donneesDesPages)
  page: Object.freeze(['donnees']),
});

const CLASSES = new Map([
  ...TABLES_DE_CONTENU.map((t) => [t, CLASSES_DE_TABLES.CONTENU]),
  ...TABLES_PROPRES_AU_SITE.map((t) => [t, CLASSES_DE_TABLES.PROPRE_AU_SITE]),
  ...[...TABLES_CALCULEES, ...TABLES_CALCULEES_RETIREES].map((t) => [t, CLASSES_DE_TABLES.CALCULEE]),
]);

/** La classe d'une table (CLASSES_DE_TABLES), ou null pour une table que le classement ne connaît pas : l'extrait n'en recopie jamais le contenu. */
export function classeDeLaTable(nom) {
  const classe = CLASSES.get(nom);
  if (classe) return classe;
  return OMBRES_DE_RECHERCHE.test(nom) || /^sqlite_/.test(nom) ? CLASSES_DE_TABLES.CALCULEE : null;
}

/** Les tables de `noms` que le classement ne connaît pas (triées). */
export function tablesNonClassees(noms) {
  return [...noms].filter((t) => classeDeLaTable(t) === null).sort();
}
