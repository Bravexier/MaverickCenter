// L'écart `prix_incoherent` d'une ressource (serveur/ecart-de-prix.mjs) : la règle pure, sans base. Le recalcul à l'écriture d'un composant est épinglé par
// test/serveur-edition-composants.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prixContradictoire, prixEnRf } from '../src/lib/composants-champs.mjs';
import { ecartDePrix } from '../serveur/ecart-de-prix.mjs';

test('un prix se contredit seulement quand le RF et le RO écrits sont lisibles et ne s’accordent pas (1 RO = 100 RF) ; c’est alors que prixEnRf rend null', () => {
  for (const [prix, contradictoire] of [['800 RF / 80 RO', true], ['800 RF / 8 RO', false], ['12 RO', false], ['100 RF', false], ['', false], [null, false], ['sur devis', false]]) {
    assert.equal(prixContradictoire(prix), contradictoire, String(prix));
    if (contradictoire) assert.equal(prixEnRf(prix), null, String(prix));
  }
});

test('la ligne d’écart : absente si le prix s’accorde, sinon la clé de l’écart et la provenance de la ressource', () => {
  const r = { id: 'ressources/x#materiau:y', prix_brut: '800 RF / 80 RO', origine: 'equipement', source_ref: 'Ressources et Craft › Armes › O17' };
  assert.equal(ecartDePrix({ ...r, prix_brut: '800 RF / 8 RO' }), null);
  const e = ecartDePrix(r);
  assert.deepEqual([e.entite_table, e.entite_id, e.champ, e.nature, e.origine, e.source_ref], ['ressource', r.id, 'prix_brut', 'prix_incoherent', r.origine, r.source_ref]);
  assert.equal(e.id, `ressource:${r.id}:prix_brut:prix_incoherent:${e.source_a}`);   // la clé que le CHECK de la table exige
});
