// Base vivante du service (client/serveur/base-vivante.mjs, docs/serveur.md) : copie de la base des règles publiée par le site, où le service
// écrit les fiches (section 13 de data/schema.sql). Quand les règles changent, elle est refaite et ses lignes reprises ; un don, une spécialité, un
// sort ou un métier disparu est retiré des fiches avec une note datée (décision R42) ; une colonne que les règles ont retirée exprès (COLONNES_RETIREES :
// le statut des fiches, migration 0038) se perd ; une table que les règles ont retirée (TABLES_RETIREES : les gains de niveau par niveau, migration
// 0045) est convertie (CONVERSIONS), jamais perdue sans le dire ; si une autre ligne ne passe pas (race, classe, magie…, colonne, contrainte), rien ne
// change et l'erreur dit pourquoi. Tout se passe dans des dossiers temporaires, à partir de la base construite depuis data/rows.
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, test } from 'node:test';
import {
  ARCHIVES_GARDEES, DOSSIER_ARCHIVES, ErreurBaseVivante, FICHIER_BASE, FICHIER_ETAT, TABLES_EDITION, TABLES_FICHES, TABLES_VIVANTES, clesRompues, empreinteFichier, lireEtat,
  ouvrirBaseVivante, preparerBaseVivante, VERSION_DE_LA_RECONSTRUCTION,
} from '../serveur/base-vivante.mjs';
import { enregistrer } from '../serveur/edition.mjs';
import { lireFiche, listerFiches } from '../serveur/fiches.mjs';
import { nouveauxRetraitsDeFiches } from '../serveur/fiches-retraits.mjs';
import { retirerLesElementsDesFiches } from '../serveur/fiches-retraits-elements.mjs';
import { citationsDesPages } from '../src/lib/citations-db.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { COLONNES_RETIREES, TABLES_RETIREES, gainsDeLaProgression, ligneDeRetrait } from '../src/lib/fiche-format.mjs';
import { poserUneArmeElementaire } from './aide-armes-elementaires.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { liensDesPages } from './aide-liens-des-pages.mjs';
import { sqlDUnCompte } from './aide-compte-d-essai.mjs';
import { compteDEssai } from './aide-compte-d-essai.mjs';

const racine = dossierTemporaire('vivante');
// les règles dans leur état d'import (test/aide-base-d-import.mjs) : les lignes de retrait attendues citent les noms et les dés de l'import (R153,
// R167) ; le site de dev peut tout changer de la base courante (textes et valeurs : demande du propriétaire), ce qui ne dit rien de la base vivante
const REGLES = cheminDImport();
const INSTANT = '2026-10-10T12:00:00Z';

// chaque cas écrit ses copies de la base dans son propre dossier, supprimé dès qu'il a fini, réussi ou non (toutes gardées jusqu'à la fin du
// fichier, elles dépassaient 2,3 Go)
let dossierDuCas = racine;
beforeEach((t) => { dossierDuCas = dossierTemporaire('vivante-cas', { t }); });
let compteur = 0;
const nouveau = (prefixe) => join(dossierDuCas, `${prefixe}-${(compteur += 1)}`);
/** Copie des règles modifiée par `sql` (clés étrangères non contrôlées : seules celles de la section 13 comptent ici) : une « nouvelle livraison ». */
function regles(sql = '') {
  const f = `${nouveau('regles')}.db`;
  copyFileSync(REGLES, f);
  if (sql) {
    const db = new DatabaseSync(f, { enableForeignKeyConstraints: false });
    db.exec(sql);
    db.close();
  }
  return f;
}
const lecture = (f) => new DatabaseSync(f, { readOnly: true });
function valeur(f, sql, ...params) {
  const db = lecture(f);
  try {
    return db.prepare(sql).get(...params);
  } finally {
    db.close();
  }
}
const UN_METIER = valeur(REGLES, 'SELECT id FROM metier ORDER BY id LIMIT 1').id;
const UN_SORT_DE_FEU = valeur(REGLES, "SELECT id FROM sort WHERE magie_id = 'magies/magie-du-feu' ORDER BY id LIMIT 1").id;

/** Un utilisateur MJ, un prétiré complet (classe, caractéristique, sort, sac), la fiche d'un joueur inscrite dans un groupe, une illustration de la galerie. */
function remplir(chemin) {
  const db = new DatabaseSync(chemin);
  db.exec('PRAGMA foreign_keys = ON');
  const inserer = (t, l) => db.prepare(`INSERT INTO ${t} (${Object.keys(l).join(', ')}) VALUES (${Object.keys(l).map(() => '?').join(', ')})`).run(...Object.values(l));
  const fiche = { visibilite: 'tous', race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', magie_innee_id: 'magies/magie-du-feu',
    mode_classe: 'mono', xp: 250, alignement_loyal: 1, alignement_chaotique: 0, alignement_bon: 2, alignement_mauvais: 0, bourse_pp: 0, bourse_ro: 12, bourse_rf: 3,
    ambidextrie: 0, cree_le: INSTANT, modifie_le: INSTANT };
  inserer('utilisateur', compteDEssai('u1', 'Alice', INSTANT));
  inserer('utilisateur_role', { utilisateur_id: 'u1', role: 'mj' });
  inserer('personnage', { ...fiche, id: 'p1', nature: 'pretire', nom: 'Aldric', surnom: 'le Brave', metier_id: UN_METIER });
  inserer('personnage', { ...fiche, id: 'p2', nature: 'joueur', proprietaire_id: 'u1', visibilite: 'privee', nom: 'Brune' });
  inserer('personnage_classe', { personnage_id: 'p1', rang: 1, classe_id: 'classes/guerrier' });
  inserer('personnage_caracteristique', { personnage_id: 'p1', caracteristique_id: 'force', base: 4, croix: 1 });
  inserer('personnage_sort', { personnage_id: 'p1', sort_id: UN_SORT_DE_FEU, rang: 1, niveau_maitrise: 0 });
  inserer('personnage_objet', { personnage_id: 'p1', lieu: 'sac', rang: 1, nom: 'Corde', quantite: 2 });
  inserer('groupe', { id: 'g1', nom: 'La campagne', nature: 'campagne', cree_le: INSTANT });
  inserer('groupe_membre', { groupe_id: 'g1', utilisateur_id: 'u1', role: 'joueur', personnage_id: 'p2', rejoint_le: INSTANT });
  // la galerie (R445) : une illustration, son fichier et un lien ; la bascule garde les octets tels quels
  const illustration = 'illustration:0123456789abcdef';
  inserer('galerie_image', { id: illustration, source: 'illustration', empreinte: '0123456789abcdef', genre: 'artiste', modifiee_le: INSTANT, mise_en_ligne_par: 'u1', mise_en_ligne_le: INSTANT });
  inserer('galerie_lien', { image_id: illustration, rang: 1, url: 'https://exemple.test/x' });
  inserer('galerie_fichier', { image_id: illustration, type: 'image/webp', largeur: 2, hauteur: 2, vignette: Buffer.from('vignette'), contenu: Buffer.from('image') });
  db.close();
}
/** Toutes les lignes de la section 13, triées : ce qui doit survivre à un changement de règles. */
function lignesVivantes(chemin) {
  const db = lecture(chemin);
  try {
    return Object.fromEntries(TABLES_VIVANTES.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all().map((r) => JSON.stringify(r)).sort()]));
  } finally {
    db.close();
  }
}
const sansArchives = (dossier) => readdirSync(dossier).filter((f) => f !== DOSSIER_ARCHIVES).sort();

test('TABLES_VIVANTES : exactement les tables des sections 13 (fiches) puis 14 (journal des modifications) de data/schema.sql, chacune après les tables qu’elle cite', () => {
  const schema = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
  const debut13 = schema.indexOf('-- 13. PERSONNAGES');
  const debut14 = schema.indexOf('-- 14. ÉDITION');
  const debut15 = schema.indexOf('-- 15. NOTES DE VERSION');
  assert.ok(debut13 > 0 && debut14 > debut13 && debut15 > debut14, 'sections 13, 14 et 15 trouvées');
  const tables = (texte) => [...texte.matchAll(/^CREATE TABLE (\w+)/gm)].map((m) => m[1]);
  assert.deepEqual(tables(schema.slice(debut13, debut14)), [...TABLES_FICHES]);
  assert.deepEqual(tables(schema.slice(debut14, debut15)), [...TABLES_EDITION]);
  assert.deepEqual([...TABLES_VIVANTES], [...TABLES_FICHES, ...TABLES_EDITION]);
  const db = lecture(REGLES);
  for (const [i, t] of TABLES_VIVANTES.entries()) {
    for (const f of db.prepare(`PRAGMA foreign_key_list("${t}")`).all()) {
      // une table qui se cite elle-même (modification_lot.resolu_par, migration 0072) est copiée d'un seul INSERT, clés étrangères coupées puis contrôlées
      if (TABLES_VIVANTES.includes(f.table) && f.table !== t) assert.ok(TABLES_VIVANTES.indexOf(f.table) < i, `${t} cite ${f.table}, qui doit venir avant`);
    }
  }
  db.close();
});

test('première préparation : copie des règles, empreinte et schéma notés, section 13 vide ; rien à refaire ensuite', () => {
  const dossier = nouveau('db');
  const r = preparerBaseVivante({ regles: REGLES, dossier });
  assert.equal(r.refaite, true);
  assert.equal(r.archive, null);
  assert.equal(r.chemin, join(dossier, FICHIER_BASE));
  assert.equal(r.empreinte, empreinteFichier(REGLES));
  assert.equal(r.schema, valeur(REGLES, 'PRAGMA user_version').user_version);
  // l'empreinte logique des règles et la version de la logique de reconstruction y sont aussi (docs/serveur.md, « La base vivante »), la version du service « inconnue » sans elle
  assert.deepEqual(lireEtat(dossier), { regles: r.empreinte, logique: lireEtat(dossier).logique, reconstruction: VERSION_DE_LA_RECONSTRUCTION, schema: r.schema, refaite_le: lireEtat(dossier).refaite_le, version: 'inconnue' });
  assert.match(lireEtat(dossier).logique, /^[0-9a-f]{64}$/);
  assert.match(lireEtat(dossier).refaite_le, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.equal(valeur(r.chemin, 'SELECT count(*) AS n FROM race').n, valeur(REGLES, 'SELECT count(*) AS n FROM race').n);
  // la section 13 et le journal sont vides ; `migration_recue` (migration 0129) note les migrations que la base refaite porte (serveur-structure-sur-place-reconstruction)
  for (const t of TABLES_VIVANTES.filter((x) => x !== 'migration_recue')) assert.equal(valeur(r.chemin, `SELECT count(*) AS n FROM "${t}"`).n, 0, t);
  assert.ok(valeur(r.chemin, 'SELECT count(*) AS n FROM migration_recue').n > 0, 'les migrations reçues sont notées à la reconstruction');
  assert.deepEqual(sansArchives(dossier), [FICHIER_BASE, FICHIER_ETAT], 'aucun fichier provisoire laissé');

  const inode = statSync(r.chemin).ino;
  const encore = preparerBaseVivante({ regles: REGLES, dossier });
  assert.equal(encore.refaite, false);
  assert.equal(statSync(r.chemin).ino, inode, 'base en place gardée telle quelle');
});

test('nouvelles règles : la base est refaite, toutes les lignes de la section 13 reprises, l’ancienne base archivée', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  remplir(chemin);
  const avant = lignesVivantes(chemin);
  assert.equal(avant.personnage.length, 2);

  const livraison = regles("UPDATE race SET nom = 'Humain (nouvelles règles)' WHERE id = 'races/humain'");
  const r = preparerBaseVivante({ regles: livraison, dossier, instant: new Date('2026-10-11T08:30:00Z') });
  assert.equal(r.refaite, true);
  assert.equal(r.empreinte, empreinteFichier(livraison));
  assert.deepEqual(lignesVivantes(chemin), avant, 'fiches, utilisateurs, rôles, groupes et inscriptions repris à l’identique');
  assert.equal(valeur(chemin, "SELECT nom FROM race WHERE id = 'races/humain'").nom, 'Humain (nouvelles règles)', 'règles de la nouvelle livraison');
  assert.equal(r.archive, join(dossier, DOSSIER_ARCHIVES, 'vivante-2026-10-11T08-30-00-000Z-inconnue.db'), 'sans version connue : « inconnue »');
  assert.deepEqual(lignesVivantes(r.archive), avant, 'l’archive est la base d’avant');
  assert.equal(valeur(r.archive, "SELECT nom FROM race WHERE id = 'races/humain'").nom, 'Humain');
  assert.equal(lireEtat(dossier).regles, r.empreinte);
  assert.deepEqual(sansArchives(dossier), [FICHIER_BASE, FICHIER_ETAT]);
  const db = lecture(chemin);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [], 'aucune référence rompue');
  db.close();
});

test('une page qui a des [[liens]] supprimée sur le site, puis la base refaite sur des règles changées ailleurs : aucun conflit (ON DELETE CASCADE rejoués)', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  // un métier qui a un lien sortant (« Alchimiste » à l'import), un autre qu'un lien vise (« Mineur ») : lus dans les règles
  // (les liens se relisent dans le texte des pages : la table `lien` est retirée, 0139)
  const reglesLues = lecture(REGLES);
  const metiers = new Set(reglesLues.prepare('SELECT id FROM metier').all().map((m) => m.id));
  const liensDesRegles = liensDesPages(reglesLues).filter((l) => l.etat === 'resolu');
  reglesLues.close();
  const sortant = liensDesRegles.filter((l) => metiers.has(l.page_id)).map((l) => l.page_id).sort()[0];
  const vise = liensDesRegles.filter((l) => metiers.has(l.cible_page_id) && l.cible_page_id !== (sortant ?? '')).map((l) => l.cible_page_id).sort()[0];
  assert.ok(sortant && vise, 'des métiers liés dans les règles');
  const vivante = ouvrirBaseVivante(chemin);
  // depuis la migration 0098, un métier visé par un lien est l'adresse d'un mot-clé : le service refuse sa suppression tant que ce lien reste
  // (serveur/edition.mjs#refuserSiUnMotCleYMene) ; le même lot le vide d'abord. Un mot-clé à adresse est verrouillé depuis la migration 0110 (décisions
  // R218, R219) : le lot est écrit comme avant le verrou (`gel` faux), un lot ancien que le rejeu laisse passer (R219 (6))
  const parPage = citationsDesPages(vivante, [sortant, vise]);
  const motsCles = [sortant, vise].flatMap((id) => parPage.get(id).filter((c) => c.table === 'mot_cle' && c.comment === 'mot-cle').map((c) => c.cle.id));
  enregistrer(vivante, { page: 'metiers/', operations: [
    ...[...new Set(motsCles)].map((id) => ({ op: 'modifier', table: 'mot_cle', cle: { id }, valeurs: { url: '' } })),
    ...[sortant, vise].map((id) => ({ op: 'supprimer', entite: 'metier', cle: { id } })),
  ] }, { gel: false });
  assert.equal(liensDesPages(vivante).filter((l) => [sortant, vise].includes(l.page_id) || [sortant, vise].includes(l.cible_page_id)).length, 0, 'plus aucun lien de ces pages ni vers elles');
  vivante.close();
  const r = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (livraison)' WHERE id = 'races/humain'"), dossier });
  assert.equal(r.refaite, true);
  assert.equal(r.rejeu.conflits, 0, JSON.stringify(r.rejeu));
  assert.ok(r.rejeu.appliquees > 0);
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM metier WHERE id IN (?, ?)', sortant, vise).n, 0, 'les métiers restent supprimés');
  const db = lecture(chemin);
  assert.equal(liensDesPages(db).filter((l) => [sortant, vise].includes(l.page_id) || [sortant, vise].includes(l.cible_page_id)).length, 0, 'toujours aucun lien après la reprise');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  db.close();
});

/** Un prétiré écrit directement dans la base vivante (comme le service), qui a la classe `classe` (spécialité `specialite`) et les dons `capacites`. */
function pretire(db, id, { classe, specialite = null, capacites = [] }) {
  const inserer = (t, l) => db.prepare(`INSERT INTO ${t} (${Object.keys(l).join(', ')}) VALUES (${Object.keys(l).map(() => '?').join(', ')})`).run(...Object.values(l));
  inserer('personnage', { id, nature: 'pretire', nom: `Prétiré ${id}`, visibilite: 'tous', mode_classe: 'mono', xp: 0, alignement_loyal: 0,
    alignement_chaotique: 0, alignement_bon: 0, alignement_mauvais: 0, bourse_pp: 0, bourse_ro: 0, bourse_rf: 0, ambidextrie: 0, cree_le: INSTANT, modifie_le: INSTANT });
  inserer('personnage_classe', { personnage_id: id, rang: 1, classe_id: classe, specialite_id: specialite });
  for (const c of capacites) inserer('personnage_capacite', { personnage_id: id, capacite_id: c });
}

test('rejeu : un lot sans rapport AVANT la création d’un don qu’un prétiré choisit n’est pas mis en conflit par la fiche (clés des fiches contrôlées après le rejeu)', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  const vivante = ouvrirBaseVivante(chemin);
  // lot 1 : l'effet d'un don hors spécialité d'une autre classe que le Guerrier (lu dans l'état courant)
  const don = vivante.prepare("SELECT id, effet FROM capacite WHERE classe_id <> 'classes/guerrier' AND nature = 'classe' ORDER BY id LIMIT 1").get();
  const effet = `${don.effet ?? ''} (essai du rejeu)`.trim();
  enregistrer(vivante, { page: 'classes/x', operations: [{ op: 'modifier', table: 'capacite', cle: { id: don.id }, valeurs: { effet } }] });
  // lot 2 : deux dons au choix du Guerrier ; un prétiré prend le premier
  const r = enregistrer(vivante, { page: 'classes/guerrier', operations: [
    { op: 'creer', entite: 'capacite', valeurs: { classe_id: 'classes/guerrier', niveau: 5, nom: 'Essai rejeu un', type: 'Passif' } },
    { op: 'creer', entite: 'capacite', valeurs: { classe_id: 'classes/guerrier', avec: '@0', nom: 'Essai rejeu deux', type: 'Passif' } },
  ] });
  const [un] = r.crees.map((c) => c.id);
  pretire(vivante, 'p-rejeu', { classe: 'classes/guerrier', capacites: [un] });
  vivante.close();

  const res = preparerBaseVivante({ regles: regles(`UPDATE metier SET remarque = 'livraison sans rapport' WHERE id = '${UN_METIER}'`), dossier });
  assert.equal(res.refaite, true);
  assert.equal(res.rejeu.conflits, 0, JSON.stringify(res.rejeu));
  assert.equal(valeur(chemin, 'SELECT effet FROM capacite WHERE id = ?', don.id).effet, effet, 'la modification du lot 1 est gardée');
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM personnage_capacite WHERE personnage_id = ? AND capacite_id = ?', 'p-rejeu', un).n, 1, 'la fiche est reprise');
  // R42 : le retrait vient APRÈS le rejeu complet (le lot 2 crée le don que la fiche cite) : rien n'est retiré, aucune note
  assert.deepEqual(res.fiches, []);
  assert.deepEqual({ ...valeur(chemin, 'SELECT notes, modifie_le FROM personnage WHERE id = ?', 'p-rejeu') }, { notes: null, modifie_le: INSTANT });
  const db = lecture(chemin);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  db.close();
});

test('rejeu : une spécialité remplacée (supprimée, puis une autre créée) et un prétiré qui prend la nouvelle : la base est refaite', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  const vivante = ouvrirBaseVivante(chemin);
  // une spécialité du Guerrier qui a son don de spécialité (lue dans l'état courant : la dernière par rang)
  const ancienne = vivante.prepare(`SELECT s.id FROM specialite s WHERE s.classe_id = 'classes/guerrier'
    AND EXISTS (SELECT 1 FROM capacite k WHERE k.specialite_id = s.id AND k.nature = 'specialite') ORDER BY s.rang DESC LIMIT 1`).get();
  assert.ok(ancienne, 'le Guerrier a une spécialité avec son don de spécialité');
  enregistrer(vivante, { page: 'classes/guerrier', operations: [{ op: 'supprimer', entite: 'specialite', cle: { id: ancienne.id } }] });
  const r = enregistrer(vivante, { page: 'classes/guerrier', operations: [
    { op: 'creer', entite: 'specialite', valeurs: { classe_id: 'classes/guerrier', nom: 'Essai remplaçante', don_nom: 'Essai remplaçante', don_type: 'Passif' } },
    { op: 'creer', entite: 'capacite', valeurs: { classe_id: 'classes/guerrier', specialite_id: '@0', niveau: 15, nom: 'Essai remplaçante un', type: 'Passif' } },
    { op: 'creer', entite: 'capacite', valeurs: { classe_id: 'classes/guerrier', specialite_id: '@0', avec: '@1', nom: 'Essai remplaçante deux', type: 'Actif' } },
  ] });
  const [specialite, un] = r.crees.map((c) => c.id);
  pretire(vivante, 'p-remplace', { classe: 'classes/guerrier', specialite, capacites: [un] });
  vivante.close();

  const res = preparerBaseVivante({ regles: regles(`UPDATE metier SET remarque = 'livraison sans rapport' WHERE id = '${UN_METIER}'`), dossier });
  assert.equal(res.refaite, true);
  assert.equal(res.rejeu.conflits, 0, JSON.stringify(res.rejeu));
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM specialite WHERE id = ?', ancienne.id).n, 0, 'l’ancienne spécialité reste supprimée');
  assert.equal(valeur(chemin, 'SELECT specialite_id FROM personnage_classe WHERE personnage_id = ?', 'p-remplace').specialite_id, specialite);
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM personnage_capacite WHERE personnage_id = ? AND capacite_id = ?', 'p-remplace', un).n, 1);
  assert.deepEqual(res.fiches, [], 'R42 : rien de retiré (la spécialité et le don sont créés par un lot rejoué avant le retrait)');
  assert.deepEqual({ ...valeur(chemin, 'SELECT notes, modifie_le FROM personnage WHERE id = ?', 'p-remplace') }, { notes: null, modifie_le: INSTANT });
  const db = lecture(chemin);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  db.close();
});

/** Un prétiré (p1, de remplir) qui a la première spécialité du Guerrier et un don à choix de cette spécialité, lus dans la base ; et ses notes. */
function avecSpecialite(chemin, notes = null) {
  const db = new DatabaseSync(chemin);
  try {
    const spec = db.prepare("SELECT id, nom FROM specialite WHERE classe_id = 'classes/guerrier' ORDER BY rang LIMIT 1").get();
    const don = db.prepare("SELECT id, nom FROM capacite WHERE specialite_id = ? AND nature = 'choix' ORDER BY ligne, rang LIMIT 1").get(spec.id);
    assert.ok(spec && don, 'le Guerrier a une spécialité avec un don à choix');
    db.prepare("UPDATE personnage_classe SET specialite_id = ? WHERE personnage_id = 'p1'").run(spec.id);
    db.prepare("INSERT INTO personnage_capacite (personnage_id, capacite_id) VALUES ('p1', ?)").run(don.id);
    db.prepare("UPDATE personnage SET notes = ? WHERE id = 'p1'").run(notes);
    return { spec: { ...spec }, don: { ...don } };
  } finally {
    db.close();
  }
}
const versionDe = (chemin, id) => {
  const db = lecture(chemin);
  try {
    return lireFiche(db, id).version;
  } finally {
    db.close();
  }
};
const SUITE = ' n’existe plus dans les règles. Choisissez autre chose ou adaptez la fiche à la nouvelle règle.';

test('R42 — une fiche qui cite un métier, un sort, une spécialité ou un don disparu : la base est refaite, l’élément retiré, une note datée', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  remplir(chemin);
  const { spec, don } = avecSpecialite(chemin, 'Note du joueur.');
  const ecrire = new DatabaseSync(chemin);
  ecrire.prepare("UPDATE personnage SET metier_id = ? WHERE id = 'p2'").run(UN_METIER);
  // décision R169 : le livre seul du sort, sur une fiche qui ne l'a pas choisi (en attente), part avec lui (la clé n'a pas d'ON DELETE)
  ecrire.prepare("INSERT INTO personnage_livre_sort (personnage_id, sort_id, rang) VALUES ('p2', ?, 1)").run(UN_SORT_DE_FEU);
  ecrire.close();
  const avant = lignesVivantes(chemin);
  const versionAvant = versionDe(chemin, 'p1');
  // les noms des éléments retirés, lus dans les règles d'avant
  const metier = valeur(REGLES, 'SELECT nom FROM metier WHERE id = ?', UN_METIER).nom;
  const sort = valeur(REGLES, 'SELECT s.nom, s.niveau, m.nom AS magie FROM sort s JOIN magie m ON m.id = s.magie_id WHERE s.id = ?', UN_SORT_DE_FEU);
  const guerrier = valeur(REGLES, "SELECT nom FROM classe WHERE id = 'classes/guerrier'").nom;

  const livraison = regles(`DELETE FROM metier WHERE id = '${UN_METIER}'; DELETE FROM sort WHERE id = '${UN_SORT_DE_FEU}';
    DELETE FROM capacite WHERE specialite_id = '${spec.id}'; DELETE FROM specialite WHERE id = '${spec.id}'`);
  const r = preparerBaseVivante({ regles: livraison, dossier, instant: new Date('2026-10-11T08:30:00Z') });
  assert.equal(r.refaite, true);
  const retraits = {
    metier: `le métier « ${metier} »`,
    specialite: `la spécialité « ${spec.nom} » (classe ${guerrier}, avec le don choisi « ${don.nom} »)`,
    sort: `le sort « ${sort.nom} » (magie ${sort.magie}, NPM ${sort.niveau})`,
    livre: `le sort « ${sort.nom} » (magie ${sort.magie}, NPM ${sort.niveau}, livre de sort en attente, sort hors de la liste)`,
  };
  const ligneDe = (d) => `[11/10/2026] Retrait (règles modifiées) : ${d}${SUITE}`;
  assert.deepEqual(r.fiches, [
    { fiche: 'Aldric', retraits: [retraits.metier, retraits.specialite, retraits.sort] },
    { fiche: 'fiche de joueur n° 1', retraits: [retraits.metier, retraits.livre] },
  ]);
  // les fiches : l'élément retiré, la ligne de classe gardée, une ligne de note par élément à la suite du texte du joueur
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare("SELECT id, metier_id, notes, modifie_le FROM personnage ORDER BY id").all().map((l) => ({ ...l })), [
      { id: 'p1', metier_id: null, notes: ['Note du joueur.', ...[retraits.metier, retraits.specialite, retraits.sort].map(ligneDe)].join('\n'), modifie_le: '2026-10-11T08:30:00Z' },
      { id: 'p2', metier_id: null, notes: [retraits.metier, retraits.livre].map(ligneDe).join('\n'), modifie_le: '2026-10-11T08:30:00Z' },
    ]);
    assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_livre_sort').get().n, 0, 'R169 : le livre part avec le sort');
    assert.deepEqual(db.prepare("SELECT rang, classe_id, specialite_id FROM personnage_classe WHERE personnage_id = 'p1'").all().map((l) => ({ ...l })),
      [{ rang: 1, classe_id: 'classes/guerrier', specialite_id: null }]);
    assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_capacite').get().n, 0);
    assert.equal(db.prepare("SELECT count(*) AS n FROM personnage_sort WHERE personnage_id = 'p1'").get().n, 0);
    assert.equal(db.prepare("SELECT count(*) AS n FROM personnage_objet WHERE personnage_id = 'p1'").get().n, 1, 'le reste de la fiche est repris');
    // les fiches ne citent plus rien d'absent (les règles de la livraison d'essai, elles, ont été coupées sans leurs lignes de détail)
    for (const t of TABLES_FICHES) assert.deepEqual(db.prepare(`PRAGMA foreign_key_check("${t}")`).all(), [], t);
  } finally {
    db.close();
  }
  assert.notEqual(versionDe(chemin, 'p1'), versionAvant, 'la version de la fiche change (une fiche ouverte ailleurs reçoit 409)');
  // la liste, dans vivante.json (/api/etat) ; le nom d'une fiche de joueur ne sort pas
  assert.deepEqual(lireEtat(dossier).retraits, { le: '2026-10-11T08:30:00Z', fiches: r.fiches });
  assert.ok(!JSON.stringify(r).includes('Brune'));
  assert.ok(!readFileSync(join(dossier, FICHIER_ETAT), 'utf8').includes('Brune'));
  // l'archive garde la base d'avant les retraits
  assert.deepEqual(lignesVivantes(r.archive), avant);

  // une livraison sans rapport : rien de plus retiré, pas de double note, la dernière liste gardée
  const notes = valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes;
  const r2 = preparerBaseVivante({ regles: regles(`DELETE FROM metier WHERE id = '${UN_METIER}'; UPDATE race SET nom = 'Humain 2' WHERE id = 'races/humain'`), dossier,
    instant: new Date('2026-10-12T08:30:00Z') });
  assert.equal(r2.refaite, true);
  assert.deepEqual(r2.fiches, []);
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes, notes);
  assert.deepEqual(lireEtat(dossier).retraits, { le: '2026-10-11T08:30:00Z', fiches: r.fiches });
  assert.equal(lireEtat(dossier).refaite_le, '2026-10-12T08:30:00Z');
});

test('R424 (M2) — une fiche qui cite une classe disparue la perd avec une note datée, comme le métier disparu : la reconstruction ne bloque plus (la classe n’était pas « non tranchée » : levé)', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  remplir(chemin);
  const nomDeLaClasse = valeur(REGLES, "SELECT nom FROM classe WHERE id = 'classes/guerrier'").nom;
  const livraison = regles(`DELETE FROM metier WHERE id = '${UN_METIER}'; DELETE FROM classe WHERE id = 'classes/guerrier'`);
  const instant = '2026-10-11T08:30:00Z';
  const r = preparerBaseVivante({ regles: livraison, dossier, instant: new Date(instant) });
  assert.equal(r.refaite, true);
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM personnage_classe WHERE classe_id = 'classes/guerrier'").n, 0, 'la ligne de classe est retirée');
  assert.equal(valeur(chemin, "SELECT metier_id FROM personnage WHERE id = 'p1'").metier_id, null);
  const notes = valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes;
  assert.ok(notes.includes(ligneDeRetrait({ nature: 'classe', id: 'classes/guerrier', nom: nomDeLaClasse, rang: 1 }, instant)), notes);
  assert.ok(r.fiches.some((f) => f.retraits.some((x) => x.includes(`la classe « ${nomDeLaClasse} »`))), JSON.stringify(r.fiches));
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM personnage').n, 2, 'aucune fiche perdue');
});

test('R424 (M2) — un sort d’une magie disparue (prétiré au Potentiel Illimité) ou un don d’une classe disparue (fiche sans la classe) sont retirés avec une note datée : la reconstruction ne bloque plus', () => {
  // un don d'une autre classe que le Guerrier (lu dans la base) ; sa classe disparaîtra avec ses spécialités et ses dons
  const don = valeur(REGLES, "SELECT id, nom, classe_id FROM capacite WHERE classe_id <> 'classes/guerrier' AND nature = 'classe' ORDER BY id LIMIT 1");
  const sort = valeur(REGLES, 'SELECT nom FROM sort WHERE id = ?', UN_SORT_DE_FEU);
  const cas = [
    {
      // le Potentiel Illimité pioche ses sorts dans toutes les magies : la fiche est conforme ; la magie du Feu disparaît avec ses sorts
      fiche: (db) => {
        db.prepare("UPDATE personnage SET magie_innee_id = 'magies/potentiel-illimite' WHERE id = 'p-hors'").run();
        db.prepare("INSERT INTO personnage_sort (personnage_id, sort_id, rang, niveau_maitrise) VALUES ('p-hors', ?, 1, 0)").run(UN_SORT_DE_FEU);
      },
      livraison: "DELETE FROM sort WHERE magie_id = 'magies/magie-du-feu'; DELETE FROM magie WHERE id = 'magies/magie-du-feu'",
      retire: `le sort « ${sort.nom} »`,
      reste: "SELECT count(*) AS n FROM personnage_sort WHERE personnage_id = 'p-hors'",
    },
    {
      // une fiche inachevée qui a le don sans avoir sa classe
      fiche: (db) => db.prepare("INSERT INTO personnage_capacite (personnage_id, capacite_id) VALUES ('p-hors', ?)").run(don.id),
      livraison: `DELETE FROM capacite WHERE classe_id = '${don.classe_id}'; DELETE FROM specialite WHERE classe_id = '${don.classe_id}';
        DELETE FROM classe WHERE id = '${don.classe_id}'`,
      retire: `le don « ${don.nom} »`,
      reste: "SELECT count(*) AS n FROM personnage_capacite WHERE personnage_id = 'p-hors'",
    },
  ];
  for (const c of cas) {
    const dossier = nouveau('db');
    const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
    const db = new DatabaseSync(chemin);
    db.exec('PRAGMA foreign_keys = ON');
    db.prepare(`INSERT INTO personnage (id, nature, nom, visibilite, mode_classe, xp, alignement_loyal, alignement_chaotique, alignement_bon,
      alignement_mauvais, bourse_pp, bourse_ro, bourse_rf, ambidextrie, notes, cree_le, modifie_le) VALUES ('p-hors', 'pretire', 'Témoin R424', 'tous',
      'mono', 0, 0, 0, 0, 0, 0, 0, 0, 0, 'Note du joueur.', ?, ?)`).run(INSTANT, INSTANT);
    c.fiche(db);
    db.close();
    const r = preparerBaseVivante({ regles: regles(c.livraison), dossier, instant: new Date('2026-10-11T08:30:00Z') });
    assert.equal(r.refaite, true);
    assert.equal(valeur(chemin, c.reste).n, 0, c.retire);
    const notes = valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p-hors'").notes;
    assert.ok(notes.startsWith('Note du joueur.\n') && notes.includes(c.retire), notes);
  }
});

test('R42 — un métier, un sort, un don ou une spécialité renommé : la fiche n’est pas touchée (ni note, ni version) et se lit sous le nouveau nom', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  remplir(chemin);
  const { spec, don } = avecSpecialite(chemin);
  const avant = lignesVivantes(chemin);
  const versionAvant = versionDe(chemin, 'p1');
  const libre = (table, nom) => {
    let n = nom;
    for (let i = 2; valeur(REGLES, `SELECT 1 AS x FROM "${table}" WHERE nom = ?`, n); i += 1) n = `${nom} ${i}`;
    return n;
  };
  const noms = { metier: libre('metier', 'Métier renommé R42'), sort: libre('sort', 'Sort renommé R42'), capacite: libre('capacite', 'Don renommé R42'),
    specialite: libre('specialite', 'SPÉCIALITÉ RENOMMÉE R42') };
  const sql = [
    ['metier', UN_METIER], ['sort', UN_SORT_DE_FEU], ['capacite', don.id], ['specialite', spec.id],
  ].map(([t, id]) => `UPDATE ${t} SET nom = '${noms[t].replaceAll("'", "''")}' WHERE id = '${id.replaceAll("'", "''")}';`).join('\n');
  const r = preparerBaseVivante({ regles: regles(sql), dossier, instant: new Date('2026-10-11T08:30:00Z') });
  assert.equal(r.refaite, true);
  assert.deepEqual(r.fiches, []);
  assert.deepEqual(lignesVivantes(chemin), avant, 'notes et modifie_le compris');
  assert.equal(versionDe(chemin, 'p1'), versionAvant);
  const lu = lecture(chemin);
  try {
    const aldric = listerFiches(lu).find((f) => f.id === 'p1');
    assert.equal(aldric.metier, noms.metier);
    assert.equal(aldric.classes[0].specialite, noms.specialite);
  } finally {
    lu.close();
  }
  assert.equal('retraits' in lireEtat(dossier), false);
});

test('R42 — une livraison qui renomme la classe, la spécialité et la magie et supprime un don, une spécialité et un sort : la note cite les nouveaux noms', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  remplir(chemin);
  const { spec, don } = avecSpecialite(chemin); // p1 : la première spécialité du Guerrier et un de ses dons à choix
  const autre = valeur(REGLES, "SELECT id, nom FROM specialite WHERE classe_id = 'classes/guerrier' AND id <> ? ORDER BY rang LIMIT 1", spec.id);
  assert.ok(autre, 'le Guerrier a une seconde spécialité');
  const vivante = new DatabaseSync(chemin);
  pretire(vivante, 'p-renomme', { classe: 'classes/guerrier', specialite: autre.id });
  vivante.close();
  const niveau = valeur(REGLES, 'SELECT niveau FROM capacite WHERE id = ?', don.id).niveau;
  const sort = valeur(REGLES, 'SELECT nom, niveau FROM sort WHERE id = ?', UN_SORT_DE_FEU);
  const q = (t) => `'${t.replaceAll("'", "''")}'`;
  const noms = { classe: 'Guerrier renommé R42', specialite: 'SPÉCIALITÉ RENOMMÉE R42', magie: 'Feu renommé R42' };
  const livraison = regles(`UPDATE classe SET nom = ${q(noms.classe)} WHERE id = 'classes/guerrier';
    UPDATE specialite SET nom = ${q(noms.specialite)} WHERE id = ${q(spec.id)};
    UPDATE magie SET nom = ${q(noms.magie)} WHERE id = 'magies/magie-du-feu';
    DELETE FROM capacite WHERE id = ${q(don.id)};
    DELETE FROM capacite WHERE specialite_id = ${q(autre.id)}; DELETE FROM specialite WHERE id = ${q(autre.id)};
    DELETE FROM sort WHERE id = ${q(UN_SORT_DE_FEU)}`);
  const r = preparerBaseVivante({ regles: livraison, dossier, instant: new Date('2026-10-11T08:30:00Z') });
  assert.equal(r.refaite, true);
  // le nom de la classe, de la spécialité d'un don et de la magie d'un sort : celui des nouvelles règles ; le nom de l'élément retiré : celui d'avant
  assert.deepEqual(r.fiches, [
    { fiche: 'Aldric', retraits: [
      `le don « ${don.nom} » (classe ${noms.classe}, spécialité ${noms.specialite}, niveau ${niveau})`,
      `le sort « ${sort.nom} » (magie ${noms.magie}, NPM ${sort.niveau})`,
    ] },
    { fiche: 'Prétiré p-renomme', retraits: [`la spécialité « ${autre.nom} » (classe ${noms.classe})`] },
  ]);
  assert.equal(valeur(chemin, "SELECT specialite_id FROM personnage_classe WHERE personnage_id = 'p1'").specialite_id, spec.id, 'la spécialité renommée reste');
});

test('R42 — un don retiré d’un prétiré sur le site de dev, puis la base refaite par une livraison sans rapport : la note reste seule (pas de double note)', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  const vivante = ouvrirBaseVivante(chemin);
  const r = enregistrer(vivante, { page: 'classes/guerrier', operations: [
    { op: 'creer', entite: 'capacite', valeurs: { classe_id: 'classes/guerrier', niveau: 5, nom: 'Essai note unique un', type: 'Passif' } },
    { op: 'creer', entite: 'capacite', valeurs: { classe_id: 'classes/guerrier', avec: '@0', nom: 'Essai note unique deux', type: 'Passif' } },
  ] });
  const [un] = r.crees.map((c) => c.id);
  pretire(vivante, 'p-note', { classe: 'classes/guerrier', capacites: [un] });
  const s = enregistrer(vivante, { page: 'classes/guerrier', operations: [{ op: 'supprimer', entite: 'capacite', cle: { id: un } }] });
  assert.deepEqual(s.fiches.map((f) => f.fiche), ['Prétiré p-note']);
  const notes = vivante.prepare("SELECT notes FROM personnage WHERE id = 'p-note'").get().notes;
  assert.equal(notes.split('\n').length, 1);
  vivante.close();

  const res = preparerBaseVivante({ regles: regles(`UPDATE metier SET remarque = 'livraison sans rapport' WHERE id = '${UN_METIER}'`), dossier });
  assert.equal(res.refaite, true);
  assert.equal(res.rejeu.conflits, 0, JSON.stringify(res.rejeu));
  assert.deepEqual(res.fiches, []);
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p-note'").notes, notes);
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM personnage_capacite WHERE personnage_id = 'p-note'").n, 0);
});

test('schéma changé : une colonne remplie qui disparaît (hors COLONNES_RETIREES) est refusée ; une colonne ajoutée ou une colonne vide retirée passent', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  remplir(chemin);
  const avant = lignesVivantes(chemin);
  assert.ok(!(COLONNES_RETIREES.personnage ?? []).includes('surnom'), 'surnom n’est pas une colonne retirée exprès : sa disparition doit bloquer');

  assert.throws(() => preparerBaseVivante({ regles: regles('ALTER TABLE personnage DROP COLUMN surnom'), dossier }), (e) => {
    assert.deepEqual(e.problemes, ['personnage : surnom rempli(e)s mais absente(s) des nouvelles règles']);
    return true;
  });
  assert.deepEqual(lignesVivantes(chemin), avant);

  assert.throws(() => preparerBaseVivante({ regles: regles("ALTER TABLE groupe ADD COLUMN lieu TEXT NOT NULL DEFAULT 'x' CHECK (lieu <> 'x')"), dossier }), (e) => {
    assert.match(e.problemes[0], /^groupe : CHECK constraint failed/);
    return true;
  });

  const r = preparerBaseVivante({ regles: regles('ALTER TABLE personnage DROP COLUMN lieu_origine; ALTER TABLE personnage ADD COLUMN titre TEXT'), dossier });
  assert.equal(r.refaite, true);
  const db = lecture(chemin);
  assert.deepEqual(db.prepare('SELECT id, titre, surnom FROM personnage ORDER BY id').all().map((l) => ({ ...l })),
    [{ id: 'p1', titre: null, surnom: 'le Brave' }, { id: 'p2', titre: null, surnom: null }]);
  db.close();
});

test('migration 0038 : une base vivante d’avant, dont les fiches ont encore leur statut rempli, est reprise sans blocage, la colonne perdue ; une autre colonne remplie disparue bloque toujours', () => {
  assert.deepEqual(COLONNES_RETIREES.personnage, ['statut', 'entrainement', 'bouclier_materiau_id']);
  const aStatut = (f, t) => valeur(f, `SELECT count(*) AS n FROM pragma_table_info('${t}') WHERE name = 'statut'`).n === 1;
  assert.equal(aStatut(REGLES, 'personnage'), false, 'les règles d’aujourd’hui n’ont plus de statut');
  // les règles d'avant 0038 : la colonne et ses contraintes (data/schema.sql d'alors ; une valeur par défaut, qu'ALTER TABLE exige pour NOT NULL) ;
  // pour l'essai, une colonne du même nom dans une autre table, qui n'est pas retirée exprès
  const anciennes = regles(`ALTER TABLE personnage ADD COLUMN statut TEXT NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'valide', 'archive'))
      CHECK (statut = 'brouillon' OR (race_id IS NOT NULL AND magie_innee_id IS NOT NULL));
    ALTER TABLE groupe ADD COLUMN statut TEXT`);
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: anciennes, dossier });
  remplir(chemin);
  const ecrire = new DatabaseSync(chemin);
  // p1, prétiré « archivé » (que l'ancienne liste cachait), p2 « validé » ; le groupe a son statut d'essai
  ecrire.exec("UPDATE personnage SET statut = 'archive' WHERE id = 'p1'; UPDATE personnage SET statut = 'valide' WHERE id = 'p2'; UPDATE groupe SET statut = 'ouvert'");
  ecrire.close();
  const avant = lignesVivantes(chemin);

  // une colonne remplie qui disparaît bloque toujours, dans la même table (surnom) comme ailleurs (groupe.statut) ; personnage.statut n'est pas relevé
  assert.throws(() => preparerBaseVivante({ regles: regles('ALTER TABLE personnage DROP COLUMN surnom'), dossier }), (e) => {
    assert.ok(e instanceof ErreurBaseVivante, e.message);
    assert.deepEqual(e.problemes, [
      'personnage : surnom rempli(e)s mais absente(s) des nouvelles règles',
      'groupe : statut rempli(e)s mais absente(s) des nouvelles règles',
    ]);
    return true;
  });
  assert.deepEqual(lignesVivantes(chemin), avant, 'la base en place est gardée telle quelle');
  assert.ok(!existsSync(join(dossier, DOSSIER_ARCHIVES)), 'rien archivé');

  // le groupe n'a plus de statut d'essai : les règles d'aujourd'hui reprennent tout, le statut des fiches est perdu sans bloquer
  const vider = new DatabaseSync(chemin);
  vider.exec('UPDATE groupe SET statut = NULL');
  vider.close();
  const sansStatut = Object.fromEntries(Object.entries(lignesVivantes(chemin)).map(([t, lignes]) => [t, lignes.map((l) => {
    const { statut, ...reste } = JSON.parse(l);
    return JSON.stringify(reste);
  }).sort()]));
  const r = preparerBaseVivante({ regles: REGLES, dossier, instant: new Date('2026-10-14T08:30:00Z') });
  assert.equal(r.refaite, true);
  assert.deepEqual(r.fiches, [], 'rien de retiré des fiches (R42), aucune note');
  assert.equal(r.rejeu.conflits, 0, JSON.stringify(r.rejeu));
  assert.deepEqual(lignesVivantes(chemin), sansStatut, 'fiches, utilisateurs, groupes et inscriptions repris, sans le statut');
  assert.equal(aStatut(chemin, 'personnage'), false, 'la colonne est perdue');
  assert.equal(aStatut(chemin, 'groupe'), false);
  // l'archive garde la base d'avant, statuts compris
  assert.deepEqual(valeur(r.archive, "SELECT group_concat(id || '=' || statut, ' ') AS s FROM (SELECT id, statut FROM personnage ORDER BY id)").s, 'p1=archive p2=valide');
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    // le prétiré « archivé » se liste et se lit comme les autres, sans statut
    const liste = listerFiches(db);
    assert.deepEqual(liste.map((f) => f.id), ['p1']);
    assert.equal('statut' in liste[0], false);
    const aldric = lireFiche(db, 'p1');
    assert.equal(aldric.nom, 'Aldric');
    assert.equal('statut' in aldric, false);
  } finally {
    db.close();
  }
});

// Les règles d'avant la migration 0045 (data/schema.sql d'alors) : la table personnage_progression, sans les gains en deux totaux ni la durabilité des
// armes (la vue qui les lit d'abord : SQLite refuse de retirer une colonne qu'une vue cite ; l'entraînement en texte, que 0045 ajoutait, a été retiré
// depuis par la migration 0062).
const AVANT_0045 = `DROP VIEW v_personnage_controle;
  ALTER TABLE personnage DROP COLUMN gains_sante;
  ALTER TABLE personnage DROP COLUMN gains_chakra;
  ALTER TABLE personnage_arme DROP COLUMN durabilite;
  CREATE TABLE personnage_progression (
    personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
    niveau         INTEGER NOT NULL REFERENCES niveau_global(niveau) CHECK (niveau >= 2),
    points_sante   INTEGER NOT NULL CHECK (points_sante >= 0),
    points_chakra  INTEGER NOT NULL CHECK (points_chakra >= 0),
    de_choix       TEXT    CHECK (de_choix IN ('sante', 'chakra', 'les_deux')),
    de_resultat    INTEGER CHECK (de_resultat >= 1),
    PRIMARY KEY (personnage_id, niveau),
    CHECK ((de_choix IS NULL) = (de_resultat IS NULL))
  ) STRICT, WITHOUT ROWID;`;
const COLONNES_0045 = { personnage: ['gains_sante', 'gains_chakra'], personnage_arme: ['durabilite'] };
/** Les lignes de la section 13 sans les colonnes de la migration 0045 : ce qu'une base d'avant doit retrouver à l'identique. */
const sans0045 = (lignes) => Object.fromEntries(Object.entries(lignes).map(([t, l]) => [t, l.map((x) => {
  const ligne = JSON.parse(x);
  for (const c of COLONNES_0045[t] ?? []) delete ligne[c];
  return JSON.stringify(ligne);
}).sort()]));
const gainsDe = (f) => {
  const db = lecture(f);
  try {
    return Object.fromEntries(db.prepare('SELECT id, gains_sante, gains_chakra FROM personnage ORDER BY id').all().map((p) => [p.id, [p.gains_sante, p.gains_chakra]]));
  } finally {
    db.close();
  }
};
const aLaTable = (f, t) => valeur(f, "SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = ?", t).n === 1;

test('migration 0045 : une base vivante d’avant, avec ses gains niveau par niveau, est reprise ; chaque fiche reçoit leur somme (R73), rien d’autre ne change', () => {
  assert.equal(TABLES_RETIREES.personnage_progression, 'progression');
  assert.equal(aLaTable(REGLES, 'personnage_progression'), false, 'les règles d’aujourd’hui n’ont plus la table');
  const anciennes = regles(AVANT_0045);
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: anciennes, dossier });
  remplir(chemin);
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec('PRAGMA foreign_keys = ON');
  const gain = ecrire.prepare('INSERT INTO personnage_progression (personnage_id, niveau, points_sante, points_chakra, de_choix, de_resultat) VALUES (?, ?, ?, ?, ?, ?)');
  // p1 : niveaux 2, 3, 4 (10 santé, 5 chakra) et 5 (15 santé, dé « les deux » 3) ; p2 : niveau 2 (15 santé) et 5 (15 chakra, dé chakra 7)
  for (const n of [2, 3, 4]) gain.run('p1', n, 10, 5, null, null);
  gain.run('p1', 5, 15, 0, 'les_deux', 3);
  gain.run('p2', 2, 15, 0, null, null);
  gain.run('p2', 5, 0, 15, 'chakra', 7);
  const progression = ecrire.prepare('SELECT * FROM personnage_progression ORDER BY personnage_id, niveau').all().map((l) => ({ ...l }));
  ecrire.close();
  const avant = lignesVivantes(chemin);

  // des règles qui ont encore la table (service et règles qui ne vont pas ensemble) : rien ne se perd sans le dire, la base reste en place
  assert.throws(() => preparerBaseVivante({ regles: regles(`${AVANT_0045} UPDATE race SET nom = 'Humain (bis)' WHERE id = 'races/humain';`), dossier }), (e) => {
    assert.ok(e instanceof ErreurBaseVivante, e.message);
    assert.deepEqual(e.problemes, [
      'personnage_progression : table retirée par les nouvelles règles (TABLES_RETIREES), mais encore dans la base des règles : ses lignes ne seraient pas reprises',
    ]);
    return true;
  });
  assert.deepEqual(lignesVivantes(chemin), avant, 'la base en place est gardée telle quelle');

  const r = preparerBaseVivante({ regles: REGLES, dossier, instant: new Date('2026-10-15T08:30:00Z') });
  assert.equal(r.refaite, true);
  assert.deepEqual(r.fiches, [], 'rien de retiré des fiches (R42), aucune note');
  assert.equal(r.rejeu.conflits, 0, JSON.stringify(r.rejeu));
  // 10 × 3 + 15 + 3 = 48 et 5 × 3 + 3 = 18 (« 1d4 pour les deux » compte sur chacun) ; 15 et 15 + 7 = 22
  assert.deepEqual(gainsDe(chemin), { p1: [48, 18], p2: [15, 22] });
  // la même somme en JavaScript (une page restée ouverte, un fichier d'avant : sansPartiesRetirees)
  for (const id of ['p1', 'p2']) {
    const g = gainsDeLaProgression(progression.filter((l) => l.personnage_id === id));
    assert.deepEqual([g.gains_sante, g.gains_chakra], gainsDe(chemin)[id], id);
  }
  assert.equal(aLaTable(chemin, 'personnage_progression'), false, 'la table n’est plus dans la base vivante');
  assert.deepEqual(sans0045(lignesVivantes(chemin)), avant, 'le reste de la section 13 repris à l’identique');
  assert.equal(valeur(r.archive, 'SELECT count(*) AS n FROM personnage_progression').n, 6, 'l’archive garde les gains niveau par niveau');
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    const aldric = lireFiche(db, 'p1');
    assert.equal('progression' in aldric, false);
    assert.deepEqual([aldric.gains_sante, aldric.gains_chakra, aldric.entrainements], [48, 18, []]);
  } finally {
    db.close();
  }

  // une reconstruction suivante (d'autres règles) garde les totaux : il n'y a plus rien à convertir
  const suivante = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'"), dossier });
  assert.equal(suivante.refaite, true);
  assert.deepEqual(gainsDe(chemin), { p1: [48, 18], p2: [15, 22] });
});

test('migration 0045 : une base vivante d’avant sans gain de niveau saisi : ses fiches reçoivent 0 et 0', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(AVANT_0045), dossier });
  remplir(chemin);
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM personnage_progression').n, 0);
  const avant = lignesVivantes(chemin);
  const r = preparerBaseVivante({ regles: REGLES, dossier });
  assert.equal(r.refaite, true);
  assert.deepEqual(gainsDe(chemin), { p1: [0, 0], p2: [0, 0] });
  assert.deepEqual(sans0045(lignesVivantes(chemin)), avant);
});

// Les règles d'avant la migration 0055 (data/schema.sql d'alors) : une armure par emplacement (personnage_armure). Les colonnes de l'armure de
// personnage et la table de la solidité des parties restent (vides : le service d'aujourd'hui les exige) ; la copie reprend ces colonnes à NULL et la
// conversion les remplit, comme depuis une base d'avant.
const AVANT_0055 = `CREATE TABLE personnage_armure (
    personnage_id                TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
    emplacement_id               TEXT    NOT NULL REFERENCES armure_emplacement(id),
    armure_id                    TEXT    NOT NULL REFERENCES armure(id),
    amelioration_id              TEXT    REFERENCES amelioration_equipement(id),
    armure_elementaire_id        TEXT    REFERENCES armure_elementaire(id),
    amelioration_elementaire_id  TEXT    REFERENCES amelioration_equipement(id),
    PRIMARY KEY (personnage_id, emplacement_id)
  ) STRICT, WITHOUT ROWID;`;

test('migration 0055 : une base vivante d’avant, une armure par emplacement, est reprise ; la fiche garde la première, une pièce devenue l’armure complète et chaque autre pièce sont notées, datées (R95)', () => {
  assert.equal(TABLES_RETIREES.personnage_armure, 'armures');
  assert.equal(aLaTable(REGLES, 'personnage_armure'), false, 'les règles d’aujourd’hui n’ont plus la table');
  const lire = new DatabaseSync(REGLES, { readOnly: true });
  const [a, b] = lire.prepare("SELECT id, nom FROM armure WHERE sorte = 'combinaison' ORDER BY ordre LIMIT 2").all().map((x) => ({ ...x }));
  const amelioration = lire.prepare("SELECT id FROM amelioration_equipement WHERE cible = 'armure' AND niveau = 2").get().id;
  const casque = lire.prepare("SELECT nom FROM armure_emplacement WHERE id = 'casque'").get().nom;
  const torse = lire.prepare("SELECT nom FROM armure_emplacement WHERE id = 'torse'").get().nom;
  lire.close();
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(AVANT_0055), dossier });
  remplir(chemin);
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec('PRAGMA foreign_keys = ON');
  const piece = ecrire.prepare('INSERT INTO personnage_armure (personnage_id, emplacement_id, armure_id, amelioration_id) VALUES (?, ?, ?, ?)');
  // p1 : l'armure complète A améliorée +2, un casque B (autre armure) et un torse A +2 (la même : rien à noter) ; p2 : un torse B seul
  piece.run('p1', 'armure-complete', a.id, amelioration);
  piece.run('p1', 'casque', b.id, null);
  piece.run('p1', 'torse', a.id, amelioration);
  piece.run('p2', 'torse', b.id, null);
  // p2 avec une classe qui porte cette armure (une fiche sans classe ne porte qu'un vêtement : R165 (6), l'armure partirait, trop lourde)
  ecrire.prepare("INSERT INTO personnage_classe (personnage_id, rang, classe_id) VALUES ('p2', 1, 'classes/guerrier')").run();
  ecrire.close();

  const r = preparerBaseVivante({ regles: REGLES, dossier, instant: new Date('2026-10-16T18:00:00Z') });
  assert.equal(r.refaite, true);
  assert.equal(aLaTable(chemin, 'personnage_armure'), false, 'la table n’est plus dans la base vivante');
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    const p1 = lireFiche(db, 'p1');
    // p2 est la fiche d'un joueur : lireFiche ne lit que les prétirés
    const p2 = { ...db.prepare("SELECT * FROM personnage WHERE id = 'p2'").get() };
    assert.deepEqual([p1.armure_id, p1.armure_amelioration_id, p1.armure_elementaire_id, p1.armure_amelioration_elementaire_id], [a.id, amelioration, null, null]);
    assert.deepEqual([p2.armure_id, p2.armure_amelioration_id], [b.id, null], 'sans armure complète : la première pièce');
    assert.equal('armures' in p1, false);
    assert.deepEqual(p1.armure_parties, [], 'toutes les parties à leur maximum');
    assert.equal(p1.notes, `[16/10/2026] Retrait (règles modifiées) : la pièce d’armure « ${b.nom} » (${casque}) n’est plus portée : une fiche n’a plus qu’une armure complète (son amélioration et son élément pour l’armure entière). Adaptez la fiche.`);
    assert.equal(p1.modifie_le, '2026-10-16T18:00:00Z', 'une fiche notée est marquée modifiée');
    assert.equal(p2.notes, `[16/10/2026] Retrait (règles modifiées) : la pièce d’armure « ${b.nom} » (${torse}) est devenue l’armure complète de la fiche : une fiche n’a plus qu’une armure complète (son amélioration et son élément pour l’armure entière). Adaptez la fiche.`,
      'une pièce seule devient l’armure complète : la fiche le dit');
    assert.equal(p2.modifie_le, '2026-10-16T18:00:00Z');
  } finally {
    db.close();
  }
  assert.equal(valeur(r.archive, 'SELECT count(*) AS n FROM personnage_armure').n, 4, 'l’archive garde les pièces');
  // les fiches converties sont listées comme celles de la décision R42 (vivante.json, /api/etat) ; le nom d'une fiche de joueur ne sort pas
  assert.deepEqual(r.fiches.map((f) => f.retraits), [[`la pièce d’armure « ${b.nom} » (${casque})`], [`la pièce d’armure « ${b.nom} » (${torse})`]]);
  assert.match(r.fiches[1].fiche, /^fiche de joueur n° \d+$/);
  assert.deepEqual(lireEtat(dossier).retraits, { le: '2026-10-16T18:00:00Z', fiches: r.fiches });
  // une reconstruction suivante ne convertit plus rien : l'armure et la note restent telles quelles
  const suivante = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'"), dossier });
  assert.equal(suivante.refaite, true);
  assert.equal(valeur(chemin, "SELECT armure_id FROM personnage WHERE id = 'p1'").armure_id, a.id);
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM personnage WHERE notes LIKE '%pièce d’armure%'").n, 2, 'p1 et p2, une fois chacune');
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p2'").notes.split('\n').length, 1, 'rien ajouté à la reconstruction suivante');
});

// Les règles d'avant la migration 0060 (data/schema.sql d'alors) : les matériaux du bouclier (personnage_bouclier_materiau, trois rangs) et les accessoires
// à huit emplacements, avec un nom et un effet hors table. Les colonnes du bouclier de personnage restent (vides : le service d'aujourd'hui les exige).
const AVANT_0060 = `DROP TABLE personnage_bouclier_materiau;
  CREATE TABLE personnage_bouclier_materiau (
    personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
    rang           INTEGER NOT NULL CHECK (rang BETWEEN 1 AND 3),
    materiau_id    TEXT    NOT NULL REFERENCES materiau_bouclier(ressource_id),
    quantite       INTEGER NOT NULL CHECK (quantite >= 1),
    PRIMARY KEY (personnage_id, rang),
    UNIQUE (personnage_id, materiau_id)
  ) STRICT, WITHOUT ROWID;
  DROP TABLE personnage_accessoire;
  CREATE TABLE personnage_accessoire (
    personnage_id       TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
    emplacement         TEXT    NOT NULL CHECK (emplacement IN ('chef', 'collier', 'bracelet-1', 'bracelet-2', 'bague-1', 'bague-2', 'ceinture', 'autre')),
    nom                 TEXT,
    accessoire_effet_id TEXT    REFERENCES accessoire_effet(id),
    valeur              INTEGER,
    texte               TEXT,
    maudit              INTEGER NOT NULL CHECK (maudit IN (0, 1)),
    competence_id       TEXT    REFERENCES competence(id),
    arme_famille_id     TEXT    REFERENCES arme_famille(id),
    PRIMARY KEY (personnage_id, emplacement),
    CHECK (accessoire_effet_id IS NOT NULL OR texte IS NOT NULL)
  ) STRICT, WITHOUT ROWID;`;

test('migration 0060 : une base vivante d’avant est reprise ; le bouclier garde tous ses matériaux (R481), les accessoires de la Ceinture, d’« Autre » ou hors table sont écartés, un nom perdu ; chaque perte notée, datée (R97)', () => {
  assert.deepEqual(COLONNES_RETIREES.personnage_accessoire, ['nom', 'texte']);
  assert.equal(TABLES_RETIREES.personnage_bouclier_materiau, undefined, 'la table est de nouveau celle des règles');
  const lire = new DatabaseSync(REGLES, { readOnly: true });
  const [m1, m2] = lire.prepare('SELECT ressource_id FROM materiau_bouclier ORDER BY ordre LIMIT 2').all().map((x) => x.ressource_id);
  const [e1, e2] = lire.prepare("SELECT id, libelle FROM accessoire_effet WHERE propriete_id = 'attributs' AND libelle IS NOT NULL ORDER BY ordre LIMIT 2").all().map((x) => ({ ...x }));
  lire.close();
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(AVANT_0060), dossier });
  remplir(chemin);
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec('PRAGMA foreign_keys = ON');
  ecrire.exec("UPDATE personnage SET bouclier_classe_id = 'targe' WHERE id = 'p1'");
  const materiau = ecrire.prepare('INSERT INTO personnage_bouclier_materiau (personnage_id, rang, materiau_id, quantite) VALUES (?, ?, ?, ?)');
  materiau.run('p1', 2, m2, 1);
  materiau.run('p1', 1, m1, 1);
  const accessoire = ecrire.prepare('INSERT INTO personnage_accessoire (personnage_id, emplacement, nom, accessoire_effet_id, texte, maudit) VALUES (?, ?, ?, ?, ?, 0)');
  accessoire.run('p1', 'chef', null, e1.id, null);
  accessoire.run('p1', 'collier', 'Collier du vent', e2.id, null);
  accessoire.run('p1', 'ceinture', null, e1.id, null);
  accessoire.run('p1', 'bague-1', null, null, 'Brille la nuit');
  ecrire.close();

  const r = preparerBaseVivante({ regles: REGLES, dossier, instant: new Date('2026-10-17T18:00:00Z') });
  assert.equal(r.refaite, true);
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    const p1 = lireFiche(db, 'p1');
    assert.deepEqual([p1.bouclier_classe_id, 'bouclier_materiau_id' in p1, p1.bouclier_amelioration_id, p1.bouclier_solidite], ['targe', false, null, null]);
    assert.deepEqual(p1.bouclier_materiaux, [{ rang: 1, materiau_id: m1, quantite: 1 }, { rang: 2, materiau_id: m2, quantite: 1 }]);
    assert.deepEqual(p1.accessoires.map((a) => [a.emplacement, a.accessoire_effet_id, 'nom' in a, 'texte' in a]), [['chef', e1.id, false, false], ['collier', e2.id, false, false]]);
    // dans l'ordre des retraits (ordreDesRetraits : par nature, puis par nom ou emplacement)
    assert.deepEqual(p1.notes.split('\n'), [
      `[17/10/2026] Retrait (règles modifiées) : l’accessoire de l’emplacement Bague 1 (effet hors table « Brille la nuit ») n’est plus porté : la fiche n’a plus d’emplacement Ceinture ni Autre, et un accessoire a toujours un effet de la table des accessoires. Adaptez la fiche.`,
      `[17/10/2026] Retrait (règles modifiées) : l’accessoire de l’emplacement Ceinture (effet « ${e1.libelle} ») n’est plus porté : la fiche n’a plus d’emplacement Ceinture ni Autre, et un accessoire a toujours un effet de la table des accessoires. Adaptez la fiche.`,
      `[17/10/2026] Retrait (règles modifiées) : l’accessoire « Collier du vent » (Collier, effet « ${e2.libelle} ») reste porté avec son effet : la fiche ne garde plus le nom d’un accessoire ni son effet hors table.`
    ]);
    assert.equal(p1.modifie_le, '2026-10-17T18:00:00Z', 'une fiche notée est marquée modifiée');
  } finally {
    db.close();
  }
  assert.equal(valeur(r.archive, 'SELECT count(*) AS n FROM personnage_accessoire').n, 4, 'et les accessoires d’avant');
  // une reconstruction suivante ne convertit plus rien
  const suivante = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'"), dossier });
  assert.equal(suivante.refaite, true);
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes.split('\n').length, 3, 'rien ajouté à la reconstruction suivante');
});

test('migration 0197 (R481) : une base vivante d’avant a le matériau unique en colonne ; il devient une ligne avec autant d’unités que la classe de la forme, 1 sans forme, sans rien noter ; un matériau supprimé retire sa ligne', () => {
  assert.ok(COLONNES_RETIREES.personnage.includes('bouclier_materiau_id'));
  const [m1, m2] = [0, 1].map((i) => valeur(REGLES, 'SELECT ressource_id AS id FROM materiau_bouclier ORDER BY ordre LIMIT 1 OFFSET ?', i).id);
  const { id: forme, classe } = valeur(REGLES, 'SELECT id, classe FROM bouclier_classe ORDER BY classe DESC LIMIT 1');
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(), dossier });
  remplir(chemin);
  // la base vivante ramenée à sa forme d'avant 0197 : le matériau unique en colonne, sans la table (les règles d'aujourd'hui l'exigent)
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec(`DROP VIEW v_personnage_controle; DROP TABLE personnage_bouclier_materiau;
    ALTER TABLE personnage ADD COLUMN bouclier_materiau_id TEXT REFERENCES materiau_bouclier(ressource_id);
    CREATE VIEW v_personnage_controle AS SELECT id AS personnage_id, NULL AS regle, NULL AS detail FROM personnage WHERE 0;`);
  ecrire.prepare("UPDATE personnage SET bouclier_classe_id = ?, bouclier_materiau_id = ? WHERE id = 'p1'").run(forme, m1);
  ecrire.prepare("UPDATE personnage SET bouclier_materiau_id = ? WHERE id = 'p2'").run(m2);
  ecrire.close();
  const r = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'"), dossier });
  assert.equal(r.refaite, true);
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    // (p2 est la fiche privée d'un joueur : lue dans la table, sans session)
    const p1 = lireFiche(db, 'p1');
    assert.deepEqual(p1.bouclier_materiaux, [{ rang: 1, materiau_id: m1, quantite: classe }]);
    assert.deepEqual(db.prepare("SELECT rang, materiau_id, quantite FROM personnage_bouclier_materiau WHERE personnage_id = 'p2'").all().map((l) => ({ ...l })), [{ rang: 1, materiau_id: m2, quantite: 1 }]);
    assert.ok(!('bouclier_materiau_id' in p1));
    assert.equal(p1.notes, null, 'rien de perdu, rien de noté');
  } finally {
    db.close();
  }
  // le matériau disparaît des règles : sa ligne part, la forme reste
  const suppression = new DatabaseSync(chemin);
  try {
    const acc = retirerLesElementsDesFiches(suppression, new Map([['materiau_bouclier', [m1]]]), nouveauxRetraitsDeFiches());
    assert.equal(suppression.prepare("SELECT count(*) AS n FROM personnage_bouclier_materiau WHERE personnage_id = 'p1'").get().n, 0);
    assert.equal(suppression.prepare("SELECT bouclier_classe_id AS f FROM personnage WHERE id = 'p1'").get().f, forme);
    assert.equal(suppression.prepare("SELECT count(*) AS n FROM personnage_bouclier_materiau WHERE personnage_id = 'p2'").get().n, 1);
    assert.equal(acc.size, 1, 'une fiche notée');
  } finally {
    suppression.close();
  }
});

// Une base vivante d'avant la migration 0062 (écrite par le service d'alors) : l'entraînement en texte (personnage.entrainement, R71) et l'acquis saisi
// des compétences (personnage_competence.acquis), sans les tables de l'entraînement ni des choix d'acquis, ni les règles de la vue qui les lisent. Le
// service d'aujourd'hui refuse des règles sans ces tables : la base vivante est faite avec les règles d'aujourd'hui, puis ramenée à sa forme d'avant.
function enBaseDAvant0062(chemin) {
  const db = new DatabaseSync(chemin);
  try {
    const vue = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'").get().sql;
    const vueDAvant = vue.replace(/\n  UNION ALL\n  -- Entraînement \(décision R104\)[\s\S]*?'entrainement\.bonus_max_pct'\)/, '');
    assert.notEqual(vueDAvant, vue);
    db.exec(`DROP VIEW v_personnage_controle; ${vueDAvant};
      DROP TABLE personnage_entrainement; DROP TABLE personnage_acquis_choix;
      ALTER TABLE personnage ADD COLUMN entrainement TEXT;
      ALTER TABLE personnage_competence ADD COLUMN acquis INTEGER NOT NULL DEFAULT 0 CHECK (acquis >= 0);`);
  } finally {
    db.close();
  }
}

test('migration 0062 : une base vivante d’avant est reprise ; l’entraînement en texte devient des lignes de texte, l’acquis saisi n’est plus repris et chaque fiche le note, daté (R104)', () => {
  assert.deepEqual(COLONNES_RETIREES.personnage_competence, ['acquis']);
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(), dossier });
  remplir(chemin);
  enBaseDAvant0062(chemin);
  assert.equal(aLaTable(chemin, 'personnage_entrainement'), false);
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec('PRAGMA foreign_keys = ON');
  ecrire.exec(`UPDATE personnage SET entrainement = 'Arc +5 % (entraîneur de Valbrume)\n\n  Livre lu : Boule de feu  ' WHERE id = 'p1';
    UPDATE personnage SET entrainement = '  ' WHERE id = 'p2';
    INSERT INTO personnage_competence (personnage_id, competence_id, naturel, acquis) VALUES ('p1', 'arc', 10, 7), ('p1', 'calme', 0, 0), ('p2', 'magie', 5, 3);`);
  ecrire.close();

  // les règles changent (une livraison) : la base est refaite
  const r = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (0062)' WHERE id = 'races/humain'"), dossier, instant: new Date('2026-10-18T09:00:00Z') });
  assert.equal(r.refaite, true);
  const aLaColonne = (f, t, c) => valeur(f, `SELECT count(*) AS n FROM pragma_table_info('${t}') WHERE name = '${c}'`).n === 1;
  assert.equal(aLaColonne(chemin, 'personnage', 'entrainement') || aLaColonne(chemin, 'personnage_competence', 'acquis'), false, 'les colonnes ne sont plus dans la base vivante');
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    // (p2, fiche de joueur, que lireFiche ne rend pas : ses lignes lues directement)
    const p1 = lireFiche(db, 'p1');
    const p2 = { ...db.prepare("SELECT notes, modifie_le FROM personnage WHERE id = 'p2'").get(),
      entrainements: db.prepare("SELECT * FROM personnage_entrainement WHERE personnage_id = 'p2'").all() };
    assert.deepEqual(p1.entrainements, [
      { rang: 1, competence_id: null, valeur: null, texte: 'Arc +5 % (entraîneur de Valbrume)' }, { rang: 2, competence_id: null, valeur: null, texte: 'Livre lu : Boule de feu' },
    ]);
    assert.deepEqual(p2.entrainements, [], 'un texte vide : rien');
    assert.deepEqual(p1.competences, [{ competence_id: 'arc', naturel: 10 }, { competence_id: 'calme', naturel: 0 }]);
    assert.equal(p1.notes, '[18/10/2026] Retrait (règles modifiées) : l’acquis saisi en Arc (7) n’est plus saisi : l’Acquis se calcule (entraînement, dons, métier, accessoires). Notez l’entraînement dans ses lignes.');
    assert.equal(p2.notes, '[18/10/2026] Retrait (règles modifiées) : l’acquis saisi en Magie (3) n’est plus saisi : l’Acquis se calcule (entraînement, dons, métier, accessoires). Notez l’entraînement dans ses lignes.');
    assert.deepEqual([p1.modifie_le, p2.modifie_le], ['2026-10-18T09:00:00Z', '2026-10-18T09:00:00Z'], 'une fiche notée est marquée modifiée');
  } finally {
    db.close();
  }
  assert.equal(valeur(r.archive, "SELECT group_concat(competence_id || '=' || acquis, ' ') AS s FROM (SELECT * FROM personnage_competence ORDER BY personnage_id, competence_id)").s,
    'arc=7 calme=0 magie=3', 'l’archive garde l’acquis saisi');
  // une reconstruction suivante ne convertit plus rien
  const suivante = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'"), dossier });
  assert.equal(suivante.refaite, true);
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes.split('\n').length, 1, 'rien ajouté à la reconstruction suivante');
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM personnage_entrainement WHERE personnage_id = 'p1'").n, 2);
});

/**
 * La base vivante comme avant la migration 0082 : le livre de sort sur la ligne du sort (personnage_sort.nm_livre, décision R26), pas de
 * personnage_livre_sort (chaque livre devient nm_livre = 1 de son sort ; un livre sur un sort non choisi n'existait pas) ; la vue lit nm_livre.
 */
function enBaseDAvant0082(chemin) {
  const db = new DatabaseSync(chemin);
  try {
    const vue = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'").get().sql;
    const vueDAvant = vue.replaceAll('ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END', 'ps.niveau_maitrise - ps.nm_livre')
      .replace(/\s*LEFT JOIN personnage_livre_sort l ON l\.personnage_id = ps\.personnage_id AND l\.sort_id = ps\.sort_id/g, '');
    assert.ok(!vueDAvant.includes('JOIN personnage_livre_sort') && vueDAvant.includes('ps.nm_livre'));
    db.exec(`DROP VIEW v_personnage_controle;
      ALTER TABLE personnage_sort ADD COLUMN nm_livre INTEGER NOT NULL DEFAULT 0 CHECK (nm_livre IN (0, 1) AND nm_livre <= niveau_maitrise);
      UPDATE personnage_sort SET nm_livre = 1
        WHERE EXISTS (SELECT 1 FROM personnage_livre_sort l WHERE l.personnage_id = personnage_sort.personnage_id AND l.sort_id = personnage_sort.sort_id);
      DROP TABLE personnage_livre_sort;
      ${vueDAvant};`);
  } finally {
    db.close();
  }
}

/** La base vivante comme avant la migration 0066 : les NM du MJ sort par sort (personnage_sort.nm_cadeau, décision R26), pas de personnage.nm_mj. */
function enBaseDAvant0066(chemin) {
  enBaseDAvant0082(chemin);
  const db = new DatabaseSync(chemin);
  try {
    const vue = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'").get().sql;
    const vueDAvant = vue.replaceAll(" || CASE WHEN p.nm_mj > 0 THEN ' + ' || p.nm_mj || ' du MJ' ELSE '' END", '').replaceAll(' + p.nm_mj', '')
      .replaceAll('ps.niveau_maitrise - ps.nm_livre', 'ps.niveau_maitrise - ps.nm_livre - ps.nm_cadeau');
    assert.ok(!vueDAvant.includes('p.nm_mj'));
    db.exec(`DROP VIEW v_personnage_controle;
      CREATE TABLE personnage_sort_avant (
        personnage_id    TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
        sort_id          TEXT    NOT NULL REFERENCES sort(id),
        rang             INTEGER NOT NULL CHECK (rang >= 1),
        niveau_maitrise  INTEGER NOT NULL CHECK (niveau_maitrise >= 0),
        nm_livre         INTEGER NOT NULL DEFAULT 0 CHECK (nm_livre IN (0, 1)),
        nm_cadeau        INTEGER NOT NULL DEFAULT 0 CHECK (nm_cadeau >= 0 AND nm_livre + nm_cadeau <= niveau_maitrise),
        PRIMARY KEY (personnage_id, sort_id),
        UNIQUE (personnage_id, rang)
      ) STRICT, WITHOUT ROWID;
      INSERT INTO personnage_sort_avant (personnage_id, sort_id, rang, niveau_maitrise, nm_livre) SELECT personnage_id, sort_id, rang, niveau_maitrise, nm_livre FROM personnage_sort;
      DROP TABLE personnage_sort;
      ALTER TABLE personnage_sort_avant RENAME TO personnage_sort;
      CREATE INDEX personnage_sort_sort ON personnage_sort (sort_id);
      ALTER TABLE personnage DROP COLUMN nm_mj;
      ${vueDAvant};`);
  } finally {
    db.close();
  }
}

test('migration 0082 (R169) : une base vivante d’avant est reprise ; chaque sort à nm_livre = 1 donne un livre, rangé dans l’ordre de la liste, le NM des sorts inchangé ; un sort disparu emporte son livre', () => {
  assert.ok(COLONNES_RETIREES.personnage_sort.includes('nm_livre'));
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(), dossier });
  remplir(chemin);
  enBaseDAvant0082(chemin);
  const autres = valeur(REGLES, "SELECT group_concat(id, '|') AS ids FROM (SELECT id FROM sort WHERE magie_id = 'magies/magie-du-feu' AND id <> ? ORDER BY id LIMIT 3)", UN_SORT_DE_FEU).ids.split('|');
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec('PRAGMA foreign_keys = ON');
  // p1 : livres aux rangs 1 et 3 de la liste (le rang 2 sans livre) ; p2 : un livre sur le sort que la livraison supprime (2 NM dont 1 de livre)
  ecrire.prepare("UPDATE personnage_sort SET niveau_maitrise = 2, nm_livre = 1 WHERE personnage_id = 'p1'").run();
  ecrire.prepare("INSERT INTO personnage_sort (personnage_id, sort_id, rang, niveau_maitrise, nm_livre) VALUES ('p1', ?, 2, 1, 0), ('p1', ?, 3, 1, 1), ('p2', ?, 1, 2, 1)")
    .run(autres[0], autres[1], autres[2]);
  ecrire.close();
  const sort = valeur(REGLES, 'SELECT s.nom, s.niveau, m.nom AS magie FROM sort s JOIN magie m ON m.id = s.magie_id WHERE s.id = ?', autres[2]);

  const r = preparerBaseVivante({ regles: regles(`DELETE FROM sort WHERE id = '${autres[2]}'`), dossier, instant: new Date('2026-10-29T09:00:00Z') });
  assert.equal(r.refaite, true);
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM pragma_table_info('personnage_sort') WHERE name = 'nm_livre'").n, 0, 'la colonne n’est plus dans la base vivante');
  const ligne = `[29/10/2026] Retrait (règles modifiées) : le sort « ${sort.nom} » (magie ${sort.magie}, NPM ${sort.niveau}, 2 NM sur cette fiche dont 1 de livre)${SUITE}`;
  assert.deepEqual(r.fiches, [{ fiche: 'fiche de joueur n° 1', retraits: [ligne.slice(ligne.indexOf('le sort'), -SUITE.length)] }]);
  const db = lecture(chemin);
  try {
    // (les règles de la livraison d'essai, elles, ont été coupées sans leurs lignes de détail)
    for (const t of TABLES_FICHES) assert.deepEqual(db.prepare(`PRAGMA foreign_key_check("${t}")`).all(), [], t);
    const p1 = lireFiche(db, 'p1');
    assert.deepEqual(p1.sorts.map((x) => [x.sort_id, x.rang, x.niveau_maitrise]), [[UN_SORT_DE_FEU, 1, 2], [autres[0], 2, 1], [autres[1], 3, 1]], 'le NM de chaque sort ne change pas');
    assert.ok(p1.sorts.every((x) => !('nm_livre' in x)));
    assert.deepEqual(p1.livres_sorts, [{ sort_id: UN_SORT_DE_FEU, rang: 1 }, { sort_id: autres[1], rang: 2 }], 'dans l’ordre de la liste, comme la migration 0082');
    assert.deepEqual([p1.notes, p1.modifie_le], [null, INSTANT], 'une conversion sans perte : ni note ni modification');
    assert.deepEqual(db.prepare("SELECT count(*) AS n FROM personnage_livre_sort WHERE personnage_id = 'p2'").get().n, 0, 'le sort disparu emporte son livre (R42)');
    assert.equal(db.prepare("SELECT notes FROM personnage WHERE id = 'p2'").get().notes, ligne);
  } finally {
    db.close();
  }
  assert.equal(valeur(r.archive, 'SELECT sum(nm_livre) AS n FROM personnage_sort').n, 3, 'l’archive garde les livres sur les sorts');
  // une reconstruction suivante ne convertit plus rien
  const suivante = preparerBaseVivante({ regles: regles(`DELETE FROM sort WHERE id = '${autres[2]}'; UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'`), dossier });
  assert.equal(suivante.refaite, true);
  assert.deepEqual(suivante.fiches, []);
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM personnage_livre_sort WHERE personnage_id = 'p1'").n, 2);
});

test('migration 0066 : une base vivante d’avant est reprise ; les NM du MJ de chaque sort deviennent ceux de la fiche, leur somme, et le NM de chaque sort ne change pas (R118)', () => {
  assert.ok(COLONNES_RETIREES.personnage_sort.includes('nm_cadeau'));
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(), dossier });
  remplir(chemin);
  enBaseDAvant0066(chemin);
  const deuxSorts = valeur(REGLES, "SELECT group_concat(id, '|') AS ids FROM (SELECT id FROM sort WHERE magie_id = 'magies/magie-du-feu' AND id <> ? ORDER BY id LIMIT 2)", UN_SORT_DE_FEU).ids.split('|');
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec('PRAGMA foreign_keys = ON');
  ecrire.prepare("UPDATE personnage_sort SET niveau_maitrise = 3, nm_livre = 1, nm_cadeau = 1 WHERE personnage_id = 'p1'").run();
  ecrire.prepare("INSERT INTO personnage_sort (personnage_id, sort_id, rang, niveau_maitrise, nm_livre, nm_cadeau) VALUES ('p1', ?, 2, 2, 0, 2), ('p2', ?, 1, 1, 0, 0)")
    .run(deuxSorts[0], deuxSorts[1]);
  ecrire.close();

  // les règles changent (une livraison) : la base est refaite
  const r = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (0066)' WHERE id = 'races/humain'"), dossier, instant: new Date('2026-10-18T09:00:00Z') });
  assert.equal(r.refaite, true);
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM pragma_table_info('personnage_sort') WHERE name = 'nm_cadeau'").n, 0, 'la colonne n’est plus dans la base vivante');
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    const p1 = lireFiche(db, 'p1');
    assert.equal(p1.nm_mj, 3, '1 + 2 NM du MJ');
    assert.deepEqual(p1.sorts.map((x) => [x.sort_id, x.niveau_maitrise]), [[UN_SORT_DE_FEU, 3], [deuxSorts[0], 2]], 'le NM de chaque sort ne change pas');
    assert.ok(p1.sorts.every((x) => !('nm_cadeau' in x) && !('nm_livre' in x)));
    assert.deepEqual(p1.livres_sorts, [{ sort_id: UN_SORT_DE_FEU, rang: 1 }], 'le livre du sort (R169, migration 0082)');
    const p2 = db.prepare("SELECT nm_mj, notes, modifie_le FROM personnage WHERE id = 'p2'").get();
    assert.deepEqual({ ...p2 }, { nm_mj: 0, notes: null, modifie_le: INSTANT }, 'rien du MJ : 0 ; rien n’est noté');
    assert.deepEqual([p1.notes, p1.modifie_le], [null, INSTANT], 'une conversion sans perte : ni note ni modification');
  } finally {
    db.close();
  }
  assert.equal(valeur(r.archive, "SELECT sum(nm_cadeau) AS n FROM personnage_sort").n, 3, 'l’archive garde les NM du MJ sort par sort');
  // une reconstruction suivante ne convertit plus rien
  const suivante = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'"), dossier });
  assert.equal(suivante.refaite, true);
  assert.equal(valeur(chemin, "SELECT nm_mj FROM personnage WHERE id = 'p1'").nm_mj, 3);
});

/**
 * La base vivante comme avant la migration 0076 : les dés par famille (personnage_maitrise_arme) et l'arme choisie d'un choix d'acquis
 * (personnage_acquis_choix.arme_famille_id, R119), sans personnage_maitrise_choix ni les vues qui la lisent (les vues d'avant n'importent pas ici : la
 * reconstruction ne lit que les tables de l'ancienne base).
 */
function enBaseDAvant0076(chemin) {
  const db = new DatabaseSync(chemin);
  try {
    db.exec(`DROP VIEW v_personnage_controle; DROP VIEW v_personnage_maitrise_arme; DROP VIEW v_personnage_maitrise_part; DROP VIEW v_personnage_maitrise_choix;
      DROP TABLE personnage_maitrise_choix;
      CREATE TABLE personnage_maitrise_arme (
        personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
        arme_famille_id TEXT    NOT NULL REFERENCES arme_famille(id),
        des             INTEGER NOT NULL CHECK (des BETWEEN 1 AND 5),
        PRIMARY KEY (personnage_id, arme_famille_id)
      ) STRICT, WITHOUT ROWID;
      CREATE TABLE personnage_acquis_choix_avant (
        personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
        source          TEXT    NOT NULL CHECK (length(source) > 0),
        rang            INTEGER NOT NULL CHECK (rang >= 1),
        competence_id   TEXT    NOT NULL REFERENCES competence(id),
        valeur          INTEGER CHECK (valeur >= 1),
        arme_famille_id TEXT    REFERENCES arme_famille(id) CHECK (arme_famille_id IS NULL OR valeur IS NULL),
        PRIMARY KEY (personnage_id, source, rang, competence_id)
      ) STRICT, WITHOUT ROWID;
      INSERT INTO personnage_acquis_choix_avant (personnage_id, source, rang, competence_id, valeur) SELECT personnage_id, source, rang, competence_id, valeur FROM personnage_acquis_choix;
      DROP TABLE personnage_acquis_choix;
      ALTER TABLE personnage_acquis_choix_avant RENAME TO personnage_acquis_choix;
      CREATE INDEX personnage_acquis_choix_arme ON personnage_acquis_choix (arme_famille_id);`);
  } finally {
    db.close();
  }
}

test('migration 0076 : une base vivante d’avant est reprise ; les anciens dés et l’arme choisie notés en une ligne datée, aucun choix posé, la compétence du choix d’acquis gardée (R153, R152)', () => {
  assert.equal(TABLES_RETIREES.personnage_maitrise_arme, 'maitrises_armes');
  assert.deepEqual(COLONNES_RETIREES.personnage_acquis_choix, ['arme_famille_id']);
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(), dossier });
  remplir(chemin);
  enBaseDAvant0076(chemin);
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec(`PRAGMA foreign_keys = ON;
    UPDATE personnage_classe SET classe_id = 'classes/tueur', specialite_id = 'classes/tueur#specialite:fletrisseur' WHERE personnage_id = 'p1';
    UPDATE personnage SET notes = 'Mes notes' WHERE id = 'p1';
    INSERT INTO personnage_maitrise_arme (personnage_id, arme_famille_id, des) VALUES ('p1', 'arc', 2), ('p1', 'epees', 3), ('p1', 'pugilat', 2);
    INSERT INTO personnage_acquis_choix (personnage_id, source, rang, competence_id, valeur, arme_famille_id)
      VALUES ('p1', 'capacites/tueur-fletrisseur', 1, 'arme-legere', NULL, 'epees');`);
  ecrire.close();

  // les règles changent (une livraison) : la base est refaite, rien ne bloque
  const r = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (0076)' WHERE id = 'races/humain'"), dossier, instant: new Date('2026-10-22T09:00:00Z') });
  assert.equal(r.refaite, true);
  assert.equal(aLaTable(chemin, 'personnage_maitrise_arme'), false, 'la table n’est plus dans la base vivante');
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM pragma_table_info('personnage_acquis_choix') WHERE name = 'arme_famille_id'").n, 0, 'ni la colonne');
  const ligne = 'Maîtrises d\'armes avant la refonte (2026-10-22) : ÉPÉES 3D10, PUGILAT 2D6/2D8/2D10, ARC 2D8 ; arme choisie : Flétrisseur (Tueur) ÉPÉES';
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    const p1 = lireFiche(db, 'p1');
    assert.equal(p1.notes, `Mes notes\n${ligne}`, 'une ligne datée à la fin des notes, les familles dans l’ordre des bandeaux');
    assert.equal(p1.modifie_le, '2026-10-22T09:00:00Z');
    assert.deepEqual(p1.maitrise_choix, [], 'aucun choix posé (R153)');
    assert.ok(!('maitrises_armes' in p1));
    assert.deepEqual(p1.acquis_choix, [{ source: 'capacites/tueur-fletrisseur', rang: 1, competence_id: 'arme-legere', valeur: null }], 'la compétence du choix reste (R152)');
    // les familles imposées comptent d'emblée, les choix restent à faire : la base le signale (maitrise_a_choisir)
    assert.ok(db.prepare("SELECT 1 FROM v_personnage_controle WHERE personnage_id = 'p1' AND regle = 'maitrise_a_choisir' AND detail = 'classes/tueur#maitrise-arme:1 = 1'").get());
    const p2 = db.prepare("SELECT notes, modifie_le FROM personnage WHERE id = 'p2'").get();
    assert.deepEqual({ ...p2 }, { notes: null, modifie_le: INSTANT }, 'une fiche sans maîtrise : pas de ligne');
  } finally {
    db.close();
  }
  assert.deepEqual(r.fiches, [{ fiche: 'Aldric', retraits: [
    'les maîtrises d’armes d’avant la refonte (ÉPÉES 3D10, PUGILAT 2D6/2D8/2D10, ARC 2D8 ; arme choisie : Flétrisseur (Tueur) ÉPÉES)',
  ] }], 'listée dans /api/etat avec les retraits');
  assert.equal(valeur(r.archive, 'SELECT count(*) AS n FROM personnage_maitrise_arme').n, 3, 'l’archive garde les anciens dés');
  // une reconstruction suivante ne note rien de plus
  const suivante = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'"), dossier });
  assert.equal(suivante.refaite, true);
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes, `Mes notes\n${ligne}`);
});

test('migration 0076 : une base d’avant sans dés, dont une fiche n’a qu’une arme choisie (R119) : la ligne la note seule, une seule fois (R153)', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(), dossier });
  remplir(chemin);
  enBaseDAvant0076(chemin);
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec(`PRAGMA foreign_keys = ON;
    INSERT INTO personnage_acquis_choix (personnage_id, source, rang, competence_id, valeur, arme_famille_id)
      VALUES ('p1', 'capacites/tueur-fletrisseur', 1, 'arme-legere', NULL, 'epees'), ('p2', 'capacites/tueur-fletrisseur', 1, 'arbalete', NULL, 'arbalete');`);
  ecrire.close();
  const r = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (0076)' WHERE id = 'races/humain'"), dossier, instant: new Date('2026-10-22T09:00:00Z') });
  assert.equal(r.refaite, true);
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes,
    'Maîtrises d\'armes avant la refonte (2026-10-22) : arme choisie : Flétrisseur (Tueur) ÉPÉES');
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p2'").notes,
    'Maîtrises d\'armes avant la refonte (2026-10-22) : arme choisie : Flétrisseur (Tueur) ARBALÈTE');
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM personnage_acquis_choix').n, 2, 'les choix d’acquis recopiés');
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM personnage_maitrise_choix').n, 0);
});

/**
 * La base vivante comme avant la migration 0081 : personnage_arme d'alors (une arme du catalogue obligatoire, l'élément posé dessus et l'amélioration de
 * l'élément, data/schema.sql d'avant), sans la vue des contrôles qui la lit (la reconstruction ne lit que les tables de l'ancienne base). Les anciennes
 * lignes d'amélioration de pièce élémentaire d'arme n'y sont plus (les règles copiées sont celles d'aujourd'hui) : leur niveau se lit dans leur identifiant.
 */
function enBaseDAvant0081(chemin) {
  const db = new DatabaseSync(chemin);
  try {
    db.exec(`DROP VIEW v_personnage_controle; DROP TABLE personnage_arme;
      CREATE TABLE personnage_arme (
        personnage_id                TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
        rang                         INTEGER NOT NULL CHECK (rang IN (1, 2)),
        arme_id                      TEXT    NOT NULL REFERENCES arme(id),
        materiau_id                  TEXT    REFERENCES materiau_arme(ressource_id),
        amelioration_id              TEXT    REFERENCES amelioration_equipement(id),
        arme_elementaire_id          TEXT    REFERENCES arme_elementaire(id),
        amelioration_elementaire_id  TEXT    REFERENCES amelioration_equipement(id),
        effet_en_plus                TEXT,
        durabilite                   INTEGER CHECK (durabilite >= 0),
        PRIMARY KEY (personnage_id, rang)
      ) STRICT, WITHOUT ROWID;`);
  } finally {
    db.close();
  }
}

test('migrations 0081 et 0165 (R167, R401) : une base vivante d’avant est reprise ; un élément posé sur une arme du catalogue est retiré (l’arme garde matériau, amélioration, durabilité), une amélioration d’élément seule aussi ; chaque perte notée, datée', () => {
  assert.deepEqual(COLONNES_RETIREES.personnage_arme, ['amelioration_elementaire_id', 'type_degats_choisi']);
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: regles(), dossier });
  remplir(chemin);
  enBaseDAvant0081(chemin);
  const ARC = 'ressources/armes#arme:arc:arc';
  const EPEE = 'ressources/armes#arme:epees:epee-longue';
  const ARC_DE_SANG = 'ressources/pieces-elementaires#arme-elementaire:arc:sang';
  const TITANE = 'ressources/armures#materiau:titane';
  const element = (n) => `ressources/pieces-elementaires#amelioration:arme-elementaire:${n}`;
  const amelioration = (n) => `ressources/armes#amelioration:arme:${n}`;
  const nom = (table, id) => valeur(REGLES, `SELECT nom FROM ${table} WHERE id = ?`, id).nom;
  const ecrire = new DatabaseSync(chemin, { enableForeignKeyConstraints: false }); // les anciennes améliorations de pièce élémentaire n'existent plus
  const inserer = ecrire.prepare(`INSERT INTO personnage_arme (personnage_id, rang, arme_id, materiau_id, amelioration_id, arme_elementaire_id, amelioration_elementaire_id,
    effet_en_plus, durabilite) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  ecrire.exec("UPDATE personnage SET notes = 'Mes notes' WHERE id = 'p1'");
  // une ancienne arme élémentaire (d'avant la migration 0165 : l'élément ne se trouve plus dans les règles d'aujourd'hui), de nom « Ancien arc de Sang »
  ecrire.prepare(`INSERT INTO arme_elementaire (id, arme_id, magie_id, nom, deux_mains, bonus_degats, effet_brut, ordre) VALUES (?, ?, 'magies/magie-du-sang', 'Ancien arc de Sang', 0, 0, 'ancien', 99)`).run(ARC_DE_SANG, ARC);
  // p1 : un arc de titane +3 porteur de l'élément Sang +5, durabilité 9 ; une épée longue porteuse du même élément +2
  inserer.run('p1', 1, ARC, TITANE, amelioration(3), ARC_DE_SANG, element(5), 'Gravé', 9);
  inserer.run('p1', 2, EPEE, null, amelioration(2), ARC_DE_SANG, element(2), null, 1);
  // p2 : une amélioration d'élément sans élément ; un arc porteur de l'élément Sang sans amélioration de l'élément, durabilité 2
  inserer.run('p2', 1, EPEE, TITANE, null, null, element(4), null, null);
  inserer.run('p2', 2, ARC, null, amelioration(1), ARC_DE_SANG, null, null, 2);
  ecrire.close();

  const r = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (0081)' WHERE id = 'races/humain'"), dossier, instant: new Date('2026-10-23T09:00:00Z') });
  assert.equal(r.refaite, true);
  assert.equal(valeur(chemin, "SELECT count(*) AS n FROM pragma_table_info('personnage_arme') WHERE name = 'amelioration_elementaire_id'").n, 0, 'la colonne n’est plus là');
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    const armes = db.prepare('SELECT * FROM personnage_arme ORDER BY personnage_id, rang').all().map((l) => ({ ...l }));
    assert.deepEqual(armes, [
      // l'élément part ; l'arme garde matériau, amélioration, effet en plus et durabilité ; les colonnes d'une arme légendaire sont vides
      { personnage_id: 'p1', rang: 1, arme_id: ARC, materiau_id: TITANE, amelioration_id: amelioration(3), arme_elementaire_id: null, effet_en_plus: 'Gravé', durabilite: 9, objet_legendaire_id: null, objet_legendaire_rang: null, arme_origine_id: null, nombre: null },
      { personnage_id: 'p1', rang: 2, arme_id: EPEE, materiau_id: null, amelioration_id: amelioration(2), arme_elementaire_id: null, effet_en_plus: null, durabilite: 1, objet_legendaire_id: null, objet_legendaire_rang: null, arme_origine_id: null, nombre: null },
      { personnage_id: 'p2', rang: 1, arme_id: EPEE, materiau_id: TITANE, amelioration_id: null, arme_elementaire_id: null, effet_en_plus: null, durabilite: null, objet_legendaire_id: null, objet_legendaire_rang: null, arme_origine_id: null, nombre: null },
      { personnage_id: 'p2', rang: 2, arme_id: ARC, materiau_id: null, amelioration_id: amelioration(1), arme_elementaire_id: null, effet_en_plus: null, durabilite: 2, objet_legendaire_id: null, objet_legendaire_rang: null, arme_origine_id: null, nombre: null },
    ]);
    const [arc, epee] = [nom('arme', ARC), nom('arme', EPEE)];
    const p1 = lireFiche(db, 'p1');
    const fin = 'n’est plus posé : une arme élémentaire est désormais une des 42 armes du tableau, issue d’une arme de base précise (décision R401) ; l’arme garde son matériau et son amélioration. Adaptez la fiche.';
    assert.equal(p1.notes, ['Mes notes',
      `[23/10/2026] Retrait (règles modifiées) : l’élément « Ancien arc de Sang » de l’arme « ${arc} » (ARC, arme 1, amélioration de l’élément +5) ${fin}`,
      `[23/10/2026] Retrait (règles modifiées) : l’élément « Ancien arc de Sang » de l’arme « ${epee} » (ÉPÉES, arme 2, amélioration de l’élément +2) ${fin}`,
    ].join('\n'));
    assert.equal(p1.modifie_le, '2026-10-23T09:00:00Z');
    const p2 = db.prepare("SELECT notes FROM personnage WHERE id = 'p2'").get();
    // (dans l'ordre des retraits : nature, puis nom)
    assert.equal(p2.notes, [
      `[23/10/2026] Retrait (règles modifiées) : l’élément « Ancien arc de Sang » de l’arme « ${arc} » (ARC, arme 2) ${fin}`,
      `[23/10/2026] Retrait (règles modifiées) : l’amélioration de l’élément +4 de l’arme « ${epee} » (ÉPÉES, arme 1) est retirée : l’arme n’a pas d’élément, et une arme n’a plus qu’un niveau d’amélioration (le sien est gardé). Adaptez la fiche.`,
    ].join('\n'), 'une fiche de joueur aussi');
  } finally {
    db.close();
  }
  assert.deepEqual(r.fiches.map((f) => [f.fiche, f.retraits.length]), [['Aldric', 2], ['fiche de joueur n° 1', 2]], 'listées dans /api/etat avec les retraits');
  assert.equal(valeur(r.archive, 'SELECT count(*) AS n FROM personnage_arme WHERE amelioration_elementaire_id IS NOT NULL').n, 3, 'l’archive garde les armes d’avant');
  // une reconstruction suivante ne note rien de plus
  const notes = valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes;
  const suivante = preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain (suite)' WHERE id = 'races/humain'"), dossier });
  assert.equal(suivante.refaite, true);
  assert.equal(valeur(chemin, "SELECT notes FROM personnage WHERE id = 'p1'").notes, notes);
  assert.equal(valeur(chemin, 'SELECT count(*) AS n FROM personnage_arme').n, 4);
});

/** Les règles d'essai (copie de l'import) qui portent une arme élémentaire de la décision R401 ; rend { fichier, element }. */
function reglesAvecUneArmeElementaire() {
  const fichier = regles();
  const db = new DatabaseSync(fichier);
  db.exec('PRAGMA foreign_keys = ON');
  try {
    return { fichier, element: poserUneArmeElementaire(db, { arme_id: 'ressources/armes#arme:arc:arc', magie_id: 'magies/magie-du-feu' }) };
  } finally {
    db.close();
  }
}
const copieDe = (source, sql) => {
  const f = `${nouveau('regles')}.db`;
  copyFileSync(source, f);
  const db = new DatabaseSync(f, { enableForeignKeyConstraints: false });
  db.exec(sql);
  db.close();
  return f;
};

test('décision R401 : une arme élémentaire des 42 (arme_id NULL) n’est pas une arme supprimée du catalogue (R52) : une livraison qui supprime une arme ne la touche pas', () => {
  const dossier = nouveau('db');
  const { fichier, element } = reglesAvecUneArmeElementaire();
  const { chemin } = preparerBaseVivante({ regles: fichier, dossier });
  remplir(chemin);
  const ecrire = new DatabaseSync(chemin);
  ecrire.exec('PRAGMA foreign_keys = ON');
  ecrire.prepare(`INSERT INTO personnage_arme (personnage_id, rang, arme_id, arme_elementaire_id, amelioration_id) VALUES
      ('p1', 1, NULL, ?, 'ressources/armes#amelioration:arme:2'),
      ('p1', 2, 'ressources/armes#arme:epees:katana', NULL, NULL)`).run(element.id);
  ecrire.close();
  const r = preparerBaseVivante({ regles: copieDe(fichier, "DELETE FROM arme_degats WHERE arme_id = 'ressources/armes#arme:epees:katana'; DELETE FROM arme_prerequis WHERE arme_id = 'ressources/armes#arme:epees:katana'; DELETE FROM arme WHERE id = 'ressources/armes#arme:epees:katana'"), dossier, instant: new Date('2026-10-23T09:00:00Z') });
  assert.equal(r.refaite, true);
  assert.deepEqual(r.fiches.map((f) => f.retraits), [['l’arme « Katana » (ÉPÉES, arme 2)']]);
  assert.deepEqual({ ...valeur(chemin, 'SELECT arme_elementaire_id, amelioration_id FROM personnage_arme WHERE personnage_id = ? AND rang = 1', 'p1') },
    { arme_elementaire_id: element.id, amelioration_id: 'ressources/armes#amelioration:arme:2' });
});

test('décision R401 : l’arme élémentaire d’avant (qui n’est plus dans les règles) est retirée de la fiche et notée ; une des 42 voisine reste', () => {
  const dossier = nouveau('db');
  const { fichier, element } = reglesAvecUneArmeElementaire();
  const { chemin } = preparerBaseVivante({ regles: fichier, dossier });
  remplir(chemin);
  const ecrire = new DatabaseSync(chemin, { enableForeignKeyConstraints: false });
  const ANCIENNE = 'ressources/pieces-elementaires#arme-elementaire:ancienne:feu';
  ecrire.prepare(`INSERT INTO arme_elementaire (id, arme_id, magie_id, nom, deux_mains, bonus_degats, effet_brut, ordre) VALUES (?, 'ressources/armes#arme:arc:arc', 'magies/magie-du-sang', 'Ancien arc de Sang', 0, 0, 'ancien', 99)`).run(ANCIENNE);
  ecrire.exec("UPDATE personnage SET notes = 'Mes notes' WHERE id = 'p1'");
  ecrire.prepare("INSERT INTO personnage_arme (personnage_id, rang, arme_id, arme_elementaire_id) VALUES ('p1', 1, NULL, ?), ('p1', 2, NULL, ?)").run(ANCIENNE, element.id);
  ecrire.close();
  const r = preparerBaseVivante({ regles: copieDe(fichier, "UPDATE race SET nom = 'Humain (0162)' WHERE id = 'races/humain'"), dossier, instant: new Date('2026-12-17T09:00:00Z') });
  assert.equal(r.refaite, true);
  const db = lecture(chemin);
  try {
    assert.deepEqual(db.prepare('SELECT rang, arme_elementaire_id FROM personnage_arme WHERE personnage_id = ?').all('p1').map((l) => ({ ...l })), [{ rang: 2, arme_elementaire_id: element.id }]);
    assert.equal(lireFiche(db, 'p1').notes,
      'Mes notes\n[17/12/2026] Retrait (règles modifiées) : l’arme « Ancien arc de Sang » (arme 1) est retirée : les armes élémentaires sont remplacées par 42 armes, chacune issue d’une arme de base précise qu’il faut posséder (décision R401). Adaptez la fiche.');
  } finally {
    db.close();
  }
  assert.deepEqual(r.fiches.map((f) => f.retraits.length), [1]);
});

test('archives : seulement quand la base avait des lignes, les dernières gardées ; règles contenant des fiches ou absentes refusées', () => {
  const dossier = nouveau('db');
  preparerBaseVivante({ regles: REGLES, dossier });
  assert.equal(preparerBaseVivante({ regles: regles("UPDATE race SET nom = 'Humain 1' WHERE id = 'races/humain'"), dossier }).archive, null, 'base vide : rien à archiver');
  remplir(join(dossier, FICHIER_BASE));
  for (let i = 0; i < ARCHIVES_GARDEES + 2; i += 1) {
    const r = preparerBaseVivante({ regles: regles(`UPDATE race SET nom = 'Humain ${i + 2}' WHERE id = 'races/humain'`), dossier, instant: new Date(Date.UTC(2026, 9, 12, 0, 0, i)) });
    assert.ok(r.archive);
  }
  const archives = readdirSync(join(dossier, DOSSIER_ARCHIVES)).sort();
  assert.equal(archives.length, ARCHIVES_GARDEES);
  assert.equal(archives.at(-1), 'vivante-2026-10-12T00-00-06-000Z-inconnue.db');
  assert.equal(archives[0], 'vivante-2026-10-12T00-00-02-000Z-inconnue.db', 'les plus anciennes sont supprimées');

  assert.throws(() => preparerBaseVivante({ regles: regles(sqlDUnCompte('x', 'X', INSTANT)), dossier }),
    /base des règles inattendue : table utilisateur non vide/);
  assert.throws(() => preparerBaseVivante({ regles: join(racine, 'absente.db'), dossier }), /base des règles introuvable/);
  assert.equal(lignesVivantes(join(dossier, FICHIER_BASE)).personnage.length, 2);
});

test('clesRompues : restreinte à une fiche, colonnes NULL ignorées', () => {
  const dossier = nouveau('db');
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier });
  remplir(chemin);
  const db = new DatabaseSync(chemin);
  db.exec("PRAGMA foreign_keys = OFF; UPDATE personnage SET metier_id = 'metiers/inconnu', ethnie_id = NULL WHERE id = 'p2'");
  assert.deepEqual(clesRompues(db, 'personnage'), [{ table: 'personnage', colonnes: ['metier_id'], parent: 'metier', valeur: 'metiers/inconnu', lignes: 1 }]);
  assert.deepEqual(clesRompues(db, 'personnage', { ou: 't.id = ?', valeurs: ['p1'] }), []);
  db.close();
});
