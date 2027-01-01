// Bonus de dégâts écrits dans le texte d'un don de classe passif, pour la pastille des dégâts d'une arme dans la fiche (demande du propriétaire : « rajouter
// les bonus dus aux améliorations et potentiels passifs de classes »). Seul ce qu'un texte dit sans ambiguïté est compté : une valeur (« +8 dégâts », « augmente
// les dégâts de 3 », « 3+x dégâts […] x = +2 dégâts/6 niveaux de lanceur ») ET les armes qu'elle vise (« avec les arcs », « Les épées et dagues », « toutes les
// armes de corps à corps », « Les armes font », « dégâts de frappe »…). Le reste n'est jamais compté : un bonus lié à une situation (« si », « contre », « en
// forêt », « (Rage) », « par case »…), au choix, aux deux armes ou au bouclier, ou dont le texte ne dit pas quelles armes il vise, est rendu avec sa raison
// pour que la fiche le signale ; un bonus des sorts ou d'une magie (sans arme citée) n'est pas un bonus d'arme et n'est pas rendu.
// Une seule exception à « chaque » (une situation) : « Pour chaque cran de solidité perdu, l'arme en question fera +4 Dégâts. » (Vieille Branche du
// Mage Vert, décision R107), lu tel qu'écrit et seulement ainsi (`PAR_CRAN_PERDU`) : un bonus par cran perdu de chaque arme portée (`parCranPerdu`),
// que lib/fiche-moteur.mjs#degatsDArme multiplie par les crans perdus de l'arme.
// Une phrase ne nomme aucune arme et les vise pourtant toutes, avec les sorts : « Augmente tous les dégâts de +5 […] » (« Force solaire », une entrée du Mage
// Bleu ; décision R505 : `tousLesDegatsEcrits`), lue en entier et seulement ainsi.
// Deux phrases sur les armes qui ne sont pas un bonus se lisent aussi ici (décision R505) : le dé qu'un don donne à une famille (« les bombes passent sur le
// D12 », deDesArmesEcrit) et l'arme qu'il laisse utiliser en Symbiose (armeEnSymbioseEcrite).
// Sans dépendance : lu au build par lib/fiche-regles.mjs, testé sur toute la base (test/degats-texte.test.mjs, test/fiche-dons-sorts-et-armes.test.mjs,
// test/fiche-entrees-du-mage-bleu.test.mjs).

/** Un mot entier (les lettres accentuées comptent comme des lettres : `\\b` ne les connaît pas). */
const mot = (source) => new RegExp(`(?<!\\p{L})(?:${source})(?!\\p{L})`, 'u');
/** Familles d'armes (arme_famille.id) et les mots qui les nomment dans un texte. */
const FAMILLES = [
  ['arc', mot('arcs?')],
  ['arbalete', mot('arbal[eè]tes?')],
  ['epees', mot('[ée]p[ée]es?')],
  ['dagues', mot('dagues?')],
  ['hache', mot('haches?')],
  ['lance-arme-dhast', mot("armes? d'hast|lances?")],
  ['arme-de-jet', mot('armes? de jet')],
  ['pugilat', mot('pugilats?')],
  ['bombes', mot('bombes?')],
  ['masse-marteau', mot('masses?|marteaux?')],
  ['baton-de-combat', mot('b[âa]tons? de combat')],
];
const TYPES_DE_DEGATS = [['frappe', /d[ée]g[âa]ts? de frappe/], ['estoc', /d[ée]g[âa]ts? d['’]estoc/], ['taille', /d[ée]g[âa]ts? de taille/]];
const MAGIE = /\bsorts?\b|magi|alt[ée]ration|\bsoins?\b|d[ée]g[âa]ts? d['’]?(?:e |de |du |de la )?(?:arcane|n[ée]cromancie|ombre|feu|glace|eau|terre|vent|foudre|lumi[èe]re|vide|sang|corruption|temps|espace|souffrance)/;
const SITUATION = new RegExp([
  '\\bsi\\b', '\\bcontre\\b', '\\bquand\\b', 'lorsqu', '\\ben cas\\b', '\\bpendant\\b', '\\bcibl', '\\bchaque\\b', '\\bpar (?:case|alli[ée]|alt[ée]ration|tour)\\b',
  '\\(rage\\)', '\\(posture', '\\bposture\\b', 'en for[êe]t', "dans l['’]eau", 'sous la pluie', '\\bla nuit\\b', 'restreint', 'maladie', 'discr[èe]tes?',
  '\\bm[ée]t[ée]o', '\\bmonture\\b', '\\bdoit\\b', '\\bsacrifi', 'situation o[ùu]',
].join('|'));
const AU_CHOIX = /\bchoisi|\bau choix\b|\ben particulier\b/;
const SIGNE = /\+\s?(\d+)\s*(?:de |aux? |d['’]|en )?(?:d[ée]g[âa]ts?|bonus aux d[ée]g[âa]ts?)/;
const BONUS_DE = /bonus de \+?(\d+)\s*(?:aux? |de )?d[ée]g[âa]ts?/;
const AUGMENTE = /d[ée]g[âa]ts?[^.,/;]*?(?:augmentent?|font|de)\s+(?:de\s+)?\+?(\d+)\b(?!\s*%)/;
const AUGMENTE_LES = /augmente(?:nt)?\s+(?:les |ses )?d[ée]g[âa]ts?\s+(?:de\s+)?\+?(\d+)\b(?!\s*%)/;
const FORMULE_X = /(?:(\d+)\s*\+\s*)?x\s+(?:de\s+)?d[ée]g[âa]ts?/;
const PAS_X = /x\s*=\s*\+?\s*(\d+)\s*d[ée]g[âa]ts?\s*\/\s*(\d+)\s*niveaux?/;
/** Décision R107 (Vieille Branche) : tout le texte du don, tel qu'écrit (normalisé), et rien d'autre ; « l'arme en question » = chaque arme portée. */
const PAR_CRAN_PERDU = /^pour chaque cran de solidit[ée] perdu, l'arme en question fera \+\s?(\d+) d[ée]g[âa]ts\.?$/;

/**
 * Décision R167 : « Ses dégâts de magie comptent comme des dégâts de cette magie » ; le don « Tissière » (Anansi : « Les dégâts d'Arcane, Nécromancie
 * et Ombre augmentent de +10. ») vaut pour une arme élémentaire d'Arcane, de Nécromancie ou d'Ombre, et les onze autres dons écrits ainsi aussi
 * (réponse du propriétaire : « Oui, tous »). Le texte entier, tel qu'écrit (normalisé), « Les dégâts de X, Y et Z augmentent (de) +N », lu en
 * { valeur, portee: { types: [magies] } } : les types de dégâts de magie (l'identifiant de la magie) d'une arme élémentaire
 * (lib/fiche-moteur.mjs#armeDeLaLigne, `types_degats`) ; aucune liste de noms. Une autre écriture n'est pas lue : « augmentent de 5 quand ils sont faits
 * dans l'eau » (Médusain « Fil conducteur », une situation : R128) reste non compté. « Temps » écrit seul désigne l'Espace/Temps (réponse du
 * propriétaire : « Oui, ça sera pareil pour tous les autres dons de ce style »). La même lecture (degatsDeMagieEcrits) donne le bonus aux dégâts des sorts de
 * ces magies (décision R505 ; R102 : « le calcul des dégâts de chaque sort […] à jour avec différents passifs de classe ») : lib/fiche-regles.mjs#degatsEcrits.
 */
const DEGATS_DE_MAGIE = /^les d[ée]g[âa]ts (?:d'|de |du |de la |de l')(.+?) augmentent (?:de )?\+\s?(\d+)\.?$/;
/** Les magies et les mots qui les nomment (identifiants de la table magie, comme lib/sort-bonus-texte.mjs, que ce module sans dépendance n'importe pas). */
const MAGIES = [
  ['magies/magie-de-larcane', /arcane/], ['magies/magie-de-la-corruption', /corruption/], ['magies/magie-de-lespace-temps', /espace\s*\/\s*temps|espace-temps|\btemps\b/],
  ['magies/magie-du-vide', /\bvide\b/], ['magies/magie-de-la-necromancie', /n[ée]cromancie/], ['magies/magie-du-sang', /\bsang\b/],
  ['magies/magie-du-feu', /\bfeu\b/], ['magies/magie-de-leau', /\beau\b/], ['magies/magie-de-la-glace', /\bglace\b/],
  ['magies/magie-de-la-terre', /\bterre\b/], ['magies/magie-du-vent', /\bvent\b/], ['magies/magie-de-la-foudre', /\bfoudre\b/],
  ['magies/magie-de-la-lumiere', /lumi[èe]re/], ['magies/magie-de-lombre', /\bombre\b/],
];

/**
 * Décision R505 (« Force solaire », une entrée du tableau du Mage Bleu : « Augmente tous les dégâts de +5 (+7 en grand soleil) mais prend 10% de la santé max
 * en dégâts à chaque fin de tour. ») : tout le texte, tel qu'écrit (normalisé). Seule compte la valeur qui joue tout le temps ; une autre valeur, entre
 * parenthèses avec sa situation, et la contrepartie (« mais prend … ») restent dans le texte (R128). Tout autre mot (« (Rage) » en tête, « en forêt », « si … »,
 * un pourcentage) : le texte n'est pas lu.
 */
const TOUS_LES_DEGATS = /^augmente tous les d[ée]g[âa]ts de \+?\s?(\d+)(?: \(\+\s?\d+ [^()]+\))?(?: mais prend \d+ ?% de la sant[ée] max en d[ée]g[âa]ts(?: [àa] chaque (?:fin|d[ée]but) de (?:son )?tour)?)?\.?$/;

/**
 * Décision R505 (« Artilleur » du Grenadier : « […] les bombes passent sur le D12 mais n'infligent plus les dégâts de zone. ») : ce qui nomme les armes et les
 * faces de leur nouveau dé. La perte des dégâts de zone, que la fiche ne chiffre pas, reste dans le texte.
 */
// au début d'une phrase, ou d'une proposition ouverte par un bonus chiffré (« +2 points de maîtrise Bombes, les bombes passent… ») ; après le dé, la fin de
// la proposition ou « mais n'… »
const DE_DES_ARMES = /(?:^|[.;] ?|\+\d[^.;]*?, )les ((?:(?!\bmais\b)[^,.;:])+?) passent sur le d(\d+)(?=$| ?[.;]| mais n['’])/;
/** Ce qui, en plus d'une situation, fait du dé celui d'un moment : il n'est pas compté. */
const DE_D_UN_MOMENT = /\ben rage\b|\bprochaine?s?\b|\bune fois\b|\bpremier tour\b|\bapr[èe]s\b/;
/** Décision R505 (« Matérialiste » de la Martiale) : tout le texte du don, tel qu'écrit (normalisé), et rien d'autre. */
const ARME_EN_SYMBIOSE = /^\(posture symbiose\) permet d'utiliser son arme dans cette posture et l'arme inflige les d[ée]g[âa]ts de la magie en symbiose\.?$/;

/** Ce qui relie les magies d'une liste : « Sang, d'Eau et Terre ». « Ou » n'en est pas (un bonus au choix). */
const LIAISONS = /^(?:[\s,]|\bet\b|\b(?:de|du|la)\b|\b[dl]')*$/;

/**
 * « Les dégâts de X, Y et Z augmentent de +N » (le texte entier) : { valeur, magies } ; null pour une autre écriture, et quand la liste nomme autre chose
 * que des magies (« les dégâts de l'arme de Feu » ne sont pas ceux des sorts de Feu, décision R505).
 */
export function degatsDeMagieEcrits(texte) {
  const m = DEGATS_DE_MAGIE.exec(normaliser(texte).trim());
  if (!m) return null;
  const nommees = MAGIES.filter(([, re]) => re.test(m[1]));
  const reste = nommees.reduce((t, [, re]) => t.replace(re, ' '), m[1]);
  return nommees.length && LIAISONS.test(reste) ? { valeur: Number(m[2]), magies: nommees.map(([id]) => id) } : null;
}

/**
 * « Augmente tous les dégâts de +N » (le texte entier, décision R505) : N, qui vaut pour toutes les armes et pour les dégâts de tous les sorts, jamais pour un
 * soin ; null pour une autre écriture (« Rage audacieuse » de la Martiale, « (Rage) Augmente tous les dégâts de +5. », reste une situation : R128).
 */
export function tousLesDegatsEcrits(texte) {
  const m = TOUS_LES_DEGATS.exec(normaliser(texte).trim());
  return m ? Number(m[1]) : null;
}

const normaliser = (texte) => String(texte ?? '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ');
/** Le texte sans ce qui est entre guillemets (« Arc » : le nom d'une compétence, pas une arme visée) ni les maîtrises citées (« +1 maîtrise Dague »). */
const sansCitations = (texte) => texte.replace(/«[^»]*»|"[^"]*"/g, ' ').replace(/ma[îi]trises? (?:d['’]arme )?[a-zà-ÿ]+/g, ' ');

/** Les armes que vise un morceau de texte : { toutes } | { cac } | { familles, mains? } | { types } ; null s'il n'en dit rien. */
function porteeDe(morceau) {
  const m = sansCitations(morceau);
  if (/toutes les armes de corps [àa] corps/.test(m)) return { cac: true };
  const familles = FAMILLES.filter(([, re]) => re.test(m)).map(([id]) => id);
  if (familles.length) return { familles, ...(/[àa] une main/.test(m) ? { mains: 'une' } : {}) };
  const types = TYPES_DE_DEGATS.filter(([, re]) => re.test(m)).map(([id]) => id);
  if (types.length) return { types };
  if (/\bles armes font\b|\btoutes les armes\b|\bles attaques infligent\b/.test(m)) return { toutes: true };
  return null;
}

/** La valeur écrite : { valeur } ou, pour « 3+x dégâts […] x = +2 dégâts/6 niveaux », { base, pas, niveaux } (base + pas × ⌊niveau de classe ÷ niveaux⌋). */
function valeurDe(texte) {
  const pas = PAS_X.exec(texte);
  const x = FORMULE_X.exec(texte);
  if (pas && x) return { base: x[1] ? Number(x[1]) : 0, pas: Number(pas[1]), niveaux: Number(pas[2]) };
  for (const re of [SIGNE, BONUS_DE, AUGMENTE_LES, AUGMENTE]) {
    const m = re.exec(texte);
    if (m) return { valeur: Number(m[1]) };
  }
  return null;
}

/**
 * Le bonus de dégâts d'arme qu'écrit le texte d'un don passif, ou null s'il n'en écrit pas (ni « dégâts » ni valeur, ou un bonus des sorts ou d'une magie
 * sans arme citée). { valeur | base, pas, niveaux, portee } quand il se compte ; { valeur | base, pas, niveaux, raison } sinon, `raison` ∈ 'situation',
 * 'au_choix', 'deux_armes', 'bouclier', 'portee' (les armes visées ne sont pas écrites). « Pour chaque cran de solidité perdu, l'arme en question fera +4
 * Dégâts. » (décision R107) : { valeur: 4, portee: { toutes: true }, parCranPerdu: true }, la valeur d'un cran perdu. « Les dégâts de X, Y et Z
 * augmentent de +N » (décision R167 : Tissière et les dons de son écriture) : { valeur, portee: { types: [magies] } } (degatsDeMagieEcrits). « Augmente
 * tous les dégâts de +N » (décision R505) : { valeur, portee: { toutes: true } } (tousLesDegatsEcrits).
 */
export function bonusDeDegatsEcrit(texte) {
  const t = normaliser(texte);
  if (!/d[ée]g[âa]t/.test(t)) return null;
  // décision R167 : les dégâts de magie d'une arme élémentaire (« Les dégâts de X, Y et Z augmentent de +N » : degatsDeMagieEcrits)
  const magie = degatsDeMagieEcrits(texte);
  if (magie) return { valeur: magie.valeur, portee: { types: magie.magies } };
  // décision R107, avant les situations (« chaque ») : cette écriture seule, le texte entier
  const parCran = PAR_CRAN_PERDU.exec(t.trim());
  if (parCran) return { valeur: Number(parCran[1]), portee: { toutes: true }, parCranPerdu: true };
  // décision R505, avant les situations aussi (« à chaque fin de tour » n'est que la contrepartie) : tous les dégâts, donc toutes les armes
  const tous = tousLesDegatsEcrits(texte);
  if (tous !== null) return { valeur: tous, portee: { toutes: true } };
  // le morceau qui porte le bonus : la phrase (ou la ligne) où il est écrit ; une formule « x = … » se lit sur tout le texte
  const valeur = valeurDe(t);
  if (!valeur) return null;
  const morceaux = t.split(/(?<=[.;])\s|\s\/\s|\n/).filter((m) => /d[ée]g[âa]t/.test(m));
  const morceau = morceaux.find((m) => ('pas' in valeur ? FORMULE_X.test(m) : valeurDe(m))) ?? t;
  const portee = porteeDe(morceau);
  if (!portee && MAGIE.test(t)) return null;
  // « prendre », « subis », « reçus » : la contrepartie (des dégâts pris), pas le bonus — elle ne change pas sa lecture ; une situation se cherche dans tout
  // le texte (« +8 dégâts, […]. Doit être dans l'eau. »)
  const sansContrepartie = morceau.replace(/(?:prendre|subis|re[çc]us?)[^.]*$/, '');
  if (AU_CHOIX.test(t)) return { ...valeur, raison: 'au_choix' };
  if (SITUATION.test(t.replace(/(?:prendre|subis|re[çc]us?)[^.]*/g, ''))) return { ...valeur, raison: 'situation' };
  if (/deux armes/.test(sansContrepartie)) return { ...valeur, raison: 'deux_armes' };
  if (/bouclier/.test(sansContrepartie)) return { ...valeur, raison: 'bouclier' };
  if (!portee) return { ...valeur, raison: 'portee' };
  return { ...valeur, portee };
}

/**
 * Le dé qu'un don passif donne aux armes des familles qu'il nomme (décision R505) : « les bombes passent sur le D12 » → { de: 'D12', familles: ['bombes'] }.
 * null sans cette écriture, sans famille nommée (« les armes passent sur le D12 ») ou quand le texte dit une situation (R128).
 */
export function deDesArmesEcrit(texte) {
  const t = normaliser(texte);
  const m = DE_DES_ARMES.exec(t);
  if (!m || SITUATION.test(t) || DE_D_UN_MOMENT.test(t)) return null;
  const familles = FAMILLES.filter(([, re]) => re.test(m[1])).map(([id]) => id);
  return familles.length ? { de: `D${m[2]}`, familles } : null;
}

/**
 * Vrai si le don laisse utiliser son arme en Symbiose (décision R505, exception à R112) : « (Posture Symbiose) Permet d'utiliser son arme dans cette posture et
 * l'arme inflige les dégâts de la magie en symbiose. » Une autre phrase de la Symbiose n'y suffit pas : « Meilleure attaque ... » (R168) « ne rend pas à lui
 * seul une arme utilisable ».
 */
export const armeEnSymbioseEcrite = (texte) => ARME_EN_SYMBIOSE.test(normaliser(texte).trim());

/**
 * Les dons de classe dont le texte se lit comme un bonus de dégâts d'arme et dont la fiche ne compte ni ne mentionne rien : liste d'exclusion par identifiant
 * (figé), jamais par le nom ; ils restent un passif écrit, sans chiffre de ce lecteur :
 *   - « Bouragé » du Boxeur : son bonus (« +2 par poids du bouclier », aux dégâts de pugilat dès qu'un bouclier est porté) est lu par `lib/bouclier-texte.mjs`
 *     (décisions R255 (2), R267 (3)), pas par ce lecteur, qui le rendrait « avec un bouclier » (raison `bouclier`) ;
 *   - « Armure vivante » du Boxeur (« Réduit les dégâts de 3 » : une réduction des dégâts subis, pas un bonus de dégâts ; le lecteur n'apprend pas à lire « subit »).
 * `lib/fiche-regles.mjs` n'exporte aucun `degats` pour ces dons.
 */
export const DONS_SANS_DEGATS = Object.freeze(['capacites/boxeur-bourage', 'capacites/boxeur-armure-vivante']);

/** Libellé d'une raison de non-comptage, pour l'infobulle de la fiche. */
export const RAISONS = Object.freeze({
  situation: 'selon la situation',
  au_choix: 'au choix',
  deux_armes: 'avec deux armes',
  bouclier: 'avec un bouclier',
  portee: 'armes visées non écrites',
  // les dégâts écrits d'une arme légendaire que la fiche ne sait pas lire (R524) : le texte est rendu tel quel
  non_lu: 'écriture non lue : à compter à la main',
  arme_en_symbiose: 'arme en Symbiose : elle inflige les dégâts de la magie de la Symbiose',
});

/** La valeur d'un bonus lu pour un niveau de classe (une formule « base + pas / N niveaux » s'y calcule). */
export const valeurAuNiveau = (b, niveauDeClasse) => ('valeur' in b ? b.valeur : b.base + b.pas * Math.floor(niveauDeClasse / b.niveaux));
