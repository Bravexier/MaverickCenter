// Le service sous un utilisateur du système (chantier sécurité 7, étape 4 ; deploy/installateur/service-droits.sh) : exécuté pour de bon avec sh, dans une instance
// factice (MAVERICK_ESSAI=1 : ni utilisateur créé ni docker lancé, l'identifiant est donné). Sans MAVERICK_SERVICE_UID dans le .env, les commandes internes ne font rien ;
// `poser` donne ses dossiers au service, ouvre secrets/ à son groupe et pose le .env ; `retour` défait tout. Les propriétaires ne se contrôlent que lorsque le test
// peut les changer (root, ou son propre identifiant).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dossierTemporaire, variablesTemporaires } from './aide-dossier-temporaire.mjs';

const SCRIPT = fileURLToPath(new URL('../../deploy/installateur/service-droits.sh', import.meta.url));
const SANS_SH = spawnSync('sh', ['-c', 'true'], { stdio: 'ignore' }).status !== 0 && 'sh indisponible';
const SKIP = SANS_SH || process.platform === 'win32';
const UID = process.getuid?.() || 12345;
const GID = process.getgid?.() || 12345;
const COMPOSE = 'services:\n  serveur:\n    user: "${MAVERICK_SERVICE_UID:-0}:${MAVERICK_SERVICE_GID:-0}"\n';
const mode = (f) => (statSync(f).mode & 0o777).toString(8);

function instance(t, { compose = COMPOSE } = {}) {
  const racine = dossierTemporaire('service-droits', { t });
  const dossier = join(racine, 'maverick-center-test');
  for (const d of ['db', 'metriques', 'maintenance', 'secrets', 'atelier/depot']) mkdirSync(join(dossier, d), { recursive: true });
  writeFileSync(join(dossier, 'db/vivante.db'), 'x');
  writeFileSync(join(dossier, 'secrets/acces.json'), '{}', { mode: 0o600 });
  chmodSync(join(dossier, 'secrets'), 0o700);
  writeFileSync(join(dossier, '.env'), 'MAVERICK_PORT=8081\nMAVERICK_EDITION=1\n');
  writeFileSync(join(dossier, 'docker-compose.yml'), compose);
  copyFileSync(SCRIPT, join(dossier, 'service-droits.sh'));
  const lancer = (...args) => {
    const r = spawnSync('sh', [join(dossier, 'service-droits.sh'), ...args], {
      encoding: 'utf8', timeout: 30_000,
      env: { PATH: process.env.PATH, LANG: 'C.UTF-8', ...variablesTemporaires(racine), MAVERICK_ESSAI: '1', MAVERICK_ESSAI_UID: String(UID), MAVERICK_ESSAI_GID: String(GID) },
    });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  return { dossier, lancer, env: () => readFileSync(join(dossier, '.env'), 'utf8') };
}

test('sans MAVERICK_SERVICE_UID, rendre et secret ne font rien et etat dit root', { skip: SKIP }, (t) => {
  const i = instance(t);
  assert.equal(i.lancer('rendre', join(i.dossier, 'db')).code, 0);
  assert.equal(i.lancer('secret', join(i.dossier, 'secrets/acces.json')).code, 0);
  assert.equal(mode(join(i.dossier, 'secrets/acces.json')), '600');
  assert.match(i.lancer('etat').out, /root/);
});

test('poser donne les dossiers au service, ouvre secrets/ à son groupe et pose le .env sans rien retirer', { skip: SKIP }, (t) => {
  const i = instance(t);
  const r = i.lancer('poser');
  assert.equal(r.code, 0, r.out);
  assert.match(i.env(), /^MAVERICK_PORT=8081$/m);
  assert.match(i.env(), /^MAVERICK_EDITION=1$/m);
  assert.match(i.env(), new RegExp(`^MAVERICK_SERVICE_UID=${UID}$`, 'm'));
  assert.match(i.env(), new RegExp(`^MAVERICK_SERVICE_GID=${GID}$`, 'm'));
  assert.equal(statSync(join(i.dossier, 'db/vivante.db')).uid, UID);
  assert.equal(statSync(join(i.dossier, 'metriques')).uid, UID);
  assert.equal(statSync(join(i.dossier, 'atelier/depot')).uid, UID);
  assert.equal(mode(join(i.dossier, 'secrets')), '750');
  assert.equal(mode(join(i.dossier, 'secrets/acces.json')), '640');
  assert.equal(mode(join(i.dossier, 'db/vivante.db')), '644', 'aucun mode de db/ n’est changé');
  assert.match(i.lancer('etat').out, new RegExp(`utilisateur ${UID}`));
  assert.equal(i.lancer('poser').code, 0, 'relançable');
});

test('rendre et secret agissent une fois l’instance migrée', { skip: SKIP }, (t) => {
  const i = instance(t);
  i.lancer('poser');
  const neuf = join(i.dossier, 'db/copie.db');
  writeFileSync(neuf, 'y');
  chmodSync(neuf, 0o600);
  assert.equal(i.lancer('rendre', join(i.dossier, 'db')).code, 0);
  assert.equal(statSync(neuf).uid, UID);
  assert.equal(mode(neuf), '600', 'propriétaire seul : le mode reste');
  const secret = join(i.dossier, 'secrets/discord.json');
  writeFileSync(secret, '{}', { mode: 0o600 });
  i.lancer('secret', secret);
  assert.equal(mode(secret), '640');
});

test('retour retire les deux variables et remet secrets/ à 700', { skip: SKIP }, (t) => {
  const i = instance(t);
  i.lancer('poser');
  const r = i.lancer('retour');
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(i.env(), /MAVERICK_SERVICE_/);
  assert.match(i.env(), /^MAVERICK_PORT=8081$/m);
  assert.equal(mode(join(i.dossier, 'secrets')), '700');
  assert.equal(mode(join(i.dossier, 'secrets/acces.json')), '600');
});

test('poser refuse un docker-compose.yml qui ne sait pas lancer le service sous un utilisateur, sans rien changer', { skip: SKIP }, (t) => {
  const i = instance(t, { compose: 'services:\n  serveur:\n    image: node\n' });
  const r = i.lancer('poser');
  assert.notEqual(r.code, 0);
  assert.doesNotMatch(i.env(), /MAVERICK_SERVICE_/);
  assert.equal(mode(join(i.dossier, 'secrets')), '700');
});
