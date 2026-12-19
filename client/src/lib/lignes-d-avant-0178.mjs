// Les lots, traces du journal et lignes d'historique d'avant la migration 0178 (chantier 12 de la correction de la base, B5) qui citent une lecture ARCHIVÉE des effets
// du Mode Hyper (versions 'classeur_modes', 'magie_masque', 'fiche') sur `mode_hyper_effet` : ces 217 lectures sont dans `mode_hyper_lecture` (mêmes identifiants, qui
// commencent par leur version). La table et la clé sont traduites vers celles d'aujourd'hui : un lot passé reste rejouable et annulable (R291), comme avec
// lib/lignes-d-avant-0163.mjs. Les colonnes d'une ligne de `mode_hyper_effet` que la 0178 retire (`portee`, `magie2_id`, `commentaire`) sont ôtées par
// COLONNES_DE_CONTENU_RETIREES. Pur : aucune dépendance (skill site-version-portable).

const estUnObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Les versions de `mode_hyper_effet` que la 0178 a déplacées dans `mode_hyper_lecture` (lecture seule). */
export const VERSIONS_ARCHIVEES_0178 = Object.freeze(['classeur_modes', 'magie_masque', 'fiche']);

/** L'identifiant est celui d'une lecture archivée (« <version>:<cible>… ») : il se recompose, la version est son préfixe. */
export const estUneLectureArchivee = (id) => typeof id === 'string' && VERSIONS_ARCHIVEES_0178.some((v) => id.startsWith(`${v}:`));

/**
 * Une opération de lot, de journal ou d'historique ({ table | table_nom, cle, … }) à la forme d'aujourd'hui : la même, si elle ne cite pas une lecture
 * archivée de `mode_hyper_effet`, sinon sur `mode_hyper_lecture` (sa clé, `avant` et `apres` sont inchangés).
 */
export function operationDAvant0178(o) {
  if (!estUnObjet(o)) return o;
  const champ = 'table' in o ? 'table' : 'table_nom';
  if (o[champ] !== 'mode_hyper_effet') return o;
  const id = o.cle?.id ?? o.apres?.id ?? o.avant?.id;
  return estUneLectureArchivee(id) ? { ...o, [champ]: 'mode_hyper_lecture' } : o;
}

/**
 * Une ligne du journal ou de l'historique ({ table_nom, cle, … } : cle en texte JSON) à la forme d'aujourd'hui, telle quelle si elle ne cite pas une lecture archivée.
 */
export function ecritureDAvant0178(m) {
  if (!estUnObjet(m) || m.table_nom !== 'mode_hyper_effet') return m;
  let id = null;
  for (const t of [m.cle, m.apres, m.avant]) {
    try {
      id = t === null || t === undefined ? null : JSON.parse(t)?.id;
    } catch {
      id = null;
    }
    if (id) break;
  }
  return estUneLectureArchivee(id) ? { ...m, table_nom: 'mode_hyper_lecture' } : m;
}
