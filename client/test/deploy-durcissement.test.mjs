// Durcissement des conteneurs des installateurs (chantier sécurité 7, par étapes) : chaque service du docker-compose.yml livré
// ne prend aucun nouveau privilège, retire toutes les capacités et n'en rend que celles de la liste permise ici.
// Une étape suivante ne fait que resserrer ces listes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const compose = YAML.parse(readFileSync(fileURLToPath(new URL('../../deploy/installateur/docker-compose.yml', import.meta.url)), 'utf8'));

// Capacités permises par service : nginx (maître root : port 80, workers sous l'utilisateur nginx, dossiers de cache) ;
// le service (encore root : droits sur les fichiers de l'hôte, quel qu'en soit le propriétaire).
const PERMISES = {
  'maverick-center': ['CHOWN', 'SETUID', 'SETGID', 'NET_BIND_SERVICE'],
  serveur: ['CHOWN', 'DAC_OVERRIDE', 'FOWNER'],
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
