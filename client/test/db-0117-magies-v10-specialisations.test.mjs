// Migration data/migrations/0117-magies-v10-specialisations.sql (lot 1 « Magies V10, données », mise à jour de Décembre) : décisions R236, R237,
// R242, R243, R244 (coûts), R246 (Poupée fulgurante) et R10 (coquilles). Spécialisations magiques (table magie_specialisation, colonne sort.specialisation_id), sorts du classeur
// de Décembre (supprimés, renommés, nouveaux, ordre 1 à 30), bestiaire (R242), textes d'incantation et remarques des sorts (R243).
// Le site de dev est la source de ce qu'il modifie : les comptes, les liens posés par la migration et les remarques se lisent à l'import
// (test/aide-base-d-import.mjs) ; l'état courant ne porte que les invariants (CHECK, aucun sort supprimé cité). Les CHECK se vérifient sur une base
// neuve en mémoire (data/schema.sql), jamais sur la base. Les ids et les listes viennent du registre de la migration (0117-…json), jamais d'un nom.
//   node --test test/db-0117-magies-v10-specialisations.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const SCHEMA = lire('../../data/schema.sql');
// Le registre sort avec les migrations mixtes, et les tests qui le comparent à l'import avec lui (RETIRES_AVEC_LES_MIXTES) ; le test de l'état courant
// n'en lit que les ids des sorts supprimés, gardés dans test/fixtures/registres-sortis.json (aide-registres-sortis.mjs).
const REGISTRE = registreDeMigration('0117-magies-v10-specialisations');

const PREFIXE = '#specialisation:';
const db = ouvrirBase({ sansExemples: false });

test('structure : magie_specialisation, et sort.specialisation_id ajoutée en dernier ; amelioration_cadaverique retirée (R237 (7))', () => {
  const colonnes = db.prepare('PRAGMA table_info(sort)').all();
  // à son époque, la colonne ajoutée par la 0117 va en dernier, juste après la dernière d'alors (cout_secondaire, 0063) ; seules la suivent les colonnes
  // que des migrations ultérieures ajoutent à leur tour en dernier : celle de la 0131 (mot_cle_id, R309), puis celles de la 0136 (definition, couleur,
  // icone : l'élément du mot-clé, R309 (14) et (17))
  const noms = colonnes.map((c) => c.name);
  const i = noms.indexOf('specialisation_id');
  assert.equal(noms[i - 1], 'cout_secondaire', 'ajoutée après la dernière colonne d’avant la 0117');
  assert.deepEqual(noms.slice(i + 1), ['mot_cle_id', 'definition', 'couleur', 'icone'], 'suivie des seules colonnes ajoutées depuis (0131, 0136)');
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'magie_specialisation'").get());
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'amelioration_cadaverique'").get().n, 0);
  const cle = db.prepare('PRAGMA foreign_key_list(sort)').all().find((f) => f.from === 'specialisation_id');
  assert.deepEqual([cle?.table, cle?.to], ['magie_specialisation', 'id']);
});

test('CHECK et clé composée (base neuve) : la spécialisation d’un sort est de sa magie (clé étrangère composée depuis la 0146) et ne porte que des sorts de NPM 3 à 5', () => {
  const essai = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  essai.exec(SCHEMA);
  const spe = essai.prepare('INSERT INTO magie_specialisation (id, magie_id, ordre, nom, nom_cle, origine, source_ref) VALUES (?, ?, ?, ?, ?, \'magies\', \'essai\')');
  spe.run(`magies/a${PREFIXE}x`, 'magies/a', 1, 'X', 'x');
  spe.run(`magies/ab${PREFIXE}y`, 'magies/ab', 1, 'Y', 'y');
  assert.throws(() => spe.run(`magies/ab${PREFIXE}z`, 'magies/a', 2, 'Z', 'z'), /CHECK/, 'id d’une autre magie');
  assert.throws(() => spe.run(`magies/a${PREFIXE}w`, 'magies/a', 3, 'W', 'w'), /CHECK/, 'ordre 1 ou 2');
  const sort = essai.prepare(`INSERT INTO sort (id, magie_id, nom, nom_cle, niveau, ordre, type_brut, ic_direct, imparable, inesquivable, cout_brut, cout_chakra,
    portee_brut, portee_nature, zone_brut, zone_forme, origine, source_ref, specialisation_id)
    VALUES (?, 'magies/a', ?, ?, ?, ?, 'Attaque', 0, 0, 0, '3', 3, 'Vue', 'vue', '1', 'unique', 'magies', 'essai', ?)`);
  let n = 0;
  const poser = (niveau, specialisation) => { n += 1; sort.run(`magies/a#sort:s${n}`, `S${n}`, `s${n}`, niveau, n, specialisation); };
  poser(3, `magies/a${PREFIXE}x`);
  poser(5, `magies/a${PREFIXE}x`);
  poser(1, null);
  poser(4, null); // « chaque sort de NPM 3 à 5 a sa spécialisation » n'est pas un CHECK (db:check)
  // depuis la 0146, la magie de la spécialisation n'est plus gardée par un CHECK de préfixe mais par la clé étrangère composée (specialisation_id, magie_id) : cette base
  // n'applique pas les clés (sans lignes de magie), l'écart se lit par foreign_key_check ; le refus à l'écriture est épinglé par db-0146-garde-fous.test.mjs
  const ecartsDeSpecialisation = () => essai.prepare('PRAGMA foreign_key_check(sort)').all().filter((v) => v.parent === 'magie_specialisation').map((v) => v.rowid);
  assert.deepEqual(ecartsDeSpecialisation(), [], 'les spécialisations posées sont de la magie du sort');
  poser(3, `magies/ab${PREFIXE}y`);
  assert.equal(ecartsDeSpecialisation().length, 1, 'spécialisation d’une autre magie : une violation de la clé composée');
  assert.throws(() => poser(2, `magies/a${PREFIXE}x`), /CHECK/, 'sort de NPM 2 dans une spécialisation');
  essai.close();
});

test('état courant : chaque spécialisation est d’une magie et a sa ligne v_page_entite ; chaque sort de spécialisation est de la même magie', () => {
  for (const s of db.prepare('SELECT id, magie_id FROM magie_specialisation').all()) {
    assert.ok(s.id.startsWith(`${s.magie_id}${PREFIXE}`), s.id);
    const e = db.prepare("SELECT page_id, principale FROM v_page_entite WHERE entite_table = 'magie_specialisation' AND entite_id = ?").get(s.id);
    assert.deepEqual({ ...e }, { page_id: s.magie_id, principale: 0 }, s.id);
  }
  const autres = db.prepare('SELECT s.id FROM sort s JOIN magie_specialisation m ON m.id = s.specialisation_id WHERE m.magie_id <> s.magie_id OR s.niveau < 3').all();
  assert.deepEqual(autres, []);
});

test('état courant : aucune ligne ne cite un sort supprimé ; l’invocation n’a plus de tableau de sort (R237 (7))', () => {
  const supprimes = new Set(REGISTRE.sorts.supprimes);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name);
  for (const t of tables) {
    for (const f of db.prepare(`PRAGMA foreign_key_list("${t}")`).all().filter((x) => x.table === 'sort')) {
      const cites = db.prepare(`SELECT DISTINCT "${f.from}" AS id FROM "${t}" WHERE "${f.from}" IS NOT NULL`).all().filter((r) => supprimes.has(r.id));
      assert.deepEqual(cites, [], `${t}.${f.from}`);
    }
  }
  for (const t of ['v_page_entite', 'note_cellule']) {
    const cites = db.prepare(`SELECT entite_id FROM ${t} WHERE entite_table = 'sort'`).all().filter((r) => supprimes.has(r.entite_id));
    assert.deepEqual(cites, [], t);
  }
});
