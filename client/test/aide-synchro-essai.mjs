// Le monde factice des deux synchronisations de activer.sh (fiches : R405 ; galerie : R450) : une production, un site de dev et un faux docker qui exécute en
// local, pour les tests de chemin shell (deploy-synchro-fiches.test.mjs, deploy-synchro-galerie.test.mjs).
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dossierTemporaire, variablesTemporaires } from './aide-dossier-temporaire.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';

const have = (cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0;
export const skip = (!have('bash') && 'bash indisponible') || (!have('flock') && 'flock indisponible') || (!have('timeout') && 'timeout indisponible') || false;
export const DEPOT = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPTS = join(DEPOT, 'client', 'scripts');
export const SCHEMA = join(DEPOT, 'data', 'schema.sql');
export const T0 = '2026-10-10T00:00:00Z';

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
import { appendFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const a = process.argv.slice(2);
appendFileSync(process.env.FAUX_JOURNAL, a.join(' ') + '\\n');
if (a[0] === 'image') process.exit(0);
if (a[0] !== 'run') process.exit(1);
// FAUX_PANNE=n : le n-ième lancement échoue, comme un conteneur qui ne démarre pas
if (String(readFileSync(process.env.FAUX_JOURNAL, 'utf8').split('\\n').filter((l) => l.startsWith('run ')).length) === process.env.FAUX_PANNE) process.exit(1);
const m = [];
let i = 1;
const AVEC = new Set(['--name', '--network', '--cap-drop', '--security-opt', '--user', '--pids-limit', '--cpus', '--memory', '--memory-swap', '--tmpfs', '-v']);
for (; i < a.length && a[i].startsWith('-'); i += 1) if (AVEC.has(a[i])) { if (a[i] === '-v') { const [h, c] = a[i + 1].split(':'); m.push({ h, c }); } i += 1; }
m.sort((x, y) => y.c.length - x.c.length);
const hote = (x) => { for (const v of m) if (x === v.c || x.startsWith(v.c + '/')) return v.h + x.slice(v.c.length); return x; };
const r = spawnSync(process.execPath, a.slice(i + 1).slice(1).map(hote), { encoding: 'utf8' });
process.stdout.write((r.stdout ?? '') + (r.stderr ?? ''));
process.exit(r.status ?? 1);
`;

/** Un monde minimal : une production (kit, base vivante avec 2 fiches), un site de dev (base vivante vide ou absente), un faux docker. Aucun contenu : seulement des fiches vides de contenu. */
export function monde(t, { avecKit = true, avecBaseDev = true } = {}) {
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
  if (avecKit) {
    mkdirSync(join(kit, 'client', 'serveur'), { recursive: true });
    for (const f of ['scripts/synchro-galerie.mjs', 'scripts/synchro-galerie-lib.mjs', 'serveur/galerie-tags.mjs', 'serveur/partage.mjs', 'serveur/instant.mjs', 'src/lib/biographie.mjs', 'src/lib/galerie.mjs', 'src/lib/portrait.mjs']) {
      copyFileSync(join(SCRIPTS, '..', f), join(kit, 'client', f));
    }
  }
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
  const lancer = (args, variables = {}) => {
    const p = spawnSync('bash', [join(prod, 'activer.sh'), ...args], {
      encoding: 'utf8', timeout: 120_000,
      env: {
        PATH: `${d('bin')}:${process.env.PATH}`, HOME: r, LANG: 'C.UTF-8', ...variablesTemporaires(r), MAVERICK_DIR_NORMAL: prod, MAVERICK_DIR_TEST: d('maverick-center-test'),
        MAVERICK_SAUV_DOCKER: d('bin', 'docker'), MAVERICK_ESSAI: '1', MAVERICK_ACTIVATION_UTILISATEUR: '65000:65000', FAUX_JOURNAL: d('docker.log'), ...variables,
      },
    });
    return { code: p.status, out: `${p.stdout}${p.stderr}` };
  };
  const fiches = () => { const db = new DatabaseSync(dev, { readOnly: true }); const ids = db.prepare('SELECT id FROM personnage ORDER BY id').all().map((l) => l.id); db.close(); return ids; };
  return { prod, dev, lancer, fiches, trace: d('maverick-center-test', 'db', 'synchro-fiches-prod.json'), sauvegardes: d('maverick-center-test', 'db', 'sauvegardes-synchro'), docker: () => (existsSync(d('docker.log')) ? readFileSync(d('docker.log'), 'utf8') : ''), d };
}
