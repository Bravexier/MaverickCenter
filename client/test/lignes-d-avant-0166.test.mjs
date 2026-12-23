// Migration 0166 (chantier 9, PR 2 ; R375 « le texte d'un don d'ethnie se modifie sur le don de la race » ; décision du 2026-12-17 « Rendre depuis valeurs » pour le tableau des Drakos) :
// côté service. Un lot ou un journal d'avant qui nomme ethnie.descriptif d'une ethnie à don, ou une case du tableau lue sur l'ethnie, est traduit vers le don ou sauté
// (lib/lignes-d-avant-0166.mjs, adaptateur de ancienneEcritureDuMenage0144) ; un lot neuf qui les vise est refusé avec le chemin à suivre ; le refus d'un déclencheur de la
// base se dit en clair ; l'API sert le descriptif du don et les cases lues sur l'ethnie. Base d'essai mécanique (structure de data/schema.sql, lignes fictives : aucune règle).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { adaptateurDuJournal, ancienneEcritureDuMenage0144, messageSqlite } from '../serveur/edition.mjs';
import { rejouer } from '../serveur/edition-journal.mjs';
import { detail, lister, trouver, vueDe } from '../serveur/ressources.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { donDeLEthnie, deriveDeLaCase, ecritureDAvant0166, refusDeLAncienEndroit } from '../src/lib/lignes-d-avant-0166.mjs';
import { ressourceDe } from '../src/lib/ressources.mjs';

const SCHEMA = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
const SRC = { origine: 'races', source_ref: 'essai' };
const RACE = 'races/essai';
const E = (n) => `${RACE}#ethnie:e${n}`;
const D = (n) => `${RACE}#don:d${n}`;

/** Trois ethnies : e1 avec un don, e2 sans don (descriptif propre), e3 avec un don ; un tableau à quatre colonnes (1 libellé, 2 AP/AM et 4 résistance lues, 3 stockée). */
function base() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  const ins = (table, ligne) => db.prepare(`INSERT INTO ${table} (${Object.keys(ligne).join(', ')}) VALUES (${Object.keys(ligne).map(() => '?').join(', ')})`).run(...Object.values(ligne));
  const ethnie = (n, extra = {}) => ins('ethnie', { id: E(n), race_id: RACE, slug: `e${n}`, nom: `Essai ${n}`, ordre: n, race_brut: 'Essai', ...SRC, ...extra });
  const don = (n, ethnieId, texte) => ins('race_don', { id: D(n), race_id: RACE, slug: `d${n}`, rang: n, forme: 'ethnie', etiquette: `Don ${n}`, texte, ethnie_id: ethnieId, ...SRC });
  ethnie(1, { libelle: 'Magie A', bonus_ap: 1, bonus_am: 3 });
  ethnie(2, { descriptif: 'descriptif propre' });
  ethnie(3, { libelle: null });
  don(1, E(1), 'texte du don 1');
  don(3, E(3), 'texte du don 3');
  ins('ethnie_resistance', { ethnie_id: E(1), rang: 1, cible_etat_id: 'etats/essai', cible_brut: 'Brûlure', valeur: 1, ...SRC });
  [['libelle', 'Magie innée'], ['ap_am', 'AP/AM'], [null, 'Stockée'], ['resistance', 'Résistance']].forEach(([derive, libelle], i) =>
    ins('race_don_tableau_colonne', { race_id: RACE, rang: i + 1, libelle, derive, ...SRC }));
  [1, 3].forEach((n) => ins('race_don_tableau_ligne', { race_id: RACE, rang: n, ethnie_id: E(n), ...SRC }));
  ins('race_don_tableau_cellule', { race_id: RACE, ligne: 1, colonne: 3, valeur: '5% A', ...SRC });
  return { db, ins };
}
const journal = (table_nom, cle, operation, avant, apres) => ({ table_nom, cle: JSON.stringify(cle), operation, avant: avant && JSON.stringify(avant), apres: apres && JSON.stringify(apres) });

test('ethnie.descriptif d’une ethnie à don : une modification qui ne porte que lui est lue sur race_don.texte (R375)', () => {
  const { db } = base();
  assert.equal(donDeLEthnie(db, E(1)), D(1));
  assert.equal(donDeLEthnie(db, E(2)), null);
  const m = ecritureDAvant0166(db, journal('ethnie', { id: E(1) }, 'modifier', { descriptif: 'a' }, { descriptif: 'b' }));
  assert.equal(m.table_nom, 'race_don');
  assert.deepEqual(JSON.parse(m.cle), { id: D(1) });
  assert.deepEqual([JSON.parse(m.avant), JSON.parse(m.apres)], [{ texte: 'a' }, { texte: 'b' }]);
  // descriptif vidé : rien à écrire
  assert.equal(ecritureDAvant0166(db, journal('ethnie', { id: E(1) }, 'modifier', { descriptif: 'a' }, { descriptif: null })).sansEffet, true);
  // mêlé à d'autres colonnes : scindé, le reste s'écrit sur l'ethnie, le descriptif sur le don (`suite`)
  const mixte = ecritureDAvant0166(db, journal('ethnie', { id: E(1) }, 'modifier', { descriptif: 'a', bonus_pv: 1 }, { descriptif: 'b', bonus_pv: 2 }));
  assert.equal(mixte.table_nom, 'ethnie');
  assert.deepEqual([JSON.parse(mixte.avant), JSON.parse(mixte.apres)], [{ bonus_pv: 1 }, { bonus_pv: 2 }]);
  assert.equal(mixte.suite.length, 1);
  const [don] = mixte.suite;
  assert.equal(don.table_nom, 'race_don');
  assert.equal(don.operation, 'modifier');
  assert.equal(don.suite, true);
  assert.deepEqual(JSON.parse(don.cle), { id: D(1) });
  assert.deepEqual([JSON.parse(don.avant), JSON.parse(don.apres)], [{ texte: 'a' }, { texte: 'b' }]);
  // descriptif vidé dans l'écriture mêlée : rien pour le don ; le reste de l'ethnie seul
  const vide = ecritureDAvant0166(db, journal('ethnie', { id: E(1) }, 'modifier', { descriptif: 'a', bonus_pv: 1 }, { descriptif: null, bonus_pv: 2 }));
  assert.equal(vide.suite, undefined);
  assert.deepEqual(JSON.parse(vide.apres), { bonus_pv: 2 });
  // un descriptif seul qui change avec un avant sans descriptif : toujours une modification du don
  assert.equal(ecritureDAvant0166(db, journal('ethnie', { id: E(1) }, 'modifier', null, { descriptif: 'b' })).table_nom, 'race_don');
  // insertion avec descriptif : l'ethnie sans lui, le descriptif en modification du don quand il existe
  const ins = ecritureDAvant0166(db, journal('ethnie', { id: E(1) }, 'inserer', null, { nom: 'n', descriptif: 'b' }));
  assert.equal(ins.operation, 'inserer');
  assert.deepEqual(JSON.parse(ins.apres), { nom: 'n' });
  assert.equal(ins.suite[0].table_nom, 'race_don');
  assert.equal(ins.suite[0].avant, null);
  assert.deepEqual(JSON.parse(ins.suite[0].apres), { texte: 'b' });
  // pas de don (ethnie sans don, ou don pas encore créé) : l'insertion garde son descriptif, rien ne se perd
  for (const id of [E(2), `${RACE}#ethnie:inconnue`]) {
    const sansDon = journal('ethnie', { id }, 'inserer', null, { nom: 'n', descriptif: 'b' });
    assert.equal(ecritureDAvant0166(db, sansDon), sansDon);
  }
  // ethnie sans don, autre colonne, autre table : telles quelles
  for (const m2 of [journal('ethnie', { id: E(2) }, 'modifier', { descriptif: 'a' }, { descriptif: 'b' }), journal('ethnie', { id: E(1) }, 'modifier', { nom: 'a' }, { nom: 'b' }),
    journal('race_don', { id: D(1) }, 'modifier', { texte: 'a' }, { texte: 'b' })]) assert.equal(ecritureDAvant0166(db, m2), m2);
});

test('une case du tableau lue sur l’ethnie n’a plus de ligne : l’écriture d’avant est sautée ; une case stockée ou sans valeur typée passe', () => {
  const { db } = base();
  assert.equal(deriveDeLaCase(db, RACE, 1, 1), 'libelle');
  assert.equal(deriveDeLaCase(db, RACE, 1, 2), 'ap_am');
  assert.equal(deriveDeLaCase(db, RACE, 1, 4), 'resistance');
  assert.equal(deriveDeLaCase(db, RACE, 1, 3), null, 'stockée');
  assert.equal(deriveDeLaCase(db, RACE, 3, 1), null, 'sans valeur typée dans l’ethnie');
  const cle = { race_id: RACE, ligne: 1, colonne: 1 };
  for (const op of ['modifier', 'supprimer', 'inserer']) {
    assert.equal(ecritureDAvant0166(db, journal('race_don_tableau_cellule', cle, op, op === 'inserer' ? null : { valeur: 'a' }, op === 'supprimer' ? null : { valeur: 'b' })).sansEffet, true, op);
  }
  for (const c of [{ race_id: RACE, ligne: 1, colonne: 3 }, { race_id: RACE, ligne: 3, colonne: 1 }]) {
    const m = journal('race_don_tableau_cellule', c, 'modifier', { valeur: 'a' }, { valeur: 'b' });
    assert.equal(ecritureDAvant0166(db, m), m);
  }
});

test('l’adaptateur du rejeu (ancienneEcritureDuMenage0144) applique la traduction', () => {
  const { db } = base();
  const adapte = ancienneEcritureDuMenage0144(db);
  assert.equal(adapte(journal('ethnie', { id: E(1) }, 'modifier', { descriptif: 'a' }, { descriptif: 'b' })).table_nom, 'race_don');
  assert.equal(adapte(journal('race_don_tableau_cellule', { race_id: RACE, ligne: 1, colonne: 2 }, 'modifier', { valeur: 'a' }, { valeur: 'b' })).sansEffet, true);
});

test('le rejeu écrit les deux moitiés d’une écriture mêlée (ethnie et don), et ne marque la ligne du journal qu’une fois', () => {
  const { db } = base();
  db.exec('PRAGMA foreign_keys = OFF');
  const lot = 'lot-essai';
  db.prepare('INSERT INTO modification_lot (id, fait_le, resume) VALUES (?, ?, ?)').run(lot, '2026-01-01T00:00:00Z', 'essai');
  const ligne = (rang, table, cle, operation, avant, apres) => db.prepare(
    "INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, ?, ?, ?, ?, ?, ?, 'en_attente')",
  ).run(lot, rang, table, JSON.stringify(cle), operation, JSON.stringify(avant), JSON.stringify(apres));
  // rang 1 : mêlée (don déjà à ce texte : intégrée côté don, appliquée côté ethnie) ; rang 2 : descriptif seul déjà en place (intégrée)
  ligne(1, 'ethnie', { id: E(1) }, 'modifier', { descriptif: 'avant', bonus_pv: null }, { descriptif: 'texte du don 1', bonus_pv: 2 });
  ligne(2, 'ethnie', { id: E(3) }, 'modifier', { descriptif: 'x' }, { descriptif: 'texte du don 3' });
  const bilan = rejouer(db, { horsControleParLot: ['ethnie', 'race_don', 'ethnie_resistance', 'race_don_tableau_ligne', 'race'], adapter: () => { const a = adaptateurDuJournal(db); return (m) => { const r = a.eclate(m); return r.length === 1 ? r[0] : r; }; } });
  assert.equal(db.prepare('SELECT bonus_pv FROM ethnie WHERE id = ?').get(E(1)).bonus_pv, 2, 'le reste est écrit sur l’ethnie');
  assert.equal(db.prepare('SELECT descriptif FROM ethnie WHERE id = ?').get(E(1)).descriptif, null, 'jamais sur la colonne vidée');
  assert.equal(bilan.conflits, 0);
  const etats = Object.fromEntries(db.prepare('SELECT rang, etat FROM modification WHERE lot_id = ?').all(lot).map((r) => [r.rang, r.etat]));
  assert.equal(etats[1], 'en_attente', 'une moitié appliquée : la ligne reste notée');
  assert.equal(etats[2], 'integree');
  assert.equal(bilan.appliquees, 1);
  assert.equal(bilan.integrees, 1);
});

test('une écriture mêlée dont les deux moitiés sont déjà dans les règles est intégrée ; si l’une d’elles s’écrit, la ligne reste notée (en attente), comme toute ligne appliquée', () => {
  const { db } = base();
  db.exec('PRAGMA foreign_keys = OFF');
  db.prepare('UPDATE ethnie SET bonus_pv = 2 WHERE id = ?').run(E(3));
  db.prepare('UPDATE ethnie SET bonus_pv = 1 WHERE id = ?').run(E(1));
  const lot = 'lot-essai';
  db.prepare('INSERT INTO modification_lot (id, fait_le, resume) VALUES (?, ?, ?)').run(lot, '2026-01-01T00:00:00Z', 'essai');
  const ligne = (rang, cle, avant, apres) => db.prepare(
    "INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, ?, 'ethnie', ?, 'modifier', ?, ?, 'en_attente')",
  ).run(lot, rang, JSON.stringify(cle), JSON.stringify(avant), JSON.stringify(apres));
  ligne(1, { id: E(3) }, { descriptif: 'x', bonus_pv: 1 }, { descriptif: 'texte du don 3', bonus_pv: 2 }); // don et ethnie déjà à ces valeurs : rien à écrire
  ligne(2, { id: E(1) }, { descriptif: 'texte du don 1', bonus_pv: 1 }, { descriptif: 'un autre texte', bonus_pv: 2 }); // les deux s'écrivent
  const bilan = rejouer(db, { horsControleParLot: ['ethnie', 'race_don', 'ethnie_resistance', 'race_don_tableau_ligne', 'race'], adapter: () => { const a = adaptateurDuJournal(db); return (m) => { const r = a.eclate(m); return r.length === 1 ? r[0] : r; }; } });
  assert.equal(bilan.conflits, 0, JSON.stringify(db.prepare('SELECT rang, etat, detail FROM modification WHERE lot_id = ?').all(lot)));
  const etats = Object.fromEntries(db.prepare('SELECT rang, etat FROM modification WHERE lot_id = ?').all(lot).map((r) => [r.rang, r.etat]));
  assert.equal(etats[1], 'integree', 'les deux écritures sont déjà dans les règles');
  assert.equal(etats[2], 'en_attente', 'écrite : la ligne reste notée, comme toute ligne appliquée');
  assert.equal(db.prepare('SELECT texte FROM race_don WHERE id = ?').get(D(1)).texte, 'un autre texte');
  assert.equal(bilan.integrees, 1);
  assert.equal(bilan.appliquees, 1);
});

test('un lot neuf qui vise un descriptif d’ethnie à don ou une case lue sur l’ethnie est refusé, avec où écrire', () => {
  const { db } = base();
  const surDescriptif = refusDeLAncienEndroit(db, { table: 'ethnie', cle: { id: E(1) }, operation: 'modifier', avant: { descriptif: null }, apres: { descriptif: 'x' } });
  assert.match(surDescriptif, /R375/);
  assert.ok(surDescriptif.includes('race_don.texte') && surDescriptif.includes(D(1)));
  assert.equal(refusDeLAncienEndroit(db, { table: 'ethnie', cle: { id: E(2) }, operation: 'modifier', avant: {}, apres: { descriptif: 'x' } }), null, 'ethnie sans don');
  assert.equal(refusDeLAncienEndroit(db, { table: 'ethnie', cle: { id: E(1) }, operation: 'modifier', avant: {}, apres: { bonus_pv: 2 } }), null);
  const attendu = { 1: 'ethnie.libelle', 2: 'ethnie.bonus_ap', 4: 'ethnie_resistance' };
  for (const [colonne, ou] of Object.entries(attendu)) {
    const refus = refusDeLAncienEndroit(db, { table: 'race_don_tableau_cellule', cle: { race_id: RACE, ligne: 1, colonne: Number(colonne) }, operation: 'modifier', avant: { valeur: 'a' }, apres: { valeur: 'b' } });
    assert.ok(refus?.includes(ou), `colonne ${colonne} : ${refus}`);
  }
  assert.equal(refusDeLAncienEndroit(db, { table: 'race_don_tableau_cellule', cle: { race_id: RACE, ligne: 1, colonne: 3 }, operation: 'modifier', avant: {}, apres: { valeur: 'b' } }), null);
});

test('le refus d’un déclencheur (ethnie_descriptif_deja_dans_le_don) se dit en clair et renvoie au don', () => {
  const { db } = base();
  let erreur;
  try { db.prepare('UPDATE ethnie SET descriptif = ? WHERE id = ?').run('x', E(1)); } catch (e) { erreur = e; }
  assert.ok(erreur, 'le déclencheur refuse');
  const message = messageSqlite(erreur);
  assert.ok(!message.includes('ethnie_descriptif_deja_dans_le_don'), message);
  assert.ok(message.includes('race_don.texte') && message.includes('R375'), message);
});

test('l’API sert le descriptif du don et les cases lues sur l’ethnie (derivee), la case stockée telle quelle', () => {
  const { db } = base();
  const ethnies = ressourceDe('ethnies');
  const vue = vueDe(db, ethnies);
  assert.equal(vue.colonnes.filter((c) => c === 'descriptif').length, 1, 'la colonne n’est servie qu’une fois');
  const liste = lister(db, vue, new URLSearchParams('limite=500')).elements;
  assert.equal(liste.length, 3);
  const attendu = Object.fromEntries(db.prepare('SELECT ethnie_id, descriptif FROM v_ethnie_descriptif').all().map((r) => [r.ethnie_id, r.descriptif]));
  for (const el of liste) {
    const ligne = trouver(db, vue, el.cle);
    const servi = detail(db, vue, ligne, el.cle).element;
    assert.equal(servi.descriptif, attendu[servi.id], servi.id);
  }
  assert.equal(attendu[E(1)], 'texte du don 1');
  assert.equal(attendu[E(2)], 'descriptif propre');
  assert.equal(db.prepare('SELECT descriptif FROM ethnie WHERE id = ?').get(E(1)).descriptif, null, 'la colonne stockée reste vide pour une ethnie à don');

  const races = ressourceDe('races');
  const cases = races.enfants.find((x) => x.cle === 'cases-du-tableau-de-dons');
  const v = vueDe(db, races, cases);
  assert.ok(v.colonnes.includes('derivee') && !v.colonnes.includes('origine'));
  const elements = lister(db, v, new URLSearchParams('limite=500'), { ligne: { id: RACE }, segment: 'essai' }).elements;
  const parCase = Object.fromEntries(elements.map((e) => [`${e.ligne}.${e.colonne}`, e]));
  assert.equal(parCase['1.1'].derivee, 1);
  assert.equal(parCase['1.1'].valeur, db.prepare('SELECT libelle FROM ethnie WHERE id = ?').get(E(1)).libelle);
  assert.equal(parCase['1.3'].derivee, 0);
  assert.equal(parCase['1.3'].valeur, '5% A');
  assert.equal(elements.length, db.prepare('SELECT count(*) n FROM v_race_don_tableau_cellule WHERE race_id = ?').get(RACE).n);
});
