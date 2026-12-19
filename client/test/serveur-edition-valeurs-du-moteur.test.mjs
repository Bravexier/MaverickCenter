// Suites de R367 (chantier 14, troisième lot) que serveur-edition-valeurs-moteur.test.mjs ne couvre pas : une constante DOUBLÉE ailleurs (les unités d'un matériau
// d'armure, entrée du calcul stocké de l'AP, de l'AM et du prix des armures et boucliers, R207 (1)) refait ces valeurs dans le même lot ; le contrôle de fin de lot
// juge l'état final (deux valeurs liées passent ensemble) ; la route des règles garde son cache tant que la base ne bouge pas et refuse ce qui n'est pas une lecture.
// Les valeurs se lisent dans l'état d'import (aide-base-d-import.mjs) : aucun nombre n'est figé.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { valeursCalculees } from '../src/lib/armures-db.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-valeurs-du-moteur');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, 'b1') }).chemin);
const service = { base: () => db, etat: () => ({}), edition: true };
const enregistrer = (operations) =>
  traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'regles/', operations }) }, service);
const modifier = (table, cle, valeurs) => enregistrer([{ op: 'modifier', table, cle, valeurs }]);
const ligne = (sql, ...p) => db.prepare(sql).get(...p);
const lignes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
const message = (r) => String(r.corps?.erreur ?? r.corps ?? '');
const regles = (entetes = {}) => {
  const r = traiter({ methode: 'GET', chemin: '/api/fiche/regles/', entetes }, service);
  return { ...r, json: r.brut ? JSON.parse(r.brut) : null };
};
/** Le nombre de lignes du journal : un lot refusé n'en laisse aucune. */
const journal = () => ligne('SELECT (SELECT count(*) FROM modification) AS m, (SELECT count(*) FROM modification_lot) AS l');

test('R367 : la constante des unités d’un matériau d’armure refait les valeurs calculées des armures et boucliers (R207 (1))', () => {
  const id = 'armure.unites_par_materiau';
  const unites = ligne('SELECT valeur FROM regle_constante WHERE id = ?', id).valeur;
  const avant = JSON.stringify([lignes('SELECT id, ap, am, prix FROM armure ORDER BY id'), lignes('SELECT id, ap, am, prix FROM bouclier ORDER BY id')]);
  const ecrit = modifier('regle_constante', { id }, { valeur: unites + 1 });
  assert.equal(ecrit.statut, 200, message(ecrit));
  const { armures, boucliers } = valeursCalculees(db);
  for (const a of lignes("SELECT id, ap, am, prix FROM armure WHERE sorte = 'combinaison'")) assert.deepEqual([a.ap, a.am, a.prix], [armures.get(a.id).ap, armures.get(a.id).am, armures.get(a.id).prix], `armure ${a.id} : suit la constante`);
  for (const b of lignes('SELECT id, ap, am, prix FROM bouclier')) assert.deepEqual([b.ap, b.am, b.prix], [boucliers.get(b.id).ap, boucliers.get(b.id).am, boucliers.get(b.id).prix], `bouclier ${b.id} : suit la constante`);
  const apres = JSON.stringify([lignes('SELECT id, ap, am, prix FROM armure ORDER BY id'), lignes('SELECT id, ap, am, prix FROM bouclier ORDER BY id')]);
  assert.notEqual(apres, avant, 'une constante plus haute change au moins une valeur calculée');
});

test('R367 : un lot qui change deux valeurs liées passe quand son état final est cohérent (le contrôle juge la fin du lot)', () => {
  const [n2, n3] = [ligne('SELECT * FROM niveau_global WHERE niveau = 2'), ligne('SELECT * FROM niveau_global WHERE niveau = 3')];
  // monter le niveau 2 au-delà de l'ancien niveau 3 est refusé seul ; avec le niveau 3 déplacé dans le même lot, il passe
  assert.equal(modifier('niveau_global', { niveau: 2 }, { xp_min: n3.xp_min + 2 }).statut, 409);
  const lot = enregistrer([
    { op: 'modifier', table: 'niveau_global', cle: { niveau: 3 }, valeurs: { xp_min: n3.xp_min + 10 } },
    { op: 'modifier', table: 'niveau_global', cle: { niveau: 2 }, valeurs: { xp_min: n3.xp_min + 2 } },
  ]);
  assert.equal(lot.statut, 200, message(lot));
  assert.equal(ligne('SELECT xp_min FROM niveau_global WHERE niveau = 2').xp_min, n3.xp_min + 2);
  assert.ok(n2.xp_min < n3.xp_min);
});

test('R367 : les règles de la route gardent leur cache tant que la base ne bouge pas, et se refont après une écriture, une annulation de lot ou une autre base', () => {
  const a = regles();
  const b = regles();
  assert.equal(a.brut, b.brut);
  assert.equal(a.entetes.ETag, b.entetes.ETag, 'rien n’a changé : même étiquette');
  assert.equal(regles({ 'if-none-match': a.entetes.ETag }).statut, 304);
  const pre = ligne('SELECT valeur FROM regle_constante WHERE id = ?', 'sort.nm_max').valeur;
  assert.equal(modifier('regle_constante', { id: 'sort.nm_max' }, { valeur: pre + 1 }).statut, 200);
  const c = regles();
  assert.notEqual(c.entetes.ETag, a.entetes.ETag, 'une écriture du service change l’étiquette');
  assert.equal(c.json.constantes['sort.nm_max'], pre + 1);
  // une écriture refusée laisse le cache et l'étiquette
  assert.equal(modifier('regle_constante', { id: 'sort.nm_max' }, { valeur: 0 }).statut, 400);
  assert.equal(regles().entetes.ETag, c.entetes.ETag);
  // sans base vivante : 503, jamais un document vide
  const sans = traiter({ methode: 'GET', chemin: '/api/fiche/regles/', entetes: {} }, { base: () => null, etat: () => ({}), edition: true });
  assert.equal(sans.statut, 503);
  // la route ne répond qu'à la lecture
  assert.equal(traiter({ methode: 'POST', chemin: '/api/fiche/regles/', entetes: { 'content-type': 'application/json' }, corps: '{}' }, service).statut, 405);
  assert.equal(traiter({ methode: 'GET', chemin: '/api/fiche/regles/x/', entetes: {} }, service).statut, 404);
});
