// Réussite critique écrite dans le texte d'un don ou d'un accessoire, pour la fiche (décisions R180, R182 : « seulement ce qui joue en permanence »,
// R128). Lue dans le texte, jamais par le nom :
// - un don passif dont le texte s'ouvre sur sa posture, « (Posture Offensif) », puis écrit « Augmente la réussite critique de +5%. » (« Sci du Crit »,
//   Martiale, Héros) : il ne vaut que dans cette posture, pour les jets d'attaque faits avec une arme de contact (R182 (3), Q90 : « Tout jet d'attaque
//   au corps à corps » ; familles de contact, R127, R151) ; il dépend de l'arme utilisée (R128) : la fiche le **mentionne** dans l'infobulle du score
//   des compétences des armes de contact, sans jamais le compter (lib/fiche-moteur.mjs#critiqueDe, `mentions`) ;
// - un don passif (ou une entrée Passif du tableau du Mage Bleu) dont tout le texte écrit un bonus sans posture ni situation, « Cette créature a +2 à la
//   réussite critique et à l'échec critique. » (« Science du critique », décision R505) : il joue tout le temps, compté sur toutes les compétences ; l'échec
//   critique n'est pas sur la fiche (R182 (1)), il reste dans le texte ;
// - un accessoire « Augmente la réussite critique de 1%, peu importe le jet. » : compté sur toutes les compétences ;
// (R182 (5), le rappel de la remarque de « Super coup » dans le bloc « Sort préparé », est abandonnée : la remarque est supprimée.)
// Ce qui dépend d'un moment ou d'une situation (« pour la prochaine attaque », « Dure un tour », « quand une hache est utilisée », « avec des
// Chaotiques »…) n'a pas ces écritures, et n'est donc jamais lu (Q88 décidée : (a)).
// Sans dépendance : lu au build par lib/fiche-regles.mjs, testé sur toute la base (test/fiche-critique.test.mjs, test/fiche-critique-sort-prepare.test.mjs,
// test/fiche-entrees-du-mage-bleu.test.mjs).

const espaces = (t) => String(t ?? '').replace(/[ \t]+/g, ' ').trim();
/** « (Posture Offensif) », « (Posture Défensif/Neutre) » : la ou les postures, en minuscules (comme `postureDuMoment(…).noms`). */
const POSTURE_EN_TETE = /^\(Posture ([^()]+)\)$/i;
const CRITIQUE_DU_DON = /^Augmente la réussite critique de \+?(\d+)\s*%\.?$/i;
/** Décision R505 (« Science du critique ») : tout le texte, et rien d'autre ; le sujet et l'échec critique peuvent manquer. */
const CRITIQUE_PERMANENT = /^(?:Cette créature a )?\+\s?(\d+)\s*%? à la réussite critique( et à l['’]échec critique)?\.?$/i;
const CRITIQUE_DE_L_ACCESSOIRE = /^Augmente la réussite critique de \+?(\d+)\s*%, peu importe le jet\.?$/i;

/**
 * Le bonus de réussite critique d'un don, ou null. D'un don de posture : { postures: [nom en minuscules], valeur } ; la première ligne du texte est la posture
 * entre parenthèses, une autre ligne (ou phrase) est « Augmente la réussite critique de +N% » telle quelle. D'un don qui joue tout le temps : { valeur }, sans
 * `postures` ; le texte entier est « (Cette créature a) +N à la réussite critique (et à l'échec critique) » (décision R505).
 */
export function critiqueDuDon(texte) {
  const permanent = CRITIQUE_PERMANENT.exec(String(texte ?? '').replace(/\s+/g, ' ').trim());
  if (permanent) return { valeur: Number(permanent[1]) };
  const lignes = String(texte ?? '').split('\n').map(espaces).filter(Boolean);
  const posture = POSTURE_EN_TETE.exec(lignes[0] ?? '');
  if (!posture) return null;
  const phrases = lignes.slice(1).flatMap((l) => l.split(/(?<=\.)\s+/));
  const critique = phrases.map((p) => CRITIQUE_DU_DON.exec(p)).find(Boolean);
  if (!critique) return null;
  return { postures: posture[1].split('/').map((p) => p.trim().toLowerCase()).filter(Boolean), valeur: Number(critique[1]) };
}

/**
 * Ce qu'un don qui joue tout le temps ajoute à l'échec critique (« … +2 à la réussite critique et à l'échec critique. », « Science du critique ») : N, ou 0
 * quand le texte ne parle pas de l'échec. La même lecture que `critiqueDuDon` ; seul le jet du robot Discord s'en sert (R526), la page de la fiche ne montre pas
 * l'échec critique (R182 (1), R505).
 */
export function echecCritiqueDuDon(texte) {
  const permanent = CRITIQUE_PERMANENT.exec(String(texte ?? '').replace(/\s+/g, ' ').trim());
  return permanent?.[2] ? Number(permanent[1]) : 0;
}

/** Le bonus de réussite critique d'un accessoire, « Augmente la réussite critique de N%, peu importe le jet. » : N, ou null. */
export function critiqueDeLAccessoire(texte) {
  const m = CRITIQUE_DE_L_ACCESSOIRE.exec(espaces(texte));
  return m ? Number(m[1]) : null;
}
