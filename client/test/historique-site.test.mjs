// Historique des modifications du site (lib/historique-site.mjs) sur une base synthétique : la table historique_modification de data/schema.sql,
// deux tables de règles (clé simple, clé composée déclarée dans un autre ordre que les colonnes) et des lots écrits hors de l'ordre de lecture.
// Pin d'import (valeurDImport, lignesDImport, effectifDImport) : l'état d'avant toute édition ; creee, supprimee, modifiee, touchee : ce que le site a fait.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ecrireUneTrace } from './aide-historique.mjs';
import { NATURES_DEFAITES, cleDeLigne, historiqueSite, lireHistorique, valeursDAvant } from '../src/lib/historique-site.mjs';

const schema = readFileSync(fileURLToPath(new URL('../../data/schema.sql', import.meta.url)), 'utf8');
const ddl = ['historique_lot', 'historique_modification'].map((t) => new RegExp(`CREATE TABLE ${t} \\([\\s\\S]*?\\) STRICT;`).exec(schema)[0]).join('\n');

function base() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec(ddl);
  db.exec(`CREATE TABLE metier (id TEXT NOT NULL PRIMARY KEY, nom TEXT NOT NULL, bonus TEXT, remarque TEXT) STRICT;
    CREATE TABLE race_magie (magie_id TEXT NOT NULL, race_id TEXT NOT NULL, acces INTEGER NOT NULL, PRIMARY KEY (race_id, magie_id)) STRICT;`);
  return db;
}
const inserer = (db, table, ligne) => {
  const cols = Object.keys(ligne);
  db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...Object.values(ligne));
};
const noter = (db, [lot, rang, faitLe], table, cle, operation, avant, apres) => ecrireUneTrace(db, { lot, rang, faitLe, table, cle, operation, avant, apres });

// Import : forgeron, mineur, sapeur, bousier ; race_magie (orios, feu) et (orios, eau). Puis le site, en trois lots écrits dans le désordre :
//   lot-b (10:00) forgeron.bonus +3 → +4 ; pêcheur créé ; bousier supprimé ; (orios, feu) acces 1 → 0
//   lot-a (10:05) forgeron.bonus +4 → +5 et remarque ; sapeur supprimé puis recréé ; mineur.nom ; pêcheur supprimé ; (eau, orios) supprimée
//   lot-c (10:05, après lot-a dans l'ordre (fait_le, lot_id)) : (orios, ombre) créée
function scenario() {
  const db = base();
  inserer(db, 'metier', { id: 'forgeron', nom: 'Forgeron', bonus: '+5', remarque: 'Note.' });
  inserer(db, 'metier', { id: 'mineur', nom: 'Mineur (corrigé)', bonus: '+1', remarque: null });
  inserer(db, 'metier', { id: 'sapeur', nom: 'Sapeur', bonus: '+9', remarque: null });
  inserer(db, 'race_magie', { magie_id: 'feu', race_id: 'orios', acces: 0 });
  inserer(db, 'race_magie', { magie_id: 'ombre', race_id: 'orios', acces: 1 });
  noter(db, ['lot-c', 1, '2026-10-10T10:05:00Z'], 'race_magie', { race_id: 'orios', magie_id: 'ombre' }, 'inserer', null, { magie_id: 'ombre', race_id: 'orios', acces: 1 });
  noter(db, ['lot-a', 1, '2026-10-10T10:05:00Z'], 'metier', { id: 'forgeron' }, 'modifier', { bonus: '+4', remarque: null }, { bonus: '+5', remarque: 'Note.' });
  noter(db, ['lot-a', 2, '2026-10-10T10:05:00Z'], 'metier', { id: 'sapeur' }, 'supprimer', { id: 'sapeur', nom: 'Sapeur', bonus: '+2', remarque: null }, null);
  noter(db, ['lot-a', 3, '2026-10-10T10:05:00Z'], 'metier', { id: 'sapeur' }, 'inserer', null, { id: 'sapeur', nom: 'Sapeur', bonus: '+9', remarque: null });
  noter(db, ['lot-a', 4, '2026-10-10T10:05:00Z'], 'metier', { id: 'mineur' }, 'modifier', { nom: 'Mineur' }, { nom: 'Mineur (corrigé)' });
  noter(db, ['lot-a', 5, '2026-10-10T10:05:00Z'], 'metier', { id: 'pecheur' }, 'supprimer', { id: 'pecheur', nom: 'Pêcheur', bonus: '+1', remarque: null }, null);
  // clé écrite dans l'ordre des colonnes (magie_id, race_id) et non de la clé primaire (race_id, magie_id) : même ligne
  noter(db, ['lot-a', 6, '2026-10-10T10:05:00Z'], 'race_magie', { magie_id: 'eau', race_id: 'orios' }, 'supprimer', { magie_id: 'eau', race_id: 'orios', acces: 1 }, null);
  noter(db, ['lot-b', 1, '2026-10-10T10:00:00Z'], 'metier', { id: 'forgeron' }, 'modifier', { bonus: '+3' }, { bonus: '+4' });
  noter(db, ['lot-b', 2, '2026-10-10T10:00:00Z'], 'metier', { id: 'pecheur' }, 'inserer', null, { id: 'pecheur', nom: 'Pêcheur', bonus: '+1', remarque: null });
  noter(db, ['lot-b', 3, '2026-10-10T10:00:00Z'], 'metier', { id: 'bousier' }, 'supprimer', { id: 'bousier', nom: 'Bousier', bonus: '+2', remarque: 'Trace.' }, null);
  noter(db, ['lot-b', 4, '2026-10-10T10:00:00Z'], 'race_magie', { race_id: 'orios', magie_id: 'feu' }, 'modifier', { acces: 1 }, { acces: 0 });
  return db;
}

test('lecture : ordre (fait_le, lot_id, rang), clé dans l’ordre de la clé primaire', () => {
  const db = scenario();
  const e = lireHistorique(db);
  assert.deepEqual(e.map((m) => `${m.lot}#${m.rang}`), ['lot-b#1', 'lot-b#2', 'lot-b#3', 'lot-b#4', 'lot-a#1', 'lot-a#2', 'lot-a#3', 'lot-a#4', 'lot-a#5', 'lot-a#6', 'lot-c#1']);
  assert.equal(e[9].texte, '{"race_id":"orios","magie_id":"eau"}');
  assert.deepEqual(cleDeLigne(db, 'race_magie', { acces: 3, magie_id: 'x', race_id: 'y' }), { race_id: 'y', magie_id: 'x' });
  assert.throws(() => cleDeLigne(db, 'race_magie', { race_id: 'y' }), /clé incomplète/);
});

test('creee, supprimee, modifiee, touchee', () => {
  const h = historiqueSite(scenario());
  assert.equal(h.vide, false);
  assert.equal(h.creee('race_magie', { magie_id: 'ombre', race_id: 'orios' }), true);
  assert.equal(h.creee('metier', { id: 'pecheur' }), false, 'créé puis supprimé : rien');
  assert.equal(h.supprimee('metier', { id: 'pecheur' }), false, 'créé puis supprimé : il n’était pas dans l’import');
  assert.equal(h.supprimee('metier', { id: 'bousier' }), true);
  assert.equal(h.supprimee('race_magie', { race_id: 'orios', magie_id: 'eau' }), true);
  assert.equal(h.creee('metier', { id: 'sapeur' }), false, 'supprimé puis recréé : ni créé…');
  assert.equal(h.supprimee('metier', { id: 'sapeur' }), false, '… ni supprimé');
  assert.equal(h.modifiee('metier', { id: 'sapeur' }, 'bonus'), true, '… mais réécrit');
  assert.equal(h.modifiee('metier', { id: 'forgeron' }, 'bonus'), true);
  assert.equal(h.modifiee('metier', { id: 'forgeron' }, 'nom'), false);
  assert.equal(h.modifiee('metier', { id: 'forgeron' }), true);
  assert.equal(h.modifiee('metier', { id: 'bousier' }, 'bonus'), false, 'une ligne supprimée n’est pas « modifiée »');
  assert.equal(h.modifiee('race_magie', { race_id: 'orios', magie_id: 'ombre' }, 'acces'), true, 'toute colonne d’une ligne créée');
  assert.equal(h.touchee('metier', { id: 'bousier' }, 'nom'), true);
  assert.equal(h.touchee('metier', { id: 'forgeron' }, 'nom'), false);
  assert.equal(h.touchee('metier', { id: 'forgeron' }), true);
  assert.equal(h.touchee('metier', { id: 'inconnu' }), false);
  assert.deepEqual(h.tables().sort(), ['metier', 'race_magie']);
  assert.deepEqual(h.lignesTouchees('race_magie'), [{ race_id: 'orios', magie_id: 'feu' }, { race_id: 'orios', magie_id: 'eau' }, { race_id: 'orios', magie_id: 'ombre' }]);
});

test('valeurDImport : avant de la première modification de la colonne, sinon la valeur actuelle ; undefined pour une ligne créée', () => {
  const h = historiqueSite(scenario());
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'bonus'), '+3', 'deux modifications : la première dit l’import');
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'remarque'), null);
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'nom'), 'Forgeron', 'colonne non touchée : la valeur actuelle, lue dans la base');
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'nom', 'donnée'), 'donnée', 'ou celle que l’appelant donne');
  assert.equal(h.valeurDImport('metier', { id: 'bousier' }, 'remarque'), 'Trace.', 'ligne supprimée : sa ligne entière');
  assert.equal(h.valeurDImport('metier', { id: 'sapeur' }, 'bonus'), '+2', 'supprimée puis recréée : la valeur d’avant la suppression');
  assert.equal(h.valeurDImport('metier', { id: 'pecheur' }, 'nom'), undefined);
  assert.equal(h.valeurDImport('race_magie', { magie_id: 'ombre', race_id: 'orios' }, 'acces'), undefined);
  assert.equal(h.valeurDImport('race_magie', { race_id: 'orios', magie_id: 'feu' }, 'acces'), 1);
  assert.equal(h.valeurDImport('metier', { id: 'inconnu' }, 'nom'), undefined, 'ni historique ni ligne');
  assert.deepEqual(h.ligneDImport('metier', { id: 'forgeron' }), { id: 'forgeron', nom: 'Forgeron', bonus: '+3', remarque: null });
  assert.equal(h.ligneDImport('race_magie', { race_id: 'orios', magie_id: 'ombre' }), null);
});

test('lignesDImport et effectifDImport : l’état d’avant toute édition du site', () => {
  const db = scenario();
  const h = historiqueSite(db);
  assert.deepEqual(h.lignesDImport('metier'), [
    { id: 'forgeron', nom: 'Forgeron', bonus: '+3', remarque: null },
    { id: 'mineur', nom: 'Mineur', bonus: '+1', remarque: null },
    { id: 'sapeur', nom: 'Sapeur', bonus: '+2', remarque: null },
    { id: 'bousier', nom: 'Bousier', bonus: '+2', remarque: 'Trace.' },
  ]);
  assert.equal(h.effectifDImport('metier'), 4);
  assert.deepEqual(h.lignesDImport('race_magie').map((l) => `${l.race_id}/${l.magie_id}=${l.acces}`), ['orios/feu=1', 'orios/eau=1']);
  assert.equal(h.effectifDImport('race_magie'), 2);
  const lignes = db.prepare("SELECT * FROM metier WHERE id <> 'mineur'").all();
  assert.deepEqual(h.lignesDImport('metier', lignes).map((l) => l.id), ['forgeron', 'sapeur', 'bousier'], 'sur les lignes données');
});

test('lignesRemaniees : créées ou supprimées par le site, ou ces colonnes réécrites ; chacune telle que le site l’a vue en dernier', () => {
  const h = historiqueSite(scenario());
  assert.deepEqual(h.lignesRemaniees('metier').map((l) => l.id).sort(), ['bousier', 'pecheur', 'sapeur'], 'créées ou supprimées (le pêcheur créé puis supprimé compris)');
  assert.deepEqual(h.lignesRemaniees('metier', ['nom']).map((l) => l.id).sort(), ['bousier', 'mineur', 'pecheur', 'sapeur']);
  assert.deepEqual(h.lignesRemaniees('metier', ['bonus']).find((l) => l.id === 'forgeron'), { id: 'forgeron', bonus: '+5', remarque: 'Note.' }, 'sa clé et les colonnes notées par le site');
  assert.deepEqual(h.lignesRemaniees('metier').find((l) => l.id === 'bousier'), { id: 'bousier', nom: 'Bousier', bonus: '+2', remarque: 'Trace.' }, 'supprimée : la ligne d’avant');
  assert.deepEqual(h.lignesRemaniees('race_magie').map((l) => `${l.race_id}/${l.magie_id}`), ['orios/eau', 'orios/ombre']);
  assert.deepEqual(h.lignesRemaniees('inconnue'), []);
});

test('base sans modification, ou sans la table : l’import est l’état courant', () => {
  const db = base();
  inserer(db, 'metier', { id: 'forgeron', nom: 'Forgeron', bonus: '+3', remarque: null });
  const h = historiqueSite(db);
  assert.equal(h.vide, true);
  assert.equal(h.effectifDImport('metier'), 1);
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'bonus'), '+3');
  assert.equal(h.creee('metier', { id: 'forgeron' }), false);
  const nue = new DatabaseSync(':memory:');
  nue.exec('CREATE TABLE metier (id TEXT NOT NULL PRIMARY KEY, nom TEXT) STRICT');
  assert.deepEqual(lireHistorique(nue), []);
  assert.equal(historiqueSite(nue).effectifDImport('metier'), 0);
});

// Nature des traces (R275, migration 0127) : seules `saisie` et `decision` sont « le site » ; `source`, `migration` et `code` sont le contenu de référence.
test('nature : une trace de nature source, migration ou code n’est jamais défaite ; saisie et décision le sont (R275)', () => {
  const db = base();
  inserer(db, 'metier', { id: 'forgeron', nom: 'Forgeron', bonus: '+9', remarque: null });
  inserer(db, 'metier', { id: 'mineur', nom: 'Mineur', bonus: '+1', remarque: null });
  const poser = (lot, rang, nature, decision, cle, avant, apres) => ecrireUneTrace(db, { lot, rang, faitLe: `2026-10-10T10:0${rang}:00Z`, table: 'metier', cle, operation: 'modifier', avant, apres, nature, decision });
  // forgeron.bonus : +3 (import) → +4 (une source) → +5 (une saisie) → +9 (une décision R275) ; mineur.nom : un recalcul du code, une migration
  poser('l1', 1, 'source', null, { id: 'forgeron' }, { bonus: '+3' }, { bonus: '+4' });
  poser('l2', 1, 'saisie', null, { id: 'forgeron' }, { bonus: '+4' }, { bonus: '+5' });
  poser('l3', 1, 'decision', 'R275', { id: 'forgeron' }, { bonus: '+5' }, { bonus: '+9' });
  poser('l4', 1, 'code', null, { id: 'mineur' }, { nom: 'Mineur d’avant' }, { nom: 'Mineur' });
  poser('l5', 1, 'migration', null, { id: 'mineur' }, { nom: 'Mineur' }, { nom: 'Mineur' });

  assert.deepEqual(NATURES_DEFAITES, ['saisie', 'decision']);
  assert.deepEqual(lireHistorique(db).map((e) => e.lot), ['l2', 'l3'], 'seules les traces que le site défait');
  assert.deepEqual(lireHistorique(db).map((e) => [e.nature, e.decision]), [['saisie', null], ['decision', 'R275']]);
  assert.deepEqual(lireHistorique(db, { natures: null }).map((e) => e.nature), ['source', 'saisie', 'decision', 'code', 'migration']);
  const h = historiqueSite(db);
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'bonus'), '+4', 'l’import garde ce que la source a écrit : défaire le site s’arrête là');
  assert.equal(h.valeurDImport('metier', { id: 'mineur' }, 'nom'), 'Mineur', 'une trace du code ou d’une migration n’est pas défaite');
  assert.equal(h.modifiee('metier', { id: 'mineur' }, 'nom'), false);
  assert.equal(h.touchee('metier', { id: 'mineur' }), false);
  assert.equal(h.vide, false);
  assert.equal(h.ligneDImport('metier', { id: 'forgeron' }).bonus, '+4');
  assert.deepEqual(h.lignesDImport('metier').find((l) => l.id === 'mineur'), { id: 'mineur', nom: 'Mineur', bonus: '+1', remarque: null });
  // les noms d'avant (valeursDAvant) : un ancien nom reste un ancien nom, d'où que vienne le renommage
  assert.deepEqual([...valeursDAvant(db, 'metier', 'nom')], [['{"id":"mineur"}', ['Mineur d’avant']]]);

  // aucune trace défaisable : l'historique est vide pour les tests d'import
  db.exec("DELETE FROM historique_modification WHERE lot_id IN (SELECT lot_id FROM historique_lot WHERE nature IN ('saisie', 'decision'))");
  assert.equal(historiqueSite(db).vide, true);
});

test('annulation : la page qu’elle réécrit sans que le lot annulé l’ait touchée n’entre pas dans l’import ; ce que le lot avait écrit, si (R275)', () => {
  const db = base();
  inserer(db, 'metier', { id: 'forgeron', nom: 'Droite', bonus: '+3', remarque: null }); // la table, comme armure_emplacement
  inserer(db, 'metier', { id: 'mineur', nom: 'Mineur', bonus: '+1', remarque: '| Droite |' }); // le corps de page qui la recopie
  const poser = (lot, rang, minute, resume, nature, decision, cle, avant, apres) => ecrireUneTrace(db, { lot, rang, faitLe: `2026-10-10T10:0${minute}:00Z`, resume, table: 'metier', cle, operation: 'modifier', avant, apres, nature, decision });
  // le lot source ne change que la table (le corps portait déjà « Droite ») ; son annulation la remet et réécrit le corps ; la décision refait les deux
  poser('l1', 1, 1, 'Renommage', 'source', null, { id: 'forgeron' }, { nom: 'Droit' }, { nom: 'Droite' });
  poser('l2', 1, 2, 'Annulation d’une ligne de « Renommage » : Pièce', 'source', null, { id: 'forgeron' }, { nom: 'Droite' }, { nom: 'Droit' });
  poser('l2', 2, 2, 'Annulation d’une ligne de « Renommage » : Pièce', 'source', null, { id: 'mineur' }, { remarque: '| Droite |' }, { remarque: '| Droit |' });
  poser('l3', 1, 3, 'Renommage (R10)', 'decision', 'R10', { id: 'forgeron' }, { nom: 'Droit' }, { nom: 'Droite' });
  poser('l3', 2, 3, 'Renommage (R10)', 'decision', 'R10', { id: 'mineur' }, { remarque: '| Droit |' }, { remarque: '| Droite |' });
  // une annulation entière d'un lot qui avait écrit la cellule reste le contenu de référence ; un titre d'annulation sans lot annulé aussi
  poser('l4', 1, 4, 'Bonus', 'source', null, { id: 'forgeron' }, { bonus: '+1' }, { bonus: '+2' });
  poser('l5', 1, 5, 'Annulation de « Bonus »', 'source', null, { id: 'forgeron' }, { bonus: '+2' }, { bonus: '+1' });
  poser('l6', 1, 6, 'Bonus (R10)', 'decision', 'R10', { id: 'forgeron' }, { bonus: '+1' }, { bonus: '+3' });
  poser('l7', 1, 7, 'Annulation de « Lot inconnu »', 'source', null, { id: 'mineur' }, { bonus: '+0' }, { bonus: '+1' });

  const h = historiqueSite(db);
  assert.equal(h.valeurDImport('metier', { id: 'mineur' }, 'remarque'), '| Droite |', 'le corps d’avant l’annulation');
  assert.equal(h.ligneDImport('metier', { id: 'mineur' }).remarque, '| Droite |');
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'nom'), 'Droit', 'la table : l’annulation du lot source compte');
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'bonus'), '+1', 'une annulation de ce que le lot a écrit n’est pas défaite');
  assert.equal(h.valeurDImport('metier', { id: 'mineur' }, 'bonus'), '+1', 'sans lot annulé retrouvé : contenu de référence');
  assert.deepEqual(lireHistorique(db).filter((e) => e.nature === 'source').map((e) => [e.lot, e.rang]), [['l2', 2]], 'la seule trace source défaite');
  assert.equal(lireHistorique(db, { natures: null }).find((e) => e.lot === 'l2' && e.rang === 2).nature, 'source', 'la trace garde sa nature');
});

test('annulation : les titres que le service écrit sont ceux que l’historique reconnaît', () => {
  const service = readFileSync(fileURLToPath(new URL('../serveur/edition-lots.mjs', import.meta.url)), 'utf8');
  assert.ok(service.includes('`Annulation de « ${ligne.titre} »`'));
  assert.ok(service.includes('`Annulation d’une ligne de « ${ligne.titre} » : ${libelle}`.slice(0, 300)'));
});

test('recalcul (« Tout recalculer », nature code) : refait depuis les tables du moment, il porte le site, et il est défait comme lui (2026-12-04 : les races qui nommaient l’Archimage)', () => {
  const db = base();
  inserer(db, 'metier', { id: 'forgeron', nom: 'Omnittant', bonus: '+1', remarque: null }); // la table, comme classe
  inserer(db, 'metier', { id: 'mineur', nom: 'Mineur', bonus: '+1', remarque: '| Omnittant |' }); // le corps de page dérivé de la table
  const poser = (lot, minute, resume, nature, cle, avant, apres) => ecrireUneTrace(db, { lot, rang: 1, faitLe: `2026-10-10T10:0${minute}:00Z`, resume, table: 'metier', cle, operation: 'modifier', avant, apres, nature,
    decision: nature === 'decision' ? 'R10' : null });
  // une migration réécrit le corps ; la décision renomme la table sans refaire le corps ; le recalcul le rattrape
  poser('l1', 1, 'Migration', 'migration', { id: 'mineur' }, { remarque: '| Archi |' }, { remarque: '| Archimage |' });
  poser('l2', 2, 'Omnittant remplace l’Archimage', 'decision', { id: 'forgeron' }, { nom: 'Archimage' }, { nom: 'Omnittant' });
  poser('l3', 3, 'Recalcul après un changement de code : 1 page refaite', 'code', { id: 'mineur' }, { remarque: '| Archimage |' }, { remarque: '| Omnittant |' });
  // un lot de nature code qui n'est pas un recalcul reste le contenu de référence
  poser('l4', 4, 'essai', 'code', { id: 'mineur' }, { bonus: '+0' }, { bonus: '+1' });
  const h = historiqueSite(db);
  assert.equal(h.valeurDImport('metier', { id: 'mineur' }, 'remarque'), '| Archimage |', 'le corps que la migration a laissé');
  assert.equal(h.ligneDImport('metier', { id: 'mineur' }).remarque, '| Archimage |');
  assert.equal(h.modifiee('metier', { id: 'mineur' }, 'remarque'), true);
  assert.equal(h.modifiee('metier', { id: 'mineur' }, 'bonus'), false);
  assert.equal(h.valeurDImport('metier', { id: 'mineur' }, 'bonus'), '+1');
  assert.deepEqual(lireHistorique(db).map((e) => e.lot), ['l2', 'l3'], 'la décision et le recalcul');
  assert.equal(lireHistorique(db, { natures: null }).find((e) => e.lot === 'l3').nature, 'code', 'la trace garde sa nature');
  // le titre que le service écrit (serveur/edition-lots.mjs#titreDuRecalcul)
  const service = readFileSync(fileURLToPath(new URL('../serveur/edition-lots.mjs', import.meta.url)), 'utf8');
  assert.ok(service.includes('`Recalcul après un changement de code : ${'));
});

test('lot source qui change des lignes de table : le corps de page qu\u2019il refait (corps_md seul) est défait comme le site ; sa table, non (2026-12-17, R91)', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec(ddl);
  db.exec('CREATE TABLE page (id TEXT NOT NULL PRIMARY KEY, corps_md TEXT, titre TEXT) STRICT');
  db.exec('CREATE TABLE arme (id TEXT NOT NULL PRIMARY KEY, effet TEXT) STRICT');
  db.exec("INSERT INTO page VALUES ('p', 'sans fil', 'T'), ('q', 'B', 'U')");
  db.exec("INSERT INTO arme VALUES ('a', 'neuf')");
  const poser = (lot, rang, table, cle, avant, apres, nature) => ecrireUneTrace(db, { lot, rang, faitLe: `2026-10-10T10:0${lot[1]}:00Z`, table, cle, operation: 'modifier', avant, apres, nature });
  poser('l1', 1, 'page', { id: 'p' }, { corps_md: 'avec fil' }, { corps_md: 'sans fil' }, 'saisie');
  poser('l2', 1, 'arme', { id: 'a' }, { effet: 'ancien' }, { effet: 'neuf' }, 'source');
  poser('l2', 2, 'page', { id: 'p' }, { corps_md: 'sans fil' }, { corps_md: 'sans fil, effet neuf' }, 'source');
  poser('l2', 3, 'page', { id: 'q' }, { corps_md: 'A' }, { corps_md: 'B' }, 'source');
  poser('l2', 4, 'page', { id: 'q' }, { titre: 'S' }, { titre: 'U' }, 'source');
  const h = historiqueSite(db);
  assert.equal(h.valeurDImport('page', { id: 'p' }, 'corps_md'), 'avec fil');
  assert.equal(h.valeurDImport('arme', { id: 'a' }, 'effet'), 'ancien'.replace('ancien', 'neuf'), 'la table : le lot source est l’import');
  assert.equal(h.valeurDImport('page', { id: 'q' }, 'corps_md'), 'A', 'le corps refait par le lot est défait');
  assert.equal(h.valeurDImport('page', { id: 'q' }, 'titre'), 'U', 'une autre colonne de page reste l’import : la valeur après le lot');
});

/** Les deux formes d'avant la 0180 : l'en-tête du lot recopié sur chaque ligne de historique_modification, sans (avant la 0127) ou avec `nature` et `decision`. */
const ANCIENNE_TABLE = `CREATE TABLE historique_modification (lot_id TEXT NOT NULL, rang INTEGER NOT NULL, fait_le TEXT NOT NULL, resume TEXT NOT NULL, version TEXT, table_nom TEXT NOT NULL,
  cle TEXT NOT NULL, operation TEXT NOT NULL, avant TEXT, apres TEXT${'%'}, PRIMARY KEY (lot_id, rang)) STRICT`;
for (const [titre, colonnes, valeurs, attendu] of [
  ['avant la 0127 (sans `nature`) : lu comme des saisies', '', [], ['saisie', null]],
  ['avant la 0180 (l’en-tête sur chaque ligne) : lu avec sa nature', ', nature TEXT NOT NULL DEFAULT \'saisie\', decision TEXT', ['decision', 'R12'], ['decision', 'R12']],
]) {
  test(`une base d’${titre}`, () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec(ANCIENNE_TABLE.replace('%', colonnes));
    db.exec('CREATE TABLE metier (id TEXT NOT NULL PRIMARY KEY, nom TEXT NOT NULL, bonus TEXT, remarque TEXT) STRICT');
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'historique_lot'").get(), undefined, 'pas de table de lot');
    inserer(db, 'metier', { id: 'forgeron', nom: 'Forgeron', bonus: '+5', remarque: null });
    const cols = ['lot_id', 'rang', 'fait_le', 'resume', 'table_nom', 'cle', 'operation', 'avant', 'apres', ...(valeurs.length ? ['nature', 'decision'] : [])];
    db.prepare(`INSERT INTO historique_modification (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
      .run('l1', 1, '2026-10-10T10:00:00Z', 'essai', 'metier', '{"id":"forgeron"}', 'modifier', '{"bonus":"+3"}', '{"bonus":"+5"}', ...valeurs);
    const [e] = lireHistorique(db, { natures: null });
    assert.deepEqual([e.nature, e.decision], attendu);
    assert.equal(e.faitLe, '2026-10-10T10:00:00Z');
    if (attendu[0] === 'saisie') assert.equal(historiqueSite(db).valeurDImport('metier', { id: 'forgeron' }, 'bonus'), '+3');
  });
}

test('lireHistorique : l’en-tête du lot (instant, résumé, version) vient de historique_lot, une seule fois par lot, dans l’ordre (fait_le, lot, rang)', () => {
  const db = base();
  db.exec("CREATE TABLE note_version (version TEXT PRIMARY KEY) STRICT; INSERT INTO note_version VALUES ('1.2')");
  inserer(db, 'metier', { id: 'forgeron', nom: 'Forgeron', bonus: '+5', remarque: null });
  ecrireUneTrace(db, { lot: 'b', rang: 1, faitLe: '2026-10-10T10:05:00Z', resume: 'Lot B', version: '1.2', table: 'metier', cle: { id: 'forgeron' }, operation: 'modifier', avant: { bonus: '+4' }, apres: { bonus: '+5' } });
  ecrireUneTrace(db, { lot: 'b', rang: 2, faitLe: '2026-10-10T10:05:00Z', resume: 'Lot B', version: '1.2', table: 'metier', cle: { id: 'forgeron' }, operation: 'modifier', avant: { nom: 'F' }, apres: { nom: 'Forgeron' } });
  ecrireUneTrace(db, { lot: 'a', rang: 1, faitLe: '2026-10-10T10:10:00Z', resume: 'Lot A', table: 'metier', cle: { id: 'forgeron' }, operation: 'modifier', avant: { bonus: '+3' }, apres: { bonus: '+4' } });
  const lues = lireHistorique(db);
  assert.deepEqual(lues.map((l) => [l.lot, l.rang, l.faitLe, l.resume, l.version]), [
    ['b', 1, '2026-10-10T10:05:00Z', 'Lot B', '1.2'], ['b', 2, '2026-10-10T10:05:00Z', 'Lot B', '1.2'], ['a', 1, '2026-10-10T10:10:00Z', 'Lot A', null]]);
  // un lot retiré emporte ses lignes (clé étrangère ON DELETE CASCADE de la 0180)
  db.exec('PRAGMA foreign_keys = ON');
  db.prepare('DELETE FROM historique_lot WHERE lot_id = ?').run('b');
  assert.equal(db.prepare('SELECT count(*) AS n FROM historique_modification').get().n, 1);
  // l'ordre de lecture ne parcourt pas l'historique en entier pour une lecture par lot : la clé (lot_id, rang) sert la jointure
  const plan = db.prepare('EXPLAIN QUERY PLAN SELECT h.lot_id FROM historique_modification h JOIN historique_lot l ON l.lot_id = h.lot_id ORDER BY l.fait_le, h.lot_id, h.rang').all().map((r) => r.detail).join(' | ');
  assert.match(plan, /historique_modification/);
  assert.doesNotMatch(plan, /SCAN l\b.*SCAN h\b/, plan);
});

test('nature : une saisie suivie, sur la même cellule, d’une trace code ou source n’est pas défaite : la cellule garde ce que le code a écrit (comme defaireLeSite)', () => {
  const db = base();
  inserer(db, 'metier', { id: 'forgeron', nom: 'Forgeron', bonus: '+9', remarque: null });
  inserer(db, 'metier', { id: 'mineur', nom: 'Mineur', bonus: '+5', remarque: null });
  const poser = (lot, rang, nature, cle, avant, apres) => ecrireUneTrace(db, { lot, rang, faitLe: `2026-10-10T10:0${rang}:00Z`, table: 'metier', cle, operation: 'modifier', avant, apres, nature });
  // forgeron : saisie +3 → +5, puis le code +5 → +9 ; la ligne vaut +9
  poser('l1', 1, 'saisie', { id: 'forgeron' }, { bonus: '+3' }, { bonus: '+5' });
  poser('l2', 2, 'code', { id: 'forgeron' }, { bonus: '+5' }, { bonus: '+9' });
  // mineur : le code +1 → +2, puis une saisie +2 → +5 ; la ligne vaut +5 (la saisie, la dernière, est défaite ; le code reste)
  poser('l3', 3, 'code', { id: 'mineur' }, { bonus: '+1' }, { bonus: '+2' });
  poser('l4', 4, 'saisie', { id: 'mineur' }, { bonus: '+2' }, { bonus: '+5' });
  const h = historiqueSite(db);
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'bonus'), '+9', 'la trace du code a le dernier mot : la saisie n’est pas défaite');
  assert.equal(h.valeurDImport('metier', { id: 'mineur' }, 'bonus'), '+2');
  assert.equal(h.ligneDImport('metier', { id: 'forgeron' }).bonus, '+9');
  assert.deepEqual(h.lignesDImport('metier').map((l) => [l.id, l.bonus]), [['forgeron', '+9'], ['mineur', '+2']]);
  assert.equal(h.valeurDImport('metier', { id: 'forgeron' }, 'bonus', '+5'), '+9', 'la valeur donnée n’y change rien : la trace du code a le dernier mot');
});
