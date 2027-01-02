// La passerelle Discord (décision R357 ; docs/serveur.md, « Connexion par Discord ») : le bot de l'application reste connecté au « gateway » de Discord, reçoit les
// changements de rôle, les arrivées et les départs des membres du serveur du jeu, et écrit aussitôt le niveau du compte (`utilisateur.niveau`). La porte et les routes
// lisent le niveau du compte en base à chaque requête (serveur/discord.mjs#session) : un rang donné ou retiré sur Discord vaut à la seconde.
//
// Le client est celui de Node (WebSocket natif, Node 22) : aucune dépendance. Intentions demandées : GUILDS et GUILD_MEMBERS (celle-ci est « privilégiée » : à activer
// dans le portail développeur Discord, « Server Members Intent »). Sans elle, Discord ferme avec le code 4014 : le journal le dit, et la revérification par l'API REST
// (R314, toutes les 5 minutes par personne) reste le filet.
//
// Garde-fous :
//   - jamais un niveau plus haut sans preuve : un niveau ne s'écrit que d'un membre reçu de Discord (événement ou liste complète) ; une panne, une coupure, un code
//     refusé n'écrivent rien ; un compte n'est jamais CRÉÉ ici (il naît à la connexion) ;
//   - une liste de membres incomplète ou vide n'efface aucun compte ;
//   - à chaque (re)connexion, puis chaque heure, la liste complète des membres est redemandée (resynchronisation : ce qui a changé pendant une coupure, une
//     mise en sourdine qui a pris fin) ;
//   - le jeton du bot n'est jamais journalisé ;
//   - les commandes du robot (serveur/commandes-discord.mjs, R526) passent après les rangs : ni leur erreur, ni leur lenteur, ni leur promesse rejetée
//     n'arrêtent la passerelle.
import { adresseDAvatar, adresseDeBanniere, instantDeDiscord, niveauDuMembre, nomAffiche } from './discord.mjs';

export const ADRESSE_DE_LA_PASSERELLE = 'wss://gateway.discord.gg/?v=10&encoding=json';
/** GUILDS (1 << 0) et GUILD_MEMBERS (1 << 1, privilégiée). */
export const INTENTIONS = 1 | 2;
export const OP = Object.freeze({ DISPATCH: 0, HEARTBEAT: 1, IDENTIFY: 2, REQUEST_GUILD_MEMBERS: 8, INVALID_SESSION: 9, HELLO: 10, RECONNECT: 7, ACK: 11 });
/** Les attentes avant de se reconnecter (secondes) : doublée à chaque échec, de 5 s à 5 min ; plus longue quand Discord refuse le jeton ou l'intention. */
export const ATTENTE_MIN_S = 5;
export const ATTENTE_MAX_S = 300;
export const ATTENTE_REFUS_S = 900;
/** La liste complète des membres est redemandée au plus toutes les heures. */
export const RESYNCHRONISATION_S = 3600;
/** Une liste de membres demandée dont un morceau ne revient pas est abandonnée après ce délai (secondes) : la veille en redemande une. */
export const DELAI_LISTE_S = 300;
/** Le signal « bot manquant » se répète toutes les 6 heures au journal. */
export const RAPPEL_BOT_MANQUANT_S = 6 * 3600;
const VEILLE_MS = 30_000;

/** Ce que veut dire un code de fermeture de Discord (https://discord.com/developers/docs/topics/opcodes-and-status-codes#gateway-gateway-close-event-codes). */
export function causeDeFermeture(code) {
  if (code === 4004) return { refus: true, texte: 'jeton du bot refusé par Discord (4004)' };
  if (code === 4013) return { refus: true, texte: 'intentions invalides (4013)' };
  if (code === 4014) return { refus: true, texte: 'intention non autorisée (4014) : activer « Server Members Intent » dans le portail développeur Discord (Bot)' };
  if (code === 4010 || code === 4011 || code === 4012) return { refus: true, texte: `connexion refusée par Discord (${code})` };
  return { refus: false, texte: `connexion fermée (${code ?? 'sans code'})` };
}

/**
 * @param {{
 *   reglage: () => ({ jeton_du_bot?: string, serveur: string, roles: object }|null),
 *   rappels: { pret?: () => boolean, comptes: () => Array<{ id: string, discord_id: string, niveau: string, cree_le?: string }>, regler: (discordId: string, niveau: string, profil: object|null) => { id: string|null, avant: string|null },
 *     retirer: (discordId: string) => { id: string|null, efface: boolean, bloque: string[] } },
 *   journal?: ((m: string) => void)|null, creerSocket?: (adresse: string) => object, horloge?: () => number,
 *   planifier?: typeof setTimeout, annuler?: typeof clearTimeout, aleatoire?: () => number,
 *   commandes?: { pret: (application: string) => Promise<void>, veiller: () => Promise<void>, interaction: (d: object) => Promise<void> }|null }} o
 */
export function creerPasserelle({ reglage, rappels, journal = null, creerSocket = (adresse) => new WebSocket(adresse), horloge = () => Date.now(), planifier = setTimeout, annuler = clearTimeout, aleatoire = Math.random, commandes = null }) {
  let socket = null;
  let jetonUtilise = null; // le jeton et le serveur de la connexion en cours : un réglage qui change la refait
  let serveurUtilise = null;
  let etatCourant = 'arret'; // arret | sans_bot | connexion | connectee | refusee | attente
  let raison = null;
  let depuis = horloge();
  let derniereSynchro = null;
  let echecs = 0;
  let sequence = null;
  let battement = null;
  let ackAttendu = false;
  let reconnexion = null;
  let veille = null;
  let dernierRappelBot = 0;
  let nonceCourant = null;
  let attendus = null; // la liste complète en cours de réception : { nonce, vus, recus, total, demande_a (ms), demande_iso }
  let demarree = false;
  let dernierEtatJournalise = null;

  const instantISO = () => new Date(horloge()).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const noter = (cle, texte) => {
    if (dernierEtatJournalise === cle) return;
    dernierEtatJournalise = cle;
    journal?.(`passerelle Discord : ${texte}`);
  };
  const changerEtat = (e, r = null) => {
    if (etatCourant !== e) depuis = horloge();
    etatCourant = e;
    raison = r;
  };

  // ------------------------------------------------------------------------------------------------------------------------------------------------
  // Les événements : purs, sans réseau (testés ainsi)
  // ------------------------------------------------------------------------------------------------------------------------------------------------

  const pret = () => (rappels.pret ? rappels.pret() : true);

  /** Un appel aux commandes : jamais attendu, jamais d'erreur qui remonte (le service n'a pas de `unhandledRejection`). */
  function aPart(faire) {
    if (!commandes) return;
    const noterErreur = (e) => journal?.(`passerelle Discord : commande non traitée (${e?.name ?? 'erreur'})`);
    try {
      faire(commandes)?.catch?.(noterErreur);
    } catch (e) {
      noterErreur(e);
    }
  }

  function profilDe(r, membre) {
    const u = membre?.user;
    if (!u || typeof u !== 'object' || u.bot === true || u.system === true) return null;
    try {
      return {
        nom_affichage: nomAffiche({ membre, utilisateur: u }),
        avatar_url: adresseDAvatar({ membre, utilisateur: u, serveur: r.serveur }),
        banniere_url: adresseDeBanniere({ membre, utilisateur: u, serveur: r.serveur }),
        serveur_rejoint_le: instantDeDiscord(membre.joined_at),
      };
    } catch {
      return null; // un profil illisible : le niveau seul est écrit
    }
  }

  /** Un membre reçu de Discord : le niveau de son compte (s'il en a un) est écrit. Rend le niveau calculé, ou null (membre illisible, base indisponible, pas de compte). */
  function appliquerLeMembre(r, membre) {
    const id = membre?.user?.id;
    if (typeof id !== 'string' || !/^[0-9]{5,25}$/.test(id) || membre.user.bot === true) return null;
    if (!pret()) return null;
    const niveau = niveauDuMembre({ membre, roles: r.roles, maintenant: horloge() });
    try {
      const res = rappels.regler(id, niveau, profilDe(r, membre));
      if (res.id && res.avant !== niveau) journal?.(`passerelle Discord : niveau ${res.avant} -> ${niveau} (utilisateur ${res.id})`);
      return res.id ? niveau : null;
    } catch (e) {
      journal?.(`passerelle Discord : niveau non écrit (${e?.message ?? e})`);
      return null;
    }
  }

  function retirerLeMembre(discordId, origine) {
    if (!pret()) return;
    try {
      const e = rappels.retirer(String(discordId));
      if (!e.id) return;
      journal?.(`passerelle Discord : ${origine}, compte ${e.id} ${e.efface ? `effacé (R312)${e.fiches_detachees ? `, ${e.fiches_detachees} fiche(s) détachée(s) (R313 (2))` : ''}` : `gardé en Observateur, sessions révoquées (référencé par ${e.bloque.join(', ')})`}`);
    } catch (e) {
      journal?.(`passerelle Discord : ${origine}, compte non retiré (${e?.message ?? e})`);
    }
  }

  /** Un morceau de la liste complète des membres : chaque membre est appliqué ; au dernier morceau, les comptes absents de la liste complète sont retirés. */
  function recevoirUnMorceau(r, d) {
    if (!attendus || d.nonce !== attendus.nonce || !Array.isArray(d.members)) return;
    for (const m of d.members) {
      const id = m?.user?.id;
      if (typeof id === 'string') attendus.vus.add(id);
      appliquerLeMembre(r, m);
    }
    attendus.recus.add(Number.isInteger(d.chunk_index) ? d.chunk_index : attendus.recus.size);
    if (Number.isInteger(d.chunk_count)) attendus.total = d.chunk_count;
    if (attendus.total === null || attendus.recus.size < attendus.total) return;
    const complet = attendus;
    attendus = null;
    derniereSynchro = instantISO();
    // une liste vide n'efface rien : Discord n'a sans doute rien envoyé de fiable
    if (complet.vus.size === 0 || !pret()) return;
    let retires = 0;
    try {
      for (const c of rappels.comptes()) {
        if (complet.vus.has(String(c.discord_id))) continue;
        // un compte né (connexion OAuth) depuis la demande de la liste n'y figure pas forcément : il n'est jamais conclu absent
        if (typeof c.cree_le === 'string' && c.cree_le >= complet.demande_iso) continue;
        retirerLeMembre(c.discord_id, 'absent de la liste des membres');
        retires += 1;
      }
    } catch (e) {
      journal?.(`passerelle Discord : resynchronisation incomplète (${e?.message ?? e})`);
    }
    journal?.(`passerelle Discord : resynchronisation faite (${complet.vus.size} membre(s) lus, ${retires} compte(s) absent(s))`);
  }

  function demanderLesMembres(r) {
    if (!socket || etatCourant !== 'connectee') return false;
    nonceCourant = `m${horloge()}`;
    attendus = { nonce: nonceCourant, vus: new Set(), recus: new Set(), total: null, demande_a: horloge(), demande_iso: instantISO() };
    envoyer({ op: OP.REQUEST_GUILD_MEMBERS, d: { guild_id: r.serveur, query: '', limit: 0, nonce: nonceCourant } });
    return true;
  }

  /** Un message de la passerelle, déjà décodé (`{ op, d, s, t }`). */
  function traiter(msg) {
    const r = reglage();
    if (!msg || typeof msg !== 'object' || !r) return;
    if (Number.isInteger(msg.s)) sequence = msg.s;
    switch (msg.op) {
      case OP.HELLO: {
        const intervalle = Number(msg.d?.heartbeat_interval);
        if (!Number.isFinite(intervalle) || intervalle < 1000) {
          fermer(4000, 'intervalle de battement illisible');
          return;
        }
        demarrerLeBattement(intervalle);
        envoyer({ op: OP.IDENTIFY, d: { token: r.jeton_du_bot, intents: INTENTIONS, properties: { os: 'linux', browser: 'maverick-center', device: 'maverick-center' } } });
        return;
      }
      case OP.ACK:
        ackAttendu = false;
        return;
      case OP.HEARTBEAT:
        envoyer({ op: OP.HEARTBEAT, d: sequence });
        return;
      case OP.RECONNECT:
        fermer(4000, 'Discord demande de se reconnecter');
        return;
      case OP.INVALID_SESSION:
        fermer(4000, 'session refusée par Discord');
        return;
      case OP.DISPATCH:
        break;
      default:
        return;
    }
    const d = msg.d ?? {};
    switch (msg.t) {
      case 'READY':
        echecs = 0;
        changerEtat('connectee');
        noter('connectee', 'connectée (les rangs sont appliqués à la seconde)');
        aPart((c) => c.pret(d.application?.id));
        return;
      case 'INTERACTION_CREATE':
        if (String(d.guild_id) === String(r.serveur)) aPart((c) => c.interaction(d));
        return;
      case 'GUILD_CREATE':
        if (String(d.id) === String(r.serveur)) demanderLesMembres(r);
        return;
      case 'GUILD_MEMBERS_CHUNK':
        if (String(d.guild_id) === String(r.serveur)) recevoirUnMorceau(r, d);
        return;
      case 'GUILD_MEMBER_ADD':
      case 'GUILD_MEMBER_UPDATE':
        if (String(d.guild_id) === String(r.serveur)) appliquerLeMembre(r, d);
        return;
      case 'GUILD_MEMBER_REMOVE':
        if (String(d.guild_id) === String(r.serveur) && d.user?.id) retirerLeMembre(d.user.id, 'départ du serveur');
        return;
      case 'GUILD_ROLE_DELETE':
        // un rôle supprimé n'envoie pas toujours de mise à jour de ses membres : la liste complète est relue
        if (String(d.guild_id) === String(r.serveur)) demanderLesMembres(r);
        return;
      default:
    }
  }

  // ------------------------------------------------------------------------------------------------------------------------------------------------
  // La connexion
  // ------------------------------------------------------------------------------------------------------------------------------------------------

  function envoyer(objet) {
    try {
      socket?.send(JSON.stringify(objet));
    } catch (e) {
      journal?.(`passerelle Discord : envoi impossible (${e?.message ?? e})`);
    }
  }

  function demarrerLeBattement(intervalle) {
    arreterLeBattement();
    ackAttendu = false;
    const battre = () => {
      if (ackAttendu) {
        fermer(4000, 'pas de réponse au battement (connexion morte)');
        return;
      }
      ackAttendu = true;
      envoyer({ op: OP.HEARTBEAT, d: sequence });
      battement = planifier(battre, intervalle);
    };
    battement = planifier(battre, Math.floor(intervalle * aleatoire()));
  }
  function arreterLeBattement() {
    if (battement) annuler(battement);
    battement = null;
  }

  /** Ferme la connexion en cours (la fermeture reçue relance l'attente). */
  function fermer(code = 1000, texte = '') {
    const s = socket;
    if (!s) return;
    try {
      s.close(code, texte);
    } catch {
      // déjà fermée
    }
    // un faux socket ou une fermeture sans retour : on ne dépend pas de l'événement `close` pour relancer
    surFermeture(s, code);
  }

  function surFermeture(s, code) {
    if (s !== socket) return; // une fermeture déjà traitée
    socket = null;
    arreterLeBattement();
    attendus = null;
    const c = causeDeFermeture(code);
    if (!demarree) {
      changerEtat('arret');
      return;
    }
    echecs += 1;
    const attente = c.refus ? ATTENTE_REFUS_S : Math.min(ATTENTE_MAX_S, ATTENTE_MIN_S * 2 ** Math.min(echecs - 1, 6));
    changerEtat(c.refus ? 'refusee' : 'attente', c.texte);
    noter(`${c.refus ? 'refus' : 'coupure'}:${code}`, `${c.texte} : les niveaux restent ceux déjà écrits, aucun n'est relevé ; nouvel essai dans ${Math.max(1, Math.round(attente / 60))} min (la revérification REST de 5 min reste le filet)`);
    if (reconnexion) annuler(reconnexion);
    reconnexion = planifier(() => {
      reconnexion = null;
      connecter();
    }, attente * 1000);
  }

  function connecter() {
    if (!demarree || socket) return;
    const r = reglage();
    if (!r?.jeton_du_bot) {
      signalerLeBotManquant(r);
      return;
    }
    dernierRappelBot = 0;
    jetonUtilise = r.jeton_du_bot;
    serveurUtilise = r.serveur;
    changerEtat('connexion');
    let s;
    try {
      s = creerSocket(ADRESSE_DE_LA_PASSERELLE);
    } catch (e) {
      journal?.(`passerelle Discord : connexion impossible (${e?.message ?? e})`);
      socket = { close() {} };
      surFermeture(socket, 1006);
      return;
    }
    socket = s;
    s.onmessage = (e) => {
      if (s !== socket) return;
      let msg;
      try {
        msg = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data));
      } catch {
        return;
      }
      try {
        traiter(msg);
      } catch (err) {
        journal?.(`passerelle Discord : message non traité (${err?.message ?? err})`);
      }
    };
    s.onclose = (e) => surFermeture(s, e?.code);
    s.onerror = () => {}; // la fermeture qui suit dit la cause
  }

  function signalerLeBotManquant(r) {
    changerEtat('sans_bot', r ? 'jeton du bot absent du réglage' : 'réglage Discord absent');
    const maintenant = horloge();
    if (maintenant - dernierRappelBot < RAPPEL_BOT_MANQUANT_S * 1000) return;
    dernierRappelBot = maintenant;
    journal?.(r
      ? 'ATTENTION passerelle Discord : AUCUN jeton de bot posé sur ce site : un rang retiré ou donné sur Discord ne s\'applique pas à la seconde (seulement à la connexion). Poser le jeton avec la commande de l\'hôte (discord.sh --bot)'
      : 'passerelle Discord : réglage Discord absent, rien à surveiller');
  }

  /** La veille : le réglage a changé (jeton ou serveur) ? le bot manque ? la liste des membres est vieille ? */
  function veiller() {
    if (!demarree) return;
    aPart((c) => c.veiller());
    const r = reglage();
    if (socket) {
      if (!r?.jeton_du_bot || r.jeton_du_bot !== jetonUtilise || r.serveur !== serveurUtilise) {
        fermer(1000, 'réglage changé');
        echecs = 0;
        if (reconnexion) annuler(reconnexion);
        reconnexion = null;
        if (!r?.jeton_du_bot) signalerLeBotManquant(r);
        else connecter();
        return;
      }
      if (attendus && horloge() - attendus.demande_a > DELAI_LISTE_S * 1000) {
        journal?.('passerelle Discord : liste des membres incomplète après le délai, abandonnée (aucun compte retiré)');
        attendus = null;
      }
      if (etatCourant === 'connectee' && !attendus && (derniereSynchro === null || horloge() - Date.parse(derniereSynchro) > RESYNCHRONISATION_S * 1000)) demanderLesMembres(r);
      return;
    }
    if (!r?.jeton_du_bot) {
      signalerLeBotManquant(r);
      return;
    }
    if (!reconnexion && etatCourant !== 'connexion') connecter();
  }

  return {
    demarrer() {
      if (demarree) return;
      demarree = true;
      connecter();
      veille = setInterval(veiller, VEILLE_MS);
      veille.unref?.();
    },
    arreter() {
      demarree = false;
      if (veille) clearInterval(veille);
      veille = null;
      if (reconnexion) annuler(reconnexion);
      reconnexion = null;
      arreterLeBattement();
      const s = socket;
      socket = null;
      attendus = null;
      try {
        s?.close(1000, 'arrêt du service');
      } catch {
        // déjà fermée
      }
      changerEtat('arret');
    },
    /** L'état pour le journal et les contrôles : jamais le jeton. */
    etat: () => ({ etat: etatCourant, raison, depuis: new Date(depuis).toISOString().replace(/\.\d{3}Z$/, 'Z'), derniere_synchro: derniereSynchro, echecs }),
    // pour les tests : traiter un message sans réseau, la veille à la main
    traiter, veiller, connecter,
  };
}
