// Les lignes que le journal, l'historique et les lots déjà déposés citent sur les deux tables que la migration 0163 (chantier 9, PR 1) a fondues ailleurs,
// traduites vers la forme d'aujourd'hui : un lot passé reste rejouable et annulable (R291), comme avec lib/lignes-d-avant-0154.mjs. Pur : aucune dépendance
// (skill site-version-portable).
//   race_onglet   { race_id, onglet, sante_depart, … origine, source_ref }  ->  race { id, onglet, sante_depart, … } (mêmes noms de colonnes ; la provenance de
//                 l'onglet n'est pas reprise : race garde la sienne ; les copies de la fiche ne s'y trouvaient pas)
//   race_magie_onglet { race_id, magie_id, rang }  ->  race_magie { race_id, magie_id, rang_onglet } : poser la ligne = donner un rang à la case, la retirer =
//                 le remettre à NULL, changer son rang = changer rang_onglet (migration 0162). La case reste accessible : le CHECK de la colonne le veut ; une
//                 case qui ne l'est pas refuse l'écriture, qui devient un conflit.
// Limite : l'insertion d'un onglet seul (une race créée par un lot d'avant la 0163, dont les colonnes de fiche n'existent plus) est traduite en insertion de race
// sans ses colonnes de départ : elle n'est rejouable qu'avec la ligne de race déjà présente. Aucun lot du site de dev n'en porte (relevé du 2026-12-17).

const estUnObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Les tables que la 0163 a fondues : leur nom d'avant. */
export const TABLES_FONDUES_0163 = Object.freeze(['race_onglet', 'race_magie_onglet']);

/** La table citée est l'une de celles que la 0163 a fondues. */
export const estUneTableFondue0163 = (table) => TABLES_FONDUES_0163.includes(table);

const SANS_PROVENANCE = ['race_id', 'origine', 'source_ref'];
const sans = (l, colonnes) => (estUnObjet(l) ? Object.fromEntries(Object.entries(l).filter(([c]) => !colonnes.includes(c))) : l);
const enRang = (l) => (estUnObjet(l) && 'rang' in l ? { rang_onglet: l.rang } : estUnObjet(l) ? {} : l);

/**
 * Une opération de lot, de journal ou d'historique ({ table | table_nom, cle, operation, avant, apres, … }) à la forme d'aujourd'hui ; la même si elle ne cite
 * ni race_onglet ni race_magie_onglet.
 */
export function operationDAvant0163(o) {
  if (!estUnObjet(o)) return o;
  const champ = 'table' in o ? 'table' : 'table_nom';
  const table = o[champ];
  if (table === 'race_onglet') {
    const raceId = o.cle?.race_id ?? o.apres?.race_id ?? o.avant?.race_id;
    return { ...o, [champ]: 'race', cle: { id: raceId }, avant: sans(o.avant, SANS_PROVENANCE), apres: sans(o.apres, SANS_PROVENANCE) };
  }
  if (table === 'race_magie_onglet') {
    const cle = { race_id: o.cle?.race_id, magie_id: o.cle?.magie_id };
    const sortie = { ...o, [champ]: 'race_magie', cle, operation: 'modifier' };
    if (o.operation === 'inserer') return { ...sortie, avant: { rang_onglet: null }, apres: { rang_onglet: o.apres?.rang ?? null } };
    if (o.operation === 'supprimer') return { ...sortie, avant: { rang_onglet: o.avant?.rang ?? null }, apres: { rang_onglet: null } };
    return { ...sortie, avant: enRang(o.avant), apres: enRang(o.apres) };
  }
  return o;
}

/**
 * Une ligne du journal ou de l'historique à la forme d'aujourd'hui ({ table_nom, cle, operation, avant, apres } : cle, avant et apres en texte JSON), telle
 * quelle si elle ne cite pas une table fondue.
 */
export function ecritureDAvant0163(m) {
  if (!estUnObjet(m) || !estUneTableFondue0163(m.table_nom)) return m;
  const lire = (t) => (t === null || t === undefined ? t : JSON.parse(t));
  const ecrire = (v) => (v === null || v === undefined ? v : JSON.stringify(v));
  const o = operationDAvant0163({ table_nom: m.table_nom, cle: lire(m.cle), operation: m.operation, avant: lire(m.avant), apres: lire(m.apres) });
  return { ...m, table_nom: o.table_nom, cle: ecrire(o.cle), operation: o.operation, avant: ecrire(o.avant), apres: ecrire(o.apres) };
}

/** Les opérations d'un lot, chacune à la forme d'aujourd'hui. */
export const operationsDAvant0163 = (operations) => (Array.isArray(operations) ? operations.map(operationDAvant0163) : operations);
