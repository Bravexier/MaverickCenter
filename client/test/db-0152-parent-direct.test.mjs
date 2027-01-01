// Migrations 0152 à 0154 (chantier 5 de la correction de la base, tranche 1, 2026-12-15 : relecture du 2026-12-14, constats C2, C7 et D1) : une sous-ressource vise
// son vrai parent. Structure seule : la migration ne fait que déplacer ce qui est déjà dans la base.
//   - 0152 : race_don, race_don_tableau_colonne / ligne / cellule et race_magie_onglet visent race(id), non race_onglet ;
//   - 0153 : classe_annexe est fondue dans classe_annexe_entree (classe_id, magie_id, rang) ; son texte et son libellé se retrouvent des entrées et de la magie ;
//   - 0154 : monstre_capacite et monstre_attaque ont leur id ('<monstre.id>#capacite:<rang>', '#attaque:<rang>'), monstre_capacite_valeur(capacite_id, numero)
//     et monstre_attaque_type(attaque_id, rang) le citent.
// Le test ne lit aucun contenu : il pose une petite base DANS LA STRUCTURE D'AVANT (le DDL d'avant est écrit ici), y rejoue les trois migrations publiées, puis
// vérifie les lignes, l'identifiant, les gardes (une copie qui s'écarte arrête la migration sans rien écrire) et que la structure obtenue est celle de data/schema.sql.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { vueDuControleDAvant0197 } from './aide-migration-rejouee.mjs';

const racine = trouverRacine();
const lire = (chemin) => readFileSync(join(racine, ...chemin), 'utf8');
const migration = (nom) => lire(['data', 'migrations', nom]);
const M0152 = migration('0152-parent-direct-races.sql');
const M0153 = migration('0153-classe-annexe-fondue.sql');
const M0154 = migration('0154-monstre-id-propre.sql');
const SCHEMA = lire(['data', 'schema.sql']);

const TOUCHEES = ['race_don', 'race_don_tableau_colonne', 'race_don_tableau_ligne', 'race_don_tableau_cellule', 'race_magie_onglet', 'classe_annexe_entree',
  'monstre_attaque', 'monstre_attaque_type', 'monstre_capacite', 'monstre_capacite_valeur'];

// La structure d'avant (sans les CHECK, que les migrations n'ont pas à redire) et les quelques parents que les gardes lisent.
const AVANT = `
  CREATE TABLE famille (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE race (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE race_onglet (race_id TEXT PRIMARY KEY REFERENCES race(id)) STRICT, WITHOUT ROWID;
  CREATE TABLE magie (id TEXT PRIMARY KEY, nom TEXT NOT NULL, ordre INTEGER NOT NULL) STRICT;
  CREATE TABLE classe (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE monstre (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE monstre_capacite_commune (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE type_degats (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE ethnie (id TEXT PRIMARY KEY) STRICT;
  CREATE VIEW v_personnage_controle AS SELECT 1 AS x;
  CREATE TABLE race_don (id TEXT NOT NULL PRIMARY KEY, race_id TEXT NOT NULL REFERENCES race_onglet(race_id), slug TEXT NOT NULL, rang INTEGER NOT NULL, forme TEXT NOT NULL,
    etiquette TEXT, nom TEXT, texte TEXT NOT NULL, ethnie_id TEXT REFERENCES ethnie(id), origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL, remarque TEXT,
    UNIQUE (race_id, slug), UNIQUE (race_id, rang)) STRICT;
  CREATE TABLE race_don_tableau_colonne (race_id TEXT NOT NULL REFERENCES race_onglet(race_id), rang INTEGER NOT NULL, libelle TEXT NOT NULL,
    origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL, PRIMARY KEY (race_id, rang)) STRICT, WITHOUT ROWID;
  CREATE TABLE race_don_tableau_ligne (race_id TEXT NOT NULL REFERENCES race_onglet(race_id), rang INTEGER NOT NULL, ethnie_id TEXT REFERENCES ethnie(id),
    origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL, PRIMARY KEY (race_id, rang)) STRICT, WITHOUT ROWID;
  CREATE TABLE race_don_tableau_cellule (race_id TEXT NOT NULL, ligne INTEGER NOT NULL, colonne INTEGER NOT NULL, valeur TEXT NOT NULL,
    origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL, PRIMARY KEY (race_id, ligne, colonne),
    FOREIGN KEY (race_id, ligne) REFERENCES race_don_tableau_ligne (race_id, rang),
    FOREIGN KEY (race_id, colonne) REFERENCES race_don_tableau_colonne (race_id, rang)) STRICT, WITHOUT ROWID;
  CREATE TABLE race_magie_onglet (race_id TEXT NOT NULL REFERENCES race_onglet(race_id), magie_id TEXT NOT NULL REFERENCES magie(id), rang INTEGER NOT NULL,
    origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL, PRIMARY KEY (race_id, magie_id), UNIQUE (race_id, rang)) STRICT, WITHOUT ROWID;
  CREATE TABLE classe_annexe (classe_id TEXT NOT NULL REFERENCES classe(id), rang INTEGER NOT NULL, libelle TEXT NOT NULL, libelle_cle TEXT NOT NULL,
    magie_id TEXT REFERENCES magie(id), texte TEXT NOT NULL, origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL,
    PRIMARY KEY (classe_id, rang), UNIQUE (classe_id, libelle_cle)) STRICT, WITHOUT ROWID;
  CREATE INDEX classe_annexe_libelle ON classe_annexe (libelle_cle);
  CREATE INDEX classe_annexe_magie_fk ON classe_annexe (magie_id) WHERE magie_id IS NOT NULL;
  CREATE TABLE classe_annexe_entree (id TEXT NOT NULL PRIMARY KEY, classe_id TEXT NOT NULL, annexe_rang INTEGER NOT NULL, rang INTEGER NOT NULL, nom TEXT NOT NULL,
    nom_cle TEXT NOT NULL, type TEXT NOT NULL, type_brut TEXT NOT NULL, limite_brute TEXT, limite_nombre INTEGER, limite_periode TEXT, effet TEXT NOT NULL,
    origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL, remarque TEXT,
    FOREIGN KEY (classe_id, annexe_rang) REFERENCES classe_annexe (classe_id, rang), UNIQUE (classe_id, annexe_rang, rang)) STRICT, WITHOUT ROWID;
  CREATE TABLE monstre_attaque (monstre_id TEXT NOT NULL REFERENCES monstre(id), rang INTEGER NOT NULL, nom TEXT NOT NULL, texte TEXT NOT NULL,
    origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL, PRIMARY KEY (monstre_id, rang)) STRICT, WITHOUT ROWID;
  CREATE TABLE monstre_attaque_type (monstre_id TEXT NOT NULL, attaque_rang INTEGER NOT NULL, rang INTEGER NOT NULL, type TEXT NOT NULL REFERENCES type_degats(id),
    libelle TEXT NOT NULL, PRIMARY KEY (monstre_id, attaque_rang, rang), UNIQUE (monstre_id, attaque_rang, type),
    FOREIGN KEY (monstre_id, attaque_rang) REFERENCES monstre_attaque(monstre_id, rang)) STRICT, WITHOUT ROWID;
  CREATE INDEX monstre_attaque_type_type_fk ON monstre_attaque_type (type);
  CREATE TABLE monstre_capacite (monstre_id TEXT NOT NULL REFERENCES monstre(id), rang INTEGER NOT NULL, prefixe TEXT, ep_min INTEGER,
    capacite_commune_id TEXT NOT NULL REFERENCES monstre_capacite_commune(id), sorts TEXT, origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL,
    PRIMARY KEY (monstre_id, rang)) STRICT, WITHOUT ROWID;
  CREATE INDEX monstre_capacite_commune_id ON monstre_capacite (capacite_commune_id);
  CREATE TABLE monstre_capacite_valeur (monstre_id TEXT NOT NULL, rang INTEGER NOT NULL, numero INTEGER NOT NULL, valeur INTEGER NOT NULL,
    origine TEXT NOT NULL REFERENCES famille(id), source_ref TEXT NOT NULL, PRIMARY KEY (monstre_id, rang, numero),
    FOREIGN KEY (monstre_id, rang) REFERENCES monstre_capacite(monstre_id, rang)) STRICT, WITHOUT ROWID;
`;

/** Une base d'avant (les trois migrations pas encore jouées), avec un exemple de chaque table. Les clés étrangères sont suspendues, comme pour le service. */
function baseDAvant() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(AVANT);
  db.exec(`
    INSERT INTO famille VALUES ('races'), ('classes'), ('monstres');
    INSERT INTO race VALUES ('races/r1'), ('races/r2');
    INSERT INTO race_onglet VALUES ('races/r1'), ('races/r2');
    INSERT INTO magie VALUES ('magies/feu', 'Feu', 2), ('magies/lumiere', 'Lumière', 3);
    INSERT INTO classe VALUES ('classes/c');
    INSERT INTO monstre VALUES ('monstres/x#carte:y');
    INSERT INTO monstre_capacite_commune VALUES ('inerte'), ('minus');
    INSERT INTO type_degats VALUES ('taille'), ('estoc');
    INSERT INTO race_don (id, race_id, slug, rang, forme, etiquette, nom, texte, origine, source_ref)
      VALUES ('races/r1#don:b', 'races/r1', 'b', 2, 'unique', NULL, 'B', 'tb', 'races', 's'), ('races/r1#don:a', 'races/r1', 'a', 1, 'unique', NULL, 'A', 'ta', 'races', 's');
    INSERT INTO race_don_tableau_colonne VALUES ('races/r1', 1, 'col', 'races', 's');
    INSERT INTO race_don_tableau_ligne VALUES ('races/r1', 1, NULL, 'races', 's');
    INSERT INTO race_don_tableau_cellule VALUES ('races/r1', 1, 1, 'v', 'races', 's');
    INSERT INTO race_magie_onglet VALUES ('races/r1', 'magies/feu', 1, 'races', 's'), ('races/r1', 'magies/lumiere', 2, 'races', 's');
    INSERT INTO classe_annexe VALUES ('classes/c', 1, 'FEU', 'feu', 'magies/feu', '(Passif) Un. effet un' || char(10) || '(Actif 2 fois/combat) Deux. effet deux', 'classes', 'p1');
    INSERT INTO classe_annexe VALUES ('classes/c', 2, 'LUMIÈRE', 'lumiere', 'magies/lumiere', '(Passif) Trois. effet trois', 'classes', 'p2');
    INSERT INTO classe_annexe_entree VALUES ('classes/c#entree:feu:un', 'classes/c', 1, 1, 'Un', 'un', 'passif', '(Passif)', NULL, NULL, NULL, 'effet un', 'classes', 'p1', NULL);
    INSERT INTO classe_annexe_entree VALUES ('classes/c#entree:feu:deux', 'classes/c', 1, 2, 'Deux', 'deux', 'actif', '(Actif 2 fois/combat)', '2 fois/combat', 2, 'combat', 'effet deux', 'classes', 'p1', NULL);
    INSERT INTO classe_annexe_entree VALUES ('classes/c#entree:lumiere:trois', 'classes/c', 2, 1, 'Trois', 'trois', 'passif', '(Passif)', NULL, NULL, NULL, 'effet trois', 'classes', 'p2', NULL);
    INSERT INTO monstre_capacite VALUES ('monstres/x#carte:y', 2, NULL, NULL, 'inerte', NULL, 'monstres', 's'), ('monstres/x#carte:y', 10, '[EP2]', 2, 'minus', NULL, 'monstres', 's');
    INSERT INTO monstre_capacite_valeur VALUES ('monstres/x#carte:y', 10, 1, 15, 'monstres', 's'), ('monstres/x#carte:y', 10, 2, 20, 'monstres', 's');
    INSERT INTO monstre_attaque VALUES ('monstres/x#carte:y', 1, 'Pince', 'Pince - 2d10 dégâts de taille/estoc', 'monstres', 's');
    INSERT INTO monstre_attaque_type VALUES ('monstres/x#carte:y', 1, 1, 'taille', 'taille'), ('monstres/x#carte:y', 1, 2, 'estoc', 'estoc');
  `);
  return db;
}
/** Les trois migrations, dans l'ordre ; rend la base et la vue que la 0153 a recréée (retirée ensuite : elle lit des tables que cette petite base n'a pas, et le renommage de la 0154 la relirait). */
function apres(db) {
  db.exec(M0152);
  db.exec(M0153);
  const vue = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'").get().sql;
  db.exec('DROP VIEW v_personnage_controle');
  db.exec(M0154);
  return { db, vue };
}
const fk = (db, t) => db.prepare(`SELECT "table", "from", "to" FROM pragma_foreign_key_list('${t}') ORDER BY id, seq`).all().map((f) => `${f.from}>${f.table}.${f.to}`);
const cols = (db, t) => db.prepare(`SELECT name FROM pragma_table_info('${t}')`).all().map((c) => c.name);

test('0152 : les cinq sous-ressources de race visent race(id) ; les lignes sont celles d\'avant, dans le même ordre', () => {
  const db = baseDAvant();
  const avant = Object.fromEntries(['race_don', 'race_don_tableau_colonne', 'race_don_tableau_ligne', 'race_don_tableau_cellule', 'race_magie_onglet']
    .map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all().map((l) => JSON.stringify(l))]));
  db.exec(M0152);
  for (const t of ['race_don', 'race_don_tableau_colonne', 'race_don_tableau_ligne', 'race_don_tableau_cellule', 'race_magie_onglet']) {
    assert.ok(fk(db, t).includes('race_id>race.id'), `${t} vise race(id)`);
    assert.ok(!fk(db, t).some((c) => c.includes('race_onglet')), `${t} ne vise plus race_onglet`);
    assert.deepEqual(db.prepare(`SELECT * FROM ${t}`).all().map((l) => JSON.stringify(l)).sort(), [...avant[t]].sort(), `${t} : mêmes lignes`);
  }
  // une cellule garde sa ligne et sa colonne
  assert.deepEqual(fk(db, 'race_don_tableau_cellule').filter((c) => c.includes('race_don_tableau')).sort(),
    ['colonne>race_don_tableau_colonne.rang', 'ligne>race_don_tableau_ligne.rang', 'race_id>race_don_tableau_colonne.race_id', 'race_id>race_don_tableau_ligne.race_id']);
  // l'ordre d'insertion (rowid) reste celui d'avant
  assert.deepEqual(db.prepare('SELECT id FROM race_don ORDER BY rowid').all().map((l) => l.id), ['races/r1#don:b', 'races/r1#don:a']);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
});

test('0152 : une race_id qui n\'est pas une race arrête la migration, rien n\'est écrit', () => {
  const db = baseDAvant();
  db.exec("INSERT INTO race_onglet VALUES ('races/fantome'); INSERT INTO race_magie_onglet VALUES ('races/fantome', 'magies/feu', 1, 'races', 's')");
  assert.throws(() => db.exec(M0152), /CHECK constraint failed/);
  assert.ok(fk(db, 'race_magie_onglet').includes('race_id>race_onglet.race_id'), 'la table n\'a pas été refaite');
});

test('0153 : classe_annexe est fondue ; chaque entrée garde son id et prend la magie de sa ligne', () => {
  const db = baseDAvant();
  const avant = db.prepare('SELECT e.id, e.classe_id, a.magie_id, e.rang, e.nom, e.effet FROM classe_annexe_entree e JOIN classe_annexe a ON a.classe_id = e.classe_id AND a.rang = e.annexe_rang ORDER BY e.id').all().map((l) => ({ ...l }));
  db.exec(M0152);
  db.exec(M0153);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'classe_annexe' OR name LIKE 'classe_annexe_libelle' OR name LIKE 'classe_annexe_magie_fk'").get().n, 0);
  assert.deepEqual(cols(db, 'classe_annexe_entree').filter((c) => c === 'annexe_rang' || c === 'magie_id'), ['magie_id']);
  assert.deepEqual(db.prepare('SELECT id, classe_id, magie_id, rang, nom, effet FROM classe_annexe_entree ORDER BY id').all().map((l) => ({ ...l })), avant);
  assert.deepEqual(fk(db, 'classe_annexe_entree').sort(), ['classe_id>classe.id', 'magie_id>magie.id', 'origine>famille.id']);
  assert.ok(db.prepare("SELECT 1 FROM pragma_index_list('classe_annexe_entree') WHERE name = 'classe_annexe_entree_magie_fk'").get(), 'index de la clé étrangère vers magie');
  // la vue de contrôle ne lit plus classe_annexe
  const vue = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'").get().sql;
  assert.ok(!/classe_annexe\b(?!_entree)/.test(vue) && /classe_annexe_entree e/.test(vue));
  // le texte et le libellé d'une ligne se retrouvent (c'est ce que la garde a vérifié)
  assert.equal(db.prepare("SELECT group_concat(ligne, char(10)) AS t FROM (SELECT type_brut || ' ' || nom || '. ' || effet AS ligne FROM classe_annexe_entree WHERE magie_id = 'magies/feu' ORDER BY rang)").get().t,
    '(Passif) Un. effet un\n(Actif 2 fois/combat) Deux. effet deux');
});

test('0153 : la garde arrête la migration si le texte, le libellé ou l\'ordre des lignes ne se retrouvent pas', () => {
  const cas = [
    ['texte', "UPDATE classe_annexe SET texte = texte || ' ' WHERE rang = 1"],
    ['libellé', "UPDATE classe_annexe SET libelle = 'AUTRE' WHERE rang = 2"],
    ['ordre', "UPDATE magie SET ordre = 9 WHERE id = 'magies/feu'"],
    ['magie manquante', 'UPDATE classe_annexe SET magie_id = NULL WHERE rang = 2'],
    ['deux lignes, une magie', "UPDATE classe_annexe SET magie_id = 'magies/feu' WHERE rang = 2"],
  ];
  for (const [quoi, ecart] of cas) {
    const db = baseDAvant();
    db.exec(M0152);
    db.exec(ecart);
    assert.throws(() => db.exec(M0153), /CHECK constraint failed/, quoi);
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'classe_annexe'").get(), `${quoi} : classe_annexe est toujours là`);
  }
});

test('0154 : id propre « <monstre>#capacite:<rang> » et « <monstre>#attaque:<rang> » ; enfants rattachés par lui', () => {
  const db = baseDAvant();
  db.exec(M0154);
  const capacites = db.prepare('SELECT id, rang FROM monstre_capacite ORDER BY rang').all().map((l) => ({ ...l }));
  assert.deepEqual(capacites, [{ id: 'monstres/x#carte:y#capacite:2', rang: 2 }, { id: 'monstres/x#carte:y#capacite:10', rang: 10 }]);
  assert.deepEqual(db.prepare('SELECT id FROM monstre_attaque').all().map((l) => ({ ...l })), [{ id: 'monstres/x#carte:y#attaque:1' }]);
  assert.deepEqual(db.prepare('SELECT capacite_id, numero, valeur FROM monstre_capacite_valeur ORDER BY numero').all().map((l) => ({ ...l })),
    [{ capacite_id: 'monstres/x#carte:y#capacite:10', numero: 1, valeur: 15 }, { capacite_id: 'monstres/x#carte:y#capacite:10', numero: 2, valeur: 20 }]);
  assert.deepEqual(db.prepare('SELECT attaque_id, rang, type FROM monstre_attaque_type ORDER BY rang').all().map((l) => ({ ...l })),
    [{ attaque_id: 'monstres/x#carte:y#attaque:1', rang: 1, type: 'taille' }, { attaque_id: 'monstres/x#carte:y#attaque:1', rang: 2, type: 'estoc' }]);
  assert.deepEqual(fk(db, 'monstre_capacite_valeur').sort(), ['capacite_id>monstre_capacite.id', 'origine>famille.id']);
  assert.deepEqual(fk(db, 'monstre_attaque_type').sort(), ['attaque_id>monstre_attaque.id', 'type>type_degats.id']);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  // l'id est celui de la clé : un rang qui ne correspond pas à l'id est refusé
  assert.throws(() => db.exec("UPDATE monstre_capacite SET rang = 3 WHERE rang = 2"), /CHECK constraint failed/);
  assert.throws(() => db.exec("INSERT INTO monstre_attaque (id, monstre_id, rang, nom, texte, origine, source_ref) VALUES ('autre', 'monstres/x#carte:y', 2, 'n', 't', 'monstres', 's')"), /CHECK constraint failed/);
  // un rang ne s'écrit qu'une fois par carte
  assert.throws(() => db.exec("INSERT INTO monstre_capacite (id, monstre_id, rang, capacite_commune_id, origine, source_ref) VALUES ('monstres/x#carte:y#capacite:2', 'monstres/x#carte:y', 2, 'minus', 'monstres', 's')"), /UNIQUE|constraint/);
});

test('0154 : une valeur ou un type sans parent arrête la migration', () => {
  const orphelines = ["INSERT INTO monstre_capacite_valeur VALUES ('monstres/x#carte:y', 99, 1, 5, 'monstres', 's')",
    "INSERT INTO monstre_attaque_type VALUES ('monstres/x#carte:y', 99, 1, 'taille', 'taille')"];
  for (const sql of orphelines) {
    const db = baseDAvant();
    db.exec(sql);
    assert.throws(() => db.exec(M0154), /CHECK constraint failed/);
    assert.deepEqual(cols(db, 'monstre_capacite').includes('id'), false, 'rien n\'a été écrit');
  }
});

test('structure : la base d\'avant, après les trois migrations, a la structure de data/schema.sql pour les tables touchées', () => {
  const { db, vue } = apres(baseDAvant());
  const schema = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  schema.exec(SCHEMA);
  const forme = (d, t) => ({
    colonnes: d.prepare(`SELECT name, type, "notnull", pk FROM pragma_table_info('${t}')`).all().map((c) => `${c.name} ${c.type} ${c.notnull} ${c.pk}`),
    cles: fk(d, t).sort(),
    index: d.prepare(`SELECT name, "unique", origin, partial FROM pragma_index_list('${t}') ORDER BY name`).all().map((i) => `${i.name.replace(/sqlite_autoindex_.*_(\d+)$/, 'auto$1')} ${i.unique} ${i.origin} ${i.partial}`),
    strict: d.prepare("SELECT strict, wr FROM pragma_table_list WHERE name = ?").get(t),
  });
  // race_magie_onglet n'existe plus dans le schéma (0162 : sa liste est race_magie.rang_onglet) : seule la base d'avant la porte
  for (const t of TOUCHEES.filter((x) => x !== 'race_magie_onglet')) {
    const a = forme(db, t);
    const b = forme(schema, t);
    // le schéma garde les CHECK, l'avant n'en a pas : on compare colonnes, clés, index, STRICT et WITHOUT ROWID
    // la 0166 a ajouté race_don_tableau_colonne.derive : la base d'avant ne l'a pas
    // la 0192 a remplacé monstre_attaque_type.libelle (copie du type, NOT NULL) par libelle_ecriture (écart seulement, facultatif) : la base d'avant a encore `libelle`
    const colonnesDuSchema = t === 'race_don_tableau_colonne' ? b.colonnes.filter((c) => !c.startsWith('derive '))
      : t === 'monstre_attaque_type' ? b.colonnes.map((c) => (c === 'libelle_ecriture TEXT 0 0' ? 'libelle TEXT 1 0' : c)) : b.colonnes;
    assert.deepEqual(a.colonnes, colonnesDuSchema, `${t} : colonnes`);
    assert.deepEqual(a.cles, b.cles, `${t} : clés étrangères`);
    // la 0166 a rendu race_don_ethnie unique (un don par ethnie) : la base d'avant n'a que les trois migrations 0150 à 0152, son index n'est pas encore unique
    const attendu = t === 'race_don' ? b.index.map((i) => i.replace('race_don_ethnie 1 c 1', 'race_don_ethnie 0 c 1')) : b.index;
    assert.deepEqual(a.index, attendu, `${t} : index`);
    assert.deepEqual({ ...a.strict }, { ...b.strict }, `${t} : STRICT, WITHOUT ROWID`);
  }
  assert.equal(schema.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'classe_annexe'").get().n, 0);
  // la vue du schéma est celle de la 0153 (le corps d'une vue se compare mot à mot : db-schema, aide-migration-rejouee), sauf la lecture des magies innées que la
  // 0162 a confiée à v_race_magie_innee (le texte d'avant est remis pour la comparaison)
  // la 0197 a réécrit les contrôles du bouclier (R481) : leur forme d'avant est remise pour la comparaison
  const vueDAujourdhui = vueDuControleDAvant0197(schema.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'").get().sql)
    // la 0206 a ajouté le contrôle d'une arme légendaire sans forme (R524) : retiré pour la comparaison
    .replace(/  -- Arme légendaire dont le bloc[\s\S]*?  UNION ALL\n/, '');
  // la 0178 a monté le plafond de NPM dans magie.npm_plafond (B11) : le texte d'avant (table magie_npm_plafond) est remis pour la comparaison
  const vueDuSchema = vueDAujourdhui
    .replace('magie.npm_plafond : le Potentiel', 'magie_npm_plafond : le Potentiel')
    .replace('LEFT JOIN magie mi ON mi.id = p.magie_innee_id', 'LEFT JOIN magie_npm_plafond mp ON mp.magie_id = p.magie_innee_id')
    .replace('s.niveau > mi.npm_plafond', 's.niveau > mp.npm');
  assert.notEqual(vueDuSchema, vueDAujourdhui, 'la 0178 a bien changé cette lecture');
  const avant0162 = vueDuSchema
    .replace(' (R11, v_race_magie_innee)', ' (R11)')
    .replace('    AND NOT EXISTS (SELECT 1 FROM v_race_magie_innee i WHERE i.race_id = p.race_id AND i.magie_id = p.magie_innee_id)', `    AND CASE WHEN EXISTS (SELECT 1 FROM race_magie_onglet o WHERE o.race_id = p.race_id)
             THEN NOT EXISTS (SELECT 1 FROM race_magie_onglet o WHERE o.race_id = p.race_id AND o.magie_id = p.magie_innee_id)
             ELSE NOT EXISTS (SELECT 1 FROM race_magie rm WHERE rm.race_id = p.race_id AND rm.magie_id = p.magie_innee_id AND rm.accessible = 1)
        END`);
  assert.notEqual(avant0162, vueDuSchema, 'la 0162 a bien changé cette lecture');
  // la 0167 lit les choix de maîtrise par v_personnage_maitrise_choix et les familles proposées par v_maitrise_arme_part_famille (part_id) :
  // le texte d'avant est remis pour la comparaison
  const avant0167 = avant0162
    .replaceAll('FROM v_personnage_maitrise_choix ch', 'FROM personnage_maitrise_choix ch')
    .replaceAll('JOIN v_personnage_maitrise_choix ch', 'JOIN personnage_maitrise_choix ch')
    .replace('SELECT 1 FROM v_maitrise_arme_part_famille o WHERE o.part_id = a.part_id AND', 'SELECT 1 FROM maitrise_arme_part_famille o WHERE o.source_id = a.source_id AND o.rang = a.rang AND')
    .replace('JOIN v_maitrise_arme_part_famille o ON o.part_id = a.part_id AND', 'JOIN maitrise_arme_part_famille o ON o.source_id = a.source_id AND o.rang = a.rang AND');
  assert.notEqual(avant0167, avant0162, 'la 0167 a bien changé ces lectures');
  // (sauf le contrôle « arme_type_degats_choisi », retiré par la 0165 : décision R401, le type physique d'une arme élémentaire ne se choisit plus)
  assert.equal(vue.replace(/  -- Type physique choisi[\s\S]*?  UNION ALL\n/, ''), avant0167);
});

test('schéma : plus aucune clé étrangère vers race_onglet pour une sous-ressource, ni vers classe_annexe ; les parents de monstre ont leur id', () => {
  const schema = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  schema.exec(SCHEMA);
  const visees = schema.prepare("SELECT m.name AS t, f.\"table\" AS vise FROM sqlite_master m, pragma_foreign_key_list(m.name) f WHERE m.type = 'table'").all();
  assert.deepEqual(visees.filter((v) => v.vise === 'race_onglet'), []);
  assert.deepEqual(visees.filter((v) => v.vise === 'classe_annexe'), []);
  for (const t of ['monstre_capacite', 'monstre_attaque']) assert.ok(cols(schema, t).includes('id'), `${t}.id`);
  assert.deepEqual(cols(schema, 'monstre_capacite_valeur').slice(0, 2), ['capacite_id', 'numero']);
  assert.deepEqual(cols(schema, 'monstre_attaque_type').slice(0, 2), ['attaque_id', 'rang']);
});
