// Migration 0206 (R524) : personnage_arme reconstruite pour les armes légendaires. Sur place (fiches recopiées à l'identique, même structure que
// data/schema.sql), un refus par CHECK, le contrôle d'une forme disparue, et les retraits (objet supprimé, arme d'origine supprimée : sur le site de dev et à la
// reconstruction). L'objet d'essai est posé par le test ; aucun contenu n'est épinglé.
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { noterLesRetraits, nouveauxRetraitsDeFiches, retirerDesFiches } from '../serveur/fiches-retraits.mjs';
import { retirerLesElementsDesFiches } from '../serveur/fiches-retraits-elements.mjs';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { trouverRacine } from '../src/lib/donnees.mjs';
import { cheminDImport, reglesDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire, fichierTemporaire } from './aide-dossier-temporaire.mjs';

const lire = (...chemin) => readFileSync(join(trouverRacine(), 'data', ...chemin), 'utf8');
const SCHEMA = lire('schema.sql');
const MIGRATION = lire('migrations', '0206-armes-legendaires-sur-la-fiche.sql');
const TABLE_D_AVANT = `CREATE TABLE personnage_arme (
  personnage_id                TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  rang                         INTEGER NOT NULL CHECK (rang IN (1, 2)),
  arme_id                      TEXT    REFERENCES arme(id),
  materiau_id                  TEXT    REFERENCES materiau_arme(ressource_id),
  amelioration_id              TEXT    REFERENCES amelioration_equipement(id),
  arme_elementaire_id          TEXT    REFERENCES arme_elementaire(id),
  effet_en_plus                TEXT,
  durabilite                   INTEGER CHECK (durabilite >= 0),
  type_degats_choisi           TEXT    CHECK (type_degats_choisi IN ('taille', 'estoc', 'frappe')),
  PRIMARY KEY (personnage_id, rang),
  CHECK ((arme_id IS NULL) <> (arme_elementaire_id IS NULL)),
  CHECK (materiau_id IS NULL OR arme_id IS NOT NULL),
  CHECK (type_degats_choisi IS NULL OR arme_elementaire_id IS NOT NULL)
) STRICT, WITHOUT ROWID;`;

function base() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}

test('0206 sur place : les lignes d’avant recopiées à l’identique, la structure de data/schema.sql, la vue des contrôles recréée', () => {
  const avant = base();
  const vue = avant.prepare("SELECT sql FROM sqlite_master WHERE name = 'v_personnage_controle'").get().sql;
  const vueDAvant = vue.replace(/  -- Arme légendaire dont le bloc[\s\S]*?  UNION ALL\n/, '');
  assert.notEqual(vueDAvant, vue);
  avant.exec(`DROP VIEW v_personnage_controle; DROP TABLE personnage_arme; ${TABLE_D_AVANT} ${vueDAvant};`);
  avant.exec("INSERT INTO personnage_arme (personnage_id, rang, arme_id, materiau_id, effet_en_plus, durabilite) VALUES ('p', 1, 'a', 'm', 'Gravé', 3)");
  avant.exec("INSERT INTO personnage_arme (personnage_id, rang, arme_elementaire_id) VALUES ('p', 2, 'e')");
  avant.exec(MIGRATION);
  assert.deepEqual(comparerLesSchemas(avant, base()), []);
  const lignes = avant.prepare('SELECT * FROM personnage_arme ORDER BY rang').all().map((l) => ({ ...l }));
  const neuf = { objet_legendaire_id: null, objet_legendaire_rang: null, arme_origine_id: null, nombre: null };
  assert.deepEqual(lignes, [
    { personnage_id: 'p', rang: 1, arme_id: 'a', materiau_id: 'm', amelioration_id: null, arme_elementaire_id: null, effet_en_plus: 'Gravé', durabilite: 3, ...neuf },
    { personnage_id: 'p', rang: 2, arme_id: null, materiau_id: null, amelioration_id: null, arme_elementaire_id: 'e', effet_en_plus: null, durabilite: null, ...neuf },
  ]);
});

test('0206 : un refus par CHECK ; une forme disparue est signalée, jamais refusée', () => {
  const db = base();
  const inserer = (l) => db.prepare(`INSERT INTO personnage_arme (personnage_id, rang, ${Object.keys(l).join(', ')}) VALUES ('p', 1, ${Object.keys(l).map(() => '?').join(', ')})`).run(...Object.values(l));
  const legendaire = { objet_legendaire_id: 'lore/essai', objet_legendaire_rang: 2 };
  for (const refus of [
    { arme_id: 'a', arme_elementaire_id: 'e' }, { arme_id: 'a', ...legendaire }, { effet_en_plus: 'rien' }, { objet_legendaire_id: 'lore/essai' },
    { arme_id: 'a', objet_legendaire_rang: 1 }, { objet_legendaire_id: 'lore/essai', objet_legendaire_rang: 0 }, { arme_id: 'a', arme_origine_id: 'b' },
    { arme_id: 'a', nombre: 1 }, { ...legendaire, nombre: -1 }, { ...legendaire, materiau_id: 'm' }, { arme_elementaire_id: 'e', materiau_id: 'm' },
  ]) assert.throws(() => inserer(refus), /CHECK/, JSON.stringify(refus));
  inserer({ ...legendaire, arme_origine_id: 'a', materiau_id: 'm', nombre: 0 });
  db.exec("INSERT INTO objet_legendaire_bloc (page_id, rang) VALUES ('lore/essai', 1)");
  const controle = () => db.prepare("SELECT detail FROM v_personnage_controle WHERE regle = 'arme_legendaire_sans_forme'").all().map((r) => r.detail);
  assert.deepEqual(controle(), ['1 : lore/essai#2']);
  db.exec("INSERT INTO objet_legendaire_bloc (page_id, rang, titre) VALUES ('lore/essai', 2, 'Forme')");
  assert.deepEqual(controle(), []);
});

// ------------------------------------------------------------------------------------------------------------------------------------ retraits (R42)
const regles = reglesDImport();
const OBJET = 'lore/objet-d-essai';
const dossier = dossierTemporaire('fiches-legendaires');

function reglesAvecUnObjet(nom) {
  const chemin = fichierTemporaire(nom, 'fiches-legendaires');
  copyFileSync(cheminDImport(), chemin);
  const db = new DatabaseSync(chemin, { enableForeignKeyConstraints: false });
  const page = { ...db.prepare("SELECT * FROM page WHERE id GLOB 'lore/?*' LIMIT 1").get(), id: OBJET, titre: 'Lame d’essai' };
  for (const c of ['slug', 'adresse']) if (c in page) page[c] = 'objet-d-essai';
  db.prepare(`INSERT INTO page (${Object.keys(page).join(', ')}) VALUES (${Object.keys(page).map(() => '?').join(', ')})`).run(...Object.values(page));
  db.prepare("INSERT INTO objet_legendaire (page_id, categorie, arme_origine) VALUES (?, 'arme', 'Choisir')").run(OBJET);
  db.prepare("INSERT INTO objet_legendaire_bloc (page_id, rang, degats) VALUES (?, 1, '+5')").run(OBJET);
  db.close();
  return chemin;
}
// une arme du catalogue que rien d'autre ne cite : elle peut disparaître d'une copie des règles
const ARME = (() => {
  const db = new DatabaseSync(cheminDImport(), { readOnly: true });
  try {
    return db.prepare(`SELECT a.id, a.nom FROM arme a WHERE NOT EXISTS (SELECT 1 FROM arme_elementaire e WHERE e.arme_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM objet_legendaire_bloc b WHERE b.arme_id = a.id) ORDER BY a.id LIMIT 1`).get();
  } finally {
    db.close();
  }
})();

function avecDeuxArmes(chemin) {
  const db = ouvrirBaseVivante(chemin);
  db.prepare(`INSERT INTO personnage (id, nom, nature, visibilite, mode_classe, xp, alignement_loyal, alignement_chaotique, alignement_bon, alignement_mauvais, bourse_pp, bourse_ro,
    bourse_rf, ambidextrie, cree_le, modifie_le) VALUES ('p', 'Porteuse', 'pretire', 'tous', 'mono', 0, 0, 0, 0, 0, 0, 0, 0, 0, '2027-01-01T00:00:00Z', '2027-01-01T00:00:00Z')`).run();
  db.prepare("INSERT INTO personnage_arme (personnage_id, rang, objet_legendaire_id, objet_legendaire_rang, arme_origine_id, materiau_id) VALUES ('p', 1, ?, 1, ?, ?)")
    .run(OBJET, ARME.id, regles.materiau_arme_defaut);
  return db;
}
const armes = (db) => db.prepare("SELECT objet_legendaire_id, arme_origine_id, materiau_id FROM personnage_arme WHERE personnage_id = 'p'").all().map((l) => ({ ...l }));
const notes = (db) => db.prepare("SELECT notes FROM personnage WHERE id = 'p'").get().notes;

test('site de dev : l’arme d’origine supprimée, la légendaire reste sans elle ni matériau ; l’objet supprimé, la ligne part ; chaque fois noté', () => {
  const { chemin } = preparerBaseVivante({ regles: reglesAvecUnObjet('site.db'), dossier: join(dossier, 'site') });
  const db = avecDeuxArmes(chemin);
  try {
    let acc = retirerDesFiches(db, { armes: [ARME.id] }, nouveauxRetraitsDeFiches());
    assert.deepEqual(armes(db), [{ objet_legendaire_id: OBJET, arme_origine_id: null, materiau_id: null }]);
    noterLesRetraits(db, acc, '2027-01-01T10:00:00Z');
    assert.ok(notes(db).includes(`l’arme d’origine « ${ARME.nom} » de l’arme « Lame d’essai » (arme 1)`), notes(db));
    acc = retirerLesElementsDesFiches(db, new Map([['objet_legendaire', [OBJET]]]), nouveauxRetraitsDeFiches());
    assert.deepEqual(armes(db), []);
    noterLesRetraits(db, acc, '2027-01-01T11:00:00Z');
    assert.ok(notes(db).split('\n').at(-1).includes('l’arme « Lame d’essai » (arme 1) n’existe plus'), notes(db));
  } finally {
    db.close();
  }
});

test('reconstruction : arme d’origine absente des nouvelles règles, puis objet absent', () => {
  const ou = join(dossier, 'reconstruction');
  const avant = reglesAvecUnObjet('avant.db');
  avecDeuxArmes(preparerBaseVivante({ regles: avant, dossier: ou }).chemin).close();
  const sansArme = fichierTemporaire('sans-arme.db', 'fiches-legendaires');
  copyFileSync(avant, sansArme);
  let regle = new DatabaseSync(sansArme, { enableForeignKeyConstraints: false });
  regle.prepare('DELETE FROM arme_degats WHERE arme_id = ?').run(ARME.id);
  regle.prepare('DELETE FROM arme WHERE id = ?').run(ARME.id);
  regle.close();
  let r = preparerBaseVivante({ regles: sansArme, dossier: ou });
  let db = ouvrirBaseVivante(r.chemin);
  assert.deepEqual(armes(db), [{ objet_legendaire_id: OBJET, arme_origine_id: null, materiau_id: null }]);
  assert.match(notes(db), /l’arme d’origine « .* » de l’arme « Lame d’essai »/);
  db.close();
  const sansObjet = fichierTemporaire('sans-objet.db', 'fiches-legendaires');
  copyFileSync(sansArme, sansObjet);
  regle = new DatabaseSync(sansObjet, { enableForeignKeyConstraints: false });
  regle.prepare('DELETE FROM objet_legendaire_bloc WHERE page_id = ?').run(OBJET);
  regle.prepare('DELETE FROM objet_legendaire WHERE page_id = ?').run(OBJET);
  regle.close();
  r = preparerBaseVivante({ regles: sansObjet, dossier: ou });
  db = ouvrirBaseVivante(r.chemin);
  assert.deepEqual(armes(db), []);
  assert.match(notes(db).split('\n').at(-1), /l’arme « Lame d’essai » \(arme 1\) n’existe plus/);
  db.close();
});

test('reconstruction d’une base vivante d’avant les objets légendaires (sans leurs tables) : elle passe, sans rien noter', () => {
  const ou = join(dossier, 'avant-0203');
  const regles1 = reglesAvecUnObjet('avant-0203.db');
  const { chemin } = preparerBaseVivante({ regles: regles1, dossier: ou });
  const ancienne = new DatabaseSync(chemin, { enableForeignKeyConstraints: false });
  ancienne.exec('DROP VIEW v_personnage_controle; DROP TABLE objet_legendaire_bloc;');
  ancienne.close();
  const nouvelles = fichierTemporaire('apres-0203.db', 'fiches-legendaires');
  copyFileSync(regles1, nouvelles);
  const regle = new DatabaseSync(nouvelles, { enableForeignKeyConstraints: false });
  regle.prepare("UPDATE race SET nom = nom || ' (essai)' WHERE id = 'races/humain'").run();
  regle.close();
  assert.equal(preparerBaseVivante({ regles: nouvelles, dossier: ou }).refaite, true);
});
