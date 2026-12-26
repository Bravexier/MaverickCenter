// Décision R500 (2026-12-26) : un sort dont aucun type n'est « Attaque » (sort_type) garde ses dégâts écrits, à son NM ; aucun bonus de dégâts ne s'y
// ajoute (« Non car ce n'est pas une attaque »). Les sorts d'attaque, les soins et ce qui règle les dés ou divise ne changent pas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { NM_MAX, valeurAuNm } from '../src/lib/sort-maitrise.mjs';
import { reglesDImport } from './aide-base-d-import.mjs';

const regles = reglesDImport();
const xpDuNiveau = (n) => regles.niveaux.find((l) => l.niveau === n).xp_min;
const PI = 'magies/potentiel-illimite';
const AUTRE_MAGIE = (id) => regles.magies.find((m) => m.id !== id && m.id !== PI).id;
const SYMBIOSE = 'guide/postures#posture:symbiose';
const FOCUS = 'guide/postures#posture:focus';
const OFFENSIF = 'guide/postures#posture:offensif';
const DEFENSIF = 'guide/postures#posture:defensif';
const auNm = (s, nm = 0) => Object.fromEntries(['cout', 'portee', 'dsb', 'effets'].map((c) => [c, valeurAuNm(s[c], s.bonus ?? [], c, nm) ?? '']));
const lu = (s, nm) => M.lireDegatsDeSort(auNm(s, nm).dsb);
const NMS = Array.from({ length: NM_MAX + 1 }, (_, i) => i);
const HORS_ATTAQUE = regles.sorts.filter((s) => !s.attaque && NMS.some((nm) => lu(s, nm)?.nature === 'degats'));
/** Le même sort, en attaque seule ou avec un second type : le même D/S, les bonus en plus. */
const enAttaque = (s, ...types) => ({ ...s, attaque: true, types: ['attaque', ...types] });

// chaque source d'un bonus de dégâts : bâton « Dégâts sort », armure élémentaire, accessoire « Dégâts magie »
const BATON = regles.ceinture.batons.find((b) => b.effets?.some((e) => e.cle === 'degats') && !b.effets.some((e) => e.cle === 'cran'));
const MAGIE_DITE = (a) => a.effets?.some((e) => e.cible === 'degats_magie');
const ACCESSOIRE = regles.accessoires.find(MAGIE_DITE);
const ELEMENTAIRE = (magie) => regles.armures_elementaires.find((e) => e.sorts?.some((b) => b.cible === 'degats' && b.vises?.magies?.includes(magie)));

function ficheChargee(sort, { race = null, bi = false, cent = false, posture = null, hyper = true } = {}) {
  return {
    ...ficheVide('Essai'), race_id: race, magie_innee_id: sort.magie_id, magie_acquise_id: bi ? AUTRE_MAGIE(sort.magie_id) : null, xp: xpDuNiveau(10),
    symbiose_magie_id: sort.magie_id, posture_id: posture, mode_hyper: hyper ? 1 : 0, mode_hyper_100: cent ? 1 : 0,
    ceinture: [{ rang: 1, nom: BATON.nom, quantite: 1, ressource_id: null }],
    accessoires: [{ emplacement: 'chef', accessoire_effet_id: ACCESSOIRE.id, valeur: null, maudit: 0 }],
    armure_id: regles.armures[0].id, armure_elementaire_id: ELEMENTAIRE(sort.magie_id)?.id ?? null,
  };
}
// des bonus « de don » écrits de toute sorte (compté, d'une autre posture, d'une situation) : sans valeur du site
const DONS = [
  { nom: 'Don essai', cible: 'degats', valeur: 2, vises: { tous: true } },
  { nom: 'Don essai d’une autre posture', cible: 'degats', valeur: 3, vises: { tous: true }, posture: 'Aucune posture' },
  { nom: 'Don essai de situation', cible: 'degats', valeur: 4, vises: { tous: true }, raison: 'situation' },
];
function moment(f, sort, nm, { dons = DONS } = {}) {
  const contexte = M.contexteDesSorts(regles, f);
  contexte.ecrits = [...contexte.ecrits, ...dons];
  return M.sortDuMoment(regles, f, sort, auNm(sort, nm), contexte);
}
/** La valeur écrite, au cran de Focus et au maximum d'Offensif près (R100) : rien d'autre. */
function attendu(f, sort, nm) {
  const v = lu(sort, nm);
  const posture = M.postureDuMoment(regles, f);
  if (v.nombre) v.faces = M.deMonte(v.faces, posture?.crans ?? 0);
  if (posture?.degatsMaximum) { v.fixe += v.nombre * (v.faces ?? 0); v.nombre = 0; }
  return M.ecrireDegatsDeSort(v);
}
const CAS = [null, 'races/humain', 'races/felfe'].flatMap((race) => [
  { race, posture: SYMBIOSE }, { race, posture: SYMBIOSE, bi: true }, { race, cent: true }, { race, cent: true, bi: true },
  { race, posture: FOCUS }, { race, posture: OFFENSIF }, { race, posture: null, hyper: false },
]);

test('R500 : un sort qui n’est pas une attaque garde ses dégâts écrits, à chaque NM, quel que soit le bonus', () => {
  assert.ok(HORS_ATTAQUE.length, 'des sorts hors attaque à dégâts dans la base');
  assert.ok(BATON && ACCESSOIRE, 'un bâton « Dégâts sort » et un accessoire « Dégâts magie »');
  for (const sort of HORS_ATTAQUE) {
    for (const cas of CAS) {
      for (const nm of NMS.filter((n) => lu(sort, n)?.nature === 'degats')) {
        const f = ficheChargee(sort, cas);
        const m = moment(f, sort, nm);
        const quoi = `${sort.id} NM ${nm} ${JSON.stringify(cas)} : ${JSON.stringify(m.dsb)}`;
        assert.ok(m.dsb.lu, quoi);
        assert.deepEqual(m.dsb.detail.filter((d) => !d.crans && !d.maximum), [], quoi);
        assert.equal(m.dsb.texte, attendu(f, sort, nm), quoi);
      }
    }
  }
});

test('R500 : les bonus écartés sont dits non comptés, « pas une attaque » seule raison, dés de race compris', () => {
  const sort = HORS_ATTAQUE.find((s) => lu(s, 0)?.nombre) ?? HORS_ATTAQUE[0];
  for (const cas of [{ race: 'races/humain', cent: true }, { race: 'races/felfe', posture: SYMBIOSE }]) {
    const f = ficheChargee(sort, cas);
    // ce que le même D/S reçoit sur un sort d'attaque : autant de bonus écartés ici (les dons de situation ou d'autre posture en plus)
    const attaque = moment(f, enAttaque(sort), 0);
    const recus = [...attaque.dsb.detail.filter((d) => !d.crans && !d.maximum), ...attaque.nonComptes.filter((x) => x.cible === 'dsb')];
    const ecartes = moment(f, sort, 0).nonComptes.filter((x) => x.cible === 'dsb');
    assert.deepEqual(ecartes.map((x) => x.raison), ecartes.map(() => 'pas_attaque'), JSON.stringify(ecartes));
    assert.equal(ecartes.length, recus.length, JSON.stringify({ ecartes, recus }));
    for (const { nom } of DONS) assert.ok(ecartes.some((x) => x.nom === nom), nom);
    assert.ok(ecartes.some((x) => x.nom.endsWith('(accessoire)')), 'accessoire « Dégâts magie »');
    assert.ok(ecartes.some((x) => x.nom === BATON.nom), 'bâton');
    if (lu(sort, 0).nombre) assert.ok(ecartes.some((x) => x.des), 'dé de race');
  }
});

test('R500 : le sort préparé en Mode Hyper, hors attaque, ne reçoit rien non plus', () => {
  const sort = HORS_ATTAQUE.find((s) => lu(s, 0)?.nombre) ?? HORS_ATTAQUE[0];
  const f = ficheChargee(sort, { race: 'races/humain', cent: true });
  // préparé au 100 %, lancé après la fin du Mode Hyper (le contexte du sort préparé, R115, R179, sans la classe qui donne la préparation)
  const contexte = M.contexteDesSorts(regles, { ...f, mode_hyper: 0, mode_hyper_100: 0 });
  contexte.prepare = { sort_id: sort.id, posture: null, modeHyper: M.modeHyperDuSortPrepare(regles, f, { sort, hyper: true, cent: true }) };
  contexte.ecrits = [...contexte.ecrits, ...DONS];
  const m = M.sortDuMoment(regles, f, sort, auNm(sort, 0), contexte);
  assert.deepEqual([m.prepare, m.prepareModeHyper], [true, 'Mode Hyper 100 %']);
  assert.deepEqual(m.dsb.detail, []);
  assert.equal(m.dsb.texte, M.ecrireDegatsDeSort(lu(sort, 0)));
});

test('R500 : le même D/S sur un sort d’attaque, seul ou avec un autre type, garde ses bonus', () => {
  for (const sort of HORS_ATTAQUE) {
    for (const autre of [[], ['entrave']]) {
      const s = enAttaque(sort, ...autre);
      const nm = NMS.find((n) => lu(s, n)?.nature === 'degats');
      const m = moment(ficheChargee(s, { race: 'races/humain', cent: true }), s, nm);
      const noms = m.dsb.detail.map((d) => d.nom);
      for (const nom of ['Don essai', 'Mode Hyper', 'Mode Hyper 100 %', BATON.nom]) assert.ok(noms.includes(nom), `${sort.id} : ${nom} dans ${noms}`);
      assert.ok(noms.some((n) => n.endsWith('(accessoire)')) && noms.some((n) => n.includes('Symbiose')), noms.join(' | '));
      assert.ok(!m.nonComptes.some((x) => x.raison === 'pas_attaque'));
    }
  }
});

test('R500 : les soins gardent leurs bonus ; les dégâts hors attaque restent divisés en Défensif', () => {
  const soin = regles.sorts.find((s) => !s.attaque && lu(s, 0)?.nature === 'soin' && lu(s, 0).nombre);
  const m = moment(ficheChargee(soin, { cent: true }), soin, 0, { dons: [{ nom: 'Don essai de soin', cible: 'soin', valeur: 2, vises: { tous: true } }] });
  const noms = m.dsb.detail.map((d) => d.nom);
  for (const nom of ['Don essai de soin', 'Mode Hyper']) assert.ok(noms.includes(nom), `${soin.id} : ${nom} dans ${noms}`);
  assert.ok(!m.nonComptes.some((x) => x.raison === 'pas_attaque'));
  for (const sort of HORS_ATTAQUE.filter((s) => lu(s, 0)?.nature === 'degats')) {
    const d = moment(ficheChargee(sort, { posture: DEFENSIF, hyper: false }), sort, 0);
    assert.equal(d.dsb.diviseur, M.postureDuMoment(regles, ficheChargee(sort, { posture: DEFENSIF, hyper: false })).diviseur);
    assert.ok(d.dsb.diviseur > 1);
  }
});

test('R500 : la page dit pourquoi, et un dé écarté se lit en dés', () => {
  const page = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
  assert.match(/const RAISONS_DES_SORTS = \{([\s\S]*?)\n\};/.exec(page)[1], /pas_attaque: '/);
  assert.match(/function calculsDuSort\([\s\S]*?\n\}\n/.exec(page)[0], /x\.des \? `\+\$\{x\.valeur\}d`/);
});
