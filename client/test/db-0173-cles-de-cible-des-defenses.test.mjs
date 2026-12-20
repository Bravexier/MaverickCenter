// Migration 0173 (chantier 10 de la correction de la base, constat D6 ; décision R406) : la clé de monstre_defense.cible_cle.
//   - `cible_cle` est un id de `type_degats`, le slug d'une altération d'état (`etat.id` = '…#etat:<slug>') ou un id de `cible_defense_generique` : un arc gardé par des
//     déclencheurs (SQLite n'a pas de clé étrangère vers une union), et un état, un type de dégâts ou une cible générique cité par une défense ne se retire pas ;
//   - `type_degats` s'ouvre à `acide` ; `cible_defense_generique` est la petite liste fermée des cibles ni état ni dégât ;
//   - la clé est recalculée de la cible (lib/monstre-champs.mjs#cleDeCible) : les écritures que R406 range sur un état ou un type de dégâts prennent son identifiant ;
//   - la migration réécrit les cinq clés d'avant et s'arrête, sans rien écrire, si une clé reste sans cible (garde) ; un lot d'avant la 0173 se rejoue (adaptateur).
// Aucun texte de contenu figé : les lignes se prennent dans l'état courant ; seules les valeurs que R406 fixe (identifiants des destinations) sont épinglées.
//   node --test test/db-0173-cles-de-cible-des-defenses.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { cheminBase, ouvrirBase, trouverRacine } from '../src/lib/donnees.mjs';
import { CLES_DE_CIBLE, cleDeCible, valeursDeLaCarte } from '../src/lib/monstre-champs.mjs';
import { ancienneCleDeCibleDeDefense } from '../serveur/edition-bestiaire.mjs';
import { GARDES_DE_LA_BASE, messageSqlite } from '../serveur/edition.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = trouverRacine();
const PREFIXE = 'guide/liste-des-alterations-d-etat#etat:';
const MESSAGE = /monstre_defense_cible_cle_etat_degat_ou_generique/;
const lire = ouvrirBase({ sansExemples: false });
const tous = (sql, ...p) => lire.prepare(sql).all(...p).map((l) => ({ ...l }));

// --- l'état courant ------------------------------------------------------------------------------------------------------------------------------

test('R406 : chaque cible_cle de monstre_defense est un type de dégâts, une altération d\'état ou une cible générique (0 écart)', () => {
  const hors = tous(`SELECT d.cible_cle, count(*) AS n FROM monstre_defense d
    WHERE NOT EXISTS (SELECT 1 FROM type_degats t WHERE t.id = d.cible_cle)
      AND NOT EXISTS (SELECT 1 FROM etat e WHERE e.id = ? || d.cible_cle)
      AND NOT EXISTS (SELECT 1 FROM cible_defense_generique g WHERE g.id = d.cible_cle)
    GROUP BY d.cible_cle`, PREFIXE);
  assert.deepEqual(hors, []);
});

test('R406 : type_degats compte l\'acide, sans magie ni mot-clé ; les cibles génériques sont les cinq codes de la source', () => {
  assert.deepEqual({ ...lire.prepare("SELECT id, magie_id, mot_cle_id FROM type_degats WHERE id = 'acide'").get() }, { id: 'acide', magie_id: null, mot_cle_id: null });
  assert.deepEqual(tous('SELECT id FROM cible_defense_generique ORDER BY id').map((g) => g.id), ['arme-physique', 'controle-mentale', 'magie', 'maladie', 'toutes-les-alterations-detats']);
});

// --- la clé recalculée ---------------------------------------------------------------------------------------------------------------------------

test('R406 : les écritures de la source que la décision range sur un état ou un type de dégâts prennent l\'identifiant de leur destination', () => {
  const attendu = {
    'Pétrification': 'petrifie', 'Pétrifié': 'petrifie', 'Enragée': 'enrage', 'Enragé': 'enrage', 'Paralysie Paralysie': 'paralysie', 'Temps/Espace': 'espace-temps',
    'Espace/Temps': 'espace-temps', 'Son': 'sonore', 'Contrôle mentale': 'controle-mentale', 'Maladie': 'maladie', 'Acide': 'acide', 'Magie': 'magie',
    'Arme physique': 'arme-physique', 'Toutes les altérations d’états': 'toutes-les-alterations-detats',
  };
  for (const [cible, cle] of Object.entries(attendu)) assert.equal(cleDeCible(cible), cle, cible);
});

test('la clé de chaque altération d\'état et de chaque type de dégâts écrit par son nom est son identifiant (sinon une écriture de la source serait refusée)', () => {
  // les slugs figés qui diffèrent du nom (Agrippé : aggripe, Folie de Guerre : folle-de-guerre) ont leur écriture dans CLES_DE_CIBLE
  const ecarts = tous('SELECT id, nom FROM etat ORDER BY ordre')
    .filter((e) => cleDeCible(e.nom) !== e.id.slice(PREFIXE.length))
    .map((e) => `${e.nom} -> ${cleDeCible(e.nom)} (attendu ${e.id.slice(PREFIXE.length)})`);
  assert.deepEqual(ecarts, [], 'une altération d\'état dont le slug diffère de son nom : ajouter son écriture à CLES_DE_CIBLE');
  for (const cle of Object.values(CLES_DE_CIBLE)) {
    const existe = lire.prepare('SELECT 1 FROM type_degats WHERE id = ? UNION ALL SELECT 1 FROM etat WHERE id = ?').get(cle, PREFIXE + cle);
    assert.ok(existe, `CLES_DE_CIBLE : « ${cle} » n'est ni un type de dégâts ni une altération d'état`);
  }
});

test('le service refait monstre_defense avec ces clés : une rubrique qui écrit « Paralysie Paralysie » ou « Pétrification » donne la clé de l\'état', () => {
  const v = valeursDeLaCarte([{ rubrique: 'immunite', rang: 1, titre: null, texte: 'Poison, Paralysie Paralysie, Pétrification, Estoc, Acide' }]);
  assert.deepEqual(v.defenses.map((d) => d.cible_cle), ['poison', 'paralysie', 'petrifie', 'estoc', 'acide']);
});

// --- les déclencheurs (une copie de la base : les écritures s'annulent) --------------------------------------------------------------------------

const chemin = fichierTemporaire('maverick.db', 'cles-de-cible');
copyFileSync(cheminBase({ sansExemples: false }), chemin);
const base = new DatabaseSync(chemin);
after(() => base.close());
function essai(corps) {
  base.exec('SAVEPOINT essai');
  try {
    return corps();
  } finally {
    base.exec('ROLLBACK TO essai; RELEASE essai');
  }
}
const un = (sql, ...p) => base.prepare(sql).get(...p);
const monstre = () => un('SELECT id FROM monstre ORDER BY id LIMIT 1').id;
const poser = (cle, rang = 9000) => base.prepare("INSERT INTO monstre_defense (monstre_id, sens, rang, cible, cible_cle, origine, source_ref) VALUES (?, 'immunite', ?, 'Essai', ?, 'monstres', 'essai')").run(monstre(), rang, cle);

test('R406 : une défense accepte un type de dégâts, une altération d\'état et une cible générique ; toute autre clé est refusée', () => {
  const etat = un('SELECT id FROM etat ORDER BY ordre LIMIT 1').id.slice(PREFIXE.length);
  for (const cle of [un('SELECT id FROM type_degats ORDER BY id LIMIT 1').id, etat, un('SELECT id FROM cible_defense_generique ORDER BY id LIMIT 1').id]) {
    essai(() => poser(cle));
  }
  for (const cle of ['petrification', 'controle-mental', 'inconnue', '']) {
    assert.throws(() => essai(() => poser(cle)), MESSAGE, cle);
  }
});

test('R406 : changer la clé d\'une défense vers une valeur hors vocabulaire est refusé, vers une valeur du vocabulaire accepté', () => {
  const d = un('SELECT monstre_id, sens, rang FROM monstre_defense ORDER BY monstre_id, sens, rang LIMIT 1');
  const maj = (cle) => base.prepare('UPDATE monstre_defense SET cible_cle = ? WHERE monstre_id = ? AND sens = ? AND rang = ?').run(cle, d.monstre_id, d.sens, d.rang);
  essai(() => maj('acide'));
  assert.throws(() => essai(() => maj('petrification')), MESSAGE);
});

test('R406 : une altération d\'état, un type de dégâts ou une cible générique que cite une défense ne se retire pas ; sans défense, oui', () => {
  const retirer = (sql, ...p) => base.prepare(sql).run(...p);
  essai(() => {
    // une altération d'état d'essai, que rien d'autre ne cite (les états du jeu ont des stades, des paliers… qui la citent par clé étrangère)
    base.prepare(`INSERT INTO etat (id, nom, ordre, type, type_brut, origine, source_ref) VALUES (?, 'Essai', (SELECT max(ordre) + 1 FROM etat), 'physique', 'Physique', 'annexes', 'essai')`).run(`${PREFIXE}essai-garde`);
    poser('essai-garde', 9001);
    assert.throws(() => retirer('DELETE FROM etat WHERE id = ?', `${PREFIXE}essai-garde`), MESSAGE);
    retirer("DELETE FROM monstre_defense WHERE cible_cle = 'essai-garde'");
    retirer('DELETE FROM etat WHERE id = ?', `${PREFIXE}essai-garde`); // plus aucune défense : le déclencheur laisse faire
  });
  essai(() => {
    poser('acide', 9002);
    assert.throws(() => retirer("DELETE FROM type_degats WHERE id = 'acide'"), MESSAGE);
    retirer("DELETE FROM monstre_defense WHERE cible_cle = 'acide' AND rang = 9002");
    if (!un("SELECT 1 FROM monstre_defense WHERE cible_cle = 'acide'")) retirer("DELETE FROM type_degats WHERE id = 'acide'");
  });
  essai(() => {
    poser('magie', 9003);
    assert.throws(() => retirer("DELETE FROM cible_defense_generique WHERE id = 'magie'"), MESSAGE);
  });
});

test('0173 : le refus des déclencheurs est dit en français par le service (GARDES_DE_LA_BASE), pas en identifiant brut', () => {
  const brut = MESSAGE.source;
  assert.ok(readFileSync(join(racine, 'data', 'migrations', '0173-cles-de-cible-des-defenses.sql'), 'utf8').includes(`RAISE(ABORT, '${brut}')`));
  assert.ok(Object.hasOwn(GARDES_DE_LA_BASE, brut), 'la garde est connue du service (refus 422)');
  assert.equal(messageSqlite(new Error(brut)), GARDES_DE_LA_BASE[brut]);
  assert.match(GARDES_DE_LA_BASE[brut], /[a-zé]+ [a-zé]+ [a-zé]+/, 'une phrase, pas un identifiant');
});

test('0173 : les vérifications des déclencheurs sont des recherches par clé (EXPLAIN QUERY PLAN), jamais un parcours', () => {
  const plan = (sql) => base.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((l) => l.detail);
  for (const [ou, sql] of [
    ['type_degats par id', 'SELECT 1 FROM type_degats t WHERE t.id = ?'],
    ['etat par id (préfixe || clé)', `SELECT 1 FROM etat e WHERE e.id = '${PREFIXE}' || ?`],
    ['cible_defense_generique par id', 'SELECT 1 FROM cible_defense_generique g WHERE g.id = ?'],
    ['retrait d\'un état, d\'un type ou d\'une cible : les défenses qui la citent', 'SELECT 1 FROM monstre_defense d WHERE d.cible_cle = ?'],
  ]) {
    const detail = plan(sql);
    assert.ok(detail.length > 0 && detail.every((d) => /^SEARCH /.test(d)), `${ou} : ${detail.join(' | ')}`);
  }
});

// --- l'adaptateur du rejeu -----------------------------------------------------------------------------------------------------------------------

test('R406 : un lot noté avant la 0173 est lu avec les clés d\'aujourd\'hui (avant et apres de monstre_defense) ; le reste est inchangé', () => {
  const adapte = ancienneCleDeCibleDeDefense();
  const cle = JSON.stringify({ monstre_id: 'm', sens: 'immunite', rang: 1 });
  const ligne = (avant, apres) => ({ table_nom: 'monstre_defense', cle, operation: 'modifier', avant: avant && JSON.stringify(avant), apres: apres && JSON.stringify(apres) });
  const sortie = adapte(ligne({ cible_cle: 'petrification' }, { cible_cle: 'son' }));
  assert.deepEqual([JSON.parse(sortie.avant), JSON.parse(sortie.apres)], [{ cible_cle: 'petrifie' }, { cible_cle: 'sonore' }]);
  for (const [ancienne, nouvelle] of [['enragee', 'enrage'], ['paralysie-paralysie', 'paralysie'], ['temps-espace', 'espace-temps'], ['son', 'sonore']]) {
    assert.equal(JSON.parse(adapte(ligne(null, { ...{ rang: 1 }, cible_cle: ancienne })).apres).cible_cle, nouvelle);
  }
  const intacte = ligne({ cible_cle: 'maladie', cible: 'Maladie' }, { cible_cle: 'petrifie' });
  assert.equal(adapte(intacte), intacte, 'une clé d\'aujourd\'hui ne bouge pas : la même ligne est rendue');
  const autre = { table_nom: 'monstre_rubrique', cle, avant: JSON.stringify({ cible_cle: 'petrification' }), apres: null };
  assert.equal(adapte(autre), autre);
  const enConflit = { ...ligne({ cible_cle: 'son' }, null), conflit: 'déjà' };
  assert.equal(adapte(enConflit), enConflit);
});

// --- la migration 0173 sur une base à l'état 0172 ------------------------------------------------------------------------------------------------

const MIGRATION = readFileSync(join(racine, 'data', 'migrations', '0173-cles-de-cible-des-defenses.sql'), 'utf8');
/** Une base minimale à l'état 0172 : type_degats sans acide, etat, monstre_defense sans déclencheur, les clés étrangères suspendues comme le fait qui applique la migration. */
function base0172({ etats }) {
  const db = new DatabaseSync(':memory:');
  db.exec(`PRAGMA foreign_keys = OFF;
    CREATE TABLE mot_cle (id INTEGER PRIMARY KEY);
    CREATE TABLE magie (id TEXT PRIMARY KEY);
    CREATE TABLE type_degats (
      id TEXT NOT NULL PRIMARY KEY CHECK (id IN ('taille', 'estoc', 'frappe', 'physique', 'sonore', 'feu', 'eau', 'glace', 'foudre', 'lumiere', 'arcane', 'sang', 'terre', 'ombre',
                                                 'corruption', 'espace-temps', 'vide', 'vent', 'necromancie')),
      mot_cle_id INTEGER REFERENCES mot_cle(id), magie_id TEXT REFERENCES magie(id)) STRICT;
    CREATE TABLE etat (id TEXT NOT NULL PRIMARY KEY, nom TEXT NOT NULL) STRICT;
    CREATE TABLE monstre_defense (monstre_id TEXT NOT NULL, sens TEXT NOT NULL, rang INTEGER NOT NULL, cible TEXT NOT NULL, cible_cle TEXT NOT NULL,
      PRIMARY KEY (monstre_id, sens, rang)) STRICT, WITHOUT ROWID;`);
  for (const [t, magie] of [['taille', null], ['feu', 'magies/magie-du-feu'], ['espace-temps', 'magies/magie-de-lespace-temps'], ['sonore', null]]) {
    db.prepare('INSERT INTO type_degats (id, magie_id) VALUES (?, ?)').run(t, magie);
  }
  for (const e of etats) db.prepare('INSERT INTO etat (id, nom) VALUES (?, ?)').run(PREFIXE + e, e);
  const defense = db.prepare("INSERT INTO monstre_defense (monstre_id, sens, rang, cible, cible_cle) VALUES ('m', 'resistance', ?, 'x', ?)");
  ['petrification', 'enragee', 'paralysie-paralysie', 'temps-espace', 'son', 'controle-mentale', 'maladie', 'acide', 'magie', 'feu', 'poison', 'espace-temps'].forEach((c, i) => defense.run(i + 1, c));
  return db;
}
const ETATS_0172 = ['petrifie', 'enrage', 'paralysie', 'poison'];

test('0173 : la migration réécrit les clés rangées par R406, ouvre type_degats à l\'acide et pose les déclencheurs (garde à 0 écart)', () => {
  const db = base0172({ etats: ETATS_0172 });
  try {
    db.exec(MIGRATION);
    assert.deepEqual(db.prepare('SELECT cible_cle FROM monstre_defense ORDER BY rang').all().map((l) => l.cible_cle),
      ['petrifie', 'enrage', 'paralysie', 'espace-temps', 'sonore', 'controle-mentale', 'maladie', 'acide', 'magie', 'feu', 'poison', 'espace-temps']);
    assert.equal(db.prepare("SELECT count(*) AS n FROM type_degats WHERE id = 'acide'").get().n, 1);
    assert.equal(db.prepare('SELECT count(*) AS n FROM cible_defense_generique').get().n, 5);
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'trigger' AND (name LIKE '%de_defense_retrait' OR name LIKE 'monstre_defense_cible_%')").get().n, 5);
    assert.throws(() => db.exec("INSERT INTO monstre_defense VALUES ('m', 'resistance', 99, 'x', 'inconnue')"), MESSAGE);
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'garde_0173'").get().n, 0, 'la table de garde est retirée');
  } finally {
    db.close();
  }
});

test('0173 : une clé sans cible (ici un état absent) arrête la migration, sans rien écrire (garde)', () => {
  const db = base0172({ etats: ETATS_0172.filter((e) => e !== 'paralysie') });
  try {
    db.exec('BEGIN');
    assert.throws(() => db.exec(MIGRATION), /CHECK constraint failed/);
    db.exec('ROLLBACK');
    assert.deepEqual(db.prepare("SELECT cible_cle FROM monstre_defense WHERE rang IN (1, 3)").all().map((l) => l.cible_cle), ['petrification', 'paralysie-paralysie'], 'rien n\'est écrit');
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'cible_defense_generique'").get().n, 0);
  } finally {
    db.close();
  }
});
