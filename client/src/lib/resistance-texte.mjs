// Résistances, faiblesses et immunités écrites en toutes lettres dans les dons (de race : onglet de la race, décision R13 ; de classe : capacite.effet),
// lues au build (lib/fiche-regles.mjs) pour le tableau « Résistance / Faiblesse » de la fiche de personnage (lib/fiche-moteur.mjs#resistancesDe).
// Rien n'est déduit : seul ce que le texte écrit compte.
//   « 1 cran de résistance en plus à la magie innée et son altération d'état » (ethnies des races hybrides), « Augmente d'un cran la résistance à la
//   magie innée et à son altération d'état » (Clerc) : +1 à la magie innée du personnage et +1 à l'altération d'état liée à cette magie ;
//   « Augmente d'un cran la résistance aux altérations d'état lié à la magie innée » (Flagelleur, « Punis-moi ... ») : +1 à chaque altération de la
//   liste de résistances de la magie innée (décision R163 : « Feu en inné => +1 brûlure +1 Gelé et +1 pétrification », « + ça rajoute en plus de ce
//   qui est déjà présent par la magie »), type `etats_resistes_magie_innee` ; « Annule les faiblesses aux altérations d'état liées à la magie innée »
//   (Flagelleur, « ... plus fort ! ») : les crans négatifs des altérations de la liste de faiblesses de la magie innée sont retirés (R163 : « Retirer
//   les crans négatifs »), type `faiblesses_etats_magie_innee`, `annule: true` ; la remarque « Dans le cas du potentiel illimité, lancer un D14 pour
//   déterminer une résistance magique aléatoire » (capacite.remarque, lue par `remarque`) : `si_magie_innee` (la magie nommée) et `de` (« D14 ») —
//   pour un personnage de cette magie innée, une magie tirée tient lieu de magie innée pour le don (R163) ; lib/fiche-regles.mjs en fait un choix ;
//   « 1 cran de résistance au gel et à la brûlure » : +1 à chaque cible nommée ; « Résistance à la magie du Sang », « Vulnérabilité à la magie de la
//   Nécromancie » (tableau du Mort-Vivant) : +1, −1 ; une cellule sous la colonne « +1 cran de résistance » (tableau du Drakos) : +1 à ce qu'elle nomme ;
//   « Immunisé contre le poison et la maladie », « Totalement immunisé à l'aveuglement », « Immunité au saignement » (Minotaure et Orios « Sang contrôlé »),
//   « Immunité à la paralysie » (Rokh « Isolant ») : immunité (seules les cibles connues comptent : une magie ou une altération d'état ; « la maladie »,
//   « pièges au sol » n'en sont pas) ; « Permet d'obtenir une immunité à l'altération d'état lié à la magie innée » (Tueur « Anticorps ... ») : immunité à
//   l'altération liée à la magie innée du personnage, type `etat_magie_innee` ; « Ne peut pas subir l'état « Fatigue » » (Pugiliste « Infatigable ») :
//   immunité à cet état (décision R505 ; question Q59, « Oui, dans un lot à part (Recommandé) ») ; la phrase négative du même texte qui la précise (« N'immunise
//   pas de la fatigue due à des combats trop longs ») la suit en `reserve`. Le porteur peut être nommé (« Il », « Elle », le nom d'une race) ; « Il » et
//   « Elle » ne le nomment pas après une phrase qui nomme un autre (cible, allié, familier, invocation…). La même lecture pour un don et pour une armure
//   élémentaire (R165, R166 : Vêtement Glace « Tissu du froid », « +1 cran de résistance au Feu et immunité à la brûlure », chaque proposition lue seule).
// « Au choix parmi les autres » sous la colonne « +1 cran de résistance » (tableau du Drakos, ligne du Drakos orange) : un choix (`choix`) parmi les
// résistances des autres lignes de la colonne (décision R124 : « au choix entre les bonus de compétence listés des autres possiblité, pareil pour les
// résistance »), `autres` = ses crans ; lib/fiche-regles.mjs en tire les options, que la fiche fait choisir (personnage_resistance_choix).
// « Augmente de 1 cran la résistance à une magie au choix, à l'exception de l'arcane et de la corruption » (Ocultomancien, « Résilience ») : une magie
// choisie (`magies_au_choix` : ses crans, les magies que la phrase exclut, et `alteration` quand la phrase donne aussi le cran à l'altération d'état de
// cette magie), que la fiche fait choisir comme celle du Drakos orange (décision R137, « Q43: Oui » ; personnage_resistance_choix.magie_id) ;
// lib/fiche-regles.mjs en tire les options. La variante « 1 cran de résistance sur une magie aléatoire (sauf arcane et corruption) et son altération
// d'état » reste lue (`aleatoire`), mais l'Anansi d'Arcane ne l'écrit plus (R339 : « en plus à la magie innée et son altération d'état », lu comme celui
// de Nécromancie et d'Ombre) ; un choix enregistré pour sa source `races/anansi#don:arcane-en-innee` n'a plus de choix à remplir et est ignoré.
// « Réduit de 1 cran une vulnérabilité magique possédée en raison de la magie innée » (Ocultomancien, « Adaptation », décision R505) : +1 cran à UNE magie
// à laquelle la magie innée du personnage est vulnérable, un choix de `magies_au_choix` lui aussi (`vulnerabilites_magie_innee`) ; ses options dépendent de
// la fiche : lib/fiche-moteur.mjs#resistancesDe les lit dans la liste de la magie innée (une seule : comptée d'office ; aucune : rien).
// Pas compté : une autre résistance au choix ou aléatoire (signalée par `choix`), ce qui ne dure qu'un temps ou ne joue que dans une situation (« pendant
// 2 tours », « le temps de la téléportation », « en cas de », « (Rage) » en tête du don ; décision R128) ou vise un autre que le personnage (« la cible »,
// « un allié », « un adversaire », « le lanceur » d'un piège), une immunité partielle (« à 95% », « au Poison 1 ») ou restreinte (« sauf la nuit »), et
// tout texte dont une phrase entière n'est qu'une durée ou une limite d'usage (« Dure 2 tours. », « Peut être utilisé une fois par jour. ») ; et
// toute phrase négative : « N'immunise pas de la fatigue due à des combats trop longs », « Ne donne pas de cran de résistance » n'accordent rien (R505).
// Pur, sans dépendance.

const plier = (texte) => String(texte ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[’`]/g, "'");
const echapper = (texte) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Une phrase qui parle de crans de résistance ou de vulnérabilité du porteur. */
const PARLE_DE_RESISTANCE = /\bcrans?\b.*\b(?:resistance|vulnerabilite|faiblesse)\b|^-?\s*(?:resistance|vulnerabilite|faiblesse) a\b/;
/**
 * Ce qui ne vaut qu'un temps ou dans une situation, ou vise un autre que le porteur : jamais compté (décision R128 : « On ne fait que les calculs
 * automatique pour ce qui se passe tout le temps »).
 */
const PASSAGER_OU_AUTRUI = new RegExp([
  "\\b(?:pendant|durant|le temps|lors|lorsqu\\w*|quand|si|s'ils?|en cas|tant qu\\w*|jusqu\\w*|une fois|prochaine?s?|tours?|combats?|rage|postures?|mode hyper)\\b",
  '\\b(?:cibles?|alliee?s?|adversaires?|ennemis?|lanceurs?|pieges?)\\b',
].join('|'));
/**
 * Un don que son texte tient tout entier à une situation (texte plié) : « (Rage) », « (Posture Focus) » en tête, seul sur sa ligne ou non, « Doit être dans
 * l'eau. » (pas « Doit être choisi lors de l'obtention ») ; rien de ce qu'il écrit ne vaut tout le temps (R128), comme ses acquis (lib/acquis-texte.mjs).
 */
const DON_SOUS_CONDITION = /^\s*\((?:rage|posture [^()]+)\)|(?:^|\n|\.\s)\s*doit etre (?!choisi)/;
/** Ce qui n'est que partiel (« immunise à 95% au contrôle mental ») ou qu'une chance : jamais compté. */
const PARTIEL = /\d+\s*%/;
/** Ce qui restreint une immunité sans dire un moment (« sauf la nuit », « en forme animale », « dans l'eau ») : elle ne vaut pas tout le temps, rien n'est compté. */
const RESTREINTE = /\b(?:sauf|except\w*|hors|hormis|mais|seulement|uniquement|dans|sous|avec|nuit|jour|en(?! (?:plus|permanence)\b))\b/;
/** Une immunité, et ce qui l'accorde (texte plié) : « Immunité », « Totalement immunisé », « Vous êtes immunisé », « Permet d'obtenir une immunité ». */
const UNE_IMMUNITE = "(?:(?:permet d'(?:obtenir|avoir|etre)|donne|confere|obtient|gagne|possede|est|etes|devient|rend) )?(?:une |l')?(?:totalement )?immun(?:ites?|isee?s?)";
const SUJETS = ['cette creature', 'le personnage', 'le porteur', 'vous', 'il', 'elle'];
/** Le début d'une phrase (texte plié), avec ou sans un des sujets qui nomment le porteur : les précédents, ou le nom d'une race (`porteurs`). */
const debut = (porteurs) => `^(?:- ?)?(?:(?:${[...SUJETS, ...porteurs.map((n) => `(?:le |la |l')${echapper(plier(n))}`)].join('|')}) )?`;
/**
 * Une phrase (texte plié) qui n'est qu'une durée ou une limite d'usage : ce qu'écrit le reste du texte ne vaut pas tout le temps (R128). La phrase entière :
 * « Une fois par jour, vous pouvez cracher des flammes. » décrit une autre capacité et n'en est pas une.
 */
const COMBIEN = '(?:\\d+|une?|deux|trois|quatre|cinq)';
const UNITE = '(?:tours?|minutes?|heures?|jours?|semaines?|combats?|repos|parties?|seances?|scenarios?)';
const USAGES = `${COMBIEN}(?: seule)? fois`;
const DUREE_OU_LIMITE = new RegExp(`^-? ?(?:${[
  `(?:(?:cet|l') ?effet )?(?:dure|duree ?:?) (?:${COMBIEN} ${UNITE}(?: \\(\\+\\d+/nm\\))?|jusqu'[^,;:.]*\\b${UNITE})`,
  `(?:peut etre utilisee?|utilisable)(?: en combat| hors combat)? ${USAGES}(?: par ${UNITE})?`,
  `ne (?:fonctionne|marche|peut etre utilisee?) (?:qu'|que )${USAGES}(?: par ${UNITE})?`,
  `${USAGES} par ${UNITE}`,
  `(?:pendant|durant) ${COMBIEN} ${UNITE}`,
].join('|')})\\.?$`);
/** Un autre que le porteur, nommé ou invoqué (texte plié) : un « Il » ou « Elle » qui le suit peut le désigner. */
const UN_AUTRE = /\b(?:cibles?|alliee?s?|adversaires?|ennemis?|familiers?|invoqu\w*|invocations?|montures?|compagnons?|serviteurs?|golems?)\b/;
/** Une phrase (texte plié) qui met à l'abri « il » ou « elle ». */
const IMMUNITE_D_UN_PRONOM = /^(?:- ?)?(?:il|elle) .*(?:\bimmuni|\bsubi[rt] )/;
/**
 * Une immunité du porteur (texte plié ; question Q59, décision R505) : « Immunité au saignement », « Immunisé contre le poison et la maladie », « Totalement
 * immunisé à l'aveuglement », « Permet d'obtenir une immunité à l'altération d'état lié à la magie innée » : [, la suite, où sont nommées les cibles]. La
 * phrase commence par elle : « Les golems sont immunisés », « Ignore l'immunité au feu » n'en donnent pas au porteur.
 */
const immunite = (porteurs) => new RegExp(`${debut(porteurs)}${UNE_IMMUNITE}(?: (?:totale?|permanente?)(?:ment)?| en permanence)? (?:a|aux?|contre)\\b(.*)$`);
/** « Ne peut pas subir l'état « Fatigue » » (Pugiliste « Infatigable », décision R505) : une immunité à l'état nommé ; [, « l'etat … »]. */
const NE_PEUT_PAS_SUBIR = '(?:ne peut (?:pas|plus|jamais) subir|ne subit (?:pas|plus|jamais)) ';
const etatJamaisSubi = (porteurs) => new RegExp(`${debut(porteurs)}${NE_PEUT_PAS_SUBIR}((?:l'|les )(?:alterations? d')?etats?\\b.*)$`);
/**
 * Une phrase négative (texte plié) : une de ses propositions nie une résistance, un cran ou une immunité — « N'immunise pas de la fatigue due à des combats
 * trop longs » (« Infatigable »), « Ne donne pas de cran de résistance » —, elle n'accorde rien (décision R505). Une négation qui parle d'autre chose
 * (« 1 cran de résistance au gel, ne craint plus le froid ») ne retire rien, ni « ne peut pas subir l'état X », qui est une immunité.
 */
const estNegative = (t) => t.replace(new RegExp(NE_PEUT_PAS_SUBIR, 'g'), '').split(/[,;:()]|\bmais\b/)
  .some((p) => /\bn(?:e |')|\b(?:pas|jamais|aucune?|ni)\b/.test(p) && /\bimmuni|\bresist|\bvulnerab|\bfaiblesse|\bcrans?\b/.test(p));
/**
 * Où une phrase qui parle d'immunité passe à un autre gain (texte plié) : « +1 cran de résistance au Feu et immunité à la brûlure » (Vêtement Glace, R166),
 * « +2 AP, immunité au gel », « Immunité au gel et 1 cran de résistance au feu » ; [, « , », « ; », « et » ou « ainsi que »].
 */
const GAIN_SUIVANT = new RegExp(" ?(,|;|\\bet\\b|\\bainsi qu(?:e\\b|')) ?(?=(?:(?:est|etes|donne|confere) )?(?:une |l'|totalement )?immuni"
  + `|${NE_PEUT_PAS_SUBIR}|(?:(?:augmente|donne|confere|gagne) (?:de |d')?)?(?:[+-]?\\d+|un) crans?\\b)`);
/**
 * Les gains d'une phrase (texte plié), à lire un par un quand elle parle d'immunité (entière sinon). Rien de ce qui suit une circonstance : « En armure
 * lourde, 1 cran de résistance au gel et immunité à la brûlure », ni, après une virgule, ce que ne précède aucun gain (« Transformé, immunisé au poison »).
 */
const gainsDe = (t) => {
  if (!/\bimmuni|\bsubi[rt] /.test(t)) return [t];
  const [premier, ...suite] = t.split(GAIN_SUIVANT);
  const gains = [premier];
  for (let i = 0; i < suite.length; i += 2) {
    const avant = gains.at(-1);
    if (RESTREINTE.test(avant) || (/[,;]/.test(suite[i]) && !/^(?:- ?)?(?:(?:donne|confere|gagne|possede) )?\+?\d|\bcrans?\b|\bimmuni|\bsubi[rt]\b/.test(avant))) break;
    gains.push(suite[i + 1]);
  }
  return gains;
};
/** Une résistance que le joueur choisit (ou que le hasard donne) : pas comptée, signalée. */
const AU_CHOIX = /\bau choix\b|\baleatoire\b|\bune (?:magie|vulnerabilite|alteration|resistance)\b/;
/**
 * Un cran à une magie choisie ou tirée (décision R137, révisée par R346 (3) : plus d'exception écrite pour « Résilience », « Augmente de 1 cran la
 * résistance à une magie au choix. » : aucune magie n'est alors exclue), sauf celles que la phrase nomme quand elle en écrit (« a l'exception de… »,
 * « (sauf arcane et corruption) » : toujours lues) : « augmente de 1 cran la resistance a une magie au choix », « - 1 cran de resistance sur une magie
 * aleatoire (sauf arcane et corruption) et son alteration d'etat » (textes pliés) ; [, crans, « au choix » | « aleatoire », la suite].
 */
const MAGIE_AU_CHOIX = /^-?\s*(?:augmente de )?(\d+) crans? (?:de |la )resistance (?:a|sur) une magie (au choix|aleatoire)\b(.*)$/;
/**
 * « Choisissez 2 magies auxquelles vous allez être résistant. » (texte plié ; Omnittant « Choix », décision R512) : autant de magies au choix, toutes
 * différentes, un cran chacune, parmi les magies qu'on subit ; [, le nombre].
 */
const MAGIES_AU_CHOIX_DIFFERENTES = /^choisissez (\d+) magies auxquelles vous allez etre resistant\.?$/;
/**
 * « Réduit de 1 cran une vulnérabilité magique possédée en raison de la magie innée » (texte plié ; Ocultomancien « Adaptation », décision R505) : un cran à
 * une des magies auxquelles la magie innée est vulnérable ; [, les crans, absents de « d'un cran »].
 */
const VULNERABILITE_DE_LA_MAGIE_INNEE = /^-?\s*(?:reduit|diminue|baisse) (?:d'un|de (\d+)) crans? une (?:vulnerabilite|faiblesse) magique (?:possedee )?(?:en raison de|due a) la magie innee\.?$/;
/** « Annule les faiblesses aux altérations d'état liées à la magie innée » (texte plié ; décision R163) : les crans négatifs de ces altérations retirés. */
const ANNULE_LES_FAIBLESSES = /\bannule\w* (?:les |toutes les )?(?:faiblesses|vulnerabilites) aux alterations d'etat liee?s? a la magie innee\b/;
/** Remarque « Dans le cas du potentiel illimité, lancer un D14 pour déterminer une résistance magique aléatoire » (pliée ; décision R163) : [, la magie, le dé]. */
const SI_MAGIE_INNEE = /\bdans le cas d[eu] (?:la )?(.+?),\s*lancer un (d\d+) pour determiner une resistance magique aleatoire\b/;

/**
 * Lecteur des résistances écrites dans un texte, pour un jeu de cibles connues.
 * @param {{ type: 'magie' | 'etat', id: string, nom: string }[]} cibles  magies et altérations d'état, sous chacune de leurs écritures
 *   (le nom, et les écritures que les importeurs ont rapprochées : « Pétrification » pour l'altération « Pétrifié » ; l'état s'écrit « Gel », décision R205)
 * @param {string[]} [porteurs]  les noms des races, qu'une immunité peut nommer pour sujet
 */
export function lecteurDeResistances(cibles, porteurs = []) {
  const IMMUNITE = immunite(porteurs);
  const ETAT_JAMAIS_SUBI = etatJamaisSubi(porteurs);
  const entrees = cibles
    .map((c) => ({ type: c.type, id: c.id, nom: plier(c.nom), motif: new RegExp(`(?:^|[^a-z0-9])${echapper(plier(c.nom))}s?(?![a-z0-9])`) }))
    .filter((c, i, toutes) => toutes.findIndex((d) => d.motif.source === c.motif.source) === i);

  /** Cibles nommées dans un bout de texte, dans l'ordre du texte, sans doublon. */
  const nommees = (bout) => {
    const t = plier(bout);
    const trouvees = [];
    for (const c of entrees) {
      const m = c.motif.exec(t);
      if (m && !trouvees.some((d) => d.type === c.type && d.id === c.id)) trouvees.push({ type: c.type, id: c.id, position: m.index });
    }
    return trouvees.sort((a, b) => a.position - b.position).map(({ type, id }) => ({ type, id }));
  };

  /**
   * La cible que nomme un élément d'une énumération (texte plié), et rien d'autre : « aux poisons », « l'altération d'état couardise », « la magie du sang »,
   * « l'altération d'état liée à la magie innée » (celle du personnage, sans id) ; null sinon.
   */
  const cibleSeule = (element) => {
    const nom = element.replace(/^(?:(?:a|aux?|contre|les?|la|toute?s?|tous) |l')+/, '');
    if (/^alteration d'etat liee? a la magie innee$/.test(nom)) return { type: 'etat_magie_innee', id: null };
    const [, nature, seul] = /^(?:((?:alterations? d')?etat|magie)s? (?:de la |du |de l'|de |d')?)?(.*)$/.exec(nom);
    const type = nature && (nature === 'magie' ? 'magie' : 'etat');
    const c = entrees.find((e) => (e.nom === seul || `${e.nom}s` === seul) && (!type || e.type === type));
    return c ? { type: c.type, id: c.id } : null;
  };
  /**
   * Les cibles d'une immunité, d'après la suite de sa phrase (« aux poisons et à toutes les huiles ») : chaque élément est une cible connue, ou une autre que
   * la fiche ne connaît pas (« la maladie », « +2 AP »). Un élément qui accompagne une cible connue d'autre chose (« au Poison 1 », « au gel ou au poison »,
   * « au saignement des armes ») ou, après une virgule, n'en est pas une (« partielle », « sans armure ») restreint l'immunité : rien n'est compté.
   */
  const immunisees = (suite) => {
    const elements = suite.replace(/[«»"“”*:]|\.$/g, ' ').replace(/ +/g, ' ').trim().split(/ ?(,|;|\bet\b|\bni\b|\bainsi qu(?:e\b|')) ?/);
    const trouvees = [];
    for (let i = 0; i < elements.length; i += 2) {
      const cible = cibleSeule(elements[i]);
      if (cible) trouvees.push({ ...cible, immunite: true });
      else if (nommees(elements[i]).length || (/^[,;]$/.test(elements[i - 1]) && !/^(?:(?:a|aux?|contre|les?|la) |l'|[+-]?\d|$)/.test(elements[i]))) return [];
    }
    return trouvees;
  };

  /** Un gain d'une phrase (texte plié) : ce qu'il donne au porteur. */
  const gain = (t, lecture) => {
    if (PARTIEL.test(t)) return;
    // « Annule les faiblesses aux altérations d'état liées à la magie innée » (« ... plus fort ! », décision R163) : les crans négatifs retirés
    if (ANNULE_LES_FAIBLESSES.test(t)) {
      lecture.effets.push({ type: 'faiblesses_etats_magie_innee', id: null, annule: true });
      return;
    }
    // ce qui parle d'immunité en donne une au porteur, la laisse au choix (signalée) ou ne donne rien ; jamais un cran (décision R505)
    const accordee = IMMUNITE.exec(t) ?? ETAT_JAMAIS_SUBI.exec(t);
    if (accordee || /\bimmuni/.test(t)) {
      if (!accordee || RESTREINTE.test(t)) return;
      if (AU_CHOIX.test(accordee[1])) lecture.choix = true;
      else lecture.effets.push(...immunisees(accordee[1]));
      return;
    }
    // « deux magies auxquelles vous allez être résistant » (décision R512) : la phrase n'écrit ni « cran » ni « résistance »
    const differentes = MAGIES_AU_CHOIX_DIFFERENTES.exec(t);
    if (differentes) {
      for (let i = 0; i < Number(differentes[1]); i += 1) {
        (lecture.magies_au_choix ??= []).push({ crans: 1, sauf: [], alteration: false, aleatoire: false, differentes: true });
      }
      return;
    }
    if (!PARLE_DE_RESISTANCE.test(t)) return;
    // une magie au choix ou tirée, sauf celles que la phrase exclut quand elle en écrit (« à l'exception de… », « (sauf …) » ; aucune : `sauf: []`, R346 (3)) :
    // un choix de la fiche (décision R137)
    const magie = MAGIE_AU_CHOIX.exec(t);
    if (magie) {
      const [, crans, mode, suite] = magie;
      const sauf = /(?:\bsauf\b|a l'exception d)([^)]*)/.exec(suite);
      (lecture.magies_au_choix ??= []).push({
        crans: Number(crans), sauf: sauf ? nommees(sauf[1]).filter((c) => c.type === 'magie').map((c) => c.id) : [],
        alteration: /\bet son alteration d'etat\b/.test(suite), aleatoire: mode === 'aleatoire',
      });
      return;
    }
    // « une vulnérabilité magique possédée en raison de la magie innée », un cran de moins (décision R505) : un choix de la fiche elle aussi, parmi les
    // magies auxquelles la magie innée du personnage est vulnérable
    const vulnerabilite = VULNERABILITE_DE_LA_MAGIE_INNEE.exec(t);
    if (vulnerabilite) {
      (lecture.magies_au_choix ??= []).push({ crans: Number(vulnerabilite[1] ?? 1), sauf: [], alteration: false, aleatoire: false, vulnerabilites_magie_innee: true });
      return;
    }
    if (AU_CHOIX.test(t)) {
      lecture.choix = true;
      return;
    }
    const nombre = /(\d+)\s+crans?\b/.exec(t);
    const sens = /vulnerabilite|faiblesse/.test(t) && !/resistance/.test(t) ? -1 : 1;
    const inverse = /\b(?:diminue|reduit|baisse|retire)\b/.test(t) ? -1 : 1;
    const crans = (nombre ? Number(nombre[1]) : 1) * sens * inverse;
    if (/magie innee/.test(t)) {
      // « aux altérations d'état lié(es) à la magie innée » (pluriel, « Punis-moi ... ») : chaque altération à laquelle la magie innée résiste (R163)
      if (/\baux alterations d'etat liee?s? a la magie innee/.test(t) && !/a la magie innee et/.test(t)) {
        lecture.effets.push({ type: 'etats_resistes_magie_innee', id: null, crans });
        return;
      }
      const alterationSeule = /alterations? d'etat liee?s? a la magie innee/.test(t) && !/a la magie innee et/.test(t);
      if (!alterationSeule) lecture.effets.push({ type: 'magie_innee', id: null, crans });
      if (alterationSeule || /magie innee et (?:a )?son alteration d'etat/.test(t)) lecture.effets.push({ type: 'etat_magie_innee', id: null, crans });
      return;
    }
    const apres = /(?:resistance|vulnerabilite|faiblesse)\b(.*)$/.exec(t);
    for (const c of nommees(apres ? apres[1] : t)) lecture.effets.push({ ...c, crans });
  };
  /** Une phrase : ce qu'elle donne au porteur, rien quand elle ne vaut qu'un temps, vise un autre ou nie. */
  const phrase = (texte, lecture) => {
    const t = plier(texte).replace(/\s+/g, ' ').trim();
    if (!PASSAGER_OU_AUTRUI.test(t) && !estNegative(t)) for (const g of gainsDe(t)) gain(g, lecture);
  };

  /**
   * Ce que donne un texte : `effets` comptés ({ type: 'magie' | 'etat', id, crans } ou { …, immunite: true } ; `magie_innee` et `etat_magie_innee`,
   * sans id, désignent la magie innée du personnage et l'altération qui lui est liée ; `etats_resistes_magie_innee` (avec ses crans), sans id, chaque
   * altération de la liste de résistances de la magie innée ; `faiblesses_etats_magie_innee` ({ annule: true }, sans crans), les altérations de sa
   * liste de faiblesses, dont les crans négatifs sont retirés : décision R163), et `choix` quand une résistance est laissée au choix ; `autres`
   * (une cellule « Au choix parmi les autres », décision R124) : les crans de ce choix, à prendre parmi les autres lignes de la colonne ;
   * `magies_au_choix` (une magie au choix ou aléatoire, décision R137) : [{ crans, sauf (ids des magies exclues), alteration, aleatoire,
   * vulnerabilites_magie_innee? (vrai : parmi celles auxquelles la magie innée est vulnérable, décision R505) }], absent sinon.
   * `colonne` : en-tête de la colonne d'une cellule de tableau de dons ; sous « +1 cran de résistance », la cellule nomme la cible (ou un choix),
   * sous un autre en-tête elle se lit comme un texte. `remarque` : la remarque du don (capacite.remarque) ; « Dans le cas du <magie>, lancer un D14
   * pour déterminer une résistance magique aléatoire » donne `si_magie_innee` (l'id de cette magie, une seule nommée) et `de` (« D14 ») : décision R163.
   */
  return (texte, { colonne, remarque } = {}) => {
    const lecture = { effets: [], choix: false };
    const si = SI_MAGIE_INNEE.exec(plier(remarque));
    const magie = si ? nommees(si[1]).filter((c) => c.type === 'magie') : [];
    if (magie.length === 1) Object.assign(lecture, { si_magie_innee: magie[0].id, de: si[2].toUpperCase() });
    const entete = colonne === undefined ? null : /([+\-−]?)\s*(\d+)\s+crans? de (resistance|vulnerabilite|faiblesse)/.exec(plier(colonne));
    if (entete) {
      const crans = Number(entete[2]) * (entete[1] && entete[1] !== '+' ? -1 : 1) * (entete[3] === 'resistance' ? 1 : -1);
      if (/^au choix parmi les autres\.?$/.test(plier(texte).trim())) Object.assign(lecture, { choix: true, autres: crans });
      else if (AU_CHOIX.test(plier(texte)) || /\bchoix\b/.test(plier(texte))) lecture.choix = true;
      else for (const c of nommees(texte)) lecture.effets.push({ ...c, crans });
      return lecture;
    }
    const phrases = String(texte ?? '').split(/\n|(?<=[a-zà-ÿ)"»])\.\s+/i);
    if (DON_SOUS_CONDITION.test(plier(texte)) || phrases.some((p) => DUREE_OU_LIMITE.test(plier(p).trim()))) return lecture;
    let autreNomme = false;
    for (const p of phrases) {
      const t = plier(p).trim();
      if (!(autreNomme && IMMUNITE_D_UN_PRONOM.test(t))) phrase(p, lecture);
      autreNomme ||= UN_AUTRE.test(t);
    }
    // la phrase négative qui précise une immunité (« N'immunise pas de la fatigue due à des combats trop longs ») la suit, en réserve
    for (const p of phrases) {
      const t = plier(p);
      if (!estNegative(t) || !/\bimmuni/.test(t)) continue;
      for (const { type, id } of nommees(p)) {
        for (const e of lecture.effets) if (e.immunite && e.type === type && e.id === id) e.reserve = p.trim();
      }
    }
    return lecture;
  };
}
