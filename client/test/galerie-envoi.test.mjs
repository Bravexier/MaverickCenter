// L'envoi des images ajoutées à la galerie, une à une (src/lib/galerie-envoi.mjs) : limite du site, refus, arrêt.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { envoyerUneAUne } from '../src/lib/galerie-envoi.mjs';

const elements = Array.from({ length: 31 }, (_, i) => i + 1);
const ok = (e) => ({ statut: 201, corps: { image: { id: e } } });

test('31 images, la 31e reçoit 429 et retry_apres 42 : attendue 42 s, renvoyée une fois, 31 réussies', async () => {
  const envois = [];
  const attentes = [];
  const avancement = [];
  const r = await envoyerUneAUne(elements, {
    envoyer: async (e) => {
      envois.push(e);
      return e === 31 && envois.filter((x) => x === 31).length === 1 ? { statut: 429, corps: {}, retry_apres: 42 } : ok(e);
    },
    attendre: async (s) => { attentes.push(s); },
    surAvancement: (n, total) => avancement.push(`${n}/${total}`),
  });
  assert.deepEqual(attentes, [42]);
  assert.equal(envois.filter((x) => x === 31).length, 2);
  assert.equal(envois.length, 32);
  assert.equal(r.reussies.length, 31);
  assert.deepEqual(r.echecs, []);
  assert.equal(r.arret, null);
  assert.equal(avancement[0], '1/31');
});

test('un 400 reste dans les échecs avec sa raison, les autres partent ; 200 « déjà là » est une réussite', async () => {
  const r = await envoyerUneAUne([1, 2, 3], {
    envoyer: async (e) => (e === 2 ? { statut: 400, corps: { erreur: 'Refusée.', problemes: ['Lien 1.'] } } : e === 3 ? { statut: 200, corps: { image: { id: 3 }, deja: true } } : ok(e)),
    attendre: async () => {},
  });
  assert.deepEqual(r.reussies.map((x) => x.element), [1, 3]);
  assert.deepEqual(r.echecs, [{ element: 2, raison: 'Refusée. Lien 1.' }]);
  assert.equal(r.arret, null);
});

test('un 403 arrête tout', async () => {
  const envois = [];
  const r = await envoyerUneAUne([1, 2, 3], {
    envoyer: async (e) => { envois.push(e); return e === 2 ? { statut: 403, corps: { erreur: 'Interdit.' } } : ok(e); },
    attendre: async () => {},
  });
  assert.deepEqual(envois, [1, 2]);
  assert.equal(r.arret, 'Interdit.');
  assert.equal(r.reussies.length, 1);
});

test('sans réponse du service (statut 0) : noté, la suite part', async () => {
  const r = await envoyerUneAUne([1, 2], { envoyer: async (e) => { if (e === 1) throw new TypeError('réseau'); return ok(e); }, attendre: async () => {} });
  assert.equal(r.echecs[0].raison, 'Le service du site ne répond pas : rien n’a été enregistré.');
  assert.equal(r.reussies.length, 1);
});
