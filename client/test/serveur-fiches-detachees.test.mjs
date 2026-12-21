// Les fiches détachées d'un compte effacé (R313 (2), étape E8 ; migration 0190 ; client/serveur/utilisateurs.mjs#effacerLeCompte, fiches.mjs, api.mjs) :
// effacer un compte garde ses fiches, sans propriétaire (nature `detachee`, visibilité gardée) ; elles se lisent selon `v_personnage_visible` et ne s'écrivent de personne.
// Un lot de modifications du compte (`modification_lot.auteur_id`) ne retient plus l'effacement : le lot garde le nom de son auteur (R416). Aucun appel réseau.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { MESSAGE_FICHE_DETACHEE, appelantDe, enregistrerFiche, lireFiche } from '../serveur/fiches.mjs';
import { effacerLeCompte } from '../serveur/utilisateurs.mjs';
import { ficheEnLectureSeule } from '../src/lib/fiche-copie.mjs';
import { pretiresDe } from '../src/lib/pretires-liste.mjs';
import { poserLAcces } from './aide-acces-d-essai.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const JSON_ = { 'content-type': 'application/json' };
const ADRESSE = '/api/personnages/';
const T = '2026-01-01T00:00:00Z';

/** Une base vivante d'essai : Alice (joueur) à deux fiches (« tous », privée), Bob à une fiche, Carole, un MJ, un Créateur ; Alice est inscrite à un groupe avec sa fiche et Bob lui partage la sienne. */
function monde(t) {
  const dossier = dossierTemporaire('fiches-detachees', { t });
  const regles = join(dossier, 'maverick.db');
  const schema = new DatabaseSync(regles);
  schema.exec(readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8'));
  schema.close();
  const { chemin } = preparerBaseVivante({ regles, dossier: join(dossier, 'db') });
  const db = ouvrirBaseVivante(chemin);
  const a = poserLAcces({ prefixe: 'fiches-detachees', edition: false });
  for (const [id, nom, niveau] of [['u-createur', 'Créatrice', 'createur'], ['u-mj', 'Maître', 'mj'], ['u-a', 'Alice', 'joueur'], ['u-b', 'Bob', 'joueur'], ['u-c', 'Carole', 'joueur']]) {
    poserUnCompte(db, id, nom, undefined, { niveau });
  }
  const service = { edition: false, base: () => db, etat: () => ({ service: 'essai' }), journal: () => {}, dossier, acces: a.acces, connexion: a.connexion };
  const session = (niveau, u) => ({ cookie: a.session(niveau, { u }).cookie });
  const qui = { rien: {}, a: session('joueur', 'u-a'), b: session('joueur', 'u-b'), c: session('joueur', 'u-c'), mj: session('mj', 'u-mj'), createur: session('createur', 'u-createur') };
  const appel = (methode, chemin_, { de = 'rien', corps } = {}) => traiter({
    methode, chemin: chemin_, entetes: { ...JSON_, ...qui[de] }, corps: corps === undefined ? undefined : JSON.stringify(corps),
  }, service);
  const fiche = (nom, proprietaire, visibilite) => {
    const id = enregistrerFiche(db, { nom }).personnage.id;
    db.prepare("UPDATE personnage SET nature = 'joueur', proprietaire_id = ?, visibilite = ? WHERE id = ?").run(proprietaire, visibilite, id);
    return id;
  };
  const f = { at: fiche('Alice tous', 'u-a', 'tous'), ap: fiche('Alice privée', 'u-a', 'privee'), bt: fiche('Bob tous', 'u-b', 'tous') };
  db.prepare("INSERT INTO groupe (id, nom, nature, cree_le) VALUES ('g-essai', 'Table d’essai', 'one_shot', ?)").run(T);
  db.prepare("INSERT INTO groupe_membre (groupe_id, utilisateur_id, role, personnage_id, rejoint_le) VALUES ('g-essai', 'u-a', 'joueur', ?, ?)").run(f.at, T);
  db.prepare('INSERT INTO personnage_partage (personnage_id, utilisateur_id) VALUES (?, ?)').run(f.bt, 'u-a');
  const createur = appelantDe({ u: 'u-createur', n: 'createur' });
  const version = (id) => lireFiche(db, id, createur).version;
  const discord = (u) => db.prepare('SELECT discord_id FROM utilisateur WHERE id = ?').get(u).discord_id;
  const ligne = (id) => ({ ...db.prepare('SELECT nature, proprietaire_id, visibilite, nom FROM personnage WHERE id = ?').get(id) });
  return { db, appel, f, version, discord, ligne };
}

test('R313 (2) : effacer un compte garde ses fiches détachées (sans propriétaire, visibilité et contenu gardés), les sort des groupes, retire ses partages, et ne touche pas aux autres comptes', (t) => {
  const m = monde(t);
  const avant = Object.fromEntries(Object.entries(m.f).map(([cle, id]) => [cle, m.ligne(id)]));
  const r = effacerLeCompte(m.db, m.discord('u-a'));
  assert.deepEqual(r, { id: 'u-a', efface: true, bloque: [], fiches_detachees: 2 });
  assert.equal(m.db.prepare("SELECT count(*) AS n FROM utilisateur WHERE id = 'u-a'").get().n, 0, 'le compte est effacé');
  for (const cle of ['at', 'ap']) {
    assert.deepEqual(m.ligne(m.f[cle]), { ...avant[cle], nature: 'detachee', proprietaire_id: null }, `${cle} : détachée, nom et visibilité gardés`);
  }
  assert.deepEqual(m.ligne(m.f.bt), avant.bt, 'la fiche d’un autre compte ne change pas');
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM groupe_membre WHERE personnage_id IS NOT NULL OR utilisateur_id = ?').get('u-a').n, 0, 'sortie des groupes');
  assert.equal(m.db.prepare("SELECT count(*) AS n FROM groupe WHERE id = 'g-essai'").get().n, 1, 'le groupe reste');
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM personnage_partage WHERE utilisateur_id = ?').get('u-a').n, 0, 'partage retiré');
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM personnage_partage WHERE personnage_id = ?').get(m.f.bt).n, 0);
  assert.deepEqual(effacerLeCompte(m.db, m.discord('u-b')), { id: 'u-b', efface: true, bloque: [], fiches_detachees: 1 });
});

test('R313 (2), R416 : un compte qui est l’auteur d’un lot de modifications s’efface (« nom sauvegardé en cas de suppression du compte ») : le lot garde son nom, et les fiches sont détachées', (t) => {
  const m = monde(t);
  m.db.prepare("INSERT INTO modification_lot (id, fait_le, auteur_id, resume) VALUES ('lot-essai', ?, 'u-a', 'Lot d’essai')").run(T);
  const r = effacerLeCompte(m.db, m.discord('u-a'));
  assert.deepEqual(r, { id: 'u-a', efface: true, bloque: [], fiches_detachees: 2 });
  assert.deepEqual({ ...m.db.prepare("SELECT auteur_id, auteur_nom FROM modification_lot WHERE id = 'lot-essai'").get() }, { auteur_id: null, auteur_nom: 'Alice' });
  assert.equal(m.ligne(m.f.at).nature, 'detachee');
});

test('R313 (2) : une fiche détachée se lit selon sa visibilité (« tous » : Joueur et plus ; privée : Créateur seul), sans propriétaire, jamais « à moi », jamais écrivable', (t) => {
  const m = monde(t);
  effacerLeCompte(m.db, m.discord('u-a'));
  const { at, ap } = m.f;
  const liste = (de) => m.appel('GET', ADRESSE, { de }).corps.personnages;
  for (const de of ['b', 'c', 'mj', 'createur']) assert.ok(liste(de).some((p) => p.id === at), `${de} voit la fiche « tous »`);
  assert.ok(!liste('rien').some((p) => p.id === at), 'sans session, jamais une fiche détachée (pas un prétiré)');
  for (const de of ['b', 'c', 'mj']) assert.ok(!liste(de).some((p) => p.id === ap), `${de} ne voit pas la fiche privée`);
  assert.ok(liste('createur').some((p) => p.id === ap), 'un Créateur voit la fiche privée');
  const elt = liste('b').find((p) => p.id === at);
  assert.deepEqual([elt.nature, elt.proprietaire, elt.a_moi, elt.visibilite], ['detachee', null, false, 'tous']);
  for (const de of ['b', 'createur']) {
    const lue = m.appel('GET', `${ADRESSE}${at}/`, { de });
    assert.equal(lue.statut, 200, de);
    assert.deepEqual([lue.corps.proprietaire, lue.corps.a_moi, lue.corps.peut_ecrire], [null, false, false], `${de} : lecture seule`);
    assert.equal(lue.corps.personnage.nature, 'detachee');
  }
  assert.equal(m.appel('GET', `${ADRESSE}${ap}/`, { de: 'b' }).statut, 404, 'la privée n’existe pas pour Bob');
  assert.equal(m.appel('GET', `${ADRESSE}${at}/`, { de: 'rien' }).statut, 404);
});

test('R313 (2) : une fiche détachée ne se modifie, ne se supprime, ne se copie, ne se partage et ne change de visibilité pour personne (403 clair), Créateur compris (R431 : lui seul la range) ; rien n’est écrit', (t) => {
  const m = monde(t);
  effacerLeCompte(m.db, m.discord('u-a'));
  const { at } = m.f;
  const avant = m.ligne(at);
  const v = m.version(at);
  for (const de of ['b', 'mj', 'createur']) {
    const refus = [
      m.appel('PUT', `${ADRESSE}${at}/`, { de, corps: { version: v, nom: `Par ${de}` } }),
      m.appel('DELETE', `${ADRESSE}${at}/`, { de, corps: { version: v } }),
      m.appel('PUT', `${ADRESSE}${at}/visibilite/`, { de, corps: { visibilite: 'privee' } }),
      m.appel('POST', `${ADRESSE}${at}/copie/`, { de, corps: {} }),
      m.appel('PUT', `${ADRESSE}${at}/partage/`, { de, corps: { utilisateurs: [] } }),
    ];
    refus.forEach((r, i) => {
      assert.equal(r.statut, 403, `${de} : écriture ${i}`);
      if (de === 'createur') assert.equal(r.corps.erreur, MESSAGE_FICHE_DETACHEE, `${de} : écriture ${i}, message clair`);
    });
  }
  // R431 : ranger une fiche détachée n'est pas permis à un non-Créateur (le Créateur : serveur-fiches-du-compte.test.mjs)
  for (const de of ['a', 'b', 'mj']) assert.equal(m.appel('PUT', `${ADRESSE}${at}/proprietaire/`, { de, corps: { utilisateur_id: 'u-b' } }).statut, 403, `${de} : ranger`);
  assert.deepEqual(m.ligne(at), avant);
  assert.equal(m.version(at), v);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM personnage').get().n, 3, 'aucune copie créée');
});

test('R313 (2), client : une fiche détachée s’ouvre toujours en lecture seule et ne passe pas pour un prétiré (liste /pretires/)', () => {
  assert.equal(ficheEnLectureSeule({ nature: 'detachee' }, true), true);
  assert.equal(ficheEnLectureSeule({ nature: 'detachee' }, undefined), true);
  assert.equal(ficheEnLectureSeule({ nature: 'joueur' }, false), false, 'une fiche de joueur garde son comportement');
  assert.deepEqual(pretiresDe([{ id: 1, nature: 'pretire' }, { id: 2, nature: 'detachee' }, { id: 3, nature: 'joueur' }, { id: 4 }]).map((p) => p.id), [1, 4]);
});
