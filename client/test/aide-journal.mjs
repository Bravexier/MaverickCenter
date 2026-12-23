// Le journal d'édition d'une base vivante, exporté et rechargé dans une autre par des requêtes directes (tables `modification_lot` et `modification`) : ce que le
// service faisait pour « Copier vers le dépôt » et le rapatriement, retirés au lot 12. Les tests de la restauration (serveur/edition-journal.mjs#rejouer, après une
// livraison qui refait la base vivante) s'en servent pour fabriquer un journal en attente dans une base neuve, sans passer par le service ni par `preparerBaseVivante`.
//   journalExporte(db, { etats })   { format: 'maverick-edition/1', lots: [{ id, fait_le, page_id, resume, nature, decision, modifications: [{ rang, table, cle, operation,
//                                   avant, apres, etat, detail, apercu }] }] } : les modifications « en_attente » et « integree » (défaut), hors des lots déjà dans
//                                   historique_modification pour les « intégrées » ; les lots sans modification retenue sont omis.
//   chargerJournal(db, journal)     insère chaque lot et ses modifications, état « en_attente » ; un lot déjà présent est ignoré ; rend le nombre de modifications écrites.
import { ErreurJournal, natureDuLot } from '../serveur/edition-journal.mjs';

export function journalExporte(db, { etats = ['en_attente', 'integree'] } = {}) {
  const lots = db.prepare('SELECT * FROM modification_lot l ORDER BY l.fait_le, l.id').all();
  const mods = db.prepare('SELECT * FROM modification ORDER BY lot_id, rang').all();
  const historique = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'historique_modification'").get();
  const livres = new Set(historique ? db.prepare('SELECT DISTINCT lot_id FROM historique_modification').all().map((h) => h.lot_id) : []);
  const parLot = new Map(lots.map((l) => [l.id, { ...l, ...natureDuLot(l), modifications: [] }]));
  for (const m of mods) {
    if (!etats.includes(m.etat)) continue;
    if (m.etat === 'integree' && livres.has(m.lot_id)) continue; // lot déjà dans les règles
    parLot.get(m.lot_id).modifications.push({
      rang: m.rang,
      table: m.table_nom,
      cle: JSON.parse(m.cle),
      operation: m.operation,
      avant: m.avant === null ? null : JSON.parse(m.avant),
      apres: m.apres === null ? null : JSON.parse(m.apres),
      etat: m.etat,
      detail: m.detail,
      apercu: m.apercu === null ? null : JSON.parse(m.apercu),
    });
  }
  return { format: 'maverick-edition/1', lots: [...parLot.values()].filter((l) => l.modifications.length) };
}

export function chargerJournal(db, journal) {
  if (journal?.format !== 'maverick-edition/1') throw new ErreurJournal('journal illisible (format « maverick-edition/1 » attendu)');
  const lot = db.prepare('INSERT OR IGNORE INTO modification_lot (id, fait_le, auteur_id, page_id, resume, nature, decision) VALUES (?, ?, NULL, ?, ?, ?, ?)');
  const mod = db.prepare(
    "INSERT OR IGNORE INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat, detail, apercu) VALUES (?, ?, ?, ?, ?, ?, ?, 'en_attente', NULL, ?)",
  );
  let n = 0;
  for (const l of journal.lots ?? []) {
    const { nature, decision } = natureDuLot(l);
    lot.run(l.id, l.fait_le, l.page_id ?? null, l.resume, nature, decision);
    for (const m of l.modifications ?? []) {
      mod.run(l.id, m.rang, m.table, JSON.stringify(m.cle), m.operation, m.avant === null ? null : JSON.stringify(m.avant), m.apres === null ? null : JSON.stringify(m.apres),
        m.apercu ? JSON.stringify(m.apercu) : null);
      n += 1;
    }
  }
  return n;
}
