// La migration 0159 retire la table page_entite (chantier 6, tranche 2) : la page d'un élément se lit par la vue v_page_entite, calculée de la structure.
// Un lot passé qui nomme encore la table reste rejouable ET annulable (R291 : jamais refusé) : sa ligne est ignorée, la vue la recalcule
// (lib/lignes-d-avant-0159.mjs, comme magie_role à la 0144).
//   node --test test/lignes-d-avant-0159.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, deposerEtAppliquer } from '../serveur/edition-lots.mjs';
import { ancienneEcritureDuMenage0144, rejouerLeJournal } from '../serveur/edition.mjs';
import { estUneTableRetiree0159, sansLesOperationsRetirees0159, TABLES_RETIREES_0159 } from '../src/lib/lignes-d-avant-0159.mjs';
import { FORMAT_DU_LOT, lireUnLot } from '../src/lib/lot-de-changements.mjs';
import { TABLES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { chargerJournal } from './aide-journal.mjs';

const racine = dossierTemporaire('lignes-d-avant-0159');
let n = 0;
const nouvelle = () => {
  n += 1;
  const dossier = join(racine, `essais${n}`);
  mkdirSync(dossier, { recursive: true });
  return { db: ouvrirBaseVivante(copieDeLaBaseLegere(racine, `b${n}`)), dossier };
};
const ecriture = (table, operation, cle, avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: table, cle: JSON.stringify(cle), operation,
  avant: avant === null ? null : JSON.stringify(avant), apres: apres === null ? null : JSON.stringify(apres) });
const LIGNE = { entite_table: 'metier', entite_id: 'm', page_id: 'p', principale: 1, origine: 'docs_typees' };
const CLE = { entite_table: 'metier', entite_id: 'm' };

test('le registre : page_entite est retirée de la base et listée comme table de contenu retirée ; la vue la remplace', () => {
  const m = nouvelle();
  assert.deepEqual(TABLES_RETIREES_0159, ['page_entite']);
  for (const t of TABLES_RETIREES_0159) {
    assert.ok(TABLES_DE_CONTENU_RETIREES.includes(t), t);
    assert.equal(m.db.prepare("SELECT 1 FROM sqlite_master WHERE name = ? AND type = 'table'").get(t), undefined, `${t} n'existe plus`);
  }
  assert.ok(m.db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'v_page_entite' AND type = 'view'").get());
  assert.equal(estUneTableRetiree0159('page_entite'), true);
  assert.equal(estUneTableRetiree0159('page'), false);
  m.db.close();
});

test('sansLesOperationsRetirees0159 : ôte les opérations de la table retirée, garde les autres dans leur ordre, rend le même tableau sinon', () => {
  const a = { table: 'page', cle: { id: 'x' }, operation: 'modifier' };
  const b = { table: 'page_entite', cle: CLE, operation: 'inserer', apres: LIGNE };
  const c = { table: 'alias', cle: { id: 1 }, operation: 'inserer' };
  assert.deepEqual(sansLesOperationsRetirees0159([a, b, c]), [a, c]);
  const intact = [a, c];
  assert.equal(sansLesOperationsRetirees0159(intact), intact);
  assert.equal(sansLesOperationsRetirees0159('pas un tableau'), 'pas un tableau');
  assert.deepEqual(sansLesOperationsRetirees0159([null, 3, { table_nom: 'page_entite' }]), [null, 3]);
});

test('lireUnLot : un lot déposé avant la 0159 perd ses opérations sur page_entite', () => {
  const a = { table: 'page', cle: { id: 'x' }, operation: 'modifier', avant: { titre: 'a' }, apres: { titre: 'b' } };
  const lot = lireUnLot(JSON.stringify({ format: FORMAT_DU_LOT, titre: 't', nature: 'decision', operations: [{ table: 'page_entite', cle: CLE, operation: 'inserer', apres: LIGNE }, a] }));
  assert.deepEqual(lot.operations, [a]);
});

test('l’adaptateur du journal : une ligne page_entite (insertion, suppression, modification) est sans effet, une autre table non', () => {
  const m = nouvelle();
  const adapte = ancienneEcritureDuMenage0144(m.db);
  for (const e of [ecriture('page_entite', 'inserer', CLE, null, LIGNE), ecriture('page_entite', 'supprimer', CLE, LIGNE, null),
    ecriture('page_entite', 'modifier', CLE, { principale: 0 }, { principale: 1 })]) {
    assert.equal(adapte(e).sansEffet, true, e.operation);
  }
  assert.equal(adapte(ecriture('alias', 'inserer', { id: 1 }, null, { id: 1 })).sansEffet, undefined);
  m.db.close();
});

test('le rejeu d’un lot passé qui écrit page_entite : aucun conflit, la ligne est intégrée sans rien écrire, la vue ne change pas', () => {
  const m = nouvelle();
  const avant = m.db.prepare('SELECT count(*) AS n FROM v_page_entite').get().n;
  const metier = m.db.prepare('SELECT id FROM metier ORDER BY id LIMIT 1').get();
  const ligne = { entite_table: 'metier', entite_id: metier.id, page_id: metier.id, principale: 1, origine: 'docs_typees' };
  m.db.exec('PRAGMA foreign_keys = OFF');
  m.db.exec('BEGIN');
  chargerJournal(m.db, { format: 'maverick-edition/1', lots: [{ id: 'lot-passe-page-entite', fait_le: '2026-12-01T00:00:00Z', resume: 'lot d’avant la 0159', modifications: [
    { rang: 1, table: 'page_entite', cle: { entite_table: 'metier', entite_id: metier.id }, operation: 'supprimer', avant: ligne, apres: null },
    { rang: 2, table: 'page_entite', cle: { entite_table: 'metier', entite_id: metier.id }, operation: 'inserer', avant: null, apres: ligne },
  ] }] });
  const bilan = rejouerLeJournal(m.db);
  assert.equal(bilan.conflits, 0, JSON.stringify(bilan));
  assert.deepEqual(m.db.prepare('SELECT etat FROM modification WHERE lot_id = ? ORDER BY rang').all('lot-passe-page-entite').map((x) => x.etat), ['integree', 'integree']);
  m.db.exec('ROLLBACK');
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM v_page_entite').get().n, avant);
  m.db.close();
});

test('l’annulation d’un lot passé dont le journal note une ligne page_entite : rien à remettre pour elle, le reste du lot est annulé (R291)', async () => {
  const m = nouvelle();
  const page = m.db.prepare("SELECT id, titre FROM page WHERE id LIKE 'guide/%' AND NOT EXISTS (SELECT 1 FROM v_page_entite e WHERE e.page_id = page.id) ORDER BY id LIMIT 1").get();
  const titre = `${page.titre} (essai ${process.pid})`;
  const fait = await deposerEtAppliquer(() => m.db, { format: FORMAT_DU_LOT, titre: 'Titre d’essai', nature: 'decision', decision: 'R309',
    operations: [{ table: 'page', cle: { id: page.id }, operation: 'modifier', avant: { titre: page.titre }, apres: { titre } }] },
  { par: 'cle_de_depot', enArrierePlan: false, dossier: m.dossier, controle: { ouvertHorsEdition: true } });
  assert.equal(m.db.prepare('SELECT titre FROM page WHERE id = ?').get(page.id).titre, titre);
  // le journal du lot, tel que l'écrivait le service avant la 0159 : une ligne page_entite notée à la suite
  const { lot_id: lotId } = m.db.prepare('SELECT lot_id FROM lot_de_changements WHERE id = ?').get(fait.id);
  const derniere = m.db.prepare('SELECT max(rang) AS r, max(etat) AS etat FROM modification WHERE lot_id = ?').get(lotId);
  m.db.prepare("INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, ?, 'page_entite', ?, 'inserer', NULL, ?, ?)")
    .run(lotId, derniere.r + 1, JSON.stringify(CLE), JSON.stringify(LIGNE), derniere.etat);
  const annule = annuler(m.db, fait.id);
  assert.equal(annule.etat, 'annule');
  assert.equal(m.db.prepare('SELECT titre FROM page WHERE id = ?').get(page.id).titre, page.titre);
  assert.equal(m.db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'page_entite'").get(), undefined, 'aucune table recréée');
  m.db.close();
});
