// Les pages du guide ne portent plus de numéro de chapitre ni de partie (migration data/migrations/0064-guide-sans-chapitres.sql ; demande du
// propriétaire, 2026-10-16 puis 2026-10-18 : « éclater le guide ») : le plan du site (lib/livres.mjs) range les pages, ordre de lecture et couleurs
// compris. Le registre de la migration (0064-guide-sans-chapitres.json) garde la trace de ce qui est parti : les 24 chapitres de l'ancien guide, leur
// numéro et leur partie. Ici : le registre est complet et s'accorde au SQL de la migration ; plus aucune page de la base n'a ces clés, plus rien ne
// les déclare ni ne les lit ; Découvrir garde l'ordre de lecture de l'ancien guide et chaque ancien chapitre a sa place dans le plan, ou est fusionné
// dans une page qui l'a (lib/livres.mjs#PAGES_ABSORBEES), ou est retiré (le Lexique) ou supprimé (R184 (9)).
//   node --test test/guide-sans-chapitres.test.mjs
import { donneesDesPages } from '../src/lib/pages-db.mjs';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { DECOUVRIR, estDansDecouvrir, estDesOnglets, estDuGuideDuMj, installerLePlan, ongletDe, PAGES_ABSORBEES, PAGES_RETIREES, PAGES_SUPPRIMEES, pagesDeLaRubrique } from '../src/lib/livres.mjs';
import { chargerPlanDesRegles } from '../src/lib/plan-des-regles-db.mjs';
import { baseDImport } from './aide-base-d-import.mjs';
import { PAGE_RETIREE_PAR_LA_0122, retireeParLa0122 } from './aide-migration-0122.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

const racine = (chemin) => fileURLToPath(new URL(`../../${chemin}`, import.meta.url));
const lire = (chemin) => readFileSync(racine(chemin), 'utf8');
const db = ouvrirBase({ sansExemples: false });
installerLePlan(chargerPlanDesRegles(db));

test('la base : `page.donnees` est retirée (0160), le frontmatter est calculé des tables : aucune page ne porte « chapitre » ou « partie »', () => {
  assert.ok(!db.prepare('PRAGMA table_info(page)').all().some((c) => c.name === 'donnees'));
  const restes = [...donneesDesPages(db)].filter(([, d]) => 'chapitre' in d || 'partie' in d).map(([id]) => id);
  assert.deepEqual(restes, []);
});

test('plus rien ne les déclare (content.config.ts) ni ne les lit (site, service, scripts, importeurs)', () => {
  const config = lire('client/src/content.config.ts');
  assert.doesNotMatch(config, /^\s*(chapitre|partie)\s*:/m, 'content.config.ts déclare encore chapitre ou partie');
  // une lecture de ces clés de page.donnees ou du frontmatter : chemin JSON, data.chapitre, `donnees` et la clé sur la même ligne, déstructuration
  // (« const { chapitre } = … »), ou une propriété d'un objet nommé comme un frontmatter (fm, frontmatter) — hors commentaires ; une recherche par
  // motifs : une lecture écrite autrement lui échapperait
  const lecture = [/\$\.(chapitre|partie)\b/, /\bdata\??\.(chapitre|partie)\b/, /\bdonnees\b.*\b(chapitre|partie)\b/, /\[['"](chapitre|partie)['"]\]/, /\.get\(['"](chapitre|partie)['"]/,
    /\{[^}]*\b(chapitre|partie)\b[^}]*\}\s*=[^=>]/, /\b(fm|frontmatter)\??\.(chapitre|partie)\b/];
  const commentaire = /^\s*(\/\/|\*|\/\*|#|--)/;
  const fichiers = [];
  const parcourir = (dossier) => {
    for (const nom of readdirSync(dossier)) {
      if (nom === 'node_modules' || nom === '__pycache__' || nom === 'content') continue;
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (/\.(mjs|js|ts|astro|py)$/.test(nom)) fichiers.push(chemin);
    }
  };
  for (const d of ['client/src', 'client/serveur', 'client/scripts', 'tools']) parcourir(racine(d));
  assert.ok(fichiers.length > 100, `${fichiers.length} fichiers lus`);
  const trouves = [];
  for (const f of fichiers) {
    readFileSync(f, 'utf8').split('\n').forEach((ligne, i) => {
      if (!commentaire.test(ligne) && lecture.some((re) => re.test(ligne))) trouves.push(`${f.slice(racine('').length)}:${i + 1} ${ligne.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(trouves, []);
});

test('le plan garde l’ordre de lecture de l’ancien guide dans Découvrir, et chaque ancien chapitre y a sa place (Découvrir, un onglet des Règles, Guide du MJ), ou celle de la page qui l’absorbe ; une page retirée ou supprimée n’en a plus', () => {
  // les ids, numéros et parties des chapitres de l'ancien guide : registre de la 0064, ou ce qu'en garde test/fixtures/registres-sortis.json (sans texte)
  // une fois le contenu sorti (test/aide-registres-sortis.mjs) ; le plan courant, lui, reste
  const registre = registreDeMigration('0064-guide-sans-chapitres');
  const parId = new Map(registre.pages.map((p) => [p.id, p]));
  const placeDe = (id) => (Object.hasOwn(PAGES_ABSORBEES, id) ? PAGES_ABSORBEES[id] : id);
  // le Lexique (chapitre 23), retiré le 2026-11-05 (migration 0090), et l'Aide-mémoire (22) et Les documents des règles (24), supprimés (R184 (9)) : ni
  // dans le plan, ni dans la base ; de même « La montée de niveau », retirée par la migration 0122 (son registre : aide-migration-0122.mjs)
  const sansPlace = (id) => Object.hasOwn(PAGES_RETIREES, id) || PAGES_SUPPRIMEES.includes(id);
  assert.deepEqual(registre.pages.filter((p) => sansPlace(p.id)).map((p) => p.id),
    [PAGE_RETIREE_PAR_LA_0122, 'guide/aide-memoire', 'guide/lexique', 'guide/les-documents-des-regles'].filter((id) => parId.has(id)).sort((a, b) => parId.get(a).chapitre - parId.get(b).chapitre));
  assert.deepEqual(registre.pages.filter((p) => sansPlace(p.id) && !retireeParLa0122(p.id)).map((p) => [p.chapitre, p.id]),
    [[22, 'guide/aide-memoire'], [23, 'guide/lexique'], [24, 'guide/les-documents-des-regles']]);
  for (const p of registre.pages.filter((x) => sansPlace(x.id))) assert.equal(ongletDe(p.id), null, p.id);
  const numeros = pagesDeLaRubrique(DECOUVRIR).map((p) => parId.get(p.id)?.chapitre).filter((n) => n !== undefined);
  assert.deepEqual(numeros, [1, 3], 'Découvrir : Bienvenue, L’univers');
  // l'ordre des onglets est celui du propriétaire (R184, R185), plus celui des anciens chapitres ; la création du personnage (5 à 11) le garde, dans le
  // plan de l'import (le site de dev réordonne les menus et change une page d'onglet : test/aide-base-d-import.mjs)
  const ficheDImport = chargerPlanDesRegles(baseDImport()).find((o) => o.entrees.some((e) => e.page === 'guide/creer-son-personnage'));
  const fiche = ficheDImport.entrees.map((e) => parId.get(e.page)?.chapitre).filter((n) => n !== undefined);
  assert.deepEqual(fiche, [5, 6, 7, 8, 9, 10, 11]);
  for (const p of registre.pages.filter((x) => !sansPlace(x.id))) {
    const id = placeDe(p.id);
    if (!db.prepare('SELECT 1 FROM page WHERE id = ?').get(id)) {
      assert.ok(historiqueSite(db).supprimee('page', { id }), `${id} (ancien chapitre ${p.chapitre}) absente sans que le site de dev l’ait supprimée`);
      continue;
    }
    const place = estDansDecouvrir(id) ? 'decouvrir' : estDuGuideDuMj(id) ? 'mj' : estDesOnglets(id) ? 'onglet' : null;
    assert.ok(place, `${p.id} (ancien chapitre ${p.chapitre}) n’a plus de place`);
  }
});
