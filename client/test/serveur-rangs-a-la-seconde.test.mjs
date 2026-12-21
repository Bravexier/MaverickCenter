// R357 (audit de sécurité du 2026-12-09 ; R314, R344 tiennent) : les rangs Discord s'appliquent à la seconde.
//   - le niveau d'une session est celui du COMPTE, lu en base à chaque requête (serveur/discord.mjs#session, `compteDe`), jamais celui du cookie ;
//   - la version des sessions du compte (migration 0143) : un cookie d'une autre version est refusé ;
//   - la durée maximale absolue (`duree_max_session_s` du réglage), mesurée depuis l'ouverture de la session (`o`) ;
//   - la passerelle Discord (serveur/passerelle-discord.mjs) : événements, resynchronisation, pannes — sans réseau (faux socket, minuteries injectées).
//   node --test test/serveur-rangs-a-la-seconde.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { COOKIE_SESSION, DUREE_MAX_PAR_DEFAUT_S, DUREE_SESSION_S, creerConnexion, creerJetonDeSession, lireJetonDeSession, reglageApres, validerReglage } from '../serveur/discord.mjs';
import {
  ATTENTE_REFUS_S, INTENTIONS, OP, DELAI_LISTE_S, RESYNCHRONISATION_S, causeDeFermeture, creerPasserelle,
} from '../serveur/passerelle-discord.mjs';
import {
  comptesDuServeur, lireLeCompteDeSession, retirerDuServeur, reglerLeNiveauParDiscordId, revoquerLesSessions,
} from '../serveur/utilisateurs.mjs';
import { creerAcces } from '../serveur/acces.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { ROLE_CREATEUR, ROLE_JOUEUR, ROLE_MJ, SERVEUR_D_ESSAI, poserLAcces, reglageDiscordDEssai } from './aide-acces-d-essai.mjs';
import { JETON_DU_BOT_D_ESSAI } from './aide-discord-simule.mjs';

const T0 = 1_796_000_000; // secondes
const ROLES = { [ROLE_JOUEUR]: 'joueur', [ROLE_MJ]: 'mj', [ROLE_CREATEUR]: 'createur' };

// ------------------------------------------------------------------------------------------------------------------------------------------------
// Le niveau lu en base, la version des sessions, la durée maximale absolue
// ------------------------------------------------------------------------------------------------------------------------------------------------

/** Une connexion d'essai dont les comptes sont ceux de `comptes` ({ u -> { niveau, version_session } } ; `null` : introuvable ; `panne` : base indisponible). */
function monde({ comptes = {}, plafond = null, panne = false } = {}) {
  const horloge = { t: T0 * 1000 };
  const a = poserLAcces({ prefixe: 'rangs', edition: true, horloge: () => horloge.t });
  if (plafond !== null) writeFileSync(a.fichierDiscord, JSON.stringify({ ...a.reglage, duree_max_session_s: plafond }));
  const connexion = creerConnexion({
    fichier: a.fichierDiscord, edition: true, horloge: () => horloge.t, journal: () => {},
    compteDe: (u) => {
      if (panne) throw new Error('base indisponible');
      return comptes[u];
    },
  });
  const secret = a.reglage.secret_de_session;
  const entetes = (charge) => ({ cookie: `${COOKIE_SESSION}=${creerJetonDeSession(secret, { exp: T0 + DUREE_SESSION_S, ...charge })}` });
  return { a, connexion, comptes, horloge, entetes, secret };
}

test('R357 : le niveau d’une session est celui du compte lu en base à chaque requête — un rang retiré ou donné vaut aussitôt, le cookie n’y change rien', () => {
  const m = monde({ comptes: { 'u-1': { niveau: 'createur', version_session: 0 } } });
  const e = m.entetes({ u: 'u-1', n: 'createur' });
  assert.equal(m.connexion.session(e).n, 'createur');
  m.comptes['u-1'] = { niveau: 'joueur', version_session: 0 }; // le rôle Créateur est retiré sur Discord : la passerelle l'écrit
  assert.equal(m.connexion.session(e).n, 'joueur', 'rang retiré : le même cookie vaut Joueur à la requête suivante');
  m.comptes['u-1'] = { niveau: 'observateur', version_session: 0 };
  assert.equal(m.connexion.session(e).n, 'observateur');
  // un rang donné : un cookie ouvert Joueur vaut MJ dès que le compte l'est (jamais un niveau écrit au cookie)
  const joueur = m.entetes({ u: 'u-1', n: 'joueur' });
  m.comptes['u-1'] = { niveau: 'mj', version_session: 0 };
  assert.equal(m.connexion.session(joueur).n, 'mj');
  // la porte du site de dev lit la même session
  const porte = creerAcces({ fichier: m.a.fichierDesCles, session: (e) => m.connexion.session(e), journal: () => {} });
  assert.equal(porte.droit({ cookie: joueur.cookie }).droit, 'lecture', 'MJ : la lecture');
  m.comptes['u-1'] = { niveau: 'createur', version_session: 0 };
  assert.equal(porte.droit({ cookie: joueur.cookie }).droit, 'ecriture', 'Créateur : l’écriture, aussitôt');
  m.comptes['u-1'] = { niveau: 'joueur', version_session: 0 };
  assert.equal(porte.droit({ cookie: joueur.cookie }).droit, 'aucun', 'un cookie « createur » d’avant ne rouvre rien');
});

test('R357 : un compte effacé rend la session Observateur sans compte ; une base indisponible garde le cookie tel quel (jamais un niveau plus haut)', () => {
  const m = monde({ comptes: { 'u-1': null } });
  const s = m.connexion.session(m.entetes({ u: 'u-1', n: 'createur' }));
  assert.deepEqual([s.u, s.n], [null, 'observateur']);
  const pannee = monde({ panne: true });
  assert.equal(pannee.connexion.session(pannee.entetes({ u: 'u-1', n: 'mj' })).n, 'mj', 'lecture impossible : le cookie, ni plus ni moins');
  const sans = creerConnexion({ fichier: pannee.a.fichierDiscord, edition: true, horloge: () => T0 * 1000, journal: () => {} });
  assert.equal(sans.session(pannee.entetes({ u: 'u-1', n: 'joueur' })).n, 'joueur', 'sans lecteur de compte (tests, base pas ouverte) : le cookie');
});

test('R357 : la version des sessions du compte — un cookie d’une autre version est refusé ; sans version, il vaut 0 ; une connexion porte la version du compte', () => {
  const m = monde({ comptes: { 'u-1': { niveau: 'mj', version_session: 0 } } });
  assert.ok(m.connexion.session(m.entetes({ u: 'u-1', n: 'mj' })), 'un ancien cookie, sans `sv`, vaut la version 0');
  assert.ok(m.connexion.session(m.entetes({ u: 'u-1', n: 'mj', sv: 0 })));
  m.comptes['u-1'] = { niveau: 'mj', version_session: 1 }; // la personne est retirée seule : la version monte
  assert.equal(m.connexion.session(m.entetes({ u: 'u-1', n: 'mj', sv: 0 })), null, 'version périmée : session refusée');
  assert.equal(m.connexion.session(m.entetes({ u: 'u-1', n: 'mj' })), null, 'un cookie sans version vaut 0 : refusé aussi');
  assert.ok(m.connexion.session(m.entetes({ u: 'u-1', n: 'mj', sv: 1 })), 'la nouvelle version passe');
  assert.equal(m.connexion.session(m.entetes({ u: 'u-1', n: 'mj', sv: 2 })), null, 'une version du futur ne passe pas non plus');
  // les autres comptes ne sont pas touchés
  m.comptes['u-2'] = { niveau: 'joueur', version_session: 0 };
  assert.ok(m.connexion.session(m.entetes({ u: 'u-2', n: 'joueur' })));
});

test('R357 : le jeton porte `sv` et `o` (entiers positifs) ; `o` n’est écrit que s’il diffère de « exp - 72 h » ; une valeur invalide est ignorée', () => {
  const secret = 'a'.repeat(64);
  const exp = T0 + DUREE_SESSION_S;
  const lu = (charge) => lireJetonDeSession(secret, creerJetonDeSession(secret, { u: 'u-1', n: 'mj', exp, ...charge }), T0);
  assert.deepEqual(lu({ sv: 3, o: T0 - 500 }), { u: 'u-1', n: 'mj', exp, sv: 3, o: T0 - 500 });
  assert.deepEqual(lu({ o: exp - DUREE_SESSION_S }), { u: 'u-1', n: 'mj', exp }, 'une session ouverte à l’instant : `o` se déduit de `exp`');
  assert.deepEqual(lu({ sv: -1, o: 'hier' }), { u: 'u-1', n: 'mj', exp });
});

test('R357 : la durée maximale absolue — depuis l’ouverture de la session, la prolongation de 72 h (R344) n’y change rien ; sans réglage, 30 jours ; le réglage est borné', () => {
  const plafond = 5 * 86400;
  const m = monde({ plafond, comptes: { 'u-1': { niveau: 'mj', version_session: 0 } } });
  const ouverte = T0 - 4 * 86400; // ouverte il y a 4 jours, prolongée à chaque action (exp dans 72 h)
  assert.ok(m.connexion.session(m.entetes({ u: 'u-1', n: 'mj', o: ouverte })), 'sous le plafond');
  m.horloge.t += 2 * 86400 * 1000; // 6 jours après l'ouverture, bien que la session ait été prolongée
  assert.equal(m.connexion.session(m.entetes({ u: 'u-1', n: 'mj', o: ouverte, exp: T0 + 2 * 86400 + DUREE_SESSION_S })), null, 'au-delà du plafond : refusée, même prolongée');
  // une prolongation garde l'origine : elle ne remet pas le compteur à zéro
  const p = monde({ plafond, comptes: { 'u-1': { niveau: 'mj', version_session: 0 } } });
  p.horloge.t += 3600 * 1000;
  const prolongee = p.connexion.reverifier(p.entetes({ u: 'u-1', n: 'mj', o: ouverte, exp: T0 + 7200 }), { prolonger: true });
  assert.equal(prolongee.session.o, ouverte, 'l’origine est celle de la connexion, non de la dernière action');
  assert.ok(prolongee.session.exp > T0 + 3600);
  // sans réglage : 30 jours (réponse du propriétaire, 2026-12-09)
  assert.equal(DUREE_MAX_PAR_DEFAUT_S, 30 * 86400);
  const libre = monde({ comptes: { 'u-1': { niveau: 'mj', version_session: 0 } } });
  assert.ok(libre.connexion.session(libre.entetes({ u: 'u-1', n: 'mj', o: T0 - DUREE_MAX_PAR_DEFAUT_S + 3600 })), 'sous les 30 jours');
  assert.equal(libre.connexion.session(libre.entetes({ u: 'u-1', n: 'mj', o: T0 - DUREE_MAX_PAR_DEFAUT_S - 3600 })), null, 'au-delà des 30 jours : refusée');
  // un réglage posé l'emporte sur les 30 jours
  const long = monde({ plafond: 60 * 86400, comptes: { 'u-1': { niveau: 'mj', version_session: 0 } } });
  assert.ok(long.connexion.session(long.entetes({ u: 'u-1', n: 'mj', o: T0 - 40 * 86400 })), 'réglage de 60 jours');
  // le réglage
  const base = reglageDiscordDEssai();
  assert.equal(validerReglage({ ...base, duree_max_session_s: 7 * 86400 }).duree_max_session_s, 7 * 86400);
  assert.equal('duree_max_session_s' in validerReglage(base), false);
  for (const mauvais of [0, 3600, -1, 1.5, '7', 400 * 86400, null]) assert.throws(() => validerReglage({ ...base, duree_max_session_s: mauvais }), /durée maximale/, JSON.stringify(mauvais));
  // une commande de l'hôte garde le plafond posé
  assert.equal(reglageApres({ ancien: { ...base, duree_max_session_s: 86400 * 3 }, nouvelleSession: true }).duree_max_session_s, 86400 * 3);
});

test('R357 : une connexion par Discord ouvre une session à la version du compte, à l’instant d’ouverture', async () => {
  const m = monde({ comptes: { 'u-1': { niveau: 'mj', version_session: 4 } } });
  // l'émission d'une session d'un compte : `marquer` lit la version en base (ici par la prolongation d'un cookie d'avant la colonne)
  const prolongee = m.connexion.reverifier(m.entetes({ u: 'u-1', n: 'mj', sv: 4, exp: T0 + 600 }), { prolonger: true });
  assert.equal(prolongee.session.sv, 4);
  assert.equal(lireJetonDeSession(m.secret, prolongee.jeton, T0).sv, 4);
});

// ------------------------------------------------------------------------------------------------------------------------------------------------
// La base : comptes, version, départ
// ------------------------------------------------------------------------------------------------------------------------------------------------

function base() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8'));
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

test('migration 0143 : utilisateur.version_session (entier, 0 au départ, jamais négatif), structure seule', () => {
  const sql = readFileSync(new URL('../../data/migrations/0143-utilisateur-version-session.sql', import.meta.url), 'utf8');
  assert.match(sql, /ALTER TABLE utilisateur ADD COLUMN version_session INTEGER NOT NULL DEFAULT 0/);
  const db = base();
  const colonne = db.prepare("SELECT type, \"notnull\" AS n, dflt_value AS d FROM pragma_table_info('utilisateur') WHERE name = 'version_session'").get();
  assert.deepEqual({ ...colonne }, { type: 'INTEGER', n: 1, d: '0' });
  poserUnCompte(db, 'u-1', 'Un');
  assert.equal(lireLeCompteDeSession(db, 'u-1').version_session, 0);
  assert.throws(() => db.prepare("UPDATE utilisateur SET version_session = -1 WHERE id = 'u-1'").run());
  // la migration, sur une table d'avant : la colonne arrive, les lignes gardent 0
  const avant = new DatabaseSync(':memory:');
  avant.exec("CREATE TABLE utilisateur (id TEXT PRIMARY KEY, niveau TEXT) STRICT; INSERT INTO utilisateur VALUES ('u-1', 'mj')");
  avant.exec(sql);
  assert.equal(avant.prepare("SELECT version_session AS v FROM utilisateur WHERE id = 'u-1'").get().v, 0);
});

test('R357 : lireLeCompteDeSession, reglerLeNiveauParDiscordId (jamais de création), revoquerLesSessions', () => {
  const db = base();
  const c = poserUnCompte(db, 'u-1', 'Un', undefined, { niveau: 'joueur' });
  assert.deepEqual(lireLeCompteDeSession(db, 'u-1'), { niveau: 'joueur', version_session: 0 });
  assert.equal(lireLeCompteDeSession(db, 'inconnu'), null);
  assert.deepEqual(reglerLeNiveauParDiscordId(db, c.discord_id, 'createur'), { id: 'u-1', avant: 'joueur' });
  assert.equal(lireLeCompteDeSession(db, 'u-1').niveau, 'createur');
  assert.deepEqual(reglerLeNiveauParDiscordId(db, '123456789012345678', 'createur'), { id: null, avant: null }, 'aucun compte créé');
  assert.equal(db.prepare('SELECT count(*) AS n FROM utilisateur').get().n, 1);
  assert.equal(revoquerLesSessions(db, 'u-1'), true);
  assert.equal(lireLeCompteDeSession(db, 'u-1').version_session, 1);
  assert.equal(revoquerLesSessions(db, 'inconnu'), false);
  assert.deepEqual(comptesDuServeur(db).map((l) => [l.id, l.discord_id, l.niveau]), [['u-1', c.discord_id, 'createur']]);
});

test('R357, R312, R313, R416 : un départ du serveur efface le compte, même auteur d’un lot (il garde son nom) ; une référence sans cascade qui le retient le laisse Observateur, sessions révoquées', () => {
  const db = base();
  const libre = poserUnCompte(db, 'u-libre', 'Libre', undefined, { niveau: 'mj' });
  const tenu = poserUnCompte(db, 'u-tenu', 'Tenu', undefined, { niveau: 'createur' });
  const auteur = poserUnCompte(db, 'u-auteur', 'Auteur', undefined, { niveau: 'createur' });
  const t = '2026-01-01T00:00:00Z';
  // ni une fiche (R313 (2) : elle se détache) ni un lot de modifications (R416 : il garde le nom de son auteur) ne retiennent le compte ; une table d'essai le retient,
  // pour la branche « retenu » (la structure se lit dans la base : aucune référence réelle ne retient plus un compte)
  db.exec('CREATE TABLE retient_un_compte (utilisateur_id TEXT REFERENCES utilisateur(id))');
  db.prepare("INSERT INTO retient_un_compte (utilisateur_id) VALUES ('u-tenu')").run();
  db.prepare("INSERT INTO modification_lot (id, fait_le, auteur_id, resume) VALUES ('lot-auteur', ?, 'u-auteur', 'Essai')").run(t);
  assert.deepEqual(retirerDuServeur(db, libre.discord_id), { id: 'u-libre', efface: true, bloque: [], fiches_detachees: 0 });
  assert.equal(lireLeCompteDeSession(db, 'u-libre'), null);
  assert.deepEqual(retirerDuServeur(db, auteur.discord_id), { id: 'u-auteur', efface: true, bloque: [], fiches_detachees: 0 }, 'R416 : l’auteur d’un lot s’efface');
  assert.deepEqual({ ...db.prepare("SELECT auteur_id, auteur_nom FROM modification_lot WHERE id = 'lot-auteur'").get() }, { auteur_id: null, auteur_nom: 'Auteur' });
  const r = retirerDuServeur(db, tenu.discord_id);
  assert.equal(r.efface, false);
  assert.deepEqual(r.bloque, ['retient_un_compte.utilisateur_id (1)']);
  assert.deepEqual(lireLeCompteDeSession(db, 'u-tenu'), { niveau: 'observateur', version_session: 1 }, 'gardé, sans aucun droit, ses cookies refusés');
  assert.deepEqual(retirerDuServeur(db, '999999999999999999'), { id: null, efface: false, bloque: [], fiches_detachees: 0 });
});

// ------------------------------------------------------------------------------------------------------------------------------------------------
// La passerelle : sans réseau
// ------------------------------------------------------------------------------------------------------------------------------------------------

const DISCORD_ID = '800000000000000001';
const AUTRE_ID = '800000000000000002';

/** Une passerelle d'essai : faux socket, minuteries à la main, comptes en mémoire. */
function passerelleDEssai({ jeton = JETON_DU_BOT_D_ESSAI, comptes = null, prete = true, panneEcriture = false } = {}) {
  const etat = {
    reglage: { jeton_du_bot: jeton, serveur: SERVEUR_D_ESSAI, roles: ROLES },
    comptes: comptes ?? new Map([[DISCORD_ID, { id: 'u-1', niveau: 'joueur' }], [AUTRE_ID, { id: 'u-2', niveau: 'mj' }]]),
    retires: [], profils: [], t: T0 * 1000,
  };
  const journal = [];
  const sockets = [];
  const minuteries = [];
  const creerSocket = (adresse) => {
    const s = { adresse, envoyes: [], fermes: [], send(x) { this.envoyes.push(JSON.parse(x)); }, close(code, texte) { this.fermes.push([code, texte]); } };
    sockets.push(s);
    return s;
  };
  const planifier = (f, ms) => {
    const t = { f, ms, annulee: false };
    minuteries.push(t);
    return t;
  };
  const annuler = (t) => { if (t) t.annulee = true; };
  const p = creerPasserelle({
    reglage: () => etat.reglage,
    journal: (m) => journal.push(m),
    creerSocket, planifier, annuler, horloge: () => etat.t, aleatoire: () => 0.5,
    rappels: {
      pret: () => prete,
      comptes: () => [...etat.comptes].map(([discord_id, c]) => ({ id: c.id, discord_id, niveau: c.niveau, cree_le: c.cree_le })),
      regler: (discordId, niveau, profil) => {
        if (panneEcriture) throw new Error('base refusée');
        const c = etat.comptes.get(discordId);
        if (!c) return { id: null, avant: null };
        const avant = c.niveau;
        c.niveau = niveau;
        etat.profils.push([discordId, profil]);
        return { id: c.id, avant };
      },
      retirer: (discordId) => {
        const c = etat.comptes.get(discordId);
        etat.retires.push(discordId);
        etat.comptes.delete(discordId);
        return { id: c?.id ?? null, efface: true, bloque: [] };
      },
    },
  });
  const socket = () => sockets.at(-1);
  const recevoir = (msg) => socket().onmessage({ data: JSON.stringify(msg) });
  const dispatch = (t, d, s = 1) => recevoir({ op: OP.DISPATCH, t, s, d });
  /** Une connexion ouverte jusqu'à READY. */
  const ouvrir = () => {
    p.demarrer();
    recevoir({ op: OP.HELLO, d: { heartbeat_interval: 41250 } });
    dispatch('READY', { session_id: 'x' });
  };
  const membre = (id, roles, plus = {}) => ({ user: { id, username: 'nom', global_name: 'Nom', avatar: null, banner: null, bot: false }, roles, nick: null, joined_at: '2024-03-05T10:20:30.123000+00:00', pending: false, communication_disabled_until: null, ...plus });
  return { p, etat, journal, sockets, minuteries, socket, recevoir, dispatch, ouvrir, membre };
}

test('R357 : la connexion à la passerelle — Hello, Identify avec les intentions GUILDS et GUILD_MEMBERS, battement ; le jeton n’est jamais au journal', () => {
  const g = passerelleDEssai();
  g.p.demarrer();
  assert.match(g.socket().adresse, /^wss:\/\/gateway\.discord\.gg\/\?v=10&encoding=json$/);
  g.recevoir({ op: OP.HELLO, d: { heartbeat_interval: 41250 } });
  const identify = g.socket().envoyes.find((x) => x.op === OP.IDENTIFY);
  assert.equal(identify.d.token, JETON_DU_BOT_D_ESSAI);
  assert.equal(identify.d.intents, INTENTIONS);
  assert.equal(INTENTIONS & 2, 2, 'GUILD_MEMBERS (privilégiée)');
  assert.equal(g.minuteries.at(-1).ms, Math.floor(41250 * 0.5), 'premier battement après une fraction aléatoire de l’intervalle');
  g.dispatch('READY', {});
  assert.equal(g.p.etat().etat, 'connectee');
  assert.ok(g.journal.every((l) => !l.includes(JETON_DU_BOT_D_ESSAI)));
  assert.ok(!JSON.stringify(g.p.etat()).includes(JETON_DU_BOT_D_ESSAI));
  g.p.arreter();
});

test('R357 : un battement sans réponse ferme la connexion morte ; elle se rouvre après une attente qui double', () => {
  const g = passerelleDEssai();
  g.ouvrir();
  const battre = () => g.minuteries.filter((t) => !t.annulee).at(-1).f();
  battre(); // premier battement envoyé
  assert.equal(g.socket().envoyes.at(-1).op, OP.HEARTBEAT);
  const premier = g.socket();
  battre(); // aucun ACK : connexion morte
  assert.deepEqual(premier.fermes.at(-1)[0], 4000);
  assert.equal(g.p.etat().etat, 'attente');
  const attente = g.minuteries.filter((t) => !t.annulee).at(-1);
  assert.equal(attente.ms, 5000, 'première attente : 5 s');
  attente.f();
  assert.equal(g.sockets.length, 2, 'reconnectée');
  g.p.arreter();
});

test('R357 : GUILD_MEMBER_UPDATE — un rang donné ou retiré s’écrit aussitôt (le plus haut des rôles) ; ni compte créé, ni autre serveur, ni bot', () => {
  const g = passerelleDEssai();
  g.ouvrir();
  const maj = (id, roles, plus = {}, guild = SERVEUR_D_ESSAI) => g.dispatch('GUILD_MEMBER_UPDATE', { guild_id: guild, ...g.membre(id, roles, plus) });
  maj(DISCORD_ID, [ROLE_JOUEUR, ROLE_CREATEUR]);
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'createur', 'rang donné');
  assert.deepEqual(g.etat.profils.at(-1)[1].nom_affichage, 'Nom', 'le profil suit aussi');
  maj(DISCORD_ID, [ROLE_JOUEUR]);
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'joueur', 'rang retiré : redescendu à la seconde');
  maj(DISCORD_ID, []);
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'observateur', 'plus aucun rôle : Observateur');
  maj(DISCORD_ID, ['1'], {});
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'observateur', 'un rôle sans correspondance ne donne rien');
  maj(DISCORD_ID, [ROLE_MJ], { communication_disabled_until: new Date(g.etat.t + 3600_000).toISOString() });
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'observateur', 'exclusion temporaire : Observateur');
  maj(DISCORD_ID, [ROLE_MJ], { pending: true });
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'observateur', 'adhésion en attente : Observateur');
  maj(DISCORD_ID, [ROLE_CREATEUR], {}, '111111111111111111');
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'observateur', 'un autre serveur est ignoré');
  maj('800000000000000099', [ROLE_CREATEUR]);
  assert.equal(g.etat.comptes.size, 2, 'aucun compte créé pour un inconnu');
  g.dispatch('GUILD_MEMBER_UPDATE', { guild_id: SERVEUR_D_ESSAI, ...g.membre(DISCORD_ID, [ROLE_CREATEUR]), user: { id: DISCORD_ID, bot: true } });
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'observateur', 'un compte bot n’écrit rien');
  g.dispatch('GUILD_MEMBER_ADD', { guild_id: SERVEUR_D_ESSAI, ...g.membre(DISCORD_ID, [ROLE_MJ]) });
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'mj', 'revenu sur le serveur : son niveau suit ses rôles');
  g.p.arreter();
});

test('R357 : GUILD_MEMBER_REMOVE retire le compte ; un autre serveur ou un message sans utilisateur n’efface rien', () => {
  const g = passerelleDEssai();
  g.ouvrir();
  g.dispatch('GUILD_MEMBER_REMOVE', { guild_id: '111111111111111111', user: { id: DISCORD_ID } });
  g.dispatch('GUILD_MEMBER_REMOVE', { guild_id: SERVEUR_D_ESSAI });
  assert.deepEqual(g.etat.retires, []);
  g.dispatch('GUILD_MEMBER_REMOVE', { guild_id: SERVEUR_D_ESSAI, user: { id: DISCORD_ID } });
  assert.deepEqual(g.etat.retires, [DISCORD_ID]);
  assert.ok(g.journal.some((l) => /départ du serveur, compte u-1 effacé/.test(l)));
  g.p.arreter();
});

test('R357 : la resynchronisation — la liste des membres est demandée à l’arrivée du serveur, appliquée morceau par morceau ; les absents ne partent qu’avec la liste COMPLÈTE', () => {
  const g = passerelleDEssai();
  g.ouvrir();
  g.dispatch('GUILD_CREATE', { id: '111111111111111111' });
  assert.equal(g.socket().envoyes.filter((x) => x.op === OP.REQUEST_GUILD_MEMBERS).length, 0, 'un autre serveur : rien demandé');
  g.dispatch('GUILD_CREATE', { id: SERVEUR_D_ESSAI });
  const demande = g.socket().envoyes.find((x) => x.op === OP.REQUEST_GUILD_MEMBERS);
  assert.deepEqual([demande.d.guild_id, demande.d.query, demande.d.limit], [SERVEUR_D_ESSAI, '', 0]);
  const morceau = (index, total, membres, nonce = demande.d.nonce) => g.dispatch('GUILD_MEMBERS_CHUNK', { guild_id: SERVEUR_D_ESSAI, members: membres, chunk_index: index, chunk_count: total, nonce });
  morceau(0, 2, [g.membre(DISCORD_ID, [ROLE_CREATEUR])], 'autre-nonce');
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'joueur', 'un nonce inconnu est ignoré');
  morceau(0, 2, [g.membre(DISCORD_ID, [ROLE_CREATEUR])]);
  assert.equal(g.etat.comptes.get(DISCORD_ID).niveau, 'createur', 'rattrapé : le rang donné pendant une coupure');
  assert.deepEqual(g.etat.retires, [], 'liste incomplète : aucun départ conclu');
  morceau(1, 2, []);
  assert.deepEqual(g.etat.retires, [AUTRE_ID], 'liste complète : l’absent est retiré');
  assert.ok(g.p.etat().derniere_synchro);
  g.p.arreter();
});

test('R357 : une liste de membres vide n’efface aucun compte ; un rôle supprimé relit la liste ; chaque heure la liste est redemandée', () => {
  const g = passerelleDEssai();
  g.ouvrir();
  g.dispatch('GUILD_CREATE', { id: SERVEUR_D_ESSAI });
  const nonce = g.socket().envoyes.find((x) => x.op === OP.REQUEST_GUILD_MEMBERS).d.nonce;
  g.dispatch('GUILD_MEMBERS_CHUNK', { guild_id: SERVEUR_D_ESSAI, members: [], chunk_index: 0, chunk_count: 1, nonce });
  assert.deepEqual(g.etat.retires, [], 'liste vide : sans doute une erreur, rien n’est effacé');
  const demandes = () => g.socket().envoyes.filter((x) => x.op === OP.REQUEST_GUILD_MEMBERS).length;
  assert.equal(demandes(), 1);
  g.dispatch('GUILD_ROLE_DELETE', { guild_id: SERVEUR_D_ESSAI, role_id: ROLE_MJ });
  assert.equal(demandes(), 2, 'rôle supprimé : relecture');
  const nonce2 = g.socket().envoyes.filter((x) => x.op === OP.REQUEST_GUILD_MEMBERS).at(-1).d.nonce;
  g.dispatch('GUILD_MEMBERS_CHUNK', { guild_id: SERVEUR_D_ESSAI, members: [g.membre(DISCORD_ID, [ROLE_JOUEUR])], chunk_index: 0, chunk_count: 1, nonce: nonce2 });
  g.p.veiller();
  assert.equal(demandes(), 2, 'la liste est récente');
  g.etat.t += (RESYNCHRONISATION_S + 1) * 1000;
  g.p.veiller();
  assert.equal(demandes(), 3, 'plus d’une heure : redemandée');
  g.p.arreter();
});

test('R357 : une liste dont un morceau ne revient pas est abandonnée après le délai, et la veille en redemande une', () => {
  const g = passerelleDEssai();
  g.ouvrir();
  g.dispatch('GUILD_CREATE', { id: SERVEUR_D_ESSAI });
  const demandes = () => g.socket().envoyes.filter((x) => x.op === OP.REQUEST_GUILD_MEMBERS).length;
  const nonce = g.socket().envoyes.find((x) => x.op === OP.REQUEST_GUILD_MEMBERS).d.nonce;
  g.dispatch('GUILD_MEMBERS_CHUNK', { guild_id: SERVEUR_D_ESSAI, members: [g.membre(DISCORD_ID, [ROLE_JOUEUR])], chunk_index: 0, chunk_count: 2, nonce });
  g.p.veiller();
  assert.equal(demandes(), 1, 'dans son délai, la liste en cours n’est pas redemandée');
  g.etat.t += (DELAI_LISTE_S + 1) * 1000;
  g.p.veiller();
  assert.equal(demandes(), 2, 'passé le délai, la liste est abandonnée et redemandée');
  assert.deepEqual(g.etat.retires, [], 'une liste abandonnée ne retire aucun compte');
  g.p.arreter();
});

test('R357 : un compte né depuis la demande de la liste des membres n’est jamais conclu absent', () => {
  const g = passerelleDEssai();
  g.ouvrir();
  g.dispatch('GUILD_CREATE', { id: SERVEUR_D_ESSAI });
  const nonce = g.socket().envoyes.find((x) => x.op === OP.REQUEST_GUILD_MEMBERS).d.nonce;
  g.etat.t += 2000;
  const apres = new Date(g.etat.t).toISOString().replace(/\.\d{3}Z$/, 'Z');
  g.etat.comptes.set('333333333333333333', { id: 'u-3', niveau: 'joueur', cree_le: apres });
  g.etat.comptes.get(AUTRE_ID).cree_le = '2020-01-01T00:00:00Z';
  g.dispatch('GUILD_MEMBERS_CHUNK', { guild_id: SERVEUR_D_ESSAI, members: [g.membre(DISCORD_ID, [ROLE_JOUEUR])], chunk_index: 0, chunk_count: 1, nonce });
  assert.deepEqual(g.etat.retires, [AUTRE_ID], 'seul le compte plus ancien que la demande et absent est retiré');
  assert.ok(g.etat.comptes.has('333333333333333333'));
  g.p.arreter();
});

test('R357 : une panne ne change aucun niveau — coupure, refus du jeton, intention non activée : rien n’est écrit, la reconnexion se fait après attente, puis resynchronise', () => {
  const g = passerelleDEssai();
  g.ouvrir();
  const avant = JSON.stringify([...g.etat.comptes]);
  g.socket().onclose({ code: 1006 });
  assert.equal(JSON.stringify([...g.etat.comptes]), avant, 'aucun niveau ne change, ni plus haut ni plus bas');
  assert.equal(g.p.etat().etat, 'attente');
  assert.ok(g.journal.some((l) => /aucun n'est relevé/.test(l)));
  g.minuteries.filter((t) => !t.annulee).at(-1).f();
  assert.equal(g.sockets.length, 2);
  g.recevoir({ op: OP.HELLO, d: { heartbeat_interval: 41250 } });
  g.dispatch('READY', {});
  g.dispatch('GUILD_CREATE', { id: SERVEUR_D_ESSAI });
  assert.equal(g.socket().envoyes.filter((x) => x.op === OP.REQUEST_GUILD_MEMBERS).length, 1, 'reconnectée : la liste des membres est relue');
  // intention privilégiée non activée dans le portail (4014) : une attente longue, un message clair
  g.socket().onclose({ code: 4014 });
  assert.equal(g.p.etat().etat, 'refusee');
  assert.match(g.p.etat().raison, /Server Members Intent/);
  assert.equal(g.minuteries.filter((t) => !t.annulee).at(-1).ms, ATTENTE_REFUS_S * 1000);
  assert.equal(causeDeFermeture(4004).refus, true);
  assert.equal(causeDeFermeture(1006).refus, false);
  g.p.arreter();
});

test('R357 : une écriture refusée ou une base pas prête n’arrête pas la passerelle et n’écrit rien', () => {
  const pannee = passerelleDEssai({ panneEcriture: true });
  pannee.ouvrir();
  pannee.dispatch('GUILD_MEMBER_UPDATE', { guild_id: SERVEUR_D_ESSAI, ...pannee.membre(DISCORD_ID, [ROLE_CREATEUR]) });
  assert.equal(pannee.etat.comptes.get(DISCORD_ID).niveau, 'joueur');
  assert.ok(pannee.journal.some((l) => /niveau non écrit \(base refusée\)/.test(l)));
  const gelee = passerelleDEssai({ prete: false });
  gelee.ouvrir();
  gelee.dispatch('GUILD_MEMBER_UPDATE', { guild_id: SERVEUR_D_ESSAI, ...gelee.membre(DISCORD_ID, [ROLE_CREATEUR]) });
  gelee.dispatch('GUILD_MEMBER_REMOVE', { guild_id: SERVEUR_D_ESSAI, user: { id: DISCORD_ID } });
  assert.equal(gelee.etat.comptes.get(DISCORD_ID).niveau, 'joueur', 'base absente ou gelée : rien n’est écrit');
  assert.deepEqual(gelee.etat.retires, []);
  pannee.p.arreter();
  gelee.p.arreter();
});

test('R357 : sans jeton de bot, un signal clair au journal (répété toutes les 6 h, pas à chaque veille) ; le jeton posé ensuite ou changé reconnecte', () => {
  const g = passerelleDEssai({ jeton: null });
  g.p.demarrer();
  assert.equal(g.sockets.length, 0, 'pas de jeton : aucune connexion');
  assert.equal(g.p.etat().etat, 'sans_bot');
  assert.equal(g.journal.filter((l) => /ATTENTION passerelle Discord : AUCUN jeton de bot/.test(l)).length, 1);
  g.p.veiller();
  assert.equal(g.journal.filter((l) => /AUCUN jeton de bot/.test(l)).length, 1, 'une ligne, pas une par veille');
  g.etat.t += 6 * 3600_000 + 1000;
  g.p.veiller();
  assert.equal(g.journal.filter((l) => /AUCUN jeton de bot/.test(l)).length, 2, 'rappelé toutes les 6 heures');
  // le jeton est posé (la commande de l'hôte) : la veille se connecte sans redémarrage
  g.etat.reglage = { ...g.etat.reglage, jeton_du_bot: JETON_DU_BOT_D_ESSAI };
  g.p.veiller();
  assert.equal(g.sockets.length, 1);
  g.recevoir({ op: OP.HELLO, d: { heartbeat_interval: 41250 } });
  g.dispatch('READY', {});
  // un autre jeton : l'ancienne connexion est fermée, la nouvelle s'ouvre
  g.etat.reglage = { ...g.etat.reglage, jeton_du_bot: 'autre-jeton-du-bot-0123456789' };
  const ancien = g.socket();
  g.p.veiller();
  assert.equal(ancien.fermes.length, 1);
  assert.equal(g.sockets.length, 2);
  // le jeton retiré : la connexion se ferme, le signal revient
  g.etat.reglage = { ...g.etat.reglage, jeton_du_bot: undefined };
  g.p.veiller();
  assert.equal(g.socket().fermes.length, 1);
  assert.equal(g.p.etat().etat, 'sans_bot');
  g.p.arreter();
});
