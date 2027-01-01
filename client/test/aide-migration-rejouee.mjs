// Rejouer une migration publiée (data/migrations/NNNN-<nom>.sql) sur une COPIE de la base construite, pour en épingler la conversion des données
// (test/personnages-armure-elementaire.test.mjs, test/serveur-armure-elementaire.test.mjs : la migration 0080 sur des fiches d'avant). La copie est
// déjà à la version courante : une migration plus ancienne qui recrée une vue la remet dans sa forme d'alors, qui peut lire une colonne qu'une
// migration suivante a retirée (0080 recrée v_personnage_controle, dont la règle amelioration_cible lisait personnage_arme.amelioration_elementaire_id,
// retirée par 0081). Après la migration, chaque vue reprend donc sa définition de data/schema.sql, comme l'auraient fait les migrations suivantes ;
// les tables et les lignes restent celles que la migration a laissées. Une migration publiée ne se modifie jamais (skill ecrire-une-migration).
// Module sans test propre (n'est pas un *.test.mjs) : les deux tests qui s'en servent vérifient la vue rendue (vuesCourantes).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { trouverRacine } from '../src/lib/donnees.mjs';

const racine = trouverRacine();

/** Les vues de data/schema.sql, dans l'ordre de leur création : [{ name, sql }]. */
export function vuesCourantes() {
  const schema = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    schema.exec(readFileSync(join(racine, 'data', 'schema.sql'), 'utf8'));
    return schema.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'view' ORDER BY rowid").all().map((v) => ({ name: v.name, sql: v.sql }));
  } finally {
    schema.close();
  }
}

/**
 * Les tables que la migration 0139 (décision R326) a retirées et que des migrations d'avant citent encore (0090, 0091, 0094 à 0096, 0122 à 0124 : `DELETE FROM
 * lien`, `DELETE FROM lien_candidat`). Une base à la version courante n'en a plus : `executerUneAncienneMigration` les pose vides le temps du rejeu, puis les
 * retire. Les migrations publiées ne se modifient jamais.
 */
const TABLES_RETIREES_PAR_LA_0139 = [
  'CREATE TABLE lien (page_id TEXT NOT NULL, position INTEGER NOT NULL, cible TEXT NOT NULL, ancre TEXT NOT NULL, etat TEXT NOT NULL, cible_page_id TEXT, PRIMARY KEY (page_id, position)) STRICT',
  'CREATE TABLE lien_candidat (page_id TEXT NOT NULL, position INTEGER NOT NULL, candidat_page_id TEXT NOT NULL, PRIMARY KEY (page_id, position, candidat_page_id)) STRICT',
];

const MIGRATION_0197 = '0197-bouclier-a-plusieurs-materiaux.sql';
const MIGRATION_0200 = '0200-sexe-et-choix-des-dons.sql';
const MIGRATION_0206 = '0206-armes-legendaires-sur-la-fiche.sql';

/**
 * La forme d'avant la 0197 (R481) sur une base neuve : `personnage.bouclier_materiau_id` présente, `personnage_bouclier_materiau` absente. Les migrations
 * d'avant qui recréent v_personnage_controle lisent cette colonne. La vue, qui lit la table, devient un remplaçant que la migration rejouée retire.
 * `appliquerLa0197` redonne ensuite la structure de data/schema.sql.
 */
export function remettreLeBouclierDAvant0197(db) {
  db.exec(`DROP VIEW v_personnage_controle;
    DROP TABLE personnage_bouclier_materiau;
    ALTER TABLE personnage ADD COLUMN bouclier_materiau_id TEXT REFERENCES materiau_bouclier(ressource_id);
    CREATE VIEW v_personnage_controle AS SELECT 1 AS personnage_id`);
}

/** Joue la migration 0197 sur une base remise à la forme d'avant puis migrée. */
export function appliquerLa0197(db) {
  db.exec(readFileSync(join(racine, 'data', 'migrations', MIGRATION_0197), 'utf8'));
}

/** La forme d'avant la 0200 (R507, R510, R511) sur une base neuve : ni `personnage.sexe`, ni `personnage_don_choix`. `appliquerLa0200` les redonne. */
export function remettreLesFichesDAvant0200(db) {
  db.exec('DROP TABLE personnage_don_choix; ALTER TABLE personnage DROP COLUMN sexe');
}

/** Joue la migration 0200 sur une base remise à la forme d'avant puis migrée. */
export function appliquerLa0200(db) {
  db.exec(readFileSync(join(racine, 'data', 'migrations', MIGRATION_0200), 'utf8'));
}

/**
 * Joue la migration 0206 (R524) après une migration d'avant qui recrée v_personnage_controle : elle lui redonne le contrôle des armes légendaires. Sa copie
 * de `personnage_arme` ne lit que des colonnes présentes avant comme après elle : aucune forme d'avant à remettre.
 */
export function appliquerLa0206(db) {
  db.exec(readFileSync(join(racine, 'data', 'migrations', MIGRATION_0206), 'utf8'));
}

/** Le texte d'une vue v_personnage_controle courante, ses contrôles du bouclier remis dans leur forme d'avant la 0197 (lue dans la 0190). */
export function vueDuControleDAvant0197(vue) {
  const bloc = (sql) => {
    const debut = sql.indexOf('  -- Bouclier (décision');
    const fin = sql.indexOf('  -- Posture Symbiose');
    if (debut < 0 || fin < debut) throw new Error('contrôles du bouclier introuvables dans la vue');
    return sql.slice(debut, fin);
  };
  return vue.replace(bloc(vue), bloc(readFileSync(join(racine, 'data', 'migrations', '0190-fiches-detachees.sql'), 'utf8')));
}

/** Exécute le SQL d'une ancienne migration sur `db`, avec les tables que la 0139 a retirées posées vides le temps du rejeu (et retirées ensuite si la base ne les avait pas). */
export function executerUneAncienneMigration(db, sql) {
  const presentes = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name));
  const posees = ['lien', 'lien_candidat'].filter((nom) => !presentes.has(nom));
  for (const nom of posees) db.exec(TABLES_RETIREES_PAR_LA_0139[nom === 'lien' ? 0 : 1]);
  try {
    db.exec(sql);
  } finally {
    for (const nom of posees.reverse()) db.exec(`DROP TABLE ${nom}`);
  }
}

/**
 * Exécute la migration `fichier` (nom dans data/migrations/) sur `db`, puis redonne à chaque vue que la migration a changée, retirée ou ajoutée sa
 * définition de data/schema.sql. Rend les noms des vues refaites.
 */
export function rejouerLaMigration(db, fichier) {
  executerUneAncienneMigration(db, readFileSync(join(racine, 'data', 'migrations', fichier), 'utf8'));
  const courantes = vuesCourantes();
  const enPlace = new Map(db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'view'").all().map((v) => [v.name, v.sql]));
  const refaites = [];
  for (const name of enPlace.keys()) {
    if (courantes.some((v) => v.name === name)) continue;
    db.exec(`DROP VIEW "${name}"`);
    refaites.push(name);
  }
  for (const { name, sql } of courantes) {
    if (enPlace.get(name) === sql) continue;
    if (enPlace.has(name)) db.exec(`DROP VIEW "${name}"`);
    db.exec(sql);
    refaites.push(name);
  }
  return refaites;
}
