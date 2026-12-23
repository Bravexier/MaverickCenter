// R361 : sur un prétiré en lecture seule, les sorts sont verrouillés (ni Lancer, ni Échec, ni Charger) ; les autres boutons de jeu restent actifs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ficheEnLectureSeule, sortsVerrouilles } from '../src/lib/fiche-copie.mjs';

test('R361 : les sorts d’un prétiré sont verrouillés exactement quand la fiche est en lecture seule', () => {
  assert.equal(sortsVerrouilles({ nature: 'pretire' }, false), true);
  assert.equal(sortsVerrouilles({ nature: 'pretire' }, true), false, 'un Créateur joue son prétiré');
  assert.equal(sortsVerrouilles({ nature: 'pretire' }, undefined), false, 'sans réponse du service (portable), rien n’est verrouillé');
  assert.equal(sortsVerrouilles({ nature: 'joueur' }, false), false);
  assert.equal(sortsVerrouilles(null, false), false);
  for (const peut of [true, false, undefined]) for (const nature of ['pretire', 'joueur']) {
    assert.equal(sortsVerrouilles({ nature }, peut), ficheEnLectureSeule({ nature }, peut), `${nature} ${peut}`);
  }
});
