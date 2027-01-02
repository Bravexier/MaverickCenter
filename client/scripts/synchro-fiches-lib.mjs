// Synchronisation des fiches de personnages de la production vers le site de dev (décision R405 ; docs/serveur.md, « Synchronisation des fiches de la production »).
// Lancée à la toute fin d'une activation (deploy/installateur/activer.sh), sur une copie `sqlite3 .backup` de la base de la production et sur la base vivante du dev.
//
// Règles (choix du propriétaire) :
//  1. une fiche de la production (prétirés compris) est copiée sur le dev ; si le dev l'a déjà, la production écrase (la fiche et toutes ses parties) ;
//  2. une fiche que la production a supprimée est effacée du dev, si le dev l'a reçue de la production (son identifiant est dans la TRACE) ;
//  3. une fiche du dev qui n'est ni dans la production ni dans la trace (créée sur le dev) n'est jamais touchée.
// Rien de tout cela ne demande de migration : la trace est un fichier JSON à côté de la base du dev, hors schéma.
//
// Ce que le module ne suppose pas : les tables filles se recensent dans le schéma (clés étrangères vers `personnage` en ON DELETE CASCADE), jamais par une liste, hors les
// exceptions de TABLES_HORS_PERIMETRE (la galerie cite aussi la fiche en cascade, mais a sa propre copie : R450) ; les colonnes
// se copient par leur nom (communes aux deux bases) ; les comptes se retrouvent par l'identifiant Discord (`utilisateur.discord_id`, immuable), jamais par `utilisateur.id`.
// Aucune interpolation sans vérification : un nom de table ou de colonne vient de sqlite_master / PRAGMA table_info des deux bases.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { COLONNES_DEPLACEES, materiauxDuBouclierDAvant, TABLES_DEPLACEES } from '../src/lib/fiche-format.mjs';

export const FORMAT_DE_LA_TRACE = 'maverick-synchro-fiches/1';
export const FORMAT_DU_RAPPORT = 'maverick-synchro-fiches-rapport/1';
/** Tables qui citent `personnage` sans en être une partie : hors du périmètre (la synchro n'écrit ni dans les groupes de jeu, ni dans le personnage choisi pour le robot Discord, propre à chaque site, ni dans la galerie, qui a sa propre copie : R450). */
export const TABLES_HORS_PERIMETRE = Object.freeze(['galerie_image', 'groupe_membre', 'personnage_choisi']);
/** Niveau d'un compte créé par la synchro : le moindre ; la connexion Discord du compte le recalcule (R310), et le niveau d'un compte existant n'est jamais touché. */
export const NIVEAU_D_UN_COMPTE_CREE = 'observateur';
/** Nombre de sauvegardes de la base du dev gardées avant synchro. */
export const SAUVEGARDES_GARDEES = 3;

export class ErreurDeSynchro extends Error {}

const q = (nom) => `"${String(nom).replaceAll('"', '""')}"`;
const instantDe = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

const tablesDe = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((l) => l.name);
const colonnesDe = (db, table) => db.prepare(`PRAGMA table_info(${q(table)})`).all().map((c) => c.name);
const clesEtrangeres = (db, table) => db.prepare(`PRAGMA foreign_key_list(${q(table)})`).all();

/**
 * Recense, dans le schéma de `db`, les tables qui citent `personnage` :
 *  - filles : clé étrangère simple vers personnage en ON DELETE CASCADE (une partie de la fiche : elle se remplace avec elle), avec les colonnes qui citent `utilisateur`
 *    (à remapper : personnage_partage…) ;
 *  - horsPerimetre : les autres (groupe_membre : ON DELETE SET NULL) et celles de TABLES_HORS_PERIMETRE (galerie_image) ;
 *    Une table qui cite une fille par une clé étrangère composée en ON DELETE CASCADE dont une colonne est la colonne `personnage_id` de la fille (personnage_sort_prepare,
 *    migration 0183 : (personnage_id, sort_id) → personnage_sort) en est une aussi : `parent` dit la fille citée, la table se copie après elle ;
 *  - petitesFilles : les autres tables qui citent une fille (non couvertes : un test échoue si une apparaît).
 */
export function recenserLesTables(db) {
  const filles = [];
  const horsPerimetre = [];
  const parTable = new Map(tablesDe(db).map((t) => [t, clesEtrangeres(db, t)]));
  for (const [table, cles] of parTable) {
    const versPersonnage = cles.filter((c) => c.table === 'personnage');
    if (versPersonnage.length === 0) continue;
    const simple = versPersonnage.length === 1 && cles.filter((c) => c.id === versPersonnage[0].id).length === 1;
    if (simple && versPersonnage[0].on_delete === 'CASCADE' && !TABLES_HORS_PERIMETRE.includes(table)) {
      const utilisateurs = cles.filter((c) => c.table === 'utilisateur').map((c) => c.from);
      filles.push({ table, colonne: versPersonnage[0].from, utilisateurs });
    } else {
      horsPerimetre.push({ table, on_delete: versPersonnage.map((c) => c.on_delete).join('+') });
    }
  }
  const nomsDesFilles = new Set(filles.map((f) => f.table));
  const petitesFilles = [];
  for (const [table, cles] of parTable) {
    if (nomsDesFilles.has(table)) continue;
    for (const c of cles) {
      if (!nomsDesFilles.has(c.table)) continue;
      // une clé composée qui porte la colonne de la fiche de sa mère, en cascade : la table est copiée à la suite de sa mère (elle porte le même identifiant de fiche)
      const mere = filles.find((f) => f.table === c.table);
      const colonneDeLaFiche = cles.find((k) => k.id === c.id && k.to === mere.colonne && k.table === c.table);
      if (colonneDeLaFiche && c.on_delete === 'CASCADE' && !filles.some((f) => f.table === table)) filles.push({ table, colonne: colonneDeLaFiche.from, utilisateurs: [], parent: c.table });
      else if (!filles.some((f) => f.table === table)) petitesFilles.push({ table, cite: c.table });
    }
  }
  return { filles, horsPerimetre, petitesFilles };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// la trace : { format, fiches: { <id>: <instant de la dernière synchro> } }
// ---------------------------------------------------------------------------------------------------------------------------------------------
export function lireLaTrace(chemin) {
  if (!existsSync(chemin)) return {};
  let brut;
  try {
    brut = JSON.parse(readFileSync(chemin, 'utf8'));
  } catch (e) {
    throw new ErreurDeSynchro(`la trace ${chemin} est illisible (${e.message}) : rien n'a été modifié ; la vérifier ou la déplacer`);
  }
  if (brut?.format !== FORMAT_DE_LA_TRACE || typeof brut.fiches !== 'object' || brut.fiches === null || Array.isArray(brut.fiches)) {
    throw new ErreurDeSynchro(`la trace ${chemin} n'est pas au format ${FORMAT_DE_LA_TRACE} : rien n'a été modifié`);
  }
  return { ...brut.fiches };
}

export function ecrireLaTrace(chemin, fiches) {
  const provisoire = `${chemin}.provisoire`;
  writeFileSync(provisoire, `${JSON.stringify({ format: FORMAT_DE_LA_TRACE, fiches }, null, 2)}\n`);
  renameSync(provisoire, chemin);
}

/** Sauvegarde de la base du dev (`VACUUM INTO` : copie cohérente d'une base ouverte par le service) dans `dossier`, puis ne garde que les plus récentes. */
export function sauvegarderLeDev(dev, dossier, { maintenant = new Date(), garder = SAUVEGARDES_GARDEES } = {}) {
  mkdirSync(dossier, { recursive: true });
  const nom = `vivante-${instantDe(maintenant).replace(/[-:]/g, '').replace('T', '-').replace('Z', '')}.db`;
  const chemin = join(dossier, nom);
  rmSync(chemin, { force: true });
  dev.prepare('VACUUM INTO ?').run(chemin);
  const anciennes = readdirSync(dossier).filter((f) => /^vivante-\d{8}-\d{6}\.db$/.test(f)).sort();
  for (const f of anciennes.slice(0, Math.max(0, anciennes.length - garder))) rmSync(join(dossier, f), { force: true });
  return chemin;
}

/**
 * Synchronise. Options : prod (copie de la base de la production), dev (base vivante du dev), trace (fichier), aBlanc (rien n'est écrit : tout est joué dans une
 * transaction annulée, le rapport est le même), sauvegardes (dossier ; sans lui, pas de sauvegarde), accepterProdVide, maintenant.
 * Rend le rapport. Lève ErreurDeSynchro si rien n'a pu être fait (alors rien n'est écrit, trace comprise).
 */
export function synchroniserLesFiches({ prod: cheminProd, dev: cheminDev, trace: cheminTrace, aBlanc = false, sauvegardes = null, accepterProdVide = false, maintenant = new Date(), garder = SAUVEGARDES_GARDEES }) {
  if (!existsSync(cheminProd)) throw new ErreurDeSynchro(`la copie de la base de la production est absente (${cheminProd})`);
  if (!existsSync(cheminDev)) throw new ErreurDeSynchro(`la base du site de dev est absente (${cheminDev})`);
  const prod = new DatabaseSync(cheminProd, { readOnly: true });
  const dev = new DatabaseSync(cheminDev);
  try {
    prod.exec('PRAGMA busy_timeout = 10000');
    dev.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 10000');
    return jouer({ prod, dev, cheminTrace, aBlanc, sauvegardes, accepterProdVide, maintenant, garder });
  } finally {
    prod.close();
    dev.close();
  }
}

/**
 * Ce que la migration 0183 a rangé dans d'autres tables (sort préparé, portrait, sac et ceinture) et la migration 0197 (le matériau unique du bouclier, R481)
 * quand la production a encore l'ancienne forme :
 * `reprendre(id)` lit les lignes de la fiche `id` dans la production et les écrit dans la forme du dev, comme la migration (le `nom` d'un objet n'est gardé que
 * s'il diffère de celui du catalogue du dev). Rien à faire quand la production a déjà les nouvelles tables (la copie générique les couvre) ; rend `reprendre` vide
 * si le dev n'a pas encore la nouvelle forme.
 */
function formesDAvantDeLaProduction(prod, dev) {
  const tProd = new Set(tablesDe(prod));
  const tDev = new Set(tablesDe(dev));
  const reprises = [];
  const sortsProd = colonnesDe(prod, 'personnage_sort');
  if (tDev.has('personnage_sort_prepare') && !tProd.has('personnage_sort_prepare') && sortsProd.includes('prepare')) {
    const c = (nom, defaut) => (sortsProd.includes(nom) ? q(nom) : defaut);
    const lire = prod.prepare(`SELECT sort_id, ${c('prepare_jet', 'NULL')} AS jet, ${c('prepare_posture_id', 'NULL')} AS posture_id, ${c('prepare_hyper', '0')} AS hyper,
      ${c('prepare_cent', '0')} AS cent, ${c('prepare_critique', 'NULL')} AS critique FROM personnage_sort WHERE personnage_id = ? AND prepare = 1`);
    const ecrire = dev.prepare('INSERT INTO personnage_sort_prepare (personnage_id, sort_id, jet, posture_id, hyper, cent, critique) VALUES (?, ?, ?, ?, ?, ?, ?)');
    reprises.push((id) => { dev.prepare('DELETE FROM personnage_sort_prepare WHERE personnage_id = ?').run(id); for (const l of lire.all(id)) ecrire.run(id, l.sort_id, l.jet, l.posture_id, l.hyper, l.cent, l.critique); });
  }
  if (tDev.has('personnage_portrait') && !tProd.has('personnage_portrait') && colonnesDe(prod, 'personnage').includes('portrait')) {
    const lire = prod.prepare('SELECT portrait, portrait_x, portrait_y, portrait_zoom FROM personnage WHERE id = ?');
    const ecrire = dev.prepare('INSERT INTO personnage_portrait (personnage_id, image, x, y, zoom) VALUES (?, ?, ?, ?, ?)');
    reprises.push((id) => {
      dev.prepare('DELETE FROM personnage_portrait WHERE personnage_id = ?').run(id);
      const p = lire.get(id);
      if (p?.portrait !== null && p?.portrait !== undefined) ecrire.run(id, p.portrait, p.portrait_x, p.portrait_y, p.portrait_zoom);
    });
  }
  // production d'avant la migration 0196 : son dieu choisi devient la seule ligne de la fiche (la biographie et les images du dev, que la production n'a pas, restent)
  if (tDev.has('personnage_dieu') && !tProd.has('personnage_dieu') && colonnesDe(prod, 'personnage').includes('dieu_choisi_id')) {
    const lire = prod.prepare('SELECT dieu_choisi_id AS dieu FROM personnage WHERE id = ?');
    const ecrire = dev.prepare('INSERT INTO personnage_dieu (personnage_id, dieu_id, rang) VALUES (?, ?, 1)');
    reprises.push((id) => {
      dev.prepare('DELETE FROM personnage_dieu WHERE personnage_id = ?').run(id);
      const dieu = lire.get(id)?.dieu;
      if (dieu) ecrire.run(id, dieu);
    });
  }
  if (tDev.has('personnage_objet') && !tProd.has('personnage_objet')) {
    for (const [ancienne, lieu] of [['personnage_inventaire', 'sac'], ['personnage_ceinture', 'ceinture']]) {
      if (!tProd.has(ancienne)) continue;
      const lire = prod.prepare(`SELECT rang, ressource_id, nom, quantite FROM ${q(ancienne)} WHERE personnage_id = ?`);
      const ecrire = dev.prepare('INSERT INTO personnage_objet (personnage_id, lieu, rang, ressource_id, nom, quantite) VALUES (?, ?, ?, ?, ?, ?)');
      reprises.push((id) => {
        dev.prepare('DELETE FROM personnage_objet WHERE personnage_id = ? AND lieu = ?').run(id, lieu);
        for (const l of lire.all(id)) ecrire.run(id, lieu, l.rang, l.ressource_id, l.nom, l.quantite);
      });
    }
  }
  if (tDev.has('personnage_bouclier_materiau') && !tProd.has('personnage_bouclier_materiau') && colonnesDe(prod, 'personnage').includes('bouclier_materiau_id')) {
    const lire = prod.prepare('SELECT bouclier_classe_id AS forme, bouclier_materiau_id AS materiau FROM personnage WHERE id = ?');
    const classe = dev.prepare('SELECT classe FROM bouclier_classe WHERE id = ?');
    const ecrire = dev.prepare('INSERT INTO personnage_bouclier_materiau (personnage_id, rang, materiau_id, quantite) VALUES (?, ?, ?, ?)');
    reprises.push((id) => {
      dev.prepare('DELETE FROM personnage_bouclier_materiau WHERE personnage_id = ?').run(id);
      const { forme, materiau } = lire.get(id);
      for (const l of materiauxDuBouclierDAvant(materiau, forme === null ? null : classe.get(forme)?.classe)) ecrire.run(id, l.rang, l.materiau_id, l.quantite);
    });
  }
  return { reprendre: (id) => { for (const r of reprises) r(id); } };
}

function jouer({ prod, dev, cheminTrace, aBlanc, sauvegardes, accepterProdVide, maintenant, garder }) {
  for (const [nom, base] of [['la production', prod], ['le dev', dev]]) {
    const tables = tablesDe(base);
    if (!tables.includes('personnage') || !tables.includes('utilisateur')) throw new ErreurDeSynchro(`la base de ${nom} n'a pas les tables personnage et utilisateur`);
  }
  const trace = lireLaTrace(cheminTrace);
  const t = instantDe(maintenant);
  const filles = recenserLesTables(dev).filles;
  const tablesDeProd = new Set(tablesDe(prod));
  const rapport = {
    format: FORMAT_DU_RAPPORT, a_blanc: aBlanc, instant: t, fiches_de_la_production: 0,
    creees: [], remplacees: [], adoptees: [], supprimees: [], non_copiees: [], utilisateurs_crees: [],
    tables_filles: filles.map((f) => f.table), tables_de_la_production_ignorees: [], colonnes_ignorees: {}, hors_perimetre: recenserLesTables(dev).horsPerimetre.map((h) => h.table),
    sauvegarde: null, trace_avant: Object.keys(trace).length, trace_apres: null,
  };

  const lignesProd = prod.prepare('SELECT * FROM personnage ORDER BY id').all();
  rapport.fiches_de_la_production = lignesProd.length;
  if (lignesProd.length === 0 && Object.keys(trace).length > 0 && !accepterProdVide) {
    throw new ErreurDeSynchro(`la copie de la production n'a aucune fiche alors que ${Object.keys(trace).length} en ont déjà été synchronisées : copie vide ou mauvaise ? Rien n'a été modifié (--accepter-prod-vide pour passer outre)`);
  }
  // (une table d'avant la migration 0183 dont le dev a repris les lignes dans personnage_objet n'est pas ignorée : TABLES_DEPLACEES)
  for (const f of recenserLesTables(prod).filles) if (!filles.some((g) => g.table === f.table) && !(f.table in TABLES_DEPLACEES && tablesDe(dev).includes(TABLES_DEPLACEES[f.table]))) rapport.tables_de_la_production_ignorees.push(f.table);

  // colonnes communes, par table (jamais interpolées sans être lues dans les deux bases)
  const communes = (table) => {
    const dansDev = colonnesDe(dev, table);
    const dansProd = new Set(colonnesDe(prod, table));
    const gardees = dansDev.filter((c) => dansProd.has(c));
    // ce que la migration 0183 a rangé ailleurs (COLONNES_DEPLACEES) n'est pas perdu : reprise plus bas depuis une production d'avant
    const perdues = [...dansProd].filter((c) => !dansDev.includes(c) && !(COLONNES_DEPLACEES[table] ?? []).includes(c)
      // le matériau unique du bouclier d'une production d'avant la migration 0197, repris en ligne (formesDAvantDeLaProduction)
      && !(table === 'personnage' && c === 'bouclier_materiau_id' && tablesDe(dev).includes('personnage_bouclier_materiau')));
    if (perdues.length > 0) rapport.colonnes_ignorees[table] = perdues;
    return gardees;
  };
  const colonnesPersonnage = communes('personnage');
  const colonnesUtilisateur = communes('utilisateur');
  // une table qui cite une autre partie (le sort préparé, d'un sort) après sa mère : clés étrangères immédiates
  const plan = [...filles.filter((f) => !f.parent), ...filles.filter((f) => f.parent)].filter((f) => tablesDeProd.has(f.table)).map((f) => ({ ...f, colonnes: communes(f.table) }));
  const formesDAvant = formesDAvantDeLaProduction(prod, dev);

  if (!aBlanc && sauvegardes) rapport.sauvegarde = sauvegarderLeDev(dev, sauvegardes, { maintenant, garder });

  const dansProd = new Set(lignesProd.map((l) => l.id));
  const nouvelleTrace = { ...trace };
  const cacheDesComptes = new Map(); // id de la production -> id du dev

  // le compte du dev d'un compte de la production : même identifiant Discord ; sinon créé (le compte existant n'est jamais modifié)
  const compteDuDev = (idProd, ctx) => {
    if (cacheDesComptes.has(idProd)) return cacheDesComptes.get(idProd);
    if (ctx.locaux.has(idProd)) return ctx.locaux.get(idProd);
    const p = prod.prepare('SELECT * FROM utilisateur WHERE id = ?').get(idProd);
    if (!p) throw new ErreurDeSynchro(`le compte ${idProd} cité par la fiche n'existe pas dans la production`);
    const existant = dev.prepare('SELECT id FROM utilisateur WHERE discord_id = ?').get(p.discord_id);
    let id;
    if (existant) {
      id = existant.id;
    } else {
      id = dev.prepare('SELECT 1 FROM utilisateur WHERE id = ?').get(p.id) ? randomUUID() : p.id;
      const ligne = { ...p, id, niveau: NIVEAU_D_UN_COMPTE_CREE, version_session: 0 };
      dev.prepare(`INSERT INTO utilisateur (${colonnesUtilisateur.map(q).join(', ')}) VALUES (${colonnesUtilisateur.map(() => '?').join(', ')})`).run(...colonnesUtilisateur.map((c) => ligne[c] ?? null));
      ctx.crees.push({ discord_id: p.discord_id, id_du_dev: id, nom: p.nom_affichage });
    }
    ctx.locaux.set(idProd, id);
    return id;
  };
  const discordDuDev = (id) => (id ? dev.prepare('SELECT discord_id FROM utilisateur WHERE id = ?').get(id)?.discord_id ?? null : null);
  const discordDeProd = (id) => (id ? prod.prepare('SELECT discord_id FROM utilisateur WHERE id = ?').get(id)?.discord_id ?? null : null);

  const colonnesMaj = colonnesPersonnage.filter((c) => c !== 'id');
  const upsert = dev.prepare(`INSERT INTO personnage (${colonnesPersonnage.map(q).join(', ')}) VALUES (${colonnesPersonnage.map(() => '?').join(', ')})`
    + ` ON CONFLICT (id) DO UPDATE SET ${colonnesMaj.map((c) => `${q(c)} = excluded.${q(c)}`).join(', ')}`);

  dev.exec('BEGIN IMMEDIATE');
  try {
    // 1. la production écrase (ou crée), fiche par fiche
    for (const fiche of lignesProd) {
      const dansDev = dev.prepare('SELECT id, nature, cree_le, proprietaire_id FROM personnage WHERE id = ?').get(fiche.id);
      let etat = dansDev ? 'remplacee' : 'creee';
      if (dansDev && !(fiche.id in trace)) {
        // pas de trace : la même fiche (le dev a été fait d'une copie de la production, ou une synchro a été interrompue) ou un identifiant qui se rencontre par hasard ?
        const memeIdentite = dansDev.nature === fiche.nature && dansDev.cree_le === fiche.cree_le && discordDuDev(dansDev.proprietaire_id) === discordDeProd(fiche.proprietaire_id);
        if (!memeIdentite) {
          rapport.non_copiees.push({ id: fiche.id, nom: fiche.nom, raison: 'collision_d_identifiant : le dev a une autre fiche sous cet identifiant, jamais passée par la production ; elle n\'est pas touchée' });
          continue;
        }
        etat = 'adoptee';
      }
      const ctx = { locaux: new Map(), crees: [] };
      dev.exec('SAVEPOINT fiche');
      try {
        const ligne = { ...fiche };
        if (fiche.proprietaire_id) ligne.proprietaire_id = compteDuDev(fiche.proprietaire_id, ctx);
        upsert.run(...colonnesPersonnage.map((c) => ligne[c] ?? null));
        for (const f of plan) {
          dev.prepare(`DELETE FROM ${q(f.table)} WHERE ${q(f.colonne)} = ?`).run(fiche.id);
          const lignes = prod.prepare(`SELECT ${f.colonnes.map(q).join(', ')} FROM ${q(f.table)} WHERE ${q(f.colonne)} = ?`).all(fiche.id);
          if (lignes.length === 0) continue;
          const ajout = dev.prepare(`INSERT INTO ${q(f.table)} (${f.colonnes.map(q).join(', ')}) VALUES (${f.colonnes.map(() => '?').join(', ')})`);
          for (const l of lignes) {
            for (const c of f.utilisateurs) if (f.colonnes.includes(c) && l[c] !== null) l[c] = compteDuDev(l[c], ctx);
            ajout.run(...f.colonnes.map((c) => l[c] ?? null));
          }
        }
        formesDAvant.reprendre(fiche.id);
        dev.exec('RELEASE fiche');
      } catch (e) {
        dev.exec('ROLLBACK TO fiche; RELEASE fiche');
        rapport.non_copiees.push({ id: fiche.id, nom: fiche.nom, raison: String(e.message).slice(0, 300) });
        continue;
      }
      for (const [k, v] of ctx.locaux) cacheDesComptes.set(k, v);
      rapport.utilisateurs_crees.push(...ctx.crees);
      nouvelleTrace[fiche.id] = t;
      rapport[{ creee: 'creees', remplacee: 'remplacees', adoptee: 'adoptees' }[etat]].push({ id: fiche.id, nom: fiche.nom });
    }

    // 2. la production a supprimé : le dev efface, seulement ce qu'il tient d'elle (dans la trace)
    for (const id of Object.keys(trace)) {
      if (dansProd.has(id)) continue;
      const ligne = dev.prepare('SELECT nom FROM personnage WHERE id = ?').get(id);
      if (ligne) {
        dev.prepare('DELETE FROM personnage WHERE id = ?').run(id); // les parties suivent (ON DELETE CASCADE) ; une inscription à un groupe passe à NULL
        rapport.supprimees.push({ id, nom: ligne.nom });
      }
      delete nouvelleTrace[id];
    }
    rapport.trace_apres = Object.keys(nouvelleTrace).length;

    if (aBlanc) {
      dev.exec('ROLLBACK');
      return rapport;
    }
    // la trace d'abord avec les ajouts (jamais de retrait avant la validation), puis la validation, puis la trace définitive : un arrêt entre les deux laisse seulement
    // des fiches « à adopter » ou « à supprimer plus tard », jamais une fiche du dev effacée à tort
    ecrireLaTrace(cheminTrace, { ...trace, ...nouvelleTrace });
    dev.exec('COMMIT');
    ecrireLaTrace(cheminTrace, nouvelleTrace);
    return rapport;
  } catch (e) {
    try { dev.exec('ROLLBACK'); } catch { /* déjà annulée */ }
    throw e instanceof ErreurDeSynchro ? e : new ErreurDeSynchro(`la synchronisation a échoué, rien n'est écrit : ${e.message}`);
  }
}

/** Le rapport en quelques lignes (sans nom de fiche : le journal de l'activation ne montre que des comptes). */
export function texteDuRapport(r) {
  const lignes = [
    `${r.a_blanc ? 'À BLANC (rien n\'est écrit) : ' : ''}${r.fiches_de_la_production} fiche(s) dans la production : ${r.creees.length} créée(s), ${r.remplacees.length} remplacée(s), ${r.adoptees.length} reconnue(s) sans trace puis remplacée(s), ${r.supprimees.length} supprimée(s) du dev, ${r.non_copiees.length} non copiée(s).`,
    `comptes créés sur le dev : ${r.utilisateurs_crees.length} ; trace : ${r.trace_avant} -> ${r.trace_apres}.`,
  ];
  if (r.sauvegarde) lignes.push(`sauvegarde du dev avant synchro : ${basename(r.sauvegarde)} (dossier ${basename(dirname(r.sauvegarde))}).`);
  for (const n of r.non_copiees) lignes.push(`non copiée : ${n.id} (${n.raison}).`);
  const colonnes = Object.keys(r.colonnes_ignorees);
  if (colonnes.length > 0) lignes.push(`colonnes de la production absentes du dev (ignorées) : ${colonnes.join(', ')}.`);
  if (r.tables_de_la_production_ignorees.length > 0) lignes.push(`parties de fiche de la production absentes du dev (ignorées) : ${r.tables_de_la_production_ignorees.join(', ')}.`);
  return lignes.join('\n');
}
