// Migration 0155 (chantier 5 de la correction de la base, tranche 2, 2026-12-15 ; décision R380 : « Ils se calculent ») : la table `amelioration_total` est retirée (le
// total d'un tableau d'améliorations se calcule des niveaux) et `amelioration_equipement.page_id` aussi (la page est celle de la cible : `amelioration_cible`).
// Un lot noté avant (journal en attente à la livraison, lot figé, historique) qui les nomme reste rejouable et annulable, jamais un refus (R291) :
//   - rejeu : une ligne d'`amelioration_total` est sautée (« intégrée », rien d'écrit) ; `page_id` est ôté d'une ligne de niveau, la modification qui ne portait que lui est sautée ;
//   - annulation : une ligne d'`amelioration_total` n'a rien à remettre (« gardée » avec son motif) ; ce qui reste d'un niveau se remet ;
//   - un lot nouveau qui les nomme est refusé en le disant.
// Aucune valeur de règle figée : les lignes d'essai se prennent par requête, la valeur écrite est celle du test.
//   node --test test/serveur-edition-menage-0155.test.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { adaptateurDuJournal, ancienneEcritureDuMenage0144, ErreurEdition, rejouerLeJournal } from '../serveur/edition.mjs';
import { deposer as deposerLot } from '../serveur/edition-lots.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { COLONNES_DE_CONTENU_RETIREES, TABLES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { DatabaseSync } from 'node:sqlite';
import { lireHistorique } from '../src/lib/historique-site.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { chargerJournal } from './aide-journal.mjs';

const racine = dossierTemporaire('edition-menage-0155');
const JSON_ = { 'content-type': 'application/json' };
let n = 0;
const vivante = () => ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(n += 1)}`) }).chemin);
const ecriture = (table, operation, cle, avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: table, cle: JSON.stringify(cle), operation,
  avant: avant === null ? null : JSON.stringify(avant), apres: apres === null ? null : JSON.stringify(apres) });

function nouvelle() {
  const db = vivante();
  const service = { base: () => db, etat: () => ({}), edition: true, journal: () => {}, lots: { enArrierePlan: false } };
  const appel = async (methode, adresse, corps) => traiter({ methode, chemin: adresse, entetes: JSON_, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  return { db, appel };
}
const ok = (r) => {
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps;
};
const adresse = (id, suite = '') => `/api/edition/lots/${id}/${suite}`;
/** Une ligne de niveau d'amélioration d'arme, et la page de sa cible (ce que `page_id` portait). */
const niveauDEssai = (db) => ({ ...db.prepare("SELECT * FROM amelioration_equipement WHERE cible = 'arme' ORDER BY niveau LIMIT 1").get(),
  page_id: db.prepare("SELECT page_id FROM amelioration_cible WHERE id = 'arme'").get().page_id });

/** Un lot du journal d'AVANT la 0155 (appliqué) : `lignes` { table, cle, operation, avant?, apres? }. Rend l'id du lot déposé. */
function ancienLot(m, lignes) {
  const journal = randomUUID();
  const depose = randomUUID();
  const instant = '2026-12-01T10:00:00Z';
  m.db.prepare("INSERT INTO modification_lot (id, fait_le, resume, nature) VALUES (?, ?, 'Lot d’avant la 0155', 'code')").run(journal, instant);
  lignes.forEach((l, i) => {
    m.db.prepare('INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(journal, i + 1, l.table, JSON.stringify(l.cle), l.operation, l.avant ? JSON.stringify(l.avant) : null, l.apres ? JSON.stringify(l.apres) : null, 'en_attente');
  });
  const contenu = { format: FORMAT_DU_LOT, titre: 'Lot d’avant la 0155', nature: 'code',
    operations: lignes.map((l) => ({ table: l.table, cle: l.cle, operation: l.operation, ...(l.avant ? { avant: l.avant } : {}), ...(l.apres ? { apres: l.apres } : {}) })) };
  m.db.prepare(`INSERT INTO lot_de_changements (id, depose_le, titre, nature, contenu, etat, decide_le, lot_id, bilan)
    VALUES (?, ?, 'Lot d’avant la 0155', 'code', ?, 'applique', ?, ?, '{}')`).run(depose, instant, JSON.stringify(contenu), instant, journal);
  return depose;
}

test('0155 : la base d’aujourd’hui n’a plus la table des totaux ni la page d’un niveau (le registre des retraits dit les mêmes)', () => {
  const db = vivante();
  assert.ok(TABLES_DE_CONTENU_RETIREES.includes('amelioration_total'));
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'amelioration_total'").get().n, 0);
  const presentes = db.prepare('PRAGMA table_info("amelioration_equipement")').all().map((c) => c.name);
  assert.ok(COLONNES_DE_CONTENU_RETIREES.amelioration_equipement.includes('page_id') && !presentes.includes('page_id'));
  db.close();
});

test('0155 (adaptateur du rejeu) : une ligne d’amelioration_total est sautée ; page_id est ôté d’un niveau, la modification qui ne portait que lui est sautée', () => {
  const db = vivante();
  const adapte = ancienneEcritureDuMenage0144(db);
  const total = { cible: 'bouclier', total_brut: '1550', origine: 'equipement', source_ref: 's' };
  for (const [operation, avant, apres] of [['inserer', null, total], ['modifier', total, { ...total, total_brut: '1 550 RO' }], ['supprimer', total, null]]) {
    assert.equal(adapte(ecriture('amelioration_total', operation, { cible: 'bouclier' }, avant, apres)).sansEffet, true, `amelioration_total ${operation}`);
  }
  assert.equal(adaptateurDuJournal(db)(ecriture('amelioration_total', 'modifier', { cible: 'arme' }, { total_brut: 'a' }, { total_brut: 'b' })).sansEffet, true, 'dans la chaîne du journal');
  const seule = adapte(ecriture('amelioration_equipement', 'modifier', { id: 'x' }, { page_id: 'p/a' }, { page_id: 'p/b' }));
  assert.equal(seule.sansEffet, true);
  const deux = adapte(ecriture('amelioration_equipement', 'modifier', { id: 'x' }, { page_id: 'p/a', remarque: 'a' }, { page_id: 'p/b', remarque: 'b' }));
  assert.equal(deux.sansEffet, undefined);
  assert.deepEqual([JSON.parse(deux.avant), JSON.parse(deux.apres)], [{ remarque: 'a' }, { remarque: 'b' }]);
  const autre = ecriture('amelioration_equipement', 'modifier', { id: 'x' }, { remarque: 'a' }, { remarque: 'b' });
  assert.equal(adapte(autre), autre);
  db.close();
});

test('0155 (rejeu) : un lot d’avant qui nomme amelioration_total et page_id est rejoué sans conflit ; ce qui reste de ses lignes s’écrit', () => {
  const db = vivante();
  const niveau = niveauDEssai(db);
  const ecrite = 'Remarque d’essai du rejeu de la 0155.';
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  chargerJournal(db, { format: 'maverick-edition/1', lots: [{ id: 'lot-ancien-0155', fait_le: '2026-12-01T00:00:00Z', resume: 'lot d’avant la 0155', modifications: [
    { rang: 1, table: 'amelioration_total', cle: { cible: 'arme' }, operation: 'modifier', avant: { total_brut: 'avant' }, apres: { total_brut: 'après' } },
    { rang: 2, table: 'amelioration_equipement', cle: { id: niveau.id }, operation: 'modifier', avant: { page_id: niveau.page_id }, apres: { page_id: niveau.page_id } },
    { rang: 3, table: 'amelioration_equipement', cle: { id: niveau.id }, operation: 'modifier', avant: { page_id: niveau.page_id, remarque: niveau.remarque }, apres: { page_id: niveau.page_id, remarque: ecrite } },
  ] }] });
  const bilan = rejouerLeJournal(db);
  assert.deepEqual(db.prepare("SELECT detail FROM modification WHERE etat = 'conflit'").all().map((x) => x.detail), []);
  assert.equal(bilan.conflits, 0, JSON.stringify(bilan));
  assert.deepEqual(db.prepare('SELECT etat FROM modification WHERE lot_id = ? ORDER BY rang').all('lot-ancien-0155').slice(0, 2).map((x) => x.etat), ['integree', 'integree']);
  assert.equal(db.prepare('SELECT remarque FROM amelioration_equipement WHERE id = ?').get(niveau.id).remarque, ecrite, 'la colonne qui reste est écrite');
  db.exec('ROLLBACK');
  db.close();
});

test('0155 (annulation) : une ligne d’amelioration_total d’un lot d’avant n’a rien à remettre (« gardée », jamais un refus) ; le niveau, sans page_id, revient', async () => {
  const m = nouvelle();
  const niveau = niveauDEssai(m.db);
  const avant = 'Remarque d’avant du lot de la 0155.';
  const apres = 'Remarque posée par le lot de la 0155.';
  m.db.prepare('UPDATE amelioration_equipement SET remarque = ? WHERE id = ?').run(apres, niveau.id);
  const lot = ancienLot(m, [
    { table: 'amelioration_total', cle: { cible: 'arme' }, operation: 'modifier', avant: { total_brut: 'avant' }, apres: { total_brut: 'après' } },
    { table: 'amelioration_equipement', cle: { id: niveau.id }, operation: 'modifier', avant: { page_id: niveau.page_id, remarque: avant }, apres: { page_id: niveau.page_id, remarque: apres } },
  ]);
  const vu = ok(await m.appel('GET', adresse(lot, 'annulation/')));
  const etat = (table) => vu.operations.filter((o) => o.table === table).map((o) => o.etat);
  assert.deepEqual(etat('amelioration_total'), ['gardee'], JSON.stringify(vu.operations.map((o) => [o.table, o.etat, o.message])));
  assert.deepEqual(etat('amelioration_equipement'), ['remise']);
  assert.ok(vu.operations.filter((o) => o.etat === 'gardee').every((o) => /Rien à remettre/.test(o.message)));
  ok(await m.appel('POST', adresse(lot, 'annuler/'), {}));
  assert.equal(m.db.prepare('SELECT remarque FROM amelioration_equipement WHERE id = ?').get(niveau.id).remarque, avant, 'la colonne qui reste revient');
  // une ligne qui ne touche que la table retirée : rien à remettre, dit comme tel
  const seul = ancienLot(m, [{ table: 'amelioration_total', cle: { cible: 'bouclier' }, operation: 'modifier', avant: { total_brut: 'a' }, apres: { total_brut: 'b' } }]);
  const ligne = ok(await m.appel('GET', adresse(seul, 'lignes/1/annulation/')));
  assert.ok(ligne.operations.length === 1 && ligne.operations.every((o) => o.etat === 'gardee' && /Rien à remettre/.test(o.message)), JSON.stringify(ligne.operations));
});

test('0155 : un lot nouveau qui nomme amelioration_total ou page_id est refusé en le disant, rien n’est écrit', async () => {
  const m = nouvelle();
  const niveau = niveauDEssai(m.db);
  const lot = (operations) => ({ format: FORMAT_DU_LOT, titre: `Lot du ménage ${(n += 1)}`, nature: 'code', operations });
  const refus = async (operations) => {
    try {
      await deposerLot(() => m.db, lot(operations), { enArrierePlan: false });
    } catch (e) {
      assert.ok(e instanceof ErreurEdition, e.message);
      return e.message;
    }
    return assert.fail('le lot devait être refusé');
  };
  assert.match(await refus([{ table: 'amelioration_total', cle: { cible: 'arme' }, operation: 'modifier', avant: { total_brut: 'a' }, apres: { total_brut: 'b' } }]), /amelioration_total/);
  assert.match(await refus([{ table: 'amelioration_equipement', cle: { id: niveau.id }, operation: 'modifier', avant: { page_id: niveau.page_id }, apres: { page_id: 'ailleurs' } }]), /page_id/);
});

test('0155 (historique) : une trace d’avant qui cite page_id le perd à la lecture (colonne retirée), ses autres colonnes restent ; amelioration_total n’a plus de structure à lire', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE amelioration_equipement (id TEXT PRIMARY KEY, remarque TEXT) STRICT;
    CREATE TABLE historique_modification (lot_id TEXT, rang INTEGER, fait_le TEXT, resume TEXT, version TEXT, table_nom TEXT, cle TEXT, operation TEXT, avant TEXT, apres TEXT,
      nature TEXT, decision TEXT)`);
  const ajouter = (table, cle, avant, apres) => db.prepare('INSERT INTO historique_modification VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL)')
    .run('lot', ajouter.n = (ajouter.n ?? 0) + 1, '2026-12-01T00:00:00Z', 'essai', table, JSON.stringify(cle), 'modifier', JSON.stringify(avant), JSON.stringify(apres), 'saisie');
  ajouter('amelioration_equipement', { id: 'x' }, { page_id: 'p/a', remarque: 'a' }, { page_id: 'p/a', remarque: 'b' });
  ajouter('amelioration_total', { cible: 'arme' }, { total_brut: 'a' }, { total_brut: 'b' });
  const [niveau, total] = lireHistorique(db);
  assert.deepEqual([niveau.avant, niveau.apres], [{ remarque: 'a' }, { remarque: 'b' }]);
  assert.deepEqual([total.table, total.avant], ['amelioration_total', { total_brut: 'a' }], 'une trace d’une table retirée se lit telle quelle (sa table n’existe plus : rien ne la défait)');
  db.close();
});
