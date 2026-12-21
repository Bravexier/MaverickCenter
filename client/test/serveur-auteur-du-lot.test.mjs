// L'auteur d'un lot de modifications (R416 : « Oui visible des créateure et nom sauvegardé en cas de suppression du compte. » ; migration 0191 ;
// serveur/edition-journal.mjs#ouvrirLot, utilisateurs.mjs#auteurDeLEcriture, api.mjs, ressources.mjs, edition-lots.mjs#auteurDuLot) :
//   - le lot du journal posé par une session Créateur porte son compte (`auteur_id`) et son nom d'affichage du moment (`auteur_nom`), par toutes les voies d'écriture ;
//   - une écriture sans compte (clé de dépôt, service sans session) n'a pas d'auteur ;
//   - effacer le compte d'un auteur ne bloque plus : le lot garde son nom, `auteur_id` devient NULL ;
//   - le nom n'est lu que d'une session Créateur : jamais d'un MJ, d'une clé de lecture, ni de l'extrait. Aucune valeur de règle figée.
//   node --test test/serveur-auteur-du-lot.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { auteurDeLEcriture, effacerLeCompte } from '../serveur/utilisateurs.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { poserLAcces } from './aide-acces-d-essai.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('auteur-du-lot');
const JSON_ = { 'content-type': 'application/json' };
const NOM_DU_CREATEUR = `Créatrice d’essai ${process.pid}`;
const ID_DU_CREATEUR = 'utilisateur-createur'; // l'identifiant du cookie d'essai (aide-acces-d-essai.mjs#cookieDeSession)
let n = 0;

/** Une base vivante neuve, le compte du Créateur d'essai, et le service avec sa porte (clé de dépôt posée si `depot`). Sans `porte` : aucun réglage d'accès ni de connexion. */
function nouvelle({ depot = false, porte = true } = {}) {
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, `b${(n += 1)}`) }).chemin);
  poserUnCompte(db, ID_DU_CREATEUR, NOM_DU_CREATEUR, undefined, { niveau: 'createur' });
  poserUnCompte(db, 'utilisateur-mj', 'MJ d’essai', undefined, { niveau: 'mj' });
  const a = poserLAcces({ prefixe: 'auteur-du-lot', depot });
  const service = { base: () => db, etat: () => ({}), edition: true, journal: () => {}, lots: { enArrierePlan: false }, ...(porte ? { acces: a.acces, connexion: a.connexion } : {}) };
  const appel = (methode, adresse, corps, entetes = {}) => traiter({ methode, chemin: adresse, entetes: { ...JSON_, ...entetes }, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  return { db, a, appel };
}

const metiers = (db, k) => db.prepare('SELECT id, description FROM metier ORDER BY id LIMIT ?').all(k).map((m) => ({ ...m }));
const unLot = (m, texte) => ({
  format: 'maverick-lot/1', titre: `Lot d’auteur ${(n += 1)}`, nature: 'code',
  operations: [{ table: 'metier', cle: { id: m.id }, operation: 'modifier', avant: { description: m.description }, apres: { description: texte } }],
});
const auteurDe = (db, lotId) => ({ ...db.prepare('SELECT auteur_id, auteur_nom FROM modification_lot WHERE id = ?').get(lotId) });
const dernierLot = (db) => db.prepare('SELECT id FROM modification_lot ORDER BY rowid DESC LIMIT 1').get().id;
const SANS_AUTEUR = { auteur_id: null, auteur_nom: null };
const DU_CREATEUR = { auteur_id: ID_DU_CREATEUR, auteur_nom: NOM_DU_CREATEUR };

test('R416 : auteurDeLEcriture : seul le compte d’une session de niveau Créateur est un auteur', () => {
  assert.equal(auteurDeLEcriture({ u: 'u-1', n: 'createur' }), 'u-1');
  for (const s of [null, undefined, {}, { u: 'u-1', n: 'mj' }, { u: 'u-1', n: 'joueur' }, { u: null, n: 'createur' }, { u: '', n: 'createur' }]) assert.equal(auteurDeLEcriture(s), null, JSON.stringify(s));
});

test('R416 : une écriture de l’édition (POST /api/edition/) par une session Créateur pose l’auteur et son nom ; sans session, aucun auteur', async () => {
  const m = nouvelle();
  const corps = (nom) => ({ page: 'metiers/', operations: [{ op: 'creer', entite: 'metier', valeurs: { nom, description: 'Un métier d’essai.', bonus_brut: '+1 INI' } }] });
  const r = await m.appel('POST', '/api/edition/', corps(`Métier d’auteur ${process.pid}`), m.a.createur);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(auteurDe(m.db, r.corps.lot), DU_CREATEUR);
  // le nom d'affichage du moment : un renommage du compte est suivi par le lot suivant, le lot déjà écrit garde l'ancien
  m.db.prepare('UPDATE utilisateur SET nom_affichage = ? WHERE id = ?').run('Nouveau nom', ID_DU_CREATEUR);
  const r2 = await m.appel('POST', '/api/edition/', corps(`Second métier d’auteur ${process.pid}`), m.a.createur);
  assert.equal(r2.statut, 200, JSON.stringify(r2.corps));
  assert.deepEqual(auteurDe(m.db, r2.corps.lot), { auteur_id: ID_DU_CREATEUR, auteur_nom: 'Nouveau nom' });
  assert.equal(auteurDe(m.db, r.corps.lot).auteur_nom, NOM_DU_CREATEUR);

  const libre = nouvelle({ porte: false }); // aucune connexion : aucune session, aucun compte
  const r3 = await libre.appel('POST', '/api/edition/', corps(`Métier sans auteur ${process.pid}`));
  assert.equal(r3.statut, 200, JSON.stringify(r3.corps));
  assert.deepEqual(auteurDe(libre.db, r3.corps.lot), SANS_AUTEUR);
});

test('R416 : une écriture de /api/v1/ par une session Créateur pose l’auteur', async () => {
  const m = nouvelle();
  const r = await m.appel('POST', '/api/v1/metiers/', { nom: `Métier v1 d’auteur ${process.pid}`, description: 'Un métier d’essai.', bonus_brut: '+1 INI' }, m.a.createur);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.deepEqual(auteurDe(m.db, r.corps.lot), DU_CREATEUR);
});

test('R416 : lots de changements : le clic d’application et l’annulation par une session Créateur posent l’auteur ; le dépôt par la clé de dépôt n’en a pas, par une session Créateur oui', async () => {
  const m = nouvelle({ depot: true });
  const [un, deux] = metiers(m.db, 2);
  // dépôt par la clé de dépôt (sans compte) : appliqué aussitôt, sans auteur
  const parLaCle = await m.appel('POST', '/api/edition/lots/', unLot(un, `Dépôt par la clé ${process.pid}`), m.a.avecDepot());
  assert.equal(parLaCle.statut, 201, JSON.stringify(parLaCle.corps));
  assert.deepEqual(auteurDe(m.db, parLaCle.corps.lot_id), SANS_AUTEUR);
  // dépôt par une session Créateur : appliqué aussitôt, auteur posé
  const parLeCreateur = await m.appel('POST', '/api/edition/lots/', unLot(deux, `Dépôt par le Créateur ${process.pid}`), m.a.createur);
  assert.equal(parLeCreateur.statut, 201, JSON.stringify(parLeCreateur.corps));
  assert.deepEqual(auteurDe(m.db, parLeCreateur.corps.lot_id), DU_CREATEUR);
  // l'annulation (clic Créateur) est un lot du journal : son auteur est celui qui annule
  const annule = await m.appel('POST', `/api/edition/lots/${parLaCle.corps.id}/annuler/`, {}, m.a.createur);
  assert.equal(annule.statut, 200, JSON.stringify(annule.corps));
  assert.deepEqual(auteurDe(m.db, annule.corps.annulation_lot_id), DU_CREATEUR);

  // une proposition (clé de dépôt pas posée) appliquée au clic : auteur = celui qui clique
  const p = nouvelle();
  const [trois] = metiers(p.db, 1);
  const propose = await p.appel('POST', '/api/edition/lots/', unLot(trois, `Proposition ${process.pid}`), p.a.avecCle);
  assert.equal(propose.statut, 201, JSON.stringify(propose.corps));
  const clic = await p.appel('POST', `/api/edition/lots/${propose.corps.id}/appliquer/`, {}, p.a.createur);
  assert.equal(clic.statut, 200, JSON.stringify(clic.corps));
  assert.deepEqual(auteurDe(p.db, clic.corps.lot_id), DU_CREATEUR);
  assert.equal(dernierLot(p.db), clic.corps.lot_id);
});

test('R416 : le nom de l’auteur ne se lit que d’une session Créateur (détail d’un lot) ; ni un MJ, ni une clé de lecture, ni une liste ne le portent', async () => {
  const m = nouvelle({ depot: true });
  const [metier] = metiers(m.db, 1);
  const lot = (await m.appel('POST', '/api/edition/lots/', unLot(metier, `Lot lu ${process.pid}`), m.a.createur)).corps;
  const adresse = `/api/edition/lots/${lot.id}/`;
  const parLeCreateur = await m.appel('GET', adresse, undefined, m.a.createur);
  assert.equal(parLeCreateur.statut, 200);
  assert.equal(parLeCreateur.corps.auteur_compte, NOM_DU_CREATEUR, 'le Créateur lit le nom de l’auteur');
  for (const [qui, entetes] of [['MJ', m.a.session('mj', { u: 'utilisateur-mj' })], ['clé de lecture', m.a.avecCle]]) {
    const r = await m.appel('GET', adresse, undefined, entetes);
    assert.equal(r.statut, 200, qui);
    assert.ok(!('auteur_compte' in r.corps), `${qui} : pas même la clé « auteur_compte »`);
    assert.ok(!JSON.stringify(r.corps).includes(NOM_DU_CREATEUR), `${qui} : le nom n’est pas dans la réponse`);
    const liste = await m.appel('GET', '/api/edition/lots/', undefined, entetes);
    assert.ok(!JSON.stringify(liste.corps).includes(NOM_DU_CREATEUR), `${qui} : ni dans la liste`);
    assert.ok(liste.corps.lots.length > 0 && liste.corps.lots.every((l) => !('auteur_compte' in l)), `${qui} : pas même la clé « auteur_compte » dans la liste (R434)`);
  }
  // R434 : la liste porte `auteur_compte` du Créateur, lot par lot (le nom du compte pour un lot qui en a un, null sinon)
  const liste = (await m.appel('GET', '/api/edition/lots/', undefined, m.a.createur)).corps.lots;
  assert.equal(liste.find((l) => l.id === lot.id).auteur_compte, NOM_DU_CREATEUR, 'la liste du Créateur porte l’auteur du lot');
  assert.ok(liste.every((l) => 'auteur_compte' in l), 'chaque lot de la liste du Créateur porte la clé');
  // l'historique de l'édition et le journal d'un lot sans auteur : `auteur_compte` vaut null pour le Créateur
  const sans = (await m.appel('POST', '/api/edition/lots/', unLot(metiers(m.db, 2)[1], `Lot sans auteur ${process.pid}`), m.a.avecDepot())).corps;
  assert.equal((await m.appel('GET', `/api/edition/lots/${sans.id}/`, undefined, m.a.createur)).corps.auteur_compte, null);
  // aucune lecture hors Créateur ne sort le nom : chronologie, en-attente
  for (const action of ['chronologie', 'en-attente']) {
    const r = await m.appel('GET', `/api/edition/${action}/`, undefined, m.a.avecCle);
    assert.ok(r.statut !== 200 || !JSON.stringify(r.corps).includes(NOM_DU_CREATEUR), action);
  }
});

test('R416 : effacer le compte d’un auteur ne bloque plus ; le lot garde son nom, auteur_id devient NULL, et la lecture Créateur le rend toujours', async () => {
  const m = nouvelle({ depot: true });
  const [metier] = metiers(m.db, 1);
  const lot = (await m.appel('POST', '/api/edition/lots/', unLot(metier, `Lot d’un compte effacé ${process.pid}`), m.a.createur)).corps;
  const discord = m.db.prepare('SELECT discord_id FROM utilisateur WHERE id = ?').get(ID_DU_CREATEUR).discord_id;
  assert.deepEqual(effacerLeCompte(m.db, discord), { id: ID_DU_CREATEUR, efface: true, bloque: [], fiches_detachees: 0 });
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM utilisateur WHERE id = ?').get(ID_DU_CREATEUR).n, 0);
  assert.deepEqual(auteurDe(m.db, lot.lot_id), { auteur_id: null, auteur_nom: NOM_DU_CREATEUR });
  // un Créateur (un autre compte) lit encore le nom ; l'identifiant du compte n'est plus nulle part dans la réponse
  poserUnCompte(m.db, 'utilisateur-autre', 'Autre Créateur', undefined, { niveau: 'createur' });
  const r = await m.appel('GET', `/api/edition/lots/${lot.id}/`, undefined, m.a.session('createur', { u: 'utilisateur-autre' }));
  assert.equal(r.corps.auteur_compte, NOM_DU_CREATEUR);
  assert.ok(!JSON.stringify(r.corps).includes(ID_DU_CREATEUR));
});
