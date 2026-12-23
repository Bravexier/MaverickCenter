// La suite de tests de la CI, coupée en lots parallèles (.github/workflows/ci.yml ; docs/flux-git.md, « Durée de la CI : la suite en lots ») :
// le job « tests » lance `npm test` en n lots (`node --test --test-shard=i/n`, une matrice), le job « site » construit le site et le contrôle en même
// temps, et le job « client » — le check requis des règles de branches — ne fait que constater leur résultat. Ce qui est épinglé ici : les lots font
// la suite entière, une fois (aucun test ne sort de la CI en silence) ; la commande d'un lot reste celle de `npm test` ; le check requis garde son
// nom et n'est jamais sauté (un job sauté compte pour vert). Les contrôles du job site : test/mise-a-jour-github.test.mjs ; la simulation :
// test/mise-a-jour-simulation.test.mjs. Épinglés aussi : les runs que la CI ne refait pas (commit de version du bot, commit dépassé d'une PR) et la livraison,
// dont les tests sont coupés comme ceux de la CI (livraison-installateur.yml).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { CHECKS_REQUIS, NPM_TEST_EN_LOTS } from '../scripts/mise-a-jour-github.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const ci = YAML.parse(lire('../../.github/workflows/ci.yml'));
const { jobs } = ci;
const livraison = YAML.parse(lire('../../.github/workflows/livraison.yml'));
const installateur = YAML.parse(lire('../../.github/workflows/livraison-installateur.yml'));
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
  const apresLeContenu = jobs.tests.steps.slice(jobs.tests.steps.findIndex((s) => s.id === 'archives') + 1); // « archives » : les exports et les registres sortis du dépôt (lot 12)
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

test('le job navigateur (essai) : même installation et même contenu que le job site, aucun autre secret, hors du check requis', () => {
  const { navigateur } = jobs;
  const contenu = navigateur.steps.findIndex((s) => s.id === 'contenu');
  assert.deepEqual(navigateur.steps.slice(0, contenu + 1), jobs.site.steps.slice(0, jobs.site.steps.findIndex((s) => s.id === 'contenu') + 1));
  assert.deepEqual(navigateur.steps.slice(contenu + 1), ['npm run build', 'npm ci --prefix test/navigateur', 'npm run test:navigateur'].map((run) => ({ run })));
  for (const cle of ['needs', 'runs-on', 'defaults']) assert.deepEqual(navigateur[cle], jobs.site[cle], cle);
  assert.ok(navigateur['timeout-minutes'] > 0, 'job borné');
  assert.ok(!CHECKS_REQUIS.includes('navigateur') && !jobs.client.needs.includes('navigateur'), 'un essai ne bloque aucune fusion');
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

test('le push du commit de version du bot (les deux fichiers que poserVersion écrit) ne lance rien ; une PR lance toujours tout', () => {
  assert.deepEqual(ci.on.push, { branches: ['master', 'dev'], 'paths-ignore': ['client/package.json', 'client/package-lock.json'] });
  assert.equal(ci.on.pull_request, null, 'aucun filtre : la PR dev → master a pour tête un commit du bot et attend ses checks requis');
  // un `if` de job qui regarderait le commit sauterait un check requis, et un check sauté compte pour vert
  for (const [nom, job] of Object.entries(jobs)) assert.doesNotMatch(String(job.if ?? ''), /head_commit/, nom);
});

test('seul un nouveau commit poussé sur une PR annule le run précédent : ni push, ni nuit, ni PR rouverte', () => {
  assert.deepEqual(ci.concurrency, {
    group: 'ci-${{ github.event.pull_request.number || github.run_id }}', // hors PR : un groupe par run, jamais d'attente ni d'annulation
    'cancel-in-progress': "${{ github.event.action == 'synchronize' }}", // une PR rouverte garde son commit : un run annulé y laisserait un check client rouge
  });
});

test('livraison : chaque installateur passe ses tests dans les mêmes lots que la CI, sur le commit livré, avant sa publication', () => {
  const { tests, publication } = installateur.jobs;
  assert.deepEqual(Object.keys(installateur.jobs), ['extrait-du-site-de-dev', 'tests', 'publication']);
  assert.deepEqual(tests.strategy, { 'fail-fast': false, matrix: { lot: LOTS } });
  assert.deepEqual([tests.steps.at(-1).run, tests.steps.at(-1).env, tests.steps.at(-1)['working-directory']], [NPM_TEST_EN_LOTS, { LOT: '${{ matrix.lot }}' }, 'client']);
  assert.ok(tests.steps.some((s) => s.run === 'npm ci'));
  for (const job of [tests, publication]) {
    assert.equal(job.steps[0].with.ref, '${{ inputs.sha }}');
    // seules les étapes du contenu (lot 10, R278) tombent sans faire tomber le job : leur échec est le repli annoncé
    assert.ok(job.steps.every((s) => s['continue-on-error'] === undefined || ['telechargement', 'dechiffrement'].includes(s.id)));
  }
  assert.equal(publication.needs, 'tests');
  assert.equal(publication.if, "${{ !cancelled() && needs.tests.result == 'success' }}", 'aucune publication sans tous les lots verts');
  assert.ok(publication.steps.some((s) => s.run === 'npm ci'), 'les node_modules du kit');
});

test('livraison : un appel par installateur (un lot rouge de dev ne retient pas un hotfix de production), même si le job version échoue ensuite', () => {
  const appel = livraison.jobs.installateur;
  assert.equal(appel.uses, './.github/workflows/livraison-installateur.yml');
  assert.equal(appel.strategy['fail-fast'], false);
  assert.match(appel.if, /^always\(\) && /);
  assert.equal(installateur.jobs['extrait-du-site-de-dev'].if, '${{ !cancelled() }}', 'un échec du job version ne saute pas l’extrait, donc les tests qui en dépendent');
  const entrees = installateur.on.workflow_call.inputs;
  assert.deepEqual(Object.keys(appel.with).sort(), Object.keys(entrees).sort());
  for (const nom of ['mode', 'tag', 'version', 'sha', 'type']) {
    assert.equal(appel.with[nom], `\${{ matrix.livraison.${nom} }}`);
    assert.equal(entrees[nom].required, true);
  }
});

test('livraison : les tests lisent l’extrait du site de dev comme ceux de la CI (job porteur de la clé, étapes du contenu identiques, extrait obligatoire), pour les deux installateurs', () => {
  const extrait = installateur.jobs['extrait-du-site-de-dev'];
  assert.equal(installateur.jobs.tests.needs, 'extrait-du-site-de-dev');
  assert.ok(!installateur.jobs.tests.if, 'sans l’extrait, les tests sont sautés (pas de repli) : la publication ne part pas');
  const jusquAuContenu = (job) => job.steps.slice(job.steps.findIndex((s) => s.id === 'telechargement'), job.steps.findIndex((s) => s.id === 'archives') + 1);
  assert.deepEqual(jusquAuContenu(installateur.jobs.tests), jusquAuContenu(jobs.tests));
  assert.equal(livraison.jobs.installateur.secrets, 'inherit', 'les deux secrets du contenu arrivent au workflow appelé');
  assert.deepEqual(extrait.outputs, jobs['extrait-du-site-de-dev'].outputs);
  assert.equal(extrait['timeout-minutes'], jobs['extrait-du-site-de-dev']['timeout-minutes']);
  const [etapeCi, etapeLivraison] = [jobs['extrait-du-site-de-dev'], extrait].map((j) => j.steps.find((s) => s.id === 'extrait'));
  assert.deepEqual(etapeLivraison.env.MAVERICK_EXTRAIT_CLE, etapeCi.env.MAVERICK_EXTRAIT_CLE);
  assert.equal(etapeLivraison.run, etapeCi.run, 'la même étape que ci.yml : aucune exception pour la production (le dépôt ne porte plus de contenu)');
  // le secret de chiffrement ne va qu'au job de l'extrait et à l'étape de déchiffrement ; la publication (build, kit) n'en reçoit aucun
  assert.doesNotMatch(JSON.stringify(installateur.jobs.publication), /secrets\.MAVERICK/);
});
