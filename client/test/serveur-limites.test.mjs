// Limites de demandes par minute (serveur/limites.mjs, R359) : les trois classes, la fenêtre d'une minute, l'adresse du visiteur prise depuis la DROITE de
// X-Forwarded-For (jamais la valeur forgeable de gauche), les exemptions (boucle locale, clés valides), la mémoire bornée, les réglages de la page Paramètres.
//   node --test test/serveur-limites.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FENETRE_MS, REGLAGE_DE_LA_CLASSE, adresseDuVisiteur, classeDeLaDemande, cleDAdresse, creerLimites, estLocale } from '../serveur/limites.mjs';
import { DEFINITIONS, VALEURS_PAR_DEFAUT, validerValeur } from '../serveur/parametres.mjs';

const NGINX = '172.18.0.3';
const demande = (methode, chemin, xff, adresse = NGINX, entetes = {}) => ({ methode, chemin, adresse, entetes: { ...(xff ? { 'x-forwarded-for': xff } : {}), ...entetes } });

test('quatre réglages par défaut 30 / 10 / 300 / 1 200, bornés, sur la page Paramètres', () => {
  assert.deepEqual(Object.values(REGLAGE_DE_LA_CLASSE).map((n) => VALEURS_PAR_DEFAUT[n]), [10, 30, 300, 1200]);
  for (const n of Object.values(REGLAGE_DE_LA_CLASSE)) {
    assert.equal(DEFINITIONS[n].type, 'entier');
    assert.equal(validerValeur(n, DEFINITIONS[n].min), DEFINITIONS[n].min);
    assert.throws(() => validerValeur(n, DEFINITIONS[n].min - 1), Error);
    assert.throws(() => validerValeur(n, DEFINITIONS[n].max + 1), Error);
  }
});

test('la classe d’une demande : connexion, enregistrement (méthodes qui écrivent), lecture, image de la galerie ; rien hors /api/', () => {
  assert.equal(classeDeLaDemande('GET', '/api/galerie/portrait%3Aab/image/'), 'image');
  assert.equal(classeDeLaDemande('HEAD', '/api/galerie/x/vignette'), 'image');
  assert.equal(classeDeLaDemande('GET', '/api/galerie/'), 'lecture');
  assert.equal(classeDeLaDemande('DELETE', '/api/galerie/x/'), 'enregistrement');
  // une lecture faite en POST (le bestiaire en demande une par portrait), à la différence de l’enregistrement du lot
  assert.equal(classeDeLaDemande('POST', '/api/edition/portrait/'), 'lecture');
  assert.equal(classeDeLaDemande('POST', '/api/edition/'), 'enregistrement');
  assert.equal(classeDeLaDemande('GET', '/api/connexion/discord/'), 'connexion');
  assert.equal(classeDeLaDemande('GET', '/api/connexion/discord/retour/'), 'connexion');
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(classeDeLaDemande(m, '/api/fiches/'), 'enregistrement', m);
  for (const m of ['GET', 'HEAD', 'OPTIONS']) assert.equal(classeDeLaDemande(m, '/api/etat/'), 'lecture', m);
  assert.equal(classeDeLaDemande('GET', '/index.html'), null);
});

test('l’adresse du visiteur se prend depuis la droite : Caddy puis nginx, la valeur forgée à gauche est ignorée', () => {
  // Caddy a posé l'adresse du visiteur ; nginx a ajouté celle de Caddy ; la connexion directe est nginx
  assert.equal(adresseDuVisiteur({ 'x-forwarded-for': '203.0.113.7, 172.18.0.1' }, NGINX, 2), '203.0.113.7');
  assert.equal(adresseDuVisiteur({ 'x-forwarded-for': '1.2.3.4, 203.0.113.7, 172.18.0.1' }, NGINX, 2), '203.0.113.7');
  // chaîne plus courte que prévu : la valeur la plus à gauche
  assert.equal(adresseDuVisiteur({ 'x-forwarded-for': '203.0.113.7' }, NGINX, 2), '203.0.113.7');
  // sans en-tête, ou valeur qui n'est pas une adresse : la connexion directe
  assert.equal(adresseDuVisiteur({}, NGINX, 2), NGINX);
  assert.equal(adresseDuVisiteur({ 'x-forwarded-for': 'pas-une-adresse, 172.18.0.1' }, NGINX, 2), NGINX);
  // IPv4 inscrite en IPv6, et IPv6 réduite à son /64
  assert.equal(cleDAdresse('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(cleDAdresse('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), cleDAdresse('2001:db8:1:2::1'));
  assert.notEqual(cleDAdresse('2001:db8:1:3::1'), cleDAdresse('2001:db8:1:2::1'));
  assert.ok(estLocale('127.0.0.1') && estLocale('::1') && estLocale('::ffff:127.0.0.1') && !estLocale(NGINX));
});

test('l’excès est refusé jusqu’à la fin de la minute, par visiteur et par classe ; Retry-After en secondes', () => {
  let t = 1_000_000;
  const valeurs = { limite_enregistrements_par_minute: 3, limite_connexions_par_minute: 2, limite_lectures_par_minute: 5 };
  const l = creerLimites({ parametres: { valeur: (n) => valeurs[n] }, mandataires: 2, maintenant: () => t });
  const ecrire = (ip) => l.compter(demande('POST', '/api/fiches/', `${ip}, 172.18.0.1`));
  for (let i = 0; i < 3; i += 1) assert.equal(ecrire('203.0.113.7'), null);
  t += 10_000;
  const refus = ecrire('203.0.113.7');
  assert.equal(refus.classe, 'enregistrement');
  assert.equal(refus.premiere, true);
  assert.equal(refus.retry_apres, 50);
  assert.equal(ecrire('203.0.113.7').premiere, false);
  // un autre visiteur, une autre classe : intacts ; la valeur forgée à gauche ne change pas le visiteur
  assert.equal(ecrire('203.0.113.8'), null);
  assert.ok(l.compter(demande('POST', '/api/fiches/', '9.9.9.9, 203.0.113.7, 172.18.0.1')));
  assert.equal(l.compter(demande('GET', '/api/etat/', '203.0.113.7, 172.18.0.1')), null);
  for (let i = 0; i < 2; i += 1) assert.equal(l.compter(demande('GET', '/api/connexion/discord/', '203.0.113.7, 172.18.0.1')), null);
  assert.equal(l.compter(demande('GET', '/api/connexion/discord/', '203.0.113.7, 172.18.0.1')).classe, 'connexion');
  for (let i = 0; i < 4; i += 1) l.compter(demande('GET', '/api/etat/', '203.0.113.7, 172.18.0.1'));
  assert.equal(l.compter(demande('GET', '/api/etat/', '203.0.113.7, 172.18.0.1')).classe, 'lecture');
  // la minute suivante repart de zéro
  t += FENETRE_MS;
  assert.equal(ecrire('203.0.113.7'), null);
});

test('exemptés : la boucle locale (contrôles de santé), une clé valide ; une limite changée dans les paramètres s’applique aussitôt', () => {
  const valeurs = { limite_lectures_par_minute: 2 };
  const acces = { droit: (e) => ({ cle: e['x-maverick-cle'] === 'bonne' ? 'lecture' : null }) };
  const l = creerLimites({ parametres: { valeur: (n) => valeurs[n] ?? VALEURS_PAR_DEFAUT[n] }, acces, mandataires: 2 });
  for (let i = 0; i < 20; i += 1) {
    assert.equal(l.compter(demande('GET', '/api/etat/', null, '127.0.0.1')), null);
    assert.equal(l.compter(demande('GET', '/api/etat/', '203.0.113.7, 172.18.0.1', NGINX, { 'x-maverick-cle': 'bonne' })), null);
  }
  assert.equal(l.compter(demande('GET', '/api/etat/', '203.0.113.7, 172.18.0.1', NGINX, { 'x-maverick-cle': 'mauvaise' })), null);
  assert.equal(l.compter(demande('GET', '/api/etat/', '203.0.113.7, 172.18.0.1')), null);
  assert.ok(l.compter(demande('GET', '/api/etat/', '203.0.113.7, 172.18.0.1')));
  valeurs.limite_lectures_par_minute = 100;
  assert.equal(l.compter(demande('GET', '/api/etat/', '203.0.113.7, 172.18.0.1')), null);
});

test('sans paramètres posés, les valeurs par défaut s’appliquent ; la mémoire reste bornée', () => {
  const l = creerLimites({ mandataires: 1, plafond: 100 });
  for (let i = 0; i < 30; i += 1) assert.equal(l.compter(demande('POST', '/api/fiches/', null, '10.0.0.1')), null);
  assert.ok(l.compter(demande('POST', '/api/fiches/', null, '10.0.0.1')));
  for (let i = 0; i < 1000; i += 1) l.compter(demande('GET', '/api/etat/', null, `10.1.${i >> 8}.${i & 255}`));
  assert.ok(l.taille() <= 100, `${l.taille()} fenêtres`);
});
