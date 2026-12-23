// Migration 0183 (chantier 13, dernière PR ; relecture du 2026-12-14, constats F5, F11, F12) : les fiches enregistrées, un fait un endroit.
//   - les colonnes `prepare*` de personnage_sort deviennent la table 1:1 personnage_sort_prepare (R115, R172, R182) ;
//   - personnage_inventaire et personnage_ceinture (R89) deviennent personnage_objet(personnage_id, lieu, rang) ; le nom reste toujours écrit (R89) ;
//   - les quatre colonnes de portrait de personnage deviennent personnage_portrait (le portrait du bestiaire ne bouge pas).
// Les tables des fiches sont vides dans l'extrait : ce test est la preuve sur base remplie. Il bâtit la structure d'avant (le schéma courant, dont les trois
// remplacements sont refaits à l'ancienne, écrits ici), y pose des fiches de chaque sorte, joue data/migrations/0183-…sql, puis compare ce que la fiche
// lit avant et après : mêmes choix, mêmes lignes de v_personnage_controle, mêmes nombres de fiches ; integrity_check et foreign_key_check propres.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';

const SCHEMA = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(trouverRacine(), 'data', 'migrations', '0183-fiches-sort-prepare-objets-portrait.sql'), 'utf8');
const T = '2026-01-01T00:00:00Z';
const POSTURE = 'guide/postures#posture:offensif';
const IMAGE = 'data:image/webp;base64,AAAA';

/** La structure d'avant 0183 : le schéma courant, dont les tables et colonnes de la migration sont remises dans leur forme d'avant. */
function baseAvant() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  for (const t of ['personnage_sort_prepare', 'personnage_objet', 'personnage_portrait', 'personnage_sort']) db.exec(`DROP TABLE ${t}`);
  db.exec(`
    CREATE TABLE personnage_sort (
      personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE, sort_id TEXT NOT NULL REFERENCES sort(id),
      rang INTEGER NOT NULL CHECK (rang >= 1), niveau_maitrise INTEGER NOT NULL CHECK (niveau_maitrise >= 0),
      prepare INTEGER NOT NULL DEFAULT 0 CHECK (prepare IN (0, 1)),
      prepare_jet INTEGER CHECK (prepare_jet IS NULL OR (prepare = 1 AND prepare_jet BETWEEN 1 AND 100)),
      prepare_posture_id TEXT REFERENCES posture(id) CHECK (prepare_posture_id IS NULL OR prepare = 1),
      prepare_hyper INTEGER NOT NULL DEFAULT 0 CHECK (prepare_hyper IN (0, 1))
        CONSTRAINT personnage_sort_prepare_hyper_avec_prepare CHECK (prepare_hyper = 0 OR prepare = 1),
      prepare_cent INTEGER NOT NULL DEFAULT 0 CHECK (prepare_cent IN (0, 1))
        CONSTRAINT personnage_sort_prepare_cent_avec_prepare_hyper CHECK (prepare_cent = 0 OR prepare_hyper = 1),
      prepare_critique INTEGER
        CONSTRAINT personnage_sort_prepare_critique_avec_prepare CHECK (prepare_critique IS NULL OR prepare = 1)
        CONSTRAINT personnage_sort_prepare_critique_bornes CHECK (prepare_critique IS NULL OR prepare_critique BETWEEN 1 AND 15),
      PRIMARY KEY (personnage_id, sort_id), UNIQUE (personnage_id, rang)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX personnage_sort_sort ON personnage_sort (sort_id);
    CREATE UNIQUE INDEX personnage_sort_prepare ON personnage_sort (personnage_id) WHERE prepare = 1;
    CREATE TABLE personnage_inventaire (
      personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE, rang INTEGER NOT NULL CHECK (rang >= 1),
      nom TEXT NOT NULL CHECK (length(nom) > 0), quantite INTEGER NOT NULL CHECK (quantite >= 1), ressource_id TEXT REFERENCES ressource(id),
      PRIMARY KEY (personnage_id, rang)
    ) STRICT, WITHOUT ROWID;
    CREATE TABLE personnage_ceinture (
      personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE, rang INTEGER NOT NULL CHECK (rang BETWEEN 1 AND 3),
      nom TEXT NOT NULL CHECK (length(nom) > 0), quantite INTEGER NOT NULL CHECK (quantite >= 0), ressource_id TEXT REFERENCES ressource(id),
      PRIMARY KEY (personnage_id, rang)
    ) STRICT, WITHOUT ROWID;
    ALTER TABLE personnage ADD COLUMN portrait TEXT CHECK (portrait IS NULL OR (portrait GLOB 'data:image/*' AND length(portrait) <= 700000));
    ALTER TABLE personnage ADD COLUMN portrait_x REAL CHECK (portrait_x IS NULL OR portrait_x BETWEEN 0 AND 1);
    ALTER TABLE personnage ADD COLUMN portrait_y REAL CHECK (portrait_y IS NULL OR portrait_y BETWEEN 0 AND 1);
    ALTER TABLE personnage ADD COLUMN portrait_zoom REAL CHECK (portrait_zoom IS NULL OR portrait_zoom BETWEEN 1 AND 4);`);
  const ins = (table, ligne) => {
    const cles = Object.keys(ligne);
    db.prepare(`INSERT INTO ${table} (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`).run(...Object.values(ligne));
  };
  return { db, ins };
}

const fiche = (ins, id, nature, extra = {}) => ins('personnage', {
  id, nature, proprietaire_id: nature === 'joueur' ? 'u-essai' : null, visibilite: nature === 'joueur' ? 'privee' : 'tous', nom: id, mode_classe: 'mono', xp: 0,
  alignement_loyal: 0, alignement_chaotique: 0, alignement_bon: 0, alignement_mauvais: 0, bourse_pp: 0, bourse_ro: 0, bourse_rf: 0, ambidextrie: 0, cree_le: T, modifie_le: T, ...extra,
});
const sort = (ins, personnage_id, sort_id, rang, extra = {}) => ins('personnage_sort', { personnage_id, sort_id, rang, niveau_maitrise: 1, ...extra });
const ressource = (ins, id, nom) => ins('ressource', { id, genre: 'materiel', nom, nom_cle: nom.toLowerCase(), page_id: 'pages/essai', origine: 'equipement', source_ref: 'essai' });

/** Des fiches de chaque sorte, dans la structure d'avant ; la migration est jouée par `baseRemplie`. */
function baseRemplie() {
  const b = baseAvant();
  const { db, ins } = b;
  ins('posture', { id: POSTURE, nom: 'Offensif', ordre: 1, libelle_fiche: 'OFFENSIF', description: 'essai', origine: 'fiche', source_ref: 'essai' });
  ressource(ins, 'ressources/corde', 'Corde');
  ressource(ins, 'ressources/carquois', 'Carquois');
  ressource(ins, 'ressources/torche', 'Torche');
  // un prétiré sans rien, et un joueur sans rien
  fiche(ins, 'p-vide', 'pretire');
  fiche(ins, 'j-vide', 'joueur');
  // sort préparé : jet, posture, hyper, cent, critique ; les autres sorts de la fiche ne le sont pas
  fiche(ins, 'p-sorts', 'pretire');
  sort(ins, 'p-sorts', 'sorts/a', 1);
  sort(ins, 'p-sorts', 'sorts/b', 2, { prepare: 1, prepare_jet: 87, prepare_posture_id: POSTURE, prepare_hyper: 1, prepare_cent: 1, prepare_critique: 15 });
  sort(ins, 'p-sorts', 'sorts/c', 3);
  // préparé sans rien noté, préparé en hyper seulement, critique 1, jet 1 et 100
  fiche(ins, 'j-sorts', 'joueur');
  sort(ins, 'j-sorts', 'sorts/a', 1, { prepare: 1 });
  fiche(ins, 'j-hyper', 'joueur');
  sort(ins, 'j-hyper', 'sorts/a', 1, { prepare: 1, prepare_jet: 1, prepare_hyper: 1, prepare_critique: 1 });
  sort(ins, 'j-hyper', 'sorts/b', 2);
  fiche(ins, 'j-cent', 'joueur');
  sort(ins, 'j-cent', 'sorts/a', 1, { prepare: 1, prepare_jet: 100, prepare_hyper: 1, prepare_cent: 1 });
  // aucun sort préparé : rien ne doit naître
  fiche(ins, 'j-aucun', 'joueur');
  sort(ins, 'j-aucun', 'sorts/a', 1);
  // sac et ceinture : objet du catalogue de nom identique, de nom différent (dont la casse), hors catalogue, quantité 0 en ceinture
  fiche(ins, 'p-objets', 'pretire');
  ins('personnage_inventaire', { personnage_id: 'p-objets', rang: 1, nom: 'Corde', quantite: 2, ressource_id: 'ressources/corde' });
  ins('personnage_inventaire', { personnage_id: 'p-objets', rang: 2, nom: 'Corde de chanvre', quantite: 1, ressource_id: 'ressources/corde' });
  ins('personnage_inventaire', { personnage_id: 'p-objets', rang: 3, nom: 'Une clé étrange', quantite: 1, ressource_id: null });
  ins('personnage_inventaire', { personnage_id: 'p-objets', rang: 7, nom: 'corde', quantite: 5, ressource_id: 'ressources/corde' });
  ins('personnage_ceinture', { personnage_id: 'p-objets', rang: 1, nom: 'Carquois', quantite: 0, ressource_id: 'ressources/carquois' });
  ins('personnage_ceinture', { personnage_id: 'p-objets', rang: 3, nom: 'Potion maison', quantite: 3, ressource_id: null });
  fiche(ins, 'j-objets', 'joueur');
  ins('personnage_inventaire', { personnage_id: 'j-objets', rang: 1, nom: 'Torche', quantite: 4, ressource_id: 'ressources/torche' });
  ins('personnage_ceinture', { personnage_id: 'j-objets', rang: 2, nom: 'Torche', quantite: 1, ressource_id: 'ressources/torche' });
  // portrait : avec cadrage, sans cadrage, sans portrait (le cadrage seul n'a pas de sens : le logo)
  fiche(ins, 'p-portrait', 'pretire', { portrait: IMAGE, portrait_x: 0.25, portrait_y: 0.75, portrait_zoom: 2.5 });
  fiche(ins, 'j-portrait', 'joueur', { portrait: IMAGE });
  fiche(ins, 'j-bornes', 'joueur', { portrait: IMAGE, portrait_x: 0, portrait_y: 1, portrait_zoom: 4 });
  fiche(ins, 'j-cadrage', 'joueur', { portrait_x: 0.4, portrait_y: 0.6, portrait_zoom: 3 }); // cadrage sans image : pas de ligne, la fiche reste (le logo)
  ins('personnage_partage', { personnage_id: 'j-portrait', utilisateur_id: 'u-essai' });
  const lire = (sql) => db.prepare(sql).all().map((r) => ({ ...r }));
  const avant = {
    fiches: lire('SELECT id, nature, nom FROM personnage ORDER BY id'),
    sorts: lire(`SELECT personnage_id, sort_id, rang, niveau_maitrise FROM personnage_sort ORDER BY 1, 2`),
    prepares: lire(`SELECT personnage_id, sort_id, prepare_jet AS jet, prepare_posture_id AS posture_id, prepare_hyper AS hyper, prepare_cent AS cent, prepare_critique AS critique
      FROM personnage_sort WHERE prepare = 1 ORDER BY 1`),
    sac: lire('SELECT personnage_id, rang, nom, quantite, ressource_id FROM personnage_inventaire ORDER BY 1, 2'),
    ceinture: lire('SELECT personnage_id, rang, nom, quantite, ressource_id FROM personnage_ceinture ORDER BY 1, 2'),
    portraits: lire(`SELECT id AS personnage_id, portrait AS image, portrait_x AS x, portrait_y AS y, portrait_zoom AS zoom FROM personnage WHERE portrait IS NOT NULL ORDER BY 1`),
    controle: lire('SELECT * FROM v_personnage_controle ORDER BY 1, 2, 3'),
    partages: lire('SELECT * FROM personnage_partage'),
  };
  db.exec(MIGRATION);
  return { db, ins, avant, lire };
}

test('0183 : aucune fiche perdue ni changée, base saine', () => {
  const { db, avant, lire } = baseRemplie();
  assert.deepEqual(lire('SELECT id, nature, nom FROM personnage ORDER BY id'), avant.fiches);
  assert.deepEqual(lire('SELECT personnage_id, sort_id, rang, niveau_maitrise FROM personnage_sort ORDER BY 1, 2'), avant.sorts);
  assert.ok(avant.controle.length > 0, 'des lignes de contrôle à comparer');
  assert.deepEqual(lire('SELECT * FROM v_personnage_controle ORDER BY 1, 2, 3'), avant.controle, 'mêmes lignes de contrôle');
  assert.deepEqual(lire('SELECT * FROM personnage_partage'), avant.partages);
  assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check), ['ok']);
  // les fiches d'essai n'ont ni compte ni sort au catalogue : seules les clés des tables que la migration pose sont vérifiées (toutes présentes ici)
  for (const t of ['personnage_sort_prepare', 'personnage_objet', 'personnage_portrait']) assert.deepEqual(db.prepare(`PRAGMA foreign_key_check(${t})`).all(), [], t);
});

test('0183 (F5, R115, R172, R182) : une ligne personnage_sort_prepare par sort préparé, les mêmes valeurs, rien d’autre ; plus de colonnes prepare*', () => {
  const { db, avant, lire } = baseRemplie();
  const apres = lire('SELECT personnage_id, sort_id, jet, posture_id, hyper, cent, critique FROM personnage_sort_prepare ORDER BY 1');
  assert.deepEqual(apres, avant.prepares);
  assert.equal(apres.length, 4, 'p-sorts, j-sorts, j-hyper, j-cent ; ni j-aucun ni les sorts non préparés');
  assert.ok(apres.some((p) => p.cent === 1 && p.hyper === 1 && p.critique === 15 && p.jet === 87), 'préparé au 100 % : tout est gardé');
  assert.ok(apres.some((p) => p.personnage_id === 'j-sorts' && p.jet === null && p.posture_id === null && p.critique === null), 'préparé sans rien noté');
  const colonnes = db.prepare("SELECT name FROM pragma_table_info('personnage_sort')").all().map((c) => c.name);
  assert.deepEqual(colonnes, ['personnage_id', 'sort_id', 'rang', 'niveau_maitrise']);
  assert.equal(db.prepare("SELECT type FROM sqlite_master WHERE name = 'personnage_sort_prepare' AND type = 'index'").get(), undefined, 'l’index de même nom est retiré');
});

test('0183 (F5) : les règles du sort préparé tiennent sans « prepare = 1 » (un par fiche, hyper, cent, bornes, clé composite en cascade)', () => {
  const { db, ins } = baseRemplie();
  fiche(ins, 'j-regles', 'joueur');
  sort(ins, 'j-regles', 'sorts/a', 1);
  sort(ins, 'j-regles', 'sorts/b', 2);
  const poser = (ligne) => ins('personnage_sort_prepare', { personnage_id: 'j-regles', sort_id: 'sorts/a', ...ligne });
  db.exec('PRAGMA foreign_keys = ON');
  assert.throws(() => poser({ sort_id: 'sorts/introuvable' }), /FOREIGN KEY/i, 'un sort qui n’est pas de la fiche');
  assert.throws(() => poser({ cent: 1, hyper: 0 }), /personnage_sort_prepare_cent_avec_hyper|CHECK/);
  assert.throws(() => poser({ critique: 16 }), /personnage_sort_prepare_critique_bornes/);
  assert.throws(() => poser({ critique: 0 }), /personnage_sort_prepare_critique_bornes/);
  assert.throws(() => poser({ jet: 0 }), /CHECK/);
  assert.throws(() => poser({ jet: 101 }), /CHECK/);
  assert.throws(() => poser({ hyper: 2 }), /CHECK/);
  poser({ jet: 50, critique: 15, hyper: 1, cent: 1 });
  assert.throws(() => poser({ sort_id: 'sorts/b' }), /UNIQUE|PRIMARY/, 'un seul sort préparé par fiche (R115)');
  db.prepare("DELETE FROM personnage_sort WHERE personnage_id = 'j-regles' AND sort_id = 'sorts/a'").run();
  assert.equal(db.prepare("SELECT count(*) AS n FROM personnage_sort_prepare WHERE personnage_id = 'j-regles'").get().n, 0, 'le sort retiré emporte sa préparation (R42)');
});

test('0183 (F11, R89) : sac et ceinture dans personnage_objet, nom gardé tel quel (y compris identique au catalogue, et après renommage de la ressource)', () => {
  const { db, avant, lire } = baseRemplie();
  const lu = (lieu) => lire(`SELECT personnage_id, rang, nom, quantite, ressource_id FROM personnage_objet WHERE lieu = '${lieu}' ORDER BY 1, 2`);
  assert.deepEqual(lu('sac'), avant.sac);
  assert.deepEqual(lu('ceinture'), avant.ceinture);
  const noms = Object.fromEntries(lire("SELECT personnage_id || ':' || lieu || ':' || rang AS k, nom FROM personnage_objet").map((r) => [r.k, r.nom]));
  assert.equal(noms['p-objets:sac:1'], 'Corde', 'nom identique au catalogue : gardé');
  assert.equal(noms['p-objets:sac:2'], 'Corde de chanvre', 'nom différent : gardé');
  assert.equal(noms['p-objets:sac:3'], 'Une clé étrange', 'hors catalogue : gardé');
  assert.equal(noms['p-objets:sac:7'], 'corde', 'seule la casse change : gardé (au caractère près)');
  assert.equal(noms['p-objets:ceinture:1'], 'Carquois');
  assert.equal(noms['p-objets:ceinture:3'], 'Potion maison');
  db.prepare("UPDATE ressource SET nom = 'Carquois renommé' WHERE id = 'ressources/carquois'").run();
  assert.equal(lire("SELECT nom FROM personnage_objet WHERE personnage_id = 'p-objets' AND lieu = 'ceinture' AND rang = 1")[0].nom, 'Carquois', 'ressource renommée : la fiche garde l’ancien nom (R89)');
  assert.equal(lire("SELECT quantite FROM personnage_objet WHERE personnage_id = 'p-objets' AND lieu = 'ceinture' AND rang = 1")[0].quantite, 0, 'quantité 0 en ceinture gardée (R89)');
  assert.equal(lire('SELECT count(*) AS n FROM personnage_objet')[0].n, avant.sac.length + avant.ceinture.length, 'aucun objet perdu ni ajouté');
  for (const t of ['personnage_inventaire', 'personnage_ceinture']) assert.equal(db.prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(t), undefined, `${t} est retirée`);
});

test('0183 (F11) : les bornes du sac et de la ceinture tiennent dans personnage_objet', () => {
  const { db, ins } = baseRemplie();
  fiche(ins, 'j-bornes-objets', 'joueur');
  db.exec('PRAGMA foreign_keys = ON');
  const poser = (ligne) => ins('personnage_objet', { personnage_id: 'j-bornes-objets', lieu: 'sac', rang: 1, nom: 'X', quantite: 1, ...ligne });
  assert.throws(() => poser({ quantite: 0 }), /CHECK/, 'sac : quantité >= 1');
  assert.throws(() => poser({ rang: 0 }), /CHECK/);
  assert.throws(() => poser({ lieu: 'ceinture', rang: 4 }), /CHECK/, 'ceinture : rang 1 à 3');
  assert.throws(() => poser({ lieu: 'ceinture', quantite: -1 }), /CHECK/);
  assert.throws(() => poser({ lieu: 'poche' }), /CHECK/);
  assert.throws(() => poser({ nom: null, ressource_id: null }), /NOT NULL/, 'le nom est toujours écrit (R89)');
  assert.throws(() => poser({ nom: '' }), /CHECK/);
  assert.throws(() => poser({ ressource_id: 'ressources/introuvable' }), /FOREIGN KEY/i);
  poser({ lieu: 'ceinture', rang: 3, quantite: 0 });
  poser({ ressource_id: 'ressources/corde', rang: 9 });
  assert.throws(() => poser({ ressource_id: 'ressources/corde', rang: 9 }), /UNIQUE|PRIMARY/);
  poser({ rang: 1 });
  db.prepare("DELETE FROM personnage WHERE id = 'j-bornes-objets'").run();
  assert.equal(db.prepare("SELECT count(*) AS n FROM personnage_objet WHERE personnage_id = 'j-bornes-objets'").get().n, 0, 'cascade avec la fiche');
});

test('0183 (F12) : le portrait de la fiche et son cadrage, une ligne seulement pour une fiche qui a une image ; le bestiaire n’est pas touché', () => {
  const { db, avant, lire } = baseRemplie();
  assert.deepEqual(lire('SELECT personnage_id, image, x, y, zoom FROM personnage_portrait ORDER BY 1'), avant.portraits);
  assert.equal(avant.portraits.length, 3);
  assert.equal(db.prepare("SELECT count(*) AS n FROM personnage_portrait WHERE personnage_id = 'j-cadrage'").get().n, 0, 'un cadrage sans image n’a pas de ligne');
  assert.ok(db.prepare("SELECT 1 FROM personnage WHERE id = 'j-cadrage'").get(), 'la fiche au cadrage seul est gardée');
  const colonnes = db.prepare("SELECT name FROM pragma_table_info('personnage')").all().map((c) => c.name);
  assert.ok(!colonnes.some((c) => c.startsWith('portrait')), 'plus de colonne portrait dans personnage');
  for (const t of ['monstre', 'monstre_espece']) {
    assert.ok(db.prepare(`SELECT 1 FROM pragma_table_info('${t}') WHERE name IN ('portrait', 'portrait_x', 'portrait_y', 'portrait_zoom') GROUP BY 1 HAVING count(*) = 4`).get(), `${t} garde son portrait`);
  }
  db.exec('PRAGMA foreign_keys = ON');
  const poser = (ligne) => db.prepare('INSERT INTO personnage_portrait (personnage_id, image, x, y, zoom) VALUES (?, ?, ?, ?, ?)').run('p-vide', ...ligne);
  assert.throws(() => poser([null, null, null, null]), /NOT NULL/);
  assert.throws(() => poser(['http://exemple', null, null, null]), /CHECK/);
  assert.throws(() => poser([`data:image/webp;base64,${'A'.repeat(700000)}`, null, null, null]), /CHECK/);
  assert.throws(() => poser([IMAGE, 1.5, null, null]), /CHECK/);
  assert.throws(() => poser([IMAGE, null, -0.1, null]), /CHECK/);
  assert.throws(() => poser([IMAGE, null, null, 0.9]), /CHECK/);
  assert.throws(() => poser([IMAGE, null, null, 4.1]), /CHECK/);
  poser([IMAGE, 0, 1, 4]);
  db.prepare("DELETE FROM personnage WHERE id = 'p-vide'").run();
  assert.equal(db.prepare("SELECT count(*) AS n FROM personnage_portrait WHERE personnage_id = 'p-vide'").get().n, 0, 'cascade avec la fiche');
});

test('0183 : la structure rejouée est celle de data/schema.sql (tables et colonnes des trois remplacements)', () => {
  const { db } = baseRemplie();
  const neuf = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  neuf.exec(SCHEMA);
  for (const t of ['personnage', 'personnage_sort', 'personnage_sort_prepare', 'personnage_objet', 'personnage_portrait']) {
    const colonnes = (d) => d.prepare(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${t}') ORDER BY cid`).all().map((c) => ({ ...c }));
    const cles = (d) => d.prepare(`SELECT "table", "from", "to", on_delete FROM pragma_foreign_key_list('${t}') ORDER BY "table", "from"`).all().map((c) => ({ ...c }));
    assert.deepEqual(colonnes(db), colonnes(neuf), `${t} : colonnes`);
    assert.deepEqual(cles(db), cles(neuf), `${t} : clés étrangères`);
  }
});
