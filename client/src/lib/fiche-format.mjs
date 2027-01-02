// Format d'échange d'une fiche de personnage entre les pages du site et le service (client/serveur/, docs/serveur.md) : un objet JSON qui reprend
// les colonnes de la section 13 de data/schema.sql sous leur nom. Les colonnes de `personnage` sont à la racine ; chaque table de détail est une
// liste d'objets (ses colonnes, sans `personnage_id`) rangée sous sa clé de PARTIES_DE_FICHE. Rien de ce qui se calcule n'y figure (niveaux,
// santé, totaux…) : une fiche, ce sont les choix du joueur (docs/character-generator.md, « Fiches dans la base »).
// Quand les règles suppriment un don, une spécialité, un sort ou un métier qu'une fiche utilise, l'élément en est retiré et une ligne datée le rappelle
// à la fin de ses notes (décision R42 : serveur/fiches-retraits.mjs) ; le texte de cette ligne, et sa relecture par la page /fiche/, sont ici.
// Sans dépendance : importé par le service et par le navigateur.

/**
 * Tables de la section 13 (« PERSONNAGES ») de data/schema.sql, chacune après celles qu'elle cite (test serveur-base-vivante). Ici plutôt que dans
 * serveur/base-vivante.mjs (qui la réexporte) : serveur/edition-journal.mjs en tire ses tables interdites sans cycle d'imports.
 */
export const TABLES_FICHES = Object.freeze([
  'utilisateur', 'utilisateur_role', 'personnage', 'personnage_portrait', 'personnage_dieu', 'personnage_biographie_image', 'personnage_partage', 'personnage_classe', 'personnage_specialisation_magie', 'personnage_caracteristique', 'personnage_competence',
  'personnage_entrainement', 'personnage_acquis_choix', 'personnage_resistance_choix', 'personnage_don_choix', 'personnage_metier_bonus', 'personnage_capacite',
  'personnage_don_obtenu', 'personnage_sort', 'personnage_sort_prepare', 'personnage_livre_sort', 'personnage_maitrise_choix', 'personnage_arme', 'personnage_armure_partie', 'personnage_bouclier_materiau', 'personnage_accessoire', 'personnage_objet', 'personnage_action_usage', 'groupe',
  'groupe_membre', 'personnage_choisi', 'galerie_image', 'galerie_lien', 'galerie_fichier',
]);

/** Clé du JSON → table de détail. Toute table de la section 13 qui cite `personnage` en fait partie, sauf HORS_FICHE (test serveur-fiches). */
export const PARTIES_DE_FICHE = Object.freeze({
  classes: 'personnage_classe',
  // les dieux choisis (R478, migration 0196) : { dieu_id, rang } dans l'ordre choisi ; aucune ligne = rien choisi ; une réponse seule (lib/dieux-seuls.mjs) ne se mêle à rien
  dieux: 'personnage_dieu',
  // la spécialisation magique choisie par magie (décision R236, migration 0118) : { magie_id, specialisation_id } ; une ligne = un choix fait, aucune
  // ligne = choix en attente ; celle d'un mono-magie ou d'un Potentiel Illimité est gardée, sans effet
  specialisations_magie: 'personnage_specialisation_magie',
  caracteristiques: 'personnage_caracteristique',
  competences: 'personnage_competence',
  metier_bonus: 'personnage_metier_bonus',
  capacites: 'personnage_capacite',
  // l'entrée du tableau du bas de la classe qu'obtient chaque don « Variable » du Mage Bleu (décision R181, migration 0088) : { source (l'id du don),
  // entree_id (classe_annexe_entree) } ; un choix par don, une entrée une seule fois par fiche
  dons_obtenus: 'personnage_don_obtenu',
  sorts: 'personnage_sort',
  // un livre de sort lu, un seul par sort (R26), sur un sort de la liste ou non : son NM ne compte que si le sort est choisi (décision R169, migration 0082)
  livres_sorts: 'personnage_livre_sort',
  // une famille d'armes par point de maîtrise à choisir d'une source (décisions R148 à R153, migration 0076) : les points et les dés se calculent
  maitrise_choix: 'personnage_maitrise_choix',
  armes: 'personnage_arme',
  armure_parties: 'personnage_armure_partie',
  // les matériaux du bouclier (décision R481, migration 0197) : { rang, materiau_id, quantite }, un à trois matériaux, autant d'unités que la classe de la
  // forme (v_personnage_controle signale les autres cas, jamais refusés)
  bouclier_materiaux: 'personnage_bouclier_materiau',
  accessoires: 'personnage_accessoire',
  // le sac et la ceinture sont les deux lieux de personnage_objet (migration 0183 : LIEUX_DES_OBJETS) ; le JSON garde ses deux listes
  inventaire: 'personnage_objet',
  ceinture: 'personnage_objet',
  // les compteurs entamés des actions de la fiche (décision R173, migration 0085) : { action_id, restants } ; une action absente est au maximum
  actions_usage: 'personnage_action_usage',
  entrainements: 'personnage_entrainement',
  acquis_choix: 'personnage_acquis_choix',
  // la résistance au choix d'une ligne du tableau de la race (décision R124, migration 0069 : Drakos orange), ou à une magie au choix ou tirée d'un don
  // (décision R137, migration 0071 : Ocultomancien « Résilience » ; l'Anansi d'Arcane n'en relève plus depuis R339 ; décision R505 : une vulnérabilité de la
  // magie innée, Ocultomancien « Adaptation »)
  resistance_choix: 'personnage_resistance_choix',
  // le choix qu'un don demande à la fiche, famille d'armes ou endroit du corps (décisions R507 et R510, migration 0200) : { source (l'id du don),
  // arme_famille_id | zone } ; un choix par don, aucune ligne = choix en attente
  don_choix: 'personnage_don_choix',
});

/**
 * La source d'un choix de maîtrise d'arme (`maitrise_choix[].source` du JSON : l'id du don, ou « <classe>#maitrise-arme:<rang> » pour une ligne de classe) en
 * colonnes de personnage_maitrise_choix (migration 0167) : { capacite_id } pour un don, { classe_id, classe_rang } pour une ligne de classe ; null si ce n'est pas
 * un texte non vide. Une source qui ne se lit pas comme une ligne de classe est un don (comme la migration : jamais écartée).
 */
export function colonnesDeLaSourceDeMaitrise(source) {
  if (typeof source !== 'string' || source === '') return null;
  const m = /^(.+)#maitrise-arme:([1-9]\d*)$/.exec(source);
  return m ? { classe_id: m[1], classe_rang: Number(m[2]) } : { capacite_id: source };
}

/** L'inverse : la source (JSON) d'une ligne de personnage_maitrise_choix (ou de la vue v_personnage_maitrise_choix, qui la rend déjà). */
export const sourceDeMaitrise = (l) => (l.source !== undefined ? l.source : l.capacite_id ?? `${l.classe_id}#maitrise-arme:${l.classe_rang}`);

/** Les colonnes JSON d'une partie de fiche qui ne sont pas celles de sa table (le JSON garde `source`, la table la range en colonnes typées : 0167). */
export const COLONNES_JSON_DE_PARTIE = Object.freeze({ personnage_maitrise_choix: Object.freeze(['source', 'rang', 'arme_famille_id']) });

/** Le `lieu` de personnage_objet de chaque liste d'objets de la fiche (migration 0183 : avant, personnage_inventaire et personnage_ceinture). */
export const LIEUX_DES_OBJETS = Object.freeze({ inventaire: 'sac', ceinture: 'ceinture' });

/** Les tables de la fiche d'avant la migration 0183, que le service lit et écrit encore quand la base vivante est restée à l'ancien schéma (base d'avant). */
export const TABLES_D_OBJETS_D_AVANT = Object.freeze({ inventaire: 'personnage_inventaire', ceinture: 'personnage_ceinture' });

/**
 * Les sous-objets 1:1 d'une fiche, rangés dans leur propre table depuis la migration 0183 (relecture du 2026-12-14, F5 et F12) mais recomposés dans le JSON
 * comme avant : `personnage_portrait` (les quatre champs `portrait`, `portrait_x`, `portrait_y`, `portrait_zoom` de la racine ; une ligne seulement pour une fiche qui a
 * une image) et `personnage_sort_prepare` (les six champs `prepare*` de chaque ligne de `sorts[]` ; une ligne seulement pour le sort préparé, un seul par
 * fiche). Une table de ce genre n'est pas une clé de PARTIES_DE_FICHE ; elle ne cite pas `personnage` mais une autre table de la fiche (test serveur-fiches).
 */
export const SOUS_OBJETS_DE_LA_FICHE = Object.freeze({
  personnage_portrait: Object.freeze({ racine: Object.freeze({ portrait: 'image', portrait_x: 'x', portrait_y: 'y', portrait_zoom: 'zoom' }) }),
  personnage_sort_prepare: Object.freeze({ partie: 'sorts' }),
});

/** Les six champs d'un sort dans le JSON (clé) → leur colonne de personnage_sort_prepare ; `prepare` (0/1) est l'existence de la ligne. */
export const CHAMPS_DU_SORT_PREPARE = Object.freeze({
  prepare_jet: 'jet', prepare_posture_id: 'posture_id', prepare_hyper: 'hyper', prepare_cent: 'cent', prepare_critique: 'critique',
});

/**
 * Les images de la biographie (R479) : elles citent la fiche et en font partie (copie d'un prétiré, synchronisation, base vivante), mais ne voyagent
 * pas dans son JSON (leur poids dépasse CORPS_MAX) : une route les dépose une par une et sert leurs octets.
 */
export const IMAGES_DE_LA_FICHE = Object.freeze(['personnage_biographie_image']);

/** Tables qui citent une fiche sans en faire partie : le partage d'une fiche de joueur, les inscriptions dans les groupes de jeu, le personnage choisi pour le robot Discord et les images de la galerie (R445). */
export const HORS_FICHE = Object.freeze(['personnage_partage', 'groupe_membre', 'personnage_choisi', 'galerie_image']);

/** Colonnes de `personnage` que fixe le service, jamais la page : identifiant, nature, propriétaire, visibilité (un prétiré : à personne, visible de tous ; une fiche de joueur : son compte et son « Visible par », qui ont leurs routes et ne changent pas par un PUT, R318), instants. */
export const COLONNES_DU_SERVICE = Object.freeze(['id', 'nature', 'proprietaire_id', 'visibilite', 'cree_le', 'modifie_le']);

/** Champ du JSON qui n'est pas une colonne : la version de la fiche lue, rendue à l'enregistrement (deux modifications simultanées ne s'écrasent pas). */
export const CHAMP_VERSION = 'version';

/**
 * Colonnes que les règles ont retirées d'une table de la section 13, par table : la base vivante les perd à sa reconstruction sans bloquer
 * (serveur/base-vivante.mjs), et une fiche qui en porte encore une (fichier exporté avant, page restée ouverte) se lit sans elle (page /fiche/, service).
 * `statut` (brouillon, validé, archivé) : la fiche n'a plus de statut (demande du propriétaire, migration 0038). `nom` et `texte` d'un accessoire (le nom
 * donné à l'objet, l'effet hors table) : décision R97, migration 0060 ; ce qu'ils portaient est noté, daté, dans la fiche (accessoiresGardes).
 * `entrainement` (le texte libre de R71) : une ligne de texte de l'entraînement (décision R104, migration 0062 : entrainementEnLignes) ; `acquis` d'une
 * compétence : l'Acquis se calcule, les points saisis sont notés, datés, dans la fiche (acquisRetires). `nm_cadeau` d'un sort (les NM du MJ, sort par
 * sort : décision R26) : les NM du MJ sont ceux de la fiche, personnage.nm_mj, la somme de ses nm_cadeau (décision R118, migration 0066 : nmDuMjDesSorts) ;
 * le NM de chaque sort ne change pas. `arme_famille_id` d'un choix d'acquis (l'arme choisie du bonus « de l'arme choisie », décision R119) : l'arme du
 * bonus est la famille de la maîtrise au choix de la classe (décision R152, migration 0076) ; l'ancienne est notée, datée, avec les anciens dés
 * (décision R153 : maitrisesDAvant) ; la compétence du choix reste. `amelioration_elementaire_id` d'une arme (l'amélioration de l'élément posé sur une
 * arme du catalogue) : l'élément et son amélioration sont retirés et notés, datés, dans la fiche ; l'arme garde matériau, amélioration et durabilité
 * (migration 0081 ; décision R401 : armeDAvant).
 * `nm_livre` d'un sort (le NM d'un livre de sort, porté par la ligne du sort, décision R26) : le livre se note à part, indépendamment de la liste des
 * sorts (décision R169, migration 0082 : personnage_livre_sort, clé `livres_sorts`), un livre par sort à `nm_livre = 1`, rangé dans l'ordre de la
 * liste (livresDesSorts) ; le NM de chaque sort ne change pas. `bouclier_materiau_id` (le matériau unique du bouclier) : les matériaux sont la liste
 * `bouclier_materiaux` (décision R481, migration 0197 : personnage_bouclier_materiau), le matériau d'avant une ligne de rang 1 avec autant d'unités que la
 * classe de la forme (materiauxDuBouclierDAvant).
 */
export const COLONNES_RETIREES = Object.freeze({
  personnage: Object.freeze(['statut', 'entrainement', 'bouclier_materiau_id']), personnage_accessoire: Object.freeze(['nom', 'texte']), personnage_competence: Object.freeze(['acquis']),
  personnage_sort: Object.freeze(['nm_cadeau', 'nm_livre']), personnage_acquis_choix: Object.freeze(['arme_famille_id']),
  personnage_arme: Object.freeze(['amelioration_elementaire_id', 'type_degats_choisi']),
});

/**
 * Ce que la migration 0183 a déplacé hors de ses tables (relecture du 2026-12-14, F5, F11, F12), sans changer le JSON d'une fiche : les colonnes `prepare*` de
 * `personnage_sort` (devenues personnage_sort_prepare), `portrait*` de `personnage` (personnage_portrait) et les tables `personnage_inventaire` et
 * `personnage_ceinture` (personnage_objet). À la reconstruction de la base vivante, l'ancienne base qui les a encore est convertie (serveur/base-vivante.mjs,
 * CONVERSIONS_DE_FORME) ; ce ne sont ni des COLONNES_RETIREES ni des TABLES_RETIREES : le JSON garde ces champs et ces clés.
 */
export const COLONNES_DEPLACEES = Object.freeze({
  // `dieu_choisi_id` : la migration 0196 l'a rangé dans personnage_dieu (R478) ; le JSON, lui, a changé (`dieux`) : un envoi d'avant est converti (dieuChoisiEnDieux)
  personnage: Object.freeze(['portrait', 'portrait_x', 'portrait_y', 'portrait_zoom', 'dieu_choisi_id']),
  personnage_sort: Object.freeze(['prepare', 'prepare_jet', 'prepare_posture_id', 'prepare_hyper', 'prepare_cent', 'prepare_critique']),
});
export const TABLES_DEPLACEES = Object.freeze({ personnage_inventaire: 'personnage_objet', personnage_ceinture: 'personnage_objet' });

/**
 * Les NM du MJ d'une fiche d'avant la migration 0066, notés sort par sort (`nm_cadeau`, décision R26) : leur somme, les NM du MJ de la fiche (décision
 * R118 : « Les NM du MJ […] vaudront donc pour toute la fiche »). La même somme pour la base vivante (serveur/base-vivante.mjs), une fiche reçue d'une
 * page d'avant et la migration 0066.
 */
export const nmDuMjDesSorts = (sorts) => (Array.isArray(sorts) ? sorts : []).reduce((n, x) => n + (x && typeof x === 'object' ? entierPositif(x.nm_cadeau) : 0), 0);

/**
 * Vrai si la fiche reçue porte à la fois des NM du MJ sur ses sorts (`nm_cadeau` positif, avant la décision R118) et ceux de la fiche (`nm_mj`) : une
 * page d'avant qui a repris les NM du MJ d'une réponse, puis en a noté sur un sort ; on ne sait pas s'ils s'ajoutent, le service refuse (409).
 */
export const nmDuMjAvecCadeaux = (fiche) => Boolean(fiche) && typeof fiche === 'object' && 'nm_mj' in fiche && nmDuMjDesSorts(fiche.sorts) > 0;

/**
 * Les livres de sort d'une fiche d'avant la migration 0082, notés sur la ligne du sort (`nm_livre` = 1, décision R26) : un livre par sort qui en a un,
 * rangé dans l'ordre de la liste des sorts (`rang`, puis l'ordre reçu), dans le format de la décision R169 ([{ sort_id, rang }], rang de 1 à n). La même
 * règle pour la base vivante (serveur/base-vivante.mjs, COLONNES_CONVERTIES), une fiche reçue d'une page d'avant et la migration 0082.
 */
export function livresDesSorts(sorts) {
  const vus = new Set();
  return (Array.isArray(sorts) ? sorts : []).map((x, i) => ({ x, i }))
    .filter(({ x }) => x && typeof x === 'object' && !Array.isArray(x) && entierPositif(x.nm_livre) > 0 && !vide(x.sort_id))
    .sort((a, b) => entierPositif(a.x.rang) - entierPositif(b.x.rang) || a.i - b.i)
    .filter(({ x }) => !vus.has(x.sort_id) && vus.add(x.sort_id))
    .map(({ x }, n) => ({ sort_id: x.sort_id, rang: n + 1 }));
}

/**
 * Vrai si la fiche reçue porte à la fois un livre sur la ligne d'un sort (`nm_livre` positif, avant la décision R169) et les livres de la fiche
 * (`livres_sorts`) : une page d'avant qui a repris les livres d'une réponse, puis en a noté un sur un sort ; on ne sait pas s'ils s'ajoutent, le service
 * refuse (409), comme nmDuMjAvecCadeaux.
 */
export const livresAvecLivresDesSorts = (fiche) => Boolean(fiche) && typeof fiche === 'object' && 'livres_sorts' in fiche
  && livresDesSorts(fiche.sorts).length > 0;

/**
 * Les lignes d'entraînement d'un ancien texte d'entraînement (personnage.entrainement, décision R71) : une ligne de texte libre par ligne non vide du
 * texte, sans ses blancs de bord, rien pour un texte vide (décision R104 : « un texte libre pour les dons évènementiels »). La même conversion pour la
 * base vivante (serveur/base-vivante.mjs), une fiche reçue d'une page d'avant et la case L42 d'un classeur qu'on ne lit pas en compétences.
 */
export const entrainementEnLignes = (texte) => (typeof texte === 'string' ? texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : [])
  .map((l, i) => ({ rang: i + 1, competence_id: null, valeur: null, texte: l }));

/**
 * Vrai si la fiche reçue porte à la fois l'ancien texte d'entraînement (non vide) et des lignes d'entraînement (décision R104) : une page d'avant qui a
 * repris les lignes d'une réponse ; on ne sait pas les concilier, le service refuse (409).
 */
export const entrainementAvecLignes = (fiche) => typeof fiche?.entrainement === 'string' && fiche.entrainement.trim() !== ''
  && Array.isArray(fiche?.entrainements) && fiche.entrainements.length > 0;

/**
 * Ce qu'une fiche perd avec l'acquis saisi de ses compétences (décision R104, réponse « Lus dans les dons » : les acquis saisis d'avant sont retirés et
 * listés dans une note datée) : un descripteur par compétence dont l'acquis saisi est positif, dans l'ordre reçu. `noms.competence(id)` rend son nom.
 */
export function acquisRetires(competences, noms = {}) {
  return (Array.isArray(competences) ? competences : [])
    .filter((c) => entierPositif(c?.acquis) > 0)
    .map((c) => ({ nature: 'acquis', id: c.competence_id, nom: noms.competence?.(c.competence_id) ?? null, valeur: entierPositif(c.acquis) }));
}

/**
 * Tables que les règles ont retirées de la section 13, avec leur ancienne clé dans le JSON d'une fiche (PARTIES_RETIREES : l'inverse). Leurs lignes ne
 * se perdent jamais sans le dire : la base vivante les convertit à sa reconstruction (serveur/base-vivante.mjs, CONVERSIONS), et une fiche qui porte
 * encore leur clé (fichier exporté avant, page restée ouverte) est convertie à sa lecture (sansPartiesRetirees : service et page /fiche/).
 * `personnage_progression` (une ligne par niveau atteint) : les gains de niveau sont deux totaux, personnage.gains_sante et gains_chakra (décision R73,
 * migration 0045), la somme de ses lignes (gainsDeLaProgression).
 * `personnage_armure` (une armure par emplacement : armure complète, casque, torse…) : la fiche porte une seule armure complète, son amélioration, son
 * élément et l'amélioration de l'élément (décision R95, migration 0055 : COLONNES_DE_L_ARMURE de personnage), la ligne du premier emplacement
 * (armureDesArmures) ; la pièce gardée qui devient l'armure complète et chaque autre pièce différente sont notées, datées, dans la fiche
 * (lignesDesPiecesRetirees).
 * `personnage_maitrise_arme` (les dés par famille d'armes) : plus rien ne se saisit par famille, une famille se choisit par point de chaque source
 * (décision R148, migration 0076 : personnage_maitrise_choix) ; les anciens dés, et l'arme choisie de R119, sont notés en une ligne datée, aucun choix
 * n'est posé (décision R153 : maitrisesDAvant, ligneDeRetrait).
 */
export const TABLES_RETIREES = Object.freeze({
  personnage_progression: 'progression', personnage_armure: 'armures', personnage_maitrise_arme: 'maitrises_armes',
});
export const PARTIES_RETIREES = Object.freeze(Object.fromEntries(Object.entries(TABLES_RETIREES).map(([table, cle]) => [cle, table])));

const entierPositif = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(0, Math.trunc(Number(v))) : 0);

/**
 * Les gains de niveau d'une ancienne `progression` (lignes de personnage_progression : points_sante, points_chakra, de_choix, de_resultat), en deux
 * totaux (décision R73) : les points de chaque niveau, plus le résultat du dé sur la santé (« sante »), le chakra (« chakra ») ou les deux
 * (« les_deux » : « 1d4 pour les deux » compte sur chacun) ; un résultat absent compte 0. La même somme que la reconstruction de la base vivante
 * (serveur/base-vivante.mjs, CONVERSIONS) et que la migration 0045. Une liste absente ou vide donne 0 et 0.
 * @param {Array<{ points_sante?: number, points_chakra?: number, de_choix?: string | null, de_resultat?: number | null }> | null | undefined} lignes
 * @returns {{ gains_sante: number, gains_chakra: number }}
 */
export function gainsDeLaProgression(lignes) {
  let gains_sante = 0;
  let gains_chakra = 0;
  for (const l of Array.isArray(lignes) ? lignes : []) {
    if (!l || typeof l !== 'object') continue;
    const de = entierPositif(l.de_resultat);
    gains_sante += entierPositif(l.points_sante) + (l.de_choix === 'sante' || l.de_choix === 'les_deux' ? de : 0);
    gains_chakra += entierPositif(l.points_chakra) + (l.de_choix === 'chakra' || l.de_choix === 'les_deux' ? de : 0);
  }
  return { gains_sante, gains_chakra };
}

/**
 * Vrai si la fiche porte à la fois une `progression` non vide et l'un des deux totaux (gains_sante, gains_chakra) : les deux formes des gains de niveau,
 * qu'on ne sait pas concilier. C'est l'envoi d'une page d'avant la migration 0045 restée ouverte, après un premier enregistrement auprès du service à
 * jour : elle a repris les deux totaux de sa réponse (sans `progression`, d'où sa liste vidée) et renvoie avec eux les lignes saisies depuis, qui
 * peuvent être des gains nouveaux ou les anciens saisis de nouveau. Le service refuse alors d'enregistrer (409, serveur/fiches.mjs) : la page doit
 * être rechargée.
 */
export function progressionAvecGains(fiche) {
  if (!fiche || typeof fiche !== 'object' || Array.isArray(fiche)) return false;
  return Array.isArray(fiche.progression) && fiche.progression.length > 0 && ('gains_sante' in fiche || 'gains_chakra' in fiche);
}

/**
 * Colonnes de `personnage` qui portent l'armure de la fiche (décision R95, migration 0055), et la colonne de l'ancienne personnage_armure dont chacune
 * reprend la valeur (armureDesArmures, serveur/base-vivante.mjs#CONVERSIONS). Depuis la décision R165 (migration 0080), une fiche porte UNE armure, de
 * base (COLONNES_DE_L_ARMURE_DE_BASE : l'armure et son amélioration, cible « armure ») OU élémentaire (COLONNES_DE_L_ARMURE_ELEMENTAIRE : l'armure
 * transformée par une pièce élémentaire et son amélioration, cible « armure_elementaire », +1 à +5), jamais les deux ; les quatre colonnes restent, et
 * une fiche qui porte les deux est une fiche d'avant (l'« élément » posé sur l'armure, R95) : armureTransformee la convertit.
 */
export const COLONNES_DE_L_ARMURE = Object.freeze({
  armure_id: 'armure_id',
  armure_amelioration_id: 'amelioration_id',
  armure_elementaire_id: 'armure_elementaire_id',
  armure_amelioration_elementaire_id: 'amelioration_elementaire_id',
});
export const COLONNES_DE_L_ARMURE_DE_BASE = Object.freeze(['armure_id', 'armure_amelioration_id']);
export const COLONNES_DE_L_ARMURE_ELEMENTAIRE = Object.freeze(['armure_elementaire_id', 'armure_amelioration_elementaire_id']);

/**
 * Les poids d'armure, par valeur (décision R165 (6), « un enum numérique. 0=Vêtement 1= Léger 2=Intermédiaire 3=Lourd ») : le poids portable d'un
 * personnage est l'une de ces valeurs, au plus POIDS_PORTABLE_MAX (« Si un calcul dépasse lourd (3+) rester à 3 au max »).
 */
export const POIDS_DES_ARMURES = Object.freeze(['Vêtement', 'Léger', 'Intermédiaire', 'Lourd']);
export const POIDS_PORTABLE_MAX = POIDS_DES_ARMURES.length - 1;
/**
 * Le poids écrit, tel que les tables l'écrivent, et sa valeur (POIDS_DES_ARMURES) : armure.type et armure_elementaire.categorie (« Léger », « Lourd ») ;
 * les bornes de la « Maîtrise Armures » d'une classe, classe_maitrise_armure.poids_min / poids_max, au féminin (« Légère », « Lourde »).
 */
const VALEURS_DES_POIDS = Object.freeze({ 'Vêtement': 0, 'Léger': 1, 'Légère': 1, 'Intermédiaire': 2, 'Lourd': 3, 'Lourde': 3 });
/** La valeur d'un poids écrit (VALEURS_DES_POIDS) ; null pour un autre texte (« Familier », une armure de familier : aucun poids de fiche, R165 (1)). */
export const valeurDuPoids = (texte) => (typeof texte === 'string' && Object.hasOwn(VALEURS_DES_POIDS, texte) ? VALEURS_DES_POIDS[texte] : null);
/** Le type d'armure qu'une fiche de personnage ne porte jamais (décision R165 (1) : « Les armures de familier sont à mettre à part »). */
export const TYPE_FAMILIER = 'Familier';

/** Vrai si la fiche porte à la fois une armure de base et une armure élémentaire : une fiche d'avant la décision R165 (armure + « élément », R95). */
export const deuxArmures = (fiche) => Boolean(fiche) && typeof fiche === 'object' && !vide(fiche.armure_id) && !vide(fiche.armure_elementaire_id);

/**
 * La solidité des parties abîmées d'une armure, telle que la note d'un retrait la dit (« Casque 1, Torse 0 », migration 0080) : dans l'ordre des
 * emplacements (EMPLACEMENTS_D_ARMURE), le nom de chacun (`noms.emplacement(id)`, l'id sinon) et sa solidité ; null sans partie.
 * @param {Array<{ emplacement_id: string, solidite: number }>} parties
 */
export function partiesEnTexte(parties, noms = {}) {
  const lues = (Array.isArray(parties) ? parties : []).filter((p) => p && typeof p === 'object' && !vide(p.emplacement_id) && !vide(p.solidite))
    .sort((a, b) => rangDEmplacement(a.emplacement_id) - rangDEmplacement(b.emplacement_id));
  return lues.length ? lues.map((p) => `${noms.emplacement?.(p.emplacement_id) ?? p.emplacement_id} ${p.solidite}`).join(', ') : null;
}

/** Le niveau d'une amélioration (`noms.amelioration(id)`, sinon le niveau de son identifiant « <page>#amelioration:<cible>:<niveau> ») ; null sans amélioration. */
const niveauDeLAmelioration = (id, noms = {}) => {
  if (vide(id)) return null;
  const n = noms.amelioration?.(id) ?? Number(/:(\d+)$/.exec(String(id))?.[1]);
  return Number.isInteger(n) && n > 0 ? n : String(id);
};

/**
 * Ce que devient une fiche d'avant la décision R165 qui porte une armure ET un « élément » (R95) : « l'élément devient l'armure, avec l'amélioration de
 * l'élément » (R165 (8)) ; l'armure d'origine, son amélioration et la solidité de ses parties abîmées sont notées, et l'armure élémentaire repart à son
 * maximum (aucune partie). Rend null pour une autre fiche ; sinon { colonnes (l'armure de base et son amélioration à null), retrait (le descripteur
 * « armure_transformee » de la ligne de note : ligneDeRetrait) }. `noms` : armure(id), armureElementaire(id), amelioration(id) (son niveau),
 * emplacement(id). La même règle que la migration 0080 et que la reconstruction de la base vivante (serveur/fiches-retraits.mjs#retirerLesArmuresHorsRegle).
 */
export function armureTransformee(fiche, noms = {}) {
  if (!deuxArmures(fiche)) return null;
  return {
    colonnes: Object.fromEntries(COLONNES_DE_L_ARMURE_DE_BASE.map((c) => [c, null])),
    retrait: {
      nature: 'armure_transformee', id: fiche.armure_id, nom: noms.armure?.(fiche.armure_id) ?? null,
      amelioration: niveauDeLAmelioration(fiche.armure_amelioration_id, noms), parties: partiesEnTexte(fiche.armure_parties, noms),
      devenue: noms.armureElementaire?.(fiche.armure_elementaire_id) ?? fiche.armure_elementaire_id,
      amelioration_devenue: niveauDeLAmelioration(fiche.armure_amelioration_elementaire_id, noms),
    },
  };
}

/**
 * Les emplacements d'armure dans l'ordre du tableau FABRICATION (armure_emplacement.ordre, sans le bouclier ; test/fiche-format-retirees.test.mjs les compare
 * à la base) : la conversion d'une ancienne liste `armures` garde la ligne du premier. « armure-complete » est aussi, dans personnage_armure_partie, la
 * solidité unique d'une armure à solidité unifiée (décision R95).
 */
export const EMPLACEMENTS_D_ARMURE = Object.freeze(['armure-complete', 'casque', 'torse', 'bras-gauche', 'bras-droit', 'jambe-gauche', 'jambe-droit']);
export const ARMURE_ENTIERE = EMPLACEMENTS_D_ARMURE[0];

const rangDEmplacement = (id) => (EMPLACEMENTS_D_ARMURE.includes(id) ? EMPLACEMENTS_D_ARMURE.indexOf(id) : EMPLACEMENTS_D_ARMURE.length);
const vide = (v) => v === null || v === undefined || v === '';
const memeArmure = (a, b) => Object.values(COLONNES_DE_L_ARMURE).every((c) => (vide(a[c]) ? null : a[c]) === (vide(b[c]) ? null : b[c]));

/**
 * L'armure d'une ancienne liste `armures` (lignes de personnage_armure : emplacement_id, armure_id, amelioration_id, armure_elementaire_id,
 * amelioration_elementaire_id) dans le nouveau format (décision R95) : { colonnes (COLONNES_DE_L_ARMURE : la ligne du premier emplacement, l'armure
 * complète d'abord ; toutes à null sans ligne), retirees (les autres lignes qui ne portent pas la même armure, ou pas la même amélioration ou le même
 * élément, dans l'ordre des emplacements), transformee (la ligne gardée quand c'est une pièce qui devient l'armure complète : ni l'armure complète, ni
 * la même armure sur les six parties ; null sinon) }. La même règle que la reconstruction de la base vivante et que la migration 0055.
 */
export function armureDesArmures(lignes) {
  const portees = (Array.isArray(lignes) ? lignes : []).filter((l) => l && typeof l === 'object' && !vide(l.armure_id))
    .sort((a, b) => rangDEmplacement(a.emplacement_id) - rangDEmplacement(b.emplacement_id));
  const gardee = portees[0] ?? {};
  const colonnes = Object.fromEntries(Object.entries(COLONNES_DE_L_ARMURE).map(([cle, ancienne]) => [cle, vide(gardee[ancienne]) ? null : gardee[ancienne]]));
  const complete = !portees.length || gardee.emplacement_id === ARMURE_ENTIERE
    || EMPLACEMENTS_D_ARMURE.slice(1).every((e) => portees.some((l) => l.emplacement_id === e && memeArmure(l, gardee)));
  return { colonnes, retirees: portees.slice(1).filter((l) => !memeArmure(l, gardee)), transformee: complete ? null : gardee };
}

/**
 * Les lignes datées de `instant` à ajouter aux notes d'une fiche dont l'ancienne liste `armures` a été convertie (`conversion` : le résultat
 * d'armureDesArmures) : la pièce gardée qui devient l'armure complète (« transformee »), puis chaque pièce que la fiche ne garde pas (« retirees ») ;
 * `noms` : { armure(id), emplacement(id) } rendent les noms (l'id sinon). Des lignes de retrait (préfixe PREFIXE_DE_RETRAIT), de nature
 * « piece_armure » : la page /fiche/ les compte dans son bandeau.
 */
export function lignesDesPiecesRetirees(conversion, instant, noms = {}) {
  return retraitsDeLArmure(conversion, noms).map((d) => ligneDeRetrait(d, instant));
}

/**
 * Les descripteurs de retrait (nature « piece_armure », descriptionDuRetrait) d'une ancienne liste `armures` convertie (`conversion` : le résultat
 * d'armureDesArmures), dans l'ordre de lignesDesPiecesRetirees : la reconstruction de la base vivante les range avec ceux de la décision R42
 * (serveur/fiches-retraits.mjs#noterLesRetraits : notes et liste de /api/etat).
 */
export function retraitsDeLArmure({ colonnes = {}, retirees = [], transformee = null } = {}, noms = {}) {
  const retrait = (l, d) => ({
    nature: 'piece_armure', id: l.armure_id, nom: noms.armure?.(l.armure_id) ?? null, emplacement: noms.emplacement?.(l.emplacement_id) ?? l.emplacement_id, ...d,
  });
  // une pièce de l'armure que la fiche garde, avec une autre amélioration ou un autre élément : seuls ceux-ci se perdent
  return [...(transformee ? [retrait(transformee, { devenue: true })] : []), ...retirees.map((l) => retrait(l, { armureGardee: l.armure_id === colonnes.armure_id }))];
}

/**
 * Vrai si la fiche porte à la fois une liste `armures` non vide (une armure par emplacement, avant la migration 0055) et l'une des nouvelles clés de
 * l'armure (COLONNES_DE_L_ARMURE, `armure_parties`) : comme progressionAvecGains, l'envoi d'une page d'avant restée ouverte, qui a repris les nouvelles
 * clés d'une réponse du service ; le service refuse (409) plutôt que de choisir entre les deux.
 */
export function armuresAvecArmure(fiche) {
  if (!fiche || typeof fiche !== 'object' || Array.isArray(fiche)) return false;
  return Array.isArray(fiche.armures) && fiche.armures.length > 0 && [...Object.keys(COLONNES_DE_L_ARMURE), 'armure_parties'].some((c) => c in fiche);
}

/**
 * La liste `bouclier_materiaux` d'une fiche d'avant la migration 0197, qui ne portait qu'un matériau (`bouclier_materiau_id`) : une ligne de rang 1 avec
 * autant d'unités que la `classe` de la forme (1 sans forme : v_personnage_controle signale la fiche) ; vide sans matériau. La même règle que la migration
 * 0197 et que la reconstruction de la base vivante (serveur/base-vivante.mjs).
 */
export function materiauxDuBouclierDAvant(materiauId, classe = null) {
  return vide(materiauId) ? [] : [{ rang: 1, materiau_id: materiauId, quantite: entierPositif(classe) || 1 }];
}

/**
 * Vrai si la fiche porte à la fois `bouclier_materiau_id` (avant la migration 0197) et une liste `bouclier_materiaux` qui le contredit : la liste n'a pas
 * ce seul matériau, ou une seule des deux est vide. Comme armuresAvecArmure, l'envoi d'une page d'avant restée ouverte ; le service refuse (409).
 */
export function bouclierAvecMatiere(fiche) {
  if (!fiche || typeof fiche !== 'object' || Array.isArray(fiche)) return false;
  const liste = fiche.bouclier_materiaux;
  if (!('bouclier_materiau_id' in fiche) || !Array.isArray(liste)) return false;
  if (vide(fiche.bouclier_materiau_id)) return liste.length > 0;
  return liste.length !== 1 || liste[0]?.materiau_id !== fiche.bouclier_materiau_id;
}

/** Ce que porte toujours une fiche envoyée entière par sa page, et qu'un envoi partiel ne réunit pas. */
const MARQUES_D_UNE_FICHE_ENTIERE = Object.freeze(['nom', 'caracteristiques', 'bouclier_classe_id', 'bouclier_solidite']);

/**
 * Vrai si l'envoi `fiche` ferait perdre les `materiaux` (la liste enregistrée) du bouclier : une page d'avant la migration 0197 ne lit pas cette liste ;
 * rechargée avec la fiche d'aujourd'hui, elle montre un bouclier sans matériau, et le renvoie ainsi, ou d'un matériau rechoisi, à solidité neuve. Elle se
 * reconnaît à une fiche entière sans `bouclier_materiaux`, que la page d'aujourd'hui envoie toujours ; le service refuse (409). Un envoi partiel fait ce
 * qu'il dit.
 */
export function bouclierSansSesMateriaux(fiche, materiaux) {
  return Boolean(materiaux?.length) && !('bouclier_materiaux' in fiche) && MARQUES_D_UNE_FICHE_ENTIERE.every((c) => c in fiche);
}

/** Les emplacements d'accessoire et leur nom ; Ceinture et Autre n'existent plus sur la fiche (décision R97, migration 0060). */
export const NOMS_DES_EMPLACEMENTS_D_ACCESSOIRE = Object.freeze({
  chef: 'Chef', collier: 'Collier', 'bracelet-1': 'Bracelet 1', 'bracelet-2': 'Bracelet 2', 'bague-1': 'Bague 1', 'bague-2': 'Bague 2', ceinture: 'Ceinture', autre: 'Autre',
});
export const EMPLACEMENTS_D_ACCESSOIRE_RETIRES = Object.freeze(['ceinture', 'autre']);

const ecarte = (a) => EMPLACEMENTS_D_ACCESSOIRE_RETIRES.includes(a.emplacement) || vide(a.accessoire_effet_id);
const accessoireAConvertir = (a) => Boolean(a) && typeof a === 'object' && ('nom' in a || 'texte' in a || ecarte(a));

/**
 * Les accessoires d'une fiche dans le format de la migration 0060 (décision R97 : six emplacements, ni nom, ni effet hors table) : { lignes (les
 * accessoires gardés, sans `nom` ni `texte`), retraits (un descripteur « accessoire » par accessoire écarté — emplacement Ceinture ou Autre, effet hors
 * table seul — ou qui perd son nom ou son effet hors table, dans l'ordre de la liste) }. `noms.accessoire(id)` rend le libellé d'un effet. La même règle
 * que la reconstruction de la base vivante (serveur/base-vivante.mjs, LIGNES_ECARTEES) et que la migration 0060.
 */
export function accessoiresGardes(lignes, noms = {}) {
  const gardes = [];
  const retraits = [];
  for (const a of Array.isArray(lignes) ? lignes : []) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) {
      gardes.push(a);
      continue;
    }
    const { nom = null, texte = null, ...reste } = a;
    const nomEcrit = vide(nom) ? null : String(nom);
    const texteEcrit = vide(texte) ? null : String(texte);
    const sorti = ecarte(a);
    if (!sorti) gardes.push(reste);
    if (sorti || nomEcrit || texteEcrit) {
      retraits.push({
        nature: 'accessoire', id: a.emplacement, nom: nomEcrit, emplacement: NOMS_DES_EMPLACEMENTS_D_ACCESSOIRE[a.emplacement] ?? a.emplacement,
        effet: vide(a.accessoire_effet_id) ? null : noms.accessoire?.(a.accessoire_effet_id) ?? a.accessoire_effet_id, texte: texteEcrit, ecarte: sorti,
      });
    }
  }
  return { lignes: gardes, retraits };
}

/**
 * Un nombre de dés en notation (colonne « Dés » des maîtrises) : « D10 » et 3 → « 3D10 » ; chaque option d'un dé au choix (Pugilat « D6/D8/D10 »,
 * selon la Force) → « 3D6/3D8/3D10 » ; sans dé écrit (ARME DE MONSTRES) → « 3 dés ». La notation de lib/fiche-moteur.mjs#notationDesDes (la même :
 * test/fiche-format-retirees.test.mjs), ici sans dépendance pour le service.
 */
export function desEnNotation(de, nombre) {
  if (!de) return `${nombre} dé${nombre > 1 ? 's' : ''}`;
  return String(de).split('/').map((d) => (/^D\d+$/i.test(d.trim()) ? `${nombre}${d.trim().toUpperCase()}` : d.trim())).join('/');
}

/**
 * Ce que la refonte des maîtrises d'armes (décisions R148 à R153, migration 0076) retire d'une fiche d'avant : ses dés par famille (lignes de l'ancienne
 * personnage_maitrise_arme : arme_famille_id, des) et l'arme choisie du bonus « de l'arme choisie » de ses choix d'acquis (personnage_acquis_choix
 * .arme_famille_id, décision R119 : désormais la famille de la maîtrise au choix de la classe, R152). Décision R153 : « Tout remettre à choisir », avec
 * « une note datée de l'ancien tableau » ; aucun choix n'est posé. Un descripteur de retrait de nature « maitrises_armes » (une ligne par fiche :
 * ligneDeRetrait), ou null quand la fiche n'avait ni dés ni arme choisie :
 *   familles : [{ id, nom, des }] dans l'ordre des familles (arme_famille.ordre ; une famille inconnue après, par id), `des` en notation (desEnNotation) ;
 *   armes    : [{ source, don, classe, famille }] dans l'ordre reçu, une par don et par famille.
 * `noms.famille(id)` rend { nom, de, ordre } d'une famille (nom : le bandeau, « ÉPÉES » ; de : arme_famille.de_brut) ; `noms.don(id)` rend { nom, classe }
 * d'un don. Sans eux, l'id tient lieu de nom et les dés s'écrivent « 3 dés ». La même règle pour la base vivante (serveur/base-vivante.mjs, CONVERSIONS)
 * et pour une fiche reçue d'une page d'avant ou importée d'un fichier exporté avant (sansPartiesRetirees).
 */
export function maitrisesDAvant(maitrises, acquisChoix = [], noms = {}) {
  const famille = (id) => noms.famille?.(id) ?? null;
  const rang = (id) => famille(id)?.ordre ?? Number.MAX_SAFE_INTEGER;
  const familles = (Array.isArray(maitrises) ? maitrises : [])
    .filter((l) => l && typeof l === 'object' && !vide(l.arme_famille_id) && entierPositif(l.des) > 0)
    .sort((a, b) => rang(a.arme_famille_id) - rang(b.arme_famille_id) || String(a.arme_famille_id).localeCompare(String(b.arme_famille_id)))
    .map((l) => ({ id: l.arme_famille_id, nom: famille(l.arme_famille_id)?.nom ?? l.arme_famille_id, des: desEnNotation(famille(l.arme_famille_id)?.de ?? null, entierPositif(l.des)) }));
  const vues = new Set();
  const armes = [];
  for (const a of Array.isArray(acquisChoix) ? acquisChoix : []) {
    if (!a || typeof a !== 'object' || vide(a.arme_famille_id)) continue;
    const cle = `${a.source}\u0000${a.arme_famille_id}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    const don = vide(a.source) ? null : noms.don?.(a.source) ?? null;
    armes.push({ source: a.source ?? null, don: don?.nom ?? a.source ?? null, classe: don?.classe ?? null, famille: famille(a.arme_famille_id)?.nom ?? a.arme_famille_id });
  }
  return familles.length || armes.length ? { nature: 'maitrises_armes', id: 'maitrises_armes', nom: null, familles, armes } : null;
}

/**
 * Vrai si la fiche reçue porte à la fois des maîtrises d'avant la migration 0076 (une liste `maitrises_armes` non vide, ou l'arme choisie d'un choix
 * d'acquis) et les choix de maîtrise (`maitrise_choix`, décision R148) : comme armuresAvecArmure, l'envoi d'une page d'avant restée ouverte, qui a
 * repris les nouvelles clés d'une réponse du service ; le service refuse (409) plutôt que de noter une seconde fois les anciennes maîtrises.
 */
export function maitrisesAvecChoix(fiche) {
  if (!fiche || typeof fiche !== 'object' || Array.isArray(fiche) || !('maitrise_choix' in fiche)) return false;
  return (Array.isArray(fiche.maitrises_armes) && fiche.maitrises_armes.length > 0)
    || (Array.isArray(fiche.acquis_choix) && fiche.acquis_choix.some((a) => a && typeof a === 'object' && !vide(a.arme_famille_id)));
}

/**
 * Le niveau écrit dans l'identifiant d'une amélioration (« <page>#amelioration:<cible>:<niveau> », identifiants figés : data/schema.sql), celui d'une
 * ancienne amélioration de pièce élémentaire d'arme compris (« ressources/pieces-elementaires#amelioration:arme-elementaire:3 », fondue par la migration 0081).
 */
const NIVEAU_DE_L_AMELIORATION = /#amelioration:[a-z_-]+:(\d+)$/;

/**
 * Vrai si une ligne d'arme de la fiche (personnage_arme) a la forme d'avant la migration 0081 : une arme du catalogue ET un élément posé dessus, ou
 * l'amélioration de cet élément (`amelioration_elementaire_id`, même vide : la clé d'une page d'avant).
 */
export const armeDAvant0081 = (l) => Boolean(l) && typeof l === 'object' && !Array.isArray(l)
  && ('amelioration_elementaire_id' in l || (!vide(l.arme_id) && !vide(l.arme_elementaire_id)));

/**
 * Une arme de la fiche d'avant la migration 0081 (une arme du catalogue, son matériau, son amélioration, l'élément posé dessus et l'amélioration de
 * l'élément) dans la forme d'aujourd'hui, avec ce qu'elle perd. Depuis la décision R401 (migration 0165), les anciennes armes élémentaires n'existent plus
 * (il n'y a que les 42 du tableau, chacune issue d'UNE arme de base) : l'élément posé sur une arme du catalogue n'est jamais converti en arme élémentaire.
 *   - une arme du catalogue qui porte un élément : l'élément et son amélioration sont retirés et notés (cas « autre_type », nom gardé des notes d'avant) ;
 *     l'arme garde matériau, amélioration et durabilité ;
 *   - une ligne qui n'a pas d'arme du catalogue et d'élément à la fois ne perd que l'amélioration de l'élément, notée si elle en avait une.
 * Rend { ligne (sans `amelioration_elementaire_id`), retrait (un descripteur de nature « arme_elementaire » : ligneDeRetrait ; null quand rien ne se
 * perd) }. `noms` : arme(id) → { nom, famille } ; armeElementaire(id) → { nom } ; niveau(id) → le niveau d'une amélioration (l'ancienne de l'élément,
 * sinon lu dans son identifiant). La même règle pour la base vivante (serveur/base-vivante.mjs, COLONNES_CONVERTIES) et pour une fiche reçue d'une page
 * d'avant ou importée d'un fichier exporté avant (sansPartiesRetirees).
 */
export function armeDAvant(ligne, noms = {}) {
  const { amelioration_elementaire_id: ameliorationElement = null, ...reste } = ligne;
  const armeId = vide(reste.arme_id) ? null : reste.arme_id;
  const elementId = vide(reste.arme_elementaire_id) ? null : reste.arme_elementaire_id;
  const niveauDe = (id) => {
    if (vide(id)) return null;
    const lu = noms.niveau?.(id);
    if (Number.isInteger(lu)) return lu;
    const m = NIVEAU_DE_L_AMELIORATION.exec(String(id));
    return m ? Number(m[1]) : null;
  };
  const niveauElement = niveauDe(ameliorationElement);
  const arme = armeId ? noms.arme?.(armeId) ?? null : null;
  const element = elementId ? noms.armeElementaire?.(elementId) ?? null : null;
  const rang = reste.rang ?? null;
  const situe = { id: armeId ?? elementId ?? 'arme', nom: armeId ? arme?.nom ?? null : element?.nom ?? null, famille: arme?.famille ?? null, rang };
  if (!armeId || !elementId) {
    const avait = !vide(ameliorationElement);
    return { ligne: reste, retrait: avait ? { nature: 'arme_elementaire', cas: 'amelioration_seule', ...situe, niveau_element: niveauElement } : null };
  }
  return {
    ligne: { ...reste, arme_elementaire_id: null },
    retrait: { nature: 'arme_elementaire', cas: 'autre_type', ...situe, element: element?.nom ?? elementId, niveau_element: niveauElement },
  };
}

/**
 * Le retrait d'une ligne de fiche qui portait une ancienne arme élémentaire (décision R401 (6) : « Retirée de la fiche »), un descripteur de nature
 * « arme_elementaire » et de cas « retiree » (ligneDeRetrait). `ligne` : la ligne de personnage_arme d'avant ; `nom` : le nom de l'arme retirée, lu dans la
 * base d'avant, ou null.
 */
export const armeElementaireRetiree = (ligne, nom = null) => ({
  nature: 'arme_elementaire', cas: 'retiree', id: ligne.arme_elementaire_id, nom, famille: null, rang: ligne.rang ?? null, niveau_element: null,
});

/**
 * Les armes d'une fiche dans la forme de la décision R401 (armeDAvant pour chaque ligne d'avant la migration 0081, les autres telles quelles) :
 * { lignes, retraits } ; null quand aucune ligne n'est d'avant (rien à convertir).
 */
export function armesDAvant(lignes, noms = {}) {
  if (!Array.isArray(lignes) || !lignes.some(armeDAvant0081)) return null;
  const retraits = [];
  const converties = lignes.map((l) => {
    if (!armeDAvant0081(l)) return l;
    const c = armeDAvant(l, noms);
    if (c.retrait) retraits.push(c.retrait);
    return c.ligne;
  });
  return { lignes: converties, retraits };
}

/**
 * La fiche sans les clés des tables retirées (PARTIES_RETIREES), converties sans rien perdre : une `progression` reçue (page restée ouverte, fichier
 * exporté avant la migration 0045) donne gains_sante et gains_chakra (gainsDeLaProgression) quand la fiche ne les a pas. Si elle les a, ils sont
 * gardés et la progression est jetée : une progression vide n'est que le reste de la fiche vide d'une page d'avant, qui a repris les deux totaux d'une
 * réponse du service ; une progression NON vide ne se concilie pas avec eux (progressionAvecGains) et le service la refuse avant de convertir (409) ;
 * seule la page /fiche/, pour un fichier importé, la jette. De même une liste `armures` (avant la migration 0055) donne l'armure de la fiche
 * (armureDesArmures) quand la fiche n'a aucune des nouvelles clés, et la pièce devenue l'armure complète et chaque pièce qu'elle ne garde pas, une ligne datée de `instant` dans les notes
 * (lignesDesPiecesRetirees, `noms` pour les nommer) ; une liste vide est jetée, une liste non vide avec les nouvelles clés est refusée par le service
 * (armuresAvecArmure) et jetée par la page. De même `bouclier_materiau_id` (avant la migration 0197) devient la liste `bouclier_materiaux`
 * (materiauxDuBouclierDAvant : la classe est celle de la forme de l'envoi, sinon de la fiche enregistrée, `forme`, sinon 1), sauf si la fiche a déjà la
 * liste, qui l'emporte (contradictoires : refusés par le service, bouclierAvecMatiere) ; une liste `bouclier_materiaux` passe telle quelle ; et des accessoires qui portent encore un nom, un effet hors table, ou un emplacement retiré (Ceinture, Autre) sont convertis
 * (accessoiresGardes), ce qu'ils perdent noté. Des sorts qui portent encore leurs NM du MJ (`nm_cadeau`, avant la migration 0066) les perdent : leur
 * somme devient les NM du MJ de la fiche (nmDuMjDesSorts, décision R118) quand elle n'a pas `nm_mj` (avec, positifs : refusés par le service,
 * nmDuMjAvecCadeaux, et jetés par la page). Des sorts qui portent encore leur livre (`nm_livre`, avant la migration 0082) le perdent : chaque sort à
 * nm_livre = 1 devient un livre de la fiche (`livres_sorts`, livresDesSorts, décision R169) quand elle n'a pas `livres_sorts` (avec, des livres sur
 * les sorts : refusés par le service, livresAvecLivresDesSorts, et jetés par la page) ; le NM de chaque sort ne change pas. Des maîtrises d'avant la migration 0076 (une liste `maitrises_armes`, l'arme choisie `arme_famille_id`
 * d'un choix d'acquis) sont retirées, notées en une ligne datée quand la fiche n'a pas `maitrise_choix` (maitrisesDAvant, décision R153 ; aucun choix
 * n'est posé ; la compétence d'un choix d'acquis reste) ; avec `maitrise_choix` : refusées par le service (maitrisesAvecChoix) et jetées par la page.
 * Une fiche qui porte une armure ET une armure élémentaire (l'« élément » de R95, avant la décision R165) : l'élément devient l'armure, avec son
 * amélioration, ses parties à leur maximum (armure_parties vide), l'armure d'origine notée (armureTransformee) ; sauf avec `armureDouble: false` (le
 * service, qui fait cette conversion après l'écriture, sur la fiche enregistrée : serveur/fiches-retraits.mjs#retirerLesArmuresHorsRegle).
 * Des armes d'avant la migration 0081 (un élément posé sur une arme du catalogue, `amelioration_elementaire_id`) prennent la forme de la décision R401
 * (armesDAvant : l'arme sans l'élément), ce qu'elles perdent noté (`noms` : ceux d'armeDAvant).
 * Une arme légendaire avec une amélioration (décision R527 : elle n'en a pas) la perd, sans note.
 * Une fiche sans rien à convertir est rendue telle quelle (le même objet) ; jamais modifiée en place.
 * @param {object} fiche
 * @param {{ instant?: string, noms?: { armure?: (id: string) => string | null, emplacement?: (id: string) => string | null,
 *   ressource?: (id: string) => string | null, accessoire?: (id: string) => string | null, competence?: (id: string) => string | null,
 *   famille?: (id: string) => { nom: string, de: string | null, ordre: number } | null, don?: (id: string) => { nom: string, classe: string | null } | null,
 *   armureElementaire?: (id: string) => string | null, amelioration?: (id: string) => number | null,
 *   arme?: (id: string) => { nom: string, famille: string | null } | null,
 *   armeElementaire?: (id: string) => { nom: string } | null, niveau?: (id: string) => number | null,
 *   classeDuBouclier?: (id: string) => number | null },
 *   notes?: string | null, forme?: string | null, armureDouble?: boolean }} [options]
 *   `instant` : ISO 8601 UTC à la seconde (la date des lignes ajoutées aux notes) ; sans lui, une pièce retirée n'est pas notée ; `notes` : celles de
 *   la fiche enregistrée, auxquelles les lignes s'ajoutent quand la fiche reçue n'a pas de `notes` (un envoi partiel ne les efface pas) ; `forme` : le `bouclier_classe_id` enregistré, pour un envoi partiel
 */
export function sansPartiesRetirees(fiche, { instant = null, noms = {}, notes = null, forme = null, armureDouble = true } = {}) {
  if (!fiche || typeof fiche !== 'object' || Array.isArray(fiche)) return fiche;
  const accessoires = Array.isArray(fiche.accessoires) && fiche.accessoires.some(accessoireAConvertir);
  // décision R104 : l'ancien texte d'entraînement et l'acquis saisi des compétences
  const entrainement = 'entrainement' in fiche;
  const acquis = Array.isArray(fiche.competences) && fiche.competences.some((c) => c && 'acquis' in c);
  // décision R118 : les NM du MJ notés sort par sort
  const cadeaux = Array.isArray(fiche.sorts) && fiche.sorts.some((x) => x && typeof x === 'object' && 'nm_cadeau' in x);
  // décision R169 : le livre de sort noté sur la ligne du sort
  const livres = Array.isArray(fiche.sorts) && fiche.sorts.some((x) => x && typeof x === 'object' && 'nm_livre' in x);
  // décisions R152 et R153 : l'arme choisie d'un choix d'acquis (R119)
  const armesChoisies = Array.isArray(fiche.acquis_choix) && fiche.acquis_choix.some((a) => a && typeof a === 'object' && !Array.isArray(a) && 'arme_famille_id' in a);
  // décision R165 : une armure et son « élément » (R95)
  const transformee = armureDouble && deuxArmures(fiche);
  // décisions R167, R401 : un élément posé sur une arme du catalogue, l'amélioration de l'élément
  const armesElementaires = Array.isArray(fiche.armes) && fiche.armes.some(armeDAvant0081);
  // décision R527 : une arme légendaire n'a pas d'amélioration (une fiche a pu en enregistrer une avant elle)
  const legendaireAmelioree = (x) => Boolean(x?.objet_legendaire_id) && !vide(x.amelioration_id);
  const legendairesAmeliorees = Array.isArray(fiche.armes) && fiche.armes.some(legendaireAmelioree);
  // décision R478 : le dieu choisi seul (`dieu_choisi_id`) devient la liste `dieux`
  const unDieu = 'dieu_choisi_id' in fiche;
  if (!Object.keys(PARTIES_RETIREES).some((cle) => cle in fiche) && !accessoires && !entrainement && !acquis && !cadeaux && !livres && !armesChoisies
    && !transformee && !armesElementaires && !legendairesAmeliorees && !unDieu && !('bouclier_materiau_id' in fiche)) return fiche;
  const { progression, armures, maitrises_armes, ...reste } = fiche;
  const retraits = [];
  if (unDieu) {
    const { dieu_choisi_id: dieu } = reste;
    delete reste.dieu_choisi_id;
    // une liste déjà remplie fait foi (dieuChoisiHorsDesDieux refuse, avant, un dieu qu'elle n'a pas)
    if (!Array.isArray(reste.dieux) || !reste.dieux.length) reste.dieux = vide(dieu) ? [] : [{ dieu_id: dieu, rang: 1 }];
  }
  if (progression !== undefined && !('gains_sante' in reste) && !('gains_chakra' in reste)) Object.assign(reste, gainsDeLaProgression(progression));
  if (armures !== undefined && ![...Object.keys(COLONNES_DE_L_ARMURE), 'armure_parties'].some((c) => c in reste)) {
    const conversion = armureDesArmures(armures);
    Object.assign(reste, conversion.colonnes);
    retraits.push(...retraitsDeLArmure(conversion, noms));
  }
  if ('bouclier_materiau_id' in reste) {
    // décision R481 : le matériau unique devient la liste (la forme de l'envoi, même vide, sinon celle de la fiche enregistrée)
    if (!('bouclier_materiaux' in reste)) {
      const idDeForme = 'bouclier_classe_id' in reste ? reste.bouclier_classe_id : forme;
      reste.bouclier_materiaux = materiauxDuBouclierDAvant(reste.bouclier_materiau_id, vide(idDeForme) ? null : noms.classeDuBouclier?.(idDeForme));
    }
    delete reste.bouclier_materiau_id;
  }
  if (accessoires) {
    const conversion = accessoiresGardes(reste.accessoires, noms);
    reste.accessoires = conversion.lignes;
    retraits.push(...conversion.retraits);
  }
  if (entrainement) {
    const { entrainement: texte } = reste;
    delete reste.entrainement;
    // la liste vide d'une page d'avant qui a repris une réponse (ficheVide) ne s'oppose pas au texte : il devient ses lignes (entrainementAvecLignes)
    if (!Array.isArray(reste.entrainements) || !reste.entrainements.length) reste.entrainements = entrainementEnLignes(texte);
  }
  if (acquis) {
    retraits.push(...acquisRetires(reste.competences, noms));
    // (une ligne qui n'est pas un objet reste telle quelle : la vérification de forme du service la refuse, 400)
    reste.competences = reste.competences.map((c) => (c && typeof c === 'object' && !Array.isArray(c) ? (({ acquis: _a, ...x }) => x)(c) : c));
  }
  if (cadeaux) {
    if (!('nm_mj' in reste)) reste.nm_mj = nmDuMjDesSorts(reste.sorts);
    reste.sorts = reste.sorts.map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? (({ nm_cadeau: _c, ...y }) => y)(x) : x));
  }
  if (livres) {
    // décision R169 : un livre par sort à nm_livre = 1, dans l'ordre de la liste ; avec les livres de la fiche, ceux-ci restent (livresAvecLivresDesSorts)
    if (!('livres_sorts' in reste)) reste.livres_sorts = livresDesSorts(reste.sorts);
    reste.sorts = reste.sorts.map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? (({ nm_livre: _l, ...y }) => y)(x) : x));
  }
  if (maitrises_armes !== undefined || armesChoisies) {
    // décision R153 : les anciens dés et l'arme choisie, une ligne datée ; jetés sans note avec les choix de maîtrise (maitrisesAvecChoix)
    const d = 'maitrise_choix' in reste ? null : maitrisesDAvant(maitrises_armes, armesChoisies ? reste.acquis_choix : [], noms);
    if (d) retraits.push(d);
    if (armesChoisies) {
      reste.acquis_choix = reste.acquis_choix.map((a) => (a && typeof a === 'object' && !Array.isArray(a) ? (({ arme_famille_id: _f, ...x }) => x)(a) : a));
    }
  }
  // décision R165 (8) : l'élément devient l'armure, avec son amélioration ; l'armure d'origine est notée, l'armure élémentaire repart à son maximum.
  // Après la liste `armures` (avant la migration 0055, son armure complète peut porter un élément) : une armure qu'elle donne est convertie de même
  const conversionR165 = armureDouble ? armureTransformee(reste, noms) : null;
  if (conversionR165) {
    Object.assign(reste, conversionR165.colonnes);
    reste.armure_parties = [];
    retraits.push(conversionR165.retrait);
  }
  if (armesElementaires) {
    // décision R401 : l'élément posé sur une arme du catalogue et son amélioration partent, notés
    const conversion = armesDAvant(reste.armes, noms);
    reste.armes = conversion.lignes;
    retraits.push(...conversion.retraits);
  }
  if (legendairesAmeliorees) reste.armes = reste.armes.map((x) => (legendaireAmelioree(x) ? { ...x, amelioration_id: null } : x));
  if (retraits.length && instant) reste.notes = ajouterAuxNotes('notes' in reste ? reste.notes : notes, retraits.map((d) => ligneDeRetrait(d, instant)));
  return reste;
}

/** Vrai si l'envoi porte les deux formes du dieu choisi et qu'elles ne s'accordent pas (page d'avant la migration 0196, R478) : on ne devine pas. */
export const dieuChoisiHorsDesDieux = (fiche) => Array.isArray(fiche?.dieux) && fiche.dieux.length > 0 && !vide(fiche.dieu_choisi_id)
  && !fiche.dieux.some((d) => d?.dieu_id === fiche.dieu_choisi_id);

/**
 * Une fiche neuve : feuille blanche, pas une règle. Les colonnes obligatoires de `personnage` reçoivent leur valeur de départ (mono-classe, 0 XP,
 * alignement, bourse, ambidextrie, gains de niveau et NM du MJ à zéro), les listes sont vides ; le reste (race, magies…) est à choisir.
 */
export function ficheVide(nom = '') {
  return {
    nom,
    mode_classe: 'mono',
    xp: 0,
    alignement_loyal: 0,
    alignement_chaotique: 0,
    alignement_bon: 0,
    alignement_mauvais: 0,
    bourse_pp: 0,
    bourse_ro: 0,
    bourse_rf: 0,
    ambidextrie: 0,
    gains_sante: 0,
    gains_chakra: 0,
    nm_mj: 0,
    // « Sexe » : F, M ou rien (décision R511, migration 0200)
    sexe: null,
    // le Mode Hyper et le Mode Hyper 100 % décochés (décision R172, migration 0084 ; le compteur de la semaine, mode_hyper_semaine, absent : au maximum)
    mode_hyper: 0,
    mode_hyper_100: 0,
    ...Object.fromEntries(Object.keys(PARTIES_DE_FICHE).map((cle) => [cle, []])),
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Retraits (décision R42) : un don, une spécialité (avec les dons choisis qui en dépendent), un sort ou un métier que les règles suppriment est retiré
// des fiches qui l'utilisent, et une ligne datée par élément s'ajoute à la fin de `notes` (« NOTE », cellule BA53 de la fiche auto) : le joueur s'en
// souvient et voit qu'il doit s'adapter à la nouvelle règle. Un élément seulement modifié (renommé…) reste dans la fiche : elle n'en garde que l'id.
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Ce qui suit la date d'une ligne de retrait : la page /fiche/ reconnaît ces lignes à ce préfixe. */
export const PREFIXE_DE_RETRAIT = 'Retrait (règles modifiées) : ';

/**
 * Natures d'un élément retiré, dans l'ordre des lignes d'une fiche : métier, spécialité, spécialisation magique (R236 : le choix d'une spécialisation
 * de magie que les règles n'ont plus), don, don obtenu (R181 : l'entrée du tableau du Mage Bleu
 * qu'obtenait un don « Variable », l'entrée ou le don supprimés), sort, arme (décision R52 : une arme supprimée, comme R42),
 * arme élémentaire (R401 : une ancienne arme élémentaire retirée ; un élément posé sur une arme d'avant la migration 0081, qui part ; l'amélioration de l'élément), arme
 * légendaire (R524 : son objet supprimé), arme d'origine d'une arme légendaire (R524 : l'arme du catalogue supprimée, la légendaire reste), objet (R60), pièce d'armure (R95 : une fiche ne porte plus qu'une armure complète), accessoire (R97 : plus d'emplacement Ceinture ni Autre, ni de nom, ni d'effet hors table), acquis saisi (R104), maîtrises d'armes d'avant la
 * refonte (R153 : la dernière ligne, une par fiche). L'armure de la décision R165 (NATURES_DE_L_ARMURE), après les pièces d'armure de R95.
 */
/**
 * Les retraits de l'armure de la décision R165, dans l'ordre où ils se font (migration 0080, puis serveur/fiches-retraits.mjs#retirerLesArmuresHorsRegle) :
 * l'armure d'une fiche d'avant transformée par son « élément » (armureTransformee), une armure « Familier », une armure élémentaire d'une magie que le
 * personnage n'a pas, une armure trop lourde pour son poids portable.
 */
export const NATURES_DE_L_ARMURE = Object.freeze(['armure_transformee', 'armure_familier', 'armure_magie_absente', 'armure_trop_lourde']);
/** Les natures de retrait que ne porte aucune autre décision : un élément supprimé des règles avec sa page (R424, M2). */
export const NATURES_SUPPRIMEES_AVEC_UNE_PAGE = Object.freeze(['race', 'ethnie', 'classe', 'magie', 'armure', 'materiau', 'amelioration']);
export const ORDRE_DES_NATURES = Object.freeze([
  'race', 'ethnie', 'classe', 'magie', 'metier', 'specialite', 'specialisation_magie', 'capacite', 'don_obtenu', 'sort', 'arme', 'arme_elementaire', 'arme_legendaire', 'arme_origine', 'armure', 'materiau', 'amelioration', 'objet', 'piece_armure', ...NATURES_DE_L_ARMURE, 'accessoire', 'acquis',
  'maitrise_imposee', 'maitrises_armes',
]);

/** Le jour (UTC) d'un instant au format des colonnes `*_le` (« 2026-10-11T08:30:00Z » → « 11/10/2026 ») ; lève une Error sur un instant mal formé. */
export function jourDuRetrait(instant) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}Z$/.exec(typeof instant === 'string' ? instant : '');
  if (!m || Number.isNaN(Date.parse(instant))) throw new Error(`instant mal formé : ${instant} (AAAA-MM-JJTHH:MM:SSZ attendu)`);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** « « A » », « « A » et « B » », « « A », « B » et « C » ». */
const enumeration = (noms) => {
  const cites = noms.map((n) => `« ${n} »`);
  return cites.length > 1 ? `${cites.slice(0, -1).join(', ')} et ${cites.at(-1)}` : cites.join('');
};
const positif = (n) => typeof n === 'number' && n > 0;

/**
 * L'élément retiré, en mots : sa nature, son nom (l'id quand le nom manque), puis entre parenthèses ce qui le situe (les parties absentes sont omises) :
 *   don        : « le don « Botte secrète » (classe Bretteur des dunes, spécialité LAME COURBE, niveau 20) » ;
 *                avec `cas: 'deplace'` (décision R238 (2) : le don change de spécialité, même id ; `vers` : la nouvelle, « Protecteur, niveau 20 »), la spécialité et le
 *                niveau sont ceux d'avant : « …a changé de spécialité dans les règles (maintenant Protecteur, niveau 20) : … » ;
 *   spécialité : « la spécialité « LAME COURBE » (classe X, avec les dons choisis « A » et « B ») » (`dons` : ceux de la fiche qui partent avec elle) ;
 *   sort       : « le sort « Boule de feu » (magie Feu, NPM 2, 2 NM sur cette fiche dont 1 de livre) » (des faits, rien sur ce qu'ils deviennent ; les NM
 *                du MJ sont ceux de la fiche, décision R118 : ils restent quand le sort part). Son livre (décision R169, `livre`) part avec lui : « dont
 *                1 de livre » sur un sort choisi qui a des NM ; sinon « livre de sort en attente », et « …, sort hors de la liste » quand la fiche n'avait
 *                que le livre (`choisi` faux, `nm` null) ;
 *   don obtenu : « le don obtenu « Moteur thermique » (par le don « Mimétisme », classe Mage Bleu, magie Feu) » (décision R181 : une entrée du tableau du
 *                bas de la classe, personnage_don_obtenu ; `don` : le don « Variable » qui l'obtenait, `classe`, `magie` : la ligne de l'entrée) ; `cas` :
 *                'entree' (l'entrée supprimée des règles) ou 'don' (le don « Variable » supprimé : l'entrée existe encore, la fiche ne l'obtient plus),
 *                'type' (le don n'est plus « Variable ») ou 'magie' (il vise l'autre magie du personnage, `magie_visee` : 'innee' ou 'acquise') : réponses du
 *                propriétaire « Retirés avec une note », R192, comme un don supprimé (R42) ;
 *   spécialisation magique : « la spécialisation magique « LICHE » (magie Nécromancie) » (décision R236, personnage_specialisation_magie : le choix de la
 *                fiche pour cette magie, dont la spécialisation n'est plus dans les règles ; la magie redevient « à choisir ») ;
 *   métier     : « le métier « Forgeron » » ;
 *   arme       : « l'arme « Katana » (ÉPÉES, arme 1) » (décision R52) ;
 *   arme élém. : (`cas`) une ancienne arme élémentaire (décision R401 : armeElementaireRetiree, « retiree ») ou une arme élémentaire supprimée
 *                (« supprime »), « l'arme « Dague de grenat » (arme 1) » ; un élément posé sur une arme d'avant la migration 0081 (armeDAvant,
 *                « autre_type »), « l'élément « Dague de grenat » de l'arme « Arc long » (ARC, arme 1, amélioration de l'élément +2) » ; l'amélioration de
 *                l'élément seule (« amelioration_seule »), « l'amélioration de l'élément +2 de l'arme « Arc long » (ARC, arme 1) » ;
 *   objet      : « l'objet « Corde (1m) » (inventaire) » : un composant supprimé de la base, que la fiche garde sous son nom (décision R60) ;
 *   pièce      : « la pièce d'armure « Armure Cuir/Peau » (Torse) » : une pièce que la fiche ne porte plus, elle n'a plus qu'une armure (décision R95) ;
 *                avec `devenue`, la pièce gardée, devenue l'armure complète de la fiche (armureDesArmures : « transformee ») ; avec `armureGardee`, une
 *                pièce de l'armure gardée, dont l'amélioration ou l'élément propres se perdent ;
 *   accessoire : « l'accessoire « Bague » (Ceinture, effet « Dégâts magie +2 », effet hors table « Brille la nuit ») » ou, sans nom, « l'accessoire de
 *                l'emplacement Chef (…) » (décision R97) ; avec `ecarte`, l'accessoire n'est plus porté ; sinon il ne perd que son nom et son effet hors table ;
 *   acquis     : « l'acquis saisi en Arc (7) » : les points d'acquis saisis d'une compétence, l'Acquis se calculant (décision R104 ; `valeur`) ;
 *   point imposé : « le point de maîtrise d’arme imposé « BÂTON DE COMBAT » (classe Archimage, maîtrise 2) » : un point qu'une ligne de classe imposait et qui est
 *                maintenant à choisir (décision R238 (4), MAJ-C10 : `nom` la famille, `classe`, `rang` de la ligne) ;
 *   maîtrises  : « les maîtrises d'armes d'avant la refonte (ÉPÉES 3D10, ARC 2D8 ; arme choisie : Flétrisseur (Tueur) ÉPÉES) » (décision R153 :
 *                maitrisesDAvant ; `familles`, `armes`) ;
 *   armure     : (décision R165, NATURES_DE_L_ARMURE) « l'armure « Armure Cuir/Peau » (amélioration +2, solidité Casque 1, Torse 0) », ou « l'armure
 *                élémentaire « Garde coeur » (…) » pour une armure élémentaire (« armure_magie_absente », et « armure_trop_lourde » avec `elementaire`) ;
 *                `amelioration` : le niveau ; `parties` : partiesEnTexte. « armure_transformee » : `devenue` (le nom de l'armure élémentaire) et
 *                `amelioration_devenue` ; « armure_magie_absente » : `magie` ; « armure_trop_lourde » : `poids` (celui de l'armure) et `portable` (le poids
 *                portable du personnage), en mots (POIDS_DES_ARMURES).
 * @param {{ nature: 'metier' | 'specialite' | 'specialisation_magie' | 'capacite' | 'don_obtenu' | 'sort' | 'arme' | 'objet' | 'arme_elementaire' | 'piece_armure' | 'armure_transformee' | 'armure_familier' | 'armure_magie_absente' | 'armure_trop_lourde' | 'accessoire' | 'acquis' | 'maitrise_imposee' | 'maitrises_armes', id: string, emplacement?: string | null, famille?: string | null, rang?: number | null, nom?: string | null, classe?: string | null, specialite?: string | null,
 *   niveau?: number | null, magie?: string | null, npm?: number | null, nm?: number | null, livre?: boolean, choisi?: boolean,
 *   dons?: string[], devenue?: boolean | string, armureGardee?: boolean, effet?: string | null, texte?: string | null,
 *   ecarte?: boolean, valeur?: number, amelioration?: number | string | null, parties?: string | null, amelioration_devenue?: number | string | null,
 *   elementaire?: boolean, poids?: string, portable?: string, cas?: 'retiree' | 'autre_type' | 'amelioration_seule' | 'entree' | 'don' | 'type' | 'magie' | 'deplace', element?: string,
 *   don?: string | null, magie_visee?: 'innee' | 'acquise' | null, vers?: string | null,
 *   niveau_element?: number | null }} d
 */
export function descriptionDuRetrait(d) {
  const nom = d.nom ?? d.id;
  const parties = [];
  let tete;
  if (d.nature === 'capacite') {
    tete = `le don « ${nom} »`;
    if (d.classe) parties.push(`classe ${d.classe}`);
    if (d.specialite) parties.push(`spécialité ${d.specialite}`);
    if (d.niveau !== null && d.niveau !== undefined) parties.push(`niveau ${d.niveau}`);
  } else if (d.nature === 'specialite') {
    tete = `la spécialité « ${nom} »`;
    if (d.classe) parties.push(`classe ${d.classe}`);
    const dons = d.dons ?? [];
    if (dons.length) parties.push(`${dons.length > 1 ? 'avec les dons choisis' : 'avec le don choisi'} ${enumeration(dons)}`);
  } else if (d.nature === 'specialisation_magie') {
    tete = `la spécialisation magique « ${nom} »`;
    if (d.magie) parties.push(`magie ${d.magie}`);
  } else if (d.nature === 'sort') {
    tete = `le sort « ${nom} »`;
    if (d.magie) parties.push(`magie ${d.magie}`);
    if (d.npm !== null && d.npm !== undefined) parties.push(`NPM ${d.npm}`);
    // décision R169 : le livre du sort part avec lui ; noté sur un sort choisi d'au moins 1 NM, il en fait partie, sinon il était en attente
    if (positif(d.nm)) parties.push(`${d.nm} NM sur cette fiche${d.livre ? ' dont 1 de livre' : ''}`);
    else if (d.livre) parties.push(d.choisi === false ? 'livre de sort en attente, sort hors de la liste' : 'livre de sort en attente');
  } else if (d.nature === 'don_obtenu') {
    tete = `le don obtenu « ${nom} »`;
    if (d.don) parties.push(`par le don « ${d.don} »`);
    if (d.classe) parties.push(`classe ${d.classe}`);
    if (d.magie) parties.push(`magie ${d.magie}`);
  } else if (d.nature === 'metier') {
    tete = `le métier « ${nom} »`;
  } else if (d.nature === 'race') {
    // R424 (M2) : une race supprimée avec sa page est retirée des fiches, comme un don (R42)
    tete = `la race « ${nom} »`;
  } else if (d.nature === 'ethnie') {
    tete = `l’ethnie « ${nom} »`;
    if (d.race) parties.push(`race ${d.race}`);
  } else if (d.nature === 'classe') {
    tete = `la classe « ${nom} »`;
    if (positif(d.rang)) parties.push(`classe ${d.rang}`);
  } else if (d.nature === 'magie') {
    tete = `la magie « ${nom} »`;
    if (d.role) parties.push(d.role);
  } else if (d.nature === 'armure') {
    tete = d.elementaire ? `l’armure élémentaire « ${nom} »` : `l’armure « ${nom} »`;
  } else if (d.nature === 'materiau') {
    tete = `le matériau « ${nom} »`;
    if (d.type) parties.push(d.type);
  } else if (d.nature === 'amelioration') {
    tete = `l’amélioration${positif(d.niveau) ? ` +${d.niveau}` : ''}${d.cible ? ` de ${d.cible}` : ''}`;
    if (d.nom) parties.push(d.nom);
  } else if (d.nature === 'arme') {
    tete = `l’arme « ${nom} »`;
    if (d.famille) parties.push(d.famille);
    if (d.rang !== null && d.rang !== undefined) parties.push(`arme ${d.rang}`);
  } else if (d.nature === 'arme_legendaire') {
    tete = `l’arme « ${nom} »`;
    if (d.rang !== null && d.rang !== undefined) parties.push(`arme ${d.rang}`);
  } else if (d.nature === 'arme_origine') {
    tete = `l’arme d’origine « ${nom} » de l’arme « ${d.legendaire ?? '?'} »`;
    if (d.rang !== null && d.rang !== undefined) parties.push(`arme ${d.rang}`);
  } else if (d.nature === 'arme_elementaire') {
    const arme = `l’arme « ${d.nom ?? d.id} »`;
    tete = d.cas === 'retiree' || d.cas === 'supprime' ? arme
      : d.cas === 'autre_type' ? `l’élément « ${d.element} » de ${arme}`
        : `l’amélioration de l’élément${positif(d.niveau_element) ? ` +${d.niveau_element}` : ''} de ${arme}`;
    if (d.famille) parties.push(d.famille);
    if (d.rang !== null && d.rang !== undefined) parties.push(`arme ${d.rang}`);
    if (d.cas === 'autre_type' && positif(d.niveau_element)) parties.push(`amélioration de l’élément +${d.niveau_element}`);
  } else if (d.nature === 'objet') {
    tete = `l’objet « ${nom} »`;
    if (d.emplacement) parties.push(d.emplacement);
  } else if (d.nature === 'piece_armure') {
    tete = `la pièce d’armure « ${nom} »`;
    if (d.emplacement) parties.push(d.emplacement);
  } else if (NATURES_DE_L_ARMURE.includes(d.nature)) {
    tete = d.nature === 'armure_magie_absente' || (d.nature === 'armure_trop_lourde' && d.elementaire) ? `l’armure élémentaire « ${nom} »` : `l’armure « ${nom} »`;
    if (d.amelioration !== null && d.amelioration !== undefined) parties.push(`amélioration +${d.amelioration}`);
    if (d.parties) parties.push(`solidité ${d.parties}`);
  } else if (d.nature === 'accessoire') {
    tete = d.nom ? `l’accessoire « ${d.nom} »` : `l’accessoire de l’emplacement ${d.emplacement ?? d.id}`;
    if (d.nom && d.emplacement) parties.push(d.emplacement);
    if (d.effet) parties.push(`effet « ${d.effet} »`);
    if (d.texte) parties.push(`effet hors table « ${d.texte} »`);
  } else if (d.nature === 'acquis') {
    tete = `l’acquis saisi en ${nom}`;
    if (positif(d.valeur)) parties.push(`${d.valeur}`);
  } else if (d.nature === 'maitrise_imposee') {
    // décision R238 (4), MAJ-C10 : un point de maîtrise d'une ligne de classe qui était imposé (l'Archimage : « 1 maîtrise de Bâton ») devient à choisir
    tete = `le point de maîtrise d’arme imposé « ${nom} »`;
    if (d.classe) parties.push(`classe ${d.classe}${positif(d.rang) ? `, maîtrise ${d.rang}` : ''}`);
  } else if (d.nature === 'maitrises_armes') {
    tete = 'les maîtrises d’armes d’avant la refonte';
    const texte = texteDesMaitrisesDAvant(d);
    if (texte) parties.push(texte);
  } else {
    throw new Error(`nature de retrait inconnue : ${d.nature}`);
  }
  return parties.length ? `${tete} (${parties.join(', ')})` : tete;
}

/**
 * Le texte des maîtrises d'une fiche d'avant la refonte (descripteur de maitrisesDAvant) : « ÉPÉES 3D10, ARC 2D8 ; arme choisie : Flétrisseur (Tueur)
 * ÉPÉES » ; une partie absente est omise (pas de dés, pas d'arme choisie, la classe d'un don inconnue). Le même texte dit, à l'import d'un classeur,
 * les dés et l'arme choisie qu'il écrit et que la fiche ne reprend pas (lib/fiche-tableur-import.mjs, `nonRepris`).
 */
export const texteDesMaitrisesDAvant = (d) => {
  const armes = (d.armes ?? []).map((a) => [a.don, a.classe ? `(${a.classe})` : null, a.famille].filter(Boolean).join(' '));
  return [
    (d.familles ?? []).map((f) => `${f.nom} ${f.des}`).join(', '),
    armes.length ? `${armes.length > 1 ? 'armes choisies' : 'arme choisie'} : ${armes.join(', ')}` : '',
  ].filter(Boolean).join(' ; ');
};

/** Le début de la ligne de la décision R153, avant la date et le texte des maîtrises (la page /fiche/ peut la reconnaître). */
export const PREFIXE_DES_MAITRISES_D_AVANT = 'Maîtrises d\'armes avant la refonte';

/**
 * Ce que la ligne d'un retrait de l'armure (décision R165, NATURES_DE_L_ARMURE) dit après l'armure : les textes de la migration 0080 (testés contre elle),
 * et celui de l'armure trop lourde (R165 (7) : « Retirer et noter »), sur leur modèle.
 */
function suiteDuRetraitDArmure(d) {
  if (d.nature === 'armure_transformee') {
    return `est devenue l’armure élémentaire « ${d.devenue ?? '?'} »${d.amelioration_devenue !== null && d.amelioration_devenue !== undefined ? ` (amélioration +${d.amelioration_devenue})` : ''}`
      + ' de la fiche, remise à sa solidité maximum : une armure transformée par une pièce élémentaire n’a plus rien de l’armure d’origine. Adaptez la fiche.';
  }
  if (d.nature === 'armure_familier') return 'n’est plus portée : une armure de familier ne se porte pas sur une fiche de personnage. Adaptez la fiche.';
  if (d.nature === 'armure_magie_absente') return `n’est plus portée : le personnage n’a pas la magie de cette armure (${d.magie ?? '?'}). Adaptez la fiche.`;
  return `n’est plus portée : elle est trop lourde pour le personnage (${d.poids ?? '?'}, au plus ${d.portable ?? '?'}). Adaptez la fiche.`;
}

/**
 * La ligne ajoutée aux notes d'une fiche pour un élément retiré, datée du jour de `instant` : neutre (une création perdue par un conflit à la
 * reconstruction n'a pas été « supprimée »), et sans dire quoi choisir (un choix dissous donne le survivant d'office). Les maîtrises d'armes d'avant
 * la refonte (décision R153) ont leur ligne à elles, au texte du cahier de la refonte : « Maîtrises d'armes avant la refonte (2026-10-22) : ÉPÉES 3D10,
 * ARC 2D8 ; arme choisie : Flétrisseur (Tueur) ÉPÉES ».
 */
export const ligneDeRetrait = (d, instant) => (d.nature === 'maitrises_armes'
  ? `${PREFIXE_DES_MAITRISES_D_AVANT} (${jourDuRetrait(instant).split('/').reverse().join('-')}) : ${texteDesMaitrisesDAvant(d)}`
  : `[${jourDuRetrait(instant)}] ${PREFIXE_DE_RETRAIT}${descriptionDuRetrait(d)} ${d.cas === 'supprime' || NATURES_SUPPRIMEES_AVEC_UNE_PAGE.includes(d.nature)
    // décisions R42, R424 (M2) : l'élément a disparu des règles avec sa page (suppression forcée d'un mot-clé) ; la fiche le perd, la note dit comme pour un don
    // qu'il n'existe plus et invite à s'adapter
    ? 'n’existe plus dans les règles. Choisissez autre chose ou adaptez la fiche à la nouvelle règle.'
    : d.nature === 'arme_origine'
    // décision R524 : l'arme légendaire reste sur la fiche, son arme d'origine est vidée
    ? 'n’existe plus dans les règles ; l’arme légendaire reste sur la fiche : choisissez une autre arme d’origine.'
    : d.nature === 'objet'
    // décision R60 : l'objet reste dans la fiche sous son nom (« objet supprimé de la base, veuillez la mettre à jour »)
    ? 'a été supprimé de la base ; il reste dans la fiche sous son nom : veuillez la mettre à jour.'
    : d.nature === 'piece_armure'
      // décision R95 : une seule armure complète par fiche, avec son amélioration et son élément ; ses parties n'ont plus que leur solidité
      ? `${d.devenue ? 'est devenue l’armure complète de la fiche'
        : d.armureGardee ? 'reste l’armure de la fiche, sans l’amélioration ni l’élément propres à cette pièce' : 'n’est plus portée'} : une fiche n’a plus qu’une armure complète (son amélioration et son élément pour l’armure entière). Adaptez la fiche.`
      : NATURES_DE_L_ARMURE.includes(d.nature)
        // décision R165 : les textes de la migration 0080 (les mêmes pour la base vivante, une fiche reçue et la page /fiche/)
        ? suiteDuRetraitDArmure(d)
      : d.nature === 'arme_elementaire'
        // décision R401 : il n'y a plus que les 42 armes élémentaires du tableau, chacune issue d'une arme de base précise
        ? (d.cas === 'retiree'
          ? 'est retirée : les armes élémentaires sont remplacées par 42 armes, chacune issue d’une arme de base précise qu’il faut posséder (décision R401). Adaptez la fiche.'
          : d.cas === 'autre_type'
            ? 'n’est plus posé : une arme élémentaire est désormais une des 42 armes du tableau, issue d’une arme de base précise (décision R401) ; l’arme garde son matériau et son amélioration. Adaptez la fiche.'
            : 'est retirée : l’arme n’a pas d’élément, et une arme n’a plus qu’un niveau d’amélioration (le sien est gardé). Adaptez la fiche.')
      : d.nature === 'accessoire'
          // décision R97 : six emplacements, un effet de la table des accessoires, ni nom ni effet hors table
          ? (d.ecarte
            ? 'n’est plus porté : la fiche n’a plus d’emplacement Ceinture ni Autre, et un accessoire a toujours un effet de la table des accessoires. Adaptez la fiche.'
            : 'reste porté avec son effet : la fiche ne garde plus le nom d’un accessoire ni son effet hors table.')
          : d.nature === 'acquis'
            // décision R104 : l'Acquis se calcule (entraînement, dons, métier, accessoires)
            ? 'n’est plus saisi : l’Acquis se calcule (entraînement, dons, métier, accessoires). Notez l’entraînement dans ses lignes.'
            : d.nature === 'don_obtenu' && d.cas === 'don'
              // décision R181 : l'entrée reste dans les règles, mais le don « Variable » qui l'obtenait n'y est plus
              ? 'n’est plus obtenu : le don qui le donnait n’existe plus dans les règles. Adaptez la fiche à la nouvelle règle.'
              : d.nature === 'don_obtenu' && d.cas === 'type'
                // décision R181, réponse du propriétaire « Retirés avec une note », R192 : le don n'est plus « Variable », il n'obtient plus d'entrée
                ? 'n’est plus obtenu : le don qui le donnait n’est plus un don « Variable ». Adaptez la fiche à la nouvelle règle.'
                : d.nature === 'don_obtenu' && d.cas === 'magie'
                  // décision R181, réponse du propriétaire « Retirés avec une note », R192 : le don vise l'autre magie, sa liste n'est plus la même
                  ? `n’est plus obtenu : le don qui le donnait vise maintenant la magie ${d.magie_visee === 'acquise' ? 'acquise' : 'innée'} du personnage. Choisissez autre chose si la fiche le permet, ou adaptez la fiche à la nouvelle règle.`
              : d.nature === 'maitrise_imposee'
                // décision R238 (4), MAJ-C10 : « le joueur rechoisit » ; le point n'est plus compté d'office, le choix est à faire dans le bloc Maîtrises
                ? 'n’est plus imposé : la classe donne maintenant ce point à choisir. Il est remis à votre choix, dans le bloc Maîtrises de la fiche.'
              : d.nature === 'capacite' && d.cas === 'deplace'
                // décision R238 (2), MAJ-C7 : le don garde son identifiant mais change de spécialité (« Appui » du Cuirassé : de Vindicatif à Protecteur)
                ? `a changé de spécialité dans les règles${d.vers ? ` (maintenant ${d.vers})` : ''} : il ne fait plus partie des choix de la spécialité de la fiche. Choisissez autre chose ou adaptez la fiche à la nouvelle règle.`
              : 'n’existe plus dans les règles. Choisissez autre chose ou adaptez la fiche à la nouvelle règle.'}`);

/** Ordre des retraits d'une fiche : par nature (ORDRE_DES_NATURES), puis par nom ; le même sur le site de dev et à la reconstruction. */
export const ordreDesRetraits = (a, b) => ORDRE_DES_NATURES.indexOf(a.nature) - ORDRE_DES_NATURES.indexOf(b.nature)
  || String(a.nom ?? a.id).localeCompare(String(b.nom ?? b.id), 'fr', { numeric: true })
  || String(a.id).localeCompare(String(b.id));

/** Les notes suivies des lignes données, une par ligne : le texte du joueur n'est jamais touché (il reste un préfixe exact du résultat). */
export function ajouterAuxNotes(notes, lignes) {
  const ajout = lignes.join('\n');
  if (notes === null || notes === undefined || notes === '') return ajout;
  return `${notes}${notes.endsWith('\n') ? '' : '\n'}${ajout}`;
}

const LIGNE_DE_RETRAIT = /^\[(\d{2})\/(\d{2})\/(\d{4})\] Retrait \(règles modifiées\) : (.+)$/;

/** Les lignes de retrait des notes (les autres lignes sont ignorées) : [{ jour: 'JJ/MM/AAAA', ligne, texte }] (texte : ce qui suit le préfixe). */
export function retraitsDesNotes(notes) {
  if (!notes) return [];
  const retraits = [];
  for (const ligne of String(notes).split(/\r?\n/)) {
    const m = LIGNE_DE_RETRAIT.exec(ligne);
    if (m) retraits.push({ jour: `${m[1]}/${m[2]}/${m[3]}`, ligne, texte: m[4] });
  }
  return retraits;
}

/** Les lignes de retrait de `notesApres` absentes de `notesAvant` (texte exact) : ce qu'une fiche a perdu depuis qu'on l'a ouverte. */
export function nouveauxRetraits(notesAvant, notesApres) {
  const vues = new Set(retraitsDesNotes(notesAvant).map((r) => r.ligne));
  return retraitsDesNotes(notesApres).filter((r) => !vues.has(r.ligne));
}

const iso = (jour) => jour.split('/').reverse().join('-');

/**
 * Le bandeau de la page /fiche/ : null sans ligne de retrait ; sinon { nombre, dernier (le jour le plus récent, JJ/MM/AAAA), texte }.
 */
export function resumeDesRetraits(notes) {
  const retraits = retraitsDesNotes(notes);
  if (!retraits.length) return null;
  const dernier = retraits.reduce((a, r) => (iso(r.jour) > iso(a) ? r.jour : a), retraits[0].jour);
  const nombre = retraits.length;
  const texte = nombre === 1
    ? `Règles modifiées : 1 élément retiré de cette fiche le ${dernier}.`
    : `Règles modifiées : ${nombre} éléments retirés de cette fiche (dernier retrait le ${dernier}).`;
  return { nombre, dernier, texte };
}
