// La biographie d'une fiche dans la base vivante (R476, migration 0196) : le texte (personnage.biographie) et ses images (personnage_biographie_image), qui ne
// voyagent pas dans le JSON de la fiche. Le format et les limites sont ceux de src/lib/biographie.mjs, partagés avec la page ; les droits sont vérifiés par
// l'appelant (serveur/fiches.mjs), et les écritures se font dans sa transaction.
import {
  IMAGE_DE_BIOGRAPHIE_MAX, IMAGES_EN_ATTENTE_MAX, controlerBiographie, normaliserBiographie, referencesDesImages,
} from '../src/lib/biographie.mjs';
import { dimensionsDuPortrait, empreinte, estUnPortrait, octetsDuPortrait } from '../src/lib/portrait.mjs';
import { retenirLesImagesDeBiographie } from './galerie-tags.mjs';

const aLaTable = (db) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'personnage_biographie_image'").get() !== undefined;

/** Les octets du début disent bien le format annoncé par la data URL (« webp », « jpeg » ou « png »). */
function formatReel(octets, type) {
  if (type === 'webp') return String.fromCharCode(...octets.slice(0, 4), ...octets.slice(8, 12)) === 'RIFFWEBP';
  if (type === 'jpeg') return octets[0] === 0xff && octets[1] === 0xd8;
  return octets[0] === 0x89 && octets[1] === 0x50 && octets[2] === 0x4e && octets[3] === 0x47;
}

/** Le refus d'une image reçue (message en français), ou null : les contrôles d'octets du portrait, et le poids de la biographie. */
export function refusDeLImage(image) {
  if (typeof image !== 'string') return 'une image est attendue : { "image": "data:image/…;base64,…" }';
  if (image.length > IMAGE_DE_BIOGRAPHIE_MAX) return `image trop lourde : ${image.length} caractères, au plus ${IMAGE_DE_BIOGRAPHIE_MAX}`;
  const type = /^data:image\/(webp|jpeg|png);base64,/.exec(image)?.[1];
  if (!type || !estUnPortrait(image)) return 'image refusée : WebP, JPEG ou PNG en base64 seulement';
  const octets = octetsDuPortrait(image, 65_536);
  if (!octets || !formatReel(octets, type) || !dimensionsDuPortrait(image)) return 'image illisible : ses octets ne sont pas ceux d’une image de ce format';
  return null;
}

/**
 * Range l'image (contrôlée par refusDeLImage) de la fiche `id` : la même image ne fait qu'une ligne. Rend `{ empreinte, nouvelle }`, ou `{ refus }` quand la
 * fiche en a déjà IMAGES_EN_ATTENTE_MAX (citées ou en attente). L'empreinte est calculée ici, jamais reçue.
 */
export function rangerLImage(db, id, image) {
  const e = empreinte(image);
  if (db.prepare('SELECT 1 FROM personnage_biographie_image WHERE personnage_id = ? AND empreinte = ?').get(id, e)) return { empreinte: e, nouvelle: false };
  const { n } = db.prepare('SELECT count(*) AS n FROM personnage_biographie_image WHERE personnage_id = ?').get(id);
  if (n >= IMAGES_EN_ATTENTE_MAX) {
    return { refus: `cette fiche a déjà ${IMAGES_EN_ATTENTE_MAX} images de biographie : enregistrez la fiche avant d’en ajouter une autre` };
  }
  db.prepare('INSERT INTO personnage_biographie_image (personnage_id, empreinte, image) VALUES (?, ?, ?)').run(id, e, image);
  return { empreinte: e, nouvelle: true };
}

/** La data URL de l'image `ref` de la fiche `id`, ou null. */
export function lireLImage(db, id, ref) {
  return aLaTable(db) ? db.prepare('SELECT image FROM personnage_biographie_image WHERE personnage_id = ? AND empreinte = ?').get(id, ref)?.image ?? null : null;
}

/**
 * Écrit la biographie reçue de la fiche `id` (null ou vide : effacée) si elle tient le format, les limites et ne cite que des images déposées pour elle.
 * Sinon rien n'est écrit (la précédente reste) et les problèmes sont rendus.
 */
export function ecrireLaBiographie(db, id, recue) {
  if (recue !== null && recue !== undefined && typeof recue !== 'string') return ['un texte est attendu'];
  const texte = normaliserBiographie(recue);
  const images = aLaTable(db) ? db.prepare('SELECT empreinte FROM personnage_biographie_image WHERE personnage_id = ?').all(id).map((l) => l.empreinte) : [];
  const { problemes } = controlerBiographie(texte, { images });
  if (problemes.length) return problemes;
  db.prepare('UPDATE personnage SET biographie = ? WHERE id = ?').run(texte, id);
  return [];
}

/** Après un enregistrement de la fiche `id` : les images que le texte en base ne cite pas sont effacées. */
export function purgerLesImages(db, id) {
  if (!aLaTable(db)) return;
  const texte = db.prepare('SELECT biographie FROM personnage WHERE id = ?').get(id)?.biographie ?? null;
  const citees = referencesDesImages(texte);
  retenirLesImagesDeBiographie(db, id, { sauf: citees }); // un prétiré : l'image reste « du site » sur les copies qui la gardent (R447)
  db.prepare('DELETE FROM personnage_biographie_image WHERE personnage_id = ? AND empreinte NOT IN (SELECT value FROM json_each(?))')
    .run(id, JSON.stringify(citees));
}
