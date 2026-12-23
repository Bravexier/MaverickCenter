// R400 (amende R355) : au site de dev seul, la clé de dépôt peut CRÉER un prétiré (POST /api/personnages/ sans `nature`), jamais le modifier ni le supprimer ;
// la clé de lecture ne crée rien ; en production (aucune porte, aucune clé) rien ne change : 403. Aucun appel réseau (aide-acces-d-essai.mjs).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { poserLAcces } from './aide-acces-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const JSON_ = { 'content-type': 'application/json' };
const ADRESSE = '/api/personnages/';

function monde(t, { edition }) {
  const dossier = dossierTemporaire('pretire-cle-de-depot', { t });
  const regles = join(dossier, 'maverick.db');
  const schema = new DatabaseSync(regles);
  schema.exec(readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8'));
  schema.close();
  const { chemin } = preparerBaseVivante({ regles, dossier: join(dossier, 'db') });
  const db = ouvrirBaseVivante(chemin);
  const a = poserLAcces({ prefixe: 'pretire-cle-de-depot', edition, depot: true });
  const service = { edition, base: () => db, etat: () => ({ service: 'essai' }), journal: () => {}, dossier, acces: a.acces, connexion: a.connexion };
  const appel = (methode, chemin_, entetes = {}, corps) => traiter({ methode, chemin: chemin_, entetes: { ...JSON_, ...entetes }, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  return { a, appel, db };
}

test('R400 : au site de dev, la clé de dépôt crée un prétiré (201) mais ne le modifie ni ne le supprime ; la clé de lecture, le MJ et le visiteur ne créent rien', (t) => {
  const m = monde(t, { edition: true });
  const depot = m.a.avecDepot();
  assert.equal(m.appel('POST', ADRESSE, m.a.avecCle, { nom: 'Lecture' }).statut, 403, 'la clé de lecture ne crée rien');
  assert.equal(m.appel('POST', ADRESSE, m.a.mj, { nom: 'MJ' }).statut, 403, 'un MJ non plus');
  assert.equal(m.appel('POST', ADRESSE, {}, { nom: 'Rien' }).statut, 401, 'ni un visiteur');
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM personnage').get().n, 0);

  const creation = m.appel('POST', ADRESSE, depot, { nom: 'Par clé' });
  assert.equal(creation.statut, 201);
  assert.equal(m.db.prepare('SELECT nature FROM personnage WHERE id = ?').get(creation.corps.personnage.id).nature, 'pretire');
  const { id, version } = creation.corps.personnage;
  assert.equal(m.appel('PUT', `${ADRESSE}${id}/`, depot, { version, nom: 'Pris' }).statut, 403, 'pas de modification par la clé de dépôt');
  assert.equal(m.appel('DELETE', `${ADRESSE}${id}/`, depot, { version }).statut, 403, 'pas de suppression par la clé de dépôt');
  assert.equal(m.db.prepare('SELECT nom FROM personnage WHERE id = ?').get(id).nom, 'Par clé');

  // une fiche de joueur demande une session : la clé n'en crée pas
  assert.equal(m.appel('POST', `${ADRESSE}?nature=joueur`, depot, { nom: 'Joueur' }).statut, 403);
  // le Créateur garde son droit
  assert.equal(m.appel('POST', ADRESSE, m.a.createur, { nom: 'Créateur' }).statut, 201);
});

test('R400 : en production (aucune porte), une clé de dépôt ne crée rien : 403 comme avant', (t) => {
  const m = monde(t, { edition: false });
  assert.equal(m.appel('POST', ADRESSE, m.a.avecDepot(), { nom: 'Par clé' }).statut, 403);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM personnage').get().n, 0);
});
