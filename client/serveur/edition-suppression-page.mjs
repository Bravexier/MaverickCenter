// Supprimer une page de la base AVEC tout ce qui en dépend (décisions R223 (3), R420 et R424 : lot 2 de la suppression forcée d'un mot-clé dont l'adresse
// mène à une page). Une page, c'est selon son type une race (et sa classe raciale, ses ethnies), une classe (ses spécialités, ses dons et leurs pages
// /capacites/…), une magie (ses sorts…), un métier, un don, une fiche de bestiaire, une page de ressources (le catalogue des armes, armures, boucliers et
// accessoires, avec ses lignes), une page du lore ou du guide : tout cela part, noté au journal ligne par ligne (le rejeu et l'annulation d'un lot le
// refont tels quels), et les fiches de personnage qui utilisaient un élément emporté le perdent avec une note datée (fiches-retraits*.mjs, R42, R424 M2).
//
// Trois temps, dans edition-chronologie.mjs#MOT_CLE.supprimer :
//   1. planDeLaPage : ce qui part, LU sans rien écrire (les lignes, dans l'ordre des clés étrangères : les enfants d'abord ; les pages ; les clés à vider) ;
//   2. refusDuPlan : ce qui l'interdit encore, avant toute écriture — un mot-clé verrouillé qui mène à l'une des pages, ou qui est celui de l'une d'elles
//      (R221, R223 (4)) ; jamais le site : une page « nécessaire » (ouverture d'onglet, page lue par le code, fil rouge) part aussi (R424, M1) ;
//   3. executerLePlan : fiches, lignes, pages, menus, par les chemins normaux (journal, mot-clé propre d'une page : edition.mjs#supprimerPage).
//
// La règle d'une clé étrangère d'une ligne vers ce qui part : une clé NOT NULL, ou en cascade dans le schéma, ou listée dans EMPORTE (une classe raciale et sa
// race, un don et sa spécialité) emporte la ligne qui la porte ; une autre (une clé facultative : le peuple dont la race part, l'affinité d'une magie…) est
// seulement vidée. Node seulement, sans dépendance au service : les outils de edition.mjs sont passés (outilsDeLaSuppressionDePage).
import { adresseDeLaPageEnBase } from '../src/lib/adresses-db.mjs';
import { TABLES_HORS_REGLES } from '../src/lib/tables-de-la-base.mjs';
import { buildIndex, resolve, WIKILINK_SOURCE } from '../src/lib/wikilinks-resolution.mjs';
import { cleDe, lireLigne } from './edition-journal.mjs';
import { TABLES_DES_ELEMENTS } from './fiches-retraits-elements.mjs';

/** Les clés facultatives (`table.colonne`) dont la ligne dépend pourtant de ce qu'elle cite : elle part avec lui (R424, M3). */
export const EMPORTE = Object.freeze(new Set([
  'classe.race_id', 'capacite.specialite_id',
  // la ligne d'un Mode Hyper écrite pour une race ou une magie (la contrainte de la table l'exige : race OU magie)
  'mode_hyper_effet.race_id', 'mode_hyper_effet.magie_id', 'mode_hyper_lecture.race_id', 'mode_hyper_lecture.magie_id', 'mode_hyper_lecture.magie2_id',
  // l'ingrédient d'une recette qui est la ressource (la contrainte de la table : une ressource OU une affinité)
  'recette_ingredient.ressource_id',
]));

/**
 * Ce qu'une clé facultative vidée entraîne sur sa ligne (`table.colonne` → valeurs écrites avec elle). Une constante du moteur (`regle_constante`, R367) écrite
 * dans une page (nature « texte ») perd sa page sans perdre sa valeur : la fiche la lit par son identifiant et le moteur refuse de démarrer sans elle
 * (lib/fiche-regles.mjs) ; elle devient un facteur de formule (nature « formule », sans page), la phrase de la page partant avec la page.
 */
export const VIDE_AVEC = Object.freeze({
  'regle_constante.page_id': Object.freeze({ nature: 'formule' }),
  // l'affinité « de la magie » n'a pas de libellé à elle (celui de sa magie) : elle garde celui de la magie qui part
  'affinite.magie_id': (db, ligne) => ({ libelle: db.prepare('SELECT nom FROM magie WHERE id = ?').get(ligne.magie_id)?.nom ?? ligne.id }),
});

/**
 * Les données des pages « catalogue » (R424, M4) : les pages /ressources/armes/, /armures/, /bouclier/ et /accessoires/ sont supprimées avec leurs lignes (les
 * 161 armes, les 242 armures…). Seules les tables des ARTICLES partent ; les tables de classement (familles et types d'armes, emplacements, classes et poids de
 * bouclier, propriétés d'accessoire) restent, ce que la décision ne tranche pas.
 */
export const DONNEES_DES_PAGES_CATALOGUE = Object.freeze({
  'ressources/armes': Object.freeze(['arme']),
  'ressources/armures': Object.freeze(['armure']),
  'ressources/bouclier': Object.freeze(['bouclier']),
  'ressources/accessoires': Object.freeze(['accessoire_effet']),
});

/** Les tables que supprimerPage vide elle-même (ou que le menu et la chronologie traitent à part) : la marche ne les parcourt pas depuis une page. */
const ENFANTS_DE_LA_PAGE_TRAITES_A_PART = new Set(['alias', 'page_tag', 'page_source', 'page_ancienne_adresse', 'synonyme', 'evenement_extrait', 'regles_onglet_entree']);

const guillemets = (n) => `"${n}"`;

/**
 * Le texte sans les liens vers les pages `visees` (R223 (3) : « le lien devient son texte ») : un `[[Cible]]` ou `[[Cible|texte]]` qui y mène donne son texte
 * affiché, un lien Markdown `[texte](adresse)` écrit vers l'une d'elles aussi. `index` : buildIndex des pages ; `adresses` : Map(page → formes écrites de son adresse).
 */
export function sansLesLiensVers(texte, visees, index, adresses) {
  if (typeof texte !== 'string' || !texte) return texte;
  const versUneVisee = (cible) => {
    const r = resolve(index, cible.trim());
    return (r?.entry ? [r.entry] : r?.ambiguous ?? []).some((e) => visees.has(e.id));
  };
  let sortie = texte.replace(new RegExp(WIKILINK_SOURCE, 'g'), (m, cible, libelle) => (versUneVisee(cible) ? (libelle ?? cible).trim() : m));
  const formes = new Set([...visees].flatMap((id) => adresses.get(id) ?? []));
  sortie = sortie.replace(/\[([^\]]*)\]\(([^)\s]*)\)/g, (m, libelle, url) => (formes.has(url.replace(/^\/+|\/+$/g, '').replace(/[#?].*$/, '')) ? libelle : m));
  return sortie;
}
const cache = new WeakMap();

/**
 * Les clés facultatives que ce service ne vide ni n'emporte : la base les lie à la ligne qui part (le CHECK de `type_degats` fixe la magie de chaque type de
 * dégâts), un changement de structure serait nécessaire ; la suppression est refusée avant toute écriture, avec ce motif.
 */
export const REFUSEES = Object.freeze({
  'type_degats.magie_id': 'un type de dégâts est lié à sa magie par la structure de la base (type_degats : la magie est fixée par l’identifiant du type)',
});

/** La base refuse-t-elle de vider `colonnes` de cette ligne (une contrainte la lie à ce qui part) ? Essayé sous un point de reprise ouvert par l'appelant. */
function videRefuse(db, table, cle, colonnes, avec) {
  const valeurs = { ...Object.fromEntries(colonnes.map((c) => [c, null])), ...avec };
  const ou = Object.keys(cle).map((c) => `${guillemets(c)} = ?`).join(' AND ');
  try {
    db.prepare(`UPDATE ${guillemets(table)} SET ${Object.keys(valeurs).map((c) => `${guillemets(c)} = ?`).join(', ')} WHERE ${ou}`).run(...Object.values(valeurs), ...Object.values(cle));
    return false;
  } catch (e) {
    return e?.errcode !== undefined && (e.errcode & 0xff) === 19; // une contrainte (CHECK, UNIQUE, NOT NULL) ; une base en lecture seule ne dit rien
  }
}

/** Les clés étrangères de chaque table des règles : Map(table parente → [{ table, colonnes, vers, notnull, cascade }]). */
function enfantsDe(db) {
  if (cache.has(db)) return cache.get(db);
  const sortie = new Map();
  const exclues = new Set(TABLES_HORS_REGLES);
  for (const { name: table } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()) {
    if (exclues.has(table) || !/^[a-z0-9_]+$/.test(table)) continue;
    const infos = new Map(db.prepare(`PRAGMA table_info("${table}")`).all().map((c) => [c.name, c]));
    const parId = new Map();
    for (const f of db.prepare(`PRAGMA foreign_key_list("${table}")`).all()) {
      if (!parId.has(f.id)) parId.set(f.id, []);
      parId.get(f.id)[f.seq] = f;
    }
    for (const liens of parId.values()) {
      const parent = liens[0].table;
      const vers = liens.map((f) => f.to ?? db.prepare(`PRAGMA table_info("${parent}")`).all().find((c) => c.pk === 1)?.name);
      const colonnes = liens.map((f) => f.from);
      const entree = {
        table, colonnes, vers, notnull: colonnes.every((c) => infos.get(c)?.notnull === 1), cascade: liens[0].on_delete === 'CASCADE',
      };
      if (!sortie.has(parent)) sortie.set(parent, []);
      sortie.get(parent).push(entree);
    }
  }
  cache.set(db, sortie);
  return sortie;
}

/** La clé d'une ligne de la table (valeurs de sa clé primaire). */
const cleDeLaLigne = (db, table, ligne) => cleDe(db, table, ligne);

/** La table est-elle l'extension d'une page (sa clé `id` est celle d'une page : race, classe, don, métier, magie…) ? */
function pageDeLaLigne(db, table, ligne) {
  if (table === 'page') return null;
  const lien = enfantsDe(db).get('page')?.find((e) => e.table === table && e.colonnes.length === 1 && e.colonnes[0] === 'id' && e.vers[0] === 'id');
  return lien && lireLigne(db, 'page', { id: ligne.id }) ? ligne.id : null;
}

/**
 * Ce que la suppression de la page `pageId` emporte, sans rien écrire. Rend
 * { pages: [ids, dans l'ordre de suppression], ops: [{ op: 'ligne' | 'vider' | 'ecart' | 'page', … }], lignes: Map(table → [clés]), onglets: [ids touchés],
 *   menu: [{ id, onglet_id, page_id }] } ; `ops` est l'ordre d'écriture (les enfants d'abord).
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} pageId
 */
export function planDeLaPage(db, pageId) {
  const enfants = enfantsDe(db);
  const plan = { racine: pageId, pages: [], ops: [], lignes: new Map(), menu: [], onglets: [] };
  const vus = new Set();
  const compte = (table, ligne) => {
    if (!plan.lignes.has(table)) plan.lignes.set(table, []);
    plan.lignes.get(table).push(ligne);
  };

  function marcher(table, ligne) {
    const cle = cleDeLaLigne(db, table, ligne);
    const marque = `${table}\u0000${JSON.stringify(cle)}`;
    if (vus.has(marque)) return;
    vus.add(marque);
    for (const e of enfants.get(table) ?? []) {
      if (table === 'page' && ENFANTS_DE_LA_PAGE_TRAITES_A_PART.has(e.table)) continue;
      const valeurs = e.vers.map((c) => ligne[c]);
      if (valeurs.some((v) => v === null || v === undefined)) continue;
      const ou = e.colonnes.map((c) => `${guillemets(c)} = ?`).join(' AND ');
      for (const enfant of db.prepare(`SELECT * FROM ${guillemets(e.table)} WHERE ${ou}`).all(...valeurs)) {
        const cleDeEnfant = cleDeLaLigne(db, e.table, enfant);
        const avec = (() => {
          const v = VIDE_AVEC[`${e.table}.${e.colonnes[0]}`] ?? {};
          return typeof v === 'function' ? v(db, enfant) : v;
        })();
        // une clé facultative que la base ne laisse pas vider (une contrainte la lie à ce qui part) emporte aussi sa ligne ; REFUSEES : la base l'interdit
        const emporte = e.notnull || e.cascade || EMPORTE.has(`${e.table}.${e.colonnes[0]}`)
          || (!REFUSEES[`${e.table}.${e.colonnes[0]}`] && videRefuse(db, e.table, cleDeEnfant, e.colonnes, avec));
        if (emporte) marcher(e.table, enfant);
        else {
          const k = `${e.table}\u0000${JSON.stringify(cleDeLaLigne(db, e.table, enfant))}`;
          // une ligne qui part elle-même n'est pas vidée d'abord ; vidée une seule fois par colonne
          plan.ops.push({ op: 'vider', table: e.table, cle: cleDeEnfant, colonnes: e.colonnes, avec, marque: `${k}\u0000${e.colonnes.join(',')}` });
        }
      }
    }
    // la classe raciale d'une race : la classe « Hybride Animal » qui porte son nom (aucune clé étrangère : lib/races-db.mjs, lib/race-kinds.mjs) part avec elle (R424, M3)
    if (table === 'race' && typeof ligne.id === 'string') {
      const slug = ligne.id.replace(/^races\//, '');
      for (const c of db.prepare("SELECT * FROM classe WHERE categorie_id = 'classe-hybride-animal' AND nom_cle = ?").all(slug)) marcher('classe', c);
    }
    // les ressources du catalogue : les lignes de leurs tables d'articles
    if (table === 'page' && DONNEES_DES_PAGES_CATALOGUE[ligne.id]) {
      for (const t of DONNEES_DES_PAGES_CATALOGUE[ligne.id]) {
        if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t)) continue;
        for (const l of db.prepare(`SELECT * FROM ${guillemets(t)}`).all()) marcher(t, l);
      }
    }
    // ce que le journal ne tient pas par une clé étrangère : l'écart entre sources noté sur la ligne
    if (typeof ligne.id === 'string' && db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ecart_source'").get()) {
      for (const l of db.prepare('SELECT * FROM ecart_source WHERE entite_table = ? AND entite_id = ?').all(table, ligne.id)) {
        plan.ops.push({ op: 'ligne', table: 'ecart_source', cle: cleDeLaLigne(db, 'ecart_source', l), ligne: l });
      }
    }
    if (table === 'page') {
      for (const m of db.prepare('SELECT id, onglet_id, page_id FROM regles_onglet_entree WHERE page_id = ?').all(ligne.id)) plan.menu.push(m);
      plan.pages.push(ligne.id);
      plan.ops.push({ op: 'page', id: ligne.id, ligne, cle });
      return;
    }
    plan.ops.push({ op: 'ligne', table, cle, ligne });
    compte(table, cle);
    // l'extension d'une page (race, classe, don, métier, magie…) : sa page part avec elle
    const page = pageDeLaLigne(db, table, ligne);
    if (page) marcher('page', lireLigne(db, 'page', { id: page }));
  }

  const racine = lireLigne(db, 'page', { id: pageId });
  // les essais de « vider » (videRefuse) sont défaits : la lecture du plan n'écrit rien
  db.exec('SAVEPOINT plan_de_la_page');
  try {
    if (racine) marcher('page', racine);
  } finally {
    db.exec('ROLLBACK TO plan_de_la_page');
    db.exec('RELEASE plan_de_la_page');
  }
  // les « vider » d'une ligne qui part elle-même n'ont pas lieu d'être ; ceux d'une même colonne ne comptent qu'une fois
  const partent = new Set(plan.ops.filter((o) => o.op === 'ligne').map((o) => `${o.table}\u0000${JSON.stringify(o.cle)}`));
  const dejaVus = new Set();
  plan.ops = plan.ops.filter((o) => {
    if (o.op !== 'vider') return true;
    if (partent.has(`${o.table}\u0000${JSON.stringify(o.cle)}`) || dejaVus.has(o.marque)) return false;
    dejaVus.add(o.marque);
    return true;
  });
  // les « vider » d'abord : une ligne qui cite ce qui part (clé facultative) ne doit plus le citer quand il disparaît
  plan.ops = [...plan.ops.filter((o) => o.op === 'vider'), ...ordonner(db, plan.ops.filter((o) => o.op !== 'vider'))];
  plan.onglets = [...new Set(plan.menu.map((m) => m.onglet_id))];
  return plan;
}

/**
 * Les suppressions de lignes et de pages dans l'ordre des clés étrangères : une ligne qui en cite une autre (même par une clé facultative, qu'une autre branche de la
 * marche a trouvée) part avant elle ; sinon l'ordre de la marche est gardé.
 */
function ordonner(db, ops) {
  const enfants = enfantsDe(db);
  const noeuds = ops.filter((o) => o.op === 'ligne' || o.op === 'page');
  const marque = (o) => `${o.op === 'page' ? 'page' : o.table}\u0000${JSON.stringify(o.cle)}`;
  const index = new Map(noeuds.map((o) => [marque(o), o]));
  const avant = new Map();
  for (const o of noeuds) {
    const table = o.op === 'page' ? 'page' : o.table;
    const dependances = [];
    for (const e of enfants.get(table) ?? []) {
      const valeurs = e.vers.map((c) => o.ligne[c]);
      if (valeurs.some((v) => v === null || v === undefined)) continue;
      const ou = e.colonnes.map((c) => `${guillemets(c)} = ?`).join(' AND ');
      for (const enfant of db.prepare(`SELECT * FROM ${guillemets(e.table)} WHERE ${ou}`).all(...valeurs)) {
        const n = index.get(`${e.table}\u0000${JSON.stringify(cleDeLaLigne(db, e.table, enfant))}`);
        if (n && n !== o) dependances.push(n);
      }
    }
    avant.set(o, dependances);
  }
  const sortie = [];
  const etat = new Map();
  const visiter = (o) => {
    if (etat.get(o)) return;
    etat.set(o, true);
    for (const d of avant.get(o) ?? []) visiter(d);
    sortie.push(o);
  };
  for (const o of ops) {
    if (o.op === 'ligne' || o.op === 'page') visiter(o);
    else sortie.push(o);
  }
  return sortie;
}

/** Les identifiants (clé d'une colonne) des lignes qui partent, par table : Map(table → [id]). Une clé composée n'est pas listée (aucune fiche ne la cite). */
export function identifiantsDuPlan(db, plan) {
  const sortie = new Map();
  for (const [table, cles] of plan.lignes) {
    const ids = cles.map((c) => (Object.keys(c).length === 1 ? Object.values(c)[0] : null)).filter((v) => v !== null && v !== undefined);
    if (ids.length) sortie.set(table, ids);
  }
  // les pages (ressources : le catalogue détaché des fiches par `ressource`)
  return sortie;
}

/** Les tables dont les fiches sont retirées par fiches-retraits.mjs#retirerDesFiches, #detacherDesFiches et fiches-retraits-elements.mjs. */
export const TABLES_COUVERTES_PAR_LES_FICHES = Object.freeze(['metier', 'specialite', 'magie_specialisation', 'capacite', 'sort', 'arme', 'ressource', ...TABLES_DES_ELEMENTS]);

/** Les tables dont le texte d'une ligne cite des pages et qu'un plan défait, pour la liste affichée avant l'envoi. */
export function resumeDuPlan(db, plan) {
  const nom = (id) => db.prepare('SELECT titre FROM page WHERE id = ?').get(id)?.titre ?? id;
  return {
    pages: plan.pages.map((id) => ({ id, titre: nom(id) })),
    lignes: [...plan.lignes].map(([table, cles]) => ({ table, n: cles.length })).sort((a, b) => b.n - a.n || a.table.localeCompare(b.table)),
  };
}

/**
 * Les outils de l'exécution d'un plan, liés au service.
 * @param {{ ErreurEdition: Function, supprimerPage: Function, ANCRAGE: object, motsClesPropres: Function, retirerDesFiches: Function, detacherDesFiches: Function,
 *   retirerLesElementsDesFiches: Function, fichesNonCouvertes: Function, citationsDesPages: Function, motsClesVerrouillesQuiYMenent: Function,
 *   modifier: Function, colonneDerivee: Function, nonReecrites: Function, remplacerLesMentions: Function }} o
 */
export function outilsDeLaSuppressionDePage(o) {
  const { ErreurEdition, supprimerPage, ANCRAGE, motsClesPropres, retirerDesFiches, detacherDesFiches, retirerLesElementsDesFiches, fichesNonCouvertes, citationsDesPages, motsClesVerrouillesQuiYMenent,
    modifier, colonneDerivee, nonReecrites, remplacerLesMentions } = o;

  /** La première clé à vider que la structure de la base interdit (REFUSEES), en erreur 409, ou null. */
  function viderImpossible(db, plan) {
    const op = plan.ops.find((o) => o.op === 'vider' && REFUSEES[`${o.table}.${o.colonnes[0]}`]);
    if (!op) return null;
    return new ErreurEdition(409, `Sa page ne se supprime pas : ${REFUSEES[`${op.table}.${op.colonnes[0]}`]} ; ce cas attend un changement de structure.`, { table: op.table, cle: op.cle, colonnes: op.colonnes });
  }

  /** Les citations d'une des pages du plan qui ne partent pas avec lui : [{ table, cle, colonne, comment }] (sans le mot-clé propre d'une page, qui part avec elle). */
  function citationsRestantes(db, plan) {
    const partent = new Set(plan.pages);
    const memes = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    return [...citationsDesPages(db, plan.pages, { sansSonMotCle: true }).values()].flat()
      .filter((c) => !(c.table === 'page' && partent.has(c.cle.id)) && !(plan.lignes.get(c.table) ?? []).some((k) => memes(k, c.cle)));
  }

  /**
   * Ce que la suppression de la page change dans les textes qui la citent (R223 (3)) : { motsCles: [ids dont l'adresse est vidée], textes: [{ table, cle, colonne }]
   * réécrits sans le lien, bloquantes: [citations] que le site ne sait pas réécrire (une colonne hors du modèle de l'édition) }. `sauf` : le mot-clé supprimé.
   */
  function liensARetoucher(db, plan, { sauf = null, gel = true } = {}) {
    const motsCles = new Set();
    const textes = new Map();
    const liens = [];
    for (const c of citationsRestantes(db, plan)) {
      if (c.comment === 'mot-cle') {
        if (c.cle.id !== sauf) motsCles.add(c.cle.id);
      } else if ((c.comment === 'lien' || c.comment === 'adresse') && !(c.table === 'page' && colonneDerivee(c.table, c.cle, c.colonne))) {
        liens.push(c); // une colonne dérivée est refaite par la dérivation de sa ligne
      }
    }
    const bloquantes = nonReecrites(db, liens, { gel });
    for (const c of liens) {
      if (!bloquantes.includes(c)) textes.set(`${c.table}\u0000${JSON.stringify(c.cle)}\u0000${c.colonne}`, { table: c.table, cle: c.cle, colonne: c.colonne });
    }
    return { motsCles: [...motsCles], textes: [...textes.values()], bloquantes };
  }

  /** Les liens vers les pages du plan deviennent leur texte, l'adresse d'un autre mot-clé qui y mène est vidée (R223 (3)) ; le mot-clé reste. Rend les nombres. */
  function retoucherLesLiens(ctx, plan, { sauf = null } = {}) {
    const { db, w } = ctx;
    const { motsCles, textes } = liensARetoucher(db, plan, { sauf, gel: ctx.gel !== false });
    const visees = new Set(plan.pages);
    const pages = db.prepare('SELECT id, type, slug, titre FROM page').all();
    const alias = new Map();
    for (const a of db.prepare('SELECT page_id, texte FROM alias ORDER BY page_id, ordre').all()) (alias.get(a.page_id) ?? alias.set(a.page_id, []).get(a.page_id)).push(a.texte);
    const index = buildIndex(pages.map((p) => ({ id: p.id, type: p.type, slug: p.slug, title: p.titre, aliases: alias.get(p.id) ?? [] })));
    const adresses = new Map(plan.pages.map((id) => {
      const a = adresseDeLaPageEnBase(db, id).replace(/^\/+|\/+$/g, '');
      return [id, [a, id, `regles/${id.replace(/^guide\//, '')}`]];
    }));
    for (const id of motsCles) modifier(ctx, { op: 'modifier', table: 'mot_cle', cle: { id }, valeurs: { url: null } }, { reecriture: true });
    let reecrits = 0;
    for (const t of textes) {
      const ligne = lireLigne(db, t.table, t.cle);
      if (!ligne) continue;
      const apres = sansLesLiensVers(ligne[t.colonne], visees, index, adresses);
      if (apres === ligne[t.colonne]) continue;
      if (t.table === 'page' && t.colonne === 'definition') w.modifier('page', t.cle, { definition: apres });
      else modifier(ctx, { op: 'modifier', table: t.table, cle: cleDe(db, t.table, ligne), valeurs: { [t.colonne]: apres } }, { reecriture: true });
      reecrits += 1;
    }
    return { motsCles: motsCles.length, textes: reecrits };
  }

  /**
   * Ce qui interdit encore la suppression (avant toute écriture), ou null : un mot-clé verrouillé qui mène à l'une des pages (R221, `mots_cles_verrouilles`),
   * ou qui est le mot-clé propre d'une page, d'un sort (R309 : `motsClesPropres`) ; `sauf` : le mot-clé qu'on supprime (son lien disparaît avec lui).
   */
  function refusDuPlan(db, plan, { sauf = null, gel = true } = {}) {
    const ids = plan.pages;
    const citations = [...citationsDesPages(db, ids, { sansSonMotCle: true }).values()].flat().filter((c) => !(c.table === 'mot_cle' && c.cle.id === sauf));
    const verrouilles = motsClesVerrouillesQuiYMenent(db, citations);
    if (verrouilles.length) {
      const noms = verrouilles.map((m) => `« ${m.libelle} »`).join(', ');
      return new ErreurEdition(409, `Sa page ne se supprime pas : ${verrouilles.length > 1 ? `les mots-clés verrouillés ${noms} y mènent` : `le mot-clé verrouillé ${noms} y mène`} (décisions R221, R223 (4)).`,
        { mots_cles_verrouilles: verrouilles });
    }
    // une clé facultative qui ne peut pas être vidée (une contrainte de la base la lie à ce qui part : le type de dégâts d'une magie) : avant toute écriture
    const vide = viderImpossible(db, plan);
    if (vide) return vide;
    const { bloquantes } = liensARetoucher(db, plan, { sauf, gel });
    if (bloquantes.length) {
      return new ErreurEdition(409, `Sa page ne se supprime pas : ${bloquantes.length} lien(s) y mènent dans un texte que le site ne sait pas réécrire (${[...new Set(bloquantes.map((c) => c.libelle))].slice(0, 5).join(', ')}) ; retirez-les d’abord.`,
        { citations: bloquantes });
    }
    // R424 (5) : le mot-clé propre d'une page (ou d'un sort) emportée, non verrouillé, cité ailleurs, n'est plus un refus : ses mentions sont remplacées par leur texte
    // (executerLePlan) ; seul reste refusé le verrou, ou une mention que le site ne sait pas réécrire (nonReecrites)
    const sorts = (plan.lignes.get('sort') ?? []).map((c) => c.id);
    const aVerifier = [['page', ids, (id) => `La page « ${db.prepare('SELECT titre FROM page WHERE id = ?').get(id)?.titre ?? id} »`], ['sort', sorts, (id) => `Le sort « ${id} »`]];
    for (const [table, cles, nom] of aVerifier) {
      for (const [id, m] of motsClesPropres(db, table, cles, { avec: ids })) {
        if (m.verrou) {
          return new ErreurEdition(409, `${nom(id)} ne se supprime pas : son mot-clé « ${m.libelle} » est verrouillé (décisions R221, R223 (4)).`,
            { mots_cles_verrouilles: [{ id: m.id, libelle: m.libelle }] });
        }
        const bloquantes = nonReecrites(db, m.mentions, { gel });
        if (bloquantes.length) {
          return new ErreurEdition(409, `${nom(id)} ne se supprime pas : son mot-clé « ${m.libelle} » est cité par ${bloquantes.length} texte(s) que le site ne sait pas réécrire ; retirez d’abord ces mentions.`,
            { citations: m.mentions, mentions_bloquantes: bloquantes });
        }
      }
    }
    return null;
  }

  /** Les fiches de personnage qu'un plan touche, SANS rien écrire (la transaction de l'appelant n'est pas touchée : un point de reprise défait les retraits). */
  function fichesDuPlan(db, plan, retirer) {
    db.exec('SAVEPOINT apercu_du_plan');
    try {
      const acc = new Map();
      retirer(db, plan, acc);
      return acc;
    } finally {
      db.exec('ROLLBACK TO apercu_du_plan');
      db.exec('RELEASE apercu_du_plan');
    }
  }

  /** Retire des fiches ce que le plan emporte (SQL direct, notes dans `acc`) : à faire AVANT les écritures du plan. */
  function retirerDesFichesLePlan(db, plan, acc) {
    const parTable = identifiantsDuPlan(db, plan);
    const ids = (t) => parTable.get(t) ?? [];
    retirerDesFiches(db, { metiers: ids('metier'), specialites: ids('specialite'), specialisations: ids('magie_specialisation'), capacites: ids('capacite'), sorts: ids('sort'), armes: ids('arme') }, acc);
    detacherDesFiches(db, ids('ressource'), acc);
    retirerLesElementsDesFiches(db, parTable, acc);
    const restes = fichesNonCouvertes(db, parTable, { couvertes: TABLES_COUVERTES_PAR_LES_FICHES });
    if (restes.length) {
      throw new ErreurEdition(409, `Cette page ne se supprime pas : des fiches de personnage citent encore ${restes.map((r) => `${r.table}.${r.colonne} → ${r.parent}`).join(', ')} (ce cas attend une décision du propriétaire).`, { fiches: restes });
    }
    return acc;
  }

  /** La suppression d'une ligne d'un élément qui porte un mot-clé propre (un sort, R309) : le mot-clé est contrôlé avant, retiré après. */
  function supprimerUneLigne(ctx, op, motsCles) {
    const { w } = ctx;
    if (op.table === 'sort') {
      const motCle = motsCles.get(op.cle.id) ?? null;
      const element = w.supprimer('sort', op.cle);
      if (motCle !== null) ANCRAGE.retirerLeMotCle(ctx, motCle, { element });
      else ANCRAGE.repereApresLAnnulation(ctx, element);
      return;
    }
    w.supprimer(op.table, op.cle);
  }

  /**
   * Les entrées de menu des pages qui partent, puis l'adaptation des onglets (R424, M1) : la page d'ouverture d'un onglet qui part cède sa place à la première
   * page restante de l'onglet ; un onglet sans plus aucune page disparaît avec ses entrées restantes (liens, « bientôt »).
   */
  function adapterLesOnglets(ctx, plan) {
    const { db, w } = ctx;
    for (const m of plan.menu) w.supprimer('regles_onglet_entree', { id: m.id });
    for (const id of plan.onglets) {
      const onglet = lireLigne(db, 'regles_onglet', { id });
      if (!onglet) continue;
      const restantes = db.prepare('SELECT * FROM regles_onglet_entree WHERE onglet_id = ? ORDER BY rang, id').all(id);
      const pages = restantes.filter((e) => e.page_id !== null);
      if (!pages.length) {
        for (const e of restantes) w.supprimer('regles_onglet_entree', { id: e.id });
        w.supprimer('regles_onglet', { id });
      } else if (!pages.some((e) => e.page_id === onglet.ouverture_page_id)) {
        w.modifier('regles_onglet', { id }, { ouverture_page_id: pages[0].page_id });
      }
    }
  }

  /**
   * Écrit le plan : les fiches (notes dans ctx.retraits), les clés vidées, les lignes (enfants d'abord), les pages (par supprimerPage : alias, étiquettes,
   * sources, anciennes adresses, mot-clé propre), le menu. Rend le nombre de lignes et de pages supprimées.
   */
  function executerLePlan(ctx, plan, { sauf = null } = {}) {
    const { db, w } = ctx;
    retirerDesFichesLePlan(db, plan, ctx.retraits);
    const liens = retoucherLesLiens(ctx, plan, { sauf });
    const propres = motsClesPropres(db, 'page', plan.pages, { avec: plan.pages });
    const sorts = motsClesPropres(db, 'sort', (plan.lignes.get('sort') ?? []).map((c) => c.id), { avec: plan.pages });
    for (const [id, m] of sorts) {
      if (m.verrou) throw new ErreurEdition(409, `Le sort « ${id} » ne se supprime pas : son mot-clé « ${m.libelle} » est verrouillé (décisions R221, R223 (4)).`, { mots_cles_verrouilles: [{ id: m.id, libelle: m.libelle }] });
    }
    // R424 (5) : les mentions du mot-clé propre d'une page ou d'un sort emporté sont remplacées par leur texte affiché, comme celles du mot-clé forcé
    let mentions = 0;
    for (const m of [...propres.values(), ...sorts.values()]) {
      if (!m.mentions.length) continue;
      const { balises, etiquettes } = remplacerLesMentions(ctx, { id: m.id }, m.mentions);
      mentions += balises + etiquettes;
    }
    if (mentions) {
      const restent = [...motsClesPropres(db, 'page', plan.pages, { avec: plan.pages }).values(), ...motsClesPropres(db, 'sort', (plan.lignes.get('sort') ?? []).map((c) => c.id), { avec: plan.pages }).values()]
        .flatMap((m) => m.mentions);
      if (restent.length) throw new ErreurEdition(409, `Cette page ne se supprime pas : ${restent.length} mention(s) d’un mot-clé propre restent après le remplacement (un texte que le site ne sait pas réécrire) ; rien n’est écrit.`, { citations: restent });
    }
    const motsClesDesSorts = new Map([...sorts].map(([id, m]) => [id, m.id]));
    adapterLesOnglets(ctx, plan);
    let lignes = 0;
    for (const op of plan.ops) {
      if (op.op === 'vider') {
        w.modifier(op.table, op.cle, { ...Object.fromEntries(op.colonnes.map((c) => [c, null])), ...op.avec });
      } else if (op.op === 'ligne') {
        supprimerUneLigne(ctx, op, motsClesDesSorts);
        lignes += 1;
      } else if (op.op === 'page') {
        // son mot-clé propre, contrôlé plus haut sur tout le plan (les mentions d'une page qui part avec elle ne comptent pas) ; la protection d'une page du guide ne vaut plus (R424, M1)
        supprimerPage(ctx, op.id, { motCle: propres.get(op.id)?.id ?? null, sansProtection: true });
      }
    }
    return { lignes, pages: plan.pages.length, liens, mentions };
  }

  return { refusDuPlan, executerLePlan, fichesDuPlan, retirerDesFichesLePlan, liensARetoucher };
}
