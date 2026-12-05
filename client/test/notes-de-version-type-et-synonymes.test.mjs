// La note de version et le type en colonne, les synonymes sur l'élément (chantier 4 des mots-clés, migration 0137, docs/chantier-type-et-synonymes.md §2) :
// la production reste à la structure 136 (tables mot_cle_categorie et mot_cle_synonyme), le site de dev passe à la 137 (mot_cle.categorie_id, table
// synonyme tenue par l'élément). La note lit les deux structures sous les mêmes tables logiques (serveur/notes-de-version.mjs#lireTables) : une valeur
// seulement déplacée ne fait aucune ligne, une valeur vraiment changée se dit comme avant. Bases SQLite fabriquées depuis le schéma (noms inventés), la
// vraie migration appliquée à la copie « dev ».
//   node --test test/notes-de-version-type-et-synonymes.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installerLePlan } from '../src/lib/livres.mjs';
import { estUneTableAutre, TABLES_LUES } from '../src/lib/notes-de-version.mjs';

installerLePlan([{ id: 'onglet-essai', titre: 'Onglet d’essai', ouverture: 'guide/regle-essai', entrees: [{ page: 'guide/regle-essai' }] }]);

test('type et synonymes : la table synonyme est lue avec les tables décrites, jamais dite comme « autre table »', () => {
  assert.ok(TABLES_LUES.includes('synonyme'));
  assert.equal(estUneTableAutre('synonyme'), false, 'lue, donc jamais dite comme « autre table »');
});
