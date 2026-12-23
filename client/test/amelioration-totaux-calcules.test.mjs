// R380 (Q18, constat E1) : « Ils se calculent » — le total d'un tableau d'améliorations n'est plus une ligne de la base (amelioration_total retirée, migration 0155) ;
// il se calcule des niveaux : la vue v_amelioration_total en donne la somme, le code (lib/arme-champs.mjs, lib/armure-champs.mjs) la compose pour la ligne TOTAL du corps
// des pages. Le bouclier affiche « 1 550 RO + 2 matériaux » au lieu du « 1550 » de la source. R76, R77 inchangées (le coût d'un niveau +N cumule les niveaux +1 à +N).
// Les valeurs de niveau se modifient depuis le site : les invariants se vérifient sur la base courante, les valeurs précises sur des niveaux d'essai.
//   node --test test/amelioration-totaux-calcules.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { totalDesAmeliorations } from '../src/lib/arme-champs.mjs';
import { totalDesAmeliorationsDeProtection } from '../src/lib/armure-champs.mjs';
import { totalDeLArmureElementaire } from '../src/lib/armure-forge.mjs';
import { chargerArmures } from '../src/lib/armures-db.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';

const db = ouvrirBase({ sansExemples: false });
const tout = (sql, ...p) => db.prepare(sql).all(...p).map((r) => ({ ...r }));

// cinq niveaux d'essai : 50, 100 (+1 matériau), 200, 400 (+1 matériau), 800 RO
const bouclier = [[50, null], [100, 1], [200, null], [400, 1], [800, null]].map(([cout_ro, cout_materiaux], i) => ({ niveau: i + 1, cout_ro, cout_materiaux }));

test('R380 : le total du bouclier est la somme de ses niveaux, « 1 550 RO + 2 matériaux »', () => {
  assert.equal(totalDesAmeliorationsDeProtection('bouclier', bouclier), '1 550 RO + 2 matériaux');
  assert.equal(totalDesAmeliorationsDeProtection('bouclier', bouclier.slice(0, 2)), '150 RO + 1 matériau');
  assert.equal(totalDesAmeliorationsDeProtection('bouclier', [bouclier[0], bouclier[2]]), '250 RO', 'aucun matériau : les RO seuls');
  assert.equal(totalDesAmeliorationsDeProtection('bouclier', []), '0 RO');
});

test('R380, R397 : le total d’une armure et celui d’une arme se calculent aussi des niveaux, dans la même écriture unique, prix d’abord', () => {
  assert.equal(totalDesAmeliorationsDeProtection('armure', bouclier), '1 550 RO + 2 matériaux');
  assert.equal(totalDesAmeliorationsDeProtection('armure', [bouclier[0], bouclier[2]]), '250 RO');
  assert.equal(totalDesAmeliorationsDeProtection('armure', [bouclier[0], bouclier[1]]), '150 RO + 1 matériau');
  assert.equal(totalDesAmeliorations(bouclier), '1 550 RO + 2 matériaux');
  assert.equal(totalDesAmeliorations(bouclier.slice(0, 2)), '150 RO + 1 matériau');
  assert.equal(totalDesAmeliorations([bouclier[0], bouclier[2]]), '250 RO');
  // une modification d'un niveau change le total, et la somme de la vue suit sans rien d'écrit (R380) : testée en base ci-dessous
  assert.notEqual(totalDesAmeliorationsDeProtection('bouclier', bouclier), totalDesAmeliorationsDeProtection('bouclier', [{ ...bouclier[0], cout_ro: 51 }, ...bouclier.slice(1)]));
});

test('0155 : v_amelioration_total est la somme des niveaux de chaque cible, une cible par tableau, et aucun total n’est écrit', () => {
  assert.deepEqual(tout("SELECT name FROM sqlite_master WHERE name = 'amelioration_total'"), []);
  const cibles = tout('SELECT id FROM amelioration_cible ORDER BY ordre').map((c) => c.id);
  assert.deepEqual([...cibles].sort(), ['arme', 'armure', 'armure_elementaire', 'bouclier']);
  for (const v of tout('SELECT * FROM v_amelioration_total ORDER BY ordre')) {
    const niveaux = tout('SELECT * FROM amelioration_equipement WHERE cible = ?', v.cible);
    const somme = (c, garde = () => true) => niveaux.filter(garde).reduce((s, n) => s + (n[c] ?? 0), 0) || null;
    assert.equal(v.niveaux, niveaux.length, v.cible);
    assert.equal(v.cout_ro, somme('cout_ro'), v.cible);
    assert.equal(v.cout_materiaux, somme('cout_materiaux'), v.cible);
    assert.equal(v.gemmes_communes, somme('cout_gemmes', (n) => n.cout_gemmes_qualite === 'commune'), v.cible);
    assert.equal(v.gemmes_raffinees, somme('cout_gemmes', (n) => n.cout_gemmes_qualite === 'raffinee'), v.cible);
    assert.equal(v.gemmes_parfaites, somme('cout_gemmes', (n) => n.cout_gemmes_qualite === 'parfaite'), v.cible);
    assert.equal(v.pieces_elementaires, somme('cout_pieces_elementaires'), v.cible);
  }
  // le code compose, de ces mêmes niveaux, ce que la vue somme
  for (const cible of ['armure', 'bouclier']) {
    const v = tout('SELECT * FROM v_amelioration_total WHERE cible = ?', cible)[0];
    const texte = totalDesAmeliorationsDeProtection(cible, tout('SELECT * FROM amelioration_equipement WHERE cible = ? ORDER BY niveau', cible));
    assert.equal(texte.replace(/ R[Oo].*/, '').replace(/\s/g, ''), String(v.cout_ro), cible);
    assert.equal(Number(/(\d+) [Mm]atériau/.exec(texte)?.[1] ?? 0), v.cout_materiaux ?? 0, cible);
  }
});

test('0155 : la page d’un niveau est celle de sa cible (une clé étrangère, plus une colonne par niveau)', () => {
  assert.deepEqual(tout('SELECT DISTINCT e.cible FROM amelioration_equipement e LEFT JOIN amelioration_cible c ON c.id = e.cible WHERE c.id IS NULL'), []);
  assert.ok(!tout('PRAGMA table_info("amelioration_equipement")').some((c) => c.name === 'page_id'));
  assert.deepEqual(tout('SELECT c.id FROM amelioration_cible c LEFT JOIN page p ON p.id = c.page_id WHERE p.id IS NULL'), []);
});

test('R380, R398 : l’armure élémentaire affiche son total, calculé de ses niveaux comme ceux de l’armure et du bouclier', () => {
  const { totaux, ameliorations } = chargerArmures(db);
  assert.equal(totaux.armure_elementaire, totalDeLArmureElementaire(ameliorations.armure_elementaire));
  assert.ok(totaux.armure_elementaire, 'non vide');
  for (const cible of ['armure', 'bouclier']) assert.equal(totaux[cible], totalDesAmeliorationsDeProtection(cible, ameliorations[cible]), cible);
});
