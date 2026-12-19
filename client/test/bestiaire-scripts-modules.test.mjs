// Le script de la page du bestiaire (src/scripts/bestiaire.mjs) et celui du mode modification (src/scripts/edition/bestiaire.mjs) ne partagent aucun
// module : un module atteint par les deux, le build en fait un fichier commun, que le script de la page importe — la version portable veut un seul
// fichier sans import (test/bestiaire-html.test.mjs, sur le site construit). D'où lib/bestiaire-portrait.mjs, à part de lib/bestiaire-rendu.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

/** Les modules du dépôt atteints par les imports statiques d'un fichier (lui exclu). */
function atteints(depart) {
  const vus = new Set();
  const suivre = (fichier) => {
    const code = readFileSync(fichier, 'utf8');
    for (const [, cible] of code.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+'(\.{1,2}\/[^']+)'/gm)) {
      // seuls les modules JavaScript (une feuille de style importée en ?raw n'a pas d'import à suivre)
      if (!/\.m?js$/.test(cible)) continue;
      const chemin = resolve(dirname(fichier), cible);
      if (vus.has(chemin)) continue;
      vus.add(chemin);
      suivre(chemin);
    }
  };
  suivre(depart);
  return vus;
}

test('les scripts de la page et du mode modification du bestiaire ne partagent aucun module', () => {
  const page = atteints(fileURLToPath(new URL('../src/scripts/bestiaire.mjs', import.meta.url)));
  const edition = atteints(fileURLToPath(new URL('../src/scripts/edition/bestiaire.mjs', import.meta.url)));
  assert.ok(page.size > 0);
  assert.deepEqual([...page].filter((m) => edition.has(m)), []);
});
