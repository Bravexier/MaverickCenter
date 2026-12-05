// La liste de ce qui est sorti du dépôt au lot 12 (scripts/lister-ce-qui-sort.mjs et scripts/inventaire-sortie-du-contenu-lib.mjs ; R296), que lit
// deploy/archivage-du-contenu/archiver.sh : le classement des migrations (sans DDL = données, un registre suit sa migration, les mixtes à part), les catégories, la lecture
// d'un commit. Un petit arbre git jetable, sans rien du dépôt réel : le test ne dépend d'aucune valeur du contenu.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { classerLesMigrations, IDS_QUI_SORTENT, listerCeQuiSort, listerLesFichiersDuCommit } from '../scripts/inventaire-sortie-du-contenu-lib.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'lister-ce-qui-sort.mjs');

const STRUCTURE = 'CREATE TABLE t (id INTEGER PRIMARY KEY) STRICT;\n';
const DONNEES = 'UPDATE t SET id = id + 1 WHERE id = 1;\nINSERT INTO t (id) VALUES (7);\n';
const MIXTE = 'CREATE TABLE u (id INTEGER PRIMARY KEY) STRICT;\nINSERT INTO u (id) VALUES (3);\n';

const FICHIERS = {
  'data/rows/une_table.sql': 'INSERT INTO une_table VALUES (1);\n',
  'data/rows/VERSION': '1\n',
  'data/migrations/0001-structure.sql': STRUCTURE,
  'data/migrations/0001-structure.json': '{}\n',
  'data/migrations/0002-donnees.sql': DONNEES,
  'data/migrations/0002-donnees.json': '{"textes": []}\n',
  'data/migrations/0003-mixte.sql': MIXTE,
  'data/migrations/0003-mixte.json': '{}\n',
  'sources/raw/doc.md': '# un export\n',
  'sources/raw/classeurs/feuille.json': '{}\n',
  'sources/sources.json': '{}\n',
  'sources/tipeee/bienvenue.json': '{}\n',
  'client/src/lib/propre.mjs': 'export const x = 1;\n',
};
const SORTENT = {
  rows: ['data/rows/VERSION', 'data/rows/une_table.sql'],
  migrations_donnees: ['data/migrations/0002-donnees.json', 'data/migrations/0002-donnees.sql'],
  sources_raw: ['sources/raw/classeurs/feuille.json', 'sources/raw/doc.md'],
};

const git = (dossier, ...args) => execFileSync('git', ['-C', dossier, '-c', 'user.name=essai', '-c', 'user.email=essai@example.invalid', '-c', 'commit.gpgsign=false', ...args], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
function poser(dossier, fichiers) {
  for (const [chemin, texte] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), texte);
  }
  git(dossier, 'add', '-A');
}
const chemins = (liste) => liste.map((f) => f.chemin).sort();

describe('ce qui sort du dépôt (lot 12) : la liste lue par l\'archiveur', () => {
  let racine;
  before(() => {
    racine = dossierTemporaire('lister-ce-qui-sort');
    git(racine, 'init', '-q');
    poser(racine, FICHIERS);
  });

  it('classe les migrations par nature : sans DDL = données, un registre suit sa migration, une migration avec DDL et données est notée mixte', () => {
    const textes = new Map([
      ['data/migrations/0001-structure.sql', STRUCTURE], ['data/migrations/0002-donnees.sql', DONNEES], ['data/migrations/0003-mixte.sql', MIXTE],
    ]);
    const c = classerLesMigrations(textes, [...Object.keys(FICHIERS).filter((x) => x.startsWith('data/migrations/')), 'data/migrations/0009-orphelin.json']);
    assert.equal(c.get('data/migrations/0001-structure.sql').nature, 'structure');
    assert.equal(c.get('data/migrations/0001-structure.json').nature, 'structure');
    assert.equal(c.get('data/migrations/0002-donnees.sql').nature, 'donnees');
    assert.equal(c.get('data/migrations/0002-donnees.json').nature, 'donnees');
    assert.equal(c.get('data/migrations/0003-mixte.sql').nature, 'structure');
    assert.equal(c.get('data/migrations/0003-mixte.sql').avecDonnees, true, 'DDL et données mêlés : notée, jamais comptée avec les données');
    assert.equal(c.get('data/migrations/0003-mixte.json').avecDonnees, true);
    assert.equal(c.get('data/migrations/0009-orphelin.json').nature, 'donnees', 'un registre sans migration du même nom : données');
    assert.equal(c.get('data/migrations/0001-structure.sql').registre, false);
    assert.equal(c.get('data/migrations/0001-structure.json').registre, true);
  });

  it('range les fichiers suivis par catégorie ; les mixtes à part, la structure, le manifeste, le code restent hors liste', () => {
    const liste = listerCeQuiSort({ racine });
    assert.deepEqual(IDS_QUI_SORTENT, ['rows', 'migrations_donnees', 'sources_raw']);
    for (const [id, attendus] of Object.entries(SORTENT)) assert.deepEqual(chemins(liste[id]), attendus, id);
    assert.deepEqual(chemins(liste.migrations_mixtes), ['data/migrations/0003-mixte.json', 'data/migrations/0003-mixte.sql']);
    assert.ok(liste.rows.every((f) => f.octets === Buffer.byteLength(FICHIERS[f.chemin])), 'les octets sont ceux du fichier');
    assert.deepEqual(Object.keys(liste).sort(), [...IDS_QUI_SORTENT, 'migrations_mixtes'].sort());
  });

  it('lit un commit, jamais l\'arbre de travail', () => {
    git(racine, 'commit', '-q', '-m', 'état d\'avant');
    git(racine, 'rm', '-q', '-r', 'data/rows');
    writeFileSync(join(racine, 'sources/raw/nouveau.md'), 'pas dans le commit\n');
    const duCommit = listerCeQuiSort({ racine, ref: 'HEAD' });
    assert.deepEqual(chemins(duCommit.rows), SORTENT.rows, 'le commit a encore les lignes');
    assert.deepEqual(chemins(duCommit.sources_raw), SORTENT.sources_raw, 'un fichier non validé n\'y est pas');
    assert.deepEqual(chemins(listerLesFichiersDuCommit(racine, 'HEAD')).filter((c) => c.startsWith('data/rows/')), SORTENT.rows);
    assert.deepEqual(listerCeQuiSort({ racine }).rows, [], 'l\'arbre suivi n\'a plus les lignes');
    assert.throws(() => listerCeQuiSort({ racine: join(racine, 'absent') }), /dépôt git/);
  });

  it('la commande écrit une ligne par fichier « catégorie, chemin, octets », les mixtes seulement sur demande', () => {
    const lister = (...args) => spawnSync(process.execPath, ['--no-warnings', SCRIPT, '--racine', racine, '--ref', 'HEAD', ...args], { encoding: 'utf8' });
    const sans = lister();
    assert.equal(sans.status, 0, sans.stderr);
    const lignes = sans.stdout.trim().split('\n').map((l) => l.split('\t'));
    assert.deepEqual(lignes.map(([id, chemin]) => `${id} ${chemin}`).sort(), Object.entries(SORTENT).flatMap(([id, cs]) => cs.map((c) => `${id} ${c}`)).sort());
    assert.ok(lignes.every(([, chemin, octets]) => Number(octets) === Buffer.byteLength(FICHIERS[chemin])));
    const avec = lister('--avec-mixtes');
    assert.ok(avec.stdout.includes('migrations_mixtes\tdata/migrations/0003-mixte.sql\t'));
    const refus = lister('--inconnue');
    assert.equal(refus.status, 2);
  });
});
