// Import d'une fiche de personnage depuis un classeur (lib/fiche-tableur-import.mjs ; demande du propriétaire, 2026-10-15 : « La fiche de personnage doit
// pouvoir être importée et exportée à tout moment depuis un Excel ou Google Sheet »). Les deux fiches auto du propriétaire (Lucien et Louise,
// test/fixtures : valeurs affichées par l'API Google) relues contre la base — ce qui est repris, ce qui part dans `nonRepris`, ce que disent les
// `remarques`, chaque valeur attendue tirée du fichier ou des règles ; le métier qui suit la base (R72), les gains déduits des maximums (R73) —, puis
// des feuilles « ordinateur » : le modèle vierge (client/src/modeles, lu ici par lib/xml-mini.mjs) et des cases remplies à la main (maîtrises par
// remplissage et par marque, posture, accessoires en lignes, solidité des armes (R74), entraînement (R71), case NOTE et ses clés, débordements,
// portrait, l'écriture de la page et l'ancienne) ; anciennes graphies, homonymes (cases coupées comprises), disposition inconnue.
// Les écritures de la page se relisent par les lecteurs de lib/fiche-tableur-export.mjs, testés avec elle (fiche-tableur-export.test.mjs).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { attributsDe, competencesDe, degatsDArme, maitriseDArme, trouver } from '../src/lib/fiche-moteur.mjs';
import { valeurAuNm } from '../src/lib/sort-maitrise.mjs';
import {
  AUTO, CASES_CARACTERISTIQUES, CASES_COMPETENCES, casesDesDes, casesDuDon, cle, DONS, LONGUEUR_MAX_D_UNE_CASE, MAITRISES, MARQUEUR_DES_NOTES,
  CASES_AP_AM_DE_L_ARMURE, MODELE_DE_LA_SOLIDITE, ORDINATEUR, REMPLISSAGE_DE_ATTEINT, TITRE_DE_L_INVENTAIRE,
} from '../src/lib/fiche-tableur-cases.mjs';
import {
  bonusDEntrainement, bonusDuMetierEcrit, ERREUR_DISPOSITION, estCoche, feuilleDeGrille, ficheDuClasseur, gainsDesMaximums, lireLaNote, nombreDe, paireDe,
  porteUneMarque, REMARQUE_MAITRISES_CSV,
} from '../src/lib/fiche-tableur-import.mjs';
import {
  cellulesDeLaFiche, enChiffres, lignesDArmure, lireGains, partiesDeLArme, partiesDuMetier, SEPARATEUR_EN_LIGNE,
} from '../src/lib/fiche-tableur-export.mjs';
import { entrainementEnLignes, ficheVide, ligneDeRetrait, PREFIXE_DE_RETRAIT, sansPartiesRetirees } from '../src/lib/fiche-format.mjs';
import { analyserXml, enfantNomme, enfantsNommes, texteDe } from '../src/lib/xml-mini.mjs';
import { poserUneArmeElementaire, reglesAvecArmesElementaires } from './aide-armes-elementaires.mjs';
import { baseDImport, reglesDImport } from './aide-base-d-import.mjs';
import { casDeSantePotentiel, MAGIE_POTENTIEL } from './aide-sante-potentiel.mjs';

// les fiches auto (Lucien, Louise) et les classeurs écrits ici nomment dons, sorts, armes et matériaux tels que l'import les a nommés, et le moteur lit
// ses règles dans les textes : la lecture s'épingle sur l'état d'import de la base (le site de dev réécrit librement noms, textes et valeurs ;
// test/aide-base-d-import.mjs). ficheDuClasseur retrouve dons et sorts par leur nom : un don renommé sur le site ne se reconnaît plus dans un classeur
// écrit avant (question au propriétaire).
// les 42 armes élémentaires (R401) ne sont pas dans l'état d'import : une épée élémentaire d'essai, que seul un classeur d'avant nomme (« Élément : … »)
const reglesSeules = reglesDImport();
const { regles, posees: ELEMENTS } = reglesAvecArmesElementaires('fiche-tableur-import', (db) => ({
  epeeDeFeu: poserUneArmeElementaire(db, { arme_id: reglesSeules.armes.find((a) => a.famille_id === 'epees').id, magie_id: 'magies/magie-du-feu', nom: 'Épée d’essai de Feu' }),
})); // tel que la page le reçoit

const grille = (qui) => JSON.parse(readFileSync(new URL(`./fixtures/fiche-auto-${qui}.json`, import.meta.url), 'utf8')).values;
const LUCIEN = grille('lucien');
const LOUISE = grille('louise');
/** La valeur affichée d'une case d'une grille (A1) ; '' pour une case vide. */
function lue(values, adresse) {
  const m = /^([A-Z]+)(\d+)$/.exec(adresse);
  let colonne = 0;
  for (const c of m[1]) colonne = colonne * 26 + c.charCodeAt(0) - 64;
  return values[Number(m[2]) - 1]?.[colonne - 1] ?? '';
}
/** Une copie de la grille avec des cases changées ({ A1: texte }, '' pour vider). */
function avec(values, changements) {
  const copie = values.map((l) => [...(l ?? [])]);
  for (const [adresse, v] of Object.entries(changements)) {
    const m = /^([A-Z]+)(\d+)$/.exec(adresse);
    let colonne = 0;
    for (const c of m[1]) colonne = colonne * 26 + c.charCodeAt(0) - 64;
    while (copie.length < Number(m[2])) copie.push([]);
    copie[Number(m[2]) - 1][colonne - 1] = v;
  }
  return copie;
}
const importer = (values, options) => ficheDuClasseur(regles, feuilleDeGrille(values), options);

// ------------------------------------------------------------------ le modèle « ordinateur » vierge, tel que le site le sert

/** L'onglet du modèle (client/src/modeles/fiche-personnage) : texte des cases et couleur de fond pleine (le blanc compte pour rien). */
function modeleVierge() {
  const dossier = join(trouverRacine(), 'client', 'src', 'modeles', 'fiche-personnage');
  const lire = (chemin) => analyserXml(readFileSync(join(dossier, chemin), 'utf8'));
  const chaines = enfantsNommes(lire('xl/sharedStrings.xml'), 'si').map(texteDe);
  const styles = lire('xl/styles.xml');
  const fonds = enfantsNommes(enfantNomme(styles, 'fills'), 'fill').map((f) => {
    const motif = enfantNomme(f, 'patternFill');
    const rgb = motif?.attrs.patternType === 'solid' ? enfantNomme(motif, 'fgColor')?.attrs.rgb : null;
    const couleur = rgb ? rgb.slice(-6).toUpperCase() : null;
    return couleur === 'FFFFFF' ? null : couleur;
  });
  const parStyle = enfantsNommes(enfantNomme(styles, 'cellXfs'), 'xf').map((x) => fonds[Number(x.attrs.fillId ?? 0)] ?? null);
  const cellules = new Map();
  for (const ligne of enfantsNommes(enfantNomme(lire('xl/worksheets/sheet1.xml'), 'sheetData'), 'row')) {
    for (const c of enfantsNommes(ligne, 'c')) {
      const v = enfantNomme(c, 'v');
      const texte = !v ? '' : c.attrs.t === 's' ? chaines[Number(texteDe(v))] : texteDe(v);
      const remplissage = parStyle[Number(c.attrs.s ?? 0)] ?? null;
      if (texte || remplissage) cellules.set(c.attrs.r, { valeur: texte, texte, remplissage });
    }
  }
  return { nom: 'Personnage', cellules, images: [] };
}
const VIERGE = modeleVierge();

/**
 * Le modèle vierge avec des cases écrites ({ A1: texte | nombre | { valeur, texte, tronquee? } : une case telle que la lit lib/tableur-lecture.mjs, valeur
 * et texte affiché distincts }) et des fonds ({ A1: 'RRGGBB' }).
 */
function ordinateur(valeurs = {}, { remplis = {}, images = [] } = {}) {
  const cellules = new Map(VIERGE.cellules);
  for (const [a, v] of Object.entries(valeurs)) {
    if (v === null || v === '') cellules.delete(a);
    else if (typeof v === 'object') cellules.set(a, { remplissage: cellules.get(a)?.remplissage ?? null, ...v });
    else cellules.set(a, { valeur: v, texte: String(v), remplissage: cellules.get(a)?.remplissage ?? null });
  }
  for (const [a, r] of Object.entries(remplis)) cellules.set(a, { valeur: cellules.get(a)?.valeur ?? '', texte: cellules.get(a)?.texte ?? '', remplissage: r });
  return { nom: 'Personnage', cellules, images };
}

// ------------------------------------------------------------------ outils des règles

const parNom = (liste, nom) => {
  const x = liste.filter((e) => e.nom === nom);
  assert.equal(x.length, 1, `une seule entrée « ${nom} »`);
  return x[0];
};
const xpDuNiveau = (n) => regles.niveaux.find((l) => l.niveau === n).xp_min;
const classe = (nom) => parNom(regles.classes, nom);
const don = (nomDeClasse, nom) => parNom(classe(nomDeClasse).dons, nom);
const magie = (nom) => parNom(regles.magies, nom);
const effetDAccessoire = (proprieteNom, libelle) => {
  const x = regles.accessoires.filter((a) => a.propriete_nom === proprieteNom && a.libelle === libelle);
  assert.ok(x.length >= 1, `${proprieteNom} : ${libelle}`);
  return x[0];
};
const sortDe = (nomDeMagie, nom) => parNom(regles.sorts.filter((s) => s.magie_id === magie(nomDeMagie).id), nom);
const amelioration = (cible, niveau) => regles.ameliorations.find((a) => a.cible === cible && a.niveau === niveau);
/**
 * La ligne de nonRepris des maîtrises d'un classeur d'avant la refonte (décision R153 : notées, pas reprises), au texte de la note datée de la base
 * vivante : les dés écrits [[famille, dés]] dans l'ordre des familles, puis les armes choisies écrites (« arme choisie : Flétrisseur (Tueur) DAGUES »).
 */
const ligneDAvant = (des, armes = '') => {
  const famille = (id) => M.trouver(regles.familles_armes, id);
  const texte = [des.map(([id, n]) => `${famille(id).nom} ${M.notationDesDes(famille(id).de, n)}`).join(', '), armes].filter(Boolean).join(' ; ');
  return `Maîtrises d'armes avant la refonte : « ${texte} » (non reprises : aucun choix n’est posé, les maîtrises se choisissent sur la fiche ; décision R153)`;
};

// ------------------------------------------------------------------ lecture des cases

test('lecture des cases : nombres, « a / b », cases cochées, marques', () => {
  assert.equal(nombreDe({ valeur: '20 600', texte: '20 600' }), 20600);
  assert.equal(nombreDe({ valeur: 20600, texte: '20 600' }), 20600);
  assert.equal(nombreDe('20600 / 23450'), 20600);
  assert.equal(nombreDe('Nd'), null);
  assert.equal(nombreDe('4d'), 4);
  assert.equal(nombreDe(null), null);
  assert.deepEqual(paireDe('45 / 60'), [45, 60]);
  assert.deepEqual(paireDe('60'), [60, null]);
  assert.deepEqual(paireDe(''), [null, null]);
  for (const oui of [{ valeur: true }, { valeur: 1, texte: 'TRUE' }, 'TRUE', 'VRAI', 'X', 'x', '✔', '✓', 'oui', 'Oui']) assert.equal(estCoche(oui), true, JSON.stringify(oui));
  for (const non of [{ valeur: false }, { valeur: 0, texte: 'FALSE' }, 'FALSE', 'FAUX', '', null, '0']) assert.equal(estCoche(non), false, JSON.stringify(non));
  for (const marque of ['✔', '2d ✓', 'x', '3d X', '●', '■', '★', '*']) assert.equal(porteUneMarque(marque), true, marque);
  for (const rien of ['2d', 'OFFENSIF', 'Max', '']) assert.equal(porteUneMarque(rien), false, rien);
});

test('case NOTE : notes du joueur avant le marqueur, lignes « Clé : valeur » après, lignes inconnues rendues aux notes', () => {
  const note = lireLaNote(['Mes notes', '', 'sur trois lignes', '', '', MARQUEUR_DES_NOTES, 'Exporté le 15/10/2026 depuis Maverick Center.', 'Bi-classé : oui',
    'Événement : Titre : texte', 'Événement : Autre', 'Choix à faire : Ethnie : Humain', 'Mode Hyper 100 % : …', 'Résistances au choix (non comptées) : X',
    'Une ligne écrite à la main', 'Sorts (suite) : Boule de feu (NM 2)'].join('\r\n'));
  assert.equal(note.marqueur, true);
  assert.equal(note.notes, 'Mes notes\n\nsur trois lignes');
  assert.deepEqual(note.valeurs, { biClasse: ['oui'], evenement: ['Titre : texte', 'Autre'], sorts: ['Boule de feu (NM 2)'] });
  assert.deepEqual(note.autres, ['Une ligne écrite à la main']);
  // les accessoires sans case, par emplacement
  assert.deepEqual(lireLaNote(`${MARQUEUR_DES_NOTES}\nAccessoire Ceinture : Boucle / +2 Initiative\naccessoire autre : Maudit`).valeurs.accessoires,
    [{ emplacement: 'ceinture', valeur: 'Boucle / +2 Initiative' }, { emplacement: 'autre', valeur: 'Maudit' }]);
  assert.deepEqual(lireLaNote('Sans marqueur\nBi-classé : oui'), { marqueur: false, notes: 'Sans marqueur\nBi-classé : oui', valeurs: {}, suites: new Map(), autres: [], doubles: [] });
  // des notes collées qui portent elles-mêmes le marqueur : seul le dernier sépare les notes des données
  const collees = lireLaNote(['Notes collées', MARQUEUR_DES_NOTES, 'Bi-classé : oui', 'Mes notes', '', MARQUEUR_DES_NOTES, 'Bi-classé : non'].join('\n'));
  assert.deepEqual([collees.notes, collees.valeurs], [`Notes collées\n${MARQUEUR_DES_NOTES}\nBi-classé : oui\nMes notes`, { biClasse: ['non'] }]);
  // une clé en double : la première ; les autres à part (nonRepris) ; les événements, une ligne chacun
  const doubles = lireLaNote([MARQUEUR_DES_NOTES, 'Bi-classé : non', 'Bi-classé : oui', 'Événement : Un', 'Événement : Deux', 'Accessoire Ceinture : A',
    'Accessoire Ceinture : B', 'Accessoire Autre : C'].join('\n'));
  assert.deepEqual(doubles.valeurs, { biClasse: ['non'], evenement: ['Un', 'Deux'], accessoires: [{ emplacement: 'ceinture', valeur: 'A' }, { emplacement: 'autre', valeur: 'C' }] });
  assert.deepEqual(doubles.doubles, ['Bi-classé : oui', 'Accessoire Ceinture : B']);
  const enDouble = ficheDuClasseur(regles, ordinateur({ BA54: [MARQUEUR_DES_NOTES, 'Bi-classé : non', 'Bi-classé : oui', 'Gains de niveau : niv. 2 : santé 15, chakra 0',
    'Gains de niveau : niv. 2 : santé 0, chakra 15'].join('\n') }));
  assert.equal(enDouble.fiche.mode_classe, 'mono');
  assert.deepEqual([enDouble.fiche.gains_sante, enDouble.fiche.gains_chakra], [15, 0]);
  assert.deepEqual(enDouble.nonRepris, ['Note : ligne « Bi-classé : oui » en double, seule la première de cette clé est lue',
    'Note : ligne « Gains de niveau : niv. 2 : santé 0, chakra 15 » en double, seule la première de cette clé est lue']);
  // la suite d'un texte coupé (lib/tableur-mesure.mjs) : par adresse, la première seulement ; une seconde pour la même case revient dans les notes
  const coupee = lireLaNote([MARQUEUR_DES_NOTES, 'Suite de la case AM55 : du texte ⏎ et la suite', 'suite de la case am55 : encore', 'Suite de la case : sans adresse'].join('\n'));
  assert.deepEqual(coupee.suites, new Map([['AM55', { valeur: 'du texte ⏎ et la suite', ligne: 'Suite de la case AM55 : du texte ⏎ et la suite' }]]));
  assert.deepEqual(coupee.autres, ['suite de la case am55 : encore', 'Suite de la case : sans adresse']);
  assert.equal(lireLaNote('').notes, null);
  assert.equal(lireLaNote(`\n${MARQUEUR_DES_NOTES}\nBi-classé : non`).notes, null);
  // des lignes illisibles : dites dans nonRepris
  const r = ficheDuClasseur(regles, ordinateur({ BA54: `${MARQUEUR_DES_NOTES}\nGains de niveau : niv. 2 : beaucoup\nNM offerts : Boule de feu\nNM du MJ : deux` }));
  assert.deepEqual(r.nonRepris, ['NM offerts : « Boule de feu » illisible', 'NM du MJ : « deux » illisible', 'Gains de niveau : « niv. 2 : beaucoup » illisibles']);
  // les NM du MJ, pour toute la fiche (décision R118)
  assert.equal(ficheDuClasseur(regles, ordinateur({ BA54: `${MARQUEUR_DES_NOTES}\nNM du MJ : 2` })).fiche.nm_mj, 2);
  // décision R169 : un livre de sort sur un sort qui n'est pas dans la liste (ici, aucun sort ni magie) est repris, en attente ; seul un sort inconnu des
  // règles est perdu ; un second livre du même sort aussi (R26)
  const livres = ficheDuClasseur(regles, ordinateur({ BA54: `${MARQUEUR_DES_NOTES}\nNM offerts : Boule de feu (livre 1) ; Sort imaginaire (livre 1) ; Boule de feu (livre 1)` }));
  const bouleDeFeu = 'magies/magie-du-feu#sort:boule-de-feu';
  assert.deepEqual([livres.fiche.sorts, livres.fiche.livres_sorts], [[], [{ sort_id: bouleDeFeu, rang: 1 }]]);
  assert.deepEqual(M.livresDe(regles, livres.fiche).map((l) => [l.sort_id, l.enAttente]), [[bouleDeFeu, true]]);
  assert.deepEqual(livres.nonRepris, ['NM offerts : « Sort imaginaire » (livre 1, MJ 0) introuvable dans les règles',
    'NM offerts : « Boule de feu » (livre 1) : un seul livre par sort (décision R26)']);

  // la case « Entraînement » de la fiche auto : les bonus d'entraînement (guide « Fiche de personnage : Capacités/Dons »), « 2 Magie | 10 Concentration »
  // ou « Magie 2 | Concentration 10 » (« % » permis)
  const attendu = new Map([['magie', 2], ['concentration', 10]]);
  assert.deepEqual(bonusDEntrainement(regles, '2 Magie | 10 Concentration'), attendu);
  assert.deepEqual(bonusDEntrainement(regles, 'Magie 2 | Concentration 10'), attendu);
  assert.deepEqual(bonusDEntrainement(regles, '2% Magie | Concentration 10 %'), attendu);
  assert.equal(bonusDEntrainement(regles, ''), null);
  assert.equal(bonusDEntrainement(regles, '2 Magie | beaucoup de Chance'), null);
});

test('disposition inconnue : une Error qui nomme les deux modèles', () => {
  assert.throws(() => ficheDuClasseur(regles, feuilleDeGrille([['Nom', 'Lucien']])), { message: ERREUR_DISPOSITION });
  assert.throws(() => ficheDuClasseur(regles, ordinateur({ AA21: 'AP de base ?' })), { message: ERREUR_DISPOSITION });
  assert.match(ERREUR_DISPOSITION, /Fiche-de-personnage-Maverick-V15\.2\.2 ordinateur/);
  assert.match(ERREUR_DISPOSITION, /fiche auto V15\.2\.2 \(onglet « Personnage »\)/);
});

// ------------------------------------------------------------------ les deux fiches auto du propriétaire
// Les fiches sont figées, les règles changent (le site de dev en est la source : CLAUDE.md, « Invariants transverses ») : seul ce qui vient du classeur
// (nom, XP, bourse, noms écrits…) est attendu tel quel ; ce qui dépend des règles est retrouvé ici comme l'import le fait (par la clé du nom, sinon par le
// dernier segment de l'identifiant), et contrôlé par des invariants (un nom introuvable part dans nonRepris, l'acquis du joueur est l'acquis écrit moins
// les bonus de la base, chaque déduction a sa remarque).

const segment = (id) => String(id ?? '').split(/[#:/]/).pop();
/** Les entrées d'une liste qu'écrit un texte du classeur : par la clé de leur nom, sinon par le dernier segment de leur identifiant (ancienne graphie). */
function selon(liste, ecrit) {
  const k = cle(ecrit);
  const parNom = liste.filter((x) => cle(x.nom) === k);
  return parNom.length ? parNom : liste.filter((x) => segment(x.id) === k);
}
/** Les noms des règles (et les clés de leurs identifiants) : un nom que nonRepris cite doit en être absent. */
const NOMS_DES_REGLES = new Set([...regles.races, ...regles.ethnies, ...regles.magies, ...regles.classes, ...regles.classes.flatMap((c) => [...c.specialites, ...c.dons]),
  ...regles.sorts, ...regles.armes, ...regles.armures, ...regles.armures_elementaires, ...regles.armes_elementaires, ...regles.materiaux_armes,
  ...regles.materiaux_bouclier, ...regles.boucliers, ...regles.metiers, ...regles.dieux, ...regles.competences].flatMap((x) => [cle(x.nom), segment(x.id)]));
/** Chaque ligne de nonRepris d'une fiche auto du propriétaire cite (entre « ») un nom absent des règles du moment. */
function verifierNonRepris(r) {
  for (const l of r.nonRepris) {
    const m = /« ([^»]+) »/.exec(l);
    assert.ok(m && !NOMS_DES_REGLES.has(cle(m[1])) && !NOMS_DES_REGLES.has(cle(sansMains(m[1]))), l);
  }
}
const sansMains = (nom) => nom.replace(/\s*\((?:une|deux) mains?\)\s*$/i, '');

/**
 * Le bonus du métier que le classeur a compté dans ses acquis (décision R72) : celui qu'écrit sa case L41 (bonusDuMetierEcrit), sinon celui de la base
 * (competencesDe) ; Map competence_id → points, et d'où il vient.
 */
function ancienMetier(values, f) {
  const lu = bonusDuMetierEcrit(regles, lue(values, 'L41'));
  if (lu) return { origine: 'classeur', points: lu };
  return { origine: 'base', points: new Map(M.competencesDe(regles, f).map((k) => [k.id, k.metier])) };
}

/**
 * L'acquis calculé (décision R104), compétence par compétence, comparé à l'acquis écrit, le métier que le classeur comptait remplacé par celui de la
 * base (R72) : plus que le calcul, une ligne de nonRepris ; moins, une remarque ; les choix d'acquis déduits (une remarque chacun) expliquent l'acquis
 * écrit de leurs compétences. Rend les remarques attendues.
 */
function verifierLesAcquis(values, r) {
  const f = r.fiche;
  const v = (a) => lue(values, a);
  const ancien = ancienMetier(values, f);
  assert.ok(f.competences.every((c) => !('acquis' in c)), 'l’acquis n’est plus saisi');
  const attendues = r.remarques.filter((x) => /^Acquis (au choix|à répartir) de .* déduit : /.test(x));
  const deduites = new Set(f.acquis_choix.map((x) => x.competence_id));
  for (const k of M.competencesDe(regles, f)) {
    const cases = CASES_COMPETENCES.find((c) => c.id === k.id);
    const ecrit = Number(v(cases.acquis) || 0);
    const ecart = ecrit - (ancien.points.get(k.id) ?? 0) + k.metier - k.acquis;
    const perdue = `Acquis ${k.nom} : « ${ecrit} » dans le classeur, ${k.acquis} calculé (l’acquis se calcule : entraînement, dons, métier, accessoires ; décision R104)`;
    const remarque = `Acquis ${k.nom} : ${ecrit} dans le classeur, ${k.acquis} calculé (entraînement, dons, métier, accessoires : décision R104)`;
    assert.equal(r.nonRepris.includes(perdue), ecart > 0, perdue);
    assert.equal(r.remarques.includes(remarque), ecart < 0, remarque);
    if (ecart < 0) attendues.push(remarque);
    if (deduites.has(k.id) && attendues.length) assert.ok(ecart <= 0, `${k.nom} : un choix déduit explique son acquis`);
  }
  return attendues;
}

/**
 * La remarque du métier d'un classeur qui ne vient pas de la page (R72), quand ce qu'il comptait (`ancien`, Map) n'est pas ce que donne la base :
 * « Métier X : le classeur comptait A +n… ; la base donne B +m… : les acquis suivent la base (R72) », dans l'ordre des compétences des règles.
 */
function remarqueDuMetier(f, ancien) {
  const ecrits = (m) => regles.competences.filter((k) => m.get(k.id)).map((k) => `${k.nom} +${m.get(k.id)}`).join(', ');
  const base = new Map(Object.entries(M.bonusDuMetier(regles, f).parCompetence).filter(([, n]) => n));
  const [avant, apres] = [ecrits(ancien), ecrits(base)];
  if (avant === apres) return null;
  return `Métier ${M.trouver(regles.metiers, f.metier_id).nom} : le classeur comptait ${avant || 'aucun bonus de compétence'} ; la base donne ${apres || 'aucun bonus de compétence'} : les acquis suivent la base (R72)`;
}

/** Ce que les deux fiches ont en commun : identité, alignement, bourse, XP, caractéristiques, compétences (scores gardés), sorts, inventaire, maîtrises. */
function verifierLeCommun(values, r) {
  const f = r.fiche;
  const v = (a) => lue(values, a);
  assert.equal(r.disposition, 'auto');
  verifierNonRepris(r);
  assert.equal(f.nom, v('I1'));
  assert.equal(f.surnom, v('S1'));
  assert.equal(f.lieu_origine, v('I3'));
  const unique = (liste, ecrit) => {
    const x = selon(liste, ecrit);
    return x.length === 1 ? x[0].id : null;
  };
  assert.equal(f.race_id, unique(regles.races, v('I2')));
  assert.equal(f.magie_innee_id, unique(regles.magies, v('S2')));
  assert.equal(f.magie_acquise_id, v('S3') ? unique(regles.magies, v('S3')) : null);
  assert.equal(f.ethnie_id, unique(regles.ethnies.filter((e) => e.race_id === f.race_id), v('C40')));
  assert.equal(f.metier_id, unique(regles.metiers, v('C41')));
  assert.deepEqual([f.alignement_loyal, f.alignement_chaotique, f.alignement_bon, f.alignement_mauvais], ['L5', 'M5', 'N5', 'O5'].map((a) => Number(v(a) || 0)));
  assert.deepEqual([f.bourse_pp, f.bourse_ro, f.bourse_rf], ['L6', 'Q6', 'W6'].map((a) => Number(v(a) || 0)));
  assert.equal(f.xp, Number(v('S11')));
  // niveaux de classe 20 et 2 au niveau global 11 : mono-classe (décision R2)
  assert.deepEqual([v('G9'), v('G11'), v('W8')], ['20', '2', '11']);
  assert.equal(f.mode_classe, 'mono');
  // classes et spécialités : celles qu'écrit le classeur (I9, I11), sinon celle des dons de spécialité écrits
  for (const [rang, aClasse, aSpecialite] of [[1, 'A9', 'I9'], [2, 'A11', 'I11']]) {
    const choix = f.classes.find((c) => c.rang === rang);
    assert.equal(choix?.classe_id ?? null, unique(regles.classes, v(aClasse)), aClasse);
    if (choix && v(aSpecialite)) assert.equal(choix.specialite_id, unique(M.trouver(regles.classes, choix.classe_id).specialites, v(aSpecialite)), aSpecialite);
  }
  // dons à choix : chacun est une option de la classe dont le nom est écrit, et son nom (ou l'ancienne graphie de son identifiant) est écrit dans ses lignes
  for (const [rang, lignes] of [[1, DONS.classe1], [2, DONS.classe2]]) {
    const choix = f.classes.find((c) => c.rang === rang);
    const classe = M.trouver(regles.classes, choix?.classe_id);
    const ecrits = lignes.map((l) => v(`C${l}`)).filter(Boolean);
    const prefixe = `${segment(classe?.id)}-`;
    const sienne = (d, ecrit) => cle(d.nom) === cle(ecrit) || segment(d.id) === cle(ecrit) || segment(d.id) === prefixe + cle(ecrit);
    for (const c of f.capacites.filter((x) => classe?.dons.some((d) => d.id === x.capacite_id))) {
      const d = classe.dons.find((x) => x.id === c.capacite_id);
      assert.equal(d.nature, 'choix', d.id);
      assert.ok(ecrits.some((e) => sienne(d, e)), `${d.nom} : écrit dans le classeur`);
    }
    // et chaque don à choix écrit (le seul de ce nom dans sa classe) est repris, s'il va avec la spécialité
    for (const e of ecrits) {
      const d = classe?.dons.filter((x) => sienne(x, e));
      if (d?.length === 1 && d[0].nature === 'choix' && (!d[0].specialite_id || d[0].specialite_id === choix.specialite_id)) {
        assert.ok(f.capacites.some((x) => x.capacite_id === d[0].id), `${e} : repris`);
      }
    }
  }
  assert.equal(f.capacites.length, new Set(f.capacites.map((c) => c.capacite_id)).size);
  for (const c of CASES_CARACTERISTIQUES) {
    const ligne = f.caracteristiques.find((x) => x.caracteristique_id === c.id);
    assert.deepEqual([ligne.base, ligne.croix], [Number(v(c.base)), c.croix.filter((a) => v(a) === 'TRUE').length], c.id);
  }
  // le +1 de la magie innée sur sa caractéristique (case bonus du classeur)
  const bonus = CASES_CARACTERISTIQUES.filter((c) => v(c.bonus)).map((c) => c.id);
  assert.deepEqual(bonus, [regles.magies.find((m) => m.id === f.magie_innee_id).caracteristique_id]);
  // compétences : le naturel tel quel ; chaque score du classeur retrouvé par le site, à l'acquis près (calculé : décision R104)
  const calcul = competencesDe(regles, f);
  const ancien = ancienMetier(values, f);
  for (const c of CASES_COMPETENCES) {
    const ligne = f.competences.find((x) => x.competence_id === c.id);
    const k = calcul.find((x) => x.id === c.id);
    assert.equal(ligne?.naturel ?? 0, Number(v(c.naturel) || 0), c.id);
    // le total du classeur compte l'acquis écrit ; le site, l'acquis calculé (R104)
    if (k.score !== null) assert.equal(k.score, Number(v(c.total)) - Number(v(c.acquis) || 0) + k.acquis, `score ${c.id}`);
  }
  // maîtrises (décision R153) : aucun choix posé ; les dés « Nd » de la fiche auto, plus que ceux du calcul (les familles imposées), sont notés en une
  // ligne de nonRepris, tous, dans l'ordre des familles, au texte de la note datée de la base vivante
  assert.deepEqual(f.maitrise_choix, []);
  const ecritsDes = new Map(MAITRISES.map((m) => [m.famille, Number(v(`${m.cote === 'gauche' ? 'AI' : 'AN'}${m.ligne}`).replace('d', ''))]));
  const calcules = M.maitrisesParFamille(regles, f);
  const notees = calcules.filter((m) => ecritsDes.get(m.famille) > maitriseDArme(regles).desSansMaitrise)
    .map((m) => `${m.nom} ${M.notationDesDes(M.trouver(regles.familles_armes, m.famille).de, ecritsDes.get(m.famille))}`);
  const ligne = `Maîtrises d'armes avant la refonte : « ${notees.join(', ')} » (non reprises : aucun choix n’est posé, les maîtrises se choisissent sur la fiche ; décision R153)`;
  const enTrop = calcules.some((m) => ecritsDes.get(m.famille) > m.des);
  assert.ok(notees.length && enTrop, 'la fiche auto a des dés que le calcul sans choix ne donne pas');
  assert.deepEqual(r.nonRepris.filter((x) => x.startsWith('Maîtrises d')), [ligne]);
  // sorts : chaque ligne écrite, retrouvée parmi les sorts des magies du personnage, avec son NM (rien d'offert : la fiche auto ne le dit pas) ; un sort
  // que les règles n'ont plus part dans nonRepris (verifierNonRepris)
  const magies = [f.magie_innee_id, f.magie_acquise_id].filter(Boolean);
  const ecrits = AUTO.sorts.lignes.filter((l) => v(`AA${l}`)).map((l) => [v(`AA${l}`), Number(v(`AY${l}`) || 0)])
    .map(([nom, nm]) => [selon(regles.sorts.filter((s) => magies.includes(s.magie_id)), nom), nm]).filter(([s]) => s.length === 1);
  assert.deepEqual(f.sorts.map((s) => [s.sort_id, s.niveau_maitrise, s.rang]), ecrits.map(([[s], nm], i) => [s.id, nm, i + 1]));
  assert.deepEqual(f.livres_sorts, [], 'aucun livre : la fiche auto ne le dit pas');
  assert.equal(f.nm_mj, 0, 'la fiche auto n’écrit pas de NM du MJ');
  assert.ok(f.sorts.length >= 1);
  // inventaire : colonne par colonne, les lignes nommées ; la ressource de ce nom exact (comme la page)
  const objets = AUTO.inventaire.colonnes.flatMap((c) => AUTO.inventaire.lignes.map((l) => [v(`${c.nom}${l}`), v(`${c.quantite}${l}`)])).filter(([nom]) => nom);
  assert.deepEqual(f.inventaire, objets.map(([nom, q], i) => ({ rang: i + 1, nom, quantite: Number(q), ressource_id: regles.ressources.find((x) => x.nom === nom)?.id ?? null })));
  // valeurs du moment au maximum (null), corruption 0 (null)
  assert.deepEqual([v('D14'), v('K14'), v('R14')], [v('F14'), v('M14'), v('T14')]);
  assert.deepEqual([f.sante_actuelle, f.chakra_actuel, f.barriere_actuelle, f.barre4_actuelle, f.corruption, f.posture_id], [null, null, null, null, null, null]);
  // gains de niveau (deux totaux, décision R73 : « gains = maximum lu − le reste du calcul ») : les maximums du classeur retrouvés, un total dans la
  // plage du niveau (points et dés atteints)
  const a = attributsDe(regles, f);
  assert.deepEqual([a.sante, a.chakra], [Number(v('F14')), Number(v('M14'))]);
  const n = regles.niveaux.find((x) => x.niveau === Number(v('W8')));
  const total = f.gains_sante + f.gains_chakra;
  assert.ok(total >= n.points_attributs_cumul + n.de_attributs_min_cumul && total <= n.points_attributs_cumul + n.de_attributs_max_cumul, `gains ${total}`);
  assert.equal(M.gainsDeNiveau(regles, f).hors, false);
  assert.equal(r.image, null);
  assert.equal(r.portraitGarde, false);
  assert.equal(f.notes, v('BA54') || null);
  // l'entraînement (décision R104) : les compétences de la case L42, une ligne chacune ; illisible, une ligne de texte libre par ligne de la case
  const lus = bonusDEntrainement(regles, v('L42'));
  assert.deepEqual(f.entrainements, lus ? [...lus].map(([competence_id, valeur], i) => ({ rang: i + 1, competence_id, valeur, texte: null }))
    : entrainementEnLignes(v('L42')));
  // ni la solidité de la fiche auto (AK15, AX15 : un maximum calculé) ni rien d'autre des armes
  assert.ok(f.armes.every((x) => !('durabilite' in x)));
  // les remarques : celles des acquis, du métier (R72), des gains de niveau
  const remarques = verifierLesAcquis(values, r);
  const metier = remarqueDuMetier(f, ancienMetier(values, f).points);
  if (metier) remarques.push(metier);
  remarques.push(`Gains de niveau déduits des maximums du classeur (santé ${v('F14')}, chakra ${v('M14')}) : santé ${f.gains_sante}, chakra ${f.gains_chakra}`);
  for (const x of remarques) assert.ok(r.remarques.includes(x), x);
  return remarques;
}

test('fiche auto de Lucien : tout ce que le classeur choisit est repris, chaque déduction a sa remarque', () => {
  const r = importer(LUCIEN);
  const f = r.fiche;
  const v = (a) => lue(LUCIEN, a);
  const remarques = verifierLeCommun(LUCIEN, r);
  assert.equal(f.dieux[0]?.dieu_id ?? null, selon(regles.dieux, v('S5'))[0]?.id ?? null, '« Pas de Dieu choisi » est un dieu de la liste');
  // le métier (décision R72, « Lucien : Connaissance 3 (au lieu de 4) ») : le classeur comptait « 4% Connaissance » (L41) ; l'acquis se calcule
  // (décision R104) : celui de la base y entre, avec les dons, l'entraînement et les accessoires
  assert.match(v('L41'), /^4% Connaissance\./);
  assert.deepEqual(bonusDuMetierEcrit(regles, v('L41')), new Map([['connaissance', 4]]));
  assert.equal(v('I32'), '4');
  const connaissance = competencesDe(regles, f).find((k) => k.id === 'connaissance');
  assert.equal(connaissance.metierBrut, M.bonusDuMetier(regles, f).parCompetence.connaissance, 'le bonus de la base');
  assert.equal(connaissance.acquis, connaissance.entrainement + connaissance.dons + connaissance.metier + connaissance.accessoire);
  // « Balade guerrière » (C51) : retrouvée par l'identifiant quand la base écrit le nom autrement (« Ballade guerrière » à l'import, décision 0006)
  assert.equal(v('C51'), 'Balade guerrière');
  // l'accessoire « Compétence » (Chef) : l'effet de la caractéristique écrite dont la fourchette contient la valeur tirée ; sa compétence, celle dont
  // l'acquis écrit moins le métier et les bonus d'entraînement (L42) vaut la valeur tirée
  const chef = f.accessoires.find((a) => a.emplacement === 'chef');
  const effetChef = M.trouver(regles.accessoires, chef.accessoire_effet_id);
  const tiree = Number.parseFloat(v('AA31'));
  const caracteristique = regles.caracteristiques.find((k) => cle(k.nom) === cle(v('AA30')));
  assert.deepEqual([effetChef.propriete, effetChef.caracteristique_id, chef.valeur], ['competence', caracteristique.id, tiree]);
  assert.ok(tiree >= effetChef.min && tiree <= effetChef.max);
  const entrainement = bonusDEntrainement(regles, v('L42'));
  const ancien = bonusDuMetierEcrit(regles, v('L41'));
  const candidates = regles.competences.filter((k) => k.caracteristique_id === caracteristique.id).filter((k) => {
    const cases = CASES_COMPETENCES.find((c) => c.id === k.id);
    return Number(v(cases.acquis) || 0) - (ancien.get(k.id) ?? 0) - (entrainement.get(k.id) ?? 0) === tiree;
  });
  assert.equal(candidates.length, 1);
  assert.equal(chef.competence_id, candidates[0].id);
  const ecrit = Number(v(CASES_COMPETENCES.find((c) => c.id === chef.competence_id).acquis));
  const deduite = r.remarques.find((x) => x.startsWith(`Compétence de l'accessoire Chef (${effetChef.libelle} ${tiree}) déduite : ${candidates[0].nom} (acquis ${ecrit} = `));
  assert.ok(deduite?.endsWith(`entraînement ${entrainement.get(chef.competence_id)} + accessoire ${tiree})`), deduite);
  remarques.push(deduite);
  // les autres accessoires : la propriété et le libellé du classeur, tels quels dans la table, sinon en texte libre (avec une remarque)
  for (const a of f.accessoires.filter((x) => x.emplacement !== 'chef')) {
    const effet = M.trouver(regles.accessoires, a.accessoire_effet_id);
    assert.ok(effet ? !a.texte : a.texte, a.emplacement);
  }
  // armes : « (une main) » ignorée ; la composition écrite, le fer par défaut (décision R49) ; « Effet en plus » (AA13) est une formule de la fiche
  // auto (=BDD!AJ36, relevée le 2026-10-15 : on y lit l'effet du catalogue puis celui du matériau), aucune saisie du joueur : rien n'en est tiré
  assert.match(v('AA10'), /\(une main\)$/);
  const armes = [['AA10', 'AE10'], ['AN10', 'AR10']].map(([nom, composition]) => ({ arme: selon(regles.armes, sansMains(v(nom))), composition: v(composition) }));
  assert.deepEqual(f.armes.map((a) => [a.rang, a.arme_id, a.materiau_id, a.effet_en_plus]), armes.map((x, i) => [i + 1, x.arme[0].id,
    x.composition ? selon(regles.materiaux_armes, x.composition)[0].id : regles.materiau_arme_defaut, null]));
  // armure : l'armure complète écrite ; l'élément « Nécromancie », le nom d'une magie : l'armure élémentaire de cette magie et de la catégorie de
  // l'armure (armure_elementaire.magie_id), et une remarque ; « +5 » : son amélioration de niveau 5
  const vetement = selon(regles.armures, v('AD21'))[0];
  const necromancie = selon(regles.magies, v('AS21'))[0] ?? regles.magies.find((m) => segment(m.id).endsWith(cle(v('AS21'))));
  const elementaire = regles.armures_elementaires.find((x) => x.magie_id === necromancie.id && x.categorie === vetement.type);
  assert.equal(v('AT20'), 'Aucune');
  const armure = (x) => [x.armure_id, x.armure_amelioration_id, x.armure_elementaire_id, x.armure_amelioration_elementaire_id, x.armure_parties];
  assert.deepEqual(armure(f), [vetement.id, null, elementaire.id, amelioration('armure_elementaire', Number(v('AX21'))).id, []]);
  const element = `Élément d'armure déduit de la magie « ${necromancie.nom} » et de la catégorie « ${vetement.type} » : ${elementaire.nom}`;
  assert.ok(r.remarques.includes(element));
  remarques.push(element);
  assert.deepEqual([f.bouclier_classe_id, f.bouclier_materiaux], [null, []]);
  assert.equal(f.evenements, `${v('C71')} : ${v('L71')}\n${v('C72')} : ${v('L72')}`);
  // les NM du classeur, plus que les NM gagnés : tous comptés, une remarque
  const nm = M.maitriseDesSorts(regles, f);
  if (nm.comptes > nm.limite) {
    const x = `NM des sorts : les ${nm.total} NM du classeur sont tous comptés (${nm.disponibles} gagnés par les niveaux) ; le classeur ne dit pas lesquels viennent d'un livre (à noter dans l'entraînement) ou du MJ (à noter à côté du décompte des NM)`;
    assert.ok(r.remarques.includes(x));
    remarques.push(x);
  }
  // les textes libres des accessoires
  remarques.push(...r.remarques.filter((x) => /^Accessoire .* gardé en texte libre \(non compté\)$/.test(x)));
  assert.deepEqual([...r.remarques].sort(), [...remarques].sort(), 'aucune autre remarque');
});

test('fiche auto de Louise : bi-magie, amélioration écrite « +N (effet) », anciennes graphies, métier qui a changé', () => {
  const r = importer(LOUISE);
  const f = r.fiche;
  const v = (a) => lue(LOUISE, a);
  const remarques = verifierLeCommun(LOUISE, r);
  assert.ok(v('S3'), 'deux magies');
  assert.equal(v('I11'), '', 'la classe 2 sans spécialité écrite');
  assert.deepEqual(f.dieux, []);
  // le métier (décision R72, « Louise : Esquive 3, Réflexe 3, Ruse 0 (au lieu de 2) ») : le classeur comptait « +2% Reflexe, Esquive et Ruse » (L41),
  // l'acquis se calcule (décision R104) : les bonus de la base y entrent (verifierLesAcquis, la remarque de synthèse)
  assert.match(v('L41'), /Reflexe, Esquive et Ruse/);
  assert.deepEqual(bonusDuMetierEcrit(regles, v('L41')), new Map([['esquive', 2], ['reflexe', 2], ['ruse', 2]]));
  const competences = competencesDe(regles, f);
  for (const id of ['esquive', 'reflexe', 'ruse']) {
    assert.equal(lue(LOUISE, CASES_COMPETENCES.find((c) => c.id === id).acquis), '2', id);
    const k = competences.find((x) => x.id === id);
    assert.equal(k.metierBrut, M.bonusDuMetier(regles, f).parCompetence[id] ?? 0, `${id} : le bonus de la base`);
    assert.equal(k.acquis, k.entrainement + k.dons + k.metier + k.accessoire, id);
  }
  // arme : la composition écrite (Mythril), « +5 » : l'amélioration de niveau 5 ; « Passe barrière », sous l'effet du catalogue, vient de la formule (le
  // matériau) : pas d'effet en plus
  const rasoir = selon(regles.armes, v('AA10'));
  assert.equal(v('AA13').split('\n').length, 2);
  assert.deepEqual(f.armes, rasoir.length === 1 ? [{
    rang: 1, arme_id: rasoir[0].id, materiau_id: selon(regles.materiaux_armes, v('AE10'))[0].id, amelioration_id: amelioration('arme', Number(v('AI13').replace('+', ''))).id,
    arme_elementaire_id: null, effet_en_plus: null,
  }] : []);
  // armure : « Armure Vif Argent complet », l'ancienne graphie retrouvée par l'identifiant ; « +4 (+8 AP/AM) » : l'amélioration de niveau 4, si c'est son effet
  const vifArgent = selon(regles.armures, v('AD21'));
  assert.equal(vifArgent.length, 1);
  const [, niveau, effet] = /^\s*\+(\d+)\s*\(([^)]*)\)\s*$/.exec(v('AT20'));
  const a4 = amelioration('armure', Number(niveau));
  const attendue = a4 && cle(a4.effet).startsWith(cle(effet)) ? a4.id : null;
  assert.deepEqual([f.armure_id, f.armure_amelioration_id, f.armure_elementaire_id, f.armure_amelioration_elementaire_id, f.armure_parties],
    [vifArgent[0].id, attendue, null, null, []]);
  // accessoires : la propriété (« DÉFENSE ») et le libellé du classeur, tels quels dans la table ; sinon l'accessoire n'est pas repris (plus d'effet hors
  // table : décision R97), une ligne dans nonRepris
  for (const [emplacement, adresse] of [['chef', 'AA30'], ['collier', 'AI30'], ['bracelet-1', 'AA33'], ['bracelet-2', 'AI33'], ['bague-1', 'AA36']]) {
    const a = f.accessoires.find((x) => x.emplacement === emplacement);
    const effets = regles.accessoires.filter((x) => x.propriete === 'defense' && cle(x.libelle) === cle(v(adresse)));
    if (effets.length) assert.equal(a.accessoire_effet_id, effets[0].id, emplacement);
    else {
      assert.equal(a, undefined, emplacement);
      const x = `Accessoire ${M.EMPLACEMENTS_ACCESSOIRES.find(([e]) => e === emplacement)[1]} : « ${v(adresse)} » (DÉFENSE) ne correspond à aucun effet de la table des accessoires`;
      assert.ok(r.nonRepris.includes(x), x);
    }
  }
  assert.equal(f.evenements, null);
  assert.deepEqual([...r.remarques].sort(), [...remarques].sort(), 'aucune autre remarque');
});

// La ceinture des fiches auto est en AQ29 (nom) et AX29 (quantité), AQ32/AX32, AQ35/AX35 : « CEINTURE » en AQ28 dans les deux fiches du propriétaire.
const CEINTURE_DES_FICHES = [['AQ29', 'AX29'], ['AQ32', 'AX32'], ['AQ35', 'AX35']];
test('fiches auto : la ceinture (nom et quantité)', () => {
  assert.deepEqual(AUTO.ceinture.map((c) => [c.nom, c.quantite]), CEINTURE_DES_FICHES);
  for (const values of [LUCIEN, LOUISE]) {
    assert.equal(lue(values, 'AQ28'), 'CEINTURE');
    const attendue = CEINTURE_DES_FICHES.map(([nom, q], i) => ({ rang: i + 1, nom: lue(values, nom), quantite: Number(lue(values, q)), ressource_id: regles.ressources.find((x) => x.nom === lue(values, nom))?.id ?? null }));
    assert.deepEqual(importer(values).fiche.ceinture, attendue);
  }
});

test('fiche auto : ce qui n’a pas de place sur le site part dans nonRepris, une ligne chacun, avec sa valeur', () => {
  const louise = (changements) => importer(avec(LOUISE, changements));
  // un sort d'une autre magie, un sort inconnu
  let r = louise({ AA64: 'Boule de feu', AY64: '2', AA65: 'Sort inventé', AY65: '1' });
  assert.ok(r.nonRepris.includes('Sort « Boule de feu » (NM 2) : absent des magies du personnage'));
  assert.ok(r.nonRepris.includes('Sort « Sort inventé » (NM 1) : introuvable dans les règles'));
  assert.ok(!r.fiche.sorts.some((s) => s.sort_id === sortDe('Feu', 'Boule de feu').id));
  // une arme inconnue : son nom, sa composition et ses dégâts
  // (la fiche de Louise a un accessoire hors de la table : déjà dans nonRepris, décision R97)
  const deLouise = louise({}).nonRepris;
  r = louise({ AA10: 'Épée inventée' });
  assert.deepEqual(r.nonRepris.filter((x) => !deLouise.includes(x)), ['Arme 1 : « Épée inventée » (Mythril, 5D10+6+8) introuvable dans les règles']);
  assert.deepEqual(r.fiche.armes, []);
  // une ethnie qui n'est pas de la race ; une magie acquise refusée par les règles (refusMagieAcquise)
  r = louise({ C40: 'Humain Lunaire', S3: 'Lumière' });
  assert.ok(r.nonRepris.includes('Ethnie : « Humain Lunaire » introuvable parmi les ethnies de la race Humain'));
  assert.ok(r.nonRepris.includes('Magie acquise « Lumière » : c’est déjà la magie innée'));
  assert.equal(r.fiche.magie_acquise_id, null);
  // un don inconnu de la classe ; un don à choix de l'autre spécialité (Mage Rubis), écarté comme le fait la page (donsValables)
  r = louise({ C55: 'Coup de génie', C51: don('Mage Rouge', 'Destructeur').nom });
  assert.ok(r.nonRepris.includes('Don de la classe 1 (Mage Rouge) : « Coup de génie » introuvable dans les règles'));
  assert.ok(r.nonRepris.includes('Don « Destructeur » (Mage Rouge) : hors des classes ou de la spécialité de la fiche'));
  assert.ok(!r.fiche.capacites.some((c) => c.capacite_id === don('Mage Rouge', 'Destructeur').id));
  // l'ambidextrie cochée (décision R46) ; un objet en quantité 0
  r = louise({ AU8: 'TRUE', AA46: 'Corde', AF46: '0' });
  assert.ok(r.nonRepris.includes('Ambidextrie : cochée dans le classeur ; la fiche calcule l’attaque à deux armes d’après les armes portées (décision R46)'));
  assert.ok(r.nonRepris.includes('Inventaire : « Corde » en quantité 0'));
  // une ethnie qui ne va pas avec la magie innée, remplacée par celle qu'impose la magie (ethnieImposee) : Drakos Rouge (Feu) pour un Drakos de Lumière
  const drakos = parNom(regles.races, 'Drakos');
  r = louise({ I2: 'Drakos', C40: 'Drakos Rouge', S3: '' });
  const beige = regles.ethnies.find((e) => e.race_id === drakos.id && e.magie_id === magie('Lumière').id);
  assert.equal(r.fiche.ethnie_id, beige.id);
  assert.ok(r.nonRepris.includes(`Ethnie « Drakos Rouge » : remplacée par ${beige.nom}, la seule de la race qui aille avec la magie innée Lumière`));
  // un maximum de santé sous ce que la fiche calcule sans gains : santé 0, le chakra déduit, à vérifier (et le total hors de la plage du niveau)
  r = louise({ F14: '5' });
  const sans = attributsDe(regles, { ...r.fiche, gains_sante: 0, gains_chakra: 0 });
  const g = M.gainsDeNiveau(regles, r.fiche);
  assert.deepEqual([r.fiche.gains_sante, r.fiche.gains_chakra], [0, Number(lue(LOUISE, 'M14')) - sans.chakra]);
  assert.ok(g.hors);
  assert.ok(r.remarques.includes(`Gains de niveau déduits des maximums du classeur (santé 5, chakra ${lue(LOUISE, 'M14')}) : santé 0 (maximum sous les ${sans.sante} que la fiche calcule sans gains), chakra ${r.fiche.gains_chakra} : hors du total à saisir (${g.min} à ${g.max}), à vérifier`), r.remarques.join('\n'));
});

// ------------------------------------------------------------------ le modèle « ordinateur »

test('modèle ordinateur vierge : une fiche vide, ses libellés figés ne sont pas des valeurs', () => {
  assert.equal(lue([], 'A1'), '');
  assert.equal(VIERGE.cellules.get('C41').texte.replace(/\s/g, ' '), 'Métier ?');
  assert.equal(VIERGE.cellules.get('C42').texte, 'Entraînement');
  const r = ficheDuClasseur(regles, VIERGE);
  assert.equal(r.disposition, 'ordinateur');
  assert.deepEqual([r.nonRepris, r.remarques, r.image, r.portraitGarde], [[], [], null, false]);
  assert.equal(r.fiche.metier_id, null);
  // les cases « 2d » à « 5d » du modèle ne sont pas des dés atteints : rien à dire (nonRepris vide), aucun choix de maîtrise
  assert.deepEqual(r.fiche.maitrise_choix, []);
  assert.equal(r.fiche.posture_id, null);
  assert.deepEqual(r.fiche.caracteristiques.map((c) => c.base), [1, 1, 1, 1, 1, 1]);
  for (const cle_ of ['classes', 'competences', 'capacites', 'sorts', 'armes', 'armure_parties', 'accessoires', 'inventaire', 'ceinture']) assert.deepEqual(r.fiche[cle_], [], cle_);
  assert.deepEqual([r.fiche.gains_sante, r.fiche.gains_chakra], [0, 0]);
  assert.deepEqual([r.fiche.armure_id, r.fiche.armure_amelioration_id, r.fiche.armure_elementaire_id, r.fiche.armure_amelioration_elementaire_id], [null, null, null, null]);
});

test('modèle ordinateur : maîtrises par remplissage et par marque, posture marquée, valeurs du moment « a / b »', () => {
  const epees = MAITRISES.find((m) => m.famille === 'epees');
  const arbalete = MAITRISES.find((m) => m.famille === 'arbalete');
  const [e2, e3] = casesDesDes(epees);
  const [a2, a3, a4] = casesDesDes(arbalete);
  const feuille = ordinateur({
    I2: 'Humain', S2: 'Feu', [a2]: 'x', [a3]: '3d ✔', [a4]: '4d', BI23: '✔ VIGILANCE', D14: '30 / 41', K14: '20 / 38', R14: '23 / 23', K15: '5 / 43', D15: '',
  }, { remplis: { [e2]: '808080', [e3]: 'FF0000' } });
  const lu = ficheDuClasseur(regles, feuille);
  const f = lu.fiche;
  // les dés lus, ÉPÉES par remplissage, ARBALÈTE par marques : un classeur d'avant la refonte, ses dés notés, pas repris (décision R153)
  assert.deepEqual([f.maitrise_choix, lu.nonRepris], [[], [ligneDAvant([['epees', 3], ['arbalete', 3]])]]);
  assert.equal(f.posture_id, 'guide/postures#posture:vigilance');
  assert.deepEqual([f.sante_actuelle, f.chakra_actuel, f.barriere_actuelle, f.corruption, f.barre4_actuelle], [30, 20, null, 5, null]);
  const deux = ficheDuClasseur(regles, ordinateur({ BA16: '✔ OFFENSIF', BR16: 'X DEFENSIF' }));
  assert.equal(deux.fiche.posture_id, null);
  assert.deepEqual(deux.nonRepris, ['Posture du moment : plusieurs postures marquées (✔ OFFENSIF, X DEFENSIF)']);
});

test('modèle ordinateur : une fiche écrite par la page dans l’ancienne écriture (marqueur, clés de la note, lignes des cases) se relit en entier, sauf les pièces d’armure en trop (R95)', () => {
  const guerrier = classe('Guerrier');
  const coursier = parNom(regles.metiers, 'Coursier');
  const rangAChoisir = coursier.bonus.find((b) => b.options.length > 1);
  const epeeLongue = parNom(regles.armes, 'Épée Longue');
  const epeeDeFeu = ELEMENTS.epeeDeFeu;
  const [torse, casque] = [regles.armures[0], regles.armures[1]];
  const elementaire = regles.armures_elementaires[0];
  const competenceA = regles.accessoires.find((a) => a.propriete === 'competence' && a.caracteristique_id === 'agilite' && a.min <= 7 && a.max >= 7);
  const parCategorie = regles.accessoires.find((a) => a.effets.some((c) => c.cible === 'degats_famille'));
  const note = ['Mes notes', 'sur deux lignes', '', MARQUEUR_DES_NOTES, 'Exporté le 15/10/2026 depuis Maverick Center.', 'Bi-classé : non',
    'Gains de niveau : niv. 2 : santé 10, chakra 5 ; niv. 3 : santé 15, chakra 0 ; niv. 4 : santé 0, chakra 15 ; niv. 5 : santé 5, chakra 10, dé chakra 6',
    'NM offerts : Boule de feu (livre 1, MJ 1)', 'Accessoire Ceinture : Ceinture de force / Caractéristique : Force', 'Accessoire Autre : Effet : Un porte-clé',
    'Sorts (suite) : Cautérisation (NM 2)', 'Inventaire (suite) : Lanterne ×2 ; Parchemin vierge', 'Événement : Cinquième : au-delà de la case',
    'Résistances au choix (non comptées) : —', 'Mode Hyper 100 % : —', 'Choix à faire : —', 'Une ligne que la page n’écrit pas'].join('\n');
  const feuille = ordinateur({
    I1: 'Essai', S1: 'Le Test', I3: 'Champieu', I2: 'Humain', S2: 'Feu', C40: 'Humain Central', S5: 'Mirada', I4: 'Loyal Neutre',
    L5: 8, M5: 1, N5: 2, O5: 3, L6: 1, Q6: 245, W6: 50, A9: 'Guerrier', G9: 10, W8: 5, S11: `${xpDuNiveau(5)} / ${xpDuNiveau(6)}`,
    E18: 3, M18: 2, U18: 2, E19: 2, M19: 3, U19: 3, H18: 'X', P19: 'X', Q19: 'X',
    G22: 10, T33: 5, V33: 12,
    C41: 'Coursier', L41: `${coursier.bonus.map((b) => (b === rangAChoisir ? `${b.texte} → Équilibre` : b.texte)).join('\n')}`,
    C43: 'Contact', C45: 'Brave', C47: 'Épéiste', C49: 'Duelliste',
    AA10: epeeLongue.nom, AG10: '1D10+2',
    AA13: ['Composition : Acier', `Amélioration : niv. 2 — ${amelioration('arme', 2).effet}`, `Élément : ${epeeDeFeu.nom}`,
      `Amélioration de l’élément : niv. 1 — ${amelioration('arme', 1).effet}`, epeeLongue.effet, 'Effet en plus : Première ligne', 'Seconde ligne'].join('\n'),
    AQ21: [`Torse : ${torse.nom} (AP ${torse.ap}, AM ${torse.am}) · Amélioration : niv. 1 — ${amelioration('armure', 1).effet}`,
      `Casque : ${casque.nom} (AP ${casque.ap}, AM ${casque.am}) · Élément : ${elementaire.nom} (AP ${elementaire.ap}, AM ${elementaire.am}) · Amélioration de l’élément : niv. 2 — ${amelioration('armure_elementaire', 2).effet}`].join('\n'),
    AD22: `${torse.nom}, ${casque.nom}`,
    AA26: 'Targe', AF26: 'Bois ×1, Fer ×1',
    AD29: `Couronne\nCompétence : ${competenceA.libelle} = 7\n→ Équilibre`, AL29: 'Attributs : +10 Santé\nMaudit', AD32: 'Effet : Porte-bonheur',
    AL32: `Attaque : ${parCategorie.libelle}\n→ ÉPÉES`,
    AR29: 'Super fiole verte ×2', AR32: 'Ration',
    AA40: 'Briquet', AA41: 'Ration ×3', AG40: 'Corde (x2)', AG41: 'Perche (4)',
    AA55: 'Boule de feu', AY55: 3, AA56: 'Fer brûlant', AY56: 1,
    C71: 'Naissance', L71: 'À Champieu', L72: 'Une ligne sans titre',
    D14: '41 / 41', K14: '30 / 38', K15: '0 / 38',
    BA54: note,
  });
  const r = ficheDuClasseur(regles, feuille);
  const f = r.fiche;
  // les pièces d'armure d'un classeur d'avant la décision R95 : la fiche garde la première dans l'ordre des emplacements (le casque), devenue l'armure
  // complète (une remarque), le torse va dans nonRepris
  // ce que la fiche n'a plus (décision R97) : le nom et l'effet hors table d'un accessoire, la Ceinture et « Autre »
  assert.deepEqual(r.nonRepris, [
    'Accessoire Chef, nom : « Couronne » (un accessoire n’a plus de nom : décision R97)',
    'Accessoire Bracelet 1, effet hors table : « Porte-bonheur » (décision R97)',
    'Accessoire Ceinture : « Ceinture de force / Caractéristique : Force » (la fiche n’a plus d’emplacement Ceinture ni Autre : décision R97)',
    'Accessoire Autre : « Effet : Un porte-clé » (la fiche n’a plus d’emplacement Ceinture ni Autre : décision R97)',
    'Acquis Équilibre : « 12 » dans le classeur, 9 calculé (l’acquis se calcule : entraînement, dons, métier, accessoires ; décision R104)',
    // décision R401 : l'élément posé sur une arme d'un classeur d'avant n'est pas repris ; l'arme garde matériau et amélioration
    `Arme 1 (${epeeLongue.nom}), élément : « ${epeeDeFeu.nom} » (amélioration de l’élément « niv. 1 — ${amelioration('arme', 1).effet} ») : une arme élémentaire est désormais une des 42 armes du tableau, issue d’une arme de base précise ; non repris (décision R401)`,
    `Armure (Torse : ${torse.nom}) : une fiche ne porte plus qu’une armure complète (décision R95)`,
  ]);
  // l'acquis se calcule (décision R104) : les 3 points d'Équilibre que l'acquis écrit a de plus que le calcul (ceux du joueur) ne sont pas repris ; les
  // 10 % à répartir de l'Humain central ne se déduisent pas (ils restent à faire) ; les dons du Guerrier, que la page d'avant ne comptait pas, en
  // donnent plus (une remarque chacun)
  const plusQueLeClasseur = (nom, n) => `Acquis ${nom} : 0 dans le classeur, ${n} calculé (entraînement, dons, métier, accessoires : décision R104)`;
  const plus = competencesDe(regles, f).filter((k) => k.dons);
  assert.deepEqual(r.remarques, [
    ...plus.map((k) => plusQueLeClasseur(k.nom, k.acquis)),
    `Armure (Casque : ${casque.nom}) : devenue l’armure complète de la fiche (décision R95)`,
  ]);
  assert.ok(plus.length >= 2, plus.map((k) => k.id).join());
  assert.deepEqual(f.acquis_choix, []);
  assert.ok(M.choixEnAttente(regles, f).some((c) => c.libelle === 'Acquis Adaptation humaine : 10 % à répartir'));
  assert.deepEqual([f.nom, f.surnom, f.lieu_origine, f.race_id, f.magie_innee_id, f.ethnie_id, f.dieux[0]?.dieu_id ?? null, f.xp, f.mode_classe],
    ['Essai', 'Le Test', 'Champieu', 'races/humain', magie('Feu').id, 'races/humain#ethnie:humain-central', parNom(regles.dieux, 'Mirada').id, xpDuNiveau(5), 'mono']);
  assert.deepEqual([f.alignement_loyal, f.alignement_chaotique, f.alignement_bon, f.alignement_mauvais, f.bourse_pp, f.bourse_ro, f.bourse_rf], [8, 1, 2, 3, 1, 245, 50]);
  // la spécialité d'après la cartouche « Épéiste » (I9 vide) ; le don à choix Duelliste
  assert.deepEqual(f.classes, [{ rang: 1, classe_id: guerrier.id, specialite_id: guerrier.specialites.find((s) => cle(s.nom) === 'epeiste').id }]);
  assert.deepEqual(f.capacites, [{ capacite_id: don('Guerrier', 'Duelliste').id }]);
  assert.deepEqual(f.caracteristiques.map((c) => [c.base, c.croix]), [[3, 1], [2, 0], [2, 0], [2, 0], [3, 2], [3, 0]]);
  assert.deepEqual(f.metier_bonus, [{ rang: rangAChoisir.rang, competence_id: 'equilibre' }]);
  // l'acquis calculé : le métier + l'accessoire (7) ; les 12 écrits en avaient 3 de plus (non repris)
  const equilibre = competencesDe(regles, f).find((k) => k.id === 'equilibre');
  assert.deepEqual([equilibre.naturel, equilibre.acquis, equilibre.metier, equilibre.accessoire, equilibre.dons], [5, rangAChoisir.valeur + 7, rangAChoisir.valeur, 7, 0]);
  assert.deepEqual(f.competences.find((c) => c.competence_id === 'arc'), { competence_id: 'arc', naturel: 10 });
  // la note d'un classeur exporté avant la décision R73, niveau par niveau : sommée
  assert.deepEqual({ gains_sante: f.gains_sante, gains_chakra: f.gains_chakra }, lireGains(note.split('\n').find((l) => l.startsWith('Gains')).split(' : ').slice(1).join(' : ')));
  assert.deepEqual([f.gains_sante, f.gains_chakra], [30, 36]);
  // le NM du MJ d'un sort (« MJ 1 », écrit avant la décision R118) : un NM du MJ de la fiche
  assert.deepEqual(f.sorts, [
    { sort_id: sortDe('Feu', 'Boule de feu').id, rang: 1, niveau_maitrise: 3 },
    { sort_id: sortDe('Feu', 'Fer brûlant').id, rang: 2, niveau_maitrise: 1 },
    { sort_id: sortDe('Feu', 'Cautérisation').id, rang: 3, niveau_maitrise: 2 },
  ]);
  assert.deepEqual(f.livres_sorts, [{ sort_id: sortDe('Feu', 'Boule de feu').id, rang: 1 }], 'le livre de la Boule de feu, noté à part (décision R169)');
  assert.equal(f.nm_mj, 1);
  // R401 : l'arme du catalogue reste, avec son matériau et son amélioration ; l'effet en plus gardé, l'effet du catalogue reconnu (pas de l'effet en plus)
  assert.deepEqual(f.armes, [{
    rang: 1, arme_id: epeeLongue.id, materiau_id: parNom(regles.materiaux_armes, 'Acier').id, amelioration_id: amelioration('arme', 2).id,
    arme_elementaire_id: null, effet_en_plus: 'Première ligne\nSeconde ligne',
  }]);
  assert.deepEqual([f.armure_id, f.armure_amelioration_id, f.armure_elementaire_id, f.armure_amelioration_elementaire_id, f.armure_parties],
    [casque.id, null, elementaire.id, amelioration('armure_elementaire', 2).id, []]);
  // le bouclier : la forme et ses deux matériaux comptés (décision R481)
  assert.deepEqual([f.bouclier_classe_id, f.bouclier_materiaux], [parNom(regles.boucliers, 'Targe').id,
    ['Bois', 'Fer'].map((nom, i) => ({ rang: i + 1, materiau_id: parNom(regles.materiaux_bouclier, nom).id, quantite: 1 }))]);
  const vide = { accessoire_effet_id: null, valeur: null, maudit: 0, competence_id: null, arme_famille_id: null };
  assert.deepEqual(f.accessoires, [
    { ...vide, emplacement: 'chef', accessoire_effet_id: competenceA.id, valeur: 7, competence_id: 'equilibre' },
    { ...vide, emplacement: 'collier', accessoire_effet_id: effetDAccessoire('Attributs', '+10 Santé').id, maudit: 1 },
    { ...vide, emplacement: 'bracelet-2', accessoire_effet_id: parCategorie.id, arme_famille_id: 'epees' },
  ]);
  const ressource = (nom) => regles.ressources.find((x) => x.nom === nom)?.id ?? null;
  assert.deepEqual(f.ceinture, [{ rang: 1, nom: 'Super fiole verte', quantite: 2, ressource_id: ressource('Super fiole verte') }, { rang: 2, nom: 'Ration', quantite: 1, ressource_id: ressource('Ration') }]);
  assert.deepEqual(f.inventaire.map((o) => [o.rang, o.nom, o.quantite, o.ressource_id]),
    [['Briquet', 1], ['Ration', 3], ['Corde', 2], ['Perche', 4], ['Lanterne', 2], ['Parchemin vierge', 1]].map(([nom, q], i) => [i + 1, nom, q, ressource(nom)]));
  assert.equal(f.evenements, 'Naissance : À Champieu\nUne ligne sans titre\nCinquième : au-delà de la case');
  assert.equal(f.notes, 'Mes notes\nsur deux lignes\nUne ligne que la page n’écrit pas');
  assert.deepEqual([f.sante_actuelle, f.chakra_actuel, f.corruption], [null, 30, null]);
  // les dégâts écrits ne sont pas relus : ceux du site
  assert.ok(degatsDArme(regles, f, 1));
});

test('modèle ordinateur : l’écriture de la page — accessoires sur une ligne, ligne de l’armure, effet en plus avant le catalogue, choix du métier en tête', () => {
  const coursier = parNom(regles.metiers, 'Coursier');
  const rangAChoisir = coursier.bonus.find((b) => b.options.length > 1);
  const epeeLongue = parNom(regles.armes, 'Épée Longue');
  const competenceA = regles.accessoires.find((a) => a.propriete === 'competence' && a.caracteristique_id === 'agilite' && a.min <= 7 && a.max >= 7);
  const malediction = regles.accessoires.find((a) => a.propriete === 'attributs' && a.libelle === 'MALÉDICTION');
  const torse = regles.armures[0];
  const complete = regles.armures.find((a) => a.id.endsWith('-complet') || /complète$/.test(a.nom));
  const elementaire = regles.armures_elementaires[0];
  // l'acquis d'Équilibre écrit : le métier et l'accessoire de la case Chef, sans le plafond
  const base = { I2: 'Humain', S2: 'Feu', C41: 'Coursier', AA10: epeeLongue.nom, V33: rangAChoisir.valeur + 7 };
  const feuille = (valeurs) => ordinateur({ ...base, ...valeurs });
  // le choix du métier en tête de la case, les rangs sans choix et l'artisanat ensuite ; « → ? » : pas choisi
  const autres = coursier.bonus.filter((b) => b !== rangAChoisir).map((b) => b.texte);
  let r = ficheDuClasseur(regles, feuille({
    L41: [`${rangAChoisir.texte} → Équilibre`, ...autres, 'Artisanat : Livrer (Agilité + Perception) = 20 %'].join('\n'),
    // l'effet en plus, sur deux lignes, avant l'effet du catalogue (la part affichée, que le site refait)
    AA13: ['Composition : Acier', 'Effet en plus : Première ligne', 'Seconde ligne', epeeLongue.effet].join('\n'),
    AD29: `${competenceA.libelle} = 7 → Équilibre`, AL29: '+10 Santé\nMaudit', AD32: 'Attributs : MALÉDICTION', AL32: 'Attaque :',
    AQ21: `${torse.nom} · amél. niv. 1 (${amelioration('armure', 1).effet}) · élément ${elementaire.nom} · amél. élément niv. 2`,
  }));
  let f = r.fiche;
  // une fiche sans marqueur (faite à la main) : l'acquis se calcule (décision R104) — le métier, puis l'accessoire rogné au plafond (Agilité 1 : 5) — ;
  // ce que le classeur écrit de plus est dit (non repris)
  const equilibre = competencesDe(regles, f).find((k) => k.id === 'equilibre');
  assert.deepEqual([equilibre.plafondAcquis, equilibre.metier, equilibre.accessoire, equilibre.acquis], [5, rangAChoisir.valeur, 5 - rangAChoisir.valeur, 5]);
  assert.deepEqual(r.nonRepris, [`Acquis Équilibre : « ${base.V33} » dans le classeur, 5 calculé (l’acquis se calcule : entraînement, dons, métier, accessoires ; décision R104)`]);
  // (le métier que le classeur comptait, celui qu'écrit L41 : le même que la base, sans remarque de synthèse ; R72)
  assert.deepEqual(r.remarques, []);
  assert.deepEqual(f.metier_bonus, [{ rang: rangAChoisir.rang, competence_id: 'equilibre' }]);
  assert.deepEqual(f.armes.map((a) => [a.materiau_id, a.effet_en_plus]), [[parNom(regles.materiaux_armes, 'Acier').id, 'Première ligne\nSeconde ligne']]);
  const vide = { accessoire_effet_id: null, valeur: null, maudit: 0, competence_id: null, arme_famille_id: null };
  assert.deepEqual(f.accessoires, [
    { ...vide, emplacement: 'chef', accessoire_effet_id: competenceA.id, valeur: 7, competence_id: 'equilibre' },
    { ...vide, emplacement: 'collier', accessoire_effet_id: effetDAccessoire('Attributs', '+10 Santé').id, maudit: 1 },
    { ...vide, emplacement: 'bracelet-1', accessoire_effet_id: malediction.id },
    { ...vide, emplacement: 'bracelet-2', accessoire_effet_id: regles.accessoires.find((a) => a.propriete_nom === 'Attaque' && !a.libelle).id },
  ]);
  const armure = (x) => [x.armure_id, x.armure_amelioration_id, x.armure_elementaire_id, x.armure_amelioration_elementaire_id];
  assert.deepEqual(armure(f), [torse.id, amelioration('armure', 1).id, elementaire.id, amelioration('armure_elementaire', 2).id]);
  // « MALÉDICTION » sans sa propriété : plusieurs effets, rien pour les départager (pas repris, une ligne dans nonRepris) ; l'armure complète sans emplacement
  r = ficheDuClasseur(regles, feuille({ AD29: 'MALÉDICTION', AQ21: `${complete.nom} · amél. niv. 3` }));
  assert.ok(!r.fiche.accessoires.some((a) => a.emplacement === 'chef'));
  assert.ok(r.nonRepris.includes('Accessoire Chef : « MALÉDICTION » ne correspond à aucun effet de la table des accessoires'), r.nonRepris.join('\n'));
  assert.deepEqual(armure(r.fiche), [complete.id, amelioration('armure', 3).id, null, null]);
  // l'effet en plus d'une case coupée par la page dans la part affichée (« … » sans suite dans la note) : relu sans le début de l'effet du catalogue
  const fiche = { ...ficheDuClasseur(regles, feuille({ AA13: 'Composition : Acier\nEffet en plus : Gravée' })).fiche };
  const affichees = partiesDeLArme(regles, fiche, 1).affichees.join('\n');
  for (const coupe of [`${affichees.slice(0, 12)}…`, `${affichees.slice(0, affichees.indexOf(' ', 8))} …`, '']) {
    r = ficheDuClasseur(regles, feuille({ AA13: `Composition : Acier\nEffet en plus : Gravée${coupe ? `\n${coupe}` : ' …'}` }));
    assert.equal(r.fiche.armes[0].effet_en_plus, 'Gravée', coupe);
  }
  // la ligne de l'armure avec ses statistiques et l'effet de son amélioration, ou sans : la même
  const portee = { armure_id: torse.id, armure_amelioration_id: amelioration('armure', 1).id };
  for (const options of [{}, { stats: false }, { stats: false, effets: false }]) {
    f = ficheDuClasseur(regles, feuille({ AQ21: lignesDArmure(regles, portee, options).join('\n') })).fiche;
    assert.deepEqual(armure(f), [torse.id, amelioration('armure', 1).id, null, null], JSON.stringify(options));
  }
});

test('R165 : modèle ordinateur — la ligne d’une armure élémentaire (son nom, son amélioration du tableau élémentaire), « Nom Armure » seul ; un classeur d’avant (armure + élément) se convertit comme la base vivante, puis les retraits', () => {
  const e = regles.armures_elementaires.find((x) => x.magie_id === magie('Feu').id && x.categorie === 'Léger');
  const base = { I2: 'Humain', S2: 'Feu', A9: 'Lanceur' };
  const armure = (x) => [x.armure_id, x.armure_amelioration_id, x.armure_elementaire_id, x.armure_amelioration_elementaire_id];
  // l'écriture de la page (lignesDArmure), avec ou sans statistiques et effet ; la solidité de ses six parties (4 crans, 5 au +4)
  const portee = { armure_elementaire_id: e.id, armure_amelioration_elementaire_id: amelioration('armure_elementaire', 4).id };
  for (const options of [{}, { stats: false }, { stats: false, effets: false }]) {
    const r = ficheDuClasseur(regles, ordinateur({ ...base, AQ21: lignesDArmure(regles, portee, options).join('\n'), AD22: e.nom, AJ24: '0 / 5', AI24: '3 / 5' }));
    assert.deepEqual(armure(r.fiche), [null, null, e.id, amelioration('armure_elementaire', 4).id], JSON.stringify(options));
    assert.deepEqual(r.fiche.armure_parties, [{ emplacement_id: 'casque', solidite: 3 }, { emplacement_id: 'torse', solidite: 0 }]);
    assert.deepEqual([r.nonRepris, r.remarques], [[], []], JSON.stringify(options));
  }
  // « Nom Armure » seul : une armure élémentaire à son nom
  assert.deepEqual(armure(ficheDuClasseur(regles, ordinateur({ ...base, AD22: e.nom })).fiche), [null, null, e.id, null]);
  // un classeur d'avant la décision R165 : l'armure, son élément et l'amélioration de l'élément, relus tels quels (une fiche d'avant)…
  const cuir = regles.armures.find((a) => a.type === 'Léger' && Number(a.solidite_uni) !== 1 && a.solidite >= 2);
  const lourde = regles.armures_elementaires.find((x) => x.magie_id === magie('Feu').id && x.categorie === 'Lourd');
  for (const [element, garde] of [[e, true], [lourde, false]]) {
    const r = ficheDuClasseur(regles, ordinateur({ ...base, AQ21: `${cuir.nom} · amél. niv. 1 · élément ${element.nom} · amél. élément niv. 2`, AJ24: `1 / ${cuir.solidite + 0}` }));
    assert.deepEqual(armure(r.fiche), [cuir.id, amelioration('armure', 1).id, element.id, amelioration('armure_elementaire', 2).id]);
    assert.deepEqual(r.fiche.armure_parties, [{ emplacement_id: 'torse', solidite: 1 }], 'la solidité de l’armure d’origine');
    // … que la page convertit comme la base vivante (sansPartiesRetirees : l'élément devient l'armure, l'armure d'origine notée avec sa solidité), puis
    // dont elle retire une armure hors de la liste (retraitsDeLArmureHorsListe : ici, l'armure élémentaire Lourde d'un Lanceur, qui porte du Léger)
    const noms = { armure: (x) => trouver(regles.armures, x)?.nom ?? null, armureElementaire: (x) => trouver(regles.armures_elementaires, x)?.nom ?? null,
      amelioration: (x) => trouver(regles.ameliorations, x)?.niveau ?? null, emplacement: (x) => trouver(regles.emplacements_armure, x)?.nom ?? null };
    const f = sansPartiesRetirees(r.fiche, { instant: '2026-10-23T08:00:00Z', noms });
    assert.deepEqual([...armure(f), f.armure_parties], [null, null, element.id, amelioration('armure_elementaire', 2).id, []]);
    assert.ok(f.notes.endsWith(`[23/10/2026] ${PREFIXE_DE_RETRAIT}l’armure « ${cuir.nom} » (amélioration +1, solidité Torse 1) est devenue l’armure élémentaire « ${element.nom} » (amélioration +2) de la fiche, remise à sa solidité maximum : une armure transformée par une pièce élémentaire n’a plus rien de l’armure d’origine. Adaptez la fiche.`), f.notes);
    const retraits = M.retraitsDeLArmureHorsListe(regles, f);
    if (garde) assert.equal(retraits, null, element.nom);
    else assert.deepEqual(retraits.retraits.map((d) => ligneDeRetrait(d, '2026-10-23T08:00:00Z')), [`[23/10/2026] ${PREFIXE_DE_RETRAIT}l’armure élémentaire « ${element.nom} » (amélioration +2) n’est plus portée : elle est trop lourde pour le personnage (Lourd, au plus Léger). Adaptez la fiche.`]);
  }
});

test('modèle ordinateur : débordements (dons, sorts, inventaire, événements) dans la note', () => {
  const feu = regles.sorts.filter((s) => s.magie_id === magie('Feu').id);
  const glace = regles.sorts.filter((s) => s.magie_id === magie('Glace').id);
  const sorts = [...feu, ...glace].slice(0, 22);
  // les dons débloqués au niveau 20 du Guerrier (ceux de la classe, la cartouche de l'Épéiste, une option de chaque choix) : les 5 premiers dans leurs
  // lignes, les autres dans la note (une classe qui en aurait plus de 7)
  const guerrier = classe('Guerrier');
  const epeiste = guerrier.specialites.find((s) => cle(s.nom) === 'epeiste');
  const choisis = guerrier.choix.filter((g) => g.specialite_id === epeiste.id).map((g) => g.options[0].id);
  const dons = guerrier.dons.filter((d) => d.nature === 'classe' || (d.nature === 'specialite' && d.specialite_id === epeiste.id) || choisis.includes(d.id));
  const dansLesLignes = 5;
  const valeurs = { I2: 'Humain', S2: 'Feu', S3: 'Glace', A9: guerrier.nom, I9: epeiste.nom, G9: 20, W8: 10 };
  ORDINATEUR.sorts.lignes.forEach((l, i) => Object.assign(valeurs, { [`AA${l}`]: sorts[i].nom, [`AY${l}`]: i % 4 }));
  DONS.classe1.slice(0, dansLesLignes).forEach((l, i) => { valeurs[`C${l}`] = dons[i].nom; });
  ORDINATEUR.inventaire.colonnes.forEach((c, j) => ORDINATEUR.inventaire.lignes.forEach((l, i) => { valeurs[`${c}${l}`] = `Objet ${j * 12 + i + 1}`; }));
  DONS.evenements.forEach((l, i) => { valeurs[`L${l}`] = `Événement ${i + 1}`; });
  valeurs.BA54 = [MARQUEUR_DES_NOTES, 'Bi-classé : non', `Dons de classe 1 (suite) : ${dons.slice(dansLesLignes).map((d) => d.nom).join(' ; ')}`,
    `Sorts (suite) : ${sorts.slice(20).map((s, i) => `${s.nom} (NM ${i + 1})`).join(' ; ')}`, 'Inventaire (suite) : Objet 49 ×2 ; Objet 50',
    'Événement : Événement 5', 'Événement : Événement 6'].join('\n');
  const r = ficheDuClasseur(regles, ordinateur(valeurs));
  assert.deepEqual(r.nonRepris, []);
  assert.deepEqual(r.fiche.sorts.map((s) => [s.sort_id, s.niveau_maitrise, s.rang]), sorts.map((s, i) => [s.id, i < 20 ? i % 4 : i - 19, i + 1]));
  assert.deepEqual(r.fiche.capacites.map((c) => c.capacite_id), dons.filter((d) => d.nature === 'choix').map((d) => d.id));
  assert.ok(dons.slice(dansLesLignes).some((d) => d.nature === 'choix'), 'un don à choix n’est que dans la note');
  assert.equal(r.fiche.inventaire.length, 50);
  assert.deepEqual(r.fiche.inventaire.slice(-3).map((o) => [o.nom, o.quantite]), [['Objet 48', 1], ['Objet 49', 2], ['Objet 50', 1]]);
  assert.equal(r.fiche.evenements, Array.from({ length: 6 }, (_, i) => `Événement ${i + 1}`).join('\n'));
});

test('modèle ordinateur : accessoires en lignes — effet introuvable, choix hors de la caractéristique, ligne de trop', () => {
  const r = ficheDuClasseur(regles, ordinateur({
    AD29: 'Défense : Une protection inventée', AL29: `Compétence : ${regles.accessoires.find((a) => a.id.endsWith('competence:force:1')).libelle} = 3\n→ Magie`,
    AD32: 'Bracelet de cuivre\nUne seconde ligne\nAttributs : +5 Santé', AL32: 'Bracelet sans effet', AD35: 'Attaque :',
  }));
  const parEmplacement = Object.fromEntries(r.fiche.accessoires.map((a) => [a.emplacement, a]));
  // plus d'effet hors table (décision R97) : l'accessoire n'est pas repris
  assert.equal(parEmplacement.chef, undefined);
  assert.ok(r.nonRepris.includes('Accessoire Chef : « Défense : Une protection inventée » ne correspond à aucun effet de la table des accessoires'));
  assert.equal(parEmplacement.collier.competence_id, null);
  assert.ok(r.nonRepris.includes('Accessoire Collier : « Magie » introuvable parmi les compétences Force'));
  assert.equal(parEmplacement['bracelet-1'].accessoire_effet_id, effetDAccessoire('Attributs', '+5 Santé').id);
  assert.ok(r.nonRepris.includes('Accessoire Bracelet 1, nom : « Bracelet de cuivre » (un accessoire n’a plus de nom : décision R97)'));
  assert.ok(r.nonRepris.includes('Accessoire Bracelet 1 : ligne « Une seconde ligne » sans place sur la fiche'));
  assert.equal(parEmplacement['bracelet-2'], undefined);
  // l'effet sans libellé d'une propriété (la page l'écrit « Attaque : ») : le seul de cette propriété
  const sansLibelle = regles.accessoires.filter((a) => a.propriete_nom === 'Attaque' && !a.libelle);
  assert.equal(sansLibelle.length, 1);
  assert.equal(parEmplacement['bague-1'].accessoire_effet_id, sansLibelle[0].id);
  assert.ok(r.nonRepris.includes('Accessoire Bracelet 2 : « Bracelet sans effet » sans effet'));
});

test('modèle ordinateur : le portrait ancré en A1, sauf le logo du modèle ; un portrait exporté par la page est gardé', () => {
  const logo = new Uint8Array([1, 2, 3]);
  const image = (description, octets = new Uint8Array([9, 9]), nom = 'Image') => ({ de: 'A1', a: 'E5', octets, type: 'image/png', nom, description });
  const lire = (img, options = {}) => ficheDuClasseur(regles, ordinateur({}, { images: [img] }), { logo, ...options });
  assert.equal(lire(image('', logo)).image, null, 'le logo du modèle, octet pour octet');
  assert.equal(lire(image('logo')).image, null, 'marqué « logo » par la page');
  assert.equal(lire(image('', new Uint8Array([9]), 'Logo')).image, null);
  const pngDe = (largeur, hauteur) => { // l'en-tête d'un PNG de cette taille
    const o = Buffer.alloc(33);
    o.write('\x89PNG\r\n\x1a\n\0\0\0\rIHDR', 'latin1');
    o.writeUInt32BE(largeur, 16);
    o.writeUInt32BE(hauteur, 20);
    return new Uint8Array(o);
  };
  assert.deepEqual([lire(image('', pngDe(3021, 3038))).image, lire(image('', pngDe(3021, 3038))).nonRepris], [null, []], 'R480 : le logo d’un classeur d’origine');
  const grand = image('portrait:abc', pngDe(3021, 3038));
  assert.equal(lire(grand).image, grand, 'marqué « portrait », même de la taille du logo');
  const autre = image('Une photo');
  assert.equal(lire(autre).image, autre, 'une autre image : le portrait');
  const marque = image('portrait:abc', logo);
  assert.equal(lire(marque).image, marque, 'marqué « portrait », même identique au logo');
  assert.equal(lire(marque, { empreintePortrait: 'abc' }).portraitGarde, true);
  assert.equal(lire(marque, { empreintePortrait: 'xyz' }).portraitGarde, false);
  // une image ailleurs qu'en A1 n'est pas le portrait, et le dit ; une seconde image en A1 non plus
  const ailleurs = lire({ ...autre, de: 'B7' });
  assert.deepEqual([ailleurs.image, ailleurs.nonRepris], [null, ['Image en B7 non reprise : le portrait se place en A1']]);
  const deux = ficheDuClasseur(regles, ordinateur({}, { images: [image('', logo), autre, image('Une autre')] }), { logo });
  assert.deepEqual([deux.image, deux.nonRepris], [autre, ['Image en A1 non reprise : une seule image sert de portrait']]);
  assert.deepEqual(lire(image('logo')).nonRepris, [], 'le logo du modèle n’est pas une information');
  // la fiche auto : l'image (son logo) est ignorée
  const feuille = feuilleDeGrille(LOUISE);
  feuille.images = [autre];
  assert.equal(ficheDuClasseur(regles, feuille).image, null);
});

// ------------------------------------------------------------------ anciennes graphies, homonymes

test('anciennes graphies : retrouvées par le dernier segment de l’identifiant (les corrections d’orthographe l’ont gardé)', () => {
  const bordeaux = regles.ethnies.find((e) => e.id.endsWith(':drakos-bordeau'));
  const contrecoup = classe('Guerrier').dons.find((d) => d.id.endsWith('-contre-coup'));
  const vagueDeCadavres = regles.sorts.find((s) => s.id.endsWith(':vague-de-cadavre'));
  const pavois = regles.boucliers.find((b) => b.id === 'pavoi');
  const athee = regles.dieux.find((d) => d.id === 'atheiste');
  for (const [nom, ancien] of [[bordeaux.nom, 'Drakos Bordeau'], [contrecoup.nom, 'Contre coup'], [pavois.nom, 'Pavoi'], [athee.nom, 'Athéiste']]) {
    assert.notEqual(cle(nom), cle(ancien), `${ancien} n’est plus le nom de la base`);
  }
  const guerrier = classe('Guerrier');
  const maitreDArme = guerrier.specialites.find((s) => s.id === contrecoup.specialite_id);
  let r = ficheDuClasseur(regles, ordinateur({
    I2: 'Drakos', S2: magie('Sang').nom, C40: 'Drakos Bordeau', S5: 'Athéiste', A9: guerrier.nom, I9: maitreDArme.nom, G9: 20, W8: 10, C43: 'Contre coup', AA26: 'Pavoi',
  }));
  const f = r.fiche;
  assert.deepEqual([f.ethnie_id, f.dieux[0]?.dieu_id, f.bouclier_classe_id], [bordeaux.id, athee.id, pavois.id]);
  assert.deepEqual(f.capacites, [{ capacite_id: contrecoup.id }]);
  assert.deepEqual(r.nonRepris, []);
  // « Vague de cadavre » : un sort trouvé par le dernier segment de son identifiant, quel que soit son nom actuel
  r = ficheDuClasseur(regles, ordinateur({ I2: 'Humain', S2: magie('Nécromancie').nom, AA55: 'Vague de cadavre', AY55: 1 }));
  assert.deepEqual(r.fiche.sorts.map((s) => s.sort_id), [vagueDeCadavres.id]);
  assert.deepEqual(r.nonRepris, []);
  // « Magie de la Nécromancie » : le nom de la page de la magie
  assert.equal(ficheDuClasseur(regles, ordinateur({ S2: 'Magie de la Nécromancie' })).fiche.magie_innee_id, magie('Nécromancie').id);
});

test('R238 (5), R23, R25 : un Potentiel Illimité du classeur garde sa classe 1 (plus d’Archimage imposée) ; l’Archimage d’un autre est écartée, le Mage Bleu du Potentiel Illimité aussi', () => {
  const [guerrier, archimage, mageBleu] = [classe('Guerrier'), classe('Archimage'), classe('Mage Bleu')];
  const pi = { I2: 'Humain', S2: magie('Potentiel Illimité').nom, W8: 10, G9: 1 };
  let r = ficheDuClasseur(regles, ordinateur({ ...pi, A9: guerrier.nom }));
  assert.deepEqual(r.fiche.classes.map((c) => [c.rang, c.classe_id]), [[1, guerrier.id]], 'la classe 1 du classeur reste, aucune Archimage imposée');
  assert.ok(!r.nonRepris.some((x) => /Classe 1/.test(x)), 'rien de perdu');
  r = ficheDuClasseur(regles, ordinateur({ ...pi, A9: archimage.nom }));
  assert.deepEqual(r.fiche.classes.map((c) => [c.rang, c.classe_id]), [[1, archimage.id]], 'l’Archimage en classe 1 reste');
  // l'Archimage d'un personnage qui n'est pas du Potentiel Illimité (réservée, R23) et le Mage Bleu d'un Potentiel Illimité (fermé, R25) sont écartés et dits
  r = ficheDuClasseur(regles, ordinateur({ I2: 'Humain', S2: 'Feu', A9: archimage.nom, G9: 1 }));
  assert.deepEqual(r.fiche.classes, []);
  assert.ok(r.nonRepris.some((x) => /Classe 1/.test(x) && /fermée par la magie innée/.test(x)), r.nonRepris.join(' | '));
  r = ficheDuClasseur(regles, ordinateur({ ...pi, A9: mageBleu.nom }));
  assert.deepEqual(r.fiche.classes, []);
  assert.ok(r.nonRepris.some((x) => /Classe 1/.test(x) && /fermée par la magie innée/.test(x)), r.nonRepris.join(' | '));
});

test('homonymes : un don cherché dans sa classe, « Vague déferlante » départagée par ce qu’écrit sa ligne, deux armes du même nom', () => {
  // « Contre-attaque » : un don du Guerrier (Épéiste) et du Pugiliste (Cogneur) ; la classe de la ligne décide, et donne la spécialité
  const [guerrier, pugiliste] = [classe('Guerrier'), classe('Pugiliste')];
  const [dG, dP] = [guerrier, pugiliste].map((k) => k.dons.find((d) => cle(d.nom) === 'contre-attaque'));
  let r = ficheDuClasseur(regles, ordinateur({ I2: 'Humain', S2: 'Feu', A9: guerrier.nom, A11: pugiliste.nom, G9: 20, G11: 20, W8: 20, C43: dG.nom, C57: dP.nom,
    S11: String(xpDuNiveau(20)), BA54: `${MARQUEUR_DES_NOTES}\nBi-classé : oui` }));
  assert.equal(r.fiche.mode_classe, 'bi');
  assert.deepEqual(r.fiche.capacites.map((c) => c.capacite_id), [dG.id, dP.id]);
  assert.deepEqual(r.fiche.classes.map((c) => c.specialite_id), [dG.specialite_id, dP.specialite_id]);

  // « Vague déferlante » (Corruption et Arcane) pour un Potentiel Illimité : la ligne de la Corruption écrit en plus « Si CR = … »
  const vagues = regles.sorts.filter((s) => cle(s.nom) === 'vague-deferlante');
  assert.equal(vagues.length, 2);
  const description = (s, nm) => [valeurAuNm(s.dsb, s.bonus, 'dsb', nm), valeurAuNm(s.effets, s.bonus, 'effets', nm)].join('\n');
  const pi = { I2: 'Humain', S2: magie('Potentiel Illimité').nom, W8: 10 };
  for (const s of vagues) {
    r = ficheDuClasseur(regles, ordinateur({ ...pi, AA55: s.nom, AY55: 1, AM55: description(s, 1) }));
    assert.deepEqual(r.fiche.sorts.map((x) => x.sort_id), [s.id], s.id);
    assert.deepEqual(r.nonRepris, []);
  }
  // une description coupée par la page (« … », sans suite : un texte affiché) départage encore, par ses lignes entières et le début de la dernière ;
  // coupée avant ce qui les distingue, plus rien ne le fait
  const corruption = vagues.find((s) => s.id.includes('corruption'));
  const d = description(corruption, 1);
  const arcane = vagues.find((s) => s !== corruption);
  assert.ok(!description(arcane, 1).includes(d.split('\n').at(-1)), 'la dernière ligne de la Corruption distingue les deux sorts');
  r = ficheDuClasseur(regles, ordinateur({ ...pi, AA55: corruption.nom, AY55: 1, AM55: `${d.slice(0, d.lastIndexOf('\n') + 6)}…` }));
  assert.deepEqual(r.fiche.sorts.map((x) => x.sort_id), [corruption.id], '« Si CR… »');
  r = ficheDuClasseur(regles, ordinateur({ ...pi, AA55: corruption.nom, AY55: 1, AM55: `${d.slice(0, d.indexOf('\n') + 12)} …` }));
  assert.deepEqual(r.fiche.sorts, [], 'coupée avant « Si CR »');
  // la description telle que la page l'écrit (une rangée : ses lignes séparées par « · »), entière ou coupée
  const enLigne = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean).join(SEPARATEUR_EN_LIGNE);
  for (const s of vagues) {
    r = ficheDuClasseur(regles, ordinateur({ ...pi, AA55: s.nom, AY55: 1, AM55: enLigne(description(s, 1)) }));
    assert.deepEqual(r.fiche.sorts.map((x) => x.sort_id), [s.id], `${s.id} (sur une ligne)`);
  }
  const d1 = enLigne(d);
  r = ficheDuClasseur(regles, ordinateur({ ...pi, AA55: corruption.nom, AY55: 1, AM55: `${d1.slice(0, d1.lastIndexOf(SEPARATEUR_EN_LIGNE) + 8)}…` }));
  assert.deepEqual(r.fiche.sorts.map((x) => x.sort_id), [corruption.id], '« Si CR… » (sur une ligne)');
  r = ficheDuClasseur(regles, ordinateur({ ...pi, AA55: vagues[0].nom, AY55: 1 }));
  assert.deepEqual(r.fiche.sorts, []);
  assert.match(r.nonRepris[0], /^Sort : « Vague déferlante » désigne plusieurs entrées des règles \(Vague déferlante \(.+\), Vague déferlante \(.+\)\), rien dans le classeur pour les départager$/);
  // pour une magie acquise seule, pas d'homonyme : celui de la magie du personnage
  r = ficheDuClasseur(regles, ordinateur({ I2: 'Humain', S2: 'Feu', S3: 'Arcane', AA55: vagues[0].nom, AY55: 0 }));
  assert.deepEqual(r.fiche.sorts.map((x) => x.sort_id), [vagues.find((s) => s.magie_id === magie('Arcane').id).id]);

  // armes de deux familles : « Étendard de guerre » départagé par l'effet du catalogue écrit, « Crochet grappin » (même effet) par les dégâts écrits
  const etendards = regles.armes.filter((a) => a.nom === 'Étendard de guerre');
  assert.equal(etendards.length, 2);
  for (const a of etendards) {
    r = ficheDuClasseur(regles, ordinateur({ AA10: a.nom, AA13: `Composition : Fer\n${a.effet}` }));
    assert.deepEqual(r.fiche.armes.map((x) => x.arme_id), [a.id]);
    // coupé par la page : le début de son effet
    r = ficheDuClasseur(regles, ordinateur({ AA10: a.nom, AA13: `Composition : Fer\n${a.effet.slice(0, a.effet.lastIndexOf(' ', 30))} …` }));
    assert.deepEqual(r.fiche.armes.map((x) => x.arme_id), [a.id], 'effet coupé');
  }
  const crochets = regles.armes.filter((a) => a.nom === 'Crochet grappin');
  assert.deepEqual([crochets.length, crochets[0].effet === crochets[1].effet], [2, true]);
  // les deux familles ont le même dé : seuls les dés de maîtrise, calculés (décision R148), les distinguent — un Tueur à la maîtrise au choix HACHE (la
  // ligne de la note), deux dés de hache, un de masse
  const avecHache = { AA10: 'Crochet grappin', AA13: crochets[0].effet };
  const dHache = crochets.find((a) => a.famille_id === 'hache');
  const tueur = {
    ...ficheVide('Tueur'), race_id: 'races/humain', magie_innee_id: magie('Feu').id, classes: [{ rang: 1, classe_id: classe('Tueur').id, specialite_id: null }],
    maitrise_choix: [{ source: `${classe('Tueur').id}#maitrise-arme:1`, rang: 1, arme_famille_id: 'hache' }],
  };
  const degats = degatsDArme(regles, { ...tueur, armes: [{ rang: 1, arme_id: dHache.id, materiau_id: regles.materiau_arme_defaut }] }, 1).texte;
  r = ficheDuClasseur(regles, deLaPage(tueur, { ...avecHache, AG10: degats }));
  assert.deepEqual(r.fiche.armes.map((x) => x.arme_id), [dHache.id]);
  assert.deepEqual(r.fiche.maitrise_choix, tueur.maitrise_choix);
  r = ficheDuClasseur(regles, ordinateur(avecHache));
  assert.deepEqual(r.fiche.armes, []);
  assert.match(r.nonRepris[0], /^Arme 1 : « Crochet grappin » désigne plusieurs entrées des règles/);
});

// ------------------------------------------------------------------ rien ne se perd sans être dit

/** Le classeur que la page écrit pour une fiche (lib/fiche-tableur-export.mjs, sans zones : rien de coupé) sur le modèle vierge, des cases changées ensuite. */
function deLaPage(fiche, changements = {}) {
  const { cellules, remplis } = cellulesDeLaFiche(regles, fiche, { date: '15/10/2026' });
  return ordinateur({ ...cellules, ...changements }, { remplis });
}
const epeeLongue = () => parNom(regles.armes, 'Épée Longue');

test('homonymes départagés par les dégâts écrits : les crans perdus y comptent avec Vieille Branche (décision R107), lus dans la solidité écrite', () => {
  // un Mage Vert (Mage jade) au niveau du don, Vieille Branche choisie, « Crochet grappin » de la hache abîmé : ses dégâts écrits comptent ses crans perdus
  const lus = regles.classes.flatMap((c) => (c.dons ?? []).filter((d) => d.degats?.parCranPerdu).map((d) => ({ classe: c, don: d })));
  assert.equal(lus.length, 1);
  const [{ classe, don }] = lus;
  const crochets = regles.armes.filter((a) => a.nom === 'Crochet grappin');
  const dHache = crochets.find((a) => a.famille_id === 'hache');
  const arme = { rang: 1, arme_id: dHache.id, materiau_id: regles.materiau_arme_defaut };
  const max = M.durabiliteMaxDArme(regles, arme);
  assert.ok(max >= 2, `${max} crans`);
  const fiche = {
    ...ficheVide('Mage jade'), race_id: 'races/humain', magie_innee_id: magie('Feu').id, xp: regles.niveaux.find((l) => l.niveau === don.niveau).xp_min,
    classes: [{ rang: 1, classe_id: classe.id, specialite_id: don.specialite_id }], capacites: [{ capacite_id: don.id }],
    // deux dés de hache : l'accessoire « Un point de maîtrise d'arme » (décisions R54, R151), sa famille écrite dans sa case (« → HACHE »)
    accessoires: [{ emplacement: 'bague-1', accessoire_effet_id: regles.accessoires.find((a) => a.effets.some((e) => e.cible === 'maitrise_arme')).id, valeur: null, maudit: 0, competence_id: null, arme_famille_id: 'hache' }],
    armes: [{ ...arme, durabilite: max - 1 }],
  };
  assert.equal(M.maitrisesParFamille(regles, fiche).find((m) => m.famille === 'hache').des, 2);
  const d = degatsDArme(regles, fiche, 1);
  assert.ok(d.bonus.some((b) => b.nom.startsWith(don.nom) && b.valeur === don.degats.valeur), 'un cran perdu : +4');
  const r = ficheDuClasseur(regles, deLaPage(fiche));
  assert.deepEqual(r.fiche.armes.map((x) => [x.arme_id, x.durabilite]), [[dHache.id, max - 1]]);
  assert.deepEqual(r.fiche.capacites.map((c) => c.capacite_id), [don.id]);
  assert.deepEqual(r.fiche.accessoires, fiche.accessoires);
  assert.equal(degatsDArme(regles, r.fiche, 1).texte, d.texte);
});

test('un classeur d’avant la refonte des maîtrises (décisions R153, R152) : ses dés et l’arme choisie d’un « Acquis au choix (DAGUES) » notés dans nonRepris, aucun choix posé, la compétence gardée ; la fiche auto V15.2.2 de même', () => {
  // un Tueur Flétrisseur exporté par la page avant la refonte : ÉPÉES 2 dés, DAGUES 3 dés dans la grille, « +5% de la compétence de l'arme choisie »
  // écrit avec sa famille ; la note n'a pas de ligne « Maîtrise d'arme au choix »
  const fletrisseur = don('Tueur', 'Flétrisseur');
  const fiche = {
    ...ficheVide('Ancien'), race_id: 'races/humain', magie_innee_id: magie('Feu').id, xp: xpDuNiveau(10),
    classes: [{ rang: 1, classe_id: classe('Tueur').id, specialite_id: fletrisseur.specialite_id }],
  };
  const { cellules, remplis } = cellulesDeLaFiche(regles, fiche, { date: '15/10/2026' });
  assert.deepEqual(remplis, {}, 'sans choix, aucune famille maîtrisée');
  const [epees, dagues] = ['epees', 'dagues'].map((id) => MAITRISES.find((m) => m.famille === id));
  const anciens = Object.fromEntries([...casesDesDes(epees).slice(0, 1), ...casesDesDes(dagues).slice(0, 2)].map((a) => [a, REMPLISSAGE_DE_ATTEINT]));
  const ligne = `${fletrisseur.nom} (Tueur) : Arme Légère (DAGUES)`;
  const r = ficheDuClasseur(regles, ordinateur({ ...cellules, [ORDINATEUR.note]: `${cellules[ORDINATEUR.note]}\nAcquis au choix : ${ligne}` }, { remplis: anciens }));
  assert.deepEqual(r.nonRepris, [ligneDAvant([['epees', 2], ['dagues', 3]], `arme choisie : ${fletrisseur.nom} (Tueur) DAGUES`)]);
  assert.deepEqual(r.remarques, []);
  // aucun choix posé (R153) ; la compétence de l'arme choisie gardée comme choix d'acquis (R152), sans sa famille : elle attend la maîtrise au choix
  assert.deepEqual(r.fiche.maitrise_choix, []);
  const rang = M.acquisDesDons(regles, r.fiche).choix.find((c) => c.source === fletrisseur.id && c.arme).rang;
  assert.deepEqual(r.fiche.acquis_choix, [{ source: fletrisseur.id, rang, competence_id: 'arme-legere', valeur: null }]);
  const enAttente = M.acquisDesDons(regles, r.fiche).choix.find((c) => c.source === fletrisseur.id);
  assert.deepEqual([enAttente.arme_famille_id, enAttente.fait], [null, false]);
  // la maîtrise au choix posée sur une famille qui offre la compétence : le bonus la compte
  const pose = { ...r.fiche, ...M.maitriseApresChoix(r.fiche, `${classe('Tueur').id}#maitrise-arme:1`, 1, 'epees') };
  const arme = M.acquisDesDons(regles, pose).choix.find((c) => c.source === fletrisseur.id);
  assert.deepEqual([arme.arme_famille_id, arme.choisi, arme.fait], ['epees', 'arme-legere', true]);
  // le même classeur, la maîtrise au choix du Tueur posée dans la note (après la refonte) : DAGUES est calculée, rien à dire ; les dés en trop, si
  const apres = `${cellules[ORDINATEUR.note]}\nMaîtrise d'arme au choix : Tueur (maîtrise 1) : DAGUES\nAcquis au choix : ${ligne}`;
  const ok = ficheDuClasseur(regles, ordinateur({ ...cellules, [ORDINATEUR.note]: apres }, { remplis: Object.fromEntries(casesDesDes(dagues).slice(0, 1).map((a) => [a, REMPLISSAGE_DE_ATTEINT])) }));
  assert.deepEqual([ok.nonRepris, ok.fiche.maitrise_choix, ok.fiche.acquis_choix], [[], [{ source: `${classe('Tueur').id}#maitrise-arme:1`, rang: 1, arme_famille_id: 'dagues' }],
    [{ source: fletrisseur.id, rang, competence_id: 'arme-legere', valeur: null }]]);
  const trop = ficheDuClasseur(regles, ordinateur({ ...cellules, [ORDINATEUR.note]: apres }, { remplis: anciens }));
  assert.deepEqual(trop.nonRepris, [`Maîtrises d'armes du classeur : « ÉPÉES ${M.notationDesDes('D10', 2)}, DAGUES ${M.notationDesDes(M.trouver(regles.familles_armes, 'dagues').de, 3)} » (non reprises : la fiche les calcule d’après ses choix ; décision R148)`]);
  // la fiche auto V15.2.2 : ses dés « Nd » notés de même, aucun choix posé (verifierLeCommun, Lucien et Louise)
  for (const values of [LUCIEN, LOUISE]) {
    const auto = importer(values);
    assert.deepEqual(auto.fiche.maitrise_choix, []);
    assert.equal(auto.nonRepris.filter((x) => x.startsWith('Maîtrises d\'armes avant la refonte : « ')).length, 1);
  }
});

test('effet d’une arme (AA13) d’un classeur exporté avant la décision R107 : sa ligne « Non compté : Vieille Branche … » n’est pas de l’effet en plus ; une remarque la cite', () => {
  // avant R107, l'export écrivait le don comme un bonus non compté (partiesDeLArme : « Non compté : <don> (<classe>) +N (<raison>) », raison « situation ») ;
  // la fiche relue le compte maintenant (ou ne l'écrit plus) : la ligne n'est plus dans la part affichée attendue, elle n'est pourtant pas du joueur
  const lus = regles.classes.flatMap((c) => (c.dons ?? []).filter((d) => d.degats?.parCranPerdu).map((d) => ({ classe: c, don: d })));
  assert.equal(lus.length, 1);
  const [{ classe, don }] = lus;
  const ancienne = `Non compté : ${don.nom} (${classe.nom}) +${don.degats.valeur} (selon la situation)`;
  const epee = epeeLongue();
  const fiche = {
    ...ficheVide('Mage jade'), race_id: 'races/humain', magie_innee_id: magie('Feu').id, xp: regles.niveaux.find((l) => l.niveau === don.niveau).xp_min,
    classes: [{ rang: 1, classe_id: classe.id, specialite_id: don.specialite_id }], capacites: [{ capacite_id: don.id }],
    armes: [{ rang: 1, arme_id: epee.id, materiau_id: regles.materiau_arme_defaut }],
  };
  const ecrit = cellulesDeLaFiche(regles, fiche).cellules.AA13;
  assert.ok(!ecrit.includes('Non compté'), ecrit);
  // la ligne du don, une ligne « Deux armes : » d'une main qui n'est plus portée ; l'effet en plus du joueur gardé ; les lignes écartées, que la fiche
  // n'écrit plus pour cette arme, dites par une remarque (« rien ne se perd sans être dit »), sans être reprises
  const grave = { ...fiche, armes: [{ ...fiche.armes[0], effet_en_plus: 'Gravée' }] };
  const ecritGrave = cellulesDeLaFiche(regles, grave).cellules.AA13;
  assert.match(ecritGrave, /\nEffet en plus : Gravée\n/);
  const deuxArmes = 'Deux armes : −20 % (main directrice)';
  const dite = (...lignes) => `Arme 1 (${epee.nom}) : ligne${lignes.length > 1 ? 's' : ''} ${lignes.map((l) => `« ${l} »`).join(', ')} non reprise${lignes.length > 1 ? 's' : ''} (recalculée${lignes.length > 1 ? 's' : ''} par le site)`;
  for (const [f, AA13, attendu, remarque] of [[fiche, `${ecrit}\n${ancienne}`, null, dite(ancienne)], [fiche, `${ecrit}\n${deuxArmes}\n${ancienne}`, null, dite(deuxArmes, ancienne)],
    [grave, `${ecritGrave}\n${ancienne}`, 'Gravée', dite(ancienne)]]) {
    const r = ficheDuClasseur(regles, deLaPage(f, { AA13 }));
    assert.deepEqual([r.fiche.armes[0].arme_id, r.fiche.armes[0].effet_en_plus, r.nonRepris, r.remarques], [epee.id, attendu, [], [remarque]], AA13);
  }
  // l'aller-retour exact : rien à dire
  for (const f of [fiche, grave]) assert.deepEqual(ficheDuClasseur(regles, deLaPage(f)).remarques, []);
});

test('effet d’une arme (AA13) : une ligne « Deux armes : » ou « Non compté : » hors du bloc « Effet en plus : », autre que celle que la fiche écrit pour cette arme, est dite (recalculée par le site), même dans un classeur fait à la main', () => {
  const epee = epeeLongue();
  const dague = parNom(regles.armes, 'Dague');
  // fait à la main (sans le marqueur de la note) : une seule arme, donc ni « Deux armes » ni bonus non compté écrits par la fiche
  let r = ficheDuClasseur(regles, ordinateur({ I1: 'X', AA10: epee.nom, AA13: 'Deux armes : −10 %\nNon compté : Rage +3\nEffet en plus : Gravée' }));
  assert.deepEqual([r.fiche.armes[0].effet_en_plus, r.nonRepris], ['Gravée', []]);
  assert.deepEqual(r.remarques, [`Arme 1 (${epee.nom}) : lignes « Deux armes : −10 % », « Non compté : Rage +3 » non reprises (recalculées par le site)`]);
  // sans la part affichée de la fiche, reconnue ligne à ligne : une ligne « Non compté : » ferme le bloc « Effet en plus : » (lireEffetDArme) ; elle
  // n'est pas reprise, et c'est dit (avant, elle se perdait sans rien dire)
  r = ficheDuClasseur(regles, ordinateur({ I1: 'X', AA10: epee.nom, AA13: 'Effet en plus : Gravée\nNon compté : par le MJ' }));
  assert.deepEqual([r.fiche.armes[0].effet_en_plus, r.remarques], ['Gravée', [`Arme 1 (${epee.nom}) : ligne « Non compté : par le MJ » non reprise (recalculée par le site)`]]);
  // deux armes portées (un classeur de la page) : la ligne « Deux armes » que la fiche écrit passe sans rien dire, une autre valeur est dite
  const fiche = { ...ficheVide('Deux armes'), race_id: 'races/humain', magie_innee_id: magie('Feu').id,
    armes: [{ rang: 1, arme_id: epee.id, materiau_id: regles.materiau_arme_defaut }, { rang: 2, arme_id: dague.id, materiau_id: regles.materiau_arme_defaut }] };
  const ecrit = cellulesDeLaFiche(regles, fiche).cellules.AA13;
  const sienne = ecrit.split('\n').find((l) => l.startsWith('Deux armes : '));
  assert.ok(sienne, ecrit);
  assert.deepEqual(ficheDuClasseur(regles, deLaPage(fiche)).remarques, []);
  const autre = 'Deux armes : −35 % (main directrice)';
  assert.notEqual(autre, sienne);
  r = ficheDuClasseur(regles, deLaPage(fiche, { AA13: ecrit.replace(sienne, autre) }));
  assert.equal(r.fiche.armes[0].effet_en_plus, null);
  assert.ok(r.remarques.includes(`Arme 1 (${epee.nom}) : ligne « ${autre} » non reprise (recalculée par le site)`), JSON.stringify(r.remarques));
});

test('effet d’une arme (AA13) : une ligne sans clé est de l’effet en plus (le titre du modèle) ; dite par une remarque dans un classeur fait à la main', () => {
  const epee = epeeLongue();
  const lire = (AA13) => ficheDuClasseur(regles, ordinateur({ I1: 'X', AA10: epee.nom, AA13 }));
  let r = lire('Lame empoisonnée +1D4');
  assert.deepEqual([r.fiche.armes[0].effet_en_plus, r.nonRepris], ['Lame empoisonnée +1D4', []]);
  assert.deepEqual(r.remarques, [`Arme 1 (${epee.nom}) : ligne « Lame empoisonnée +1D4 » reprise comme effet en plus`]);
  r = lire('Lame empoisonnée\nBrille dans le noir');
  assert.equal(r.fiche.armes[0].effet_en_plus, 'Lame empoisonnée\nBrille dans le noir');
  assert.deepEqual(r.remarques, [`Arme 1 (${epee.nom}) : lignes « Lame empoisonnée », « Brille dans le noir » reprises comme effet en plus`]);
  r = lire('Effet en plus : brûle');
  assert.deepEqual([r.fiche.armes[0].effet_en_plus, r.remarques], ['brûle', []]);
  // l'effet du catalogue recopié par le joueur : de la part affichée, pas de l'effet en plus
  r = lire(`Composition : Acier\n${epee.effet}\nGravée`);
  assert.deepEqual([r.fiche.armes[0].materiau_id, r.fiche.armes[0].effet_en_plus], [parNom(regles.materiaux_armes, 'Acier').id, 'Gravée']);

  // un classeur de la page (deux armes : « Deux armes » sous l'effet du catalogue), une ligne ajoutée à la fin, au début, ou un « Effet en plus : » à la fin
  const fiche = { ...ficheVide('Site'), race_id: 'races/humain', magie_innee_id: magie('Feu').id,
    armes: [{ rang: 1, arme_id: epee.id, materiau_id: parNom(regles.materiaux_armes, 'Acier').id }, { rang: 2, arme_id: parNom(regles.armes, 'Dague').id, materiau_id: regles.materiau_arme_defaut }] };
  const ecrit = cellulesDeLaFiche(regles, fiche).cellules.AA13;
  assert.match(ecrit, /\nDeux armes : /);
  for (const [AA13, attendu] of [[`${ecrit}\nForgée par mon père`, 'Forgée par mon père'], [`Forgée par mon père\n${ecrit}`, 'Forgée par mon père'],
    [`${ecrit}\nEffet en plus : Forgée par mon père`, 'Forgée par mon père'], [ecrit, null]]) {
    r = ficheDuClasseur(regles, deLaPage(fiche, { AA13 }));
    assert.deepEqual([r.fiche.armes[0].effet_en_plus, r.fiche.armes[0].materiau_id, r.nonRepris, r.remarques], [attendu, fiche.armes[0].materiau_id, [], []], AA13);
  }
  // l'effet du catalogue a changé depuis l'export (les armes se modifient sur le site de dev) : l'ancien texte, qui n'est plus la part affichée, est repris
  // comme effet en plus, et dit
  const changees = structuredClone(regles);
  changees.armes.find((a) => a.id === epee.id).effet = 'Un effet réécrit sur le site de dev';
  r = ficheDuClasseur(changees, deLaPage(fiche));
  const ancien = epee.effet.split('\n').map((l) => l.trim()).filter(Boolean);
  assert.equal(r.fiche.armes[0].effet_en_plus, ancien.join('\n'));
  assert.deepEqual(r.remarques, [`Arme 1 (${epee.nom}) : ligne${ancien.length > 1 ? 's' : ''} ${ancien.map((l) => `« ${l} »`).join(', ')} reprise${ancien.length > 1 ? 's' : ''} comme effet en plus (la case ne porte plus ce que le site y écrit pour cette arme)`]);
});

test('armure (modèle ordinateur) : AD22 toujours lue ; une ligne de « Bonus/ Malus » qui n’est pas une armure part dans les notes ; un désaccord est dit ; les pièces d’avant R95', () => {
  const [a1, a2] = [regles.armures[1], regles.armures[2]];
  const armure = (f) => [f.armure_id, f.armure_amelioration_id, f.armure_elementaire_id, f.armure_amelioration_elementaire_id];
  const seule = (id) => [id, null, null, null];
  let r = ficheDuClasseur(regles, ordinateur({ AD22: a1.nom }));
  assert.deepEqual([armure(r.fiche), r.nonRepris, r.remarques], [seule(a1.id), [], []]);
  for (const bonus of ['+2 AP (forgeron)', 'Malus : -10% discrétion']) {
    r = ficheDuClasseur(regles, ordinateur({ AD22: a1.nom, AQ21: bonus }));
    assert.deepEqual([armure(r.fiche), r.nonRepris], [seule(a1.id), [`Bonus/Malus de l'armure : « ${bonus} » sans place sur le site`]], bonus);
  }
  // un classeur de la page : AD22 réécrite (une autre armure) ; la ligne de AQ21 est reprise, et une remarque le dit
  const portee = { ...ficheVide('Armure'), armure_id: a1.id };
  r = ficheDuClasseur(regles, deLaPage(portee));
  assert.deepEqual([armure(r.fiche), r.nonRepris, r.remarques], [seule(a1.id), [], []]);
  r = ficheDuClasseur(regles, deLaPage(portee, { AD22: a2.nom }));
  assert.deepEqual(armure(r.fiche), seule(a1.id));
  assert.deepEqual(r.remarques, [`Armure : « ${a2.nom} » (Nom Armure) ne correspond pas à la case Bonus/Malus (${a1.nom}) : celle-ci est reprise`]);
  // une ligne de bonus en plus de celle de l'armure
  r = ficheDuClasseur(regles, deLaPage(portee, { AQ21: `${cellulesDeLaFiche(regles, portee).cellules.AQ21}\n+2 AP (forgeron)` }));
  assert.deepEqual([armure(r.fiche), r.nonRepris], [seule(a1.id), ['Bonus/Malus de l\'armure : « +2 AP (forgeron) » sans place sur le site']]);
  // un classeur d'avant la décision R95, une ligne par pièce : la fiche garde la première dans l'ordre des emplacements (l'armure complète d'abord),
  // une pièce gardée devient l'armure complète (une remarque), les autres pièces vont dans nonRepris ; « Nom Armure » (la liste des pièces) n'y était
  // qu'affiché : coupé (« … »), son début s'accorde aux pièces
  const pieces = { AQ21: `Torse : ${a1.nom}\nCasque : ${a2.nom}` };
  const liste = `${a2.nom}, ${a1.nom}`;
  const torseEnTrop = `Armure (Torse : ${a1.nom}) : une fiche ne porte plus qu’une armure complète (décision R95)`;
  const casqueGarde = `Armure (Casque : ${a2.nom}) : devenue l’armure complète de la fiche (décision R95)`;
  r = ficheDuClasseur(regles, ordinateur({ ...pieces, AD22: liste }));
  assert.deepEqual([armure(r.fiche), r.nonRepris, r.remarques], [seule(a2.id), [torseEnTrop], [casqueGarde]]);
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ ...pieces, AD22: `${liste.slice(0, a2.nom.length + 2)}…` })).remarques, [casqueGarde]);
  assert.equal(ficheDuClasseur(regles, ordinateur({ ...pieces, AD22: 'Autre chose …' })).remarques.length, 2);
  r = ficheDuClasseur(regles, ordinateur({ AQ21: `${a2.nom}\nCasque : ${a1.nom}`, AD22: a2.nom }));
  assert.deepEqual([armure(r.fiche), r.nonRepris, r.remarques], [seule(a2.id), [`Armure (Casque : ${a1.nom}) : une fiche ne porte plus qu’une armure complète (décision R95)`], []]);
  // six pièces de la même armure : une armure, rien de perdu
  const memes = regles.emplacements_armure.filter((e) => !['armure-complete', 'bouclier'].includes(e.id)).map((e) => `${e.nom} : ${a1.nom}`).join('\n');
  r = ficheDuClasseur(regles, ordinateur({ AQ21: memes }));
  assert.deepEqual([armure(r.fiche), r.nonRepris], [seule(a1.id), []]);
});

test('nombres : « 20% » se lit 20 (le tableur en garde 0,2) ; un décimal là où la fiche veut un entier est arrondi vers le bas, et dit', () => {
  assert.equal(nombreDe({ valeur: 0.2, texte: '20%' }), 20);
  assert.equal(nombreDe({ valeur: 0.05, texte: '5 %' }), 5);
  assert.equal(nombreDe({ valeur: 12.5, texte: '12,5' }), 12.5);
  assert.equal(nombreDe('12,5'), 12.5);
  assert.equal(nombreDe({ valeur: 1, texte: '100%' }), 100);
  const r = ficheDuClasseur(regles, ordinateur({
    I2: 'Humain', S2: 'Feu', G22: { valeur: 0.2, texte: '20%' }, I22: { valeur: 0.05, texte: '5%' }, Q6: { valeur: 12.5, texte: '12,5' }, L6: 3,
    E18: { valeur: 2.7, texte: '2,7' }, AA55: sortDe('Feu', 'Boule de feu').nom, AY55: { valeur: 1.5, texte: '1,5' },
  }));
  const f = r.fiche;
  // l'acquis écrit (« 5% ») n'est plus repris (décision R104) : lu 5, plus que le calcul, dit dans nonRepris
  assert.deepEqual(f.competences.find((c) => c.competence_id === 'arc'), { competence_id: 'arc', naturel: 20 });
  assert.deepEqual(r.nonRepris, ['Acquis Arc : « 5 » dans le classeur, 0 calculé (l’acquis se calcule : entraînement, dons, métier, accessoires ; décision R104)']);
  assert.deepEqual([f.bourse_pp, f.bourse_ro, f.caracteristiques.find((c) => c.caracteristique_id === 'force').base, f.sorts[0].niveau_maitrise], [3, 12, 2, 1]);
  assert.deepEqual(r.remarques, ['Bourse (or) : « 12,5 » lu 12', 'Force (base) : « 2,7 » lu 2', `Sort « ${sortDe('Feu', 'Boule de feu').nom} » (NM) : « 1,5 » lu 1`]);
  // fiche auto : une quantité décimale
  const louise = importer(avec(LOUISE, { AA46: 'Corde', AF46: '2,5' }));
  assert.deepEqual(louise.fiche.inventaire.find((o) => o.nom === 'Corde').quantite, 2);
  assert.ok(louise.remarques.includes('Quantité de « Corde » : « 2,5 » lu 2'));
});

test('zones de saisie que le site ne garde pas (sac) et cases calculées écrites autrement (AP et AM de la grille de l’armure, R108) : leur valeur dans nonRepris ; la solidité d’une arme, des parties de l’armure et l’entraînement repris ; le type d’un événement', () => {
  // les textes du modèle (« / ») ne sont pas des valeurs ; les cases de solidité des armes aussi écrivent « / »
  for (const s of CASES_AP_AM_DE_L_ARMURE) assert.equal(VIERGE.cellules.get(s.adresse)?.texte ?? '', s.modele, s.adresse);
  for (const a of ORDINATEUR.armes) assert.equal(VIERGE.cellules.get(a.solidite)?.texte, MODELE_DE_LA_SOLIDITE, a.solidite);
  assert.equal(VIERGE.cellules.get(ORDINATEUR.inventaire.titre).texte, TITRE_DE_L_INVENTAIRE);
  assert.equal(CASES_AP_AM_DE_L_ARMURE.length, 6 * 2, 'l’AP et l’AM de chacune des six parties (R108) ; ceux du bouclier sont calculés, sa solidité relue (décision R96)');
  assert.ok(!CASES_AP_AM_DE_L_ARMURE.some((x) => ORDINATEUR.armes.some((a) => a.solidite === x.adresse)), 'la solidité d’une arme a sa place (R74)');
  const solidites = Object.values(ORDINATEUR.armure.colonnes).map((c) => `${c}${ORDINATEUR.armure.lignes.solidite}`);
  assert.ok(!CASES_AP_AM_DE_L_ARMURE.some((x) => solidites.includes(x.adresse)), 'la solidité des parties de l’armure a sa place (R95)');
  const epee = epeeLongue();
  const max = M.durabiliteMaxDArme(regles, { arme_id: epee.id, materiau_id: regles.materiau_arme_defaut });
  const r = ficheDuClasseur(regles, ordinateur({
    AA10: epee.nom, AK17: '12 / 15', AI22: 5, AJ23: 1, AN24: '10/10', AA26: regles.boucliers[0].nom, AN26: 4, AS26: 2, AX26: '20 / 20',
    AA38: 'INVENTAIRE | SAC = Sac à dos', C71: 'Malédiction du sorcier', I71: 'Passif', L71: '-2 en Social', I72: 'Actif', L72: 'Sans titre', L42: '2 Magie',
  }));
  const emplacement = (id) => regles.emplacements_armure.find((e) => e.id === id).nom;
  assert.deepEqual(r.nonRepris, [
    `Armure, ${emplacement('jambe-droit')} (solidité) : « 10/10 » sans armure reconnue`, 'Bouclier, solidité : « 20 / 20 » sans bouclier',
    `Armure, ${emplacement('casque')} (AP) : « 5 » sans armure reconnue`, `Armure, ${emplacement('torse')} (AM) : « 1 » sans armure reconnue`,
    // une forme sans matière n'est pas un bouclier de la liste : ni AP ni AM calculés (décision R108, comme la grille de l'armure)
    'Bouclier (AP) : « 4 » sans bouclier reconnu', 'Bouclier (AM) : « 2 » sans bouclier reconnu',
    'Inventaire, sac : « Sac à dos » sans place sur le site',
  ]);
  // la solidité (R74) : 12 crans, au-delà du maximum que calcule le site (R51) : l'arme est à son maximum ; le maximum écrit est dit
  assert.equal(r.fiche.armes[0].durabilite ?? null, null);
  // l'entraînement (décision R104) : la case L42 lue en lignes de compétence, comptées dans l'acquis (plus que l'acquis écrit : une remarque)
  assert.deepEqual(r.fiche.entrainements, [{ rang: 1, competence_id: 'magie', valeur: 2, texte: null }]);
  assert.deepEqual(r.remarques, [
    'Acquis Magie : 0 dans le classeur, 2 calculé (entraînement, dons, métier, accessoires : décision R104)',
    `Arme 1 (${epee.nom}) : solidité maximale écrite 15, le site calcule ${max} (décision R51)`,
  ]);
  assert.equal(r.fiche.evenements, 'Malédiction du sorcier (Passif) : -2 en Social\n(Actif) : Sans titre');
  // fiche auto : le type d'un événement aussi
  assert.equal(importer(avec(LOUISE, { C71: 'Titre', I71: 'Actif', L71: 'Texte', C72: '', I72: 'Réaction' })).fiche.evenements, 'Titre (Actif) : Texte\n(Réaction)');
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ AA38: 'INVENTAIRE | SAC = ' })).nonRepris, [], 'le titre du modèle, rien après « = »');
});

test('AP et AM de la grille de l’armure (décision R108) : calculés, non relus ; ceux que le site écrit passent sans rien dire, une autre valeur va dans nonRepris', () => {
  const armure = regles.armures.find((a) => a.ap >= 2 && a.am >= 1 && Number(a.solidite_uni) !== 1 && a.solidite >= 2);
  const fiche = { ...ficheVide('Grille'), race_id: 'races/humain', magie_innee_id: magie('Feu').id, armure_id: armure.id, armure_parties: [{ emplacement_id: 'bras-droit', solidite: 0 }] };
  const { colonnes, lignes } = ORDINATEUR.armure;
  let r = ficheDuClasseur(regles, deLaPage(fiche));
  assert.deepEqual([r.fiche.armure_id, r.fiche.armure_parties, r.nonRepris, r.remarques], [armure.id, fiche.armure_parties, [], []]);
  // une valeur écrite autrement (classeur fait à la main, règles changées) : le site garde la sienne, et le dit ; un texte qui n'est que le nombre, aussi
  r = ficheDuClasseur(regles, deLaPage(fiche, { [`${colonnes.torse}${lignes.ap}`]: 99, [`${colonnes['bras-droit']}${lignes.am}`]: String(armure.am), [`${colonnes.casque}${lignes.am}`]: String(armure.am) }));
  assert.deepEqual(r.nonRepris, [
    `Armure, Torse (AP) : « 99 », le site calcule ${armure.ap} (décision R108)`, `Armure, Bras Droit (AM) : « ${armure.am} », le site calcule 0 (décision R108)`,
  ]);
  assert.deepEqual(r.fiche.armure_parties, fiche.armure_parties);
});

test('AP et AM du bouclier (AN26, AS26 ; décision R108) : calculés, non relus, 0 cassé ; ceux que le site écrit passent sans rien dire, une autre valeur va dans nonRepris', () => {
  const forme = regles.boucliers.find((b) => b.id === 'ecu');
  const fiche = { ...ficheVide('Bouclier'), race_id: 'races/humain', magie_innee_id: magie('Feu').id, bouclier_classe_id: forme.id, bouclier_materiaux: [{ rang: 1, materiau_id: 'ressources/armures#materiau:fer', quantite: forme.classe }] };
  const entier = M.bouclierDe(regles, fiche);
  assert.ok(entier.ap > 0 && entier.solidite.max > 0, 'un bouclier qui a de l’AP');
  const casse = { ...fiche, bouclier_solidite: 0 };
  const { ap, am } = ORDINATEUR.bouclier;
  // écrits par la page : rien à dire, entier (ses valeurs) ou cassé (0)
  for (const f of [fiche, casse]) {
    const r = ficheDuClasseur(regles, deLaPage(f));
    assert.deepEqual([r.fiche.bouclier_classe_id, r.fiche.bouclier_materiaux, r.fiche.bouclier_solidite ?? null, r.nonRepris], [forme.id, fiche.bouclier_materiaux, f.bouclier_solidite ?? null, []]);
  }
  // un classeur qui écrit 4 AP pour un bouclier cassé (fait à la main, ou d'avant R108) : le site garde le sien (0), et le dit
  let r = ficheDuClasseur(regles, deLaPage(casse, { [ap]: 4, [am]: String(entier.am) }));
  assert.deepEqual(r.nonRepris, [
    'Bouclier (AP) : « 4 », le site calcule 0 (bouclier cassé, décision R108)',
    ...(entier.am ? [`Bouclier (AM) : « ${entier.am} », le site calcule 0 (bouclier cassé, décision R108)`] : []),
  ]);
  assert.equal(r.fiche.bouclier_solidite, 0, 'la solidité écrite reste celle du classeur');
  // entier, une autre valeur que la sienne ; un texte qui n'est que le nombre passe
  r = ficheDuClasseur(regles, deLaPage(fiche, { [ap]: entier.ap + 5, [am]: String(entier.am) }));
  assert.deepEqual(r.nonRepris, [`Bouclier (AP) : « ${entier.ap + 5} », le site calcule ${entier.ap} (décision R108)`]);
});

test('matériaux du bouclier (AF26, décision R481) : les écritures lues ; une composition qui ne se lit pas est citée, rien n’en est repris', () => {
  const forme = regles.boucliers.find((b) => b.classe >= 4);
  const bocle = regles.boucliers.find((b) => b.classe === 1);
  const id = (nom) => parNom(regles.materiaux_bouclier, nom).id;
  const lu = (ecrit, f = forme) => ficheDuClasseur(regles, ordinateur({ AA26: f.nom, AF26: ecrit }));
  const composition = (...l) => l.map(([nom, quantite], i) => ({ rang: i + 1, materiau_id: id(nom), quantite }));
  for (const [ecrit, attendu] of [
    ['Fer', [['Fer', forme.classe]]],
    ['2 Fer, 1 Mythril, 2 Bois', [['Fer', 2], ['Mythril', 1], ['Bois', 2]]],
    ['Fer ×2, Mythril ×1', [['Fer', 2], ['Mythril', 1]]],
    ['1 Fer', [['Fer', 1]]], // une somme différente de la classe est gardée (le contrôle bouclier_quantites la signale)
  ]) {
    const r = lu(ecrit);
    assert.deepEqual([r.fiche.bouclier_materiaux, r.nonRepris], [composition(...attendu), []], ecrit);
  }
  const refus = (r, ecrit, quoi) => {
    assert.deepEqual(r.fiche.bouclier_materiaux, [], ecrit);
    assert.ok(r.nonRepris.some((l) => l.startsWith(`Bouclier, matériaux : « ${ecrit} » non repris`) && l.includes(quoi)), `${ecrit} : ${r.nonRepris.join(' | ')}`);
  };
  refus(lu('Fer, Mythril'), 'Fer, Mythril', 'quantités manquent');
  refus(lu('2 Fer, Bois'), '2 Fer, Bois', 'quantités manquent');
  refus(lu('1 Fer, 1 Mythril, 1 Bois, 1 Or'), '1 Fer, 1 Mythril, 1 Bois, 1 Or', `plus de ${regles.constantes['bouclier.materiaux_differents_max']}`);
  refus(lu('2 Fer, 1 Zzz'), '2 Fer, 1 Zzz', 'pas reconnu');
  refus(lu('0 Fer'), '0 Fer', 'illisible');
  refus(lu('1 Fer, 1 Fer'), '1 Fer, 1 Fer', 'deux fois');
  refus(ficheDuClasseur(regles, ordinateur({ AF26: 'Fer · niv. 2' })), 'Fer · niv. 2', 'sans forme');
  // un nom inconnu seul n'est cité qu'une fois
  assert.equal(lu('Zzz').nonRepris.length, 1);
  // la solidité d'un bouclier incomplet est dite ; un Bocle prend son matériau
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ AA26: forme.nom, AF26: '1 Fer', AX26: '2 / 3' })).nonRepris, ['Bouclier, solidité : « 2 / 3 » sans bouclier complet']);
  assert.deepEqual(lu('Fer', bocle).fiche.bouclier_materiaux, composition(['Fer', 1]));
});

test('fiche auto : les trois matériaux du bouclier et leurs quantités (AF26, AJ26, AN26 ; AH27, AL27, AP27) sont repris (décision R481)', () => {
  const forme = regles.boucliers.find((b) => b.classe >= 4);
  const id = (nom) => parNom(regles.materiaux_bouclier, nom).id;
  let r = importer(avec(LUCIEN, { AA26: forme.nom, AF26: 'Fer', AH27: '2', AJ26: 'Mythril', AL27: '1', AN26: 'Bois', AP27: '1' }));
  assert.deepEqual(r.fiche.bouclier_materiaux, [['Fer', 2], ['Mythril', 1], ['Bois', 1]].map(([n, quantite], i) => ({ rang: i + 1, materiau_id: id(n), quantite })));
  // un seul matériau sans quantité : toute la classe ; les emplacements libres montrent « 0 »
  r = importer(avec(LUCIEN, { AA26: forme.nom, AF26: 'Fer' }));
  assert.deepEqual(r.fiche.bouclier_materiaux, [{ rang: 1, materiau_id: id('Fer'), quantite: forme.classe }]);
  r = importer(avec(LUCIEN, { AA26: forme.nom, AF26: 'Fer', AJ26: 'Bois' }));
  assert.deepEqual(r.fiche.bouclier_materiaux, []);
  assert.ok(r.nonRepris.some((l) => l.startsWith('Bouclier, matériaux : « Fer, Bois » non repris')), r.nonRepris.join(' | '));
});

test('solidité des parties de l’armure (modèle ordinateur, décision R95) : la ligne « Sol. » de la grille relue partie par partie ; une armure à solidité unifiée, la plus basse ; le maximum écrit est dit', () => {
  const grille = regles.armures.find((a) => Number(a.solidite_uni) !== 1 && a.solidite >= 2);
  const uni = regles.armures.find((a) => Number(a.solidite_uni) === 1 && a.solidite >= 2);
  const { colonnes, lignes } = ORDINATEUR.armure;
  const sol = (emplacement) => `${colonnes[emplacement]}${lignes.solidite}`;
  let r = ficheDuClasseur(regles, ordinateur({ AD22: grille.nom, [sol('torse')]: '1 / 99', [sol('casque')]: 0, [sol('bras-gauche')]: `${grille.solidite} / ${grille.solidite}`, [sol('jambe-droit')]: 'abc' }));
  assert.deepEqual(r.fiche.armure_parties, [{ emplacement_id: 'casque', solidite: 0 }, { emplacement_id: 'torse', solidite: 1 }], 'à son maximum, une partie n’a pas de ligne');
  assert.deepEqual(r.nonRepris, [`Armure, ${regles.emplacements_armure.find((e) => e.id === 'jambe-droit').nom} (solidité) : « abc » illisible`]);
  assert.deepEqual(r.remarques, [`Armure (${grille.nom}) : solidité maximale écrite 99, le site calcule ${grille.solidite} (décisions R77, R95)`]);
  // une armure à solidité unifiée : une seule solidité, la plus basse des parties écrites
  r = ficheDuClasseur(regles, ordinateur({ AD22: uni.nom, [sol('torse')]: `1 / ${uni.solidite}`, [sol('casque')]: `${uni.solidite} / ${uni.solidite}` }));
  assert.deepEqual([r.fiche.armure_parties, r.nonRepris, r.remarques], [[{ emplacement_id: 'armure-complete', solidite: 1 }], [], []]);
});

test('ce qui a pu se perdre avant l’import : case relue finie par « … » sans sa suite, case coupée à la lecture, case NOTE pleine', () => {
  const fiche = { ...ficheVide('Coupée'), evenements: 'Rencontre : un long texte' };
  const attendue = 'Case L71 : « … » final sans ligne « Suite de la case L71 » dans la note : la fin de la case a été perdue, sauf si le « … » fait partie du texte';
  // la note n'est pas pleine : le « … » est celui du joueur (« le Taciturne… »), rien n'a pu se perdre
  assert.deepEqual(ficheDuClasseur(regles, deLaPage(fiche, { L71: 'un long tex…' })).remarques, []);
  assert.deepEqual(ficheDuClasseur(regles, deLaPage(fiche)).remarques, []);
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ C71: 'Rencontre', L71: 'un long tex…' })).remarques, [], 'un classeur fait à la main : son « … »');
  // une case que la lecture du classeur a coupée (lib/tableur-lecture.mjs : `tronquee`)
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ AA40: { valeur: 'Corde', texte: 'Corde', tronquee: true } })).remarques,
    ['Case AA40 : trop longue, coupée à la lecture du classeur ; sa fin n\'est pas reprise']);
  // la case NOTE de 32 767 caractères finie par « … » : coupée par le tableur, ses dernières lignes perdues
  const pleine = `${'x'.repeat(LONGUEUR_MAX_D_UNE_CASE - 1)}…`;
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ BA54: pleine })).remarques,
    [`Case NOTE (BA54) : ${enChiffres(LONGUEUR_MAX_D_UNE_CASE)} caractères finis par « … », la limite d'une case de tableur : sa fin a été coupée et n'est pas reprise`]);
  // des notes raccourcies par la page (lib/fiche-tableur-export.mjs#texteDeLaNote) : les données relues entières, et une remarque
  const longue = { ...fiche, xp: regles.niveaux.find((n) => n.niveau === 5).xp_min, mode_classe: 'mono', gains_sante: 64, gains_chakra: 0, notes: 'n'.repeat(40_000) };
  const r = ficheDuClasseur(regles, deLaPage(longue));
  assert.deepEqual([r.fiche.gains_sante, r.fiche.gains_chakra], [64, 0], 'les gains de niveau relus, pas reconstitués');
  assert.ok(r.fiche.notes.endsWith('n…') && r.fiche.notes.length < 40_000);
  const raccourcies = `Notes : raccourcies à l'export (la case NOTE est pleine : ${enChiffres(LONGUEUR_MAX_D_UNE_CASE)} caractères) ; leur fin n'est pas dans le classeur`;
  assert.deepEqual(r.remarques, [raccourcies]);
  // des notes raccourcies laissent les données entières : un « … » final reste celui du joueur
  assert.deepEqual(ficheDuClasseur(regles, deLaPage(longue, { L71: 'un long tex…' })).remarques, [raccourcies]);
  // des lignes de données retirées d'une note pleine (un inventaire démesuré) ont pu emporter la suite d'une case : son « … » final est signalé
  // (l'entraînement, L42, est une case relue : la sienne aussi)
  const demesure = { ...fiche, inventaire: Array.from({ length: 4000 }, (_, i) => ({ rang: i + 1, nom: `Objet numéro ${i + 1}`, quantite: 1, ressource_id: null })) };
  const remarques = ficheDuClasseur(regles, deLaPage(demesure, { L71: 'un long tex…', L42: '2 Magie | 10 Concen…' })).remarques;
  assert.deepEqual(remarques, [
    'Note : une ligne de données retirée à l\'export, la case NOTE étant pleine : ce qu\'elle portait n\'est pas repris',
    'Case L42 : « … » final sans ligne « Suite de la case L42 » dans la note : la fin de la case a été perdue, sauf si le « … » fait partie du texte', attendue]);
});

test('maîtrises (modèle ordinateur) : un fond commun à toutes les cases de dés n’est pas un dé atteint ; un .csv sans marque le dit', () => {
  const cases = MAITRISES.flatMap(casesDesDes);
  // (les dés lus se disent dans nonRepris : un classeur sans classe ni choix n'en calcule aucun, décision R153)
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({}, { remplis: Object.fromEntries(cases.map((a) => [a, 'FFF2CC'])) })).nonRepris, [], 'un fond de bloc');
  // le gris de la page sur toutes les cases : tous les dés
  const max = maitriseDArme(regles).desMax;
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({}, { remplis: Object.fromEntries(cases.map((a) => [a, '808080'])) })).nonRepris,
    [ligneDAvant(M.famillesMaitrisables(regles).map((x) => [x.id, max]))]);
  // un fond de bloc et des marques : les marques
  const epees = MAITRISES.find((m) => m.famille === 'epees');
  const r = ficheDuClasseur(regles, ordinateur({ [casesDesDes(epees)[0]]: '2d ✔' }, { remplis: Object.fromEntries(cases.map((a) => [a, 'FFF2CC'])) }));
  assert.deepEqual(r.nonRepris, [ligneDAvant([['epees', 2]])]);
  // un .csv au modèle ordinateur : les couleurs n'y sont pas ; sans marque écrite, une remarque (la page passe le format du fichier)
  assert.deepEqual(ficheDuClasseur(regles, ordinateur(), { format: 'csv' }).remarques, [REMARQUE_MAITRISES_CSV]);
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ [casesDesDes(epees)[0]]: '✔' }), { format: 'csv' }).remarques, []);
  assert.deepEqual(ficheDuClasseur(regles, ordinateur(), { format: 'xlsx' }).remarques, []);
  assert.deepEqual(importer(LOUISE, { format: 'csv' }).remarques.filter((x) => x === REMARQUE_MAITRISES_CSV), [], 'la fiche auto écrit ses dés');
});

test('élément d’armure de la fiche auto (le nom d’une magie) : retrouvé par la magie (armure_elementaire.magie_id) et la catégorie de l’armure, même renommée', () => {
  // la magie renommée sur le site de dev (son identifiant ne change pas) : le classeur écrit son nouveau nom
  const renommees = structuredClone(regles);
  const necro = renommees.magies.find((m) => m.id === magie('Nécromancie').id);
  necro.nom = 'Art des morts';
  const r = ficheDuClasseur(renommees, feuilleDeGrille(avec(LUCIEN, { S2: 'Art des morts', AS21: 'Art des morts' })));
  const armure = renommees.armures.find((a) => a.id === r.fiche.armure_id);
  const element = renommees.armures_elementaires.find((x) => x.magie_id === necro.id && x.categorie === armure.type);
  assert.equal(r.fiche.armure_elementaire_id, element.id);
  assert.ok(r.remarques.includes(`Élément d'armure déduit de la magie « Art des morts » et de la catégorie « ${armure.type} » : ${element.nom}`));
  // rien d'autre de perdu que ce que perd la fiche de Lucien (l'acquis saisi au-delà du calcul, décision R104)
  assert.deepEqual(r.nonRepris, importer(LUCIEN).nonRepris);
  assert.ok(r.nonRepris.every((l) => l.startsWith('Acquis ') || l.startsWith('Maîtrises d\'armes avant la refonte : ')), r.nonRepris.join('\n'));
});

test('gains de niveau d’un classeur qui ne les écrit pas (décision R73) : maximum lu − ce que la fiche calcule sans gains ; négatif ou hors du total à saisir : à vérifier', () => {
  const f = importer(LOUISE).fiche;
  const sans = attributsDe(regles, { ...f, gains_sante: 0, gains_chakra: 0 });
  const g = M.gainsDeNiveau(regles, f);
  assert.ok(g.min > 100 && g.min < g.max, 'un niveau à dés');
  const debut = (sante, chakra) => `Gains de niveau déduits des maximums du classeur (santé ${sante}, chakra ${chakra}) : `;
  // dans la plage : la déduction, dite
  let x = gainsDesMaximums(regles, f, sans.sante + 100, sans.chakra + g.min - 100);
  assert.deepEqual(x, { gains_sante: 100, gains_chakra: g.min - 100, remarque: `${debut(sans.sante + 100, sans.chakra + g.min - 100)}santé 100, chakra ${g.min - 100}` });
  x = gainsDesMaximums(regles, f, sans.sante, sans.chakra + g.max);
  assert.deepEqual([x.gains_sante, x.gains_chakra, x.remarque.endsWith(`santé 0, chakra ${g.max}`)], [0, g.max, true]);
  // hors de la plage (points d'attributs et dés bonus des niveaux atteints : gainsDeNiveau, la règle gains_niveau de la base)
  x = gainsDesMaximums(regles, f, sans.sante + g.max + 1, sans.chakra);
  assert.equal(x.remarque, `${debut(sans.sante + g.max + 1, sans.chakra)}santé ${g.max + 1}, chakra 0 : hors du total à saisir (${g.min} à ${g.max}), à vérifier`);
  // un maximum sous ce que la fiche calcule sans gains : 0, à vérifier
  x = gainsDesMaximums(regles, f, sans.sante - 3, sans.chakra + g.min);
  assert.deepEqual([x.gains_sante, x.gains_chakra], [0, g.min]);
  assert.equal(x.remarque, `${debut(sans.sante - 3, sans.chakra + g.min)}santé 0 (maximum sous les ${sans.sante} que la fiche calcule sans gains), chakra ${g.min} : à vérifier`);
  // au niveau 1 : rien à saisir (plage d'une seule valeur)
  const n1 = { ...f, xp: 0 };
  const sans1 = attributsDe(regles, { ...n1, gains_sante: 0, gains_chakra: 0 });
  assert.equal(gainsDesMaximums(regles, n1, sans1.sante, sans1.chakra).remarque, `${debut(sans1.sante, sans1.chakra)}santé 0, chakra 0`);
  assert.equal(gainsDesMaximums(regles, n1, sans1.sante + 2, sans1.chakra).remarque, `${debut(sans1.sante + 2, sans1.chakra)}santé 2, chakra 0 : hors du total à saisir (0), à vérifier`);

  // modèle ordinateur fait à la main (sans le marqueur de la page) : les maximums des « a / b » ; écrit par la page, la note seule (rien de déduit)
  const humain = { I2: 'Humain', S2: 'Feu', A9: classe('Mage').nom, G9: 10, W8: 5, S11: String(xpDuNiveau(5)) };
  const lu = ficheDuClasseur(regles, ordinateur(humain)).fiche;
  const sansO = attributsDe(regles, { ...lu, gains_sante: 0, gains_chakra: 0 });
  const r = ficheDuClasseur(regles, ordinateur({ ...humain, D14: `10 / ${sansO.sante + 40}`, K14: `${sansO.chakra + 21} / ${sansO.chakra + 21}` }));
  assert.deepEqual([r.fiche.gains_sante, r.fiche.gains_chakra, r.fiche.sante_actuelle, r.fiche.chakra_actuel], [40, 21, 10, null]);
  assert.deepEqual(r.remarques, [`${debut(sansO.sante + 40, sansO.chakra + 21)}santé 40, chakra 21`]);
  assert.equal(M.gainsDeNiveau(regles, r.fiche).hors, false);
  const page = ficheDuClasseur(regles, ordinateur({ ...humain, D14: `10 / ${sansO.sante + 40}`, K14: `${sansO.chakra + 21} / ${sansO.chakra + 21}`, BA54: `${MARQUEUR_DES_NOTES}\nBi-classé : non` }));
  assert.deepEqual([page.fiche.gains_sante, page.fiche.gains_chakra, page.remarques], [0, 0, []], 'un classeur de la page sans ligne de gains : aucun');
});

test('R225, R230 (2) : gains déduits d’un tableur de Potentiel Illimité inné au-delà du plafond de santé : dits « à vérifier », ni refusés ni réécrits ; à la limite, ou pour une autre magie innée, rien', () => {
  // le plafond et les cas (sous, à la limite, au-dessus ; niveaux 1, 4 et 5) se lisent dans la base d'import (test/aide-sante-potentiel.mjs : la donnée
  // potentiel_illimite.sante_max_par_niveau, les niveaux et les dés) ; le moteur (santeDuPotentiel) les suit (test/fiche-sante-potentiel.test.mjs)
  const cas = casDeSantePotentiel(baseDImport());
  assert.ok(cas.some((c) => c.signale) && cas.some((c) => !c.signale && c.gains_sante === c.plafond), 'des cas au-dessus et à la limite');
  const pi = trouver(regles.magies, MAGIE_POTENTIEL);
  const autre = regles.magies.find((m) => m.id !== MAGIE_POTENTIEL);
  const MARQUE = 'au-delà du plafond de';
  const importe = (magieInnee, c) => {
    // modèle ordinateur fait à la main (sans le marqueur de la page : les gains se déduisent des maximums), au niveau du cas
    const cases = { I2: 'Humain', S2: magieInnee.nom, A9: classe('Mage').nom, G9: 10, W8: 5, S11: String(c.xp) };
    const lu = ficheDuClasseur(regles, ordinateur(cases)).fiche;
    const sans = attributsDe(regles, { ...lu, gains_sante: 0, gains_chakra: 0 });
    // le chakra complète la santé jusqu'au total à saisir quand il le peut : le seul écart qui reste est celui du plafond
    const chakra = Math.max(0, M.gainsDeNiveau(regles, { ...lu, gains_sante: 0, gains_chakra: 0 }).min - c.gains_sante);
    const r = ficheDuClasseur(regles, ordinateur({ ...cases, D14: `1 / ${sans.sante + c.gains_sante}`, K14: `${sans.chakra + chakra} / ${sans.chakra + chakra}` }));
    const remarque = r.remarques.filter((x) => x.startsWith('Gains de niveau déduits des maximums du classeur'));
    assert.equal(remarque.length, 1, r.remarques.join('\n'));
    return { r, remarque: remarque[0] };
  };
  for (const c of cas) {
    const quoi = `niveau ${c.niveau}, santé ${c.gains_sante} (plafond ${c.plafond})`;
    const { r, remarque } = importe(pi, c);
    assert.equal(r.fiche.magie_innee_id, MAGIE_POTENTIEL, quoi);
    assert.deepEqual([r.fiche.gains_sante, M.gainsDeNiveau(regles, r.fiche).niveau], [c.gains_sante, c.niveau], `${quoi} : repris tel quel`);
    const signalement = `santé ${MARQUE} ${pi.nom} (${c.gains_sante} / au plus ${c.plafond})`;
    assert.equal(remarque.includes(signalement), c.signale, `${quoi} : ${remarque}`);
    assert.equal(remarque.includes(MARQUE), c.signale, `${quoi} : ${remarque}`);
    if (c.signale) assert.ok(remarque.endsWith(`${signalement}, à vérifier`), remarque);
    // la plage des deux totaux (R73) reste dite à part, et seulement quand elle est dépassée
    assert.equal(remarque.includes('hors du total à saisir'), M.gainsDeNiveau(regles, r.fiche).hors, `${quoi} : ${remarque}`);
    // une autre magie innée, au-dessus du plafond du Potentiel Illimité : rien
    const a = importe(autre, c);
    assert.deepEqual([a.r.fiche.magie_innee_id, a.r.fiche.gains_sante], [autre.id, c.gains_sante], quoi);
    assert.ok(!a.remarque.includes(MARQUE), `${autre.nom}, ${quoi} : ${a.remarque}`);
  }
  // le même verdict que le moteur, appelé directement (gainsDesMaximums suit gainsDeNiveau().potentiel)
  const c = cas.find((x) => x.signale && x.niveau > 1);
  const f = { ...importe(pi, c).r.fiche, gains_sante: 0, gains_chakra: 0 };
  const sans = attributsDe(regles, f);
  assert.ok(gainsDesMaximums(regles, f, sans.sante + c.plafond + 1, sans.chakra).remarque.includes(`(${c.plafond + 1} / au plus ${c.plafond})`));
  assert.ok(!gainsDesMaximums(regles, f, sans.sante + c.plafond, sans.chakra).remarque.includes(MARQUE));
  // gains écrits dans le fichier (export du site) : le même signalement, et les gains repris tels quels ; à la limite, rien
  for (const [gains, signale] of [[c.plafond + 1, true], [c.plafond, false]]) {
    const ecrite = { ...f, gains_sante: gains };
    const r = ficheDuClasseur(regles, deLaPage(ecrite, {}));
    assert.equal(r.fiche.gains_sante, gains);
    const signalement = `santé ${MARQUE} ${pi.nom} (${gains} / au plus ${c.plafond})`;
    assert.equal(r.remarques.includes(`Gains de niveau : ${signalement}, à vérifier`), signale, r.remarques.join('\n'));
    assert.equal(r.remarques.some((x) => x.includes(MARQUE)), signale);
  }
});

test('cases de 32 767 caractères faites surtout d’espaces : l’import reste linéaire (moins de 5 s pour une dizaine de cases)', () => {
  const s = `a${' '.repeat(LONGUEUR_MAX_D_UNE_CASE - 2)}b`;
  const feuille = ordinateur({
    I1: 'Espaces', AD29: s, AL29: `Attributs :${s}`, AA40: s, AA41: `${s}×3`, AA42: `(${s}`, AR29: s, AA10: epeeLongue().nom, AA13: `Effet en plus :${s}\n${s}`,
    AQ21: `Torse :${s}·${s}`, C41: 'Coursier', L41: `${s}→${s}`, AA55: s, C71: s, L42: s, AK17: s,
    BA54: [MARQUEUR_DES_NOTES, `Gains de niveau : niv. 2 : dé${s}`, `Sorts (suite) : ${s}`, `NM offerts : ${s}`].join('\n'),
  });
  const debut = performance.now();
  const r = ficheDuClasseur(regles, feuille);
  const ms = performance.now() - debut;
  assert.ok(ms < 5000, `${Math.round(ms)} ms`);
  assert.ok(r.nonRepris.length > 0);
  // et une fiche auto aux noms d'arme pleins d'espaces
  const debutAuto = performance.now();
  importer(avec(LOUISE, { AA10: `Épée${' '.repeat(30_000)}(une main${' '.repeat(30_000)}`, L42: `1${' '.repeat(30_000)}2` }));
  // une amélioration « +5 » suivie d'espaces et d'un mot, une ligne « Entraînement » au nombre suivi d'espaces et de deux lignes ; la case du métier
  // (R72, bonusDuMetierEcrit) : des listes de compétences entre des espaces, en « , », « et », « OU », une flèche
  const espaces = ' '.repeat(39_000);
  importer(avec(LOUISE, { AI13: `+5${espaces}x`, AV13: `+5${espaces}x`, AT20: `+4${espaces}x`, AX21: `+5${espaces}x`, L42: `5${espaces}a\nb` }));
  importer(avec(LOUISE, { L41: `2${espaces}%${espaces}Esquive${espaces},${espaces}x` }));
  importer(avec(LOUISE, { L41: `2%${espaces}Esquive${espaces}OU${espaces}x` }));
  importer(avec(LOUISE, { L41: `2%Esquive${espaces}et${espaces}Ruse${espaces}et${espaces}→${espaces}?` }));
  assert.ok(performance.now() - debutAuto < 5000);
  // l'analyseur seul, sur des cases pleines (espaces, chiffres, « % », points, séparateurs)
  const debutMetier = performance.now();
  for (const t of [`${espaces}→${espaces}`, `1${espaces}%${espaces}a`, `${'1'.repeat(32_000)}%`, '%'.repeat(32_000), `1${'%'.repeat(32_000)}`, `${'1 '.repeat(16_000)}%`,
    '.'.repeat(32_000), ' · '.repeat(10_000), `2% ${'Esquive, '.repeat(3_500)}`, `2% ${'Esquive OU '.repeat(2_900)}`, `${'2% Esquive et '.repeat(2_200)}`,
    // un nom de compétence cherché parmi d'autres mots : avant le nombre, dans une liste qui n'en est pas une, des débuts de noms en plusieurs mots, des mots très longs
    `${'vie en '.repeat(4_500)}2%`, `2% ${'vie en '.repeat(4_500)}`, `2% ${'d’'.repeat(16_000)}`, `${'a'.repeat(16_000)} 2% ${'b'.repeat(16_000)}`, `${'-'.repeat(32_000)}2%`]) {
    bonusDuMetierEcrit(regles, t);
  }
  assert.ok(performance.now() - debutMetier < 2000, `${Math.round(performance.now() - debutMetier)} ms`);
});

// ------------------------------------------------------------------ le métier d'un classeur qui ne vient pas de la page (décision R72)

/** Les choix possibles d'un métier : aucun, puis chaque compétence de chaque rang à choix, combinées (comme la page les laisse faire). */
function choixDuMetier(metier) {
  let variantes = [[]];
  for (const b of metier.bonus.filter((x) => x.options.filter((o) => o.competence_id).length > 1)) {
    variantes = variantes.flatMap((v) => [v, ...b.options.filter((o) => o.competence_id).map((o) => [...v, { rang: b.rang, competence_id: o.competence_id }])]);
  }
  return variantes;
}

test('bonusDuMetierEcrit : la case du métier telle que la page l’écrit se relit, pour chaque métier de la base et chaque choix, comme la base la compte', () => {
  let combinaisons = 0;
  const sansCompetence = [];
  for (const metier of regles.metiers) {
    // un métier qui n'a aucun bonus de compétence dans la base (calculé ici : le site de dev modifie les métiers) n'écrit aucun « N% <compétence> »
    const aucun = !metier.bonus.some((b) => b.options.some((o) => o.competence_id));
    if (aucun) sansCompetence.push(metier.nom);
    for (const metier_bonus of choixDuMetier(metier)) {
      combinaisons += 1;
      const f = { ...ficheVide('Métier'), metier_id: metier.id, metier_bonus, caracteristiques: regles.caracteristiques.map((k) => ({ caracteristique_id: k.id, base: 3, croix: 0 })) };
      // la case L41 telle que l'export l'écrit (lib/fiche-tableur-export.mjs : rangs à choix, autres rangs, artisanat, séparés par « · »)
      const ecrit = cellulesDeLaFiche(regles, f).cellules[casesDuDon(DONS.metier).effet];
      const p = partiesDuMetier(regles, f);
      assert.equal(ecrit, [...p.relues, ...p.affichees].join(SEPARATEUR_EN_LIGNE) || undefined);
      const lu = bonusDuMetierEcrit(regles, ecrit);
      const base = Object.entries(M.bonusDuMetier(regles, f).parCompetence).filter(([, n]) => n).sort();
      if (aucun) assert.equal(lu, null, `${metier.nom} : ${ecrit}`);
      else assert.deepEqual(lu && [...lu].sort(), base, `${metier.nom} ${JSON.stringify(metier_bonus)} : ${ecrit}`);
      // la même case écrite à la main, une partie par ligne
      if (!aucun) assert.deepEqual([...bonusDuMetierEcrit(regles, [...p.relues, ...p.affichees].join('\n'))].sort(), base, metier.nom);
    }
  }
  assert.ok(combinaisons > regles.metiers.length, `${combinaisons} combinaisons`);
  assert.ok(sansCompetence.length < regles.metiers.length / 4, sansCompetence.join(', '));

  // la fiche auto du propriétaire : « 4% Connaissance. Peut fabriquer… », « Bonus +2% Reflexe, Esquive et Ruse. Avantage… »
  assert.deepEqual(bonusDuMetierEcrit(regles, lue(LUCIEN, 'L41')), new Map([['connaissance', 4]]));
  assert.deepEqual(bonusDuMetierEcrit(regles, lue(LOUISE, 'L41')), new Map([['esquive', 2], ['reflexe', 2], ['ruse', 2]]));
  const lit = (t) => { const x = bonusDuMetierEcrit(regles, t); return x && Object.fromEntries([...x].sort()); };
  // une écriture du choix : la flèche (« → ? » : pas choisi) ; en « OU » sans flèche, on ne sait pas lequel le classeur comptait
  assert.deepEqual(lit('+2% Athlétisme OU Équilibre → Équilibre\n+1 INI\nArtisanat : Livrer (Agilité + Perception) = 20 %'), { equilibre: 2 });
  assert.deepEqual(lit('+3% Diplomatie OU Intimidation → ?'), {});
  assert.equal(lit('+3% Diplomatie OU Intimidation'), null);
  assert.equal(lit('+3% Diplomatie OU Intimidation → Ruse'), null, 'un choix hors de la liste');
  assert.equal(lit('+3% Diplomatie OU Intimidation → Chance'), null, 'un choix qui n’est pas une compétence');
  assert.deepEqual(lit('+5% dans une compétence sociale au choix → Diplomatie'), { diplomatie: 5 });
  assert.deepEqual(lit('+5% dans une compétence sociale au choix → ?'), {});
  // plusieurs bonus, des espaces, les identifiants, « % » détaché
  assert.deepEqual(lit('+2 % Réflexe et +2 % Ruse'), { reflexe: 2, ruse: 2 });
  assert.deepEqual(lit('4 % connaissance ; 2% Vie en nature'), { connaissance: 4, 'vie-en-nature': 2 });
  assert.deepEqual(lit('3%\u00a0Esquive, Reflexe'), { esquive: 3, reflexe: 3 });
  // ce qui n'est pas un bonus de compétence : ignoré ; aucun bonus de compétence : null
  assert.deepEqual(lit('+10% de bonus à la création de documents · 4% Connaissance'), { connaissance: 4 });
  assert.equal(lit('Le malus est réduit à 20% au lieu de 40%'), null);
  assert.equal(lit('Artisanat : Livrer (Agilité + Perception) = 20 %'), null);
  // ce qui ne se lit pas exactement : null
  assert.equal(lit('3% Esquive, Danse'), null, 'une liste mêlée');
  assert.equal(lit('2,5% Esquive'), null, 'un décimal');
  assert.equal(lit('+3% Esquive · +3% Réfl…'), null, 'une case coupée dans un bonus');
  assert.deepEqual(lit('4% Connaissance. Peut fabriquer des livres …'), { connaissance: 4 }, 'coupée après les bonus');
  for (const rien of ['', '   ', 'Métier ?', null]) assert.equal(lit(rien), null, String(rien));
  // un nom de compétence écrit avant son « N% » : on ne sait pas à quel nombre il va (« Esquive +3%, Réflexe +3% » ne donne pas 3 à Réflexe seul)
  for (const avant of ['Esquive +3%, Réflexe +3%', 'Esquive : +3%, Réflexe : +3%', 'Esquive 3% et Réflexe 3%', 'Esquive +3% Réflexe +3%', 'Bonus Esquive +2% et Ruse +2%',
    'Esquive : +3%', 'Vie en nature +2%, +2% Survie', '+3% Esquive, Réflexe +2%', '+3% Esquive et Réflexe 2%']) {
    assert.equal(lit(avant), null, avant);
  }
  // un nom de compétence pris dans d'autres mots, après « N% » : ce n'est pas une liste de compétences, ni rien d'ignorable
  for (const entoure of ['+3% en Esquive, +3% Réflexe', '+2% Réflexe, +2% aux jets d’Esquive', '+2% Réflexe, +2% aux jets d\'Esquive', '+3% Connaissance, +3% en Fermeté',
    '+3% à l’Esquive', '+2% Réflexe, +2% à la vie en nature', '+5% en Diplomatie ou en Intimidation → Diplomatie']) {
    assert.equal(lit(entoure), null, entoure);
  }
  // un nombre précédé d'un signe moins (trait d'union, signe moins, tiret demi-cadratin) : un malus, pas le bonus qu'écrit le nombre
  for (const malus of ['Malus -2% Esquive', '−2% Esquive', '- 2 % Esquive', '+3% Esquive, -2% Réflexe', '+3% Esquive · −3% Réflexe', '–2% Esquive', 'Esquive-2%']) {
    assert.equal(lit(malus), null, malus);
  }
  // ce qui reste lisible : ce qui suit le nombre sans nommer de compétence, les signes « + » et les séparateurs
  assert.deepEqual(lit('+3% Esquive (+1% par niveau)'), { esquive: 3 });
  assert.deepEqual(lit('+3% Esquive - +3% Réflexe'), { esquive: 3, reflexe: 3 }, 'un trait d’union entre deux bonus, chacun son « + »');
  assert.deepEqual(lit('Bonus : +3% Esquive, +3% Réflexe'), { esquive: 3, reflexe: 3 });
});

test('le métier suit la base (décision R72) : l’ancien bonus de L41 remplacé par celui de la base dans l’acquis écrit, une remarque quand il diffère ; illisible : la base, à vérifier', () => {
  const louise = (changements) => importer(avec(LOUISE, changements));
  const perdu = (nom, ecrit, calcule) => `Acquis ${nom} : « ${ecrit} » dans le classeur, ${calcule} calculé (l’acquis se calcule : entraînement, dons, métier, accessoires ; décision R104)`;
  const acquis = (r, id) => competencesDe(regles, r.fiche).find((k) => k.id === id);
  // le joueur avait mis 3 points en Ruse (5 écrits − 2 du métier du classeur) : l'acquis se calcule (décision R104), ses points sont dits perdus
  let r = louise({ V36: '5' });
  const ruse = acquis(r, 'ruse');
  assert.equal(ruse.acquis, ruse.entrainement + ruse.dons + ruse.metier + ruse.accessoire);
  assert.ok(r.nonRepris.includes(perdu('Ruse', 5, ruse.acquis)), r.nonRepris.join('\n'));
  assert.ok(!r.nonRepris.some((x) => x.startsWith('Acquis Ruse') && !x.includes('« 5 »')));
  // un métier que les règles n'ont pas : son ancien bonus est retiré quand même, et dit
  r = louise({ C41: 'Funambule' });
  assert.equal(r.fiche.metier_id, null);
  assert.ok(r.nonRepris.includes('Métier : « Funambule » introuvable dans les règles'));
  assert.ok(r.remarques.includes('Métier « Funambule » (introuvable dans les règles) : le classeur comptait Esquive +2, Réflexe +2, Ruse +2, retiré des acquis (R72)'));
  assert.ok(!r.nonRepris.some((x) => /^Acquis (Esquive|Réflexe|Ruse) /.test(x)), 'les 2 du métier du classeur ne sont pas des points perdus');
  // une case L41 illisible : les bonus de la base, à vérifier ; vide : la base, sans remarque
  const acrobate = M.trouver(regles.metiers, importer(LOUISE).fiche.metier_id);
  const base = M.bonusDuMetier(regles, { metier_id: acrobate.id }).parCompetence;
  assert.ok(Object.keys(base).length > 0);
  // (une écriture qu'on ne sait pas lire exactement : un choix en « OU » sans flèche, le nom avant le nombre, un nom pris dans d'autres mots, un malus)
  for (const L41 of ['+3% Diplomatie OU Intimidation', 'Esquive +2%, Réflexe +2%, Ruse +2%', '+2% Réflexe, +2% aux jets d’Esquive', 'Malus -2% Esquive']) {
    r = louise({ L41 });
    assert.ok(r.remarques.includes(`Métier ${acrobate.nom} : bonus du classeur illisibles (« ${L41} ») : l'acquis du joueur retire ceux de la base, à vérifier`), L41);
    assert.ok(!r.remarques.some((x) => x.includes('les acquis suivent la base')), L41);
    assert.ok(!r.remarques.some((x) => x.includes('(classeur)')), `${L41} : rien n'est retiré au nom du classeur`);
    // l'acquis écrit comparé au calcul tel quel (le classeur est censé compter le métier de la base)
    const calcul = competencesDe(regles, r.fiche);
    for (const k of regles.competences) {
      const cases = CASES_COMPETENCES.find((c) => c.id === k.id);
      if (!cases) continue;
      const ecrit = Number(lue(LOUISE, cases.acquis) || 0);
      const c = calcul.find((x) => x.id === k.id);
      assert.equal(r.nonRepris.includes(perdu(k.nom, ecrit, c.acquis)), ecrit > c.acquis, `${L41} : ${k.nom}, acquis ${ecrit}, calculé ${c.acquis}`);
    }
  }
  r = louise({ L41: '' });
  assert.ok(!r.remarques.some((x) => x.startsWith(`Métier ${acrobate.nom}`)), 'L41 vide : rien à dire du métier');
  // la base et le classeur d'accord : pas de remarque de synthèse
  const accord = Object.entries(base).map(([id, n]) => `+${n}% ${regles.competences.find((k) => k.id === id).nom}`).join(' · ');
  r = louise({ L41: accord });
  assert.ok(!r.remarques.some((x) => x.startsWith(`Métier ${acrobate.nom}`)), accord);
});

// ------------------------------------------------------------------ solidité des armes (décision R74) et entraînement (décision R104)

test('solidité d’une arme (modèle ordinateur, AK17, AX17) : « N / M » relue ; à son maximum ou au-delà, rien ; le « / » du modèle n’est pas une valeur ; ce qui ne se lit pas est dit', () => {
  const epee = epeeLongue();
  const max = M.durabiliteMaxDArme(regles, { arme_id: epee.id, materiau_id: regles.materiau_arme_defaut });
  assert.ok(max >= 2, 'une arme qui a des crans à perdre');
  const lire = (valeurs) => ficheDuClasseur(regles, ordinateur({ AA10: epee.nom, ...valeurs }));
  for (const [AK17, attendue] of [[`1 / ${max}`, 1], [`0 / ${max}`, 0], ['1', 1], ['0/' + max, 0], [String(max), null], [`${max} / ${max}`, null], [`${max + 2} / ${max}`, null],
    [MODELE_DE_LA_SOLIDITE, null], [` ${MODELE_DE_LA_SOLIDITE} `, null], ['', null], [`-1 / ${max}`, 0]]) {
    const r = lire({ AK17 });
    assert.deepEqual([r.fiche.armes[0].durabilite ?? null, r.nonRepris, r.remarques], [attendue, [], []], AK17);
    assert.equal('durabilite' in r.fiche.armes[0], attendue !== null, `${AK17} : la clé seulement quand il y a une valeur`);
  }
  // un décimal : arrondi vers le bas, et dit ; un maximum écrit autre que celui du site (R51) : dit
  let r = lire({ AK17: `1,5 / ${max}` });
  assert.deepEqual([r.fiche.armes[0].durabilite, r.remarques], [1, [`Arme 1, solidité : « 1,5 / ${max} » lu 1`]]);
  r = lire({ AK17: `1 / ${max + 4}` });
  assert.deepEqual([r.fiche.armes[0].durabilite, r.remarques], [1, [`Arme 1 (${epee.nom}) : solidité maximale écrite ${max + 4}, le site calcule ${max} (décision R51)`]]);
  // le maximum de l'arme forgée : composition et amélioration relues d'abord (un matériau qui ajoute un cran)
  const solide = regles.materiaux_armes.find((m) => m.cran_solidite > 0);
  assert.ok(solide, 'un matériau qui ajoute des crans');
  r = lire({ AA13: `Composition : ${solide.nom}`, AK17: `${max} / ${max + solide.cran_solidite}` });
  assert.deepEqual([r.fiche.armes[0].materiau_id, r.fiche.armes[0].durabilite, r.remarques], [solide.id, max, []]);
  // l'arme 2 (AX17)
  r = ficheDuClasseur(regles, ordinateur({ AN10: epee.nom, AX17: `0 / ${max}` }));
  assert.deepEqual(r.fiche.armes.map((x) => [x.rang, x.durabilite]), [[2, 0]]);
  // ce qui ne se lit pas, une arme sans solidité (arme de monstre, R45), une solidité sans arme : dans nonRepris
  assert.deepEqual(lire({ AK17: 'cassée' }).nonRepris, [`Arme 1 (${epee.nom}), solidité : « cassée » illisible`]);
  const monstre = regles.armes.find((a) => a.solidite === null);
  r = ficheDuClasseur(regles, ordinateur({ AA10: monstre.nom, AK17: '1 / 2' }));
  assert.deepEqual([r.fiche.armes[0].arme_id, r.fiche.armes[0].durabilite, r.nonRepris], [monstre.id, undefined, [`Arme 1 (${monstre.nom}), solidité : « 1 / 2 » sans place sur le site (arme sans solidité)`]]);
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ AK17: '1 / 2' })).nonRepris, ['Arme 1, solidité : « 1 / 2 » sans arme']);
  assert.deepEqual(ficheDuClasseur(regles, ordinateur({ AA10: 'Épée inventée', AK17: '1 / 2' })).nonRepris,
    ['Arme 1 : « Épée inventée » introuvable dans les règles', 'Arme 1, solidité : « 1 / 2 » sans arme reconnue']);
  // la fiche auto n'écrit que le maximum (AK15, AX15, calculé) : jamais relu
  for (const values of [LUCIEN, LOUISE]) {
    assert.ok(lue(values, 'AK15'), 'une solidité écrite');
    const auto = importer(avec(values, { AK15: '0', AX15: '1' }));
    assert.ok(auto.fiche.armes.length && auto.fiche.armes.every((x) => !('durabilite' in x)));
    assert.ok(!auto.nonRepris.some((x) => /solidité/i.test(x)));
  }
});

test('entraînement (décision R104) : la case L42 relue en lignes de compétence dans les deux dispositions, recollée à sa suite dans la note ; un texte, des lignes de texte', () => {
  const lignes = (r) => r.fiche.entrainements.map(({ rang, competence_id, valeur, texte }) => [rang, competence_id ?? texte, valeur]);
  assert.deepEqual(lignes(ficheDuClasseur(regles, ordinateur({ L42: '2 Magie | 10 Concentration' }))), [[1, 'magie', 2], [2, 'concentration', 10]]);
  assert.deepEqual(lignes(ficheDuClasseur(regles, ordinateur({ L42: 'Magie 2 | Concentration 10' }))), [[1, 'magie', 2], [2, 'concentration', 10]], 'l’écriture de la page');
  // le texte libre d'avant (R71) : une ligne de texte par ligne de la case ; et celles de la note après
  assert.deepEqual(lignes(ficheDuClasseur(regles, ordinateur({
    L42: '  Livre lu : Boule de feu\r\nAccordé par le MJ : +5 Survie  ', BA54: `${MARQUEUR_DES_NOTES}\nEntraînement : Béni par la Dame du lac`,
  }))), [[1, 'Livre lu : Boule de feu', null], [2, 'Accordé par le MJ : +5 Survie', null], [3, 'Béni par la Dame du lac', null]]);
  assert.deepEqual(ficheDuClasseur(regles, VIERGE).fiche.entrainements, []);
  // une case mixte d'avant (R71) : la ligne des compétences lue, l'autre en texte
  assert.deepEqual(lignes(ficheDuClasseur(regles, ordinateur({ L42: '2 Magie | 10 Concentration\nLivre de magie lu : Boule de feu' }))),
    [[1, 'magie', 2], [2, 'concentration', 10], [3, 'Livre de magie lu : Boule de feu', null]]);
  // coupé par la page (une rangée) : le début dans la case, la suite dans la note
  const r = ficheDuClasseur(regles, ordinateur({
    L42: 'Magie 2 | Concentration 10 …', BA54: `${MARQUEUR_DES_NOTES}\nSuite de la case L42 : | Observation 10\nEntraînement : Livre lu : Boule de feu`,
  }));
  assert.deepEqual(lignes(r), [[1, 'magie', 2], [2, 'concentration', 10], [3, 'observation', 10], [4, 'Livre lu : Boule de feu', null]]);
  assert.deepEqual(r.nonRepris, []);
  // la fiche auto : ses compétences (elles départagent aussi la compétence d'un accessoire : bonusDEntrainement)
  assert.deepEqual(importer(LUCIEN).fiche.entrainements.map((l) => [l.competence_id, l.valeur]), [...bonusDEntrainement(regles, lue(LUCIEN, 'L42'))]);
  assert.deepEqual(importer(avec(LUCIEN, { L42: '' })).fiche.entrainements, []);
});

test('modèle ordinateur : la ceinture admet un carquois vide, pas un autre objet à 0 (décision R89 : « Un Carquois à 0 est juste un carquois vide »)', () => {
  const nomDe = (id) => regles.ressources.find((r) => r.id === id).nom;
  const carquois = nomDe(regles.ceinture.objets.find((o) => o.famille === 'contenant').ressource_id);
  const fiole = nomDe(regles.ceinture.objets.find((o) => o.famille === 'fiole').ressource_id);
  const [a, b] = ORDINATEUR.ceinture;
  const r = ficheDuClasseur(regles, ordinateur({ [a]: `${carquois} ×0`, [b]: `${fiole} ×0` }));
  assert.deepEqual(r.fiche.ceinture.map((o) => [o.rang, o.nom, o.quantite]), [[1, carquois, 0]]);
  assert.deepEqual(r.nonRepris.filter((x) => /Ceinture/.test(x)), [`Ceinture 2 : « ${fiole} » en quantité 0`]);
});

test('R468 : un ancien tableur qui écrit « D/S/B » se relit comme un « D/S » (les cases se lisent par leur place, pas par l’en-tête de la colonne)', () => {
  const lu = (entete) => importer(avec(LUCIEN, { BZ1: entete }));
  assert.deepEqual(lu('D/S/B').fiche, lu('D/S').fiche);
  assert.deepEqual(lu('D/S/B').fiche, importer(LUCIEN).fiche);
});
