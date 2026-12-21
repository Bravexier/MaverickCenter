// Réglages d'une fiche sur sa page /fiche/ (R318, déplacés de la liste par R330) : « Visible par » à côté d'« Enregistrer » (Tous, MJ, Privé) et, pour
// une session Créateur sur un prétiré, « Ranger au compte » (R351). Module pur, importé par le navigateur et seulement par `scripts/fiche.mjs` : la liste /personnages/ a sa
// copie des libellés (`lib/personnages-liste.mjs#VISIBILITES`, pour l'œil de la colonne « Visibilité »), car deux scripts de page n'importent jamais le même
// module (skill site-version-portable) ; `test/personnages-fiches-de-joueur.test.mjs` vérifie qu'elles s'accordent. Le service reste juge de chaque droit.
import { phraseDeLaPorte } from './fiche-copie.mjs';

/** Les trois visibilités d'une fiche de joueur, dans l'ordre du menu (R330 : libellés sans parenthèses, « Tous », « MJ », « Privé »). */
export const VISIBILITES = Object.freeze([
  Object.freeze({ valeur: 'tous', libelle: 'Tous' }),
  Object.freeze({ valeur: 'mj', libelle: 'MJ' }),
  Object.freeze({ valeur: 'privee', libelle: 'Privé' }),
]);

const LIBELLES_DE_NIVEAU = Object.freeze({ observateur: 'Observateur', joueur: 'Joueur', mj: 'MJ', createur: 'Créateur' });

/**
 * La session peut-elle régler la visibilité de cette fiche ? Une fiche de joueur seulement (un prétiré est toujours visible de tous), à elle seule (`aMoi`,
 * de la réponse du service) : seul le joueur qui l'a créée la modifie, un Créateur non plus (R351). Le service reste juge.
 */
export const peutRegler = (nature, aMoi) => nature === 'joueur' && aMoi === true;

/**
 * Peut-on ranger la fiche au compte de quelqu'un ? Une session de niveau Créateur (R318 (4) ; `GET /api/utilisateurs/` et la route propriétaire), sur un
 * prétiré seulement : la fiche d'un joueur reste à celui qui l'a créée (R351). Sans `nature`, dit seulement si le niveau le permet (lire les comptes).
 */
export const peutRanger = (niveau, nature = 'pretire') => niveau === 'createur' && nature === 'pretire';

/**
 * Les options du menu « Visible par » pour cette session : les trois, dans l'ordre, avec `choisissable`. « MJ » n'est choisissable que d'une session MJ ou
 * Créateur (le service refuse sinon, 403) ; une fiche déjà en « mj » l'affiche quand même (non choisissable pour qui ne le peut pas), pour que le menu dise
 * la vérité. `visibilite` : celle en place (`selectionnee`).
 * @returns {{ valeur: string, libelle: string, choisissable: boolean, selectionnee: boolean }[]}
 */
export function optionsDeVisibilite(visibilite, niveau) {
  const peutMJ = niveau === 'mj' || niveau === 'createur';
  return VISIBILITES
    .filter((v) => v.valeur !== 'mj' || peutMJ || visibilite === 'mj')
    .map((v) => ({ ...v, choisissable: v.valeur !== 'mj' || peutMJ, selectionnee: v.valeur === visibilite }));
}

/**
 * Les comptes où l'on peut ranger la fiche (`GET /api/utilisateurs/` → `{ id, nom_affichage, niveau }`) : sans son propriétaire actuel
 * (`proprietaireId`), triés par nom d'affichage (sans tenir compte de la casse), puis par identifiant ; `libelle` ajoute le niveau.
 * @returns {{ id: string, nom: string, libelle: string }[]}
 */
export function comptesRangeables(utilisateurs, proprietaireId) {
  return (Array.isArray(utilisateurs) ? utilisateurs : [])
    .filter((u) => u && typeof u.id === 'string' && u.id !== proprietaireId)
    .map((u) => ({ id: u.id, nom: String(u.nom_affichage ?? u.id), libelle: `${u.nom_affichage ?? u.id} · ${LIBELLES_DE_NIVEAU[u.niveau] ?? u.niveau ?? ''}`.replace(/ · $/, '') }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}

/**
 * Le message d'un réglage qui n'a pas abouti. `action` : 'visibilite' ou 'proprietaire' ; `statut` : le code HTTP (null si le service n'a pas répondu) ;
 * `corps` : la réponse JSON (`erreur`, `acces`, `niveau_requis`). Dit toujours que rien n'a été changé.
 */
export function messageDuReglage(action, statut, corps = null) {
  const debut = action === 'proprietaire' ? 'La fiche n’a pas été rangée' : 'La visibilité n’a pas été changée';
  const service = typeof corps?.erreur === 'string' && corps.erreur ? ` (${corps.erreur})` : '';
  if (statut === null || statut === undefined) return `${debut} : le service ne répond pas.`;
  if (statut === 401) return `${debut} : votre session a expiré, reconnectez-vous.`;
  if (statut === 403) {
    return corps?.acces === 'niveau'
      ? `${debut} : ${phraseDeLaPorte(corps)}`
      : `${debut} : votre compte n’a pas le droit de faire ce changement${service}.`;
  }
  if (statut === 404) return `${debut} : la fiche n’existe plus ou n’est plus visible pour vous.`;
  if (statut === 400) return `${debut} : demande refusée${service}.`;
  return `${debut} : le service a répondu ${statut}${service}.`;
}

/** Les champs que le service règle hors d'« Enregistrer » (route visibilité, route propriétaire) et la version, qui en dépend. */
const CHAMPS_DES_REGLAGES = Object.freeze(['nature', 'proprietaire_id', 'visibilite', 'version']);

/**
 * Après un réglage, la fiche relue (`relue`) et celle que la page a chargée en dernier (`chargee`, telle que le service l'a rendue) ont-elles le même
 * contenu, hors des champs des réglages ? Si oui, personne d'autre ne l'a changée : la page peut reprendre la nouvelle version sans perdre une saisie en
 * cours. Sinon, l'enregistrement suivant sera refusé (409) et proposera de recharger, comme avant.
 */
export function memeContenuHorsReglages(chargee, relue) {
  if (!chargee || !relue) return false;
  const sans = (f) => JSON.stringify(Object.fromEntries(Object.entries(f).filter(([cle]) => !CHAMPS_DES_REGLAGES.includes(cle))));
  return sans(chargee) === sans(relue);
}

/** Le message d'un rangement réussi (les fiches de joueur de la liste suivent le compte). */
export const messageDeRangement = (nom, compte) => `« ${nom || 'La fiche'} » est rangée au compte de « ${compte} ».`;

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Partage à des membres de ses groupes (R423, service : `GET`/`PUT /api/personnages/<id>/partage/`, docs/serveur.md « Fiches de joueur »). Le propriétaire de
// la fiche ne la montre qu'à des membres d'un groupe où il est lui-même ; le service refuse (400) tout autre destinataire. Module pur, importé par `scripts/fiche.mjs`.
// ---------------------------------------------------------------------------------------------------------------------------------------------

/**
 * La zone de partage est-elle proposée ? Une fiche de joueur à soi seulement (`peutRegler` : ni un prétiré, ni une fiche détachée, ni la fiche d'un autre) et
 * une session connue (`niveau` : la version portable n'a ni compte ni groupe, le niveau n'y arrive jamais). Le service reste juge (R351).
 */
export const peutPartager = (nature, aMoi, niveau) => peutRegler(nature, aMoi) && typeof niveau === 'string' && niveau !== '';

/**
 * Les lignes (une case à cocher chacune) d'après la réponse de `GET …/partage/` : les `possibles` (membres d'un groupe du propriétaire), cochés s'ils sont déjà
 * destinataires, puis les destinataires qui ne sont plus dans un de ses groupes (`dans_un_groupe: false`), cochés et signalés `horsGroupe` : ils doivent être
 * décochés pour enregistrer (R423). Triées par nom (sans tenir compte de la casse), puis par identifiant. `aucunGroupe` : personne à qui montrer la fiche.
 * @returns {{ lignes: { id: string, nom: string, coche: boolean, horsGroupe: boolean }[], aucunGroupe: boolean }}
 */
export function lignesDuPartage(corps) {
  const lire = (liste) => (Array.isArray(liste) ? liste : []).filter((u) => u && typeof u.id === 'string');
  const destinataires = new Map(lire(corps?.destinataires).map((u) => [u.id, u]));
  const lignes = new Map();
  for (const u of lire(corps?.possibles)) lignes.set(u.id, { id: u.id, nom: String(u.nom_affichage ?? u.id), coche: destinataires.has(u.id), horsGroupe: false });
  for (const u of destinataires.values()) {
    if (!lignes.has(u.id)) lignes.set(u.id, { id: u.id, nom: String(u.nom_affichage ?? u.id), coche: true, horsGroupe: u.dans_un_groupe === false });
  }
  return {
    lignes: [...lignes.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }) || a.id.localeCompare(b.id)),
    aucunGroupe: lire(corps?.possibles).length === 0,
  };
}

/**
 * Les identifiants à envoyer (`PUT …/partage/ { utilisateurs }`) d'après les lignes et les cases cochées (`cochees` : ensemble d'identifiants), ou la raison qui
 * empêche d'enregistrer : un destinataire qui n'est plus dans un groupe du propriétaire reste coché (le service refuse, R423).
 * @returns {{ ok: true, utilisateurs: string[] } | { ok: false, bloquants: string[] }}
 */
export function partageAEnvoyer(lignes, cochees) {
  const ids = new Set(cochees);
  const bloquants = lignes.filter((l) => l.horsGroupe && ids.has(l.id)).map((l) => l.id);
  if (bloquants.length) return { ok: false, bloquants };
  return { ok: true, utilisateurs: lignes.filter((l) => ids.has(l.id)).map((l) => l.id) };
}

/** La phrase d'un partage impossible à enregistrer tant qu'un destinataire hors des groupes reste coché. */
export const MESSAGE_PARTAGE_HORS_GROUPE = 'Décochez les destinataires qui ne sont plus dans un de vos groupes pour enregistrer.';

/** La phrase qui dit qu'aucun groupe ne permet de partager : le partage se fait entre membres d'un groupe de jeu. */
export const MESSAGE_PARTAGE_SANS_GROUPE = 'Le partage se fait entre membres d’un groupe de jeu : aucun joueur de vos groupes ne peut voir cette fiche pour l’instant.';

/**
 * Le message d'un partage qui n'a pas abouti (`action` : 'lecture' ou 'ecriture'). `statut` : le code HTTP (null si le service ne répond pas), `corps` : la réponse
 * JSON. Dit toujours que rien n'a été changé.
 */
export function messageDuPartage(action, statut, corps = null) {
  const debut = action === 'lecture' ? 'Le partage n’a pas pu être lu' : 'Le partage n’a pas été changé';
  const service = typeof corps?.erreur === 'string' && corps.erreur ? ` (${corps.erreur})` : '';
  if (statut === null || statut === undefined) return `${debut} : le service ne répond pas.`;
  if (statut === 401) return `${debut} : votre session a expiré, reconnectez-vous.`;
  if (statut === 403) {
    return corps?.acces === 'niveau'
      ? `${debut} : ${phraseDeLaPorte(corps)}`
      : `${debut} : seul le propriétaire de la fiche règle son partage${service}.`;
  }
  if (statut === 404) return `${debut} : la fiche n’existe plus ou n’est plus visible pour vous.`;
  if (statut === 400) return `${debut} : demande refusée${service}.`;
  return `${debut} : le service a répondu ${statut}${service}.`;
}
