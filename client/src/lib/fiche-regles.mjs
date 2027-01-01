// Les règles dont la page /fiche/ a besoin, lues dans la base au build (publiées en /fiche/regles.json) : listes de choix (races, ethnies, magies,
// classes, spécialités, dons à choix, sorts, équipement…), ce que chaque choix apporte, et les tables de progression. Rien n'est recalculé ni
// déduit ici : chaque valeur vient d'une table (ou d'une vue) de la base, et les couleurs sont celles des autres pages du site. Les calculs de la
// fiche (niveau, budgets, attributs…) sont dans lib/fiche-moteur.mjs, qui ne lit que ce JSON.
// Les balises du glossaire des mots-clés (« {{recharge-longue|Recharge longue}} », lib/mots-cles-balises.mjs) sont retirées de tout texte lu dans la base,
// avant les lectures de ce module (lecteurs des dons, du Mode Hyper…) comme dans le JSON, et lues comme les découpages : le texte écrit (une case en a
// toujours un), le libellé pour une balise d'un texte mis en forme qui n'en a pas, jamais la définition (le mode complet ne donne que le libellé) ; jamais
// une balise brute.
// Node seulement (la base est ouverte par lib/donnees.mjs).
import { groupesDeChoix, typeDeDon } from './classe-dons.mjs';
import { ditClasseMagique } from './classe-magique.mjs';
import { COULEURS_ALIGNEMENTS } from './caracteristiques-postures.mjs';
import { effetDePosture, malusDePostureDiminue } from './posture-texte.mjs';
import { armureNaturelleEcrite, effetsDuModeHyper } from './mode-hyper-texte.mjs';
import { CLASS_GROUPS, classCategory } from './class-groups.mjs';
import { COMPETENCES_D_ARME, competencesDArme, durabiliteDeLArme, MAINS, mainsDUneArmeElementaire, porteeDeLArme } from './arme-champs.mjs';
import { degatsDeLEffet } from './armure-champs.mjs';
import { apTraverseeEcrite, cransDArmureEcrits, materiauRenforceEcrit, effetsPortesEcrits } from './armure-texte.mjs';
import { DURABILITE_MIN, MATERIAU_PAR_DEFAUT } from './arme-forge.mjs';
import { BATON_A_REGLER, contenanceEcrite, effetsDeBaton, exemplairesDeCeintureEcrits, nomDeBaton, sacSansForceEcrit } from './ceinture-texte.mjs';
import { armeEnSymbioseEcrite, bonusDeDegatsEcrit, deDesArmesEcrit, degatsDeMagieEcrits, DONS_SANS_DEGATS, tousLesDegatsEcrits } from './degats-texte.mjs';
import { donneUnBouclier, effetDeBouclierEcrit } from './bouclier-texte.mjs';
import { barreDebloqueeEcrite, bouclierArmeEcrit, coupDePatteEcrit, desDePatteEcrits, patteElementaireEcrite } from './don-mecanique-texte.mjs';
import { bonusDeSortsEcrits, preparationEcrite } from './sort-bonus-texte.mjs';
import { DONS_SANS_ACQUIS, lecteurDAcquis } from './acquis-texte.mjs';
import { critiqueDeLAccessoire, critiqueDuDon } from './critique-texte.mjs';
import { chargerInvocations } from './bestiaire-db.mjs';
import { liensDesValeursFermees } from './mots-cles-des-valeurs.mjs';
import { FAMILLES_DES_SAUF, desSelonLaForce, famillesAuChoix, idDeSourceDeClasse } from './maitrise-arme.mjs';
import { ORDRE_DES_RACES, raceKind } from './race-kinds.mjs';
import { lecteurDeResistances } from './resistance-texte.mjs';
import { genreDeLaPeriode, limiteEcrite, seBriseEcrit, typeDActionEcrit } from './limite-texte.mjs';
import {
  CLASSE_NEUTRE, classeDAlignement, classeDUneClasse, classeDeCaracteristique, classeDeMagie, classeDePalier, classeDePosture, classeDeRace,
  classeDeSecondeMagie, classeDuModeHyper, classeDuPoids,
} from './palette-css.mjs';
import { normalize } from './text.mjs';
import { valeursDAvant } from './historique-site.mjs';
import { bonusBrutDInitiative } from './valeurs-du-moteur.mjs';
import { nomsDAvantDesMigrations } from './noms-d-avant-des-migrations.mjs';
import { chargerVocabulaire } from './mots-cles-db.mjs';
import { nomDuProtege } from './mots-cles-proteges.mjs';
import { motsClesDesPages } from './pages-db.mjs';
import { texteSansBalises, vocabulaireDesMotsCles } from './mots-cles-balises.mjs';
import { valeurDuPoids } from './fiche-format.mjs';
import { CHAMPS_DU_CORPS } from './corps-metiers.mjs';
import { armeLegendaireDuBloc } from './armes-legendaires.mjs';
import { adresseDeLaPageEnBase } from './adresses-db.mjs';

const vocabulaires = new WeakMap(); // base -> vocabulaire des mots-clés
const vocabulaireDe = (db) => {
  if (!vocabulaires.has(db)) vocabulaires.set(db, vocabulaireDesMotsCles(chargerVocabulaire(db)));
  return vocabulaires.get(db);
};
/** Une valeur de la base sans balises du glossaire (le texte affiché, sans définition) ; les objets et listes, chacune de leurs chaînes. */
function sansBalises(db, v) {
  if (typeof v === 'string') return v.includes('{{') ? texteSansBalises(v, vocabulaireDe(db), { definitions: false }) : v;
  if (Array.isArray(v)) return v.map((x) => sansBalises(db, x));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sansBalises(db, x)]));
  return v;
}
const lignes = (db, sql, ...params) => db.prepare(sql).all(...params).map((r) => sansBalises(db, { ...r }));
const parCle = (rows, cle, valeur = (r) => r) => {
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r[cle])) m.set(r[cle], []);
    m.get(r[cle]).push(valeur(r));
  }
  return m;
};

/**
 * Entrées minimales (id, titre, noms des mots-clés protégés) des pages de races et de classes : pour réutiliser raceKind et la couleur de la catégorie
 * (classeDUneClasse), comme /races/ et /classes/ ; les mots-clés reconnus par leur id (lib/pages-db.mjs#motsClesDesPages : décision R195, un renommage
 * ne change rien).
 */
function entreesDesPages(db) {
  const motsCles = motsClesDesPages(db);
  return lignes(db, "SELECT id, titre FROM page WHERE type IN ('classes', 'races')").map((p) => ({ id: p.id, data: { title: p.titre, mots_cles: motsCles.get(p.id) ?? [] } }));
}

// Les « sauf » d'une maîtrise au choix écrits autrement que le bandeau de leur famille (décision R138), rattachés dans lib/maitrise-arme.mjs avec la
// lecture des sources de maîtrise ; réexportés ici pour les lecteurs des règles de la fiche.
export { FAMILLES_DES_SAUF };

/** Constantes de la fiche (table regle_constante) utilisées par le moteur, sous leur identifiant. */
const CONSTANTES = [
  'caracteristique.base_min', 'caracteristique.base_max', 'caracteristique.bonus_magie_innee', 'competence.base_par_point_caracteristique',
  'competence.acquis_max_par_point_caracteristique', 'competence.croix_1_malus', 'competence.croix_2_malus', 'classe.mono_niveau_max',
  'classe.mono_niveaux_par_niveau_global', 'classe.mode_verrou_xp', 'sort.nm_ecart_niveau_global', 'barriere.diviseur_chakra',
  'maitrise_arme.des_sans_maitrise', 'maitrise_arme.des_max', 'sort.nm_max', 'alignement.ecart_axe', 'metier.artisanat_par_point_caracteristique',
  // l'entraînement (décision R104) : « 15 compétences maximum […] à hauteur maximum 10% de bonus »
  'entrainement.competences_max', 'entrainement.bonus_max_pct',
  // inventaire et ceinture (décisions R88, R89, migration 0048)
  'inventaire.colonnes_de_depart', 'inventaire.lignes_par_colonne', 'inventaire.colonnes_max', 'inventaire.emplacements_force_2',
  'inventaire.emplacements_force_3', 'inventaire.emplacements_force_4', 'inventaire.force_tout_l_inventaire', 'ceinture.exemplaires_par_emplacement',
  // le Mode Hyper activable (décision R172) : ses bonus (R5 : « 15/7 »), sa consommation par tour, son coût de sortie du Mode Hyper 100 % (arrondis à
  // l'inférieur, R175), son usage « 1 fois toutes les semaines » ; telles qu'écrites par le classeur « Mode hyper et co », onglet Mode Hyper (rattachées à la
  // page « Le mode hyper » depuis le retrait de la « Liste des effets mode hyper », décision R187)
  'mode_hyper.degats_physique', 'mode_hyper.degats_magie_mono', 'mode_hyper.degats_magie_bi', 'mode_hyper.soin_magique',
  'mode_hyper.conso_chakra_pct_max_par_tour', 'mode_hyper.usage_par_semaine', 'mode_hyper_100.degats_bonus', 'mode_hyper_100.cout_chakra_pct_max',
  // la réussite critique (décision R180, migration 0087) : sa base, les deux paliers du score du moment (le second, bonus total), son plafond (base comprise),
  // et son plancher (décision R203, migration 0101 : la plage ne descend jamais sous « 1 à 1 », le bonus total y est ramené)
  'critique.base', 'critique.palier_1_score_min', 'critique.palier_1_bonus', 'critique.palier_2_score_min', 'critique.palier_2_bonus', 'critique.plafond',
  'critique.plancher',
  // la santé au plus par niveau d'un Potentiel Illimité inné (décision R225, migration 0111 : lib/fiche-moteur.mjs#santeDuPotentiel)
  'potentiel_illimite.sante_max_par_niveau',
  // le bouclier amalgame (décision R481) : « il n'est pas possible de faire un bouclier avec plus de 3 matériaux différents »
  'bouclier.materiaux_differents_max',
];
/** Les constantes entrées par un lot de changements : une base d'avant lui ne les a pas, et le moteur s'en passe (le malus d'une armure lourde, décision R503). */
const CONSTANTES_FACULTATIVES = ['armure.malus_vitesse_lourde'];

/** @param {import('node:sqlite').DatabaseSync} db */
export const chargerReglesDeFiche = (db) => sansBalises(db, reglesDeLaBase(db));

function reglesDeLaBase(db) {
  const constantes = Object.fromEntries([...CONSTANTES, ...CONSTANTES_FACULTATIVES].flatMap((id) => {
    const r = db.prepare('SELECT valeur FROM regle_constante WHERE id = ?').get(id);
    if (!r && CONSTANTES_FACULTATIVES.includes(id)) return [];
    if (!r) throw new Error(`regle_constante « ${id} » absente de la base`);
    return [[id, r.valeur]];
  }));
  // « Ne peut dépasser 4 » (onglet Accessoires, « SI CARACTÉRISTIQUE ») : la caractéristique avec l'accessoire (décision R54)
  const accessoireMax = db.prepare("SELECT valeur FROM regle_constante WHERE id = 'accessoire.caracteristique_max'").get();
  if (!accessoireMax) throw new Error('regle_constante « accessoire.caracteristique_max » absente de la base');
  constantes['accessoire.caracteristique_max'] = accessoireMax.valeur;
  // solidité d'une armure élémentaire (décision R165 (3) : « Chaque pièce élémentaire possède 4 crans de solidité/durabilité », sur les six parties, plus
  // les crans de son amélioration : lib/fiche-moteur.mjs)
  const soliditePiece = db.prepare("SELECT valeur FROM regle_constante WHERE id = 'piece_elementaire.solidite_base'").get();
  if (!soliditePiece) throw new Error('regle_constante « piece_elementaire.solidite_base » absente de la base');
  constantes['piece_elementaire.solidite_base'] = soliditePiece.valeur;
  // solidité d'une arme forgée (décisions R51, R74) : les crans de l'arme, de son matériau et de son amélioration se cumulent, « impossible de descendre à
  // moins de 1 » ; le plancher vient de lib/arme-forge.mjs (page Armes), que le moteur de la fiche ne peut pas importer (un module par script de page)
  constantes['arme.durabilite_min'] = DURABILITE_MIN;
  const soliditeDeBase = db.prepare("SELECT valeur FROM regle_constante WHERE id = 'arme.solidite_base'").get();
  if (!soliditeDeBase) throw new Error('regle_constante « arme.solidite_base » absente de la base');
  // solidité d'une arme élémentaire (décision R167 : « Solidité : 4 crans + les crans de la ligne d'amélioration choisie » ; Pièces élémentaires › A3) :
  // celle de toute pièce élémentaire, `piece_elementaire.solidite_base` (migration 0080, lue plus haut), que le moteur lit telle quelle ; la base n'a plus de
  // constante propre aux armes (migration 0081)

  // gains de niveau (décision R73) : les points d'attributs et les bornes du dé de chaque niveau, et leurs cumuls (v_niveau), les mêmes que la règle
  // gains_niveau de v_personnage_controle : la plage à saisir se lit ici, jamais 15 × (N − 1) écrit dans le moteur
  const niveaux = lignes(db, `
    SELECT g.niveau, g.xp_min, g.points_competences, g.points_attributs, g.de_attributs_bonus, g.de_attributs_min, g.de_attributs_max,
           g.puissance_magique, g.puissance_magique_note, g.niveaux_maitrise, v.caracteristiques_total, v.competence_naturel_max,
           v.points_competences_cumul, v.niveaux_maitrise_cumul, v.points_attributs_cumul, v.de_attributs_min_cumul, v.de_attributs_max_cumul
    FROM niveau_global g JOIN v_niveau v ON v.niveau = g.niveau ORDER BY g.niveau`);

  // couleur de la caractéristique, reprise par ses compétences (demande du propriétaire, lib/caracteristiques-postures.mjs) : sa classe de la palette
  // (lib/palette-css.mjs, posée sur chaque page), jamais un hex
  const caracteristiques = lignes(db, 'SELECT id, nom, lettre FROM caracteristique ORDER BY ordre')
    .map((c) => ({ ...c, classe: classeDeCaracteristique(c.id) }));
  // celle d'une compétence dont la caractéristique est inconnue : la classe par défaut de la famille (COULEUR_NEUTRE)
  const caracteristique_par_defaut = { classe: classeDeCaracteristique(null) };
  // `libelle_arme` : le libellé court des quatre compétences d'arme (« Lourde », « Arc »…), celui de leur pastille sur la page Armes (R48 :
  // lib/arme-champs.mjs#COMPETENCES_D_ARME), repris par la carte d'une arme portée ; absent des autres compétences
  const competences = lignes(db, 'SELECT id, nom, caracteristique_id FROM competence ORDER BY ordre')
    .map((k) => (k.id in COMPETENCES_D_ARME ? { ...k, libelle_arme: COMPETENCES_D_ARME[k.id].libelle } : k));
  // les bonus d'acquis écrits dans le texte d'un don (décision R104, réponse « Lus dans les dons » : lib/acquis-texte.mjs)
  const lireAcquis = lecteurDAcquis(competences);
  // « parmi les autres » hors d'un tableau de dons (décision R124 : les autres lignes du tableau) : aucune compétence nommée, rien n'est deviné
  const horsDuTableau = (acquis) => acquis.map((b) => (b.autres ? { valeur: b.valeur, raison: 'inconnue', texte: b.texte } : b));
  // 0187 : l'écriture « +2 initiative » n'est plus stockée, elle se rend du bonus
  const initiative = lignes(db, 'SELECT agilite, bonus, note FROM initiative_agilite ORDER BY agilite').map((i) => ({ ...i, bonus_brut: bonusBrutDInitiative(i.bonus) }));

  // Résistances (tableau « Résistance / Faiblesse » de la fiche auto V15.2.2, demande du propriétaire) : les six paliers (Personnage!BA2:BI12), les
  // altérations d'état, et ce que les dons écrivent en toutes lettres (lib/resistance-texte.mjs) : les cibles sont les magies et les altérations, sous
  // leur nom et sous les écritures que les importeurs leur ont rapprochées (magie_resistance, ethnie_resistance : « Pétrification » ; l'état « Gel » s'écrit
  // « Gel » depuis la décision R205, migration 0103).
  // `multiplicateur` : celui des dégâts subis (« dégâts subis ÷2 » : 0,5), que le calcul des dégâts reçus applique (décision R98)
  const resistance_paliers = lignes(db, 'SELECT id, libelle, valeur_min, valeur_max, multiplicateur, effet_brut FROM resistance_palier ORDER BY ordre')
    // `classe` : la classe de la couleur du palier (lib/palette-css.mjs, famille `palier` ; null pour un palier sans couleur), jamais un hex
    .map((p) => ({ id: p.id, libelle: p.libelle, min: p.valeur_min, max: p.valeur_max, multiplicateur: p.multiplicateur, effet: p.effet_brut, classe: classeDePalier(p.id) }));
  const etats = lignes(db, 'SELECT id, nom FROM etat ORDER BY ordre');
  const lireResistances = lecteurDeResistances([
    ...lignes(db, 'SELECT id, nom FROM magie').map((m) => ({ type: 'magie', id: m.id, nom: m.nom })),
    ...etats.map((e) => ({ type: 'etat', id: e.id, nom: e.nom })),
    // les cibles physiques (décision R174) n'y vont pas : leur cible_brut est une phrase (« Surtension corporelle (Vulnérabilité… »), pas le nom
    // d'une cible qu'un don écrirait, et le lecteur ne reconnaît que des magies et des altérations
    ...lignes(db, `SELECT DISTINCT cible_type AS type, COALESCE(cible_magie_id, cible_etat_id) AS id, cible_brut AS nom FROM magie_resistance
                   WHERE cible_type IN ('magie', 'etat')
                   UNION SELECT DISTINCT 'etat', cible_etat_id, cible_brut FROM ethnie_resistance WHERE cible_etat_id IS NOT NULL`),
    // (0150, C9 et C10 : le nom d'une magie d'ethnie est celui de la magie, déjà listé plus haut ; cible_type se lit de la clé renseignée ; seule l'écriture d'une altération d'état reste)
  ], lignes(db, 'SELECT nom FROM race').map((r) => r.nom));
  /** `resistances` d'un don quand son texte en écrit (ou en laisse au choix) ; rien sinon, pour garder regles.json léger. */
  const resistancesEcrites = (lecture) => (lecture.effets.length || lecture.choix || lecture.au_choix?.length ? { resistances: lecture } : {});
  // Une magie au choix ou tirée (décision R137, « Q43: Oui » : Ocultomancien « Résilience » ; l'Anansi d'Arcane n'en relève plus, R339 ; lib/resistance-texte.mjs, `magies_au_choix`) :
  // un choix de la fiche (`au_choix`, { rang, crans, magie: true, options (ids de magie), alteration? }), comme celui du Drakos orange (R124). Les options :
  // les magies de la base, dans leur ordre, sans celles que le texte du don exclut (« à l'exception de… » : l'Ocultomancien « Résilience » n'en écrit plus, l'Arcane et la
  // Corruption sont choisissables, R137 révisée par R346 (3)) ni le Potentiel Illimité (R139), qui n'est pas une forme de
  // magie qu'on subit (décision R98 : « L'une des 14 formes de magie hors PI ») ; `alteration` : le cran va aussi à l'altération d'état de la magie
  // choisie (etat_magie, `magies[].etat_id`), que la fiche lit. « Une vulnérabilité magique possédée en raison de la magie innée » (Ocultomancien
  // « Adaptation », décision R505) : `vulnerabilites_magie_innee` au lieu d'`options`, qui dépendent de la magie innée du personnage (les magies de sa liste
  // de faiblesses : lib/fiche-moteur.mjs#resistancesDe les lit).
  const magiesSubies = lignes(db, "SELECT id FROM magie WHERE id <> 'magies/potentiel-illimite' ORDER BY ordre").map((m) => m.id);
  // Un don qui vise la magie innée et dont la remarque dit « Dans le cas du potentiel illimité, lancer un D14 pour déterminer une résistance magique
  // aléatoire » (Flagelleur, « Punis-moi ... » et « ... plus fort ! » ; décision R163 : « A chaque choix de don, tu choisi la résistance / altération
  // associée », « Les 14 magies ») : pour un personnage de cette magie innée (`si_magie_innee`), une magie tirée par le MJ (`de` : « D14 ») parmi les 14
  // magies qu'on subit, l'Arcane et la Corruption comprises, qui tient lieu de magie innée pour ce don seulement (`remplace_magie_innee`, sans `crans`) ;
  // un choix du tiroir (personnage_resistance_choix.magie_id, comme R137), après les magies au choix du don.
  const resistancesDuTexte = (texte, remarque = null) => {
    const { magies_au_choix: magiesAuChoix = [], si_magie_innee: siMagieInnee, de, ...lecture } = lireResistances(texte, { remarque });
    const au_choix = magiesAuChoix.map((c, i) => ({
      rang: i + 1, crans: c.crans, magie: true,
      ...(c.vulnerabilites_magie_innee ? { vulnerabilites_magie_innee: true } : { options: magiesSubies.filter((id) => !c.sauf.includes(id)) }),
      ...(c.alteration ? { alteration: true } : {}),
      ...(c.differentes ? { differentes: true } : {}),
    }));
    if (siMagieInnee && lecture.effets.some((e) => e.id === null)) {
      au_choix.push({ rang: au_choix.length + 1, magie: true, options: magiesSubies.filter((id) => id !== siMagieInnee), si_magie_innee: siMagieInnee, de, remplace_magie_innee: true });
    }
    return au_choix.length ? { ...lecture, au_choix } : lecture;
  };

  // Races : valeurs de départ de l'onglet de la race (décision R13), AP/AM de la race ; classes accessibles (matrice, R8) ; magies innées
  // accessibles (liste de l'onglet quand elle existe, R11, sinon la matrice) ; bornes des caractéristiques ; dons de l'onglet (race_don, un par ethnie
  // ou un seul) et son tableau de dons (race_don_tableau_* : une ligne par ethnie), pour le rappel des dons de la fiche (demande du propriétaire).
  const entrees = entreesDesPages(db);
  const accesClasses = parCle(lignes(db, 'SELECT race_id, classe_id FROM race_classe WHERE accessible = 1 ORDER BY race_id, ordre'), 'race_id', (r) => r.classe_id);
  // magies innées : la liste de l'onglet si la race en a une (R11), sinon la matrice (v_race_magie_innee) ; la fiche les range dans l'ordre de la liste (`rang`)
  const magiesInnees = parCle(lignes(db, 'SELECT race_id, magie_id FROM v_race_magie_innee ORDER BY race_id, rang'), 'race_id', (r) => r.magie_id);
  const bornes = parCle(lignes(db, 'SELECT race_id, caracteristique_id, minimum, maximum FROM v_race_carac_borne'), 'race_id');
  // les bonus chiffrés d'un don (table don_bonus, décision R502), de race, de classe ou d'une entrée du tableau du Mage Bleu, dans leur ordre : ce que la
  // fiche compte tout le temps (lib/fiche-moteur.mjs#bonusDesDons) ; sans famille, toutes les armes ; sans condition, toujours
  // chaque bonus avec ses limites (R506 à R510) ; `element` : la magie du type de dégâts visé, null pour un type physique ou sans type
  const bonusDesDons = lignes(db, `SELECT b.capacite_id, b.entree_id, b.race_don_id, b.cible, b.arme_famille_id, b.arme_genre, b.valeur, b.pas, b.niveaux, b.mesure, b.condition,
    b.posture_id, b.zone, b.type_degats_id, t.magie_id AS element FROM don_bonus b LEFT JOIN type_degats t ON t.id = b.type_degats_id ORDER BY b.id`);
  const bonusParDon = parCle(bonusDesDons.map(({ capacite_id, entree_id, race_don_id, ...bonus }) => ({ don: capacite_id ?? entree_id ?? race_don_id, bonus })), 'don', (r) => r.bonus);
  const bonusDuDon = (id) => (bonusParDon.has(id) ? { bonus: bonusParDon.get(id) } : {});
  const donsDeRace = parCle(lignes(db, 'SELECT id, race_id, forme, etiquette, nom, texte, ethnie_id FROM race_don ORDER BY race_id, rang'), 'race_id',
    (d) => {
      // les bonus de sorts que le don écrit (« Les dégâts de sorts, les soins […] gagnent un bonus de +3 » : lib/sort-bonus-texte.mjs, décision R102) ;
      // ses bonus d'acquis (« Magie, Concentration, Survie = 5% d'acquis » : lib/acquis-texte.mjs, décision R104)
      const sorts = bonusDeSortsEcrits(d.texte);
      const acquis = horsDuTableau(lireAcquis(d.texte));
      // l'armure naturelle qu'il écrit (« +2 Armure magique (+2 tous les 5 niveaux) » : lib/mode-hyper-texte.mjs), dans l'armure de base de la fiche et
      // gardée par l'effet de Mode Hyper qui la nomme (décisions R172, Marcass : « Oui, le compter » ; R177 : « Oui, toujours »)
      const armure = armureNaturelleEcrite(d.texte);
      // le matériau dont il renforce chaque part portée, armure ou bouclier (« Le matériau BOIS a ses effets triplés… » : décision R510)
      const renfort = materiauRenforceEcrit(d.texte);
      // son bonus de réussite critique, dans une posture (« (Posture X) Augmente la réussite critique de +N% » : décision R180) ou tout le temps
      // (« a +N à la réussite critique » : décision R505) : lib/critique-texte.mjs
      const critique = critiqueDuDon(d.texte);
      return {
        id: d.id, forme: d.forme, nom: d.nom, etiquette: d.etiquette, texte: d.texte, ethnie_id: d.ethnie_id, ...resistancesEcrites(resistancesDuTexte(d.texte)),
        ...(sorts.length ? { sorts } : {}), ...(acquis.length ? { acquis } : {}), ...(armure.length ? { armure_naturelle: armure } : {}),
        ...(critique ? { critique } : {}), ...(renfort ? { materiau_renforce: renfort } : {}), ...bonusDuDon(d.id),
      };
    });
  const colonnesDuTableau = parCle(lignes(db, 'SELECT race_id, rang, libelle FROM race_don_tableau_colonne ORDER BY race_id, rang'), 'race_id');
  const cellulesDuTableau = parCle(lignes(db, 'SELECT race_id, ligne, colonne, valeur FROM v_race_don_tableau_cellule ORDER BY race_id, ligne, colonne'), 'race_id');
  const tableauDeDons = (raceId, titre) => {
    const colonnes = colonnesDuTableau.get(raceId);
    if (!colonnes) return null;
    const cellules = cellulesDuTableau.get(raceId) ?? [];
    // la ligne de l'ethnie donne ce qu'écrivent ses cellules (« +1 cran de résistance » : Brûlure ; « Résistance à la magie du Sang ») et ses bonus d'acquis
    // (« Bonus compétence » du Drakos : « 5% Athlétisme » ; décision R104), lus comme ceux d'un don, cellule par cellule
    const lues = lignes(db, 'SELECT rang, ethnie_id FROM race_don_tableau_ligne WHERE race_id = ? ORDER BY rang', raceId).map((l) => ({
      ethnie_id: l.ethnie_id,
      cellules: colonnes.map((c) => ({ colonne: c.rang, libelle: c.libelle, valeur: cellules.find((x) => x.ligne === l.rang && x.colonne === c.rang)?.valeur ?? null }))
        .filter((c) => c.valeur !== null)
        .map((c) => ({ ...c, resistances: lireResistances(c.valeur, { colonne: c.libelle }), acquis: lireAcquis(c.valeur) })),
    }));
    // « 5% parmi les autres » et « Au choix parmi les autres » (Drakos orange : décision R124, « au choix entre les bonus de compétence listés des autres
    // possiblité, pareil pour les résistance ») : un choix parmi ce que donnent les AUTRES lignes dans la même colonne, dans l'ordre du tableau, sans
    // doublon, jamais écrit à la main ; deux options au moins, sinon rien n'est deviné (la compétence reste non comptée, la résistance au choix signalée)
    const desAutres = (ligne, colonne) => lues.filter((x) => x !== ligne).flatMap((x) => x.cellules.filter((c) => c.colonne === colonne));
    const competencesDesAutres = (ligne, colonne) => [...new Set(desAutres(ligne, colonne).flatMap((c) => c.acquis.filter((b) => b.competence_id).map((b) => b.competence_id)))];
    // les résistances : des altérations d'état seulement (personnage_resistance_choix.etat_id), sinon le choix n'est pas proposé
    const etatsDesAutres = (ligne, colonne) => {
      const effets = desAutres(ligne, colonne).flatMap((c) => c.resistances.effets);
      return effets.every((e) => e.type === 'etat' && e.crans > 0) ? [...new Set(effets.map((e) => e.id))] : [];
    };
    return {
      titre,
      lignes: lues.map((l) => {
        const acquis = l.cellules.flatMap((c) => c.acquis.map((b) => {
          if (!b.autres) return b;
          const options = competencesDesAutres(l, c.colonne);
          return options.length >= 2 ? { valeur: b.valeur, choix: options, nombre: 1 } : { valeur: b.valeur, raison: 'inconnue', texte: b.texte };
        }));
        // `au_choix` : les résistances à choisir de la ligne, chacune { rang (1, 2… dans la ligne, celui de personnage_resistance_choix), crans, options }
        const au_choix = [];
        let choix = false;
        for (const c of l.cellules) {
          if (c.resistances.autres === undefined) {
            choix ||= c.resistances.choix;
            continue;
          }
          const options = etatsDesAutres(l, c.colonne);
          if (options.length >= 2) au_choix.push({ rang: au_choix.length + 1, crans: c.resistances.autres, options });
          else choix = true;
        }
        return {
          ethnie_id: l.ethnie_id,
          cellules: l.cellules.map(({ libelle, valeur }) => ({ libelle, valeur })),
          ...resistancesEcrites({ effets: l.cellules.flatMap((c) => c.resistances.effets), choix, ...(au_choix.length ? { au_choix } : {}) }),
          ...(acquis.length ? { acquis } : {}),
        };
      }),
    };
  };
  const rangDeRace = (id) => (ORDRE_DES_RACES.includes(id) ? ORDRE_DES_RACES.indexOf(id) : ORDRE_DES_RACES.length);
  const races = lignes(db, `
    SELECT r.id, r.nom, r.ap, r.am, r.mono_magie, r.sante_depart, r.chakra_depart, r.barriere_bonus, r.vitesse_sol, r.vitesse_nage, r.don_base,
           r.dons_tableau_titre, r.avantages
    FROM race r`)
    .sort((a, b) => rangDeRace(a.id) - rangDeRace(b.id) || a.nom.localeCompare(b.nom, 'fr'))
    .map((r) => {
      const entree = entrees.find((e) => e.id === r.id) ?? { id: r.id, data: { title: r.nom, mots_cles: [] } };
      const nature = raceKind(entrees, entree);
      return {
        // sa couleur : la classe de sa nature (lib/palette-css.mjs, famille `race`, celle de /races/ et des pages de race), jamais un hex
        id: r.id, nom: r.nom, nature, classe: classeDeRace(nature),
        sante: r.sante_depart, chakra: r.chakra_depart, barriere: r.barriere_bonus ?? 0, vitesse_sol: r.vitesse_sol, vitesse_nage: r.vitesse_nage,
        ap: r.ap ?? 0, am: r.am ?? 0, don_base: r.don_base, mono_magie: r.mono_magie === 1,
        // le don de base lu comme une action (décision R173 : « Méditation (Action 3 fois/jour) » de l'onglet, R13 ; lib/limite-texte.mjs, dans le texte,
        // jamais par son nom) : { type, limite } ; absent quand le texte n'écrit pas d'action
        ...(typeDActionEcrit(r.don_base) ? { don_base_action: { type: typeDActionEcrit(r.don_base), limite: limiteEcrite(r.don_base) } } : {}),
        classes: accesClasses.get(r.id) ?? [],
        magies: magiesInnees.get(r.id) ?? [],
        bornes: Object.fromEntries((bornes.get(r.id) ?? []).map((b) => [b.caracteristique_id, [b.minimum, b.maximum]])),
        dons: donsDeRace.get(r.id) ?? [],
        dons_tableau: tableauDeDons(r.id, r.dons_tableau_titre),
        // les avantages de l'onglet de la race, tels qu'écrits (race.avantages ; null sinon) : le moteur y lit ce qui change le poids portable
        // (décision R165 (6), Lamia : « peut porter une armure légère même si la classe l'interdit »), dans le texte, jamais par le nom de la race
        avantages: r.avantages ?? null,
      };
    });

  const ethnies = lignes(db, `
    SELECT id, race_id, nom, magie_id, bonus_pv, bonus_chakra, bonus_barriere, bonus_ap, bonus_am, bonus_vitesse FROM ethnie ORDER BY ordre`)
    .map((e) => ({ id: e.id, race_id: e.race_id, nom: e.nom, magie_id: e.magie_id, sante: e.bonus_pv ?? 0, chakra: e.bonus_chakra ?? 0,
      barriere: e.bonus_barriere ?? 0, ap: e.bonus_ap ?? 0, am: e.bonus_am ?? 0, vitesse: e.bonus_vitesse ?? 0 }));

  // Magies : ce qu'elles offrent (onglet « Magie » de la fiche), dieux innés, incompatibilités, mono-magie (R15) et ses exceptions (R20).
  const dieuxDeMagie = parCle(lignes(db, 'SELECT magie_id, dieu_id FROM magie_dieu ORDER BY magie_id, rang'), 'magie_id', (r) => r.dieu_id);
  const incompatibles = parCle(lignes(db, 'SELECT a, b FROM v_magie_incompatible'), 'a', (r) => r.b);
  const secondaires = parCle(lignes(db, 'SELECT magie_id, ethnie_id FROM magie_ethnie_secondaire WHERE ethnie_id IS NOT NULL'), 'magie_id', (r) => r.ethnie_id);
  // Ses résistances et vulnérabilités : les listes de la page de la magie (magie_resistance, classeur V8), magies et altérations d'état, un cran
  // chacune ; et l'altération qui lui est liée (etat_magie), à laquelle un don « … à la magie innée et son altération d'état » donne un cran.
  // Les types de dégâts physiques aussi (décision R174, cible_type « physique ») : `{ type: 'physique', id: 'estoc' | 'taille' | 'frappe', crans }`,
  // l'id étant celui de DEGATS_PHYSIQUES (lib/fiche-moteur.mjs) ; aujourd'hui les trois vulnérabilités du Potentiel Illimité (« Surtension corporelle »),
  // un palier personnel dont l'annulation en Mode Hyper (R172, R174) n'est pas une donnée de la table.
  const resistancesDeMagie = parCle(lignes(db, `SELECT magie_id, sens, cible_type, COALESCE(cible_magie_id, cible_etat_id, cible_physique) AS cible_id
                                                 FROM magie_resistance ORDER BY magie_id, sens, cible_type, rang`), 'magie_id',
    (r) => ({ type: r.cible_type, id: r.cible_id, crans: r.sens === 'resistance' ? 1 : -1 }));
  // Une magie peut avoir deux altérations liées depuis la 0117 (l'Ombre : Peur, et Somnolence pour la spécialisation SONGE). Le cran d'un don « … à la
  // magie innée et son altération d'état » va à celle qui a une résistance : la Peur, jamais la Somnolence, qui n'en a pas « comme les altérations
  // physiques » (décision R250, MAJ-G9). Elle se reconnaît en base, sans dépendre de l'ordre des altérations : une altération que visent les listes
  // `magie_resistance` (cible_type « etat », en résistance ou en vulnérabilité) ; aucune ligne de la fiche ne porte donc la Somnolence.
  const etatDeMagie = new Map();
  for (const r of lignes(db, `SELECT em.magie_id, em.etat_id FROM etat_magie em JOIN etat e ON e.id = em.etat_id
                              WHERE em.etat_id IN (SELECT cible_etat_id FROM magie_resistance WHERE cible_type = 'etat') ORDER BY e.ordre`)) {
    if (!etatDeMagie.has(r.magie_id)) etatDeMagie.set(r.magie_id, r.etat_id);
  }
  // plafond de NPM des sorts d'un personnage de cette magie innée (magie.npm_plafond, NULL = aucun : décision R188, migrations 0097 et 0178 ; le Potentiel Illimité)
  const npmPlafondDesMagies = new Map(lignes(db, 'SELECT id, npm_plafond FROM magie WHERE npm_plafond IS NOT NULL').map((r) => [r.id, r.npm_plafond]));
  // les deux spécialisations de chaque magie, hors le Potentiel Illimité (magie_specialisation : décision R236, migration 0117), dans l'ordre du tableau
  // de la page (`ordre`, 1 puis 2) : { id, nom, ordre, description }, le nom tel qu'écrit ; la fiche en tire le choix du bi-magie
  // (personnage_specialisation_magie) ; `description` (magie_specialisation.description, null sans texte) : l'infobulle de sa pastille (décision R260 (3))
  const specialisationsDesMagies = parCle(lignes(db, 'SELECT id, magie_id, nom, ordre, description FROM magie_specialisation ORDER BY magie_id, ordre'), 'magie_id',
    (x) => ({ id: x.id, nom: x.nom, ordre: x.ordre, description: x.description ?? null }));
  const magies = lignes(db, `
    SELECT id, nom, caracteristique_id, caracteristique_brut, sante_offerte, chakra_offert, mono_magie, barre4_ressource, barre4_max, explication FROM magie ORDER BY ordre`)
    .map((m) => ({
      // sa couleur : les classes de la palette (lib/palette-css.mjs, posées sur chaque page), jamais un hex : `classe` (--couleur, --couleur-texte) et
      // `classe_2`, la classe de second rang (--couleur-2 : la magie acquise du dégradé des cadres)
      id: m.id, nom: m.nom, classe: classeDeMagie(m.nom), classe_2: classeDeSecondeMagie(m.nom),
      caracteristique_id: m.caracteristique_id, caracteristique_brut: m.caracteristique_id ? null : m.caracteristique_brut,
      sante: m.sante_offerte ?? 0, chakra: m.chakra_offert ?? 0, mono_magie: m.mono_magie === 1,
      barre4: m.barre4_ressource ? { ressource: m.barre4_ressource, max: m.barre4_max } : null,
      dieux: dieuxDeMagie.get(m.id) ?? [], incompatibles: incompatibles.get(m.id) ?? [], ethnies_secondaires: secondaires.get(m.id) ?? [],
      resistances: resistancesDeMagie.get(m.id) ?? [], etat_id: etatDeMagie.get(m.id) ?? null,
      // l'explication de la magie, telle qu'écrite (magie.explication ; null sinon) : le moteur y lit ce qui borne le poids portable (décision R165 (6),
      // Potentiel Illimité : « Impossible de porter des armures lourdes ou boucliers lourds même si la classe vous le permet »), dans le texte
      explication: m.explication ?? null,
      // le plafond de NPM des sorts qu'il choisit quand c'est sa magie innée (magie.npm_plafond, décision R188) : NPM des sorts = min(puissance magique du
      // niveau, max(ce plafond, `npm_plafond` des dons acquis)) ; il ne borne que le choix des sorts (R188 (2)) ; null sans plafond
      npm_plafond: npmPlafondDesMagies.get(m.id) ?? null,
      // ses spécialisations magiques (R236 (1)) : deux, aucune pour le Potentiel Illimité
      specialisations: specialisationsDesMagies.get(m.id) ?? [],
    }));

  const dieux = lignes(db, 'SELECT id, nom FROM dieu ORDER BY ordre_choix IS NULL, ordre_choix, nom');
  // Métiers : bonus par rang, chacun vers une compétence (son Acquis) ou l'initiative, un rang à plusieurs compétences étant un choix (décision R33) ;
  // artisanat et ses deux caractéristiques (R34) ; objets de départ par rang, les options d'un choix ensemble (R35)
  const bonusDesMetiers = parCle(lignes(db, 'SELECT metier_id, rang, texte, valeur, unite, competence_id, attribut FROM metier_bonus ORDER BY metier_id, rang, option'), 'metier_id');
  const objetsDesMetiers = parCle(lignes(db, 'SELECT metier_id, rang, texte FROM metier_objet_depart ORDER BY metier_id, rang, option'), 'metier_id');
  const parRang = (rows, creer, ajouter) => {
    const rangs = [];
    for (const r of rows ?? []) ajouter((rangs[r.rang - 1] ??= creer(r)), r);
    return rangs.filter(Boolean);
  };
  // `apport` : ce que le métier apporte, ses champs de /metiers/ tels qu'écrits dans la base (libellés de CHAMPS_DU_CORPS, sans la description ; un
  // champ vide omis) ; l'infobulle de son option dans la liste Métier de la fiche (demande du propriétaire)
  const CHAMPS_D_APPORT = CHAMPS_DU_CORPS.filter((c) => c.colonne !== 'description');
  const metiers = lignes(db, `SELECT id, nom, artisanat_texte, test_carac_1_id, test_carac_2_id, ${CHAMPS_D_APPORT.map((c) => c.colonne).join(', ')}
    FROM metier ORDER BY nom COLLATE NOCASE`)
    .map((m) => ({
      id: m.id, nom: m.nom,
      apport: CHAMPS_D_APPORT.filter((c) => m[c.colonne]).map((c) => ({ libelle: c.libelle, texte: m[c.colonne] })),
      bonus: parRang(bonusDesMetiers.get(m.id), (r) => ({ rang: r.rang, texte: r.texte, valeur: r.valeur, unite: r.unite, options: [] }),
        (rang, r) => rang.options.push({ competence_id: r.competence_id, attribut: r.attribut })),
      artisanat: m.artisanat_texte ? { texte: m.artisanat_texte, caracteristiques: m.test_carac_1_id ? [m.test_carac_1_id, m.test_carac_2_id] : [] } : null,
      objets: parRang(objetsDesMetiers.get(m.id), (r) => ({ rang: r.rang, options: [] }), (rang, r) => rang.options.push(r.texte)),
    }));

  // Classes : apport de départ, catégorie et couleur de /classes/ ; classe magique par sa catégorie ou l'Omnittant (ancien Archimage, même identifiant `classes/archimage` ; R6, R345 (2)), spécialité magique quand
  // son don de niveau 10 dit « considérer comme classe magique » (R7) ; dons à choix rangés en groupes (v_capacite_exclusive, comme la page de la classe) ;
  // magie innée qui réserve la classe (classe.magie_innee_id : l'Omnittant et le Potentiel Illimité, décision R23 ; plus imposée, R238 (5)), ou qui la ferme
  // (classe.magie_innee_exclue_id : le Mage Bleu et le Potentiel Illimité, décision R25) ; maîtrises d'armes de la classe (classe_maitrise_arme, avec
  // leur source et leurs parts : décisions R148 à R151) ; ses dons, pour le rappel des dons débloqués (demande du propriétaire), avec les parts de
  // maîtrise d'arme que donne chacun (`maitrise`, maitrise_arme_part : ses points, R32, R148), ses NM de sorts gagnés (`nm_gagnes`, R154), le plafond de
  // NPM qu'il relève (`npm_plafond`, R188) et, pour une base d'avant R345, s'il compte comme une condition d'emplacements de sorts (`condition_emplacements`, R189 abrogée : plus aucune ligne).
  // bonus de dégâts d'arme qu'écrit un don passif (lib/degats-texte.mjs : pastille des dégâts des armes, demande du propriétaire), sauf DONS_SANS_DEGATS ; rien sinon
  // et ses bonus de sorts (coût, dégâts, soin, portée : lib/sort-bonus-texte.mjs, décision R102). « Les dégâts de X, Y et Z augmentent de +N » (Tissière et les
  // dons de son écriture) donne les deux, d'une seule lecture (degatsDeMagieEcrits, décision R505) : `degats` sur une arme élémentaire de ces magies (R167),
  // `sorts` sur les dégâts de leurs sorts. Le dé qu'il donne à une famille d'armes (« Artilleur » : `de_des_armes`) et l'arme qu'il laisse utiliser en Symbiose
  // (« Matérialiste » : `arme_en_symbiose`) : décision R505. « Augmente tous les dégâts de +N » (décision R505 : tousLesDegatsEcrits) vaut de même pour toutes
  // les armes (`degats`) et pour les dégâts de tous les sorts (`sorts`)
  const sortsDeTousLesDegats = (d) => {
    const tous = d.type === 'passif' ? tousLesDegatsEcrits(d.effet) : null;
    return tous === null ? [] : [{ cible: 'degats', valeur: tous, vises: { tous: true } }];
  };
  // les dons à mécanique propre (lib/don-mecanique-texte.mjs), passifs seulement : une 4ᵉ barre (décision R512), le coup de patte et le bouclier qui frappe
  // (décision R511)
  const mecaniquesEcrites = (d) => {
    if (d.type !== 'passif') return {};
    const barre = barreDebloqueeEcrite(d.effet);
    const patte = coupDePatteEcrit(d.effet);
    const enPlus = desDePatteEcrits(d.effet);
    const bouclier = bouclierArmeEcrit(d.effet);
    const elementaire = patteElementaireEcrite(d.effet);
    return {
      ...(barre ? { debloque_barre: barre } : {}), ...(patte ? { coup_de_patte: patte } : {}), ...(enPlus ? { patte_en_plus: enPlus } : {}),
      ...(bouclier ? { bouclier_arme: bouclier } : {}), ...(elementaire ? { patte_elementaire: true } : {}),
    };
  };
  const degatsEcrits = (d) => {
    const b = d.type === 'passif' && !DONS_SANS_DEGATS.includes(d.id) ? bonusDeDegatsEcrit(d.effet) : null;
    const magie = d.type === 'passif' ? degatsDeMagieEcrits(d.effet) : null;
    const sorts = d.type === 'passif'
      ? [...bonusDeSortsEcrits(d.effet), ...(magie ? [{ cible: 'degats', valeur: magie.valeur, vises: { magies: magie.magies } }] : []), ...sortsDeTousLesDegats(d)] : [];
    const de = d.type === 'passif' ? deDesArmesEcrit(d.effet) : null;
    // ce qu'il fait du bouclier porté (Bouclier d'attaque, Bouragé, Mur du Boxeur : lib/bouclier-texte.mjs, décisions R255, R267)
    const bouclier = d.type === 'passif' ? effetDeBouclierEcrit(d.effet) : null;
    return {
      ...(b ? { degats: b } : {}), ...(sorts.length ? { sorts } : {}), ...(de ? { de_des_armes: de } : {}),
      ...(d.type === 'passif' && armeEnSymbioseEcrite(d.effet) ? { arme_en_symbiose: true } : {}),
      ...(bouclier ? { bouclier } : {}), ...(donneUnBouclier(d.effet) ? { boucliers_donnes: true } : {}),
    };
  };
  // ce qu'un passif écrit de la réussite critique (dans une posture, « (Posture Offensif) Augmente la réussite critique de +5% », Sci du Crit : décision
  // R180 ; tout le temps, « a +2 à la réussite critique » : décision R505 ; lib/critique-texte.mjs) et du malus d'une posture (« Diminue de 5% le malus pour
  // toucher une cible de la posture offensive » : décision R505, lib/posture-texte.mjs) ; un don actif ne joue pas en permanence (R128)
  const critiqueEtMalusEcrits = (d) => {
    const critique = d.type === 'passif' ? critiqueDuDon(d.effet) : null;
    const malus = d.type === 'passif' ? malusDePostureDiminue(d.effet) : null;
    return { ...(critique ? { critique } : {}), ...(malus ? { malus_diminue: malus } : {}) };
  };
  // d'une entrée Passif du tableau du Mage Bleu (décision R181), seulement ces trois lectures d'un don de classe (décision R505 : « Force solaire », « Science
  // du critique », « Téméraire »). Les autres lecteurs n'y passent pas : ils ajouteraient des mentions « selon la situation » (« Moteur thermique ») et
  // liraient un contresens (« augmente la faiblesse à la foudre » de « Gluant », pris pour une résistance)
  const entreeEcrite = (e) => {
    const sorts = sortsDeTousLesDegats(e);
    return { ...(sorts.length ? { degats: bonusDeDegatsEcrit(e.effet), sorts } : {}), ...critiqueEtMalusEcrits(e), ...crans(e) };
  };
  // les crans que l'entrée donne à la résistance de l'armure portée, et le cran qu'elle retire à une magie (« Gluant » : la Foudre), lus avec ou sans
  // armure par resistancesDe (décision R506 ; lib/armure-texte.mjs)
  const crans = (e) => {
    const lu = e.type === 'passif' ? cransDArmureEcrits(e.effet) : null;
    if (!lu) return {};
    const magie = lu.faiblesse ? magies.find((m) => normalize(m.nom) === lu.faiblesse) : null;
    return { armure_crans: lu.crans, ...(magie ? { resistances: { effets: [{ type: 'magie', id: magie.id, crans: -1 }] } } : {}) };
  };
  // Familles d'armes : dé, paliers selon la Force (Pugilat), si une maîtrise peut s'y mettre (décision R45), contact ou distance (arme_famille.categorie,
  // décision R127 : « Arc / arbalète / arme de jet ou Bombe sont bien les 4 types d'armes à distance »), et les compétences que donnent ses armes (R48 :
  // arme.competence_brut, lib/arme-champs.mjs#competencesDArme), dans l'ordre de la table competence : la compétence du bonus de « l'arme choisie »
  // (décision R119 : « C'est cette arme qui détermine le bonus. En cas d'arme qui peu tout aussi bien avoir des armes lourdes et légère, ça reste au
  // choix » ; Arc : Arc ou Arme légère, R126)
  const rangDeCompetence = new Map(competences.map((k, i) => [k.id, i]));
  const ecrituresDesFamilles = parCle(lignes(db, 'SELECT famille_id, competence_brut FROM arme ORDER BY famille_id, ordre'), 'famille_id', (a) => a.competence_brut);
  // `nom_lecture` : le nom figé sous lequel la famille se lit aussi (décision R159, migration 0077) — par famillesAuChoix (les « sauf », R138) et par
  // l'import du classeur (une fiche exportée avant un renommage écrit l'ancien nom) ; plus de type élémentaire par famille (décision R401, migration 0165 :
  // chaque arme élémentaire est issue d'UNE arme de base, regles.armes_elementaires[].arme_id)
  const famillesDArmes = lignes(db, 'SELECT id, nom, nom_lecture, de_brut, note_brut, maitrisable, categorie FROM arme_famille ORDER BY ordre')
    .map((f) => ({
      id: f.id, nom: f.nom, nom_lecture: f.nom_lecture, de: f.de_brut, de_selon_force: desSelonLaForce(f.note_brut), maitrisable: f.maitrisable === 1, categorie: f.categorie,
      competences: [...new Set((ecrituresDesFamilles.get(f.id) ?? []).flatMap((e) => competencesDArme(e).map((k) => k.id)))]
        .sort((a, b) => rangDeCompetence.get(a) - rangDeCompetence.get(b)),
    }));
  // Les familles d'une maîtrise au choix d'une classe (décisions R119, R127, R138) : lib/maitrise-arme.mjs#famillesAuChoix, null quand son « sauf » ne se
  // lit pas ; FAMILLES_DES_SAUF y désigne des familles maîtrisables de la base, sinon le build s'arrête.
  for (const id of Object.values(FAMILLES_DES_SAUF)) {
    if (!famillesDArmes.some((f) => f.id === id && f.maitrisable)) throw new Error(`FAMILLES_DES_SAUF : la famille « ${id} » n'est pas une famille maîtrisable de la base`);
  }
  const amMagique = db.prepare("SELECT am_base FROM categorie_classe WHERE id = 'classe-magique'").get()?.am_base;
  if (!amMagique) throw new Error('categorie_classe « classe-magique » : am_base absent');
  const alternatives = parCle(lignes(db, 'SELECT capacite_id, autre_id FROM v_capacite_exclusive'), 'capacite_id', (r) => r.autre_id);
  // les noms d'avant un renommage sur le site de dev (lib/historique-site.mjs#valeursDAvant), des dons et des sorts, par id (clé primaire `id` des deux
  // tables) ; `nomsDAvant` rend { noms_d_avant } sans le nom actuel, ou rien
  // plus ceux que des migrations ont changés en gardant l'identifiant (référence data/references/noms-d-avant-des-migrations.json : R237 (4) et (11), lib/noms-d-avant-des-migrations.mjs)
  const deMigrations = nomsDAvantDesMigrations();
  const parId = (table) => {
    const noms = new Map([...valeursDAvant(db, table, 'nom')].map(([cle, n]) => [JSON.parse(cle).id, n]));
    for (const [id, anciens] of deMigrations.get(table) ?? []) noms.set(id, [...new Set([...(noms.get(id) ?? []), ...anciens])]);
    return noms;
  };
  const nomsDAvantDesDons = parId('capacite');
  const nomsDAvantDesSorts = parId('sort');
  const nomsDAvant = (noms, x) => {
    const avant = (noms.get(x.id) ?? []).filter((n) => n !== x.nom);
    return avant.length ? { noms_d_avant: avant } : {};
  };
  const capacites = parCle(lignes(db, `SELECT id, classe_id, specialite_id, niveau, nature, ligne, rang, nom, type, type_brut, limite_nombre, limite_periode, effet, remarque
                                        FROM capacite`), 'classe_id');
  const specialites = parCle(lignes(db, 'SELECT id, classe_id, rang, nom, description FROM specialite ORDER BY classe_id, rang'), 'classe_id');
  // le texte de présentation d'une classe ou d'une spécialité (infobulle d'une tuile de choix), tel qu'en base, sans les balises du glossaire comme tout
  // texte de ces règles (chargerReglesDeFiche : le texte affiché) ; null sans texte
  const texte = (v) => (typeof v === 'string' && v !== '' ? v : null);
  // Les sources de maîtrise d'arme (décisions R148 à R151), lues dans leurs tables de règles (maitrise_arme_part, maitrise_arme_part_liste et la vue
  // v_maitrise_arme_part_famille : écrites par lib/maitrise-arme.mjs, rejouées par test/maitrise-arme-sources.test.mjs ; rien n'est relu des textes ici) : les parts de chaque source, dans l'ordre
  // de son texte, { rang, genre ('imposee' | 'choix' | 'suit'), points (signés : le −1 de l'Épéiste), famille (la famille imposée, sinon null), options
  // (les familles d'une part à choisir, dans l'ordre d'arme_famille ; [] sinon), limite (points de la part au plus sur une même famille, R150 ; null) }.
  // `source_id` : l'identifiant de la source (le don, ou « <classe>#maitrise-arme:<rang> »), calculé de ses parents (migration 0167)
  const SOURCE = "coalesce(m.capacite_id, m.classe_id || '#maitrise-arme:' || m.classe_rang)";
  const optionsDesParts = parCle(lignes(db, `SELECT ${SOURCE} AS source_id, m.rang, o.arme_famille_id FROM v_maitrise_arme_part_famille o JOIN maitrise_arme_part m ON m.id = o.part_id
                                             JOIN arme_famille f ON f.id = o.arme_famille_id ORDER BY source_id, m.rang, f.ordre`), 'source_id');
  const partsDesSources = parCle(lignes(db, `SELECT ${SOURCE} AS source_id, m.rang, m.capacite_id, m.genre, m.points, m.arme_famille_id, m.limite_famille, m.sauf_arme_famille_id
                                             FROM maitrise_arme_part m ORDER BY source_id, m.rang`),
    'source_id', (p) => ({
      rang: p.rang, genre: p.genre, points: p.points, famille: p.arme_famille_id,
      options: (optionsDesParts.get(p.source_id) ?? []).filter((o) => o.rang === p.rang).map((o) => o.arme_famille_id), limite: p.limite_famille,
      // « (sauf si c'est dague) » (R346 (6)) : la famille suivie pour laquelle la part ne retire rien ; absente sans exception
      ...(p.sauf_arme_famille_id ? { sauf: p.sauf_arme_famille_id } : {}),
    }));
  // une incohérence des tables arrête le build (comme FAMILLES_DES_SAUF) : une famille imposée ou proposée qui n'est pas maîtrisable (jamais ARME DE
  // MONSTRES, R45) ; une source qui a plus d'une part à choisir (la fiche range ses choix par source et numéro du point : le point 1 compterait deux
  // fois ; le site de dev la refuse à la saisie, serveur/edition-maitrises.mjs#illisiblesDuDon) ; un don qui suit la maîtrise au choix de sa classe
  // (R151) quand sa classe n'a pas exactement une ligne `au_choix`
  const maitrisables = new Set(famillesDArmes.filter((f) => f.maitrisable).map((f) => f.id));
  for (const [source, parts] of partsDesSources) {
    const aChoisir = parts.filter((p) => p.genre === 'choix').map((p) => p.rang);
    if (aChoisir.length > 1) throw new Error(`maitrise_arme_part : ${source} a ${aChoisir.length} parts à choisir (${aChoisir.join(', ')}) : une seule par source, la fiche range ses choix par source et numéro du point`);
    for (const p of parts) {
      const nonMaitrisable = [p.famille, p.sauf ?? null, ...p.options].find((id) => id !== null && !maitrisables.has(id));
      if (nonMaitrisable) throw new Error(`maitrise_arme_part : ${source}, part ${p.rang} : la famille « ${nonMaitrisable} » n'est pas maîtrisable (R45)`);
    }
  }
  const lignesAuChoix = new Map(lignes(db, "SELECT classe_id, count(*) AS n FROM classe_maitrise_arme WHERE forme = 'au_choix' GROUP BY classe_id").map((r) => [r.classe_id, r.n]));
  for (const p of lignes(db, "SELECT m.capacite_id AS source_id, k.classe_id FROM maitrise_arme_part m JOIN capacite k ON k.id = m.capacite_id WHERE m.genre = 'suit'")) {
    const n = lignesAuChoix.get(p.classe_id) ?? 0;
    if (n !== 1) throw new Error(`maitrise_arme_part : ${p.source_id} suit la maîtrise au choix de ${p.classe_id}, qui en a ${n} (une seule attendue, R151)`);
  }
  const nmGagnes = new Map(lignes(db, 'SELECT capacite_id, nm FROM capacite_nm_gagne').map((r) => [r.capacite_id, r.nm]));
  // Plafond de NPM qu'un don acquis relève (capacite_npm_plafond : décision R188, migration 0097 ; « Semi-complet » de l'Omnittant), seulement pour une
  // magie innée qui a un plafond (`magies[].npm_plafond`) ; dons qui comptent comme une condition de plus dans les emplacements de sorts, comme une magie
  // acquise (capacite_condition_emplacements : décision R189, ABROGÉE par R345 (6) : « Grimoire » n'existe plus, la table n'a plus de ligne et R236 (5) se lit sans lui ; la
  // lecture reste pour une base d'avant). Valeurs de la base, jamais relues du texte du don
  const npmPlafondDesDons = new Map(lignes(db, 'SELECT capacite_id, npm FROM capacite_npm_plafond').map((r) => [r.capacite_id, r.npm]));
  const conditionsDEmplacements = new Set(lignes(db, 'SELECT capacite_id FROM capacite_condition_emplacements').map((r) => r.capacite_id));
  // Dons « Variable » du Mage Bleu (décision R181, migration 0088) : la magie que vise chaque don (capacite_variable.magie : 'innee', ou 'acquise' pour
  // Secondaire), et les entrées du tableau du bas de l'onglet de sa classe (classe_annexe_entree), dans l'ordre du tableau (une ligne par magie, puis
  // l'ordre du texte) : { id, magie_id (celle de sa ligne, classe_annexe_entree.magie_id), rang (dans sa ligne), nom, type ('passif', 'actif', 'action',
  // 'reaction'), type_brut (l'en-tête tel qu'écrit, « (Actif 2 fois/combat) »), limite ({ nombre, periode, genre } comme celle d'un don, R173 :
  // genreDeLaPeriode ; null sans limite « N fois/période »), effet } ; textes tels qu'en base, sans balises. Avec ses bonus chiffrés (`bonus` : don_bonus, décision
  // R502), et ce que trois phrases d'une entrée Passif disent d'un effet qui joue tout le temps (`degats` et `sorts`, `critique`, `malus_diminue` : décision R505,
  // entreeEcrite) ; rien d'autre n'est relu des textes ici
  const magiesVisees = new Map(lignes(db, 'SELECT capacite_id, magie FROM capacite_variable').map((r) => [r.capacite_id, r.magie]));
  const entreesDesClasses = parCle(lignes(db, `SELECT e.classe_id, e.id, e.magie_id, e.rang, e.nom, e.type, e.type_brut, e.limite_nombre, e.limite_periode, e.effet
      FROM classe_annexe_entree e JOIN magie m ON m.id = e.magie_id ORDER BY e.classe_id, m.ordre, e.rang`), 'classe_id',
  (e) => ({
    id: e.id, magie_id: e.magie_id, rang: e.rang, nom: e.nom, type: e.type, type_brut: e.type_brut,
    limite: e.limite_nombre !== null && e.limite_periode ? { nombre: e.limite_nombre, periode: e.limite_periode, genre: genreDeLaPeriode(e.limite_periode) } : null,
    effet: e.effet, ...bonusDuDon(e.id), ...entreeEcrite(e),
  }));
  // une maîtrise au choix porte ses familles (`au_choix` : familles, null si son « sauf » ne se lit pas ; décision R119) ; chaque ligne, sa source
  // (`source` : lib/maitrise-arme.mjs#idDeSourceDeClasse, l'identifiant que la fiche enregistre dans personnage_maitrise_choix) et ses parts
  const maitrises = parCle(lignes(db, 'SELECT classe_id, rang, brut, nombre, forme, categorie, sauf, sauf_arme_famille_id FROM classe_maitrise_arme WHERE nombre IS NOT NULL ORDER BY classe_id, rang'), 'classe_id',
    (r) => ({
      brut: r.brut, nombre: r.nombre, ...(r.forme === 'au_choix' ? { au_choix: { familles: famillesAuChoix(r, famillesDArmes) } } : {}),
      source: idDeSourceDeClasse(r.classe_id, r.rang), parts: partsDesSources.get(idDeSourceDeClasse(r.classe_id, r.rang)) ?? [],
    }));
  // « Maîtrise Armures » de la classe (classe_maitrise_armure, objet 'armure' : Classe Maverick V7 › A11:F13), lue nulle part avant la décision R165 (6) :
  // ses lignes d'armure telles qu'écrites, { rang, brut, poids_min, poids_max (« Légère », « Intermédiaire », « Lourde »), valeur_max (la valeur de
  // poids_max, 0 = Vêtement … 3 = Lourd : lib/fiche-format.mjs#valeurDuPoids) } ; [] pour une classe dont la case ne nomme aucune armure (Mage, Mage Vert,
  // Ocultomancien, Flagelleur, Omnittant). Le poids portable (le maximum des classes, puis les dons, la race, le Potentiel Illimité) est au moteur
  const boucliersDeClasse = new Map(lignes(db, "SELECT classe_id, max(classe_max) AS maximum FROM classe_maitrise_armure WHERE objet = 'bouclier' GROUP BY classe_id")
    .map((r) => [r.classe_id, r.maximum]));
  const maitrisesArmures = parCle(lignes(db, "SELECT classe_id, rang, brut, poids_min, poids_max FROM classe_maitrise_armure WHERE objet = 'armure' ORDER BY classe_id, rang"),
    'classe_id', (r) => ({ rang: r.rang, brut: r.brut, poids_min: r.poids_min, poids_max: r.poids_max, valeur_max: valeurDuPoids(r.poids_max) }));
  const objetsDesClasses = parCle(lignes(db, 'SELECT classe_id, rang, texte FROM classe_objet_depart ORDER BY classe_id, rang, option'), 'classe_id');
  const classes = lignes(db, `
    SELECT c.id, c.nom, c.sante_depart, c.chakra_depart, c.barriere_depart, c.categorie_id, c.magie_innee_id, c.magie_innee_exclue_id, k.libelle AS categorie, k.am_base,
           c.description
    FROM classe c JOIN categorie_classe k ON k.id = c.categorie_id ORDER BY c.ordre`)
    .map((c) => {
      const dons = capacites.get(c.id) ?? [];
      const entree = entrees.find((e) => e.id === c.id) ?? { id: c.id, data: { title: c.nom, mots_cles: [] } };
      const parSpecialite = (specialiteId) =>
        groupesDeChoix(dons.filter((d) => d.nature === 'choix' && d.specialite_id === specialiteId).map((d) => ({ ...d, alternatives: alternatives.get(d.id) ?? [] })))
          .filter((g) => g.options.length > 1)
          .map((g) => ({ niveau: g.niveau, specialite_id: specialiteId, options: g.options.map((o) => ({ id: o.id, nom: o.nom, type: o.type })) }));
      const specialitesDeLaClasse = (specialites.get(c.id) ?? []).map((s) => {
        const cartouche = dons.find((d) => d.nature === 'specialite' && d.specialite_id === s.id);
        return {
          id: s.id, nom: s.nom, rang: s.rang, magique: ditClasseMagique(cartouche?.effet),
          description: texte(s.description),
        };
      });
      return {
        // sa couleur : la classe de sa catégorie de /classes/ (lib/palette-css.mjs, famille `classe`, celle des pages de classe), jamais un hex
        id: c.id, nom: c.nom, categorie: c.categorie, classe: classeDUneClasse(entree),
        // son texte de présentation, tel qu'en base (sans les balises du glossaire ; null sans texte) : l'infobulle de sa tuile
        description: texte(c.description),
        // colonne de /classes/ (Parleur sous « Spéciales ») et son rang de gauche à droite
        groupe: (({ key, label }) => ({ key, label, ordre: CLASS_GROUPS.findIndex((g) => g.key === key) }))(classCategory(entree) ?? { key: 'speciales', label: 'Spéciales' }),
        // l'Omnittant (R345 : même identifiant que l'ancien Archimage, R6 s'y étend) est magique d'office
        magique: (c.am_base ?? 0) > 0 || c.id === 'classes/archimage',
        sante: c.sante_depart, chakra: c.chakra_depart, barriere: c.barriere_depart,
        magie_innee_id: c.magie_innee_id, magie_innee_exclue_id: c.magie_innee_exclue_id,
        specialites: specialitesDeLaClasse,
        choix: [null, ...specialitesDeLaClasse.map((s) => s.id)].flatMap(parSpecialite).sort((a, b) => a.niveau - b.niveau),
        maitrises: maitrises.get(c.id) ?? [],
        // ses objets de départ par rang, les options d'un choix ensemble, comme ceux d'un métier (guide : « L'inventaire de départ est déterminé par la Classe »)
        objets: parRang(objetsDesClasses.get(c.id), (r) => ({ rang: r.rang, options: [] }), (rang, r) => rang.options.push(r.texte)),
        maitrise_armures: maitrisesArmures.get(c.id) ?? [],
        // le plus grand bouclier qu'écrit la « Maîtrise Armures » de la classe ; null sans ligne de bouclier (décision R469 (2))
        bouclier_max: boucliersDeClasse.get(c.id) ?? null,
        // les entrées que ses dons « Variable » font obtenir (décision R181 : le tableau du bas de l'onglet du Mage Bleu) ; absente pour une classe sans tableau
        ...(entreesDesClasses.has(c.id) ? { entrees: entreesDesClasses.get(c.id) } : {}),
        dons: [...dons].sort((a, b) => a.niveau - b.niveau || a.ligne - b.ligne || a.rang - b.rang).map((d) => ({
          id: d.id, nom: d.nom, nature: d.nature, niveau: d.niveau, specialite_id: d.specialite_id, type: d.type, effet: d.effet,
          // les noms qu'il a portés avant un renommage sur le site de dev (historique_modification) : une fiche écrite avant se relit
          // (lib/fiche-tableur-import.mjs) ; absent pour un don jamais renommé
          ...nomsDAvant(nomsDAvantDesDons, d),
          // ce que la cellule de type écrit entre parenthèses (« 2 fois/combat », « 3 tours de recharge »), tel quel, comme la page de la classe
          precision: typeDeDon(d.type_brut).precision,
          // sa limite d'usage, lue dans son type (capacite.limite_nombre, limite_periode : « Actif (2 fois/combat) ») et son genre (décision R173 :
          // lib/limite-texte.mjs#genreDeLaPeriode : `combat`, remis par « Fin de combat » ; `manuel`, remonté à la main ; `rappel`) ; absente sans limite lue
          ...(d.limite_nombre !== null && d.limite_periode
            ? { limite: { nombre: d.limite_nombre, periode: d.limite_periode, genre: genreDeLaPeriode(d.limite_periode) } } : {}),
          // ses résistances et immunités, s'il est passif : un don actif ne joue pas en permanence (R128, R505), comme son critique et ses dégâts
          ...(d.type === 'passif' ? resistancesEcrites(resistancesDuTexte(d.effet, d.remarque)) : {}), ...degatsEcrits(d), ...mecaniquesEcrites(d),
          // ses bonus chiffrés (don_bonus : décision R502) ; absents pour un don qui n'en a pas
          ...bonusDuDon(d.id),
          // ses parts de maîtrise d'arme (maitrise_arme_part : décisions R148, R150, R151) et ses NM de sorts gagnés (capacite_nm_gagne : R154), quand il en a
          ...(partsDesSources.has(d.id) ? { maitrise: { parts: partsDesSources.get(d.id) } } : {}),
          ...(nmGagnes.has(d.id) ? { nm_gagnes: nmGagnes.get(d.id) } : {}),
          // un don « Variable » (décision R181) : la magie que vise sa liste, 'innee' ou 'acquise' (capacite_variable) ; absente pour un autre don
          ...(magiesVisees.has(d.id) ? { magie_visee: magiesVisees.get(d.id) } : {}),
          // le plafond de NPM qu'il relève (capacite_npm_plafond : R188) et s'il compte comme une condition d'emplacements de sorts
          // (capacite_condition_emplacements : R189, abrogée) ; absents pour un autre don
          ...(npmPlafondDesDons.has(d.id) ? { npm_plafond: npmPlafondDesDons.get(d.id) } : {}),
          ...(conditionsDEmplacements.has(d.id) ? { condition_emplacements: true } : {}),
          // exemplaires du même objet sur un emplacement de ceinture que le don permet (« Permet d'avoir 4 fois… », Mercenaire « Organisé » ; décision R89)
          ...(exemplairesDeCeintureEcrits(d.effet) ? { exemplaires_ceinture: exemplairesDeCeintureEcrits(d.effet) } : {}),
          ...(sacSansForceEcrit(d.effet) ? { sac_sans_force: true } : {}),
          // ses bonus d'acquis (« +7% Magie, +7% Médecine », « +7% Arme légères OU lourdes » : un choix ; décision R104)
          // (sauf les dons de DONS_SANS_ACQUIS : « Posture inébranlable », un texte seul, R255 (5) ; ces dons restent un passif écrit)
          ...(() => { const acquis = DONS_SANS_ACQUIS.includes(d.id) ? [] : horsDuTableau(lireAcquis(d.effet)); return acquis.length ? { acquis } : {}; })(),
          // le sort qu'il permet de préparer (« Préparation », « Chargement » : décision R115, lib/sort-bonus-texte.mjs#preparationEcrite)
          ...(() => { const preparation = preparationEcrite(d.effet); return preparation ? { preparation } : {}; })(),
          // son bonus de réussite critique et le malus de posture qu'il diminue, s'il est passif (décisions R180, R505 : critiqueEtMalusEcrits)
          ...critiqueEtMalusEcrits(d),
          // (plus de rappel du critique du premier coup écrit dans la remarque d'un don : R182 (5) est abandonnée, R346 (2), « Super coup » n'a plus de remarque)
        })),
      };
    });

  // Sorts : coût, portée, zone, dégâts/soins/barrière, effets et remarque tels qu'écrits, avec leurs expressions de NM (sort_bonus_maitrise) : la page les
  // montre à la valeur du NM du sort (lib/sort-maitrise.mjs#valeurAuNm, demande du propriétaire). Le mode (IC, imparable, inesquivable : sort_mode, valeur
  // de base) et l'expression de NM du type (« IC pour 3 NM ») donnent l'indication IC au NM du sort (lib/sort-maitrise.mjs#modesAuNm). Le type lui-même
  // (sort.type_brut, « Amplification (IC pour 3 NM) ») tel qu'écrit, pour la colonne « Type » du tableau des sorts de la fiche en tableur (au NM du sort).
  const champsAuNm = new Set(['type', 'cout', 'portee', 'zone', 'dsb', 'effets']);
  const modesDesSorts = parCle(lignes(db, 'SELECT sort_id, mode, libelle, fois FROM sort_mode ORDER BY sort_id, rang'), 'sort_id', (m) => ({ mode: m.mode, libelle: m.libelle, fois: m.fois }));
  const bonusDesSorts = parCle(lignes(db, 'SELECT sort_id, champ, nature, texte_brut, increment_brut, pas_nm, seuil_nm FROM sort_bonus_maitrise ORDER BY sort_id, champ, rang'),
    'sort_id', (b) => ({ champ: b.champ, nature: b.nature, texteBrut: b.texte_brut, incrementBrut: b.increment_brut, pasNm: b.pas_nm, seuilNm: b.seuil_nm }));
  const ciblesDesAccessoires = parCle(lignes(db, 'SELECT effet_id, cible, cible_id, valeur, choix FROM accessoire_effet_cible ORDER BY effet_id, rang'), 'effet_id',
    (c) => ({ cible: c.cible, cible_id: c.cible_id, valeur: c.valeur, choix: c.choix === 1 }));
  const attaques = new Set(lignes(db, "SELECT DISTINCT sort_id FROM sort_type WHERE type = 'attaque'").map((t) => t.sort_id));
  // ses types (sort_type : attaque, soin, amplification, protection…), pour les bonus du moment qui n'en visent que certains (décisions R101, R102)
  const typesDesSorts = parCle(lignes(db, 'SELECT sort_id, type FROM sort_type ORDER BY sort_id, type'), 'sort_id', (t) => t.type);
  // ses étiquettes (sort_mot_cle, migration 0067 : décision R114, « Sort grenade » ; migration 0079 : décision R164, « Sort fer »), par leur nom de
  // mot-clé protégé (lib/mots-cles-proteges.mjs : reconnu à son id entier, migration 0113 ; l'id d'un mot-clé que le site ne lit pas), dans l'ordre de
  // leur clé : les bonus écrits pour « les sorts "grenades" » visent les sorts qui la portent, jamais un sort par son nom
  // (lib/sort-bonus-texte.mjs#ETIQUETTES_DES_SORTS)
  const etiquettesDesSorts = parCle(lignes(db, `SELECT e.sort_id, e.mot_cle_id AS id, m.cle FROM sort_mot_cle e JOIN mot_cle m ON m.id = e.mot_cle_id
    ORDER BY e.sort_id, m.cle, e.mot_cle_id`), 'sort_id', (e) => nomDuProtege(e) ?? e.id);
  const sorts = lignes(db, 'SELECT id, magie_id, nom, niveau, specialisation_id, type_brut, cout_brut, cout_secondaire, portee_brut, zone_brut, dsb_brut, effets, remarque FROM sort ORDER BY magie_id, niveau, ordre')
    .map((s) => ({
      id: s.id, magie_id: s.magie_id, nom: s.nom, niveau: s.niveau,
      // la spécialisation magique dont le tableau porte le sort (R236 (1), sort.specialisation_id : NPM 3 à 5) ; null pour un sort commun (NPM 1 et 2)
      specialisation_id: s.specialisation_id ?? null,
      type: s.type_brut, cout: s.cout_brut, portee: s.portee_brut, zone: s.zone_brut, dsb: s.dsb_brut, effets: s.effets, remarque: s.remarque,
      // les noms qu'il a portés avant un renommage sur le site de dev (comme les dons) ; absent pour un sort jamais renommé
      ...nomsDAvant(nomsDAvantDesSorts, s),
      // le second coût (âmes, Sang… : décision R105) ou sa précision (« Par tour » : R106), sans expression de NM ; absent quand le sort n'en a pas
      ...(s.cout_secondaire ? { cout_secondaire: s.cout_secondaire } : {}),
      modes: modesDesSorts.get(s.id) ?? [],
      bonus: (bonusDesSorts.get(s.id) ?? []).filter((b) => champsAuNm.has(b.champ)),
      // un sort d'attaque (sort_type) reçoit les « Dégâts magie +N » d'un accessoire (décision R54)
      ...(attaques.has(s.id) ? { attaque: true } : {}),
      types: typesDesSorts.get(s.id) ?? [],
      ...(etiquettesDesSorts.has(s.id) ? { mots_cles: etiquettesDesSorts.get(s.id) } : {}),
      // un sort « Fer » (décision R167 : « la fiche signale seulement quand le sort et l'arme élémentaire ne sont pas du même élément ») : reconnu à son
      // étiquette « Sort fer » (sort_mot_cle 'sort-fer', migration 0079, décision R164 ; comme « Sort grenade », R114), jamais à son nom ; son élément est sa
      // magie (`magie_id`)
      ...(etiquettesDesSorts.get(s.id)?.includes('sort-fer') ? { fer: true } : {}),
    }));

  // Postures (sélecteur de la page, demande du propriétaire) : les six, dans l'ordre de la page « Postures » du Doc « Guide pour MJ » (posture.ordre ; la page
  // du site qui les montre est « Les postures », depuis le retrait de la page « Postures », décision R187), leur couleur et leurs effets du tableau de la fiche.
  // Avantages et inconvénients (décision R47, migration 0031) : `inconvenients` = les rangs des lignes du tableau de la fiche qui sont des inconvénients
  // (posture_effet.inconvenient), les autres sont des avantages ; `ordre_postures` : l'ordre des cases sur la fiche (demande du propriétaire : Offensif,
  // Neutre, Défensif, puis Focus, Vigilance, Symbiose).
  const ordre_postures = ['offensif', 'neutre', 'defensif', 'focus', 'vigilance', 'symbiose'].map((slug) => `guide/postures#posture:${slug}`);
  const lignesDePosture = lignes(db, "SELECT posture_id, rang, texte, inconvenient FROM posture_effet WHERE version = 'fiche' ORDER BY posture_id, rang");
  const effetsDePosture = parCle(lignesDePosture, 'posture_id', (r) => r.texte);
  const inconvenientsDePosture = parCle(lignesDePosture.filter((r) => r.inconvenient === 1), 'posture_id', (r) => r.rang);
  // les compétences où compte le bonus de réussite critique de la posture elle-même (table posture_critique : Offensif, toutes les compétences,
  // R473 ; Défensif, Esquive et Parade, R180) ; un don écrit pour une posture (Sci du Crit) n'y a plus de ligne : il n'est que mentionné (R182, Q90)
  const critiqueDesPostures = parCle(lignes(db, 'SELECT posture_id, bonus, competence_id FROM posture_critique ORDER BY posture_id, bonus, competence_id'), 'posture_id');
  const critiqueDe = (id, bonus) => (critiqueDesPostures.get(id) ?? []).filter((r) => r.bonus === bonus).map((r) => r.competence_id);
  const postures = lignes(db, 'SELECT id, nom FROM posture ORDER BY ordre')
    .map((p) => ({
      // sa couleur : la classe de la posture (lib/palette-css.mjs ; famille d'une zone, émise par pages/fiche/index.astro), jamais un hex
      id: p.id, nom: p.nom, classe: classeDePosture(p.id), effets: effetsDePosture.get(p.id) ?? [],
      inconvenients: inconvenientsDePosture.get(p.id) ?? [],
      // ce que chaque ligne change aux valeurs de la fiche (décision R100 : lib/posture-texte.mjs), au même rang que `effets` ; null = affichée seulement
      chiffres: (effetsDePosture.get(p.id) ?? []).map(effetDePosture),
      critique: { posture: critiqueDe(p.id, 'posture') },
    }));

  // Mode Hyper et Mode Hyper 100 % (demande du propriétaire : leurs cases à côté des postures, quand ils sont débloqués), lus en base, jamais dans le texte
  // d'une page (décision R187 (4) : « La fiche garde les mêmes valeurs et les mêmes textes ») : les niveaux, constantes de regle_constante tirées des textes
  // du classeur « Mode hyper et co » (`mode_hyper.niveau_deblocage` : « se débloque au niveau 2 de personnage », AA1 ; `mode_hyper.niveau_100` : « n'est
  // disponible qu'au niveau 10 de personnage », AA30) ; les puces du Mode Hyper 100 % et sa phrase « En revanche, … », lues dans son texte d'explication
  // (mode_texte, cellule AA30 entière : ses ids gardent le préfixe de la page « Liste des effets mode hyper », retirée par la migration 0095, identifiants
  // figés) ; les effets de base de la fiche (mode_hyper_lecture version 'fiche', valeurs retenues par la décision R5) ; l'effet de chaque magie (onglet de la
  // magie, comme sa page) et de chaque race (onglet de la race, décision R13).
  const niveauDuMode = (id) => {
    const r = db.prepare('SELECT valeur FROM regle_constante WHERE id = ?').get(id);
    if (!r) throw new Error(`regle_constante « ${id} » absente de la base : niveau du Mode Hyper introuvable (décision R187)`);
    return r.valeur;
  };
  const TEXTE_DU_CENT = 'guide/liste-des-effets-mode-hyper#texte:mode-hyper-100';
  const texteDuCent = lignes(db, 'SELECT texte FROM mode_texte WHERE id = ?', TEXTE_DU_CENT)[0]?.texte;
  if (!texteDuCent) throw new Error(`mode_texte « ${TEXTE_DU_CENT} » absent de la base : texte du Mode Hyper 100 % introuvable (décision R187)`);
  const effetsDuCent = [...texteDuCent.matchAll(/^- (.+)$/gm)].map((m) => m[1].trim());
  if (!effetsDuCent.length) throw new Error(`mode_texte « ${TEXTE_DU_CENT} » : aucun effet du Mode Hyper 100 % (puces « - … ») dans son texte`);
  const effetsHyperDesMagies = lignes(db, "SELECT magie_id, variante, effet FROM mode_hyper_effet WHERE version = 'onglet_magie'");
  const mode_hyper = {
    niveau: niveauDuMode('mode_hyper.niveau_deblocage'),
    effets: lignes(db, "SELECT effet FROM mode_hyper_lecture WHERE version = 'fiche' AND portee = 'general' ORDER BY rang").map((r) => r.effet),
    magies: Object.fromEntries([...parCle(effetsHyperDesMagies, 'magie_id')]
      .map(([id, rows]) => [id, Object.fromEntries(rows.map((r) => [r.variante, r.effet]))])),
    // ce que l'effet de chaque magie change aux valeurs de la fiche (décision R172 : lib/mode-hyper-texte.mjs, lu dans le texte, jamais par le nom),
    // par variante comme `magies` ; [] pour un effet seulement affiché
    chiffres_magies: Object.fromEntries([...parCle(effetsHyperDesMagies, 'magie_id')]
      .map(([id, rows]) => [id, Object.fromEntries(rows.map((r) => [r.variante, effetsDuModeHyper(r.effet)]))])),
    races: Object.fromEntries(lignes(db, "SELECT race_id, nom, effet FROM mode_hyper_effet WHERE version = 'onglet_race'")
      .map((r) => [r.race_id, { nom: r.nom, effet: r.effet, chiffres: effetsDuModeHyper(r.effet) }])),
    // la couleur des deux cases : la classe du mode (lib/palette-css.mjs, famille `mode`), jamais un hex
    classe: classeDuModeHyper('hyper'),
    cent: {
      classe: classeDuModeHyper('cent'),
      niveau: niveauDuMode('mode_hyper.niveau_100'),
      effets: effetsDuCent,
      suite: /^En revanche, (.+)$/m.exec(texteDuCent)?.[1]?.trim() ?? null,
    },
  };

  // Attaque à deux armes, une dans chaque main (décision R46 : « −20 % Attaque main directrice, −40 % Attaque main secondaire. Ce malus est réduit de moitié
  // avec des dagues ou en étant classe bimane. Les deux se cumulent » ; l'arme 1 est l'arme principale ; seulement avec deux armes de mêlée). Aucune table de
  // la base ne porte ces valeurs : elles sont écrites ici, d'après la décision. Armes de mêlée : toutes, sauf les types des armes des quatre classes
  // « Physiques Distance » (arc, arbalète, arme de jet, bombes), lecture validée avec la maquette (R46).
  const ambidextrie = { malus_directrice: 20, malus_secondaire: 40, diviseur: 2, type_dague: 'dague', classe: 'classes/bimane', types_a_distance: ['arc', 'arbalete', 'arme-de-jet', 'bombe'] };

  // Équipement : les catalogues de la base, avec ce qu'il faut pour choisir (nom, famille, cible d'une amélioration, AP/AM indiqués).
  const nomDeRessource = (id) => db.prepare('SELECT nom FROM ressource WHERE id = ?').get(id)?.nom ?? id;
  // `porte` d'une armure, de base ou élémentaire : ce que son effet écrit et que la fiche compte tant qu'elle est portée (décisions R515, R518 :
  // lib/armure-texte.mjs#effetsPortesEcrits), la caractéristique d'une croix par son identifiant (« AGI » : le début de son nom, sans accent) ; absent sans
  // rien à compter. Cassée ou incomplète, l'armure ne le donne plus : lib/fiche-moteur.mjs#effetsDeLArmurePortee
  const caracsDesCroix = lignes(db, 'SELECT id, nom FROM caracteristique').map((k) => ({ id: k.id, nom: k.nom.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase() }));
  const porteDe = (effet) => {
    const { croix: ecrites = [], ...portes } = effetsPortesEcrits(effet) ?? {};
    const croix = ecrites.flatMap((x) => {
      const k = caracsDesCroix.find((c) => c.nom.startsWith(x.lettre));
      return k ? [{ caracteristique_id: k.id, croix: x.croix }] : [];
    });
    return croix.length || Object.values(portes).some(Boolean) ? { porte: { ...portes, croix } } : {};
  };
  const equipement = {
    // dé de la famille, et ses paliers selon la Force quand sa note les écrit (Pugilat : « D6 1-2 Force, D8 3-4 Force, D10 5 Force ») ; `maitrisable` :
    // la famille a sa ligne dans les maîtrises (pas ARME DE MONSTRES, décision R45), toutes nomment les armes de l'équipement ; `categorie` (R127) et
    // `competences` (R48, R119) : plus haut, avant les classes
    familles_armes: famillesDArmes,
    // le dé de l'arme (« D8 au lieu du D10 » de son effet, sinon celui de son type ; NULL pour le Pugilat : selon la Force), son bonus de dégâts (« +N dégâts »)
    // et ses types de dégâts (arme_degats), pour la pastille des dégâts ; son type (arme_type) pour l'attaque à deux armes. Pour la fiche en tableur : son
    // effet tel qu'écrit dans l'onglet (arme.effet, null pour une arme de monstre) et sa portée, celle de la colonne de la page « Armes » (décision R50 :
    // « la portée écrite, 1 par défaut », lib/arme-champs.mjs#porteeDeLArme, d'après arme.portee_min / portee_max), écrite « N » ou « N - M ».
    // `solidite` : les crans de l'arme nue, ceux de la colonne « Solidité » de la page Armes (lib/arme-champs.mjs#durabiliteDeLArme : « 1 seul cran » de
    // son effet, sinon la base de l'onglet, 2, corrigée de « ±N cran », au moins 1) ; null pour une arme de monstre (famille sans maîtrise, décision R45 :
    // la page Armes ne l'affiche pas et ne lui écrit aucune durabilité). Pas `durabilite` : c'est la solidité du moment d'une arme de la fiche (R74).
    // `competences` : celles de CETTE arme (R48 : arme.competence_brut), les ids de sa pastille sur la page Armes, comme armes_elementaires[].competences
    armes: (() => {
      const types = parCle(lignes(db, 'SELECT arme_id, type_degats FROM arme_degats ORDER BY arme_id, type_degats'), 'arme_id', (r) => r.type_degats);
      const portee = (min, max) => porteeDeLArme({ portee_min: min, portee_max: max }).replace(/^(\d+)-(\d+)$/, '$1 - $2');
      return lignes(db, `SELECT a.id, a.nom, a.famille_id, a.type_id, a.mains, a.de_monstre, COALESCE(a.de, t.de) AS de, a.bonus_degats, a.effet, a.portee_min, a.portee_max, a.solidite_fixee,
                                a.solidite_delta, a.competence_brut, f.maitrisable
                         FROM arme a JOIN arme_famille f ON f.id = a.famille_id JOIN arme_type t ON t.id = a.type_id ORDER BY a.famille_id, a.ordre`)
        .map(({ portee_min, portee_max, solidite_fixee, solidite_delta, competence_brut, maitrisable, de_monstre, ...a }) => ({
          ...a, de_monstre: de_monstre === 1, competences: competencesDArme(competence_brut).map((k) => k.id), portee: portee(portee_min, portee_max), types_degats: types.get(a.id) ?? [],
          solidite: maitrisable === 1 ? durabiliteDeLArme({ solidite_fixee, solidite_delta }, soliditeDeBase.valeur) : null,
        }));
    })(),
    // « tous les bonus se cumulent une fois l'arme forgée » (page « Armes ») : celui de la composition et de l'amélioration ; de même les crans de solidité
    // de la composition et de l'amélioration (`cran_solidite`, `bonus_cran` : décisions R51, R74)
    // `effet_secondaire` : l'effet écrit du matériau en plus de ses dégâts (« +1d de dégâts contre les non-morts »), tel qu'écrit, montré parmi les passifs de
    // l'arme portée (décision R173, réponse du propriétaire : « Oui, dans ce lot D »), jamais lu par un calcul ; absent sans effet secondaire
    materiaux_armes: lignes(db, 'SELECT ressource_id, bonus_degats, cran_solidite, effet_secondaire FROM materiau_arme ORDER BY ordre')
      .map((m) => ({
        id: m.ressource_id, nom: nomDeRessource(m.ressource_id), bonus_degats: m.bonus_degats, cran_solidite: m.cran_solidite,
        ...(m.effet_secondaire?.trim() ? { effet_secondaire: m.effet_secondaire } : {}),
      })),
    // le matériau d'une arme choisie, par défaut (décision R49 : « son matériau (par défaut le fer) ») : le fer du tableau des matériaux d'arme, par son id
    // figé (arme-forge.mjs#MATERIAU_PAR_DEFAUT), jamais par son nom ; null si le site de dev l'a retiré du tableau
    materiau_arme_defaut: db.prepare('SELECT ressource_id AS id FROM materiau_arme WHERE ressource_id = ?').get(MATERIAU_PAR_DEFAUT)?.id ?? null,
    // `bonus_ap`, `bonus_am` : l'AP et l'AM d'une amélioration d'armure, d'armure élémentaire ou de bouclier, ceux du niveau choisi (décisions R76, R77)
    // et son coût, tel qu'écrit (`cout`) et en gemmes (cout_gemmes, cout_gemmes_qualite : « commune », « raffinee », « parfaite ») ou en pièces élémentaires
    // (cout_pieces_elementaires) : le tableau d'amélioration des armures élémentaires (décision R165 (2) ; les gemmes sont celles de la magie, table gemme).
    // Les armes : UN tableau (cible 'arme') pour l'arme du catalogue et l'arme élémentaire (décision R167, migration 0081 : « le niveau d'amélioration ne sert
    // que pour les calculs de solidité et de dégâts qui sont les mêmes pour l'amélioration matérielle de l'arme de base et pour l'arme élémentaire ») : son
    // `bonus_degats` et son `bonus_cran` au niveau choisi ; son coût (matériel ou élémentaire) ne sert pas à la fiche
    ameliorations: lignes(db, `SELECT id, cible, niveau, cout_brut, cout_gemmes, cout_gemmes_qualite, cout_pieces_elementaires, effet_brut, bonus_degats, bonus_ap,
                                      bonus_am, bonus_cran FROM amelioration_equipement ORDER BY cible, niveau`)
      .map((a) => ({
        id: a.id, cible: a.cible, niveau: a.niveau, effet: a.effet_brut, bonus_degats: a.bonus_degats, bonus_ap: a.bonus_ap, bonus_am: a.bonus_am, bonus_cran: a.bonus_cran,
        cout: a.cout_brut, cout_gemmes: a.cout_gemmes, cout_gemmes_qualite: a.cout_gemmes_qualite, cout_pieces_elementaires: a.cout_pieces_elementaires,
      })),
    // Armes élémentaires (décision R401, migration 0165, qui remplace R167 côté armes : 42 armes, 3 par magie, chacune issue d'UNE arme de base du catalogue,
    // `arme_id`, qu'il faut posséder ; la fiche propose « les armes élémentaires de ses magies (innée et acquise, sans le Potentiel Illimité) ») : dans
    // l'ordre du tableau (arme_elementaire.ordre), sa magie et la classe de la palette de celle-ci (`classe`, comme regles.magies[].classe, jamais un hex),
    // son bonus de dégâts (« +13 dégâts » : dégâts = dé de l'arme de base + bonus_degats + l'effet de la ligne d'amélioration), ses mains (`mains` :
    // arme-champs.mjs#mainsDUneArmeElementaire), sa portée ÉCRITE (`portee`, « N » ou « N - M », comme regles.armes[].portee ; absente : celle de l'arme de
    // base), ses types de dégâts physiques écrits par le tableau (`types_degats`, arme_elementaire_degats, ordre alphabétique ; vide : seul le type de sa
    // magie s'applique), ses compétences au choix du porteur (`competences` : arme_elementaire_type_competence selon le type de l'arme de base, « la
    // métamorphose s'adapte au porteur », dans l'ordre de la table competence), son effet tel qu'écrit (`effet`, 1re ligne de la case) et sa capacité (nom,
    // mode, texte). Sa solidité : constantes['piece_elementaire.solidite_base'] (4 crans) + bonus_cran de la ligne d'amélioration fondue des armes (les
    // crans des armures ne s'en mêlent pas).
    armes_elementaires: (() => {
      const portee = (min, max) => porteeDeLArme({ portee_min: min, portee_max: max }).replace(/^(\d+)-(\d+)$/, '$1 - $2');
      const degats = parCle(lignes(db, 'SELECT arme_elementaire_id, type_degats FROM arme_elementaire_degats ORDER BY arme_elementaire_id, type_degats'),
        'arme_elementaire_id', (r) => r.type_degats);
      const competences = parCle(lignes(db, `SELECT c.type_id, c.competence_id FROM arme_elementaire_type_competence c JOIN competence k ON k.id = c.competence_id
                                              ORDER BY c.type_id, k.ordre`), 'type_id', (r) => r.competence_id);
      return lignes(db, `SELECT e.id, e.nom, e.arme_id, a.type_id, a.famille_id, a.mains AS mains_de_base, e.magie_id, m.nom AS magie, e.deux_mains,
                                e.bonus_degats, e.portee_min, e.portee_max, e.effet_brut, e.capacite_nom, e.capacite_mode, e.capacite_texte
                         FROM arme_elementaire e JOIN magie m ON m.id = e.magie_id JOIN arme a ON a.id = e.arme_id ORDER BY e.ordre`)
        .map(({ magie, portee_min, portee_max, effet_brut, ...e }) => ({
          id: e.id, nom: e.nom, arme_id: e.arme_id, type_id: e.type_id, magie_id: e.magie_id, classe: classeDeMagie(magie), mains: mainsDUneArmeElementaire(e),
          bonus_degats: e.bonus_degats, ...(portee_min === null ? {} : { portee: portee(portee_min, portee_max) }), types_degats: degats.get(e.id) ?? [],
          competences: competences.get(e.type_id) ?? [], effet: effet_brut,
          capacite_nom: e.capacite_nom, capacite_mode: e.capacite_mode, capacite_texte: e.capacite_texte,
          // la limite d'usage qu'écrit sa capacité (décision R173 : lib/limite-texte.mjs, « (2 fois/combat) ») ; absente sans limite écrite
          ...(limiteEcrite(e.capacite_texte) ? { capacite_limite: limiteEcrite(e.capacite_texte) } : {}),
        }));
    })(),
    // Armes légendaires (décision R524) : une entrée par bloc choisissable des objets d'arme, lue de ses textes (lib/armes-legendaires.mjs), rangées par
    // famille puis par nom ; celles à arme d'origine (sans famille) en dernier. `id` : « <page>#<rang du bloc> ». Son arme de base : l'entrée de `armes`.
    armes_legendaires: [],   // remplie plus bas : elle lit `armes`, `materiaux_armes` et `familles_armes` ci-dessus
    // les parties de l'armure portée (décision R95) : chacune a sa solidité du moment ; « armure-complete », celle d'une armure à solidité unifiée
    emplacements_armure: lignes(db, "SELECT id, nom FROM armure_emplacement WHERE id <> 'bouclier' ORDER BY ordre"),
    // `solidite` et `solidite_uni` : le maximum de chaque partie et l'armure à solidité unifiée (« Solidité uni ») (décision R95 : lib/fiche-moteur.mjs#partiesDeLArmure)
    // `degats` : sa résistance ou sa faiblesse aux dégâts d'estoc, de taille ou de frappe (armure_degats, « x2 » : multiplicateur 2 ; pour une armure
    // particulière, sans case « Résistance », la double résistance qu'écrit son effet : lib/armure-champs.mjs#degatsDeLEffet), que le calcul des dégâts
    // reçus applique aux AP (décision R98 : lib/fiche-moteur.mjs#degatsRecus)
    armures: (() => {
      const enRegle = (r) => ({ sens: r.sens, type: r.type_degats, multiplicateur: r.multiplicateur ?? 1 });
      const degats = parCle(lignes(db, 'SELECT armure_id, sens, type_degats, multiplicateur FROM armure_degats ORDER BY armure_id, sens, type_degats'), 'armure_id', enRegle);
      // les bonus d'acquis qu'écrit son effet (« +25% Stabilité », « +5% Magie ou Concentration » : « Les bonus de race/classe/don/équipement vont dans la
      // case Acquis », guide « Fiche de personnage : Compétences » ; décision R104)
      // `porte` (porteDe) : comme l'acquis, il cesse quand l'armure est cassée (décisions R157, R158) ; le malus de la catégorie Lourd, lui, reste : « Non,
      // elle pèse toujours », R158
      // `effet` : son texte tel qu'écrit, montré (l'infobulle de son option dans la liste Armure : lib/fiche-moteur.mjs#infobulleDArmure ; demande du
      // propriétaire) ; le calcul n'en tire que ce que les lecteurs ci-dessous en lisent ; absent quand l'armure n'en a pas
      return lignes(db, 'SELECT id, nom, type, ap, am, solidite, solidite_uni, effet, materiau_ligne_id, materiau_colonne_id FROM armure ORDER BY ordre')
        .map(({ effet, materiau_ligne_id: ligne, materiau_colonne_id: colonne, ...a }) => {
          const acquis = horsDuTableau(lireAcquis(effet));
          // ses deux parts de matériau (une armure combinée), pour le matériau qu'un don renforce (décision R510) ; `traversee` : les types de dégâts
          // contre lesquels son AP ne compte pas (décision R506)
          const materiaux = [ligne, colonne].filter(Boolean).map(nomDeRessource);
          const traversee = apTraverseeEcrite(effet);
          return {
            ...a, degats: degats.get(a.id) ?? degatsDeLEffet(effet).map(enRegle), ...(materiaux.length ? { materiaux } : {}),
            ...(traversee.length ? { traversee } : {}), ...(acquis.length ? { acquis } : {}), ...porteDe(effet),
            ...(effet?.trim() ? { effet } : {}),
          };
        });
    })(),
    // la magie de chaque armure élémentaire (armure_elementaire.magie_id) : la fiche auto écrit l'élément d'une armure par le nom de sa magie, l'import en
    // tableur la retrouve par la magie et la catégorie de l'armure (lib/fiche-tableur-import.mjs)
    // les bonus de sorts qu'écrivent ses effets (« +4 dégâts avec les sorts d'Arcane » : lib/sort-bonus-texte.mjs, décision R102)
    // l'armure de la fiche quand une pièce élémentaire l'a transformée (décision R165 : une seule liste d'armures, celles des magies innée et acquise, sur
    // le fond de leur magie, `magies[].classe`) : `categorie`, son poids (« Vêtement » … « Lourd » : lib/fiche-format.mjs#valeurDuPoids) ; `ordre`,
    // celui des colonnes de l'onglet (une par magie : Sang, Arcane… Ombre ; le même pour les quatre poids) ; `effets`, les lignes de sa cellule « Effet(s) »
    // telles qu'écrites (armure_elementaire_effet). Rangées par magie (`ordre`), puis par identifiant (l'ordre des poids est à la page : valeurDuPoids)
    // `resistances` (décisions R165, R166 : « Le compter dans ce lot ») : les crans et immunités qu'écrivent ses effets, lus comme ceux des dons
    // (lib/resistance-texte.mjs : « … et immunité à la brûlure ») ; l'Arcane et la
    // Corruption tels qu'écrits (la colonne Arcane donne la Corruption, et l'inverse) ; absent quand ses effets n'en écrivent pas
    // `porte` (porteDe) : ce qu'écrivent ses effets permanents, compté dès qu'elle est portée (décision R518)
    // `actions` (décision R173 : « les effets "(Action)" et "(Réaction)" de l'armure élémentaire portée » ; réponse du propriétaire à Q79, « Deviennent des
    // actions » : aussi les effets « (actif) » et ceux qui écrivent une limite d'usage, « (1 fois par combat) ») : pour chaque effet qui écrit un type
    // (lib/limite-texte.mjs#typeDActionEcrit) ou une limite (limiteEcrite), lus dans le texte, { rang (armure_elementaire_effet.rang), index (dans
    // `effets`), type (null sans type écrit), limite (null sans limite écrite) } ; absent quand aucun effet n'en écrit (les autres effets sont des
    // passifs, montrés tels qu'écrits)
    armures_elementaires: (() => {
      const lignesDEffets = parCle(lignes(db, 'SELECT armure_elementaire_id, rang, texte FROM armure_elementaire_effet ORDER BY armure_elementaire_id, rang'),
        'armure_elementaire_id', (r) => ({ rang: r.rang, texte: r.texte }));
      return lignes(db, 'SELECT id, nom, categorie, magie_id, ap, am, ordre FROM armure_elementaire ORDER BY ordre, id')
        .map((a) => {
          const effets = (lignesDEffets.get(a.id) ?? []).map((e) => e.texte);
          const sorts = effets.flatMap(bonusDeSortsEcrits);
          const lues = effets.map((t) => lireResistances(t));
          const actions = (lignesDEffets.get(a.id) ?? []).flatMap((e, index) => (typeDActionEcrit(e.texte) || limiteEcrite(e.texte)
            ? [{ rang: e.rang, index, type: typeDActionEcrit(e.texte), limite: limiteEcrite(e.texte) }] : []));
          return {
            ...a, effets, ...(sorts.length ? { sorts } : {}), ...porteDe(effets.join('\n')),
            ...resistancesEcrites({ effets: lues.flatMap((l) => l.effets), choix: lues.some((l) => l.choix) }),
            ...(actions.length ? { actions } : {}),
          };
        });
    })(),
    // le bouclier (décision R481 : une forme, et autant d'unités de matériau que sa classe) : les formes (`boucliers`, bouclier_classe), les matériaux (AP, AM
    // et solidité d'une unité), les boucliers d'un seul matériau (leur nom, leur poids : R92) et les poids (Force minimum ; `classe` : la
    // classe de la couleur du poids, lib/palette-css.mjs, famille `poids`, émise par pages/fiche/index.astro, jamais un hex)
    boucliers: lignes(db, 'SELECT id, nom, classe FROM bouclier_classe ORDER BY classe'),
    materiaux_bouclier: lignes(db, 'SELECT ressource_id, ap, am, solidite FROM materiau_bouclier ORDER BY ordre')
      .map((m) => ({ id: m.ressource_id, nom: nomDeRessource(m.ressource_id), ap: m.ap, am: m.am, solidite: m.solidite })),
    boucliers_formes_matieres: lignes(db, 'SELECT id, classe_id, materiau_id, nom, ap, am, poids_id FROM bouclier ORDER BY classe_id, materiau_id'),
    poids_bouclier: lignes(db, 'SELECT id, nom, force_min FROM bouclier_poids ORDER BY ordre')
      .map((p) => ({ ...p, classe: classeDuPoids(p.id) })),
    // accessoires : l'effet, et ce qu'il change sur la fiche (accessoire_effet_cible, décision R54 : lib/fiche-moteur.mjs#effetsDesAccessoires) ; `usage` :
    // un effet activable (« (Action) » ou usage compté), listé parmi les actions de la fiche (décision R173 : lib/fiche-moteur.mjs#actionsDeLaFiche) ; `propriete_nom` : le nom de sa propriété (accessoire_propriete.nom, « Attributs »), écrit par la
    // fiche en tableur
    // `propriete_ordre` : l'ordre des propriétés (accessoire_propriete.ordre), celui des groupes de la liste des effets (décision R97)
    // (migration 0151 : la caractéristique, la valeur et la cible d'un attribut se lisent sur accessoire_effet_cible, plus sur l'effet)
    accessoires: lignes(db, `SELECT e.id, e.propriete_id, p.nom AS propriete_nom, p.ordre AS propriete_ordre, e.libelle, e.niveau, e.bonus_min, e.bonus_max, e.malediction, e.usage,
                                    (SELECT k.cible_id FROM accessoire_effet_cible k WHERE k.effet_id = e.id AND k.cible IN ('caracteristique', 'competence')
                                     ORDER BY k.rang LIMIT 1) AS caracteristique_id,
                                    b.valeur AS bonus_valeur,
                                    CASE b.cible WHEN 'sante' THEN 'Santé' WHEN 'barriere' THEN 'Barrière' WHEN 'chakra' THEN 'Chakra' WHEN 'initiative' THEN 'Initiative'
                                                 WHEN 'vitesse' THEN 'Vitesse' END AS bonus_cible
                             FROM accessoire_effet e JOIN accessoire_propriete p ON p.id = e.propriete_id
                             LEFT JOIN accessoire_effet_cible b ON b.effet_id = e.id AND b.rang = 1 AND e.propriete_id = 'attributs'
                                                               AND b.cible IN ('sante', 'barriere', 'chakra', 'initiative', 'vitesse')
                             ORDER BY e.propriete_id, e.ordre`)
      .map((a) => ({
        id: a.id, propriete: a.propriete_id, propriete_nom: a.propriete_nom, propriete_ordre: a.propriete_ordre, libelle: a.libelle, caracteristique_id: a.caracteristique_id, niveau: a.niveau, min: a.bonus_min, max: a.bonus_max,
        valeur: a.bonus_valeur, cible: a.bonus_cible, malediction: a.malediction === 1, usage: a.usage,
        effets: (ciblesDesAccessoires.get(a.id) ?? []),
        // un effet activable (`usage`, décision R173) : la limite d'usage qu'il écrit (lib/limite-texte.mjs : « (1 fois par combat) », « (1 semaine de
        // recharge) ») et « l'objet se brise après » (`se_brise` : l'accessoire quitte son emplacement dès qu'il est utilisé) ; absents sinon
        ...(a.usage && limiteEcrite(a.libelle) ? { limite: limiteEcrite(a.libelle) } : {}),
        ...(a.usage && seBriseEcrit(a.libelle) ? { se_brise: true } : {}),
        // « Augmente la réussite critique de 1%, peu importe le jet. » : un bonus de réussite critique sur toutes les compétences (décision R180 :
        // lib/critique-texte.mjs) ; absent sinon
        ...(critiqueDeLAccessoire(a.libelle) !== null ? { critique: critiqueDeLAccessoire(a.libelle) } : {}),
      })),
    ressources: lignes(db, 'SELECT id, nom, genre FROM ressource ORDER BY nom COLLATE NOCASE'),
    // la ceinture (décisions R81, R89) : les objets du catalogue qui y vont (v_objet_ceinture), avec la contenance écrite d'un carquois ou d'un sac
    // (sa quantité à la ceinture = ses projectiles), et les bâtons magiques, sous le nom que la fiche leur donne (lib/ceinture-texte.mjs#nomDeBaton)
    ceinture: {
      // le bâton magique pas encore réglé (décision R101 : sa magie et son niveau se choisissent dans le sac avant la ceinture)
      baton_a_regler: BATON_A_REGLER,
      objets: lignes(db, `SELECT v.famille, v.ressource_id, r.description FROM v_objet_ceinture v JOIN ressource r ON r.id = v.ressource_id
                          ORDER BY v.famille, v.ressource_id`)
        .map((o) => ({ ressource_id: o.ressource_id, famille: o.famille, ...(o.famille === 'contenant' ? { contenance: contenanceEcrite(o.description) } : {}) })),
      // ses effets passifs (décision R101 : lib/ceinture-texte.mjs#effetsDeBaton, comptés à la ceinture)
      batons: lignes(db, `SELECT b.id, b.magie_id, b.niveau, b.bonus_brut, m.nom AS magie FROM v_objet_ceinture v JOIN baton_magique b ON b.id = v.baton_id
                          JOIN magie m ON m.id = b.magie_id ORDER BY m.ordre, b.niveau`)
        .map((b) => ({ id: b.id, nom: nomDeBaton(b.magie, b.niveau), magie_id: b.magie_id, magie: b.magie, niveau: b.niveau, effets: effetsDeBaton(b.bonus_brut) })),
    },
    // le sac (décision R88, réponses du propriétaire du 2026-10-16 ; des valeurs de la décision, pas d'une table, comme regles.ambidextrie) : la
    // quantité d'une ligne, un nombre saisi de 1 à 99 (« Maxé à 99 pour l'inventaire »), et la Force dont compte le sac d'un personnage qui a le don
    // « Organisé » (« un inventaire équivalent à 5 de Force, quelque soit la force du personnage » : lib/fiche-moteur.mjs#donDuSacSansForce)
    sac: { quantite_max: 99, force_avec_le_don: 5 },
    // le sort préparé (décision R115 : « noter le résultat du jet de magie si réussi », « le jet de magie (le D100) » ; des valeurs de la décision, comme le
    // sac, que le CHECK de personnage_sort.prepare_jet garde aussi) : le jet se note de 1 à 100 (lib/fiche-moteur.mjs#sortsApresLeJet) ; la compétence
    // dont la plage de réussite critique est figée à la préparation (décision R182 (4) : « la plage de critique de Concentration » ; guide, « La magie en
    // jeu » : « Les mages rouge, bleu et vert lancent les leurs avec *Concentration* » ; personnage_sort.prepare_critique, lib/fiche-moteur.mjs#sortsApresPreparation)
    sort_prepare: { jet_min: 1, jet_max: 100, competence_id: 'concentration' },
  };

  // Les invocations (décision R130 : « avoir la liste des invocations possibles pour les sorts qui invoquent des créatures », « adapter le monstre invoqué en
  // fonction de ses NPM ») : par sort qui invoque, ses créatures dans l'ordre du classeur, leurs magies de marge (la première est celle du sort), le NPM d'une
  // marionnette, ce qui change avec le NPM (lib/creature-npm.mjs, `donneesNpm`), leurs capacités (« (NPM n) » : `npm`) et les effets d'un sacrifice
  // (« Effet "Manteau noir" » : `sort_id` du sort qui sacrifie). Le tableau « Amélioration cadavérique » est retiré (R237 (7), migration 0117).
  const { tableaux: tableauxDInvocation } = chargerInvocations(db);
  const invocations = tableauxDInvocation.filter((t) => t.invocation.sortId).map((t) => ({
    id: t.invocation.id,
    nom: t.invocation.nom,
    sort_id: t.invocation.sortId,
    magie_id: t.invocation.magieId,
    creatures: t.lignes.flatMap((l) => l.cases).map((c) => ({
      id: c.id,
      nom: c.nom,
      bloc: c.bloc,
      npm: c.npmDuBloc,
      magies: c.magiesDuBlocIds,
      donnees: c.donneesNpm,
      vitesse: c.vitesse,
      capacites: [...c.capacites.map((x) => ({ npm: x.npm, nom: x.nom, texte: x.texte })), ...c.communes.map((x) => ({ npm: null, nom: x.nom, texte: x.texte, commune: true }))],
      effets: c.effets.map((e) => ({ libelle: e.libelle, sort_id: e.sort_id, texte: e.texte })),
    })),
  }));

  // couleur de la pastille de l'alignement (demande du propriétaire : celle de son titre dans le guide pour MJ, lib/caracteristiques-postures.mjs) : sa
  // classe de la palette (famille d'une zone, émise par pages/fiche/index.astro), par nom ; `alignement_par_defaut` : celle d'un alignement inconnu
  const alignements = Object.fromEntries(Object.keys(COULEURS_ALIGNEMENTS).map((nom) => [nom, { classe: classeDAlignement(nom) }]));
  const alignement_par_defaut = { classe: classeDAlignement(null) };
  // la couleur d'un groupe de races (pures, hybrides), même vide : la classe de sa nature ; `neutre` : la classe de ce que la fiche montre sans couleur
  // de règle (la magie acquise « Aucune », un objet de départ au choix, une ethnie sans race choisie)
  const race_par_nature = Object.fromEntries(['pure', 'hybride'].map((nature) => [nature, { classe: classeDeRace(nature) }]));
  const neutre = { classe: CLASSE_NEUTRE };
  equipement.armes_legendaires = armesLegendaires(db, equipement, magies);

  return {
    constantes, am_classe_magique: amMagique, niveaux, caracteristiques, caracteristique_par_defaut, competences, initiative, races, ethnies, magies, dieux, metiers, classes, sorts, postures,
    ordre_postures, mode_hyper, ambidextrie, resistance_paliers, etats, alignements, alignement_par_defaut, race_par_nature, neutre, invocations, ...equipement,
    // le mot-clé du glossaire de chaque type de dégâts et de chaque magie (lib/mots-cles-des-valeurs.mjs, migration 0125) : { degats, magies }, null sans mot-clé
    liens: liensDesValeursFermees(db),
    // les libellés des mains d'une arme (R504), portés ici : le script de la page n'importe pas arme-champs.mjs
    libelles_des_mains: Object.fromEntries(MAINS.map((m) => [m.valeur, m.affiche])),
  };
}

/** regles.armes_legendaires (décision R524) : chaque bloc choisissable des objets d'arme, par famille (celles à arme d'origine en dernier) puis par nom. */
function armesLegendaires(db, { armes, materiaux_armes: materiaux, familles_armes: familles }, magies) {
  const blocs = lignes(db, `SELECT o.page_id AS objet_id, p.titre AS objet_nom, o.arme_origine, o.mode_super_effet, b.rang, b.titre, b.mode_super, b.type_objet,
                                   b.degats, b.solidite, b.competence, b.magie_requise, b.element, b.alignement, b.prise, b.texte, b.famille_id, b.arme_id
                            FROM objet_legendaire o JOIN page p ON p.id = o.page_id JOIN objet_legendaire_bloc b ON b.page_id = o.page_id
                            WHERE o.categorie = 'arme' ORDER BY o.page_id, b.rang`);
  const ordre = (a) => (a.famille_id === null ? familles.length : familles.findIndex((f) => f.id === a.famille_id));
  return blocs.map(({ objet_id, objet_nom, arme_origine, mode_super_effet, ...bloc }) => armeLegendaireDuBloc({
    objet: { id: objet_id, nom: objet_nom, arme_origine, mode_super_effet, adresse: adresseDeLaPageEnBase(db, objet_id) },
    bloc, base: armes.find((x) => x.id === bloc.arme_id) ?? null, magies, materiaux,
  })).filter(Boolean).sort((a, b) => ordre(a) - ordre(b) || a.nom.localeCompare(b.nom, 'fr'));
}

// ------------------------------------------------------------------------------------------------------------------ aide du champ « Entraînement »
/**
 * La page du guide qui dit où se notent les bonus d'entraînement et leurs limites (décision R71) : « S’entraîner », onglet Exploration des Règles
 * (« S’entraîner et exercer un métier » jusqu'à R184, qui en a tiré « Exercer un métier » : sa section « Ses limites » est restée ici, id figé).
 */
export const PAGE_DE_L_ENTRAINEMENT = 'guide/s-entrainer-et-exercer-un-metier';

/**
 * Le texte d'un lien du wiki écrit sans texte (`[[cible]]`) : le titre de la page qu'il vise quand `titreDe` le donne (aideDeLEntrainement le cherche
 * dans la base), sinon, pour une cible écrite comme un identifiant (« guide/s-entrainer »), son dernier segment, tirets en espaces, jamais
 * l'identifiant brut ; une autre cible (un titre, un alias : « Règles des métiers ») telle qu'écrite.
 */
function texteDuLien(cible, titreDe) {
  const c = cible.trim();
  const titre = titreDe?.(c);
  if (titre) return titre;
  return /^[a-z0-9-]+(?:\/[a-z0-9-]+)+$/.test(c) ? c.slice(c.lastIndexOf('/') + 1).replace(/-/g, ' ') : c;
}

/**
 * Un paragraphe Markdown en texte : un lien du site ou du wiki par son texte (texteDuLien pour un lien du wiki sans texte), sans couleur de case,
 * les sauts de ligne en espaces, sans gras (`**…**`, `__…__`) ni italique (`*…*`, `_…_`, seulement entre limites de mot : ni « 2 * 3 », ni
 * « nom_de_fichier »).
 */
const enTexte = (paragraphe, titreDe) => paragraphe
  .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
  .replace(/\[\[([^\]]+)\]\]/g, (_, cible) => texteDuLien(cible, titreDe))
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/\{couleur:[^}]*\}/g, '')
  .replace(/\s+/g, ' ')
  .replace(/\*\*|__/g, '')
  .replace(/(^|[^\p{L}\p{N}*])\*(?=\S)([^*]*?\S)\*(?![\p{L}\p{N}*])/gu, '$1$2')
  .replace(/(^|[^\p{L}\p{N}_])_(?=\S)([^_]*?\S)_(?![\p{L}\p{N}_])/gu, '$1$2')
  .trim();

/**
 * Le paragraphe du corps de cette page qui renvoie à la case « Entraînement » des dons (« Les bonus se notent dans la case **Entraînement** des dons »,
 * avec les limites qui le précèdent : « il ne peut améliorer que **15 compétences** au plus, et de **10 %** au plus chacune »), tel qu'écrit, en texte
 * (enTexte : la case peut être écrite en gras ou en italique) ; null quand la page ne l'écrit plus (elle se modifie sur le site de dev : l'aide de la
 * fiche se passe alors de citation, rien n'est réécrit ici). `titreDe(cible)` : le titre de la page que vise un lien du wiki sans texte, ou null.
 */
export function limitesDeLEntrainement(corps, titreDe = null) {
  for (const bloc of String(corps ?? '').split(/\n[ \t]*\n/)) {
    const t = bloc.trim();
    if (!t || /^(#|<!--|\||- |\* |\d+\. )/.test(t)) continue;
    const texte = enTexte(t, titreDe);
    if (/\bcase Entraînement\b/i.test(texte)) return texte;
  }
  return null;
}

/**
 * Le titre de la page que vise un lien du wiki (`[[cible]]`), d'après la base, comme lib/wikilinks.mjs#resolve : une cible avec « / » par son
 * identifiant ; sinon (ou cet identifiant absent) par la clé de son titre, de son nom court ou d'un alias (vue cle_page), quand une seule page la
 * porte ; null sinon (introuvable ou ambiguë).
 */
function titreDeLaCible(db, cible) {
  if (cible.includes('/')) {
    const page = db.prepare('SELECT titre FROM page WHERE id = ?').get(cible.toLowerCase());
    if (page) return page.titre;
  }
  const pages = db.prepare('SELECT DISTINCT p.id, p.titre FROM cle_page c JOIN page p ON p.id = c.page_id WHERE c.cle = ?').all(normalize(cible));
  return pages.length === 1 ? pages[0].titre : null;
}

/**
 * L'aide du champ « Entraînement » de la fiche (décision R71), écrite dans la page au build : { titre, texte } de la page du guide (plus de numéro de
 * chapitre depuis la refonte des pages du guide, 2026-10-18 : la page cite le titre seul, la fiche restant sans lien vers le guide,
 * docs/character-generator.md, « Compacte »), ou null si la page manque ou n'écrit plus ce paragraphe.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function aideDeLEntrainement(db) {
  const page = db.prepare('SELECT titre, corps_md FROM page WHERE id = ?').get(PAGE_DE_L_ENTRAINEMENT);
  const texte = page ? limitesDeLEntrainement(page.corps_md, (cible) => titreDeLaCible(db, cible)) : null;
  return texte ? { titre: page.titre, texte } : null;
}
