// La migration 0168 (chantier 9, PR 4, R376) donne un `id` à classe_objet_depart ; ses lots passés citent {classe_id, rang, option}, qui reste UNIQUE : la clé
// des lots (lib/lignes-d-avant-0168.mjs). Les lots passés restent rejouables et annulables, et ceux qui nomment les colonnes retirées de classe
// (maitrise_arme, maitrise_armure, inventaire_depart, bouclier_classe_max) et de classe_maitrise_arme (arme_cle, sauf_cle) sont lus sans elles (R291).
//   node --test test/serveur-edition-lots-passes-0168.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { cleDe } from '../serveur/edition-journal.mjs';
import { annuler, deposerEtAppliquer } from '../serveur/edition-lots.mjs';
import { ancienneEcritureDuMenage0144, rejouerLeJournal } from '../serveur/edition.mjs';
import { cleDeLigne } from '../src/lib/historique-site.mjs';
import { cleDeLotDe } from '../src/lib/lignes-d-avant-0168.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { chargerJournal } from './aide-journal.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('lots-passes-0168');
let n = 0;
const nouvelle = () => {
  n += 1;
  const dossier = join(racine, `essais${n}`);
  mkdirSync(dossier, { recursive: true });
  return { db: ouvrirBaseVivante(copieDeLaBaseLegere(racine, `b${n}`)), dossier };
};
const SOURCE = 'Essai › 0168';
/** Une classe et un emplacement d'inventaire libre (rang 90), lus avant d'écrire. */
const classeDEssai = (db) => db.prepare('SELECT id FROM classe ORDER BY id LIMIT 1').get().id;
const lireObjet = (db, classe, rang, option) => db.prepare('SELECT * FROM classe_objet_depart WHERE classe_id = ? AND rang = ? AND option = ?').get(classe, rang, option);

test('la clé de lot de classe_objet_depart est (classe_id, rang, option), celle de ses lots passés ; une autre table garde sa clé primaire', () => {
  const m = nouvelle();
  assert.deepEqual(cleDeLotDe('classe_objet_depart', ['id'], ['id', 'classe_id', 'rang', 'option', 'texte']), ['classe_id', 'rang', 'option']);
  assert.deepEqual(cleDeLotDe('classe_objet_depart', ['id'], ['id', 'texte']), ['id'], 'sans ses colonnes (une base d’avant), la clé reste celle de la table');
  assert.deepEqual(cleDeLotDe('classe', ['id'], ['id', 'nom']), ['id']);
  const ligne = m.db.prepare('SELECT * FROM classe_objet_depart ORDER BY id LIMIT 1').get();
  assert.ok(Number.isInteger(ligne.id), 'la table a un id entier (R376)');
  const attendue = { classe_id: ligne.classe_id, rang: ligne.rang, option: ligne.option };
  assert.deepEqual(cleDe(m.db, 'classe_objet_depart', { ...ligne }), attendue, 'le journal');
  assert.deepEqual(cleDeLigne(m.db, 'classe_objet_depart', { ...attendue }), attendue, 'l’historique du site, sans id');
  assert.deepEqual(COLONNES_DE_CONTENU_RETIREES.classe.slice(-4).sort(), ['bouclier_classe_max', 'inventaire_depart', 'maitrise_arme', 'maitrise_armure']);
  assert.deepEqual([...COLONNES_DE_CONTENU_RETIREES.classe_maitrise_arme].sort(), ['arme_cle', 'sauf_cle']);
  m.db.close();
});

test('un lot passé qui insère {classe_id, rang, option} se dépose, s’applique (id attribué) et s’annule ; la ligne ne change pas de clé', async () => {
  const m = nouvelle();
  const classe = classeDEssai(m.db);
  const cle = { classe_id: classe, rang: 90, option: 2 };
  assert.equal(lireObjet(m.db, classe, 90, 2), undefined);
  const fait = await deposerEtAppliquer(() => m.db, { format: FORMAT_DU_LOT, titre: 'Objet de départ d’essai', nature: 'decision', decision: 'R309',
    operations: [{ table: 'classe_objet_depart', cle, operation: 'inserer', apres: { ...cle, texte: 'Objet d’essai', objet_depart_id: null, origine: 'classes', source_ref: SOURCE } }] },
  { par: 'cle_de_depot', enArrierePlan: false, dossier: m.dossier, controle: { ouvertHorsEdition: true } });
  const posee = lireObjet(m.db, classe, 90, 2);
  assert.ok(posee && Number.isInteger(posee.id) && posee.texte === 'Objet d’essai', JSON.stringify(posee));
  // un second lot modifie cette ligne par la même clé, puis l'annulation du premier retire la ligne
  const modif = await deposerEtAppliquer(() => m.db, { format: FORMAT_DU_LOT, titre: 'Objet de départ d’essai 2', nature: 'decision', decision: 'R309',
    operations: [{ table: 'classe_objet_depart', cle, operation: 'modifier', avant: { texte: 'Objet d’essai' }, apres: { texte: 'Objet changé' } }] },
  { par: 'cle_de_depot', enArrierePlan: false, dossier: m.dossier, controle: { ouvertHorsEdition: true } });
  assert.equal(lireObjet(m.db, classe, 90, 2).texte, 'Objet changé');
  assert.equal(annuler(m.db, modif.id).etat, 'annule');
  assert.equal(lireObjet(m.db, classe, 90, 2).texte, 'Objet d’essai');
  assert.equal(lireObjet(m.db, classe, 90, 2).id, posee.id, 'l’id ne change pas');
  assert.equal(annuler(m.db, fait.id).etat, 'annule');
  assert.equal(lireObjet(m.db, classe, 90, 2), undefined);
  m.db.close();
});

test('le journal d’un lot passé (clé sans id, colonnes retirées de classe et de classe_maitrise_arme) se rejoue sans conflit', () => {
  const m = nouvelle();
  const classe = classeDEssai(m.db);
  const cle = { classe_id: classe, rang: 91, option: 1 };
  const arme = m.db.prepare('SELECT classe_id, rang FROM classe_maitrise_arme LIMIT 1').get();
  m.db.exec('PRAGMA foreign_keys = OFF');
  m.db.exec('BEGIN');
  chargerJournal(m.db, { format: 'maverick-edition/1', lots: [{ id: 'lot-passe-0168', fait_le: '2026-12-10T00:00:00Z', resume: 'lot d’avant la 0168', modifications: [
    { rang: 1, table: 'classe_objet_depart', cle, operation: 'inserer', avant: null, apres: { ...cle, texte: 'Objet passé', objet_depart_id: null, origine: 'classes', source_ref: SOURCE } },
    { rang: 2, table: 'classe', cle: { id: classe }, operation: 'modifier', avant: { inventaire_depart: 'a', bouclier_classe_max: 1 }, apres: { inventaire_depart: 'a, Objet passé', bouclier_classe_max: 1 } },
    { rang: 3, table: 'classe_maitrise_arme', cle: { classe_id: arme.classe_id, rang: arme.rang }, operation: 'modifier', avant: { arme_cle: 'a' }, apres: { arme_cle: 'b' } },
  ] }] });
  const bilan = rejouerLeJournal(m.db);
  assert.equal(bilan.conflits, 0, JSON.stringify(bilan));
  assert.deepEqual(m.db.prepare('SELECT etat FROM modification WHERE lot_id = ? ORDER BY rang').all('lot-passe-0168').map((x) => x.etat), ['en_attente', 'integree', 'integree']);
  assert.equal(lireObjet(m.db, classe, 91, 1).texte, 'Objet passé');
  m.db.exec('ROLLBACK');
  m.db.close();
});

test('l’adaptateur du journal ôte les colonnes retirées de classe et de classe_maitrise_arme, et saute la modification qui ne portait qu’elles', () => {
  const m = nouvelle();
  const adapte = ancienneEcritureDuMenage0144(m.db);
  const ecriture = (table, avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: table, cle: JSON.stringify({ id: 'k' }), operation: 'modifier', avant: JSON.stringify(avant), apres: JSON.stringify(apres) });
  for (const table of ['classe', 'classe_maitrise_arme']) {
    const retirees = Object.fromEntries(COLONNES_DE_CONTENU_RETIREES[table].map((c) => [c, 'x']));
    assert.equal(adapte(ecriture(table, retirees, retirees)).sansEffet, true, `${table} : seules les colonnes retirées`);
    const mixte = adapte(ecriture(table, { ...retirees, _autre: 'a' }, { ...retirees, _autre: 'b' }));
    assert.deepEqual([JSON.parse(mixte.avant), JSON.parse(mixte.apres)], [{ _autre: 'a' }, { _autre: 'b' }], table);
  }
  m.db.close();
});
