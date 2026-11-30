// La suite de tests de la CI, coupée en lots parallèles (.github/workflows/ci.yml ; docs/flux-git.md, « Durée de la CI : la suite en lots ») :
// le job « tests » lance `npm test` en n lots (`node --test --test-shard=i/n`, une matrice), le job « site » construit le site et le contrôle en même
// temps, et le job « client » — le check requis des règles de branches — ne fait que constater leur résultat. Ce qui est épinglé ici : les lots font
// la suite entière, une fois (aucun test ne sort de la CI en silence) ; la commande d'un lot reste celle de `npm test` ; le check requis garde son
// nom et n'est jamais sauté (un job sauté compte pour vert). Les contrôles du job site : test/mise-a-jour-github.test.mjs ; la simulation :
// test/mise-a-jour-simulation.test.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { CHECKS_REQUIS, NPM_TEST_EN_LOTS } from '../scripts/mise-a-jour-github.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const { jobs } = YAML.parse(lire('../../.github/workflows/ci.yml'));
const paquet = JSON.parse(lire('../package.json'));
const LOTS = jobs.tests.strategy.matrix.lot;

test('la commande d’un lot est celle de npm test : son pretest, puis sa commande avec --test-shard avant le motif', () => {
  assert.ok(paquet.scripts.pretest, 'npm test fabrique d’abord les pages (pretest)');
  assert.equal(paquet.scripts.posttest, undefined, 'rien après : un posttest serait à reprendre dans la commande d’un lot');
  assert.match(paquet.scripts.test, /^node --test "/, 'node --test suivi du motif des fichiers');
  assert.equal(NPM_TEST_EN_LOTS, `npm run pretest && ${paquet.scripts.test.replace('node --test ', 'node --test --test-shard="$LOT" ')}`);
});

test('le job tests : une matrice de n lots « i/n » complète, sans fail-fast, dont la seule commande après le contenu est celle d’un lot', () => {
  const n = LOTS.length;
  assert.ok(n >= 2, 'au moins deux lots');
  assert.deepEqual(LOTS, Array.from({ length: n }, (_, i) => `${i + 1}/${n}`), 'chaque i de 1 à n, une fois, pour le même n');
  assert.deepEqual(Object.keys(jobs.tests.strategy.matrix), ['lot']);
  assert.equal(jobs.tests.strategy['fail-fast'], false, 'un lot rouge n’arrête pas les autres : tous les tests en échec se lisent au même run');
  const apresLeContenu = jobs.tests.steps.slice(jobs.tests.steps.findIndex((s) => s.id === 'contenu') + 1);
  assert.deepEqual(apresLeContenu, [{ env: { LOT: '${{ matrix.lot }}' }, run: NPM_TEST_EN_LOTS }]);
});

test('les n lots de node --test font la suite entière, chaque fichier une fois ; placée après le motif, l’option serait ignorée', () => {
  const dossier = dossierTemporaire('ci-lots');
  mkdirSync(join(dossier, 'test'));
  const fichiers = Array.from({ length: 2 * LOTS.length + 3 }, (_, i) => `f${String(i).padStart(2, '0')}`);
  for (const f of fichiers) writeFileSync(join(dossier, 'test', `${f}.test.mjs`), `import { test } from 'node:test';\ntest('${f}', () => {});\n`);
  const { NODE_TEST_CONTEXT, ...env } = process.env; // un node --test à part entière, pas un enfant du lanceur en cours
  const motif = /"([^"]+)"$/.exec(paquet.scripts.test)[1];
  const lances = (...args) => {
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...args], { cwd: dossier, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    return [...r.stdout.matchAll(/^ok \d+ - (\S+)/gm)].map((m) => m[1]);
  };
  const parLot = LOTS.map((lot) => lances(`--test-shard=${lot}`, motif));
  assert.deepEqual(parLot.flat().sort(), fichiers, 'tous les fichiers, chacun dans un seul lot');
  assert.ok(parLot.every((l) => l.length >= 2), 'des lots de taille voisine (distribution à tour de rôle)');
  assert.deepEqual(lances(motif, `--test-shard=${LOTS[0]}`).sort(), fichiers, 'après le motif : toute la suite dans chaque lot (d’où l’ordre de NPM_TEST_EN_LOTS)');
});

test('le job site : mêmes conditions, même installation et même contenu que le job tests, sans matrice', () => {
  const jusquAuContenu = (job) => job.steps.slice(0, job.steps.findIndex((s) => s.id === 'contenu') + 1);
  assert.ok(jusquAuContenu(jobs.tests).length > 4, 'installation et contenu trouvés');
  assert.deepEqual(jusquAuContenu(jobs.site), jusquAuContenu(jobs.tests));
  for (const cle of ['needs', 'if', 'runs-on', 'defaults']) assert.deepEqual(jobs.site[cle], jobs.tests[cle], cle);
  assert.equal(jobs.site.strategy, undefined);
});

test('le check requis client : un job au nom fixe (ni matrice ni name), jamais sauté, vert seulement si tests et site le sont', () => {
  const { client } = jobs;
  assert.ok(CHECKS_REQUIS.includes('client'));
  // un check requis d'un job en matrice s'appellerait « nom (valeur) » : aucun job requis de ci.yml n'en a
  for (const nom of CHECKS_REQUIS.filter((c) => jobs[c])) assert.deepEqual([jobs[nom].strategy, jobs[nom].name], [undefined, undefined], nom);
  assert.deepEqual(client.needs, ['tests', 'site']);
  // always() : avec !cancelled() ou sans condition, un run annulé ou un lot rouge SAUTERAIT ce job, et un job sauté compte pour vert dans un check requis
  assert.equal(client.if, '${{ always() }}');
  assert.ok(client['timeout-minutes'] > 0, 'job borné');
  assert.equal(client.steps.length, 1);
  const [etape] = client.steps;
  assert.deepEqual(etape.env, { TESTS: '${{ needs.tests.result }}', SITE: '${{ needs.site.result }}' });
  assert.doesNotMatch(etape.run, /\$\{\{/, 'les résultats passent par l’environnement');
  const code = (TESTS, SITE) => spawnSync('sh', ['-e', '-c', etape.run], { env: { PATH: process.env.PATH, TESTS, SITE }, encoding: 'utf8' }).status;
  assert.equal(code('success', 'success'), 0);
  for (const autre of ['failure', 'cancelled', 'skipped', '']) {
    assert.notEqual(code(autre, 'success'), 0, `tests ${autre || 'vide'}`);
    assert.notEqual(code('success', autre), 0, `site ${autre || 'vide'}`);
  }
});
