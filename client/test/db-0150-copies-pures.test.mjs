// Migrations 0150 et 0151 (chantier 4 de la correction de la base, 2026-12-14 : relecture du 2026-12-14, constats B1, B10, C9, C10, D2, D9, E4, E8) : des colonnes
// copiées (la valeur se lit à l'identique ailleurs) ne sont plus stockées. Structure seule : la migration déplace ce qui est déjà dans la base (ordre de la carte,
// tranches du butin, test d'artisanat par genre). Le test défait la structure (la base d'import porte déjà les migrations : colonnes ajoutées de nouveau et
// remplies par le calcul que la migration remplace), rejoue les deux migrations dans une transaction annulée, et prouve que la base d'après est celle d'aujourd'hui :
// mêmes lignes, mêmes colonnes, même structure. Un écart dans une copie arrête la migration sans rien écrire.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { COLONNES_DE_CONTENU_RETIREES, TABLES_DE_REGLES } from '../src/lib/tables-de-la-base.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = trouverRacine();
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');
const lire = (nom) => readFileSync(join(racine, 'data', 'migrations', nom), 'utf8');
const M0150 = lire('0150-copies-pures-b-c-d.sql');
const M0151 = lire('0151-copies-pures-e.sql');

const chemin = fichierTemporaire('maverick.db', 'copies-pures');
copyFileSync(cheminDImport(), chemin);
const base = new DatabaseSync(chemin, { enableForeignKeyConstraints: false }); // comme le service : clés étrangères suspendues
after(() => base.close());

const TOUCHEES = ['magie', 'competence', 'caracteristique', 'race_classe', 'race_magie', 'ethnie_resistance', 'monstre_butin', 'monstre_butin_tranche',
  'creature_bonus_npm', 'creature_caracteristique', 'monstre_caracteristique', 'accessoire_effet', 'accessoire_effet_cible', 'materiau_armure', 'ingredient_alchimie',
  'recette', 'recette_genre_test'];

/** Les lignes d'une table (toutes ses colonnes, dans l'ordre des colonnes), triées : un WITHOUT ROWID n'a pas d'ordre d'insertion. */
function lignes(db, table) {
  const colonnes = db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map((c) => c.name);
  if (!colonnes.length) return []; // la table n'existe pas (encore)
  return db.prepare(`SELECT ${colonnes.map((c) => `quote("${c}")`).join(" || char(31) || ")} AS r FROM "${table}"`).all().map((l) => l.r).sort();
}
const empreinte = (db, table) => ({ lignes: lignes(db, table).length, hachage: createHash('sha256').update(lignes(db, table).join('\n')).digest('hex') });
const structure = (db) => Object.fromEntries(TOUCHEES.map((t) => [t, {
  colonnes: db.prepare(`SELECT name, type, "notnull", pk FROM pragma_table_info('${t}')`).all().map((c) => `${c.name} ${c.type} ${c.notnull} ${c.pk}`),
  index: db.prepare(`SELECT name, "unique", partial FROM pragma_index_list('${t}') ORDER BY name`).all().map((i) => `${i.name} ${i.unique} ${i.partial}`),
  cles: db.prepare(`SELECT "table", "from", "to" FROM pragma_foreign_key_list('${t}') ORDER BY id, seq`).all().map((f) => `${f.from}>${f.table}.${f.to}`),
}]));
const DECLENCHEURS = ['ingredient_alchimie_majeur_ajout', 'ingredient_alchimie_majeur_maj', 'ressource_section_majeur',
  'materiau_armure_type_ajout', 'materiau_armure_type_maj', 'materiau_type_armure'];
const declencheurs = (db) => Object.fromEntries(db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name").all().map((v) => [v.name, v.sql]));
// v_personnage_controle est recréée par les migrations 0152 et 0153 (texte d'aujourd'hui) : rejouée après la 0151, la base garde son texte d'alors, que ce test ne compare pas
const vues = (db) => Object.fromEntries(db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'view' AND name <> 'v_personnage_controle'").all().map((v) => [v.name, v.sql]));
const tout = (db) => Object.fromEntries(TOUCHEES.map((t) => [t, empreinte(db, t)]));

let vuePageEntite = null;
let vueMagieInnee = null;
let vueCelluleDerivee = null;
let vuesDesIngredients = []; // v_affinite et v_ingredient_alchimie (0176, postérieure)
const remettreLaVuePageEntite = (db) => {
  // la colonne de la 0162 et son index, avec les rangs que race_magie_onglet (refaite par versLAvant) a gardés
  db.exec(`ALTER TABLE race_magie ADD COLUMN rang_onglet INTEGER CHECK (rang_onglet IS NULL OR (rang_onglet >= 1 AND accessible = 1));
    UPDATE race_magie SET rang_onglet = (SELECT o.rang FROM race_magie_onglet o WHERE o.race_id = race_magie.race_id AND o.magie_id = race_magie.magie_id);
    CREATE UNIQUE INDEX race_magie_rang_onglet ON race_magie (race_id, rang_onglet) WHERE rang_onglet IS NOT NULL`);
  if (vuePageEntite) db.exec(vuePageEntite);
  if (vueMagieInnee) db.exec(vueMagieInnee);
  if (vueCelluleDerivee) db.exec(vueCelluleDerivee);
  // la 0176 : le type et l'affinité écrits d'un ingrédient ne sont plus stockés (v_ingredient_alchimie les rend)
  if (vuesDesIngredients.length) {
    // (v_personnage_controle, au texte d'alors, cite des tables retirées depuis : retirée le temps du DROP COLUMN, qui relit tout le schéma, puis remise telle quelle)
    const controle = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_personnage_controle'").get()?.sql;
    if (controle) db.exec('DROP VIEW v_personnage_controle');
    db.exec('ALTER TABLE ingredient_alchimie DROP COLUMN type_brut; ALTER TABLE ingredient_alchimie DROP COLUMN affinite_brut');
    if (controle) db.exec(controle);
    for (const sql of vuesDesIngredients) db.exec(sql);
  }
};

/**
 * La base d'avant 0150 : les colonnes retirées reviennent (sans contrainte), remplies par le calcul que la migration remplace ; les tables et la colonne
 * ajoutées s'en vont. Les contraintes de la base d'aujourd'hui sont suspendues pour cet écrit.
 */
function versLAvant(db) {
  db.exec('PRAGMA ignore_check_constraints = ON');
  // la vue v_page_entite (0157, postérieure) lit les tables que cette remise en l'état refait : retirée ici, remise par `remettreLaVuePageEntite` avant de comparer les vues
  vuePageEntite = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_page_entite'").get()?.sql ?? null;
  if (vuePageEntite) db.exec('DROP VIEW v_page_entite');
  // de même v_race_magie_innee (0162, postérieure : elle lit race_magie, que la 0150 refait) (que lit v_personnage_controle, que la 0150 retire d'abord)
  vueMagieInnee = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_race_magie_innee'").get()?.sql ?? null;
  if (vueMagieInnee) {
    db.exec('DROP VIEW v_personnage_controle'); // la 0150 la retire d'abord, puis la recrée à son texte d'alors : un remplaçant sans lecture suffit ici
    db.exec('CREATE VIEW v_personnage_controle AS SELECT 1 AS personnage_id');
    db.exec('DROP VIEW v_race_magie_innee');
  }
  // de même v_race_don_tableau_cellule (0166, postérieure : elle lit ethnie_resistance, que la 0150 refait)
  vueCelluleDerivee = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_race_don_tableau_cellule'").get()?.sql ?? null;
  if (vueCelluleDerivee) db.exec('DROP VIEW v_race_don_tableau_cellule');
  // de même v_affinite et v_ingredient_alchimie (0176, postérieure) : le type et l'affinité écrits d'un ingrédient, que la 0151 recopie, reviennent en colonnes
  vuesDesIngredients = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name IN ('v_affinite', 'v_ingredient_alchimie') ORDER BY name").all().map((v) => v.sql);
  if (vuesDesIngredients.length) {
    db.exec(`ALTER TABLE ingredient_alchimie ADD COLUMN type_brut TEXT; ALTER TABLE ingredient_alchimie ADD COLUMN affinite_brut TEXT;
      UPDATE ingredient_alchimie SET type_brut = (SELECT v.type_brut FROM v_ingredient_alchimie v WHERE v.ressource_id = ingredient_alchimie.ressource_id),
                                     affinite_brut = (SELECT v.affinite_brut FROM v_ingredient_alchimie v WHERE v.ressource_id = ingredient_alchimie.ressource_id);
      DROP VIEW v_ingredient_alchimie; DROP VIEW v_affinite`);
  }
  for (const t of DECLENCHEURS) db.exec(`DROP TRIGGER IF EXISTS ${t}`); // 0151 : les gardes qui redisent les deux CHECK retirés
  const carte = db.prepare('SELECT id, ordre_carte FROM caracteristique').all();
  db.exec('DROP INDEX caracteristique_ordre_carte');
  db.exec('ALTER TABLE caracteristique DROP COLUMN ordre_carte');
  db.exec('DROP INDEX monstre_butin_tranche_fk');
  db.exec(`ALTER TABLE monstre_butin ADD COLUMN score_min INTEGER; ALTER TABLE monstre_butin ADD COLUMN score_max INTEGER; ALTER TABLE monstre_butin ADD COLUMN score_brut TEXT;
    UPDATE monstre_butin SET score_min = (SELECT score_min FROM monstre_butin_tranche t WHERE t.rang = monstre_butin.rang),
                             score_max = (SELECT score_max FROM monstre_butin_tranche t WHERE t.rang = monstre_butin.rang);
    UPDATE monstre_butin SET score_brut = score_min || '-' || score_max;
    DROP TABLE monstre_butin_tranche`);
  for (const t of ['creature_caracteristique', 'monstre_caracteristique']) {
    db.exec(`ALTER TABLE ${t} ADD COLUMN rang INTEGER`);
    for (const c of carte) db.prepare(`UPDATE ${t} SET rang = ? WHERE caracteristique_id = ?`).run(c.ordre_carte, c.id);
  }
  db.exec(`ALTER TABLE magie ADD COLUMN mot_cle_id INTEGER; UPDATE magie SET mot_cle_id = (SELECT mot_cle_id FROM page WHERE page.id = magie.id);
    CREATE UNIQUE INDEX magie_mot_cle ON magie (mot_cle_id) WHERE mot_cle_id IS NOT NULL;
    ALTER TABLE competence ADD COLUMN libelle_fiche TEXT;
    UPDATE competence SET libelle_fiche = nom || ' (' || (SELECT lettre FROM caracteristique k WHERE k.id = competence.caracteristique_id) || ')';
    ALTER TABLE race_classe ADD COLUMN valeur_brut TEXT; UPDATE race_classe SET valeur_brut = CAST(accessible AS TEXT);
    ALTER TABLE race_magie ADD COLUMN valeur_brut TEXT; UPDATE race_magie SET valeur_brut = CAST(accessible AS TEXT);
    -- race_magie_onglet (retirée par la 0162 : sa liste est race_magie.rang_onglet) revient telle que la 0150 la trouvait, avec sa copie du nom
    CREATE TABLE race_magie_onglet (race_id TEXT NOT NULL, magie_id TEXT NOT NULL, rang INTEGER NOT NULL, origine TEXT NOT NULL, source_ref TEXT NOT NULL, nom_brut TEXT,
      PRIMARY KEY (race_id, magie_id)) STRICT, WITHOUT ROWID;
    INSERT INTO race_magie_onglet SELECT race_id, magie_id, rang_onglet, origine, source_ref, (SELECT nom FROM magie WHERE magie.id = race_magie.magie_id) FROM race_magie WHERE rang_onglet IS NOT NULL;
    -- et race_magie perd sa colonne rang_onglet (la 0150 refait la table sans elle) : elle revient après les migrations (remettreLaVuePageEntite)
    DROP INDEX race_magie_rang_onglet; ALTER TABLE race_magie DROP COLUMN rang_onglet;
    ALTER TABLE ethnie_resistance ADD COLUMN cible_type TEXT;
    UPDATE ethnie_resistance SET cible_type = CASE WHEN cible_magie_id IS NOT NULL THEN 'magie' ELSE 'etat' END;
    UPDATE ethnie_resistance SET cible_brut = (SELECT nom FROM magie WHERE magie.id = ethnie_resistance.cible_magie_id) WHERE cible_magie_id IS NOT NULL;
    ALTER TABLE creature_bonus_npm ADD COLUMN texte_brut TEXT;
    UPDATE creature_bonus_npm SET texte_brut = '+' || increment || ' ' || cible_brut || ' au niveau ' || niveau_magique || ' magique'`);
  db.exec(`ALTER TABLE accessoire_effet ADD COLUMN caracteristique_id TEXT; ALTER TABLE accessoire_effet ADD COLUMN bonus_cible TEXT; ALTER TABLE accessoire_effet ADD COLUMN bonus_valeur INTEGER;
    UPDATE accessoire_effet SET caracteristique_id = (SELECT cible_id FROM accessoire_effet_cible c WHERE c.effet_id = accessoire_effet.id AND c.cible IN ('caracteristique', 'competence'));
    UPDATE accessoire_effet SET bonus_valeur = (SELECT valeur FROM accessoire_effet_cible c WHERE c.effet_id = accessoire_effet.id AND c.rang = 1 AND c.cible IN ('sante', 'chakra', 'barriere', 'initiative', 'vitesse')),
      bonus_cible = (SELECT CASE cible WHEN 'sante' THEN 'Santé' WHEN 'barriere' THEN 'Barrière' WHEN 'chakra' THEN 'Chakra' WHEN 'initiative' THEN 'Initiative' ELSE 'Vitesse' END
                     FROM accessoire_effet_cible c WHERE c.effet_id = accessoire_effet.id AND c.rang = 1 AND c.cible IN ('sante', 'chakra', 'barriere', 'initiative', 'vitesse'));
    ALTER TABLE materiau_armure ADD COLUMN type TEXT; ALTER TABLE materiau_armure ADD COLUMN ordre INTEGER;
    UPDATE materiau_armure SET type = (SELECT type FROM materiau t WHERE t.ressource_id = materiau_armure.ressource_id),
                               ordre = (SELECT ordre FROM ressource r WHERE r.id = materiau_armure.ressource_id);
    ALTER TABLE ingredient_alchimie ADD COLUMN categorie TEXT;
    UPDATE ingredient_alchimie SET categorie = (SELECT lower(section) FROM ressource r WHERE r.id = ingredient_alchimie.ressource_id);
    ALTER TABLE recette ADD COLUMN test_brut TEXT; ALTER TABLE recette ADD COLUMN test_carac_1_id TEXT; ALTER TABLE recette ADD COLUMN test_carac_2_id TEXT;
    UPDATE recette SET test_brut = (SELECT test_brut FROM recette_genre_test g WHERE g.genre = recette.genre),
                       test_carac_1_id = (SELECT test_carac_1_id FROM recette_genre_test g WHERE g.genre = recette.genre),
                       test_carac_2_id = (SELECT test_carac_2_id FROM recette_genre_test g WHERE g.genre = recette.genre);
    DROP TABLE recette_genre_test`);
  db.exec('PRAGMA ignore_check_constraints = OFF');
}

/** Dans une transaction annulée : la base d'avant, puis `corps`. */
function avantLesMigrations(corps) {
  base.exec('BEGIN');
  try {
    versLAvant(base);
    // les trois vues que la 0150 retire d'abord puis recrée (retirées depuis par la 0186 : sans lecteur)
    base.exec(`CREATE VIEW v_competence AS SELECT 1 AS id; CREATE VIEW v_race_classe_accessible AS SELECT 1 AS race_id; CREATE VIEW v_race_magie_accessible AS SELECT 1 AS race_id`);
    corps();
  } finally {
    base.exec('ROLLBACK');
  }
}

test('0150/0151 : data/schema.sql n\'a plus les colonnes copiées et porte les tables et la colonne qui les remplacent ; user_version 151 ou plus', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(SCHEMA);
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 151);
    const colonnes = (t) => db.prepare(`SELECT name FROM pragma_table_info('${t}')`).all().map((c) => c.name);
    const retirees = { ...COLONNES_DE_CONTENU_RETIREES };
    for (const t of ['dieu', 'invocation', 'classe']) delete retirees[t]; // 0144
    for (const [table, cols] of Object.entries(retirees)) for (const c of cols) assert.ok(!colonnes(table).includes(c), `${table}.${c} retirée`);
    // ce qui reste, parce qu'une écriture d'origine diffère ou que le moteur la lit
    for (const [table, c] of [['ethnie', 'race_brut'], ['ethnie_resistance', 'cible_brut'], ['capacite', 'type_brut'], ['classe_annexe_entree', 'type_brut'],
      ['accessoire_effet', 'niveau_brut'], ['accessoire_effet', 'prix_brut'], ['potion', 'rang'], ['armure', 'type'], ['creature', 'fpvsia_brut']]) {
      assert.ok(colonnes(table).includes(c), `${table}.${c} reste`);
    }
    assert.ok(colonnes('caracteristique').includes('ordre_carte'));
    assert.deepEqual(colonnes('monstre_butin_tranche'), ['rang', 'score_min', 'score_max']);
    assert.deepEqual(colonnes('recette_genre_test'), ['genre', 'test_brut', 'test_carac_1_id', 'test_carac_2_id']);
    for (const t of ['monstre_butin_tranche', 'recette_genre_test']) assert.ok(TABLES_DE_REGLES.includes(t), `${t} classée dans les règles`);
  } finally {
    db.close();
  }
});

test('0150/0151 : rejouées sur la base d\'import (structure d\'avant refaite), elles rendent la base d\'aujourd\'hui : mêmes lignes, même structure, mêmes vues, base saine', () => {
  const cible = { lignes: tout(base), structure: structure(base), vues: vues(base), declencheurs: declencheurs(base) };
  assert.ok(cible.lignes.monstre_butin.lignes > 0 && cible.lignes.race_classe.lignes > 0 && cible.lignes.magie.lignes > 0, 'une vraie base');
  avantLesMigrations(() => {
    assert.notDeepEqual(structure(base), cible.structure, 'la base d\'avant a une autre structure');
    base.exec(M0150);
    base.exec(M0151);
    base.exec('DROP VIEW v_competence; DROP VIEW v_race_classe_accessible; DROP VIEW v_race_magie_accessible'); // la 0186 les retire
    remettreLaVuePageEntite(base);
    assert.deepEqual(structure(base), cible.structure);
    assert.deepEqual(tout(base), cible.lignes);
    assert.deepEqual(vues(base), cible.vues, 'les vues (v_personnage_controle…) au caractère près');
    assert.deepEqual(Object.keys(declencheurs(base)).filter((n) => !/^(ethnie_descriptif|race_don_ethnie|groupe_membre_fiche_d_un_autre|groupe_membre_partage_retire|modification_lot_auteur_nom|utilisateur_garde_le_nom)_/.test(n)), [...DECLENCHEURS].sort(), // (sans les gardes des 0166, 0188, 0191 et 0193, postérieures)
       'les six déclencheurs de garde, et aucun autre');
    assert.deepEqual(declencheurs(base), cible.declencheurs, 'les déclencheurs au caractère près');
    assert.deepEqual(base.prepare('PRAGMA foreign_key_check').all(), []);
    assert.deepEqual(base.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check), ['ok']);
    assert.equal(base.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'garde\\_%' ESCAPE '\\' OR name LIKE 'controle\\_015%' ESCAPE '\\'").get().n, 0, 'ni garde ni vue de contrôle');
  });
  assert.deepEqual(tout(base), cible.lignes, 'la transaction annulée ne laisse rien');
});

test('0150 : l\'ordre de la carte vient des rangs d\'avant (un par caractéristique, le même dans les deux tables) ; la tranche du butin, des lignes d\'avant', () => {
  avantLesMigrations(() => {
    const rangs = base.prepare(`SELECT caracteristique_id, rang FROM creature_caracteristique UNION SELECT caracteristique_id, rang FROM monstre_caracteristique`).all();
    const effectif = base.prepare('SELECT count(*) AS n FROM monstre_butin').get().n;
    const tranches = base.prepare('SELECT rang, min(score_min) AS mn, min(score_max) AS mx FROM monstre_butin GROUP BY rang ORDER BY rang').all();
    base.exec(M0150);
    assert.deepEqual(base.prepare('SELECT id, ordre_carte FROM caracteristique WHERE ordre_carte IS NOT NULL ORDER BY id').all().map((c) => [c.id, c.ordre_carte]),
      rangs.map((r) => [r.caracteristique_id, r.rang]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    assert.deepEqual(base.prepare('SELECT rang, score_min AS mn, score_max AS mx FROM monstre_butin_tranche ORDER BY rang').all(), tranches);
    assert.equal(base.prepare('SELECT count(*) AS n FROM monstre_butin').get().n, effectif);
    // le même rang, jamais deux caractéristiques ; un rang de 1 à 6
    assert.throws(() => base.exec("UPDATE caracteristique SET ordre_carte = 1 WHERE ordre_carte = 2"), /UNIQUE/);
    assert.throws(() => base.exec("UPDATE caracteristique SET ordre_carte = 7 WHERE ordre_carte = 2"), /CHECK/);
  });
});

test('0150 : la résistance d\'ethnie à une magie n\'a plus de cible_brut, celle d\'une altération d\'état le garde (CHECK) ; une seule des deux cibles', () => {
  avantLesMigrations(() => {
    const etats = base.prepare('SELECT ethnie_id, rang, cible_brut FROM ethnie_resistance WHERE cible_etat_id IS NOT NULL ORDER BY ethnie_id, rang').all();
    base.exec(M0150);
    assert.deepEqual(base.prepare('SELECT ethnie_id, rang, cible_brut FROM ethnie_resistance WHERE cible_etat_id IS NOT NULL ORDER BY ethnie_id, rang').all(), etats);
    assert.equal(base.prepare('SELECT count(*) AS n FROM ethnie_resistance WHERE cible_magie_id IS NOT NULL AND cible_brut IS NOT NULL').get().n, 0);
    const une = base.prepare('SELECT * FROM ethnie_resistance WHERE cible_magie_id IS NOT NULL LIMIT 1').get();
    const etat = base.prepare('SELECT id FROM etat LIMIT 1').get();
    if (une && etat) {
      assert.throws(() => base.prepare('UPDATE ethnie_resistance SET cible_etat_id = ? WHERE ethnie_id = ? AND rang = ?').run(etat.id, une.ethnie_id, une.rang), /CHECK/, 'les deux cibles');
      assert.throws(() => base.prepare("UPDATE ethnie_resistance SET cible_brut = 'x' WHERE ethnie_id = ? AND rang = ?").run(une.ethnie_id, une.rang), /CHECK/, 'cible_brut sur une magie');
    }
  });
});

test('0151 : l\'effet d\'accessoire garde ce que le moteur lit dans accessoire_effet_cible ; le test d\'artisanat est celui du genre', () => {
  avantLesMigrations(() => {
    const cibles = base.prepare('SELECT count(*) AS n FROM accessoire_effet_cible').get().n;
    const genres = base.prepare('SELECT DISTINCT genre, test_brut, test_carac_1_id, test_carac_2_id FROM recette WHERE test_brut IS NOT NULL ORDER BY genre').all();
    base.exec(M0150);
    base.exec(M0151);
    assert.equal(base.prepare('SELECT count(*) AS n FROM accessoire_effet_cible').get().n, cibles, 'aucune cible touchée');
    assert.deepEqual(base.prepare('SELECT genre, test_brut, test_carac_1_id, test_carac_2_id FROM recette_genre_test ORDER BY genre').all(), genres);
    // l'identifiant d'un effet de compétence garde son niveau (CHECK) ; celui d'une caractéristique n'a plus de caractéristique à dire
    assert.throws(() => base.exec("UPDATE accessoire_effet SET niveau = 5 WHERE propriete_id = 'competence' AND niveau <> 5"), /CHECK/);
  });
});

test('0150 : la garde arrête la migration, sans rien écrire, au moindre écart d\'une copie (une écriture qui diffère se garde : la colonne reste)', () => {
  const ecarts = [
    ['magie_mot_cle_different_de_la_page', "UPDATE magie SET mot_cle_id = -1 WHERE id = (SELECT min(id) FROM magie)"],
    ['competence_libelle_fiche_different', "UPDATE competence SET libelle_fiche = libelle_fiche || ' ' WHERE id = (SELECT min(id) FROM competence)"],
    ['race_classe_valeur_brut_differente', "UPDATE race_classe SET valeur_brut = '2'"],
    ['race_magie_onglet_nom_brut_different', "UPDATE race_magie_onglet SET nom_brut = nom_brut || ' '"],
    ['ethnie_resistance_magie_cible_brut_differente', "UPDATE ethnie_resistance SET cible_brut = cible_brut || ' ' WHERE cible_magie_id IS NOT NULL"],
    ['monstre_butin_score_brut_different', "UPDATE monstre_butin SET score_brut = '0-0'"],
    ['creature_bonus_npm_texte_brut_different', "UPDATE creature_bonus_npm SET texte_brut = texte_brut || ' '"],
    ['rang_de_carte_deux_par_caracteristique', "UPDATE monstre_caracteristique SET rang = 6 WHERE rang = 1"],
  ];
  for (const [garde, ecart] of ecarts) {
    avantLesMigrations(() => {
      const avant = tout(base);
      base.exec('SAVEPOINT essai');
      base.exec('PRAGMA ignore_check_constraints = ON');
      base.exec(ecart);
      base.exec('PRAGMA ignore_check_constraints = OFF');
      assert.throws(() => base.exec(M0150), /CHECK constraint failed/, garde);
      base.exec('ROLLBACK TO essai');
      assert.deepEqual(tout(base), avant, `${garde} : rien d'écrit`);
      assert.ok(!('monstre_butin_tranche' in Object.fromEntries(base.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => [t.name, 1]))),
        `${garde} : aucune table créée`);
    });
  }
});

test('0151 : la garde arrête la migration au moindre écart (cible d\'attribut ou de caractéristique, type, ordre, catégorie, test par genre)', () => {
  const ecarts = [
    ['effet_attribut_sans_cible', "UPDATE accessoire_effet SET bonus_valeur = bonus_valeur + 1 WHERE bonus_cible IS NOT NULL AND id = (SELECT min(id) FROM accessoire_effet WHERE bonus_cible IS NOT NULL)"],
    ['effet_caracteristique_sans_cible', "UPDATE accessoire_effet SET caracteristique_id = 'x' WHERE caracteristique_id IS NOT NULL AND id = (SELECT min(id) FROM accessoire_effet WHERE caracteristique_id IS NOT NULL)"],
    ['materiau_armure_type_different', "UPDATE materiau_armure SET type = 'Autres' WHERE rowid = (SELECT min(rowid) FROM materiau_armure)"],
    ['materiau_armure_ordre_different', "UPDATE materiau_armure SET ordre = ordre + 100 WHERE rowid = (SELECT min(rowid) FROM materiau_armure)"],
    ['ingredient_alchimie_categorie_differente', "UPDATE ingredient_alchimie SET categorie = 'x' WHERE rowid = (SELECT min(rowid) FROM ingredient_alchimie)"],
    ['ingredient_majeur_hors_amplificateur', "UPDATE ressource SET section = 'Essence' WHERE id = (SELECT min(ressource_id) FROM ingredient_alchimie WHERE majeur = 1)"],
    ['materiau_armure_type_hors_trois', "UPDATE materiau SET type = 'Autres' WHERE ressource_id = (SELECT min(ressource_id) FROM materiau_armure)"],
    ['recette_test_deux_par_genre', "UPDATE recette SET test_brut = test_brut || ' ' WHERE test_brut IS NOT NULL AND rowid = (SELECT min(rowid) FROM recette WHERE test_brut IS NOT NULL)"],
  ];
  for (const [garde, ecart] of ecarts) {
    avantLesMigrations(() => {
      base.exec(M0150);
      const avant = tout(base);
      base.exec('SAVEPOINT essai');
      base.exec('PRAGMA ignore_check_constraints = ON');
      base.exec(ecart);
      base.exec('PRAGMA ignore_check_constraints = OFF');
      assert.throws(() => base.exec(M0151), /CHECK constraint failed/, garde);
      base.exec('ROLLBACK TO essai');
      assert.deepEqual(tout(base), avant, `${garde} : rien d'écrit`);
    });
  }
});

test('0150/0151 : structure seule : aucun littéral de texte hors des noms de garde, aucune écriture hors des gardes et des déplacements de colonnes', () => {
  for (const sql of [M0150, M0151]) {
    const sansCommentaires = sql.replace(/('(?:[^']|'')*')|--[^\n]*/g, (x, litteral) => litteral ?? '');
    for (const instruction of sansCommentaires.split(';').map((i) => i.trim()).filter((i) => /^(INSERT|UPDATE|DELETE)\b/i.test(i))) {
      assert.match(instruction, /^(INSERT INTO (garde_015[01]|\w+__015[01]|monstre_butin_tranche|recette_genre_test)\b|UPDATE caracteristique SET ordre_carte\b)/i, instruction.slice(0, 80));
      if (!/^INSERT INTO garde_/i.test(instruction)) assert.deepEqual(instruction.match(/'(?:[^']|'')*'/g) ?? [], [], `littéral dans ${instruction.slice(0, 60)}`);
    }
  }
});

test('0151 : les déclencheurs de garde redisent les deux CHECK retirés (majeur seulement pour un amplificateur ; type d\'un matériau d\'armure parmi trois) : insertion refusée ou acceptée', () => {
  const MAJEUR = /ingredient_alchimie_majeur_amplificateur/;
  const TYPE = /materiau_armure_type_leger_intermediaire_lourd/;
  const colonnes = (t) => base.prepare(`SELECT name FROM pragma_table_info('${t}')`).all().map((c) => c.name);
  /** Réécrit une ligne de `table` (clé `cle`) avec `change`, dans un point de reprise : la ligne est retirée puis insérée, ce qui essaie le déclencheur d'ajout. */
  const reinserer = (table, cle, change) => {
    const ligne = base.prepare(`SELECT * FROM ${table} WHERE ${cle} = ?`).get(change.ancien);
    delete change.ancien;
    base.exec(`DELETE FROM ${table} WHERE ${cle} = '${ligne[cle]}'`);
    const neuve = { ...ligne, ...change };
    const cols = colonnes(table);
    base.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => neuve[c]));
  };
  const essai = (corps) => { base.exec('SAVEPOINT declencheur'); try { corps(); } finally { base.exec('ROLLBACK TO declencheur; RELEASE declencheur'); } };
  avantLesMigrations(() => {
    base.exec(M0150);
    base.exec(M0151);
    const ingredient = (condition) => base.prepare(`SELECT i.ressource_id AS id FROM ingredient_alchimie i JOIN ressource r ON r.id = i.ressource_id WHERE ${condition} ORDER BY i.ressource_id LIMIT 1`).get()?.id;
    const amplificateur = ingredient("lower(r.section) = 'amplificateur' AND i.majeur = 0");
    const majeur = ingredient("lower(r.section) = 'amplificateur' AND i.majeur = 1");
    const autre = ingredient("lower(r.section) <> 'amplificateur'");
    assert.ok(amplificateur && majeur && autre, 'un amplificateur, un amplificateur majeur et un ingrédient d\'une autre rubrique');

    // ingrédient : l'ajout d'un majeur
    essai(() => assert.throws(() => reinserer('ingredient_alchimie', 'ressource_id', { ancien: autre, majeur: 1 }), MAJEUR, 'un majeur hors amplificateur est refusé à l\'ajout'));
    essai(() => reinserer('ingredient_alchimie', 'ressource_id', { ancien: autre, majeur: 0 })); // accepté : pas majeur
    essai(() => reinserer('ingredient_alchimie', 'ressource_id', { ancien: amplificateur, majeur: 1 })); // accepté : un amplificateur
    // ingrédient : passer au majeur, ou changer de ressource
    essai(() => assert.throws(() => base.prepare('UPDATE ingredient_alchimie SET majeur = 1 WHERE ressource_id = ?').run(autre), MAJEUR));
    essai(() => base.prepare('UPDATE ingredient_alchimie SET majeur = 1 WHERE ressource_id = ?').run(amplificateur));
    essai(() => { // un majeur ne passe pas sur la ressource d'une autre rubrique (sa place est libérée d'abord)
      base.prepare('DELETE FROM ingredient_alchimie WHERE ressource_id = ?').run(autre);
      assert.throws(() => base.prepare('UPDATE ingredient_alchimie SET ressource_id = ? WHERE ressource_id = ?').run(autre, majeur), MAJEUR);
    });
    // la rubrique de la ressource : un ingrédient majeur la garde, un autre peut la quitter, la casse ne compte pas
    essai(() => assert.throws(() => base.prepare("UPDATE ressource SET section = 'Essence' WHERE id = ?").run(majeur), MAJEUR));
    essai(() => base.prepare("UPDATE ressource SET section = 'Essence' WHERE id = ?").run(amplificateur));
    essai(() => base.prepare("UPDATE ressource SET section = upper(section) WHERE id = ?").run(majeur));

    // matériau d'armure : le type se lit sur materiau.type
    const armure = base.prepare('SELECT m.ressource_id AS id, t.type FROM materiau_armure m JOIN materiau t ON t.ressource_id = m.ressource_id ORDER BY m.ressource_id LIMIT 1').get();
    const autres = base.prepare("SELECT ressource_id AS id FROM materiau WHERE type = 'Autres' AND ressource_id NOT IN (SELECT ressource_id FROM materiau_armure) ORDER BY ressource_id LIMIT 1").get()?.id;
    assert.ok(armure && autres, 'un matériau d\'armure et un matériau « Autres » sans fiche d\'armure');
    const fiche = base.prepare('SELECT * FROM materiau_armure WHERE ressource_id = ?').get(armure.id);
    const cols = colonnes('materiau_armure');
    const inserer = (id) => base.prepare(`INSERT INTO materiau_armure (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => (c === 'ressource_id' ? id : fiche[c])));
    essai(() => assert.throws(() => inserer(autres), TYPE, 'une fiche d\'armure sur un matériau « Autres » est refusée'));
    essai(() => { base.exec(`DELETE FROM materiau_armure WHERE ressource_id = '${armure.id}'`); inserer(armure.id); }); // accepté : le type est l'un des trois
    essai(() => assert.throws(() => base.prepare('UPDATE materiau_armure SET ressource_id = ? WHERE ressource_id = ?').run(autres, armure.id), TYPE));
    essai(() => assert.throws(() => base.prepare("UPDATE materiau SET type = 'Autres' WHERE ressource_id = ?").run(armure.id), TYPE, 'le type d\'un matériau qui a une fiche d\'armure ne devient pas « Autres »'));
    essai(() => base.prepare("UPDATE materiau SET type = CASE type WHEN 'Léger' THEN 'Lourd' ELSE 'Léger' END WHERE ressource_id = ?").run(armure.id)); // accepté : un des trois
    essai(() => base.prepare("UPDATE materiau SET type = 'Léger' WHERE ressource_id = ?").run(autres)); // accepté : sans fiche d'armure, « Autres » se quitte librement
  });
});
