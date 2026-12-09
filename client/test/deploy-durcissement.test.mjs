// Durcissement des conteneurs des installateurs (chantier sécurité 7, par étapes) : chaque service du docker-compose.yml livré
// ne prend aucun nouveau privilège, retire toutes les capacités et n'en rend que celles de la liste permise ici.
// Une étape suivante ne fait que resserrer ces listes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const compose = YAML.parse(readFileSync(fileURLToPath(new URL('../../deploy/installateur/docker-compose.yml', import.meta.url)), 'utf8'));

// Capacités permises par service : aucune (nginx : étape 2 ; le service : étape 4, utilisateur du système).
const PERMISES = {
  'maverick-center': [],
  serveur: [],
};

test('les deux services du compose livré sont durcis : aucun nouveau privilège, toutes les capacités retirées sauf les permises', () => {
  assert.deepEqual(Object.keys(compose.services).sort(), Object.keys(PERMISES).sort(), 'un service de plus ou de moins : le durcir et le lister ici');
  for (const [nom, service] of Object.entries(compose.services)) {
    assert.ok((service.security_opt || []).includes('no-new-privileges:true'), `${nom} : no-new-privileges`);
    assert.deepEqual(service.cap_drop, ['ALL'], `${nom} : cap_drop ALL`);
    for (const cap of service.cap_add || []) assert.ok(PERMISES[nom].includes(cap), `${nom} : capacité ${cap} non permise`);
    assert.ok(!service.privileged, `${nom} : jamais privileged`);
  }
});

test('nginx tourne sans root, en lecture seule, avec son cache, son pid et /tmp en mémoire (étape 2)', () => {
  const nginx = compose.services['maverick-center'];
  assert.equal(nginx.user, '101:101');
  assert.equal(nginx.read_only, true);
  assert.equal(String(nginx.sysctls['net.ipv4.ip_unprivileged_port_start']), '0', 'port 80 sans capacité');
  const montes = (nginx.tmpfs || []).map((t) => t.split(':')[0]).sort();
  assert.deepEqual(montes, ['/tmp', '/var/cache/nginx', '/var/run']);
});

test('l’installateur laisse nginx.conf lisible par nginx, qui ne tourne plus en root (étape 2)', () => {
  const installateur = readFileSync(fileURLToPath(new URL('../../deploy/installateur/installateur.sh', import.meta.url)), 'utf8');
  const lignes = installateur.split('\n').filter((l) => !l.trim().startsWith('#'));
  assert.ok(lignes.some((l) => /chmod a\+r "\$DOSSIER\/nginx\.conf"/.test(l)), 'chmod a+r de nginx.conf après sa pose');
});

test('le service tourne sur un système de fichiers en lecture seule, /tmp en mémoire (étape 3)', () => {
  const serveur = compose.services.serveur;
  assert.equal(serveur.read_only, true);
  assert.deepEqual((serveur.tmpfs || []).map((t) => t.split(':')[0]), ['/tmp']);
  // Les paquets et les paramètres communs (R358) ne sont en écriture que sur le site de dev, par leur variable d'option ; en lecture seule par défaut.
  const optionnels = /\$\{MAVERICK_(PAQUETS|PARAMETRES)_OPTION/;
  const enEcriture = serveur.volumes.filter((v) => !/:ro$/.test(v) && !optionnels.test(v)).map((v) => v.split(':').at(-1));
  assert.deepEqual(enEcriture.sort(), ['/db', '/maintenance', '/metriques'], 'seuls ces volumes restent en écriture');
  assert.ok(serveur.volumes.some((v) => /:\/parametres\$\{MAVERICK_PARAMETRES_OPTION-:ro\}$/.test(v)), 'paramètres communs : lecture seule par défaut');
});

test('le service tourne sous l’utilisateur du .env, root tant qu’il n’y est pas (étape 4)', () => {
  const serveur = compose.services.serveur;
  assert.equal(serveur.user, '${MAVERICK_SERVICE_UID:-0}:${MAVERICK_SERVICE_GID:-0}', 'défaut root : une instance non migrée ne casse pas');
  assert.equal(serveur.cap_add, undefined, 'aucune capacité de plus');
});
