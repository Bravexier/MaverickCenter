// Ressources de l'API REST du module « equipement » (format : lib/ressources.mjs) : l'équipement de la section 9 de data/schema.sql — armes (familles,
// types, pièces élémentaires), armures (emplacements, pièces élémentaires), boucliers (classes, poids, préfabriqués), améliorations, accessoires
// (générateur : emplacements, propriétés, effets, montures), bâtons magiques et machines de guerre ; et les panneaux de règles en tête des pages de
// l'équipement, /ressources/armes/… (section 1, migration 0056 : leur titre, leurs blocs). Les matériaux d'arme, d'armure et de bouclier sont
// dans le module « artisanat » (décision R62 : la page Composants en est la seule source).
// Les écritures sont celles que le site de dev sait déjà faire (TABLES, ENTITES de lib/edition-modele.mjs ; serveur/edition-armes.mjs,
// edition-armures.mjs, edition-panneaux.mjs) : une arme se crée, se modifie et se supprime (décision R52) ; une famille d'armes se crée et se modifie,
// sauf ARME DE MONSTRES (décision R159) ; une amélioration d'arme, d'armure ou de
// bouclier, une armure, une pièce d'armure, une forme, un poids et un bouclier préfabriqué se modifient ; le titre d'un panneau de règles se modifie, un
// bloc de panneau se crée (après un autre), se modifie et se supprime (pas le dernier) ; rien d'autre. Deux tables sont donc partagées par une condition :
// `arme` (les armes de monstres, que le service refuse : décision R45, en lecture seule à part) et `amelioration_equipement` (une ressource par cible
// modifiable ; le service refuse celles des armures élémentaires : en lecture seule à part ; depuis la décision R167, migration 0081, les améliorations
// d'arme sont un seul tableau pour l'arme du catalogue et l'arme élémentaire, coût matériel et coût élémentaire sur la même ligne). Les tables tirées
// d'un texte de la ligne (types de dégâts et minimums d'une arme, résistances d'une armure, effets d'une armure élémentaire, gemmes et cibles d'un effet
// d'accessoire) sont des `derivees`, jamais écrites par l'API. Le total d'un tableau d'amélioration n'est plus une ligne de la base (0155, décision R380 :
// « Ils se calculent ») : la ressource des cibles d'amélioration (`amelioration_cible`) le sert, calculé des niveaux (vue v_amelioration_total).
import { CASES_D_AMELIORATION_DE_BOUCLIER } from '../armure-champs.mjs';

/** La famille des armes de monstres (arme_famille.maitrisable = 0, décision R45) : ses armes ne se créent, ne se modifient ni ne se suppriment. */
const ARMES_DE_MONSTRES = ['arme-de-monstres'];

/**
 * Les quatre cases d'une amélioration de bouclier (coût en RO, coût en matériaux, AP, cran : demande du propriétaire, 2026-10-17), figées pour une
 * amélioration d'une autre cible : le service les tire de son coût et de son effet écrits, seuls saisis (serveur/edition-armes.mjs, edition-armures.mjs).
 */
const casesDuBouclierFigees = (de) => Object.fromEntries(CASES_D_AMELIORATION_DE_BOUCLIER
  .map((c) => [c, `tirée du coût et de l’effet écrits d’une amélioration ${de} ; ne se saisit que pour un bouclier`]));

export const RESSOURCES = [
  // ▸ Armes
  {
    cle: 'armes',
    nom: 'Arme',
    noms: 'Armes',
    description:
      'Les armes de l’onglet « Armes » du classeur « Ressources et Craft » (une ligne par arme et par bandeau, hors armes de monstres), rendues sur ' +
      'la page Armes, /ressources/armes/ : nom, mains, compétence (décision R48), type, coût, effet, description, arme de départ (fond bleu de la source), remarque ' +
      '(l’étoile à côté du nom, R91) ; le service ' +
      'tire de l’effet le dé, le bonus de dégâts, la portée (R50), la solidité et la provenance, ainsi que les types de dégâts et les minimums de ' +
      'caractéristique (dans le détail) ; une arme se crée dans une famille (identifiant tiré du nom puis figé) et se supprime : elle est alors retirée ' +
      'des fiches qui l’ont, avec une note datée (décision R52).',
    table: 'arme',
    condition: { famille_id: { sauf: ARMES_DE_MONSTRES } },
    derivees: [
      { table: 'arme_degats', parent: { arme_id: 'id' } },
      { table: 'arme_prerequis', parent: { arme_id: 'id' } },
    ],
    liste: ['id', 'nom', 'famille_id', 'type_id', 'competence_brut', 'cout_brut', 'depart_possible'],
    recherche: ['nom', 'competence_brut'],
    tri: 'nom',
    ecriture: { creer: 'arme', supprimer: 'arme' },
  },
  {
    cle: 'armes-de-monstres',
    nom: 'Arme de monstre',
    noms: 'Armes de monstres',
    description:
      'Les armes du bandeau « ARME DE MONSTRES » de l’onglet « Armes » (« Se référer à la catégorie d’arme ») : sans coût ni effet, exclusives aux ' +
      'monstres et sans maîtrise d’arme (décision R45), absentes de la page des armes ; le site de dev ne les crée, ne les modifie ni ne les supprime : ' +
      'en lecture seule.',
    table: 'arme',
    condition: { famille_id: ARMES_DE_MONSTRES },
    lectureSeule: true,
    liste: ['id', 'nom', 'type_id', 'competence_brut', 'de'],
    recherche: ['nom'],
    tri: 'ordre',
  },
  {
    cle: 'familles-d-armes',
    nom: 'Famille d’armes',
    noms: 'Familles d’armes',
    description:
      'Les bandeaux de l’onglet « Armes » (« ÉPÉES - D10 », « PUGILAT », … « ARME DE MONSTRES »), sous lesquels chaque arme est listée : le bandeau tel ' +
      'qu’écrit, son nom, son ou ses dés, sa note (dé du Pugilat selon la Force…), l’en-tête de sa colonne de coût, si une maîtrise d’arme peut s’y ' +
      'mettre (décision R45), sa catégorie, arme de contact ou à distance (décision R127 ; aucune pour ARME DE MONSTRES), son nom de lecture, figé ' +
      '(le nom sous lequel les maîtrises la désignent toujours, migration 0077), et le type de l’arme élémentaire que devient une arme de la famille ' +
      'transformée par une pièce élémentaire (décision R167 ; aucun pour ARME DE MONSTRES ni pour une famille créée sur le site, jamais modifié) ; le ' +
      'nom, le dé (« D10 », « D6/D8/D10 ») et l’en-tête de coût (un des trois de la base) se modifient, le service en refait le bandeau ; une famille se ' +
      'crée (décision R159 : nom, dé, catégorie fixée à la création, en-tête de coût ; identifiant tiré du nom puis figé), maîtrisable, sans arme ' +
      'élémentaire, et entre dans les maîtrises au choix de sa catégorie ; un nom déjà pris ou qui changerait une maîtrise existante est refusé (409) ; ' +
      'aucune ne se supprime ; ARME DE MONSTRES ne se modifie pas (R45).',
    table: 'arme_famille',
    liste: ['id', 'nom', 'de_brut', 'note_brut', 'maitrisable', 'categorie', 'type_elementaire_id', 'ordre', 'nom_lecture'],
    recherche: ['nom', 'libelle_brut', 'nom_lecture'],
    tri: 'ordre',
    ecriture: { creer: 'arme_famille' },
    // la famille des armes de monstres (R45) : le service refuse de la modifier
    colonnesFigees: Object.fromEntries(['nom', 'de_brut', 'cout_libelle']
      .map((c) => [c, { raison: 'la famille des armes de monstres ne se modifie pas (décision R45)', si: { id: ARMES_DE_MONSTRES } }])),
  },
  {
    cle: 'types-d-armes',
    nom: 'Type d’arme',
    noms: 'Types d’armes',
    description:
      'Les types d’armes de la fiche auto V15.2.2 (table BDD!AD2:AF14) : le dé de dégâts et la portée par défaut (« 1-2 ») ; le Pugilat n’a pas de dé ' +
      'fixe (règle selon la Force) ; le type d’une arme est la 1re ligne de sa case Catégorie ; en lecture seule.',
    table: 'arme_type',
    liste: ['id', 'nom', 'de', 'de_regle', 'portee_brut'],
    recherche: ['nom'],
    tri: 'nom',
  },
  {
    cle: 'armes-elementaires',
    nom: 'Arme élémentaire',
    noms: 'Armes élémentaires',
    description:
      'Les armes élémentaires de l’onglet « Pièces élémentaires » (un type d’arme × un élément) : nom, bonus de dégâts (« +8 Dégâts »), élément tel ' +
      'qu’écrit et capacité (nom, mode actif, passif ou action, texte) ; une pièce élémentaire transforme une arme en l’arme élémentaire du type de sa ' +
      'famille et de la magie (décision R167), améliorée par le tableau des améliorations d’arme ; en lecture seule (sa source est la page « Pièces ' +
      'élémentaires »).',
    table: 'arme_elementaire',
    liste: ['id', 'nom', 'type_id', 'magie_id', 'bonus_degats', 'capacite_nom', 'capacite_mode'],
    recherche: ['nom', 'capacite_nom'],
    tri: 'ordre',
  },
  {
    cle: 'types-d-armes-elementaires',
    nom: 'Type d’arme élémentaire',
    noms: 'Types d’armes élémentaires',
    description:
      'Les en-têtes de type de l’onglet « Pièces élémentaires » (« ÉPÉE », « ARBALETE (Portée : 2-10, ignore 4 AP) »…), un par type d’arme qui a ses ' +
      'armes élémentaires (décision R167 : dé et portée du type d’arme) : l’en-tête tel qu’écrit, l’AP ignorée, l’exemplaire unique (Arme de jet, ' +
      'Bombe) et sa mention, les compétences au choix du porteur et les types de dégâts physiques (sous-ressources ; « type_degats_au_choix » : le ' +
      'porteur en choisit un, la Bombe, sinon tous s’appliquent ; le type de la magie s’y ajoute) ; en lecture seule.',
    table: 'arme_elementaire_type',
    libelle: 'entete_brut',
    enfants: [{
      cle: 'competences', nom: 'Compétence au choix', noms: 'Compétences au choix', table: 'arme_elementaire_type_competence', parent: { type_id: 'type_id' },
      lectureSeule: true,
      description: 'Les compétences entre lesquelles le porteur choisit (« l’arme s’adapte au porteur », décision R167).',
    }, {
      cle: 'types-de-degats', nom: 'Type de dégâts', noms: 'Types de dégâts', table: 'arme_elementaire_type_degats', parent: { type_id: 'type_id' },
      lectureSeule: true,
      description: 'Les types de dégâts physiques du type d’arme élémentaire, le plus fréquent de sa famille (décision R167 : « Les deux », avec le type ' +
        'de la magie) ; la Bombe : au choix du porteur.',
    }],
    liste: ['type_id', 'entete_brut', 'ignore_ap', 'exemplaire_unique', 'type_degats_au_choix', 'ordre'],
    recherche: ['entete_brut', 'mention'],
    tri: 'ordre',
  },

  // ▸ Armures
  {
    cle: 'emplacements-d-armure',
    nom: 'Emplacement d’armure',
    noms: 'Emplacements d’armure',
    description:
      'Les emplacements du tableau FABRICATION de l’onglet « Armures », noms tels qu’écrits (« Armure Complète », « Casque », « Torse », « Bras ' +
      'Gauche », « Bras Droit », « Jambe Gauche », « Jambe Droit », « Bouclier »), et leur coût de fabrication (« 150 RF / 1,5 RO », « 250 RF / ' +
      'Classe ») ; la source ne donne pas d’AP ni d’AM par emplacement ; une armure ne se fabrique plus pièce par pièce, seulement complète ' +
      '(décision R93) : seul le coût du bouclier est affiché par la page ; le nom et le coût se modifient (le service en tire le coût en RF), ni ' +
      'création ni suppression.',
    table: 'armure_emplacement',
    liste: ['id', 'nom', 'cout_brut', 'cout_rf', 'ordre'],
    recherche: ['nom'],
    tri: 'ordre',
  },
  {
    cle: 'armures',
    nom: 'Armure',
    noms: 'Armures',
    description:
      'Les armures de l’onglet « Armures » : les combinaisons de deux matières (grille matière × matière) et les armures particulières (vêtements, ' +
      'cottes de mailles, armure montagne, armures de familiers) : type, prix (en RO : décision R79), AP et AM, solidité, résistances et faiblesses (une ' +
      'ligne par type de dégâts dans le détail, le multiplicateur « x2 » tel qu’écrit), effet ; le nom d’une combinaison ne suit pas le renommage ' +
      'd’une matière ; le type, l’AP, l’AM et le prix d’une combinaison se calculent d’après ses deux matériaux (décision R207 : le plus lourd des ' +
      'deux, la somme de leurs AP et AM, « Armure Complète » + les unités de chaque matériau, armure.unites_par_materiau, au prix de la page ' +
      'Composants) et suivent leurs ' +
      'modifications ; les cases se modifient (nom, solidité, résistance et faiblesse d’une combinaison ; type, AP et AM, chacun dans sa case, effet ' +
      'et prix d’une armure particulière) et le service en tire le prix, la défense écrite (« +10AP +14AM », refaite depuis l’AP et l’AM) et les ' +
      'résistances ; ni création ni suppression (les fiches les citent).',
    table: 'armure',
    colonnesFigees: Object.fromEntries(['type', 'ap', 'am', 'prix_brut'].map((c) => [c, {
      raison: 'calculé d’après les deux matériaux de l’armure (décision R207) : suit la page Composants et le coût de fabrication de l’armure complète',
      si: { sorte: ['combinaison'] },
    }])),
    derivees: [{ table: 'armure_degats', parent: { armure_id: 'id' } }],
    liste: ['id', 'nom', 'sorte', 'type', 'ap', 'am', 'solidite', 'prix_brut'],
    recherche: ['nom', 'effet'],
    tri: 'ordre',
  },
  {
    cle: 'armures-elementaires',
    nom: 'Armure élémentaire',
    noms: 'Armures élémentaires',
    description:
      'Les armures élémentaires de l’onglet « Pièces élémentaires » (Vêtement, Léger, Intermédiaire ou Lourd × un élément) : nom, AP, AM et effets ' +
      '(une ligne « - … » de la cellule par effet, dans le détail) ; en lecture seule.',
    table: 'armure_elementaire',
    derivees: [{ table: 'armure_elementaire_effet', parent: { armure_elementaire_id: 'id' } }],
    liste: ['id', 'nom', 'categorie', 'magie_id', 'ap', 'am'],
    recherche: ['nom'],
    tri: 'ordre',
  },

  // ▸ Boucliers
  {
    cle: 'classes-de-bouclier',
    nom: 'Classe de bouclier',
    noms: 'Classes de bouclier',
    description:
      'Les classes de boucliers de l’onglet « Bouclier » (Bocle, Targe, Bouclier Rond, Écu, Pavois) : la classe, de 1 à 5 (un bouclier de classe N ' +
      'demande N matériaux), et le prix (en RO : décision R79) ; un bouclier est une forme et une matière (décision R78) ; le nom et le prix se modifient, ni ' +
      'création ni suppression.',
    table: 'bouclier_classe',
    liste: ['id', 'nom', 'classe', 'prix_brut'],
    recherche: ['nom'],
    tri: 'classe',
  },
  {
    cle: 'poids-de-bouclier',
    nom: 'Poids de bouclier',
    noms: 'Poids de bouclier',
    description:
      'Les poids de boucliers de l’onglet « Bouclier » (Léger, Moyen, Lourd, Très lourd) et la Force minimum de chacun, d’une liste marquée « A ' +
      'refaire » dans la source, qui ne les relie pas aux classes ; le nom et la Force se modifient (le service en tire la Force minimum), ni ' +
      'création ni suppression.',
    table: 'bouclier_poids',
    liste: ['id', 'nom', 'force_min', 'force_brut'],
    recherche: ['nom'],
    tri: 'ordre',
  },
  {
    cle: 'boucliers',
    nom: 'Bouclier',
    noms: 'Boucliers',
    description:
      'Les boucliers préfabriqués de l’onglet « Bouclier » (une classe × une matière, décision R78) : nom, prix, AP et AM, la défense écrite (« +20AP ' +
      '+25AM », refaite depuis l’AP et l’AM), poids (la couleur de sa case dans l’onglet : décision R92) ; le nom ne suit pas le renommage d’une ' +
      'matière ; l’AP, l’AM et le prix se calculent d’après la forme et la matière (décision R207 : classe × AP ou AM de la matière ; classe × prix ' +
      'de la matière + prix de la forme) et suivent leurs modifications ; le nom et le poids se modifient, ni création ni suppression.',
    table: 'bouclier',
    colonnesFigees: Object.fromEntries(['ap', 'am', 'prix_brut'].map((c) => [c,
      'calculé d’après la forme et la matière du bouclier (décision R207) : suit la page Composants et le prix de la forme'])),
    liste: ['id', 'nom', 'classe_id', 'materiau_id', 'prix_brut', 'ap', 'am', 'poids_id'],
    recherche: ['nom'],
    tri: 'nom',
  },

  // ▸ Améliorations (+1 à +10)
  {
    cle: 'ameliorations-d-arme',
    nom: 'Amélioration d’arme',
    noms: 'Améliorations d’arme',
    description:
      'Les améliorations d’arme (+1 à +10), un seul tableau pour l’arme du catalogue et l’arme élémentaire (décision R167) : le coût matériel du ' +
      'tableau AMÉLIORATION de l’onglet « Armes » (« 1 Matériel + 50 RO » ; un « Matériel » est une unité du matériau de l’arme : décisions R49, R51), ' +
      'le coût élémentaire de l’onglet « Pièces élémentaires » (« 2 gemmes communes », les gemmes de la magie de l’arme ; cumulatif du 0 au +N) et ' +
      'l’effet (« +10 dégâts, +1 cran de solidité »), le même pour les deux. Le coût matériel et l’effet se modifient ; le service en tire le coût en ' +
      'RO, le nombre de matériaux, le bonus de dégâts et les crans de solidité ; le coût élémentaire est en lecture seule ; les totaux (coût matériel, ' +
      'coût élémentaire) sont calculés des niveaux (ressource des cibles d’amélioration) ; ni création ni suppression.',
    table: 'amelioration_equipement',
    libelle: 'effet_brut',
    condition: { cible: ['arme'] },
    colonnesFigees: casesDuBouclierFigees('d’arme'),
    liste: ['id', 'niveau', 'cout_brut', 'cout_elementaire_brut', 'effet_brut', 'cout_ro', 'bonus_degats', 'bonus_cran'],
    recherche: ['effet_brut', 'cout_brut'],
    tri: 'niveau',
  },
  {
    cle: 'ameliorations-d-armure',
    nom: 'Amélioration d’armure',
    noms: 'Améliorations d’armure',
    description:
      'Les améliorations d’armure (+1 à +5) du tableau AMÉLIORATION de l’onglet « Armures » : le coût (« 100 + 1 Matériau ») et l’effet (« +4 AP/AM », ' +
      '« +8 AP/AM, +1 cran de solidité » : la ligne écrit le total au niveau choisi, décision R77) se modifient ; le service en tire le coût en RO, le ' +
      'nombre de matériaux, l’AP, l’AM et les crans ; son total est calculé des niveaux (ressource des cibles d’amélioration) ; ni création ni suppression.',
    table: 'amelioration_equipement',
    libelle: 'effet_brut',
    condition: { cible: ['armure'] },
    colonnesFigees: casesDuBouclierFigees('d’armure'),
    liste: ['id', 'niveau', 'cout_brut', 'effet_brut', 'cout_ro', 'cout_materiaux', 'bonus_ap', 'bonus_am', 'bonus_cran'],
    recherche: ['effet_brut', 'cout_brut'],
    tri: 'niveau',
  },
  {
    cle: 'ameliorations-de-bouclier',
    nom: 'Amélioration de bouclier',
    noms: 'Améliorations de bouclier',
    description:
      'Les améliorations de bouclier (+1 à +5) du tableau AMÉLIORATION de l’onglet « Bouclier » : quatre cases se modifient (demande du ' +
      'propriétaire, 2026-10-17) — le coût en RO, le coût en matériaux (oui : 1 matériau de la matière du bouclier, décision R76 ; non : vide), l’AP ' +
      'supplémentaire et le cran de solidité (oui : +1 ; les crans se cumulent, R76) ; le service en refait le coût et l’effet écrits (« 100 + 1 ' +
      'Matériau », « +2 AP, +1 cran de solidité ») ; son total est calculé des niveaux (ressource des cibles d’amélioration) ; ni création ni suppression.',
    table: 'amelioration_equipement',
    libelle: 'effet_brut',
    condition: { cible: ['bouclier'] },
    colonnesFigees: {
      cout_brut: 'refait depuis le coût en RO et le coût en matériaux (demande du propriétaire, 2026-10-17)',
      effet_brut: 'refait depuis l’AP supplémentaire et le cran de solidité (demande du propriétaire, 2026-10-17)',
    },
    liste: ['id', 'niveau', 'cout_ro', 'cout_materiaux', 'bonus_ap', 'bonus_cran', 'cout_brut', 'effet_brut'],
    recherche: ['effet_brut', 'cout_brut'],
    tri: 'niveau',
  },
  {
    cle: 'autres-ameliorations',
    nom: 'Amélioration d’armure élémentaire',
    noms: 'Améliorations d’armure élémentaire',
    description:
      'Les améliorations des armures élémentaires (onglet « Pièces élémentaires »), une ligne par niveau : coût (« 2 gemmes communes », « 1 pièce ' +
      'élémentaire ») et effet tels qu’écrits, avec leurs valeurs typées ; celles des armes ' +
      'élémentaires sont dans le tableau des améliorations d’arme (décision R167) ; le site de dev ne les modifie pas : en lecture seule.',
    table: 'amelioration_equipement',
    libelle: 'effet_brut',
    condition: { cible: ['armure_elementaire'] },
    lectureSeule: true,
    liste: ['id', 'cible', 'niveau', 'cout_brut', 'effet_brut', 'bonus_ap', 'bonus_am', 'bonus_cran'],
    recherche: ['effet_brut', 'cout_brut'],
    tri: 'niveau',
  },
  {
    cle: 'cibles-d-amelioration',
    nom: 'Cible d’amélioration',
    noms: 'Cibles d’amélioration',
    description:
      'Les quatre genres d’équipement qui s’améliorent (arme, armure, bouclier, armure élémentaire), dans l’ordre de leurs tableaux : la page du tableau ' +
      'et le total de ses niveaux, calculé et jamais écrit (décision R380 : « Ils se calculent » ; vue v_amelioration_total) — nombre de niveaux, coût en ' +
      'RO, en matériaux, en gemmes de chaque qualité et en pièces élémentaires (vide quand aucun niveau n’en a) ; celui d’une arme est aussi son coût ' +
      'élémentaire. En lecture seule.',
    table: 'amelioration_cible',
    libelle: 'id',
    lectureSeule: true,
    liste: ['id', 'page_id', 'ordre', 'niveaux', 'cout_ro', 'cout_materiaux', 'gemmes_communes', 'gemmes_raffinees', 'gemmes_parfaites', 'pieces_elementaires'],
    recherche: ['id'],
    tri: 'ordre',
  },

  // ▸ Accessoires (générateur de la page « Accessoires », /ressources/accessoires/, non modifiable sur le site de dev)
  {
    cle: 'emplacements-d-accessoire',
    nom: 'Emplacement d’accessoire',
    noms: 'Emplacements d’accessoire',
    description:
      'Étape 1 du générateur d’accessoire de l’onglet « Accessoires » (1d4) : l’emplacement (Tête, Collier, Anneau, Bracelet) et son résultat au dé ; ' +
      'en lecture seule.',
    table: 'accessoire_emplacement',
    liste: ['id', 'nom', 'jet'],
    recherche: ['nom'],
    tri: 'jet',
  },
  {
    cle: 'proprietes-d-accessoire',
    nom: 'Propriété d’accessoire',
    noms: 'Propriétés d’accessoire',
    description:
      'Étape 2 du générateur d’accessoire (1d100) : les propriétés (Caractéristique, Compétence, Attributs, Attaque, Défense, Jet de dé, Autre, ' +
      'Malédiction) et leur plage au dé ; en lecture seule.',
    table: 'accessoire_propriete',
    liste: ['id', 'nom', 'jet_min', 'jet_max', 'ordre'],
    recherche: ['nom'],
    tri: 'ordre',
  },
  {
    cle: 'effets-d-accessoire',
    nom: 'Effet d’accessoire',
    noms: 'Effets d’accessoire',
    description:
      'Étape 3 du générateur d’accessoire : les effets possibles de chaque propriété (Caractéristique au 1d6, Compétence par caractéristique et par ' +
      'niveau, les autres au 1d20, dont la ligne « MALÉDICTION »), avec niveau, gemmes, prix, et le rappel « (Action) » ou d’usage compté (décision ' +
      'R54) ; dans le détail, les gemmes par rang et par option, et ce que l’effet change sur la fiche de personnage (R54), tirés du texte ; une ligne ' +
      'vide de la source reste vide ; en lecture seule.',
    table: 'accessoire_effet',
    libelle: 'libelle',
    derivees: [
      { table: 'accessoire_effet_gemme', parent: { effet_id: 'id' } },
      { table: 'accessoire_effet_cible', parent: { effet_id: 'id' } },
    ],
    liste: ['id', 'propriete_id', 'jet', 'libelle', 'caracteristique_id', 'niveau', 'prix_brut', 'malediction'],
    recherche: ['libelle', 'gemmes_brut'],
    tri: 'ordre',
  },
  {
    cle: 'montures-d-accessoire',
    nom: 'Monture d’accessoire',
    noms: 'Montures d’accessoire',
    description:
      'Les montures d’accessoire de l’onglet « Accessoires » (5 niveaux, sans dé) : le matériau (Fer, Argent, Bronze, Or, Mythril), le prix et l’effet ' +
      '(« Petit effet » … « Effet suprême ») ; en lecture seule.',
    table: 'accessoire_monture',
    libelle: 'effet_brut',
    liste: ['niveau', 'materiau_id', 'prix_brut', 'prix_ro', 'effet_brut'],
    recherche: ['effet_brut'],
    tri: 'niveau',
  },

  // ▸ Bâtons magiques, machines de guerre
  {
    cle: 'batons-magiques',
    nom: 'Bâton magique',
    noms: 'Bâtons magiques',
    description:
      'Les bonus passifs des bâtons magiques de l’onglet « Bâton magique » (une magie × un niveau de 1 à 3, sans nom propre dans la source) : le bonus ' +
      'tel qu’écrit (« Dégâts sort +6 ») et la recette du niveau (gemme et bois de la magie) ; en lecture seule.',
    table: 'baton_magique',
    libelle: 'bonus_brut',
    liste: ['id', 'magie_id', 'niveau', 'bonus_brut', 'recette_id'],
    recherche: ['bonus_brut'],
    tri: 'magie_id',
  },
  // ▸ Panneaux de règles (migration 0056)
  {
    cle: 'panneaux-de-regles',
    nom: 'Panneau de règles',
    noms: 'Panneaux de règles',
    description:
      'Les encarts repliés en tête des pages de l’équipement (un par page du wiki servie : son identifiant est l’id de la page ou du sous-onglet), remplis par la ' +
      'migration 0056 des règles que le site tirait du corps des pages « Armes », « Armures », « Bouclier », « Bâton magique » et « Accessoires » (ce ' +
      'corps n’en est plus que la trace) : le titre du panneau (modifiable) et sa page (contexte des [[liens]], en lecture) ; ses blocs dans l’ordre de ' +
      'lecture en sous-ressource.',
    table: 'panneau_regles',
    libelle: 'titre',
    liste: ['id', 'titre', 'page_id'],
    recherche: ['titre'],
    tri: 'id',
    enfants: [
      {
        cle: 'blocs',
        nom: 'Bloc de règles',
        noms: 'Blocs de règles',
        table: 'panneau_regles_bloc',
        parent: { panneau_id: 'id' },
        tri: 'ordre',
        description:
          'Les blocs du panneau, dans l’ordre de lecture (`ordre`, à égalité le rang) : du texte (`tuile` = 0, qui suit les colonnes du panneau) ou une ' +
          'tuile (`tuile` = 1, encadrée, titre facultatif) ; le texte est le Markdown des pages ([[liens]], gras, listes, monnaies), sans HTML brut ni ' +
          'lien non sûr ; un titre ne se donne qu’à une tuile ; un bloc créé se place après le bloc de rang `apres` (les suivants repoussés d’une ' +
          'place), sinon à la fin, et prend un rang jamais employé ; le dernier bloc d’un panneau ne se supprime pas.',
        // la création rend l'id « <panneau_id>#<rang> » (serveur/edition-panneaux.mjs) : le rang est ce qui suit le « # »
        ecriture: { creer: 'panneau_regles_bloc', supprimer: 'panneau_regles_bloc', parentCreation: { panneau_id: 'id' }, cleCreee: 'rang' },
      },
    ],
  },
  {
    cle: 'machines-de-guerre',
    nom: 'Machine de guerre',
    noms: 'Machines de guerre',
    description:
      'Les machines de guerre et de siège de l’onglet « Machine de GuerreSiège » (attaque au sol, attaque au mur, défense au sol) : description, effet, ' +
      'les dégâts (quand l’effet n’en cite qu’un) et les points de vie qu’il écrit ; en lecture seule.',
    table: 'machine_guerre',
    liste: ['id', 'nom', 'categorie', 'degats', 'points_de_vie', 'ordre'],
    recherche: ['nom', 'effet'],
    tri: 'categorie',
  },
];

/** Tables de ce module qui ne sont pas des éléments de l'API, avec la raison. */
export const HORS_RESSOURCE = {
  type_degats:
    'Table de référence des valeurs fermées des types de dégâts (taille, estoc, frappe, physique, sonore, et les types liés à la magie du même nom : feu, eau, ' +
    'glace, foudre… ; migrations 0125 et 0130) : elle ne dit que le mot-clé du glossaire, ou la magie, que chaque valeur affiche ; pas de ressource de l’API ' +
    '(ses lignes s’ajoutent par un lot de changements du site de dev, jamais par une route), lisible dans l’onglet DB (/donnees/).',
};
