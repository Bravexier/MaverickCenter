// Le tag du portrait sur la fiche (contrat C6, décision R447), sans DOM : importé par scripts/fiche.mjs seul. Le tag voyage à côté de la fiche, jamais dedans :
// ni sa forme ni sa version n'en dépendent. `portraitTag` : le tag montré, { …Tag, modifiable } ou null ; `tagDepose` : celui à envoyer, ou null.
import { memeTag } from './galerie.mjs';

const tagSeul = ({ genre, nom, proprietaire, liens }) => ({ genre, nom, proprietaire, liens });
const depose = (tag) => ({ portraitTag: { ...tagSeul(tag), modifiable: true }, tagDepose: tagSeul(tag) });

/** Ce que la boîte « Recadrer le portrait » demande en plus du cadrage (scripts/portrait.mjs#ouvrirRecadrage). */
export function optionsDeLaBoite({ neuve, portraitTag }) {
  if (neuve) return { tag: null };
  return portraitTag?.modifiable ? { tag: tagSeul(portraitTag) } : {};
}

/** Après la boîte validée. Sur une image en place, un tag inchangé n'est pas redéposé : le réenregistrer ne doit rien écrire. */
export function apresLaBoite({ neuve, tag, portraitTag, tagDepose }) {
  if (!tag || (!neuve && memeTag(tag, portraitTag))) return { portraitTag, tagDepose };
  return depose(tag);
}

/** Le corps d'un enregistrement, avec `portrait_tag` à sa racine quand il y a un portrait et un tag à déposer. */
export function corpsAvecLeTag(corps, { portrait, tagDepose }) {
  return portrait && tagDepose ? { ...corps, portrait_tag: tagDepose } : corps;
}

/** Après l'import d'un classeur (`portrait` : lib/fiche-tableur-import.mjs#portraitDeLImport). Le portrait gardé dans une nouvelle fiche emporte son tag. */
export function apresLImport({ portrait, cible, portraitTag, tagDepose, tag }) {
  if (portrait === 'image') return depose(tag);
  if (portrait === 'aucun') return { portraitTag: null, tagDepose: null };
  if (cible !== 'creer') return { portraitTag, tagDepose };
  return { portraitTag, tagDepose: portraitTag ? tagSeul(portraitTag) : null };
}
