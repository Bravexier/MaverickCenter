// Notes de version (page /mise-a-jour/, demande du propriétaire) : la liste de ce qui a changé dans les règles entre la base de PRODUCTION
// (master, la base « classique ») et la base de DEV (règles de dev + modifications faites sur le site de dev), domaine par domaine (sorts,
// magies, classes et leurs dons, races, métiers, guide, Codex, bestiaire, armes, armures et boucliers, équipement (les panneaux de règles des onglets,
// les consommables de l'onglet Ceinture),
// composants, chronologie, mots-clés). Une ligne par champ modifié d'une entité, avec l'ancienne et la nouvelle valeur et sa
// couleur (lib/notes-de-version-sens.mjs : critères du propriétaire, décision R29). Les champs listés sont ceux que le site de dev modifie
// (lib/edition-modele.mjs#TABLES) : tout le reste de la base en est dérivé (colonnes typées, `X_cle`, tables de détail, pages) et n'est pas listé.
// Les deux bases peuvent avoir des schémas différents (master est plus ancien) : une table ou une colonne absente d'un côté est tolérée.
// Fonctions pures, sans dépendance navigateur : le service (serveur/notes-de-version.mjs) et le processus de mise à jour
// (serveur/paquet.mjs) lisent les tables puis appellent comparerBases ; la page affiche avec lib/notes-de-version-rendu.mjs.
import { COMPETENCES_D_OBJET_LEGENDAIRE, CATEGORIES_DE_MONSTRE, EPOQUES_SAISIE, OUI_NON, PORTEES_SAISIE, STATS_VARIABLES, TABLES } from './edition-modele.mjs';
import { CHOIX_DES_MAINS } from './arme-champs.mjs';
import { CASES_D_AMELIORATION_DE_BOUCLIER } from './armure-champs.mjs';
import { nomDuTypeDeDegats, texteDuBonus } from './don-bonus.mjs';
import { PAGES_DE_L_EQUIPEMENT, SOUS_ONGLETS_DE_LA_CEINTURE } from './equipement.mjs';
import { FAMILLES_DE_LA_CEINTURE } from './ceinture-db.mjs';
import { adresseDeLaPage, adresseQuiSuit } from './adresses-db.mjs';
import { lireBalises, texteSansBalises, vocabulaireDesMotsCles } from './mots-cles-balises.mjs';
import { cheminDeLAdresse } from './mots-cles-liens.mjs';
import { ordonnerBlocs } from './panneaux-regles-db.mjs';
import { TABLES_CALCULEES_RETIREES, TABLES_DERIVEES, TABLES_DES_NOTES, TABLES_HORS_REGLES } from './tables-de-la-base.mjs';
import { sensDuChangement } from './notes-de-version-sens.mjs';
import { resumeDuPortrait } from './portrait.mjs';
import { ORDRE_DES_RACES } from './race-kinds.mjs';
import { LIBELLES_DE_SEXE, SEXES_DE_MENSURATION } from './race-mensurations.mjs';
import { DECOUVRIR, estHorsDuPlan, LIENS_ET_RENCONTRE, PAGES_ABSORBEES, PAGES_RETIREES, placeDansLeGuide } from './livres.mjs';

/**
 * La page du plan où se range une page du guide : elle-même, ou celle qui l'absorbe (lib/livres.mjs#PAGES_ABSORBEES) — une page fusionnée dans une autre
 * n'est plus dans le plan, et la production l'a encore : retirée, elle se range avec la page qui l'a reçue (« Résistance/Faiblesse Magie » avec
 * « Résistances et faiblesses », R184 (7)), pas sous « Pages retirées ».
 */
const pageDuPlan = (id) => (Object.hasOwn(PAGES_ABSORBEES, id) ? PAGES_ABSORBEES[id] : id);
/**
 * La rubrique des pages qui n'ont plus de place dans le plan, après celles du guide : une page retirée dont le contenu se lit ailleurs
 * (lib/livres.mjs#PAGES_RETIREES : le Lexique, migration 0090), une page supprimée sans renvoi (lib/livres.mjs#PAGES_SUPPRIMEES : R184 (9), migration 0091), toute
 * page que le plan ne range nulle part (placeDansLeGuide : rubrique null).
 */
export const PAGES_RETIREES_DU_GUIDE = 'Pages retirées';
/**
 * Où une ligne de note d'une page du guide se range : { rubrique, rang, ordre } de lib/livres.mjs#placeDansLeGuide — Découvrir (rang 0), les onglets des
 * Règles dans leur ordre (le plan installé, celui de la base de dev : lib/plan-des-regles-db.mjs, R184 et R185), le Guide du MJ —, une page absorbée à
 * la place de celle qui l'absorbe (pageDuPlan) ; une page retirée (PAGES_RETIREES), ou que le plan ne range nulle part (supprimée, ou toute page d'un
 * onglet quand la base n'a pas encore de plan), sous « Pages retirées », après toutes les rubriques (choix du leader-technique, lot R184).
 * `vivante` : la page est dans la base de dev. Hors du plan, elle se range alors sous le Glossaire (pages de notion, R309 (7) : hors menu, la page n'est
 * pas retirée) ; absente de dev, elle reste sous « Pages retirées ».
 */
function placeDeLaPage(id, { vivante = false } = {}) {
  const retiree = { rubrique: PAGES_RETIREES_DU_GUIDE, rang: Number.MAX_SAFE_INTEGER, ordre: null };
  if (Object.hasOwn(PAGES_RETIREES, id)) return retiree;
  const place = placeDansLeGuide(pageDuPlan(id), { notion: vivante });
  return place.rubrique === null ? retiree : place;
}

/** Domaines de la liste, dans l'ordre d'affichage, avec leur titre. */
export const DOMAINES = [
  { id: 'sorts', titre: 'Sorts' },
  { id: 'magies', titre: 'Magies' },
  { id: 'classes', titre: 'Classes' },
  { id: 'races', titre: 'Races' },
  { id: 'metiers', titre: 'Métiers' },
  { id: 'guide', titre: 'Guide' },
  { id: 'codex', titre: 'Codex' },
  { id: 'bestiaire', titre: 'Bestiaire' },
  { id: 'armes', titre: 'Armes' },
  { id: 'armures', titre: 'Armures et boucliers' },
  { id: 'equipement', titre: 'Équipement' },
  { id: 'composants', titre: 'Composants' },
  { id: 'chronologie', titre: 'Chronologie' },
  { id: 'mots-cles', titre: 'Mots-clés' },
  { id: 'autres-tables', titre: 'Autres tables' },
];

/**
 * Tables de la section 15 de data/schema.sql : les notes de version et l'historique des modifications du site, écrites par chaque mise à jour
 * (serveur/paquet.mjs). Ce sont des TRACES : note_version_ligne cite la production telle qu'elle était avant la livraison (`avant`,
 * et le nom d'une entité retirée), historique_modification les valeurs au moment de chaque modification, note_version le champ libre des admins.
 * Elles peuvent donc écrire une graphie, un nom ou un identifiant que les migrations ont corrigés depuis (master peut être bien plus ancien que
 * dev) : les contrôles qui balaient tout le texte de la base pour vérifier qu'une ancienne forme n'est pas revenue les sautent — le texte des
 * règles qu'elles citent est contrôlé dans sa propre table.
 */
export { TABLES_DES_NOTES };

/** Tables que les appelants doivent lire dans chaque base (celles qui manquent dans une base sont simplement absentes). */
export const TABLES_LUES = [
  // `type_sort` (migration 0131) n'a pas de définition : elle ne dit que le mot-clé que chaque type ancre (R309), jamais listé ; la lire ici la retire des
  // « autres tables » (qui en feraient « Table type_sort ajoutée », puis une ligne `mot_cle_id` par type ancré) et dit à la ligne condensée des mots-clés
  // ajoutés (comparerLesMotsClesAncres) quels types ancrent un mot-clé. `repere` (migrations 0135 et 0136) n'a pas de ligne à lui non plus : son nom, son
  // adresse, sa définition, sa couleur et son icône se lisent sur la ligne du mot-clé (serveur/notes-de-version.mjs#lireTables), qui dit leur changement ;
  // le lire ici le retire des « autres tables » (« Table repere ajoutée », une ligne par repère déplacé du mot-clé). Les synonymes et le type d'un mot-clé
  // (migration 0137) se disent par deux tables logiques, `mot_cle_synonyme` et `mot_cle_categorie`, que lireTables refait des deux structures ; `synonyme`
  // n'est lue que pour cela
  'sort', 'type_sort', 'magie', 'magie_specialisation', 'mode_hyper_effet', 'classe', 'categorie_classe', 'specialite', 'capacite', 'race', 'race_mensuration', 'objet_legendaire', 'objet_legendaire_magie', 'objet_legendaire_bloc', 'race_onglet' /* retirée en 0163 : lue dans la production d'avant (aLaStructureDe0163) */, 'race_don', 'don_bonus',
  'race_don_tableau_colonne', 'race_don_tableau_cellule', 'race_magie', 'race_magie_onglet' /* idem */, 'peuple', 'relation_peuple', 'echelle_relation',
  'metier', 'caracteristique', 'page', 'monstre_groupe', 'monstre_espece', 'monstre', 'monstre_rubrique', 'monstre_espece_bloc', 'monstre_butin',
  'monstre_caracteristique', 'monstre_capacite_commune', 'monstre_capacite', 'monstre_capacite_valeur',
  'arme', 'arme_famille', 'arme_type', 'materiau_arme', 'ressource', 'amelioration_equipement', 'gemme', 'bois', 'ingredient_alchimie', 'monnaie', 'materiau',
  'armure', 'armure_emplacement', 'bouclier_classe', 'bouclier', 'bouclier_poids',
  'evenement', 'evenement_extrait', 'evenement_categorie', 'categorie_chronologie', 'mot_cle', 'categorie_mot_cle', 'mot_cle_synonyme', 'mot_cle_categorie', 'synonyme',
  'repere', 'panneau_regles', 'panneau_regles_bloc',
  'composant_onglet', 'potion', 'niveau_alchimie', 'type_don', 'accessoire_emplacement', 'legende_sort',
  'meteo', 'posture', 'maladie', 'familier', 'batiment', 'machine_guerre', 'fiole_verre', 'accessoire_propriete', 'regle_magie', 'competence', 'dieu', 'invocation',
  'ethnie', 'mode_texte', 'mode_super_objet', 'invocation_bloc', 'invocation_capacite_commune', 'creature_attaque', 'creature_capacite', 'baton_magique', 'affinite', 'recette',
  'monstre_regle',
  'objet_depart', 'niveau_global', 'seuil_niveau', 'regle_constante', 'entrainement_palier', 'initiative_agilite', 'resistance_palier',
  'annonce', 'regles_onglet', 'regles_onglet_entree',
];

/**
 * Tables lues avec elles pour nommer leurs lignes, sans être décrites : une entrée du tableau annexe d'une classe porte des bonus chiffrés (comparerBonusDesDons),
 * ses propres changements restent ceux d'une « autre table » (comparerAutresTables) ; de même le type de dégâts qu'un bonus vise, nommé par sa magie.
 */
export const TABLES_POUR_NOMMER = Object.freeze(['classe_annexe_entree', 'type_degats']);

/** Les ressources de la page des composants, par genre (dans l'ordre de la page), et leur groupe dans la note. */
const GROUPES_DE_COMPOSANT = {
  materiau: 'Matériaux', gemme: 'Gemmes', bois: 'Bois', ingredient_alchimie: 'Ingrédients d’alchimie', produit: 'Produits non monétaires', materiel: 'Matos',
};
const titreDeLObjet = (r, x) => x.ligne('page', r.page_id)?.titre ?? r.page_id;
const colonnesDe = (table) => Object.entries(TABLES[table].colonnes).map(([colonne, c]) => ({ colonne, libelle: c.libelle }));
/**
 * Les colonnes de la page et du sort qui portent la définition, la couleur et l'icône de leur mot-clé (migration 0136, docs/chantier-retrait-des-colonnes.md
 * §3 et §4 ; R309 (14)) : elles n'ont pas de ligne à elles, leur changement se dit par la ligne du mot-clé (serveur/notes-de-version.mjs#lireTables les y
 * lit, comme le nom et l'adresse), avec la même phrase qu'avant la migration.
 */
const COLONNES_DU_MOT_CLE_SUR_LA_PAGE = Object.freeze(['definition', 'couleur', 'icone']);
const sansLesColonnesDuMotCle = (table) => colonnesDe(table).filter((c) => !COLONNES_DU_MOT_CLE_SUR_LA_PAGE.includes(c.colonne));
const colonnesDeLaPage = () => sansLesColonnesDuMotCle('page');
/**
 * Les colonnes d'une amélioration que le site de dev modifie, selon sa cible : le coût et l'effet écrits d'une amélioration d'arme ou d'armure, les quatre
 * cases d'une amélioration de bouclier (demande du propriétaire, 2026-10-17 : son coût et son effet écrits en sont refaits, ils ne sont pas listés).
 */
const CASES_D_AMELIORATION = { bouclier: CASES_D_AMELIORATION_DE_BOUCLIER, autre: ['cout_brut', 'effet_brut'] };
const colonnesDAmelioration = (cible) => colonnesDe('amelioration_equipement').filter((c) => CASES_D_AMELIORATION[cible === 'bouclier' ? 'bouclier' : 'autre'].includes(c.colonne));
/** Une case Oui / Non dont « Non » est NULL (lib/edition-modele.mjs#OUI_SEUL : coût en matériaux, cran d'une amélioration de bouclier). */
const ouiNon = (v) => (v === null || v === undefined || v === '' ? 'Non' : Number(v) === 1 ? 'Oui' : v);
/** Le cadrage d'un portrait n'est pas une ligne à lui : il est dit avec l'image (portraitDit). */
const CADRAGE = ['portrait_x', 'portrait_y', 'portrait_zoom'];
const sansCadrage = (table) => colonnesDe(table).filter((c) => !CADRAGE.includes(c.colonne));
/**
 * Un portrait (migration 0033) dit sans recopier l'image : son empreinte, son poids et son cadrage (« image 3f2a9c01 (84 Ko), cadrage 0.5 × 0.5,
 * zoom 1 ») — une image changée ou seulement recadrée fait une ligne de la note ; null sans image.
 */
const portraitDit = (v, ligne) => (v ? `${resumeDuPortrait(v)}, cadrage ${ligne?.portrait_x ?? 0.5} × ${ligne?.portrait_y ?? 0.5}, zoom ${ligne?.portrait_zoom ?? 1}` : null);
/** Le dessin d'un objet légendaire (migration 0204) dit par le début de l'empreinte de son image de la galerie ; null sans dessin. */
const illustrationDite = (v) => (v ? `image ${String(v).replace('illustration:', '').slice(0, 8)} de la galerie` : null);
const texte = (v) => (v === null || v === undefined ? null : String(v).replace(/\r\n?/g, '\n').trim() || null);
/**
 * Le texte sans la ref de ses balises à texte écrit (« {{cle|texte}} » devient « {{|texte}} ») : cette ref ne se voit pas, seul le texte écrit s'affiche (R309 ; relecture
 * finale, Opus I2). Une balise sans texte écrit (« {{cle}} », le libellé du moment) ou en mode complet (« {{cle:}} ») garde sa ref : son affichage en dépend, elle
 * garde sa ligne. Une balise dans un code (lireBalises, `markdown`) n'en est pas une et reste telle quelle.
 */
function sansRefInvisible(t) {
  if (t === null || !t.includes('{{')) return t;
  let sortie = '';
  let k = 0;
  for (const b of lireBalises(t, { markdown: true })) {
    if (b.complet || b.texte === null) continue;
    sortie += `${t.slice(k, b.debut)}{{${b.separateur}${b.texte}}}`;
    k = b.fin;
  }
  return sortie + t.slice(k);
}
/** Deux valeurs pareilles pour la note : le même texte, ou des textes qui ne diffèrent que par la ref de balises à texte écrit (sansRefInvisible). */
const pareil = (a, b) => {
  const [x, y] = [texte(a), texte(b)];
  return x === y || (x !== null && y !== null && sansRefInvisible(x) === sansRefInvisible(y));
};
const cleTriee = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const lignesDe = (base, table) => base?.tables?.[table] ?? null;
const indexer = (rows, cle) => new Map((rows ?? []).map((r) => [cle.map((c) => String(r[c])).join('\u0000'), r]));
const parId = (rows) => new Map((rows ?? []).map((r) => [r.id, r]));

/** Libellés des catégories de monstre et de la phrase « varie selon l'échelle » de l'espèce (R377 ; lib/edition-modele.mjs : CATEGORIES_DE_MONSTRE, STATS_VARIABLES). */
const libelleDeChoix = (choix, v) => choix.find((c) => c.valeur === String(v))?.libelle ?? v;

/**
 * Définition de chaque table comparée : domaine, clé, colonnes listées, filtre des lignes, groupe et nom de l'entité, ordre d'affichage.
 * `ctx` = { dev, ref } : tables indexées des deux bases (une ligne se nomme d'après la base où elle existe, de préférence dev).
 * `detail` : une ligne qui n'existe qu'avec une autre (la rubrique d'une carte, le butin d'une espèce) ; seul un champ modifié est listé, son ajout ou
 * son retrait est dit par l'entité qui la porte. `resume(n)` : un contenu entièrement nouveau (aucune ligne en production : le Codex, le bestiaire
 * à leur première livraison) est dit en une ligne (« 116 pages du Codex »), pas entité par entité. `vide(r)` : une ligne sans contenu (l'annonce de
 * l'encart IRL, texte NULL) ; présente d'un seul côté, elle n'est ni ajoutée ni retirée, ses champs se comparent comme les autres quand elle est des deux.
 * `suit(r, x)` : une ligne dite par une autre (ajoutée ou retirée sans ligne à elle). `dejaDit(colonne, r, avant, x)` : le changement de cette colonne d'une ligne
 * présente des deux côtés est déjà dit par une autre ligne (le nom d'un mot-clé qui suit celui de son élément).
 */
const DEFINITIONS = [
  {
    table: 'sort', domaine: 'sorts', cle: ['id'], colonnes: sansLesColonnesDuMotCle('sort'), genre: 'Sort',
    groupe: (r, x) => x.nom('magie', r.magie_id), entite: (r) => r.nom,
    ordre: (r, x) => [x.ordre('magie', r.magie_id), r.niveau ?? 0, r.ordre ?? 0, r.nom],
  },
  {
    table: 'magie', domaine: 'magies', cle: ['id'], colonnes: colonnesDe('magie'), genre: 'Magie',
    groupe: (r) => r.nom, entite: (r) => r.nom, ordre: (r) => [r.ordre ?? 0, r.nom],
  },
  {
    // R236 (1) : les deux spécialisations d'une magie (nom, description, remarque), listées sous leur magie
    table: 'magie_specialisation', domaine: 'magies', cle: ['id'], colonnes: colonnesDe('magie_specialisation'), genre: 'Spécialisation',
    groupe: (r, x) => x.nom('magie', r.magie_id), entite: (r) => r.nom, ordre: (r, x) => [x.ordre('magie', r.magie_id), r.ordre ?? 0],
  },
  {
    // capacité Mode Hyper : seules les versions affichées par les pages (onglet de la magie, onglet de la race) se modifient
    table: 'mode_hyper_effet', domaine: (r) => (r.version === 'onglet_race' ? 'races' : 'magies'), cle: ['id'], genre: 'Capacité Mode Hyper',
    filtre: (r) => r.version === 'onglet_magie' || r.version === 'onglet_race', colonnes: colonnesDe('mode_hyper_effet'),
    groupe: (r, x) => (r.version === 'onglet_race' ? x.nom('race', r.race_id) : x.nom('magie', r.magie_id)),
    entite: (r) => `Capacité Mode Hyper${r.variante_brut ? ` (${r.variante_brut})` : ''}`,
    ordre: (r, x) => (r.version === 'onglet_race' ? [x.ordreRace(r.race_id), r.rang ?? 0] : [x.ordre('magie', r.magie_id), r.rang ?? 0]),
  },
  {
    table: 'classe', domaine: 'classes', cle: ['id'], colonnes: colonnesDe('classe'), genre: 'Classe',
    groupe: (r) => r.nom, entite: (r) => r.nom, ordre: (r, x) => [x.ordre('categorie_classe', r.categorie_id), r.ordre ?? 0, 0, 0, r.nom],
  },
  {
    table: 'specialite', domaine: 'classes', cle: ['id'], colonnes: colonnesDe('specialite'), genre: 'Spécialité',
    groupe: (r, x) => x.nom('classe', r.classe_id), entite: (r) => `Spécialité ${r.nom}`,
    ordre: (r, x) => [...x.ordreClasse(r.classe_id), 1, r.rang ?? 0, r.nom],
  },
  {
    table: 'capacite', domaine: 'classes', cle: ['id'], colonnes: colonnesDe('capacite'), genre: 'Don',
    groupe: (r, x) => x.nom('classe', r.classe_id),
    entite: (r, x) => {
      const specialite = r.specialite_id ? x.nom('specialite', r.specialite_id) : null;
      return `Don ${specialite ? `${specialite} › ` : ''}${r.nom}`;
    },
    ordre: (r, x) => [...x.ordreClasse(r.classe_id), 2, r.niveau ?? 0, r.ligne ?? 0, r.rang ?? 0, r.nom],
  },
  {
    // la place d'une race dans la liste (rang_liste, migration 0092) n'est pas listée race par race : comparerOrdreDesRaces la dit en une ligne
    // 0163 : l'onglet de la race est fondu dans race ; ses colonnes (valeurs de départ, textes) se disent sous la race (aLaStructureDe0163 relit la production d'avant)
    table: 'race', domaine: 'races', cle: ['id'], colonnes: colonnesDe('race').filter((c) => c.colonne !== 'rang_liste'), genre: 'Race',
    groupe: (r) => r.nom, entite: (r) => r.nom, ordre: (r, x) => [x.ordreRace(r.id), 0],
  },
  {
    table: 'race_mensuration', domaine: 'races', cle: ['race_id', 'sexe'], genre: 'Tailles et poids',
    colonnes: [
      { colonne: 'taille_min_cm', libelle: 'Taille minimale (cm)' }, { colonne: 'taille_moy_cm', libelle: 'Taille moyenne (cm)' },
      { colonne: 'taille_max_cm', libelle: 'Taille maximale (cm)' }, { colonne: 'poids_min_kg', libelle: 'Poids minimal (kg)' },
      { colonne: 'poids_moy_kg', libelle: 'Poids moyen (kg)' }, { colonne: 'poids_max_kg', libelle: 'Poids maximal (kg)' },
    ],
    groupe: (r, x) => x.nom('race', r.race_id), entite: (r) => `Tailles et poids : ${LIBELLES_DE_SEXE[r.sexe].toLowerCase()}`,
    ordre: (r, x) => [x.ordreRace(r.race_id), 1, SEXES_DE_MENSURATION.indexOf(r.sexe)],
  },
  {
    table: 'race_don', domaine: 'races', cle: ['id'], colonnes: colonnesDe('race_don'), genre: 'Don racial',
    groupe: (r, x) => x.nom('race', r.race_id), entite: (r) => `Don racial ${r.nom || r.etiquette || r.id}`,
    ordre: (r, x) => [x.ordreRace(r.race_id), 2, r.rang ?? 0],
  },
  {
    table: 'race_don_tableau_colonne', domaine: 'races', cle: ['race_id', 'rang'], colonnes: colonnesDe('race_don_tableau_colonne'),
    genre: 'En-tête du tableau', groupe: (r, x) => x.nom('race', r.race_id), entite: (r) => `Tableau des dons : en-tête ${r.rang}`,
    ordre: (r, x) => [x.ordreRace(r.race_id), 3, r.rang],
  },
  {
    table: 'race_don_tableau_cellule', domaine: 'races', cle: ['race_id', 'ligne', 'colonne'], colonnes: colonnesDe('race_don_tableau_cellule'),
    genre: 'Case du tableau', groupe: (r, x) => x.nom('race', r.race_id),
    entite: (r, x) => `Tableau des dons : ${x.caseDuTableau(r)}`, ordre: (r, x) => [x.ordreRace(r.race_id), 4, r.ligne, r.colonne],
  },
  {
    table: 'metier', domaine: 'metiers', cle: ['id'], colonnes: colonnesDe('metier'), genre: 'Métier',
    groupe: () => null, entite: (r) => r.nom, ordre: (r) => [r.nom],
    // les caractéristiques de l'artisanat (décision R34) se lisent par leur nom, pas par leur identifiant
    valeur: (colonne, v, x) => (colonne.startsWith('test_carac_') && v ? x.nom('caracteristique', v) : v),
  },
  {
    table: 'page', domaine: 'guide', cle: ['id'], colonnes: colonnesDeLaPage(), genre: 'Page du guide',
    filtre: (r) => r.type === 'guide' && r.statut !== 'example',
    // rangée par rubrique du plan du site (lib/livres.mjs : « Découvrir », les onglets des Règles — « Fiche de personnage », « Mécaniques générales »,
    // « Les combats », « Exploration » : le plan de la base, R184 et R185 —, « Guide du MJ »), dans l'ordre du plan
    // (une page fusionnée dans une autre : à la place de celle qui l'absorbe ; une page retirée : « Pages retirées » ; placeDeLaPage). Une page de notion
    // (hors du plan, dans dev : sous le Glossaire) ajoutée à un mot-clé qui existait dans la production n'a pas de ligne à elle : la ligne condensée de
    // comparerLesNotionsAjoutees la dit (`suit`) ; née avec son mot-clé, ou renommée ensuite, elle garde la sienne.
    groupe: (r, x) => placeDeLaPage(r.id, { vivante: x.dans('dev', 'page', r.id) }).rubrique,
    entite: (r) => r.titre, ordre: (r, x) => {
      const place = placeDeLaPage(r.id, { vivante: x.dans('dev', 'page', r.id) });
      return [place.rang, place.ordre ?? 999, r.titre];
    },
    suit: (r, x) => !x.dans('ref', 'page', r.id) && x.pageDeNotionAjoutee(r.mot_cle_id),
  },
  {
    // l'annonce de l'encart « Notre prochaine rencontre IRL » sur l'accueil (migration 0068 ; sur la page Liens jusqu'au 2026-10-22, puis sous le
    // texte de Bienvenue jusqu'au 2026-10-23 ; nommée « Accueil › Notre prochaine rencontre IRL ») : avec les pages de Découvrir, après elles ;
    // une annonce vide (texte NULL : « Aucune rencontre annoncée pour le moment. ») qui n'existe pas de l'autre côté n'est pas listée (`vide`) : rien
    // n'est annoncé ; écrite ou vidée, son texte se lit comme tout champ modifié
    table: 'annonce', domaine: 'guide', cle: ['id'], colonnes: colonnesDe('annonce'), genre: 'Annonce', vide: (r) => r.texte === null,
    groupe: () => DECOUVRIR.titre, entite: (r) => (r.id === LIENS_ET_RENCONTRE.rencontre.annonce ? `${LIENS_ET_RENCONTRE.titre} › ${LIENS_ET_RENCONTRE.rencontre.titre}` : `Annonce ${r.id}`),
    ordre: (r) => [0, 900, r.id],
  },
  {
    // les pages du Codex (lore tiré du Google Doc « CODEX Maverick », famille docs : lib/edition-modele.mjs#texteDePageModifiable)
    table: 'page', domaine: 'codex', cle: ['id'], colonnes: colonnesDeLaPage(), genre: 'Page du Codex',
    filtre: (r) => r.type === 'lore' && r.origine === 'docs' && r.statut !== 'example',
    groupe: () => null, entite: (r) => r.titre, ordre: (r) => [r.titre], resume: (n) => `${n} pages du Codex`,
  },
  // les objets légendaires (migration 0203), groupés par objet (le titre de sa page du Codex)
  {
    table: 'objet_legendaire', domaine: 'codex', cle: ['page_id'], genre: 'Objet légendaire',
    colonnes: [{ colonne: 'categorie', libelle: 'Catégorie' }, { colonne: 'figure', libelle: 'Figure de l’écu' }, { colonne: 'illustration', libelle: 'Dessin de l’objet' },
      ...colonnesDe('objet_legendaire')],
    valeur: (colonne, v) => (colonne === 'illustration' ? illustrationDite(v) : v),
    groupe: (r, x) => titreDeLObjet(r, x), entite: () => 'Objet légendaire', ordre: (r, x) => [titreDeLObjet(r, x), 0],
  },
  {
    table: 'objet_legendaire_magie', domaine: 'codex', cle: ['page_id', 'rang'], genre: 'Magie d’objet légendaire', colonnes: [{ colonne: 'magie_id', libelle: 'Magie' }],
    groupe: (r, x) => titreDeLObjet(r, x), entite: (r, x) => `Magie : ${x.nom('magie', r.magie_id)}`, ordre: (r, x) => [titreDeLObjet(r, x), 1, r.rang],
    valeur: (colonne, v, x) => x.nom('magie', v),
  },
  {
    table: 'objet_legendaire_bloc', domaine: 'codex', cle: ['page_id', 'rang'], genre: 'Bloc d’objet légendaire',
    colonnes: [...colonnesDe('objet_legendaire_bloc'), { colonne: 'mode_super', libelle: 'Forme du Mode Super' }, { colonne: 'arme_id', libelle: 'Arme de base' }],
    groupe: (r, x) => titreDeLObjet(r, x), entite: (r) => r.titre ?? 'Effets', ordre: (r, x) => [titreDeLObjet(r, x), 2, r.rang],
    valeur: (colonne, v, x) => {
      if (colonne === 'famille_id') return x.nom('arme_famille', v);
      if (colonne === 'arme_id') return x.nom('arme', v);
      return colonne === 'competence' && v ? libelleDeChoix(COMPETENCES_D_OBJET_LEGENDAIRE, v) : colonne === 'mode_super' ? libelleDeChoix(OUI_NON, v) : v;
    },
  },
  {
    // un groupe d'espèces (décision R64 : « Ottar ») : avant les espèces
    table: 'monstre_groupe', domaine: 'bestiaire', cle: ['id'], colonnes: colonnesDe('monstre_groupe'), genre: 'Groupe d’espèces',
    groupe: (r) => r.nom, entite: (r) => r.nom, ordre: () => [0, 0], resume: (n) => `${n} groupes d’espèces`,
  },
  {
    table: 'monstre_espece', domaine: 'bestiaire', cle: ['id'], colonnes: sansCadrage('monstre_espece'), genre: 'Espèce',
    groupe: (r) => r.nom, entite: (r) => r.nom, ordre: (r) => [r.ordre ?? 0, 0], resume: (n) => `${n} espèces`,
    valeur: (colonne, v, _x, ligne) => (colonne === 'variable' ? libelleDeChoix(STATS_VARIABLES, v) : colonne === 'portrait' ? portraitDit(v, ligne) : v),
  },
  {
    table: 'monstre', domaine: 'bestiaire', cle: ['id'], colonnes: sansCadrage('monstre'), genre: 'Monstre',
    groupe: (r, x) => x.nom('monstre_espece', r.espece_id), entite: (r) => r.nom,
    ordre: (r, x) => [x.ordre('monstre_espece', r.espece_id), 1, r.rang ?? 0, 0], resume: (n) => `${n} monstres`,
    valeur: (colonne, v, _x, ligne) => (colonne === 'categorie' ? libelleDeChoix(CATEGORIES_DE_MONSTRE, v) : colonne === 'portrait' ? portraitDit(v, ligne) : v),
  },
  {
    table: 'monstre_rubrique', domaine: 'bestiaire', cle: ['monstre_id', 'rang'], colonnes: colonnesDe('monstre_rubrique'), genre: 'Rubrique', detail: true,
    groupe: (r, x) => x.nom('monstre_espece', x.ligne('monstre', r.monstre_id)?.espece_id),
    entite: (r, x) => `${x.nom('monstre', r.monstre_id)} › ${r.titre ?? 'Santé, chakra, barrière'}`,
    ordre: (r, x) => [x.ordre('monstre_espece', x.ligne('monstre', r.monstre_id)?.espece_id), 1, x.ligne('monstre', r.monstre_id)?.rang ?? 0, 1, r.rang],
  },
  {
    // une des six caractéristiques F.P.V.S.I.A. d'une carte (R421) : dite par sa carte quand elle naît ou disparaît avec elle
    table: 'monstre_caracteristique', domaine: 'bestiaire', cle: ['monstre_id', 'caracteristique_id'], colonnes: colonnesDe('monstre_caracteristique'),
    genre: 'Caractéristique de la carte', detail: true,
    groupe: (r, x) => x.nom('monstre_espece', x.ligne('monstre', r.monstre_id)?.espece_id),
    entite: (r, x) => `${x.nom('monstre', r.monstre_id)} › ${r.caracteristique_id}`,
    ordre: (r, x) => [x.ordre('monstre_espece', x.ligne('monstre', r.monstre_id)?.espece_id), 1, x.ligne('monstre', r.monstre_id)?.rang ?? 0, 1, 99],
  },
  // les capacités (décisions R66 à R69) : une capacité commune (toutes ses cartes), sa place sur une carte, la valeur d'un emplacement propre à une carte
  {
    table: 'monstre_capacite_commune', domaine: 'bestiaire', cle: ['id'], colonnes: colonnesDe('monstre_capacite_commune'), genre: 'Capacité de monstre',
    groupe: () => 'Capacités de monstre', entite: (r, x) => x.capacite(r.id, r), ordre: (r) => [Number.MAX_SAFE_INTEGER, r.nom, r.id],
    resume: (n) => `${n} capacités de monstre`,
  },
  {
    table: 'monstre_capacite', domaine: 'bestiaire', cle: ['monstre_id', 'rang'], colonnes: colonnesDe('monstre_capacite'), genre: 'Capacité de la carte',
    groupe: (r, x) => x.nom('monstre_espece', x.ligne('monstre', r.monstre_id)?.espece_id),
    // une capacité ajoutée ou retirée avec sa carte est dite par la carte (comme ses rubriques)
    suit: (r, x) => !x.dans('ref', 'monstre', r.monstre_id) || !x.dans('dev', 'monstre', r.monstre_id),
    entite: (r, x) => `${x.nom('monstre', r.monstre_id)} › ${x.capacite(r.capacite_commune_id)}`,
    ordre: (r, x) => [x.ordre('monstre_espece', x.ligne('monstre', r.monstre_id)?.espece_id), 1, x.ligne('monstre', r.monstre_id)?.rang ?? 0, 2, r.rang],
    resume: (n) => `${n} capacités sur les cartes`,
    // deux capacités communes peuvent porter le même nom (R68) : leur identifiant les distingue
    valeur: (colonne, v, x) => (colonne === 'capacite_commune_id' && v ? `${x.nom('monstre_capacite_commune', v)} (${v})` : v),
  },
  {
    table: 'monstre_capacite_valeur', domaine: 'bestiaire', cle: ['monstre_id', 'rang', 'numero'], colonnes: colonnesDe('monstre_capacite_valeur'),
    genre: 'Valeur d’une capacité', groupe: (r, x) => x.nom('monstre_espece', x.ligne('monstre', r.monstre_id)?.espece_id),
    // une valeur ajoutée ou retirée avec sa capacité (ou sa carte) est dite par elle
    suit: (r, x) => !x.dans('ref', 'monstre_capacite', `${r.monstre_id}\u0000${r.rang}`) || !x.dans('dev', 'monstre_capacite', `${r.monstre_id}\u0000${r.rang}`),
    entite: (r, x) => {
      const p = x.ligne('monstre_capacite', `${r.monstre_id}\u0000${r.rang}`);
      return `${x.nom('monstre', r.monstre_id)} › ${p ? x.capacite(p.capacite_commune_id) : 'capacité'} › valeur ${r.numero} (${r.valeur})`;
    },
    ordre: (r, x) => [x.ordre('monstre_espece', x.ligne('monstre', r.monstre_id)?.espece_id), 1, x.ligne('monstre', r.monstre_id)?.rang ?? 0, 2, r.rang, r.numero],
    resume: (n) => `${n} valeurs de capacité propres à une carte`,
  },
  {
    table: 'monstre_espece_bloc', domaine: 'bestiaire', cle: ['espece_id', 'rang'], colonnes: colonnesDe('monstre_espece_bloc'), genre: 'Bloc', detail: true,
    groupe: (r, x) => x.nom('monstre_espece', r.espece_id), entite: (r, x) => `${x.nom('monstre_espece', r.espece_id)} › ${r.titre}`,
    ordre: (r, x) => [x.ordre('monstre_espece', r.espece_id), 2, r.rang],
  },
  {
    table: 'monstre_butin', domaine: 'bestiaire', cle: ['espece_id', 'rang', 'categorie'], colonnes: colonnesDe('monstre_butin'), genre: 'Butin', detail: true,
    groupe: (r, x) => x.nom('monstre_espece', r.espece_id),
    entite: (r, x) => `${x.nom('monstre_espece', r.espece_id)} › butin ${x.score(r.rang, r.score_brut)} (${libelleDeChoix(CATEGORIES_DE_MONSTRE, r.categorie)})`,
    ordre: (r, x) => [x.ordre('monstre_espece', r.espece_id), 3, r.rang, ['ennemi_simple', 'mini_boss', 'boss'].indexOf(r.categorie)],
  },
  // la page des armes (migration 0034) : les familles (un onglet chacune : renommée, dé ou en-tête de coût changé, créée, décision R159), une arme sous sa
  // famille, puis les améliorations d'arme (les matériaux : domaine des composants, décision R62)
  {
    table: 'arme_famille', domaine: 'armes', cle: ['id'], colonnes: colonnesDe('arme_famille'), genre: 'Famille d’armes',
    groupe: () => 'Familles d’armes', entite: (r) => r.nom, ordre: (r) => [0, r.ordre ?? 0],
  },
  {
    table: 'arme', domaine: 'armes', cle: ['id'], colonnes: colonnesDe('arme'), genre: 'Arme',
    groupe: (r, x) => x.nom('arme_famille', r.famille_id), entite: (r) => r.nom, ordre: (r, x) => [1, x.ordre('arme_famille', r.famille_id), r.ordre ?? 0],
    valeur: (colonne, v, x) =>
      colonne === 'depart_possible' ? libelleDeChoix(OUI_NON, v)
        // R517 : une base d'avant la migration 0201 n'a pas la mention, qui vaut « Non »
        : colonne === 'de_monstre' ? libelleDeChoix(OUI_NON, v ?? 0)
          : colonne === 'famille_id' ? (v ? x.nom('arme_famille', v) : v)
        : colonne === 'mains' ? (v ? libelleDeChoix(CHOIX_DES_MAINS, v) : v)
          : colonne === 'type_id' ? x.nom('arme_type', v) : v,
  },
  {
    table: 'amelioration_equipement', domaine: 'armes', cle: ['id'], colonnes: colonnesDAmelioration('arme'), genre: 'Amélioration',
    filtre: (r) => r.cible === 'arme', groupe: () => 'Améliorations', entite: (r) => `Amélioration +${r.niveau}`, ordre: (r) => [3, r.niveau],
  },
  // la page des armures et des boucliers (migration 0046) : les armures (de la grille, puis particulières), les pièces du tableau FABRICATION, les
  // améliorations d'armure, puis les formes de bouclier, chaque bouclier sous sa forme, les poids et les améliorations de bouclier
  {
    table: 'armure', domaine: 'armures', cle: ['id'], colonnes: colonnesDe('armure'), genre: 'Armure',
    groupe: (r) => (r.sorte === 'particuliere' ? 'Armures particulières' : 'Armures'), entite: (r) => r.nom, ordre: (r) => [1, r.ordre ?? 0],
  },
  {
    table: 'armure_emplacement', domaine: 'armures', cle: ['id'], colonnes: colonnesDe('armure_emplacement'), genre: 'Pièce d’armure',
    groupe: () => 'Fabrication', entite: (r) => r.nom, ordre: (r) => [2, r.ordre ?? 0],
  },
  {
    table: 'amelioration_equipement', domaine: 'armures', cle: ['id'], colonnes: colonnesDAmelioration('armure'), genre: 'Amélioration',
    filtre: (r) => r.cible === 'armure', groupe: () => 'Améliorations d’armure', entite: (r) => `Amélioration +${r.niveau}`, ordre: (r) => [3, r.niveau],
  },
  {
    table: 'bouclier_classe', domaine: 'armures', cle: ['id'], colonnes: colonnesDe('bouclier_classe'), genre: 'Forme de bouclier',
    groupe: () => 'Formes de bouclier', entite: (r) => r.nom, ordre: (r) => [4, r.classe ?? 0],
  },
  {
    // l'AP, l'AM et le prix d'un bouclier (dans TABLES, en lecture : décision R207 (1), E6, calculés d'après sa forme et sa matière) sont listés quand
    // une matière ou une forme les change, ce sont des règles du jeu (la défense écrite en est refaite, pas listée)
    table: 'bouclier', domaine: 'armures', cle: ['id'], colonnes: colonnesDe('bouclier'), genre: 'Bouclier',
    groupe: (r, x) => x.nom('bouclier_classe', r.classe_id), entite: (r) => r.nom,
    ordre: (r, x) => [5, x.ligne('bouclier_classe', r.classe_id)?.classe ?? 0, r.nom],
    // le poids (migration 0054) : son nom, pas son identifiant
    valeur: (colonne, v, x) => (colonne === 'poids_id' && v ? x.nom('bouclier_poids', v) : v),
  },
  {
    table: 'bouclier_poids', domaine: 'armures', cle: ['id'], colonnes: colonnesDe('bouclier_poids'), genre: 'Poids de bouclier',
    groupe: () => 'Poids de bouclier', entite: (r) => r.nom, ordre: (r) => [6, r.ordre ?? 0],
  },
  {
    table: 'amelioration_equipement', domaine: 'armures', cle: ['id'], colonnes: colonnesDAmelioration('bouclier'), genre: 'Amélioration',
    filtre: (r) => r.cible === 'bouclier', groupe: () => 'Améliorations de bouclier', entite: (r) => `Amélioration +${r.niveau}`, ordre: (r) => [7, r.niveau],
    valeur: (colonne, v) => (colonne === 'cout_materiaux' || colonne === 'bonus_cran' ? ouiNon(v) : v),
  },
  // les panneaux de règles en tête des pages de l'équipement (migration 0056) : un panneau sous le nom de sa page (son titre ; l'ordre
  // de ses blocs : comparerOrdreDesBlocs), puis ses blocs dans l'ordre de lecture, nommés par leur titre de tuile, sinon par leurs premiers mots
  // (nomDuBloc) ; leur place (`ordre`) n'est pas listée bloc par bloc ; un bloc d'un panneau ajouté ou retiré est dit par le panneau (`suit`)
  {
    table: 'panneau_regles', domaine: 'equipement', cle: ['id'], colonnes: colonnesDe('panneau_regles'), genre: 'Panneau de règles',
    groupe: (r) => ongletDuPanneau(r.id), entite: () => 'Panneau de règles', ordre: (r) => [rangDuPanneau(r.id), 0],
    resume: (n) => `${n} panneaux de règles`,
  },
  {
    table: 'panneau_regles_bloc', domaine: 'equipement', cle: ['panneau_id', 'rang'], colonnes: colonnesDe('panneau_regles_bloc').filter((c) => c.colonne !== 'ordre'),
    genre: 'Bloc', suit: (r, x) => !x.dans('ref', 'panneau_regles', r.panneau_id) || !x.dans('dev', 'panneau_regles', r.panneau_id),
    groupe: (r) => ongletDuPanneau(r.panneau_id), entite: (r, x) => `Panneau de règles › ${x.nomDuBloc(r)}`,
    ordre: (r) => [rangDuPanneau(r.panneau_id), 1, r.ordre ?? 0, r.rang],
  },
  // les consommables de l'onglet Ceinture (demande du propriétaire, 2026-10-17) : une potion sous le tableau de sa famille (« Ceinture › Fioles »), dans
  // l'ordre de l'onglet (famille, page, palier) ; son nom et son prix (sa ressource), son niveau et son effet (sa ligne de potion) ; ni création ni
  // suppression depuis le site
  {
    table: 'ressource', domaine: 'equipement', cle: ['id'], genre: 'Potion', filtre: (r) => r.genre === 'potion',
    // les colonnes que l'onglet montre et modifie (ni la description ni le reste de la ressource)
    colonnes: [{ colonne: 'nom', libelle: 'Nom' }, { colonne: 'prix_brut', libelle: 'Prix' }],
    groupe: (r, x) => tableauDeLaPotion(x.ligne('potion', r.id)), entite: (r) => r.nom, ordre: (r, x) => ordreDeLaPotion(r.id, x),
  },
  {
    table: 'potion', domaine: 'equipement', cle: ['ressource_id'], colonnes: colonnesDe('potion'), genre: 'Potion', detail: true,
    groupe: (r) => tableauDeLaPotion(r), entite: (r, x) => x.nom('ressource', r.ressource_id), ordre: (r, x) => ordreDeLaPotion(r.ressource_id, x),
    valeur: (colonne, v, x) => (colonne === 'niveau_id' && v ? x.nom('niveau_alchimie', v) : v),
  },
  // la page des composants (migration 0040) : monnaies, puis les ressources par tableau (matériaux, gemmes et leurs prix, bois, ingrédients d'alchimie,
  // objets de l'onglet « Équipement inventaire ») ; les potions, livres et parchemins (consommables) n'en sont pas
  {
    table: 'monnaie', domaine: 'composants', cle: ['id'], colonnes: colonnesDe('monnaie'), genre: 'Monnaie',
    groupe: () => 'Monnaie', entite: (r) => r.nom, ordre: (r) => [0, r.valeur_rf ?? 0],
  },
  {
    table: 'ressource', domaine: 'composants', cle: ['id'], colonnes: colonnesDe('ressource'), genre: 'Composant', filtre: (r) => GROUPES_DE_COMPOSANT[r.genre] !== undefined,
    groupe: (r) => (['produit', 'materiel'].includes(r.genre) && r.section ? `${GROUPES_DE_COMPOSANT[r.genre]} › ${r.section}` : GROUPES_DE_COMPOSANT[r.genre]),
    entite: (r) => r.nom, ordre: (r) => [1, Object.keys(GROUPES_DE_COMPOSANT).indexOf(r.genre), r.section ?? '', r.ordre ?? 0],
  },
  // un matériau (décision R62 : la page « Composants » en est la seule source) : son type, ses effets sur une arme
  {
    table: 'materiau', domaine: 'composants', cle: ['ressource_id'], colonnes: colonnesDe('materiau'), genre: 'Matériau', detail: true,
    groupe: () => GROUPES_DE_COMPOSANT.materiau, entite: (r, x) => x.nom('ressource', r.ressource_id), ordre: (r, x) => [1, 0, '', x.ordre('ressource', r.ressource_id)],
  },
  {
    table: 'materiau_arme', domaine: 'composants', cle: ['ressource_id'], colonnes: colonnesDe('materiau_arme'), genre: 'Matériau',
    groupe: () => GROUPES_DE_COMPOSANT.materiau, entite: (r, x) => x.nom('ressource', r.ressource_id), ordre: (r, x) => [1, 0, '', x.ordre('ressource', r.ressource_id)],
  },
  {
    table: 'gemme', domaine: 'composants', cle: ['ressource_id'], colonnes: colonnesDe('gemme'), genre: 'Gemme', detail: true,
    groupe: () => GROUPES_DE_COMPOSANT.gemme, entite: (r, x) => x.nom('ressource', r.ressource_id), ordre: (r, x) => [1, 1, '', x.ordre('ressource', r.ressource_id)],
  },
  {
    table: 'ingredient_alchimie', domaine: 'composants', cle: ['ressource_id'], colonnes: colonnesDe('ingredient_alchimie'), genre: 'Ingrédient', detail: true,
    groupe: () => GROUPES_DE_COMPOSANT.ingredient_alchimie, entite: (r, x) => x.nom('ressource', r.ressource_id),
    ordre: (r, x) => [1, 3, x.ligne('ressource', r.ressource_id)?.section ?? '', x.ordre('ressource', r.ressource_id)],
  },
  // les onglets de la page des composants (migration 0057) : le nom d'un onglet et sa note, après les composants ; à leur première livraison, une ligne
  {
    table: 'composant_onglet', domaine: 'composants', cle: ['id'], colonnes: colonnesDe('composant_onglet'), genre: 'Onglet',
    groupe: () => 'Onglets', entite: (r) => r.titre, ordre: (r) => [2, r.ordre ?? 0], resume: (n) => `${n} onglets de la page « Composants »`,
  },
  // la chronologie (migration 0043) : un événement (date, titre, Impact, lieu) ; ses blocs de description sous lui (un bloc d'un événement ajouté ou retiré est
  // dit par l'événement : `suit`) ; ses catégories en ensemble (comparerCategoriesDesEvenements)
  {
    table: 'evenement', domaine: 'chronologie', cle: ['id'], colonnes: colonnesDe('evenement'), genre: 'Événement',
    groupe: () => null, entite: (r) => r.titre, ordre: (r) => ordreDEvenement(r), resume: (n) => `${n} événements de la chronologie`,
    valeur: (colonne, v) => (colonne === 'epoque' ? libelleDeChoix(EPOQUES_SAISIE, v) : colonne === 'portee' && v ? libelleDeChoix(PORTEES_SAISIE, v) : v),
  },
  {
    table: 'evenement_extrait', domaine: 'chronologie', cle: ['evenement_id', 'rang'], colonnes: colonnesDe('evenement_extrait'), genre: 'Description',
    suit: (r, x) => !x.dans('ref', 'evenement', r.evenement_id) || !x.dans('dev', 'evenement', r.evenement_id),
    groupe: (r, x) => x.ligne('evenement', r.evenement_id)?.titre ?? r.evenement_id, entite: (r, x) => `${x.ligne('evenement', r.evenement_id)?.titre ?? r.evenement_id} › description ${r.rang}`,
    ordre: (r, x) => [...ordreDEvenement(x.ligne('evenement', r.evenement_id) ?? {}), 1, r.rang], resume: (n) => `${n} descriptions d’événements`,
    valeur: (colonne, v, x) => (colonne === 'page_id' && v ? x.ligne('page', v)?.titre ?? v : v),
  },
  // les catégories de la chronologie (migration 0043, bouton « Catégories » sur le site de dev) : ajoutée, renommée, retirée (de tous ses événements)
  {
    table: 'categorie_chronologie', domaine: 'chronologie', cle: ['id'], colonnes: colonnesDe('categorie_chronologie'), genre: 'Catégorie',
    groupe: () => 'Catégories', entite: (r) => r.libelle, ordre: (r) => [-1, r.libelle_cle], resume: (n) => `${n} catégories de la chronologie`,
  },
  // le vocabulaire des mots-clés (migration 0043, le Glossaire sur le site de dev) : ajouté, renommé, retiré (de toutes les pages) ; ordonné par clé
  // (migration 0113 : le libellé n'est plus unique). R309 (l'ancrage : un mot-clé par page, par sort et par type de sort) : un mot-clé ancré à un élément ne fait
  // pas de ligne à lui. Créé, il est dit par la ligne condensée de comparerLesMotsClesAncres (`suit`) ; renommé en même temps que son élément (le mot-clé en
  // suit le nom), il est dit par celui de l'élément (`dejaDit`) ; renommé sans que son élément change, ou sans élément, il garde sa ligne. R316 (choix 9) : son
  // adresse qui suit celle d'une page renommée (ancré ou menant à une section de la page) est dite par la ligne de la page. Chantier 3 : un mot-clé de
  // notion (sans élément dans la production) qui reçoit sa page voit son adresse devenir celle de la page : une ligne « Lien » par notion serait une
  // répétition de la ligne condensée (`dejaDit`, colonne `url`) ; sa définition corrigée par un lot (R309 (17)) garde sa ligne. Chantier 4 (migration 0136) :
  // `libelle`, `url`, `description`, `couleur` et `icone` sont lus dans la structure de chaque base (colonnes du mot-clé en production, élément du mot-clé
  // sur le site de dev : serveur/notes-de-version.mjs#lireTables) ; une valeur seulement déplacée du mot-clé vers sa page ou son repère est la même des
  // deux côtés et ne fait pas de ligne.
  {
    table: 'mot_cle', domaine: 'mots-cles', cle: ['id'], colonnes: colonnesDe('mot_cle'), genre: 'Mot-clé',
    groupe: () => null, entite: (r) => r.libelle, ordre: (r) => [r.cle ?? r.libelle_cle ?? ''], resume: (n) => `${n} mots-clés`,
    suit: (r, x) => x.ancres(r.id).length > 0,
    dejaDit: (colonne, r, avant, x) => (colonne === 'libelle' && x.elementRenomme(r.id)) || (colonne === 'url' && (x.adresseSuivie(avant.url, r.url) || x.pageDeNotionAjoutee(r.id))),
  },
  // les catégories des mots-clés (migration 0113, décision R232 (5)) : ajoutée, renommée, retirée
  {
    table: 'categorie_mot_cle', domaine: 'mots-cles', cle: ['id'], colonnes: colonnesDe('categorie_mot_cle'), genre: 'Catégorie',
    groupe: () => 'Catégories', entite: (r) => r.libelle, ordre: (r) => [-1, r.libelle_cle], resume: (n) => `${n} catégories de mots-clés`,
  },
];

/**
 * Le nom de l'onglet d'un panneau de règles (son id est l'ancre de l'onglet ou du sous-onglet : lib/equipement.mjs ; un sous-onglet de la ceinture :
 * « Ceinture › Bâtons magiques »), sinon son id ; et sa place parmi les onglets (un sous-onglet : celle de l'onglet Ceinture).
 */
const ONGLET_DE_LA_CEINTURE = PAGES_DE_L_EQUIPEMENT.find((o) => o.id === 'ceinture');
const ongletDuPanneau = (id) => {
  const onglet = PAGES_DE_L_EQUIPEMENT.find((o) => o.id === id);
  if (onglet) return onglet.nom;
  const sous = SOUS_ONGLETS_DE_LA_CEINTURE.find((o) => o.id === id);
  return sous ? `${ONGLET_DE_LA_CEINTURE?.nom ?? 'Ceinture'} › ${sous.nom}` : String(id);
};
const rangDuPanneau = (id) => {
  const i = PAGES_DE_L_EQUIPEMENT.findIndex((o) => o.id === (SOUS_ONGLETS_DE_LA_CEINTURE.some((s) => s.id === id) ? ONGLET_DE_LA_CEINTURE?.id : id));
  return i < 0 ? PAGES_DE_L_EQUIPEMENT.length : i;
};

/** Le tableau de l'onglet Ceinture d'une potion (sa ligne de la table potion) : « Ceinture › Fioles » (lib/ceinture-db.mjs#FAMILLES_DE_LA_CEINTURE). */
const tableauDeLaPotion = (potion) => {
  const f = FAMILLES_DE_LA_CEINTURE.find((x) => x.famille === potion?.famille);
  return `${ONGLET_DE_LA_CEINTURE?.nom ?? 'Ceinture'} › ${f?.titre ?? potion?.famille ?? 'Consommables'}`;
};
/** La place d'une potion dans la note : l'onglet Ceinture, après ses panneaux de règles, puis le tableau de sa famille, sa page, son palier. */
const ordreDeLaPotion = (id, x) => {
  const p = x.ligne('potion', id);
  const f = FAMILLES_DE_LA_CEINTURE.findIndex((y) => y.famille === p?.famille);
  return [rangDuPanneau(ONGLET_DE_LA_CEINTURE?.id), 2, f < 0 ? FAMILLES_DE_LA_CEINTURE.length : f, x.ligne('ressource', id)?.page_id ?? '', p?.rang ?? 0, String(id)];
};

/** Mots au plus dans le nom d'un bloc sans titre (nomDuBloc). */
const MOTS_DU_NOM = 6;

/**
 * Le texte d'un bloc de Markdown réduit à ses premiers mots (MOTS_DU_NOM, « … » s'il y en a d'autres) : sans balises du glossaire (le texte affiché, le
 * libellé du mot-clé pour une balise sans texte ou en mode complet : `vocabulaire` sans définitions), sans liens ni mise en forme ni marques de début de ligne.
 */
export function premiersMots(markdown, vocabulaire = null, n = MOTS_DU_NOM) {
  const t = String(texteSansBalises(String(markdown ?? ''), vocabulaire) ?? '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<(https?:[^>\s]+)>/g, '$1')
    .replace(/\{couleur:[^}\s]+\}/g, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|>[ \t]?|[-+*][ \t]+|\d+[.)][ \t]+)/gm, '')
    .replace(/(?<!\\)(?:\*+|~~|`+)/g, '')
    .replace(/(?<![\\\p{L}\p{N}])_+|(?<!\\)_+(?![\p{L}\p{N}])/gu, '')
    .replace(/\\(.)/g, '$1')
    .replace(/(^|\s)(?:\||:?-{3,}:?)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const mots = t ? t.split(' ') : [];
  return mots.length > n ? `${mots.slice(0, n).join(' ')}…` : mots.join(' ');
}

/** L'ordre de lecture d'un événement dans une note : époque, année, rang (lib/chronologie.mjs#ordonner). */
const ordreDEvenement = (e) => [EPOQUES_SAISIE.findIndex((x) => x.valeur === e.epoque), e.annee ?? 0, e.rang ?? 0];

/**
 * Les éléments qu'un mot-clé ancre (R309 : colonne `mot_cle_id` de la page, du sort, du type de sort), et la colonne de leur nom : le mot-clé en suit le nom
 * (titre de la page, nom du sort) ; un type de sort n'a pas de nom, son code est le même dans les deux bases.
 */
const ELEMENTS_ANCRES = Object.freeze([{ table: 'page', nom: 'titre' }, { table: 'sort', nom: 'nom' }, { table: 'type_sort', nom: null }]);

/** Contexte de nommage : noms et ordres lus d'abord dans dev, puis dans la référence (entité retirée). */
function contexte(ref, dev) {
  const index = (base) => ({
    ...Object.fromEntries(['magie', 'classe', 'specialite', 'race', 'categorie_classe', 'peuple', 'caracteristique', 'monstre_espece', 'monstre',
      'arme_famille', 'arme', 'arme_type', 'ressource', 'evenement', 'categorie_chronologie', 'mot_cle', 'categorie_mot_cle', 'page', 'monstre_capacite_commune', 'bouclier_classe',
      'bouclier_poids', 'panneau_regles', 'niveau_alchimie', 'sort', 'type_sort', 'capacite', 'race_don', 'posture', ...TABLES_POUR_NOMMER]
      .map((t) => [t, parId(lignesDe(base, t))])),
    // la tranche de score du butin, par rang (migration 0150 : le score « min-max » ne se stocke plus sur chaque case)
    tranche: new Map((lignesDe(base, 'monstre_butin_tranche') ?? []).map((t) => [t.rang, t])),
    // la ligne de potion d'une ressource (consommables de l'onglet Ceinture) : clé ressource_id
    potion: new Map((lignesDe(base, 'potion') ?? []).map((p) => [p.ressource_id, p])),
    // la place d'une capacité sur une carte : clé « monstre_id \u0000 rang »
    monstre_capacite: indexer(lignesDe(base, 'monstre_capacite'), ['monstre_id', 'rang']),
  });
  const d = index(dev);
  const r = index(ref);
  const ligne = (table, id) => d[table].get(id) ?? r[table].get(id) ?? null;
  // les capacités communes de chaque nom (production et dev réunies) : deux du même nom (« Anti-mal » +5 et +8 : décision R68) se nomment avec leur id
  const capacitesParNom = new Map();
  for (const c of [...r.monstre_capacite_commune.values(), ...d.monstre_capacite_commune.values()]) {
    if (!capacitesParNom.has(c.nom_cle)) capacitesParNom.set(c.nom_cle, new Set());
    capacitesParNom.get(c.nom_cle).add(c.id);
  }
  // les mots-clés des deux bases (dev d'abord), sans leurs définitions : une balise du glossaire se lit par son texte ou son libellé (nomDuBloc)
  const vocabulaire = vocabulaireDesMotsCles([...d.mot_cle.values(), ...[...r.mot_cle.values()].filter((m) => !d.mot_cle.has(m.id))]
    .map((m) => ({ id: m.id, libelle: m.libelle, cle: m.cle ?? m.libelle_cle, description: '' })));
  const entetes = (base) => indexer(lignesDe(base, 'race_don_tableau_colonne'), ['race_id', 'rang']);
  const cellules = (base) => indexer(lignesDe(base, 'race_don_tableau_cellule'), ['race_id', 'ligne', 'colonne']);
  const tetes = [entetes(dev), entetes(ref)];
  const cases = [cellules(dev), cellules(ref)];
  const trouver = (maps, cle) => maps.map((m) => m.get(cle)).find(Boolean) ?? null;
  // R309 : les éléments de dev que chaque mot-clé ancre (colonne `mot_cle_id`, absente d'une base d'avant la migration 0131), dans l'ordre de ELEMENTS_ANCRES
  const ancres = new Map();
  for (const { table } of ELEMENTS_ANCRES) {
    for (const l of lignesDe(dev, table) ?? []) {
      if (l.mot_cle_id === null || l.mot_cle_id === undefined) continue;
      if (!ancres.has(l.mot_cle_id)) ancres.set(l.mot_cle_id, []);
      ancres.get(l.mot_cle_id).push({ table, id: l.id, ligne: l });
    }
  }
  // R316 : l'adresse dans la production → l'adresse dans dev, des pages dont le segment d'adresse (`slug_adresse`, absent d'une base d'avant la migration 0133) a changé
  let deplacees = null;
  const adressesDeplacees = () => {
    if (deplacees) return deplacees;
    deplacees = new Map();
    for (const [id, apres] of d.page) {
      const avant = r.page.get(id);
      if (avant && !pareil(avant.slug_adresse ?? null, apres.slug_adresse ?? null)) deplacees.set(adresseDeLaPage(id, avant.slug_adresse ?? null), adresseDeLaPage(id, apres.slug_adresse ?? null));
    }
    return deplacees;
  };
  return {
    /** R316 (choix 9) : l'adresse d'un mot-clé a-t-elle suivi celle de sa page renommée (lib/adresses-db.mjs#adresseQuiSuit) ? La ligne de la page le dit. */
    adresseSuivie: (avant, apres) => {
      if (typeof avant !== 'string' || typeof apres !== 'string') return false;
      const nouvelles = adressesDeplacees();
      const quittee = nouvelles.has(avant) ? avant : cheminDeLAdresse(avant);
      return nouvelles.has(quittee) && adresseQuiSuit(avant, { quittee, adresse: nouvelles.get(quittee) }) === apres;
    },
    /** Les éléments de dev (page, sort, type de sort) que le mot-clé ancre : { table, id, ligne }, aucun s'il n'ancre rien. */
    ancres: (motCleId) => ancres.get(motCleId) ?? [],
    /** L'élément que le mot-clé ancre a-t-il changé de nom entre la production et dev (le mot-clé en suit le nom : un titre de page, le nom d'un sort) ? */
    elementRenomme: (motCleId) => (ancres.get(motCleId) ?? []).some(({ table, id }) => {
      const colonne = ELEMENTS_ANCRES.find((e) => e.table === table).nom;
      const avant = r[table].get(id);
      const apres = d[table].get(id);
      return Boolean(colonne && avant && apres && !pareil(avant[colonne], apres[colonne]));
    }),
    /**
     * Chantier 3 : une page de notion a-t-elle été ajoutée à ce mot-clé ? Une page de dev absente de la production, du guide, hors du plan (lib/livres.mjs#estHorsDuPlan),
     * qui n'est pas un exemple, dont `mot_cle_id` est ce mot-clé, lequel existait dans la production (une notion née avec son mot-clé n'est pas comptée).
     */
    pageDeNotionAjoutee: (motCleId) => r.mot_cle.has(motCleId) && (ancres.get(motCleId) ?? []).some(({ table, id, ligne: p }) => table === 'page'
      && !r.page.has(id) && p.type === 'guide' && p.statut !== 'example' && estHorsDuPlan(id)),
    /** L'élément existait-il dans la production ? Un type de sort aussi quand sa table manque (production d'avant la 0131) : son code existait déjà. */
    elementExistait: ({ table, id }) => (table === 'type_sort' && !lignesDe(ref, 'type_sort')) || r[table].has(id),
    ligne,
    /** La ligne existe-t-elle dans la base de production (`ref`) ou de dev (`dev`) ? */
    dans: (cote, table, id) => (cote === 'ref' ? r : d)[table].has(id),
    nom: (table, id) => {
      const l = ligne(table, id);
      return l?.nom ?? l?.libelle ?? (id ? String(id) : null);
    },
    ordre: (table, id) => ligne(table, id)?.ordre ?? 0,
    /** Le score « min-max » de la tranche `rang` du butin (dev d'abord) ; celui qu'une case d'une base d'avant la migration 0150 porte (`brut`) à défaut. */
    score: (rang, brut = null) => {
      const t = d.tranche.get(rang) ?? r.tranche.get(rang);
      return t ? `${t.score_min}-${t.score_max}` : brut ?? String(rang);
    },
    /** Le nom d'une capacité de monstre commune, suivi de son identifiant si une autre porte le même nom (`l` : sa ligne, si on l'a). */
    capacite: (id, l = ligne('monstre_capacite_commune', id)) => {
      if (!l) return id ? String(id) : null;
      return (capacitesParNom.get(l.nom_cle)?.size ?? 0) > 1 ? `${l.nom} (${l.id})` : l.nom;
    },
    ordreClasse: (id) => {
      const c = ligne('classe', id);
      return [ligne('categorie_classe', c?.categorie_id)?.ordre ?? 0, c?.ordre ?? 0];
    },
    /**
     * La place d'une race dans la note : celle de la liste des races (rang_liste, migration 0092 : le menu latéral et /races/), lue dans dev d'abord ;
     * à défaut (une race sans rang, ou une base d'avant la 0092 : une race retirée que seule la production a), l'ordre du code (ORDRE_DES_RACES),
     * puis après toutes, par race.ordre.
     */
    ordreRace: (id) => {
      const l = ligne('race', id);
      if (typeof l?.rang_liste === 'number') return l.rang_liste;
      const i = ORDRE_DES_RACES.indexOf(id);
      return i < 0 ? 1000 + (l?.ordre ?? 0) : i + 1;
    },
    /**
     * Le nom d'un bloc de panneau de règles : le titre d'une tuile, sinon ses premiers mots entre guillemets (« Toutes les armes ont de base… ») ; une
     * tuile qui n'est qu'une balise du glossaire (« {{recharge-longue:}} ») : le libellé du mot-clé. Jamais son rang (une clé interne).
     */
    nomDuBloc: (b) => {
      if (b.titre) return b.titre;
      const seule = /^\{\{[^{}\n]+\}\}$/.test(String(b.texte ?? '').trim());
      const mots = premiersMots(b.texte, vocabulaire);
      if (!mots) return Number(b.tuile) === 1 ? 'tuile sans texte' : 'bloc sans texte';
      return seule ? mots : `« ${mots} »`;
    },
    // une case du tableau en panneaux : « Feu × Compétence » (première case de sa ligne × en-tête de sa colonne)
    caseDuTableau: (c) => {
      const tete = trouver(tetes, `${c.race_id}\u0000${c.colonne}`)?.libelle ?? `colonne ${c.colonne}`;
      const premiere = c.colonne === 1 ? null : trouver(cases, `${c.race_id}\u0000${c.ligne}\u00001`)?.valeur;
      return premiere ? `${premiere} × ${tete}` : `ligne ${c.ligne} × ${tete}`;
    },
  };
}

/** Une ligne de la liste, avec son sens (couleur). */
function ligneDeNote({ def, domaine, groupe, entite, ordre, champ, colonne, nature, avant, apres, cle }) {
  // un champ rempli ou vidé a aussi son sens (effet secondaire ajouté = amélioration, R29) ; une entité ajoutée ou retirée est neutre
  const s = colonne ? sensDuChangement(def.table, colonne, avant, apres) : { sens: 'neutre', parties: null };
  return {
    domaine, groupe: groupe ?? null, entite, champ: champ ?? null, nature, avant: texte(avant), apres: texte(apres), sens: s.sens,
    parties: s.parties?.length ? s.parties : null, table_nom: def.table, cle: cleTriee(cle), colonne: colonne ?? null, ordre,
  };
}

/** Les lignes d'une table : entités ajoutées, retirées, champs modifiés (colonnes absentes d'un côté : valeur ajoutée ou retirée). */
function comparerTable(def, ref, dev, x) {
  const refRows = lignesDe(ref, def.table);
  const devRows = lignesDe(dev, def.table);
  if (!devRows && !refRows) return [];
  const garder = (rows) => (rows ?? []).filter((r) => !def.filtre || def.filtre(r));
  const a = indexer(garder(refRows), def.cle);
  const b = indexer(garder(devRows), def.cle);
  const colonnesRef = refRows?.[0] ? new Set(Object.keys(refRows[0])) : null;
  const sortie = [];
  const decrire = (r) => {
    const domaine = typeof def.domaine === 'function' ? def.domaine(r) : def.domaine;
    return { def, domaine, groupe: def.groupe(r, x), entite: def.entite(r, x) || '—', ordre: def.ordre(r, x), cle: Object.fromEntries(def.cle.map((c) => [c, r[c]])) };
  };
  // un contenu entièrement nouveau : une ligne, pas une par entité
  if (def.resume && !a.size && b.size > 1) {
    const domaine = typeof def.domaine === 'function' ? def.domaine([...b.values()][0]) : def.domaine;
    return [ligneDeNote({ def, domaine, groupe: null, entite: def.resume(b.size), ordre: [-1], champ: null, nature: 'ajoute', avant: null, apres: def.resume(b.size), cle: {} })];
  }
  for (const [k, r] of b) {
    const avant = a.get(k);
    // décrite (groupe, entité, ordre) seulement si elle donne une ligne : une entité inchangée n'est jamais rangée (une page du guide inchangée ne
    // demande pas le plan des onglets, lib/livres.mjs#placeDansLeGuide)
    let decrite = null;
    const base = () => (decrite ??= decrire(r));
    if (!avant) {
      if (def.detail || def.suit?.(r, x)) continue; // dit par l'entité qui la porte
      if (def.vide?.(r)) continue; // une ligne vide, absente de la production : rien n'est ajouté
      // une table absente de la production (schéma plus ancien) : l'entité existait peut-être, mais pas ce contenu ; on le dit ajouté
      sortie.push(ligneDeNote({ ...base(), champ: refRows ? null : def.genre, nature: 'ajoute', avant: null, apres: def.entite(r, x) }));
      continue;
    }
    def.colonnes.forEach(({ colonne, libelle }, i) => {
      const absente = colonnesRef && !colonnesRef.has(colonne);
      const lire = (v, ligne) => (def.valeur ? def.valeur(colonne, v, x, ligne) : v);
      const v1 = lire(absente ? null : avant[colonne], avant);
      const v2 = lire(r[colonne], r);
      if (pareil(v1, v2)) return;
      if (def.dejaDit?.(colonne, r, avant, x)) return;
      const nature = texte(v1) === null ? 'ajoute' : texte(v2) === null ? 'retire' : 'modifie';
      sortie.push(ligneDeNote({ ...base(), ordre: [...base().ordre, i], champ: libelle, colonne, nature, avant: v1, apres: v2 }));
    });
  }
  for (const [k, r] of a) {
    if (b.has(k) || def.detail || def.suit?.(r, x) || def.vide?.(r)) continue;
    sortie.push(ligneDeNote({ ...decrire(r), champ: devRows ? null : def.genre, nature: 'retire', avant: def.entite(r, x), apres: null }));
  }
  return sortie;
}

/** Magies innées d'une race (la liste de l'onglet si elle en a une, sinon la matrice : décisions R11, R8), comme la page de la race. */
function magiesInnees(base, x) {
  const parRace = new Map();
  // la liste de l'onglet est une colonne de la matrice (race_magie.rang_onglet, 0162) ; aLaStructureDe0163 y ramène une base d'avant
  const matrice = lignesDe(base, 'race_magie');
  const onglet = (matrice ?? []).filter((l) => l.rang_onglet !== null && l.rang_onglet !== undefined);
  const ajouter = (race, magie) => {
    if (!parRace.has(race)) parRace.set(race, new Set());
    parRace.get(race).add(magie);
  };
  const avecOnglet = new Set((onglet ?? []).map((l) => l.race_id));
  for (const l of onglet ?? []) ajouter(l.race_id, l.magie_id);
  for (const l of matrice ?? []) if (l.accessible === 1 && !avecOnglet.has(l.race_id)) ajouter(l.race_id, l.magie_id);
  for (const r of lignesDe(base, 'race') ?? []) if (!parRace.has(r.id)) parRace.set(r.id, new Set());
  const nommer = (ids) => [...ids].sort((p, q) => x.ordre('magie', p) - x.ordre('magie', q)).map((id) => x.nom('magie', id)).join(', ');
  return { parRace, nommer };
}

function comparerMagiesInnees(ref, dev, x) {
  if (!lignesDe(dev, 'race')) return [];
  const a = magiesInnees(ref, x);
  const b = magiesInnees(dev, x);
  const sortie = [];
  const def = { table: 'race_magie' };
  for (const [race, magies] of b.parRace) {
    const avant = a.parRace.get(race);
    if (!avant) continue; // race ajoutée : déjà dite par la table race
    const v1 = a.nommer(avant);
    const v2 = b.nommer(magies);
    if (v1 === v2) continue;
    sortie.push(ligneDeNote({
      def, domaine: 'races', groupe: x.nom('race', race), entite: x.nom('race', race), ordre: [x.ordreRace(race), 5], champ: 'Magies innées',
      colonne: null, nature: v1 ? (v2 ? 'modifie' : 'retire') : 'ajoute', avant: v1 || null, apres: v2 || null, cle: { race_id: race },
    }));
  }
  return sortie;
}

/** Les dons qui portent des bonus chiffrés (don_bonus, R502) : la colonne du bonus qui cite chacun, et la définition qui le range et le nomme dans la note. */
const DONS_A_BONUS = Object.freeze([
  { colonne: 'capacite_id', def: DEFINITIONS.find((d) => d.table === 'capacite') },
  { colonne: 'race_don_id', def: DEFINITIONS.find((d) => d.table === 'race_don') },
  {
    colonne: 'entree_id',
    def: {
      table: 'classe_annexe_entree', domaine: 'classes', groupe: (r, x) => x.nom('classe', r.classe_id), entite: (r) => `Entrée du tableau annexe ${r.nom ?? r.id}`,
      ordre: (r, x) => [...x.ordreClasse(r.classe_id), 3, x.ordre('magie', r.magie_id), r.rang ?? 0],
    },
  },
]);

/**
 * Les bonus chiffrés des dons (don_bonus, migration 0198), sous leur don et après ses champs : « Bonus : Armure magique (AM) de base +5 ». Chacun se dit en entier
 * (lib/don-bonus.mjs#texteDuBonus), pas colonne par colonne, et sans couleur (R29 n'en donne pas à un bonus). Un bonus ajouté ou retiré avec son don est dit
 * par le don (une entrée du tableau annexe exceptée) ; passé d'un don à un autre, il est retiré de l'un et ajouté à l'autre.
 */
function comparerBonusDesDons(ref, dev, x) {
  const donDe = (r) => DONS_A_BONUS.find((d) => r[d.colonne]);
  // appariés d'abord par don et par tout ce qui distingue deux de ses bonus (un bonus retiré puis remis à l'identique change de numéro, pas de sens), puis par numéro
  const restent = [ref, dev].map((base) => new Set(lignesDe(base, 'don_bonus')));
  const paires = [];
  for (const par of [['cible', 'arme_famille_id', 'arme_genre', 'condition', 'posture_id', 'mesure', 'zone', 'type_degats_id'], ['id']]) {
    const cle = (r) => JSON.stringify([...DONS_A_BONUS.map((d) => r[d.colonne] ?? null), ...par.map((c) => r[c] ?? null)]);
    const nouveaux = new Map([...restent[1]].map((r) => [cle(r), r]));
    for (const avant of [...restent[0]]) {
      const apres = nouveaux.get(cle(avant));
      if (!apres) continue;
      paires.push([avant, apres]);
      restent[0].delete(avant);
      restent[1].delete(apres);
    }
  }
  paires.push(...[...restent[0]].map((r) => [r, null]), ...[...restent[1]].map((r) => [null, r]));
  const typeDe = (id) => (id ? nomDuTypeDeDegats(id, x.nom('magie', x.ligne('type_degats', id)?.magie_id)) : null);
  const enClair = (r) => (r ? texteDuBonus(r, { famille: x.nom('arme_famille', r.arme_famille_id), posture: x.nom('posture', r.posture_id), type: typeDe(r.type_degats_id) }) : null);
  const sortie = [];
  for (const [ancien, nouveau] of paires) {
    const r = nouveau ?? ancien;
    const { colonne, def } = donDe(r);
    // une entrée du tableau annexe neuve ou partie n'est qu'une « autre table », que la note publiée ne lit pas : son bonus se dit quand même
    if (def.table !== 'classe_annexe_entree' && x.dans('ref', def.table, r[colonne]) !== x.dans('dev', def.table, r[colonne])) continue;
    const [avant, apres] = [enClair(ancien), enClair(nouveau)];
    if (avant === apres) continue;
    const don = x.ligne(def.table, r[colonne]) ?? { id: r[colonne] };
    sortie.push(ligneDeNote({
      def: { table: 'don_bonus' }, domaine: def.domaine, groupe: def.groupe(don, x), entite: def.entite(don, x), ordre: [...def.ordre(don, x), 99, r.id],
      champ: 'Bonus', colonne: null, nature: avant ? (apres ? 'modifie' : 'retire') : 'ajoute', avant, apres, cle: { id: r.id },
    }));
  }
  return sortie;
}

/**
 * Les catégories d'un événement de la chronologie (migration 0043), dites en ensemble : « Catégories : Guerre → Guerre, Fondation » (aucune : sans
 * catégorie). Un événement ajouté ou retiré est dit par la table evenement, une catégorie supprimée par la sienne (ses événements la perdent aussi :
 * dit ici) ; tant que la production n'a pas la chronologie, rien.
 */
function comparerCategoriesDesEvenements(ref, dev, x) {
  const devRows = lignesDe(dev, 'evenement_categorie');
  const refRows = lignesDe(ref, 'evenement_categorie');
  if (!devRows || !refRows) return [];
  const parEvenement = (rows) => {
    const m = new Map();
    for (const l of rows) (m.get(l.evenement_id) ?? m.set(l.evenement_id, []).get(l.evenement_id)).push(x.nom('categorie_chronologie', l.categorie_id));
    return m;
  };
  const a = parEvenement(refRows);
  const b = parEvenement(devRows);
  const dire = (noms) => (noms?.length ? [...noms].sort((p, q) => p.localeCompare(q, 'fr')).join(', ') : null);
  const sortie = [];
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    if (!x.dans('ref', 'evenement', id) || !x.dans('dev', 'evenement', id)) continue;
    const v1 = dire(a.get(id));
    const v2 = dire(b.get(id));
    if (v1 === v2) continue;
    const e = x.ligne('evenement', id);
    sortie.push(ligneDeNote({
      def: { table: 'evenement_categorie' }, domaine: 'chronologie', groupe: null, entite: e.titre, ordre: [...ordreDEvenement(e), 2], champ: 'Catégories',
      colonne: null, nature: v1 ? (v2 ? 'modifie' : 'retire') : 'ajoute', avant: v1, apres: v2, cle: { evenement_id: id },
    }));
  }
  return sortie;
}

/**
 * Les synonymes et les catégories d'un mot-clé (migrations 0113, 0115 ; décisions R232, R233 ; lues des deux structures, 0137 : lireTables), dits en une ligne chacun par mot-clé présent des deux
 * côtés quand ils changent : « Synonymes : IC, Action bonus → IC » (dans leur ordre), « Catégories : Règles → Règles, Combat » (par leur nom, dans l'ordre
 * de leur id). Un mot-clé ajouté ou retiré est dit par la table mot_cle. Neutre (R29 : un texte libre, un classement).
 */
function comparerSynonymesEtCategoriesDesMotsCles(ref, dev, x) {
  const sortie = [];
  const listes = [
    { table: 'mot_cle_synonyme', champ: 'Synonymes', lire: (rows) => [...rows].sort((p, q) => p.ordre - q.ordre || p.id - q.id).map((l) => [l.mot_cle_id, l.libelle]) },
    { table: 'mot_cle_categorie', champ: 'Catégories', lire: (rows) => [...rows].sort((p, q) => p.categorie_id - q.categorie_id).map((l) => [l.mot_cle_id, x.nom('categorie_mot_cle', l.categorie_id)]) },
  ];
  for (const { table, champ, lire } of listes) {
    const a = lignesDe(ref, table);
    const b = lignesDe(dev, table);
    if (!a || !b) continue;
    const parMotCle = (rows) => {
      const m = new Map();
      for (const [id, nom] of lire(rows)) (m.get(id) ?? m.set(id, []).get(id)).push(nom);
      return m;
    };
    const avant = parMotCle(a);
    const apres = parMotCle(b);
    for (const id of new Set([...avant.keys(), ...apres.keys()])) {
      if (!x.dans('ref', 'mot_cle', id) || !x.dans('dev', 'mot_cle', id)) continue;
      const v1 = avant.get(id)?.join(', ') || null;
      const v2 = apres.get(id)?.join(', ') || null;
      if (v1 === v2) continue;
      const m = x.ligne('mot_cle', id);
      sortie.push(ligneDeNote({
        def: { table }, domaine: 'mots-cles', groupe: null, entite: m.libelle, ordre: [m.cle ?? '', champ], champ, colonne: null,
        nature: v1 ? (v2 ? 'modifie' : 'retire') : 'ajoute', avant: v1, apres: v2, cle: { mot_cle_id: id },
      }));
    }
  }
  return sortie;
}

/** Les familles de la ligne des mots-clés ajoutés avec leur élément, dans l'ordre où elle les dit : « 690 capacités, 204 autres pages, 420 sorts, 8 types de sort ». */
const FAMILLES_DES_MOTS_CLES_ANCRES = Object.freeze([
  { id: 'capacites', un: 'capacité', plusieurs: 'capacités' },
  { id: 'pages', un: 'autre page', plusieurs: 'autres pages' },
  { id: 'sorts', un: 'sort', plusieurs: 'sorts' },
  { id: 'types', un: 'type de sort', plusieurs: 'types de sort' },
]);
/** La famille d'un élément ancré : les pages `capacites/…` (type `capacites`), les autres pages, les sorts, les types de sort. */
const familleDeLAncre = ({ table, ligne }) => (table === 'sort' ? 'sorts' : table === 'type_sort' ? 'types' : ligne.type === 'capacites' ? 'capacites' : 'pages');
/** Un nombre en français : « 1 322 » (une espace entre les milliers). */
const nombreEnFrancais = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/**
 * Les mots-clés ajoutés pour un élément qui existait déjà (R309 : l'ancrage donne un mot-clé à chaque page, sort et type de sort), dits en UNE ligne par
 * famille d'élément : « 1 322 mots-clés ajoutés : 690 capacités, 204 autres pages, 420 sorts, 8 types de sort » (les nombres viennent du calcul, une famille
 * absente n'est pas dite) ; neutre. Pas une ligne par mot-clé. Un mot-clé ajouté en même temps que son élément (page ou sort nouveau) n'a pas de ligne à lui :
 * celle de l'élément suffit (`suit` de la table mot_cle) ; un mot-clé sans élément garde la sienne. Rien ici quand la production n'a aucun mot-clé : la ligne
 * « N mots-clés » de la table (`resume`) dit tout.
 */
function comparerLesMotsClesAncres(ref, dev, x) {
  const motsDeDev = lignesDe(dev, 'mot_cle') ?? [];
  if (!lignesDe(ref, 'mot_cle')?.length && motsDeDev.length > 1) return [];
  const comptes = new Map();
  for (const m of motsDeDev) {
    if (x.dans('ref', 'mot_cle', m.id)) continue;
    const ancre = x.ancres(m.id).find((a) => x.elementExistait(a));
    if (ancre) comptes.set(familleDeLAncre(ancre), (comptes.get(familleDeLAncre(ancre)) ?? 0) + 1);
  }
  const total = [...comptes.values()].reduce((somme, n) => somme + n, 0);
  if (!total) return [];
  const familles = FAMILLES_DES_MOTS_CLES_ANCRES.filter((f) => comptes.get(f.id))
    .map((f) => `${nombreEnFrancais(comptes.get(f.id))} ${comptes.get(f.id) > 1 ? f.plusieurs : f.un}`);
  const dit = `${nombreEnFrancais(total)} ${total > 1 ? 'mots-clés ajoutés' : 'mot-clé ajouté'} : ${familles.join(', ')}`;
  return [ligneDeNote({
    def: { table: 'mot_cle' }, domaine: 'mots-cles', groupe: null, entite: dit, ordre: [-1], champ: null, nature: 'ajoute', avant: null, apres: dit, cle: {},
  })];
}

/**
 * Les pages de notion ajoutées à des mots-clés qui existaient (chantier 3 : chaque mot-clé sans élément reçoit sa page des Règles, hors menu), dites en UNE
 * ligne : « 156 pages de notion ajoutées » (le nombre vient du calcul, le singulier est accordé) ; neutre. Pas une ligne « Page du guide ajoutée » par page
 * (`suit` de la table page), pas une ligne « Lien » par mot-clé (`dejaDit` de la table mot_cle). Une notion née avec son mot-clé garde la ligne de sa page,
 * rangée sous le Glossaire (placeDeLaPage) ; la ligne ne dit rien des mots-clés ajoutés avec un élément (comparerLesMotsClesAncres).
 */
function comparerLesNotionsAjoutees(ref, dev, x) {
  const total = (lignesDe(dev, 'mot_cle') ?? []).filter((m) => x.pageDeNotionAjoutee(m.id)).length;
  if (!total) return [];
  const dit = `${nombreEnFrancais(total)} ${total > 1 ? 'pages de notion ajoutées' : 'page de notion ajoutée'}`;
  return [ligneDeNote({
    def: { table: 'mot_cle' }, domaine: 'mots-cles', groupe: null, entite: dit, ordre: [-1, 1], champ: null, nature: 'ajoute', avant: null, apres: dit, cle: {},
  })];
}

/**
 * L'ordre des blocs d'un panneau de règles (migration 0056), dit en une ligne par panneau quand les blocs présents des deux côtés ne se lisent plus dans
 * le même ordre : « Ordre des blocs : Dague · Arme de jet → Arme de jet · Dague », de la première à la dernière place qui diffère. La colonne `ordre`
 * n'est pas listée bloc par bloc : une tuile insérée en tête repousse les suivantes sans changer leur ordre de lecture (son ajout le dit, rien d'autre),
 * un bloc retiré non plus. Un panneau ajouté ou retiré est dit par la table panneau_regles.
 */
function comparerOrdreDesBlocs(ref, dev, x) {
  const a = lignesDe(ref, 'panneau_regles_bloc');
  const b = lignesDe(dev, 'panneau_regles_bloc');
  if (!a || !b) return [];
  const parPanneau = (rows) => {
    const m = new Map();
    for (const l of ordonnerBlocs(rows)) (m.get(l.panneau_id) ?? m.set(l.panneau_id, []).get(l.panneau_id)).push(l);
    return m;
  };
  const avant = parPanneau(a);
  const apres = parPanneau(b);
  const sortie = [];
  for (const [id, blocsDev] of apres) {
    const blocsRef = avant.get(id);
    if (!blocsRef) continue;
    const rangsRef = new Set(blocsRef.map((l) => l.rang));
    const rangsDev = new Set(blocsDev.map((l) => l.rang));
    const lus = blocsRef.filter((l) => rangsDev.has(l.rang));
    const nouveaux = blocsDev.filter((l) => rangsRef.has(l.rang));
    let debut = 0;
    while (debut < lus.length && lus[debut].rang === nouveaux[debut].rang) debut += 1;
    if (debut === lus.length) continue;
    let fin = lus.length - 1;
    while (fin > debut && lus[fin].rang === nouveaux[fin].rang) fin -= 1;
    // chaque bloc nommé d'après la base où il se lit (son titre a pu changer aussi : dit à part)
    const dire = (blocs) => blocs.slice(debut, fin + 1).map((l) => x.nomDuBloc(l)).join(' · ');
    sortie.push(ligneDeNote({
      def: { table: 'panneau_regles_bloc' }, domaine: 'equipement', groupe: ongletDuPanneau(id), entite: 'Panneau de règles', ordre: [rangDuPanneau(id), 0, 1],
      champ: 'Ordre des blocs', colonne: null, nature: 'modifie', avant: dire(lus), apres: dire(nouveaux), cle: { panneau_id: id },
    }));
  }
  return sortie;
}

/**
 * La partie d'une suite qui change d'ordre entre deux listes des mêmes éléments (`avant`, `apres` : des clés, dans leur ordre, réduites aux éléments
 * des deux côtés), de la première à la dernière place qui diffère : { avant, apres } (les clés de ces places), ou null si l'ordre est le même.
 */
function partieDeplacee(avant, apres) {
  let debut = 0;
  while (debut < avant.length && avant[debut] === apres[debut]) debut += 1;
  if (debut === avant.length) return null;
  let fin = avant.length - 1;
  while (fin > debut && avant[fin] === apres[fin]) fin -= 1;
  return { avant: avant.slice(debut, fin + 1), apres: apres.slice(debut, fin + 1) };
}

/** Le libellé d'une entrée du menu d'un onglet des Règles : le titre de sa page (dev d'abord), son libellé sinon (un lien, une entrée « bientôt »). */
const nomDEntree = (e, x) => (e.page_id ? x.ligne('page', e.page_id)?.titre ?? e.page_id : e.libelle ?? e.id);

/**
 * Le plan des Règles (tables regles_onglet, regles_onglet_entree : migration 0091 ; lot de l'édition des menus), dit en deux sortes de lignes, au domaine
 * du guide, sous l'onglet :
 *   - une page qui change d'onglet : « Onglet : Les combats → Exploration », sur la page (déplacée dans l'autre onglet), rangée comme elle ;
 *   - l'ordre d'un menu, une ligne par onglet dont les entrées présentes des deux côtés ne se lisent plus dans le même ordre : « Ordre du menu : A · B →
 *     B · A », de la première à la dernière place qui diffère (comme l'ordre des blocs d'un panneau). Une entrée ajoutée (une page créée) ou retirée (une
 *     page supprimée, ou partie dans un autre onglet) ne compte pas : sa page le dit ;
 *   - le titre d'un onglet (R319 (5) : la seule colonne de `regles_onglet` que le site modifie) : « Titre : Les combats → Combat », sous l'onglet renommé.
 * Rien tant que la production n'a pas le plan.
 */
function comparerPlanDesRegles(ref, dev, x) {
  const a = lignesDe(ref, 'regles_onglet_entree');
  const b = lignesDe(dev, 'regles_onglet_entree');
  const avantOnglets = lignesDe(ref, 'regles_onglet');
  const devOnglets = lignesDe(dev, 'regles_onglet');
  const onglets = new Map([...(avantOnglets ?? []), ...(devOnglets ?? [])].map((o) => [o.id, o]));
  const titreDOnglet = (id) => onglets.get(id)?.titre ?? id;
  const rangDOnglet = (id) => onglets.get(id)?.ordre ?? 0;
  const sortie = [];
  const titresAvant = new Map((avantOnglets ?? []).map((o) => [o.id, o.titre]));
  for (const o of devOnglets ?? []) {
    if (!titresAvant.has(o.id) || titresAvant.get(o.id) === o.titre) continue;
    sortie.push(ligneDeNote({
      def: { table: 'regles_onglet' }, domaine: 'guide', groupe: o.titre, entite: `Onglet « ${o.titre} »`, ordre: [rangDOnglet(o.id), -2], champ: 'Titre',
      colonne: 'titre', nature: 'modifie', avant: titresAvant.get(o.id), apres: o.titre, cle: { id: o.id },
    }));
  }
  if (!a || !b) return sortie;
  const avantParId = new Map(a.map((e) => [e.id, e]));
  for (const e of b) {
    const avant = avantParId.get(e.id);
    if (!e.page_id || !avant || avant.onglet_id === e.onglet_id) continue;
    const page = x.ligne('page', e.page_id);
    const place = placeDeLaPage(e.page_id);
    sortie.push(ligneDeNote({
      def: { table: 'regles_onglet_entree' }, domaine: 'guide', groupe: place.rubrique, entite: page?.titre ?? e.page_id,
      ordre: [place.rang, place.ordre ?? 999, page?.titre ?? e.page_id, 0], champ: 'Onglet', colonne: null, nature: 'modifie',
      avant: titreDOnglet(avant.onglet_id), apres: titreDOnglet(e.onglet_id), cle: { id: e.id },
    }));
  }
  const parOnglet = (rows) => {
    const m = new Map();
    for (const e of [...rows].sort((p, q) => p.rang - q.rang || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))) (m.get(e.onglet_id) ?? m.set(e.onglet_id, []).get(e.onglet_id)).push(e);
    return m;
  };
  const menusAvant = parOnglet(a);
  for (const [onglet, entrees] of parOnglet(b)) {
    const avant = menusAvant.get(onglet);
    if (!avant) continue;
    const ici = new Set(entrees.map((e) => e.id));
    const la = new Set(avant.map((e) => e.id));
    const partie = partieDeplacee(avant.filter((e) => ici.has(e.id)).map((e) => e.id), entrees.filter((e) => la.has(e.id)).map((e) => e.id));
    if (!partie) continue;
    const parId = new Map([...avant, ...entrees].map((e) => [e.id, e]));
    const dire = (ids) => ids.map((id) => nomDEntree(parId.get(id), x)).join(' · ');
    sortie.push(ligneDeNote({
      def: { table: 'regles_onglet_entree' }, domaine: 'guide', groupe: titreDOnglet(onglet), entite: `Menu « ${titreDOnglet(onglet)} »`,
      ordre: [rangDOnglet(onglet), -1], champ: 'Ordre du menu', colonne: null, nature: 'modifie', avant: dire(partie.avant), apres: dire(partie.apres),
      cle: { onglet_id: onglet },
    }));
  }
  return sortie;
}

/**
 * L'ordre de la liste des races (race.rang_liste, migration 0092 : le menu latéral des races, /races/ et le tableau des magies innées), en une ligne
 * quand les races des deux côtés ne s'y lisent plus dans le même ordre : « Ordre de la liste : Nain · Humain → Humain · Nain » (de la première à la
 * dernière place qui diffère ; tri `rang_liste IS NULL, rang_liste, nom`). Une race ajoutée ou retirée est dite par la table race. Rien tant que la
 * production n'a pas la colonne.
 */
function comparerOrdreDesRaces(ref, dev) {
  const a = lignesDe(ref, 'race');
  const b = lignesDe(dev, 'race');
  if (!a?.length || !b?.length || !('rang_liste' in a[0]) || !('rang_liste' in b[0])) return [];
  const trier = (rows) => [...rows].sort((p, q) => Number(p.rang_liste === null) - Number(q.rang_liste === null) || (p.rang_liste ?? 0) - (q.rang_liste ?? 0)
    || (p.nom < q.nom ? -1 : p.nom > q.nom ? 1 : 0));
  const ici = new Set(b.map((r) => r.id));
  const la = new Set(a.map((r) => r.id));
  const partie = partieDeplacee(trier(a).filter((r) => ici.has(r.id)).map((r) => r.id), trier(b).filter((r) => la.has(r.id)).map((r) => r.id));
  if (!partie) return [];
  const noms = new Map([...a, ...b].map((r) => [r.id, r.nom]));
  const dire = (ids) => ids.map((id) => noms.get(id)).join(' · ');
  return [ligneDeNote({
    def: { table: 'race' }, domaine: 'races', groupe: null, entite: 'Liste des races', ordre: [-1], champ: 'Ordre de la liste', colonne: null,
    nature: 'modifie', avant: dire(partie.avant), apres: dire(partie.apres), cle: {},
  })];
}

/** Relations entre peuples : « <peuple> voit <peuple> : Neutre → Haine » (sens R12 : la ligne voit la colonne). */
function comparerRelations(ref, dev, x) {
  const devRows = lignesDe(dev, 'relation_peuple');
  if (!devRows) return [];
  const echelles = new Map([...(lignesDe(ref, 'echelle_relation') ?? []), ...(lignesDe(dev, 'echelle_relation') ?? [])].map((e) => [e.id, e.libelle]));
  const a = indexer(lignesDe(ref, 'relation_peuple'), ['ligne_peuple_id', 'colonne_peuple_id']);
  const b = indexer(devRows, ['ligne_peuple_id', 'colonne_peuple_id']);
  const def = { table: 'relation_peuple' };
  const sortie = [];
  const peupleDe = (id) => x.nom('peuple', id);
  const raceDuPeuple = (id) => {
    const p = [lignesDe(dev, 'peuple'), lignesDe(ref, 'peuple')].map((rows) => (rows ?? []).find((l) => l.id === id)).find(Boolean);
    return p?.race_id ?? null;
  };
  const ligne = (r, nature, v1, v2) => {
    const race = raceDuPeuple(r.ligne_peuple_id);
    sortie.push(ligneDeNote({
      def, domaine: 'races', groupe: race ? x.nom('race', race) : 'Relations entre peuples', entite: `${peupleDe(r.ligne_peuple_id)} voit ${peupleDe(r.colonne_peuple_id)}`,
      ordre: [race ? x.ordreRace(race) : 999, 6, x.ordre('peuple', r.ligne_peuple_id), x.ordre('peuple', r.colonne_peuple_id)], champ: 'Relation',
      colonne: 'echelle_id', nature, avant: v1 && (echelles.get(v1) ?? v1), apres: v2 && (echelles.get(v2) ?? v2),
      cle: { ligne_peuple_id: r.ligne_peuple_id, colonne_peuple_id: r.colonne_peuple_id },
    }));
  };
  for (const [k, r] of b) {
    const avant = a.get(k);
    if (!avant) ligne(r, 'ajoute', null, r.echelle_id);
    else if (avant.echelle_id !== r.echelle_id) ligne(r, 'modifie', avant.echelle_id, r.echelle_id);
  }
  for (const [k, r] of a) if (!b.has(k)) ligne(r, 'retire', r.echelle_id, null);
  return sortie;
}

const comparerOrdres = (p, q) => {
  for (let i = 0; i < Math.max(p.length, q.length); i++) {
    const u = p[i] ?? '';
    const v = q[i] ?? '';
    if (u === v) continue;
    if (typeof u === 'number' && typeof v === 'number') return u - v;
    return String(u).localeCompare(String(v), 'fr', { numeric: true });
  }
  return 0;
};

/**
 * Les traces techniques du vocabulaire et des adresses, que la note publique ne dit pas : `mot_cle_ancienne_cle` (les clés quittées, pour qu'une balise écrite avec
 * l'une d'elles se lise encore ; R309, relecture finale, Fable « Declined ») et `page_ancienne_adresse` (les adresses quittées par une page renommée, qui
 * deviennent des renvois ; R316). Le renommage d'un mot-clé se dit par sa ligne de mot-clé, celui d'une page par sa ligne de page.
 */
const TRACES_TECHNIQUES = Object.freeze(['mot_cle_ancienne_cle', 'page_ancienne_adresse']);
/**
 * Les tables que la comparaison décrit (TABLES_LUES) et celles qu'elle ne compare pas : hors des règles (fiches, journal, notes), dérivées (aucune depuis la 0139 ; celles qu'elle a retirées, que porte encore une base d'avant : TABLES_CALCULEES_RETIREES),
 * traces techniques (TRACES_TECHNIQUES) et index de recherche (leurs restes dans une base d'avant), que la fabrication de la base ajoute ou retire d'elle-même.
 */
export const TABLES_SANS_COMPARAISON = Object.freeze([...TABLES_HORS_REGLES, ...TABLES_DERIVEES, ...TABLES_CALCULEES_RETIREES, ...TRACES_TECHNIQUES]);
export const estUneTableAutre = (nom) => !TABLES_LUES.includes(nom) && !TABLES_SANS_COMPARAISON.includes(nom) && !nom.startsWith('sqlite_')
  && !/^(page|entite)_fts(_|$)/.test(nom);

/** Au-delà de ce nombre de lignes d'écart dans une table, la note les compte au lieu de les lister. */
const LIGNES_PAR_TABLE = 40;

/**
 * Les autres tables de contenu (celles que DEFINITIONS ne décrit pas) : lignes ajoutées, retirées ou changées sur les colonnes communes, et
 * « structure changée » dit à part. `ref` / `dev` = { <table>: { colonnes: string[], cle: string[], lignes: object[] } } (lireAutresTables).
 */
function comparerAutresTables(ref, dev) {
  if (!ref || !dev) return [];
  const sortie = [];
  const tables = [...new Set([...Object.keys(ref), ...Object.keys(dev)])].filter(estUneTableAutre).sort();
  const ligne = (table, i, entite, champ, nature, avant, apres, cle = {}, colonne = null) => sortie.push({
    domaine: 'autres-tables', groupe: table, entite, champ, nature, avant: texte(avant), apres: texte(apres), sens: 'neutre', parties: null,
    table_nom: table, cle: cleTriee(cle), colonne, ordre: [i, entite],
  });
  tables.forEach((table, i) => {
    const a = ref[table];
    const b = dev[table];
    if (!a || !b) {
      ligne(table, i, `Table ${table}`, null, a ? 'retire' : 'ajoute', a ? `${a.lignes.length} ligne(s)` : null, b ? `${b.lignes.length} ligne(s)` : null);
      return;
    }
    // R309 : une colonne `mot_cle_id` hors de la clé de la table est l'ancre d'un élément (type_degats, les ancres à venir) : le mot-clé est dit par la ligne
    // condensée des mots-clés, jamais par une colonne, ni par « Structure changée ». Une table dont la clé la contient (sort_mot_cle) garde ses lignes.
    const ancre = (c) => c === 'mot_cle_id' && b.cle.length > 0 && !b.cle.includes(c) && !a.cle.includes(c);
    const communes = b.colonnes.filter((c) => a.colonnes.includes(c) && !ancre(c));
    const ajoutees = b.colonnes.filter((c) => !a.colonnes.includes(c) && !ancre(c));
    const retirees = a.colonnes.filter((c) => !b.colonnes.includes(c) && !ancre(c));
    if (ajoutees.length || retirees.length) {
      ligne(table, i, `Table ${table}`, 'Structure changée', 'modifie', retirees.length ? `colonnes retirées : ${retirees.join(', ')}` : null,
        ajoutees.length ? `colonnes ajoutées : ${ajoutees.join(', ')}` : null);
    }
    const cle = (b.cle.length && b.cle.every((c) => communes.includes(c)) ? b.cle : communes);
    const cleDe = (r) => cle.map((c) => String(r[c])).join('\u0000');
    const index = (rows) => new Map(rows.map((r) => [cleDe(r), r]));
    const [ma, mb] = [index(a.lignes), index(b.lignes)];
    const entiteDe = (r) => (cle.length === 1 ? String(r[cle[0]]) : cle.map((c) => r[c]).join(' · ')) || '—';
    const cleObjet = (r) => Object.fromEntries(cle.map((c) => [c, r[c]]));
    const changees = [];
    for (const [k, r] of mb) {
      const avant = ma.get(k);
      if (!avant) continue;
      const champs = communes.filter((c) => !pareil(avant[c], r[c]));
      if (champs.length) changees.push({ r, avant, champs });
    }
    const nouvelles = [...mb].filter(([k]) => !ma.has(k)).map(([, r]) => r);
    const perdues = [...ma].filter(([k]) => !mb.has(k)).map(([, r]) => r);
    if (nouvelles.length + perdues.length + changees.length > LIGNES_PAR_TABLE) {
      if (nouvelles.length) ligne(table, i, `${nouvelles.length} ligne(s) ajoutée(s)`, null, 'ajoute', null, null);
      if (perdues.length) ligne(table, i, `${perdues.length} ligne(s) retirée(s)`, null, 'retire', null, null);
      if (changees.length) ligne(table, i, `${changees.length} ligne(s) changée(s)`, null, 'modifie', null, null);
      return;
    }
    for (const r of nouvelles) ligne(table, i, entiteDe(r), null, 'ajoute', null, null, cleObjet(r));
    for (const r of perdues) ligne(table, i, entiteDe(r), null, 'retire', null, null, cleObjet(r));
    for (const { r, avant, champs } of changees) {
      for (const c of champs) ligne(table, i, entiteDe(r), c, 'modifie', avant[c], r[c], cleObjet(r), c);
    }
  });
  return sortie;
}

/** Les identifiants des pages d'exemple de l'une ou l'autre base. */
const pagesDExemple = (ref, dev) => new Set([ref, dev].flatMap((b) => b?.tables?.page ?? []).filter((p) => p.statut === 'example').map((p) => p.id));

/**
 * Les autres tables sans ce qui tient aux pages d'exemple (`statut = 'example'`, comme les pages comparées plus haut) : la copie de master garde
 * ses exemples, le site de dev les masque (HIDE_EXAMPLES=1). Sont écartées, de chaque côté, les lignes d'une colonne
 * `page_id` qui vise un exemple (de l'une ou l'autre base), et les `source` que seules des pages d'exemple citent (`page_source`).
 */
function autresSansExemples(ref, dev, exemples) {
  if (!exemples.size) return [ref, dev];
  const sans = (autres) => {
    if (!autres) return autres;
    const citees = new Map(); // source_id -> au moins une page hors exemple la cite ?
    for (const r of autres.page_source?.lignes ?? []) citees.set(r.source_id, (citees.get(r.source_id) ?? false) || !exemples.has(r.page_id));
    const sortie = {};
    for (const [nom, t] of Object.entries(autres)) {
      const parPage = t.colonnes.includes('page_id');
      const parSource = nom === 'source' && t.cle.length === 1;
      sortie[nom] = !parPage && !parSource ? t : {
        ...t,
        lignes: t.lignes.filter((r) => !(parPage && exemples.has(r.page_id)) && !(parSource && citees.get(r[t.cle[0]]) === false)),
      };
    }
    return sortie;
  };
  return [sans(ref), sans(dev)];
}

/**
 * Une base lue avec la structure d'avant la migration 0163 (la production, tant qu'elle n'est pas mise à jour) ramenée à celle d'aujourd'hui : les colonnes de
 * `race_onglet` sont celles de la race (mêmes noms, hors la provenance de l'onglet) et `race_magie_onglet` donne `race_magie.rang_onglet`. Sans effet sur
 * une base qui n'a plus ces tables.
 */
export function aLaStructureDe0163(base) {
  const t = base?.tables;
  if (!t || (!t.race_onglet && !t.race_magie_onglet)) return base;
  const { race_onglet: onglets, race_magie_onglet: liste, ...tables } = t;
  if (onglets && tables.race) {
    const parRace = new Map(onglets.map((o) => [o.race_id, o]));
    tables.race = tables.race.map((r) => {
      const { race_id: _i, origine: _o, source_ref: _s, ...onglet } = parRace.get(r.id) ?? {};
      return { ...r, ...onglet };
    });
  }
  if (liste && tables.race_magie) {
    const rang = new Map(liste.map((l) => [`${l.race_id}\u0000${l.magie_id}`, l.rang]));
    tables.race_magie = tables.race_magie.map((l) => ({ ...l, rang_onglet: rang.get(`${l.race_id}\u0000${l.magie_id}`) ?? null }));
  }
  return { ...base, tables };
}

/**
 * La liste des modifications de la production (`ref`) à la dev (`dev`) : [{ domaine, groupe, entite, champ, nature, avant, apres, sens, parties,
 * table_nom, cle, colonne, rang }], dans l'ordre d'affichage (domaine, groupe, entité, champ). `ref` / `dev` = { tables: { <table>: lignes[] } }
 * pour les tables de TABLES_LUES (une table absente d'une base : undefined).
 */
export function comparerBases(ref0, dev0) {
  const [ref, dev] = [aLaStructureDe0163(ref0), aLaStructureDe0163(dev0)];
  const x = contexte(ref, dev);
  const lignes = [
    ...DEFINITIONS.flatMap((def) => comparerTable(def, ref, dev, x)),
    ...comparerMagiesInnees(ref, dev, x),
    ...comparerBonusDesDons(ref, dev, x),
    ...comparerRelations(ref, dev, x),
    ...comparerCategoriesDesEvenements(ref, dev, x),
    ...comparerSynonymesEtCategoriesDesMotsCles(ref, dev, x),
    ...comparerLesMotsClesAncres(ref, dev, x),
    ...comparerLesNotionsAjoutees(ref, dev, x),
    ...comparerOrdreDesBlocs(ref, dev, x),
    ...comparerPlanDesRegles(ref, dev, x),
    ...comparerOrdreDesRaces(ref, dev),
    ...comparerAutresTables(...autresSansExemples(ref?.autres, dev?.autres, pagesDExemple(ref, dev))),
  ];
  const rangDomaine = (d) => DOMAINES.findIndex((x_) => x_.id === d);
  lignes.sort((p, q) => rangDomaine(p.domaine) - rangDomaine(q.domaine) || comparerOrdres(p.ordre, q.ordre));
  return lignes.map(({ ordre: _o, ...l }, i) => ({ ...l, rang: i + 1 }));
}

const aLaColonne = (db, table, colonne) => db.prepare(`PRAGMA table_info("${table}")`).all().some((c) => c.name === colonne);

/**
 * Les lignes de notes de version de `db`, avec leur détail en morceaux : `parties` est la liste [{ partie, avant, apres, sens }] (ou null) que lit le rendu
 * (lib/notes-de-version-rendu.mjs). Depuis la migration 0156 le détail est dans note_version_ligne_partie (version, rang, n) ; un paquet bâti avant elle le porte
 * encore en JSON dans note_version_ligne.parties : les deux se lisent. `version` : celle d'une note, sinon toutes (par version, rang).
 */
export function lignesDeNotes(db, version = null) {
  const filtre = version === null ? '' : ' WHERE version = ?';
  const arg = version === null ? [] : [version];
  const lignes = db.prepare(`SELECT * FROM note_version_ligne${filtre} ORDER BY version, rang`).all(...arg).map((l) => ({ ...l }));
  if (aLaColonne(db, 'note_version_ligne', 'parties')) return lignes.map((l) => ({ ...l, parties: l.parties ? JSON.parse(l.parties) : null }));
  const morceaux = new Map();
  for (const m of db.prepare(`SELECT version, rang, partie, avant, apres, sens FROM note_version_ligne_partie${filtre} ORDER BY version, rang, n`).all(...arg)) {
    const k = `${m.version}\u0000${m.rang}`;
    if (!morceaux.has(k)) morceaux.set(k, []);
    morceaux.get(k).push({ partie: m.partie, avant: m.avant, apres: m.apres, sens: m.sens });
  }
  return lignes.map((l) => ({ ...l, parties: morceaux.get(`${l.version}\u0000${l.rang}`) ?? null }));
}

/**
 * La clé d'une ligne de note (`cle` : texte JSON ou objet) dans sa forme enregistrée (migration 0181, constats F8 et F10 de la relecture du 2026-12-14) :
 * les colonnes de la clé primaire de `table` d'abord, dans son ordre (celui du journal, edition-journal.mjs#cleDe), puis les autres dans leur ordre ;
 * NULL pour une ligne agrégée (objet vide) ou sans clé. Une table absente de `db` (retirée) garde l'ordre reçu.
 */
export function cleCanonique(db, table, cle) {
  if (cle === null || cle === undefined) return null;
  const o = typeof cle === 'string' ? JSON.parse(cle) : cle;
  const cles = Object.keys(o);
  if (!cles.length) return null;
  const primaire = typeof table === 'string' && table
    ? db.prepare('SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk').all(table).map((c) => c.name).filter((c) => cles.includes(c))
    : [];
  return JSON.stringify(Object.fromEntries([...primaire, ...cles.filter((c) => !primaire.includes(c))].map((c) => [c, o[c]])));
}

/**
 * Écrit une ligne de note de version (`l` : { version, rang, domaine, groupe, entite, champ, nature, avant, apres, sens, parties (liste ou null), table_nom, cle
 * (texte JSON), colonne }) dans `db`, ses morceaux dans note_version_ligne_partie (clé version, rang, n : 1, 2…, l'ordre de la liste) ; dans une base d'avant la
 * migration 0156 (colonne `parties`), en JSON comme avant.
 */
export function ecrireUneLigneDeNote(db, l) {
  const colonnes = ['version', 'rang', 'domaine', 'groupe', 'entite', 'champ', 'nature', 'avant', 'apres', 'sens', 'table_nom', 'cle', 'colonne'];
  const ancienne = aLaColonne(db, 'note_version_ligne', 'parties');
  const noms = ancienne ? [...colonnes, 'parties'] : colonnes;
  const valeurs = colonnes.map((c) => (c === 'cle' ? cleCanonique(db, l.table_nom, l.cle) : l[c] ?? null));
  if (ancienne) valeurs.push(l.parties?.length ? JSON.stringify(l.parties) : null);
  db.prepare(`INSERT INTO note_version_ligne (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...valeurs);
  if (ancienne || !l.parties?.length) return;
  const morceau = db.prepare('INSERT INTO note_version_ligne_partie (version, rang, n, partie, avant, apres, sens) VALUES (?, ?, ?, ?, ?, ?, ?)');
  l.parties.forEach((p, i) => morceau.run(l.version, l.rang, i + 1, p.partie, p.avant ?? null, p.apres ?? null, p.sens));
}

/** Compte des lignes par sens et par domaine (en-tête de la page). */
export function bilan(lignes) {
  const b = { total: lignes.length, amelioration: 0, affaiblissement: 0, neutre: 0, parDomaine: {} };
  for (const l of lignes) {
    b[l.sens] += 1;
    b.parDomaine[l.domaine] = (b.parDomaine[l.domaine] ?? 0) + 1;
  }
  return b;
}

/** « X.Y » d'une version « X.Y.Z » (la production ne montre que deux chiffres). */
export const versionCourte = (version) => String(version).split('.').slice(0, 2).join('.');

/**
 * La version que la prochaine livraison dev → master donnera (même règle que tools/flux-git/regles.mjs#planifier : X.Y+1 à partir de la plus haute
 * des deux versions), en X.Y. `majeure` : la PR de livraison porte [V: X+1] (signal du propriétaire seulement).
 */
export function versionDeLivraison(versionDev, versionMaster, { majeure = false } = {}) {
  const lire = (v) => String(v ?? '0.0.0').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const [a, b] = [lire(versionDev), lire(versionMaster)];
  const haute = comparerOrdres(a, b) >= 0 ? a : b;
  return majeure ? `${haute[0] + 1}.0` : `${haute[0]}.${haute[1] + 1}`;
}

/** Versions triées de la plus récente à la plus ancienne (« 0.10 » après « 0.9 »). */
export const trierVersions = (versions) => [...versions].sort((p, q) => comparerOrdres(String(q).split('.').map(Number), String(p).split('.').map(Number)));
