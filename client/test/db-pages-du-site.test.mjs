// Le contrôle des pages des .md contre la base (tools/db/pages_md.py check ; lot 12 du chantier « base de dev = source de vérité », R274, R278) : les .md de
// client/src/content/wiki/ sont fabriqués depuis la base du contenu fourni (npm run db:export-pages), ignorés par git ; `check --base` dit si les pages de la base
// sont celles des .md. Le dépôt ne porte plus data/rows : la base est une copie préparée d'un extrait du site de dev (test/aide-base-de-depart.mjs). `sync` n'existe
// plus (une page se crée, se change et se retire par un lot de changements sur le site de dev), et `--base` est exigé.
//   node --test test/db-pages-du-site.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FAMILLE_DES_PAGES_DU_SITE } from '../serveur/edition.mjs';
import { baseDeDepart } from './aide-base-de-depart.mjs';
import { dossierTemporaire, variablesTemporaires } from './aide-dossier-temporaire.mjs';

const racine = fileURLToPath(new URL('../../', import.meta.url));
const client = fileURLToPath(new URL('../', import.meta.url));
const sansPython = spawnSync('python3', ['--version']).error ? 'python3 absent' : false;
const pages = (...args) => spawnSync('python3', ['-I', join(racine, 'tools', 'db', 'pages_md.py'), ...args], { encoding: 'utf8' });

// Une base de départ et les pages fabriquées depuis le même contenu, une fois pour le fichier ; chaque test travaille sur une copie.
const commun = dossierTemporaire('pages-du-site');
const depart = baseDeDepart(join(commun, 'depart.db'));
const wikiDeDepart = join(commun, 'wiki');
{
  const r = spawnSync(process.execPath, ['--no-warnings', join(client, 'scripts', 'db-export-pages.mjs'), '--out', wikiDeDepart],
    { encoding: 'utf8', env: { ...process.env, ...variablesTemporaires(commun) } });
  if (r.status !== 0) throw new Error(`db:export-pages : ${r.stderr || r.stdout}`);
}

/** Une copie de la base de départ et des pages, dans un dossier supprimé à la fin du test `t`. */
function copies(t) {
  const dir = dossierTemporaire('pages-du-site', { t });
  const base = join(dir, 'travail.db');
  const wiki = join(dir, 'wiki');
  copyFileSync(depart, base);
  cpSync(wikiDeDepart, wiki, { recursive: true });
  return { dir, base, wiki, args: ['--base', base, '--wiki', wiki] };
}

const enTete = (source) => `---\ntitle: "Page créée sur le site"\naliases: []\ntags: []\nsummary: "Un résumé."\nsources: ["${source}"]\nstatus: draft\n---\n\nÀ compléter.\n`;

test('pages_md.py check : les pages fabriquées depuis la base sont celles de la base ; une page changée, ajoutée ou retirée côté .md ne l’est plus', { skip: sansPython }, (t) => {
  const { wiki, args } = copies(t);
  const ok = pages('check', ...args);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /à jour/);

  // une page de plus côté .md (« seulement en .md »)
  const nouvelle = join(wiki, 'guide', 'page-creee-sur-le-site.md');
  writeFileSync(nouvelle, enTete('Site de dev › édition du 2026-11-06'));
  const ajout = pages('check', ...args);
  assert.equal(ajout.status, 1, ajout.stdout);
  assert.match(ajout.stdout, /1 seulement en \.md/);
  assert.match(ajout.stdout, /guide\/page-creee-sur-le-site/);
  rmSync(nouvelle);
  assert.equal(pages('check', ...args).status, 0, 'retirée : à jour de nouveau');

  // une page retirée côté .md (« seulement en base »), une page dont le texte change
  const guide = join(wiki, 'guide');
  const premiere = join(guide, readdirSync(guide).filter((f) => f.endsWith('.md')).sort()[0]);
  const texte = readFileSync(premiere, 'utf8');
  writeFileSync(premiere, `${texte}\nzqx\n`);
  const change = pages('check', ...args);
  assert.equal(change.status, 1, change.stdout);
  assert.match(change.stdout, /1 page\(s\) différente\(s\)/);
  writeFileSync(premiere, texte);
  rmSync(premiere);
  const retire = pages('check', ...args);
  assert.equal(retire.status, 1, retire.stdout);
  assert.match(retire.stdout, /1 seulement en base/);
});

test('pages_md.py : une page créée sur le site a une famille pour chaque type que le service sait créer (une page du Codex : R465)', { skip: sansPython }, () => {
  const code = `import json, sys; sys.path.insert(0, sys.argv[1]); import pages_md; print(json.dumps(pages_md.FAMILLE_DES_PAGES_DU_SITE))`;
  const r = spawnSync('python3', ['-c', code, join(racine, 'tools', 'db')], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { ...FAMILLE_DES_PAGES_DU_SITE });
});

test('pages_md.py : --base est exigé, une base absente est refusée, sync n’existe plus (une page se change par un lot sur le site de dev)', { skip: sansPython }, (t) => {
  const { dir, wiki } = copies(t);
  const sansBase = pages('check', '--wiki', wiki);
  assert.equal(sansBase.status, 1, sansBase.stdout + sansBase.stderr);
  assert.match(sansBase.stdout, /--base <fichier\.db> est exigé/);
  const absente = pages('check', '--base', join(dir, 'absente.db'), '--wiki', wiki);
  assert.equal(absente.status, 1);
  assert.match(absente.stdout, /base introuvable/);
  for (const args of [['sync'], ['sync', '--base', depart], []]) {
    const r = pages(...args);
    assert.notEqual(r.status, 0, args.join(' '));
    assert.match(r.stdout + r.stderr, /usage : pages_md\.py check --base/);
  }
});

test('data/rows n’est écrit par aucun outil : tools/db/exporter.py n’existe plus', () => {
  const r = spawnSync('python3', ['-I', join(racine, 'tools', 'db', 'exporter.py'), depart], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /No such file|can't open file/);
});
