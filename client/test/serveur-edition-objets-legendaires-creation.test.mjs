// La création d'un objet légendaire et de ses formes depuis le site de dev (demande du propriétaire, 2027-01-01) : page du Codex, mot-clé, objet, magies,
// bloc de rang 1 ; droits du mode modification ; l'arme dans les règles de la fiche ; suppression (les fiches la perdent) ; rejeu du journal. Objets inventés.
//   node --test test/serveur-edition-objets-legendaires-creation.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { enregistrer, listes, rejouerLeJournal } from '../serveur/edition.mjs';
import { lireTables } from '../serveur/notes-de-version.mjs';
import { comparerBases } from '../src/lib/notes-de-version.mjs';
import { analyserEffetDArme, ECRITURES_COMPTEES, estUneClauseComptee } from '../src/lib/arme-champs.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { ENTITES, TABLES } from '../src/lib/edition-modele.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { LORE_A_ECRIRE } from '../src/lib/objets-legendaires.mjs';
import { chargerObjetsLegendaires } from '../src/lib/objets-legendaires-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { poserLAcces } from './aide-acces-d-essai.mjs';
import { compteDEssai } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { chargerJournal, journalExporte } from './aide-journal.mjs';

const racine = dossierTemporaire('creation-objet-legendaire');
let compteur = 0;
const vivante = () => ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(compteur += 1)}`) }).chemin);
const db = vivante();
after(() => db.close());

const un = (sql, ...p) => { const l = db.prepare(sql).get(...p); return l ? { ...l } : undefined; };
const toutes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
const creer = (entite, valeurs) => enregistrer(db, { page: 'objets-legendaires/', operations: [{ op: 'creer', entite, valeurs }] });
const modifier = (table, cle, valeurs) => enregistrer(db, { page: 'objets-legendaires/', operations: [{ op: 'modifier', table, cle, valeurs }] });
const supprimer = (entite, cle) => enregistrer(db, { page: 'objets-legendaires/', operations: [{ op: 'supprimer', entite, cle }] });
const refuse = (action, statut, motif) => assert.throws(action, (e) => e.statut === statut && (!motif || motif.test(e.message)), `${statut}`);

const nomLibre = (base) => {
  let n = base;
  for (let i = 2; un('SELECT 1 FROM page WHERE id = ? OR titre_cle = ?', `lore/${normalize(n)}`, normalize(n)); i += 1) n = `${base} ${i}`;
  return n;
};
const magies = toutes('SELECT id FROM magie ORDER BY ordre LIMIT 2').map((l) => l.id);
const famille = un('SELECT id FROM arme_famille WHERE maitrisable = 1 ORDER BY ordre LIMIT 1').id;
const armesDeLaFiche = (pageId) => chargerReglesDeFiche(db).armes_legendaires.filter((a) => a.objet_id === pageId);
const lignesDe = (table, pageId) => toutes(`SELECT * FROM ${table} WHERE page_id = ? ORDER BY 1, 2`, pageId);

const NOM = nomLibre('Lame d’essai du Créateur');
let PAGE;

test('création complète : la page du Codex, son mot-clé, l’objet, ses magies dans l’ordre et le bloc de rang 1', () => {
  const r = creer('objet_legendaire', {
    nom: NOM, categorie: 'arme', magies: [magies[1], magies[0]], famille_id: famille, degats: '+15', competence: 'les-deux', texte: '- Effet d’essai',
  });
  PAGE = r.crees[0].id;
  assert.equal(PAGE, `lore/${normalize(NOM)}`);
  const page = un('SELECT * FROM page WHERE id = ?', PAGE);
  assert.deepEqual([page.type, page.statut, page.titre, page.corps_md.trim()], ['lore', 'draft', NOM, LORE_A_ECRIRE]);
  const motCle = un('SELECT m.* FROM mot_cle m WHERE id = ?', page.mot_cle_id);
  assert.equal(un('SELECT libelle_cle AS c FROM categorie_mot_cle WHERE id = ?', motCle.categorie_id).c, 'objet-legendaire');
  assert.equal(motCle.verrou, 0);
  assert.ok(toutes('SELECT tag_id FROM page_tag WHERE page_id = ?', PAGE).length, 'rangée dans le Codex');
  assert.equal(un('SELECT categorie FROM objet_legendaire WHERE page_id = ?', PAGE).categorie, 'arme');
  assert.deepEqual(lignesDe('objet_legendaire_magie', PAGE).map((l) => [l.rang, l.magie_id]), [[1, magies[1]], [2, magies[0]]]);
  const [bloc] = lignesDe('objet_legendaire_bloc', PAGE);
  assert.deepEqual([bloc.rang, bloc.titre, bloc.famille_id, bloc.degats, bloc.competence], [1, null, famille, '+15', 'les-deux']);
  assert.ok(chargerObjetsLegendaires(db).armes.some((o) => o.id === PAGE));
  assert.deepEqual(toutes('PRAGMA foreign_key_check'), []);
});

test('l’arme créée est aussitôt dans les règles de la fiche, sous sa famille, avec ses dégâts', () => {
  const [arme] = armesDeLaFiche(PAGE);
  assert.deepEqual([arme.famille_id, arme.nom, arme.degats.texte], [famille, NOM, '+15']);
  const a = poserLAcces({ prefixe: 'fiche-regles' });
  const r = traiter({ methode: 'GET', chemin: '/api/fiche/regles/', entetes: a.session('mj') }, { base: () => db, etat: () => ({}), edition: true, connexion: a.connexion, acces: a.acces });
  assert.equal(r.statut, 200);
  assert.ok(String(r.brut).includes(`${PAGE}#1`));
});

test('le nom seul : catégorie « arme » d’office, rien de rempli ; sans famille ou sans dégâts, l’arme n’est pas proposée', () => {
  const nom = nomLibre('Objet d’essai nu');
  const page = creer('objet_legendaire', { nom }).crees[0].id;
  assert.equal(un('SELECT categorie FROM objet_legendaire WHERE page_id = ?', page).categorie, 'arme');
  assert.deepEqual(lignesDe('objet_legendaire_magie', page), []);
  const [bloc] = lignesDe('objet_legendaire_bloc', page);
  assert.deepEqual(Object.entries(bloc).filter(([c, v]) => !['page_id', 'rang', 'mode_super'].includes(c) && v !== null), []);
  assert.deepEqual(armesDeLaFiche(page), []);
  modifier('objet_legendaire_bloc', { page_id: page, rang: 1 }, { degats: '+3' });
  assert.deepEqual(armesDeLaFiche(page), [], 'des dégâts sans famille');
  modifier('objet_legendaire_bloc', { page_id: page, rang: 1 }, { famille_id: famille, degats: '' });
  assert.deepEqual(armesDeLaFiche(page), [], 'une famille sans dégâts');
  modifier('objet_legendaire_bloc', { page_id: page, rang: 1 }, { degats: '+3' });
  assert.equal(armesDeLaFiche(page).length, 1);
});

test('refus : nom pris (409), nom manquant, catégorie, magie et famille inconnues ; rien n’est écrit', () => {
  const avant = un('SELECT (SELECT count(*) FROM page) AS p, (SELECT count(*) FROM mot_cle) AS m, (SELECT count(*) FROM objet_legendaire) AS o');
  refuse(() => creer('objet_legendaire', { nom: NOM }), 409, /existe déjà/);
  refuse(() => creer('objet_legendaire', {}), 400, /Nom/);
  const libre = nomLibre('Objet d’essai refusé');
  refuse(() => creer('objet_legendaire', { nom: libre, categorie: 'relique' }), 400, /Catégorie/);
  refuse(() => creer('objet_legendaire', { nom: libre, magies: ['magie-qui-n-existe-pas'] }), 400, /Magies/);
  refuse(() => creer('objet_legendaire', { nom: libre, famille_id: 'famille-qui-n-existe-pas' }), 400, /Famille/);
  assert.deepEqual(un('SELECT (SELECT count(*) FROM page) AS p, (SELECT count(*) FROM mot_cle) AS m, (SELECT count(*) FROM objet_legendaire) AS o'), avant);
});

test('droits : un MJ et un Joueur sont refusés, un Créateur crée', () => {
  const a = poserLAcces({ prefixe: 'droits' });
  const service = { base: () => db, etat: () => ({}), edition: true, connexion: a.connexion, acces: a.acces };
  const envoyer = (niveau, nom) => traiter({
    methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json', ...a.session(niveau) },
    corps: JSON.stringify({ page: 'objets-legendaires/', operations: [{ op: 'creer', entite: 'objet_legendaire', valeurs: { nom } }] }),
  }, service);
  const nom = nomLibre('Objet d’essai des droits');
  for (const niveau of ['joueur', 'mj']) assert.equal(envoyer(niveau, nom).statut, 403, niveau);
  assert.equal(un('SELECT count(*) AS n FROM page WHERE id = ?', `lore/${normalize(nom)}`).n, 0);
  const r = envoyer('createur', nom);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
});

test('catégorie et magies d’un objet existant se modifient ; les listes du formulaire les offrent', () => {
  assert.ok(listes(db).magiesDesEcus.some((m) => m.id === magies[0] && m.libelle));
  modifier('objet_legendaire', { page_id: PAGE }, { magies: [magies[0]], categorie: 'autre' });
  assert.deepEqual(lignesDe('objet_legendaire_magie', PAGE).map((l) => l.magie_id), [magies[0]]);
  assert.deepEqual(armesDeLaFiche(PAGE), [], 'un objet « autre » n’est pas une arme');
  modifier('objet_legendaire', { page_id: PAGE }, { magies: magies.join(','), categorie: 'arme' });
  assert.deepEqual(lignesDe('objet_legendaire_magie', PAGE).map((l) => l.magie_id), magies);
  modifier('objet_legendaire', { page_id: PAGE }, { magies: [] });
  assert.deepEqual(lignesDe('objet_legendaire_magie', PAGE), []);
  refuse(() => modifier('objet_legendaire', { page_id: PAGE }, { categorie: '' }), 400);
  assert.ok(TABLES.objet_legendaire.colonnes.categorie && ENTITES.objet_legendaire.champs.magies);
});

test('formes : ajout au rang suivant (titre requis), suppression au-delà du rang 1 ; le rang d’une forme supprimée n’est pas redonné', () => {
  refuse(() => creer('objet_legendaire_bloc', { page_id: PAGE }), 400, /Titre/);
  refuse(() => creer('objet_legendaire_bloc', { page_id: 'lore/objet-qui-n-existe-pas', titre: 'X' }), 404);
  assert.equal(creer('objet_legendaire_bloc', { page_id: PAGE, titre: 'Forme d’essai' }).crees[0].id, `${PAGE}#2`);
  modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 2 }, { famille_id: famille, degats: '+20' });
  assert.equal(armesDeLaFiche(PAGE).length, 2);
  refuse(() => supprimer('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }), 409);
  refuse(() => supprimer('objet_legendaire_bloc', { page_id: PAGE, rang: 9 }), 404);

  // une fiche a la forme : la forme retirée, la ligne reste (comportement d'une forme retirée) et son rang n'est pas redonné
  const inserer = (t, l) => db.prepare(`INSERT INTO ${t} (${Object.keys(l).join(', ')}) VALUES (${Object.keys(l).map(() => '?').join(', ')})`).run(...Object.values(l));
  inserer('utilisateur', compteDEssai('u-objet', 'Essai'));
  inserer('personnage', {
    id: 'p-objet', nature: 'pretire', nom: 'Témoin d’objet', visibilite: 'tous', mode_classe: 'mono', xp: 0, alignement_loyal: 0, alignement_chaotique: 0, alignement_bon: 0,
    alignement_mauvais: 0, bourse_pp: 0, bourse_ro: 0, bourse_rf: 0, ambidextrie: 0, cree_le: '2026-10-10T12:00:00Z', modifie_le: '2026-10-10T12:00:00Z',
  });
  inserer('personnage_arme', { personnage_id: 'p-objet', rang: 1, objet_legendaire_id: PAGE, objet_legendaire_rang: 2 });
  supprimer('objet_legendaire_bloc', { page_id: PAGE, rang: 2 });
  assert.equal(un('SELECT count(*) AS n FROM personnage_arme WHERE personnage_id = ?', 'p-objet').n, 1);
  assert.equal(armesDeLaFiche(PAGE).length, 1);
  assert.equal(creer('objet_legendaire_bloc', { page_id: PAGE, titre: 'Autre forme d’essai' }).crees[0].id, `${PAGE}#3`);
  // même citée par aucune fiche d'ici (une fiche de production peut la citer), la dernière forme supprimée ne rend pas son rang
  supprimer('objet_legendaire_bloc', { page_id: PAGE, rang: 3 });
  assert.equal(creer('objet_legendaire_bloc', { page_id: PAGE, titre: 'Troisième forme d’essai' }).crees[0].id, `${PAGE}#4`);
});

test('supprimer l’objet : la page, le mot-clé et les lignes partent ; la fiche qui l’avait le perd, avec une note datée', () => {
  const motCle = un('SELECT mot_cle_id AS id FROM page WHERE id = ?', PAGE).id;
  const r = supprimer('objet_legendaire', { page_id: PAGE });
  assert.ok(r.fiches?.length, JSON.stringify(r));
  for (const t of ['objet_legendaire', 'objet_legendaire_magie', 'objet_legendaire_bloc']) assert.deepEqual(lignesDe(t, PAGE), [], t);
  assert.equal(un('SELECT count(*) AS n FROM page WHERE id = ?', PAGE).n, 0);
  assert.equal(un('SELECT count(*) AS n FROM mot_cle WHERE id = ?', motCle).n, 0);
  assert.equal(un('SELECT count(*) AS n FROM personnage_arme WHERE personnage_id = ?', 'p-objet').n, 0);
  assert.match(un('SELECT notes FROM personnage WHERE id = ?', 'p-objet').notes ?? '', /\d{2}/);
  assert.deepEqual(toutes('PRAGMA foreign_key_check'), []);
  refuse(() => supprimer('objet_legendaire', { page_id: PAGE }), 404);
});

test('API v1 : créer une forme et la supprimer, créer un objet et le supprimer', () => {
  const service = { base: () => db, etat: () => ({}), edition: true, connexion: { session: () => ({ u: 'u-createur', n: 'createur' }) } };
  const appel = (methode, chemin, corps) => traiter({ methode, chemin, entetes: { 'content-type': 'application/json' }, corps: corps && JSON.stringify(corps) }, service);
  const nom = nomLibre('Objet d’essai par l’API');
  const cree = appel('POST', '/api/v1/objets-legendaires/', { nom, categorie: 'autre' });
  assert.ok(cree.statut === 200 || cree.statut === 201, JSON.stringify(cree.corps));
  const page = `lore/${normalize(nom)}`;
  const base = `/api/v1/objets-legendaires/${encodeURIComponent(page)}/`;
  const forme = appel('POST', `${base}blocs/`, { titre: 'Forme par l’API' });
  assert.ok(forme.statut === 200 || forme.statut === 201, JSON.stringify(forme.corps));
  const retiree = appel('DELETE', `${base}blocs/2/`);
  assert.ok(retiree.statut < 300, JSON.stringify(retiree.corps));
  const partie = appel('DELETE', base);
  assert.ok(partie.statut < 300, JSON.stringify(partie.corps));
  assert.equal(un('SELECT count(*) AS n FROM page WHERE id = ?', page).n, 0);
});

test('rejeu du journal (livraison) : les objets créés, modifiés et supprimés se retrouvent sur des règles neuves', () => {
  const neuve = vivante();
  try {
    neuve.exec('PRAGMA foreign_keys = OFF');
    neuve.exec('BEGIN');
    chargerJournal(neuve, journalExporte(db));
    const sortie = {};
    const bilan = rejouerLeJournal(neuve, sortie);
    neuve.exec('COMMIT');
    assert.deepEqual(sortie.illisibles, []);
    assert.equal(bilan.conflits, 0, JSON.stringify(bilan));
    for (const t of ['objet_legendaire', 'objet_legendaire_magie', 'objet_legendaire_bloc']) {
      assert.deepEqual(neuve.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all(), db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all(), t);
    }
    const pages = "SELECT id, titre, corps_md, mot_cle_id FROM page WHERE id IN (SELECT page_id FROM objet_legendaire) ORDER BY id";
    assert.deepEqual(neuve.prepare(pages).all(), db.prepare(pages).all());
  } finally {
    neuve.close();
  }
});

test('l’aide du champ « Effet » d’une arme ne donne que des écritures comptées', () => {
  for (const e of ECRITURES_COMPTEES) {
    assert.ok(estUneClauseComptee(e), e);
    assert.ok(TABLES.arme.colonnes.effet.aide.includes(e), e);
  }
  assert.equal(ENTITES.arme.champs.effet.aide, TABLES.arme.colonnes.effet.aide);
  assert.equal(analyserEffetDArme('Dégâts taille, +6 dégâts').bonus_degats, 6);
});

test('notes de version : un objet neuf s’annonce ; un changement de catégorie fait une seule ligne', () => {
  const autre = vivante();
  try {
    const nom = nomLibre('Objet d’essai des notes');
    const avantLaCreation = lireTables(autre);
    const page = enregistrer(autre, { page: 'objets-legendaires/', operations: [{ op: 'creer', entite: 'objet_legendaire', valeurs: { nom, magies: [magies[0]] } }] }).crees[0].id;
    const cree = lireTables(autre);
    const siennes = (lignes) => lignes.filter((l) => l.table_nom === 'objet_legendaire' && l.cle.page_id === page);
    assert.deepEqual(siennes(comparerBases(avantLaCreation, cree)).map((l) => l.nature), ['ajoute'], 'l’objet neuf figure dans les notes');
    enregistrer(autre, { page: 'objets-legendaires/', operations: [{ op: 'modifier', table: 'objet_legendaire', cle: { page_id: page }, valeurs: { categorie: 'autre' } }] });
    assert.deepEqual(siennes(comparerBases(cree, lireTables(autre))).map((l) => l.colonne), ['categorie']);
  } finally {
    autre.close();
  }
});
