// La liste des propositions (serveur/edition-lots.mjs#lister, F15) ne charge plus le contenu, l'aperçu ni le bilan en entier : elle en tire en SQL le nombre
// d'opérations, le verdict, `application`, `refus` et le nombre de lignes annulées. Pour chaque état (proposé, appliqué, annulé, refusé), elle doit rendre ce que
// donne la lecture en JavaScript des mêmes colonnes. Base : le schéma seul (aucun contenu), lots posés en SQL.
//   node --test test/serveur-edition-lots-liste.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { lister } from '../serveur/edition-lots.mjs';

const SCHEMA = new URL('../../data/schema.sql', import.meta.url);
const T = (n) => `2026-01-0${n}T10:00:00Z`;

test('la liste tire du contenu, de l’essai et du bilan ce que le détail en lit, dans chaque état', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(readFileSync(SCHEMA, 'utf8'));
  const journal = (id) => db.prepare("INSERT INTO modification_lot (id, fait_le, resume) VALUES (?, ?, 'essai')").run(id, T(5));
  journal('j1');
  journal('j2');
  const operations = (k) => JSON.stringify({ operations: Array.from({ length: k }, (_, i) => ({ table: 'metier', rang: i })) });
  const inserer = (l) => db.prepare(
    `INSERT INTO lot_de_changements (id, depose_le, titre, nature, contenu, etat, essai, essaye_le, decide_le, lot_id, annule_le, annulation_lot_id, bilan)
     VALUES (:id, :depose_le, :titre, 'code', :contenu, :etat, :essai, :essaye_le, :decide_le, :lot_id, :annule_le, :annulation_lot_id, :bilan)`,
  ).run({ essai: null, essaye_le: null, decide_le: null, lot_id: null, annule_le: null, annulation_lot_id: null, bilan: null, ...l });
  const essai = (extra = {}) => JSON.stringify({ verdict: 'pret', apercu: ['x'.repeat(50)], ...extra });
  inserer({ id: 'a-propose', depose_le: T(1), titre: 'proposé', contenu: operations(3), etat: 'propose' });
  inserer({ id: 'b-propose-essaye', depose_le: T(2), titre: 'essayé', contenu: operations(1), etat: 'propose', essai: essai(), essaye_le: T(2) });
  inserer({
    id: 'c-refuse', depose_le: T(3), titre: 'refusé', contenu: operations(2), etat: 'refuse', essai: essai({ verdict: 'en_echec', refus_du_depot: { motifs: ['m'], par: 'cle_de_depot' } }),
    essaye_le: T(3), decide_le: T(3),
  });
  inserer({
    id: 'd-applique', depose_le: T(4), titre: 'appliqué', contenu: operations(2), etat: 'applique', essai: essai(), essaye_le: T(4), decide_le: T(4), lot_id: 'j1',
    bilan: JSON.stringify({ application: 'depot', ecrites: 2 }),
  });
  inserer({
    id: 'e-annule', depose_le: T(4), titre: 'annulé', contenu: operations(0), etat: 'annule', essai: essai(), essaye_le: T(4), decide_le: T(4), lot_id: 'j2', annule_le: T(5),
    annulation_lot_id: 'j1', bilan: JSON.stringify({ application: { par: 'clic' }, lignes_annulees: { 1: {}, 2: {} } }),
  });

  const liste = lister(db);
  const attendu = db.prepare('SELECT * FROM lot_de_changements').all().map((l) => {
    const e = l.essai ? JSON.parse(l.essai) : null;
    const b = l.bilan ? JSON.parse(l.bilan) : null;
    return {
      id: l.id, depose_le: l.depose_le, titre: l.titre, nature: l.nature, decision: null, auteur: null, etat: l.etat, essaye_le: l.essaye_le, decide_le: l.decide_le,
      lot_id: l.lot_id, annule_le: l.annule_le, annulation_lot_id: l.annulation_lot_id, operations: JSON.parse(l.contenu).operations.length, verdict: e?.verdict ?? null,
      application: b?.application ?? null, refus: e?.refus_du_depot ?? null, lignes_annulees: Object.keys(b?.lignes_annulees ?? {}).length,
    };
  });
  assert.equal(liste.length, attendu.length);
  for (const a of attendu) {
    const { lignes_nettes: _n, ecart_production: _e, ...rendu } = liste.find((l) => l.id === a.id);
    assert.deepEqual(rendu, a, a.id);
  }
  // les clés sont dans le même ordre pour tous (liste et détail partagent l'en-tête)
  assert.deepEqual(Object.keys(liste.find((l) => l.id === 'a-propose')).slice(0, 18), Object.keys(attendu[0]));
  // plus récent d'abord, puis par id
  assert.deepEqual(liste.map((l) => l.id), ['d-applique', 'e-annule', 'c-refuse', 'b-propose-essaye', 'a-propose']);
  db.close();
});
