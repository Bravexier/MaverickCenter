// Les noms d'affichage des tables et des colonnes de la base, en français : le seul registre (demande du propriétaire du 2026-10-23, où « metier_bonus » et
// « alias » ressortaient sous leur nom technique : « Un vrai nom serai mieux »).
//   - Ce qu'il nomme : toute table qu'un lot du journal de l'édition peut porter (modification.table_nom : les tables de lib/edition-modele.mjs#TABLES
//     et celles que le service écrit par dérivation, création ou suppression — tables de détail, pages, étiquettes, relations…), chaque colonne de ces
//     tables, les tables qu'elles citent par une clé étrangère (avec les colonnes de leur clé), et celles qui les citent (une suppression du lot peut
//     y rompre une référence) ; test/libelles-de-la-base.test.mjs le prouve contre data/schema.sql et le code de l'édition (serveur/edition*.mjs).
//   - Les noms des tables hors de TABLES sont ceux du registre de l'API REST (lib/ressources/*.mjs, champ `nom`) quand il en a un, sauf les écarts que
//     le test épingle avec leur raison (un nom de l'API dit du côté du parent, « Page du mot-clé », ou trop court hors de sa ressource, « Sort cité »).
//   - D'où viennent les noms : d'abord le libellé de TABLES quand il existe (table ou champ : un seul endroit à changer), puis NOMS_DES_TABLES et
//     NOMS_DES_COLONNES (colonne d'une table), enfin COLONNES_COMMUNES (le même nom dans toutes les tables : identifiant, remarque, clés étrangères…).
//     Le vocabulaire est celui du site (titres des pages, en-têtes des tableaux, commentaires du schéma) ; aucun nom ne tranche une règle.
//   - Ce qui ne s'affiche pas (colonneMasquee) : les clés normalisées tirées d'une autre colonne (`X_cle`, `alias.cle`) et la provenance (`origine`,
//     `source_ref` : retirée à la 1.0, décision du propriétaire).
//   - Ce qu'il ne fait JAMAIS : rendre une colonne modifiable. TABLES reste la seule liste de ce que l'édition accepte (serveur/edition.mjs) ; ce
//     module ne fait que nommer, et lib/edition-modele.mjs ne l'importe pas.
// Seuls les NOMS changent : les identifiants et les valeurs restent tels quels. Pur, sans dépendance (sauf lib/edition-modele.mjs, pur) : le service
// l'emploie (serveur/edition-lots.mjs) ; un script de page ne l'importe pas (il importerait TABLES : skill site-version-portable).
import { TABLES } from './edition-modele.mjs';

/** Le nom des tables qui n'ont pas de libellé dans TABLES : les tables écrites par l'édition hors du modèle, puis celles qu'elles citent. */
export const NOMS_DES_TABLES = Object.freeze({
  // pages, mots-clés, sources (section 1)
  alias: 'Autre nom de la page',
  page_table: 'Page d’une table',
  page_source: 'Source de la page',
  page_tag: 'Mot-clé de la page',
  // les adresses quittées par une page renommée (migration 0133, décision R316)
  page_ancienne_adresse: 'Ancienne adresse de la page',
  // les synonymes (migration 0137 : tenus par l'élément du mot-clé ; avant, mot_cle_synonyme) et les clés quittées d'un mot-clé (migrations 0113 et 0115,
  // décisions R232, R233) : les noms de leurs sous-ressources. Le type du mot-clé est sa colonne categorie_id (0137 : mot_cle_categorie n'est plus qu'une
  // table logique des lots, sans nom ici : elle n'est plus une table du schéma)
  synonyme: 'Synonyme du mot-clé',
  mot_cle_ancienne_cle: 'Ancienne clé du mot-clé',
  // (le repère d'un mot-clé sans page ni sort, migrations 0135 et 0136, est nommé par TABLES.repere : lib/edition-modele.mjs)
  source: 'Source',
  classeur: 'Fichier Google cité',
  source_onglet: 'Onglet cité par la source',
  // magies et sorts (section 3)
  sort_bonus_maitrise: 'Bonus de maîtrise du sort',
  sort_etat: 'Altération d’état citée par le sort',
  sort_mode: 'Mode du sort',
  sort_type: 'Type du sort',
  // chronologie (section 5 bis)
  evenement_categorie: 'Catégorie de l’événement',
  // classes (section 6)
  // le tableau du Mage Bleu en entrées (une ligne du tableau = une magie, migration 0153 : classe_annexe n'existe plus), et la magie que vise chaque don « Variable » (migration 0088, décision R181) : lus seulement
  classe_annexe_entree: 'Entrée du tableau annexe de la classe',
  capacite_variable: 'Magie visée par le don « Variable »',
  // le plafond de NPM relevé par un don (R188) et les dons qui comptent comme une condition d'emplacements de sorts (R189), migration 0097 : lus seulement
  capacite_npm_plafond: 'Plafond de NPM relevé par le don',
  capacite_condition_emplacements: 'Condition d’emplacements de sorts du don',
  classe_maitrise_arme: 'Maîtrise d’arme de la classe',
  classe_maitrise_armure: 'Maîtrise d’armure de la classe',
  classe_objet_depart: 'Objet de départ de la classe',
  // sources de maîtrise d'arme (section 6, migration 0076 : R148 à R151, R154), refaites par le lecteur lib/maitrise-arme.mjs (serveur/edition-maitrises.mjs)
  maitrise_arme_part: 'Part de maîtrise d’arme',
  maitrise_arme_part_liste: 'Famille de la liste d’une part',
  capacite_nm_gagne: 'NM de sorts gagnés par le don',
  // races (section 7)
  race_classe: 'Accessibilité de classe',
  race_magie: 'Accessibilité de magie',
  relation_peuple: 'Relation entre deux peuples',
  // bestiaire (sections 8 et 8 bis)
  creature_effet: 'Effet de créature',
  monstre_attaque: 'Attaque de la carte',
  // les types de dégâts d'une attaque de carte (migration 0130, R299), cités par l'identifiant de l'attaque (migration 0154)
  monstre_attaque_type: 'Type de dégâts d’une attaque de carte',
  monstre_butin_tranche: 'Tranche de score du butin',
  // les vocabulaires du type et de l'alignement d'une espèce (migration 0170) : une ligne s'ajoute avec la première espèce qui écrit un type ou un alignement nouveau
  monstre_type: 'Type d’espèce',
  alignement: 'Alignement d’espèce',
  // le vocabulaire des lieux de rencontre (migration 0171) : une ligne s'ajoute avec le premier lieu nouveau écrit sur une espèce
  lieu: 'Lieu de rencontre (vocabulaire)',
  monstre_defense: 'Défense de la carte',
  monstre_espece_lieu: 'Lieu de rencontre de l’espèce',
  // équipement, composants, métiers (section 9)
  amelioration_cible: 'Cible d’amélioration',
  arme_degats: 'Type de dégâts de l’arme',
  arme_prerequis: 'Minimum de caractéristique de l’arme',
  armure_degats: 'Résistance ou faiblesse de l’armure',
  bois: 'Bois',
  materiau_armure: 'Matériau d’armure',
  metier_bonus: 'Bonus du métier',
  metier_objet_depart: 'Objet de départ du métier',
  metier_recette_famille: 'Famille de recettes du métier',
  potion_etat: 'Altération d’état de la potion',
  // notes de cellule et écarts (section 10)
  ecart_source: 'Écart entre sources',
  // les tables citées par une clé étrangère des tables ci-dessus et de TABLES (jamais écrites par l'édition)
  creature: 'Créature invoquée',
  etat: 'Altération d’état',
  famille: 'Famille d’import',
  race_don_tableau_ligne: 'Ligne du tableau des dons',
  type_page: 'Rubrique du wiki',
  // les tables qui citent une table écrite par l'édition (jamais écrites par elle : une suppression du lot peut y rompre une référence)
  accessoire_effet: 'Effet d’accessoire',
  accessoire_effet_gemme: 'Gemme de l’effet d’accessoire',
  accessoire_effet_cible: 'Cible de l’effet d’accessoire',
  arme_elementaire_type_competence: 'Compétence au choix',
  creature_attaque_type: 'Type de dégâts d’une attaque de créature',
  creature_bonus_npm: 'Bonus par niveau magique',
  creature_caracteristique: 'Caractéristique de créature',
  familier_effet: 'Effet de familier',
  maladie_methode: 'Méthode de contraction ou de soin',
  posture_critique: 'Compétence du critique',
  posture_effet: 'Effet de posture',
  recette_genre_test: 'Test d’artisanat d’un genre de recette',
  accessoire_monture: 'Monture d’accessoire',
  arme_elementaire: 'Arme élémentaire',
  armure_elementaire: 'Armure élémentaire',
  creature_capacite_resistance: 'Résistance d’une capacité de créature',
  creature_capacite_sort: 'Sort cité par une capacité de créature',
  etat_magie: 'Magie liée à l’altération d’état',
  ethnie_resistance: 'Résistance d’ethnie',
  invocation_bloc_magie: 'Magie du bloc d’invocation',
  invocation_resistance: 'Résistance d’une capacité commune',
  kit_alchimie: 'Kit d’alchimie',
  magie_dieu: 'Dieu de la magie',
  magie_ethnie_secondaire: 'Ethnie à magie secondaire',
  magie_incompatibilite: 'Incompatibilité de magie',
  // les lectures archivées des effets du Mode Hyper (migration 0178) : lues seulement ; les effets que le site de dev tient sont `mode_hyper_effet`
  mode_hyper_lecture: 'Effet du Mode Hyper (autre lecture)',
  magie_resistance: 'Résistance ou vulnérabilité de magie',
  materiau_bouclier: 'Matériau de bouclier',
  meteo_effet: 'Effet de météo',
  etat_palier: 'Effet selon la résistance',
  niveau_deblocage: 'Déblocage',
  objet_legendaire_magie: 'Magie d’objet légendaire',
  race_mensuration: 'Tailles et poids de race',
  race_restriction_carac: 'Restriction de caractéristique',
  recette_ingredient: 'Élément de recette',
  recette_produit: 'Produit de recette',
  sort_mot_cle: 'Étiquette du sort',
  // les types de dégâts à valeur fermée (migrations 0125 et 0130) : leur mot-clé ou leur magie ; une ligne s'ajoute par un lot de changements (R298)
  type_degats: 'Type de dégâts',
  // les types de sort (migration 0131, R309) : leur mot-clé d'ancrage ; ses lignes sont les codes de sort_type.type, un type s'ajoute par une migration
  type_sort: 'Type de sort',
  // les fiches de personnage (section 13) qui citent une table écrite : jamais écrites par l'édition des règles
  personnage: 'Fiche de personnage',
  personnage_acquis_choix: 'Acquis choisi du personnage',
  personnage_dieu: 'Dieu choisi du personnage',
  personnage_caracteristique: 'Caractéristique du personnage',
  personnage_competence: 'Compétence du personnage',
  personnage_entrainement: 'Entraînement du personnage',
  personnage_metier_bonus: 'Bonus de métier du personnage',
  personnage_sort_prepare: 'Sort préparé du personnage',
  personnage_accessoire: 'Accessoire du personnage',
  personnage_arme: 'Arme du personnage',
  personnage_armure_partie: 'Partie d’armure du personnage',
  personnage_bouclier_materiau: 'Matériau du bouclier du personnage',
  personnage_capacite: 'Don de classe choisi du personnage',
  personnage_classe: 'Classe du personnage',
  personnage_don_obtenu: 'Don obtenu du personnage',
  personnage_livre_sort: 'Livre de sort du personnage',
  personnage_maitrise_choix: 'Maîtrise d’arme choisie du personnage',
  personnage_objet: 'Objet du sac ou de la ceinture du personnage',
  personnage_resistance_choix: 'Résistance choisie du personnage',
  personnage_don_choix: 'Choix d’un don du personnage',
  personnage_sort: 'Sort du personnage',
  personnage_specialisation_magie: 'Spécialisation magique du personnage',
});

/** Le nom d'une colonne qui garde le même sens dans toutes les tables (une clé étrangère : la table citée). */
export const COLONNES_COMMUNES = Object.freeze({
  id: 'Identifiant',
  nom: 'Nom',
  titre: 'Titre',
  libelle: 'Libellé',
  texte: 'Texte',
  description: 'Description',
  remarque: 'Remarque',
  ordre: 'Ordre',
  rang: 'Rang',
  option: 'Option',
  type: 'Type',
  genre: 'Genre',
  nature: 'Nature',
  categorie: 'Catégorie',
  famille: 'Famille',
  section: 'Section',
  champ: 'Champ',
  cible: 'Cible',
  valeur: 'Valeur',
  niveau: 'Niveau',
  prix: 'Prix',
  prix_brut: 'Prix (tel qu’écrit)',
  prix_rf: 'Prix en RF',
  nom_brut: 'Nom (tel qu’écrit)',
  categorie_brut: 'Catégorie (telle qu’écrite)',
  valeur_brut: 'Valeur (telle qu’écrite)',
  stats_brut: 'AP et AM (tels qu’écrits)',
  accessible: 'Accessible',
  sante: 'Santé',
  chakra: 'Chakra',
  barriere: 'Barrière',
  ap: 'AP',
  am: 'AM',
  solidite: 'Solidité',
  vitesse_nage: 'Vitesse de nage',
  ep_min: 'Échelle de puissance minimale',
  ep_max: 'Échelle de puissance maximale',
  bonus_degats: 'Bonus de dégâts',
  type_degats: 'Type de dégâts',
  entite_table: 'Table de l’entité',
  entite_id: 'Entité',
  // clés étrangères : le nom de la table citée
  affinite_id: 'Affinité',
  arme_famille_id: 'Famille d’armes',
  arme_id: 'Arme',
  armure_id: 'Armure',
  caracteristique_id: 'Caractéristique',
  categorie_id: 'Catégorie',
  classe_id: 'Classe',
  competence_id: 'Compétence',
  creature_id: 'Créature',
  espece_id: 'Espèce de monstre',
  etat_id: 'Altération d’état',
  ethnie_id: 'Ethnie',
  evenement_id: 'Événement',
  groupe_id: 'Groupe d’espèces',
  magie_id: 'Magie',
  magie2_id: 'Seconde magie',
  materiau_id: 'Matériau',
  metier_id: 'Métier',
  monstre_id: 'Monstre',
  objet_depart_id: 'Objet de départ',
  page_id: 'Page',
  panneau_id: 'Panneau de règles',
  race_id: 'Race',
  ressource_id: 'Composant',
  sort_id: 'Sort',
  source_id: 'Source',
  specialite_id: 'Spécialité',
  tag_id: 'Mot-clé',
  mot_cle_id: 'Mot-clé',
});

/** Un registre à deux niveaux, gelé en entier. */
const geler = (o) => Object.freeze(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Object.freeze(v)])));

/** Le nom des colonnes propres à une table (sans libellé dans TABLES, ou dont le nom commun ne dit pas assez). */
export const NOMS_DES_COLONNES = geler({
  personnage: { biographie: 'Biographie', sexe: 'Sexe' },
  personnage_don_choix: { source: 'Don', zone: 'Endroit du corps' },
  creature: { bloc_id: 'Bloc d’invocation', invocation_id: 'Invocation' },
  arme_type: { de: 'Dé de dégâts', de_regle: 'Règle du dé', portee_min: 'Portée minimale', portee_max: 'Portée maximale', portee_brut: 'Portée (telle qu’écrite)' },
  baton_magique: { recette_id: 'Recette' },
  creature_attaque: { occurrence: 'Occurrence', brut: 'Ligne (telle qu’écrite)', formule_brut: 'Formule (telle qu’écrite)', des_nombre: 'Nombre de dés', des_faces: 'Faces des dés', bonus_fixe: 'Bonus fixe', par_npm: 'Par niveau de puissance magique', type_ecriture: 'Type (tel qu’écrit, si différent)', precisions: 'Précisions', portee_min: 'Portée minimale', portee_max: 'Portée maximale', cout_chakra: 'Coût en chakra' },
  creature_capacite: { npm_min: 'Niveau de puissance magique minimal', etiquette: 'Étiquette', donnees: 'Données' },
  ethnie: { slug: 'Identifiant lisible', descriptif: 'Descriptif', race_brut: 'Race (telle qu’écrite)', bonus_pv: 'Bonus de PV', bonus_chakra: 'Bonus de chakra', bonus_barriere: 'Bonus de barrière', bonus_ap: 'Bonus d’AP', bonus_am: 'Bonus d’AM', bonus_vitesse: 'Bonus de vitesse' },
  invocation_bloc: { invocation_id: 'Invocation', cle: 'Clé', marge_brut: 'Marge (telle qu’écrite)', npm: 'Niveau de puissance magique' },
  invocation_capacite_commune: { invocation_id: 'Invocation' },
  mode_super_objet: { effet_passif: 'Effet passif', effet_actif: 'Effet actif', effets_brut: 'Effets (tels qu’écrits)' },
  mode_texte: { mode: 'Mode', intitule: 'Intitulé' },
  recette: { variante: 'Variante', texte_brut: 'Texte (tel qu’écrit)', produit_brut: 'Produit (tel qu’écrit)' },
  affinite: { libelle: 'Affinité', nb_composantes: 'Nombre de composantes' },
  alias: { texte: 'Autre nom' },
  accessoire_effet: { propriete_id: 'Propriété', jet: 'Résultat du dé', niveau_brut: 'Niveau (tel qu’écrit)', bonus_min: 'Bonus minimal', bonus_max: 'Bonus maximal', gemmes_brut: 'Gemmes (telles qu’écrites)', prix_ro: 'Prix en Ro', malediction: 'Malédiction', usage: 'Usage' },
  accessoire_emplacement: { jet: 'Résultat du 1d4' },
  amelioration_cible: { id: 'Équipement', page_id: 'Page du tableau', ordre: 'Rang du tableau' },
  amelioration_equipement: {
    cible: 'Équipement', niveau: 'Niveau d’amélioration', cout_gemmes: 'Coût en gemmes', cout_gemmes_qualite: 'Qualité des gemmes',
    cout_pieces_elementaires: 'Coût en pièces élémentaires', bonus_am: 'AM supplémentaire', cout_elementaire_brut: 'Coût élémentaire (tel qu’écrit)',
  },
  arme: {
    cout_ro: 'Coût en RO', de: 'Dé propre (sinon celui du type)', portee_min: 'Portée minimale',
    portee_max: 'Portée maximale', ignore_ap: 'AP ignorée', recharge: 'Recharge', solidite_fixee: 'Solidité fixée (crans)',
    solidite_delta: 'Crans de solidité en plus ou en moins', provenance_mot: 'Provenance (telle qu’écrite)', provenance: 'Provenance',
  },
  // une famille d'armes (TABLES : nom, dé, en-tête de coût ; décision R159) : le reste se lit sans se saisir
  arme_famille: {
    libelle_brut: 'Bandeau (tel qu’écrit)', note_brut: 'Note du bandeau', maitrisable: 'Maîtrise d’arme possible', categorie: 'Catégorie d’arme',
    nom_lecture: 'Nom de lecture (figé)',
  },
  arme_prerequis: { minimum: 'Minimum', exigence: 'Exigence' },
  armure: { sorte: 'Sorte d’armure', materiau_ligne_id: 'Matière de la ligne', materiau_colonne_id: 'Matière de la colonne', solidite_uni: 'Solidité uni' },
  armure_degats: { sens: 'Résistance ou faiblesse', sens_brut: 'Résistance ou faiblesse (telle qu’écrite)', multiplicateur: 'Multiplicateur' },
  armure_emplacement: { cout_rf: 'Coût en RF' },
  bouclier: { classe_id: 'Forme de bouclier', defense_brut: 'Défense (telle qu’écrite)' },
  bouclier_classe: { classe: 'Classe de bouclier' },
  categorie_classe: { note: 'Note de la catégorie', am_base: 'AM de base' },
  legende_sort: { code: 'Code', groupe: 'Groupe du code' },
  accessoire_propriete: { jet_min: 'Jet minimal', jet_max: 'Jet maximal' },
  batiment: {
    surface_brut: 'Surface (telle qu’écrite)', surface_m2: 'Surface en m²', materiaux_brut: 'Matériaux (tels qu’écrits)', materiaux_kg: 'Matériaux en kg',
    prix_min_ro: 'Prix minimal en RO', prix_max_ro: 'Prix maximal en RO',
  },
  caracteristique: { lettre: 'Lettre', ordre_carte: 'Ordre sur la carte' },
  dieu: { ordre_choix: 'Ordre du choix' },
  familier: { effet_brut: 'Effet (tel qu’écrit)' },
  fiole_verre: {
    niveau_brut: 'Niveau (tel qu’écrit)', nb_ingredients_brut: 'Ingrédients (tels qu’écrits)', nb_ingredients_min: 'Nombre minimal d’ingrédients',
    nb_ingredients_ou_plus: 'Ingrédients « ou plus »',
  },
  invocation: { bandeau: 'Bandeau' },
  machine_guerre: { effet: 'Effet', degats: 'Dégâts', points_de_vie: 'Points de vie' },
  maladie: {
    version: 'Version', lieu_contraction: 'Lieu de contraction', incubation_brut: 'Incubation (telle qu’écrite)', incubation_h_min: 'Incubation minimale (h)',
    incubation_h_max: 'Incubation maximale (h)', soin_methode_brut: 'Méthode de soin (telle qu’écrite)',
  },
  posture: { libelle_fiche: 'Libellé de la fiche' },
  regle_magie: { niveau_sort: 'NPM des sorts' },
  bouclier_poids: { force_min: 'Force minimale' },
  capacite: { ligne: 'Ligne', limite_nombre: 'Nombre d’utilisations', limite_periode: 'Période des utilisations' },
  capacite_nm_gagne: { capacite_id: 'Don de classe', nm: 'NM de sorts gagnés' },
  capacite_variable: { capacite_id: 'Don « Variable »', magie: 'Magie visée' },
  capacite_npm_plafond: { capacite_id: 'Don de classe', npm: 'Plafond de NPM' },
  capacite_condition_emplacements: { capacite_id: 'Don de classe' },
  // les trois dons possibles d'un bonus (un seul par ligne) ; le reste est nommé par TABLES.don_bonus
  don_bonus: { capacite_id: 'Don de classe', entree_id: 'Entrée du tableau annexe', race_don_id: 'Don de race' },
  classe_annexe_entree: {
    type_brut: 'Type (tel qu’écrit)', limite_brute: 'Limite (telle qu’écrite)', limite_nombre: 'Nombre d’utilisations',
    limite_periode: 'Période des utilisations', effet: 'Effet',
  },
  classe: {
    categorie_id: 'Catégorie de classe', description_titre: 'Titre de la présentation', magie_innee_id: 'Magie innée qui réserve la classe', magie_innee_exclue_id: 'Magie innée qui ferme la classe',
  },
  classe_maitrise_arme: { brut: 'Maîtrise (telle qu’écrite)', forme: 'Forme', nombre: 'Nombre de maîtrises', arme: 'Arme', sauf: 'Sauf', sauf_arme_famille_id: 'Famille du « sauf »' },
  classe_maitrise_armure: {
    brut: 'Maîtrise (telle qu’écrite)', objet: 'Objet', poids_min: 'Poids minimal', poids_max: 'Poids maximal', classe_min: 'Classe de bouclier minimale',
    classe_max: 'Classe de bouclier maximale',
  },
  classe_objet_depart: { texte: 'Objet (tel qu’écrit)' },
  // une constante de règle (celles d'équipement comprises, lues par le calcul des armures, décision R207 (1) : `armure.unites_par_materiau`, une entrée du calcul) : l'unité du nombre
  regle_constante: { unite: 'Unité' },
  // les valeurs chiffrées du moteur de la fiche (R367, lib/valeurs-du-moteur.mjs) : ce qui reste figé (clés, plages du dé, formule d'origine) et les écritures « brutes » refaites par le service
  entrainement_palier: { de_min: 'Dé minimal', de_max: 'Dé maximal', rate: 'Entraînement raté', resultat_brut: 'Résultat (tel qu’écrit)' },
  initiative_agilite: { agilite: 'Agilité' },
  niveau_global: { dons_brut: 'Dons (tels qu’écrits)' },
  seuil_niveau: { regle: 'Règle', niveau_min: 'Niveau minimal', condition: 'Condition', formule: 'Formule d’origine' },
  ecart_source: { source_a: 'Source A', valeur_a: 'Valeur A', source_b: 'Source B', valeur_b: 'Valeur B', detail: 'Détail' },
  evenement_extrait: { section: 'Section de la page', date_brut: 'Date (telle qu’écrite)' },
  gemme: {
    prix_commune_rf: 'Prix de la gemme commune en RF', prix_raffinee_rf: 'Prix de la gemme raffinée en RF', prix_parfaite_rf: 'Prix de la gemme parfaite en RF',
    quart_commune_rf: 'Prix du quart de gemme commune en RF', quart_raffinee_rf: 'Prix du quart de gemme raffinée en RF',
    quart_parfaite_rf: 'Prix du quart de gemme parfaite en RF',
  },
  ingredient_alchimie: { majeur: 'Majeur' },
  magie: {
    onglet: 'Onglet', caracteristique_id: 'Caractéristique bonus (reconnue)', barre4_ressource: 'Ressource de la 4ème barre', barre4_max: 'Maximum de la 4ème barre',
    barre4_regen: 'Régénération de la 4ème barre', incompatibilite_note: 'Note de magie non compatible', mono_magie: 'Mono-magie',
    // le plafond de NPM des sorts d'un personnage de cette magie innée (R188, migrations 0097 et 0178) : posé par la migration, aucun lot ne l'écrit
    npm_plafond: 'Plafond de NPM',
  },
  maitrise_arme_part: {
    capacite_id: 'Don de classe', classe_rang: 'Numéro de la ligne de la classe', points: 'Points de maîtrise',
    limite_famille: 'Limite de points par famille', sauf_arme_famille_id: 'Famille exceptée', choix_base: 'Familles proposées (base)',
    choix_sauf_arme_famille_id: 'Famille retirée des familles proposées',
  },
  maitrise_arme_part_liste: { part_id: 'Part de maîtrise d’arme' },
  personnage_maitrise_choix: { capacite_id: 'Don de classe', classe_rang: 'Numéro de la ligne de la classe' },
  materiau_arme: { cran_solidite: 'Cran de solidité', effet_secondaire: 'Effet secondaire' },
  metier: { artisanat_brut: 'Artisanat possible (tel qu’écrit)', peut_fabriquer: 'Peut fabriquer', test_brut: 'Test d’artisanat (tel qu’écrit)' },
  metier_bonus: { texte: 'Bonus (tel qu’écrit)', unite: 'Unité', attribut: 'Attribut' },
  metier_objet_depart: { texte: 'Objet (tel qu’écrit)' },
  metier_recette_famille: { famille: 'Famille de recettes', mot_source: 'Mot repéré' },
  mode_hyper_effet: { version: 'Version', variante: 'Variante', variante_brut: 'Variante (telle qu’écrite)' },
  mode_hyper_lecture: { version: 'Version', portee: 'Portée', libelle: 'Cible (telle qu’écrite)', variante: 'Variante', variante_brut: 'Variante (telle qu’écrite)' },
  monnaie: { valeur_rf: 'Valeur en RF', convertisseur_brut: 'Convertisseur (tel qu’écrit)' },
  monstre: { armure_physique: 'Armure physique', armure_magique: 'Armure magique', categorie_ecriture: 'Catégorie (telle qu’écrite, si elle diffère)' },
  monstre_capacite_commune: { liste_de_sorts: 'Liste de sorts par carte' },
  monstre_capacite_valeur: { capacite_id: 'Capacité de la carte', numero: 'Numéro de l’emplacement' },
  monstre_attaque_type: { attaque_id: 'Attaque de la carte', libelle_ecriture: 'Libellé (tel qu’écrit, s’il diffère du type)' },
  monstre_defense: { sens: 'Rubrique' },
  monstre_espece: {
    lettre: 'Lettre de l’index', type_id: 'Type', type_ecriture: 'Type (tel qu’écrit)', alignement_id: 'Alignement', alignement_ecriture: 'Alignement (tel qu’écrit)',
  },
  monstre_espece_bloc: { titre: 'Titre du bloc' },
  monstre_espece_lieu: { lieu_id: 'Lieu', lieu_ecriture: 'Lieu (tel qu’écrit)' },
  monstre_rubrique: { rubrique: 'Rubrique' },
  // le verrou d'un mot-clé (migration 0110, décisions R218, R219) : hors de TABLES, aucune route ne l'écrit ; un lot ancien peut le porter
  mot_cle: { verrou: 'Verrou', cle: 'Clé', monnaie_id: 'Monnaie' },
  synonyme: { libelle: 'Synonyme', ordre: 'Rang', repere_id: 'Repère' },
  mot_cle_ancienne_cle: { cle: 'Ancienne clé' },
  // le repère d'un mot-clé (migrations 0135 et 0136) : sa clé primaire est l'identifiant du mot-clé, comme mot_cle.id ; « Mot-clé » est son nom (TABLES)
  repere: { mot_cle_id: 'Identifiant' },
  page: { type: 'Rubrique du wiki', slug: 'Adresse', statut: 'Statut', slug_adresse: 'Segment d’adresse' },
  page_ancienne_adresse: { adresse: 'Ancienne adresse' },
  page_table: { entite_table: 'Table', page_id: 'Page' },
  personnage_don_obtenu: { source: 'Don « Variable »', entree_id: 'Entrée obtenue' },
  personnage_specialisation_magie: { specialisation_id: 'Spécialisation magique' },
  panneau_regles_bloc: { tuile: 'Genre du bloc' },
  potion_etat: { action: 'Action' },
  // 0163 : l'onglet de la race est fondu dans race ; les colonnes de TABLES.race (valeurs de départ, textes) sont nommées par TABLES
  race: {
    divers: 'Divers', mono_magie: 'Une seule magie', onglet: 'Onglet', dons_rubrique: 'Rubrique des dons', dons_rubrique_nom: 'Colonne du nom du don',
    dons_rubrique_don: 'Colonne du don',
  },
  race_magie: { rang_onglet: 'Rang dans la liste de l’onglet' },
  race_don: { slug: 'Identifiant court', forme: 'Forme', ethnie_id: 'Ethnie de la fiche' },
  race_don_tableau_cellule: { ligne: 'Ligne', colonne: 'Colonne' },
  race_don_tableau_colonne: { derive: 'Rendue depuis l’ethnie' },
  objet_legendaire: { page_id: 'Page du Codex', categorie: 'Catégorie (arme ou autre)', figure: 'Figure de l’écu', illustration: 'Dessin de l’objet' },
  objet_legendaire_bloc: { mode_super: 'Forme du Mode Super', arme_id: 'Arme de base' },
  race_mensuration: {
    sexe: 'Public (commun, femelle ou mâle)', taille_min_cm: 'Taille minimale (cm)', taille_moy_cm: 'Taille moyenne (cm)', taille_max_cm: 'Taille maximale (cm)',
    poids_min_kg: 'Poids minimal (kg)', poids_moy_kg: 'Poids moyen (kg)', poids_max_kg: 'Poids maximal (kg)',
  },
  race_restriction_carac: { operateur: 'Sens de la borne (<, > ou =)' },
  regles_onglet_entree: { adresse: 'Adresse du lien' },
  relation_peuple: { ligne_peuple_id: 'Peuple qui voit', colonne_peuple_id: 'Peuple vu', echelle_id: 'Niveau de relation' },
  sort: {
    cout_chakra: 'Coût en chakra',
    cout_ressource: 'Ressource du coût secondaire', cout_ressource_valeur: 'Quantité du coût secondaire', portee_nature: 'Nature de la portée',
    portee_valeur: 'Portée (nombre)', zone_forme: 'Forme de la zone', zone_taille: 'Taille de la zone', mode_brut: 'Mode (tel qu’écrit)',
    specialisation_id: 'Spécialisation (NPM 3 à 5)',
  },
  sort_bonus_maitrise: {
    champ: 'Colonne de la source', texte_brut: 'Expression (telle qu’écrite)', contexte: 'Contexte', increment_brut: 'Incrément (tel qu’écrit)',
    increment_entier: 'Incrément', pas_nm: 'Pas de NM', seuil_nm: 'Seuil de NM',
  },
  sort_etat: { relation: 'Relation', stade: 'Stade', champ: 'Colonne de la source', forme_trouvee: 'Forme trouvée', extrait: 'Extrait' },
  sort_mode: { mode: 'Mode', fois: 'Nombre de fois' },
  classeur: { genre: 'Genre', google_id: 'Identifiant Google', titre: 'Titre' },
  source: { url: 'Adresse web', classeur_id: 'Fichier Google' },
  source_onglet: { onglet: 'Onglet' },
  specialite: { description_titre: 'Titre de la description' },
});

/** Les colonnes de provenance (retirées à la 1.0 : décision du propriétaire) : jamais affichées. */
export const COLONNES_DE_PROVENANCE = Object.freeze(['origine', 'source_ref']);
/** Les clés normalisées qui ne finissent pas par `_cle` (normalize d'une autre colonne), avec leur colonne source : jamais affichées. */
export const CLES_NORMALISEES = geler({ alias: { cle: 'texte' } });

/** Le nom d'une table (le libellé de TABLES, sinon celui du registre) ; null pour une table que le registre ne connaît pas. */
export function nomDeTable(table) {
  return TABLES[table]?.libelle ?? (Object.hasOwn(NOMS_DES_TABLES, table) ? NOMS_DES_TABLES[table] : null);
}

/**
 * Le nom d'une colonne (le libellé du champ de TABLES, sinon celui de la table dans le registre, sinon le nom commun) ; null pour une colonne que le
 * registre ne connaît pas. Une colonne masquée a quand même un nom quand le registre en donne un, mais ne s'affiche pas (colonneMasquee).
 */
export function nomDeColonne(table, colonne) {
  const champ = TABLES[table]?.colonnes[colonne];
  if (champ?.libelle) return champ.libelle;
  const propres = Object.hasOwn(NOMS_DES_COLONNES, table) ? NOMS_DES_COLONNES[table] : null;
  if (propres && Object.hasOwn(propres, colonne)) return propres[colonne];
  return Object.hasOwn(COLONNES_COMMUNES, colonne) ? COLONNES_COMMUNES[colonne] : null;
}

/** Une colonne qui ne s'affiche pas dans une ligne : une clé normalisée tirée d'une autre colonne (`X_cle`, `alias.cle`) ou la provenance. */
export function colonneMasquee(table, colonne) {
  return typeof colonne === 'string' && (/_cle$/.test(colonne) || COLONNES_DE_PROVENANCE.includes(colonne) || Object.hasOwn(CLES_NORMALISEES[table] ?? {}, colonne));
}
