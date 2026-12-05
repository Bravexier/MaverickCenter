// Ce que les outils de lot (scripts/lot-de-source.mjs, scripts/baliser-mot-cle.mjs) tirent d'une comparaison de deux bases : la différence table de
// contenu par table de contenu (`differences`), le lot de changements `maverick-lot/1` qui la porte (`lotDeLaDifference`) et la copie d'une base
// (`copierLaBase`). Ni git, ni réseau.
import { rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { CLASSES_DE_TABLES, classeDeLaTable } from '../src/lib/tables-de-la-base.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { structure } from './edition-journal.mjs';

const noms = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
const cleDe = (cle, ligne) => JSON.stringify(cle.map((c) => ligne[c]));
const copieDe = (ligne) => ({ ...ligne });

/** Les tables de contenu de la base (le classement de `lib/tables-de-la-base.mjs`), dans l'ordre alphabétique. */
const tablesDeContenu = (db) => noms(db).filter((t) => classeDeLaTable(t) === CLASSES_DE_TABLES.CONTENU).sort();
/** Les tables calculées de la base (liens, recherche) : recalculées par le build, jamais écrites par un lot. */
const tablesCalculees = (db) => noms(db).filter((t) => classeDeLaTable(t) === CLASSES_DE_TABLES.CALCULEE && !/_(data|idx|content|docsize|config)$/.test(t)).sort();

/** Les clés étrangères d'une table : { colonne, table (citée), vers (colonne citée) }[]. */
const clesEtrangeres = (db, table) => db.prepare(`PRAGMA foreign_key_list("${table}")`).all().map((f) => ({ colonne: f.from, table: f.table, vers: f.to }));

/** Les tables parents d'abord (clés étrangères), l'ordre alphabétique départageant ; une table dans un cycle suit son ordre alphabétique. */
function ordreDesTables(db, tables) {
  const ensemble = new Set(tables);
  const parents = new Map(tables.map((t) => [t, new Set(clesEtrangeres(db, t).map((f) => f.table).filter((p) => p !== t && ensemble.has(p)))]));
  const ordre = [];
  const faites = new Set();
  let reste = [...tables].sort();
  while (reste.length) {
    const pretes = reste.filter((t) => [...parents.get(t)].every((p) => faites.has(p)));
    const choisies = pretes.length ? pretes : [reste[0]];
    for (const t of choisies) {
      ordre.push(t);
      faites.add(t);
    }
    reste = reste.filter((t) => !faites.has(t));
  }
  return ordre;
}

/** Les lignes d'une table, par clé primaire : Map(clé JSON → ligne). `null` : une table sans clé primaire. */
function lignesDe(db, table) {
  const { cle } = structure(db, table);
  if (!cle.length) return null;
  const lignes = new Map();
  for (const l of db.prepare(`SELECT * FROM "${table}"`).iterate()) lignes.set(cleDe(cle, l), copieDe(l));
  return lignes;
}

/**
 * Ce que deux bases (même schéma) ne portent pas pareil, table de contenu par table de contenu : { table: { cle: [colonnes], inserees: [ligne],
 * supprimees: [ligne], modifiees: [{ cle, avant, apres }] } }. `avant` et `apres` d'une modification : les colonnes qui diffèrent seulement. Une table
 * sans clé primaire qui diffère est rendue sous `sans_cle` (un lot ne saurait pas la désigner).
 */
export function differences(avant, apres, { tables = tablesDeContenu(avant) } = {}) {
  const sortie = {};
  const sansCle = [];
  for (const table of tables) {
    const a = lignesDe(avant, table);
    const b = lignesDe(apres, table);
    if (a === null || b === null) {
      const taille = (db) => db.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n;
      const meme = taille(avant) === taille(apres) && JSON.stringify(avant.prepare(`SELECT * FROM "${table}" ORDER BY 1, 2`).all()) === JSON.stringify(apres.prepare(`SELECT * FROM "${table}" ORDER BY 1, 2`).all());
      if (!meme) sansCle.push(table);
      continue;
    }
    const { cle } = structure(avant, table);
    const d = { cle, inserees: [], supprimees: [], modifiees: [] };
    for (const [k, l] of a) {
      const m = b.get(k);
      if (!m) {
        d.supprimees.push(l);
        continue;
      }
      const colonnes = Object.keys(l).filter((c) => !Object.is(l[c], m[c]) && !(l[c] instanceof Uint8Array && Buffer.compare(l[c], m[c]) === 0));
      if (colonnes.length) {
        d.modifiees.push({ cle: Object.fromEntries(cle.map((c) => [c, l[c]])), avant: Object.fromEntries(colonnes.map((c) => [c, l[c]])), apres: Object.fromEntries(colonnes.map((c) => [c, m[c]])) });
      }
    }
    for (const [k, l] of b) if (!a.has(k)) d.inserees.push(l);
    if (d.inserees.length || d.supprimees.length || d.modifiees.length) sortie[table] = d;
  }
  if (sansCle.length) sortie.sans_cle = sansCle;
  return sortie;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Fabriquer un lot depuis une différence
// ---------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Ce que le service retire LUI-MÊME avec une entité qu'il supprime : une page des Règles (edition-plan.mjs#page.supprimer, edition.mjs#supprimerPage) emporte
 * son entrée de menu, ses alias, ses étiquettes, ses sources de page et d'entité, puis la source que plus aucune page ne cite ; un mot-clé
 * (edition-chronologie.mjs#mot_cle.supprimer, edition-mots-cles.mjs#retirerLesFillesDuMotCle) emporte ses catégories, ses synonymes, ses clés quittées et son repère.
 * Une opération de lot qui retire une de ces lignes DOUBLERAIT l'écriture du service (la ligne est déjà partie : 404) : le lot ne la porte pas, elle est
 * rendue à part (`couvertes`, le complément du lot) et l'épreuve vérifie que la base obtenue est la même. table de l'entité → [table, colonne vers l'entité].
 */
const COUVERT_PAR_L_ENTITE = Object.freeze({
  page: Object.freeze([['regles_onglet_entree', 'page_id'], ['alias', 'page_id'], ['page_tag', 'page_id'], ['page_source', 'page_id'], ['page_entite', 'page_id'],
    ['page_ancienne_adresse', 'page_id']]),
  mot_cle: Object.freeze([['mot_cle_categorie', 'mot_cle_id'], ['mot_cle_synonyme', 'mot_cle_id'], ['mot_cle_ancienne_cle', 'mot_cle_id'],
    ['repere', 'mot_cle_id']]),
});

const estEntiere = (type) => /INT/.test(type ?? '');

/**
 * Le lot (`maverick-lot/1`) d'une différence, et son complément. Ordre des opérations : d'abord les modifications, puis les insertions (parents d'abord),
 * enfin les suppressions (enfants d'abord) : ce que le service refuse ou recalcule à une suppression (une page citée, un mot-clé mentionné) trouve déjà les
 * textes reciblés. Une insertion dont la clé est un entier simple porte un numéro à donner `{ "$numero": "<table>_<numéro de la migration>" }`, repris dans
 * les clés étrangères des insertions qui la citent (le service donne le numéro à l'application : jamais celui de la migration).
 * @param {object} diff `differences(avant, apres)`
 * @param {import('node:sqlite').DatabaseSync} db une base du même schéma (clés, types, clés étrangères)
 * @param {{ titre: string, nature: string, decision?: string, auteur?: string, sansLignes?: object }} meta
 * @returns {{ lot: object, complement: { couvertes: object[], numeros: Record<string, number>, calculees: object } }}
 */
export function lotDeLaDifference(diff, db, { titre, nature, decision, auteur }) {
  const tables = ordreDesTables(db, Object.keys(diff).filter((t) => t !== 'sans_cle'));
  const operations = [];
  const couvertes = [];
  const numeros = {};
  const jetons = new Map(); // table → Map(valeur de la migration → jeton)
  // les lignes que l'entité supprimée emporte avec elle
  const emportees = new Set();
  for (const [entite, filles] of Object.entries(COUVERT_PAR_L_ENTITE)) {
    const supprimees = diff[entite]?.supprimees ?? [];
    if (!supprimees.length) continue;
    const { cle } = structure(db, entite);
    const ids = new Set(supprimees.map((l) => l[cle[0]]));
    const pages = new Set();
    for (const [table, colonne] of filles) {
      for (const l of diff[table]?.supprimees ?? []) {
        if (!ids.has(l[colonne])) continue;
        emportees.add(`${table}\u0000${JSON.stringify(structure(db, table).cle.map((c) => l[c]))}`);
        if (table === 'page_source') pages.add(l.source_id);
      }
    }
    // la source que plus aucune page ne cite part avec ses sources de page
    for (const l of diff.source?.supprimees ?? []) if (pages.has(l.id)) emportees.add(`source\u0000${JSON.stringify([l.id])}`);
  }
  const emportee = (table, ligne) => emportees.has(`${table}\u0000${JSON.stringify(structure(db, table).cle.map((c) => ligne[c]))}`);
  const jetonDe = (table, colonne, valeur) => {
    const cible = clesEtrangeres(db, table).find((f) => f.colonne === colonne);
    return cible && valeur !== null && jetons.get(cible.table)?.get(valeur) ? { $numero: jetons.get(cible.table).get(valeur) } : valeur;
  };
  const cleDe_ = (table, ligne) => Object.fromEntries(structure(db, table).cle.map((c) => [c, ligne[c]]));
  const dansLeLot = (table, ligne, op) => (emportee(table, ligne) ? (couvertes.push({ table, cle: cleDe_(table, ligne), operation: 'supprimer', avant: copieDe(ligne) }), null) : op);

  for (const table of tables) {
    for (const m of diff[table].modifiees) operations.push({ table, cle: m.cle, operation: 'modifier', avant: m.avant, apres: m.apres });
  }
  for (const table of tables) {
    const { cle, types } = structure(db, table);
    for (const l of diff[table].inserees) {
      let k = cleDe_(table, l);
      let ligne = copieDe(l);
      // une clé qui est aussi une clé étrangère (repere.mot_cle_id) n'a pas de numéro à elle : c'est celui de la ligne citée (boucle ci-dessous)
      const cleEtrangere = clesEtrangeres(db, table).some((f) => f.colonne === cle[0]);
      if (cle.length === 1 && estEntiere(types[cle[0]]) && !cleEtrangere) {
        const jeton = `${table}_${l[cle[0]]}`;
        if (!jetons.has(table)) jetons.set(table, new Map());
        jetons.get(table).set(l[cle[0]], jeton);
        numeros[jeton] = l[cle[0]];
        k = { [cle[0]]: { $numero: jeton } };
        ligne[cle[0]] = { $numero: jeton };
      }
      for (const f of clesEtrangeres(db, table)) {
        if (k[f.colonne] !== undefined && typeof k[f.colonne] !== 'object') k[f.colonne] = jetonDe(table, f.colonne, k[f.colonne]);
        if (typeof ligne[f.colonne] !== 'object') ligne[f.colonne] = jetonDe(table, f.colonne, ligne[f.colonne]);
      }
      operations.push({ table, cle: k, operation: 'inserer', apres: ligne });
    }
  }
  // les suppressions : les enfants d'abord ; un mot-clé verrouillé qui mène à une page est retiré AVANT elle (le service refuse de supprimer la page tant qu'il y
  // mène, R221)
  const aSupprimer = [...tables].reverse();
  if (aSupprimer.includes('mot_cle') && aSupprimer.includes('page')) {
    aSupprimer.splice(aSupprimer.indexOf('mot_cle'), 1);
    aSupprimer.splice(aSupprimer.indexOf('page'), 0, 'mot_cle');
  }
  for (const table of aSupprimer) {
    for (const l of diff[table].supprimees) {
      const op = dansLeLot(table, l, { table, cle: cleDe_(table, l), operation: 'supprimer', avant: copieDe(l) });
      if (op) operations.push(op);
    }
  }
  const calculees = {};
  for (const t of tablesCalculees(db)) if (diff[t]) calculees[t] = { inserees: diff[t].inserees.length, supprimees: diff[t].supprimees.length, modifiees: diff[t].modifiees.length };
  return {
    lot: { format: FORMAT_DU_LOT, titre, nature, ...(decision ? { decision } : {}), ...(auteur ? { auteur } : {}), operations },
    complement: { couvertes, numeros, calculees },
  };
}

/** Une copie d'une base (VACUUM INTO) dans `chemin`, ouverte avec les clés étrangères contrôlées. */
export function copierLaBase(db, chemin) {
  rmSync(chemin, { force: true });
  db.prepare('VACUUM INTO ?').run(chemin);
  const copie = new DatabaseSync(chemin);
  copie.exec('PRAGMA foreign_keys = ON');
  return copie;
}
