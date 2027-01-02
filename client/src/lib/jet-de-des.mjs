// Les jets de dés du robot Discord (décision R526 ; docs/serveur.md, « Commandes du robot » ; conception
// docs/superpowers/specs/2027-01-02-robot-discord-jets-de-des-design.md) : lire et lancer une formule, trouver une compétence, préparer la fiche comme la page la
// prépare, juger un D100, écrire les lignes du résultat. Pur : ni DOM, ni Node, le hasard est donné (`hasard(faces)` rend un entier de 1 à `faces`). Aucune règle
// de jeu n'est inventée ici : les valeurs viennent du moteur de la fiche (regle_constante), sauf l'échec critique, qu'aucune constante de la base ne porte.
import { echecCritiqueDuDon } from './critique-texte.mjs';
import {
  caracteristiquesCompletes, competencesDe, critiqueDe, modeHyperDe, postureDuMoment, retraitsDeLArmureHorsListe, scoreAuPlancher, sourcesDuCritique, trouver,
} from './fiche-moteur.mjs';

/**
 * Le premier dé d'échec critique. Source : la page du guide « Réussites / échecs / critiques » (l'échec critique va de 96 à 100) et R182 (1) : « même pour un
 * score au-delà de 95 % ». La base n'a pas de constante pour l'échec critique (seulement `critique.*` pour la réussite) : la valeur est écrite ici.
 */
export const ECHEC_CRITIQUE_DEPUIS = 96;
/**
 * Les bornes d'une formule (conception, §5) et des options de la commande. Celles de l'échec critique sont des limites de saisie, pas une règle (aucune source ne
 * le plafonne) : `echec_min` laisse toujours un échec critique sur 100 ; `echec_max` passe tous les cumuls connus sans atteindre la réussite critique.
 */
export const BORNES = Object.freeze({ longueur: 100, des: 100, faces_min: 2, faces_max: 1000, nombre: 10000, bonus: 200, critique: 15, echec_min: -4, echec_max: 50 });

const VERDICTS = Object.freeze({ echec_critique: 'Échec critique', reussite_critique: 'Réussite critique', reussite: 'Réussite', echec: 'Échec' });

/** Sans accent, sans majuscule, espaces simples : la comparaison des noms tapés. */
export const normaliser = (texte) => String(texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Contrôles, espaces sans largeur et marques de sens d'écriture (elles retourneraient le reste de la ligne) ; l'attache des émojis (U+200D) reste. */
const INVISIBLES = /[\p{Cc}\u061C\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069]/gu;

/** Un nom sur une seule ligne, sans caractère caché : '' s'il n'en reste rien. */
export const lisible = (texte) => String(texte ?? '').replace(/\s+/g, ' ').replace(INVISIBLES, '').trim();

/** Un nom montré dans un message Discord : lisible, 100 caractères au plus, le Markdown neutralisé (les mentions sont coupées par `allowed_mentions`). */
export const echapper = (texte) => Array.from(lisible(texte)).slice(0, 100).join('').replace(/[\\`*_~|<>[\]#]/g, '\\$&').replace(/^-/, '\\-');

/** Vrai si la saisie contient un dé (« d » suivi d'un nombre) : une formule ; sinon un nom de compétence. */
export const estUneFormule = (saisie) => /d\s*\d/i.test(String(saisie ?? ''));

/**
 * Lit une formule `[N]dX` et nombres reliés par + ou − : { termes: [{ signe, nombre, faces } | { signe, valeur }], texte } (`texte` : la formule réécrite depuis ce
 * qui a été lu, jamais la saisie), ou { erreur } (phrase montrée au joueur).
 */
export function lireFormule(saisie) {
  const brut = String(saisie ?? '');
  const illisible = { erreur: 'Formule illisible. Écrivez par exemple 2D20+6.' };
  if (brut.length > BORNES.longueur) return { erreur: `Formule trop longue (${BORNES.longueur} caractères au plus).` };
  if (/\d\s+\d/.test(brut)) return illisible;
  const net = brut.replace(/\s+/g, '').replace(/−/g, '-').toLowerCase();
  if (!/^(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(net)) return illisible;
  const termes = [];
  let total = 0;
  for (const [, operateur, corps] of net.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const signe = operateur === '-' ? -1 : 1;
    if (!corps.includes('d')) {
      const valeur = Number(corps);
      if (valeur > BORNES.nombre) return { erreur: `Un nombre va jusqu’à ${BORNES.nombre}.` };
      termes.push({ signe, valeur });
      continue;
    }
    const [combien, x] = corps.split('d');
    const nombre = combien === '' ? 1 : Number(combien);
    const faces = Number(x);
    if (nombre < 1) return illisible;
    total += nombre;
    if (total > BORNES.des) return { erreur: `${BORNES.des} dés au plus par jet.` };
    if (faces < BORNES.faces_min || faces > BORNES.faces_max) return { erreur: `Un dé a de ${BORNES.faces_min} à ${BORNES.faces_max} faces.` };
    termes.push({ signe, nombre, faces });
  }
  const texte = termes.map((t, i) => `${t.signe < 0 ? '-' : i ? '+' : ''}${t.faces ? `${t.nombre}D${t.faces}` : t.valeur}`).join('');
  return { termes, texte };
}

/** Lance une formule lue : { groupes: [{ signe, nombre, faces, valeurs }], total }. */
export function lancerFormule(formule, hasard) {
  const groupes = [];
  let total = 0;
  for (const t of formule.termes) {
    if (!t.faces) {
      total += t.signe * t.valeur;
      continue;
    }
    const valeurs = Array.from({ length: t.nombre }, () => hasard(t.faces));
    total += t.signe * valeurs.reduce((s, v) => s + v, 0);
    groupes.push({ signe: t.signe, nombre: t.nombre, faces: t.faces, valeurs });
  }
  return { groupes, total };
}

/** Les lignes d'un jet de dés : la formule, chaque dé, le total. Pas de score, donc ni réussite ni échec. */
export function lignesDeLaFormule(formule, { groupes, total }) {
  const des = groupes.length === 1 && groupes[0].signe > 0
    ? `${groupes[0].valeurs.length > 1 ? 'Dés' : 'Dé'} : ${groupes[0].valeurs.join(', ')}`
    : `Dés : ${groupes.map((g) => `${g.signe < 0 ? '−' : ''}${g.nombre}D${g.faces} : ${g.valeurs.join(', ')}`).join(' · ')}`;
  return [formule.texte, des, `Total : ${total}`];
}

/**
 * La compétence nommée : le nom exact, sinon le début de nom s'il n'y en a qu'une (sans accent ni majuscule). { competence }, { ambigu: [compétences] } ou
 * { inconnue: true }.
 */
export function trouverCompetence(competences, saisie) {
  const cherche = normaliser(saisie);
  if (!cherche) return { inconnue: true };
  const exacte = competences.find((k) => normaliser(k.nom) === cherche);
  if (exacte) return { competence: exacte };
  const debuts = competences.filter((k) => normaliser(k.nom).startsWith(cherche));
  if (debuts.length === 1) return { competence: debuts[0] };
  return debuts.length ? { ambigu: debuts } : { inconnue: true };
}

/** Les compétences proposées à la frappe (autocomplétion) : celles dont le nom commence par la saisie, puis celles qui la contiennent ; `max` au plus. */
export function proposerCompetences(competences, saisie, max = 25) {
  const cherche = normaliser(saisie);
  const noms = competences.map((k) => ({ k, n: normaliser(k.nom) }));
  const debuts = noms.filter((x) => x.n.startsWith(cherche));
  const dedans = noms.filter((x) => !x.n.startsWith(cherche) && x.n.includes(cherche));
  return [...debuts, ...dedans].slice(0, max).map((x) => x.k);
}

/**
 * La fiche comme la page la prépare avant de calculer (scripts/fiche.mjs#rafraichir ; un test au navigateur garde l'égalité des scores) : l'armure sortie de la
 * liste retirée, les six caractéristiques au minimum de la race, la magie de Symbiose que le personnage n'a plus oubliée. Rend une copie : rien n'est écrit.
 */
export function preparerLaFiche(regles, fiche) {
  const f = { ...fiche };
  const retraits = retraitsDeLArmureHorsListe(regles, f);
  if (retraits) Object.assign(f, retraits.colonnes);
  f.caracteristiques = caracteristiquesCompletes(regles, f);
  if (f.symbiose_magie_id && (f.symbiose_magie_id === 'magies/potentiel-illimite' || ![f.magie_innee_id, f.magie_acquise_id].includes(f.symbiose_magie_id))) f.symbiose_magie_id = null;
  return f;
}

/** Les postures que la commande propose, dans l'ordre de la fiche : les postures de la base. */
export function posturesProposees(regles) {
  const ordre = (p) => (regles.ordre_postures ?? []).indexOf(p.id);
  return [...(regles.postures ?? [])].sort((a, b) => ordre(a) - ordre(b));
}

/**
 * La fiche avec la posture écrite dans la commande, pour ce seul jet : un identifiant de posture, 'cent' (Mode Hyper 100 %) ou 'aucune' ; elle remplace celle de
 * la fiche et coupe son Mode Hyper 100 %. Sans choix, la fiche telle quelle. { fiche } ou { erreur }.
 */
export function avecLaPosture(regles, fiche, choix) {
  if (choix === null || choix === undefined) return { fiche };
  if (choix === 'aucune') return { fiche: { ...fiche, posture_id: null, mode_hyper_100: 0 } };
  if (choix === 'cent') {
    if (!modeHyperDe(regles, fiche)?.cent.debloque) return { erreur: 'Le Mode Hyper 100 % n’est pas encore débloqué pour ce personnage.' };
    return { fiche: { ...fiche, mode_hyper: 1, mode_hyper_100: 1 } };
  }
  if (!trouver(regles.postures ?? [], choix)) return { erreur: 'Posture inconnue.' };
  return { fiche: { ...fiche, posture_id: choix, mode_hyper_100: 0 } };
}

/**
 * Ce qu'il faut d'une fiche préparée pour juger un jet d'une compétence : { nom, base (score du moment, posture comprise), bonus, score, plage (réussite critique
 * de 1 à plage), echecDepuis, posture (ce qui a été pris, en texte), mentions, modeHyper (l'effet de Mode Hyper qui touche ce test : { effet, seuil (null : il
 * n'écarte que les croix), ecartes: [les malus qui ne comptent pas, en texte] } ; décision R528) }, ou { inutilisable, nom, caracteristique } (deux croix :
 * refusDuJet).
 * `bonus` : le bonus ou malus du MJ ; `critique` : la réussite critique en plus écrite dans la commande, une source de plus sous le même plafond ; `echec` :
 * l'échec critique en plus ou en moins écrit dans la commande (« Tout ou rien » : +5, « Lance fétiche » : −2…), ajouté à celui des dons qui jouent tout le temps.
 */
export function preparerLeJet(regles, fiche, competenceId, { bonus = 0, critique = 0, echec = 0 } = {}) {
  const c = competencesDe(regles, fiche).find((x) => x.id === competenceId);
  if (!c) return null;
  if (c.scoreDuMoment === null) return { inutilisable: true, nom: c.nom, caracteristique: trouver(regles.caracteristiques, c.caracteristique_id)?.nom ?? '' };
  const posture = postureDuMoment(regles, fiche);
  const sources = sourcesDuCritique(regles, fiche);
  const avec = critique ? { ...sources, accessoires: [...sources.accessoires, { nom: 'commande', valeur: critique }] } : sources;
  // « impossible d'imposer de malus dessus » (décision R528) : un malus du MJ est écarté ; le minimum s'applique après les bonus, le sien compris
  const m = c.modeHyper;
  const bonusCompte = m?.sansMalus && bonus < 0 ? 0 : bonus;
  const score = m && m.seuil !== null ? scoreAuPlancher(m.avant + bonusCompte, m.seuil) : c.scoreDuMoment + bonusCompte;
  const modeHyper = m && {
    effet: m.effet, seuil: m.seuil,
    ecartes: [
      ...(m.sansMalus && m.croix ? [m.croix > 1 ? 'les croix' : 'la croix'] : []),
      ...(m.posture ? ['le malus de posture'] : []),
      ...(bonus < bonusCompte ? [`le malus du MJ (${signe(bonus)})`] : []),
    ],
  };
  const lue = critiqueDe(regles, posture, { id: competenceId }, score, avec);
  const echecDesDons = sources.dons.filter((d) => !d.critique.postures).reduce((s, d) => s + echecCritiqueDuDon(d.effet ?? d.texte), 0);
  let prise = 'sans posture';
  if (posture?.cent) prise = 'Mode Hyper 100 %';
  else if (posture?.posture?.nom) prise = `posture ${posture.posture.nom}`;
  return {
    nom: c.nom, base: c.scoreDuMoment, bonus: bonusCompte, score, plage: lue.plage, echecDepuis: ECHEC_CRITIQUE_DEPUIS - echecDesDons - echec, posture: prise,
    mentions: lue.mentions, modeHyper,
  };
}

/** Le verdict d'un D100 gardé, dans cet ordre : échec critique, réussite critique (le dé seul compte, même au-dessus du score), réussite, échec. */
export function jugerLeD100(de, { score, plage, echecDepuis = ECHEC_CRITIQUE_DEPUIS }) {
  if (de >= echecDepuis) return VERDICTS.echec_critique;
  if (de <= plage) return VERDICTS.reussite_critique;
  return de <= score ? VERDICTS.reussite : VERDICTS.echec;
}

/** Un D100, ou deux (`avantage` : 'avantage' garde le plus bas, 'desavantage' le plus haut) : { des, garde }. */
export function lancerD100(hasard, avantage = null) {
  const des = Array.from({ length: avantage ? 2 : 1 }, () => hasard(100));
  return { des, garde: avantage === 'desavantage' ? Math.max(...des) : Math.min(...des) };
}

const signe = (n) => (n < 0 ? `−${-n}` : String(n));

/** L'échec critique dit dans le contexte, seulement quand il ne commence pas à 96 : sans cela, le salon ne comprendrait pas un échec critique sur 94. */
const echecDit = (depuis = ECHEC_CRITIQUE_DEPUIS) => (depuis === ECHEC_CRITIQUE_DEPUIS ? [] : [`échec critique ${depuis === 100 ? 'à' : `de ${depuis} à`} 100`]);

/** Le refus d'un jet dont la caractéristique porte deux croix. */
export const refusDuJet = ({ nom, caracteristique }) => `Pas de jet « ${echapper(nom)} » : deux croix en ${echapper(caracteristique)}, ni la caractéristique ni `
  + 'ses compétences ne sont utilisables.';

/** Ce que le contexte d'un jet dit de l'effet de Mode Hyper qui le touche (décision R528) : son nom, ce qu'il fait, les malus qu'il écarte. */
const effetDit = ({ effet, seuil, ecartes }) => `effet « ${echapper(effet)} » : ${seuil === null ? 'croix non comptées' : `${seuil} % au moins`}`
  + (ecartes.length ? `, sans compter ${new Intl.ListFormat('fr').format(ecartes)}` : '');

/** Les lignes d'un jet de compétence : le contexte (qui, quoi, avec quoi), les dés, le total, le résultat. `personnage` : son nom, échappé ici. */
export function lignesDuJet(personnage, jet, { des, garde }, avantage = null) {
  // le détail « base + bonus » seulement quand il tombe juste : un minimum du Mode Hyper (R528) peut avoir absorbé une part du bonus
  const score = jet.bonus && jet.score === jet.base + jet.bonus ? `${signe(jet.score)} % (${signe(jet.base)} % ${jet.bonus < 0 ? '−' : '+'} ${Math.abs(jet.bonus)})` : `${signe(jet.score)} %`;
  const mentions = (jet.mentions ?? []).map((m) => `${echapper(m.nom)} +${m.valeur} % avec une arme de contact (non compté)`);
  if (jet.modeHyper) mentions.push(effetDit(jet.modeHyper));
  const contexte = [echapper(personnage) || 'Sans nom', `${echapper(jet.nom)} ${score}`, `critique de 1 à ${jet.plage}`, ...echecDit(jet.echecDepuis), echapper(jet.posture), ...mentions].join(' · ');
  const ligne = avantage ? `Dés : ${des.join(', ')} (${avantage === 'desavantage' ? 'désavantage' : 'avantage'})` : `Dé : ${des[0]}`;
  return [contexte, ligne, `Total : ${garde}`, jugerLeD100(garde, jet)];
}
