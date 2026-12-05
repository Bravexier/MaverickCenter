// La base de départ des tests qui fabriquent leur propre base de règles (lot 10 du chantier « la base du site de dev devient la source de vérité », R274, R278 ;
// lot 12 : le dépôt ne porte plus data/rows). Elle vient du contenu fourni (MAVERICK_CONTENU, lib/contenu-fourni.mjs : l'extrait du site de dev, que la CI fournit),
// par la même voie que lib/donnees.mjs#ouvrirBase : une copie (jamais le fichier fourni), préparée par scripts/db-preparer-contenu.mjs#preparerLeContenu (vue de
// l'extrait retirée, migrations du dépôt manquantes appliquées, pages d'exemple du dépôt ajoutées s'il n'en a aucune). Sans MAVERICK_CONTENU, une erreur claire.
// Module sans test propre (n'est pas un *.test.mjs).
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { preparerLeContenu } from '../scripts/db-preparer-contenu.mjs';
import { contenuFourni, copierLeContenu } from '../src/lib/contenu-fourni.mjs';
import { TABLES_CALCULEES } from '../src/lib/tables-de-la-base.mjs';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));

const lancer = (script, args) => {
  const r = spawnSync(process.execPath, ['--no-warnings', join(RACINE, 'client', 'scripts', script), ...args], { encoding: 'utf8', cwd: RACINE });
  if (r.status !== 0) throw new Error(`${script} a échoué : ${r.stderr || r.stdout}`);
};

/**
 * Écrit en `destination` la base de règles de départ, NON dérivée (tables calculées vides) : une copie préparée du contenu fourni (ses tables calculées vidées :
 * l'extrait les porte). `deriver` : db-derive ensuite (`sansExemples` : sans les pages d'exemple, comme le site de dev). `contenu` : un autre extrait que le
 * contenu fourni (un test qui a modifié une base par le service en fait un : serveur/extrait.mjs#fabriquerExtrait). Rend `destination`.
 * @param {string} destination
 * @param {{ deriver?: boolean, sansExemples?: boolean, contenu?: string }} [o]
 */
export function baseDeDepart(destination, { deriver = false, sansExemples = false, contenu = contenuFourni() } = {}) {
  if (!contenu) throw new Error('MAVERICK_CONTENU absent : le dépôt ne porte plus le contenu (npm run db:extrait, puis MAVERICK_CONTENU=var/extrait/maverick-dev.db)');
  copierLeContenu(contenu, destination);
  preparerLeContenu(destination, { racine: RACINE });
  const db = new DatabaseSync(destination);
  try {
    for (const table of TABLES_CALCULEES) db.exec(`DELETE FROM "${table}"`); // noms tirés d'une liste figée du code
  } finally {
    db.close();
  }
  if (deriver) lancer('db-derive.mjs', [destination, ...(sansExemples ? ['--sans-exemples'] : [])]);
  return destination;
}

/**
 * Le nombre de lignes que le contenu fourni (MAVERICK_CONTENU, ouvert en lecture seule) porte dans `table`, et d'où il est lu (une table qu'il n'a pas encore,
 * d'une migration plus récente que lui, n'y porte rien). Sert l'invariant « un extrait ou un contenu fourni ne porte aucune fiche, aucun lot, aucune migration
 * reçue » (garde-fou 9 du chantier, tables « propres au site » des sections 13 et 14).
 * @param {string} table un nom tiré d'une liste figée du code
 * @returns {{ source: string, lignes: number }}
 */
export function lignesDuContenu(table) {
  const contenu = contenuFourni();
  if (!contenu) throw new Error('MAVERICK_CONTENU absent : le dépôt ne porte plus le contenu (npm run db:extrait, puis MAVERICK_CONTENU=var/extrait/maverick-dev.db)');
  const db = new DatabaseSync(contenu, { readOnly: true });
  try {
    const existe = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
    return { source: contenu, lignes: existe ? db.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n : 0 };
  } finally {
    db.close();
  }
}
