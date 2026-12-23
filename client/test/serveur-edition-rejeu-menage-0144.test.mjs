// Migration 0144 (chantier 1 de la correction de la base, 2026-12-14) : la table `magie_role` et les colonnes `dieu.dans_liste_magie`,
// `invocation.tableau_titre`, `invocation.tableau_sort_id`, `classe.chose_a_savoir_lien` sont retirées. Un lot noté avant (journal en attente à la livraison,
// lot figé, journal exporté) qui les nomme est lu dans la forme d'aujourd'hui (serveur/edition.mjs#ancienneEcritureDuMenage0144) : une ligne de `magie_role`
// est sautée (« intégrée », rien d'écrit), une colonne retirée est ôtée, la modification qui ne portait qu'elle est sautée ; jamais un conflit (R291).
// Sur une base d'avant la 0144 (qui a encore la table et les colonnes), rien n'est adapté.
// Aucune valeur du site n'est figée : les lignes d'essai se prennent par requête, la valeur écrite est celle du test.
//   node --test test/serveur-edition-rejeu-menage-0144.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { adaptateurDuJournal, ancienneEcritureDuMenage0144, rejouerLeJournal } from '../serveur/edition.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { chargerJournal } from './aide-journal.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-rejeu-menage-0144');
let n = 0;
const vivante = () => ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(n += 1)}`) }).chemin);
const ecriture = (table, operation, cle, avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: table, cle: JSON.stringify(cle), operation,
  avant: avant === null ? null : JSON.stringify(avant), apres: apres === null ? null : JSON.stringify(apres) });

test('0144 : la base d’aujourd’hui n’a plus la table ni les colonnes (le registre de l’adaptateur dit les mêmes)', () => {
  const db = vivante();
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'magie_role'").get().n, 0);
  for (const [table, colonnes] of Object.entries(COLONNES_DE_CONTENU_RETIREES)) {
    const presentes = db.prepare(`PRAGMA table_info("${table}")`).all().map((c) => c.name);
    for (const c of colonnes) assert.ok(!presentes.includes(c), `${table}.${c}`);
  }
  db.close();
});

test('0144 (adaptateur) : une ligne de magie_role est sautée ; une colonne retirée est ôtée, la modification qui ne portait qu’elle est sautée', () => {
  const db = vivante();
  const adapte = ancienneEcritureDuMenage0144(db);
  const role = { magie_id: 'magies/x', rang: 1, role: 'soin', role_brut: 'SOIN' };
  for (const [operation, avant, apres] of [['inserer', null, role], ['modifier', role, { ...role, role_brut: 'DÉGÂTS' }], ['supprimer', role, null]]) {
    assert.equal(adapte(ecriture('magie_role', operation, { magie_id: 'magies/x', rang: 1 }, avant, apres)).sansEffet, true, `magie_role ${operation}`);
  }
  // une colonne retirée seule : sautée ; avec une autre : ôtée de l'avant et de l'après
  const seule = adapte(ecriture('dieu', 'modifier', { id: 'd' }, { dans_liste_magie: 0 }, { dans_liste_magie: 1 }));
  assert.equal(seule.sansEffet, true);
  const deux = adapte(ecriture('invocation', 'modifier', { id: 'i' }, { tableau_titre: null, tableau_sort_id: null, remarque: 'a' }, { tableau_titre: 'T', tableau_sort_id: 's', remarque: 'b' }));
  assert.equal(deux.sansEffet, undefined);
  assert.deepEqual([JSON.parse(deux.avant), JSON.parse(deux.apres)], [{ remarque: 'a' }, { remarque: 'b' }]);
  // une insertion et une suppression perdent la colonne, gardent la ligne
  const cree = adapte(ecriture('classe', 'inserer', { id: 'c' }, null, { id: 'c', nom: 'C', chose_a_savoir_lien: null }));
  assert.deepEqual(JSON.parse(cree.apres), { id: 'c', nom: 'C' });
  const retire = adapte(ecriture('classe', 'supprimer', { id: 'c' }, { id: 'c', nom: 'C', chose_a_savoir_lien: 'u' }, null));
  assert.deepEqual(JSON.parse(retire.avant), { id: 'c', nom: 'C' });
  // une autre colonne, une autre table : telles quelles
  const autre = ecriture('classe', 'modifier', { id: 'c' }, { remarque: 'a' }, { remarque: 'b' });
  assert.equal(adapte(autre), autre);
  const ailleurs = ecriture('magie_resistance', 'inserer', { magie_id: 'm' }, null, { magie_id: 'm' });
  assert.equal(adapte(ailleurs), ailleurs);
  // l'adaptateur du journal l'a bien dans sa chaîne
  assert.equal(adaptateurDuJournal(db)(ecriture('magie_role', 'inserer', { magie_id: 'magies/x', rang: 1 }, null, role)).sansEffet, true);
  db.close();
});

test('0144 (adaptateur) : sur une base d’avant (la table et les colonnes sont là), rien n’est adapté', () => {
  const db = vivante();
  db.exec('CREATE TABLE magie_role (magie_id TEXT NOT NULL, rang INTEGER NOT NULL, role_brut TEXT, PRIMARY KEY (magie_id, rang))');
  db.exec('ALTER TABLE dieu ADD COLUMN dans_liste_magie INTEGER');
  const adapte = ancienneEcritureDuMenage0144(db);
  const role = ecriture('magie_role', 'inserer', { magie_id: 'magies/x', rang: 1 }, null, { magie_id: 'magies/x', rang: 1, role_brut: 'SOIN' });
  assert.equal(adapte(role), role);
  const dieu = ecriture('dieu', 'modifier', { id: 'd' }, { dans_liste_magie: 0 }, { dans_liste_magie: 1 });
  assert.equal(adapte(dieu), dieu);
  db.close();
});

test('0144 (rejeu) : un lot qui nomme magie_role et les colonnes retirées est rejoué sans conflit ; ce qui reste de ses lignes s’écrit', () => {
  const db = vivante();
  const classe = db.prepare('SELECT id, remarque FROM classe ORDER BY id LIMIT 1').get();
  const dieu = db.prepare('SELECT id FROM dieu ORDER BY id LIMIT 1').get();
  const invocation = db.prepare('SELECT id FROM invocation ORDER BY id LIMIT 1').get();
  const magie = db.prepare('SELECT id FROM magie ORDER BY id LIMIT 1').get();
  const ecrite = 'Remarque d’essai du rejeu de la 0144.';
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  chargerJournal(db, { format: 'maverick-edition/1', lots: [{ id: 'lot-ancien-0144', fait_le: '2026-12-01T00:00:00Z', resume: 'lot d’avant la 0144', modifications: [
    { rang: 1, table: 'magie_role', cle: { magie_id: magie.id, rang: 9 }, operation: 'inserer', avant: null, apres: { magie_id: magie.id, rang: 9, role: 'soin', role_brut: 'SOIN' } },
    { rang: 2, table: 'dieu', cle: { id: dieu.id }, operation: 'modifier', avant: { dans_liste_magie: 0 }, apres: { dans_liste_magie: 1 } },
    { rang: 3, table: 'invocation', cle: { id: invocation.id }, operation: 'modifier', avant: { tableau_titre: null }, apres: { tableau_titre: 'Un tableau' } },
    { rang: 4, table: 'classe', cle: { id: classe.id }, operation: 'modifier', avant: { chose_a_savoir_lien: null, remarque: classe.remarque }, apres: { chose_a_savoir_lien: 'https://exemple.fr', remarque: ecrite } },
    { rang: 5, table: 'magie_role', cle: { magie_id: magie.id, rang: 9 }, operation: 'supprimer', avant: { magie_id: magie.id, rang: 9, role: 'soin', role_brut: 'SOIN' }, apres: null },
  ] }] });
  const bilan = rejouerLeJournal(db);
  assert.deepEqual(db.prepare("SELECT detail FROM modification WHERE etat = 'conflit'").all().map((x) => x.detail), []);
  assert.equal(bilan.conflits, 0, JSON.stringify(bilan));
  // les lignes sautées sont « intégrées » (rien d'écrit) ; celle qui écrit encore une colonne attend sa livraison comme toute écriture rejouée
  assert.deepEqual(db.prepare('SELECT etat FROM modification WHERE lot_id = ? ORDER BY rang').all('lot-ancien-0144').map((x) => x.etat), ['integree', 'integree', 'integree', 'en_attente', 'integree']);
  assert.equal(db.prepare('SELECT remarque FROM classe WHERE id = ?').get(classe.id).remarque, ecrite, 'la colonne qui reste est écrite');
  db.exec('ROLLBACK');
  db.close();
});
