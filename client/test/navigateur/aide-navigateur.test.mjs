// L'aide des tests dans un vrai navigateur : sans navigateur, l'erreur se lit aussitôt, au lieu d'un processus retenu par le service déjà ouvert.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('sans navigateur, ouvrirLeSite échoue et ne laisse rien ouvert : le processus se termine de lui-même', () => {
  const script = "import { ouvrirLeSite } from './aide-navigateur.mjs'; await ouvrirLeSite({ lancer: async () => { throw new Error('aucun navigateur ici'); } });";
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: fileURLToPath(new URL('.', import.meta.url)), timeout: 20_000, encoding: 'utf8' });
  assert.equal(r.status, 1, r.error ? `resté ouvert : ${r.error.message}` : r.stderr);
  assert.match(r.stderr, /aucun navigateur ici/);
});
