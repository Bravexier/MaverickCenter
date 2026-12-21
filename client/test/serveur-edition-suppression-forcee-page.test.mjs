// Décisions R424 et R420 (lot 2 de la suppression forcée d'un mot-clé) : l'adresse du mot-clé mène à une page de la base ; la forcer supprime la page avec ce
// qui en dépend (serveur/edition-suppression-page.mjs), retire des fiches de personnage ce qui part (note datée, R42 : fiches-retraits-elements.mjs), réécrit
// les liens vers elle (R223 (3)) et se rejoue forcée. Les pages d'essai sont créées par le service (une race hybride et sa classe raciale, une classe, ses
// spécialités et ses dons, un onglet des Règles) : le mot-clé d'une page créée n'est pas verrouillé ; aucun nom de règle n'est figé.
//   node --test test/serveur-edition-suppression-forcee-page.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { traiter } from '../serveur/api.mjs';
import { ErreurEdition, enregistrer, rejouerLeJournal } from '../serveur/edition.mjs';
import { outilsDeLaSuppressionDePage, sansLesLiensVers } from '../serveur/edition-suppression-page.mjs';
import { detacherDesFiches, retirerDesFiches } from '../serveur/fiches-retraits.mjs';
import { fichesNonCouvertes, retirerLesElementsDesFiches } from '../serveur/fiches-retraits-elements.mjs';
import { ELEMENTS_RETIRES } from '../serveur/fiches-retraits-elements.mjs';
import { TABLES_FICHES } from '../src/lib/fiche-format.mjs';
import { ligneDeRetrait } from '../src/lib/fiche-format.mjs';
import { lireUnMotCle } from '../src/lib/mots-cles-db.mjs';
import { buildIndex } from '../src/lib/wikilinks-resolution.mjs';
import { adresseDeLaPageEnBase } from '../src/lib/adresses-db.mjs';
import { annonceDeLaSuppressionForcee } from '../src/lib/edition-modele.mjs';
import { confirmationDesRetraits, forcageOffert } from '../src/lib/mots-cles-edition.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { normalize } from '../src/lib/text.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { lotHorsRoute } from './aide-mot-cle-nu.mjs';

/** Un lot du service : { statut: 200, corps } ou le refus { statut, corps: { erreur, …details } }. */
function essayer(db, operations, page = 'regles/glossaire/') {
  try {
    return { statut: 200, corps: enregistrer(db, { page, operations }, { instant: '2026-12-21T08:00:00Z' }) };
  } catch (e) {
    if (e instanceof ErreurEdition) return { statut: e.statut, corps: { erreur: e.message, ...(e.details ?? {}) } };
    throw e;
  }
}

const racine = dossierTemporaire('edition-suppression-forcee-page');
let compteur = 0;
const nouvelleBase = () => ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(compteur += 1)}`) }).chemin);
const INSTANT = '2026-12-21T08:00:00Z';
const FICHE = { visibilite: 'tous', mode_classe: 'mono', xp: 0, alignement_loyal: 0, alignement_chaotique: 0, alignement_bon: 0, alignement_mauvais: 0, bourse_pp: 0,
  bourse_ro: 0, bourse_rf: 0, ambidextrie: 0, cree_le: '2026-10-10T12:00:00Z', modifie_le: '2026-10-10T12:00:00Z' };

/** Un service sur une base vivante neuve, et de quoi créer des éléments d'essai (noms absents de la base). */
function nouveau(db = nouvelleBase()) {
  const ligne = (sql, ...p) => {
    const l = db.prepare(sql).get(...p);
    return l ? { ...l } : undefined;
  };
  const lignes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
  const lot = (operations) => enregistrer(db, { page: 'essai/', operations }, { instant: INSTANT });
  // un nom que ni une page ni un mot-clé n'a : le suffixe est propre au processus et croît à chaque appel
  const libre = (base) => `${base} ${process.pid} ${(compteur += 1)}`;
  const inserer = (t, l) => db.prepare(`INSERT INTO ${t} (${Object.keys(l).join(', ')}) VALUES (${Object.keys(l).map(() => '?').join(', ')})`).run(...Object.values(l));
  /** Un mot-clé nu qui mène à la page `pageId`, supprimé en forçant. Rend { id, forcer } */
  const motCleVers = (pageId, nom = 'Essai lien') => {
    const r = lotHorsRoute(db, [{ op: 'creer', entite: 'mot_cle', valeurs: { libelle: libre(nom), url: adresseDeLaPageEnBase(db, pageId) } }], 'regles/glossaire/');
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const id = r.corps.crees[0].id;
    return { id, forcer: () => essayer(db, [{ op: 'supprimer', entite: 'mot_cle', cle: { id }, forcer: true }]) };
  };
  const fiche = (id, valeurs = {}, nature = 'pretire') => {
    inserer('personnage', { ...FICHE, id, nature, nom: `Fiche ${id}`, notes: 'Note du joueur.', ...valeurs });
    return id;
  };
  const modifications = () => ligne('SELECT count(*) AS n FROM modification').n;
  return { db, ligne, lignes, lot, libre, inserer, motCleVers, fiche, modifications };
}


const sansCleRompue = (db) => assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
/** Une race hybride avec sa classe raciale, créées par le service : { race, classe, nom }. */
function uneRaceEtSaClasse(s) {
  const nom = s.libre('Lycan');
  const race = s.lot([{ op: 'creer', entite: 'race', valeurs: { nom, nature: 'hybride', presentation: 'Essai R424.' } }]).crees[0].id;
  const classe = s.lot([{ op: 'creer', entite: 'classe', valeurs: { categorie_id: 'classe-hybride-animal', race_id: race } }]).crees[0].id;
  return { race, classe, nom };
}
/** Une classe avec une spécialité (et son don de spécialité) et deux dons au choix de la spécialité : { classe, nom, specialite, dons: [ids] }. */
function uneClasseEtSesDons(s) {
  const nom = s.libre('Classe');
  const classe = s.lot([{ op: 'creer', entite: 'classe', valeurs: { categorie_id: 'classe-physique-corps-a-corps', nom } }]).crees[0].id;
  const specialite = s.lot([{ op: 'creer', entite: 'specialite', valeurs: { classe_id: classe, nom: 'LAME D’ESSAI', don_nom: 'Lame d’essai', don_type: 'Passif' } }]).crees[0].id;
  const dons = s.lot([
    { op: 'creer', entite: 'capacite', valeurs: { classe_id: classe, specialite_id: specialite, niveau: '15', nom: 'Don témoin A', type: 'Passif' } },
    { op: 'creer', entite: 'capacite', valeurs: { classe_id: classe, specialite_id: specialite, avec: '@0', nom: 'Don témoin B', type: 'Passif' } },
  ]).crees.map((c) => c.id);
  return { classe, nom, specialite, dons };
}

test('R424 (M1, M3, M2) : forcer la suppression d’un mot-clé qui mène à une race supprime la race ET sa classe raciale, retire race et classe des fiches (note datée), réécrit les liens', () => {
  const s = nouveau();
  const { race, classe, nom } = uneRaceEtSaClasse(s);
  const peuple = s.ligne('SELECT id FROM peuple WHERE race_id = ?', race)?.id;
  assert.ok(peuple, 'la race créée a son peuple');
  const fiche = s.fiche('p-race', { race_id: race });
  s.inserer('personnage_classe', { personnage_id: fiche, rang: 1, classe_id: classe });
  // un lien [[…]] vers la race dans un texte du site, et un autre mot-clé qui y mène
  const bloc = s.ligne('SELECT panneau_id, rang, texte FROM panneau_regles_bloc ORDER BY panneau_id, rang LIMIT 1');
  s.db.prepare('UPDATE panneau_regles_bloc SET texte = ? WHERE panneau_id = ? AND rang = ?').run(`${bloc.texte} Voir [[${nom}]] et [[${nom}|les loups]].`, bloc.panneau_id, bloc.rang);
  const autre = s.motCleVers(race, 'Essai autre lien');
  const m = s.motCleVers(race);
  const avant = s.modifications();
  const r = m.forcer();
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.ok(s.modifications() > avant);
  // la race, sa classe raciale et leurs pages
  for (const [table, id] of [['race', race], ['classe', classe], ['page', race], ['page', classe]]) assert.equal(s.ligne(`SELECT 1 AS x FROM ${table} WHERE id = ?`, id), undefined, `${table} ${id}`);
  assert.equal(s.ligne('SELECT count(*) AS n FROM race_classe WHERE race_id = ? OR classe_id = ?', race, classe).n, 0);
  assert.equal(s.ligne('SELECT race_id FROM peuple WHERE id = ?', peuple).race_id, null, 'le peuple est un rapprochement informatif : il reste, sans race');
  // le mot-clé forcé part ; l'autre reste, sans adresse (R223 (3)) ; les liens deviennent leur texte
  assert.equal(lireUnMotCle(s.db, m.id), null);
  assert.equal(lireUnMotCle(s.db, autre.id).url ?? null, null);
  assert.equal(s.ligne('SELECT texte FROM panneau_regles_bloc WHERE panneau_id = ? AND rang = ?', bloc.panneau_id, bloc.rang).texte, `${bloc.texte} Voir ${nom} et les loups.`);
  // la fiche perd la race et la classe, et la dit (R42, M2) : une ligne datée par élément, à la fin de ses notes
  const f = s.ligne('SELECT notes, race_id FROM personnage WHERE id = ?', fiche);
  assert.equal(f.race_id, null);
  assert.equal(s.ligne('SELECT count(*) AS n FROM personnage_classe WHERE personnage_id = ?', fiche).n, 0);
  assert.ok(f.notes.startsWith('Note du joueur.\n'), 'les notes du joueur sont gardées');
  for (const d of [{ nature: 'race', id: race, nom }, { nature: 'classe', id: classe, nom, rang: 1 }]) assert.ok(f.notes.includes(ligneDeRetrait(d, INSTANT)), d.nature);
  sansCleRompue(s.db);
  s.db.close();
});

test('R424 (M3, M2) : une classe emporte ses spécialités, ses dons et leurs pages /capacites/… ; les fiches perdent la classe, la spécialité et les dons, chacun nommé dans une note', () => {
  const s = nouveau();
  const { classe, nom, specialite, dons } = uneClasseEtSesDons(s);
  const cartouche = s.ligne("SELECT id FROM capacite WHERE specialite_id = ? AND nature = 'specialite'", specialite).id;
  const tous = s.lignes('SELECT id, nom FROM capacite WHERE classe_id = ?', classe);
  assert.ok(tous.length >= 3 && tous.some((d) => d.id === cartouche));
  const noms = new Map(tous.map((d) => [d.id, d.nom]));
  const fiche = s.fiche('p-classe');
  s.inserer('personnage_classe', { personnage_id: fiche, rang: 1, classe_id: classe, specialite_id: specialite });
  s.inserer('personnage_capacite', { personnage_id: fiche, capacite_id: dons[0] });
  const m = s.motCleVers(classe);
  const r = m.forcer();
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(s.ligne('SELECT 1 AS x FROM classe WHERE id = ?', classe), undefined);
  assert.equal(s.ligne('SELECT 1 AS x FROM specialite WHERE id = ?', specialite), undefined);
  assert.equal(s.ligne('SELECT count(*) AS n FROM capacite WHERE classe_id = ?', classe).n, 0, 'tous ses dons');
  for (const id of [classe, ...noms.keys()]) assert.equal(s.ligne('SELECT 1 AS x FROM page WHERE id = ?', id), undefined, `la page ${id}`);
  const notes = s.ligne('SELECT notes FROM personnage WHERE id = ?', fiche).notes;
  const attendus = [
    { nature: 'classe', id: classe, nom, rang: 1 },
    { nature: 'specialite', id: specialite, nom: 'LAME D’ESSAI', classe: nom, dons: [] },
    { nature: 'capacite', id: dons[0], nom: noms.get(dons[0]), classe: nom, specialite: 'LAME D’ESSAI', niveau: 15 },
  ];
  for (const d of attendus) assert.ok(notes.includes(ligneDeRetrait(d, INSTANT).split(' (')[0]), `${d.nature} : ${notes}`);
  assert.equal(s.ligne('SELECT count(*) AS n FROM personnage_capacite WHERE personnage_id = ?', fiche).n, 0);
  sansCleRompue(s.db);
  s.db.close();
});

test('R424, refus conservés : un mot-clé verrouillé qui mène à la page, ou celui de la page, bloque le forçage avant toute écriture ; GET /api/edition/mots-cles/ le dit, et dit ce qu’un forçage permis emporterait', () => {
  const s = nouveau();
  const { race, classe, nom } = uneRaceEtSaClasse(s);
  const fiche = s.fiche('p-refus', { race_id: race });
  const m = s.motCleVers(race);
  const service = { base: () => s.db, etat: () => ({}), edition: true };
  const liste = () => traiter({ methode: 'GET', chemin: '/api/edition/mots-cles/', entetes: {} }, service).corps.motsCles.find((x) => x.id === m.id);
  const intact = () => {
    assert.ok(s.ligne('SELECT 1 AS x FROM race WHERE id = ?', race) && s.ligne('SELECT 1 AS x FROM classe WHERE id = ?', classe));
    assert.ok(lireUnMotCle(s.db, m.id));
    assert.equal(s.ligne('SELECT notes FROM personnage WHERE id = ?', fiche).notes, 'Note du joueur.');
  };
  // un autre mot-clé, verrouillé, mène à la race (R221)
  const verrouille = s.motCleVers(race, 'Essai verrouillé');
  s.db.prepare('UPDATE mot_cle SET verrou = 1 WHERE id = ?').run(verrouille.id);
  let avant = s.modifications();
  let r = m.forcer();
  assert.equal(r.statut, 409, JSON.stringify(r.corps));
  assert.match(r.corps.erreur, /verrouillé/);
  assert.deepEqual(r.corps.mots_cles_verrouilles?.map((x) => x.id), [verrouille.id]);
  assert.equal(s.modifications(), avant, 'rien d’écrit');
  intact();
  assert.match(liste().refus_du_forcage, /verrouillé/);
  assert.equal(liste().emporte, null, 'rien n’est annoncé quand le forçage est refusé');
  s.db.prepare('UPDATE mot_cle SET verrou = 0 WHERE id = ?').run(verrouille.id);
  // le mot-clé propre de la race est verrouillé (R221 : la page reste)
  const propre = s.ligne('SELECT mot_cle_id FROM page WHERE id = ?', race).mot_cle_id;
  s.db.prepare('UPDATE mot_cle SET verrou = 1 WHERE id = ?').run(propre);
  avant = s.modifications();
  r = m.forcer();
  assert.equal(r.statut, 409, JSON.stringify(r.corps));
  assert.match(r.corps.erreur, /verrouillé/);
  assert.equal(s.modifications(), avant, 'rien d’écrit');
  intact();
  s.db.prepare('UPDATE mot_cle SET verrou = 0 WHERE id = ?').run(propre);
  // la liste dit alors ce que le forçage emporte : la page, sa classe raciale, la fiche touchée (annonce avant l’envoi)
  const l = liste();
  assert.equal(l.refus_du_forcage, null);
  assert.deepEqual(l.emporte.pages.map((p) => p.id).sort(), [race, classe].sort());
  assert.equal(l.emporte.fiches.length, 1);
  const annonce = annonceDeLaSuppressionForcee(l.emporte);
  assert.ok(annonce.includes(nom) && annonce.includes(l.emporte.fiches[0].fiche) && annonce.includes(l.emporte.fiches[0].retraits[0]), annonce);
  assert.equal(annonceDeLaSuppressionForcee(null), '');
  // le Glossaire : le forçage est offert sans mention quand l'adresse mène à une page, et la confirmation nomme la page et les fiches
  assert.ok(forcageOffert({ ...l, mentions: [] }), 'offert sans mention : la page part avec lui');
  assert.ok(confirmationDesRetraits([l], { forcages: new Set([l.id]) }).includes(annonce), 'la confirmation avant l’envoi');
  intact();
  s.db.close();
});

test('R424 (M1) : une page dont le site a besoin (page d’ouverture d’un onglet des Règles, protégée) est supprimée quand même ; l’onglet s’adapte : une autre page l’ouvre, ou il part avec sa dernière page', () => {
  const s = nouveau();
  const onglet = s.ligne('SELECT id, ouverture_page_id FROM regles_onglet ORDER BY ordre LIMIT 1');
  // une page neuve qui ouvre cet onglet (la page d'ouverture d'origine reste dans son menu)
  const neuve = s.lot([{ op: 'creer', entite: 'page_des_regles', valeurs: { titre: s.libre('Page ouvrante'), onglet_id: onglet.id, resume: 'Essai.' } }]).crees[0].id;
  s.db.prepare('UPDATE regles_onglet SET ouverture_page_id = ? WHERE id = ?').run(neuve, onglet.id);
  const m = s.motCleVers(neuve);
  const r = m.forcer();
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(s.ligne('SELECT 1 AS x FROM page WHERE id = ?', neuve), undefined);
  assert.equal(s.ligne('SELECT 1 AS x FROM regles_onglet_entree WHERE page_id = ?', neuve), undefined);
  const apres = s.ligne('SELECT ouverture_page_id FROM regles_onglet WHERE id = ?', onglet.id).ouverture_page_id;
  assert.notEqual(apres, neuve);
  assert.ok(s.ligne('SELECT 1 AS x FROM regles_onglet_entree WHERE onglet_id = ? AND page_id = ?', onglet.id, apres), 'l’ouverture est une page du menu de l’onglet');
  // un onglet dont la page est la seule : il part avec elle
  const autre = s.lot([{ op: 'creer', entite: 'page_des_regles', valeurs: { titre: s.libre('Page seule'), onglet_id: onglet.id, resume: 'Essai.' } }]).crees[0].id;
  const ordre = Math.max(...s.lignes('SELECT ordre FROM regles_onglet').map((o) => o.ordre)) + 1;
  s.lot([
    { op: 'creer', entite: 'onglet_des_regles', valeurs: { id: 'essai-r423', titre: s.libre('Onglet d’essai'), ordre, ouverture_page_id: autre } },
    { op: 'modifier', table: 'regles_onglet_entree', cle: { id: `page:${autre}` }, valeurs: { onglet_id: 'essai-r423', rang: 1 } },
  ]);
  assert.equal(s.ligne('SELECT ouverture_page_id FROM regles_onglet WHERE id = ?', 'essai-r423').ouverture_page_id, autre);
  const r2 = s.motCleVers(autre).forcer();
  assert.equal(r2.statut, 200, JSON.stringify(r2.corps));
  assert.equal(s.ligne('SELECT 1 AS x FROM regles_onglet WHERE id = ?', 'essai-r423'), undefined, 'l’onglet sans plus aucune page disparaît');
  assert.equal(s.ligne('SELECT count(*) AS n FROM regles_onglet_entree WHERE onglet_id = ?', 'essai-r423').n, 0);
  sansCleRompue(s.db);
  s.db.close();
});

test('R424 (M4) : les pages catalogue (/ressources/armes/, /armures/, /bouclier/, /accessoires/) sont supprimées avec leurs lignes ; les fiches qui en utilisent un article le perdent (note datée)', () => {
  const catalogue = { 'ressources/armes': 'arme', 'ressources/armures': 'armure', 'ressources/bouclier': 'bouclier', 'ressources/accessoires': 'accessoire_effet' };
  for (const [page, table] of Object.entries(catalogue)) {
    const s = nouveau();
    assert.ok(s.ligne(`SELECT count(*) AS n FROM ${table}`).n > 0, `${table} : des lignes dans l’état d’import`);
    // les mots-clés de la base mènent à ces pages et sont verrouillés (les 275 de l'état d'import) : le cas ne naît que pour un mot-clé non verrouillé (R424)
    s.db.prepare('UPDATE mot_cle SET verrou = 0').run();
    s.db.prepare('UPDATE page SET mot_cle_id = NULL WHERE id = ?').run(page);
    // une fiche qui utilise un article du catalogue
    const fiche = s.fiche(`p-${table}`);
    const article = s.ligne(`SELECT id FROM ${table} ORDER BY id LIMIT 1`).id;
    if (table === 'arme') s.inserer('personnage_arme', { personnage_id: fiche, rang: 1, arme_id: article });
    if (table === 'armure') s.db.prepare('UPDATE personnage SET armure_id = ? WHERE id = ?').run(article, fiche);
    if (table === 'accessoire_effet') s.inserer('personnage_accessoire', { personnage_id: fiche, emplacement: 'chef', accessoire_effet_id: article, maudit: 0 });
    const m = s.motCleVers(page);
    const r = m.forcer();
    assert.equal(r.statut, 200, `${page} : ${JSON.stringify(r.corps).slice(0, 300)}`);
    assert.equal(s.ligne('SELECT 1 AS x FROM page WHERE id = ?', page), undefined, page);
    assert.equal(s.ligne(`SELECT count(*) AS n FROM ${table}`).n, 0, `${table} : toutes ses lignes`);
    if (table === 'arme') assert.equal(s.ligne('SELECT count(*) AS n FROM arme_elementaire').n, 0, 'les armes élémentaires, issues d’une arme de base');
    const f = s.ligne('SELECT notes, armure_id FROM personnage WHERE id = ?', fiche);
    if (table !== 'bouclier') assert.match(f.notes, /Retrait \(règles modifiées\)/, `${page} : la fiche le dit`);
    if (table === 'armure') assert.equal(f.armure_id, null);
    if (table === 'arme') assert.equal(s.ligne('SELECT count(*) AS n FROM personnage_arme WHERE personnage_id = ?', fiche).n, 0);
    sansCleRompue(s.db);
    s.db.close();
  }
});

test('R424, rejeu : la suppression forcée d’une page se rejoue forcée (la page et ce qui en dépend, sans conflit de lien rompu) ; le journal garde chaque ligne retirée', () => {
  const site = nouveau();
  const { race, classe } = uneRaceEtSaClasse(site);
  const m = site.motCleVers(race);
  assert.equal(m.forcer().statut, 200);
  const lignes = site.lignes("SELECT table_nom FROM modification WHERE operation = 'supprimer'").map((l) => l.table_nom);
  for (const t of ['race', 'classe', 'page', 'race_classe']) assert.ok(lignes.includes(t), `${t} est noté au journal`);
  // un site de dev vu comme une livraison : les règles d'avant (sans la race), puis le journal
  const livraison = nouveau();
  const lots = site.lignes('SELECT * FROM modification_lot');
  for (const l of lots) livraison.db.prepare('INSERT INTO modification_lot (id, fait_le, auteur_id, page_id, resume, nature) VALUES (?, ?, ?, ?, ?, ?)').run(l.id, l.fait_le, l.auteur_id, l.page_id, l.resume, l.nature);
  for (const x of site.lignes('SELECT * FROM modification')) {
    livraison.db.prepare('INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat, detail, apercu) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(x.lot_id, x.rang, x.table_nom, x.cle, x.operation, x.avant, x.apres, x.etat, x.detail, x.apercu);
  }
  livraison.db.exec('PRAGMA foreign_keys = OFF');
  livraison.db.exec('BEGIN');
  rejouerLeJournal(livraison.db, {});
  livraison.db.exec('COMMIT');
  livraison.db.exec('PRAGMA foreign_keys = ON');
  assert.deepEqual(livraison.lignes("SELECT table_nom, cle, detail FROM modification WHERE etat = 'conflit'"), []);
  for (const [table, id] of [['race', race], ['classe', classe], ['page', race], ['page', classe]]) assert.equal(livraison.ligne(`SELECT 1 AS x FROM ${table} WHERE id = ?`, id), undefined, `${table} ${id}`);
  sansCleRompue(livraison.db);
  site.db.close();
  livraison.db.close();
});

test('R424 (R223 (3)) : un lien vers une page supprimée devient son texte affiché (lien [[…]] avec ou sans texte, lien Markdown écrit vers son adresse) ; les autres liens restent', () => {
  const index = buildIndex([
    { id: 'lore/a', type: 'lore', slug: 'a', title: 'Ancienne page', aliases: [] },
    { id: 'lore/b', type: 'lore', slug: 'b', title: 'Page voisine', aliases: [] },
  ]);
  const adresses = new Map([['lore/a', ['lore/a']]]);
  const visees = new Set(['lore/a']);
  const texte = 'Voir [[Ancienne page]], [[Ancienne page|ce lieu]], [[Page voisine]] et [la page](/lore/a/) puis [ailleurs](/lore/b/).';
  assert.equal(sansLesLiensVers(texte, visees, index, adresses), 'Voir Ancienne page, ce lieu, [[Page voisine]] et la page puis [ailleurs](/lore/b/).');
  assert.equal(sansLesLiensVers(null, visees, index, adresses), null);
});

test('R424 (M2), reconstruction : une race, une ethnie, une magie, un accessoire, un matériau, une amélioration, une armure disparus des règles livrées sont retirés des fiches avec une note datée (noms lus dans l’ancienne base) ; rien ne bloque plus', () => {
  const dossier = join(racine, 'reconstruction');
  const regles = cheminBase({ sansExemples: false });
  const { chemin } = preparerBaseVivante({ regles, dossier });
  const vivante = ouvrirBaseVivante(chemin);
  const s = nouveau(vivante);
  const un = (sql) => s.ligne(sql).id;
  const race = un('SELECT id FROM race ORDER BY id LIMIT 1');
  const ethnie = un('SELECT id FROM ethnie WHERE race_id = (SELECT id FROM race ORDER BY id LIMIT 1) ORDER BY id LIMIT 1');
  const magie = un("SELECT id FROM magie WHERE id <> 'magies/potentiel-illimite' ORDER BY id LIMIT 1");
  const effet = un('SELECT id FROM accessoire_effet ORDER BY id LIMIT 1');
  const materiau = un('SELECT ressource_id AS id FROM materiau_arme ORDER BY ressource_id LIMIT 1');
  const armure = un('SELECT id FROM armure ORDER BY id LIMIT 1');
  const amelioration = un("SELECT id FROM amelioration_equipement WHERE cible = 'arme' ORDER BY id LIMIT 1");
  const arme = un('SELECT id FROM arme ORDER BY id LIMIT 1');
  const noms = { race: s.ligne('SELECT nom FROM race WHERE id = ?', race).nom, magie: s.ligne('SELECT nom FROM magie WHERE id = ?', magie).nom, armure: s.ligne('SELECT nom FROM armure WHERE id = ?', armure).nom };
  const fiche = s.fiche('p-recon', { race_id: race, ethnie_id: ethnie, magie_innee_id: magie, armure_id: armure });
  s.inserer('personnage_accessoire', { personnage_id: fiche, emplacement: 'chef', accessoire_effet_id: effet, maudit: 0 });
  s.inserer('personnage_arme', { personnage_id: fiche, rang: 1, arme_id: arme, materiau_id: materiau, amelioration_id: amelioration });
  vivante.close();
  // les règles livrées ensuite n'ont plus ces lignes (clés étrangères non contrôlées : seules celles de la section 13 comptent)
  const livraison = join(dossier, 'livraison.db');
  copyFileSync(regles, livraison);
  const base = new DatabaseSync(livraison, { enableForeignKeyConstraints: false });
  base.exec(`DELETE FROM ethnie WHERE id = '${ethnie}'; DELETE FROM race WHERE id = '${race}'; DELETE FROM magie WHERE id = '${magie}';
    DELETE FROM accessoire_effet WHERE id = '${effet}'; DELETE FROM materiau_arme WHERE ressource_id = '${materiau}'; DELETE FROM armure WHERE id = '${armure}';
    DELETE FROM amelioration_equipement WHERE id = '${amelioration}'`);
  base.close();
  const r = preparerBaseVivante({ regles: livraison, dossier, instant: new Date(INSTANT) });
  assert.equal(r.refaite, true);
  const apres = new DatabaseSync(chemin, { readOnly: true });
  const f = { ...apres.prepare('SELECT notes, race_id, ethnie_id, magie_innee_id, armure_id FROM personnage WHERE id = ?').get(fiche) };
  assert.deepEqual([f.race_id, f.ethnie_id, f.magie_innee_id, f.armure_id], [null, null, null, null]);
  assert.equal(apres.prepare('SELECT count(*) AS n FROM personnage_accessoire WHERE personnage_id = ?').get(fiche).n, 0);
  const arm = { ...apres.prepare('SELECT materiau_id, amelioration_id FROM personnage_arme WHERE personnage_id = ?').get(fiche) };
  assert.deepEqual([arm.materiau_id, arm.amelioration_id], [null, null], 'l’arme reste, sans matériau ni amélioration');
  apres.close();
  assert.ok(f.notes.startsWith('Note du joueur.\n'));
  for (const d of [{ nature: 'race', id: race, nom: noms.race }, { nature: 'magie', id: magie, nom: noms.magie, role: 'magie innée' }, { nature: 'armure', id: armure, nom: noms.armure, elementaire: false }]) {
    assert.ok(f.notes.includes(ligneDeRetrait(d, INSTANT).split(' n’existe plus')[0]), `${d.nature} : ${f.notes}`);
  }
  assert.equal(r.fiches[0].retraits.length, 7, 'race, ethnie, magie, armure, accessoire, matériau, amélioration : un retrait chacun');
});

test('ELEMENTS_RETIRES : chaque clé étrangère d’une table des fiches vers ce que la suppression d’une page emporte est traitée par le retrait des fiches, ou par R42, R52 et R60 (fiches-retraits.mjs) ; rien d’autre ne reste à découvert', () => {
  const s = nouveau();
  const parents = new Set(ELEMENTS_RETIRES.map((e) => e.parent));
  const dejaCouverts = new Set(['metier', 'specialite', 'magie_specialisation', 'capacite', 'sort', 'arme', 'classe_annexe_entree', 'ressource']);
  const attendues = new Set(ELEMENTS_RETIRES.flatMap((e) => e.refs.map((r) => `${r.table}.${r.colonne}>${e.parent}`)));
  const lues = new Set();
  for (const t of TABLES_FICHES) {
    for (const f of s.db.prepare(`PRAGMA foreign_key_list("${t}")`).all()) {
      // le choix de spécialisation magique est retiré avec la spécialisation de la magie (R236 : retirerDesFiches, `specialisations`), qui part avec la magie
      if (parents.has(f.table) && f.to !== null && `${t}.${f.from}` !== 'personnage_specialisation_magie.magie_id') lues.add(`${t}.${f.from}>${f.table}`);
    }
  }
  assert.deepEqual([...lues].sort(), [...attendues].sort(), 'les clés des fiches vers ces tables : exactement celles de ELEMENTS_RETIRES');
  // les autres clés des fiches vers les règles : ce qu'aucune suppression de page n'emporte en pratique, ou ce que R42 couvre déjà
  const restent = new Set();
  for (const t of TABLES_FICHES) {
    for (const f of s.db.prepare(`PRAGMA foreign_key_list("${t}")`).all()) {
      if (!parents.has(f.table) && !dejaCouverts.has(f.table) && !TABLES_FICHES.includes(f.table)) restent.add(f.table);
    }
  }
  // ce que fichesNonCouvertes refuse (409) : jamais une fiche qui cite une ligne disparue
  assert.deepEqual([...restent].sort(), ['arme_famille', 'armure_emplacement', 'bouclier_classe', 'caracteristique', 'competence', 'dieu', 'etat', 'posture'].sort());
  s.db.close();
});

test('R424 (5) : le mot-clé propre d’une page emportée, non verrouillé et cité ailleurs, ne bloque plus le forçage : ses mentions deviennent leur texte (verrouillé : refus gardé)', () => {
  const s = nouveau();
  const { race, classe } = uneRaceEtSaClasse(s);
  const propre = s.ligne('SELECT mot_cle_id FROM page WHERE id = ?', race).mot_cle_id;
  const { cle, libelle } = lireUnMotCle(s.db, propre);
  // un texte du site, hors de ce qui part, cite le mot-clé propre de la race (par balise, avec et sans texte écrit)
  const bloc = s.ligne('SELECT panneau_id, rang, texte FROM panneau_regles_bloc ORDER BY panneau_id, rang LIMIT 1');
  const ecrire = (texte) => s.db.prepare('UPDATE panneau_regles_bloc SET texte = ? WHERE panneau_id = ? AND rang = ?').run(texte, bloc.panneau_id, bloc.rang);
  const lire = () => s.ligne('SELECT texte FROM panneau_regles_bloc WHERE panneau_id = ? AND rang = ?', bloc.panneau_id, bloc.rang).texte;
  ecrire(`${bloc.texte} Voir {{${cle}}} et {{${cle}|ces loups}}.`);
  const m = s.motCleVers(race);
  // verrouillé : le refus est gardé, rien n'est écrit
  s.db.prepare('UPDATE mot_cle SET verrou = 1 WHERE id = ?').run(propre);
  let avant = s.modifications();
  let r = m.forcer();
  assert.equal(r.statut, 409, JSON.stringify(r.corps));
  assert.match(r.corps.erreur, /verrouillé/);
  assert.equal(s.modifications(), avant);
  assert.ok(s.ligne('SELECT 1 AS x FROM race WHERE id = ?', race) && lire().includes(`{{${cle}}}`));
  // non verrouillé : le forçage passe, la page part avec son mot-clé, les mentions deviennent leur texte affiché (R223 (6))
  s.db.prepare('UPDATE mot_cle SET verrou = 0 WHERE id = ?').run(propre);
  avant = s.modifications();
  r = m.forcer();
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.ok(s.modifications() > avant);
  for (const [table, id] of [['race', race], ['classe', classe], ['page', race]]) assert.equal(s.ligne(`SELECT 1 AS x FROM ${table} WHERE id = ?`, id), undefined, `${table} ${id}`);
  assert.equal(lireUnMotCle(s.db, propre), null, 'le mot-clé propre part avec sa page');
  assert.equal(lire(), `${bloc.texte} Voir ${libelle} et ces loups.`);
  assert.ok(!lire().includes('{{'), 'aucune balise orpheline');
  sansCleRompue(s.db);
  s.db.close();
});

test('R424, refus gardé : des fiches qui citent encore une ligne que ni les retraits ni R42 ne couvrent (fichesNonCouvertes) = 409 avant toute écriture', () => {
  const s = nouveau();
  // aucune page ne mène en pratique à une posture : le plan est posé à la main, devant les outils réels des retraits de fiches
  const posture = s.ligne('SELECT id FROM posture ORDER BY id LIMIT 1').id;
  const fiche = s.fiche('p-posture', { posture_id: posture });
  const outils = outilsDeLaSuppressionDePage({ ErreurEdition, retirerDesFiches, detacherDesFiches, retirerLesElementsDesFiches, fichesNonCouvertes });
  const plan = { pages: [], ops: [], menu: [], onglets: [], lignes: new Map([['posture', [{ id: posture }]]]) };
  assert.throws(() => outils.retirerDesFichesLePlan(s.db, plan, new Map()), (e) => {
    assert.ok(e instanceof ErreurEdition && e.statut === 409, String(e));
    assert.deepEqual(e.details.fiches.map((f) => [f.table, f.colonne, f.parent]), [['personnage', 'posture_id', 'posture']]);
    return true;
  });
  assert.equal(s.ligne('SELECT posture_id FROM personnage WHERE id = ?', fiche).posture_id, posture, 'la fiche n’est pas touchée');
  s.db.close();
});

test('R424 (refus gardé, magie à type de dégâts) : un mot-clé qui mène à une magie dont un type de dégâts est fixé par le CHECK n’emporte pas la page : 409, rien d’écrit', () => {
  const s = nouveau();
  const magie = s.ligne('SELECT m.id FROM magie m JOIN type_degats t ON t.magie_id = m.id JOIN page p ON p.id = m.id ORDER BY m.id LIMIT 1')?.id;
  assert.ok(magie, 'une magie à type de dégâts, avec sa page');
  // le mot-clé d'une magie du jeu est verrouillé (refus du verrou, autre test) : levé ici pour que seul le CHECK du type de dégâts refuse
  s.db.prepare('UPDATE mot_cle SET verrou = 0 WHERE id IN (SELECT mot_cle_id FROM page WHERE id = ?)').run(magie);
  const m = s.motCleVers(magie);
  const avant = s.modifications();
  const r = m.forcer();
  assert.equal(r.statut, 409, JSON.stringify(r.corps));
  assert.match(r.corps.erreur, /type de dégâts/);
  assert.equal(r.corps.table, 'type_degats');
  assert.equal(s.modifications(), avant, 'rien d’écrit');
  assert.ok(s.ligne('SELECT 1 AS x FROM magie WHERE id = ?', magie) && lireUnMotCle(s.db, m.id));
  sansCleRompue(s.db);
  s.db.close();
});

test('R424 : une page rattachée à une page_table est supprimée forcée ; la ligne page_table part, les données de la table liée restent', () => {
  const s = nouveau();
  const neuve = s.lot([{ op: 'creer', entite: 'page_des_regles', valeurs: { titre: s.libre('Page à table'), onglet_id: s.ligne('SELECT id FROM regles_onglet ORDER BY ordre LIMIT 1').id, resume: 'Essai.' } }]).crees[0].id;
  // une table que aucune page ne porte encore, qui a des lignes
  const table = s.lignes('SELECT name FROM sqlite_master WHERE type = \'table\' AND name IN (\'posture\', \'etat\', \'ethnie\') ORDER BY name')
    .map((t) => t.name).find((t) => !s.ligne('SELECT 1 AS x FROM page_table WHERE entite_table = ?', t) && s.ligne(`SELECT count(*) AS n FROM ${t}`).n > 0);
  assert.ok(table, 'une table à lignes, sans page rattachée');
  s.inserer('page_table', { entite_table: table, page_id: neuve });
  const lignes = s.ligne(`SELECT count(*) AS n FROM ${table}`).n;
  const r = s.motCleVers(neuve).forcer();
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(s.ligne('SELECT 1 AS x FROM page WHERE id = ?', neuve), undefined);
  assert.equal(s.ligne('SELECT 1 AS x FROM page_table WHERE page_id = ?', neuve), undefined, 'la ligne page_table est partie');
  assert.equal(s.ligne(`SELECT count(*) AS n FROM ${table}`).n, lignes, 'les données de la table liée restent');
  sansCleRompue(s.db);
  s.db.close();
});

test('R424 : supprimer une magie (sans type de dégâts) emporte ses lignes magie_resistance et ethnie_resistance ; aucune clé rompue', () => {
  const s = nouveau();
  const magie = s.ligne('SELECT m.id FROM magie m JOIN page p ON p.id = m.id WHERE NOT EXISTS (SELECT 1 FROM type_degats t WHERE t.magie_id = m.id) ORDER BY m.id LIMIT 1')?.id;
  assert.ok(magie, 'une magie sans type de dégâts, avec sa page');
  s.db.prepare('UPDATE mot_cle SET verrou = 0 WHERE id IN (SELECT mot_cle_id FROM page WHERE id = ?)').run(magie);
  // posées à la main : une résistance de la magie, une qui la vise, une ligne d'ethnie qui la vise
  const autre = s.ligne('SELECT id FROM magie WHERE id <> ? ORDER BY id LIMIT 1', magie).id;
  const ethnie = s.ligne('SELECT id FROM ethnie ORDER BY id LIMIT 1').id;
  s.db.prepare('DELETE FROM magie_resistance WHERE magie_id IN (?, ?) OR cible_magie_id IN (?, ?)').run(magie, autre, magie, autre);
  s.db.prepare('DELETE FROM ethnie_resistance WHERE ethnie_id = ?').run(ethnie);
  const base = { sens: 'resistance', cible_type: 'magie', rang: 1, cible_brut: 'essai', origine: 'magies', source_ref: 'essai R424' };
  s.inserer('magie_resistance', { ...base, magie_id: magie, cible_magie_id: autre });
  s.inserer('magie_resistance', { ...base, magie_id: autre, cible_magie_id: magie });
  s.inserer('ethnie_resistance', { ethnie_id: ethnie, rang: 1, cible_magie_id: magie, valeur: 1, origine: 'races', source_ref: 'essai R424' });
  const r = s.motCleVers(magie).forcer();
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(s.ligne('SELECT 1 AS x FROM magie WHERE id = ?', magie), undefined);
  assert.equal(s.ligne('SELECT count(*) AS n FROM magie_resistance WHERE magie_id = ? OR cible_magie_id = ?', magie, magie).n, 0);
  assert.equal(s.ligne('SELECT count(*) AS n FROM ethnie_resistance WHERE cible_magie_id = ?', magie).n, 0);
  assert.ok(s.ligne('SELECT 1 AS x FROM magie WHERE id = ?', autre), 'l’autre magie reste');
  sansCleRompue(s.db);
  s.db.close();
});
