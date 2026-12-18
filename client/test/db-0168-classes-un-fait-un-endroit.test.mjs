// Migration 0168 (chantier 9, PR 4 ; relecture du 2026-12-14, constats C3 et fin de C4 ; R366, R376) : un fait, un seul endroit, dans les classes.
//   - classe : les textes `maitrise_arme`, `maitrise_armure`, `inventaire_depart` et le plafond `bouclier_classe_max` sont retirés ; la vue v_classe_depart
//     les rend d'après les lignes typées (classe_maitrise_arme, classe_maitrise_armure, classe_objet_depart), identiques sauf les écritures typographiques
//     (tiret de liste absent, espace en trop avant un objet ou avant la virgule), normalisées ;
//   - classe_maitrise_arme : `arme_cle` et `sauf_cle` deviennent `arme_famille_id` et `sauf_arme_famille_id` (clés étrangères), valeur lue dans la part déjà calculée ;
//   - classe_objet_depart : clé `id` entière (R376), (classe_id, rang, option) UNIQUE, aucune ligne ni aucun objet_depart_id perdu.
// Le test ne lit aucun contenu : il bâtit la structure d'avant la migration (les deux tables et les quatre colonnes d'avant, écrites ici), y pose des classes
// d'essai, joue data/migrations/0168-…sql, puis compare. Le rejeu sur l'extrait du jour est passé par `db:controler-migrations` (schéma obtenu =
// data/schema.sql, clés étrangères intactes, fiches et journal intacts).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';

const SCHEMA = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(trouverRacine(), 'data', 'migrations', '0168-classes-un-fait-un-endroit.sql'), 'utf8');

const lignes = (db, sql, ...args) => db.prepare(sql).all(...args).map((r) => ({ ...r }));
const colonnes = (db, table) => lignes(db, `PRAGMA table_info(${table})`).map((c) => c.name);

/** La structure d'avant 0168 : le schéma courant, dont les deux tables, les quatre colonnes de classe et les vues de la migration sont remplacées par leur forme d'avant. */
function baseAvant() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  for (const v of ['v_personnage_controle', 'v_personnage_maitrise_arme', 'v_classe_depart']) db.exec(`DROP VIEW ${v}`);
  db.exec('DROP TABLE classe_maitrise_arme; DROP TABLE classe_objet_depart');
  db.exec(`
    CREATE TABLE classe_maitrise_arme (
      classe_id TEXT NOT NULL REFERENCES classe(id), rang INTEGER NOT NULL CHECK (rang >= 1), brut TEXT NOT NULL CHECK (length(brut) > 0),
      forme TEXT CHECK (forme IN ('nommee', 'au_choix', 'repartie')), nombre INTEGER CHECK (nombre >= 1), arme TEXT, arme_cle TEXT,
      categorie TEXT CHECK (categorie IN ('contact', 'distance')), sauf TEXT, sauf_cle TEXT,
      origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL,
      PRIMARY KEY (classe_id, rang)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX classe_maitrise_arme_arme ON classe_maitrise_arme (arme_cle) WHERE arme_cle IS NOT NULL;
    CREATE TABLE classe_objet_depart (
      classe_id TEXT NOT NULL REFERENCES classe(id), rang INTEGER NOT NULL CHECK (rang >= 1), option INTEGER NOT NULL CHECK (option >= 1),
      texte TEXT NOT NULL, objet_depart_id TEXT REFERENCES objet_depart(id), origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL,
      PRIMARY KEY (classe_id, rang, option)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX classe_objet_depart_objet ON classe_objet_depart (objet_depart_id) WHERE objet_depart_id IS NOT NULL;
    ALTER TABLE classe ADD COLUMN maitrise_arme TEXT;
    ALTER TABLE classe ADD COLUMN maitrise_armure TEXT;
    ALTER TABLE classe ADD COLUMN bouclier_classe_max INTEGER;
    ALTER TABLE classe ADD COLUMN inventaire_depart TEXT;
    CREATE VIEW v_personnage_maitrise_arme AS SELECT 1 AS x;
    CREATE VIEW v_personnage_controle AS SELECT 1 AS x;`);
  const ins = (table, ligne) => {
    const cles = Object.keys(ligne);
    db.prepare(`INSERT INTO ${table} (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`).run(...Object.values(ligne));
  };
  ins('famille', { id: 'classes', libelle: 'Classes', ordre: 1 });
  ins('famille', { id: 'equipement', libelle: 'Équipement', ordre: 2 });
  [['f-epees', 'contact'], ['f-dagues', 'contact'], ['f-arc', 'distance']].forEach(([id, categorie], i) => ins('arme_famille', {
    id, libelle_brut: id, nom: id, cout_libelle: 'Coût', ordre: i + 1, origine: 'equipement', source_ref: 'essai', maitrisable: 1, categorie,
  }));
  ins('categorie_classe', { id: 'cat-essai', libelle: 'Essai', ordre: 1, origine: 'classes', source_ref: 'essai' });
  return { db, ins };
}

const classe = (ins, n, extra) => ins('classe', {
  id: `classes/essai-${n}`, nom: `Essai ${n}`, nom_cle: `essai-${n}`, categorie_id: 'cat-essai', ordre: n, sante_depart: 1, chakra_depart: 1, barriere_depart: 1,
  origine: 'classes', source_ref: 'essai', ...extra,
});
const ligneArme = (ins, n, rang, brut, extra = {}) => ins('classe_maitrise_arme', { classe_id: `classes/essai-${n}`, rang, brut, origine: 'classes', source_ref: 'essai', ...extra });
const ligneArmure = (ins, n, rang, brut, extra = {}) => ins('classe_maitrise_armure', { classe_id: `classes/essai-${n}`, rang, brut, origine: 'classes', source_ref: 'essai', ...extra });
const objet = (ins, n, rang, option, texte, objet_depart_id = null) => ins('classe_objet_depart', { classe_id: `classes/essai-${n}`, rang, option, texte, objet_depart_id, origine: 'classes', source_ref: 'essai' });
const part = (ins, n, rang, extra) => ins('maitrise_arme_part', { rang, classe_id: `classes/essai-${n}`, classe_rang: rang, points: 1, ...extra });

/** Trois classes d'essai : une qui s'écrit comme son rendu, une dont l'écriture diffère (tiret absent, espaces en trop), une sans rien. */
function baseRemplie() {
  const b = baseAvant();
  const { db, ins } = b;
  // 1 : écrite comme son rendu ; une ligne nommée, une au choix « sauf », une armure et un bouclier, un « A OU B », un objet à quantité lié au glossaire
  classe(ins, 1, {
    maitrise_arme: '- 1 maîtrise Épée\n- 1 maîtrise au choix (sauf Dague)', maitrise_armure: '- Légère à Intermédiaire\n- Bouclier classe 1 à 3',
    bouclier_classe_max: 3, inventaire_depart: 'P fiole, KDR Arme OU carquois N, Bandage (x3), corde (5m)',
  });
  ligneArme(ins, 1, 1, '1 maîtrise Épée', { forme: 'nommee', nombre: 1, arme: 'Épée', arme_cle: 'epee' });
  ligneArme(ins, 1, 2, '1 maîtrise au choix (sauf Dague)', { forme: 'au_choix', nombre: 1, sauf: 'Dague', sauf_cle: 'dague' });
  part(ins, 1, 1, { genre: 'imposee', arme_famille_id: 'f-epees' });
  part(ins, 1, 2, { genre: 'choix', choix_base: 'toutes', choix_sauf_arme_famille_id: 'f-dagues' });
  ligneArmure(ins, 1, 1, 'Légère à Intermédiaire', { objet: 'armure', poids_min: 'Légère', poids_max: 'Intermédiaire' });
  ligneArmure(ins, 1, 2, 'Bouclier classe 1 à 3', { objet: 'bouclier', classe_min: 1, classe_max: 3 });
  objet(ins, 1, 1, 1, 'P fiole');
  objet(ins, 1, 2, 1, 'KDR Arme', 'ressources/objets#objet:kdr-arme');
  objet(ins, 1, 2, 2, 'carquois N');
  objet(ins, 1, 3, 1, 'Bandage (x3)', 'ressources/objets#objet:bandage');
  objet(ins, 1, 4, 1, 'corde (5m)');
  // 2 : l'écriture d'origine diffère du rendu (tiret de liste absent ; espace en trop avant un objet et avant la virgule) : le rendu les normalise
  classe(ins, 2, { maitrise_arme: '1 maîtrise d\'arme au choix', maitrise_armure: 'Aucun', inventaire_depart: 'torche,  pierre , briquet' });
  ligneArme(ins, 2, 1, '1 maîtrise d\'arme au choix');
  ligneArmure(ins, 2, 1, 'Aucun');
  objet(ins, 2, 1, 1, 'torche');
  objet(ins, 2, 2, 1, 'pierre');
  objet(ins, 2, 3, 1, 'briquet');
  // 3 : aucune ligne, aucun texte
  classe(ins, 3, {});
  const avant = {
    objets: lignes(db, 'SELECT classe_id, rang, option, texte, objet_depart_id, origine, source_ref FROM classe_objet_depart ORDER BY classe_id, rang, option'),
    armes: lignes(db, 'SELECT classe_id, rang, brut, forme, nombre, arme, categorie, sauf, origine, source_ref FROM classe_maitrise_arme ORDER BY classe_id, rang'),
    textes: lignes(db, 'SELECT id, maitrise_arme, maitrise_armure, bouclier_classe_max, inventaire_depart, arme_depart, armure_depart FROM classe ORDER BY id'),
  };
  db.exec(MIGRATION);
  return { db, ins, avant };
}

test('0168 : les quatre colonnes de classe sont retirées, les phrases de règle (arme_depart, armure_depart) restent', () => {
  const { db } = baseRemplie();
  const cols = colonnes(db, 'classe');
  for (const c of ['maitrise_arme', 'maitrise_armure', 'bouclier_classe_max', 'inventaire_depart']) assert.ok(!cols.includes(c), `${c} est retirée`);
  assert.ok(cols.includes('arme_depart') && cols.includes('armure_depart'), 'les deux phrases restent');
  assert.deepEqual(colonnes(db, 'v_classe_depart'), ['classe_id', 'maitrise_arme', 'maitrise_armure', 'inventaire_depart', 'bouclier_classe_max']);
});

test('0168 : la vue rend les textes d’avant à l’identique, sauf la typographie normalisée (tiret de liste posé, un seul espace, pas d’espace avant la virgule)', () => {
  const { db, avant } = baseRemplie();
  const rendu = Object.fromEntries(lignes(db, 'SELECT * FROM v_classe_depart').map((r) => [r.classe_id, r]));
  const [c1, c2, c3] = avant.textes;
  // la classe écrite comme son rendu : 0 écart sur les quatre valeurs
  const r1 = rendu[c1.id];
  assert.equal(r1.maitrise_arme, c1.maitrise_arme);
  assert.equal(r1.maitrise_armure, c1.maitrise_armure);
  assert.equal(r1.inventaire_depart, c1.inventaire_depart);
  assert.equal(r1.bouclier_classe_max, c1.bouclier_classe_max, 'le plafond de bouclier = max(classe_maitrise_armure.classe_max)');
  // la classe dont l'écriture diffère : le rendu normalise
  const r2 = rendu[c2.id];
  assert.equal(r2.maitrise_arme, `- ${c2.maitrise_arme}`);
  assert.equal(r2.maitrise_armure, `- ${c2.maitrise_armure}`);
  assert.equal(r2.inventaire_depart, 'torche, pierre, briquet');
  assert.equal(r2.bouclier_classe_max, null);
  // une classe sans ligne : tout est NULL (comme une cellule absente)
  assert.deepEqual(rendu[c3.id], { classe_id: c3.id, maitrise_arme: null, maitrise_armure: null, inventaire_depart: null, bouclier_classe_max: null });
  assert.equal(Object.keys(rendu).length, avant.textes.length, 'une ligne de vue par classe');
});

test('0168 : l’ordre du rendu suit rang et option, quel que soit l’ordre d’insertion', () => {
  const { db, ins } = baseRemplie();
  classe(ins, 4, {});
  ligneArme(ins, 4, 2, 'deuxième');
  ligneArme(ins, 4, 1, 'première');
  objet(ins, 4, 2, 2, 'B2');
  objet(ins, 4, 2, 1, 'B1');
  objet(ins, 4, 1, 1, 'A');
  const r = db.prepare("SELECT maitrise_arme, inventaire_depart FROM v_classe_depart WHERE classe_id = 'classes/essai-4'").get();
  assert.equal(r.maitrise_arme, '- première\n- deuxième');
  assert.equal(r.inventaire_depart, 'A, B1 OU B2');
});

test('0168 (R376) : classe_objet_depart a un id entier, (classe_id, rang, option) est UNIQUE, aucune ligne ni aucun objet_depart_id perdu', () => {
  const { db, avant } = baseRemplie();
  const apres = lignes(db, 'SELECT classe_id, rang, option, texte, objet_depart_id, origine, source_ref FROM classe_objet_depart ORDER BY classe_id, rang, option');
  assert.deepEqual(apres, avant.objets, 'mêmes lignes, mêmes textes et mêmes objets liés');
  assert.ok(avant.objets.some((o) => o.objet_depart_id !== null), 'le cas essaie des objets liés');
  const ids = lignes(db, 'SELECT id FROM classe_objet_depart ORDER BY classe_id, rang, option').map((r) => r.id);
  assert.deepEqual(ids, ids.map((_, i) => i + 1), 'les ids se donnent dans l’ordre de l’ancienne clé');
  assert.equal(lignes(db, 'PRAGMA table_info(classe_objet_depart)').find((c) => c.pk === 1).name, 'id');
  assert.throws(() => db.prepare("INSERT INTO classe_objet_depart (classe_id, rang, option, texte, origine, source_ref) VALUES ('classes/essai-1', 1, 1, 'doublon', 'classes', 'essai')").run(), /UNIQUE/);
  // l'index de l'objet lié survit, et la recherche d'une classe passe par l'index unique
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'classe_objet_depart_objet'").get());
  const plan = lignes(db, "EXPLAIN QUERY PLAN SELECT * FROM classe_objet_depart WHERE classe_id = 'classes/essai-1' ORDER BY rang, option").map((p) => p.detail).join(' ');
  assert.match(plan, /SEARCH classe_objet_depart USING (COVERING )?INDEX/);
});

test('0168 (fin de C4) : arme_famille_id et sauf_arme_famille_id remplacent arme_cle et sauf_cle, lus dans la part de la ligne', () => {
  const { db, avant } = baseRemplie();
  const cols = colonnes(db, 'classe_maitrise_arme');
  assert.ok(!cols.includes('arme_cle') && !cols.includes('sauf_cle'));
  assert.ok(cols.includes('arme_famille_id') && cols.includes('sauf_arme_famille_id'));
  assert.deepEqual(lignes(db, 'SELECT classe_id, rang, brut, forme, nombre, arme, categorie, sauf, origine, source_ref FROM classe_maitrise_arme ORDER BY classe_id, rang'), avant.armes,
    'le texte écrit (arme, sauf) reste tel qu’écrit, aucune ligne perdue');
  const l = Object.fromEntries(lignes(db, 'SELECT classe_id || rang AS k, arme_famille_id, sauf_arme_famille_id FROM classe_maitrise_arme').map((r) => [r.k, r]));
  assert.equal(l['classes/essai-11'].arme_famille_id, 'f-epees');
  assert.equal(l['classes/essai-11'].sauf_arme_famille_id, null);
  assert.equal(l['classes/essai-12'].arme_famille_id, null);
  assert.equal(l['classes/essai-12'].sauf_arme_famille_id, 'f-dagues');
  assert.equal(l['classes/essai-21'].arme_famille_id, null, 'une ligne qui ne nomme aucune arme n’a pas de famille');
  // la part de la ligne reste liée : la clé (classe_id, rang) est celle de la nouvelle table
  assert.equal(lignes(db, 'SELECT count(*) AS n FROM maitrise_arme_part p JOIN classe_maitrise_arme l ON l.classe_id = p.classe_id AND l.rang = p.classe_rang').at(0).n, 2);
  assert.deepEqual(lignes(db, 'PRAGMA foreign_key_check').filter((e) => ['classe_maitrise_arme', 'maitrise_arme_part'].includes(e.table)), [], 'aucune clé étrangère rompue (les objets liés de l’essai n’existent pas au glossaire : hors sujet)');
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
});

test('0168 : la famille est exigée avec l’arme écrite (et inversement), le « sauf » de même ; une ligne sans arme n’en porte pas', () => {
  const { db, ins } = baseRemplie();
  classe(ins, 5, {});
  const base = { classe_id: 'classes/essai-5', origine: 'classes', source_ref: 'essai' };
  const poser = (extra) => db.prepare(`INSERT INTO classe_maitrise_arme (${Object.keys({ ...base, ...extra }).join(', ')}) VALUES (${Object.keys({ ...base, ...extra }).map(() => '?').join(', ')})`).run(...Object.values({ ...base, ...extra }));
  assert.throws(() => poser({ rang: 1, brut: '1 maîtrise Épée', forme: 'nommee', nombre: 1, arme: 'Épée' }), /CHECK/, 'arme sans famille');
  assert.throws(() => poser({ rang: 1, brut: '1 maîtrise', forme: 'au_choix', nombre: 1, arme_famille_id: 'f-epees' }), /CHECK/, 'famille sans arme');
  assert.throws(() => poser({ rang: 1, brut: '1 maîtrise au choix (sauf Dague)', forme: 'au_choix', nombre: 1, sauf: 'Dague' }), /CHECK/, 'sauf sans famille');
  poser({ rang: 1, brut: '1 maîtrise Épée', forme: 'nommee', nombre: 1, arme: 'Épée', arme_famille_id: 'f-epees' });
  poser({ rang: 2, brut: '1 maîtrise au choix (sauf Dague)', forme: 'au_choix', nombre: 1, sauf: 'Dague', sauf_arme_famille_id: 'f-dagues' });
  assert.equal(lignes(db, 'SELECT count(*) AS n FROM classe_maitrise_arme WHERE classe_id = ?', 'classes/essai-5')[0].n, 2);
});

test('0168 : les clés étrangères de la ligne d’arme vers la famille sont servies par un index (recherche, jamais parcours)', () => {
  const { db } = baseRemplie();
  const fk = lignes(db, 'PRAGMA foreign_key_list(classe_maitrise_arme)').filter((f) => f.table === 'arme_famille').map((f) => f.from).sort();
  assert.deepEqual(fk, ['arme_famille_id', 'sauf_arme_famille_id']);
  for (const c of fk) {
    const plan = lignes(db, `EXPLAIN QUERY PLAN SELECT 1 FROM classe_maitrise_arme WHERE ${c} = 'f-epees'`).map((p) => p.detail).join(' ');
    assert.match(plan, /SEARCH classe_maitrise_arme USING (COVERING )?INDEX/, c);
  }
});

test('0168 : le schéma courant porte la même structure que la migration rejouée (vue v_classe_depart comprise)', () => {
  const { db } = baseRemplie();
  const courant = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  courant.exec(SCHEMA);
  for (const t of ['classe', 'classe_maitrise_arme', 'classe_objet_depart']) {
    assert.deepEqual(lignes(db, `PRAGMA table_info(${t})`).map((c) => [c.name, c.type, c.notnull, c.pk]), lignes(courant, `PRAGMA table_info(${t})`).map((c) => [c.name, c.type, c.notnull, c.pk]), t);
  }
  const vue = (d) => d.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_classe_depart'").get().sql;
  assert.equal(vue(db), vue(courant), 'la vue de la migration est celle de data/schema.sql');
});
