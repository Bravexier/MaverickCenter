// Le dessin d'un objet légendaire sur sa fiche : l'image de la galerie que la fiche désigne (`objet_legendaire.illustration`), sa légende et son texte de
// remplacement. Pur, sans DOM ; importé côté navigateur par le seul scripts/objets-illustration.mjs.
import { tagLong } from './galerie.mjs';

/** L'image `id` parmi celles de GET /api/galerie/, ou null : absente, retirée ou floutée, elle ne se montre pas. */
export const imageDuDessin = (images, id) => {
  const image = images?.find((i) => i.id === id);
  return image && !image.floutee && !image.retiree && image.empreinte ? image : null;
};

/** « Dessin d’Aela », « Dessin de … » ; une image par IA ou d'un artiste inconnu porte le texte de son tag. */
export function legendeDuDessin(tag) {
  if (tag?.genre !== 'artiste' || !tag.nom) return tagLong(tag ?? { genre: 'artiste' });
  // élision devant une voyelle, accentuée ou non
  const voyelle = /^[aeiouœæ]/i.test(tag.nom.normalize('NFD'));
  return `Dessin ${voyelle ? 'd’' : 'de '}${tag.nom}`;
}

/** Le texte de remplacement : le titre de l'image (à défaut, le nom de l'objet) et sa légende. */
export const altDuDessin = (image, nom) => `${image.titre || nom}, ${legendeDuDessin(image.tag)}`;
