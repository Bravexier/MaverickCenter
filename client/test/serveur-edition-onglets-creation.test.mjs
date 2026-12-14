// Un onglet des Règles se crée, change d'ordre et de page d'ouverture (R385, qui remplace « ordre et page d'ouverture fixes » de R319 (5), R184 (1), (4), (11) ;
// serveur/edition-plan.mjs#domainesDuPlan `onglet`, #verifierLesOnglets ; lib/edition-modele.mjs#ENTITES.onglet_des_regles ; serveur/edition-lots.mjs#traduire) :
//   - un lot d'édition crée l'onglet, y range des pages (dont l'ouverture d'un autre onglet) et change l'ouverture de cet autre onglet, dans une même écriture ;
//   - les invariants tiennent à la fin de l'écriture (un onglet jamais vide, son ouverture est une de ses pages, ordres sans doublon) : 409, rien n'est écrit ;
//   - l'identifiant d'un onglet (figé, vu dans l'adresse /regles/<id>/) : forme valide (400), ni onglet existant, ni nom réservé, ni adresse de page (409) ;
//   - un lot de changements déposé (POST /api/edition/lots/) fait de même, et le propriétaire annule la ligne seule ;
//   - aucune suppression d'onglet. Aucun identifiant ni titre de l'état visé n'est figé ici : les ids du test sont d'essai, les pages se prennent dans la base.
//   node --test test/serveur-edition-onglets-creation.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { verifierLesOnglets } from '../serveur/edition-plan.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-onglets-creation');
let compteur = 0;
function nouvelle() {
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(compteur += 1)}`) }).chemin);
  const service = { base: () => db, etat: () => ({}), edition: true, journal: () => {}, lots: { enArrierePlan: false } };
  const appel = (methode, chemin, corps) => traiter({ methode, chemin, entetes: { 'content-type': 'application/json' }, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  const lot = (operations) => appel('POST', '/api/edition/', { page: 'regles/', operations });
  return { db, appel, lot };
}
const ok = (r) => {
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps;
};
const refus = (r, statut) => {
  assert.equal(r.statut, statut, JSON.stringify(r.corps));
  return r.corps;
};
const onglets = (db) => db.prepare('SELECT id, titre, ordre, ouverture_page_id FROM regles_onglet ORDER BY ordre, id').all().map((o) => ({ ...o }));
const entrees = (db) => db.prepare('SELECT id, onglet_id, rang FROM regles_onglet_entree ORDER BY id').all().map((e) => ({ ...e }));
const etat = (db) => ({ onglets: onglets(db), entrees: entrees(db) });
const nombreDeLignes = (db) => db.prepare('SELECT count(*) AS n FROM modification').get().n;

/**
 * Un onglet source (au moins trois pages) : son ouverture `ouv`, deux autres pages `a` et `b` ; les entrées sont { id, page_id }. Le test change l'ouverture
 * de la source pour `b` et range `ouv` et `a` dans l'onglet nouveau.
 */
function sourceDEssai(db) {
  for (const o of onglets(db)) {
    const pages = db.prepare('SELECT id, page_id FROM regles_onglet_entree WHERE onglet_id = ? AND page_id IS NOT NULL ORDER BY rang, id').all(o.id).map((e) => ({ ...e }));
    const ouv = pages.find((p) => p.page_id === o.ouverture_page_id);
    const autres = pages.filter((p) => p !== ouv);
    if (ouv && autres.length >= 2) return { onglet: o, ouv, a: autres[0], b: autres[1] };
  }
  throw new Error('aucun onglet à trois pages');
}
const creerUnOnglet = (id, ordre, ouverture, titre = `Onglet d’essai ${id} ${process.pid}`) => ({ op: 'creer', entite: 'onglet_des_regles', valeurs: { id, titre, ordre, ouverture_page_id: ouverture } });
const ranger = (entree, onglet, rang) => ({ op: 'modifier', table: 'regles_onglet_entree', cle: { id: entree.id }, valeurs: { onglet_id: onglet, rang } });
const ouvrir = (onglet, page) => ({ op: 'modifier', table: 'regles_onglet', cle: { id: onglet }, valeurs: { ouverture_page_id: page } });

test('R385 : un lot d’édition crée un onglet, y range deux pages (dont l’ouverture de la source) et change l’ouverture de la source, dans une même écriture', () => {
  const { db, lot, appel } = nouvelle();
  const { onglet, ouv, a, b } = sourceDEssai(db);
  const ordre = Math.max(...onglets(db).map((o) => o.ordre)) + 1;
  const r = ok(lot([creerUnOnglet('essai-onglet', ordre, ouv.page_id), ranger(ouv, 'essai-onglet', 1), ranger(a, 'essai-onglet', 2), ouvrir(onglet.id, b.page_id)]));
  assert.deepEqual(r.crees.map((c) => [c.entite, c.id]), [['onglet_des_regles', 'essai-onglet']]);
  assert.deepEqual({ ...db.prepare('SELECT ordre, ouverture_page_id FROM regles_onglet WHERE id = ?').get('essai-onglet') }, { ordre, ouverture_page_id: ouv.page_id });
  assert.deepEqual(db.prepare('SELECT page_id, rang FROM regles_onglet_entree WHERE onglet_id = ? ORDER BY rang').all('essai-onglet').map((e) => [e.page_id, e.rang]), [[ouv.page_id, 1], [a.page_id, 2]]);
  assert.equal(db.prepare('SELECT ouverture_page_id AS o FROM regles_onglet WHERE id = ?').get(onglet.id).o, b.page_id);
  assert.deepEqual(verifierLesOnglets(db), []);
  // la liste « onglets » des formulaires et le plan vivant le montrent, à sa place
  assert.equal(ok(appel('GET', '/api/edition/listes/')).onglets.at(-1).valeur, 'essai-onglet');
  const plan = ok(appel('GET', '/api/edition/plan/')).onglets.find((o) => o.id === 'essai-onglet');
  assert.deepEqual([plan.ouverture, plan.entrees.length], [ouv.page_id, 2]);
  // l'ordre se change dans un même lot (échange de deux ordres, sans doublon à la fin)
  const [premier, dernier] = [onglets(db)[0], onglets(db).at(-1)];
  ok(lot([{ op: 'modifier', table: 'regles_onglet', cle: { id: premier.id }, valeurs: { ordre: dernier.ordre } }, { op: 'modifier', table: 'regles_onglet', cle: { id: dernier.id }, valeurs: { ordre: premier.ordre } }]));
  assert.deepEqual([onglets(db)[0].id, onglets(db).at(-1).id], [dernier.id, premier.id]);
});

test('R385 : l’ordre des opérations d’un lot est libre ; les invariants se jugent à la fin : onglet vide, ouverture rangée ailleurs, ordre en double : 409, rien n’est écrit', () => {
  const { db, lot } = nouvelle();
  const { onglet, ouv, a, b } = sourceDEssai(db);
  const ordre = Math.max(...onglets(db).map((o) => o.ordre)) + 1;
  const avant = etat(db);
  const lignes = nombreDeLignes(db);
  // un onglet sans page : jamais vide
  assert.match(refus(lot([creerUnOnglet('essai-vide', ordre, ouv.page_id)]), 409).erreur, /n’a plus aucune page|n’est pas dans son menu/);
  // la page d'ouverture quitte son onglet sans qu'une autre l'ouvre
  assert.match(refus(lot([creerUnOnglet('essai-ouv', ordre, a.page_id), ranger(a, 'essai-ouv', 1), ranger(ouv, 'essai-ouv', 2)]), 409).erreur, /ouvre l’onglet/);
  assert.match(refus(lot([ranger(ouv, ongletAutre(db, onglet.id), 99)]), 409).erreur, /ouvre l’onglet/);
  // l'ouverture d'un onglet est une de ses pages
  assert.match(refus(lot([ouvrir(onglet.id, ongletAutrePage(db, onglet.id))]), 409).erreur, /n’est pas dans son menu/);
  // deux onglets au même ordre
  assert.match(refus(lot([creerUnOnglet('essai-ordre', onglets(db)[0].ordre, a.page_id), ranger(a, 'essai-ordre', 1)]), 409).erreur, /même ordre/);
  assert.deepEqual(etat(db), avant);
  assert.equal(nombreDeLignes(db), lignes);
  // dans l'ordre inverse (les pages d'abord vers un onglet qui naît après) : refusé par la clé étrangère de l'onglet, qui n'existe pas encore
  assert.ok(lot([ranger(a, 'essai-ordre-inverse', 1), creerUnOnglet('essai-ordre-inverse', ordre, a.page_id)]).statut >= 400);
  assert.deepEqual(etat(db), avant);
  // le même lot, bien formé, passe : l'ouverture de la source passe d'abord à une autre page, l'ouverture quittée n'est plus retenue
  ok(lot([ouvrir(onglet.id, b.page_id), creerUnOnglet('essai-bien', ordre, ouv.page_id), ranger(ouv, 'essai-bien', 1)]));
  assert.deepEqual(verifierLesOnglets(db), []);
});

const ongletAutre = (db, sauf) => onglets(db).find((o) => o.id !== sauf).id;
const ongletAutrePage = (db, sauf) => db.prepare('SELECT page_id FROM regles_onglet_entree WHERE onglet_id <> ? AND page_id IS NOT NULL ORDER BY id').get(sauf).page_id;

test('R385 : l’identifiant d’un onglet : forme valide (400) ; ni onglet existant, ni nom réservé, ni adresse de page (409) ; titre libre, jamais celui d’un autre onglet', () => {
  const { db, lot } = nouvelle();
  const { onglet, ouv, a } = sourceDEssai(db);
  const ordre = Math.max(...onglets(db).map((o) => o.ordre)) + 1;
  const avant = etat(db);
  const lignes = nombreDeLignes(db);
  for (const mauvais of ['Majuscule', 'avec espace', 'accentué-é', '-tiret', 'tiret-', 'double--tiret', 'sous_tiret']) refus(lot([creerUnOnglet(mauvais, ordre, ouv.page_id)]), 400);
  assert.match(refus(lot([creerUnOnglet(onglet.id, ordre, ouv.page_id)]), 409).erreur, /onglet existant/);
  for (const reserve of ['artisanat', 'glossaire', 'avancees']) assert.match(refus(lot([creerUnOnglet(reserve, ordre, ouv.page_id)]), 409).erreur, /déjà l’adresse d’une page ou un nom réservé/, reserve);
  // l'adresse d'une page : la page `guide/<slug>` existe déjà
  const slug = ouv.page_id.replace(/^guide\//, '');
  assert.match(refus(lot([creerUnOnglet(slug, ordre, ouv.page_id)]), 409).erreur, /adresse d’une page/);
  // le titre d'un autre onglet (comparaison de `normalize`), la page d'ouverture inconnue ou qui n'est pas une page des Règles
  assert.match(refus(lot([creerUnOnglet('essai-titre', ordre, ouv.page_id, onglet.titre.toUpperCase())]), 409).erreur, /déjà le nom de l’onglet/);
  refus(lot([creerUnOnglet('essai-page', ordre, 'guide/page-qui-n-existe-pas')]), 400);
  refus(lot([creerUnOnglet('essai-page', 0, a.page_id)]), 400);
  refus(lot([{ op: 'creer', entite: 'onglet_des_regles', valeurs: { id: 'essai-sans-titre', ordre, ouverture_page_id: a.page_id } }]), 400);
  assert.deepEqual(etat(db), avant);
  assert.equal(nombreDeLignes(db), lignes);
});

test('R385 : aucun onglet ne se supprime depuis le site (409, même vide) ; inconnu : 404', () => {
  const { db, lot } = nouvelle();
  const { ouv, a, b, onglet } = sourceDEssai(db);
  const ordre = Math.max(...onglets(db).map((o) => o.ordre)) + 1;
  ok(lot([ouvrir(onglet.id, b.page_id), creerUnOnglet('essai-retrait', ordre, a.page_id), ranger(a, 'essai-retrait', 1)]));
  assert.match(refus(lot([{ op: 'supprimer', entite: 'onglet_des_regles', cle: { id: 'essai-retrait' } }]), 409).erreur, /ne se supprime pas/);
  assert.match(refus(lot([{ op: 'supprimer', entite: 'onglet_des_regles', cle: { id: onglet.id } }]), 409).erreur, /ne se supprime pas/);
  refus(lot([{ op: 'supprimer', entite: 'onglet_des_regles', cle: { id: 'onglet-inconnu' } }]), 404);
  assert.ok(onglets(db).some((o) => o.id === 'essai-retrait') && ouv);
});

test('R385, R291 : un lot de changements crée l’onglet, range ses pages et change l’ouverture de la source ; le propriétaire annule la ligne seule ; ce que le service refuse reste refusé', async () => {
  const { db, appel } = nouvelle();
  const { onglet, ouv, a, b } = sourceDEssai(db);
  const ordre = Math.max(...onglets(db).map((o) => o.ordre)) + 1;
  const unLot = (operations) => ({ format: 'maverick-lot/1', titre: `Lot d’onglet ${(compteur += 1)}`, nature: 'code', operations });
  const adresse = (id, suite = '') => `/api/edition/lots/${id}/${suite}`;
  // le rang est toujours dit, et change toujours : l'entrée qui change d'onglet reçoit sinon un rang du service, que l'annulation du lot ne saurait remettre
  // (un lot qui « modifie » une valeur à l'identique est refusé : quel que soit l'état de la base, l'entrée peut déjà être au rang voulu, d'où le décalage)
  const ligneEntree = (e, vers, rang) => {
    const avant = db.prepare('SELECT rang FROM regles_onglet_entree WHERE id = ?').get(e.id).rang;
    return { table: 'regles_onglet_entree', cle: { id: e.id }, operation: 'modifier', avant: { onglet_id: onglet.id, rang: avant }, apres: { onglet_id: vers, rang: 1000 + rang } };
  };
  const operations = [
    { table: 'regles_onglet', cle: { id: 'essai-depot' }, operation: 'inserer', apres: { id: 'essai-depot', titre: `Onglet de dépôt ${process.pid}`, ordre, ouverture_page_id: ouv.page_id } },
    ligneEntree(ouv, 'essai-depot', 1),
    ligneEntree(a, 'essai-depot', 2),
    { table: 'regles_onglet', cle: { id: onglet.id }, operation: 'modifier', avant: { ouverture_page_id: ouv.page_id }, apres: { ouverture_page_id: b.page_id } },
  ];
  const avant = etat(db);
  // une colonne que le service ne crée pas : le lot est refusé, rien n'est écrit
  const mauvais = (await appel('POST', '/api/edition/lots/', unLot([{ ...operations[0], apres: { ...operations[0].apres, extra: 1 } }, ...operations.slice(1)]))).corps;
  assert.ok((await appel('POST', adresse(mauvais.id, 'appliquer/'), {})).statut >= 400);
  // l'ouverture de la source oubliée : l'invariant de fin refuse le lot
  const sans = (await appel('POST', '/api/edition/lots/', unLot(operations.slice(0, 3)))).corps;
  assert.ok((await appel('POST', adresse(sans.id, 'appliquer/'), {})).statut >= 400);
  assert.deepEqual(etat(db), avant);
  // le lot complet s'applique
  const proposition = ok2(await appel('POST', '/api/edition/lots/', unLot(operations)), 201);
  const applique = ok2(await appel('POST', adresse(proposition.id, 'appliquer/'), {}));
  assert.equal(applique.etat, 'applique');
  assert.deepEqual({ ...db.prepare('SELECT ordre, ouverture_page_id FROM regles_onglet WHERE id = ?').get('essai-depot') }, { ordre, ouverture_page_id: ouv.page_id });
  assert.equal(db.prepare('SELECT ouverture_page_id AS o FROM regles_onglet WHERE id = ?').get(onglet.id).o, b.page_id);
  assert.deepEqual(db.prepare('SELECT page_id FROM regles_onglet_entree WHERE onglet_id = ? ORDER BY rang').all('essai-depot').map((e) => e.page_id), [ouv.page_id, a.page_id]);
  // l'annulation de la seule ligne de l'ouverture remettrait l'ouverture quittée dans un onglet qui ne la porte plus : refusée, le lot reste appliqué
  const lignes = ok2(await appel('GET', adresse(applique.id))).lignes;
  const ouverture = lignes.find((l) => l.table === 'Onglet des Règles' && l.genre === 'modifier');
  const annulation = await appel('POST', adresse(applique.id, `lignes/${ouverture.n}/annuler/`), {});
  assert.ok(annulation.statut >= 400, JSON.stringify(annulation.corps));
  assert.equal(db.prepare('SELECT ouverture_page_id AS o FROM regles_onglet WHERE id = ?').get(onglet.id).o, b.page_id);
  // le lot entier s'annule : l'onglet nouveau part, ses pages et l'ouverture de la source reviennent
  const annule = await appel('POST', adresse(applique.id, 'annuler/'), {});
  assert.ok(annule.statut < 400, JSON.stringify(annule.corps));
  assert.deepEqual(etat(db), avant);
});
const ok2 = (r, statut = 200) => {
  assert.equal(r.statut, statut, JSON.stringify(r.corps));
  return r.corps;
};
