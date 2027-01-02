// Paramètres communs aux deux sites (serveur/parametres.mjs, page Paramètres) et plafond de fiches par joueur (fiches.mjs#verifierLePlafond) : un fichier de l'hôte,
// écrit par le site de dev (Créateur), relu par les deux services quand il change ; absent ou invalide, les derniers bons réglages, sinon les défauts ; le plafond
// refuse (409) la fiche de trop, à la création au compte (R322) comme à la copie d'un prétiré (R320). Les comptes et sessions sont ceux des aides d'essai.
//   node --test test/serveur-parametres.test.mjs
import assert from 'node:assert/strict';
import { chmodSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { CREATEURS_EXEMPTES_DU_PLAFOND, enregistrerFiche } from '../serveur/fiches.mjs';
import { DEFINITIONS, FORMAT_DES_PARAMETRES, NOM_DU_FICHIER, VALEURS_PAR_DEFAUT, creerParametres, validerFichier, validerValeur } from '../serveur/parametres.mjs';
import { COOKIE_SESSION, creerConnexion, creerJetonDeSession } from '../serveur/discord.mjs';
import { brancherLaLimiteDePortrait, limiteDePortrait, PORTRAIT_MAX } from '../src/lib/portrait.mjs';
import { ErreurValeur, valeurDuChamp } from '../src/lib/edition-modele.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { poserLAcces } from './aide-acces-d-essai.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const JSON_ = { 'content-type': 'application/json' };
const NOM = 'plafond_fiches_par_joueur';

function unService(t, options = {}) {
  const dossier = dossierTemporaire('parametres', { t });
  const fichier = join(dossier, NOM_DU_FICHIER);
  const journal = [];
  const p = creerParametres({ fichier, ecriture: true, journal: (l) => journal.push(l), ...options });
  return { dossier, fichier, journal, p };
}

test('le plafond de départ est de 50 fiches par joueur, avec des bornes ; sans fichier, les valeurs par défaut', (t) => {
  const { p } = unService(t);
  assert.equal(VALEURS_PAR_DEFAUT[NOM], 50);
  assert.equal(p.valeur(NOM), 50);
  assert.equal(p.etat().source, 'defaut');
  assert.equal(creerParametres({ fichier: null }).valeur(NOM), 50);
  assert.equal(validerValeur(NOM, DEFINITIONS[NOM].min), DEFINITIONS[NOM].min);
  for (const mauvaise of [0, -1, DEFINITIONS[NOM].max + 1, 1.5, '50', null, NaN]) assert.throws(() => validerValeur(NOM, mauvaise), Error, String(mauvaise));
  assert.throws(() => validerValeur('inconnu', 1), /inconnu/);
});

test('regler écrit le fichier de façon atomique, le note au journal (ancienne et nouvelle valeur, qui) et le relit ; un autre service le relit quand il change', (t) => {
  const { p, fichier, journal, dossier } = unService(t);
  const prod = creerParametres({ fichier, ecriture: false, journal: () => {} });
  assert.equal(prod.valeur(NOM), 50);
  const etat = p.regler({ [NOM]: 80 }, 'u-createur');
  assert.equal(etat.reglages.find((r) => r.nom === NOM).valeur, 80);
  assert.equal(etat.modifie_par, 'u-createur');
  assert.equal(JSON.parse(readFileSync(fichier, 'utf8')).format, FORMAT_DES_PARAMETRES);
  assert.deepEqual(readdirSync(dossier), [NOM_DU_FICHIER], 'aucun fichier temporaire ne reste');
  assert.ok(journal.some((l) => l.includes(`${NOM} 50 → 80`) && l.includes('u-createur')));
  assert.equal(prod.valeur(NOM), 80, 'la production relit dès que le fichier change');
  assert.throws(() => prod.regler({ [NOM]: 10 }, 'x'), /site de dev/, 'la production n’écrit jamais');
  assert.throws(() => p.regler({ [NOM]: 0 }, 'u'), /valeur de/);
  assert.throws(() => p.regler({ autre: 1 }, 'u'), /inconnu/);
  assert.throws(() => p.regler({}, 'u'), /Aucun/);
  assert.equal(p.valeur(NOM), 80, 'un refus ne change rien');
});

test('fichier invalide, trop gros ou retiré : les derniers bons réglages sont gardés, sinon les défauts ; un fichier corrigé reprend la main', (t) => {
  const { p, fichier, journal } = unService(t);
  writeFileSync(fichier, 'pas du json');
  assert.equal(p.valeur(NOM), 50);
  assert.equal(p.etat().source, 'defaut');
  assert.ok(journal.some((l) => l.includes('invalide')));
  writeFileSync(fichier, JSON.stringify({ format: FORMAT_DES_PARAMETRES, valeurs: { [NOM]: 70 } }));
  assert.equal(p.valeur(NOM), 70);
  writeFileSync(fichier, JSON.stringify({ format: FORMAT_DES_PARAMETRES, valeurs: { [NOM]: 9999999 } }));
  utimesSync(fichier, new Date(), new Date(Date.now() + 5000));
  assert.equal(p.valeur(NOM), 70, 'hors bornes : derniers bons');
  assert.equal(p.etat().source, 'derniers-bons');
  writeFileSync(fichier, JSON.stringify({ format: 'autre', valeurs: {} }));
  utimesSync(fichier, new Date(), new Date(Date.now() + 6000));
  assert.equal(p.valeur(NOM), 70, 'format inattendu : derniers bons');
  writeFileSync(fichier, ' '.repeat(20000));
  utimesSync(fichier, new Date(), new Date(Date.now() + 7000));
  assert.equal(p.valeur(NOM), 70, 'trop gros : derniers bons');
  writeFileSync(fichier, JSON.stringify({ format: FORMAT_DES_PARAMETRES, valeurs: { [NOM]: 12, futur: 1 } }));
  utimesSync(fichier, new Date(), new Date(Date.now() + 8000));
  assert.equal(p.valeur(NOM), 12, 'un réglage inconnu est ignoré');
  assert.deepEqual(Object.keys(validerFichier({ format: FORMAT_DES_PARAMETRES, valeurs: { futur: 1 } }).valeurs), []);
});

test('un dossier en lecture seule : regler échoue proprement, rien ne change', (t) => {
  const { p, dossier } = unService(t);
  if (process.getuid?.() === 0) return t.skip('root écrit malgré les droits');
  chmodSync(dossier, 0o555);
  try {
    assert.throws(() => p.regler({ [NOM]: 60 }, 'u'), /pas pu être écrits/);
    assert.equal(p.valeur(NOM), 50);
  } finally {
    chmodSync(dossier, 0o755); // avant le nettoyage du dossier temporaire (t.after de dossierTemporaire)
  }
});

function monde(t, { plafond, edition = false } = {}) {
  const dossier = dossierTemporaire('parametres-fiches', { t });
  const { chemin } = preparerBaseVivante({ regles: cheminDImport(), dossier: join(dossier, 'db') });
  const db = ouvrirBaseVivante(chemin);
  const a = poserLAcces({ prefixe: 'parametres', edition });
  for (const [id, nom, niveau] of [['u-createur', 'Créatrice', 'createur'], ['u-a', 'Alice', 'joueur'], ['u-b', 'Bob', 'joueur']]) poserUnCompte(db, id, nom, undefined, { niveau });
  const parametres = creerParametres({ fichier: join(dossier, NOM_DU_FICHIER), ecriture: true, journal: () => {} });
  if (plafond) parametres.regler({ [NOM]: plafond }, 'essai');
  const service = { edition, base: () => db, etat: () => ({}), journal: () => {}, dossier, acces: a.acces, connexion: a.connexion, parametres };
  const cookie = (niveau, u) => ({ cookie: a.session(niveau, { u }).cookie });
  const qui = { a: cookie('joueur', 'u-a'), b: cookie('joueur', 'u-b'), createur: cookie('createur', 'u-createur'), rien: {}, cle: a.avecCle };
  const appel = (methode, chemin, { de = 'rien', corps } = {}) => traiter({ methode, chemin, entetes: { ...JSON_, ...qui[de] }, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  return { db, appel, parametres };
}

test('le plafond refuse (409, message clair) la fiche de trop, à la création au compte et à la copie d’un prétiré ; il ne compte que les fiches du compte', (t) => {
  const m = monde(t, { plafond: 2 });
  const pretire = enregistrerFiche(m.db, ficheVide('Prétiré')).personnage.id;
  const creer = (de) => m.appel('POST', '/api/personnages/?nature=joueur', { de, corps: ficheVide('Neuve') });
  assert.equal(creer('a').statut, 201);
  assert.equal(m.appel('POST', `/api/personnages/${pretire}/copie/`, { de: 'a', corps: {} }).statut, 201);
  const refus = creer('a');
  assert.equal(refus.statut, 409);
  assert.match(refus.corps.erreur, /limite de 2 fiches/);
  assert.equal(m.appel('POST', `/api/personnages/${pretire}/copie/`, { de: 'a', corps: {} }).statut, 409);
  assert.equal(creer('b').statut, 201, 'le plafond est par compte');
  assert.equal(m.db.prepare("SELECT count(*) AS n FROM personnage WHERE proprietaire_id = 'u-a'").get().n, 2);
  // le plafond relevé s'applique aussitôt
  m.parametres.regler({ [NOM]: 3 }, 'essai');
  assert.equal(creer('a').statut, 201);
  // les Créateurs : plafond pour tous tant que le propriétaire n'a pas tranché (une seule constante)
  assert.equal(CREATEURS_EXEMPTES_DU_PLAFOND, false);
});

test('sans fichier de paramètres, la création garde le plafond par défaut (50)', (t) => {
  const m = monde(t);
  assert.equal(m.parametres.valeur(NOM), 50);
  assert.equal(m.appel('POST', '/api/personnages/?nature=joueur', { de: 'a', corps: ficheVide('Neuve') }).statut, 201);
});

test('GET et POST /api/parametres/ : le site de dev et un Créateur seulement ; le changement s’applique aussitôt et refuse un réglage hors bornes', (t) => {
  const m = monde(t, { edition: true });
  const lire = (de) => m.appel('GET', '/api/parametres/', { de });
  assert.equal(lire('createur').statut, 200);
  assert.equal(lire('createur').corps.reglages.find((r) => r.nom === NOM).valeur, 50);
  for (const de of ['a', 'cle']) assert.equal(lire(de).statut, 403, de);
  assert.equal(lire('rien').statut, 401);
  const poser = (de, valeurs) => m.appel('POST', '/api/parametres/', { de, corps: { valeurs } });
  assert.equal(poser('a', { [NOM]: 5 }).statut, 403);
  assert.equal(poser('cle', { [NOM]: 5 }).statut, 403);
  assert.equal(poser('createur', { [NOM]: 0 }).statut, 400);
  assert.equal(poser('createur', { inconnu: 1 }).statut, 400);
  const bon = poser('createur', { [NOM]: 7 });
  assert.equal(bon.statut, 200);
  assert.equal(m.parametres.valeur(NOM), 7);
  assert.equal(m.appel('PUT', '/api/parametres/', { de: 'createur', corps: {} }).statut, 405);
});

test('en production (sans édition), /api/parametres/ est refusé (403) : la page n’existe que sur le site de dev', (t) => {
  const m = monde(t);
  assert.equal(m.appel('GET', '/api/parametres/', { de: 'createur' }).statut, 403);
  assert.equal(m.appel('POST', '/api/parametres/', { de: 'createur', corps: { valeurs: { [NOM]: 5 } } }).statut, 403);
});

// R363 : la durée maximale de session et la taille d'un portrait, réglées par la page, lues à chaque usage
test('R363 : la durée de session et la taille de portrait ont des défauts (30 jours, 700 Ko) et des bornes qui refusent 0 et l’absurde', () => {
  assert.equal(VALEURS_PAR_DEFAUT.duree_max_session_jours, 30);
  assert.equal(VALEURS_PAR_DEFAUT.taille_max_portrait_ko, 700);
  for (const [nom, mauvaises] of [['duree_max_session_jours', [0, -1, 367, 1.5, '30']], ['taille_max_portrait_ko', [0, 49, 701, 1.5, null]]]) {
    for (const m of mauvaises) assert.throws(() => validerValeur(nom, m), Error, `${nom} ${m}`);
    assert.equal(validerValeur(nom, DEFINITIONS[nom].min), DEFINITIONS[nom].min);
    assert.equal(validerValeur(nom, DEFINITIONS[nom].max), DEFINITIONS[nom].max);
    assert.ok(DEFINITIONS[nom].unite && DEFINITIONS[nom].libelle && DEFINITIONS[nom].aide, 'la page affiche libellé, unité et aide');
  }
  assert.equal(DEFINITIONS.taille_max_portrait_ko.max * 1000, PORTRAIT_MAX, 'jamais au-delà de la limite de la base');
});

test('R363 : la taille maximale d’un portrait s’applique à la prochaine écriture, sans redémarrage, et jamais au-delà de la base', (t) => {
  const { p } = unService(t);
  t.after(() => brancherLaLimiteDePortrait(null));
  brancherLaLimiteDePortrait(() => p.valeur('taille_max_portrait_ko') * 1000);
  assert.equal(limiteDePortrait(), PORTRAIT_MAX);
  p.regler({ taille_max_portrait_ko: 100 }, 'essai');
  assert.equal(limiteDePortrait(), 100_000);
  const champ = { type: 'image', libelle: 'Portrait', max: PORTRAIT_MAX };
  assert.throws(() => valeurDuChamp(champ, `data:image/webp;base64,${'A'.repeat(100_001)}`, 'portrait'), (e) => e instanceof ErreurValeur && /trop lourde \(100000/.test(e.message));
  brancherLaLimiteDePortrait(() => 5_000_000);
  assert.equal(limiteDePortrait(), PORTRAIT_MAX, 'au-delà de la base : la limite de la base');
  brancherLaLimiteDePortrait(null);
  assert.equal(limiteDePortrait(), PORTRAIT_MAX);
});

test('R363 : la durée maximale de session suit le réglage à chaque requête, y compris pour les sessions déjà ouvertes', (t) => {
  const { p } = unService(t);
  const T0 = 1_796_000_000;
  const horloge = { t: T0 * 1000 };
  const a = poserLAcces({ prefixe: 'duree-session', edition: true, horloge: () => horloge.t });
  const connexion = creerConnexion({ fichier: a.fichierDiscord, edition: true, horloge: () => horloge.t, journal: () => {}, dureeMaxJours: () => p.valeur('duree_max_session_jours') });
  const jeton = (o) => ({ cookie: `${COOKIE_SESSION}=${creerJetonDeSession(a.reglage.secret_de_session, { u: 'u-1', n: 'mj', o, exp: T0 + 3600 })}` });
  const ouverte = jeton(T0 - 20 * 86400); // ouverte il y a 20 jours
  assert.ok(connexion.session(ouverte), 'sous 30 jours (défaut)');
  p.regler({ duree_max_session_jours: 10 }, 'essai');
  assert.equal(connexion.session(ouverte), null, 'raccourcie à 10 jours : la session déjà ouverte est refusée aussitôt');
  p.regler({ duree_max_session_jours: 60 }, 'essai');
  assert.ok(connexion.session(ouverte), 'rallongée : de nouveau valable');
});

test('R526 : les réglages oui_non des commandes du robot sont à non par défaut et n’acceptent qu’un booléen', (t) => {
  const { p } = unService(t);
  for (const nom of ['commandes_discord', 'commandes_discord_essai']) {
    assert.equal(DEFINITIONS[nom].type, 'oui_non');
    assert.equal(VALEURS_PAR_DEFAUT[nom], false);
    assert.equal(validerValeur(nom, true), true);
    for (const mauvaise of [1, 0, 'true', null, undefined]) assert.throws(() => validerValeur(nom, mauvaise), Error, String(mauvaise));
    assert.ok(DEFINITIONS[nom].libelle && DEFINITIONS[nom].aide);
    assert.equal(p.regler({ [nom]: true }, 'essai').reglages.find((r) => r.nom === nom).valeur, true);
    assert.equal(p.regler({ [nom]: false }, 'essai').reglages.find((r) => r.nom === nom).valeur, false);
  }
});
