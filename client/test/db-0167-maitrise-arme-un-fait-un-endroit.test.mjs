// Migration 0167 (chantier 9, PR 3 ; relecture du 2026-12-14, constat C4) : un fait, un seul endroit, dans les parts de maîtrise d'arme.
//   - maitrise_arme_part : clé `id` entière, `source_id` retiré (il redisait capacite_id / classe_id + classe_rang) ;
//   - maitrise_arme_part_famille (une ligne par famille proposée) devient la vue v_maitrise_arme_part_famille, qui se recalcule à l'identique d'après la règle
//     de la part (`choix_base`, `choix_sauf_arme_famille_id`, liste écrite) ; une famille créée plus tard entre dans les bases qui la veulent (R159) ;
//   - personnage_maitrise_choix : la source (texte) devient capacite_id / classe_id + classe_rang, les fiches sont converties sur place, aucune n'est perdue
//     (une source qui ne vise plus rien reste, signalée par maitrise_source_perdue) ; v_personnage_maitrise_choix redonne la source écrite d'avant.
// Le test ne lit aucun contenu : il bâtit la structure d'avant la migration (les trois tables d'avant, écrites ici), y pose des lignes d'essai (familles
// fictives, aucune règle), joue data/migrations/0167-…sql, puis compare. Le rejeu de la migration sur l'extrait du jour est passé par
// `db:controler-migrations` (schéma obtenu = data/schema.sql, clés étrangères intactes, fiches et journal intacts).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { remettreLeBouclierDAvant0197 } from './aide-migration-rejouee.mjs';

const SCHEMA = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(trouverRacine(), 'data', 'migrations', '0167-maitrise-arme-un-fait-un-endroit.sql'), 'utf8');
const SEP = '#maitrise-arme:';

const FAMILLES = [
  ['f-epees', 'contact', 1], ['f-dagues', 'contact', 1], ['f-hache', 'contact', 1], ['f-pugilat', 'contact', 1],
  ['f-arc', 'distance', 1], ['f-arbalete', 'distance', 1], ['f-bombes', 'distance', 1], ['f-monstres', null, 0],
];
const MAITRISABLES = FAMILLES.filter((f) => f[2] === 1).map((f) => f[0]);
const CONTACT = FAMILLES.filter((f) => f[1] === 'contact').map((f) => f[0]);
const DISTANCE = FAMILLES.filter((f) => f[1] === 'distance').map((f) => f[0]);
const sauf = (liste, ...retirees) => liste.filter((f) => !retirees.includes(f));

/** La structure d'avant 0167 : le schéma courant, dont les deux tables et les vues de la migration sont remplacées par leur forme d'avant. */
function baseAvant() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  remettreLeBouclierDAvant0197(db);
  for (const v of ['v_personnage_controle', 'v_personnage_maitrise_arme', 'v_personnage_maitrise_part', 'v_personnage_maitrise_choix', 'v_maitrise_arme_part_famille']) db.exec(`DROP VIEW ${v}`);
  for (const t of ['maitrise_arme_part_liste', 'personnage_maitrise_choix', 'maitrise_arme_part']) db.exec(`DROP TABLE ${t}`);
  db.exec(`
    CREATE TABLE maitrise_arme_part (
      source_id TEXT NOT NULL CHECK (length(source_id) > 0), rang INTEGER NOT NULL CHECK (rang >= 1),
      capacite_id TEXT, classe_id TEXT, classe_rang INTEGER, genre TEXT NOT NULL CHECK (genre IN ('imposee', 'choix', 'suit')),
      points INTEGER NOT NULL CHECK (points <> 0), arme_famille_id TEXT REFERENCES arme_famille(id), limite_famille INTEGER,
      sauf_arme_famille_id TEXT REFERENCES arme_famille(id),
      PRIMARY KEY (source_id, rang),
      CHECK ((capacite_id IS NULL) <> (classe_id IS NULL)), CHECK ((classe_id IS NULL) = (classe_rang IS NULL)),
      CHECK (capacite_id IS NULL OR source_id = capacite_id), CHECK (classe_id IS NULL OR source_id = classe_id || '${SEP}' || classe_rang)
    ) STRICT, WITHOUT ROWID;
    CREATE TABLE maitrise_arme_part_famille (
      source_id TEXT NOT NULL, rang INTEGER NOT NULL, arme_famille_id TEXT NOT NULL REFERENCES arme_famille(id),
      PRIMARY KEY (source_id, rang, arme_famille_id), FOREIGN KEY (source_id, rang) REFERENCES maitrise_arme_part (source_id, rang) ON DELETE CASCADE
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX maitrise_arme_part_famille_arme ON maitrise_arme_part_famille (arme_famille_id);
    CREATE TABLE personnage_maitrise_choix (
      personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE, source TEXT NOT NULL CHECK (length(source) > 0),
      rang INTEGER NOT NULL CHECK (rang >= 1), arme_famille_id TEXT NOT NULL REFERENCES arme_famille(id),
      PRIMARY KEY (personnage_id, source, rang)
    ) STRICT, WITHOUT ROWID;
    CREATE VIEW v_personnage_maitrise_part AS SELECT 1 AS x;
    CREATE VIEW v_personnage_maitrise_arme AS SELECT 1 AS x;
    CREATE VIEW v_personnage_controle AS SELECT 1 AS x;
    -- la 0178 a retiré magie_npm_plafond, que la vue recréée par la 0167 (d'avant la 0178) lit : une table d'essai vide
    CREATE TABLE magie_npm_plafond (magie_id TEXT NOT NULL PRIMARY KEY, npm INTEGER NOT NULL) STRICT, WITHOUT ROWID;`);
  const ins = (table, ligne) => {
    const cles = Object.keys(ligne);
    db.prepare(`INSERT INTO ${table} (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`).run(...Object.values(ligne));
  };
  FAMILLES.forEach(([id, categorie, maitrisable], i) => ins('arme_famille', {
    id, libelle_brut: id, nom: id, cout_libelle: 'Coût', ordre: i + 1, origine: 'equipement', source_ref: 'essai', maitrisable, categorie,
  }));
  return { db, ins };
}

/** Une part « choix » d'avant, avec les familles stockées une à une (`options`) ; `source` : un don (`{ don }`) ou une ligne de classe (`{ classe, ligne }`). */
function partDAvant({ db, ins }, source, rang, options, extra = {}) {
  const [capacite_id, classe_id, classe_rang] = source.don ? [source.don, null, null] : [null, source.classe, source.ligne];
  const source_id = capacite_id ?? `${classe_id}${SEP}${classe_rang}`;
  ins('maitrise_arme_part', { source_id, rang, capacite_id, classe_id, classe_rang, genre: 'choix', points: 1, ...extra });
  for (const f of options) ins('maitrise_arme_part_famille', { source_id, rang, arme_famille_id: f });
  return source_id;
}

const DON = (n) => ({ don: `capacites/essai-${n}` });
const LIGNE = (n) => ({ classe: 'classes/essai', ligne: n });

/** Les parts de chaque forme de règle, une par cas (avec une part imposée et une qui suit pour les autres genres), et les fiches qui les choisissent. */
function baseRemplie() {
  const b = baseAvant();
  const { db, ins } = b;
  const cas = {
    toutes: partDAvant(b, DON(1), 1, MAITRISABLES),
    contact: partDAvant(b, LIGNE(1), 1, CONTACT),
    distance: partDAvant(b, LIGNE(2), 1, DISTANCE),
    contactSauf: partDAvant(b, DON(2), 1, sauf(CONTACT, 'f-epees')),
    toutesSauf: partDAvant(b, LIGNE(3), 1, sauf(MAITRISABLES, 'f-arc')),
    liste: partDAvant(b, DON(3), 1, ['f-pugilat', 'f-hache']),
    vide: partDAvant(b, DON(4), 1, []),
    listeDeContactMoinsDeux: partDAvant(b, DON(5), 1, sauf(CONTACT, 'f-epees', 'f-dagues')),
  };
  // un don à deux parts : la 1re imposée, la 2e à choisir ; un don qui suit la ligne au choix de sa classe
  ins('maitrise_arme_part', { source_id: DON(6).don, rang: 1, capacite_id: DON(6).don, genre: 'imposee', points: 2, arme_famille_id: 'f-arc' });
  cas.rang2 = partDAvant(b, DON(6), 2, DISTANCE, { rang: 2 });
  ins('maitrise_arme_part', { source_id: DON(7).don, rang: 1, capacite_id: DON(7).don, genre: 'suit', points: -1, sauf_arme_famille_id: 'f-dagues' });
  const fiche = (id, source, rang, famille) => ins('personnage_maitrise_choix', { personnage_id: id, source, rang, arme_famille_id: famille });
  fiche('p-don', DON(1).don, 1, 'f-arc');                          // un don
  fiche('p-don', `classes/essai${SEP}1`, 1, 'f-epees');            // une ligne de classe
  fiche('p-classe', `classes/essai${SEP}1`, 2, 'f-hache');         // le point 2 de la même ligne, autre fiche
  fiche('p-classe', DON(3).don, 1, 'f-pugilat');                   // la liste écrite
  fiche('p-perdu', 'capacites/disparu', 1, 'f-arc');               // un don qui n'existe plus : conservé
  fiche('p-perdu', `classes/disparue${SEP}7`, 1, 'f-epees');       // une ligne de classe qui n'existe plus : conservée
  fiche('p-perdu', `classes/essai${SEP}12`, 3, 'f-bombes');        // un numéro de ligne à deux chiffres
  const avant = {
    options: db.prepare('SELECT source_id, rang, arme_famille_id FROM maitrise_arme_part_famille ORDER BY 1, 2, 3').all().map((r) => ({ ...r })),
    parts: db.prepare('SELECT source_id, rang, genre, points, arme_famille_id, limite_famille, sauf_arme_famille_id FROM maitrise_arme_part ORDER BY 1, 2').all().map((r) => ({ ...r })),
    choix: db.prepare('SELECT personnage_id, source, rang, arme_famille_id FROM personnage_maitrise_choix ORDER BY 1, 2, 3').all().map((r) => ({ ...r })),
  };
  db.exec(MIGRATION);
  return { db, ins, cas, avant };
}

const COMPOSE = "coalesce(capacite_id, classe_id || '#maitrise-arme:' || classe_rang)";
const lignes = (db, sql, ...args) => db.prepare(sql).all(...args).map((r) => ({ ...r }));

test('0167 : les familles proposées se recalculent à l’identique d’après la règle de la part, 0 écart dans les deux sens', () => {
  const { db, avant } = baseRemplie();
  const apres = lignes(db, `SELECT ${COMPOSE.replaceAll('capacite_id', 'm.capacite_id').replaceAll('classe_id', 'm.classe_id').replaceAll('classe_rang', 'm.classe_rang')} AS source_id, m.rang, v.arme_famille_id
    FROM v_maitrise_arme_part_famille v JOIN maitrise_arme_part m ON m.id = v.part_id ORDER BY 1, 2, 3`);
  assert.deepEqual(apres, avant.options);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'maitrise_arme_part_famille'").get(), undefined, 'la table est retirée');
});

test('0167 : la règle retenue est la plus petite base qui contient les familles, moins au plus une ; sinon la liste écrite (seule stockée)', () => {
  const { db, cas } = baseRemplie();
  const regle = (source) => db.prepare(`SELECT choix_base AS base, (SELECT f.categorie FROM arme_famille f WHERE f.id = choix_sauf_arme_famille_id) AS categorie_du_sauf, choix_sauf_arme_famille_id AS sauf
    FROM maitrise_arme_part WHERE ${COMPOSE} = ? AND genre = 'choix' ORDER BY rang DESC LIMIT 1`).get(source);
  assert.deepEqual({ ...regle(cas.toutes) }, { base: 'toutes', categorie_du_sauf: null, sauf: null });
  assert.equal(regle(cas.contact).base, 'contact');
  assert.equal(regle(cas.distance).base, 'distance');
  assert.deepEqual({ ...regle(cas.contactSauf) }, { base: 'contact', categorie_du_sauf: 'contact', sauf: 'f-epees' });
  assert.deepEqual({ ...regle(cas.toutesSauf) }, { base: 'toutes', categorie_du_sauf: 'distance', sauf: 'f-arc' });
  assert.equal(regle(cas.liste).base, 'liste');
  assert.equal(regle(cas.vide).base, 'liste', 'une part sans option reste sans option (jamais « toutes »)');
  assert.equal(regle(cas.listeDeContactMoinsDeux).base, 'liste', 'deux familles de côté : la liste est gardée telle quelle');
  assert.deepEqual(lignes(db, 'SELECT p.rang, l.arme_famille_id FROM maitrise_arme_part_liste l JOIN maitrise_arme_part p ON p.id = l.part_id WHERE p.capacite_id = ? ORDER BY 2', DON(3).don).map((r) => r.arme_famille_id),
    ['f-hache', 'f-pugilat']);
  assert.equal(db.prepare('SELECT count(*) AS n FROM maitrise_arme_part_liste').get().n, 2 + 2, 'seules les parts de liste ont des lignes (la liste de deux, la base de contact moins deux : deux)');
});

test('0167 : chaque part garde ses valeurs, a un id entier distinct, et la source se lit par ses parents (source_id retiré)', () => {
  const { db, avant } = baseRemplie();
  const colonnes = lignes(db, "SELECT name FROM pragma_table_info('maitrise_arme_part')").map((c) => c.name);
  assert.ok(colonnes.includes('id') && !colonnes.includes('source_id'));
  const apres = lignes(db, `SELECT ${COMPOSE} AS source_id, rang, genre, points, arme_famille_id, limite_famille, sauf_arme_famille_id FROM maitrise_arme_part ORDER BY 1, 2`);
  assert.deepEqual(apres, avant.parts);
  const ids = lignes(db, 'SELECT id FROM maitrise_arme_part ORDER BY id').map((r) => r.id);
  assert.deepEqual(ids, ids.map((_, i) => i + 1), 'ids de 1 à N, dans l’ordre de l’ancienne clé');
  assert.deepEqual(lignes(db, 'SELECT id FROM maitrise_arme_part ORDER BY id').length, avant.parts.length);
});

test('0167 : les choix des fiches sont convertis sur place, un par un, sans en perdre ; la source écrite d’avant se relit par v_personnage_maitrise_choix', () => {
  const { db, avant } = baseRemplie();
  assert.deepEqual(lignes(db, 'SELECT personnage_id, source, rang, arme_famille_id FROM v_personnage_maitrise_choix ORDER BY 1, 2, 3'), avant.choix);
  assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_maitrise_choix').get().n, avant.choix.length);
  const f = (id, rang) => ({ ...db.prepare('SELECT capacite_id, classe_id, classe_rang FROM personnage_maitrise_choix WHERE personnage_id = ? AND rang = ? ORDER BY capacite_id IS NULL, classe_rang').get(id, rang) });
  assert.deepEqual(f('p-don', 1), { capacite_id: DON(1).don, classe_id: null, classe_rang: null }, 'un don');
  assert.deepEqual(lignes(db, 'SELECT capacite_id, classe_id, classe_rang FROM personnage_maitrise_choix WHERE personnage_id = ? AND classe_id IS NOT NULL', 'p-don'), [{ capacite_id: null, classe_id: 'classes/essai', classe_rang: 1 }], 'une ligne de classe');
  assert.deepEqual(lignes(db, 'SELECT classe_id, classe_rang FROM personnage_maitrise_choix WHERE personnage_id = ? AND rang = 3', 'p-perdu'), [{ classe_id: 'classes/essai', classe_rang: 12 }], 'numéro à deux chiffres');
  assert.deepEqual(lignes(db, 'SELECT capacite_id FROM personnage_maitrise_choix WHERE personnage_id = ? AND capacite_id IS NOT NULL', 'p-perdu'), [{ capacite_id: 'capacites/disparu' }], 'un don disparu reste');
  assert.equal(db.prepare("SELECT 1 FROM pragma_table_info('personnage_maitrise_choix') WHERE name = 'source'").get(), undefined);
  assert.equal(db.prepare("SELECT pk FROM pragma_table_info('personnage_maitrise_choix') WHERE name = 'id'").get()?.pk, 1, 'clé primaire de substitution');
});

test('0167 : les contraintes de la forme nouvelle (une source ou l’autre, une clé par part, une règle seulement pour une part à choisir)', () => {
  const { db, ins } = baseRemplie();
  const part = (extra) => ins('maitrise_arme_part', { rang: 1, genre: 'choix', points: 1, choix_base: 'toutes', ...extra });
  assert.throws(() => part({ capacite_id: DON(1).don }), /UNIQUE/, 'un don a une seule part par rang');
  assert.throws(() => part({ classe_id: 'classes/essai', classe_rang: 1 }), /UNIQUE/, 'une ligne de classe aussi');
  assert.throws(() => part({ capacite_id: 'capacites/x', classe_id: 'classes/essai', classe_rang: 9 }), /CHECK/, 'jamais deux sources');
  assert.throws(() => part({}), /CHECK/, 'jamais aucune');
  assert.throws(() => part({ capacite_id: 'capacites/y', choix_base: null }), /CHECK/, 'une part à choisir a sa base');
  assert.throws(() => part({ capacite_id: 'capacites/y', genre: 'imposee', arme_famille_id: 'f-arc' }), /CHECK/, 'une part imposée n’a pas de base');
  assert.throws(() => part({ capacite_id: 'capacites/y', choix_base: 'liste', choix_sauf_arme_famille_id: 'f-arc' }), /CHECK/, 'la liste n’a pas de « sauf »');
  assert.throws(() => part({ capacite_id: 'capacites/y', choix_base: 'autre' }), /CHECK/);
  const choix = (extra) => ins('personnage_maitrise_choix', { personnage_id: 'p-x', rang: 1, arme_famille_id: 'f-arc', ...extra });
  choix({ capacite_id: 'capacites/essai-1' });
  assert.throws(() => choix({ capacite_id: 'capacites/essai-1' }), /UNIQUE/, 'un point par source et par fiche');
  choix({ classe_id: 'classes/essai', classe_rang: 1 });
  assert.throws(() => choix({ classe_id: 'classes/essai', classe_rang: 1 }), /UNIQUE/);
  assert.throws(() => choix({ capacite_id: 'capacites/z', classe_id: 'classes/essai', classe_rang: 2 }), /CHECK/);
  assert.throws(() => choix({}), /CHECK/);
});

test('0167 : la vue suit arme_famille — une famille créée entre dans les bases de sa catégorie et « toutes » (R159), jamais ARME DE MONSTRES (R45), jamais la liste écrite', () => {
  const { db, ins, cas } = baseRemplie();
  ins('arme_famille', { id: 'f-nouvelle', libelle_brut: 'n', nom: 'n', cout_libelle: 'Coût', ordre: 99, origine: 'equipement', source_ref: 'essai', maitrisable: 1, categorie: 'contact' });
  const options = (source) => lignes(db, `SELECT v.arme_famille_id AS f FROM v_maitrise_arme_part_famille v JOIN maitrise_arme_part m ON m.id = v.part_id WHERE ${COMPOSE.replaceAll('capacite_id', 'm.capacite_id').replaceAll('classe_id', 'm.classe_id').replaceAll('classe_rang', 'm.classe_rang')} = ?`, source).map((r) => r.f);
  for (const c of ['toutes', 'contact', 'contactSauf', 'toutesSauf']) assert.ok(options(cas[c]).includes('f-nouvelle'), c);
  for (const c of ['distance', 'liste', 'vide', 'listeDeContactMoinsDeux']) assert.ok(!options(cas[c]).includes('f-nouvelle'), c);
  for (const c of Object.keys(cas)) assert.ok(!options(cas[c]).includes('f-monstres'), c);
  assert.ok(!options(cas.contactSauf).includes('f-epees') && !options(cas.toutesSauf).includes('f-arc'), 'le « sauf » est retiré');
});

test('0167 : les vues recréées se lisent (tables et colonnes qu’elles citent existent)', () => {
  const { db } = baseRemplie();
  for (const v of ['v_personnage_controle', 'v_personnage_maitrise_arme', 'v_personnage_maitrise_part', 'v_personnage_maitrise_choix', 'v_maitrise_arme_part_famille']) {
    assert.doesNotThrow(() => db.prepare(`SELECT * FROM ${v} LIMIT 0`).all(), v);
  }
  assert.deepEqual(lignes(db, "SELECT name FROM pragma_table_info('v_personnage_maitrise_part')").map((c) => c.name).slice(-2), ['sauf_arme_famille_id', 'part_id']);
});
