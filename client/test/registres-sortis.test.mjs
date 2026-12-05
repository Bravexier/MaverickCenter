// Les registres de migrations de données sortis du dépôt (lot 12, R296) : test/aide-registres-sortis.mjs les lit dans test/fixtures/registres-sortis.json.
// Ils n'ont plus de fichier dans data/migrations : une lecture d'un registre non gardé échoue clairement, et rien de ce que la fixture garde ne vient d'un fichier du dépôt.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { registreDeMigration, REGISTRES_GARDES } from './aide-registres-sortis.mjs';

test('registres gardés : chaque nom est un registre de migration numérotée, et il est lu tel quel', () => {
  const noms = Object.keys(REGISTRES_GARDES);
  assert.ok(noms.length > 0);
  for (const nom of noms) {
    assert.match(nom, /^\d{4}-[a-z0-9-]+$/, nom);
    assert.equal(registreDeMigration(nom), REGISTRES_GARDES[nom], nom);
  }
});

test('un registre non gardé est une erreur claire, jamais un résultat vide', () => {
  assert.throws(() => registreDeMigration('9999-registre-d-essai-absent'), /sorti du dépôt et non gardé dans test\/fixtures\/registres-sortis\.json/);
});

test('aucun registre .json n’est revenu dans data/migrations (les migrations de données sont sorties)', () => {
  const restes = readdirSync(new URL('../../data/migrations/', import.meta.url)).filter((f) => f.endsWith('.json'));
  assert.deepEqual(restes, []);
});
