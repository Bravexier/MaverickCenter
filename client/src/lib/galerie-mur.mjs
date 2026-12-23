// Le mur de la galerie (décision R454) : filtres, comptes, rangées, et les textes d'une image (provenance, suppression, R449). Module pur : la page
// (scripts/galeries.mjs) les pose dans le DOM. `Image` : ce que rend le service (GET /api/galerie/).
import { TEXTE_MAX, tagCourt, tagLong } from './galerie.mjs';

export const PROVENANCES = Object.freeze([['pretire', 'Personnages prétirés'], ['personnage', 'Fiches de personnage'], ['bestiaire', 'Bestiaire'], ['ecu', 'Écus des magies'], ['illustration', 'Illustrations'], ['site', 'Le site']]);
/** `provenance` 'retirees' : les images retirées, elles seules ; toute autre valeur ne montre jamais une retirée. */
export const FILTRES_VIDES = Object.freeze({ genre: '', nom: null, provenance: '', texte: '' });

const sansAccent = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const cleDuNom = ({ tag }) => `${tag.genre}|${tagCourt(tag)}`;
/** Les lieux d'une image : sa provenance, et le bestiaire si un monstre la porte (R457). */
const lieux = (image) => [image.provenance, ...(image.monstres.length ? ['bestiaire'] : [])];

/** L'image passe-t-elle les filtres ? `sauf` : les filtres à ne pas regarder. */
function passe(image, filtres, sauf = []) {
  const { genre, nom, provenance, texte } = filtres;
  if (provenance === 'retirees' ? !image.retiree : image.retiree || (provenance && !lieux(image).includes(provenance))) return false;
  if (!sauf.includes('genre') && genre && image.tag.genre !== genre) return false;
  if (!sauf.includes('nom') && nom && cleDuNom(image) !== nom) return false;
  const libelles = PROVENANCES.filter(([valeur]) => lieux(image).includes(valeur)).map(([, libelle]) => libelle);
  return !texte || sansAccent([image.titre ?? '', tagLong(image.tag), ...libelles, ...image.monstres].join('\n')).includes(sansAccent(texte.trim()));
}

export const filtrer = (images, filtres) => images.filter((i) => passe(i, filtres));

/** Les nombres des boutons « Toutes », « Artistes », « IA » : changer de genre efface aussi le nom, ni l'un ni l'autre ne compte ici. */
export function comptesParGenre(images, filtres) {
  const la = images.filter((i) => passe(i, filtres, ['genre', 'nom']));
  return { '': la.length, artiste: la.filter((i) => i.tag.genre === 'artiste').length, ia: la.filter((i) => i.tag.genre === 'ia').length };
}

/** Les noms proposés : du plus au moins fréquent, les inconnus à la fin. */
export function nomsDuFiltre(images, filtres) {
  const noms = new Map();
  for (const image of images) {
    if (!passe(image, filtres, ['nom'])) continue;
    const cle = cleDuNom(image);
    const la = noms.get(cle) ?? { cle, tag: image.tag, n: 0 };
    la.n += 1;
    noms.set(cle, la);
  }
  const inconnu = ({ tag }) => (tag.nom || tag.proprietaire ? 0 : 1);
  return [...noms.values()].sort((a, b) => inconnu(a) - inconnu(b) || b.n - a.n);
}

const images = (n) => `${n} image${n > 1 ? 's' : ''}`;
export const texteDuCompte = (n, total) => (n === total ? images(n) : `${images(n)} sur ${total}`);

/** Les tailles d'un mur en rangées de même hauteur : chaque ligne pleine remplit la largeur, la dernière garde la hauteur visée. */
export function rangees(rapports, largeur, ecart) {
  const visee = largeur < 480 ? 165 : largeur < 760 ? 200 : 235;
  const tailles = [];
  let rang = [];
  let somme = 0;
  const poser = (hauteur) => {
    for (const r of rang) tailles.push({ largeur: Math.floor(r * hauteur * 10) / 10, hauteur: Math.round(hauteur) });
    rang = [];
    somme = 0;
  };
  for (const rapport of rapports) {
    const r = Math.min(2, Math.max(0.55, rapport));
    rang.push(r);
    somme += r;
    const libre = largeur - ecart * (rang.length - 1);
    if (somme * visee >= libre) poser(libre / somme);
  }
  poser(visee);
  return tailles;
}

/** Le titre que donne un nom de fichier ; '' pour un nom d'appareil (IMG_2022, unknown…). */
export function titreDuFichier(nom) {
  const titre = String(nom).replace(/\.[a-z0-9]+$/i, '').replace(/_+/g, ' ').trim();
  return /^(img|image|unknown|sans titre|rn image|dsc|screenshot|capture|\d{6,})/i.test(titre) ? '' : titre.slice(0, TEXTE_MAX).trim();
}

/** Les espèces du bestiaire (GET /api/galerie/monstres/) dont le nom, ou celui d'une carte, porte `texte`. */
export const filtrerLesEspeces = (especes, texte) => especes.filter((e) => [e, ...e.cartes].some(({ nom }) => sansAccent(nom).includes(sansAccent(texte.trim()))));
/** L'espèce que dit le titre d'une image : son nom, ou celui d'une de ses cartes. */
export const especeDuTitre = (especes, titre) => especes.find((e) => titre && [e, ...e.cartes].some(({ nom }) => sansAccent(nom) === sansAccent(titre.trim())));

const nomDe = (image) => image.de?.nom ?? image.titre;

export function texteDeLaProvenance(image) {
  switch (image.provenance) {
    case 'pretire': return `Portrait de ${nomDe(image)}, prétiré`;
    case 'personnage': return image.a_moi ? 'Portrait de votre personnage' : `Portrait de ${nomDe(image)}`;
    case 'bestiaire': return 'Bestiaire'; // ses monstres se lisent à part
    case 'ecu': return 'Écus des magies';
    case 'site': return 'Logo du site';
    default: return 'Illustration';
  }
}

const autresFiches = (n) => (n === 1 ? 'd’une autre fiche' : `de ${n} autres fiches`);

/** Une illustration qu'aucun monstre ne porte : la supprimer l'efface toujours. */
export const neSertNullePart = (image) => image.provenance === 'illustration' && !image.monstres.length;

/** Ce qui porte l'image, pour les phrases de la suppression ; null pour une image qui ne sert nulle part. `totale.efface` compte la fiche ou la carte de `de`. */
export function ouElleSert(image) {
  const { provenance, monstres } = image;
  if (neSertNullePart(image)) return null;
  if (provenance === 'ecu' || provenance === 'site') return 'les pages du site';
  const efface = image.totale?.efface;
  const fiche = image.a_moi ? 'la fiche de personnage' : `la fiche de ${nomDe(image)}`;
  const carte = monstres.length > 1 ? `${monstres.length} cartes du bestiaire` : `la carte « ${monstres[0]} » du bestiaire`;
  if (provenance === 'bestiaire' || provenance === 'illustration') {
    const n = efface?.fiches ?? 0;
    return n ? `${carte} et ${n === 1 ? 'd’une fiche de personnage' : `de ${n} fiches de personnage`}` : carte;
  }
  if (!efface) return fiche;
  if (!efface.fiches) return efface.bestiaire ? carte : fiche;
  const morceaux = [fiche, ...(efface.fiches > 1 ? [autresFiches(efface.fiches - 1)] : []), ...(efface.bestiaire ? ['du bestiaire'] : [])];
  return morceaux.length === 1 ? fiche : `${morceaux.slice(0, -1).join(', ')} et ${morceaux.at(-1)}`;
}

/** Ce qui garde l'image après une suppression totale. */
function ceQuiReste(reste) {
  if (!reste || (!reste.fiches && !reste.bestiaire)) return '';
  const fiches = reste.fiches ? `sur ${reste.fiches} autre${reste.fiches > 1 ? 's' : ''} fiche${reste.fiches > 1 ? 's' : ''}` : '';
  return ` Elle restera ${[fiches, reste.bestiaire ? 'au bestiaire' : ''].filter(Boolean).join(' et ')}.`;
}

/** Pourquoi un geste est grisé : la suppression totale, ou l'ajout au bestiaire (`floutee`, R457). */
export const RAISONS = Object.freeze({
  production: 'Le bestiaire ne se modifie que sur le site de dev.',
  code: 'Cette image fait partie du site lui-même : elle ne se supprime pas d’ici.',
  sans_joueur: 'Cette fiche n’a plus de joueur : personne ne peut la modifier.',
  floutee: 'Image floutée : elle ne va pas au bestiaire, qui la montrerait en clair.',
});

/** Les phrases de la boîte : case vide (`simple`), case cochée (`totale`, null si impossible) et la raison d'une case grisée. */
export function phrasesDeLaSuppression(image) {
  if (neSertNullePart(image)) {
    const seule = 'Cette image n’est utilisée nulle part ailleurs : elle sera effacée du site.';
    return { simple: seule, totale: seule, raison: null };
  }
  const ou = ouElleSert(image);
  const possible = Boolean(image.totale?.possible);
  return {
    simple: `Elle restera sur ${ou}.`,
    totale: possible ? `Elle disparaîtra aussi de ${ou}. C’est définitif.${ceQuiReste(image.totale.reste)}` : null,
    raison: possible ? null : RAISONS[image.totale?.raison] ?? null,
  };
}
