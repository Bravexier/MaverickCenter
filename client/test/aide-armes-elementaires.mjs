// Aide des tests des armes élémentaires (décision R401, migration 0165) : les 42 armes du tableau ne sont pas dans l'état d'import (le propriétaire les dépose
// par un lot sur le site de dev) ; un test qui lit ou calcule une arme élémentaire les pose lui-même dans sa copie, avec cette aide. Module sans test propre.
//
// poserDesArmesElementaires(db) : 3 armes par magie (les 14 magies sauf le Potentiel Illimité, R160 ; R401 « 3 armes élémentaires par magie »), chacune issue
// d'UNE arme de base de la base, de types d'arme différents (arme de mêlée, arc, arbalète, pugilat, bombe…) ; ce sont des lignes d'ESSAI (ids « essai »),
// jamais du lore. Les trois formes que le tableau a : sans portée écrite ni type de dégâts écrit (rang 1, deux mains), portée écrite et deux types (rang 2),
// capacité active, capacité d'action. Rend les lignes posées : [{ id, arme_id, magie_id, ordre, ... }].
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

/** La magie qui n'a aucune arme élémentaire (décision R160). */
export const MAGIE_SANS_ARME = 'magies/potentiel-illimite';

/**
 * @param {import('node:sqlite').DatabaseSync} db  une copie d'essai, ouverte en écriture
 * @returns {{ id: string, arme_id: string, magie_id: string, nom: string, deux_mains: number, bonus_degats: number, portee_min: number | null, portee_max: number | null,
 *   types: string[], capacite_mode: string, ordre: number }[]}
 */
export function poserDesArmesElementaires(db) {
  const types = db.prepare(`SELECT a.type_id FROM arme a JOIN arme_famille f ON f.id = a.famille_id WHERE f.maitrisable = 1 GROUP BY a.type_id
    ORDER BY min(f.ordre), min(a.ordre)`).all().map((r) => r.type_id);
  const premiereArme = db.prepare('SELECT a.id FROM arme a JOIN arme_famille f ON f.id = a.famille_id WHERE a.type_id = ? AND f.maitrisable = 1 ORDER BY f.ordre, a.ordre LIMIT 1');
  const magies = db.prepare('SELECT id FROM magie WHERE id <> ? ORDER BY ordre').all(MAGIE_SANS_ARME).map((r) => r.id);
  const poser = db.prepare(`INSERT INTO arme_elementaire (id, arme_id, magie_id, nom, deux_mains, bonus_degats, portee_min, portee_max, effet_brut, capacite_nom,
    capacite_mode, capacite_texte, ordre) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const degats = db.prepare('INSERT INTO arme_elementaire_degats (arme_elementaire_id, type_degats) VALUES (?, ?)');
  // le jeu d'essai remplace celui du contenu : les tests comptent et rangent exactement les armes posées ici
  retirerDesArmes(db, db.prepare('SELECT id FROM arme_elementaire').all().map((r) => r.id));
  const lignes = [];
  magies.forEach((magie, m) => {
    for (let k = 0; k < 3; k += 1) {
      const type = types[(m * 3 + k) % types.length];
      const arme = premiereArme.get(type).id;
      const ordre = m * 3 + k + 1;
      const id = `ressources/pieces-elementaires#arme-elementaire:essai-${ordre}`;
      const physiques = k === 0 ? ['frappe'] : k === 1 ? ['estoc', 'taille'] : [];
      const ligne = {
        id, arme_id: arme, magie_id: magie, nom: `Arme d’essai ${ordre}`, deux_mains: k === 2 ? 1 : 0, bonus_degats: 6 + k, portee_min: k === 1 ? 2 : null, portee_max: k === 1 ? 9 : null,
        types: physiques, capacite_mode: ['passif', 'actif', 'action'][k], ordre,
      };
      poser.run(id, arme, magie, ligne.nom, ligne.deux_mains, ligne.bonus_degats, ligne.portee_min, ligne.portee_max,
        `Dégâts ${physiques.join('/') || 'frappe'}, +${ligne.bonus_degats} dégâts`, `Capacité ${ordre}`, ligne.capacite_mode, `Texte de la capacité ${ordre}`, ordre);
      for (const t of physiques) degats.run(id, t);
      lignes.push(ligne);
    }
  });
  return lignes;
}

/** Retire de la copie les armes élémentaires données (et ce qui les cite) : la base du site de dev en reçoit (R401), alors que ces tests posent les leurs. */
function retirerDesArmes(db, ids) {
  for (const id of ids) {
    db.prepare('DELETE FROM personnage_arme WHERE arme_elementaire_id = ?').run(id);
    db.prepare('DELETE FROM arme_elementaire_degats WHERE arme_elementaire_id = ?').run(id);
    db.prepare('DELETE FROM arme_elementaire WHERE id = ?').run(id);
  }
}

/** Libère le couple (magie, arme de base), unique dans arme_elementaire. */
function libererLeCouple(db, magie_id, arme_id) {
  retirerDesArmes(db, db.prepare('SELECT id FROM arme_elementaire WHERE magie_id = ? AND arme_id = ?').all(magie_id, arme_id).map((r) => r.id));
}

let compteur = 0;

/**
 * Pose UNE arme élémentaire d'essai issue de l'arme de base `arme_id` pour la magie `magie_id` (un test qui veut une arme précise : un arc, une dague…).
 * `portee` : [min, max] écrite par le tableau (sinon celle de l'arme de base) ; `types` : les types physiques écrits ; `capacite` : [nom, mode, texte] ou null.
 * Rend { id, nom, ... }.
 */
export function poserUneArmeElementaire(db, { arme_id, magie_id, nom = null, bonus_degats = 8, portee = null, types = [], deux_mains = 0, capacite = ['Capacité d’essai', 'passif', 'Texte de la capacité d’essai'], ordre = null, effet = null }) {
  compteur += 1;
  libererLeCouple(db, magie_id, arme_id);
  const rang = ordre ?? (db.prepare('SELECT COALESCE(max(ordre), 0) + 1 AS n FROM arme_elementaire').get().n);
  const id = `ressources/pieces-elementaires#arme-elementaire:essai-${compteur}`;
  const ligne = { id, nom: nom ?? `Arme d’essai ${compteur}`, arme_id, magie_id, deux_mains, bonus_degats, portee_min: portee?.[0] ?? null, portee_max: portee?.[1] ?? null, types, capacite_mode: capacite?.[1] ?? null, ordre: rang };
  db.prepare(`INSERT INTO arme_elementaire (id, arme_id, magie_id, nom, deux_mains, bonus_degats, portee_min, portee_max, effet_brut, capacite_nom, capacite_mode, capacite_texte, ordre)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, arme_id, magie_id, ligne.nom, deux_mains, bonus_degats, ligne.portee_min, ligne.portee_max,
    effet ?? `Dégâts ${types.join('/') || 'frappe'}, +${bonus_degats} dégâts`, capacite?.[0] ?? null, capacite?.[1] ?? null, capacite?.[2] ?? null, rang);
  for (const t of types) db.prepare('INSERT INTO arme_elementaire_degats (arme_elementaire_id, type_degats) VALUES (?, ?)').run(id, t);
  return ligne;
}

/** Ouvre `chemin` en écriture, y pose les armes élémentaires d'essai, le ferme ; rend les lignes posées (à passer à `copieDEssai(dossier, poserDesArmesElementaires)`). */
export function avecDesArmesElementaires(chemin) {
  const db = new DatabaseSync(chemin);
  try {
    return poserDesArmesElementaires(db);
  } finally {
    db.close();
  }
}

/**
 * Les règles de la page (chargerReglesDeFiche) sur une copie de l'état d'import qui porte les armes élémentaires que `poser(db)` y met (avec
 * poserDesArmesElementaires ou poserUneArmeElementaire) ; `prefixe` nomme le fichier temporaire de la copie.
 */
export function reglesAvecArmesElementaires(prefixe, poser) {
  const copie = fichierTemporaire('regles-armes-elementaires.db', prefixe);
  copyFileSync(cheminDImport(), copie);
  const ecriture = new DatabaseSync(copie);
  ecriture.exec('PRAGMA foreign_keys = ON');
  const posees = poser(ecriture);
  ecriture.close();
  const lecture = new DatabaseSync(copie, { readOnly: true });
  try {
    return { regles: JSON.parse(JSON.stringify(chargerReglesDeFiche(lecture))), posees };
  } finally {
    lecture.close();
  }
}
