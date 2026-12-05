// La note de version et le type en colonne, les synonymes sur l'élément (chantier 4 des mots-clés, migration 0137, docs/chantier-type-et-synonymes.md §2) :
// la production reste à la structure 136 (tables mot_cle_categorie et mot_cle_synonyme), le site de dev passe à la 137 (mot_cle.categorie_id, table
// synonyme tenue par l'élément). La note lit les deux structures sous les mêmes tables logiques (serveur/notes-de-version.mjs#lireTables) : une valeur
// seulement déplacée ne fait aucune ligne, une valeur vraiment changée se dit comme avant. Bases SQLite fabriquées depuis le schéma (noms inventés), la
// vraie migration appliquée à la copie « dev ».
//   node --test test/notes-de-version-type-et-synonymes.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lireTables } from '../serveur/notes-de-version.mjs';
import { installerLePlan } from '../src/lib/livres.mjs';
import { comparerBases, estUneTableAutre, TABLES_LUES } from '../src/lib/notes-de-version.mjs';
import { normalize } from '../src/lib/text.mjs';
import { testRetireAvecLesMixtes } from './aide-sortie-du-contenu.mjs';

const testDeLaMixte = testRetireAvecLesMixtes(import.meta.url);

installerLePlan([{ id: 'onglet-essai', titre: 'Onglet d’essai', ouverture: 'guide/regle-essai', entrees: [{ page: 'guide/regle-essai' }] }]);

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
/** La 0137 est mixte : elle sort du dépôt avec les mixtes ; seuls les tests déclarés dans RETIRES_AVEC_LES_MIXTES la lisent. */
const migration = () => readFileSync(join(RACINE, 'data', 'migrations', '0137-type-et-synonymes-sur-l-element.sql'), 'utf8');
/** Le SQL de la vue `v_mot_cle`, tel que la migration la refait (la structure 136 la porte à l'identique). */
const vueDuMotCle = () => /CREATE VIEW v_mot_cle AS[^;]*;/.exec(migration())[0];
const PAGE = 'guide/regle-essai';
const SORT = 'magies/magie-d-essai#sort:boule';

/** Une base à la structure 136 : un mot-clé de page (deux synonymes), un de sort (un synonyme), un à repère (aucun) ; les types 1, 2 et 1. */
function baseAncienne() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  db.exec(`DROP VIEW v_mot_cle;
    DROP VIEW v_mot_cle_synonyme;
    DROP TABLE synonyme;
    DROP INDEX mot_cle_par_categorie;
    CREATE TABLE mot_cle__136 (
      id INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),
      cle TEXT NOT NULL UNIQUE CHECK (length(cle) > 0 AND cle NOT GLOB '*[^a-z0-9-]*' AND cle NOT GLOB '*--*' AND cle NOT GLOB '-*' AND cle NOT GLOB '*-'),
      verrou INTEGER NOT NULL DEFAULT 0 CHECK (verrou IN (0,1)),
      monnaie_id TEXT UNIQUE REFERENCES monnaie(id) ON DELETE SET NULL
    ) STRICT;
    DROP TABLE mot_cle;
    ALTER TABLE mot_cle__136 RENAME TO mot_cle;
    CREATE TABLE mot_cle_categorie (
      mot_cle_id INTEGER NOT NULL REFERENCES mot_cle(id) ON DELETE CASCADE,
      categorie_id INTEGER NOT NULL REFERENCES categorie_mot_cle(id) ON DELETE RESTRICT,
      PRIMARY KEY (mot_cle_id, categorie_id)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX mot_cle_categorie_categorie ON mot_cle_categorie (categorie_id);
    CREATE TABLE mot_cle_synonyme (
      id INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),
      mot_cle_id INTEGER NOT NULL REFERENCES mot_cle(id) ON DELETE CASCADE,
      libelle TEXT NOT NULL CHECK (length(libelle) > 0),
      libelle_cle TEXT NOT NULL UNIQUE CHECK (length(libelle_cle) > 0 AND libelle_cle NOT GLOB '*[^a-z0-9-]*' AND libelle_cle NOT GLOB '*--*' AND libelle_cle NOT GLOB '-*' AND libelle_cle NOT GLOB '*-'),
      ordre INTEGER NOT NULL CHECK (ordre >= 0)
    ) STRICT;
    CREATE INDEX mot_cle_synonyme_mot_cle ON mot_cle_synonyme (mot_cle_id, ordre);
    ${vueDuMotCle()}`);
  db.exec(`INSERT INTO famille (id, libelle, ordre) VALUES ('docs', 'Essai docs', 1), ('magies', 'Essai magies', 2);
    INSERT INTO type_page (id, libelle, singulier, salon_discord, description, ordre) VALUES ('guide', 'Essai', 'essai', 'essai', 'Essai.', 1), ('magies', 'Essai', 'essai', 'essai', 'Essai.', 2);
    INSERT INTO page (id, type, slug, titre, titre_cle, corps_md, statut, origine) VALUES ('magies/magie-d-essai', 'magies', 'magie-d-essai', 'Magie d’essai', 'magie-d-essai', '', 'draft', 'magies');
    INSERT INTO magie (id, nom, nom_cle, onglet, ordre, origine, source_ref, mono_magie) VALUES ('magies/magie-d-essai', 'Magie d’essai', 'magie-d-essai', 'Essai', 1, 'magies', 'essai', 0);`);
  for (const [id, libelle] of [[1, 'Essai un'], [2, 'Essai deux'], [3, 'Essai trois']]) {
    db.prepare('INSERT INTO categorie_mot_cle (id, libelle, libelle_cle) VALUES (?, ?, ?)').run(id, libelle, normalize(libelle));
  }
  const motCle = (id, cle, categorie) => {
    db.prepare('INSERT INTO mot_cle (id, cle) VALUES (?, ?)').run(id, cle);
    db.prepare('INSERT INTO mot_cle_categorie (mot_cle_id, categorie_id) VALUES (?, ?)').run(id, categorie);
  };
  const synonyme = (id, motCleId, libelle, ordre) => db.prepare('INSERT INTO mot_cle_synonyme (id, mot_cle_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, ?)')
    .run(id, motCleId, libelle, normalize(libelle), ordre);
  motCle(1, 'regle-essai', 1);
  db.prepare(`INSERT INTO page (id, type, slug, titre, titre_cle, corps_md, statut, origine, mot_cle_id) VALUES (?, 'guide', 'regle-essai', 'Règle d’essai', 'regle-d-essai', '', 'draft', 'docs', 1)`).run(PAGE);
  motCle(2, 'boule-essai', 2);
  db.prepare(`INSERT INTO sort (id, magie_id, nom, nom_cle, niveau, ordre, type_brut, ic_direct, imparable, inesquivable, cout_brut, cout_chakra, portee_brut, portee_nature,
    zone_brut, zone_forme, origine, source_ref, mot_cle_id) VALUES (?, 'magies/magie-d-essai', 'Boule d’essai', 'boule-d-essai', 1, 1, 'Attaque', 0, 0, 0, '3', 3, 'Vue', 'vue', '1', 'unique',
    'magies', 'essai', 2)`).run(SORT);
  motCle(3, 'rubrique-essai', 1);
  db.prepare("INSERT INTO repere (mot_cle_id, nom, adresse) VALUES (3, 'Rubrique d’essai', '/regles/')").run();
  synonyme(20, 1, 'Essai p-un', 0);
  synonyme(50, 1, 'Essai p-deux', 1);
  synonyme(30, 2, 'Essai s-un', 0);
  return db;
}

/** La même base passée à la structure 137 (la vraie migration). */
function baseNouvelle() {
  const db = baseAncienne();
  db.exec(migration());
  return db;
}

const lire = (db) => lireTables(db, TABLES_LUES, { autres: true });
const lignesDe = (ref, dev) => comparerBases(lire(ref), lire(dev));
const motsCles = (lignes) => lignes.filter((l) => l.domaine === 'mots-cles');

testDeLaMixte('type et synonymes : production à la structure 136, dev à la 137, mêmes valeurs → aucune ligne (rien de fantôme)', () => {
  const dev = baseNouvelle();
  assert.equal(dev.prepare("SELECT 1 FROM sqlite_master WHERE name = 'mot_cle_synonyme'").get(), undefined, 'la base de dev n’a plus les tables d’avant');
  assert.deepEqual(lignesDe(baseAncienne(), dev), []);
  assert.deepEqual(lignesDe(dev, baseAncienne()), [], 'dans l’autre sens aussi');
});

testDeLaMixte('type et synonymes : lireTables rend les mêmes tables logiques des deux côtés, et ne garde pas la table synonyme', () => {
  const ancienne = lire(baseAncienne()).tables;
  const nouvelle = lire(baseNouvelle()).tables;
  const synonymes = (t) => t.mot_cle_synonyme.map((s) => [s.id, s.mot_cle_id, s.libelle, s.libelle_cle, s.ordre]).sort((p, q) => p[0] - q[0]);
  const types = (t) => t.mot_cle_categorie.map((c) => [c.mot_cle_id, c.categorie_id]).sort((p, q) => p[0] - q[0]);
  assert.deepEqual(synonymes(nouvelle), synonymes(ancienne));
  assert.deepEqual(types(nouvelle), types(ancienne));
  assert.equal(nouvelle.synonyme, undefined);
});

test('type et synonymes : la table synonyme est lue avec les tables décrites, jamais dite comme « autre table »', () => {
  assert.ok(TABLES_LUES.includes('synonyme'));
  assert.equal(estUneTableAutre('synonyme'), false, 'lue, donc jamais dite comme « autre table »');
});

testDeLaMixte('type et synonymes : un synonyme ou un type vraiment changé sur le site de dev se dit comme avant (une ligne par mot-clé et par champ, neutre)', () => {
  const dev = baseNouvelle();
  dev.prepare('DELETE FROM synonyme WHERE id = 50').run(); // « Essai p-deux » retiré de la page
  dev.prepare("INSERT INTO synonyme (id, repere_id, libelle, libelle_cle, ordre) VALUES (60, 3, 'Essai r-un', 'essai-r-un', 0)").run(); // ajouté au repère
  dev.prepare('UPDATE mot_cle SET categorie_id = 3 WHERE id = 2').run(); // le sort change de type
  const vues = motsCles(lignesDe(baseAncienne(), dev)).map((l) => [l.entite, l.champ, l.nature, l.avant, l.apres, l.sens]).sort((p, q) => p[0].localeCompare(q[0], 'fr') || p[1].localeCompare(q[1], 'fr'));
  assert.deepEqual(vues, [
    ['Boule d’essai', 'Catégories', 'modifie', 'Essai deux', 'Essai trois', 'neutre'],
    ['Règle d’essai', 'Synonymes', 'modifie', 'Essai p-un, Essai p-deux', 'Essai p-un', 'neutre'],
    ['Rubrique d’essai', 'Synonymes', 'ajoute', null, 'Essai r-un', 'neutre'],
  ]);
});

testDeLaMixte('type et synonymes : deux bases à la structure 137 se comparent comme deux bases à la 136', () => {
  const ref = baseNouvelle();
  const dev = baseNouvelle();
  dev.prepare('UPDATE synonyme SET ordre = 5 WHERE id = 20').run(); // « Essai p-un » passe après « Essai p-deux »
  const vues = motsCles(lignesDe(ref, dev)).map((l) => [l.entite, l.champ, l.avant, l.apres]);
  assert.deepEqual(vues, [['Règle d’essai', 'Synonymes', 'Essai p-un, Essai p-deux', 'Essai p-deux, Essai p-un']]);
});
