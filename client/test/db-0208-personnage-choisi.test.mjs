// Migration 0208 : le personnage qu'un compte a choisi pour le robot Discord (jets de dés). Un compte -> un personnage au plus ; effacer le compte ou la
// fiche emporte le choix ; la synchro des fiches ne le copie pas. Lignes d'essai sur la structure de data/schema.sql, aucun contenu lu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { recenserLesTables } from '../scripts/synchro-fiches-lib.mjs';
import { effacerLeCompte } from '../serveur/utilisateurs.mjs';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';

const racine = trouverRacine();
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(racine, 'data', 'migrations', '0208-personnage-choisi.sql'), 'utf8');
const INSTANT = '2026-01-01T00:00:00Z';

function baseNeuve() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return db;
}
function poserUneFiche(db, id, proprietaire) {
  const o = {
    id, nature: 'joueur', proprietaire_id: proprietaire, visibilite: 'privee', nom: `Fiche ${id}`, mode_classe: 'mono', xp: 0, alignement_loyal: 0,
    alignement_chaotique: 0, alignement_bon: 0, alignement_mauvais: 0, bourse_pp: 0, bourse_ro: 0, bourse_rf: 0, ambidextrie: 0, cree_le: INSTANT, modifie_le: INSTANT,
  };
  const noms = Object.keys(o);
  db.prepare(`INSERT INTO personnage (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
}
const choisir = (db, compte, fiche) => db.prepare(`INSERT INTO personnage_choisi (utilisateur_id, personnage_id) VALUES (?, ?)
  ON CONFLICT (utilisateur_id) DO UPDATE SET personnage_id = excluded.personnage_id`).run(compte, fiche);
const choix = (db) => db.prepare('SELECT utilisateur_id, personnage_id FROM personnage_choisi ORDER BY utilisateur_id').all().map((l) => ({ ...l }));

test('0208 : la migration rend la structure de data/schema.sql', () => {
  const db = baseNeuve();
  db.exec('DROP TABLE personnage_choisi');
  db.exec(MIGRATION);
  assert.deepEqual(comparerLesSchemas(db, baseNeuve()), []);
});

test('0208 : un choix par compte ; effacer la fiche ou le compte emporte le choix, les autres restent', () => {
  const db = baseNeuve();
  const a = poserUnCompte(db, 'a', 'A');
  poserUnCompte(db, 'b', 'B');
  for (const [id, compte] of [['a1', 'a'], ['a2', 'a'], ['b1', 'b']]) poserUneFiche(db, id, compte);
  choisir(db, 'a', 'a1');
  choisir(db, 'b', 'b1');
  assert.throws(() => db.prepare("INSERT INTO personnage_choisi (utilisateur_id, personnage_id) VALUES ('a', 'a2')").run(), /UNIQUE/);
  choisir(db, 'a', 'a2');
  assert.deepEqual(choix(db), [{ utilisateur_id: 'a', personnage_id: 'a2' }, { utilisateur_id: 'b', personnage_id: 'b1' }]);
  db.prepare("DELETE FROM personnage WHERE id = 'b1'").run();
  assert.deepEqual(choix(db), [{ utilisateur_id: 'a', personnage_id: 'a2' }]);
  assert.equal(effacerLeCompte(db, a.discord_id).efface, true, 'le choix ne bloque pas l’effacement du compte');
  assert.deepEqual(choix(db), []);
});

test('0208 : la synchro des fiches laisse le choix hors de son périmètre', () => {
  const { filles, horsPerimetre } = recenserLesTables(baseNeuve());
  assert.ok(!filles.some((f) => f.table === 'personnage_choisi'));
  assert.ok(horsPerimetre.some((t) => t.table === 'personnage_choisi'));
});
