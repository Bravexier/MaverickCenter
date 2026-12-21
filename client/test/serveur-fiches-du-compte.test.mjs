// Les fiches du compte, fin de l'étape E8 (R430 à R434 ; client/serveur/acces-routes.mjs, acces.mjs, fiches.mjs, api.mjs) :
//   - R430 : au site de dev, le propriétaire d'une fiche de joueur (Joueur, MJ, Créateur) la modifie et règle son « Visible par » ; un non-propriétaire reste refusé (R351),
//     le prétiré reste au Créateur (R355), la création, la copie et la suppression d'une fiche ne bougent pas, une clé n'y suffit jamais ;
//   - R431 : le Créateur seul range une fiche détachée au compte d'un autre joueur (nature `joueur`, visibilité privée) ;
//   - R432 : le propriétaire ne montre sa fiche qu'aux membres de ses groupes (liste des possibles, lecture, remplacement), sans rien d'autre d'un compte ;
//   - R433 : la liste des fiches porte `peut_ranger` (le Créateur seul) pour les prétirés et les fiches détachées, que la page range dans « Fiches sans joueur ».
// Aucune valeur de règle figée. Aucun appel réseau.
//   node --test test/serveur-fiches-du-compte.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { MESSAGE_FICHE_DETACHEE, MESSAGE_PARTAGE_HORS_GROUPE, appelantDe, enregistrerFiche, lireFiche } from '../serveur/fiches.mjs';
import { effacerLeCompte } from '../serveur/utilisateurs.mjs';
import { poserLAcces } from './aide-acces-d-essai.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const JSON_ = { 'content-type': 'application/json' };
const ADRESSE = '/api/personnages/';
const T = '2026-01-01T00:00:00Z';

/**
 * Un site d'essai (sans porte : la production, où le service juge seul ; `porte` : le site de dev, fermé aux Joueurs hors R430) : Alice, Bob, Carole, Eve (Joueurs), un MJ, un Créateur, un Observateur ; groupes : g1 (Alice, Bob, l'Observateur), g2 (Alice, le MJ),
 * g3 (Carole, Bob) ; Eve n'est dans aucun groupe. Fiches : celle d'Alice (privée), celle du MJ (privée), un prétiré.
 */
function monde(t, { porte = false } = {}) {
  const dossier = dossierTemporaire('fiches-du-compte', { t });
  const regles = join(dossier, 'maverick.db');
  const schema = new DatabaseSync(regles);
  schema.exec(readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8'));
  schema.close();
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles, dossier: join(dossier, 'db') }).chemin);
  const a = poserLAcces({ prefixe: 'fiches-du-compte', edition: porte });
  for (const [id, nom, niveau] of [['u-createur', 'Créatrice', 'createur'], ['u-mj', 'Maître', 'mj'], ['u-a', 'Alice', 'joueur'], ['u-b', 'Bob', 'joueur'],
    ['u-c', 'Carole', 'joueur'], ['u-e', 'Eve', 'joueur'], ['u-o', 'Observateur', 'observateur']]) poserUnCompte(db, id, nom, undefined, { niveau });
  const service = { edition: porte, base: () => db, etat: () => ({ service: 'essai' }), journal: () => {}, dossier, connexion: a.connexion, ...(porte ? { acces: a.acces } : {}) };
  const qui = { rien: {}, cle: a.avecCle, depot: {}, observateur: a.session('observateur', { u: 'u-o' }), a: a.session('joueur', { u: 'u-a' }), b: a.session('joueur', { u: 'u-b' }),
    c: a.session('joueur', { u: 'u-c' }), e: a.session('joueur', { u: 'u-e' }), mj: a.session('mj', { u: 'u-mj' }), createur: a.session('createur', { u: 'u-createur' }) };
  const appel = (methode, chemin, { de = 'rien', corps } = {}) => traiter({ methode, chemin, entetes: { ...JSON_, ...qui[de] }, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  const fiche = (nom, proprietaire, visibilite = 'privee') => {
    const id = enregistrerFiche(db, { nom }).personnage.id;
    if (proprietaire) db.prepare("UPDATE personnage SET nature = 'joueur', proprietaire_id = ?, visibilite = ? WHERE id = ?").run(proprietaire, visibilite, id);
    return id;
  };
  const f = { a: fiche('Fiche d’Alice', 'u-a'), mj: fiche('Fiche du MJ', 'u-mj'), pretire: fiche('Prétiré d’essai', null) };
  for (const g of ['g1', 'g2', 'g3']) db.prepare("INSERT INTO groupe (id, nom, nature, cree_le) VALUES (?, ?, 'one_shot', ?)").run(g, `Table ${g}`, T);
  for (const [g, u] of [['g1', 'u-a'], ['g1', 'u-b'], ['g1', 'u-o'], ['g2', 'u-a'], ['g2', 'u-mj'], ['g3', 'u-c'], ['g3', 'u-b']]) {
    db.prepare("INSERT INTO groupe_membre (groupe_id, utilisateur_id, role, rejoint_le) VALUES (?, ?, 'joueur', ?)").run(g, u, T);
  }
  const lue = (id, u = 'u-createur', n = 'createur') => lireFiche(db, id, appelantDe({ u, n }));
  const ligne = (id) => ({ ...db.prepare('SELECT nature, proprietaire_id, visibilite, nom FROM personnage WHERE id = ?').get(id) });
  const partages = (id) => db.prepare('SELECT utilisateur_id FROM personnage_partage WHERE personnage_id = ? ORDER BY 1').all(id).map((l) => l.utilisateur_id);
  return { db, appel, f, lue, ligne, partages, qui };
}

test('R430 : au site de dev, le propriétaire (Joueur, MJ ou Créateur) modifie sa fiche et son « Visible par » ; un autre non (R351), le prétiré reste au Créateur (R355), une clé n’y suffit jamais', (t) => {
  const m = monde(t, { porte: true });
  // Alice (Joueur) et le MJ modifient leur propre fiche
  for (const [de, id, u, n] of [['a', m.f.a, 'u-a', 'joueur'], ['mj', m.f.mj, 'u-mj', 'mj']]) {
    const lue = m.lue(id, u, n);
    const r = m.appel('PUT', `${ADRESSE}${id}/`, { de, corps: { ...lue, nom: `Renommée par ${de}` } });
    assert.equal(r.statut, 200, `${de} : ${JSON.stringify(r.corps)}`);
    assert.equal(m.ligne(id).nom, `Renommée par ${de}`);
    assert.equal(r.corps.peut_ecrire, true);
    const v = m.appel('PUT', `${ADRESSE}${id}/visibilite/`, { de, corps: { visibilite: 'tous' } });
    assert.equal(v.statut, 200, `${de} : visibilité`);
    assert.equal(m.ligne(id).visibilite, 'tous');
  }
  // R432 : la liste des destinataires passe la même porte (Joueur au moins), le service exige le propriétaire
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/partage/`, { de: 'a' }).statut, 200);
  assert.equal(m.appel('PUT', `${ADRESSE}${m.f.a}/partage/`, { de: 'a', corps: { utilisateurs: [] } }).statut, 200);
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/partage/`, { de: 'cle' }).statut, 403);
  // R351 : un autre (la fiche d'Alice est désormais « tous », visible de Bob, du MJ, du Créateur) ne la modifie pas, Créateur compris ; rien n'est écrit
  const lue = m.lue(m.f.a, 'u-a', 'joueur');
  for (const de of ['b', 'mj', 'createur']) {
    const r = m.appel('PUT', `${ADRESSE}${m.f.a}/`, { de, corps: { ...lue, nom: `Pris par ${de}` } });
    assert.equal(r.statut, 403, `${de} : fiche d’un autre`);
    assert.notEqual(r.corps.acces, 'niveau', `${de} : le refus est celui du service (propriétaire), pas celui de la porte`);
    assert.equal(m.appel('PUT', `${ADRESSE}${m.f.a}/visibilite/`, { de, corps: { visibilite: 'privee' } }).statut, 403, `${de} : visibilité d’un autre`);
  }
  assert.equal(m.ligne(m.f.a).nom, 'Renommée par a');
  // R355 : le prétiré se modifie d'un Créateur seul
  const pretire = m.lue(m.f.pretire);
  for (const de of ['a', 'mj']) assert.equal(m.appel('PUT', `${ADRESSE}${m.f.pretire}/`, { de, corps: { ...pretire, nom: 'X' } }).statut, 403, `${de} : prétiré`);
  assert.equal(m.appel('PUT', `${ADRESSE}${m.f.pretire}/`, { de: 'createur', corps: { ...pretire, nom: 'Prétiré retouché' } }).statut, 200);
  // une clé, un Observateur et un visiteur restent à la porte
  for (const [de, statut, acces] of [['rien', 401, 'connexion'], ['cle', 403, 'cle'], ['observateur', 403, 'niveau']]) {
    const r = m.appel('PUT', `${ADRESSE}${m.f.a}/`, { de, corps: { ...lue, nom: 'Porte' } });
    assert.deepEqual([r.statut, r.corps.acces], [statut, acces], de);
  }
  assert.equal(m.ligne(m.f.a).nom, 'Renommée par a');
});

test('R430 : la suppression, la création, la copie et « ranger au compte » ne changent pas au site de dev (la porte garde le Créateur, ou le MJ pour la copie) ; une fiche détachée reste interdite d’écriture', (t) => {
  const m = monde(t, { porte: true });
  const v = m.lue(m.f.a, 'u-a', 'joueur').version;
  const refusDeLaPorte = (r) => r.statut === 403 && r.corps.acces === 'niveau';
  assert.ok(refusDeLaPorte(m.appel('DELETE', `${ADRESSE}${m.f.a}/`, { de: 'a', corps: { version: v } })), 'suppression : le Créateur seul à la porte');
  assert.ok(refusDeLaPorte(m.appel('POST', `${ADRESSE}?nature=joueur`, { de: 'a', corps: { nom: 'Neuve' } })), 'création au compte : la porte');
  assert.ok(refusDeLaPorte(m.appel('POST', `${ADRESSE}${m.f.pretire}/copie/`, { de: 'a', corps: {} })), 'copie : une session MJ au moins à la porte');
  assert.ok(refusDeLaPorte(m.appel('PUT', `${ADRESSE}${m.f.pretire}/proprietaire/`, { de: 'mj', corps: { utilisateur_id: 'u-a' } })), 'ranger : le Créateur seul');
  assert.equal(m.ligne(m.f.a).nom, 'Fiche d’Alice');
  // une fiche détachée : la porte laisse passer le PUT d'une session Joueur, le service le refuse (R313 (2))
  effacerLeCompte(m.db, m.db.prepare('SELECT discord_id FROM utilisateur WHERE id = ?').get('u-a').discord_id);
  const detachee = m.lue(m.f.a);
  for (const de of ['b', 'mj', 'createur']) {
    const r = m.appel('PUT', `${ADRESSE}${m.f.a}/`, { de, corps: { ...detachee, nom: 'Prise' } });
    assert.notEqual(r.corps.acces, 'niveau', `${de} : la porte laisse passer, le service juge`);
    assert.equal(r.statut, de === 'createur' ? 403 : 404, `${de} : la fiche privée n’existe que pour le Créateur`);
    if (de === 'createur') assert.equal(r.corps.erreur, MESSAGE_FICHE_DETACHEE);
  }
});

test('R431 : le Créateur range une fiche détachée au compte d’un autre joueur (nature joueur, visibilité privée) ; un compte Observateur, inconnu ou un non-Créateur sont refusés ; la fiche d’un joueur ne change pas de main (R351)', (t) => {
  const m = monde(t);
  m.db.prepare("UPDATE personnage SET visibilite = 'tous' WHERE id = ?").run(m.f.a);
  effacerLeCompte(m.db, m.db.prepare('SELECT discord_id FROM utilisateur WHERE id = ?').get('u-a').discord_id);
  assert.equal(m.ligne(m.f.a).nature, 'detachee');
  const adresse = `${ADRESSE}${m.f.a}/proprietaire/`;
  const avant = m.ligne(m.f.a);
  // refus : un non-Créateur (à la porte), un compte inconnu ou Observateur (le service), rien d'écrit
  for (const de of ['a', 'b', 'mj', 'cle']) assert.equal(m.appel('PUT', adresse, { de, corps: { utilisateur_id: 'u-b' } }).statut, 403, de);
  for (const compte of ['u-inconnu', 'u-o', '', undefined]) assert.equal(m.appel('PUT', adresse, { de: 'createur', corps: { utilisateur_id: compte } }).statut, 400, String(compte));
  assert.deepEqual(m.ligne(m.f.a), avant);
  // le rangement : au compte de Bob, en privé
  const r = m.appel('PUT', adresse, { de: 'createur', corps: { utilisateur_id: 'u-b' } });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual([r.corps.nature, r.corps.proprietaire.id, r.corps.visibilite], ['joueur', 'u-b', 'privee']);
  assert.deepEqual(m.ligne(m.f.a), { ...avant, nature: 'joueur', proprietaire_id: 'u-b', visibilite: 'privee' });
  // elle est à Bob : lui seul la modifie, Carole ne la voit pas ; elle ne se range plus (R351)
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/`, { de: 'c' }).statut, 404);
  const lue = m.lue(m.f.a, 'u-b', 'joueur');
  assert.equal(m.appel('PUT', `${ADRESSE}${m.f.a}/`, { de: 'b', corps: { ...lue, nom: 'Chez Bob' } }).statut, 200);
  assert.equal(m.appel('PUT', adresse, { de: 'createur', corps: { utilisateur_id: 'u-c' } }).statut, 403);
  // la fiche d'un joueur ne se range pas ; un prétiré se range toujours (même un compte Observateur, comme avant)
  assert.equal(m.appel('PUT', `${ADRESSE}${m.f.mj}/proprietaire/`, { de: 'createur', corps: { utilisateur_id: 'u-b' } }).statut, 403);
  assert.equal(m.appel('PUT', `${ADRESSE}${m.f.pretire}/proprietaire/`, { de: 'createur', corps: { utilisateur_id: 'u-c' } }).statut, 200);
});

test('R433, R431 : la liste porte `peut_ranger` pour le Créateur seul, sur les prétirés et les fiches détachées visibles ; jamais sur la fiche d’un joueur', (t) => {
  const m = monde(t);
  m.db.prepare("UPDATE personnage SET visibilite = 'tous' WHERE id = ?").run(m.f.a);
  effacerLeCompte(m.db, m.db.prepare('SELECT discord_id FROM utilisateur WHERE id = ?').get('u-a').discord_id);
  const liste = (de) => new Map(m.appel('GET', ADRESSE, { de }).corps.personnages.map((p) => [p.id, p]));
  const duCreateur = liste('createur');
  assert.deepEqual([duCreateur.get(m.f.a).nature, duCreateur.get(m.f.a).peut_ranger], ['detachee', true], 'détachée');
  assert.equal(duCreateur.get(m.f.pretire).peut_ranger, true, 'prétiré');
  assert.equal(duCreateur.get(m.f.mj).peut_ranger, false, 'fiche d’un joueur');
  for (const de of ['b', 'mj']) {
    const l = liste(de);
    assert.equal(l.get(m.f.a).nature, 'detachee', `${de} voit la fiche détachée « tous »`);
    assert.ok([...l.values()].every((p) => p.peut_ranger === false), `${de} : jamais « peut_ranger »`);
  }
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/`, { de: 'createur' }).corps.peut_ranger, true);
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/`, { de: 'b' }).corps.peut_ranger, false);
});

test('R432 : les destinataires possibles sont les membres des groupes du propriétaire (lui exclu, jamais un Observateur), avec leur id et leur nom d’affichage seulement ; sans groupe, la liste est vide', (t) => {
  const m = monde(t);
  const lue = (de, id = m.f.a) => m.appel('GET', `${ADRESSE}${id}/partage/`, { de });
  const r = lue('a');
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(r.corps.possibles.map((p) => p.id).sort(), ['u-b', 'u-mj'], 'Bob (g1) et le MJ (g2) ; pas Carole (g3 sans Alice), Eve, l’Observateur (g1) ni Alice');
  for (const p of r.corps.possibles) assert.deepEqual(Object.keys(p).sort(), ['id', 'nom_affichage'], 'ni niveau, ni identifiant Discord');
  assert.deepEqual(r.corps.destinataires, []);
  // un propriétaire sans groupe : rien à choisir, la liste vide s'écrit, un compte est refusé
  m.db.prepare("UPDATE personnage SET proprietaire_id = 'u-e' WHERE id = ?").run(m.f.mj);
  m.db.prepare("UPDATE personnage SET nature = 'joueur', proprietaire_id = 'u-e', visibilite = 'privee' WHERE id = ?").run(m.f.mj);
  assert.deepEqual(lue('e', m.f.mj).corps.possibles, []);
  assert.equal(m.appel('PUT', `${ADRESSE}${m.f.mj}/partage/`, { de: 'e', corps: { utilisateurs: [] } }).statut, 200);
  const hors = m.appel('PUT', `${ADRESSE}${m.f.mj}/partage/`, { de: 'e', corps: { utilisateurs: ['u-b'] } });
  assert.equal(hors.statut, 400);
  assert.equal(hors.corps.erreur, MESSAGE_PARTAGE_HORS_GROUPE);
});

test('R432, R351 : le propriétaire seul lit et remplace la liste ; un compte hors de ses groupes, inconnu, le sien ou une forme fausse est refusé sans rien écrire ; le destinataire voit la fiche, puis plus quand la liste est vidée', (t) => {
  const m = monde(t);
  const adresse = `${ADRESSE}${m.f.a}/partage/`;
  const ecrit = (de, utilisateurs, id = adresse) => m.appel('PUT', id, { de, corps: { utilisateurs } });
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/`, { de: 'b' }).statut, 404, 'privée : Bob ne la voit pas');
  const ok = ecrit('a', ['u-b', 'u-b', 'u-mj']);
  assert.equal(ok.statut, 200, JSON.stringify(ok.corps));
  assert.deepEqual(m.partages(m.f.a), ['u-b', 'u-mj'], 'un doublon compte pour un');
  assert.deepEqual(ok.corps.destinataires.map((d) => [d.id, d.dans_un_groupe]), [['u-b', true], ['u-mj', true]]);
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/`, { de: 'b' }).statut, 200, 'le destinataire la voit (motif « partage »)');
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/`, { de: 'b' }).corps.peut_ecrire, false, 'sans la modifier');
  // refus : rien ne change
  for (const [de, utilisateurs, statut] of [['a', ['u-c'], 400], ['a', ['u-b', 'u-c'], 400], ['a', ['u-o'], 400], ['a', ['u-inconnu'], 400], ['a', ['u-a'], 400], ['a', 'u-b', 400],
    ['a', [1], 400], ['a', undefined, 400], ['b', [], 403], ['mj', [], 403], ['createur', [], 403], ['c', [], 404]]) {
    assert.equal(ecrit(de, utilisateurs).statut, statut, `${de} ${JSON.stringify(utilisateurs)}`);
  }
  for (const de of ['b', 'mj', 'createur']) assert.equal(m.appel('GET', adresse, { de }).statut, 403, `${de} : lecture de la liste d’une fiche d'un autre`);
  assert.deepEqual(m.partages(m.f.a), ['u-b', 'u-mj']);
  // un prétiré se montre déjà à tous ; une clé et un Observateur n'ont aucune fiche (le site de dev les arrête à la porte : test précédent)
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.pretire}/partage/`, { de: 'createur' }).statut, 400);
  for (const de of ['cle', 'observateur']) assert.ok([403, 404].includes(m.appel('GET', adresse, { de }).statut), de);
  // vider la liste : plus de partage, le destinataire ne voit plus la fiche
  assert.equal(ecrit('a', []).statut, 200);
  assert.deepEqual(m.partages(m.f.a), []);
  assert.equal(m.appel('GET', `${ADRESSE}${m.f.a}/`, { de: 'b' }).statut, 404);
});

test('R432 : un destinataire qui a quitté les groupes du propriétaire est signalé (`dans_un_groupe` faux) et ne se re-choisit plus ; le partage existant n’est pas retiré par le service (comportement à confirmer)', (t) => {
  const m = monde(t);
  const adresse = `${ADRESSE}${m.f.a}/partage/`;
  assert.equal(m.appel('PUT', adresse, { de: 'a', corps: { utilisateurs: ['u-b'] } }).statut, 200);
  m.db.prepare("DELETE FROM groupe_membre WHERE utilisateur_id = 'u-b' AND groupe_id = 'g1'").run();
  const r = m.appel('GET', adresse, { de: 'a' });
  assert.deepEqual(r.corps.destinataires.map((d) => [d.id, d.dans_un_groupe]), [['u-b', false]]);
  assert.ok(!r.corps.possibles.some((p) => p.id === 'u-b'));
  assert.deepEqual(m.partages(m.f.a), ['u-b'], 'rien n’est retiré tout seul');
  assert.equal(m.appel('PUT', adresse, { de: 'a', corps: { utilisateurs: ['u-b'] } }).statut, 400, 'il ne se re-choisit pas');
  assert.equal(m.appel('PUT', adresse, { de: 'a', corps: { utilisateurs: [] } }).statut, 200);
});
