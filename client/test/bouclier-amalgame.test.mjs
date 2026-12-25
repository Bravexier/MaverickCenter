// Le bouclier amalgame (décision R481) : autant d'unités de matériau que la classe de la forme, d'un à trois matériaux différents. Son calcul est écrit deux
// fois, pour la page Boucliers (lib/armure-forge.mjs) et pour la fiche (lib/fiche-moteur.mjs), qui ne partagent aucun module : comparés ici, geste par
// geste et valeur par valeur, sur les formes et les matériaux de la base d'import. La règle elle-même se lit sur des matériaux écrits dans le test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bouclierDesMateriaux, composerBouclier, ecritureDesMateriaux, forgerBouclier, materiauxMajoritaires, materiauxPossibles,
} from '../src/lib/armure-forge.mjs';
import { entreesDesCalculs, valeursCalculees } from '../src/lib/armures-db.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { baseDImport, reglesDImport } from './aide-base-d-import.mjs';

const FER = { nom: 'Fer', ap: 2, am: 0, solidite: 3, prix_ro: 10, poids: { nom: 'Très lourd', force_min: 4 } };
const MYTHRIL = { nom: 'Mythril', ap: 4, am: 5, solidite: 4, prix_ro: 200, poids: { nom: 'Moyen', force_min: 2 } };
const BOIS = { nom: 'Bois', ap: 1, am: 1, solidite: 1, prix_ro: 1.5, poids: { nom: 'Lourd', force_min: 3 } };
const de = (quantite, materiau) => ({ ...materiau, quantite });

test('R481 : « Classe 5 avec 2 fer, 1 mythril et 2 bois » — AP, AM et prix de chaque unité, solidité moyenne à l’inférieur, le poids du plus lourd', () => {
  const materiaux = [de(2, FER), de(1, MYTHRIL), de(2, BOIS)];
  const b = bouclierDesMateriaux(materiaux, 12.5);
  assert.deepEqual([b.ap, b.am, b.prix], [2 * 2 + 4 + 2 * 1, 5 + 2 * 1, 2 * 10 + 200 + 2 * 1.5 + 12.5]);
  assert.deepEqual([b.moyenne, b.solidite], [(2 * 3 + 4 + 2 * 1) / 5, 2], '12 ÷ 5 = 2,4 → 2');
  assert.equal(b.poids.nom, 'Très lourd');
  assert.equal(ecritureDesMateriaux(materiaux), '2 Fer, 1 Mythril, 2 Bois');
  // d'un seul matériau, la moyenne est sa solidité
  assert.equal(bouclierDesMateriaux([de(5, FER)], 12.5).solidite, 3);
  // un prix inconnu : pas de prix, rien n'est deviné
  assert.equal(bouclierDesMateriaux([de(4, FER), de(1, { ...MYTHRIL, prix_ro: null })], 12.5).prix, null);
  assert.equal(bouclierDesMateriaux([], 12.5), null);
});

test('R481 : une amélioration prend le matériau majoritaire, au choix en cas d’égalité', () => {
  assert.deepEqual(materiauxMajoritaires([de(3, FER), de(1, MYTHRIL), de(1, BOIS)]).map((m) => m.nom), ['Fer']);
  assert.deepEqual(materiauxMajoritaires([de(1, FER), de(3, BOIS), de(1, MYTHRIL)]).map((m) => m.nom), ['Bois'], 'pas le premier : le plus nombreux');
  const egalite = [de(2, FER), de(1, MYTHRIL), de(2, BOIS)];
  assert.deepEqual(materiauxMajoritaires(egalite).map((m) => m.nom), ['Fer', 'Bois']);
  const ameliorations = [{ niveau: 1, cout_ro: 50, cout_materiaux: null, bonus_ap: 2, bonus_cran: 1 }, { niveau: 2, cout_ro: 100, cout_materiaux: 1, bonus_ap: 4, bonus_cran: null }];
  const bouclier = bouclierDesMateriaux(egalite, 12.5);
  for (const choisi of [FER, BOIS]) {
    const f = forgerBouclier(bouclier, choisi, ameliorations, 2);
    assert.deepEqual([f.cout.materiaux, f.cout.ro_total], [1, bouclier.prix + 150 + choisi.prix_ro], choisi.nom);
    assert.deepEqual([f.ap.total, f.solidite.total], [bouclier.ap + 4, bouclier.solidite + 1]);
  }
});

const db = baseDImport();
const regles = reglesDImport();
const MAXIMUM = regles.constantes['bouclier.materiaux_differents_max'];
const fiche = (x = {}) => ({ ...ficheVide('Essai'), race_id: 'races/humain', ...x });
const rangees = (composition) => composition.map((l, i) => ({ rang: i + 1, ...l }));

test('R481 : fait d’un seul matériau, un bouclier vaut celui de la liste (AP, AM, prix, solidité du matériau)', () => {
  const { materiauxBouclier, formes } = entreesDesCalculs(db);
  const liste = valeursCalculees(db).boucliers;
  const lignes = db.prepare('SELECT b.id, b.classe_id, b.materiau_id, m.solidite FROM bouclier b JOIN materiau_bouclier m ON m.ressource_id = b.materiau_id').all();
  for (const l of lignes) {
    const m = materiauxBouclier.get(l.materiau_id);
    const forme = formes.get(l.classe_id);
    const { ap, am, prix, solidite } = bouclierDesMateriaux([{ ...m, solidite: l.solidite, prix_ro: m.prix, poids: null, quantite: forme.classe }], forme.prix);
    assert.deepEqual({ ap, am, prix, solidite }, { ...liste.get(l.id), solidite: l.solidite }, l.id);
  }
  assert.equal(lignes.length, regles.boucliers.length * regles.materiaux_bouclier.length);
});

test('R481 : les matériaux différents d’un bouclier, dans la limite de sa classe (la constante de la base, jamais un 3 écrit)', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((classe) => materiauxPossibles(classe, 3)), [1, 2, 3, 3, 3]);
  assert.deepEqual([1, 5].map((classe) => materiauxPossibles(classe, 2)), [1, 2]);
  for (const forme of regles.boucliers) assert.equal(M.materiauxDuBouclierPossibles(regles, forme), materiauxPossibles(forme.classe, MAXIMUM), forme.nom);
});

test('R481 : chaque geste, sur chaque composition possible : la page et la fiche composent le même bouclier, toujours à sa classe', () => {
  const quatre = regles.materiaux_bouclier.slice(0, 4).map((m) => m.id);
  for (const forme of regles.boucliers) {
    const possibles = materiauxPossibles(forme.classe, MAXIMUM);
    const vues = new Set(['[]']);
    const aVoir = [[]];
    while (aVoir.length) {
      const avant = aVoir.pop();
      const gestes = [null];
      for (let ligne = 0; ligne <= avant.length; ligne += 1) {
        for (const materiau_id of [...quatre, null]) gestes.push({ type: 'materiau', ligne, materiau_id });
        for (const delta of [-1, 1]) gestes.push({ type: 'quantite', ligne, delta });
        gestes.push({ type: 'retirer', ligne });
      }
      for (const materiau_id of quatre) gestes.push({ type: 'ajouter', materiau_id });
      for (const geste of gestes) {
        const quoi = `${forme.nom} ${JSON.stringify(avant)} ${JSON.stringify(geste)}`;
        const page = composerBouclier(avant, forme.classe, MAXIMUM, geste);
        const f = M.bouclierApresChoix(regles, fiche({ bouclier_classe_id: forme.id, bouclier_materiaux: rangees(avant) }), 'bouclier_materiaux', geste);
        assert.deepEqual(f.bouclier_materiaux, rangees(page), quoi);
        if (!page.length) continue;
        assert.equal(page.reduce((s, l) => s + l.quantite, 0), forme.classe, `${quoi} : à sa classe`);
        assert.ok(page.every((l) => Number.isInteger(l.quantite) && l.quantite >= 1), quoi);
        assert.ok(page.length <= possibles && new Set(page.map((l) => l.materiau_id)).size === page.length, quoi);
        const cle = JSON.stringify(page);
        if (!vues.has(cle)) { vues.add(cle); aVoir.push(page); }
      }
    }
    // toutes les compositions s'atteignent : k matériaux parmi 4, dans l'ordre, et la classe partagée entre eux
    const partages = [0, 1, forme.classe - 1, ((forme.classe - 1) * (forme.classe - 2)) / 2];
    const attendues = 1 + [1, 2, 3].filter((k) => k <= possibles).reduce((s, k) => s + [0, 4, 12, 24][k] * partages[k], 0);
    assert.equal(vues.size, attendues, forme.nom);
  }
});

test('R481 : une autre forme garde les matériaux, remis à sa classe, dans la page comme sur la fiche', () => {
  const trois = regles.materiaux_bouclier.slice(0, 3).map((m) => m.id);
  const pavois = regles.boucliers.find((b) => b.classe === 5);
  const depart = [2, 1, 2].map((quantite, i) => ({ materiau_id: trois[i], quantite }));
  for (const forme of regles.boucliers) {
    const f = M.bouclierApresChoix(regles, fiche({ bouclier_classe_id: pavois.id, bouclier_materiaux: rangees(depart) }), 'bouclier_classe_id', forme.id);
    assert.deepEqual(f.bouclier_materiaux, rangees(composerBouclier(depart, forme.classe, MAXIMUM)), forme.nom);
    assert.equal(M.bouclierDe(regles, fiche(f)).complet, true, forme.nom);
  }
});

test('R481 : AP, AM, solidité et poids de chaque mélange possible des matériaux de la base, égaux dans la page et sur la fiche', () => {
  const poids = new Map(db.prepare('SELECT b.classe_id, b.materiau_id, p.* FROM bouclier b JOIN bouclier_poids p ON p.id = b.poids_id').all().map((p) => [`${p.classe_id} ${p.materiau_id}`, p]));
  const ids = regles.materiaux_bouclier.map((m) => m.id);
  const de3 = (n) => Array.from({ length: n - 1 }, (_, a) => Array.from({ length: n - a - 2 }, (_x, b) => [a + 1, b + 1, n - a - b - 2])).flat();
  let n = 0;
  for (const forme of regles.boucliers) {
    const partages = [[forme.classe], ...Array.from({ length: forme.classe - 1 }, (_, a) => [a + 1, forme.classe - a - 1]), ...de3(forme.classe)]
      .filter((p) => p.length <= materiauxPossibles(forme.classe, MAXIMUM));
    for (let i = 0; i < ids.length; i += 1) {
      for (const partage of partages) {
        // un second et un troisième matériau pris plus loin dans la liste, à deux pas différents
        const pris = [ids[i], ids[(i + 7) % ids.length], ids[(i + 11) % ids.length]].slice(0, partage.length);
        const composition = pris.map((materiau_id, j) => ({ materiau_id, quantite: partage[j] }));
        const fait = bouclierDesMateriaux(composition.map((l) => {
          const m = regles.materiaux_bouclier.find((x) => x.id === l.materiau_id);
          return { quantite: l.quantite, ap: m.ap, am: m.am, solidite: m.solidite, prix_ro: null, poids: poids.get(`${forme.id} ${l.materiau_id}`) ?? null };
        }), null);
        const b = M.bouclierDe(regles, fiche({ bouclier_classe_id: forme.id, bouclier_materiaux: rangees(composition) }));
        assert.deepEqual([b.complet, b.ap, b.am, b.solidite.max, b.poids?.id ?? null], [true, fait.ap ?? 0, fait.am ?? 0, fait.solidite, fait.poids?.id ?? null], `${forme.nom} ${JSON.stringify(composition)}`);
        n += 1;
      }
    }
  }
  assert.ok(n >= 400, `${n} boucliers comparés`);
});

test('R481, la fiche : d’autres matériaux font un bouclier neuf ; un compte qui ne tombe pas juste ne vaut rien et dit ce qui manque', () => {
  const [a, b] = regles.materiaux_bouclier.map((m) => m.id);
  const ecu = regles.boucliers.find((x) => x.classe === 4);
  const usee = fiche({ bouclier_classe_id: ecu.id, bouclier_materiaux: rangees([{ materiau_id: a, quantite: 3 }, { materiau_id: b, quantite: 1 }]), bouclier_solidite: 0 });
  assert.equal(M.bouclierDe(regles, usee).solidite.cassee, true);
  assert.equal(M.bouclierApresChoix(regles, usee, 'bouclier_materiaux', { type: 'quantite', ligne: 1, delta: 1 }).bouclier_solidite, null, 'une unité de plus : neuf');
  assert.equal(M.bouclierApresChoix(regles, usee, 'bouclier_materiaux', { type: 'quantite', ligne: 1, delta: -1 }).bouclier_solidite, 0, 'au bord, rien ne change : pas réparé');
  assert.equal(M.bouclierApresChoix(regles, usee, 'bouclier_amelioration_id', null).bouclier_solidite, 0, 'une amélioration ne répare pas');
  for (const [quantite, manque] of [[1, 2], [5, -2]]) {
    const faux = M.bouclierDe(regles, { ...usee, bouclier_materiaux: rangees([{ materiau_id: a, quantite }, { materiau_id: b, quantite: 1 }]) });
    assert.deepEqual([faux.complet, faux.manque, faux.ap, faux.am, faux.solidite, faux.poids], [false, manque, 0, 0, null, null]);
    assert.equal(M.defenseDe(regles, { ...usee, bouclier_materiaux: faux.materiaux.map((m, i) => ({ rang: i + 1, materiau_id: m.id, quantite: m.quantite })) }).bouclier, null);
  }
  // plus de matériaux différents que la règle n'en admet : pas de bouclier non plus, même au bon compte
  const grand = regles.boucliers.reduce((x, y) => (y.classe > x.classe ? y : x));
  const possibles = M.materiauxDuBouclierPossibles(regles, grand);
  assert.ok(possibles < grand.classe, 'la plus grande forme a plus d’unités que de matériaux différents');
  const trop = M.bouclierDe(regles, { ...usee, bouclier_classe_id: grand.id, bouclier_materiaux: rangees(regles.materiaux_bouclier.slice(0, possibles + 1)
    .map((m, i) => ({ materiau_id: m.id, quantite: i ? 1 : grand.classe - possibles }))) });
  assert.deepEqual([trop.complet, trop.manque, trop.ap, trop.am, trop.solidite, trop.poids], [false, 0, 0, 0, null, null]);
  // l'ordre des rangs fait foi, pas celui des lignes reçues
  const melee = M.bouclierDe(regles, { ...usee, bouclier_materiaux: [...usee.bouclier_materiaux].reverse() });
  assert.deepEqual(melee.materiaux.map((m) => m.id), [a, b]);
  assert.deepEqual([melee.amalgame, melee.nom], [true, `${ecu.nom} amalgame`]);
});
