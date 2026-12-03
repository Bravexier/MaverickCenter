// Bornes de caractéristique d'une race modifiables sur le site de dev (décision R324, comme les magies innées : R31) : opération `bornes_de_race`
// (serveur/edition.mjs), table race_restriction_carac, journal du lot (modification), droits, et la fiche, qui relit v_race_carac_borne.
// Aucune valeur de règle n'est figée : la race, la caractéristique et les bornes générales se lisent dans la base avant d'écrire.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-bornes-de-race');
const { chemin } = preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'db') });
const db = ouvrirBaseVivante(chemin);
const service = { base: () => db, etat: () => ({}), edition: true };
const enregistrer = (operations, s = service) =>
  traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'races/x', operations }) }, s);
const ligne = (sql, ...p) => db.prepare(sql).get(...p);
const constante = (id) => ligne('SELECT valeur FROM regle_constante WHERE id = ?', id).valeur;
const MIN = constante('caracteristique.base_min');
const MAX = constante('caracteristique.base_max');

// une race et une caractéristique sans borne propre (ligne absente de la table), prises dans l'état courant
const libre = ligne(`SELECT r.id AS race, c.id AS carac FROM race r CROSS JOIN caracteristique c
  WHERE NOT EXISTS (SELECT 1 FROM race_restriction_carac x WHERE x.race_id = r.id AND x.caracteristique_id = c.id) ORDER BY r.ordre, c.ordre LIMIT 1`);
const borne = () => ligne('SELECT race_id, caracteristique_id, operateur, valeur FROM race_restriction_carac WHERE race_id = ? AND caracteristique_id = ?', libre.race, libre.carac);
const vue = () => ligne('SELECT minimum, maximum FROM v_race_carac_borne WHERE race_id = ? AND caracteristique_id = ?', libre.race, libre.carac);
const op = (operateur, valeur) => ({ op: 'bornes_de_race', race: libre.race, caracteristique: libre.carac, operateur, valeur });

test('une borne se pose, se change, se retire ; la vue que lit la fiche suit', () => {
  assert.equal(borne(), undefined, 'point de départ : pas de borne propre');
  assert.deepEqual({ ...vue() }, { minimum: MIN, maximum: MAX });

  let r = enregistrer([op('<', MAX)]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(borne().operateur, '<');
  assert.deepEqual({ ...vue() }, { minimum: MIN, maximum: MAX - 1 });

  r = enregistrer([op('>', String(MIN))]); // valeur reçue en texte (formulaire)
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(borne().valeur, MIN);
  assert.deepEqual({ ...vue() }, { minimum: MIN + 1, maximum: MAX });

  r = enregistrer([op('=', MIN + 1)]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual({ ...vue() }, { minimum: MIN + 1, maximum: MIN + 1 });

  r = enregistrer([op(null)]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(borne(), undefined);
  assert.deepEqual({ ...vue() }, { minimum: MIN, maximum: MAX });
});

test('le journal du lot garde la trace de chaque écriture (insérer, modifier, supprimer)', () => {
  const avant = ligne('SELECT count(*) AS n FROM modification').n;
  for (const o of [op('<', MAX), op('=', MIN), op(null)]) assert.equal(enregistrer([o]).statut, 200);
  const traces = db.prepare("SELECT operation, cle FROM modification WHERE table_nom = 'race_restriction_carac' ORDER BY rowid DESC LIMIT 3").all().reverse();
  assert.equal(ligne('SELECT count(*) AS n FROM modification').n - avant, 3);
  assert.deepEqual(traces.map((t) => t.operation), ['inserer', 'modifier', 'supprimer']);
  assert.deepEqual(JSON.parse(traces[0].cle), { race_id: libre.race, caracteristique_id: libre.carac });
});

test('refus : intervalle vide, opérateur, valeur, race et caractéristique inconnues ; rien ne change', () => {
  const refus = [
    op('<', MIN), // maximum MIN - 1 : sous le minimum général
    op('>', MAX), // minimum MAX + 1 : au-dessus du maximum général
    op('=', MAX + 1),
    op('≤', MIN),
    op('<', 'abc'),
    op('<', 2.5),
    { ...op('<', MAX), race: 'races/inconnue' },
    { ...op('<', MAX), caracteristique: 'inconnue' },
  ];
  for (const o of refus) {
    const r = enregistrer([o]);
    assert.equal(r.statut, 400, JSON.stringify(o));
  }
  assert.equal(borne(), undefined);
});

test('droits : refusé hors du site de dev', () => {
  const r = enregistrer([op('<', MAX)], { ...service, edition: false });
  assert.ok(r.statut === 403 || r.statut === 404, `statut ${r.statut}`);
  assert.equal(borne(), undefined);
});

test('la ressource REST pose, change et retire la borne par la même opération', () => {
  const adresse = `/api/v1/races/${encodeURIComponent(libre.race)}/restrictions-de-caracteristique/`;
  const appel = (methode, chemin, corps) => traiter({ methode, chemin, entetes: { 'content-type': 'application/json' }, corps: corps ? JSON.stringify(corps) : undefined }, service);
  const crea = appel('POST', adresse, { caracteristique_id: libre.carac, operateur: '<', valeur: MAX });
  assert.ok(crea.statut < 300, JSON.stringify(crea.corps));
  assert.equal(borne().operateur, '<');
  const maj = appel('PATCH', `${adresse}${encodeURIComponent(libre.carac)}/`, { operateur: '=', valeur: MAX });
  assert.ok(maj.statut < 300, JSON.stringify(maj.corps));
  const supp = appel('DELETE', `${adresse}${encodeURIComponent(libre.carac)}/`);
  assert.ok(supp.statut < 300, JSON.stringify(supp.corps));
  assert.equal(borne(), undefined);
});
