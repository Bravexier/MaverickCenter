// R296 : le dossier des exports des sources Google (sources/raw, sorti du dépôt au lot 12) se donne par l'option `--raw` ou par MAVERICK_SOURCES_RAW, lue par
// tools/sources/dossier-des-exports.mjs#dossierDesExportsDonne (import-gdocs, rapprocher, extraire) et tools/docs/codex.py (même règle en Python) : jamais un chemin
// du dépôt par défaut. Les registres d'orthographe des migrations de données que lit rapprocher.mjs se lisent dans data/migrations (ce qui y reste) et dans
// MAVERICK_MIGRATIONS_ARCHIVEES. Aucune valeur du contenu : seulement le choix du dossier.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { dossierDesExportsDonne, dossiersDesMigrations, MESSAGE_SANS_EXPORTS } from '../../tools/sources/dossier-des-exports.mjs';
import { registresDOrthographe } from '../../tools/sources/rapprocher.mjs';
import { environnementDeLaPasse } from '../scripts/essai-mecanique-tests.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { sansCrlf } from './aide-fins-de-ligne.mjs';

const RACINE = resolve(fileURLToPath(new URL('../../', import.meta.url)));

test('dossierDesExportsDonne : l\'option l\'emporte sur la variable, absolue ou relative au dossier de travail ; les blancs autour sont ignorés', () => {
  assert.equal(dossierDesExportsDonne('/une/archive/exports', { MAVERICK_SOURCES_RAW: '/autre' }), resolve('/une/archive/exports'));
  assert.equal(dossierDesExportsDonne(' var/sources-raw ', {}), resolve('var/sources-raw'));
  assert.equal(dossierDesExportsDonne('', { MAVERICK_SOURCES_RAW: '/via/la-variable' }), resolve('/via/la-variable'), 'une option vide cède à la variable');
  assert.equal(dossierDesExportsDonne(null, { MAVERICK_SOURCES_RAW: ' var/sources-raw ' }), resolve('var/sources-raw'));
  assert.equal(dossierDesExportsDonne(undefined, { MAVERICK_SOURCES_RAW: '/via/la-variable' }), resolve('/via/la-variable'));
});

test('dossierDesExportsDonne : ni option ni variable (ou vides), une erreur qui dit de restaurer l\'archive, jamais sources/raw du dépôt', () => {
  for (const env of [{}, { MAVERICK_SOURCES_RAW: '' }, { MAVERICK_SOURCES_RAW: '   ' }]) {
    assert.throws(() => dossierDesExportsDonne(null, env), (e) => e.message === MESSAGE_SANS_EXPORTS);
    assert.throws(() => dossierDesExportsDonne('  ', env), /sources\/raw n'est plus dans le dépôt/);
  }
  assert.match(MESSAGE_SANS_EXPORTS, /git archive [0-9a-f]{40} sources\/raw/);
});

test('dossierDesExportsDonne : lit process.env par défaut', (t) => {
  const avant = process.env.MAVERICK_SOURCES_RAW;
  t.after(() => { if (avant === undefined) delete process.env.MAVERICK_SOURCES_RAW; else process.env.MAVERICK_SOURCES_RAW = avant; });
  process.env.MAVERICK_SOURCES_RAW = '/via/process-env';
  assert.equal(dossierDesExportsDonne(), resolve('/via/process-env'));
  delete process.env.MAVERICK_SOURCES_RAW;
  assert.throws(() => dossierDesExportsDonne(), /sources\/raw n'est plus dans le dépôt/);
});

test('les outils en ligne de commande s\'arrêtent, code 2, sans dossier d\'exports (import-gdocs, extraire du Bestiaire), sans rien chercher dans le dépôt', () => {
  const env = { ...process.env };
  delete env.MAVERICK_SOURCES_RAW;
  for (const outil of ['tools/import-gdocs.mjs', 'tools/bestiaire/extraire.mjs']) {
    const r = spawnSync(process.execPath, ['--no-warnings', join(RACINE, outil)], { cwd: RACINE, env, encoding: 'utf8' });
    assert.equal(r.status, 2, outil);
    assert.match(r.stderr, /sources\/raw n'est plus dans le dépôt/, outil);
  }
});

test('tools/docs/codex.py lit le dossier de la variable (SOURCE y est rangé)', (t) => {
  const dossier = dossierTemporaire('exports', { t });
  const lire = (variable) => {
    const env = { ...process.env };
    delete env.MAVERICK_SOURCES_RAW;
    if (variable !== undefined) env.MAVERICK_SOURCES_RAW = variable;
    return sansCrlf(execFileSync('python3', ['-X', 'utf8', '-I', '-c', 'import sys; sys.path.insert(0, "tools/docs"); import codex; print(codex.EXPORTS); print(codex.SOURCE)'],
      { cwd: RACINE, env, encoding: 'utf8' })).trim().split('\n');
  };
  const [exports, source] = lire(dossier);
  assert.equal(exports, dossier);
  assert.equal(source, join(dossier, basename(source)));
  assert.match(source, /\.md$/);
});

test('tools/docs/codex.py sans dossier d\'exports (ni variable, ni --raw, ni --source) s\'arrête, code 2, en le disant', () => {
  const env = { ...process.env };
  delete env.MAVERICK_SOURCES_RAW;
  const r = spawnSync('python3', ['-X', 'utf8', '-I', 'tools/docs/codex.py', '--verifier'], { cwd: RACINE, env, encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /sources\/raw n'est plus dans le dépôt/);
});

test('dossiersDesMigrations : data/migrations, puis le dossier de MAVERICK_MIGRATIONS_ARCHIVEES s\'il est posé (les deux se lisent ensemble)', () => {
  const RESTE = join(RACINE, 'data', 'migrations');
  assert.deepEqual(dossiersDesMigrations(RACINE, {}), [RESTE]);
  assert.deepEqual(dossiersDesMigrations(RACINE, { MAVERICK_MIGRATIONS_ARCHIVEES: '  ' }), [RESTE]);
  assert.deepEqual(dossiersDesMigrations(RACINE, { MAVERICK_MIGRATIONS_ARCHIVEES: '/archive/data/migrations' }), [RESTE, resolve('/archive/data/migrations')]);
  assert.deepEqual(dossiersDesMigrations(RACINE, { MAVERICK_MIGRATIONS_ARCHIVEES: 'var/migrations' }), [RESTE, resolve('var/migrations')]);
});

test('registresDOrthographe : lit ensemble ce qui reste et l\'archive, sans doublon (même nom = même registre, le premier), triés par nom, hors registres', (t) => {
  const reste = dossierTemporaire('migrations-restantes', { t });
  const archive = dossierTemporaire('migrations-archivees', { t });
  const registre = (marque) => JSON.stringify({ corrections: [{ table: 't', col: 'c', id: marque, avant: 'a', apres: 'b' }] });
  writeFileSync(join(reste, '0006-reste.json'), registre('reste-0006'));
  writeFileSync(join(reste, '0003-meme-nom.json'), registre('reste-0003'));
  writeFileSync(join(reste, '0007-pas-un-registre.json'), JSON.stringify({ textes: [{ avant: 'a', apres: 'b' }] }));
  writeFileSync(join(reste, '0008.sql'), 'SELECT 1;');
  writeFileSync(join(archive, '0003-meme-nom.json'), registre('archive-0003'));
  writeFileSync(join(archive, '0005-archive.json'), registre('archive-0005'));
  const ids = (dossiers) => registresDOrthographe(dossiers).map((cs) => cs[0].id);
  assert.deepEqual(ids([reste]), ['reste-0003', 'reste-0006']);
  assert.deepEqual(ids([reste, archive]), ['reste-0003', 'archive-0005', 'reste-0006']);
  assert.deepEqual(ids([join(reste, 'absent'), archive]), ['archive-0003', 'archive-0005'], 'un dossier absent (data/migrations le jour J) est ignoré');
});

test('passe C : MAVERICK_MIGRATIONS_ARCHIVEES posée avec l\'archive des migrations, retirée sans archive', () => {
  const base = { MAVERICK_MIGRATIONS_ARCHIVEES: '/ailleurs' };
  const archives = { exports: '/hors/copie/sources/raw', migrations: '/hors/copie/data/migrations' };
  assert.equal(environnementDeLaPasse('C', { archives, base }).MAVERICK_MIGRATIONS_ARCHIVEES, '/hors/copie/data/migrations');
  assert.equal(environnementDeLaPasse('C', { base }).MAVERICK_MIGRATIONS_ARCHIVEES, undefined);
});
