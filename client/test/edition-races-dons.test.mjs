// Le tableau de dons d'une race (Drakos, Mort-vivant) quand un de ses titres est réécrit en mode modification (src/scripts/edition/races.mjs) : chaque case porte le
// nom de sa colonne (`data-label`), que le tableau affiche là où il passe sur plusieurs rangs (décision R497). Ce nom suit le titre, à l'enregistrement comme au
// chargement d'une page construite avant lui.
//   node --test test/edition-races-dons.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { races } from '../src/scripts/edition/races.mjs';
import { el, fauxDocument } from './aide-faux-dom.mjs';

test('R497 : un titre réécrit du tableau de dons donne son nom aux cases de sa colonne, et à elles seules', () => {
  const page = el('div', {});
  page.innerHTML = '<div class="race-tableau"><table><thead><tr><th>Don</th><th>Titre neuf</th><th>Bonus</th></tr></thead><tbody>'
    + '<tr><th>Un</th><td data-label="Titre ancien">1</td><td data-label="Bonus">2</td></tr><tr><th>Deux</th><td data-label="Titre ancien">3</td><td data-label="Bonus">4</td></tr>'
    + '</tbody></table></div>';
  globalThis.document = fauxDocument(page);
  globalThis.document.body.append(page);
  const noms = () => page.querySelectorAll('tbody tr').map((ligne) => ligne.children.map((c) => c.getAttribute('data-label')));
  races.ligne?.({}, 'race', { id: 'essai' }, {});
  assert.deepEqual(noms(), [[null, 'Titre ancien', 'Bonus'], [null, 'Titre ancien', 'Bonus']], 'une autre ligne de la page n’y touche pas');
  races.ligne?.({}, 'race_don_tableau_colonne', { race_id: 'essai', rang: 2 }, { libelle: 'Titre neuf' });
  assert.deepEqual(noms(), [[null, 'Titre neuf', 'Bonus'], [null, 'Titre neuf', 'Bonus']]);
});
