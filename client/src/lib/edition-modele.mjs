// Modèle de l'édition depuis le site de dev (demande du propriétaire ; client/serveur/edition.mjs, docs/serveur.md, « Édition ») : quelles colonnes de
// quelles tables une page peut modifier, avec leur type de champ, et comment une page désigne un champ (attribut `data-ed`). Le service n'accepte
// que ces colonnes ; tout ce qui en dépend dans la base (colonnes typées, tables de détail, page du wiki) est recalculé par le service, jamais saisi.
// Entités créables (ENTITES) : métier, race, classe, peuple, spécialité, don de classe, bonus d'un don (R502), espèce et carte de monstre, capacité de monstre (commune, et sa place
// sur une carte), arme, famille d'armes (R159), composant, gemme, bois, ingrédient, monnaie, événement de la chronologie et bloc de description, catégorie de la chronologie,
// mot-clé, bloc d'un panneau de règles ; supprimables : métier, spécialité, don de classe, arme (retirés des fiches de personnage qui les ont, avec une
// note datée : décisions R42, R52, annonceDesFiches), bonus d'un don, espèce et carte de monstre, capacité d'une carte, capacité de monstre commune, composant, gemme,
// bois, ingrédient et monnaie (s'ils ne sont cités par aucune autre règle), événement, bloc de description, catégorie (retirée de ses événements),
// mot-clé (retiré de tout ce qui le porte ou le cite), bloc d'un panneau de règles (pas le dernier de son panneau).
// Un texte (CHAMPS_DE_TEXTE : champ ligne, texte ou markdown) peut citer un mot-clé du glossaire par une balise (« {{clé}} », « {{clé|texte}} », « {{clé:}} » :
// lib/mots-cles-balises.mjs) : le service l'enregistre sous sa forme canonique, qui dépend de la colonne (typeDeTexte : « {{clé}} » dans un texte mis en
// forme, « {{clé|texte}} » toujours dans un texte de case, le mode complet refusé), et refuse une balise qui ne cite aucun mot-clé (serveur/edition.mjs).
// Colonnes modifiables sans création ni suppression : celles des armures, des pièces d'armure, des formes, des poids et des boucliers préfabriqués, et des
// améliorations d'armure et de bouclier (page des armures, serveur/edition-armures.mjs ; l'AP et l'AM d'une armure particulière sont deux cases, la
// défense écrite en est refaite : demande du propriétaire, 2026-10-17 ; ceux d'une armure de la grille et d'un bouclier se calculent, R207 (1)) ; celles des potions (consommables de l'onglet Ceinture,
// serveur/edition-consommables.mjs) ; le texte d'une annonce (l'encart « Notre prochaine rencontre IRL » sur l'accueil, migration 0068).
// Fonctions et constantes pures, sans dépendance (sauf lib/dons-edition.mjs, lib/don-bonus.mjs, lib/portrait.mjs, lib/arme-champs.mjs, lib/armure-champs.mjs et
// lib/potentiel-illimite.mjs, purs eux aussi) : partagées par le service, les gabarits Astro et le script des pages (src/scripts/edition.mjs).
import { NIVEAUX_DE_DON, TYPES_DE_DON_SAISIE } from './dons-edition.mjs';
import { CIBLES_DES_BONUS, CONDITIONS_DES_BONUS, GENRES_D_ARMES, MESURES_DES_BONUS, ZONES_DES_BONUS } from './don-bonus.mjs';
import { POTENTIEL_ILLIMITE } from './potentiel-illimite.mjs';
import { dimensionsDuPortrait, empreinte, estUnPortrait, limiteDePortrait, PORTRAIT_MAX, resumeDuPortrait } from './portrait.mjs';
import { CHOIX_DES_MAINS, ECRITURES_COMPTEES, ECRITURES_DE_COMPETENCE } from './arme-champs.mjs';
import { TYPES_D_ARMURE } from './armure-champs.mjs';
import { EPOQUES, PORTEES } from './chronologie.mjs';

export { NIVEAUX_DE_DON, NIVEAU_DES_SPECIALITES, SPECIALITES_MAX, TYPES_DE_DON_SAISIE } from './dons-edition.mjs';

/**
 * Types de champ :
 *   ligne    texte sur une ligne (retours à la ligne remplacés par une espace) ;
 *   texte    texte long : paragraphes séparés par une ligne vide, puces « - », retours à la ligne gardés (lib/sort-format.mjs#blocsDeTexte) ;
 *   markdown corps Markdown d'une page (guide) ;
 *   entier   nombre entier (signe permis) ;
 *   choix    une valeur d'une liste : `choix` ([{ valeur, libelle }], contrôlée ici) ou `liste` (nom d'une liste de GET /api/edition/listes/, lue dans
 *            la base vivante et contrôlée par le service) ;
 *   reel     nombre (décimales permises) ;
 *   categories des identifiants de catégories de la chronologie (`categorie_chronologie.id`), sans doublon, dans l'ordre donné : liste JSON, ou texte
 *            « id1, id2 » ; leur existence est contrôlée par le service (formulaire « Nouvel événement ») ;
 *   ids      des identifiants entiers (les catégories d'un mot-clé, `categorie_mot_cle.id`, migration 0113), sans doublon, croissants : liste JSON, ou
 *            texte « 1, 2 » ; leur existence est contrôlée par le service (création d'un mot-clé) ;
 *   ecritures des écritures sur une ligne (les synonymes d'un mot-clé, migration 0115, décision R233), sans doublon, dans l'ordre donné : liste JSON, ou
 *            texte « a, b » ; leur forme et leur unicité sont contrôlées par le service (lib/mots-cles-balises.mjs#fautesDuSynonyme) ;
 *   adresse  une adresse interne du site, sur une ligne (mot_cle.url, migration 0098 : « /races/elfe/ », relative à la racine, sans le préfixe de
 *            déploiement ; sa forme et la page visée sont contrôlées par le service, lib/mots-cles-liens.mjs#fauteDeLUrl) ; jamais un texte à balises ;
 *   couleur  une couleur, sur une ligne (mot_cle.couleur, migration 0098 : « #rrggbb », écrite en minuscules, ou « <famille>:<id> » d'une couleur de la
 *            palette, contrôlée par le service, lib/palette-css.mjs#fauteDeLaCouleur) ; jamais un texte à balises ;
 *   image    une image en data URL (WebP, JPEG ou PNG, PORTRAIT_MAX caractères au plus, base64 complet et en-tête lisible : lib/portrait.mjs) ;
 *            jamais une saisie de l'éditeur commun (une extension la choisit et la recadre : src/scripts/edition/bestiaire.mjs) ; les réponses de
 *            l'édition (lignes lues, en attente, d'un lot, d'un conflit) n'en donnent que l'empreinte (ligneSansImage), l'image entière passe par
 *            POST /api/edition/portrait/ — le journal exporté et le lot figé de la mise à jour la portent en entier.
 * Options : `requis` (vide refusé), `vide` (valeur enregistrée pour un champ vidé quand la colonne n'accepte pas NULL : '' ou 'Rien'),
 * `min` / `max` (entier, réel), `libelleVide` (choix non requis : le libellé de l'option vide, « — » par défaut ; « Non » pour OUI_SEUL).
 */
/** Catégories d'un monstre (colonne `monstre.categorie`) : les libellés de lib/monstre-champs.mjs#CATEGORIES (test/serveur-edition-bestiaire.test.mjs). */
export const CATEGORIES_DE_MONSTRE = [
  { valeur: 'ennemi_simple', libelle: 'Ennemi simple' },
  { valeur: 'mini_boss', libelle: 'Mini-boss' },
  { valeur: 'boss', libelle: 'Boss' },
];
/**
 * Le portrait d'une carte de monstre ou d'une espèce (demande du propriétaire : « enregistrer le portrait de la même manière que dans la feuille de
 * personnage », migration 0033) : l'image et son cadrage, comme personnage.portrait (lib/portrait.mjs).
 */
const COLONNES_DU_PORTRAIT = {
  portrait: { type: 'image', libelle: 'Portrait', max: PORTRAIT_MAX },
  portrait_x: { type: 'reel', libelle: 'Cadrage du portrait (horizontal)', min: 0, max: 1 },
  portrait_y: { type: 'reel', libelle: 'Cadrage du portrait (vertical)', min: 0, max: 1 },
  portrait_zoom: { type: 'reel', libelle: 'Zoom du portrait', min: 1, max: 4 },
};
/** `monstre_espece.variable` (R377, 0169) : la carte de l'espèce dit « Ses stats varient selon son échelle de puissance. » (1) ou non (0). */
export const STATS_VARIABLES = [
  { valeur: '0', libelle: 'Non' },
  { valeur: '1', libelle: 'Oui : « Ses stats varient selon son échelle de puissance. »' },
];

/** L'époque d'un événement de la chronologie (colonne `evenement.epoque` : lib/chronologie.mjs#EPOQUES). */
export const EPOQUES_SAISIE = EPOQUES.map((e) => ({ valeur: e.id, libelle: e.id === 'datee' ? 'Événement daté (une année)' : e.titre }));
/** La portée d'un Impact de la chronologie (colonne `evenement.portee` : lib/chronologie.mjs#PORTEES ; vide : ni l'un ni l'autre). */
export const PORTEES_SAISIE = Object.entries(PORTEES).map(([valeur, libelle]) => ({ valeur, libelle }));

/** Le genre d'un bloc de panneau de règles (colonne `panneau_regles_bloc.tuile`, migration 0056) : du texte qui suit les colonnes, ou une tuile. */
export const GENRES_DE_BLOC = [
  { valeur: '0', libelle: 'Texte' },
  { valeur: '1', libelle: 'Tuile' },
];

/** Une case Oui / Non (colonne entière 0 ou 1 : arme.depart_possible). */
export const OUI_NON = [
  { valeur: '0', libelle: 'Non' },
  { valeur: '1', libelle: 'Oui' },
];

/**
 * Une case Oui / Non dont « Non » est NULL (colonne entière 1 ou NULL : `amelioration_equipement.cout_materiaux` et `bonus_cran` d'une amélioration de
 * bouclier) : « Oui » vaut '1', l'option vide de la liste (`libelleVide` : « Non ») vaut NULL.
 */
export const OUI_SEUL = [{ valeur: '1', libelle: 'Oui' }];

/**
 * Une famille d'armes (décision R159, 3) : son dé, obligatoire, de forme contrôlée — un dé « D<n> » (« D10 »), ou plusieurs séparés par « / » comme le
 * Pugilat (« D6/D8/D10 ») — et l'en-tête de sa colonne de coût, l'un des trois de la base (arme_famille.cout_libelle).
 */
export const DE_DE_FAMILLE = /^D[1-9]\d*(?:\/D[1-9]\d*)*$/;
export const COUTS_DE_FAMILLE = ['Coût', 'Coût en plus/moins', 'Coût en plus/moins (unité)'].map((c) => ({ valeur: c, libelle: c }));
/** La catégorie d'une famille d'armes créée (décision R127, R159 : posée à la création, par la barre mêlée ou distance, jamais changée ensuite). */
export const CATEGORIES_DE_FAMILLE = [
  { valeur: 'contact', libelle: 'Armes de mêlée (contact)' },
  { valeur: 'distance', libelle: 'Armes à distance' },
];

/**
 * Décision R160 du propriétaire (2026-10-23, docs/decisions-regles.md) : « Il n'existe aucune gemme ni aucune piece élémentaire du PI » ; « Il ne sera
 * pas possible de rajouter de gemmes du PI directement » ; étendue au bois (« Oui, aucun bois du PI »). La seule liste des magies qui n'ont aucun objet
 * par magie (gemme, bois, bâton magique, arme et armure élémentaires : OBJETS_PAR_MAGIE, une table chacun). La base les refuse (migration 0078 :
 * contrainte `<table>_sans_potentiel_illimite`, contrainteR160) ; le service les refuse avant d'écrire (serveur/edition-composants.mjs) et traduit
 * l'erreur de la base en REFUS_R160 (serveur/edition.mjs#messageSqlite) ; le formulaire ne les propose pas (listes `magiesSansGemme`, `magiesSansBois`
 * de GET /api/edition/listes/). Ailleurs (classes, races, sorts, fiche, liste `magies`), le Potentiel Illimité reste une magie comme les autres.
 */
export const MAGIES_SANS_OBJET_PAR_MAGIE = Object.freeze([POTENTIEL_ILLIMITE]);
export const OBJETS_PAR_MAGIE = Object.freeze(['gemme', 'bois', 'baton_magique', 'arme_elementaire', 'armure_elementaire']);
/** Le nom de la contrainte de la base qui refuse le Potentiel Illimité dans la table d'un objet par magie (migration 0078). */
export const contrainteR160 = (table) => `${table}_sans_potentiel_illimite`;
/** Le refus (422) d'un objet par magie du Potentiel Illimité, par le service comme par la base. */
export const REFUS_R160 = 'Le Potentiel Illimité n’a ni gemme, ni bois, ni bâton magique, ni pièce élémentaire (décision R160).';

/** Les types d'un matériau (décision R62, table materiau) : ceux de l'armure, et « Autres » pour ce qui n'y entre pas. */
const TYPES_DE_MATERIAU = ['Léger', 'Intermédiaire', 'Lourd', 'Autres'].map((t) => ({ valeur: t, libelle: t }));

/**
 * Les tableaux de la page « Composants » où un objet peut être créé (champ « Tableau » du formulaire) : ceux de l'onglet « Équipement inventaire »
 * (genre:section de la ressource : lib/corps-composants.mjs#SECTIONS_DE_L_INVENTAIRE) ; un matériau, une gemme, un bois, un ingrédient ont leur entité.
 */
const TABLEAUX_DE_COMPOSANTS = [
  { valeur: 'produit:VÉGÉTAUX', libelle: 'Produits non monétaires › Végétaux' },
  { valeur: 'produit:ANIMAUX', libelle: 'Produits non monétaires › Animaux' },
  { valeur: 'produit:AUTRES', libelle: 'Produits non monétaires › Autres' },
  { valeur: 'materiel:MATOS AVENTURES', libelle: 'Matos aventures' },
  { valeur: 'materiel:MATOS FABRICATION', libelle: 'Matos fabrication' },
  { valeur: 'materiel:MATOS PROJECTILE', libelle: 'Matos projectile' },
];

/** Catégories d'un ingrédient d'alchimie (la rubrique de sa ressource en minuscules : ingredient_alchimie.categorie retirée, migration 0151), dans l'ordre de la recette (lib/corps-composants.mjs#CATEGORIES_D_INGREDIENTS). */
export const CATEGORIES_D_INGREDIENTS = [
  { valeur: 'solvant', libelle: 'Solvant' },
  { valeur: 'essence', libelle: 'Essence' },
  { valeur: 'amplificateur', libelle: 'Amplificateur' },
  { valeur: 'catalyseur', libelle: 'Catalyseur' },
  { valeur: 'stabilisateur', libelle: 'Stabilisateur' },
];

/**
 * Types de champ dont la valeur est un texte où une balise du glossaire des mots-clés peut s'écrire (lib/mots-cles-balises.mjs) : le service les met en
 * forme canonique (serveur/edition.mjs), db:check et le rejeu du journal en lisent les balises. La seule liste : ne pas la recopier.
 */
export const CHAMPS_DE_TEXTE = Object.freeze(['ligne', 'texte', 'markdown']);

/**
 * Le genre d'un texte de la base pour les balises du glossaire : 'markdown' (un texte mis en forme : champ « markdown » de TABLES, et le corps de toute
 * page, même typée : refait depuis ses tables) ou 'texte' (un texte de case : les autres colonnes, de TABLES ou non). Voir lib/mots-cles-balises.mjs.
 */
export function typeDeTexte(table, colonne) {
  if (table === 'page' && colonne === 'corps_md') return 'markdown';
  return TABLES[table]?.colonnes[colonne]?.type === 'markdown' ? 'markdown' : 'texte';
}

/** Les catégories d'un objet légendaire (codes du CHECK de `objet_legendaire.categorie`). */
export const CATEGORIES_D_OBJET_LEGENDAIRE = Object.freeze([
  Object.freeze({ valeur: 'arme', libelle: 'Arme' }),
  Object.freeze({ valeur: 'autre', libelle: 'Autre objet' }),
]);

/** La compétence d'arme d'un objet légendaire (codes du CHECK de `objet_legendaire_bloc.competence`, migration 0203). */
export const COMPETENCES_D_OBJET_LEGENDAIRE = Object.freeze([
  Object.freeze({ valeur: 'arme-lourde', libelle: 'Lourde' }),
  Object.freeze({ valeur: 'arme-legere', libelle: 'Légère' }),
  Object.freeze({ valeur: 'les-deux', libelle: 'Lourde / Légère' }),
]);

export const TABLES = {
  metier: {
    libelle: 'Métier',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      description: { type: 'texte', libelle: 'Description', vide: '' },
      // bonus : « +3% Esquive, +2% Parade OU Esquive » ; un nom de compétence la lie (son Acquis), « +N INI » l'initiative (décision R33)
      bonus_brut: { type: 'ligne', libelle: 'Bonus', vide: '' },
      // artisanat (décision R34) : un texte libre et deux caractéristiques (vide : rien à fabriquer) ; « Artisanat possible » en est recalculé
      artisanat_texte: { type: 'ligne', libelle: 'Artisanat' },
      test_carac_1_id: { type: 'choix', libelle: 'Caractéristique d’artisanat 1', liste: 'caracteristiquesDArtisanat' },
      test_carac_2_id: { type: 'choix', libelle: 'Caractéristique d’artisanat 2', liste: 'caracteristiquesDArtisanat' },
      // objets de départ (décision R35) : « , » entre deux objets, « OU » entre les options d'un choix
      equipement_brut: { type: 'ligne', libelle: 'Équipement supplémentaire', vide: 'Rien' },
      avantage_brut: { type: 'texte', libelle: 'Avantage possible' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  // Magies : présentation, description, explication (la table des relations entre magies ne se modifie pas : demande du propriétaire)
  magie: {
    libelle: 'Magie',
    colonnes: {
      banniere: { type: 'texte', libelle: 'Bannière' },
      description: { type: 'texte', libelle: 'Présentation' },
      description_physique: { type: 'texte', libelle: 'Description physique' },
      explication: { type: 'texte', libelle: 'Explication' },
      sante_offerte: { type: 'entier', libelle: 'Santé offerte', min: 0 },
      chakra_offert: { type: 'entier', libelle: 'Chakra offert', min: 0 },
      caracteristique_brut: { type: 'ligne', libelle: 'Caractéristique bonus' },
      barre4_texte: { type: 'texte', libelle: '4ème barre' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  // Spécialisations d'une magie (R236 (1), migration 0117) : nom, description et remarque, comme une spécialité de classe. Le rattachement d'un sort
  // (sort.specialisation_id), comme son niveau, ne se modifie pas ; l'ordre (1 ou 2) et l'identifiant non plus ; ni création ni suppression (28, par migration).
  magie_specialisation: {
    libelle: 'Spécialisation magique',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      description: { type: 'texte', libelle: 'Description' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  mode_hyper_effet: {
    libelle: 'Capacité Mode Hyper',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom de la capacité' },
      effet: { type: 'texte', libelle: 'Effet', requis: true },
    },
  },
  // Races : la phrase de présentation, tout l'onglet de la race (colonnes de race depuis la 0163 ; textes, valeurs de départ, dons, tableau en panneaux, mode Hyper) ;
  // les magies innées et les relations entre peuples ont leurs opérations (`magies_innees`, `relations`) et les bornes de caractéristiques d’une race (`race_restriction_carac`, R324), la leur (`bornes_de_race`)
  race: {
    libelle: 'Race',
    colonnes: {
      presentation: { type: 'texte', libelle: 'Présentation' },
      // l'encart « Informations générales » (migration 0202), tout facultatif : une saisie vide donne NULL. Tailles et poids : race_mensuration,
      // par l'opération `mensurations_de_race`
      nom_masculin: { type: 'ligne', libelle: 'Nom au masculin' },
      nom_feminin: { type: 'ligne', libelle: 'Nom au féminin' },
      nom_pluriel: { type: 'ligne', libelle: 'Nom au pluriel' },
      note_noms: { type: 'ligne', libelle: 'Note sur les noms' },
      esperance_de_vie: { type: 'ligne', libelle: 'Espérance de vie' },
      culture_reference: { type: 'ligne', libelle: 'Culture de référence (monde réel)' },
      informations: { type: 'texte', libelle: 'Informations (texte libre)' },
      // la place de la race dans le menu latéral des races, la liste /races/ et le tableau des magies innées (migration 0092 ; réponse du propriétaire
      // « /races/ suit, le reste figé ») : réordonnée par glisser-déposer dans son groupe (opération `ordonner`, serveur/edition-plan.mjs) ; pas
      // UNIQUE ; la fiche et /magies/ gardent l'ordre du code (lib/race-kinds.mjs#ORDRE_DES_RACES), race.ordre celui de l'onglet « Race »
      rang_liste: { type: 'entier', libelle: 'Rang dans la liste des races', min: 1 },
      // l'onglet de la race (classeur « Les races », R13), fondu dans race par la migration 0163
      description_generale: { type: 'texte', libelle: 'Présentation générale', requis: true },
      histoire: { type: 'texte', libelle: 'Histoire', requis: true },
      description: { type: 'texte', libelle: 'Description' },
      sante_depart: { type: 'entier', libelle: 'Santé de départ', requis: true },
      chakra_depart: { type: 'entier', libelle: 'Chakra de départ', requis: true },
      barriere_bonus: { type: 'entier', libelle: 'Barrière bonus', requis: true },
      vitesse_sol: { type: 'entier', libelle: 'Vitesse au sol', requis: true },
      vitesse_nage: { type: 'entier', libelle: 'Vitesse de nage', requis: true },
      avantages: { type: 'texte', libelle: 'Avantages', requis: true },
      inconvenients: { type: 'texte', libelle: 'Inconvénients', requis: true },
      don_base: { type: 'texte', libelle: 'Don de base', requis: true },
      dons_tableau_titre: { type: 'ligne', libelle: 'Titre du tableau des dons' },
    },
  },
  // Un peuple de la matrice « Relation entre les races » est une ethnie de la fiche quand il en est une (décision R374, migration 0164) : seul ce lien se modifie
  // (déposé par un lot) ; le peuple se crée avec sa race (ENTITES.peuple), son nom et sa race ne changent pas ici
  peuple: {
    libelle: 'Peuple',
    colonnes: { ethnie_id: { type: 'ligne', libelle: 'Ethnie de la fiche' } },
  },
  race_don: {
    libelle: 'Don racial',
    colonnes: {
      etiquette: { type: 'ligne', libelle: 'Ethnie' },
      nom: { type: 'ligne', libelle: 'Nom du don' },
      texte: { type: 'texte', libelle: 'Don', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  race_don_tableau_colonne: {
    libelle: 'En-tête du tableau des dons',
    colonnes: { libelle: { type: 'ligne', libelle: 'En-tête', requis: true } },
  },
  race_don_tableau_cellule: {
    libelle: 'Case du tableau des dons',
    colonnes: { valeur: { type: 'texte', libelle: 'Case', requis: true } },
  },
  // Classes : bandeau (don de départ), présentation, chose à savoir, équipement de départ ; spécialités ; dons (« capacités »)
  classe: {
    libelle: 'Classe',
    colonnes: {
      sante_depart: { type: 'entier', libelle: 'Santé de départ', requis: true, min: 0 },
      chakra_depart: { type: 'entier', libelle: 'Chakra de départ', requis: true, min: 0 },
      barriere_depart: { type: 'entier', libelle: 'Barrière de départ', requis: true, min: 0 },
      description: { type: 'texte', libelle: 'Présentation' },
      chose_a_savoir: { type: 'texte', libelle: 'Chose à savoir' },
      // 0168 : maitrise_arme, maitrise_armure et inventaire_depart sont virtuels (COLONNES_VIRTUELLES) : lus sur v_classe_depart, découpés vers les lignes typées
      maitrise_arme: { type: 'texte', libelle: 'Maîtrise des armes (une ligne « - » par maîtrise)' },
      maitrise_armure: { type: 'texte', libelle: 'Maîtrise des armures (une ligne « - » par maîtrise)' },
      arme_depart: { type: 'ligne', libelle: 'Arme de départ' },
      armure_depart: { type: 'ligne', libelle: 'Armure de départ' },
      inventaire_depart: { type: 'ligne', libelle: 'Inventaire de départ (objets séparés par « , », « A OU B »)' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  specialite: {
    libelle: 'Spécialité',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      description: { type: 'texte', libelle: 'Description' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  capacite: {
    libelle: 'Don de classe',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      type_brut: { type: 'ligne', libelle: 'Type (« Actif (1 fois/combat) »)' },
      effet: { type: 'texte', libelle: 'Effet' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  // un bonus chiffré d'un don, que la fiche compte tout le temps (décision R502, migration 0198) ; le don auquel il appartient ne se change pas. Sa forme se
  // juge sur la ligne entière (serveur/edition-don-bonus.mjs) : une famille pour les armes seulement, `pas` et `niveaux` ensemble, la Symbiose à part
  don_bonus: {
    libelle: 'Bonus d’un don',
    colonnes: {
      cible: { type: 'choix', libelle: 'Ce que le bonus change', requis: true, choix: CIBLES_DES_BONUS },
      arme_famille_id: {
        type: 'choix', libelle: 'Famille d’armes', liste: 'famillesDArmes', libelleVide: 'Toutes les armes', aide: 'Seulement pour la portée et les dégâts des armes.',
      },
      valeur: {
        type: 'entier', libelle: 'Valeur', requis: true,
        aide: 'Négative pour un malus ; pour la posture Symbiose, le nombre qui multiplie son armure magique (2 au moins).',
      },
      pas: { type: 'entier', libelle: 'Augmentation avec le niveau', aide: 'Ajoutée à la valeur à chaque palier de niveaux (R110) ; vide : la valeur ne change pas avec le niveau.' },
      niveaux: { type: 'entier', libelle: 'Tous les combien', min: 1, aide: 'Donné avec l’augmentation, ou vide comme elle.' },
      condition: { type: 'choix', libelle: 'Quand', choix: CONDITIONS_DES_BONUS, libelleVide: 'Toujours' },
      arme_genre: { type: 'choix', libelle: 'Armes', choix: GENRES_D_ARMES, libelleVide: 'Toutes les armes', aide: 'Au lieu d’une famille d’armes, seulement pour la portée et les dégâts des armes.' },
      posture_id: { type: 'choix', libelle: 'Posture', liste: 'postures', libelleVide: 'Toutes les postures' },
      mesure: { type: 'choix', libelle: 'Progression comptée sur', choix: MESURES_DES_BONUS, libelleVide: 'Les niveaux' },
      zone: { type: 'choix', libelle: 'Endroit', choix: ZONES_DES_BONUS, libelleVide: 'Partout', aide: 'Seulement pour l’AP et l’AM.' },
      type_degats_id: { type: 'choix', libelle: 'Type de dégâts', liste: 'typesDeDegats', libelleVide: 'Tous les coups', aide: 'Seulement pour les dégâts reçus.' },
    },
  },
  // Sorts : chaque case du tableau et du détail (une ligne peut avoir un effet dû aux NM dans plusieurs colonnes)
  sort: {
    libelle: 'Sort',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      type_brut: { type: 'ligne', libelle: 'Type', requis: true },
      // décision R105 : « Coût », la consommation de chakra (un nombre, « 0 », « X » ou « N/A ») ; « Coût secondaire », le second coût (« 2 âmes »,
      // « 3 Sang ») ou une précision du coût (décision R106 : « Par tour et par cible », « Pour 1 barrière »)
      cout_brut: { type: 'ligne', libelle: 'Coût', requis: true },
      cout_secondaire: { type: 'ligne', libelle: 'Coût secondaire' },
      portee_brut: { type: 'ligne', libelle: 'Portée', requis: true },
      zone_brut: { type: 'ligne', libelle: 'Zone', requis: true },
      dsb_brut: { type: 'ligne', libelle: 'D/S' },
      effets: { type: 'texte', libelle: 'Effets secondaires' },
      remarque: { type: 'texte', libelle: 'Remarque' },
      texte_niveau5: { type: 'texte', libelle: 'Texte du sort (niveau 5)' },
      // la définition, la couleur et l'icône du mot-clé que le sort ancre (migration 0136, décision R309 (14) et (17)), comme celles de la page : elles
      // se corrigent par un lot, ou par le mot-clé (serveur/edition-mots-cles.mjs), qui les écrit ici
      definition: { type: 'texte', libelle: 'Définition' },
      couleur: { type: 'couleur', libelle: 'Couleur' },
      icone: { type: 'choix', libelle: 'Icône', liste: 'icones' },
    },
  },
  // Bestiaire (/bestiaire/, components/bestiaire/ ; demande du propriétaire : créer, modifier, supprimer un monstre) : une espèce, une carte de monstre,
  // le texte de chaque rubrique d'une carte (les valeurs typées en sont tirées par le service : lib/monstre-champs.mjs#valeursDeLaCarte ; R421 : santé, chakra,
  // barrière, vitesses et caractéristiques sont aussi modifiables, le texte de leur rubrique en est refait quand la carte les écrit en valeurs : monstre,
  // monstre_caracteristique ; sinon, écrites par échelle, elles restent du texte), les blocs et le butin d'une espèce. Les échelles s'écrivent comme dans le doc (« EP2 », « EP1 - 10 » pour une espèce, « 2 », « 1-10 » pour une carte).
  // le groupe d'espèces (décision R64 : « Ottar ») : son nom (la colonne Espèce de ses espèces) et sa description ; ses espèces ne changent que par migration
  monstre_groupe: {
    libelle: 'Groupe d’espèces',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom de l’espèce (le groupe)', requis: true },
      description: { type: 'texte', libelle: 'Description de l’espèce' },
    },
  },
  monstre_espece: {
    libelle: 'Espèce de monstre',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom de l’espèce', requis: true },
      ep_brut: { type: 'ligne', libelle: 'Échelle(s) de puissance de l’espèce, celle de ses cartes (« EP2 », « EP1 - 10 »)', requis: true },
      // le type, l'alignement et l'échelle d'une carte sont ceux de son espèce (R377, migration 0169) ; NULL : non précisé
      type_brut: { type: 'ligne', libelle: 'Type (« Vermine », « Non-mort »)' },
      alignement_brut: { type: 'ligne', libelle: 'Alignement' },
      variable: { type: 'choix', libelle: 'Stats selon l’échelle de puissance', choix: STATS_VARIABLES },
      description: { type: 'texte', libelle: 'Description' },
      lieu_brut: { type: 'ligne', libelle: 'Lieu de rencontre (lieux séparés par des virgules)' },
      complement: { type: 'texte', libelle: 'Complément (après le lieu de rencontre)' },
      ...COLONNES_DU_PORTRAIT,
    },
  },
  monstre: {
    libelle: 'Monstre',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom du monstre', requis: true },
      categorie: { type: 'choix', libelle: 'Catégorie', requis: true, choix: CATEGORIES_DE_MONSTRE },
      // décision R65 : après celle de l'espèce, dans l'en-tête de la carte
      description: { type: 'texte', libelle: 'Description de la créature' },
      // R421 : valeurs typées qui font foi pour leur rubrique quand la carte les a ; refusées si la carte les écrit par échelle (texte) ; santé, chakra et barrière
      // vont ensemble (CHECK du schéma : une valeur nouvelle sur une carte sans valeurs est refusée)
      sante: { type: 'entier', libelle: 'Santé', min: 0, requis: true },
      chakra: { type: 'entier', libelle: 'Chakra', min: 0, requis: true },
      barriere: { type: 'entier', libelle: 'Barrière', min: 0, requis: true },
      vitesse_sol: { type: 'entier', libelle: 'Vitesse au sol', min: 0, requis: true },
      vitesse_nage: { type: 'entier', libelle: 'Vitesse de nage', min: 0, requis: true },
      ...COLONNES_DU_PORTRAIT,
    },
  },
  // une des six caractéristiques F.P.V.S.I.A. d'une carte (R421) : la valeur se modifie quand la carte les écrit toutes ; la ligne vient du texte de la rubrique
  monstre_caracteristique: {
    libelle: 'Caractéristique de la carte',
    colonnes: {
      valeur: { type: 'entier', libelle: 'Valeur', min: 0, requis: true },
    },
  },
  // la rubrique « Capacité(s) » n'est qu'un repère (texte vide, décision R66) : ses capacités sont les trois tables suivantes
  monstre_rubrique: {
    libelle: 'Rubrique de la carte',
    colonnes: {
      texte: { type: 'texte', libelle: 'Texte de la rubrique', vide: '' },
    },
  },
  // une capacité de monstre commune (décision R66 : « Elle change pour tous ») : son nom et sa description valent pour toutes les cartes qui l'ont ;
  // « {N} » dans la description = un emplacement de valeur commune N, qu'une carte peut changer (décision R69 : monstre_capacite_valeur)
  monstre_capacite_commune: {
    libelle: 'Capacité de monstre',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom de la capacité (sur toutes ses cartes)', requis: true },
      description: { type: 'texte', libelle: 'Description (sur toutes ses cartes ; « {10} » : une valeur que chaque carte peut changer)', requis: true },
    },
  },
  // sa place sur une carte : préfixe (« [EP3] » : à partir de l'EP 3, décision R56 ; ep_min en est recalculé), la capacité commune, la liste de sorts
  // de la carte (« Lanceur de sorts » seulement)
  monstre_capacite: {
    libelle: 'Capacité de la carte',
    colonnes: {
      prefixe: { type: 'ligne', libelle: 'Préfixe (« [EP3] », « [Gauche] »)' },
      capacite_commune_id: { type: 'choix', libelle: 'Capacité', requis: true, liste: 'capacitesDeMonstre' },
      sorts: { type: 'ligne', libelle: 'Sorts de cette carte (séparés par des virgules)' },
    },
  },
  // la valeur d'un emplacement « {N} » pour une carte, quand ce n'est pas la valeur commune (décision R69 ; réglée au curseur : opération
  // valeurs_de_capacite)
  monstre_capacite_valeur: {
    libelle: 'Valeur d’une capacité',
    colonnes: {
      valeur: { type: 'entier', libelle: 'Valeur pour cette carte', requis: true, min: 0 },
    },
  },
  monstre_espece_bloc: {
    libelle: 'Bloc de l’espèce',
    colonnes: {
      texte: { type: 'texte', libelle: 'Texte du bloc', vide: '' },
    },
  },
  monstre_butin: {
    libelle: 'Butin',
    colonnes: {
      texte: { type: 'ligne', libelle: 'Butin possible', requis: true },
    },
  },
  // Armes (page /ressources/armes/, demande du propriétaire : « tout peut être éditable à l'instar des autres pages ») : les cellules de l'onglet « Armes » ;
  // le service en tire les colonnes typées (dé, bonus, portée, solidité, provenance…), les types de dégâts et les minimums de caractéristique
  // (lib/arme-champs.mjs), et suit le corps de la page (lib/corps-armes.mjs). La famille et la mention « Arme de monstre » se modifient (décision R517) ;
  // aucune arme n'entre dans la famille ARME DE MONSTRES (R45).
  arme: {
    libelle: 'Arme',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      famille_id: { type: 'choix', libelle: 'Famille d’armes', requis: true, liste: 'famillesDArmes' },
      de_monstre: { type: 'choix', libelle: 'Arme de monstre', requis: true, choix: OUI_NON },
      mains: { type: 'choix', libelle: 'Mains', choix: CHOIX_DES_MAINS },
      competence_brut: { type: 'choix', libelle: 'Compétence', requis: true, choix: ECRITURES_DE_COMPETENCE.map((c) => ({ valeur: c, libelle: c })) },
      type_id: { type: 'choix', libelle: 'Type d’arme', requis: true, liste: 'typesDArmes' },
      cout_brut: { type: 'ligne', libelle: 'Coût (« 10 Ro »)' },
      effet: {
        type: 'texte', libelle: 'Effet (dégâts, portée, solidité, origine… : les colonnes en sont tirées)', aideEnPlace: true,
        aide: `Écritures comptées, séparées par des virgules : ${ECRITURES_COMPTEES.map((e) => `« ${e} »`).join(', ')} ; une autre écriture reste du texte.`,
      },
      description: { type: 'texte', libelle: 'Description' },
      depart_possible: { type: 'choix', libelle: 'Arme de départ', requis: true, choix: OUI_NON },
      // la remarque (décision R91 : « pouvoir modifier la présence ou non de la remarque et en modifier le contenu ») : l'étoile ★ à côté du nom, son
      // texte en infobulle ; vide, pas d'étoile
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  // Familles d'armes (un onglet de la page des armes, un bandeau de l'onglet « Armes » du classeur ; décision R159, 2026-10-23 : « la possibilité de
  // changer le nom et leur dés, ou même de créer un nouvel onglet ») : le nom, le dé (forme contrôlée : DE_DE_FAMILLE) et l'en-tête de la colonne de coût
  // (un des trois de la base : COUTS_DE_FAMILLE). Le service en refait le bandeau écrit (`libelle_brut` : « NOM - dé » et la note gardée), la section du
  // corps de la page (lib/corps-armes.mjs) et refuse ce qui changerait une source de maîtrise d'arme (serveur/edition-armes.mjs). Hors du modèle : la
  // catégorie (posée à la création, jamais changée : R159), le nom de lecture (figé, migration 0077), `maitrisable` et l'ordre. ARME DE MONSTRES ne se modifie pas (R45).
  arme_famille: {
    libelle: 'Famille d’armes',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom (ni virgule ni « : »)', requis: true },
      de_brut: { type: 'ligne', libelle: 'Dé (« D10 », ou « D6/D8/D10 »)', requis: true },
      cout_libelle: { type: 'choix', libelle: 'En-tête de la colonne de coût', requis: true, choix: COUTS_DE_FAMILLE },
    },
  },
  // Composants (/ressources/composants/, demande du propriétaire, 2026-10-14 : « chaque élément est modifiable en édition, supprimable, ajoutable ») :
  // une ressource du catalogue — matériau, bois, ingrédient d'alchimie (son nom est aussi celui des armes, des armures et des boucliers : « comme c'est le même pour armure et
  // bouclier, ça le changera aussi »), gemme (nom, description ; ses prix : table gemme), objet de l'onglet « Équipement inventaire » — et le nom et
  // le prix d'une potion (consommables de l'onglet Ceinture : serveur/edition-consommables.mjs) ; le service refuse les autres ressources (livres…) et
  // recalcule le prix en RF (lib/composants-champs.mjs)
  ressource: {
    libelle: 'Composant',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom (le même partout où il est écrit : armes, armures, boucliers…)', requis: true },
      prix_brut: { type: 'ligne', libelle: 'Prix (« 2 RO », « 100 RF / 1 RO »)' },
      description: { type: 'texte', libelle: 'Description' },
    },
  },
  // le type d'un matériau (décision R62 : d'après l'armure, « Léger, Intermédiaire, Lourd et autres pour tout ce qui ne rentre pas dans ces catégories »)
  materiau: {
    libelle: 'Matériau',
    colonnes: { type: { type: 'choix', libelle: 'Type (d’après l’armure)', requis: true, choix: TYPES_DE_MATERIAU } },
  },
  // les prix d'une gemme : la gemme entière (onglet Bâton magique) et le quart de gemme (onglet Accessoires), par qualité
  gemme: {
    libelle: 'Gemme',
    colonnes: {
      prix_commune_brut: { type: 'ligne', libelle: 'Prix de la gemme commune (« 50 RO »)' },
      prix_raffinee_brut: { type: 'ligne', libelle: 'Prix de la gemme raffinée' },
      prix_parfaite_brut: { type: 'ligne', libelle: 'Prix de la gemme parfaite' },
      quart_commune_brut: { type: 'ligne', libelle: 'Prix du quart de gemme commune (« 12 Ro »)' },
      quart_raffinee_brut: { type: 'ligne', libelle: 'Prix du quart de gemme raffinée' },
      quart_parfaite_brut: { type: 'ligne', libelle: 'Prix du quart de gemme parfaite' },
    },
  },
  // un ingrédient d'alchimie (Google Doc « Alchimie » › Liste d'ingrédients) : son type (« Fruit (majeur) » : un amplificateur majeur) et son affinité
  // (« Santé + Chakra ») ; le service en tire le type sans « (majeur) », la marque majeur et l'affinité (créée si elle est nouvelle)
  ingredient_alchimie: {
    libelle: 'Ingrédient d’alchimie',
    colonnes: {
      type_brut: { type: 'ligne', libelle: 'Type (« Fruit », « Fruit (majeur) » pour un amplificateur majeur)', requis: true },
      affinite_brut: { type: 'ligne', libelle: 'Affinité (« Santé », « Santé + Chakra »)', requis: true },
    },
  },
  // Consommables (sous-onglet Consommables de la page Ceinture, /ressources/objets-a-la-ceinture/ ; demande du propriétaire, 2026-10-17 : « Les tableaux des
  // consommables devrai pouvoir aussi être modifiées . (sauf pour les champ calculés) ») : le niveau et l'effet d'une potion (son nom et son prix : sa
  // ressource, colonnes de `ressource`) ; le service en refait les altérations d'état de l'effet (potion_etat) et suit le corps de la page de la potion
  // (serveur/edition-consommables.mjs). Ni création ni suppression.
  potion: {
    libelle: 'Potion',
    colonnes: {
      niveau_id: { type: 'choix', libelle: 'Niveau', requis: true, liste: 'niveauxDAlchimie' },
      effet: { type: 'texte', libelle: 'Effet', requis: true },
    },
  },
  // les monnaies (MONNAIE et CONVERTISSEUR de l'onglet) : l'onglet est figé (décision R219 (3) : « Ni création, ni modification, ni suppression dans
  // l'onglet Monnaie » ; TABLES_FIGEES, ci-dessous : le service refuse en 409). L'abréviation reste dans TABLES pour le rejeu d'un lot ancien qui
  // l'écrivait (il passe : R220 (1)) et pour la résolution d'un conflit. Avant R219 : l'abréviation se modifiait (sauf celle du RF, du RO et de la PP,
  // R61) ; la valeur en RF ne se modifie pas (demande du propriétaire, décision R61 : « Les valeurs ne sont effectivement pas modifiables. Elles servent de valeur utile pour les
  // calculs et de potentiel tooltip »), elle se donne à la création ; le nom non plus (réponse du propriétaire : « Figer les noms », R193 ; les noms du RF, du RO
  // et de la PP sont ceux des infobulles, lib/monnaies.mjs#MONNAIES_DU_JEU), il se donne à la création. Un lot du journal noté avant ce choix qui renomme
  // une monnaie est en conflit au rejeu (serveur/edition.mjs#ecrituresFigees)
  monnaie: {
    libelle: 'Monnaie',
    colonnes: {
      abreviation: { type: 'ligne', libelle: 'Abréviation', requis: true },
    },
  },
  // les onglets de la page « Composants » (migration 0057 ; demande du propriétaire, 2026-10-17 : « avoir des onglets pour chaque table. Il faudrait aussi
  // qu'elles soient modifiables et directement liées en base ») : le titre (le nom de l'onglet) et la note au-dessus du tableau ; une note vidée : NULL
  // (sans note). Rien n'en dépend (pas de domaine dans serveur/edition.mjs) ; ni création ni suppression : un onglet par tableau de la page
  // (lib/composants-db.mjs#TABLEAUX_DES_COMPOSANTS)
  composant_onglet: {
    libelle: 'Onglet des composants',
    colonnes: {
      titre: { type: 'ligne', libelle: 'Nom de l’onglet', requis: true },
      note: { type: 'texte', libelle: 'Note (au-dessus du tableau)' },
    },
  },
  // matériaux d'arme (tableau MATERIAUX de l'onglet) : les effets sur une arme, modifiés depuis la page « Composants » (décision R62 : « la seule source de
  // vérité » ; le prix est celui de la ressource, que le service recopie ici)
  materiau_arme: {
    libelle: 'Matériau d’arme',
    colonnes: {
      effet_brut: { type: 'texte', libelle: 'Effets (« Dégâts +N pour l’arme », « ±N cran de solidité », puis les autres effets)', requis: true },
    },
  },
  // améliorations d'arme (+1 à +10) et d'armure (+1 à +5) : coût et effet écrits ; celles de bouclier (+1 à +5) : quatre cases (demande du propriétaire,
  // 2026-10-17 : « Le +1matériaux devrai être dans le cout (une 2e collonne cout matériaux boolean) Les effet séparés en deux autres colones aussi, Valeur
  // d'AP supplémentaire, et Solidité + 1 ou non »), dont le service refait le coût et l'effet écrits (lib/armure-champs.mjs#textesDeBouclierEcrits) ;
  // chaque cible n'accepte que les siennes (serveur/edition-armes.mjs, serveur/edition-armures.mjs). Celles des pièces élémentaires ne se modifient pas ici
  amelioration_equipement: {
    libelle: 'Amélioration',
    colonnes: {
      cout_brut: { type: 'ligne', libelle: 'Coût (arme, armure : « 1 Matériel + 50 RO », « 100 + 1 Matériau »)', requis: true },
      effet_brut: { type: 'ligne', libelle: 'Effet (arme, armure : « +10 dégâts, +1 cran de solidité », « +4 AP/AM »)', requis: true },
      cout_ro: { type: 'entier', libelle: 'Coût en RO (bouclier)', requis: true, min: 0 },
      cout_materiaux: { type: 'choix', libelle: 'Coût en matériaux (bouclier : 1 unité de son matériau majoritaire, décisions R76 et R481)', choix: OUI_SEUL, libelleVide: 'Non' },
      bonus_ap: { type: 'entier', libelle: 'AP supplémentaire (bouclier ; vide : aucun)' },
      bonus_cran: { type: 'choix', libelle: '+1 cran de solidité (bouclier)', choix: OUI_SEUL, libelleVide: 'Non' },
    },
  },
  // Armures et boucliers (pages /ressources/armures/ et /ressources/bouclier/, demande du propriétaire, 2026-10-15 : « Modifiable tout de suite ») : les cases des onglets « Armures » et
  // « Bouclier » ; le service en tire les colonnes typées (prix, AP, AM, coût en RF, Force minimum) et les résistances et faiblesses d'une armure
  // (lib/armure-champs.mjs), et suit le corps des pages (lib/corps-armures.mjs). Ni création ni suppression (les fiches de personnage citent armures,
  // pièces, formes et améliorations) ; les matériaux se modifient sur la page « Composants » (décision R62).
  armure: {
    libelle: 'Armure',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      type: { type: 'choix', libelle: 'Type', requis: true, choix: TYPES_D_ARMURE.map((t) => ({ valeur: t, libelle: t })) },
      // l'armure physique et l'armure magique, deux cases (demande du propriétaire, 2026-10-17 : « C'est en base que les deux devraient être séparées et
      // donc éditable aussi ») ; vide : pas de bonus. La défense écrite (`stats_brut`) en est refaite par le service (lib/armure-champs.mjs#defenseEcrite).
      // Type, AP, AM et prix d'une armure de la grille se calculent d'après ses deux matériaux (décision R207 (1), E6) : le service ne les accepte que pour
      // une armure particulière (R80 ; serveur/edition-armures.mjs#COLONNES_CALCULEES_DE_LA_GRILLE)
      ap: { type: 'entier', libelle: 'AP (armure physique ; vide : aucune)' },
      am: { type: 'entier', libelle: 'AM (armure magique ; vide : aucune)' },
      solidite: { type: 'entier', libelle: 'Solidité (crans)', requis: true, min: 0 },
      // une combinaison de deux matières seulement (la case de la grille) ; une armure particulière écrit son effet
      resistance_brut: { type: 'ligne', libelle: 'Résistance (« x2 Frappe », « Estoc/Taille »)' },
      faiblesse_brut: { type: 'ligne', libelle: 'Faiblesse (« x2 Estoc », « Taille/Frappe »)' },
      effet: { type: 'texte', libelle: 'Effet (armure particulière)' },
      prix_brut: { type: 'ligne', libelle: 'Prix (RO : « 2 050 », « ???? »)' },
    },
  },
  // une pièce du tableau FABRICATION (Armure Complète, Casque…, Bouclier) : son coût de fabrication ; la page n'affiche plus que celui du bouclier (une
  // armure ne se fabrique plus pièce par pièce : décision R93), les emplacements restent ceux de la fiche de personnage
  armure_emplacement: {
    libelle: 'Pièce d’armure',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Pièce', requis: true },
      cout_brut: { type: 'ligne', libelle: 'Coût de fabrication (« 150 RF / 1,5 RO », « 250 RF / Classe »)', requis: true },
    },
  },
  // une forme (classe) de bouclier : Bocle, Targe, Bouclier Rond, Écu, Pavois (sa classe ne change pas : « classe 4 = 4 matériaux »)
  bouclier_classe: {
    libelle: 'Forme de bouclier',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Forme', requis: true },
      prix_brut: { type: 'ligne', libelle: 'Prix (RO : « 2,5 »)', requis: true },
    },
  },
  // un bouclier préfabriqué (une forme et une matière : le bouclier d'un seul matériau, décision R481) : son nom et son poids (la couleur de sa case dans l'onglet : décision R92, migration
  // 0054 ; un des poids de la liste, lib/armures-db.mjs#poidsDeBouclier, obligatoire : chaque case de la source a une couleur). Son AP, son AM et son prix
  // se calculent d'après sa forme et sa matière (décision R207 (1), E6) : ils restent ici pour que leurs cases (`data-ed-lecture`) suivent la ligne
  // renvoyée, comme ceux de l'armure de la grille, mais le service refuse une valeur changée (serveur/edition-armures.mjs#COLONNES_CALCULEES_DU_BOUCLIER)
  // et les refait quand la matière (page Composants) ou le prix de la forme change (serveur/edition-armures.mjs#suivreLesValeursCalculees)
  bouclier: {
    libelle: 'Bouclier',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      ap: { type: 'entier', libelle: 'AP (armure physique ; vide : aucune)' },
      am: { type: 'entier', libelle: 'AM (armure magique ; vide : aucune)' },
      prix_brut: { type: 'ligne', libelle: 'Prix (RO : « 202,5 »)' },
      poids_id: { type: 'choix', libelle: 'Poids', requis: true, liste: 'poidsDeBouclier' },
    },
  },
  // un poids de bouclier (liste de l'onglet « Bouclier », que la source ne relie pas aux formes : chaque bouclier porte le sien, poids_id) : son nom et
  // sa Force minimum
  bouclier_poids: {
    libelle: 'Poids de bouclier',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Poids', requis: true },
      force_brut: { type: 'ligne', libelle: 'Force (« 1 de Force minimum »)', requis: true },
    },
  },
  // Les vocabulaires simples des règles (R367 : « Toutes celles que le site ne laisse pas modifier doivent le devenir ») : le texte seulement, jamais
  // l'identifiant, l'ordre, le rang ni le jet (ni création ni suppression). Les pages les lisent dans les tables, hors deux corps fabriqués : le niveau d'alchimie
  // (corps des potions) et la catégorie de classe (corps des classes) y suivent (serveur/edition-consommables.mjs, serveur/edition.mjs#CATEGORIE_DE_CLASSE) ;
  // la note de la catégorie et son AM de base restent figés (texte de la source dont l'AM est tiré, fiche-regles.mjs)
  type_don: {
    libelle: 'Type de don',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      definition: { type: 'texte', libelle: 'Définition', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  echelle_relation: {
    libelle: 'Niveau de relation',
    colonnes: {
      libelle: { type: 'ligne', libelle: 'Libellé', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  accessoire_emplacement: {
    libelle: 'Emplacement d’accessoire',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  niveau_alchimie: {
    libelle: 'Niveau d’alchimie',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  categorie_classe: {
    libelle: 'Catégorie de classe',
    colonnes: {
      libelle: { type: 'ligne', libelle: 'Libellé', requis: true },
    },
  },
  legende_sort: {
    libelle: 'Code de la légende des sorts',
    colonnes: {
      libelle: { type: 'ligne', libelle: 'Libellé', requis: true },
      description: { type: 'texte', libelle: 'Description' },
    },
  },
  // Deuxième lot de R367 (chantier 14) : le texte libre seulement, rendu par les pages depuis les tables (aucun corps fabriqué ne le recopie). Restent
  // figés : identifiants, ordres, nombres et les textes « bruts » dont une colonne ou une sous-table est tirée (incubation et méthodes d'une maladie,
  // effets d'un familier, surface, matériaux et prix d'un bâtiment, effet d'une machine de guerre, niveau et ingrédients d'une fiole, plage d'une
  // propriété d'accessoire), le libellé de fiche d'une posture et la nature d'une maladie (catégories) ; le nom d'une caractéristique, d'une compétence,
  // d'un dieu, d'une posture (« (Posture Offensif) » d'un don : lib/critique-texte.mjs, R180) et d'une invocation (mots-clés ancrés, R309 (9), ou noms reconnus dans les textes des règles) et celui d'un objet de départ (sa clé
  // `nom_cle` reconnaît l'objet dans l'inventaire écrit d'une classe, R376). La clé `nom_cle` d'une maladie ou d'un familier suit son nom (recalculée)
  meteo: {
    libelle: 'Météo',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      description: { type: 'texte', libelle: 'Description', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  posture: {
    libelle: 'Posture',
    colonnes: {
      description: { type: 'texte', libelle: 'Description', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  maladie: {
    libelle: 'Maladie',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      effets: { type: 'texte', libelle: 'Effets' },
      temps_soin_brut: { type: 'ligne', libelle: 'Temps de soin' },
      conseil: { type: 'texte', libelle: 'Conseil' },
      description: { type: 'texte', libelle: 'Description' },
      race_plus_sensible: { type: 'ligne', libelle: 'Race plus sensible' },
      race_resistante: { type: 'ligne', libelle: 'Race résistante' },
      race_immunisee: { type: 'ligne', libelle: 'Race immunisée' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  familier: {
    libelle: 'Familier',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      description: { type: 'texte', libelle: 'Description', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  batiment: {
    libelle: 'Bâtiment',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      description: { type: 'texte', libelle: 'Description', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  machine_guerre: {
    libelle: 'Machine de guerre',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      description: { type: 'texte', libelle: 'Description', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  fiole_verre: {
    libelle: 'Fiole de verre',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  accessoire_propriete: {
    libelle: 'Propriété d’accessoire',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  regle_magie: {
    libelle: 'Règle de magie',
    colonnes: {
      titre: { type: 'ligne', libelle: 'Titre', requis: true },
      texte: { type: 'texte', libelle: 'Texte', requis: true },
    },
  },
  competence: {
    libelle: 'Compétence',
    colonnes: {
      description: { type: 'texte', libelle: 'Description' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  caracteristique: {
    libelle: 'Caractéristique',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  dieu: {
    libelle: 'Dieu',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  invocation: {
    libelle: 'Invocation',
    colonnes: {
      texte_general: { type: 'texte', libelle: 'Texte général' },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  objet_depart: {
    libelle: 'Objet de départ',
    colonnes: {
      description: { type: 'texte', libelle: 'Description', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  // Troisième lot de R367 (chantier 14) : les valeurs chiffrées que le moteur de la fiche lit (lib/valeurs-du-moteur.mjs : leurs bornes, leurs cohérences et
  // les écritures « brutes » qu'on en tire ; serveur/edition-valeurs-du-moteur.mjs : le contrôle de fin de lot). Le moteur relit la base vivante (vues, service) et
  // le navigateur la route GET /api/fiche/regles/ ; sur un site sans service, il garde /fiche/regles.json jusqu'à la reconstruction. Ni création ni suppression.
  // Restent figés : les identifiants et clés (niveau, regle + niveau_min, id, agilite, de_min), `libelle`, `ordre`, la nature, la page et l'unité d'une
  // constante, la formule et la condition d'un seuil, les plages du dé d'entraînement (1 à 100 sans trou), la ligne « raté » et `dons_brut` (cellule du guide
  // telle qu'écrite, que plus rien ne lit : la valeur est tirée des colonnes typées)
  niveau_global: {
    libelle: 'Niveau global',
    colonnes: {
      xp_min: { type: 'entier', libelle: 'XP nécessaire', requis: true, min: 0 },
      points_competences: { type: 'entier', libelle: 'Points de compétences', min: 1 },
      points_attributs: { type: 'entier', libelle: 'Points d’attributs à répartir', min: 1 },
      caracteristiques_a_repartir: { type: 'entier', libelle: 'Caractéristiques à répartir', min: 1 },
      maximum_naturel_bonus: { type: 'entier', libelle: 'Bonus de maximum naturel', min: 1 },
      niveaux_classe: { type: 'entier', libelle: 'Niveaux de classe', min: 1 },
      niveaux_maitrise: { type: 'entier', libelle: 'Niveaux de maîtrise pour un sort', min: 1 },
      puissance_magique: { type: 'entier', libelle: 'Puissance magique obtenue', min: 1, max: 5 },
      puissance_magique_note: { type: 'ligne', libelle: 'Note de la puissance magique' },
      de_attributs_bonus: { type: 'ligne', libelle: 'Dé bonus (tel qu’écrit)' },
      de_attributs_min: { type: 'entier', libelle: 'Minimum du dé bonus', min: 1 },
      de_attributs_max: { type: 'entier', libelle: 'Maximum du dé bonus', min: 1 },
    },
  },
  seuil_niveau: {
    libelle: 'Seuil par niveau',
    colonnes: {
      valeur: { type: 'entier', libelle: 'Valeur', requis: true, min: 0 },
      libelle: { type: 'ligne', libelle: 'Libellé', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  regle_constante: {
    libelle: 'Constante de règle',
    colonnes: {
      valeur: { type: 'entier', libelle: 'Valeur', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  entrainement_palier: {
    libelle: 'Palier d’entraînement',
    colonnes: {
      bonus_acquis_pct: { type: 'entier', libelle: 'Bonus d’Acquis (%)', requis: true, min: 1 },
    },
  },
  initiative_agilite: {
    libelle: 'Bonus d’initiative',
    colonnes: {
      bonus: { type: 'entier', libelle: 'Bonus', requis: true },
      note: { type: 'ligne', libelle: 'Note' },
    },
  },
  resistance_palier: {
    libelle: 'Palier de résistance',
    colonnes: {
      valeur_min: { type: 'entier', libelle: 'Somme des crans minimale' },
      valeur_max: { type: 'entier', libelle: 'Somme des crans maximale' },
      multiplicateur: { type: 'reel', libelle: 'Multiplicateur des dégâts subis', requis: true, min: 0 },
      effet_brut: { type: 'ligne', libelle: 'Effet (tel qu’écrit)', requis: true },
    },
  },
  // Quatrième lot de R367 (chantier 14) : la remarque libre de onze ressources, et le texte des règles du bestiaire, lu dans sa table (le glossaire du butin reste figé : le texte d'un fruit donne son élément à une case de butin, lib/monstre-champs.mjs#objetDuButin). Aucun corps de page ne recopie ces colonnes : le service n'a rien à recalculer. Restent figés : identifiants, noms (clés de rapprochement),
  // textes bruts dont une colonne est tirée, nombres, et les lignes dont le corps d'une page est la copie (armes de monstres, armes et armures élémentaires, créatures,
  // effets d'accessoire, texte des capacités communes d'invocation, texte des modes, descriptif des ethnies : leur texte se modifie par la page ou reste en lecture seule)
  ethnie: {
    libelle: 'Ethnie',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  mode_texte: {
    libelle: 'Texte d’explication des modes',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  // les objets légendaires (migration 0203) : la fiche d'un objet (page du Codex) et ses blocs ; tout est facultatif (saisie vide : NULL), sauf la catégorie.
  // `figure`, `illustration` et `mode_super` ne se modifient pas sur le site (un lot de changements les pose) ; les magies, par CHAMPS_HORS_COLONNES ; le titre
  // d'un bloc est jugé par son rang (serveur/edition-objets-legendaires.mjs : requis au-delà du rang 1, refusé au rang 1)
  objet_legendaire: {
    libelle: 'Objet légendaire',
    colonnes: {
      categorie: { type: 'choix', libelle: 'Catégorie', requis: true, choix: CATEGORIES_D_OBJET_LEGENDAIRE },
      arme_origine: { type: 'ligne', libelle: 'Choix de l’arme d’origine' },
      lore_origine: { type: 'ligne', libelle: 'Origine' },
      lore_rarete: { type: 'ligne', libelle: 'Rareté' },
      lore_statut: { type: 'ligne', libelle: 'Statut' },
      mode_super_effet: { type: 'texte', libelle: 'Mode Super (effet)' },
      mode_super_apparence: { type: 'texte', libelle: 'Mode Super (apparence)' },
    },
  },
  objet_legendaire_bloc: {
    libelle: 'Bloc d’objet légendaire',
    colonnes: {
      titre: { type: 'ligne', libelle: 'Titre' },
      type_objet: { type: 'ligne', libelle: 'Type' },
      degats: {
        type: 'ligne', libelle: 'Dégâts', aideEnPlace: true,
        aide: 'La fiche de personnage compte « +15 », « +4 physiques », « +2 dés et +40 fixes », « +10 à une main, +15 à deux mains » et « +2 par gemme-étoile présente » ; une autre écriture s’affiche sans être comptée.',
      },
      famille_id: { type: 'choix', libelle: 'Famille d’armes', liste: 'famillesDArmes' },
      bonus: { type: 'ligne', libelle: 'Bonus' },
      solidite: { type: 'ligne', libelle: 'Solidité' },
      competence: { type: 'choix', libelle: 'Compétence', choix: COMPETENCES_D_OBJET_LEGENDAIRE },
      magie_requise: { type: 'ligne', libelle: 'Magie requise' },
      element: { type: 'ligne', libelle: 'Tape dans l’élément' },
      alignement: { type: 'ligne', libelle: 'Alignement obligatoire' },
      prise: { type: 'ligne', libelle: 'Prise' },
      bouclier: { type: 'ligne', libelle: 'Bouclier' },
      poids: { type: 'ligne', libelle: 'Poids' },
      texte: { type: 'texte', libelle: 'Effets' },
    },
  },
  mode_super_objet: {
    libelle: 'Objet du Mode Super',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  invocation_bloc: {
    libelle: 'Bloc d’invocation',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  invocation_capacite_commune: {
    libelle: 'Capacité commune d’invocation',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  creature_attaque: {
    libelle: 'Attaque de créature invoquée',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  creature_capacite: {
    libelle: 'Capacité de créature invoquée',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  arme_type: {
    libelle: 'Type d’arme',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  // l'effet d'un niveau (R367 : « Effet » du tableau des bâtons de la page Ceinture) se modifie ; le service suit la case de la page « Bâton magique »
  // (section « Bonus passifs », serveur/edition-composants.mjs) ; ni création ni suppression
  baton_magique: {
    libelle: 'Bâton magique',
    colonnes: {
      bonus_brut: { type: 'texte', libelle: 'Effet', requis: true },
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  affinite: {
    libelle: 'Affinité',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  recette: {
    libelle: 'Recette',
    colonnes: {
      remarque: { type: 'texte', libelle: 'Remarque' },
    },
  },
  monstre_regle: {
    libelle: 'Règle du bestiaire',
    colonnes: {
      texte: { type: 'texte', libelle: 'Texte', requis: true },
    },
  },
  // Chronologie (migration 0043, demande du propriétaire : « que la page puisse être modifiée […] supprimer une page, ou en créer une nouvelle, lui attribuant
  // une date ») : la date (époque, année, année de fin), le titre, la portée et le lieu d'un Impact (serveur/edition-chronologie.mjs) ; les blocs de
  // description (« Description » : le texte, « Lien » : la page du wiki) ; les catégories d'un événement ont leur opération (`categories`)
  evenement: {
    libelle: 'Événement',
    colonnes: {
      titre: { type: 'ligne', libelle: 'Titre', requis: true },
      epoque: { type: 'choix', libelle: 'Date : époque', requis: true, choix: EPOQUES_SAISIE },
      annee: { type: 'entier', libelle: 'Année (événement daté)' },
      annee_fin: { type: 'entier', libelle: 'Année de fin (intervalle « An X à Y »)' },
      portee: { type: 'choix', libelle: 'Impact (liste du Codex)', choix: PORTEES_SAISIE },
      lieu: { type: 'ligne', libelle: 'Lieu de l’Impact' },
    },
  },
  evenement_extrait: {
    libelle: 'Description',
    colonnes: {
      texte: { type: 'markdown', libelle: 'Description', requis: true },
      // l'identifiant d'une page du wiki (liste de GET /api/edition/pages/), contrôlé par le service ; vide : aucun lien
      page_id: { type: 'ligne', libelle: 'Lien' },
    },
  },
  // les catégories de la chronologie (bouton « Catégories » en mode modification ; demande du propriétaire : « créer, modifier et supprimer une
  // catégorie ») : renommer une catégorie change son écriture partout (son id, et donc /chronologie/?filtre=<id>, reste) ; deux catégories ne s'écrivent
  // jamais de la même façon
  categorie_chronologie: {
    libelle: 'Catégorie',
    colonnes: { libelle: { type: 'ligne', libelle: 'Catégorie', requis: true } },
  },
  // le vocabulaire des mots-clés, le glossaire (page Glossaire /regles/glossaire/ en mode modification ; migration 0056) : renommer un mot-clé garde
  // son id ; sa clé, recalculée (décision R232 (2) : lib/mots-cles-cles.mjs), est réécrite dans chaque balise qui la cite, et l'ancienne est gardée
  // (mot_cle_ancienne_cle : serveur/edition-mots-cles.mjs) ; le texte écrit d'une balise ne change pas (« {{clé|texte}} » dans un texte de case), une
  // balise sans texte d'un texte mis en forme (« {{clé}} ») montre le nouveau libellé ; un libellé n'est plus unique (migration
  // 0113) : un homonyme sans catégorie propre face à chacun des autres, ou dont la clé serait prise, est refusé (409) ; tous les champs d'un mot-clé
  // non verrouillé se modifient, libellé compris (décision R195 : le site reconnaît les siens à leur id, lib/mots-cles.mjs#MOTS_CLES_PROTEGES) ; un
  // mot-clé verrouillé (`verrou` = 1, migration 0110, décisions R218, R219 : ceux à adresse, des monnaies et dont le site se sert) n'en modifie aucun
  // (serveur/edition.mjs#raisonDuGel : 409), ni ses synonymes (R233 (6) : opération `synonymes_mot_cle`) ; ses catégories, si (R232 (11) : opération
  // `categories_mot_cle`) ; `verrou`, `cle` et `monnaie_id` ne sont pas ici : aucune route ne les écrit (R218 (4) ; la clé est calculée) ; une
  // définition vidée : NULL (pas encore décrit) ; l'adresse et la couleur (migration 0098 : les liens devenus des mots-clés) : vidées, NULL ; une
  // adresse interne qui mène à une page du site, une couleur écrite ou de la palette (serveur/edition.mjs#refuserLeLien, #refuserLaCouleur : 400) ;
  // l'icône (migration 0116, décision R235) : une icône de la liste du site (lib/icones.mjs#ICONES, la liste « icones » de GET /api/edition/listes/ ;
  // serveur/edition.mjs#refuserLIcone : 400, `champ: 'icone'`), vidée NULL ; couverte par le verrou (R235 (5))
  mot_cle: {
    libelle: 'Mot-clé',
    colonnes: {
      libelle: { type: 'ligne', libelle: 'Mot-clé', requis: true },
      description: { type: 'texte', libelle: 'Définition' },
      url: { type: 'adresse', libelle: 'Lien' },
      couleur: { type: 'couleur', libelle: 'Couleur' },
      icone: { type: 'choix', libelle: 'Icône', liste: 'icones' },
    },
  },
  // le repère d'un mot-clé qui n'a ni page ni sort (migrations 0135 et 0136, docs/chantier-retrait-des-colonnes.md §2) : son nom, son adresse, sa
  // définition (un texte simple, comme l'était mot_cle.description), sa couleur et son icône. Les champs de `mot_cle` ci-dessus restent ses champs
  // LOGIQUES : le service les lit et les écrit sur l'élément du mot-clé (sa page, sinon son sort, sinon ce repère : serveur/edition-mots-cles.mjs
  // #ecrireSurLElement) ; une écriture directe du repère suit les mêmes refus (serveur/edition.mjs#REPERE)
  repere: {
    libelle: 'Repère de mot-clé',
    colonnes: {
      nom: { type: 'ligne', libelle: 'Mot-clé', requis: true },
      definition: { type: 'texte', libelle: 'Définition' },
      adresse: { type: 'adresse', libelle: 'Lien' },
      couleur: { type: 'couleur', libelle: 'Couleur' },
      icone: { type: 'choix', libelle: 'Icône', liste: 'icones' },
    },
  },
  // les catégories des mots-clés (migration 0113, décision R232 (5) : « sur le site de dev, une catégorie s'ajoute, se renomme, et se supprime si elle
  // est vide ») : un libellé unique (deux catégories ne s'écrivent pas de la même façon : libelle_cle) ; renommée, elle recalcule la clé des
  // mots-clés homonymes qui la portent (serveur/edition-mots-cles.mjs)
  categorie_mot_cle: {
    libelle: 'Catégorie de mot-clé',
    colonnes: { libelle: { type: 'ligne', libelle: 'Catégorie', requis: true } },
  },
  // Panneaux de règles (migration 0056 ; demande du propriétaire, 2026-10-16 : « Il faudrait que ce champ texte soit modifiable sur son titre, et son
  // contenu. Son contenu peut d'ailleurs inclure des tuiles génériques (toujours insérables / modifiables en mode édition) ») : le titre d'un panneau
  // (son `<summary>`) ; le texte d'un bloc (Markdown sûr, modifié en place comme le guide), le titre d'une tuile (refusé sur un bloc de texte) et sa place
  // (`ordre` : « ↑ », « ↓ » ; jamais unique, à égalité le rang départage) : serveur/edition-panneaux.mjs
  panneau_regles: {
    libelle: 'Panneau de règles',
    colonnes: { titre: { type: 'ligne', libelle: 'Titre', requis: true } },
  },
  panneau_regles_bloc: {
    libelle: 'Bloc de règles',
    colonnes: {
      titre: { type: 'ligne', libelle: 'Titre de la tuile' },
      texte: { type: 'markdown', libelle: 'Texte', requis: true },
      ordre: { type: 'entier', libelle: 'Place (ordre de lecture)', requis: true, min: 1 },
    },
  },
  // Annonces placées par le site (migration 0068 ; demande du propriétaire du 2026-10-18 : l'encart « Notre prochaine rencontre IRL », sur l'accueil,
  // titre fixe, annonce modifiable sur le site de dev) : son texte (Markdown sûr, modifié en place comme le guide : src/scripts/edition/annonces.mjs ;
  // serveur/edition.mjs#ANNONCE) ; vidé : NULL, le texte d'attente s'affiche ; ni création ni suppression
  annonce: {
    libelle: 'Annonce',
    colonnes: { texte: { type: 'markdown', libelle: 'Annonce' } },
  },
  // Pages du guide et du Codex (texteDePageModifiable) : titre et texte (Markdown réécrit par l'éditeur visuel, lib/markdown-edition.mjs) ; le service
  // refuse toute autre page (celles des races, magies, classes et métiers suivent leurs tables)
  page: {
    libelle: 'Page',
    colonnes: {
      titre: { type: 'ligne', libelle: 'Titre', requis: true },
      corps_md: { type: 'markdown', libelle: 'Texte', requis: true },
      // le résumé d'une page du guide (sommaires, recherche ; demandé à la création d'une page des Règles) : pas celui d'une page du Codex (sa première
      // phrase, tirée du document) ni d'une page typée (refait depuis ses tables) : serveur/edition.mjs#PAGE le refuse
      resume: { type: 'ligne', libelle: 'Résumé', requis: true },
      // la définition, la couleur et l'icône du mot-clé que la page désigne (migration 0136, docs/chantier-retrait-des-colonnes.md §3) : toute page qui a
      // un mot-clé, pas seulement le guide et le Codex ; aucune route ne les écrit, ils se corrigent par un lot (serveur/edition.mjs#PAGE)
      definition: { type: 'texte', libelle: 'Définition' },
      couleur: { type: 'couleur', libelle: 'Couleur' },
      icone: { type: 'choix', libelle: 'Icône', liste: 'icones' },
    },
  },
  // Les onglets eux-mêmes (regles_onglet) : le TITRE (R319 (5), réponse « Ouvrir le titre, adresses renommées » du 2026-11-27), l'ORDRE et la PAGE
  // D'OUVERTURE (R385, qui remplace « Non, fixe » de R184 et R319 (5) : serveur/edition-plan.mjs#domainesDuPlan `onglet`, contrôlés à la fin de l'écriture
  // par verifierLesOnglets) ; l'identifiant ne change jamais. Un onglet se crée (ENTITES.onglet_des_regles), il ne se supprime pas (hors l'annulation du lot qui l'a créé). L'adresse d'un onglet
  // (`regles/<id>/`) ne suit pas son titre dans ce lot (un lot à part).
  regles_onglet: {
    libelle: 'Onglet des Règles',
    colonnes: {
      titre: { type: 'ligne', libelle: 'Titre', requis: true },
      ordre: { type: 'entier', libelle: 'Place parmi les onglets', requis: true, min: 1 },
      ouverture_page_id: { type: 'ligne', libelle: 'Page d’ouverture', requis: true },
    },
  },
  // Le menu latéral d'un onglet des Règles (migration 0091, R184, R185 ; lot de l'édition des menus, demandes du propriétaire « changer l'ordre des menu
  // latéraux (par un glisser déposer) », « Oui, par une liste ») : l'onglet d'une page (une liste « Onglet » : la page passe en fin du menu de l'autre
  // onglet ; refusé pour une page d'ouverture d'onglet, un lien ou une entrée « bientôt ») et sa place (`rang`, jamais unique : à égalité, l'id) ; l'ordre
  // d'un menu se donne d'un bloc par l'opération `ordonner` ; une entrée naît et part avec sa page (ENTITES.page_des_regles) ; serveur/edition-plan.mjs.
  regles_onglet_entree: {
    libelle: 'Entrée du menu d’un onglet des Règles',
    colonnes: {
      onglet_id: { type: 'choix', libelle: 'Onglet', requis: true, liste: 'onglets' },
      rang: { type: 'entier', libelle: 'Place dans le menu', requis: true, min: 1 },
    },
  },
};

/**
 * Une page dont le titre et le texte se modifient (lignes `page` de TABLES) : une page du guide, ou une page du Codex (demande du propriétaire :
 * « Exactement comme pour les pages des règles les pages du codex doivent pouvoir être modifiées aussi ») = type `lore`, y compris la description des
 * relations entre les peuples, tirée du classeur des races (R369 : elle se modifie comme une page du Codex). La frontière est le type : plus la
 * provenance `page.source_ref` ni la première source (les anciens appels passent encore un second argument, ignoré). Les autres pages suivent leurs tables.
 */
export const texteDePageModifiable = (type) => type === 'guide' || type === 'lore';

/**
 * Entités qu'une page peut créer ou supprimer (`suppression`), avec les champs demandés à la création (`champs`, même format que les colonnes de
 * TABLES ; ce qui n'est pas demandé prend sa valeur « vide » ou une valeur de départ visible, « À compléter. ») ; `nouveau` : le titre du formulaire
 * et des messages (« Nouvelle spécialité »), par défaut « Nouveau <libellé> ».
 */
const champsDe = (table, colonnes) => Object.fromEntries(colonnes.map((c) => [c, TABLES[table].colonnes[c]]));
/**
 * La magie que vise un don « Variable » (décision R181 : la magie innée du personnage, ou sa magie acquise pour « Secondaire » ; table capacite_variable,
 * CHECK magie IN ('innee', 'acquise')), demandée à la création d'un don de type « Variable » (réponse du propriétaire : « Demander la magie ») ; les
 * libellés sont ceux des fiches de règles (« Magie innée », « Magie acquise »). Le service l'exige pour un don « Variable » et la refuse pour un autre
 * type (serveur/edition.mjs#magieDuDonVariable). Aussi quand le type d'un don existant change (réponse du propriétaire : « Demander ou retirer », R192) :
 * CHAMPS_HORS_COLONNES.capacite.magie.
 */
export const MAGIES_D_UN_DON_VARIABLE = Object.freeze([
  Object.freeze({ valeur: 'innee', libelle: 'Magie innée' }),
  Object.freeze({ valeur: 'acquise', libelle: 'Magie acquise' }),
]);
const CHAMP_DE_LA_MAGIE_D_UN_DON_VARIABLE = Object.freeze({
  type: 'choix', libelle: 'Magie liée (don « Variable »)', choix: MAGIES_D_UN_DON_VARIABLE,
  aide: 'Seulement pour un don de type « Variable », et alors obligatoire à sa création ou quand son type y passe : la liste de ses dons est celle de cette magie du personnage (R181).',
});
/**
 * Les champs du modèle qui ne sont plus des colonnes de leur table : la vue les rend d'après des lignes typées, le service les découpe vers elles (0168, R366 :
 * `classe.maitrise_arme`, `maitrise_armure`, `inventaire_depart`, lus sur `v_classe_depart`). Ni stockés ni journalisés sur la ligne ; les lignes typées le sont.
 */
export const COLONNES_VIRTUELLES = Object.freeze({
  classe: Object.freeze(['maitrise_arme', 'maitrise_armure', 'inventaire_depart']),
  // 0170 (R377) : le type et l'alignement d'une espèce sont des clés vers leurs vocabulaires ; le champ garde l'écriture d'origine (serveur/edition-bestiaire.mjs#MONSTRE_ESPECE)
  monstre_espece: Object.freeze(['type_brut', 'alignement_brut']),
  // 0176 (R366) : le type et l'affinité écrits d'un ingrédient se lisent sur v_ingredient_alchimie ; la saisie écrit type, majeur et affinite_id (serveur/edition-composants.mjs)
  ingredient_alchimie: Object.freeze(['type_brut', 'affinite_brut']),
});

/** Les magies (écus) d'un objet légendaire : zéro, une ou plusieurs (liste `magiesDesEcus` de GET /api/edition/listes/). */
const CHAMP_DES_MAGIES_D_UN_OBJET = Object.freeze({ type: 'categories', libelle: 'Magies (écus)', liste: 'magiesDesEcus' });

/**
 * Les clés qu'une opération « modifier » accepte dans ses `valeurs` en plus des colonnes de TABLES : elles ne s'écrivent pas dans la ligne, le domaine du
 * service les lit (serveur/edition.mjs#modifier). `capacite.magie` : la magie que vise un don dont le type passe à « Variable » (décision R181 ; réponse
 * du propriétaire « Demander ou retirer », R192 : « Passer à « Variable » demande la magie (innée ou acquise) ; quitter « Variable » retire le lien à la
 * magie. ») ; serveur/edition.mjs#suivreLaMagieDuDon. L'API /api/v1/ les accepte au PATCH de la ressource de la table.
 */
export const CHAMPS_HORS_COLONNES = Object.freeze({
  capacite: Object.freeze({ magie: CHAMP_DE_LA_MAGIE_D_UN_DON_VARIABLE }),
  // les magies (écus) d'un objet légendaire : les lignes d'objet_legendaire_magie, dans l'ordre donné ; liste vide : aucune
  objet_legendaire: Object.freeze({ magies: CHAMP_DES_MAGIES_D_UN_OBJET }),
});
/** Nature d'une race (demande du propriétaire : une race hybride peut être créée avant sa classe raciale ; lib/race-kinds.mjs). */
const NATURES_DE_RACE = [
  { valeur: 'pure', libelle: 'Race pure' },
  { valeur: 'hybride', libelle: 'Race hybride (elle aura sa classe raciale)' },
];
/** L'écriture d'origine du mot-clé d'une race hybride créée depuis le site (créé avec la première, sous l'id lib/race-kinds.mjs#TAG_RACE_HYBRIDE, par lequel il la range parmi les hybrides tant qu'elle n'a pas sa classe raciale ; son libellé se modifie : décision R195). */
export const MOT_CLE_RACE_HYBRIDE = 'race hybride';

/**
 * Les tables figées sur le site de dev : table → la raison, telle que le refus du service la dit (409 : serveur/edition.mjs#raisonDuGel, création,
 * modification de toute colonne, suppression ; l'API v1 comprise). Les monnaies (décision R219 (3) : « Ni création, ni modification, ni suppression dans
 * l'onglet Monnaie »). Leur entrée de TABLES et d'ENTITES reste, pour le rejeu du journal, qui ne les contrôle pas (R220 (1) : un lot ancien qui
 * écrivait l'onglet passe ; le renommage, lui, reste en conflit, R193, serveur/edition.mjs#COLONNES_FIGEES). L'onglet n'en offre aucun contrôle en mode
 * modification.
 */
export const TABLES_FIGEES = Object.freeze({
  monnaie: 'l’onglet Monnaie est figé, ni création, ni modification, ni suppression depuis le site (décision R219)',
});

export const ENTITES = {
  metier: {
    table: 'metier',
    libelle: 'métier',
    champs: champsDe('metier', ['nom', 'description', 'bonus_brut', 'artisanat_texte', 'test_carac_1_id', 'test_carac_2_id', 'equipement_brut', 'avantage_brut']),
    suppression: true,
  },
  race: {
    table: 'race',
    libelle: 'race',
    nouveau: 'Nouvelle race',
    champs: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      nature: { type: 'choix', libelle: 'Nature', requis: true, choix: NATURES_DE_RACE },
      presentation: { type: 'texte', libelle: 'Présentation (une phrase)' },
    },
  },
  // une classe parmi les catégories du Sommaire ; une classe raciale (« Classe Hybride Animal ») porte le nom de sa race, une race hybride qui n'en a pas
  classe: {
    table: 'classe',
    libelle: 'classe',
    nouveau: 'Nouvelle classe',
    champs: {
      categorie_id: { type: 'choix', libelle: 'Catégorie', requis: true, liste: 'categories' },
      nom: { type: 'ligne', libelle: 'Nom (une classe raciale prend celui de sa race)' },
      race_id: { type: 'choix', libelle: 'Race hybride (classe raciale seulement)', liste: 'racesSansClasse' },
      sante_depart: { type: 'entier', libelle: 'Santé de départ', min: 0 },
      chakra_depart: { type: 'entier', libelle: 'Chakra de départ', min: 0 },
      barriere_depart: { type: 'entier', libelle: 'Barrière de départ', min: 0 },
    },
  },
  // un peuple de la matrice « Relation entre les races » (une race sans peuple n'a pas de relations : Anansi, Farfadet, Goleois)
  peuple: {
    table: 'peuple',
    libelle: 'peuple',
    champs: {
      nom: { type: 'ligne', libelle: 'Nom du peuple', requis: true },
      race_id: { type: 'ligne', libelle: 'Race', requis: true },
    },
  },
  // Bestiaire : une espèce (une ligne du tableau tant qu'elle n'a pas de carte), une carte de monstre dans une espèce, créée avec les rubriques vides de
  // la disposition la plus courante du doc (lib/monstre-champs.mjs#GABARIT_DE_CARTE). Identifiants tirés du nom une fois, puis figés et jamais
  // réutilisés ; une espèce ne se supprime qu'une fois ses cartes supprimées. Aucune fiche de personnage ne cite un monstre (pas de R42).
  monstre_espece: {
    table: 'monstre_espece',
    libelle: 'espèce',
    nouveau: 'Nouvelle espèce',
    suppression: true,
    // son groupe (décision R64 : un nouvel Ottar rejoint « Ottar ») : seulement à la création, l'appartenance ne se modifie pas ensuite
    champs: { ...champsDe('monstre_espece', ['nom', 'ep_brut', 'type_brut', 'alignement_brut', 'description', 'lieu_brut']), groupe_id: { type: 'choix', libelle: 'Rangée sous l’espèce (groupe, facultatif)', liste: 'groupesDeMonstres' } },
  },
  monstre: {
    table: 'monstre',
    libelle: 'monstre',
    suppression: true,
    champs: {
      espece_id: { type: 'choix', libelle: 'Espèce', requis: true, liste: 'especesDeMonstres' },
      ...champsDe('monstre', ['nom', 'categorie']),
    },
  },
  // une capacité de monstre commune (décision R66) : identifiant tiré du nom une fois, puis figé et jamais réutilisé ; supprimée seulement quand plus
  // aucune carte ne l'a
  monstre_capacite_commune: {
    table: 'monstre_capacite_commune',
    libelle: 'capacité de monstre',
    nouveau: 'Nouvelle capacité de monstre',
    suppression: true,
    champs: champsDe('monstre_capacite_commune', ['nom', 'description']),
  },
  // une capacité placée sur une carte, à la fin de ses capacités : une capacité commune existante, ou celle créée plus haut dans le lot (« @i »)
  monstre_capacite: {
    table: 'monstre_capacite',
    libelle: 'capacité de la carte',
    nouveau: 'Ajouter une capacité',
    suppression: true,
    champs: {
      monstre_id: { type: 'ligne', libelle: 'Monstre', requis: true },
      capacite_commune_id: { type: 'ligne', libelle: 'Capacité (identifiant, ou « @i » : créée plus haut dans le lot)', requis: true },
      ...champsDe('monstre_capacite', ['prefixe', 'sorts']),
    },
  },
  // un objet légendaire (demande du propriétaire, 2027-01-01) : sa page du Codex (lore « À compléter. »), son mot-clé, l'objet, ses magies et le bloc de rang 1 ;
  // tout est facultatif sauf le nom et la catégorie (« arme » d'office). Supprimé avec sa page (R424 : les fiches qui l'ont le perdent, note datée)
  objet_legendaire: {
    table: 'objet_legendaire',
    libelle: 'objet légendaire',
    nouveau: 'Nouvel objet légendaire',
    suppression: true,
    champs: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      categorie: {
        type: 'choix', libelle: 'Catégorie', requis: true, defaut: 'arme', choix: CATEGORIES_D_OBJET_LEGENDAIRE,
        aide: 'Pour qu’une arme soit proposée sur la fiche de personnage, il lui faut une famille d’armes et des dégâts.',
      },
      magies: CHAMP_DES_MAGIES_D_UN_OBJET,
      ...champsDe('objet_legendaire_bloc', ['type_objet', 'famille_id', 'degats', 'prise', 'competence', 'solidite', 'element', 'magie_requise', 'alignement', 'texte']),
    },
  },
  // une forme, une phase ou une liste d'un objet : bloc de rang suivant, sous son titre ; supprimé au-delà du rang 1 (le rang 1 est l'objet lui-même)
  objet_legendaire_bloc: {
    table: 'objet_legendaire_bloc',
    libelle: 'forme',
    nouveau: 'Nouvelle forme',
    suppression: true,
    champs: {
      page_id: { type: 'ligne', libelle: 'Objet légendaire (page)', requis: true },
      titre: { type: 'ligne', libelle: 'Titre', requis: true },
    },
  },
  // une arme dans une famille de la page des armes (demande du propriétaire : « Fais donc la possibilité de créer / supprimer des armes ») ; supprimée,
  // elle est retirée des fiches de personnage qui l'ont, avec une note datée (décision R52, comme R42)
  arme: {
    table: 'arme',
    libelle: 'arme',
    nouveau: 'Nouvelle arme',
    suppression: true,
    champs: {
      // une famille de la page, ou « @i » : celle créée par l'opération i du même lot (décision R159)
      famille_id: { type: 'choix', libelle: 'Famille (le tableau où l’arme s’ajoute)', requis: true, liste: 'famillesDArmes' },
      ...champsDe('arme', ['nom', 'mains', 'competence_brut', 'type_id', 'cout_brut', 'effet', 'description', 'depart_possible', 'remarque']),
      // facultative à la création (absente : non), décision R517
      de_monstre: { type: 'choix', libelle: 'Arme de monstre', choix: OUI_NON },
    },
  },
  // une famille d'armes (un onglet de la page des armes, décision R159) : nom, dé, catégorie (contact ou distance, jamais changée ensuite) et en-tête de
  // coût ; identifiant tiré du nom une fois, puis figé ; à la fin des familles, maîtrisable, son nom de lecture celui de sa création (migration 0077),
  // sans arme élémentaire (R401 : les 42 armes élémentaires sont issues d'armes de base du catalogue).
  // Pas de suppression (les fiches et les sources de maîtrise la citeraient).
  arme_famille: {
    table: 'arme_famille',
    libelle: 'famille d’armes',
    nouveau: 'Nouvelle famille d’armes',
    champs: {
      ...champsDe('arme_famille', ['nom', 'de_brut']),
      categorie: { type: 'choix', libelle: 'Catégorie (ne change plus ensuite)', requis: true, choix: CATEGORIES_DE_FAMILLE },
      ...champsDe('arme_famille', ['cout_libelle']),
    },
  },
  // Composants : un composant dans un tableau de la page (les matériaux, ou un tableau de l'onglet « Équipement inventaire »), une gemme ou un bois liés à
  // une magie qui n'en a pas, un ingrédient d'alchimie, une monnaie ; supprimés seulement s'ils ne sont cités par aucune autre règle (le service le dit : armure, recette, accessoire…), un
  // objet d'une fiche de personnage restant dans la fiche sous son nom (serveur/fiches-retraits.mjs#OBJETS_AU_CATALOGUE)
  composant: {
    table: 'ressource',
    libelle: 'composant',
    suppression: true,
    champs: {
      tableau: { type: 'choix', libelle: 'Tableau (où le composant s’ajoute)', requis: true, choix: TABLEAUX_DE_COMPOSANTS },
      ...champsDe('ressource', ['nom', 'prix_brut', 'description']),
    },
  },
  // un matériau (décision R62) : son type et sa ressource ; il n'a pas de fiche d'armure, de bouclier ni d'arme (rien n'en est déduit)
  materiau: {
    table: 'materiau',
    libelle: 'matériau',
    suppression: true,
    champs: {
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      type: { type: 'choix', libelle: 'Type (d’après l’armure)', requis: true, choix: TYPES_DE_MATERIAU },
      ...champsDe('ressource', ['prix_brut', 'description']),
    },
  },
  gemme: {
    table: 'gemme',
    libelle: 'gemme',
    nouveau: 'Nouvelle gemme',
    suppression: true,
    champs: {
      magie_id: { type: 'choix', libelle: 'Magie (une gemme par magie)', requis: true, liste: 'magiesSansGemme' },
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      description: { type: 'texte', libelle: 'Description' },
      ...champsDe('gemme', ['prix_commune_brut', 'prix_raffinee_brut', 'prix_parfaite_brut', 'quart_commune_brut', 'quart_raffinee_brut', 'quart_parfaite_brut']),
    },
  },
  // un ingrédient d'alchimie dans le tableau de sa catégorie (un fruit va dans le tableau des fruits par son type)
  ingredient: {
    table: 'ingredient_alchimie',
    libelle: 'ingrédient',
    nouveau: 'Nouvel ingrédient',
    suppression: true,
    champs: {
      categorie: { type: 'choix', libelle: 'Catégorie', requis: true, choix: CATEGORIES_D_INGREDIENTS },
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      ...champsDe('ingredient_alchimie', ['type_brut', 'affinite_brut']),
    },
  },
  // un bois de bâton magique, lié à une magie qui n'en a pas (« un par magie »)
  bois: {
    table: 'bois',
    libelle: 'bois',
    suppression: true,
    champs: {
      magie_id: { type: 'choix', libelle: 'Magie (un bois par magie)', requis: true, liste: 'magiesSansBois' },
      ...champsDe('ressource', ['nom', 'prix_brut', 'description']),
    },
  },
  monnaie: {
    table: 'monnaie',
    libelle: 'monnaie',
    nouveau: 'Nouvelle monnaie',
    // ni création ni suppression depuis le site : l'onglet est figé (décision R219 (3), TABLES_FIGEES : 409) ; l'entité reste pour le rejeu du
    // journal (R220 (1)) et pour que l'API v1 réponde 409 avec la raison (POST, DELETE de /api/v1/monnaies/)
    suppression: true,
    champs: {
      // le nom se donne ici une fois pour toutes (« Figer les noms », R193 : il n'est plus dans TABLES.monnaie)
      nom: { type: 'ligne', libelle: 'Nom', requis: true },
      ...champsDe('monnaie', ['abreviation']),
      valeur_rf: { type: 'entier', libelle: 'Valeur en RF', requis: true, min: 2 },
    },
  },
  // une spécialité d'une classe (D11) : créée avec son don de spécialité du niveau 10 (sans lui elle n'aurait ni colonne ni bannière) ; supprimée avec tous
  // ses dons. `classe_id` est donné par le bouton de la page, contrôlé par le service.
  specialite: {
    table: 'specialite',
    libelle: 'spécialité',
    nouveau: 'Nouvelle spécialité',
    suppression: true,
    champs: {
      classe_id: { type: 'ligne', libelle: 'Classe', requis: true },
      nom: { type: 'ligne', libelle: 'Nom de la spécialité', requis: true },
      description: { type: 'texte', libelle: 'Description' },
      don_nom: { type: 'ligne', libelle: 'Nom du don de spécialité (niveau 10)', requis: true },
      don_type: { type: 'choix', libelle: 'Type du don de spécialité', requis: true, choix: TYPES_DE_DON_SAISIE },
      don_magie: CHAMP_DE_LA_MAGIE_D_UN_DON_VARIABLE,
      don_precision: { type: 'ligne', libelle: 'Précision du type (« 2 fois/combat »)' },
      don_effet: { type: 'texte', libelle: 'Effet du don de spécialité', aide: 's’il dit « considérer comme classe magique », la spécialité donne +4 AM (R7)' },
    },
  },
  // un événement de la chronologie (demandes du propriétaire : « Chaque entrée […] a donc les éléments suivants : 1) Date 2) Titre 3) Description 4) Lien »,
  // et ses catégories : « On peut choisir plusieurs catégories pour chaque entrée ») : créé avec un bloc de description ; supprimé avec ses blocs et ses
  // catégories. Identifiant (son adresse /chronologie/<id>/) tiré une fois du titre, figé, jamais réutilisé.
  evenement: {
    table: 'evenement',
    libelle: 'événement',
    nouveau: 'Nouvel événement',
    suppression: true,
    champs: {
      ...champsDe('evenement', ['epoque', 'annee', 'annee_fin', 'titre']),
      description: { type: 'markdown', libelle: 'Description', requis: true },
      lien: { type: 'ligne', libelle: 'Lien (une page du wiki)' },
      categories: { type: 'categories', libelle: 'Catégories' },
    },
  },
  // un bloc de description de plus dans un événement (texte et lien) ; le dernier bloc d'un événement ne se supprime pas
  evenement_extrait: {
    table: 'evenement_extrait',
    libelle: 'bloc de description',
    nouveau: 'Nouveau bloc de description',
    suppression: true,
    champs: {
      evenement_id: { type: 'ligne', libelle: 'Événement', requis: true },
      texte: { type: 'markdown', libelle: 'Description', requis: true },
      lien: { type: 'ligne', libelle: 'Lien (une page du wiki)' },
    },
  },
  // une catégorie de la chronologie ; supprimée, elle est retirée de tous les événements qui la portent
  categorie_chronologie: {
    table: 'categorie_chronologie',
    libelle: 'catégorie',
    nouveau: 'Nouvelle catégorie',
    suppression: true,
    champs: { libelle: { type: 'ligne', libelle: 'Catégorie', requis: true } },
  },
  // un mot-clé du glossaire (page Glossaire /regles/glossaire/), son libellé, sa définition, ses catégories (migration 0113 : un homonyme en a qui le
  // distinguent, décision R232 (9)) et ses synonymes (migration 0115, R233) ; son id est le suivant (jamais réutilisé) et sa clé calculée
  // (serveur/edition-mots-cles.mjs) ; il ne se supprime que si rien ne le
  // mentionne (décision R196 : serveur/edition-chronologie.mjs#MOT_CLE, lib/mentions-des-mots-cles.mjs), sauf suppression forcée (`forcer: true` de
  // l'opération, décision R223 : ses balises remplacées par leur texte affiché), et s'il n'est pas verrouillé (décisions R218, R219, forçage compris) ;
  // son adresse, sa couleur (migration 0098) et son icône (migration 0116, R235), écrites seulement si elles sont données ; créé non verrouillé, même avec une adresse (R219 (5) : `verrou`
  // n'est pas un champ, serveur/edition.mjs#creerMotCle), sauf `race-hybride` créé par le service avec la première race hybride (R220 (2))
  mot_cle: {
    table: 'mot_cle',
    libelle: 'mot-clé',
    nouveau: 'Nouveau mot-clé',
    suppression: true,
    champs: {
      libelle: { type: 'ligne', libelle: 'Mot-clé', requis: true },
      description: { type: 'texte', libelle: 'Définition' },
      url: { type: 'adresse', libelle: 'Lien' },
      couleur: { type: 'couleur', libelle: 'Couleur' },
      icone: { type: 'choix', libelle: 'Icône', liste: 'icones' },
      categories: { type: 'ids', libelle: 'Catégories' },
      synonymes: { type: 'ecritures', libelle: 'Synonymes' },
    },
  },
  // une catégorie des mots-clés (décision R232 (5)) : elle ne se supprime que vide (aucun mot-clé ne la porte : 409 sinon)
  categorie_mot_cle: {
    table: 'categorie_mot_cle',
    libelle: 'catégorie de mot-clé',
    nouveau: 'Nouvelle catégorie de mot-clé',
    suppression: true,
    champs: { libelle: { type: 'ligne', libelle: 'Catégorie', requis: true } },
  },
  // un bloc d'un panneau de règles (« + Texte », « + Tuile » sous un bloc, en mode modification) : inséré après le bloc de rang `apres` (les blocs suivants
  // décalés d'une place), sinon à la fin ; un titre seulement sur une tuile ; rang tiré une fois (le plus grand + 1, journal et historique compris), jamais
  // redonné ; le dernier bloc d'un panneau ne se supprime pas
  panneau_regles_bloc: {
    table: 'panneau_regles_bloc',
    libelle: 'bloc de règles',
    nouveau: 'Nouveau bloc de règles',
    suppression: true,
    champs: {
      panneau_id: { type: 'ligne', libelle: 'Panneau', requis: true },
      tuile: { type: 'choix', libelle: 'Genre (vide : du texte)', choix: GENRES_DE_BLOC },
      titre: { type: 'ligne', libelle: 'Titre (une tuile seulement)' },
      texte: { type: 'markdown', libelle: 'Texte', requis: true },
      apres: { type: 'entier', libelle: 'Après le bloc de rang (vide : à la fin)', min: 1 },
    },
  },
  // une page des Règles (lot de l'édition des menus et des pages, réponses du propriétaire « Pages des Règles », « Titre, onglet, résumé ») : titre, onglet
  // et résumé obligatoires, le texte (« À compléter. ») s'écrit ensuite en place ; adresse tirée du titre (normalize) puis figée, /regles/<slug>/ ; en
  // fin du menu de l'onglet, ou à la place d'une entrée « bientôt » qu'elle remplit (`bientot` : son id ; titre = son libellé, onglet = le sien) ;
  // supprimée seulement si rien ne la protège (lib/pages-protegees.mjs) ni ne la cite (lib/citations-db.mjs) : serveur/edition-plan.mjs
  page_des_regles: {
    table: 'page',
    libelle: 'page des Règles',
    nouveau: 'Nouvelle page des Règles',
    suppression: true,
    champs: {
      titre: { type: 'ligne', libelle: 'Titre', requis: true },
      onglet_id: { type: 'choix', libelle: 'Onglet', requis: true, liste: 'onglets' },
      resume: { type: 'ligne', libelle: 'Résumé', requis: true },
      bientot: { type: 'ligne', libelle: 'Entrée « bientôt » remplie (vide : en fin de menu)' },
    },
  },
  // un onglet des Règles (R385 : la demande du propriétaire du 2026-12-14, « Le parcours du joueur ») : l'identifiant, figé, se voit dans l'adresse
  // /regles/<id>/ (minuscules, chiffres, tirets ; ni un autre onglet, ni un nom réservé, ni l'adresse d'une page), le titre, la place parmi les onglets et la
  // page d'ouverture (une page des Règles, rangée dans l'onglet à la fin de l'écriture) ; pas de suppression depuis le site : serveur/edition-plan.mjs
  onglet_des_regles: {
    table: 'regles_onglet',
    libelle: 'onglet des Règles',
    nouveau: 'Nouvel onglet des Règles',
    suppression: true, // refusée depuis le site ; seule l'annulation du lot qui l'a créé le retire (serveur/edition-plan.mjs#onglet.supprimer)
    champs: {
      id: { type: 'ligne', libelle: 'Identifiant (figé, dans l’adresse)', requis: true },
      titre: { type: 'ligne', libelle: 'Titre', requis: true },
      ordre: { type: 'entier', libelle: 'Place parmi les onglets', requis: true, min: 1 },
      ouverture_page_id: { type: 'ligne', libelle: 'Page d’ouverture', requis: true },
    },
  },
  // un don de classe (« capacité », D11) : sa place vient du bouton (classe, spécialité, ou le don `avec` dont il devient une option : même ligne, même
  // niveau, même spécialité) ; sans `avec`, une nouvelle ligne à la fin de son niveau (lib/dons-edition.mjs#placeNouvelleLigne). `specialite_id` et
  // `avec` acceptent « @i » : la spécialité ou le don créé par l'opération i du même lot.
  capacite: {
    table: 'capacite',
    libelle: 'don',
    nouveau: 'Nouveau don',
    suppression: true,
    champs: {
      classe_id: { type: 'ligne', libelle: 'Classe', requis: true },
      specialite_id: { type: 'ligne', libelle: 'Spécialité (vide : hors spécialité)' },
      avec: { type: 'ligne', libelle: 'Au choix avec (vide : une nouvelle ligne)' },
      niveau: { type: 'choix', libelle: 'Niveau de classe', choix: NIVEAUX_DE_DON.map((n) => ({ valeur: String(n), libelle: `Niveau ${n}` })) },
      nom: { type: 'ligne', libelle: 'Nom du don', requis: true },
      type: { type: 'choix', libelle: 'Type', requis: true, choix: TYPES_DE_DON_SAISIE },
      magie: CHAMP_DE_LA_MAGIE_D_UN_DON_VARIABLE,
      precision: { type: 'ligne', libelle: 'Précision du type (« 2 fois/combat »)' },
      effet: { type: 'texte', libelle: 'Effet' },
    },
  },
  // un bonus chiffré d'un don (décision R502) : le don auquel il appartient, un seul des trois premiers champs, puis le bonus ; `capacite_id` accepte « @i » : le
  // don créé par l'opération i du même lot. Son numéro est donné par le service
  don_bonus: {
    table: 'don_bonus',
    libelle: 'bonus d’un don',
    nouveau: 'Nouveau bonus',
    suppression: true,
    champs: {
      capacite_id: { type: 'ligne', libelle: 'Don de classe (identifiant, ou « @i » : créé plus haut dans le lot)' },
      entree_id: { type: 'ligne', libelle: 'Entrée du tableau annexe de la classe (identifiant)' },
      race_don_id: { type: 'ligne', libelle: 'Don de race (identifiant)' },
      ...champsDe('don_bonus', ['cible', 'arme_famille_id', 'arme_genre', 'valeur', 'pas', 'niveaux', 'mesure', 'condition', 'posture_id', 'zone', 'type_degats_id']),
    },
  },
};

export class ErreurValeur extends Error {
  constructor(message) {
    super(message);
    this.name = 'ErreurValeur';
  }
}

/**
 * Valeur saisie → valeur enregistrée, d'après le type du champ ; lève ErreurValeur (message en français) si elle est refusée.
 * Texte : fins de ligne unifiées, espaces de bord retirées ; un champ vidé vaut `vide` s'il est défini, sinon NULL (absent = NULL).
 */
export function valeurDuChamp(champ, brute, nom = champ.libelle) {
  if (champ.type === 'ids') {
    const liste = Array.isArray(brute) ? brute : brute === null || brute === undefined ? [] : String(brute).split(',').map((v) => v.trim()).filter(Boolean);
    const ids = liste.map((v) => (typeof v === 'number' ? v : /^\d+$/.test(String(v).trim()) ? Number(String(v).trim()) : NaN));
    if (!ids.every((v) => Number.isInteger(v) && v >= 1)) throw new ErreurValeur(`« ${nom} » : identifiants entiers attendus`);
    if (champ.requis && !ids.length) throw new ErreurValeur(`« ${nom} » : valeur obligatoire`);
    return [...new Set(ids)].sort((a, b) => a - b);
  }
  if (champ.type === 'ecritures') {
    const liste = Array.isArray(brute) ? brute : brute === null || brute === undefined ? [] : String(brute).split(',');
    if (!liste.every((v) => typeof v === 'string')) throw new ErreurValeur(`« ${nom} » : écritures attendues`);
    const ecritures = [];
    for (const v of liste.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)) if (!ecritures.includes(v)) ecritures.push(v);
    if (champ.requis && !ecritures.length) throw new ErreurValeur(`« ${nom} » : valeur obligatoire`);
    return ecritures;
  }
  if (champ.type === 'categories') {
    const liste = Array.isArray(brute) ? brute : String(brute ?? '').split(',');
    if (!liste.every((v) => typeof v === 'string')) throw new ErreurValeur(`« ${nom} » : identifiants de catégories attendus`);
    const ids = [...new Set(liste.map((v) => v.trim()).filter(Boolean))];
    if (champ.requis && !ids.length) throw new ErreurValeur(`« ${nom} » : valeur obligatoire`);
    return ids;
  }
  if (champ.type === 'image') {
    if (brute === null || brute === undefined || brute === '') {
      if (champ.requis) throw new ErreurValeur(`« ${nom} » : valeur obligatoire`);
      return null;
    }
    const plafond = Math.min(champ.max ?? PORTRAIT_MAX, limiteDePortrait()); // R363 : le réglage de la page Paramètres, lu à chaque écriture
    if (typeof brute !== 'string' || brute.length > plafond) throw new ErreurValeur(`« ${nom} » : image trop lourde (${plafond} caractères au plus)`);
    // une image que la page écrit : un base64 complet, et un en-tête dont on lit les dimensions (le cadrage et le build en ont besoin)
    if (!estUnPortrait(brute) || !dimensionsDuPortrait(brute)) throw new ErreurValeur(`« ${nom} » : image attendue (data URL WebP, JPEG ou PNG)`);
    return brute;
  }
  if (champ.type === 'reel') {
    if (brute === null || brute === undefined || String(brute).trim() === '') {
      if (champ.requis) throw new ErreurValeur(`« ${nom} » : valeur obligatoire`);
      return null;
    }
    const n = typeof brute === 'number' ? brute : Number(String(brute).trim().replace(',', '.'));
    if (!Number.isFinite(n)) throw new ErreurValeur(`« ${nom} » : nombre attendu`);
    if (champ.min !== undefined && n < champ.min) throw new ErreurValeur(`« ${nom} » : au moins ${champ.min}`);
    if (champ.max !== undefined && n > champ.max) throw new ErreurValeur(`« ${nom} » : au plus ${champ.max}`);
    return n;
  }
  if (champ.type === 'entier') {
    if (brute === null || brute === undefined || String(brute).trim() === '') {
      if (champ.requis) throw new ErreurValeur(`« ${nom} » : valeur obligatoire`);
      return champ.vide ?? null;
    }
    const n = typeof brute === 'number' ? brute : Number(String(brute).trim().replace(/^\+/, ''));
    // au-delà de 2^53 un nombre n'est plus un entier exact : SQLite le refuserait dans une colonne INTEGER (erreur 500 au lieu d'un refus)
    if (!Number.isSafeInteger(n)) throw new ErreurValeur(`« ${nom} » : nombre entier attendu`);
    if (champ.min !== undefined && n < champ.min) throw new ErreurValeur(`« ${nom} » : au moins ${champ.min}`);
    if (champ.max !== undefined && n > champ.max) throw new ErreurValeur(`« ${nom} » : au plus ${champ.max}`);
    return n;
  }
  if (brute !== null && brute !== undefined && typeof brute !== 'string' && typeof brute !== 'number') throw new ErreurValeur(`« ${nom} » : texte attendu`);
  let texte = String(brute ?? '').replace(/\r\n?/g, '\n');
  if (['ligne', 'choix', 'adresse', 'couleur'].includes(champ.type)) texte = texte.replace(/\s*\n\s*/g, ' ');
  texte = champ.type === 'markdown' ? texte.replace(/\s+$/, '') : texte.trim();
  if (champ.type === 'choix' && champ.choix && texte !== '' && !champ.choix.some((c) => c.valeur === texte)) throw new ErreurValeur(`« ${nom} » : valeur hors de la liste`);
  if (texte === '') {
    if (champ.requis) throw new ErreurValeur(`« ${nom} » : valeur obligatoire`);
    return champ.vide ?? null;
  }
  // une couleur écrite « #RRGGBB » s'enregistre en minuscules (le CHECK de mot_cle.couleur) ; une référence de la palette reste telle quelle
  if (champ.type === 'couleur' && /^#[0-9a-f]{6}$/i.test(texte)) return texte.toLowerCase();
  return texte;
}

/**
 * Les options de la liste d'un champ « choix » dans le mode modification (src/scripts/edition/editeur.mjs) : l'option vide d'un champ non requis (« — »,
 * ou son `libelleVide` : « Non » d'une case Oui / Non dont « Non » est NULL, OUI_SEUL), les `choix`, puis la valeur de la base (`valeur`) si la liste ne
 * l'a pas — le « 2 » d'un coût en matériaux qu'un ancien lot aurait écrit, une liste du service pas encore à jour —, telle quelle : la saisie la montre,
 * et tant que personne n'y touche elle garde sa valeur et rien n'est envoyé (une liste sans elle la remettrait à vide au premier « Enregistrer »).
 * @returns {{ valeur: string, libelle: string }[]}
 */
export function optionsDuChoix(champ, choix, valeur) {
  const options = [...(champ.requis ? [] : [{ valeur: '', libelle: champ.libelleVide ?? '—' }]), ...choix.map((c) => ({ valeur: String(c.valeur), libelle: c.libelle }))];
  const actuelle = valeur === null || valeur === undefined ? '' : String(valeur);
  if (actuelle !== '' && !options.some((o) => o.valeur === actuelle)) options.push({ valeur: actuelle, libelle: actuelle });
  return options;
}

/** Les colonnes d'image d'une table du modèle (portrait). */
export const colonnesImage = (table) => Object.entries(TABLES[table]?.colonnes ?? {}).filter(([, c]) => c.type === 'image').map(([nom]) => nom);

/**
 * Une ligne renvoyée par le service sans ses images (lignes en attente, lignes lues, réponse d'un lot, conflit) : une image y devient
 * { image: true, empreinte, resume } (lib/portrait.mjs : l'empreinte nomme aussi le fichier publié au build), pour ne pas renvoyer 700 000 caractères à
 * chaque page ; l'image entière se demande à part (POST /api/edition/portrait/).
 */
export function ligneSansImage(table, ligne) {
  const colonnes = colonnesImage(table);
  if (!ligne || !colonnes.length) return ligne;
  const sortie = { ...ligne };
  for (const c of colonnes) {
    if (typeof sortie[c] === 'string') sortie[c] = { image: true, empreinte: empreinte(sortie[c]), resume: resumeDuPortrait(sortie[c]) };
  }
  return sortie;
}

/**
 * `avant` / `apres` d'une modification du journal (JSON) versés dans historique_modification (serveur/historique.mjs) :
 * une image y devient son résumé (« image 3f2a9c01 (84 Ko) », lib/portrait.mjs#resumeDuPortrait) — l'historique dit qu'elle a changé sans la recopier
 * (la ligne de la table garde l'image elle-même).
 */
export function journalSansImage(table, json) {
  const colonnes = colonnesImage(table);
  if (json === null || json === undefined || !colonnes.length) return json;
  const valeurs = JSON.parse(json);
  if (!valeurs || !colonnes.some((c) => typeof valeurs[c] === 'string')) return json;
  for (const c of colonnes) if (typeof valeurs[c] === 'string') valeurs[c] = resumeDuPortrait(valeurs[c]);
  return JSON.stringify(valeurs);
}

/** L'attribut `data-ed` d'un élément qui affiche un champ : ["table", {clé primaire}, "colonne"] en JSON. */
export const attributEd = (table, cle, colonne) => JSON.stringify([table, cle, colonne]);

/** Lit un attribut `data-ed` ; null s'il est illisible ou vise un champ hors du modèle. */
export function lireAttributEd(texte) {
  try {
    const [table, cle, colonne] = JSON.parse(texte);
    if (!TABLES[table]?.colonnes[colonne] || !cle || typeof cle !== 'object') return null;
    return { table, cle, colonne, champ: TABLES[table].colonnes[colonne] };
  } catch {
    return null;
  }
}

/** Clé de regroupement d'une ligne (table + clé primaire), indépendante de l'ordre des colonnes de la clé. */
export const cleDeLigne = (table, cle) =>
  `${table}\u0000${JSON.stringify(Object.entries(cle ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))}`;

/**
 * Les champs du formulaire de création d'une entité (ENTITES) : ceux de l'entité, sauf les valeurs données d'office (`donnees`, montrées si `montrer`
 * les nomme, pré-remplies) ; un champ « choix » a ses options, fixes (`choix`) ou celles de sa liste de GET /api/edition/listes/ (`listes`).
 * Utilisé par le bouton « + Ajouter » de la page des composants (src/scripts/edition/composants.mjs).
 */
export const champsDeCreationDe = (entite, donnees = {}, montrer = [], listes = {}) =>
  Object.entries(ENTITES[entite].champs)
    .filter(([c]) => !(c in donnees) || montrer.includes(c))
    .map(([c, champ]) => ({
      nom: c, libelle: champ.libelle, type: champ.type, requis: champ.requis, valeur: donnees[c] ?? '',
      ...(champ.type === 'choix' ? { choix: champ.choix ?? listes?.[champ.liste] ?? [] } : {}),
    }));

/**
 * Un formulaire qu'on ne peut pas remplir : un champ « choix » obligatoire sans aucune option (« Magie (une gemme par magie) » quand chaque magie a déjà
 * sa gemme et que le Potentiel Illimité n'en a jamais : décision R160) ; son bouton « + Ajouter » n'est pas proposé, sans autre mention.
 */
export const sansChoixPossible = (champs) => champs.some((c) => c.type === 'choix' && c.requis && !(c.choix ?? []).length);

/** Fiches nommées une à une dans l'annonce d'un lot, au plus (les autres sont comptées). */
const FICHES_ANNONCEES = 5;

/** Pages nommées une à une dans la confirmation d'une suppression forcée, au plus (les autres sont comptées). */
const PAGES_ANNONCEES = 6;

/**
 * La confirmation, AVANT l'envoi, de la suppression forcée d'un mot-clé dont l'adresse mène à une page (décision R424 ; `emporte` : le champ du même nom de
 * GET /api/edition/mots-cles/, serveur/edition.mjs#emporteDesForcages, { pages: [{ id, titre }], lignes: [{ table, n }], fiches: [{ fiche, retraits }] }) :
 * '' si rien n'est emporté ; sinon la page, ce qui part avec elle, puis les fiches de personnage touchées et ce que chacune perd (comme annonceDesFiches).
 * « La page « Elfes » sera supprimée avec ce qui en dépend : 3 pages (Elfes, Elfe noir, …), 14 lignes en base. Fiches touchées (une note datée le rappellera
 * dans chacune) — Aldric : la race « Elfes » ; fiche de joueur n° 1 : la classe « Mage ». »
 */
export function annonceDeLaSuppressionForcee(emporte) {
  if (!emporte || !Array.isArray(emporte.pages) || !emporte.pages.length) return '';
  const pages = emporte.pages.map((p) => p.titre ?? p.id);
  const nombre = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
  const lignes = (emporte.lignes ?? []).reduce((total, l) => total + l.n, 0);
  const nommees = pages.slice(0, PAGES_ANNONCEES).join(', ') + (pages.length > PAGES_ANNONCEES ? ` et ${pages.length - PAGES_ANNONCEES} autre(s)` : '');
  const tete = `La page « ${emporte.page?.titre ?? pages.at(-1)} » sera supprimée avec ce qui en dépend : ${nombre(pages.length, 'page', 'pages')} (${nommees}), ${nombre(lignes, 'ligne', 'lignes')} en base.`;
  const fiches = Array.isArray(emporte.fiches) ? emporte.fiches : [];
  if (!fiches.length) return `${tete} Aucune fiche de personnage n’est touchée.`;
  const detail = fiches.slice(0, FICHES_ANNONCEES).map((f) => `${f.fiche} : ${(f.retraits ?? []).join(', ')}`).join(' ; ');
  return `${tete} ${fiches.length === 1 ? '1 fiche de personnage est touchée (une note datée le rappellera)' : `${fiches.length} fiches de personnage sont touchées (une note datée le rappellera dans chacune)`}`
    + ` — ${detail}${fiches.length > FICHES_ANNONCEES ? ` et ${fiches.length - FICHES_ANNONCEES} autre(s)` : ''}.`;
}

/**
 * L'annonce, après un lot, des fiches de personnage dont il a retiré un élément supprimé (décision R42 ; réponse `fiches` de POST /api/edition/, au
 * format de serveur/fiches-retraits.mjs#noterLesRetraits : [{ fiche, retraits }]) : '' s'il n'y en a pas ; sinon
 * « Retiré de 2 fiches de personnage (une note datée le rappelle dans chacune) — Aldric : le don « X » (…) ; fiche de joueur n° 1 : le métier « Y ». »
 */
export function annonceDesFiches(fiches) {
  if (!Array.isArray(fiches) || !fiches.length) return '';
  const n = fiches.length;
  const tete = n === 1 ? 'Retiré de 1 fiche de personnage (une note datée le rappelle)' : `Retiré de ${n} fiches de personnage (une note datée le rappelle dans chacune)`;
  const detail = fiches.slice(0, FICHES_ANNONCEES).map((f) => `${f.fiche} : ${(f.retraits ?? []).join(', ')}`).join(' ; ');
  return `${tete} — ${detail}${n > FICHES_ANNONCEES ? ` et ${n - FICHES_ANNONCEES} autre(s)` : ''}.`;
}
