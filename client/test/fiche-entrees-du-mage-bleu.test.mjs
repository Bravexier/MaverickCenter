// Trois entrées du tableau du Mage Bleu, qu'obtiennent ses dons « Variable » (décision R181), dont la phrase joue tout le temps et que la fiche ne comptait pas
// (décision R505 ; demande du propriétaire : « refaire un tour sur tous les dons pour voir tout ce qui n'est pas pris en compte ») : (7) « Force solaire »
// (Lumière), « Augmente tous les dégâts de +5 […] » : chaque arme portée et chaque sort d'attaque (R500), jamais un soin ni un sort « Fer » (R164) ; « Science du
// critique » (Corruption), « […] a +2 à la réussite critique […] » : toutes les compétences, comme un accessoire « peu importe le jet », sous le même plafond
// (R180, R203) ; « Téméraire » (Sang), « Diminue de 5% le malus pour toucher une cible de la posture offensive » : −10 devient −5 (R100), jamais au-delà du
// malus, rien dans une autre posture ni au Mode Hyper 100 % (R172). Ce que ces phrases disent d'une situation (« +7 en grand soleil »), d'une contrepartie (la
// santé perdue) ou de l'échec critique (R182 (1)) reste dans le texte (R128), et aucune autre entrée ne change la fiche sans ligne de don_bonus (R502). Les
// lecteurs lisent une phrase, jamais un nom : phrases et valeurs s'épinglent sur l'état d'import ; la base du jour ne porte que des invariants.
//   node --test test/fiche-entrees-du-mage-bleu.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { cransDArmureEcrits } from '../src/lib/armure-texte.mjs';
import { critiqueDuDon } from '../src/lib/critique-texte.mjs';
import * as D from '../src/lib/degats-texte.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { modeleXlsx } from '../src/lib/fiche-modele.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { cellulesDeLaFiche } from '../src/lib/fiche-tableur-export.mjs';
import { ficheDuClasseur } from '../src/lib/fiche-tableur-import.mjs';
import { COMPETENCES_D_ATTAQUE, malusDePostureDiminue } from '../src/lib/posture-texte.mjs';
import { bonusDeSortsEcrits } from '../src/lib/sort-bonus-texte.mjs';
import { valeurAuNm } from '../src/lib/sort-maitrise.mjs';
import { ecrireXlsx } from '../src/lib/tableur-ecriture.mjs';
import { lireClasseur } from '../src/lib/tableur-lecture.mjs';
import { poserUneArmeElementaire, reglesAvecArmesElementaires } from './aide-armes-elementaires.mjs';
import { cheminDImport, reglesDImport } from './aide-base-d-import.mjs';
import { reglesAvecDesBonus } from './aide-bonus-des-dons.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const BLEU = 'classes/mage-bleu';
const MIMETISME = 'capacites/mage-bleu-mimetisme';
const SOLAIRE = `${BLEU}#entree:lumiere:force-solaire`;
const CRITIQUE = `${BLEU}#entree:corruption:science-du-critique`;
const TEMERAIRE = `${BLEU}#entree:sang:temeraire`;
const LUMIERE = 'magies/magie-de-la-lumiere';
const POSTURE = (slug) => `guide/postures#posture:${slug}`;
/** Les trois phrases, telles que l'import les a écrites. */
const PHRASES = Object.freeze({
  degats: 'Augmente tous les dégâts de +5 (+7 en grand soleil) mais prend 10% de la santé max en dégâts à chaque fin de tour.',
  critique: 'Cette créature a +2 à la réussite critique et à l’échec critique.',
  malus: 'Diminue de 5% le malus pour toucher une cible de la posture offensive.',
});

// les règles de l'import, avec une épée élémentaire d'essai de la Lumière, et celles du jour, telles que la page les reçoit
const importees = reglesDImport();
const premiere = (famille) => importees.armes.find((a) => a.famille_id === famille);
const { regles, posees } = reglesAvecArmesElementaires('entrees-du-mage-bleu', (db) => ({
  epee: poserUneArmeElementaire(db, { arme_id: premiere('epees').id, magie_id: LUMIERE, types: ['taille'], capacite: ['Essai', 'action', 'Texte d’essai'] }),
}));
const duJour = JSON.parse(JSON.stringify(chargerReglesDeFiche(ouvrirBase({ sansExemples: false }))));
const script = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');

const xpDuNiveau = (n) => regles.niveaux.find((l) => l.niveau === n).xp_min;
const entreesDe = (r) => r.classes.flatMap((c) => c.entrees ?? []);
const entreeDe = (id, r = regles) => entreesDe(r).find((e) => e.id === id);
const donsDesClasses = (r) => r.classes.flatMap((c) => c.dons.map((d) => ({ ...d, classe: c })));
/** Ce que les règles ont lu dans le texte d'une entrée : tout sauf ses colonnes et ses bonus chiffrés (don_bonus, décision R502). */
const lusDans = ({ id, magie_id, rang, nom, type, type_brut, limite, effet, bonus, ...lus }) => lus;
/**
 * Un Mage Bleu dont Mimétisme (niveau de classe 1) obtient l'entrée `id`, sa magie innée étant celle de l'entrée ; `obtenue` faux : le même, son choix encore à
 * faire.
 */
const mageBleu = (id, { obtenue = true, niveau = 5, r = regles, ...reste } = {}) => ({
  ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', magie_innee_id: entreeDe(id, r).magie_id, mode_classe: 'bi', xp: xpDuNiveau(niveau),
  caracteristiques: regles.caracteristiques.map((c) => ({ caracteristique_id: c.id, base: 3, croix: 0 })),
  classes: [{ rang: 1, classe_id: BLEU, specialite_id: null }], dons_obtenus: obtenue ? [{ source: MIMETISME, entree_id: id }] : [], ...reste,
});
/** La fiche, chaque compétence de `scores` portée à ce score de fiche (hors posture) par ses points naturels. */
const avecScores = (f, scores) => {
  const sans = Object.fromEntries(M.competencesDe(regles, { ...f, competences: [] }).map((c) => [c.id, c.score]));
  return { ...f, competences: Object.entries(scores).map(([id, s]) => ({ competence_id: id, naturel: s - sans[id] })) };
};
const competences = (f, r = regles) => Object.fromEntries(M.competencesDe(r, f).map((c) => [c.id, c]));
const auNm = (s) => Object.fromEntries(['cout', 'portee', 'dsb', 'effets'].map((c) => [c, valeurAuNm(s[c], s.bonus ?? [], c, 0) ?? '']));
/** Une arme par famille du catalogue. */
const armes = [...new Set(regles.armes.map((a) => a.famille_id))].map(premiere);
/** Les règles d'une copie de l'état d'import où ces dons de classe écrivent ces textes : { [id]: texte }. */
function reglesOuIlsEcrivent(textes) {
  const copie = fichierTemporaire('regles-des-textes.db', 'entrees-du-mage-bleu');
  copyFileSync(cheminDImport(), copie);
  const db = new DatabaseSync(copie);
  const ecrire = db.prepare('UPDATE capacite SET effet = ? WHERE id = ?');
  for (const [id, texte] of Object.entries(textes)) assert.equal(ecrire.run(texte, id).changes, 1, id);
  const r = JSON.parse(JSON.stringify(chargerReglesDeFiche(db)));
  db.close();
  return r;
}

// ------------------------------------------------------------------ les phrases

test('R505 : « Augmente tous les dégâts de +N » se lit en entier — l’autre valeur entre parenthèses et la contrepartie « mais prend … » restent du texte ; ni condition, ni pourcentage, ni « (Rage) »', () => {
  assert.equal(entreeDe(SOLAIRE).effet, PHRASES.degats);
  for (const texte of [PHRASES.degats, 'Augmente tous les dégâts de +5.', 'augmente  tous les\ndégâts de + 5', 'Augmente tous les dégâts de +5 (+7 en grand soleil).']) {
    assert.equal(D.tousLesDegatsEcrits(texte), 5, texte);
    // toutes les armes, d'une seule lecture ; rien dans les bonus de sorts écrits, que la règle ajoute elle-même (jamais deux fois)
    assert.deepEqual(D.bonusDeDegatsEcrit(texte), { valeur: 5, portee: { toutes: true } }, texte);
    assert.deepEqual(bonusDeSortsEcrits(texte), [], texte);
  }
  for (const texte of [
    '(Rage)\nAugmente tous les dégâts de +5.', 'Augmente tous les dégâts de +5%.', 'Augmente tous les dégâts de +5 en forêt.', 'Augmente tous les dégâts de +5 (en grand soleil).',
    'Augmente tous les dégâts de +5 si la cible est à terre.', 'Augmente tous les dégâts de +5. Dure 3 tours.', 'Augmente tous les dégâts de +5 mais seulement la nuit.',
    'Augmente tous les dégâts de +5 mais prend effet seulement en Rage.', 'Augmente tous les dégâts de +5 mais prend 10% de la santé max en dégâts seulement en Rage.',
    'Augmente tous les dégâts de feu de +5.', 'Augmente les dégâts de +5.', '+x à tous les dégâts.\nx = +1/15 chakra courant', 'Augmente tous les dégâts de +5 aux armes.', '', null,
  ]) assert.equal(D.tousLesDegatsEcrits(texte), null, String(texte));
  assert.equal(D.bonusDeDegatsEcrit('(Rage)\nAugmente tous les dégâts de +5.').raison, 'situation', 'Rage audacieuse : une situation (R128), mentionnée comme avant');
});

test('R505 : « a +N à la réussite critique (et à l’échec critique) » se lit comme un bonus qui joue tout le temps, sans posture ; toute autre phrase reste ce qu’elle était', () => {
  assert.equal(entreeDe(CRITIQUE).effet, PHRASES.critique);
  for (const texte of [PHRASES.critique, "Cette créature a +2 à la réussite critique et à l'échec critique", 'Cette créature a +2% à la réussite critique.', '+2 à la réussite critique.']) {
    assert.deepEqual(critiqueDuDon(texte), { valeur: 2 }, texte);
  }
  // le don de posture (R182 (3)) garde sa lecture ; une situation, une prochaine attaque, une durée ou une autre écriture : rien (Q88)
  assert.deepEqual(critiqueDuDon('(Posture Offensif)\nAugmente la réussite critique de +5%.'), { postures: ['offensif'], valeur: 5 });
  for (const texte of [
    'Augmente la réussite critique de +5%.', '+1% de réussite critique à tous les jets tant que le personnage est en milieu urbain.', 'Cette créature a +2 à la réussite critique en forêt.',
    'Cette créature a +2 à la réussite critique pour la prochaine attaque.', '(Rage)\nCette créature a +2 à la réussite critique.', 'Cette créature a +2 à la réussite critique. Dure un tour.',
    'Cette créature a +2 à l’échec critique.', '(Posture Offensif)\n+2 à la réussite critique.', '', null,
  ]) assert.equal(critiqueDuDon(texte), null, String(texte));
});

test('R505 : « Diminue de N% le malus pour toucher une cible de la posture X » : la posture, sous le nom que la fiche lui donne, et N ; rien d’une autre phrase', () => {
  assert.equal(entreeDe(TEMERAIRE).effet, PHRASES.malus);
  assert.deepEqual(malusDePostureDiminue(PHRASES.malus), { posture: 'offensif', valeur: 5 });
  assert.deepEqual(malusDePostureDiminue('Diminue de 3 % le malus pour toucher une cible de la posture Offensif'), { posture: 'offensif', valeur: 3 });
  // le nom lu est celui d'une posture de la fiche (postureDuMoment : `noms`)
  assert.ok(regles.postures.some((p) => p.nom.toLowerCase() === malusDePostureDiminue(PHRASES.malus).posture));
  for (const texte of [
    'Diminue de 5% le malus pour toucher une cible.', 'Diminue de 5% le malus pour toucher une cible de la posture offensive contre un non-mort.', '(Rage)\nDiminue de 5% le malus pour toucher une cible de la posture offensive.',
    'Diminue de 5 le malus pour toucher une cible de la posture offensive.', 'Le malus de l’offensif ne s’applique plus pendant 3 tours.', 'Malus de 10% pour toucher une cible', '', null,
  ]) assert.equal(malusDePostureDiminue(texte), null, String(texte));
});

test('R505, R506 : sur les 54 entrées de l’import, les trois lectures des dons de classe, les crans d’armure, et rien d’autre', () => {
  const attendus = {
    [SOLAIRE]: { degats: { valeur: 5, portee: { toutes: true } }, sorts: [{ cible: 'degats', valeur: 5, vises: { tous: true } }] },
    [CRITIQUE]: { critique: { valeur: 2 } },
    [TEMERAIRE]: { malus_diminue: { posture: 'offensif', valeur: 5 } },
    // R506 : « Squelettique » et « Gluant » montent l'armure d'un cran ; « Gluant » retire aussi un cran à la Foudre du personnage
    'classes/mage-bleu#entree:necromancie:squelettique': { armure_crans: [{ type: 'estoc', crans: 1 }] },
    'classes/mage-bleu#entree:eau:gluant': { armure_crans: [{ type: 'frappe', crans: 1 }], resistances: { effets: [{ type: 'magie', id: 'magies/magie-de-la-foudre', crans: -1 }] } },
  };
  assert.equal(entreesDe(regles).length, 54);
  for (const e of entreesDe(regles)) assert.deepEqual(lusDans(e), attendus[e.id] ?? {}, e.id);
  // aucun don de classe ni de race de l'import n'écrit l'une de ces trois phrases : la lecture ne change personne d'autre
  const dons = donsDesClasses(regles);
  assert.deepEqual(dons.filter((d) => D.tousLesDegatsEcrits(d.effet) !== null || d.malus_diminue || (d.critique && !d.critique.postures)).map((d) => d.id), []);
  assert.deepEqual(regles.races.flatMap((r) => r.dons ?? []).filter((d) => D.tousLesDegatsEcrits(d.texte) !== null || (d.critique && !d.critique.postures)).map((d) => d.id), []);
});

// ------------------------------------------------------------------ (7) « Force solaire »

test('R505 (7) : Force solaire, un Mage Bleu de Lumière — +5 aux dégâts de chaque arme portée, dans les deux mains, du catalogue ou élémentaire, sous son nom, une fois', () => {
  const [avec, sans] = [mageBleu(SOLAIRE), mageBleu(SOLAIRE, { obtenue: false })];
  const portees = [...armes.map((a) => ({ arme_id: a.id })), { arme_elementaire_id: posees.epee.id }];
  assert.ok(portees.length > 10);
  for (const [i, x] of portees.entries()) {
    const rang = 1 + (i % 2);
    const [a, b] = [avec, sans].map((f) => M.degatsDArme(regles, { ...f, armes: [{ rang, ...x }] }, rang));
    assert.deepEqual(a.bonus, [...b.bonus, { nom: 'Force solaire (Mage Bleu)', valeur: 5 }], JSON.stringify(x));
    assert.equal(a.total, b.total + 5);
    assert.deepEqual(a.nonComptes, b.nonComptes, 'le « +7 en grand soleil » reste dans le texte (R128)');
  }
  // l'exemple : une Épée Longue de fer, « 1D10+2 » sans l'entrée
  const epee = { rang: 1, arme_id: regles.armes.find((a) => a.nom === 'Épée Longue').id, materiau_id: regles.materiau_arme_defaut };
  const [ecrit, nu] = [avec, sans].map((f) => M.degatsDArmeDuMoment(regles, { ...f, armes: [epee] }, 1));
  assert.equal(ecrit.texte, `${nu.notation}+${nu.total + 5}`);
  // en Offensif (« Dégâts maximum »), le +5 s'ajoute au maximum comme tout bonus
  const [haut, bas] = [avec, sans].map((f) => M.degatsDArmeDuMoment(regles, { ...f, armes: [epee], posture_id: POSTURE('offensif') }, 1).moment);
  assert.equal(Number(haut), Number(bas) + 5);
});

test('R505 (7) : Force solaire, un Mage Bleu à deux classes — l’entrée obtenue compte une seule fois, sur l’arme comme sur les sorts', () => {
  const autre = regles.classes.find((c) => c.id !== BLEU);
  const f = mageBleu(SOLAIRE, { niveau: 10, armes: [{ rang: 1, arme_id: premiere('epees').id }] });
  const deux = { ...f, classes: [...f.classes, { rang: 2, classe_id: autre.id, specialite_id: null }] };
  const nom = 'Force solaire (Mage Bleu)';
  assert.deepEqual(M.degatsDArme(regles, deux, 1).bonus.filter((b) => b.nom === nom), [{ nom, valeur: 5 }]);
  assert.equal(M.bonusDeSortsDuPersonnage(regles, deux).filter((b) => b.nom === nom).length, 1);
});

test('R505 (7) : Force solaire — chaque sort d’attaque gagne +5, sous le nom de l’entrée ; sans « Attaque », le +5 est dit non compté (R500) ; un soin, un sort « Fer » (R164), une protection : rien', () => {
  const [avec, sans] = [mageBleu(SOLAIRE), mageBleu(SOLAIRE, { obtenue: false })];
  const [a, b] = [avec, sans].map((f) => M.contexteDesSorts(regles, f));
  const vus = { degats: 0, horsAttaque: 0, soin: 0, fer: 0 };
  for (const s of regles.sorts) {
    const ecrit = auNm(s);
    const [x, y] = [M.sortDuMoment(regles, avec, s, ecrit, a), M.sortDuMoment(regles, sans, s, ecrit, b)];
    const nature = M.lireDegatsDeSort(ecrit.dsb)?.nature ?? null;
    assert.deepEqual([x.cout, x.portee, x.effets], [y.cout, y.portee, y.effets], s.id);
    if (nature === 'degats' && !s.attaque) {
      assert.deepEqual(x.dsb, y.dsb, `${s.id} : ses dégâts écrits`);
      assert.deepEqual(x.nonComptes, [...y.nonComptes, { nom: 'Force solaire (Mage Bleu)', valeur: 5, raison: 'pas_attaque', cible: 'dsb' }], s.id);
      vus.horsAttaque += 1;
    } else if (nature === 'degats') {
      assert.deepEqual(x.dsb.detail, [...y.dsb.detail, { nom: 'Force solaire (Mage Bleu)', valeur: 5 }], s.id);
      assert.equal(M.lireDegatsDeSort(x.dsb.texte).fixe, M.lireDegatsDeSort(y.dsb.texte).fixe + 5, s.id);
      vus.degats += 1;
    } else {
      assert.deepEqual(x.dsb, y.dsb, s.id);
      if (nature === 'soin' || s.fer) assert.deepEqual(x.nonComptes, y.nonComptes, `${s.id} : rien à mentionner`);
      if (nature === 'soin') vus.soin += 1;
      if (s.fer) vus.fer += 1;
    }
  }
  assert.ok(vus.degats > 100 && vus.horsAttaque > 0 && vus.soin > 10 && vus.fer > 0, JSON.stringify(vus));
});

test('R502, R505 : une ligne « dégâts des armes » de don_bonus sur l’entrée l’emporte sur son texte, pour les armes seulement ; rien ne compte deux fois', () => {
  const r = reglesAvecDesBonus('entrees-du-mage-bleu', [{ entree_id: SOLAIRE, cible: 'degats_armes', valeur: 9 }]);
  const [avec, sans] = [mageBleu(SOLAIRE), mageBleu(SOLAIRE, { obtenue: false })];
  const [a, b] = [avec, sans].map((f) => M.degatsDArme(r, { ...f, armes: [{ rang: 1, arme_id: premiere('epees').id }] }, 1));
  assert.deepEqual([a.total - b.total, a.bonus.filter((x) => x.nom === 'Force solaire (Mage Bleu)')], [9, [{ nom: 'Force solaire (Mage Bleu)', valeur: 9 }]]);
  assert.deepEqual(M.bonusDeSortsDuPersonnage(r, avec), [{ cible: 'degats', valeur: 5, vises: { tous: true }, nom: 'Force solaire (Mage Bleu)', niveau: 5 }], 'la table ne porte pas les sorts');
});

// ------------------------------------------------------------------ (7) « Science du critique »

test('R505 (7) : Science du critique, un Mage Bleu de Corruption — +2 à la réussite critique de toutes ses compétences, 1 à 7 sans autre bonus, dite dans l’infobulle du score', () => {
  const [avec, sans] = [competences(mageBleu(CRITIQUE)), competences(mageBleu(CRITIQUE, { obtenue: false }))];
  assert.equal(Object.keys(avec).length, regles.competences.length);
  for (const [id, c] of Object.entries(avec)) {
    assert.deepEqual(c.critique.origines, [...sans[id].critique.origines, { origine: 'don', nom: 'Science du critique', valeur: 2 }], id);
    assert.equal(c.critique.plage, sans[id].critique.plage + 2, id);
    assert.deepEqual([c.score, c.scoreDuMoment, c.acquis], [sans[id].score, sans[id].scoreDuMoment, sans[id].acquis], `${id} : le score ne change pas`);
  }
  assert.deepEqual(M.lignesDuCritique(avec.medecine.critique), ['Réussite critique : +2 % (1 à 7)', '+2 % (Science du critique)']);
  assert.equal(M.critiqueAffichee(avec.medecine.critique), 7);
});

test('R505 (7) : il se cumule avec le palier, la posture et un accessoire, sous le même plafond (1 à 15) ; un accessoire maudit le réduit ; à deux croix, rien', () => {
  const accessoire = regles.accessoires.find((a) => a.critique === 1);
  const porter = (maudit) => [{ emplacement: 'collier', accessoire_effet_id: accessoire.id, valeur: null, maudit, competence_id: null, arme_famille_id: null }];
  const origines = (c) => c.critique.origines.map((o) => [o.origine, o.valeur]);
  // 113 en Offensif : 103, palier +5, posture +5, l'entrée +2, l'accessoire +1 : 13, ramené à 10
  const haut = competences(avecScores(mageBleu(CRITIQUE, { posture_id: POSTURE('offensif'), accessoires: porter(0) }), { arc: 113 })).arc;
  assert.deepEqual(origines(haut), [['palier', 5], ['posture', 5], ['don', 2], ['accessoire', 1]]);
  assert.deepEqual([haut.critique.brut, haut.critique.bonus, haut.critique.rogne, haut.critique.plage], [13, 10, 3, 15]);
  assert.ok(M.lignesDuCritique(haut.critique).includes('+2 % (Science du critique)'));
  const maudit = competences(mageBleu(CRITIQUE, { accessoires: porter(1) })).medecine;
  assert.deepEqual([origines(maudit), maudit.critique.plage], [[['don', 2], ['accessoire', -1]], 6]);
  const croix = mageBleu(CRITIQUE);
  croix.caracteristiques = croix.caracteristiques.map((c) => (c.caracteristique_id === 'intelligence' ? { ...c, croix: 2 } : c));
  for (const c of M.competencesDe(regles, croix)) assert.equal(c.critique === null, c.caracteristique_id === 'intelligence', c.id);
  // la plage figée d'un sort préparé (R182 (4)) la compte : c'est celle de Concentration à cet instant
  assert.equal(M.critiqueAlaPreparation(regles, mageBleu(CRITIQUE)), M.critiqueAlaPreparation(regles, mageBleu(CRITIQUE, { obtenue: false })) + 2);
});

// ------------------------------------------------------------------ (7) « Téméraire »

test('R505 (7) : Téméraire, un Mage Bleu de Sang en Offensif — −5 au lieu de −10 sur les cinq compétences d’attaque (R100), le don nommé dans le détail du score ; les autres compétences inchangées', () => {
  const offensif = { posture_id: POSTURE('offensif') };
  const [avec, sans] = [true, false].map((obtenue) => competences(avecScores(mageBleu(TEMERAIRE, { ...offensif, obtenue }), { arc: 73 })));
  for (const [id, c] of Object.entries(avec)) {
    const attaque = COMPETENCES_D_ATTAQUE.includes(id);
    assert.deepEqual([sans[id].posture, c.posture], attaque ? [-10, -5] : [0, 0], id);
    assert.deepEqual([c.score, c.scoreDuMoment], [sans[id].score, sans[id].score + (attaque ? -5 : 0)], `${id} : le score de la fiche ne change pas`);
    assert.deepEqual(c.postureDons, attaque ? [{ nom: 'Téméraire (Mage Bleu)', valeur: 5 }] : [], id);
    assert.deepEqual(sans[id].postureDons, [], id);
  }
  // l'exemple : 73 % à l'Arc, 68 % en Offensif au lieu de 63 %
  assert.deepEqual([avec.arc.scoreDuMoment, sans.arc.scoreDuMoment], [68, 63]);
  assert.deepEqual(M.lignesDeLaPosture(avec.arc, 'posture Offensif'), ['73 % -10 (posture Offensif)', '+5 Téméraire (Mage Bleu) (malus de la posture diminué)']);
  assert.deepEqual(M.lignesDeLaPosture(sans.arc, 'posture Offensif'), ['73 % -10 (posture Offensif)']);
  assert.deepEqual(M.lignesDeLaPosture(avec.medecine, 'posture Offensif'), []);
  assert.match(script, /\.\.\.lignesDeLaPosture\(c, nomDeLaPosture\(\)\)/, 'l’infobulle du score de la page');
  // le palier de la réussite critique se lit sur ce score du moment (R180) : 101 donne 96 et non 91
  const palier = (obtenue) => competences(avecScores(mageBleu(TEMERAIRE, { ...offensif, obtenue }), { arc: 101 })).arc;
  assert.deepEqual([palier(true), palier(false)].map((c) => [c.scoreDuMoment, c.critique.origines.some((o) => o.origine === 'palier')]), [[96, true], [91, false]]);
  // le reste de la posture ne change pas : dégâts au maximum, réussite critique, lignes affichées telles qu'écrites
  const [p, q] = [true, false].map((obtenue) => M.postureDuMoment(regles, mageBleu(TEMERAIRE, { ...offensif, obtenue })));
  assert.deepEqual({ ...p, competences: null }, { ...q, competences: null });
});

test('R505 (7) : Téméraire — le malus n’est diminué que dans la posture que la phrase nomme', () => {
  const POSTURE_FOCUS = POSTURE('focus');
  const offensive = regles.postures.find((p) => p.id === POSTURE('offensif'));
  // des règles d'essai où la posture Focus porte le même malus de compétences que l'Offensif
  const r = { ...regles, postures: regles.postures.map((p) => (p.id === POSTURE_FOCUS ? { ...p, chiffres: offensive.chiffres } : p)) };
  const f = avecScores(mageBleu(TEMERAIRE, { posture_id: POSTURE_FOCUS }), { arc: 73 });
  const arc = competences(f, r).arc;
  assert.deepEqual([arc.posture, arc.postureDons], [-10, []]);
});

test('R505 (7) : Téméraire ne fait rien sans posture, dans une autre posture, ni au Mode Hyper 100 %, qui n’a pas les inconvénients (R172)', () => {
  const cas = [{}, ...regles.postures.filter((p) => p.id !== POSTURE('offensif')).map((p) => ({ posture_id: p.id })),
    { mode_hyper: 1, mode_hyper_100: 1 }, { mode_hyper: 1, mode_hyper_100: 1, posture_id: POSTURE('offensif') }];
  for (const x of cas) {
    const [avec, sans] = [true, false].map((obtenue) => M.competencesDe(regles, mageBleu(TEMERAIRE, { niveau: 10, ...x, obtenue })));
    assert.deepEqual(avec, sans, JSON.stringify(x));
    for (const c of avec) assert.deepEqual(c.postureDons, [], `${c.id} ${JSON.stringify(x)}`);
  }
  assert.equal(M.postureDuMoment(regles, mageBleu(TEMERAIRE, { niveau: 10, mode_hyper: 1, mode_hyper_100: 1 })).cent, true, 'le 100 % est bien actif');
});

test('R505 (7) : jamais plus que le malus — 15 % écrits n’en retirent que 10, le score ne monte pas ; deux dons se cumulent jusqu’à zéro', () => {
  const avecLus = (id, x, r = regles) => ({ ...r, classes: r.classes.map((c) => ({ ...c, entrees: c.entrees?.map((e) => (e.id === id ? { ...e, ...x } : e)), dons: c.dons.map((d) => (d.id === id ? { ...d, ...x } : d)) })) });
  const f = avecScores(mageBleu(TEMERAIRE, { posture_id: POSTURE('offensif') }), { arc: 73 });
  const quinze = competences(f, avecLus(TEMERAIRE, { malus_diminue: { posture: 'offensif', valeur: 15 } })).arc;
  assert.deepEqual([quinze.posture, quinze.scoreDuMoment - quinze.score, quinze.postureDons], [0, 0, [{ nom: 'Téméraire (Mage Bleu)', valeur: 10 }]]);
  assert.deepEqual(M.lignesDeLaPosture(quinze, 'posture Offensif'), ['73 % -10 (posture Offensif)', '+10 Téméraire (Mage Bleu) (malus de la posture diminué)'], 'dit même quand il ne reste rien du malus');
  // un don de classe acquis avant l'entrée, qui en retire 7 : il n'en reste que 3 à l'entrée
  const don = regles.classes.find((c) => c.id === BLEU).dons.find((d) => d.type === 'passif' && d.nature === 'classe' && d.niveau <= 5);
  const deux = competences(f, avecLus(don.id, { malus_diminue: { posture: 'offensif', valeur: 7 } })).arc;
  assert.deepEqual([deux.posture, deux.postureDons.map((d) => d.valeur)], [0, [7, 3]]);
});

// ------------------------------------------------------------------ obtenue, ou rien ; un don de classe qui écrit la même phrase ; le classeur

test('R181, R505 : une entrée ne compte qu’obtenue — ni à choisir, ni hors de la liste de sa magie, ni prise par un don qui n’est pas acquis, ni sans la classe', () => {
  const lit = (f) => ({
    arme: M.degatsDArme(regles, { ...f, armes: [{ rang: 1, arme_id: premiere('epees').id }] }, 1), sorts: M.bonusDeSortsDuPersonnage(regles, f),
    competences: M.competencesDe(regles, { ...f, posture_id: POSTURE('offensif') }),
  });
  for (const id of [SOLAIRE, CRITIQUE, TEMERAIRE]) {
    const f = mageBleu(id);
    assert.notDeepEqual(lit(f), lit({ ...f, dons_obtenus: [] }), `${id} : elle change la fiche`);
    const sansEffet = [
      { ...f, magie_innee_id: 'magies/magie-du-feu' }, // hors de la liste : une autre magie innée
      { ...f, dons_obtenus: [{ source: 'capacites/mage-bleu-mime', entree_id: id }] }, // Mime, pas encore acquis (niveau 10, Mage saphir)
      { ...f, classes: [{ rang: 1, classe_id: 'classes/moine', specialite_id: null }] }, // plus de Mage Bleu
    ];
    for (const g of sansEffet) assert.deepEqual(lit(g), lit({ ...g, dons_obtenus: [] }), `${id} : ${JSON.stringify([g.magie_innee_id, g.dons_obtenus, g.classes])}`);
  }
});

test('R505 : un don de classe passif qui écrit l’une des trois phrases compte pareil, à son niveau ; un don actif, jamais (R128)', () => {
  const { classe, dons } = regles.classes.map((c) => ({ classe: c, dons: c.dons.filter((d) => d.type === 'passif' && d.nature === 'classe' && !d.specialite_id) })).find((x) => x.dons.length >= 3);
  const actif = classe.dons.find((d) => d.type !== 'passif' && d.nature === 'classe');
  const [a, b, c] = dons;
  const ecrits = { [a.id]: 'Augmente tous les dégâts de +4.', [b.id]: '+3 à la réussite critique.', [c.id]: 'Diminue de 6% le malus pour toucher une cible de la posture offensive.' };
  const [r, neutre] = [reglesOuIlsEcrivent(ecrits), reglesOuIlsEcrivent(Object.fromEntries(dons.slice(0, 3).map((d) => [d.id, 'Texte d’essai.'])))];
  const f = {
    ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', magie_innee_id: LUMIERE, mode_classe: 'bi', xp: xpDuNiveau(20), posture_id: POSTURE('offensif'),
    classes: [{ rang: 1, classe_id: classe.id, specialite_id: null }], armes: [{ rang: 1, arme_id: premiere('epees').id }],
  };
  const nom = (d) => `${d.nom} (${classe.nom})`;
  const [arme, avant] = [r, neutre].map((x) => M.degatsDArme(x, f, 1));
  assert.deepEqual([arme.total - avant.total, arme.bonus.filter((x) => x.nom === nom(a))], [4, [{ nom: nom(a), valeur: 4 }]]);
  assert.deepEqual(M.bonusDeSortsDuPersonnage(r, f).filter((x) => x.nom === nom(a)).map(({ cible, valeur, vises }) => ({ cible, valeur, vises })), [{ cible: 'degats', valeur: 4, vises: { tous: true } }]);
  const [lue, sansEux] = [r, neutre].map((x) => competences(f, x).arc);
  assert.deepEqual(lue.critique.origines.filter((o) => o.origine === 'don'), [{ origine: 'don', nom: b.nom, valeur: 3 }]);
  assert.deepEqual([sansEux.posture, lue.posture, lue.postureDons], [-10, -4, [{ nom: nom(c), valeur: 6 }]]);
  if (actif) {
    for (const phrase of Object.values(PHRASES)) {
      const d = donsDesClasses(reglesOuIlsEcrivent({ [actif.id]: phrase })).find((x) => x.id === actif.id);
      assert.deepEqual([d.degats, d.sorts, d.critique, d.malus_diminue], [undefined, undefined, undefined, undefined], phrase);
    }
  }
});

test('R505 : le classeur — les dégâts écrits portent le +5 et départagent toujours deux armes du même nom ; relu, l’entrée compte encore ; le score reste celui de la fiche, hors posture', async () => {
  // « Crochet grappin » existe dans deux familles, au même effet : seuls les dés de maîtrise, donc les dégâts écrits, les distinguent
  const crochets = regles.armes.filter((a) => a.nom === 'Crochet grappin');
  const dHache = crochets.find((a) => a.famille_id === 'hache');
  assert.equal(crochets.length, 2);
  const f = mageBleu(SOLAIRE, {
    armes: [{ rang: 1, arme_id: dHache.id, materiau_id: regles.materiau_arme_defaut }],
    accessoires: [{ emplacement: 'bague-1', accessoire_effet_id: regles.accessoires.find((a) => a.effets.some((e) => e.cible === 'maitrise_arme')).id, valeur: null, maudit: 0, competence_id: null, arme_famille_id: 'hache' }],
  });
  const { texte } = M.degatsDArme(regles, f, 1);
  const ecrit = cellulesDeLaFiche(regles, f);
  assert.ok(Object.values(ecrit.cellules).includes(texte), texte);
  const modele = await modeleXlsx();
  const octets = await ecrireXlsx(modele, { ...ecrit, descriptionImage: 'logo', titre: f.nom });
  const relu = ficheDuClasseur(regles, (await lireClasseur(octets, { nom: 'essai.xlsx' })).feuille('Personnage'), { nomFichier: 'essai.xlsx' });
  assert.deepEqual(relu.nonRepris, []);
  assert.deepEqual([relu.fiche.armes[0].arme_id, relu.fiche.dons_obtenus], [dHache.id, f.dons_obtenus]);
  assert.equal(M.degatsDArme(regles, relu.fiche, 1).texte, texte);
  // Téméraire : les cases du classeur sont celles de la fiche sans posture (R100), le don n'y change rien
  const scores = (g) => JSON.stringify(cellulesDeLaFiche(regles, g, { date: '26/12/2026' }).cellules);
  const [offensif, sans] = [mageBleu(TEMERAIRE, { posture_id: POSTURE('offensif') }), mageBleu(TEMERAIRE)];
  assert.deepEqual(M.competencesDe(regles, offensif).map((c) => c.score), M.competencesDe(regles, sans).map((c) => c.score));
  assert.equal(scores({ ...offensif, posture_id: null }), scores(sans));
});

// ------------------------------------------------------------------ la base du jour : rien d'autre

test('R505, R506, base du jour : une entrée n’est lue que par ces phrases, et seulement Passif ; celle qui n’en écrit aucune et n’a pas de bonus chiffré (R502) ne change rien à la fiche', () => {
  const unArmement = [...armes].slice(0, 4).map((a) => a.id).filter((id) => duJour.armes.some((a) => a.id === id));
  const sorts = duJour.sorts.map((s) => [s, auNm(s)]);
  const photo = (f) => {
    const contexte = M.contexteDesSorts(duJour, f);
    return {
      attributs: M.attributsDe(duJour, f), defense: M.defenseDe(duJour, f), resistances: M.resistancesDe(duJour, f), competences: M.competencesDe(duJour, f), posture: M.postureDuMoment(duJour, f),
      armes: unArmement.map((id) => M.degatsDArmeDuMoment(duJour, { ...f, armes: [{ rang: 1, arme_id: id }] }, 1)), sorts: sorts.map(([s, ecrit]) => M.sortDuMoment(duJour, f, s, ecrit, contexte)),
    };
  };
  const source = duJour.classes.find((c) => c.id === BLEU)?.dons.find((d) => d.magie_visee === 'innee' && d.niveau === 1);
  let muettes = 0;
  for (const e of entreesDe(duJour)) {
    const passif = e.type === 'passif';
    const [tous, critique, malus] = [D.tousLesDegatsEcrits(e.effet), critiqueDuDon(e.effet), malusDePostureDiminue(e.effet)].map((x) => (passif ? x : null));
    const armure = passif ? cransDArmureEcrits(e.effet) : null;
    // les crans et la Foudre qu'ils coûtent : épinglés par fiche-echelle-des-armures.test.mjs
    const { armure_crans, resistances, ...lus } = lusDans(e);
    assert.deepEqual(armure_crans, armure?.crans, e.id);
    assert.equal(!!resistances, !!armure?.faiblesse, e.id);
    assert.deepEqual(lus, {
      ...(tous === null ? {} : { degats: { valeur: tous, portee: { toutes: true } }, sorts: [{ cible: 'degats', valeur: tous, vises: { tous: true } }] }),
      ...(critique ? { critique } : {}), ...(malus ? { malus_diminue: malus } : {}),
    }, e.id);
    if (tous !== null || critique || malus || armure || e.bonus || !source) continue;
    muettes += 1;
    for (const posture_id of [null, POSTURE('offensif')]) {
      const [avec, sans] = [true, false].map((obtenue) => photo({ ...mageBleu(e.id, { r: duJour, obtenue, posture_id }), dons_obtenus: obtenue ? [{ source: source.id, entree_id: e.id }] : [] }));
      assert.deepEqual(avec, sans, `${e.id} ${posture_id}`);
    }
  }
  assert.ok(!source || muettes > 0, `${muettes} entrées sans effet compté`);
  // un don de classe ou de race n'est compté que par ce que son texte écrit en entier, et un don de classe s'il est passif
  for (const d of donsDesClasses(duJour)) {
    if (d.malus_diminue || d.critique) assert.equal(d.type, 'passif', d.id);
    assert.deepEqual((d.sorts ?? []).filter((b) => b.cible === 'degats' && b.vises?.tous && !b.raison && D.tousLesDegatsEcrits(d.effet) !== null).length, d.type === 'passif' && D.tousLesDegatsEcrits(d.effet) !== null ? 1 : 0, d.id);
  }
});
