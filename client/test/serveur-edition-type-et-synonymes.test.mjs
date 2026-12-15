// Les écritures du service après le passage du type en colonne et des synonymes sur l'élément (migration 0137 ; chantier 4 des mots-clés, lot 2,
// docs/chantier-type-et-synonymes.md, §3, §4, §6) :
//   - le type : « changer le type » (`categories_mot_cle`) écrit `mot_cle.categorie_id` ; retirer le seul type sans en poser un autre est refusé (409) ; un mot-clé
//     ne naît pas sans type (400) ;
//   - les synonymes : écrits sur l'élément du mot-clé (repère, page, sort), jamais sans lui ; l'unicité reste globale ;
//   - chaque bascule d'élément emporte les synonymes (id, écriture, ordre gardés) : la page de notion qui reprend un repère, le mot-clé qui survit à sa page,
//     un mot-clé supprimé qui les retire en les notant ; jamais une cascade silencieuse ;
//   - le rejeu d'un lot noté avant la 0137 : une ligne de mot_cle_categorie devient un changement de `mot_cle.categorie_id`, une de mot_cle_synonyme une
//     écriture de `synonyme` sur l'élément d'aujourd'hui ; ce qui n'a plus rien à remettre est sauté, jamais refusé (R291) ;
//   - les ids de synonymes d'avant ne sont pas redonnés ; les contrôles du contenu signalent un synonyme sans mot-clé.
// Aucune valeur du site n'est figée : les mots-clés et les pages se prennent par requête, les noms écrits sont ceux du test.
//   node --test test/serveur-edition-type-et-synonymes.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { controlerLeContenu } from '../serveur/controles-du-contenu.mjs';
import { adaptateurDuJournal, appliquerUnLot, enregistrer, ErreurEdition, rejouerLeJournal, supprimerPage } from '../serveur/edition.mjs';
import { ouvrirLot } from '../serveur/edition-journal.mjs';
import { chargerJournal } from './aide-journal.mjs';
import { categoriesDuMotCle, idSuivant, synonymesDuMotCle } from '../serveur/edition-mots-cles.mjs';
import { elementDuSynonyme } from '../src/lib/mots-cles-db.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { lotHorsRoute } from './aide-mot-cle-nu.mjs';

const racine = dossierTemporaire('edition-type-et-synonymes');
let n = 0;
function nouvelle() {
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, `b${(n += 1)}`) }).chemin);
  const un = (sql, ...p) => {
    const l = db.prepare(sql).get(...p);
    return l ? { ...l } : undefined;
  };
  const categories = db.prepare('SELECT id FROM categorie_mot_cle ORDER BY id LIMIT 3').all().map((c) => c.id);
  const motLibre = (base) => {
    let t = `${base} ${process.pid}`;
    for (let i = 2; db.prepare('SELECT 1 FROM mot_cle WHERE cle = ?').get(t.toLowerCase().replace(/\s+/g, '-')); i += 1) t = `${base} ${process.pid} ${i}`;
    return t;
  };
  return { db, un, categories, motLibre };
}
const ok = (r) => {
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps;
};
/** Un lot de la route du Glossaire hors voie (un mot-clé y naît nu, avec son repère) : { statut, corps }. */
const nu = (m, operations) => lotHorsRoute(m.db, operations, 'regles/glossaire/');
/** Le refus (ErreurEdition) du lot `operations`, ou null. */
function refus(m, operations) {
  try {
    enregistrer(m.db, { page: 'regles/glossaire/', operations });
    return null;
  } catch (e) {
    if (e instanceof ErreurEdition) return e;
    throw e;
  }
}
/** Un mot-clé nu d'essai (un repère) avec ses synonymes : son id. */
function creerNu(m, base, { synonymes = [], categorie = m.categories[0] } = {}) {
  const r = ok(nu(m, [{ op: 'creer', entite: 'mot_cle', valeurs: { libelle: m.motLibre(base), description: 'Définition d’essai.', categories: [categorie], synonymes } }]));
  return r.crees[0].id;
}
/** Les lignes de `synonyme` de l'élément du mot-clé `id`, dans l'ordre : [{ id, libelle, ordre }]. */
const synonymesDe = (m, id) => m.db.prepare('SELECT id, libelle, ordre FROM v_mot_cle_synonyme WHERE mot_cle_id = ? ORDER BY ordre, id').all(id).map((s) => ({ ...s }));
/** Les modifications du dernier lot du journal : « table:operation ». */
/** Les synonymes sans mot-clé que les contrôles signalent (certains existent déjà dans la base d'import) : leurs ids. */
const orphelins = (db) => controlerLeContenu(db).emplacements.filter((e) => e.regle === 'synonyme_sans_mot_cle').map((e) => e.id);
const noteesDuDernierLot = (db) => db.prepare('SELECT table_nom, operation FROM modification WHERE lot_id = (SELECT id FROM modification_lot ORDER BY rowid DESC LIMIT 1) ORDER BY rang')
  .all().map((l) => `${l.table_nom}:${l.operation}`);
/** Un lot du service par ses outils internes (`supprimerPage`…), les clés étrangères contrôlées à la fin. */
function dansUnLot(db, id, travail) {
  db.exec('BEGIN');
  try {
    const w = ouvrirLot(db, { id, instant: '2026-11-28T00:00:00Z' });
    travail({ db, w, instant: '2026-11-28T00:00:00Z', voie: 'lot' });
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

test('changer le type : `categorie_id` du mot-clé est écrit, noté au journal sur mot_cle (jamais mot_cle_categorie)', () => {
  const m = nouvelle();
  const [c1, c2] = m.categories;
  const id = creerNu(m, 'Essai type', { categorie: c1 });
  assert.deepEqual(categoriesDuMotCle(m.db, id), [c1]);
  ok(nu(m, [{ op: 'categories_mot_cle', mot_cle: id, categories: [c2], avant: [c1] }]));
  assert.deepEqual(categoriesDuMotCle(m.db, id), [c2]);
  assert.equal(m.un('SELECT categorie_id FROM mot_cle WHERE id = ?', id).categorie_id, c2);
  assert.deepEqual(noteesDuDernierLot(m.db).filter((t) => t !== 'mot_cle_ancienne_cle:inserer' && t !== 'mot_cle_ancienne_cle:supprimer' && t !== 'mot_cle:modifier'), []);
  assert.ok(noteesDuDernierLot(m.db).includes('mot_cle:modifier'));
  // le même type : rien d'écrit
  const avant = m.un('SELECT count(*) AS n FROM modification').n;
  ok(nu(m, [{ op: 'categories_mot_cle', mot_cle: id, categories: [c2] }]));
  assert.equal(m.un('SELECT count(*) AS n FROM modification').n, avant);
  // un lot l'écrit en deux temps (« ajouter B », « retirer A ») : la liste qui pose B à côté de A fait de B le type
  ok(nu(m, [{ op: 'categories_mot_cle', mot_cle: id, categories: [c1, c2] }]));
  assert.deepEqual(categoriesDuMotCle(m.db, id), [c1]);
  // la liste est celle de la page : 409 si elle a changé entre-temps
  assert.equal(refus(m, [{ op: 'categories_mot_cle', mot_cle: id, categories: [c2], avant: [c2] }])?.statut, 409);
  assert.deepEqual(categoriesDuMotCle(m.db, id), [c1]);
});

test('le seul type ne se retire pas sans qu’un autre soit posé : 409, rien d’écrit ; deux types sans lien avec le sien aussi', () => {
  const m = nouvelle();
  const [c1, c2, c3] = m.categories;
  const id = creerNu(m, 'Essai type retiré', { categorie: c1 });
  const avant = m.un('SELECT count(*) AS n FROM modification').n;
  const e = refus(m, [{ op: 'categories_mot_cle', mot_cle: id, categories: [] }]);
  assert.equal(e?.statut, 409);
  assert.equal(e.details?.champ, 'categories');
  assert.deepEqual(categoriesDuMotCle(m.db, id), [c1]);
  assert.equal(refus(m, [{ op: 'categories_mot_cle', mot_cle: id, categories: [c2, c3] }])?.statut, 409, 'un seul type');
  assert.equal(refus(m, [{ op: 'categories_mot_cle', mot_cle: id, categories: [c1, c2, c3] }])?.statut, 409, 'un seul type');
  assert.deepEqual(categoriesDuMotCle(m.db, id), [c1]);
  assert.equal(m.un('SELECT count(*) AS n FROM modification').n, avant);
});

test('un mot-clé ne naît pas sans type (400, champ categories), ni avec deux ; rien d’écrit', () => {
  const m = nouvelle();
  const [c1, c2] = m.categories;
  const avant = m.un('SELECT count(*) AS n FROM mot_cle').n;
  // le lot de test (aide-mot-cle-nu.mjs) donne un type à qui n'en a pas : le service, lui, le refuse
  for (const categories of [[], [c1, c2]]) {
    try {
      enregistrer(m.db, { page: 'regles/glossaire/', operations: [{ op: 'creer', entite: 'mot_cle', valeurs: { libelle: m.motLibre('Essai sans type'), categories } }] });
      assert.fail('refus attendu');
    } catch (e) {
      assert.ok(e instanceof ErreurEdition, String(e));
      assert.equal(e.statut, categories.length ? 409 : 400, e.message);
    }
  }
  assert.equal(m.un('SELECT count(*) AS n FROM mot_cle').n, avant);
});

test('les synonymes s’écrivent sur l’élément du mot-clé : son repère ; ids, écritures et ordres gardés ; l’unicité reste globale', () => {
  const m = nouvelle();
  const id = creerNu(m, 'Essai synonymes', { synonymes: ['Zq un', 'Zq deux'] });
  const lignes = m.db.prepare('SELECT id, repere_id, page_id, sort_id, libelle, ordre FROM synonyme WHERE repere_id = ? ORDER BY ordre').all(id).map((s) => ({ ...s }));
  assert.deepEqual(lignes.map((s) => [s.libelle, s.ordre, s.page_id, s.sort_id]), [['Zq un', 0, null, null], ['Zq deux', 1, null, null]]);
  assert.deepEqual(elementDuSynonyme(m.db, id), { page_id: null, sort_id: null, repere_id: id });
  assert.deepEqual(synonymesDuMotCle(m.db, id).map((s) => s.libelle), ['Zq un', 'Zq deux']);
  assert.ok(noteesDuDernierLot(m.db).includes('synonyme:inserer'));
  // réordonner, retirer, ajouter : le synonyme gardé garde sa ligne (son id)
  const [un, deux] = lignes;
  ok(nu(m, [{ op: 'synonymes_mot_cle', mot_cle: id, synonymes: ['Zq deux', 'Zq trois'], avant: ['Zq un', 'Zq deux'] }]));
  const apres = synonymesDe(m, id);
  assert.deepEqual(apres.map((s) => [s.libelle, s.ordre]), [['Zq deux', 0], ['Zq trois', 1]]);
  assert.equal(apres[0].id, deux.id, 'le synonyme gardé garde son id');
  assert.equal(m.un('SELECT 1 AS x FROM synonyme WHERE id = ?', un.id), undefined, 'le retiré est supprimé');
  assert.ok(apres[1].id > Math.max(un.id, deux.id), 'le neuf reçoit un id jamais donné');
  assert.deepEqual(noteesDuDernierLot(m.db).filter((t) => t.startsWith('synonyme:')).sort(), ['synonyme:inserer', 'synonyme:modifier', 'synonyme:supprimer']);
  // l'unicité est globale (R233 (4)) : l'écriture d'un autre mot-clé est refusée
  const autre = creerNu(m, 'Essai autre synonymes');
  const pris = refus(m, [{ op: 'synonymes_mot_cle', mot_cle: autre, synonymes: ['ZQ DEUX'] }]);
  assert.equal(pris?.statut, 409);
  assert.equal(pris.details?.champ, 'synonymes');
  assert.deepEqual(synonymesDe(m, autre), []);
  // la liste est celle de la page : 409 si elle a changé entre-temps
  assert.equal(refus(m, [{ op: 'synonymes_mot_cle', mot_cle: id, synonymes: [], avant: ['Zq un'] }])?.statut, 409);
});

test('la page de notion qui reprend un repère reprend ses synonymes : mêmes ids, mêmes écritures, mêmes ordres', () => {
  const m = nouvelle();
  const id = creerNu(m, 'Essai notion synonymes', { synonymes: ['Zq notion un', 'Zq notion deux'] });
  const avant = synonymesDe(m, id);
  assert.equal(avant.length, 2);
  const r = appliquerUnLot(m.db, { titre: 'Lot d’essai', nature: 'code', travail: (h) => { h.executer({ op: 'creer_page_de_notion', mot_cle_id: id }); h.suivreLesElements(); } });
  assert.ok(r);
  const page = m.un('SELECT id FROM page WHERE mot_cle_id = ?', id).id;
  assert.equal(m.un('SELECT 1 AS x FROM repere WHERE mot_cle_id = ?', id), undefined, 'le repère est parti');
  assert.deepEqual(synonymesDe(m, id), avant);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM synonyme WHERE page_id = ?').get(page).n, 2, 'sur la page, plus sur le repère');
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM synonyme WHERE repere_id IS NOT NULL AND repere_id = ?').get(id).n, 0);
  assert.deepEqual(elementDuSynonyme(m.db, id), { page_id: page, sort_id: null, repere_id: null });
  assert.deepEqual(synonymesDuMotCle(m.db, id).map((s) => s.libelle), ['Zq notion un', 'Zq notion deux']);
});

test('un mot-clé qui survit à sa page garde ses synonymes, sur son repère, avec leur id ; un synonyme ne part jamais en cascade', () => {
  const m = nouvelle();
  const id = creerNu(m, 'Essai survivant synonymes', { synonymes: ['Zq survivant un', 'Zq survivant deux'] });
  appliquerUnLot(m.db, { titre: 'Lot de la page', nature: 'code', travail: (h) => { h.executer({ op: 'creer_page_de_notion', mot_cle_id: id }); h.suivreLesElements(); } });
  const page = m.un('SELECT id FROM page WHERE mot_cle_id = ?', id).id;
  const avant = synonymesDe(m, id);
  const orphelinsAvant = orphelins(m.db);
  assert.equal(avant.length, 2);
  // une référence de la base le tient (un type de dégâts : R289 : il survit à sa page ; le mot-clé d'une magie est celui de sa page depuis la migration 0150, plus une référence à part)
  m.db.prepare('UPDATE type_degats SET mot_cle_id = ?, magie_id = NULL WHERE id = (SELECT id FROM type_degats WHERE magie_id IS NULL ORDER BY id LIMIT 1)').run(id);
  dansUnLot(m.db, 'essai-survivant-synonymes', (ctx) => supprimerPage(ctx, page));
  assert.equal(m.un('SELECT 1 AS x FROM page WHERE id = ?', page), undefined);
  assert.ok(m.un('SELECT 1 AS x FROM repere WHERE mot_cle_id = ?', id), 'il a un repère');
  assert.deepEqual(synonymesDe(m, id), avant, 'mêmes ids, mêmes écritures, mêmes ordres');
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM synonyme WHERE repere_id = ?').get(id).n, 2);
  // le journal a noté le retrait puis la pose de chaque synonyme (aucune cascade silencieuse)
  const notees = m.db.prepare("SELECT operation FROM modification WHERE lot_id = 'essai-survivant-synonymes' AND table_nom = 'synonyme' ORDER BY rang").all().map((l) => l.operation);
  assert.deepEqual(notees, ['supprimer', 'supprimer', 'inserer', 'inserer']);
  assert.deepEqual(orphelins(m.db), orphelinsAvant);
});

test('un mot-clé retiré avec sa page emporte ses synonymes, notés au journal avant sa suppression', () => {
  const m = nouvelle();
  const id = creerNu(m, 'Essai retiré synonymes', { synonymes: ['Zq retiré un'] });
  appliquerUnLot(m.db, { titre: 'Lot de la page', nature: 'code', travail: (h) => { h.executer({ op: 'creer_page_de_notion', mot_cle_id: id }); h.suivreLesElements(); } });
  const page = m.un('SELECT id FROM page WHERE mot_cle_id = ?', id).id;
  const [s] = synonymesDe(m, id);
  dansUnLot(m.db, 'essai-retire-synonymes', (ctx) => supprimerPage(ctx, page));
  assert.equal(m.un('SELECT 1 AS x FROM mot_cle WHERE id = ?', id), undefined, 'le mot-clé part avec sa page');
  assert.equal(m.un('SELECT 1 AS x FROM synonyme WHERE id = ?', s.id), undefined);
  const notees = m.db.prepare("SELECT table_nom, operation FROM modification WHERE lot_id = 'essai-retire-synonymes' ORDER BY rang").all().map((l) => `${l.table_nom}:${l.operation}`);
  assert.ok(notees.indexOf('synonyme:supprimer') >= 0 && notees.indexOf('synonyme:supprimer') < notees.indexOf('mot_cle:supprimer'), notees.join(', '));
  assert.equal(notees.filter((t) => t === 'synonyme:supprimer').length, 1);
});

test('la suppression d’un mot-clé à repère note le retrait de ses synonymes avant le sien, et sa fusion les passe à la cible, sur l’élément de la cible', () => {
  const m = nouvelle();
  const source = creerNu(m, 'Essai fusion source', { synonymes: ['Zq fusion source'] });
  const cible = creerNu(m, 'Essai fusion cible', { synonymes: ['Zq fusion cible'] });
  ok(nu(m, [{ op: 'fusionner_mots_cles', mot_cle: source, dans: cible }]));
  assert.equal(m.un('SELECT 1 AS x FROM mot_cle WHERE id = ?', source), undefined);
  assert.deepEqual(synonymesDe(m, cible).map((s) => s.libelle), ['Zq fusion cible', 'Zq fusion source']);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM synonyme WHERE repere_id = ?').get(cible).n, 2);
  const notees = noteesDuDernierLot(m.db);
  assert.ok(notees.includes('synonyme:supprimer') && notees.includes('synonyme:inserer'), notees.join(', '));
  assert.ok(notees.indexOf('synonyme:supprimer') < notees.indexOf('mot_cle:supprimer'));
  // supprimé : ses synonymes partent, notés
  const seul = creerNu(m, 'Essai supprimé synonymes', { synonymes: ['Zq supprimé'] });
  ok(nu(m, [{ op: 'supprimer', entite: 'mot_cle', cle: { id: seul } }]));
  assert.equal(m.un('SELECT 1 AS x FROM synonyme WHERE libelle = ?', 'Zq supprimé'), undefined);
  const supprimees = noteesDuDernierLot(m.db);
  assert.ok(supprimees.indexOf('synonyme:supprimer') >= 0 && supprimees.indexOf('synonyme:supprimer') < supprimees.indexOf('mot_cle:supprimer'), supprimees.join(', '));
});

test('un id de synonyme donné sous l’ancien nom n’est jamais redonné (plafond, traces du journal)', () => {
  const m = nouvelle();
  const sommet = m.un('SELECT coalesce(max(id), 0) AS n FROM synonyme').n;
  m.db.prepare("INSERT INTO numero_donne (table_nom, colonne, plafond) VALUES ('mot_cle_synonyme', 'id', ?) ON CONFLICT (table_nom, colonne) DO UPDATE SET plafond = excluded.plafond").run(sommet + 500);
  assert.equal(idSuivant(m.db, 'synonyme', { monter: false }), sommet + 501);
  // une trace du journal sous l'ancien nom compte aussi
  m.db.prepare("DELETE FROM numero_donne WHERE table_nom = 'mot_cle_synonyme'").run();
  assert.equal(idSuivant(m.db, 'synonyme', { monter: false }) > sommet, true);
});

test('contrôles du contenu : un synonyme dont la page n’a pas de mot-clé est signalé', () => {
  const m = nouvelle();
  const page = m.un("SELECT id FROM page WHERE type = 'guide' AND statut <> 'example' AND mot_cle_id IS NULL ORDER BY id LIMIT 1");
  const avant = orphelins(m.db);
  m.db.prepare('INSERT INTO synonyme (id, page_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, 0)').run(9999001, page.id, 'Zq orphelin', 'zq-orphelin');
  assert.deepEqual(orphelins(m.db).filter((i) => !avant.includes(i)), ['9999001']);
});

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Le rejeu d'un lot noté avant la migration 0137
// ---------------------------------------------------------------------------------------------------------------------------------------------

const ligne = (table_nom, operation, cle, avant, apres, rang = 1, lot_id = 'ancien') => ({
  lot_id, rang, table_nom, operation, cle: JSON.stringify(cle), avant: avant && JSON.stringify(avant), apres: apres && JSON.stringify(apres),
});

test('rejeu (adaptateur) : une ligne de mot_cle_categorie devient un changement de mot_cle.categorie_id ; ce qui n’a rien à remettre est sauté', () => {
  const m = nouvelle();
  const [c1, c2, c3] = m.categories;
  const id = creerNu(m, 'Essai rejeu type', { categorie: c1 });
  const adapte = adaptateurDuJournal(m.db);
  const cle = (c) => ({ mot_cle_id: id, categorie_id: c });
  // poser B quand le type est A : le type devient B (de A à B)
  const pose = adapte(ligne('mot_cle_categorie', 'inserer', cle(c2), null, cle(c2), 1));
  assert.deepEqual([pose.table_nom, pose.operation, JSON.parse(pose.cle), JSON.parse(pose.avant), JSON.parse(pose.apres)],
    ['mot_cle', 'modifier', { id }, { categorie_id: c1 }, { categorie_id: c2 }]);
  // retirer A (« retirer A » après « ajouter B ») : rien à remettre, le type est déjà B
  assert.equal(adapte(ligne('mot_cle_categorie', 'supprimer', cle(c1), cle(c1), null, 2)).sansEffet, true);
  // poser le type en place : rien à remettre
  assert.equal(adapte(ligne('mot_cle_categorie', 'inserer', cle(c2), null, cle(c2), 3)).sansEffet, true);
  // retirer un type (jamais remplacé) : le mot-clé garde le sien (R291, jamais un refus)
  assert.equal(adapte(ligne('mot_cle_categorie', 'supprimer', cle(c2), cle(c2), null, 4)).sansEffet, true);
  // un mot-clé que la base n'a plus : rien à remettre
  assert.equal(adapte(ligne('mot_cle_categorie', 'inserer', { mot_cle_id: 987654321, categorie_id: c3 }, null, { mot_cle_id: 987654321, categorie_id: c3 }, 5)).sansEffet, true);
});

test('rejeu (adaptateur) : une ligne de mot_cle_synonyme devient une ligne de synonyme sur l’élément d’aujourd’hui ; sans élément, elle est sautée', () => {
  const m = nouvelle();
  const id = creerNu(m, 'Essai rejeu synonyme');
  const adapte = adaptateurDuJournal(m.db);
  const ecrit = { id: 9998001, mot_cle_id: id, libelle: 'Zq ancien', libelle_cle: 'zq-ancien', ordre: 0 };
  const insere = adapte(ligne('mot_cle_synonyme', 'inserer', { id: ecrit.id }, null, ecrit, 1));
  assert.equal(insere.table_nom, 'synonyme');
  assert.deepEqual(JSON.parse(insere.cle), { id: ecrit.id });
  assert.deepEqual(JSON.parse(insere.apres), { id: ecrit.id, libelle: 'Zq ancien', libelle_cle: 'zq-ancien', ordre: 0, repere_id: id });
  // sur un mot-clé de page : la page porte le synonyme
  appliquerUnLot(m.db, { titre: 'Lot de la page', nature: 'code', travail: (h) => { h.executer({ op: 'creer_page_de_notion', mot_cle_id: id }); h.suivreLesElements(); } });
  const pageDeNotion = { id, page: m.un('SELECT id FROM page WHERE mot_cle_id = ?', id).id };
  const adaptePage = adaptateurDuJournal(m.db);
  const surLaPage = adaptePage(ligne('mot_cle_synonyme', 'inserer', { id: 9998002 }, null, { ...ecrit, id: 9998002, mot_cle_id: pageDeNotion.id, libelle: 'Zq page', libelle_cle: 'zq-page' }, 2));
  assert.equal(JSON.parse(surLaPage.apres).page_id, pageDeNotion.page);
  assert.equal('mot_cle_id' in JSON.parse(surLaPage.apres), false);
  // une modification : la ligne est celle de synonyme, sans mot_cle_id ; une qui ne portait que lui n'a plus rien à remettre
  const modifie = adapte(ligne('mot_cle_synonyme', 'modifier', { id: ecrit.id }, { libelle: 'a', ordre: 0 }, { libelle: 'b', ordre: 1 }, 3));
  assert.deepEqual([modifie.table_nom, JSON.parse(modifie.apres)], ['synonyme', { libelle: 'b', ordre: 1 }]);
  assert.equal(adapte(ligne('mot_cle_synonyme', 'modifier', { id: ecrit.id }, { mot_cle_id: id }, { mot_cle_id: id + 1 }, 4)).sansEffet, true);
  // un mot-clé que la base n'a plus : rien à remettre
  assert.equal(adapte(ligne('mot_cle_synonyme', 'inserer', { id: 9998003 }, null, { ...ecrit, id: 9998003, mot_cle_id: 987654321 }, 5)).sansEffet, true);
  // la suppression : la ligne de synonyme, sans mot_cle_id
  const supprime = adapte(ligne('mot_cle_synonyme', 'supprimer', { id: ecrit.id }, ecrit, null, 6));
  assert.deepEqual([supprime.table_nom, JSON.parse(supprime.avant).mot_cle_id], ['synonyme', undefined]);
});

test('rejeu : un lot d’avant la 0137 (mot-clé, repère, catégorie et synonyme à part) est rejoué dans la forme d’aujourd’hui, sans conflit', () => {
  const m = nouvelle();
  const { db } = m;
  // un mot-clé existant des règles (avec son repère), dont le lot ancien change le type et ajoute un synonyme
  const autre = m.un('SELECT r.mot_cle_id AS id, k.categorie_id AS type FROM repere r JOIN mot_cle k ON k.id = r.mot_cle_id ORDER BY r.mot_cle_id LIMIT 1');
  const c1 = autre.type;
  const c2 = m.categories.find((c) => c !== c1);
  const id = db.prepare('SELECT coalesce(max(id), 0) + 1000 AS id FROM mot_cle').get().id;
  const cle = `essai-rejeu-0137-${id}`;
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  chargerJournal(db, { format: 'maverick-edition/1', lots: [{ id: 'lot-ancien-0137', fait_le: '2026-11-28T00:00:00Z', resume: 'mot-clé d’essai', modifications: [
    { rang: 1, table: 'mot_cle', cle: { id }, operation: 'inserer', avant: null, apres: { id, cle, verrou: 0, monnaie_id: null } },
    { rang: 2, table: 'repere', cle: { mot_cle_id: id }, operation: 'inserer', avant: null, apres: { mot_cle_id: id, nom: 'Essai rejeu 0137', adresse: null, definition: null, couleur: null, icone: null } },
    { rang: 3, table: 'mot_cle_categorie', cle: { mot_cle_id: id, categorie_id: c1 }, operation: 'inserer', avant: null, apres: { mot_cle_id: id, categorie_id: c1 } },
    { rang: 4, table: 'mot_cle_synonyme', cle: { id: 9997001 }, operation: 'inserer', avant: null, apres: { id: 9997001, mot_cle_id: id, libelle: 'Zq rejeu', libelle_cle: 'zq-rejeu', ordre: 0 } },
  ] }, { id: 'lot-ancien-0137-b', fait_le: '2026-11-28T00:01:00Z', resume: 'type et synonyme d’un mot-clé existant', modifications: [
    { rang: 1, table: 'mot_cle_categorie', cle: { mot_cle_id: autre.id, categorie_id: c2 }, operation: 'inserer', avant: null, apres: { mot_cle_id: autre.id, categorie_id: c2 } },
    { rang: 2, table: 'mot_cle_categorie', cle: { mot_cle_id: autre.id, categorie_id: c1 }, operation: 'supprimer', avant: { mot_cle_id: autre.id, categorie_id: c1 }, apres: null },
    { rang: 3, table: 'mot_cle_synonyme', cle: { id: 9997002 }, operation: 'inserer', avant: null, apres: { id: 9997002, mot_cle_id: autre.id, libelle: 'Zq rejeu autre', libelle_cle: 'zq-rejeu-autre', ordre: 0 } },
  ] }] });
  rejouerLeJournal(db);
  assert.deepEqual(db.prepare("SELECT detail FROM modification WHERE etat = 'conflit'").all().map((x) => x.detail), []);
  assert.equal(db.prepare('SELECT categorie_id FROM mot_cle WHERE id = ?').get(id)?.categorie_id, c1, 'le type du mot-clé créé');
  assert.deepEqual(db.prepare('SELECT repere_id, libelle FROM synonyme WHERE id = ?').get(9997001), { __proto__: null, repere_id: id, libelle: 'Zq rejeu' });
  assert.equal(db.prepare('SELECT categorie_id FROM mot_cle WHERE id = ?').get(autre.id)?.categorie_id, c2, 'le type changé par « ajouter B », « retirer A »');
  assert.equal(db.prepare('SELECT repere_id FROM synonyme WHERE id = ?').get(9997002)?.repere_id, autre.id);
  db.exec('ROLLBACK');
});
