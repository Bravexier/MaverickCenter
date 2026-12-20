// Les documents Google cités par le site sont les copies du Drive du propriétaire (migration data/migrations/0014-sources-copies-drive.sql, registre
// .json) : plus aucune trace d'un identifiant d'origine dans la base, le manifeste ou les extracteurs ; les renvois des pages et l'ordre des sources sont
// ceux d'avant, seul l'identifiant du fichier a changé (une copie garde le titre et les onglets de l'original).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { baseDImport } from './aide-base-d-import.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';
import { TABLES_DES_NOTES } from '../src/lib/notes-de-version.mjs';

const racine = (chemin) => fileURLToPath(new URL(`../../${chemin}`, import.meta.url));
const lire = (chemin) => readFileSync(racine(chemin), 'utf8');
const registre = JSON.parse(lire('sources/copies-drive.json'));
const manifeste = JSON.parse(lire('sources/sources.json'));
const db = ouvrirBase({ sansExemples: false });
const ID_GOOGLE = /^[A-Za-z0-9_-]{25,}$/;
const parTitre = new Map(registre.copies.map((c) => [c.titre, c]));

test('registre : chaque copie a son identifiant d’origine et le nouveau, tous distincts', () => {
  const ids = registre.copies.flatMap((c) => [c.avant, c.apres]);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of registre.copies) {
    assert.match(c.avant, ID_GOOGLE, c.titre);
    assert.match(c.apres, ID_GOOGLE, c.titre);
    assert.ok(['doc', 'sheet'].includes(c.genre), c.titre);
  }
  assert.equal(registre.copies.length, 15);
  assert.equal(registre.non_copies.length, 2);
});

// Décision R84 (migration 0048) : à une mise à jour depuis un classeur, un lien vers un document Google suit ce qu'écrit le classeur original. Les
// descriptions des fioles en verre et des kits d'alchimiste (« Ressources et Craft », Équipement inventaire!BA4:BA22) et le tableau de la page qui
// les recopie renvoient donc au Google Doc « Alchimie » original ; ses sources (page_source, source) restent la copie.
const ORIGINAUX_PERMIS = [
  { titre: 'Alchimie', table: 'ressource', colonne: 'description', n: 9 },
  { titre: 'Alchimie', table: 'page', colonne: 'corps_md', n: 1 },
];

test('base : aucune colonne de texte ne cite plus un identifiant d’origine (sauf les liens de la décision R84)', () => {
  // section 15 (notes de version, historique des modifications du site) sautée : des traces, qui citent la production d'avant la livraison (master
  // peut précéder la migration 0014) et les valeurs au moment de chaque modification (lib/notes-de-version.mjs#TABLES_DES_NOTES) ; les sources
  // qu'elles citent sont contrôlées ici dans leurs propres tables
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND sql NOT LIKE 'CREATE VIRTUAL%'").all()
    .filter(({ name }) => !TABLES_DES_NOTES.includes(name));
  let colonnes = 0;
  for (const { name } of tables) {
    for (const { name: col } of db.prepare('SELECT name FROM pragma_table_info(?) WHERE type = ?').all(name, 'TEXT')) {
      colonnes += 1;
      for (const c of registre.copies) {
        const n = db.prepare(`SELECT count(*) AS n FROM "${name}" WHERE instr("${col}", ?) > 0`).get(c.avant).n;
        const permis = ORIGINAUX_PERMIS.find((o) => o.titre === c.titre && o.table === name && o.colonne === col)?.n ?? 0;
        // au plus les liens permis (le site de dev supprime des ressources, réécrit leur description) ; exactement eux à l'import (ci-dessous)
        assert.ok(n <= permis, `${name}.${col} cite ${c.titre} (${c.avant}) ${n} fois, ${permis} permis`);
      }
    }
  }
  assert.ok(colonnes > 500, `${colonnes} colonnes lues`);
  const dImport = baseDImport();
  for (const o of ORIGINAUX_PERMIS) {
    const { avant } = registre.copies.find((c) => c.titre === o.titre);
    assert.equal(dImport.prepare(`SELECT count(*) AS n FROM "${o.table}" WHERE instr("${o.colonne}", ?) > 0`).get(avant).n, o.n, `${o.table}.${o.colonne} à l’import`);
  }
});

test('sources : une ligne par document cité, id dérivé du nouvel identifiant, les renvois des pages comme avant la migration', () => {
  const lignes = db.prepare("SELECT s.id, s.texte, s.url, c.genre, c.google_id FROM source s JOIN classeur c ON c.id = s.classeur_id WHERE c.google_id IS NOT NULL ORDER BY s.id").all();
  const cites = new Map(lignes.map((l) => [l.google_id, l]));
  const attendus = ['Classe Maverick V7', 'Les races', 'Magie Maverick V8', 'Invocation', 'Ressources et Craft', 'Mode hyper et co',
    'Règle du jeu/Guide pour MJ - Maverick', 'Créer sa fiche de personnage', 'MÉTIER', 'Alchimie', 'Fiche personnage Maverick Auto V15.2.2'];
  for (const titre of attendus) {
    const { apres, genre } = parTitre.get(titre);
    const l = cites.get(apres);
    assert.ok(l, `${titre} : source absente`);
    assert.equal(l.id, `google-${genre}:${apres}`);
    assert.equal(l.genre, genre);
    assert.equal(l.texte, l.url);
    assert.ok(l.url.includes(`/d/${apres}/`), l.url);
  }
  // les renvois des pages tels que la migration les a laissés (le site de dev, source des données qu'il modifie, peut créer ou supprimer une page)
  const ids = new Set(attendus.map((t) => `google-${parTitre.get(t).genre}:${parTitre.get(t).apres}`));
  // 1 069 après la migration 0014 ; 1 068 depuis la migration 0049, qui retire la page de l'onglet « Statistiques » de « Magie Maverick V8 » (décision R86) ;
  // 1 057 depuis la refonte des pages du guide (2026-10-18, db:sync-pages) : les sept pages fusionnées retirées (18 renvois), leurs sources reportées sur
  // la page qui les absorbe (« Créer son personnage » : 6 de plus) et la nouvelle page « Rejoindre une partie » (1) ; 1 099 depuis la réécriture de leurs
  // textes (le même jour) : les dix-sept pages réécrites citent chacune les documents dont elles tirent leurs faits (42 renvois de plus, et 2 vers le
  // CODEX Maverick, hors des onze documents de la migration) ; 1 096 depuis le retrait de la page « Rejoindre une partie » (2026-11-05, db:sync-pages,
  // réponse du propriétaire : « Efface la page "Rejoindre une partie" et son lien. ») : ses trois renvois vers des documents Google ; 1 087 depuis le
  // retrait de la page « Lexique » (2026-11-05, migration 0090 : devenue des mots-clés) : ses neuf renvois vers des documents Google ; 1 171 depuis le
  // nouveau plan des pages de règles (2026-11-06, R184 et R185 : db:sync-pages puis migration 0091) : les 23 pages nouvelles citent les sources de la
  // page dont elles viennent (99 renvois), les six pages retirées en citaient 15 ; 1 163 depuis le retrait de trois pages des combats (2026-11-06,
  // migration 0094, demande du propriétaire : « Postures », « Les boss et leurs postures », « Mode Super ») : leurs huit renvois vers des documents Google ;
  // 1 162 depuis le retrait de la « Liste des effets mode hyper » (2026-11-06, migration 0095, demande du propriétaire) : son renvoi vers le classeur
  // « Mode hyper et co » ; 1 161 depuis le retrait de « Altérations d'états et Mode Hyper » (2026-11-06, migration 0096, demande du propriétaire) : son
  // renvoi vers « Règle du jeu/Guide pour MJ - Maverick ». Les renvois que retire une migration postérieure se lisent dans son registre : la 0119
  // supprime le don Large du Cuirassé (R238 (2)) et ses lignes page_source ; la 0122 (2026-11-13, demande du propriétaire), la page « La montée de
  // niveau » et ses cinq lignes page_source ; la 0123 retire « Les neuf alignements », fondue dans « Alignement » (2026-11-13, demande du
  // propriétaire), et ses lignes page_source ; la 0124 retire « Accessoires et Ceinture », fondue dans « Inventaire/Sac à dos » (décision R272), et
  // ses lignes page_source
  // (registres des migrations mixtes, ou ce qu'en garde test/fixtures/registres-sortis.json une fois sorties : les lignes page_source, des ids)
  const registreDe = registreDeMigration;
  const retiresDepuis = [...registreDe('0119-classes-materiaux-d12').cuirasse.page_source_supprimees,
    ...registreDe('0122-retrait-la-montee-de-niveau').page_source_supprimees,
    ...['0123-fusion-pages-alignement', '0124-retrait-accessoires-et-ceinture'].flatMap((nom) => registreDe(nom).pages_retirees.flatMap((p) => p.page_source_supprimees))];
  assert.equal(historiqueSite(db).lignesDImport('page_source').filter((r) => ids.has(r.source_id)).length + retiresDepuis.filter((r) => ids.has(r.source_id)).length, 1161);
  // aujourd'hui : tout renvoi vers un document Google cite une copie du registre, l'un des deux documents non copiés par la migration ou la copie que
  // le propriétaire en a faite depuis (manifeste : entrée dont `original` cite l'identifiant d'origine ; CODEX Maverick et Bestiaire 2.0, 2026-10-11)
  const copiesUlterieures = manifeste.google.filter((g) => registre.non_copies.some((n) => g.id !== n.id && g.original?.includes(`/d/${n.id}/`))).map((g) => g.id);
  assert.deepEqual(copiesUlterieures, ['1tH-T9k-a3sADBtKWHxcuMcN94_VA8-Zo2BTzee9O7Tg', '1WWCmI4nwkBnLcvkEsQEd-Cd_P5rb22NDJllCTO5yhsE'], 'CODEX Maverick, Bestiaire 2.0');
  const permis = new Set([...registre.copies.map((c) => c.apres), ...registre.non_copies.map((c) => c.id), ...copiesUlterieures]);
  for (const r of db.prepare('SELECT p.page_id, c.google_id FROM page_source p JOIN source s ON s.id = p.source_id JOIN classeur c ON c.id = s.classeur_id WHERE c.google_id IS NOT NULL').all()) {
    assert.ok(permis.has(r.google_id), `${r.page_id} : ${r.google_id}`);
  }
});

test('liens : les 9 ressources vers le Doc « Alchimie » original, comme le classeur (décision R84, migration 0048) ; le lien du Mage Bleu vers « Familiers » est retiré (migration 0019)', () => {
  const { avant, apres } = parTitre.get('Alchimie');
  const ressources = (base, id) => base.prepare('SELECT count(*) AS n FROM ressource WHERE instr(description, ?) > 0').get(id).n;
  const recopies = (base) => base.prepare("SELECT corps_md FROM page WHERE id = 'ressources/equipement-inventaire'").get().corps_md.split(`/d/${avant}/`).length - 1;
  // neuf à l'import, dans les ressources et dans le tableau de la page « Équipement inventaire » qui les recopie ; aujourd'hui, la page recopie
  // celles qui restent (le site de dev supprime des ressources)
  assert.deepEqual([ressources(baseDImport(), avant), recopies(baseDImport())], [9, 9]);
  assert.equal(ressources(db, apres), 0);
  assert.equal(recopies(db), ressources(db, avant));
  // les sources des pages d'alchimie restent la copie
  const corps = db.prepare("SELECT corps_md FROM page WHERE id = 'ressources/equipement-inventaire'").get().corps_md;
  assert.ok(!corps.includes(apres));
  assert.ok(db.prepare('SELECT count(*) AS n FROM page_source WHERE source_id = ?').get(`google-doc:${apres}`).n > 50);
  assert.equal(db.prepare('SELECT count(*) AS n FROM classeur WHERE google_id = ?').get(avant).n, 0);
});

const SOURCES_ORIGINALES = new Set(['1o9MZxPH6iM8ZB4BVKmF2pyCgVzh6ap2S5pDvro-C-P0']);

test('manifeste : chaque document copié pointe sur sa copie et garde l’URL d’origine ; les non copiés restent sur l’original, avec leur titre', () => {
  const avant = new Map(registre.copies.map((c) => [c.avant, c]));
  const apres = new Map(registre.copies.map((c) => [c.apres, c]));
  const nonCopies = new Set(registre.non_copies.map((c) => c.id));
  for (const g of manifeste.google) {
    if (nonCopies.has(g.id)) {
      assert.ok(g.url.includes(g.id) && g.note && g.title, g.id);
      continue;
    }
    // copié par le propriétaire après la migration (CODEX Maverick, 2026-10-11) : la copie, son titre, l'adresse d'origine d'un document non copié
    const origine = registre.non_copies.find((n) => g.original?.includes(`/d/${n.id}/`));
    if (origine) {
      assert.ok(g.url.includes(`/d/${g.id}/`) && g.title && g.note, g.id);
      assert.ok(!manifeste.google.some((x) => x.id === origine.id), `${g.title} : l’original n’est plus une entrée du manifeste`);
      continue;
    }
    // classeur lu sur son original, ni copié par la migration ni non copié (R332 : « Magie Maverick V10 » remplace la V8) : l'adresse porte son identifiant
    if (SOURCES_ORIGINALES.has(g.id)) {
      assert.ok(g.url.includes(`/d/${g.id}/`) && g.title && g.note && !g.original, g.id);
      continue;
    }
    const c = apres.get(g.id);
    assert.ok(c, `${g.id} n’est pas une copie du registre`);
    assert.equal(g.title, c.titre);
    assert.ok(g.url.includes(`/d/${c.apres}/`), g.url);
    assert.ok(g.original.includes(`/d/${c.avant}/`), g.original);
    assert.ok(!avant.has(g.id));
  }
  assert.equal(manifeste.google.length, 12);
});

test('extracteurs : les identifiants de classeur des outils d’import sont ceux des copies', () => {
  const dossier = racine('tools/sheets');
  for (const f of readdirSync(dossier).filter((x) => x.endsWith('.py'))) {
    const texte = readFileSync(`${dossier}/${f}`, 'utf8');
    for (const c of registre.copies) assert.ok(!texte.includes(c.avant), `tools/sheets/${f} cite encore ${c.titre}`);
  }
  for (const [fichier, titre] of [['classes.py', 'Classe Maverick V7'], ['magies.py', 'Magie Maverick V8'], ['invocations.py', 'Invocation'], ['equipement.py', 'Ressources et Craft']]) {
    assert.match(lire(`tools/sheets/${fichier}`), new RegExp(`^FILE_ID = "${parTitre.get(titre).apres}"$`, 'm'), fichier);
  }
});
