// Les lots, traces du journal et lignes d'historique d'avant la migration 0170 qui écrivent `type_brut` ou `alignement_brut` d'une espèce de monstre (les colonnes
// n'existent plus : le type et l'alignement sont des clés vers `monstre_type` et `alignement`, l'écriture d'origine n'est gardée que si elle diffère du nom) sont lus
// dans la forme d'aujourd'hui, jamais refusés (R291). Une écriture dont la clé n'est pas encore au vocabulaire le crée d'abord (`creations`).
import { colonnesDeLEcriture, VOCABULAIRES_DU_BESTIAIRE } from './vocabulaires-du-bestiaire.mjs';

const estUnObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Le `nom` du vocabulaire `genre` pour une clé, ou null (table absente comprise : une base d'avant la 0170). */
export function nomDuVocabulaire(db, genre, cle) {
  try {
    return db.prepare(`SELECT nom FROM ${VOCABULAIRES_DU_BESTIAIRE[genre].table} WHERE id = ?`).get(cle)?.nom ?? null;
  } catch {
    return null;
  }
}

/**
 * Une ligne de `monstre_espece` dont `type_brut` / `alignement_brut` sont remplacés par `type_id` / `type_ecriture` (et alignement) ; `creations` reçoit
 * { genre, id, nom } pour chaque clé que le vocabulaire n'a pas encore. Telle quelle (même objet) si la ligne n'en nomme aucun.
 */
export function ligneDEspeceDAujourdhui(db, ligne, creations = []) {
  if (!estUnObjet(ligne)) return ligne;
  const brutes = Object.values(VOCABULAIRES_DU_BESTIAIRE).filter((v) => v.brut in ligne);
  if (!brutes.length) return ligne;
  const sortie = Object.fromEntries(Object.entries(ligne).filter(([c]) => !brutes.some((v) => v.brut === c)));
  for (const [genre, v] of Object.entries(VOCABULAIRES_DU_BESTIAIRE)) {
    if (!(v.brut in ligne)) continue;
    const cols = colonnesDeLEcriture(genre, ligne[v.brut], (cle) => nomDuVocabulaire(db, genre, cle));
    Object.assign(sortie, cols);
    if (cols[v.id] !== null && nomDuVocabulaire(db, genre, cols[v.id]) === null && !creations.some((c) => c.genre === genre && c.id === cols[v.id])) {
      creations.push({ genre, id: cols[v.id], nom: String(ligne[v.brut]).trim() });
    }
  }
  return sortie;
}

const lire = (t) => (t === null || t === undefined ? t : JSON.parse(t));
const ecrire = (v) => (v === null || v === undefined ? v : JSON.stringify(v));

/**
 * Une écriture du journal ou de l'historique ({ table_nom, cle, operation, avant, apres } en texte JSON) à la forme d'aujourd'hui : celle d'une espèce qui nomme
 * `type_brut` ou `alignement_brut` se lit sur `type_id`, `type_ecriture`, `alignement_id`, `alignement_ecriture`. Une clé absente du vocabulaire le crée d'abord :
 * la tête devient l'ajout au vocabulaire et `suite` (même lot, même rang) porte la modification de l'espèce (lib/lignes-d-avant-0166.mjs#ecritureDAvant0166 : même
 * mécanisme). Telle quelle dans tous les autres cas.
 */
export function ecritureDAvant0170(db, m) {
  if (!estUnObjet(m) || m.table_nom !== 'monstre_espece' || !['modifier', 'inserer'].includes(m.operation)) return m;
  const avant = lire(m.avant);
  const apres = lire(m.apres);
  if (![avant, apres].some((l) => estUnObjet(l) && Object.values(VOCABULAIRES_DU_BESTIAIRE).some((v) => v.brut in l))) return m;
  const creations = [];
  const traduite = { ...m, avant: ecrire(ligneDEspeceDAujourdhui(db, avant)), apres: ecrire(ligneDEspeceDAujourdhui(db, apres, creations)) };
  if (!creations.length) return traduite;
  const [premiere, ...autres] = creations;
  const ajout = (c) => ({ ...m, table_nom: VOCABULAIRES_DU_BESTIAIRE[c.genre].table, cle: ecrire({ id: c.id }), operation: 'inserer', avant: null, apres: ecrire({ id: c.id, nom: c.nom }) });
  return { ...ajout(premiere), suite: [...autres.map((c) => ({ ...ajout(c), suite: true })), { ...traduite, suite: true }] };
}
