// La passe C de l'essai mécanique, celle de la CI (lot 12, R296 ; scripts/essai-mecanique-tests.mjs, docs/essai-mecanique-des-tests.md) : le dépôt ne porte plus le
// contenu, l'extrait du site de dev pour contenu, les exports et les migrations de données lus dans l'archive du commit d'avant la sortie (`git archive`), posée
// hors de la copie. Ces tests éprouvent l'environnement de la passe et l'archive sur un dépôt git jetable, sans lancer la suite.
//   node --test test/essai-mecanique-archives.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { archiverLesExportsEtLesMigrations, environnementDeLaPasse, PASSES_DU_SITE, SHA_ARCHIVE } from '../scripts/essai-mecanique-tests.mjs';
import { dossierDesExportsDonne } from '../../tools/sources/dossier-des-exports.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const GIT = ['-c', 'user.name=essai', '-c', 'user.email=essai@example.invalid', '-c', 'commit.gpgsign=false'];

function ecrire(dossier, fichiers) {
  for (const [chemin, texte] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), texte);
  }
}

describe('passe C : l\'environnement', () => {
  it('pose le contenu de la passe ; avec les archives, MAVERICK_SOURCES_RAW et MAVERICK_MIGRATIONS_ARCHIVEES, que dossierDesExportsDonne() suit', () => {
    const exports = resolve('/hors/de/la/copie/sources/raw');
    const migrations = resolve('/hors/de/la/copie/data/migrations');
    const env = environnementDeLaPasse('C', { archives: { exports, migrations }, base: { PATH: 'x', NODE_TEST_CONTEXT: 'child' } });
    assert.ok(env.MAVERICK_CONTENU, 'le contenu de la passe est posé');
    assert.equal(env.MAVERICK_SOURCES_RAW, exports);
    assert.equal(env.MAVERICK_MIGRATIONS_ARCHIVEES, migrations);
    assert.equal(dossierDesExportsDonne(null, env), exports);
    assert.equal(env.NODE_TEST_CONTEXT, undefined, 'la passe n\'hérite pas du contexte de node --test');
    assert.equal(env.PATH, 'x');
  });

  it('sans archives, les deux variables reçues sont retirées (aucune passe ne lit un dossier qu\'elle n\'a pas fait)', () => {
    const base = { MAVERICK_SOURCES_RAW: '/ailleurs', MAVERICK_MIGRATIONS_ARCHIVEES: '/ailleurs' };
    for (const passe of ['A', 'B', ...PASSES_DU_SITE]) {
      const env = environnementDeLaPasse(passe, { base });
      assert.equal(env.MAVERICK_SOURCES_RAW, undefined, passe);
      assert.equal(env.MAVERICK_MIGRATIONS_ARCHIVEES, undefined, passe);
    }
  });

  it('chaque passe a un contenu, aucune ne lit data/rows (il n\'existe plus) : la passe D (la CI avec data/rows) et la passe S ont disparu, C est celle de la CI', () => {
    assert.deepEqual(PASSES_DU_SITE, ['C', 'V1', 'V2', 'V3', 'V4', 'V5']);
    for (const passe of ['A', 'B', ...PASSES_DU_SITE]) assert.ok(environnementDeLaPasse(passe, { base: {} }).MAVERICK_CONTENU, passe);
    for (const passe of ['D', 'S']) assert.equal(environnementDeLaPasse(passe, { base: {} }).MAVERICK_CONTENU, undefined, passe);
  });
});

describe('passe C : l\'archive du commit d\'avant la sortie du contenu', () => {
  it('le commit est celui de la CI (ci.yml, étape « archives »)', () => {
    assert.match(SHA_ARCHIVE, /^[0-9a-f]{40}$/);
    const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
    assert.ok(ci.includes(`SHA_ARCHIVE: ${SHA_ARCHIVE}`), 'la passe lit le même commit que la CI');
  });

  it('extrait sources/raw et data/migrations du commit donné (pas de l\'arbre de travail, rien d\'autre) hors du dépôt, sans le toucher', (t) => {
    const depot = dossierTemporaire('passe-c-depot', { t });
    const destination = dossierTemporaire('passe-c-archives', { t });
    execFileSync('git', ['-C', depot, 'init', '-q']);
    execFileSync('git', ['-C', depot, 'config', 'core.autocrlf', 'false']); // l'archive garde les octets du commit sur un poste Windows
    ecrire(depot, {
      'sources/raw/doc.md': 'valide\n', 'sources/raw/classeurs/feuille.json': '{}\n', 'sources/sources.json': '{}\n',
      'data/migrations/0002-donnees.sql': 'UPDATE t SET id = id + 1;\n', 'data/migrations/0002-donnees.json': '{"textes": []}\n', 'data/schema.sql': 'CREATE TABLE t (id INTEGER);\n',
    });
    execFileSync('git', ['-C', depot, ...GIT, 'add', '-A']);
    execFileSync('git', ['-C', depot, ...GIT, 'commit', '-q', '-m', 'essai']);
    writeFileSync(join(depot, 'sources/raw/doc.md'), 'modifié, non validé\n');
    const { exports, migrations } = archiverLesExportsEtLesMigrations({ racine: depot, destination: join(destination, 'archives'), ref: 'HEAD' });
    assert.equal(exports, join(destination, 'archives', 'sources', 'raw'));
    assert.equal(migrations, join(destination, 'archives', 'data', 'migrations'));
    assert.equal(readFileSync(join(exports, 'doc.md'), 'utf8'), 'valide\n');
    assert.equal(readFileSync(join(exports, 'classeurs/feuille.json'), 'utf8'), '{}\n');
    assert.equal(readFileSync(join(migrations, '0002-donnees.json'), 'utf8'), '{"textes": []}\n');
    assert.equal(existsSync(join(destination, 'archives', 'sources', 'sources.json')), false, 'seul sources/raw est archivé');
    assert.equal(existsSync(join(destination, 'archives', 'data', 'schema.sql')), false, 'seul data/migrations est archivé');
    assert.equal(readFileSync(join(depot, 'sources/raw/doc.md'), 'utf8'), 'modifié, non validé\n', 'l\'arbre de travail n\'est pas touché');
  });

  it('un commit inconnu est une erreur claire, et l\'archive précédente est vidée', (t) => {
    const depot = dossierTemporaire('passe-c-depot-vide', { t });
    const destination = dossierTemporaire('passe-c-archives-vides', { t });
    execFileSync('git', ['-C', depot, 'init', '-q']);
    assert.throws(() => archiverLesExportsEtLesMigrations({ racine: depot, destination, ref: SHA_ARCHIVE }), /git archive/);
  });
});
