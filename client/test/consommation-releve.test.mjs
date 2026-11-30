// Relevé de consommation (tools/consommation/releve-lib.mjs) : jetons par agent, type, modèle et skill, temps actif, coût réparti.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dossierDesTranscriptions, dureeActive, jetonsDe, PAUSE_MS, releve } from '../../tools/consommation/releve-lib.mjs';

const t0 = Date.parse('2026-11-29T10:00:00Z');
const heure = (ms) => new Date(t0 + ms).toISOString();
const msg = (id, ms, model, usage, skill) => ({
  type: 'assistant',
  timestamp: heure(ms),
  ...(skill && { attributionSkill: skill }),
  message: { id, model, usage },
});
const u = (entree, ecriture, lecture, sortie) => ({ input_tokens: entree, cache_creation_input_tokens: ecriture, cache_read_input_tokens: lecture, output_tokens: sortie });

test('jetonsDe : catégories et poids, écriture du cache 1 h plus chère que 5 min', () => {
  const j = jetonsDe({ ...u(10, 100, 1000, 20), cache_creation: { ephemeral_5m_input_tokens: 60, ephemeral_1h_input_tokens: 40 } });
  assert.deepEqual([j.entree, j.ecritureCache, j.lectureCache, j.sortie], [10, 100, 1000, 20]);
  assert.equal(j.poids, 10 + 60 * 1.25 + 40 * 2 + 1000 * 0.1 + 20 * 5);
});

test('dossierDesTranscriptions : le séparateur final du dépôt ne compte pas, sous Linux comme sous Windows', () => {
  assert.equal(dossierDesTranscriptions('/home/user/depot/'), '-home-user-depot');
  assert.equal(dossierDesTranscriptions('/home/user/depot'), '-home-user-depot');
  assert.equal(dossierDesTranscriptions('C:\\Git\\Depot\\.claude\\worktrees\\essai-1\\'), 'C--Git-Depot--claude-worktrees-essai-1');
  assert.equal(dossierDesTranscriptions('C:\\Git\\Depot'), 'C--Git-Depot');
});

test('dureeActive : les attentes de plus de 5 min ne comptent que pour 5 min', () => {
  assert.equal(dureeActive([t0, t0 + 60_000, t0 + 60_000 + 3_600_000]), 60_000 + PAUSE_MS);
  assert.equal(dureeActive([]), 0);
});

test('releve : un message compté une fois, coût réel de chaque modèle réparti au poids, par type et par skill', () => {
  const principal = [
    { type: 'user', timestamp: heure(0) },
    msg('m1', 1000, 'gros', u(1, 0, 0, 10)),
    msg('m1', 1000, 'gros', u(1, 0, 0, 10)), // même message écrit deux fois en flux : compté une fois
    msg('m2', 2000, 'gros', u(1, 0, 0, 10), 'circuit-des-demandes'),
    { type: 'cost-state', modelUsage: { gros: { costUSD: 2 }, petit: { costUSD: 1 } }, totalCostUSD: 3, totalAPIDuration: 5000 },
  ];
  const agents = [
    { id: 'a1', meta: { agentType: 'leader-technique', spawnDepth: 1 }, lignes: [msg('m3', 3000, 'petit', u(1, 0, 0, 10))] },
    { id: 'a2', meta: { agentType: 'tech-front', spawnDepth: 2, parentAgentId: 'a1' }, lignes: [msg('m4', 4000, 'petit', u(1, 0, 0, 30))] },
  ];
  const r = releve({ session: 's', principal, agents });
  assert.equal(r.agentsLances, 2);
  assert.equal(r.coutUSD, 3);
  assert.equal(r.parModele.gros.sortie, 20);
  assert.equal(r.parType['session-principale'].coutEstimeUSD, 2);
  // petit : poids 51 pour a1, 151 pour a2, sur 202
  assert.equal(r.parType['leader-technique'].coutEstimeUSD, Math.round((51 / 202) * 10000) / 10000);
  assert.equal(r.agents.find((a) => a.id === 'a2').parent, 'a1');
  assert.equal(r.agents.find((a) => a.id === 'a1').parent, 'principal');
  assert.equal(r.parSkill['circuit-des-demandes'].coutEstimeUSD, 1);
  const total = Object.values(r.parType).reduce((s, t) => s + t.coutEstimeUSD, 0);
  assert.ok(Math.abs(total - 3) < 0.001, 'la somme des types redonne le coût de la session');
});

test('releve : sans cost-state, aucun coût n’est inventé', () => {
  const r = releve({ session: 's', principal: [msg('m1', 0, 'gros', u(1, 0, 0, 1))] });
  assert.equal(r.coutUSD, null);
  assert.equal(r.parModele.gros.coutUSD, null);
  assert.equal(r.parType['session-principale'].coutEstimeUSD, 0);
});
