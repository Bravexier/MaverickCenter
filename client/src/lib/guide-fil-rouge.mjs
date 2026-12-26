// Les personnages d'exemple du guide (« fil rouge »), créés étape par étape dans « Créer son personnage » : quatre prétirés (décisions R436, R437). Ici
// seulement leurs CHOIX, copiés de leurs fiches sur le site de dev (le 2026-12-22) ; tout ce qui en découle (attributs, scores, maîtrises, résistances,
// emplacements de sorts, dons…) est calculé par le moteur de la fiche (lib/fiche-moteur.mjs) depuis la base. Ils sont écrits dans le code parce que
// l'extrait qui fabrique les pages ne contient aucune fiche. Pour refaire la copie quand un prétiré change : relire sa fiche par /api/personnages/ du site
// de dev et reporter ses choix au niveau 1 (ni gains de niveau, ni armes, ni matériaux, ni portrait, ni identifiant de fiche, qui diffère d'un site à
// l'autre). Surnoms écrits sans guillemets.
// R424 (M1) : une page supprimée sur le site de dev n'arrête jamais la fabrication : sans sa race, sa classe ou sa magie innée, le personnage n'est pas
// rendu ; tout autre élément absent est omis, le reste se calcule sans lui.
// Node seulement (la base est ouverte par lib/donnees.mjs).

import {
  attributsDe, bonusDuMetier, caracteristiquesDe, classesDe, competencesDe, donDeBase, donsAcquis, donsDeRace, emplacementsDeSorts, maitrisesParFamille,
  resistancesDe, sourcesDeMaitrise, trouver,
} from './fiche-moteur.mjs';
import { ficheVide } from './fiche-format.mjs';
import { chargerReglesDeFiche } from './fiche-regles.mjs';

export const FIL_ROUGE = [
  {
    id: 'corbin', nom: 'Corbin Nonnel', surnom: 'La flèche vide', origine: null,
    race: 'races/felfe', ethnie: 'races/felfe#ethnie:felfe-forestier', magie: 'magies/magie-du-vide', acquise: null, dieu: null, metier: null, classe: 'classes/archer',
    caracteristiques: { force: 1, volonte: 1, intelligence: 4, perception: 2, social: 2, agilite: 4 },
    competences: { 'arme-legere': 20, equilibre: 10, esquive: 20, magie: 20, ruse: 10, survie: 20 },
    maitrise: { source: 'classes/archer#maitrise-arme:2', famille: 'epees' },
    sorts: ['magies/magie-du-vide#sort:pression'],
  },
  {
    id: 'lazagna', nom: 'Lazagna Dokikoro', surnom: 'Sauce tomate', origine: 'Kcirevam',
    race: 'races/majin', ethnie: 'races/majin#ethnie:majin', magie: 'magies/magie-du-feu', acquise: null, dieu: null, metier: 'metiers/chaudronnier', classe: 'classes/mage-rouge',
    caracteristiques: { force: 1, volonte: 4, intelligence: 1, perception: 2, social: 2, agilite: 4 },
    competences: { 'arme-legere': 20, concentration: 20, diplomatie: 20, esquive: 20, negociation: 20 },
    maitrise: { source: 'classes/mage-rouge#maitrise-arme:1', famille: 'epees' },
    // sa fiche porte un troisième sort, « Braise magique », sans emplacement au niveau 1 (R27) : non repris
    sorts: ['magies/magie-du-feu#sort:boule-de-feu', 'magies/magie-du-feu#sort:cauterisation'],
  },
  {
    // nom : avec une majuscule (décision R438) ; sa fiche écrivait « Strong rivebois » au moment de la copie
    id: 'strong', nom: 'Strong Rivebois', surnom: 'La force tranquille', origine: 'Tribus Drakus',
    race: 'races/orios', ethnie: 'races/orios#ethnie:orios-de-terre', magie: 'magies/magie-de-la-terre', acquise: null, dieu: null, metier: 'metiers/bucheron', classe: 'classes/orios',
    caracteristiques: { force: 4, volonte: 2, intelligence: 3, perception: 2, social: 2, agilite: 1 },
    competences: { 'arme-lourde': 20, athletisme: 10, fermete: 10, magie: 20, observation: 10, parade: 10, stabilite: 10, vigueur: 10 },
    maitrise: { source: 'classes/orios#maitrise-arme:2', famille: 'masse-marteau' },
    sorts: ['magies/magie-de-la-terre#sort:peau-de-pierre'],
  },
  {
    id: 'eleanor', nom: 'Eleanor Lian', surnom: 'La Virtuose', origine: null,
    race: 'races/kitsune', ethnie: 'races/kitsune#ethnie:kitsune-feu', magie: 'magies/magie-du-feu', acquise: 'magies/magie-du-vent', dieu: 'eoline', metier: 'metiers/musicien', classe: 'classes/barde',
    caracteristiques: { force: 1, volonte: 1, intelligence: 4, perception: 3, social: 2, agilite: 3 },
    competences: { arbalete: 20, diplomatie: 20, esquive: 20, magie: 20, manipulation: 20 },
    maitrise: { source: 'classes/barde#maitrise-arme:1', famille: 'arbalete' },
    sorts: ['magies/magie-du-feu#sort:boule-de-feu', 'magies/magie-du-feu#sort:cauterisation', 'magies/magie-du-vent#sort:lame-dair'],
  },
];

/** Les choix d'un personnage au format d'une fiche, à sa création (niveau 1) : ce que lisent le moteur et les tests. */
export function ficheDuFilRouge(p) {
  return {
    ...ficheVide(p.nom),
    surnom: p.surnom,
    lieu_origine: p.origine,
    race_id: p.race,
    ethnie_id: p.ethnie,
    magie_innee_id: p.magie,
    magie_acquise_id: p.acquise,
    dieux: p.dieu ? [{ dieu_id: p.dieu, rang: 1 }] : [],
    metier_id: p.metier,
    classes: [{ rang: 1, classe_id: p.classe, specialite_id: null }],
    caracteristiques: Object.entries(p.caracteristiques).map(([caracteristique_id, base]) => ({ caracteristique_id, base, croix: 0 })),
    competences: Object.entries(p.competences).map(([competence_id, naturel]) => ({ competence_id, naturel })),
    maitrise_choix: [{ source: p.maitrise.source, rang: 1, arme_famille_id: p.maitrise.famille }],
    sorts: p.sorts.map((sort_id, i) => ({ sort_id, rang: i + 1, niveau_maitrise: 0 })),
  };
}

// les règles de la fiche coûtent à charger, et chaque bloc d'exemple les relit
const reglesParBase = new WeakMap();
const reglesDe = (db) => {
  if (!reglesParBase.has(db)) reglesParBase.set(db, chargerReglesDeFiche(db));
  return reglesParBase.get(db);
};

const lignes = (texte) => (texte ?? '').split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean);

/**
 * Les compétences qui ont un point réparti, un acquis ou un bonus au jet, dans l'ordre des caractéristiques, chacune avec les termes de son score :
 * [valeur, origine]. L'acquis des dons est partagé entre le don de race et celui de la classe, dans la limite de ce que le plafond laisse.
 */
function competencesDuPersonnage(regles, fiche) {
  const race = donsDeRace(regles, fiche);
  const origines = new Map([
    ...race.dons.map((d) => [d.nom ?? d.etiquette ?? 'Don de race', 'du don de race']),
    ...(race.tableau ? [[race.tableau.titre ?? 'Selon l’ethnie', 'du don de race']] : []),
    ...donsAcquis(regles, fiche).flatMap((c) => c.dons.map((d) => [`${d.nom} (${c.classe.nom})`, 'du don de classe'])),
  ]);
  const parOrigine = (detail, plafond = Infinity) => {
    const sommes = new Map();
    let reste = plafond;
    for (const d of detail) {
      const pris = Math.min(d.valeur, reste);
      reste -= pris;
      const origine = origines.get(d.nom) ?? 'd’un don';
      sommes.set(origine, (sommes.get(origine) ?? 0) + pris);
    }
    return [...sommes].map(([origine, valeur]) => [valeur, origine]);
  };
  const parPoint = regles.constantes['competence.base_par_point_caracteristique'];
  const caracs = caracteristiquesDe(regles, fiche);
  const rang = (id) => caracs.findIndex((c) => c.id === id);
  return competencesDe(regles, fiche)
    .filter((k) => k.score !== null && (k.naturel || k.acquis || k.jet))
    .sort((a, b) => rang(a.caracteristique_id) - rang(b.caracteristique_id))
    .map((k) => {
      const carac = caracs[rang(k.caracteristique_id)];
      return {
        id: k.id,
        nom: k.nom,
        score: k.score,
        termes: [
          [carac.valeur * parPoint, `${/^[aeiouy]/i.test(carac.nom) ? 'd’' : 'de '}${carac.nom}`],
          [k.naturel, 'répartis'],
          ...parOrigine(k.donsDetail, k.dons),
          [k.metier, 'du métier'],
          ...parOrigine(k.jetDetail),
        ],
      };
    });
}

/**
 * La fiche d'un personnage débarrassée de ce que le site de dev a supprimé (R424) : ce que la page montre. null sans sa race, sa classe ou sa magie
 * innée. Jamais plus de sorts que d'emplacements.
 */
export function ficheSansLesAbsents(regles, p) {
  const choix = ficheDuFilRouge(p);
  const race = trouver(regles.races, choix.race_id);
  const innee = trouver(regles.magies, choix.magie_innee_id);
  if (!race || !innee || !trouver(regles.classes, choix.classes[0].classe_id)) return null;
  const acquise = trouver(regles.magies, choix.magie_acquise_id);
  const fiche = {
    ...choix,
    ethnie_id: regles.ethnies.find((e) => e.id === choix.ethnie_id && e.race_id === race.id)?.id ?? null,
    magie_acquise_id: acquise?.id ?? null,
    dieux: choix.dieux.filter((d) => trouver(regles.dieux, d.dieu_id)),
    metier_id: trouver(regles.metiers, choix.metier_id)?.id ?? null,
    sorts: choix.sorts.filter((s) => {
      const sort = trouver(regles.sorts, s.sort_id);
      return sort && [innee.id, acquise?.id].includes(sort.magie_id);
    }),
  };
  // la famille notée doit rester une option de sa ligne de maîtrise
  const sources = sourcesDeMaitrise(regles, fiche);
  fiche.maitrise_choix = choix.maitrise_choix.filter((c) => sources.some((s) => s.source === c.source
    && s.parts.some((part) => part.choisis?.some((point) => point.famille === c.arme_famille_id))));
  fiche.sorts = fiche.sorts.slice(0, emplacementsDeSorts(regles, fiche).total);
  return fiche;
}

/** Ce que la base et le moteur disent d'un personnage ; null quand il n'est pas rendu (ficheSansLesAbsents). */
function personnageDe(db, regles, p) {
  const fiche = ficheSansLesAbsents(regles, p);
  if (!fiche) return null;
  const race = trouver(regles.races, fiche.race_id);
  const classe = trouver(regles.classes, fiche.classes[0].classe_id);
  const innee = trouver(regles.magies, fiche.magie_innee_id);
  const ethnie = trouver(regles.ethnies, fiche.ethnie_id);
  const acquise = trouver(regles.magies, fiche.magie_acquise_id);
  const dieuChoisi = trouver(regles.dieux, fiche.dieux[0]?.dieu_id);
  const metier = trouver(regles.metiers, fiche.metier_id);

  const depart = db.prepare(
    `SELECT k.libelle AS categorie, c.arme_depart, c.armure_depart, d.maitrise_arme, d.maitrise_armure, d.inventaire_depart
       FROM classe c JOIN categorie_classe k ON k.id = c.categorie_id JOIN v_classe_depart d ON d.classe_id = c.id WHERE c.id = ?`,
  ).get(classe.id);
  const pageDuDieu = db.prepare("SELECT p.id FROM dieu d JOIN page p ON p.mot_cle_id = d.mot_cle_id AND p.type = 'lore' WHERE d.id = ?");
  const dieu = (d) => ({ id: d.id, nom: d.nom, page: pageDuDieu.get(d.id)?.id ?? null });
  const magie = (m) => m && {
    id: m.id,
    nom: m.nom,
    chakra: m.chakra,
    sante: m.sante,
    dieux: m.dieux.map((id) => trouver(regles.dieux, id)).filter(Boolean).map(dieu),
  };

  const caracteristiques = caracteristiquesDe(regles, fiche).map((c) => ({ id: c.id, nom: c.nom, base: c.base, bonus: c.bonus, valeur: c.valeur }));
  const a = attributsDe(regles, fiche);
  const sources = sourcesDeMaitrise(regles, fiche);
  const provenance = { classe: 'de la classe', don: 'du don de classe' };
  const maitrises = maitrisesParFamille(regles, fiche, sources)
    .filter((m) => m.points > 0)
    .map((m) => ({
      famille: m.famille,
      nom: m.nom,
      points: m.points,
      provenances: [...new Set(m.detail.map((d) => (d.genre === 'choix' ? 'au choix' : provenance[sources.find((s) => s.source === d.source).type])))],
    }));
  // d'où viennent les crans d'une magie qui en cumule ; rien quand une origine joue en sens contraire
  const donsDuPersonnage = donsDeRace(regles, fiche);
  const nomsDesOrigines = new Map([
    [`${innee.nom} (magie innée)`, 'la magie innée'], [`${acquise?.nom} (magie acquise)`, 'la magie acquise'],
    ...donsDuPersonnage.dons.map((d) => [d.nom ?? ethnie?.nom ?? race.nom, 'le don de race']),
  ]);
  const cumul = (c) => Math.abs(c.crans) >= 2 && c.origines.every((o) => Math.sign(o.crans) === Math.sign(c.crans));
  const resistances = resistancesDe(regles, fiche, { avecLaPosture: false }).paliers
    .filter((palier) => palier.cibles.length)
    .map((palier) => ({
      libelle: palier.libelle,
      effet: palier.effet,
      etats: palier.cibles.filter((c) => c.type === 'etat').map((c) => c.nom),
      magies: palier.cibles.filter((c) => c.type !== 'etat').map((c) => ({
        nom: c.nom,
        origines: cumul(c) ? c.origines.map((o) => nomsDesOrigines.get(o.nom) ?? o.nom) : [],
      })),
    }));
  const emplacements = emplacementsDeSorts(regles, fiche);
  const sorts = fiche.sorts.map(({ sort_id }) => {
    const s = trouver(regles.sorts, sort_id);
    return { id: s.id, slug: s.id.split('#sort:')[1], nom: s.nom, cout: s.cout, magie: trouver(regles.magies, s.magie_id) };
  });

  const donDeLaBase = donDeBase(race.don_base);
  const donsDeClasse = donsAcquis(regles, fiche).flatMap((c) => c.dons);
  // un don et ce qu'il fait, avec les balises de mots-clés que les règles de la fiche retirent
  const avecSonEffet = (requete) => (d) => ({ nom: d.nom ?? d.etiquette, effet: lignes(db.prepare(requete).get(d.id)?.texte) });
  // un bonus dont la cible n'existe plus est omis (R424)
  const bonusDeMetier = bonusDuMetier(regles, fiche).rangs.filter((b) => b.retenue).flatMap((b) => {
    const { competence_id: id, attribut } = b.retenue;
    const cible = trouver(regles.competences, id)?.nom ?? { initiative: 'à l’initiative', vitesse: 'à la vitesse', vitesse_nage: 'à la vitesse de nage' }[attribut];
    return cible ? [`+${b.valeur}${b.unite === '%' ? '\u00a0%' : ''} ${cible}`] : [];
  });
  const dons = [
    { nom: 'Base', liste: [donDeLaBase.nom === 'Don de base' ? donDeLaBase.texte : donDeLaBase.nom] },
    { nom: 'Race', liste: [...donsDuPersonnage.dons.map((d) => d.nom ?? d.etiquette), donsDuPersonnage.tableau?.titre] },
    { nom: 'Métier', liste: [metier && `${metier.nom}${bonusDeMetier.length ? ` (${bonusDeMetier.join(', ')})` : ''}`] },
    { nom: 'Classes', liste: donsDeClasse.map((d) => d.nom) },
  ].map((d) => ({ ...d, liste: d.liste.filter(Boolean) })).filter((d) => d.liste.length);

  return {
    id: p.id,
    nom: p.nom,
    surnom: p.surnom,
    origine: p.origine,
    race: {
      id: race.id,
      nom: race.nom,
      sante: race.sante,
      chakra: race.chakra,
      barriere: race.barriere,
      vitesseSol: race.vitesse_sol,
      vitesseNage: race.vitesse_nage,
      // avec ses balises de mots-clés, que les règles de la fiche retirent
      donDeBase: db.prepare('SELECT don_base FROM race WHERE id = ?').get(race.id)?.don_base,
      dons: donsDuPersonnage.dons.map(avecSonEffet('SELECT texte FROM race_don WHERE id = ?')),
    },
    ethnie: ethnie && { id: ethnie.id, nom: ethnie.nom, sante: a.detail.sante.ethnie, chakra: a.detail.chakra.ethnie, barriere: a.detail.barriere.ethnie },
    magie: magie(innee),
    acquise: magie(acquise),
    // choisie mais absente de la base : sa ligne est omise, au lieu d'« aucune »
    acquiseAbsente: Boolean(p.acquise) && !acquise,
    dieuChoisi: dieuChoisi && dieu(dieuChoisi),
    dieuAbsent: Boolean(p.dieu) && !dieuChoisi,
    metier: metier && { id: metier.id, nom: metier.nom },
    classe: {
      id: classe.id,
      nom: classe.nom,
      categorie: depart?.categorie,
      magique: classesDe(regles, fiche)[0].magique,
      sante: classe.sante,
      chakra: classe.chakra,
      barriere: classe.barriere,
      maitrisesArmes: lignes(depart?.maitrise_arme),
      maitrisesArmures: lignes(depart?.maitrise_armure),
      arme: depart?.arme_depart,
      armure: depart?.armure_depart,
      inventaire: (depart?.inventaire_depart ?? '').split(',').map((o) => o.trim()).filter(Boolean),
      dons: donsDeClasse.map(avecSonEffet('SELECT effet AS texte FROM capacite WHERE id = ?')),
    },
    // la caractéristique qui reçoit le point de la magie innée (null : au choix, ou aléatoire)
    bonusDeMagie: caracteristiques.find((c) => c.bonus) ?? null,
    caracteristiques,
    competences: competencesDuPersonnage(regles, fiche),
    maitrises,
    resistances,
    emplacements,
    sorts,
    attributs: {
      sante: a.sante,
      chakra: a.chakra,
      barriere: a.barriere,
      // santé, chakra et barrière, terme à terme
      detail: a.detail,
      corruption: a.corruptionMax,
      quatriemeBarre: a.quatriemeBarre,
      vitesseSol: a.vitesseSol,
      vitesseNage: a.vitesseNage,
      ap: a.ap,
      am: a.am,
      initiative: a.initiativeBonus,
      // ce que les bonus chiffrés des dons y ajoutent (R502), écrit à côté du total ; santé, chakra et barrière le disent dans `detail`
      dons: Object.fromEntries([['initiative', 'initiative'], ['ap', 'armure_ap'], ['am', 'armure_am'], ['vitesseSol', 'vitesse_sol'], ['vitesseNage', 'vitesse_nage']]
        .map(([cle, cible]) => [cle, a.dons.filter((b) => b.cible === cible).reduce((s, b) => s + b.valeur, 0)])),
      agilite: caracteristiques.find((c) => c.id === 'agilite')?.valeur,
    },
    dons,
  };
}

/** Les personnages d'exemple à montrer, avec ce que la base dit de leurs choix. */
export function chargerFilRouge(db, personnages = FIL_ROUGE) {
  const regles = reglesDe(db);
  return personnages.map((p) => personnageDe(db, regles, p)).filter(Boolean);
}
