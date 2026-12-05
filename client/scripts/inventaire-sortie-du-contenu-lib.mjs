/**
 * La liste de ce qui est sorti du dépôt au lot 12 (R296 : lignes des tables, anciennes migrations de données, exports des sources), lue dans un commit : l'outil
 * `scripts/lister-ce-qui-sort.mjs`, que `deploy/archivage-du-contenu/archiver.sh` lit pour ranger chaque migration dans sa catégorie (le script bash ne sait pas
 * classer une migration). Sans dépendance : `git ls-files`, `git ls-tree`, `node:fs`, le classement des migrations de `controler-les-migrations-lib.mjs`.
 */
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyserUneMigration } from './controler-les-migrations-lib.mjs';

/** Les catégories qui sortent de l'arbre : les lignes des tables, les anciennes migrations de données (avec leur registre `.json`), les exports des sources. */
export const IDS_QUI_SORTENT = Object.freeze(['rows', 'migrations_donnees', 'sources_raw']);

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Le classement des fichiers suivis
// ---------------------------------------------------------------------------------------------------------------------------------------------
const FICHIER_DE_MIGRATION = /^data\/migrations\/(\d{4}-[a-z0-9.-]+)\.(sql|json)$/;

/**
 * Classe les migrations par nature, comme le contrôle des migrations (`analyserUneMigration` : sans DDL = « données »). Un registre `.json`
 * suit la nature de sa migration `.sql` (même nom) ; sans migration `.sql` du même nom, il est classé « donnees » (registre orphelin).
 * @param {Map<string, string>} textes chemin → texte des `.sql` de data/migrations/
 * @param {string[]} chemins tous les fichiers de data/migrations/ (.sql et .json)
 * @returns {Map<string, { nature: 'donnees'|'structure', registre: boolean, avecDonnees: boolean }>} chemin → classement
 */
export function classerLesMigrations(textes, chemins) {
  const parNom = new Map();
  for (const [chemin, texte] of textes) {
    const nom = FICHIER_DE_MIGRATION.exec(chemin)?.[1];
    if (!nom) continue;
    const a = analyserUneMigration(texte);
    parNom.set(nom, { nature: a.nature, avecDonnees: a.nature === 'structure' && a.dml.length > 0 });
  }
  const classes = new Map();
  for (const chemin of chemins) {
    const m = FICHIER_DE_MIGRATION.exec(chemin);
    if (!m) continue;
    const [, nom, ext] = m;
    const de = parNom.get(nom);
    if (ext === 'sql') classes.set(chemin, { nature: de?.nature ?? 'structure', registre: false, avecDonnees: de?.avecDonnees ?? false });
    else classes.set(chemin, { nature: de?.nature ?? 'donnees', registre: true, avecDonnees: de?.avecDonnees ?? false });
  }
  return classes;
}

/**
 * Range chaque fichier suivi dans une catégorie qui sort, ou dans « reste ».
 * @param {{ chemin: string, octets: number }[]} fichiers
 * @param {Map<string, { nature: string }>} migrations résultat de `classerLesMigrations`
 */
export function classerLesFichiers(fichiers, migrations) {
  const categories = Object.fromEntries(IDS_QUI_SORTENT.map((id) => [id, []]));
  const restes = { migrations_structure: [], migrations_mixtes: [], sources_manifeste: [], sources_tipeee: [], sources_discord: [], sources_autres: [] };
  for (const f of fichiers) {
    const p = f.chemin;
    if (p.startsWith('data/rows/')) categories.rows.push(f);
    else if (p.startsWith('data/migrations/')) {
      const c = migrations.get(p);
      if (c?.nature === 'donnees') categories.migrations_donnees.push(f);
      else if (c?.avecDonnees) restes.migrations_mixtes.push(f);
      else if (c) restes.migrations_structure.push(f);
    } else if (p.startsWith('sources/raw/')) categories.sources_raw.push(f);
    else if (p === 'sources/sources.json') restes.sources_manifeste.push(f);
    else if (p.startsWith('sources/tipeee/')) restes.sources_tipeee.push(f);
    else if (p.startsWith('sources/discord/')) restes.sources_discord.push(f);
    else if (p.startsWith('sources/')) restes.sources_autres.push(f);
  }
  return { categories, restes };
}

/**
 * Les fichiers d'un commit (jamais l'arbre de travail) : `git ls-tree`, les fichiers ordinaires seulement (les liens et les sous-modules n'ont pas de contenu à ranger).
 * @returns {{ chemin: string, octets: number }[]} triés par chemin
 */
export function listerLesFichiersDuCommit(racine, ref) {
  verifierLeDepot(racine);
  const sortie = execFileSync('git', ['-C', racine, 'ls-tree', '-r', '-z', '-l', '--full-tree', ref], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return sortie.split('\0').filter(Boolean).flatMap((ligne) => {
    const m = /^(\d+) blob [0-9a-f]+\s+(\d+)\t(.+)$/s.exec(ligne);
    return m && m[1] !== '120000' ? [{ chemin: m[3], octets: Number(m[2]) }] : [];
  }).sort((a, b) => (a.chemin < b.chemin ? -1 : a.chemin > b.chemin ? 1 : 0));
}

/**
 * Ce qui sortira du dépôt, par catégorie, avec les mêmes règles que la mesure (`classerLesMigrations`, `classerLesFichiers`) : `rows`, `migrations_donnees`,
 * `sources_raw`, et à part `migrations_mixtes` (DDL et données mêlés : une question ouverte au propriétaire, jamais comptée avec les données). Lu dans le
 * commit `ref` quand il est donné (l'archivage : jamais l'arbre de travail), sinon dans les fichiers suivis de l'arbre de `racine` (la passe S de l'essai
 * mécanique, qui travaille sur une copie jetable).
 * @returns {{ rows: object[], migrations_donnees: object[], migrations_mixtes: object[], sources_raw: object[] }}
 */
export function listerCeQuiSort({ racine, ref = null }) {
  const fichiers = ref ? listerLesFichiersDuCommit(racine, ref) : listerLesFichiersSuivis(racine);
  const textes = new Map();
  const chemins = [];
  for (const f of fichiers) {
    if (!f.chemin.startsWith('data/migrations/')) continue;
    chemins.push(f.chemin);
    if (!f.chemin.endsWith('.sql')) continue;
    textes.set(f.chemin, ref
      ? execFileSync('git', ['-C', racine, 'cat-file', 'blob', `${ref}:${f.chemin}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      : readFileSync(join(racine, f.chemin), 'utf8'));
  }
  const { categories, restes } = classerLesFichiers(fichiers, classerLesMigrations(textes, chemins));
  return { rows: categories.rows, migrations_donnees: categories.migrations_donnees, migrations_mixtes: restes.migrations_mixtes, sources_raw: categories.sources_raw };
}

/** Lève une erreur claire quand `racine` n'est pas un dépôt git. */
export function verifierLeDepot(racine) {
  try {
    execFileSync('git', ['-C', racine, 'rev-parse', '--is-inside-work-tree'], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    throw new Error(`${racine} n'est pas un dépôt git (ou n'existe pas)`);
  }
}

export function listerLesFichiersSuivis(racine) {
  verifierLeDepot(racine);
  const sortie = execFileSync('git', ['-C', racine, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return sortie.split('\0').filter(Boolean).sort().flatMap((chemin) => {
    try {
      const s = lstatSync(join(racine, chemin));
      return s.isFile() ? [{ chemin, octets: s.size }] : [];
    } catch {
      return []; // suivi mais absent de l'arbre de travail
    }
  });
}
