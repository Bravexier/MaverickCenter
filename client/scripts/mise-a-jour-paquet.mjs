// Recontrôle un PAQUET de la base source (lot 8 : serveur/paquet.mjs ; docs/serveur.md, « Mise à jour depuis la base source (lot 8) ») :
//   node scripts/mise-a-jour-paquet.mjs --paquet <paquet.db> --lot <uuid> --mode <mise-a-jour|simulation> [--reference origin/master] [--resume <resume.json>]
// Lancé par le job preparer du workflow .github/workflows/mise-a-jour.yml (scripts/mise-a-jour-github.mjs). Rien n'est écrit : le dépôt ne porte plus le
// contenu (lot 12), le contenu du paquet n'entre dans aucun fichier ; le job commite seulement l'identité du lot (data/paquet.json). Le paquet est recontrôlé :
//   1. sa vue paquet_meta dit le lot et le mode attendus ; sa structure est celle de data/schema.sql ; la note de version est celle de ce lot, à la version
//      que donnent dev et master (la même règle que le bot : versionDeLivraison) ;
//   2. aucune ligne dans une table de fiches, de comptes, de groupes ni du journal (tout ce qui n'est ni du contenu ni calculé : lib/tables-de-la-base.mjs) ;
//   3. les contrôles du contenu (serveur/controles-du-contenu.mjs, ceux de db:check et du service) passent sur le paquet, copie de travail comprise.
// Rend (et écrit dans --resume) : { version, depuis, lignes, markdown, mode }. Codes de sortie : 2 paquet refusé (forme, tables propres au site, note),
// 3 contenu refusé par les contrôles, 5 structure différente de data/schema.sql, 6 version de la note différente.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { CLASSES_DE_TABLES } from '../src/lib/tables-de-la-base.mjs';
import { versionDuSchemaSql } from '../src/lib/contenu-fourni.mjs';
import { lignesDeNotes, versionDeLivraison } from '../src/lib/notes-de-version.mjs';
import { markdownDeLaNote } from '../src/lib/notes-de-version-rendu.mjs';
import { identifiant, tablesDeLaBase } from '../serveur/empreintes.mjs';
import { controlerLeContenu } from '../serveur/controles-du-contenu.mjs';
import { FORMAT_PAQUET, MODES_DU_PAQUET, colonneDeLaLivraison, lireMetaDuPaquet } from '../serveur/paquet.mjs';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));

export class ErreurPaquet extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

/** La version du schéma de data/schema.sql (`PRAGMA user_version`), NaN s'il ne se lit pas. */
function versionDuSchema(racine) {
  try {
    return versionDuSchemaSql(readFileSync(join(racine, 'data', 'schema.sql'), 'utf8'));
  } catch {
    return Number.NaN;
  }
}

/**
 * La version X.Y de la note qu'une mise à jour livre, d'après dev (client/package.json de l'arbre de travail) et master (`reference`), comme le bot
 * (lib/notes-de-version.mjs#versionDeLivraison). null si master ne se lit pas.
 */
export function versionAttendue({ racine = RACINE, reference = 'origin/master', majeure = false } = {}) {
  const dev = JSON.parse(readFileSync(join(racine, 'client', 'package.json'), 'utf8')).version;
  const r = spawnSync('git', ['show', `${reference}:client/package.json`], { cwd: racine, encoding: 'utf8' });
  if (r.status !== 0) return null;
  return versionDeLivraison(dev, JSON.parse(r.stdout).version, { majeure });
}

/**
 * Recontrôle le paquet `chemin`. `lot`, `mode` : ceux de l'entrée du workflow ; `version` : la version X.Y attendue de la note (versionAttendue ; undefined :
 * non vérifiée) ; `racine` : le dépôt (data/schema.sql). Lève ErreurPaquet.
 */
export function controlerLePaquet(chemin, { lot, mode, racine = RACINE, version } = {}) {
  let meta;
  try {
    meta = lireMetaDuPaquet(chemin);
  } catch (e) {
    throw new ErreurPaquet(2, `paquet illisible (${e.message})`);
  }
  if (meta?.format !== FORMAT_PAQUET || meta.id !== lot || !MODES_DU_PAQUET.includes(meta.mode)) {
    throw new ErreurPaquet(2, `paquet illisible (format « ${FORMAT_PAQUET} » et identifiant du lot attendus)`);
  }
  if (meta.mode !== mode) throw new ErreurPaquet(2, `paquet de mode « ${meta.mode} », le workflow attend « ${mode} »`);
  if (!/^\d+\.\d+$/.test(String(meta.version))) throw new ErreurPaquet(2, 'paquet : version de la note incohérente avec son mode');
  if (!Array.isArray(meta.tables_de_contenu) || !meta.tables_de_contenu.every((t) => typeof t === 'string' && /^[a-z0-9_]+$/.test(t))) {
    throw new ErreurPaquet(2, 'paquet : liste des tables de contenu illisible');
  }
  // la structure du fichier (user_version), pas seulement celle que dit sa vue
  const lecture = new DatabaseSync(chemin, { readOnly: true });
  let structure;
  try {
    structure = lecture.prepare('PRAGMA user_version').get().user_version;
  } finally {
    lecture.close();
  }
  const schema = versionDuSchema(racine);
  if (structure !== schema || meta.schema !== structure) {
    throw new ErreurPaquet(5, `paquet de structure ${structure}, data/schema.sql est en ${schema} : le site de dev et dev n'ont pas les mêmes migrations`);
  }
  if (version !== undefined && version !== meta.version) {
    throw new ErreurPaquet(6, `la note du paquet est la V${meta.version}, dev et master donnent la V${version} : relancer la mise à jour depuis la page`);
  }

  {
    const paquet = new DatabaseSync(chemin, { readOnly: true });
    let note;
    let lignes = [];
    let historique = 0;
    try {
      // 2. rien de propre au site (fiches, comptes, groupes, journal, brouillon) ni d'une table que le classement ne connaît pas
      const pleines = tablesDeLaBase(paquet).filter((t) => t.classe !== CLASSES_DE_TABLES.CONTENU && t.classe !== CLASSES_DE_TABLES.CALCULEE)
        .filter((t) => paquet.prepare(`SELECT count(*) AS n FROM ${identifiant(t.nom)}`).get().n > 0).map((t) => t.nom);
      if (pleines.length) throw new ErreurPaquet(2, `le paquet porte des lignes propres au site (${pleines.join(', ')}) : refusé`);
      // 1. la note : celle de ce lot à la version annoncée
      // un paquet bâti avant la migration 0182 nomme la colonne `lot` (serveur/paquet.mjs#colonneDeLaLivraison)
      note = paquet.prepare(`SELECT version, depuis, texte FROM note_version WHERE ${colonneDeLaLivraison(paquet)} = ? AND exemple = 0`).get(lot);
      if (note?.version !== meta.version) throw new ErreurPaquet(2, `le paquet n'a pas la note de version V${meta.version} de ce lot`);
      lignes = lignesDeNotes(paquet, note.version);
      // le lot porte sa version (historique_lot, 0180) ; un paquet d'avant la porte sur chaque ligne
      historique = paquet.prepare(paquet.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'historique_lot'").get()
        ? 'SELECT count(*) AS n FROM historique_modification h JOIN historique_lot l ON l.lot_id = h.lot_id WHERE l.version = ?'
        : 'SELECT count(*) AS n FROM historique_modification WHERE version = ?').get(note.version).n;
      // 3. les contrôles du contenu
      const { problemes } = controlerLeContenu(paquet);
      if (problemes.length) {
        throw new ErreurPaquet(3, `paquet : ${problemes.length} problème(s) du contenu, dont ${problemes.slice(0, 3).join(' ; ')}`, { total: problemes.length });
      }
    } finally {
      paquet.close();
    }
    const markdown = markdownDeLaNote({ version: note.version, depuis: note.depuis, texte: note.texte }, lignes);
    return { mode, version: note.version, depuis: note.depuis ?? null, lignes: lignes.length, markdown, traces: historique };
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (nom, defaut) => (args.includes(nom) ? args[args.indexOf(nom) + 1] : defaut);
  const fichier = option('--paquet');
  const resume = option('--resume');
  if (!fichier || !option('--lot') || !option('--mode')) {
    console.error('usage : node scripts/mise-a-jour-paquet.mjs --paquet <paquet.db> --lot <uuid> --mode <mise-a-jour|simulation> [--reference origin/master] [--resume <resume.json>]');
    process.exit(2);
  }
  try {
    const chemin = resolve(fichier);
    const meta = lireMetaDuPaquet(chemin);
    const version = versionAttendue({ reference: option('--reference', 'origin/master'), majeure: meta?.majeure === true });
    if (version === null) throw new ErreurPaquet(6, 'la version de master ne se lit pas (git show) : la version de la note ne peut pas être vérifiée');
    const r = controlerLePaquet(chemin, { lot: option('--lot'), mode: option('--mode'), version });
    if (resume) writeFileSync(resolve(resume), `${JSON.stringify(r, null, 2)}\n`);
    console.log(`V${r.version} : ${r.lignes} ligne(s) dans la note, ${r.traces} trace(s) livrée(s) ; paquet recontrôlé`);
  } catch (e) {
    if (resume) writeFileSync(resolve(resume), `${JSON.stringify({ erreur: e.message, code: e.code ?? 1, ...(e.details ?? {}) }, null, 2)}\n`);
    console.error(e.message);
    process.exit(e instanceof ErreurPaquet ? e.code : 1);
  }
}
