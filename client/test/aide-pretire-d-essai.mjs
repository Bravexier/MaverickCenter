// Un prétiré écrit dans la base vivante d'une instance du service d'essai, comme le ferait un Créateur (R355 : le service refuse la création d'un prétiré sans
// session de niveau Créateur, et ces essais n'ont pas de connexion Discord). Une seconde connexion à la même base, fermée aussitôt.
import { join } from 'node:path';
import { FICHIER_BASE, ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { enregistrerFiche } from '../serveur/fiches.mjs';

/** @returns {object} le prétiré créé (`personnage` de enregistrerFiche) dans la base de l'instance du dossier `dossier` */
export function poserUnPretire(dossier, fiche) {
  const db = ouvrirBaseVivante(join(dossier, FICHIER_BASE));
  try {
    return enregistrerFiche(db, fiche).personnage;
  } finally {
    db.close();
  }
}
