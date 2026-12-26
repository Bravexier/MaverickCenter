// Un don qui porte une règle en données (la magie d'un don « Variable », R181 ; le plafond de NPM, R188 ; la condition d'emplacements de sorts, R189 ; les
// bonus que la fiche compte, R502)
// se supprime sur le site de dev, et ses règles partent avec lui, notées au journal avant lui (réponse du propriétaire : « Autoriser et journaliser » ;
// serveur/edition.mjs#retirerLesReglesDuDon). Avant, la cascade du schéma les retirait hors du journal. Ici : la liste des tables contre le schéma, et le journal
// du service. Dons choisis dans l'état d'import, par id (le site de dev change le type d'un don, et quitter « Variable » retire sa ligne de capacite_variable,
// R192 ; il supprime un don) : la base du scénario les reçoit de l'import si le site les a retirés (patron : aide-base-d-import.mjs#remettreDepuisLImport).
//   node --test test/serveur-edition-regles-du-don.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { TABLES_DES_REGLES_DU_DON } from '../serveur/edition.mjs';
import { TABLES_DES_SOURCES } from '../serveur/edition-maitrises.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { baseDImport, remettreDepuisLImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const dossier = dossierTemporaire('regles-du-don');

/** Les bonus d'un don naissent après l'import (migration 0198) : le scénario en pose un, sur un don en place sans autre règle. */
const SANS_LIGNE_D_IMPORT = 'don_bonus';

/**
 * Pour chaque table de règles, le premier don de l'import qui en porte une ligne et qui se supprime d'ici (ni don de spécialité) : choix stable, par id.
 * De préférence un don encore en place avec cette ligne : un don que le site a supprimé ne se remet pas toujours (sa place, `capacite_emplacement`, peut
 * être prise par un don créé depuis : « Grimoire » de l'Archimage, remplacé par « Tension dorée » de l'Omnittant le 2026-12-04) ; sinon le premier
 * de l'import, remis par remettreLesDonsDImport. { table: id }.
 */
const DONS = (() => {
  const dImport = baseDImport();
  const courante = new DatabaseSync(cheminBase({ sansExemples: false }), { readOnly: true });
  try {
    return Object.fromEntries(TABLES_DES_REGLES_DU_DON.map((t) => {
      if (t === SANS_LIGNE_D_IMPORT) {
        const autres = TABLES_DES_REGLES_DU_DON.filter((x) => x !== t).map((x) => `SELECT capacite_id FROM "${x}"`).join(' UNION ');
        return [t, courante.prepare(`SELECT id FROM capacite WHERE nature <> 'specialite' AND id NOT IN (${autres}) ORDER BY id`).get().id];
      }
      const ids = dImport.prepare(`SELECT DISTINCT x.capacite_id AS id FROM "${t}" x JOIN capacite c ON c.id = x.capacite_id WHERE c.nature <> 'specialite'
        ORDER BY x.capacite_id`).all().map((l) => l.id);
      const enPlace = ids.find((id) => courante.prepare(`SELECT 1 FROM "${t}" x JOIN capacite c ON c.id = x.capacite_id WHERE x.capacite_id = ?
        AND c.nature <> 'specialite'`).get(id));
      return [t, enPlace ?? ids[0]];
    }));
  } finally {
    courante.close();
  }
})();

/**
 * Remet dans `db` (ouverte en écriture) le don de chaque table et sa ligne de règle, tels qu'à l'import, si le site de dev les a retirés : le don supprimé
 * revient, la ligne de règle aussi, et le don reprend son type d'import (un don « Variable » ⇔ sa ligne de capacite_variable, R192). Rend le nombre de
 * lignes remises ou corrigées.
 */
function remettreLesDonsDImport(db) {
  const dImport = baseDImport();
  let n = 0;
  // la ligne, et ce qu'elle cite (la page du don, sa spécialité…) si le site de dev l'a supprimé avec elle (test/aide-base-d-import.mjs)
  const remettre = (table, cle) => {
    const remises = remettreDepuisLImport(db, table, cle, { enfants: false, dImport });
    n += remises;
    return remises > 0;
  };
  // un don que le site a supprimé, dont un don créé depuis a pris la place (index capacite_emplacement : classe, ligne, spécialité, rang ; « Grimoire » de
  // l'Archimage, seul don d'import de capacite_condition_emplacements, remplacé par « Tension dorée » le 2026-12-04) : il revient sur une ligne libre de sa
  // classe, sa page d'abord ; le reste de sa ligne d'import est inchangé
  const placer = (id) => {
    const k = dImport.prepare('SELECT * FROM capacite WHERE id = ?').get(id);
    if (!k || db.prepare('SELECT 1 FROM capacite WHERE id = ?').get(id)) return;
    if (!db.prepare("SELECT 1 FROM capacite WHERE classe_id = ? AND ligne = ? AND COALESCE(specialite_id, '') = COALESCE(?, '') AND rang = ?")
      .get(k.classe_id, k.ligne, k.specialite_id, k.rang)) return;
    remettre('page', { id });
    const colonnes = new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all('capacite').map((c) => c.name));
    const ligne = { ...k, ligne: db.prepare('SELECT max(ligne) + 1 AS l FROM capacite WHERE classe_id = ?').get(k.classe_id).l };
    const valeurs = Object.entries(ligne).filter(([c]) => colonnes.has(c));
    db.prepare(`INSERT INTO capacite (${valeurs.map(([c]) => `"${c}"`).join(', ')}) VALUES (${valeurs.map(() => '?').join(', ')})`).run(...valeurs.map(([, v]) => v));
    n += 1;
  };
  db.exec('PRAGMA foreign_keys = ON');
  for (const [table, id] of Object.entries(DONS)) {
    if (table === SANS_LIGNE_D_IMPORT) continue;
    placer(id);
    remettre('capacite', { id });
    for (const ligne of dImport.prepare(`SELECT * FROM "${table}" WHERE capacite_id = ?`).all(id)) {
      const cle = db.prepare(`SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk`).all(table).map((c) => c.name);
      if (!remettre(table, Object.fromEntries(cle.map((c) => [c, ligne[c]])))) continue;
      const type = dImport.prepare('SELECT type FROM capacite WHERE id = ?').get(id).type;
      n += db.prepare('UPDATE capacite SET type = ? WHERE id = ? AND type IS NOT ?').run(type, id, type).changes;
    }
  }
  return n;
}

// les règles du scénario (base vivante) : l'état courant, les dons de DONS remis s'il le faut
const REGLES = join(dossier, 'regles.db');
copyFileSync(cheminBase({ sansExemples: false }), REGLES);
{
  const db = new DatabaseSync(REGLES);
  try {
    remettreLesDonsDImport(db);
    db.prepare('INSERT INTO don_bonus (capacite_id, cible, valeur) VALUES (?, ?, ?)').run(DONS[SANS_LIGNE_D_IMPORT], 'armure_am', 5);
  } finally {
    db.close();
  }
}

let n = 0;
const vivante = () => ouvrirBaseVivante(preparerBaseVivante({ regles: REGLES, dossier: join(dossier, `b${(n += 1)}`) }).chemin);
const enregistrer = (base, operations) => traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' },
  corps: JSON.stringify({ page: 'classes/', operations }) }, { base: () => base, etat: () => ({}), edition: true });

/** Pour chaque table de règles, son don (DONS), présent dans `db` avec sa ligne de règle. */
const donsAvecRegle = (db) => Object.entries(DONS).filter(([t, id]) => id && db.prepare(`SELECT 1 FROM "${t}" WHERE capacite_id = ?`).get(id)).map(([, id]) => id);

test('TABLES_DES_REGLES_DU_DON : les tables qui citent un don en ON DELETE CASCADE, hors des sources de maîtrise d’arme', () => {
  const db = vivante();
  try {
    const cascades = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((t) => t.name)
      .filter((t) => db.prepare('SELECT * FROM pragma_foreign_key_list(?)').all(t).some((f) => f.table === 'capacite' && f.on_delete === 'CASCADE'));
    assert.deepEqual([...TABLES_DES_REGLES_DU_DON].sort(), cascades.filter((t) => !TABLES_DES_SOURCES.includes(t)));
    for (const t of TABLES_DES_REGLES_DU_DON) assert.ok(db.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name = ?').get(t, 'capacite_id'), t);
  } finally {
    db.close();
  }
});

test('don supprimé : ses règles en données partent, notées au journal avant lui', () => {
  const db = vivante();
  try {
    const dons = donsAvecRegle(db);
    assert.equal(dons.length, TABLES_DES_REGLES_DU_DON.length, 'un don par table de règles');
    const regles = (id) => TABLES_DES_REGLES_DU_DON.filter((t) => db.prepare(`SELECT 1 FROM "${t}" WHERE capacite_id = ?`).get(id));
    const avant = new Map(dons.map((id) => [id, regles(id)]));
    const r = enregistrer(db, dons.map((id) => ({ op: 'supprimer', entite: 'capacite', cle: { id } })));
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    for (const id of dons) {
      assert.deepEqual(regles(id), [], id);
      // par la ligne d'avant, et non par la clé : un bonus a son propre numéro
      const notes = db.prepare("SELECT rang, table_nom FROM modification WHERE operation = 'supprimer' AND json_extract(avant, '$.capacite_id') = ? ORDER BY rang")
        .all(id).filter((m) => TABLES_DES_REGLES_DU_DON.includes(m.table_nom));
      assert.deepEqual(notes.map((m) => m.table_nom).sort(), [...avant.get(id)].sort(), `${id} : chaque règle notée`);
      const don = db.prepare("SELECT rang FROM modification WHERE table_nom = 'capacite' AND operation = 'supprimer' AND cle = ?").get(JSON.stringify({ id }));
      assert.ok(notes.every((m) => m.rang < don.rang), `${id} : avant le don`);
    }
  } finally {
    db.close();
  }
});
