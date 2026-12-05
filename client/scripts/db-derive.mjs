// Lancé par lib/donnees.mjs#ouvrirBase après la préparation de la copie du contenu fourni : les gardes de la base fabriquée (clés normalisées des pages, des alias et des colonnes `X_cle`,
// vue `cle_page` alignée sur buildIndex()) et, avec --sans-exemples, le retrait des pages d'exemple. Depuis la migration 0139 (décision R326), la base ne
// porte plus de table dérivée (recherche plein texte et table des liens retirées) : rien n'est recalculé. Réutilise le code du site (wikilinks.mjs, text.mjs).
//
//   node scripts/db-derive.mjs [<base.db>] [--sans-exemples]     (défaut : var/maverick.db)
//
//   --sans-exemples   équivalent de HIDE_EXAMPLES=1 : supprime les pages `statut = 'example'` AVANT les gardes (cascade sur alias, mots-clés, sources,
//                     page_entite…), puis les sources orphelines. Les deux endroits du site qui filtraient (scanContent et loadWiki) n'en font plus qu'un.
//
// Sortie : un JSON de comptes sur stdout. Code de sortie 1 si une garde échoue (clé normalisée incohérente…).
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve as chemin } from 'node:path';
import { controleNomCle } from './db-lib.mjs';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));   // racine du dépôt
const LIB = process.env.MAVERICK_LIB ?? fileURLToPath(new URL('../src/lib', import.meta.url));   // client/src/lib : les règles de résolution des liens ne sont écrites qu'une fois
const { buildIndex } = await import(pathToFileURL(`${LIB}/wikilinks.mjs`).href);
const { normalize } = await import(pathToFileURL(`${LIB}/text.mjs`).href);

const args = process.argv.slice(2);
const dbPath = chemin(args[0] && !args[0].startsWith('--') ? args[0] : chemin(RACINE, 'var', 'maverick.db'));

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON');
const sansExemples = args.includes('--sans-exemples');
const bilan = { sansExemples, pagesSupprimees: 0 };
const problemes = [];

db.exec('BEGIN');
try {
  if (sansExemples) {
    bilan.pagesSupprimees = db.prepare("SELECT count(*) AS n FROM page WHERE statut = 'example'").get().n;
    db.exec("DELETE FROM page WHERE statut = 'example'");
    db.exec('DELETE FROM source WHERE id NOT IN (SELECT source_id FROM page_source)'); // dictionnaire partagé : pas d'orphelin
  }

  const pages = db.prepare('SELECT id, type, slug, titre, titre_cle FROM page ORDER BY id').all();
  const aliasParPage = new Map();
  const alias = db.prepare('SELECT page_id, texte, cle FROM alias ORDER BY page_id, ordre').all();
  for (const r of alias) (aliasParPage.get(r.page_id) ?? aliasParPage.set(r.page_id, []).get(r.page_id)).push(r.texte);

  // Gardes : les clés calculées par les importeurs (Python) doivent être celles du site (JavaScript).
  for (const p of pages) {
    if (normalize(p.titre) !== p.titre_cle) problemes.push(`page ${p.id} : titre_cle=${JSON.stringify(p.titre_cle)} != normalize(titre)=${JSON.stringify(normalize(p.titre))}`);
    if (normalize(p.slug) !== p.slug) problemes.push(`page ${p.id} : normalize(slug)=${JSON.stringify(normalize(p.slug))} != slug`);
  }
  for (const a of alias) {
    if (normalize(a.texte) !== a.cle) problemes.push(`alias ${a.page_id} ${JSON.stringify(a.texte)} : cle=${JSON.stringify(a.cle)} != normalize(texte)`);
  }
  // Toute colonne `X_cle` (dont synonyme.libelle_cle et categorie_mot_cle.libelle_cle) vaut normalize(X) : même garde pour toutes (la copie Python de normalize ne peut pas dériver en silence).
  const cles = controleNomCle(db, db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table'").all(), normalize);
  problemes.push(...cles.problemes);
  bilan.colonnesCle = cles.colonnesVerifiees;
  if (problemes.length) throw new Error(`gardes en échec (${problemes.length}) :\n  ${problemes.slice(0, 20).join('\n  ')}`);

  // Index de résolution : exactement buildIndex() du site.
  const entrees = pages.map((p) => ({ id: p.id, type: p.type, slug: p.slug, title: p.titre, aliases: aliasParPage.get(p.id) ?? [] }));
  const index = buildIndex(entrees);

  const nbCles = db.prepare('SELECT count(*) AS n, count(DISTINCT cle) AS d FROM cle_page').get();
  if (nbCles.d !== index.keys.size) throw new Error(`vue cle_page : ${nbCles.d} clés distinctes != buildIndex() ${index.keys.size}`);
  Object.assign(bilan, { pages: pages.length, cles: nbCles.n, clesDistinctes: nbCles.d });

  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  console.error(String(err.message ?? err));
  process.exit(1);
}
process.stdout.write(JSON.stringify(bilan) + '\n');
