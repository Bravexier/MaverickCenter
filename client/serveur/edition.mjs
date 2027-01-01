// Édition des règles depuis le site de dev (demande du propriétaire ; docs/serveur.md, « Édition ») : une requête = un lot de modifications, appliqué
// d'un bloc dans la base vivante et noté au journal (serveur/edition-journal.mjs). Les colonnes modifiables sont celles du modèle partagé avec les pages
// (src/lib/edition-modele.mjs) ; tout ce qui en dépend dans la base est recalculé ici (colonnes `X_cle`, colonnes typées tirées du brut, tables de
// détail, page du wiki), avec les mêmes découpages que les importeurs (src/lib/metier-champs.mjs…, testés sur les lignes en place). Le corps et le
// résumé des pages typées (recherche, [[liens]], tools/db/races_onglet.py) suivent leurs tables : lib/corps-magies.mjs, corps-races.mjs,
// corps-classes.mjs, corps-metiers.mjs (rendus des importeurs, rejoués sur toute la base par leurs tests) ; une page réécrite est notée au journal.
//
// Opérations d'un lot (corps de POST /api/edition/) :
//   { op: 'modifier',  table, cle: { … }, valeurs: { colonne: valeur }, avant?: { colonne: valeur lue } }   avant : refus 409 si la base a changé depuis
//                      (une image : { empreinte } ou null, comparée même si `valeurs` ne la contient pas)
//                      apercu?: [html]  page du guide : son HTML dans l'éditeur, un élément par morceau de texte du corps (lignesEnAttente)
//   { op: 'creer',     entite, valeurs: { … } }                                                            entite : clé de ENTITES ; une valeur « @i » d'un
//                      don (specialite_id, avec), d'un bonus d'un don (capacite_id, R502) ou d'une arme (famille_id : une famille d'armes créée, R159)
//                      désigne la ligne créée par l'opération i du même lot (ctx.crees)
//   { op: 'supprimer', entite, cle: { … } }                                                              entite : métier, spécialité, don, arme ; retiré
//                      des fiches de personnage qui l'ont, avec une note datée (décision R42 : serveur/fiches-retraits.mjs, réponse `fiches`) ; espèce,
//                      monstre ; événement, bloc de description, mot-clé (retiré de tout ce qui le porte : serveur/edition-chronologie.mjs) ;
//                      bloc d'un panneau de règles (pas le dernier : serveur/edition-panneaux.mjs) ; bonus d'un don (serveur/edition-don-bonus.mjs)
//   { op: 'relations', cases: [{ voit, vu, echelle }] }                                                     relations entre peuples (races)
//   { op: 'magies_innees', race, magies: [ids] }                                                             magies innées d'une race
//   { op: 'bornes_de_race', race, caracteristique, operateur, valeur }                                       borne de caractéristique d'une race (R324)
//   { op: 'mensurations_de_race', race, sexe, taille_min_cm, …, poids_max_kg }                              tailles et poids d'une race (0202)
//   { op: 'categories', evenement, categories: [ids], avant?: [ids] }                                        catégories d'un événement de la chronologie
//   { op: 'fusionner_mots_cles', mot_cle, dans }                                                             un mot-clé rejoint un autre (ses pages le suivent)
//   { op: 'ordonner', onglet, ids } | { op: 'ordonner', races: 'pures' | 'hybrides', ids }                   l'ordre d'un menu d'onglet des Règles (tous ses
//                      identifiants d'entrée) ou d'un groupe de la liste des races (serveur/edition-plan.mjs) ; une page des Règles se crée et se
//                      supprime par `creer` / `supprimer` de l'entité page_des_regles, son onglet change par `modifier` de regles_onglet_entree
// Glossaire des mots-clés (migration 0056, lib/mots-cles-balises.mjs) : toute valeur texte d'un lot (CHAMPS_DE_TEXTE de lib/edition-modele.mjs : colonnes
// « ligne », « texte », « markdown » d'une modification ou d'une création) est enregistrée sous sa forme canonique, la clé du mot-clé pour ref (migration
// 0113) — « {{clé}} », « {{clé|texte}} » si un autre texte que le libellé est écrit, « {{clé:}} » dans un texte mis en forme (markdown) ; « {{clé|texte}} » toujours dans un texte
// de case (ligne, texte), qui se lit ainsi sans le vocabulaire — : ce que voient les dérivations et ce que note le journal ; la ref saisie peut être l'id,
// l'écriture ou l'abréviation (migration 0090) du mot-clé. Refusés (400) : une balise dont la ref n'est pas un mot-clé, ou vise deux mots-clés (l'id
// de l'un et l'écriture ou l'abréviation d'un autre : lib/mots-cles-balises.mjs#ambiguiteDe ; sauf si la valeur d'avant l'avait déjà), et le mode complet dans
// un texte de case ; une balise dans un code d'un texte mis en forme reste telle quelle. Renommer un mot-clé ne réécrit aucun texte. Un mot-clé ne se
// supprime que si rien ne le mentionne (décision R196), sauf en forçant (décision R223 : il quitte ses pages et chaque balise qui le cite devient son
// texte affiché, remplacerLesMentions) ; fusionné, ses balises citent l'autre (reecrireLesBalises). Ce sont des modifications ordinaires, dérivations et
// journal compris ; au rejeu, les textes que le site de dev n'avait pas suivent, au moment où la suppression est rejouée : balisesRetireesParLeLot.
// Liens (migration 0098 : les [[…]] et les liens Markdown internes sont devenus des balises de mots-clés qui portent une adresse, lib/mots-cles-liens.mjs) :
// un lien interne ajouté à un texte (hors code, hors page d'exemple ; un lien externe reste permis) devient la balise du seul mot-clé qui mène à sa page
// (texteSansLiens), sinon il est refusé (400 { champ, liens }, renvoi au Glossaire), comme un lien dont le texte affiché n'est pas un texte simple
// (mise en forme, balise : TEXTE_DE_LIEN_NON_SIMPLE) ; un lot d'avant la 0098 se rejoue converti par le registre de la
// migration (ancienneEcritureDesLiens).
// Node seulement (node:sqlite), sans dépendance.
import { existsSync, readFileSync } from 'node:fs';
import {
  CHAMPS_DE_TEXTE, CHAMPS_HORS_COLONNES, COLONNES_VIRTUELLES, colonnesImage, contrainteR160, ENTITES, ErreurValeur, ligneSansImage, MAGIES_D_UN_DON_VARIABLE, MOT_CLE_RACE_HYBRIDE, OBJETS_PAR_MAGIE,
  REFUS_R160, TABLES, TABLES_FIGEES, texteDePageModifiable, typeDeTexte, valeurDuChamp,
} from '../src/lib/edition-modele.mjs';
import {
  RIEN, artisanatBrut, corpsDeMetier, decouperBonus, decouperEquipement, famillesDeRecette, testDArtisanat,
} from '../src/lib/metier-champs.mjs';
import { pageDuMetier, resumeDuMetier } from '../src/lib/corps-metiers.mjs';
import {
  COLONNES_DE_SORT, ErreurCorpsMagie, PAGE_DE_LA_LIGNE, corpsAvecTitreRenomme, corpsDeMagieApres, resumeDeMagieApres,
} from '../src/lib/corps-magies.mjs';
import {
  celluleDeNoteDuDon, corpsDeRace, corpsDeRaceCreee, etatAvecLigne, etatDeRace, raceConcernee, valeurCanonique,
} from '../src/lib/corps-races.mjs';
import {
  changementsDePageDeClasse, changementsDePageDeDon, choseASavoirSansTexte, corpsDeClasse, corpsDeDon, resumeDeClasse, resumeDeDon,
} from '../src/lib/corps-classes.mjs';
import { entreesDeLAnnexe, lignesDeLAnnexe } from '../src/lib/classe-annexe.mjs';
import { ligneDAujourdhui } from '../src/lib/lignes-d-avant-0154.mjs';
import { lignesDesDons } from '../src/lib/pages-db.mjs';
import { estUneTableRetiree0159 } from '../src/lib/lignes-d-avant-0159.mjs';
import { ecritureDAvant0163 } from '../src/lib/lignes-d-avant-0163.mjs';
import { ecritureDAvant0166 } from '../src/lib/lignes-d-avant-0166.mjs';
import { ecritureDAvant0170 } from '../src/lib/lignes-d-avant-0170.mjs';
import { ecritureDAvant0178 } from '../src/lib/lignes-d-avant-0178.mjs';
import { ecritureSql } from '../src/lib/vocabulaires-du-bestiaire.mjs';
import { estUneLigneDAvant0167 } from '../src/lib/lignes-d-avant-0167.mjs';
import { analyserCout, analyserPortee, analyserType, analyserZone, bonusDeMaitrise, COLONNES_NM, mentionneUnNm, TYPES_DE_SORT } from '../src/lib/sort-analyse.mjs';
import { ecritUnSecondCout, repartirLeCout } from '../src/lib/sort-cout.mjs';
import { CHAMPS_DES_ETATS, etatsDuTexte, formesDesEtats } from '../src/lib/sort-etats.mjs';
import {
  analyserTypeDeDon, CATEGORIE_RACIALE, decouperInventaire, decouperMaitriseArme, decouperMaitriseArmure, MOT_CLE_DE_CATEGORIE,
} from '../src/lib/classe-champs.mjs';
import { HYBRIDES_SANS_CLASSE_RACIALE, TAG_RACE_HYBRIDE } from '../src/lib/race-kinds.mjs';
import { morceauxDuChapitre } from '../src/lib/guide.mjs';
import { parLibelle, RAISONS_DES_MOTS_CLES_PROTEGES } from '../src/lib/mots-cles.mjs';
import { idDuProtege } from '../src/lib/mots-cles-proteges.mjs';
import { HomonymesRefuses } from '../src/lib/mots-cles-cles.mjs';
import { motsClesAncres, motsClesPropres, outilsDeLAncrage, refusDeLaSecondeCategorie, refusDesSynonymesTransmis, refusDuDetachement, refusDuVerrou, sousLeVerrou } from './edition-ancrage.mjs';
import {
  ClesCroisees, clesTenues, COLONNES_DU_REPERE, creerLeRepere, deplacerLesSynonymes, ecrireSurLElement, idSuivant, motCleDansUnRefus, motsClesDePageOuDeSort, nomSurLElement, outilsDesMotsCles,
  refusDuRepere, reprendreLeRepere, TABLES_DES_FILLES_DU_MOT_CLE, typeEnColonne,
} from './edition-mots-cles.mjs';
import { outilsDesAdresses, refusDeLAdresse } from './edition-adresses.mjs';
import { bornesDesRaces, caracteristiquesDeLaBase, informationsDeLaRace, mensurationsDesRaces, pagesDeLaRaceHybride } from '../src/lib/races-db.mjs';
import { COLONNES_DE_MENSURATION, entierSaisi, LIBELLES_DE_SEXE, refusDeMensuration, SEXES_DE_MENSURATION } from '../src/lib/race-mensurations.mjs';
import { raisonDesAncresRompues } from '../src/lib/ancres-figees.mjs';
import { decouperCorps } from '../src/lib/markdown-edition.mjs';
import { fragmentsAjoutes, messageDeRefus } from '../src/lib/markdown-sur.mjs';
import {
  groupeDe, idDeDon, idDeSpecialite, motsClesDeDon, natureHorsSpecialite, NIVEAU_DES_SPECIALITES, NIVEAUX_DE_DON,
  placeNouvelleLigne, slugDeClasse, SPECIALITES_MAX, titreDeDon, typeBrutDeSaisie,
} from '../src/lib/dons-edition.mjs';
import { empreinte } from '../src/lib/portrait.mjs';
import { lireLaLigne, moderer, tagDuBestiaire } from './galerie-tags.mjs';
import { normalize } from '../src/lib/text.mjs';
import {
  ambiguiteDe, dansUneLigneDeTableau, formeCanonique, lireBalises, motCleDeLaRef, motsClesCites, reciblerLeMotCle,
  remplacerParLeTexteAffiche, retirerLeMotCle, synonymesPris, texteSansBalises, vocabulaireDesMotsCles,
} from '../src/lib/mots-cles-balises.mjs';
import { categoriesDesMotsCles, elementDuMotCle, elementDuSynonyme, lireUnMotCle, motsClesDeLaBase, textesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { fauteDeLUrl, lienGarde, motsClesDeLAdresse } from '../src/lib/mots-cles-liens.mjs';
import { REFERENCES } from '../src/lib/references-des-migrations.mjs';
import { ADRESSE_DU_GLOSSAIRE, adresseDeLaPage, adresseDeLaPageEnBase, adresseDuSortEnBase, adressesDuSite, indexDesAdresses, pageDeLAdresse } from '../src/lib/adresses-db.mjs';
import { fauteDeLaCouleur } from '../src/lib/palette-css.mjs';
import { fauteDeLIcone, ICONES } from '../src/lib/icones.mjs';
import { baliseDuLien, convertirLesLiens, liensDuTexte, motCleDuLien, tableDeConversion } from '../src/lib/liens-en-mots-cles.mjs';
import { buildIndex, resolve as resoudreLeLien } from '../src/lib/wikilinks-resolution.mjs';
import { citationsBloquantes, citationsDesPages, motsClesVerrouillesQuiYMenent, refusDuMotCleVerrouille } from '../src/lib/citations-db.mjs';
import { mentionsDe, mentionsDesMotsCles, texteDesMentions } from '../src/lib/mentions-des-mots-cles.mjs';
import { analyserEffetDArme, refusDesCransPropres } from '../src/lib/arme-champs.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { avecLesFamilles } from '../src/lib/maitrise-arme.mjs';
import { ErreurHttp, jsonOuNull } from './partage.mjs';
import { ErreurJournal, ORDRE_DE_REJEU, cleDe, donnerUnNumero, lireLigne, nouveauLot, ouvrirLot, rejouer, structure } from './edition-journal.mjs';
import {
  ecrireLesNmGagnes, famillesDuLecteur, illisiblesDeLaClasse, illisiblesDuDon, partsAEcrire, sourcesDeLaClasse, sourcesDuDon, sourcesRefaitesParLeLot,
} from './edition-maitrises.mjs';
import {
  ancienneCleDeCibleDeDefense, ancienneEcritureDesCapacites, ancienneEcritureDesResistances, capacitesDeMonstre, domainesDuBestiaire, especesDeMonstres, groupesDeMonstres, lignesDuBestiaire as lignesRenduesDuBestiaire,
  operationsDuBestiaire,
} from './edition-bestiaire.mjs';
import { contexteDuCorpsDesArmes, domainesDesArmes, suivreLeCorpsDesArmes } from './edition-armes.mjs';
import {
  ameliorationsParCible, ancienneEcritureDesArmures, domainesDesArmures, ecrituresDesValeursCalculees, niveauxDeLaCible, TABLES_DES_VALEURS_CALCULEES, valeursCalculeesParLeLot,
} from './edition-armures.mjs';
import { corpsDesArmuresApres, ErreurCorpsArmures, pageDeLaLigne as pageDesArmuresDeLaLigne, TABLES_DES_PAGES_DES_ARMURES } from '../src/lib/corps-armures.mjs';
import { famillesDuTag } from '../src/lib/objets-legendaires-db.mjs';
import { contexteDuCorpsDesComposants, domainesDesComposants, ecrituresDeLIngredient, ingredientAvecSesEcritures, magiesSansBois, magiesSansGemme } from './edition-composants.mjs';
import { corpsDuComposantApres, ErreurCorpsComposants, pagesDuComposant, TABLES_DES_COMPOSANTS } from '../src/lib/corps-composants.mjs';
import { contexteDuCorpsDesPotions, domainesDesConsommables, niveauxDAlchimie, ressourcesParGenre } from './edition-consommables.mjs';
import { corpsDeLaPotionApres, ErreurCorpsPotions, estUnePotion, pageDeLaPotion, TABLES_DES_POTIONS } from '../src/lib/corps-potions.mjs';
import { categoriesDeLaChronologie, domainesDeLaChronologie } from './edition-chronologie.mjs';
import { domainesDesPanneaux } from './edition-panneaux.mjs';
import { bonusParDon, domainesDesBonusDesDons, retirerLesBonusDe, typesDeDegatsNommes } from './edition-don-bonus.mjs';
import { domainesDuPlan, verifierLesOnglets } from './edition-plan.mjs';
import { estUnePageDeNotion, outilsDesNotions } from './edition-notions.mjs';
import { raisonsDeProtection } from '../src/lib/pages-protegees.mjs';
import {
  corpsAvecMateriauRenomme, corpsDesArmesApres, ErreurCorpsArmes, PAGE_DES_ARMES, PAGES_DES_MATERIAUX, TABLES_DE_LA_PAGE_DES_ARMES,
} from '../src/lib/corps-armes.mjs';
import { contexteDesArmes } from '../src/lib/armes-db.mjs';
import { liensDesValeursFermees } from '../src/lib/mots-cles-des-valeurs.mjs';
import { domainesDesValeursDuMoteur, verifierLesValeursDuMoteur } from './edition-valeurs-du-moteur.mjs';
import { poidsDeBouclier } from '../src/lib/armures-db.mjs';
import { attaquesDesCartes, echellesDesCartes, magiesDesCibles, renvoisAuxDegatsMoyens } from '../src/lib/bestiaire-db.mjs';
import {
  detacherDesFiches, libelleDeFiche, magiesDesDonsVariables, noterLesRetraits, nouveauxRetraitsDeFiches, numerosDesFichesDeJoueur, ordreDesLibelles, retirerDesFiches,
  retirerLesChoixDesDonsChanges,
} from './fiches-retraits.mjs';
import { descriptionDuRetrait, ordreDesRetraits } from '../src/lib/fiche-format.mjs';
import { fichesNonCouvertes, retirerLesElementsDesFiches } from './fiches-retraits-elements.mjs';
import { outilsDeLaSuppressionDePage, planDeLaPage, resumeDuPlan } from './edition-suppression-page.mjs';

/** Nombre maximal d'opérations dans un lot (une page en envoie quelques dizaines). */
const OPERATIONS_MAX = 2000;

export class ErreurEdition extends ErreurHttp {}

const refus = (message, details) => new ErreurEdition(400, message, details);

/** Les catégories, les synonymes et la clé recalculée des mots-clés (décisions R232, R233 : serveur/edition-mots-cles.mjs). */
const MOTS_CLES = outilsDesMotsCles({ ErreurEdition, sousLeVerrou, refusDuVerrou, refusDeLaSecondeCategorie });

/** L'adresse d'une page suit son titre en fin de lot (décision R316 : serveur/edition-adresses.mjs) ; l'ancrage l'appelle (suivreLesElements). */
const ADRESSES = outilsDesAdresses({ ErreurEdition });

/** Créer un mot-clé ancré, poser une ancre, aligner un mot-clé sur son élément (décision R309 : serveur/edition-ancrage.mjs) ; seuls les lots s'en servent. */
const ANCRAGE = outilsDeLAncrage({ ErreurEdition, MOTS_CLES, creerMotCle, ADRESSES });

/** Les contraintes de la base qui refusent un objet par magie du Potentiel Illimité (décision R160, migration 0078) : leur refus se dit en clair. */
const CONTRAINTES_R160 = new Set(OBJETS_PAR_MAGIE.map(contrainteR160));

/**
 * Les refus des déclencheurs de garde de la base (migrations 0151 : les deux anciens CHECK qui citaient une colonne retirée, 0166, 0173 et 0188), par le message de leur
 * RAISE(ABORT) : le service refuse d'abord (serveur/edition-composants.mjs), le déclencheur est le filet.
 */
export const GARDES_DE_LA_BASE = Object.freeze({
  ingredient_alchimie_majeur_amplificateur: 'un ingrédient majeur est un amplificateur : sa ressource doit être rangée sous « Amplificateur » (la ressource s’écrit avant l’ingrédient majeur).',
  materiau_armure_type_leger_intermediaire_lourd: 'le type d’un matériau d’armure est Léger, Intermédiaire ou Lourd (jamais « Autres ») : le matériau s’écrit avant sa fiche d’armure.',
  // 0166 (R375) : le descriptif d'une ethnie qui a un don est celui du don ; les quatre déclencheurs de la base interdisent d'écrire les deux
  ethnie_descriptif_deja_dans_le_don: 'le descriptif d’une ethnie qui a un don est celui du don (R375) : le texte se modifie sur le don de la race (race_don.texte), l’ethnie n’a pas de descriptif propre.',
  // 0173 (R406) : la cible d'une défense de monstre est un type de dégâts, une altération d'état ou une cible générique ; cinq déclencheurs gardent cet arc
  monstre_defense_cible_cle_etat_degat_ou_generique: 'la cible d’une défense de monstre est un type de dégâts, une altération d’état ou une cible générique (R406) : une autre cible est refusée, et une cible citée par une défense ne se retire pas.',
  // 0188 (R410) : on n'inscrit dans un groupe que sa propre fiche ou un prétiré ; deux déclencheurs de la base le gardent
  "groupe_membre : on n'inscrit que sa propre fiche ou un prétiré, pas la fiche d'un autre joueur": 'on n’inscrit dans un groupe que sa propre fiche ou un prétiré, jamais la fiche d’un autre joueur (R410).',
});

/**
 * Message d'une contrainte SQLite refusée, en français (la base reste juge : CHECK, UNIQUE, NOT NULL, clés étrangères). Une contrainte R160
 * (`<table>_sans_potentiel_illimite`) rend REFUS_R160, toute autre CHECK le message générique.
 */
export function messageSqlite(e) {
  const m = String(e?.message ?? e);
  let r;
  if (Object.hasOwn(GARDES_DE_LA_BASE, m)) return GARDES_DE_LA_BASE[m];
  if ((r = /CHECK constraint failed: (\w+)$/.exec(m)) && CONTRAINTES_R160.has(r[1])) return REFUS_R160;
  if ((r = /UNIQUE constraint failed: (.+)$/.exec(m))) return `valeur déjà utilisée ailleurs (${r[1]})`;
  if ((r = /NOT NULL constraint failed: (.+)$/.exec(m))) return `valeur obligatoire (${r[1]})`;
  if (/FOREIGN KEY constraint failed/.test(m)) return `référence inconnue, ou ligne encore citée ailleurs (clé étrangère)${e?.detailCle ? ` : ${e.detailCle}` : ''}`;
  if ((r = /CHECK constraint failed: (.+)$/.exec(m))) return `valeur refusée par une règle de la base (${r[1].slice(0, 160)})`;
  if ((r = /cannot store (\S+) value in (\S+) column (.+)$/.exec(m))) return `valeur d’un type que la colonne refuse (${r[3]} : ${r[2]} attendu)`;
  return m;
}

/** Erreur SQLite d'une valeur refusée par la base (contrainte, ou type d'une table STRICT) : traduite en refus 422 par messageSqlite. */
const refuseeParLaBase = (e) => /constraint failed|cannot store \S+ value in \S+ column/.test(String(e?.message)) || Object.hasOwn(GARDES_DE_LA_BASE, String(e?.message));

/** Provenance écrite sur les lignes créées depuis le site (la date suffit : le journal garde le détail du lot). */
export const provenance = (instant) => `Site de dev › édition du ${instant.slice(0, 10)}`;

/**
 * Famille (page.origine) d'une page créée depuis le site, par type : celle des pages du même type (une race comme les races importées…). La provenance
 * « Site de dev › … » de sa première source la rattache à la même famille dans tools/db/pages_md.py#origine_migration (FAMILLE_DES_PAGES_DU_SITE).
 */
export const FAMILLE_DES_PAGES_DU_SITE = { metiers: 'docs', races: 'races', classes: 'classes', capacites: 'classes', guide: 'docs', lore: 'docs' };

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Outils communs aux dérivations
// ---------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Remplace les lignes d'une table de détail qui ont `filtre` pour valeurs (« toutes les lignes de ce métier ») par `lignes` : clé par clé, une ligne
 * absente est supprimée, une nouvelle insérée, une ligne présente modifiée seulement si elle change (le journal ne note que les vrais changements).
 * `communes` complète chaque ligne neuve (origine, source_ref). `gardeSiMemeTexte` : colonnes qu'une ligne présente dont le `texte` ne change pas garde telles
 * qu'elles sont (R376 : l'objet de départ lié à un texte inchangé) ; `numeroter` : colonne entière dont une ligne neuve reçoit le numéro suivant (jamais redonné).
 */
function synchroniser(ctx, table, filtre, lignes, communes = {}, { gardeSiMemeTexte = [], numeroter = null } = {}) {
  const { db, w } = ctx;
  const { cle } = structure(db, table);
  const ou = Object.keys(filtre).map((c) => `"${c}" = ?`).join(' AND ');
  const enPlace = db.prepare(`SELECT * FROM "${table}" WHERE ${ou}`).all(...Object.values(filtre));
  const texte = (l) => JSON.stringify(cle.map((c) => l[c]));
  const voulues = new Map(lignes.map((l) => [texte({ ...filtre, ...l }), { ...filtre, ...l }]));
  for (const l of enPlace) if (!voulues.has(texte(l))) w.supprimer(table, cleDe(db, table, l));
  const existantes = new Map(enPlace.map((l) => [texte(l), l]));
  for (const [k, l] of voulues) {
    const avant = existantes.get(k);
    if (!avant) w.inserer(table, { ...communes, ...(numeroter ? { [numeroter]: donnerUnNumero(db, table, numeroter) } : {}), ...l });
    else {
      const gardees = avant.texte === l.texte ? gardeSiMemeTexte : [];
      const changes = Object.fromEntries(Object.entries(l).filter(([c]) => !cle.includes(c) && !gardees.includes(c)));
      w.modifier(table, cleDe(db, table, avant), changes);
    }
  }
}

/** Provenance des lignes de détail d'une entité : celle de la ligne principale, son dernier segment remplacé (« … › Bonus »). */
const provenanceDeDetail = (sourceRef, segment) => `${String(sourceRef).replace(/ › [^›]*$/, '')} › ${segment}`;

/** Écrit dans une page les colonnes qu'un rendu a recalculées ({ corps_md?, resume? } ; rien si l'objet est vide) : une modification du journal. */
function ecrirePage(ctx, pageId, changes) {
  if (Object.keys(changes).length && lireLigne(ctx.db, 'page', { id: pageId })) ctx.w.modifier('page', { id: pageId }, changes);
}

/**
 * Supprime une page du wiki et ce qui la décrit (alias, mots-clés, sources, entités rattachées), chaque ligne notée au journal. Une page du guide
 * (`guide/…` : une page des Règles, serveur/edition-plan.mjs) n'est jamais supprimée si une raison la protège (lib/pages-protegees.mjs, la seule
 * source) : 409, même si l'appelant ne l'a pas regardé ; les autres pages (métier, don) partent avec leur entité, qui les retire elle-même.
 * Son mot-clé (R309) part après elle, sauf s'il est cité (409, avant toute écriture) ou tenu par un autre élément (R289). `motCle` : celui que l'appelant a déjà
 * contrôlé avant ses propres écritures (id, ou null), sinon il est contrôlé ici.
 */
export function supprimerPage(ctx, pageId, options = {}) {
  const { db, w } = ctx;
  // `sansProtection` : la suppression forcée d'un mot-clé qui mène à la page (R424, M1) emporte aussi une page dont le site a besoin (edition-suppression-page.mjs)
  if (String(pageId).startsWith('guide/') && options.sansProtection !== true) {
    const raisons = raisonsDeProtection(db, pageId);
    if (raisons.length) throw new ErreurEdition(409, `${pageId} ne se supprime pas : ${raisons.map((r) => r.texte).join(' ; ')}.`, { page: pageId, raisons });
  }
  const motCle = options.motCle !== undefined ? options.motCle : ANCRAGE.motCleARetirer(ctx, { table: 'page', id: pageId });
  const adresse = adresseDeLaPageEnBase(db, pageId); // lue avant que la page parte (son segment renommé, R316)
  const sources = db.prepare('SELECT source_id FROM page_source WHERE page_id = ? ORDER BY ordre').all(pageId).map((s) => s.source_id);
  for (const table of ['alias', 'page_tag', 'page_source']) {
    for (const l of db.prepare(`SELECT * FROM "${table}" WHERE page_id = ? ORDER BY ordre`).all(pageId)) w.supprimer(table, cleDe(db, table, l));
  }
  ADRESSES.retirerLesAnciennes(ctx, pageId); // ses anciennes adresses (R316) : la cascade du schéma ne noterait rien au journal
  // un bloc de description de la chronologie qui la citait garde son texte et perd son lien (sa légende)
  for (const b of db.prepare('SELECT evenement_id, rang FROM evenement_extrait WHERE page_id = ?').all(pageId)) {
    w.modifier('evenement_extrait', { evenement_id: b.evenement_id, rang: b.rang }, { page_id: null, section: null });
  }
  ANCRAGE.mettreDeCoteLesSynonymesDe(ctx, { table: 'page', id: pageId }); // ses synonymes ne partent pas en cascade : le mot-clé qui survit les reprend (migration 0137)
  const element = w.supprimer('page', { id: pageId }); // un mot-clé qui survit à sa page (R289) garde son nom, sa définition, sa couleur et son icône dans un repère
  // le dictionnaire des sources n'a pas d'orphelin
  for (const id of sources) if (!db.prepare('SELECT 1 FROM page_source WHERE source_id = ?').get(id)) w.supprimer('source', { id });
  if (motCle !== null) ANCRAGE.retirerLeMotCle(ctx, motCle, { adresse, element });
  else ANCRAGE.repereApresLAnnulation(ctx, element); // l'annulation garde son mot-clé : il retrouve un repère si le lot ne le lui remet pas
}

/**
 * Un mot-clé neuf du vocabulaire (noté au journal) : il prend l'id suivant (un entier jamais réutilisé, migration 0113 : serveur/edition-mots-cles.mjs#idSuivant,
 * plancher du registre de la migration) ; sa clé est celle de la règle (décision R232 : un homonyme porte les catégories qui le distinguent, sinon le
 * refus de recalculerLesCles, 409), les clés de ses homonymes recalculées et réécrites dans les textes ; non verrouillé (`verrou` non écrit : 0 par
 * défaut, décision R219 (5), même avec une adresse), sauf `verrouille` (`race-hybride`, motCleDe : décision R220 (2)) ; sa définition, NULL tant
 * qu'il n'est pas décrit ; son adresse et sa couleur (migration 0098) et son icône (migration 0116, R235) écrites seulement si elles sont données ;
 * ses catégories (`categories`, ids) et ses synonymes (`synonymes`, écritures dans l'ordre : décision R233, refuserLesSynonymes). `ancre` ({ table, id },
 * décision R309) : l'élément dont il est le mot-clé, écrit AVANT le recalcul des clés, qui lit le parent d'un sort ancré ; `parent` : le nom de la magie de ce
 * sort, qui départage dès sa création deux homonymes de même type. Refusé si son
 * libellé (ou sa clé) s'écrit comme le synonyme d'un autre mot-clé (R233 (4) : 409, `champ: 'libelle'`), ou si son adresse (refuserLeLien), sa
 * couleur (refuserLaCouleur) ou son icône (refuserLIcone) ne conviennent pas. Rend son id.
 */
export function creerMotCle(ctx, libelle, description = null, { url = null, couleur = null, icone = null, categories = [], synonymes = [], verrouille = false, ancre = null, parent = null } = {}) {
  const { db, w } = ctx;
  const base = normalize(libelle);
  if (!base) throw refus(`Mot-clé « ${libelle} » : il doit contenir au moins une lettre ou un chiffre`, { champ: 'libelle' });
  const id = idSuivant(db, 'mot_cle', { plancher: plancherDesIdsDeMotsCles() });
  const ids = categories.length ? MOTS_CLES.listeDeCategories(db, categories, `Mot-clé « ${libelle} »`) : [];
  // un mot-clé a un type, et un seul (migration 0137 : `mot_cle.categorie_id` obligatoire) ; sans numéro de décision, un refus qui en cite un devient un verrou
  const enColonne = typeEnColonne(db); // sinon (base d'avant la 0137, l'épreuve des lots) : ses catégories sont des lignes de mot_cle_categorie, comme avant
  if (enColonne && ids.length !== 1) {
    throw refus(`Mot-clé « ${libelle} » : ${ids.length ? 'un mot-clé n’a qu’un seul type' : 'un mot-clé a toujours un type, à donner à sa création'}.`, { champ: 'categories' });
  }
  // la clé : celle de la règle, sur le vocabulaire tel qu'il sera (un homonyme qui apparaît change aussi celle des autres, écrite ensuite) ; jugée strictement
  // pour lui seul : un mot-clé de page ou de sort déjà « à trancher » garde la sienne (serveur/edition-mots-cles.mjs#clesTenues) et ne bloque pas la création
  const futurs = [...motsClesDeLaBase(db, { elements: false }), { id, libelle, categories: ids, parent }];
  let cle;
  try {
    cle = clesTenues(futurs, new Map(categoriesDesMotsCles(db).map((c) => [c.id, c.libelle])), { attendent: motsClesDePageOuDeSort(db), exiges: [id] }).cles.get(id);
  } catch (e) {
    if (e instanceof HomonymesRefuses) throw MOTS_CLES.refusDesHomonymes(e, futurs);
    if (e instanceof ClesCroisees) throw new ErreurEdition(409, 'Les clés de ces mots-clés s’échangeraient : enregistrez ces modifications en deux fois.', { champ: 'libelle', mots_cles: e.ids });
    throw e;
  }
  const [pris] = synonymesPris(motsClesDeLaBase(db, { elements: false }), { id, libelle, cle });
  if (pris) {
    throw new ErreurEdition(409, `Le mot-clé « ${libelle} » ne peut pas être créé : « ${pris.synonyme} » est un synonyme du mot-clé « ${pris.m.libelle} » (décision R233 (4)).`,
      { champ: 'libelle', mot_cle: pris.m.id });
  }
  MOTS_CLES.refuserLesSynonymes(db, { id, libelle }, synonymes);
  // depuis la migration 0136, le mot-clé n'est qu'un identifiant : son nom et son adresse se lisent sur sa page ou son sort (rien n'est copié), et sa
  // définition, sa couleur et son icône vont sur sa page ou son sort (R309 (14) et (17)) ; un mot-clé sans page ni sort (nu, ou d'un type de sort) naît
  // avec un repère qui les porte
  const surLElement = nomSurLElement(db);
  const element = surLElement && (ancre?.table === 'page' || ancre?.table === 'sort') ? ancre.table : null;
  // un lot d'ancrage crée des centaines de mots-clés de suite : les adresses du site ne se relisent pas à chacun (`ctx.adressesDuLot`, oubliées par `appliquerUnLot`)
  if (url && element === null) refuserLeLien(db, { libelle, url }, ancre && ctx.voie === 'lot' ? (ctx.adressesDuLot ??= adressesDuSite(db)) : null);
  if (couleur) refuserLaCouleur({ libelle, couleur });
  if (icone) refuserLIcone({ libelle, icone });
  const verrou = verrouille && structure(db, 'mot_cle').colonnes.includes('verrou') ? { verrou: 1 } : {};
  const type = enColonne ? { categorie_id: ids[0] } : {};
  if (surLElement) w.inserer('mot_cle', { id, cle, ...type, ...verrou });
  else {
    w.inserer('mot_cle', {
      id, libelle, cle, ...type, description: description || null, ...(url ? { url } : {}), ...(couleur ? { couleur } : {}), ...(icone ? { icone } : {}), ...verrou,
    });
  }
  // le repère ou l'ancre AVANT le recalcul des clés, qui relit le nom sur l'élément
  if (surLElement && element === null) creerLeRepere(w, id, { nom: libelle, adresse: url, definition: description, couleur, icone });
  if (ancre) {
    const portes = element ? Object.fromEntries(Object.entries({ definition: description, couleur, icone }).filter(([, v]) => v)) : {};
    w.modifier(ancre.table, { id: ancre.id }, { mot_cle_id: id, ...portes });
  }
  if (!enColonne) MOTS_CLES.poserLesCategories(ctx, id, ids);
  // ses synonymes se posent sur son élément (migration 0137) : après sa page, son sort ou son repère
  if (synonymes.length) MOTS_CLES.poserLesSynonymes(ctx, id, synonymes);
  MOTS_CLES.recalculerLesCles(ctx, { exiges: [id] });
  return id;
}

/** Le plus grand id entier que la migration 0113 a donné (`plancher` de sa référence) : un mot-clé créé ne le reprend jamais, même supprimé depuis (0 sans référence). */
function plancherDesIdsDeMotsCles() {
  registreDes0113();
  return plancherDes0113;
}

/**
 * Refus de l'adresse d'un mot-clé (`m` = { libelle, url }, migration 0098 ; NULL est toujours permis) : sa forme (interne, « / » au début, ASCII
 * imprimable sans espace ni « \ », la barre finale), puis son chemin, qui doit être celui d'une page du site qui n'est pas d'exemple, d'une rubrique ou
 * d'une route fixe (lib/adresses-db.mjs#adressesDuSite, lu dans la base vivante) ; l'ancre et la requête ne sont pas vérifiées. 400, `champ: 'url'`.
 */
export function refuserLeLien(db, m, adresses = null) {
  if (m.url === null || m.url === undefined) return;
  const faute = fauteDeLUrl(m.url, adresses ?? adressesDuSite(db));
  if (faute) throw new ErreurEdition(400, `Mot-clé « ${m.libelle} » : le lien « ${m.url} » ne convient pas (${faute}).`, { champ: 'url' });
}

/**
 * Refus de la couleur d'un mot-clé (`m` = { libelle, couleur }, migration 0098 ; NULL est toujours permis) : « #rrggbb » ou une référence
 * « <famille>:<id> » que la palette connaît (lib/palette-css.mjs#fauteDeLaCouleur). 400, `champ: 'couleur'`.
 */
export function refuserLaCouleur(m) {
  if (m.couleur === null || m.couleur === undefined) return;
  const faute = fauteDeLaCouleur(m.couleur);
  if (faute) throw new ErreurEdition(400, `Mot-clé « ${m.libelle} » : la couleur « ${m.couleur} » ne convient pas (${faute}).`, { champ: 'couleur' });
}

/**
 * Refus de l'icône d'un mot-clé (`m` = { libelle, icone }, migration 0116, décision R235 ; NULL est toujours permis) : une icône de la liste du site
 * (lib/icones.mjs#ICONES, la règle de db:check : fauteDeLIcone). 400, `champ: 'icone'`.
 */
export function refuserLIcone(m) {
  if (m.icone === null || m.icone === undefined) return;
  const faute = fauteDeLIcone(m.icone);
  if (faute) throw new ErreurEdition(400, `Mot-clé « ${m.libelle} » : l’icône « ${m.icone} » ne convient pas (${faute}).`, { champ: 'icone' });
}

/**
 * L'id du mot-clé protégé `nom` (lib/mots-cles-proteges.mjs : « metier », « classe », une catégorie de classe…) pour une page créée depuis le site :
 * seulement un mot-clé dont le site se sert pour ranger ses pages (lib/mots-cles.mjs#RAISONS_DES_MOTS_CLES_PROTEGES), reconnu par son id, jamais par
 * son écriture (décision R195 : renommé sur le site de dev, il reste celui que la page reçoit) ; tout autre est refusé (le vocabulaire se gère sur le
 * Glossaire, /regles/glossaire/, et un import ne crée plus de mot-clé : tools/db/maverick.py#mot_cle). Le mot-clé « race hybride » (TAG_RACE_HYBRIDE),
 * pas encore dans la base, est créé avec la première race hybride (l'id suivant, reconnu ensuite par sa clé « race-hybride » : lib/mots-cles-proteges.mjs),
 * noté au journal avant la ligne qui le cite, verrouillé (décision R220 (2), comme les autres mots-clés dont le site se sert : R219 (2)) ; les autres
 * ne manquent jamais (verrouillés : ni supprimés ni fusionnés dans un autre depuis le site). L'écriture d'un mot-clé existant ne change pas.
 */
export function motCleDe(ctx, nom) {
  if (!RAISONS_DES_MOTS_CLES_PROTEGES.has(nom)) {
    throw refus(`Mot-clé « ${nom} » : une page créée depuis le site ne porte que les mots-clés dont le site se sert pour ranger ses pages (le vocabulaire se gère sur le Glossaire, /regles/glossaire/).`);
  }
  const { db } = ctx;
  const id = idDuProtege(nom, motsClesDeLaBase(db, { elements: false }));
  if (id !== null && lireLigne(db, 'mot_cle', { id })) return id;
  if (nom !== TAG_RACE_HYBRIDE) throw new ErreurEdition(409, `Le mot-clé « ${nom} », dont le site se sert pour ranger ses pages, manque à la base.`);
  // son type (migration 0137 : obligatoire) : celui du mot-clé « race », dont il est une variante, reconnu par son identifiant (R195 : sa clé suit son nom) ;
  // sans lui, rien n'est créé (409)
  const type = db.prepare('SELECT categorie_id FROM mot_cle WHERE id = ?').get(idDuProtege('race'))?.categorie_id;
  if (!type) throw new ErreurEdition(409, `Le mot-clé « ${nom} », dont le site se sert pour ranger ses pages, manque à la base, et il ne peut pas être créé : le mot-clé « race » dont il prend le type manque aussi.`);
  return creerMotCle(ctx, MOT_CLE_RACE_HYBRIDE, null, { verrouille: true, categories: [type] });
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Glossaire : balises des mots-clés dans les textes (lib/mots-cles-balises.mjs)
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Le vocabulaire de la base vivante, prêt à résoudre les refs des balises (lu à chaque besoin : un lot peut le changer). */
export const vocabulaireVivant = (db) => vocabulaireDesMotsCles(motsClesDeLaBase(db, { elements: false }));

/**
 * Ce qui fait d'un texte affiché de lien saisi autre chose qu'un texte simple : une marque Markdown (« * », « _ », « ` », « ~ », « \ », crochets), une
 * balise HTML (« < », « > ») ou du glossaire (accolades, « | »), un saut de ligne. Un tel lien est refusé (choix du leader-technique), sinon
 * lib/liens-en-mots-cles.mjs#baliseDuLien en ferait une balise au texte mis en forme (« [**x**](/races/) » → « {{race|**x**}} »).
 */
const TEXTE_DE_LIEN_NON_SIMPLE = /[*_`~\\[\]<>{}|\n\r]/;

/**
 * La valeur d'un champ texte sans les liens internes qu'elle AJOUTE (migration 0098 : un lien se donne par la balise du mot-clé de sa page) : chaque
 * `[[cible]]`, `[[cible|texte]]` ou `[texte](/adresse)` absent de `avant` (la valeur en place ; hors code dans un texte mis en forme ; un lien externe
 * n'est pas lu, un lien de LIENS_GARDES reste) devient la balise, texte affiché gardé (lib/liens-en-mots-cles.mjs#baliseDuLien, forme canonique de la
 * colonne), du SEUL mot-clé qui mène à l'adresse visée : celle de la page qu'un `[[…]]` désigne (résolu comme le site,
 * lib/wikilinks-resolution.mjs ; une page d'exemple n'en a pas), ou l'adresse écrite (lib/mots-cles-liens.mjs#motsClesDeLAdresse). Aucun mot-clé,
 * plusieurs, une cible introuvable ou ambiguë : refus 400 { champ, liens }, qui renvoie au Glossaire ; un texte affiché vide ou qui n'est pas un texte
 * simple (TEXTE_DE_LIEN_NON_SIMPLE) : le même refus, qui demande la balise du mot-clé avec un texte simple.
 * `exemple` : une page d'exemple, dont les liens restent.
 */
function texteSansLiens(ctx, champ, colonne, valeur, avant, quoi, { exemple = false } = {}) {
  if (exemple || !CHAMPS_DE_TEXTE.includes(champ.type) || typeof valeur !== 'string' || (!valeur.includes('[[') && !valeur.includes(']('))) return valeur;
  const markdown = champ.type === 'markdown';
  const deja = new Map();
  for (const l of typeof avant === 'string' ? liensDuTexte(avant, { markdown }) : []) deja.set(l.brut, (deja.get(l.brut) ?? 0) + 1);
  const ajoutes = liensDuTexte(valeur, { markdown }).filter((l) => {
    if (l.sorte === 'markdown' && lienGarde(l.cible)) return false;
    const n = deja.get(l.brut) ?? 0;
    if (n > 0) deja.set(l.brut, n - 1);
    return n === 0;
  });
  if (!ajoutes.length) return valeur;
  const { db } = ctx;
  const motsCles = motsClesDeLaBase(db, { elements: false });
  let index = null;
  const adresseDuLien = (lien) => {
    if (lien.sorte === 'markdown') return lien.cible;
    index ??= indexDesLiens(db);
    const r = resoudreLeLien(index, lien.cible);
    return r?.entry && r.entry.statut !== 'example' ? adresseDeLaPageEnBase(db, r.entry.id) : null;
  };
  const refuses = [];
  const nonSimples = [];
  let sortie = '';
  let dernier = 0;
  for (const lien of ajoutes) {
    if (!lien.texte || TEXTE_DE_LIEN_NON_SIMPLE.test(lien.texte)) {
      refuses.push(lien.brut);
      nonSimples.push(lien.brut);
      continue;
    }
    const adresse = adresseDuLien(lien);
    const candidats = adresse ? motsClesDeLAdresse(motsCles, adresse) : [];
    const balise = candidats.length === 1
      ? baliseDuLien(lien, candidats[0], { markdown, tableau: markdown && dansUneLigneDeTableau(valeur, lien.debut) })
      : null;
    if (!balise) {
      refuses.push(lien.brut);
      continue;
    }
    sortie += valeur.slice(dernier, lien.debut) + balise;
    dernier = lien.fin;
  }
  if (refuses.length) {
    const sansMotCle = refuses.filter((b) => !nonSimples.includes(b));
    const liste = (l) => l.map((b) => `« ${b} »`).join(', ');
    const raisons = [];
    if (nonSimples.length) {
      raisons.push(`${liste(nonSimples)} : le texte d’un lien n’a ni mise en forme ni balise ; écrire la balise du mot-clé qui mène à la page avec un `
        + 'texte simple (« {{clé}} » ou « {{clé|texte}} »)');
    }
    if (sansMotCle.length) {
      raisons.push(`${liste(sansMotCle)} : un lien vers une page du site s’écrit avec la balise du mot-clé qui y mène (« {{clé}} » ou « {{clé|texte}} ») ; `
        + `aucun mot-clé ne mène à ${sansMotCle.length > 1 ? 'ces adresses' : 'cette adresse'}, ou plusieurs`);
    }
    throw refus(`${quoi} : ${raisons.join(' — ')} — voir le Glossaire (${ADRESSE_DU_GLOSSAIRE}), où un mot-clé reçoit son lien.`,
      { champ: colonne, liens: refuses });
  }
  return sortie + valeur.slice(dernier);
}

/** L'index des liens `[[…]]` de la base vivante (titres, slugs et alias de toutes les pages, comme le site : lib/wikilinks-resolution.mjs). */
function indexDesLiens(db) {
  const pages = db.prepare('SELECT id, type, slug, titre, statut FROM page').all();
  const alias = new Map();
  for (const a of db.prepare('SELECT page_id, texte FROM alias ORDER BY page_id, ordre').all()) (alias.get(a.page_id) ?? alias.set(a.page_id, []).get(a.page_id)).push(a.texte);
  return buildIndex(pages.map((p) => ({ id: p.id, type: p.type, slug: p.slug, title: p.titre, aliases: alias.get(p.id) ?? [], statut: p.statut })));
}

/**
 * La valeur d'un champ texte sous sa forme canonique (lib/mots-cles-balises.mjs#formeCanonique : selon le champ, un texte mis en forme ou un texte de
 * case) ; refus 400 pour une balise qui ne vise aucun mot-clé ou dont la ref est ambiguë (le libellé de plusieurs homonymes, décision R232 (4) : la clé
 * est à écrire ; `homonymes` : leurs clés), sauf si `avant` (la
 * valeur en place) avait déjà cette ref (le texte d'avant la suppression d'un mot-clé, ou d'avant l'ambiguïté : il se modifie sans être bloqué), et pour
 * le mode complet dans un texte de case.
 */
function texteAvecMotsClesCanoniques(ctx, champ, valeur, avant, quoi) {
  if (!CHAMPS_DE_TEXTE.includes(champ.type) || typeof valeur !== 'string' || !valeur.includes('{{')) return valeur;
  const vocabulaire = vocabulaireVivant(ctx.db);
  const markdown = champ.type === 'markdown';
  const { texte, inconnues, ambigues, complets } = formeCanonique(valeur, vocabulaire, { markdown });
  const deja = typeof avant === 'string' ? formeCanonique(avant, vocabulaire, { markdown }) : { inconnues: [], ambigues: [] };
  const nouvelles = inconnues.filter((r) => !deja.inconnues.includes(r));
  if (nouvelles.length) {
    const liste = nouvelles.map((r) => `« {{${r}}} »`).join(', ');
    throw refus(`${quoi} : ${liste} ne cite${nouvelles.length > 1 ? 'nt' : ''} aucun mot-clé du vocabulaire (un mot-clé se crée sur le Glossaire, /regles/glossaire/, en mode modification).`, { refs: nouvelles });
  }
  if (complets.length) {
    const liste = complets.map((r) => `« {{${r}:}} »`).join(', ');
    throw refus(`${quoi} : ${liste} — le mode complet ne s’écrit que dans un texte mis en forme (guide, Codex, chronologie, panneaux de règles) ; ici, écrivez « {{clé|texte}} ».`, { refs: complets });
  }
  const douteuses = ambigues.filter((r) => !deja.ambigues.includes(r));
  if (douteuses.length) {
    const details = douteuses.map((r) => {
      const { homonymes } = ambiguiteDe(vocabulaire, r);
      return `« {{${r}}} » est le libellé de ${homonymes.length} mots-clés (${homonymes.map((m) => `« {{${m.cle}}} »`).join(', ')})`;
    });
    throw refus(`${quoi} : ${details.join(' ; ')} : écrivez la clé du mot-clé voulu (décision R232 (4)).`,
      { refs: douteuses, homonymes: douteuses.map((r) => ambiguiteDe(vocabulaire, r).homonymes.map((m) => m.cle)) });
  }
  return texte;
}

/**
 * Les textes de la base qui citent le mot-clé `id` par une balise (colonnes « ligne », « texte », « markdown » des tables de TABLES : le corps des pages
 * du guide et du Codex, les définitions des autres mots-clés…), réécrits par `reecrire(texte, { markdown })` : chaque ligne par une modification
 * ordinaire du lot (modifier : dérivations, colonnes dérivées, journal). Les pages qui suivent leurs tables (races, classes, armes…) ne sont pas
 * réécrites ici : leur corps est refait quand leur table l'est ; seule leur définition (`page.definition`, celle de leur mot-clé : migration 0136) l'est, par
 * le journal. `sauf` : le mot-clé à laisser (le mot-clé supprimé lui-même) : sa ligne d'avant la migration 0136, sinon la définition de son élément (son
 * repère ; la seule définition de sa page ou de son sort, dont le corps, le résumé et les autres textes sont réécrits). Rend le nombre de lignes réécrites.
 */
function reecrireLesBalises(ctx, id, reecrire, { sauf = null } = {}) {
  const { db } = ctx;
  const vocabulaire = vocabulaireVivant(db);
  let n = 0;
  for (const [table, modele] of Object.entries(TABLES)) {
    if (!tableExiste(db, table)) continue;
    const enPlace = structure(db, table).colonnes;
    const colonnes = Object.entries(modele.colonnes).filter(([c, champ]) => CHAMPS_DE_TEXTE.includes(champ.type) && enPlace.includes(c)).map(([c]) => c);
    if (!colonnes.length) continue;
    const lignes = db.prepare(`SELECT * FROM "${table}" WHERE ${colonnes.map((c) => `instr("${c}", '{{') > 0`).join(' OR ')}`).all();
    for (const l of lignes) {
      if (sauf !== null && ((table === 'mot_cle' && l.id === sauf) || (table === 'repere' && l.mot_cle_id === sauf))) continue;
      // la définition de la page ou du sort du mot-clé `sauf` : la sienne, laissée ; le reste de la ligne est réécrit
      const definitionLaissee = sauf !== null && (table === 'page' || table === 'sort') && l.mot_cle_id === sauf;
      // la définition d'une page (celle de son mot-clé), de toute page : écrite par le journal, aucune route ne l'écrit (PAGE.colonnes la refuse)
      if (table === 'page' && !definitionLaissee && typeof l.definition === 'string' && motsClesCites(l.definition, vocabulaire, { markdown: false }).includes(id)) {
        const definition = reecrire(l.definition, { markdown: false });
        if (definition !== l.definition) {
          ctx.w.modifier('page', { id: l.id }, { definition });
          n += 1;
        }
      }
      if (table === 'page' && !texteDePageModifiable(l.type)) continue; // une page qui suit ses tables : rien d'autre
      const valeurs = {};
      for (const c of colonnes) {
        if ((table === 'page' && c === 'definition') || (definitionLaissee && c === 'definition')) continue;
        const markdown = modele.colonnes[c].type === 'markdown';
        if (typeof l[c] !== 'string' || !motsClesCites(l[c], vocabulaire, { markdown }).includes(id)) continue;
        const nouveau = reecrire(l[c], { markdown });
        if (nouveau !== l[c]) valeurs[c] = nouveau;
      }
      if (!Object.keys(valeurs).length) continue;
      // un texte gelé (raisonDuGel) n'est jamais réécrit depuis le site (décision R222 (1)) : la fusion qui toucherait la définition d'un mot-clé
      // verrouillé est refusée avant (definitionsVerrouilleesQuiCitent) ; un autre texte gelé (une monnaie) la refuse ici, en 409, le lot annulé ; au
      // rejeu (`ctx.gel` faux), il est réécrit comme les autres (R219 (6)). La définition d'un mot-clé ancré suit la balise : ce n'est pas un geste sur lui (R309)
      modifier(ctx, { op: 'modifier', table, cle: cleDe(db, table, l), valeurs }, { reecriture: true });
      n += 1;
    }
  }
  return n;
}

/**
 * Décision R223 (2) : les mentions `mentions` (mentionsDe) du mot-clé `m`, que sa suppression forcée remplace dans le lot, chacune par le chemin normal
 * d'une modification (journal, dérivations) : une balise d'une colonne de texte du modèle devient le libellé (lib/mots-cles-balises.mjs#
 * remplacerParLeTexteAffiche) par l'opération « modifier » (forme canonique, Markdown sûr, ancres, colonnes dérivées et pages refaites, gel de `ctx.gel`) ;
 * une étiquette de page est retirée ; une colonne hors du modèle suit la dérivation de sa ligne ; puis ce qui reste dans une colonne dérivée (le corps
 * ou le résumé d'une page typée que ses tables ne refont pas : une page d'exemple, un texte d'import) est réécrit comme le rejeu le fait
 * (balisesDesColonnesDerivees), noté au journal. Les mentions que le site ne sait pas remplacer sont refusées avant (mentionsQueLeSiteNeReecritPas) ;
 * MOT_CLE.supprimer vérifie ensuite qu'il n'en reste aucune. Rend { balises, etiquettes } : les nombres de mentions remplacées et d'étiquettes retirées.
 */
function remplacerLesMentions(ctx, m, mentions) {
  const { db, w } = ctx;
  const vocabulaire = vocabulaireVivant(db);
  const remplace = (table, colonne, texte) => remplacerParLeTexteAffiche(texte, vocabulaire, m.id, { markdown: typeDeTexte(table, colonne) === 'markdown' });
  const parLigne = new Map();
  for (const x of mentions) {
    if (x.comment !== 'balise' || (x.table === 'page' && colonneDerivee('page', x.cle, x.colonne))) continue;
    const champ = TABLES[x.table]?.colonnes?.[x.colonne];
    if (!champ || !CHAMPS_DE_TEXTE.includes(champ.type)) continue; // hors du modèle : refaite par la dérivation de sa ligne
    const k = `${x.table}\u0000${JSON.stringify(x.cle)}`;
    if (!parLigne.has(k)) parLigne.set(k, { table: x.table, cle: x.cle, colonnes: new Set() });
    parLigne.get(k).colonnes.add(x.colonne);
  }
  for (const { table, cle, colonnes } of parLigne.values()) {
    const ligne = lireLigne(db, table, cle);
    if (!ligne) continue;
    const valeurs = {};
    for (const c of colonnes) {
      const texte = remplace(table, c, ligne[c]);
      if (texte !== ligne[c]) valeurs[c] = texte;
    }
    // la définition d'une page (celle de son mot-clé, migration 0136) : par le journal, pour toute page (aucune route ne l'écrit : PAGE.colonnes)
    if (table === 'page' && 'definition' in valeurs) {
      w.modifier('page', cleDe(db, 'page', ligne), { definition: valeurs.definition });
      delete valeurs.definition;
    }
    if (Object.keys(valeurs).length) modifier(ctx, { op: 'modifier', table, cle: cleDe(db, table, ligne), valeurs }, { reecriture: true });
  }
  const etiquettes = mentions.filter((x) => x.comment === 'etiquette');
  for (const x of etiquettes) w.supprimer('page_tag', x.cle);
  for (const x of mentionsDe(db, m.id)) {
    if (x.comment !== 'balise' || x.table !== 'page' || !colonneDerivee('page', x.cle, x.colonne)) continue;
    const ligne = lireLigne(db, 'page', x.cle);
    const texte = remplace('page', x.colonne, ligne?.[x.colonne]);
    if (ligne && texte !== ligne[x.colonne]) w.modifier('page', cleDe(db, 'page', ligne), { [x.colonne]: texte });
  }
  return { balises: mentions.length - etiquettes.length, etiquettes: etiquettes.length };
}

/**
 * Décision R222 (1) : les mots-clés verrouillés (raisonDuGel) dont la définition, ou un autre texte de la ligne, cite le mot-clé `id` par une balise
 * (son id, son écriture ou son abréviation : motsClesCites, comme reecrireLesBalises) : [{ id, libelle }], par écriture. Un mot écrit sans balise
 * n'est pas une citation. La fusion de `id` est refusée tant que la liste n'est pas vide (serveur/edition-chronologie.mjs#fusionner). Vide sur une
 * base d'avant la 0110.
 */
function definitionsVerrouilleesQuiCitent(db, id) {
  return definitionsVerrouilleesQuiCitentChacun(db).get(id) ?? [];
}

/**
 * definitionsVerrouilleesQuiCitent pour tous les mots-clés en un seul passage : Map(id cité → [{ id, libelle }], par écriture) ; un mot-clé que rien
 * de verrouillé ne cite est absent. Le vocabulaire du Glossaire en tire le refus prévu d'une suppression forcée (décision R223 (4) : refusDesForcages).
 */
function definitionsVerrouilleesQuiCitentChacun(db) {
  const sortie = new Map();
  if (!structure(db, 'mot_cle').colonnes.includes('verrou')) return sortie;
  const vocabulaire = vocabulaireVivant(db);
  // depuis la migration 0136, le nom et la définition d'un mot-clé se lisent sur son élément (la vue v_mot_cle : sa page, sinon son sort, sinon son repère)
  const surLElement = nomSurLElement(db);
  const colonnes = surLElement ? ['libelle', 'description']
    : Object.entries(TABLES.mot_cle.colonnes).filter(([, champ]) => CHAMPS_DE_TEXTE.includes(champ.type)).map(([c]) => c);
  const lus = surLElement ? 'SELECT id, cle, libelle, description FROM v_mot_cle' : 'SELECT * FROM mot_cle';
  for (const m of db.prepare(`${lus} WHERE verrou = 1 AND (${colonnes.map((c) => `instr("${c}", '{{') > 0`).join(' OR ')}) ORDER BY cle, id`).all()) {
    const cites = new Set(colonnes.flatMap((c) => (typeof m[c] === 'string'
      ? motsClesCites(m[c], vocabulaire, { markdown: TABLES.mot_cle.colonnes[c].type === 'markdown' }) : [])));
    for (const id of cites) {
      if (id === m.id) continue;
      if (!sortie.has(id)) sortie.set(id, []);
      sortie.get(id).push({ id: m.id, libelle: m.libelle });
    }
  }
  return sortie;
}

/**
 * Décision R223 (2) et le statu quo de son lot 1 : les mentions d'un mot-clé (lib/mentions-des-mots-cles.mjs#mentionsDe) que sa suppression forcée ne
 * saurait pas remplacer par le chemin normal d'une modification — à refuser avant toute écriture. Se remplacent :
 *   - une étiquette de page (page_tag), retirée ;
 *   - une balise d'une colonne de texte du modèle (CHAMPS_DE_TEXTE de TABLES), par l'opération « modifier » — sauf une table figée (TABLES_FIGEES : une
 *     monnaie), la page qui ne se modifie pas ici (texteDePageModifiable : ni guide ni Codex) et, `gel` vrai, la définition d'un mot-clé verrouillé
 *     (raisonDuGel ; refusée avant, avec sa liste : definitionsVerrouilleesQuiCitent) ;
 *   - une balise d'une colonne dérivée (colonneDerivee : le corps et le résumé d'une page typée, pages d'exemple comprises) : refaite depuis les tables
 *     réécrites, ou réécrite elle-même (serveur/edition-chronologie.mjs#MOT_CLE, comme le rejeu : balisesDesColonnesDerivees) ;
 *   - une balise d'une colonne hors du modèle tirée d'une autre de la même ligne qui se remplace (metier.artisanat_brut d'artisanat_texte,
 *     materiau_arme.effet_secondaire de l'effet) : refaite par la dérivation de son domaine ; MOT_CLE.supprimer vérifie à la fin qu'il ne reste rien.
 * Rend les mentions bloquantes (la forme de mentionsDe), [] si toutes se remplacent.
 */
function mentionsQueLeSiteNeReecritPas(db, mentions, { gel = true } = {}) {
  const reecrite = (x) => {
    if (x.comment === 'etiquette') return true;
    if (x.table === 'page' && colonneDerivee('page', x.cle, x.colonne)) return true;
    const champ = TABLES[x.table]?.colonnes?.[x.colonne];
    if (!champ || !CHAMPS_DE_TEXTE.includes(champ.type) || TABLES_FIGEES[x.table]) return false;
    const ligne = lireLigne(db, x.table, x.cle);
    if (!ligne) return false;
    // la définition d'une page (celle de son mot-clé, migration 0136) se réécrit sur toute page, par le journal (remplacerLesMentions)
    if (x.table === 'page' && x.colonne !== 'definition' && !texteDePageModifiable(ligne.type)) return false;
    return !(gel && raisonDuGel(x.table, ligne));
  };
  const ok = new Set(mentions.filter(reecrite).map((x) => `${x.table}\u0000${JSON.stringify(x.cle)}`));
  return mentions.filter((x) => !reecrite(x) && !(x.comment === 'balise' && !TABLES[x.table]?.colonnes?.[x.colonne] && ok.has(`${x.table}\u0000${JSON.stringify(x.cle)}`)));
}

/**
 * Le refus prévu de la suppression forcée de chacun des mots-clés `motsCles` ([{ id, libelle, url, verrou, mentions }], le vocabulaire du Glossaire :
 * serveur/edition-chronologie.mjs#vocabulaire) : Map(id → la raison, ou null si elle passerait). Les mêmes contrôles que MOT_CLE.supprimer, dans le
 * même ordre (verrou, étiquette de sort, définition verrouillée qui le cite, adresse qui mène sans ancre à une page de la base, mentions que le site ne réécrit pas),
 * sauf le contrôle final (les dérivations qui refont les textes hors du modèle), que seul l'enregistrement fait.
 */
export function refusDesForcages(db, motsCles) {
  const verrouilles = definitionsVerrouilleesQuiCitentChacun(db);
  const adresses = indexDesAdresses(db);
  const ancres = motsClesAncres(db);
  return new Map(motsCles.map((m) => [m.id, CHRONOLOGIE.refusDuForcage(db, m, m.mentions ?? [], { verrouilles: verrouilles.get(m.id) ?? [], adresses, ancres })?.message ?? null]));
}

/**
 * Décision R424 : ce que la suppression forcée de chacun des mots-clés `motsCles` (ceux qui passeraient : sans refus) emporterait, pour la confirmation avant
 * l'envoi : Map(id → { page: { id, titre }, pages: [{ id, titre }], lignes: [{ table, n }], fiches: [{ fiche, retraits }] }), les seuls mots-clés dont l'adresse
 * mène à une page de la base. Rien n'est écrit (les retraits des fiches sont joués puis défaits). `fiches` : le format de noterLesRetraits, que
 * lib/edition-modele.mjs#annonceDeLaSuppressionForcee dit.
 */
export function emporteDesForcages(db, motsCles) {
  const sortie = new Map();
  const adresses = indexDesAdresses(db);
  for (const m of motsCles) {
    const page = typeof m.url === 'string' && m.url && !/#./.test(m.url) ? pageDeLAdresse(adresses, m.url) : null;
    if (page === null) continue;
    const plan = planDeLaPage(db, page);
    const resume = resumeDuPlan(db, plan);
    const acc = SUPPRESSION_DE_PAGE.fichesDuPlan(db, plan, (b, p, a) => SUPPRESSION_DE_PAGE.retirerDesFichesLePlan(b, p, a));
    const fiches = acc.size ? noterLesRetraitsPourApercu(db, acc) : [];
    sortie.set(m.id, { page: { id: page, titre: resume.pages.at(-1)?.titre ?? page }, pages: resume.pages, lignes: resume.lignes, fiches });
  }
  return sortie;
}

/** Les fiches touchées d'un accumulateur de retraits, sans rien écrire : libellé de chaque fiche et description de ses retraits (comme noterLesRetraits). */
function noterLesRetraitsPourApercu(db, acc) {
  const numeros = numerosDesFichesDeJoueur(db);
  const fiches = [];
  for (const [id, e] of acc) {
    const p = db.prepare('SELECT id AS personnage, nom, nature FROM main.personnage WHERE id = ?').get(id);
    if (!p || !e.retraits.length) continue;
    fiches.push({ fiche: libelleDeFiche(p, numeros), retraits: [...e.retraits].sort(ordreDesRetraits).map(descriptionDuRetrait) });
  }
  return fiches.sort((a, b) => ordreDesLibelles(a.fiche, b.fiche));
}

/**
 * Une page neuve (type, slug, titre…) : refusée si l'id existe déjà. Sa provenance est sa première (et seule) source, comme pour les pages importées
 * (`sources:` du `.md`) : la source « Site de dev › édition du AAAA-MM-JJ » (table source, id comme tools/db/maverick.py#decouper_source), partagée
 * par les pages créées le même jour. Son adresse (tirée de l'id) : refusée si une autre page vivante la tient (une page renommée, R316 : 409 qui la nomme) ;
 * une ancienne adresse, elle la reprend (sa ligne de page_ancienne_adresse est retirée, décision 3 de docs/chantier-adresses.md). `index` :
 * indexDesAdresses(db, { exemples: true }) que l'appelant a déjà lu pour choisir l'identifiant. `motCle` (une page de notion, serveur/edition-notions.mjs) :
 * absent, la page reçoit un mot-clé neuf (ANCRAGE.ancrerLaPage) ; l'id d'un mot-clé, elle est insérée avec lui pour ancre ; null, elle est créée sans ancre
 * (l'appelant crée ensuite son mot-clé, qui la prend pour ancre).
 */
function creerPage(ctx, { type, slug, titre, resume = null, corps, motsCles = [], index, motCle = undefined }) {
  const { db, w, instant } = ctx;
  if (!slug) throw refus(`« ${titre} » : le nom doit contenir au moins une lettre ou un chiffre`);
  const origine = FAMILLE_DES_PAGES_DU_SITE[type];
  if (!origine) throw refus(`pages ${type} : pas de création depuis le site`);
  const id = `${type}/${slug}`;
  if (lireLigne(db, 'page', { id })) throw new ErreurEdition(409, `La page ${id} existe déjà : choisissez un autre nom.`);
  const adresse = adresseDeLaPage(id, null); // une page neuve n'a pas de segment renommé
  const tenue = ADRESSES.adressePrise(db, adresse, { index });
  const autre = tenue ? lireLigne(db, 'page', { id: tenue }) : null; // une route ou un nom réservé : la création les évite déjà (edition-plan.mjs#idPris)
  if (autre) {
    throw new ErreurEdition(409, `L’adresse ${adresse} est déjà celle de la page « ${autre.titre} » (${autre.id}) : choisissez un autre nom.`, { page: autre.id });
  }
  const texte = provenance(instant);
  w.inserer('page', {
    id, type, slug, titre, titre_cle: normalize(titre), resume, corps_md: corps, statut: 'draft',
    origine, source_ref: texte, ...(motCle ? { mot_cle_id: motCle } : {}),
  });
  motsCles.forEach((motCle, ordre) => w.inserer('page_tag', { page_id: id, ordre, tag_id: motCleDe(ctx, motCle) }));
  const source = `ref:${normalize(texte)}`;
  if (!lireLigne(db, 'source', { id: source })) {
    w.inserer('source', { id: source, nature: 'libelle', texte, url: null, classeur_id: null });
  }
  w.inserer('page_source', { page_id: id, ordre: 0, source_id: source });
  ADRESSES.libererLAdresse(ctx, adresse);
  // son mot-clé (R309) ; null : le nom attend, la page est créée quand même. Une page de notion a déjà le sien, ou le reçoit ensuite
  if (motCle === undefined) ANCRAGE.ancrerLaPage(ctx, { id, type, titre });
  return id;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Métiers (tables metier, metier_bonus, metier_objet_depart, metier_recette_famille ; page metiers/<slug>)
// ---------------------------------------------------------------------------------------------------------------------------------------------
const competences = (db) => db.prepare('SELECT id, nom, caracteristique_id, ordre FROM competence ORDER BY ordre').all().map((c) => ({ ...c }));
const caracteristiques = (db) => db.prepare('SELECT id, nom FROM caracteristique ORDER BY ordre').all();
const objetsDuGlossaire = (db) => db.prepare('SELECT id, nom_cle FROM objet_depart').all();
const COLONNES_D_ARTISANAT = ['artisanat_texte', 'test_carac_1_id', 'test_carac_2_id'];

/**
 * Colonnes de la ligne de metier que l'artisanat détermine (décision R34) : le texte et les deux caractéristiques se modifient, « Artisanat possible »
 * (artisanat_brut), le test écrit (test_brut) et peut_fabriquer en sont recalculés. Sans texte, rien à fabriquer : les caractéristiques partent avec ;
 * une seule caractéristique est refusée. Le test garde son écriture (« PERCEPTION x2 ») tant que ses caractéristiques ne changent pas.
 */
function colonnesArtisanat(db, ligne, avant = null) {
  const texte = ligne.artisanat_texte ?? null;
  let [c1, c2] = texte ? [ligne.test_carac_1_id ?? null, ligne.test_carac_2_id ?? null] : [null, null];
  if ((c1 === null) !== (c2 === null)) throw refus('Artisanat : choisissez les deux caractéristiques (ou aucune).');
  const inchangees = avant && avant.test_brut && c1 === avant.test_carac_1_id && c2 === avant.test_carac_2_id;
  const test = c1 === null ? null : inchangees ? avant.test_brut : testDArtisanat(c1, c2, caracteristiques(db));
  return { artisanat_texte: texte, test_carac_1_id: c1, test_carac_2_id: c2, test_brut: test, peut_fabriquer: texte ? 1 : 0, artisanat_brut: artisanatBrut(texte, test) };
}

/**
 * Les liens de règle des métiers que des lots rejoués ont touchés (rejouerLeJournal) : un lot noté avant la décision R33 a pu insérer des bonus sans
 * leur compétence ou attribut, ou changer un équipement sans ses objets de départ (metier_objet_depart, R35). Ils sont refaits depuis les champs, avec
 * les découpages de l'édition, sans être notés au journal (le même rejeu redonne les mêmes lignes : la base vivante reste d'accord).
 */
function completerLesMetiers(db, ids) {
  const tables = new Set();
  const comp = competences(db);
  const objets = objetsDuGlossaire(db);
  const lier = db.prepare(`UPDATE metier_bonus SET competence_id = ?, attribut = ? WHERE metier_id = ? AND rang = ? AND option = ? AND texte = ?
    AND (competence_id IS NOT ? OR attribut IS NOT ?)`);
  for (const id of ids) {
    const metier = lireLigne(db, 'metier', { id });
    if (!metier) continue;
    for (const b of decouperBonus(metier.bonus_brut, comp)) {
      if (lier.run(b.competence_id, b.attribut, id, b.rang, b.option, b.texte, b.competence_id, b.attribut).changes) tables.add('metier_bonus');
    }
    const voulus = decouperEquipement(metier.equipement_brut, objets);
    const enPlace = db.prepare('SELECT rang, option, texte, objet_depart_id FROM metier_objet_depart WHERE metier_id = ? ORDER BY rang, option').all(id);
    if (JSON.stringify(enPlace.map((o) => ({ ...o }))) === JSON.stringify(voulus)) continue;
    const source = provenanceDeDetail(metier.source_ref, 'Équipement supplémentaire possible');
    db.prepare('DELETE FROM metier_objet_depart WHERE metier_id = ?').run(id);
    const inserer = db.prepare(`INSERT INTO metier_objet_depart (metier_id, rang, option, texte, objet_depart_id, origine, source_ref)
      VALUES (?, ?, ?, ?, ?, 'docs_typees', ?)`);
    for (const o of voulus) inserer.run(id, o.rang, o.option, o.texte, o.objet_depart_id, source);
    tables.add('metier_objet_depart');
  }
  return tables;
}

function deriverMetier(ctx, avant, apres) {
  const { db, w } = ctx;
  const id = apres.id;
  const page = lireLigne(db, 'page', { id });
  if (apres.bonus_brut !== avant?.bonus_brut) {
    // 0187 : la cible et sa clé (cible, cible_cle) ne sont plus stockées (competence_id et attribut les redisent)
    synchroniser(ctx, 'metier_bonus', { metier_id: id }, decouperBonus(apres.bonus_brut, competences(db)).map(({ cible, cible_cle, ...ligne }) => ligne),
      { origine: 'docs_typees', source_ref: provenanceDeDetail(apres.source_ref, 'Bonus') });
  }
  if (apres.artisanat_brut !== avant?.artisanat_brut) {
    synchroniser(ctx, 'metier_recette_famille', { metier_id: id }, famillesDeRecette(apres.artisanat_brut),
      { origine: 'docs_typees', source_ref: provenanceDeDetail(apres.source_ref, 'Artisanat possible') });
  }
  if (apres.equipement_brut !== avant?.equipement_brut) {
    synchroniser(ctx, 'metier_objet_depart', { metier_id: id }, decouperEquipement(apres.equipement_brut, objetsDuGlossaire(db)),
      { origine: 'docs_typees', source_ref: provenanceDeDetail(apres.source_ref, 'Équipement supplémentaire possible') });
  }
  if (!page) return;
  // corps : seuls les champs des colonnes modifiées sont réécrits, en entier (paragraphes compris), leurs [[liens]] gardés tant que leur texte reste
  // écrit ; résumé : première phrase du premier paragraphe de la description (lib/corps-metiers.mjs)
  const { corps_md: corps, resume } = pageDuMetier(page.corps_md, avant, apres);
  w.modifier('page', { id }, { titre: apres.nom, titre_cle: normalize(apres.nom), resume, corps_md: corps });
}

const METIER = {
  /** Colonnes de la même ligne qui suivent les colonnes modifiées : l'artisanat recalculé quand l'une de ses trois colonnes change. */
  colonnes: (ctx, ligne, valeurs, avant) => (COLONNES_D_ARTISANAT.some((c) => c in valeurs) ? colonnesArtisanat(ctx.db, ligne, avant) : {}),
  deriver: deriverMetier,
  creer(ctx, valeurs) {
    const { db, w, instant } = ctx;
    const ligne = { ...valeurs, equipement_brut: valeurs.equipement_brut ?? RIEN };
    const slug = normalize(ligne.nom);
    const artisanat = colonnesArtisanat(db, ligne);
    const id = creerPage(ctx, {
      type: 'metiers', slug, titre: ligne.nom, resume: resumeDuMetier(ligne.description) || null, corps: corpsDeMetier({ ...ligne, ...artisanat }), motsCles: ['metier'],
    });
    const metier = w.inserer('metier', {
      id, nom: ligne.nom, nom_cle: slug, description: ligne.description ?? '', bonus_brut: ligne.bonus_brut ?? '', artisanat_brut: artisanat.artisanat_brut,
      peut_fabriquer: artisanat.peut_fabriquer, artisanat_texte: artisanat.artisanat_texte, test_brut: artisanat.test_brut, test_carac_1_id: artisanat.test_carac_1_id,
      test_carac_2_id: artisanat.test_carac_2_id, equipement_brut: ligne.equipement_brut, avantage_brut: ligne.avantage_brut ?? null,
      origine: 'docs_typees', source_ref: `${provenance(instant)} › ${ligne.nom} › champs de la page`, remarque: null,
    });
    deriverMetier(ctx, null, metier);
    return { id, resume: `Métier créé : ${ligne.nom}` };
  },
  supprimer(ctx, cle) {
    const { db, w } = ctx;
    const metier = lireLigne(db, 'metier', cle);
    if (!metier) throw new ErreurEdition(404, 'Métier introuvable.');
    refuserSiUnMotCleYMene(db, metier.id, metier.nom);
    // son mot-clé (R309) : contrôlé avant les fiches, dont les retraits gardés en mémoire ne se défont pas
    const motCle = ANCRAGE.motCleARetirer(ctx, { table: 'page', id: metier.id });
    // les fiches qui l'ont le perdent, avec une note datée (R42) : avant sa suppression (clés étrangères contrôlées, son nom encore lisible)
    retirerDesFiches(db, { metiers: [metier.id] }, ctx.retraits);
    for (const t of ['metier_bonus', 'metier_objet_depart', 'metier_recette_famille']) synchroniser(ctx, t, { metier_id: metier.id }, []);
    // ses écarts entre sources (Enchanteur, Forgeron) partent avec lui : sinon des traces orphelines que db:check refuse
    for (const t of ['ecart_source']) synchroniser(ctx, t, { entite_table: 'metier', entite_id: metier.id }, []);
    w.supprimer('metier', { id: metier.id });
    supprimerPage(ctx, metier.id, { motCle });
    return { id: metier.id, resume: `Métier supprimé : ${metier.nom}` };
  },
};

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Magies (tables magie, mode_hyper_effet) et sorts (sort, sort_type, sort_mode, sort_bonus_maitrise, sort_etat)
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Caractéristique reconnue dans « Caractéristique bonus » (« FORCE ») ; NULL pour une écriture qui n'en nomme pas une seule (« AU CHOIX ou ALÉATOIRE »). */
function caracteristiqueDe(db, brut) {
  if (!brut) return null;
  return caracteristiques(db).find((c) => normalize(c.nom) === normalize(texteSansBalises(brut)))?.id ?? null;
}

const MAGIE = {
  colonnes(ctx, ligne) {
    const sortie = { caracteristique_id: caracteristiqueDe(ctx.db, ligne.caracteristique_brut) };
    // 4ème barre : seulement pour une magie qui en a une (Sang, Nécromancie) ; maximum et régénération lus dans le texte (« maximum de 10 Sang »)
    if (ligne.barre4_ressource === null && ligne.barre4_texte !== null) throw refus('4ème barre : cette magie n’en a pas (seules le Sang et la Nécromancie en ont une).');
    if (ligne.barre4_ressource !== null) {
      if (ligne.barre4_texte === null) throw refus('4ème barre : le texte est obligatoire pour une magie qui en a une.');
      const barre = texteSansBalises(ligne.barre4_texte);
      sortie.barre4_max = Number(/maximum de (\d+)/i.exec(barre)?.[1] ?? NaN) || null;
      sortie.barre4_regen = Number(/régénère de (\d+)/i.exec(barre)?.[1] ?? NaN) || null;
    }
    return sortie;
  },
  deriver: (ctx, avant, apres) => suivreCorpsDeMagie(ctx, 'magie', avant, apres),
};

/**
 * Le corps de la page d'une magie (et son résumé, première phrase de la présentation) après la modification d'une ligne de magie,
 * mode_hyper_effet (version onglet_magie) ou sort : seuls les morceaux qui dérivent de cette ligne sont réécrits (lib/corps-magies.mjs). Un corps
 * qui n'a pas la forme de l'importeur (morceau introuvable, jamais le cas des 15 pages de la base) refuse le lot plutôt que de rester en retard.
 */
function suivreCorpsDeMagie(ctx, table, avant, apres) {
  const id = PAGE_DE_LA_LIGNE[table](apres);
  const page = lireLigne(ctx.db, 'page', { id });
  if (!page) return;
  let corps;
  try {
    corps = corpsDeMagieApres(page.corps_md, table, avant, apres);
  } catch (e) {
    if (e instanceof ErreurCorpsMagie) throw new ErreurEdition(500, `Page ${id} : corps illisible (${e.message}) ; rien n’est enregistré.`);
    throw e;
  }
  ecrirePage(ctx, id, { corps_md: corps, ...(table === 'magie' ? { resume: resumeDeMagieApres(page.resume, avant, apres) } : {}) });
}

/**
 * Capacité Mode Hyper : celle de l'onglet d'une magie est écrite dans le corps de la page de la magie, celle de l'onglet d'une race dans celui de la
 * race ; les autres versions (fiche, classeur des modes, masque) ne sont citées par aucun corps.
 */
const MODE_HYPER_EFFET = {
  colonnes(_ctx, ligne) {
    // l'onglet d'une race écrit « **Nom** : effet » ; un effet seul ne se relit pas (tools/db/races_onglet.py)
    if (ligne.version === 'onglet_race' && !ligne.nom) throw nonRelisible('Capacité Mode Hyper : le nom est obligatoire pour une race');
    return {};
  },
  deriver(ctx, avant, apres) {
    if (apres.version === 'onglet_magie') suivreCorpsDeMagie(ctx, 'mode_hyper_effet', avant, apres);
    else if (apres.version === 'onglet_race') suivreCorpsDeRace(ctx, apres.race_id, { table: 'mode_hyper_effet', avant });
  },
};

/** Remplace les lignes de sort_bonus_maitrise d'une case par celles que son texte écrit maintenant (« Bonus Maîtrise » se calcule d'après elles : migration 0177). */
function deriverBonusDuSort(ctx, sort, champs) {
  for (const champ of champs) {
    const lignes = bonusDeMaitrise(champ, sort[COLONNES_NM[champ]]).map(({ champ: _c, ...l }) => l);
    synchroniser(ctx, 'sort_bonus_maitrise', { sort_id: sort.id, champ }, lignes, { origine: 'magies', source_ref: sort.source_ref });
  }
}

/**
 * sort_etat est un index tiré du texte (data/schema.sql ; règle de l'importeur : lib/sort-etats.mjs, rejouée sur tous les sorts par
 * test/sort-etats.test.mjs) : les cases modifiées sont relues, les lignes des autres cases restent telles quelles (deux sorts ont un extrait que les
 * corrections d'espaces insécables de leur texte n'ont pas suivi), puis le rang de chaque altération (état, relation) est recompté dans l'ordre des
 * cases.
 */
function deriverEtatsDuSort(ctx, avant, apres) {
  const { db } = ctx;
  const changees = Object.entries(CHAMPS_DES_ETATS).filter(([, c]) => (apres[c] ?? null) !== (avant[c] ?? null)).map(([champ]) => champ);
  if (!changees.length) return;
  const formes = formesDesEtats(db.prepare('SELECT id, nom FROM etat').all());
  const enPlace = db.prepare('SELECT * FROM sort_etat WHERE sort_id = ? ORDER BY rang').all(apres.id);
  const vus = new Map();
  const lignes = [];
  for (const [champ, colonne] of Object.entries(CHAMPS_DES_ETATS)) {
    const trouvees = changees.includes(champ) ? etatsDuTexte(apres[colonne], formes) : enPlace.filter((l) => l.champ === champ);
    for (const e of trouvees) {
      const cle = `${e.etat_id}|${e.relation}`;
      vus.set(cle, (vus.get(cle) ?? 0) + 1);
      lignes.push({ etat_id: e.etat_id, relation: e.relation, rang: vus.get(cle), stade: e.stade, champ, forme_trouvee: e.forme_trouvee, extrait: e.extrait });
    }
  }
  synchroniser(ctx, 'sort_etat', { sort_id: apres.id }, lignes, { origine: 'magies', source_ref: apres.source_ref });
}

/**
 * Un sort renommé : les panneaux « Effet "…" » des créatures qui le citent (creature_effet.sort_id) prennent son nouveau nom, comme la migration
 * 0006 l'a fait pour les noms corrigés (nom ; libellé quand il écrit l'ancien nom entre guillemets).
 */
function deriverNomDuSort(ctx, avant, apres) {
  if (apres.nom === avant.nom) return;
  const { db, w } = ctx;
  for (const e of db.prepare('SELECT * FROM creature_effet WHERE sort_id = ?').all(apres.id)) {
    const cite = `"${e.nom}"`;
    const libelle = e.libelle.includes(cite) ? e.libelle.replace(cite, `"${apres.nom}"`) : e.libelle;
    w.modifier('creature_effet', cleDe(db, 'creature_effet', e), { nom: apres.nom, libelle });
    // la page de la créature titre le panneau « ## Effet "Nom" » (lib/corps-magies.mjs#corpsAvecTitreRenomme)
    const page = lireLigne(db, 'page', { id: e.creature_id });
    if (page && libelle !== e.libelle) ecrirePage(ctx, page.id, { corps_md: corpsAvecTitreRenomme(page.corps_md, e.libelle, libelle) });
  }
}

const SORT = {
  colonnes(ctx, ligne, valeurs = {}) {
    // la définition, la couleur et l'icône du mot-clé du sort (migration 0136, R309 (14) et (17)) : comme celles d'une page, par un lot seulement
    const duMotCle = champsDuMotCleDeLaPage(ctx, ligne, valeurs, 'sort');
    if (Object.keys(valeurs).length && Object.keys(valeurs).every((c) => CHAMPS_DU_MOT_CLE_DE_LA_PAGE.includes(c))) return duMotCle;
    if (ligne.texte_niveau5 !== null && ligne.niveau !== 5) throw refus('Le texte du sort n’existe que pour un sort de niveau 5.');
    // décisions R105, R106 : « Coût » n'a que le chakra, le second coût ou sa précision va dans « Coût secondaire » (lib/sort-cout.mjs#ecritUnSecondCout) ;
    // la répartition est proposée quand l'écriture est celle du classeur
    if ('cout_brut' in valeurs && ecritUnSecondCout(ligne.cout_brut)) {
      const reparti = repartirLeCout(ligne.cout_brut);
      throw refus(`Coût « ${ligne.cout_brut} » : le second coût s’écrit dans « Coût secondaire » (décision R105)`
        + (reparti ? ` — Coût « ${reparti.cout_brut} », Coût secondaire « ${reparti.cout_secondaire} »` : ''));
    }
    if ('cout_secondaire' in valeurs && mentionneUnNm(ligne.cout_secondaire)) {
      throw refus(`Coût secondaire « ${ligne.cout_secondaire} » : un bonus de niveau de maîtrise s’écrit dans « Coût » (décision R105)`);
    }
    // le corps de la page de la magie retrouve les notes et le texte de niveau 5 d'un sort par son nom, sans casse, accents ni espaces en trop
    // (lib/corps-magies.mjs) : un nom qui ne diffère d'un autre sort de la magie que par là confondrait les deux
    if (ligne.nom !== lireLigne(ctx.db, 'sort', { id: ligne.id }).nom) {
      // (le même nom exactement : refusé par la base, UNIQUE (magie_id, nom))
      const autre = ctx.db.prepare('SELECT nom FROM sort WHERE magie_id = ? AND id <> ? AND nom <> ?').all(ligne.magie_id, ligne.id, ligne.nom)
        .find((s) => normalize(s.nom) === normalize(ligne.nom));
      if (autre) throw new ErreurEdition(409, `Nom « ${ligne.nom} » : c’est, à la casse, aux accents ou aux espaces près, le nom d’un autre sort de cette magie (« ${autre.nom} »).`);
    }
    const type = analyserType(ligne.type_brut);
    if (type.inconnus.length) throw refus(`Type « ${type.inconnus.join(', ')} » inconnu : les types sont ${TYPES_DE_SORT.join(', ')} (séparés par « / », le mode entre parenthèses)`);
    if (!type.types.length) throw refus('Type : au moins un type de sort, avant les parenthèses du mode');
    return {
      ...duMotCle,
      dsb_brut: ligne.dsb_brut === '/' ? null : ligne.dsb_brut,
      mode_brut: type.mode_brut,
      ...analyserCout(ligne.cout_brut, ligne.cout_secondaire),
      ...analyserPortee(ligne.portee_brut),
      ...analyserZone(ligne.zone_brut),
    };
  },
  deriver(ctx, avant, apres) {
    deriverNomDuSort(ctx, avant, apres);
    // sa ligne du tableau des sorts, ses notes et son texte de niveau 5 dans le corps de la page de sa magie
    if (COLONNES_DE_SORT.some((c) => (apres[c] ?? null) !== (avant[c] ?? null))) suivreCorpsDeMagie(ctx, 'sort', avant, apres);
    if (apres.type_brut !== avant.type_brut) {
      const type = analyserType(apres.type_brut);
      synchroniser(ctx, 'sort_type', { sort_id: apres.id }, type.types.map((t, i) => ({ rang: i + 1, type: t.type })), { origine: 'magies', source_ref: apres.source_ref });
      synchroniser(ctx, 'sort_mode', { sort_id: apres.id }, type.modes.map((m, i) => ({ rang: i + 1, ...m })), { origine: 'magies', source_ref: apres.source_ref });
    }
    const champs = Object.entries(COLONNES_NM).filter(([, c]) => (apres[c] ?? null) !== (avant[c] ?? null)).map(([champ]) => champ);
    if (!champs.length) return;
    // une ligne peut avoir un effet dû aux NM dans plusieurs colonnes (demande du propriétaire : la règle d'une seule colonne est retirée)
    deriverBonusDuSort(ctx, apres, champs);
    deriverEtatsDuSort(ctx, avant, apres);
  },
};

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Races (race, race_don, race_don_tableau_*, race_magie, race_classe ; peuple, relation_peuple)
// ---------------------------------------------------------------------------------------------------------------------------------------------
/** Valeur visible posée dans un champ obligatoire d'une entité créée depuis le site, en attendant le vrai texte (jamais une règle inventée). */
export const A_COMPLETER = 'À compléter.';
const PAGE_DES_RELATIONS = 'lore/relations-entre-les-races';
/** Niveau de la case diagonale (un peuple face à lui-même) : « Même peuple » (echelle_relation). */
export const ECHELLE_MEME_PEUPLE = 'meme-peuple';
const ordreSuivant = (db, table, colonne = 'ordre') => (db.prepare(`SELECT max("${colonne}") AS m FROM "${table}"`).get().m ?? 0) + 1;

/**
 * Le corps de la page d'une race recalculé depuis ses tables (lib/corps-races.mjs : sections de l'onglet, nombre et liste des classes et des magies
 * accessibles, colonne « Onglet (retenu) » du tableau des écarts ; les citations de la fiche V15.2.2 restent telles quelles), après toute écriture
 * de ce qu'il cite. `table` et `avant` : la ligne modifiée telle qu'elle était, pour retrouver dans le tableau des écarts une ethnie ou un don renommé.
 */
function suivreCorpsDeRace(ctx, raceId, { table = null, avant = null, apres = null } = {}) {
  const page = lireLigne(ctx.db, 'page', { id: raceId });
  if (!page) return;
  const etat = etatDeRace((sql, ...p) => ctx.db.prepare(sql).all(...p), raceId);
  // `apres` : la ligne qu'une insertion vient d'écrire (sans `avant`, elle est retirée de l'état d'avant) ; rien de la ligne : l'état d'après tel quel
  ecrirePage(ctx, raceId, { corps_md: corpsDeRace(page.corps_md, etat, table && (avant || apres) ? etatAvecLigne(etat, table, avant, apres) : etat) });
}

/**
 * Les tables du tableau en panneaux des dons d'une race, et ses tailles et poids (race_mensuration), que la voie générique d'un lot (`OPERATIONS_DU_LOT`) écrit sans passer par `DOMAINES` : une ligne ou une
 * case insérée, modifiée ou retirée y refait aussi le corps de la page de la race (« Nombre : N », lignes du tableau, tableau des écarts).
 */
const TABLEAU_DES_DONS_D_UNE_RACE = Object.freeze(['race_don_tableau_colonne', 'race_don_tableau_ligne', 'race_don_tableau_cellule', 'race_mensuration']);

/** Après une écriture générique d'un lot : le corps de la race dont la ligne `avant` (modifiée, retirée) ou `apres` (insérée, modifiée) est une pièce du tableau des dons. */
function suivreLeTableauDesDons(ctx, table, avant, apres) {
  if (!TABLEAU_DES_DONS_D_UNE_RACE.includes(table)) return;
  suivreCorpsDeRace(ctx, (apres ?? avant).race_id, { table, avant, apres: avant ? null : apres });
}

/** Les tables de l'onglet d'une race : chaque modification réécrit le corps de la page de la race. */
const tableDeLOnglet = (table, autres = {}) => ({ deriver: (ctx, avant, apres) => suivreCorpsDeRace(ctx, apres.race_id, { table, avant }), ...autres });

/**
 * Refus d'une valeur que le corps de la race écrirait sous une forme que tools/db/races_onglet.py --verifier ne sait pas relire (limites en tête de
 * lib/corps-races.mjs) : livrée, elle ferait échouer la CI. Refusée tant que le propriétaire n'a pas tranché.
 */
const nonRelisible = (message) =>
  new ErreurEdition(422, `${message} : la page de la race ne saurait pas l’écrire sous une forme que tools/db/races_onglet.py relit ; rien n’est enregistré.`);

/** Colonnes d'une race qui ne changent pas son corps : sa place dans la liste, sa remarque et sa provenance. */
const COLONNES_SANS_EFFET_SUR_LE_CORPS = new Set(['rang_liste', 'remarque', 'origine', 'source_ref']);

/** Le titre d'un bloc d'objet légendaire (migration 0203) : le bloc de rang 1 est l'objet lui-même, sans titre ; les suivants en ont un. */
const OBJET_LEGENDAIRE_BLOC = {
  colonnes(ctx, ligne, valeurs) {
    if (valeurs.famille_id != null && !ctx.db.prepare('SELECT 1 FROM arme_famille WHERE id = ?').get(valeurs.famille_id)) {
      throw refus(`Bloc d’objet légendaire : « Famille d’armes » : famille d’armes inconnue (${valeurs.famille_id})`);
    }
    if (!Object.hasOwn(valeurs, 'titre')) return {};
    if (ligne.rang === 1 && valeurs.titre !== null) throw refus('Bloc d’objet légendaire : le premier bloc est l’objet lui-même, il n’a pas de « Titre ».');
    if (ligne.rang > 1 && valeurs.titre === null) throw refus('Bloc d’objet légendaire : « Titre » : valeur obligatoire');
    return {};
  },
};

const RACE_DON = tableDeLOnglet('race_don', {
  colonnes(ctx, ligne) {
    const avant = lireLigne(ctx.db, 'race_don', { id: ligne.id });
    // l'identifiant du don est tiré de son étiquette (ethnie) ou de son nom (don unique) : races_onglet.py le recalcule (race_don.slug)
    const titre = ligne.forme === 'ethnie' ? 'etiquette' : 'nom';
    if (normalize(ligne[titre] ?? '') !== normalize(avant[titre] ?? '')) {
      throw nonRelisible(`${TABLES.race_don.colonnes[titre].libelle} « ${ligne[titre] ?? ''} » : l’identifiant du don (${avant.slug}) en est tiré, seule la graphie peut changer (majuscules, accents, espaces)`);
    }
    if (ligne.forme === 'ethnie' && ligne.nom !== null && avant.nom === null
      && !lireLigne(ctx.db, 'race', { id: ligne.race_id }).dons_rubrique_nom) {
      throw nonRelisible('Nom du don : l’onglet de cette race n’a pas de rubrique « Nom »');
    }
    if (ligne.remarque !== null && ligne.remarque !== avant.remarque && !celluleDeNoteDuDon(ligne)) {
      throw nonRelisible('Remarque : seul un don dont l’onglet porte une note de cellule (Médusain) en a une');
    }
    return {};
  },
  deriver(ctx, avant, apres) {
    suivreCorpsDeRace(ctx, apres.race_id, { table: 'race_don', avant });
  },
});

/**
 * Forme enregistrée d'une valeur des tables de l'onglet d'une race : celle que tools/db/races_onglet.py relit dans le corps (lib/corps-races.mjs
 * #valeurCanonique : « a\n- b » s'enregistre « a\n\n- b »), pour que table et corps restent d'accord.
 */
function valeursCanoniques(table, ligne, valeurs) {
  if (table !== 'race' && !table.startsWith('race_') && !(table === 'mode_hyper_effet' && ligne.version === 'onglet_race')) return valeurs;
  return Object.fromEntries(Object.entries(valeurs).map(([c, v]) => [c, valeurCanonique(table, c, v)]));
}

const RACE = {
  colonnes(ctx, ligne) {
    // un titre au-dessus du tableau en panneaux d'une race qui a aussi un don unique (Mort-vivant)
    if (ligne.dons_tableau_titre !== null && ligne.dons_tableau_titre !== lireLigne(ctx.db, 'race', { id: ligne.id }).dons_tableau_titre
      && ctx.db.prepare("SELECT 1 FROM race_don WHERE race_id = ? AND forme = 'unique'").get(ligne.id)
      && ctx.db.prepare('SELECT 1 FROM race_don_tableau_colonne WHERE race_id = ?').get(ligne.id)) {
      throw nonRelisible('Titre du tableau des dons : cette race a aussi un don unique');
    }
    return {};
  },
  deriver(ctx, avant, apres) {
    // la phrase de présentation est aussi le résumé de la page de la race (quand ils étaient égaux) et la tête de son corps
    if (apres.presentation !== avant.presentation) {
      const page = lireLigne(ctx.db, 'page', { id: apres.id });
      if (page && (page.resume ?? null) === (avant.presentation ?? null)) ctx.w.modifier('page', { id: apres.id }, { resume: apres.presentation });
    }
    // le contenu de l'onglet est une colonne de race (0163) : toute modification de ce que le corps cite le réécrit
    if (Object.keys(apres).some((c) => !COLONNES_SANS_EFFET_SUR_LE_CORPS.has(c) && apres[c] !== avant[c])) suivreCorpsDeRace(ctx, apres.id, { table: 'race', avant });
  },
  creer(ctx, valeurs) {
    const { db, w, instant } = ctx;
    const slug = normalize(valeurs.nom);
    if (db.prepare('SELECT 1 FROM race WHERE nom = ?').get(valeurs.nom)) throw new ErreurEdition(409, `La race ${valeurs.nom} existe déjà.`);
    const hybride = valeurs.nature === 'hybride';
    const id = creerPage(ctx, {
      type: 'races', slug, titre: valeurs.nom, resume: valeurs.presentation ?? null,
      corps: valeurs.presentation ? `${valeurs.presentation}
` : `${A_COMPLETER}
`, motsCles: ['race', ...(hybride ? [TAG_RACE_HYBRIDE] : [])],
    });
    const source = `${provenance(instant)} › ${valeurs.nom}`;
    // 0163 : le contenu de l'onglet est une partie de la ligne de race ; ses quatre valeurs de départ et ses textes sont obligatoires (R13 : à compléter par le propriétaire)
    const onglet = db.prepare('SELECT 1 FROM race WHERE onglet = ?').get(valeurs.nom) ? `${valeurs.nom} (${slug})` : valeurs.nom;
    w.inserer('race', {
      id, nom: valeurs.nom, ordre: ordreSuivant(db, 'race'), presentation: valeurs.presentation ?? null,
      sante_depart: 0, chakra_depart: 0, barriere_bonus: 0, vitesse_sol: 0, vitesse_nage: 0, ap: null, am: null, divers: null,
      origine: 'races', source_ref: source, remarque: null, mono_magie: 0,
      // en fin de la liste des races (menu latéral, /races/ : migration 0092), dans son groupe (pures ou hybrides) ; réordonnée ensuite par `ordonner`
      rang_liste: ordreSuivant(db, 'race', 'rang_liste'),
      onglet, description_generale: valeurCanonique('race', 'description_generale', valeurs.presentation ?? A_COMPLETER),
      histoire: A_COMPLETER, description: null, avantages: A_COMPLETER, inconvenients: A_COMPLETER, don_base: A_COMPLETER, dons_rubrique: null,
      dons_rubrique_nom: null, dons_rubrique_don: null, dons_tableau_titre: null,
    });
    // matrices de la fiche : la race y a sa ligne, rien d'accessible tant que le propriétaire ne l'a pas décidé (magies innées : cases à cocher de sa page)
    for (const m of db.prepare('SELECT magie_id, min(ordre) AS ordre FROM race_magie GROUP BY magie_id').all()) {
      w.inserer('race_magie', { race_id: id, magie_id: m.magie_id, ordre: m.ordre, accessible: 0, origine: 'races', source_ref: source });
    }
    for (const c of db.prepare('SELECT id FROM classe').all()) {
      const ordre = db.prepare('SELECT min(ordre) AS o FROM race_classe WHERE classe_id = ?').get(c.id).o ?? ordreSuivant(db, 'race_classe');
      w.inserer('race_classe', { race_id: id, classe_id: c.id, ordre, accessible: 0, origine: 'races', source_ref: source });
    }
    creerPeuple(ctx, { nom: valeurs.nom, race_id: id });
    // son corps, tiré de ses seules tables (aucune section de la fiche V15.2.2) : celui que corpsDeRace redonne à chaque modification
    ecrirePage(ctx, id, { corps_md: corpsDeRaceCreee(etatDeRace((sql, ...p) => db.prepare(sql).all(...p), id)) });
    return { id, resume: `Race créée : ${valeurs.nom} (${hybride ? 'hybride' : 'pure'})` };
  },
};

function creerPeuple(ctx, { nom, race_id: raceId }) {
  const { db, w, instant } = ctx;
  if (!lireLigne(db, 'race', { id: raceId })) throw refus(`Peuple : race inconnue (${raceId})`);
  const id = `${PAGE_DES_RELATIONS}#peuple:${normalize(nom)}`;
  if (lireLigne(db, 'peuple', { id }) || db.prepare('SELECT 1 FROM peuple WHERE nom = ?').get(nom)) throw new ErreurEdition(409, `Le peuple ${nom} existe déjà.`);
  const source = `${provenance(instant)} › ${nom}`;
  w.inserer('peuple', { id, nom, nom_cle: normalize(nom), ordre: ordreSuivant(db, 'peuple'), race_id: raceId, origine: 'races', source_ref: source, remarque: null });
  // sa case diagonale de la matrice « Relation entre les races », comme chacun des 69 peuples de l'onglet (elle ne se modifie pas : `relations`)
  w.inserer('relation_peuple', { ligne_peuple_id: id, colonne_peuple_id: id, echelle_id: ECHELLE_MEME_PEUPLE, origine: 'races', source_ref: source });
  return id;
}

const PEUPLE = {
  creer(ctx, valeurs) {
    const id = creerPeuple(ctx, valeurs);
    return { id, resume: `Peuple créé : ${valeurs.nom}` };
  },
};

/**
 * Relations entre peuples (matrice « Relation entre les races », sens R12 : la case (A, B) dit comment A voit B) : { op: 'relations', cases: [{ voit, vu,
 * echelle }] } ; echelle null retire la case. Une case absente est créée.
 */
function relations(ctx, op) {
  const { db, w, instant } = ctx;
  if (!Array.isArray(op.cases) || !op.cases.length || op.cases.length > 5000) throw refus('Relations : cases attendues');
  const echelles = new Set(db.prepare('SELECT id FROM echelle_relation').all().map((e) => e.id));
  const noms = new Set();
  for (const [i, c] of op.cases.entries()) {
    if (!c || typeof c.voit !== 'string' || typeof c.vu !== 'string' || c.voit === c.vu) throw refus(`Relations : case ${i} invalide`);
    for (const p of [c.voit, c.vu]) {
      const peuple = lireLigne(db, 'peuple', { id: p });
      if (!peuple) throw refus(`Relations : peuple inconnu (${p})`);
      noms.add(peuple.nom);
    }
    if (c.echelle !== null && !echelles.has(c.echelle)) throw refus(`Relations : niveau inconnu (${c.echelle})`);
    const cle = { ligne_peuple_id: c.voit, colonne_peuple_id: c.vu };
    const avant = lireLigne(db, 'relation_peuple', cle);
    if (c.echelle === null) w.supprimer('relation_peuple', cle);
    else if (avant) w.modifier('relation_peuple', cle, { echelle_id: c.echelle });
    else w.inserer('relation_peuple', { ...cle, echelle_id: c.echelle, origine: 'races', source_ref: `${provenance(instant)} › relations` });
  }
  return `Relations entre peuples : ${op.cases.length} case(s) (${[...noms].slice(0, 6).join(', ')}${noms.size > 6 ? '…' : ''})`;
}

/**
 * Magies innées d'une race : { op: 'magies_innees', race, magies: [ids] }. La liste de l'onglet prime quand la race en a une (décision R11 :
 * race_magie.rang_onglet, 0162), sinon la matrice de la fiche (R8 : race_magie.accessible) ; la liste `magies_innees` de la page de la race suit (liens races ↔ magies).
 * Une liste vide est refusée (400, décision R210 : une race a au moins une magie innée possible).
 */
function magiesInnees(ctx, op) {
  const { db, w, instant } = ctx;
  const race = lireLigne(db, 'race', { id: op.race });
  if (!race) throw refus(`Magies innées : race inconnue (${op.race})`);
  if (!Array.isArray(op.magies)) throw refus('Magies innées : liste attendue');
  const magies = db.prepare('SELECT id, nom, ordre FROM magie ORDER BY ordre').all();
  const voulues = new Set(op.magies);
  for (const m of voulues) if (!magies.some((x) => x.id === m)) throw refus(`Magies innées : magie inconnue (${m})`);
  // décision R210 : une race a forcément des magies innées possibles ; une liste vidée retomberait sur la matrice de la fiche (race_magie) pour une race
  // qui a une liste d'onglet, ou laisserait la race sans magie. Refus avant d'écrire, rien ne change (la création d'une race, brouillon, n'est pas visée)
  if (!voulues.size) throw refus('Magies innées : une race a au moins une magie innée possible.');
  const choisies = magies.filter((m) => voulues.has(m.id));
  const enPlace = db.prepare('SELECT * FROM race_magie WHERE race_id = ? AND rang_onglet IS NOT NULL ORDER BY rang_onglet').all(race.id);
  if (enPlace.length) {
    // une magie ajoutée à la liste doit déjà être accessible dans la matrice (race_magie.accessible = 1) : ouvrir l'accès serait changer un autre fait
    // de règle sans décision ; refus avant d'écrire, rien ne change (case fermée ou absente)
    for (const id of voulues) {
      if (enPlace.some((l) => l.magie_id === id)) continue;
      const c = lireLigne(db, 'race_magie', { race_id: race.id, magie_id: id });
      if (!c || c.accessible !== 1) throw refus(`Magies innées : ${magies.find((m) => m.id === id).nom} n'est pas accessible à ${race.nom} dans la matrice ; ouvrir l'accès est une autre décision.`);
    }
    // la liste de l'onglet garde son ordre (celui où l'onglet cite les magies, pas celui des magies) : les magies conservées gardent leur rang, les
    // retirées partent d'abord (rang_onglet NULL : la case n'est plus dans la liste ; index unique (race_id, rang_onglet)), les nouvelles s'ajoutent
    // à la fin dans l'ordre de la demande ; une magie de la liste est accessible dans la matrice (CHECK de race_magie.rang_onglet)
    for (const l of enPlace) if (!voulues.has(l.magie_id)) w.modifier('race_magie', { race_id: race.id, magie_id: l.magie_id }, { rang_onglet: null });
    let rang = Math.max(0, ...enPlace.filter((l) => voulues.has(l.magie_id)).map((l) => l.rang_onglet));
    for (const id of voulues) {
      if (enPlace.some((l) => l.magie_id === id)) continue;
      rang += 1;
      // la case existe et est accessible (refus plus haut) : seul son rang dans la liste change
      w.modifier('race_magie', { race_id: race.id, magie_id: id }, { rang_onglet: rang });
    }
  } else {
    for (const m of magies) {
      const cle = { race_id: race.id, magie_id: m.id };
      if (!lireLigne(db, 'race_magie', cle)) continue;
      const a = voulues.has(m.id) ? 1 : 0;
      w.modifier('race_magie', cle, { accessible: a });
    }
  }
  // la clé `magies_innees` du frontmatter de la page se calcule de race_magie à l'export (lib/pages-db.mjs#donneesDesPages) : rien à écrire sur la page
  if (lireLigne(db, 'page', { id: race.id })) {
    suivreCorpsDeRace(ctx, race.id); // « Magies accessibles » (nombre, liste) et la ligne « Magies innées » du tableau des écarts
  }
  return `Magies innées de ${race.nom} : ${choisies.map((m) => m.nom).join(', ') || 'aucune'}`;
}

/**
 * Borne de caractéristique d'une race : { op: 'bornes_de_race', race, caracteristique, operateur: '<' | '>' | '=' | null, valeur }
 * (race_restriction_carac, décision R324, comme les magies innées : R31). Une ligne par (race, caractéristique) : posée, changée, ou retirée quand
 * `operateur` est null (la race n'a alors plus de borne propre : les bornes générales de regle_constante s'appliquent). L'intervalle qui en résulte
 * (v_race_carac_borne : « < v » → max v - 1, « > v » → min v + 1, « = v » → les deux) doit rester non vide dans les bornes générales
 * (caracteristique.base_min, caracteristique.base_max) : sinon refus, rien ne change. La fiche relit la table.
 */
function bornesDeRace(ctx, op) {
  const { db, w, instant } = ctx;
  const race = lireLigne(db, 'race', { id: op.race });
  if (!race) throw refus(`Bornes de caractéristique : race inconnue (${op.race})`);
  const carac = lireLigne(db, 'caracteristique', { id: op.caracteristique });
  if (!carac) throw refus(`Bornes de caractéristique : caractéristique inconnue (${op.caracteristique})`);
  const cle = { race_id: race.id, caracteristique_id: carac.id };
  const enPlace = lireLigne(db, 'race_restriction_carac', cle);
  if (op.operateur === null || op.operateur === undefined) {
    if (enPlace) w.supprimer('race_restriction_carac', cle);
    return `Borne de ${carac.nom} de ${race.nom} : retirée`;
  }
  if (!['<', '>', '='].includes(op.operateur)) throw refus(`Bornes de caractéristique : opérateur « ${op.operateur} » inconnu (< , > ou =)`);
  const valeur = typeof op.valeur === 'string' && /^-?\d+$/.test(op.valeur.trim()) ? Number(op.valeur) : op.valeur;
  if (!Number.isInteger(valeur)) throw refus('Bornes de caractéristique : la valeur est un nombre entier');
  const constante = (id) => db.prepare('SELECT valeur FROM regle_constante WHERE id = ?').get(id)?.valeur;
  const general = { min: constante('caracteristique.base_min'), max: constante('caracteristique.base_max') };
  if (!Number.isInteger(general.min) || !Number.isInteger(general.max)) throw refus('Bornes de caractéristique : bornes générales introuvables (regle_constante)');
  const minimum = Math.max(general.min, op.operateur === '>' ? valeur + 1 : op.operateur === '=' ? valeur : 0);
  const maximum = Math.min(general.max, op.operateur === '<' ? valeur - 1 : op.operateur === '=' ? valeur : general.max);
  if (minimum > maximum) throw refus(`Bornes de caractéristique : « ${op.operateur} ${valeur} » ne laisse aucune valeur possible à ${carac.nom} (entre ${general.min} et ${general.max}).`);
  if (enPlace) w.modifier('race_restriction_carac', cle, { operateur: op.operateur, valeur });
  else w.inserer('race_restriction_carac', { ...cle, operateur: op.operateur, valeur, origine: 'races', source_ref: `${provenance(instant)} › ${race.nom} › bornes` });
  return `Borne de ${carac.nom} de ${race.nom} : ${minimum} à ${maximum}`;
}

/**
 * Tailles et poids d'une race (0202) : { op: 'mensurations_de_race', race, sexe: 'commun' | 'F' | 'M', taille_min_cm, taille_moy_cm, taille_max_cm,
 * poids_min_kg, poids_moy_kg, poids_max_kg }. Une ligne par (race, sexe) : une valeur absente garde celle en place, null ou '' la vide ; la ligne est
 * posée, changée, ou retirée quand plus rien n'y est. Entiers positifs en cm et en kg, minimum <= moyenne <= maximum : sinon refus, rien ne change.
 */
function mensurationsDeRace(ctx, op) {
  const { db, w } = ctx;
  const race = lireLigne(db, 'race', { id: op.race });
  if (!race) throw refus(`Tailles et poids : race inconnue (${op.race})`);
  if (!SEXES_DE_MENSURATION.includes(op.sexe)) throw refus(`Tailles et poids : public « ${op.sexe} » inconnu (commun, F ou M)`);
  const inconnues = Object.keys(op).filter((c) => !['op', 'race', 'sexe', ...COLONNES_DE_MENSURATION].includes(c));
  if (inconnues.length) throw refus(`Tailles et poids : champ « ${inconnues[0]} » inconnu`);
  const cle = { race_id: race.id, sexe: op.sexe };
  const enPlace = lireLigne(db, 'race_mensuration', cle);
  const valeurs = Object.fromEntries(COLONNES_DE_MENSURATION.map((c) => [c, op[c] === undefined ? enPlace?.[c] ?? null : entierSaisi(op[c])]));
  const quoi = `${race.nom} (${LIBELLES_DE_SEXE[op.sexe].toLowerCase()})`;
  const raison = refusDeMensuration(valeurs);
  if (raison) throw refus(`Tailles et poids de ${quoi} : ${raison}.`);
  const vide = COLONNES_DE_MENSURATION.every((c) => valeurs[c] === null);
  if (vide) {
    if (enPlace) w.supprimer('race_mensuration', cle);
  } else if (!enPlace) w.inserer('race_mensuration', { ...cle, ...valeurs });
  else if (COLONNES_DE_MENSURATION.some((c) => valeurs[c] !== enPlace[c])) w.modifier('race_mensuration', cle, valeurs);
  if (lireLigne(db, 'page', { id: race.id })) suivreCorpsDeRace(ctx, race.id);
  return `Tailles et poids de ${quoi} : ${vide ? 'retirés' : 'enregistrés'}`;
}

/** Une ligne de race_mensuration écrite par la voie générique d'un lot : le même refus en clair que l'opération (avant les CHECK de la table). */
function verifierLigneDeMensuration(table, ligne) {
  if (table !== 'race_mensuration') return;
  const raison = refusDeMensuration(ligne);
  if (raison) throw refus(`Tailles et poids de ${ligne.race_id} : ${raison}.`);
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Classes (classe, classe_maitrise_arme, classe_maitrise_armure, classe_objet_depart, race_classe), spécialités, dons (capacite)
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Provenance des lignes de détail : celle d'une ligne en place (la même cellule), sinon celle de la ligne principale. */
const provenanceDe = (db, table, filtre, defaut) => {
  const ou = Object.keys(filtre).map((c) => `"${c}" = ?`).join(' AND ');
  return db.prepare(`SELECT source_ref FROM "${table}" WHERE ${ou} LIMIT 1`).get(...Object.values(filtre))?.source_ref ?? defaut;
};

/** Met à jour des champs d'une page du wiki ({ colonne: [ancien, nouveau] }), chacun seulement s'il disait encore l'ancien (rien d'écrit à la main n'est écrasé). */
function suivrePage(ctx, pageId, champs) {
  const page = lireLigne(ctx.db, 'page', { id: pageId });
  if (!page) return;
  const changes = {};
  for (const [colonne, [ancien, nouveau]] of Object.entries(champs)) {
    if (ancien !== undefined && page[colonne] === ancien && nouveau !== ancien) changes[colonne] = nouveau;
  }
  if (changes.titre) changes.titre_cle = normalize(changes.titre);
  if (Object.keys(changes).length) ctx.w.modifier('page', { id: pageId }, changes);
}

/**
 * Les textes de départ d'une classe (0168, R366), rendus par la vue v_classe_depart d'après les lignes typées : la ligne de classe n'en garde plus la
 * copie. `{}` sur une base d'avant la 0168 (la ligne les a encore).
 */
export function departDeClasse(db, classeId) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'view' AND name = 'v_classe_depart'").get()) return {};
  return db.prepare('SELECT maitrise_arme, maitrise_armure, inventaire_depart, bouclier_classe_max FROM v_classe_depart WHERE classe_id = ?').get(classeId) ?? {};
}
const avecLeDepart = (db, classe) => ({ ...classe, ...departDeClasse(db, classe.id) });

/**
 * Le type et l'alignement écrits d'une espèce de monstre (0170, R377) : l'écriture d'origine, lue sur le vocabulaire et l'écriture gardée à part
 * (lib/vocabulaires-du-bestiaire.mjs). `{}` sur une base d'avant la 0170 (la ligne les a encore).
 */
export function ecrituresDeLEspece(db, especeId) {
  if (!structure(db, 'monstre_espece').colonnes.includes('type_id')) return {};
  return db.prepare(`SELECT ${ecritureSql('type', 'e')} AS type_brut, ${ecritureSql('alignement', 'e')} AS alignement_brut FROM monstre_espece e WHERE e.id = ?`).get(especeId) ?? {};
}

/** La ligne d'une table avec ses colonnes virtuelles (lib/edition-modele.mjs#COLONNES_VIRTUELLES), que la ligne stockée n'a pas. */
export function avecLesVirtuelles(db, table, ligne) {
  if (!ligne) return ligne;
  if (table === 'classe') return avecLeDepart(db, ligne);
  if (table === 'monstre_espece') return { ...ligne, ...ecrituresDeLEspece(db, ligne.id) };
  if (table === 'ingredient_alchimie') return { ...ligne, ...ecrituresDeLIngredient(db, ligne.ressource_id) };
  return ligne;
}

/** Les lignes dont la page d'une classe est faite (lib/corps-classes.mjs#corpsDeClasse : catégorie, spécialités, dons pour les bannières, annexe). */
const lignesDeClasse = (db, classe) => ({
  classe: avecLeDepart(db, classe),
  categorie: lireLigne(db, 'categorie_classe', { id: classe.categorie_id }),
  specialites: db.prepare('SELECT * FROM specialite WHERE classe_id = ?').all(classe.id),
  dons: db.prepare('SELECT id, specialite_id FROM capacite WHERE classe_id = ?').all(classe.id),
  annexe: lignesDeLAnnexe(entreesDeLAnnexe(db, classe.id)),
});

/**
 * Le corps et le résumé de la page d'une classe après une modification de ses tables : `remplacer(lignes)` donne les lignes d'avant à partir de
 * celles d'après (la ligne modifiée remise telle qu'elle était). Rien n'est écrit si le rendu ne change pas.
 */
function suivrePageDeClasse(ctx, classeId, remplacer) {
  const classe = lireLigne(ctx.db, 'classe', { id: classeId });
  const page = classe && lireLigne(ctx.db, 'page', { id: classeId });
  if (!page) return;
  const apres = lignesDeClasse(ctx.db, classe);
  ecrirePage(ctx, classeId, changementsDePageDeClasse(page, remplacer(apres), apres));
}

/**
 * Une catégorie de classe (R367, libellé seulement) : son libellé est écrit dans la ligne « Catégorie » du corps de chacune de ses classes, qui suit
 * (suivrePageDeClasse : les lignes d'avant remettent la catégorie telle qu'elle était). La note et les AM de base restent figés (hors de TABLES).
 */
const CATEGORIE_DE_CLASSE = {
  deriver(ctx, avant, apres) {
    if ((avant.libelle ?? null) === (apres.libelle ?? null)) return;
    for (const { id } of ctx.db.prepare('SELECT id FROM classe WHERE categorie_id = ? ORDER BY ordre').all(apres.id)) {
      suivrePageDeClasse(ctx, id, (L) => ({ ...L, categorie: avant }));
    }
  },
};

/**
 * La catégorie d'une classe changée par un lot (voie générique `ecrire_modifier` : l'éditeur ne la modifie pas ; le Flagelleur passé des Hybrides aux
 * Spéciales, lot du 2026-12-04) : sa page suit. La ligne « Catégorie » du corps (lib/corps-classes.mjs#corpsDeClasse), et le mot-clé de page de l'ancienne
 * catégorie, qui range la classe dans sa colonne de /classes/ (lib/class-groups.mjs), devient celui de la nouvelle, au même rang, comme à la création
 * (CLASSE.creer, MOT_CLE_DE_CATEGORIE). Le mot-clé seulement si la page le portait encore (rien d'écrit à la main n'est écrasé) ; si elle porte déjà le
 * nouveau, l'ancien part seul.
 */
function suivreLaCategorieDeClasse(ctx, classeId, ancienne, nouvelle) {
  suivrePageDeClasse(ctx, classeId, (L) => ({ ...L, categorie: lireLigne(ctx.db, 'categorie_classe', { id: ancienne }) ?? L.categorie }));
  const { db, w } = ctx;
  if (!MOT_CLE_DE_CATEGORIE[ancienne] || !MOT_CLE_DE_CATEGORIE[nouvelle]) return;
  const ancien = idDuProtege(MOT_CLE_DE_CATEGORIE[ancienne], motsClesDeLaBase(db, { elements: false }));
  const etiquette = ancien === null ? null : db.prepare('SELECT ordre FROM page_tag WHERE page_id = ? AND tag_id = ?').get(classeId, ancien);
  if (!etiquette) return;
  const nouveau = motCleDe(ctx, MOT_CLE_DE_CATEGORIE[nouvelle]);
  if (nouveau === ancien) return;
  const cle = { page_id: classeId, ordre: etiquette.ordre };
  if (db.prepare('SELECT 1 FROM page_tag WHERE page_id = ? AND tag_id = ?').get(classeId, nouveau)) w.supprimer('page_tag', cle);
  else w.modifier('page_tag', cle, { tag_id: nouveau });
}

/** Les races hybrides qui n'ont pas encore de classe raciale (demande du propriétaire : seule l'une d'elles peut recevoir une classe raciale). */
export function racesHybridesSansClasse(db) {
  const raciales = new Set(db.prepare('SELECT nom_cle FROM classe WHERE categorie_id = ?').all(CATEGORIE_RACIALE).map((c) => c.nom_cle));
  const marquees = pagesDeLaRaceHybride(db);
  return db.prepare('SELECT id, nom FROM race ORDER BY nom').all()
    .filter((r) => (marquees.has(r.id) || HYBRIDES_SANS_CLASSE_RACIALE.has(r.id)) && !raciales.has(r.id.slice(r.id.indexOf('/') + 1)));
}

const CLASSE = {
  deriver(ctx, avant, apres) {
    const { db } = ctx;
    // `avant` et `apres` portent les textes de départ (modifier : lecture de la vue avant, valeurs écrites après) ; la ligne de classe ne les stocke plus (0168) :
    // ils se découpent vers les lignes typées, seules écrites
    const detail = (table, lignes, options) =>
      synchroniser(ctx, table, { classe_id: apres.id }, lignes, { origine: 'classes', source_ref: provenanceDe(db, table, { classe_id: apres.id }, apres.source_ref) }, options);
    if (apres.maitrise_arme !== avant.maitrise_arme) {
      // et les sources de maîtrise d'arme de ces lignes (maitrise_arme_part et sa liste, lues par lib/maitrise-arme.mjs : décisions R148 à R151) :
      // celles qui partent avant leurs lignes, les nouvelles après (clés étrangères : serveur/edition-maitrises.mjs#partsAEcrire)
      const familles = famillesDuLecteur(db);
      const lignes = decouperMaitriseArme(apres.maitrise_arme).map((l) => avecLesFamilles(l, familles)); // 0168 : la ligne cite les familles qu'elle nomme
      refuserLesMaitrisesIllisibles(illisiblesDeLaClasse(lignes, familles));
      const parts = partsAEcrire(db, ctx.w, { classeId: apres.id }, sourcesDeLaClasse(apres.id, lignes, familles));
      parts.retirer();
      detail('classe_maitrise_arme', lignes);
      parts.poser();
      verifierLesDonsQuiSuivent(db, apres.id);
    }
    if (apres.maitrise_armure !== avant.maitrise_armure) detail('classe_maitrise_armure', decouperMaitriseArmure(apres.maitrise_armure));
    if (apres.inventaire_depart !== avant.inventaire_depart) {
      // R376 : une ligne dont le texte ne change pas garde son id et son objet_depart_id (la clé de comparaison est (classe_id, rang, option)) ; seuls les écarts s'écrivent
      detail('classe_objet_depart', decouperInventaire(apres.inventaire_depart, db.prepare('SELECT id, nom_cle FROM objet_depart').all()), { gardeSiMemeTexte: ['objet_depart_id'], numeroter: 'id' });
    }
    // corps (valeurs de départ, maîtrises, équipement, présentation, chose à savoir, remarque) et résumé (première phrase de la présentation)
    suivrePageDeClasse(ctx, apres.id, (L) => ({ ...L, classe: avant }));
  },
  creer(ctx, valeurs) {
    const { db, w, instant } = ctx;
    const categorie = lireLigne(db, 'categorie_classe', { id: valeurs.categorie_id ?? '' });
    if (!categorie) throw refus(`Nouvelle classe : catégorie inconnue (${valeurs.categorie_id})`);
    let nom = valeurs.nom;
    let race = null;
    if (categorie.id === CATEGORIE_RACIALE) {
      // classe raciale : une race hybride qui n'a pas encore la sienne ; la classe porte le nom de la race (lib/race-kinds.mjs, lib/races-db.mjs)
      race = racesHybridesSansClasse(db).find((r) => r.id === valeurs.race_id);
      if (!race) throw refus('Classe raciale : choisissez une race hybride qui n’a pas encore de classe raciale.');
      nom = race.nom;
    } else if (valeurs.race_id) throw refus('Seule une classe raciale (« Classe Hybride Animal ») se rattache à une race.');
    if (!nom) throw refus('Nouvelle classe : « Nom » obligatoire');
    if (db.prepare('SELECT 1 FROM classe WHERE nom = ?').get(nom)) throw new ErreurEdition(409, `La classe ${nom} existe déjà.`);
    const slug = race ? race.id.slice(race.id.indexOf('/') + 1) : normalize(nom);
    const source = `${provenance(instant)} › ${nom}`;
    const ligne = {
      id: `classes/${slug}`, nom, nom_cle: slug, categorie_id: categorie.id, ordre: ordreSuivant(db, 'classe'), sante_depart: valeurs.sante_depart ?? 0,
      chakra_depart: valeurs.chakra_depart ?? 0, barriere_depart: valeurs.barriere_depart ?? 0, arme_depart: null, armure_depart: null, chose_a_savoir: null,
      description_titre: null, description: null, origine: 'classes', source_ref: source, remarque: null, magie_innee_id: null,
    };
    // sa page : le rendu de ses tables (catégorie, valeurs de départ ; ni spécialité ni don), celui que corpsDeClasse redonne à chaque modification
    const id = creerPage(ctx, {
      type: 'classes', slug, titre: nom, resume: resumeDeClasse(ligne), corps: corpsDeClasse({ classe: ligne, categorie }),
      motsCles: ['classe', MOT_CLE_DE_CATEGORIE[categorie.id]],
    });
    w.inserer('classe', ligne);
    // matrice « Accessibilité de Classe » de la fiche : une colonne de plus ; une classe raciale n'est accessible qu'à sa race (comme les 13 du classeur)
    const ordre = ordreSuivant(db, 'race_classe');
    for (const r of db.prepare('SELECT id FROM race').all()) {
      const accessible = race && r.id === race.id ? 1 : 0;
      w.inserer('race_classe', { race_id: r.id, classe_id: id, ordre, accessible, origine: 'races', source_ref: source });
    }
    // « Classes accessibles » de chaque race : une colonne de plus (« Nombre : N sur M »), la classe raciale dans la liste de sa race
    for (const r of db.prepare('SELECT id FROM race').all()) suivreCorpsDeRace(ctx, r.id);
    return { id, resume: `Classe créée : ${nom} (${categorie.libelle}${race ? `, classe raciale de ${race.nom}` : ''})` };
  },
};

// --- Spécialités et dons : fiches des dons, création et suppression depuis le site (D11) ------------------------------------------------------

const tableExiste = (db, table) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table));

/** Un identifiant que l'historique du site ou le journal a déjà employé pour une ligne de ces tables : jamais réutilisé (règle de la migration 0006). */
function idDejaEmploye(db, tables, id) {
  const marques = tables.map(() => '?').join(', ');
  return ['historique_modification', 'modification'].some((t) => tableExiste(db, t)
    && db.prepare(`SELECT 1 FROM "${t}" WHERE table_nom IN (${marques}) AND json_extract(cle, '$.id') = ?`).get(...tables, id));
}

/**
 * Le rang d'une nouvelle ligne de `table`, dont la clé est (`colonneParent`, rang), sous le parent `parentId` : après le plus grand de la table, du
 * journal et de l'historique du site (un rang n'est jamais redonné, comme un identifiant : une ligne supprimée dont la suppression part en conflit au
 * rejeu revient sous son rang, sans en heurter une autre). Les blocs de description de la chronologie (evenement_extrait, evenement_id) et ceux des
 * panneaux de règles (panneau_regles_bloc, panneau_id) : donné en outil à leurs domaines. `table` et `colonneParent` viennent du code, jamais d'un lot,
 * et sont vérifiés avant d'entrer dans le SQL : une table de la base (structure, qui refuse aussi un nom hors [a-z0-9_]) qui a la colonne `colonneParent`
 * et une colonne `rang` (ErreurJournal sinon).
 */
export function rangLibre(db, table, colonneParent, parentId) {
  const { colonnes } = structure(db, table);
  for (const c of [colonneParent, 'rang']) if (!colonnes.includes(c)) throw new ErreurJournal(`${table} : colonne inconnue « ${c} »`);
  let plus = db.prepare(`SELECT max(rang) AS m FROM "${table}" WHERE "${colonneParent}" = ?`).get(parentId).m ?? 0;
  for (const t of ['modification', 'historique_modification']) {
    if (!tableExiste(db, t)) continue;
    const m = db.prepare(`SELECT max(json_extract(cle, '$.rang')) AS m FROM "${t}" WHERE table_nom = ? AND json_extract(cle, ?) = ?`)
      .get(table, `$.${colonneParent}`, parentId).m;
    if (m > plus) plus = m;
  }
  return plus + 1;
}

/**
 * Id de fiche de don pris : page ou don existant, clé (slug) d'une autre page dans cle_page, id employé par l'historique ou le journal, ou id dont l'adresse
 * est celle d'une page vivante (une page renommée, R316). `index` : indexDesAdresses(db, { exemples: true }), lu une fois pour tous les essais d'une création.
 */
const idDeDonPris = (db, id, index) => Boolean(lireLigne(db, 'page', { id }) || lireLigne(db, 'capacite', { id })
  || db.prepare('SELECT 1 FROM cle_page WHERE cle = ? AND page_id <> ?').get(id.slice(id.indexOf('/') + 1), id)
  || idDejaEmploye(db, ['page', 'capacite'], id)
  || ADRESSES.adressePrise(db, adresseDeLaPage(id, null), { index }));
/** Clé de titre prise : un titre, un slug ou un alias de cle_page (les [[liens]] deviendraient ambigus). */
const titrePris = (db, cle) => Boolean(db.prepare('SELECT 1 FROM cle_page WHERE cle = ?').get(cle));
/** Id de spécialité pris : ligne existante (une spécialité renommée garde son id), ou employé par l'historique ou le journal (supprimée). */
const specialitePrise = (db, id) => Boolean(lireLigne(db, 'specialite', { id }) || idDejaEmploye(db, ['specialite'], id));

/** Une ligne du même lot : un id, ou « @i » = la ligne de cette entité créée par l'opération i (ctx.crees) ; refus 400 sinon. */
function reference(ctx, valeur, entite) {
  if (valeur === null || valeur === undefined || valeur === '') return null;
  const texte = String(valeur);
  if (!texte.startsWith('@')) return texte;
  const i = Number(texte.slice(1));
  const cree = Number.isInteger(i) ? ctx.crees.find((c) => c.operation === i && c.entite === entite) : null;
  const quoi = {
    specialite: 'une spécialité créée', capacite: 'un don créé', monstre_capacite_commune: 'une capacité de monstre créée', arme_famille: 'une famille d’armes créée',
  }[entite] ?? 'une ligne créée';
  if (!cree) throw refus(`« ${texte} » ne désigne pas ${quoi} plus haut dans ce lot.`);
  return cree.id;
}

function classeDe(db, id, intitule) {
  const classe = typeof id === 'string' && id ? lireLigne(db, 'classe', { id }) : null;
  if (!classe) throw refus(`${intitule} : classe inconnue (${id})`);
  return classe;
}

/**
 * Les spécialités de la classe qui n'ont pas de don de spécialité (l'Archimage d'avant R345 : la fiche les lit dans ses dons de niveau 10). On n'en crée
 * pas, et on n'en rajoute pas ; on peut les supprimer (R345 : Omnittant n'a plus de spécialité), puis leurs dons miroirs.
 */
const specialitesSansCartouche = (db, classeId) => db.prepare(
  "SELECT * FROM specialite s WHERE s.classe_id = ? AND NOT EXISTS (SELECT 1 FROM capacite k WHERE k.specialite_id = s.id AND k.nature = 'specialite')",
).all(classeId);

const specialitesFigees = (classe) =>
  new ErreurEdition(409, `Les spécialités de la classe ${classe.nom} ne s’ajoutent pas ici : la fiche de personnage les lit dans ses dons de niveau 10 (supprimez-les d’abord).`);

/** Don « miroir » : hors spécialité, il porte le nom d'une spécialité sans don de spécialité de sa classe (Élémentaliste et Occultiste de l'Archimage). */
const estMiroir = (db, don) => don.nature !== 'specialite' && !don.specialite_id && specialitesSansCartouche(db, don.classe_id).some((s) => s.nom_cle === don.nom_cle);

/**
 * Colonnes tirées du type d'un don (lib/classe-champs.mjs#analyserTypeDeDon) ; refus 400 quand le nombre de la limite (« N fois/combat ») n'est pas un
 * entier que la colonne INTEGER garde tel quel (99999999999999999999 deviendrait un REAL, que la table STRICT refuse).
 */
function colonnesDuTypeDeDon(typeBrut) {
  const colonnes = analyserTypeDeDon(typeBrut);
  if (colonnes.limite_nombre !== null && !Number.isSafeInteger(colonnes.limite_nombre)) {
    throw refus(`Type « ${typeBrut} » : le nombre de la limite est trop grand`);
  }
  return colonnes;
}

/**
 * Insère un don à une place déjà choisie : sa fiche (capacites/<slug> : titre, résumé, corps, donnees, mots-clés, une source « Site de dev › … »), sa ligne
 * de capacite. Identifiant et titre tirés une fois du nom (lib/dons-edition.mjs), jamais recalculés ensuite. Rend la ligne.
 */
function creerDon(ctx, { classe, specialite = null, niveau, nature, ligne, rang, nom, typeBrut, effet = null, magie = null }) {
  const { db, w, instant } = ctx;
  const colonnes = colonnesDuTypeDeDon(typeBrut);
  if (!colonnes.type) throw refus(`Type « ${typeBrut} » : le premier mot doit être Passif, Actif, Action, Réaction ou Variable`);
  const variable = magieDuDonVariable(db, colonnes.type, magie);
  const index = indexDesAdresses(db, { exemples: true });
  const id = idDeDon({ slugClasse: slugDeClasse(classe.id), nom, niveau, rang }, (x) => idDeDonPris(db, x, index));
  const titre = titreDeDon({ nom, classeNom: classe.nom, niveau }, (cle) => titrePris(db, cle));
  if (!titre) throw new ErreurEdition(409, `Un don « ${nom} » existe déjà dans cette classe, aussi au niveau ${niveau} : choisissez un autre nom.`);
  const don = {
    id, classe_id: classe.id, specialite_id: specialite?.id ?? null, niveau, nature, ligne, rang, nom, nom_cle: normalize(nom), type_brut: typeBrut, ...colonnes,
    effet, origine: 'classes', source_ref: `${provenance(instant)} › ${classe.nom} › ${nom}`, remarque: null,
  };
  creerPage(ctx, {
    type: 'capacites', slug: id.slice(id.indexOf('/') + 1), titre, resume: resumeDeDon(don), corps: corpsDeDon(don),
    motsCles: motsClesDeDon(),
    index,
  });
  w.inserer('capacite', don);
  if (variable) w.inserer('capacite_variable', { capacite_id: id, magie: variable });
  if (effet !== null) suivreLesSourcesDuDon(ctx, don, effet);
  return don;
}

/**
 * La magie que vise un don créé (capacite_variable.magie, décision R181) : exigée pour un don « Variable » (réponse du propriétaire : « Demander la
 * magie »), `innee` ou `acquise` (lib/edition-modele.mjs#MAGIES_D_UN_DON_VARIABLE) ; refusée pour un autre type (rien ne la lirait). Null pour un don
 * qui n'est pas « Variable », ou sur une base d'avant la migration 0088 (sans la table : la magie n'a nulle part où s'écrire). Refus 400.
 */
function magieDuDonVariable(db, type, magie) {
  if (type !== 'variable') {
    if (magieDonnee(magie)) throw refus('seul un don de type « Variable » vise une magie (laissez « Magie liée » vide).');
    return null;
  }
  if (!MAGIES_D_UN_DON_VARIABLE.some((m) => m.valeur === magie)) {
    throw refus(`un don « Variable » vise une magie du personnage (décision R181) : choisissez ${MAGIES_D_UN_DON_VARIABLE.map((m) => `« ${m.libelle} »`).join(' ou ')}.`);
  }
  return tableExiste(db, 'capacite_variable') ? magie : null;
}

const magieDonnee = (magie) => magie !== null && magie !== undefined && magie !== '';

/**
 * La magie que vise un don dont le type change (décision R181 ; réponse du propriétaire « Demander ou retirer », R192 : « Passer à « Variable » demande la
 * magie (innée ou acquise) ; quitter « Variable » retire le lien à la magie. »), après l'écriture de sa ligne (CAPACITE.deriver) ; `annexes` : les
 * clés hors colonnes de l'opération « modifier » (CHAMPS_HORS_COLONNES.capacite : `magie`).
 * - Un don qui n'est pas (ou plus) « Variable » : sa ligne capacite_variable est supprimée, notée au journal (ligne `avant` complète) ; une magie
 *   envoyée est refusée (400), comme à la création.
 * - Un don « Variable » : la magie envoyée (innée ou acquise, sinon 400 qui cite R181) écrit sa ligne, insérée ou modifiée (un don déjà « Variable »
 *   change ainsi de magie, type touché ou non) ; sans magie, un don qui y PASSE est refusé (400 qui cite R181), sauf s'il a déjà sa ligne (le lot en
 *   conflit que la résolution refait l'a écrite avant), et un don qui l'était déjà garde la sienne.
 * `annexes` null : rien n'est exigé, le lot porte ses propres lignes ; seul
 * le retrait vaut. Rien sur une base d'avant la migration 0088 (sans la table), où la magie reste contrôlée. Les choix des fiches (personnage_don_obtenu)
 * d'un don qui quitte « Variable » ou change de magie partent à la fin du lot, quelle que soit l'écriture (enregistrer : retirerLesChoixDesDonsChanges).
 */
function suivreLaMagieDuDon(ctx, avant, apres, annexes) {
  const { db, w } = ctx;
  const magie = magieDonnee(annexes?.magie) ? annexes.magie : null;
  // refus d'une magie envoyée pour un autre type, ou hors de la liste
  const voulue = magie === null ? null : magieDuDonVariable(db, apres.type, magie);
  if (!tableExiste(db, 'capacite_variable')) return;
  const ligne = db.prepare('SELECT * FROM capacite_variable WHERE capacite_id = ?').get(apres.id);
  if (apres.type !== 'variable') {
    if (ligne) w.supprimer('capacite_variable', { capacite_id: apres.id });
    return;
  }
  if (voulue === null) {
    if (ligne || !annexes || avant.type === 'variable') return;
    throw refus(`le type passe à « Variable » : un don « Variable » vise une magie du personnage (décision R181) : choisissez ${MAGIES_D_UN_DON_VARIABLE.map((m) => `« ${m.libelle} »`).join(' ou ')} (« Magie liée »).`);
  }
  if (!ligne) w.inserer('capacite_variable', { capacite_id: apres.id, magie: voulue });
  else if (ligne.magie !== voulue) w.modifier('capacite_variable', { capacite_id: apres.id }, { magie: voulue });
}

/**
 * Les sources de maîtrise d'arme d'un don (maitrise_arme_part et sa liste, capacite_nm_gagne : lib/maitrise-arme.mjs, décisions R148 à R151, R154)
 * refaites depuis son effet (`effet` : null pour un don qui part), notées au journal ; avant que le don ne parte, après qu'il existe.
 */
function suivreLesSourcesDuDon(ctx, don, effet) {
  const familles = famillesDuLecteur(ctx.db);
  if (effet !== null) refuserLesMaitrisesIllisibles(illisiblesDuDon(don.nom, effet, familles));
  const voulues = effet === null ? { parts: [], options: [], nm: 0 } : sourcesDuDon(don.id, effet, familles);
  const parts = partsAEcrire(ctx.db, ctx.w, { capaciteId: don.id }, voulues);
  parts.retirer();
  parts.poser();
  ecrireLesNmGagnes(ctx.db, ctx.w, don.id, voulues.nm);
  if (effet !== null) verifierLesDonsQuiSuivent(ctx.db, don.classe_id);
}

/**
 * Une maîtrise d'arme que le lecteur ne lit pas (une ligne typée d'une classe, une écriture de points de maîtrise dans l'effet d'un don) : refus 409,
 * avant toute écriture des sources, une phrase par écriture illisible (serveur/edition-maitrises.mjs#illisiblesDeLaClasse, #illisiblesDuDon). Choix du
 * propriétaire du 2026-10-23, « Refuser à la saisie » : « rien d'illisible n'entre dans la base » (test/maitrise-arme-sources.test.mjs l'exige de l'extrait).
 */
function refuserLesMaitrisesIllisibles(messages) {
  if (messages.length) throw new ErreurEdition(409, messages.join(' '));
}

/**
 * Un don qui suit la maîtrise au choix de sa classe (« +2 points de maîtrise avec l'arme déterminée avant », « -1 point de maîtrise de l'autre arme
 * choisie » : part 'suit', décision R151) demande que sa classe ait exactement une ligne `au_choix` dans classe_maitrise_arme : sans elle, la fiche ne
 * sait pas quelle famille il suit, et lib/fiche-regles.mjs arrête le build. Refus 409 sinon, une fois les lignes du lot écrites (maîtrises de la classe
 * modifiées, effet d'un don modifié ou créé).
 */
function verifierLesDonsQuiSuivent(db, classeId) {
  const suivent = db.prepare("SELECT DISTINCT k.nom FROM maitrise_arme_part m JOIN capacite k ON k.id = m.capacite_id WHERE m.genre = 'suit' AND k.classe_id = ? ORDER BY k.nom")
    .all(classeId).map((d) => d.nom);
  if (!suivent.length) return;
  const n = db.prepare("SELECT count(*) AS n FROM classe_maitrise_arme WHERE classe_id = ? AND forme = 'au_choix'").get(classeId).n;
  if (n === 1) return;
  const classe = lireLigne(db, 'classe', { id: classeId });
  throw new ErreurEdition(409, `${suivent.map((d) => `« ${d} »`).join(', ')} : ses points de maîtrise suivent la maîtrise au choix de la classe ${classe?.nom ?? classeId}`
    + ` (« l'arme déterminée avant »), qui doit en avoir exactement une ligne (« N maîtrise … au choix ») ; elle en a ${n}.`);
}

/**
 * Les règles en données d'un don : les tables qui citent `capacite` en ON DELETE CASCADE, hors des sources de maîtrise d'arme (maitrise_arme_part,
 * capacite_nm_gagne : refaites par le lecteur, suivreLesSourcesDuDon) — la magie que vise un don « Variable » (R181, migration 0088), le plafond de NPM
 * qu'il relève (R188), la condition d'emplacements de sorts (R189, migration 0097) et les bonus que la fiche compte (R502, migration 0198). Toutes citent
 * le don par `capacite_id`. Liste comparée au schéma (test/serveur-edition-regles-du-don.test.mjs).
 */
export const TABLES_DES_REGLES_DU_DON = Object.freeze(['capacite_condition_emplacements', 'capacite_npm_plafond', 'capacite_variable', 'don_bonus']);

/**
 * Retire les règles en données du don `id` (TABLES_DES_REGLES_DU_DON) en les notant au journal par `w`, avant le don : la cascade du schéma n'en retire
 * alors rien hors du journal, que la mise à jour refuserait (fichier hors des tables du lot). Réponse du propriétaire : « Autoriser et journaliser ».
 */
export function retirerLesReglesDuDon(db, w, id) {
  for (const t of TABLES_DES_REGLES_DU_DON) {
    if (!tableExiste(db, t)) continue; // base d'avant la migration de la table
    for (const l of db.prepare(`SELECT * FROM "${t}" WHERE capacite_id = ?`).all(id)) w.supprimer(t, cleDe(db, t, l));
  }
}

/**
 * Retire un don : ses sources de maîtrise d'arme, ses règles en données (TABLES_DES_REGLES_DU_DON), sa ligne, puis sa fiche
 * (alias, mots-clés, sources, entités rattachées) ; dans l'ordre des clés étrangères, tout noté au journal. `motCle` : le mot-clé de sa fiche, déjà contrôlé
 * (refuserSiLesFichesSontCitees), ou null.
 */
function retirerDon(ctx, don, motCle) {
  const { db, w } = ctx;
  suivreLesSourcesDuDon(ctx, don, null);
  retirerLesReglesDuDon(db, w, don.id);
  w.supprimer('capacite', { id: don.id });
  supprimerPage(ctx, don.id, { motCle });
}

const SPECIALITE = {
  deriver(ctx, avant, apres) {
    // la page de la classe écrit chaque spécialité qui a des dons (« ### NOM », sa description, sa remarque)
    suivrePageDeClasse(ctx, apres.classe_id, (L) => ({ ...L, specialites: L.specialites.map((s) => (s.id === avant.id ? avant : s)) }));
    // les fiches de dons de la spécialité la citent par son nom (clé `specialite` du frontmatter, calculée des tables à l'export : lib/pages-db.mjs#donneesDesPages) ;
    // plus de mot-clé de spécialité (migration 0056 : une fiche de don ne porte que « capacité de classe »)
  },
  /**
   * Une spécialité, avec son don de spécialité (niveau 10, sur la ligne des autres dons de spécialité de la classe) : sans lui, elle n'aurait ni colonne
   * ni bannière sur la page. Refusée pour une classe dont une spécialité n'a pas de don de spécialité (l'Archimage d'avant R345), au-delà de SPECIALITES_MAX, ou pour
   * un nom déjà pris dans la classe.
   */
  creer(ctx, v) {
    const { db, w, instant } = ctx;
    const classe = classeDe(db, v.classe_id, 'Nouvelle spécialité');
    if (specialitesSansCartouche(db, classe.id).length) throw specialitesFigees(classe);
    const specialites = db.prepare('SELECT * FROM specialite WHERE classe_id = ? ORDER BY rang').all(classe.id);
    if (specialites.length >= SPECIALITES_MAX) {
      throw new ErreurEdition(409, `La classe ${classe.nom} a déjà ${specialites.length} spécialités (${specialites.map((s) => s.nom).join(', ')}) : supprimez-en une d’abord.`);
    }
    const nomCle = normalize(v.nom);
    if (!nomCle) throw refus(`Nouvelle spécialité « ${v.nom} » : le nom doit contenir au moins une lettre ou un chiffre`);
    const homonyme = specialites.find((s) => s.nom_cle === nomCle);
    if (homonyme) throw new ErreurEdition(409, `La classe ${classe.nom} a déjà une spécialité « ${homonyme.nom} ».`);
    const id = idDeSpecialite(classe.id, v.nom, (x) => specialitePrise(db, x));
    const specialite = w.inserer('specialite', {
      id, classe_id: classe.id, rang: Math.max(0, ...specialites.map((s) => s.rang)) + 1, nom: v.nom, nom_cle: nomCle, description_titre: null,
      description: v.description ?? null, origine: 'classes', source_ref: `${provenance(instant)} › ${classe.nom} › ${v.nom}`, remarque: null,
    });
    const dons = db.prepare('SELECT * FROM capacite WHERE classe_id = ?').all(classe.id);
    const ligne = dons.find((d) => d.nature === 'specialite')?.ligne ?? placeNouvelleLigne(dons, { niveau: NIVEAU_DES_SPECIALITES });
    if (ligne === null) throw new ErreurEdition(409, 'Plus de place libre dans la grille de la classe à ce niveau.');
    const cartouche = creerDon(ctx, {
      classe, specialite, niveau: NIVEAU_DES_SPECIALITES, nature: 'specialite', ligne, rang: 1, nom: v.don_nom,
      typeBrut: typeBrutDeSaisie(v.don_type, v.don_precision), effet: v.don_effet ?? null, magie: v.don_magie ?? null,
    });
    suivrePageDeClasse(ctx, classe.id, (L) => ({ ...L, specialites: L.specialites.filter((s) => s.id !== id), dons: L.dons.filter((d) => d.id !== cartouche.id) }));
    return { id, resume: `Spécialité créée : ${v.nom} (${classe.nom})` };
  },
  /**
   * Une spécialité et tous ses dons (son don de spécialité compris, s'il y en a un : sans cartouche, elle part seule, R345) ; retirée des fiches qui l'ont, avec les dons choisis qui en dépendent (une note datée
   * le rappelle dans chacune : décision R42).
   */
  supprimer(ctx, cle) {
    const { db, w } = ctx;
    const s = typeof cle.id === 'string' ? lireLigne(db, 'specialite', { id: cle.id }) : null;
    if (!s) throw new ErreurEdition(404, 'Spécialité introuvable.');
    const classe = lireLigne(db, 'classe', { id: s.classe_id });
    const siens = db.prepare('SELECT * FROM capacite WHERE specialite_id = ? ORDER BY ligne, rang').all(s.id);
    // sans don de spécialité (l'Archimage d'avant R345), elle n'emporte aucun don de cartouche : elle se supprime comme une autre ; ses dons « miroirs »
    // (même nom, hors spécialité) ne le sont plus ensuite et se suppriment comme des dons ordinaires
    const propres = refuserSiLesFichesSontCitees(ctx, siens, s.nom); // la fiche de l'un de ses dons encore citée
    retirerDesFiches(db, { specialites: [s.id], capacites: siens.map((d) => d.id) }, ctx.retraits); // avant leur suppression (clés étrangères contrôlées)
    for (const d of siens) retirerDon(ctx, d, propres.get(d.id)?.id ?? null);
    w.supprimer('specialite', { id: s.id });
    suivrePageDeClasse(ctx, classe.id, (L) => ({ ...L, specialites: [...L.specialites, s], dons: [...L.dons, ...siens.map((d) => ({ id: d.id, specialite_id: d.specialite_id }))] }));
    return { id: s.id, resume: `Spécialité supprimée : ${s.nom} (${classe.nom}, ${siens.length} don(s))` };
  },
};

/**
 * Refus (409) de supprimer des dons dont la fiche (/capacites/…) est encore citée (choix du chef technique, lot « Tests et suppressions ») : le
 * mot-clé dont l'adresse y mène (db:check refuserait son lien), une balise de ce mot-clé, un lien écrit. Même refus et même message
 * que pour une page des Règles (serveur/edition-plan.mjs) : on retire d'abord ces liens ; quand un mot-clé verrouillé y mène, son lien ne se retire pas :
 * la fiche ne se supprime pas (décision R221, `details.mots_cles_verrouilles`). Ne bloquent pas : une page d'exemple, une colonne dérivée
 * (refaite par le service), un don supprimé avec eux (les dons d'une spécialité). Le propre mot-clé d'une fiche (R309) ne la cite pas, il part avec elle ;
 * ses balises et étiquettes dans d'autres textes bloquent, dans le même message. En annulation, il reste où il est (`ctx.annulation`). Rend Map(id du don → son mot-clé).
 */
function refuserSiLesFichesSontCitees(ctx, dons, nom) {
  const { db } = ctx;
  const ids = new Set(dons.map((d) => d.id));
  const parPage = citationsDesPages(db, [...ids], { sansSonMotCle: true });
  const propres = ctx.annulation ? new Map() : motsClesPropres(db, 'page', ids, { avec: [...ids] });
  const citations = [...[...ids].flatMap((id) => citationsBloquantes(parPage.get(id) ?? [])), ...[...propres.values()].flatMap((m) => m.mentions)]
    .filter((c) => !colonneDerivee(c.table, c.cle, c.colonne) && !((c.table === 'capacite' || c.table === 'page') && ids.has(c.cle.id)));
  if (!citations.length) return propres;
  // un mot-clé verrouillé qui y mène : son lien ne se retire pas, la fiche reste (décision R221)
  const verrouilles = motsClesVerrouillesQuiYMenent(db, citations);
  if (verrouilles.length) throw new ErreurEdition(409, refusDuMotCleVerrouille(nom, verrouilles), { page: [...ids][0], citations, mots_cles_verrouilles: verrouilles });
  const noms = [...new Set(citations.map((c) => c.libelle))];
  throw new ErreurEdition(409, `« ${nom} » est cité par ${noms.length > 1 ? `${noms.length} textes` : 'un texte'} (${noms.slice(0, 5).join(', ')}${noms.length > 5 ? '…' : ''}) : retirez d’abord ces liens.`,
    { page: [...ids][0], citations });
}

/**
 * Refus (409) de supprimer la page `pageId` (un métier : son ancre `/metiers/#metier-<id>`) tant qu'elle est l'adresse d'un mot-clé (`mot_cle.url`,
 * migration 0098) : le lien du mot-clé et de ses balises mènerait à une ligne absente (db:check, test metiers-html). Comme pour les dons
 * (refuserSiLesFichesSontCitees, choix du chef technique, lot « Tests et suppressions ») : on change ou on vide d'abord le lien du mot-clé, sauf
 * celui d'un mot-clé verrouillé, qui ne change pas : le métier ne se supprime pas (décision R221, `details.mots_cles_verrouilles`). Le message
 * nomme chaque mot-clé ; `details.citations` : les citations de lib/citations-db.mjs (`comment: 'mot-cle'`).
 */
function refuserSiUnMotCleYMene(db, pageId, nom) {
  // le propre mot-clé de la page (R309) part avec elle, sauf s'il est verrouillé (R221)
  const citations = (citationsDesPages(db, [pageId], { sansSonMotCle: true }).get(pageId) ?? []).filter((c) => c.table === 'mot_cle' && c.comment === 'mot-cle');
  if (!citations.length) return;
  const motsCles = citations.map((c) => lireUnMotCle(db, c.cle.id)).filter(Boolean);
  // un mot-clé verrouillé : son lien ne se change ni ne se vide, le métier reste (décision R221)
  const verrouilles = motsClesVerrouillesQuiYMenent(db, citations);
  if (verrouilles.length) {
    throw new ErreurEdition(409, refusDuMotCleVerrouille(nom, verrouilles), { page: pageId, citations, mots_cles: motsCles.map((m) => m.id), mots_cles_verrouilles: verrouilles });
  }
  const noms = motsCles.map((m) => `« ${m.libelle} » (${m.url})`);
  throw new ErreurEdition(409, `« ${nom} » est l’adresse ${noms.length > 1 ? `des mots-clés ${noms.join(', ')}` : `du mot-clé ${noms[0]}`} : changez ou videz d’abord ${noms.length > 1 ? 'leur lien' : 'son lien'} sur la page Glossaire.`,
    { page: pageId, citations, mots_cles: motsCles.map((m) => m.id) });
}

/** Crée le don à sa place, puis suit ce qui en dépend : choix exclusifs des deux côtés, nature et rang des voisins, page de la classe. */
function poserLeDon(ctx, classe, place, don) {
  const cree = creerDon(ctx, { classe, ...place, ...don });
  suivrePageDeClasse(ctx, classe.id, (L) => ({ ...L, dons: L.dons.filter((d) => d.id !== cree.id) }));
  return cree;
}

/**
 * La création d'un don par un lot de changements (R345 : les quatre rangées d'Omnittant) : le lot donne la place EXACTE (niveau, nature, ligne, rang), que le
 * service calcule d'ordinaire lui-même (`CAPACITE.creer`). Voie interne (`OPERATIONS_DU_LOT`, jamais jointe par une route : un corps de requête ne la porte
 * pas) ; le reste est celui d'une création ordinaire (`creerDon` : id tiré du nom, fiche, page de classe, choix exclusifs). Refus 400/409 : classe inconnue,
 * niveau hors de NIVEAUX_DE_DON, nature autre que « classe » ou « choix » (un don de spécialité se crée avec sa spécialité), « classe » dans une spécialité ou
 * partagé, ligne ou rang invalides, emplacement pris, ligne tenue par un autre niveau ou une autre portée (spécialité ou non).
 */
function creerUnDonPlace(ctx, op) {
  const { db } = ctx;
  const titre = ENTITES.capacite.nouveau;
  const v = op.valeurs ?? {};
  const p = op.place ?? {};
  const classe = classeDe(db, v.classe_id, titre);
  if (typeof v.nom !== 'string' || !normalize(v.nom)) throw refus(`${titre} : « Nom du don » obligatoire`);
  const specialite = p.specialite_id ? lireLigne(db, 'specialite', { id: p.specialite_id }) : null;
  if (p.specialite_id && specialite?.classe_id !== classe.id) throw refus(`${titre} : ${p.specialite_id} n’est pas une spécialité de la classe ${classe.nom}`);
  if (!NIVEAUX_DE_DON.includes(p.niveau)) throw refus(`${titre} : niveau ${p.niveau} : un de ${NIVEAUX_DE_DON.join(', ')}`);
  if (!['classe', 'choix'].includes(p.nature)) throw refus(`${titre} : nature « ${p.nature} » : « classe » ou « choix » (un don de spécialité se crée avec sa spécialité)`);
  if (p.nature === 'classe' && specialite) throw refus(`${titre} : un don reçu sans choix n’est pas dans une spécialité`);
  for (const c of ['ligne', 'rang']) if (!Number.isInteger(p[c]) || p[c] < 1) throw refus(`${titre} : « ${c} » : un entier d’au moins 1`);
  let effet = null;
  if (v.effet !== null && v.effet !== undefined) {
    const champ = ENTITES.capacite.champs.effet;
    effet = texteAvecMotsClesCanoniques(ctx, champ, texteSansLiens(ctx, champ, 'effet', valeurDuChamp(champ, v.effet), null, `${titre} « ${champ.libelle} »`), null, `${titre} « ${champ.libelle} »`);
  }
  const dons = db.prepare('SELECT * FROM capacite WHERE classe_id = ?').all(classe.id);
  const portee = (d) => (d.specialite_id ?? '') === (specialite?.id ?? '');
  const surLaLigne = dons.filter((d) => d.ligne === p.ligne);
  if (surLaLigne.some((d) => d.niveau !== p.niveau || !portee(d))) {
    throw new ErreurEdition(409, `« ${v.nom} » : la ligne ${p.ligne} de la classe ${classe.nom} est tenue par un don d’un autre niveau ou d’une autre portée.`);
  }
  if (surLaLigne.some((d) => d.rang === p.rang)) throw new ErreurEdition(409, `« ${v.nom} » : l’emplacement (ligne ${p.ligne}, rang ${p.rang}) de la classe ${classe.nom} est déjà pris.`);
  if (p.nature === 'classe' && (surLaLigne.length || p.rang !== 1)) throw refus(`${titre} : un don reçu sans choix est seul sur sa ligne, au rang 1`);
  const don = poserLeDon(ctx, classe, { specialite, niveau: p.niveau, nature: p.nature, ligne: p.ligne, rang: p.rang }, { nom: v.nom, typeBrut: v.type_brut, effet, magie: v.magie ?? null });
  ctx.crees.push({ entite: 'capacite', id: don.id, operation: ctx.operation });
  return `Don créé à sa place : ${v.nom} (${classe.nom}, niveau ${p.niveau}, ligne ${p.ligne}, rang ${p.rang})`;
}

const CAPACITE = {
  colonnes(_ctx, ligne) {
    return ligne.type_brut ? colonnesDuTypeDeDon(ligne.type_brut) : { type: null, limite_nombre: null, limite_periode: null };
  },
  deriver(ctx, avant, apres, annexes = null) {
    // la magie qu'il vise s'il est « Variable » (R181, « Demander ou retirer », R192) : avant tout le reste, son refus n'attend pas les dérivations
    suivreLaMagieDuDon(ctx, avant, apres, annexes);
    // ses sources de maîtrise d'arme et ses NM de sorts gagnés, lus dans son effet (décisions R148 à R151, R154), qu'il ait une fiche ou non
    if (apres.effet !== avant.effet) suivreLesSourcesDuDon(ctx, apres, apres.effet);
    const classe = lireLigne(ctx.db, 'classe', { id: apres.classe_id });
    const page = lireLigne(ctx.db, 'page', { id: apres.id });
    if (!page) return;
    // la fiche du don (page capacites/…) : titre « Nom (Classe) » ; corps (l'effet, puis « Note de cellule : » et la remarque) et résumé
    // (capacity_summary de l'importeur) refaits depuis la ligne (lib/corps-classes.mjs)
    suivrePage(ctx, apres.id, { titre: [`${avant.nom} (${classe?.nom})`, `${apres.nom} (${classe?.nom})`] });
    ecrirePage(ctx, apres.id, changementsDePageDeDon(page, avant, apres));
    if (page.titre === avant.nom && apres.nom !== avant.nom) ctx.w.modifier('page', { id: apres.id }, { titre: apres.nom, titre_cle: normalize(apres.nom) });
  },
  /**
   * Un don, à la place que dit le bouton de la page : `avec` (un don, ou « @i ») = une option de plus dans son choix (même ligne, même niveau, même
   * spécialité ; un don reçu sans choix devient un choix) ; sinon une nouvelle ligne à la fin de son niveau, dans une spécialité (nature 'choix', niveau
   * 10 au moins) ou hors spécialité (reçu sans choix).
   */
  creer(ctx, v) {
    const { db, w } = ctx;
    const classe = classeDe(db, v.classe_id, 'Nouveau don');
    const dons = db.prepare('SELECT * FROM capacite WHERE classe_id = ?').all(classe.id);
    let place;
    let voisin = null;
    if (v.avec) {
      const idVoisin = reference(ctx, v.avec, 'capacite');
      voisin = lireLigne(db, 'capacite', { id: idVoisin });
      if (!voisin) throw refus(`Nouveau don : « au choix avec » vise un don inconnu (${idVoisin})`);
      if (voisin.classe_id !== classe.id) throw refus(`Nouveau don : au choix avec : ce don n’est pas de la classe ${classe.nom}`);
      if (v.specialite_id && reference(ctx, v.specialite_id, 'specialite') !== voisin.specialite_id) {
        throw refus('Nouveau don : la spécialité donnée n’est pas celle du don dont il devient une option');
      }
      if (voisin.nature === 'specialite') throw refus('Un don de spécialité ne reçoit pas d’option : ajoutez une spécialité.');
      // le choix Élémentaliste / Occultiste de l'Archimage d'avant R345 : la fiche y lit les spécialités de la classe (specialitesFigees), une option y
      // ajouterait une troisième « spécialité » sans ligne specialite (en retirer un est refusé tant que la spécialité reste : estMiroir)
      const groupe = groupeDe(voisin, dons);
      if (groupe.some((d) => estMiroir(db, d))) {
        throw new ErreurEdition(409, `Le choix ${groupe.map((d) => d.nom).join(' / ')} donne les spécialités de la classe ${classe.nom} à la fiche de personnage : il ne reçoit pas d’option ici.`);
      }
      // l'emplacement (classe, ligne, spécialité) : le rang suivant, toutes natures confondues (index unique capacite_emplacement)
      const emplacement = dons.filter((d) => d.ligne === voisin.ligne && (d.specialite_id ?? '') === (voisin.specialite_id ?? ''));
      place = {
        specialite: voisin.specialite_id ? lireLigne(db, 'specialite', { id: voisin.specialite_id }) : null, niveau: voisin.niveau, nature: 'choix',
        ligne: voisin.ligne, rang: Math.max(...emplacement.map((d) => d.rang)) + 1,
      };
      // deux dons côte à côte sont un choix (docs/content-guide.md, « Règle des choix ») : le don reçu d'office devient une option
      if (voisin.nature === 'classe') w.modifier('capacite', { id: voisin.id }, { nature: natureHorsSpecialite(2) });
    } else {
      let specialite = null;
      if (v.specialite_id) {
        const sid = reference(ctx, v.specialite_id, 'specialite');
        specialite = lireLigne(db, 'specialite', { id: sid });
        if (!specialite || specialite.classe_id !== classe.id) throw refus(`Nouveau don : ${sid} n’est pas une spécialité de la classe ${classe.nom}`);
        if (!dons.some((d) => d.nature === 'specialite' && d.specialite_id === specialite.id)) {
          throw refus(`La spécialité ${specialite.nom} n’a pas de don de spécialité (niveau ${NIVEAU_DES_SPECIALITES}) : on ne peut pas lui ajouter de don.`);
        }
      }
      if (v.niveau === null || v.niveau === undefined) throw refus('Nouveau don : « Niveau de classe » obligatoire (sauf pour une option d’un choix)');
      const niveau = Number(v.niveau);
      if (!NIVEAUX_DE_DON.includes(niveau)) throw refus(`Nouveau don : niveau ${v.niveau} : un de ${NIVEAUX_DE_DON.join(', ')}`);
      if (specialite && niveau < NIVEAU_DES_SPECIALITES) throw refus(`Un don de spécialité commence au niveau ${NIVEAU_DES_SPECIALITES}, quand la spécialité est choisie.`);
      const ligne = placeNouvelleLigne(dons, { specialiteId: specialite?.id ?? null, niveau });
      if (ligne === null) throw new ErreurEdition(409, 'Plus de place libre dans la grille de la classe à ce niveau.');
      // un don seul sur sa ligne est reçu sans choix ; dans une spécialité, le schéma n'a pas cette nature : 'choix' (seul, jusqu'à ce qu'une option le rejoigne)
      place = { specialite, niveau, nature: specialite ? 'choix' : natureHorsSpecialite(1), ligne, rang: 1 };
    }
    const don = poserLeDon(ctx, classe, place, { nom: v.nom, typeBrut: typeBrutDeSaisie(v.type, v.precision), effet: v.effet ?? null, magie: v.magie ?? null });
    return { id: don.id, resume: `Don créé : ${v.nom} (${classe.nom}, niveau ${place.niveau}${voisin ? `, au choix avec ${voisin.nom}` : ''})` };
  },
  /**
   * Un don ; refusé pour un don de spécialité (on supprime la spécialité) ou un don miroir tant que sa spécialité sans cartouche existe (supprimer la spécialité d'abord, R345). Il est retiré des fiches qui l'ont choisi, avec
   * une note datée (décision R42). Hors spécialité, le don resté seul de son choix devient reçu sans choix ; dans une spécialité, il reste un choix sans
   * alternative (la nature 'classe' n'y existe pas). Les fiches qui avaient choisi le survivant le gardent, sans note : c'est une modification (R42).
   */
  supprimer(ctx, cle) {
    const { db, w } = ctx;
    const don = typeof cle.id === 'string' ? lireLigne(db, 'capacite', { id: cle.id }) : null;
    if (!don) throw new ErreurEdition(404, 'Don introuvable.');
    const classe = lireLigne(db, 'classe', { id: don.classe_id });
    if (don.nature === 'specialite') {
      const s = lireLigne(db, 'specialite', { id: don.specialite_id });
      throw new ErreurEdition(409, `« ${don.nom} » est le don de la spécialité ${s?.nom ?? don.specialite_id} : supprimez la spécialité (elle emporte ses dons).`);
    }
    if (estMiroir(db, don)) throw new ErreurEdition(409, `« ${don.nom} » est aussi une spécialité de la classe ${classe.nom} pour la fiche de personnage : supprimez d’abord cette spécialité, il ne se supprime pas avant.`);
    const propres = refuserSiLesFichesSontCitees(ctx, [don], don.nom);
    retirerDesFiches(db, { capacites: [don.id] }, ctx.retraits); // avant sa suppression (clés étrangères contrôlées, son nom encore lisible)
    const freres = groupeDe(don, db.prepare('SELECT * FROM capacite WHERE classe_id = ?').all(classe.id)).filter((d) => d.id !== don.id);
    retirerDon(ctx, don, propres.get(don.id)?.id ?? null);
    let suite = '';
    // pas en annulation d'un lot (ctx.annulation) : elle remet l'état d'avant ligne à ligne, et un don resté seul qu'elle réécrirait ne serait plus celui que le lot a écrit
    if (!ctx.annulation && !don.specialite_id && don.nature === 'choix' && freres.length === 1) {
      // un don seul sur sa ligne est reçu sans choix (docs/content-guide.md, « Règle des choix » ; règle de l'importeur)
      w.modifier('capacite', { id: freres[0].id }, { nature: natureHorsSpecialite(1) });
      suite = ` ; ${freres[0].nom} devient reçu sans choix`;
    }
    suivrePageDeClasse(ctx, classe.id, (L) => ({ ...L, dons: [...L.dons, { id: don.id, specialite_id: don.specialite_id }] }));
    return { id: don.id, resume: `Don supprimé : ${don.nom} (${classe.nom})${suite}` };
  },
};

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Pages du guide et du Codex (page : titre, corps Markdown ; alias)
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Taille maximale de l'aperçu HTML d'une page (le corps du plus long chapitre rendu fait une centaine de kilo-octets). */
const APERCU_MAX = 2_000_000;

/** Les colonnes d'une page ou d'un sort qui sont celles de son mot-clé (migration 0136 : sa définition, sa couleur, son icône). */
const CHAMPS_DU_MOT_CLE_DE_LA_PAGE = Object.freeze(['definition', 'couleur', 'icone']);

/**
 * La définition, la couleur et l'icône d'une page ou d'un sort (`table`), celles de son mot-clé (migration 0136 ; docs/chantier-retrait-des-colonnes.md,
 * §3 ; R309 (14)) : aucune route ne les écrit (409 : elles se corrigent par un lot, R309 (17)) ; toute page ou tout sort qui a un mot-clé les reçoit,
 * page typée comprise ; un élément sans mot-clé n'en a pas (409) ; la couleur et l'icône sont contrôlées comme celles d'un mot-clé (400). Rend les
 * colonnes canoniques (une définition vidée : NULL).
 */
function champsDuMotCleDeLaPage(ctx, ligne, valeurs, table = 'page') {
  const ecrits = CHAMPS_DU_MOT_CLE_DE_LA_PAGE.filter((c) => c in valeurs);
  if (!ecrits.length) return {};
  const [lElement, cetElement, pronom] = table === 'sort' ? ['d’un sort', 'ce sort', 'il'] : ['d’une page', 'cette page', 'elle'];
  if (ctx.voie === 'route') throw new ErreurEdition(409, `${ligne.id} : la définition, la couleur et l’icône ${lElement} sont celles de son mot-clé ; elles se corrigent par un lot de changements.`, { champ: ecrits[0] });
  if ((ligne.mot_cle_id ?? null) === null && ecrits.some((c) => (ligne[c] ?? null) !== null)) {
    throw new ErreurEdition(409, `${ligne.id} : ${cetElement} n’a pas de mot-clé ; ${pronom} ne porte ni définition, ni couleur, ni icône.`, { champ: ecrits[0] });
  }
  const libelle = table === 'sort' ? ligne.nom : ligne.titre;
  if (ecrits.includes('couleur')) refuserLaCouleur({ libelle, couleur: ligne.couleur ?? null });
  if (ecrits.includes('icone')) refuserLIcone({ libelle, icone: ligne.icone ?? null });
  return ecrits.includes('definition') ? { definition: ligne.definition || null } : {};
}

const PAGE = {
  colonnes(ctx, ligne, valeurs = {}) {
    // la définition, la couleur et l'icône du mot-clé de la page : seules, elles valent pour toute page (une page typée comprise)
    const duMotCle = champsDuMotCleDeLaPage(ctx, ligne, valeurs);
    if (Object.keys(valeurs).every((c) => CHAMPS_DU_MOT_CLE_DE_LA_PAGE.includes(c))) return duMotCle;
    // le guide et le Codex (lib/edition-modele.mjs#texteDePageModifiable)
    if (!texteDePageModifiable(ligne.type)) {
      throw refus(`${ligne.id} : seules les pages du guide et du Codex se modifient ici (les autres pages suivent leurs tables)`);
    }
    // le résumé d'une page du guide seulement (celui du Codex est la première phrase du document, tirée à l'import)
    if ('resume' in valeurs && ligne.type !== 'guide') throw refus(`${ligne.id} : le résumé ne se modifie que pour une page du guide`);
    try {
      morceauxDuChapitre(ligne.corps_md); // un bloc inconnu (`<!-- guide:… -->`) arrêterait le build
    } catch (e) {
      throw refus(e.message);
    }
    const avant = lireLigne(ctx.db, 'page', { id: ligne.id });
    // ni HTML brut ni lien non sûr ajouté : le Markdown part tel quel dans la page construite, puis en production (lib/markdown-sur.mjs)
    const ajoutes = fragmentsAjoutes(avant.corps_md, ligne.corps_md);
    if (ajoutes.length) throw refus(`${ligne.id} : ${messageDeRefus(ajoutes)}`);
    const autre = avant.titre !== ligne.titre
      && ctx.db.prepare('SELECT page_id FROM cle_page WHERE cle = ? AND page_id <> ?').get(normalize(ligne.titre), ligne.id);
    if (autre) throw new ErreurEdition(409, `Titre « ${ligne.titre} » : c’est déjà le nom de la page ${autre.page_id} (les [[liens]] deviendraient ambigus).`);
    return { ...duMotCle, corps_md: ligne.corps_md.endsWith('\n') ? ligne.corps_md : `${ligne.corps_md}\n` };
  },
  deriver(ctx, avant, apres) {
    // un titre changé : l'ancien devient un alias, pour que les [[liens]] qui l'écrivent mènent toujours à la page (son adresse suit le titre en fin de lot,
    // décision R316 : serveur/edition-adresses.mjs, et l'ancienne y mène encore)
    if (normalize(avant.titre) === normalize(apres.titre) || normalize(avant.titre) === apres.slug) return;
    const { db, w } = ctx;
    if (db.prepare('SELECT 1 FROM alias WHERE page_id = ? AND (texte = ? OR cle = ?)').get(apres.id, avant.titre, normalize(avant.titre))) return;
    const ordre = db.prepare('SELECT coalesce(max(ordre) + 1, 0) AS n FROM alias WHERE page_id = ?').get(apres.id).n;
    w.inserer('alias', { page_id: apres.id, ordre, texte: avant.titre, cle: normalize(avant.titre) });
  },
};

/** L'aperçu envoyé avec le corps d'une page : un texte HTML par morceau visible du corps (assaini par la page qui le montre), sinon rien. */
function apercuDe(op, corps) {
  const a = op.apercu;
  if (a === undefined || a === null) return null;
  if (!Array.isArray(a) || !a.every((h) => typeof h === 'string')) throw refus('apercu : liste de textes HTML attendue');
  if (a.reduce((n, h) => n + h.length, 0) > APERCU_MAX) throw refus('apercu : trop long');
  if (a.length !== decouperCorps(corps).filter((m) => m.visible).length) throw refus('apercu : un texte HTML par morceau de texte du corps attendu');
  return a;
}

/**
 * L'annonce d'un encart du site (table annonce, migration 0068 : « Notre prochaine rencontre IRL » sur l'accueil) : son texte, Markdown sûr comme celui
 * d'une page du guide (ni HTML brut ni lien non sûr ajouté : lib/markdown-sur.mjs ; le texte part tel quel dans la page construite, puis en
 * production) ; vidé, NULL (le texte d'attente s'affiche). Ni création ni suppression : le site place ses annonces.
 */
const ANNONCE = {
  colonnes(ctx, ligne, valeurs, avant) {
    if ('texte' in valeurs && ligne.texte !== null) {
      const ajoutes = fragmentsAjoutes(avant.texte ?? '', ligne.texte);
      if (ajoutes.length) throw refus(`Annonce ${ligne.id} : ${messageDeRefus(ajoutes)}`);
    }
    return {};
  },
};

/**
 * La suppression d'une page avec ce qui en dépend (R424 : suppression forcée d'un mot-clé dont l'adresse mène à une page ; serveur/edition-suppression-page.mjs),
 * par les outils de ce service : supprimerPage, l'ancrage des mots-clés, les retraits des fiches (R42), « modifier » pour les liens à réécrire.
 */
const SUPPRESSION_DE_PAGE = outilsDeLaSuppressionDePage({
  ErreurEdition, supprimerPage, ANCRAGE, motsClesPropres, retirerDesFiches, detacherDesFiches, retirerLesElementsDesFiches, fichesNonCouvertes, citationsDesPages,
  motsClesVerrouillesQuiYMenent, modifier: (...a) => modifier(...a), colonneDerivee: (...a) => colonneDerivee(...a),
  nonReecrites: (db, citations, options) => mentionsQueLeSiteNeReecritPas(db, citations, options),
  remplacerLesMentions: (...a) => remplacerLesMentions(...a),
});

/** La chronologie (événements, descriptions, catégories) et les mots-clés : leurs domaines et leurs opérations du lot (`categories`, `fusionner_mots_cles`). */
const CHRONOLOGIE = domainesDeLaChronologie({
  refus, ErreurEdition, provenance, idDejaEmploye, rangLibre, creerMotCle, refuserLeLien, refuserLaCouleur, refuserLIcone, reecrireLesBalises,
  definitionsVerrouilleesQuiCitent, mentionsQueLeSiteNeReecritPas, remplacerLesMentions, vocabulaireVivant, tableExiste,
  recalculerLesCles: (ctx) => MOTS_CLES.recalculerLesCles(ctx), resumeDesCles: (c) => MOTS_CLES.resumeDesCles(c),
  sousLeVerrou, refusDuVerrou, refusDeLaSecondeCategorie, refusDesSynonymesTransmis, SUPPRESSION_DE_PAGE,
  // la notion et sa page, créées par une route (`ctx.voie`, enregistrer) : NOTIONS est défini plus bas, lu à l'appel
  creerLaNotion: (ctx, valeurs) => NOTIONS.creerLaNotion(ctx, valeurs),
});

/** La page des armes (armes, matériaux, améliorations d'arme) et celle des armures et boucliers (serveur/edition-armes.mjs, edition-armures.mjs). */
const ARMES = domainesDesArmes({ refus, ErreurEdition, synchroniser, provenance, idDejaEmploye, reference });
const ARMURES = domainesDesArmures({ refus, ErreurEdition, synchroniser });

/** La page des composants (serveur/edition-composants.mjs) et les consommables de l'onglet Ceinture (potions : serveur/edition-consommables.mjs). */
const COMPOSANTS = domainesDesComposants({ refus, ErreurEdition, synchroniser, provenance, idDejaEmploye });
const CONSOMMABLES = domainesDesConsommables({ refus, ErreurEdition, synchroniser });

/**
 * Le plan des Règles (menus des onglets, pages des Règles créées et supprimées) et l'ordre de la liste des races (serveur/edition-plan.mjs) : le domaine
 * de regles_onglet_entree, la création et la suppression d'une page des Règles (ENTITES.page_des_regles, sur la table page), l'opération `ordonner`.
 */
const PLAN = domainesDuPlan({ refus, ErreurEdition, creerPage, supprimerPage, idDejaEmploye, adressePrise: ADRESSES.adressePrise, estUnePageDeNotion, A_COMPLETER });
/** Les pages de notion (serveur/edition-notions.mjs) : la page d'un mot-clé existant, la notion nouvelle, et ce qu'en lisent le plan et les lots. */
export const NOTIONS = outilsDesNotions({ ErreurEdition, refus, creerPage, creerMotCle, idPris: PLAN.idPris });

/** Colonne du repère → champ logique du mot-clé (l'inverse de serveur/edition-mots-cles.mjs#COLONNES_DU_REPERE) : le verrou les juge sous ce nom. */
const CHAMP_DU_REPERE = Object.freeze(Object.fromEntries(Object.entries(COLONNES_DU_REPERE).map(([champ, colonne]) => [colonne, champ])));

/**
 * Le repère d'un mot-clé sans page ni sort (migrations 0135, 0136), écrit directement (un lot) : les refus de ses champs logiques (MOT_CLE de
 * serveur/edition-chronologie.mjs) : un nom qui a une lettre ou un chiffre et n'est pas le synonyme d'un autre mot-clé (R233 (4)), un lien, une couleur et
 * une icône qui conviennent ; une définition vidée : NULL. Son nom changé, les clés suivent (recalculerLesCles, le refus de la règle restant un refus).
 */
const REPERE = {
  colonnes(ctx, ligne, valeurs, avant) {
    if ('nom' in valeurs && ligne.nom !== avant.nom) {
      if (!normalize(ligne.nom)) throw refus(`Mot-clé « ${ligne.nom} » : il doit contenir au moins une lettre ou un chiffre.`, { champ: 'nom' });
      const [pris] = synonymesPris(motsClesDeLaBase(ctx.db, { elements: false }), { id: ligne.mot_cle_id, libelle: ligne.nom });
      if (pris) throw new ErreurEdition(409, `« ${ligne.nom} » s’écrit comme le synonyme « ${pris.synonyme} » du mot-clé « ${pris.m.libelle} ».`, { champ: 'nom', mot_cle: pris.m.id });
    }
    if ('adresse' in valeurs && (ligne.adresse ?? null) !== (avant.adresse ?? null)) refuserLeLien(ctx.db, { libelle: ligne.nom, url: ligne.adresse ?? null });
    if ('couleur' in valeurs && (ligne.couleur ?? null) !== (avant.couleur ?? null)) refuserLaCouleur({ libelle: ligne.nom, couleur: ligne.couleur ?? null });
    if ('icone' in valeurs && (ligne.icone ?? null) !== (avant.icone ?? null)) refuserLIcone({ libelle: ligne.nom, icone: ligne.icone ?? null });
    return 'definition' in valeurs ? { definition: ligne.definition || null } : {};
  },
  deriver(ctx, avant, apres) {
    if (avant.nom !== apres.nom) MOTS_CLES.recalculerLesCles(ctx, { exiges: [apres.mot_cle_id] });
  },
};

/** Ce que l'édition sait faire, table par table : colonnes recalculées dans la ligne, dérivations ailleurs, création, suppression. */
const DOMAINES = {
  objet_legendaire_bloc: OBJET_LEGENDAIRE_BLOC,
  repere: REPERE,
  categorie_classe: CATEGORIE_DE_CLASSE,
  // les valeurs chiffrées du moteur de la fiche (R367, serveur/edition-valeurs-du-moteur.mjs) : l'écriture « brute » tirée du nombre est refaite
  ...domainesDesValeursDuMoteur({ refus, ErreurEdition }),
  metier: METIER, magie: MAGIE, mode_hyper_effet: MODE_HYPER_EFFET, sort: SORT, race: RACE,
  race_don: RACE_DON, race_don_tableau_colonne: tableDeLOnglet('race_don_tableau_colonne'),
  race_don_tableau_cellule: tableDeLOnglet('race_don_tableau_cellule'), peuple: PEUPLE, classe: CLASSE, specialite: SPECIALITE, capacite: CAPACITE,
  // les bonus chiffrés d'un don, que la fiche compte (R502, serveur/edition-don-bonus.mjs)
  ...domainesDesBonusDesDons({ refus, ErreurEdition, reference }),
  // une page du guide ou du Codex (titre, texte, résumé) ; une page des Règles créée ou supprimée (serveur/edition-plan.mjs)
  page: { ...PAGE, ...PLAN.page },
  // un onglet des Règles : son titre seulement (R319 (5)) ; le menu latéral d'un onglet : l'onglet d'une page, sa place (serveur/edition-plan.mjs)
  regles_onglet: PLAN.onglet,
  regles_onglet_entree: PLAN.entree,
  // le bestiaire : espèce, carte de monstre, rubriques d'une carte (serveur/edition-bestiaire.mjs)
  ...domainesDuBestiaire({ refus, ErreurEdition, synchroniser, provenance, idDejaEmploye, ordreSuivant, reference }),
  // la page des armes : armes, matériaux, améliorations d'arme (serveur/edition-armes.mjs)
  ...ARMES,
  // la page des armures : armures, pièces, formes, boucliers, poids (serveur/edition-armures.mjs) ; une amélioration va au domaine de sa cible
  ...ARMURES.domaines,
  amelioration_equipement: ameliorationsParCible(ARMES.amelioration_equipement, ARMURES.amelioration),
  // la page des composants : matériaux, gemmes, bois, ingrédients d'alchimie, objets de l'équipement, monnaies (serveur/edition-composants.mjs)
  ...COMPOSANTS,
  // les consommables de l'onglet Ceinture (serveur/edition-consommables.mjs) : une potion (niveau, effet) ; sa ressource (nom, prix) va à leur domaine,
  // toute autre ressource à celui des composants
  potion: CONSOMMABLES.potion,
  niveau_alchimie: CONSOMMABLES.niveau_alchimie,
  ressource: ressourcesParGenre(COMPOSANTS.ressource, CONSOMMABLES.ressource),
  // la chronologie (événements, blocs de description) et le vocabulaire des mots-clés (serveur/edition-chronologie.mjs)
  ...CHRONOLOGIE.domaines,
  ...MOTS_CLES.domaines,
  // les blocs des panneaux de règles en tête des pages de l'équipement, /ressources/armes/… (serveur/edition-panneaux.mjs, migration 0056)
  ...domainesDesPanneaux({ refus, ErreurEdition, rangLibre }),
  // l'annonce de l'encart « Notre prochaine rencontre IRL » (sur l'accueil, migration 0068)
  annonce: ANNONCE,
};

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Rejeu du journal (restauration : serveur/base-vivante.mjs)
// ---------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Colonnes dérivées du journal : le corps et le résumé des pages typées (tout sauf le guide et le Codex, dont le corps est le texte modifié lui-même), que
 * l'édition tire des tables (ecrirePage). Le rejeu ne les compare pas et ne les écrit pas (edition-journal.mjs#rejouer) : rejouerLeJournal les refait depuis
 * les lignes rejouées. `page.donnees` n'existe plus (migration 0160) : le frontmatter d'une page se calcule des tables à l'export (lib/pages-db.mjs#donneesDesPages).
 */
export const colonneDerivee = (table, cle, colonne) => {
  if (table !== 'page') return false;
  const id = String(cle?.id ?? '');
  return (colonne === 'corps_md' || colonne === 'resume') && !id.startsWith('guide/') && !id.startsWith('lore/');
};

/**
 * Les lignes que des modifications rejouées ont touchées, chacune une fois : { table, cle, avant (telle que dans les règles avant le rejeu ; null si
 * le journal l'a insérée), inseree (telle qu'insérée par le journal, sinon null), apres (telle que maintenant ; null si supprimée) }. Les modifications
 * de page qui ne notent que des colonnes dérivées sont rendues à part (`pages` : ids).
 */
function lignesRejouees(db, modifications) {
  const parLigne = new Map();
  const pages = new Set();
  for (const m of modifications) {
    if (m.table === 'page' && m.operation === 'modifier' && Object.keys(m.apres).every((c) => colonneDerivee('page', m.cle, c))) {
      pages.add(m.cle.id);
      continue;
    }
    const k = `${m.table}\u0000${JSON.stringify(m.cle)}`;
    if (!parLigne.has(k)) parLigne.set(k, { table: m.table, cle: m.cle, premiere: m, anciennes: {}, supprimee: null });
    const e = parLigne.get(k);
    if (m.operation === 'modifier') for (const [c, v] of Object.entries(m.avant)) if (!(c in e.anciennes)) e.anciennes[c] = v;
    if (m.operation === 'supprimer') e.supprimee = m.avant;
  }
  const lignes = [...parLigne.values()].map((e) => {
    const apres = lireLigne(db, e.table, e.cle);
    const { operation, avant, apres: inseree } = e.premiere;
    let ancienne = null;
    if (operation === 'supprimer') ancienne = avant;
    else if (operation === 'modifier') ancienne = { ...(apres ?? e.supprimee), ...e.anciennes };
    return { table: e.table, cle: e.cle, avant: ancienne, inseree: operation === 'inserer' ? inseree : null, apres };
  });
  return { lignes, pages };
}

/**
 * Refait depuis les tables le corps (et le résumé) des pages typées que des modifications rejouées touchent, avec les rendus que l'édition applique à
 * chaque modification (lib/corps-*.mjs) : chaque page part du corps des règles (le rejeu n'en écrit aucun : colonneDerivee) et reçoit l'effet de toutes
 * les lignes rejouées, ce qui rattrape aussi les lots notés avant que l'édition ne suive le corps (défaut D4). Les pages sont écrites sans être notées au
 * journal (le même rejeu redonne le même corps : la base vivante reste d'accord). Rend { pages: ids écrits, illisibles: [{ page, raison }] }
 * (un corps de magie sans la forme de l'importeur est laissé tel quel).
 */
export function recalculerLesPages(db, modifications) {
  const { lignes, pages: marquees } = lignesRejouees(db, modifications);
  const executer = (sql, ...p) => db.prepare(sql).all(...p);
  const magies = new Map();
  const races = new Map();
  const classes = new Map();
  const dons = new Map();
  const metiers = new Set();
  const armes = []; // lignes des tables de la page des armes (lib/corps-armes.mjs)
  const armures = []; // lignes des tables des pages des armures et des boucliers (lib/corps-armures.mjs)
  const composants = []; // lignes des composants (lib/corps-composants.mjs)
  const potions = []; // lignes des potions, consommables de l'onglet Ceinture (lib/corps-potions.mjs)
  const titres = [];
  const ajouter = (carte, id, ligne) => {
    if (!id) return;
    if (!carte.has(id)) carte.set(id, []);
    if (ligne) carte.get(id).push(ligne);
  };
  const toutesLesRaces = () => db.prepare('SELECT id FROM race').all().map((r) => r.id);
  for (const l of lignes) {
    const ligne = l.apres ?? l.avant ?? l.inseree;
    if (['magie', 'sort'].includes(l.table) || (l.table === 'mode_hyper_effet' && ligne.version === 'onglet_magie')) {
      ajouter(magies, PAGE_DE_LA_LIGNE[l.table](ligne), l);
    }
    if (l.table === 'classe') ajouter(classes, ligne.id, l);
    if (l.table === 'specialite' || l.table === 'classe_annexe_entree') ajouter(classes, ligne.classe_id, l);
    if (l.table === 'capacite') {
      ajouter(classes, ligne.classe_id, null); // bannières des spécialités (spécialités qui ont des dons)
      dons.set(ligne.id, l);
    }
    if (l.table === 'metier') metiers.add(ligne.id);
    if (TABLES_DE_LA_PAGE_DES_ARMES.includes(l.table) && (l.table !== 'ressource' || (l.avant && l.apres && l.avant.genre === 'materiau' && l.avant.nom !== l.apres.nom))) armes.push(l);
    // un ingrédient : son type et son affinité écrits se rendent de ses colonnes typées, avant comme après (migration 0176)
    if (l.table === 'ingredient_alchimie') composants.push({ ...l, avant: ingredientAvecSesEcritures(db, l.avant), inseree: ingredientAvecSesEcritures(db, l.inseree), apres: ingredientAvecSesEcritures(db, l.apres) });
    else if (TABLES_DES_COMPOSANTS.includes(l.table)) composants.push(l);
    if (TABLES_DES_POTIONS.includes(l.table) && estUnePotion(l.table, ligne)) potions.push(l);
    if (TABLES_DES_PAGES_DES_ARMURES.includes(l.table) && pageDesArmuresDeLaLigne(l.table, ligne)) armures.push(l);
    if (l.table === 'creature_effet' && l.avant && l.apres && l.avant.libelle !== l.apres.libelle) titres.push(l);
    const anciennes = l.avant ?? l.inseree;
    const colonnes = anciennes && l.apres ? Object.keys(l.apres).filter((c) => (anciennes[c] ?? null) !== (l.apres[c] ?? null)) : null;
    const race = raceConcernee(l.table, ligne, colonnes);
    if (race === '*') for (const id of toutesLesRaces()) ajouter(races, id, null);
    else ajouter(races, race, l);
  }
  for (const id of marquees) {
    const type = id.slice(0, id.indexOf('/'));
    if (type === 'races') ajouter(races, id, null);
    else if (type === 'classes') ajouter(classes, id, null);
    else if (type === 'capacites' && !dons.has(id)) dons.set(id, null);
    else if (type === 'metiers') metiers.add(id);
  }

  const ecrites = [];
  const illisibles = [];
  const ecrire = (page, changes) => {
    const cols = Object.keys(changes).filter((c) => (changes[c] ?? null) !== (page[c] ?? null));
    if (!cols.length) return;
    db.prepare(`UPDATE page SET ${cols.map((c) => `"${c}" = ?`).join(', ')} WHERE id = ?`).run(...cols.map((c) => changes[c] ?? null), page.id);
    ecrites.push(page.id);
  };
  const pageDe = (id) => lireLigne(db, 'page', { id });

  const ORDRE_DES_TABLES = ['magie', 'mode_hyper_effet', 'sort'];
  for (const [id, ls] of magies) {
    const page = pageDe(id);
    if (!page) continue;
    let corps = page.corps_md;
    let resume = page.resume;
    try {
      for (const l of [...ls].filter((x) => x.apres).sort((a, b) => ORDRE_DES_TABLES.indexOf(a.table) - ORDRE_DES_TABLES.indexOf(b.table))) {
        const avant = l.avant ?? l.inseree;
        corps = corpsDeMagieApres(corps, l.table, avant, l.apres);
        if (l.table === 'magie') resume = resumeDeMagieApres(resume, avant, l.apres);
      }
    } catch (e) {
      if (!(e instanceof ErreurCorpsMagie)) throw e;
      illisibles.push({ page: id, raison: e.message });
      continue;
    }
    ecrire(page, { corps_md: corps, resume });
  }
  for (const l of titres) {
    const page = pageDe(l.apres.creature_id);
    if (page) ecrire(page, { corps_md: corpsAvecTitreRenomme(page.corps_md, l.avant.libelle, l.apres.libelle) });
  }
  for (const [id, ls] of races) {
    const page = pageDe(id);
    if (!page || !lireLigne(db, 'race', { id })) continue;
    const etat = etatDeRace(executer, id);
    const etatAvant = ls.reduce((e, l) => etatAvecLigne(e, l.table, l.avant, l.apres ?? l.inseree), etat);
    const changes = { corps_md: corpsDeRace(page.corps_md, etat, etatAvant) };
    const race = ls.find((l) => l.table === 'race' && l.apres);
    if (race && (page.resume ?? null) === ((race.avant ?? race.inseree)?.presentation ?? null)) changes.resume = race.apres.presentation;
    ecrire(page, changes);
  }
  for (const [id, ls] of classes) {
    const classe = lireLigne(db, 'classe', { id });
    const page = classe && pageDe(id);
    if (!page) continue;
    const corps = corpsDeClasse(lignesDeClasse(db, classe), { choseASavoirSansTexte: choseASavoirSansTexte(page.corps_md) });
    const ligne = ls.find((l) => l.table === 'classe');
    const avant = ligne?.avant ?? ligne?.inseree ?? classe;
    const derive = (page.resume ?? null) === resumeDeClasse(avant);
    ecrire(page, { corps_md: corps, ...(derive ? { resume: resumeDeClasse(classe) } : {}) });
  }
  for (const [id, l] of dons) {
    const don = lireLigne(db, 'capacite', { id });
    const page = don && pageDe(id);
    if (!page) continue;
    const derive = (page.resume ?? null) === resumeDeDon(l?.avant ?? l?.inseree ?? don);
    ecrire(page, { corps_md: corpsDeDon(don), ...(derive ? { resume: resumeDeDon(don) } : {}) });
  }
  for (const id of metiers) {
    const metier = lireLigne(db, 'metier', { id });
    const page = metier && pageDe(id);
    if (page) ecrire(page, pageDuMetier(page.corps_md, null, metier));
  }
  // la page des armes : la ligne Markdown de chaque arme, matériau ou amélioration rejoués (et la liste des armes de départ, la ligne TOTAL) ; un
  // matériau renommé l'est aussi dans les tableaux des pages des armures et des boucliers (même ressource)
  const pageDesArmes = armes.length ? pageDe(PAGE_DES_ARMES) : null;
  if (pageDesArmes) {
    let corps = pageDesArmes.corps_md;
    try {
      const contexteArmes = contexteDuCorpsDesArmes(db);
      const rang = (t) => TABLES_DE_LA_PAGE_DES_ARMES.indexOf(t);
      // une famille créée (sa section, à la fin du corps) avant une famille renommée (qui refait la liste des armes de départ, laquelle cite les sections
      // de toutes les familles qui en ont : décision R159)
      const creee = (l) => (l.inseree && !l.avant ? 0 : 1);
      for (const l of [...armes].sort((a, b) => rang(a.table) - rang(b.table) || (a.table === 'arme_famille' ? creee(a) - creee(b) : 0))) {
        // une arme créée par le journal n'est pas dans le corps des règles : elle s'y ajoute (avant = null) ; créée puis supprimée : rien à faire
        const avant = l.inseree && !l.avant ? null : l.avant;
        if (avant || l.apres) corps = corpsDesArmesApres(corps, l.table, avant, l.apres, contexteArmes);
      }
      ecrire(pageDesArmes, { corps_md: corps });
    } catch (e) {
      if (!(e instanceof ErreurCorpsArmes)) throw e;
      illisibles.push({ page: PAGE_DES_ARMES, raison: e.message });
    }
  }
  const renommes = armes.filter((l) => l.table === 'ressource');
  for (const id of renommes.length ? PAGES_DES_MATERIAUX : []) {
    const page = pageDe(id);
    if (page) ecrire(page, { corps_md: renommes.reduce((c, l) => corpsAvecMateriauRenomme(c, l.avant.nom, l.apres.nom), page.corps_md) });
  }
  // les pages des armures et des boucliers : la ligne Markdown de chaque armure, pièce, forme, bouclier, poids ou amélioration rejoués, et la ligne TOTAL
  // (ni création ni suppression : une ligne a sa ligne d'avant ; modifiée puis remise : rien ne change)
  if (armures.length) {
    const rang = (t) => TABLES_DES_PAGES_DES_ARMURES.indexOf(t);
    const corpsDe = new Map();
    const enErreur = new Set();
    for (const l of [...armures].sort((a, b) => rang(a.table) - rang(b.table))) {
      if (!l.avant || !l.apres) continue;
      const id = pageDesArmuresDeLaLigne(l.table, l.apres);
      if (enErreur.has(id)) continue;
      if (!corpsDe.has(id)) {
        const page = pageDe(id);
        if (!page) continue;
        corpsDe.set(id, page.corps_md);
      }
      try {
        corpsDe.set(id, corpsDesArmuresApres(corpsDe.get(id), l.table, l.avant, l.apres, l.table === 'amelioration_equipement' ? niveauxDeLaCible(db, l.apres.cible) : null));
      } catch (e) {
        if (!(e instanceof ErreurCorpsArmures)) throw e;
        enErreur.add(id);
        illisibles.push({ page: id, raison: e.message });
      }
    }
    for (const [id, corps] of corpsDe) if (!enErreur.has(id)) ecrire(pageDe(id), { corps_md: corps });
  }
  // les composants (page « Composants ») : leurs lignes dans les pages qui les écrivent (équipement, armures, boucliers, bâtons, accessoires, ingrédients)
  if (composants.length) {
    const contexteComposants = contexteDuCorpsDesComposants(db);
    const rang = (t) => TABLES_DES_COMPOSANTS.indexOf(t);
    const corpsDe = new Map();
    const enErreur = new Set();
    for (const l of [...composants].sort((a, b) => rang(a.table) - rang(b.table))) {
      const avant = l.inseree && !l.avant ? null : l.avant;
      if (!avant && !l.apres) continue; // créé puis supprimé
      for (const id of pagesDuComposant(l.table, l.apres ?? avant)) {
        if (enErreur.has(id)) continue;
        const page = corpsDe.has(id) ? null : pageDe(id);
        if (!corpsDe.has(id)) {
          if (!page) continue;
          corpsDe.set(id, page.corps_md);
        }
        try {
          corpsDe.set(id, corpsDuComposantApres(id, corpsDe.get(id), l.table, avant, l.apres, contexteComposants));
        } catch (e) {
          if (!(e instanceof ErreurCorpsComposants)) throw e;
          enErreur.add(id);
          illisibles.push({ page: id, raison: e.message });
        }
      }
    }
    for (const [id, corps] of corpsDe) if (!enErreur.has(id)) ecrire(pageDe(id), { corps_md: corps });
  }
  // les consommables de l'onglet Ceinture : le tableau de chaque potion dans la page qui l'écrit (nom et prix d'abord : le nom désigne le tableau,
  // puis niveau et effet) ; ni création ni suppression de potion depuis le site
  if (potions.length) {
    const contextePotions = contexteDuCorpsDesPotions(db);
    const rang = (t) => TABLES_DES_POTIONS.indexOf(t);
    const corpsDe = new Map();
    const enErreur = new Set();
    for (const l of [...potions].sort((a, b) => rang(a.table) - rang(b.table))) {
      if (!l.avant || !l.apres) continue;
      const id = pageDeLaPotion(l.table, l.apres, contextePotions);
      if (!id || enErreur.has(id)) continue;
      if (!corpsDe.has(id)) {
        const page = pageDe(id);
        if (!page) continue;
        corpsDe.set(id, page.corps_md);
      }
      try {
        corpsDe.set(id, corpsDeLaPotionApres(corpsDe.get(id), l.table, l.avant, l.apres, contextePotions));
      } catch (e) {
        if (!(e instanceof ErreurCorpsPotions)) throw e;
        enErreur.add(id);
        illisibles.push({ page: id, raison: e.message });
      }
    }
    for (const [id, corps] of corpsDe) if (!enErreur.has(id)) ecrire(pageDe(id), { corps_md: corps });
  }
  return { pages: [...new Set(ecrites)], illisibles };
}

/**
 * L'adaptateur du rejeu (edition-journal.mjs#rejouer : `adapter`) : les formes d'avant les migrations 0043 (mots-clés), 0044 (capacités de monstre
 * communes), 0056 (glossaire), 0063 (coût secondaire des sorts) et 0103 (l'état « Gel », décision R205 : ancienneEcritureDuGel), et d'avant la saisie de l'AP et de l'AM et des cases d'une amélioration de bouclier
 * (demande du propriétaire du 2026-10-17 : serveur/edition-armures.mjs#ancienneEcritureDesArmures), lues dans la forme des règles de `db`. Le même pour
 */
export function adaptateurDuJournal(db) {
  const motsCles = ancienneEcritureDesMotsCles(db);
  // avant le glossaire : une étiquette vers `cr` (absent des règles) y serait sautée au lieu d'être reciblée
  const fusions = ancienneEcritureDesFusions(db);
  // les liens d'un lot d'avant la 0098, devenus les balises que la migration a écrites (après la fusion : la 0098 ne crée ni ne recible `cr`)
  const liens = ancienneEcritureDesLiens(db);
  const glossaire = ancienneEcritureDuGlossaire(db);
  const hybride = raceHybrideVerrouillee(db);
  const capacites = ancienneEcritureDesCapacites(db);
  const resistances = ancienneEcritureDesResistances();
  // la clé de cible d'une défense rangée sur son état ou son type de dégâts (décision R406, migration 0173)
  const clesDeCible = ancienneCleDeCibleDeDefense();
  // l'état « Gelé » des textes de règles, devenu « Gel » (décision R205 (3), migration 0103)
  const gel = ancienneEcritureDuGel(db);
  const armures = ancienneEcritureDesArmures(db);
  // une colonne calculée d'après les matériaux écrite directement (décision R207 (1)) : en conflit, choix 2 seul
  const calculees = ecrituresDesValeursCalculees(db);
  const couts = ancienneEcritureDuCout();
  const figees = ecrituresFigees(db);
  const ancres = ecrituresQuiRompentLesAncres(db);
  const sansCran = armesSansCranPropre(db);
  // en dernier pour les mots-clés : un lot d'avant la migration 0113 (ids texte, libelle_cle, abréviation), lu dans la forme d'aujourd'hui
  const ids = ancienneEcritureDesIds(db);
  // après les ids (qui lisent encore `libelle`) : un lot d'avant la migration 0136, dont le mot-clé portait son nom, son adresse, sa définition, sa couleur
  // et son icône, lu sur l'élément du mot-clé (sa page, son sort, son repère)
  const colonnes = ancienneEcritureDesColonnesDuMotCle(db);
  // après les colonnes (le mot-clé d'un lot ancien a déjà son repère) : un lot d'avant la migration 0137, dont le mot-clé avait ses catégories et ses synonymes
  // dans des tables à part, lu dans la forme d'aujourd'hui (son type en colonne, ses synonymes sur son élément)
  const typeEtSynonymes = ancienneEcritureDuTypeEtDesSynonymes(db);
  // la 0144 : la table magie_role et quatre colonnes jamais renseignées retirées ; une écriture qui les nomme est lue sans elles, ou sautée
  const menage = ancienneEcritureDuMenage0144(db);
  const reste = (m) => sansCran(ancres(figees(couts(calculees(armures(gel(clesDeCible(resistances(capacites(typeEtSynonymes(colonnes(ids(hybride(glossaire(liens(fusions(motsCles(m))))))))))))))))));
  // une écriture que le ménage scinde (`suite` : ethnie.descriptif mêlé à d'autres colonnes, lib/lignes-d-avant-0166.mjs) : la tête et chaque suite passent par la chaîne
  const eclate = (m) => {
    const { suite, ...tete } = menage(m);
    return [tete, ...(suite ?? [])].map((x, i) => (i ? { ...reste(x), suite: true } : reste(x)));
  };
  const adapte = (m) => eclate(m)[0];
  adapte.eclate = eclate; // le rejeu lit toutes les écritures rendues (une seule, sauf scission) ; un appelant qui n'en veut qu'une lit la tête
  return adapte;
}

/**
 * Les textes de règles où la migration 0103 a écrit l'état « Gel » à la place de « Gelé » (décision R205 (3), registre
 * data/migrations/0103-r205-etat-gel.json) : table → colonnes ; et les pages dont le corps a suivi (le Mage Bleu, rendu de ses tables). monstre_defense,
 * qui dérive des rubriques, a sa cible et sa clé (cible_cle) refaites.
 */
export const TEXTES_DU_GEL = Object.freeze({
  magie_resistance: ['cible_brut'], monstre_rubrique: ['texte'], accessoire_effet: ['libelle'], maladie: ['effets'],
  monstre_capacite_commune: ['description'], classe_annexe_entree: ['effet'], page: ['corps_md'],
});
export const PAGES_DU_GEL = Object.freeze(['classes/mage-bleu']);
/** L'état écrit « Gelé » (mot entier : ni « Gelée », ni « Gelés »), ou « gelé N » avec un stade : les motifs de la migration 0103. */
const ETAT_GELE = /(?<!\p{L})Gelé(?!\p{L})|(?<!\p{L})gelé(?= \d)/u;
/** Un texte réécrit comme la migration 0103 : « Gelé » → « Gel », « gelé N » / « Gelé N » → « gel N » / « Gel N ». */
export const ecritureDuGel = (t) => t.replace(/(?<!\p{L})([Gg])elé(?= \d)/gu, '$1el').replace(/(?<!\p{L})Gelé(?!\p{L})/gu, 'Gel');

/**
 * Un lot du journal noté avant la migration 0103 (décision R205 (3) : « Il faut écrire "Gel" ») lu comme la migration a réécrit les règles (adaptateur
 * de edition-journal.mjs#rejouer, modèle : serveur/edition-bestiaire.mjs#ancienneEcritureDesResistances) : sans lui, son `avant` qui écrit encore
 * « Gelé » ne serait plus celui des règles et le lot tomberait en conflit. Un lot est d'avant la 0103 quand une de ses modifications a un `avant` qui
 * écrit l'état « Gelé » dans un texte de TEXTES_DU_GEL (ou une cible `gele` de monstre_defense) **là où la ligne attendue ne l'écrit pas** : la ligne
 * telle que les lots précédents du journal, adaptés, l'ont laissée, ou à défaut celle de `db` (les règles au début d'une passe du rejeu ; la ligne en
 * place pour l'examen d'un lot). Un `avant` qui écrit « Gelé » parce qu'un lot noté après la 0103 l'a retapé (le site de dev l'écrit, puis un autre lot
 * modifie de nouveau la ligne) est la ligne attendue : ce lot n'est pas d'avant la 0103 et reste tel quel (sinon son `avant` réécrit en « Gel » ne
 * serait plus la ligne, et il tomberait en conflit). Un lot d'avant la 0103 a chacune de ses modifications sur ces textes réécrite, `avant` comme
 * `apres` (un texte qu'il garde ou qu'il crée prend « Gel », comme les règles ; les lignes de monstre_defense qu'il refait suivent leur rubrique : cible
 * « Gel », clé `gel`). Un emploi adjectival (« sol gelé ») et les autres pages ne sont jamais touchés. Le lot de chaque modification est lu une fois
 * dans `modification` de `db`, avant qu'aucune de ses modifications ne compte dans les lignes attendues ; les modifications passent dans l'ordre du
 * rejeu (une fabrique par passe : edition-journal.mjs#rejouer, `adapter`).
 */
export function ancienneEcritureDuGel(db) {
  const colonnesDe = (table, cle) => {
    if (table === 'monstre_defense') return ['cible'];
    if (table === 'page' && !PAGES_DU_GEL.includes(cle?.id)) return [];
    return TEXTES_DU_GEL[table] ?? [];
  };
  const tables = ['monstre_defense', ...Object.keys(TEXTES_DU_GEL)];
  // la ligne attendue avant le lot suivant (table, clé → ligne ; null : supprimée), d'après les modifications déjà passées, telles qu'adaptées
  const attendues = new Map();
  const cleDeLaLigne = (table, cle) => `${table}\u0000${JSON.stringify(Object.entries(cle ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))}`;
  const ligneAttendue = (table, cle) => {
    const k = cleDeLaLigne(table, cle);
    if (attendues.has(k)) return attendues.get(k);
    try {
      return cle && typeof cle === 'object' ? lireLigne(db, table, cle) : null;
    } catch {
      return null; // une clé illisible : le rejeu dira le conflit
    }
  };
  const ecritAvant0103 = (table, cle, avant) => {
    if (!avant || typeof avant !== 'object') return false;
    const attendue = ligneAttendue(table, cle);
    if (table === 'monstre_defense' && avant.cible_cle === 'gele') return attendue?.cible_cle !== 'gele';
    return colonnesDe(table, cle).some((c) => typeof avant[c] === 'string' && ETAT_GELE.test(avant[c]) && avant[c] !== (attendue?.[c] ?? null));
  };
  const parLot = new Map(); // lot → noté avant la 0103 ?
  const lotAvant0103 = (lot) => {
    if (!parLot.has(lot)) {
      const lignes = tableExiste(db, 'modification')
        ? db.prepare(`SELECT table_nom, cle, avant FROM modification WHERE lot_id = ? AND table_nom IN (${tables.map(() => '?').join(', ')}) ORDER BY rang`)
          .all(lot, ...tables)
        : [];
      // la première modification du lot sur chaque ligne : les suivantes partent de ce que le lot a lui-même écrit
      const vues = new Set();
      parLot.set(lot, lignes.some((l) => {
        const cle = jsonOuNull(l.cle);
        const k = cleDeLaLigne(l.table_nom, cle);
        if (vues.has(k)) return false;
        vues.add(k);
        return ecritAvant0103(l.table_nom, cle, jsonOuNull(l.avant));
      }));
    }
    return parLot.get(lot);
  };
  const reecrire = (table, cle, ligne) => {
    if (!ligne || typeof ligne !== 'object') return null;
    const sortie = { ...ligne };
    for (const c of colonnesDe(table, cle)) if (typeof sortie[c] === 'string') sortie[c] = ecritureDuGel(sortie[c]);
    if (table === 'monstre_defense' && sortie.cible_cle === 'gele') sortie.cible_cle = 'gel';
    return Object.keys(sortie).some((c) => sortie[c] !== ligne[c]) ? sortie : null;
  };
  // la ligne que la modification (adaptée) laisse : la suivante sur la même ligne part d'elle
  const noter = (m, cle) => {
    const k = cleDeLaLigne(m.table_nom, cle);
    if (m.operation === 'supprimer') {
      attendues.set(k, null);
      return;
    }
    const apres = jsonOuNull(m.apres);
    if (!apres || typeof apres !== 'object') return;
    attendues.set(k, { ...(m.operation === 'inserer' ? {} : ligneAttendue(m.table_nom, cle) ?? {}), ...apres });
  };
  return (m) => {
    if (!tables.includes(m.table_nom)) return m;
    const cle = jsonOuNull(m.cle);
    // le lot se juge avant que ses propres modifications ne comptent dans les lignes attendues
    const avant0103 = lotAvant0103(m.lot_id);
    let sortie = m;
    if (!m.conflit && avant0103) {
      const adapte = { ...m };
      let change = false;
      for (const champ of ['avant', 'apres']) {
        const lu = jsonOuNull(m[champ]);
        const reecrit = reecrire(m.table_nom, cle, lu);
        if (!reecrit) continue;
        adapte[champ] = JSON.stringify(reecrit);
        change = true;
      }
      if (change) sortie = adapte;
    }
    noter(sortie, cle);
    return sortie;
  };
}

/** La correspondance de la migration 0113 (undefined : pas encore lue ; null : référence absente), et son plancher (0 sans référence). */
let correspondanceDeLa0113;
let plancherDes0113 = 0;

/**
 * Un fichier de référence (lib/references-des-migrations.mjs#REFERENCES, chemin relatif à la racine du dépôt), lu : dans le service livré, il est joint
 * dans _serveur/ (serveur/livraison.mjs#FICHIERS_JOINTS) ; dans le dépôt, sous data/references/ à la racine. null s'il est absent.
 */
function lireUneReference(chemin) {
  const fichier = [new URL(`../${chemin}`, import.meta.url), new URL(`../../${chemin}`, import.meta.url)].find((u) => existsSync(u));
  return fichier ? JSON.parse(readFileSync(fichier, 'utf8')) : null;
}

/**
 * La correspondance figée de la migration 0113 (référence data/references/ids-des-mots-cles-0113.json, tirée du registre de la migration :
 * lib/references-des-migrations.mjs) : Map(ancien id texte → id entier), lue une fois ; null si la référence est absente. Le rejeu d'un lot d'avant la
 * 0113 y traduit ses mots-clés (ancienneEcritureDesIds) ; un mot-clé créé ne reprend jamais un de ces ids (plancherDesIdsDeMotsCles : `plancher`).
 */
export function registreDes0113() {
  if (correspondanceDeLa0113 !== undefined) return correspondanceDeLa0113;
  const reference = lireUneReference(REFERENCES.idsDesMotsCles);
  correspondanceDeLa0113 = reference ? new Map(reference.ids) : null;
  plancherDes0113 = reference?.plancher ?? 0;
  return correspondanceDeLa0113;
}

/** La table de conversion des liens de la migration 0098 (undefined : pas encore lue ; null : registre absent). */
let tableDeLa0098;

/** La clé d'un texte de la base dans les remplacements de texte de la 0098 : table, clé, colonne. */
const cleDuTexte = (table, cle, colonne) => `${table}\u0000${JSON.stringify(cle)}\u0000${colonne}`;

/**
 * La table de conversion des liens de la migration 0098 d'après son registre ({ motsCles, remplacements }) : celle de
 * lib/liens-en-mots-cles.mjs#tableDeConversion, et `textes` (Map cleDuTexte → [{ lien, balise }]) : les remplacements d'un texte simple que la migration
 * a balisé sans qu'il soit un lien (l'artisanat de l'Alchimiste et de l'Apothicaire, dont le lien du maillage n'était que dans le corps de la page :
 * « alchimie primitive » → « {{alchimie-primitive|alchimie primitive}} »).
 */
export function tableDuRegistreDesLiens(registre) {
  const table = tableDeConversion(registre?.motsCles ?? []);
  const textes = new Map();
  for (const r of registre?.remplacements ?? []) {
    if (liensDuTexte(r.lien, { markdown: true }).length) continue;
    const cle = cleDuTexte(r.table, r.cle, r.colonne);
    (textes.get(cle) ?? textes.set(cle, []).get(cle)).push({ lien: r.lien, balise: r.balise });
  }
  return { ...table, textes };
}

/**
 * La table de conversion des liens de la migration 0098 (tableDuRegistreDesLiens de la référence data/references/liens-en-mots-cles-0098.json, tirée du
 * registre de la migration : lib/references-des-migrations.mjs ; mêmes `motsCles`, et ses seuls `remplacements` d'un texte simple), lue une fois
 * (lireUneReference). null si la référence est absente.
 */
export function tableDesLiensDeLa0098() {
  if (tableDeLa0098 !== undefined) return tableDeLa0098;
  const reference = lireUneReference(REFERENCES.liens);
  tableDeLa0098 = reference ? tableDuRegistreDesLiens(reference) : null;
  return tableDeLa0098;
}

/**
 * Un lot noté avant la migration 0098 (les liens devenus des balises : lib/liens-en-mots-cles.mjs), lu comme la migration a réécrit les règles
 * (adaptateur de edition-journal.mjs#rejouer, modèle : ancienneEcritureDesFusions), quand les règles ont `mot_cle.url` : dans `avant` comme dans
 * `apres`, chaque lien `[[…]]` ou `[texte](/…)` d'un texte que la migration a converti (les colonnes de lib/mots-cles-db.mjs#textesDeLaBase, hors code
 * dans un texte mis en forme) devient la balise que la migration a écrite (convertirLesLiens avec la table de son registre, la forme de la colonne :
 * lib/edition-modele.mjs#typeDeTexte) — sinon le lot écrirait un lien que db:check refuse, ou verrait un faux conflit sur un texte que la migration a
 * converti. Une page d'exemple (que la migration n'a pas touchée) et un lien que la table ne connaît pas (« /#lien-discord ») restent tels quels. Après
 * la 0098, le service n'écrit plus de lien (texteSansLiens) : seul un lot d'avant en porte. Un texte simple que la migration a balisé sur une ligne
 * donnée (`table.textes` : l'artisanat de l'Alchimiste et de l'Apothicaire) l'est de même, s'il n'a pas déjà sa balise. `table` : la table de
 * conversion (tableDesLiensDeLa0098 ; null : rien n'est adapté).
 * Un mot-clé du registre supprimé depuis (décision R211 : il se supprime dès que rien ne le mentionne, « Les rendre supprimables ») : le lien qui y
 * menait devient son texte affiché (texte simple), et le texte simple de `table.textes` n'est pas balisé ; aucune balise n'est écrite vers lui.
 */
export function ancienneEcritureDesLiens(db, table = tableDesLiensDeLa0098()) {
  // les règles ont les adresses des mots-clés : leur colonne (migration 0098), ou leur élément (migration 0136, qui retire la colonne)
  const surLElement = nomSurLElement(db);
  if (!table || !tableExiste(db, 'mot_cle') || !(surLElement || structure(db, 'mot_cle').colonnes.includes('url'))) return (m) => m;
  const absent = (id) => !motCleAncien(db, id);
  /** Les liens d'un texte qui mènent à un mot-clé du registre supprimé depuis : leur texte affiché à la place (ceux que la migration aurait balisés). */
  const sansLesLiensAbsents = (texte, markdown) => {
    let sortie = '';
    let fin = 0;
    for (const lien of liensDuTexte(texte, { markdown })) {
      const m = motCleDuLien(table, lien);
      if (!m || !absent(m.id) || !baliseDuLien(lien, m, { markdown })) continue;
      sortie += texte.slice(fin, lien.debut) + lien.texte;
      fin = lien.fin;
    }
    return fin === 0 ? texte : sortie + texte.slice(fin);
  };
  const colonnes = new Map();
  for (const t of textesDeLaBase(db)) (colonnes.get(t.table) ?? colonnes.set(t.table, new Map()).get(t.table)).set(t.colonne, t.markdown);
  // la définition d'un mot-clé notée sur lui (avant la migration 0136, un texte simple) : convertie comme celle de son élément, avant d'y être portée
  if (surLElement && !colonnes.has('mot_cle')) colonnes.set('mot_cle', new Map([['description', false]]));
  const exemples = tableExiste(db, 'page') ? new Set(db.prepare("SELECT id FROM page WHERE statut = 'example'").all().map((p) => p.id)) : new Set();
  const avecUnLien = (x) => typeof x === 'string' && (x.includes('[[') || x.includes(']('));
  const balisesDuTexte = table.textes ?? new Map();
  const tablesBalisees = new Set([...balisesDuTexte.keys()].map((k) => k.slice(0, k.indexOf('\u0000'))));
  return (m) => {
    const textes = colonnes.get(m.table_nom);
    if (!textes || !(avecUnLien(m.avant) || avecUnLien(m.apres) || tablesBalisees.has(m.table_nom))) return m;
    const cle = jsonOuNull(m.cle);
    if (m.table_nom === 'page') {
      const id = jsonOuNull(m.cle)?.id;
      if (exemples.has(id) || [jsonOuNull(m.avant), jsonOuNull(m.apres)].some((l) => l?.statut === 'example')) return m;
    }
    const adapte = { ...m };
    for (const champ of ['avant', 'apres']) {
      const lu = jsonOuNull(m[champ]);
      if (!lu || typeof lu !== 'object') continue;
      const sortie = { ...lu };
      let change = false;
      for (const [c, v] of Object.entries(lu)) {
        if (typeof v !== 'string' || !textes.has(c)) continue;
        let texte = avecUnLien(v) ? convertirLesLiens(sansLesLiensAbsents(v, textes.get(c)), table, { markdown: textes.get(c) }).texte : v;
        for (const { lien, balise } of balisesDuTexte.get(cleDuTexte(m.table_nom, cle, c)) ?? []) {
          if (lireBalises(balise).some((b) => absent(b.ref))) continue;
          if (!texte.includes(balise) && texte.includes(lien)) texte = texte.replace(lien, balise);
        }
        if (texte === v) continue;
        sortie[c] = texte;
        change = true;
      }
      if (change) adapte[champ] = JSON.stringify(sortie);
    }
    return adapte;
  };
}

/**
 * Un lot du journal noté avant la garde des ancres figées (modifier, ancresRompuesParLesValeurs) qui retire, renomme ou double une ancre que les règles
 * ont (adaptateur de edition-journal.mjs#rejouer, comme ecrituresFigees) : une forme ancienne sans équivalent (`conflit`, avec la raison qui nomme
 * l'ancre) — son lot entier est en conflit au rejeu. Le texte comparé est celui des règles (la ligne telle qu’avant le rejeu du journal, comme ecrituresFigees), pas l’`avant` du lot : une
 * ancre que les règles ont reçue depuis (migration 0100) compte. Une valeur déjà dans les règles passe.
 */
export function ecrituresQuiRompentLesAncres(db) {
  return (m) => {
    if (m.operation !== 'modifier' || m.conflit || m.sansEffet || !tableExiste(db, m.table_nom)) return m;
    const apres = jsonOuNull(m.apres) ?? {};
    if (!Object.keys(apres).some((c) => typeDeTexte(m.table_nom, c) === 'markdown')) return m;
    const cle = JSON.parse(m.cle);
    const ligne = lireLigne(db, m.table_nom, cle);
    const raison = ligne ? ancresRompuesParLesValeurs(m.table_nom, cle, ligne, apres) : null;
    return raison ? { ...m, conflit: raison } : m;
  };
}

/**
 * Décision R194 au rejeu (adaptateur de edition-journal.mjs#rejouer, comme ecrituresFigees) : un lot qui donnerait à une arme moins de 1 cran propre
 * (son effet, ou ses colonnes `solidite_fixee` et `solidite_delta`, sur la ligne telle que les règles l'ont) est une forme sans équivalent (`conflit`,
 * avec la raison de lib/arme-champs.mjs#refusDesCransPropres) : son lot entier est en conflit au rejeu. Le service le refuse depuis (serveur/edition-armes.mjs) ; une arme sans effet (de monstre) garde la base, toujours admise.
 */
export function armesSansCranPropre(db) {
  const base = tableExiste(db, 'regle_constante') ? db.prepare("SELECT valeur FROM regle_constante WHERE id = 'arme.solidite_base'").get()?.valeur : undefined;
  return (m) => {
    if (m.table_nom !== 'arme' || !['modifier', 'inserer'].includes(m.operation) || m.conflit || m.sansEffet || base === undefined || base === null) return m;
    const apres = jsonOuNull(m.apres) ?? {};
    if (!['effet', 'solidite_fixee', 'solidite_delta'].some((c) => c in apres)) return m;
    const arme = { ...(m.operation === 'modifier' ? lireLigne(db, 'arme', JSON.parse(m.cle)) ?? {} : {}), ...apres };
    if ('effet' in apres) {
      const e = analyserEffetDArme(apres.effet);
      Object.assign(arme, { solidite_fixee: e.solidite_fixee, solidite_delta: e.solidite_delta });
    }
    const raison = refusDesCransPropres(arme, base);
    return raison ? { ...m, conflit: raison } : m;
  };
}

/**
 * Les colonnes que le site de dev a modifiées un temps, puis qu'un choix du propriétaire a figées (sorties de TABLES, lib/edition-modele.mjs) : table →
 * { colonne → la raison dite au rejeu }. Le service les refuse depuis ; un lot noté avant passe par ecrituresFigees.
 */
export const COLONNES_FIGEES = Object.freeze({
  monnaie: Object.freeze({ nom: 'le nom d’une monnaie ne se modifie plus sur le site de dev (réponse du propriétaire : « Figer les noms », R193)' }),
});

/**
 * Un lot noté avant qu'une colonne de COLONNES_FIGEES ne soit figée (adaptateur de edition-journal.mjs#rejouer) : une modification qui y écrit une
 * valeur que les règles n'ont pas est une forme ancienne sans équivalent (`conflit`, avec la raison) — son lot entier est en conflit au rejeu (service,
 * et les autres modifications du lot
 * repartent telles quelles. Ni appliquée (la colonne ne se modifie plus) ni ignorée sans trace (le site de dev l'avait faite) : la même conduite qu'une
 * écriture sur un mot-clé que les règles ont fusionné (ancienneEcritureDesFusions). Une valeur déjà dans les règles passe (« intégrée »). L'insertion
 * d'une ligne neuve (une monnaie créée, son nom donné à la création) n'est pas visée.
 */
export function ecrituresFigees(db) {
  return (m) => {
    const figees = COLONNES_FIGEES[m.table_nom];
    if (!figees || m.operation !== 'modifier' || m.conflit || m.sansEffet || !tableExiste(db, m.table_nom)) return m;
    const apres = jsonOuNull(m.apres) ?? {};
    const ligne = lireLigne(db, m.table_nom, JSON.parse(m.cle));
    const ecrites = Object.keys(apres).filter((c) => Object.hasOwn(figees, c) && !(ligne && ligne[c] === apres[c]));
    return ecrites.length ? { ...m, conflit: ecrites.map((c) => figees[c]).join(' ; ') } : m;
  };
}

/**
 * Les mots-clés qu'une migration a fondus dans un autre, comme une fusion du site (lib/mots-cles-balises.mjs#reciblerLeMotCle) : `source` quitte le
 * vocabulaire, ses balises et ses étiquettes citent `cible` ; `texte` : ce qu'une balise sans texte de la source montrait (son libellé), écrit dans la
 * balise reciblée. Migration 0090 (décision R183 (3), « Fusionner dans Corruption ») : « CR » dans « Corruption ».
 */
export const FUSIONS_DE_MIGRATION = Object.freeze([
  Object.freeze({ source: 'cr', cible: 'corruption', texte: 'CR', migration: '0090' }),
  // migration 0115 (décision R233 (5), « Les fusionner ») : « Action bonus » (id 6 à la 0113) et « Action rapide » (7) dans « Instant Cast » (163), dont ils
  // sont devenus les synonymes ; nommés par leur ancien id texte, comme un lot d'avant la 0113 les écrit
  Object.freeze({ source: 'action-bonus', cible: 'instant-cast', texte: 'Action bonus', migration: '0115' }),
  Object.freeze({ source: 'action-rapide', cible: 'instant-cast', texte: 'Action rapide', migration: '0115' }),
  // migration 0122 (demande du propriétaire du 2026-11-13, « Le fondre dans l'autre ») : « La montée de niveau » (id 172), dont la page est retirée,
  // dans « Fiche de personnage : Expérience/Niveau global » (138), qui mène à la page gardée
  Object.freeze({ source: 'la-montee-de-niveau', cible: 'fiche-de-personnage-experience-niveau-global', texte: 'La montée de niveau', migration: '0122' }),
  // migration 0124 (R272, « Tout déplacer » : la page « Accessoires et Ceinture » est supprimée) : son mot-clé (id 136) dans « Fiche de personnage :
  // Inventaire/Sac à dos » (139), dont la page est gardée (servie à /regles/inventaire-sac-a-dos/)
  Object.freeze({ source: 'fiche-de-personnage-accessoires-et-ceinture', cible: 'fiche-de-personnage-inventaire-sac-a-dos', texte: 'Fiche de personnage : Accessoires et Ceinture', migration: '0124' }),
]);

/**
 * Le mot-clé des règles qu'un lot ancien nomme par `x` : un id entier tel quel ; un ancien id texte (un lot d'avant la migration 0113) par la
 * correspondance de la migration (registreDes0113) ; null s'il n'existe pas (ou plus). Les adaptateurs des formes d'avant la 0113 (0043, 0056, 0090,
 * 0098) lisent ainsi les règles d'aujourd'hui dans les ids de leur temps.
 */
function motCleAncien(db, x) {
  if (Number.isInteger(x)) return lireLigne(db, 'mot_cle', { id: x }) ?? null;
  // des règles d'avant la 0113 (ids texte) : l'id tel quel
  if (typeof x === 'string' && !structure(db, 'mot_cle').colonnes.includes('cle')) return lireLigne(db, 'mot_cle', { id: x }) ?? null;
  const id = typeof x === 'string' ? registreDes0113()?.get(x) : undefined;
  return id === undefined ? null : lireLigne(db, 'mot_cle', { id }) ?? null;
}

/**
 * Un lot noté avant une migration de FUSIONS_DE_MIGRATION, lu comme la migration a réécrit les règles (adaptateur de edition-journal.mjs#rejouer), quand
 * les règles n'ont plus la source et ont la cible (un id de mot-clé n'est jamais réutilisé, et le service refuse depuis toute écriture qui le referait :
 * seul un lot d'avant la migration le cite) :
 *   - les balises de la source, dans `avant` comme dans `apres` de toute table (la même réécriture que la migration) : « {{cr|… » et « {{cr\|… »
 *     deviennent « {{corruption|… », « {{corruption\|… » ; « {{cr}} » devient « {{corruption|CR}} » ; « {{cr:}} » et « {{cr :}} » deviennent
 *     « {{corruption:}} » — sinon le lot écrirait une balise que db:check refuse, ou verrait un faux conflit sur un texte que la migration a reciblé ;
 *   - ses étiquettes (page_tag.tag_id, sort_mot_cle.mot_cle_id, clé comprise) citent la cible ; une insertion qui doublerait une étiquette que la ligne
 *     (la page, le sort) a déjà dans les règles est sans effet (la migration n'a gardé qu'une étiquette) ;
 *   - une écriture sur la ligne mot_cle de la source elle-même (renommage, définition, suppression) n'est PAS reportée sur la cible : la migration a
 *     déjà fondu sa définition dans celle de la cible, et un libellé reporté écraserait le sien. Elle reste telle quelle et le rejeu la met en conflit
 *     (« la ligne n'existe plus dans les règles »), comme une écriture sur un mot-clé que les règles ont fusionné : le choix revient à la résolution
 *     (/mise-a-jour/).
 * La cible supprimée depuis (décision R211 : elle se supprime dès que rien ne la mentionne, « Les rendre supprimables ») : chaque balise de la source
 * devient du texte simple (le texte écrit, sinon `texte` ; lib/mots-cles-balises.mjs#retirerLeMotCle, échappé dans un texte Markdown), et une étiquette
 * de la source (insérée, modifiée vers elle, ou dont la clé la cite) est sans effet : aucune balise ni étiquette n'est écrite vers un mot-clé absent.
 */
export function ancienneEcritureDesFusions(db) {
  const fondues = tableExiste(db, 'mot_cle') ? FUSIONS_DE_MIGRATION.filter((f) => !motCleAncien(db, f.source)) : [];
  const actives = fondues.filter((f) => motCleAncien(db, f.cible));
  const sansCible = fondues.filter((f) => !actives.includes(f));
  if (!fondues.length) return (m) => m;
  const reciblerLeTexte = (t) => actives.reduce((x, { source, cible, texte }) => (x.includes(`{{${source}`)
    ? x.replaceAll(`{{${source}\\|`, `{{${cible}\\|`).replaceAll(`{{${source}|`, `{{${cible}|`).replaceAll(`{{${source}}}`, `{{${cible}|${texte}}}`)
      .replace(new RegExp(`\\{\\{${source} ?:\\}\\}`, 'g'), `{{${cible}:}}`)
    : x), t);
  // la cible supprimée : la balise de la source en texte simple (son texte écrit, sinon ce qu'elle montrait)
  const enTexteSimple = (t, markdown) => sansCible.reduce((x, { source, texte }) => (x.includes(`{{${source}`)
    ? retirerLeMotCle(x, [{ id: source, libelle: texte, libelle_cle: normalize(texte), description: null }], source, { markdown })
    : x), t);
  const cibleDe = (id) => actives.find((f) => f.source === id)?.cible ?? id;
  const ETIQUETTES = { page_tag: 'tag_id', sort_mot_cle: 'mot_cle_id' };
  /** Une ligne notée (avant, apres, clé : un objet ou null), ses textes et ses étiquettes reciblés, ou en texte simple sans la cible. */
  const reciblerLaLigne = (ligne, colonne, table) => {
    if (!ligne || typeof ligne !== 'object') return ligne;
    const sortie = {};
    for (const [c, v] of Object.entries(ligne)) {
      sortie[c] = c === colonne && typeof v === 'string' ? cibleDe(v)
        : typeof v === 'string' ? enTexteSimple(reciblerLeTexte(v), typeDeTexte(table, c) === 'markdown') : v;
    }
    return sortie;
  };
  const enJson = (avant, apres) => (JSON.stringify(avant) === JSON.stringify(apres) ? null : JSON.stringify(apres));
  return (m) => {
    const colonne = ETIQUETTES[m.table_nom] ?? null;
    const textes = [m.avant, m.apres, colonne ? m.cle : null].filter((x) => typeof x === 'string');
    if (!textes.some((x) => fondues.some((f) => x.includes(`{{${f.source}`) || (colonne && x.includes(`"${f.source}"`))))) return m;
    // une étiquette vers la source d'une cible supprimée : sans effet (le mot-clé n'existe plus, rien ne la porte)
    if (colonne && m.operation !== 'supprimer' && sansCible.some((f) => jsonOuNull(m.apres)?.[colonne] === f.source || jsonOuNull(m.cle)?.[colonne] === f.source)) {
      return { ...m, sansEffet: true };
    }
    const adapte = { ...m };
    for (const champ of ['avant', 'apres', ...(colonne ? ['cle'] : [])]) {
      const lu = jsonOuNull(m[champ]);
      const nouveau = enJson(lu, reciblerLaLigne(lu, colonne, m.table_nom));
      if (nouveau !== null) adapte[champ] = nouveau;
    }
    // une étiquette insérée que la ligne a déjà vers la cible, dans les règles : la migration n'en a gardé qu'une
    if (colonne && m.operation === 'inserer') {
      const apres = jsonOuNull(adapte.apres);
      const parent = m.table_nom === 'page_tag' ? 'page_id' : 'sort_id';
      const cible = apres?.[colonne];
      if (cible !== jsonOuNull(m.apres)?.[colonne]
        && db.prepare(`SELECT 1 FROM "${m.table_nom}" WHERE "${parent}" = ? AND "${colonne}" = ?`).get(apres[parent], motCleAncien(db, cible)?.id ?? cible)) {
        return { ...adapte, sansEffet: true };
      }
    }
    return adapte;
  };
}

/**
 * Rejoue les modifications en attente du journal (edition-journal.mjs#rejouer, colonnes dérivées : colonneDerivee), puis refait le corps des pages
 * qu'elles touchent (recalculerLesPages), les liens de règle des métiers touchés (completerLesMetiers) et, pour un mot-clé que le journal a supprimé ou
 * fusionné, ses balises dans tous les textes de la base : au moment où sa suppression est rejouée (balisesRetireesParLeLot), et dans les colonnes
 * dérivées après les pages refaites (balisesDesColonnesDerivees). À appeler dans une transaction, comme rejouer.
 * Rend le bilan du rejeu ; `sortie` reçoit { pages, illisibles } (pages réécrites) et `tablesCompletees` (tables écrites au-delà du journal : liens de
 * règle des métiers, page_tag des pages d'exemple, mot_cle d'un lot d'avant 0043, textes qui citaient un mot-clé retiré et les pages qu'ils refont,
 * sources de maîtrise d'arme d'un lot qui touche une classe ou un don ; scripts/mise-a-jour-github.mjs#tablesDuLot en suit la règle).
 * `horsControleParLot` : passé à rejouer (les fiches, que base-vivante.mjs#transferer contrôle après le rejeu).
 */
export function rejouerLeJournal(db, sortie = {}, { horsControleParLot = [] } = {}) {
  const appliquees = [];
  let redirigees = new Set();
  const bilan = rejouer(db, {
    derivee: colonneDerivee, applique: (m) => appliquees.push(m), horsControleParLot,
    // le dictionnaire des sources n'est vidé que de ses orphelins (supprimerPage) : une source encore citée au rejeu reste
    siOrphelines: ['source'],
    // les formes d'avant les migrations 0043 (mots-clés), 0044 (capacités de monstre communes), 0056 (glossaire), 0063 (coût secondaire des sorts) et
    // 0075 (résistances du bestiaire, décision R155 : serveur/edition-bestiaire.mjs#ancienneEcritureDesResistances),
    // et d'avant la saisie de l'AP et de l'AM et des cases d'une amélioration de bouclier (demande du propriétaire du 2026-10-17 :
    // serveur/edition-armures.mjs#ancienneEcritureDesArmures)
    // (les tables où l'adaptateur porte une ligne de mot_cle d'avant la migration 0136 : `redirigees`, refaites à chaque passe, la dernière fait foi)
    adapter: () => {
      redirigees = new Set();
      const adapte = adaptateurDuJournal(db);
      return (m) => {
        const rendues = adapte.eclate(m); // une écriture, ou plus quand le ménage la scinde (la tête d'abord, puis les `suite: true`)
        for (const r of rendues) {
          if (['mot_cle', 'mot_cle_categorie', 'mot_cle_synonyme'].includes(m.table_nom) && r.table_nom !== m.table_nom && !r.sansEffet) redirigees.add(r.table_nom);
        }
        return rendues.length === 1 ? rendues[0] : rendues;
      };
    },
    // les balises d'un mot-clé supprimé ou fusionné, dans les textes que le lot n'a pas réécrits : au moment où il est rejoué, dans son lot ; puis les
    // sources de maîtrise d'arme des classes et des dons que le lot touche, refaites par le lecteur (un lot noté avant la migration 0076 ne les écrit pas :
    // serveur/edition-maitrises.mjs#sourcesRefaitesParLeLot)
    // et une page des Règles que le lot supprime alors qu'un texte qui reste la cite le met en conflit (liensRompusParLeLot)
    // et les colonnes calculées d'après les matériaux (décision R207 (1)), refaites après un lot qui écrit une de leurs entrées (un lot noté avant R207
    // ne les note pas : serveur/edition-armures.mjs#valeursCalculeesParLeLot)
    // décision R196 : une suppression ancienne d'un mot-clé encore mentionné (ce que le lot ne retire pas lui-même) met son lot en conflit
    // les synonymes mis de côté avant la ligne d'une page ou d'un sort retiré ou re-désigné : sur l'élément que le mot-clé a à la fin du lot (sa page, son sort, son
    // repère), avec leur id, leur écriture et leur ordre ; un mot-clé que le lot a retiré ne les reprend pas. Un mot-clé qui survit sans aucun élément (la ligne
    // ancienne ne note pas de repère) reçoit son repère, fait de l'élément qu'il avait comme le service le fait (serveur/edition-ancrage.mjs#repereDuSurvivant) : un synonyme
    // d'un mot-clé qui survit ne se perd jamais en silence. Un synonyme déjà là (même id : une ligne du lot l'a posé) n'est pas refait ; une autre ligne de même écriture
    // met le lot en conflit. Rend les écritures hors journal
    remettreLesSynonymes: (d, { motCle, lignes, lot, rang, element: ancien }) => {
      if (!lireLigne(d, 'mot_cle', { id: motCle })) return [];
      const ecrites = [];
      const note = (t, cle, operation, avant, apres) => ecrites.push({ lot, rang, table: t, cle, operation, avant, apres, reperes: true });
      let element = elementDuSynonyme(d, motCle);
      if (!element) {
        if (!nomSurLElement(d)) throw new Error(`le mot-clé #${motCle} n'a plus ni page, ni sort, ni repère pour porter ses synonymes`);
        const repere = { mot_cle_id: motCle, nom: ancien?.titre ?? ancien?.nom ?? lireLigne(d, 'mot_cle', { id: motCle }).cle, adresse: null, definition: ancien?.definition ?? null, couleur: ancien?.couleur ?? null, icone: ancien?.icone ?? null };
        d.prepare(`INSERT INTO repere (${Object.keys(repere).map((c) => `"${c}"`).join(', ')}) VALUES (${Object.keys(repere).map(() => '?').join(', ')})`).run(...Object.values(repere));
        note('repere', { mot_cle_id: motCle }, 'inserer', null, repere);
        element = elementDuSynonyme(d, motCle);
      }
      for (const l of lignes) {
        const memeId = d.prepare('SELECT id FROM synonyme WHERE id = ?').get(l.id);
        if (memeId) continue; // déjà posé par une autre ligne du lot : rien à refaire
        const autre = d.prepare('SELECT id FROM synonyme WHERE libelle_cle = ?').get(l.libelle_cle);
        if (autre) throw new Error(`le synonyme « ${l.libelle} » du mot-clé #${motCle} existe déjà (#${autre.id}) : il ne peut pas être remis sur son élément`);
        const ligne = { id: l.id, ...element, libelle: l.libelle, libelle_cle: l.libelle_cle, ordre: l.ordre };
        d.prepare(`INSERT INTO synonyme (${Object.keys(ligne).map((c) => `"${c}"`).join(', ')}) VALUES (${Object.keys(ligne).map(() => '?').join(', ')})`).run(...Object.values(ligne));
        note('synonyme', { id: l.id }, 'modifier', { page_id: l.page_id, sort_id: l.sort_id, repere_id: l.repere_id }, element);
      }
      return ecrites;
    },
    avantLeLot: (lot) => {
      const mentionnes = motsClesEncoreMentionnes(db, lot);
      if (mentionnes.length) throw new Error(mentionnes.map((r) => r.raison).join(' ; '));
    },
    apresLeLot: (lot, issues = []) => {
      const ecrites = [...reperesReprisParLeLot(db, lot), ...balisesRetireesParLeLot(db, lot), ...sourcesRefaitesParLeLot(db, lot), ...valeursCalculeesParLeLot(db, lot)];
      // seules les suppressions que le lot fait (« applique ») : une page que les règles n'ont déjà plus (retirée par une migration) n'est pas de son fait
      const rompus = liensRompusParLeLot(db, lot, { faites: lot.filter((_m, i) => issues[i] === 'applique') });
      if (rompus.length) throw new Error(rompus.map((r) => r.raison).join(' ; '));
      return ecrites;
    },
  });
  // `balises` : réécritures des balises d'un mot-clé retiré (balisesRetireesParLeLot), hors journal, comptées comme des lignes rejouées pour les pages
  const balises = appliquees.filter((m) => m.balises);
  // `sources` : les sources de maîtrise d'arme refaites après un lot (sourcesRefaitesParLeLot), hors journal ; elles ne font aucune page
  const sources = appliquees.filter((m) => m.sources);
  // `calculees` : les colonnes calculées refaites après un lot (valeursCalculeesParLeLot), hors journal ; elles refont la ligne du corps de leur page
  const calculees = appliquees.filter((m) => m.calculees);
  // `reperes` : le repère d'un mot-clé qu'un lot ancien ancre, repris par sa page ou son sort (reperesReprisParLeLot), hors journal
  const reperes = appliquees.filter((m) => m.reperes);
  const reelles = appliquees.filter((m) => !m.synthetique && !m.balises && !m.sources && !m.calculees && !m.reperes);
  const metiers = new Set(reelles.filter((m) => m.table === 'metier' || m.table === 'metier_bonus').map((m) => m.cle?.metier_id ?? m.cle?.id));
  const completees = completerLesMetiers(db, metiers);
  // un mot-clé supprimé (ou fusionné) : rejoué clés coupées, la cascade de son schéma retire aussi ses lignes que le lot n'a pas notées (les pages
  // d'exemple, absentes de la base du site de dev) — page_tag peut donc changer au-delà du journal ; un mot-clé créé pour un lot d'avant 0043 : mot_cle
  // (et, pour un lot noté avant que la suppression ne les note : retirerLesFillesDuMotCle, ses catégories, synonymes et clés quittées)
  if (reelles.some((m) => m.table === 'mot_cle' && m.operation === 'supprimer')) for (const t of ['page_tag', ...TABLES_DES_FILLES_DU_MOT_CLE]) completees.add(t);
  // une monnaie supprimée (un lot ancien, R220 (1)) : rejouée clés coupées, son ON DELETE SET NULL vide mot_cle.monnaie_id (migration 0113)
  if (reelles.some((m) => m.table === 'monnaie' && m.operation === 'supprimer')) completees.add('mot_cle');
  // un don supprimé par un lot noté avant que ses règles en données ne soient notées (retirerLesReglesDuDon) : rejoué clés coupées, la cascade de son
  // schéma retire aussi ces lignes — TABLES_DES_REGLES_DU_DON peut donc changer au-delà du journal (scripts/mise-a-jour-github.mjs#tablesDuLot de même)
  if (reelles.some((m) => m.table === 'capacite' && m.operation === 'supprimer')) for (const t of TABLES_DES_REGLES_DU_DON) completees.add(t);
  if (appliquees.some((m) => m.synthetique && m.table === 'mot_cle')) completees.add('mot_cle');
  // un mot-clé créé à la demande de l'adaptateur, son repère avec lui ; une ligne de mot_cle d'avant la migration 0136 portée sur son repère ou sa page
  if (appliquees.some((m) => m.synthetique && m.table === 'repere')) completees.add('repere');
  for (const t of redirigees) completees.add(t);
  for (const m of [...balises, ...sources, ...reperes]) completees.add(m.table);
  // les pages typées refaites depuis leurs tables, réécritures des balises comprises (dans l'ordre du rejeu) : `page`, au-delà du journal pour elles
  const pages = recalculerLesPages(db, appliquees.filter((m) => !m.synthetique && !m.sources));
  if (balises.length && pages.pages.length) completees.add('page');
  if (calculees.length) for (const t of TABLES_DES_VALEURS_CALCULEES) completees.add(t);
  // ce qui reste dans les colonnes dérivées (pages d'exemple, texte d'une page typée qu'aucune ligne ne refait), après les pages refaites
  for (const t of balisesDesColonnesDerivees(db)) completees.add(t);
  Object.assign(sortie, pages, { tablesCompletees: [...completees] });
  return bilan;
}

const q = (c) => (c === 'rowid' ? 'rowid' : `"${c}"`);
/** Les lignes de `colonne` de `table` qui ont une balise du glossaire (« {{ »), avec leur clé (`cle` : colonnes de la clé primaire). */
const lignesAvecBalises = (db, table, colonne, cle) => db.prepare(`SELECT ${cle.map(q).join(', ')}, ${q(colonne)} AS texte__ FROM "${table}" WHERE instr(${q(colonne)}, '{{') > 0`).all();
const reecrireLeTexte = (db, table, colonne, cle, ligne, texte) => db.prepare(`UPDATE "${table}" SET ${q(colonne)} = ? WHERE ${cle.map((c) => `${q(c)} = ?`).join(' AND ')}`)
  .run(texte, ...cle.map((c) => ligne[c]));

/**
 * Décision R196 au rejeu (crochet `avantLeLot` de rejouerLeJournal, sur la base telle que le lot la trouve) : les mots-clés que le lot supprime et
 * qu'un endroit mentionne encore (lib/mentions-des-mots-cles.mjs ; hors des pages d'exemple, choix technique : voir plus bas), hors de ce que le lot retire ou réécrit lui-même (ses
 * suppressions de page_tag, la dernière valeur qu'il écrit dans un texte) et des colonnes dérivées (refaites depuis leurs tables) :
 * [{ id, mentions, raison }]. Le service refuse une telle suppression depuis R196 ; un lot noté avant (la cascade réécrivait les textes que le site
 * modifie, pas les autres ni les pages d'exemple) passe en conflit. Une suppression forcée (décision R223 (6), suppressionForcee) n'est pas visée : elle se rejoue forcée. `lot` : ses
 * modifications, décodées ou telles que le journal les note (table_nom, cle et apres en JSON).
 */
export function motsClesEncoreMentionnes(db, lot) {
  const lu = (v) => (typeof v === 'string' ? jsonOuNull(v) : v);
  const tableDe = (m) => m.table_nom ?? m.table;
  const supprimes = [];
  for (const m of lot) {
    if (tableDe(m) !== 'mot_cle' || m.operation !== 'supprimer' || m.sansEffet || m.conflit) continue;
    const id = lu(m.cle)?.id;
    if (idDeMotCle(id) && lireLigne(db, 'mot_cle', { id })) supprimes.push(id);
  }
  if (!supprimes.length) return [];
  // une fusion (le mot-clé supprimé, ses mentions reportées sur la cible : cibleReportee) n'est pas visée ; elle se reconnaît aussi au lot entier, tel
  // que le journal le note : le rejeu et l'examen ne passent que ses modifications en attente (ou en conflit), et un report peut être déjà intégré (une
  // étiquette reportée sur un mot-clé que la migration 0056 n'a pas gardé : sans effet, « intégrée »)
  const lots = [...new Set(lot.map((m) => m.lot_id).filter((x) => typeof x === 'string'))];
  const entier = lots.length && tableExiste(db, 'modification')
    ? db.prepare(`SELECT lot_id, rang, table_nom, cle, operation, avant, apres FROM modification WHERE lot_id IN (${lots.map(() => '?').join(', ')}) ORDER BY lot_id, rang`).all(...lots)
    : [];
  // une suppression forcée (décision R223 (6) : suppressionForcee, le marqueur du résumé de son lot) se rejoue forcée : ses mentions présentes au rejeu
  // sont remplacées par leur texte affiché après le lot (balisesRetireesParLeLot), aucune ne la met en conflit
  const ids = supprimes.filter((id) => !suppressionForcee(db, lot, id) && !cibleDeLaFusion(db, lot, id) && !cibleReportee(entier, id));
  if (!ids.length) return [];
  const ligneDe = (table, cle) => `${table}\u0000${JSON.stringify(cle)}`;
  const supprimees = new Set(lot.filter((m) => m.operation === 'supprimer').map((m) => ligneDe(tableDe(m), lu(m.cle))));
  const ecrits = new Map(); // ligne + colonne → la dernière valeur que le lot y écrit
  for (const m of lot) {
    if (m.operation !== 'modifier' && m.operation !== 'inserer') continue;
    for (const [c, v] of Object.entries(lu(m.apres) ?? {})) ecrits.set(`${ligneDe(tableDe(m), lu(m.cle))}\u0000${c}`, v);
  }
  const vocabulaire = vocabulaireDesMotsCles(motsClesDeLaBase(db, { elements: false }));
  const parId = mentionsDesMotsCles(db, ids);
  return ids.flatMap((id) => {
    const restent = parId.get(id).filter((x) => {
      // une page d'exemple n'arrête pas le rejeu : absente du site de dev construit sans elles (HIDE_EXAMPLES=1), elle n'y bloquait pas la suppression ;
      // ses étiquettes partent par la cascade de mot_cle, ses balises par balisesRetireesParLeLot et balisesDesColonnesDerivees
      if (x.exemple) return false;
      if (x.table !== 'page_tag' && colonneDerivee(x.table, x.cle, x.colonne)) return false;
      const ligne = ligneDe(x.table, x.cle);
      if (supprimees.has(ligne)) return false;
      const k = `${ligne}\u0000${x.colonne}`;
      if (!ecrits.has(k)) return true;
      const v = ecrits.get(k);
      return x.table === 'page_tag' ? v === id : typeof v === 'string' && lireBalises(v).some((b) => motCleDeLaRef(vocabulaire, b.ref)?.id === id);
    });
    return restent.length ? [{ id, mentions: restent, raison: `le mot-clé « ${id} » est encore mentionné à ${texteDesMentions(restent)} (décision R196)` }] : [];
  });
}

/**
 * Les pages dont la suppression, rejouée alors qu'on les cite encore, met le lot en conflit (liensRompusParLeLot), comme le service la refuse : une page
 * des Règles, par toute citation (serveur/edition-plan.mjs) ; la fiche d'un don (avec lui, ou avec sa spécialité), par toute citation
 * (refuserSiLesFichesSontCitees) ; un métier, par un mot-clé dont l'adresse mène à son ancre (refuserSiUnMotCleYMene).
 */
const PAGES_GARDEES_AU_REJEU = Object.freeze({
  guide: { quoi: 'la page des Règles', supprime: 'supprimée', la: 'la page', bloque: () => true },
  capacites: { quoi: 'la fiche du don', supprime: 'supprimée', la: 'le don', bloque: () => true },
  metiers: { quoi: 'le métier', supprime: 'supprimé', la: 'le métier', bloque: (c) => c.table === 'mot_cle' && c.comment === 'mot-cle' },
});

/**
 * Les pages des Règles (page `guide/…`), les fiches de dons et les métiers (PAGES_GARDEES_AU_REJEU) qu'un lot vient de supprimer (`lot` : ses modifications, telles que le journal les note : table_nom, rang,
 * avant) et qu'un texte de la base cite encore : [{ rang (la suppression de la page), rangs (elle et les suppressions du lot qui citent la page par
 * page_id : entrée de menu, alias, étiquettes, sources), page, citations, raison }]. Le service refuse cette suppression tant qu'une page la cite
 * (serveur/edition-plan.mjs) ; au rejeu, le lot qui retirait la citation peut être en conflit (les règles ont changé son texte), ou les règles livrées
 * la citer depuis : la supprimer laisserait un lien cassé (« Aucune référence n'est jamais laissée rompue », docs/serveur.md). Les citations sont
 * celles du service (lib/citations-db.mjs : lien [[…]] par titre, alias, slug ou identifiant, la page retirée entrant dans l'index avec son titre et
 * les alias que le lot lui retire ; adresse écrite ; bloc de la chronologie ; mot-clé dont l'adresse mène à la page, et ses balises, la page retirée
 * entrant aussi dans l'index des adresses), sauf celles d'une page d'exemple (citationsBloquantes) et d'une colonne
 * dérivée (colonneDerivee : refaite depuis ses tables après le rejeu, qui sont lues, elles). Rejeu (rejouerLeJournal, `apresLeLot`) : le lot passe
 * en conflit avec `raison`. Une page encore dans la base n'est pas regardée ; `faites` : les modifications du lot
 * qui ont été écrites (rejeu : issue « applique » — une page que les règles n'avaient déjà plus, retirée par une migration, n'est pas du fait du lot).
 */
export function liensRompusParLeLot(db, lot, { faites = lot } = {}) {
  const avantDe = (m) => (typeof m.avant === 'string' ? jsonOuNull(m.avant) : m.avant);
  const supprimees = [];
  // une page que supprime une suppression FORCÉE de mot-clé (R424 : la page de son adresse et ce qui en dépend) se rejoue forcée : ses citations sont réécrites par
  // le même lot, aucune ne la met en conflit (comme R223 (6) pour les mentions)
  const lotsForces = new Set([...new Set(lot.map((x) => x.lot_id).filter((x) => typeof x === 'string'))].filter((id) => marqueursDesLots(db, lot.filter((x) => x.lot_id === id)).forcees.size));
  for (const m of faites) {
    if ((m.table_nom ?? m.table) !== 'page' || m.operation !== 'supprimer' || lotsForces.has(m.lot_id)) continue;
    const avant = avantDe(m);
    if (typeof avant?.id !== 'string' || !(avant.type in PAGES_GARDEES_AU_REJEU) || lireLigne(db, 'page', { id: avant.id })) continue;
    supprimees.push({ m, avant });
  }
  if (!supprimees.length) return [];
  const alias = new Map();
  for (const m of lot) {
    if ((m.table_nom ?? m.table) !== 'alias' || m.operation !== 'supprimer') continue;
    const a = avantDe(m);
    if (typeof a?.page_id === 'string' && typeof a.texte === 'string') (alias.get(a.page_id) ?? alias.set(a.page_id, []).get(a.page_id)).push(a.texte);
  }
  const absentes = supprimees.map(({ avant }) => ({ id: avant.id, type: avant.type, slug: avant.slug, titre: avant.titre, alias: alias.get(avant.id) ?? [] }));
  const parPage = citationsDesPages(db, absentes.map((p) => p.id), { absentes });
  const rompus = [];
  for (const { m, avant } of supprimees) {
    const garde = PAGES_GARDEES_AU_REJEU[avant.type];
    const citations = citationsBloquantes(parPage.get(avant.id)).filter((c) => !colonneDerivee(c.table, c.cle, c.colonne) && garde.bloque(c));
    if (!citations.length) continue;
    const noms = [...new Set(citations.map((c) => c.libelle))];
    const raison = `${garde.quoi} « ${avant.titre} » est ${garde.supprime} alors que ${noms.slice(0, 5).map((n) => `« ${n} »`).join(', ')}${noms.length > 5 ? '…' : ''}`
      + ` la ${noms.length > 1 ? 'citent' : 'cite'} encore : son lien serait cassé. Retirez d'abord ce lien (le lot qui le retirait est peut-être en conflit), ou gardez ${garde.la}`;
    // la suppression de la page et celles de ce qui la décrit dans le même lot (entrée de menu, alias, étiquettes, sources, entités : supprimerPage), et
    // pour un don ou un métier, sa ligne et celles qui la composent (même id, capacite_id, metier_id, entite_id)
    const decrit = (a) => a?.page_id === avant.id || (avant.type !== 'guide' && [a?.id, a?.capacite_id, a?.metier_id, a?.entite_id].includes(avant.id));
    const rangs = lot.filter((x) => x === m || (x.operation === 'supprimer' && decrit(avantDe(x)))).map((x) => x.rang);
    rompus.push({ rang: m.rang, rangs, page: avant.id, citations, raison });
  }
  return rompus;
}

/**
 * Après chaque lot rejoué (edition-journal.mjs#rejouer : `apresLeLot`, dans le lot et annulé avec lui) : un mot-clé que le lot a supprimé — ou fusionné
 * dans un autre, que le journal note comme une suppression (serveur/edition-chronologie.mjs) — quitte aussi les balises des textes que le lot n'a pas
 * réécrits (pages d'exemple, absentes du site de dev ; textes que les règles ont reçus depuis) : retirées (leur texte simple) ou, pour une fusion dont la
 * cible existe, reciblées (la cible : cibleReportee, d'après le même lot). Pendant de la cascade de page_tag, au même moment : un lot suivant qui modifie
 * l'un de ces textes (le site de dev l'a lu ainsi réécrit, sa base vivante refaite par ce même rejeu) le retrouve tel qu'il l'a lu, et passe.
 * Toutes les colonnes de texte des règles et des pages (lib/mots-cles-db.mjs#textesDeLaBase), sauf les colonnes dérivées (colonneDerivee : corps et
 * résumé des pages typées, refaits ensuite depuis leurs tables par recalculerLesPages, puis balisesDesColonnesDerivees) ; un mot-clé recréé dans le même
 * lot n'est pas retiré, une écriture sans effet (ancienneEcritureDuGlossaire) n'en retire aucun. Rend ces réécritures comme des modifications rejouées
 * ({ lot, rang, table, cle, operation: 'modifier', avant, apres, balises: true }) : recalculerLesPages refait les pages typées de leurs lignes, et leurs
 * tables vont dans `tablesCompletees`.
 */
function balisesRetireesParLeLot(db, lot) {
  const retires = [];
  for (const m of lot) {
    if (m.table_nom !== 'mot_cle' || m.operation !== 'supprimer' || m.sansEffet) continue;
    const ligne = ligneDuMotCleRetire(jsonOuNull(m.avant), lot, m.motCleRetire);
    if (!idDeMotCle(ligne?.id) || lireLigne(db, 'mot_cle', { id: ligne.id })) continue;
    const forcee = suppressionForcee(db, lot, ligne.id);
    retires.push({ m, ligne, cible: forcee ? null : cibleDeLaFusion(db, lot, ligne.id), forcee });
  }
  if (!retires.length) return [];
  const actuels = motsClesDeLaBase(db, { elements: false });
  // les mots-clés retirés (leur libellé et leur définition, tels que la suppression les a notés), puis ceux de la base, qui priment pour une écriture
  const vocabulaire = vocabulaireDesMotsCles([...retires.map((r) => r.ligne), ...actuels]);
  const presents = new Set(actuels.map((x) => x.id));
  const { lot_id: lotId, rang } = retires.at(-1).m;
  const ecrites = [];
  for (const { table, colonne, cle, markdown } of textesDeLaBase(db)) {
    for (const l of lignesAvecBalises(db, table, colonne, cle)) {
      const cleDeLigne = Object.fromEntries(cle.map((c) => [c, l[c]]));
      if (colonneDerivee(table, cleDeLigne, colonne)) continue;
      let texte = l.texte__;
      for (const r of retires) texte = sansLeMotCleRetire(texte, vocabulaire, r, r.cible && presents.has(r.cible), { markdown });
      if (texte === l.texte__) continue;
      reecrireLeTexte(db, table, colonne, cle, l, texte);
      ecrites.push({ lot: lotId, rang, table, cle: cleDeLigne, operation: 'modifier', avant: { [colonne]: l.texte__ }, apres: { [colonne]: texte }, balises: true });
    }
  }
  return ecrites;
}

/**
 * La ligne d'un mot-clé supprimé telle que la suppression la note, avec son nom et sa définition (le vocabulaire des balises à retirer en a besoin) :
 * depuis la migration 0136, la ligne n'a plus que son id et sa clé ; ils se lisent alors dans `retire` (la ligne d'avant, que l'adaptateur garde :
 * ancienneEcritureDesColonnesDuMotCle), sinon dans la suppression de son élément par le même lot (`lot` : son repère, sa page, son sort), sinon sa clé.
 */
function ligneDuMotCleRetire(ligne, lot, retire = null) {
  if (!ligne || typeof ligne !== 'object' || typeof ligne.libelle === 'string') return ligne;
  if (retire?.libelle) return { ...ligne, libelle: retire.libelle, description: retire.description ?? null };
  for (const x of lot) {
    if (x.operation !== 'supprimer' || !['repere', 'page', 'sort'].includes(x.table_nom)) continue;
    const avant = jsonOuNull(x.avant);
    if (avant?.mot_cle_id !== ligne.id) continue;
    const nom = x.table_nom === 'page' ? avant.titre : avant.nom;
    if (typeof nom === 'string') return { ...ligne, libelle: nom, description: avant.definition ?? null };
  }
  return { ...ligne, libelle: ligne.cle ?? String(ligne.id), description: null };
}

/**
 * Le reste, après les pages refaites (recalculerLesPages, qui relisent les lignes rejouées) : les balises des mots-clés que le journal rejoué a supprimés
 * (ou fusionnés) dans les colonnes DÉRIVÉES (colonneDerivee : corps et résumé des pages typées, pages d'exemple comprises, qu'aucune ligne ne refait),
 * retirées ou reciblées. Le rejeu ne compare jamais une colonne dérivée (edition-journal.mjs#rejouer : `derivee`) : les écrire ensuite ne met aucun lot
 * suivant en conflit. Rend les tables réécrites (`page`). La cible d'une fusion : cibleReportee ; une cible qui n'existe plus, ou qu'un lot suivant
 * supprime à son tour (« A » fusionné dans « X », puis « X » supprimé), dans l'ordre du journal. Un mot-clé recréé depuis (même id) n'est pas retiré.
 */
function balisesDesColonnesDerivees(db) {
  if (!tableExiste(db, 'mot_cle')) return [];
  const journal = db.prepare(`SELECT m.*, l.resume FROM modification m JOIN modification_lot l ON l.id = m.lot_id WHERE m.etat <> 'conflit' ORDER BY ${ORDRE_DE_REJEU}`).all();
  // une modification LIVRÉE ne vit plus que dans l'historique (migration 0182) : ses suppressions de mots-clés restent à reporter sur les colonnes dérivées
  // (pages d'exemple), comme quand le journal la gardait « integree ». Les lots sont ceux que ce journal a connus (modification_lot garde leur en-tête).
  if (tableExiste(db, 'historique_modification')) {
    const livrees = db.prepare(`SELECT m.lot_id, m.rang, m.table_nom, m.cle, m.operation, m.avant, m.apres, l.resume, l.fait_le
      FROM historique_modification m JOIN modification_lot l ON l.id = m.lot_id
      WHERE NOT EXISTS (SELECT 1 FROM modification j WHERE j.lot_id = m.lot_id AND j.rang = m.rang) ORDER BY ${ORDRE_DE_REJEU}`).all();
    if (livrees.length) {
      // l'ordre du rejeu : (fait_le, id du lot, rang), comme ORDRE_DE_REJEU
      const dates = new Map(db.prepare('SELECT id, fait_le FROM modification_lot').all().map((l) => [l.id, l.fait_le]));
      const cle = (m) => [m.fait_le ?? dates.get(m.lot_id), m.lot_id];
      const compare = (x, y) => {
        const [fx, ix] = cle(x);
        const [fy, iy] = cle(y);
        return fx !== fy ? (fx < fy ? -1 : 1) : ix !== iy ? (ix < iy ? -1 : 1) : x.rang - y.rang;
      };
      journal.push(...livrees);
      journal.sort(compare);
    }
  }
  const retires = [];
  for (const m of journal) {
    if (m.table_nom !== 'mot_cle' || m.operation !== 'supprimer' || m.avant === null) continue;
    // un lot d'avant la 0113 (ids texte) : la ligne lue avec l'id entier de la correspondance (registreDes0113), comme ses marqueurs ; sa clé, celle
    // de son libellé (vocabulaireDesMotsCles) quand elle n'est pas notée
    const avant0113 = lotDAvantLa0113(db, m.lot_id);
    const notee = ligneDuMotCleRetire(jsonOuNull(m.avant), journal.filter((x) => x.lot_id === m.lot_id));
    const ligne = avant0113 && typeof notee?.id === 'string' ? { ...notee, id: registreDes0113()?.get(notee.id) ?? notee.id } : notee;
    if (!idDeMotCle(ligne?.id) || lireLigne(db, 'mot_cle', { id: ligne.id })) continue;
    const { forcees, fusions } = marqueursDuResume(m.resume, { avant0113 });
    const forcee = forcees.has(ligne.id);
    retires.push({ ligne, cible: forcee ? null : fusions.get(ligne.id) ?? cibleReportee(journal.filter((x) => x.lot_id === m.lot_id), ligne.id), forcee });
  }
  if (!retires.length) return [];
  const actuels = motsClesDeLaBase(db, { elements: false });
  const vocabulaire = vocabulaireDesMotsCles([...retires.map((r) => r.ligne), ...actuels]);
  const presents = new Set(actuels.map((m) => m.id));
  const plusTard = (i, id) => retires.slice(i + 1).some((r) => r.ligne.id === id);
  const touchees = new Set();
  for (const { table, colonne, cle, markdown } of textesDeLaBase(db)) {
    for (const l of lignesAvecBalises(db, table, colonne, cle)) {
      if (!colonneDerivee(table, Object.fromEntries(cle.map((c) => [c, l[c]])), colonne)) continue;
      let texte = l.texte__;
      retires.forEach((r, i) => {
        texte = sansLeMotCleRetire(texte, vocabulaire, r, r.cible && (presents.has(r.cible) || plusTard(i, r.cible)), { markdown });
      });
      if (texte === l.texte__) continue;
      reecrireLeTexte(db, table, colonne, cle, l, texte);
      touchees.add(table);
    }
  }
  return [...touchees];
}

/**
 * Le texte d'un mot-clé retiré par un lot rejoué (`r` : { ligne, cible, forcee }), dans balisesRetireesParLeLot et balisesDesColonnesDerivees : ses
 * balises citent la cible d'une fusion (`reciblee` : elle existe, ou un lot suivant la retire à son tour) ; celles d'une suppression forcée deviennent
 * leur texte affiché (décision R223 (6) : remplacerParLeTexteAffiche, comme au service) ; sinon leur texte simple (retirerLeMotCle : une suppression non forcée,
 * ou d'avant R196, dont il ne reste que des pages d'exemple et des colonnes dérivées).
 */
function sansLeMotCleRetire(texte, vocabulaire, r, reciblee, { markdown = false } = {}) {
  if (reciblee) return reciblerLeMotCle(texte, vocabulaire, r.ligne.id, r.cible, { markdown });
  if (r.forcee) return remplacerParLeTexteAffiche(texte, vocabulaire, r.ligne.id, { markdown });
  return retirerLeMotCle(texte, vocabulaire, r.ligne.id, { markdown });
}

/**
 * Les marqueurs des mots-clés retirés par un lot, en tête de son résumé (modification_lot.resume), que le journal garde partout où il va et que le rejeu lit au lieu de deviner d'après ce que le lot écrit :
 *   - « [suppression forcée R223 : id, id] » : les suppressions forcées (décision R223 (6) : elles se rejouent forcées), avec ou sans mention
 *     (serveur/edition-chronologie.mjs#MOT_CLE.supprimer, `forcer: true` : `ctx.forcees`) ;
 *   - « [fusion des mots-clés : source > cible, …] » : les fusions (serveur/edition-chronologie.mjs#fusionner : `ctx.fusions`), dont la cible se lit
 *     ainsi même quand le lot n'a rien reporté sur elle (la source n'était portée que par des pages qui portaient déjà la cible).
 * enregistrer les pose (marqueursDuLot), hors de la troncature du résumé (edition-journal.mjs#ouvrirLot, `terminer(…, { entete })`), et neutralise ces
 * motifs dans les résumés des opérations, où un nom saisi pourrait les écrire (neutraliserLeMarqueur) ; la résolution d'un conflit les reprend en tête
 * (separerLeMarqueur). Les ids des mots-clés sont figés, sans espace, virgule, chevron ni crochet : les listes sont exactes. Un lot d'avant R223 n'en a
 * pas : une suppression ancienne (cascade d'avant R196 comprise) n'est jamais forcée, et la cible d'une fusion ancienne se lit à ce que le lot reporte
 * (cibleReportee).
 */
const ID = '[a-z0-9-]+';
const MARQUEURS = Object.freeze({
  forcees: new RegExp(`^\\[suppression forcée R223 : (${ID}(?:, ${ID})*)\\] `),
  fusions: new RegExp(`^\\[fusion des mots-clés : (${ID} > ${ID}(?:, ${ID} > ${ID})*)\\] `),
});

/** L'en-tête d'un lot (`forcees` : ids ; `fusions` : [source, cible]) : '' sans rien à marquer. */
export function marqueursDuLot({ forcees = [], fusions = [] } = {}) {
  return (forcees.length ? `[suppression forcée R223 : ${[...new Set(forcees)].join(', ')}] ` : '')
    + (fusions.length ? `[fusion des mots-clés : ${fusions.map(([a, b]) => `${a} > ${b}`).join(', ')}] ` : '');
}

/** Un résumé d'opération où les motifs des marqueurs sont neutralisés (« [suppression forcée R223 », « [fusion des mots-clés » : « ( » au lieu de « [ »). */
export const neutraliserLeMarqueur = (texte) => String(texte).replace(/\[(suppression forcée R223|fusion des mots-clés)/g, '($1');

/** Le résumé d'un lot séparé en { entete : ses marqueurs en tête, '' sans eux ; reste : le résumé sans eux }. */
export function separerLeMarqueur(resume) {
  let reste = String(resume ?? '');
  let entete = '';
  for (let m = null; (m = MARQUEURS.forcees.exec(reste) ?? MARQUEURS.fusions.exec(reste));) {
    entete += m[0];
    reste = reste.slice(m[0].length);
  }
  return { entete, reste };
}

/**
 * Ce que les marqueurs d'un résumé de lot disent : { forcees: Set(id), fusions: Map(source → cible) }, vides sans marqueur. Un lot d'après la migration
 * 0113 écrit des ids entiers, relus en nombres ; un lot d'avant (`avant0113` : lotDAvantLa0113) des ids texte, traduits par la correspondance de la
 * migration (registreDes0113, comme le reste du rejeu : ancienneEcritureDesIds), même quand ils ne sont faits que de chiffres (l'ancien id « 400 »
 * n'est pas l'id entier 400) ; un id texte absent de la correspondance (un mot-clé créé par le journal) reste texte.
 */
export function marqueursDuResume(resume, { avant0113 = false } = {}) {
  const { entete } = separerLeMarqueur(resume);
  const forcees = new Set();
  const fusions = new Map();
  const lu = (x) => (avant0113 ? registreDes0113()?.get(x) ?? x : /^\d+$/.test(x) ? Number(x) : x);
  for (const morceau of entete.match(/\[[^\]]*\] /g) ?? []) {
    const f = MARQUEURS.forcees.exec(morceau);
    if (f) for (const id of f[1].split(', ')) forcees.add(lu(id));
    const u = MARQUEURS.fusions.exec(morceau);
    if (u) for (const paire of u[1].split(', ')) fusions.set(...paire.split(' > ').map(lu));
  }
  return { forcees, fusions };
}

/** Les ids que le résumé d'un lot marque comme supprimés en forçant (marqueursDuResume). */
export const suppressionsForceesDuResume = (resume, options) => marqueursDuResume(resume, options).forcees;

/**
 * Le lot `lotId` (noté dans la table modification) est-il d'avant la migration 0113 ? Sa ligne de mot_cle nomme alors le mot-clé par un id texte (un
 * marqueur ne se pose qu'avec la suppression d'un mot-clé, que le lot note).
 */
function lotDAvantLa0113(db, lotId) {
  if (typeof lotId !== 'string') return false;
  const texte = (table) => tableExiste(db, table) && Boolean(db.prepare(`SELECT 1 FROM ${table} WHERE lot_id = ? AND table_nom = 'mot_cle' AND json_type(cle, '$.id') = 'text' LIMIT 1`).get(lotId));
  return texte('modification') || texte('historique_modification'); // un lot livré n'est plus que dans l'historique (migration 0182)
}

/** Les marqueurs des lots de `lot` (ses modifications, décodées ou telles que le journal les note : elles portent `lot_id`), lus dans `db`. */
function marqueursDesLots(db, lot) {
  const sortie = { forcees: new Set(), fusions: new Map() };
  if (!tableExiste(db, 'modification_lot')) return sortie;
  const resume = db.prepare('SELECT resume FROM modification_lot WHERE id = ?');
  for (const l of new Set(lot.map((m) => m.lot_id).filter((x) => typeof x === 'string'))) {
    const { forcees, fusions } = marqueursDuResume(resume.get(l)?.resume, { avant0113: lotDAvantLa0113(db, l) });
    for (const id of forcees) sortie.forcees.add(id);
    for (const [a, b] of fusions) sortie.fusions.set(a, b);
  }
  return sortie;
}

/**
 * La suppression du mot-clé `id` notée dans `lot` est-elle forcée (décision R223 (6)) ? Lue au marqueur du résumé de son lot, jamais à ce que le lot
 * écrit : une fusion dont la source n'était portée que par des pages qui portaient déjà la cible, ou une cascade d'avant R196, écrivent la même chose.
 */
export const suppressionForcee = (db, lot, id) => idDeMotCle(id) && marqueursDesLots(db, lot).forcees.has(id);

/** Un id de mot-clé : un entier (migration 0113), ou l'id texte d'un lot d'avant. */
const idDeMotCle = (id) => Number.isInteger(id) || (typeof id === 'string' && id !== '');

/** La cible de la fusion du mot-clé `id` notée dans `lot` : celle du marqueur du résumé de son lot, sinon ce que le lot reporte (cibleReportee). */
const cibleDeLaFusion = (db, lot, id) => marqueursDesLots(db, lot).fusions.get(id) ?? cibleReportee(lot, id);

/**
 * La cible d'une fusion du mot-clé `id`, d'après les autres modifications de son lot (`lot`) : une étiquette passée de `id` à un autre mot-clé (page_tag),
 * sinon un texte dont les balises de `id` sont devenues celles d'un seul autre mot-clé ; null sinon (une suppression, ou rien à reconnaître).
 */
function cibleReportee(lot, id) {
  for (const m of lot) {
    if (m.table_nom === 'page_tag' && m.operation === 'modifier' && jsonOuNull(m.avant)?.tag_id === id && idDeMotCle(jsonOuNull(m.apres)?.tag_id)) return jsonOuNull(m.apres).tag_id;
  }
  for (const m of lot) {
    if (m.operation !== 'modifier') continue;
    const avant = jsonOuNull(m.avant) ?? {};
    const apres = jsonOuNull(m.apres) ?? {};
    for (const c of Object.keys(apres)) {
      const refs = (t) => (typeof t === 'string' ? lireBalises(t).map((x) => x.ref) : []);
      const ancien = refs(avant[c]);
      const nouveau = refs(apres[c]);
      if (!ancien.includes(id) || nouveau.includes(id)) continue;
      const ajoutes = [...new Set(nouveau.filter((r) => !ancien.includes(r)))];
      if (ajoutes.length === 1) return ajoutes[0];
    }
  }
  return null;
}

/**
 * Les écritures du glossaire notées avant la migration 0056 (journal du site de dev en attente, lot figé, journal exporté), sans effet sur les règles
 * d'après (edition-journal.mjs#rejouer : `sansEffet`, « intégrée » sans rien écrire ni mettre son lot en conflit) — la migration a retiré des pages tous
 * les mots-clés sauf ceux dont le site se sert (lib/mots-cles.mjs#MOTS_CLES_PROTEGES), et le service n'en pose plus d'autre :
 *   - l'insertion d'un mot-clé non protégé sans définition (la colonne n'existait pas : un lot d'avant 0056 ; l'ancien code créait le mot-clé d'une
 *     classe ou d'une spécialité), et celui que la forme d'avant 0043 faisait créer (ancienneEcritureDesMotsCles : `aCreer`) s'il n'est pas protégé —
 *     et les modifications suivantes de ce mot-clé (un renommage) ;
 *   - une étiquette de page (page_tag) insérée qui cite un mot-clé absent des règles, non protégé, qu'aucune insertion gardée du journal ne crée
 *     (l'étiquette de sa classe sur la fiche d'un don créé par l'ancien code : le service d'après 0056 n'en insère jamais d'autre que protégée) ;
 *   - une étiquette modifiée vers un mot-clé dont la création est sautée, ou notée dans la forme d'avant 0043 vers un mot-clé libre absent, ou dont la
 *     ligne n'est plus dans les règles avec son mot-clé (absent, non protégé : la migration a retiré l'une et l'autre) — et les modifications suivantes
 *     de la même ligne. Une étiquette existante passée à un mot-clé que les règles n'ont plus (une fusion dans un mot-clé retiré depuis) reste en conflit.
 * Rien d'autre du lot ne change : le don, sa page et ses autres lignes passent. Un mot-clé protégé (« race hybride » d'une race créée) est rejoué comme
 * avant, mot-clé à créer compris. Une insertion qui suit est jugée pour elle-même : un mot-clé créé d'après 0056 sous l'id d'un mot-clé sauté (le
 * rejeu rejoue les lots déjà intégrés avec les suivants), ou une étiquette reposée à la place d'une étiquette sautée, passent.
 * Ces écritures, « intégrées », sont versées dans historique_modification comme les autres (serveur/historique.mjs#historiser) : leur lot compte alors comme livré. Ne pas les y verser laisserait un lot sans effet
 * repartir à chaque mise à jour, et prendre effet le jour où les règles auraient son mot-clé (une étiquette d'avant 0056 reposée) ; le schéma ne permet
 * pas non plus de les marquer à part (modification.detail est NULL pour une intégrée).
 * Fabriqué au début de chaque passe (base dans l'état des règles), comme les autres adaptateurs.
 */
function ancienneEcritureDuGlossaire(db) {
  const sautees = new Set(); // lignes (« table\u0000clé ») dont une écriture a été sautée : leurs modifications suivantes le sont aussi
  const motsClesSautes = new Set(); // mots-clés dont la création a été sautée
  const creesParLeJournal = new Set(); // mots-clés insérés par une écriture gardée
  const lignesCreees = new Set(); // lignes de page_tag insérées par une écriture gardée
  const existe = (id) => typeof id === 'string' && (Boolean(motCleAncien(db, id)) || creesParLeJournal.has(id));
  // un lot d'avant la 0056 nomme un mot-clé par son écriture ou son id, alors égaux pour ceux dont le site se sert (leur nom, l'ancien id texte :
  // lib/mots-cles.mjs#RAISONS_DES_MOTS_CLES_PROTEGES, décision R195)
  const libre = (cle) => !RAISONS_DES_MOTS_CLES_PROTEGES.has(cle);
  const sansEffet = (m, k) => {
    sautees.add(k);
    const { aCreer: _, ...reste } = m;
    return { ...reste, sansEffet: true };
  };
  return (m) => {
    if (m.table_nom !== 'mot_cle' && m.table_nom !== 'page_tag') return m;
    const k = `${m.table_nom}\u0000${m.cle}`;
    // une insertion commence une nouvelle vie de sa ligne (la ligne sautée n'a jamais existé) : jugée pour elle-même
    if (m.operation === 'inserer') sautees.delete(k);
    if (sautees.has(k)) return sansEffet(m, k);
    const apres = jsonOuNull(m.apres);
    if (m.table_nom === 'mot_cle') {
      const id = jsonOuNull(m.cle)?.id;
      if (m.operation === 'inserer' && apres) {
        // une insertion d'après la migration 0136 n'écrit ni nom ni définition (ils vivent sur son élément : sa page, son sort, son repère) : elle n'est
        // pas d'avant la 0056, qui écrivait toujours le libellé
        const avant0136 = 'libelle' in apres || 'libelle_cle' in apres;
        if (avant0136 && !('description' in apres) && libre(apres.libelle_cle ?? normalize(apres.libelle ?? ''))) {
          motsClesSautes.add(id);
          return sansEffet(m, k);
        }
        // un mot-clé créé d'après 0056 (ou dont le site se sert) : un autre que celui qu'un lot d'avant a pu faire sauter sous le même id (un rejeu
        // rejoue les deux), ses suites et ses étiquettes comptent
        motsClesSautes.delete(id);
        creesParLeJournal.add(id);
        return m;
      }
      if (motsClesSautes.has(id)) return sansEffet(m, k);
      return m;
    }
    if (m.operation === 'supprimer' || typeof apres?.tag_id !== 'string') return m;
    const tag = apres.tag_id;
    // le mot-clé que la forme d'avant 0043 fait créer (ancienneEcritureDesMotsCles : `aCreer`) dit son écriture
    const aCreer = (m.aCreer ?? []).find((c) => c.table === 'mot_cle' && c.valeurs.id === tag)?.valeurs;
    const absentEtLibre = !existe(tag) && libre(aCreer?.libelle_cle ?? tag);
    if (motsClesSautes.has(tag) || (absentEtLibre && (m.operation === 'inserer' || aCreer))) {
      if (aCreer) motsClesSautes.add(tag);
      return sansEffet(m, k);
    }
    if (m.operation === 'modifier') {
      const avant = jsonOuNull(m.avant);
      const ligneRetiree = !lignesCreees.has(k) && !lireLigne(db, 'page_tag', jsonOuNull(m.cle)) && typeof avant?.tag_id === 'string' && !existe(avant.tag_id)
        && libre(avant.tag_id);
      if (ligneRetiree) return sansEffet(m, k);
    } else lignesCreees.add(k);
    return m;
  };
}

/**
 * Le coût d'un sort noté par un lot d'avant la migration 0063 (décision R105 : « Coût » et « Coût secondaire »), écrit en une case comme le classeur
 * (« 12 + 3 âmes ») : rejoué en deux colonnes par la règle de la migration (lib/sort-cout.mjs#repartirLeCout), son `avant` (la ligne des règles est
 * répartie de même) comme son `apres`, et leurs colonnes typées relues (analyserCout) ; un coût qui ne se répartit pas (l'un des 26 que le propriétaire
 * a tranchés depuis : décision R106, migration 0065) reste tel quel, sans coût secondaire, et passe en conflit si la base n'a plus son `avant`. Rien
 * n'est perdu ni deviné : « 12 + 3 âmes » → « 14 » retire bien le coût secondaire. Un lot noté
 * depuis écrit les deux colonnes (le service refuse un second coût dans « Coût ») : il passe tel quel. Rend l'adaptateur de edition-journal.mjs#rejouer.
 */
function ancienneEcritureDuCout() {
  const enDeux = (valeurs) => {
    const r = repartirLeCout(valeurs.cout_brut) ?? { cout_brut: valeurs.cout_brut, cout_secondaire: null };
    Object.assign(valeurs, r, analyserCout(r.cout_brut, r.cout_secondaire));
  };
  return (m) => {
    if (m.table_nom !== 'sort' || m.operation !== 'modifier') return m;
    const avant = jsonOuNull(m.avant);
    const apres = jsonOuNull(m.apres);
    if (!avant || !apres || !('cout_brut' in avant) || !('cout_brut' in apres) || 'cout_secondaire' in avant || 'cout_secondaire' in apres) return m;
    if (!repartirLeCout(avant.cout_brut) && !repartirLeCout(apres.cout_brut)) return m;
    enDeux(avant);
    enDeux(apres);
    return { ...m, avant: JSON.stringify(avant), apres: JSON.stringify(apres) };
  };
}

/**
 * Les modifications de page_tag notées avant la migration 0043 (journal du site de dev encore en attente quand la livraison arrive, lot figé, journal
 * exporté) : leur colonne `libelle` n'existe plus (l'écriture vit dans le vocabulaire mot_cle) et leur `tag_id` peut viser un mot-clé que le vocabulaire
 * n'a pas (une spécialité créée ou renommée sur le site) — sans quoi tout le lot passait « conflit » et ses créations disparaissaient. Rend l'adaptateur
 * de edition-journal.mjs#rejouer, fabriqué au début de chaque passe (base dans l'état des règles, sans les lots en conflit) : la modification lue
 * sans `libelle` (le journal stocké ne change pas : un autre rejeu, celui de la restauration, en a besoin), et le mot-clé manquant
 * retrouvé par son écriture ou à créer, comme tools/db/maverick.py#mot_cle (id noté, -2… s'il a déjà servi dans l'historique ; le journal en attente
 * ne cite cet id que parce que ce mot-clé y est créé ici : un renommage, une fusion notés depuis visent cette création). Il est créé (`aCreer`) dans
 * chaque lot qui le pose, s'il manque : par le premier qui passe, avec son écriture — même si la ligne de page_tag est retirée ensuite (le site de
 * dev l'a eu : un mot-clé, une fiche de don créés depuis s'en servent) —, annulé avec un lot en conflit, jamais noté au journal, et jamais retiré
 * ensuite (son id et son écriture ne resservent pas à un autre mot-clé). Un lot en conflit est écarté du rejeu (point fixe de rejouer) : l'écriture
 * et l'id ne dépendent que des lots qui passent, comme à la reconstruction suivante.
 */
function ancienneEcritureDesMotsCles(db) {
  const ids = new Map(); // libelle_cle → id du mot-clé à créer
  const parTag = new Map(); // tag_id noté → id prévu (une modification suivante de la même ligne de page_tag le cite dans `avant`)
  const employe = (x) => tableExiste(db, 'historique_modification')
    && Boolean(db.prepare("SELECT 1 FROM historique_modification WHERE table_nom = 'mot_cle' AND json_extract(cle, '$.id') = ?").get(x));
  return (m) => {
    if (m.table_nom !== 'page_tag') return m;
    const avant = jsonOuNull(m.avant);
    const apres = jsonOuNull(m.apres);
    if (!(avant && 'libelle' in avant) && !(apres && 'libelle' in apres)) return m;
    const libelle = typeof apres?.libelle === 'string' ? apres.libelle : null;
    if (avant) delete avant.libelle;
    if (apres) delete apres.libelle;
    if (typeof avant?.tag_id === 'string' && parTag.has(avant.tag_id) && !motCleAncien(db, avant.tag_id)) avant.tag_id = parTag.get(avant.tag_id);
    let aCreer = null;
    if (typeof apres?.tag_id === 'string' && !motCleAncien(db, apres.tag_id)) {
      const texte = libelle ?? apres.tag_id;
      const cle = normalize(texte);
      // l'écriture d'un mot-clé des règles (sa clé, migration 0113) : son id entier, que ancienneEcritureDesIds garde
      const ecrit = db.prepare(`SELECT id FROM mot_cle WHERE ${structure(db, 'mot_cle').colonnes.includes('cle') ? 'cle' : 'libelle_cle'} = ?`).get(cle);
      if (ecrit) apres.tag_id = ecrit.id;
      else {
        if (!ids.has(cle)) {
          const pris = new Set(ids.values());
          let id = apres.tag_id;
          for (let n = 2; motCleAncien(db, id) || employe(id) || pris.has(id); n += 1) id = `${apres.tag_id}-${n}`;
          ids.set(cle, id);
        }
        const id = ids.get(cle);
        parTag.set(apres.tag_id, id);
        apres.tag_id = id;
        aCreer = [{ table: 'mot_cle', valeurs: { id, libelle: texte, libelle_cle: cle } }];
      }
    }
    return { ...m, avant: avant && JSON.stringify(avant), apres: apres && JSON.stringify(apres), ...(aCreer ? { aCreer } : {}) };
  };
}

/**
 * Un lot noté avant la migration 0113 (ids texte des mots-clés, `libelle_cle`, abréviation ; décisions R232, R233), lu dans la forme d'aujourd'hui
 * (adaptateur de edition-journal.mjs#rejouer, le dernier des mots-clés : les adaptateurs d'avant, 0043, 0056, 0090, 0098, écrivent encore des ids
 * texte, motCleAncien) :
 *   - un ancien id texte devient l'id entier de la correspondance de la migration (registreDes0113), dans la clé d'une ligne de mot_cle, et dans
 *     `avant` et `apres` (mot_cle.id, page_tag.tag_id) ; un mot-clé que le lot crée (absent de la
 *     correspondance) reçoit l'id suivant (le même pour tout le rejeu : `crees`), ses lignes `aCreer` comprises ;
 *   - `libelle_cle` disparaît (la clé est recalculée : une insertion reçoit `cle` = le slug de son libellé, la règle d'un mot-clé sans homonyme) ;
 *   - une balise `{{ancien id…}}` d'un texte (toute table, `avant` et `apres`) cite la clé courante du mot-clé (la clé d'avant la 0113 était l'id : les
 *     13 races « orios » → « orios-race », « pp » → « pierre-precieuse ») ; une ref qui est déjà une clé courante reste ;
 *   - l'abréviation (colonne retirée par la 0115, devenue un synonyme) : une modification qui en écrit une autre que les synonymes du mot-clé est une
 *     forme sans équivalent (`conflit`, choix 2 seul à la résolution), retirée sinon.
 * Une modification d'après la 0113 (ids entiers) passe telle quelle. Une clé qu'une ligne de `mot_cle` du journal a écrite, lue dans l'ordre du rejeu, est une clé du moment
 * et plus un ancien id, même si elle s'écrit comme lui (R309 : « Caractéristiques », #56, reprend la clé `caracteristiques`, son id d'avant la 0113) : elle ne se traduit
 * plus, sinon le rejeu défait la réécriture de ses balises. Limite admise (réponse du leader-technique, 2026-11-08) : avant cette ligne, la traduction se lit dans les règles
 * du début du rejeu.
 */
export function ancienneEcritureDesIds(db) {
  const registre = registreDes0113();
  if (!registre || !tableExiste(db, 'mot_cle') || !structure(db, 'mot_cle').colonnes.includes('cle')) return (m) => m;
  const crees = new Map(); // ancien id texte d'un mot-clé que le journal crée → id entier
  let prochain = null;
  const idDe = (x, { creer = false } = {}) => {
    if (typeof x !== 'string') return x;
    if (registre.has(x)) return registre.get(x);
    if (crees.has(x)) return crees.get(x);
    if (!creer) return x;
    prochain ??= idSuivant(db, 'mot_cle', { plancher: plancherDesIdsDeMotsCles(), monter: false }); // calculé seulement : le journal rejoué n'écrit pas ici
    crees.set(x, prochain);
    prochain += 1;
    return crees.get(x);
  };
  const clesDuJournal = new Set(); // les clés écrites par les lignes de mot_cle déjà lues
  const cleCourante = (ref) => {
    if (clesDuJournal.has(ref) || db.prepare('SELECT 1 FROM mot_cle WHERE cle = ?').get(ref)) return null;
    const id = registre.get(ref) ?? crees.get(ref);
    return id === undefined ? null : lireLigne(db, 'mot_cle', { id })?.cle ?? null;
  };
  const textes = (t) => {
    if (typeof t !== 'string' || !t.includes('{{')) return t;
    let sortie = '';
    let fin = 0;
    for (const b of lireBalises(t)) {
      const cle = cleCourante(b.ref);
      if (!cle) continue;
      sortie += `${t.slice(fin, b.debut)}{{${cle}${b.brut.slice(2 + b.brut.slice(2).indexOf(b.ref) + b.ref.length)}`;
      fin = b.fin;
    }
    return fin === 0 ? t : sortie + t.slice(fin);
  };
  const ETIQUETTES = { page_tag: 'tag_id', sort_mot_cle: 'mot_cle_id' };
  /** Une ligne notée (avant, apres, clé, valeurs d'`aCreer`), ses ids et ses balises dans la forme d'aujourd'hui. */
  const ligneDAujourdhui = (table, ligne, { creer = false } = {}) => {
    if (!ligne || typeof ligne !== 'object') return ligne;
    const sortie = {};
    for (const [c, v] of Object.entries(ligne)) {
      if (table === 'mot_cle' && c === 'id') sortie.id = idDe(v, { creer });
      else if (ETIQUETTES[table] === c) sortie[c] = idDe(v);
      else if (table === 'mot_cle' && c === 'libelle_cle') continue;
      else sortie[c] = typeof v === 'string' ? textes(v) : v;
    }
    return sortie;
  };
  return (m) => {
    if (m.table_nom === 'mot_cle' && m.operation !== 'supprimer') {
      const ecrite = jsonOuNull(m.apres)?.cle;
      if (typeof ecrite === 'string') clesDuJournal.add(ecrite);
    }
    const ancienne = (x) => typeof x === 'string' && (x.includes('{{') || x.includes('"libelle_cle"') || x.includes('"abreviation"')
      || (m.table_nom in ETIQUETTES && /"(tag_id|mot_cle_id)":"/.test(x)) || (m.table_nom === 'mot_cle' && /"id":"/.test(x)));
    if (![m.cle, m.avant, m.apres].some(ancienne) && !m.aCreer?.some((c) => c.table === 'mot_cle' && typeof c.valeurs?.id === 'string')) return m;
    const adapte = { ...m };
    // les mots-clés à créer d'abord : l'étiquette qui les pose les cite par leur nouvel id
    if (m.aCreer) {
      adapte.aCreer = m.aCreer.map((c) => {
        if (c.table !== 'mot_cle') return c;
        const valeurs = ligneDAujourdhui('mot_cle', c.valeurs, { creer: true });
        if (typeof valeurs.libelle === 'string' && !valeurs.cle) valeurs.cle = normalize(valeurs.libelle);
        return { ...c, valeurs };
      });
    }
    const cle = jsonOuNull(m.cle);
    const avant = jsonOuNull(m.avant);
    const apres = jsonOuNull(m.apres);
    const creer = m.table_nom === 'mot_cle' && m.operation === 'inserer';
    // la clé d'une ligne de mot_cle nomme le mot-clé (celle d'une étiquette, page_tag, est la page et le rang ; sort_mot_cle ne s'écrit pas sur le site)
    const cleAdaptee = m.table_nom === 'mot_cle' ? ligneDAujourdhui(m.table_nom, cle, { creer }) : cle;
    const avantAdapte = ligneDAujourdhui(m.table_nom, avant);
    const apresAdapte = ligneDAujourdhui(m.table_nom, apres, { creer });
    if (m.table_nom === 'mot_cle') {
      for (const l of [avantAdapte, apresAdapte]) if (l && 'abreviation' in l) delete l.abreviation;
      if (creer && apresAdapte && typeof apresAdapte.libelle === 'string' && !apresAdapte.cle) apresAdapte.cle = normalize(apresAdapte.libelle);
      const abreviation = apres?.abreviation;
      if (typeof abreviation === 'string' && abreviation) {
        const synonymes = Number.isInteger(cleAdaptee?.id) ? synonymesDuMotCleNormalises(db, cleAdaptee.id) : [];
        if (!synonymes.includes(normalize(abreviation))) {
          adapte.conflit = `l’abréviation « ${abreviation} » est devenue un synonyme du mot-clé (migration 0115, décision R233) : elle se reporte sur le Glossaire`;
        }
      }
    }
    if (JSON.stringify(cleAdaptee) !== JSON.stringify(cle)) adapte.cle = JSON.stringify(cleAdaptee);
    if (avant && JSON.stringify(avantAdapte) !== JSON.stringify(avant)) adapte.avant = JSON.stringify(avantAdapte);
    if (apres && JSON.stringify(apresAdapte) !== JSON.stringify(apres)) adapte.apres = JSON.stringify(apresAdapte);
    return adapte;
  };
}

/** Les colonnes que la migration 0136 a retirées du mot-clé (ses champs logiques, lus sur son élément : serveur/edition-mots-cles.mjs#CHAMPS_DE_L_ELEMENT). */
const COLONNES_RETIREES_DU_MOT_CLE = Object.freeze(['libelle', 'url', 'description', 'couleur', 'icone']);
/** Champ logique d'un mot-clé → colonne de sa page (son nom et son adresse s'y lisent, ils ne s'y écrivent pas). */
const COLONNES_DE_LA_PAGE_DU_MOT_CLE = Object.freeze({ description: 'definition', couleur: 'couleur', icone: 'icone' });

/**
 * Un lot noté avant la migration 0136 (docs/chantier-retrait-des-colonnes.md, §6 : le journal n'est pas réécrit), lu dans la forme d'aujourd'hui (adaptateur
 * de edition-journal.mjs#rejouer, après ancienneEcritureDesIds, qui lit encore `libelle`) : le mot-clé n'est plus qu'un identifiant, son nom, son adresse, sa
 * définition, sa couleur et son icône vivent sur son élément (sa page, sinon son sort, sinon son repère), que l'adaptateur suit lui-même dans l'ordre du
 * journal (il lit toutes les lignes avant qu'aucune ne soit rejouée) : la base au départ, puis chaque ligne de `page` ou de `sort` qui écrit `mot_cle_id`.
 *   - une insertion perd les colonnes retirées et crée le repère du mot-clé (`aCreer`, avec ces valeurs) s'il n'a ni page ni sort ; de même un mot-clé que
 *     ancienneEcritureDesMotsCles fait créer ;
 *   - une modification : d'un mot-clé à repère, elle vise son repère ; d'un mot-clé de page ou de sort, son nom et son adresse (une copie) sont sans
 *     effet, sa définition, sa couleur et son icône visent la page ou le sort ; une modification qui mêle une colonne retirée et une autre n'a pas
 *     d'équivalent (`conflit`) ;
 *   - une suppression : `avant` réduit aux colonnes en place (sa ligne n'a plus les autres), son nom et sa définition gardés à part (`motCleRetire`) pour
 *     balisesRetireesParLeLot ; son repère part avec lui par la cascade du schéma ;
 *   - une modification d'un repère (forme d'aujourd'hui) dont le mot-clé a, depuis, une page ou un sort (versLElementDuRepere) : la même règle qu'une
 *     modification du mot-clé, son nom et son adresse sans effet, sa définition, sa couleur et son icône vers la page ou le sort.
 * Sur une base d'avant la migration 0136 : rien n'est adapté.
 */
export function ancienneEcritureDesColonnesDuMotCle(db) {
  if (!nomSurLElement(db)) return (m) => m;
  // l'élément de chaque mot-clé : ses pages et ses sorts, et ce qui les porte
  const pagesDe = new Map();
  const sortsDe = new Map();
  const porteur = new Map(); // « page\u0000id » ou « sort\u0000id » → mot_cle_id
  const poser = (table, id, motCle) => {
    const k = `${table}\u0000${id}`;
    const ancien = porteur.get(k);
    if (ancien !== undefined) (table === 'page' ? pagesDe : sortsDe).get(ancien)?.delete(id);
    if (motCle === null || motCle === undefined) {
      porteur.delete(k);
      return;
    }
    porteur.set(k, motCle);
    const parMotCle = table === 'page' ? pagesDe : sortsDe;
    if (!parMotCle.has(motCle)) parMotCle.set(motCle, new Set());
    parMotCle.get(motCle).add(id);
  };
  for (const table of ['page', 'sort']) {
    if (!structure(db, table).colonnes.includes('mot_cle_id')) continue;
    for (const l of db.prepare(`SELECT id, mot_cle_id FROM "${table}" WHERE mot_cle_id IS NOT NULL ORDER BY id`).all()) poser(table, l.id, l.mot_cle_id);
  }
  const elementDe = (id) => {
    const [page] = pagesDe.get(id) ?? [];
    if (page !== undefined) return { table: 'page', id: page };
    const [sort] = sortsDe.get(id) ?? [];
    return sort !== undefined ? { table: 'sort', id: sort } : { table: 'repere', id };
  };
  const retirees = (l) => (l && typeof l === 'object' ? COLONNES_RETIREES_DU_MOT_CLE.filter((c) => c in l) : []);
  const sans = (l) => Object.fromEntries(Object.entries(l).filter(([c]) => !COLONNES_RETIREES_DU_MOT_CLE.includes(c)));
  const repereDe = (id, l) => ({ mot_cle_id: id, nom: l.libelle ?? l.cle, adresse: l.url ?? null, definition: l.description ?? null, couleur: l.couleur ?? null, icone: l.icone ?? null });
  const renommer = (l, colonnes) => (l ? Object.fromEntries(Object.entries(l).filter(([c]) => colonnes[c]).map(([c, v]) => [colonnes[c], v])) : l);
  const enJson = (l) => (l === null || l === undefined ? null : JSON.stringify(l));
  /**
   * Une modification du repère d'un mot-clé qui a, depuis, une page ou un sort (le repère est parti : C0) : comme une modification ancienne du
   * mot-clé, son nom et son adresse sont sans effet (ils se lisent sur l'élément, qui a son propre historique), sa définition, sa couleur et son icône
   * visent la page ou le sort.
   */
  const versLElementDuRepere = (m) => {
    const id = jsonOuNull(m.cle)?.mot_cle_id;
    const e = elementDe(id);
    if (e.table === 'repere') return m;
    const apres = jsonOuNull(m.apres) ?? {};
    const colonnes = Object.keys(apres).filter((c) => c === 'definition' || c === 'couleur' || c === 'icone');
    if (!colonnes.length) return { ...m, sansEffet: true };
    const garder = (l) => (l ? Object.fromEntries(colonnes.filter((c) => c in l).map((c) => [c, l[c]])) : l);
    return { ...m, table_nom: e.table, cle: JSON.stringify({ id: e.id }), avant: enJson(garder(jsonOuNull(m.avant))), apres: enJson(garder(apres)) };
  };
  return (m) => {
    // le suivi des éléments : une page ou un sort qui reçoit, change ou perd son mot-clé
    if (m.table_nom === 'page' || m.table_nom === 'sort') {
      const cle = jsonOuNull(m.cle);
      const apres = jsonOuNull(m.apres);
      if (m.operation === 'supprimer') poser(m.table_nom, cle?.id, null);
      else if (apres && 'mot_cle_id' in apres) poser(m.table_nom, cle?.id, apres.mot_cle_id);
      return m;
    }
    if (m.table_nom === 'repere' && m.operation === 'modifier') return versLElementDuRepere(m);
    if (m.table_nom !== 'mot_cle') {
      // un mot-clé que la forme d'avant la 0043 fait créer (ancienneEcritureDesMotsCles) : sans page ni sort, il naît avec son repère
      if (!m.aCreer?.some((c) => c.table === 'mot_cle' && retirees(c.valeurs).length)) return m;
      return {
        ...m,
        aCreer: m.aCreer.flatMap((c) => (c.table === 'mot_cle' && retirees(c.valeurs).length
          ? [{ table: 'mot_cle', valeurs: sans(c.valeurs) }, { table: 'repere', valeurs: repereDe(c.valeurs.id, c.valeurs) }] : [c])),
      };
    }
    const id = jsonOuNull(m.cle)?.id;
    const avant = jsonOuNull(m.avant);
    const apres = jsonOuNull(m.apres);
    if (m.operation === 'inserer') {
      if (!retirees(apres).length) return m;
      const repere = elementDe(id).table === 'repere' ? [{ table: 'repere', valeurs: repereDe(id, apres) }] : [];
      // le mot-clé d'abord, puis son repère (aCreer est inséré avant la ligne : les clés étrangères sont coupées ou différées au rejeu)
      return { ...m, apres: enJson(sans(apres)), aCreer: [...(m.aCreer ?? []), ...repere] };
    }
    if (m.operation === 'supprimer') {
      pagesDe.delete(id);
      sortsDe.delete(id);
      if (!retirees(avant).length) return m;
      return { ...m, avant: enJson(sans(avant)), motCleRetire: { libelle: avant.libelle ?? null, description: avant.description ?? null } };
    }
    const ecrites = retirees(apres);
    if (!ecrites.length) return m;
    if (Object.keys(apres).length !== ecrites.length) {
      return { ...m, conflit: 'cette modification du mot-clé mêle son nom, son adresse, sa définition, sa couleur ou son icône (portés depuis par son élément, migration 0136) à une autre colonne : elle se refait sur le site' };
    }
    const e = elementDe(id);
    if (e.table === 'repere') return { ...m, table_nom: 'repere', cle: JSON.stringify({ mot_cle_id: id }), avant: enJson(renommer(avant, COLONNES_DU_REPERE)), apres: enJson(renommer(apres, COLONNES_DU_REPERE)) };
    // son nom et son adresse se lisent sur sa page ou son sort : l'ancienne écriture n'en était que la copie
    const portes = Object.keys(apres).filter((c) => COLONNES_DE_LA_PAGE_DU_MOT_CLE[c]);
    if (!portes.length) return { ...m, sansEffet: true };
    const garder = Object.fromEntries(portes.map((c) => [c, COLONNES_DE_LA_PAGE_DU_MOT_CLE[c]]));
    return { ...m, table_nom: e.table, cle: JSON.stringify({ id: e.id }), avant: enJson(renommer(avant, garder)), apres: enJson(renommer(apres, garder)) };
  };
}

/**
 * Un lot noté avant la migration 0137 (docs/chantier-type-et-synonymes.md, §4 : le journal n'est pas réécrit), lu dans la forme d'aujourd'hui (adaptateur de
 * edition-journal.mjs#rejouer, après ancienneEcritureDesColonnesDuMotCle) : le type d'un mot-clé est sa colonne `categorie_id`, ses synonymes se tiennent sur
 * son élément. Le type que le journal suit lui-même, dans l'ordre (la base au départ, puis chaque ligne lue) :
 *   - une insertion de mot_cle sans type prend celui que son lot lui pose ensuite (ses lignes de mot_cle_categorie, dans l'ordre, ce qui reste de leurs ajouts et
 *     retraits) ; sans aucun, ou pour un mot-clé que ancienneEcritureDesMotsCles fait créer sans type, le lot est en conflit (« sans type ») : le mot-clé ne peut plus naître sans ;
 *   - une ligne de mot_cle_categorie posée devient un changement de `mot_cle.categorie_id` (de son type du moment au sien : un type autre que le sien le remplace, un
 *     mot-clé n'en a qu'un) ; celle qui pose le type en place, ou d'un mot-clé que la base n'a plus, est sautée (`sansEffet`, jamais un refus : R291) ; une ligne
 *     retirée est sautée aussi (le type d'un mot-clé ne se retire pas : un autre l'a remplacé, ou il part avec le mot-clé) ;
 *   - une ligne de mot_cle_synonyme devient une ligne de `synonyme` (même id, même écriture, même rang) sur l'élément du mot-clé d'aujourd'hui (sa page, son sort, sinon
 *     son repère ; le repère d'un mot-clé que le journal crée) ; un synonyme d'un mot-clé qui n'a plus d'élément est sauté ; `mot_cle_id` d'une modification n'a plus de sens
 *     (sauté, ou toute la modification si elle ne portait que lui).
 * Sur une base d'avant la migration 0137 : rien n'est adapté.
 */
export function ancienneEcritureDuTypeEtDesSynonymes(db) {
  if (!typeEnColonne(db) || !tableExiste(db, 'synonyme')) return (m) => m;
  const types = new Map(); // mot-clé → son type d'après les lignes déjà lues (null : absent)
  const crees = new Set(); // les mots-clés que le journal crée
  const typeDe = (id) => {
    if (!types.has(id)) types.set(id, Number.isInteger(id) ? db.prepare('SELECT categorie_id FROM mot_cle WHERE id = ?').get(id)?.categorie_id ?? null : null);
    return types.get(id);
  };
  /** Le type que le lot `lot` pose au mot-clé `id` qu'il crée : ce qui reste, dans l'ordre, de ses lignes de mot_cle_categorie ajoutées puis retirées. */
  const typeDeLaCreation = (lot, id) => {
    if (!tableExiste(db, 'modification')) return null;
    const posees = [];
    for (const r of db.prepare("SELECT operation, cle FROM modification WHERE lot_id = ? AND table_nom = 'mot_cle_categorie' ORDER BY rang").all(lot)) {
      const k = jsonOuNull(r.cle);
      if (k?.mot_cle_id !== id) continue;
      if (r.operation === 'inserer') posees.push(k.categorie_id);
      else if (r.operation === 'supprimer' && posees.includes(k.categorie_id)) posees.splice(posees.indexOf(k.categorie_id), 1);
    }
    return posees[0] ?? null;
  };
  const elementDe = (id) => {
    if (crees.has(id)) return { repere_id: id };
    const e = elementDuSynonyme(db, id);
    return e ? Object.fromEntries(Object.entries(e).filter(([, v]) => v !== null)) : null;
  };
  /** Le type de « race hybride » (R220 (2)), que le service crée avec la première race hybride : celui du mot-clé « race » (motCleDe), ou null. */
  const typeDeLaRaceHybride = () => db.prepare('SELECT categorie_id FROM mot_cle WHERE id = ?').get(idDuProtege('race'))?.categorie_id ?? null;
  const sansMotCle = (l) => (l && typeof l === 'object' ? Object.fromEntries(Object.entries(l).filter(([c]) => c !== 'mot_cle_id')) : l);
  const enJson = (l) => (l === null || l === undefined ? null : JSON.stringify(l));
  return (m) => {
    if (m.sansEffet || m.conflit) return m;
    // un mot-clé que la forme d'avant la 0043 fait créer (avec n'importe quelle ligne : une étiquette, page_tag) : « race hybride » prend le type que le service lui
    // donne, un autre n'a pas de type à recevoir
    if (m.aCreer?.some((c) => c.table === 'mot_cle' && !('categorie_id' in (c.valeurs ?? {})))) {
      let sansType = false;
      const aCreer = m.aCreer.map((c) => {
        if (c.table !== 'mot_cle' || 'categorie_id' in (c.valeurs ?? {})) return c;
        const type = c.valeurs?.cle === 'race-hybride' ? typeDeLaRaceHybride() : null;
        if (type === null) sansType = true;
        return type === null ? c : { ...c, valeurs: { ...c.valeurs, categorie_id: type } };
      });
      if (sansType) return { ...m, conflit: 'le mot-clé que cette écriture fait créer n’a pas de type, qu’il a toujours depuis la migration 0137' };
      m = { ...m, aCreer };
    }
    const cle = jsonOuNull(m.cle);
    // une page ou un sort retiré, ou qui change de mot-clé : ses synonymes passent sur le nouvel élément du mot-clé (mis de côté avant la ligne, remis après le
    // lot : serveur/edition-journal.mjs, `deCote` et `remettreLesSynonymes`) au lieu de partir en cascade ou de rester sur un élément qui n'est plus le sien
    if (m.table_nom === 'page' || m.table_nom === 'sort') {
      const nouveau = jsonOuNull(m.apres);
      if (m.operation === 'supprimer' || (m.operation === 'modifier' && nouveau && 'mot_cle_id' in nouveau)) {
        return { ...m, deCote: { table: m.table_nom, id: cle?.id, vers: m.operation === 'supprimer' ? null : nouveau.mot_cle_id } };
      }
      return m;
    }
    if (m.table_nom === 'mot_cle') {
      const id = cle?.id;
      const apres = jsonOuNull(m.apres);
      if (m.operation === 'supprimer') {
        types.set(id, null);
        crees.delete(id);
      } else if (m.operation === 'inserer') {
        crees.add(id);
        if (apres && !('categorie_id' in apres)) {
          const type = typeDeLaCreation(m.lot_id, id) ?? (apres.cle === 'race-hybride' ? typeDeLaRaceHybride() : null);
          types.set(id, type);
          if (type === null) return { ...m, conflit: 'ce mot-clé naît sans type, qu’il a toujours depuis la migration 0137' };
          return { ...m, apres: JSON.stringify({ ...apres, categorie_id: type }) };
        }
        types.set(id, apres?.categorie_id ?? null);
      } else if (apres && 'categorie_id' in apres) types.set(id, apres.categorie_id);
      return m;
    }
    if (m.table_nom === 'mot_cle_categorie') {
      const id = cle?.mot_cle_id;
      const type = cle?.categorie_id;
      const courant = typeDe(id);
      if (m.operation === 'supprimer' || courant === null || courant === type) return { ...m, sansEffet: true };
      types.set(id, type);
      return { ...m, table_nom: 'mot_cle', cle: JSON.stringify({ id }), operation: 'modifier', avant: JSON.stringify({ categorie_id: courant }), apres: JSON.stringify({ categorie_id: type }) };
    }
    if (m.table_nom === 'mot_cle_synonyme') {
      const apres = jsonOuNull(m.apres);
      if (m.operation === 'inserer') {
        const element = elementDe(apres?.mot_cle_id);
        if (!element) return { ...m, sansEffet: true };
        return { ...m, table_nom: 'synonyme', apres: JSON.stringify({ ...sansMotCle(apres), ...element }) };
      }
      const adapte = { ...m, table_nom: 'synonyme', avant: enJson(sansMotCle(jsonOuNull(m.avant))), apres: enJson(sansMotCle(apres)) };
      if (m.operation === 'modifier' && !Object.keys(sansMotCle(apres) ?? {}).length) return { ...m, sansEffet: true };
      return adapte;
    }
    return m;
  };
}

/**
 * Un lot noté avant la migration 0144 (chantier 1 de la correction de la base : la table `magie_role` et les colonnes `dieu.dans_liste_magie`,
 * `invocation.tableau_titre`, `invocation.tableau_sort_id` et `classe.chose_a_savoir_lien`, jamais renseignées, retirées), lu dans la forme d'aujourd'hui
 * (adaptateur de edition-journal.mjs#rejouer ; jamais un refus, R291) : une ligne de `magie_role` est sautée (`sansEffet` : « intégrée », rien d'écrit) ; une
 * colonne retirée est ôtée de l'`avant` et de l'`apres` d'une ligne de sa table, et la modification qui ne portait qu'elle est sautée. Une colonne absente de
 * la base seulement : sur une base d'avant la 0144, rien n'est adapté.
 */
export function ancienneEcritureDuMenage0144(db) {
  const retiree = (table, colonne) => tableExiste(db, table) && !structure(db, table).colonnes.includes(colonne);
  const sans = (l, colonnes) => (l && typeof l === 'object' ? Object.fromEntries(Object.entries(l).filter(([c]) => !colonnes.includes(c))) : l);
  const enJson = (l) => (l === null || l === undefined ? null : JSON.stringify(l));
  // une capacité, une attaque, leurs valeurs et types, notés avant la migration 0154 : la clé d'alors (carte et rang) est traduite AVANT que les colonnes retirées
  // (`monstre_id`, `rang`, `attaque_rang` : COLONNES_DE_CONTENU_RETIREES) ne soient ôtées, sinon le parent de la ligne se perdrait (lib/lignes-d-avant-0154.mjs)
  const cleDuParent = { monstre_attaque_type: 'attaque_id', monstre_capacite_valeur: 'capacite_id', monstre_attaque: 'id', monstre_capacite: 'id' };
  const traduire = (m) => {
    const colonne = cleDuParent[m.table_nom];
    if (!colonne || !tableExiste(db, m.table_nom) || !structure(db, m.table_nom).colonnes.includes(colonne)) return m;
    const vers = (texte, cle = false) => (texte === null || texte === undefined ? texte : enJson(ligneDAujourdhui(m.table_nom, jsonOuNull(texte), { cle })));
    return { ...m, cle: vers(m.cle, true), avant: vers(m.avant), apres: vers(m.apres) };
  };
  return (m0) => {
    const m = ecritureDAvant0170(db, ecritureDAvant0166(db, traduire(ecritureDAvant0163(ecritureDAvant0178(m0))))); // la 0166 : ethnie.descriptif d'une ethnie à don lu sur race_don.texte, case dérivée du tableau sautée (lib/lignes-d-avant-0166.mjs) ; la 0163 : race_onglet et race_magie_onglet lues sur race et race_magie.rang_onglet (lib/lignes-d-avant-0163.mjs)
    // la 0155 : amelioration_total (la ligne TOTAL, désormais calculée : R380) est sautée de la même façon ; la colonne page_id des niveaux part par COLONNES_DE_CONTENU_RETIREES
    // la 0159 : page_entite (la vue v_page_entite la recalcule de la structure) est sautée de la même façon
    if (m.table_nom === 'magie_role' || m.table_nom === 'amelioration_total' || estUneTableRetiree0159(m.table_nom)) return tableExiste(db, m.table_nom) ? m : { ...m, sansEffet: true };
    // la 0167 : une part de maîtrise d'arme citée par sa clé d'avant (source_id, rang), une ligne de maitrise_arme_part_famille (retirée) : dérivées du texte de
    // leur classe ou de leur don, que le lot note aussi ; sautées comme page_entite, le service refait les sources du lot (lib/lignes-d-avant-0167.mjs)
    if (estUneLigneDAvant0167(m.table_nom, jsonOuNull(m.cle)) && (m.table_nom === 'maitrise_arme_part_famille' ? !tableExiste(db, m.table_nom) : retiree(m.table_nom, 'source_id'))) return { ...m, sansEffet: true };
    const retirees = (COLONNES_DE_CONTENU_RETIREES[m.table_nom] ?? []).filter((c) => retiree(m.table_nom, c));
    if (!retirees.length) return m;
    const avant = jsonOuNull(m.avant);
    const apres = jsonOuNull(m.apres);
    if (![avant, apres].some((l) => l && retirees.some((c) => c in l))) return m;
    const apresSans = sans(apres, retirees);
    if (m.operation === 'modifier' && !Object.keys(apresSans ?? {}).length) return { ...m, sansEffet: true };
    return { ...m, avant: enJson(sans(avant, retirees)), apres: enJson(apresSans) };
  };
}
// (la tête rendue par ce menage peut porter `suite` : voir lib/lignes-d-avant-0166.mjs ; adaptateurDuJournal la sépare)

/**
 * Après chaque lot rejoué (`apresLeLot` de rejouerLeJournal, décision B3-6 du chantier 4) : un mot-clé auquel le lot a donné une page ou un sort (`page` ou
 * `sort` qui écrit `mot_cle_id` : un lot ancien qui ancre un mot-clé à repère) perd son repère, dont la définition, la couleur et l'icône passent sur la
 * page ou le sort (serveur/edition-mots-cles.mjs#reprendreLeRepere, par écriture brute). Rend ces
 * écritures comme des modifications rejouées ({ …, reperes: true }), pour `tablesCompletees`.
 */
function reperesReprisParLeLot(db, lot) {
  if (!nomSurLElement(db)) return [];
  const ecrites = [];
  for (const m of lot) {
    if ((m.table_nom !== 'page' && m.table_nom !== 'sort') || m.operation === 'supprimer' || m.sansEffet || m.conflit) continue;
    const motCle = jsonOuNull(m.apres)?.mot_cle_id;
    const cle = jsonOuNull(m.cle);
    if (!Number.isInteger(motCle) || !lireLigne(db, m.table_nom, cle)) continue;
    const note = (table, k, operation, avant, apres) => ecrites.push({ lot: m.lot_id, rang: m.rang, table, cle: k, operation, avant, apres, reperes: true });
    const brut = {
      modifier(table, k, valeurs) {
        const avant = lireLigne(db, table, k);
        db.prepare(`UPDATE "${table}" SET ${Object.keys(valeurs).map(q).map((c) => `${c} = ?`).join(', ')} WHERE ${Object.keys(k).map((c) => `${q(c)} = ?`).join(' AND ')}`)
          .run(...Object.values(valeurs), ...Object.values(k));
        note(table, k, 'modifier', Object.fromEntries(Object.keys(valeurs).map((c) => [c, avant?.[c] ?? null])), valeurs);
      },
      supprimer(table, k) {
        const avant = lireLigne(db, table, k);
        db.prepare(`DELETE FROM "${table}" WHERE ${Object.keys(k).map((c) => `${q(c)} = ?`).join(' AND ')}`).run(...Object.values(k));
        note(table, k, 'supprimer', avant, null);
      },
    };
    reprendreLeRepere(db, brut, motCle, { table: m.table_nom, id: cle.id });
  }
  return ecrites;
}

/** Les colonnes qui nomment un mot-clé dans la clé, `avant` et `apres` d'une trace, par table (migration 0113, section 7). */
const COLONNES_DES_MOTS_CLES_DES_TRACES = Object.freeze({ mot_cle: 'id', page_tag: 'tag_id', sort_mot_cle: 'mot_cle_id' });

/**
 * La trace d'une modification (ligne de `modification`, avant son versement dans historique_modification : serveur/historique.mjs#historiser) dans la forme d'aujourd'hui des mots-clés : un lot noté avant la migration 0113 nomme le mot-clé par son ancien id
 * texte et `libelle_cle` ; la trace, elle, doit le nommer par son id entier (décision R232 (1)) et dire `cle`, comme la migration l'a fait pour les
 * traces d'alors, sans quoi la ligne ne se retrouve plus (lib/historique-site.mjs). L'adaptateur du rejeu (ancienneEcritureDesIds) ne réécrit pas la
 * ligne notée : il ne lit le lot que pour le rejouer. Un ancien id se traduit comme `trouver_mot_cle` : par la correspondance de la 0113 (registre figé,
 * seul juge d'un ancien id), sinon par la clé d'un mot-clé que le lot a créé, sinon par une clé quittée ; un id inconnu (« cr », fondu par la 0090,
 * ou un mot-clé que le lot a supprimé) reste tel quel, comme la migration. Appelé après le rejeu : les mots-clés créés par le lot sont dans `db`.
 * Seules les trois tables de mots-clés sont touchées ; une trace d'après la 0113 (id entier) passe telle quelle. Rend `(m) => m`, `m` portant au
 * moins `table_nom`, `cle`, `avant`, `apres` (JSON texte ou null) ; une trace inchangée est rendue telle quelle.
 */
export function traceDAujourdhui(db) {
  if (!tableExiste(db, 'mot_cle') || !structure(db, 'mot_cle').colonnes.includes('cle')) return (m) => m;
  const registre = registreDes0113();
  const parCle = db.prepare('SELECT id FROM mot_cle WHERE cle = ?');
  const quittee = tableExiste(db, 'mot_cle_ancienne_cle') ? db.prepare('SELECT mot_cle_id AS id FROM mot_cle_ancienne_cle WHERE cle = ?') : null;
  const idDe = (x) => {
    if (typeof x !== 'string') return x;
    return registre?.get(x) ?? parCle.get(x)?.id ?? quittee?.get(x)?.id ?? x;
  };
  const ligne = (table, valeur) => {
    const o = jsonOuNull(valeur);
    if (!o || typeof o !== 'object') return valeur;
    const champ = COLONNES_DES_MOTS_CLES_DES_TRACES[table];
    const sortie = {};
    for (const [c, v] of Object.entries(o)) {
      if (c === champ) sortie[c] = idDe(v);
      else if (table === 'mot_cle' && c === 'libelle_cle') {
        if (!('cle' in o)) sortie.cle = v;
      }
      else sortie[c] = v;
    }
    const texte = JSON.stringify(sortie);
    return texte === JSON.stringify(o) ? valeur : texte;
  };
  return (m) => {
    if (!(m.table_nom in COLONNES_DES_MOTS_CLES_DES_TRACES)) return m;
    const adapte = { ...m, cle: ligne(m.table_nom, m.cle), avant: ligne(m.table_nom, m.avant), apres: ligne(m.table_nom, m.apres) };
    return adapte.cle === m.cle && adapte.avant === m.avant && adapte.apres === m.apres ? m : adapte;
  };
}

/** Les écritures normalisées des synonymes du mot-clé `id` (vide sans la table, migration 0115). */
const synonymesDuMotCleNormalises = (db, id) => (tableExiste(db, 'synonyme')
  ? db.prepare('SELECT libelle_cle FROM v_mot_cle_synonyme WHERE mot_cle_id = ?').all(id).map((s) => s.libelle_cle)
  : tableExiste(db, 'mot_cle_synonyme') ? db.prepare('SELECT libelle_cle FROM mot_cle_synonyme WHERE mot_cle_id = ?').all(id).map((s) => s.libelle_cle) : []);

/**
 * Décision R220 (2) : le mot-clé « race hybride » (TAG_RACE_HYBRIDE) qu'un lot noté avant la migration 0110 crée — son insertion notée (motCleDe, sans
 * `verrou`), ou le mot-clé à créer d'un lot d'avant la 0043 (`aCreer`, ancienneEcritureDesMotsCles) — l'est verrouillé au rejeu, comme motCleDe le
 * crée aujourd'hui. Ce seul id ; seulement sur une base qui a la colonne ; une écriture qui porte déjà `verrou` (notée depuis la 0110) ou sautée
 * (`sansEffet`) passe telle quelle. Rend l'adaptateur de edition-journal.mjs#rejouer.
 */
function raceHybrideVerrouillee(db) {
  const aLeVerrou = tableExiste(db, 'mot_cle') && structure(db, 'mot_cle').colonnes.includes('verrou');
  const visee = (c) => c.table === 'mot_cle' && c.valeurs?.id === TAG_RACE_HYBRIDE && !('verrou' in c.valeurs);
  return (m) => {
    if (!aLeVerrou || m.sansEffet) return m;
    if (m.table_nom === 'mot_cle' && m.operation === 'inserer' && jsonOuNull(m.cle)?.id === TAG_RACE_HYBRIDE) {
      const apres = jsonOuNull(m.apres);
      return apres && !('verrou' in apres) ? { ...m, apres: JSON.stringify({ ...apres, verrou: 1 }) } : m;
    }
    if (!m.aCreer?.some(visee)) return m;
    return { ...m, aCreer: m.aCreer.map((c) => (visee(c) ? { ...c, valeurs: { ...c.valeurs, verrou: 1 } } : c)) };
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Application d'un lot
// ---------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Les valeurs d'une modification, contrôlées (valeurDuChamp) et, pour un texte, sous leur forme canonique (texteAvecMotsClesCanoniques ; `avant` : la
 * ligne en place).
 */
function valeursValidees(ctx, table, valeurs, avant, colonnesPermises) {
  if (!valeurs || typeof valeurs !== 'object' || Array.isArray(valeurs)) throw refus(`${table} : valeurs attendues`);
  const modele = TABLES[table];
  const sortie = {};
  for (const [colonne, brute] of Object.entries(valeurs)) {
    const champ = modele.colonnes[colonne];
    if (!champ || (colonnesPermises && !colonnesPermises.includes(colonne))) throw refus(`${modele.libelle} : la colonne « ${colonne} » ne se modifie pas ici`);
    // le résumé, obligatoire pour une page d'un onglet, est facultatif pour une page de notion (vidé : NULL ; docs/chantier-pages-de-notion.md, §4)
    const facultatif = table === 'page' && colonne === 'resume' && champ.requis && avant && estUnePageDeNotion(ctx.db, avant.id);
    try {
      sortie[colonne] = valeurDuChamp(facultatif ? { ...champ, requis: false } : champ, brute);
    } catch (e) {
      if (e instanceof ErreurValeur) throw refus(`${modele.libelle} : ${e.message}`);
      throw e;
    }
    const quoi = `${modele.libelle} « ${champ.libelle} »`;
    const exemple = table === 'page' && avant?.statut === 'example';
    sortie[colonne] = texteSansLiens(ctx, champ, colonne, sortie[colonne], avant?.[colonne], quoi, { exemple });
    sortie[colonne] = texteAvecMotsClesCanoniques(ctx, champ, sortie[colonne], avant?.[colonne], quoi);
  }
  return sortie;
}

/** Colonnes `X_cle` de la ligne qui suivent les colonnes X modifiées (normalize de text.mjs, comme les importeurs ; db:check les contrôle). */
function clesDeNom(db, table, valeurs) {
  const { colonnes } = structure(db, table);
  const sortie = {};
  for (const [c, v] of Object.entries(valeurs)) if (colonnes.includes(`${c}_cle`) && typeof v === 'string') sortie[`${c}_cle`] = normalize(v);
  return sortie;
}

/**
 * Sépare des `valeurs` d'une opération « modifier » les clés hors colonnes de sa table (lib/edition-modele.mjs#CHAMPS_HORS_COLONNES), contrôlées par
 * leur champ (refus 400) : { colonnes, annexes }. `annexes` : un objet (vide si rien n'est envoyé), que le domaine lit (CAPACITE.deriver).
 */
function separerLesAnnexes(table, valeurs) {
  const champs = CHAMPS_HORS_COLONNES[table] ?? {};
  const colonnes = {};
  const annexes = {};
  for (const [c, brute] of Object.entries(valeurs)) {
    if (!Object.hasOwn(champs, c)) {
      colonnes[c] = brute;
      continue;
    }
    try {
      annexes[c] = valeurDuChamp(champs[c], brute);
    } catch (e) {
      if (e instanceof ErreurValeur) throw refus(`${TABLES[table].libelle} : ${e.message}`);
      throw e;
    }
  }
  return { colonnes, annexes };
}

/**
 * La raison qui gèle une ligne depuis le site de dev, ou null : une ligne d'une table figée (lib/edition-modele.mjs#TABLES_FIGEES : les monnaies,
 * R219 (3)), qui ne se crée, ne se modifie ni ne se supprime. Un mot-clé verrouillé n'est pas gelé : ses champs se modifient (demande du propriétaire,
 * lot « mots-clés verrouillés modifiables », qui lève cette partie de R218, R219) ; seule sa suppression est refusée (serveur/edition-chronologie.mjs :
 * MOT_CLE.supprimer, la fusion dont il est la source). Le rejeu du journal ne la lit pas (R219 (6), R220 (1)).
 */
export function raisonDuGel(table, ligne) {
  if (TABLES_FIGEES[table]) return `${TABLES[table]?.libelle ?? table} « ${ligne.nom ?? ligne.id} » : ${TABLES_FIGEES[table]}.`;
  return null;
}

/**
 * L'opération « modifier ». `exiger` faux : le domaine reçoit `annexes` null, rien de ce que
 * le lot porte lui-même dans ses lignes n'est exigé (la magie d'un don qui passe à « Variable » : suivreLaMagieDuDon). Une ligne gelée (raisonDuGel :
 * un mot-clé verrouillé, une monnaie) est refusée en 409 avant tout contrôle de ses valeurs, sauf `gel` faux ou `ctx.gel` faux (enregistrer ; le rejeu). Un mot-clé ancré (décision R309 : ANCRAGE.refusDuVerrou) est refusé de même sur les colonnes qui changent, sauf `gel`
 * faux et `reecriture` (une balise de sa définition suit un autre mot-clé qu'on fusionne ou supprime : le service réécrit, personne ne touche à ce mot-clé).
 */
/** Les colonnes virtuelles de `avant`, que la ligne relue après l'écriture n'a pas. */
const avantLesVirtuelles = (avant, virtuelles) => Object.fromEntries(virtuelles.map((c) => [c, avant[c]]));

function modifier(ctx, op, { exiger = true, gel = true, reecriture = false } = {}) {
  const { db, w } = ctx;
  const { table } = op;
  if (!TABLES[table]) throw refus(`table « ${table} » : pas modifiable depuis le site`);
  if (!op.cle || typeof op.cle !== 'object') throw refus(`${table} : clé attendue`);
  if (!op.valeurs || typeof op.valeurs !== 'object' || Array.isArray(op.valeurs)) throw refus(`${table} : valeurs attendues`);
  // un mot-clé, depuis la migration 0136 : ses champs (nom, adresse, définition, couleur, icône) se lisent et s'écrivent sur son élément (sa page, son sort
  // ou son repère : lib/mots-cles-db.mjs#lireUnMotCle, serveur/edition-mots-cles.mjs#ecrireSurLElement) ; `avant` et `apres` ont la forme de l'objet
  const surLElement = table === 'mot_cle' && nomSurLElement(db);
  const enPlace = surLElement ? (Number.isInteger(op.cle.id) ? lireUnMotCle(db, op.cle.id) : null) : lireLigne(db, table, op.cle);
  // une colonne virtuelle (lib/edition-modele.mjs#COLONNES_VIRTUELLES : les textes de départ d'une classe, 0168) se lit sur la vue et ne s'écrit pas sur la ligne
  const virtuelles = COLONNES_VIRTUELLES[table] ?? [];
  const avant = virtuelles.length ? avecLesVirtuelles(db, table, enPlace) : enPlace;
  if (!avant) throw DOMAINES[table]?.disparu?.(op.cle) ?? new ErreurEdition(404, `${TABLES[table].libelle} introuvable : ${JSON.stringify(op.cle)}`);
  // le verrou d'un mot-clé ancré (R309), sur ses champs logiques : ceux du mot-clé, ou ceux de son repère écrits directement
  if ((table === 'mot_cle' || table === 'repere') && gel && !reecriture) {
    const changes = Object.keys(op.valeurs).filter((c) => (op.valeurs[c] ?? null) !== (avant[c] ?? null));
    const logiques = table === 'repere' ? changes.map((c) => CHAMP_DU_REPERE[c] ?? c) : changes;
    const ferme = ANCRAGE.refusDuVerrou(ctx, table === 'repere' ? avant.mot_cle_id : avant.id, logiques);
    if (ferme) throw new ErreurEdition(409, ferme);
  }
  const gelee = gel && ctx.gel !== false ? raisonDuGel(table, avant) : null;
  if (gelee) throw new ErreurEdition(409, gelee);
  const { colonnes: envoyees, annexes } = separerLesAnnexes(table, op.valeurs);
  const validees = valeursValidees(ctx, table, envoyees, avant);
  const valeursToutes = valeursCanoniques(table, avant, validees);
  const valeurs = Object.fromEntries(Object.entries(valeursToutes).filter(([c]) => !virtuelles.includes(c)));
  const valeursVirtuelles = Object.fromEntries(Object.entries(valeursToutes).filter(([c]) => virtuelles.includes(c)));
  if (op.avant && typeof op.avant === 'object') {
    // une image se compare par son empreinte (la page n'en a que le résumé : ligneSansImage), qu'elle soit modifiée ou non : un recadrage seul d'une
    // image remplacée entre-temps est refusé comme un autre conflit
    const images = colonnesImage(table);
    const empreinteVue = (v) => (v && typeof v === 'object' ? v.empreinte ?? null : v ?? null);
    const changees = [
      ...Object.keys(valeursToutes).filter((c) => !images.includes(c) && c in op.avant && (op.avant[c] ?? null) !== (avant[c] ?? null)),
      ...images.filter((c) => c in op.avant && empreinteVue(op.avant[c]) !== (typeof avant[c] === 'string' ? empreinte(avant[c]) : null)),
    ];
    if (changees.length) {
      throw new ErreurEdition(409, `${TABLES[table].libelle} : modifié entre-temps par quelqu’un d’autre (${changees.join(', ')}). Rechargez la page.`, {
        table, cle: cleDe(db, table, avant), ligne: ligneSansImage(table, avant),
      });
    }
  }
  const domaine = DOMAINES[table];
  const ligne = { ...avant, ...valeurs, ...valeursVirtuelles };
  const toutes = { ...valeurs, ...clesDeNom(db, table, valeurs), ...(domaine?.colonnes ? domaine.colonnes(ctx, ligne, valeurs, avant) : {}) };
  // les ancres figées des intertitres (lib/ancres-figees.mjs) : un texte qui en retire, en renomme ou en double une est refusé (400), l'API /api/v1/
  // et la résolution d'un conflit comprises ; une ancre ajoutée, ou l'intertitre renommé qui garde la sienne, passent
  const ancres = ancresRompuesParLesValeurs(table, cleDe(db, table, avant), avant, valeurs);
  if (ancres) throw refus(`${TABLES[table].libelle} ${avant.titre ?? avant.nom ?? JSON.stringify(op.cle)} : ${ancres}`);
  const apercu = table === 'page' && 'corps_md' in valeurs ? apercuDe(op, toutes.corps_md ?? ligne.corps_md) : null;
  let apres;
  if (surLElement) {
    ecrireSurLElement(w, avant, toutes, (message, champ) => { throw new ErreurEdition(409, message, { champ }); });
    apres = lireUnMotCle(db, avant.id);
  } else apres = w.modifier(table, op.cle, toutes, { apercu });
  if (domaine?.deriver) domaine.deriver(ctx, avant, virtuelles.length ? { ...apres, ...avantLesVirtuelles(avant, virtuelles), ...valeursVirtuelles } : apres, exiger ? annexes : null);
  // une ligne sans nom à elle (un bonus d'un don) : son domaine la dit en clair, au lieu de sa clé
  if (domaine?.resume) return domaine.resume(ctx, avant, apres);
  const libelles = [...Object.keys(valeursToutes).map((c) => TABLES[table].colonnes[c].libelle), ...Object.keys(annexes).map((c) => CHAMPS_HORS_COLONNES[table][c].libelle)];
  return `${TABLES[table].libelle} ${avant.nom ?? avant.titre ?? JSON.stringify(op.cle)} : ${libelles.join(', ')}`;
}

/**
 * La raison qui refuse des valeurs écrites dans une ligne parce qu'elles rompent une ancre figée d'intertitre (lib/ancres-figees.mjs#raisonDesAncresRompues),
 * ou null. Seuls les textes Markdown (typeDeTexte : là où un intertitre se rend) que l'édition écrit elle-même : une colonne dérivée (colonneDerivee : le
 * corps d'une page typée, refait depuis ses tables) n'est pas regardée. `avant` : la ligne telle que dans la base ; `valeurs` : colonne → valeur écrite.
 */
function ancresRompuesParLesValeurs(table, cle, avant, valeurs) {
  const raisons = Object.keys(valeurs)
    .filter((c) => typeDeTexte(table, c) === 'markdown' && typeof avant?.[c] === 'string' && avant[c] !== valeurs[c] && !colonneDerivee(table, cle, c))
    .map((c) => raisonDesAncresRompues(avant[c], typeof valeurs[c] === 'string' ? valeurs[c] : null))
    .filter(Boolean);
  return raisons.length ? raisons.join(' ; ') : null;
}

/** Créations dont le refus commence par le nom saisi : une page en envoie plusieurs dans un lot (la file de la page d'une classe, D11). */
const NOMMER_LE_REFUS = new Set(['specialite', 'capacite', 'monstre_capacite_commune']);

function creer(ctx, op) {
  const entite = ENTITES[op.entite];
  if (!entite) throw refus(`entité « ${op.entite} » : pas de création depuis le site`);
  const titre = entite.nouveau ?? `Nouveau ${entite.libelle}`;
  if (TABLES_FIGEES[entite.table] && ctx.gel !== false) throw new ErreurEdition(409, `${titre} : ${TABLES_FIGEES[entite.table]}.`);
  const brutes = op.valeurs ?? {};
  if (typeof brutes !== 'object' || Array.isArray(brutes)) throw refus(`${titre} : valeurs attendues`);
  const valeurs = {};
  for (const [c, brute] of Object.entries(brutes)) {
    const champ = entite.champs[c];
    if (!champ) throw refus(`${titre} : le champ « ${c} » ne se donne pas à la création`);
    try {
      valeurs[c] = valeurDuChamp(champ, brute);
    } catch (e) {
      if (e instanceof ErreurValeur) throw refus(`${titre} : ${e.message}`);
      throw e;
    }
    valeurs[c] = texteSansLiens(ctx, champ, c, valeurs[c], null, `${titre} « ${champ.libelle} »`);
    valeurs[c] = texteAvecMotsClesCanoniques(ctx, champ, valeurs[c], null, `${titre} « ${champ.libelle} »`);
  }
  for (const [c, champ] of Object.entries(entite.champs)) {
    if (champ.requis && (valeurs[c] === undefined || valeurs[c] === null)) throw refus(`${titre} : « ${champ.libelle} » obligatoire`);
  }
  let r;
  try {
    r = DOMAINES[entite.table].creer(ctx, valeurs, op);
  } catch (e) {
    // spécialité, don : plusieurs créations du même lot (la file de la page) ; le refus nomme celle qui le cause
    if (e instanceof ErreurEdition && NOMMER_LE_REFUS.has(entite.table) && valeurs.nom) throw new ErreurEdition(e.statut, `« ${valeurs.nom} » : ${e.message}`, e.details);
    throw e;
  }
  // `operation` : la place de l'opération dans le lot, que les références « @i » des opérations suivantes désignent (reference)
  ctx.crees.push({ entite: op.entite, id: r.id, operation: ctx.operation });
  return r.resume;
}

function supprimer(ctx, op) {
  const entite = ENTITES[op.entite];
  if (!entite?.suppression) throw refus(`entité « ${op.entite} » : pas de suppression depuis le site`);
  if (!op.cle || typeof op.cle !== 'object') throw refus(`${entite.libelle} : clé attendue`);
  // le forçage n'est qu'une option de la suppression d'un mot-clé (décision R223 : serveur/edition-chronologie.mjs#MOT_CLE.supprimer), comme dans /api/v1/
  if (op.forcer !== undefined && entite.table !== 'mot_cle') throw refus(`${entite.libelle} : « forcer » ne vaut que pour la suppression d’un mot-clé (décision R223).`);
  // avant le gel, qui cite un numéro et qu’une session Créateur ouvre : supprimer la monnaie d'un mot-clé le détacherait (Ruling T8-detachement)
  const detachee = entite.table === 'monnaie' ? refusDuDetachement(ctx, 'monnaie', lireLigne(ctx.db, 'monnaie', op.cle)) : null;
  if (detachee) throw new ErreurEdition(409, detachee);
  // une table figée (TABLES_FIGEES : les monnaies) : 409 après le 404, comme une modification (raisonDuGel)
  if (TABLES_FIGEES[entite.table] && ctx.gel !== false) {
    const ligne = lireLigne(ctx.db, entite.table, op.cle);
    if (!ligne) throw new ErreurEdition(404, `${TABLES[entite.table]?.libelle ?? entite.libelle} introuvable : ${JSON.stringify(op.cle)}`);
    throw new ErreurEdition(409, raisonDuGel(entite.table, ligne));
  }
  return DOMAINES[entite.table].supprimer(ctx, op.cle, op).resume;
}

const OPERATIONS = { modifier, creer, supprimer, relations, magies_innees: magiesInnees, bornes_de_race: bornesDeRace, mensurations_de_race: mensurationsDeRace, ordonner: PLAN.ordonner, ...CHRONOLOGIE.operations, ...MOTS_CLES.operations, ...operationsDuBestiaire({ refus, ErreurEdition, provenance }) };

/**
 * Une opération d'un lot, par le domaine qui la connaît ; un refus (ErreurEdition, ErreurJournal, contrainte de la base) rend son erreur en français, avec la
 * place de l'opération (« operations[i] : … ») sauf `prefixe` faux (le lot de changements dit la sienne).
 * @param {object} ctx le contexte du lot (enregistrer, appliquerUnLot)
 * @param {{ op: string }} op
 * @param {number} i sa place dans le lot
 * @param {{ operations?: Record<string, Function>, prefixe?: boolean }} [o] `operations` : les opérations permises (défaut : celles du service, que les
 *   routes d'édition joignent ; `appliquerUnLot` y ajoute celles du lot de changements, qu'aucune route ne joint)
 */
function executerUneOperation(ctx, op, i, { operations = OPERATIONS, prefixe = true } = {}) {
  ctx.operation = i;
  const place = prefixe ? `operations[${i}] : ` : '';
  const faire = operations[op?.op];
  if (!faire) throw refus(`${place}opération inconnue « ${op?.op} »`);
  try {
    return faire(ctx, op);
  } catch (e) {
    if (e instanceof ErreurEdition) throw new ErreurEdition(e.statut, `${place}${e.message}`, e.details);
    if (e instanceof ErreurJournal) throw refus(`${place}${e.message}`);
    if (refuseeParLaBase(e)) throw new ErreurEdition(422, `${place}${messageSqlite(e)}`);
    throw e;
  }
}

/**
 * Les colonnes qu'aucune route n'écrit et que le service tient lui-même (décision R218 (4) : « aucune route n'écrit `verrou` » ; `cle` est recalculée par
 * le service, R232 (2) ; `monnaie_id` lie un mot-clé à sa monnaie) : la voie générique d'un lot les refuse au nom de ces décisions, sous le même drapeau
 * `gel` que le verrou des mots-clés (le propriétaire l'ouvre au clic avec « R218 », « R232 »). colonne → décisions citées dans le refus.
 */
const COLONNES_TENUES_PAR_LE_SERVICE = Object.freeze({
  mot_cle: Object.freeze({ verrou: 'décision R218 (4)', cle: 'décisions R218, R232 (2)', monnaie_id: 'décision R218' }),
});

/** Le refus (409) d'une écriture générique dans une colonne que le service tient lui-même, ou null. */
function raisonDeLaColonneTenue(table, colonnes) {
  const tenues = COLONNES_TENUES_PAR_LE_SERVICE[table] ?? {};
  const c = colonnes.find((x) => Object.hasOwn(tenues, x));
  return c ? `${table}.${c} : le service d’édition tient cette colonne lui-même, un lot ne l’écrit pas sans l’accord du propriétaire (${tenues[c]})` : null;
}

/**
 * Les opérations d'un lot de changements que le service d'édition n'a pas (serveur/edition-lots.mjs) : écrire une colonne, insérer ou supprimer une ligne
 * que le service ne sait pas écrire, par le journal (`w`) et sous le même gel (R218, R219 : `raisonDuGel`, `TABLES_FIGEES`). Jamais dans `OPERATIONS` :
 * aucune route d'édition, de l'API ni du rejeu ne les joint (le corps d'une requête dit « op » : une opération inconnue y est refusée).
 */
/**
 * Le dé d'une arme (migration 0174, R366) : `arme.de` ne garde que le dé PROPRE de l'arme ; un dé égal à celui de son type s'écrit NULL (le dé effectif est le même).
 * Un seul point pour tout lot qui écrit `arme.de` : l'application, le rejeu et la réinsertion d'une annulation.
 */
function valeursDeLArme(db, table, valeurs, typeId) {
  if (table !== 'arme' || !valeurs.de) return valeurs;
  const type = typeId != null ? lireLigne(db, 'arme_type', { id: typeId }) : null;
  return type && type.de === valeurs.de ? { ...valeurs, de: null } : valeurs;
}

/**
 * Une page du Codex créée par un lot (R464, R465) : la création du service (`creerPage` : id, clé, adresse, source), le texte contrôlé comme une modification
 * (ni HTML brut ni lien non sûr). Son mot-clé vient du même lot (`ancrer_nouveau` : la rubrique « lore » n'a pas de type de mot-clé à elle).
 */
function creerUnePageDuCodex(ctx, { id, titre, resume, corps }) {
  const slug = String(id).slice('lore/'.length);
  if (!String(id).startsWith('lore/') || slug !== normalize(slug)) throw refus(`${id} : une page du Codex s’écrit « lore/<nom sans accent ni majuscule> »`);
  if (typeof titre !== 'string' || !titre || typeof corps !== 'string' || !corps) throw refus(`${id} : « titre » et « corps_md » sont obligatoires`);
  const ajoutes = fragmentsAjoutes('', corps);
  if (ajoutes.length) throw refus(`${id} : ${messageDeRefus(ajoutes)}`);
  creerPage(ctx, { type: 'lore', slug, titre, resume, corps });
  return `Page du Codex créée : ${titre}`;
}

const OPERATIONS_DU_LOT = {
  ecrire_modifier(ctx, op) {
    const avant = lireLigne(ctx.db, op.table, op.cle);
    if (!avant) throw new ErreurEdition(404, `${op.table} ${JSON.stringify(op.cle)} : ligne introuvable`);
    op = { ...op, valeurs: valeursDeLArme(ctx.db, op.table, op.valeurs, op.valeurs.type_id ?? avant.type_id) };
    // un champ que le mot-clé ne porte plus (migration 0136) : il s'écrit sur son élément, jamais ici (une erreur claire plutôt qu'une colonne inconnue)
    const deLElement = op.table === 'mot_cle' && nomSurLElement(ctx.db) ? Object.keys(op.valeurs).filter((c) => COLONNES_DU_REPERE[c]) : [];
    if (deLElement.length) {
      throw new ErreurEdition(409, `mot_cle ${JSON.stringify(op.cle)} : ${deLElement.join(', ')} ne sont plus des colonnes du mot-clé ; ils se corrigent sur son élément (la page, ou le repère d’un mot-clé sans page ni sort).`);
    }
    // le verrou d'un mot-clé ancré d'abord (R309), puis l'adresse d'une page (R316) : leur refus ne cite aucun numéro, une session Créateur ne l’ouvre pas,
    // contrairement à celui d'une colonne tenue
    const ferme = (op.table === 'mot_cle' ? ANCRAGE.refusDuVerrou(ctx, avant.id, Object.keys(op.valeurs).filter((c) => (op.valeurs[c] ?? null) !== (avant[c] ?? null))) : null)
      ?? refusDuDetachement(ctx, op.table, avant, op.valeurs) ?? refusDeLAdresse(ctx, op.table, op.valeurs);
    if (ferme) throw new ErreurEdition(409, ferme);
    const gelee = ctx.gel !== false ? raisonDuGel(op.table, avant) ?? raisonDeLaColonneTenue(op.table, Object.keys(op.valeurs)) : null;
    if (gelee) throw new ErreurEdition(409, gelee);
    verifierLigneDeMensuration(op.table, { ...avant, ...op.valeurs });
    const modifiee = ctx.w.modifier(op.table, op.cle, op.valeurs);
    suivreLeTableauDesDons(ctx, op.table, avant, modifiee ?? lireLigne(ctx.db, op.table, op.cle));
    // le rang d'une arme remis par l'annulation d'un lot (décision R517 : une arme rendue à sa famille) : son tableau du corps revient dans l'ordre
    if (op.table === 'arme' && ctx.annulation && Object.hasOwn(op.valeurs, 'ordre')) {
      suivreLeCorpsDesArmes(ctx, 'arme', avant, modifiee ?? lireLigne(ctx.db, op.table, op.cle), ErreurEdition);
    }
    // le titre de la page d'une race ou d'une classe suit son nom s'il le portait encore (R316 (6)) ; l'adresse suit en fin de lot (edition-adresses.mjs). Ici et
    // non en fin de lot : l'annulation repasse par cette opération pour le nom, et le titre revient avec lui
    if ((op.table === 'race' || op.table === 'classe') && Object.hasOwn(op.valeurs, 'nom')) suivrePage(ctx, avant.id, { titre: [avant.nom, op.valeurs.nom] });
    if (op.table === 'classe' && Object.hasOwn(op.valeurs, 'categorie_id') && op.valeurs.categorie_id !== avant.categorie_id) {
      suivreLaCategorieDeClasse(ctx, avant.id, avant.categorie_id, op.valeurs.categorie_id);
    }
    return `${op.table} ${Object.keys(op.valeurs).join(', ')}`;
  },
  ecrire_inserer(ctx, op) {
    op = { ...op, valeurs: valeursDeLArme(ctx.db, op.table, op.valeurs, op.valeurs.type_id) };
    // l'ancienne adresse d'une page (R316), le repère d'un mot-clé qui a une page ou un sort (migration 0135) : avant le gel, une session Créateur ne l’ouvre pas
    const adresse = refusDeLAdresse(ctx, op.table, op.valeurs) ?? refusDuRepere(ctx.db, op.table, op.valeurs, { restaurer: op.restaurer === true });
    if (adresse) throw new ErreurEdition(409, adresse);
    if (TABLES_FIGEES[op.table] && ctx.gel !== false) throw new ErreurEdition(409, `${op.table} : ${TABLES_FIGEES[op.table]}.`);
    // `restaurer` : l'annulation d'un lot remet une ligne qu'il a retirée, à l'identique (ses colonnes tenues par le service comprises : ce n'est pas une
    // écriture de `verrou` ou de `cle`, mais le retour de la ligne telle que le service l'avait)
    const tenue = ctx.gel !== false && op.restaurer !== true ? raisonDeLaColonneTenue(op.table, Object.keys(op.valeurs)) : null;
    if (tenue) throw new ErreurEdition(409, tenue);
    // une ligne de mot-clé d'avant la migration 0136 (une annulation la remet telle qu'elle était) : les colonnes en place seulement ; son repère, s'il en
    // faut un, est remis par l'annulation (serveur/edition-lots.mjs)
    const enPlace = op.table === 'mot_cle' ? structure(ctx.db, 'mot_cle').colonnes : null;
    verifierLigneDeMensuration(op.table, op.valeurs);
    const inseree = ctx.w.inserer(op.table, enPlace ? Object.fromEntries(Object.entries(op.valeurs).filter(([c]) => enPlace.includes(c))) : op.valeurs);
    if (TABLEAU_DES_DONS_D_UNE_RACE.includes(op.table)) suivreLeTableauDesDons(ctx, op.table, null, { ...op.valeurs, ...inseree });
    return `${op.table} : une ligne`;
  },
  ecrire_supprimer(ctx, op) {
    const avant = lireLigne(ctx.db, op.table, op.cle);
    if (!avant) throw new ErreurEdition(404, `${op.table} ${JSON.stringify(op.cle)} : ligne introuvable`);
    const ferme = (op.table === 'mot_cle' ? ANCRAGE.refusDuVerrou(ctx, avant.id, ['suppression']) : null) ?? refusDuDetachement(ctx, op.table, avant)
      ?? refusDeLAdresse(ctx, op.table);
    if (ferme) throw new ErreurEdition(409, ferme);
    const gelee = ctx.gel !== false ? raisonDuGel(op.table, avant) : null;
    if (gelee) throw new ErreurEdition(409, gelee);
    // le mot-clé d'un sort (R309) : même règle qu'une page, contrôlé avant, retiré après
    const motCle = op.table === 'sort' ? ANCRAGE.motCleARetirer(ctx, { table: 'sort', id: op.cle.id }) : null;
    const adresse = motCle !== null ? adresseDuSortEnBase(ctx.db, op.cle.id) : null; // lue avant que le sort parte
    if (op.table === 'sort') ANCRAGE.mettreDeCoteLesSynonymesDe(ctx, { table: 'sort', id: op.cle.id }); // ses synonymes ne partent pas en cascade (migration 0137)
    // le repère d'un mot-clé qui retrouve sa page ou son sort (annulation) : ses synonymes y passent avant qu'il parte, la cascade les emporterait hors du journal (migration 0137)
    if (op.table === 'repere' && tableExiste(ctx.db, 'synonyme')) {
      const element = elementDuMotCle(ctx.db, avant.mot_cle_id);
      if (element && element.table !== 'repere') deplacerLesSynonymes(ctx.db, ctx.w, { table: 'repere', id: avant.mot_cle_id }, element);
    }
    retirerLesBonusDe(ctx.db, ctx.w, op.table, op.cle.id); // ceux d'un don de race ou d'une entrée du tableau annexe (R502), notés avant lui
    ctx.w.supprimer(op.table, op.cle);
    suivreLeTableauDesDons(ctx, op.table, avant, null);
    if (motCle !== null) ANCRAGE.retirerLeMotCle(ctx, motCle, { adresse, element: avant });
    else if (op.table === 'sort') ANCRAGE.repereApresLAnnulation(ctx, avant);
    return `${op.table} : une ligne retirée`;
  },
  // un don créé à la place que le lot donne (R345) : serveur/edition-lots.mjs#traduire
  creer_don_place: (ctx, op) => creerUnDonPlace(ctx, op),
  creer_page_du_codex: (ctx, op) => creerUnePageDuCodex(ctx, op),
  // l'annulation d'une page du Codex créée par un lot : sa suppression avec le mot-clé que ce lot lui a donné
  retirer_page_du_codex: (ctx, op) => { supprimerPage(ctx, op.id, { motCle: op.mot_cle_id ?? null }); return `Page du Codex retirée : ${op.id}`; },
  creer_description_placee: (ctx, op) => CHRONOLOGIE.creerDescriptionPlacee(ctx, op.valeurs),
  /**
   * N'écrit rien : refuse (409) si la ligne que le service vient de créer n'est pas celle que le lot décrit (un identifiant, une clé recalculée ou une valeur
   * que le service ne retient pas telle quelle). Suit une création par le service dans une opération du lot : le lot dit ce qu'il attend, le service l'écrit.
   */
  verifier_ligne(ctx, op) {
    // un mot-clé se compare à l'objet que lit le service (C4 : son nom, son adresse, sa définition, sa couleur et son icône lus sur son élément)
    const ligne = op.table === 'mot_cle' && nomSurLElement(ctx.db) ? (Number.isInteger(op.cle?.id) ? lireUnMotCle(ctx.db, op.cle.id) : null) : lireLigne(ctx.db, op.table, op.cle);
    if (!ligne) throw new ErreurEdition(409, `${op.table} ${JSON.stringify(op.cle)} : le service d’édition n’a pas créé la ligne attendue`);
    const ecarts = Object.entries(op.attendu).filter(([c, v]) => (ligne[c] ?? null) !== (v ?? null)).map(([c]) => c);
    if (ecarts.length) {
      throw new ErreurEdition(409, `${op.table} ${JSON.stringify(op.cle)} : le service d’édition écrit cette ligne autrement que le lot ne la décrit (${ecarts.map((c) => `« ${c} » : ${JSON.stringify(ligne[c] ?? null)} au lieu de ${JSON.stringify(op.attendu[c] ?? null)}`).join(' ; ')})`);
    }
    return `${op.table} : la ligne créée est celle du lot`;
  },
  // l'ancrage des mots-clés (décision R309 : serveur/edition-ancrage.mjs)
  ancrer_nouveau(ctx, op) {
    const id = ANCRAGE.ancrerNouveau(ctx, op);
    return `Mot-clé #${id} créé pour ${op.table} ${op.id}`;
  },
  ancrer_element(ctx, op) {
    ANCRAGE.ancrerElement(ctx, op);
    return `${op.table} ${op.id} : ancre`;
  },
  aligner_mot_cle(ctx, op) {
    ANCRAGE.alignerMotCle(ctx, op.id);
    return `Mot-clé #${op.id} aligné sur son élément`;
  },
  recalculer_les_cles: (ctx) => ANCRAGE.recalculerEnFinDeLot(ctx),
  // les pages de notion (serveur/edition-notions.mjs) : la page d'un mot-clé existant (la forme `ancrage: { notion: true }` d'un lot, edition-lots.mjs#traduire)
  // rend l'id de la page ; la notion nouvelle (mot-clé, page et ancre ensemble) ne passe que par une route du site (edition-chronologie.mjs#creerParUneRoute)
  // la redirection d'une page supprimée par un lot (R316 ; `ancrage: { redirige_vers }` de la suppression, edition-lots.mjs#traduire) : avant son départ
  rediriger_adresse: (ctx, op) => ADRESSES.rediriger(ctx, op.page, op.vers),
  creer_page_de_notion: (ctx, op) => NOTIONS.creerLaPageDeNotion(ctx, { mot_cle_id: op.mot_cle_id, id: op.id, titre: op.titre }),
};

/**
 * Le service d'édition au service d'un lot de changements (serveur/edition-lots.mjs ; R274, R275) : ouvre, dans UNE transaction (le verrou d'écrivain de
 * `enregistrer`), un lot du journal de la nature du lot de changements, laisse `travail` y écrire par l'hôte qu'il reçoit, puis termine comme `enregistrer`
 * (choix retirés des fiches R181, notes de R42, résumé = le titre) et valide. Rien n'est écrit si `travail` lève ou n'écrit aucune ligne du journal
 * (rien n'est alors validé : le lot du journal n'existe pas et `travail` n'a rien changé non plus).
 *   hote.id, hote.instant : le lot du journal (déjà écrit dans la transaction : une clé étrangère peut le viser).
 *   hote.executer(op, { gel }) : une opération du service ou du lot (`OPERATIONS`, `OPERATIONS_DU_LOT`), erreurs en français (ErreurEdition : statut, message,
 *     détails). `gel: false` ouvre le gel des mots-clés verrouillés et des monnaies (R218, R219) pour cette seule opération : le seul « verrou de décision »
 *     que le service sait lever (comme le rejeu, R219 (6)).
 *   hote.isoler(faire) : `faire` sous un SAVEPOINT ; s'il lève, rien de ce qu'il a écrit (ni ses lignes du journal) ne reste.
 *   hote.ecrites() : le nombre de lignes du journal écrites jusqu'ici.
 *   hote.differerLesCles() : plus aucun recalcul des clés jusqu'à l'opération `recalculer_les_cles` (l'annulation d'un lot d'ancrage : seul l'état final se juge).
 *   hote.lireLesMentionsPar(lecteur) : les suppressions de mots-clés lisent leurs mentions dans ce lecteur (lecteurDesMentions), que l'appelant tient à jour.
 * `annulation` : le lot du journal annule un lot de changements (`ctx.annulation` : seule voie qui retire une ancre) ; `ctx.voie` vaut « lot ».
 * @param {import('node:sqlite').DatabaseSync} db base vivante (clés étrangères contrôlées)
 * @param {{ id?: string, instant?: string, titre: string, nature: string, decision?: string | null, auteurId?: string | null, annulation?: boolean,
 *   travail: (hote: { db: object, id: string, instant: string, isoler: Function, executer: Function, ecrites: () => number, differerLesCles: () => void }) => unknown }} o
 * @returns {{ lot: string | null, ecrites: number, resultat: unknown }} `lot` : null quand rien n'a été écrit
 */
export function appliquerUnLot(db, { id, instant, titre, nature, decision = null, auteurId = null, annulation = false, travail }) {
  if (instant === undefined || id === undefined) {
    const lot = nouveauLot();
    instant ??= lot.instant;
    id ??= lot.id;
  }
  db.exec('BEGIN IMMEDIATE');
  let ouverte = true;
  const annuler = () => {
    if (!ouverte) return;
    ouverte = false;
    try {
      db.exec('ROLLBACK');
    } catch {
      // déjà annulée par SQLite
    }
  };
  try {
    const w = ouvrirLot(db, { id, instant, auteurId, nature, decision });
    const ctx = { db, w, instant, crees: [], retraits: nouveauxRetraitsDeFiches(), gel: true, forcees: [], fusions: [], voie: 'lot', annulation };
    const variablesAvant = magiesDesDonsVariables(db);
    const permises = { ...OPERATIONS, ...OPERATIONS_DU_LOT };
    let place = 0;
    const hote = {
      db,
      id,
      instant,
      isoler: (faire) => w.isoler(faire),
      executer: (op, { gel = true } = {}) => {
        ctx.gel = gel;
        // seules ces deux opérations laissent les pages comme elles sont : toute autre peut changer une adresse du site
        if (!['ancrer_nouveau', 'verifier_ligne'].includes(op.op)) ctx.adressesDuLot = null;
        return executerUneOperation(ctx, op, place++, { operations: permises, prefixe: false });
      },
      ecrites: () => w.nombre,
      differerLesCles: () => {
        ctx.clesEnAttente = true;
      },
      // une suite de suppressions de mots-clés lit leurs mentions une fois (lib/mentions-des-mots-cles.mjs#lecteurDesMentions) ; l'appelant l'oublie avant toute autre écriture
      lireLesMentionsPar: (lecteur) => {
        ctx.mentionsDuLot = lecteur;
      },
      // après la dernière opération, avant les contrôles du contenu (edition-lots.mjs#appliquerLeLot) : ils jugent les noms suivis et les clés qu'un mot-clé retiré
      // laisse à recalculer (un `travail` qui retire un élément l'appelle donc). Rend vrai s'il a recalculé les clés
      suivreLesElements: () => ANCRAGE.suivreLesElements(ctx),
      // l'état de fin d'un lot : les mots-clés auxquels il a ajouté une catégorie et qui en ont plusieurs (R309)
      secondesCategories: () => ANCRAGE.secondesCategories(ctx),
    };
    const resultat = travail(hote);
    if (!w.nombre) {
      annuler();
      return { lot: null, ecrites: 0, resultat };
    }
    retirerLesChoixDesDonsChanges(db, variablesAvant, ctx.retraits);
    noterLesRetraits(db, ctx.retraits, instant);
    // le titre est un résumé comme un autre : un marqueur de suppression forcée ou de fusion qu'il porterait serait lu au rejeu (`marqueursDuResume`)
    verifierLesOngletsTouches(db, w);
    verifierLesValeursDuMoteur(db, w, ErreurEdition);
    if (!annulation) faireRevenirLesImagesRemises(db, w.lignes, instant); // une annulation n'est pas un dépôt
    w.terminer(neutraliserLeMarqueur(titre), { entete: marqueursDuLot(ctx) });
    try {
      db.exec('COMMIT');
    } catch (e) {
      if (refuseeParLaBase(e)) throw new ErreurEdition(422, messageSqlite(e));
      throw e;
    }
    ouverte = false;
    return { lot: id, ecrites: w.nombre, resultat };
  } catch (e) {
    annuler();
    throw e;
  }
}

/**
 * Les onglets des Règles tiennent leurs invariants à la fin d'une écriture qui les touche (R385 ; edition-plan.mjs#verifierLesOnglets) : 409 sinon, avant le
 * COMMIT (l'appelant annule). Une écriture qui n'écrit ni `regles_onglet` ni `regles_onglet_entree` ne les contrôle pas.
 */
function verifierLesOngletsTouches(db, w) {
  if (!w.lignes.some((l) => l.table === 'regles_onglet' || l.table === 'regles_onglet_entree')) return;
  const defauts = verifierLesOnglets(db);
  if (defauts.length) throw new ErreurEdition(409, `Onglets des Règles : ${defauts.join(' ; ')}.`, { defauts });
}

/**
 * Une image supprimée totalement puis remise au bestiaire revient (C2, 8), avec ou sans son tag, par la page comme par un lot de changements : la ligne
 * de galerie, hors du journal, dans la transaction du lot. `lignes` : celles que le lot a touchées.
 */
function faireRevenirLesImagesRemises(db, lignes, instant) {
  for (const { table, cle, operation, colonnes } of lignes) {
    if ((table !== 'monstre' && table !== 'monstre_espece') || !(operation === 'inserer' || colonnes?.includes('portrait'))) continue;
    const image = db.prepare(`SELECT portrait FROM "${table}" WHERE id = ?`).get(cle.id)?.portrait; // table : une des deux ci-dessus
    if (!image) continue;
    const place = { source: 'portrait', empreinte: empreinte(image) };
    if (lireLaLigne(db, place)?.supprimee_le) moderer(db, place, { supprimee: false }, { maintenant: new Date(instant) });
  }
}

/**
 * Applique un lot dans la base vivante, d'un bloc : tout passe ou rien n'est écrit (ErreurEdition : statut HTTP, message en français).
 * @param {import('node:sqlite').DatabaseSync} db base vivante (clés étrangères contrôlées)
 * @param {{ page?: string, operations: object[] }} corps
 * @param {{ instant?: string, id?: string, auteurId?: string | null, gel?: boolean, voie?: 'route', suite?: (lignes: object[]) => number }} [o] instant et identifiant du lot : par défaut ceux de nouveauLot (l'identifiant
 *   s'ordonne comme l'enregistrement, ce qui fixe l'ordre de rejeu de deux lots de la même seconde) ; `gel` faux : le lot tel qu'on l'écrivait avant le
 *   verrou des mots-clés et le gel des monnaies (raisonDuGel non contrôlé : décisions R218, R219), pour les tests qui reproduisent un lot ancien du
 *   journal, que le rejeu laisse passer (R219 (6), R220 (1)) ; aucune route ne le donne. `voie` : « route » pour une route du site (serveur/api.mjs,
 *   serveur/ressources.mjs, seules à la donner) : créer un mot-clé y crée la notion et sa page (docs/chantier-pages-de-notion.md, §4 ; edition-chronologie.mjs,
 *   MOT_CLE.creer) ; absente (tests, rejeu), la création reste celle d'un mot-clé nu ; toute autre valeur est ignorée
 *   `suite` : des écritures hors du journal (les tags de la galerie, R447), dans la même transaction, après les opérations ; elle reçoit les lignes
 *   touchées et rend le nombre de ses changements, rendu dans `galerie`. Sans ligne au journal mais avec des changements, l'en-tête du lot est retiré
 * @returns {{ lot: string | null, modifications: number, crees: { entite: string, id: string, operation: number }[], lignes: { table: string, cle: object, ligne: object | null }[],
 *   fiches: { fiche: string, retraits: string[] }[] }} `fiches` : les fiches de personnage dont le lot a retiré un élément supprimé (décision R42 ; le nom
 *   d'un prétiré, « fiche de joueur n° k » sinon : serveur/fiches-retraits.mjs#noterLesRetraits), jamais dans `lignes` ni dans le résumé du lot
 */
export function enregistrer(db, corps, { instant, id, auteurId = null, gel = true, voie = undefined, suite = undefined } = {}) {
  if (instant === undefined || id === undefined) {
    const lot = nouveauLot();
    instant ??= lot.instant;
    id ??= lot.id;
  }
  if (!corps || typeof corps !== 'object' || !Array.isArray(corps.operations)) throw refus('Corps attendu : { page, operations: [...] }');
  if (!corps.operations.length) throw refus('Aucune modification à enregistrer.');
  if (corps.operations.length > OPERATIONS_MAX) throw refus(`Trop de modifications d’un coup (au plus ${OPERATIONS_MAX}).`);
  const pageId = typeof corps.page === 'string' && corps.page ? corps.page.slice(0, 300) : null;
  db.exec('BEGIN IMMEDIATE');
  let ouverte = true;
  const annuler = () => {
    if (!ouverte) return;
    ouverte = false;
    try {
      db.exec('ROLLBACK');
    } catch {
      // déjà annulée par SQLite
    }
  };
  try {
    const w = ouvrirLot(db, { id, instant, pageId, auteurId });
    // retraits : les fiches de personnage dont une suppression retire un élément (R42), notées une fois par fiche en fin de lot
    // forcees, fusions : les mots-clés supprimés en forçant (décision R223) et fusionnés, marqués en tête du résumé du lot (marqueursDuLot)
    const ctx = { db, w, instant, crees: [], retraits: nouveauxRetraitsDeFiches(), gel, forcees: [], fusions: [], ...(voie === 'route' ? { voie } : {}) };
    // la magie de chaque don « Variable » avant le lot : un don qui quitte ce type ou change de magie perd les choix des fiches (R181)
    const variablesAvant = magiesDesDonsVariables(db);
    const resumes = [];
    corps.operations.forEach((op, i) => resumes.push(executerUneOperation(ctx, op, i)));
    if (!w.nombre) {
      const vide = { lot: null, modifications: 0, crees: [], lignes: [], fiches: [] };
      if (!suite) {
        annuler();
        return vide;
      }
      const galerie = suite(w.lignes);
      if (!galerie) annuler();
      else {
        db.prepare('DELETE FROM modification_lot WHERE id = ?').run(id); // aucun lot vide dans le journal
        db.exec('COMMIT');
        ouverte = false;
      }
      return { ...vide, galerie };
    }
    ANCRAGE.suivreLesElements(ctx); // le mot-clé suit le nom de son élément (R309)
    // un don « Variable » qui a quitté ce type ou changé de magie (décision R181 ; réponses du propriétaire « Retirés avec une note », R192) : les dons obtenus
    // des fiches partent, une ligne datée chacun, comme pour un don supprimé (R42) ; quelle que soit l'opération qui l'a écrit (page, /api/v1/)
    retirerLesChoixDesDonsChanges(db, variablesAvant, ctx.retraits);
    // les notes des fiches touchées, dans la transaction du lot (SQL direct, hors du journal) : un refus plus haut les aurait annulées avec le reste
    const fiches = noterLesRetraits(db, ctx.retraits, instant);
    verifierLesOngletsTouches(db, w);
    verifierLesValeursDuMoteur(db, w, ErreurEdition);
    const galerie = suite?.(w.lignes);
    faireRevenirLesImagesRemises(db, w.lignes, instant);
    w.terminer(resumes.filter(Boolean).map(neutraliserLeMarqueur).join(' ; '), { entete: marqueursDuLot(ctx) });
    try {
      db.exec('COMMIT');
    } catch (e) {
      // une contrainte vérifiée à la fin de la transaction (clé étrangère différée : la page d'ouverture d'un onglet des Règles, regles_onglet) : un
      // refus 422 comme une contrainte refusée en cours de lot, pas une erreur du service ; la transaction, encore ouverte, est annulée plus bas
      if (refuseeParLaBase(e)) throw new ErreurEdition(422, messageSqlite(e));
      throw e;
    }
    ouverte = false;
    const vues = new Map();
    for (const l of w.lignes) vues.set(`${l.table}\u0000${JSON.stringify(l.cle)}`, l);
    return {
      lot: id,
      modifications: w.nombre,
      crees: ctx.crees,
      lignes: [...vues.values()].map((l) => ({ table: l.table, cle: l.cle, ligne: ligneSansImage(l.table, avecLesVirtuelles(db, l.table, lireLigne(db, l.table, l.cle))) })),
      fiches,
      ...(suite ? { galerie } : {}),
    };
  } catch (e) {
    annuler();
    throw e;
  }
}

/**
 * Lignes demandées par une page qui passe en mode modification : [{ table, cle }] → la ligne de chacune (null si elle n'existe pas), ses images
 * résumées (ligneSansImage : un portrait se demande à part, portraitDe).
 */
export function lireLignes(db, demandes) {
  if (!Array.isArray(demandes) || demandes.length > 5000) throw refus('Corps attendu : { lignes: [{ table, cle }] } (au plus 5000)');
  return demandes.map((d, i) => {
    if (!d || !TABLES[d.table] || !d.cle || typeof d.cle !== 'object') throw refus(`lignes[${i}] : table ou clé invalide`);
    try {
      const ligne = lireLigne(db, d.table, d.cle);
      return { table: d.table, cle: d.cle, ligne: ligneSansImage(d.table, avecLesVirtuelles(db, d.table, ligne)) }; // 0168 : les textes de départ d'une classe se lisent sur la vue ; 0170 : le type et l'alignement d'une espèce, sur leurs vocabulaires
    } catch (e) {
      if (e instanceof ErreurJournal) throw refus(`lignes[${i}] : ${e.message}`);
      throw e;
    }
  });
}

/** Listes dont les formulaires de l'édition ont besoin (lues dans la base vivante : une race créée depuis le site y figure). */
export function listes(db) {
  return {
    competences: competences(db),
    caracteristiques: caracteristiques(db),
    // caractéristiques de l'artisanat d'un métier (champ « choix » : décision R34)
    caracteristiquesDArtisanat: caracteristiques(db).map((c) => ({ valeur: c.id, libelle: c.nom })),
    magies: db.prepare('SELECT id, nom FROM magie ORDER BY ordre').all(),
    // les icônes du site qu'un mot-clé peut porter (mot_cle.icone, migration 0116, décision R235 : lib/icones.mjs#ICONES, la seule liste)
    icones: ICONES.map((i) => ({ valeur: i.valeur, libelle: i.libelle, famille: i.famille, classe: i.classe })),
    echelle: db.prepare('SELECT id, libelle, ordre FROM echelle_relation ORDER BY ordre').all(),
    peuples: db.prepare('SELECT id, nom, ordre, race_id FROM peuple ORDER BY ordre').all(),
    races: db.prepare('SELECT id, nom FROM race ORDER BY nom').all(),
    categories: db.prepare('SELECT id AS valeur, libelle FROM categorie_classe ORDER BY ordre').all(),
    racesSansClasse: racesHybridesSansClasse(db).map((r) => ({ valeur: r.id, libelle: r.nom })),
    // glossaire des objets de départ (infobulles de l'inventaire d'une classe : lib/edition-rendu.mjs)
    objets: db.prepare('SELECT id, nom, nom_cle, description FROM objet_depart ORDER BY id').all(),
    // liens durables d'une ligne d'inventaire vers son objet (R376 : une corde de 5 m est la « Corde (5-10m) » ; le texte de la ligne ne le dit pas)
    liensDInventaire: db.prepare('SELECT classe_id, rang, option, texte, objet_depart_id FROM classe_objet_depart WHERE objet_depart_id IS NOT NULL').all(),
    // types de don du guide (infobulle du type d'un don)
    typesDon: db.prepare('SELECT id, nom, definition FROM type_don ORDER BY ordre').all(),
    // les espèces du bestiaire (formulaire « Nouveau monstre »)
    especesDeMonstres: especesDeMonstres(db),
    // les groupes d'espèces (formulaire « Nouvelle espèce » : un nouvel Ottar rejoint « Ottar », décision R64)
    groupesDeMonstres: groupesDeMonstres(db),
    // les capacités de monstre communes (choix d'une capacité à ajouter à une carte ; décision R66)
    capacitesDeMonstre: capacitesDeMonstre(db),
    // le bestiaire : le tableau de l'introduction (curseur d'échelle d'une carte, rendu « monstre-echelle ») et le glossaire du butin (l'objet d'une case
    // en infobulle, rendu « monstre-butin » : les définitions sont dans la page, il ne faut que l'identifiant et le nom)
    echellesDePuissance: db.prepare('SELECT * FROM monstre_echelle ORDER BY ep').all(),
    objetsDuButin: db.prepare('SELECT id, nom, texte FROM monstre_butin_objet ORDER BY rang').all(),
    renvoisAuxDegatsMoyens: renvoisAuxDegatsMoyens(db),
    echellesDesCartes: echellesDesCartes(db),
    // les attaques des cartes qui ont des types de dégâts (migration 0130, R299) : la rubrique « Dégâts » redessinée garde les types de la page
    attaquesDesCartes: attaquesDesCartes(db),
    magiesDesCibles: magiesDesCibles(db),
    // la page des armes (lib/armes-rendu.mjs) : types d'armes (champ « Type », dé, règle du dé, portée), solidité de base des armes
    typesDArmes: contexteDesArmes(db).typesDArmes,
    soliditeDesArmes: contexteDesArmes(db).soliditeDesArmes,
    // les types de dégâts et les magies liés à leur mot-clé du glossaire (migration 0125 ; lib/mots-cles-des-valeurs.mjs) : les cellules des armes, des armures
    // et du bestiaire redessinées par le mode modification gardent leur balise (`ctx.liens` des rendus)
    liens: liensDesValeursFermees(db),
    // la page des armures : les poids de boucliers (choix « Poids » d'un bouclier, rendu « bouclier-poids » : décision R92)
    poidsDeBouclier: poidsDeBouclier(db),
    // les familles de la page des armes (formulaire « Nouvelle arme » : pas les armes de monstres, décision R45), celles créées sur le site comprises
    // (R159), avec leur catégorie (la barre mêlée ou distance de leur onglet : R127)
    famillesDArmes: db.prepare('SELECT id AS valeur, nom AS libelle, categorie FROM arme_famille WHERE maitrisable = 1 ORDER BY ordre').all(),
    // le tag des armes légendaires refait par le mode modification (R524) : nom en casse de phrase, dé et infobulle de chaque famille
    famillesDuTag: [...famillesDuTag(db).values()],
    // les bonus des dons (R509, R510) : la posture qui les limite et le type de dégâts reçus qu'ils visent
    postures: db.prepare('SELECT id AS valeur, nom AS libelle FROM posture ORDER BY ordre').all(),
    typesDeDegats: typesDeDegatsNommes(db),
    // la page des composants : les magies sans gemme ni bois (formulaires « Nouvelle gemme », « Nouveau bois » : une par magie), jamais le Potentiel
    // Illimité (décision R160 : lib/edition-modele.mjs#MAGIES_SANS_OBJET_PAR_MAGIE)
    magiesSansGemme: magiesSansGemme(db),
    magiesSansBois: magiesSansBois(db),
    // les consommables de l'onglet Ceinture : les niveaux d'alchimie (choix « Niveau » d'une potion, rendu « potion-niveau »)
    niveauxDAlchimie: niveauxDAlchimie(db),
    // le vocabulaire des mots-clés (migration 0043) : leur écriture (pages créées, /regles/glossaire/), triés par libellé
    // (la définition telle qu'enregistrée : NULL tant qu'il n'est pas décrit ; le client affiche `?? ''` ; l'abréviation, migration 0090 : NULL sans)
    motsCles: motsClesDeLaBase(db).sort(parLibelle),
    // les catégories de la chronologie (cases du formulaire « Nouvel événement » ; la page les relit avec la chronologie vivante)
    categoriesChronologie: categoriesDeLaChronologie(db),
    // les onglets des Règles, dans leur ordre (liste « Onglet » d'une page des Règles, formulaire « Nouvelle page des Règles ») ; vide avant la 0091
    onglets: tableExiste(db, 'regles_onglet') ? db.prepare('SELECT id AS valeur, titre AS libelle FROM regles_onglet ORDER BY ordre, id').all() : [],
  };
}

/**
 * Le tableau des monstres pour une page construite avant des créations ou suppressions (POST /api/edition/bestiaire/ : { connues, logo }) : l'ordre de
 * ses fiches (une par espèce, une par groupe), et la ligne et la fiche en HTML de celles que la page n'a pas ou dont les cartes ont changé (`connues` :
 * [{ id, empreinte }] ; serveur/edition-bestiaire.mjs#lignesDuBestiaire).
 */
export function lignesDuBestiaire(db, corps) {
  const { connues, logo = '', capacites } = corps ?? {};
  const ids = (x) => Array.isArray(x) && x.length <= 5000 && x.every((id) => typeof id === 'string');
  const fiches = (x) => Array.isArray(x) && x.length <= 5000 && x.every((f) => f && typeof f.id === 'string' && typeof f.empreinte === 'string');
  if (capacites !== undefined ? !ids(capacites) : !fiches(connues) || typeof logo !== 'string') {
    throw refus('Corps attendu : { connues: [{ id, empreinte } des fiches de la page] (au plus 5000), logo: adresse du logo } ou { capacites: [identifiants des cartes] }');
  }
  return lignesRenduesDuBestiaire(db, { connues, logo, capacites });
}

/**
 * Le portrait d'une ligne, en entier (POST /api/edition/portrait/ : { table, cle }) : l'image et son cadrage, que les autres réponses ne font que
 * résumer (ligneSansImage). `portrait` : null si la ligne n'en a pas. `tag` : l'auteur de l'image dans la galerie (R447), null sans image ;
 * avec `sans_image`, la page ne reçoit que lui.
 */
export function portraitDe(db, corps) {
  const { table, cle } = corps ?? {};
  if (typeof table !== 'string' || !colonnesImage(table).includes('portrait') || !cle || typeof cle !== 'object' || Array.isArray(cle)) {
    throw refus('Corps attendu : { table (une table qui a un portrait), cle: { … } }');
  }
  let ligne;
  try {
    ligne = lireLigne(db, table, cle);
  } catch (e) {
    if (e instanceof ErreurJournal) throw refus(e.message);
    throw e;
  }
  if (!ligne) throw new ErreurEdition(404, `${TABLES[table].libelle} introuvable : ${JSON.stringify(cle)}`);
  const tag = tagDuBestiaire(db, ligne.portrait);
  if (corps.sans_image === true) return { table, cle: cleDe(db, table, ligne), tag };
  return { table, cle: cleDe(db, table, ligne), portrait: ligne.portrait, portrait_x: ligne.portrait_x, portrait_y: ligne.portrait_y, portrait_zoom: ligne.portrait_zoom, tag };
}

/** Les pages du wiki qu'un lien du guide peut viser (base vivante : une race ou une classe créée depuis le site en fait partie), par titre. */
export const pagesDuWiki = (db) => db.prepare("SELECT id, titre FROM page WHERE statut <> 'example' ORDER BY titre_cle, id").all();

/**
 * L'état vivant d'une race pour sa page (mode modification, ou page construite avant une modification) : ses magies innées (la liste de l'onglet si
 * elle en a une, sinon la matrice : R11, R8), de quoi calculer ses relations (lib/race-relations.mjs#relationsDeRace), comme lib/races-db.mjs, et les bonus
 * chiffrés de ses dons (`bonus` : { [id du don]: lignes de don_bonus }, R502).
 */
export function donneesDeRace(db, raceId) {
  const race = typeof raceId === 'string' ? lireLigne(db, 'race', { id: raceId }) : null;
  if (!race) throw new ErreurEdition(404, 'Race introuvable.');
  // la vue v_race_magie_innee : la liste de l'onglet si la race en a une (R11), sinon la matrice ; dans l'ordre des magies
  const innees = db.prepare('SELECT i.magie_id, i.dans_la_liste FROM v_race_magie_innee i JOIN magie m ON m.id = i.magie_id WHERE i.race_id = ? ORDER BY m.ordre').all(race.id);
  return {
    race: { id: race.id, nom: race.nom },
    magiesInnees: { source: innees.some((m) => m.dans_la_liste === 1) ? 'onglet' : 'matrice', ids: innees.map((m) => m.magie_id) },
    // l'encart « Informations générales » (0202), sous la même forme que lib/races-db.mjs#chargerRaces
    informationsGenerales: informationsDeLaRace(race),
    mensurations: mensurationsDesRaces(db, race.id).get(race.id) ?? [],
    // bornes propres de la race (R324) et caractéristiques de la base avec leurs bornes générales, comme lib/races-db.mjs
    bornes: bornesDesRaces(db).get(race.id) ?? [],
    caracteristiques: caracteristiquesDeLaBase(db),
    relations: {
      peuples: db.prepare('SELECT id, nom, ordre, race_id AS raceId FROM peuple ORDER BY ordre').all(),
      regards: db.prepare('SELECT peuple_id AS peupleId, vu_peuple_id AS vuPeupleId, echelle_id AS echelleId FROM v_regard_peuple').all(),
      echelle: db.prepare('SELECT id, libelle, ordre FROM echelle_relation ORDER BY ordre').all(),
    },
    races: db.prepare('SELECT id, nom FROM race').all(),
    // les bonus que la fiche compte (R502), par don de la race
    bonus: bonusParDon(db, 'race_don_id', race.id),
  };
}

/**
 * L'état vivant d'une classe pour sa page en mode modification (D11 : ajouter ou supprimer une spécialité ou un don) : ses spécialités et ses dons
 * (toutes les colonnes), les choix (v_capacite_exclusive), les types de don du guide, le bonus d'armure magique d'une classe magique, et les fiches de
 * personnage qui citent chaque spécialité ou don ({ [id]: [libellés] } : celles dont la ligne sera retirée si on la supprime, une information pour la
 * confirmation et plus un blocage, décision R42 ; le nom d'un prétiré, une fiche de joueur sans son nom : libelleDeFiche), et la magie que vise chaque
 * don « Variable » (`variables` : { [id du don]: 'innee' | 'acquise' }, décision R181), et les bonus chiffrés de chaque don et de chaque entrée du tableau annexe
 * (`bonus`, `entreesBonus` : { [id]: lignes de don_bonus }, décision R502). La page en tire son plateau de dons par le
 * même assemblage que le build (lib/classe-assemblage.mjs) et ce qu'elle propose (lib/dons-edition.mjs#permissions).
 */
export function donneesDeClasse(db, classeId) {
  const classe = typeof classeId === 'string' && classeId ? lireLigne(db, 'classe', { id: classeId }) : null;
  if (!classe) throw new ErreurEdition(404, 'Classe introuvable.');
  const { specialites, dons } = lignesDesDons(db, classe.id);
  const fiches = {};
  const vues = new Set();
  // fiches de joueur : le numéro de la fiche dans la base, le même dans cette réponse (permissions réunit spécialité et dons) et dans celle du lot
  const numeros = numerosDesFichesDeJoueur(db);
  // un don « Variable » qui fait obtenir une entrée du tableau de la classe (décision R181, migration 0088) : le don obtenu part avec lui ; une base
  // vivante d'avant n'a pas la table (le service y retombe si la reconstruction échoue)
  const avecDonsObtenus = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'personnage_don_obtenu'").get();
  const donsObtenus = avecDonsObtenus ? `
    SELECT o.source AS id, p.id AS personnage, p.nom, p.nature, p.nature = 'pretire' AS pretire FROM personnage_don_obtenu o
      JOIN personnage p ON p.id = o.personnage_id JOIN capacite k ON k.id = o.source WHERE k.classe_id = ?
    UNION ALL` : '';
  for (const r of db.prepare(`
    SELECT pc.capacite_id AS id, p.id AS personnage, p.nom, p.nature, p.nature = 'pretire' AS pretire FROM personnage_capacite pc
      JOIN personnage p ON p.id = pc.personnage_id JOIN capacite k ON k.id = pc.capacite_id WHERE k.classe_id = ?
    UNION ALL${donsObtenus}
    SELECT pc.specialite_id AS id, p.id AS personnage, p.nom, p.nature, p.nature = 'pretire' AS pretire FROM personnage_classe pc
      JOIN personnage p ON p.id = pc.personnage_id WHERE pc.classe_id = ? AND pc.specialite_id IS NOT NULL
    ORDER BY pretire DESC, nom COLLATE NOCASE, personnage`).all(...(avecDonsObtenus ? [classe.id, classe.id, classe.id] : [classe.id, classe.id]))) {
    if (vues.has(`${r.id}\u0000${r.personnage}`)) continue;
    vues.add(`${r.id}\u0000${r.personnage}`);
    (fiches[r.id] ??= []).push(libelleDeFiche(r, numeros));
  }
  for (const liste of Object.values(fiches)) liste.sort(ordreDesLibelles); // l'ordre de la réponse du lot (noterLesRetraits)
  // la magie que vise chaque don « Variable » de la classe, spécialités comprises (décision R181, capacite_variable) : le formulaire d'un don en part
  // (src/scripts/edition/classes.mjs#magieActuelle) ; vide sur une base d'avant la migration 0088
  const variables = tableExiste(db, 'capacite_variable')
    ? Object.fromEntries(db.prepare('SELECT v.capacite_id, v.magie FROM capacite_variable v JOIN capacite k ON k.id = v.capacite_id WHERE k.classe_id = ? ORDER BY v.capacite_id')
      .all(classe.id).map((l) => [l.capacite_id, l.magie]))
    : {};
  return {
    classe: { id: classe.id, nom: classe.nom, categorie_id: classe.categorie_id },
    categorie: lireLigne(db, 'categorie_classe', { id: classe.categorie_id }),
    specialites,
    dons,
    exclusions: db.prepare(
      'SELECT e.capacite_id, e.autre_id FROM v_capacite_exclusive e JOIN capacite k ON k.id = e.capacite_id WHERE k.classe_id = ? ORDER BY e.capacite_id, e.autre_id',
    ).all(classe.id),
    typesDon: db.prepare('SELECT id, nom, definition FROM type_don ORDER BY ordre').all(),
    amMagique: db.prepare('SELECT am_base FROM categorie_classe WHERE am_base IS NOT NULL').all().map((c) => c.am_base)[0] ?? null,
    fiches,
    variables,
    // les bonus que la fiche compte (R502), par don et par entrée du tableau annexe de la classe ; vides sur une base d'avant la migration 0198
    bonus: bonusParDon(db, 'capacite_id', classe.id),
    entreesBonus: bonusParDon(db, 'entree_id', classe.id),
  };
}
