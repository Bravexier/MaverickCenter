// Les limites de demandes par minute (R359) : le service compte les demandes de chaque visiteur (son adresse) et refuse l'excès jusqu'à la fin de la minute
// (429, `Retry-After`, JSON comme les autres erreurs). Quatre classes, réglables sur la page Paramètres (serveur/parametres.mjs) :
//   - `connexion`      : GET/… /api/connexion/ (le départ vers Discord et son retour) ;
//   - `enregistrement` : POST, PUT, PATCH, DELETE sur /api/ (hors connexion) ;
//   - `lecture`        : GET, HEAD, OPTIONS sur /api/ (le service ne sert que /api/ ; les pages et fichiers statiques sont ceux de nginx), et le POST qui ne
//                        fait que lire un portrait de l'édition (le bestiaire en demande un par portrait d'une carte ouverte) ;
//   - `image`          : les images de la galerie (GET /api/galerie/<id>/image|vignette/) : une page en demande une centaine d'un coup.
// Fenêtre fixe d'une minute par (classe, adresse), en mémoire du processus (un seul processus Node) ; mémoire bornée (PLAFOND_D_ADRESSES : au-delà, les
// fenêtres échues partent, puis les plus anciennes).
// Exemptés : les demandes de la boucle locale (contrôles de santé lus DANS le conteneur : activation, bascule) et celles qui portent une clé valide (clé de
// lecture, clé de dépôt : la CI, l'extrait). Une session n'en exempte pas.
// L'adresse du visiteur n'est jamais lue dans la valeur la plus à gauche de X-Forwarded-For (le client la forge) : on compte les mandataires de confiance
// depuis la DROITE (Caddy puis nginx : 2, MAVERICK_MANDATAIRES). nginx est la connexion directe (`remoteAddress`) et ajoute l'adresse de Caddy à la fin ;
// Caddy y a posé celle du visiteur : chaîne = [...X-Forwarded-For, remoteAddress], visiteur = chaîne[longueur − 1 − mandataires].
// Node seulement (node:net), sans dépendance.
import { isIP } from 'node:net';
import { VALEURS_PAR_DEFAUT } from './parametres.mjs';

export const CLASSES = Object.freeze(['connexion', 'enregistrement', 'lecture', 'image']);
/** Le réglage de chaque classe (serveur/parametres.mjs). */
export const REGLAGE_DE_LA_CLASSE = Object.freeze({
  connexion: 'limite_connexions_par_minute',
  enregistrement: 'limite_enregistrements_par_minute',
  lecture: 'limite_lectures_par_minute',
  image: 'limite_images_par_minute',
});
const IMAGE_DE_LA_GALERIE = /^\/api\/galerie\/[^/]+\/(image|vignette)\/?$/;
const POST_QUI_LIT = /^\/api\/edition\/portrait\/?$/;
export const FENETRE_MS = 60_000;
export const PLAFOND_D_ADRESSES = 20_000;
export const MANDATAIRES_PAR_DEFAUT = 2;
export const MESSAGE = 'Trop de demandes : réessayez dans un instant.';

/** La classe d'une demande (méthode et chemin sans requête), ou null hors /api/ (rien à compter). */
export function classeDeLaDemande(methode, chemin) {
  const c = String(chemin ?? '');
  if (!c.startsWith('/api/')) return null;
  if (c.startsWith('/api/connexion/')) return 'connexion';
  const m = String(methode ?? 'GET').toUpperCase();
  if (m === 'GET' || m === 'HEAD') return IMAGE_DE_LA_GALERIE.test(c) ? 'image' : 'lecture';
  if (m === 'OPTIONS') return 'lecture';
  return m === 'POST' && POST_QUI_LIT.test(c) ? 'lecture' : 'enregistrement';
}

/** Une adresse IPv6 sans sa forme abrégée : 8 groupes. */
function developper(v6) {
  const [debut, fin = null] = v6.toLowerCase().split('::');
  const a = debut ? debut.split(':') : [];
  const b = fin === null ? [] : fin ? fin.split(':') : [];
  return fin === null ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
}

/** Une adresse normalisée pour le compte : IPv4 telle quelle (y compris `::ffff:a.b.c.d`) ; IPv6 réduite à son préfixe /64 (un visiteur en possède des milliards). */
export function cleDAdresse(brut) {
  let a = String(brut ?? '').trim();
  if (a.startsWith('[') && a.includes(']')) a = a.slice(1, a.indexOf(']'));
  a = a.replace(/%.*$/, '');
  const mappee = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(a);
  if (mappee) a = mappee[1];
  const v = isIP(a);
  if (v === 4) return a;
  if (v === 6) {
    const g = developper(a).map((x) => x.replace(/^0+(?=.)/, ''));
    return `${g.slice(0, 4).join(':')}::/64`;
  }
  return null;
}

/** Vrai pour la boucle locale (127.0.0.0/8, ::1, ::ffff:127.x) : la requête est partie du conteneur lui-même. */
export function estLocale(brut) {
  const a = String(brut ?? '').trim().toLowerCase();
  return a === '::1' || /^(::ffff:)?127\./.test(a);
}

/**
 * L'adresse du visiteur : `remoteAddress` est la connexion directe (le dernier mandataire) ; `x-forwarded-for` la chaîne que les mandataires ont tenue. `mandataires` :
 * le nombre de mandataires de confiance (Caddy et nginx : 2). Jamais la valeur de gauche, sauf une chaîne plus courte que prévu (accès direct à nginx, sans
 * Caddy : la valeur la plus à gauche est alors la seule). Une valeur qui n'est pas une adresse : la connexion directe.
 */
export function adresseDuVisiteur(entetes, remoteAddress, mandataires = MANDATAIRES_PAR_DEFAUT) {
  const brut = entetes?.['x-forwarded-for'];
  const liste = (Array.isArray(brut) ? brut.join(',') : String(brut ?? '')).split(',').map((s) => s.trim()).filter(Boolean);
  const chaine = [...liste, String(remoteAddress ?? '')];
  const rang = Math.max(0, chaine.length - 1 - Math.max(0, mandataires));
  return cleDAdresse(chaine[rang]) ?? cleDAdresse(remoteAddress);
}

/**
 * @param {{ parametres?: { valeur: Function }|null, acces?: { droit: Function }|null, mandataires?: number, maintenant?: () => number, plafond?: number }} o
 */
export function creerLimites({ parametres = null, acces = null, mandataires = null, maintenant = () => Date.now(), plafond = PLAFOND_D_ADRESSES } = {}) {
  const reglage = Number.parseInt(process.env.MAVERICK_MANDATAIRES ?? '', 10);
  const sauts = mandataires ?? (Number.isInteger(reglage) && reglage >= 0 ? reglage : MANDATAIRES_PAR_DEFAUT);
  const fenetres = new Map(); // `${classe}|${adresse}` → { debut, n, signalee }

  const limiteDe = (classe) => {
    const nom = REGLAGE_DE_LA_CLASSE[classe];
    const v = parametres?.valeur?.(nom) ?? VALEURS_PAR_DEFAUT[nom]; // sans paramètres posés (MAVERICK_PARAMETRES absent), les valeurs par défaut
    return Number.isInteger(v) && v > 0 ? v : null;
  };

  function faireDeLaPlace(t) {
    if (fenetres.size < plafond) return;
    for (const [k, f] of fenetres) if (t - f.debut >= FENETRE_MS) fenetres.delete(k);
    // toujours plein (beaucoup d'adresses dans la même minute) : les plus anciennes partent, un dixième à la fois
    let aSupprimer = fenetres.size - plafond + Math.ceil(plafond / 10);
    for (const k of fenetres.keys()) {
      if (aSupprimer-- <= 0) break;
      fenetres.delete(k);
    }
  }

  /**
   * Compte une demande. Rend null (passe) ou `{ classe, retry_apres, premiere }` : à refuser en 429 ; `premiere` : le premier refus de cette fenêtre (une ligne de journal).
   * @param {{ methode: string, chemin: string, entetes: object, adresse?: string|null }} d `adresse` : la connexion directe (`req.socket.remoteAddress`)
   */
  function compter({ methode, chemin, entetes = {}, adresse = null }) {
    const classe = classeDeLaDemande(methode, chemin);
    if (!classe || estLocale(adresse)) return null;
    const limite = limiteDe(classe);
    if (!limite) return null;
    let cle = null;
    try {
      cle = acces?.droit?.(entetes)?.cle ?? null;
    } catch {
      cle = null;
    }
    if (cle) return null;
    const visiteur = adresseDuVisiteur(entetes, adresse, sauts) ?? 'inconnue';
    const t = maintenant();
    const k = `${classe}|${visiteur}`;
    let f = fenetres.get(k);
    if (!f || t - f.debut >= FENETRE_MS) {
      if (!f) faireDeLaPlace(t);
      f = { debut: t, n: 0, signalee: false };
      fenetres.delete(k);
      fenetres.set(k, f);
    }
    f.n += 1;
    if (f.n <= limite) return null;
    const premiere = !f.signalee;
    f.signalee = true;
    return { classe, retry_apres: Math.max(1, Math.ceil((f.debut + FENETRE_MS - t) / 1000)), premiere };
  }

  return { compter, taille: () => fenetres.size };
}
