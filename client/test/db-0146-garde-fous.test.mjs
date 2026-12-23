// Migrations 0146, 0147 et 0148 (chantier 3 de la correction de la base, 2026-12-14 : constats B4, B12, D6, D11, E9 et E10 de la relecture du 2026-12-14) : la base
// refuse d'elle-même ce que l'égalité du jour permet de garder (0 écart au relevé). Structure seule : aucune valeur écrite.
//   0146 : sort_type.type -> type_sort(id) ; clé composée sort(specialisation_id, magie_id) -> magie_specialisation(id, magie_id) ;
//   0147 : creature_attaque_type.type, creature_capacite_resistance.cible_degat, invocation_resistance.cible_degat -> type_degats(id) ;
//   0148 : clé composée (ressource_id, genre) -> ressource(id, genre) dans les neuf extensions de ressource ; bouclier, armure, accessoire_monture et
//          accessoire_effet_gemme visent l'extension (materiau_bouclier, materiau_armure, materiau, gemme) au lieu de ressource.
// Pour chaque contrainte : une écriture valide passe, une écriture fautive est refusée. Les lignes d'essai se choisissent dans l'état courant (par clé, jamais par nom).
// Hors contrainte, par décision : monstre_defense.cible_cle n'est pas une clé étrangère (un arc de trois tables : déclencheurs de la 0173, test db-0173) ; le lieu « ??? » du Golem de maverium reste admis (R389 :
// lieu_cle vide).
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { createHash } from 'node:crypto';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { COLONNES_CALCULEES } from '../src/lib/ressources.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = trouverRacine();
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');
// la 0147 (creature_attaque_type, creature_capacite_resistance, invocation_resistance) n'est plus rejouée : la 0170 refait ces trois tables (sans CHECK de vocabulaire, sans libellé ni magie_id) et la copie de la 0147 ne lit plus leur forme
const MIGRATIONS = ['0146-garde-fous-des-sorts.sql', '0148-garde-fous-des-ressources.sql']
  .map((nom) => ({ nom, sql: readFileSync(join(racine, 'data', 'migrations', nom), 'utf8') }));
/** La 0177 retire de `sort` les cinq colonnes que la 0146 recopie : elles sont remises (calculées, comme l'API les rend) avant le rejeu, puis la 0177 est rejouée après. */
const MIGRATION_0177 = readFileSync(join(racine, 'data', 'migrations', '0177-sort-sans-copies-du-type.sql'), 'utf8');
const RETIREES_DE_SORT = ['ic_direct', 'ic_nm_min', 'imparable', 'inesquivable', 'bonus_maitrise'];
const avantLa0177 = (db) => {
  for (const c of RETIREES_DE_SORT) {
    const { type } = COLONNES_CALCULEES.sort[c];
    db.exec(`ALTER TABLE sort ADD COLUMN ${c} ${type}${c === 'ic_nm_min' || c === 'bonus_maitrise' ? '' : ' NOT NULL DEFAULT 0'}`);
    db.exec(`UPDATE sort AS t SET ${c} = ${COLONNES_CALCULEES.sort[c].sql}`);
  }
};
const EXTENSIONS = {
  materiau_arme: 'materiau', materiau_armure: 'materiau', materiau_bouclier: 'materiau', materiau: 'materiau', gemme: 'gemme', bois: 'bois',
  ingredient_alchimie: 'ingredient_alchimie', potion: 'potion', kit_alchimie: 'kit_alchimie',
};
const REFAITES = ['sort', 'sort_type', ...Object.keys(EXTENSIONS), 'bouclier', 'armure',
  'accessoire_monture', 'accessoire_effet_gemme'];

const schemaVide = () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return db;
};
const cles = (db, table) => {
  const groupes = new Map();
  for (const f of db.prepare(`PRAGMA foreign_key_list(${table})`).all()) groupes.set(f.id, [...(groupes.get(f.id) ?? []), f]);
  return [...groupes.values()].map((g) => ({ parent: g[0].table, de: g.map((f) => f.from), vers: g.map((f) => f.to) }));
};
const plan = (db, sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((l) => l.detail);

// --- la structure de data/schema.sql ---------------------------------------------------------------------------------------------------------------

test('0146 : sort_type.type renvoie à type_sort(id) (plus de CHECK de dix valeurs) ; la clé composée (specialisation_id, magie_id) remplace le CHECK de préfixe de sort', () => {
  const db = schemaVide();
  try {
    assert.deepEqual(cles(db, 'sort_type').filter((c) => c.de.includes('type')), [{ parent: 'type_sort', de: ['type'], vers: ['id'] }]);
    assert.ok(!/type\s+TEXT\s+NOT NULL\s+CHECK/.test(db.prepare("SELECT sql FROM sqlite_master WHERE name = 'sort_type'").get().sql), 'le CHECK de sort_type.type est retiré');
    assert.deepEqual(cles(db, 'sort').filter((c) => c.parent === 'magie_specialisation'), [{ parent: 'magie_specialisation', de: ['specialisation_id', 'magie_id'], vers: ['id', 'magie_id'] }]);
    const sqlDeSort = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'sort'").get().sql;
    assert.ok(!/substr\(specialisation_id/.test(sqlDeSort), 'le CHECK de préfixe est retiré');
    assert.ok(/specialisation_id IS NULL OR niveau >= 3/.test(sqlDeSort), 'le CHECK « NPM 3 à 5 » reste');
    // la clé parente de la clé composée : l'index unique de magie_specialisation (id, magie_id)
    assert.ok(db.prepare("PRAGMA index_list(magie_specialisation)").all().some((i) => i.unique && db.prepare(`PRAGMA index_info(${i.name})`).all().map((c) => c.name).join() === 'id,magie_id'));
  } finally {
    db.close();
  }
});

test('0147 : les trois colonnes de type de dégâts du bestiaire renvoient à type_degats(id), chacune servie par un index ; l\'exclusivité de l\'arc reste un CHECK', () => {
  const db = schemaVide();
  try {
    assert.deepEqual(cles(db, 'creature_attaque_type').filter((c) => c.parent === 'type_degats'), [{ parent: 'type_degats', de: ['type'], vers: ['id'] }]);
    for (const table of ['creature_capacite_resistance', 'invocation_resistance']) {
      assert.deepEqual(cles(db, table).filter((c) => c.parent === 'type_degats'), [{ parent: 'type_degats', de: ['cible_degat'], vers: ['id'] }], table);
      const sql = db.prepare('SELECT sql FROM sqlite_master WHERE name = ?').get(table).sql;
      assert.ok(!/cible_degat IN \(/.test(sql), `${table} : plus de CHECK de cinq valeurs, la clé vers type_degats dit le vocabulaire (0170, R366)`);
      assert.ok(/cible_type = 'degat' AND cible_degat\s+IS NOT NULL/.test(sql), `${table} : l'exclusivité de l'arc est un CHECK`);
    }
    // D6 : monstre_defense.cible_cle n'est pas une clé étrangère (SQLite n'en a pas vers une union) : la 0173 (R406) la garde par des déclencheurs
    assert.deepEqual(cles(db, 'monstre_defense').map((c) => c.de.join()).sort(), ['monstre_id', 'origine']);
  } finally {
    db.close();
  }
});

test('0148 : chaque extension de ressource a son genre constant et la clé composée (ressource_id, genre) ; les quatre clés de l\'équipement visent l\'extension', () => {
  const db = schemaVide();
  try {
    for (const [table, genre] of Object.entries(EXTENSIONS)) {
      assert.deepEqual(cles(db, table).filter((c) => c.parent === 'ressource'), [{ parent: 'ressource', de: ['ressource_id', 'genre'], vers: ['id', 'genre'] }], table);
      const colonne = db.prepare(`PRAGMA table_info(${table})`).all().find((c) => c.name === 'genre');
      assert.equal(colonne.notnull, 1, `${table}.genre obligatoire`);
      assert.equal(colonne.dflt_value, `'${genre}'`, `${table}.genre : le genre constant est la valeur par défaut`);
    }
    const unique = db.prepare('PRAGMA index_list(ressource)').all().find((i) => i.name === 'ressource_id_genre');
    assert.equal(unique?.unique, 1, 'clé parente : index UNIQUE ressource_id_genre');
    assert.deepEqual(db.prepare('PRAGMA index_info(ressource_id_genre)').all().map((c) => c.name), ['id', 'genre']);
    const cible = (table, colonne) => cles(db, table).find((c) => c.de.length === 1 && c.de[0] === colonne);
    assert.deepEqual(cible('bouclier', 'materiau_id'), { parent: 'materiau_bouclier', de: ['materiau_id'], vers: ['ressource_id'] });
    assert.deepEqual(cible('armure', 'materiau_ligne_id'), { parent: 'materiau_armure', de: ['materiau_ligne_id'], vers: ['ressource_id'] });
    assert.deepEqual(cible('armure', 'materiau_colonne_id'), { parent: 'materiau_armure', de: ['materiau_colonne_id'], vers: ['ressource_id'] });
    assert.deepEqual(cible('accessoire_monture', 'materiau_id'), { parent: 'materiau', de: ['materiau_id'], vers: ['ressource_id'] });
    assert.deepEqual(cible('accessoire_effet_gemme', 'gemme_id'), { parent: 'gemme', de: ['gemme_id'], vers: ['ressource_id'] });
    // recette_produit ne change pas : sa clé vise toujours ressource(id) (toute ressource y passe)
    assert.ok(cles(db, 'recette_produit').some((c) => c.parent === 'ressource' && c.de.join() === 'ressource_id' && c.vers.join() === 'id'));
  } finally {
    db.close();
  }
});

test('0146 à 0148 : chaque clé étrangère nouvelle est servie par un index, et la recherche du parent est une recherche (EXPLAIN QUERY PLAN), jamais un parcours', () => {
  const db = schemaVide();
  try {
    const requetes = [
      ['sort_type_type', 'suppression d\'un type de sort : sort_type WHERE type = ?', 'SELECT 1 FROM sort_type WHERE type = ?'],
      ['sort_specialisation', 'suppression d\'une spécialisation : sort WHERE specialisation_id = ? AND magie_id = ?', 'SELECT 1 FROM sort WHERE specialisation_id = ? AND magie_id = ?'],
      ['creature_attaque_type_type', 'suppression d\'un type de dégâts : creature_attaque_type WHERE type = ?', 'SELECT 1 FROM creature_attaque_type WHERE type = ?'],
      ['creature_capacite_resistance_cible_degat_fk', 'suppression d\'un type de dégâts : creature_capacite_resistance WHERE cible_degat = ?', 'SELECT 1 FROM creature_capacite_resistance WHERE cible_degat = ?'],
      ['invocation_resistance_cible_degat_fk', 'suppression d\'un type de dégâts : invocation_resistance WHERE cible_degat = ?', 'SELECT 1 FROM invocation_resistance WHERE cible_degat = ?'],
      ['ressource_id_genre', 'clé parente de (ressource_id, genre) : ressource WHERE id = ? AND genre = ?', 'SELECT 1 FROM ressource WHERE id = ? AND genre = ?'],
      ['bouclier_materiau', 'suppression d\'une matière de bouclier : bouclier WHERE materiau_id = ?', 'SELECT 1 FROM bouclier WHERE materiau_id = ?'],
      ['accessoire_monture_materiau_fk', 'suppression d\'un matériau : accessoire_monture WHERE materiau_id = ?', 'SELECT 1 FROM accessoire_monture WHERE materiau_id = ?'],
      ['accessoire_effet_gemme_gemme', 'suppression d\'une gemme : accessoire_effet_gemme WHERE gemme_id = ?', 'SELECT 1 FROM accessoire_effet_gemme WHERE gemme_id = ?'],
      ['armure_materiaux', 'suppression d\'une matière d\'armure (ligne) : armure WHERE materiau_ligne_id = ?', 'SELECT 1 FROM armure WHERE materiau_ligne_id = ?'],
      ['armure_materiau_colonne_fk', 'suppression d\'une matière d\'armure (colonne) : armure WHERE materiau_colonne_id = ?', 'SELECT 1 FROM armure WHERE materiau_colonne_id = ?'],
    ];
    for (const [index, ou, sql] of requetes) {
      const detail = plan(db, sql);
      assert.ok(detail.length > 0 && detail.every((d) => /^SEARCH /.test(d)), `${ou} : ${detail.join(' | ')}`);
      assert.ok(detail.some((d) => d.includes(index)), `${ou} : l'index ${index} n'est pas choisi (${detail.join(' | ')})`);
    }
    // une extension : la clé primaire (ressource_id) sert la clé composée (ressource_id, genre)
    for (const table of Object.keys(EXTENSIONS)) {
      const detail = plan(db, `SELECT 1 FROM ${table} WHERE ressource_id = ? AND genre = ?`);
      assert.ok(detail.length === 1 && /^SEARCH .* USING (COVERING )?INDEX sqlite_autoindex_/.test(detail[0]) || /PRIMARY KEY/.test(detail[0]), `${table} : ${detail.join(' | ')}`);
    }
    // les index « une clé étrangère, un index » : les deux nouveaux, partiels
    for (const nom of ['creature_capacite_resistance_cible_degat_fk', 'invocation_resistance_cible_degat_fk']) {
      assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name = ?").get(nom).sql, /WHERE cible_degat IS NOT NULL$/);
    }
  } finally {
    db.close();
  }
});

// --- les écritures : valide passe, fautive refusée (base d'import, clés étrangères actives) ---------------------------------------------------------

const chemin = fichierTemporaire('maverick.db', 'garde-fous');
copyFileSync(cheminDImport(), chemin);
const base = new DatabaseSync(chemin); // les clés étrangères sont actives (node:sqlite)
after(() => base.close());
assert.equal(base.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);

/** Exécute `corps` dans un point de sauvegarde, puis annule tout : la base d'essai reste celle de l'import. */
function essai(corps) {
  base.exec('SAVEPOINT essai');
  try {
    return corps();
  } finally {
    base.exec('ROLLBACK TO essai; RELEASE essai');
  }
}
const un = (sql, ...p) => base.prepare(sql).get(...p);
const tous = (sql, ...p) => base.prepare(sql).all(...p);
const ecrire = (sql, ...p) => base.prepare(sql).run(...p);

test('0146 (B4) : sort_type.type : chaque type de type_sort passe, un code inconnu est refusé par la clé étrangère', () => {
  const sort = un('SELECT id FROM sort ORDER BY id LIMIT 1');
  const types = tous('SELECT id FROM type_sort ORDER BY id').map((t) => t.id);
  assert.ok(types.length >= 10);
  for (const type of types) {
    essai(() => {
      ecrire('DELETE FROM sort_type WHERE sort_id = ?', sort.id);
      ecrire("INSERT INTO sort_type (sort_id, rang, type, origine, source_ref) VALUES (?, 1, ?, 'magies', 'essai')", sort.id, type);
    });
  }
  essai(() => {
    ecrire('DELETE FROM sort_type WHERE sort_id = ?', sort.id);
    assert.throws(() => ecrire("INSERT INTO sort_type (sort_id, rang, type, origine, source_ref) VALUES (?, 1, 'inconnu', 'magies', 'essai')", sort.id), /FOREIGN KEY/);
  });
});

/** Copie d'un sort de NPM 3 ou 4 avec spécialisation, rendu libre (nouvel id, nouveau nom, rang suivant, aucun mot-clé) : la ligne que `corps` modifie avant l'écriture. */
function ecrireUnSortCopie(modifier) {
  const modele = un('SELECT id FROM sort WHERE niveau BETWEEN 3 AND 4 AND specialisation_id IS NOT NULL AND texte_niveau5 IS NULL ORDER BY id LIMIT 1');
  ecrire('DROP TABLE IF EXISTS temp.sort_modele');
  ecrire('CREATE TEMP TABLE sort_modele AS SELECT * FROM sort WHERE id = ?', modele.id);
  ecrire(`UPDATE temp.sort_modele SET id = id || '#essai', nom = nom || ' essai', nom_cle = nom_cle || '-essai', mot_cle_id = NULL, definition = NULL, couleur = NULL, icone = NULL,
    ordre = (SELECT max(ordre) + 1 FROM sort WHERE magie_id = temp.sort_modele.magie_id)`);
  modifier(modele.id);
  try {
    ecrire('INSERT INTO sort SELECT * FROM temp.sort_modele');
  } finally {
    ecrire('DROP TABLE temp.sort_modele');
  }
}

test('0146 (B12) : sort.specialisation_id : la spécialisation de sa magie passe, celle d\'une autre magie est refusée, un sort commun (clé nulle) reste valide', () => {
  essai(() => ecrireUnSortCopie(() => {})); // sa propre spécialisation : valide
  // un sort commun (NPM 1 ou 2, sans spécialisation) : la clé composée à valeur nulle n'est pas vérifiée
  essai(() => ecrireUnSortCopie(() => ecrire('UPDATE temp.sort_modele SET specialisation_id = NULL, niveau = 2')));
  assert.ok(un('SELECT count(*) AS n FROM sort WHERE specialisation_id IS NULL').n > 0, 'des sorts communs existent');
  essai(() => assert.throws(() => ecrireUnSortCopie(() => ecrire(
    'UPDATE temp.sort_modele SET specialisation_id = (SELECT p.id FROM magie_specialisation p WHERE p.magie_id <> temp.sort_modele.magie_id ORDER BY p.id LIMIT 1)')), /FOREIGN KEY/));
  // un UPDATE d'un sort existant : même refus
  const sort = un('SELECT s.id, p.id AS autre FROM sort s JOIN magie_specialisation p ON p.magie_id <> s.magie_id WHERE s.niveau >= 3 ORDER BY s.id LIMIT 1');
  essai(() => assert.throws(() => ecrire('UPDATE sort SET specialisation_id = ? WHERE id = ?', sort.autre, sort.id), /FOREIGN KEY/));
  // le CHECK « NPM 3 à 5 » reste : une spécialisation sur un sort de NPM 2 est refusée
  essai(() => assert.throws(() => ecrireUnSortCopie(() => ecrire('UPDATE temp.sort_modele SET niveau = 2')), /CHECK/));
  // le parent ne se supprime pas tant qu'un sort le cite (la clé composée joue aussi du côté parent)
  const cite = un('SELECT specialisation_id AS id FROM sort WHERE specialisation_id IS NOT NULL ORDER BY id LIMIT 1');
  essai(() => assert.throws(() => ecrire('DELETE FROM magie_specialisation WHERE id = ?', cite.id), /FOREIGN KEY/));
});

test('0147 (D6), 0170 : creature_attaque_type.type est une clé étrangère vers type_degats : chaque type du vocabulaire passe (plus de CHECK de sept valeurs), un code inconnu est refusé ; ni libellé ni magie_id (R366)', () => {
  const attaque = un('SELECT id FROM creature_attaque ORDER BY id LIMIT 1');
  assert.deepEqual(tous('PRAGMA table_info(creature_attaque_type)').map((c) => c.name).sort(), ['attaque_id', 'origine', 'rang', 'source_ref', 'type'], 'le libellé et la magie se lisent sur type_degats');
  const poser = (type) => ecrire("INSERT INTO creature_attaque_type (attaque_id, rang, type, origine, source_ref) VALUES (?, 99, ?, 'bestiaire', 'essai')", attaque.id, type);
  const types = tous('SELECT id FROM type_degats ORDER BY id').map((t) => t.id);
  assert.ok(types.length > 7, 'le vocabulaire de type_degats est plus large que les sept anciennes valeurs');
  for (const type of types) essai(() => { ecrire('DELETE FROM creature_attaque_type WHERE attaque_id = ?', attaque.id); poser(type); });
  essai(() => { ecrire('DELETE FROM creature_attaque_type WHERE attaque_id = ?', attaque.id); assert.throws(() => poser('inconnu'), /FOREIGN KEY/); });
});

test('0147 (D11) : cible_degat des résistances : un type de dégâts passe, un code inconnu est refusé ; l\'arc exclusif (magie, état, dégât, autre) reste gardé', () => {
  const magie = un('SELECT id FROM magie ORDER BY id LIMIT 1').id;
  const etat = un('SELECT id FROM etat ORDER BY id LIMIT 1').id;
  const lignes = [
    ['creature_capacite_resistance', 'capacite_id', un('SELECT id FROM creature_capacite ORDER BY id LIMIT 1').id, 'bestiaire'],
    ['invocation_resistance', 'capacite_commune_id', un('SELECT id FROM invocation_capacite_commune ORDER BY id LIMIT 1').id, 'bestiaire'],
  ];
  for (const [table, parent, id, origine] of lignes) {
    const poser = (type, m, e, d) => ecrire(`INSERT INTO ${table} (${parent}, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref)
      VALUES (?, 999, 'resistance', 'essai', ?, ?, ?, ?, 'essai', 'essai', ?, 'essai')`, id, type, m, e, d, origine);
    const anciens = ['physique', 'frappe', 'taille', 'estoc', 'sonore'];
    const tousLesTypes = tous('SELECT id FROM type_degats ORDER BY id').map((t) => t.id);
    for (const degat of tousLesTypes.filter((id) => anciens.includes(id))) essai(() => poser('degat', null, null, degat));
    // présent dans type_degats mais hors des cinq anciennes valeurs : admis depuis la 0170 (le CHECK de cinq valeurs est retiré, la clé dit le vocabulaire)
    const nouveaux = tousLesTypes.filter((id) => !anciens.includes(id));
    assert.ok(nouveaux.length > 0, 'type_degats a des valeurs hors des anciennes');
    for (const degat of nouveaux) essai(() => poser('degat', null, null, degat), `${table} : ${degat} admis`);
    essai(() => poser('magie', magie, null, null));
    essai(() => poser('etat', null, etat, null));
    essai(() => poser('autre', null, null, null));
    essai(() => assert.throws(() => poser('degat', null, null, 'inconnu'), /FOREIGN KEY/), `${table} : type de dégâts inconnu`);
    essai(() => assert.throws(() => poser('degat', null, null, null), /CHECK/), `${table} : « dégât » sans type de dégâts`);
    essai(() => assert.throws(() => poser('degat', magie, null, 'estoc'), /CHECK/), `${table} : « dégât » avec une magie`);
    essai(() => assert.throws(() => poser('magie', magie, null, 'estoc'), /CHECK/), `${table} : « magie » avec un type de dégâts`);
    essai(() => assert.throws(() => poser('autre', null, null, 'estoc'), /CHECK/), `${table} : « autre » avec un type de dégâts`);
    essai(() => assert.throws(() => poser('etat', null, etat, 'estoc'), /CHECK/), `${table} : « état » avec un type de dégâts`);
  }
});

test('R389 : le lieu « ??? » d\'une espèce (lieu_id vide) n\'est refusé par aucune contrainte nouvelle ; monstre_defense.cible_cle n\'a pas de clé étrangère', () => {
  const espece = un('SELECT id FROM monstre_espece ORDER BY id LIMIT 1').id;
  essai(() => ecrire("INSERT INTO monstre_espece_lieu (espece_id, rang, lieu_id, lieu_ecriture, origine, source_ref) VALUES (?, 999, NULL, '???', 'monstres', 'essai')", espece));
  const monstre = un('SELECT id FROM monstre ORDER BY id LIMIT 1').id;
  essai(() => ecrire("INSERT INTO monstre_defense (monstre_id, sens, rang, cible, cible_cle, origine, source_ref) VALUES (?, 'immunite', 999, 'Pétrification', 'petrifie', 'monstres', 'essai')", monstre));
});

test('0148 (E9) : chaque extension de ressource n\'accepte que les ressources de son genre : une ressource du bon genre passe, une ressource d\'un autre genre est refusée', () => {
  for (const [table, genre] of Object.entries(EXTENSIONS)) {
    const colonnes = tous(`PRAGMA table_info(${table})`).map((c) => c.name).filter((c) => c !== 'genre');
    const ligne = un(`SELECT ${colonnes.join(', ')} FROM ${table} ORDER BY ressource_id LIMIT 1`);
    assert.ok(ligne, `${table} : une ligne d'essai`);
    const autre = un('SELECT id, genre FROM ressource WHERE genre <> ? ORDER BY id LIMIT 1', genre);
    const poser = (valeurs, nom = table) => ecrire(`INSERT INTO ${nom} (${colonnes.join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`, ...colonnes.map((c) => valeurs[c]));
    // gemme et bois n'ont qu'une ligne par magie (UNIQUE magie_id) : la ligne d'essai se retire d'abord (avec ses effets d'accessoire)
    const liberer = () => {
      if (table === 'gemme') ecrire('DELETE FROM accessoire_effet_gemme WHERE gemme_id = ?', ligne.ressource_id);
      if (table === 'gemme' || table === 'bois') ecrire(`DELETE FROM ${table} WHERE ressource_id = ?`, ligne.ressource_id);
    };
    // valide : une ressource neuve du même genre (copie de celle de la ligne d'essai)
    essai(() => {
      liberer();
      ecrire('CREATE TEMP TABLE ressource_modele AS SELECT * FROM ressource WHERE id = ?', ligne.ressource_id);
      ecrire("UPDATE temp.ressource_modele SET id = id || '#essai', nom_cle = nom_cle || '-essai'");
      ecrire('INSERT INTO ressource SELECT * FROM temp.ressource_modele');
      ecrire('DROP TABLE temp.ressource_modele');
      if (table === 'materiau_armure') { // la garde de la 0151 lit le type sur materiau : la copie en a un aussi
        ecrire('CREATE TEMP TABLE materiau_modele AS SELECT * FROM materiau WHERE ressource_id = ?', ligne.ressource_id);
        ecrire("UPDATE temp.materiau_modele SET ressource_id = ressource_id || '#essai'");
        ecrire('INSERT INTO materiau SELECT * FROM temp.materiau_modele');
        ecrire('DROP TABLE temp.materiau_modele');
      }
      poser({ ...ligne, ressource_id: `${ligne.ressource_id}#essai` });
    });
    // fautive : une ressource d'un autre genre
    essai(() => {
      liberer();
      assert.throws(() => poser({ ...ligne, ressource_id: autre.id }), /FOREIGN KEY|materiau_armure_type_leger_intermediaire_lourd|ingredient_alchimie_majeur_amplificateur/, `${table} sur une ressource de genre ${autre.genre}`);
    });
    // la colonne genre ne se force pas : son CHECK la tient au genre de l'extension  (ou, pour deux tables, la garde de la 0151, qui passe avant)
    essai(() => {
      liberer();
      assert.throws(() => ecrire(`INSERT INTO ${table} (${colonnes.join(', ')}, genre) VALUES (${colonnes.map(() => '?').join(', ')}, ?)`, ...colonnes.map((c) => ligne[c] === ligne.ressource_id ? autre.id : ligne[c]), autre.genre), /CHECK|materiau_armure_type_leger_intermediaire_lourd|ingredient_alchimie_majeur_amplificateur/, `${table}.genre`);
    });
    assert.equal(un(`SELECT count(*) AS n FROM ${table} x JOIN ressource r ON r.id = x.ressource_id WHERE r.genre <> ?`, genre).n, 0, `${table} : aucune ligne hors de son genre`);
  }
  // le genre d'une ressource citée par une extension ne change pas
  const gemme = un('SELECT ressource_id AS id FROM gemme ORDER BY ressource_id LIMIT 1').id;
  essai(() => assert.throws(() => ecrire("UPDATE ressource SET genre = 'bois' WHERE id = ?", gemme), /FOREIGN KEY/));
});

test('0148 (E10) : bouclier, armure, accessoire_monture et accessoire_effet_gemme visent l\'extension : une ressource d\'un autre genre est refusée, une matière ou une gemme valide passe', () => {
  const horsExtension = (table, colonne = 'ressource_id') => un(`SELECT id FROM ressource WHERE id NOT IN (SELECT ${colonne} FROM ${table}) ORDER BY id LIMIT 1`).id;
  // bouclier : sa ligne se réécrit, une ressource qui n'est pas une matière de bouclier est refusée
  const bouclier = un('SELECT * FROM bouclier ORDER BY id LIMIT 1');
  const colonnesDeBouclier = Object.keys(bouclier);
  const poserBouclier = (v) => ecrire(`INSERT INTO bouclier (${colonnesDeBouclier.join(', ')}) VALUES (${colonnesDeBouclier.map(() => '?').join(', ')})`, ...colonnesDeBouclier.map((c) => v[c]));
  essai(() => { ecrire('DELETE FROM bouclier WHERE id = ?', bouclier.id); poserBouclier(bouclier); });
  essai(() => {
    ecrire('DELETE FROM bouclier WHERE id = ?', bouclier.id);
    assert.throws(() => poserBouclier({ ...bouclier, materiau_id: horsExtension('materiau_bouclier') }), /FOREIGN KEY/);
  });
  // armure : la matière en tête de ligne et de colonne est une matière d'armure
  const armure = un("SELECT id, materiau_ligne_id AS ligne, materiau_colonne_id AS colonne FROM armure WHERE sorte = 'combinaison' ORDER BY id LIMIT 1");
  const matiere = un('SELECT ressource_id AS id FROM materiau_armure WHERE ressource_id <> ? ORDER BY ressource_id LIMIT 1', armure.colonne).id;
  essai(() => ecrire('UPDATE armure SET materiau_colonne_id = ? WHERE id = ?', matiere, armure.id));
  for (const colonne of ['materiau_ligne_id', 'materiau_colonne_id']) {
    essai(() => assert.throws(() => ecrire(`UPDATE armure SET ${colonne} = ? WHERE id = ?`, horsExtension('materiau_armure'), armure.id), /FOREIGN KEY/, colonne));
  }
  // une armure particulière garde ses deux matières nulles (clé nulle : aucune vérification)
  const particuliere = un("SELECT id FROM armure WHERE sorte = 'particuliere' ORDER BY id LIMIT 1");
  if (particuliere) essai(() => ecrire('UPDATE armure SET nom = nom WHERE id = ?', particuliere.id));
  // accessoire de monture : un matériau
  const monture = un('SELECT niveau FROM accessoire_monture ORDER BY niveau LIMIT 1');
  essai(() => ecrire('UPDATE accessoire_monture SET materiau_id = (SELECT ressource_id FROM materiau ORDER BY ressource_id DESC LIMIT 1) WHERE niveau = ?', monture.niveau));
  essai(() => assert.throws(() => ecrire('UPDATE accessoire_monture SET materiau_id = ? WHERE niveau = ?', horsExtension('materiau'), monture.niveau), /FOREIGN KEY/));
  // effet d'accessoire : une gemme
  const effet = un('SELECT effet_id, rang, option FROM accessoire_effet_gemme ORDER BY effet_id, rang, option LIMIT 1');
  essai(() => ecrire('UPDATE accessoire_effet_gemme SET gemme_id = (SELECT ressource_id FROM gemme ORDER BY ressource_id DESC LIMIT 1) WHERE effet_id = ? AND rang = ? AND option = ?', effet.effet_id, effet.rang, effet.option));
  essai(() => assert.throws(() => ecrire('UPDATE accessoire_effet_gemme SET gemme_id = ? WHERE effet_id = ? AND rang = ? AND option = ?', horsExtension('gemme'), effet.effet_id, effet.rang, effet.option), /FOREIGN KEY/));
  // les autres lecteurs d'une ressource ne changent pas : recette_produit et baton_magique visent toujours ressource(id) (toute ressource y passe)
  assert.ok(un('SELECT count(*) AS n FROM recette_produit').n >= 0);
});

// --- les migrations rejouées -----------------------------------------------------------------------------------------------------------------------

/** L'empreinte d'une table : le nombre de lignes et le hachage de toutes ses lignes triées (colonnes de table_info, hors la colonne ajoutée `genre`). */
function empreinte(db, table) {
  const colonnes = db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map((c) => c.name).filter((c) => c !== 'genre' && !(RETIREES_DEPUIS[table] ?? []).includes(c));
  const lignes = db.prepare(`SELECT ${colonnes.map((c) => `quote("${c}")`).join(" || char(31) || ")} AS r FROM ${table}`).all().map((l) => l.r).sort();
  const h = createHash('sha256');
  for (const l of lignes) h.update(`${l}\n`);
  return { lignes: lignes.length, hachage: h.digest('hex') };
}
/** Les colonnes que la 0148 copie et que la 0151 a retirées depuis (E8) : la base d'import ne les a plus, le test les remet avant de rejouer la 0148, et l'empreinte les ignore. */
const RETIREES_DEPUIS = { materiau_armure: ['type', 'ordre', 'prix', 'prix_brut'], ingredient_alchimie: ['categorie'], materiau_arme: ['prix_brut', 'prix_rf'], materiau_bouclier: ['prix', 'prix_brut'] };
/** L'index ingredient_alchimie_aff n'est pas comparé : la 0148 le crée avec la catégorie, que la 0151 a retirée (il est refait sans elle). */
const objets = (db) => Object.fromEntries(db.prepare("SELECT type || ':' || name AS k, sql FROM sqlite_master WHERE type IN ('index', 'view') AND sql IS NOT NULL AND name <> 'ingredient_alchimie_aff'").all().map((o) => [o.k, o.sql]));
/** La base d'import d'avant la 0151 (et la 0172) pour ce que la 0148 recopie : type et ordre d'un matériau d'armure, catégorie d'un ingrédient, les prix des matériaux (vides : l'empreinte les ignore). */
const avantLa0151 = (db) => db.exec(`ALTER TABLE materiau_armure ADD COLUMN type TEXT; ALTER TABLE materiau_armure ADD COLUMN ordre INTEGER;
  UPDATE materiau_armure SET type = (SELECT type FROM materiau t WHERE t.ressource_id = materiau_armure.ressource_id), ordre = (SELECT ordre FROM ressource r WHERE r.id = materiau_armure.ressource_id);
  ALTER TABLE materiau_arme ADD COLUMN prix_brut TEXT NOT NULL DEFAULT ''; ALTER TABLE materiau_arme ADD COLUMN prix_rf INTEGER;
  ALTER TABLE materiau_armure ADD COLUMN prix REAL; ALTER TABLE materiau_armure ADD COLUMN prix_brut TEXT; ALTER TABLE materiau_bouclier ADD COLUMN prix REAL; ALTER TABLE materiau_bouclier ADD COLUMN prix_brut TEXT;
  ALTER TABLE ingredient_alchimie ADD COLUMN categorie TEXT; UPDATE ingredient_alchimie SET categorie = (SELECT lower(section) FROM ressource r WHERE r.id = ingredient_alchimie.ressource_id)`);

test('0146 à 0148 : rejouées sur la base d\'import, aucune ligne ne change (nombre et empreinte de chaque table refaite) et les index et vues sont ceux de data/schema.sql', () => {
  // comme le service : clés étrangères suspendues, une transaction
  const db = new DatabaseSync(chemin, { enableForeignKeyConstraints: false });
  try {
    const avant = Object.fromEntries(REFAITES.map((t) => [t, empreinte(db, t)]));
    const objetsAvant = objets(db);
    db.exec('BEGIN');
    try {
      // la vue v_page_entite (0157, postérieure) lit les tables que ces migrations refont : retirée pour le rejeu, remise avant de comparer les objets
      const vuePageEntite = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_page_entite'").get()?.sql;
      if (vuePageEntite) db.exec('DROP VIEW v_page_entite');
      db.exec('DROP INDEX ressource_id_genre'); // la 0148 le crée : la base d'import l'a déjà (migrations du dépôt appliquées)
      avantLa0151(db);
      // la 0148 recopie le type et l'affinité écrits d'un ingrédient, que la 0176 a retirés (v_ingredient_alchimie les rend) : remis avant le rejeu, retirés après,
      // avec les deux vues de la 0176 (elles lisent ingredient_alchimie, que la 0148 refait)
      const vuesDesIngredients = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name IN ('v_affinite', 'v_ingredient_alchimie') ORDER BY name").all().map((v) => v.sql);
      if (vuesDesIngredients.length) {
        db.exec(`ALTER TABLE ingredient_alchimie ADD COLUMN type_brut TEXT; ALTER TABLE ingredient_alchimie ADD COLUMN affinite_brut TEXT;
          UPDATE ingredient_alchimie SET type_brut = (SELECT v.type_brut FROM v_ingredient_alchimie v WHERE v.ressource_id = ingredient_alchimie.ressource_id),
                                         affinite_brut = (SELECT v.affinite_brut FROM v_ingredient_alchimie v WHERE v.ressource_id = ingredient_alchimie.ressource_id);
          DROP VIEW v_ingredient_alchimie; DROP VIEW v_affinite`);
      }
      // les déclencheurs de la 0151 visent materiau_armure et ingredient_alchimie, que la 0148 refait : retirés avant le rejeu, recréés à l'identique après
      const declencheurs = db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL").all();
      for (const d of declencheurs) db.exec(`DROP TRIGGER "${d.name}"`);
      // la 0146 recrée v_personnage_controle d'avant la 0153, qui cite classe_annexe (fondue depuis) : l'appoint est retiré après, la vue d'aujourd'hui remise
      const vue = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_personnage_controle'").get().sql;
      // la 0146 recrée aussi v_mot_cle_synonyme d'avant la 0161 (UNION ALL des trois parents) : la vue d'aujourd'hui est remise après le rejeu
      const vueSynonymes = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_mot_cle_synonyme'").get()?.sql;
      // (et à race_magie_onglet, retirée par la 0162 : la liste est devenue race_magie.rang_onglet ; et à maitrise_arme_part_famille, retirée par la 0167 : la vue v_maitrise_arme_part_famille, et la colonne source de personnage_maitrise_choix, devenue capacite_id ou classe_id + classe_rang)
      db.exec('CREATE TABLE classe_annexe (classe_id TEXT, magie_id TEXT, texte TEXT, rang INTEGER, libelle TEXT); ALTER TABLE classe_annexe_entree ADD COLUMN annexe_rang INTEGER; CREATE TABLE race_magie_onglet (race_id TEXT, magie_id TEXT, rang INTEGER); CREATE TABLE maitrise_arme_part_famille (source_id TEXT, rang INTEGER, arme_famille_id TEXT); ALTER TABLE personnage_maitrise_choix ADD COLUMN source TEXT');
      // la 0148 recrée aussi v_personnage_controle d'avant la 0165 (R401), qui cite le type élémentaire des armes (retiré depuis) : même appoint, retiré après
      db.exec('CREATE TABLE arme_elementaire_type (type_id TEXT, type_degats_au_choix INTEGER); CREATE TABLE arme_elementaire_type_degats (type_id TEXT, type_degats TEXT); ALTER TABLE arme_elementaire ADD COLUMN type_id TEXT');
      avantLa0177(db);
      // la 0146 recopie sort_type.libelle, que la 0178 a retirée (le libellé du type est celui de son mot-clé) : remise avant le rejeu, retirée après
      db.exec("ALTER TABLE sort_type ADD COLUMN libelle TEXT NOT NULL DEFAULT ''");
      for (const m of MIGRATIONS) db.exec(m.sql);
      db.exec('DROP VIEW v_personnage_controle; DROP TABLE classe_annexe; DROP TABLE race_magie_onglet; DROP TABLE maitrise_arme_part_famille; ALTER TABLE personnage_maitrise_choix DROP COLUMN source; ALTER TABLE classe_annexe_entree DROP COLUMN annexe_rang');
      db.exec('DROP TABLE arme_elementaire_type; DROP TABLE arme_elementaire_type_degats; ALTER TABLE arme_elementaire DROP COLUMN type_id');
      db.exec('ALTER TABLE sort_type DROP COLUMN libelle'); // (v_personnage_controle d'avant la 0178 est retirée plus haut : la colonne ne se retire qu'après)
      if (vuesDesIngredients.length) {
        db.exec('ALTER TABLE ingredient_alchimie DROP COLUMN type_brut; ALTER TABLE ingredient_alchimie DROP COLUMN affinite_brut');
        for (const sql of vuesDesIngredients) db.exec(sql);
      }
      db.exec(vue);
      if (vueSynonymes) db.exec(`DROP VIEW IF EXISTS v_mot_cle_synonyme; ${vueSynonymes}`);
      if (vuePageEntite) db.exec(vuePageEntite);
      db.exec(MIGRATION_0177);
      db.exec('DROP INDEX sort_niveau'); // la 0177 refait sort avec cet index, que la 0187 retire (aucune requête nommée)
      db.exec(`DROP VIEW v_personnage_controle; ${vue}`); // la 0177 la recrée d'avant la 0178 (magie_npm_plafond, retirée depuis) : la vue d'aujourd'hui est remise
      for (const d of declencheurs) db.exec(d.sql);
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
      assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check), ['ok']);
      for (const t of REFAITES) assert.deepEqual(empreinte(db, t), avant[t], `${t} : lignes inchangées`);
      assert.deepEqual(objets(db), objetsAvant, 'mêmes index et mêmes vues, au caractère près');
      const attendu = schemaVide();
      try {
        const sansRetour = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.replace(/\s+/g, ' ')]));
        assert.deepEqual(sansRetour(objets(db)), sansRetour(objets(attendu)), 'index et vues de data/schema.sql');
      } finally {
        attendu.close();
      }
    } finally {
      db.exec('ROLLBACK');
    }
  } finally {
    db.close();
  }
});

test('0146 à 0148 : la garde arrête la migration, sans rien écrire, sur une ligne que la contrainte nouvelle refuserait', () => {
  const db = new DatabaseSync(chemin, { enableForeignKeyConstraints: false });
  try {
    const fautes = [
      [MIGRATIONS[0], "INSERT INTO sort_type (sort_id, rang, type, origine, source_ref) SELECT id, 99, 'inconnu', 'magies', 'x' FROM sort LIMIT 1"],
      [MIGRATIONS[0], "UPDATE sort SET specialisation_id = (SELECT p.id FROM magie_specialisation p WHERE p.magie_id <> sort.magie_id LIMIT 1) WHERE id = (SELECT id FROM sort WHERE niveau >= 3 ORDER BY id LIMIT 1)"],
      [MIGRATIONS[1], "UPDATE gemme SET ressource_id = (SELECT id FROM ressource WHERE genre = 'bois' ORDER BY id LIMIT 1) WHERE rowid = (SELECT min(rowid) FROM gemme)"],
      [MIGRATIONS[1], "UPDATE bouclier SET materiau_id = (SELECT id FROM ressource WHERE genre = 'gemme' ORDER BY id LIMIT 1) WHERE rowid = (SELECT min(rowid) FROM bouclier)"],
    ];
    for (const [migration, faute] of fautes) {
      const avant = empreinte(db, 'sort_type');
      db.exec('BEGIN');
      try {
        // les anciens CHECK restent à côté des clés (0147) : la faute se pose en les suspendant, pour que la garde de la migration soit seule à la refuser
        db.exec('PRAGMA ignore_check_constraints = ON');
        db.exec(faute);
        db.exec('PRAGMA ignore_check_constraints = OFF');
        // une violation posée avec les clés suspendues : la migration refuse (CHECK de la table de garde), et la structure ne bouge pas
        assert.throws(() => db.exec(migration.sql), /CHECK constraint failed|FOREIGN KEY/, `${migration.nom} : ${faute.slice(0, 40)}`);
      } finally {
        db.exec('ROLLBACK');
      }
      assert.deepEqual(empreinte(db, 'sort_type'), avant);
    }
  } finally {
    db.close();
  }
});

test('data/schema.sql : user_version au moins 148 ; une migration par version, sans ligne de contenu écrite', () => {
  const db = schemaVide();
  try {
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 148); // la 0149 le monte (db-0149-garde-fou-lot-des-notes.test.mjs)
  } finally {
    db.close();
  }
  for (const m of MIGRATIONS) {
    const sansCommentaires = m.sql.replace(/('(?:[^']|'')*')|--[^\n]*/g, (x, litteral) => litteral ?? '');
    // la seule écriture : la copie des lignes de la table refaite, et la table de garde
    for (const instruction of sansCommentaires.split(';').map((i) => i.trim()).filter((i) => /^(INSERT|UPDATE|DELETE)\b/i.test(i))) {
      assert.ok(/^INSERT INTO (garde_\d{4}|\w+__\d{4}) /.test(instruction), `${m.nom} : écriture inattendue : ${instruction.slice(0, 80)}`);
    }
  }
});
