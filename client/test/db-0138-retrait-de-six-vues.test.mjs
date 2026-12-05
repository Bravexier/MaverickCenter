// Migration 0138 (décision R325) : six vues que rien ne lisait sont retirées. Structure seule : aucune table ni ligne ne change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { trouverRacine } from '../src/lib/donnees.mjs';

const racine = trouverRacine();
const MIGRATION = readFileSync(join(racine, 'data', 'migrations', '0138-retrait-de-six-vues.sql'), 'utf8');
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');
const RETIREES = ['v_arme_composee', 'v_armure_piece', 'v_metier_recette', 'v_potion', 'v_ingredient_possible', 'v_ressource_recette'];

const instructions = MIGRATION.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);

test('0138 (R325) : la migration ne fait que six DROP VIEW, une par vue retirée', () => {
  assert.equal(instructions.length, RETIREES.length);
  assert.deepEqual(instructions.map((i) => /^DROP VIEW (\w+)$/.exec(i)?.[1]).sort(), [...RETIREES].sort());
});

test('0138 (R325) : rejouée sur une base qui porte les six vues, elle les retire sans toucher aux tables, et v_ressource_recette part avant la vue qu\'elle lit', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE t (id INTEGER PRIMARY KEY) STRICT; INSERT INTO t VALUES (1), (2);
      CREATE VIEW v_ingredient_possible AS SELECT id FROM t;
      CREATE VIEW v_ressource_recette AS SELECT id FROM v_ingredient_possible;
      CREATE VIEW v_metier_recette AS SELECT id FROM t;
      CREATE VIEW v_potion AS SELECT id FROM t;
      CREATE VIEW v_arme_composee AS SELECT id FROM t;
      CREATE VIEW v_armure_piece AS SELECT id FROM t;
      CREATE VIEW v_autre AS SELECT id FROM t;`);
    db.exec(MIGRATION);
    const vues = db.prepare("SELECT name FROM sqlite_master WHERE type = 'view'").all().map((v) => v.name);
    assert.deepEqual(vues, ['v_autre']);
    assert.equal(db.prepare('SELECT count(*) AS n FROM t').get().n, 2);
  } finally {
    db.close();
  }
});

test('0138 (R325) : data/schema.sql ne porte plus les six vues ni leur nom, et garde les tables qu\'elles lisaient', () => {
  const schema = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    schema.exec(SCHEMA);
    const objets = new Set(schema.prepare('SELECT name FROM sqlite_master').all().map((o) => o.name));
    for (const nom of RETIREES) {
      assert.ok(!objets.has(nom), `${nom} reste dans le schéma`);
      assert.ok(!SCHEMA.includes(nom), `${nom} est encore cité dans data/schema.sql`);
    }
    for (const nom of ['v_arme', 'v_objet_ceinture', 'potion', 'recette_ingredient', 'ingredient_alchimie', 'materiau_arme', 'metier_recette_famille', 'armure_emplacement']) {
      assert.ok(objets.has(nom), `${nom} a disparu`);
    }
    assert.ok(schema.prepare('PRAGMA user_version').get().user_version >= 138);
  } finally {
    schema.close();
  }
});
