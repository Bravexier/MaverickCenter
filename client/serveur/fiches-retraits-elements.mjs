// Fiches de personnage et règles supprimées avec leur page (décision R424, M2 ; suite de R42 et R52 : docs/serveur.md, « Fiches de personnage (R42) ») :
// une race, une ethnie, une classe, une magie, un accessoire, un matériau, une amélioration, une armure ou une arme élémentaire que les règles perdent est
// RETIRÉ des fiches qui l'ont, avec une note datée à la fin de leurs notes (comme un don : serveur/fiches-retraits.mjs), au lieu de bloquer. Ce qui lève le
// « non tranché » de R42 pour la race, la classe et la magie. Deux voies, la même logique :
//   - le site de dev (retirerLesElementsDesFiches) : les éléments que la suppression d'une page emporte (serveur/edition-suppression-page.mjs), AVANT leur
//     suppression (leurs noms se lisent encore, les clés étrangères sont contrôlées) ;
//   - la reconstruction de la base vivante (retirerLesElementsManquants) : les éléments absents des nouvelles règles, noms lus dans l'ancienne base.
// Les écritures dans les fiches se font en SQL direct (les fiches ne vont jamais au journal), dans la transaction de l'appelant.
// Node seulement, sans dépendance : n'importe que le format des fiches.
import { TABLES_FICHES } from '../src/lib/fiche-format.mjs';

/**
 * Ce que chaque élément retiré touche dans les fiches. `parent` : la table des règles ; `cle` : sa clé (une colonne) ; `nom` : de quoi lire son nom (SQL, avec
 * `{b}` pour la base lue : `main` ou `ancienne`, et `{id}` pour l'identifiant cité) ; `nature` et `decrire` : le descripteur de la note ; `refs` : les clés
 * étrangères des fiches vers lui — `table`, `colonne`, `personnage` (la colonne qui désigne la fiche), `pk` (de quoi désigner la ligne), `action` (`vider` :
 * la colonne passe à NULL ; `supprimer` : la ligne part), `aussi` (d'autres colonnes vidées avec elle) ; `apres` : une écriture de plus, par ligne.
 * Le test serveur-fiches-retraits-elements les compare au schéma (une clé étrangère de plus vers ces tables doit être ajoutée ici).
 */
export const ELEMENTS_RETIRES = Object.freeze([
  Object.freeze({
    vise: 'race', parent: 'race', cle: 'id', nom: 'SELECT nom FROM {b}.race WHERE id = {id}', decrire: (l) => ({ nature: 'race', id: l.id, nom: l.nom ?? null }),
    refs: [{ table: 'personnage', colonne: 'race_id', personnage: 'id', pk: ['id'], action: 'vider' }],
  }),
  Object.freeze({
    vise: 'ethnie', parent: 'ethnie', cle: 'id', nom: 'SELECT nom FROM {b}.ethnie WHERE id = {id}',
    race: 'SELECT r.nom FROM {b}.ethnie e JOIN {b}.race r ON r.id = e.race_id WHERE e.id = {id}',
    decrire: (l) => ({ nature: 'ethnie', id: l.id, nom: l.nom ?? null, race: l.complement ?? null }),
    refs: [{ table: 'personnage', colonne: 'ethnie_id', personnage: 'id', pk: ['id'], action: 'vider' }],
  }),
  Object.freeze({
    vise: 'classe', parent: 'classe', cle: 'id', nom: 'SELECT nom FROM {b}.classe WHERE id = {id}',
    decrire: (l) => ({ nature: 'classe', id: l.id, nom: l.nom ?? null, rang: l.rang }),
    refs: [{ table: 'personnage_classe', colonne: 'classe_id', personnage: 'personnage_id', pk: ['personnage_id', 'rang'], action: 'supprimer', extra: ['t.rang AS rang'] }],
  }),
  Object.freeze({
    vise: 'magie', parent: 'magie', cle: 'id', nom: 'SELECT nom FROM {b}.magie WHERE id = {id}',
    decrire: (l) => ({ nature: 'magie', id: l.id, nom: l.nom ?? null, role: l.role ?? null }),
    refs: [
      { table: 'personnage', colonne: 'magie_innee_id', personnage: 'id', pk: ['id'], action: 'vider', role: 'magie innée' },
      { table: 'personnage', colonne: 'magie_acquise_id', personnage: 'id', pk: ['id'], action: 'vider', role: 'magie acquise' },
      { table: 'personnage', colonne: 'symbiose_magie_id', personnage: 'id', pk: ['id'], action: 'vider', role: 'symbiose' },
      { table: 'personnage_resistance_choix', colonne: 'magie_id', personnage: 'personnage_id', pk: ['personnage_id', 'source', 'rang'], action: 'supprimer', role: 'résistance choisie' },
    ],
  }),
  Object.freeze({
    vise: 'classe_annexe_entree', parent: 'classe_annexe_entree', cle: 'id', nom: 'SELECT nom FROM {b}.classe_annexe_entree WHERE id = {id}',
    decrire: (l) => ({ nature: 'don_obtenu', id: l.id, nom: l.nom ?? null, don: l.complement ?? null, cas: 'entree' }),
    complement: 'SELECT k.nom FROM {b}.capacite k WHERE k.id = t.source',
    refs: [{ table: 'personnage_don_obtenu', colonne: 'entree_id', personnage: 'personnage_id', pk: ['personnage_id', 'source'], action: 'supprimer' }],
  }),
  Object.freeze({
    vise: 'accessoire_effet', parent: 'accessoire_effet', cle: 'id', nom: 'SELECT libelle FROM {b}.accessoire_effet WHERE id = {id}',
    decrire: (l) => ({ nature: 'accessoire', cas: 'supprime', id: l.emplacement, nom: null, emplacement: l.emplacement, effet: l.nom ?? l.id }),
    refs: [{ table: 'personnage_accessoire', colonne: 'accessoire_effet_id', personnage: 'personnage_id', pk: ['personnage_id', 'emplacement'], action: 'supprimer', extra: ['t.emplacement AS emplacement'] }],
  }),
  Object.freeze({
    vise: 'materiau_arme', parent: 'materiau_arme', cle: 'ressource_id', nom: 'SELECT nom FROM {b}.ressource WHERE id = {id}',
    decrire: (l) => ({ nature: 'materiau', id: l.id, nom: l.nom ?? null, type: 'arme' }),
    refs: [{ table: 'personnage_arme', colonne: 'materiau_id', personnage: 'personnage_id', pk: ['personnage_id', 'rang'], action: 'vider' }],
  }),
  Object.freeze({
    vise: 'materiau_bouclier', parent: 'materiau_bouclier', cle: 'ressource_id', nom: 'SELECT nom FROM {b}.ressource WHERE id = {id}',
    decrire: (l) => ({ nature: 'materiau', id: l.id, nom: l.nom ?? null, type: 'bouclier' }),
    // la ligne du matériau part, le reste du bouclier reste (v_personnage_controle : bouclier_quantites le signale ; R481)
    refs: [{ table: 'personnage_bouclier_materiau', colonne: 'materiau_id', personnage: 'personnage_id', pk: ['personnage_id', 'rang'], action: 'supprimer' }],
  }),
  Object.freeze({
    vise: 'amelioration_equipement', parent: 'amelioration_equipement', cle: 'id', nom: 'SELECT cible FROM {b}.amelioration_equipement WHERE id = {id}',
    decrire: (l) => ({ nature: 'amelioration', id: l.id, nom: null, cible: l.nom ?? null, niveau: l.complement === null || l.complement === undefined ? null : Number(l.complement) }),
    complement: 'SELECT niveau FROM {b}.amelioration_equipement WHERE id = {valeur}',
    refs: [
      { table: 'personnage', colonne: 'armure_amelioration_id', personnage: 'id', pk: ['id'], action: 'vider' },
      { table: 'personnage', colonne: 'armure_amelioration_elementaire_id', personnage: 'id', pk: ['id'], action: 'vider' },
      { table: 'personnage', colonne: 'bouclier_amelioration_id', personnage: 'id', pk: ['id'], action: 'vider' },
      { table: 'personnage_arme', colonne: 'amelioration_id', personnage: 'personnage_id', pk: ['personnage_id', 'rang'], action: 'vider' },
    ],
  }),
  Object.freeze({
    vise: 'armure', parent: 'armure', cle: 'id', nom: 'SELECT nom FROM {b}.armure WHERE id = {id}', decrire: (l) => ({ nature: 'armure', id: l.id, nom: l.nom ?? null, elementaire: false }),
    refs: [{ table: 'personnage', colonne: 'armure_id', personnage: 'id', pk: ['id'], action: 'vider', aussi: ['armure_amelioration_id'], apres: 'parties_d_armure' }],
  }),
  Object.freeze({
    vise: 'armure_elementaire', parent: 'armure_elementaire', cle: 'id', nom: 'SELECT nom FROM {b}.armure_elementaire WHERE id = {id}',
    decrire: (l) => ({ nature: 'armure', id: l.id, nom: l.nom ?? null, elementaire: true }),
    refs: [{ table: 'personnage', colonne: 'armure_elementaire_id', personnage: 'id', pk: ['id'], action: 'vider', aussi: ['armure_amelioration_elementaire_id'], apres: 'parties_d_armure' }],
  }),
  Object.freeze({
    vise: 'arme_elementaire', parent: 'arme_elementaire', cle: 'id', nom: 'SELECT nom FROM {b}.arme_elementaire WHERE id = {id}',
    decrire: (l) => ({ nature: 'arme_elementaire', cas: 'supprime', id: l.id, nom: l.nom ?? null, rang: l.rang }),
    refs: [{ table: 'personnage_arme', colonne: 'arme_elementaire_id', personnage: 'personnage_id', pk: ['personnage_id', 'rang'], action: 'supprimer', extra: ['t.rang AS rang'] }],
  }),
  // une arme légendaire (décision R524) : la page de son objet supprimée, la ligne part. Son nom : celui de sa forme (le titre du bloc), sinon de la page
  Object.freeze({
    vise: 'objet_legendaire', parent: 'objet_legendaire', cle: 'page_id',
    nom: 'SELECT coalesce((SELECT titre FROM {b}.objet_legendaire_bloc WHERE page_id = {id} AND rang = t.objet_legendaire_rang), titre) FROM {b}.page WHERE id = {id}',
    decrire: (l) => ({ nature: 'arme_legendaire', cas: 'supprime', id: l.id, nom: l.nom ?? null, rang: l.rang }),
    refs: [{ table: 'personnage_arme', colonne: 'objet_legendaire_id', personnage: 'personnage_id', pk: ['personnage_id', 'rang'], action: 'supprimer', extra: ['t.rang AS rang'] }],
  }),
]);

/** Les éléments retirés par la suppression d'une page : le nom de leur table des règles. */
export const TABLES_DES_ELEMENTS = Object.freeze(ELEMENTS_RETIRES.map((e) => e.parent));

const aLaTable = (db, base, table) => !!db.prepare(`SELECT 1 FROM ${base}.sqlite_master WHERE type = 'table' AND name = ?`).get(table);
const aLaBase = (db, base) => db.prepare('PRAGMA database_list').all().some((b) => b.name === base);
/** « SELECT nom FROM {b}.t WHERE id = {id} » en sous-requête lisible dans `main` puis `ancienne` (quand la reconstruction l'a jointe). */
function lecture(db, modele, valeur) {
  const bases = ['main', ...(aLaBase(db, 'ancienne') ? ['ancienne'] : [])];
  const tables = [...modele.matchAll(/\{b\}\.([a-z_]+)/g)].map((m) => m[1]);
  const un = (b) => `(${modele.replaceAll('{b}', b).replaceAll('{id}', valeur).replaceAll('{valeur}', valeur)})`;
  const lisibles = bases.filter((b) => tables.every((t) => aLaTable(db, b, t))); // une table absente de l'ancienne base
  return lisibles.length > 1 ? `coalesce(${lisibles.map(un).join(', ')})` : lisibles.length ? un(lisibles[0]) : 'NULL';
}

/** Une ligne de fiche retirée : { personnage, fiche, nature, ...ligne }. */
function noter(acc, l, descripteur) {
  let e = acc.get(l.personnage);
  if (!e) acc.set(l.personnage, (e = { personnage: l.personnage, nom: l.fiche, nature: l.nature, retraits: [] }));
  if (!e.retraits.some((d) => d.nature === descripteur.nature && d.id === descripteur.id)) e.retraits.push(descripteur);
}

/** Les lignes de fiche qui citent l'élément `e` par la clé `r` : toutes celles qui citent `ids`, ou, sans `ids`, celles dont l'élément manque aux règles. */
function lignes(db, e, r, ids) {
  if (!aLaTable(db, 'main', r.table) || !aLaTable(db, 'main', e.parent)) return [];
  const pk = r.pk.map((c, i) => `t."${c}" AS "k${i}"`).join(', ');
  const nom = lecture(db, e.nom, 't."' + r.colonne + '"');
  const complement = e.race ? lecture(db, e.race, 't."' + r.colonne + '"') : e.complement ? lecture(db, e.complement, 't."' + r.colonne + '"') : 'NULL';
  const filtre = ids
    ? `t."${r.colonne}" IN (SELECT value FROM json_each(?))`
    : `t."${r.colonne}" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM main."${e.parent}" x WHERE x."${e.cle}" = t."${r.colonne}")`;
  const parametres = ids ? [JSON.stringify(ids)] : [];
  return db.prepare(`SELECT p.id AS personnage, p.nom AS fiche, p.nature, t."${r.colonne}" AS id, ${pk}, ${nom} AS nom, ${complement} AS complement${r.extra?.length ? `, ${r.extra.join(', ')}` : ''}
    FROM main."${r.table}" t JOIN main.personnage p ON p.id = t."${r.personnage}" WHERE ${filtre} ORDER BY p.id, ${r.pk.map((c, i) => `"k${i}"`).join(', ')}`)
    .all(...parametres);
}

/** Écrit le retrait d'une ligne de fiche : la colonne vidée (avec ses compagnes), ou la ligne supprimée. */
function ecrire(db, r, l) {
  const ou = r.pk.map((c) => `"${c}" = ?`).join(' AND ');
  const cle = r.pk.map((_, i) => l[`k${i}`]);
  if (r.action === 'supprimer') db.prepare(`DELETE FROM main."${r.table}" WHERE ${ou}`).run(...cle);
  else db.prepare(`UPDATE main."${r.table}" SET ${[r.colonne, ...(r.aussi ?? [])].map((c) => `"${c}" = NULL`).join(', ')} WHERE ${ou}`).run(...cle);
  // la solidité des parties d'une armure retirée (personnage_armure_partie) : sans armure, ni de base ni élémentaire, elle n'a plus de sens
  if (r.apres === 'parties_d_armure' && aLaTable(db, 'main', 'personnage_armure_partie')) {
    db.prepare(`DELETE FROM main.personnage_armure_partie WHERE personnage_id = ? AND NOT EXISTS (
      SELECT 1 FROM main.personnage p WHERE p.id = personnage_id AND (p.armure_id IS NOT NULL OR p.armure_elementaire_id IS NOT NULL))`).run(l.personnage);
  }
}

function appliquer(db, e, ids, acc) {
  for (const r of e.refs) {
    for (const l of lignes(db, e, r, ids)) {
      ecrire(db, r, l);
      noter(acc, l, e.decrire({ ...l, role: r.role }));
    }
  }
}

/**
 * Site de dev : retire des fiches les éléments que la suppression d'une page emporte (R424, M2), une note datée par élément et par fiche. À appeler AVANT
 * leur suppression (noms lus, clés étrangères contrôlées). `parTable` : Map(table des règles → identifiants), celles de TABLES_DES_ELEMENTS ; les autres
 * (métier, spécialité, don, sort, arme : fiches-retraits.mjs#retirerDesFiches ; ressource : #detacherDesFiches) ne sont pas lues ici.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {Map<string, string[]>} parTable
 * @param {Map} acc nouveauxRetraitsDeFiches()
 */
export function retirerLesElementsDesFiches(db, parTable, acc) {
  for (const e of ELEMENTS_RETIRES) {
    const ids = parTable.get(e.parent);
    if (ids?.length) appliquer(db, e, ids, acc);
  }
  return acc;
}

/**
 * Reconstruction de la base vivante : retire des fiches les éléments absents des nouvelles règles (R424, M2 : une race, une classe ou une magie disparue ne
 * bloque plus la reconstruction), noms lus dans l'ancienne base. Dans l'ordre de ELEMENTS_RETIRES (la race avant son ethnie, la classe avant ses dons).
 */
export function retirerLesElementsManquants(db, acc) {
  for (const e of ELEMENTS_RETIRES) appliquer(db, e, null, acc);
  return acc;
}

/**
 * Les clés étrangères des fiches vers une table qui perd des lignes, que ni retirerDesFiches, ni detacherDesFiches, ni ELEMENTS_RETIRES ne traitent : une
 * suppression qui laisserait une fiche citer une ligne disparue est refusée plutôt que de la corrompre. `parTable` : Map(table → identifiants).
 * Rend [{ table, colonne, parent, lignes }].
 */
export function fichesNonCouvertes(db, parTable, { couvertes = [] } = {}) {
  const traitees = new Set([...couvertes, ...ELEMENTS_RETIRES.map((e) => e.parent)]);
  const sortie = [];
  for (const table of TABLES_FICHES) {
    if (!aLaTable(db, 'main', table)) continue;
    for (const f of db.prepare(`PRAGMA main.foreign_key_list("${table}")`).all()) {
      const ids = parTable.get(f.table);
      if (!ids?.length || traitees.has(f.table) || f.to !== null && f.to !== 'id' && f.table !== 'ressource') continue;
      const colonne = f.from;
      const n = db.prepare(`SELECT count(*) AS n FROM main."${table}" WHERE "${colonne}" IN (SELECT value FROM json_each(?))`).get(JSON.stringify(ids)).n;
      if (n) sortie.push({ table, colonne, parent: f.table, lignes: n });
    }
  }
  return sortie;
}
