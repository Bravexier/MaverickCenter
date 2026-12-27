// Des dons dont la fiche ne lisait pas une phrase, ou la lisait de travers (décision R505 ; demande du propriétaire : « refaire un tour sur tous les dons pour
// voir tout ce qui n'est pas pris en compte ») : les résistances et les immunités. (2) « Immunité au saignement » (Minotaure et Orios « Sang contrôlé »),
// « Immunité à la paralysie » (Rokh « Isolant ») et l'immunité à l'altération liée à la magie innée (Tueur « Anticorps ... ») comptent comme les immunités déjà
// lues (question Q59 : « Oui, dans un lot à part (Recommandé) »), sans qu'une immunité de situation devienne permanente (R128) ; « Infatigable » du
// Pugiliste : « Ne peut pas subir l'état « Fatigue » » est une immunité, la phrase négative qui la suit ne donne plus un cran ; (6) « Adaptation » de
// l'Ocultomancien : +1 cran à UNE magie à laquelle la magie innée est vulnérable — comptée d'office s'il n'y en a qu'une, choisie sinon (enregistrée comme
// « Résilience », R137), rien sans vulnérabilité. Le lecteur lit une phrase, jamais un nom de don : ses écritures s'épinglent dans
// test/resistance-texte.test.mjs ; ici, les règles et le calcul sur l'état d'import (test/aide-base-d-import.mjs), la base du jour par des invariants seulement.
//   node --test test/fiche-dons-resistances.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { CASES_RESISTANCES } from '../src/lib/fiche-tableur-cases.mjs';
import { cellulesDeLaFiche } from '../src/lib/fiche-tableur-export.mjs';
import { cheminDImport, reglesDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const MAGIE = (slug) => `magies/magie-${slug}`;
const [FEU, EAU, GLACE, TERRE, VENT, FOUDRE, SANG, ESPACE, VIDE, ARCANE] = ['du-feu', 'de-leau', 'de-la-glace', 'de-la-terre', 'du-vent', 'de-la-foudre', 'du-sang', 'de-lespace-temps', 'du-vide', 'de-larcane'].map(MAGIE);
const PI = 'magies/potentiel-illimite';
const ETAT = (slug) => `guide/liste-des-alterations-d-etat#etat:${slug}`;
const [SAIGNEMENT, PARALYSIE, FATIGUE] = ['saignement', 'paralysie', 'fatigue'].map(ETAT);
const SYMBIOSE = 'guide/postures#posture:symbiose';
const ADAPTATION = 'capacites/ocultomancien-adaptation';

const regles = reglesDImport();
/** Les règles de la base du jour : jamais une valeur ni une phrase épinglée, seulement ce que la lecture garantit de n'importe quel texte. */
const reglesDuJour = chargerReglesDeFiche(ouvrirBase({ sansExemples: false }));
const xpDuNiveau = (n, r = regles) => r.niveaux.find((l) => l.niveau === n).xp_min;
const donsDesClasses = (r) => r.classes.flatMap((c) => c.dons.map((d) => ({ ...d, classe: c })));
const donDe = (id, r = regles) => {
  const d = donsDesClasses(r).find((x) => x.id === `capacites/${id}`);
  assert.ok(d, id);
  return d;
};
/** Un humain central (aucune résistance de race) de la classe et de la spécialité du don `id`, au niveau `niveau` (mode bi : celui du niveau global, R2), le don choisi. */
const avecLeDon = (id, { niveau = null, r = regles, ...reste } = {}) => {
  const d = donDe(id, r);
  return {
    ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', magie_innee_id: FEU, mode_classe: 'bi', xp: xpDuNiveau(niveau ?? d.niveau, r),
    classes: [{ rang: 1, classe_id: d.classe.id, specialite_id: d.specialite_id ?? null }], capacites: d.nature === 'choix' ? [{ capacite_id: d.id }] : [], ...reste,
  };
};
const sansLeDon = (f) => ({ ...f, capacites: [] });
const cibles = (f, r = regles) => M.resistancesDe(r, f).paliers.flatMap((p) => p.cibles.map((c) => ({ ...c, rangee: p.id })));
const cible = (f, id, r = regles) => cibles(f, r).find((c) => c.id === id) ?? null;
/** Les lignes du tableau : id de la cible → ses crans, ou « immunité ». */
const lignes = (f, r = regles) => Object.fromEntries(cibles(f, r).map((c) => [c.id, c.immunite ? 'immunité' : c.crans]));
/** Ce qui change entre deux tableaux : id → [avant, après] (undefined : pas de ligne). */
const ecarts = (avant, apres) => Object.fromEntries([...new Set([...Object.keys(avant), ...Object.keys(apres)])].filter((k) => avant[k] !== apres[k]).map((k) => [k, [avant[k], apres[k]]]));
const aChoisir = (f, r = regles) => M.resistancesDe(r, f).aChoisir;
const enAttente = (f, r = regles) => M.choixEnAttente(r, f).filter((c) => c.nature === 'resistance');
const nomDe = (id, r = regles) => [...r.magies, ...r.etats].find((x) => x.id === id).nom;
/** Les magies auxquelles la magie `id` est vulnérable, lues dans sa liste, dans l'ordre des magies. */
const vulnerabilites = (id, r = regles) => r.magies.map((m) => m.id).filter((x) => r.magies.find((m) => m.id === id).resistances.some((e) => e.type === 'magie' && e.id === x && e.crans < 0));
const script = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');

// ------------------------------------------------------------------ (2) les immunités

test('R505 (2), Q59 : ce que donnent les dons qui écrivent une immunité ; ceux d’avant ne changent pas ; une immunité de situation, d’un autre ou sans cible connue ne donne rien', () => {
  const immunite = (type, id) => ({ effets: [{ type, id, immunite: true }], choix: false });
  for (const [don, attendu] of [
    ['minotaure-sang-controle', immunite('etat', SAIGNEMENT)], ['orios-sang-controle', immunite('etat', SAIGNEMENT)], ['rokh-isolant', immunite('etat', PARALYSIE)],
    ['tueur-anti-corps', immunite('etat_magie_innee', null)], ['pugiliste-infatigable', immunite('etat', FATIGUE)],
    // lues avant ce lot, sans changement
    ['guerrier-brave', immunite('etat', ETAT('couardise'))], ['jackalope-oreille-dacier', immunite('etat', ETAT('surdite'))],
    ['kitsune-vue-claire', immunite('etat', ETAT('aveuglement'))], ['anansi-anti-corps', immunite('etat', ETAT('poison'))],
  ]) assert.deepEqual(donDe(don).resistances, attendu, don);
  for (const don of [
    'minotaure-sabot-dur', 'olwman-acuite', // « aux pièges au sol », « aux attaques discrètes et sournoises » : ni une magie ni une altération
    'barde-touerk', 'goleois-chant-15', 'kitsune-teleporfeu', 'moine-pas-encore', 'pugiliste-rage-folle', // un temps, un allié, le temps d'un sort
    'moine-fidelite', 'martiale-rage-sans-peur', 'martiale-ineluctable', // « à 95% », « (Rage) », « (Posture Focus) »
    'tueur-innaretable', 'tueur-sournefice', 'ocultomancien-pilonnage', // l'immunité de la cible
  ]) assert.equal(donDe(don).resistances, undefined, don);
});

test('R505 (2) : Minotaure de Terre, « Sang contrôlé » — le Saignement passe de la Vulnérabilité (la Terre) à l’Immunité, sous le nom du don ; ni avant son niveau, ni sans le choisir', () => {
  const f = avecLeDon('minotaure-sang-controle', { magie_innee_id: TERRE });
  assert.deepEqual(ecarts(lignes(sansLeDon(f)), lignes(f)), { [SAIGNEMENT]: [-1, 'immunité'] });
  assert.deepEqual([cible(f, SAIGNEMENT).rangee, cible(f, SAIGNEMENT).origines], ['immunite', [{ nom: 'Terre (magie innée)', crans: -1 }, { nom: 'Sang contrôlé (Minotaure)', immunite: true }]]);
  assert.deepEqual(lignes({ ...f, xp: xpDuNiveau(donDe('minotaure-sang-controle').niveau - 1) }), lignes(sansLeDon(f)));
  // rien à choisir, rien à noter à la main
  assert.deepEqual([aChoisir(f), M.resistancesDe(regles, f).auChoix, enAttente(f)], [[], [], []]);
  // l'export en tableur : dans la case de la ligne Immunité, comme sur la fiche
  const caseDeLImmunite = CASES_RESISTANCES.find((k) => k.palier === 'immunite').cibles;
  assert.deepEqual([f, sansLeDon(f)].map((g) => cellulesDeLaFiche(regles, g).cellules[caseDeLImmunite] ?? ''), [nomDe(SAIGNEMENT), '']);
});

test('R505 (2) : Orios « Sang contrôlé » et Rokh « Isolant » — le Saignement, la Paralysie en Immunité, que la magie innée y soit résistante, vulnérable ou neutre', () => {
  for (const [don, id, nom] of [['orios-sang-controle', SAIGNEMENT, 'Sang contrôlé (Orios)'], ['rokh-isolant', PARALYSIE, 'Isolant (Rokh)']]) {
    const crans = new Set();
    for (const m of regles.magies) {
      const f = avecLeDon(don, { magie_innee_id: m.id });
      const avant = lignes(sansLeDon(f));
      crans.add(avant[id]);
      assert.deepEqual(ecarts(avant, lignes(f)), { [id]: [avant[id], 'immunité'] }, `${don} : ${m.nom}`);
      assert.deepEqual(cible(f, id).origines.at(-1), { nom, immunite: true });
    }
    assert.deepEqual([...crans].sort(), [-1, 1, undefined], `${don} : les trois cas`);
  }
});

test('R505 (2) : Tueur « Anticorps ... » — l’immunité à l’altération liée à la magie innée, quelle qu’elle soit, et à elle seule ; le Potentiel Illimité n’en a pas : rien', () => {
  let comptees = 0;
  for (const m of regles.magies) {
    const f = avecLeDon('tueur-anti-corps', { magie_innee_id: m.id });
    const avant = lignes(sansLeDon(f));
    if (!m.etat_id) {
      assert.equal(m.id, PI);
      assert.deepEqual(lignes(f), avant, m.nom);
      continue;
    }
    comptees += 1;
    assert.deepEqual(ecarts(avant, lignes(f)), { [m.etat_id]: [avant[m.etat_id], 'immunité'] }, m.nom);
    assert.deepEqual(cible(f, m.etat_id).origines.at(-1), { nom: 'Anticorps ... (Tueur)', immunite: true }, m.nom);
  }
  assert.equal(comptees, 14);
  // la magie acquise n'y change rien : « l'altération d'état lié à la magie innée »
  const f = avecLeDon('tueur-anti-corps', { magie_innee_id: FEU, magie_acquise_id: FOUDRE });
  assert.deepEqual(ecarts(lignes(sansLeDon(f)), lignes(f)), { [ETAT('brulure')]: [1, 'immunité'] });
  // sans magie innée encore choisie : rien
  assert.deepEqual(lignes({ ...f, magie_innee_id: null, magie_acquise_id: null }), {});
});

// ------------------------------------------------------------------ (2) « Infatigable »

test('R505 (2) : Pugiliste « Infatigable » — la Fatigue en Immunité, plus en Résistance (+1) ; un Pugiliste du Vide, vulnérable à la Fatigue, aussi', () => {
  for (const [magie, avant] of [[FEU, undefined], [VIDE, -1], [ESPACE, 1]]) {
    const f = avecLeDon('pugiliste-infatigable', { magie_innee_id: magie });
    assert.deepEqual(ecarts(lignes(sansLeDon(f)), lignes(f)), { [FATIGUE]: [avant, 'immunité'] }, magie);
    assert.deepEqual(cible(f, FATIGUE).origines.at(-1), { nom: 'Infatigable (Pugiliste)', immunite: true });
  }
});

/** Les règles d'une copie de la base de l'import où un don écrit ce texte d'essai. */
function reglesOuLeDonEcrit(id, effet) {
  const copie = fichierTemporaire(`regles-${id.split('/')[1]}.db`, 'dons-resistances');
  copyFileSync(cheminDImport(), copie);
  const db = new DatabaseSync(copie);
  assert.equal(db.prepare('UPDATE capacite SET effet = ? WHERE id = ?').run(effet, id).changes, 1);
  const r = chargerReglesDeFiche(db);
  db.close();
  return r;
}

test('R505 (2) : « Infatigable » — l’immunité est montrée avec la réserve que le don écrit, sur la ligne comme dans l’infobulle', () => {
  const reserve = 'N’immunise pas de la fatigue due à des combats trop longs.';
  const r = reglesOuLeDonEcrit('capacites/pugiliste-infatigable', `Ne peut pas subir l’état « Fatigue ». ${reserve}`);
  const origine = cible(avecLeDon('pugiliste-infatigable'), FATIGUE, r).origines.at(-1);
  assert.deepEqual(origine, { nom: 'Infatigable (Pugiliste)', immunite: true, reserve });
  assert.equal(M.origineDImmunite(origine), `immunisé (Infatigable (Pugiliste)) : ${reserve}`);
  assert.equal(M.origineDImmunite({ nom: 'Isolant (Rokh)', immunite: true }), 'immunisé (Isolant (Rokh))');
  assert.match(script, /o\.immunite \? origineDImmunite\(o\)/);
});

test('R505 : un don actif qui écrit une immunité ne donne rien (R128) : une résistance ne se lit que d’un don passif', () => {
  const actif = donsDesClasses(regles).find((d) => d.type !== 'passif' && d.nature === 'classe');
  const r = reglesOuLeDonEcrit(actif.id, 'Immunité au saignement.');
  assert.equal(donDe(actif.id.slice('capacites/'.length), r).resistances, undefined, actif.id);
});

// ------------------------------------------------------------------ (6) « Adaptation »

/** Ce que « Adaptation » fait dans les règles `r`, pour chaque magie innée : rien, un cran d'office ou un choix, selon le nombre de ses vulnérabilités magiques. */
function verifierAdaptation(r, id) {
  const vus = { rien: 0, office: 0, choix: 0 };
  const don = donsDesClasses(r).find((d) => d.id === id);
  const { rang, crans } = don.resistances.au_choix.find((c) => c.vulnerabilites_magie_innee);
  const duDon = (f) => aChoisir(f, r).filter((c) => c.source === id && c.rang === rang);
  const attendu = (f) => enAttente(f, r).filter((c) => c.cle === M.cleDeChoix.resistance(id, rang)).length;
  for (const m of r.magies) {
    const f = avecLeDon(id.slice('capacites/'.length), { r, magie_innee_id: m.id });
    const avant = lignes(sansLeDon(f), r);
    const options = vulnerabilites(m.id, r);
    const plus = (x) => ({ [x]: [avant[x], (avant[x] ?? 0) + crans || undefined] });
    if (options.length < 2) {
      // aucune : rien, sans mention ; une seule : rien à choisir, elle est comptée
      vus[options.length ? 'office' : 'rien'] += 1;
      assert.deepEqual(ecarts(avant, lignes(f, r)), options.length ? plus(options[0]) : {}, m.nom);
      assert.deepEqual([duDon(f), attendu(f)], [[], 0], m.nom);
    } else {
      vus.choix += 1;
      assert.deepEqual(duDon(f).map((c) => [c.crans, c.magie, c.alteration, c.options, c.choisi, c.fait]), [[crans, true, false, options, null, false]], m.nom);
      assert.deepEqual(lignes(f, r), avant, `${m.nom} : rien tant que le choix n’est pas fait`);
      assert.equal(attendu(f), 1, m.nom);
      for (const o of options) {
        const g = { ...f, ...M.resistanceApresChoix(f, id, rang, o, true) };
        assert.deepEqual(ecarts(avant, lignes(g, r)), plus(o), `${m.nom} : ${o}`);
        assert.deepEqual([M.resistanceChoixValables(r, g), attendu(g)], [[{ source: id, rang, magie_id: o }], 0], `${m.nom} : ${o}`);
      }
    }
    assert.ok(!M.resistancesDe(r, f).auChoix.some((n) => n.startsWith(don.nom)), `${m.nom} : plus « laissée au choix, à noter à la main »`);
  }
  return vus;
}

test('R505 (6) : Ocultomancien « Adaptation » — aucune vulnérabilité magique : rien ; une seule : comptée d’office ; plusieurs : un choix parmi elles, un cran de plus à la magie choisie', () => {
  assert.deepEqual(donDe('ocultomancien-adaptation').resistances, { effets: [], choix: false, au_choix: [{ rang: 1, crans: 1, magie: true, vulnerabilites_magie_innee: true }] });
  const vus = verifierAdaptation(regles, ADAPTATION);
  assert.equal(vus.rien + vus.office + vus.choix, regles.magies.length);
  assert.ok(vus.rien >= 1 && vus.office >= 1 && vus.choix >= 1, JSON.stringify(vus));
});

test('R505 (6) : un Ocultomancien de Feu choisit l’Eau ou le Vent — 30 dégâts d’Eau, 4 d’AM : 52 avant, 26 après ; du Vide, l’Espace/Temps compte d’office', () => {
  const f = avecLeDon('ocultomancien-adaptation', { magie_innee_id: FEU });
  const recus = (g, type) => M.degatsRecus(regles, g, { entrants: 30, type }).recus;
  assert.deepEqual(aChoisir(f).map((c) => c.options.map((o) => nomDe(o)).sort()), [['Eau', 'Vent']]);
  assert.deepEqual(enAttente(f), [{
    nature: 'resistance', cle: M.cleDeChoix.resistance(ADAPTATION, 1),
    libelle: `Résistance Adaptation (Ocultomancien) : +1 cran à une magie à laquelle la magie innée est vulnérable (${aChoisir(f)[0].options.map((o) => nomDe(o)).join(' ou ')})`,
  }]);
  const g = { ...f, ...M.resistanceApresChoix(f, ADAPTATION, 1, EAU, true) };
  assert.deepEqual([recus(f, EAU), recus(g, EAU), recus(f, VENT), recus(g, VENT)], [52, 26, 52, 52], '(30 − 4) × 2 : la Vulnérabilité ; le Vent, pas choisi, la garde');
  assert.equal(cible(g, EAU), null, 'la vulnérabilité est annulée : plus de ligne');
  // les crans des autres s'ajoutent, comme partout : l'Eau acquise résiste à l'Eau, le choix la fait passer de 0 à +1, sous le nom du don
  const deux = { ...g, magie_acquise_id: EAU };
  assert.deepEqual([lignes(sansLeDon(deux))[EAU], lignes(deux)[EAU]], [undefined, 1]);
  assert.deepEqual(cible(deux, EAU).origines.at(-1), { nom: 'Adaptation (Ocultomancien)', crans: 1 });
  // les vulnérabilités de la magie acquise ne sont pas « possédées en raison de la magie innée » : elles ne s'ajoutent pas aux options
  assert.deepEqual(aChoisir(deux)[0].options, vulnerabilites(FEU));
  assert.ok(vulnerabilites(EAU).some((x) => !vulnerabilites(FEU).includes(x)));
  const vide = avecLeDon('ocultomancien-adaptation', { magie_innee_id: VIDE });
  assert.deepEqual([recus(sansLeDon(vide), ESPACE), recus(vide, ESPACE)], [52, 26]);
});

test('R505 (6) : le choix se garde comme celui de « Résilience » (R137) et tombe quand il n’est plus valable — magie innée changée, don perdu, magie sans vulnérabilité', () => {
  const RESILIENCE = 'capacites/ocultomancien-resilience';
  const f = avecLeDon('ocultomancien-adaptation', { magie_innee_id: FEU });
  const choix = (magie_id, source = ADAPTATION) => ({ source, rang: 1, magie_id });
  const g = { ...f, resistance_choix: [choix(EAU)] };
  assert.deepEqual(M.resistanceChoixValables(regles, g), [choix(EAU)]);
  // la Glace est vulnérable au Feu et au Vent : l'Eau n'est plus une option, le Vent en est encore une
  assert.deepEqual(M.resistanceChoixValables(regles, { ...g, magie_innee_id: GLACE }), []);
  assert.deepEqual(M.resistanceChoixValables(regles, { ...f, magie_innee_id: GLACE, resistance_choix: [choix(VENT)] }), [choix(VENT)]);
  // une seule vulnérabilité (le Vide), aucune (l'Arcane, le Potentiel Illimité) : plus de choix à garder
  for (const magie of [VIDE, ARCANE, PI]) assert.deepEqual(M.resistanceChoixValables(regles, { ...g, magie_innee_id: magie }), [], magie);
  // une magie à laquelle le Feu n'est pas vulnérable, une altération : ni comptées ni gardées
  for (const mauvais of [choix(GLACE), { source: ADAPTATION, rang: 1, etat_id: SAIGNEMENT }, { ...choix(EAU), rang: 2 }]) {
    assert.deepEqual(M.resistanceChoixValables(regles, { ...f, resistance_choix: [mauvais] }), [], JSON.stringify(mauvais));
    assert.deepEqual(lignes({ ...f, resistance_choix: [mauvais] }), lignes(f), JSON.stringify(mauvais));
  }
  // le don quitté, le niveau perdu
  assert.deepEqual(M.resistanceChoixValables(regles, sansLeDon(g)), []);
  assert.deepEqual(M.resistanceChoixValables(regles, { ...g, xp: xpDuNiveau(donDe('ocultomancien-adaptation').niveau - 1) }), []);
  assert.deepEqual(M.resistanceApresChoix(g, ADAPTATION, 1, null, true), { resistance_choix: [] });
  // avec « Résilience » : deux choix, chacun sous sa source, qui s'additionnent
  const deux = { ...g, capacites: [{ capacite_id: ADAPTATION }, { capacite_id: RESILIENCE }], resistance_choix: [choix(EAU), choix(EAU, RESILIENCE)] };
  assert.deepEqual(M.resistanceChoixValables(regles, deux).map((c) => c.source).sort(), [ADAPTATION, RESILIENCE]);
  assert.equal(lignes(deux)[EAU], 1, '−1 de la magie, +1 et +1 des deux dons');
});

test('R505 (6), R111 : en Symbiose, la magie innée désactivée n’a plus de vulnérabilité, il n’y a rien à réduire ; le choix reste fait et enregistré', () => {
  const f = avecLeDon('ocultomancien-adaptation', { magie_innee_id: FEU, magie_acquise_id: GLACE, posture_id: SYMBIOSE, symbiose_magie_id: GLACE, resistance_choix: [{ source: ADAPTATION, rang: 1, magie_id: EAU }] });
  assert.equal(M.resistancesDe(regles, f).desactivee.id, FEU);
  assert.deepEqual(lignes(f), lignes(sansLeDon(f)));
  assert.deepEqual([aChoisir(f).map((c) => [c.choisi, c.fait]), M.resistanceChoixValables(regles, f), enAttente(f)], [[[EAU, true]], f.resistance_choix, []]);
  // une seule vulnérabilité, comptée d'office : pareil ; la magie innée gardée active, ou une autre posture : elle compte
  const vide = avecLeDon('ocultomancien-adaptation', { magie_innee_id: VIDE, magie_acquise_id: FEU, posture_id: SYMBIOSE, symbiose_magie_id: FEU });
  assert.deepEqual(lignes(vide), lignes(sansLeDon(vide)));
  for (const x of [{ symbiose_magie_id: VIDE }, { posture_id: null }]) assert.deepEqual(ecarts(lignes(sansLeDon({ ...vide, ...x })), lignes({ ...vide, ...x })), { [ESPACE]: [-1, undefined] });
});

test('R505 (6) : la page propose le choix sous le tableau des résistances, avec les mots du tiroir (src/scripts/fiche.mjs, lu comme un texte)', () => {
  const resistances = script.slice(script.indexOf('function construireResistances()'), script.indexOf('// ------------------------------------------------------------------ classes'));
  assert.match(resistances, /\$\{c\.magie \? ` à \$\{magieAuChoix\(c\)\}/);
  assert.equal(M.magieAuChoix({ vulnerabilitesMagieInnee: true }), 'une magie à laquelle la magie innée est vulnérable');
  assert.equal(M.magieAuChoix({}), 'une magie');
  // la liste est refaite quand la magie innée change ses options (la clé de reconstruction les porte)
  assert.match(resistances, /resistancesAChoisir\.map\(\(c\) => \[c\.source, c\.rang, c\.options\]\)/);
});

// ------------------------------------------------------------------ la base du jour

test('R505, base du jour : une résistance ne se lit que d’un don passif ; « Immunité à <cible connue> », seule dans sa phrase, est lue sauf dans un don sous condition ; « Adaptation » suit les listes des magies du jour', () => {
  const cibles = [...reglesDuJour.magies, ...reglesDuJour.etats].map((x) => [x.id, new RegExp(`^-?\\s*Immunité (?:à la |au |aux |à l['’])${x.nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\.?$`, 'i')]);
  for (const d of donsDesClasses(reglesDuJour)) {
    if (d.resistances) assert.equal(d.type, 'passif', d.id);
    if (d.type !== 'passif' || /^\s*\(|doit être/i.test(d.effet ?? '')) continue; // « (Rage) », « (Posture …) », « Doit être dans l'eau » : tout le don en dépend
    for (const p of String(d.effet ?? '').split('\n')) {
      const ecrites = cibles.filter(([, seule]) => seule.test(p.trim())).map(([id]) => id);
      if (ecrites.length) assert.ok(d.resistances?.effets.some((e) => e.immunite && ecrites.includes(e.id)), `${d.id} : ${p}`);
    }
    if (d.nature === 'choix' && d.resistances?.au_choix?.some((c) => c.vulnerabilites_magie_innee)) verifierAdaptation(reglesDuJour, d.id);
  }
});
