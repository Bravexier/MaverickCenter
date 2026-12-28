// Ce que les textes écrivent de l'armure portée, et l'échelle de ses résistances (décisions R506, R510, R515, R518). Chaque écriture se lit sur la phrase entière,
// normalisée, jamais par le nom d'un don ni d'une armure : une autre écriture ne se lit pas, rien n'est compté par vraisemblance.
// Sans dépendance : lu au build par lib/fiche-regles.mjs, calculé par lib/fiche-moteur.mjs (test/fiche-echelle-des-armures.test.mjs).

const normaliser = (texte) => String(texte ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[’`]/g, "'").replace(/[^\S\n]+/g, ' ');
const phrases = (texte) => normaliser(texte).split(/[.;\n]+/).map((p) => p.trim()).filter(Boolean);
const TYPE = "(d'estoc|de taille|de frappe)";
const typeDe = (ecrit) => ecrit.replace(/^(?:d'|de )/, '');

const CRAN = new RegExp(`^augmente d'un cran la resistance aux degats ${TYPE} des armures( mais augmente la faiblesse a (?:la |l')([a-z]+))?$`);
const TRAVERSE = new RegExp(`^(?:double resistance (?:a la |a l'|au )?(?:taille|estoc|frappe), )?les degats ${TYPE} passent a travers les ap$`);
const MATERIAU = /^(?:- ?)?le materiau ([a-z]+(?: [a-z]+)*) a ses effets triples \((\d+) ?ap\/am au lieu de (\d+) ?ap\/am\) \(armure ou bouclier\)$/;

/**
 * Les crans qu'un don donne à la résistance de l'armure portée (Mage Bleu « Squelettique », « Gluant ») : « Augmente d'un cran la résistance aux dégâts
 * d'estoc des armures » → { crans: [{ type: 'estoc', crans: 1 }], faiblesse: null } ; « … mais augmente la faiblesse à la foudre » → `faiblesse: 'foudre'`,
 * la magie à laquelle le personnage perd un cran. null pour tout autre texte.
 */
export function cransDArmureEcrits(texte) {
  const crans = [];
  let faiblesse = null;
  for (const phrase of phrases(texte)) {
    const m = CRAN.exec(phrase);
    if (!m) continue;
    crans.push({ type: typeDe(m[1]), crans: 1 });
    faiblesse = m[3] ?? faiblesse;
  }
  return crans.length ? { crans, faiblesse } : null;
}

/** Les types de dégâts contre lesquels l'AP d'une armure ne compte pas (« les dégâts d'estoc passent à travers les AP » des cottes de mailles). */
export const apTraverseeEcrite = (texte) => phrases(texte).flatMap((p) => { const m = TRAVERSE.exec(p); return m ? [typeDe(m[1])] : []; });

/**
 * Le matériau dont un don renforce chaque part portée (« Le matériau BOIS a ses effets triplés (3AP/AM au lieu de 1AP/AM) (Armure ou Bouclier) ») :
 * { materiau: 'bois', ap: 2, am: 2 }, les points en plus par part (ou unité de bouclier) ; null sans cette phrase.
 */
export function materiauRenforceEcrit(texte) {
  for (const phrase of phrases(texte)) {
    const m = MATERIAU.exec(phrase);
    const enPlus = m ? Number(m[2]) - Number(m[3]) : 0;
    if (enPlus > 0) return { materiau: m[1], ap: enPlus, am: enPlus };
  }
  return null;
}

// ce que donne une armure portée, et où l'écriture se lit : un segment d'une liste (« -5 INI, 1 Croix en AGI »), ou la ligne entière d'une phrase
const PORTES = [
  ['initiative', 'segment', /^([+\u2212-] ?\d+) ?ini$/],
  ['vitesse', 'segment', /^([+\u2212-] ?\d+) ?vitesse$/],
  ['nage', 'ligne', /^(?:permet de respirer sous l'eau pendant \d+ ?h, )?(\+\d+) cases? de deplacement dans l'eau\.?$/],
  ['chakra', 'ligne', /^donne (\+\d+) chakra max au porteur\.?$/],
  ['sang', 'ligne', /^le maximum de sang augmente de (\d+)\.?$/],
  ['ame', 'ligne', /^augmente de (\d+) le maximum d'ames\.?$/],
];
const CROIX_PORTEE = /^(\d+) croix en ([a-z]+)$/;
const nombreEcrit = (n) => Number(n.replace(' ', '').replace('\u2212', '-'));

/**
 * Ce que l'effet d'une armure portée donne tant qu'elle est portée : l'initiative, la vitesse et les croix (décision R515), la nage, le chakra maximum et le
 * maximum de sang ou d'âmes (R518). « -5 INI, 1 Croix en AGI, +25% Stabilité » → { initiative: -5, croix: [{ lettre: 'AGI', croix: 1 }] }, les autres clés
 * à 0. Celles de R515 se lisent sur un segment entier (le texte découpé aux virgules et aux points), celles de R518 sur la ligne entière : une condition ou une
 * durée écrite à côté (« Pendant 3 tours, … », « … Dure 3 tours. »), et rien ne compte. Tout autre texte est ignoré. null quand rien ne se lit.
 */
export function effetsPortesEcrits(texte) {
  const portes = { ...Object.fromEntries(PORTES.map(([cle]) => [cle, 0])), croix: [] };
  const lignes = normaliser(texte).split('\n').map((l) => l.trim());
  const segments = lignes.flatMap((l) => l.split(/[,.;]+/)).map((s) => s.trim());
  for (const [cle, ou, ecriture] of PORTES) {
    for (const morceau of ou === 'ligne' ? lignes : segments) {
      const m = ecriture.exec(morceau);
      if (m) portes[cle] += nombreEcrit(m[1]);
    }
  }
  for (const segment of segments) {
    const croix = CROIX_PORTEE.exec(segment);
    if (croix) portes.croix.push({ lettre: croix[2].toUpperCase(), croix: Number(croix[1]) });
  }
  return portes.croix.length || PORTES.some(([cle]) => portes[cle]) ? portes : null;
}

/**
 * L'échelle des résistances d'une armure à un type de dégâts (décision R506) : −2 double faiblesse (AP ÷ 3), −1 faiblesse (÷ 2), 0 normal, 1 résistance
 * (× 2), 2 double résistance (× 3), 3 immunisé (aucun dégât de ce type).
 */
export const MARCHE_IMMUNITE = 3;
const borner = (marche) => Math.min(MARCHE_IMMUNITE, Math.max(-2, marche));

/** La marche d'une armure contre un type : ses lignes [{ sens, multiplicateur }] (« x2 » : deux marches), puis les `crans` que donnent les dons. */
export function marcheDeLArmure(lignes, crans = 0) {
  const ecrite = lignes.reduce((s, l) => s + (l.sens === 'resistance' ? 1 : -1) * Math.min(2, Math.max(1, Number(l.multiplicateur) || 1)), 0);
  return borner(borner(ecrite) + crans);
}

/** La part d'AP de l'armure à cette marche (hors immunité) ; une division, pas un produit par 0,333…, pour des quotients exacts. */
export const apSurLaMarche = (ap, marche) => (marche < 0 ? ap / (1 - marche) : ap * (1 + marche));
