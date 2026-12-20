// Édition de l'effet d'un bâton magique (baton_magique.bonus_brut, tableau « Bâtons magiques » de la page Ceinture ; R367) : la colonne se modifie, la case du
// tableau « Bonus passifs » de la page « Bâton magique » suit (ligne de la magie, colonne du niveau), aussi au rejeu du journal ; le reste de la ligne est figé,
// ni création ni suppression ; un effet non reconnu par la fiche reste du texte. Les tests lisent l'état avant d'écrire.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { rejouerLeJournal } from '../serveur/edition.mjs';
import { chargerJournal, journalExporte } from './aide-journal.mjs';
import { effetsDeBaton } from '../src/lib/ceinture-texte.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-batons');
let compteur = 0;
const vivante = () => ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(compteur += 1)}`) }).chemin);
const db = vivante();
const service = { base: () => db, etat: () => ({}), edition: true };
const enregistrer = (operations) =>
  traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'ressources/objets-a-la-ceinture/', operations }) }, service);
const PAGE = 'ressources/baton-magique';
const corps = (base = db) => base.prepare('SELECT corps_md FROM page WHERE id = ?').get(PAGE).corps_md;
/** Les cases de la ligne de la magie dans « Bonus passifs » (sans la case du nom). */
function casesDe(texte, nomDeMagie) {
  const l = texte.slice(texte.indexOf('## Bonus passifs')).split('\n').find((x) => x.startsWith('|') && x.split('|')[1].trim() === nomDeMagie);
  assert.ok(l, `${nomDeMagie} : ligne de Bonus passifs`);
  return l.split(/(?<!\\)\|/).slice(2, -1).map((c) => c.trim());
}
const baton = (niveau) => db.prepare(`SELECT b.*, m.nom AS magie FROM baton_magique b JOIN magie m ON m.id = b.magie_id WHERE b.niveau = ? ORDER BY b.id LIMIT 1`).get(niveau);

test('l’effet d’un bâton se modifie : la case de la page « Bâton magique » suit, les autres cases restent', () => {
  const b = baton(2);
  const avant = casesDe(corps(), b.magie);
  const nouveau = `${b.bonus_brut}\nEffet d’essai`;
  const r = enregistrer([{ op: 'modifier', table: 'baton_magique', cle: { id: b.id }, valeurs: { bonus_brut: nouveau } }]);
  assert.equal(r.statut, 200, r.corps);
  assert.equal(db.prepare('SELECT bonus_brut FROM baton_magique WHERE id = ?').get(b.id).bonus_brut, nouveau);
  const apres = casesDe(corps(), b.magie);
  assert.equal(apres[1], nouveau.split('\n').join('<br>'), 'case du niveau 2');
  assert.equal(apres[0], avant[0], 'niveau 1 inchangé');
  assert.equal(apres[2], avant[2], 'niveau 3 inchangé');
});

test('l’effet est obligatoire, le reste de la ligne figé, ni création ni suppression', () => {
  const b = baton(1);
  assert.equal(enregistrer([{ op: 'modifier', table: 'baton_magique', cle: { id: b.id }, valeurs: { bonus_brut: '' } }]).statut, 400);
  for (const c of ['magie_id', 'niveau', 'recette_id']) assert.ok(enregistrer([{ op: 'modifier', table: 'baton_magique', cle: { id: b.id }, valeurs: { [c]: b[c] } }]).statut >= 400, c);
  assert.ok(enregistrer([{ op: 'supprimer', table: 'baton_magique', cle: { id: b.id } }]).statut >= 400);
  assert.ok(enregistrer([{ op: 'creer', table: 'baton_magique', valeurs: { ...b, id: `${b.id}-essai` } }]).statut >= 400);
});

test('rejeu du journal : la même ligne et le même corps sur des règles neuves', () => {
  const b = baton(3);
  const nouveau = `${b.bonus_brut} (rejeu)`;
  assert.equal(enregistrer([{ op: 'modifier', table: 'baton_magique', cle: { id: b.id }, valeurs: { bonus_brut: nouveau } }]).statut, 200);
  const neuve = vivante();
  neuve.exec('PRAGMA foreign_keys = OFF');
  neuve.exec('BEGIN');
  chargerJournal(neuve, journalExporte(db));
  const sortie = {};
  rejouerLeJournal(neuve, sortie);
  neuve.exec('COMMIT');
  assert.deepEqual(sortie.illisibles, []);
  assert.equal(corps(neuve), corps());
  assert.equal(neuve.prepare('SELECT bonus_brut FROM baton_magique WHERE id = ?').get(b.id).bonus_brut, nouveau);
  neuve.close();
});

test('un effet écrit en texte libre reste affiché par la fiche : lu sans clé, rappelé tel qu’écrit, jamais compté', () => {
  const texte = 'Effet d’essai libre\nCoût sort -2';
  assert.deepEqual(effetsDeBaton(texte), [{ cle: null, valeur: null, texte: 'Effet d’essai libre' }, { cle: 'cout', valeur: -2, texte: 'Coût sort -2' }]);
});
