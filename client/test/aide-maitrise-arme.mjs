// Aide des tests du service sur les sources de maîtrise d'arme (décisions R148 à R151, R154 ; migrations 0076 et 0167) : les tables maitrise_arme_part,
// maitrise_arme_part_liste et capacite_nm_gagne d'une base, la vue v_maitrise_arme_part_famille (les familles proposées), et ce que le lecteur de
// lib/maitrise-arme.mjs rejoué sur toute la base en tire (comme test/maitrise-arme-sources.test.mjs#relire). test/serveur-edition-maitrises.test.mjs et
// test/serveur-edition-conflits-maitrises.test.mjs les comparent après chaque écriture. Une part se compare sans son `id` (attribué par le service), sous sa
// source (`source_id`, calculée de ses parents).
import assert from 'node:assert/strict';
import { idDeSourceDeClasse, lireDon, lireLigneDeClasse, nmGagnesDuDon, regleDesOptions } from '../src/lib/maitrise-arme.mjs';

const q = (base, sql, ...p) => base.prepare(sql).all(...p).map((l) => ({ ...l }));

/** L'identifiant de la source d'une ligne de maitrise_arme_part (le don, ou `<classe>#maitrise-arme:<rang>`), calculé de ses parents. */
export const sourceDe = (l) => l.capacite_id ?? idDeSourceDeClasse(l.classe_id, l.classe_rang);
const SOURCE_SQL = "coalesce(m.capacite_id, m.classe_id || '#maitrise-arme:' || m.classe_rang)";

/**
 * Les tables des sources de `base`, et ce que le lecteur rejoué sur toute la base en tire : { tables, lecteur } ({ parts, options, liste, nm } chacun, triés).
 * `options` : les familles proposées par chaque part à choisir (la vue v_maitrise_arme_part_famille pour les tables, les options lues pour le lecteur) ;
 * `liste` : les lignes de maitrise_arme_part_liste (celles de la règle `liste` du lecteur) ; `parts` : sans `id`, avec `source_id`.
 */
export function sourcesEtLecteur(base) {
  const familles = q(base, 'SELECT id, nom, nom_lecture, maitrisable, categorie FROM arme_famille ORDER BY ordre');
  const parts = [];
  const options = [];
  const liste = [];
  const ajouter = (origine, lu) => {
    const source_id = sourceDe(origine);
    for (const p of lu?.parts ?? []) {
      const regle = p.genre === 'choix' ? regleDesOptions(p.options, familles) : null;
      parts.push({
        source_id, rang: p.rang, ...origine, genre: p.genre, points: p.points, arme_famille_id: p.famille, limite_famille: p.limite, sauf_arme_famille_id: p.sauf ?? null,
        choix_base: regle?.base ?? null, choix_sauf_arme_famille_id: regle?.sauf ?? null,
      });
      for (const id of p.options) options.push({ source_id, rang: p.rang, arme_famille_id: id });
      for (const id of regle?.liste ?? []) liste.push({ source_id, rang: p.rang, arme_famille_id: id });
    }
  };
  for (const l of q(base, 'SELECT * FROM classe_maitrise_arme')) ajouter({ capacite_id: null, classe_id: l.classe_id, classe_rang: l.rang }, lireLigneDeClasse(l, familles));
  const dons = q(base, 'SELECT id, effet FROM capacite');
  for (const d of dons) ajouter({ capacite_id: d.id, classe_id: null, classe_rang: null }, lireDon(d.effet, familles));
  const ordre = (a, b) => (a.source_id < b.source_id ? -1 : a.source_id > b.source_id ? 1 : a.rang - b.rang || String(a.arme_famille_id).localeCompare(String(b.arme_famille_id)));
  return {
    tables: {
      parts: q(base, 'SELECT * FROM maitrise_arme_part').map(({ id: _id, ...l }) => ({ source_id: sourceDe(l), ...l })).sort(ordre),
      options: q(base, `SELECT ${SOURCE_SQL} AS source_id, m.rang, o.arme_famille_id FROM v_maitrise_arme_part_famille o JOIN maitrise_arme_part m ON m.id = o.part_id`).sort(ordre),
      liste: q(base, `SELECT ${SOURCE_SQL} AS source_id, m.rang, l.arme_famille_id FROM maitrise_arme_part_liste l JOIN maitrise_arme_part m ON m.id = l.part_id`).sort(ordre),
      nm: q(base, 'SELECT capacite_id, nm FROM capacite_nm_gagne ORDER BY capacite_id'),
    },
    lecteur: {
      parts: parts.sort(ordre),
      options: options.sort(ordre),
      liste: liste.sort(ordre),
      nm: dons.map((d) => ({ capacite_id: d.id, nm: nmGagnesDuDon(d.effet) })).filter((d) => d.nm > 0).sort((a, b) => (a.capacite_id < b.capacite_id ? -1 : 1)),
    },
  };
}

/** Les tables des sources de `base` sont celles du lecteur rejoué sur toute la base. */
export function sourcesJustes(base, message) {
  const { tables, lecteur } = sourcesEtLecteur(base);
  assert.deepEqual(tables, lecteur, message);
}
