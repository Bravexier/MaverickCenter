// Chantier 6 « Page ↔ élément », tranche 1 (2026-12-15) : ce que le service et ses lecteurs font de la vue v_page_entite (migration 0157) et de la décision R369.
//   - la ressource `entites-des-pages` lit la vue (la colonne `origine` n'est plus rendue ; adresse et clé inchangées) ;
//   - R369 : la frontière des ressources `pages-du-codex` et `pages` est le type `lore` (plus la provenance `page.source_ref`) : la page « Relations entre les
//     races », tirée d'un classeur, se modifie comme une page du Codex ; une page typée hors Codex reste en lecture seule ;
//   - le contrôle du contenu lit la complétude sur la vue et compare la table stockée à la vue (contrôle de transition) ;
//   - les lecteurs (mentions des mots-clés, onglet DB) rendent la même page par entité qu'avec la table.
// Base vivante neuve dans un dossier temporaire ; aucune valeur précise du contenu n'est lue (invariants et ids lus dans la base).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { controlerLeContenu } from '../serveur/controles-du-contenu.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { texteDePageModifiable } from '../src/lib/edition-modele.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('page-element-lecture');
const { chemin } = preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'db') });
const db = ouvrirBaseVivante(chemin);
const service = { base: () => db, etat: () => ({ service: 'essai', version: '0.0.0-essai' }), journal: () => {}, edition: true, connexion: { session: () => ({ u: 'u-createur', n: 'createur' }) } };
const appel = (methode, adresse, corps) => traiter({ methode, chemin: adresse, entetes: { 'content-type': 'application/json' }, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
const liste = (adresse) => { const r = appel('GET', adresse); assert.equal(r.statut, 200, JSON.stringify(r.corps)?.slice(0, 400)); return r.corps; };
const idsDe = (ressource) => liste(`/api/v1/${ressource}/?limite=500`).elements.map((e) => e.id ?? e.cle);
const PAGE_DES_RELATIONS = 'lore/relations-entre-les-races'; // id figé de la page (serveur/edition.mjs#PAGE_DES_RELATIONS)

test('entites-des-pages : lue par la vue v_page_entite, sans la provenance ; l’adresse d’une ligne (entite_table, entite_id) rend la même ligne que la vue', () => {
  const total = db.prepare('SELECT count(*) AS n FROM v_page_entite').get().n;
  const l = liste('/api/v1/entites-des-pages/?limite=5');
  assert.equal(l.total, total);
  assert.ok(l.elements.length > 0);
  for (const e of l.elements) assert.deepEqual(Object.keys(e).filter((c) => !['cle', 'adresse'].includes(c)).sort(), ['entite_id', 'entite_table', 'page_id', 'principale'], 'ni `origine` ni une autre colonne de la table stockée');
  const e = l.elements[0];
  const adresse = `/api/v1/entites-des-pages/${encodeURIComponent(e.entite_table)},${encodeURIComponent(e.entite_id)}/`;
  const d = liste(adresse);
  const vue = db.prepare('SELECT entite_table, entite_id, page_id, principale FROM v_page_entite WHERE entite_table = ? AND entite_id = ?').get(e.entite_table, e.entite_id);
  assert.deepEqual({ ...d.element }, { ...vue });
  // lecture seule : aucune écriture ne passe
  assert.notEqual(appel('PATCH', adresse, { principale: 0 }).statut, 200);
  assert.equal(appel('DELETE', adresse).statut >= 400, true);
  // un filtre par colonne de la vue passe, une colonne de la table qui n'y est plus est refusée
  const parTable = liste(`/api/v1/entites-des-pages/?entite_table=${encodeURIComponent(e.entite_table)}&limite=500`);
  assert.equal(parTable.total, db.prepare('SELECT count(*) AS n FROM v_page_entite WHERE entite_table = ?').get(e.entite_table).n);
  assert.equal(appel('GET', '/api/v1/entites-des-pages/?origine=docs_typees').statut, 400);
});

test('R369 : la page « Relations entre les races » est servie par pages-du-codex (modifiable), avec toutes les pages lore ; aucune page lore dans `pages`', () => {
  const lore = db.prepare("SELECT id FROM page WHERE type = 'lore' ORDER BY id").all().map((r) => r.id);
  assert.ok(lore.includes(PAGE_DES_RELATIONS), 'la page existe');
  const codex = idsDe('pages-du-codex');
  assert.deepEqual([...codex].sort(), lore, 'pages-du-codex = toutes les pages lore');
  const dans = (ressource, id) => appel('GET', `/api/v1/${ressource}/${encodeURIComponent(id)}/`).statut === 200;
  assert.ok(!dans('pages', PAGE_DES_RELATIONS), 'plus dans les pages en lecture seule');
  assert.ok(lore.every((id) => !dans('pages', id)) && lore.every((id) => dans('pages-du-codex', id)));
  // les trois ressources de `page` se partagent la table sans recouvrement ni oubli (effectifs)
  const total = (ressource) => liste(`/api/v1/${ressource}/?limite=1`).total;
  assert.equal(total('pages-du-guide') + total('pages-du-codex') + total('pages'), db.prepare('SELECT count(*) AS n FROM page').get().n);
  assert.equal(total('pages-du-codex'), lore.length);
  // l'adresse de la page ne change pas : seul le chemin de la ressource change
  assert.equal(appel('GET', `/api/v1/pages/${encodeURIComponent(PAGE_DES_RELATIONS)}/`).statut, 404);
  assert.equal(liste(`/api/v1/pages-du-codex/${encodeURIComponent(PAGE_DES_RELATIONS)}/`).element.id, PAGE_DES_RELATIONS);
});

test('R369 : le texte de la page des relations se modifie par le service comme celui d’une page du Codex ; une page typée hors Codex reste refusée', () => {
  assert.equal(texteDePageModifiable('lore'), true);
  assert.equal(texteDePageModifiable('guide'), true);
  for (const type of ['races', 'classes', 'magies', 'metiers', 'bestiaire', 'ressources', 'capacites']) assert.equal(texteDePageModifiable(type), false, type);
  const avant = db.prepare('SELECT corps_md FROM page WHERE id = ?').get(PAGE_DES_RELATIONS).corps_md;
  const apres = `${avant.trimEnd()}\n`;
  const r = appel('PATCH', `/api/v1/pages-du-codex/${encodeURIComponent(PAGE_DES_RELATIONS)}/`, { corps_md: `${apres}\nUne phrase d'essai.\n` });
  assert.equal(r.statut, 200, JSON.stringify(r.corps)?.slice(0, 400));
  assert.ok(db.prepare('SELECT corps_md FROM page WHERE id = ?').get(PAGE_DES_RELATIONS).corps_md.includes("Une phrase d'essai."));
  // une page hors Codex, sans ligne page_source (la base d'essai en pose une), reste en lecture seule : elle n'est que dans `pages`, le service refuse son texte
  db.exec(`CREATE TEMP TABLE page_modele AS SELECT * FROM page WHERE type = 'races' LIMIT 1;
    UPDATE page_modele SET mot_cle_id = NULL, id = 'races/page-d-essai-r369', slug = 'page-d-essai-r369', titre = 'Page d''essai R369', titre_cle = 'page-d-essai-r369', corps_md = 'Texte.';
    INSERT INTO page SELECT * FROM page_modele; DROP TABLE page_modele;`);
  try {
    assert.equal(db.prepare("SELECT count(*) AS n FROM page_source WHERE page_id = 'races/page-d-essai-r369'").get().n, 0);
    assert.equal(appel('GET', '/api/v1/pages/races%2Fpage-d-essai-r369/').statut, 200);
    assert.equal(appel('GET', '/api/v1/pages-du-codex/races%2Fpage-d-essai-r369/').statut, 404);
    assert.notEqual(appel('PATCH', '/api/v1/pages/races%2Fpage-d-essai-r369/', { corps_md: 'Autre.' }).statut, 200);
    const ecriture = appel('POST', '/api/edition/', { page: 'races/page-d-essai-r369', operations: [{ op: 'modifier', table: 'page', cle: { id: 'races/page-d-essai-r369' }, valeurs: { corps_md: 'Autre.' } }] });
    assert.ok(ecriture.statut >= 400, JSON.stringify(ecriture.corps)?.slice(0, 300));
    assert.equal(db.prepare("SELECT corps_md FROM page WHERE id = 'races/page-d-essai-r369'").get().corps_md, 'Texte.');
  } finally {
    db.exec("DELETE FROM page WHERE id = 'races/page-d-essai-r369'");
  }
});

test('contrôle du contenu : la complétude se lit sur la vue ; la table stockée et la vue disent la même chose (seules des lignes de la colonne page_id d’une table s’ajoutent) ; un écart est signalé', () => {
  // la base vivante elle-même : lecture seule du contrôle, sur une copie VACUUM INTO
  const copieChemin = join(racine, 'copie.db');
  db.exec(`VACUUM INTO '${copieChemin.replaceAll("'", "''")}'`);
  const c = new DatabaseSync(copieChemin);
  try {
    const bilan = controlerLeContenu(c);
    assert.deepEqual(bilan.emplacements.filter((e) => /^page_entite/.test(e.regle)), [], 'aucun écart entre la table et la vue sur la base remplie');
    assert.equal(typeof bilan.bilan.page_entite_en_plus_dans_la_vue, 'number');
    // écart 1 : une ligne de la table dont la page n'est pas celle de la vue
    const ligne = c.prepare("SELECT entite_table, entite_id, page_id FROM page_entite WHERE principale = 0 LIMIT 1").get();
    const autre = c.prepare('SELECT id FROM page WHERE id <> ? LIMIT 1').get(ligne.page_id).id;
    c.prepare('UPDATE page_entite SET page_id = ? WHERE entite_table = ? AND entite_id = ?').run(autre, ligne.entite_table, ligne.entite_id);
    const ecart = controlerLeContenu(c).problemes;
    assert.ok(ecart.some((m) => /page differente/.test(m)), ecart.join('\n').slice(0, 600));
    c.prepare('UPDATE page_entite SET page_id = ? WHERE entite_table = ? AND entite_id = ?').run(ligne.page_id, ligne.entite_table, ligne.entite_id);
    // écart 2 : une ligne de la table que la vue ne dit pas (une entité qui n'existe plus)
    c.exec('PRAGMA foreign_keys = OFF');
    c.prepare("INSERT INTO page_entite (entite_table, entite_id, page_id, principale, origine) SELECT 'arme', 'essai-sans-arme', page_id, 0, origine FROM page_entite WHERE entite_table = 'arme' LIMIT 1").run();
    const absente = controlerLeContenu(c).problemes;
    assert.ok(absente.some((m) => /absente de la vue/.test(m)), absente.join('\n').slice(0, 600));
  } finally {
    c.close();
  }
});
