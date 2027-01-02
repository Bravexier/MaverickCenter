// Moteur de la fiche de personnage (page /fiche/) : ce qui se CALCULE à partir des choix d'une fiche (format de lib/fiche-format.mjs) et des
// règles de la base (/fiche/regles.json, lib/fiche-regles.mjs). Fonctions pures, sans autre dépendance que le format des fiches (lib/fiche-format.mjs,
// pur lui aussi : les poids d'armure et les descripteurs de retrait de la décision R165) : importé par le navigateur.
// Chaque formule cite sa source ; aucune n'est déduite. Les contrôles qui font foi sont ceux de la base (v_personnage_controle, rendus par le
// service à chaque enregistrement) : ici, les compteurs et les bornes affichés pendant la saisie, calculés de la même façon.

import { MARCHE_IMMUNITE, apSurLaMarche, marcheDeLArmure } from './armure-texte.mjs';
import {
  armureTransformee, COLONNES_DE_L_ARMURE_DE_BASE, COLONNES_DE_L_ARMURE_ELEMENTAIRE, deuxArmures, partiesEnTexte, POIDS_DES_ARMURES, POIDS_PORTABLE_MAX,
  valeurDuPoids,
} from './fiche-format.mjs';
import { degatsDeChakra, degatsDeChakraEcrits, reserveAuDessus, seuilDeReserveEcrit } from './chakra-texte.mjs';

const constante = (regles, id) => {
  const v = regles.constantes[id];
  if (v === undefined) throw new Error(`constante « ${id} » absente des règles`);
  return v;
};
export const trouver = (liste, id) => (id ? liste.find((x) => x.id === id) ?? null : null);
const entier = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * Nombre saisi à la main sur un curseur (clic droit : demande du propriétaire) : arrondi à l'entier, ramené au maximum s'il le dépasse et au minimum
 * s'il est en dessous ; null quand la saisie n'est pas un nombre (rien ne change).
 */
export function borner(saisie, min, max) {
  const texte = String(saisie ?? '').trim().replace(',', '.');
  const n = texte === '' ? NaN : Number(texte);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Niveau global : le plus haut niveau dont l'XP minimale est atteinte (Personnage!W8 ; v_personnage_niveau). */
export function niveauGlobal(regles, xp) {
  let niveau = regles.niveaux[0].niveau;
  for (const n of regles.niveaux) if (n.xp_min <= entier(xp)) niveau = Math.max(niveau, n.niveau);
  return niveau;
}

const ligneDeNiveau = (regles, niveau) => regles.niveaux.find((n) => n.niveau === niveau) ?? null;

/** XP du niveau suivant, ou null au niveau maximal. */
export function xpDuNiveauSuivant(regles, niveau) {
  return regles.niveaux.find((n) => n.niveau === niveau + 1)?.xp_min ?? null;
}

/**
 * Jauge d'XP de la page : niveau atteint, XP minimale de ce niveau et du suivant (null au niveau maximal), part du chemin parcourue entre les deux
 * (de 0 à 1 ; 1 au niveau maximal). Une XP négative ou illisible compte pour 0.
 */
export function progressionXp(regles, xp) {
  const valeur = Math.max(0, entier(xp));
  const niveau = niveauGlobal(regles, valeur);
  const debut = ligneDeNiveau(regles, niveau).xp_min;
  const suivant = xpDuNiveauSuivant(regles, niveau);
  return { xp: valeur, niveau, debut, suivant, part: suivant === null ? 1 : Math.min(1, (valeur - debut) / (suivant - debut)) };
}

/**
 * Alignement (guide « Alignement » : « Pour chaque axe, une différence de 5 points ou plus entre les deux scores détermine la tendance dominante. En
 * dessous de 5 points de différence, le personnage est Neutre sur cet axe ») : l'axe Loi/Chaos (Loyal, Chaotique ou Neutre) et l'axe Bien/Mal (Bon,
 * Mauvais ou Neutre) ; leur combinaison est l'un des neuf alignements, nommés comme dans le guide « Les neuf alignements » (« Loyal Bon »… ; « Neutre »
 * sur les deux axes, que la fiche auto V15.2.2, Personnage!I4, écrit « Neutre Pur »). Seuil : constante alignement.ecart_axe (5).
 */
export function alignementDe(regles, fiche) {
  const ecart = constante(regles, 'alignement.ecart_axe');
  const axe = (a, b, nomA, nomB) => {
    const d = entier(fiche[a]) - entier(fiche[b]);
    return d >= ecart ? nomA : -d >= ecart ? nomB : 'Neutre';
  };
  const loi = axe('alignement_loyal', 'alignement_chaotique', 'Loyal', 'Chaotique');
  const bien = axe('alignement_bon', 'alignement_mauvais', 'Bon', 'Mauvais');
  return { loi, bien, nom: loi === 'Neutre' && bien === 'Neutre' ? 'Neutre' : `${loi} ${bien}` };
}

/**
 * Cran de chaque jauge d'alignement (demande du propriétaire, 2026-11-13 : une jauge à deux bornes et cinq crans par axe, calée sur la pastille) :
 * 0 = tendance de la première borne (Loyal, Bon : écart ≥ alignement.ecart_axe), 1 = penchant vers elle (écart de 1 à ecart − 1, encore Neutre),
 * 2 = écart nul, 3 et 4 = de même vers la seconde borne (Chaotique, Mauvais). Le nom de l'alignement reste celui d'alignementDe.
 */
export function cransDAlignement(regles, fiche) {
  const ecart = constante(regles, 'alignement.ecart_axe');
  const cran = (a, b) => {
    const d = entier(fiche[a]) - entier(fiche[b]);
    return d >= ecart ? 0 : d > 0 ? 1 : d === 0 ? 2 : -d >= ecart ? 4 : 3;
  };
  return { loi: cran('alignement_loyal', 'alignement_chaotique'), bien: cran('alignement_bon', 'alignement_mauvais') };
}

/**
 * Niveaux de classe (décision R2, v_personnage_niveau) : mono-classe, la classe 1 gagne 2 niveaux par niveau global jusqu'à 20 et l'excédent va
 * à la classe 2 (prise au niveau global 11) ; bi-classe, chacune = niveau global.
 */
export function niveauxDeClasse(regles, niveau, mode) {
  if (mode === 'bi') return { classe1: niveau, classe2: niveau };
  const plafond = constante(regles, 'classe.mono_niveau_max');
  const total = constante(regles, 'classe.mono_niveaux_par_niveau_global') * niveau;
  return { classe1: Math.min(plafond, total), classe2: Math.max(0, total - plafond) };
}

/** Classes que la race permet (matrice « Accessibilité de Classe », décision R8) ; sans race, toutes. */
export function classesPermises(regles, raceId) {
  const race = trouver(regles.races, raceId);
  return new Set(race ? race.classes : regles.classes.map((c) => c.id));
}

/**
 * Pourquoi une classe ne peut pas être la classe `rang` de cette fiche (null : elle le peut) : classe que la race ne permet pas (R8), classe réservée à
 * une autre magie innée (décision R23 : l'Omnittant (ancien Archimage, même identifiant) n'est ouverte qu'au Potentiel Illimité, qui ne l'impose plus, R238 (5)), classe que ferme la magie
 * innée (décision R25 : pas de Mage Bleu pour un Potentiel Illimité), classe déjà prise à l'autre rang. Mêmes règles que v_personnage_controle
 * (classe_inaccessible, classe_reservee, classe_exclue).
 */
export function refusClasse(regles, fiche, classeId, rang) {
  const classe = trouver(regles.classes, classeId);
  if (!classe) return 'classe inconnue';
  if (!classesPermises(regles, fiche.race_id).has(classe.id)) return 'classe que la race ne permet pas';
  if (classe.magie_innee_id && classe.magie_innee_id !== fiche.magie_innee_id) {
    return `réservée à la magie innée ${trouver(regles.magies, classe.magie_innee_id)?.nom ?? classe.magie_innee_id}`;
  }
  if (classe.magie_innee_exclue_id && classe.magie_innee_exclue_id === fiche.magie_innee_id) {
    return `fermée à la magie innée ${trouver(regles.magies, fiche.magie_innee_id)?.nom ?? fiche.magie_innee_id}`;
  }
  if ((fiche.classes ?? []).some((c) => c.rang !== rang && c.classe_id === classe.id)) return 'déjà l’autre classe';
  return null;
}

/**
 * Classes de la fiche une fois la magie innée choisie (décisions R23, R25) : une classe réservée à une autre magie innée (l'Omnittant hors Potentiel
 * Illimité), ou que la magie innée ferme (le Mage Bleu au Potentiel Illimité), est retirée. Rien n'est ajouté : le Potentiel Illimité n'impose plus
 * l'Archimage (R238 (5)), qu'il prend en classe 1, en classe 2 ou pas du tout. Rend une nouvelle liste ; la fiche n'est pas modifiée.
 */
export function classesSelonLaMagieInnee(regles, fiche) {
  return (fiche.classes ?? []).filter((c) => {
    const classe = trouver(regles.classes, c.classe_id);
    if (classe?.magie_innee_exclue_id && classe.magie_innee_exclue_id === fiche.magie_innee_id) return false;
    return !classe?.magie_innee_id || classe.magie_innee_id === fiche.magie_innee_id;
  });
}

/** Magies innées que la race permet (liste de l'onglet de la race quand elle existe, R11 ; sinon la matrice, R8) ; sans race, toutes. */
export function magiesInneesPermises(regles, raceId) {
  const race = trouver(regles.races, raceId);
  return new Set(race ? race.magies : regles.magies.map((m) => m.id));
}

/** Ethnies proposées : celles de la race ; une ethnie liée à une magie ne va qu'avec cette magie innée (BDD!X2). */
export function ethniesDeLaRace(regles, raceId) {
  return regles.ethnies.filter((e) => e.race_id === raceId);
}
export const ethnieCompatible = (ethnie, magieInneeId) => !ethnie.magie_id || ethnie.magie_id === magieInneeId;

/**
 * Ethnie que la fiche n'a pas à choisir (demande du propriétaire) : la seule de la race qui aille avec la magie innée — race à une seule ethnie
 * (Lamia, Majin, Hujin, Elfe doré), ou race dont chaque ethnie porte sa magie (races hybrides, Drakos) une fois l'innée choisie. null s'il reste un choix.
 */
export function ethnieImposee(regles, fiche) {
  const possibles = ethniesDeLaRace(regles, fiche.race_id).filter((e) => ethnieCompatible(e, fiche.magie_innee_id));
  return possibles.length === 1 ? possibles[0].id : null;
}

/**
 * Pourquoi une magie ne peut pas être la magie acquise de cette fiche (null : elle le peut) : race à une seule magie (race.mono_magie : la Lamia,
 * décision R28), même magie que l'innée, magies incompatibles (« Magie non compatible »), mono-magie (décision R15) sauf ethnie citée par la magie
 * (décision R20 : Corruption de l'Elfe Noir Charbon et du Felfe Noir).
 */
export function refusMagieAcquise(regles, fiche, magieId) {
  const innee = trouver(regles.magies, fiche.magie_innee_id);
  const acquise = trouver(regles.magies, magieId);
  if (!acquise) return 'magie inconnue';
  const race = trouver(regles.races, fiche.race_id);
  if (race?.mono_magie) return `${race.nom} : une seule magie`;
  if (innee?.id === acquise.id) return 'c’est déjà la magie innée';
  if (innee && (innee.incompatibles.includes(acquise.id) || acquise.incompatibles.includes(innee.id))) return `incompatible avec ${innee.nom}`;
  for (const m of [innee, acquise]) {
    if (m?.mono_magie && !m.ethnies_secondaires.includes(fiche.ethnie_id)) return `${m.nom} : mono-magie`;
  }
  return null;
}

/**
 * La magie acquise qui reste après un changement de race ou de magie innée (demande du propriétaire) : celle de la fiche si elle est toujours permise
 * (refusMagieAcquise), sinon aucune — incompatible avec la nouvelle innée, mono-magie, race à une seule magie.
 */
export function magieAcquiseValable(regles, fiche) {
  return fiche.magie_acquise_id && !refusMagieAcquise(regles, fiche, fiche.magie_acquise_id) ? fiche.magie_acquise_id : null;
}

/** Caractéristique qui reçoit le point de la magie innée : celle de la magie, ou celle que la fiche choisit quand la magie la laisse au choix. */
function caracteristiqueDeMagie(regles, fiche) {
  const innee = trouver(regles.magies, fiche.magie_innee_id);
  if (!innee) return null;
  return innee.caracteristique_id ?? fiche.caracteristique_magie_id ?? null;
}

/**
 * Les six caractéristiques : base saisie, croix, +1 de la magie innée (guide, étape 2), accessoire (effetsDesAccessoires : `accessoire` compté, il monte la
 * base, rogné à 4 et à la borne de la race, le +1 de la magie s'ajoute par-dessus : décision R469 (3) ; `accessoireBrut` avant), valeur, bornes de la race (v_race_carac_borne ; sans race, celles de regle_constante).
 * `croix` : les cases du joueur, seules enregistrées ; `croixArmure` : celles de l'armure portée (décision R515) ; `croixComptees` : leur somme, au plus 2,
 * que lisent les valeurs de la fiche. `croixNulles`, présent seulement quand le Mode Hyper actif écarte les croix du
 * moment (décision R528) : le nom de cet effet.
 */
export function caracteristiquesDe(regles, fiche) {
  const nulles = testsDuModeHyper(regles, fiche).sansCroix?.nom ?? null;
  const race = trouver(regles.races, fiche.race_id);
  const bonus = caracteristiqueDeMagie(regles, fiche);
  const parId = new Map((fiche.caracteristiques ?? []).map((c) => [c.caracteristique_id, c]));
  const croixPortees = effetsDeLArmurePortee(regles, fiche)?.croix ?? [];
  return regles.caracteristiques.map((k) => {
    const saisie = parId.get(k.id);
    const base = saisie ? entier(saisie.base) : null;
    const plus = bonus === k.id ? constante(regles, 'caracteristique.bonus_magie_innee') : 0;
    const [min, max] = race?.bornes[k.id] ?? [constante(regles, 'caracteristique.base_min'), constante(regles, 'caracteristique.base_max')];
    // accessoire « Caractéristique » (décision R54) : +1, sans dépasser 4 (« Ne peut dépasser 4 ») ni la borne de la race (« Ne peut dépasser les
    // limites raciales ») ; maudit, −1
    const avant = (base ?? 0) + plus;
    const accessoireBrut = sommeDesAccessoires(regles, fiche, 'caracteristique', k.id);
    const plafond = Math.min(constante(regles, 'accessoire.caracteristique_max'), max);
    const accessoire = accessoireBrut > 0 ? Math.max(0, Math.min(accessoireBrut, plafond - (base ?? 0))) : accessoireBrut;
    const croix = saisie ? entier(saisie.croix) : 0;
    const croixArmure = croixPortees.filter((x) => x.caracteristique_id === k.id).reduce((s, x) => s + x.croix, 0);
    return { id: k.id, nom: k.nom, lettre: k.lettre, base, croix, croixArmure, croixComptees: Math.min(2, croix + croixArmure), bonus: plus, accessoire, accessoireBrut, valeur: Math.max(0, avant + accessoire), min, max, ...(nulles ? { croixNulles: nulles } : {}) };
  });
}

/**
 * Les six caractéristiques de la fiche, toutes présentes (demande du propriétaire : pas de case vide, on ne peut pas choisir 0) : une valeur absente
 * part du minimum de la race (1 de manière générale, « un minimum de 1 et un maximum de 4 ») ; avec `borner`, chaque valeur est aussi ramenée dans
 * les bornes de la race (après un changement de race). Rend une nouvelle liste ; la fiche n'est pas modifiée.
 */
export function caracteristiquesCompletes(regles, fiche, { borner = false } = {}) {
  return caracteristiquesDe(regles, fiche).map((c) => ({
    caracteristique_id: c.id,
    base: borner ? Math.min(c.max, Math.max(c.min, c.base ?? c.min)) : c.base ?? c.min,
    croix: c.croix,
  }));
}

/** Total des bases et budget exact du niveau (seuil 'caracteristiques_total', décision R3). */
export function budgetCaracteristiques(regles, fiche) {
  const niveau = niveauGlobal(regles, fiche.xp);
  return {
    total: (fiche.caracteristiques ?? []).reduce((s, c) => s + entier(c.base), 0),
    attendu: ligneDeNiveau(regles, niveau).caracteristiques_total,
  };
}

/**
 * Bonus du métier de la fiche (décision R33 : « saisir un métier donnera automatiquement en aquis pour la compétence choisie. En cas de choix c'est à
 * saisir dans la fiche de personnage. +X INI donne le bonus à l'initiative. ») : un rang à une seule option compte
 * quand elle vise une compétence ou un attribut (initiative ; vitesse et vitesse de nage, décision R37) ; un rang à plusieurs compétences (« +3%
 * Diplomatie OU Intimidation ») est un choix, et seule la compétence retenue (fiche.metier_bonus) compte ; un rang en texte libre ne compte pas.
 * { metier, rangs: [{ …rang, aChoisir, retenue }], parCompetence: { competence_id: valeur } (avant le plafond : competencesDe), initiative, vitesse,
 * vitesseNage }.
 */
export function bonusDuMetier(regles, fiche) {
  const metier = trouver(regles.metiers, fiche.metier_id);
  const choisies = new Map((fiche.metier_bonus ?? []).map((c) => [entier(c.rang), c.competence_id]));
  const parCompetence = {};
  const parAttribut = { initiative: 0, vitesse: 0, vitesse_nage: 0 };
  const rangs = (metier?.bonus ?? []).map((b) => {
    const aChoisir = b.options.filter((o) => o.competence_id).length > 1;
    const retenue = b.options.length === 1
      ? (b.options[0].competence_id || b.options[0].attribut ? b.options[0] : null)
      : b.options.find((o) => o.competence_id && o.competence_id === choisies.get(b.rang)) ?? null;
    if (retenue?.competence_id) parCompetence[retenue.competence_id] = (parCompetence[retenue.competence_id] ?? 0) + entier(b.valeur);
    if (retenue?.attribut in parAttribut) parAttribut[retenue.attribut] += entier(b.valeur);
    return { ...b, aChoisir, retenue };
  });
  return { metier, rangs, parCompetence, initiative: parAttribut.initiative, vitesse: parAttribut.vitesse, vitesseNage: parAttribut.vitesse_nage };
}

/**
 * Bonus de métier choisis qui restent valables après un changement de métier (règle metier_bonus_hors_choix de v_personnage_controle) : ceux d'un rang à
 * choix du métier de la fiche, dont la compétence est une de ses options. Rend une nouvelle liste ; la fiche n'est pas modifiée.
 */
export function choixDeMetierValables(regles, fiche) {
  const metier = trouver(regles.metiers, fiche.metier_id);
  return (fiche.metier_bonus ?? []).filter((c) => {
    const rang = metier?.bonus.find((b) => b.rang === entier(c.rang));
    return Boolean(rang) && rang.options.length > 1 && rang.options.some((o) => o.competence_id && o.competence_id === c.competence_id);
  });
}

/**
 * Les trente compétences : naturel saisi, Acquis calculé (décision R104 : l'entraînement — entrainementDe —, les dons — acquisDesDons —, le métier —
 * bonusDuMetier, R33 — et l'accessoire « Compétence X » — R54 —, chacun rogné à ce que le plafond laisse, dans cet ordre : `entrainement`, `dons`,
 * `metier`, `accessoire` ; les mêmes avant le plafond : `…Brut`), plafonds (naturel : seuil du niveau ; acquis : 5 par point de la caractéristique
 * totale, le +1 de la magie innée compris — décision R41 : « 5 en volonté donnerait un max de 25 aquis » —, `plafondAcquis` ; « le plafond prévaut »,
 * R38) et score (guide, « Réussir une action » : 10 × la caractéristique + naturel + acquis ; une croix −20 %, deux croix : inutilisable, décision R19),
 * plus le bonus au jet des dons (décision R122 : « +5% à tout jet impliquant la Perception », hors acquis et hors plafond : `jet`, son détail `jetDetail`),
 * et le bonus de réussite critique de la compétence au moment présent (décision R180 : `critique`, critiqueDe ; null à deux croix).
 * `score` est celui de la fiche (tableur), sans le Mode Hyper ; `scoreDuMoment` compte la posture et les effets de test du Mode Hyper (décision R528,
 * testsDuModeHyper), que `modeHyper` détaille (null quand ils ne touchent pas la compétence) : { effet, nom, seuil (le minimum, null pour des croix seulement
 * écartées), sansMalus, avant (le score du moment sans le minimum), croix (les croix écartées), posture (le malus de posture écarté, 0 sinon) }.
 */
export function competencesDe(regles, fiche) {
  const niveau = niveauGlobal(regles, fiche.xp);
  const caracs = new Map(caracteristiquesDe(regles, fiche).map((c) => [c.id, c]));
  const parId = new Map((fiche.competences ?? []).map((c) => [c.competence_id, c]));
  const maxNaturel = ligneDeNiveau(regles, niveau).competence_naturel_max;
  const { parCompetence } = bonusDuMetier(regles, fiche);
  const posture = postureDuMoment(regles, fiche);
  const entrainement = entrainementDe(regles, fiche).parCompetence;
  const { parCompetence: dons, plafonds, jets, jetsParCompetence } = acquisDesDons(regles, fiche);
  const sourcesCritique = sourcesDuCritique(regles, fiche);
  const { auMoins, sansCroix } = testsDuModeHyper(regles, fiche);
  return regles.competences.map((k) => {
    const saisie = parId.get(k.id);
    const carac = caracs.get(k.caracteristique_id);
    const naturel = saisie ? entier(saisie.naturel) : 0;
    const utilisable = carac.croixComptees < 2;
    const malus = carac.croixComptees === 1 ? constante(regles, 'competence.croix_1_malus') : 0;
    // le plafond qu'un don relève (« Son acquis max en Social est augmenté de +20 », Mort-vivant)
    const plafondBonus = carac.base === null ? 0 : (plafonds.get(k.caracteristique_id) ?? []).reduce((t, p) => t + p.valeur, 0);
    const plafondAcquis = (carac.base === null ? 0 : carac.valeur) * constante(regles, 'competence.acquis_max_par_point_caracteristique') + plafondBonus;
    // l'Acquis se calcule (décision R104) : l'entraînement, les dons et l'armure (« +N% Compétence » lus dans leur texte), le métier (R33) et l'accessoire
    // « Compétence X » (R54), rognés au plafond de 5 par point de caractéristique (R41 ; « le plafond prévaut », R38) dans cet ordre (un arbitrage :
    // l'ordre ne change pas le total, seulement la part dite rognée) ; un accessoire maudit retire sa valeur
    let reste = plafondAcquis;
    const rogne = (v) => {
      const pris = Math.min(Math.max(0, v), Math.max(0, reste));
      reste -= pris;
      return pris;
    };
    const entrainementBrut = entrainement.get(k.id) ?? 0;
    const donsDetail = dons.get(k.id) ?? [];
    const donsBrut = donsDetail.reduce((t, d) => t + d.valeur, 0);
    const metierBrut = parCompetence[k.id] ?? 0;
    const accessoireBrut = sommeDesAccessoires(regles, fiche, 'competence', k.id);
    const entrainementCompte = rogne(entrainementBrut);
    const donsComptes = rogne(donsBrut);
    const metier = rogne(metierBrut);
    const accessoire = accessoireBrut > 0 ? rogne(accessoireBrut) : accessoireBrut;
    const acquis = entrainementCompte + donsComptes + metier + accessoire;
    // le bonus au jet d'un don (décision R122 : « +5% à tout jet impliquant la Perception » du Fenrir, « +5% à tout test d'Agilité » de l'Elfe forestier) :
    // « il s'ajoute au score sans passer par le plafond d'acquis », comme une posture ; toujours effectif (un don passif), il est dans `score`
    // (par caractéristique, R122 ; par compétence nommée, R267 (2) : « Chef résiliant » et ses trois pareils du Porte-étendard)
    const jetDetail = [...(jets.get(k.caracteristique_id) ?? []), ...(jetsParCompetence.get(k.id) ?? [])];
    const jet = jetDetail.reduce((t, d) => t + d.valeur, 0);
    const score = utilisable ? carac.valeur * constante(regles, 'competence.base_par_point_caracteristique') + naturel + acquis + malus + jet : null;
    // la posture du moment (décision R100) : un bonus au jet, pas un Acquis — `score` reste celui de la fiche (tableur), `scoreDuMoment` le compte
    const bonusPosture = bonusDePostureSurCompetence(posture, k);
    const postureDons = donsSurLeMalusDePosture(posture, k);
    // le Mode Hyper (décision R528) : les croix écartées, puis, pour un test « à 95% » sans malus possible, ni le −20 % d'une croix ni le malus net de la posture,
    // avant le minimum (scoreAuPlancher) ; à deux croix qui comptent, toujours pas de test (R19)
    const plancher = auMoins.get(k.caracteristique_id) ?? null;
    const sansMalus = Boolean(plancher?.sansMalus);
    const croix = carac.croixNulles ? 0 : carac.croixComptees;
    const malusDuMoment = croix === 1 && !sansMalus ? constante(regles, 'competence.croix_1_malus') : 0;
    const avant = croix >= 2 ? null : carac.valeur * constante(regles, 'competence.base_par_point_caracteristique') + naturel + acquis + jet + malusDuMoment
      + (sansMalus ? Math.max(0, bonusPosture) : bonusPosture);
    const scoreDuMoment = avant === null || !plancher ? avant : scoreAuPlancher(avant, plancher.valeur);
    const croixEcartees = carac.croixNulles ? carac.croixComptees : sansMalus && croix === 1 ? 1 : 0;
    const source = plancher ?? (croixEcartees ? sansCroix : null);
    const modeHyper = source && avant !== null ? {
      effet: source.effet, nom: source.nom, seuil: plancher?.valeur ?? null, sansMalus, avant, croix: croixEcartees,
      posture: sansMalus ? Math.min(0, bonusPosture) : 0,
    } : null;
    // un malus de posture écarté n'est plus montré comme compté, ni ce qu'un don en retirait (R505)
    const posturePrise = !(sansMalus && bonusPosture <= 0);
    return {
      id: k.id, nom: k.nom, caracteristique_id: k.caracteristique_id, naturel, maxNaturel, plafondAcquis, plafondBonus,
      acquis, acquisBrut: entrainementBrut + donsBrut + metierBrut + accessoireBrut,
      entrainement: entrainementCompte, entrainementBrut, dons: donsComptes, donsBrut, donsDetail, metier, metierBrut, accessoire, accessoireBrut,
      jet, jetDetail, score, posture: posturePrise ? bonusPosture : 0, postureDons: posturePrise ? postureDons : [], scoreDuMoment, modeHyper,
      critique: critiqueDe(regles, posture, k, scoreDuMoment, sourcesCritique),
    };
  });
}

/**
 * Ce que la posture du moment change au score d'une compétence (un élément de competencesDe), pour l'infobulle du score de la page (décision R100) : ce que sa
 * ligne écrit, « 60 % -10 (posture Offensif) » (`nom` : celui de la posture), puis ce que chaque don retire de son malus, « +5 Téméraire (Mage Bleu) (malus de la
 * posture diminué) » (décision R505), dit même quand il n'en reste rien. [] sans effet de la posture. `depart` : le score auquel la posture s'ajoute, celui de
 * la fiche ; lignesDuModeHyper donne le sien, sans les croix écartées.
 */
export function lignesDeLaPosture(c, nom, depart = c.score) {
  const ecrit = c.posture - c.postureDons.reduce((s, d) => s + d.valeur, 0);
  return [
    ...(ecrit ? [`${depart} % ${signeDe(ecrit)} (${nom})`] : []),
    ...c.postureDons.map((d) => `${signeDe(d.valeur)} ${d.nom} (malus de la posture diminué)`),
  ];
}

/**
 * Ce qui touche la réussite critique en permanence, hors posture et score (décisions R180 (4), R182 (3) ; « Seulement ce qui joue en permanence », R128) :
 * - les dons du personnage — de classe, passifs, les entrées obtenues du Mage Bleu comprises (donsDeClasseComptes), et de race — dont le texte écrit un bonus
 *   (`critique` des règles : lib/critique-texte.mjs#critiqueDuDon) : « (Posture X) Augmente la réussite critique de +N% » (Sci du Crit), seulement mentionné
 *   (R182 (3) : il dépend de l'arme utilisée), ou « a +N à la réussite critique » sans posture (« Science du critique », décision R505), compté ;
 * - les accessoires portés « Augmente la réussite critique de N%, peu importe le jet. » (lib/critique-texte.mjs#critiqueDeLAccessoire ; maudit : l'effet
 *   contraire, R54), comptés.
 * `contact` : les compétences des armes de contact (competencesDeContact), où un don de posture se mentionne. { dons: [{ nom, critique: { postures (absent
 * d'un don compté), valeur } }], accessoires: [{ nom, valeur }], contact }. Jamais les sorts « à la prochaine attaque », les dons actifs, l'arme utilisée, la
 * tenaille ni une situation (Q88 : (a)).
 */
export function sourcesDuCritique(regles, fiche) {
  const vus = new Set();
  const deRace = donsDeRace(regles, fiche).dons.map((d) => ({ ...d, nom: d.nom ?? d.etiquette ?? 'Don de race' }));
  const dons = [...donsDeClasseComptes(regles, fiche).map((x) => x.don), ...deRace]
    .filter((d) => d.critique && !vus.has(d.id) && vus.add(d.id));
  const accessoires = (fiche.accessoires ?? []).flatMap((a) => {
    const effet = trouver(regles.accessoires ?? [], a.accessoire_effet_id);
    return effet?.critique ? [{ nom: nomDAccessoire(a), valeur: a.maudit ? -effet.critique : effet.critique }] : [];
  });
  return { dons, accessoires, contact: competencesDeContact(regles) };
}

/**
 * Les compétences des armes de contact (décision R182 (3) : Sci du Crit « Tout jet d'attaque au corps à corps », les familles de contact de R127 et
 * R151) : celles que donnent les armes des familles `categorie` 'contact' (regles.familles_armes[].competences, lues dans arme.competence_brut, R48 ;
 * aujourd'hui Arme légère et Arme lourde), dans l'ordre de la table competence, jamais une liste écrite ici.
 */
export function competencesDeContact(regles) {
  const ids = new Set((regles.familles_armes ?? []).filter((f) => f.categorie === 'contact').flatMap((f) => f.competences ?? []));
  return regles.competences.map((k) => k.id).filter((id) => ids.has(id));
}

/**
 * Le bonus de réussite critique d'une compétence au moment présent (décision R180), null à deux croix (`scoreDuMoment` null) :
 * { base, bonus, brut, rogne, releve, plafond, plancher, plage, origines: [{ origine: 'palier' | 'posture' | 'don' | 'accessoire', nom, valeur }],
 *   mentions: [{ nom, valeur }] }.
 * - le palier, lu sur le score du moment (posture comprise : « 113 de base en offensif ça passe à 103 ») : de `critique.palier_1_score_min` (96) à
 *   `critique.palier_2_score_min` − 1 (102), `critique.palier_1_bonus` (+2) ; à partir de `critique.palier_2_score_min` (103), `critique.palier_2_bonus`
 *   (+5 au total), sans borne haute ; « sur tout jet, quelle que soit la posture » ;
 * - chaque ligne de réussite critique des postures actives qui vise la compétence (`posture.critique` : posture_critique, 'posture') ; au Mode Hyper
 *   100 %, l'Offensif et le Défensif ensemble (R172) ;
 * - chaque don qui l'écrit sans posture (« Science du critique », décision R505), sur toutes les compétences ;
 * - chaque accessoire porté, sur toutes les compétences.
 * `mentions` : chaque don de posture (Sci du Crit) dont une posture écrite est active (`posture.noms` ; au Mode Hyper 100 %, toutes), sur les compétences
 * des armes de contact (`sources.contact`) : il ne vaut qu'avec une arme de contact (décision R182 (3), Q90 : « Le mentionner seulement ») et dépend de
 * l'arme utilisée (R128) ; jamais dans le total ni le plafond.
 * `brut` : la somme des origines ; `bonus` : rogné pour que la base plus le bonus ne dépasse pas `critique.plafond` (« ne dépasse jamais 1 à 15 », base comprise,
 * « toutes sources ensemble ») et relevé pour qu'elle ne descende pas sous `critique.plancher` (décision R203, Q97 : « 1 est le plus bas possible » ; six
 * accessoires maudits à −1 % sur un score sans palier : brut −6, plage « 1 à 1 », jamais « 1 à −1 ») ; `rogne` : ce que le plafond retire ; `releve` : ce que
 * le plancher rend (R203) ; `plage` : base + bonus (« 1 à `plage` »). Toutes les valeurs viennent de regle_constante (`critique.*`), jamais écrites ici.
 */
export function critiqueDe(regles, posture, k, scoreDuMoment, sources = { dons: [], accessoires: [], contact: [] }) {
  if (scoreDuMoment === null || scoreDuMoment === undefined) return null;
  const c = (id) => constante(regles, id);
  const base = c('critique.base');
  const plafond = c('critique.plafond');
  const plancher = c('critique.plancher');
  const seuil1 = c('critique.palier_1_score_min');
  const seuil2 = c('critique.palier_2_score_min');
  const origines = [];
  if (scoreDuMoment >= seuil2) origines.push({ origine: 'palier', nom: `score de ${seuil2} % et plus`, valeur: c('critique.palier_2_bonus') });
  else if (scoreDuMoment >= seuil1) origines.push({ origine: 'palier', nom: `score de ${seuil1} à ${seuil2 - 1} %`, valeur: c('critique.palier_1_bonus') });
  for (const l of posture?.critique ?? []) {
    if (l.competences.includes(k.id)) origines.push({ origine: 'posture', nom: `posture ${l.posture}${posture.cent ? ', Mode Hyper 100 %' : ''}`, valeur: l.valeur });
  }
  for (const d of sources.dons ?? []) if (!d.critique.postures) origines.push({ origine: 'don', nom: d.nom, valeur: d.critique.valeur });
  for (const a of sources.accessoires ?? []) origines.push({ origine: 'accessoire', nom: a.nom, valeur: a.valeur });
  const contact = (sources.contact ?? []).includes(k.id);
  const mentions = (sources.dons ?? []).filter((d) => contact && d.critique.postures?.some((p) => posture?.noms?.includes(p)))
    .map((d) => ({ nom: d.nom, valeur: d.critique.valeur }));
  const brut = origines.reduce((t, o) => t + o.valeur, 0);
  const rogne = Math.max(0, brut - (plafond - base));
  // le plancher (décision R203) : la plage ne descend jamais sous « 1 à `plancher` », le bonus total y est ramené
  const releve = Math.max(0, (plancher - base) - (brut - rogne));
  const bonus = brut - rogne + releve;
  return { base, bonus, brut, rogne, releve, plafond, plancher, plage: base + bonus, origines, mentions };
}

const signeDe = (n) => (n > 0 ? `+${n}` : String(n));

/**
 * Les lignes de l'infobulle du score d'une compétence que le Mode Hyper touche (competencesDe : `c.modeHyper` ; décision R528) : l'effet et ce qu'il fait (le
 * score sans le minimum, quand le minimum le relève), ce qui compte avant le minimum (les bonus au jet, la posture et le don qui en diminue le malus), puis
 * chaque malus écarté, dit « non compté ». Seuls la croix et le malus de posture sont écartés : un accessoire maudit (R54) est déjà dans l'acquis, et y reste.
 * `posture` : le nom de la posture du moment.
 */
export function lignesDuModeHyper(c, posture) {
  const m = c.modeHyper;
  return [
    m.seuil === null ? `${m.nom} : aucune croix ne compte`
      : `${m.nom} : ${m.seuil} % au moins${m.sansMalus ? ', sans croix ni malus de posture' : ''}${m.avant < m.seuil ? ` (${m.avant} % sans ce minimum)` : ''}`,
    ...c.jetDetail.map((d) => `${signeDe(d.valeur)} ${d.nom} (bonus au jet, hors acquis)`),
    ...lignesDeLaPosture(c, posture, m.avant - c.posture),
    ...(m.croix ? [`Non compté : ${m.croix} croix`] : []),
    ...(m.posture ? [`Non compté : ${signeDe(m.posture)} % (${posture})`] : []),
  ];
}

/**
 * Les lignes de l'infobulle du score sur la réussite critique (décision R180 (4) : « elle affiche le bonus de critique dès qu'il n'est pas nul, quelle
 * que soit sa provenance ») : le total et la plage (« Réussite critique : +10 % (1 à 15) »), une ligne par origine (« +5 % (posture Offensif) »), le
 * plafond quand il rogne, le plancher quand il relève (décision R203 : « Plancher : -6 % ramené à -4 % (jamais moins de 1 à 1) »), puis chaque don de posture mentionné, hors du total (décision R182 (3) : « Sci du Crit : +5 % avec une arme de contact (non
 * compté) ») ; [] sans bonus ni mention (ou à deux croix).
 */
export function lignesDuCritique(critique) {
  if (!critique) return [];
  const mentions = (critique.mentions ?? []).map((m) => `${m.nom} : ${signeDe(m.valeur)} % avec une arme de contact (non compté)`);
  if (critique.bonus === 0) return mentions;
  return [
    `Réussite critique : ${signeDe(critique.bonus)} % (1 à ${critique.plage})`,
    ...critique.origines.map((o) => `${signeDe(o.valeur)} % (${o.nom})`),
    ...(critique.rogne > 0
      ? [`Plafond : ${signeDe(critique.brut)} % ramené à ${signeDe(critique.bonus)} % (jamais plus de 1 à ${critique.plafond})`] : []),
    ...(critique.releve > 0
      ? [`Plancher : ${signeDe(critique.brut)} % ramené à ${signeDe(critique.bonus)} % (jamais moins de 1 à ${critique.plancher})`] : []),
    ...mentions,
  ];
}

/**
 * La réussite critique montrée à côté du score d'une compétence (demande du propriétaire, 2026-12-06 : « le %T de réussite critique si ce dernier est
 * strictement supérieur au 5 de base ») : `plage` (« 1 à N ») quand elle dépasse `critique.base`, sinon null (ni bonus, ni deux croix).
 */
export function critiqueAffichee(critique) {
  return critique && critique.plage > critique.base ? critique.plage : null;
}

/**
 * L'entraînement de la fiche (décision R104 : des lignes, chacune une compétence et ses points, de 0 à 10, ou un texte libre) : { lignes (dans
 * l'ordre), parCompetence: Map(competence_id → points), competences (le nombre de compétences montées : au-dessus de 0), max (entrainement.competences_max : 15),
 * valeurMax (entrainement.bonus_max_pct : 10) }. Les points comptent dans l'Acquis (competencesDe) ; au-delà des limites, signalés (contrôle).
 */
export function entrainementDe(regles, fiche) {
  const lignes = [...(fiche.entrainements ?? [])].sort((a, b) => entier(a.rang) - entier(b.rang));
  const parCompetence = new Map();
  for (const l of lignes) if (l.competence_id) parCompetence.set(l.competence_id, (parCompetence.get(l.competence_id) ?? 0) + Math.max(0, entier(l.valeur)));
  // « Vous ne pouvez monter que 15 compétences maximum » : une compétence à 0 n'est pas montée (comme la règle entrainement_competences de la vue)
  return {
    lignes, parCompetence, competences: [...parCompetence.values()].filter((v) => v > 0).length,
    max: constante(regles, 'entrainement.competences_max'), valeurMax: constante(regles, 'entrainement.bonus_max_pct'),
  };
}

/**
 * Les lignes de l'entraînement à enregistrer (personnage_entrainement) : un texte non vide, ou une compétence (deux lignes de la même compétence n'en font
 * qu'une, à la place de la première, leurs points additionnés comme entrainementDe les compte) ; rangées de 1 à N dans l'ordre.
 */
export function entrainementsAEnregistrer(fiche) {
  const lignes = [];
  const parCompetence = new Map();
  for (const l of [...(fiche.entrainements ?? [])].sort((a, b) => entier(a.rang) - entier(b.rang))) {
    if (l.competence_id) {
      const deja = parCompetence.get(l.competence_id);
      if (deja) deja.valeur += Math.max(0, entier(l.valeur));
      else {
        const ligne = { competence_id: l.competence_id, valeur: Math.max(0, entier(l.valeur)), texte: null };
        parCompetence.set(l.competence_id, ligne);
        lignes.push(ligne);
      }
    } else if (String(l.texte ?? '').trim()) lignes.push({ competence_id: null, valeur: null, texte: l.texte });
  }
  return lignes.map((l, i) => ({ rang: i + 1, ...l }));
}

/**
 * Les bonus d'acquis écrits dans les dons débloqués de la fiche (décision R104, réponse « Lus dans les dons » : lib/acquis-texte.mjs) — dons de classe
 * passifs (donsAcquis ; guide « Capacités/Dons » : « Passif : Don qui est toujours effectif », un don actif se déclare), dons de race de son ethnie et
 * la ligne de son ethnie dans le tableau de la race (donsDeRace : « Bonus compétence » du Drakos) — et dans l'effet de l'armure portée (« Les bonus de
 * race/classe/don/équipement vont dans la case Acquis », guide « Fiche de personnage : Compétences » ; une armure de base seulement : l'armure élémentaire
 * qu'une pièce élémentaire en a faite n'a plus rien d'elle, décisions R99, R165 (1), et ses effets n'écrivent aucun acquis ; une armure à cran uni tombée
 * à 0 n'en donne plus aucun : décisions R157, R158, armureCassee, raison 'armure_cassee') :
 * { parCompetence: Map(competence_id → [{ nom, valeur }]), plafonds: Map(caracteristique_id → [{ nom, valeur }])
 * (« Son acquis max en Social est augmenté de +20 »), jets: Map(caracteristique_id → [{ nom, valeur }]) (« +5% à tout jet impliquant la Perception » :
 * un bonus au jet de chaque compétence de la caractéristique, hors acquis et hors plafond, décision R122 : competencesDe), jetsParCompetence:
 * Map(competence_id → [{ nom, valeur }]) (« les alliés ont un bonus de 5% à tous les jets de calme, vigueur et fermeté », décision R267 (2) : le même bonus
 * au jet, d'une compétence nommée), artisanat: [{ nom, valeur }]
 * (« +10% à tous les tests d'artisanat » : la compétence d'artisanat du métier, décision R123 : artisanatDe), choix, nonComptes: [{ nom, valeur, raison,
 * texte }] }. Un bonus « X ou Y » ou « pour les compétences d'arme » (R120) est un choix (personnage_acquis_choix : source = le don, rang = le rang du
 * choix dans son texte) : { source, rang, nom, valeur, options, choisi, fait } ; « choisir 2 sur les 3 » (R121), autant de choix que le texte le dit, à
 * des rangs qui se suivent, chacun avec `numero` (1, 2…), `sur` (leur nombre) et `exclues` (les compétences prises par les autres : deux compétences
 * différentes ; une compétence déjà prise par un choix d'avant ne compte pas) ; « à répartir au choix », une répartition : { source, rang, nom, valeur,
 * repartition: true, parts: [{ competence_id, valeur }], reste, fait } (les points où le joueur veut, leur somme au plus le bonus, dans l'ordre de la
 * fiche). « De la compétence de l'arme choisie » (décisions R119, R152) est un choix d'arme : { source, rang, nom, valeur, arme: true, familles,
 * maitrise, classe, arme_famille_id, options, deduite, choisi, fait } — l'arme est la famille choisie pour la maîtrise au choix de la classe du don
 * (`arme_famille_id` : son point 1 dans maitrise_choix, familleDeLaMaitriseAuChoix ; `maitrise` : la source de cette ligne, `classe` : le nom de la
 * classe ; `familles` : ses options, armeAuChoixDeLaClasse), jamais choisie ici ; tant qu'elle n'est pas posée, le bonus attend (`arme_famille_id` null,
 * `options` vide) ; puis la compétence (`options` : celles de la famille ; une seule : déduite, `deduite`, rien d'enregistré) ; une classe sans maîtrise
 * au choix qui se lise (aucune, plusieurs, ou un « sauf » qui ne nomme aucune famille), un don de race ou une armure : listé dans `nonComptes` (raison
 * 'arme_choisie').
 * « 5% parmi les autres » (Drakos orange, décision R124) arrive en « X ou Y » : les compétences des autres lignes du tableau (lib/fiche-regles.mjs).
 * Tant qu'un choix n'est pas fait, il ne compte pas ; une répartition compte ce qui est réparti. Un bonus d'artisanat sans compétence d'artisanat
 * (sans métier, ou un métier sans artisanat) ne compte nulle part : listé dans `nonComptes` (raison 'sans_artisanat').
 */
export function acquisDesDons(regles, fiche) {
  const parCompetence = new Map();
  const choix = [];
  const nonComptes = [];
  const ajouter = (id, nom, valeur) => {
    if (!parCompetence.has(id)) parCompetence.set(id, []);
    parCompetence.get(id).push({ nom, valeur });
  };
  const plafonds = new Map();
  const jets = new Map();
  const jetsParCompetence = new Map();
  const artisanat = [];
  const competences = new Set(regles.competences.map((k) => k.id));
  const sansArtisanat = !trouver(regles.metiers ?? [], fiche.metier_id)?.artisanat;
  const race = donsDeRace(regles, fiche);
  const portee = armureDeLaFiche(regles, fiche);
  const armure = portee && !portee.elementaire ? portee.armure : null;
  const sources = [
    ...donsAcquis(regles, fiche).flatMap((c) => c.dons.filter((d) => d.type === 'passif').map((d) => ({ id: d.id, nom: `${d.nom} (${c.classe.nom})`, acquis: d.acquis, classe: c.classe }))),
    ...race.dons.map((d) => ({ id: d.id, nom: d.nom ?? d.etiquette ?? 'Don de race', acquis: d.acquis })),
    ...(race.tableau ? [{ id: sourceDuTableau(fiche), nom: race.tableau.titre ?? 'Selon l’ethnie', acquis: race.tableau.acquis }] : []),
    ...(armure ? [{ id: armure.id, nom: `${armure.nom} (armure)`, acquis: armure.acquis, cassee: armureCassee(regles, fiche) }] : []),
  ];
  for (const source of sources) {
    let rang = 0;
    for (const b of source.acquis ?? []) {
      // décisions R157, R158 : une armure à cran de solidité uni tombée à 0 ne donne plus aucun de ses effets (« Le bonus ne marche plus tant que l'armure
      // n'est pas réparée ») — valeurs, choix, plafonds, jets, artisanat ; le choix enregistré reste (acquisChoixValables) et recompte une fois réparée
      if (source.cassee) nonComptes.push({ nom: source.nom, valeur: b.valeur ?? b.plafond, raison: 'armure_cassee', texte: b.texte ?? null });
      else if (b.plafond) {
        if (!plafonds.has(b.caracteristique_id)) plafonds.set(b.caracteristique_id, []);
        plafonds.get(b.caracteristique_id).push({ nom: source.nom, valeur: b.plafond });
      } else if (b.raison) nonComptes.push({ nom: source.nom, valeur: b.valeur, raison: b.raison, texte: b.texte });
      else if (b.jet) {
        // décision R122 : « +5% à tout jet impliquant la Perception » (Fenrir, « Sens canin »), « +5% à tout test d'Agilité » (Elfe forestier) : un bonus
        // au jet, ajouté au score de chaque compétence de la caractéristique (competencesDe), pas un acquis
        if (!jets.has(b.jet)) jets.set(b.jet, []);
        jets.get(b.jet).push({ nom: source.nom, valeur: b.valeur });
      } else if (b.jet_competence) {
        // décision R267 (2) : « Tant qu'il est debout, les alliés ont un bonus de 5% à tous les jets de … » (Chef résiliant, agile, fort, malin du Porte-étendard,
        // qui compte parmi ses alliés, R254 (2)) : un bonus au jet de cette compétence, hors acquis, comme un bonus qui joue tout le temps
        if (!jetsParCompetence.has(b.jet_competence)) jetsParCompetence.set(b.jet_competence, []);
        jetsParCompetence.get(b.jet_competence).push({ nom: source.nom, valeur: b.valeur });
      } else if (b.artisanat) {
        // décision R123 : « +5% à chaque test lié à l'artisanat » (Nain, Londolor ouest), « +10% à tous les tests d'artisanat » (Elfe noir, Sang purifié) :
        // « Les test d'artisanat dépendent du métier » : la compétence d'artisanat du métier (artisanatDe) ; sans elle, rien
        if (sansArtisanat) nonComptes.push({ nom: source.nom, valeur: b.valeur, raison: 'sans_artisanat', texte: b.texte ?? null });
        else artisanat.push({ nom: source.nom, valeur: b.valeur });
      } else if (b.arme) {
        // décision R119 : « La classe choisi une maîtrise pour une arme. C'est cette arme qui détermine le bonus. En cas d'arme qui peu tout aussi bien
        // avoir des armes lourdes et légère, ça reste au choix. » ; décision R152 (« Un seul choix ») : l'arme est la famille choisie pour la maîtrise au
        // choix de la classe du don (son point 1 dans maitrise_choix), sans autre choix de famille ; puis sa compétence (R48 ; la famille Arc : Arc ou Arme
        // légère, R126), déduite quand la famille n'en a qu'une, au choix sinon (gardée d'une famille à l'autre quand la nouvelle l'offre). Tant que la
        // maîtrise au choix n'est pas posée, le bonus attend. Le choix a son rang dans le texte, qu'il se fasse ou non.
        rang += 1;
        const ligne = ligneAuChoixDeLaClasse(source.classe);
        const familles = armeAuChoixDeLaClasse(source.classe);
        if (!familles) {
          nonComptes.push({ nom: source.nom, valeur: b.valeur, raison: 'arme_choisie', texte: b.texte ?? null });
          continue;
        }
        const familleId = familleDeLaMaitriseAuChoix(fiche, ligne);
        const options = familleId ? trouver(regles.familles_armes, familleId)?.competences ?? [] : [];
        const note = (fiche.acquis_choix ?? []).find((x) => x.source === source.id && entier(x.rang) === rang && options.includes(x.competence_id)) ?? null;
        const choisi = options.length === 1 ? options[0] : note?.competence_id ?? null;
        choix.push({
          source: source.id, rang, nom: source.nom, valeur: b.valeur, arme: true, familles, maitrise: ligne.source, classe: source.classe.nom,
          arme_famille_id: familleId, options, deduite: options.length === 1, choisi, fait: Boolean(choisi),
        });
        if (choisi) ajouter(choisi, source.nom, b.valeur);
      } else if (b.choix && entier(b.nombre) > 1) {
        // « choisir 2 sur les 3 » (décision R121, Moine Templier : « C'est donc 2 options sur les 4 ») : un choix par compétence, à des rangs qui se suivent,
        // deux compétences différentes (une compétence déjà prise par un choix d'avant n'est pas retenue)
        const groupe = [];
        for (let numero = 1; numero <= entier(b.nombre); numero += 1) {
          rang += 1;
          const notes = (fiche.acquis_choix ?? []).filter((x) => x.source === source.id && entier(x.rang) === rang);
          const fait = notes.find((x) => b.choix.includes(x.competence_id) && !groupe.some((c) => c.choisi === x.competence_id));
          const c = { source: source.id, rang, nom: source.nom, valeur: b.valeur, options: b.choix, choisi: fait?.competence_id ?? null, fait: Boolean(fait), numero, sur: entier(b.nombre) };
          groupe.push(c);
          if (fait) ajouter(fait.competence_id, source.nom, b.valeur);
        }
        for (const c of groupe) choix.push({ ...c, exclues: groupe.filter((y) => y !== c && y.choisi).map((y) => y.choisi) });
      } else if (b.choix || b.repartir) {
        rang += 1;
        const notes = (fiche.acquis_choix ?? []).filter((x) => x.source === source.id && entier(x.rang) === rang);
        if (b.choix) {
          const fait = notes.find((x) => b.choix.includes(x.competence_id));
          choix.push({ source: source.id, rang, nom: source.nom, valeur: b.valeur, options: b.choix, choisi: fait?.competence_id ?? null, fait: Boolean(fait) });
          if (fait) ajouter(fait.competence_id, source.nom, b.valeur);
        } else {
          let reste = b.valeur;
          const parts = [];
          for (const x of notes) {
            const v = Math.min(entier(x.valeur), reste);
            if (!competences.has(x.competence_id) || v < 1 || parts.some((y) => y.competence_id === x.competence_id)) continue;
            parts.push({ competence_id: x.competence_id, valeur: v });
            reste -= v;
            ajouter(x.competence_id, source.nom, v);
          }
          choix.push({ source: source.id, rang, nom: source.nom, valeur: b.valeur, repartition: true, parts, reste, fait: reste === 0 });
        }
      } else ajouter(b.competence_id, source.nom, b.valeur);
    }
  }
  return { parCompetence, plafonds, jets, jetsParCompetence, artisanat, choix, nonComptes };
}

/**
 * Les choix d'acquis des dons et de l'armure de la fiche (acquisDesDons(…).choix), ceux d'une armure cassée compris (décisions R157, R158 :
 * armureCassee) : lus comme si elle était réparée, ils sont gardés (enregistrés, exportés) et recomptent dès qu'elle l'est.
 */
export function acquisChoixGardes(regles, fiche) {
  return acquisDesDons(regles, armureCassee(regles, fiche) ? { ...fiche, armure_parties: [] } : fiche).choix;
}

/**
 * Les choix d'acquis de la fiche qui restent valables (un don débloqué, le même rang, une option de son texte, des points répartis) : ceux qu'on enregistre.
 * Un choix d'arme (décisions R119, R152) : sa compétence quand la famille de la maîtrise au choix en offre plusieurs et qu'elle est choisie ; déduite (une
 * seule compétence), rien ne s'enregistre ; la famille n'est jamais enregistrée ici (personnage_acquis_choix n'a plus arme_famille_id, migration 0076 :
 * elle est le choix de maîtrise, maitrise_choix).
 * Les choix d'une armure cassée (décisions R157, R158) sont gardés : acquisChoixGardes.
 */
export function acquisChoixValables(regles, fiche) {
  return acquisChoixGardes(regles, fiche).flatMap((c) => (c.repartition
    ? c.parts.map((x) => ({ source: c.source, rang: c.rang, competence_id: x.competence_id, valeur: x.valeur }))
    : c.choisi && !c.deduite ? [{ source: c.source, rang: c.rang, competence_id: c.choisi, valeur: null }] : []));
}

/** La fiche après le choix de `competenceId` (null : retiré) pour le choix d'acquis (`source`, `rang`) : { acquis_choix }. */
export function acquisApresChoix(fiche, source, rang, competenceId) {
  const autres = (fiche.acquis_choix ?? []).filter((x) => !(x.source === source && entier(x.rang) === rang));
  return { acquis_choix: competenceId ? [...autres, { source, rang, competence_id: competenceId, valeur: null }] : autres };
}

/**
 * La ligne `au_choix` de classe_maitrise_arme d'une classe (regles.classes[].maitrises[], avec sa source et ses parts) quand la classe en a une seule ;
 * null sinon (aucune, plusieurs : laquelle ?). C'est la ligne que suivent « l'arme choisie » (R119, R152) et « l'arme déterminée avant » (R151).
 */
export function ligneAuChoixDeLaClasse(classe) {
  const lignes = (classe?.maitrises ?? []).filter((m) => m.au_choix);
  return lignes.length === 1 ? lignes[0] : null;
}

/**
 * Les familles d'armes de la maîtrise au choix d'une classe (décision R119 : « La classe choisi une maîtrise pour une arme ») : celles de sa ligne
 * `au_choix` de classe_maitrise_arme (sa catégorie, R127, sans la famille de son « sauf », R138 : lib/maitrise-arme.mjs#famillesAuChoix), quand la
 * classe en a une seule et qu'elle se lit ; null sinon (aucune, plusieurs : laquelle ? ; un « sauf » qui ne nomme aucune famille).
 */
export function armeAuChoixDeLaClasse(classe) {
  return ligneAuChoixDeLaClasse(classe)?.au_choix.familles?.length ? ligneAuChoixDeLaClasse(classe).au_choix.familles : null;
}

/**
 * La famille choisie pour une ligne `au_choix` de classe (décisions R151, R152) : le point 1 de sa part à choisir dans maitrise_choix, quand c'est une
 * de ses options (un choix hors de la liste ne compte pas, comme dans v_personnage_maitrise_arme) ; null sinon, ou sans ligne.
 */
export function familleDeLaMaitriseAuChoix(fiche, ligne) {
  const part = (ligne?.parts ?? []).find((p) => p.genre === 'choix');
  if (!part) return null;
  return (fiche.maitrise_choix ?? []).find((x) => x.source === ligne.source && entier(x.rang) === 1 && part.options.includes(x.arme_famille_id))?.arme_famille_id ?? null;
}

/** La source des choix de la ligne de l'ethnie dans le tableau de dons de la race (« Écaille draconique » du Drakos) : celle de personnage_acquis_choix et de personnage_resistance_choix. */
export const sourceDuTableau = (fiche) => `${fiche.race_id}#tableau:${fiche.ethnie_id}`;

/**
 * Les résistances au choix de la fiche qui restent valables (décision R124 : une ligne du tableau de la race de la fiche, son ethnie, le même rang, une
 * de ses options ; décision R137 : un don débloqué qui laisse une magie au choix, une de ses options ; décision R505 : une vulnérabilité de la magie
 * innée) : celles qu'on enregistre (personnage_resistance_choix : `etat_id`, ou `magie_id` pour une magie) ; un choix devenu sans effet (une autre ethnie,
 * une autre race, un don qui n'est plus débloqué, une autre magie innée qui n'a pas cette vulnérabilité) part.
 */
export function resistanceChoixValables(regles, fiche) {
  return resistancesDe(regles, fiche, { avecLaPosture: false }).aChoisir.filter((c) => c.fait)
    .map((c) => ({ source: c.source, rang: c.rang, [c.magie ? 'magie_id' : 'etat_id']: c.choisi }));
}

/**
 * La fiche après le choix `id` (null : retiré) pour la résistance au choix (`source`, `rang`) : une altération d'état (R124), ou une magie quand `magie`
 * est vrai (R137). { resistance_choix }.
 */
export function resistanceApresChoix(fiche, source, rang, id, magie = false) {
  const autres = (fiche.resistance_choix ?? []).filter((x) => !(x.source === source && entier(x.rang) === rang));
  return { resistance_choix: id ? [...autres, { source, rang, [magie ? 'magie_id' : 'etat_id']: id }] : autres };
}

/** La fiche après la répartition `parts` ([{ competence_id, valeur }], dans l'ordre ; une part sans compétence ou à 0 est retirée) du choix (`source`, `rang`). */
export function acquisApresRepartition(fiche, source, rang, parts) {
  const autres = (fiche.acquis_choix ?? []).filter((x) => !(x.source === source && entier(x.rang) === rang));
  const gardees = parts.filter((x) => x.competence_id && entier(x.valeur) >= 1).map((x) => ({ source, rang, competence_id: x.competence_id, valeur: entier(x.valeur) }));
  return { acquis_choix: [...autres, ...gardees] };
}

/**
 * Compétence d'artisanat du métier de la fiche (décision R34 : « une case caractéristiques qui assigne sa compétence d'artisanat comme étant l'ensemble de
 * ses 2 caractéristiques », « un Sculpteur avec 3 de force et 2 en intelligence a une compétence de 3*10 + 2*10 = 50% ») : 10 × chacune des deux
 * caractéristiques du métier (constante metier.artisanat_par_point_caracteristique), avec leur valeur (le +1 de la magie innée compris, comme le score
 * d'une compétence). Croix (décision R39 : « réduction de 20% aussi (fait comme -2 à la carac) ») : comme pour une compétence (R19, formule de la fiche
 * auto), une caractéristique à une croix retire 20 (constante competence.croix_1_malus), une caractéristique à deux croix rend la compétence
 * inutilisable. Les bonus d'artisanat des dons s'y ajoutent (décision R123 : « +5% à chaque test lié à l'artisanat » du Nain Londolor ouest, « +10% à
 * tous les tests d'artisanat » de l'Elfe noir Sang purifié ; « Les test d'artisanat dépendent du métier » : acquisDesDons, `bonus` [{ nom, valeur }]).
 * null sans métier ou sans artisanat ; `score` null quand le métier n'a pas ses deux caractéristiques, ou qu'elle est inutilisable.
 */
export function artisanatDe(regles, fiche) {
  const metier = trouver(regles.metiers, fiche.metier_id);
  if (!metier?.artisanat) return null;
  const caracs = caracteristiquesDe(regles, fiche);
  const par = constante(regles, 'metier.artisanat_par_point_caracteristique');
  const malusCroix = constante(regles, 'competence.croix_1_malus');
  const bonus = acquisDesDons(regles, fiche).artisanat;
  const desCaracs = metier.artisanat.caracteristiques.map((id) => caracs.find((c) => c.id === id)).filter(Boolean);
  const calculer = (croixDe) => {
    const parts = desCaracs.map((c) => ({ c, croix: croixDe(c) }))
      .map(({ c, croix }) => ({ id: c.id, nom: c.nom, valeur: c.valeur, croix, malus: croix >= 1 ? malusCroix : 0, points: c.valeur * par + (croix >= 1 ? malusCroix : 0) }));
    const inutilisable = parts.some((c) => c.croix >= 2);
    return {
      caracteristiques: parts, inutilisable,
      score: parts.length === 2 && !inutilisable ? parts[0].points + parts[1].points + bonus.reduce((t, b) => t + b.valeur, 0) : null,
    };
  };
  // `duMoment` : le même calcul sans les croix que le Mode Hyper actif écarte (décision R528), null quand il n'y change rien ; les champs de la fiche
  // (tableur) restent sans le Mode Hyper
  const ecartees = desCaracs.find((c) => c.croixNulles && c.croixComptees > 0);
  return {
    texte: metier.artisanat.texte, bonus, ...calculer((c) => c.croixComptees),
    duMoment: ecartees ? { ...calculer((c) => (c.croixNulles ? 0 : c.croixComptees)), nom: ecartees.croixNulles } : null,
  };
}

/** Un objet de départ tel qu'écrit, pour l'inventaire : « Crochet (x3) » → { nom: 'Crochet', quantite: 3 } ; sans « (xN) », une unité. */
export function objetDInventaire(texte) {
  const brut = String(texte ?? '').trim();
  const m = /^(.*?)\s*\(x(\d+)\)$/i.exec(brut);
  return m && m[1] ? { nom: m[1], quantite: Number(m[2]) } : { nom: brut, quantite: 1 };
}

/** Objets de départ d'un métier (décision R35), par rang : [{ rang, options: [{ texte, nom, quantite }] }] ; plusieurs options = un choix. */
export function objetsDuMetier(regles, metierId) {
  return (trouver(regles.metiers, metierId)?.objets ?? []).map((r) => ({ rang: r.rang, options: r.options.map((t) => ({ texte: t, ...objetDInventaire(t) })) }));
}

// rattaché à la ressource du même nom, sans égard aux majuscules : les classes écrivent « breuvage immonde », le catalogue « Breuvage immonde »
const ligneDInventaire = (regles, objet) => ({
  nom: objet.nom, quantite: objet.quantite,
  ressource_id: (regles.ressources ?? []).find((r) => r.nom.toLowerCase() === objet.nom.toLowerCase())?.id ?? null,
});
const memeObjet = (ligne, objet) => String(ligne.nom ?? '').trim() === objet.nom && entier(ligne.quantite) === objet.quantite;
const renumeroter = (inventaire) => inventaire.map((o, i) => ({ ...o, rang: i + 1 }));

/**
 * L'inventaire après un changement de métier (décision R35 : « équipement supplémentaire ajoute un "objet de départ" à la création du personnage ») :
 * les objets de départ de l'ancien métier encore là tels quels (même nom, même quantité) sont retirés, ceux du nouveau ajoutés ; un objet à choisir
 * (« Pelle OU faucille ») attend le choix (choisirObjetDeMetier). Rend une nouvelle liste ; la fiche n'est pas modifiée.
 */
export function inventaireSelonLeMetier(regles, fiche, ancienMetierId) {
  const inventaire = [...(fiche.inventaire ?? [])];
  for (const r of objetsDuMetier(regles, ancienMetierId)) {
    for (const o of r.options) {
      const i = inventaire.findIndex((l) => memeObjet(l, o));
      if (i >= 0) inventaire.splice(i, 1);
    }
  }
  for (const r of objetsDuMetier(regles, fiche.metier_id)) if (r.options.length === 1) inventaire.push(ligneDInventaire(regles, r.options[0]));
  return renumeroter(inventaire);
}

/** L'option d'un objet à choisir que l'inventaire contient (index dans r.options), ou -1. */
export const objetChoisi = (fiche, rangDObjet) => rangDObjet.options.findIndex((o) => (fiche.inventaire ?? []).some((l) => memeObjet(l, o)));

/** L'inventaire où l'objet à choisir `rang` du métier de la fiche est l'option `index` : les autres options de ce rang en sont retirées. */
export function choisirObjetDeMetier(regles, fiche, rang, index) {
  const r = objetsDuMetier(regles, fiche.metier_id).find((x) => x.rang === rang);
  if (!r || !r.options[index]) return renumeroter([...(fiche.inventaire ?? [])]);
  const inventaire = (fiche.inventaire ?? []).filter((l) => !r.options.some((o, j) => j !== index && memeObjet(l, o)));
  if (!inventaire.some((l) => memeObjet(l, r.options[index]))) inventaire.push(ligneDInventaire(regles, r.options[index]));
  return renumeroter(inventaire);
}

/** Les classes avec lesquelles le personnage commence : une seule, ou les deux d'un bi-classé (la seconde d'un mono-classé vient au niveau 11, R2). */
const classesDeDepart = (regles, fiche) => (fiche.mode_classe === 'bi' ? [1, 2] : [1])
  .map((rang) => trouver(regles.classes, (fiche.classes ?? []).find((c) => c.rang === rang)?.classe_id)).filter(Boolean);

/** Les objets de départ de ces classes, chacun avec sa ligne de l'inventaire (`ligne`, -1 sans elle) et l'option prise ; une ligne ne sert qu'une fois. */
function objetsDansLInventaire(classes, inventaire) {
  const libres = new Set(inventaire.keys());
  return classes.flatMap((classe) => (classe.objets ?? []).map((r) => {
    const options = r.options.map((t) => ({ texte: t, ...objetDInventaire(t) }));
    const ligne = [...libres].find((i) => options.some((o) => memeObjet(inventaire[i], o))) ?? -1;
    libres.delete(ligne);
    return { classe, rang: r.rang, options, ligne, choisie: ligne < 0 ? -1 : options.findIndex((o) => memeObjet(inventaire[ligne], o)) };
  }));
}

/**
 * Objets de départ de la classe (guide, « Inventaire (Sac à dos) » : « L'inventaire de départ est déterminé par la Classe […]. Si jamais vous commencez avec
 * 2 classes, prenez 5 objets parmi les 10 disponibles. »). `maximum` : autant qu'une seule classe en donne (5) ; `choisie` : l'option que l'inventaire
 * contient, ou -1. { maximum, pris, objets: [{ classe, rang, options: [{ texte, nom, quantite }], ligne, choisie }] }.
 */
export function objetsDesClasses(regles, fiche) {
  const classes = classesDeDepart(regles, fiche);
  const objets = objetsDansLInventaire(classes, fiche.inventaire ?? []);
  return { maximum: Math.max(0, ...classes.map((c) => c.objets?.length ?? 0)), pris: objets.filter((o) => o.choisie >= 0).length, objets };
}

/**
 * L'inventaire après un changement de classe ou de « Bi-classé », comme pour un métier (inventaireSelonLeMetier) : les objets d'une classe qui n'est plus
 * une classe de départ, encore là tels quels, sont retirés ; ceux d'une nouvelle classe unique sont ajoutés, sauf un objet au choix. Un bi-classé prend les
 * siens lui-même (prendreObjetDeClasse). `avant` : la fiche d'avant ({ classes, mode_classe }). La fiche n'est pas modifiée.
 */
export function inventaireSelonLesClasses(regles, fiche, avant) {
  const inventaire = fiche.inventaire ?? [];
  const anciennes = classesDeDepart(regles, avant);
  const nouvelles = classesDeDepart(regles, fiche);
  const parties = anciennes.filter((c) => !nouvelles.includes(c));
  // les classes gardées d'abord : un objet que les deux donnent leur reste
  const retirees = new Set(objetsDansLInventaire([...anciennes.filter((c) => nouvelles.includes(c)), ...parties], inventaire)
    .filter((o) => o.ligne >= 0 && parties.includes(o.classe)).map((o) => o.ligne));
  const ajoutes = fiche.mode_classe === 'bi' ? [] : nouvelles.filter((c) => !anciennes.includes(c))
    .flatMap((c) => c.objets ?? []).filter((r) => r.options.length === 1).map((r) => ligneDInventaire(regles, objetDInventaire(r.options[0])));
  if (!retirees.size && !ajoutes.length) return inventaire;
  return renumeroter([...inventaire.filter((_, i) => !retirees.has(i)), ...ajoutes]);
}

/** L'inventaire où l'on prend l'option `index` de l'objet `rang` de cette classe de départ, ou la rend si elle est déjà prise ; au maximum, rien de plus. */
export function prendreObjetDeClasse(regles, fiche, classeId, rang, index) {
  const inventaire = fiche.inventaire ?? [];
  const { maximum, pris, objets } = objetsDesClasses(regles, fiche);
  const objet = objets.find((o) => o.classe.id === classeId && o.rang === rang);
  if (!objet?.options[index] || (objet.choisie < 0 && pris >= maximum)) return renumeroter(inventaire);
  const sansLui = inventaire.filter((_, i) => i !== objet.ligne);
  return renumeroter(objet.choisie === index ? sansLui : [...sansLui, ligneDInventaire(regles, objet.options[index])]);
}

// ------------------------------------------------------------------ inventaire et ceinture (décisions R88, R89)

/**
 * Emplacements de l'inventaire à une Force donnée (décision R88 : « La Force donne la place », sans sac à choisir) : une colonne =
 * inventaire.lignes_par_colonne lignes (la grille de la fiche auto) ; jusqu'à Force 1, les inventaire.colonnes_de_depart colonnes du sac normal (24) ;
 * à Force 2, 3, 4, ces emplacements plus inventaire.emplacements_force_N (le Grand, le Super, le Méga sac du guide : +4, +8, +12) ; à partir de
 * inventaire.force_tout_l_inventaire, « tout l'inventaire », inventaire.colonnes_max colonnes (48).
 */
export function emplacementsSelonLaForce(regles, force) {
  const lignes = constante(regles, 'inventaire.lignes_par_colonne');
  if (force >= constante(regles, 'inventaire.force_tout_l_inventaire')) return constante(regles, 'inventaire.colonnes_max') * lignes;
  let bonus = 0;
  for (let f = 2; f <= force; f += 1) if (regles.constantes[`inventaire.emplacements_force_${f}`] !== undefined) bonus = constante(regles, `inventaire.emplacements_force_${f}`);
  return constante(regles, 'inventaire.colonnes_de_depart') * lignes + bonus;
}

/**
 * Le don débloqué qui donne n'importe quel sac quelle que soit la Force (« Permet d'utiliser n'importe quel sac quels que soient la Force ou les
 * malus », Mercenaire « Organisé » : dons[].sac_sans_force, lib/ceinture-texte.mjs) : { nom, force }, où force est la Force dont le sac compte alors
 * (décision R88 : « un inventaire équivalent à 5 de Force, quelque soit la force du personnage » : regles.sac.force_avec_le_don) ; null sans lui.
 */
export function donDuSacSansForce(regles, fiche) {
  const don = donsAcquis(regles, fiche).flatMap((c) => c.dons).find((d) => d.sac_sans_force);
  return don ? { nom: don.nom, force: regles.sac?.force_avec_le_don ?? 0 } : null;
}

/**
 * L'inventaire de la fiche (décision R88) : la Force (la valeur affichée : base, magie innée et accessoire, caracteristiquesDe ; les croix n'y sont
 * pas), ses emplacements (ceux de la Force, ou de la Force que le don « Organisé » donne quand elle est plus haute : donDuSacSansForce), les lignes
 * occupées (une ligne = un emplacement, quelle que soit sa quantité) et celles au-delà de la place (une Force qui baisse, un import : rien n'est retiré,
 * la fiche le signale).
 */
export function inventaireDe(regles, fiche) {
  const force = caracteristiquesDe(regles, fiche).find((c) => c.id === 'force')?.valeur ?? 0;
  const don = donDuSacSansForce(regles, fiche);
  const emplacements = emplacementsSelonLaForce(regles, Math.max(force, don?.force ?? 0));
  const occupes = (fiche.inventaire ?? []).filter((o) => String(o.nom ?? '').trim()).length;
  return { force, don, emplacements, occupes, auDela: Math.max(0, occupes - emplacements) };
}

/** La quantité d'une ligne du sac : un nombre saisi, de 1 à regles.sac.quantite_max (décision R88 : « Maxé à 99 pour l'inventaire »). */
export const quantiteDuSac = (regles, quantite) => Math.min(regles.sac?.quantite_max ?? Infinity, Math.max(1, Math.round(entier(quantite))));

/**
 * Ce qu'est un objet pour la ceinture, d'après son nom, ou sa ressource quand son nom n'est plus celui du catalogue (un carquois renommé sur le site de
 * dev : la fiche garde l'ancien nom et l'identifiant) (décisions R81, R89) : { genre: 'baton', baton_id } pour un bâton magique (« Bâton magique Feu,
 * niveau 2 »), { genre: 'contenant', ressource_id, contenance } pour un carquois ou un sac, { genre: <famille de la potion>, ressource_id } pour une
 * potion ou une huile ; null pour un autre objet (le matériel que le guide cite aussi, un objet spécial du MJ).
 */
export function objetDeCeinture(regles, nom, ressource_id = null) {
  const n = String(nom ?? '').trim();
  if (!n || !regles.ceinture) return null;
  const baton = regles.ceinture.batons.find((b) => b.nom === n);
  if (baton) return { genre: 'baton', baton_id: baton.id };
  const objet = objetsDeCeintureParNom(regles).get(n) ?? (ressource_id ? regles.ceinture.objets.find((o) => o.ressource_id === ressource_id) : null);
  if (!objet) return null;
  return { genre: objet.famille, ressource_id: objet.ressource_id, ...(objet.famille === 'contenant' ? { contenance: objet.contenance ?? null } : {}) };
}

/**
 * Les objets de ceinture par nom, cherchés parmi les ressources de la vue seulement : une autre ressource du même nom (la base a des homonymes, et le
 * site de dev crée des composants) ne masque pas une potion ou un carquois. Calculé une fois par jeu de règles.
 */
const objetsParNom = new WeakMap();
function objetsDeCeintureParNom(regles) {
  let parNom = objetsParNom.get(regles);
  if (!parNom) {
    const noms = new Map((regles.ressources ?? []).map((r) => [r.id, r.nom]));
    parNom = new Map();
    for (const o of regles.ceinture?.objets ?? []) {
      const nom = noms.get(o.ressource_id);
      if (nom && !parNom.has(nom)) parNom.set(nom, o);
    }
    objetsParNom.set(regles, parNom);
  }
  return parNom;
}

/**
 * Exemplaires du même objet par emplacement de la ceinture (décision R89) : ceinture.exemplaires_par_emplacement (3), ou plus quand un don débloqué
 * l'écrit (« Permet d'avoir 4 fois le même objet sur un emplacement de ceinture », Mercenaire « Organisé » : dons[].exemplaires_ceinture).
 */
export function exemplairesParEmplacement(regles, fiche) {
  const ecrits = donsAcquis(regles, fiche).flatMap((c) => c.dons).map((d) => d.exemplaires_ceinture ?? 0);
  return Math.max(constante(regles, 'ceinture.exemplaires_par_emplacement'), ...ecrits);
}

/**
 * La quantité au plus d'un emplacement de ceinture qui porte `nom` (et `ressource_id` : objetDeCeinture) (décision R89) : 1 pour un bâton magique (« Le
 * max est 1 ») ; la contenance d'un carquois ou d'un sac de projectiles (« Le max est déterminé par l'objet et ne peux être modifié par Organisé »), ou,
 * quand son texte n'en écrit pas, la constante ceinture.exemplaires_par_emplacement, sans le don ; sinon exemplairesParEmplacement (3, 4 avec le don qui
 * l'écrit).
 */
export function maximumDeLEmplacement(regles, fiche, nom, ressource_id = null) {
  const o = objetDeCeinture(regles, nom, ressource_id);
  if (o?.genre === 'baton') return 1;
  if (o?.genre === 'contenant') return o.contenance ?? constante(regles, 'ceinture.exemplaires_par_emplacement');
  return exemplairesParEmplacement(regles, fiche);
}

/**
 * La quantité au moins d'un emplacement de ceinture qui porte `nom` (décision R89 : « Le carquois reste si 0 ») : 0 pour un carquois ou un sac de
 * projectiles, sinon 1 (un autre objet utilisé jusqu'au dernier quitte la ceinture). L'import d'un tableur s'en sert.
 */
export const minimumDeLEmplacement = (regles, nom, ressource_id = null) => (objetDeCeinture(regles, nom, ressource_id)?.genre === 'contenant' ? 0 : 1);

/**
 * Unités du sac que tient un emplacement de ceinture (décision R89) : 1 pour un carquois ou un sac de projectiles (sa quantité compte ses projectiles,
 * que le sac ne compte pas), sinon sa quantité (un bâton : 1, ou tous ceux qu'une fiche importée y avait mis). Un objet du MJ compte comme les autres.
 */
const unitesDuSac = (regles, o) => (objetDeCeinture(regles, o.nom, o.ressource_id)?.genre === 'contenant' ? 1 : Math.max(1, entier(o.quantite)));
const nomDe = (o) => String(o?.nom ?? '').trim();
/** Une ligne du sac compte quand elle a au moins un exemplaire (une quantité 0 d'une saisie en cours ne fait pas un objet). */
const exemplairesDe = (l) => Math.max(0, entier(l.quantite));

/** Le nombre d'unités de l'objet `nom` dans le sac (toutes ses lignes). */
export const dansLeSac = (fiche, nom) => (fiche.inventaire ?? []).filter((l) => nomDe(l) === String(nom ?? '').trim()).reduce((n, l) => n + exemplairesDe(l), 0);

/** Sort jusqu'à `n` unités de `nom` du sac (ses lignes, de la dernière à la première ; une ligne vidée disparaît) ; rend { inventaire, sorties }. */
function sortirDuSac(inventaire, nom, n) {
  const sac = inventaire.map((l) => ({ ...l }));
  let reste = n;
  for (let i = sac.length - 1; i >= 0 && reste > 0; i -= 1) {
    if (nomDe(sac[i]) !== nom) continue;
    const pris = Math.min(reste, exemplairesDe(sac[i]));
    sac[i].quantite = exemplairesDe(sac[i]) - pris;
    reste -= pris;
  }
  return { inventaire: renumeroter(sac.filter((l) => !(nomDe(l) === nom && entier(l.quantite) <= 0))), sorties: n - reste };
}

/**
 * Remet `n` unités de l'objet `o` au sac : sur ses lignes de ce nom tant qu'elles ont de la place (au plus regles.sac.quantite_max chacune : 99,
 * décision R88), le reste sur de nouvelles lignes à la fin (au-delà de la place s'il le faut).
 */
function remettreAuSac(regles, inventaire, o, n) {
  const sac = inventaire.map((l) => ({ ...l }));
  const max = Math.max(1, regles.sac?.quantite_max ?? Infinity);
  let reste = nomDe(o) ? n : 0;
  for (const l of sac) {
    if (reste <= 0) break;
    if (nomDe(l) !== nomDe(o) || exemplairesDe(l) < 1) continue;
    const ajout = Math.min(reste, Math.max(0, max - exemplairesDe(l)));
    l.quantite = exemplairesDe(l) + ajout;
    reste -= ajout;
  }
  while (reste > 0) {
    const q = Math.min(reste, max);
    sac.push({ nom: nomDe(o), quantite: q, ressource_id: o.ressource_id ?? null });
    reste -= q;
  }
  return renumeroter(sac);
}

const ligneDeCeinture = (fiche, rang) => (fiche.ceinture ?? []).find((x) => entier(x.rang) === rang) ?? null;
const avecLEmplacement = (fiche, rang, ligne) =>
  [...(fiche.ceinture ?? []).filter((x) => entier(x.rang) !== rang), ...(ligne ? [{ ...ligne, rang }] : [])].sort((a, b) => entier(a.rang) - entier(b.rang));
const inchangees = (fiche) => ({ ceinture: [...(fiche.ceinture ?? [])], inventaire: [...(fiche.inventaire ?? [])] });

/**
 * « Ranger » l'emplacement `rang` (décision R89 : « Ranger le replace dans l'inventaire ») : ce qu'il portait retourne au sac (unitesDuSac : un carquois
 * ou un sac de projectiles, sans ses projectiles ; un objet du MJ comme les autres) et l'emplacement est vide. Rend { ceinture, inventaire } ; la fiche
 * n'est pas modifiée.
 */
export function rangerLEmplacement(regles, fiche, rang) {
  const ancien = ligneDeCeinture(fiche, rang);
  return {
    ceinture: avecLEmplacement(fiche, rang, null),
    inventaire: ancien ? remettreAuSac(regles, fiche.inventaire ?? [], ancien, unitesDuSac(regles, ancien)) : renumeroter([...(fiche.inventaire ?? [])]),
  };
}

/**
 * La ceinture et l'inventaire quand l'emplacement `rang` reçoit l'objet `nom` du sac (décision R89 : « On peut assigner n'importe quel objet de
 * l'inventaire à un des emplacements à la ceinture », « L'assignation retire 3 éléments de l'inventaire (ou tous si <= 3) ») : ce que l'emplacement
 * portait est d'abord rangé (rangerLEmplacement) ; puis un bâton magique sort du sac, seul ; un carquois ou un sac de projectiles aussi, et il arrive
 * plein, à sa contenance (réponse du propriétaire : « Plein ») ; un autre objet, autant d'exemplaires que le sac en a, jusqu'au maximum de
 * l'emplacement (3, 4 avec « Organisé »). null quand le sac n'a pas cet objet, même une fois l'emplacement rangé (réponse du propriétaire : « Sac
 * seulement » : un objet du MJ s'ajoute d'abord à l'inventaire), et pour un nom vide (décision R131 : « seul « Ranger » le vide ») : rien ne change.
 * L'objet est celui de la ligne du sac (son identifiant : un carquois renommé depuis reste un carquois).
 */
export function mettreALaCeinture(regles, fiche, rang, nom) {
  const n = String(nom ?? '').trim();
  // un bâton magique se règle (magie, niveau) dans le sac avant d'aller à la ceinture (décision R101)
  if (!n || n === regles.ceinture?.baton_a_regler) return null;
  const apres = { ...fiche, ...rangerLEmplacement(regles, fiche, rang) };
  if (dansLeSac(apres, n) === 0) return null;
  const duSac = apres.inventaire.find((l) => nomDe(l) === n && exemplairesDe(l) > 0)?.ressource_id ?? null;
  const o = objetDeCeinture(regles, n, duSac);
  const ressource_id = o?.ressource_id ?? duSac ?? (regles.ressources ?? []).find((r) => r.nom === n)?.id ?? null;
  const max = maximumDeLEmplacement(regles, fiche, n, ressource_id);
  const unite = o?.genre === 'baton' || o?.genre === 'contenant';
  const { inventaire, sorties } = sortirDuSac(apres.inventaire, n, unite ? 1 : max);
  const quantite = o?.genre === 'contenant' ? max : unite ? 1 : sorties;
  return { ceinture: avecLEmplacement(apres, rang, { nom: n, quantite, ressource_id }), inventaire };
}

/**
 * Un parchemin (décision R112 : en Symbiose, « restent permis les parchemins ») : un objet du catalogue de genre « parchemin » (ressource.genre : les
 * objets de la page « Livre / Parchemin », regles.ressources) — celui de la ligne (`ressource_id`), sinon un objet du catalogue de ce nom exact. Rien
 * n'est deviné du nom seul : un objet hors du catalogue, ou de genre « matériel » (le « Parchemin vierge » de l'équipement d'inventaire, à écrire ou
 * enchanter), n'en est pas un.
 */
export function estUnParchemin(regles, ligne) {
  const ressources = regles.ressources ?? [];
  const parId = ligne?.ressource_id ? ressources.find((r) => r.id === ligne.ressource_id) : null;
  if (parId) return parId.genre === 'parchemin';
  const nom = String(ligne?.nom ?? '').trim();
  return Boolean(nom) && ressources.some((r) => r.nom === nom && r.genre === 'parchemin');
}

/**
 * Ce que l'emplacement `rang` montre et permet (décision R89), null s'il est vide : { quantite, min, max, genre, utiliser, refus, remplir, duSac } ;
 * min, max : les bornes de la quantité (minimumDeLEmplacement, maximumDeLEmplacement : une fiche importée peut être au-delà) ; utiliser :
 * « Utiliser » s'affiche (« Masqué si bâton magique » ; « A zéro "Utiliser" disparait » pour un carquois) ; refus : pourquoi « Utiliser » est grisé, null
 * s'il ne l'est pas — une posture qui interdit les objets (la ligne « Impossible d'utiliser les armes ou objets » de la Symbiose, `armesInutilisables`
 * de postureDuMoment ; décision R112 : « on ne peut que lancer des sorts »), sauf pour un parchemin (estUnParchemin) ; remplir : « Remplir » s'affiche
 * (« Masqué si quantité maximale atteinte » ; un geste de rangement, permis en Symbiose comme « Ranger ») ; duSac : ce que « Remplir » sortirait du sac
 * (null pour un carquois ou un sac de projectiles, qui n'en sort rien ; 0 quand le sac n'en a plus : le bouton reste, grisé, décision R131).
 */
export function actionsDeLEmplacement(regles, fiche, rang) {
  const x = ligneDeCeinture(fiche, rang);
  if (!x) return null;
  const genre = objetDeCeinture(regles, x.nom, x.ressource_id)?.genre ?? null;
  const quantite = entier(x.quantite);
  const max = maximumDeLEmplacement(regles, fiche, x.nom, x.ressource_id);
  const utiliser = genre !== 'baton' && quantite > 0;
  const posture = utiliser ? postureDuMoment(regles, fiche) : null;
  return {
    quantite,
    min: genre === 'contenant' ? 0 : 1,
    max,
    genre,
    utiliser,
    refus: posture?.armesInutilisables && !estUnParchemin(regles, x) ? `${posture.libelle} : on ne peut que lancer des sorts` : null,
    remplir: quantite < max,
    duSac: genre === 'contenant' ? null : Math.max(0, Math.min(max - quantite, dansLeSac(fiche, x.nom))),
  };
}

/**
 * « Utiliser » (décision R89 : « Utiliser, retire de 1 l'objet ») : la quantité de l'emplacement baisse de 1 et le sac ne change pas ; un objet utilisé
 * jusqu'au dernier quitte la ceinture (« saisie fioles bleue retirée de la ceinture »), un carquois ou un sac de projectiles y reste, vide (« Le carquois
 * reste si 0 »). Rien quand le bouton est masqué (actionsDeLEmplacement : un bâton magique, un carquois vide) ou grisé (`refus` : en Symbiose, un objet
 * qui n'est pas un parchemin, décision R112).
 */
export function utiliserLObjet(regles, fiche, rang) {
  const a = actionsDeLEmplacement(regles, fiche, rang);
  if (!a?.utiliser || a.refus) return inchangees(fiche);
  const quantite = a.quantite - 1;
  const ligne = quantite > 0 || a.genre === 'contenant' ? { ...ligneDeCeinture(fiche, rang), quantite } : null;
  return { ceinture: avecLEmplacement(fiche, rang, ligne), inventaire: [...(fiche.inventaire ?? [])] };
}

/**
 * « Remplir » (décision R89 : « remet les charges au maximum en en retirant autant de l'inventaire ») : l'emplacement remonte vers son maximum avec ce
 * que le sac a de cet objet (tout ce qu'il a, s'il en a moins : décision R131) ; un carquois ou un sac de projectiles gagne 1 projectile, sans rien sortir du sac
 * (« Le bouton "remplir" ne fait qu'incrémenter de 1 »). Rien quand le bouton est masqué (au maximum).
 */
export function remplirLEmplacement(regles, fiche, rang) {
  const a = actionsDeLEmplacement(regles, fiche, rang);
  if (!a?.remplir) return inchangees(fiche);
  const x = ligneDeCeinture(fiche, rang);
  if (a.genre === 'contenant') return { ceinture: avecLEmplacement(fiche, rang, { ...x, quantite: a.quantite + 1 }), inventaire: [...(fiche.inventaire ?? [])] };
  const { inventaire, sorties } = sortirDuSac(fiche.inventaire ?? [], nomDe(x), a.max - a.quantite);
  return { ceinture: avecLEmplacement(fiche, rang, { ...x, quantite: a.quantite + sorties }), inventaire };
}

/**
 * Les objets du sac, proposés dans chaque emplacement de ceinture (décision R89 : « On peut assigner n'importe quel objet de l'inventaire ») :
 * [{ nom, quantite }], une fois chacun, dans l'ordre du sac ; sans le bâton magique à régler quand les règles sont données (décision R101).
 */
export function suggestionsDeCeinture(fiche, regles = null) {
  const vus = new Map();
  for (const l of fiche.inventaire ?? []) {
    const n = nomDe(l);
    // un bâton magique pas encore réglé ne va pas à la ceinture (décision R101)
    if (!n || exemplairesDe(l) < 1 || n === regles?.ceinture?.baton_a_regler) continue;
    vus.set(n, (vus.get(n) ?? 0) + exemplairesDe(l));
  }
  return [...vus].map(([nom, quantite]) => ({ nom, quantite }));
}

/**
 * Pendant la frappe dans un emplacement de ceinture, le nom à poser tout de suite : un objet du sac choisi dans la liste proposée (`inputType` d'une
 * sélection : « insertReplacementText », ou aucun sur un navigateur qui n'en donne pas) ; null sinon : une saisie en cours (« Méga fiole verte » avant
 * « … foncée ») attend que le champ soit validé, pour ne pas sortir du sac un objet qu'on ne voulait pas.
 */
export function objetChoisiDansLaListe(fiche, valeur, inputType, regles = null) {
  if (inputType && inputType !== 'insertReplacementText') return null;
  const n = String(valeur ?? '');
  return suggestionsDeCeinture(fiche, regles).some((s) => s.nom === n) ? n : null;
}

/** Le nombre de caractères à partir duquel une saisie du sac propose des objets (demande du propriétaire du 2026-10-17 : « à partir de 2 caractères »). */
export const SAISIE_MIN_DES_PROPOSITIONS = 2;
/** Un texte sans accents ni casse, pour comparer une saisie à un nom. */
const plier = (t) => String(t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/**
 * Le catalogue proposé dans le sac (décision R88 : « Chaque ligne étant un autocomplète mais dont on peux saisir un truc nouveau ») : les noms des
 * ressources, puis le bâton magique à régler (décision R101 : sa magie et son niveau se choisissent dans sa ligne), une fois chacun, dans cet ordre.
 */
export function catalogueDuSac(regles) {
  // un seul bâton magique, à régler dans sa ligne (décision R101), plutôt que les bâtons de chaque magie et de chaque niveau
  return [...new Set([...(regles.ressources ?? []).map((r) => r.nom), regles.ceinture?.baton_a_regler].filter(Boolean))];
}

/**
 * Les noms d'un catalogue proposés pour une saisie (demande du propriétaire du 2026-10-17 : « un véritable autocomplete (menu déroulant qui se filtre sur
 * la saisie actuelle et qui ne commence qu'à partir de 2 caractères saisis) ») : rien sous SAISIE_MIN_DES_PROPOSITIONS caractères ; sinon les noms qui
 * contiennent la saisie, sans tenir compte des accents ni de la casse — ceux qui commencent par elle d'abord, puis ceux dont un mot commence par elle,
 * puis les autres, chaque groupe dans l'ordre du catalogue —, au plus `max`.
 */
export function propositionsDuCatalogue(catalogue, saisie, max = 12) {
  const q = plier(saisie);
  if (q.length < SAISIE_MIN_DES_PROPOSITIONS) return [];
  const rangs = [[], [], []];
  for (const nom of catalogue) {
    const n = plier(nom);
    const i = n.indexOf(q);
    if (i < 0) continue;
    rangs[i === 0 ? 0 : new RegExp(`(?:^|[^\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(n) ? 1 : 2].push(nom);
  }
  return rangs.flat().slice(0, max);
}

/** Total des points naturels et budget cumulé exact du niveau (v_niveau.points_competences_cumul, décision R3). */
export function budgetCompetences(regles, fiche) {
  const niveau = niveauGlobal(regles, fiche.xp);
  return { total: (fiche.competences ?? []).reduce((s, c) => s + entier(c.naturel), 0), attendu: ligneDeNiveau(regles, niveau).points_competences_cumul };
}

/**
 * Les gains de niveau à saisir au niveau global `niveau` (décision R73 : « on peut mettre le total attribué avec le total à saisir. (qui augmente donc de 15
 * par niveau. Pour les niveaux qui accordent un dé donc une valeur aléatoire, ça fait varier entre la valeur théorique minimale (au cas où le joueur fait
 * 1) et la valeur maximale (s'il fait 8, ou 4 pour les 2 stats) ») : les points d'attributs des niveaux atteints (v_niveau.points_attributs_cumul), plus
 * pour chaque dé bonus atteint de son plus petit à son plus grand résultat (niveau_global.de_attributs_min, de_attributs_max ; cumuls de v_niveau) — les
 * mêmes bornes que la règle gains_niveau de v_personnage_controle (test/fiche-moteur.test.mjs les compare niveau par niveau). Rien n'est écrit ici : ni
 * « 15 », ni « à partir du 2 », ni les bornes du dé.
 *   points    : les points d'attributs des niveaux atteints ;
 *   parNiveau : les points d'un niveau, quand tous les niveaux qui en donnent en donnent autant (15), sinon null ; depuis : le premier de ces niveaux (2) ;
 *   des       : les dés bonus atteints, [{ niveau, texte (niveau_global.de_attributs_bonus), min, max }] ;
 *   min, max  : le total à saisir (min = max sans dé atteint ; 0 au niveau 1).
 */
export function gainsAttendus(regles, niveau) {
  const ligne = ligneDeNiveau(regles, niveau);
  const points = entier(ligne?.points_attributs_cumul);
  const avecPoints = regles.niveaux.filter((n) => entier(n.points_attributs) > 0);
  const parNiveau = avecPoints.length && avecPoints.every((n) => n.points_attributs === avecPoints[0].points_attributs) ? avecPoints[0].points_attributs : null;
  const des = regles.niveaux
    .filter((n) => n.niveau <= niveau && n.de_attributs_min !== null && n.de_attributs_min !== undefined)
    .map((n) => ({ niveau: n.niveau, texte: n.de_attributs_bonus, min: n.de_attributs_min, max: n.de_attributs_max }));
  return {
    points, parNiveau, depuis: avecPoints[0]?.niveau ?? null, des,
    min: points + entier(ligne?.de_attributs_min_cumul), max: points + entier(ligne?.de_attributs_max_cumul),
  };
}

/** La donnée de la décision R225 (regle_constante, lue par lib/fiche-regles.mjs) : la santé au plus par niveau d'un Potentiel Illimité inné. */
const CONSTANTE_SANTE_POTENTIEL = 'potentiel_illimite.sante_max_par_niveau';

/**
 * La santé gagnée au plus par un personnage dont la magie innée est le Potentiel Illimité (décision R225 : « 5 santé max/niveau » sur les points
 * d'attributs à répartir ; V5 bis : « Non, le dé en plus ») : N (regles.constantes, jamais écrit ici) × les niveaux atteints qui donnent des points
 * d'attributs (niveau_global.points_attributs renseigné, toujours > 0 par son CHECK), plus le plus grand résultat cumulé des dés bonus atteints
 * (v_niveau.de_attributs_max_cumul) — le même calcul que la règle gains_sante_potentiel de v_personnage_controle (test/fiche-sante-potentiel.test.mjs).
 * La fiche n'a que deux totaux (R73) : le contrôle porte sur gains_sante. null pour une autre magie innée (ou sans la donnée).
 *   { parNiveau (N), niveaux (ceux qui donnent des points), de (le dé bonus au plus), plafond, depasse (santé > plafond) }
 */
export function santeDuPotentiel(regles, fiche) {
  if (fiche.magie_innee_id !== POTENTIEL_ILLIMITE_INNE) return null;
  const parNiveau = regles.constantes?.[CONSTANTE_SANTE_POTENTIEL];
  if (parNiveau === undefined || parNiveau === null) return null;
  const niveau = niveauGlobal(regles, fiche.xp);
  const niveaux = regles.niveaux.filter((n) => n.niveau <= niveau && n.points_attributs !== null && n.points_attributs !== undefined).length;
  const de = entier(ligneDeNiveau(regles, niveau)?.de_attributs_max_cumul);
  const plafond = parNiveau * niveaux + de;
  return { parNiveau, niveaux, de, plafond, depasse: entier(fiche.gains_sante) > plafond };
}

/**
 * Les gains de niveau de la fiche (décision R73) : santé et chakra gagnés (personnage.gains_sante, gains_chakra ; une valeur absente ou illisible compte 0),
 * leur total, ce qu'il faut saisir au niveau atteint (gainsAttendus) et `hors` : le total sort de la plage — exactement quand la base ajoute la ligne
 * gains_niveau à v_personnage_controle. `potentiel` : le plafond de santé d'un Potentiel Illimité inné (décision R225, santeDuPotentiel ; null sinon),
 * qui s'ajoute à la plage sans la changer. { sante, chakra, total, niveau, points, parNiveau, depuis, des, min, max, hors, potentiel }.
 */
export function gainsDeNiveau(regles, fiche) {
  const sante = entier(fiche.gains_sante);
  const chakra = entier(fiche.gains_chakra);
  const total = sante + chakra;
  const niveau = niveauGlobal(regles, fiche.xp);
  const attendus = gainsAttendus(regles, niveau);
  return { sante, chakra, total, niveau, ...attendus, hors: total < attendus.min || total > attendus.max, potentiel: santeDuPotentiel(regles, fiche) };
}

/**
 * Le détail des dés bonus atteints (gainsDeNiveau().des), pour l'infobulle des gains de niveau : une ligne par sorte de dé (même texte, mêmes bornes),
 * avec ses niveaux, son texte (niveau_global.de_attributs_bonus) et ce que chacun ajoute au total. '' sans dé atteint.
 */
export function detailDesDesBonus(des) {
  const sortes = new Map();
  for (const d of des) {
    const cle = JSON.stringify([d.texte, d.min, d.max]);
    if (!sortes.has(cle)) sortes.set(cle, { ...d, niveaux: [] });
    sortes.get(cle).niveaux.push(d.niveau);
  }
  return [...sortes.values()].map((d) => {
    const plusieurs = d.niveaux.length > 1;
    const niveaux = plusieurs ? `${d.niveaux.slice(0, -1).join(', ')} et ${d.niveaux.at(-1)}` : `${d.niveaux[0]}`;
    const ajoute = d.min === d.max ? `${d.min}` : `de ${d.min} à ${d.max}`;
    return `Au${plusieurs ? 'x' : ''} niveau${plusieurs ? 'x' : ''} ${niveaux}${d.texte ? ` (${d.texte})` : ''} : ${plusieurs ? 'chacun ajoute' : 'il ajoute'} ${ajoute} au total.`;
  }).join('\n');
}

/**
 * Une classe compte comme classe magique (+4 AM, une condition d'emplacement de sorts) : par sa catégorie ou l'Omnittant (ancien Archimage : décision R6, étendue par R345 (2)), ou par
 * la spécialité choisie dont le don de niveau 10 dit « considérer comme classe magique » (décision R7), au niveau de classe 10.
 */
export function classeMagique(regles, choixDeClasse, niveauDeClasse) {
  const classe = trouver(regles.classes, choixDeClasse?.classe_id);
  if (!classe) return false;
  if (classe.magique) return true;
  const specialite = classe.specialites.find((s) => s.id === choixDeClasse.specialite_id);
  return Boolean(specialite?.magique) && niveauDeClasse >= 10;
}

/** Classes de la fiche, rang par rang, avec leur niveau et leur caractère magique. */
export function classesDe(regles, fiche) {
  const niveaux = niveauxDeClasse(regles, niveauGlobal(regles, fiche.xp), fiche.mode_classe);
  return [1, 2].map((rang) => {
    const choix = (fiche.classes ?? []).find((c) => c.rang === rang) ?? null;
    const niveau = rang === 1 ? niveaux.classe1 : niveaux.classe2;
    return { rang, niveau, choix, classe: trouver(regles.classes, choix?.classe_id), magique: classeMagique(regles, choix, niveau) };
  });
}

/**
 * Ce que les accessoires portés changent sur la fiche (demande du propriétaire : « l'accessoire influe sur le reste de la fiche » ; table
 * accessoire_effet_cible, décision R54) : une ligne par valeur de l'effet, signée — un accessoire maudit a l'effet contraire (page « Accessoires » :
 * « l'effet sera le contraire de ce qui est indiqué à la base (exemple : +1 force devient -1 force) ») —, avec sa cible exacte. Un effet à choix
 * (« Compétence X » : une compétence de cette caractéristique ; « +5 dégâts avec une catégorie d'arme », « Un point de maîtrise d'arme » : une famille
 * d'armes à maîtrise) prend celle de la
 * fiche (personnage_accessoire.competence_id, .arme_famille_id) ; sans choix valable, `aChoisir` et rien ne compte. La valeur d'une compétence est celle
 * tirée (personnage_accessoire.valeur) ; sans elle, `valeur` null et rien ne compte.
 * [{ emplacement, nom, effet, cible, cible_id, valeur, aChoisir }]
 */
export function effetsDesAccessoires(regles, fiche) {
  const rendus = [];
  for (const a of fiche.accessoires ?? []) {
    const effet = trouver(regles.accessoires, a.accessoire_effet_id);
    if (!effet) continue;
    for (const c of effet.effets ?? []) {
      let cibleId = c.cible_id;
      let aChoisir = false;
      if (c.cible === 'competence') {
        const k = regles.competences.find((x) => x.id === a.competence_id);
        aChoisir = !k || k.caracteristique_id !== c.cible_id;
        cibleId = aChoisir ? null : k.id;
      } else if (c.cible === 'degats_famille' || c.cible === 'maitrise_arme') {
        // « +5 dégâts avec une catégorie d'arme », « Un point de maîtrise d'arme » (sa famille se choisit : R151 ; « (ne peut changer une fois décidé) »
        // n'est qu'un rappel) : une famille maîtrisable, jamais ARME DE MONSTRES (R45)
        const f = trouver(regles.familles_armes, a.arme_famille_id);
        aChoisir = !f || f.maitrisable === false;
        cibleId = aChoisir ? null : f.id;
      }
      const brute = c.valeur ?? (a.valeur === null || a.valeur === undefined || a.valeur === '' ? null : entier(a.valeur));
      rendus.push({
        emplacement: a.emplacement, nom: nomDAccessoire(a), effet, cible: c.cible, cible_id: cibleId, aChoisir,
        valeur: brute === null ? null : (a.maudit ? -brute : brute),
      });
    }
  }
  return rendus;
}

/** Somme des valeurs des accessoires pour une cible (et, s'il est donné, son identifiant) ; un effet à choix sans choix ne compte pas. */
function sommeDesAccessoires(regles, fiche, cible, cibleId) {
  return effetsDesAccessoires(regles, fiche)
    .filter((e) => e.cible === cible && !e.aChoisir && e.valeur !== null && (cibleId === undefined || e.cible_id === cibleId))
    .reduce((s, e) => s + e.valeur, 0);
}

const TYPE_D_USAGE = { action: 'action', limite: null };

/**
 * Les emplacements d'accessoire de la fiche (personnage_accessoire.emplacement ; « ACCESSOIRES » de la fiche auto V15.2.2, AA28:AY37), dans leur ordre :
 * plus de Ceinture ni d'Autre (décision R97, migration 0060).
 */
export const EMPLACEMENTS_ACCESSOIRES = [['chef', 'Chef'], ['collier', 'Collier'], ['bracelet-1', 'Bracelet 1'], ['bracelet-2', 'Bracelet 2'], ['bague-1', 'Bague 1'], ['bague-2', 'Bague 2']];
/** Le nom d'un accessoire porté : son emplacement (« Accessoire : Collier ») ; un accessoire n'a plus de nom donné (décision R97). */
const nomDAccessoire = (a) => `Accessoire : ${EMPLACEMENTS_ACCESSOIRES.find(([cle]) => cle === a.emplacement)?.[1] ?? a.emplacement}`;

/** La clé d'une « Compétence X » dans la liste des effets : une par caractéristique (décision R97), quel que soit son niveau. */
export const cleDEffetDeCompetence = (caracteristiqueId) => `competence:${caracteristiqueId}`;
/** Le libellé triable d'un effet : le nombre qui l'ouvre passe après ce qu'il vise (« +25 Santé » → « Santé +25 »), pour ranger ensemble les mêmes cibles. */
const libelleTriable = (libelle) => String(libelle ?? '').replace(/^([+-]?\d+)\s*(.+)$/, '$2 $1');
const collation = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

/**
 * La liste des effets d'accessoire que la fiche propose (décision R97 : « Il faudrait également trier les effets de manière plus lisible ») : un groupe
 * par propriété, dans l'ordre des propriétés de la page « Accessoires » (Caractéristique, Compétence, Attributs, Attaque, Défense, Jet de dé, Autre) ;
 * dans un groupe, les effets par ce qu'ils visent puis par valeur croissante (« Barrière +5 », « Barrière +10 »…), ceux d'une caractéristique dans l'ordre
 * des caractéristiques de la fiche. Une « Compétence X » est une seule entrée par caractéristique (« Compétence Force »), dont la valeur tirée choisit
 * le niveau (effetDeCompetence). Ni les lignes « MALÉDICTION » des
 * tableaux (un résultat du générateur, pas un effet porté) ni les lignes sans libellé ; sauf `garder` (l'effet d'une fiche, toujours proposé).
 * [{ propriete, nom, options: [{ valeur (id de l'effet ou cleDEffetDeCompetence), texte }] }]
 */
export function effetsDAccessoireProposes(regles, garder = []) {
  const groupes = new Map();
  const rangDeCaracteristique = (id) => String((regles.caracteristiques ?? []).findIndex((k) => k.id === id)).padStart(3, '0');
  const ajouter = (a, option) => {
    if (!groupes.has(a.propriete)) groupes.set(a.propriete, { propriete: a.propriete, nom: a.propriete_nom ?? a.propriete, ordre: a.propriete_ordre ?? 99, options: [] });
    const g = groupes.get(a.propriete);
    if (!g.options.some((o) => o.valeur === option.valeur)) g.options.push(option);
  };
  for (const a of regles.accessoires ?? []) {
    if (a.propriete === 'competence') {
      const carac = trouver(regles.caracteristiques ?? [], a.caracteristique_id);
      ajouter(a, { valeur: cleDEffetDeCompetence(a.caracteristique_id), texte: `Compétence ${carac?.nom ?? a.caracteristique_id}`, tri: rangDeCaracteristique(a.caracteristique_id) });
    } else if ((a.libelle && !a.malediction) || garder.includes(a.id)) {
      ajouter(a, { valeur: a.id, texte: a.libelle ?? a.id, tri: a.propriete === 'caracteristique' ? rangDeCaracteristique(a.caracteristique_id) : libelleTriable(a.libelle ?? a.id) });
    }
  }
  return [...groupes.values()].sort((a, b) => a.ordre - b.ordre).map((g) => ({
    propriete: g.propriete, nom: g.nom,
    options: g.options.sort((a, b) => collation.compare(a.tri, b.tri)).map(({ valeur, texte }) => ({ valeur, texte })),
  }));
}

/**
 * L'effet « Compétence X » de la caractéristique `caracteristiqueId` dont la fourchette contient `valeur` (décision R97 : la valeur tirée donne le
 * niveau, comme dans le générateur de la page « Accessoires », qui borne la valeur aux plages écrites) ; sans valeur, le premier niveau. null si la
 * caractéristique n'en a pas.
 */
export function effetDeCompetence(regles, caracteristiqueId, valeur = null) {
  const niveaux = (regles.accessoires ?? []).filter((a) => a.propriete === 'competence' && a.caracteristique_id === caracteristiqueId)
    .sort((a, b) => entier(a.min) - entier(b.min));
  if (!niveaux.length) return null;
  const v = valeur === null || valeur === undefined || String(valeur).trim() === '' || !Number.isFinite(Number(valeur)) ? null : entier(valeur);
  if (v === null) return niveaux[0];
  // bornée aux plages écrites, comme le générateur (lib/accessoires-generateur.mjs#bonusBorne)
  const borne = Math.min(Math.max(...niveaux.map((a) => entier(a.max))), Math.max(entier(niveaux[0].min), v));
  return niveaux.find((a) => borne >= a.min && borne <= a.max) ?? niveaux[0];
}

/**
 * La valeur tirée d'une « Compétence X » telle qu'elle s'enregistre (décision R97) : bornée aux plages écrites de la caractéristique, comme le générateur
 * (lib/accessoires-generateur.mjs#bonusBorne) ; null sans valeur (vide, pas un nombre) ou sans niveau de compétence pour cette caractéristique.
 */
export function valeurDeCompetenceBornee(regles, caracteristiqueId, valeur) {
  const niveaux = (regles.accessoires ?? []).filter((a) => a.propriete === 'competence' && a.caracteristique_id === caracteristiqueId);
  if (!niveaux.length || valeur === null || valeur === undefined || String(valeur).trim() === '' || !Number.isFinite(Number(valeur))) return null;
  const min = Math.min(...niveaux.map((a) => entier(a.min)));
  const max = Math.max(...niveaux.map((a) => entier(a.max)));
  return Math.min(max, Math.max(min, entier(valeur)));
}

/** La valeur d'un accessoire porté dans la liste des effets (effetsDAccessoireProposes) : la clé de sa caractéristique pour une « Compétence X ». */
export function valeurDEffetDAccessoire(regles, a) {
  const effet = trouver(regles.accessoires ?? [], a?.accessoire_effet_id);
  if (!effet) return '';
  return effet.propriete === 'competence' ? cleDEffetDeCompetence(effet.caracteristique_id) : effet.id;
}

/**
 * Les effets d'accessoire « (Action) » et à usage compté (décision R54 : accessoire_effet.usage) : { nom, type, texte, maudit }. Ils étaient rappelés à
 * la suite des dons de race ; la page les liste maintenant parmi les actions, avec leur compteur (décision R173 : actionsDeLaFiche).
 */
export function actionsDesAccessoires(regles, fiche) {
  return (fiche.accessoires ?? []).flatMap((a) => {
    const effet = trouver(regles.accessoires, a.accessoire_effet_id);
    if (!effet?.usage) return [];
    const texte = String(effet.libelle ?? '').replace(/^\(Action\)\s*/i, '');
    return [{ nom: nomDAccessoire(a), type: TYPE_D_USAGE[effet.usage], texte, maudit: Boolean(a.maudit) }];
  });
}

/**
 * Maîtrise d'une famille d'armes : sans maîtrise, 1 dé, et chaque point de maîtrise en ajoute un (guide « Maîtrise d'arme ») ; 4 points comptés au plus,
 * donc 5 dés (décision R149 ; liste « 1d » à « 5d » de la fiche auto V15.2.2) : les constantes maitrise_arme.des_sans_maitrise et maitrise_arme.des_max.
 * Les dés d'une famille se calculent depuis ses sources (maitrisesParFamille) ; le tableur lit ceux d'un classeur pour les comparer au calcul.
 */
export function maitriseDArme(regles) {
  const sans = constante(regles, 'maitrise_arme.des_sans_maitrise');
  const max = constante(regles, 'maitrise_arme.des_max');
  return { desSansMaitrise: sans, desMax: max, pointsMax: max - sans };
}

/**
 * Familles d'armes qui ont une ligne de maîtrise (arme_famille.maitrisable) : toutes sauf ARME DE MONSTRES, des armes exclusives aux monstres (décision R45,
 * règle maitrise_arme_exclue de v_personnage_controle).
 */
export function famillesMaitrisables(regles) {
  return regles.familles_armes.filter((f) => f.maitrisable);
}

/**
 * Dés d'une famille d'armes pour un nombre de dés (colonne « Dés » des maîtrises, demande du propriétaire) : 'D10' et 3 → '3D10' ; chaque option d'un
 * dé au choix (Pugilat : 'D6/D8/D10', selon la Force) → '3D6/3D8/3D10' ; sans dé écrit → '3 dés'.
 */
export function notationDesDes(de, nombre) {
  if (!de) return `${nombre} dé${nombre > 1 ? 's' : ''}`;
  return de.split('/').map((d) => (/^D\d+$/i.test(d.trim()) ? `${nombre}${d.trim().toUpperCase()}` : d.trim())).join('/');
}

/**
 * Le dé d'une famille d'armes pour ce personnage : celui de sa Force quand la famille en dépend (Pugilat : « D6 1-2 Force, D8 3-4 Force, D10 5 Force »,
 * arme_famille.note_brut, `de_selon_force` des règles), sinon le dé de la famille. La Force compte le +1 de la magie innée (caracteristiquesDe) ; une Force
 * qu'aucun palier n'écrit garde le dé de la famille tel qu'écrit. { de, force } (force : null quand le dé n'en dépend pas).
 * Un don acquis qui fait passer la famille sur un autre dé l'emporte (décision R505 : « Artilleur » du Grenadier, « les bombes passent sur le D12 » ;
 * `de_des_armes` des règles, lib/degats-texte.mjs#deDesArmesEcrit) : { de, force: null, don (le nom du don), avant (le dé de la famille sans lui) }.
 */
export function deDeLaFamille(regles, fiche, famille) {
  const sansDon = deDeLaFamilleSansDon(regles, fiche, famille);
  const duDon = famille ? donAcquisQui(regles, fiche, (d) => d.de_des_armes?.familles.includes(famille.id)) : null;
  return duDon ? { de: duDon.don.de_des_armes.de, force: null, don: duDon.nom, avant: sansDon.de } : sansDon;
}

function deDeLaFamilleSansDon(regles, fiche, famille) {
  if (!famille?.de_selon_force) return { de: famille?.de ?? null, force: null };
  const force = caracteristiquesDe(regles, fiche).find((c) => c.id === 'force')?.valeur ?? null;
  const palier = famille.de_selon_force.find((p) => force >= p.min && force <= p.max);
  return { de: palier?.de ?? famille.de, force };
}

/**
 * Dons de classe débloqués (rappel sous les sorts, demande du propriétaire), classe par classe : ceux de la classe et de la spécialité choisie jusqu'au
 * niveau de classe atteint (dons de classe, et le don de la spécialité au niveau 10), et les dons à choix choisis. Une classe pas encore prise (niveau 0 :
 * la seconde d'un mono-classe avant le niveau global 11, décision R2) n'en donne pas. [{ rang, classe, niveau, dons }].
 */
export function donsAcquis(regles, fiche) {
  const choisis = new Set((fiche.capacites ?? []).map((c) => c.capacite_id));
  return classesDe(regles, fiche)
    .filter((c) => c.classe && c.niveau >= 1)
    .map((c) => ({
      rang: c.rang,
      classe: c.classe,
      niveau: c.niveau,
      dons: (c.classe.dons ?? []).filter((d) => d.niveau <= c.niveau
        && (!d.specialite_id || d.specialite_id === c.choix.specialite_id)
        && (d.nature !== 'choix' || choisis.has(d.id))),
    }));
}

/** Le premier don de classe acquis qui remplit `critere`, avec le nom qu'un détail de la fiche lui donne : { don, nom: « Artilleur (Grenadier) » }, ou null. */
function donAcquisQui(regles, fiche, critere) {
  for (const c of donsAcquis(regles, fiche)) {
    const don = c.dons.find(critere);
    if (don) return { don, nom: `${don.nom} (${c.classe.nom})` };
  }
  return null;
}

/**
 * Dons de la race du personnage (rappel sous les sorts, demande du propriétaire) : le don de base de l'onglet (Méditation, Repos…), le don de son ethnie
 * (race_don : un don par ethnie, ou un seul pour la race) et la ligne de son ethnie dans le tableau de dons de la race (Drakos : « Écaille draconique »
 * selon la magie innée ; Mort-vivant : selon la mort). `ethnieAChoisir` : la race a des dons par ethnie et l'ethnie n'est pas choisie.
 */
export function donsDeRace(regles, fiche) {
  const race = trouver(regles.races, fiche.race_id);
  if (!race) return { base: null, dons: [], tableau: null, ethnieAChoisir: false };
  const pourLEthnie = (d) => d.forme === 'unique' || (Boolean(d.ethnie_id) && d.ethnie_id === fiche.ethnie_id);
  const ligne = race.dons_tableau?.lignes.find((l) => l.ethnie_id && l.ethnie_id === fiche.ethnie_id) ?? null;
  const parEthnie = (race.dons ?? []).some((d) => d.forme === 'ethnie') || (race.dons_tableau?.lignes ?? []).some((l) => l.ethnie_id);
  return {
    base: race.don_base ?? null,
    dons: (race.dons ?? []).filter(pourLEthnie),
    tableau: ligne && { titre: race.dons_tableau.titre, cellules: ligne.cellules, resistances: ligne.resistances ?? null, acquis: ligne.acquis ?? [] },
    ethnieAChoisir: parEthnie && !fiche.ethnie_id,
  };
}

/**
 * Les dons de classe que la fiche compte (décisions R502, R505), classe par classe : les dons acquis (donsAcquis), puis les entrées qu'obtiennent les dons
 * « Variable » de cette classe (R181 : donsVariables, `choisi`), qui se comptent comme eux. [{ don (le don ou l'entrée), nom (celui d'un détail de la fiche :
 * « Fidélité (Moine) », « Force solaire (Mage Bleu) »), niveau (de la classe) }]. Une entrée ne porte que ses bonus chiffrés et ce que trois phrases y écrivent
 * (lib/fiche-regles.mjs#entreeEcrite) : le reste de son texte n'est jamais compté.
 */
function donsDeClasseComptes(regles, fiche) {
  const obtenues = donsVariables(regles, fiche).dons.filter((v) => v.etat === 'choisi');
  return donsAcquis(regles, fiche).flatMap((c) => [...c.dons, ...obtenues.filter((v) => v.rang === c.rang).map((v) => v.entree)]
    .map((don) => ({ don, nom: `${don.nom} (${c.classe.nom})`, niveau: c.niveau })));
}

/** Le choix que la fiche porte pour un don (personnage_don_choix) : { source, arme_famille_id } ou { source, zone } ; null tant qu'il n'est pas fait. */
export const choixDuDon = (fiche, source) => (fiche.don_choix ?? []).find((x) => x.source === source) ?? null;

/** Les endroits qu'un don « à endroit choisi » peut protéger (décision R510 ; CHECK de personnage_don_choix.zone). */
const ENDROITS_DES_DONS = Object.freeze([{ id: 'tete', nom: 'Tête' }, { id: 'torse', nom: 'Torse' }, { id: 'bras', nom: 'Bras' }].map(Object.freeze));

/**
 * Les dons acquis qui demandent un choix à la fiche : une famille d'armes (bonus d'armes de genre « choisie », décision R507) ou un endroit du corps (bonus
 * d'endroit « choisie », R510). Les dons sont ceux dont les bonus comptent (bonusDesDons). [{ source (l'id du don), nom (« Fidélité (Moine) »),
 * genre ('famille' ou 'zone'), options: [{ id, nom }], choisi (l'id choisi, null tant que le choix n'est pas fait ou n'est plus une option), fait }]
 */
export function choixDesDons(regles, fiche) {
  const race = trouver(regles.races, fiche.race_id);
  const dons = [
    ...donsDeClasseComptes(regles, fiche).filter(({ don }) => don.type === 'passif'),
    ...donsDeRace(regles, fiche).dons.map((don) => ({ don, nom: don.nom ? `${don.nom} (${race.nom})` : `${race.nom}${don.etiquette ? ` (${don.etiquette})` : ''}` })),
  ];
  const lus = new Map();
  for (const { don, nom } of dons) {
    const genre = (don.bonus ?? []).some((b) => b.arme_genre === 'choisie') ? 'famille' : (don.bonus ?? []).some((b) => b.zone === 'choisie') ? 'zone' : null;
    if (!genre || lus.has(don.id)) continue;
    const options = genre === 'famille' ? famillesMaitrisables(regles).map((f) => ({ id: f.id, nom: f.nom })) : ENDROITS_DES_DONS;
    const porte = choixDuDon(fiche, don.id)?.[genre === 'famille' ? 'arme_famille_id' : 'zone'];
    const choisi = options.some((o) => o.id === porte) ? porte : null;
    lus.set(don.id, { source: don.id, nom, genre, options, choisi, fait: choisi !== null });
  }
  return [...lus.values()];
}

const choixEcrit = (source, genre, valeur) => ({ source, [genre === 'famille' ? 'arme_famille_id' : 'zone']: valeur });

/** La liste `don_choix` à enregistrer : les seuls choix d'un don acquis, parmi ses options. */
export const donChoixValables = (regles, fiche) => choixDesDons(regles, fiche).filter((c) => c.fait).map((c) => choixEcrit(c.source, c.genre, c.choisi));

/** La fiche après un choix : { don_choix }, celui de `source` remplacé par `valeur` (vide : retiré). */
export const donChoixApresChoix = (fiche, source, genre, valeur) => ({
  don_choix: [...(fiche.don_choix ?? []).filter((x) => x.source !== source), ...(valeur ? [choixEcrit(source, genre, valeur)] : [])],
});

/**
 * Les bonus chiffrés **permanents** que donnent les dons du personnage (décision R502 : « Il faudra repenser la table des dons pour inclure ce type de
 * bonus » ; `bonus` d'un don, d'une entrée et d'un don de race : table don_bonus) : ses dons de classe acquis et les entrées obtenues par ses dons
 * « Variable » (donsDeClasseComptes), et les dons de sa race (donsDeRace). [{ don (son identifiant), nom (« Fidélité (Moine) »), cible, valeur,
 * arme_famille_id, arme_genre, zone, type_degats_id, element (la magie du type de dégâts, ou null), condition }], dans l'ordre de la fiche ; une valeur
 * nulle n'y est pas.
 * Une progression se compte comme R110 : valeur + pas × ⌊niveau ÷ niveaux⌋, au niveau de la classe du don, au niveau global pour un don de race.
 * Conditions (R502, R507, R510) : « sans armure » et « avec une armure » regardent l'armure portée, de base ou élémentaire (un bouclier n'en est pas
 * une) ; « deux armes », les deux rangs portent une arme. Une famille d'armes ou un endroit « choisi » est remplacé par le choix de la fiche pour ce don
 * (choixDuDon) ; sans ce choix, le bonus ne compte pas. Un bonus du moment (posture, mesure, santé, chakra : R509 ; premier coup du tour) n'y est jamais.
 * Un don ou une entrée qui n'est pas un passif n'y compte pas (R128). Lus par attributsDe (AP et AM de base, santé, chakra, barrière, initiative,
 * vitesses), defenseDe (zones), degatsDArme (portée, dégâts : viseLArme), postureDuMoment (AM de la Symbiose, que la valeur multiplie),
 * contexteDesSorts (dégâts des sorts d'attaque, portée des sorts) et degatsRecus (montants fixes).
 */
export function bonusDesDons(regles, fiche) {
  const tenues = conditionsDeLArmement(regles, fiche);
  // une condition qui n'est pas dans `tenues` (santé, chakra, premier coup) est celle d'un bonus du moment
  return bonusLus(regles, fiche, (b, niveau) => (b.posture_id || b.mesure || (b.condition && !tenues[b.condition]) ? null
    : { valeur: b.valeur + (b.niveaux ? b.pas * Math.floor(niveau / b.niveaux) : 0) }));
}

/** Les conditions qui ne regardent que ce que le personnage porte (R502, R507, R510). */
function conditionsDeLArmement(regles, fiche) {
  const armure = Boolean(armureDeLaFiche(regles, fiche));
  return {
    sans_armure: !armure,
    avec_armure: armure,
    deux_armes: [1, 2].every((rang) => armeDeLaLigne(regles, (fiche.armes ?? []).find((x) => entier(x.rang) === rang))),
  };
}

/**
 * Les bonus des dons comptés (classe passifs, entrées obtenues, dons de race), mis en forme : `lire(b, niveau)` rend null (le bonus ne joue pas) ou
 * { valeur, … }, ajouté à la forme commune ; une valeur nulle n'y est pas, ni un bonus « choisi » que la fiche n'a pas encore choisi (choixDuDon).
 */
function bonusLus(regles, fiche, lire) {
  const comptes = [];
  const duDon = (don, nom, niveau) => {
    for (const b of don.bonus ?? []) {
      const lu = lire(b, niveau);
      if (!lu?.valeur) continue;
      const choix = b.arme_genre === 'choisie' || b.zone === 'choisie' ? choixDuDon(fiche, don.id) : null;
      const arme_famille_id = b.arme_genre === 'choisie' ? choix?.arme_famille_id : b.arme_famille_id ?? null;
      const zone = b.zone === 'choisie' ? choix?.zone : b.zone ?? null;
      // « choisie » que la fiche n'a pas encore choisie
      if (arme_famille_id === undefined || zone === undefined) continue;
      comptes.push({
        don: don.id, nom, cible: b.cible, arme_famille_id, arme_genre: b.arme_genre === 'choisie' ? null : b.arme_genre ?? null, zone,
        type_degats_id: b.type_degats_id ?? null, element: b.element ?? null, condition: b.condition ?? null, ...lu,
      });
    }
  };
  for (const { don, nom, niveau } of donsDeClasseComptes(regles, fiche)) if (don.type === 'passif') duDon(don, nom, niveau);
  const race = trouver(regles.races, fiche.race_id);
  for (const d of donsDeRace(regles, fiche).dons) duDon(d, d.nom ? `${d.nom} (${race.nom})` : `${race.nom}${d.etiquette ? ` (${d.etiquette})` : ''}`, niveauGlobal(regles, fiche.xp));
  return comptes;
}

/**
 * Les bonus **du moment** qui jouent maintenant (décision R509, exception à R128 : la fiche les ajoute et les retire seule), même forme que bonusDesDons
 * plus `raison` (« 40 % de santé perdue », « 45 de chakra », « santé sous 50 % », « posture Neutre »). `maximums` : { sante, chakra }, à défaut ceux
 * d'attributsDe (qui les passe lui-même : pas de récursion).
 * Santé perdue : ⌊100 × (max − moment) ÷ max⌋ %, au plus 100 ; chakra : le chakra actuel (la corruption en prend la place) ; « tous les N » en tranches
 * entières. « Sous 50 % » et « au-dessus de 50 % » sont stricts, sur le maximum de la fiche. Un maximum à 0 : rien. Une posture : la posture du moment,
 * toutes au Mode Hyper 100 % (R172). « Premier coup du tour » est rendu : c'est degatsRecus qui dit s'il compte.
 */
export function bonusDuMomentDesDons(regles, fiche, maximums = attributsDe(regles, fiche)) {
  return bonusDuMoment(regles, fiche, maximums, postureDuMoment(regles, fiche));
}

/** bonusDuMomentDesDons avec la posture donnée (postureDuMoment) : celle de sa préparation pour le sort préparé (R179). */
function bonusDuMoment(regles, fiche, { sante, chakra }, posture) {
  const tenues = conditionsDeLArmement(regles, fiche);
  const jauges = valeursDuMoment(regles, fiche, { sante, chakra, corruptionMax: chakra, barriere: 0 });
  const de = (champ) => jauges.find((j) => j.champ === champ).valeur;
  const santeDuMoment = de('sante_actuelle');
  const chakraDuMoment = de('chakra_actuel');
  const perdue = sante > 0 ? Math.min(100, Math.floor((100 * (sante - santeDuMoment)) / sante)) : 0;
  const moities = {
    sante_sous_moitie: [sante > 0 && 2 * santeDuMoment < sante, 'santé sous 50 %'],
    chakra_sur_moitie: [chakra > 0 && 2 * chakraDuMoment > chakra, 'chakra au-dessus de 50 %'],
    premier_coup_du_tour: [true, 'premier coup du tour'],
  };
  return bonusLus(regles, fiche, (b, niveau) => {
    if (!b.posture_id && !b.mesure && !(b.condition in moities)) return null;
    const raisons = [];
    if (b.posture_id) {
      if (!posture || (!posture.cent && posture.posture.id !== b.posture_id)) return null;
      raisons.push(`posture ${trouver(regles.postures, b.posture_id)?.nom ?? b.posture_id}`);
    }
    if (b.condition in moities) {
      const [vraie, texte] = moities[b.condition];
      if (!vraie) return null;
      raisons.push(texte);
    } else if (b.condition && !tenues[b.condition]) return null;
    if (b.mesure) raisons.push(b.mesure === 'chakra' ? `${chakraDuMoment} de chakra` : `${perdue} % de santé perdue`);
    const compte = b.mesure === 'chakra' ? chakraDuMoment : b.mesure === 'sante_perdue' ? perdue : niveau;
    return { valeur: b.valeur + (b.niveaux ? b.pas * Math.floor(compte / b.niveaux) : 0), raison: raisons.join(', ') };
  });
}

/**
 * Le bonus d'armes `b` vise-t-il cette arme (R507) ? Sa famille ; son genre : la catégorie de sa famille (contact, distance ; aucune pour ARME DE
 * MONSTRES), une compétence d'Arme Légère, une arme élémentaire ; sans famille ni genre, toutes. Un bonus « avec deux armes » vise ces deux armes, pas le
 * bouclier qui frappe (degatsDuBouclier).
 */
function viseLArme(regles, b, arme) {
  if (b.condition === 'deux_armes' && arme.id === BOUCLIER_QUI_FRAPPE) return false;
  if (b.arme_famille_id) return b.arme_famille_id === arme.famille_id;
  if (b.arme_genre === 'legeres') return (arme.competences ?? []).includes('arme-legere');
  if (b.arme_genre === 'elementaires') return Boolean(arme.elementaire);
  if (b.arme_genre) return trouver(regles.familles_armes, arme.famille_id)?.categorie === b.arme_genre;
  return true;
}

/** Les emplacements d'armure que couvre chaque zone d'un bonus d'AP ou d'AM (don_bonus.zone, R510). */
const PARTIES_DES_ZONES = Object.freeze({
  tete: ['casque'], torse: ['torse'], bras: ['bras-droit', 'bras-gauche'], jambes: ['jambe-droit', 'jambe-gauche'],
});

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Maîtrises d'armes (décisions R148 à R152, R54, R45 ; migration 0076) : les points de chaque famille se calculent depuis leurs sources — les lignes de
// classe_maitrise_arme des classes prises, les dons acquis, l'accessoire « Un point de maîtrise d'arme » — et les choix de la fiche (`maitrise_choix` :
// la famille de chaque point à choisir) ; rien de calculé n'est enregistré. Les parts de chaque source viennent de la base au build (regles.json :
// `classes[].maitrises[].parts`, `classes[].dons[].maitrise.parts`). Pendant SQL : v_personnage_maitrise_part, v_personnage_maitrise_arme et les règles
// maitrise_* de v_personnage_controle (test/fiche-maitrises.test.mjs les compare).
// ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Les points d'une part à choisir (genre 'choix') d'après les choix de sa source (`notes`) : un par point, du rang 1 à `nombre`, chacun avec la première
 * famille notée à ce rang qui est une option de la part — un choix hors de la liste (ARME DE MONSTRES comprise, R45) ou d'un rang que la part n'a pas
 * n'est pas gardé (comme R119). Au-delà de la limite écrite de la part (R150 : Maître d'arme 2, Combattant libre 3, lignes Bimane, Frappeur et
 * Mercenaire 1 ; seuls les points de cette part comptent), le point est refusé (`refus`) : il compte quand même, comme dans v_personnage_maitrise_arme,
 * et la base le signale (maitrise_meme_famille). `options` de chaque point : celles de la part, sans une famille qui a atteint la limite sur les autres
 * points admis (R150 : elle sort des autres sélecteurs) ; sans limite, la même famille peut revenir. `valeur` : les points que donne ce point.
 */
function pointsAChoisir(part, notes, nombre, valeur) {
  const limite = part.limite ?? null;
  const admis = new Map();
  const choisis = [];
  for (let rang = 1; rang <= nombre; rang += 1) {
    const famille = notes.find((x) => entier(x.rang) === rang && part.options.includes(x.arme_famille_id))?.arme_famille_id ?? null;
    const n = famille ? admis.get(famille) ?? 0 : 0;
    const refus = Boolean(famille) && limite !== null && n >= limite;
    if (famille && !refus) admis.set(famille, n + 1);
    choisis.push({ rang, famille, refus, valeur });
  }
  return choisis.map((c) => ({
    ...c,
    options: limite === null ? part.options : part.options.filter((f) => (admis.get(f) ?? 0) - (c.famille === f && !c.refus ? 1 : 0) < limite),
  }));
}

/**
 * Les sources de maîtrise d'arme de la fiche (décisions R148, R32), dans l'ordre de la fiche : pour chaque classe prise (dès le niveau de classe 1), ses
 * lignes de classe_maitrise_arme puis ses dons acquis qui en donnent (donsAcquis : classe, spécialité jusqu'au niveau atteint, dons à choix choisis) ;
 * puis les accessoires « Un point de maîtrise d'arme » (R54 : maudit, −1). Pas de points du MJ (R148). Chaque source :
 * { source, type: 'classe' | 'don' | 'accessoire', titre, texte (tel qu'écrit), classe: { id, nom, rang } (classe et don), ligne (rang de la ligne dans la
 * classe), niveau et nature (don), emplacement et maudit (accessoire), parts, aChoisir (points sans famille), etat }. Une part : celle des règles
 * ({ rang, genre, points signés, famille, options, limite }) avec, pour une part 'choix', `choisis` : [{ rang (le numéro du point, celui de
 * maitrise_choix), famille (null : à choisir), refus, valeur, options }] (pointsAChoisir ; l'accessoire : un seul point, sa famille dans
 * accessoires[].arme_famille_id, de valeur signée), et pour une part 'suit' (« avec l'arme déterminée avant », le −1 de l'Épéiste : R151), `suit` :
 * { source, titre, classe, famille } — la ligne `au_choix` de la classe du don et la famille choisie pour son point 1 (null : en attente).
 * `etat` (la carte de la source) : 'refus' (une limite écrite dépassée), 'a_choisir' (un point sans famille), 'attente' (une part qui suit une famille
 * pas encore choisie), 'complete'.
 */
export function sourcesDeMaitrise(regles, fiche) {
  const notes = fiche.maitrise_choix ?? [];
  const sources = [];
  for (const c of donsAcquis(regles, fiche)) {
    const classe = { id: c.classe.id, nom: c.classe.nom, rang: c.rang };
    (c.classe.maitrises ?? []).forEach((m, i) => {
      if (m.parts?.length) sources.push({ source: m.source, type: 'classe', titre: `${c.classe.nom} (maîtrise ${i + 1})`, texte: m.brut, classe, ligne: i + 1, parts: m.parts });
    });
    for (const d of c.dons) {
      if (d.maitrise?.parts?.length) sources.push({ source: d.id, type: 'don', titre: `${d.nom} (${c.classe.nom})`, texte: d.effet, classe, niveau: d.niveau, nature: d.nature, parts: d.maitrise.parts });
    }
  }
  const rendues = sources.map((s) => ({
    ...s,
    parts: s.parts.map((p) => (p.genre === 'choix' ? { ...p, choisis: pointsAChoisir(p, notes.filter((x) => x.source === s.source), p.points, 1) } : { ...p })),
  }));
  // R151 : « l'arme déterminée avant », « l'autre arme choisie » — la ligne `au_choix` de la classe du don (une seule : le build l'assure)
  for (const s of rendues) {
    for (const p of s.parts.filter((x) => x.genre === 'suit')) {
      const ligne = ligneAuChoixDeLaClasse(trouver(regles.classes, s.classe.id));
      p.suit = { source: ligne?.source ?? null, titre: rendues.find((x) => x.source === ligne?.source)?.titre ?? null, classe: s.classe.nom, famille: familleDeLaMaitriseAuChoix(fiche, ligne) };
    }
  }
  // l'accessoire « Un point de maîtrise d'arme » (R54, R151) : un point sur une famille au choix parmi les maîtrisables
  const maitrisables = famillesMaitrisables(regles).map((f) => f.id);
  for (const e of effetsDesAccessoires(regles, fiche)) {
    if (e.cible !== 'maitrise_arme' || !e.valeur) continue;
    const choisi = { rang: 1, famille: e.aChoisir ? null : e.cible_id, refus: false, valeur: e.valeur, options: maitrisables };
    rendues.push({
      source: cleDeChoix.accessoire(e.emplacement), type: 'accessoire', titre: e.nom, texte: e.effet.libelle ?? null, emplacement: e.emplacement, maudit: e.valeur < 0,
      parts: [{ rang: 1, genre: 'choix', points: e.valeur, famille: null, options: maitrisables, limite: null, choisis: [choisi] }],
    });
  }
  for (const s of rendues) {
    const points = s.parts.flatMap((p) => p.choisis ?? []);
    s.aChoisir = points.filter((c) => !c.famille).length;
    s.etat = points.some((c) => c.refus) ? 'refus' : s.aChoisir ? 'a_choisir' : s.parts.some((p) => p.genre === 'suit' && !p.suit.famille) ? 'attente' : 'complete';
  }
  return rendues;
}

/** Une part 'suit' dont l'exception écrite (`sauf`, « (sauf si c'est dague) » de l'Épéiste, R346 (6)) est la famille suivie : elle ne retire rien. */
const suitLaFamilleDuSauf = (p) => p.genre === 'suit' && !!p.sauf && p.suit?.famille === p.sauf;

/**
 * Les points de maîtrise de chaque famille maîtrisable (décisions R149, R151, R45 ; les 11 de l'import et celles créées sur le site, R159, dans leur ordre, jamais ARME DE MONSTRES) : la
 * somme de ce que lui donnent les sources (parts imposées, points choisis, parts qui suivent une famille choisie, accessoire), au moins 0 (« sans
 * descendre sous 0 », R151) ; 4 points comptés au plus (`comptes`, plafond maitrise_arme.des_max − maitrise_arme.des_sans_maitrise, R149), `excedent`
 * signalé sans rien refuser ; `des` : 1 + les points comptés ; le dé de la famille, selon la Force pour le Pugilat (deDeLaFamille : `de`, `force`), et sa
 * notation (« 3D10 »). `detail` : d'où viennent ses points, une ligne par source et par genre de part ({ source, titre, genre, points }). `don` : le nom du
 * don qui donne son dé à la famille (deDeLaFamille, décision R505), absent sinon.
 * [{ famille, nom, points, comptes, excedent, des, de, force, notation, detail, don? }].
 */
export function maitrisesParFamille(regles, fiche, sources = sourcesDeMaitrise(regles, fiche)) {
  const apports = [];
  for (const s of sources) {
    for (const p of s.parts) {
      if (p.genre === 'imposee') apports.push({ famille: p.famille, points: p.points, s, genre: p.genre });
      else if (p.genre === 'suit') { if (p.suit.famille && !suitLaFamilleDuSauf(p)) apports.push({ famille: p.suit.famille, points: p.points, s, genre: p.genre }); }
      else for (const c of p.choisis) if (c.famille) apports.push({ famille: c.famille, points: c.valeur, s, genre: p.genre });
    }
  }
  const m = maitriseDArme(regles);
  return famillesMaitrisables(regles).map((f) => {
    const detail = [];
    for (const a of apports.filter((x) => x.famille === f.id)) {
      const ligne = detail.find((d) => d.source === a.s.source && d.genre === a.genre);
      if (ligne) ligne.points += a.points;
      else detail.push({ source: a.s.source, titre: a.s.titre, genre: a.genre, points: a.points });
    }
    const points = Math.max(0, detail.reduce((t, d) => t + d.points, 0));
    const comptes = Math.min(points, m.pointsMax);
    const des = m.desSansMaitrise + comptes;
    const { de, force, don } = deDeLaFamille(regles, fiche, f);
    return { famille: f.id, nom: f.nom, points, comptes, excedent: points - comptes, des, de, force, notation: notationDesDes(de, des), detail, ...(don ? { don } : {}) };
  });
}

/**
 * Les familles de la liste des armes 1 et 2, dans l'ordre de leur maîtrise (demande du propriétaire du 2026-10-23, mot pour mot : « pour les armes il
 * faudrai trier les catégories d'arme dans la dropdown en fonction de leur niveau de maitrise. (les plus hauts d'abord) ensuite parordre alphabétique si
 * même niveau de maitrise ») : le niveau d'une famille est celui de la fiche, ses points comptés (`comptes` de maitrisesParFamille : 4 au plus, R149 ;
 * l'excédent ne départage pas), 0 pour une famille qui n'a pas de ligne de maîtrise (ARME DE MONSTRES, R45) ; à niveau égal, le nom dans l'ordre
 * alphabétique français, sans tenir compte des accents ni des majuscules. Les armes sans famille connue forment le groupe « Autres », à la fin ; l'ordre des
 * armes d'une famille est celui des règles. [{ famille (null : « Autres »), nom, niveau, armes }].
 */
export function groupesDArmesParMaitrise(regles, fiche, maitrises = maitrisesParFamille(regles, fiche)) {
  const niveaux = new Map(maitrises.map((m) => [m.famille, m.comptes]));
  const familles = new Map(regles.familles_armes.map((f) => [f.id, f]));
  const groupes = new Map();
  for (const a of regles.armes) {
    const f = familles.get(a.famille_id) ?? null;
    const cle = f?.id ?? null;
    if (!groupes.has(cle)) groupes.set(cle, { famille: cle, nom: f?.nom ?? 'Autres', niveau: f ? niveaux.get(f.id) ?? 0 : 0, armes: [] });
    groupes.get(cle).armes.push(a);
  }
  return [...groupes.values()].sort((a, b) => (a.famille === null) - (b.famille === null) || b.niveau - a.niveau || collation.compare(a.nom, b.nom));
}

/**
 * Le compteur du bloc Maîtrises (« N points · M à choisir », décision R148, au lieu du quota de R32) : `points`, la somme signée des points de toutes les
 * sources (le −1 de l'Épéiste et d'un accessoire maudit compris) ; `aChoisir`, ceux qui n'ont pas encore de famille (un point à choisir, une part qui
 * suit une famille pas encore choisie) ; `refus`, les points au-delà d'une limite écrite (R150). { points, aChoisir, refus }.
 */
export function compteurDeMaitrise(regles, fiche, sources = sourcesDeMaitrise(regles, fiche)) {
  let points = 0;
  let aChoisir = 0;
  let refus = 0;
  for (const s of sources) {
    for (const p of s.parts) {
      if (p.genre === 'choix') {
        for (const c of p.choisis) {
          points += c.valeur;
          if (!c.famille) aChoisir += Math.abs(c.valeur);
          if (c.refus) refus += 1;
        }
      } else {
        if (!suitLaFamilleDuSauf(p)) points += p.points;
        if (p.genre === 'suit' && !p.suit.famille) aChoisir += Math.abs(p.points);
      }
    }
  }
  return { points, aChoisir, refus };
}

/**
 * Les choix de maîtrise de la fiche qui restent valables, ceux qu'on enregistre (personnage_maitrise_choix, décision R148) : un point d'une part à choisir
 * d'une source acquise, de rang au plus ses points, sur une de ses options ; un point au-delà d'une limite écrite reste (la base le signale, R150). Un choix
 * d'une source qui n'est plus acquise (classe changée, spécialité perdue, niveau baissé, don retiré) ou hors de la liste part, comme acquisChoixValables.
 * L'accessoire garde sa famille dans accessoires[].arme_famille_id. [{ source, rang, arme_famille_id }].
 */
export function maitriseChoixValables(regles, fiche) {
  return sourcesDeMaitrise(regles, fiche).filter((s) => s.type !== 'accessoire').flatMap((s) => s.parts.filter((p) => p.genre === 'choix')
    .flatMap((p) => p.choisis.filter((c) => c.famille).map((c) => ({ source: s.source, rang: c.rang, arme_famille_id: c.famille }))));
}

/** La fiche après le choix de la famille `familleId` (null : retirée) pour le point `rang` de la source `source` (décision R148). { maitrise_choix }. */
export function maitriseApresChoix(fiche, source, rang, familleId) {
  const autres = (fiche.maitrise_choix ?? []).filter((x) => !(x.source === source && entier(x.rang) === rang));
  return { maitrise_choix: familleId ? [...autres, { source, rang, arme_famille_id: familleId }] : autres };
}

// Ce que montre le bloc Maîtrises de la page /fiche/ (décision R148, variante A de la maquette retenue par le propriétaire, « Bloc des sources » : une
// carte par source, le tableau calculé des familles à côté, le compteur dans le coin) : des textes tirés des calculs ci-dessus, sans rien recalculer.

/** Des points signés comme sur la maquette du bloc Maîtrises : « +2 », « −1 » (le signe moins typographique), « 0 ». */
export const pointsSignes = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const pluriel = (n, mot) => `${n} ${mot}${Math.abs(n) > 1 ? 's' : ''}`;
/**
 * « du Mage Bleu », « de l’Omnittant » : la classe dont une part suit la maîtrise au choix (R151 : les classes des parts `suit` sont le Guerrier et les
 * Mages Rouge, Bleu et Vert, toutes au masculin).
 */
const duNomDeClasse = (nom) => (/^[aeiouyhàâäéèêëîïôöûüœ]/i.test(nom) ? `de l’${nom}` : `du ${nom}`);
const NATURES_DE_DON = { specialite: 'Spécialité', choix: 'Don à choix', classe: 'Don de classe' };
const ETATS_DE_SOURCE = { complete: () => 'complète', a_choisir: (s) => `${s.aChoisir} à choisir`, attente: () => 'en attente d’un choix', refus: () => 'limite dépassée' };

/**
 * La carte d'une source de maîtrise d'arme (sourcesDeMaitrise) : son sous-titre (la classe et sa ligne ; la nature du don et son niveau de classe ;
 * l'accessoire, maudit ou non), son état en mots (l'état ne tient jamais à la seule couleur) et une ligne par part imposée ou qui suit, et par point d'une
 * part à choisir. { sousTitre, etat: { cle, libelle }, lignes } ; une ligne :
 *   { genre: 'imposee', points, famille (le nom), marque: 'imposée' } ;
 *   { genre: 'suit', points, famille (le nom, null tant que la maîtrise au choix n'est pas posée), retrait (des points en moins : l'Épéiste), marque
 *     (« suit : maîtrise au choix du Mage Bleu », « retrait · suit : … »), attente (texte, ou null) } (R151) ;
 *   { genre: 'choix', points, rang (le numéro du point), famille (id ou null), options [{ id, nom }] (celles du point, R150 : sans une famille à la limite
 *     écrite ; plus la famille choisie quand elle y est refusée, pour qu'elle reste à l'écran), refus, message (la limite dépassée, ou null), etiquette
 *     (« Famille », « Point 2 »), cle (la tuile du tiroir, cleDeChoix.maitrise ; null pour l'accessoire, dont la tuile est sous les accessoires) }.
 */
export function carteDeMaitrise(regles, s) {
  const nom = (id) => trouver(regles.familles_armes, id)?.nom ?? id;
  const ordre = new Map(regles.familles_armes.map((f, i) => [f.id, i]));
  const sousTitre = s.type === 'classe' ? `Classe ${s.classe.rang} · ligne de maîtrise ${s.ligne}`
    : s.type === 'don' ? `${NATURES_DE_DON[s.nature] ?? 'Don'} · niveau de classe ${s.niveau}`
    : s.maudit ? 'Accessoire maudit : l’effet contraire' : 'Accessoire';
  const choix = s.parts.filter((p) => p.genre === 'choix');
  const seul = choix.length === 1 && choix[0].choisis.length === 1;
  const lignes = s.parts.flatMap((p) => {
    if (p.genre === 'imposee') return [{ genre: 'imposee', points: pointsSignes(p.points), famille: nom(p.famille), marque: 'imposée' }];
    if (p.genre === 'suit') {
      if (suitLaFamilleDuSauf(p)) return []; // « sauf » : rien n'est compté (comme maitrisesParFamille et compteurDeMaitrise), la carte ne l'affiche pas
      const de = duNomDeClasse(p.suit.classe);
      return [{
        genre: 'suit', points: pointsSignes(p.points), famille: p.suit.famille ? nom(p.suit.famille) : null, retrait: p.points < 0,
        marque: `${p.points < 0 ? 'retrait · ' : ''}suit : maîtrise au choix ${de}`,
        attente: p.suit.famille ? null : `Se pose dès que la maîtrise au choix ${de} est choisie.`,
      }];
    }
    return p.choisis.map((c) => {
      const options = c.famille && !c.options.includes(c.famille) ? [...c.options, c.famille].sort((a, b) => (ordre.get(a) ?? 99) - (ordre.get(b) ?? 99)) : c.options;
      const memes = p.choisis.filter((x) => x.famille && x.famille === c.famille).length;
      return {
        genre: 'choix', points: pointsSignes(c.valeur), rang: c.rang, famille: c.famille, options: options.map((id) => ({ id, nom: nom(id) })), refus: c.refus,
        message: c.refus ? `Pas plus de ${pluriel(p.limite, 'point')} dans la même famille : ${nom(c.famille)} en reçoit ${memes} de cette source.` : null,
        etiquette: seul ? 'Famille' : `Point ${c.rang}`,
        cle: s.type === 'accessoire' ? null : cleDeChoix.maitrise(s.source, c.rang),
      };
    });
  });
  return { sousTitre, etat: { cle: s.etat, libelle: (ETATS_DE_SOURCE[s.etat] ?? (() => s.etat))(s) }, lignes };
}

/**
 * Une ligne du tableau des familles du bloc Maîtrises (maitrisesParFamille) : d'où viennent ses points, en mots (« Guerrier (maîtrise 1) +1 »,
 * « Mage saphir (Mage Bleu) +2 (suit un choix) »), le dé qu'un don lui donne (« Artilleur (Grenadier) : D12 », décision R505), et ses alertes : les points
 * au-delà du plafond (R149, « 5 points : 1 au-delà du plafond, non compté », ton 'avertissement' : « ne devrai pas remonter une erreur. Juste un
 * avertissement, surtout quand ils sont imposées », décision R170 ; le calcul ne change pas) ; un total des sources sous 0, ramené à 0 (R151, ton
 * 'info'). { detail: [texte], alertes: [{ ton, texte }] }.
 */
export function ligneDeMaitrise(m) {
  const detail = [...m.detail.map((d) => `${d.titre} ${pointsSignes(d.points)}${d.genre === 'suit' ? ' (suit un choix)' : ''}`), ...(m.don ? [`${m.don} : ${m.de}`] : [])];
  const alertes = [];
  if (m.excedent) alertes.push({ ton: 'avertissement', texte: `${pluriel(m.points, 'point')} : ${m.excedent} au-delà du plafond, non compté${m.excedent > 1 ? 's' : ''}` });
  const brut = m.detail.reduce((t, d) => t + d.points, 0);
  if (brut < 0) alertes.push({ ton: 'info', texte: `${pointsSignes(brut)} en tout : ramené à 0, une famille ne descend jamais sous 0` });
  return { detail, alertes };
}

/**
 * Le compteur du coin du bloc Maîtrises (compteurDeMaitrise, décision R148 : « N points · M à choisir », au lieu de « répartis / quota ») : son texte, son
 * état ('ok', 'manque' quand il reste des points à choisir, 'trop' quand une limite écrite est dépassée, R150 ; null sans aucune source) et son infobulle,
 * les points de chaque source. { texte, etat, infobulle }.
 */
export function presentationDuCompteurDeMaitrise(compteur, sources) {
  const total = (s) => s.parts.reduce((t, p) => t + (p.genre === 'choix' ? p.choisis.reduce((u, c) => u + c.valeur, 0) : p.points), 0);
  const refus = compteur.refus ? ` ; ${pluriel(compteur.refus, 'point')} au-delà d’une limite écrite` : '';
  return {
    texte: `${pluriel(compteur.points, 'point')} · ${compteur.aChoisir} à choisir`,
    etat: !sources.length ? null : compteur.refus ? 'trop' : compteur.aChoisir ? 'manque' : 'ok',
    infobulle: sources.length
      ? `Points de maîtrise des classes, des dons et des accessoires : ${sources.map((s) => `${s.titre} ${pointsSignes(total(s))}`).join(' · ')}${refus}`
      : 'Pas encore de maîtrise : choisissez une classe (ses lignes de maîtrise et celles de ses dons)',
  };
}

/**
 * Le palier d'un cumul de crans (décision R85 : les crans de deux magies s'additionnent, une résistance et une vulnérabilité s'annulent) ; `paliers` :
 * [{ id, libelle, min, max }] (table resistance_palier). Aucun à 0. Aussi pour les créatures invoquées à deux magies (décision R471 (1)).
 */
export const palierDesCrans = (paliers, crans) => (paliers ?? []).find((p) => (p.min === null || crans >= p.min) && (p.max === null || crans <= p.max)) ?? null;

/**
 * Les magies auxquelles une magie est vulnérable (les crans négatifs de sa liste, magie_resistance ; ni ses altérations d'état ni ses types physiques), dans
 * l'ordre des magies : « une vulnérabilité magique possédée en raison de la magie innée » (décision R505 : Ocultomancien « Adaptation »).
 */
const vulnerabilitesMagiques = (regles, magie) => regles.magies.map((m) => m.id)
  .filter((id) => (magie?.resistances ?? []).some((e) => e.type === 'magie' && e.id === id && e.crans < 0));

/** Une immunité dans l'infobulle d'une résistance : d'où elle vient, et la réserve qu'écrit le même texte. */
export const origineDImmunite = ({ nom, reserve }) => `immunisé (${nom})${reserve ? ` : ${reserve}` : ''}`;

/**
 * Résistances et faiblesses du personnage (tableau « Résistance / Faiblesse (Magie et Altération d'état) » de la fiche auto V15.2.2, Personnage!BA2:BI12,
 * demande du propriétaire) : pour chaque magie et chaque altération d'état, la somme de ses crans (guide « Créer sa fiche », Tableau Résistances/Faiblesses :
 * « Deux vulnérabilités à la même magie entraînent une grande vulnérabilité et deux résistances à la même magie entraînent une grande résistance »),
 * rangée dans l'un des six paliers de la fiche (resistance_palier : 3 et plus immunité, 2 grande résistance… −3 et moins sensibilité) ; à 0, rien.
 * Les crans viennent de la magie innée et de la magie acquise (les listes de leur page, magie_resistance) et de ce que les dons écrivent
 * (lib/resistance-texte.mjs ; race : don unique et don de l'ethnie, ligne de l'ethnie dans le tableau de dons ; classes : dons acquis). Une immunité
 * écrite (« Immunisé contre le poison », « Immunité au saignement », « Ne peut pas subir l'état « Fatigue » » : décision R505) met la cible en immunité quels
 * que soient ses crans ; une résistance au choix n'est pas comptée et `auChoix`
 * nomme les dons qui en laissent une, sauf « Au choix parmi les autres » (Drakos orange, décision R124) : une altération des autres lignes du tableau,
 * choisie dans le tiroir (personnage_resistance_choix), comptée une fois choisie ; et sauf une magie au choix ou tirée (décision R137 : Ocultomancien
 * « Résilience » ; plus l'Anansi d'Arcane depuis R339, sans l'Arcane ni la Corruption), la magie choisie de même, avec l'altération d'état de cette magie quand le don
 * l'écrit ; et sauf « une vulnérabilité magique possédée en raison de la magie innée » (décision R505 : Ocultomancien « Adaptation »), +1 cran à UNE magie
 * à laquelle la magie innée est vulnérable : aucune, rien ; une seule, comptée d'office ; plusieurs, choisie de même (`vulnerabilitesMagieInnee`) ;
 * `aChoisir` : [{ source, rang, nom, crans, options (etat_id, ou magie_id quand `magie`), magie, alteration, choisi, fait }]. Les
 * accessoires portés aussi (« Résistance X et Y » : un cran chacune, décision R54), et l'armure élémentaire portée (décisions R165, R166 : ses effets
 * écrits, `regles.armures_elementaires[].resistances` — « +1 cran de résistance au Feu », l'Arcane et la Corruption tels qu'écrits, « immunité à la
 * brûlure » —, comme un accessoire, origine « <nom> (armure élémentaire) » ; sauf incomplète, une partie à 0 : R413),
 * pas encore le reste de l'équipement (armure de base, bouclier).
 * Flagelleur (décision R163) : « Punis-moi ... » donne +1 cran à chaque altération de la liste de résistances de la magie innée, en plus des crans de
 * la magie ; « ... plus fort ! » retire, après tous les autres crans, les crans négatifs des altérations de sa liste de faiblesses (les positifs
 * restent, ceux de l'armure élémentaire compris, R166 ; une ligne ramenée à 0 disparaît) ; pour un personnage du Potentiel Illimité, la magie tirée au
 * D14 par le MJ (un choix de `aChoisir`, `remplaceMagieInnee`, sans `crans`, parmi les 14 magies) tient lieu de magie innée pour ces deux dons
 * seulement, rien tant qu'elle n'est pas choisie (elle n'ouvre aucune armure élémentaire : armuresProposees, R165).
 * En posture Symbiose avec deux magies, la magie désactivée (postureDuMoment, `symbiose.inactive`) perd ses résistances et faiblesses (décision R111 :
 * « La seule perte de la magie sont ses sorts et ses résistances et faiblesses ») : ses listes ne comptent plus, ni dans le cumul ni dans l'annulation
 * avec l'autre magie (R85) ; les dons (ceux qui visent « la magie innée » compris), l'ethnie, les accessoires et l'armure élémentaire (un effet
 * d'équipement, R166, même quand sa magie est la magie désactivée) restent, sauf le cran d'« Adaptation » (R505) quand c'est la magie innée : elle n'a plus
 * de vulnérabilité à réduire, le choix reste fait. `desactivee` : cette magie
 * ({ id, nom }), null sinon. `options.avecLaPosture` (vrai par défaut, la page) : faux, la posture du moment est ignorée, aucune magie n'est
 * désactivée (l'export en tableur, qui écrit les valeurs de la fiche, pas celles de la posture : docs/character-generator.md, « Export »).
 * Les trois types de dégâts physiques (décision R174 : « rajouter les 3 type de physique dans le tableau de résistance », « Oui, palier personnel ») :
 * des cibles `type: 'physique'` (id estoc, frappe ou taille, nom de DEGATS_PHYSIQUES), rangées après les magies et les altérations, dans l'ordre du
 * propriétaire (RESISTANCES_PHYSIQUES : « Estoc, Frappe, Taille ») ; mêmes paliers, crans additionnés comme pour une magie, absentes à 0 comme une
 * magie sans cran. Seule source aujourd'hui : la liste de la magie innée du Potentiel Illimité (magie_resistance, « Surtension corporelle », un cran
 * de moins à chacune : la Vulnérabilité ; origine « Potentiel Illimité (magie innée) »), ni les dons, ni l'équipement (les dons du Mage Bleu
 * « Squelettique » et « Gluant » jouent sur l'armure, pas sur ce palier : degatsRecus, décision R506).
 * Le Mode Hyper actif (décision R172 ; `options.avecLeModeHyper`, comme `avecLaPosture` par défaut : l'export en tableur ne le compte pas), origine
 * « Mode Hyper » : une seule magie, l'immunité à sa magie innée ; deux magies, le palier Grande résistance à chacune (« Très résistant aux deux
 * magies » : un palier fixé, pas un cran ; `palier` de la cible), sauf une magie déjà en immunité, qui le reste (« sauf celles où il est déjà immunisé,
 * qui le restent ») ; le Potentiel Illimité, +1 cran à chacune des quatorze magies (elementsDeDegats : « un cran de résistance de plus à toutes les
 * magies ») et l'annulation de son malus physique (R174 : « le mode hyper se contente d'annuler malus passif du PI ») : les crans négatifs que la
 * liste du Potentiel Illimité donne aux types physiques ne comptent pas, ses crans positifs et ceux d'une autre origine restent. `options.sansMalusPhysique`
 * (null par défaut : le Mode Hyper en décide) force cette annulation (vrai) ou l'empêche (faux).
 * Le Mode Hyper 100 % (R172) : en Symbiose, aucune magie désactivée (R111 levé : postureDuMoment).
 * { paliers: [{ id, libelle, effet, cibles: [{ type, id, nom, crans, immunite, palier?, origines: [{ nom, crans } | { nom, immunite } | { nom, palier }] }] }],
 *   auChoix: [nom], aChoisir, desactivee }
 */
export function resistancesDe(regles, fiche, { avecLaPosture = true, avecLeModeHyper = avecLaPosture, sansMalusPhysique = null } = {}) {
  const innee = trouver(regles.magies, fiche.magie_innee_id);
  const acquise = trouver(regles.magies, fiche.magie_acquise_id);
  const desactivee = avecLaPosture ? postureDuMoment(regles, fiche)?.symbiose?.inactive ?? null : null;
  const hyper = avecLeModeHyper ? modeHyperDuMoment(regles, fiche) : null;
  const sansMalus = sansMalusPhysique ?? Boolean(hyper);
  const cibles = new Map();
  const auChoix = [];
  // les altérations dont « ... plus fort ! » retire les crans négatifs (décision R163), appliqué après tous les crans : id → origine (la première)
  const annulees = new Map();
  const compter = (effet, origine, magieInnee = innee) => {
    // « la magie innée et son altération d'état » : celles du personnage (etat_magie) ; pour un don du Potentiel Illimité, la magie tirée (R163)
    if (effet.type === 'etats_resistes_magie_innee') {
      // « Punis-moi ... » (décision R163) : +crans à chaque altération à laquelle la magie innée résiste, en plus des crans de la magie (« + ça rajoute
      // en plus de ce qui est déjà présent par la magie »)
      for (const e of magieInnee?.resistances ?? []) if (e.type === 'etat' && e.crans > 0) compter({ type: 'etat', id: e.id, crans: effet.crans }, origine);
      return;
    }
    if (effet.type === 'faiblesses_etats_magie_innee') {
      // « ... plus fort ! » (décision R163 : « Les faiblesses de la magie », « Retirer les crans négatifs ») : noté, appliqué après tous les crans
      for (const e of magieInnee?.resistances ?? []) if (e.type === 'etat' && e.crans < 0 && !annulees.has(e.id)) annulees.set(e.id, origine);
      return;
    }
    const type = effet.type === 'magie_innee' ? 'magie' : effet.type === 'etat_magie_innee' ? 'etat' : effet.type;
    const id = effet.type === 'magie_innee' ? magieInnee?.id : effet.type === 'etat_magie_innee' ? magieInnee?.etat_id : effet.id;
    if (!id) return;
    const cle = `${type}:${id}`;
    if (!cibles.has(cle)) cibles.set(cle, { type, id, crans: 0, immunite: false, origines: [] });
    const c = cibles.get(cle);
    if (effet.immunite) c.immunite = true;
    else c.crans += effet.crans;
    c.origines.push(effet.immunite ? { nom: origine, immunite: true, ...(effet.reserve ? { reserve: effet.reserve } : {}) } : { nom: origine, crans: effet.crans });
  };
  const aChoisir = [];
  const lire = (resistances, origine, source) => {
    // la magie qui tient lieu de magie innée pour ce don (décision R163 : « Punis-moi ... », « ... plus fort ! » d'un personnage du Potentiel Illimité,
    // la magie tirée au D14 par le MJ, `remplace_magie_innee`) ; sans elle, la magie innée ; tirée mais pas encore choisie : aucune
    let magieDuDon = innee;
    // « Au choix parmi les autres » (Drakos orange, décision R124 : « Tu peux en avoir un avec +5% Ruse et résisstance Poison ») : l'altération choisie,
    // une des options (les autres lignes du tableau), reçoit ses crans ; une magie au choix ou tirée (décision R137 : Ocultomancien « Résilience »,
    // R339 : plus l'Anansi d'Arcane), la magie choisie, et l'altération d'état de cette magie quand le don l'écrit (`alteration` : etat_magie) ; la magie tirée d'un
    // don qui vise la magie innée (R163), seulement quand la magie innée est celle que nomme sa remarque (`si_magie_innee` : le Potentiel Illimité) ; une
    // vulnérabilité de la magie innée (décision R505 : Ocultomancien « Adaptation »), une des magies auxquelles elle est vulnérable — rien à choisir quand
    // il n'y en a qu'une, comptée d'office, ni quand il n'y en a pas
    for (const c of resistances?.au_choix ?? []) {
      if (c.remplace_magie_innee && fiche.magie_innee_id !== c.si_magie_innee) continue;
      const choisiDe = (x) => (c.magie ? x.magie_id : x.etat_id);
      // « deux magies » (décision R512) : la magie d'un autre rang du même don n'est pas proposée ; enregistrée deux fois, le premier rang seul la compte
      const autresRangs = c.differentes ? (fiche.resistance_choix ?? []).filter((x) => x.source === source && entier(x.rang) !== c.rang) : [];
      const prises = new Set(autresRangs.map((x) => x.magie_id));
      const dejaComptees = new Set(autresRangs.filter((x) => entier(x.rang) < c.rang).map((x) => x.magie_id));
      const propre = (fiche.resistance_choix ?? []).find((x) => x.source === source && entier(x.rang) === c.rang)?.magie_id;
      const options = c.vulnerabilites_magie_innee ? vulnerabilitesMagiques(regles, innee)
        : c.options.filter((id) => !prises.has(id) || (id === propre && !dejaComptees.has(id)));
      const office = Boolean(c.vulnerabilites_magie_innee) && options.length < 2;
      const choix = office ? options.map((id) => ({ source, rang: c.rang, magie_id: id })) : fiche.resistance_choix ?? [];
      const fait = choix.find((x) => x.source === source && entier(x.rang) === c.rang && options.includes(choisiDe(x))) ?? null;
      // en Symbiose, la magie innée désactivée n'a plus de vulnérabilité (R111) : il n'y a rien à réduire, le choix reste fait
      const compte = fait && !(c.vulnerabilites_magie_innee && innee.id === desactivee?.id);
      if (c.remplace_magie_innee) magieDuDon = fait ? trouver(regles.magies, fait.magie_id) : null;
      else if (compte && c.magie) {
        compter({ type: 'magie', id: fait.magie_id, crans: c.crans }, origine);
        const etat = c.alteration ? trouver(regles.magies, fait.magie_id)?.etat_id : null;
        if (etat) compter({ type: 'etat', id: etat, crans: c.crans }, origine);
      } else if (compte) compter({ type: 'etat', id: fait.etat_id, crans: c.crans }, origine);
      if (!office) aChoisir.push({
        source, rang: c.rang, nom: origine, crans: c.crans ?? null, options, magie: Boolean(c.magie), alteration: Boolean(c.alteration),
        ...(c.remplace_magie_innee ? { remplaceMagieInnee: true, de: c.de ?? null } : {}),
        ...(c.vulnerabilites_magie_innee ? { vulnerabilitesMagieInnee: true } : {}),
        choisi: fait ? choisiDe(fait) : null, fait: Boolean(fait),
      });
    }
    for (const e of resistances?.effets ?? []) compter(e, origine, magieDuDon);
    if (resistances?.choix) auChoix.push(origine);
  };
  for (const [magie, role] of [[innee, 'magie innée'], [acquise, 'magie acquise']]) {
    // la magie que la Symbiose désactive : ni ses résistances ni ses faiblesses (décision R111)
    if (!magie || magie.id === desactivee?.id) continue;
    for (const e of magie.resistances ?? []) {
      // le malus physique du Potentiel Illimité, annulé en Mode Hyper (R172, R174) : ses seuls crans négatifs aux types physiques
      if (sansMalus && magie.id === POTENTIEL_ILLIMITE && e.type === 'physique' && e.crans < 0) continue;
      compter(e, `${magie.nom} (${role})`);
    }
  }
  const race = donsDeRace(regles, fiche);
  const ethnie = trouver(regles.ethnies, fiche.ethnie_id)?.nom ?? trouver(regles.races, fiche.race_id)?.nom;
  for (const d of race.dons) lire(d.resistances, d.nom ?? ethnie, d.id);
  if (race.tableau) lire(race.tableau.resistances, race.tableau.titre ?? ethnie, sourceDuTableau(fiche));
  // (les entrées obtenues par un don « Variable » aussi : « Gluant » retire un cran à la Foudre, décision R506)
  for (const { don, nom } of donsDeClasseComptes(regles, fiche)) lire(don.resistances, nom, don.id);
  // accessoires « Résistance X et Y » : un cran chacune ; maudit, une vulnérabilité (décision R54)
  for (const e of effetsDesAccessoires(regles, fiche)) {
    if (e.cible !== 'resistance' || !e.valeur) continue;
    compter({ type: trouver(regles.magies, e.cible_id) ? 'magie' : 'etat', id: e.cible_id, crans: e.valeur }, `${e.nom} (accessoire)`);
  }
  // l'armure élémentaire portée (décisions R165, R166, « Le compter dans ce lot ») : ses crans s'additionnent comme ceux d'un accessoire, une immunité
  // écrite prévaut ; retirés par une partie à 0 (R413, armureElementaireIncomplete), jamais par la Symbiose (effet d'équipement)
  const elementaire = trouver(regles.armures_elementaires ?? [], fiche.armure_elementaire_id);
  // R413 : incomplète (une partie à 0), seuls son AP, son AM et sa solidité comptent : plus de cran de résistance
  if (elementaire && !armureElementaireIncomplete(regles, fiche)) for (const e of elementaire.resistances?.effets ?? []) compter(e, `${elementaire.nom} (armure élémentaire)`);
  // le Mode Hyper actif (décision R172) : le Potentiel Illimité, +1 cran à chacune des quatorze magies ; une seule magie, l'immunité à la magie innée ;
  // deux magies, le palier Grande résistance fixé à chacune (une immunité, écrite ou de crans, prévaut : palierDe)
  if (hyper?.potentielIllimite) for (const m of elementsDeDegats(regles)) compter({ type: 'magie', id: m.id, crans: 1 }, 'Mode Hyper');
  else if (hyper?.uneSeule) {
    if (innee) compter({ type: 'magie', id: innee.id, immunite: true }, 'Mode Hyper');
  } else if (hyper) {
    for (const m of [innee, acquise].filter(Boolean)) {
      compter({ type: 'magie', id: m.id, crans: 0 }, 'Mode Hyper');
      const c = cibles.get(`magie:${m.id}`);
      c.origines.pop();
      c.palier = PALIER_DU_MODE_HYPER_BI;
      c.origines.push({ nom: 'Mode Hyper', palier: (regles.resistance_paliers ?? []).find((p) => p.id === PALIER_DU_MODE_HYPER_BI)?.libelle ?? PALIER_DU_MODE_HYPER_BI });
    }
  }

  // « ... plus fort ! » (décision R163) : après tous les crans (magies, dons, accessoires maudits compris), une altération de la liste de faiblesses de la
  // magie innée (ou tirée) perd ses crans négatifs, quelle qu'en soit l'origine, et garde les positifs (« +1 et −2 donnent +1 ») ; une origine de plus,
  // le don, rend ce qu'il retire (l'infobulle reste juste) ; une ligne ramenée à 0 disparaît (aucun palier) ; une immunité reste
  for (const [id, origine] of annulees) {
    const c = cibles.get(`etat:${id}`);
    const negatifs = (c?.origines ?? []).reduce((s, o) => s + (o.crans < 0 ? o.crans : 0), 0);
    if (!negatifs) continue;
    c.crans -= negatifs;
    c.origines.push({ nom: origine, crans: -negatifs });
  }

  // les magies, puis les altérations, puis les types physiques (R174), chacun dans son ordre (regles.magies, regles.etats, RESISTANCES_PHYSIQUES)
  const listeDe = (type) => (type === 'magie' ? regles.magies : type === 'physique' ? RESISTANCES_PHYSIQUES : regles.etats ?? []);
  const ordreDuType = (type) => ['magie', 'etat', 'physique'].indexOf(type);
  const rang = (c) => listeDe(c.type).findIndex((x) => x.id === c.id);
  const rangees = [...cibles.values()]
    .map((c) => ({ ...c, nom: trouver(listeDe(c.type), c.id)?.nom ?? c.id }))
    .sort((a, b) => ordreDuType(a.type) - ordreDuType(b.type) || rang(a) - rang(b));
  const parCrans = (c) => palierDesCrans(regles.resistance_paliers, c.crans)?.id ?? null;
  // un palier fixé (le Mode Hyper à deux magies) cède à l'immunité, écrite ou de crans (R172)
  const palierDe = (c) => (c.immunite ? 'immunite' : c.palier && parCrans(c) !== 'immunite' ? c.palier : parCrans(c));
  return {
    paliers: (regles.resistance_paliers ?? []).map((p) => ({ id: p.id, libelle: p.libelle, effet: p.effet, cibles: rangees.filter((c) => palierDe(c) === p.id) })),
    auChoix,
    aChoisir,
    desactivee: desactivee ? { id: desactivee.id, nom: desactivee.nom } : null,
  };
}

/**
 * Les attributs, comme la fiche automatique V15.2.2 (Personnage!F14, M14, T14 ; BDD!K30, K32, K34 ; guide, étape 6) :
 *   santé    = classes + race + magie innée + magie acquise + ethnie + accessoires « Santé » + gains de niveau
 *   chakra   = classes + race + magie innée + magie acquise + ethnie + accessoires « Chakra » + gains de niveau
 *   barrière = chakra ÷ 2 (arrondi à l'inférieur) + classes + race + ethnie + accessoires « Barrière »
 * Les bonus chiffrés des dons (décision R502 : bonusDesDons, `dons`) s'ajoutent à chacun ; ceux du chakra montent aussi la moitié que prend la barrière.
 * Ceux du moment (R509 : bonusDuMomentDesDons, `donsDuMoment`) restent à part : `vitesseDonsDuMoment`, `vitesseNageDonsDuMoment`,
 * `initiativeDonsDuMoment` ; les totaux sont ceux de la fiche (tableur).
 * Vitesse et vitesse de nage de la race, de l'ethnie et du métier (décision R37), moins le malus d'une armure lourde (décision R503 : malusDeLArmureLourde,
 * `armureLourde`) ; armure de base : AP/AM de la race et de l'ethnie, et ceux qu'écrivent
 * leurs dons (armureDesDonsDeRace, décision R172), AM de chaque classe magique (guide, étape 6) ; initiative :
 * 1D20 + le bonus de l'Agilité (table initiative_agilite) + le bonus d'initiative du métier (« +X INI », décision R33) : `initiativeBonus` ; 4ᵉ barre
 * (Sang, Âme) de la magie qui en a une ; Corruption au plus le chakra.
 * L'armure portée (effetsDeLArmurePortee, `armurePortee`) ajoute son initiative (`initiativeArmure`) et sa vitesse au sol (`vitesseArmure`), R515 ; son chakra
 * (`detail.chakra.armure`, que suit la moitié de la barrière), sa nage (`vitesseNageArmure`) et le maximum de la 4ᵉ barre de sa ressource
 * (`quatriemeBarre.armure`), R518.
 */
export function attributsDe(regles, fiche) {
  const race = trouver(regles.races, fiche.race_id);
  const ethnie = trouver(regles.ethnies, fiche.ethnie_id);
  const magies = [fiche.magie_innee_id, fiche.magie_acquise_id].map((id) => trouver(regles.magies, id)).filter(Boolean);
  const classes = classesDe(regles, fiche).filter((c) => c.classe);
  // la santé, le chakra et la barrière de départ de la seconde classe ne comptent qu'à partir de son niveau 1 (décision R469 (4)) ; la classe 1, toujours
  const somme = (cle) => classes.filter((c) => c.rang === 1 || c.niveau >= 1).reduce((s, c) => s + c.classe[cle], 0);
  // gains de niveau : deux totaux saisis (personnage.gains_sante, gains_chakra : décision R73, migration 0045)
  const dons = bonusDesDons(regles, fiche);
  // un bonus à zone ne protège qu'un endroit du corps (R510) : hors des totaux, defenseDe l'ajoute à la partie touchée
  const desDons = (cible) => dons.filter((b) => b.cible === cible && !b.zone).reduce((s, b) => s + b.valeur, 0);
  // ce que l'ethnie porte dans ses colonnes, et que le texte de son don redit : un bonus chiffré de ce don le remplace (R502), rien ne compte deux fois
  const donsDuPeuple = donsDeRace(regles, fiche).dons;
  // de même, un don de l'ethnie qui renforce un matériau porté : sa phrase l'emporte sur les AP et AM des colonnes de l'ethnie (décision R510)
  const porteSurLArmure = (d, cle) => Boolean(d.materiau_renforce && d.ethnie_id) && (cle === 'ap' || cle === 'am');
  const deLEthnie = (cle, cible) => (donsDuPeuple.some((d) => aUnBonus(d, cible) || porteSurLArmure(d, cle)) ? 0 : ethnie?.[cle] ?? 0);
  // l'armure portée (décisions R515, R518) : dans les valeurs de la fiche, comme un accessoire ; sa vitesse est celle au sol
  const portee = effetsDeLArmurePortee(regles, fiche);
  const deLArmure = (cle) => portee?.[cle] ?? 0;
  const detail = {
    sante: { classes: somme('sante'), race: race?.sante ?? 0, magies: magies.reduce((s, m) => s + m.sante, 0), ethnie: deLEthnie('sante', 'sante'), accessoires: sommeDesAccessoires(regles, fiche, 'sante'), dons: desDons('sante'), niveaux: entier(fiche.gains_sante) },
    chakra: { classes: somme('chakra'), race: race?.chakra ?? 0, magies: magies.reduce((s, m) => s + m.chakra, 0), ethnie: deLEthnie('chakra', 'chakra'), accessoires: sommeDesAccessoires(regles, fiche, 'chakra'), armure: deLArmure('chakra'), dons: desDons('chakra'), niveaux: entier(fiche.gains_chakra) },
  };
  const total = (d) => Object.values(d).reduce((s, v) => s + v, 0);
  const chakra = total(detail.chakra);
  detail.barriere = {
    chakra: Math.floor(chakra / constante(regles, 'barriere.diviseur_chakra')), classes: somme('barriere'), race: race?.barriere ?? 0, ethnie: deLEthnie('barriere', 'barriere'),
    accessoires: sommeDesAccessoires(regles, fiche, 'barriere'), dons: desDons('barriere'),
  };
  const agilite = caracteristiquesDe(regles, fiche).find((c) => c.id === 'agilite');
  const initiative = regles.initiative.find((i) => i.agilite === agilite?.valeur) ?? null;
  const metier = bonusDuMetier(regles, fiche);
  const initiativeMetier = metier.initiative;
  // la magie qui donne la 4ᵉ barre (Sang ou Nécromancie, incompatibles : magie_incompatibilite) : sa couleur est la classe de cette magie (demande du
  // propriétaire du 2026-10-23 : « La 4eme barre doit être de couleur différente en fonction de la magie qui l'utilise (Sang ou nécromancie) »)
  // à défaut, le don qui « débloque la barre d'âme » ou « de sang » donne celle de la magie qui porte cette ressource (décision R512) : son maximum et sa
  // couleur ; `donDeLaBarre4` le nomme
  const donDeBarre = magies.some((m) => m.barre4) ? null
    : donsDeClasseComptes(regles, fiche).find(({ don }) => don.type === 'passif' && don.debloque_barre) ?? null;
  const magieDeLaBarre4 = magies.find((m) => m.barre4) ?? (donDeBarre ? regles.magies.find((m) => m.barre4?.ressource === donDeBarre.don.debloque_barre) : null) ?? null;
  const barre4 = magieDeLaBarre4?.barre4 ?? null;
  // accessoires (décision R54) : initiative, vitesse (au sol), 4ᵉ barre (« Augmente le maximum de sang ou d'âme »), AP et AM de base
  const acc = (cible) => sommeDesAccessoires(regles, fiche, cible);
  // les bonus du moment (R509), à part : les valeurs de la fiche, que le tableur écrit, ne les comptent pas
  const donsDuMoment = bonusDuMomentDesDons(regles, fiche, { sante: total(detail.sante), chakra });
  const duMoment = (cible) => donsDuMoment.filter((b) => b.cible === cible).reduce((s, b) => s + b.valeur, 0);
  const initiativeAccessoires = acc('initiative');
  // le Mode Hyper actif (décision R172) : la vitesse qu'écrit l'effet de la race (« +2 à la Vitesse », « +3 Vitesse »), lue dans son texte ; comme la
  // posture, une valeur du moment : `vitesseSol` reste celle de la fiche (tableur)
  const vitesseModeHyper = modeHyperDuMoment(regles, fiche)?.vitesse ?? [];
  const armureLourde = malusDeLArmureLourde(regles, fiche);
  return {
    sante: total(detail.sante),
    chakra,
    barriere: total(detail.barriere),
    detail,
    dons,
    // jamais sous 0, quels que soient les malus (l'armure lourde, un don : « Poisson frais » du Namazu, −2 à la nage)
    vitesseSol: race ? Math.max(0, race.vitesse_sol + deLEthnie('vitesse', 'vitesse_sol') + metier.vitesse + acc('vitesse') + desDons('vitesse_sol') + deLArmure('vitesse') + (armureLourde?.sol ?? 0)) : null,
    vitesseNage: race ? (armureLourde?.nageNulle ? 0 : Math.max(0, race.vitesse_nage + deLEthnie('vitesse', 'vitesse_nage') + metier.vitesseNage + desDons('vitesse_nage') + deLArmure('nage'))) : null,
    armureLourde,
    vitesseMetier: metier.vitesse,
    vitesseNageMetier: metier.vitesseNage,
    vitesseAccessoires: acc('vitesse'),
    armurePortee: portee?.nom ?? null,
    vitesseArmure: deLArmure('vitesse'),
    vitesseNageArmure: deLArmure('nage'),
    initiativeArmure: deLArmure('initiative'),
    vitesseDons: desDons('vitesse_sol'),
    vitesseNageDons: desDons('vitesse_nage'),
    donsDuMoment,
    vitesseDonsDuMoment: duMoment('vitesse_sol'),
    // une armure lourde qui empêche de nager (R503) l'empêche aussi avec ces bonus
    vitesseNageDonsDuMoment: armureLourde?.nageNulle ? 0 : duMoment('vitesse_nage'),
    initiativeDonsDuMoment: duMoment('initiative'),
    vitesseModeHyper: vitesseModeHyper.reduce((s, l) => s + l.valeur, 0),
    vitesseModeHyperDetail: vitesseModeHyper,
    // (l'AP et l'AM qu'écrivent les dons de race et d'ethnie, « +2 Armure magique (+2 tous les 5 niveaux) » du Marcass : décision R177, « Oui, toujours »)
    ap: (race?.ap ?? 0) + deLEthnie('ap', 'armure_ap') + armureDesDonsDeRace(regles, fiche, 'ap') + acc('armure_ap') + desDons('armure_ap'),
    am: (race?.am ?? 0) + deLEthnie('am', 'armure_am') + armureDesDonsDeRace(regles, fiche, 'am') + classes.filter((c) => c.magique).length * regles.am_classe_magique + acc('armure_am') + desDons('armure_am'),
    apAccessoires: acc('armure_ap'),
    amAccessoires: acc('armure_am'),
    initiative,
    initiativeMetier,
    initiativeAccessoires,
    initiativeDons: desDons('initiative'),
    initiativeBonus: (initiative?.bonus ?? 0) + initiativeMetier + initiativeAccessoires + deLArmure('initiative') + desDons('initiative'),
    // la posture du moment (décision R100 : Vigilance « +2 initiative ») ; `initiativeBonus` reste celui de la fiche (tableur)
    initiativePosture: postureDuMoment(regles, fiche)?.initiative ?? 0,
    quatriemeBarre: barre4 && {
      ressource: barre4.ressource === 'ame' ? 'Âme' : 'Sang', max: barre4.max + acc('barre4_max') + deLArmure(barre4.ressource),
      magie_id: magieDeLaBarre4.id, classe: magieDeLaBarre4.classe ?? null, ...(donDeBarre ? { don: donDeBarre.nom } : {}),
      ...(deLArmure(barre4.ressource) ? { armure: deLArmure(barre4.ressource) } : {}),
    },
    corruptionMax: chakra,
  };
}

/**
 * Valeurs du moment (étape « En jeu », curseurs : demande du propriétaire), de 0 à leur maximum ; une valeur absente (NULL) est au maximum
 * (data/schema.sql, « État en jeu »), sauf la corruption, à 0 (un personnage n'en a pas tant qu'il n'en a pas reçu). Maximums : santé, barrière et
 * 4ᵉ barre des attributs ; corruption = chakra (guide « Étape 6 : finaliser son personnage » : « son maximum est celui du chakra ») ; chakra actuel = chakra −
 * corruption (guide « Fiche de personnage : Attributs » : « Vous avez par exemple 25 de chakra maximum, si jamais vous avez 2 points de corruption, vous ne pourrez pas
 * monter au-delà de 23/25 car la corruption prend la place »), pour tous, magie de la Corruption innée ou acquise comprise (décision R142 : « le maximum
 * de corruption comme pour tous les autre resent la même valeur que le maximum de chakra et chaque point de corruption empêche de récupérer un point de
 * chakra » ; la mort au maximum n'est épargnée qu'à la Corruption innée ou acquise, pas au Potentiel Illimité, R146).
 * La santé n'a pas de plancher (décision R171 : « La santé du moment peut devenir négative », aucun plancher n'est donné ; guide « Blessures et
 * états » : « Quand sa santé tombe à 0 ou moins, le personnage est dans le coma ») : son `min` est null, une santé enregistrée sous 0 est gardée
 * telle quelle. Les autres valeurs restent au moins à 0 (la barrière comprise, R171).
 * `hors` : la valeur enregistrée dépasse le maximum, ou passe sous le minimum (le curseur, lui, s'arrête au maximum et à 0).
 */
export function valeursDuMoment(regles, fiche, attributs = attributsDe(regles, fiche)) {
  const jauge = (champ, nom, max, vide = max, min = 0) => {
    const v = fiche[champ];
    const enregistree = v === null || v === undefined || v === '' ? null : entier(v);
    const plancher = (x) => (min === null ? x : Math.max(min, x));
    return {
      champ, nom, min, max, valeur: enregistree === null ? vide : Math.min(max, plancher(enregistree)),
      hors: enregistree !== null && (enregistree > max || (min !== null && enregistree < min)),
    };
  };
  const corruption = jauge('corruption', 'Corruption', attributs.corruptionMax, 0);
  const reduction = corruption.valeur;
  return [
    jauge('sante_actuelle', 'Santé actuelle', attributs.sante, attributs.sante, null),
    { ...jauge('chakra_actuel', 'Chakra actuel', Math.max(0, attributs.chakra - reduction)), chakra: attributs.chakra, reduction },
    jauge('barriere_actuelle', 'Barrière actuelle', attributs.barriere),
    corruption,
    ...(attributs.quatriemeBarre?.max != null ? [jauge('barre4_actuelle', `${attributs.quatriemeBarre.ressource} actuel`, attributs.quatriemeBarre.max)] : []),
  ];
}

/**
 * Ce qu'écrit un curseur des valeurs du moment : la valeur, bornée ; et, pour la corruption, le chakra actuel qu'elle laisse — celui d'avant, au plus
 * le nouveau maximum (la corruption qui monte prend la place du chakra ; celle qui baisse ne rend pas de chakra). La santé n'a pas de plancher
 * (décision R171 : son `min` est null). { champ: valeur }.
 */
export function ecrireValeurDuMoment(regles, fiche, champ, valeur) {
  const avant = valeursDuMoment(regles, fiche);
  const jauge = avant.find((j) => j.champ === champ);
  if (!jauge) return {};
  const v = entier(valeur);
  const ecrit = { [champ]: Math.min(jauge.max, jauge.min === null ? v : Math.max(jauge.min, v)) };
  if (champ !== 'corruption') return ecrit;
  const chakra = valeursDuMoment(regles, { ...fiche, ...ecrit }).find((j) => j.champ === 'chakra_actuel');
  return { ...ecrit, chakra_actuel: Math.min(avant.find((j) => j.champ === 'chakra_actuel').valeur, chakra.max) };
}

/**
 * Ce qu'écrivent les boutons + et − d'une valeur du moment (demande du propriétaire) : la valeur affichée plus `ecart` (négatif pour retirer), bornée
 * comme le curseur (ecrireValeurDuMoment), sauf la santé, qui peut passer sous 0 (décision R171). { champ: valeur }.
 */
export function ajusterValeurDuMoment(regles, fiche, champ, ecart) {
  const jauge = valeursDuMoment(regles, fiche).find((j) => j.champ === champ);
  if (!jauge) return {};
  return ecrireValeurDuMoment(regles, fiche, champ, jauge.valeur + entier(ecart));
}

/** Puissance magique du niveau (table niveau_global ; la 5 au niveau 16, décision R16). */
export function puissanceMagique(regles, niveau) {
  return Math.max(0, ...regles.niveaux.filter((n) => n.niveau <= niveau && n.puissance_magique).map((n) => n.puissance_magique));
}

/**
 * Puissance magique (NPM) du niveau pour ce personnage : la puissance magique, sans le palier réservé aux personnages sans magie acquise
 * (v_personnage_controle). Ni le plafond d'une magie innée ni un don n'y comptent (décision R188 (2)) : la Symbiose, les invocations s'en servent ; le
 * choix des sorts prend npmDesSorts.
 */
export function npmMax(regles, fiche) {
  const niveau = niveauGlobal(regles, fiche.xp);
  return Math.max(0, ...regles.niveaux
    .filter((n) => n.niveau <= niveau && n.puissance_magique && (!fiche.magie_acquise_id || !n.puissance_magique_note))
    .map((n) => n.puissance_magique));
}

/**
 * Plus haut NPM des sorts que la fiche choisit (décision R188) : la puissance du niveau (npmMax), bornée par le plafond de sa magie innée quand elle en a
 * un (`regles.magies[].npm_plafond`, magie.npm_plafond : le Potentiel Illimité), relevé par les dons acquis qui en écrivent un (donsAcquis,
 * `npm_plafond`, capacite_npm_plafond : « Semi-complet » de l'Omnittant) : min(npmMax, max(plafond de la magie, plafonds des dons)). Le don relève le
 * plafond sans ouvrir un NPM que le niveau n'ouvre pas (R188 (1)). Sans plafond de la magie innée : npmMax. Seul le choix des sorts est plafonné
 * (R188 (2) : sortsPossibles, les mentions « sorts jusqu'au NPM » de la page et « NPM … au plus » du tableur) ; la Symbiose, les invocations et le
 * multiplicateur des emplacements gardent la puissance du niveau. Comme la règle sort_puissance de v_personnage_controle.
 */
export function npmDesSorts(regles, fiche) {
  const max = npmMax(regles, fiche);
  const plafond = trouver(regles.magies ?? [], fiche.magie_innee_id)?.npm_plafond;
  if (!Number.isInteger(plafond)) return max;
  const releves = donsAcquis(regles, fiche).flatMap((c) => c.dons.map((d) => d.npm_plafond).filter(Number.isInteger));
  return Math.min(max, Math.max(plafond, ...releves));
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Spécialisations magiques (décision R236, Magie V10) : deux par magie (sauf le Potentiel Illimité), leurs sorts aux NPM 3 à 5 (`regles.sorts[]
// .specialisation_id`, `regles.magies[].specialisations`). Le mono-magie (sans magie acquise : Lamia, Corruption innée et Potentiel Illimité compris)
// a les deux de sa magie, le Potentiel Illimité celles de toutes (R236 (2), (7)) ; seul le bi-magie choisit une spécialisation par magie (R236 (3)),
// modifiable à tout moment (R236 (6), comme la spécialité de classe). Pendant de la base : personnage_specialisation_magie et les règles
// sort_hors_specialisation, specialisation_hors_magie de v_personnage_controle (migration 0118).
// ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Le NPM où s'ouvrent les spécialisations : le plus petit NPM d'un sort qui en a une (`specialisation_id` des règles ; 3 à l'import), jamais écrit en
 * dur ; null quand aucun sort n'en a.
 */
export function seuilDesSpecialisations(regles) {
  const niveaux = (regles.sorts ?? []).filter((s) => s.specialisation_id).map((s) => s.niveau);
  return niveaux.length ? Math.min(...niveaux) : null;
}

/**
 * Le bi-magie, seul à choisir ses spécialisations (R236 (3)) : une magie acquise et une magie innée autre que le Potentiel Illimité (comme la règle
 * sort_hors_specialisation de la vue). Le mono-magie, sans magie acquise (Lamia, Corruption innée et Potentiel Illimité compris), a les deux
 * spécialisations de sa magie (R236 (2)).
 */
export const estBiMagie = (fiche) => Boolean(fiche?.magie_acquise_id) && fiche.magie_innee_id !== POTENTIEL_ILLIMITE;

/**
 * Les choix de spécialisation à garder (R236 (3), `fiche.specialisations_magie` : [{ magie_id, specialisation_id }], personnage_specialisation_magie) :
 * au plus un par magie de la fiche (innée ou acquise), d'une spécialisation de cette magie des règles (`magies[].specialisations`) ; le premier de chaque
 * magie, les autres (magie perdue, spécialisation d'une autre magie ou inconnue) partent. Dans l'ordre de la fiche. Le choix d'un mono-magie est gardé
 * sans effet (la base le tolère).
 */
export function specialisationsValables(regles, fiche) {
  const magies = new Set([fiche?.magie_innee_id, fiche?.magie_acquise_id].filter(Boolean));
  const vues = new Set();
  return (fiche?.specialisations_magie ?? []).flatMap((c) => {
    const magie = magies.has(c?.magie_id) ? trouver(regles.magies ?? [], c.magie_id) : null;
    if (!magie || vues.has(c.magie_id) || !(magie.specialisations ?? []).some((s) => s.id === c.specialisation_id)) return [];
    vues.add(c.magie_id);
    return [{ magie_id: c.magie_id, specialisation_id: c.specialisation_id }];
  });
}

/**
 * fiche.specialisations_magie après le choix de la spécialisation `specialisationId` pour la magie `magieId` (null : plus de choix) : sa ligne remplacée.
 * Choisir celle qui est déjà choisie la retire (bascule, comme la spécialité de classe). Une spécialisation qui n'est pas de cette magie ne change rien.
 */
export function specialisationsApresChoix(regles, fiche, magieId, specialisationId) {
  const actuelles = fiche?.specialisations_magie ?? [];
  const autres = actuelles.filter((c) => c?.magie_id !== magieId);
  if (!specialisationId) return autres;
  if (!(trouver(regles.magies ?? [], magieId)?.specialisations ?? []).some((s) => s.id === specialisationId)) return actuelles;
  if (actuelles.some((c) => c?.magie_id === magieId && c.specialisation_id === specialisationId)) return autres;
  return [...autres, { magie_id: magieId, specialisation_id: specialisationId }];
}

/**
 * Les spécialisations que la fiche choisit : pour un bi-magie, une par magie (innée puis acquise) qui en a, quand le NPM de ses sorts (npmDesSorts) atteint
 * le seuil. [{ magie, specialisations, choix (l'id de la spécialisation choisie valable, ou null) }] ; vide pour un mono-magie ou avant le seuil.
 */
export function specialisationsAChoisir(regles, fiche) {
  const seuil = seuilDesSpecialisations(regles);
  if (!estBiMagie(fiche) || seuil === null || npmDesSorts(regles, fiche) < seuil) return [];
  const valables = specialisationsValables(regles, fiche);
  return [fiche.magie_innee_id, fiche.magie_acquise_id].filter(Boolean)
    .map((id) => trouver(regles.magies ?? [], id))
    .filter((m) => m?.specialisations?.length)
    .map((magie) => ({ magie, specialisations: magie.specialisations, choix: valables.find((c) => c.magie_id === magie.id)?.specialisation_id ?? null }));
}

/**
 * Les spécialisations dont les sorts sont ouverts à la fiche (R236) : pour un bi-magie, seulement celles qu'il a choisies ; null pour tous les autres
 * (mono-magie, Potentiel Illimité : tous les sorts de leurs magies). Un bi-magie sans choix pour une magie n'a aucun sort à spécialisation de cette magie.
 */
const specialisationsOuvertes = (regles, fiche) => (estBiMagie(fiche) ? new Set(specialisationsValables(regles, fiche).map((c) => c.specialisation_id)) : null);

/** Vrai si la fiche peut prendre ce sort au regard des spécialisations (sort commun, ou spécialisation ouverte : specialisationsOuvertes). */
const sortOuvert = (ouvertes, sort) => !ouvertes || !sort.specialisation_id || ouvertes.has(sort.specialisation_id);

/**
 * Emplacements de sorts (guide, étape 5 ; Doc « Créer sa fiche » › Tableau magie) : conditions remplies (magie innée, magie acquise, chaque classe
 * magique, chaque don acquis qui compte comme une magie acquise (`condition_emplacements` des règles, capacite_condition_emplacements ; plus aucun don
 * ne l'écrit depuis R345 (6) : « Grimoire » n'existe plus, R189 est abrogée ; il ne donnerait pas de seconde magie)) × puissance magique du niveau (puissanceMagique, jamais le plafond de R188).
 * Avec deux magies, les emplacements du palier 5 s'ouvrent quand même (correction 29 de la fiche).
 * Super-magie (décision R236 (4), (5)) : une condition de plus quand la puissance magique du niveau atteint le seuil des spécialisations
 * (seuilDesSpecialisations : le NPM 3, niveau global 8), que la fiche a une magie innée et pas de magie acquise (mono-magie, Potentiel Illimité compris),
 * comme une magie acquise, sans seconde magie. R236 (5) se lit sans « Grimoire » (R345 (6)) : un Omnittant du Potentiel
 * Illimité de niveau 8 reste à 9 emplacements avec une classe magique ; avec un don `condition_emplacements` acquis (aucun aujourd'hui), elle ne s'ajoute pas. Rendue à part
 * (`superMagie: true`) seulement quand elle compte.
 */
export function emplacementsDeSorts(regles, fiche) {
  const dons = donsAcquis(regles, fiche).reduce((n, c) => n + c.dons.filter((d) => d.condition_emplacements).length, 0);
  const puissance = puissanceMagique(regles, niveauGlobal(regles, fiche.xp));
  const seuil = seuilDesSpecialisations(regles);
  const superMagie = seuil !== null && puissance >= seuil && Boolean(fiche.magie_innee_id) && !fiche.magie_acquise_id && dons === 0;
  const conditions = (fiche.magie_innee_id ? 1 : 0) + (fiche.magie_acquise_id ? 1 : 0) + classesDe(regles, fiche).filter((c) => c.magique).length + dons + (superMagie ? 1 : 0);
  return { conditions, puissance, total: conditions * puissance, ...(superMagie ? { superMagie: true } : {}) };
}

/**
 * Sorts que la fiche peut prendre : de sa magie innée ou acquise (toutes pour le Potentiel Illimité), jusqu'au NPM des sorts (npmDesSorts : la
 * puissance du niveau sous le plafond de R188). Le bi-magie n'a que les sorts communs de ses magies et ceux de la spécialisation choisie pour chacune
 * (R236 (3)) ; le mono-magie et le Potentiel Illimité gardent tous ceux de leurs magies (R236 (2), (7)).
 */
export function sortsPossibles(regles, fiche) {
  const toutes = fiche.magie_innee_id === POTENTIEL_ILLIMITE;
  const magies = new Set([fiche.magie_innee_id, fiche.magie_acquise_id].filter(Boolean));
  const max = npmDesSorts(regles, fiche);
  const ouvertes = specialisationsOuvertes(regles, fiche);
  return regles.sorts.filter((s) => (toutes || magies.has(s.magie_id)) && s.niveau <= max && sortOuvert(ouvertes, s));
}

/**
 * Les sorts dont un livre peut s'apprendre dans l'entraînement (décision R169 : « on peux apprendre n'importe quel "entainement" livre de sort pour
 * n'importe quel sort de sa magie, même si on l'a pas sélectionné » ; réponses du propriétaire : « Tous, quel que soit le NPM », « Oui, toutes les
 * magies » pour le Potentiel Illimité) : tous ceux de la magie innée puis de la magie acquise, quel que soit le NPM ; le Potentiel Illimité, toujours
 * la magie innée (R176 : une fiche qui le met en magie acquise est signalée par la règle mono_magie, la liste n'y ouvre que ses magies), ceux de
 * toutes les magies, comme sortsPossibles. La seule liste des livres (la ligne « Livre de sort » de la page, l'import du tableur la préfère pour un nom
 * ambigu) ; aucun contrôle ne refuse un livre hors d'elle (un livre d'une magie perdue reste, en attente : livresDe). Dans l'ordre des règles.
 * Pour un bi-magie, seulement les sorts communs et ceux d'une spécialisation qu'il a choisie (décision R236 (8) : « Un livre ne peut porter que sur
 * un sort commun ou un sort de la spécialisation choisie »).
 */
export function sortsDesLivres(regles, fiche) {
  const magies = [fiche?.magie_innee_id, fiche?.magie_acquise_id].filter(Boolean);
  const ouvertes = fiche ? specialisationsOuvertes(regles, fiche) : null;
  if (fiche?.magie_innee_id === POTENTIEL_ILLIMITE) return [...(regles.sorts ?? [])];
  return magies.flatMap((m) => (regles.sorts ?? []).filter((s) => s.magie_id === m && sortOuvert(ouvertes, s)));
}

/** Vrai si l'entraînement de la fiche note un livre du sort `sortId` (fiche.livres_sorts, décision R169 ; un seul par sort, R26). */
export const aUnLivre = (fiche, sortId) => Boolean(sortId) && (fiche?.livres_sorts ?? []).some((l) => l?.sort_id === sortId);

/**
 * Les livres de sort de la fiche (décision R169), dans l'ordre de l'entraînement (`rang`) : [{ sort_id, rang, sort (des règles, null s'il n'y est
 * plus), choisi (le sort est dans la liste des sorts), enAttente (il ne l'est pas : son NM n'est pas utilisé, « mis en attente tant que le sort n'est
 * pas réintégré », page « Livre / Parchemin »), horsDesMagies (le sort n'est pas dans sortsDesLivres : magie acquise changée, Livre du Rien ; rien n'est
 * refusé, le livre reste) }]. Un second livre du même sort n'est pas repris (R26).
 */
export function livresDe(regles, fiche) {
  const choisis = new Set((fiche?.sorts ?? []).map((s) => s?.sort_id).filter(Boolean));
  const possibles = new Set(sortsDesLivres(regles, fiche).map((s) => s.id));
  const vus = new Set();
  return [...(fiche?.livres_sorts ?? [])]
    .filter((l) => l?.sort_id && !vus.has(l.sort_id) && vus.add(l.sort_id))
    .sort((a, b) => entier(a.rang) - entier(b.rang))
    .map((l) => ({
      sort_id: l.sort_id, rang: entier(l.rang), sort: trouver(regles.sorts ?? [], l.sort_id) ?? null,
      choisi: choisis.has(l.sort_id), enAttente: !choisis.has(l.sort_id), horsDesMagies: !possibles.has(l.sort_id),
    }));
}

/** Les livres de sort à enregistrer (décision R169) : un par sort (le premier), rangés dans l'ordre (rang 1, 2…). */
export const livresAEnregistrer = (fiche) => {
  const vus = new Set();
  return [...(fiche?.livres_sorts ?? [])].filter((l) => l?.sort_id && !vus.has(l.sort_id) && vus.add(l.sort_id))
    .sort((a, b) => entier(a.rang) - entier(b.rang)).map((l, i) => ({ sort_id: l.sort_id, rang: i + 1 }));
};

/**
 * Niveaux de maîtrise (NM) des sorts (décisions R24, R26, R118, R169). Le NM d'un sort (`niveau_maitrise`, un curseur de 0 à `plafond` sur la page :
 * R118) compte toutes ses origines ; celui d'un livre de sort (un seul par sort, `fiche.livres_sorts`, noté dans l'entraînement) en fait partie sans
 * compter dans le décompte, seulement quand le sort est choisi (R169 ; `livres`) ; le livre d'un sort non choisi attend (`enAttente`, sans rien changer
 * au décompte). Les NM comptés (`comptes` : ceux des sorts sans leurs livres) vont au plus jusqu'à la limite (`limite`), les NM gagnés (`disponibles`) plus
 * ceux du MJ (`mj`, personnage.nm_mj : « Les NM du MJ […] vaudront donc pour toute la fiche », R118). Les NM gagnés : ceux des niveaux (`niveaux`,
 * v_niveau.niveaux_maitrise_cumul) et ceux qu'écrivent les dons acquis (décision R154 : « Gagne 4 niveaux de maîtrise (NM). », Ocultomancien
 * « Maîtrise » ; `nm_gagnes` des règles, capacite_nm_gagne ; `dons` : [{ nom, nm }], pour l'infobulle du décompte), comme la règle sorts_nm_total de
 * v_personnage_controle ; ce ne sont pas des NM du MJ. Sur un sort, au plus `plafond` NM (3, toutes origines comprises), et au plus `maxCompteParSort` comptés : ses NM de niveau au plus `maxParSort`
 * (niveau global − 1, BDD!BB6), plus les NM du MJ (règles sort_nm_max et sorts_nm_total de v_personnage_controle).
 */
export function maitriseDesSorts(regles, fiche) {
  const niveau = niveauGlobal(regles, fiche.xp);
  const sorts = (fiche.sorts ?? []).map((ligne) => nmDuSort(ligne, fiche));
  const maxParSort = Math.max(0, niveau - constante(regles, 'sort.nm_ecart_niveau_global'));
  const niveaux = ligneDeNiveau(regles, niveau).niveaux_maitrise_cumul;
  const dons = donsAcquis(regles, fiche).flatMap((c) => c.dons.filter((d) => d.nm_gagnes).map((d) => ({ nom: `${d.nom} (${c.classe.nom})`, nm: d.nm_gagnes })));
  const disponibles = niveaux + dons.reduce((s, d) => s + d.nm, 0);
  const mj = entier(fiche.nm_mj);
  return {
    plafond: constante(regles, 'sort.nm_max'),
    maxParSort,
    maxCompteParSort: maxParSort + mj,
    total: sorts.reduce((s, x) => s + x.total, 0),
    livres: sorts.reduce((s, x) => s + x.livre, 0),
    enAttente: livresDe(regles, fiche).filter((l) => l.enAttente).length,
    comptes: sorts.reduce((s, x) => s + x.comptes, 0),
    niveaux,
    dons,
    disponibles,
    mj,
    limite: disponibles + mj,
  };
}

/**
 * NM d'un sort de la fiche : en tout, dont celui d'un livre (0 ou 1 : le sort est choisi et l'entraînement note son livre, `fiche` portant
 * `livres_sorts`), et ceux qui comptent dans le décompte (le livre ôté). Décisions R118, R169 : « Si le sort a été amélioré via un livre de sort, alors
 * un NM est offert. A l'affichage le curseur deviens alors de 1 à 3. Le NM donné par le livre ne compte toujours pas dans le total de NM. » : un sort
 * choisi avec son livre se lit à 1 NM au moins, même enregistré à 0 (par l'API ou un import) ; le décompte est celui des règles sort_nm_max et
 * sorts_nm_total de v_personnage_controle (0 pour ce sort).
 */
export function nmDuSort(ligne, fiche) {
  const enregistre = entier(ligne?.niveau_maitrise);
  const livre = aUnLivre(fiche, ligne?.sort_id) ? 1 : 0;
  const total = Math.max(enregistre, livre);
  return { total, livre, comptes: total - livre };
}

/** La ligne d'infobulle d'un sort préparé dont le NM du moment (`nmDuMoment`) dépasse celui du curseur : d'où vient le NM ajouté. */
export const lignesDuNm = ({ base, detail }) => (detail.length ? [`NM ${base}, ${detail.map((d) => `+${d.valeur} ${d.nom}`).join(', ')}`] : []);

/**
 * Le NM d'un sort de la fiche à son moment, celui auquel ses valeurs se lisent (décision R134) : celui de sa ligne (nmDuSort), plus les NM que les dons
 * débloqués donnent au sort préparé (« À l'aise » du Mage Vert : « Donne un NM supplémentaire au sort préparé. Ne peut pas dépasser 3 NM. », ou dans
 * l'écriture de R346 (6), « Le sort influé obtient +1NM. (Maximum 3) » : décision R505 ; lu dans son texte par lib/sort-bonus-texte.mjs, cible `nm`, jamais
 * par le nom du don), sans dépasser leur plafond ni celui d'un sort (constante sort.nm_max).
 * Ces NM ne s'enregistrent pas et ne comptent pas dans le décompte (maitriseDesSorts). `contexte` : contexteDesSorts. { total, base (le NM de la
 * ligne), detail: [{ nom, valeur }] }.
 */
export function nmDuMoment(regles, fiche, ligne, contexte = contexteDesSorts(regles, fiche)) {
  const base = nmDuSort(ligne, fiche).total;
  const sort = trouver(regles.sorts, ligne?.sort_id);
  const detail = [];
  let total = base;
  if (sort && contexte.prepare?.sort_id === sort.id) {
    for (const b of contexte.ecrits.filter((x) => x.cible === 'nm' && !x.raison && viseLeSort(x.vises, sort, fiche, null, true))) {
      const plafond = Math.min(b.max ?? Infinity, constante(regles, 'sort.nm_max'));
      const apres = Math.max(total, Math.min(plafond, total + b.valeur));
      if (apres > total) detail.push({ nom: b.nom, valeur: apres - total });
      total = apres;
    }
  }
  return { total, base, detail };
}

/**
 * Bornes du curseur de NM d'un sort (décisions R118, R169) : « un slider de 0 à 3 », de 1 à 3 quand l'entraînement note un livre de ce sort (la base ne
 * l'impose pas : la page le borne).
 */
export function bornesDuNm(regles, ligne, fiche) {
  return { min: ligne && aUnLivre(fiche, ligne.sort_id) ? 1 : 0, max: constante(regles, 'sort.nm_max') };
}

/** Le sort au NM `valeur` choisi au curseur, borné (bornesDuNm). */
export function sortAuNm(regles, ligne, valeur, fiche) {
  const { min, max } = bornesDuNm(regles, ligne, fiche);
  return { ...ligne, niveau_maitrise: Math.min(max, Math.max(min, entier(valeur))) };
}

/**
 * Le sort choisi `ligne` quand l'entraînement note (`livre` vrai) ou retire son livre (décision R118), `fiche` étant la fiche d'avant le geste : noter
 * le livre lui donne son NM, en plus de ceux qu'il a ; au plafond (3 NM : livreAuPlafond), le sort les garde et le livre prend la place d'un NM compté.
 * Le retirer lui reprend son NM, sauf avec `rendre` : le NM compté qu'il avait pris au plafond est rendu, le sort garde ses NM (la page le sait tant
 * que le curseur n'a pas bougé). Le même sort quand rien ne change. Le livre lui-même (fiche.livres_sorts) : livresApresAjout, livresApresRetrait.
 */
export function sortAvecLivre(regles, fiche, ligne, livre, { rendre = false } = {}) {
  if (Boolean(livre) === aUnLivre(fiche, ligne?.sort_id)) return ligne;
  const nm = entier(ligne?.niveau_maitrise);
  const total = livre ? Math.min(constante(regles, 'sort.nm_max'), nm + 1) : rendre ? nm : Math.max(0, nm - 1);
  return { ...ligne, niveau_maitrise: total };
}

/** Vrai si noter le livre de ce sort choisi prend la place d'un NM compté : le sort, sans livre, est au plafond (sortAvecLivre). */
export const livreAuPlafond = (regles, fiche, ligne) => Boolean(ligne) && !aUnLivre(fiche, ligne.sort_id)
  && entier(ligne.niveau_maitrise) >= constante(regles, 'sort.nm_max');

/**
 * Le sort qui reçoit un livre ajouté (« + Livre de sort », décision R169) : parmi les sorts choisis sans livre, le premier sous le plafond, sinon le
 * premier ; s'ils en ont tous un, le premier sort de sortsDesLivres sans livre ; null quand chaque sort possible a le sien.
 */
export function sortPourUnLivre(regles, fiche) {
  const choisis = (fiche?.sorts ?? []).filter((x) => x?.sort_id && !aUnLivre(fiche, x.sort_id));
  const choisi = choisis.find((x) => !livreAuPlafond(regles, fiche, x)) ?? choisis[0];
  if (choisi) return choisi.sort_id;
  return sortsDesLivres(regles, fiche).find((s) => !aUnLivre(fiche, s.id))?.id ?? null;
}

/** La fiche après un geste sur ses livres : { livres_sorts, sorts }, chaque sort qui ne change pas étant le même objet (la page garde ses lignes). */
const apresLivres = (regles, fiche, livres, gestes) => ({
  livres_sorts: livres,
  sorts: (fiche?.sorts ?? []).map((x) => (x && Object.hasOwn(gestes, x.sort_id) ? sortAvecLivre(regles, fiche, x, gestes[x.sort_id].livre, gestes[x.sort_id]) : x)),
});

/**
 * Un livre du sort `sortId` noté dans l'entraînement (décision R169) : sur n'importe quel sort, choisi ou non ; choisi, il reçoit le NM du livre
 * (sortAvecLivre) ; non choisi, le livre attend (rien d'autre ne change). Un seul livre par sort (R26) : un sort qui en a déjà un, ou pas de sort, ne
 * change rien. { livres_sorts, sorts }.
 */
export function livresApresAjout(regles, fiche, sortId) {
  if (!sortId || aUnLivre(fiche, sortId)) return { livres_sorts: fiche?.livres_sorts ?? [], sorts: fiche?.sorts ?? [] };
  const rang = Math.max(0, ...(fiche?.livres_sorts ?? []).map((l) => entier(l?.rang))) + 1;
  return apresLivres(regles, fiche, [...(fiche?.livres_sorts ?? []), { sort_id: sortId, rang }], { [sortId]: { livre: true } });
}

/**
 * Le livre du sort `sortId` retiré de l'entraînement : le sort choisi perd le NM du livre (`rendre` : sortAvecLivre). { livres_sorts, sorts }.
 */
export function livresApresRetrait(regles, fiche, sortId, { rendre = false } = {}) {
  if (!aUnLivre(fiche, sortId)) return { livres_sorts: fiche?.livres_sorts ?? [], sorts: fiche?.sorts ?? [] };
  return apresLivres(regles, fiche, (fiche.livres_sorts ?? []).filter((l) => l?.sort_id !== sortId), { [sortId]: { livre: false, rendre } });
}

/**
 * Le livre du sort `ancien` porté sur le sort `nouveau` (la liste de sa ligne), à la même place de l'entraînement : comme un retrait puis un ajout,
 * sans perdre de NM (`rendre` pour l'ancien : sortAvecLivre). Un nouveau sort qui a déjà son livre ne change rien. { livres_sorts, sorts }.
 */
export function livresApresChangement(regles, fiche, ancien, nouveau, { rendre = false } = {}) {
  if (!nouveau || ancien === nouveau || !aUnLivre(fiche, ancien) || aUnLivre(fiche, nouveau)) {
    return { livres_sorts: fiche?.livres_sorts ?? [], sorts: fiche?.sorts ?? [] };
  }
  return apresLivres(regles, fiche, (fiche.livres_sorts ?? []).map((l) => (l?.sort_id === ancien ? { ...l, sort_id: nouveau } : l)),
    { [ancien]: { livre: false, rendre }, [nouveau]: { livre: true } });
}

/**
 * Tableau des sorts de la page (demande du propriétaire) : une ligne par emplacement. Chaque ligne propose les sorts possibles (sortsPossibles : magies du
 * personnage, NPM des sorts) moins ceux déjà pris sur les autres lignes ; le sort de la ligne y reste, même s'il n'est plus possible (`horsDesRegles`),
 * pour qu'on le voie et qu'on le change. Il n'y a pas d'emplacement en plus (décision R27) : un sort au-delà des emplacements (XP baissée, magie retirée)
 * a sa ligne `enTrop`, à retirer. Le sort d'une spécialisation que le bi-magie n'a pas choisie (ou changée depuis) est aussi `horsDesRegles` (R236 (3),
 * (6) : comme R27, il reste en rouge, à remplacer ; pendant de la règle sort_hors_specialisation).
 */
export function lignesDeSorts(regles, fiche) {
  const choisis = fiche.sorts ?? [];
  const possibles = sortsPossibles(regles, fiche);
  const emplacements = emplacementsDeSorts(regles, fiche).total;
  const nombre = Math.max(emplacements, choisis.length);
  return Array.from({ length: nombre }, (_, i) => {
    const ligne = choisis[i] ?? null;
    const autres = new Set(choisis.filter((_, j) => j !== i).map((s) => s.sort_id));
    const choix = possibles.filter((s) => !autres.has(s.id));
    const actuel = ligne ? trouver(regles.sorts, ligne.sort_id) : null;
    return { index: i, ligne, sort: actuel, choix, horsDesRegles: Boolean(ligne) && !choix.some((s) => s.id === ligne.sort_id), enTrop: i >= emplacements };
  });
}

/**
 * La liste d'un emplacement de sort (demande du propriétaire) : les sorts possibles groupés par NPM, du plus bas au plus haut ; dans un NPM, dans l'ordre
 * des magies (chacune a sa couleur) puis du classeur. [{ npm, sorts }].
 */
export function sortsParNpm(regles, sorts) {
  const rang = new Map(regles.magies.map((m, i) => [m.id, i]));
  const ordre = (s) => rang.get(s.magie_id) ?? regles.magies.length;
  return [...new Set(sorts.map((s) => s.niveau))].sort((a, b) => a - b)
    .map((npm) => ({ npm, sorts: sorts.filter((s) => s.niveau === npm).sort((a, b) => ordre(a) - ordre(b)) }));
}

/** Dons à choisir pour chaque classe : les groupes de sa classe et de sa spécialité choisie, jusqu'à son niveau de classe. */
export function donsAChoisir(regles, fiche) {
  return classesDe(regles, fiche)
    .filter((c) => c.classe)
    .map((c) => ({
      rang: c.rang,
      classe: c.classe,
      groupes: c.classe.choix.filter((g) => g.niveau <= c.niveau && (g.specialite_id === null || g.specialite_id === c.choix.specialite_id)),
    }));
}

/**
 * Dons choisis qui restent valables après un changement de classe ou de spécialité : ceux d'une classe de la fiche, et de sa spécialité choisie quand ils
 * en dépendent (règle capacite_hors_classe de v_personnage_controle). Un don que les règles ne rangent dans aucun choix est écarté : supprimé depuis le
 * site de dev, ou devenu reçu d'office (un don seul sur sa ligne n'est ni proposé ni enregistré ; D11).
 */
export function donsValables(regles, fiche) {
  const origine = new Map();
  for (const classe of regles.classes) {
    for (const g of classe.choix) for (const o of g.options) origine.set(o.id, { classe_id: classe.id, specialite_id: g.specialite_id });
  }
  return (fiche.capacites ?? []).filter((d) => {
    const o = origine.get(d.capacite_id);
    return Boolean(o) && (fiche.classes ?? []).some((c) => c.classe_id === o.classe_id && (o.specialite_id === null || o.specialite_id === c.specialite_id));
  });
}

// ------------------------------------------------------------------ refonte de la fiche (demandes du propriétaire, 2026-10-11)

/**
 * Le don de base de la race (onglet de la race, race.don_base) sous son nom (demande du propriétaire : « Méditation » ou « Repos » plutôt que « Don
 * de base ») : le texte avant la première parenthèse, et ses parenthèses de premier niveau jointes par « · » (« Méditation (Action 3 fois/jour) (Permet de
 * récupérer 3d6 + 6 chakra (jet de calme en stress)). » → Méditation : « Action 3 fois/jour · Permet de récupérer 3d6 + 6 chakra (jet de calme en
 * stress). »). Un texte d'une autre forme garde l'intitulé « Don de base » et reste tel quel.
 */
export function donDeBase(texte) {
  const brut = String(texte ?? '').trim();
  const i = brut.indexOf('(');
  const nom = i > 0 ? brut.slice(0, i).trim() : '';
  const groupes = [];
  let profondeur = 0;
  let debut = -1;
  let reste = '';
  for (let k = Math.max(i, 0); k < brut.length && i > 0; k += 1) {
    const c = brut[k];
    if (c === '(') {
      if (profondeur === 0) debut = k + 1;
      profondeur += 1;
    } else if (c === ')') {
      profondeur -= 1;
      if (profondeur === 0) groupes.push(brut.slice(debut, k).trim());
    } else if (profondeur === 0) reste += c;
  }
  if (!nom || profondeur !== 0 || !groupes.length || reste.replace(/[\s.]/g, '')) return { nom: 'Don de base', texte: brut || null };
  return { nom, texte: `${groupes.join(' · ')}${reste.includes('.') ? '.' : ''}` };
}

/** Le niveau de classe où se choisit la spécialité : celui de son don de spécialité (le plus bas des dons `specialite` de la classe, 10). */
export const niveauDeSpecialite = (classe) => Math.min(...(classe?.dons ?? []).filter((d) => d.nature === 'specialite').map((d) => d.niveau));

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Infobulles des tuiles de choix (demande du propriétaire du 2026-10-29 : « les tuiles de choix de classe / dons […] devraient avoir une infobulle avec
// leur description ») : les textes de la base, tels qu'écrits (sans les balises du glossaire, comme tout texte des règles de la page), jamais réécrits.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** Les libellés des types d'un don (capacite.type), comme la liste des dons débloqués de la page. */
export const TYPES_DE_DON = Object.freeze({ passif: 'Passif', actif: 'Actif', action: 'Action', reaction: 'Réaction', variable: 'Variable' });

/** Le texte d'un don des règles pour une infobulle : son type et sa précision (« Actif (1 fois/combat) ») s'il en a, puis son effet ; null sans effet. */
export function texteDuDon(don) {
  if (!don?.effet) return null;
  const tete = [TYPES_DE_DON[don.type] ?? don.type, don.precision ? `(${don.precision})` : null].filter(Boolean).join(' ');
  return tete ? `${tete}\n${don.effet}` : don.effet;
}

/** L'infobulle d'une option d'un groupe de dons à choisir (`classe.choix[].options` : { id, nom, type }) : le texte de son don (texteDuDon). */
export const infobulleDuDonAChoisir = (classe, optionId) => texteDuDon((classe?.dons ?? []).find((d) => d.id === optionId));

/**
 * L'infobulle d'une spécialité : sa description ; sans description, l'effet de son cartouche, le don de la spécialité (choix du propriétaire) ; sans
 * l'un ni l'autre (les anciens miroirs de l'Archimage, retirés : R43), null : pas d'infobulle. Le titre de la description (« Description
 * Épéiste ») n'apprend rien de plus : il n'est pas repris. La seule fonction de ce choix.
 */
export function infobulleDeSpecialite(classe, specialite) {
  if (specialite?.description) return specialite.description;
  return (classe?.dons ?? []).find((d) => d.nature === 'specialite' && d.specialite_id === specialite?.id)?.effet || null;
}

/** L'infobulle d'une classe : sa description, sinon null (pas d'infobulle). */
export const infobulleDeClasse = (classe) => classe?.description || null;

/*
 * Les infobulles des options des listes de la fiche (demande du propriétaire : « Il faudrai également une infobulle au survol des choix pour voir ce
 * qu'ils apportent. » ; le métier, les sorts, les armes (catalogue et élémentaires) et l'armure, dans la liste dessinée par le site : src/scripts/liste-choix.mjs) : les
 * textes et valeurs de la base tels qu'écrits (sans balises, comme tout regles.json), une ligne par champ, sous le libellé que le site leur donne déjà
 * (tableau /metiers/, colonnes des sorts des pages de magie, tableaux des armures) ; un champ vide est omis ; rien du tout : null, pas d'infobulle.
 */
const lignesDeChamps = (champs) => champs.filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '').map(([libelle, v]) => `${libelle} : ${v}`);
const infobulleDesLignes = (lignes) => (lignes.length ? lignes.join('\n') : null);

/** L'infobulle d'un métier : ce qu'il apporte (`apport` : Bonus, Artisanat possible, Équipement supplémentaire possible, Avantage possible, tels qu'écrits). */
export const infobulleDeMetier = (metier) => infobulleDesLignes(lignesDeChamps((metier?.apport ?? []).map((a) => [a.libelle, a.texte])));

/**
 * L'infobulle d'un sort (listes des emplacements, du sort préparé et des livres) : sa magie et son NPM (« Feu, NPM 2 », comme l'infobulle du sort choisi),
 * suivis du nom de sa spécialisation s'il en a une (« Arcane, NPM 3 · Construction », initiale seule en majuscule : décisions R260 (1), R270 ; `sort.specialisation_id`, une
 * spécialisation de la magie), puis Type, Coût, Coût secondaire, Portée, Zone, D/S, Effets et Remarque tels qu'écrits, « (+1/NM) » compris (valeurs au NM 0 :
 * la ligne du tableau donne celles du NM choisi). `magie` : l'entrée de regles.magies (facultative).
 */
export function infobulleDeSort(sort, magie = null) {
  if (!sort) return null;
  const specialisation = sort.specialisation_id ? (magie?.specialisations ?? []).find((x) => x.id === sort.specialisation_id) : null;
  return infobulleDesLignes([
    ...(magie ? [`${magie.nom}, NPM ${sort.niveau}${specialisation ? ` · ${nomDeSpecialisation(specialisation.nom)}` : ''}`] : []),
    ...lignesDeChamps([['Type', sort.type], ['Coût', sort.cout], ['Coût secondaire', sort.cout_secondaire], ['Portée', sort.portee], ['Zone', sort.zone],
      ['D/S', sort.dsb], ['Effets', sort.effets], ['Remarque', sort.remarque]]),
  ]);
}

/**
 * L'infobulle d'une arme élémentaire (décision R167) : « Arme élémentaire : <magie> » (l'infobulle de son nom sur la page des armes), puis son effet
 * tel que la fiche l'écrit sous la liste (effetDeLArmeElementaire : l'effet du tableau, la capacité). Décision R401.
 */
export function infobulleDArmeElementaire(arme, magie = null) {
  if (!arme) return null;
  return infobulleDesLignes([magie ? `Arme élémentaire : ${magie.nom}` : null, ...effetDeLArmeElementaire(arme)].filter(Boolean));
}

/** L'infobulle d'une arme du catalogue (réponse du propriétaire : « Chaque arme du catalogue montre son effet au survol, texte de la base tel qu'écrit ») :
 * « Effet : <effet> » (regles.armes[].effet) ; sans effet, null. */
export const infobulleDArme = (arme) => infobulleDesLignes(lignesDeChamps([['Effet', arme?.effet]]));

/**
 * L'infobulle d'une armure de base (son nom, son AP et son AM sont déjà dans l'option, son poids dans le groupe) : Solidité (« uni » pour une armure à
 * solidité unifiée, comme la page des armures), Résistance et Faiblesse (« ×2 Frappe » ; `degats`, sens `resistance` et `vulnerabilite`), Effet tel
 * qu'écrit.
 */
export function infobulleDArmure(armure) {
  if (!armure) return null;
  const nomDuType = new Map(DEGATS_PHYSIQUES);
  const degats = (sens) => (armure.degats ?? []).filter((d) => d.sens === sens)
    .map((d) => `${d.multiplicateur > 1 ? `×${d.multiplicateur} ` : ''}${nomDuType.get(d.type) ?? d.type}`).join(', ');
  return infobulleDesLignes(lignesDeChamps([['Solidité', armure.solidite === null || armure.solidite === undefined ? null : `${armure.solidite}${armure.solidite_uni ? ' uni' : ''}`],
    ['Résistance', degats('resistance')], ['Faiblesse', degats('vulnerabilite')], ['Effet', armure.effet]]));
}

/** L'infobulle d'une armure élémentaire (décision R165) : « <magie> : armure élémentaire », puis ses effets tels qu'écrits, un par ligne. */
export function infobulleDArmureElementaire(armure, magie = null) {
  if (!armure) return null;
  return infobulleDesLignes([magie ? `${magie.nom} : armure élémentaire` : null, ...(armure.effets ?? [])].filter((x) => x && String(x).trim()));
}

/**
 * Le libellé d'une magie tirée qui tient lieu de magie innée pour un don (décision R163 : « Punis-moi ... », « ... plus fort ! » d'un personnage du
 * Potentiel Illimité ; un choix de resistancesDe().aChoisir, `remplaceMagieInnee`) : le tiroir et la liste sous le tableau des résistances.
 */
export const magieTireeParLeMj = (c) => `magie tirée${c.de ? ` au ${c.de}` : ''} par le MJ (tient lieu de magie innée pour ce don)`;

/**
 * La magie que demande une résistance au choix (un choix de resistancesDe().aChoisir, `magie`) : une magie (décision R137), ou une de celles auxquelles la
 * magie innée est vulnérable (`vulnerabilitesMagieInnee`, décision R505 : « Adaptation ») ; le tiroir et la liste sous le tableau des résistances.
 */
export const magieAuChoix = (c) => (c.vulnerabilitesMagieInnee ? 'une magie à laquelle la magie innée est vulnérable' : 'une magie');

/** La clé d'un choix à faire (choixEnAttente), la même sur sa tuile dans la page (`data-choix-cle`). */
export const cleDeChoix = {
  specialite: (rang) => `specialite:${rang}`,
  don: (rang, groupe) => `don:${rang}:${groupe.options[0]?.id}`,
  metierBonus: (rang) => `metier_bonus:${rang}`,
  metierObjet: (rang) => `metier_objet:${rang}`,
  // les objets de départ de la classe : un choix par objet au choix, un seul pour un bi-classé (rang null)
  classeObjet: (rang) => `classe_objet:${rang ?? 'bi'}`,
  accessoire: (emplacement) => `accessoire:${emplacement}`,
  acquis: (source, rang) => `acquis:${source}:${rang}`,
  maitrise: (source, rang) => `maitrise:${source}:${rang}`,
  resistance: (source, rang) => `resistance:${source}:${rang}`,
  donChoix: (source) => `don_choix:${source}`,
  // arme légendaire (décision R524) : son arme d'origine, sa prise en main et le nombre que demandent ses dégâts écrits, par emplacement (1 ou 2)
  armeOrigine: (rang) => `arme_origine:${rang}`,
  armePrise: (rang) => `arme_prise:${rang}`,
  armeNombre: (rang) => `arme_nombre:${rang}`,
  // l'entrée qu'obtient un don « Variable » du Mage Bleu (décision R181) : un choix par don, sa source
  donObtenu: (source) => `don_obtenu:${source}`,
  // la spécialisation d'une magie d'un bi-magie (décision R236 (3)) : un choix par magie
  specialisationMagie: (magieId) => `specialisation_magie:${magieId}`,
};

/**
 * Ce que les accessoires ajoutent aux sorts (décision R54) : `degats` aux sorts d'attaque (« Dégâts magie +N »), `portee` à tous (« Augmente la portée des
 * sorts de +N »), avec le nom de chaque accessoire. { degats, portee, sources: [{ nom, cible, valeur }] }.
 */
export function accessoiresDesSorts(regles, fiche) {
  const sources = effetsDesAccessoires(regles, fiche).filter((e) => (e.cible === 'degats_magie' || e.cible === 'portee_sorts') && e.valeur);
  const somme = (cible) => sources.filter((e) => e.cible === cible).reduce((s, e) => s + e.valeur, 0);
  return { degats: somme('degats_magie'), portee: somme('portee_sorts'), sources: sources.map((e) => ({ nom: e.nom, cible: e.cible, valeur: e.valeur })) };
}

/**
 * Les choix qui restent à faire (demande du propriétaire : les mettre en évidence, le cadre « Choix » en tiroir tant qu'il en reste) : l'ethnie d'une race
 * choisie qui en a, la spécialité d'une
 * classe qui a atteint le niveau de son don de spécialité (le plus bas de ses dons `specialite`, 10), chaque groupe de dons à choisir encore sans choix
 * (donsAChoisir), chaque bonus de métier à choisir (bonusDuMetier), chaque objet de départ à choisir (objetsDuMetier ; objetsDesClasses au niveau 1), le +1 d'une magie innée qui laisse
 * la caractéristique au choix, les points de maîtrise d'arme sans famille et les parts qui suivent une famille pas encore choisie (sourcesDeMaitrise,
 * décisions R148, R151 : nature `maitrise`, sur le premier point à choisir de la source, ou sur la maîtrise au choix suivie ; l'accessoire sans famille
 * reste de nature `accessoire`), les choix d'acquis des dons (acquisDesDons ; « l'arme choisie » attend la maîtrise au choix de sa classe, R152) et les
 * résistances au choix (resistancesDe : d'une ligne du tableau de la race, décision R124 ; à une magie, décision R137), l'entrée qu'obtient un don « Variable » du Mage Bleu
 * (donsVariables, décision R181 : nature `don_obtenu`, une entrée libre de sa liste, ou un choix hors de la liste à refaire) et, pour un bi-magie dont le
 * NPM des sorts atteint le seuil des spécialisations, la spécialisation de chaque magie sans choix valable (specialisationsAChoisir, décision R236 (3) :
 * nature `specialisation_magie`, une par magie). [{ nature, libelle, cle, rang? }] ; vide quand tout est choisi. `cle` désigne le choix (la page
 * y accroche sa tuile, montrée dans l'infobulle de l'élément du tiroir : demande du propriétaire).
 */
export function choixEnAttente(regles, fiche) {
  const attente = [];
  const race = trouver(regles.races, fiche.race_id);
  if (race && !fiche.ethnie_id && ethniesDeLaRace(regles, race.id).length) attente.push({ nature: 'ethnie', cle: 'ethnie', libelle: `Ethnie : ${race.nom}` });
  for (const c of classesDe(regles, fiche)) {
    if (!c.classe || !c.classe.specialites.length) continue;
    if (c.niveau >= niveauDeSpecialite(c.classe) && !c.choix?.specialite_id) attente.push({ nature: 'specialite', rang: c.rang, cle: cleDeChoix.specialite(c.rang), libelle: `Spécialité : ${c.classe.nom}` });
  }
  // la spécialisation de chaque magie d'un bi-magie dont le NPM des sorts atteint le seuil (décision R236 (3)) : un choix par magie sans choix valable ;
  // une fiche d'avant y tombe, rien n'est choisi à la place du joueur
  for (const s of specialisationsAChoisir(regles, fiche)) {
    if (!s.choix) attente.push({ nature: 'specialisation_magie', cle: cleDeChoix.specialisationMagie(s.magie.id), libelle: `Spécialisation magique : ${s.magie.nom}` });
  }
  const choisis = new Set((fiche.capacites ?? []).map((d) => d.capacite_id));
  for (const d of donsAChoisir(regles, fiche)) {
    for (const g of d.groupes) {
      if (!g.options.some((o) => choisis.has(o.id))) attente.push({ nature: 'don', rang: d.rang, cle: cleDeChoix.don(d.rang, g), libelle: `Don ${d.classe.nom} niv. ${g.niveau} : ${g.options.map((o) => o.nom).join(' ou ')}` });
    }
  }
  // l'entrée qu'obtient chaque don « Variable » acquis du Mage Bleu (décision R181 : donsVariables), tant qu'il n'en a pas une de sa liste et qu'il y en
  // reste une libre ; sans entrée libre (Q96), sans magie acquise pour Secondaire : rien à choisir, la fiche le dit ailleurs
  for (const d of donsVariables(regles, fiche).dons) {
    if (d.etat !== 'a_choisir' && !(d.etat === 'hors_liste' && d.options.length)) continue;
    attente.push({
      nature: 'don_obtenu', rang: d.rang, cle: cleDeChoix.donObtenu(d.source),
      libelle: `Don obtenu par ${d.don.nom} (${d.classe.nom}) : ${d.magie.nom}${d.etat === 'hors_liste' ? ' (le choix est hors de la liste)' : ''}`,
    });
  }
  for (const b of bonusDuMetier(regles, fiche).rangs) if (b.aChoisir && !b.retenue) attente.push({ nature: 'metier_bonus', cle: cleDeChoix.metierBonus(b.rang), libelle: `Métier : ${b.texte}` });
  for (const r of objetsDuMetier(regles, fiche.metier_id)) {
    if (r.options.length > 1 && objetChoisi(fiche, r) < 0) attente.push({ nature: 'metier_objet', cle: cleDeChoix.metierObjet(r.rang), libelle: `Objet de départ : ${r.options.map((o) => o.texte).join(' ou ')}` });
  }
  // les objets de départ de la classe, au niveau 1 seulement : ensuite, le personnage a pu s'en servir
  if (niveauGlobal(regles, fiche.xp) === 1) {
    const { maximum, pris, objets } = objetsDesClasses(regles, fiche);
    if (fiche.mode_classe === 'bi') {
      if (pris < maximum) attente.push({ nature: 'classe_objet', cle: cleDeChoix.classeObjet(null), libelle: `Objets de départ des classes : ${pris} sur ${maximum}` });
    } else {
      for (const o of objets) {
        if (o.options.length > 1 && o.choisie < 0) attente.push({ nature: 'classe_objet', cle: cleDeChoix.classeObjet(o.rang), libelle: `Objet de départ : ${o.options.map((x) => x.texte).join(' ou ')}` });
      }
    }
  }
  // un accessoire « Compétence X » ou « +5 dégâts avec une catégorie d'arme » sans sa compétence ou sa famille (décision R54)
  for (const e of effetsDesAccessoires(regles, fiche)) {
    if (!e.aChoisir) continue;
    const quoi = e.cible === 'competence' ? 'compétence' : 'famille d’armes';
    attente.push({ nature: 'accessoire', cle: cleDeChoix.accessoire(e.emplacement), libelle: `Accessoire ${e.nom} : ${quoi} à choisir` });
  }
  // les maîtrises d'armes (décisions R148, R151) : les points sans famille de chaque source (« Maîtrise à choisir : <source> (N point(s)) »), et ce qui
  // suit une maîtrise au choix pas encore posée (« … −1 suit la maîtrise au choix du Guerrier, pas encore choisie », signe et article comme la carte :
  // pointsSignes, duNomDeClasse) ; l'accessoire : plus haut
  for (const s of sourcesDeMaitrise(regles, fiche)) {
    if (s.type === 'accessoire') continue;
    const vide = s.parts.flatMap((p) => p.choisis ?? []).find((c) => !c.famille);
    if (vide) attente.push({ nature: 'maitrise', cle: cleDeChoix.maitrise(s.source, vide.rang), libelle: `Maîtrise à choisir : ${s.titre} (${s.aChoisir} point${s.aChoisir > 1 ? 's' : ''})` });
    for (const p of s.parts.filter((x) => x.genre === 'suit' && !x.suit.famille)) {
      attente.push({
        nature: 'maitrise', cle: p.suit.source ? cleDeChoix.maitrise(p.suit.source, 1) : cleDeChoix.maitrise(s.source, p.rang),
        libelle: `Maîtrise ${s.titre} : ${pointsSignes(p.points)} suit la maîtrise au choix ${duNomDeClasse(p.suit.classe)}, pas encore choisie`,
      });
    }
  }
  const innee = trouver(regles.magies, fiche.magie_innee_id);
  if (innee && !innee.caracteristique_id && !fiche.caracteristique_magie_id) attente.push({ nature: 'carac_magie', cle: 'carac_magie', libelle: `+1 de la magie innée (${innee.nom})` });
  // les bonus d'acquis « X ou Y », « pour les compétences d'arme » (R120), « choisir 2 sur les 3 » (R121), « de l'arme choisie » (R119), « parmi les autres »
  // (R124) et « à répartir au choix » des dons (décision R104)
  const competences = (ids) => ids.map((o) => trouver(regles.competences, o)?.nom ?? o).join(' ou ');
  for (const c of acquisDesDons(regles, fiche).choix) {
    if (c.fait) continue;
    const famille = c.arme ? trouver(regles.familles_armes, c.arme_famille_id) : null;
    attente.push({
      nature: 'acquis', cle: cleDeChoix.acquis(c.source, c.rang),
      // « choisir 2 sur les 3 » (décision R121) : chaque choix du groupe, sans les compétences que les autres ont prises ; « l'arme choisie » (R119, R152) :
      // la compétence quand la famille de la maîtrise au choix en donne plusieurs ; sans cette maîtrise, le bonus l'attend
      libelle: c.repartition ? `Acquis ${c.nom} : ${c.reste} % à répartir`
        : c.arme ? `Acquis ${c.nom} : +${c.valeur} % ${famille ? `${famille.nom} : ${competences(c.options)}` : `— choisissez d’abord la maîtrise au choix de ${c.classe}`}`
        : `Acquis ${c.nom} : +${c.valeur} % ${competences(c.options.filter((o) => !(c.exclues ?? []).includes(o)))}${c.sur ? ` (choix ${c.numero} sur ${c.sur})` : ''}`,
    });
  }
  // la résistance « Au choix parmi les autres » de la ligne du tableau de la race (Drakos orange, décision R124), une magie au choix ou tirée d'un don
  // (décision R137 : Ocultomancien « Résilience » ; R339 : plus l'Anansi d'Arcane), une vulnérabilité de la magie innée (décision R505 : Ocultomancien
  // « Adaptation »), la magie tirée par le MJ qui tient lieu de magie innée pour un don du Flagelleur d'un personnage du Potentiel Illimité (décision R163)
  for (const c of resistancesDe(regles, fiche, { avecLaPosture: false }).aChoisir) {
    if (c.fait) continue;
    const noms = c.options.map((o) => trouver((c.magie ? regles.magies : regles.etats) ?? [], o)?.nom ?? o).join(' ou ');
    attente.push({
      nature: 'resistance', cle: cleDeChoix.resistance(c.source, c.rang),
      libelle: c.remplaceMagieInnee ? `${c.nom} : ${magieTireeParLeMj(c)}`
        : `Résistance ${c.nom} : +${c.crans} cran ${c.magie ? `à ${magieAuChoix(c)} (${noms})${c.alteration ? ' et son altération d’état' : ''}` : noms}`,
    });
  }
  // la famille d'armes ou l'endroit du corps qu'un don acquis demande (décisions R507, R510)
  for (const c of choixDesDons(regles, fiche)) {
    if (!c.fait) attente.push({ nature: 'don_choix', cle: cleDeChoix.donChoix(c.source), libelle: `${c.nom} : ${c.genre === 'famille' ? 'famille d’armes' : 'endroit'} à choisir` });
  }
  // ce qu'une arme légendaire demande (décision R524), tant que c'est absent ou hors bornes
  for (const rang of [1, 2]) attente.push(...choixDeLArmeLegendaire(regles, (fiche.armes ?? []).find((x) => entier(x.rang) === rang), rang));
  // la magie de la posture Symbiose prise avec deux magies (décision R100)
  if (postureDuMoment(regles, fiche)?.symbiose?.aChoisir) attente.push({ nature: 'symbiose', cle: 'symbiose', libelle: 'Magie de la symbiose' });
  return attente;
}

const estADistance = (regles, arme) => (regles.ambidextrie?.types_a_distance ?? []).includes(arme?.type_id);

/**
 * L'effet d'une arme élémentaire (décision R401), comme la page « Pièces élémentaires » l'écrit et comme la page des armes l'affiche
 * (lib/armes-rendu.mjs#htmlDesEffetsElementaires) : sa capacité « Nom (mode) : texte », puis l'effet du tableau tel qu'écrit (`effet` : « Dégâts frappe,
 * +13 dégâts, Ignore 8 AP… », rien n'en est tiré que le bonus, la portée et les types de dégâts). Une ligne par partie.
 */
export function effetDeLArmeElementaire(element) {
  const capacite = [element.capacite_nom, element.capacite_nom && element.capacite_mode ? `(${element.capacite_mode})` : null].filter(Boolean).join(' ');
  return [
    capacite && element.capacite_texte ? `${capacite} : ${element.capacite_texte}` : capacite || element.capacite_texte || null,
    element.effet ?? null,
  ].filter(Boolean);
}

/**
 * L'arme d'une ligne de la fiche (personnage_arme), dans une seule forme pour les calculs (décision R401, qui remplace R167 côté armes : une ligne porte soit
 * une arme du catalogue, `arme_id`, soit l'une des 42 armes élémentaires, `arme_elementaire_id`, chacune issue d'UNE arme de base du catalogue). Une arme
 * du catalogue : l'entrée de `regles.armes` telle quelle. Une arme élémentaire : décrite comme une arme, avec ce que R401 lui donne — { id, nom, famille_id,
 * type_id (ceux de son arme de base, pour la maîtrise et les bonus « des armes de la famille X »), arme_id (l'arme de base), mains (regles.armes_elementaires[]
 * .mains : R167, R401, R518), de (celui de l'arme de base ; null pour un pugilat selon la Force), bonus_degats (« +13 dégâts »),
 * portee (celle du tableau si elle y est écrite, sinon celle de l'arme de base), types_degats (les types physiques écrits par le tableau,
 * regles.armes_elementaires[].types_degats — 'taille', 'estoc', 'frappe' —, puis le type de sa magie, l'identifiant de la magie, `magie_id`, comme typesDeDegats
 * l'écrit pour une magie : « ses dégâts de magie comptent comme des dégâts de cette magie » ; sans type écrit, celui de sa magie seul), solidite
 * (constantes['piece_elementaire.solidite_base'] : « 4 crans », sans matériau ni fer), ignore_ap (null : « Ignore N AP » reste dans l'effet écrit, rien n'en
 * est déduit), competences (au choix du porteur, regles.armes_elementaires[].competences), effet (effetDeLArmeElementaire, lignes jointes), elementaire (la
 * ligne de regles.armes_elementaires : magie_id, classe) } ; null sans arme, pour un identifiant inconnu, ou sans l'arme de base dans les règles.
 */
export function armeDeLaLigne(regles, ligne) {
  if (!ligne) return null;
  if (ligne.arme_id) return trouver(regles.armes, ligne.arme_id);
  if (ligne.objet_legendaire_id) return armeLegendaireDeLaLigne(regles, ligne);
  const element = trouver(regles.armes_elementaires ?? [], ligne.arme_elementaire_id);
  if (!element) return null;
  const base = trouver(regles.armes ?? [], element.arme_id);
  return {
    id: element.id, nom: element.nom, famille_id: base?.famille_id ?? null, type_id: element.type_id, arme_id: element.arme_id, mains: element.mains, de: base?.de ?? null,
    bonus_degats: element.bonus_degats, portee: element.portee ?? base?.portee ?? null, types_degats: [...(element.types_degats ?? []), element.magie_id],
    solidite: constante(regles, 'piece_elementaire.solidite_base'), ignore_ap: null, competences: element.competences ?? [],
    effet: effetDeLArmeElementaire(element).join('\n') || null, elementaire: element,
  };
}

/** L'entrée de regles.armes_legendaires d'une ligne (son objet et le rang de son bloc), ou null. */
const entreeLegendaire = (regles, ligne) => (ligne?.objet_legendaire_id
  ? (regles.armes_legendaires ?? []).find((l) => l.objet_id === ligne.objet_legendaire_id && l.rang === entier(ligne.objet_legendaire_rang)) ?? null : null);

/** Le nombre enregistré d'une ligne (entier), ou null : absent, ou illisible. */
const nombreDeLaLigne = (ligne) => (ligne.nombre === null || ligne.nombre === undefined || ligne.nombre === '' || !Number.isInteger(Number(ligne.nombre)) ? null : Number(ligne.nombre));

/** Vrai si le nombre de la ligne répond aux dégâts écrits : la prise (1 ou 2 mains), ou les unités portées (0 au maximum, sans borne haute s'il n'y en a pas). */
function nombreValable(degats, n) {
  if (degats?.selon_la_prise) return n === 1 || n === 2;
  if (degats?.par_unite !== undefined) return n !== null && n >= 0 && (degats.maximum === undefined || n <= degats.maximum);
  return true;
}

/** Le bonus légendaire du moment (décision R524) : le fixe, celui de la prise choisie, ou n × par unité ; null s'il manque le nombre ou si l'écriture n'est pas lue. */
function bonusLegendaire(degats, n) {
  if (!degats || degats.non_lu !== undefined || !nombreValable(degats, n)) return null;
  if (degats.selon_la_prise) return degats.selon_la_prise[n - 1];
  if (degats.par_unite !== undefined) return degats.par_unite * n;
  return degats.fixe ?? null;
}

/**
 * Une arme légendaire (décision R524) dans la forme commune, avec `legendaire` (son entrée de regles.armes_legendaires) et `origine` (l'arme d'origine de
 * Champicer ou de Foudre étincelante, ou null). Arme unique : les valeurs de l'entrée seules, `de: null` (le dé de sa famille). Avec une arme d'origine, elle
 * en garde la nature (R525) : famille, type, dé et types de dégâts physiques, et, si l'objet ne les écrit pas, compétence, mains et portée ; les types de
 * magie de l'objet s'ajoutent. Ni son bonus, ni ses AP ignorés, ni son effet, ni sa solidité. Tant que l'arme d'origine demandée n'est pas choisie : pas de
 * famille. `bonus_degats` : le bonus légendaire du moment, seul. null : forme ou objet disparu.
 */
function armeLegendaireDeLaLigne(regles, ligne) {
  const l = entreeLegendaire(regles, ligne);
  if (!l) return null;
  const o = l.origine ? trouver(regles.armes ?? [], ligne.arme_origine_id) : null;
  return {
    id: l.id, nom: l.nom, famille_id: o?.famille_id ?? l.famille_id, type_id: o?.type_id ?? null, arme_id: o?.id ?? null,
    mains: l.mains ?? o?.mains ?? null, de: o?.de ?? null, bonus_degats: bonusLegendaire(l.degats, nombreDeLaLigne(ligne)), portee: o?.portee ?? null,
    types_degats: o ? [...new Set([...o.types_degats, ...l.types_degats])] : l.types_degats, solidite: l.solidite,
    ignore_ap: null, competences: l.competences.length ? l.competences : o?.competences ?? [], effet: l.effets.join('\n') || null,
    elementaire: null, legendaire: l, origine: o,
  };
}

/** L'identifiant de liste de l'arme d'une ligne : arme du catalogue, arme élémentaire, ou « <objet>#<bloc> » pour une arme légendaire ; null sans arme. */
export function idDArmeDeLaLigne(ligne) {
  if (!ligne) return null;
  return ligne.arme_id || ligne.arme_elementaire_id || (ligne.objet_legendaire_id ? `${ligne.objet_legendaire_id}#${ligne.objet_legendaire_rang}` : null);
}

/**
 * Le matériau de l'arme d'une ligne (l'entrée de regles.materiaux_armes, ou null) : arme du catalogue, celui de la ligne ; arme élémentaire ou légendaire,
 * aucun, même avec une arme d'origine (R525). Tous les lecteurs du matériau passent par elle.
 */
export function materiauDeLaLigne(regles, ligne) {
  const arme = armeDeLaLigne(regles, ligne);
  if (!arme || arme.elementaire || arme.legendaire) return null;
  return trouver(regles.materiaux_armes, ligne.materiau_id);
}

/** Ce qu'il reste à choisir pour l'arme légendaire de la ligne `rang` : [{ nature, rang, cle, libelle }] (choixEnAttente). */
function choixDeLArmeLegendaire(regles, ligne, rang) {
  const l = entreeLegendaire(regles, ligne);
  if (!l) return [];
  const attente = [];
  if (l.origine && !trouver(regles.armes ?? [], ligne.arme_origine_id)) attente.push({ nature: 'arme_origine', rang, cle: cleDeChoix.armeOrigine(rang), libelle: `${l.nom} : arme d’origine` });
  if (!nombreValable(l.degats, nombreDeLaLigne(ligne))) {
    const prise = Boolean(l.degats.selon_la_prise);
    attente.push({ nature: prise ? 'arme_prise' : 'arme_nombre', rang, cle: (prise ? cleDeChoix.armePrise : cleDeChoix.armeNombre)(rang), libelle: `${l.nom} : ${prise ? 'prise' : l.degats.texte}` });
  }
  return attente;
}

/**
 * Les armes élémentaires que la fiche propose (décision R167 : « la liste des armes propose directement les armes élémentaires de ses magies (innée et
 * acquise, sans le Potentiel Illimité) ») : celles de la magie innée, puis de la magie acquise, dans l'ordre de regles.armes_elementaires ; aucune pour
 * le Potentiel Illimité (un personnage au Potentiel Illimité seul n'en a aucune).
 */
export function armesElementairesProposees(regles, fiche) {
  const magies = [...new Set([fiche.magie_innee_id, fiche.magie_acquise_id].filter((id) => id && id !== POTENTIEL_ILLIMITE_INNE))];
  return magies.flatMap((m) => (regles.armes_elementaires ?? []).filter((a) => a.magie_id === m));
}

/**
 * Les rappels des sorts « Fer » (décision R167 : « la fiche signale seulement quand le sort et l'arme élémentaire ne sont pas du même élément » ; page
 * « Pièces élémentaires » : « Les sorts "fer" sont utilisables sur les armes élémentaires mais il faut évidemment qu'il soit du même élément sinon ça ne
 * marche pas. ») : pour chaque arme élémentaire portée, les sorts « Fer » de la fiche (regles.sorts[].fer, jamais leur nom) d'une autre magie que la
 * sienne (l'élément d'un sort « Fer » est sa magie). Rien n'est compté ni retiré. [{ rang, arme (la ligne de regles.armes_elementaires), sort }].
 */
export function sortsFerDAutreElement(regles, fiche) {
  const fers = [...new Set((fiche.sorts ?? []).map((s) => s?.sort_id).filter(Boolean))].map((id) => trouver(regles.sorts ?? [], id)).filter((s) => s?.fer);
  return [1, 2].flatMap((rang) => {
    const arme = armeDeLaLigne(regles, (fiche.armes ?? []).find((x) => entier(x.rang) === rang))?.elementaire;
    return arme ? fers.filter((s) => s.magie_id !== arme.magie_id).map((sort) => ({ rang, arme, sort })) : [];
  });
}

/**
 * Attaque à deux armes, une dans chaque main (décision R46, regles.ambidextrie) : −20 % à l'attaque de la main directrice (l'arme 1,
 * « arme principale »), −40 % à celle de la main secondaire (l'arme 2) ; réduit de moitié pour une main qui tient une dague, et de moitié en étant de la classe
 * Bimane, les deux se cumulant (« un bimane avec une épée et une dague aura −10 % et −10 % ; avec deux dagues −5 % et −10 % »). Puis les dons acquis qui
 * l'écrivent en toutes lettres : « Réduit de 5% le malus de la deuxième arme » (Équilibré), « Le malus de l'ambidextrie est réduit de 10% pour les deux
 * armes » (Équilibre) ; les autres dons qui en parlent (Directrice, Fausse Patte, Ravageur) sont rendus dans `aPreciser`, sans effet. null quand les deux
 * emplacements ne tiennent pas deux armes de corps à corps. { bimane, mains: [{ main, rang, arme, malus, dague }], aPreciser: [nom] }.
 */
export function attaqueADeuxArmes(regles, fiche) {
  const a = regles.ambidextrie;
  // une arme élémentaire compte comme une arme de son type (décision R167 : armeDeLaLigne)
  const armes = [1, 2].map((rang) => armeDeLaLigne(regles, (fiche.armes ?? []).find((x) => entier(x.rang) === rang)));
  if (!a || armes.some((x) => !x || estADistance(regles, x))) return null;
  const acquis = donsAcquis(regles, fiche);
  const bimane = acquis.some((c) => c.classe.id === a.classe);
  let reductionSecondaire = 0;
  let reductionDeux = 0;
  const aPreciser = [];
  for (const d of acquis.flatMap((c) => c.dons)) {
    const t = String(d.effet ?? '');
    const seconde = /r[ée]duit de (\d+)\s?% le malus de la deuxi[èe]me arme/i.exec(t);
    const deux = /malus de l['’]ambidextrie est r[ée]duit de (\d+)\s?% pour les deux armes/i.exec(t);
    if (seconde) reductionSecondaire += Number(seconde[1]);
    else if (deux) reductionDeux += Number(deux[1]);
    else if (/ambidextr/i.test(t) && !/descendent respectivement/i.test(t)) aPreciser.push(d.nom);
  }
  // une arme légendaire dont le texte parle d'ambidextrie (R524) est nommée à côté du malus, sans être calculée
  for (const x of armes) if (x.legendaire?.ambidextrie && !aPreciser.includes(x.nom)) aPreciser.push(x.nom);
  const mains = [['directrice', a.malus_directrice, reductionDeux], ['secondaire', a.malus_secondaire, reductionDeux + reductionSecondaire]].map(([main, base, reduction], i) => {
    const dague = armes[i].type_id === a.type_dague;
    const malus = Math.max(0, base / (dague ? a.diviseur : 1) / (bimane ? a.diviseur : 1) - reduction);
    return { main, rang: i + 1, arme: armes[i], malus, dague };
  });
  return { bimane, mains, aPreciser };
}

/**
 * Les armes de la fiche après le choix de l'arme `rang` (1 ou 2) : `armeId` vide retire la ligne. `armeId` est une arme du catalogue (`arme_id`) ou une
 * arme élémentaire (`arme_elementaire_id`, décision R167 : la liste propose les deux) ; une ligne ne porte que l'une des deux. Une arme du catalogue
 * choisie sans matériau prend le matériau par défaut, le fer (décision R49 : « le fait de choisir son arme, son matériau (par défaut le fer), et son
 * amélioration recalcule les dégâts ») ; une arme élémentaire n'a pas de matériau (R167 : il est vidé, R49 ne s'applique pas). L'amélioration et
 * l'effet en plus déjà choisis restent (R167 : « Dans la fiche de personnage on ne fait que noter ce que PJ a en sa posession », un seul niveau
 * d'amélioration pour les deux sortes d'arme), comme le matériau d'une arme du catalogue à l'autre ; pas la solidité du moment (décision R74) : une autre
 * arme est neuve, la clé `durabilite` disparaît (à son maximum).
 * Une arme légendaire (`armeId` « <objet>#<bloc> », décisions R524 et R525) pose `objet_legendaire_id` et `objet_legendaire_rang`, sans nombre choisi ni
 * matériau ni amélioration (R527 : pas d'amélioration sur une arme légendaire). À arme d'origine : l'arme du catalogue que l'emplacement portait (ou l'arme
 * d'origine déjà choisie) le devient. Une arme ordinaire ou élémentaire vide les colonnes de la légendaire, et l'amélioration enregistrée sur celle-ci.
 */
export function armesApresChoix(regles, fiche, rang, armeId) {
  const armes = (fiche.armes ?? []).filter((x) => entier(x.rang) !== rang);
  if (!armeId) return armes;
  const avant = (fiche.armes ?? []).find((x) => entier(x.rang) === rang);
  const elementaire = Boolean(trouver(regles.armes_elementaires ?? [], armeId));
  const legendaire = (regles.armes_legendaires ?? []).find((l) => l.id === armeId) ?? null;
  const autre = Boolean(avant) && idDArmeDeLaLigne(avant) !== armeId;
  const ligne = { ...(avant ?? { rang }) };
  // colonne retirée (migration 0206) : une page ouverte avant la mise à jour peut encore la porter
  delete ligne.type_degats_choisi;
  if (legendaire) {
    // la même arme choisie de nouveau garde son arme d'origine et son nombre
    if (!avant || autre) {
      // une arme de monstre n'est pas dans la liste des armes d'origine : elle ne le devient pas
      const origine = legendaire.origine ? [avant?.arme_id, avant?.arme_origine_id].find((id) => id && !trouver(regles.armes, id)?.de_monstre) ?? null : null;
      Object.assign(ligne, {
        arme_id: null, arme_elementaire_id: null, materiau_id: null, objet_legendaire_id: legendaire.objet_id,
        objet_legendaire_rang: legendaire.rang, arme_origine_id: origine, nombre: null,
      });
    }
  } else {
    if (elementaire) Object.assign(ligne, { arme_id: null, arme_elementaire_id: armeId, materiau_id: null });
    else {
      ligne.arme_id = armeId;
      if ('arme_elementaire_id' in ligne) ligne.arme_elementaire_id = null;
    }
    for (const c of ['objet_legendaire_id', 'objet_legendaire_rang', 'arme_origine_id', 'nombre']) if (c in ligne) ligne[c] = null;
  }
  // R527 : ni sur la légendaire choisie, ni celle qu'une ligne d'avant portait, qui ne passe pas à l'arme qui la remplace
  if (legendaire || (avant?.objet_legendaire_id && autre)) ligne.amelioration_id = null;
  if (autre) delete ligne.durabilite;
  if (!legendaire && !elementaire && !ligne.materiau_id && regles.materiau_arme_defaut) ligne.materiau_id = regles.materiau_arme_defaut;
  return [...armes, ligne].sort((a, b) => entier(a.rang) - entier(b.rang));
}

/**
 * Les armes de la fiche après le réglage d'une autre colonne de l'arme `rang` (composition, amélioration, effet en plus : `champ`, `valeur`) ; sans arme
 * à ce rang, rien ne change ; une arme élémentaire garde son matériau vide (décision R167). Composition ou amélioration changées, la solidité du moment
 * est ramenée au nouveau maximum (durabiliteAEcrire : une arme à son maximum le reste, une arme abîmée garde ses crans s'ils tiennent sous le nouveau
 * maximum).
 * Arme légendaire (décisions R524 et R525) : `arme_origine_id` et `nombre` (entier ≥ 0, ou vide), pour elle seule ; `materiau_id` et `amelioration_id` (R527) :
 * ignorés.
 */
export function armesApresReglage(regles, fiche, rang, champ, valeur) {
  return (fiche.armes ?? []).map((x) => {
    if (entier(x.rang) !== rang) return x;
    const entree = entreeLegendaire(regles, x);
    if (champ === 'materiau_id' && !x.arme_id && (x.arme_elementaire_id || x.objet_legendaire_id)) return x;
    if (champ === 'amelioration_id' && x.objet_legendaire_id) return x;
    if (champ === 'arme_origine_id' && !entree?.origine) return x;
    if (champ === 'nombre' && !x.objet_legendaire_id) return x;
    const ligne = { ...x, [champ]: valeur };
    if (champ === 'nombre') {
      const n = String(valeur ?? '').trim() === '' ? null : Math.round(Number(valeur));
      ligne.nombre = Number.isSafeInteger(n) && n >= 0 ? n : null;
    }
    if (champ === 'arme_origine_id') {
      ligne.arme_origine_id = valeur || null;
      ligne.materiau_id = null;
    }
    if ('durabilite' in ligne) ligne.durabilite = durabiliteAEcrire(regles, ligne, ligne.durabilite);
    return ligne;
  });
}

/** La ligne d'amélioration d'une arme de la fiche ; null sans amélioration, et pour une arme légendaire, qui n'en a pas (décision R527). */
export const ameliorationDeLArme = (regles, ligne) => (ligne?.objet_legendaire_id ? null : trouver(regles.ameliorations ?? [], ligne?.amelioration_id) ?? null);

/**
 * Solidité maximale d'une arme de la fiche, en crans (décision R74 : « Un slider qui va de 0 au max de l'arme »). Une arme du catalogue : l'arme forgée de
 * la page « Armes » (décision R51 : les crans de l'arme nue, `regles.armes[].solidite`, de sa composition et de son amélioration « il faut les cumuler
 * mais il est impossible de descendre à moins de 1 ») — le calcul de lib/arme-forge.mjs#forgerArme. Une arme élémentaire (décision R167 : « Solidité :
 * 4 crans + les crans de la ligne d'amélioration choisie », 5 au +5, 6 au +10, sans cumul des lignes ; ni matériau ni fer) :
 * constantes['piece_elementaire.solidite_base'] + `bonus_cran` de la ligne — le calcul de lib/arme-forge.mjs#forgerArmeElementaire. Ce module ne peut pas
 * importer lib/arme-forge.mjs (src/scripts/armes.mjs l'importe) : test/fiche-durabilite.test.mjs compare les deux sur toutes les combinaisons de la base.
 * null sans arme, ou pour une arme sans solidité (arme de monstre, décision R45). Arme légendaire (décisions R524, R525, R527) : la seule valeur écrite par
 * l'objet, sans matériau ni amélioration ; sans valeur écrite, null, arme d'origine comprise.
 */
export function durabiliteMaxDArme(regles, ligne) {
  const arme = armeDeLaLigne(regles, ligne);
  if (!arme || arme.solidite === null || arme.solidite === undefined) return null;
  const materiau = materiauDeLaLigne(regles, ligne);
  const amelioration = ameliorationDeLArme(regles, ligne);
  return Math.max(constante(regles, 'arme.durabilite_min'), entier(arme.solidite) + entier(materiau?.cran_solidite) + entier(amelioration?.bonus_cran));
}

/** Vrai pour une arme légendaire que les règles ne proposent plus (forme retirée, tag de famille ou « Dégâts » vidés sur la page de l'objet) : sa solidité ne se calcule pas (R524). */
const armeLegendaireIrresolue = (regles, ligne) => Boolean(ligne?.objet_legendaire_id) && !armeDeLaLigne(regles, ligne);

/**
 * Ce qui s'enregistre comme solidité du moment d'une arme (personnage_arme.durabilite, décision R74) : null quand elle est à son maximum (ou au-delà),
 * sans valeur, illisible, ou pour une arme sans solidité ; sinon le nombre de crans, arrondi, au moins 0 (0 : l'arme est cassée). Une arme à son
 * maximum suit ainsi sa composition, son amélioration et les règles. Une arme légendaire qui ne se résout pas (armeLegendaireIrresolue) : la valeur
 * enregistrée, telle quelle, pour qu'une arme abîmée ou cassée ne redevienne pas neuve.
 */
export function durabiliteAEcrire(regles, ligne, valeur) {
  if (armeLegendaireIrresolue(regles, ligne)) return valeur ?? null;
  const max = durabiliteMaxDArme(regles, ligne);
  if (max === null || valeur === null || valeur === undefined || String(valeur).trim() === '') return null;
  const n = Number(valeur);
  if (!Number.isFinite(n)) return null;
  const crans = Math.max(0, Math.round(n));
  return crans >= max ? null : crans;
}

/**
 * La solidité de l'arme `rang` (1 ou 2), pour son curseur (décision R74) : { max, actuelle, cassee, detail: [{ nom, valeur }], plancher } — `actuelle`
 * de 0 au maximum (sans valeur enregistrée : le maximum), `cassee` à 0 (« A zéro, l'arme est cassée »), `detail` les crans de l'arme, de sa composition et
 * de son amélioration (comme la tuile « Solidité » de la fiche d'une arme, page « Armes »), `plancher` vrai quand leur somme est ramenée au minimum
 * (R51). null sans arme ou pour une arme sans solidité (arme de monstre).
 */
export function durabiliteDArme(regles, fiche, rang) {
  const ligne = (fiche.armes ?? []).find((x) => entier(x.rang) === rang);
  const max = durabiliteMaxDArme(regles, ligne);
  if (max === null) return null;
  const arme = armeDeLaLigne(regles, ligne);
  const materiau = materiauDeLaLigne(regles, ligne);
  const amelioration = ameliorationDeLArme(regles, ligne);
  const detail = [{ nom: arme.nom, valeur: entier(arme.solidite) }];
  if (entier(materiau?.cran_solidite)) detail.push({ nom: `Composition : ${materiau.nom}`, valeur: entier(materiau.cran_solidite) });
  if (entier(amelioration?.bonus_cran)) detail.push({ nom: `Amélioration niveau ${amelioration.niveau}`, valeur: entier(amelioration.bonus_cran) });
  const v = ligne.durabilite;
  const enregistree = v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v));
  const actuelle = enregistree === null ? max : Math.min(max, Math.max(0, enregistree));
  return { max, actuelle, cassee: actuelle === 0, detail, plancher: detail.reduce((s, d) => s + d.valeur, 0) < max };
}

/** Les armes de la fiche à enregistrer : la solidité du moment de chacune bornée (durabiliteAEcrire), quand elle en a une. */
export function armesValables(regles, fiche) {
  return (fiche.armes ?? []).map((x) => ('durabilite' in x ? { ...x, durabilite: durabiliteAEcrire(regles, x, x.durabilite) } : x));
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Poids portable (décision R165 (6)) : « un enum numérique. 0=Vêtement 1= Léger 2=Intermédiaire 3=Lourd » (lib/fiche-format.mjs#POIDS_DES_ARMURES), qui
// filtre la liste des armures de la fiche, de base comme élémentaires (armuresProposees) ; une armure plus lourde est retirée et notée (retraitsDeLArmureHorsListe).
// Tout se lit dans les textes des règles, jamais par le nom ou l'identifiant d'une classe, d'un don, d'une race ou d'une magie.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** Un texte des règles prêt à lire : minuscules, apostrophes droites, espaces simples (« Maîtrise  les Armures Intermédiaires »). */
const texteALire = (t) => String(t ?? '').toLowerCase().replace(/[’‘]/g, '\'').replace(/\s+/g, ' ');

/**
 * Le poids qu'écrit le texte d'un don (décision R165 (6) : « relevé par les dons débloqués qui écrivent un poids … la valeur écrite ») : « Maîtrise les
 * armures lourdes », « Peut porter une armure lourde », « peut porter les armures lourdes » → 3 ; « Maîtrise les 3 armures » (Templier) → 3 ; « Maîtrise
 * les armures intermédiaires », « Peut porter une armure intermédiaire » → 2 ; de même « légère » → 1. Le plus lourd écrit ; null sans poids écrit.
 * « L'armure lourde ne ralentit plus », « L'armure ne ralentit pas lors de cette action » parlent du malus, pas du poids : null.
 */
export function poidsEcritDuDon(texte) {
  const t = texteALire(texte);
  const lus = [];
  if (/\bma[iî]trise les 3 armures\b/.test(t)) lus.push(3);
  for (const [mot, valeur] of [['lourdes?', 3], ['interm[ée]diaires?', 2], ['l[ée]g[èe]res?', 1]]) {
    if (new RegExp(`\\b(?:ma[iî]trise|peut porter) (?:une|les) armures? ${mot}(?![a-zàâäéèêëîïôöûüç])`).test(t)) lus.push(valeur);
  }
  return lus.length ? Math.max(...lus) : null;
}

/** Vrai si le don de race écrit la catégorie d'armure en plus du Nain (R165 (6) : « Peut porter une catégorie supérieure d'armure selon les classes »). */
const categorieEnPlus = (texte) => /\bpeut porter une cat[ée]gorie sup[ée]rieure d'armure\b/.test(texteALire(texte));
/** Le poids au plus qu'écrit une magie (R165 (6), Potentiel Illimité : « Impossible de porter des armures lourdes … même si la classe vous le permet ») ; null sinon. */
const plafondEcrit = (texte) => (/\bimpossible de porter des armures lourdes\b/.test(texteALire(texte)) ? valeurDuPoids('Lourd') - 1 : null);

/**
 * Le poids portable à partir des textes (décision R165 (6)), dans cet ordre :
 *   1. la base : le plus grand poids de la « Maîtrise Armures » des classes prises (`classes` : leurs `valeur_max`, classe_maitrise_armure.poids_max lu par
 *      lib/fiche-format.mjs#valeurDuPoids) ; 0 sans armure écrite (Mage, Mage Vert, Ocultomancien, Flagelleur ; l'Omnittant écrit « Légère », R345 : « la case ne nomme aucune armure ») ;
 *   2. les dons débloqués qui écrivent un poids le relèvent à la valeur écrite (`dons` : leurs textes, poidsEcritDuDon) ;
 *   3. +1 quand un don de la race l'écrit (`donsDeRace` : « Peut porter une catégorie supérieure d'armure selon les classes », Nain : « +1 dons compris ») ;
 *      l'ethnie pas encore choisie (`donsDesEthnies` : les dons de chaque ethnie de la race, une liste par ethnie), +1 aussi quand chaque ethnie a un don
 *      qui l'écrit (réponse du propriétaire : « Oui, tout Nain (Recommandé) » ; « Les trois ethnies l'écrivent, c'est donc un trait de toute la race.
 *      Évite qu'une fiche de Nain en cours de remplissage perde et note son armure avant le choix de l'ethnie. ») ; un don de forme 'unique' est déjà
 *      dans `donsDeRace` ;
 *   4. au moins le poids qu'écrivent les avantages de la race (`avantages` : Lamia, « peut porter une armure légère même si la classe l'interdit » → 1) ;
 *   5. au plus 3 (POIDS_PORTABLE_MAX : « Si un calcul dépasse lourd (3+) rester à 3 au max ») ;
 *   6. au plus le poids que permet la magie innée (`explicationInnee` : Potentiel Illimité, « Impossible de porter des armures lourdes » → 2), en dernier.
 * Chaque texte est un texte sans balise du glossaire (lib/mots-cles-balises.mjs#texteSansBalises), seul ou { nom, texte } (le nom pour le détail) ; une
 * classe, une valeur seule ou { nom, valeur }. Rend { valeur (0 à 3), poids (son nom), etapes: [{ texte, valeur }] (ce qui a compté, pour l'infobulle) }.
 * @param {{ classes?: Array<number | null | { nom?: string, valeur: number | null }>, dons?: Array<string | { nom?: string, texte: string }>,
 *   donsDeRace?: Array<string | { nom?: string, texte: string }>, donsDesEthnies?: { nom?: string, ethnies: Array<Array<string | { texte: string }>> } | null,
 *   avantages?: string | { nom?: string, texte: string } | null, explicationInnee?: string | { nom?: string, texte: string } | null }} sources
 */
export function poidsPortableDesTextes({ classes = [], dons = [], donsDeRace = [], donsDesEthnies = null, avantages = null, explicationInnee = null } = {}) {
  const lu = (x, cle) => (x !== null && typeof x === 'object' ? { nom: x.nom ?? null, [cle]: x[cle] } : { nom: null, [cle]: x });
  const mot = (v) => POIDS_DES_ARMURES[v];
  const etapes = [];
  let valeur = 0;
  let base = null;
  for (const c of classes.map((x) => lu(x, 'valeur'))) {
    if (Number.isInteger(c.valeur) && (base === null || c.valeur > base.valeur)) base = c;
  }
  if (base) valeur = Math.max(0, base.valeur);
  etapes.push({ texte: base ? `${base.nom ? `${base.nom} : ` : ''}${mot(valeur)} (Maîtrise Armures de la classe)` : 'Aucune armure dans la Maîtrise Armures des classes : Vêtement', valeur });
  for (const d of dons.map((x) => lu(x, 'texte'))) {
    const v = poidsEcritDuDon(d.texte);
    if (v !== null && v > valeur) {
      valeur = v;
      etapes.push({ texte: `${d.nom ?? 'Don'} : ${mot(v)}`, valeur });
    }
  }
  const nain = donsDeRace.map((x) => lu(x, 'texte')).find((d) => categorieEnPlus(d.texte));
  const ethnies = donsDesEthnies?.ethnies ?? [];
  const toutesLesEthnies = !nain && ethnies.length > 0 && ethnies.every((e) => e.some((x) => categorieEnPlus(lu(x, 'texte').texte)));
  if (nain || toutesLesEthnies) {
    valeur += 1;
    const nom = nain ? nain.nom ?? 'Don de race' : `${donsDesEthnies.nom ?? 'Race'} (toutes les ethnies)`;
    etapes.push({ texte: `${nom} : une catégorie supérieure (+1)`, valeur });
  }
  const av = avantages === null ? null : lu(avantages, 'texte');
  const auMoins = av ? poidsEcritDuDon(av.texte) : null;
  if (auMoins !== null && auMoins > valeur) {
    valeur = auMoins;
    etapes.push({ texte: `${av.nom ?? 'Race'} : au moins ${mot(auMoins)}`, valeur });
  }
  if (valeur > POIDS_PORTABLE_MAX) {
    valeur = POIDS_PORTABLE_MAX;
    etapes.push({ texte: `${mot(POIDS_PORTABLE_MAX)} au plus`, valeur });
  }
  const magie = explicationInnee === null ? null : lu(explicationInnee, 'texte');
  const auPlus = magie ? plafondEcrit(magie.texte) : null;
  if (auPlus !== null && valeur > auPlus) {
    valeur = auPlus;
    etapes.push({ texte: `${magie.nom ?? 'Magie innée'} : ${mot(auPlus)} au plus (pas d’armure lourde)`, valeur });
  }
  return { valeur, poids: mot(valeur), etapes };
}

/**
 * Le poids portable de la fiche (décision R165 (6)) : poidsPortableDesTextes avec ses classes prises (niveau de classe ≥ 1, classesDe ;
 * `regles.classes[].maitrise_armures[].valeur_max`), ses dons de classe débloqués (donsAcquis : `effet`), les dons de sa race et de son ethnie (donsDeRace :
 * `texte`) ; l'ethnie pas encore choisie, les dons de chaque ethnie de la race (`regles.ethnies` de la race, dans leur ordre ; `regles.races[].dons` de
 * cette ethnie) ; les avantages de sa race (`regles.races[].avantages`) et l'explication de sa magie innée (`regles.magies[].explication`) : la vraie
 * magie innée (`fiche.magie_innee_id`), jamais la magie tirée d'un don du Flagelleur (R163) ; un Potentiel Illimité garde donc son plafond à 2.
 * { valeur, poids, etapes }
 */
export function poidsPortableDe(regles, fiche) {
  const race = trouver(regles.races ?? [], fiche.race_id);
  const innee = trouver(regles.magies ?? [], fiche.magie_innee_id);
  const donsDesEthnies = race && !fiche.ethnie_id
    ? { nom: race.nom, ethnies: (regles.ethnies ?? []).filter((e) => e.race_id === race.id)
      .map((e) => (race.dons ?? []).filter((d) => Boolean(d.ethnie_id) && d.ethnie_id === e.id).map((d) => d.texte)) }
    : null;
  return poidsPortableDesTextes({
    donsDesEthnies,
    classes: classesDe(regles, fiche).filter((c) => c.classe && c.niveau >= 1)
      .flatMap((c) => (c.classe.maitrise_armures ?? []).map((m) => ({ nom: c.classe.nom, valeur: m.valeur_max }))),
    dons: donsAcquis(regles, fiche).flatMap((c) => c.dons.map((d) => ({ nom: `${d.nom} (${c.classe.nom})`, texte: d.effet }))),
    donsDeRace: race ? donsDeRace(regles, fiche).dons.map((d) => ({ nom: `${race.nom}${d.etiquette ? ` (${d.etiquette})` : ''}`, texte: d.texte })) : [],
    avantages: race?.avantages ? { nom: race.nom, texte: race.avantages } : null,
    explicationInnee: innee?.explication ? { nom: innee.nom, texte: innee.explication } : null,
  });
}

/** Le poids portable de la fiche, de 0 (Vêtement) à 3 (Lourd) : poidsPortableDe(regles, fiche).valeur (décision R165 (6)). */
export const poidsPortable = (regles, fiche) => poidsPortableDe(regles, fiche).valeur;

/** Le poids d'une armure de base (armure.type) ou élémentaire (armure_elementaire.categorie), de 0 à 3 ; null pour une armure « Familier » (R165 (1)). */
export const poidsDeLArmure = (a) => (a ? valeurDuPoids(a.type ?? a.categorie) : null);

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Malus de vitesse d'une armure lourde (décision R503) : « Les Armures de la catégorie "Lourd" retirent 1 point dans la vitesse et rendent la vitesse de nage
// nulle (donc 0) » (guide, « La Vitesse et la Portée »). Comme le poids portable, ce qui le lève se lit dans les textes, jamais par un nom ou un identifiant.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** Le malus d'une armure lourde à la vitesse au sol (regle_constante, un nombre négatif) ; une base d'avant la décision R503 ne l'a pas : aucun malus. */
const CONSTANTE_ARMURE_LOURDE = 'armure.malus_vitesse_lourde';

/**
 * Vrai si un texte dit que l'armure lourde ne ralentit pas : « L'armure lourde ne ralentit plus » (Vindicatif du Cuirassé), « Les armures lourdes ne les
 * ralentissent pas » (avantages du Nain). Une occasion écrite dans la même phrase (« … lors de cette action », « Si santé en dessous de 50%, … ») ou un mode
 * de combat en tête du texte (« (Rage) ») en fait un cas particulier (R128) : faux.
 */
const SANS_RALENTIR = /\b(?:l'|les |une )armures? lourdes? ne (?:l[ea]s? )?ralenti(?:t|ssent) (?:plus|pas)\b/;
const OCCASION_DU_MALUS = /\b(?:si|quand|lorsqu\w*|lors|pendant|durant|tant|apr[eè]s|contre|sous|tours?|niveau|en|dans)\b/;
export const armureLourdeSansRalentir = (texte) => !/^\s*\((?:rage|posture)/i.test(texte ?? '')
  && String(texte ?? '').split(/[.;\n]/).map(texteALire).some((phrase) => SANS_RALENTIR.test(phrase) && !OCCASION_DU_MALUS.test(phrase));
/** Vrai si un effet d'armure écrit « Permet de nager avec l'armure lourde » (armure élémentaire lourde de l'Eau). */
const permetDeNager = (texte) => /\bpermet de nager avec l'armure lourde\b/.test(texteALire(texte));

/**
 * Le malus de l'armure lourde portée (décision R503) : null sans armure du poids « Lourd », de base ou élémentaire ; sinon { nom (l'armure), sol (le malus de la
 * vitesse au sol, négatif ; 0 quand un texte le lève), leve (qui les lève : la race, ou le don passif et sa classe ; null), nageNulle }.
 * Il vient du poids : une armure cassée pèse toujours (décision R158, « Non, elle pèse toujours »). « Ne ralentit pas » lève ce malus, pas la nage nulle (question
 * DA17 de docs/sql/a-valider.md) ; seul l'effet d'une armure qui « permet de nager » la lève, et il cesse avec elle (incomplète : décision R413).
 */
export function malusDeLArmureLourde(regles, fiche) {
  const points = regles.constantes[CONSTANTE_ARMURE_LOURDE];
  const portee = armureDeLaFiche(regles, fiche);
  if (points === undefined || !portee || poidsDeLArmure(portee.armure) !== valeurDuPoids('Lourd')) return null;
  const race = trouver(regles.races, fiche.race_id);
  const leve = [
    ...(race ? [{ nom: race.nom, texte: race.avantages }, ...donsDeRace(regles, fiche).dons.map((d) => ({ nom: race.nom, texte: d.texte }))] : []),
    ...donsAcquis(regles, fiche).flatMap((c) => c.dons.filter((d) => d.type === 'passif').map((d) => ({ nom: `${d.nom} (${c.classe.nom})`, texte: d.effet }))),
  ].find((x) => armureLourdeSansRalentir(x.texte))?.nom ?? null;
  const nage = (portee.armure.effets ?? []).some(permetDeNager) && !armureElementaireIncomplete(regles, fiche);
  return { nom: portee.armure.nom, sol: leve === null ? entier(points) : 0, leve, nageNulle: !nage };
}

/**
 * Les armures que la fiche propose, en une seule liste (décision R165 (5)) : { portable, base: [{ poids, valeur, armures }] (les armures de base dont le
 * poids est au plus le poids portable, par poids, jamais une armure « Familier »), elementaires: [{ magie, armures }] (les armures élémentaires des
 * magies innée et acquise du personnage, « posséder la magie », au plus le poids portable, par poids ; aucune pour une magie qui n'en a pas : le
 * Potentiel Illimité) }. `portable` : celui de la fiche par défaut (poidsPortable). Les magies lues sont `fiche.magie_innee_id` et
 * `fiche.magie_acquise_id`, jamais la magie tirée par le MJ qui tient lieu de magie innée pour un don du Flagelleur (décision R163,
 * resistancesDe().aChoisir[].remplaceMagieInnee) : elle ne sert qu'au calcul du don, un Potentiel Illimité n'a toujours aucune armure élémentaire (R165 (5)).
 */
export function armuresProposees(regles, fiche, portable = poidsPortable(regles, fiche)) {
  const permise = (a) => {
    const p = poidsDeLArmure(a);
    return p !== null && p <= portable;
  };
  const base = POIDS_DES_ARMURES.slice(0, portable + 1).map((poids, valeur) => ({
    poids, valeur, armures: (regles.armures ?? []).filter((a) => permise(a) && poidsDeLArmure(a) === valeur),
  })).filter((g) => g.armures.length);
  const magies = [...new Set([fiche.magie_innee_id, fiche.magie_acquise_id].filter(Boolean))].map((m) => trouver(regles.magies ?? [], m)).filter(Boolean);
  const elementaires = magies.map((magie) => ({
    magie, armures: (regles.armures_elementaires ?? []).filter((a) => a.magie_id === magie.id && permise(a)).sort((a, b) => poidsDeLArmure(a) - poidsDeLArmure(b)),
  })).filter((g) => g.armures.length);
  return { portable, base, elementaires };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Armure portée (décision R95, migration 0055 : « Les emplacement d'armure restent. L'armure peut casser à certains endroits seulement. (sauf si comme
// pour les armures spéciales, elle disposent de durabilité unifiée) . Chaque partie est à réparer individuellement pour remonter (utilisation d'un kit
// de réparation ou métier adapté + matériau) 2) L'amélioration est pour l'armure complète ») : UNE armure, de base (fiche.armure_id et son amélioration
// fiche.armure_amelioration_id, cible « armure ») OU élémentaire (décision R165 : l'armure transformée par une pièce élémentaire, fiche.armure_elementaire_id,
// et son amélioration fiche.armure_amelioration_elementaire_id, cible « armure_elementaire », +1 à +5), jamais les deux (une fiche d'avant qui porte les
// deux est convertie : lib/fiche-format.mjs#armureTransformee, retraitsDeLArmureHorsListe) ; la solidité du moment de chacune de ses six parties
// (fiche.armure_parties : une ligne par partie abîmée, { emplacement_id, solidite }), ou d'elle seule pour une armure à solidité unifiée (emplacement
// « armure-complete »). La réparation (kit, métier, matériau) n'est pas calculée : la solidité se remonte au curseur.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** L'emplacement de la solidité d'une armure à solidité unifiée (personnage_armure_partie, décision R95), aussi l'« armure complète » de la fiche auto. */
export const ARMURE_ENTIERE = 'armure-complete';

/**
 * L'armure que porte la fiche : null sans armure ; sinon { armure (la ligne de regles.armures ou de regles.armures_elementaires), elementaire,
 * amelioration (celle de sa cible seulement, ou null) }. Une fiche d'avant qui porte les deux (R95) : l'armure élémentaire, que la conversion garde (R165 (8)).
 */
function armureDeLaFiche(regles, fiche) {
  const elementaire = trouver(regles.armures_elementaires ?? [], fiche?.armure_elementaire_id);
  const armure = elementaire ?? trouver(regles.armures ?? [], fiche?.armure_id);
  if (!armure) return null;
  const a = trouver(regles.ameliorations ?? [], elementaire ? fiche.armure_amelioration_elementaire_id : fiche.armure_amelioration_id);
  return { armure, elementaire: Boolean(elementaire), amelioration: a?.cible === (elementaire ? 'armure_elementaire' : 'armure') ? a : null };
}

/**
 * Solidité maximale de chaque partie de l'armure de la fiche, en crans. Une armure de base (décision R95) : sa solidité (`regles.armures[].solidite`, la
 * même sur chaque partie : la fiche auto la recopie sur les six pièces) et les crans de son amélioration, ceux écrits au niveau choisi (décision R77 :
 * « +1 cran au +4 et au +5 » ; `regles.ameliorations[].bonus_cran`). Une armure élémentaire (décision R165 (3) : « Chaque pièce élémentaire possède 4 crans
 * de solidité/durabilité », « 4 crans, +1 au +4 et au +5, sur les six parties ») : la constante `piece_elementaire.solidite_base` et les crans de son
 * amélioration (tableau élémentaire). Une amélioration d'une autre cible ne compte pas. null sans armure.
 */
export function soliditeMaxDeLArmure(regles, fiche) {
  const a = armureDeLaFiche(regles, fiche);
  if (!a) return null;
  const base = a.elementaire ? entier(constante(regles, 'piece_elementaire.solidite_base')) : entier(a.armure.solidite);
  return Math.max(0, base + entier(a.amelioration?.bonus_cran));
}

/**
 * Les emplacements qui ont une solidité pour l'armure `armure` (décision R95) : l'armure entière si elle est à solidité unifiée, sinon les six parties
 * (toujours pour une armure élémentaire, R165 (3)).
 */
function emplacementsDeSolidite(regles, armure) {
  if (Number(armure?.solidite_uni) === 1) return (regles.emplacements_armure ?? []).filter((e) => e.id === ARMURE_ENTIERE);
  return (regles.emplacements_armure ?? []).filter((e) => e.id !== ARMURE_ENTIERE);
}

/**
 * Les parties de l'armure de la fiche, pour leurs curseurs (décisions R95, R165 (3)) : null sans armure ; sinon { armure, elementaire, uni, max, detail:
 * [{ nom, valeur }], parties: [{ emplacement_id, nom, actuelle, cassee }] } — les six parties (casque, torse, bras, jambes), ou la seule armure entière
 * (« Armure entière ») pour une armure à solidité unifiée ; `actuelle` de 0 au maximum (sans ligne enregistrée : le maximum), `cassee` à 0 ; `detail` : la
 * solidité de l'armure (celle d'une pièce élémentaire pour une armure élémentaire) et les crans de son amélioration.
 */
export function partiesDeLArmure(regles, fiche) {
  const max = soliditeMaxDeLArmure(regles, fiche);
  if (max === null) return null;
  const { armure, elementaire, amelioration } = armureDeLaFiche(regles, fiche);
  const uni = Number(armure.solidite_uni) === 1;
  const detail = [{ nom: armure.nom, valeur: elementaire ? entier(constante(regles, 'piece_elementaire.solidite_base')) : entier(armure.solidite) }];
  if (entier(amelioration?.bonus_cran)) detail.push({ nom: `Amélioration niveau ${amelioration.niveau}`, valeur: entier(amelioration.bonus_cran) });
  const lignes = fiche.armure_parties ?? [];
  const parties = emplacementsDeSolidite(regles, armure).map((e) => {
    const l = lignes.find((x) => x.emplacement_id === e.id);
    const v = l?.solidite;
    const enregistree = v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v));
    const actuelle = enregistree === null ? max : Math.min(max, Math.max(0, enregistree));
    return { emplacement_id: e.id, nom: uni ? 'Armure entière' : e.nom, actuelle, cassee: actuelle === 0 };
  });
  return { armure, elementaire, uni, max, detail, parties };
}

/**
 * Vrai si l'armure de la fiche est cassée au sens des décisions R157 et R158 (« Cassée, l'armure ne donne plus aucun de ses effets, bonus comme malus,
 * jusqu'à sa réparation ») : une armure à cran de solidité uni (`regles.armures[].solidite_uni = 1`) dont la solidité du moment vaut 0
 * (partiesDeLArmure : `uni` et `parties[0].cassee`). Une armure à six parties ne l'est jamais, une armure élémentaire non plus (R165 : six parties) :
 * seules ses parties à 0 perdent leur AP et leur AM (R108 : armureParPartie). Faux sans armure.
 */
export function armureCassee(regles, fiche) {
  const a = partiesDeLArmure(regles, fiche);
  return Boolean(a?.uni && a.parties[0]?.cassee);
}

/**
 * Ce que l'armure portée donne tant qu'elle est portée, lu dans son effet (`porte` de regles.armures et de regles.armures_elementaires : décisions R515 et
 * R518) : { nom, initiative, vitesse, nage, chakra, sang, ame, croix: [{ caracteristique_id, croix }] } ; null sans armure, sans rien d'écrit, cassée (R157,
 * R158 : « bonus comme malus, jusqu'à sa réparation ») ou incomplète (R413). Ne passe pas par caracteristiquesDe, qui l'appelle.
 */
export function effetsDeLArmurePortee(regles, fiche) {
  const armure = armureDeLaFiche(regles, fiche)?.armure;
  if (!armure?.porte || armureCassee(regles, fiche) || armureElementaireIncomplete(regles, fiche)) return null;
  return { nom: armure.nom, ...armure.porte };
}

/**
 * Vrai si l'armure élémentaire portée est incomplète (décisions R207 et R413) : une de ses six parties est à 0 (une partie à 0 est une pièce manquante).
 * Incomplète, seuls son AP, son AM et sa solidité comptent : plus de bonus de sorts (R102), de cran de résistance (R166) ni d'effet (action, zone). Faux
 * sans armure élémentaire ; une armure de base cassée relève de armureCassee (R157, R158).
 */
export function armureElementaireIncomplete(regles, fiche) {
  const a = partiesDeLArmure(regles, fiche);
  return Boolean(a?.elementaire && a.parties.some((x) => x.cassee));
}

/**
 * La solidité du moment des parties de l'armure à enregistrer (personnage_armure_partie, décision R95) : une ligne par partie abîmée, de 0 (cassée) à
 * moins que le maximum ; une partie à son maximum (ou au-delà), sans valeur ou illisible n'a pas de ligne, ni une partie que l'armure n'a pas (une
 * armure à solidité unifiée n'a que « armure-complete », une autre que ses six parties) ; rien sans armure. Dans l'ordre des emplacements.
 */
export function partiesValables(regles, fiche) {
  const max = soliditeMaxDeLArmure(regles, fiche);
  if (max === null) return [];
  const lignes = fiche.armure_parties ?? [];
  return emplacementsDeSolidite(regles, armureDeLaFiche(regles, fiche).armure).flatMap((e) => {
    const v = lignes.find((x) => x.emplacement_id === e.id)?.solidite;
    if (v === null || v === undefined || String(v).trim() === '' || !Number.isFinite(Number(v))) return [];
    const crans = Math.max(0, Math.round(Number(v)));
    return crans >= max ? [] : [{ emplacement_id: e.id, solidite: crans }];
  });
}

/** Les parties de l'armure après le réglage de la partie `emplacementId` à `valeur` crans (le curseur, ou une saisie) : partiesValables. */
export function partiesApresReglage(regles, fiche, emplacementId, valeur) {
  const autres = (fiche.armure_parties ?? []).filter((x) => x.emplacement_id !== emplacementId);
  return partiesValables(regles, { ...fiche, armure_parties: [...autres, { emplacement_id: emplacementId, solidite: valeur }] });
}

/**
 * La partie du corps qu'une attaque touche quand elle n'est pas ciblée (décision R108 : « Une attaque "non ciblée" touche par défaut le torse, sauf
 * indication contraire du MJ ») : un emplacement d'armure de la base.
 */
export const PARTIE_PAR_DEFAUT = 'torse';

/**
 * Les six parties du corps qu'une attaque peut toucher (décision R108 : « Chacune des 6 parties (Tête, torse, bras droit, bras gauche, jambe droite, jambe
 * gauche) a sa propre solidité et son propre compte d'AP / AM en cas d'attaque précise à cet endroit ») : les emplacements d'armure de la base sans
 * l'armure entière, dans leur ordre (casque, torse, bras, jambes). [{ id, nom }]
 */
export function partiesDuCorps(regles) {
  return (regles.emplacements_armure ?? []).filter((e) => e.id !== ARMURE_ENTIERE).map((e) => ({ id: e.id, nom: e.nom }));
}

/**
 * Les matériaux qu'un don de race renforce (décision R510 : « Chaque part de bois donne 3 AP et 3 AM au lieu de 1 » ; lib/armure-texte.mjs), lus dans son
 * texte : [{ nom (celui du don), materiau, ap, am (en plus, par part d'armure ou unité de bouclier) }].
 */
const renfortsDeMateriau = (regles, fiche) => donsDeRace(regles, fiche).dons.filter((d) => d.materiau_renforce)
  .map((d) => ({ nom: d.nom ?? d.etiquette ?? 'Don de race', ...d.materiau_renforce }));

/** Combien de ces noms de matériau sont `materiau` (un nom lu dans un texte : sans accent ni majuscule). */
const partsDuMateriau = (noms, materiau) => (noms ?? []).filter((n) => plier(n) === plier(materiau)).length;

/**
 * Ce que l'armure portée donne en AP et en AM (décision R98) : null sans armure ; sinon { armure, element (l'armure élémentaire portée, ou null), ap, am,
 * detail: { ap: [{ nom, valeur }], am: [{ nom, valeur }] } } — l'armure et son amélioration au niveau choisi (R77) ; une armure élémentaire, la sienne et
 * celle de son amélioration du tableau élémentaire (R99, R165 (2) : « effet de la ligne du niveau atteint »), et ce qu'un don ajoute à ses parts de
 * matériau (renfortsDeMateriau). Une valeur nulle n'est pas dans le détail.
 */
function armurePortee(regles, fiche) {
  const a = armureDeLaFiche(regles, fiche);
  if (!a) return null;
  const detail = { ap: [], am: [] };
  for (const [nom, x] of [[a.armure.nom, a.armure], [null, a.amelioration]]) {
    if (!x) continue;
    const libelle = nom ?? `Amélioration niveau ${x.niveau}`;
    const ap = entier(x.ap ?? x.bonus_ap);
    const am = entier(x.am ?? x.bonus_am);
    if (ap) detail.ap.push({ nom: libelle, valeur: ap });
    if (am) detail.am.push({ nom: libelle, valeur: am });
  }
  // le bois triplé (décision R510) : les points en plus de chaque part, sous le nom du don ; ils sont de l'armure (résistance, partie cassée, ignorée)
  for (const r of renfortsDeMateriau(regles, fiche)) {
    const parts = partsDuMateriau(a.armure.materiaux, r.materiau);
    if (!parts) continue;
    detail.ap.push({ nom: r.nom, valeur: parts * r.ap });
    detail.am.push({ nom: r.nom, valeur: parts * r.am });
  }
  const somme = (lignes) => lignes.reduce((t, l) => t + l.valeur, 0);
  return { armure: a.armure, element: a.elementaire ? a.armure : null, ap: somme(detail.ap), am: somme(detail.am), detail };
}

/**
 * L'AP et l'AM de l'armure portée sur chacune des six parties du corps (décision R108 : « Les AP . AM de chaque partie sont donc soit à 0 soit à la
 * valeur de l'armure ») : null sans armure ; sinon [{ id, nom, cassee, ap, am }] dans l'ordre de partiesDuCorps — la valeur de l'armure portée
 * (armurePortee : l'armure et son amélioration, de base ou élémentaire), ou 0 quand la partie est cassée (solidité 0, partiesDeLArmure). Une
 * armure à solidité unifiée (R95 : « Si un cran de solidité est perdu, c'est TOUTE l'armure qui est abimée ») n'a qu'une solidité : à 0, ses six
 * parties sont cassées. Seule la part de l'armure : la base, les accessoires et la posture ne tombent jamais (« le reste demeure » : defenseDe).
 */
export function armureParPartie(regles, fiche) {
  const portee = armurePortee(regles, fiche);
  const a = partiesDeLArmure(regles, fiche);
  if (!portee || !a) return null;
  return partiesDuCorps(regles).map((p) => {
    const cassee = Boolean((a.uni ? a.parties[0] : a.parties.find((x) => x.emplacement_id === p.id))?.cassee);
    return { ...p, cassee, ap: cassee ? 0 : portee.ap, am: cassee ? 0 : portee.am };
  });
}

/**
 * Les colonnes de l'armure de la fiche après le choix de `champ` à `valeur` : { armure_id, armure_amelioration_id, armure_elementaire_id,
 * armure_amelioration_elementaire_id, armure_parties }. `champ` : « armure », la liste unique de la page (décision R165 (5) : l'identifiant d'une armure
 * de base ou élémentaire, rangé dans sa colonne), « armure_id » ou « armure_elementaire_id » (l'une remplace l'autre : une fiche ne porte qu'une armure),
 * « armure_amelioration_id » ou « armure_amelioration_elementaire_id » (l'amélioration de l'armure portée). Une autre armure est neuve (ses parties à leur
 * maximum : comme une autre arme, R74) ; une armure de l'autre genre perd l'amélioration de l'ancienne (ses améliorations sont d'un autre tableau) ; sans
 * armure, aucune amélioration ; une autre amélioration borne les parties abîmées au nouveau maximum (partiesValables).
 */
export function armureApresChoix(regles, fiche, champ, valeur) {
  const v = valeur === '' || valeur === undefined ? null : valeur;
  const avant = {
    armure_id: fiche.armure_id ?? null, armure_amelioration_id: fiche.armure_amelioration_id ?? null,
    armure_elementaire_id: fiche.armure_elementaire_id ?? null, armure_amelioration_elementaire_id: fiche.armure_amelioration_elementaire_id ?? null,
  };
  const apres = { ...avant, armure_parties: fiche.armure_parties ?? [] };
  let colonne = champ;
  if (champ === 'armure') colonne = v === null ? null : trouver(regles.armures_elementaires ?? [], v) ? 'armure_elementaire_id' : 'armure_id';
  if (champ === 'armure' && v === null) Object.assign(apres, { armure_id: null, armure_elementaire_id: null });
  else if (colonne === 'armure_id') Object.assign(apres, { armure_id: v, armure_elementaire_id: null, armure_amelioration_elementaire_id: null });
  else if (colonne === 'armure_elementaire_id') Object.assign(apres, { armure_elementaire_id: v, armure_id: null, armure_amelioration_id: null });
  else apres[colonne] = v;
  if (apres.armure_id !== avant.armure_id || apres.armure_elementaire_id !== avant.armure_elementaire_id) apres.armure_parties = [];
  if (!apres.armure_id) apres.armure_amelioration_id = null;
  if (!apres.armure_elementaire_id) apres.armure_amelioration_elementaire_id = null;
  apres.armure_parties = partiesValables(regles, apres);
  return apres;
}

/**
 * Les retraits de l'armure de la fiche (décision R165 (7), « Retirer et noter » ; R165 (8) pour une fiche d'avant), dans l'ordre du service
 * (serveur/fiches-retraits.mjs#retirerLesArmuresHorsRegle) et de la migration 0080 :
 *   1. une armure ET une armure élémentaire (l'« élément » de R95) : l'élément devient l'armure, avec son amélioration ; l'armure d'origine notée
 *      (lib/fiche-format.mjs#armureTransformee), ses parties à leur maximum ;
 *   2. une armure « Familier » (R165 (1) : jamais sur une fiche de personnage) ;
 *   3. une armure élémentaire d'une magie que le personnage n'a pas, ni en innée ni en acquise ;
 *   4. une armure plus lourde que le poids portable (`portable`, poidsPortable par défaut ; y compris quand il baisse : classe, don, race changés).
 * Rend null quand l'armure est dans la liste (armuresProposees) ; sinon { colonnes (l'armure, son amélioration et ses parties après les retraits :
 * armure_id, armure_amelioration_id, armure_elementaire_id, armure_amelioration_elementaire_id, armure_parties), retraits (les descripteurs des lignes de
 * note, natures `armure_*` de lib/fiche-format.mjs#NATURES_DE_L_ARMURE : `ligneDeRetrait(d, instant)` en écrit le texte, le même que le service) }.
 */
export function retraitsDeLArmureHorsListe(regles, fiche, { portable = null } = {}) {
  const nomDe = (liste, x) => trouver(liste ?? [], x)?.nom ?? null;
  const noms = {
    armure: (x) => nomDe(regles.armures, x), armureElementaire: (x) => nomDe(regles.armures_elementaires, x),
    emplacement: (x) => nomDe(regles.emplacements_armure, x), amelioration: (x) => trouver(regles.ameliorations ?? [], x)?.niveau ?? null,
  };
  const colonnes = {
    armure_id: fiche.armure_id ?? null, armure_amelioration_id: fiche.armure_amelioration_id ?? null, armure_elementaire_id: fiche.armure_elementaire_id ?? null,
    armure_amelioration_elementaire_id: fiche.armure_amelioration_elementaire_id ?? null, armure_parties: fiche.armure_parties ?? [],
  };
  const retraits = [];
  const retirer = (cols, d) => {
    for (const c of cols) colonnes[c] = null;
    retraits.push({ ...d, parties: partiesEnTexte(colonnes.armure_parties, noms) });
    colonnes.armure_parties = [];
  };
  // 1. l'armure et son « élément » (une fiche d'avant)
  if (deuxArmures(colonnes)) {
    const t = armureTransformee(colonnes, noms);
    Object.assign(colonnes, t.colonnes, { armure_parties: [] });
    retraits.push(t.retrait);
  }
  const base = trouver(regles.armures ?? [], colonnes.armure_id);
  const elementaire = trouver(regles.armures_elementaires ?? [], colonnes.armure_elementaire_id);
  const niveau = (id) => noms.amelioration(id);
  // 2. une armure « Familier »
  if (base && poidsDeLArmure(base) === null) {
    retirer(COLONNES_DE_L_ARMURE_DE_BASE, { nature: 'armure_familier', id: base.id, nom: base.nom, amelioration: niveau(colonnes.armure_amelioration_id) });
  }
  // 3. une armure élémentaire d'une magie que le personnage n'a pas
  if (elementaire && ![fiche.magie_innee_id, fiche.magie_acquise_id].includes(elementaire.magie_id)) {
    retirer(COLONNES_DE_L_ARMURE_ELEMENTAIRE, {
      nature: 'armure_magie_absente', id: elementaire.id, nom: elementaire.nom, amelioration: niveau(colonnes.armure_amelioration_elementaire_id),
      magie: nomDe(regles.magies, elementaire.magie_id) ?? elementaire.magie_id,
    });
  }
  // 4. une armure trop lourde pour le poids portable
  const portee = trouver(regles.armures_elementaires ?? [], colonnes.armure_elementaire_id) ?? trouver(regles.armures ?? [], colonnes.armure_id);
  const poids = poidsDeLArmure(portee);
  if (portee && poids !== null) {
    const p = Number.isInteger(portable) ? Math.max(0, Math.min(POIDS_PORTABLE_MAX, portable)) : poidsPortable(regles, fiche);
    if (poids > p) {
      const estElementaire = portee === elementaire;
      retirer(estElementaire ? COLONNES_DE_L_ARMURE_ELEMENTAIRE : COLONNES_DE_L_ARMURE_DE_BASE, {
        nature: 'armure_trop_lourde', id: portee.id, nom: portee.nom, elementaire: estElementaire,
        amelioration: niveau(estElementaire ? colonnes.armure_amelioration_elementaire_id : colonnes.armure_amelioration_id),
        poids: POIDS_DES_ARMURES[poids], portable: POIDS_DES_ARMURES[p],
      });
    }
  }
  return retraits.length ? { colonnes, retraits } : null;
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Bouclier porté (décision R481, migration 0197) : sa forme (fiche.bouclier_classe_id) et ses matériaux (fiche.bouclier_materiaux : [{ rang, materiau_id,
// quantite }], autant d'unités que la classe de la forme, d'un à trois matériaux différents ; le premier, le principal, complète les autres). AP et AM : la
// somme de ceux de chaque unité ; solidité : leur moyenne arrondie à l'inférieur, plus les crans de l'amélioration (R76 : « crans cumulés ») ; poids : le plus
// lourd des boucliers de la même forme faits d'un seul de ces matériaux (regles.boucliers_formes_matieres, R92) ; l'amélioration +N ajoute l'AP (et l'AM)
// écrit au niveau choisi (R76). Le calcul de lib/armure-forge.mjs (composerBouclier, bouclierDesMateriaux, forgerBouclier), que ce module ne peut pas importer
// (src/scripts/armures.mjs l'importe ; test/bouclier-amalgame.test.mjs compare les deux). « Le Bouclier permet d'avoir des AP et AM en
// plus de votre armure mais pour qu'ils soient comptés, ça implique une “Parade partielle” » (guide « Fiche de personnage : Armure/Défense/Bouclier ») :
// ils ne s'ajoutent qu'aux dégâts reçus en parade partielle (degatsRecus) ; cassé (solidité 0), plus du tout (décision R108 : « Bouclier à 0 : ses AP/AM
// cessent-ils de compter, comme une arme cassée ? Oui »). « Il est nécessaire d'avoir le score de Force ou plus pour le porter » (règles de l'onglet) :
// `forceManquante`.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** L'amélioration de bouclier `id` (cible 'bouclier') : { niveau, bonus_ap, bonus_am (ceux du niveau choisi), bonus_cran (cumulés de +1 à +N) } ; null sinon. */
function ameliorationDuBouclier(regles, id) {
  const choisie = trouver(regles.ameliorations ?? [], id);
  if (choisie?.cible !== 'bouclier') return null;
  const faites = (regles.ameliorations ?? []).filter((a) => a.cible === 'bouclier' && a.niveau <= choisie.niveau);
  return { niveau: choisie.niveau, bonus_ap: entier(choisie.bonus_ap), bonus_am: entier(choisie.bonus_am), bonus_cran: faites.reduce((s, a) => s + entier(a.bonus_cran), 0) };
}

/** Combien de matériaux différents admet un bouclier de cette forme (R481 (1)) : la constante 'bouclier.materiaux_differents_max', dans la limite de sa classe. */
export const materiauxDuBouclierPossibles = (regles, forme) => Math.max(1, Math.min(entier(forme?.classe), constante(regles, 'bouclier.materiaux_differents_max')));

/** La composition du bouclier de la fiche, dans l'ordre de ses rangs : [{ materiau_id, quantite }]. */
const compositionDuBouclier = (fiche) => (Array.isArray(fiche?.bouclier_materiaux) ? fiche.bouclier_materiaux : []).filter((l) => l?.materiau_id)
  .sort((a, b) => entier(a.rang) - entier(b.rang)).map((l) => ({ materiau_id: l.materiau_id, quantite: Math.max(1, Math.round(entier(l.quantite))) }));

/**
 * La composition d'un bouclier après un geste, toujours remise à sa classe : lib/armure-forge.mjs#composerBouclier (les mêmes gestes ; `ligne` : la place
 * dans la liste, 0 pour le principal) : { type: 'materiau', ligne, materiau_id }, { type: 'ajouter', materiau_id }, { type: 'quantite', ligne, delta },
 * { type: 'retirer', ligne } ; null : aucun (une autre forme).
 */
function composerLeBouclier(composition, classe, possibles, geste = null) {
  let lignes = composition.map((l) => ({ ...l }));
  const { type, ligne: i } = geste ?? {};
  if (type === 'materiau' && !geste.materiau_id) lignes = i === 0 ? [] : lignes.filter((_, j) => j !== i);
  else if (type === 'materiau' && lignes[i]) lignes[i].materiau_id = geste.materiau_id;
  else if (type === 'materiau' || (type === 'ajouter' && lignes.length < possibles)) lignes.push({ materiau_id: geste.materiau_id, quantite: 1 });
  else if (type === 'quantite' && i > 0 && lignes[i]) lignes[i].quantite += Math.min(geste.delta, lignes[0].quantite - 1);
  else if (type === 'retirer') lignes = lignes.filter((_, j) => j !== i);
  lignes = lignes.filter((l, j) => l.materiau_id && lignes.findIndex((x) => x.materiau_id === l.materiau_id) === j).slice(0, possibles);
  let reste = classe;
  for (let j = 1; j < lignes.length; j += 1) {
    lignes[j].quantite = Math.max(1, Math.min(lignes[j].quantite, reste - (lignes.length - j)));
    reste -= lignes[j].quantite;
  }
  if (lignes.length) lignes[0].quantite = reste;
  return lignes;
}

/** Les matériaux d'un bouclier (bouclierDe), écrits comme le propriétaire les compte : « 2 Fer, 1 Mythril, 2 Bois ». */
export const ecritureDesMateriauxDuBouclier = (materiaux) => materiaux.map((m) => `${m.quantite} ${m.nom}`).join(', ');

/**
 * Le bouclier de la fiche (décision R481) : null sans forme ; sinon { forme, materiaux: [{ id, nom, quantite, ap, am, solidite }] (dans l'ordre), complet
 * (autant d'unités que la classe, pas plus de matériaux différents qu'elle n'en admet, tous connus de la liste : sinon rien ne se calcule), manque (les unités
 * qui manquent ; négatif, en trop), amalgame (plusieurs matériaux), nom (celui de la liste pour un seul matériau, « Pavois amalgame » pour plusieurs, la forme seule sans matériau), amelioration, ap, am, solidite:
 * { max, actuelle, cassee, detail: [{ nom, valeur }] } | null (incomplet), poids ({ id, nom, force_min, classe : la classe de sa couleur } | null), force (la
 * Force du personnage), forceManquante, interdit (bouclierSansClasse), renforts: [{ nom, ap, am }] (ce qu'un don ajoute à ses unités de bois, compris
 * dans `ap` et `am` : décision R510 ; absent sans renfort) }.
 */
export function bouclierDe(regles, fiche) {
  const forme = trouver(regles.boucliers ?? [], fiche?.bouclier_classe_id);
  if (!forme) return null;
  const lignes = compositionDuBouclier(fiche).map(({ materiau_id, quantite }) => ({
    quantite, materiau: trouver(regles.materiaux_bouclier ?? [], materiau_id),
    seul: (regles.boucliers_formes_matieres ?? []).find((b) => b.classe_id === forme.id && b.materiau_id === materiau_id) ?? null,
  }));
  const manque = forme.classe - lignes.reduce((s, l) => s + l.quantite, 0);
  const complet = lignes.length > 0 && manque === 0 && lignes.length <= materiauxDuBouclierPossibles(regles, forme) && lignes.every((l) => l.materiau && l.seul);
  const somme = (cle) => lignes.reduce((s, l) => s + l.quantite * entier(l.materiau?.[cle]), 0);
  const amelioration = ameliorationDuBouclier(regles, fiche.bouclier_amelioration_id);
  const materiaux = lignes.map(({ quantite, materiau: m }) => ({ id: m?.id ?? null, nom: m?.nom ?? '?', quantite, ap: entier(m?.ap), am: entier(m?.am), solidite: entier(m?.solidite) }));
  const amalgame = lignes.length > 1;
  let solidite = null;
  if (complet) {
    const detail = [{ nom: amalgame ? `Moyenne des matériaux (${ecritureDesMateriauxDuBouclier(materiaux)})` : `Matériau : ${materiaux[0].nom}`, valeur: Math.floor(somme('solidite') / forme.classe) }];
    if (amelioration?.bonus_cran) detail.push({ nom: `Amélioration niveau ${amelioration.niveau}`, valeur: amelioration.bonus_cran });
    const max = Math.max(0, detail.reduce((t, d) => t + d.valeur, 0));
    const v = fiche.bouclier_solidite;
    const enregistree = v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v));
    const actuelle = enregistree === null ? max : Math.min(max, Math.max(0, enregistree));
    solidite = { max, actuelle, cassee: actuelle === 0, detail };
  }
  const lesPoids = complet ? lignes.map((l) => trouver(regles.poids_bouclier ?? [], l.seul.poids_id)) : [];
  const poids = lesPoids.length && lesPoids.every(Boolean) ? lesPoids.reduce((lourd, p) => (p.force_min > lourd.force_min ? p : lourd)) : null;
  const force = caracteristiquesDe(regles, fiche).find((c) => c.id === 'force');
  // le bois triplé (décision R510) : chaque unité de bois du bouclier
  const renforts = !complet ? [] : renfortsDeMateriau(regles, fiche).map((r) => {
    const unites = materiaux.filter((m) => partsDuMateriau([m.nom], r.materiau)).reduce((s, m) => s + m.quantite, 0);
    return { nom: r.nom, ap: unites * r.ap, am: unites * r.am };
  }).filter((r) => r.ap || r.am);
  const enPlus = (cle) => renforts.reduce((s, r) => s + r[cle], 0);
  return {
    ...(renforts.length ? { renforts } : {}),
    forme, materiaux, complet, manque, amalgame, nom: amalgame ? `${forme.nom} amalgame` : lignes[0]?.seul?.nom ?? forme.nom, amelioration,
    ap: complet ? somme('ap') + (amelioration?.bonus_ap ?? 0) + enPlus('ap') : 0,
    am: complet ? somme('am') + (amelioration?.bonus_am ?? 0) + enPlus('am') : 0,
    solidite, poids, force: force?.valeur ?? null,
    forceManquante: Boolean(poids && force && force.base !== null && force.valeur < poids.force_min),
    interdit: bouclierSansClasse(regles, fiche),
  };
}

/**
 * La classe créée après la règle, que la décision R469 (2) ne vise pas : « Le Porte-étendard, créé ensuite, n'est pas visé ». Rien dans la base ne la
 * distingue des autres classes sans ligne de bouclier : elle est nommée par son identifiant, figé.
 */
export const CLASSES_HORS_REGLE_DU_BOUCLIER = Object.freeze(['classes/porte-etendard']);

/**
 * Vrai quand aucune classe prise n'a de bouclier (décision R469 (2)) : aucune n'écrit de ligne de bouclier dans sa « Maîtrise Armures »
 * (`regles.classes[].bouclier_max`), et aucun don débloqué n'en donne un (Grand arbalétrier, Templier : `boucliers_donnes`). Comme pour l'armure
 * (poidsPortableDe), les classes prises sont celles de niveau 1 ou plus, et il suffit d'une d'elles. Sans classe prise : faux. La fiche le signale et
 * n'en retire rien.
 */
export function bouclierSansClasse(regles, fiche) {
  const prises = classesDe(regles, fiche).filter((c) => c.classe && c.niveau >= 1);
  if (!prises.length) return false;
  if (prises.some((c) => (c.classe.bouclier_max ?? null) !== null || CLASSES_HORS_REGLE_DU_BOUCLIER.includes(c.classe.id))) return false;
  return !donsAcquis(regles, fiche).some((c) => c.dons.some((d) => d.boucliers_donnes));
}

/**
 * Le poids d'un bouclier en nombre (décisions R255 (2), R92) : Léger 1, Moyen 2, Lourd 3, Très lourd 4 (`regles.poids_bouclier[].id`, figés). Bouragé
 * compte +2 dégâts par poids.
 */
export const POIDS_DU_BOUCLIER = Object.freeze({ leger: 1, moyen: 2, lourd: 3, 'tres-lourd': 4 });

/**
 * « Bouclier d'attaque » (décisions R255 (3), R269 (2)) : (AP + AM du bouclier) ÷ `diviseur`, toujours arrondi à l'inférieur (R175, ÷ 4 comme ÷ 3), au moins
 * `minimum` (÷ 4 : 5 → 1 ; 6 → 1 ; 7 → 1 ; 10 → 2 ; 8 → 2). Les +2 de Mur restent dans la somme (R255 (4)) : l'appelant les y met.
 */
export function extensionDeDegats(ap, am, { diviseur, minimum }) {
  const somme = Math.max(0, Math.round(ap) + Math.round(am));
  return Math.max(minimum, Math.floor(somme / diviseur));
}

/**
 * Le diviseur de « Bouclier d'attaque » pour ces effets (`effetsDeBouclierDesDons`) : celui du don, sauf si un don écrit « La division […] est de N au lieu de M »
 * pour ce diviseur M (« Égide d'assaut », 3 au lieu de 4 : R269 (1)). Lu dans les textes, jamais une constante.
 */
export function diviseurDeLExtension(extension, effets) {
  return effets.filter((e) => e.cle === 'extension_diviseur' && e.au_lieu_de === extension.diviseur).reduce((d, e) => e.diviseur, extension.diviseur);
}

/**
 * Le nom d'une spécialisation magique à l'affichage (décision R270) : l'initiale seule en majuscule (« CONSTRUCTION » → « Construction »). La base garde ses
 * capitales ; la fiche ne transforme qu'à l'affichage (infobulle d'un sort, pastilles).
 */
export const nomDeSpecialisation = (nom) => {
  const t = String(nom ?? '');
  return t.charAt(0).toLocaleUpperCase('fr') + t.slice(1).toLocaleLowerCase('fr');
};

/**
 * Ce que les dons passifs débloqués font du bouclier porté (lib/bouclier-texte.mjs : Bouclier d'attaque, Bouragé, Mur du Boxeur ; décisions R255, R267),
 * lus au build dans leur texte, jamais par le nom : [{ nom, cle: 'extension_de_degats' | 'degats_par_poids' | 'defense', … }].
 */
export function effetsDeBouclierDesDons(regles, fiche) {
  return donsAcquis(regles, fiche).flatMap((c) => c.dons.filter((d) => d.bouclier).map((d) => ({ ...d.bouclier, nom: `${d.nom} (${c.classe.nom})` })));
}

/**
 * Le bouclier tel que les dons le font jouer (décisions R255, R267) : null sans bouclier complet (sa forme et ses matériaux) ; sinon { bouclier (bouclierDe), cassee,
 * poids (le nombre, POIDS_DU_BOUCLIER), mur: [{ nom, ap, am }] (les dons « defense » : « Les boucliers donnent +2AP et AM »), ap, am (AP et AM du bouclier,
 * les +2 de Mur compris : « le bouclier gagne +2 AP et +2 AM »), effets }. Cassé (solidité 0), ses AP et AM ne comptent plus (R108) : `ap` et `am` à 0.
 */
export function bouclierDesDons(regles, fiche) {
  const b = bouclierDe(regles, fiche);
  if (!b?.complet) return null;
  const effets = effetsDeBouclierDesDons(regles, fiche);
  const mur = effets.filter((e) => e.cle === 'defense').map((e) => ({ nom: e.nom, ap: e.ap, am: e.am }));
  const cassee = Boolean(b.solidite?.cassee);
  return {
    bouclier: b, cassee, poids: POIDS_DU_BOUCLIER[b.poids?.id] ?? 0, mur, effets,
    ap: cassee ? 0 : b.ap + mur.reduce((s, m) => s + m.ap, 0), am: cassee ? 0 : b.am + mur.reduce((s, m) => s + m.am, 0),
  };
}

/**
 * Ce qui s'enregistre comme solidité du moment du bouclier (personnage.bouclier_solidite) : null à son maximum (ou au-delà), sans valeur ou sans matériaux.
 * Une composition fausse (R481 : signalée, jamais réparée en silence) n'a pas de maximum connu : sa solidité reste telle quelle.
 */
export function soliditeDuBouclierAEcrire(regles, fiche, valeur) {
  const b = bouclierDe(regles, fiche);
  if (!b?.materiaux.length || valeur === null || valeur === undefined || String(valeur).trim() === '' || !Number.isFinite(Number(valeur))) return null;
  const crans = Math.max(0, Math.round(Number(valeur)));
  return b.solidite && crans >= b.solidite.max ? null : crans;
}

/**
 * Le bouclier de la fiche après le choix de `champ` : { bouclier_classe_id, bouclier_materiaux, bouclier_amelioration_id, bouclier_solidite }. `champ` :
 * bouclier_classe_id ou bouclier_amelioration_id (à `valeur`, un identifiant ou null), ou bouclier_materiaux (`valeur` : un geste de composerLeBouclier). La
 * composition reste à la classe de la forme. Une autre forme ou d'autres matériaux : un bouclier neuf (à son maximum, comme une autre arme : R74) ; sans
 * forme, rien ; une autre amélioration borne la solidité au nouveau maximum.
 */
export function bouclierApresChoix(regles, fiche, champ, valeur) {
  const v = valeur === '' || valeur === undefined ? null : valeur;
  const avant = compositionDuBouclier(fiche);
  const apres = {
    bouclier_classe_id: fiche.bouclier_classe_id ?? null, bouclier_materiaux: [],
    bouclier_amelioration_id: fiche.bouclier_amelioration_id ?? null, bouclier_solidite: fiche.bouclier_solidite ?? null,
  };
  if (champ !== 'bouclier_materiaux') apres[champ] = v;
  const forme = trouver(regles.boucliers ?? [], apres.bouclier_classe_id);
  if (!forme) return { bouclier_classe_id: null, bouclier_materiaux: [], bouclier_amelioration_id: null, bouclier_solidite: null };
  const composition = champ === 'bouclier_amelioration_id' ? avant
    : composerLeBouclier(avant, forme.classe, materiauxDuBouclierPossibles(regles, forme), champ === 'bouclier_materiaux' ? v : null);
  apres.bouclier_materiaux = composition.map((l, i) => ({ rang: i + 1, ...l }));
  if (apres.bouclier_classe_id !== (fiche.bouclier_classe_id ?? null) || JSON.stringify(composition) !== JSON.stringify(avant)) apres.bouclier_solidite = null;
  apres.bouclier_solidite = soliditeDuBouclierAEcrire(regles, { ...fiche, ...apres }, apres.bouclier_solidite);
  return apres;
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Défense et dégâts reçus (décision R98, demande du propriétaire du 2026-10-17 : « avoir la valeur totale d'AP et d'AM », « saisir le nombre de dégâts
// entrants, et un champ calculant automatiquement les dégâts reçus, avec une case à cocher (dégâts réduits) pour les cas d'esquive ou parade
// partielle », « le type de dégâts (L'une des 14 formes de magie hors PI, ou Physique Estoc / Taille / Frappe) »).
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** Le Potentiel Illimité : pas un type de dégâts (« L'une des 14 formes de magie hors PI »). */
const POTENTIEL_ILLIMITE = 'magies/potentiel-illimite';
/** Le palier du Mode Hyper à deux magies (décision R172 : « Très résistant aux deux magies » → « Grande résistance, sauf pour les magies déjà "immunisé" ») */
const PALIER_DU_MODE_HYPER_BI = 'grande_resistance';
/** Les dégâts physiques (armure_degats.type_degats), dans l'ordre de la page « Armes ». */
export const DEGATS_PHYSIQUES = Object.freeze([['estoc', 'Estoc'], ['taille', 'Taille'], ['frappe', 'Frappe']]);
/**
 * Les types physiques du tableau des résistances (décision R174), dans l'ordre que le propriétaire écrit (« Estoc, Frappe, Taille »), leur nom celui de
 * DEGATS_PHYSIQUES : la fiche (resistancesDe) et la page d'une magie (components/magie/MagieAffinites.astro). [{ id, nom }]
 */
export const RESISTANCES_PHYSIQUES = Object.freeze(['estoc', 'frappe', 'taille']
  .map((id) => Object.freeze({ id, nom: DEGATS_PHYSIQUES.find(([x]) => x === id)[1] })));

/**
 * Les dix-sept types de dégâts d'avant R171 (R98) : les trois physiques, puis les quatorze magies (sans le Potentiel Illimité). [{ id, nom, physique }].
 * Ils nomment encore leur magie ; un coup les écrit en type et élément (coupDeDegats : un type physique sans
 * élément, ou « Magique » et la magie).
 */
export function typesDeDegats(regles) {
  return [
    ...DEGATS_PHYSIQUES.map(([id, nom]) => ({ id, nom, physique: true })),
    ...elementsDeDegats(regles).map((m) => ({ id: m.id, nom: m.nom, physique: false })),
  ];
}

/**
 * Le type de dégâts `id` (un type de typesDeDegats : un physique, ou l'id d'une magie) tel que le bandeau de la fiche et l'infobulle d'une tuile de sort l'affichent, comme une balise du glossaire
 * (migration 0125, demande du propriétaire : « Tous les liens communs, j'aimerais que tu les lies aux mots clés (ceux du glossaire) », « si ils existent » ;
 * recommandation acceptée : les commandes de la fiche restent sans lien, le texte affiché porte le gras et l'infobulle) : `regles.liens` (le mot-clé de chaque
 * type de dégâts et de chaque magie, lib/mots-cles-des-valeurs.mjs) donne `texte` (le nom court d'une magie, sinon `nom`), `classe` (sa couleur de la palette,
 * null sans) et `infobulle` (le libellé du mot-clé, puis sa définition, '' sans définition : un mot-clé non décrit est en gras sans bulle). Sans mot-clé
 * (physique, sonore) ou sans `liens` : { texte: nom, motCle: false }, rien n'est deviné.
 * @returns {{ texte: string, motCle: boolean, classe: string | null, infobulle: string }}
 */
export function typeDeDegatsAffiche(regles, id, nom = id) {
  const lien = regles?.liens?.degats?.[id] ?? regles?.liens?.magies?.[id] ?? null;
  if (!lien) return { texte: nom, motCle: false, classe: null, infobulle: '' };
  const definition = String(lien.description ?? '').trim();
  return { texte: lien.texte ?? nom, motCle: true, classe: lien.classe ?? null, infobulle: definition ? `${lien.libelle}\n${definition}` : '' };
}

/**
 * Le nom d'une caractéristique ou d'une compétence tel que le tableau des compétences l'affiche, comme une balise du glossaire (migration 0142, même
 * forme que typeDeDegatsAffiche) : `regles.liens.caracteristiques[id]` ou `.competences[id]` (famille `'caracteristiques'` | `'competences'`) donne `classe`
 * (sa couleur de la palette, null sans) et `infobulle` (le libellé du mot-clé, puis sa définition ; '' sans définition : un mot-clé non décrit est en
 * gras sans bulle). Sans mot-clé, sans `liens` ou famille inconnue : { texte: nom, motCle: false }, un texte simple ; rien n'est deviné.
 * @returns {{ texte: string, motCle: boolean, classe: string | null, infobulle: string }}
 */
export function motCleDeLaFiche(regles, famille, id, nom = id) {
  const lien = (famille === 'caracteristiques' || famille === 'competences') ? (regles?.liens?.[famille]?.[id] ?? null) : null;
  if (!lien) return { texte: nom, motCle: false, classe: null, infobulle: '' };
  const definition = String(lien.description ?? '').trim();
  return { texte: lien.texte ?? nom, motCle: true, classe: lien.classe ?? null, infobulle: definition ? `${lien.libelle}\n${definition}` : '' };
}

/** La valeur de base d'une caractéristique ramenée dans les bornes de sa race [min, max] (le curseur se bloque dans la zone hors bornes hachurée). */
export const baseDansLesBornes = (valeur, min, max) => Math.min(max, Math.max(min, valeur));

/**
 * La piste du curseur d'une caractéristique : toujours de `caracteristique.base_min` à `caracteristique.base_max` (1 à 4) ; la partie de la race
 * [c.min, c.max] en pourcentage de la piste (`bas`, `haut`), le reste est la zone hors bornes (hachurée).
 */
export function pisteDeCaracteristique(regles, c) {
  const min = constante(regles, 'caracteristique.base_min');
  const max = constante(regles, 'caracteristique.base_max');
  const part = (v) => (max > min ? Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100)) : 0);
  return { min, max, bas: part(c.min), haut: part(c.max) };
}

/**
 * Le chiffre final d'une caractéristique (`calcul.caracs[i]`, caracteristiquesDe) : `texte` = `valeur` (base + magie innée + accessoire, rien n'est recalculé ;
 * « — » sans base), `magie` = vrai quand la magie innée donne son bonus (le chiffre est coloré et cerclé à la couleur de la magie, que le script lit dans
 * regles.magies), `infobulle` = « base + bonus (magie innée) », puis l'accessoire (décision R54 : rogné à `plafondAccessoire` et à la borne de la race), '' sans l'un ni l'autre.
 */
export function valeurDeCaracteristique(c, plafondAccessoire = Infinity) {
  const lignes = [];
  if (c.base !== null && c.bonus) lignes.push(`${c.base} + ${c.bonus} (magie innée)`);
  if (c.accessoire) lignes.push(`${c.accessoire > 0 ? `+${c.accessoire}` : String(c.accessoire)} (accessoire)`);
  if (c.accessoireBrut > c.accessoire) lignes.push(`Accessoire : +${c.accessoireBrut}, rogné à ${Math.min(plafondAccessoire, c.max)} (« Ne peut dépasser 4 » ni les limites de la race)`);
  return { texte: c.base === null ? '—' : String(c.valeur), magie: c.base !== null && Boolean(c.bonus), infobulle: lignes.join('\n') };
}

/** Le type « Magique » d'un coup (décision R171 : « ni Estoc, ni Taille, ni Frappe », les sorts). */
export const TYPE_MAGIQUE = 'magique';
/** Les types d'un coup (décision R171) : Estoc, Taille, Frappe, puis Magique. [{ id, nom, physique }] */
export const TYPES_DE_COUP = Object.freeze([...DEGATS_PHYSIQUES.map(([id, nom]) => Object.freeze({ id, nom, physique: true })),
  Object.freeze({ id: TYPE_MAGIQUE, nom: 'Magique', physique: false })]);

/** Les éléments d'un coup (décision R171) : les quatorze magies, sans le Potentiel Illimité, dans l'ordre de regles.magies. [magie] */
export const elementsDeDegats = (regles) => (regles.magies ?? []).filter((m) => m.id !== POTENTIEL_ILLIMITE);

/**
 * Le coup reçu (décision R171) : son type (TYPES_DE_COUP) et son élément (une magie d'elementsDeDegats, facultatif, obligatoire avec « Magique ») ;
 * `type` peut aussi être l'un des dix-sept types de typesDeDegats (une magie : « Magique » et cette magie). null sans type connu, « Magique » sans
 * élément, ou un élément qui n'en est pas un (le Potentiel Illimité). { type, element (la magie, ou null) }
 */
export function coupDeDegats(regles, { type = null, element = null } = {}) {
  const elements = elementsDeDegats(regles);
  const ancien = TYPES_DE_COUP.some((t) => t.id === type) ? null : elements.find((m) => m.id === type);
  if (ancien) return element && element !== ancien.id ? null : { type: TYPES_DE_COUP.find((t) => t.id === TYPE_MAGIQUE), element: ancien };
  const t = TYPES_DE_COUP.find((x) => x.id === type);
  if (!t) return null;
  const e = element ? elements.find((m) => m.id === element) : null;
  if (element && !e) return null;
  if (!t.physique && !e) return null;
  return { type: t, element: e ?? null };
}

/**
 * Le type de typesDeDegats qui écrit le même coup (R98 avant R171) : un type physique sans élément, ou la magie d'un coup « Magique » ; null pour un
 * coup physique avec un élément (il n'en a pas). L'équivalence est épinglée par test/fiche-degats-recus.test.mjs.
 */
export const typeDeDegatsDuCoup = (coup) => (!coup ? null : coup.type.physique ? (coup.element ? null : coup.type.id) : coup.element.id);

/**
 * L'armure physique (AP) et l'armure magique (AM) du personnage (décision R98), sur la partie du corps `partie` (décision R108 ; un id de partiesDuCorps,
 * le torse par défaut : « Une attaque "non ciblée" touche par défaut le torse ») : { ap: { total, armure, detail }, am: { total, armure, detail }, element
 * (l'armure élémentaire portée, ou null), partie ({ id, nom, cassee }), cassees (les parties cassées : [{ id, nom }]), bouclier ({ nom, ap, am, cassee }
 * du bouclier, comptés seulement en parade partielle et plus du tout cassé ; `mur` : le Boxeur qui a « Mur » les compte toujours, +2 de Mur compris, dans le
 * total et dans `ap.bouclier` / `am.bouclier`, R267 (1) ; null sans bouclier de la liste) }.
 * Le total : l'armure de base (race, ethnie, classes magiques, dons, accessoires : attributsDe, guide « Fiche de personnage : Armure/Défense/Bouclier »), la
 * posture du moment (R100) et l'armure portée — la sienne et celle de son amélioration au niveau choisi (R77), de base ou élémentaire (R99, R165 :
 * armurePortee) —, sur une partie cassée 0 (R108 : « Seul l'AP et l'AM de l'armure tombe à zéro.
 * quand elle est cassée. le reste demeure » : armureParPartie). `armure` : la part de l'armure portée sur cette partie (que sa résistance aux dégâts
 * physiques double : degatsRecus). `detail` : [{ nom, valeur }].
 */
export function defenseDe(regles, fiche, attributs = attributsDe(regles, fiche), options = {}) {
  const partie = options.partie ?? PARTIE_PAR_DEFAUT;
  const ap = { detail: [], armure: 0 };
  const am = { detail: [], armure: 0 };
  const ajouter = (x, nom, valeur, armure = false) => {
    if (!valeur) return;
    x.detail.push({ nom, valeur });
    if (armure) x.armure += valeur;
  };
  // les bonus chiffrés des dons (décision R502), dans l'AP et l'AM de base : chacun sa ligne, sous le nom de son don ; ceux d'une zone (R510) ne
  // sont pas dans le total d'attributsDe
  const [apDesDons, amDesDons] = ['armure_ap', 'armure_am'].map((cible) => attributs.dons.filter((b) => b.cible === cible && !b.zone));
  const somme = (bonus) => bonus.reduce((s, b) => s + b.valeur, 0);
  ajouter(ap, 'Base (race, ethnie)', attributs.ap - attributs.apAccessoires - somme(apDesDons));
  ajouter(am, 'Base (race, ethnie, classes magiques)', attributs.am - attributs.amAccessoires - somme(amDesDons));
  for (const b of apDesDons) ajouter(ap, b.nom, b.valeur);
  for (const b of amDesDons) ajouter(am, b.nom, b.valeur);
  ajouter(ap, 'Accessoires', attributs.apAccessoires);
  ajouter(am, 'Accessoires', attributs.amAccessoires);
  // la partie touchée (R108) : une partie inconnue, le torse
  const parties = partiesDuCorps(regles);
  const touchee = parties.find((p) => p.id === partie) ?? parties.find((p) => p.id === PARTIE_PAR_DEFAUT) ?? parties[0] ?? null;
  // les bonus des dons propres à une zone qui couvre la partie touchée (R510) : avec ou sans armure, partie cassée ou non
  for (const b of attributs.dons) {
    if (PARTIES_DES_ZONES[b.zone]?.includes(touchee?.id)) ajouter(b.cible === 'armure_ap' ? ap : am, b.nom, b.valeur);
  }
  // l'AP et l'AM des bonus du moment (R509), partout ou dans leur zone
  for (const b of attributs.donsDuMoment) {
    if ((b.cible === 'armure_ap' || b.cible === 'armure_am') && (!b.zone || PARTIES_DES_ZONES[b.zone]?.includes(touchee?.id))) ajouter(b.cible === 'armure_ap' ? ap : am, b.nom, b.valeur);
  }
  const parPartie = armureParPartie(regles, fiche);
  const etat = parPartie?.find((p) => p.id === touchee?.id);
  const portee = armurePortee(regles, fiche);
  if (portee && !etat?.cassee) {
    for (const l of portee.detail.ap) ajouter(ap, l.nom, l.valeur, true);
    for (const l of portee.detail.am) ajouter(am, l.nom, l.valeur, true);
  }
  // la posture du moment (décision R100) : Défensif « +2/4 niveau global AP/AM », Symbiose « +4 (+2/NPM) à l'Armure magique » ; en Mode Hyper 100 %,
  // toutes les postures (R172 : le Défensif à 2 × ⌈N ÷ 4⌉, exception de R175)
  const posture = postureDuMoment(regles, fiche);
  if (posture) {
    const doublee = posture.symbiose?.amDesDons ?? []; // la Symbiose doublée par un don (décision R502) : la part du don sous son nom
    ajouter(ap, posture.libelle, posture.ap);
    ajouter(am, posture.libelle, posture.am - somme(doublee));
    for (const b of doublee) ajouter(am, b.nom, b.valeur);
  }
  // le Mode Hyper actif (décision R172) : l'effet de la magie qui l'écrit, « L'armure physique (AP) de base augmente de 25 » (Terre), « L'armure
  // magique (AM) de base augmente de 25 » (Glace), 10 avec deux magies, lu dans son texte (modeHyperDuMoment) ; une armure de base, pas celle de l'armure
  // portée
  const hyper = modeHyperDuMoment(regles, fiche);
  for (const l of hyper?.apBase ?? []) ajouter(ap, l.nom, l.valeur);
  for (const l of hyper?.amBase ?? []) ajouter(am, l.nom, l.valeur);
  const b = bouclierDe(regles, fiche);
  // « Mur » (décisions R255 (1), R267 (1)) : toute l'AP et l'AM du bouclier, les +2 de Mur compris, s'ajoutent à la défense à chaque attaque subie, même sans
  // parade partielle (exception à R96) ; cassé, plus du tout (R108). Le total les compte une fois : degatsRecus n'ajoute plus le bouclier en parade partielle
  const dons = bouclierDesDons(regles, fiche);
  const mur = dons?.mur.length && !dons.cassee ? dons : null;
  if (mur) {
    const nom = `Bouclier ${dons.bouclier.nom} : ${mur.mur.map((m) => m.nom).join(', ')}`;
    // ce qu'un don ajoute aux unités de bois (R510) a sa propre ligne
    const renforts = mur.bouclier.renforts ?? [];
    ajouter(ap, nom, mur.ap - renforts.reduce((s, r) => s + r.ap, 0));
    ajouter(am, nom, mur.am - renforts.reduce((s, r) => s + r.am, 0));
    for (const r of renforts) {
      ajouter(ap, r.nom, r.ap);
      ajouter(am, r.nom, r.am);
    }
  }
  const total = (x) => x.detail.reduce((s, d) => s + d.valeur, 0);
  return {
    ap: { total: total(ap), armure: ap.armure, bouclier: mur?.ap ?? 0, detail: ap.detail },
    am: { total: total(am), armure: am.armure, bouclier: mur?.am ?? 0, detail: am.detail },
    element: portee?.element ?? null,
    partie: touchee ? { ...touchee, cassee: Boolean(etat?.cassee) } : null,
    cassees: (parPartie ?? []).filter((p) => p.cassee).map((p) => ({ id: p.id, nom: p.nom })),
    bouclier: b?.complet ? { nom: b.nom, ap: b.ap, am: b.am, cassee: Boolean(b.solidite?.cassee), mur: Boolean(mur) } : null,
  };
}

/** Le don porte un bonus chiffré (décision R502 : table don_bonus) sur `cible` : son texte et les colonnes de l'ethnie ne se lisent plus pour elle, la donnée l'emporte. */
const aUnBonus = (don, cible) => (don.bonus ?? []).some((b) => b.cible === cible);

/**
 * L'AP ou l'AM (`cle`) qu'écrivent les dons de race et d'ethnie du personnage (`races[].dons[].armure_naturelle`, lus dans le texte : « +2 Armure
 * magique (+2 tous les 5 niveaux) » du Marcass), au niveau global comme R110 : base + pas × ⌊N ÷ niveaux⌋ (2, 4 au niveau 5, 6 au niveau 10).
 * Toujours comptée dans l'armure de base de la fiche (attributsDe ; décision R177 : « Oui, toujours »). Un don qui a cette armure dans ses bonus chiffrés
 * (décision R502 : bonusDesDons) n'est plus lu dans son texte.
 */
export function armureDesDonsDeRace(regles, fiche, cle) {
  const niveau = niveauGlobal(regles, fiche.xp);
  return donsDeRace(regles, fiche).dons.filter((d) => !aUnBonus(d, `armure_${cle}`)).flatMap((d) => (d.armure_naturelle ?? []).filter((a) => a.cle === cle))
    .reduce((s, a) => s + a.base + (a.niveaux ? a.pas * Math.floor(niveau / a.niveaux) : 0), 0);
}

/**
 * Un palier de résistance appliqué à des dégâts (décisions R98, R155) : un multiplicateur inverse d'un entier (1/3, 0,5, 0,25) divise par cet entier,
 * pour que l'arrondi à l'inférieur tombe sur le quotient exact (le double de 1/3 n'est pas exactement 1/3 : 30 × 0,333… pourrait valoir 9,999… si le
 * multiplicateur était écrit avec moins de chiffres) ; les autres (0, 2, 3, 4) multiplient.
 */
export function appliquerMultiplicateur(valeur, mult) {
  if (mult > 0 && mult < 1) {
    const diviseur = Math.round(1 / mult);
    if (Math.abs(1 / mult - diviseur) < 1e-9) return valeur / diviseur;
  }
  return valeur * mult;
}

const DE_TYPE = Object.freeze({ estoc: 'd’estoc', taille: 'de taille', frappe: 'de frappe' });

/**
 * Les dégâts reçus (décision R98), d'après la formule du guide (« Les dégâts », « Formule des dégâts ») : « Dégâts finaux = [ ( dégâts de l'attaque × 2 si
 * réussite critique − armure de la cible ) ÷ 2 si défense partielle ÷ 2 si un don divise les dégâts ] × résistance ou faiblesse », « On arrondit à
 * l'inférieur ». `entrants` : les dégâts de l'attaque, critique compris (saisis) ; `type` : un type de typesDeDegats ; `partie` : la partie du corps
 * touchée (décision R108, le torse par défaut : defenseDe ; l'armure d'une partie cassée ne compte pas) ; `reduits` : défense partielle (esquive ou parade
 * partielle) ; `parade` : la parade partielle se fait au bouclier, dont l'AP et l'AM s'ajoutent (« pour qu'ils soient comptés, ça implique une “Parade
 * partielle” »), sauf cassé (R108). L'armure : l'AP contre un dégât physique, l'AM contre une magie (« AP contre une arme, AM contre un sort »). Contre
 * un dégât physique, la résistance de l'armure portée à ce type double ses AP (guide : « elle résiste aux dégâts de frappe donc elle double son capital
 * d'AP ») ; réponse du propriétaire du 2026-10-17 (« Sur les AP ») : sa faiblesse les divise par 2 ; décision R506 : « x2 » vaut ×3 ou ÷3 ; seulement
 * la part de l'armure (rien sur une partie cassée). L'échelle (R506, lib/armure-texte.mjs) : double faiblesse ÷ 3, faiblesse ÷ 2, normal, résistance ×2,
 * double résistance ×3, immunisé (aucun dégât de ce type) ; les dons « … d'un cran la résistance … des armures » montent d'une marche l'armure portée, de
 * base ou élémentaire. Contre l'estoc, l'AP d'une cotte de mailles ne compte pas (`traversee`). Contre une magie, le palier de résistance du personnage à cette magie multiplie le résultat
 * (resistancesDe ; décision R155 : immunité 0, grande résistance ÷ 3, résistance ÷ 2, vulnérabilité × 2, grande vulnérabilité × 3, sensibilité × 4 ;
 * un multiplicateur inverse d'un entier divise : appliquerMultiplicateur). `don` : l'étape « ÷ 2 si un don divise les dégâts » de la formule, cochée par le
 * joueur (un tel don dépend de la situation : la fiche ne le lit pas).
 * Le coup (décision R171, coupDeDegats) : `type` (Estoc, Taille, Frappe ou « Magique ») et `element` (une des quatorze magies ; obligatoire avec
 * « Magique ») ; chaque étape de R98 est inchangée : un type physique prend l'AP (et la résistance ou la faiblesse de l'armure à ce type), « Magique »
 * l'AM ; l'élément applique ensuite le palier de résistance à sa magie, ou l'immunité de la Symbiose (R100) ; un coup physique avec un élément prend
 * l'AP, puis le palier de son élément (« Oui, les deux »). null sans coup valable (coupDeDegats).
 * Le palier physique personnel (décision R174 : « Oui, armure puis palier ») : un coup Estoc, Taille ou Frappe prend, après l'armure (sa résistance ou
 * sa faiblesse au type, R98) et les ÷ 2, le palier du personnage à ce type (resistancesDe, cible `physique` ; le Potentiel Illimité : la
 * Vulnérabilité, × 2), au même endroit que le palier de l'élément ; avec un élément, les deux se multiplient (« Ils se multiplient » : 30 entrants,
 * AP 4, × 2, grande résistance au Feu ÷ 3 → 26 × 2 ÷ 3 = 17), arrondi à l'inférieur une seule fois, à la fin (R175). « Magique » n'en a pas. Aucune
 * case pour les dons d'attaquant qui ignorent une résistance physique (« Pas de case »). `sansMalusPhysique` : passé à resistancesDe (forcé ;
 * sinon le Mode Hyper actif l'annule, R172).
 * Les montants fixes des dons (décision R508 : « Dégâts reçus » et « Dégâts magiques reçus ») viennent à la toute fin, une étape par don. `premierCoup`
 * (vrai par défaut) : les bonus « premier coup du tour » comptent ; `uneFoisParTour` : [{ nom, valeur, compte }], ceux que ce coup rencontre.
 * Mode Hyper (décision R172) : ses résistances (resistancesDe) ; en Mode Hyper 100 %, l'immunité de la Symbiose vaut pour ses deux magies.
 * Le Marcass en Mode Hyper (décision R178 ; « Corps isolant », effet de sa race lu dans son texte, jamais par le nom : « Les AP et AM naturels s'ajoutent
 * à toute réduction de dégâts, quel que soit le type d'attaque », modeHyperDuMoment, `armureNaturelle`) : la réduction de tout coup est son AP naturelle
 * + son AM naturelle + l'armure du calcul classique (l'armure portée : sa part d'AP, avec sa résistance au type, contre un coup physique, sa part d'AM
 * contre un coup magique ; le bouclier en parade partielle), chaque part naturelle comptée une fois. « Naturel » = tout ce qui n'est pas l'armure portée
 * ni le bouclier (« Quand on parle d'AP nat, c'est tout ce qui n'est pas "armure" ») : le total de defenseDe moins la part de l'armure portée (race,
 * ethnie, classes magiques, dons dont R177, accessoires, posture, AP ou AM de base du Mode Hyper de la Terre ou de la Glace). Marcass de Terre de niveau
 * 10, AP naturelle 25, AM naturelle 6, armure portée AP 8 et AM 3 : 50 physiques → 39 retirés, 11 reçus ; 50 magiques → 34 retirés, 16 reçus.
 * `ignoreArmure` (case « L'attaque ignore l'armure », R172, R178 : « Ignore l'armure, ou Igore AP ou AM, tout passe à 0. Même pour le Marcass. ») :
 * aucune réduction (ni l'armure portée, ni sa résistance au type, ni le bouclier, ni l'armure naturelle, Marcass compris).
 * { recus, etapes: [{ texte, valeur }], armure (la réduction totale), type, element, partie }
 */
export function degatsRecus(regles, fiche, options = {}) {
  const { entrants = 0, reduits = false, parade = false, don = false, sansMalusPhysique = null, ignoreArmure = false, premierCoup = true } = options;
  const partie = options.partie ?? PARTIE_PAR_DEFAUT;
  const coup = coupDeDegats(regles, options);
  if (!coup) return null;
  const t = coup.type;
  const d = defenseDe(regles, fiche, undefined, { partie });
  const brut = Math.max(0, entier(entrants));
  const etapes = [{ texte: 'Dégâts entrants', valeur: brut }];
  const x = t.physique ? d.ap : d.am;
  // l'armure portée ne compte que sur une partie entière (décision R108), et jamais quand l'attaque l'ignore
  const portant = t.physique && !ignoreArmure && !d.partie?.cassee ? armureDeLaFiche(regles, fiche) : null;
  // sa marche sur l'échelle des résistances (décision R506) : ses lignes (une armure élémentaire n'en a pas), puis les crans des dons
  const crans = !portant ? [] : donsDeClasseComptes(regles, fiche)
    .flatMap(({ don, nom }) => (don.armure_crans ?? []).filter((c) => c.type === t.id).map((c) => ({ nom, crans: c.crans })));
  const marche = !portant ? 0 : marcheDeLArmure((portant.armure.degats ?? []).filter((y) => y.type === t.id), crans.reduce((s, c) => s + c.crans, 0));
  const immunise = marche === MARCHE_IMMUNITE;
  // « les dégâts d'estoc passent à travers les AP » (cottes de mailles, R506) : la part de l'armure portée ne compte pas, marche comprise
  const traverse = Boolean(portant?.armure.traversee?.includes(t.id));
  // le bouclier de « Mur » est déjà dans la défense, à chaque attaque (R267 (1)) : la parade partielle ne l'ajoute pas une seconde fois
  const auBouclier = reduits && parade && d.bouclier && !d.bouclier.mur;
  const bouclier = (auBouclier && !d.bouclier.cassee ? (t.physique ? d.bouclier.ap : d.bouclier.am) : 0) + x.bouclier;
  // la part de l'armure portée (sa résistance ou sa faiblesse au type comprise) et le bouclier
  const portee = (traverse ? 0 : apSurLaMarche(x.armure, marche)) + bouclier;
  const nomArmure = t.physique ? 'AP' : 'AM';
  const precisions = [
    traverse ? `les dégâts de ${t.nom.toLowerCase()} passent à travers l’AP de l’armure` : null,
    !traverse && !immunise && marche ? `armure ${marche > 0 ? `× ${1 + marche}` : `÷ ${1 - marche}`} contre ${t.nom.toLowerCase()}` : null,
    ...(traverse || immunise ? [] : crans.map((c) => `${c.nom} : ${c.crans > 1 ? `${c.crans} crans` : 'un cran'} de plus`)),
    d.partie?.cassee ? `partie ${d.partie.nom} cassée : l’armure n’y compte pas` : null,
    bouclier ? `bouclier +${bouclier}${x.bouclier ? ' (Mur : à chaque attaque)' : ''}` : null,
    auBouclier && d.bouclier.cassee ? 'bouclier cassé : il ne compte plus' : null,
  ].filter(Boolean);
  const entre = (liste) => liste.map((p) => ` (${p})`).join('');
  // le Marcass en Mode Hyper (décision R178) : AP naturelle + AM naturelle + l'armure portée du calcul classique
  const marcass = !ignoreArmure && Boolean(modeHyperDuMoment(regles, fiche)?.armureNaturelle.length);
  let armure;
  if (ignoreArmure) {
    // « L'attaque ignore l'armure » (décisions R172, R178) : tout passe à 0, même pour le Marcass
    armure = 0;
    etapes.push({ texte: `− ${nomArmure} (l’attaque ignore l’armure : aucune réduction)`, valeur: 0 });
  } else if (marcass) {
    const apNaturelle = d.ap.total - d.ap.armure - d.ap.bouclier;
    const amNaturelle = d.am.total - d.am.armure - d.am.bouclier;
    armure = apNaturelle + amNaturelle + portee;
    etapes.push({ texte: '− AP naturelle (Mode Hyper, Marcass)', valeur: -apNaturelle });
    etapes.push({ texte: '− AM naturelle (Mode Hyper, Marcass)', valeur: -amNaturelle });
    etapes.push({ texte: `− ${nomArmure} de l’armure portée${entre(precisions)}`, valeur: -portee });
  } else {
    armure = x.total - x.armure - x.bouclier + portee;
    etapes.push({ texte: `− ${nomArmure}${entre(precisions)}`, valeur: -armure });
  }
  let reste = Math.max(0, brut - armure);
  if (reduits) {
    reste /= 2;
    etapes.push({ texte: 'Défense partielle : ÷ 2', valeur: reste });
  }
  if (don) {
    reste /= 2;
    etapes.push({ texte: 'Don qui divise les dégâts : ÷ 2', valeur: reste });
  }
  // la posture Symbiose : « Immunité à la magie de la symbiose » (décision R100) ; le Potentiel Illimité n'a pas de magie de la symbiose, donc pas
  // d'immunité (décision R109)
  // l'élément du coup (R171), qu'il soit « Magique » ou physique : l'immunité de la Symbiose, sinon le palier de résistance à sa magie
  const e = coup.element;
  const paliers = t.physique || e ? resistancesDe(regles, fiche, { sansMalusPhysique }).paliers : [];
  const palierDe = (type, id) => paliers.find((p) => p.cibles.some((c) => c.type === type && c.id === id)) ?? null;
  const multiplicateurDe = (palier) => (regles.resistance_paliers ?? []).find((p) => p.id === palier.id)?.multiplicateur ?? 1;
  // le palier physique personnel du type du coup (décision R174), avant celui de l'élément : les deux se multiplient, l'arrondi reste à la fin
  const physique = t.physique ? palierDe('physique', t.id) : null;
  if (physique) {
    reste = appliquerMultiplicateur(reste, multiplicateurDe(physique));
    etapes.push({ texte: `${physique.libelle} contre ${t.nom.toLowerCase()} (${physique.effet})`, valeur: reste });
  }
  // (en Mode Hyper 100 %, la Symbiose vaut pour ses deux magies : R172)
  const symbiose = e ? postureDuMoment(regles, fiche)?.symbiose : null;
  const immunisee = symbiose?.immunite ? symbiose.magies.find((m) => m.id === e.id) : null;
  if (immunisee) {
    reste = 0;
    etapes.push({ texte: `Symbiose avec ${immunisee.nom} : immunité`, valeur: 0 });
  } else if (e) {
    const palier = palierDe('magie', e.id);
    if (palier) {
      reste = appliquerMultiplicateur(reste, multiplicateurDe(palier));
      etapes.push({ texte: `${palier.libelle} (${palier.effet})`, valeur: reste });
    }
  }
  // l'armure immunisée (marche 3, R506) : aucun dégât de ce type, quoi que les étapes précédentes en aient laissé
  if (immunise && !traverse) {
    reste = 0;
    etapes.push({ texte: `Immunisé aux dégâts ${DE_TYPE[t.id] ?? `de ${t.nom.toLowerCase()}`} (armure${crans.map((c) => `, ${c.nom}`).join('')})`, valeur: 0 });
  }
  // les montants fixes des dons (décision R508), à la toute fin, après l'armure, les ÷ 2, les paliers et l'immunité, avant l'arrondi : (30 − 4) ÷ 2 − 6 = 7.
  // Un type vise le coup de ce type physique (« physique » : l'estoc, la frappe et la taille), ou dont l'élément est la magie de ce type ; les dégâts
  // magiques, tout coup qui a un élément. Ce qui
  // s'ajoute passe avant ce qui se retire (le résultat ne dépend pas de l'ordre des dons), jamais sous 0 ; un coup annulé ou nul le reste.
  const fixes = [...bonusDesDons(regles, fiche), ...bonusDuMomentDesDons(regles, fiche)].filter((b) => (b.cible === 'degats_magiques_subis' && e)
    || (b.cible === 'degats_subis' && (!b.type_degats_id || (t.physique && (b.type_degats_id === t.id || b.type_degats_id === 'physique')) || (b.element && b.element === e?.id))))
    .sort((a, b) => b.valeur - a.valeur);
  const uneFoisParTour = [];
  for (const b of fixes) {
    const unique = b.condition === 'premier_coup_du_tour';
    if (unique) uneFoisParTour.push({ nom: b.nom, valeur: b.valeur, compte: premierCoup });
    if (reste <= 0 || (unique && !premierCoup)) continue;
    reste = Math.max(0, reste + b.valeur);
    etapes.push({ texte: `${b.nom} : ${b.valeur < 0 ? '−' : '+'}${Math.abs(b.valeur)}${unique ? ' (premier coup du tour)' : ''}`, valeur: reste });
  }
  // un seul arrondi, à la fin (R175) ; la marge rattrape l'erreur de virgule flottante d'un tiers
  return { recus: Math.floor(reste + 1e-9), etapes, armure, type: t, element: e, partie: d.partie, uneFoisParTour };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Les dégâts reçus appliqués aux jauges (décision R171) : le résultat baisse d'abord la barrière du moment, puis la santé ; des cases pour les coups
// contre lesquels la barrière ne joue pas normalement. Tous les arrondis à l'inférieur (R175).
// ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * La case de la barrière (décisions R171 et R414) : `medusain` « Deux fois moins » (dons du Médusain). R414 supprime « Passe la barrière », « Casse la
 * barrière » et « Dégâts doublés contre la barrière » (id `laiton`), qui dépendaient d'anciennes versions des matériaux. [{ id, nom, aide }]
 */
export const CASES_DE_LA_BARRIERE = Object.freeze([
  Object.freeze({ id: 'medusain', nom: 'Deux fois moins', aide: 'Médusain (« Barrière résistante », « Barrière isolante ») : chaque point retire 0,5 de barrière, arrondi à l’inférieur' }),
]);

/**
 * Ce que perdent la barrière et la santé (décisions R171 et R414) : `recus` (les dégâts reçus, entier ≥ 0), `barriere` et `sante` (leurs valeurs du moment),
 * `cases` ({ medusain }). Le résultat baisse la barrière ; si elle passe à 0, ou y est déjà, le reste baisse la santé (sans plancher). Chaque point
 * retire 1 de barrière ; 0,5 avec le Médusain (« chaque point retire 0,5 de barrière, arrondi à l'inférieur », R175) : la barrière absorbe ⌈B ÷ c⌉ points
 * au plus et perd ⌊reçus × c⌋ sans être vidée. Exemples de R171 (20 reçus, barrière 12, santé 40) : sans case, barrière 0 et santé 32 ; Médusain,
 * barrière 2, santé 40 (30 reçus : 24 points la vident, santé 34).
 * { barriere, sante (après), absorbes (les points que la barrière a pris), etapes: [texte] }
 */
export function degatsALaBarriere(recus, { barriere, sante }, cases = {}) {
  const r = Math.max(0, Math.floor(entier(recus)));
  const b = Math.max(0, Math.floor(entier(barriere)));
  const s = Math.floor(entier(sante));
  // un coup sans dégâts ne touche rien (réponse du propriétaire : « Non, il faut des dégâts »)
  if (r === 0) return { barriere: b, sante: s, absorbes: 0, etapes: [] };
  // c = num ÷ den : ce qu'un point retire de barrière (en entiers, pour des arrondis exacts)
  const [num, den, texte] = cases.medusain ? [1, 2, 'Médusain : chaque point retire 0,5 de barrière'] : [1, 1, null];
  const pourVider = Math.ceil((b * den) / num);
  const absorbes = Math.min(r, pourVider);
  const barriereApres = r >= pourVider ? 0 : b - Math.floor((r * num) / den);
  return { barriere: barriereApres, sante: s - (r - absorbes), absorbes, etapes: texte ? [texte] : [] };
}

/**
 * La barrière moins touchée qu'écrit le texte d'un don (décision R171, Médusain : « La barrière prend deux fois moins de dégâts physiques » —
 * « Barrière résistante » —, « … magiques » — « Barrière isolante ») ; lue dans le texte, jamais par le nom du don. { physiques, magiques }
 */
export function barriereMoinsToucheeEcrite(texte) {
  const t = texteALire(texte);
  const lu = (mot) => new RegExp(`\\bla barri[eè]re prend deux fois moins de d[ée]g[âa]ts ${mot}\\b`).test(t);
  return { physiques: lu('physiques'), magiques: lu('magiques') };
}

/**
 * « Deux fois moins » cochée d'office (décision R171 : « Automatique si don + type ») : le personnage a un don qui écrit la barrière moins touchée
 * (barriereMoinsToucheeEcrite : dons de classe débloqués, donsAcquis ; dons de sa race et de son ethnie, donsDeRace) par les dégâts physiques et le coup a
 * un type physique, ou par les dégâts magiques et le coup a un élément (un coup physique avec un élément : l'un ou l'autre suffit). La case se décoche à
 * la main (la page). `coup` : { type, element } (coupDeDegats). { coche, dons: [noms des dons qui comptent] }
 */
export function medusainDOffice(regles, fiche, coup) {
  const c = coupDeDegats(regles, coup ?? {});
  if (!c) return { coche: false, dons: [] };
  const race = trouver(regles.races ?? [], fiche.race_id);
  const dons = [
    ...donsAcquis(regles, fiche).flatMap((x) => x.dons.map((d) => ({ nom: d.nom, texte: d.effet }))),
    ...(race ? donsDeRace(regles, fiche).dons.map((d) => ({ nom: `${race.nom}${d.etiquette ? ` (${d.etiquette})` : ''}`, texte: d.texte })) : []),
  ];
  const comptent = dons.filter((d) => {
    const lu = barriereMoinsToucheeEcrite(d.texte);
    return (lu.physiques && c.type.physique) || (lu.magiques && Boolean(c.element));
  });
  return { coche: comptent.length > 0, dons: comptent.map((d) => d.nom) };
}

/**
 * Le bouton « Appliquer » des dégâts reçus (décision R171) : les valeurs du moment de la barrière et de la santé (valeursDuMoment) après `recus`
 * (degatsALaBarriere, avec `cases`). Rend { ecrit: { barriere_actuelle, sante_actuelle } (à écrire dans la fiche), barriere: { avant, apres },
 * sante: { avant, apres }, absorbes, etapes }. La barrière reste ≥ 0 ; la santé peut devenir négative.
 */
export function appliquerDegatsRecus(regles, fiche, recus, cases = {}, attributs = attributsDe(regles, fiche)) {
  const jauges = valeursDuMoment(regles, fiche, attributs);
  const avant = { barriere: jauges.find((j) => j.champ === 'barriere_actuelle').valeur, sante: jauges.find((j) => j.champ === 'sante_actuelle').valeur };
  const apres = degatsALaBarriere(recus, avant, cases);
  return {
    ecrit: { barriere_actuelle: apres.barriere, sante_actuelle: apres.sante },
    barriere: { avant: avant.barriere, apres: apres.barriere },
    sante: { avant: avant.sante, apres: apres.sante },
    absorbes: apres.absorbes,
    etapes: apres.etapes,
  };
}

/**
 * Les dégâts d'une arme (rang 1 ou 2), pour sa pastille (demande du propriétaire : « rajouter les bonus dus aux améliorations et potentiels passifs de
 * classes ») : autant de dés que la maîtrise de sa famille en donne (maitrisesParFamille), le dé de l'arme (« D8 au lieu du D10 » de son effet, sinon celui de son
 * type ; Pugilat : selon la Force, deDeLaFamille ; un don qui fait passer sa famille sur un autre dé l'emporte sur les deux, « Artilleur » : « les bombes
 * passent sur le D12 », décision R505, nommé dans `deDuDon`), plus les bonus qui se cumulent (page « Armes » : « tous les bonus se cumulent une fois l'arme forgée ») —
 * celui de l'arme, de sa composition et de son amélioration (colonnes bonus_degats de la base). Une arme élémentaire (décision R401 : armeDeLaLigne) : les dés
 * de la maîtrise de la famille de son arme de base, le dé de son arme de base, le bonus écrit dans son tableau (bonus_degats) et l'effet de la ligne
 * d'amélioration, sans matériau ; les bonus du personnage s'appliquent comme à toute arme de sa famille — et ceux des
 * dons passifs acquis qui visent cette arme (lib/degats-texte.mjs : sa famille, ses types de dégâts, les armes de corps à corps ou toutes les armes ; une
 * formule « 3+x […] x = +2 dégâts/6 niveaux » au niveau de la classe du don ; « Pour chaque cran de solidité perdu, l'arme en question fera +4 Dégâts »,
 * Vieille Branche, `parCranPerdu` : décision R107, sa valeur × les crans perdus de CETTE arme, son maximum moins sa solidité du moment (durabiliteDArme),
 * rien pour une arme intacte, sans solidité ou cassée — à 0, la pastille dit « Cassée » (R74) et sa valeur réparée est celle de l'arme sans cran perdu).
 * Un bonus de don qui ne se compte pas (situation, au choix, armes visées non écrites…) est rendu dans `nonComptes`. null sans arme. L'entrée qu'obtient un
 * don « Variable » du Mage Bleu compte comme un don de classe (« Force solaire », « Augmente tous les dégâts de +5 » : décision R505, donsDeClasseComptes).
 * Les bonus chiffrés des dons (décision R502 : bonusDesDons) sur toutes les armes, sur sa famille ou son genre (R507) : leurs dégâts, et leur portée avec celle des
 * accessoires (`porteeDetail` : ce qui la donne) ; le texte d'un don qui a ses dégâts d'arme en données ne se lit plus.
 * `enSymbiose` ({ magie: id | null }, pour une arme qui sert en Symbiose par un don, R505) : l'arme inflige les dégâts de la magie de la Symbiose, un
 * bonus « aux dégâts de X » de cette magie s'y ajoute quelle que soit l'arme, celui d'une autre magie qui viserait l'arme est non compté (R513) ; `magie`
 * null (à choisir, Potentiel Illimité) : rien d'ajouté.
 * { notation, nombre, de, deDuDon ({ nom, de, avant } : le don qui change le dé et celui que l'arme avait ; null sinon), total, texte,
 * bonus: [{ nom, valeur }], nonComptes: [{ nom, valeur, raison }], porteeEnPlus, porteeDetail: [{ nom, valeur }], elementaire (l'arme élémentaire portée, ou null) }.
 * Arme légendaire (décision R524) : les dés de la maîtrise de sa famille, au moins `des_au_moins`, puis les dés de l'arme (après le plafond de la maîtrise) ;
 * `bonus` : le sien seul, jamais celui de l'arme d'origine (R525) (« X : 4 × +2 », « X, à deux mains »). Le retour porte en plus `legendaire` (son entrée)
 * et `desDetail` : [{ nom, valeur }], chaque dé en plus de la maîtrise. Écriture non lue : { nom, valeur: null, texte, raison: 'non_lu' } dans `nonComptes`.
 * null tant que l'arme d'origine demandée n'est pas choisie.
 */
export function degatsDArme(regles, fiche, rang, { enSymbiose = null } = {}) {
  const ligne = (fiche.armes ?? []).find((x) => entier(x.rang) === rang);
  const arme = armeDeLaLigne(regles, ligne);
  const legendaire = arme?.legendaire ?? null;
  if (!arme || (legendaire?.origine && !arme.origine)) return null;
  const famille = trouver(regles.familles_armes, arme.famille_id);
  // les dés calculés de sa famille (maitrisesParFamille, décisions R148, R149 : 5 au plus) ; une famille sans maîtrise (ARME DE MONSTRES, décision R45)
  // garde le dé seul
  let nombre = maitrisesParFamille(regles, fiche).find((m) => m.famille === arme.famille_id)?.des ?? maitriseDArme(regles).desSansMaitrise;
  // arme légendaire (R524) : jamais moins de dés que son texte n'en garantit, puis ses dés en plus ; chaque écart à la maîtrise est nommé
  const desDetail = [];
  const desEnPlus = (nom, valeur) => { if (valeur > 0) { nombre += valeur; desDetail.push({ nom, valeur }); } };
  desEnPlus(`${arme.nom} : au moins ${legendaire?.des_au_moins} dés`, (legendaire?.des_au_moins ?? 0) - nombre);
  desEnPlus(arme.nom, legendaire?.degats?.des ?? 0);
  const deSaFamille = deDeLaFamille(regles, fiche, famille);
  const deSansDon = arme.de ?? deSaFamille.avant ?? deSaFamille.de;
  const de = deSaFamille.don ? deSaFamille.de : deSansDon;
  const deDuDon = de === deSansDon ? null : { nom: deSaFamille.don, de, avant: deSansDon };
  const bonus = [];
  const ajouter = (nom, valeur) => { if (valeur) bonus.push({ nom, valeur }); };
  const nonComptes = [];
  if (legendaire) {
    const n = nombreDeLaLigne(ligne);
    const lu = legendaire.degats;
    ajouter(lu?.par_unite !== undefined ? `${arme.nom} : ${n} × +${lu.par_unite}` : lu?.selon_la_prise ? `${arme.nom}, à ${n === 2 ? 'deux mains' : 'une main'}` : arme.nom, arme.bonus_degats);
    if (lu?.non_lu !== undefined) nonComptes.push({ nom: arme.nom, valeur: null, texte: lu.non_lu, raison: 'non_lu' });
  } else ajouter(arme.nom, arme.bonus_degats);
  // une arme élémentaire n'a pas de matériau (décision R167) ; son niveau d'amélioration est une ligne du même tableau (cible 'arme')
  const materiau = materiauDeLaLigne(regles, ligne);
  const amelioration = ameliorationDeLArme(regles, ligne);
  ajouter(materiau && `Composition : ${materiau.nom}`, materiau?.bonus_degats);
  ajouter(amelioration && `Amélioration niveau ${amelioration.niveau}`, amelioration?.bonus_degats);
  // décision R107 : les crans perdus de cette arme (maximum de l'arme forgée, R51, moins sa solidité du moment) ; une arme cassée n'en compte aucun (R74)
  const solidite = durabiliteDArme(regles, fiche, rang);
  const cransPerdus = solidite && !solidite.cassee ? solidite.max - solidite.actuelle : 0;
  for (const { don, nom, niveau } of donsDeClasseComptes(regles, fiche)) {
    const b = don.degats;
    // le bonus d'un bouclier qui frappe est celui de sa propre ligne (degatsDuBouclier, décision R511) : ni compté ni signalé sur les armes
    if (!b || don.bouclier_arme || aUnBonus(don, 'degats_armes')) continue;
    const valeur = 'valeur' in b ? b.valeur : b.base + b.pas * Math.floor(niveau / b.niveaux);
    if (b.raison) {
      nonComptes.push({ nom, valeur, raison: b.raison });
      continue;
    }
    const p = b.portee;
    const vise = p.toutes || (p.cac && !estADistance(regles, arme)) || (p.types ?? []).some((t) => arme.types_degats?.includes(t))
      || ((p.familles ?? []).includes(arme.famille_id) && (!p.mains || arme.mains === p.mains));
    // par « Matérialiste », l'arme inflige les dégâts de la magie de la Symbiose (R513) : un bonus « aux dégâts de X » de cette magie s'ajoute à
    // l'arme, quelle qu'elle soit ; celui d'une autre magie (celle d'une arme élémentaire portée) ne compte pas
    const deMagie = enSymbiose && (p.types ?? []).some((t) => t.startsWith('magies/'));
    const deLaSymbiose = deMagie && p.types.includes(enSymbiose.magie);
    if (deMagie && !deLaSymbiose && vise) {
      nonComptes.push({ nom, valeur, raison: 'arme_en_symbiose' });
      continue;
    }
    if (deLaSymbiose) ajouter(nom, valeur);
    // un bonus « aux dégâts de X » sur une arme légendaire qui ne frappe dans X qu'au choix du porteur (R524) : non compté
    else if (!vise && (p.types ?? []).some((t) => legendaire?.elements_au_choix?.includes(t))) nonComptes.push({ nom, valeur, raison: 'au_choix' });
    else if (vise && b.parCranPerdu) ajouter(`${nom} : ${cransPerdus} cran${cransPerdus > 1 ? 's' : ''} perdu${cransPerdus > 1 ? 's' : ''}`, valeur * cransPerdus);
    else if (vise) ajouter(nom, valeur);
    else if ((p.familles ?? []).includes(arme.famille_id) && p.mains && !arme.mains) nonComptes.push({ nom, valeur, raison: 'mains' });
  }
  // les bonus chiffrés des dons (décision R502) qui visent cette arme : toutes, sa famille ou son genre (R507)
  const desDons = bonusDesDons(regles, fiche).filter((b) => viseLArme(regles, b, arme));
  for (const b of desDons.filter((x) => x.cible === 'degats_armes')) ajouter(b.nom, b.valeur);
  // le bouclier porté (décisions R255 (2), (3), R267 (3), R269) : dès qu'un bouclier est porté, « Bouclier d'attaque » ajoute (AP + AM du bouclier) ÷ 4 (÷ 3 avec
  // « Égide d'assaut »), à l'inférieur, minimum 1, et « Bouragé » +2 par poids du bouclier aux dégâts de pugilat ; cassé, le bouclier ne compte plus (R108)
  const duBouclier = arme.famille_id === 'pugilat' ? bouclierDesDons(regles, fiche) : null;
  if (duBouclier && !duBouclier.cassee) {
    for (const e of duBouclier.effets) {
      if (e.cle === 'extension_de_degats') {
        const diviseur = diviseurDeLExtension(e, duBouclier.effets);
        ajouter(`${e.nom} : (AP + AM du bouclier) ÷ ${diviseur}`, extensionDeDegats(duBouclier.ap, duBouclier.am, { ...e, diviseur }));
      }
      else if (e.cle === 'degats_par_poids') ajouter(`${e.nom} : poids ${duBouclier.poids}`, e.valeur * duBouclier.poids);
    }
  }
  // accessoires (décision R54) : « Dégâts physiques +N » sur toutes les armes, « +5 dégâts avec une catégorie d'arme » sur la famille choisie ; « Augmente
  // la portée des armes à distance » : `porteeEnPlus`
  const porteeDetail = desDons.filter((b) => b.cible === 'portee_armes').map(({ nom, valeur }) => ({ nom, valeur }));
  for (const e of effetsDesAccessoires(regles, fiche)) {
    if (e.aChoisir || !e.valeur) continue;
    if (e.cible === 'degats_physiques' || (e.cible === 'degats_famille' && e.cible_id === arme.famille_id)) ajouter(`${e.nom} (accessoire)`, e.valeur);
    if (e.cible === 'portee_distance' && estADistance(regles, arme)) porteeDetail.push({ nom: `${e.nom} (accessoire)`, valeur: e.valeur });
  }
  const notation = notationDesDes(de, nombre);
  const total = bonus.reduce((s, b) => s + b.valeur, 0);
  const texte = total > 0 ? `${notation}+${total}` : total < 0 ? `${notation}${total}` : notation;
  const porteeEnPlus = porteeDetail.reduce((s, p) => s + p.valeur, 0);
  return { notation, nombre, de, deDuDon, total, texte, bonus, nonComptes, porteeEnPlus, porteeDetail, elementaire: arme.elementaire ?? null,
    ...(legendaire ? { legendaire, desDetail } : {}) };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Posture du moment (décision R100 ; demande du propriétaire du 2026-10-17 : « le fait de cocher une posture recalcule les valeurs de la fiche si
// besoin ») : les lignes du tableau des postures que lib/posture-texte.mjs sait lire (regles.postures[].chiffres), au rang de leur texte.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Le Potentiel Illimité : la magie de la symbiose n'en est pas une (il n'a pas de sorts à lui) ; un personnage qui l'a en magie innée fait la symbiose
 * sans magie (décision R109 : « Le cas du PI est particulier / Il a les bonus de dégâts, d'AM / Mais il n'a pas l'immunité à une magie ni même le devoir
 * de choisir une magie » : postureDuMoment, `symbiose.potentielIllimite`).
 */
const POTENTIEL_ILLIMITE_INNE = 'magies/potentiel-illimite';

/**
 * Les magies avec lesquelles le personnage peut faire la symbiose : sa magie innée et sa magie acquise (« Quand vous avez 2 magies, 1 de ces magies doit
 * être désactivée temporairement »), sans le Potentiel Illimité (R109 : il n'en choisit aucune). Les entrées de `regles.magies` : [{ id, nom, classe, classe_2, … }]
 */
export function magiesDeLaSymbiose(regles, fiche) {
  return [fiche.magie_innee_id, fiche.magie_acquise_id].filter((id) => id && id !== POTENTIEL_ILLIMITE_INNE)
    .map((id) => trouver(regles.magies, id)).filter(Boolean);
}

/**
 * La posture du moment et ce qu'elle change (décision R100), ou null sans posture :
 * { posture, libelle, noms, cent, competences: [{ toutes | caracteristiques | competences, valeur, dons? (ce que des dons retirent d'un malus, compris dans
 *   `valeur`, décision R505 : malusDiminue) }], initiative, ap, am, degatsMaximum, diviseur, crans,
 *   symbiose: { magie (la magie de la symbiose, null tant qu'elle n'est pas choisie), magies (celles dont les sorts reçoivent son bonus et qu'elle
 *   immunise : [magie], ou les deux en Mode Hyper 100 %), possibles, aChoisir, degats (dégâts et soin des sorts de ces magies), am, amDesDons (ce qu'y
 *   ajoute un don qui la multiplie, décision R502 : [{ nom, valeur }], compris dans am), immunite, inactive (l'autre magie), potentielIllimite } | null,
 *   armesInutilisables, lignes: [{ texte, chiffre, inconvenient }], critique: [{ posture, valeur, competences }] } (la réussite critique, décision R180 :
 *   critiqueDe ; un don de posture se lit sur `noms`, R182).
 * Défensif : 2 × ⌈N ÷ 4⌉ AP et AM (N niveau global ; réponse « 2 × ⌈N/4⌉ ») ; Symbiose : base + pas × (puissance magique − 1) (« le premier niveau ne
 * compte pas » ; réponse « +5 dégâts et soin ») ; sa magie : la seule du personnage, sinon `fiche.symbiose_magie_id` (« choisie dans la case »).
 * Magie innée Potentiel Illimité (décision R109) : `potentielIllimite` vrai, ni magie ni magie à choisir (`magie` null, `possibles` vide, `aChoisir`
 * faux), le bonus de dégâts et de soin sur tous ses sorts, quelle que soit leur magie (sortDuMoment), l'AM de la posture, jamais l'immunité (degatsRecus :
 * elle vise la magie de la symbiose, qu'il n'a pas).
 * Mode Hyper 100 % actif (décision R172 : « le cumul de tous les avantages chiffrés des postures (R100), sans leurs inconvénients, la posture cochée étant
 * ignorée tant qu'il dure ») : les lignes chiffrées de toutes les postures, sauf leurs inconvénients (`posture_effet.inconvenient`, R47 : ni le −10 de
 * l'Offensif, ni le ÷ 2 du Défensif, ni les armes inutilisables — R112 levé —, ni « Une seule magie active » — R111 levé) ; `cent` vrai, `posture` :
 * { id: null, nom: 'Mode Hyper 100 %' }, `noms` : les noms de toutes les postures (un bonus écrit pour une posture compte) ; la Symbiose « vaut pour ses
 * deux magies » (bonus de dégâts et de soins, AM, immunité), sans magie à choisir.
 * `libelle` : « Posture X » (ou « Mode Hyper 100 % (postures) »), le nom d'une ligne de détail ; `noms` : le nom des postures actives, en minuscules.
 * Option `cent` (booléen) : le Mode Hyper 100 % compté ou non, quel que soit l'état du moment (le sort préparé, figé à sa préparation : décisions R172,
 * R179, contexteDesSorts) ; absente, celui du moment.
 */
export function postureDuMoment(regles, fiche, { cent: centForce } = {}) {
  const cent = typeof centForce === 'boolean' ? centForce : Boolean(modeHyperDe(regles, fiche)?.cent.actif);
  const posture = cent ? { id: null, nom: 'Mode Hyper 100 %' } : trouver(regles.postures ?? [], fiche.posture_id);
  if (!posture) return null;
  const ordre = (p) => (regles.ordre_postures ?? []).indexOf(p.id);
  const actives = cent ? [...(regles.postures ?? [])].sort((a, b) => ordre(a) - ordre(b)) : [posture];
  const niveau = niveauGlobal(regles, fiche.xp);
  // « +2 tous les niveaux de puissance magique » : la puissance du niveau (npmMax : le palier 5 n'est pas pour un personnage à magie acquise), pas le
  // plafond des sorts de R188 (2)
  const puissance = npmMax(regles, fiche);
  const lignesDe = (p) => p.effets.map((texte, i) => ({ texte, chiffre: p.chiffres?.[i] ?? null, inconvenient: (p.inconvenients ?? []).includes(i + 1) }));
  const r = {
    posture, libelle: cent ? 'Mode Hyper 100 % (postures)' : `Posture ${posture.nom}`, noms: actives.map((p) => p.nom.toLowerCase()), cent,
    competences: [], initiative: 0, ap: 0, am: 0, degatsMaximum: false, diviseur: 1, crans: 0, symbiose: null, armesInutilisables: false, critique: [],
    // en Mode Hyper 100 %, les avantages seuls
    lignes: actives.flatMap((p) => lignesDe(p).filter((l) => !cent || !l.inconvenient)),
  };
  const symbiose = () => {
    if (!r.symbiose) {
      // le Potentiel Illimité inné (R109) : pas de magie de la symbiose, ni à choisir
      const potentielIllimite = fiche.magie_innee_id === POTENTIEL_ILLIMITE_INNE;
      const possibles = potentielIllimite ? [] : magiesDeLaSymbiose(regles, fiche);
      const magie = possibles.length === 1 ? possibles[0] : cent ? null : possibles.find((m) => m.id === fiche.symbiose_magie_id) ?? null;
      r.symbiose = {
        magie, magies: cent ? possibles : magie ? [magie] : [], possibles, aChoisir: !cent && possibles.length > 1 && !magie, degats: 0, am: 0, amDesDons: [], immunite: false,
        inactive: null, uneSeule: false, potentielIllimite,
      };
    }
    return r.symbiose;
  };
  for (const l of r.lignes) {
    const c = l.chiffre;
    if (!c) continue;
    if (c.cible === 'competences') r.competences.push(c.valeur < 0 ? malusDiminue(regles, fiche, r.noms, c) : c);
    else if (c.cible === 'initiative') r.initiative += c.valeur;
    else if (c.cible === 'armure') {
      const v = c.pas * Math.ceil(niveau / c.niveaux);
      if (c.ap) r.ap += v;
      if (c.am) r.am += v;
    } else if (c.cible === 'degats_maximum') r.degatsMaximum = true;
    else if (c.cible === 'degats_diviseur') r.diviseur *= c.valeur;
    else if (c.cible === 'cran_des_sorts') r.crans += c.valeur;
    else if (c.cible === 'armes_inutilisables') r.armesInutilisables = true;
    else if (c.cible === 'symbiose_sorts') symbiose().degats = c.base + c.pas * Math.max(0, puissance - 1);
    else if (c.cible === 'symbiose_am') {
      const s = symbiose();
      s.am = c.base + c.pas * Math.max(0, puissance - 1);
      // « L'AM de Symbiose est Doublée » (… c'est la défense, Mage Vert) : un bonus chiffré de don qui la multiplie (décision R502) ; ce que chacun ajoute
      s.amDesDons = bonusDesDons(regles, fiche).filter((b) => b.cible === 'symbiose_am').map(({ nom, valeur: fois }) => {
        const enPlus = s.am * (fois - 1);
        s.am += enPlus;
        return { nom, valeur: enPlus };
      });
    } else if (c.cible === 'symbiose_immunite') symbiose().immunite = true;
    else if (c.cible === 'une_seule_magie') symbiose().uneSeule = true;
  }
  if (r.symbiose) {
    const s = r.symbiose;
    // l'AM de la symbiose vaut dès la posture prise ; ses dégâts, son immunité et la magie désactivée attendent sa magie (le Potentiel Illimité, R109 :
    // ses dégâts sur tous ses sorts, sans magie ni immunité)
    r.am += s.am;
    if (s.uneSeule && s.magie) s.inactive = s.possibles.find((m) => m.id !== s.magie.id) ?? null;
  }
  // la réussite critique (décision R180) : chaque ligne « +N% à la réussite critique » d'une posture active, sur les compétences de cette posture
  // (posture_critique, 'posture' : Offensif tous les jets (R473), Défensif Esquive et Parade ; en Mode Hyper 100 %, les deux), jamais une liste
  // écrite ici ; un don de posture (Sci du Crit) n'est que mentionné (décision R182 (3) : critiqueDe, sur `noms`)
  r.critique = actives.flatMap((p) => lignesDe(p).filter((l) => l.chiffre?.cible === 'critique' && !(cent && l.inconvenient))
    .map((l) => ({ posture: p.nom, valeur: l.chiffre.valeur, competences: p.critique?.posture ?? [] })));
  return r;
}

/**
 * Le malus d'une posture (« Malus de 10% pour toucher une cible » de l'Offensif, R100) une fois diminué par les dons qui l'écrivent (décision R505 : « Diminue de
 * 5% le malus pour toucher une cible de la posture offensive », « Téméraire » du Mage Bleu ; `malus_diminue` : lib/posture-texte.mjs#malusDePostureDiminue) :
 * la ligne, sa `valeur` diminuée et `dons` : [{ nom, valeur (ce que chacun en retire) }] ; jamais plus que le malus, qui ne devient pas un bonus. La ligne telle
 * quelle sans un tel don. `noms` : les postures actives. Au Mode Hyper 100 %, l'inconvénient ne joue pas (R172) : rien à diminuer.
 */
function malusDiminue(regles, fiche, noms, ligne) {
  let { valeur } = ligne;
  const dons = [];
  for (const { don, nom } of donsDeClasseComptes(regles, fiche)) {
    const diminue = don.malus_diminue;
    const retire = diminue && noms.includes(diminue.posture) ? Math.min(diminue.valeur, -valeur) : 0;
    if (!retire) continue;
    valeur += retire;
    dons.push({ nom, valeur: retire });
  }
  return dons.length ? { ...ligne, valeur, dons } : ligne;
}

/** Les lignes de la posture du moment qui visent la compétence `k` ({ id, caracteristique_id }). */
const lignesDePostureSur = (posture, k) => (posture?.competences ?? [])
  .filter((c) => c.toutes || c.caracteristiques?.includes(k.caracteristique_id) || c.competences?.includes(k.id));

/** Le bonus de la posture du moment sur la compétence `k` ({ id, caracteristique_id }) : la somme des lignes qui la visent. */
export function bonusDePostureSurCompetence(posture, k) {
  return lignesDePostureSur(posture, k).reduce((s, c) => s + c.valeur, 0);
}

/** Ce que des dons retirent du malus de la posture du moment sur la compétence `k` (décision R505 : malusDiminue), compris dans son bonus : [{ nom, valeur }]. */
const donsSurLeMalusDePosture = (posture, k) => lignesDePostureSur(posture, k).flatMap((c) => c.dons ?? []);

/**
 * Le Mode Hyper et le Mode Hyper 100 % du personnage (demande du propriétaire : leurs cases à côté des postures, une fois débloqués) : débloqués au niveau
 * global des constantes `mode_hyper.niveau_deblocage` et `mode_hyper.niveau_100` (2 et 10, lues en base : décision R187) ; les effets de base de la fiche (décision R5), l'effet de chaque magie du personnage
 * (« Mono-Magie » ou « Bi-magie » selon qu'il en a une ou deux) et celui de sa race (décision R13), avec
 * ce que chacun change aux valeurs (`chiffres` : lib/mode-hyper-texte.mjs) ; ceux du Mode Hyper 100 %. null sans ces règles.
 * Décision R172 (« Deux cases activables, comme les postures ») : `actif` (personnage.mode_hyper, et débloqué), `cent.actif` (personnage.mode_hyper_100,
 * seulement avec le Mode Hyper actif et débloqué : la case n'est « cochable seulement quand le Mode Hyper l'est ») ; `semaine` : le compteur « une fois
 * par semaine » (« Oui, compteur manuel »), { restantes, max } — max : la constante `mode_hyper.usage_par_semaine`, restantes : personnage.mode_hyper_semaine,
 * NULL au maximum (migration 0084) — ; `activable` : la case du Mode Hyper se coche (débloqué, une utilisation qui reste) ou se décoche (actif) ;
 * `cent.activable` : celle du Mode Hyper 100 % (débloqué, Mode Hyper actif). `tour` et `cent.sortie` : les pourcentages du chakra maximum d'un tour de
 * Mode Hyper et de la sortie du Mode Hyper 100 % (constantes `mode_hyper.conso_chakra_pct_max_par_tour`, `mode_hyper_100.cout_chakra_pct_max`).
 */
export function modeHyperDe(regles, fiche) {
  const h = regles.mode_hyper;
  if (!h) return null;
  const niveau = niveauGlobal(regles, fiche.xp);
  const variante = fiche.magie_acquise_id ? 'bi' : 'mono';
  // (la « Forme complète » du Potentiel Illimité n'est pas montrée : son Mode Hyper est celui de la décision R172, modeHyperDuMoment)
  const deLaVariante = (parVariante) => parVariante?.[variante] ?? parVariante?.mono_et_bi ?? null;
  const magies = [fiche.magie_innee_id, fiche.magie_acquise_id].filter(Boolean)
    .map((id) => ({ magie: trouver(regles.magies, id), effet: deLaVariante(h.magies[id]), chiffres: deLaVariante(h.chiffres_magies?.[id]) ?? [] }))
    .filter((x) => x.magie && x.effet);
  const debloque = niveau >= h.niveau;
  const centDebloque = niveau >= h.cent.niveau;
  const actif = debloque && entier(fiche.mode_hyper) === 1;
  const max = regles.constantes?.['mode_hyper.usage_par_semaine'] ?? null;
  const enregistree = fiche.mode_hyper_semaine;
  const restantes = max === null ? null
    : enregistree === null || enregistree === undefined || enregistree === '' ? max : Math.min(max, Math.max(0, entier(enregistree)));
  return {
    debloque, niveau: h.niveau, effets: h.effets, magies, race: (fiche.race_id && h.races[fiche.race_id]) || null,
    // accessoire « +1 tour de Mode Hyper (100% exclu) » (décision R54)
    toursAccessoires: sommeDesAccessoires(regles, fiche, 'mode_hyper_tours'),
    actif,
    semaine: max === null ? null : { restantes, max },
    activable: debloque && (actif || restantes === null || restantes > 0),
    tour: regles.constantes?.['mode_hyper.conso_chakra_pct_max_par_tour'] ?? null,
    cent: {
      debloque: centDebloque, niveau: h.cent.niveau, effets: h.cent.effets, suite: h.cent.suite,
      actif: actif && centDebloque && entier(fiche.mode_hyper_100) === 1, activable: actif && centDebloque,
      sortie: regles.constantes?.['mode_hyper_100.cout_chakra_pct_max'] ?? null,
    },
  };
}

/**
 * Ce que le Mode Hyper actif change aux valeurs du moment (décision R172), ou null hors Mode Hyper (case décochée ou pas encore débloquée) :
 * { cent (le Mode Hyper 100 % est actif), armes (« Dégâts physiques +15 »), sorts: { valeur (+15 avec une seule magie, +7 avec deux : R5), magies
 * (les siennes), tous (le Potentiel Illimité : tous ses sorts, comme sa Symbiose, R109) }, soins (+15), coutNul (« Consommation de chakra = 0 », R18),
 * attaques (Mode Hyper 100 % : « +10 dégâts à toutes les attaques, physiques et magiques », en plus du Mode Hyper ; 0 sinon), uneSeule, potentielIllimite,
 * et les effets de magie et de race lus dans leur texte (mode_hyper.chiffres_magies, races[].chiffres) : apBase, amBase (Terre, Glace : « de base
 * augmente de 25 », 10 avec deux magies, l'écrit de chaque variante), desAttaques (Humain : armes et sorts), desArmes (Nain), desSorts (Felfe ; `soins` :
 * les soins aussi), vitesse (Humain, Jackalope), chacun [{ nom, valeur, soins? }] ; armureNaturelle (Marcass : les noms des effets, [] sinon) }.
 * Les valeurs de base viennent des constantes `mode_hyper.*` de la base (regles.constantes), jamais écrites ici.
 */
export function modeHyperDuMoment(regles, fiche, h = modeHyperDe(regles, fiche)) {
  if (!h?.actif) return null;
  const c = (id) => regles.constantes?.[id] ?? 0;
  const uneSeule = !fiche.magie_acquise_id;
  const potentielIllimite = fiche.magie_innee_id === POTENTIEL_ILLIMITE;
  const lus = effetsLusDuModeHyper(regles, fiche, h);
  const de = (cible) => deLaCible(lus, cible);
  return {
    cent: h.cent.actif,
    armes: c('mode_hyper.degats_physique'),
    ...bonusDuModeHyperSurLesSorts(regles, fiche, { cent: h.cent.actif }),
    coutNul: true,
    uneSeule, potentielIllimite,
    apBase: de('ap_base'), amBase: de('am_base'), desAttaques: de('des_attaques'), desArmes: de('des_armes'), desSorts: de('des_sorts'), vitesse: de('vitesse'),
    armureNaturelle: lus.filter((x) => x.cible === 'armure_naturelle').map((x) => x.nom),
  };
}

/**
 * Les effets de magie et de race du Mode Hyper lus dans leur texte (décision R13 : mode_hyper.chiffres_magies, races[].chiffres), chacun avec son nom
 * (« Mode Hyper (Feu) », « Mode Hyper (<effet de race>, <race>) »), que le Mode Hyper soit actif ou non (`h` : modeHyperDe). [{ cible, valeur, soins?, nom }]
 */
function effetsLusDuModeHyper(regles, fiche, h) {
  const race = trouver(regles.races ?? [], fiche.race_id);
  return [
    ...h.magies.flatMap((m) => m.chiffres.map((x) => ({ ...x, effet: m.magie.nom, nom: `Mode Hyper (${m.magie.nom})` }))),
    ...(h.race?.chiffres ?? []).map((x) => ({ ...x, effet: h.race.nom ?? race?.nom, nom: `Mode Hyper (${[h.race.nom, race?.nom].filter(Boolean).join(', ')})` })),
  ];
}

/**
 * Le score d'un test « à N % » du Mode Hyper (décision R528), à partir du score sans les malus écartés. SEUL endroit qui décide « au moins N » : un score déjà
 * au-dessus reste tel quel (question ouverte, posée au propriétaire : « exactement N » rendrait `seuil`).
 */
export const scoreAuPlancher = (avant, seuil) => Math.max(avant, seuil);

/**
 * Ce que le Mode Hyper actif change aux tests (décision R528 ; effets lus dans leur texte) : { auMoins: Map(caracteristique_id → effet « test_au_moins »,
 * le plus haut), sansCroix: l'effet « sans_croix » ou null }, chacun avec son `effet` (son nom) et `nom` (« Mode Hyper (…) »). Vide hors Mode Hyper. Une
 * caractéristique écrite qui n'existe pas n'est pas comptée.
 */
function testsDuModeHyper(regles, fiche) {
  const h = modeHyperDe(regles, fiche);
  const lus = h?.actif ? effetsLusDuModeHyper(regles, fiche, h) : [];
  const auMoins = new Map();
  for (const x of lus.filter((l) => l.cible === 'test_au_moins').sort((a, b) => a.valeur - b.valeur)) {
    const k = regles.caracteristiques.find((c) => c.nom.localeCompare(x.caracteristique, 'fr', { sensitivity: 'base' }) === 0);
    if (k) auMoins.set(k.id, x);
  }
  return { auMoins, sansCroix: lus.find((l) => l.cible === 'sans_croix') ?? null };
}

/** Les effets lus (effetsLusDuModeHyper) d'une cible : [{ nom, valeur, soins? }]. */
const deLaCible = (lus, cible) => lus.filter((x) => x.cible === cible).map(({ nom, valeur, soins }) => ({ nom, valeur, ...(soins ? { soins } : {}) }));

/**
 * Les bonus du Mode Hyper aux sorts (décision R172) : { sorts: { valeur (+15 avec une seule magie, +7 avec deux : R5), magies (celles du personnage),
 * tous (le Potentiel Illimité : tous ses sorts) }, soins (+15), attaques (+10 du Mode Hyper 100 % avec `cent`, 0 sinon) }, des constantes `mode_hyper.*`
 * de la base. Le nombre de magies est celui de la fiche telle qu'elle est, lu au lancer pour un sort préparé en Mode Hyper (modeHyperDuSortPrepare) :
 * il ne peut pas changer entre la préparation et le lancer (décision R179, la question Q83 sans objet : « Un sort préparer ne demeure que jusqu'à la fin
 * d'un combat. Changer de magie est acte théoriquement impossible hors combat. »).
 */
function bonusDuModeHyperSurLesSorts(regles, fiche, { cent = false } = {}) {
  const c = (id) => regles.constantes?.[id] ?? 0;
  return {
    sorts: {
      valeur: c(fiche.magie_acquise_id ? 'mode_hyper.degats_magie_bi' : 'mode_hyper.degats_magie_mono'),
      magies: [fiche.magie_innee_id, fiche.magie_acquise_id].filter(Boolean), tous: fiche.magie_innee_id === POTENTIEL_ILLIMITE,
    },
    soins: c('mode_hyper.soin_magique'),
    attaques: cent ? c('mode_hyper_100.degats_bonus') : 0,
  };
}

/**
 * Ce que le sort préparé tient du Mode Hyper, figé à sa préparation (décisions R172, R179 : « le sort préparé est comme "figé" à un instant T près à être
 * lancé plus tard » ; réponses aux questions Q82 « Oui : 2d6+20 », Q84 « Oui : 3D8 au maximum + 30 = 54 », Q85 « Non : 2d6+5 », Q87 « Oui : 3d6+20 »),
 * ou null pour un sort préparé hors Mode Hyper, qui n'en reçoit rien, même lancé en Mode Hyper ou au Mode Hyper 100 % : préparé en Mode Hyper
 * (personnage_sort.prepare_hyper, migration 0086), son +15 (+7 avec deux magies ; tous les sorts du Potentiel Illimité) aux dégâts et aux soins et le
 * dé de race du Mode Hyper (`des` : Humain +1 dé à toutes les attaques, Felfe +1 dé aux dégâts et aux soins magiques depuis R237 (12), lus dans le texte de la race) ;
 * préparé au Mode Hyper 100 % (prepare_cent), en plus le +10 du 100 % (et le cumul des postures : contexteDesSorts) ; jusqu'au lancer, à « Lâcher le
 * sort », à une nouvelle préparation ou à « Fin de combat » (R179), même après la fin du Mode Hyper. Le coût et les résistances, qui ne sont pas des
 * valeurs du sort préparé, restent ceux du moment. `prepare` : sortPrepare. { cent, sorts, soins, attaques (bonusDuModeHyperSurLesSorts), des:
 * { desAttaques, desSorts } }.
 */
export function modeHyperDuSortPrepare(regles, fiche, prepare = sortPrepare(regles, fiche)) {
  if (!prepare?.hyper) return null;
  const h = modeHyperDe(regles, fiche);
  const lus = h ? effetsLusDuModeHyper(regles, fiche, h) : null;
  return {
    cent: prepare.cent, ...bonusDuModeHyperSurLesSorts(regles, fiche, { cent: prepare.cent }),
    des: { desAttaques: lus ? deLaCible(lus, 'des_attaques') : [], desSorts: lus ? deLaCible(lus, 'des_sorts') : [] },
  };
}

/**
 * Ce qu'écrit un clic sur la case du Mode Hyper (`cle` 'mode_hyper') ou du Mode Hyper 100 % ('mode_hyper_100'), `coche` son nouvel état (décision R172) :
 * { mode_hyper?, mode_hyper_100?, mode_hyper_semaine?, caracteristiques? }, {} quand le clic ne change rien. Cocher le Mode Hyper demande qu'il soit débloqué et qu'il reste
 * une utilisation dans la semaine (« consommé à l'activation » : le compteur baisse d'un ; à 0, la case est grisée, comme une action épuisée) ; le
 * décocher décoche aussi le Mode Hyper 100 % (la base ne le fait pas d'elle-même : contrainte personnage_mode_hyper_100_avec_mode_hyper), sans rendre
 * l'utilisation. Le Mode Hyper 100 % ne se coche qu'avec le Mode Hyper actif et débloqué.
 * « les soigne si il en possède » (décision R528) : cocher ou décocher le Mode Hyper d'un personnage qui a cet effet écrit aussi `caracteristiques`, les croix
 * du joueur vidées (elles ne reviennent pas ; celles de l'armure ne sont pas enregistrées), seulement quand la fiche en porte.
 */
export function modeHyperApres(regles, fiche, cle, coche) {
  const h = modeHyperDe(regles, fiche);
  if (!h) return {};
  if (cle === 'mode_hyper') {
    const guerit = effetsLusDuModeHyper(regles, fiche, h).some((x) => x.cible === 'sans_croix' && x.guerit)
      && (fiche.caracteristiques ?? []).some((c) => entier(c.croix) > 0);
    const soins = guerit ? { caracteristiques: fiche.caracteristiques.map((c) => ({ ...c, croix: 0 })) } : {};
    if (!coche) return h.actif || entier(fiche.mode_hyper) || entier(fiche.mode_hyper_100) ? { mode_hyper: 0, mode_hyper_100: 0, ...(h.actif ? soins : {}) } : {};
    if (h.actif || !h.activable) return {};
    const reste = h.semaine ? h.semaine.restantes - 1 : null;
    return { mode_hyper: 1, mode_hyper_100: 0, ...(h.semaine ? { mode_hyper_semaine: reste >= h.semaine.max ? null : reste } : {}), ...soins };
  }
  if (cle === 'mode_hyper_100') {
    if (!coche) return entier(fiche.mode_hyper_100) ? { mode_hyper_100: 0 } : {};
    return h.cent.activable && !h.cent.actif ? { mode_hyper_100: 1 } : {};
  }
  return {};
}

/**
 * Le compteur « une fois par semaine » remonté (ou baissé) à la main de `ecart` (décision R172 : « ne remonte qu'à la main ») : { mode_hyper_semaine },
 * borné de 0 au maximum ; au maximum, NULL (migration 0084 : « remonter au maximum écrit NULL »). {} sans compteur.
 */
export function semaineDuModeHyperApres(regles, fiche, ecart) {
  const s = modeHyperDe(regles, fiche)?.semaine;
  if (!s) return {};
  const v = Math.min(s.max, Math.max(0, s.restantes + entier(ecart)));
  return { mode_hyper_semaine: v >= s.max ? null : v };
}

/**
 * Le Mode Hyper et le Mode Hyper 100 % que la fiche peut garder (décision R172) : décochés quand le niveau ne les débloque plus, le Mode Hyper 100 % sans le
 * Mode Hyper décoché aussi (la base le refuse : personnage_mode_hyper_100_avec_mode_hyper). { mode_hyper, mode_hyper_100 }.
 */
export function modeHyperValable(regles, fiche) {
  const h = modeHyperDe(regles, fiche);
  const mode_hyper = h?.debloque && entier(fiche.mode_hyper) === 1 ? 1 : 0;
  return { mode_hyper, mode_hyper_100: mode_hyper && h.cent.debloque && entier(fiche.mode_hyper_100) === 1 ? 1 : 0 };
}

/**
 * « 3 santé pour 1 chakra » manquant (décision R186 : « Tout point de chakra dépensé (de force) sous 0 ne coûte plus 2 santé mais 3! », qui remplace la
 * valeur de R18) : aucune table ne le porte.
 */
export const SANTE_PAR_CHAKRA_MANQUANT = 3;

/**
 * Payer `cout` chakra avec les jauges du moment (décisions R18, R186) : le chakra du moment paie ce qu'il peut, sans descendre sous 0 ; le chakra qui
 * manque se paie SANTE_PAR_CHAKRA_MANQUANT santé pour 1 chakra, la santé pouvant devenir négative (R171). Ce prix en santé ignore la barrière (R186 : « Si
 * c'est pas précisé ce prix de santé ignore la barrière ») : il est retiré de la santé directement, jamais par degatsALaBarriere, et la barrière n'est ni
 * lue ni écrite. { ecrit: { chakra_actuel, sante_actuelle? }, cout, chakra: { avant, apres }, sante: { avant, apres }, manque }.
 */
export function payerDuChakra(regles, fiche, cout, attributs = attributsDe(regles, fiche)) {
  const jauges = valeursDuMoment(regles, fiche, attributs);
  const chakra = jauges.find((j) => j.champ === 'chakra_actuel').valeur;
  const sante = jauges.find((j) => j.champ === 'sante_actuelle').valeur;
  const du = Math.max(0, Math.floor(entier(cout)));
  const pris = Math.min(du, Math.max(0, chakra));
  const manque = du - pris;
  const apres = { chakra: chakra - pris, sante: sante - manque * SANTE_PAR_CHAKRA_MANQUANT };
  return {
    // (la santé, seulement quand elle change)
    ecrit: { chakra_actuel: apres.chakra, ...(manque ? { sante_actuelle: apres.sante } : {}) },
    cout: du, chakra: { avant: chakra, apres: apres.chakra }, sante: { avant: sante, apres: apres.sante }, manque,
  };
}

/**
 * Le bouton « Tour de Mode Hyper » (décision R172 : « un tour de Mode Hyper retire 10 % du chakra maximum », Mode Hyper actif, pas en Mode Hyper 100 % :
 * « le chakra ne s'évapore plus ») : ⌊10 % du chakra maximum⌋ (R175 : 65 → 6), payé par payerDuChakra à la fin du tour du joueur (décision R200 (3) :
 * « Fin du tour du joueur ») ; le manque se paie en santé (R200 (3), R186). null hors de ce cas.
 */
export function tourDeModeHyper(regles, fiche, attributs = attributsDe(regles, fiche)) {
  const h = modeHyperDe(regles, fiche);
  if (!h?.actif || h.cent.actif || h.tour === null) return null;
  return { ...payerDuChakra(regles, fiche, Math.floor((attributs.chakra * h.tour) / 100), attributs), pourcent: h.tour };
}

/**
 * Le bouton « Fin du Mode Hyper 100 % » (décision R172 : « sortir du Mode Hyper 100 % consomme 75 % du chakra maximum (un coût, pas un retour du
 * chakra à 75 %) et ramène au Mode Hyper ») : ⌊75 % du chakra maximum⌋ (R175 : 65 → 48), payé par payerDuChakra (40 de chakra : 40 chakra et 24 santé, R186) ;
 * la case du Mode Hyper 100 % se décoche (`ecrit.mode_hyper_100` : 0), le Mode Hyper reste. null hors du Mode Hyper 100 %.
 */
export function finDuModeHyperCent(regles, fiche, attributs = attributsDe(regles, fiche)) {
  const h = modeHyperDe(regles, fiche);
  if (!h?.cent.actif || h.cent.sortie === null) return null;
  const r = payerDuChakra(regles, fiche, Math.floor((attributs.chakra * h.cent.sortie) / 100), attributs);
  return { ...r, ecrit: { ...r.ecrit, mode_hyper_100: 0 }, pourcent: h.cent.sortie };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Bâtons magiques (décision R101 ; demandes du propriétaire du 2026-10-17 : « pouvoir configurer correctement un "bâton magique" avec la magie et le
// niveau de ce dernier avant de pouvoir l'assigner à un emplacement de ceinture », « appliquer les effets passifs du bâton directement dans les cases
// concernées (coût des sorts, etc.) »). Règles de la page « Bâtons magiques » : « Ces objets peuvent être portés à la ceinture ou dans un emplacement
// d'arme pour que l'effet soit actif » (la fiche n'a pas d'emplacement d'arme pour eux : la ceinture seule), « Il n'est pas possible d'accumuler […] les
// mêmes effets même si c'est différents niveaux ou gemmes » ; réponse du propriétaire « Tous les sorts, le meilleur seul ».
// ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Ce qu'est une ligne du sac pour les bâtons magiques : { regle: false } pour le bâton à régler (« Bâton magique ») ; { regle: true, baton } pour un
 * bâton réglé (« Bâton magique Feu, niveau 2 ») ; null pour un autre objet.
 */
export function batonDuSac(regles, nom) {
  const n = String(nom ?? '').trim();
  if (!n) return null;
  if (n === regles.ceinture?.baton_a_regler) return { regle: false, baton: null };
  const baton = (regles.ceinture?.batons ?? []).find((b) => b.nom === n);
  return baton ? { regle: true, baton } : null;
}

/** Les magies qui ont des bâtons, dans l'ordre des règles, avec leurs niveaux : [{ id, nom, niveaux: [1, 2, 3] }]. */
export function magiesDesBatons(regles) {
  const parMagie = new Map();
  for (const b of regles.ceinture?.batons ?? []) {
    if (!parMagie.has(b.magie_id)) parMagie.set(b.magie_id, { id: b.magie_id, nom: b.magie, niveaux: [] });
    parMagie.get(b.magie_id).niveaux.push(b.niveau);
  }
  return [...parMagie.values()];
}

/** Le nom du bâton de cette magie et de ce niveau, ou null s'il n'existe pas. */
export function nomDuBaton(regles, magieId, niveau) {
  return (regles.ceinture?.batons ?? []).find((b) => b.magie_id === magieId && b.niveau === entier(niveau))?.nom ?? null;
}

/**
 * Les effets passifs des bâtons portés à la ceinture (décision R101) : { comptes: Map(cle → { valeur, baton, texte }), ecartes: [{ baton, texte, par }],
 * rappels: [{ baton, texte }] }. Deux bâtons au même effet (même `cle`, lib/ceinture-texte.mjs#effetsDeBaton) : le plus fort seul (la plus grande valeur
 * absolue ; à égalité, le premier emplacement), l'autre dans `ecartes`. `rappels` : ce que la fiche ne chiffre pas (invocation, malus d'esquive, une
 * ligne d'une autre écriture), rappelé sous les sorts.
 */
export function effetsDesBatons(regles, fiche) {
  const comptes = new Map();
  const ecartes = [];
  const rappels = [];
  const portes = [...(fiche.ceinture ?? [])].sort((a, b) => entier(a.rang) - entier(b.rang))
    .map((l) => batonDuSac(regles, l.nom)).filter((x) => x?.regle).map((x) => x.baton);
  for (const baton of portes) {
    for (const e of baton.effets ?? []) {
      if (!e.cle || e.cle === 'invocation' || e.cle === 'malus_esquive') {
        rappels.push({ baton, texte: e.texte });
        continue;
      }
      const deja = comptes.get(e.cle);
      if (!deja) comptes.set(e.cle, { valeur: e.valeur, baton, texte: e.texte });
      else if (Math.abs(e.valeur) > Math.abs(deja.valeur)) {
        ecartes.push({ baton: deja.baton, texte: deja.texte, par: baton });
        comptes.set(e.cle, { valeur: e.valeur, baton, texte: e.texte });
      } else ecartes.push({ baton, texte: e.texte, par: deja.baton });
    }
  }
  return { comptes, ecartes, rappels };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Le sort préparé (décision R115 ; présentation validée par le propriétaire le 2026-10-18 : « Le don niveau 1 (et son équivalent mage vert) permettrai de
// choisir le sort qui est préparé et de noter le résultat du jet de magie si réussi » ; « le sort même répété plusieurs fois (don lvl 20) se lance toujours
// avec les règles de postures du moment où il a été préparé ») : un des sorts de la fiche (personnage_sort.prepare, migration 0067), son jet de magie (un
// D100, `prepare_jet`) et la posture du moment où il a été préparé (`prepare_posture_id`) ; préparé en Mode Hyper ou au Mode Hyper 100 % (décision R172,
// question Q82 : `prepare_hyper`, `prepare_cent`, migration 0086), il garde ce qu'ils lui donnent (modeHyperDuSortPrepare) ; sa plage de réussite
// critique est celle de la préparation (décision R182 (4), Q91 : `prepare_critique`, migration 0089 : critiqueAlaPreparation).
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** Les bornes du jet de magie d'un sort préparé : un D100 (regles.sort_prepare, décision R115 ; personnage_sort.prepare_jet, de 1 à 100). { min, max }. */
export const jetDuSortPrepare = (regles) => ({ min: regles.sort_prepare.jet_min, max: regles.sort_prepare.jet_max });

/**
 * Les dons débloqués qui permettent de préparer un sort (décision R115 : « Préparation » du Mage Rouge, « Chargement » du Mage Vert, lus dans leur texte
 * par lib/sort-bonus-texte.mjs#preparationEcrite : regles.classes[].dons[].preparation), et les sorts qu'ils autorisent (« un sort d'attaque lvl1 ou
 * lvl2 » : ses types et ses NPM, réunis quand un bi-classé a les deux dons) ; null sans un tel don. { dons: [{ don, classe }], types, niveaux }.
 */
export function donDePreparation(regles, fiche) {
  const dons = donsAcquis(regles, fiche).flatMap((c) => c.dons.filter((d) => d.preparation).map((d) => ({ don: d, classe: c.classe })));
  if (!dons.length) return null;
  const union = (cle) => [...new Set(dons.flatMap((x) => x.don.preparation[cle]))];
  return { dons, types: union('types'), niveaux: union('niveaux').sort((a, b) => a - b) };
}

/** Les sorts de la fiche que le don autorise (un sort d'attaque, sort_type, du NPM 1 ou 2) : [{ index (dans fiche.sorts), ligne, sort }] ; vide sans le don. */
function sortsDuDon(regles, fiche, don) {
  if (!don) return [];
  return (fiche.sorts ?? []).map((ligne, index) => ({ index, ligne, sort: trouver(regles.sorts, ligne?.sort_id) }))
    .filter((x) => x.sort && don.niveaux.includes(x.sort.niveau) && don.types.some((t) => x.sort.types?.includes(t)));
}

/**
 * Vrai si le sort préparé `sort` est perdu par la posture du moment (décision R135, question Q41 : « Si le sort préparé est d'une magie différente de la
 * posture symbiose, il est perdu ») : la fiche est en Symbiose avec une magie (postureDuMoment, `symbiose.magie`), autre que celle du sort. Pas tant que
 * la magie de la Symbiose reste à choisir, ni avec le Potentiel Illimité inné, dont la Symbiose n'a pas de magie (décision R109).
 */
function perduEnSymbiose(regles, fiche, sort) {
  const magie = postureDuMoment(regles, fiche)?.symbiose?.magie ?? null;
  return Boolean(magie && sort && sort.magie_id !== magie.id);
}

/**
 * Les sorts que la liste du sort préparé propose (donDePreparation : un sort d'attaque, sort_type, du NPM 1 ou 2), dans l'ordre du tableau des sorts :
 * [{ index (dans fiche.sorts), ligne, sort }] ; vide sans le don. En Symbiose, pas ceux d'une autre magie que celle de la posture : préparés, ils
 * seraient perdus (décision R135 ; la magie que la Symbiose désactive en est une, décisions R100, R111).
 */
export function sortsAPreparer(regles, fiche, don = donDePreparation(regles, fiche)) {
  return sortsDuDon(regles, fiche, don).filter((x) => !perduEnSymbiose(regles, fiche, x.sort));
}

/**
 * Le sort préparé de la fiche (décision R115), ou null : sans don qui le permet (donDePreparation), sans sort marqué `prepare`, quand le sort marqué
 * n'est pas de ceux que le don autorise (il ne compte pas, et part à l'enregistrement : sortsAEnregistrer), ou quand la fiche est en Symbiose avec une
 * autre magie que la sienne (décision R135 : il est perdu, sortsApresLaSymbiose) ; une autre posture cochée depuis n'y change rien. { index, ligne, sort,
 * jet (1 à 100, ou null tant qu'il n'est pas noté), posture (la posture du moment de la préparation, ou null : aucune n'était cochée), hyper (préparé
 * en Mode Hyper, `prepare_hyper`), cent (préparé au Mode Hyper 100 %, `prepare_cent`, seulement avec `hyper` : décision R172), critique (le N de
 * « 1 à N », figé à la préparation, `prepare_critique` : décision R182 (4) ; null tant qu'il n'est pas noté, une fiche d'avant n'est jamais recalculée),
 * dons }.
 */
export function sortPrepare(regles, fiche) {
  const don = donDePreparation(regles, fiche);
  const index = (fiche.sorts ?? []).findIndex((l) => entier(l?.prepare) === 1);
  const choisi = index < 0 ? null : sortsDuDon(regles, fiche, don).find((x) => x.index === index);
  if (!choisi || perduEnSymbiose(regles, fiche, choisi.sort)) return null;
  const jet = choisi.ligne.prepare_jet;
  return {
    ...choisi, dons: don.dons,
    jet: jet === null || jet === undefined || jet === '' ? null : borner(jet, jetDuSortPrepare(regles).min, jetDuSortPrepare(regles).max),
    posture: trouver(regles.postures ?? [], choisi.ligne.prepare_posture_id),
    hyper: entier(choisi.ligne.prepare_hyper) === 1,
    cent: entier(choisi.ligne.prepare_hyper) === 1 && entier(choisi.ligne.prepare_cent) === 1,
    critique: critiqueNotee(choisi.ligne.prepare_critique),
  };
}

/** La plage figée notée sur la ligne du sort préparé (`prepare_critique`), un entier, ou null (absente, vide ou illisible). */
const critiqueNotee = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.trunc(Number(v)));

/**
 * La plage de réussite critique figée à la préparation d'un sort (décision R182 (4), Q91 : « c'est le critique au moment de la préparation qui va taper
 * quand le sort est relaché ») : le N de « 1 à N » de la compétence `regles.sort_prepare.competence_id` (Concentration : les mages rouge et vert lancent
 * leurs sorts avec elle), calculé à cet instant (critiqueDe par competencesDe : la posture cochée, le score du moment, le Mode Hyper et le Mode Hyper
 * 100 % du moment, les sources permanentes de R180) ; null quand la compétence n'a pas de critique (deux croix, R19).
 */
export function critiqueAlaPreparation(regles, fiche) {
  return competencesDe(regles, fiche).find((k) => k.id === regles.sort_prepare.competence_id)?.critique?.plage ?? null;
}

/** Le texte de la plage figée du bloc « Sort préparé » (décision R182 (4), sans verdict sur le jet noté), ou null sans plage notée. `prepare` : sortPrepare. */
export function texteDuCritiquePrepare(prepare) {
  return prepare?.critique === null || prepare?.critique === undefined ? null : `Réussite critique : 1 à ${prepare.critique} (figée à la préparation)`;
}

/**
 * Une ligne de sort qui n'est pas le sort préparé : ni marque, ni jet, ni posture, ni Mode Hyper, ni plage de critique figée (la base les refuse hors du
 * sort préparé : CHECK de personnage_sort ; contraintes personnage_sort_prepare_hyper_avec_prepare et personnage_sort_prepare_cent_avec_prepare_hyper,
 * migration 0086 ; personnage_sort_prepare_critique_avec_prepare, migration 0089).
 */
const nonPrepare = (ligne) => ({ ...ligne, prepare: 0, prepare_jet: null, prepare_posture_id: null, prepare_hyper: 0, prepare_cent: 0, prepare_critique: null });

/**
 * Les sorts de la fiche quand l'emplacement `index` du tableau des sorts reçoit le sort `sortId` : vide (`sortId` absent), la ligne part ; un autre
 * sort sur une ligne existante, il la prend à 0 NM, ou à 1 quand l'entraînement note son livre (décisions R118, R169 : « Une fois le sort repris, le NM
 * est automatiquement réactivé »), sans la préparation de l'ancien (décision R115 : le sort préparé est un sort, pas un emplacement) ; un emplacement
 * libre, une ligne de plus. Le livre d'un sort qui quitte la liste reste noté, en attente (R169). Une nouvelle liste, la fiche n'est pas touchée.
 */
export function sortsApresChoixDEmplacement(fiche, index, sortId) {
  const sorts = [...(fiche.sorts ?? [])];
  const nm = aUnLivre(fiche, sortId) ? 1 : 0;
  if (!sortId) sorts.splice(index, 1);
  else if (sorts[index]) sorts[index] = { ...nonPrepare(sorts[index]), sort_id: sortId, niveau_maitrise: nm };
  else sorts.push({ sort_id: sortId, rang: sorts.length + 1, niveau_maitrise: nm });
  return sorts;
}

/**
 * Les sorts de la fiche quand on prépare le sort `sortId` (décision R115) : lui seul est marqué, avec la posture cochée à cet instant (personnage.posture_id,
 * « la posture du moment où il a été préparé » ; null sans posture) et l'état du Mode Hyper à cet instant (décision R172 : `prepare_hyper` si le Mode
 * Hyper est actif, débloqué et coché, `prepare_cent` si le Mode Hyper 100 % l'est : modeHyperDe) et la plage de réussite critique de cet instant
 * (décision R182 (4) : `prepare_critique`, critiqueAlaPreparation), son jet effacé (à noter : noterLeJet) ; les autres ne le sont plus. Sans `sortId`
 * (« Lâcher le sort »), aucun ne l'est : marque, jet, posture, Mode Hyper et plage remis à zéro.
 */
export function sortsApresPreparation(regles, fiche, sortId) {
  const posture = trouver(regles.postures ?? [], fiche.posture_id)?.id ?? null;
  const h = modeHyperDe(regles, fiche);
  const hyper = h?.actif ? 1 : 0;
  const cent = hyper && h.cent.actif ? 1 : 0;
  const critique = sortId ? critiqueAlaPreparation(regles, fiche) : null;
  return (fiche.sorts ?? []).map((l) => (sortId && l.sort_id === sortId
    ? { ...l, prepare: 1, prepare_jet: null, prepare_posture_id: posture, prepare_hyper: hyper, prepare_cent: cent, prepare_critique: critique } : nonPrepare(l)));
}

/**
 * Le nom de la magie que la Symbiose désactive quand `sort` en est (décisions R100, R111 : en Symbiose avec deux magies, l'autre est inactive), sinon null ;
 * `posture` : celle de postureDuMoment. Grise le sort dans « Préparer les sorts » et dans sa tuile (sortDuMoment, `inactif`).
 */
export function magieInactiveDuSort(posture, sort) {
  const inactive = posture?.symbiose?.inactive ?? null;
  return inactive && sort && inactive.id === sort.magie_id ? inactive.nom : null;
}

/**
 * Les sorts de la fiche après un changement de posture ou de magie de la Symbiose (décision R135 : « Si le sort préparé est d'une magie différente de la
 * posture symbiose, il est perdu ») : en Symbiose avec une autre magie que celle du sort préparé, la préparation est lâchée (marque, jet et posture remis
 * à zéro, comme « Lâcher le sort ») et ne revient pas quand la posture change de nouveau ; sinon la liste telle quelle (le même tableau).
 */
export function sortsApresLaSymbiose(regles, fiche) {
  const sorts = fiche.sorts ?? [];
  const marque = sorts.find((l) => entier(l?.prepare) === 1);
  if (!marque || !perduEnSymbiose(regles, fiche, trouver(regles.sorts, marque.sort_id))) return sorts;
  return sorts.map(nonPrepare);
}

/**
 * Les sorts de la fiche avec le jet de magie du sort préparé noté (`saisie` bornée de 1 à 100 : jetDuSortPrepare ; vide ou illisible : effacé, « si
 * réussi ») ; inchangés sans sort préparé.
 */
export function sortsApresLeJet(regles, fiche, saisie) {
  const { min, max } = jetDuSortPrepare(regles);
  const jet = String(saisie ?? '').trim() === '' ? null : borner(saisie, min, max);
  return (fiche.sorts ?? []).map((l) => (entier(l?.prepare) === 1 ? { ...l, prepare_jet: jet } : l));
}

/**
 * Les sorts à enregistrer (page, fiche en tableur) : rangés dans l'ordre (rang 1, 2…) ; le sort préparé (sortPrepare) garde sa marque, son jet, sa
 * posture, son Mode Hyper (R172) et sa plage de critique figée (R182), tous les autres ne les ont pas — une préparation que le don ne permet plus (classe changée, sort retiré, sort d'un autre type ou NPM) part.
 */
export function sortsAEnregistrer(regles, fiche) {
  const prepare = sortPrepare(regles, fiche);
  return (fiche.sorts ?? []).map((s, i) => {
    if (prepare?.index !== i) return { ...nonPrepare(s), rang: i + 1 };
    return {
      ...s, rang: i + 1, prepare: 1, prepare_jet: prepare.jet, prepare_posture_id: prepare.posture?.id ?? null,
      prepare_hyper: prepare.hyper ? 1 : 0, prepare_cent: prepare.cent ? 1 : 0, prepare_critique: prepare.critique,
    };
  });
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Les sorts du moment (décision R102 ; demande du propriétaire du 2026-10-17 : « Le coût devrait être mis à jour automatiquement en fonction des bonus […]
// le calcul des dégâts de chaque sort (s'ils en font) à jour avec différents passifs de classe, d'équipement, d'accessoire etc. et de posture choisie »).
// ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Les dés dans l'ordre des crans. Une montée s'arrête au D12 (décision R252 : « La limite d'augmentation de la nature des dé est de maximum D12 »), quelle
 * que soit la source (posture Focus, accessoire, don, capacité) ; le D20 reste dans l'échelle pour les baisses seules (un D20 moins un cran est un D12,
 * décision R252 (3) : les baisses ne changent pas) et parce qu'un dé écrit D20 reste D20.
 */
export const CRANS_DES_DES = Object.freeze([4, 6, 8, 10, 12, 20]);

/** Le plus grand dé qu'une montée atteint (décision R252) : le D12. */
export const DE_MAXIMUM_D_UNE_MONTEE = 12;

/**
 * Le dé `faces` monté (`crans` > 0) ou descendu (`crans` < 0) de `crans` crans. Une montée s'arrête au D12 (R252 (1) : un D12 monté reste D12, un D10
 * monté de deux crans devient D12) ; un dé qui est déjà D20 de nature reste D20 qu'on le monte ou non (R252 (2) : la limite porte sur l'augmentation, pas
 * sur les dés écrits). Une baisse part de l'échelle entière (D20 → D12, R252 (3)) et ne descend pas sous le D4. Un dé hors de l'échelle ne change pas.
 */
export function deMonte(faces, crans) {
  const i = CRANS_DES_DES.indexOf(entier(faces));
  if (i < 0 || !crans) return faces;
  if (crans > 0) {
    const plafond = CRANS_DES_DES.indexOf(DE_MAXIMUM_D_UNE_MONTEE);
    return i >= plafond ? faces : CRANS_DES_DES[Math.min(i + crans, plafond)];
  }
  return CRANS_DES_DES[Math.max(0, i + crans)];
}

const ECRITURE_DES_DEGATS = /^(soigne\s+)?(?:(\d+)\s*d\s*(\d+))?\s*(?:\+\s*(\d+)|(\d+))?\s*((?:de\s+)?(?:d[ée]g[âa]ts?|soins?))?(\s+(?:d['’]acide|sonores?))?(\s*(?:\/\s*tour|par tour))?\s*\.?$/i;

/**
 * La valeur d'un D/S de sort au NM du sort (lib/sort-maitrise.mjs#valeurAuNm), quand elle se lit sans ambiguïté — « 3d6 dégâts », « 8d6 + 35 dégâts »,
 * « 23 dégâts », « 2d6 soin », « Soigne 6d6 + 7 », « 6d6 + 30 soin », suivies au plus d'une précision qui ne change pas la valeur (« d'acide »,
 * « sonores ») ou d'une période (« /tour », « par tour » : `parTour`) — ; null sinon (« +8 dégâts », « X dégâts », « Vole 4d10 chakra », « 2d6 cr »…).
 * { nature: 'degats' | 'soin', nombre (0 sans dés), faces, fixe, prefixe (« Soigne » ou ''), suite (ce qui suit, tel qu'écrit), parTour }.
 */
export function lireDegatsDeSort(texte) {
  const m = ECRITURE_DES_DEGATS.exec(String(texte ?? '').trim());
  if (!m) return null;
  const [, soigne, nombre, faces, plus, seul, mot, precision = '', periode = ''] = m;
  if (!nombre && !seul) return null;
  if (seul && nombre) return null;          // « 3d6 4 dégâts » : pas une écriture connue
  if (plus && !nombre) return null;
  if (!soigne && !mot) return null;
  return {
    nature: soigne || /soin/i.test(mot ?? '') ? 'soin' : 'degats', nombre: nombre ? Number(nombre) : 0, faces: faces ? Number(faces) : null,
    fixe: Number(plus ?? seul ?? 0), prefixe: soigne ? soigne.trim().replace(/^s/, 'S') : '', suite: `${mot ?? ''}${precision}${periode}`.trim(),
    parTour: Boolean(periode),
  };
}

/**
 * L'écriture d'une valeur lue (lireDegatsDeSort) après ses changements : « 3d8 + 39 dégâts », « 2d6 − 2 dégâts » (un bonus négatif, d'un accessoire
 * maudit), « 40 dégâts », « Soigne 6d6 + 7 » ; une valeur sans dés n'est jamais négative.
 */
export function ecrireDegatsDeSort(v) {
  const des = v.nombre ? `${v.nombre}d${v.faces}` : '';
  const fixe = des ? v.fixe : Math.max(0, v.fixe);
  const valeur = des && fixe ? `${des} ${fixe > 0 ? '+' : '−'} ${Math.abs(fixe)}` : des || String(fixe);
  return [v.prefixe, valeur, v.suite].filter(Boolean).join(' ');
}

/**
 * Vrai si les sorts visés par un bonus écrit (lib/sort-bonus-texte.mjs : { tous | attaque | soin | innee | magies, types? | mots_cles }, prepare?) comprennent
 * ce sort ; `types` restreint aux sorts de ces types (« Les sorts de placement du Vent ») ; `mots_cles` : les sorts qui portent l'une de ces étiquettes
 * (regles.sorts[].mots_cles : « les sorts "grenades" », décision R114), jamais un sort par son nom ; `prepare` (décision R115) : vrai, le sort préparé
 * seulement (`estPrepare`) ; faux, tous les autres.
 */
function viseLeSort(vises, sort, fiche, portee, estPrepare = false) {
  if (!vises) return false;
  if (vises.sauf_soi_meme && /^soi-m[êe]me$/i.test(String(portee ?? '').trim())) return false;
  if (vises.types && !vises.types.some((t) => sort.types?.includes(t))) return false;
  if (vises.prepare !== undefined && Boolean(vises.prepare) !== Boolean(estPrepare)) return false;
  return Boolean(vises.tous || (vises.attaque && sort.types?.includes('attaque')) || (vises.soin && sort.types?.includes('soin'))
    || (vises.innee && sort.magie_id === fiche.magie_innee_id) || vises.magies?.includes(sort.magie_id) || (vises.types && !vises.magies && !vises.innee)
    || vises.mots_cles?.some((m) => sort.mots_cles?.includes(m)));
}

/**
 * Les bonus de sorts écrits qui valent pour ce personnage (décision R102) : ceux des dons de classe débloqués et des entrées obtenues par les dons « Variable »
 * du Mage Bleu (« Force solaire » : décision R505, donsDeClasseComptes), des dons de race de son ethnie et de l'armure élémentaire portée (décision R165), chacun
 * avec son nom. [{ nom, cible, valeur | parNpm | base/pas/niveaux, vises, raison?, posture?, niveau? }] — `niveau` :
 * celui d'une progression « base + pas × ⌊niveau ÷ niveaux⌋ » (décision R110) : le niveau de la classe pour un don de classe (« 3+x […] x = +2/6
 * niveaux »), sauf s'il écrit « niveaux globaux » ; le niveau global pour un don de race ou d'ethnie.
 */
export function bonusDeSortsDuPersonnage(regles, fiche) {
  const bonus = [];
  const global = niveauGlobal(regles, fiche.xp);
  // un don qui a ses dégâts ou sa portée de sorts en données n'est plus lu dans son texte pour eux (R502)
  const lus = (don) => (don.sorts ?? []).filter((b) => !(b.cible === 'degats' && aUnBonus(don, 'degats_sorts')) && !(b.cible === 'portee' && aUnBonus(don, 'portee_sorts')));
  for (const { don, nom, niveau } of donsDeClasseComptes(regles, fiche)) {
    for (const b of lus(don)) bonus.push({ ...b, nom, niveau: b.niveauGlobal ? global : niveau });
  }
  for (const d of donsDeRace(regles, fiche).dons) for (const b of lus(d)) bonus.push({ ...b, nom: d.nom ?? d.etiquette ?? 'Don de race', niveau: global });
  // l'armure élémentaire portée (décision R165 : l'armure de la fiche) : ses bonus comptent (R102). Elle a six parties : R158 (armure à cran uni cassée) ne
  // la vise pas, mais R413 : incomplète (une partie à 0), seuls son AP, son AM et sa solidité comptent, donc aucun bonus de sorts
  const element = armureElementaireIncomplete(regles, fiche) ? null : trouver(regles.armures_elementaires ?? [], fiche.armure_elementaire_id);
  for (const b of element?.sorts ?? []) bonus.push({ ...b, nom: `${element.nom} (armure élémentaire)` });
  return bonus;
}

/**
 * Ce qui vaut pour tous les sorts de la fiche (sortDuMoment), calculé une fois : la posture du moment, les bâtons à la ceinture, les bonus écrits des
 * dons et de l'armure élémentaire, les effets des accessoires, le Mode Hyper actif (modeHyperDuMoment) ; le sort préparé (décision R115 : sortPrepare) et la posture de sa préparation, à
 * laquelle il se calcule (`prepare` : { sort_id, posture (postureDuMoment à la posture enregistrée, null sans posture ; pour un sort préparé au Mode
 * Hyper 100 %, le cumul des postures, décision R172), modeHyper (ce qu'il garde du Mode Hyper de sa préparation :
 * modeHyperDuSortPrepare, null préparé hors Mode Hyper) }, null sans sort préparé). La posture est figée (décision R179) : celle de la préparation, ou
 * le cumul des postures s'il a été préparé au Mode Hyper 100 % ; le 100 % du moment ne la change pas.
 */
export function contexteDesSorts(regles, fiche) {
  const prepare = sortPrepare(regles, fiche);
  const attributs = attributsDe(regles, fiche);
  const permanents = bonusDesDons(regles, fiche);
  const posturePreparee = prepare && postureDuMoment(regles, { ...fiche, posture_id: prepare.posture?.id ?? null }, { cent: prepare.cent });
  return {
    // les bonus chiffrés des dons : permanents (R502) et du moment (R509)
    dons: [...permanents, ...attributs.donsDuMoment],
    posture: postureDuMoment(regles, fiche), batons: effetsDesBatons(regles, fiche), ecrits: bonusDeSortsDuPersonnage(regles, fiche),
    prepare: prepare && {
      sort_id: prepare.sort.id,
      posture: posturePreparee,
      // la santé et le chakra sont ceux du moment (rien n'en est gardé à la préparation) ; la posture, celle de la préparation
      dons: [...permanents, ...bonusDuMoment(regles, fiche, attributs, posturePreparee)],
      // (figée : au Mode Hyper 100 % seulement s'il y a été préparé, jamais par le 100 % du moment, R179)
      modeHyper: modeHyperDuSortPrepare(regles, fiche, prepare),
    },
    accessoires: effetsDesAccessoires(regles, fiche).filter((e) => e.valeur && !e.aChoisir),
    // le chakra maximum du personnage, pour un coût qui en est un pourcentage (décision R106)
    chakraMax: attributs.chakra,
    // le Mode Hyper actif (décision R172), null sinon
    modeHyper: modeHyperDuMoment(regles, fiche),
  };
}

/** Un coût secondaire qui est un pourcentage du chakra maximum (décision R106 : « 25% Chakra maximum ») : le pourcentage, ou null. */
const POURCENT_DU_CHAKRA_MAX = /^(\d+)\s?% chakra maximum$/i;

/**
 * Sorts dont le coût par unité change avec le NM (décision R129, en attente du propriétaire) : Échange, « 2CK = 1BA (3CK = 2BA/3NM) » ; multiplier
 * « 2 » par le nombre de barrières serait faux à 3 NM. Pas de multiplicateur pour eux.
 */
const TAUX_SELON_LE_NM = new Set(['magies/magie-de-larcane#sort:echange']);

/**
 * Le multiplicateur du coût d'un sort, pour « les sorts qui peuvent augmenter leur coût en fonction de l'utilisation » (décision R129) : son coût
 * secondaire écrit un coût par unité (décision R106 : « Par NPM de la créature invoquée », « Par NPM de la créature sacrifiée », « Pour 1 dégât
 * supplémentaire », « Par taille créée », « Par personne », « Par clone », « Par zone de 3x3 »… : lecture de Claude de la phrase du propriétaire),
 * pas une durée (« Par tour », « Par tour et par cible », « Par jour » : la canalisation, payée à chaque tour) ni un taux qui change avec le NM
 * (TAUX_SELON_LE_NM). Rend { unite (le texte écrit, jusqu'au premier point), creature (le NPM d'une créature, invoquée ou sacrifiée), npm (une
 * créature invoquée : le sort est surchargé à ce NPM, qui est alors son niveau de puissance pour Économe ; pas une créature sacrifiée, dont le
 * sort garde le sien) } ou null. Un coût qui monte à chaque unité (coutProgressif, décision R248 : Projectile arcanique, « 4/projectile » et « +1 au
 * coût de chaque projectile supplémentaire ») rend en plus `progressif` : { pas }.
 */
export function multiplicateurDuCout(sort) {
  const m = /^(?:par|pour 1)\s+([^.]+)/i.exec(String(sort?.cout_secondaire ?? '').trim());
  if (!m) return coutProgressif(sort);
  if (/^(?:tour|jour)\b/i.test(m[1]) || TAUX_SELON_LE_NM.has(sort.id)) return null;
  const creature = /^NPM de la créature\b/i.test(m[1]);
  return { unite: m[0].trim(), creature, npm: creature && /^NPM de la créature invoquée\b/i.test(m[1]) };
}

/**
 * Un coût qui monte à chaque unité (décision R248, Projectile arcanique ; texte de R251) : le coût écrit « N/<unité> » (« 4/projectile ») et le coût
 * secondaire « +K au coût de chaque <unité> supplémentaire » (« +1 au coût de chaque projectile supplémentaire. »), de la même unité ; lus dans les
 * règles, jamais par l'identifiant du sort. Rend { unite (l'unité écrite), creature: false, npm: false, progressif: { pas (K) } } ou null (une autre
 * unité dans le coût secondaire : rien n'est deviné).
 */
const COUT_PAR_UNITE = /^(\d+)\s*\/\s*([^\s+()\d][^\s+()]*)/;
const COUT_QUI_MONTE = /^\+\s*(\d+)\s+au coût de chaque\s+(.+?)\s+supplémentaires?\s*\.?$/i;
function coutProgressif(sort) {
  const coutEcrit = COUT_PAR_UNITE.exec(String(sort?.cout ?? '').trim());
  const monte = COUT_QUI_MONTE.exec(String(sort?.cout_secondaire ?? '').trim());
  if (!coutEcrit || !monte || coutEcrit[2].toLowerCase() !== monte[2].toLowerCase()) return null;
  return { unite: coutEcrit[2], creature: false, npm: false, progressif: { pas: Number(monte[1]) } };
}

/**
 * Le coût de `n` unités quand le coût monte à chaque unité (décision R248) : `base` pour la première, puis `base + pas`, `base + 2 × pas`…, soit
 * n × base + pas × n × (n − 1) / 2 (4 + 5 + … : 4, 9, 15… ; dix projectiles : 85).
 */
export const coutProgressifDe = (base, pas, n) => base * n + (pas * n * (n - 1)) / 2;

/** « 30 chakra maximum en 1 fois » (remarque de Charge d'énergie ; une balise du glossaire tolérée sur « chakra ») : le chakra maximum, ou null. */
const CHAKRA_MAX_EN_UNE_FOIS = /(\d+)\s*(?:\{\{chakra(?:\|[^}]*)?\}\}|chakra)\s+maximum en 1 fois/i;
/** Le plus grand multiplicateur d'un sort sans autre borne : une borne de saisie, comme les quantités du sac. */
const FOIS_MAX = 99;

/**
 * Les bornes du multiplicateur du coût d'un sort (décision R129), ou null sans multiplicateur : au moins 1 ; le NPM d'une créature jusqu'au NPM
 * du niveau du personnage (npmMax : la puissance du niveau, pas le plafond des sorts de R188 (2) ; texte des invocations : « Avoir le bon niveau de
 * puissance magique permet d'avoir des invocations plus puissantes […] seuls les utilisateurs d'une seule magie peuvent invoquer les créatures
 * NPM 5 ») ; un sort dont la remarque écrit un chakra
 * maximum en une fois (Charge d'énergie, « 30 chakra maximum en 1 fois », que le propriétaire reprend : « Chargé au maximum 30 chakra »), jusqu'à ce
 * maximum divisé par son coût ; sinon FOIS_MAX.
 */
export function bornesDuMultiplicateur(regles, fiche, sort) {
  const m = multiplicateurDuCout(sort);
  if (!m) return null;
  if (m.creature) return { min: 1, max: Math.max(1, npmMax(regles, fiche)) };
  const plafond = CHAKRA_MAX_EN_UNE_FOIS.exec(String(sort.remarque ?? ''));
  const cout = /^\d+/.exec(String(sort.cout ?? '').trim());
  return { min: 1, max: plafond && cout && Number(cout[0]) > 0 ? Math.max(1, Math.floor(Number(plafond[1]) / Number(cout[0]))) : FOIS_MAX };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Invocations (décision R130, demandes du propriétaire du 2026-10-18 : « avoir la liste des invocations possibles pour les sorts qui invoquent des
// créatures », « Toutes, les miennes d'abord ») : regles.invocations (lib/fiche-regles.mjs) ; les valeurs d'une créature à son NPM : lib/creature-npm.mjs.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Les créatures qu'un sort invoque (« Appel aux golems », « Animation de mort », « Marionnette de l'ombre ») : { invocation, miennes, autres, raison } ;
 * null pour un autre sort. Toutes, celles à la portée du personnage d'abord (`miennes`), dans l'ordre du classeur. Le texte des invocations : « Pour
 * pouvoir invoquer un golem double-magie, il faut posséder une seconde magie ou alors être à proximité d'un allié », « le potentiel illimité ne peut pas
 * faire d'invocation double élément tout seul » : à sa portée, la combinaison mono et celle de sa seconde magie (l'innée ou l'acquise qui n'est pas celle du
 * sort, jamais le Potentiel Illimité) ; deux fois la magie du sort (« Terre + Terre ») demande l'aide d'un allié (`raison` : 'allie'). Une marionnette (une
 * créature par NPM, décision R53) est à sa portée jusqu'au NPM du niveau (npmMax : la puissance du niveau, pas le plafond des sorts de R188 (2) ;
 * `raison` : 'npm').
 */
export function creaturesDuSort(regles, fiche, sort) {
  const invocation = (regles.invocations ?? []).find((i) => i.sort_id === sort?.id);
  if (!invocation) return null;
  const seconde = [fiche.magie_innee_id, fiche.magie_acquise_id].filter((m) => m && m !== sort.magie_id && m !== POTENTIEL_ILLIMITE);
  const max = npmMax(regles, fiche);
  const parNpm = invocation.creatures.some((c) => c.npm !== null);
  const aSaPortee = (c) => (c.npm !== null
    ? c.npm <= max
    : c.magies.length === 1 || (c.magies.length === 2 && c.magies[1] !== sort.magie_id && seconde.includes(c.magies[1])));
  return { invocation, miennes: invocation.creatures.filter(aSaPortee), autres: invocation.creatures.filter((c) => !aSaPortee(c)), raison: parNpm ? 'npm' : 'allie' };
}

/**
 * Ce que donne un sort qui sacrifie une invocation, selon l'invocation sacrifiée : { type: 'effets', lignes: [{ creature, libelle, texte }] } pour un effet
 * écrit sur la carte de la créature (« Effet "Manteau noir" » des marionnettes : creature_effet.sort_id) ; null pour un autre sort. Le tableau « Amélioration
 * cadavérique » (type 'tableau') est retiré avec sa table (R237 (7), migration 0117).
 */
export function sacrificeDuSort(regles, sortId) {
  const effets = (regles.invocations ?? []).flatMap((i) => i.creatures.flatMap((c) => c.effets.filter((e) => e.sort_id === sortId)
    .map((e) => ({ creature: c, libelle: e.libelle, texte: e.texte }))));
  return effets.length ? { type: 'effets', lignes: effets } : null;
}

/**
 * Un sort de la fiche à son moment (décision R102) : `auNm` = ses valeurs au NM du sort, telles que la page les lit (lib/sort-maitrise.mjs#valeurAuNm :
 * { cout, portee, dsb, effets }) ; `contexte` : contexteDesSorts ; `fois` : le multiplicateur du coût, pour un sort dont le coût augmente avec
 * l'utilisation (multiplicateurDuCout ; 1 par défaut). Rend { inactif (la magie que la Symbiose désactive : son nom), cout: { texte, detail,
 * corruption, calcule, fois }, portee: { texte, detail }, dsb: { texte, detail, diviseur, lu }, effets: { texte, detail }, nonComptes: [{ nom, valeur,
 * raison, cible }], rappels: [{ nom, texte }], prepare (le sort préparé, décision R115), posture (celle à laquelle il se calcule, ou null) } ;
 * `detail` : [{ nom, valeur }] ; `cible` d'un bonus non compté : 'cout', 'portee', 'dsb'. Le sort préparé (contexte.prepare) se calcule à la posture
 * du moment de sa préparation, tout le reste à la posture cochée ; « Charge lente… » ne vise que lui, « … ou rapide » tous les autres
 * (lib/sort-bonus-texte.mjs, `prepare`).
 * - Coût (« Le coût en chakra »), seulement un nombre ou « N + autre chose » (la part en chakra) : réductions des dons (« réduits de 4 » pour les magies
 *   nommées, Économe : son NPM), du bâton (« Coût sort −N ») ; réduit, jamais moins de 1 (réponse « Jamais moins de 1 » ; un coût écrit 0 reste 0, ses
 *   réductions non comptées : le sort ne consomme pas de chakra, décision R106). Un
 *   coût « N/A » dont le coût secondaire est un pourcentage du chakra maximum (« 25% Chakra maximum ») est ce pourcentage du chakra du personnage,
 *   arrondi à l'inférieur comme la barrière qu'on en tire (décision R106 : « sur la fiche de personnage, on donnera directement la valeur calculée » ;
 *   `cout.calcule` : { pourcent, chakra, valeur }), puis réduit comme les autres. Un
 *   sort de la Corruption se lance aussi avec la corruption : 2 × le coût réduit − « Coût corruption −N » du bâton (réponse « 2 × coût réduit − bâton »),
 *   au moins 1 (un coût, comme ci-dessus), sauf un coût écrit « 0 » (le sort ne consomme que son coût secondaire : « 50% corruption », R106). Un coût
 *   par unité (multiplicateurDuCout, borné : bornesDuMultiplicateur) est multiplié d'abord, puis réduit (décision R129 : les réductions de chakra
 *   s'appliquent après la multiplication du prix) ; surchargé au NPM d'une créature invoquée, le sort a ce niveau de puissance pour Économe
 *   (exemple du propriétaire : 20 − 3 pour le bâton − 4 pour Économe = 13 au NPM 4), sinon le sien (Charge d'énergie chargée à 30 : 30 − 3 − 1) :
 *   `cout.fois` { n, unite, base, npm, economeAuNpm (Économe a compté le NPM de la créature), max } ; un coût qui monte à chaque unité (décision R248,
 *   Projectile arcanique : « 4/projectile », « +1 au coût de chaque projectile supplémentaire ») vaut 4 + 5 + 6… pour n unités (coutProgressifDe : 4, 9,
 *   15…, 85 pour dix), puis les réductions s'appliquent au total ; `cout.fois.progressif` { pas, total } (le total avant réductions) ;
 * - Portée, seulement un nombre : accessoires, dons, bâton ;
 * - Dégâts (lireDegatsDeSort ; une valeur « par tour » comme une autre, ses bonus à chaque tour : décision R113, « 3d6 dégâts par tour » avec +5 →
 *   « 3d6 + 5 dégâts par tour », la période écrite après la valeur) : les dés montés d'un cran par la posture Focus et l'accessoire « Augmente le dé
 *   de dégâts des sorts » ; un dé au maximum par accessoire (sauf en Offensif) ; les bonus fixes des dons, des accessoires (« Dégâts magie », sorts
 *   d'attaque), du bâton (« Dégâts sort »), de l'armure élémentaire, de la Symbiose (sa magie ; tous les sorts du Potentiel Illimité : R109) ; en Offensif, le maximum (« 6 D6+4 devient alors 40 ») ;
 *   en Défensif, ÷ 2 (`diviseur`). Un accessoire maudit fait le contraire (R54) : un cran de moins, un dé au minimum, un bonus retiré.
 *   Un sort dont aucun type n'est « Attaque » (`sort.attaque` faux) garde ses dégâts écrits, à son NM (décision R500) : ni bonus fixe (Mode Hyper, 100 %,
 *   Symbiose, dons, bâton, armure élémentaire, accessoire « Dégâts magie ») ni dé de race, tous dits non comptés (`pas_attaque`) ; les crans de dé, le
 *   dé au maximum d'un accessoire, Offensif et le diviseur restent ;
 * - Soin : les dés montés par Focus et par le don qui l'écrit, un dé de plus (accessoire « Augmente de 1d les soins magiques »), les bonus fixes des
 *   dons, du bâton (« Soin magique »), de la Symbiose ;
 * - Amplification : « +N dégâts » + les bonus écrits pour une étiquette du sort (« ... Brutale » : +2 aux sorts fer en Focus, décision R164) + « Sort qui
 *   amplifie dégâts » du bâton ; « +NAM », « +NAP » + « ampli am / ap » du bâton ; protection : « −N dégâts »
 *   (D/S) et « Bloque N dégâts » (effets) + « protection = +N dégâts bloqués » du bâton (réponse « Compter où c'est chiffré ») ;
 * - Un bonus qui viserait un D/S qui ne se lit pas est dit non compté.
 */
export function sortDuMoment(regles, fiche, sort, auNm, contexte = contexteDesSorts(regles, fiche), { fois = 1 } = {}) {
  const { batons, ecrits, accessoires } = contexte;
  const hyper = contexte.modeHyper ?? null;
  // le sort préparé se calcule à la posture du moment où il a été préparé (décision R115 : « préparé en posture offensive, fera les dégâts maximals, même si
  // l'attaque physique a lieu en posture défensive ») ; les autres, à la posture cochée
  const estPrepare = Boolean(contexte.prepare) && contexte.prepare.sort_id === sort.id;
  const posture = estPrepare ? contexte.prepare.posture : contexte.posture;
  // le sort préparé est figé à sa préparation (décisions R172, R179) : du Mode Hyper, ses dégâts et ses soins ne reçoivent que ce qu'il avait alors
  // (modeHyperDuSortPrepare : +15 ou +7, dé de race, +10 au 100 %), jamais celui du moment ; préparé hors Mode Hyper, rien (Q85 : « Non : 2d6+5 »)
  const fige = estPrepare ? contexte.prepare.modeHyper ?? null : null;
  const modeHyperAuLancer = estPrepare ? null : hyper;
  const nonComptes = [];
  const rappels = [];
  const v = lireDegatsDeSort(auNm.dsb);
  // des dégâts écrits sur un sort qui n'est pas une attaque : aucun bonus de dégâts ne s'y ajoute (décision R500)
  const horsAttaque = v?.nature === 'degats' && !sort.attaque;
  const symbiose = posture?.symbiose ?? null;
  const inactif = magieInactiveDuSort(posture, sort);
  // une progression (décision R110) : base + pas × ⌊niveau ÷ niveaux⌋, au niveau de classe ou global (bonusDeSortsDuPersonnage)
  // (`npm` : le niveau de puissance du sort, celui de la créature pour une invocation surchargée : décision R129)
  const valeurEcrite = (b, npm = sort.niveau) => ('parNpm' in b ? b.parNpm * npm : 'pas' in b ? b.base + b.pas * Math.floor((b.niveau ?? 0) / b.niveaux) : b.valeur);
  // les bonus écrits d'une cible qui visent ce sort (et que `garder` retient) ; ceux d'une situation ou d'une autre posture : non comptés (rangés sous leur
  // colonne)
  const colonneDe = (cible) => (cible === 'cout' ? 'cout' : cible === 'portee' ? 'portee' : 'dsb');
  // (un bonus « égal à son niveau de puissance » compté : Économe, lu au NPM d'une créature invoquée surchargée, décision R129)
  let parNpmCompte = false;
  // chaque bonus écrit n'est lu qu'une fois pour ce sort (compté ou dit non compté) : un sort d'amplification et d'attaque dont le D/S ne se lit pas
  // ne redit pas, sous « non chiffré », un bonus de son étiquette déjà lu (décision R164, desEtiquettes)
  const dejaLus = new Set();
  const ecritsPour = (cible, npm = sort.niveau, garder = () => true) => {
    const r = [];
    for (const b of ecrits.filter((x) => x.cible === cible && !dejaLus.has(x) && garder(x) && viseLeSort(x.vises, sort, fiche, auNm.portee, estPrepare))) {
      dejaLus.add(b);
      const valeur = valeurEcrite(b, npm);
      // hors attaque, c'est la seule raison dite, même d'un bonus d'une autre posture ou d'une situation (R500)
      if (cible === 'degats' && horsAttaque) nonComptes.push({ nom: b.nom, valeur, raison: 'pas_attaque', cible: 'dsb' });
      else if (b.raison) nonComptes.push({ nom: b.nom, valeur, raison: b.raison, cible: colonneDe(cible) });
      else if (b.posture && !(posture?.noms ?? []).includes(b.posture)) nonComptes.push({ nom: b.nom, valeur, raison: 'posture', cible: colonneDe(cible) });
      else {
        r.push({ nom: b.nom, valeur });
        if ('parNpm' in b) parNpmCompte = true;
      }
    }
    return r;
  };
  const duBaton = (cle) => {
    const e = batons.comptes.get(cle);
    return e ? [{ nom: e.baton.nom, valeur: e.valeur }] : [];
  };
  const accessoire = (cible) => accessoires.filter((e) => e.cible === cible).map((e) => ({ nom: `${e.nom} (accessoire)`, valeur: e.valeur }));
  const somme = (lignes) => lignes.reduce((s, l) => s + l.valeur, 0);
  const desDons = (cible) => ((estPrepare ? contexte.prepare.dons : contexte.dons) ?? []).filter((b) => b.cible === cible).map(({ nom, valeur }) => ({ nom, valeur }));
  const pasCompte = (lignes, raison, cible) => { for (const l of lignes) nonComptes.push({ ...l, raison, cible }); };

  // coût ; multiplié d'abord quand il augmente avec l'utilisation (décision R129)
  const multiplicateur = multiplicateurDuCout(sort);
  const bornes = bornesDuMultiplicateur(regles, fiche, sort);
  const n = bornes ? Math.min(bornes.max, Math.max(bornes.min, Number.isFinite(Number(fois)) ? Math.trunc(Number(fois)) : 1)) : 1;
  const cout = { texte: auNm.cout ?? '', detail: [], corruption: null, calcule: null, fois: null };
  const pourcent = String(auNm.cout ?? '').trim() === 'N/A' && Number.isFinite(contexte.chakraMax)
    ? POURCENT_DU_CHAKRA_MAX.exec(String(sort.cout_secondaire ?? '').trim()) : null;
  if (pourcent) {
    const p = Number(pourcent[1]);
    cout.calcule = { pourcent: p, chakra: contexte.chakraMax, valeur: Math.floor((contexte.chakraMax * p) / 100) };
  }
  // un coût qui monte à chaque unité s'écrit « N/<unité> » (décision R248, R251) : son premier terme N, l'unité n'est plus lue
  const coutParUnite = multiplicateur?.progressif ? COUT_PAR_UNITE.exec(String(auNm.cout ?? '').trim()) : null;
  const coutEcrit = coutParUnite ? [null, coutParUnite[1]] : null;
  const brut = cout.calcule ? [null, String(cout.calcule.valeur)] : coutEcrit ?? /^(\d+)(\s*\+\s*.+)?$/.exec(String(auNm.cout ?? '').trim());
  const reductions = [...ecritsPour('cout', multiplicateur?.npm ? n : sort.niveau), ...duBaton('cout')];
  if (brut && Number(brut[1]) === 0 && !cout.calcule) {
    // un sort qui ne consomme pas de chakra (« 0 » : son coût est le coût secondaire, âmes, Sang, santé, corruption ; décision R106) : rien à réduire
    pasCompte(reductions, 'sans_chakra', 'cout');
    cout.texte = `0${brut[2] ?? ''}`;
  } else if (brut) {
    // (coût qui monte : 4 + 5 + 6 ; décision R248) ; les réductions s'appliquent au total
    const base = multiplicateur?.progressif && coutEcrit ? coutProgressifDe(Number(brut[1]), multiplicateur.progressif.pas, n) : Number(brut[1]) * n;
    if (multiplicateur && !cout.calcule) {
      cout.fois = {
        n, unite: multiplicateur.unite, base: Number(brut[1]), npm: multiplicateur.npm, economeAuNpm: multiplicateur.npm && parNpmCompte, max: bornes.max,
        ...(multiplicateur.progressif && coutEcrit ? { progressif: { pas: multiplicateur.progressif.pas, total: base } } : {}),
      };
    }
    // réduit, jamais moins de 1 (un pourcentage du chakra calculé à 0 le reste)
    const reduit = reductions.length ? Math.max(Math.min(base, 1), base + somme(reductions)) : base;
    cout.detail = reductions;
    cout.texte = `${reduit}${brut[2] ?? ''}`;
    // le Mode Hyper (décisions R172, R18 : « Le cout des sort passe à 0 de chakra ») : la part en chakra, pas un coût secondaire (âmes, Sang…) ; la
    // corruption d'un sort de la Corruption non plus (« Oui, aussi à 0 » : ci-dessous)
    if (hyper?.coutNul && reduit) {
      cout.detail = [...reductions, { nom: 'Mode Hyper : consommation de chakra = 0', valeur: -reduit }];
      cout.texte = `0${brut[2] ?? ''}`;
      cout.modeHyper = true;
    }
    // le Mode Hyper (décision R172, « Oui, aussi à 0 ») : un sort de la Corruption est gratuit dans les deux monnaies, chakra et corruption
    if (sort.magie_id === 'magies/magie-de-la-corruption' && !cout.modeHyper) {
      const corr = duBaton('cout_corruption');
      cout.corruption = { valeur: Math.max(Math.min(2 * reduit, 1), 2 * reduit + somme(corr)), detail: [{ nom: 'Coût en corruption : 2 × le coût', valeur: 2 * reduit }, ...corr] };
    }
  } else pasCompte(reductions, 'non_chiffre', 'cout');

  // portée
  const portee = { texte: auNm.portee ?? '', detail: [] };
  // (la portée des dons en données ne change jamais « Soi-même »)
  const deLaPorteeDesDons = /^soi-m[êe]me$/i.test(portee.texte.trim()) ? [] : desDons('portee_sorts');
  const bonusDePortee = [...accessoire('portee_sorts'), ...ecritsPour('portee'), ...deLaPorteeDesDons, ...duBaton('portee')];
  if (/^\d+$/.test(String(auNm.portee ?? '').trim())) {
    portee.detail = bonusDePortee;
    portee.texte = String(Math.max(0, Number(auNm.portee) + somme(bonusDePortee)));
  } else pasCompte(bonusDePortee, 'non_chiffre', 'portee');

  // dégâts, soin, amplification, protection
  const dsb = { texte: auNm.dsb ?? '', detail: [], diviseur: 1, lu: false };
  const effets = { texte: auNm.effets ?? '', detail: [] };
  // la Symbiose : les sorts de sa magie ; le Potentiel Illimité, tous ses sorts, quelle que soit leur magie (décision R109)
  // (en Mode Hyper 100 %, ses deux magies : R172)
  const magieDeSymbiose = symbiose?.magies?.find((m) => m.id === sort.magie_id) ?? null;
  const nomDeSymbiose = (magie) => `${posture?.cent ? 'Mode Hyper 100 % : Symbiose' : 'Posture Symbiose'} (${magie})`;
  const deSymbiose = !symbiose?.degats ? []
    : symbiose.potentielIllimite ? [{ nom: nomDeSymbiose('Potentiel Illimité'), valeur: symbiose.degats }]
      : magieDeSymbiose ? [{ nom: nomDeSymbiose(magieDeSymbiose.nom), valeur: symbiose.degats }] : [];
  // le Mode Hyper actif (décision R172) : +15 aux dégâts des sorts de ses magies (+7 avec deux, R5 ; tous ses sorts pour le Potentiel Illimité) et, en
  // Mode Hyper 100 %, +10 à toutes les attaques ; +15 aux soins. Le sort préparé ne reçoit que ceux de sa préparation (`fige`, « à la préparation »,
  // R179), les autres sorts ceux du moment
  const deModeHyper = (nature) => {
    const h = modeHyperAuLancer ?? fige;
    if (!h) return [];
    const nom = modeHyperAuLancer ? 'Mode Hyper' : 'Mode Hyper (à la préparation)';
    if (nature === 'soin') return h.soins ? [{ nom, valeur: h.soins }] : [];
    const attaques = modeHyperAuLancer?.attaques ? { nom: 'Mode Hyper 100 %', valeur: modeHyperAuLancer.attaques }
      : fige?.attaques ? { nom: 'Mode Hyper 100 % (à la préparation)', valeur: fige.attaques } : null;
    return [
      ...(h.sorts.valeur && (h.sorts.tous || h.sorts.magies.includes(sort.magie_id)) ? [{ nom, valeur: h.sorts.valeur }] : []),
      ...(attaques ? [attaques] : []),
    ];
  };
  const fixesDesDegats = () => [...(sort.attaque || horsAttaque ? accessoire('degats_magie') : []), ...ecritsPour('degats'), ...(sort.types?.includes('attaque') ? desDons('degats_sorts') : []), ...duBaton('degats'), ...deSymbiose, ...deModeHyper('degats')];
  const fixesDuSoin = () => [...ecritsPour('soin'), ...duBaton('soin'), ...deSymbiose, ...deModeHyper('soin')];
  // une valeur par tour reçoit ses bonus à chaque tour, comme une autre (décision R113)
  if (v) {
    dsb.lu = true;
    const x = { ...v };
    // crans de dé : Focus (dégâts et soins), l'accessoire (dégâts), un don qui l'écrit (« Augmente d'un cran les dés des soins magiques »)
    const crans = (posture?.crans ?? 0) + (v.nature === 'degats' ? somme(accessoire('cran_des_sorts')) : somme(ecritsPour('cran')));
    if (x.nombre && crans) {
      const faces = deMonte(x.faces, crans);
      if (faces !== x.faces) dsb.detail.push({ nom: `Dés d${x.faces} → d${faces}`, valeur: 0, crans: true });
      x.faces = faces;
    }
    // le Mode Hyper actif (décision R172), lu dans le texte de la race : un dé de plus à toutes les attaques (Humain), deux dés aux dégâts et aux soins
    // magiques (Felfe) ; du même type que le premier dé du coup (après le cran de Focus), rien sur un sort sans dé
    // (le sort préparé en Mode Hyper garde le sien, Q84, Q87 : « à la préparation » ; préparé hors Mode Hyper, aucun)
    const desDeRace = modeHyperAuLancer ?? (fige?.des
      ? { desAttaques: fige.des.desAttaques.map((d) => ({ ...d, nom: `${d.nom} (à la préparation)` })), desSorts: fige.des.desSorts.map((d) => ({ ...d, nom: `${d.nom} (à la préparation)` })) }
      : null);
    if (x.nombre && desDeRace) {
      for (const d of [...(v.nature === 'degats' ? desDeRace.desAttaques : []), ...desDeRace.desSorts.filter((y) => v.nature === 'degats' || y.soins)]) {
        if (horsAttaque) {
          nonComptes.push({ nom: d.nom, valeur: d.valeur, des: true, raison: 'pas_attaque', cible: 'dsb' });
          continue;
        }
        x.nombre += d.valeur;
        dsb.detail.push({ nom: `${d.nom} : +${d.valeur}d`, valeur: 0, des: d.valeur });
      }
    }
    let fixes;
    if (v.nature === 'degats') {
      fixes = fixesDesDegats();
      if (horsAttaque) { pasCompte(fixes, 'pas_attaque', 'dsb'); fixes = []; }
      const deMax = somme(accessoire('de_maximum'));
      if (x.nombre && deMax && !posture?.degatsMaximum) {
        // « Permet à un dé de dégâts d'être maximum » (réponse « Oui, un dé au max » : « 3D6+4 » → « 2D6+6+4 ») : un dé par accessoire ; maudit, au minimum
        const n = Math.min(x.nombre, Math.abs(deMax));
        x.nombre -= n;
        fixes.unshift({ nom: deMax > 0 ? `${n > 1 ? `${n} dés` : 'Un dé'} au maximum (accessoire)` : `${n > 1 ? `${n} dés` : 'Un dé'} au minimum (accessoire maudit)`, valeur: n * (deMax > 0 ? x.faces : 1) });
      }
    } else {
      fixes = fixesDuSoin();
      const desEnPlus = somme(accessoire('des_soins'));
      if (desEnPlus && x.nombre) {
        x.nombre = Math.max(0, x.nombre + desEnPlus);
        dsb.detail.push({ nom: `${desEnPlus > 0 ? '+' : '−'}${Math.abs(desEnPlus)}d (accessoire)`, valeur: 0, des: desEnPlus });
      } else if (desEnPlus) nonComptes.push({ nom: 'Augmente de 1d les soins magiques (accessoire)', valeur: desEnPlus, raison: 'des', cible: 'dsb' });
    }
    dsb.detail.push(...fixes);
    x.fixe += somme(fixes);
    if (v.nature === 'degats' && posture?.degatsMaximum) {
      // Offensif : « 6 D6+4 deviens alors 40 » (demande du propriétaire) ; guide : « 2d6+2 de dégâts en offensif fera automatiquement 14 dégâts »
      dsb.detail.push({ nom: `${posture.libelle} : dégâts maximum`, valeur: x.nombre * x.faces, maximum: true });
      x.fixe += x.nombre * x.faces;
      x.nombre = 0;
    }
    dsb.texte = ecrireDegatsDeSort(x);
    if (v.nature === 'degats' && posture?.diviseur > 1) dsb.diviseur = posture.diviseur;
  } else if (sort.types?.includes('amplification') || sort.types?.includes('protection')) {
    // chaque « +N dégâts », « +NAM », « +NAP » d'un sort d'amplification, plus ce que donne le bâton (« Sort qui amplifie dégâts », « ampli am / ap ») ;
    // les dégâts bloqués d'un sort de protection (« −N dégâts magiques », « Bloque N dégâts »), plus « protection = +N dégâts bloqués ». Les « +N dégâts »
    // d'un sort d'amplification reçoivent aussi les bonus écrits pour une étiquette qu'il porte, et eux seuls (décision R164 : « ... Brutale », +2 aux
    // sorts fer en posture Focus ; un bonus écrit pour tous les sorts ou pour les sorts d'attaque ne les touche pas) : lus une fois, leurs non comptés aussi
    const desEtiquettes = sort.types.includes('amplification')
      ? ecritsPour('degats', sort.niveau, (b) => Boolean(b.vises?.mots_cles?.some((m) => sort.mots_cles?.includes(m)))) : [];
    let etiquettesComptees = false;
    const amplifier = (texte, cible) => String(texte ?? '').replace(/([+\-−])(\d+)(\s*)(d[ée]g[âa]ts|AM|AP)(?!\p{L})/giu, (tout, signe, n, espace, unite) => {
      const protection = signe !== '+';
      if (protection !== sort.types.includes('protection') || (protection && !/^d/i.test(unite))) return tout;
      const degats = !protection && /^d/i.test(unite);
      if (degats && desEtiquettes.length) etiquettesComptees = true;
      const ampli = protection ? duBaton('protection') : degats ? [...desEtiquettes, ...duBaton('ampli_degats')] : duBaton(`ampli_${unite.toLowerCase()}`);
      if (!ampli.length) return tout;
      cible.detail.push(...ampli);
      return `${signe}${Number(n) + somme(ampli)}${espace}${unite}`;
    });
    dsb.texte = amplifier(auNm.dsb, dsb);
    // sans « +N dégâts » dans son D/S, les bonus de son étiquette sont dits non comptés (décision R164)
    if (!etiquettesComptees) pasCompte(desEtiquettes, 'non_chiffre', 'dsb');
    dsb.lu = dsb.detail.length > 0;
    if (sort.types.includes('protection')) {
      effets.texte = String(auNm.effets ?? '').replace(/(\bbloque\s+)(\d+)(\s+d[ée]g[âa]ts)/i, (tout, debut, n, fin) => {
        const ampli = duBaton('protection');
        if (!ampli.length) return tout;
        effets.detail.push(...ampli);
        return `${debut}${Number(n) + somme(ampli)}${fin}`;
      });
    }
  }
  if (!dsb.lu) {
    // les bonus qui viseraient ce sort, quand sa valeur ne se lit pas : dits non comptés
    if (sort.attaque || v?.nature === 'degats') pasCompte(fixesDesDegats(), 'non_chiffre', 'dsb');
    if (sort.types?.includes('soin') || v?.nature === 'soin') pasCompte(fixesDuSoin(), 'non_chiffre', 'dsb');
  }
  // rappels : ce que les bâtons ne chiffrent pas ici (invocation, malus d'esquive), et un sort de protection que la fiche ne sait pas chiffrer
  for (const r of batons.rappels) rappels.push({ nom: r.baton.nom, texte: r.texte });
  const protection = batons.comptes.get('protection');
  if (protection && sort.types?.includes('protection') && !dsb.lu && !effets.detail.length) rappels.push({ nom: protection.baton.nom, texte: protection.texte });
  return {
    inactif, cout, portee, dsb, effets, nonComptes, rappels, prepare: estPrepare, posture: posture?.posture ?? null,
    // l'état du Mode Hyper à la préparation du sort préparé (décision R172) : « Mode Hyper », « Mode Hyper 100 % », ou null
    prepareModeHyper: fige ? (fige.cent ? 'Mode Hyper 100 %' : 'Mode Hyper') : null,
  };
}

/**
 * Les dégâts d'une arme à son moment (décisions R100, R102), sa pastille : degatsDArme, puis la posture du moment et les accessoires qui touchent les
 * dés — un dé au maximum (« Permet à un dé de dégâts d'être maximum » : « 3D6+4 » → « 2D6+6+4 », réponse « Oui, un dé au max » ; sans effet en
 * Offensif), Offensif « Dégâts maximum » (« 6D6+4 devient alors 40 »), Défensif « Divise par 2 les dégâts infligés » (`diviseur`), Symbiose « Impossible
 * d'utiliser les armes » (`inutilisable`) — sauf l'arme élémentaire de la magie de la Symbiose (décision R167, exception à R112 : « l'arme élémentaire de
 * la magie de la Symbiose reste utilisable et reçoit le bonus de dégâts de la posture », celui de R100, +5 et +2 par NPM au-delà du premier, le NPM
 * accessible) ; tant que la magie de la Symbiose n'est pas choisie, ou pour le Potentiel Illimité (R109 : sa Symbiose n'a pas de magie), aucune arme
 * élémentaire ne correspond. Et sauf un don acquis qui l'écrit (décision R505 : « Matérialiste » de la Martiale, « Permet d'utiliser son arme dans cette
 * posture et l'arme inflige les dégâts de la magie en symbiose ») : toute autre arme portée sert, `enSymbiose` dit le don et la magie de ses dégâts (null tant
 * qu'elle est à choisir, et pour le Potentiel Illimité), sans le bonus de dégâts de la posture, qu'aucune phrase du don ne donne (R168, pour un don comparable
 * du Mage Vert). Les bonus « aux dégâts de X » de cette magie, eux, s'ajoutent à l'arme (R513 : degatsDArme).
 * Le Mode Hyper actif (décision R172) : les dés que l'effet de la race écrit (Humain, « 1d de dégâts en plus pour toutes les attaques » ; Nain, « 2d de
 * dégâts physiques en plus » : du dé de l'arme), +15 (« Dégâts physiques ») et, en Mode Hyper 100 %, +10 ; le Mode Hyper 100 % cumule les postures
 * sans leurs inconvénients (postureDuMoment : le maximum de l'Offensif, ni ÷ 2 ni armes inutilisables ; la Symbiose de ses deux magies sur leurs armes
 * élémentaires).
 * Les bonus du moment des dons (R509) qui visent l'arme : leurs dégâts dans `moment`, leur portée dans `porteeDetail` et `porteeEnPlus`.
 * null sans arme. { ...degatsDArme, texte, moment: [{ nom, valeur, des? }], diviseur, inutilisable, enSymbiose: { nom, magie: { id, nom } | null } | null }.
 */
export function degatsDArmeDuMoment(regles, fiche, rang) {
  const posture = postureDuMoment(regles, fiche);
  const arme = armeDeLaLigne(regles, (fiche.armes ?? []).find((x) => entier(x.rang) === rang));
  // décision R167 : l'arme élémentaire de la magie de la Symbiose (postureDuMoment : symbiose.magies, vide tant qu'elle n'est pas choisie et pour le
  // Potentiel Illimité ; ses deux magies en Mode Hyper 100 %, R172)
  const magieDeSymbiose = arme?.elementaire ? posture?.symbiose?.magies?.find((m) => m.id === arme.elementaire.magie_id) ?? null : null;
  const symbiose = (posture?.armesInutilisables || posture?.cent) && magieDeSymbiose ? posture.symbiose : null;
  // décision R505 : le don qui laisse servir l'arme que R112 interdit (celle de R167 n'en a pas besoin et garde son bonus) ; la magie de la Symbiose, dite
  // une fois choisie, null pour le Potentiel Illimité (R109)
  const donDeSymbiose = posture?.armesInutilisables && !symbiose ? donAcquisQui(regles, fiche, (x) => x.arme_en_symbiose) : null;
  const magieDuDon = donDeSymbiose ? posture.symbiose?.magie ?? null : null;
  const d = degatsDArme(regles, fiche, rang, donDeSymbiose ? { enSymbiose: { magie: magieDuDon?.id ?? null } } : {});
  if (!d) return null;
  const hyper = modeHyperDuMoment(regles, fiche);
  const faces = /^D(\d+)$/i.exec(String(d.de ?? '').trim());
  const moment = [];
  let nombre = d.nombre;
  let total = d.total;
  // les bonus du moment des dons (R509) qui visent cette arme : ses dégâts ici, sa portée avec celle de la fiche
  const porteeDetail = [...d.porteeDetail];
  const enMain = bonusDuMomentDesDons(regles, fiche).filter((b) => viseLArme(regles, b, arme));
  for (const { cible, nom, valeur } of enMain) {
    if (cible === 'portee_armes') porteeDetail.push({ nom, valeur });
    if (cible !== 'degats_armes') continue;
    total += valeur;
    moment.push({ nom, valeur });
  }
  if (symbiose?.degats) {
    total += symbiose.degats;
    moment.push({ nom: `${posture.cent ? 'Mode Hyper 100 % : Symbiose' : `Posture ${posture.posture.nom}`} (${magieDeSymbiose.nom})`, valeur: symbiose.degats });
  }
  // le Mode Hyper (R172) : les dés de plus, puis ses bonus
  if (hyper && faces && nombre >= 1) {
    for (const x of [...hyper.desAttaques, ...hyper.desArmes]) {
      nombre += x.valeur;
      moment.push({ nom: x.nom, valeur: 0, des: x.valeur });
    }
  }
  if (hyper?.armes) {
    total += hyper.armes;
    moment.push({ nom: 'Mode Hyper', valeur: hyper.armes });
  }
  if (hyper?.attaques) {
    total += hyper.attaques;
    moment.push({ nom: 'Mode Hyper 100 %', valeur: hyper.attaques });
  }
  const deMax = effetsDesAccessoires(regles, fiche).filter((e) => e.cible === 'de_maximum' && e.valeur).reduce((s, e) => s + e.valeur, 0);
  if (deMax && faces && nombre >= 1 && !posture?.degatsMaximum) {
    // un dé par accessoire ; maudit, au minimum (R54)
    const n = Math.min(nombre, Math.abs(deMax));
    nombre -= n;
    const valeur = n * (deMax > 0 ? Number(faces[1]) : 1);
    total += valeur;
    moment.push({ nom: deMax > 0 ? `${n > 1 ? `${n} dés` : 'Un dé'} au maximum (accessoire)` : `${n > 1 ? `${n} dés` : 'Un dé'} au minimum (accessoire maudit)`, valeur });
  }
  let texte;
  if (posture?.degatsMaximum && faces) {
    const max = nombre * Number(faces[1]);
    moment.push({ nom: `${posture.libelle} : dégâts maximum`, valeur: max });
    texte = String(max + total);
  } else {
    const notation = nombre ? notationDesDes(d.de, nombre) : '';
    texte = notation && total ? `${notation}${total > 0 ? '+' : ''}${total}` : notation || String(total);
  }
  return {
    ...d, texte, moment, porteeDetail, porteeEnPlus: porteeDetail.reduce((s, p) => s + p.valeur, 0),
    diviseur: posture?.diviseur > 1 ? posture.diviseur : 1,
    inutilisable: posture?.armesInutilisables && !symbiose && !donDeSymbiose ? posture.posture.nom : null,
    enSymbiose: donDeSymbiose ? {
      nom: donDeSymbiose.nom, magie: magieDuDon && { id: magieDuDon.id, nom: magieDuDon.nom },
      ...(posture.symbiose?.potentielIllimite ? { potentielIllimite: true } : {}),
    } : null,
  };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Coup de patte et bouclier qui frappe (décision R511) : des lignes de dégâts à côté de celles des armes, ouvertes par le texte d'un don passif
// (lib/don-mecanique-texte.mjs).
// ------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Le coup de patte qui suit l'arme de contact du rang `rang` : son dé seul (et ceux qu'un autre don lui ajoute), aucun bonus d'arme. Les postures jouent
 * comme sur tout dégât infligé : « Dégâts maximum » (`texte`, dit dans `moment` comme pour une arme), « Divise par 2 » (`diviseur`), et rien tant que
 * l'arme est inutilisable (Symbiose).
 * Son type suit le sexe de la fiche (`type` null sans lui, `typeTexte` dit alors les deux). Une arme cassée ne change rien ici : la page la signale.
 * `element` : la magie innée, dans laquelle un autre don (« Pattagique ») laisse aussi la patte frapper ; null sans lui, sans magie innée ou pour le
 * Potentiel Illimité. null sans le don ou sans arme de contact à ce rang.
 * { notation, texte, moment: [{ nom, valeur }], type: { id, nom } | null, typeTexte, noms: [dons], diviseur, element: { id, nom } | null }.
 */
export function coupDePatte(regles, fiche, rang) {
  const arme = armeDeLaLigne(regles, (fiche.armes ?? []).find((x) => entier(x.rang) === rang));
  if (!arme || trouver(regles.familles_armes, arme.famille_id)?.categorie !== 'contact') return null;
  const passifs = donsDeClasseComptes(regles, fiche).filter(({ don }) => don.type === 'passif');
  const patte = passifs.find(({ don }) => don.coup_de_patte);
  if (!patte) return null;
  const { nombre, de, types } = patte.don.coup_de_patte;
  const enPlus = passifs.filter(({ don }) => don.patte_en_plus?.de === de);
  if (degatsDArmeDuMoment(regles, fiche, rang)?.inutilisable) return null;
  const posture = postureDuMoment(regles, fiche);
  const des = nombre + enPlus.reduce((s, { don }) => s + don.patte_en_plus.nombre, 0);
  const notation = notationDesDes(de, des);
  const maximum = posture?.degatsMaximum ? des * Number(de.slice(1)) : null;
  const nomDuType = (id) => DEGATS_PHYSIQUES.find(([cle]) => cle === id)[1];
  const id = types[fiche.sexe] ?? null;
  const innee = passifs.some(({ don }) => don.patte_elementaire) && fiche.magie_innee_id !== POTENTIEL_ILLIMITE_INNE
    ? trouver(regles.magies, fiche.magie_innee_id) : null;
  return {
    notation,
    texte: maximum === null ? notation : String(maximum),
    moment: maximum === null ? [] : [{ nom: `${posture.libelle} : dégâts maximum`, valeur: maximum }],
    type: id && { id, nom: nomDuType(id) },
    typeTexte: id ? nomDuType(id) : `${nomDuType(types.F)} (F) ou ${nomDuType(types.M)} (M)`,
    noms: [patte.nom, ...enPlus.map((x) => x.nom)],
    diviseur: posture?.diviseur > 1 ? posture.diviseur : 1,
    element: innee ? { id: innee.id, nom: innee.nom } : null,
  };
}

/** Le rang que prend le bouclier le temps de son calcul : hors des rangs d'arme de la fiche, pour ne pas compter comme une seconde arme. */
const RANG_DU_BOUCLIER = 0;
const BOUCLIER_QUI_FRAPPE = 'bouclier';

/**
 * Les dégâts du bouclier porté, pour qui a le don qui le compte comme une arme de pugilat : le calcul d'une arme (degatsDArmeDuMoment : maîtrise Pugilat,
 * dé selon la Force, dons, accessoires, postures, Mode Hyper, effets de bouclier du Boxeur), plus le bonus que le don écrit. null sans le don, sans
 * bouclier complet ou avec un bouclier cassé. { …degatsDArmeDuMoment, nom (celui du bouclier), type: { id: 'frappe', nom: 'Frappe' } } : ses dégâts sont
 * de Frappe (R511, comme les gants et les grèves), un bonus qui vise la Frappe le touche.
 */
export function degatsDuBouclier(regles, fiche) {
  const don = donsDeClasseComptes(regles, fiche).find((x) => x.don.type === 'passif' && x.don.bouclier_arme);
  const b = don ? bouclierDe(regles, fiche) : null;
  if (!b?.complet || b.solidite.cassee) return null;
  const arme = {
    id: BOUCLIER_QUI_FRAPPE, nom: don.nom, famille_id: 'pugilat', type_id: 'pugilat', mains: null, de: null, bonus_degats: don.don.bouclier_arme,
    types_degats: ['frappe'], competences: [], portee: null, solidite: b.solidite.max,
  };
  const degats = degatsDArmeDuMoment(
    { ...regles, armes: [...regles.armes, arme] },
    { ...fiche, armes: [...(fiche.armes ?? []), { rang: RANG_DU_BOUCLIER, arme_id: arme.id, durabilite: b.solidite.actuelle }] },
    RANG_DU_BOUCLIER,
  );
  return { ...degats, nom: b.nom, type: { id: 'frappe', nom: DEGATS_PHYSIQUES.find(([id]) => id === 'frappe')[1] } };
}

/**
 * La ligne d'infobulle d'une arme qui sert en Symbiose par un don (`degatsDArmeDuMoment`, `enSymbiose`) ; la magie de la Symbiose n'est dite que quand elle
 * en a une (pas le Potentiel Illimité, R109) ; null hors de ce cas et pour une arme cassée, qui ne sert pas (R74).
 */
export function ligneDeLArmeEnSymbiose({ enSymbiose }, cassee) {
  if (!enSymbiose || cassee) return null;
  const { nom, magie, potentielIllimite } = enSymbiose;
  const debut = `${nom} : l’arme reste utilisable`;
  return potentielIllimite ? debut : `${debut}, ses dégâts sont ceux de la magie de la Symbiose${magie ? ` (${magie.nom})` : ''}`;
}

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Dons « Variable » du Mage Bleu (décision R181 : « Il devra choisir l'un dons disponible en bas de la fiche de la classe du mage bleu, limité sa magie
// innée (sauf mention contraire) pour le don "secondaire". » ; « Dans le cas où il n'a pas de magie aquise, il ne peut pas choisir le don
// "secondaire" »). Chaque don « Variable » acquis (Mimétisme, Mime, Principale, Secondaire, Ultime raison : `classes[].dons[].magie_visee`) obtient une
// entrée du tableau du bas de l'onglet de sa classe (`classes[].entrees`), sur la ligne de sa magie innée, ou acquise pour Secondaire ; chaque entrée
// ne se prend qu'une fois (Q93). Le choix est une ligne de fiche.dons_obtenus ({ source, entree_id } : personnage_don_obtenu, migration 0088).
// « (Ne peut pas être changé une fois choisi) » n'est qu'un rappel (Q95) : le choix reste modifiable. Quand la magie visée n'a plus d'entrée libre
// (l'Arcane et l'Espace/Temps n'en ont que 3), le don ne donne rien et la fiche le dit (Q96). Un choix dont le don n'est plus acquis (niveau, spécialité,
// don à choix, classe) est gardé sans effet et signalé (choix de game-design, comme maitrise_source_perdue de R148). L'effet d'une entrée est montré tel
// qu'écrit (« cette créature ») ; la fiche n'en compte que ses bonus chiffrés (don_bonus, décision R502) et trois phrases qui jouent tout le temps (« Force
// solaire », « Science du critique », « Téméraire » : décision R505, donsDeClasseComptes). Pendant SQL : les règles don_obtenu_* de v_personnage_controle.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** Les entrées de toutes les classes (classes[].entrees), par identifiant, avec leur classe. */
function entreesDesRegles(regles) {
  const index = new Map();
  for (const c of regles.classes ?? []) for (const e of c.entrees ?? []) index.set(e.id, { entree: e, classe: c });
  return index;
}

/** Le don « Variable » `id` des règles (un don qui a `magie_visee`), avec sa classe ; null pour un autre don ou un identifiant inconnu. */
function donVariableDesRegles(regles, id) {
  for (const c of regles.classes ?? []) {
    const d = (c.dons ?? []).find((x) => x.id === id);
    if (d) return d.magie_visee ? { don: d, classe: c } : null;
  }
  return null;
}

/**
 * La précision de l'en-tête d'une entrée, ce qu'il écrit après son type (« (Actif 2 fois/combat) » → « 2 fois/combat », comme la précision d'un don de
 * classe) ; null quand il n'écrit que le type (« (Passif) », « (Passif] »).
 */
export const precisionDeLEntree = (entree) => String(entree?.type_brut ?? '').trim().replace(/^[([]\s*/, '').replace(/\s*[)\]]$/, '').replace(/^\S+\s*/, '').trim() || null;

/**
 * Les dons « Variable » de la fiche (décision R181). `dons` : un par don « Variable » acquis (donsAcquis : classe, spécialité et niveau de classe atteint,
 * dons à choix choisis), dans l'ordre de la fiche — { source (l'id du don), don, classe, rang (de la classe), niveau, magie_visee ('innee' |
 * 'acquise'), magie (la magie visée, null sans elle), liste (les entrées de la ligne de cette magie, dans l'ordre du tableau), options (celles qu'aucun
 * autre choix de la fiche n'a prises, la sienne comprise : « chaque entrée ne se prend qu'une fois »), choix (sa ligne de fiche.dons_obtenus, ou null),
 * entree (l'entrée obtenue : son choix quand il est dans la liste, sinon null), choisie (l'entrée de son choix, même hors de la liste), etat } ; `etat` :
 * 'choisi' ; 'a_choisir' (une entrée libre l'attend) ; 'hors_liste' (son choix n'est pas une entrée de sa liste : autre classe, autre magie ; sans
 * effet) ; 'epuise' (aucune entrée libre : le don ne donne rien, Q96) ; 'sans_magie_acquise' (Secondaire sans magie acquise : il ne peut pas être
 * choisi) ; 'sans_magie_innee' (magie innée pas encore choisie). `perdus` : les choix dont la source n'est pas un don « Variable » acquis, gardés sans
 * effet (comme maitrise_source_perdue, R148) — { source, entree_id, don, classe (null pour un don inconnu), entree (null pour une entrée inconnue) }.
 * Une entrée prise par un choix, même perdu ou hors de sa liste, n'est plus libre (comme la base : une entrée une seule fois par fiche).
 */
export function donsVariables(regles, fiche) {
  const lignes = (fiche.dons_obtenus ?? []).filter((o) => o?.source && o.entree_id);
  const entrees = entreesDesRegles(regles);
  const dons = [];
  for (const c of donsAcquis(regles, fiche)) {
    for (const don of c.dons.filter((d) => d.magie_visee)) {
      const magieId = don.magie_visee === 'acquise' ? fiche.magie_acquise_id : fiche.magie_innee_id;
      const magie = trouver(regles.magies ?? [], magieId);
      const liste = magie ? (c.classe.entrees ?? []).filter((e) => e.magie_id === magie.id) : [];
      const choix = lignes.find((o) => o.source === don.id) ?? null;
      const prises = new Set(lignes.filter((o) => o !== choix).map((o) => o.entree_id));
      const options = liste.filter((e) => !prises.has(e.id));
      const entree = choix ? liste.find((e) => e.id === choix.entree_id) ?? null : null;
      const etat = entree ? 'choisi'
        : !magie ? (don.magie_visee === 'acquise' ? 'sans_magie_acquise' : 'sans_magie_innee')
          : choix ? 'hors_liste'
            : options.length ? 'a_choisir' : 'epuise';
      dons.push({
        source: don.id, don, classe: c.classe, rang: c.rang, niveau: don.niveau, magie_visee: don.magie_visee, magie, liste, options, choix, entree,
        choisie: choix ? entrees.get(choix.entree_id)?.entree ?? null : null, etat,
      });
    }
  }
  const acquis = new Set(dons.map((d) => d.source));
  const perdus = lignes.filter((o) => !acquis.has(o.source)).map((o) => {
    const v = donVariableDesRegles(regles, o.source);
    const nonVariable = v ? null : (regles.classes ?? []).flatMap((c) => (c.dons ?? []).map((d) => ({ don: d, classe: c }))).find((x) => x.don.id === o.source);
    return { source: o.source, entree_id: o.entree_id, don: (v ?? nonVariable)?.don ?? null, classe: (v ?? nonVariable)?.classe ?? null, entree: entrees.get(o.entree_id)?.entree ?? null };
  });
  return { dons, perdus };
}

/**
 * Ce que la fiche dit d'un don « Variable » (décision R181), à côté de son nom dans les passifs (« → <entrée obtenue> ») et dans le bloc des choix :
 * l'entrée obtenue, ou pourquoi il ne donne rien. `d` : un élément de donsVariables().dons.
 */
export function texteDuDonVariable(d) {
  const magie = d.magie?.nom ?? '';
  switch (d.etat) {
    case 'choisi': return `→ ${d.entree.nom}`;
    case 'a_choisir': return `→ à choisir parmi les entrées de ${magie}`;
    case 'hors_liste': return `→ ${d.choisie?.nom ?? d.choix?.entree_id} : hors de la liste de ${magie}, sans effet`;
    // décision R181 (Q96 : « Ce don ne donne rien, la fiche le signale »)
    case 'epuise': return d.liste.length ? `→ rien : ${magie} n’a plus d’entrée libre, ce don ne donne rien (décision R181)` : `→ rien : le tableau n’a pas d’entrée pour ${magie}`;
    // décision R181 : « Dans le cas où il n'a pas de magie aquise, il ne peut pas choisir le don "secondaire" »
    case 'sans_magie_acquise': return '→ rien : sans magie acquise, ce don ne peut pas être choisi (décision R181)';
    default: return '→ choisissez d’abord la magie innée';
  }
}

/**
 * Pourquoi un don à choix ne peut pas être choisi (décision R181 : « Dans le cas où il n'a pas de magie aquise, il ne peut pas choisir le don
 * "secondaire" » : un don « Variable » qui vise la magie acquise, sans magie acquise) ; null sinon. La base le signale aussi
 * (don_obtenu_sans_magie_acquise) ; la page grise l'option, sauf si elle est déjà choisie.
 */
export function refusDuDon(regles, fiche, donId) {
  const v = donVariableDesRegles(regles, donId);
  return v?.don.magie_visee === 'acquise' && !fiche.magie_acquise_id ? 'Sans magie acquise, ce don ne peut pas être choisi (décision R181)' : null;
}

/**
 * fiche.dons_obtenus après le choix de l'entrée `entreeId` pour le don « Variable » `source` (null : plus de choix) : sa ligne remplacée. Une entrée
 * qu'un autre choix a déjà prise n'est pas posée (« chaque entrée ne se prend qu'une fois », décision R181 ; la base la refuserait) : rien ne change.
 */
export function donsObtenusApresChoix(fiche, source, entreeId) {
  const autres = (fiche.dons_obtenus ?? []).filter((o) => o?.source !== source);
  if (!entreeId) return autres;
  if (autres.some((o) => o?.entree_id === entreeId)) return fiche.dons_obtenus ?? [];
  return [...autres, { source, entree_id: entreeId }];
}

/**
 * Les choix à enregistrer (personnage_don_obtenu, décision R181) : une ligne par don « Variable » des règles, d'une entrée des règles, une seule fois
 * chacune (la première) ; les choix gardés sans effet (don plus acquis, hors de la liste) restent : la base les signale. Une ligne d'un don qui n'est pas
 * « Variable » ou d'une entrée inconnue part.
 */
export function donsObtenusValables(regles, fiche) {
  const entrees = entreesDesRegles(regles);
  const sources = new Set();
  const prises = new Set();
  return (fiche.dons_obtenus ?? []).flatMap((o) => {
    if (!o?.source || !entrees.has(o.entree_id) || !donVariableDesRegles(regles, o.source) || sources.has(o.source) || prises.has(o.entree_id)) return [];
    sources.add(o.source);
    prises.add(o.entree_id);
    return [{ source: o.source, entree_id: o.entree_id }];
  });
}

/** L'infobulle d'une entrée à obtenir (décision R181) : son en-tête tel qu'écrit, puis son effet tel qu'écrit. */
export const infobulleDEntree = (entree) => (entree ? [entree.type_brut, entree.effet].filter((x) => x && String(x).trim()).join('\n') || null : null);

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Actions et passifs (décision R173 : « Il faudrait lister toutes les actions utilisables (dons, accessoire activable(s) directement sous la case de la
// ceinture. Il faudrai pouvoir les sélectionner pour les "consommer" (et griser si plus utilisable). Un bouton "fin de combat" permet de remettre tous les
// compteur X/combat au maximum. Le compteur 1/ jour / semainee lui ne peut que remonter manuellement. Juste après, il faudra mettre les passifs (donc de
// race / classe ou equipement) »). Les limites viennent des règles (regles.json) : celle d'un don de classe, de son type (`classes[].dons[].limite`) ;
// celles du don de base, des accessoires, des armes et des armures élémentaires, de leur texte (lib/limite-texte.mjs, au build). Le compteur entamé
// d'une action est une ligne de fiche.actions_usage ({ action_id, restants } : personnage_action_usage, migration 0085) ; une ligne absente = au
// maximum, jamais stocké. La clé d'une action (cleDAction) porte l'identifiant de l'objet porté : un autre objet repart au maximum.
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** Les types de dons de classe listés parmi les actions (décision R173 : « dons de classe débloqués de type Action, Actif et Réaction »). */
export const TYPES_D_ACTION = Object.freeze(['action', 'actif', 'reaction']);

/**
 * La clé d'une action (personnage_action_usage.action_id) : un don de classe par son identifiant (un compteur par don, donc un par classe d'un
 * bi-classé : décision R173, « Un par classe ») ; le don de base par la race ; un accessoire par son emplacement et son effet ; une arme élémentaire par
 * son rang et son identifiant ; un effet d'armure élémentaire par l'armure et son rang. Un objet changé ou retiré change la clé : son compteur repart au
 * maximum (actionsUsageSansObjetRetire).
 */
export const cleDAction = Object.freeze({
  capacite: (capaciteId) => `capacite:${capaciteId}`,
  donDeBase: (raceId) => `race:don-de-base:${raceId}`,
  accessoire: (emplacement, effetId) => `accessoire:${emplacement}:${effetId}`,
  arme: (rang, armeElementaireId) => `arme:${rang}:${armeElementaireId}`,
  armure: (armureElementaireId, rang) => `armure:${armureElementaireId}:${rang}`,
  // l'entrée obtenue par un don « Variable » du Mage Bleu (décision R181) : par son identifiant (une entrée une seule fois par fiche)
  entree: (entreeId) => `entree:${entreeId}`,
});

/** Vrai pour la clé d'une action d'équipement (accessoire, arme ou armure élémentaire : grisées en Symbiose, décision R112, et liées à l'objet porté). */
export const estUneActionDEquipement = (cle) => /^(?:accessoire|arme|armure):/.test(String(cle ?? ''));

/** Ce qui remonte un compteur (décision R173) : « Fin de combat » (par combat) ou la main (jour, semaine…), comme la page le dit. */
export const REMONTEES = Object.freeze({ fin_de_combat: 'remis au maximum par « Fin de combat »', main: 'remonté seulement à la main' });

/**
 * Le compteur d'une action d'après sa limite (décision R173) : { max, restants, remontee: 'fin_de_combat' | 'main' } pour une limite de genre `combat`
 * ou `manuel` ; null sans compteur (sans limite écrite, rappel, texte seulement). `restants` : la ligne de fiche.actions_usage, bornée de 0 au maximum ;
 * sans ligne, le maximum.
 */
function compteurDeLAction(fiche, cle, limite) {
  if (!limite || (limite.genre !== 'combat' && limite.genre !== 'manuel') || !(entier(limite.nombre) >= 1)) return null;
  const max = Math.trunc(entier(limite.nombre));
  const ligne = (fiche.actions_usage ?? []).find((u) => u?.action_id === cle);
  const restants = ligne ? Math.min(max, Math.max(0, Math.trunc(entier(ligne.restants)))) : max;
  return { max, restants, remontee: limite.genre === 'combat' ? 'fin_de_combat' : 'main' };
}

/** Le texte d'un effet d'armure élémentaire sans son « (Action) » ou « (Réaction) » de tête (le type est dit à part). */
const sansTypeDeTete = (texte) => String(texte ?? '').replace(/^\((?:Action|Réaction|Reaction)\)\s*/i, '');

/**
 * Les actions utilisables de la fiche (décision R173), dans l'ordre de la fiche — le don de base de la race (R13 : « Méditation (Action 3 fois/jour) »,
 * lu dans le texte de l'onglet, jamais par son nom ; la race d'abord, comme le rappel des dons), les dons de classe débloqués de type Action, Actif et
 * Réaction (donsAcquis : classe 1 puis 2, par niveau), chacune suivie de l'entrée Actif, Action ou Réaction qu'obtient un de ses dons « Variable »
 * (décision R181 : donsVariables, clé cleDAction.entree), les effets d'accessoire activables (accessoire_effet.usage : « (Action) » ou usage compté, R54,
 * dans l'ordre des emplacements), les capacités « actif » et « action » des armes élémentaires portées (armes 1 et 2), les effets « (Action) »,
 * « (Réaction) » et « (actif) » de l'armure élémentaire portée et ceux qui écrivent une limite d'usage (Q79 : « Deviennent des actions »). Les objets de la ceinture n'en sont pas (ils gardent leurs boutons, R89, R131). Chaque action :
 * { cle (cleDAction), origine ('race' | 'classe' | 'don_obtenu' | 'accessoire' | 'arme' | 'armure'), nom, source (la race, la classe, l'objet), niveau (don de classe),
 * type ('action' | 'actif' | 'reaction' | null), precision (ce que le type d'un don écrit entre parenthèses, tel quel), texte (tel qu'écrit), maudit
 * (accessoire : R54, l'effet est le contraire), teinte (ce qui porte sa couleur : race, classe, magie), limite ({ nombre, periode, genre } ; un don dont
 * le type écrit une précision illisible, « X tour/combat » : genre `texte`), compteur (compteurDeLAction), seBrise (« l'objet se brise après »),
 * emplacement (accessoire), grisee (pourquoi elle est grisée, null sinon), epuisee (compteur à 0), utilisable (la sélectionner la consomme) }.
 * Grisée : la capacité d'une arme élémentaire cassée (solidité à 0, R74 ; réponse du propriétaire à Q80 : « Non, grisée ») ; une action d'équipement en
 * Symbiose (« Impossible d'utiliser les armes ou objets », R112 : comme « Utiliser » à la ceinture), sauf celle d'une arme qui y sert : l'arme élémentaire
 * de la magie de la Symbiose (R167), toute arme élémentaire avec « Matérialiste » (R505) ; jamais en Mode Hyper 100 % (R172 : sans les inconvénients des
 * postures) ; jamais un don (« (Posture X) », « (Rage) » restent listés tels qu'écrits) ; un compteur à 0 (`epuisee`). Une action sans compteur (sans
 * limite écrite, rappel, texte) n'est jamais grisée par sa limite.
 */
export function actionsDeLaFiche(regles, fiche) {
  const posture = postureDuMoment(regles, fiche);
  const symbiose = posture?.armesInutilisables ? `${posture.libelle} : on ne peut que lancer des sorts` : null;
  const actions = [];
  const ajouter = ({ equipement = false, permise = false, cassee = null, ...a }) => {
    const compteur = compteurDeLAction(fiche, a.cle, a.limite);
    const epuisee = Boolean(compteur && compteur.restants <= 0);
    const grisee = cassee ?? (equipement && symbiose && !permise ? symbiose : epuisee ? 'Plus d’utilisation : le compteur est à 0' : null);
    actions.push({
      niveau: null, type: null, precision: null, maudit: false, teinte: null, limite: null, seBrise: false, emplacement: null, ...a,
      compteur, grisee, epuisee, utilisable: !grisee && (compteur ? compteur.restants > 0 : Boolean(a.seBrise)),
    });
  };
  const variables = donsVariables(regles, fiche);
  const race = trouver(regles.races ?? [], fiche.race_id);
  if (race?.don_base_action) {
    const { nom, texte } = donDeBase(race.don_base);
    ajouter({ cle: cleDAction.donDeBase(race.id), origine: 'race', nom, source: race.nom, type: race.don_base_action.type, texte, teinte: race, limite: race.don_base_action.limite });
  }
  for (const c of donsAcquis(regles, fiche)) {
    for (const d of c.dons.filter((x) => TYPES_D_ACTION.includes(x.type))) {
      ajouter({
        cle: cleDAction.capacite(d.id), origine: 'classe', nom: d.nom, source: c.classe.nom, niveau: d.niveau, type: d.type, precision: d.precision ?? null,
        texte: d.effet ?? null, teinte: c.classe, limite: d.limite ?? (d.precision ? { nombre: null, periode: null, genre: 'texte' } : null), don: d,
      });
    }
    // décision R181 (Q94 : « Va dans la liste des actions avec son compteur ») : l'entrée Actif, Action ou Réaction obtenue par un don « Variable » de
    // cette classe, son compteur comme celui d'un don (« 2 fois/combat » : « Fin de combat » ; « 1 fois/tour » : un rappel) ; son effet tel qu'écrit
    for (const v of variables.dons.filter((x) => x.rang === c.rang && x.etat === 'choisi' && TYPES_D_ACTION.includes(x.entree.type))) {
      const precision = precisionDeLEntree(v.entree);
      ajouter({
        cle: cleDAction.entree(v.entree.id), origine: 'don_obtenu', nom: v.entree.nom, source: `${v.don.nom} (${v.classe.nom})`, type: v.entree.type, precision,
        texte: v.entree.effet ?? null, teinte: trouver(regles.magies ?? [], v.entree.magie_id), limite: v.entree.limite ?? (precision ? { nombre: null, periode: null, genre: 'texte' } : null),
        don: v.don, entree: v.entree,
      });
    }
  }
  const ordre = (a) => {
    const i = EMPLACEMENTS_ACCESSOIRES.findIndex(([cle]) => cle === a.emplacement);
    return i < 0 ? EMPLACEMENTS_ACCESSOIRES.length : i;
  };
  for (const a of [...(fiche.accessoires ?? [])].sort((x, y) => ordre(x) - ordre(y))) {
    const effet = trouver(regles.accessoires ?? [], a.accessoire_effet_id);
    if (!effet?.usage) continue;
    ajouter({
      cle: cleDAction.accessoire(a.emplacement, effet.id), origine: 'accessoire', nom: nomDAccessoire(a), source: null, type: TYPE_D_USAGE[effet.usage],
      texte: String(effet.libelle ?? '').replace(/^\(Action\)\s*/i, ''), maudit: Boolean(entier(a.maudit)), limite: effet.limite ?? null,
      seBrise: Boolean(effet.se_brise), emplacement: a.emplacement, equipement: true,
    });
  }
  for (const rang of [1, 2]) {
    const ligne = (fiche.armes ?? []).find((x) => entier(x.rang) === rang);
    const element = ligne?.arme_id ? null : trouver(regles.armes_elementaires ?? [], ligne?.arme_elementaire_id);
    if (!element || !['actif', 'action'].includes(element.capacite_mode)) continue;
    // décision R167 : l'arme élémentaire de la magie de la Symbiose reste utilisable (postureDuMoment : symbiose.magies, vide tant qu'elle n'est pas
    // choisie et pour le Potentiel Illimité) ; avec « Matérialiste », toute arme portée l'est (décision R505), sa capacité avec elle
    const permise = Boolean(posture?.symbiose?.magies?.some((m) => m.id === element.magie_id) || donAcquisQui(regles, fiche, (d) => d.arme_en_symbiose));
    // réponse du propriétaire à Q80 (« Non, grisée ») : l'arme cassée (solidité à 0, décision R74) ne sert plus, sa capacité non plus
    const cassee = durabiliteDArme(regles, fiche, rang)?.cassee ? 'Arme cassée (solidité à 0, décision R74) : réparez-la pour utiliser sa capacité' : null;
    ajouter({
      cle: cleDAction.arme(rang, element.id), origine: 'arme', nom: element.capacite_nom || element.nom, source: `Arme ${rang} : ${element.nom}`,
      type: element.capacite_mode, texte: element.capacite_texte ?? null, teinte: element, limite: element.capacite_limite ?? null, equipement: true, permise, cassee,
    });
  }
  // R413 : une armure élémentaire incomplète (une partie à 0) n'a plus d'effet : ni action ni zone
  const armure = armureElementaireIncomplete(regles, fiche) ? null : trouver(regles.armures_elementaires ?? [], fiche.armure_elementaire_id);
  for (const x of armure?.actions ?? []) {
    ajouter({
      cle: cleDAction.armure(armure.id, x.rang), origine: 'armure', nom: armure.nom, source: 'Armure élémentaire', type: x.type,
      texte: sansTypeDeTete(armure.effets?.[x.index]), teinte: trouver(regles.magies ?? [], armure.magie_id), limite: x.limite ?? null, equipement: true,
    });
  }
  return actions;
}

/**
 * Ce que le chakra du moment change à un don de classe passif, lu dans son texte (décision R345 (9), (16) : lib/chakra-texte.mjs, jamais par le nom) :
 * `{ degatsDeChakra: { bonus, chakra } }` (Tension dorée : +1 par tranche de 15 points de chakra courant, la jauge `chakra_actuel`) ou
 * `{ reserveDeChakra: { seuil, remplie, chakra, max } }` (« Tant que la réserve de chakra est au dessus de N% » : chakra courant > N % du chakra
 * maximum). Un texte illisible : `{}`. Rien d'autre n'est appliqué (« ignorent 3AP », « portée +3 » : aucun mécanisme).
 */
function chakraDuDon(effet, jauge) {
  if (!jauge) return {};
  const degats = degatsDeChakraEcrits(effet);
  if (degats) return { degatsDeChakra: { bonus: degatsDeChakra(degats, jauge.valeur), chakra: jauge.valeur } };
  const seuil = seuilDeReserveEcrit(effet);
  if (seuil !== null) {
    return { reserveDeChakra: { seuil, remplie: reserveAuDessus(seuil, jauge.valeur, jauge.max), chakra: jauge.valeur, max: jauge.max } };
  }
  return {};
}

/**
 * Les passifs de la fiche, juste après les actions (décision R173) : { race: [...], ethnieAChoisir, classes: [{ rang, classe, niveau, dons }],
 * equipement: [...] }. Race : tous les dons de race et d'ethnie (donsDeRace : le don de l'ethnie, la ligne de son ethnie dans le tableau de la race), sans
 * le don de base quand il est une action (sinon, il reste ici, tel qu'écrit). Classes : les dons de classe débloqués qui ne sont pas des actions
 * (passifs, « Variable » du Mage Bleu, sans type), avec leur précision (« Noyau dur » du Flagelleur : « 1 fois/combat », un rappel, « Dans les
 * passifs ») ; un don « Variable » du Mage Bleu porte `obtenu` (texteDuDonVariable : « → <entrée obtenue> », décision R181) et `variable`
 * (donsVariables), suivi de l'entrée Passif qu'il obtient (origine 'don_obtenu', `entree`). Équipement (« Ce qu'elle compte + les textes ») : les effets tels qu'écrits, que la fiche les compte ou non — accessoires sans usage,
 * effet de l'armure de base portée (« aucun effet » quand elle est cassée, R157, R158), effets de l'armure élémentaire ni « (Action) » ni
 * « (Réaction) » (ni « (actif) », ni limite écrite : Q79), bâtons magiques à la ceinture (R101), armes 1 et 2 (l'effet d'une arme du catalogue et
 * l'effet secondaire de son matériau ; d'une arme élémentaire, ses lignes d'effet sans sa capacité quand celle-ci est une action), le texte de
 * l'amélioration de chaque objet porté (armure, armes, bouclier : « Oui, dans ce lot D »). Chaque entrée : { origine, nom, source, texte, type, precision, niveau, maudit, aide, teinte, don }.
 */
export function passifsDeLaFiche(regles, fiche) {
  const r = donsDeRace(regles, fiche);
  const jaugeDeChakra = valeursDuMoment(regles, fiche).find((j) => j.champ === 'chakra_actuel');
  const race = trouver(regles.races ?? [], fiche.race_id);
  const passif = (x) => ({ source: null, type: null, precision: null, niveau: null, maudit: false, aide: null, teinte: null, don: null, ...x });
  const raceListe = [
    ...(r.base && !race?.don_base_action ? [passif({ origine: 'race', ...donDeBase(r.base), source: race?.nom ?? null, teinte: race })] : []),
    ...r.dons.map((d) => passif({ origine: 'race', nom: d.nom ?? d.etiquette ?? 'Don de race', texte: d.texte ?? null, source: race?.nom ?? null, teinte: race })),
    ...(r.tableau ? [passif({
      origine: 'race', nom: r.tableau.titre ?? 'Selon l’ethnie', source: race?.nom ?? null, teinte: race,
      texte: r.tableau.cellules.map((c) => `${String(c.libelle ?? '').replace(/\n/g, ' / ')} : ${c.valeur}`).join('\n'),
    })] : []),
  ];
  // décision R181 : un don « Variable » reste ici avec ce qu'il obtient (« → <entrée obtenue> », ou pourquoi il ne donne rien : texteDuDonVariable),
  // suivi de l'entrée obtenue quand elle est un Passif, son effet tel qu'écrit (une entrée Actif, Action ou Réaction est une action)
  const variables = new Map(donsVariables(regles, fiche).dons.map((v) => [v.source, v]));
  const classes = donsAcquis(regles, fiche).map((c) => ({
    rang: c.rang, classe: c.classe, niveau: c.niveau,
    dons: c.dons.filter((d) => !TYPES_D_ACTION.includes(d.type)).flatMap((d) => {
      const v = variables.get(d.id);
      const don = passif({
        origine: 'classe', nom: d.nom, source: c.classe.nom, niveau: d.niveau, type: d.type ?? null, precision: d.precision ?? null, texte: d.effet ?? null,
        teinte: c.classe, don: d, ...(v ? { obtenu: texteDuDonVariable(v), variable: v } : {}),
        ...chakraDuDon(d.effet, jaugeDeChakra),
      });
      if (v?.etat !== 'choisi' || v.entree.type !== 'passif') return [don];
      return [don, passif({
        origine: 'don_obtenu', nom: v.entree.nom, source: `${d.nom} (${c.classe.nom})`, type: v.entree.type, precision: precisionDeLEntree(v.entree),
        texte: v.entree.effet ?? null, teinte: trouver(regles.magies ?? [], v.entree.magie_id), don: d, entree: v.entree,
      })];
    }),
  }));
  const equipement = [];
  // le texte d'une amélioration portée (amelioration_equipement.effet_brut, tel qu'écrit ; réponse du propriétaire : « Oui, dans ce lot D »), de sa cible
  const amelioration = (id, cible, source) => {
    const a = trouver(regles.ameliorations ?? [], id);
    if (a?.cible === cible && a.effet) equipement.push(passif({ origine: 'amelioration', nom: `Amélioration niveau ${a.niveau}`, source, texte: a.effet }));
  };
  const ordre = (a) => {
    const i = EMPLACEMENTS_ACCESSOIRES.findIndex(([cle]) => cle === a.emplacement);
    return i < 0 ? EMPLACEMENTS_ACCESSOIRES.length : i;
  };
  for (const a of [...(fiche.accessoires ?? [])].sort((x, y) => ordre(x) - ordre(y))) {
    const effet = trouver(regles.accessoires ?? [], a.accessoire_effet_id);
    if (!effet || effet.usage) continue;
    equipement.push(passif({ origine: 'accessoire', nom: nomDAccessoire(a), source: effet.propriete_nom ?? null, texte: effet.libelle ?? null, maudit: Boolean(entier(a.maudit)) }));
  }
  const portee = armureDeLaFiche(regles, fiche);
  if (portee && !portee.elementaire && portee.armure.effet) {
    equipement.push(passif({
      origine: 'armure', nom: portee.armure.nom, source: 'Armure', texte: portee.armure.effet,
      aide: armureCassee(regles, fiche) ? 'Armure cassée : aucun de ses effets jusqu’à sa réparation (décisions R157, R158).' : null,
    }));
  }
  if (portee?.elementaire) {
    const actives = new Set((portee.armure.actions ?? []).map((x) => x.index));
    const textes = (portee.armure.effets ?? []).filter((_, i) => !actives.has(i));
    if (textes.length) equipement.push(passif({ origine: 'armure', nom: portee.armure.nom, source: 'Armure élémentaire', texte: textes.join('\n'), teinte: trouver(regles.magies ?? [], portee.armure.magie_id) }));
  }
  if (portee) {
    amelioration(portee.elementaire ? fiche.armure_amelioration_elementaire_id : fiche.armure_amelioration_id, portee.elementaire ? 'armure_elementaire' : 'armure',
      `${portee.elementaire ? 'Armure élémentaire' : 'Armure'} : ${portee.armure.nom}`);
  }
  for (const l of [...(fiche.ceinture ?? [])].sort((a, b) => entier(a.rang) - entier(b.rang))) {
    const b = batonDuSac(regles, l.nom);
    if (!b?.regle) continue;
    equipement.push(passif({ origine: 'baton', nom: b.baton.nom, source: `Ceinture, emplacement ${entier(l.rang)}`, texte: (b.baton.effets ?? []).map((e) => e.texte).join('\n') || null, teinte: trouver(regles.magies ?? [], b.baton.magie_id) }));
  }
  for (const rang of [1, 2]) {
    const ligne = (fiche.armes ?? []).find((x) => entier(x.rang) === rang);
    if (ligne?.arme_id) {
      const arme = trouver(regles.armes ?? [], ligne.arme_id);
      if (!arme) continue;
      if (arme.effet) equipement.push(passif({ origine: 'arme', nom: arme.nom, source: `Arme ${rang}`, texte: arme.effet }));
      // l'effet secondaire écrit de son matériau (« +1d de dégâts contre les non-morts » ; réponse du propriétaire : « Oui, dans ce lot D »)
      const materiau = materiauDeLaLigne(regles, ligne);
      if (materiau?.effet_secondaire) equipement.push(passif({ origine: 'materiau', nom: materiau.nom, source: `Arme ${rang} : ${arme.nom}`, texte: materiau.effet_secondaire }));
      amelioration(ligne.amelioration_id, 'arme', `Arme ${rang} : ${arme.nom}`);
      continue;
    }
    // une arme légendaire (R524) : ses effets, son Mode Super à part, sans amélioration (R527) ; jamais l'effet ni le matériau de son arme d'origine (R525)
    const legendaire = armeDeLaLigne(regles, ligne)?.legendaire;
    if (legendaire) {
      if (legendaire.effets.length) equipement.push(passif({ origine: 'arme', nom: legendaire.nom, source: `Arme ${rang}`, texte: legendaire.effets.join('\n') }));
      if (legendaire.mode_super_effet.length) equipement.push(passif({ origine: 'arme', nom: `${legendaire.nom} (Mode Super)`, source: `Arme ${rang}`, texte: legendaire.mode_super_effet.join('\n') }));
      continue;
    }
    const element = trouver(regles.armes_elementaires ?? [], ligne?.arme_elementaire_id);
    if (!element) continue;
    const lignes = effetDeLArmeElementaire(element);
    const textes = ['actif', 'action'].includes(element.capacite_mode) && (element.capacite_nom || element.capacite_texte) ? lignes.slice(1) : lignes;
    if (textes.length) equipement.push(passif({ origine: 'arme', nom: element.nom, source: `Arme ${rang}`, texte: textes.join('\n'), teinte: element }));
    amelioration(ligne.amelioration_id, 'arme', `Arme ${rang} : ${element.nom}`);
  }
  const bouclier = bouclierDe(regles, fiche);
  if (bouclier) amelioration(fiche.bouclier_amelioration_id, 'bouclier', `Bouclier : ${bouclier.nom}`);
  return { race: raceListe, ethnieAChoisir: r.ethnieAChoisir, classes, equipement };
}

/** fiche.actions_usage avec la ligne de `cle` à `restants` : supprimée au maximum (migration 0085 : « remettre au maximum supprime la ligne »). */
function avecLUsage(fiche, cle, restants, max) {
  const autres = (fiche.actions_usage ?? []).filter((u) => u?.action_id !== cle);
  return restants >= max ? autres : [...autres, { action_id: cle, restants: Math.max(0, restants) }];
}

/**
 * Sélectionner l'action `cle` pour la consommer (décision R173 : « On sélectionne une action pour la consommer ; elle se grise quand son compteur est à
 * 0 ») : son compteur baisse de 1 (fiche.actions_usage) ; un accessoire « l'objet se brise après » quitte son emplacement (« Retiré de
 * l'emplacement » : fiche.accessoires sans lui). {} quand rien ne change : une action grisée (Symbiose, compteur à 0), sans compteur (sans limite
 * écrite, rappel, texte), ou inconnue. { actions_usage, accessoires? }.
 */
export function consommerLAction(regles, fiche, cle) {
  const a = actionsDeLaFiche(regles, fiche).find((x) => x.cle === cle);
  if (!a?.utilisable) return {};
  const ecrit = {};
  if (a.compteur) ecrit.actions_usage = avecLUsage(fiche, cle, a.compteur.restants - 1, a.compteur.max);
  if (a.seBrise) {
    ecrit.accessoires = (fiche.accessoires ?? []).filter((x) => x.emplacement !== a.emplacement);
    ecrit.actions_usage = (ecrit.actions_usage ?? fiche.actions_usage ?? []).filter((u) => u?.action_id !== cle);
  }
  return ecrit;
}

/**
 * Le compteur de l'action `cle` remonté à la main de `ecart` (décision R173 : « ne remontent qu'à la main », un bouton par compteur ; il sert aussi à
 * reprendre une sélection faite par erreur) : { actions_usage }, borné de 0 au maximum, sans ligne au maximum. {} sans compteur ou si rien ne change.
 */
export function remonterLAction(regles, fiche, cle, ecart = 1) {
  const c = actionsDeLaFiche(regles, fiche).find((x) => x.cle === cle)?.compteur;
  if (!c) return {};
  const v = Math.min(c.max, Math.max(0, c.restants + Math.trunc(entier(ecart))));
  return v === c.restants ? {} : { actions_usage: avecLUsage(fiche, cle, v, c.max) };
}

/**
 * « Fin de combat » (décision R173 : « remet au maximum les compteurs "par combat" ») : { actions_usage } sans les lignes des actions dont le compteur
 * est par combat ; ceux par jour, semaine… restent (« ne remontent qu'à la main »), comme une ligne qui ne répond à aucune action (nettoyée à
 * l'enregistrement : actionsUsageValables). Elle lâche aussi le sort préparé (décision R179 : « Un sort préparer ne demeure que jusqu'à la fin d'un
 * combat » ; Q86 : « Oui, « Fin de combat » le lâche aussi ») : `sorts`, comme « Lâcher le sort » (sortsApresPreparation : `prepare`, `prepare_jet`,
 * `prepare_posture_id`, `prepare_hyper`, `prepare_cent`, `prepare_critique` remis à zéro), seulement quand un sort est préparé.
 */
export function finDeCombat(regles, fiche) {
  const parCombat = new Set(actionsDeLaFiche(regles, fiche).filter((a) => a.compteur?.remontee === 'fin_de_combat').map((a) => a.cle));
  return {
    actions_usage: (fiche.actions_usage ?? []).filter((u) => !parCombat.has(u?.action_id)),
    ...(unSortEstPrepare(fiche) ? { sorts: sortsApresPreparation(regles, fiche, null) } : {}),
  };
}

/** Vrai si une ligne de sort de la fiche porte la marque du sort préparé (`prepare`, décision R115) : ce que « Fin de combat » lâche (R179). */
const unSortEstPrepare = (fiche) => (fiche.sorts ?? []).some((l) => entier(l?.prepare) === 1);

/**
 * Le bouton « Fin de combat » est montré (décisions R173, R179) : quand une action de la fiche a un compteur par combat, ou qu'un sort est préparé (il le
 * lâche) — celui que la page montre (sortPrepare), pas une marque que le don ne permet plus. `actions` : actionsDeLaFiche.
 */
export function finDeCombatMontree(regles, fiche, actions = actionsDeLaFiche(regles, fiche)) {
  return actions.some((a) => a.compteur?.remontee === 'fin_de_combat') || Boolean(sortPrepare(regles, fiche));
}

/**
 * Les compteurs à enregistrer (personnage_action_usage, migration 0085) : une ligne par action de la fiche qui a un compteur entamé, ses restants
 * bornés de 0 au maximum moins 1 ; une ligne au maximum, en double, ou d'une clé qu'aucune action de la fiche n'a plus (un don perdu, un objet retiré :
 * « une clé orpheline est ignorée à l'affichage et nettoyée à l'enregistrement ») part.
 */
export function actionsUsageValables(regles, fiche) {
  const compteurs = new Map(actionsDeLaFiche(regles, fiche).filter((a) => a.compteur).map((a) => [a.cle, a.compteur]));
  const vus = new Set();
  return (fiche.actions_usage ?? []).flatMap((u) => {
    const c = compteurs.get(u?.action_id);
    if (!c || vus.has(u.action_id) || c.restants >= c.max) return [];
    vus.add(u.action_id);
    return [{ action_id: u.action_id, restants: c.restants }];
  });
}

/**
 * fiche.actions_usage sans les compteurs des objets qui ne sont plus portés (décision R173, choix technique de la clé : un objet changé ou retiré, dont
 * un accessoire qui « se brise », perd sa ligne : remis, il repart au maximum) : les lignes d'une clé d'équipement (estUneActionDEquipement) qu'aucune
 * action de la fiche n'a plus partent ; celles des dons restent jusqu'à l'enregistrement (un niveau retapé repasse par le niveau 1 : actionsUsageValables).
 * La page l'applique à chaque rafraîchissement.
 */
export function actionsUsageSansObjetRetire(regles, fiche) {
  const usages = fiche.actions_usage ?? [];
  if (!usages.some((u) => estUneActionDEquipement(u?.action_id))) return usages;
  const cles = new Set(actionsDeLaFiche(regles, fiche).map((a) => a.cle));
  const gardes = usages.filter((u) => !estUneActionDEquipement(u?.action_id) || cles.has(u.action_id));
  return gardes.length === usages.length ? usages : gardes;
}
