// Bornes raciales (R324) dans les données lues : `chargerRaces` (pages de race) et `donneesDeRace` (mode modification) exposent, par race,
// `bornes` (lignes de race_restriction_carac jointes à caracteristique et à v_race_carac_borne), et la liste `caracteristiques` de la base avec
// ses bornes générales. Les valeurs ne sont pas figées : on compare aux tables, puis on pose une borne par le lot `bornes_de_race` dans une copie.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { donneesDeRace } from '../serveur/edition.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { chargerRaces } from '../src/lib/races-db.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('races-bornes-donnees');
const { chemin } = preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'db') });
const db = ouvrirBaseVivante(chemin);
const service = { base: () => db, etat: () => ({}), edition: true };
const lot = (operations) =>
  traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'races/x', operations }) }, service);
const constante = (id) => db.prepare('SELECT valeur FROM regle_constante WHERE id = ?').get(id).valeur;

const FORME = ['caracteristiqueId', 'caracteristique', 'operateur', 'valeur', 'minimum', 'maximum'];

test('chaque race expose exactement ses lignes de race_restriction_carac, dans l\'ordre des caractéristiques', () => {
  const { races } = chargerRaces(db);
  for (const [id, race] of races) {
    const attendu = db.prepare(
      `SELECT c.id AS caracteristiqueId, c.nom AS caracteristique, rr.operateur, rr.valeur, b.minimum, b.maximum
       FROM race_restriction_carac rr JOIN caracteristique c ON c.id = rr.caracteristique_id
       JOIN v_race_carac_borne b ON b.race_id = rr.race_id AND b.caracteristique_id = rr.caracteristique_id
       WHERE rr.race_id = ? ORDER BY c.ordre`,
    ).all(id).map((l) => ({ ...l }));
    assert.deepEqual(race.bornes, attendu, id);
    for (const b of race.bornes) assert.deepEqual(Object.keys(b).sort(), [...FORME].sort());
  }
  // une race sans borne en donne une liste vide, pas null ni absente
  const sans = [...races.values()].filter((r) => !db.prepare('SELECT 1 FROM race_restriction_carac WHERE race_id = ?').get(r.id));
  for (const r of sans) assert.deepEqual(r.bornes, []);
});

test('caracteristiques : toute la table, dans l\'ordre de la fiche, avec les bornes générales de regle_constante', () => {
  const attendu = db.prepare('SELECT id, nom FROM caracteristique ORDER BY ordre').all()
    .map((c) => ({ id: c.id, nom: c.nom, baseMin: constante('caracteristique.base_min'), baseMax: constante('caracteristique.base_max') }));
  assert.ok(attendu.length > 0);
  assert.deepEqual(chargerRaces(db).caracteristiques, attendu);
  const id = [...chargerRaces(db).races.keys()][0];
  assert.deepEqual(donneesDeRace(db, id).caracteristiques, attendu);
});

test('une borne posée par le lot bornes_de_race apparaît avec son minimum et son maximum, et disparaît quand on la retire (R324)', () => {
  const { races, caracteristiques } = chargerRaces(db);
  const race = [...races.values()].find((r) => r.bornes.length === 0);
  assert.ok(race, 'une race sans borne sert à l\'essai');
  const [c] = caracteristiques;
  const { baseMin, baseMax } = c;
  const valeur = baseMax; // « < baseMax » : maximum = baseMax - 1, minimum = baseMin
  const r = lot([{ op: 'bornes_de_race', race: race.id, caracteristique: c.id, operateur: '<', valeur }]);
  assert.equal(r.statut, 200, r.corps);
  const apres = chargerRaces(db).races.get(race.id).bornes;
  assert.deepEqual(apres, [{ caracteristiqueId: c.id, caracteristique: c.nom, operateur: '<', valeur, minimum: baseMin, maximum: baseMax - 1 }]);
  assert.deepEqual(donneesDeRace(db, race.id).bornes, apres);
  // les autres races ne changent pas
  for (const autre of chargerRaces(db).races.values()) if (autre.id !== race.id) assert.deepEqual(autre.bornes, races.get(autre.id).bornes, autre.id);

  const retrait = lot([{ op: 'bornes_de_race', race: race.id, caracteristique: c.id, operateur: null }]);
  assert.equal(retrait.statut, 200, retrait.corps);
  assert.deepEqual(chargerRaces(db).races.get(race.id).bornes, []);
  assert.deepEqual(donneesDeRace(db, race.id).bornes, []);
});
