// Aide de test : rafraîchit les corps dérivés d'une COPIE d'un extrait migré (une migration qui déplace un fait, 0166, laisse le corps enregistré d'une page en
// retard sur ce que le code en dérive ; en service, le recalcul R348 le rattrape après l'installation, par un lot annulable). Jamais appelée par le service.
import { TYPES_DE_PAGES_RECALCULEES } from '../serveur/edition-lots.mjs';
import { colonneDerivee, recalculerLesPages } from '../serveur/edition.mjs';

/** Refait le corps des pages des TYPES_DE_PAGES_RECALCULEES de `db` (une copie) ; rend { pages, illisibles }. */
export function rafraichirLesCorpsDerives(db) {
  const ids = db.prepare('SELECT id FROM page ORDER BY id').all().map((p) => p.id)
    .filter((id) => TYPES_DE_PAGES_RECALCULEES.includes(id.slice(0, id.indexOf('/'))) && colonneDerivee('page', { id }, 'corps_md'));
  const marques = ids.map((id) => ({ table: 'page', cle: { id }, operation: 'modifier', avant: { corps_md: null }, apres: { corps_md: null } }));
  return recalculerLesPages(db, marques);
}
