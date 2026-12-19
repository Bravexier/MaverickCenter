// Migration 0145 (chantier 2 de la correction de la base, 2026-12-14) : 48 index sans lecteur retirés, 9 index ajoutés (huit clés étrangères sans index et la lecture
// de historique_modification par version), vue v_capacite_partagee et colonne v_niveau.puissance_magique_max_feuille retirées. Structure seule : aucune valeur écrite.
// Relevé, méthode et preuves : docs/sql/index-releve-0145.md. Le plan d'une requête se lit sur le schéma vide : la base n'est jamais analysée, ses plans ne
// dépendent pas des lignes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { trouverRacine } from '../src/lib/donnees.mjs';

const racine = trouverRacine();
const MIGRATION = readFileSync(join(racine, 'data', 'migrations', '0145-index-et-vues-sans-lecteur.sql'), 'utf8');
const SCHEMA = readFileSync(join(racine, 'data', 'schema.sql'), 'utf8');

/** Les index retirés, tels que le schéma 144 les définissait : [nom, 'table (colonnes) [WHERE …]']. */
const RETIRES = [
  ['accessoire_effet_bonus', 'accessoire_effet (bonus_cible, bonus_valeur) WHERE bonus_cible IS NOT NULL'],
  ['arme_cout', 'arme (cout_ro) WHERE cout_ro IS NOT NULL'],
  ['arme_nom_cle', 'arme (nom_cle)'],
  ['armure_ap_am', 'armure (ap, am)'],
  ['armure_nom_cle', 'armure (nom_cle)'],
  ['armure_type', 'armure (type)'],
  ['bouclier_ap_am', 'bouclier (ap, am)'],
  ['capacite_limite', 'capacite (limite_periode, limite_nombre) WHERE limite_nombre IS NOT NULL'],
  ['capacite_nom_cle', 'capacite (nom_cle)'],
  ['capacite_type', 'capacite (type)'],
  ['creature_sante', 'creature (sante_valeur)'],
  ['creature_vitesse', 'creature (vitesse_sol, vitesse_nage)'],
  ['creature_attaque_nom', 'creature_attaque (nom_cle)'],
  ['creature_capacite_nom', 'creature_capacite (nom_cle)'],
  ['creature_capacite_npm', 'creature_capacite (npm_min) WHERE npm_min IS NOT NULL'],
  ['etat_type', 'etat (type)'],
  ['ethnie_bonus_am', 'ethnie (bonus_am) WHERE bonus_am IS NOT NULL'],
  ['ethnie_bonus_ap', 'ethnie (bonus_ap) WHERE bonus_ap IS NOT NULL'],
  ['ethnie_bonus_barriere', 'ethnie (bonus_barriere) WHERE bonus_barriere IS NOT NULL'],
  ['ethnie_bonus_chakra', 'ethnie (bonus_chakra) WHERE bonus_chakra IS NOT NULL'],
  ['ethnie_bonus_pv', 'ethnie (bonus_pv) WHERE bonus_pv IS NOT NULL'],
  ['ethnie_bonus_vitesse', 'ethnie (bonus_vitesse) WHERE bonus_vitesse IS NOT NULL'],
  ['evenement_titre', 'evenement (titre_cle)'],
  ['familier_nom_cle', 'familier (nom_cle)'],
  ['machine_guerre_degats', 'machine_guerre (degats) WHERE degats IS NOT NULL'],
  ['maladie_nom_cle', 'maladie (nom_cle)'],
  ['materiau_arme_bonus', 'materiau_arme (bonus_degats)'],
  ['materiau_armure_type', 'materiau_armure (type)'],
  ['metier_peut_fabriquer', 'metier (peut_fabriquer)'],
  ['monstre_categorie', 'monstre (categorie)'],
  ['monstre_ep', 'monstre (ep_min, ep_max)'],
  ['potion_famille', 'potion (famille, niveau_id)'],
  ['race_am', 'race (am)'],
  ['race_ap', 'race (ap)'],
  ['race_barriere_bonus', 'race (barriere_bonus)'],
  ['race_chakra_depart', 'race (chakra_depart)'],
  ['race_don_base_nom', 'race (don_base_nom)'],
  ['race_sante', 'race (sante)'],
  ['race_vitesse_nage', 'race (vitesse_nage)'],
  ['race_vitesse_terre', 'race (vitesse_terre)'],
  ['ressource_prix', 'ressource (prix_rf) WHERE prix_rf IS NOT NULL'],
  ['sort_cout_chakra', 'sort (cout_chakra) WHERE cout_chakra IS NOT NULL'],
  ['sort_nom_cle', 'sort (nom_cle)'],
  ['sort_portee', 'sort (portee_nature, portee_valeur)'],
  ['sort_zone_forme', 'sort (zone_forme)'],
  ['utilisateur_role_role', 'utilisateur_role (role)'],
  ['capacite_specialite', 'capacite (specialite_id) WHERE specialite_id IS NOT NULL'],
  ['monstre_par_espece', 'monstre (espece_id)'],
];
/** Les index ajoutés : nom, la requête qui les justifie (fichier du code qui la porte) et la table qu'elle lit. */
const AJOUTES = [
  ['arme_elementaire_type_competence_fk', 'SELECT 1 FROM arme_elementaire_type_competence WHERE competence_id = ?', 'suppression d\'une compétence (clé étrangère)'],
  ['arme_famille_type_elementaire_fk', 'SELECT 1 FROM arme_famille WHERE type_elementaire_id = ?', 'suppression d\'un type d\'arme élémentaire (clé étrangère)'],
  ['maitrise_arme_part_sauf_famille_fk', 'SELECT 1 FROM maitrise_arme_part WHERE sauf_arme_famille_id = ?', 'suppression d\'une famille d\'armes (clé étrangère)'],
  ['monstre_attaque_type_type_fk', 'SELECT 1 FROM monstre_attaque_type WHERE type = ?', 'suppression d\'un type de dégâts (clé étrangère)'],
  ['monstre_espece_groupe_fk', 'SELECT id FROM monstre_espece WHERE groupe_id = ?', 'suppression d\'un groupe d\'espèces (clé étrangère)'],
  ['posture_critique_competence_fk', 'SELECT 1 FROM posture_critique WHERE competence_id = ?', 'suppression d\'une compétence (clé étrangère)'],
  ['type_degats_magie_fk', 'SELECT id FROM type_degats WHERE magie_id = ?', 'suppression d\'une magie (clé étrangère)'],
  ['type_degats_mot_cle_fk', 'SELECT id FROM type_degats WHERE mot_cle_id = ?', 'suppression d\'un mot-clé (clé étrangère)'],
  ['historique_modification_version', 'SELECT count(*) AS n FROM historique_modification WHERE version = ?', 'serveur/paquet.mjs : modifications livrées par une version'],
];

/**
 * Les index que la 0145 ajoute et qu'une migration postérieure retire avec leur colonne : la 0165 (R401) retire arme_famille.type_elementaire_id et son index ;
 * la 0180 retire historique_modification.version (elle vit sur historique_lot) et son index, remplacé par historique_lot_version.
 */
const RETIRES_PLUS_TARD = ['arme_famille_type_elementaire_fk', 'historique_modification_version'];
const ENCORE_AJOUTES = AJOUTES.filter(([nom]) => !RETIRES_PLUS_TARD.includes(nom));

const instructions = MIGRATION.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);

/** Un schéma vide, à la version courante de data/schema.sql. */
function schemaVide() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  return db;
}
const objets = (db, types) => db.prepare(`SELECT type, name, sql FROM sqlite_master WHERE type IN (${types.map(() => '?').join(', ')}) AND name NOT LIKE 'sqlite_%' ORDER BY type, name`)
  .all(...types).map((o) => ({ ...o }));
const plan = (db, sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...Array(sql.split('?').length - 1).fill('x')).map((l) => l.detail);

test('0145 : la migration ne fait que retirer des index et une vue, recréer v_niveau et ajouter les index prévus', () => {
  const retraits = instructions.filter((i) => /^DROP INDEX \w+$/.test(i)).map((i) => i.split(' ')[2]);
  assert.deepEqual(retraits, RETIRES.map(([nom]) => nom), 'les index retirés sont ceux du test, dans l\'ordre');
  const reste = instructions.filter((i) => !/^DROP INDEX \w+$/.test(i));
  assert.deepEqual(reste.filter((i) => /^DROP VIEW/.test(i)), ['DROP VIEW v_capacite_partagee', 'DROP VIEW v_niveau']);
  assert.equal(reste.filter((i) => /^CREATE VIEW/.test(i)).length, 1, 'une seule vue recréée');
  assert.ok(reste.find((i) => /^CREATE VIEW/.test(i)).startsWith('CREATE VIEW v_niveau AS'));
  const ajouts = reste.filter((i) => /^CREATE INDEX/.test(i)).map((i) => i.split(' ')[2]);
  assert.deepEqual(ajouts, AJOUTES.map(([nom]) => nom));
  assert.equal(reste.length, 2 + 1 + AJOUTES.length, 'aucune autre instruction : pas de table, pas de ligne écrite');
  assert.ok(!/\b(INSERT|UPDATE|DELETE)\b/i.test(instructions.join(';')), 'aucune valeur écrite');
});

test('0145 : rejouée sur les objets du schéma 144, elle redonne exactement les index et les vues de data/schema.sql', () => {
  const db = schemaVide();
  const attendu = schemaVide();
  try {
    // le schéma 144 : les neuf index n'existent pas encore, les 48 retirés si, v_niveau porte sa colonne et v_capacite_partagee existe
    for (const [nom] of ENCORE_AJOUTES) db.exec(`DROP INDEX ${nom}`);
    // des index retirés lisaient des colonnes que la 0151 a retirées depuis (accessoire_effet.bonus_*, materiau_armure.type) : elles reviennent avec eux
    db.exec('ALTER TABLE accessoire_effet ADD COLUMN bonus_cible TEXT; ALTER TABLE accessoire_effet ADD COLUMN bonus_valeur INTEGER; ALTER TABLE materiau_armure ADD COLUMN type TEXT');
    // de même race.sante, vitesse_terre et don_base_nom, que la 0163 a retirées (copies de la fiche : l'onglet de la race fait foi)
    db.exec('ALTER TABLE race ADD COLUMN sante INTEGER; ALTER TABLE race ADD COLUMN vitesse_terre INTEGER; ALTER TABLE race ADD COLUMN don_base_nom TEXT');
    // et monstre.ep_min, ep_max, que la 0169 (R377) a montées à l'espèce : l'index monstre_ep les lit
    db.exec('ALTER TABLE monstre ADD COLUMN ep_min INTEGER; ALTER TABLE monstre ADD COLUMN ep_max INTEGER');
    for (const [nom, definition] of RETIRES) db.exec(`CREATE INDEX ${nom} ON ${definition}`);
    db.exec('DROP VIEW v_niveau');
    db.exec('CREATE VIEW v_niveau AS SELECT 1 AS niveau, 1 AS puissance_magique_max_feuille');
    db.exec('CREATE VIEW v_capacite_partagee AS SELECT 1 AS nom');
    assert.notDeepEqual(objets(db, ['index', 'view']), objets(attendu, ['index', 'view']), 'l\'état de départ diffère bien du schéma courant');
    // la 0145 est rejouée sur un schéma où la colonne d'un de ses index n'existe plus (0165) : cet index-là est exclu du rejeu, comme le schéma courant
    db.exec(MIGRATION.split('\n').filter((l) => !RETIRES_PLUS_TARD.some((nom) => l.includes(nom))).join('\n'));
    assert.deepEqual(objets(db, ['index', 'view']), objets(attendu, ['index', 'view']));
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
    attendu.close();
  }
});

test('0145 : data/schema.sql ne porte plus les index sans lecteur, la vue ni la colonne ; les index ajoutés y sont', () => {
  const db = schemaVide();
  try {
    const index = new Set(objets(db, ['index']).map((o) => o.name));
    for (const [nom] of RETIRES) assert.ok(!index.has(nom), `${nom} reste dans le schéma`);
    for (const [nom] of ENCORE_AJOUTES) assert.ok(index.has(nom), `${nom} manque au schéma`);
    for (const nom of RETIRES_PLUS_TARD) assert.ok(!index.has(nom), `${nom} : retiré par une migration postérieure (0165)`);
    assert.ok(!objets(db, ['view']).some((v) => v.name === 'v_capacite_partagee'), 'v_capacite_partagee reste');
    const colonnes = db.prepare('PRAGMA table_info(v_niveau)').all().map((c) => c.name);
    assert.ok(!colonnes.includes('puissance_magique_max_feuille'), 'la colonne de v_niveau reste');
    // les colonnes que le moteur de la fiche lit (lib/fiche-regles.mjs) restent
    for (const c of ['niveau', 'xp_min', 'caracteristiques_total', 'competence_naturel_max', 'points_competences_cumul', 'niveaux_maitrise_cumul',
      'points_attributs_cumul', 'de_attributs_min_cumul', 'de_attributs_max_cumul']) assert.ok(colonnes.includes(c), `v_niveau.${c} a disparu`);
    for (const mot of ['v_capacite_partagee', 'puissance_magique_max_feuille']) assert.ok(!SCHEMA.includes(mot), `${mot} est encore cité dans data/schema.sql`);
    assert.ok(db.prepare('PRAGMA user_version').get().user_version >= 145);
  } finally {
    db.close();
  }
});

test('0145 : chaque index ajouté est choisi par la requête qui le justifie (EXPLAIN QUERY PLAN : une recherche, jamais un parcours)', () => {
  const db = schemaVide();
  try {
    for (const [nom, requete] of ENCORE_AJOUTES) {
      const detail = plan(db, requete);
      assert.ok(detail.length > 0 && detail.every((d) => /^SEARCH /.test(d)), `${nom} : ${detail.join(' | ')}`);
      assert.ok(detail.some((d) => d.includes(nom)), `${nom} n'est pas l'index choisi : ${detail.join(' | ')}`);
    }
  } finally {
    db.close();
  }
});

test('garde (0145) : les lectures par clé du service qui s\'appuient sur un index gardé restent des recherches', () => {
  const db = schemaVide();
  try {
    const requetes = [
      ['serveur/edition.mjs#synchroniser (lignes d\'une entité dans ecart_source)', 'DELETE FROM ecart_source WHERE entite_table = ? AND entite_id = ?'],
      ['serveur/controles-du-contenu.mjs (entités adressées de ecart_source)', 'SELECT count(*) AS n FROM ecart_source WHERE entite_table = ?'],
      ['serveur/notes-de-version.mjs (modifications en attente)', 'SELECT count(*) AS n FROM modification WHERE etat = ?'],
      ['serveur/edition-bestiaire.mjs (nom d\'espèce déjà pris)', 'SELECT id FROM monstre_espece WHERE nom_cle = ?'],
      ['serveur/edition-bestiaire.mjs (capacité commune déjà connue)', 'SELECT id FROM monstre_capacite_commune WHERE nom_cle = ? AND description = ?'],
      ['serveur/edition.mjs (capacités d\'une classe, une ligne)', 'SELECT * FROM capacite WHERE classe_id = ? AND ligne = ? AND specialite_id IS NULL'],
      ['serveur/edition-bestiaire.mjs (monstres d\'une espèce)', 'SELECT 1 FROM monstre WHERE espece_id = ?'],
    ];
    for (const [ou, sql] of requetes) {
      const detail = plan(db, sql);
      assert.ok(detail.length > 0 && detail.every((d) => /^SEARCH /.test(d)), `${ou} : ${detail.join(' | ')}`);
    }
  } finally {
    db.close();
  }
});

test('0145 : toute clé étrangère est servie par un index (clé primaire, UNIQUE ou index), sauf `origine`, les fiches et trois exceptions connues', () => {
  const db = schemaVide();
  try {
    // exceptions : la provenance `origine` (retirée à la 1.0), les tables des fiches (section 13 : chaque enregistrement réécrit toutes les lignes de la fiche),
    // la clé composite DEFERRABLE de regles_onglet et les deux clés du journal, qui n'ont aucune requête propre
    const EXCEPTIONS = new Set(['regles_onglet(id,ouverture_page_id)', 'modification_lot(resolu_par)', 'modification_lot(auteur_id)']);
    const nonServies = [];
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
    for (const table of tables) {
      const groupes = new Map();
      for (const f of db.prepare(`PRAGMA foreign_key_list(${table})`).all()) groupes.set(f.id, [...(groupes.get(f.id) ?? []), f.from]);
      const pk = db.prepare(`PRAGMA table_info(${table})`).all().filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
      const index = db.prepare(`PRAGMA index_list(${table})`).all().map((i) => db.prepare(`PRAGMA index_info(${i.name})`).all().map((c) => c.name));
      for (const colonnes of groupes.values()) {
        if (colonnes.length === 1 && colonnes[0] === 'origine') continue;
        if (table.startsWith('personnage')) continue;
        const sert = (liste) => liste.length >= colonnes.length && colonnes.every((c) => liste.slice(0, colonnes.length).includes(c));
        // la clé primaire d'une extension de ressource (ressource_id), préfixe de la clé étrangère, est unique : elle sert la clé composée (ressource_id, genre) de la migration 0148 (une recherche, une ligne)
        const cleUniqueEnPartie = pk.length > 0 && pk.length < colonnes.length && pk.every((c, i) => colonnes[i] === c);
        if (sert(pk) || cleUniqueEnPartie || index.some(sert)) continue;
        nonServies.push(`${table}(${colonnes})`);
      }
    }
    assert.deepEqual(nonServies.filter((c) => !EXCEPTIONS.has(c)), [], 'clé étrangère sans index : en ajouter un (section « INDEX DES CLÉS ÉTRANGÈRES » de data/schema.sql)');
  } finally {
    db.close();
  }
});
