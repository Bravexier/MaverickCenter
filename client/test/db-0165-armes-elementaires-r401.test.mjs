// Migration 0165 (R401, 2026-12-17) : les armes élémentaires sont 42 armes du tableau « Pièces élémentaires », chacune issue d'UNE arme de base du catalogue.
// Le test épingle la structure (colonnes, unicité (magie, arme de base), tables et colonne retirées, vue de contrôle) et son fonctionnement sur une copie de la
// base remplie. Aucune valeur de contenu n'est lue : les lignes d'essai se choisissent dans l'état courant, par leur clé, sans supposer qu'un cas existe.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { TABLES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { baseDeDepart } from './aide-base-de-depart.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = trouverRacine();
const lire = (chemin) => readFileSync(join(racine, ...chemin), 'utf8');
const MIGRATION = lire(['data', 'migrations', '0165-armes-elementaires-r401.sql']);
const SCHEMA = lire(['data', 'schema.sql']);
const colonnes = (db, table) => db.prepare('SELECT name FROM pragma_table_info(?) ORDER BY cid').all(table).map((c) => c.name);
const tables = (db) => new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name));

function ouvrirLeSchema() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}

test('0165 : la migration retire les types élémentaires et refait arme_elementaire (structure seule)', () => {
  const sql = MIGRATION.replace(/--.*$/gm, '');
  for (const t of ['arme_elementaire_type', 'arme_elementaire_type_degats', 'arme_elementaire']) assert.match(sql, new RegExp(`DROP TABLE ${t};`));
  assert.match(sql, /ALTER TABLE arme_famille DROP COLUMN type_elementaire_id;/);
  assert.match(sql, /CREATE TABLE arme_elementaire_degats/);
  assert.doesNotMatch(sql, /INSERT INTO arme_elementaire \(|INSERT INTO arme_elementaire_degats/, 'aucune arme élémentaire écrite par une migration (le contenu se dépose)');
  assert.ok(TABLES_DE_CONTENU_RETIREES.includes('arme_elementaire_type') && TABLES_DE_CONTENU_RETIREES.includes('arme_elementaire_type_degats'));
});

test('0165 : le schéma porte la nouvelle structure (R401)', () => {
  const db = ouvrirLeSchema();
  try {
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 162);
    const presentes = tables(db);
    assert.ok(!presentes.has('arme_elementaire_type') && !presentes.has('arme_elementaire_type_degats'));
    assert.ok(presentes.has('arme_elementaire_degats'));
    assert.ok(!colonnes(db, 'arme_famille').includes('type_elementaire_id'));
    const cols = colonnes(db, 'arme_elementaire');
    for (const c of ['id', 'arme_id', 'magie_id', 'nom', 'deux_mains', 'bonus_degats', 'portee_min', 'portee_max', 'effet_brut', 'capacite_nom', 'capacite_mode', 'capacite_texte']) assert.ok(cols.includes(c), c);
    for (const c of ['type_id', 'colonne_brut', 'element_brut', 'capacite_brut']) assert.ok(!cols.includes(c), `${c} est retirée`);
    // l'arme de base est une clé étrangère, et (magie, arme de base) est unique
    assert.ok(db.prepare("SELECT 1 FROM pragma_foreign_key_list('arme_elementaire') WHERE \"from\" = 'arme_id' AND \"table\" = 'arme'").get());
    const uniques = db.prepare("SELECT name FROM pragma_index_list('arme_elementaire') WHERE \"unique\" = 1 AND origin = 'u'").all()
      .map((i) => db.prepare('SELECT name FROM pragma_index_info(?) ORDER BY seqno').all(i.name).map((c) => c.name).join(','));
    assert.ok(uniques.includes('magie_id,arme_id'));
    // la compétence suit le type de l'arme de base (arme_type)
    assert.ok(db.prepare("SELECT 1 FROM pragma_foreign_key_list('arme_elementaire_type_competence') WHERE \"from\" = 'type_id' AND \"table\" = 'arme_type'").get());
    // plus de contrôle du type choisi, la règle « hors magie » reste
    const vue = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'").get().sql;
    assert.ok(!vue.includes('arme_type_degats_choisi'));
    assert.ok(vue.includes('arme_elementaire_hors_magie'));
  } finally {
    db.close();
  }
});

test('0165 : sur la base remplie, une arme élémentaire tient à une arme de base et à une magie, une seule fois', (t) => {
  const dossier = dossierTemporaire('armes-elementaires-r401', { t });
  const db = new DatabaseSync(baseDeDepart(join(dossier, 'b.db')));
  try {
    db.exec('PRAGMA foreign_keys = ON');
    // la vue de contrôle et la vue des pages se lisent sans erreur
    db.prepare('SELECT * FROM v_personnage_controle LIMIT 1').all();
    db.prepare("SELECT * FROM v_page_entite WHERE entite_table = 'arme_elementaire' LIMIT 1").all();
    const arme = db.prepare('SELECT id FROM arme ORDER BY id LIMIT 1').get().id;
    const [m1, m2] = db.prepare("SELECT id FROM magie WHERE id <> 'magies/potentiel-illimite' ORDER BY id LIMIT 2").all().map((m) => m.id);
    const poser = (id, magie, extra = {}) => {
      const l = { id, arme_id: arme, magie_id: magie, nom: 'Essai', deux_mains: 0, bonus_degats: 10, portee_min: null, portee_max: null, effet_brut: 'Dégâts frappe', ordre: 1, ...extra };
      const cles = Object.keys(l);
      db.prepare(`INSERT INTO arme_elementaire (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`).run(...Object.values(l));
    };
    db.exec('SAVEPOINT essai');
    poser('essai#1', m1);
    // la même arme de base pour la même magie : refusé ; pour une autre magie : admis
    assert.throws(() => poser('essai#2', m1), /UNIQUE/);
    poser('essai#3', m2, { portee_min: 2, portee_max: 13 });
    // une portée à moitié écrite, ou inversée, est refusée ; le Potentiel Illimité n'a aucune arme élémentaire (R160)
    assert.throws(() => poser('essai#4', m2, { portee_min: 2 }), /CHECK/);
    assert.throws(() => poser('essai#5', m2, { portee_min: 5, portee_max: 2 }), /CHECK/);
    assert.throws(() => poser('essai#6', 'magies/potentiel-illimite'), /CHECK|FOREIGN/);
    // une arme de base inconnue est refusée
    assert.throws(() => poser('essai#7', m2, { arme_id: 'inconnue' }), /FOREIGN/);
    // les types de dégâts du tableau : une ligne par type, valeurs fermées
    const degats = db.prepare('INSERT INTO arme_elementaire_degats (arme_elementaire_id, type_degats) VALUES (?, ?)');
    degats.run('essai#1', 'taille');
    degats.run('essai#1', 'estoc');
    assert.throws(() => degats.run('essai#1', 'taille'), /UNIQUE/);
    assert.throws(() => degats.run('essai#1', 'feu'), /CHECK/);
    assert.throws(() => degats.run('inconnue', 'taille'), /FOREIGN/);
    db.exec('ROLLBACK TO essai');
    assert.equal(db.prepare("SELECT count(*) AS n FROM arme_elementaire WHERE id LIKE 'essai#%'").get().n, 0);
  } finally {
    db.close();
  }
});

test('0165 : une arme élémentaire sans la mention « deux mains » vaut 0 ou 1 seulement, et le mode de capacité est fermé', (t) => {
  const dossier = dossierTemporaire('armes-elementaires-r401-colonnes', { t });
  const db = new DatabaseSync(baseDeDepart(join(dossier, 'b.db')));
  try {
    db.exec('PRAGMA foreign_keys = ON');
    const arme = db.prepare('SELECT id FROM arme ORDER BY id LIMIT 1').get().id;
    const magie = db.prepare("SELECT id FROM magie WHERE id <> 'magies/potentiel-illimite' ORDER BY id LIMIT 1").get().id;
    const poser = (extra) => {
      const l = { id: 'essai#x', arme_id: arme, magie_id: magie, nom: 'Essai', deux_mains: 0, bonus_degats: 10, effet_brut: 'Dégâts frappe', ordre: 1, ...extra };
      const cles = Object.keys(l);
      db.prepare(`INSERT INTO arme_elementaire (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`).run(...Object.values(l));
    };
    for (const [extra, message] of [[{ deux_mains: 2 }, 'deux_mains'], [{ capacite_mode: 'permanent' }, 'mode'], [{ capacite_nom: 'Seule' }, 'nom sans texte']]) {
      db.exec('SAVEPOINT s');
      assert.throws(() => poser(extra), /CHECK/, message);
      db.exec('ROLLBACK TO s');
    }
    db.exec('SAVEPOINT s');
    poser({ deux_mains: 1, capacite_nom: 'Nom', capacite_mode: 'passif', capacite_texte: 'Texte' });
    db.exec('ROLLBACK TO s');
  } finally {
    db.close();
  }
});
