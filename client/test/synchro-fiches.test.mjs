// Synchronisation des fiches de la production vers le site de dev (décision R405 ; scripts/synchro-fiches-lib.mjs, scripts/synchro-fiches.mjs ; docs/serveur.md).
// Les bases d'essai sont fabriquées depuis data/schema.sql ; aucune valeur de règle ou de contenu n'est lue. Lancer :
//   node --test test/synchro-fiches.test.mjs
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { PARTIES_DE_FICHE } from '../src/lib/fiche-format.mjs';
import {
  ErreurDeSynchro, NIVEAU_D_UN_COMPTE_CREE, TABLES_HORS_PERIMETRE, ecrireLaTrace, lireLaTrace, recenserLesTables, synchroniserLesFiches,
} from '../scripts/synchro-fiches-lib.mjs';

const SCHEMA = readFileSync(fileURLToPath(new URL('../../data/schema.sql', import.meta.url)), 'utf8');
const CLI = fileURLToPath(new URL('../scripts/synchro-fiches.mjs', import.meta.url));
const T0 = '2026-10-10T00:00:00Z';
const T1 = '2026-11-11T00:00:00Z';

function baseVide(dossier, nom, { cles = true } = {}) {
  const chemin = join(dossier, nom);
  const db = new DatabaseSync(chemin);
  db.exec(SCHEMA);
  db.exec(`PRAGMA foreign_keys = ${cles ? 'ON' : 'OFF'}`);
  return { db, chemin };
}

/** Une fiche minimale (toutes les colonnes obligatoires ; les références au contenu restent NULL sauf demande). */
function poserUneFiche(db, id, { nature = 'joueur', proprietaire = null, nom = `Fiche ${id}`, cree = T0, plus = {} } = {}) {
  const l = {
    id, nature, proprietaire_id: nature === 'pretire' ? null : proprietaire, visibilite: nature === 'pretire' ? 'tous' : 'privee', nom, mode_classe: 'mono', xp: 0,
    alignement_loyal: 0, alignement_chaotique: 0, alignement_bon: 0, alignement_mauvais: 0, bourse_pp: 0, bourse_ro: 0, bourse_rf: 0, ambidextrie: 0, cree_le: cree, modifie_le: cree, ...plus,
  };
  const cols = Object.keys(l);
  db.prepare(`INSERT INTO personnage (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => l[c]));
}
const poserUneAction = (db, id, action, restants) => db.prepare('INSERT INTO personnage_action_usage (personnage_id, action_id, restants) VALUES (?, ?, ?)').run(id, action, restants);
const ids = (db, table = 'personnage') => db.prepare(`SELECT id FROM ${table} ORDER BY id`).all().map((l) => l.id);
const actions = (db, id) => db.prepare('SELECT action_id, restants FROM personnage_action_usage WHERE personnage_id = ? ORDER BY action_id').all(id).map((l) => ({ ...l }));
const partages = (db, id) => db.prepare('SELECT u.discord_id FROM personnage_partage p JOIN utilisateur u ON u.id = p.utilisateur_id WHERE p.personnage_id = ? ORDER BY 1').all(id).map((l) => l.discord_id);

/**
 * Le monde d'essai. Production : comptes a, b, c ; fiches P1 (de a, partagée à b, 2 actions), P2 (prétiré), P3 (de c, référence un contenu que le dev n'a pas), P4 (de a, nouvelle),
 * P5 (collision d'identifiant avec une fiche du dev), P6 (déjà sur le dev sans trace : la même). Dev : compte a (niveau mj, autre identifiant), un compte dont l'id est celui de b
 * en production ; fiches P1 (modifiée sur le dev, une action en trop, inscrite à un groupe), P5 (autre fiche), P6, D1 (créée sur le dev), D2 (reçue de la production, supprimée depuis).
 */
function monde(dossier) {
  const prod = baseVide(dossier, 'prod.db', { cles: false });
  const dev = baseVide(dossier, 'dev.db');
  const a = poserUnCompte(prod.db, 'prod-a', 'A', T0);
  const b = poserUnCompte(prod.db, 'prod-b', 'B', T0, { niveau: 'createur' });
  const c = poserUnCompte(prod.db, 'prod-c', 'C', T0);
  poserUnCompte(dev.db, 'dev-a', 'A (dev)', T0, { discord_id: a.discord_id, niveau: 'mj' });
  poserUnCompte(dev.db, 'prod-b', 'Autre', T0); // même identifiant que le compte b de la production, autre personne

  poserUneFiche(prod.db, 'P1', { proprietaire: 'prod-a', nom: 'P1 prod' });
  poserUneAction(prod.db, 'P1', 'x', 1);
  poserUneAction(prod.db, 'P1', 'y', 2);
  prod.db.prepare('INSERT INTO personnage_partage (personnage_id, utilisateur_id) VALUES (?, ?)').run('P1', 'prod-b');
  poserUneFiche(prod.db, 'P2', { nature: 'pretire', nom: 'P2 prétiré' });
  poserUneFiche(prod.db, 'P3', { proprietaire: 'prod-c', nom: 'P3 contenu absent', plus: { race_id: 'race-que-le-dev-n-a-pas' } });
  poserUneFiche(prod.db, 'P4', { proprietaire: 'prod-a', nom: 'P4 neuve' });
  poserUneFiche(prod.db, 'P5', { proprietaire: 'prod-a', nom: 'P5 prod', cree: T1 });
  poserUneFiche(prod.db, 'P6', { proprietaire: 'prod-a', nom: 'P6 prod' });

  poserUneFiche(dev.db, 'P1', { proprietaire: 'dev-a', nom: 'P1 modifiée sur le dev' });
  poserUneAction(dev.db, 'P1', 'x', 9);
  poserUneAction(dev.db, 'P1', 'z', 3);
  dev.db.prepare("INSERT INTO groupe (id, nom, nature, cree_le) VALUES ('g1', 'Table', 'one_shot', ?)").run(T0);
  dev.db.prepare("INSERT INTO groupe_membre (groupe_id, utilisateur_id, role, personnage_id, rejoint_le) VALUES ('g1', 'dev-a', 'joueur', 'P1', ?)").run(T0);
  poserUneFiche(dev.db, 'P5', { proprietaire: 'dev-a', nom: 'P5 du dev', cree: T0 });
  poserUneFiche(dev.db, 'P6', { proprietaire: 'dev-a', nom: 'P6 dev' });
  poserUneFiche(dev.db, 'D1', { proprietaire: 'dev-a', nom: 'D1 dev seulement' });
  poserUneFiche(dev.db, 'D2', { proprietaire: 'dev-a', nom: 'D2 supprimée en prod' });
  const trace = join(dossier, 'trace.json');
  ecrireLaTrace(trace, { P1: T0, D2: T0 });
  prod.db.close();
  dev.db.close();
  return { prod: prod.chemin, dev: dev.chemin, trace, a, b, c, sauvegardes: join(dossier, 'sauvegardes') };
}
const ouvrir = (chemin) => { const db = new DatabaseSync(chemin); db.exec('PRAGMA foreign_keys = ON'); return db; };

describe('synchro des fiches : le schéma est couvert (R405)', () => {
  const { db } = baseVide(dossierTemporaire('synchro-schema'), 'schema.db');

  it('toute table qui cite personnage est une partie copiée, ou hors périmètre', () => {
    const r = recenserLesTables(db);
    const connues = new Set([...r.filles.map((f) => f.table), ...TABLES_HORS_PERIMETRE]);
    const citantes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name)
      .filter((t) => db.prepare(`PRAGMA foreign_key_list("${t}")`).all().some((c) => c.table === 'personnage'));
    assert.ok(citantes.length > 0);
    for (const t of citantes) assert.ok(connues.has(t), `la table ${t} cite personnage : la déclarer partie de fiche (ON DELETE CASCADE) ou hors périmètre (TABLES_HORS_PERIMETRE), et le dire dans docs/serveur.md`);
    assert.deepEqual(r.horsPerimetre.map((h) => h.table).sort(), [...TABLES_HORS_PERIMETRE].sort());
  });

  it('aucune table ne cite une partie de fiche (une petite-fille ne serait pas copiée)', () => {
    assert.deepEqual(recenserLesTables(db).petitesFilles, []);
  });

  it('les parties de fiche du service (PARTIES_DE_FICHE) sont toutes recensées, avec leurs colonnes de compte', () => {
    const filles = new Map(recenserLesTables(db).filles.map((f) => [f.table, f]));
    for (const table of Object.values(PARTIES_DE_FICHE)) assert.ok(filles.has(table), table);
    assert.deepEqual(filles.get('personnage_partage').utilisateurs, ['utilisateur_id']);
  });
});

describe('synchro des fiches : règles (R405)', () => {
  it('prod écrase, supprimé en prod = effacé du dev, dev seul intact, comptes retrouvés par Discord, collisions signalées', (t) => {
    const m = monde(dossierTemporaire('synchro-regles', { t }));
    const r = synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace, sauvegardes: m.sauvegardes, maintenant: new Date('2026-12-01T10:00:00Z') });
    const dev = ouvrir(m.dev);
    try {
      assert.deepEqual(ids(dev), ['D1', 'P1', 'P2', 'P4', 'P5', 'P6']); // D2 effacée, P3 non copiée, D1 intacte
      assert.equal(dev.prepare("SELECT nom FROM personnage WHERE id = 'P1'").get().nom, 'P1 prod'); // la prod écrase
      assert.deepEqual(actions(dev, 'P1'), [{ action_id: 'x', restants: 1 }, { action_id: 'y', restants: 2 }]); // les parties aussi, sans reste
      assert.equal(dev.prepare("SELECT nom FROM personnage WHERE id = 'D1'").get().nom, 'D1 dev seulement');
      assert.equal(dev.prepare("SELECT nom FROM personnage WHERE id = 'P5'").get().nom, 'P5 du dev'); // collision : intacte
      assert.equal(dev.prepare("SELECT nom FROM personnage WHERE id = 'P6'").get().nom, 'P6 prod'); // même fiche sans trace : adoptée
      assert.equal(dev.prepare("SELECT nature, proprietaire_id FROM personnage WHERE id = 'P2'").get().proprietaire_id, null);
      // les comptes : a retrouvé par Discord (niveau intact), b créé sous un nouvel identifiant (« prod-b » est pris par une autre personne)
      const compteA = dev.prepare('SELECT id, niveau, nom_affichage FROM utilisateur WHERE discord_id = ?').get(m.a.discord_id);
      assert.deepEqual({ ...compteA }, { id: 'dev-a', niveau: 'mj', nom_affichage: 'A (dev)' });
      assert.equal(dev.prepare("SELECT id FROM personnage WHERE id = 'P4'").get() !== undefined && dev.prepare("SELECT proprietaire_id FROM personnage WHERE id = 'P4'").get().proprietaire_id, 'dev-a');
      const compteB = dev.prepare('SELECT id, niveau FROM utilisateur WHERE discord_id = ?').get(m.b.discord_id);
      assert.notEqual(compteB.id, 'prod-b');
      assert.equal(compteB.niveau, NIVEAU_D_UN_COMPTE_CREE);
      assert.deepEqual(partages(dev, 'P1'), [m.b.discord_id]);
      assert.equal(dev.prepare("SELECT niveau FROM utilisateur WHERE id = 'prod-b'").get().niveau, 'joueur'); // l'autre personne n'a pas bougé
      // le compte c n'est pas créé : sa seule fiche n'a pas été copiée
      assert.equal(dev.prepare('SELECT 1 FROM utilisateur WHERE discord_id = ?').get(m.c.discord_id), undefined);
      // l'inscription à un groupe survit au remplacement
      assert.equal(dev.prepare("SELECT personnage_id FROM groupe_membre WHERE groupe_id = 'g1'").get().personnage_id, 'P1');
      assert.equal(dev.prepare('PRAGMA foreign_key_check').all().length, 0);
    } finally {
      dev.close();
    }
    // le rapport
    assert.deepEqual(r.supprimees.map((s) => s.id), ['D2']);
    assert.deepEqual(r.creees.map((s) => s.id).sort(), ['P2', 'P4']);
    assert.deepEqual(r.remplacees.map((s) => s.id), ['P1']);
    assert.deepEqual(r.adoptees.map((s) => s.id), ['P6']);
    assert.deepEqual(r.non_copiees.map((s) => s.id).sort(), ['P3', 'P5']);
    assert.match(r.non_copiees.find((n) => n.id === 'P5').raison, /collision/);
    assert.equal(r.utilisateurs_crees.length, 1);
    // la trace : ce qui vient de la prod seulement
    assert.deepEqual(Object.keys(lireLaTrace(m.trace)).sort(), ['P1', 'P2', 'P4', 'P6']);
    // la sauvegarde du dev, prise avant d'écrire : elle a encore D2 et le nom du dev
    const sauvegarde = new DatabaseSync(r.sauvegarde, { readOnly: true });
    assert.deepEqual(sauvegarde.prepare('SELECT id FROM personnage ORDER BY id').all().map((l) => l.id), ['D1', 'D2', 'P1', 'P5', 'P6']);
    sauvegarde.close();
  });

  it('une seconde passe ne change rien ; une fiche retirée de la prod ensuite est effacée, une fiche du dev seul reste', (t) => {
    const m = monde(dossierTemporaire('synchro-deux-passes', { t }));
    synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace });
    const r2 = synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace });
    assert.equal(r2.creees.length + r2.supprimees.length + r2.adoptees.length, 0);
    assert.deepEqual(r2.remplacees.map((s) => s.id).sort(), ['P1', 'P2', 'P4', 'P6']);
    const prod = new DatabaseSync(m.prod);
    prod.exec("DELETE FROM personnage WHERE id IN ('P1', 'P2')");
    prod.close();
    const r3 = synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace });
    assert.deepEqual(r3.supprimees.map((s) => s.id).sort(), ['P1', 'P2']);
    const dev = ouvrir(m.dev);
    assert.deepEqual(ids(dev), ['D1', 'P4', 'P5', 'P6']);
    assert.equal(dev.prepare("SELECT personnage_id FROM groupe_membre WHERE groupe_id = 'g1'").get().personnage_id, null); // fiche supprimée : inscription vidée par le schéma
    assert.equal(dev.prepare('SELECT COUNT(*) n FROM personnage_action_usage').get().n, 0); // ses parties sont parties avec elle
    dev.close();
    assert.deepEqual(Object.keys(lireLaTrace(m.trace)).sort(), ['P4', 'P6']);
  });

  it('à blanc : même rapport, aucune écriture, ni la base, ni la trace, ni une sauvegarde', (t) => {
    const m = monde(dossierTemporaire('synchro-a-blanc', { t }));
    const avant = readFileSync(m.dev);
    const traceAvant = readFileSync(m.trace, 'utf8');
    const r = synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace, aBlanc: true, sauvegardes: m.sauvegardes });
    assert.equal(r.a_blanc, true);
    assert.deepEqual(r.supprimees.map((s) => s.id), ['D2']);
    assert.deepEqual(readFileSync(m.dev), avant);
    assert.equal(readFileSync(m.trace, 'utf8'), traceAvant);
    assert.equal(existsSync(m.sauvegardes), false);
    const reel = synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace });
    for (const cle of ['creees', 'remplacees', 'adoptees', 'supprimees', 'non_copiees', 'utilisateurs_crees']) {
      assert.deepEqual(reel[cle].map((x) => x.id ?? x.discord_id).sort(), r[cle].map((x) => x.id ?? x.discord_id).sort(), cle);
    }
  });

  it('les sauvegardes du dev sont limitées', (t) => {
    const m = monde(dossierTemporaire('synchro-sauvegardes', { t }));
    for (let i = 0; i < 4; i += 1) synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace, sauvegardes: m.sauvegardes, garder: 2, maintenant: new Date(Date.UTC(2026, 11, 1, 10, 0, i)) });
    assert.deepEqual(readdirSync(m.sauvegardes), ['vivante-20261201-100002.db', 'vivante-20261201-100003.db']);
  });

  it('un schéma qui diffère : colonnes communes copiées, le reste dit dans le rapport', (t) => {
    const m = monde(dossierTemporaire('synchro-schema-different', { t }));
    const prod = new DatabaseSync(m.prod);
    prod.exec('ALTER TABLE personnage ADD COLUMN colonne_future TEXT');
    prod.exec("UPDATE personnage SET colonne_future = 'x'");
    prod.close();
    const r = synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace });
    assert.deepEqual(r.colonnes_ignorees.personnage, ['colonne_future']);
    assert.ok(r.remplacees.some((f) => f.id === 'P1'));
  });

  it('refuse sans rien écrire : trace illisible, copie de la production vide', (t) => {
    const m = monde(dossierTemporaire('synchro-refus', { t }));
    const avant = readFileSync(m.dev);
    writeFileSync(m.trace, '{ pas du json');
    assert.throws(() => synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace }), ErreurDeSynchro);
    ecrireLaTrace(m.trace, { P1: T0 });
    const prod = new DatabaseSync(m.prod);
    prod.exec('PRAGMA foreign_keys = OFF; DELETE FROM personnage');
    prod.close();
    assert.throws(() => synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace }), /aucune fiche/);
    assert.deepEqual(readFileSync(m.dev), avant);
    assert.throws(() => synchroniserLesFiches({ prod: join(m.prod, 'absente.db'), dev: m.dev, trace: m.trace }), ErreurDeSynchro);
  });
});

describe('synchro des fiches : la galerie (R450)', () => {
  it('R450 : la copie des fiches laisse la galerie du site de dev intacte', (t) => {
    const m = monde(dossierTemporaire('synchro-galerie', { t }));
    const E = '0123456789abcdef';
    const poser = (chemin, fiche, nom, liens) => {
      const db = ouvrir(chemin);
      const id = `fiche:${fiche}:${E}`;
      db.prepare("INSERT INTO galerie_image (id, source, personnage_id, empreinte, genre, nom, modifiee_le) VALUES (?, 'fiche', ?, ?, 'artiste', ?, ?)").run(id, fiche, E, nom, T0);
      liens.forEach((url, i) => db.prepare('INSERT INTO galerie_lien (image_id, rang, url) VALUES (?, ?, ?)').run(id, i + 1, url));
      db.close();
    };
    poser(m.dev, 'P1', 'du dev', ['https://a.test/', 'https://b.test/']);
    poser(m.dev, 'D2', 'du dev', ['https://c.test/']);
    poser(m.prod, 'P1', 'de la production', []);
    synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace, sauvegardes: m.sauvegardes, maintenant: new Date('2026-12-01T10:00:00Z') });
    const dev = ouvrir(m.dev);
    try {
      assert.deepEqual(dev.prepare('SELECT personnage_id, nom FROM galerie_image ORDER BY 1').all().map((l) => ({ ...l })), [{ personnage_id: 'P1', nom: 'du dev' }]);
      assert.deepEqual(dev.prepare('SELECT url FROM galerie_lien ORDER BY image_id, rang').all().map((l) => l.url), ['https://a.test/', 'https://b.test/']);
    } finally {
      dev.close();
    }
  });
});

describe('synchro des fiches : la production d’avant la migration 0197 (R481)', () => {
  it('le matériau unique de la production devient une ligne sur le dev (classe de la forme, 1 sans forme), sans être dit ignoré, et remplace celui du dev', (t) => {
    const m = monde(dossierTemporaire('synchro-bouclier', { t }));
    const prod = new DatabaseSync(m.prod, { enableForeignKeyConstraints: false });
    prod.exec(`DROP VIEW v_personnage_controle; DROP TABLE personnage_bouclier_materiau; ALTER TABLE personnage ADD COLUMN bouclier_materiau_id TEXT;`);
    prod.exec(`UPDATE personnage SET bouclier_classe_id = 'pavoi', bouclier_materiau_id = 'fer' WHERE id = 'P1';
      UPDATE personnage SET bouclier_materiau_id = 'fer' WHERE id = 'P4';`);
    prod.close();
    const dev = new DatabaseSync(m.dev, { enableForeignKeyConstraints: false });
    dev.exec(`INSERT INTO bouclier_classe (id, nom, classe, prix, prix_brut, categorie_brut, origine, source_ref) VALUES ('pavoi', 'Pavois', 5, 1, '1', 'x', 'equipement', 'essai');
      INSERT INTO materiau_bouclier (ressource_id, stats_brut, solidite, ordre, origine, source_ref) VALUES ('fer', 'x', 1, 1, 'equipement', 'essai'), ('bois', 'x', 1, 2, 'equipement', 'essai');
      INSERT INTO personnage_bouclier_materiau VALUES ('P1', 1, 'bois', 3), ('P1', 2, 'fer', 2);`);
    dev.close();
    const r = synchroniserLesFiches({ prod: m.prod, dev: m.dev, trace: m.trace });
    assert.equal(r.colonnes_ignorees.personnage, undefined);
    assert.deepEqual(r.non_copiees.filter((n) => ['P1', 'P4'].includes(n.id)), []);
    const lu = ouvrir(m.dev);
    try {
      assert.deepEqual(lu.prepare('SELECT personnage_id, rang, materiau_id, quantite FROM personnage_bouclier_materiau ORDER BY 1, 2').all().map((l) => ({ ...l })), [
        { personnage_id: 'P1', rang: 1, materiau_id: 'fer', quantite: 5 },
        { personnage_id: 'P4', rang: 1, materiau_id: 'fer', quantite: 1 },
      ]);
    } finally {
      lu.close();
    }
  });
});

describe('synchro des fiches : l\'appelant', () => {
  it('écrit le rapport et rend 0 ; sans argument, rend 2', (t) => {
    const m = monde(dossierTemporaire('synchro-cli', { t }));
    const rapport = join(m.sauvegardes, '..', 'rapport.json');
    const ok = spawnSync(process.execPath, ['--no-warnings', CLI, '--prod', m.prod, '--dev', m.dev, '--trace', m.trace, '--rapport', rapport], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /fiche\(s\) dans la production/);
    assert.equal(JSON.parse(readFileSync(rapport, 'utf8')).format, 'maverick-synchro-fiches-rapport/1');
    assert.equal(spawnSync(process.execPath, ['--no-warnings', CLI], { encoding: 'utf8' }).status, 2);
  });
});
