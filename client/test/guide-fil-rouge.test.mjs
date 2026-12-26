// Les personnages d'exemple de « Créer son personnage » (lib/guide-fil-rouge.mjs) : les quatre prétirés (décisions R436, R437), leurs choix permis par la base,
// les chiffres que le moteur de la fiche en tire (état d'import) et l'omission de ce que le site de dev a supprimé (décision R424).
//   node --test test/guide-fil-rouge.test.mjs
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import {
  emplacementsDeSorts, ethnieCompatible, magiesInneesPermises, refusClasse, refusMagieAcquise, sourcesDeMaitrise, trouver,
} from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { chargerFilRouge, FIL_ROUGE, ficheDuFilRouge } from '../src/lib/guide-fil-rouge.mjs';
import { baseDImport, cheminDImport, reglesDImport } from './aide-base-d-import.mjs';
import { poserDesBonus } from './aide-bonus-des-dons.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const somme = (o) => Object.values(o).reduce((s, v) => s + v, 0);

// Un nain d'essai, que le site ne montre pas : aucun des quatre n'a un don de race en tableau (selon l'ethnie), ni une magie acquise sans classe magique
const NAIN = {
  id: 'nain', nom: 'Nain d’essai', surnom: null, origine: null,
  race: 'races/nain', ethnie: 'races/nain#ethnie:nain-ligne-de-partage', magie: 'magies/magie-de-la-foudre', acquise: 'magies/magie-de-lombre', dieu: 'umbro', metier: 'metiers/assassin', classe: 'classes/guerrier',
  caracteristiques: { force: 4, volonte: 4, intelligence: 2, perception: 2, social: 1, agilite: 1 },
  competences: { 'arme-lourde': 20, fermete: 10, magie: 20, parade: 20, survie: 10, vigueur: 20 },
  maitrise: { source: 'classes/guerrier#maitrise-arme:2', famille: 'hache' },
  sorts: ['magies/magie-de-la-foudre#sort:affutage', 'magies/magie-de-lombre#sort:perturbation'],
};

test('R436, R437 : à l’import, chaque choix des quatre prétirés existe et la création le permet', () => {
  const regles = reglesDImport();
  assert.deepEqual(FIL_ROUGE.map((p) => p.id), ['corbin', 'lazagna', 'strong', 'eleanor']);
  for (const p of [...FIL_ROUGE, NAIN]) {
    const fiche = ficheDuFilRouge(p);
    for (const [liste, id] of [['races', p.race], ['ethnies', p.ethnie], ['magies', p.magie], ['classes', p.classe]]) assert.ok(trouver(regles[liste], id), `${p.id} : ${id}`);
    for (const [liste, id] of [['magies', p.acquise], ['dieux', p.dieu], ['metiers', p.metier]]) assert.ok(!id || trouver(regles[liste], id), `${p.id} : ${id}`);
    assert.equal(somme(p.caracteristiques), 14, `${p.id} : 14 points`);
    assert.ok(Object.values(p.caracteristiques).every((v) => v >= 1 && v <= 4), `${p.id} : de 1 à 4`);
    assert.equal(somme(p.competences), 100, `${p.id} : 100 points`);
    assert.ok(Object.values(p.competences).every((v) => v <= 20), `${p.id} : 20 au plus`);
    for (const id of Object.keys(p.competences)) assert.ok(trouver(regles.competences, id), `${p.id} : ${id}`);
    const ethnie = trouver(regles.ethnies, p.ethnie);
    assert.ok(ethnie.race_id === p.race && ethnieCompatible(ethnie, p.magie), `${p.id} : ethnie`);
    assert.ok(magiesInneesPermises(regles, p.race).has(p.magie), `${p.id} : magie innée`);
    if (p.acquise) assert.equal(refusMagieAcquise(regles, fiche, p.acquise), null, `${p.id} : magie acquise`);
    assert.equal(refusClasse(regles, fiche, p.classe, 1), null, `${p.id} : classe`);
    const points = sourcesDeMaitrise(regles, fiche).find((s) => s.source === p.maitrise.source)?.parts.flatMap((part) => part.choisis ?? []);
    assert.equal(points?.[0]?.famille, p.maitrise.famille, `${p.id} : source et famille de la maîtrise au choix`);
    for (const id of p.sorts) {
      const sort = trouver(regles.sorts, id);
      assert.ok(sort && [p.magie, p.acquise].includes(sort.magie_id) && sort.niveau === 1, `${p.id} : ${id}`);
    }
    assert.equal(p.sorts.length, emplacementsDeSorts(regles, fiche).total, `${p.id} : autant de sorts que d’emplacements`);
  }
});

// Le calcul à la main, sur l'état d'import (le site de dev a depuis baissé le coût d'Affûtage) : [santé, chakra, barrière, vitesse au sol, à la nage, AP, AM, initiative, Agilité]
const ATTENDU = {
  corbin: {
    origine: null, magique: false, corruption: 20,
    termes: { magie: '40 d’Intelligence, 20 répartis, 5 du don de race', arc: '10 de Force, 5 du don de classe' },
    attributs: [8, 20, 17, 5, 3, 0, 0, 4, 4], emplacements: 1, sorts: ['Pression 5'], bonus: 'volonte', dieux: ['mora', null], metier: null,
    paliers: { resistance: [['Vide'], ['Enragé']], vulnerabilite: [['Espace/Temps'], ['Fatigue']] },
    scores: { arc: 15, concentration: 25, survie: 40, magie: 65, 'arme-legere': 60, equilibre: 50, esquive: 65, ruse: 55 },
    dons: ['Méditation', 'Sang féerique forêt', 'Tir renforcé'], maitrises: { epees: '1 au choix', arc: '1 de la classe' },
  },
  lazagna: {
    origine: 'Kcirevam', magique: true, corruption: 24,
    termes: { concentration: '40 de Volonté, 20 répartis, 3 du métier' },
    attributs: [8, 24, 13, 4, 4, 0, 4, 4, 4], emplacements: 2, sorts: ['Boule de feu 4', 'Cautérisation 3'], bonus: 'social', dieux: ['seraphin', null],
    metier: 'Chaudronnier (+3 % Concentration)',
    paliers: { resistance: [['Feu', 'Glace', 'Terre'], ['Brûlure', 'Gel', 'Pétrifié']], vulnerabilite: [['Eau', 'Vent'], ['Confusion', 'Surdité']] },
    scores: { concentration: 63, diplomatie: 50, negociation: 50, 'arme-legere': 60, esquive: 60 },
    dons: ['Méditation', 'Renfermement', 'Préparation'], maitrises: { epees: '1 au choix' },
  },
  strong: {
    origine: 'Tribus Drakus', magique: false, corruption: 6,
    termes: { 'arme-lourde': '50 de Force, 20 répartis', stabilite: '50 de Force, 10 répartis, 2 du métier' },
    attributs: [30, 6, 3, 4, 5, 0, 0, -2, 1], emplacements: 1, sorts: ['Peau de pierre 4'], bonus: 'force', dieux: ['dimitri', null],
    metier: 'Bûcheron (+2 % Stabilité, +2 % Athlétisme)',
    paliers: {
      grande_resistance: [['Terre'], ['Pétrifié']], resistance: [['Vent', 'Foudre'], ['Paralysie', 'Surdité']], vulnerabilite: [['Sang', 'Feu'], ['Brûlure', 'Saignement']],
    },
    scores: { 'arme-lourde': 70, athletisme: 62, parade: 60, stabilite: 62, fermete: 30, vigueur: 30, magie: 50, observation: 30 },
    dons: ['Repos', 'Terre en innée', 'Terreur du CAC'], maitrises: { 'masse-marteau': '1 au choix', pugilat: '1 de la classe' },
  },
  nain: {
    origine: null, magique: false, corruption: 14,
    termes: { 'arme-lourde': '40 de Force, 20 répartis, 5 du don de classe', vigueur: '40 de Volonté, 20 répartis, 5 du don de race' },
    attributs: [25, 14, 8, 3, 3, 0, 0, 0, 2], emplacements: 2, sorts: ['Affûtage 4', 'Perturbation 3'], bonus: 'agilite', dieux: ['volt', 'umbro'],
    metier: 'Assassin (+3 % Ruse, +3 % Sabotage)',
    paliers: {
      resistance: [['Eau', 'Vent', 'Foudre', 'Ombre'], ['Confusion', 'Paralysie', 'Peur', 'Surdité']],
      vulnerabilite: [['Nécromancie', 'Terre', 'Lumière'], ['Aveuglement', 'Pétrifié', 'Poison']],
    },
    scores: { 'arme-lourde': 65, parade: 60, fermete: 50, survie: 50, vigueur: 65, magie: 40, sabotage: 23, 'arme-legere': 25, ruse: 23 },
    dons: ['Méditation', 'Londolor Centre (Ligne de partage)', 'Contact'], maitrises: { epees: '1 de la classe', hache: '1 au choix' },
  },
  eleanor: {
    origine: null, magique: true, corruption: 28,
    termes: { manipulation: '30 de Social, 20 répartis, 5 du don de race', distinction: '30 de Perception, 6 du métier' },
    attributs: [10, 28, 16, 5, 3, 0, 4, 2, 3], emplacements: 3, sorts: ['Boule de feu 4', 'Cautérisation 3', 'Lame d’air 4'], bonus: 'social',
    dieux: ['seraphin', 'eoline'], metier: 'Musicien (+6 % Distinction)',
    paliers: { immunite: [['Feu'], ['Brûlure']], grande_resistance: [['Glace'], ['Gel']], vulnerabilite: [['Eau', 'Foudre'], ['Confusion', 'Paralysie']] },
    scores: { magie: 60, arbalete: 50, distinction: 36, diplomatie: 50, manipulation: 55, esquive: 50, reflexe: 35, ruse: 35 },
    dons: ['Repos', 'Feu en innée', 'Prestation'], maitrises: { dagues: '1 de la classe', arbalete: '1 au choix' },
  },
};

/** Chaque calcul affiché tombe juste : la somme des termes que la carte montre est la valeur du moteur. */
function calculsJustes(p) {
  const total = (cle) => [p.race, p.classe, p.magie, p.acquise, p.ethnie].reduce((s, source) => s + (source?.[cle] ?? 0), 0);
  for (const k of p.competences) assert.equal(k.termes.reduce((s, [v]) => s + v, 0), k.score, `${p.id} : ${k.id}`);
  for (const c of p.caracteristiques) assert.equal(c.base + c.bonus, c.valeur, `${p.id} : ${c.id}`);
  const { detail } = p.attributs;
  for (const cle of ['sante', 'chakra']) assert.equal(total(cle) + detail[cle].dons, p.attributs[cle], `${p.id} : ${cle}`);
  assert.equal(detail.barriere.chakra + p.race.barriere + p.classe.barriere + (p.ethnie?.barriere ?? 0) + detail.barriere.dons, p.attributs.barriere, `${p.id} : barrière`);
}

test('R436, R437 : à l’import, les attributs, emplacements, scores, résistances, dons et maîtrises des quatre prétirés et du nain d’essai', () => {
  const db = baseDImport();
  const idDuPalier = new Map(chargerReglesDeFiche(db).resistance_paliers.map((p) => [p.libelle, p.id]));
  const plat = (texte) => texte.replaceAll('\u00a0', ' ').replaceAll('\'', '’');
  const fil = chargerFilRouge(db, [...FIL_ROUGE, NAIN]);
  assert.deepEqual(new Set(fil.map((p) => p.id)), new Set(Object.keys(ATTENDU)));
  for (const p of fil) {
    const a = p.attributs;
    assert.deepEqual({
      attributs: [a.sante, a.chakra, a.barriere, a.vitesseSol, a.vitesseNage, a.ap, a.am, a.initiative, a.agilite],
      emplacements: p.emplacements.total,
      sorts: p.sorts.map((s) => `${plat(s.nom)} ${s.cout}`),
      bonus: p.bonusDeMagie.id,
      dieux: [p.magie.dieux[0].id, p.dieuChoisi?.id ?? null],
      metier: plat(p.dons.find((d) => d.nom === 'Métier')?.liste[0] ?? '') || null,
      paliers: Object.fromEntries(p.resistances.map((r) => [idDuPalier.get(r.libelle), [r.magies.map((m) => m.nom), r.etats]])),
      scores: Object.fromEntries(p.competences.map((k) => [k.id, k.score])),
      dons: p.dons.filter((d) => d.nom !== 'Métier').flatMap((d) => d.liste),
      maitrises: Object.fromEntries(p.maitrises.map((m) => [m.famille, `${m.points} ${m.provenances.join(', ')}`])),
      origine: p.origine,
      magique: p.classe.magique,
      corruption: a.corruption,
      termes: Object.fromEntries(Object.keys(ATTENDU[p.id].termes).map((id) => [id,
        p.competences.find((k) => k.id === id).termes.filter(([v], i) => i === 0 || v).map(([v, d]) => `${v} ${d}`).join(', ')])),
    }, ATTENDU[p.id], p.id);
    assert.ok(p.race.donDeBase && p.classe.inventaire.length, `${p.id} : don de base, inventaire`);
    // les dons que l'étape 6 range dans leurs cases sont ceux que les étapes 1 et 3 ont montrés, avec leur effet
    const rangesEn = (nom) => p.dons.find((d) => d.nom === nom).liste;
    assert.deepEqual([p.race.dons.map((d) => d.nom), p.classe.dons.map((d) => d.nom)], [rangesEn('Race'), rangesEn('Classes')], `${p.id} : dons`);
    assert.ok([...p.race.dons, ...p.classe.dons].every((d) => d.effet.length), `${p.id} : l’effet de chaque don`);
    calculsJustes(p);
  }
  // seul un cumul de crans donne ses origines
  const eleanor = fil.find((p) => p.id === 'eleanor');
  assert.deepEqual(eleanor.resistances.flatMap((r) => r.magies).filter((m) => m.origines.length).map((m) => [m.nom, m.origines]),
    [['Feu', ['la magie innée', 'la magie acquise', 'le don de race']], ['Glace', ['la magie innée', 'la magie acquise']]]);
});

test('aujourd’hui : les calculs affichés tombent juste, et un dieu mène à sa page', () => {
  const db = ouvrirBase({ sansExemples: false });
  for (const p of chargerFilRouge(db)) {
    calculsJustes(p);
    for (const d of [...p.magie.dieux, p.dieuChoisi].filter(Boolean)) {
      const page = db.prepare("SELECT p.id FROM dieu d JOIN page p ON p.mot_cle_id = d.mot_cle_id AND p.type = 'lore' WHERE d.id = ?").get(d.id);
      assert.equal(d.page, page?.id ?? null, `${p.id} : page de ${d.id}`);
    }
  }
});

test('R502 : un bonus chiffré posé sur un don d’un exemple entre dans ses calculs, qui tombent toujours juste', () => {
  const chemin = fichierTemporaire('bonus.db', 'fil-rouge');
  baseDImport().exec(`VACUUM INTO '${chemin}'`);
  const db = new DatabaseSync(chemin, { enableForeignKeyConstraints: true });
  const avant = chargerFilRouge(baseDImport());
  // le don de la race ou de l'ethnie de chaque exemple
  const dons = FIL_ROUGE.map((p) => db.prepare("SELECT id FROM race_don WHERE race_id = ? AND (forme = 'unique' OR ethnie_id = ?) ORDER BY rang LIMIT 1").get(p.race, p.ethnie).id);
  const poses = { sante: 3, chakra: 4, barriere: 5, initiative: 2, armure_ap: 6, armure_am: 7, vitesse_sol: 1, vitesse_nage: 8 };
  poserDesBonus(db, dons.flatMap((id) => Object.entries(poses).map(([cible, valeur]) => ({ race_don_id: id, cible, valeur }))));
  chargerFilRouge(db).forEach((p, i) => {
    calculsJustes(p);
    const [a, b] = [p.attributs, avant[i].attributs];
    assert.deepEqual([a.sante - b.sante, a.chakra - b.chakra, a.barriere - b.barriere, a.initiative - b.initiative], [3, 4, 5 + 2, 2], p.id);
    assert.deepEqual([a.ap - b.ap, a.am - b.am, a.vitesseSol - b.vitesseSol, a.vitesseNage - b.vitesseNage], [6, 7, 1, 8], p.id);
    // la part des dons, que l'exemple écrit à côté du total
    assert.deepEqual(a.dons, { initiative: 2, ap: 6, am: 7, vitesseSol: 1, vitesseNage: 8 }, p.id);
    assert.deepEqual(b.dons, { initiative: 0, ap: 0, am: 0, vitesseSol: 0, vitesseNage: 0 }, p.id);
  });
});

test('R424 : un élément supprimé sur le site de dev n’arrête rien ; le personnage ou la ligne disparaît, les autres restent', () => {
  const sans = (table, id, personnages = FIL_ROUGE) => {
    const chemin = fichierTemporaire('sans.db', 'fil-rouge');
    baseDImport().exec(`VACUUM INTO '${chemin}'`);
    const db = new DatabaseSync(chemin, { enableForeignKeyConstraints: false });
    assert.equal(db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id).changes, 1, `${table} ${id}`);
    const fil = chargerFilRouge(db, personnages);
    return { fil, perso: (nom) => fil.find((p) => p.id === nom) };
  };
  const tous = FIL_ROUGE.map((p) => p.id);
  for (const [table, id, disparu] of [['classe', 'classes/archer', 'corbin'], ['race', 'races/majin', 'lazagna'], ['magie', 'magies/magie-de-la-terre', 'strong']]) {
    assert.deepEqual(sans(table, id).fil.map((p) => p.id), tous.filter((p) => p !== disparu), `sans ${id}`);
  }
  const metier = sans('metier', 'metiers/bucheron');
  assert.equal(metier.perso('strong').metier, null);
  assert.ok(!metier.perso('strong').dons.some((d) => d.nom === 'Métier'));
  assert.equal(metier.fil.length, 4);
  const sort = sans('sort', 'magies/magie-du-feu#sort:cauterisation');
  assert.deepEqual(['lazagna', 'eleanor'].map((n) => sort.perso(n).sorts.length), [1, 2]);
  const dieu = sans('dieu', 'eoline').perso('eleanor');
  assert.deepEqual([dieu.dieuChoisi, dieu.dieuAbsent], [null, true]);
  const acquise = sans('magie', 'magies/magie-du-vent').perso('eleanor');
  assert.deepEqual([acquise.acquise, acquise.acquiseAbsente, acquise.emplacements.total, acquise.sorts.length], [null, true, 2, 2]);
  const terre = sans('ethnie', 'races/orios#ethnie:orios-de-terre').perso('strong');
  assert.deepEqual([terre.ethnie, terre.race.dons, terre.resistances.flatMap((r) => r.magies).filter((m) => m.origines.length)], [null, [], []]);
  const ethnie = sans('ethnie', NAIN.ethnie, [NAIN]).perso('nain');
  assert.equal(ethnie.ethnie, null);
  assert.ok(!ethnie.competences.some((k) => k.termes.some(([v, d]) => v && d === 'du don de race')));
  const competence = sans('competence', 'concentration').perso('lazagna');
  assert.equal(competence.dons.find((d) => d.nom === 'Métier').liste[0], competence.metier.nom);
  // une ethnie qui n'est pas celle de la race est omise comme une ethnie absente
  const [etranger] = chargerFilRouge(baseDImport(), [{ ...FIL_ROUGE[2], ethnie: FIL_ROUGE[0].ethnie }]);
  assert.equal(etranger.ethnie, null);
  // une famille d'armes ou une ligne de maîtrise qui n'existe plus (la base ne se vide pas ici à la main : les classes les citent)
  const strong = FIL_ROUGE.find((p) => p.id === 'strong');
  for (const maitrise of [{ ...strong.maitrise, famille: 'absente' }, { ...strong.maitrise, source: 'classes/orios#maitrise-arme:9' }]) {
    const [perso] = chargerFilRouge(baseDImport(), [{ ...strong, maitrise }]);
    assert.deepEqual(perso.maitrises.map((m) => m.famille), ['pugilat']);
  }
});
