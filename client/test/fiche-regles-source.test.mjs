// D'où la page /fiche/ prend ses règles (R367, chantier 14 : lib/fiche-regles-source.mjs) : la route du service d'abord (base vivante, à jour d'une valeur du
// moteur modifiée sur le site de dev), le document statique du build sinon (version portable, production sans service, hors ligne, route absente ou en erreur,
// réponse qui n'est pas du JSON de règles).
//   node --test test/fiche-regles-source.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chargerLesReglesDeLaFiche, sontDesReglesDeFiche } from '../src/lib/fiche-regles-source.mjs';

const REGLES_DU_SERVICE = { niveaux: [{ niveau: 1 }], origine: 'service' };
const REGLES_DU_BUILD = { niveaux: [{ niveau: 1 }], origine: 'build' };

/** Un `fetch` d'essai : adresse → réponse (statut + corps JSON, ou un texte, ou une erreur réseau). */
function faux(table) {
  const demandes = [];
  const fetch = async (adresse) => {
    demandes.push(adresse);
    const r = table[adresse];
    if (r instanceof Error) throw r;
    if (!r) return { ok: false, status: 404, json: async () => { throw new Error('pas du JSON'); } };
    return { ok: r.statut === undefined || r.statut < 400, status: r.statut ?? 200, json: async () => (typeof r.corps === 'string' ? JSON.parse(r.corps) : r.corps) };
  };
  return { fetch, demandes };
}
const o = (fetch) => ({ api: '/api/', statique: '/fiche/regles.json', fetch });

test('la route du service est lue d’abord, et suffit', async () => {
  const { fetch, demandes } = faux({ '/api/fiche/regles/': { corps: REGLES_DU_SERVICE }, '/fiche/regles.json': { corps: REGLES_DU_BUILD } });
  const r = await chargerLesReglesDeLaFiche(o(fetch));
  assert.equal(r.origine, 'service');
  assert.deepEqual(r.regles, REGLES_DU_SERVICE);
  assert.deepEqual(demandes, ['/api/fiche/regles/']);
});

for (const [cas, route] of [
  ['route absente (hébergement statique : 404)', undefined],
  ['service en erreur (503)', { statut: 503, corps: { erreur: 'indisponible' } }],
  ['service arrêté (erreur réseau)', new Error('fetch failed')],
  ['réponse qui n’est pas du JSON', { corps: '<html>' }],
  ['JSON d’une autre forme (une erreur, pas des règles)', { corps: { erreur: 'x' } }],
  ['règles sans niveaux', { corps: { niveaux: [] } }],
]) {
  test(`repli sur le document statique : ${cas}`, async () => {
    const { fetch, demandes } = faux({ '/api/fiche/regles/': route, '/fiche/regles.json': { corps: REGLES_DU_BUILD } });
    const r = await chargerLesReglesDeLaFiche(o(fetch));
    assert.equal(r.origine, 'statique');
    assert.deepEqual(r.regles, REGLES_DU_BUILD);
    assert.deepEqual(demandes, ['/api/fiche/regles/', '/fiche/regles.json']);
  });
}

test('sans adresse d’API, seul le document statique est lu ; s’il manque aussi, l’erreur remonte', async () => {
  const { fetch, demandes } = faux({ '/fiche/regles.json': { corps: REGLES_DU_BUILD } });
  assert.equal((await chargerLesReglesDeLaFiche({ api: '', statique: '/fiche/regles.json', fetch })).origine, 'statique');
  assert.deepEqual(demandes, ['/fiche/regles.json']);
  await assert.rejects(chargerLesReglesDeLaFiche(o(faux({}).fetch)), /HTTP 404/);
});

test('sontDesReglesDeFiche : un objet qui porte des niveaux', () => {
  assert.ok(sontDesReglesDeFiche(REGLES_DU_BUILD));
  for (const x of [null, undefined, [], 'x', 3, {}, { niveaux: 'x' }, { niveaux: [] }]) assert.equal(sontDesReglesDeFiche(x), false);
});

test('le script de la page passe par ce module, et aucun autre script ne l’importe (site-version-portable)', () => {
  const fiche = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
  assert.match(fiche, /chargerLesReglesDeLaFiche\(\{ api: API, statique: racine\.dataset\.regles \}\)/);
  assert.doesNotMatch(fiche, /fetch\(racine\.dataset\.regles\)/, 'plus de lecture directe du document statique');
  const scripts = new URL('../src/scripts/', import.meta.url);
  for (const f of ['personnages.mjs', 'edition.mjs']) assert.doesNotMatch(readFileSync(new URL(f, scripts), 'utf8'), /fiche-regles-source/);
});
