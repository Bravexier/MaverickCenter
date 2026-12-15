// Remplissage de la base : data/rows (lignes versionnées, une instruction INSERT par ligne) -> var/maverick.db, par un script sans IA.
//   npm run db:build        schéma + lignes + gardes de db-derive (plus de table dérivée depuis la 0139)
//   npm run db:check        contrôles d'intégrité que SQLite ne sait pas exprimer
//   npm run db:pages-check  les pages de data/rows sont celles des .md ;  npm run db:sync-pages  les remet à jour
// Ces tests construisent la base dans un dossier temporaire et ne touchent ni data/rows ni var/.
// Lot 12 (R296) : db:build depuis data/rows et db:sync-pages sortent avec data/rows (docs/chantier-base-de-dev.md, « Retire le code de l'ancien circuit ») : leurs
// tests sont déclarés par testRetireAvecLeContenu (src/lib/sortie-du-contenu.mjs#RETIRES_AVEC_LE_CONTENU), et ne tournent plus quand le contenu est sorti. Ce qui éprouve
// un outil qui reste (db:check, db:export-pages, db:pages-check) lit le contenu fourni (MAVERICK_CONTENU ; sans lui, la base construite de data/rows).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cheminBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { ORDRE_DES_RACES } from '../src/lib/race-kinds.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { horsDeLa0120, RACES_DE_LA_0120 } from './aide-races-0120.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

const racine = fileURLToPath(new URL('../../', import.meta.url));
const client = fileURLToPath(new URL('../', import.meta.url));
// Les tests retirés avec data/rows portent sur le dépôt, quel que soit le contenu que lit le reste de la suite : l'environnement des processus lancés n'a pas
// MAVERICK_CONTENU (l'extrait du site de dev, que la CI pose pour tout le job : lib/contenu-fourni.mjs), et le wiki de comparaison est exporté de data/rows
// dans un dossier temporaire, jamais lu dans client/src/content/wiki (fabriqué depuis l'extrait sous la variable : il porte les pages que le site a modifiées).
const envDuDepot = { ...process.env };
delete envDuDepot.MAVERICK_CONTENU;
delete envDuDepot.MAVERICK_CONTENU_DERIVE;
const node = (script, args = [], env = envDuDepot) => spawnSync(process.execPath, ['--no-warnings', join(client, 'scripts', script), ...args], { encoding: 'utf8', env });
const pages = (...args) => spawnSync('python3', ['-I', join(racine, 'tools', 'db', 'pages_md.py'), ...args], { encoding: 'utf8', env: envDuDepot });
const sansPython = spawnSync('python3', ['--version']).error ? 'python3 absent' : false;
const dir = dossierTemporaire('db-donnees');
const unefois = (fabriquer) => { let r; return () => (r ??= fabriquer()); };
const nbFichiersMd = (wiki, type) => readdirSync(join(wiki, type)).filter((f) => f.endsWith('.md')).length;

// Le contenu fourni (l'extrait du site de dev en CI ; sans MAVERICK_CONTENU, la base construite de data/rows) : sa base et ses pages exportées par db:export-pages.
const surLeContenu = unefois(() => {
  const wiki = join(dir, 'wiki-du-contenu');
  const exportDesPages = node('db-export-pages.mjs', ['--out', wiki], process.env);
  if (exportDesPages.status !== 0) throw new Error(`db:export-pages sur le contenu fourni a échoué : ${exportDesPages.stderr || exportDesPages.stdout}`);
  const nbPagesMd = readdirSync(wiki).reduce((n, type) => n + nbFichiersMd(wiki, type), 0);
  return { wiki, nbPagesMd, base: cheminBase({ sansExemples: false }) };
});

test('la base contient les domaines : pages, magies et sorts, classes et capacités, races, bestiaire, équipement', () => {
  const { base, wiki, nbPagesMd } = surLeContenu();
  const fichiersMd = (type) => nbFichiersMd(wiki, type);
  const db = new DatabaseSync(base, { readOnly: true });
  const n = (table) => db.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n;
  const pagesDuType = (type) => db.prepare("SELECT count(*) AS n FROM page WHERE type = ? AND statut <> 'example'").get(type).n;
  assert.equal(n('page'), nbPagesMd);
  assert.equal(n('type_page'), 10);
  // effectifs de l'import : le site de dev, source des données qu'il modifie, peut créer des races, des classes… (lib/historique-site.mjs)
  const historique = historiqueSite(db);
  // classes et dons : les comptes du registre de la migration 0119 (R238 : Boxeur et Porte-étendard, Cuirassé V2), qui les a écrits
  const comptes0119 = registreDeMigration('0119-classes-materiaux-d12').comptes;
  for (const [table, effectif] of [['magie', 15], ['sort', 420], ['magie_specialisation', 28], ['classe', comptes0119.classe], ['capacite', comptes0119.capacite],
    ['race', 27 + RACES_DE_LA_0120.size], ['invocation', 3], ['creature', 63]]) {
    assert.equal(historique.effectifDImport(table), effectif, `${table} : effectif de l'import`);
  }
  // cohérence de l'état courant
  assert.equal(n('capacite'), fichiersMd('capacites'), 'une ligne capacite par page capacites/*.md');
  assert.equal(n('classe'), pagesDuType('classes'), 'une ligne classe par page de classe');
  assert.equal(n('race'), pagesDuType('races'), 'une ligne race par page de race');
  assert.equal(n('race_onglet'), n('race'), 'chaque race a son onglet');
  assert.equal(n('magie'), pagesDuType('magies'), 'une ligne magie par page de magie');
  // décision R1 (27 races et non 23) : les 27 races de la liste du propriétaire sont là, plus Fongoïde et Gémidien (décision R239, migration 0120) ; une
  // race créée depuis le site ne la contredit pas
  assert.equal(historique.lignesDImport('race').filter((r) => horsDeLa0120(r.id)).length, 27, 'décision R1 : 27 races à l’import du classeur');
  assert.equal(historique.effectifDImport('race'), 29, 'décision R239 : 29 races');
  const races = new Set(db.prepare('SELECT id FROM race').all().map((r) => r.id));
  for (const id of ORDRE_DES_RACES) assert.ok(races.has(id), `décision R1 : ${id}`);
  for (const t of ['ressource', 'recette', 'arme', 'armure', 'metier', 'etat', 'peuple', 'note_cellule', 'ecart_source']) assert.ok(n(t) > 0, `${t} est rempli`);
  // la correction du Mercenaire est tracée (classeur de classes) ; les corrections du classeur de Décembre (dump `magie-v10`, R10, migration 0117) ont la leur
  assert.equal(db.prepare("SELECT count(*) AS n FROM correction WHERE dump = 'classes-v7'").get().n, 1, 'la correction du Mercenaire est tracée');
  assert.ok(db.prepare("SELECT count(*) AS n FROM correction WHERE dump = 'magie-v10'").get().n > 0, 'les corrections du classeur de Décembre sont tracées');
  assert.equal(n('correction'), db.prepare("SELECT count(*) AS n FROM correction WHERE dump IN ('classes-v7', 'magie-v10')").get().n, 'aucune autre source de correction');
  // la correction orthographique est bien dans les lignes typées, l'ancien texte n'y est plus (sauf si le site de dev a supprimé le don qui la portait :
  // D11, db:check l'ignore alors)
  if (!historique.supprimee('capacite', { id: 'capacites/mercenaire-chasseur-de-primes' })) assert.ok(db.prepare("SELECT 1 FROM classe WHERE nom LIKE '%Chasseur de primes%' OR id LIKE '%chasseur-de-primes%' LIMIT 1").get() || db.prepare("SELECT 1 FROM capacite WHERE id LIKE '%chasseur-de-primes%' LIMIT 1").get());
  assert.equal(db.prepare("SELECT count(*) AS n FROM capacite WHERE id LIKE '%chasseur-prime%'").get().n, 0);
  db.close();
});

test('db:check : aucun problème sur la base du contenu fourni', () => {
  const r = node('db-check.mjs', [surLeContenu().base]);
  assert.equal(r.status, 0, r.stdout);
  const v = JSON.parse(r.stdout);
  assert.deepEqual(v.problemes, []);
  assert.ok(v.bilan.tables_entites > 0, 'la complétude de v_page_entite est lue');
  assert.equal(v.bilan.page_entite_cibles, undefined, 'la table page_entite est retirée (0159)');
});

test('db:check détecte un défaut injecté (une entité typée qui n’a plus sa page dans la vue v_page_entite)', () => {
  const copie = join(dir, 'defaut.db');
  cpSync(surLeContenu().base, copie);
  const db = new DatabaseSync(copie);
  // une ligne choisie dans l'état courant, pas un id supposé : une maladie perd sa page (0157, colonne maladie.page_id)
  const ligne = db.prepare('SELECT id FROM maladie WHERE page_id IS NOT NULL ORDER BY id LIMIT 1').get();
  assert.ok(ligne, 'une maladie a sa page');
  db.prepare('UPDATE maladie SET page_id = NULL WHERE id = ?').run(ligne.id);
  db.close();
  const r = node('db-check.mjs', [copie]);
  assert.equal(r.status, 1);
  assert.ok(r.stdout.includes(`v_page_entite : maladie:${ligne.id} manque`), r.stdout);
});

test('db:pages-check : les pages de la base du contenu fourni sont celles des .md que db:export-pages en produit (l’export relu par pages_md.py rend les mêmes pages)', { skip: sansPython }, () => {
  const { base, wiki } = surLeContenu();
  const r = pages('check', '--base', base, '--wiki', wiki);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /est à jour/);
});
