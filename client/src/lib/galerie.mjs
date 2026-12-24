// La galerie des images (décisions R445 et suivantes) : le tag d'une image (qui l'a faite, artiste ou IA), ses liens, les bornes des illustrations et les
// images du code. Module pur, sans import : la page, les formulaires du tag et le service le lisent.

/** @typedef {{ genre: 'artiste' | 'ia', nom: string | null, proprietaire: string | null, liens: string[] }} Tag */

export const GENRES = ['artiste', 'ia'];

export const TEXTE_MAX = 200; // nom, propriétaire, titre
export const LIEN_MAX = 500;
export const LIENS_MAX = 20;
export const COTE_MAX = 1400;
export const COTE_VIGNETTE = 480;
export const CONTENU_MAX = 525_000; // octets : les CHECK de galerie_fichier
export const VIGNETTE_MAX = 100_000;
export const LONGUEUR_MAX_IMAGE = 690_000; // caractères de data URL : ce que la page vise
export const LONGUEUR_MAX_VIGNETTE = 130_000;

/** Le logo, un fichier de client/public/ (`test/galerie.test.mjs` vérifie ses dimensions). */
export const LOGO = {
  id: 'site:logo',
  titre: 'Logo de Maverick',
  fichier: 'logo.webp',
  largeur: 319,
  hauteur: 320,
  tag: { genre: 'artiste', nom: 'Jonathan Noyau', proprietaire: null, liens: ['https://www.legrog.org/biographies/jonathan-noyau'] },
};

/**
 * Les empreintes (lib/portrait.mjs) du logo enregistré comme portrait : l'image par défaut d'une fiche, pas une image à montrer (R480). Celle-ci est le logo
 * du classeur V15.2.2 d'origine (3021 × 3038), que l'import réduit à 772 × 777.
 */
export const EMPREINTES_DU_LOGO = new Set(['4c758cabc36cd272']);

/** Le tag des écus des magies. L'adresse du compte vient du service, jamais du code. */
export const TAG_DES_ECUS = { genre: 'ia', nom: 'Claude', proprietaire: 'Bravexier', liens: [] };
export const TEXTE_DU_LIEN_DES_ECUS = 'Compte Discord de Bravexier';

/** Le texte du badge. */
export const tagCourt = ({ genre, nom, proprietaire }) => (genre === 'ia'
  ? [nom, proprietaire].filter(Boolean).join(' · ') || 'IA inconnue'
  : nom || 'Artiste inconnu');

/** Le texte entier du tag. */
export function tagLong({ genre, nom, proprietaire }) {
  if (genre !== 'ia') return nom ? `Artiste : ${nom}` : 'Artiste inconnu';
  if (!nom && !proprietaire) return 'IA inconnue';
  return `IA ${nom || 'inconnue'}${proprietaire ? ` - ${proprietaire}` : ''}`;
}

/** Le tag d'une image dont aucun n'est écrit, selon son identifiant. Toujours une copie : le service y pose le lien des écus. */
export function tagParDefaut(id) {
  const connu = id === LOGO.id ? LOGO.tag : id.startsWith('site:ecu-') ? TAG_DES_ECUS : null;
  if (connu) return { ...connu, liens: [...connu.liens] };
  return { genre: id.startsWith('fiche:') ? 'ia' : 'artiste', nom: null, proprietaire: null, liens: [] };
}

/** Deux tags égaux (l'ordre des liens compte) : rien ne s'écrit alors. */
export function memeTag(a, b) {
  if (!a || !b) return !a && !b;
  return a.genre === b.genre && (a.nom ?? null) === (b.nom ?? null) && (a.proprietaire ?? null) === (b.proprietaire ?? null)
    && JSON.stringify(a.liens ?? []) === JSON.stringify(b.liens ?? []);
}

// Caractère de contrôle ou demi-caractère isolé : la base le refuse, ou relit autre chose que ce qui est écrit.
const ILLISIBLE = /[\p{Cc}\p{Cs}]/u;

/** L'adresse http ou https, son schéma en minuscules (la base distingue la casse), ou null. */
export function adresseValide(texte) {
  if (typeof texte !== 'string' || texte.length > LIEN_MAX || ILLISIBLE.test(texte) || !/^https?:\/\/\S+$/i.test(texte)) return null;
  try {
    if (!new URL(texte).hostname.includes('.')) return null;
  } catch {
    return null;
  }
  return texte.replace(/^https?/i, (schema) => schema.toLowerCase());
}

/** La saisie des liens, une adresse par ligne : les liens lus, et le premier défaut (avec le numéro de sa ligne) ou null. */
export function lireLesLiens(texte) {
  const liens = [];
  const lignes = String(texte ?? '').split('\n');
  for (let i = 0; i < lignes.length; i += 1) {
    const ligne = lignes[i].trim();
    if (!ligne) continue;
    if (ligne.length > LIEN_MAX) return { liens, erreur: `Ligne ${i + 1} : cette adresse dépasse ${LIEN_MAX} caractères.` };
    const adresse = adresseValide(ligne);
    if (!adresse) {
      const citee = ligne.length > 40 ? `${ligne.slice(0, 40)}…` : ligne;
      return { liens, erreur: `Ligne ${i + 1} : « ${citee} » n’est pas une adresse valide. Elle doit commencer par https://` };
    }
    if (liens.length === LIENS_MAX) return { liens, erreur: `${LIENS_MAX} adresses au plus.` };
    liens.push(adresse);
  }
  return { liens, erreur: null };
}

/** L'adresse telle qu'elle s'affiche : sans schéma, « www. » ni barre finale. */
export const adresseCourte = (url) => String(url).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/** Un tag reçu, rangé (textes rognés, vides à null), ou les raisons de le refuser. */
export function verifierLeTag(recu) {
  const problemes = [];
  const genre = GENRES.includes(recu?.genre) ? recu.genre : null;
  if (!genre) problemes.push('Dites qui a fait cette image : un artiste ou une IA.');
  const texte = (valeur, champ) => {
    if (valeur === null || valeur === undefined) return null;
    if (typeof valeur !== 'string' || valeur.trim().length > TEXTE_MAX) problemes.push(`${champ} : un texte de ${TEXTE_MAX} caractères au plus.`);
    else if (ILLISIBLE.test(valeur.trim())) problemes.push(`${champ} : un caractère n’est pas admis.`);
    else return valeur.trim() || null;
    return null;
  };
  const nom = texte(recu?.nom, 'Nom');
  const proprietaire = genre === 'artiste' ? null : texte(recu?.proprietaire, 'Propriétaire');
  const liens = [];
  const recus = Array.isArray(recu?.liens) ? recu.liens : recu?.liens == null ? [] : [recu.liens];
  if (recus.filter((l) => typeof l !== 'string' || l.trim()).length > LIENS_MAX) problemes.push(`Liens : ${LIENS_MAX} adresses au plus.`);
  else {
    recus.forEach((l, i) => {
      if (typeof l === 'string' && !l.trim()) return;
      const adresse = typeof l === 'string' ? adresseValide(l.trim()) : null;
      if (adresse) liens.push(adresse);
      else problemes.push(`Lien ${i + 1} : une adresse http ou https est attendue.`);
    });
  }
  return { tag: problemes.length ? null : { genre, nom, proprietaire, liens }, problemes };
}
