// R460 : la colonne « Coût cumulé » des tableaux d'amélioration (somme des lignes +1 à +N, écriture de R397).
//   node --test test/amelioration-cumul.test.mjs
// Les montants sont des valeurs d'essai : ceux du jeu viennent de la base.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as armes from '../src/lib/arme-forge.mjs';
import * as armures from '../src/lib/armure-forge.mjs';
import { milliers, totalDeCoutMateriel } from '../src/lib/composants-champs.mjs';
import { htmlDeLigneDAmelioration, htmlDeLigneDAmeliorationDeBouclier } from '../src/lib/armures-rendu.mjs';

const lignes = [1, 2, 3].map((niveau) => ({ niveau, cout_ro: 800 * niveau, cout_materiaux: niveau === 1 ? 0 : 1 }));
const montant = (ro) => `${milliers(ro)} RO`;

test('le cumul du +N est la somme des lignes +1 à +N', () => {
  assert.deepEqual(armures.cumulDesLignes(lignes, 2), { ro: 2400, materiaux: 1 });
  const a = armes.ameliorationCumulee(lignes, 3);
  assert.deepEqual([a.ro, a.materiaux], [4800, 2]);
});

test('R397 : la même écriture que les totaux, sur les deux forges (les deux scripts de page n’ont pas de module commun)', () => {
  for (const [ro, materiaux] of [[1550, 2], [1550, 1], [1300, 0], [0, 2], [0, 0]]) {
    for (const forge of [armes, armures]) assert.equal(forge.ecritureDuCumul({ ro, materiaux }, montant), totalDeCoutMateriel(ro, materiaux), `${ro}/${materiaux}`);
  }
});

test('chaque ligne d’armure et de bouclier a sa case cumulée, sans champ modifiable', () => {
  const a = { id: 'x', cible: 'armure', niveau: 2, cout_brut: '', effet_brut: '' };
  for (const html of [htmlDeLigneDAmelioration(a, 'CUMUL'), htmlDeLigneDAmeliorationDeBouclier({ ...a, cible: 'bouclier' }, 'CUMUL')]) {
    assert.match(html, /<td class="pamelioration__cumul" data-cout-cumule>CUMUL<\/td>/);
  }
});
