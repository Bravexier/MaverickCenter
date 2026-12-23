// Migration 0160 (chantier 7) : `page.donnees` est retirée (le frontmatter se calcule des tables, lib/pages-db.mjs#donneesDesPages). Un lot passé qui nomme
// cette colonne reste lu dans la forme d'aujourd'hui (R291 : jamais refusé), par le registre COLONNES_DE_CONTENU_RETIREES (comme les 0150 et 0151) :
//   - le rejeu écrit ce qui reste de la ligne `page` (définition…), sans conflit, et saute la modification qui ne portait que `donnees` ;
//   - l'annulation remet la colonne qui reste et ne touche pas à la colonne retirée.
//   node --test test/serveur-edition-lots-passes-page-donnees.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, deposerEtAppliquer } from '../serveur/edition-lots.mjs';
import { ancienneEcritureDuMenage0144, rejouerLeJournal } from '../serveur/edition.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { chargerJournal } from './aide-journal.mjs';

const racine = dossierTemporaire('lots-passes-page-donnees');
let n = 0;
const nouvelle = () => {
  n += 1;
  const dossier = join(racine, `essais${n}`);
  mkdirSync(dossier, { recursive: true });
  return { db: ouvrirBaseVivante(copieDeLaBaseLegere(racine, `b${n}`)), dossier };
};
const unePage = (db) => db.prepare("SELECT id, definition, resume FROM page WHERE type = 'races' ORDER BY id LIMIT 1").get();

test('le registre déclare page.donnees retirée, et la base n’a plus la colonne', () => {
  assert.deepEqual(COLONNES_DE_CONTENU_RETIREES.page, ['donnees']);
  const m = nouvelle();
  assert.ok(!m.db.prepare('PRAGMA table_info(page)').all().some((c) => c.name === 'donnees'));
  m.db.close();
});

test('l’adaptateur : `donnees` est ôtée d’une ligne de page ; la modification qui ne portait qu’elle est sautée', () => {
  const m = nouvelle();
  const adapte = ancienneEcritureDuMenage0144(m.db);
  const e = (avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: 'page', cle: JSON.stringify({ id: 'races/x' }), operation: 'modifier', avant: JSON.stringify(avant), apres: JSON.stringify(apres) });
  assert.equal(adapte(e({ donnees: '{"magies_innees": []}' }, { donnees: '{"magies_innees": ["Feu"]}' })).sansEffet, true);
  const mixte = adapte(e({ donnees: '{}', definition: 'a' }, { donnees: '{"x": 1}', definition: 'b' }));
  assert.equal(mixte.sansEffet, undefined);
  assert.deepEqual([JSON.parse(mixte.avant), JSON.parse(mixte.apres)], [{ definition: 'a' }, { definition: 'b' }]);
  m.db.close();
});

test('le rejeu d’un lot passé qui écrit `donnees` : aucun conflit, la définition s’écrit', () => {
  const m = nouvelle();
  const page = unePage(m.db);
  const definition = `Définition d’essai ${process.pid}`;
  m.db.exec('PRAGMA foreign_keys = OFF');
  m.db.exec('BEGIN');
  chargerJournal(m.db, { format: 'maverick-edition/1', lots: [{ id: 'lot-passe-page-donnees', fait_le: '2026-12-01T00:00:00Z', resume: 'lot d’avant la 0160', modifications: [
    { rang: 1, table: 'page', cle: { id: page.id }, operation: 'modifier', avant: { donnees: '{"magies_innees": []}' }, apres: { donnees: '{"magies_innees": ["Feu"]}' } },
    { rang: 2, table: 'page', cle: { id: page.id }, operation: 'modifier', avant: { definition: page.definition, donnees: '{}' }, apres: { definition, donnees: '{"magies_innees": ["Feu"]}' } },
  ] }] });
  const bilan = rejouerLeJournal(m.db);
  assert.equal(bilan.conflits, 0, JSON.stringify(bilan));
  assert.equal(m.db.prepare('SELECT definition FROM page WHERE id = ?').get(page.id).definition, definition);
  assert.deepEqual(m.db.prepare('SELECT etat FROM modification WHERE lot_id = ? ORDER BY rang').all('lot-passe-page-donnees').map((x) => x.etat), ['integree', 'en_attente']);
  m.db.exec('ROLLBACK');
  m.db.close();
});

test('l’annulation d’un lot passé dont le journal nomme `donnees` remet le résumé (R291)', async () => {
  const m = nouvelle();
  const page = unePage(m.db);
  const ecrit = `Résumé annulable ${process.pid}`;
  const fait = await deposerEtAppliquer(() => m.db, { format: FORMAT_DU_LOT, titre: 'Résumé d’essai', nature: 'decision', decision: 'R309',
    operations: [{ table: 'page', cle: { id: page.id }, operation: 'modifier', avant: { resume: page.resume }, apres: { resume: ecrit } }] },
  { par: 'cle_de_depot', enArrierePlan: false, dossier: m.dossier, controle: { ouvertHorsEdition: true } });
  assert.equal(m.db.prepare('SELECT resume FROM page WHERE id = ?').get(page.id).resume, ecrit);
  // le journal de ce lot, tel qu'il était noté avant la 0160 : `donnees` figure dans l'avant et l'après de la ligne
  const reecrites = m.db.prepare(`UPDATE modification SET avant = json_set(avant, '$.donnees', '{"magies_innees": []}'), apres = json_set(apres, '$.donnees', '{"magies_innees": ["Feu"]}')
    WHERE table_nom = 'page' AND lot_id IN (SELECT lot_id FROM lot_de_changements WHERE id = ?)`).run(fait.id).changes;
  assert.ok(reecrites >= 1, 'le journal du lot est réécrit à l’ancienne');
  assert.equal(annuler(m.db, fait.id).etat, 'annule');
  assert.equal(m.db.prepare('SELECT resume FROM page WHERE id = ?').get(page.id).resume, page.resume);
  m.db.close();
});
