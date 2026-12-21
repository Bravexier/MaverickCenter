// R424 (M1) : la suppression forcée d'un mot-clé dont l'adresse mène à une page. Le script du Glossaire (scripts/edition/mots-cles.mjs) passe le mot-clé
// tel que le service le donne (champ `emporte`) à forcageOffert et à confirmationDesRetraits : ces fonctions offrent le forçage sans mention et annoncent ce qui part.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annonceDeLaSuppressionForcee } from '../src/lib/edition-modele.mjs';
import { confirmationDesRetraits, forcageOffert } from '../src/lib/mots-cles-edition.mjs';

const EMPORTE = {
  page: { id: 'essai/page', titre: 'Page d’essai' },
  pages: [{ id: 'essai/page', titre: 'Page d’essai' }, { id: 'essai/fille', titre: 'Fille d’essai' }],
  lignes: [{ table: 'essai', n: 3 }],
  fiches: [{ fiche: 'Fiche d’essai', retraits: ['la race « Essai »'] }],
};
const AVEC = { id: 9001, libelle: 'Mot d’essai', cle: 'mot-d-essai', mentions: [], emporte: EMPORTE };
const SANS = { id: 9002, libelle: 'Autre d’essai', cle: 'autre-d-essai', mentions: [] };

test('R424 : un mot-clé qui emporte une page offre le forçage sans mention ; sans `emporte`, la liste vide reste « Supprimer »', () => {
  assert.equal(forcageOffert(AVEC), true);
  assert.equal(forcageOffert(SANS), false);
  assert.equal(forcageOffert({ ...AVEC, verrou: 1 }), false, 'verrouillé : jamais (R223 (4))');
});

test('R424 : confirmationDesRetraits ajoute l’annonce de la page et des fiches touchées au mot-clé forcé qui emporte une page, et à lui seul', () => {
  const annonce = annonceDeLaSuppressionForcee(EMPORTE);
  assert.ok(annonce);
  const avec = confirmationDesRetraits([AVEC, SANS], { forcages: new Set([9001]) });
  assert.ok(avec.includes(annonce), 'l’annonce de la suppression forcée est dans la confirmation');
  assert.ok(avec.includes(EMPORTE.fiches[0].fiche), 'les fiches touchées y sont nommées');
  const sans = confirmationDesRetraits([AVEC, SANS], { forcages: new Set([9002]) });
  assert.ok(sans && !sans.includes('sera supprimée avec ce qui en dépend'), 'sans `emporte`, pas d’annonce');
});
