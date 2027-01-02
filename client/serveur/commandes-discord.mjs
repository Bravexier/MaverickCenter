// Les commandes du robot Discord (décision R526 ; docs/serveur.md, « Commandes du robot ») : /personnage et /roll (sur le site de dev : /personnage-essai et
// /roll-essai), leurs définitions, leur enregistrement auprès de Discord et les réponses aux interactions reçues par la passerelle (serveur/passerelle-discord.mjs).
//
// ÉTEINTES par défaut : le réglage `commandes_discord` (site public) ou `commandes_discord_essai` (site de dev) de la page Paramètres les ouvre ; éteint, rien n'est
// écrit chez Discord (les commandes de ce site qui y resteraient sont retirées).
//
// Garde-fous :
//   - les rangs d'abord (R357) : `interaction`, `pret` et `veiller` ne rejettent jamais ; chaque appel à Discord a un délai ;
//   - jamais de PUT de la liste des commandes (il effacerait celles de l'autre site) : seuls nos noms sont créés, remplacés ou retirés ;
//   - au journal, ni le jeton du robot, ni celui d'une interaction (il est dans l'adresse de la réponse : jamais le message d'erreur d'un appel), ni nom de
//     personnage, ni texte tapé : des codes seulement ;
//   - le personnage est relu, et son propriétaire revérifié, à chaque jet ; la fiche n'est jamais écrite.
import { randomInt } from 'node:crypto';
import { classesDe, niveauGlobal, trouver } from '../src/lib/fiche-moteur.mjs';
import {
  BORNES, avecLaPosture, echapper, estUneFormule, lancerD100, lancerFormule, lignesDeLaFormule, lignesDuJet, lireFormule, lisible, posturesProposees,
  preparerLaFiche, preparerLeJet, proposerCompetences, refusDuJet, trouverCompetence,
} from '../src/lib/jet-de-des.mjs';
import { API_DISCORD, DELAI_DISCORD_MS, niveauDuMembre } from './discord.mjs';
import { appelantDe, lireFiche } from './fiches.mjs';
import { choisirPersonnage, compteDuDiscord, personnageDuJet, personnageChoisi, personnagesDuCompte } from './personnage-choisi.mjs';
import { reglesDeLaBaseVivante } from './regles-de-la-fiche.mjs';

/** Après un échec de l'enregistrement, aucun nouvel essai avant ce délai (Discord compte les créations de commandes par jour). */
export const ATTENTE_APRES_ECHEC_MS = 5 * 60_000;
/** Limites de Discord : options par menu, menus par message, caractères par champ, choix d'autocomplétion. */
const OPTIONS_PAR_MENU = 25;
const MENUS_PAR_MESSAGE = 5;
const CHAMP_MAX = 100;
/** Drapeaux d'un message : visible de son seul destinataire (EPHEMERAL), ou public sans aperçu de lien (SUPPRESS_EMBEDS : un nom de personnage peut en contenir un). */
const PRIVE = 64;
const SANS_APERCU = 4;
const SANS_MENTION = Object.freeze({ parse: [] });
const NIVEAUX_MJ = ['mj', 'createur'];
const OPTION_ECHEC = 'échec-critique';

const coupe = (texte) => {
  const c = [...String(texte)];
  return c.length > CHAMP_MAX ? `${c.slice(0, CHAMP_MAX - 1).join('')}…` : String(texte);
};

/** Ce qu'on compare d'une commande : nos seuls champs (Discord en renvoie d'autres). */
const empreinte = (c) => JSON.stringify([
  c.description, c.default_member_permissions ?? null,
  (c.options ?? []).map((o) => [o.type, o.name, o.description, Boolean(o.required), Boolean(o.autocomplete), o.min_value ?? null, o.max_value ?? null,
    (o.choices ?? []).map((x) => [x.name, x.value])]),
]);

class ErreurDAppel extends Error {
  constructor(statut, attente = null) {
    super(`statut ${statut}`);
    this.statut = statut;
    this.attente = attente;
  }
}

/**
 * @param {{
 *   reglage: () => ({ jeton_du_bot?: string, serveur: string, roles: object }|null),
 *   base: () => import('node:sqlite').DatabaseSync|null,
 *   parametres: { valeur: (nom: string) => unknown }|null,
 *   edition?: boolean, gele?: () => boolean, fetch?: typeof fetch, horloge?: () => number, hasard?: (faces: number) => number,
 *   journal?: ((m: string) => void)|null, regles?: (db: object) => { version: string, texte: string } }} o
 *   `edition` : le site de dev (commandes d'essai) ; `gele` : vrai pendant le gel des écritures d'une mise à jour
 */
export function creerCommandesDiscord({
  reglage, base, parametres, edition = false, gele = () => false, fetch: appel = (...a) => globalThis.fetch(...a), horloge = () => Date.now(),
  hasard = (faces) => randomInt(1, faces + 1), journal = null, regles: lireRegles = reglesDeLaBaseVivante,
}) {
  const suffixe = edition ? '-essai' : '';
  const NOM_PERSONNAGE = `personnage${suffixe}`;
  const NOM_ROLL = `roll${suffixe}`;
  const NOMS = [NOM_PERSONNAGE, NOM_ROLL];
  const PREFIXE = `mc${suffixe}:personnage:`;
  const REGLAGE = edition ? 'commandes_discord_essai' : 'commandes_discord';

  let application = null;
  let applique = null; // l'interrupteur tel que Discord le connaît (true, false), ou null : à (re)faire
  let enCours = null;
  let prochainEssai = 0;
  let panneNotee = null; // la cause du dernier échec d'enregistrement noté : une panne qui dure ne remplit pas le journal
  let decodees = null; // { version, regles }

  const ouvert = () => parametres?.valeur(REGLAGE) === true;
  // `e.message` n'est jamais journalisé : celui d'un appel cite l'adresse (jeton de l'interaction), celui de la base peut citer une saisie
  const codeDe = (e) => (e instanceof ErreurDAppel ? `statut ${e.statut}` : `${e?.name ?? 'erreur'}${e?.code ? ` ${e.code}` : ''}`);

  /** Les règles de la base vivante, décodées une fois par version. */
  function regles(db) {
    const lues = lireRegles(db);
    if (decodees?.version !== lues.version) decodees = { version: lues.version, regles: JSON.parse(lues.texte) };
    return decodees.regles;
  }

  function definitions(r) {
    const essai = edition ? ' (essai)' : '';
    const droits = edition ? { default_member_permissions: '0' } : {};
    return [
      { name: NOM_PERSONNAGE, description: `Choisir le personnage avec lequel /${NOM_ROLL} lance les dés${essai}`, ...droits },
      {
        name: NOM_ROLL,
        description: `Lancer une compétence de votre personnage, ou des dés${essai}`,
        ...droits,
        options: [
          { type: 3, name: 'jet', description: 'Une compétence, ou une formule de dés comme 2D20+6', required: true, autocomplete: true },
          { type: 4, name: 'bonus', description: 'Bonus ou malus du MJ au score', min_value: -BORNES.bonus, max_value: BORNES.bonus },
          { type: 3, name: 'avantage', description: 'Lancer deux D100', choices: [{ name: 'Avantage', value: 'avantage' }, { name: 'Désavantage', value: 'desavantage' }] },
          { type: 3, name: 'posture', description: 'La posture, pour ce seul jet',
            choices: [...posturesProposees(r).map((p) => ({ name: coupe(p.nom), value: p.id })), { name: 'Mode Hyper 100 %', value: 'cent' }, { name: 'Aucune', value: 'aucune' }] },
          { type: 4, name: 'critique', description: 'Réussite critique en plus (arme, tenaille, don actif…)', min_value: -BORNES.critique, max_value: BORNES.critique },
          { type: 4, name: OPTION_ECHEC, description: 'Échec critique en plus ou en moins (don actif, arme, sort…)', min_value: BORNES.echec_min, max_value: BORNES.echec_max },
          { type: 5, name: 'caché', description: 'Résultat visible de vous seul (MJ et Créateur)' },
        ],
      },
    ];
  }

  // ------------------------------------------------------------------------------------------------------------------------------------------------
  // Les appels à Discord
  // ------------------------------------------------------------------------------------------------------------------------------------------------

  async function appeler(methode, adresse, { corps, entetes = {} } = {}) {
    const rep = await appel(adresse, {
      method: methode,
      headers: { 'User-Agent': 'MaverickCenter (commandes)', ...(corps === undefined ? {} : { 'Content-Type': 'application/json' }), ...entetes },
      ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
      redirect: 'error',
      signal: AbortSignal.timeout(DELAI_DISCORD_MS),
    });
    const texte = await rep.text();
    let lu = null;
    try {
      lu = texte ? JSON.parse(texte) : null;
    } catch { /* corps illisible : le statut suffit */ }
    if (!rep.ok) throw new ErreurDAppel(rep.status, Number(lu?.retry_after) * 1000 || null);
    return lu;
  }

  // ------------------------------------------------------------------------------------------------------------------------------------------------
  // L'accord avec Discord : les commandes enregistrées suivent l'interrupteur
  // ------------------------------------------------------------------------------------------------------------------------------------------------

  async function accordDe(voulu, r) {
    let definies = [];
    if (voulu) {
      const db = base();
      if (!db) return; // la base n'est pas prête : la veille suivante recommence, rien n'est compté comme échec
      definies = definitions(regles(db));
    }
    const adresse = `${API_DISCORD}/applications/${application}/guilds/${r.serveur}/commands`;
    const entetes = { Authorization: `Bot ${r.jeton_du_bot}` };
    const liste = await appeler('GET', adresse, { entetes });
    if (!Array.isArray(liste)) throw new ErreurDAppel('liste illisible');
    applique = null; // à partir d'ici Discord peut changer : un échec en route laisse l'accord à refaire, dans un sens comme dans l'autre
    const nos = liste.filter((c) => NOMS.includes(c?.name));
    let enregistrees = 0;
    let retirees = 0;
    for (const d of definies) {
      const deja = nos.find((c) => c.name === d.name);
      if (deja && empreinte(deja) === empreinte(d)) continue;
      await appeler('POST', adresse, { entetes, corps: d });
      enregistrees += 1;
    }
    for (const c of nos) {
      if (definies.some((d) => d.name === c.name) || !/^\d{1,25}$/.test(String(c.id))) continue;
      await appeler('DELETE', `${adresse}/${c.id}`, { entetes });
      retirees += 1;
    }
    applique = voulu;
    panneNotee = null;
    if (enregistrees || retirees) journal?.(`commandes Discord : ${enregistrees} enregistrée(s), ${retirees} retirée(s)`);
  }

  /** Met Discord d'accord avec l'interrupteur, s'il a changé (ou après une connexion) ; un seul à la fois. Ne rejette jamais. */
  function accorder() {
    if (enCours) return enCours;
    let r;
    let voulu;
    try {
      r = reglage();
      voulu = ouvert();
    } catch (e) {
      journal?.(`commandes Discord : réglage illisible (${codeDe(e)})`);
      return Promise.resolve();
    }
    if (!application || !r?.jeton_du_bot || applique === voulu || horloge() < prochainEssai) return Promise.resolve();
    enCours = accordDe(voulu, r)
      .catch((e) => {
        prochainEssai = horloge() + Math.max(ATTENTE_APRES_ECHEC_MS, e?.attente ?? 0);
        const cause = codeDe(e);
        if (cause !== panneNotee) journal?.(`commandes Discord : enregistrement non fait (${cause}), nouvel essai toutes les 5 minutes`);
        panneNotee = cause;
      })
      .finally(() => { enCours = null; });
    return enCours;
  }

  // ------------------------------------------------------------------------------------------------------------------------------------------------
  // Les réponses
  // ------------------------------------------------------------------------------------------------------------------------------------------------

  async function repondre(d, type, data) {
    if (!/^\d{1,25}$/.test(String(d.id)) || typeof d.token !== 'string' || !d.token) return;
    try {
      await appeler('POST', `${API_DISCORD}/interactions/${d.id}/${encodeURIComponent(d.token)}/callback`, { corps: { type, data } });
    } catch (e) {
      journal?.(`commandes Discord : réponse non envoyée (${codeDe(e)})`);
    }
  }
  const message = (d, content, { prive = true, components, type = 4 } = {}) => repondre(d, type, {
    content, allowed_mentions: SANS_MENTION, ...(type === 4 ? { flags: prive ? PRIVE : SANS_APERCU } : {}), ...(components ? { components } : {}),
  });

  /** Ce que dit d'un personnage le menu de choix : « niveau 3 · Race · Classe ». */
  function resume(r, db, compte, id) {
    const fiche = lireFiche(db, id, appelantDe({ u: compte, n: null }));
    if (!fiche) return '';
    const classes = classesDe(r, fiche).map((c) => c.classe?.nom).filter(Boolean);
    return [`niveau ${niveauGlobal(r, fiche.xp)}`, trouver(r.races, fiche.race_id)?.nom, classes.join(', ')].filter(Boolean).join(' · ');
  }

  /** Les menus de choix : 25 personnages par menu, 5 menus au plus. */
  function menus(r, db, compte, liste) {
    const choisi = personnageChoisi(db, compte);
    const montres = liste.slice(0, OPTIONS_PAR_MENU * MENUS_PAR_MESSAGE);
    const lignes = [];
    for (let i = 0; i < montres.length; i += OPTIONS_PAR_MENU) {
      const options = montres.slice(i, i + OPTIONS_PAR_MENU).map((p) => {
        const description = resume(r, db, compte, p.id);
        return { label: coupe(lisible(p.nom) || 'Sans nom'), value: p.id, ...(description ? { description: coupe(description) } : {}), ...(p.id === choisi ? { default: true } : {}) };
      });
      lignes.push({ type: 1, components: [{ type: 3, custom_id: `${PREFIXE}${lignes.length}`, placeholder: 'Votre personnage', options }] });
    }
    return lignes;
  }

  const enTrop = (liste) => (liste.length > OPTIONS_PAR_MENU * MENUS_PAR_MESSAGE
    ? `\nSeuls les ${OPTIONS_PAR_MENU * MENUS_PAR_MESSAGE} premiers, par ordre alphabétique, sont proposés.` : '');

  /** Le compte et ses personnages ; sans l'un ou l'autre, la réponse privée qui le dit et null. */
  async function lesSiens(d, db) {
    const compte = compteDuDiscord(db, d.member?.user?.id ?? '');
    if (!compte) {
      await message(d, 'Connectez-vous d’abord une fois au site avec votre compte Discord, puis recommencez.');
      return null;
    }
    const liste = personnagesDuCompte(db, compte.id);
    if (!liste.length) {
      await message(d, 'Vous n’avez aucun personnage : créez-en un sur le site.');
      return null;
    }
    return { compte: compte.id, liste };
  }

  const demanderLeChoix = (d, db, { compte, liste }) => message(d, `Choisissez votre personnage : /${NOM_ROLL} lancera avec lui.${enTrop(liste)}`,
    { components: menus(regles(db), db, compte, liste) });

  async function choisir(d, db) {
    const siens = await lesSiens(d, db);
    if (!siens) return;
    const id = d.data?.values?.[0];
    const nonEnregistre = 'Le choix n’a pas pu être enregistré';
    if (gele()) return message(d, `${nonEnregistre} : le site est en cours de mise à jour. Réessayez dans un moment.`);
    const personnage = siens.liste.find((p) => p.id === id);
    let fait = false;
    try {
      fait = Boolean(personnage) && choisirPersonnage(db, siens.compte, id);
    } catch (e) {
      journal?.(`commandes Discord : choix non enregistré (${codeDe(e)})`);
    }
    if (!fait) return message(d, `${nonEnregistre}.`);
    return message(d, `**${echapper(personnage.nom) || 'Sans nom'}** est votre personnage. Lancez par exemple \`/${NOM_ROLL} magie\`.${enTrop(siens.liste)}`,
      { type: 7, components: menus(regles(db), db, siens.compte, siens.liste) });
  }

  const optionsDe = (data) => new Map((data?.options ?? []).map((o) => [o.name, o]));

  /** Un entier d'une option, dans ses bornes (0 sans l'option) ; null s'il n'en est pas un. */
  const entierDe = (o, max, min = -max) => {
    if (!o) return 0;
    return Number.isInteger(o.value) && o.value >= min && o.value <= max ? o.value : null;
  };

  async function lancer(d, db, niveau) {
    const options = optionsDe(d.data);
    const saisie = String(options.get('jet')?.value ?? '');
    const cache = options.get('caché')?.value === true;
    if (cache && !NIVEAUX_MJ.includes(niveau)) return message(d, 'Seuls un MJ ou un Créateur peuvent cacher un jet : les vôtres se font à découvert.');
    const publier = (lignes) => message(d, lignes.join('\n'), { prive: cache });

    if (estUneFormule(saisie)) {
      if (['bonus', 'avantage', 'posture', 'critique', OPTION_ECHEC].some((n) => options.has(n))) return message(d, 'Avec une formule de dés, seule l’option « caché » a un sens : retirez les autres.');
      const formule = lireFormule(saisie);
      if (formule.erreur) return message(d, formule.erreur);
      return publier(lignesDeLaFormule(formule, lancerFormule(formule, hasard)));
    }

    const r = regles(db);
    const trouvee = trouverCompetence(r.competences, saisie);
    if (trouvee.ambigu) {
      const noms = trouvee.ambigu.map((k) => k.nom);
      return message(d, `${noms.slice(0, -1).join(', ')} ou ${noms.at(-1)} ?`);
    }
    if (!trouvee.competence) return message(d, 'Compétence inconnue : choisissez-la dans la liste proposée, ou écrivez une formule comme 2D20+6.');
    const bonus = entierDe(options.get('bonus'), BORNES.bonus);
    const critique = entierDe(options.get('critique'), BORNES.critique);
    const echec = entierDe(options.get(OPTION_ECHEC), BORNES.echec_max, BORNES.echec_min);
    if (bonus === null || critique === null || echec === null) return message(d, 'Le bonus ou le critique écrit est hors des bornes.');
    const avantage = options.get('avantage')?.value ?? null;
    if (avantage !== null && avantage !== 'avantage' && avantage !== 'desavantage') return message(d, 'Choisissez « Avantage » ou « Désavantage ».');

    const siens = await lesSiens(d, db);
    if (!siens) return undefined;
    const id = personnageDuJet(db, siens.compte, siens.liste);
    // la fiche par lireFiche (droits), et à lui : jamais une fiche seulement visible
    const enBase = id && siens.liste.some((p) => p.id === id) ? lireFiche(db, id, appelantDe({ u: siens.compte, n: niveau })) : null;
    if (!enBase) return demanderLeChoix(d, db, siens);
    const posee = avecLaPosture(r, preparerLaFiche(r, enBase), options.get('posture')?.value);
    if (posee.erreur) return message(d, posee.erreur);
    const jet = preparerLeJet(r, posee.fiche, trouvee.competence.id, { bonus, critique, echec });
    if (jet.inutilisable) return message(d, refusDuJet(jet));
    return publier(lignesDuJet(enBase.nom ?? '', jet, lancerD100(hasard, avantage), avantage));
  }

  function proposer(d, db) {
    const saisie = String(optionsDe(d.data).get('jet')?.value ?? '');
    const liste = estUneFormule(saisie) ? [] : proposerCompetences(regles(db).competences, saisie);
    return repondre(d, 8, { choices: liste.map((k) => ({ name: coupe(k.nom), value: coupe(k.nom) })) });
  }

  async function traiter(d) {
    const r = reglage();
    if (!r || !d || String(d.guild_id) !== String(r.serveur)) return;
    // chaque site ne répond qu'à ses propres noms et à ses propres menus ; il se tait pour le reste (l'autre site écoute le même robot)
    if (d.type === 2 || d.type === 4) {
      if (!NOMS.includes(d.data?.name)) return;
    } else if (d.type === 3) {
      if (!String(d.data?.custom_id ?? '').startsWith(PREFIXE)) return;
    } else return;
    const refuser = (texte) => (d.type === 4 ? repondre(d, 8, { choices: [] }) : message(d, texte));
    if (!ouvert()) return void await refuser('Ces commandes sont fermées pour l’instant.');
    // le niveau d'après les rôles que Discord joint à l'interaction (R357 : un rang vaut à la seconde) ; le site de dev est fermé sous MJ (R310)
    const niveau = niveauDuMembre({ membre: d.member, roles: r.roles, maintenant: horloge() });
    if (edition && !NIVEAUX_MJ.includes(niveau)) return void await refuser('Les commandes d’essai sont réservées aux MJ et aux Créateurs.');
    const db = base();
    if (!db) return void await refuser('Le site redémarre : réessayez dans un instant.');
    if (d.type === 4) await proposer(d, db);
    else if (d.type === 3) await choisir(d, db);
    else if (d.data.name === NOM_ROLL) await lancer(d, db, niveau);
    else {
      const siens = await lesSiens(d, db);
      if (siens) await demanderLeChoix(d, db, siens);
    }
  }

  return {
    noms: Object.freeze([...NOMS]),
    /** À chaque connexion de la passerelle (READY) : l'application est connue, l'accord est refait. */
    pret(idApplication) {
      if (!/^\d{1,25}$/.test(String(idApplication ?? ''))) return Promise.resolve();
      application = String(idApplication);
      applique = null;
      return accorder();
    },
    /** La veille de la passerelle : l'accord n'est refait que si l'interrupteur a changé (ou après un échec, 5 minutes plus tard). */
    veiller: () => accorder(),
    /** Une interaction reçue (`d` de INTERACTION_CREATE). Ne rejette jamais. */
    async interaction(d) {
      try {
        await traiter(d);
      } catch (e) {
        journal?.(`commandes Discord : commande non traitée (${codeDe(e)})`);
        try {
          await (d?.type === 4 ? repondre(d, 8, { choices: [] }) : message(d, 'La commande n’a pas pu être traitée. Réessayez plus tard.'));
        } catch (e2) {
          journal?.(`commandes Discord : réponse non envoyée (${codeDe(e2)})`);
        }
      }
    },
  };
}
