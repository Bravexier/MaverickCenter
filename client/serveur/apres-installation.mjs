// Après chaque installation sur le site de dev (décision R348, qui remplace R297 (2)) : le service, relancé par l'installation avec son nouveau code, refait lui-même
// ce que faisaient les boutons « Tout recalculer » et « Préparer l'ancrage » de la page Mise à jour, retirés : d'abord le recalcul (serveur/edition-lots.mjs#recalculerTout :
// les pages que le code d'aujourd'hui calcule autrement), puis l'ancrage (serveur/edition-ancrage-lots.mjs#lancerLAncrage, R309 : un mot-clé pour chaque page, sort et
// type de sort qui n'en a pas). Une seule fois par version : le fichier `apres-installation.json` du dossier de la base retient la dernière version traitée.
// Les lots passent par le même chemin qu'un dépôt (R291) : appliqués aussitôt quand la clé de dépôt est posée (`acces.depotDirectPose`), sinon déposés en
// proposition, qui attend son clic. Un verrou de décision n'est jamais ouvert (R297 (3)). Ce qui n'a pas pu aller au bout (base absente, gel des écritures, panne)
// n'est pas retenu : le prochain démarrage recommence. Un refus de lot, lui, est un résultat : relancer le redéposerait à l'identique.

import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ErreurEdition } from './edition.mjs';
import { recalculerTout } from './edition-lots.mjs';
import { lancerLAncrage, MOTIF_DU_GEL } from './edition-ancrage-lots.mjs';

/** Le fichier, dans le dossier de la base, qui retient la dernière version traitée. */
export const FICHIER_APRES_INSTALLATION = 'apres-installation.json';
/** Délai entre l'ouverture du service et le travail : le service sert d'abord, l'essai dans l'ombre et l'atelier démarrent sans lui. */
export const DELAI_APRES_INSTALLATION_MS = 60_000;
/** L'origine écrite dans le bilan d'un lot appliqué par ce travail (`bilan.application.par`). */
export const PAR_L_INSTALLATION = 'installation';

/** La dernière version traitée (null : jamais, ou fichier illisible). */
export function derniereVersionTraitee(dossier) {
  try {
    const v = JSON.parse(readFileSync(join(dossier, FICHIER_APRES_INSTALLATION), 'utf8'))?.version;
    return typeof v === 'string' ? v : null;
  } catch {
    return null;
  }
}

/** Lance l'ancrage et attend sa fin : `{ resultat, erreur }` comme `etatDeLAncrage`. Un ancrage qui tourne déjà (lancé à la main par l'API) rend une erreur 409. */
function ancrerEtAttendre(ancrer, base, options) {
  return new Promise((fin) => {
    try {
      ancrer(base, options, ({ resultat, erreur }) => fin({ resultat, erreur }));
    } catch (e) {
      fin({ resultat: null, erreur: e instanceof ErreurEdition ? { statut: e.statut, message: e.message } : { statut: 500, message: e?.message ?? String(e) } });
    }
  });
}

/**
 * @param {object} o
 * @param {string} o.dossier le dossier de la base vivante (le fichier de suivi y est écrit)
 * @param {() => import('node:sqlite').DatabaseSync | null} o.base
 * @param {string} o.version la version du service livré
 * @param {(message: string) => void} o.journal
 * @param {{ depotDirectPose?: () => boolean } | null} [o.acces] la porte du site de dev : la clé de dépôt posée, les lots s'appliquent aussitôt
 * @param {{ refus: (methode: string, chemin: string) => unknown } | null} [o.gel] le gel des écritures (serveur/gel.mjs) : posé, rien ne se fait
 * @param {() => boolean} [o.source] la base est-elle la base source (lot 8) : l'ancrage s'ouvre alors aux tables hors édition, comme par la route
 * @param {number} [o.delai] entre `demarrer` et le travail, en ms (0 : aucun passage programmé, les tests appellent `passer`)
 * @param {Function} [o.recalculer] remplace `recalculerTout` (tests) ; @param {Function} [o.ancrer] remplace `lancerLAncrage` (tests)
 * @param {Record<string, unknown>} [o.options] options de plus pour le recalcul et l'ancrage (`enArrierePlan: false` dans les tests)
 */
export function creerApresInstallation({ dossier, base, version, journal, acces = null, gel = null, source = () => false, delai = DELAI_APRES_INSTALLATION_MS,
  recalculer = recalculerTout, ancrer = lancerLAncrage, options = {} }) {
  let minuterie = null;
  let enCours = null;
  let arrete = false;

  /** Écrit la version traitée et ce qui a été fait (renommage : un arrêt au milieu ne laisse jamais un fichier tronqué). */
  function retenir(bilan) {
    const fichier = join(dossier, FICHIER_APRES_INSTALLATION);
    writeFileSync(`${fichier}.tmp`, `${JSON.stringify({ version, fait_le: new Date().toISOString(), ...bilan }, null, 2)}\n`);
    renameSync(`${fichier}.tmp`, fichier);
  }

  async function travailler() {
    if (derniereVersionTraitee(dossier) === version) return { fait: false, raison: 'deja_fait' };
    if (!base()) {
      journal('après installation : base indisponible, recalcul et ancrage remis au prochain démarrage');
      return { fait: false, raison: 'base' };
    }
    const gelee = () => Boolean(gel?.refus?.('POST', '/api/edition/lots/ancrage/'));
    if (gelee()) {
      journal('après installation : écritures gelées, recalcul et ancrage remis au prochain démarrage');
      return { fait: false, raison: 'gel' };
    }
    const direct = Boolean(acces?.depotDirectPose?.());
    const par = direct ? PAR_L_INSTALLATION : null;
    const comment = direct ? 'appliqué aussitôt' : 'déposé en proposition (clé de dépôt non posée)';

    let recalcul;
    try {
      const r = await recalculer(base, { ...options, ...(par ? { par } : {}) });
      recalcul = { ecarts: r.recalcul?.ecarts ?? 0, pages_examinees: r.recalcul?.pages_examinees ?? 0, lot: r.lot?.id ?? null, etat: r.lot?.etat ?? null };
      journal(r.lot ? `après installation : recalcul ${comment} (${r.lot.id}, ${recalcul.ecarts} page(s) sur ${recalcul.pages_examinees})`
        : `après installation : recalcul sans écart (${recalcul.pages_examinees} page(s) examinée(s))`);
    } catch (e) {
      // un lot refusé par l'essai (409) est un résultat ; toute autre erreur (base absente, panne) remet le travail au prochain démarrage
      if (!(e instanceof ErreurEdition) || e.statut !== 409) {
        journal(`après installation : recalcul en échec (${e?.statut ?? 'panne'}) : ${e?.message ?? e} ; remis au prochain démarrage`);
        return { fait: false, raison: 'recalcul' };
      }
      recalcul = { refus: e.message };
      journal(`après installation : recalcul refusé : ${e.message}`);
    }

    const { resultat, erreur } = await ancrerEtAttendre(ancrer, base, {
      ...options, ...(par ? { par } : {}), controle: source() ? { ouvertHorsEdition: true } : {}, gelee,
    });
    if (erreur) {
      journal(`après installation : ancrage en échec (${erreur.statut}) : ${erreur.message} ; remis au prochain démarrage`);
      return { fait: false, raison: 'ancrage', recalcul };
    }
    const ancrage = { lots: resultat.lots.length, a_trancher: resultat.a_trancher.length, ecartees: resultat.ecartees.length, arret: resultat.arret };
    journal(`après installation : ancrage, ${ancrage.lots} lot(s) ${direct ? 'appliqué(s)' : 'proposé(s)'}${resultat.arret ? `, arrêt sur « ${resultat.arret.titre} » : ${resultat.arret.motif}` : ''}, ${ancrage.a_trancher} à trancher`);
    if (resultat.arret?.motif === MOTIF_DU_GEL) return { fait: false, raison: 'gel', recalcul, ancrage };
    retenir({ recalcul, ancrage });
    return { fait: true, recalcul, ancrage };
  }

  /** Un passage : jamais deux à la fois, jamais d'exception (le journal dit la panne). */
  function passer() {
    if (!enCours) {
      enCours = travailler().catch((e) => {
        journal(`après installation : panne : ${e?.message ?? e} ; remis au prochain démarrage`);
        return { fait: false, raison: 'panne' };
      }).finally(() => { enCours = null; });
    }
    return enCours;
  }

  return {
    passer,
    /** Programme le passage `delai` ms après l'ouverture du service (rien si `delai` vaut 0, ou si cette version est déjà traitée). */
    demarrer() {
      if (arrete || !delai || derniereVersionTraitee(dossier) === version) return;
      minuterie = setTimeout(() => { minuterie = null; passer(); }, delai);
      minuterie.unref?.();
    },
    /** Retire le passage programmé ; un passage en cours va au bout (un lot est atomique). */
    arreter() {
      arrete = true;
      if (minuterie) clearTimeout(minuterie);
      minuterie = null;
      return enCours ?? Promise.resolve(null);
    },
  };
}
