// Migration 0144 (chantier 1 de la correction de la base, 2026-12-14) dans les lots de changements (serveur/edition-lots.mjs) : la table `magie_role` et les colonnes
// `dieu.dans_liste_magie`, `invocation.tableau_titre`, `invocation.tableau_sort_id`, `classe.chose_a_savoir_lien` n'existent plus.
//   - un lot nouveau qui les nomme est refusé en le disant (table inexistante, colonne inconnue) : rien ne s'écrit ;
//   - l'annulation d'un lot (ou d'une ligne) d'AVANT la 0144 qui les note n'a rien à remettre sur eux : « gardée » avec son motif, jamais un refus (R291) ; ce qui
//     reste de la ligne (une autre colonne) se remet.
// Aucune valeur de règle figée : les lignes d'essai se prennent par requête, la valeur écrite est celle du test.
//   node --test test/serveur-edition-lots-menage-0144.test.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { ErreurEdition } from '../serveur/edition.mjs';
import { deposer as deposerLot } from '../serveur/edition-lots.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-lots-menage-0144');
const JSON_ = { 'content-type': 'application/json' };
let n = 0;

function nouvelle() {
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(n += 1)}`) }).chemin);
  const service = { base: () => db, etat: () => ({}), edition: true, journal: () => {}, lots: { enArrierePlan: false } };
  const appel = async (methode, adresse, corps) => traiter({ methode, chemin: adresse, entetes: JSON_, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  return { db, appel };
}
const ok = (r) => {
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps;
};
const adresse = (id, suite = '') => `/api/edition/lots/${id}/${suite}`;

/** Un lot du journal d'AVANT la 0144 (appliqué) : `lignes` { table, cle, operation, avant?, apres? }. Rend l'id du lot déposé. */
function ancienLot(m, lignes) {
  const journal = randomUUID();
  const depose = randomUUID();
  const instant = '2026-11-01T10:00:00Z';
  m.db.prepare("INSERT INTO modification_lot (id, fait_le, resume, nature) VALUES (?, ?, 'Lot d’avant la 0144', 'code')").run(journal, instant);
  lignes.forEach((l, i) => {
    m.db.prepare('INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(journal, i + 1, l.table, JSON.stringify(l.cle), l.operation, l.avant ? JSON.stringify(l.avant) : null, l.apres ? JSON.stringify(l.apres) : null, 'en_attente');
  });
  const contenu = { format: FORMAT_DU_LOT, titre: 'Lot d’avant la 0144', nature: 'code', operations: lignes.map((l) => ({ table: l.table, cle: l.cle, operation: l.operation, ...(l.avant ? { avant: l.avant } : {}), ...(l.apres ? { apres: l.apres } : {}) })) };
  m.db.prepare(`INSERT INTO lot_de_changements (id, depose_le, titre, nature, contenu, etat, decide_le, lot_id, bilan)
    VALUES (?, ?, 'Lot d’avant la 0144', 'code', ?, 'applique', ?, ?, '{}')`).run(depose, instant, JSON.stringify(contenu), instant, journal);
  return depose;
}

test('un lot nouveau qui nomme magie_role ou une colonne retirée est refusé en le disant, rien n’est écrit', async () => {
  const m = nouvelle();
  const classe = m.db.prepare('SELECT id FROM classe ORDER BY id LIMIT 1').get();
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
  assert.match(await refus([{ table: 'magie_role', cle: { magie_id: 'magies/x', rang: 1 }, operation: 'supprimer', avant: { role: 'soin' } }]), /magie_role.*inexistante/);
  assert.match(await refus([{ table: 'classe', cle: { id: classe.id }, operation: 'modifier', avant: { chose_a_savoir_lien: null }, apres: { chose_a_savoir_lien: 'https://exemple.fr' } }]), /chose_a_savoir_lien/);
});

test('annuler un lot d’avant la 0144 : magie_role et les colonnes retirées n’ont rien à remettre (« gardée », jamais un refus) ; l’autre colonne revient', async () => {
  const m = nouvelle();
  const classe = m.db.prepare('SELECT id FROM classe ORDER BY id LIMIT 1').get();
  const dieu = m.db.prepare('SELECT id FROM dieu ORDER BY id LIMIT 1').get();
  const magie = m.db.prepare('SELECT id FROM magie ORDER BY id LIMIT 1').get();
  const avant = 'Remarque d’avant du lot de la 0144.';
  const apres = 'Remarque posée par le lot de la 0144.';
  m.db.prepare('UPDATE classe SET remarque = ? WHERE id = ?').run(apres, classe.id);
  const lot = ancienLot(m, [
    { table: 'magie_role', cle: { magie_id: magie.id, rang: 1 }, operation: 'inserer', apres: { magie_id: magie.id, rang: 1, role: 'soin', role_brut: 'SOIN' } },
    { table: 'magie_role', cle: { magie_id: magie.id, rang: 2 }, operation: 'supprimer', avant: { magie_id: magie.id, rang: 2, role: 'degats', role_brut: 'DÉGÂTS' } },
    { table: 'dieu', cle: { id: dieu.id }, operation: 'modifier', avant: { dans_liste_magie: 0 }, apres: { dans_liste_magie: 1 } },
    { table: 'classe', cle: { id: classe.id }, operation: 'modifier', avant: { chose_a_savoir_lien: null, remarque: avant }, apres: { chose_a_savoir_lien: 'https://exemple.fr', remarque: apres } },
  ]);
  const vu = ok(await m.appel('GET', adresse(lot, 'annulation/')));
  const etat = (table) => vu.operations.filter((o) => o.table === table).map((o) => o.etat);
  assert.deepEqual(etat('magie_role'), ['gardee', 'gardee'], JSON.stringify(vu.operations.map((o) => [o.table, o.etat, o.message])));
  assert.deepEqual(etat('dieu'), ['gardee']);
  assert.deepEqual(etat('classe'), ['remise']);
  const dit = vu.operations.filter((o) => o.etat === 'gardee');
  assert.ok(dit.every((o) => /Rien à remettre/.test(o.message) && /0144/.test(o.message)), JSON.stringify(dit.map((o) => o.message)));
  assert.equal(m.db.prepare('SELECT remarque FROM classe WHERE id = ?').get(classe.id).remarque, apres, 'l’aperçu n’écrit rien');

  ok(await m.appel('POST', adresse(lot, 'annuler/'), {}));
  assert.equal(m.db.prepare('SELECT remarque FROM classe WHERE id = ?').get(classe.id).remarque, avant, 'la colonne qui reste revient');
});

test('annuler une ligne d’un lot d’avant la 0144 qui ne touche que ce qui est retiré : rien à remettre, dit comme tel (aucun refus)', async () => {
  const m = nouvelle();
  const magie = m.db.prepare('SELECT id FROM magie ORDER BY id LIMIT 1').get();
  const lot = ancienLot(m, [{ table: 'magie_role', cle: { magie_id: magie.id, rang: 1 }, operation: 'inserer', apres: { magie_id: magie.id, rang: 1, role: 'soin', role_brut: 'SOIN' } }]);
  const vu = ok(await m.appel('GET', adresse(lot, 'lignes/1/annulation/')));
  assert.ok(vu.operations.length === 1 && vu.operations.every((o) => o.etat === 'gardee' && /Rien à remettre/.test(o.message)), JSON.stringify(vu.operations));
});
