// Les commandes du robot Discord (serveur/commandes-discord.mjs, serveur/passerelle-discord.mjs ; décision R526) : éteintes par défaut, l'enregistrement auprès de
// Discord (jamais de PUT), les réponses privées ou publiques, les garde-fous. Discord est simulé ici : aucun appel réseau. La base vivante vient du contenu fourni.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { competencesDe } from '../src/lib/fiche-moteur.mjs';
import { BORNES, avecLaPosture, lignesDuJet, preparerLaFiche, preparerLeJet } from '../src/lib/jet-de-des.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { ATTENTE_APRES_ECHEC_MS, creerCommandesDiscord } from '../serveur/commandes-discord.mjs';
import { enregistrerFiche, lireFiche } from '../serveur/fiches.mjs';
import { creerParametres } from '../serveur/parametres.mjs';
import { creerPasserelle, OP } from '../serveur/passerelle-discord.mjs';
import { reglesDeLaBaseVivante } from '../serveur/regles-de-la-fiche.mjs';
import { baseDeDepart } from './aide-base-de-depart.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const SERVEUR = '111111111111111111';
const APPLICATION = '222222222222222222';
const JETON = 'jeton-du-bot-secret';
const JETON_D_INTERACTION = 'jeton-d-interaction-secret';
const ROLE = { joueur: '300', mj: '301' };
const REGLAGE = { jeton_du_bot: JETON, serveur: SERVEUR, roles: { [ROLE.joueur]: 'joueur', [ROLE.mj]: 'mj' } };
/** Les drapeaux d'un message de Discord : privé (EPHEMERAL), ou public sans aperçu de lien (SUPPRESS_EMBEDS : un nom de personnage peut contenir une adresse). */
const PRIVE = 64;
const PUBLIC = 4;

const dossier = dossierTemporaire('commandes-discord');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: baseDeDepart(join(dossier, 'maverick.db'), { deriver: true }), dossier: join(dossier, 'db') }).chemin);
after(() => db.close());
const regles = JSON.parse(reglesDeLaBaseVivante(db).texte);
const COMPETENCE = regles.competences[0];

let numero = 0;
/** Un compte, son titulaire Discord et ses fiches (noms donnés). */
function joueur(...noms) {
  numero += 1;
  const id = `u-commandes-${numero}`;
  const discord = String(900000000000000000n + BigInt(numero));
  poserUnCompte(db, id, `Compte ${numero}`, undefined, { discord_id: discord });
  const fiches = noms.map((nom) => {
    const f = enregistrerFiche(db, { nom }).personnage.id;
    db.prepare("UPDATE personnage SET nature = 'joueur', proprietaire_id = ? WHERE id = ?").run(id, f);
    return f;
  });
  return { id, discord, fiches };
}

/** Un Discord d'essai : la liste des commandes du serveur, et chaque appel noté. */
function discordSimule(commandes = []) {
  const d = { appels: [], commandes: [...commandes], panne: null, suivant: 1000 };
  d.fetch = async (url, options) => {
    const methode = options.method;
    const corps = options.body ? JSON.parse(options.body) : null;
    d.appels.push({ url, methode, corps, entetes: options.headers });
    if (d.panne) throw new TypeError(`échec vers ${url} avec ${options.headers.Authorization ?? ''}`);
    const json = (statut, x) => new Response(x === undefined ? null : JSON.stringify(x), { status: statut });
    if (url.includes('/interactions/')) return json(204);
    if (methode === 'GET') return json(200, d.commandes);
    if (methode === 'POST') {
      d.commandes = [...d.commandes.filter((c) => c.name !== corps.name), { ...corps, id: String((d.suivant += 1)), application_id: APPLICATION, version: '1' }];
      return json(201, corps);
    }
    if (methode === 'DELETE') {
      d.commandes = d.commandes.filter((c) => !url.endsWith(`/${c.id}`));
      return json(204);
    }
    return json(405, {});
  };
  d.ecritures = () => d.appels.filter((a) => a.methode !== 'GET' && a.url.includes('/commands'));
  d.reponses = () => d.appels.filter((a) => a.url.includes('/interactions/')).map((a) => a.corps);
  return d;
}

function monter({ commandes = [], ouvert = true, edition = false, gele = () => false, des = [] } = {}) {
  const discord = discordSimule(commandes);
  const etat = { ouvert, maintenant: Date.parse('2027-01-02T10:00:00Z') };
  const journal = [];
  const robot = creerCommandesDiscord({
    reglage: () => REGLAGE, base: () => db, edition, gele, fetch: discord.fetch, horloge: () => etat.maintenant, journal: (l) => journal.push(l),
    parametres: { valeur: (n) => n === (edition ? 'commandes_discord_essai' : 'commandes_discord') && etat.ouvert },
    hasard: (faces) => des.shift() ?? faces,
  });
  return { discord, etat, journal, robot };
}

const interaction = (type, data, { discord = '1', roles = [ROLE.joueur], serveur = SERVEUR } = {}) => ({
  id: '555', token: JETON_D_INTERACTION, type, guild_id: serveur, member: { user: { id: discord }, roles }, data,
});
const roll = (qui, options, o) => interaction(2, { name: 'roll', options: Object.entries(options).map(([name, value]) => ({ name, value })) }, { discord: qui.discord, ...o });
const derniere = (m) => m.discord.reponses().at(-1);

test('R526 : par défaut (fichier de paramètres absent), la connexion et la veille n’écrivent RIEN chez Discord', async () => {
  const discord = discordSimule([{ id: '2', name: 'des', description: 'un autre robot' }]);
  for (const edition of [false, true]) {
    const parametres = creerParametres({ fichier: join(dossier, 'absent.json') });
    assert.equal(parametres.valeur(edition ? 'commandes_discord_essai' : 'commandes_discord'), false);
    const robot = creerCommandesDiscord({ reglage: () => REGLAGE, base: () => db, parametres, edition, fetch: discord.fetch });
    const passerelle = creerPasserelle({ reglage: () => REGLAGE, rappels: {}, commandes: robot, creerSocket: () => ({ send() {}, close() {} }), planifier: () => 0, annuler() {} });
    passerelle.traiter({ op: OP.DISPATCH, t: 'READY', d: { application: { id: APPLICATION } } });
    await new Promise((ok) => setImmediate(ok));
    await robot.veiller();
    passerelle.arreter();
  }
  assert.ok(discord.appels.length > 0, 'la liste est lue');
  assert.deepEqual(discord.appels.filter((a) => a.methode !== 'GET'), []);
});

test('R526 : cochées, nos deux commandes sont créées ; une veille de plus n’appelle rien ; décochées, seules les nôtres sont retirées', async () => {
  const autres = [{ id: '10', name: 'roll-essai', description: 'l’autre site' }, { id: '11', name: 'des', description: 'un autre robot' }];
  const m = monter({ commandes: autres });
  await m.robot.pret(APPLICATION);
  assert.deepEqual(m.discord.ecritures().map((a) => [a.methode, a.corps.name]), [['POST', 'personnage'], ['POST', 'roll']]);
  assert.ok(m.discord.appels.every((a) => a.entetes.Authorization === `Bot ${JETON}`));
  const appels = m.discord.appels.length;
  await m.robot.veiller();
  assert.equal(m.discord.appels.length, appels);
  await m.robot.pret(APPLICATION);
  assert.equal(m.discord.ecritures().length, 2, 'reconnexion : déjà à jour, rien n’est réécrit');
  m.etat.ouvert = false;
  await m.robot.veiller();
  assert.deepEqual(m.discord.commandes.map((c) => c.name).sort(), ['des', 'roll-essai']);
  assert.ok(m.discord.appels.every((a) => a.methode !== 'PUT'));
  const definition = m.discord.appels.find((a) => a.corps?.name === 'roll').corps;
  assert.equal(definition.options[0].name, 'jet');
  assert.ok(definition.options[0].required && definition.options[0].autocomplete);
  assert.ok(definition.options.every((o) => o.description.length <= 100 && (o.choices?.length ?? 0) <= 25));
  assert.equal(definition.default_member_permissions, undefined);
});

test('R526 : le site de dev enregistre ses noms d’essai, pour les seuls administrateurs', async () => {
  const m = monter({ edition: true, commandes: [{ id: '10', name: 'roll', description: 'public' }] });
  await m.robot.pret(APPLICATION);
  assert.deepEqual(m.discord.commandes.map((c) => c.name).sort(), ['personnage-essai', 'roll', 'roll-essai']);
  assert.ok(m.discord.ecritures().every((a) => a.corps.default_member_permissions === '0'));
});

test('R526 : après un échec, pas de nouvel essai avant 5 minutes ; ni jeton ni adresse au journal', async () => {
  const m = monter();
  m.discord.panne = true;
  await m.robot.pret(APPLICATION);
  await m.robot.veiller();
  await m.robot.pret(APPLICATION);
  assert.equal(m.discord.appels.length, 1);
  m.discord.panne = false;
  m.etat.maintenant += ATTENTE_APRES_ECHEC_MS + 1;
  await m.robot.veiller();
  assert.equal(m.discord.ecritures().length, 2);
  m.discord.panne = true;
  await m.robot.interaction(roll(joueur('Nom Secret'), { jet: '1d6' }));
  const journal = m.journal.join('\n');
  assert.ok(journal.includes('réponse non envoyée'));
  for (const secret of [JETON, JETON_D_INTERACTION, 'Nom Secret', 'interactions/']) assert.ok(!journal.includes(secret), secret);
});

test('R526 : une même panne de l’enregistrement ne se note qu’une fois au journal, jusqu’au prochain succès', async () => {
  const m = monter();
  const essayer = async () => { m.etat.maintenant += ATTENTE_APRES_ECHEC_MS + 1; await m.robot.veiller(); };
  const notes = () => m.journal.filter((l) => l.includes('enregistrement non fait')).length;
  m.discord.panne = true;
  await m.robot.pret(APPLICATION);
  for (let i = 0; i < 3; i += 1) await essayer();
  assert.equal(m.discord.appels.length, 4, 'les essais continuent, un toutes les 5 minutes');
  assert.equal(notes(), 1);
  m.discord.panne = false;
  await essayer();
  assert.equal(m.discord.ecritures().length, 2);
  m.discord.panne = true;
  m.etat.ouvert = false;
  await essayer();
  assert.equal(notes(), 2, 'après un succès, la panne se note de nouveau');
});

test('R526 : chaque site se tait pour les noms et les menus de l’autre, et pour un autre serveur ; éteintes, la réponse est privée', async () => {
  const m = monter();
  const qui = joueur('Aria');
  await m.robot.interaction(interaction(2, { name: 'roll-essai', options: [{ name: 'jet', value: '1d6' }] }, { discord: qui.discord }));
  await m.robot.interaction(interaction(3, { custom_id: 'mc-essai:personnage:0', values: [qui.fiches[0]] }, { discord: qui.discord }));
  await m.robot.interaction(roll(qui, { jet: '1d6' }, { serveur: '999' }));
  assert.equal(m.discord.appels.length, 0);
  m.etat.ouvert = false;
  await m.robot.interaction(roll(qui, { jet: '1d6' }));
  assert.equal(derniere(m).data.flags, PRIVE);
  assert.ok(m.discord.appels[0].entetes.Authorization === undefined, 'la réponse ne porte pas le jeton du bot');
});

test('R526 : /personnage liste les seuls siens en privé ; le choix remplace le message ; celui d’un autre est refusé ; gel', async () => {
  let gele = false;
  const m = monter({ gele: () => gele });
  const moi = joueur('Zed', 'Aria');
  const lui = joueur('Autre');
  await m.robot.interaction(interaction(2, { name: 'personnage' }, { discord: moi.discord }));
  const menu = derniere(m);
  assert.deepEqual([menu.type, menu.data.flags, menu.data.allowed_mentions], [4, PRIVE, { parse: [] }]);
  assert.deepEqual(menu.data.components[0].components[0].options.map((o) => o.value), [moi.fiches[1], moi.fiches[0]]);
  const choisir = (id) => m.robot.interaction(interaction(3, { custom_id: menu.data.components[0].components[0].custom_id, values: [id] }, { discord: moi.discord }));
  const choisi = () => db.prepare('SELECT personnage_id AS id FROM personnage_choisi WHERE utilisateur_id = ?').get(moi.id)?.id ?? null;
  await choisir(lui.fiches[0]);
  assert.equal(derniere(m).data.flags, PRIVE);
  assert.equal(choisi(), null);
  gele = true;
  await choisir(moi.fiches[0]);
  assert.equal(choisi(), null);
  assert.equal(derniere(m).data.flags, PRIVE);
  await m.robot.interaction(roll(moi, { jet: '1d6' }));
  assert.equal(derniere(m).data.flags, PUBLIC, 'pendant le gel, /roll marche');
  gele = false;
  await choisir(moi.fiches[0]);
  assert.equal(choisi(), moi.fiches[0]);
  assert.equal(derniere(m).type, 7);
  assert.ok(derniere(m).data.content.includes('Zed'));
  assert.equal(derniere(m).data.components[0].components[0].options.find((o) => o.default).value, moi.fiches[0]);
});

test('R526 : un nom fait de caractères invisibles se lit « Sans nom » dans le menu (Discord refuse un libellé vide)', async () => {
  const m = monter();
  const qui = joueur('\u200B\u202E', 'Aria');
  await m.robot.interaction(interaction(2, { name: 'personnage' }, { discord: qui.discord }));
  const options = derniere(m).data.components[0].components[0].options;
  assert.deepEqual(new Map(options.map((o) => [o.value, o.label])), new Map([[qui.fiches[0], 'Sans nom'], [qui.fiches[1], 'Aria']]));
});

test('R526 : /roll d’une compétence est public, sur trois lignes sous le contexte, avec le score de la fiche ; la fiche n’est pas écrite', async () => {
  const m = monter({ des: [1] });
  const qui = joueur('Aria');
  const avant = lireFiche(db, qui.fiches[0], { utilisateur: qui.id }).version;
  await m.robot.interaction(roll(qui, { jet: COMPETENCE.nom }));
  const r = derniere(m);
  assert.equal(r.data.flags, PUBLIC);
  const [contexte, de, total, resultat] = r.data.content.split('\n');
  const score = competencesDe(regles, preparerLaFiche(regles, { ...ficheVide(''), ...lireFiche(db, qui.fiches[0], { utilisateur: qui.id }) }))
    .find((c) => c.id === COMPETENCE.id).scoreDuMoment;
  assert.ok(contexte.startsWith(`Aria · ${COMPETENCE.nom} ${score} % · critique de 1 à `), contexte);
  assert.deepEqual([de, total, resultat], ['Dé : 1', 'Total : 1', 'Réussite critique']);
  assert.equal(lireFiche(db, qui.fiches[0], { utilisateur: qui.id }).version, avant);
});

test('R526 : l’option « échec-critique » élargit l’échec critique du jet ; hors de ses bornes ou avec une formule, une réponse privée et aucun jet', async () => {
  const m = monter({ des: [91, 91, 76] });
  const qui = joueur('Aria');
  await m.robot.pret(APPLICATION);
  const option = m.discord.commandes.find((c) => c.name === 'roll').options.find((o) => o.name === 'échec-critique');
  assert.deepEqual([option.type, option.min_value, option.max_value], [4, BORNES.echec_min, BORNES.echec_max]);
  const resultat = async (options) => { await m.robot.interaction(roll(qui, { jet: COMPETENCE.nom, ...options })); return derniere(m).data; };
  assert.equal((await resultat({})).content.split('\n')[3], 'Échec');
  const elargi = (await resultat({ 'échec-critique': 5 })).content.split('\n');
  assert.equal(elargi[3], 'Échec critique');
  assert.ok(elargi[0].includes('échec critique de 91 à 100'), elargi[0]);
  // les sources se cumulent (deux « Amplification sombre », « Tout ou rien », « Défaite annoncée » : +5 chacune) et aucune ne plafonne l'échec critique
  assert.equal((await resultat({ 'échec-critique': 20 })).content.split('\n')[3], 'Échec critique');
  for (const options of [{ 'échec-critique': BORNES.echec_min - 1 }, { 'échec-critique': BORNES.echec_max + 1 }, { 'échec-critique': '5' }, { jet: '1d6', 'échec-critique': 5 }]) {
    const r = await resultat(options);
    assert.equal(r.flags, PRIVE, JSON.stringify(options));
    assert.ok(!r.content.includes('Total'), 'aucun jet');
  }
});

test('R526 : deux croix sur la caractéristique, un refus que lui seul voit, et aucun dé lancé', async () => {
  const des = [12];
  const m = monter({ des });
  const qui = joueur('Aria');
  db.prepare('INSERT INTO personnage_caracteristique (personnage_id, caracteristique_id, base, croix) VALUES (?, ?, 1, 2)').run(qui.fiches[0], COMPETENCE.caracteristique_id);
  await m.robot.interaction(roll(qui, { jet: COMPETENCE.nom }));
  const { flags, content } = derniere(m).data;
  assert.equal(flags, PRIVE);
  assert.ok(content.includes('deux croix') && content.includes(COMPETENCE.nom), content);
  assert.equal(content.split('\n').length, 1);
  assert.deepEqual(des, [12], 'aucun dé lancé');
});

test('R526 : les options d’un jet de compétence (bonus, critique, avantage, posture) entrent dans le jet ; « caché » rend privé celui d’un MJ ; une valeur fausse, aucun jet', async () => {
  const m = monter({ des: [87, 12, 30, 40, 50] });
  const qui = joueur('Aria');
  const [posture] = regles.postures;
  const fiche = preparerLaFiche(regles, { ...ficheVide(''), ...lireFiche(db, qui.fiches[0], { utilisateur: qui.id }) });
  const lancer = async (options, o) => { await m.robot.interaction(roll(qui, { jet: COMPETENCE.nom, ...options }, o)); return derniere(m).data; };
  const attendu = preparerLeJet(regles, avecLaPosture(regles, fiche, posture.id).fiche, COMPETENCE.id, { bonus: 20, critique: 3 });
  const tout = await lancer({ bonus: 20, critique: 3, avantage: 'avantage', posture: posture.id });
  assert.equal(tout.content, lignesDuJet('Aria', attendu, { des: [87, 12], garde: 12 }, 'avantage').join('\n'));
  assert.ok(tout.content.split('\n')[0].includes(` + 20) · critique de 1 à ${attendu.plage} · posture `), tout.content);
  assert.equal((await lancer({ avantage: 'desavantage' })).content.split('\n')[1], 'Dés : 30, 40 (désavantage)');
  const cache = await lancer({ 'caché': true }, { roles: [ROLE.mj] });
  assert.equal(cache.flags, PRIVE);
  assert.ok(cache.content.includes('\nTotal : 50\n'), cache.content);
  for (const fausse of [{ bonus: BORNES.bonus + 1 }, { critique: 1.5 }, { avantage: 'autre' }, { posture: 'inconnue' }]) {
    const r = await lancer(fausse);
    assert.equal(r.flags, PRIVE, JSON.stringify(fausse));
    assert.ok(!r.content.includes('Total'), 'aucun jet');
  }
});

test('R526 : plusieurs personnages sans choix : la liste, en privé ; sans compte ou sans personnage : une réponse privée', async () => {
  const m = monter();
  await m.robot.interaction(roll(joueur('Un', 'Deux'), { jet: COMPETENCE.nom }));
  assert.equal(derniere(m).data.flags, PRIVE);
  assert.ok(derniere(m).data.components);
  for (const qui of [joueur(), { discord: '123' }]) {
    await m.robot.interaction(roll(qui, { jet: COMPETENCE.nom }));
    assert.equal(derniere(m).data.flags, PRIVE);
    assert.equal(derniere(m).data.components, undefined);
  }
});

test('R526 : « caché » est refusé à un joueur et rend privé le jet d’un MJ ; une formule ne demande ni compte ni personnage et n’admet que « caché »', async () => {
  const m = monter();
  const inconnu = { discord: '123' };
  await m.robot.interaction(roll(inconnu, { jet: '2d20+6', 'caché': true }));
  assert.equal(derniere(m).data.flags, PRIVE);
  assert.ok(!derniere(m).data.content.includes('Total'), 'refusé : aucun jet');
  await m.robot.interaction(roll(inconnu, { jet: '2d20+6', 'caché': true }, { roles: [ROLE.mj] }));
  assert.equal(derniere(m).data.flags, PRIVE);
  assert.equal(derniere(m).data.content, '2D20+6\nDés : 20, 20\nTotal : 46');
  await m.robot.interaction(roll(inconnu, { jet: 'd20' }));
  assert.equal(derniere(m).data.flags, PUBLIC);
  await m.robot.interaction(roll(inconnu, { jet: 'd20', bonus: 5 }));
  assert.equal(derniere(m).data.flags, PRIVE);
});

test('R526 : l’essai est servi à partir du niveau MJ', async () => {
  const m = monter({ edition: true });
  const essai = (roles) => m.robot.interaction(interaction(2, { name: 'roll-essai', options: [{ name: 'jet', value: 'd6' }] }, { roles }));
  await essai([ROLE.joueur]);
  assert.equal(derniere(m).data.flags, PRIVE);
  await essai([ROLE.mj]);
  assert.equal(derniere(m).data.flags, PUBLIC);
});

test('R526 : l’autocomplétion propose au plus 25 noms, filtrés par la saisie', async () => {
  const m = monter();
  const taper = async (value) => {
    await m.robot.interaction(interaction(4, { name: 'roll', options: [{ name: 'jet', value, focused: true }] }));
    return derniere(m);
  };
  const vide = await taper('');
  assert.equal(vide.type, 8);
  assert.equal(vide.data.choices.length, Math.min(25, regles.competences.length));
  assert.ok((await taper(COMPETENCE.nom)).data.choices.some((c) => c.value === COMPETENCE.nom));
  assert.deepEqual((await taper('2d6')).data.choices, []);
});

test('R357, R526 : une commande qui échoue, qui rejette ou qui lève n’arrête pas la passerelle ; les rangs passent toujours', async () => {
  const journal = [];
  const rangs = [];
  let appels = 0;
  const passerelle = creerPasserelle({
    reglage: () => REGLAGE,
    rappels: { regler: (discordId, niveau) => { rangs.push([discordId, niveau]); return { id: 'u', avant: null }; } },
    journal: (l) => journal.push(l),
    commandes: {
      pret: () => Promise.reject(new Error('Nom Secret')),
      veiller: () => { throw new Error('Nom Secret'); },
      interaction: () => { appels += 1; return Promise.reject(new Error('Nom Secret')); },
    },
    creerSocket: () => ({ send() {}, close() {} }),
    planifier: () => 0,
    annuler() {},
  });
  passerelle.traiter({ op: OP.DISPATCH, t: 'READY', d: { application: { id: APPLICATION } } });
  passerelle.traiter({ op: OP.DISPATCH, t: 'INTERACTION_CREATE', d: { guild_id: SERVEUR } });
  passerelle.traiter({ op: OP.DISPATCH, t: 'INTERACTION_CREATE', d: { guild_id: '999' } });
  passerelle.demarrer();
  passerelle.veiller();
  passerelle.traiter({ op: OP.DISPATCH, t: 'GUILD_MEMBER_UPDATE', d: { guild_id: SERVEUR, user: { id: '900000000000000001' }, roles: [ROLE.mj] } });
  await new Promise((ok) => setImmediate(ok));
  passerelle.arreter();
  assert.equal(appels, 1, 'le serveur du jeu seulement');
  assert.deepEqual(rangs, [['900000000000000001', 'mj']]);
  assert.ok(!journal.join('\n').includes('Nom Secret'));
});
