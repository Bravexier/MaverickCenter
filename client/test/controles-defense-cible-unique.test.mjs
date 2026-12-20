// Contrôle du contenu (serveur/controles-du-contenu.mjs, `db:check`) : l'arc de `monstre_defense.cible_cle` (migration 0173, R406) : une clé de cible n'existe que dans UN
// des trois vocabulaires (type de dégâts, altération d'état, cible générique) ; les déclencheurs de garde n'en exigent qu'un, ce contrôle refuse deux.
// Base : le schéma seul, lignes d'essai posées en SQL (aucun contenu lu).
//   node --test test/controles-defense-cible-unique.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { controlerLeContenu } from '../serveur/controles-du-contenu.mjs';

const SCHEMA = new URL('../../data/schema.sql', import.meta.url);
const REGLE = 'cible_defense_en_double';

function baseDEssai() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(SCHEMA, 'utf8'));
  db.exec('PRAGMA foreign_keys = OFF'); // aucun monstre ni famille : seules les lignes du vocabulaire comptent ici
  return db;
}
const defense = (db, cle, rang) => db.prepare(
  "INSERT INTO monstre_defense (monstre_id, sens, rang, cible, cible_cle, origine, source_ref) VALUES ('m1', 'resistance', ?, 'x', ?, 'monstres', 'x')",
).run(rang, cle);
const signalements = (db) => {
  const { emplacements, bilan } = controlerLeContenu(db);
  return { lignes: emplacements.filter((e) => e.regle === REGLE), bilan };
};

test('une clé de cible dans un seul vocabulaire passe (type de dégâts, état, cible générique), la base sans défense aussi', () => {
  const db = baseDEssai();
  assert.equal(signalements(db).lignes.length, 0);
  db.prepare("INSERT INTO type_degats (id) VALUES ('physique')").run();
  db.prepare("INSERT INTO etat (id, nom, ordre, type, origine, source_ref) VALUES ('guide/liste-des-alterations-d-etat#etat:brulure', 'B', 1, 'physique', 'annexes', 'x')").run();
  db.prepare("INSERT INTO cible_defense_generique (id) VALUES ('maladie')").run();
  [['physique', 1], ['brulure', 2], ['maladie', 3]].forEach(([cle, rang]) => defense(db, cle, rang));
  const { lignes, bilan } = signalements(db);
  assert.equal(lignes.length, 0);
  assert.equal(bilan.cibles_de_defense_ambigues, 0);
  db.close();
});

test('une clé de cible présente dans deux vocabulaires est signalée, une seule fois, avec ses vocabulaires', () => {
  const db = baseDEssai();
  // l'état « physique » et le type de dégâts « physique » ; puis l'état « maladie » et la cible générique « maladie »
  db.prepare("INSERT INTO type_degats (id) VALUES ('physique')").run();
  db.prepare("INSERT INTO cible_defense_generique (id) VALUES ('maladie')").run();
  db.prepare("INSERT INTO etat (id, nom, ordre, type, origine, source_ref) VALUES ('guide/liste-des-alterations-d-etat#etat:physique', 'P', 1, 'physique', 'annexes', 'x')").run();
  defense(db, 'physique', 1);
  defense(db, 'physique', 2); // deux défenses de la même clé : un seul signalement
  const { lignes, bilan } = signalements(db);
  assert.equal(lignes.length, 1);
  assert.deepEqual({ table: lignes[0].table, id: lignes[0].id }, { table: 'monstre_defense', id: 'physique' });
  assert.equal(bilan.cibles_de_defense_ambigues, 1);
  assert.match(controlerLeContenu(db).problemes.find((p) => p.includes('deux vocabulaires')), /type de dégâts, altération d’état/);
  // un second doublon : l'état « maladie » avec la cible générique
  db.prepare("INSERT INTO etat (id, nom, ordre, type, origine, source_ref) VALUES ('guide/liste-des-alterations-d-etat#etat:maladie', 'Ma', 2, 'physique', 'annexes', 'x')").run();
  defense(db, 'maladie', 3);
  assert.equal(signalements(db).lignes.length, 2);
  // plus de défense qui cite ces clés : plus d'écart
  db.exec('DELETE FROM monstre_defense');
  assert.equal(signalements(db).lignes.length, 0);
  db.close();
});
