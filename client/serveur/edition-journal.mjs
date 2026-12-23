// Journal des modifications faites depuis le site de dev (section 14 de data/schema.sql : modification_lot, modification ; docs/serveur.md, « Édition »).
// Une modification = une ligne de table touchée (dérivées comprises), avec ses valeurs avant et après ; elle est écrite dans la même transaction que
// la modification elle-même. Ce module ne sait rien des règles du jeu : client/serveur/edition.mjs décide QUOI écrire, ici on l'écrit, on le rejoue
// et on le relit.
//   - ouvrirLot      : écrit des lignes (insérer, modifier, supprimer) en les notant au journal ;
//   - rejouer        : à la restauration, après une livraison qui refait la base vivante, réapplique les modifications en attente sur les nouvelles
//                      règles (celles que les règles contiennent déjà passent « integree » (ou, si une livraison les a apportées, quittent le journal : integrerLivrees), celles que les règles ont changées autrement passent
//                      « conflit » : lot annulé) ;
//   - lignesEnAttente: l'état net des lignes modifiées (ce que les pages statiques doivent montrer à la place de leur contenu construit).
// Node seulement (node:sqlite), sans dépendance (le format des fiches, src/lib/fiche-format.mjs, est un module pur).
import { randomUUID } from 'node:crypto';
import { controlerLaNature } from '../src/lib/lot-de-changements.mjs';
import { ligneDAujourdhui, operationDAujourdhui } from '../src/lib/lignes-d-avant-0154.mjs';
import { cleDeLotDe } from '../src/lib/lignes-d-avant-0168.mjs';
import { ecritureDAvant0163 } from '../src/lib/lignes-d-avant-0163.mjs';
import { ecritureDAvant0178 } from '../src/lib/lignes-d-avant-0178.mjs';
import { TABLES_HORS_REGLES } from '../src/lib/tables-de-la-base.mjs';

/**
 * Tables du journal lui-même (section 14), des notes de version (section 15) et des fiches (section 13) : lib/tables-de-la-base.mjs#TABLES_HORS_REGLES,
 * comparées au schéma par test/tables-de-la-base.test.mjs ; jamais modifiées par l'édition. Les fiches ont leur API ; quand une
 * suppression de règle les touche (décision R42), serveur/fiches-retraits.mjs les écrit en SQL direct : rien d'elles ne va au journal.
 */
export const TABLES_INTERDITES = new Set(TABLES_HORS_REGLES);

export class ErreurJournal extends Error {
  constructor(message) {
    super(message);
    this.name = 'ErreurJournal';
  }
}

/**
 * Ordre de rejeu (requêtes sur modification m JOIN modification_lot l) : les lots par instant, puis par identifiant, les modifications d'un lot par
 * rang. `fait_le` est à la seconde (CHECK de la table) : deux lots de la même seconde se départagent par leur identifiant, qui s'ordonne comme
 * leur enregistrement (nouveauLot). Le service (rejouer, lignesEnAttente) trie ainsi.
 */
export const ORDRE_DE_REJEU = 'l.fait_le, l.id, m.rang';

let dernierLot = { ms: -Infinity, n: 0 };
/**
 * Instant (à la seconde, format des colonnes `*_le`) et identifiant d'un nouveau lot. L'identifiant commence par l'instant à la milliseconde, puis
 * un compteur (lots de la même milliseconde), puis un uuid : « 2026-10-11T09:30:12.345Z-000000-<uuid> ». Trier par (fait_le, id) redonne l'ordre
 * d'enregistrement, même dans une seule seconde (une horloge qui recule n'y change rien : l'instant ne redescend pas).
 * @returns {{ instant: string, id: string }}
 */
export function nouveauLot(date = new Date()) {
  const ms = Math.max(date.getTime(), dernierLot.ms);
  dernierLot = ms === dernierLot.ms ? { ms, n: dernierLot.n + 1 } : { ms, n: 0 };
  const iso = new Date(ms).toISOString();
  return { instant: iso.replace(/\.\d{3}Z$/, 'Z'), id: `${iso}-${String(dernierLot.n).padStart(6, '0')}-${randomUUID()}` };
}

const infos = new WeakMap(); // db -> Map(table -> { colonnes, cle })

/**
 * Les colonnes que le service ne voit ni ne sert ni n'écrit : `genre` des neuf extensions de ressource (migration 0148), constant par table, qui ne fait
 * que servir la clé étrangère composée (ressource_id, genre). Absente de `structure`, des lignes lues par `lireLigne` et donc du journal, de l'API et
 * d'openapi.json ; une insertion la laisse à sa valeur par défaut. Une base d'avant la 0148 ne l'a pas : le masque est sans effet.
 */
export const COLONNES_INTERNES = Object.fromEntries(
  // une seule chaîne : `kit_alchimie` n'est pas une table que l'édition écrit (elle n'est que lue), et le test des noms prend toute table citée entre guillemets pour écrite
  'materiau_arme materiau_armure materiau_bouclier materiau gemme bois ingredient_alchimie potion kit_alchimie'.split(' ').map((t) => [t, ['genre']]));

/** La ligne sans les colonnes internes de sa table (la même ligne si la table n'en a pas). */
export function sansColonnesInternes(table, ligne) {
  const internes = COLONNES_INTERNES[table];
  if (!internes || !ligne) return ligne;
  const copie = { ...ligne };
  for (const c of internes) delete copie[c];
  return copie;
}

/** Colonnes et clé primaire d'une table (refuse une table inconnue : les noms viennent de requêtes). */
export function structure(db, table) {
  let parBase = infos.get(db);
  if (!parBase) infos.set(db, (parBase = new Map()));
  if (parBase.has(table)) return parBase.get(table);
  if (!/^[a-z0-9_]+$/.test(table)) throw new ErreurJournal(`table invalide : ${table}`);
  const lignes = db.prepare(`PRAGMA table_info("${table}")`).all();
  if (!lignes.length) throw new ErreurJournal(`table inconnue : ${table}`);
  const cle = cleDeLotDe(table, lignes.filter((c) => c.pk).sort((a, b) => a.pk - b.pk).map((c) => c.name), lignes.map((c) => c.name)); // 0168 : classe_objet_depart se cite par (classe_id, rang, option)
  const visibles = lignes.filter((c) => !(COLONNES_INTERNES[table] ?? []).includes(c.name));
  const s = { colonnes: visibles.map((c) => c.name), types: Object.fromEntries(visibles.map((c) => [c.name, c.type.toUpperCase()])), cle };
  parBase.set(table, s);
  return s;
}

const guillemets = (c) => `"${c}"`;

/**
 * La nature et le numéro de décision d'un lot du journal (migration 0127), tels que le lot les porte : un lot sans eux (un journal téléchargé avant la
 * 0127, une base d'avant) est une saisie du site de dev. Une nature inconnue, ou un numéro de décision mal placé, refuse le journal (sinon le CHECK de la
 * table le ferait, sans dire quel lot).
 * @returns {{ nature: string, decision: string | null }}
 */
export function natureDuLot(lot) {
  const nature = lot?.nature ?? 'saisie';
  const decision = lot?.decision ?? null;
  const erreurs = controlerLaNature({ nature, decision }, { saisie: true });
  if (erreurs.length) throw new ErreurJournal(`lot ${lot?.id ?? '?'} : ${erreurs[0]}`);
  return { nature, decision };
}

/** La clé primaire d'une ligne, colonnes dans l'ordre de la clé : la même ligne donne toujours le même texte JSON. */
export function cleDe(db, table, ligne) {
  const { cle } = structure(db, table);
  const objet = {};
  for (const c of cle) {
    if (ligne[c] === undefined) throw new ErreurJournal(`${table} : clé incomplète (${c} manque)`);
    objet[c] = ligne[c];
  }
  return objet;
}
export const texteDeCle = (db, table, ligne) => JSON.stringify(cleDe(db, table, ligne));

function ouDe(db, table) {
  const { cle } = structure(db, table);
  return cle.map((c) => `${guillemets(c)} = ?`).join(' AND ');
}

/** La ligne de clé donnée, ou null. */
export function lireLigne(db, table, cle) {
  const c = cleDe(db, table, cle);
  return sansColonnesInternes(table, db.prepare(`SELECT * FROM "${table}" WHERE ${ouDe(db, table)}`).get(...Object.values(c)) ?? null);
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Les numéros : un numéro n'est jamais redonné (lot 6 du chantier de la base de dev, garde-fou 11 ; table numero_donne, migration 0128)
// ---------------------------------------------------------------------------------------------------------------------------------------------

const existe = (db, nom) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(nom));

/**
 * Le plus haut numéro connu pour la clé entière d'une table : le plafond déjà donné (`numero_donne`, jamais diminué), le maximum de la colonne, le plus
 * haut trouvé dans les traces du journal (`modification`) et de l'historique (`historique_modification`), et `plancher` (le registre d'une migration) :
 * une ligne retirée, un lot annulé ou une base restaurée (sans `numero_donne`) ne font pas redonner un numéro. La table et la colonne sont vérifiées par
 * PRAGMA table_info avant d'entrer dans le SQL. Une base d'avant la migration 0128 (sans `numero_donne`) n'a pas de plafond : le reste tient.
 */
export function plusHautNumero(db, table, colonne, { plancher = 0 } = {}) {
  const { colonnes } = structure(db, table);
  if (!colonnes.includes(colonne)) throw new ErreurJournal(`${table} : colonne inconnue « ${colonne} »`);
  const plafond = existe(db, 'numero_donne') ? db.prepare('SELECT plafond FROM numero_donne WHERE table_nom = ? AND colonne = ?').get(table, colonne)?.plafond ?? 0 : 0;
  const dansLaTable = db.prepare(`SELECT max("${colonne}") AS m FROM "${table}"`).get().m ?? 0;
  const chemin = `$."${colonne}"`;
  const dansLaTrace = (trace) => (existe(db, trace)
    ? db.prepare(`SELECT max(CAST(json_extract(cle, ?) AS INTEGER)) AS m FROM ${trace} WHERE table_nom = ? AND json_type(cle, ?) = 'integer'`).get(chemin, table, chemin).m ?? 0
    : 0);
  return Math.max(plancher, plafond, dansLaTable, dansLaTrace('modification'), dansLaTrace('historique_modification'));
}

/** Monte le plafond d'une colonne (jamais il ne diminue). Sans effet sur une base d'avant la migration 0128. */
export function monterLePlafond(db, table, colonne, plafond) {
  if (!existe(db, 'numero_donne')) return;
  db.prepare('INSERT INTO numero_donne (table_nom, colonne, plafond) VALUES (?, ?, ?) ON CONFLICT (table_nom, colonne) DO UPDATE SET plafond = max(plafond, excluded.plafond)')
    .run(table, colonne, plafond);
}

/**
 * Le numéro d'une ligne neuve : 1 + `plusHautNumero`, et le plafond monté AVANT de rendre le numéro, dans la transaction de l'appelant (un lot annulé ou
 * refusé emporte les deux). L'édition des mots-clés (`idSuivant`) et les lots de changements (jeton `$numero`) l'appellent : une seule règle.
 * `monter: false` : un numéro que l'on calcule sans le réserver (la traduction d'un ancien journal au rejeu, qui n'écrit pas dans la base ici).
 */
export function donnerUnNumero(db, table, colonne, { plancher = 0, monter = true } = {}) {
  const numero = plusHautNumero(db, table, colonne, { plancher }) + 1;
  if (monter) monterLePlafond(db, table, colonne, numero);
  return numero;
}

function verifierColonnes(db, table, valeurs) {
  const { colonnes } = structure(db, table);
  for (const c of Object.keys(valeurs)) if (!colonnes.includes(c)) throw new ErreurJournal(`${table} : colonne inconnue « ${c} »`);
}

const egal = (a, b) => (a ?? null) === (b ?? null);
const sous = (ligne, colonnes) => Object.fromEntries(colonnes.map((c) => [c, ligne[c] ?? null]));

const estCleEtrangere = (e) => /FOREIGN KEY constraint failed/.test(String(e?.message));
const valeurParDefaut = (d) => (d === null || d === undefined ? null : /^'.*'$/.test(d) ? d.slice(1, -1) : Number.isNaN(Number(d)) ? null : Number(d));

/**
 * Ce que SQLite ne dit pas d'un refus de clé étrangère : la clé en cause, en français (`erreur.detailCle`, lue par edition.mjs#messageSqlite). À l'écriture
 * (`ecrit`, la ligne telle qu'elle sera : colonnes données, sinon valeur par défaut), la clé dont la ligne visée manque ; à la suppression, les tables qui
 * citent encore la ligne. Les noms viennent de PRAGMA (jamais d'une requête). Rien trouvé : le message générique reste.
 */
function detailDUneCleEtrangere(db, table, { ecrit = null, enPlace = null } = {}) {
  try {
    if (ecrit) {
      const defauts = Object.fromEntries(db.prepare(`PRAGMA table_info("${table}")`).all().map((c) => [c.name, valeurParDefaut(c.dflt_value)]));
      const liens = new Map();
      for (const f of db.prepare(`PRAGMA foreign_key_list("${table}")`).all()) liens.set(f.id, [...(liens.get(f.id) ?? []), f]);
      for (const l of liens.values()) {
        l.sort((a, b) => a.seq - b.seq);
        const valeurs = l.map((f) => (f.from in ecrit ? ecrit[f.from] : enPlace?.[f.from] ?? defauts[f.from] ?? null));
        if (valeurs.some((v) => v === null || v === undefined)) continue;
        const parent = l[0].table;
        const vers = l.every((f) => f.to) ? l.map((f) => f.to) : structure(db, parent).cle;
        if (db.prepare(`SELECT 1 FROM "${parent}" WHERE ${vers.map((c) => `"${c}" = ?`).join(' AND ')}`).get(...valeurs)) continue;
        const de = l.map((f) => f.from).join(', ');
        return `${table}.${de} : « ${valeurs.join(', ')} » ne correspond à aucune ligne de ${parent}`;
      }
      return null;
    }
    if (enPlace) {
      const citantes = [];
      for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
        let liens;
        try {
          liens = db.prepare(`PRAGMA foreign_key_list("${name}")`).all();
        } catch {
          continue;
        }
        const groupes = new Map();
        for (const f of liens.filter((x) => x.table === table)) groupes.set(f.id, [...(groupes.get(f.id) ?? []), f]);
        for (const l of groupes.values()) {
          l.sort((a, b) => a.seq - b.seq);
          const vers = l.every((f) => f.to) ? l.map((f) => f.to) : structure(db, table).cle;
          const valeurs = vers.map((c) => enPlace[c]);
          if (valeurs.some((v) => v === null || v === undefined)) continue;
          const n = db.prepare(`SELECT count(*) AS n FROM "${name}" WHERE ${l.map((f) => `"${f.from}" = ?`).join(' AND ')}`).get(...valeurs).n;
          if (n) citantes.push(`${name}.${l.map((f) => f.from).join(', ')} (${n})`);
        }
      }
      return citantes.length ? `${table} : encore cité par ${citantes.join(', ')}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Exécute une écriture ; un refus de clé étrangère part avec sa précision (`detailCle`). */
function ecrireOuPreciser(db, table, ecrire, contexte) {
  try {
    ecrire();
  } catch (e) {
    if (estCleEtrangere(e)) e.detailCle = detailDUneCleEtrangere(db, table, contexte());
    throw e;
  }
}

function insererBrut(db, table, valeurs) {
  verifierColonnes(db, table, valeurs);
  const cols = Object.keys(valeurs);
  ecrireOuPreciser(db, table, () => db.prepare(`INSERT INTO "${table}" (${cols.map(guillemets).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => valeurs[c] ?? null)),
    () => ({ ecrit: valeurs }));
}
function modifierBrut(db, table, cle, valeurs) {
  verifierColonnes(db, table, valeurs);
  const cols = Object.keys(valeurs);
  if (!cols.length) return;
  const c = cleDe(db, table, cle);
  ecrireOuPreciser(db, table, () => db.prepare(`UPDATE "${table}" SET ${cols.map((k) => `${guillemets(k)} = ?`).join(', ')} WHERE ${ouDe(db, table)}`)
    .run(...cols.map((k) => valeurs[k] ?? null), ...Object.values(c)), () => ({ ecrit: valeurs, enPlace: db.prepare(`SELECT * FROM "${table}" WHERE ${ouDe(db, table)}`).get(...Object.values(c)) }));
}
function supprimerBrut(db, table, cle) {
  const c = cleDe(db, table, cle);
  ecrireOuPreciser(db, table, () => db.prepare(`DELETE FROM "${table}" WHERE ${ouDe(db, table)}`).run(...Object.values(c)),
    () => ({ enPlace: db.prepare(`SELECT * FROM "${table}" WHERE ${ouDe(db, table)}`).get(...Object.values(c)) }));
}

/**
 * Ouvre un lot : rend de quoi écrire des lignes en les notant au journal. À appeler dans une transaction ouverte par l'appelant (qui l'annule si une
 * écriture échoue) ; `terminer(resume)` complète le lot. Une modification qui ne change rien n'est pas notée.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ id: string, instant: string, pageId?: string | null, auteurId?: string | null }} o
 */
export function ouvrirLot(db, { id, instant, pageId = null, auteurId = null, nature = 'saisie', decision = null }) {
  // une saisie du site de dev : nature 'saisie', sans numéro de décision (lot 6 du chantier de la base de dev, migration 0127) ; les autres natures sont
  // celles des lots de changements (src/lib/lot-de-changements.mjs), que seul serveur/edition-lots.mjs ouvre (jamais une route d'édition : le corps d'une
  // requête ne porte ni nature ni décision) ; la base refuse (CHECK) une nature inconnue ou un numéro de décision mal placé
  // R416 : l'auteur (le compte de la session Créateur ; null pour une écriture à une clé) est gardé avec son nom d'affichage du moment, que le lot garde quand le compte
  // s'efface ; seuls les Créateurs le lisent
  const auteurNom = auteurId === null ? null : db.prepare('SELECT nom_affichage FROM utilisateur WHERE id = ?').get(auteurId)?.nom_affichage ?? null;
  // un compte disparu entre la session et l'écriture n'a plus de nom : le lot n'a alors pas d'auteur (la clé étrangère refuserait l'écriture)
  const auteurPose = auteurNom === null ? null : auteurId;
  db.prepare('INSERT INTO modification_lot (id, fait_le, auteur_id, auteur_nom, page_id, resume, nature, decision) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, instant, auteurPose, auteurNom, pageId, '…', nature, decision);
  let rang = 0;
  const noter = db.prepare(
    "INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat, detail, apercu) VALUES (?, ?, ?, ?, ?, ?, ?, 'en_attente', NULL, ?)",
  );
  const interdire = (table) => {
    if (TABLES_INTERDITES.has(table)) throw new ErreurJournal(`${table} : table du journal ou des fiches, jamais modifiée par l'édition`);
  };
  // { table, cle, operation, colonnes, avant } : ce que le lot a touché, dans l'ordre ; `colonnes` : celles qu'un 'modifier' a changées, `avant` : leurs valeurs
  // d'avant (le titre quitté d'une page renommée : serveur/edition-adresses.mjs) ; null pour une insertion ou une suppression
  const lignes = [];
  const note = (table, cle, operation, avant, apres, apercu = null) => {
    rang += 1;
    noter.run(id, rang, table, JSON.stringify(cle), operation, avant === null ? null : JSON.stringify(avant), apres === null ? null : JSON.stringify(apres),
      apercu === null ? null : JSON.stringify(apercu));
    const modifie = operation === 'modifier';
    lignes.push({ table, cle, operation, colonnes: modifie ? Object.keys(apres) : null, avant: modifie ? avant : null });
  };
  return {
    lire: (table, cle) => lireLigne(db, table, cle),
    /** Insère une ligne complète ; rend la ligne telle qu'enregistrée. */
    inserer(table, valeurs) {
      interdire(table);
      insererBrut(db, table, valeurs);
      const ligne = lireLigne(db, table, valeurs);
      note(table, cleDe(db, table, ligne), 'inserer', null, ligne);
      return ligne;
    },
    /**
     * Modifie les colonnes données (celles qui changent seulement sont notées) ; rend la ligne modifiée. `apercu` : le HTML d'une page du guide tel que
     * l'éditeur l'a laissé (un élément par morceau de texte du corps), noté avec la modification.
     */
    modifier(table, cle, valeurs, { apercu = null } = {}) {
      interdire(table);
      const avant = lireLigne(db, table, cle);
      if (!avant) throw new ErreurJournal(`${table} ${JSON.stringify(cleDe(db, table, cle))} : ligne introuvable`);
      verifierColonnes(db, table, valeurs);
      const changees = Object.keys(valeurs).filter((c) => !egal(avant[c], valeurs[c]));
      if (!changees.length) return avant;
      if (changees.some((c) => structure(db, table).cle.includes(c))) throw new ErreurJournal(`${table} : la clé primaire d'une ligne ne change pas`);
      modifierBrut(db, table, cle, sous(valeurs, changees));
      note(table, cleDe(db, table, avant), 'modifier', sous(avant, changees), sous(valeurs, changees), apercu);
      return lireLigne(db, table, cle);
    },
    /** Supprime une ligne (rien si elle n'existe pas) ; rend la ligne supprimée ou null. */
    supprimer(table, cle) {
      interdire(table);
      const avant = lireLigne(db, table, cle);
      if (!avant) return null;
      supprimerBrut(db, table, cle);
      note(table, cleDe(db, table, avant), 'supprimer', avant, null);
      return avant;
    },
    lignes,
    get nombre() {
      return rang;
    },
    /**
     * Une opération isolée : si `faire` lève, ses écritures et leurs lignes du journal sont défaites (SAVEPOINT) et le rang du journal revient où il en
     * était (aucune lettre fantôme), puis l'erreur remonte. Pour l'essai d'un lot de changements, qui juge chaque opération à part.
     */
    isoler(faire) {
      const rangAvant = rang;
      const lignesAvant = lignes.length;
      db.exec('SAVEPOINT operation_du_lot');
      try {
        const resultat = faire();
        db.exec('RELEASE operation_du_lot');
        return resultat;
      } catch (e) {
        db.exec('ROLLBACK TO operation_du_lot');
        db.exec('RELEASE operation_du_lot');
        rang = rangAvant;
        lignes.length = lignesAvant;
        throw e;
      }
    },
    /** `entete` : un texte gardé entier en tête du résumé, hors de sa troncature (le marqueur des suppressions forcées, décision R223 (6)). */
    terminer(resume, { entete = '' } = {}) {
      db.prepare('UPDATE modification_lot SET resume = ? WHERE id = ?').run(`${entete}${String(resume || 'Modification').slice(0, 500)}`, id);
    },
  };
}

const citeesPar = new WeakMap(); // db -> Map(table visée -> tables qui la citent)
/** Les tables dont une clé étrangère vise `table`. */
function tablesQuiCitent(db, table) {
  let carte = citeesPar.get(db);
  if (!carte) {
    carte = new Map();
    for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
      let liens = [];
      try {
        liens = db.prepare(`PRAGMA foreign_key_list("${name}")`).all();
      } catch {
        continue; // table virtuelle
      }
      for (const f of liens) {
        if (!carte.has(f.table)) carte.set(f.table, new Set());
        carte.get(f.table).add(name);
      }
    }
    citeesPar.set(db, carte);
  }
  return [...(carte.get(table) ?? [])];
}

const cascadesParBase = new WeakMap(); // db -> Map(table visée -> [{ enfant, de: [colonnes], vers: [colonnes], action }])
/**
 * Les clés étrangères ON DELETE CASCADE ou SET NULL qui visent `table` : la table qui cite, ses colonnes, les colonnes visées (la clé primaire si non
 * dites), `action` : 'CASCADE' ou 'SET NULL' (mot_cle.monnaie_id, migration 0113).
 */
function cascadesVers(db, table) {
  let carte = cascadesParBase.get(db);
  if (!carte) {
    carte = new Map();
    for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
      let liens = [];
      try {
        liens = db.prepare(`PRAGMA foreign_key_list("${name}")`).all();
      } catch {
        continue; // table virtuelle
      }
      const parId = new Map();
      for (const f of liens) {
        const action = String(f.on_delete).toUpperCase();
        if (action !== 'CASCADE' && action !== 'SET NULL') continue;
        if (!parId.has(f.id)) parId.set(f.id, { enfant: name, parent: f.table, colonnes: [], action });
        parId.get(f.id).colonnes.push(f);
      }
      for (const { enfant, parent, colonnes, action } of parId.values()) {
        colonnes.sort((a, b) => a.seq - b.seq);
        const vers = colonnes.every((c) => c.to) ? colonnes.map((c) => c.to) : structure(db, parent).cle;
        if (!carte.has(parent)) carte.set(parent, []);
        carte.get(parent).push({ enfant, de: colonnes.map((c) => c.from), vers, action });
      }
    }
    cascadesParBase.set(db, carte);
  }
  return carte.get(table) ?? [];
}

/**
 * Applique les ON DELETE CASCADE et SET NULL du schéma avant de supprimer `ligne` de `table`, quand les clés étrangères sont coupées (PRAGMA
 * foreign_keys = 0 : base vivante refaite par une livraison, mise à jour des règles) : SQLite ne les applique alors pas. CASCADE : la ligne qui cite
 * est retirée (récursif) ; SET NULL : ses colonnes qui citent passent à NULL, la ligne reste (une monnaie supprimée : mot_cle.monnaie_id, migration
 * 0113). Rien n'est noté, comme les actions de SQLite dans la base vivante (aucune table dérivée depuis la 0139).
 */
function supprimerLesCascades(db, table, ligne) {
  for (const { enfant, de, vers, action } of cascadesVers(db, table)) {
    const valeurs = vers.map((c) => ligne[c]);
    if (valeurs.some((v) => v === null || v === undefined)) continue;
    const ou = de.map((c) => `${guillemets(c)} = ?`).join(' AND ');
    if (action === 'SET NULL') {
      db.prepare(`UPDATE "${enfant}" SET ${de.map((c) => `${guillemets(c)} = NULL`).join(', ')} WHERE ${ou}`).run(...valeurs);
      continue;
    }
    for (const e of db.prepare(`SELECT * FROM "${enfant}" WHERE ${ou}`).all(...valeurs)) supprimerLesCascades(db, enfant, e);
    db.prepare(`DELETE FROM "${enfant}" WHERE ${ou}`).run(...valeurs);
  }
}
const clesCoupees = (db) => Number(Object.values(db.prepare('PRAGMA foreign_keys').get() ?? {})[0] ?? 0) === 0;

/** Compare une ligne de la base aux valeurs notées (colonnes de l'objet seulement). */
const correspond = (ligne, valeurs) => Object.entries(valeurs).every(([c, v]) => egal(ligne[c], v));

/**
 * La ligne `ligne` de `table` est-elle citée par une autre (une clé étrangère d'une table qui la cite) ?
 */
function estCitee(db, table, ligne) {
  for (const enfant of tablesQuiCitent(db, table)) {
    const parId = new Map();
    for (const f of db.prepare(`PRAGMA foreign_key_list("${enfant}")`).all()) {
      if (f.table !== table) continue;
      if (!parId.has(f.id)) parId.set(f.id, { de: [], vers: [] });
      parId.get(f.id).de.push(f.from);
      parId.get(f.id).vers.push(f.to);
    }
    for (const { de, vers: versBrut } of parId.values()) {
      const vers = versBrut.some((c) => c === null) ? structure(db, table).cle : versBrut;
      if (vers.some((c) => ligne[c] === null || ligne[c] === undefined)) continue;
      if (db.prepare(`SELECT 1 FROM "${enfant}" WHERE ${de.map((c) => `${guillemets(c)} = ?`).join(' AND ')}`).get(...vers.map((c) => ligne[c]))) return true;
    }
  }
  return false;
}

/**
 * Évalue une modification du journal sur la base telle qu'elle est (règles neuves) et l'écrit si elle passe (écritures brutes : rien n'est noté). Rend { issue, ligne, … } : `ligne` = la ligne trouvée (null si absente), `issue` = 'applique' (réécrite), 'integree' (déjà là), 'derivee'
 * (elle ne note que des colonnes dérivées, voir rejouer), 'fantome' (sa ligne est « fantôme » : créée puis supprimée par le journal, `fantome` vrai,
 * voir rejouer ; rien à écrire, et rien n'est noté : elle est réévaluée à chaque rejeu) ou 'conflit', avec `raison` (le message du rejeu) et `genre` :
 * 'existe_deja' (une insertion dont la ligne existe avec d'autres valeurs), 'suppression' (la ligne a changé depuis sa suppression), 'ligne_supprimee'
 * (une modification d'une ligne qui n'existe plus), 'colonnes' (`colonnes` : celles que les règles ont changées autrement).
 * Les colonnes dérivées (`derivee(table, cle, colonne, m)`) ne sont ni comparées ni écrites. `suivantes` : les modifications en attente plus récentes de la
 * même ligne ({ operation, apres }) ; une colonne qui vaut déjà ce que l'une d'elles y écrit est « déjà là » (règles qui contiennent une partie du
 * journal, ou tout : le site de dev après la livraison de ses propres modifications). `siOrphelines` : tables dont le service ne supprime une ligne que
 * si plus rien ne la cite (le dictionnaire des sources : serveur/edition.mjs#supprimerPage) ; une telle suppression, rejouée alors qu'une ligne la cite
 * encore, n'est pas faite (« integree »).
 * Lève une erreur SQLite si l'écriture est refusée (contrainte) : l'appelant en fait un conflit.
 */
function evaluerUne(db, m0, derivee, suivantes = [], fantome = false, siOrphelines = new Set()) {
  const m = ecritureDAvant0163(ecritureDAvant0178(m0)); // une ligne d'avant la 0178 sur une lecture archivée du Mode Hyper : lue sur mode_hyper_lecture ; une ligne d'avant la 0163 sur race_onglet ou race_magie_onglet : lue sur race ou race_magie.rang_onglet
  // une ligne du journal d'avant les migrations 0153 et 0154 cite l'ancienne clé : traduite (lib/lignes-d-avant-0154.mjs)
  const cle = ligneDAujourdhui(m.table_nom, JSON.parse(m.cle), { cle: true });
  const avant = m.avant === null ? null : ligneDAujourdhui(m.table_nom, JSON.parse(m.avant));
  const apres = m.apres === null ? null : ligneDAujourdhui(m.table_nom, JSON.parse(m.apres));
  structure(db, m.table_nom); // table disparue : erreur
  const sansDerivees = (valeurs) => Object.fromEntries(Object.entries(valeurs).filter(([c]) => !derivee(m.table_nom, cle, c, m)));
  const ligne = lireLigne(db, m.table_nom, cle);
  const conflit = (genre, raison, autres = {}) => ({ issue: 'conflit', genre, raison, ligne, ...autres });
  /**
   * La colonne vaut déjà `valeur`, ou ce qu'une modification plus récente de la ligne y écrit — sauf si elle vaut encore ce que cette modification a
   * trouvé (`avant`) : elle n'est alors pas faite, et se fait (A → B → A : un lot suivant peut compter sur B, un nom libéré, une date intermédiaire). Les
   * lots déjà livrés ne sont jamais rejoués (historique_modification : base-vivante.mjs).
   */
  const encoreAvant = (c) => Boolean(avant && c in avant && egal(ligne[c], avant[c]));
  const deja = (c, valeur) => egal(ligne[c], valeur) || (!encoreAvant(c) && suivantes.some((s) => s.apres && c in s.apres && egal(ligne[c], s.apres[c])));
  // la vie de la ligne finit-elle par une suppression (avant qu'une insertion ne la recrée) ?
  const prochaine = suivantes.find((s) => s.operation === 'inserer' || s.operation === 'supprimer');
  const supprimeePlusTard = prochaine?.operation === 'supprimer';
  if (m.operation === 'inserer') {
    if (!ligne) {
      if (fantome && supprimeePlusTard) return { issue: 'fantome', ligne }; // créée puis supprimée par le journal : rien à rejouer (ses modifications non plus)
      insererBrut(db, m.table_nom, apres);
      return { issue: 'applique', ligne };
    }
    return Object.entries(sansDerivees(apres)).every(([c, v]) => deja(c, v)) ? { issue: 'integree', ligne }
      : conflit('existe_deja', 'la ligne existe déjà dans les règles, avec d’autres valeurs');
  }
  if (m.operation === 'supprimer') {
    if (!ligne) return { issue: fantome ? 'fantome' : 'integree', ligne };
    if (!correspond(ligne, sansDerivees(avant))) {
      // supprimée puis recréée par le journal : la ligne des règles est déjà la nouvelle
      const recreee = suivantes.find((s) => s.operation === 'inserer');
      if (recreee && Object.entries(sansDerivees(recreee.apres)).every(([c, v]) => deja(c, v))) return { issue: 'integree', ligne };
      return conflit('suppression', 'la ligne a changé dans les règles depuis sa suppression');
    }
    if (siOrphelines.has(m.table_nom) && estCitee(db, m.table_nom, ligne)) return { issue: 'integree', ligne }; // le service ne l'aurait pas supprimée
    if (clesCoupees(db)) supprimerLesCascades(db, m.table_nom, ligne);
    supprimerBrut(db, m.table_nom, cle);
    return { issue: 'applique', ligne };
  }
  const voulues = sansDerivees(apres);
  if (!Object.keys(voulues).length) return { issue: 'derivee', ligne };
  if (!ligne) {
    if (!supprimeePlusTard) return conflit('ligne_supprimee', 'la ligne n’existe plus dans les règles');
    return { issue: fantome ? 'fantome' : 'integree', ligne };
  }
  const aEcrire = Object.keys(voulues).filter((c) => !deja(c, voulues[c]));
  if (!aEcrire.length) return { issue: 'integree', ligne };
  const valeurs = {}; // ce qui est écrit, colonne par colonne
  const changees = [];
  for (const c of aEcrire) {
    if (egal(ligne[c], avant?.[c])) valeurs[c] = voulues[c];
    else if (!egal(voulues[c], avant?.[c])) changees.push(c); // les règles ont changé la colonne autrement que le journal
  }
  if (changees.length) return conflit('colonnes', `les règles ont changé ${changees.join(', ')} autrement`, { colonnes: changees });
  if (!Object.keys(valeurs).length) return { issue: 'integree', ligne };
  modifierBrut(db, m.table_nom, cle, valeurs);
  return { issue: 'applique', ligne, ecrites: Object.keys(valeurs), valeurs };
}


/** La clé d'une ligne pour les fantômes : « table\u0000clé » (clé en JSON, colonnes triées). */
const cleDeLigne = (table, cle) => `${table}\u0000${JSON.stringify(Object.fromEntries(Object.entries(cle).sort(([a], [b]) => a.localeCompare(b))))}`;
const cleDeFantome = (m) => cleDeLigne(m.table_nom, ligneDAujourdhui(m.table_nom, JSON.parse(m.cle), { cle: true }));

/**
 * Les références rompues de la table `table` : `rompue` = la première qui ne vise pas une ligne « fantôme » ({ parent }, null s'il n'y en a pas),
 * `cites` = les fantômes visés (« table\u0000clé »). `fantomes` : Map table → Map clé (cleDeLigne) → les valeurs de ses insertions ; une référence
 * qui vise d'autres colonnes que la clé de sa table parente (capacite(specialite_id, classe_id) → specialite(id, classe_id)) vise le fantôme dont une
 * insertion a ces valeurs.
 */
export function referencesRompues(db, table, fantomes = new Map()) {
  const sortie = { rompue: null, cites: [] };
  if (!db.prepare(`PRAGMA foreign_key_check("${table}")`).get()) return sortie;
  const parId = new Map();
  for (const f of db.prepare(`PRAGMA foreign_key_list("${table}")`).all()) {
    if (!parId.has(f.id)) parId.set(f.id, { parent: f.table, de: [], vers: [] });
    parId.get(f.id).de.push(f.from);
    parId.get(f.id).vers.push(f.to);
  }
  for (const { parent, de, vers: versBrut } of parId.values()) {
    const cleParent = structure(db, parent).cle;
    const vers = versBrut.some((c) => c === null) ? cleParent : versBrut;
    const parCle = vers.length === cleParent.length && vers.every((c) => cleParent.includes(c));
    const duParent = fantomes.get(parent);
    const non = de.map((c) => `e.${guillemets(c)} IS NOT NULL`).join(' AND ');
    const egalite = de.map((c, i) => `p.${guillemets(vers[i])} = e.${guillemets(c)}`).join(' AND ');
    const rompues = db.prepare(`SELECT ${de.map((c) => `e.${guillemets(c)}`).join(', ')} FROM "${table}" e WHERE ${non}
      AND NOT EXISTS (SELECT 1 FROM "${parent}" p WHERE ${egalite})`).all();
    for (const r of rompues) {
      let k = null;
      if (parCle) {
        const cle = cleDeLigne(parent, Object.fromEntries(vers.map((c, i) => [c, r[de[i]]])));
        if (duParent?.has(cle)) k = cle;
      } else {
        for (const [cle, valeurs] of duParent ?? []) {
          if (valeurs.some((v) => vers.every((c, i) => egal(v[c], r[de[i]])))) {
            k = cle;
            break;
          }
        }
      }
      if (k) sortie.cites.push(k);
      else sortie.rompue ??= { parent };
    }
  }
  return sortie;
}

/** Une modification du journal telle que la reçoit `applique` (rejouer) : valeurs décodées. */
const decodee = (m) => operationDAujourdhui({
  lot: m.lot_id, rang: m.rang, table: m.table_nom, cle: JSON.parse(m.cle), operation: m.operation,
  avant: m.avant === null ? null : JSON.parse(m.avant), apres: m.apres === null ? null : JSON.parse(m.apres),
});

/**
 * Rejoue toutes les modifications en attente, lot par lot dans l'ordre (ORDRE_DE_REJEU), chaque lot d'un bloc : si l'une de ses modifications est en
 * conflit (ou rompt une clé étrangère des tables touchées), le lot entier est annulé et ses modifications en attente passent « conflit ».
 * À appeler dans une transaction (l'appelant valide) ; les clés étrangères peuvent être suspendues (contrôle explicite par lot).
 * Une colonne qui vaut déjà ce qu'une modification en attente plus récente de la même ligne y écrit est « déjà là » : le journal rejoué sur des
 * règles qui en contiennent une partie ou le tout (deux lots qui modifient la même colonne, une ligne créée puis modifiée) n'est pas en conflit.
 *
 * Point fixe : dans un rejeu, un lot en conflit le reste. Le rejeu se fait donc par passes : chaque lot tombé en conflit est écarté, et la passe
 * recommence sans lui — sans ses modifications parmi les « plus récentes » d'une ligne, ni parmi les lignes fantômes —, jusqu'à ce qu'une passe n'en
 * écarte plus. Le résultat est celui des seuls lots qui passent.
 *
 * Lignes « fantômes » : une ligne que le journal crée puis supprime n'est pas insérée (ses modifications non plus) le temps de cette vie, et une
 * référence vers elle n'est pas rompue tant que la ligne existerait (un bloc de la chronologie lié à la page d'un métier créé puis supprimé : la
 * suppression le détache). Rien n'en est noté (« fantome ») : réévaluées à chaque rejeu. À la fin d'une passe, un fantôme qu'une référence cite encore
 * (le lot qui retirait la citation est en conflit ; une clé étrangère qui ne vise pas la clé primaire, comme capacite(specialite_id, classe_id), est
 * comparée aux valeurs de ses insertions) est écarté : la passe recommence avec sa ligne rejouée comme une autre (créée, modifiée, et supprimée
 * seulement si plus rien ne la cite). Aucune référence ne reste rompue vers une ligne absente.
 *
 * Colonnes dérivées (`derivee(table, cle, colonne)` vrai ; aucune par défaut) : des valeurs que l'édition a calculées depuis d'autres lignes (le corps
 * des pages typées : serveur/edition.mjs#colonneDerivee). Notées comme une valeur figée, elles mettraient en conflit tout lot rejoué sur des règles
 * qui ont changé la page autrement (une autre modification de la même page, une livraison, une création insérée puis modifiée dans le même lot) :
 * elles ne sont ni comparées ni écrites, et l'appelant les refait depuis les lignes rejouées (serveur/edition.mjs#rejouerLeJournal). Une
 * modification qui ne note que des colonnes dérivées suit son lot : « intégrée » quand toutes ses autres modifications le sont, en attente sinon.
 * `applique(m)` est appelée, le rejeu fini, pour chaque modification réappliquée (dérivées comprises), décodée : { lot, rang, table, cle, operation,
 * avant, apres }, et pour chaque ligne créée à la demande d'`adapter` ({ …, operation: 'inserer', synthetique: true }).
 * `horsControleParLot` : des tables dont les clés étrangères ne sont pas contrôlées lot par lot. Ce sont les fiches de personnage (section 13), que la
 * base vivante recopie AVANT le rejeu (base-vivante.mjs#transferer) : une fiche peut citer un don, une spécialité ou une classe qu'un lot SUIVANT crée,
 * et le contrôle d'un lot antérieur qui touche la même table (capacite, specialite, classe) la verrait rompue et mettrait ce lot sans rapport en conflit.
 * L'appelant les contrôle toutes après le rejeu complet.
 * `siOrphelines` : voir evaluerUne (serveur/edition.mjs#rejouerLeJournal : ['source']).
 * (la fonction rendue peut donner un tableau d'écritures quand elle en scinde une : la tête, puis des `suite: true` de même lot et rang)
 * `adapter()` : fabrique, appelée au début de chaque passe (base dans l'état des règles), d'une fonction qui lit une modification notée sous une forme
 * ancienne dans la forme des règles : elle rend la modification à rejouer à sa place, modifiée ou non, avec au besoin `aCreer` : des lignes
 * ([{ table, valeurs }]) créées juste avant elle si elles manquent — dans son lot, annulées avec lui, jamais notées ni comptées
 * (serveur/edition.mjs#ancienneEcritureDesMotsCles : page_tag d'avant la migration 0043 et son mot-clé), avec `sansEffet` : une écriture que les
 * règles n'ont plus de raison de faire, « intégrée » sans rien écrire ni rompre son lot (serveur/edition.mjs#ancienneEcritureDuGlossaire : avant la
 * migration 0056, l'étiquette d'une page qui cite un mot-clé que le glossaire n'a plus) — ou avec `conflit` : le message d'une forme ancienne qui n'a
 * pas d'équivalent, qui met tout son lot en conflit sans le rejouer (serveur/edition-bestiaire.mjs#ancienneEcritureDesCapacites : avant la migration 0044 ;
 * serveur/edition-armures.mjs#ancienneEcritureDesArmures : une défense ou une amélioration de bouclier saisie en un texte qui ne se lit pas exactement
 * dans les cases d'aujourd'hui, demande du propriétaire du 2026-10-17).
 * `avantLeLot(modifications)` : appelée avant les modifications de chaque lot, sur la base telle que le lot la trouve, avec ses modifications (telles
 * qu'adaptées) ; une erreur met le lot en conflit, son message pour raison (serveur/edition.mjs#motsClesEncoreMentionnes : décision R196).
 * `apresLeLot(modifications, issues)` : appelée après les modifications de chaque lot qui passe, dans son lot (avant le contrôle de ses clés étrangères, annulée
 * avec lui), avec ses modifications (telles qu'adaptées) et leurs issues (`applique`, `integree`, `derivee`, `fantome`, dans le même ordre) ; elle écrit ce que le lot entraîne au-delà de ce qu'il note et rend ces écritures, décodées
 * ({ lot, rang, table, cle, operation, avant, apres, … }), passées à `applique` après celles du lot (serveur/edition.mjs#balisesRetireesParLeLot : les
 * balises d'un mot-clé supprimé ou fusionné, au moment où sa suppression est rejouée) ; une erreur met le lot en conflit.
 * @param {{ derivee?: (table: string, cle: object, colonne: string) => boolean, applique?: (m: object) => void, horsControleParLot?: Iterable<string>, siOrphelines?: Iterable<string>, adapter?: () => (m: object) => object, avantLeLot?: (modifications: object[]) => void, apresLeLot?: (modifications: object[], issues: string[]) => object[] }} [options]
 * @returns {{ appliquees: number, integrees: number, conflits: number, lots: number }}
 */
export function rejouer(db, options = {}) {
  const ecartes = new Map(); // lots en conflit d'une passe précédente → leur conflit : la passe suivante les marque sans les rejouer
  const exclus = new Set(); // fantômes écartés (« table\u0000clé ») : rejoués comme des lignes ordinaires
  for (;;) {
    db.exec('SAVEPOINT rejeu_complet');
    const passe = rejouerUneFois(db, options, ecartes, exclus);
    const lots = [...passe.conflits].filter(([lot]) => !ecartes.has(lot));
    const fantomes = passe.aExclure.filter((k) => !exclus.has(k));
    if (!lots.length && !fantomes.length) {
      db.exec('RELEASE rejeu_complet');
      for (const m of passe.appliquees) options.applique?.(m);
      return passe.bilan;
    }
    db.exec('ROLLBACK TO rejeu_complet');
    db.exec('RELEASE rejeu_complet');
    for (const [lot, conflit] of lots) ecartes.set(lot, conflit);
    for (const k of fantomes) exclus.add(k);
  }
}

/**
 * Les lignes fantômes des modifications en attente `modifications` (dans l'ordre), hors `exclus` : Map « table\u0000clé » → { valeurs : celles des
 * insertions dont la vie finit par une suppression } (une ligne créée, supprimée puis recréée est fantôme le temps de sa première vie).
 */
function fantomesDe(modifications, exclus) {
  const parLigne = new Map();
  for (const m of modifications) {
    const k = cleDeFantome(m);
    if (exclus.has(k)) continue;
    if (!parLigne.has(k)) parLigne.set(k, { creation: null, valeurs: [] });
    const l = parLigne.get(k);
    if (m.operation === 'inserer') l.creation = m;
    else if (m.operation === 'supprimer' && l.creation) {
      l.valeurs.push(JSON.parse(l.creation.apres));
      l.creation = null;
    }
  }
  return new Map([...parLigne].filter(([, l]) => l.valeurs.length).map(([k, { valeurs }]) => [k, valeurs]));
}

/**
 * Une passe du rejeu (voir rejouer), sans les lots `ecartes` (marqués « conflit », avec leur conflit) : { bilan, appliquees (décodées, pour
 * `applique`), conflits (Map lot → conflit, ceux d'avant compris), aExclure (fantômes encore cités en fin de passe) }.
 */
function rejouerUneFois(db, {
  derivee = () => false, horsControleParLot = [], siOrphelines = [], adapter = null, avantLeLot = null, apresLeLot = null, remettreLesSynonymes = null,
} = {}, ecartes = new Map(), exclus = new Set()) {
  const horsControle = new Set(horsControleParLot);
  const orphelines = new Set(siOrphelines);
  const appliquees = [];
  const bilan = { appliquees: 0, integrees: 0, conflits: 0, lots: 0 };
  const marquer = db.prepare('UPDATE modification SET etat = ?, detail = ? WHERE lot_id = ? AND rang = ?');
  const conflits = new Map();
  const toutes = db
    .prepare(`SELECT m.* FROM modification m JOIN modification_lot l ON l.id = m.lot_id WHERE m.etat = 'en_attente' ORDER BY ${ORDRE_DE_REJEU}`)
    .all();
  const lotsEcartes = new Set();
  for (const m of toutes) {
    if (!ecartes.has(m.lot_id)) continue;
    marquer.run('conflit', `lot ${m.lot_id} : ${ecartes.get(m.lot_id)}`, m.lot_id, m.rang);
    bilan.conflits += 1;
    lotsEcartes.add(m.lot_id);
    conflits.set(m.lot_id, ecartes.get(m.lot_id));
  }
  bilan.lots += lotsEcartes.size;
  const adapte = adapter ? adapter() : null;
  // l'adaptateur rend une écriture, ou un tableau quand il en scinde une (la tête, puis des écritures `suite: true` qui partagent son lot et son rang :
  // elles comptent pour une seule ligne du journal, marquée d'après toutes)
  const enAttente = toutes.filter((m) => !ecartes.has(m.lot_id)).flatMap((m) => (adapte ? adapte(m) : m));
  const parLot = new Map();
  const parLigne = new Map(); // ligne (table, clé) -> ses modifications en attente, dans l'ordre : { operation, apres }
  const ligneDe = (m) => `${m.table_nom}\u0000${m.cle}`;
  for (const m of enAttente) {
    if (!parLot.has(m.lot_id)) parLot.set(m.lot_id, []);
    parLot.get(m.lot_id).push(m);
    if (!parLigne.has(ligneDe(m))) parLigne.set(ligneDe(m), []);
    parLigne.get(ligneDe(m)).push({ m, operation: m.operation, apres: m.apres === null ? null : JSON.parse(m.apres) });
  }
  const suivantesDe = (m) => {
    const lignes = parLigne.get(ligneDe(m));
    return lignes.slice(lignes.findIndex((s) => s.m === m) + 1);
  };
  const fantomes = fantomesDe(enAttente, exclus);
  const fantomesParTable = new Map();
  for (const [k, valeurs] of fantomes) {
    const table = k.slice(0, k.indexOf('\u0000'));
    if (!fantomesParTable.has(table)) fantomesParTable.set(table, new Map());
    fantomesParTable.get(table).set(k, valeurs);
  }
  for (const [lot, modifications] of parLot) {
    bilan.lots += 1;
    db.exec('SAVEPOINT rejeu_lot');
    const resultats = [];
    const creees = []; // lignes créées à la demande de l'adaptateur (`aCreer`)
    let entrainees = []; // écritures que le lot entraîne au-delà de ce qu'il note (`apresLeLot`)
    const deCote = []; // les synonymes d'une page ou d'un sort que le lot retire ou re-désigne (`deCote` de l'adaptateur) : { motCle, lignes }, remis après le lot
    // une forme ancienne sans équivalent (l'adaptateur dit pourquoi) : le lot en conflit avec son explication, avant qu'une autre de ses modifications
    // n'échoue sans rien expliquer
    const signalee = modifications.find((m) => m.conflit);
    let conflit = signalee ? `${signalee.table_nom} ${signalee.cle} : ${signalee.conflit}` : null;
    if (!conflit && avantLeLot) {
      try {
        avantLeLot(modifications);
      } catch (e) {
        conflit = `avant le lot : ${e.message}`;
      }
    }
    for (const m of conflit ? [] : modifications) {
      let r;
      try {
        if (m.sansEffet) r = { issue: 'integree' }; // une écriture que les règles n'ont plus de raison de faire (adaptateur) : rien d'écrit
        else {
          // les synonymes que porte la page ou le sort que cette ligne retire ou re-désigne : mis de côté AVANT elle (la cascade du schéma les emporterait, ou ils
          // resteraient sur un élément qui n'est plus celui de leur mot-clé), au moment de la ligne (l'élément se lit ici, pas à l'adaptation)
          if (m.deCote && remettreLesSynonymes) {
            const { table, id, vers } = m.deCote;
            const element = lireLigne(db, table, { id });
            const motCle = element?.mot_cle_id ?? null;
            if (motCle !== null && vers !== motCle) {
              const lignes = db.prepare(`SELECT * FROM synonyme WHERE "${table}_id" = ?`).all(id).map((l) => ({ ...l }));
              if (lignes.length) {
                db.prepare(`DELETE FROM synonyme WHERE "${table}_id" = ?`).run(id);
                deCote.push({ motCle, lignes, lot: m.lot_id, rang: m.rang, table, element });
              }
            }
          }
          for (const { table, valeurs } of m.aCreer ?? []) {
            const cle = cleDe(db, table, valeurs);
            if (lireLigne(db, table, cle)) continue;
            insererBrut(db, table, valeurs);
            creees.push({ lot: m.lot_id, rang: m.rang, table, cle, operation: 'inserer', avant: null, apres: valeurs, synthetique: true });
          }
          r = evaluerUne(db, m, derivee, suivantesDe(m), fantomes.has(cleDeFantome(m)), orphelines);
        }
      } catch (e) {
        r = { issue: 'conflit', raison: `écriture refusée : ${e.message}` };
      }
      resultats.push(r);
      if (r.issue === 'conflit') {
        conflit = `${m.table_nom} ${m.cle} : ${r.raison}`;
        break;
      }
    }
    const issues = resultats.map((r) => r.issue);
    if (!conflit && deCote.length) {
      try {
        entrainees = deCote.flatMap((x) => remettreLesSynonymes(db, x));
      } catch (e) {
        conflit = `synonymes d'un élément retiré : ${e.message}`;
      }
    }
    if (!conflit && apresLeLot) {
      try {
        entrainees = [...entrainees, ...(apresLeLot(modifications, issues) ?? [])];
      } catch (e) {
        conflit = `après le lot : ${e.message}`;
      }
    }
    if (!conflit) {
      // clés étrangères des tables touchées ET des tables qui les citent (une suppression peut rompre une référence ailleurs)
      const tables = new Set();
      for (const m of modifications) {
        if (m.sansEffet && !existe(db, m.table_nom)) continue; // une ligne d'une table retirée (mot_cle_categorie, mot_cle_synonyme : migration 0137), sautée par l'adaptateur
        if (!horsControle.has(m.table_nom)) tables.add(m.table_nom);
        for (const t of tablesQuiCitent(db, m.table_nom)) if (!horsControle.has(t)) tables.add(t);
      }
      for (const t of tables) {
        const { rompue } = referencesRompues(db, t, fantomesParTable);
        if (rompue) {
          conflit = `${t} : clé étrangère rompue vers ${rompue.parent}`;
          break;
        }
      }
    }
    if (conflit) {
      db.exec('ROLLBACK TO rejeu_lot');
      db.exec('RELEASE rejeu_lot');
      conflits.set(lot, conflit);
      for (const m of modifications) marquer.run('conflit', `lot ${lot} : ${conflit}`, m.lot_id, m.rang);
      bilan.conflits += modifications.filter((m) => !m.suite).length;
      continue;
    }
    db.exec('RELEASE rejeu_lot');
    const autres = issues.filter((r) => r !== 'derivee');
    const derivees = autres.some((r) => r !== 'integree' && r !== 'fantome') ? 'applique' : 'integree';
    appliquees.push(...creees);
    const issueDe = (i) => (resultats[i].issue === 'derivee' ? derivees : resultats[i].issue);
    // une ligne du journal scindée par l'adaptateur (têtes et `suite`) : « intégrée » seulement si toutes ses écritures le sont, sinon elle reste en attente (notée)
    const lignesAppliquees = new Set(modifications.filter((m, i) => !['integree', 'fantome'].includes(issueDe(i))).map((m) => `${m.lot_id}\u0000${m.rang}`));
    modifications.forEach((m, i) => {
      const issue = issueDe(i);
      if (issue === 'integree') {
        if (!lignesAppliquees.has(`${m.lot_id}\u0000${m.rang}`)) marquer.run('integree', null, m.lot_id, m.rang);
        if (!m.suite) bilan.integrees += 1;
      } else if (issue === 'fantome') {
        if (!m.suite) bilan.integrees += 1; // rien à écrire, rien de noté : réévaluée au prochain rejeu
      } else {
        if (!m.suite) bilan.appliquees += 1;
        appliquees.push(decodee(m));
      }
    });
    appliquees.push(...entrainees);
  }
  // fin de passe : un fantôme qu'une référence cite encore est écarté (rejoué comme une ligne ordinaire à la passe suivante)
  const aExclure = new Set();
  const aVerifier = new Set();
  // (une table que la base n'a plus, comme magie_role depuis la 0144 : ses lignes sont sautées par l'adaptateur, aucune référence à vérifier)
  for (const t of fantomesParTable.keys()) if (existe(db, t)) for (const c of [t, ...tablesQuiCitent(db, t)]) if (!horsControle.has(c)) aVerifier.add(c);
  for (const c of aVerifier) for (const k of referencesRompues(db, c, fantomesParTable).cites) aExclure.add(k);
  return { bilan, appliquees, conflits, aExclure: [...aExclure] };
}

/** Les tables du vocabulaire : les pages et le Glossaire les lisent en direct (GET edition/listes/, GET edition/mots-cles/), la surcouche des pages ne les rejoue pas. */
const TABLES_DU_VOCABULAIRE = new Set(['mot_cle', 'mot_cle_categorie', 'mot_cle_synonyme', 'synonyme', 'mot_cle_ancienne_cle', 'categorie_mot_cle', 'repere']);
/** Les anciennes adresses des pages renommées (R316, migration 0133) : la page 404 les lit au build, aucune page ne les montre. */
const TABLES_DES_ADRESSES = new Set(['page_ancienne_adresse']);
/**
 * Les colonnes qu'une page construite ne montre pas, par table : `mot_cle_id`, que pose l'ancrage (R309, migration 0131), et `slug_adresse`, le segment de
 * l'adresse d'une page renommée (R316, migration 0133 : la page se sert à sa nouvelle adresse après la refabrication).
 */
const COLONNES_SANS_PAGE = Object.freeze({ page: new Set(['mot_cle_id', 'slug_adresse']), sort: new Set(['mot_cle_id']), type_sort: new Set(['mot_cle_id']) });

/**
 * L'état net des lignes que le journal a en attente : une entrée par ligne (table, clé), avec la ligne telle qu'elle est maintenant dans la base
 * (null si elle a été supprimée) et `creee` si elle n'existait pas dans les règles livrées (sa première modification en attente est une insertion).
 * C'est ce que les pages statiques doivent montrer à la place de leur contenu construit. Une page dont le corps a changé a aussi `apercu` : celui de
 * la dernière modification de son corps (null si elle n'en a pas noté).
 * @param {{ tables?: string[], pourLesPages?: boolean }} [filtre]  `pourLesPages` : ce que la surcouche des pages a à réécrire (GET /api/edition/en-attente/), sans les
 *   lignes que les pages lisent en direct (TABLES_DU_VOCABULAIRE : GET edition/listes/ et edition/mots-cles/), ni les anciennes adresses (TABLES_DES_ADRESSES,
 *   R316), ni celles qui ne changent que des colonnes qu'aucune page ne montre (COLONNES_SANS_PAGE : `mot_cle_id` de l'ancrage R309 sur page, sort, type_sort ;
 *   `slug_adresse` d'une page renommée, R316) ; une insertion, une suppression ou une autre colonne sur la même ligne la garde. Le tri se
 *   fait avant lireLigne.
 */
export function lignesEnAttente(db, { tables, pourLesPages = false } = {}) {
  const vues = new Map();
  const toutes = db
    .prepare(
      `SELECT m.table_nom, m.cle, m.operation, m.apres, m.apercu FROM modification m JOIN modification_lot l ON l.id = m.lot_id
       WHERE m.etat = 'en_attente' ORDER BY ${ORDRE_DE_REJEU}`,
    )
    .all();
  for (const m of toutes) {
    if (tables && !tables.includes(m.table_nom)) continue;
    if (pourLesPages && (TABLES_DU_VOCABULAIRE.has(m.table_nom) || TABLES_DES_ADRESSES.has(m.table_nom))) continue;
    const k = `${m.table_nom}\u0000${m.cle}`;
    if (!vues.has(k)) vues.set(k, { table: m.table_nom, cle: JSON.parse(m.cle), creee: m.operation === 'inserer', sansPage: true });
    const apres = m.apres ? JSON.parse(m.apres) : null;
    const cachees = COLONNES_SANS_PAGE[m.table_nom];
    const ecrites = apres ? Object.keys(apres) : [];
    if (!(m.operation === 'modifier' && cachees && ecrites.length && ecrites.every((c) => cachees.has(c)))) vues.get(k).sansPage = false;
    if (m.table_nom === 'page' && apres && 'corps_md' in apres) {
      vues.get(k).apercu = m.apercu === null ? null : JSON.parse(m.apercu);
    }
  }
  const aEnvoyer = [...vues.values()].filter((v) => !(pourLesPages && v.sansPage)).map(({ sansPage, ...v }) => v);
  return aEnvoyer.map((v) => ({ ...v, ligne: lireLigne(db, v.table, v.cle) }));
}
