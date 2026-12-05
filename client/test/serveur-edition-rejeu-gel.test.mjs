// Décision R205 (3) (« Il faut écrire "Gel" », réponse du propriétaire, 2026-11-07), migration 0103 : l'état « Gelé » des textes de règles s'écrit « Gel ».
// Un lot du journal d'édition noté avant la migration (journal du site de dev en attente quand la livraison arrive, lot figé, journal exporté) a un
// `avant` qui écrit encore « Gelé » : sans adaptateur il tomberait en conflit au rejeu. serveur/edition.mjs#ancienneEcritureDuGel le lit comme la
// migration a réécrit les règles (modèle : serveur/edition-bestiaire.mjs#ancienneEcritureDesResistances).
// Les lignes d'essai se choisissent dans l'état courant parmi celles que la 0103 a réécrites (registre data/migrations/0103-r205-etat-gel.json) et que
// le site de dev n'a pas changées depuis ; les textes écrits par les lots sont tirés de ces lignes.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { ancienneEcritureDuGel, ecritureDuGel } from '../serveur/edition.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-rejeu-gel');
let compteur = 0;
const vivante = () => ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(compteur += 1)}`) }).chemin);

test('R205 : l’écriture de l’adaptateur laisse un adjectif ou une gelée tels quels', () => {
  for (const t of ['un sol gelé', 'Gelée verte', 'os Gelés', 'Cerveau gelé', 'résister au Gel']) assert.equal(ecritureDuGel(t), t, t);
});

test('R205 : un lot sans trace de « Gelé » dans ses avant (noté après la 0103, ou hors de ces textes) passe tel quel', () => {
  const db = vivante();
  const m = (table, cle, avant, apres, lotId = 'L') => ({ lot_id: lotId, rang: 1, table_nom: table, cle: JSON.stringify(cle), operation: 'modifier',
    avant: JSON.stringify(avant), apres: JSON.stringify(apres) });
  // sans journal, l'adaptateur ne voit aucun lot d'avant : il rend chaque modification telle quelle
  const adapte = ancienneEcritureDuGel(db);
  const apresLa0103 = m('monstre_rubrique', { monstre_id: 'x', rang: 1 }, { texte: 'Glace, Gel' }, { texte: 'Glace, Gelé' });
  assert.equal(adapte(apresLa0103), apresLa0103);
  const ailleurs = m('page', { id: 'lore/un-codex' }, { corps_md: 'Le Cœur Gelé' }, { corps_md: 'Le Cœur Gelé.' });
  assert.equal(adapte(ailleurs), ailleurs);
  db.close();
});
