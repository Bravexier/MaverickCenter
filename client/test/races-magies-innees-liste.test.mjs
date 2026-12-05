// Décision R31 (docs/decisions-regles.md) : pour les 14 races dont l'onglet cite les magies innées dans la phrase « Inconvénient(s) », la liste
// (race_magie_onglet, cases à cocher du site de dev) fait foi ; la phrase redevient un texte libre. Modifier l'une sans l'autre depuis le site ne doit
// plus faire échouer tools/db/races_onglet.py --verifier (donc la mise à jour) ; une race que le site n'a pas touchée reste contrôlée comme à l'import.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { appliquerJournal } from '../scripts/db-appliquer-edition.mjs';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { journalExporte } from '../serveur/edition-journal.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { corpsDeRace, etatDeRace } from '../src/lib/corps-races.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { copieDesRowsDeDepart } from './aide-base-de-depart.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { remettreLesCorpsDeLa0119 } from './aide-migration-0119.mjs';
import { TEXTES_DE_LA_0120 } from './aide-races-0120.mjs';
import { testRetireAvecLesMixtes } from './aide-sortie-du-contenu.mjs';

// Les tests qui éprouvent la migration mixte elle-même sortent avec elle (src/lib/sortie-du-contenu.mjs#RETIRES_AVEC_LES_MIXTES).
const testDeLaMixte = testRetireAvecLesMixtes(import.meta.url);

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const sansPython = spawnSync('python3', ['--version']).error ? 'python3 absent' : false;
const tmp = dossierTemporaire('r31');
const verifier = (rows) => spawnSync('python3', ['-I', join(RACINE, 'tools', 'db', 'races_onglet.py'), '--verifier', '--rows', rows], { encoding: 'utf8', cwd: RACINE });

test('R31 : liste changée sans la phrase, phrase réécrite sans la liste (même illisible) : races_onglet.py --verifier passe après rapatriement', { skip: sansPython }, () => {
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(tmp, 'db') }).chemin);
  const service = { base: () => db, etat: () => ({}), journal: () => {}, edition: true };
  const enregistrer = (operations) => traiter({
    methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'races/', operations }),
  }, service);
  const liste = (race) => db.prepare('SELECT magie_id FROM race_magie_onglet WHERE race_id = ? ORDER BY rang').all(race).map((l) => l.magie_id);
  const phrase = (race) => db.prepare('SELECT inconvenients FROM race_onglet WHERE race_id = ?').get(race).inconvenients;
  // l'Orios perd une magie de sa liste, sa phrase reste (elle cite toujours la magie retirée)
  const orios = liste('races/orios');
  assert.ok(orios.length >= 2, 'l’Orios a une liste d’onglet');
  const oriosPhrase = phrase('races/orios');
  let r = enregistrer([{ op: 'magies_innees', race: 'races/orios', magies: orios.slice(0, -1) }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(phrase('races/orios'), oriosPhrase);
  // l'Anansi garde sa liste, sa phrase ne cite plus aucune magie lisible (« Magie du Bois » n'existe pas)
  const anansi = liste('races/anansi');
  r = enregistrer([{ op: 'modifier', table: 'race_onglet', cle: { race_id: 'races/anansi' }, valeurs: { inconvenients: 'Magie du Bois en innée, et rien d’autre.' } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(liste('races/anansi'), anansi, 'la liste ne suit pas la phrase : elle fait foi');
  const journal = journalExporte(db);
  db.close();

  // Lot 12 : le rapatriement (db-appliquer-edition.mjs) s'applique à une copie des lignes de départ (data/rows sans MAVERICK_CONTENU, sinon l'export du
  // contenu fourni), jamais à data/rows ; le vérificateur lit cette copie (`--rows`) : le rapatriement n'existe que sous forme de lignes.
  const rows = copieDesRowsDeDepart(join(tmp, 'rows'));
  const a = appliquerJournal(journal, { rows });
  assert.equal(a.ecrit, true, JSON.stringify(a.conflits));
  const v = verifier(rows);
  assert.equal(v.status, 0, v.stdout + v.stderr);
  assert.match(v.stdout, /conformes aux pages/);
});

testDeLaMixte('R31 : une race que le site n’a pas touchée reste contrôlée comme à l’import (pages remises à « import + 0119 » par le registre de la 0119)', { skip: sansPython }, () => {
  // une race que le site n'a pas touchée reste contrôlée comme à l'import : sa liste modifiée hors du site est un écart. Sur les lignes de la base
  // dans son état d'import (aide-base-d-import.mjs, exportées par tools/db/maverick.py#exporter) : le site de dev peut avoir touché la phrase ou la
  // liste de chaque race, une race « non touchée » ne se suppose pas dans data/rows.
  // La migration 0119 a réécrit les pages de race (« Classes accessibles », R238 (1)) après le site : leur corps garde, dans la base d'import, les
  // modifications du site que race_onglet et race_don n'ont plus. Ils sont remis à « import + 0119 » dans une copie (aide-migration-0119.mjs).
  // Le corps d'une race que la 0120 a réécrit après le site (Modes Hyper de l'Elfe argenté et du Felfe, R237 (12)) est ensuite recalculé depuis
  // ses tables (lib/corps-races.mjs, comme le service le fait à chaque modification).
  const baseImport = join(tmp, 'import.db');
  copyFileSync(cheminDImport(), baseImport);
  const ecriture = new DatabaseSync(baseImport);
  const courante = new DatabaseSync(cheminBase({ sansExemples: false }), { readOnly: true });
  try {
    remettreLesCorpsDeLa0119(ecriture, courante, { prefixe: 'races/' });
    // Le site a pu ajouter des ethnies et des lignes de tableau à une race (lot R334 : Mort-vivant Arcane et Corruption, corps recalculé) : le corps
    // remis cite alors des ethnies que les tables d'import n'ont pas, ou l'inverse. Le corps de toute race est donc recalculé depuis les tables d'import.
    const sansLeSite = new Set(ecriture.prepare("SELECT id FROM page WHERE id LIKE 'races/%'").all().map((p) => p.id));
    for (const raceId of sansLeSite) {
      const { corps_md: corps } = ecriture.prepare('SELECT corps_md FROM page WHERE id = ?').get(raceId);
      ecriture.prepare('UPDATE page SET corps_md = ? WHERE id = ?').run(corpsDeRace(corps, etatDeRace((q, ...p) => ecriture.prepare(q).all(...p), raceId)), raceId);
    }
  } finally {
    ecriture.close();
    courante.close();
  }
  const rowsDImport = join(tmp, 'rows-import');
  const exporter = spawnSync('python3', ['-X', 'utf8', '-I', '-c', 'import sqlite3, sys; sys.path.insert(0, sys.argv[1]); import maverick as T; T.exporter(sqlite3.connect(sys.argv[2]), sys.argv[3])',
    join(RACINE, 'tools', 'db'), baseImport, rowsDImport], { encoding: 'utf8' });
  assert.equal(exporter.status, 0, exporter.stderr);
  const temoin = verifier(rowsDImport);
  assert.equal(temoin.status, 0, temoin.stdout + temoin.stderr);
  const fichier = join(rowsDImport, 'race_magie_onglet.sql');
  const lignes = readFileSync(fichier, 'utf8').split('\n');
  const kitsune = lignes.findIndex((l) => l.includes("VALUES ('races/kitsune'"));
  assert.ok(kitsune > 0, 'le Kitsune a une liste d’onglet');
  writeFileSync(fichier, lignes.filter((_, i) => i !== kitsune).join('\n'));
  const ecart = verifier(rowsDImport);
  assert.equal(ecart.status, 1, ecart.stdout + ecart.stderr);
  assert.match(ecart.stdout, /race_magie_onglet : /);
});
