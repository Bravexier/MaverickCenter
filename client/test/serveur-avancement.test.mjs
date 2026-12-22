// La barre de progression d'une mise à jour et de sa simulation (serveur/avancement.mjs) : les étapes viennent du run GitHub, la part d'une étape en
// cours de sa durée habituelle ; elle n'est jamais montrée finie avant que GitHub le dise, et ne recule jamais au fil d'un run.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { avancement, ETAPE_FUSION_DEV, ETAPE_LIVRAISON, jalonsDuRun, JOB_CONTROLES, JOB_LIVRER, JOB_PREPARER } from '../serveur/avancement.mjs';

const T0 = Date.parse('2026-12-05T08:10:00Z');
const a = (s) => new Date(T0 + s * 1000).toISOString();
/** Un job ou une étape à l'instant `t` (s) : en file, en cours, fini. */
const travail = (name, debut, fin, t, conclusion = 'success') => ({
  name, status: t < debut ? 'queued' : t < fin ? 'in_progress' : 'completed', started_at: a(debut), completed_at: t < fin ? null : a(fin), conclusion: t < fin ? null : conclusion,
});
/** Les jobs que GitHub rend à l'instant `t` : un job n'est listé qu'une fois ceux d'avant finis. */
function jobs(t, { simulation = false } = {}) {
  const fin = simulation ? 420 : 1300;
  return [
    travail(JOB_PREPARER, 5, 35, t),
    ...(t < 35 ? [] : [200, 300, 400].map((f, i) => travail(`${JOB_CONTROLES} (${i + 1}/3)`, 36, f, t))),
    ...(t < 400 ? [] : [{ ...travail(JOB_LIVRER, 401, fin, t), steps: [travail(ETAPE_FUSION_DEV, 402, simulation ? 405 : 800, t), travail(ETAPE_LIVRAISON, simulation ? 405 : 800, fin, t)] }]),
  ];
}
const lancement = (changement) => ({ etat: 'en_cours', simulation: false, depuis: a(0), jalons: null, ...changement });

test('les noms lus dans le run sont ceux du workflow', () => {
  const yml = readFileSync(new URL('../../.github/workflows/mise-a-jour.yml', import.meta.url), 'utf8');
  for (const job of [JOB_PREPARER, JOB_CONTROLES, JOB_LIVRER]) assert.match(yml, new RegExp(`^  ${job}:$`, 'm'), job);
  for (const etape of [ETAPE_FUSION_DEV, ETAPE_LIVRAISON]) assert.ok(yml.includes(`- name: ${etape}\n`), etape);
});

for (const simulation of [true, false]) {
  test(`${simulation ? 'simulation' : 'mise à jour'} : la barre avance sans jamais reculer, et n’est jamais pleine avant la fin`, () => {
    let avant = -1;
    const libelles = new Set();
    for (let t = 0; t < (simulation ? 420 : 1300); t += 10) {
      const v = avancement(lancement({ simulation, jalons: t < 10 ? null : jalonsDuRun(jobs(t, { simulation })) }), a(t));
      assert.ok(v.pourcent >= avant && v.pourcent <= 99, `${t} s : ${avant} → ${v.pourcent}`);
      avant = v.pourcent;
      libelles.add(v.libelle);
    }
    assert.ok(avant > (simulation ? 90 : 50), `${avant} % à la fin du run`);
    assert.ok(libelles.has('Contrôles : 0 sur 3 terminé') && libelles.has('Contrôles : 2 sur 3 terminés'), [...libelles].join(' | '));
    assert.equal(libelles.has('Essai de la livraison, sans rien envoyer'), simulation);
    assert.equal(libelles.has('Livraison de la nouvelle version'), !simulation);
  });
}

test('livrée, la mise à jour s’installe : la barre reprend où le run s’est arrêté et reste sous 100 %', () => {
  const jalons = jalonsDuRun(jobs(1300));
  const pendant = avancement(lancement({ jalons: jalonsDuRun(jobs(1290)) }), a(1290)).pourcent;
  const l = lancement({ etat: 'termine', jalons, livre_le: a(1300) });
  assert.ok(avancement(l, a(1310)).pourcent >= pendant);
  assert.deepEqual(avancement(l, a(100_000)), { pourcent: 98, libelle: 'Installation sur ce serveur' });
});

test('un contrôle en échec est dit pendant que les autres finissent ; une partie en file compte dans le total', () => {
  const controles = [travail('controles (1/3)', 36, 60, 100, 'failure'), travail('controles (2/3)', 36, 200, 100), travail('controles (3/3)', 150, 300, 100)];
  const v = avancement(lancement({ jalons: jalonsDuRun([travail(JOB_PREPARER, 5, 35, 100), ...controles]) }), a(100));
  assert.equal(v.libelle, 'Contrôles : 1 sur 3 terminé, dont 1 en échec');
});

test('sans nouvelles de GitHub, la préparation plafonne ; rien à montrer quand rien n’avance', () => {
  const debut = avancement(lancement({ etat: 'envoi' }), a(0));
  assert.deepEqual(debut, { pourcent: 0, libelle: 'Envoi à GitHub' });
  assert.equal(avancement(lancement({ etat: 'lance' }), a(100_000)).libelle, 'Préparation');
  for (const etat of ['echec', 'echec_livraison', 'erreur', 'manuel', 'annule', 'simulation_reussie', 'simulation_echouee']) {
    assert.equal(avancement(lancement({ etat }), a(10)), null, etat);
  }
  assert.equal(avancement(lancement({ etat: 'termine', simulation: true }), a(10)), null);
  assert.equal(avancement(null, a(10)), null);
  // une annonce abîmée (fichier partagé) ne casse rien
  assert.equal(avancement(lancement({ jalons: { controles: 'x', preparation: 3 }, depuis: 'hier' }), a(10)).pourcent, 0);
});
