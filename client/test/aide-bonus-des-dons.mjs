// Aide des tests des bonus chiffrés des dons (décision R502, migration 0198) : la table don_bonus est vide dans l'état d'import (le propriétaire remplit les
// dons par un lot sur le site de dev) ; un test qui lit ou calcule un bonus le pose lui-même dans sa copie, avec cette aide. Module sans test propre.
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const COLONNES = ['id', 'capacite_id', 'entree_id', 'race_don_id', 'cible', 'arme_famille_id', 'valeur', 'pas', 'niveaux', 'condition', 'arme_genre', 'posture_id', 'mesure', 'zone', 'type_degats_id'];

/** Pose dans `db` (une copie d'essai, ouverte en écriture) les seuls bonus donnés : [{ capacite_id | entree_id | race_don_id, cible, valeur, … }], numérotés de 1 à n. */
export function poserDesBonus(db, bonus) {
  db.exec('DELETE FROM don_bonus');
  const poser = db.prepare(`INSERT INTO don_bonus (${COLONNES.join(', ')}) VALUES (${COLONNES.map(() => '?').join(', ')})`);
  bonus.forEach((b, i) => poser.run(...COLONNES.map((c) => (c === 'id' ? i + 1 : b[c] ?? null))));
}

/** Les règles de la page (chargerReglesDeFiche) sur une copie de l'état d'import qui porte ces seuls bonus ; `prefixe` nomme le fichier temporaire de la copie. */
export function reglesAvecDesBonus(prefixe, bonus) {
  const copie = fichierTemporaire('regles-bonus-des-dons.db', prefixe);
  copyFileSync(cheminDImport(), copie);
  const ecriture = new DatabaseSync(copie);
  ecriture.exec('PRAGMA foreign_keys = ON');
  poserDesBonus(ecriture, bonus);
  ecriture.close();
  const lecture = new DatabaseSync(copie, { readOnly: true });
  try {
    return JSON.parse(JSON.stringify(chargerReglesDeFiche(lecture)));
  } finally {
    lecture.close();
  }
}
