// Le chemin shell de la synchronisation des fiches de la production vers le site de dev (décision R405 ; deploy/installateur/activer.sh : `--synchro-fiches`, et la fin d'une
// activation réussie). Le vrai script, dans le monde factice de deploy-activer (faux docker qui exécute en local). La logique de la synchro : test/synchro-fiches.test.mjs.
//   node --test test/deploy-synchro-fiches.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dossierTemporaire, variablesTemporaires } from './aide-dossier-temporaire.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';

const have = (cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0;
const skip = (!have('bash') && 'bash indisponible') || (!have('flock') && 'flock indisponible') || (!have('timeout') && 'timeout indisponible') || false;
const DEPOT = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPTS = join(DEPOT, 'client', 'scripts');
const SCHEMA = join(DEPOT, 'data', 'schema.sql');
const T0 = '2026-10-10T00:00:00Z';

// sqlite3 (absent de certaines machines) : seulement `-readonly … ".backup '<destination>'"`, par VACUUM INTO (comme test/aide-activation.mjs)
const SQLITE3 = `#!/bin/sh
exec ${JSON.stringify(process.execPath)} --no-warnings -e '
const { DatabaseSync } = require("node:sqlite");
const a = process.argv.slice(1).filter((x, i, t) => x !== "-readonly" && x !== "-cmd" && t[i - 1] !== "-cmd");
const dest = /\\.backup .(.+).$/.exec(a[1])[1];
const db = new DatabaseSync(a[0], { readOnly: true });
db.exec("VACUUM INTO \\x27" + dest + "\\x27");
' -- "$@"
`;
// docker : `image inspect` répond oui ; `run` exécute la commande node en local, les chemins du conteneur remplacés par ceux de l'hôte (montages -v), et rend son code et sa sortie
const FAUX_DOCKER = `
import { appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const a = process.argv.slice(2);
appendFileSync(process.env.FAUX_JOURNAL, a.join(' ') + '\\n');
if (a[0] === 'image') process.exit(0);
if (a[0] !== 'run') process.exit(1);
const m = [];
let i = 1;
const AVEC = new Set(['--name', '--network', '--cap-drop', '--security-opt', '--user', '--pids-limit', '--cpus', '--memory', '--memory-swap', '-v']);
for (; i < a.length && a[i].startsWith('-'); i += 1) if (AVEC.has(a[i])) { if (a[i] === '-v') { const [h, c] = a[i + 1].split(':'); m.push({ h, c }); } i += 1; }
m.sort((x, y) => y.c.length - x.c.length);
const hote = (x) => { for (const v of m) if (x === v.c || x.startsWith(v.c + '/')) return v.h + x.slice(v.c.length); return x; };
const r = spawnSync(process.execPath, a.slice(i + 1).slice(1).map(hote), { encoding: 'utf8' });
process.stdout.write((r.stdout ?? '') + (r.stderr ?? ''));
process.exit(r.status ?? 1);
`;

/** Un monde minimal : une production (kit, base vivante avec 2 fiches), un site de dev (base vivante vide ou absente), un faux docker. Aucun contenu : seulement des fiches vides de contenu. */
function monde(t, { avecKit = true, avecBaseDev = true } = {}) {
  const r = dossierTemporaire('deploy-synchro', { t });
  const d = (...x) => join(r, ...x);
  const prod = d('maverick-center');
  const kit = join(prod, 'activation', 'kit');
  for (const x of [join(prod, 'site', '_serveur'), join(prod, 'db'), join(kit, 'client', 'scripts'), join(kit, 'data'), d('bin'), d('maverick-center-test', 'db')]) mkdirSync(x, { recursive: true });
  writeFileSync(join(prod, 'VERSION'), 'tag=v9.1\nversion=9.1.0\ncommit=local\nmode=prod\n');
  writeFileSync(join(prod, 'docker-compose.yml'), 'services: {}\n');
  writeFileSync(join(prod, 'activation-par-paquet'), '');
  for (const f of ['activer.sh', 'activation-conteneur.sh', 'gel.sh']) { copyFileSync(join(DEPOT, 'deploy', 'installateur', f), join(prod, f)); chmodSync(join(prod, f), 0o755); }
  writeFileSync(join(kit, 'kit.json'), `${JSON.stringify({ format: 'maverick-kit/1', version: '9.1.0', image: 'node:22-bookworm-slim', structure: 1, paquet: null }, null, 2)}\n`);
  writeFileSync(join(kit, 'client', 'package.json'), '{}\n');
  copyFileSync(SCHEMA, join(kit, 'data', 'schema.sql'));
  for (const f of ['fabriquer-depuis-contenu.mjs', 'poser-un-site.mjs', 'activation-controles.mjs']) writeFileSync(join(kit, 'client', 'scripts', f), '// sans objet ici\n');
  if (avecKit) for (const f of ['synchro-fiches.mjs', 'synchro-fiches-lib.mjs']) copyFileSync(join(SCRIPTS, f), join(kit, 'client', 'scripts', f));
  // synchro-fiches-lib.mjs importe src/lib/fiche-format.mjs (migration 0183 : COLONNES_DEPLACEES) ; le kit réel porte tout client/, ce faux kit n'en a que ce qu'il faut
  if (avecKit) { mkdirSync(join(kit, 'client', 'src', 'lib'), { recursive: true }); copyFileSync(join(SCRIPTS, '..', 'src', 'lib', 'fiche-format.mjs'), join(kit, 'client', 'src', 'lib', 'fiche-format.mjs')); }
  // la base de la production : deux fiches (une de joueur, un prétiré)
  const base = new DatabaseSync(join(prod, 'db', 'vivante.db'));
  base.exec(readFileSync(SCHEMA, 'utf8'));
  poserUnCompte(base, 'u1', 'Joueur', T0);
  const fiche = (id, nature, proprietaire) => base.prepare(`INSERT INTO personnage (id, nature, proprietaire_id, visibilite, nom, mode_classe, xp, alignement_loyal, alignement_chaotique, alignement_bon,
    alignement_mauvais, bourse_pp, bourse_ro, bourse_rf, ambidextrie, cree_le, modifie_le) VALUES (?, ?, ?, ?, 'N', 'mono', 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)`).run(id, nature, proprietaire, nature === 'pretire' ? 'tous' : 'privee', T0, T0);
  fiche('F1', 'joueur', 'u1');
  fiche('F2', 'pretire', null);
  base.close();
  const dev = d('maverick-center-test', 'db', 'vivante.db');
  if (avecBaseDev) { const db = new DatabaseSync(dev); db.exec(readFileSync(SCHEMA, 'utf8')); db.close(); }
  writeFileSync(d('bin', 'sqlite3'), SQLITE3);
  writeFileSync(d('bin', 'faux-docker.mjs'), FAUX_DOCKER);
  writeFileSync(d('bin', 'docker'), `#!/bin/sh\nexec "${process.execPath}" "${d('bin', 'faux-docker.mjs')}" "$@"\n`);
  chmodSync(d('bin', 'sqlite3'), 0o755);
  chmodSync(d('bin', 'docker'), 0o755);
  const lancer = (args) => {
    const p = spawnSync('bash', [join(prod, 'activer.sh'), ...args], {
      encoding: 'utf8', timeout: 120_000,
      env: {
        PATH: `${d('bin')}:${process.env.PATH}`, HOME: r, LANG: 'C.UTF-8', ...variablesTemporaires(r), MAVERICK_DIR_NORMAL: prod, MAVERICK_DIR_TEST: d('maverick-center-test'),
        MAVERICK_SAUV_DOCKER: d('bin', 'docker'), MAVERICK_ESSAI: '1', MAVERICK_ACTIVATION_UTILISATEUR: '65000:65000', FAUX_JOURNAL: d('docker.log'),
      },
    });
    return { code: p.status, out: `${p.stdout}${p.stderr}` };
  };
  const fiches = () => { const db = new DatabaseSync(dev, { readOnly: true }); const ids = db.prepare('SELECT id FROM personnage ORDER BY id').all().map((l) => l.id); db.close(); return ids; };
  return { prod, dev, lancer, fiches, trace: d('maverick-center-test', 'db', 'synchro-fiches-prod.json'), sauvegardes: d('maverick-center-test', 'db', 'sauvegardes-synchro'), docker: () => (existsSync(d('docker.log')) ? readFileSync(d('docker.log'), 'utf8') : ''), d };
}

test('--synchro-fiches --a-blanc n\'écrit rien ; --synchro-fiches copie dans un conteneur sans réseau, sauvegarde le dev, laisse la trace, n\'active rien (R405)', { skip }, (t) => {
  const m = monde(t);
  let r = m.lancer(['--synchro-fiches', '--a-blanc']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /synchronisation des fiches de la production vers le site de dev \(à blanc/);
  assert.match(r.out, /2 fiche\(s\) dans la production : 2 créée\(s\)/);
  assert.deepEqual(m.fiches(), []);
  assert.equal(existsSync(m.trace), false);
  r = m.lancer(['--synchro-fiches']);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(m.fiches(), ['F1', 'F2']);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(m.trace, 'utf8')).fiches), ['F1', 'F2']);
  assert.equal(existsSync(m.sauvegardes), true);
  assert.doesNotMatch(r.out, /== PASSEE|== REFUSEE|== RETOUR/);
  assert.equal(existsSync(join(m.prod, 'activation', 'rapport.json')), false);
  assert.equal(existsSync(join(m.prod, 'db', 'gel.json')), false);
  const lignes = m.docker().split('\n').filter((l) => l.startsWith('run '));
  assert.equal(lignes.length, 2);
  for (const option of ['--network none', '--read-only', '--cap-drop ALL', 'no-new-privileges', '/kit:ro']) assert.ok(lignes[1].includes(option), option);
  // la production n'a jamais été ouverte en direct par un autre que sqlite3 .backup : sa base n'a pas bougé
  const prod = new DatabaseSync(join(m.prod, 'db', 'vivante.db'), { readOnly: true });
  assert.equal(prod.prepare('SELECT COUNT(*) n FROM personnage').get().n, 2);
  prod.close();
});

test('sans base du site de dev : sans objet, code 0 ; kit sans le script : échec dit (code 1), rien n\'est écrit', { skip }, (t) => {
  const sans = monde(t, { avecBaseDev: false });
  let r = sans.lancer(['--synchro-fiches']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /synchronisation des fiches : sans objet/);
  assert.equal(existsSync(sans.dev), false);
  const ancien = monde(t, { avecKit: false });
  r = ancien.lancer(['--synchro-fiches']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /n'a pas client\/scripts\/synchro-fiches\.mjs/);
  assert.equal(existsSync(ancien.trace), false);
});

test('--a-blanc seul, ou avec --reprendre : usage (code 2)', { skip }, (t) => {
  const m = monde(t);
  assert.equal(m.lancer(['--a-blanc']).code, 2);
  assert.equal(m.lancer(['--synchro-fiches', '--reprendre']).code, 2);
});

test('la fin d\'une activation réussie lance la synchro après le rapport, sans jamais défaire ni bloquer l\'activation (R405)', () => {
  const script = readFileSync(join(DEPOT, 'deploy', 'installateur', 'activer.sh'), 'utf8');
  const rapport = script.lastIndexOf('ecrire_le_rapport passee');
  const appel = script.indexOf('if ! synchroniser_les_fiches; then', rapport);
  const passee = script.indexOf('dire "== PASSEE', rapport);
  assert.ok(rapport > 0 && appel > rapport && passee > appel, 'rapport, puis synchro, puis la dernière ligne PASSEE');
  const apres = script.slice(appel);
  assert.match(apres, /sudo bash \$PROD\/activer\.sh --synchro-fiches/); // la commande de relance seule est dite
  assert.doesNotMatch(apres.slice(0, passee - appel), /\b(exit|retour_automatique|refuser|impossible|ecrire_le_rapport)\b/); // un échec ne défait ni ne bloque
});
