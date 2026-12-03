// Les liens que portent les pages, relus dans leur texte (`page.corps_md`) : la table `lien` et ses candidats ont été retirées de la base (migration 0139,
// décision R326), mais les contrôles de cohérence des liens que portaient les tests se gardent, refaits ici sur le texte avec le code du site (le calcul que
// scripts/db-derive.mjs faisait avant la 0139) :
//   - chaque `[[cible|texte]]` (il n'en reste que sur les pages d'exemple), résolu comme le site (lib/wikilinks.mjs : buildIndex, extractLinks, resolve) ;
//   - chaque balise du glossaire dont le mot-clé a une adresse qui mène à une page (lib/adresses-db.mjs#pageDeLAdresse) : `cible` = la clé du mot-clé,
//     `ancre` = le texte affiché, `etat` = 'resolu'.
// Lit la base qu'on lui donne (node:sqlite), n'écrit rien.
import { buildIndex, extractLinks, resolve } from '../src/lib/wikilinks.mjs';
import { lireBalises, motCleDeLaRef, texteDeLaBalise, vocabulaireDesMotsCles } from '../src/lib/mots-cles-balises.mjs';
import { motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { indexDesAdresses, pageDeLAdresse } from '../src/lib/adresses-db.mjs';

/**
 * Tous les liens des pages de `db` (ou des seules `pages` si elles sont données), dans l'ordre des pages puis du texte :
 * `{ page_id, position, cible, ancre, etat ('resolu' | 'introuvable' | 'ambigu'), cible_page_id, candidats: [page_id] }`.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ pages?: string[] }} [o]
 */
export function liensDesPages(db, { pages = null } = {}) {
  const lignes = db.prepare('SELECT id, type, slug, titre, corps_md FROM page ORDER BY id').all();
  const aliasParPage = new Map();
  for (const r of db.prepare('SELECT page_id, texte FROM alias ORDER BY page_id, ordre').all()) (aliasParPage.get(r.page_id) ?? aliasParPage.set(r.page_id, []).get(r.page_id)).push(r.texte);
  const index = buildIndex(lignes.map((p) => ({ id: p.id, type: p.type, slug: p.slug, title: p.titre, aliases: aliasParPage.get(p.id) ?? [] })));
  const motsCles = motsClesDeLaBase(db);
  const vocabulaire = vocabulaireDesMotsCles(motsCles);
  const adresses = indexDesAdresses(db, { exemples: true });
  const pageDuMotCle = new Map(motsCles.filter((m) => m.url).map((m) => [m.id, pageDeLAdresse(adresses, m.url)]));
  const liens = [];
  for (const p of lignes) {
    if (pages && !pages.includes(p.id)) continue;
    const wiki = extractLinks(p.corps_md);
    wiki.forEach(({ target, label }, position) => {
      const r = resolve(index, target);
      const etat = r?.entry ? 'resolu' : r?.ambiguous ? 'ambigu' : 'introuvable';
      liens.push({ page_id: p.id, position, cible: target, ancre: label, etat, cible_page_id: r?.entry?.id ?? null, candidats: (r?.ambiguous ?? []).map((c) => c.id) });
    });
    let position = wiki.length;
    for (const b of lireBalises(p.corps_md, { markdown: true })) {
      const m = motCleDeLaRef(vocabulaire, b.ref);
      const cible = m ? pageDuMotCle.get(m.id) ?? null : null;
      if (!cible) continue;
      liens.push({ page_id: p.id, position, cible: m.cle, ancre: texteDeLaBalise(b, vocabulaire, { definitions: false }), etat: 'resolu', cible_page_id: cible, candidats: [] });
      position += 1;
    }
  }
  return liens;
}

/** Les liens non résolus (introuvables ou ambigus) des pages `pages` (toutes si omis) : `{ page_id, cible, etat }`. */
export const liensCassesDesPages = (db, pages = null) => liensDesPages(db, { pages }).filter((l) => l.etat !== 'resolu').map(({ page_id, cible, etat }) => ({ page_id, cible, etat }));

/** Les pages qui citent la page `id` par un lien résolu ou par un candidat d'un lien ambigu, sans elle-même, triées. */
export const pagesQuiLient = (db, id) => [...new Set(liensDesPages(db)
  .filter((l) => l.page_id !== id && ((l.etat === 'resolu' && l.cible_page_id === id) || l.candidats.includes(id))).map((l) => l.page_id))].sort();
