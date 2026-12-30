// Les tuiles de l'onglet Détails › Sorts de la fiche (/fiche/) : logique pure (ni DOM ni Astro), importée par scripts/fiche.mjs seul (skill site-version-portable).
// Les sorts se préparent dans Équipement › « Préparer les sorts » (le tableau des emplacements) ; l'onglet Sorts montre une tuile par sort choisi, avec
// « Lancer » (retire le coût du chakra ACTUEL du bandeau), « Échec » (retire la moitié du coût, arrondie à l'inférieur : demande du propriétaire, guide du MJ ;
// l'arrondi est celui de R175 : « On arrondit à l'inférieur, partout ») et « Charger » (le sort préparé, R115 : seulement ceux que le don autorise).
// Le chakra actuel est le champ enregistré `chakra_actuel` de la fiche (colonne de `personnage`) : écrit par le chemin des boutons + et − du bandeau
// (fiche-moteur.mjs#ajusterValeurDuMoment), de même que la santé, la 4ᵉ barre et la corruption (R352, R354) ; rien de nouveau n'est enregistré.
import { ajusterValeurDuMoment, donDePreparation, sortsAPreparer, trouver, valeursDuMoment } from './fiche-moteur.mjs';

/**
 * Le coût en chakra d'un sort tel que le moteur le calcule pour la configuration courante (sortDuMoment : `cout.texte`, « 13 », « 0 », « 5 + 2 âmes »…) :
 * le nombre du début, ou null quand le coût n'est pas un nombre (« N/A », « X » : rien n'est deviné, aucun chakra n'est retiré).
 */
export function coutEnChakra(texteDuCout) {
  const m = /^\s*(\d+)/.exec(String(texteDuCout ?? ''));
  return m ? Number(m[1]) : null;
}

/** La moitié du coût d'un sort raté, arrondie à l'inférieur (guide du MJ ; arrondi de R175). 0 pour un coût inconnu ou nul. */
export function moitieDuCout(cout) {
  return Number.isFinite(cout) && cout > 0 ? Math.floor(cout / 2) : 0;
}

/**
 * Ce que retire un geste de la tuile et s'il est permis (décision R352) : « lancer » retire le coût entier, « echec » la moitié (moitieDuCout) ; l'un et l'autre
 * se grisent quand le chakra actuel ne couvre pas ce qu'ils retirent (« Échec » : « Grisé » quand le chakra actuel est inférieur à la moitié du coût). Un coût
 * qui n'est pas un nombre ne retire rien. { retrait, permis }.
 */
export function depenseDuSort(cout, chakraActuel, action) {
  const retrait = action === 'echec' ? moitieDuCout(cout) : Number.isFinite(cout) && cout > 0 ? cout : 0;
  return { retrait, permis: retrait <= Math.max(0, Number(chakraActuel) || 0) };
}

/**
 * Le coût en chakra du moment d'un sort (sortDuMoment().cout) : le nombre du texte, sinon le pourcentage du chakra maximum que le moteur a calculé
 * (« N/A » avec « 25% chakra maximum », décision R106) ; null sans nombre (« X », « N/A »).
 */
export function coutDuMoment(cout) {
  return coutEnChakra(cout?.texte) ?? (Number.isFinite(cout?.calcule?.valeur) ? cout.calcule.valeur : null);
}

/**
 * Les coûts annexes d'un sort, lus dans son coût secondaire (décision R105 : « 2 Sang », « X âmes », « 20% PV ») : [{ jauge: 'sang' | 'ames' | 'sante', quantite
 * (null pour « X »), pourcent (de la santé maximale, ou null) }] ; vide pour une autre écriture (« Par NPM de la créature invoquée », « Aléatoire » : rien n'est
 * deviné, ni retiré).
 */
export function coutsAnnexes(secondaire) {
  const texte = String(secondaire ?? '').trim();
  const m = /^(\d+|X)\s*(sang|[aâ]mes?)\b/i.exec(texte);
  if (m) return [{ jauge: /^s/i.test(m[2]) ? 'sang' : 'ames', quantite: /^x$/i.test(m[1]) ? null : Number(m[1]), pourcent: null }];
  const p = /^(\d+)\s*%\s*(?:PV|santé|sante)\b/i.exec(texte);
  return p ? [{ jauge: 'sante', quantite: null, pourcent: Number(p[1]) }] : [];
}

/**
 * Le réglage libre de la tuile (décision R352 : un coût variable « sans paramètre connu (« X », « N/A »), réglage libre ») : 'chakra' quand le coût en chakra n'est
 * pas un nombre et que le coût secondaire n'en dit rien, 'annexe' quand un coût annexe est un « X », null sinon (le coût est connu, ou son paramètre : le
 * « × N » de multiplicateurDuCout).
 */
export function reglageLibre(cout, annexes, { multiplicateur = false } = {}) {
  if (multiplicateur) return null;
  if (annexes.some((a) => a.quantite === null && a.pourcent === null)) return 'annexe';
  return cout === null && !annexes.length ? 'chakra' : null;
}

/** La jauge qui porte un coût annexe sur la fiche (valeursDuMoment) : la santé, ou la 4ᵉ barre quand c'est la sienne (Sang, âmes) ; null sinon (pas de jauge, rien n'est retiré). */
export function champDeLaJauge(regles, fiche, jauge) {
  const champs = valeursDuMoment(regles, fiche).map((j) => j.champ);
  if (jauge === 'sante') return 'sante_actuelle';
  const barre = valeursDuMoment(regles, fiche).find((j) => j.champ === 'barre4_actuelle');
  const ressource = barre && /âme|ame/i.test(barre.nom) ? 'ames' : barre && /sang/i.test(barre.nom) ? 'sang' : null;
  return champs.includes('barre4_actuelle') && ressource === jauge ? 'barre4_actuelle' : null;
}

const CORRUPTION = 'magies/magie-de-la-corruption';
const POTENTIEL_ILLIMITE = 'magies/potentiel-illimite';

/**
 * Le chakra consommé par un sort de la magie `magie` passe-t-il en corruption (décision R519 ; magie de la Corruption, « Explication » : « si un sort coûte 4,
 * vous obtenez 4 corruption ») ? Tout sort avec la Corruption innée ou acquise ; pour le Potentiel Illimité, seulement un sort de la Corruption.
 */
export function chakraPasseEnCorruption(fiche, magie) {
  if (fiche.magie_innee_id === POTENTIEL_ILLIMITE) return magie === CORRUPTION;
  return [fiche.magie_innee_id, fiche.magie_acquise_id].includes(CORRUPTION);
}

/**
 * Le geste d'une tuile, tout compris (décisions R352, R354, R519, R520) : { permis, chakra (retiré), transfert (chakra retiré passé en
 * corruption), corruption (dépensée), annexes: [{ jauge, quantite, champ }], ecriture }.
 * « lancer » retire le coût en chakra, puis chaque coût annexe de sa jauge (âmes, Sang : la 4ᵉ barre ; santé ; chacun par ajusterValeurDuMoment) ; « echec » la
 * moitié du coût en chakra (arrondie à l'inférieur : R175), sans coût annexe. Un sort de la Corruption lancé « avec corruption » (R354, case à cocher ; R102
 * « 2 × le coût » en corruption, « ou » le chakra) paie en corruption (`corruption` : sa valeur) au lieu du chakra, et sa moitié à l'échec : la somme se retire
 * de la jauge de corruption, qui doit la couvrir (R520).
 * `magie` : celle du sort ; le chakra retiré, à l'échec aussi, monte d'autant la corruption (chakraPasseEnCorruption, R519).
 * `libre` : le réglage libre de la tuile, pour un coût en chakra ou un « X » annexe sans paramètre.
 */
export function gesteDuSort(regles, fiche, { action, cout, magie = null, libre = 0, secondaire = null, corruption = null, avecCorruption = false }) {
  const annexes = coutsAnnexes(secondaire);
  const reglage = reglageLibre(cout, annexes);
  const coutChakra = reglage === 'chakra' ? Math.max(0, Math.trunc(libre) || 0) : cout;
  const entier = action === 'echec' ? moitieDuCout : (x) => (Number.isFinite(x) && x > 0 ? x : 0);
  const parCorruption = Boolean(avecCorruption && corruption && Number.isFinite(corruption.valeur));
  const chakra = parCorruption ? 0 : entier(coutChakra);
  const sommeCorruption = parCorruption ? entier(corruption.valeur) : 0;
  const actuel = valeursDuMoment(regles, fiche);
  const chakraActuel = actuel.find((j) => j.champ === 'chakra_actuel')?.valeur ?? 0;
  const corruptionActuelle = actuel.find((j) => j.champ === 'corruption')?.valeur ?? 0;
  const permis = parCorruption ? sommeCorruption <= corruptionActuelle : chakra <= chakraActuel;
  let ecriture = {};
  const poser = (champ, ecart) => { ecriture = { ...ecriture, ...ajusterValeurDuMoment(regles, { ...fiche, ...ecriture }, champ, ecart) }; };
  if (chakra > 0) poser('chakra_actuel', -chakra);
  // toujours la place : chakra actuel + corruption ne dépassent jamais le maximum, qu'ils partagent (R142)
  const transfert = chakraPasseEnCorruption(fiche, magie) ? chakra : 0;
  if (transfert > 0) poser('corruption', transfert);
  if (sommeCorruption > 0) poser('corruption', -sommeCorruption);
  const retirees = action === 'echec' ? [] : annexes.map((a) => {
    const champ = champDeLaJauge(regles, fiche, a.jauge);
    const sante = actuel.find((j) => j.champ === 'sante_actuelle');
    const quantite = a.pourcent !== null ? Math.floor(((sante?.max ?? 0) * a.pourcent) / 100) : a.quantite ?? Math.max(0, Math.trunc(libre) || 0);
    if (champ && quantite > 0) poser(champ, -quantite);
    return { jauge: a.jauge, quantite, champ };
  });
  return { permis, chakra, transfert, corruption: sommeCorruption, annexes: retirees, ecriture };
}

/** Le chakra actuel affiché par le bandeau (valeursDuMoment : borné de 0 au maximum, moins la corruption). */
export function chakraActuelDe(regles, fiche) {
  return valeursDuMoment(regles, fiche).find((j) => j.champ === 'chakra_actuel')?.valeur ?? 0;
}

/** Les sorts de la fiche, un par tuile, dans l'ordre choisi dans « Préparer les sorts » : [{ index (dans fiche.sorts), ligne, sort }] ; un sort inconnu des règles est écarté. */
export function sortsDesTuiles(regles, fiche) {
  return (fiche.sorts ?? []).map((ligne, index) => ({ index, ligne, sort: trouver(regles.sorts, ligne?.sort_id) })).filter((x) => x.sort);
}

/** Les ids des sorts que « Charger » propose : ceux que le don de préparation autorise (sortsAPreparer : NPM 1 ou 2, d'attaque ; R115, R135) ; vide sans le don. */
export function sortsChargeables(regles, fiche) {
  return new Set(sortsAPreparer(regles, fiche, donDePreparation(regles, fiche)).map((x) => x.sort.id));
}

/**
 * La phrase de la ligne aria-live après un geste (« Lancer » ou « Échec ») : ce qui a été dépensé (chakra, corruption, coûts annexes retirés de leur jauge), le
 * chakra restant, la corruption que ce chakra ajoute (`transfert`, R519) et ce qui n'a pas pu être retiré (`secondaire` : un coût annexe sans jauge sur la fiche).
 */
export function phraseDeDepense({ nom, action, retrait, avant, apres, secondaire = null, corruption = 0, transfert = 0, annexes = [] }) {
  const geste = action === 'echec' ? `${nom} : échec` : `${nom} lancé`;
  const reste = secondaire ? ` Coût secondaire non retiré : ${secondaire}.` : '';
  const en_plus = [...(corruption ? [`${corruption} corruption`] : []), ...annexes].join(', ');
  const plus = en_plus ? ` ${en_plus} retiré${en_plus.includes(',') ? 's' : ''}.` : '';
  if (!retrait) return `${geste} : aucun chakra retiré (${apres} restants).${plus}${reste}`;
  return `${geste} : ${retrait} chakra retiré${retrait > 1 ? 's' : ''} (${avant} → ${apres}).${transfert ? ` +${transfert} corruption.` : ''}${plus}${reste}`;
}
