// Migration 0177 (chantier 12, constat B3 ; R372 : les valeurs chiffrées de coût, de portée et de zone restent) : `sort` ne stocke plus les drapeaux du mode
// (ic_direct, ic_nm_min, imparable, inesquivable), qui redisaient type_brut, ni `bonus_maitrise`, la recopie lisible de sort_bonus_maitrise. Le test joue la
// migration sur une base d'essai (data/schema.sql, plus les cinq colonnes d'avant), puis éprouve les colonnes servies par l'API (lignes d'essai, aucun contenu lu).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { COLONNES_CALCULEES } from '../src/lib/ressources.mjs';
import { texteDeBonus } from '../src/lib/sort-maitrise.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';

const RACINE = trouverRacine();
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(RACINE, 'data', 'migrations', '0177-sort-sans-copies-du-type.sql'), 'utf8');
const RETIREES = ['ic_direct', 'ic_nm_min', 'imparable', 'inesquivable', 'bonus_maitrise'];
const colonnes = (db, table) => db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => c.name);

function baseNeuve() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}

const poserUnSort = (db, id, typeBrut) => db.prepare(`INSERT INTO sort (id, magie_id, nom, nom_cle, niveau, ordre, type_brut, cout_brut, portee_brut, portee_nature,
  zone_brut, zone_forme, origine, source_ref) VALUES (?, 'magies/essai', ?, ?, 1, (SELECT count(*) + 1 FROM sort), ?, '3', 'Vue', 'vue', '1', 'unique', 'magies', 'essai')`)
  .run(id, id, id, typeBrut);
const poserUnBonus = (db, sortId, champ, rang, texteBrut, contexte) => db.prepare(`INSERT INTO sort_bonus_maitrise (sort_id, champ, rang, nature, texte_brut, contexte,
  origine, source_ref) VALUES (?, ?, ?, 'texte', ?, ?, 'magies', 'essai')`).run(sortId, champ, rang, texteBrut, contexte);

test('0177 : les cinq colonnes partent, les autres valeurs du sort restent ; la structure obtenue est celle de data/schema.sql (vues et index compris)', () => {
  const db = baseNeuve();
  assert.deepEqual(colonnes(db, 'sort').filter((c) => RETIREES.includes(c)), [], 'schema.sql ne les porte plus');
  poserUnSort(db, 'a', 'Attaque (IC)');
  for (const c of RETIREES) db.exec(`ALTER TABLE sort ADD COLUMN ${c} ${c === 'bonus_maitrise' ? 'TEXT' : 'INTEGER'}`);
  db.exec("UPDATE sort SET ic_direct = 1, imparable = 0, inesquivable = 0, bonus_maitrise = 'Coût : -5/NM'");
  const avant = { ...db.prepare('SELECT * FROM sort').get() };
  db.exec(MIGRATION);
  db.exec('DROP INDEX sort_niveau'); // la 0177 refait sort avec cet index, que la 0187 retire (aucune requête nommée)
  // la 0177 recrée v_personnage_controle d'avant la 0178 (qui lit magie_npm_plafond, retirée depuis : magie.npm_plafond) : seul écart admis
  assert.deepEqual(comparerLesSchemas(db, baseNeuve()).filter((e) => !e.startsWith('view v_personnage_controle')), []);
  const apres = { ...db.prepare('SELECT * FROM sort').get() };
  for (const c of RETIREES) delete avant[c];
  assert.deepEqual(apres, avant);
});

test('0177 : l’API rend les colonnes retirées, calculées comme le faisait le service (type_brut, lignes de sort_bonus_maitrise dans l’ordre de lecture)', () => {
  const db = baseNeuve();
  poserUnSort(db, 'ic', 'Attaque (IC)');
  poserUnSort(db, 'icnm', 'Amplification\n(IC pour 3 NM)');
  poserUnSort(db, 'parade', 'Attaque/ Entrave (Imparable / Inesquivable)');
  poserUnSort(db, 'rien', 'Soin');
  poserUnBonus(db, 'icnm', 'effets', 1, '+1/NM', 'Dure 2 tours (+1/NM)');
  poserUnBonus(db, 'icnm', 'type', 1, 'IC pour 3 NM', 'IC pour 3 NM');
  poserUnBonus(db, 'icnm', 'cout', 1, '-5/NM', '-5/NM');
  const calc = COLONNES_CALCULEES.sort;
  const servie = (id) => ({ ...db.prepare(`SELECT ${RETIREES.map((c) => `${calc[c].sql} AS ${c}`).join(', ')} FROM sort t WHERE t.id = ?`).get(id) });
  assert.deepEqual(servie('ic'), { ic_direct: 1, ic_nm_min: null, imparable: 0, inesquivable: 0, bonus_maitrise: null });
  assert.deepEqual(servie('parade'), { ic_direct: 0, ic_nm_min: null, imparable: 1, inesquivable: 1, bonus_maitrise: null });
  assert.deepEqual(servie('rien'), { ic_direct: 0, ic_nm_min: null, imparable: 0, inesquivable: 0, bonus_maitrise: null });
  const lignes = [{ champ: 'type', contexte: 'IC pour 3 NM' }, { champ: 'cout', contexte: '-5/NM' }, { champ: 'effets', contexte: 'Dure 2 tours (+1/NM)' }];
  assert.deepEqual(servie('icnm'), { ic_direct: 0, ic_nm_min: 3, imparable: 0, inesquivable: 0, bonus_maitrise: texteDeBonus(lignes) });
  assert.equal(texteDeBonus(lignes), 'Type : IC pour 3 NM\nCoût : -5/NM\nEffets : Dure 2 tours (+1/NM)');
});

test('0177 : un lot passé qui nomme une colonne retirée est lu sans elle (COLONNES_DE_CONTENU_RETIREES)', () => {
  assert.deepEqual([...COLONNES_DE_CONTENU_RETIREES.sort].sort(), [...RETIREES].sort());
});
