// Des dons dont la fiche ne lisait pas une phrase, ou la lisait de travers (décision R505 ; demande du propriétaire : « refaire un tour sur tous les dons pour
// voir tout ce qui n'est pas pris en compte ») : les sorts et les armes. (1) « Les dégâts de X, Y et Z augmentent de +N » (« Tissière » et les onze dons de son
// écriture, R167) compte aussi sur les sorts d'attaque de ces magies (R102, R500), jamais sur un soin ni sur un sort « Fer » (R164), et une seule fois sur une arme
// élémentaire ; (3) « À l'aise » du Mage Vert se lit dans ses deux écritures, celle de R134 et celle de R346 (6) ; (4) « Artilleur » du Grenadier : « les bombes
// passent sur le D12 » ; (5) « Matérialiste » de la Martiale : l'arme portée reste utilisable en Symbiose (exception à R112), aux dégâts de la magie de la
// Symbiose, sans le bonus de la posture (R168). Les lecteurs lisent une phrase, jamais un nom de don : les phrases et les valeurs s'épinglent sur l'état
// d'import (test/aide-base-d-import.mjs) ; la base du jour ne porte que des invariants. Les armes élémentaires sont celles du test (test/aide-armes-elementaires.mjs).
//   node --test test/fiche-dons-sorts-et-armes.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as D from '../src/lib/degats-texte.mjs';
import { RAISONS } from '../src/lib/degats-texte.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { modeleXlsx } from '../src/lib/fiche-modele.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { MAITRISES } from '../src/lib/fiche-tableur-cases.mjs';
import { cellulesDeLaFiche } from '../src/lib/fiche-tableur-export.mjs';
import { ficheDuClasseur } from '../src/lib/fiche-tableur-import.mjs';
import { bonusDeSortsEcrits } from '../src/lib/sort-bonus-texte.mjs';
import { valeurAuNm } from '../src/lib/sort-maitrise.mjs';
import { ecrireXlsx } from '../src/lib/tableur-ecriture.mjs';
import { lireClasseur } from '../src/lib/tableur-lecture.mjs';
import { poserUneArmeElementaire, reglesAvecArmesElementaires } from './aide-armes-elementaires.mjs';
import { reglesDImport } from './aide-base-d-import.mjs';

const ARCANE = 'magies/magie-de-larcane';
const FEU = 'magies/magie-du-feu';
const OMBRE = 'magies/magie-de-lombre';
const ESPACE = 'magies/magie-de-lespace-temps';
const PI = 'magies/potentiel-illimite';
const SYMBIOSE = 'guide/postures#posture:symbiose';

// les règles de l'import, et les mêmes avec des armes élémentaires d'essai (une épée par magie, une bombe de Feu), tel que la page les reçoit
const importees = reglesDImport();
const base = (famille) => importees.armes.find((a) => a.famille_id === famille);
const { regles, posees } = reglesAvecArmesElementaires('dons-sorts-et-armes', (db) => ({
  ...Object.fromEntries([ARCANE, FEU, OMBRE].map((m) => [m, poserUneArmeElementaire(db, { arme_id: base('epees').id, magie_id: m, types: ['taille'], capacite: ['Essai', 'action', 'Texte d’essai'] })])),
  bombe: poserUneArmeElementaire(db, { arme_id: base('bombes').id, magie_id: FEU, bonus_degats: 6 }),
}));
const xpDuNiveau = (n) => regles.niveaux.find((l) => l.niveau === n).xp_min;
const donsDesClasses = (r) => r.classes.flatMap((c) => c.dons.map((d) => ({ ...d, classe: c })));
const donDe = (id, r = regles) => {
  const d = donsDesClasses(r).find((x) => x.id === `capacites/${id}`);
  assert.ok(d, id);
  return d;
};
const nomDe = (d) => `${d.nom} (${d.classe.nom})`;
/** Les dons de classe de la base du jour : jamais une valeur ni une phrase épinglée, seulement ce que la lecture garantit de n'importe quel texte. */
const donsDuJour = donsDesClasses(chargerReglesDeFiche(ouvrirBase({ sansExemples: false })));
/** Un personnage de la classe et de la spécialité du don `id`, au niveau de classe `niveau` (mode bi : celui du niveau global, R2), le don choisi s'il se choisit. */
const avecLeDon = (id, { niveau = null, ...reste } = {}) => {
  const d = donDe(id);
  return {
    ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', magie_innee_id: FEU, mode_classe: 'bi', xp: xpDuNiveau(niveau ?? d.niveau),
    classes: [{ rang: 1, classe_id: d.classe.id, specialite_id: d.specialite_id ?? null }], capacites: d.nature === 'choix' ? [{ capacite_id: d.id }] : [], ...reste,
  };
};
/** Les règles où le don `id` est changé par `x` (un autre texte lu, ou une lecture en moins : ce que la fiche faisait sans elle). */
const reglesOu = (id, x) => ({ ...regles, classes: regles.classes.map((c) => ({ ...c, dons: c.dons.map((d) => (d.id === `capacites/${id}` ? { ...d, ...x } : d)) })) });
const auNm = (s, nm = 0) => Object.fromEntries(['cout', 'portee', 'dsb', 'effets'].map((c) => [c, valeurAuNm(s[c], s.bonus ?? [], c, nm) ?? '']));
const armeDuCatalogue = (famille, x = {}) => ({ rang: 1, arme_id: base(famille).id, ...x });
const script = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');

// ------------------------------------------------------------------ (1) « Les dégâts de X, Y et Z augmentent de +N »

test('R505 (1) : « Les dégâts de X, Y et Z augmentent de +N » — une seule lecture, pour l’arme élémentaire (R167) et pour les dégâts des sorts de ces magies (R102)', () => {
  const lus = donsDesClasses(regles).filter((d) => D.degatsDeMagieEcrits(d.effet));
  assert.equal(lus.length, 12, 'les douze dons de R167, dans l’état d’import');
  for (const d of lus) {
    const { valeur, magies } = D.degatsDeMagieEcrits(d.effet);
    assert.equal(valeur, 10, d.id);
    assert.deepEqual(d.sorts, [{ cible: 'degats', valeur, vises: { magies } }], `${d.id} : les sorts`);
    assert.deepEqual(d.degats, { valeur, portee: { types: magies } }, `${d.id} : l’arme élémentaire`);
  }
  // la même lecture sur la base du jour, sans valeur figée : ce que le don dit d'une arme, il le dit des sorts des mêmes magies
  for (const d of donsDuJour.filter((x) => x.type === 'passif')) {
    const ecrit = D.degatsDeMagieEcrits(d.effet);
    if (!ecrit) continue;
    assert.ok(d.sorts.some((b) => b.cible === 'degats' && b.valeur === ecrit.valeur && b.vises.magies?.join() === ecrit.magies.join() && !b.raison), d.id);
  }
});

test('R505 (1) : chaque sort d’attaque des magies nommées gagne +10, sous le nom du don ; sans « Attaque », le +10 est dit non compté (R500) ; un soin, un sort « Fer », une autre magie : rien', () => {
  const vus = { compte: 0, horsAttaque: 0, soin: 0, fer: 0, autre: 0 };
  for (const d of donsDesClasses(regles).filter((x) => D.degatsDeMagieEcrits(x.effet))) {
    const id = d.id.slice('capacites/'.length);
    const { magies } = D.degatsDeMagieEcrits(d.effet);
    const f = avecLeDon(id);
    assert.ok(M.donsAcquis(regles, f).some((c) => c.dons.some((x) => x.id === d.id)), `${d.id} acquis`);
    const sans = reglesOu(id, { sorts: undefined });
    const [avecLui, sansLui] = [M.contexteDesSorts(regles, f), M.contexteDesSorts(sans, f)];
    for (const s of regles.sorts) {
      const ecrit = auNm(s);
      const [a, b] = [M.sortDuMoment(regles, f, s, ecrit, avecLui), M.sortDuMoment(sans, f, s, ecrit, sansLui)];
      const lu = M.lireDegatsDeSort(ecrit.dsb);
      const quoi = `${d.id} : ${s.id} (${ecrit.dsb})`;
      if (!magies.includes(s.magie_id)) {
        assert.deepEqual(a, b, `${quoi}, une autre magie`);
        vus.autre += 1;
      } else if (lu?.nature === 'degats' && !s.attaque) {
        assert.deepEqual([a.dsb, a.effets], [b.dsb, b.effets], `${quoi} : ses dégâts écrits`);
        const sien = (x) => x.nom === nomDe(d);
        assert.deepEqual(a.nonComptes.filter(sien), [{ nom: nomDe(d), valeur: 10, raison: 'pas_attaque', cible: 'dsb' }], `${quoi} : dit non compté`);
        assert.deepEqual(a.nonComptes.filter((x) => !sien(x)), b.nonComptes, quoi);
        vus.horsAttaque += 1;
      } else if (lu?.nature === 'degats') {
        assert.deepEqual(a.dsb.detail.filter((x) => x.nom === nomDe(d)), [{ ...a.dsb.detail.find((x) => x.nom === nomDe(d)), valeur: 10 }], `${quoi} : une ligne, une fois`);
        assert.equal(M.lireDegatsDeSort(a.dsb.texte).fixe, M.lireDegatsDeSort(b.dsb.texte).fixe + 10, quoi);
        assert.deepEqual(a.nonComptes, b.nonComptes, quoi);
        vus.compte += 1;
      } else {
        assert.deepEqual([a.dsb, a.effets], [b.dsb, b.effets], `${quoi} : ni soin, ni amplification, ni valeur illisible`);
        if (lu?.nature === 'soin' || s.fer) assert.deepEqual(a.nonComptes, b.nonComptes, `${quoi} : rien à mentionner`);
        if (lu?.nature === 'soin') vus.soin += 1;
        if (s.fer) vus.fer += 1;
      }
    }
  }
  assert.ok(vus.compte > 100 && vus.horsAttaque > 0 && vus.soin > 0 && vus.fer >= 36 && vus.autre > 1000, JSON.stringify(vus));
});

test('R505 (1) : la magie du sort suffit — un sort d’attaque d’une magie nommée qui écrit des dégâts sonores ou d’acide gagne aussi le +10 (« Oui, c’est un sort de Vent »)', () => {
  const comptes = new Set();
  for (const d of donsDesClasses(regles).filter((x) => D.degatsDeMagieEcrits(x.effet))) {
    const { magies } = D.degatsDeMagieEcrits(d.effet);
    const f = avecLeDon(d.id.slice('capacites/'.length));
    for (const s of regles.sorts.filter((x) => x.attaque && magies.includes(x.magie_id) && /d[ée]g[âa]ts[^.]*(?:sonores|d['’]acide)/i.test(auNm(x).dsb))) {
      assert.ok(M.sortDuMoment(regles, f, s, auNm(s)).dsb.detail.some((x) => x.nom === nomDe(d) && x.valeur === 10), `${d.id} : ${s.id} (${auNm(s).dsb})`);
      comptes.add(s.id);
    }
  }
  assert.ok(comptes.size >= 8, [...comptes].join());
});

test('R505 (1) : « Tissière » (Anansi) — « Boule de chakra » passe de « 2d6 » à « 2d6 + 10 dégâts » au niveau 20 de la classe ; l’épée élémentaire d’Ombre garde son +10, compté une fois', () => {
  const boule = regles.sorts.find((s) => s.id === `${ARCANE}#sort:boule-de-chakra`);
  const f = avecLeDon('anansi-tissiere', { magie_innee_id: ARCANE, magie_acquise_id: OMBRE });
  assert.equal(auNm(boule).dsb, '2d6 dégâts');
  const m = M.sortDuMoment(regles, f, boule, auNm(boule));
  assert.equal(m.dsb.texte, '2d6 + 10 dégâts');
  assert.deepEqual(m.dsb.detail.map((x) => [x.nom, x.valeur]), [['Tissière (Anansi)', 10]]);
  assert.equal(M.sortDuMoment(regles, { ...f, xp: xpDuNiveau(19) }, boule, auNm(boule)).dsb.texte, '2d6 dégâts', 'pas avant son niveau');
  assert.equal(M.sortDuMoment(regles, { ...f, capacites: [] }, boule, auNm(boule)).dsb.texte, '2d6 dégâts', 'un don à choix compte une fois choisi');
  // l'arme élémentaire : la lecture de R167, inchangée ; le sort « Fer » qui l'enchante ne reçoit rien (R164), rien ne compte deux fois sur une attaque
  const arme = M.degatsDArme(regles, { ...f, armes: [{ rang: 1, arme_elementaire_id: posees[OMBRE].id }] }, 1);
  assert.deepEqual(arme.bonus.filter((b) => b.nom === 'Tissière (Anansi)'), [{ nom: 'Tissière (Anansi)', valeur: 10 }]);
  const fer = regles.sorts.find((s) => s.magie_id === OMBRE && s.fer);
  const enchante = M.sortDuMoment(regles, f, fer, auNm(fer));
  assert.deepEqual([enchante.dsb.texte, enchante.dsb.detail, enchante.nonComptes], [auNm(fer).dsb, [], []]);
  // « Temps » écrit seul est l'Espace/Temps (R167) : « Obscure » de l'Olwman, sur un sort de cette magie
  const obscure = avecLeDon('olwman-obscure');
  const temps = regles.sorts.find((s) => s.magie_id === ESPACE && M.lireDegatsDeSort(auNm(s).dsb)?.nature === 'degats');
  assert.ok(M.sortDuMoment(regles, obscure, temps, auNm(temps)).dsb.detail.some((x) => x.nom === 'Obscure (Olwman)' && x.valeur === 10));
});

test('R505 (1) : une autre écriture n’est pas lue : « … quand ils sont faits dans l’eau » (Médusain, « Fil conducteur ») reste hors compte (R128), une arme ou un choix dans la liste aussi', () => {
  const fil = donDe('medusain-fil-conducteur');
  assert.match(fil.effet, /quand ils sont faits dans l['’]eau/);
  assert.equal(D.degatsDeMagieEcrits(fil.effet), null);
  assert.equal(fil.sorts, undefined);
  // la liste ne nomme que des magies : les dégâts d'une arme de Feu ne sont pas ceux des sorts de Feu ; un choix (« ou ») ne se compte pas
  for (const texte of ['Les dégâts de l’arme de Feu augmentent de +5.', 'Les dégâts d’épée et de Feu augmentent de +5.', 'Les dégâts de Feu ou d’Eau augmentent de +5.', 'Les dégâts de Feu augmentent de +5 en Rage.']) {
    assert.equal(D.degatsDeMagieEcrits(texte), null, texte);
  }
});

// ------------------------------------------------------------------ (3) « À l'aise » du Mage Vert

const AISE = Object.freeze({
  r134: 'Donne un NM supplémentaire au sort préparé. Ne peut pas dépasser 3 NM.', // la décision R134
  r346: 'Le sort influé obtient +1NM. (Maximum 3)', // la décision R346 (6), qui remplace le texte et confirme R134
});

test('R505 (3) : « Le sort influé obtient +1NM. (Maximum 3) » (R346 (6)) se lit comme l’écriture de R134 : +1 NM au sort préparé, au plus 3', () => {
  const lecture = [{ cible: 'nm', valeur: 1, vises: { tous: true, prepare: true }, max: 3 }];
  for (const [quand, texte] of Object.entries(AISE)) assert.deepEqual(bonusDeSortsEcrits(texte), lecture, quand);
  assert.deepEqual(bonusDeSortsEcrits('Le sort influé obtient +2 NM.'), [{ cible: 'nm', valeur: 2, vises: { tous: true, prepare: true } }], 'sans plafond écrit : celui des règles');
  // « influé » reste une situation partout ailleurs : aucune autre phrase n'y gagne une lecture
  assert.deepEqual(bonusDeSortsEcrits('Le sort influé aura toujours au minimum un Niveau de Maîtrise.'), []);
  assert.deepEqual(bonusDeSortsEcrits('Les sorts influés font +5 dégâts.').map((b) => b.raison), ['situation']);
  assert.deepEqual(bonusDeSortsEcrits('Le sort obtient +1NM.'), [], 'un sort qui n’est pas le sort influé');
  for (const texte of ['Le sort influé obtient +1NM. (Max 3)', 'Le sort influé obtient +1NM. (Maximum 3 NM)']) assert.deepEqual(bonusDeSortsEcrits(texte), lecture, texte);
  // autre chose autour (condition, posture, durée, limite) : une situation, jamais comptée (R128)
  for (const texte of [
    'Le sort influé obtient +1NM si la cible est à terre. (Maximum 3)', '(Posture Focus) Le sort influé obtient +1NM. (Maximum 3)',
    'Une fois par combat, le sort influé obtient +2NM pendant un tour. (Maximum 3)', 'Le sort influé obtient +1NM. (Maximum 3) Dure un tour.',
  ]) assert.deepEqual(bonusDeSortsEcrits(texte).filter((b) => b.cible === 'nm'), [], texte);
});

test('R505 (3) : « À l’aise » donne de nouveau son NM au sort préparé, dans l’une ou l’autre écriture, sans dépasser 3 ; hors du sort préparé, rien', () => {
  const boule = `${FEU}#sort:boule-de-feu`;
  const autre = regles.sorts.find((s) => s.magie_id === FEU && s.id !== boule && s.types.includes('attaque') && s.niveau <= 2).id;
  const f = avecLeDon('mage-vert-a-laise', { sorts: [boule, autre].map((sort_id, i) => ({ sort_id, rang: i + 1, niveau_maitrise: 0, prepare: 0, prepare_jet: null, prepare_posture_id: null })) });
  const nom = nomDe(donDe('mage-vert-a-laise'));
  for (const texte of Object.values(AISE)) {
    const r = reglesOu('mage-vert-a-laise', { effet: texte, sorts: bonusDeSortsEcrits(texte) });
    const avecNm = (nm) => ({ ...f, sorts: M.sortsApresPreparation(r, f, boule).map((x, i) => (i === 0 ? { ...x, niveau_maitrise: nm } : x)) });
    for (const [nm, total] of [[0, 1], [1, 2], [2, 3], [3, 3]]) {
      const g = avecNm(nm);
      const lu = M.nmDuMoment(r, g, g.sorts[0]);
      assert.deepEqual([lu.total, lu.detail], [total, total > nm ? [{ nom, valeur: 1 }] : []], `${texte} : ${nm} NM`);
      assert.deepEqual(M.lignesDuNm(lu), total > nm ? [`NM ${nm}, +1 ${nom}`] : [], `l’infobulle de la tuile : ${nm} NM`);
    }
    assert.equal(M.nmDuMoment(r, avecNm(0), avecNm(0).sorts[1]).total, 0, 'un autre sort');
    assert.equal(M.nmDuMoment(r, f, f.sorts[0]).total, 0, 'aucun sort préparé');
  }
  assert.match(script, /\.\.\.lignesDuNm\(nmLu\)/, 'la tuile de la page le dit');
});

test('R505 (3) : un NM donné par un don l’est au seul sort préparé (base du jour) ; aucun autre don qui parle du sort influé ne compte (état d’import)', () => {
  for (const d of donsDuJour) for (const b of d.sorts ?? []) if (b.cible === 'nm') assert.equal(b.vises.prepare, true, d.id);
  const influes = donsDesClasses(regles).filter((d) => /influ[ée]/i.test(d.effet ?? ''));
  assert.ok(influes.length > 2, 'Point Faible, Visée Laser, … Enchanté !');
  for (const d of influes) assert.deepEqual((d.sorts ?? []).filter((b) => !b.raison), [], `${d.id} : ${d.effet}`);
});

// ------------------------------------------------------------------ (4) « Artilleur » du Grenadier

test('R505 (4) : « les bombes passent sur le D12 » se lit { de, familles } ; ni sans famille nommée, ni dans une situation, ni un autre don', () => {
  const artilleur = donDe('grenadier-artilleur');
  assert.match(artilleur.effet, /les bombes passent sur le D12 mais n'infligent plus les dégâts de zone\./);
  assert.deepEqual(D.deDesArmesEcrit(artilleur.effet), { de: 'D12', familles: ['bombes'] });
  assert.deepEqual(artilleur.de_des_armes, { de: 'D12', familles: ['bombes'] });
  assert.equal(artilleur.degats, undefined, 'aucun bonus de dégâts : un dé');
  assert.deepEqual(D.deDesArmesEcrit('Les épées et les dagues passent sur le D10.'), { de: 'D10', familles: ['epees', 'dagues'] });
  for (const texte of ['Les armes passent sur le D12.', '(Rage) Les bombes passent sur le D12.', 'Les bombes passent sur le D12 si le lanceur est en rage.', 'Les bombes passent inaperçues.',
    'Les bombes peuvent être posées comme des pièges.', 'Les sorts passent sur le D12.', '', null]) assert.equal(D.deDesArmesEcrit(texte), null, String(texte));
  for (const texte of [
    'En Rage, les bombes passent sur le D12.', 'Pour la prochaine attaque, les bombes passent sur le D12.', 'Une fois par combat, les épées passent sur le D12.',
    'les bombes passent sur le D12 après un sprint.', 'Les dégâts des épées ne changent pas mais les bombes passent sur le D12', 'Une fois par combat, les bombes passent sur le D12.',
    '+2 points de maîtrise Bombes au premier tour, les bombes passent sur le D12.',
  ]) assert.equal(D.deDesArmesEcrit(texte), null, texte);
  assert.deepEqual(donsDesClasses(regles).filter((d) => d.de_des_armes).map((d) => d.id), [artilleur.id], 'à l’import, ce seul don');
  // la base du jour : un don passif porte ce que sa phrase dit, un autre n'en porte rien
  for (const d of donsDuJour) assert.deepEqual(d.de_des_armes ?? null, d.type === 'passif' ? D.deDesArmesEcrit(d.effet) : null, d.id);
});

test('R505 (4) : « Artilleur » — les bombes du Grenadier passent de D6 à D12 (pastille, tableau des maîtrises, Offensif) ; le don est nommé ; une autre arme garde son dé', () => {
  const nom = nomDe(donDe('grenadier-artilleur'));
  const f = avecLeDon('grenadier-artilleur', { armes: [armeDuCatalogue('bombes')] });
  const avant = { ...f, classes: [{ ...f.classes[0], specialite_id: null }] };
  assert.equal(regles.armes.find((a) => a.id === base('bombes').id).de, 'D6');
  const bombes = (g) => M.maitrisesParFamille(regles, g).find((m) => m.famille === 'bombes');
  const [d, sans] = [M.degatsDArme(regles, f, 1), M.degatsDArme(regles, avant, 1)];
  assert.deepEqual([sans.de, sans.deDuDon], ['D6', null], 'sans la spécialité');
  assert.deepEqual([d.de, d.deDuDon], ['D12', { nom, de: 'D12', avant: 'D6' }]);
  assert.equal(d.notation, M.notationDesDes('D12', d.nombre));
  assert.ok(d.texte.startsWith(`${d.nombre}D12`));
  assert.equal(d.total, sans.total, 'aucun bonus de plus');
  // le tableau des maîtrises dit le même dé que la pastille, et d'où il vient
  assert.deepEqual([bombes(avant).de, bombes(avant).don], ['D6', undefined]);
  assert.deepEqual([bombes(f).de, bombes(f).don, bombes(f).notation], ['D12', nom, d.notation]);
  assert.ok(M.ligneDeMaitrise(bombes(f)).detail.includes(`${nom} : D12`));
  assert.ok(!M.ligneDeMaitrise(bombes(avant)).detail.some((t) => t.includes('D12')));
  // la posture Offensive : chaque dé à 12 (« 6 D6+4 devient alors 40 », R100)
  assert.equal(M.degatsDArmeDuMoment(regles, { ...f, posture_id: 'guide/postures#posture:offensif' }, 1).texte, String(12 * d.nombre + d.total));
  // toutes les bombes, l'élémentaire comprise (R401 : une arme de la famille de son arme de base) ; aucune autre famille
  for (const a of regles.armes) {
    const lu = M.degatsDArme(regles, { ...f, armes: [{ rang: 1, arme_id: a.id }] }, 1);
    assert.deepEqual(lu.deDuDon, a.famille_id === 'bombes' ? { nom, de: 'D12', avant: a.de } : null, a.id);
    if (a.famille_id !== 'bombes') assert.equal(lu.de, M.degatsDArme(regles, { ...avant, armes: [{ rang: 1, arme_id: a.id }] }, 1).de, a.id);
  }
  assert.equal(M.degatsDArme(regles, { ...f, armes: [{ rang: 1, arme_elementaire_id: posees.bombe.id }] }, 1).de, 'D12');
  assert.equal(M.degatsDArme(regles, { ...f, xp: xpDuNiveau(9) }, 1).de, 'D6', 'pas avant le niveau 10 de la classe');
  // la perte des dégâts de zone reste dans le texte de l'arme et du don
  assert.match(M.armeDeLaLigne(regles, f.armes[0]).effet, /en zone de dégâts/);
  // la pastille de la page le dit (src/scripts/fiche.mjs, lu comme un texte)
  assert.match(script, /d\.deDuDon \? \[`\$\{d\.deDuDon\.nom\} : \$\{d\.deDuDon\.de\} au lieu du \$\{d\.deDuDon\.avant\}`\] : \[\]/);
});

test('R505 (4) : le classeur écrit les dégâts au D12 et le dit à la famille (« Bombes (d12) ») ; sans le don, le libellé du modèle reste ; la fiche se relit la même', async () => {
  const f = avecLeDon('grenadier-artilleur', { armes: [armeDuCatalogue('bombes', { materiau_id: regles.materiau_arme_defaut })] });
  const avant = { ...f, classes: [{ ...f.classes[0], specialite_id: null }] };
  const ligne = MAITRISES.find((m) => m.famille === 'bombes');
  const [ecrit, sans] = [cellulesDeLaFiche(regles, f), cellulesDeLaFiche(regles, avant)];
  const degats = M.degatsDArme(regles, f, 1).texte;
  assert.ok(Object.values(ecrit.cellules).includes(degats) && /D12/.test(degats));
  assert.equal(ecrit.cellules[ligne.libelle.adresse], 'Bombes (d12)');
  for (const m of MAITRISES) {
    assert.equal(sans.cellules[m.libelle.adresse], undefined, `${m.famille} : le libellé du modèle reste`);
    if (m !== ligne) assert.equal(ecrit.cellules[m.libelle.adresse], undefined, m.famille);
  }
  // les libellés du modèle vierge : le nom, puis le dé (lib/fiche-tableur-cases.mjs#MAITRISES)
  const modele = await modeleXlsx();
  const vierge = (await lireClasseur(modele, { nom: 'modele.xlsx' })).feuille('Personnage');
  for (const m of MAITRISES) assert.match(vierge.cellules.get(m.libelle.adresse).texte, new RegExp(`^${m.libelle.nom} \\(d\\d+(/d\\d+)*\\)$`), m.famille);
  // l'import ne relit pas le libellé ; l'arme et la spécialité reviennent, et avec elles les mêmes dégâts, sans rien de perdu
  const octets = await ecrireXlsx(modele, { ...ecrit, descriptionImage: 'logo', titre: f.nom });
  const relu = ficheDuClasseur(regles, (await lireClasseur(octets, { nom: 'essai.xlsx' })).feuille('Personnage'), { nomFichier: 'essai.xlsx' });
  assert.deepEqual(relu.nonRepris, []);
  assert.deepEqual([relu.fiche.armes[0].arme_id, relu.fiche.classes[0].specialite_id], [f.armes[0].arme_id, f.classes[0].specialite_id]);
  assert.equal(M.degatsDArme(regles, relu.fiche, 1).texte, degats);
});

// ------------------------------------------------------------------ (5) « Matérialiste » de la Martiale

const PHRASE_DE_MATERIALISTE = "(Posture Symbiose)\nPermet d'utiliser son arme dans cette posture et l'arme inflige les dégâts de la magie en symbiose.";

test('R505 (5) : « Permet d’utiliser son arme dans cette posture et l’arme inflige les dégâts de la magie en symbiose » se lit tel qu’écrit, et seulement ainsi', () => {
  const don = donDe('martiale-materialiste');
  assert.equal(don.effet, PHRASE_DE_MATERIALISTE);
  assert.equal(D.armeEnSymbioseEcrite(PHRASE_DE_MATERIALISTE), true);
  assert.equal(don.arme_en_symbiose, true);
  // les dons voisins de la Symbiose n'en rendent pas l'arme utilisable à eux seuls : « Meilleure attaque … » (R168), « Munition spéciale », « Sur le pouce »
  assert.deepEqual(donsDesClasses(regles).filter((d) => D.armeEnSymbioseEcrite(d.effet)).map((d) => d.id), [don.id], 'à l’import, ce seul don');
  for (const texte of ["Permet d'utiliser son arme.", '(Posture Symbiose) L’AM est doublée.', "(Posture Focus) Permet d'utiliser son arme dans cette posture et l'arme inflige les dégâts de la magie en symbiose.", '', null]) {
    assert.equal(D.armeEnSymbioseEcrite(texte), false, String(texte));
  }
  for (const d of donsDuJour) assert.equal(Boolean(d.arme_en_symbiose), d.type === 'passif' && D.armeEnSymbioseEcrite(d.effet), d.id);
});

test('R505 (5) : avec « Matérialiste », l’arme portée reste utilisable en Symbiose, aux dégâts de sa magie, nommée ; aucun bonus de la posture (R168)', () => {
  const nom = nomDe(donDe('martiale-materialiste'));
  const f = avecLeDon('martiale-materialiste', { posture_id: SYMBIOSE, armes: [armeDuCatalogue('epees')] });
  const sansDon = { ...f, capacites: [] };
  const base_ = M.degatsDArme(regles, f, 1);
  const feu = regles.magies.find((m) => m.id === FEU);
  assert.equal(M.degatsDArmeDuMoment(regles, sansDon, 1).inutilisable, 'Symbiose', 'sans le don : R112');
  assert.equal(M.degatsDArmeDuMoment(regles, sansDon, 1).enSymbiose, null);
  const d = M.degatsDArmeDuMoment(regles, f, 1);
  assert.equal(d.inutilisable, null);
  assert.deepEqual(d.enSymbiose, { nom, magie: { id: FEU, nom: feu.nom } });
  assert.deepEqual([d.texte, d.total, d.moment], [base_.texte, base_.total, []], 'R168 : pas le bonus de dégâts de la Symbiose');
  assert.ok(M.postureDuMoment(regles, f).symbiose.degats > 0, 'la posture en a pourtant un, pour les sorts');
  // hors de la posture, avant le niveau 10 : rien de plus qu'avant
  assert.deepEqual([M.degatsDArmeDuMoment(regles, { ...f, posture_id: null }, 1).enSymbiose, M.degatsDArmeDuMoment(regles, { ...f, posture_id: null }, 1).texte], [null, base_.texte]);
  assert.equal(M.degatsDArmeDuMoment(regles, { ...f, posture_id: 'guide/postures#posture:defensif' }, 1).enSymbiose, null);
  assert.equal(M.degatsDArmeDuMoment(regles, { ...f, xp: xpDuNiveau(9) }, 1).inutilisable, 'Symbiose');
  // deux magies, celle de la Symbiose à choisir : l'arme sert déjà, sa magie n'est pas nommée ; choisie, elle l'est
  const deux = { ...f, magie_acquise_id: OMBRE };
  assert.deepEqual([M.degatsDArmeDuMoment(regles, deux, 1).inutilisable, M.degatsDArmeDuMoment(regles, deux, 1).enSymbiose], [null, { nom, magie: null }]);
  assert.equal(M.degatsDArmeDuMoment(regles, { ...deux, symbiose_magie_id: OMBRE }, 1).enSymbiose.magie.id, OMBRE);
  // le Potentiel Illimité (R109) : une Symbiose sans magie, l'arme utilisable, aucune magie nommée, aucun bonus
  const pi = M.degatsDArmeDuMoment(regles, { ...f, magie_innee_id: PI }, 1);
  assert.deepEqual([pi.inutilisable, pi.enSymbiose, pi.moment], [null, { nom, magie: null, potentielIllimite: true }, []]);
  // au Mode Hyper 100 %, les postures se cumulent sans leurs inconvénients (R172) : l'arme sert sans le don, qui ne change rien
  const cent = { ...f, mode_hyper: 1, mode_hyper_100: 1 };
  assert.deepEqual(M.degatsDArmeDuMoment(regles, cent, 1), M.degatsDArmeDuMoment(regles, { ...cent, capacites: [] }, 1));
  assert.equal(M.degatsDArmeDuMoment(regles, cent, 1).inutilisable, null);
});

test('R505 (5) : l’arme élémentaire de la magie de la Symbiose garde ce qu’elle a (R167 : le bonus de la posture) ; une autre arme élémentaire sert grâce au don, sa capacité avec elle ; la ceinture reste grisée (R112)', () => {
  const nom = nomDe(donDe('martiale-materialiste'));
  const f = (magie, x = {}) => avecLeDon('martiale-materialiste', { posture_id: SYMBIOSE, armes: [{ rang: 1, arme_elementaire_id: posees[magie].id }], ...x });
  const duFeu = M.degatsDArmeDuMoment(regles, f(FEU), 1);
  const bonus = M.postureDuMoment(regles, f(FEU)).symbiose.degats;
  assert.deepEqual([duFeu.inutilisable, duFeu.enSymbiose, duFeu.moment.map((m) => m.valeur)], [null, null, [bonus]], 'R167, sans changement');
  const dOmbre = M.degatsDArmeDuMoment(regles, f(OMBRE), 1);
  assert.deepEqual([dOmbre.inutilisable, dOmbre.enSymbiose.nom, dOmbre.enSymbiose.magie.id, dOmbre.moment], [null, nom, FEU, []]);
  const capacite = (g) => M.actionsDeLaFiche(regles, g).find((a) => a.origine === 'arme');
  assert.equal(capacite(f(OMBRE)).grisee, null, 'l’arme sert, sa capacité aussi');
  assert.match(capacite(f(OMBRE, { capacites: [] })).grisee, /on ne peut que lancer des sorts/, 'sans le don : R112');
  // le don ne parle que de l'arme : les objets de la ceinture restent grisés
  const objet = { rang: 1, nom: 'Potion d’essai', quantite: 1, ressource_id: null };
  const emplacement = (g) => M.actionsDeLEmplacement(regles, { ...g, ceinture: [objet] }, 1);
  assert.match(emplacement(f(OMBRE)).refus, /on ne peut que lancer des sorts/);
  assert.deepEqual(emplacement(f(OMBRE)), emplacement(f(OMBRE, { capacites: [] })));
});

test('R513 : par « Matérialiste », un bonus « aux dégâts de X » de la magie de la Symbiose s’ajoute à l’arme, quelle qu’elle soit ; celui d’une autre magie reste non compté', () => {
  const jouet = donDe('satyre-jouet-denfer'); // Terre, Foudre, Feu
  const nomDuJouet = nomDe(jouet);
  const nonCompte = { nom: nomDuJouet, valeur: 10, raison: 'arme_en_symbiose' };
  const ajoute = { nom: nomDuJouet, valeur: 10 };
  const f = (x = {}) => {
    const g = avecLeDon('martiale-materialiste', { posture_id: SYMBIOSE, armes: [armeDuCatalogue('epees')], ...x });
    return { ...g, classes: [...g.classes, { rang: 2, classe_id: jouet.classe.id, specialite_id: jouet.specialite_id }], xp: xpDuNiveau(jouet.niveau), capacites: [...g.capacites, { capacite_id: jouet.id }] };
  };
  const sansJouet = (g) => ({ ...g, capacites: g.capacites.filter((c) => c.capacite_id !== jouet.id) });
  const lu = (g) => M.degatsDArmeDuMoment(regles, g, 1);
  const elementaire = (magie) => [{ rang: 1, arme_elementaire_id: posees[magie].id }];
  const cas = [
    ['une épée ordinaire, Symbiose du Feu', f(), true],
    ['l’épée élémentaire d’Ombre, Symbiose du Feu', f({ magie_innee_id: FEU, magie_acquise_id: OMBRE, symbiose_magie_id: FEU, armes: elementaire(OMBRE) }), true],
    ['l’épée élémentaire de Feu, Symbiose d’Ombre (la magie de l’arme ne compte pas)', f({ magie_acquise_id: OMBRE, symbiose_magie_id: OMBRE, armes: elementaire(FEU) }), false],
    ['l’épée élémentaire de Feu, la magie de la Symbiose à choisir', f({ magie_acquise_id: OMBRE, armes: elementaire(FEU) }), false],
    ['l’épée élémentaire de Feu, Potentiel Illimité', f({ magie_innee_id: PI, armes: elementaire(FEU) }), false],
  ];
  for (const [quoi, g, compte] of cas) {
    const [avec, sans] = [lu(g), lu(sansJouet(g))];
    assert.equal(avec.inutilisable, null, quoi);
    assert.ok(avec.enSymbiose, quoi);
    assert.deepEqual(avec.bonus, compte ? [...sans.bonus, ajoute] : sans.bonus, quoi);
    assert.equal(avec.total, sans.total + (compte ? 10 : 0), quoi);
    assert.deepEqual(avec.nonComptes, compte ? sans.nonComptes : [...sans.nonComptes, nonCompte], quoi);
  }
  // une magie que le don ne nomme pas, de l'arme comme de la Symbiose : rien à dire
  const ombre = f({ magie_innee_id: OMBRE });
  assert.deepEqual(lu(ombre).nonComptes, lu(sansJouet(ombre)).nonComptes);
  assert.equal(lu(ombre).total, lu(sansJouet(ombre)).total);
  // hors de la Symbiose, l'arme élémentaire de Feu le compte toujours (R167)
  const hors = f({ posture_id: null, armes: elementaire(FEU) });
  assert.deepEqual(lu(hors).bonus.filter((b) => b.nom === nomDuJouet), [ajoute]);
  assert.match(RAISONS.arme_en_symbiose, /inflige les dégâts de la magie/);
});

test('R505 (5), R109, R74 : l’infobulle de l’arme en Symbiose nomme la magie ; pour le Potentiel Illimité elle n’en prête aucune ; une arme cassée n’en dit rien', () => {
  const nom = nomDe(donDe('martiale-materialiste'));
  const f = avecLeDon('martiale-materialiste', { posture_id: SYMBIOSE, armes: [armeDuCatalogue('epees')] });
  const lu = (g) => M.degatsDArmeDuMoment(regles, g, 1);
  const feu = regles.magies.find((m) => m.id === FEU).nom;
  const ligne = M.ligneDeLArmeEnSymbiose(lu(f), false);
  assert.ok(ligne.startsWith(`${nom} : `) && ligne.endsWith(`(${feu})`), ligne);
  const aChoisir = M.ligneDeLArmeEnSymbiose(lu({ ...f, magie_acquise_id: OMBRE }), false);
  assert.ok(aChoisir.includes('magie de la Symbiose') && !aChoisir.includes('('.concat(feu)), aChoisir);
  const pi = M.ligneDeLArmeEnSymbiose(lu({ ...f, magie_innee_id: PI }), false);
  assert.ok(pi.startsWith(`${nom} : `) && !/magie/i.test(pi.slice(nom.length)), pi);
  assert.equal(M.ligneDeLArmeEnSymbiose(lu(f), true), null, 'cassée');
  assert.equal(M.ligneDeLArmeEnSymbiose(lu({ ...f, posture_id: null }), false), null, 'hors de la Symbiose');
});

test('R505 (5) : la page montre les dégâts de l’arme et dit pourquoi elle sert ; le classeur ne compte pas la posture (R100)', () => {
  // src/scripts/fiche.mjs, lu comme un texte : la phrase de l'infobulle (ligneDeLArmeEnSymbiose) et le contour de la posture
  assert.match(script, /ligneDeLArmeEnSymbiose\(d, Boolean\(dur\?\.cassee\)\)/);
  assert.match(script, /des\.toggleAttribute\('data-posture', Boolean\(d\.moment\.length \|\| d\.diviseur > 1 \|\| d\.enSymbiose\)\);/);
  const f = avecLeDon('martiale-materialiste', { posture_id: SYMBIOSE, armes: [armeDuCatalogue('epees')] });
  const [avec, sans] = [f, { ...f, posture_id: null }].map((g) => Object.values(cellulesDeLaFiche(regles, g).cellules).filter((v) => v === M.degatsDArme(regles, f, 1).texte).length);
  assert.deepEqual([avec, sans], [1, 1], 'les dégâts de l’arme, avec ou sans la posture');
});
