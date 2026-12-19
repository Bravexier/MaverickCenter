// Écrire une trace dans l'historique d'un test (migration 0180) : l'en-tête du lot (historique_lot), puis la ligne (historique_modification). Une seule fonction pour
// tous les tests, pour qu'aucun ne recopie la forme des deux tables.

const json = (v) => (v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v));

/**
 * Pose la ligne `rang` du lot `lot` (son en-tête est écrit la première fois, `INSERT OR IGNORE` ensuite : le premier en-tête l'emporte).
 * `cle`, `avant`, `apres` : objets (ou déjà du JSON). Sans `rang` : le suivant du lot.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ lot: string, rang?: number, faitLe?: string, resume?: string, version?: string | null, nature?: string, decision?: string | null,
 *   table: string, cle: object | string, operation: string, avant?: object | string | null, apres?: object | string | null }} t
 */
export function ecrireUneTrace(db, { lot, rang, faitLe = '2026-12-01T10:00:00Z', resume = 'Essai', version = null, nature = 'saisie', decision = null, table, cle, operation, avant = null, apres = null }) {
  db.prepare('INSERT OR IGNORE INTO historique_lot (lot_id, fait_le, resume, nature, decision, version) VALUES (?, ?, ?, ?, ?, ?)').run(lot, faitLe, resume, nature, decision, version);
  const n = rang ?? db.prepare('SELECT coalesce(max(rang), 0) + 1 AS n FROM historique_modification WHERE lot_id = ?').get(lot).n;
  db.prepare('INSERT INTO historique_modification (lot_id, rang, table_nom, cle, operation, avant, apres) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(lot, n, table, json(cle), operation, json(avant), json(apres));
  return n;
}

/** Retire un lot de l'historique : ses lignes, puis son en-tête. */
export function retirerUnLot(db, lot) {
  db.prepare('DELETE FROM historique_modification WHERE lot_id = ?').run(lot);
  db.prepare('DELETE FROM historique_lot WHERE lot_id = ?').run(lot);
}
