// Migration 0167 (chantier 9, PR 3, constat C4 : parts de maîtrise d'arme, un fait un endroit) : un lot passé (journal, lot de changements, historique) qui cite une part
// par sa clé d'avant (source_id, rang) ou une ligne de maitrise_arme_part_famille (table retirée) reste rejouable et annulable, et l'historique se lit encore (R291 : jamais
// un refus ; lib/lignes-d-avant-0167.mjs) :
//   - au rejeu, ces lignes sont « sans effet » (intégrées) : les parts se refont depuis le texte du don ou de la classe que le lot écrit aussi (sourcesRefaitesParLeLot) ;
//   - à l'annulation, il n'y a rien à remettre pour elles (`menage0144`) : le service refait les parts avec le don remis ;
//   - à la lecture de l'historique (base d'import des tests), la clé d'avant ne fait plus échouer la lecture, et defaireLeSite refait les parts de la source.
// Les lignes d'avant sont fabriquées ici à partir d'une écriture réelle du service, remise à l'ancienne dans le journal (aucune valeur de règle n'est figée).
//   node --test test/lignes-d-avant-0167.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, deposerEtAppliquer, netsDuLot } from '../serveur/edition-lots.mjs';
import { ancienneEcritureDuMenage0144, rejouerLeJournal } from '../serveur/edition.mjs';
import { estUneLigneDAvant0167, sourceDeLaLigneDAvant0167 } from '../src/lib/lignes-d-avant-0167.mjs';
import { lireHistorique } from '../src/lib/historique-site.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { defaireLeSite } from './aide-base-d-import.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { chargerJournal, journalExporte } from './aide-journal.mjs';
import { sourcesJustes } from './aide-maitrise-arme.mjs';

const racine = dossierTemporaire('lignes-d-avant-0167');
let n = 0;
const nouvelle = () => {
  n += 1;
  const dossier = join(racine, `essais${n}`);
  mkdirSync(dossier, { recursive: true });
  return { db: ouvrirBaseVivante(copieDeLaBaseLegere(racine, `b${n}`)), dossier };
};
const q = (db, sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
const AJOUT = ' +2 points de maîtrise à répartir.';

/** Un don sans point de maîtrise (son effet ne parle pas de maîtrise), choisi dans l'état courant. */
const donSansMaitrise = (db) => q(db, "SELECT id, effet FROM capacite WHERE effet IS NOT NULL AND effet NOT LIKE '%maîtrise%' AND effet NOT LIKE '%maitrise%' ORDER BY id LIMIT 1")[0];

/** Dépose et applique un lot (nature décision) qui ajoute des points de maîtrise à répartir à l'effet d'un don : le service écrit le don, ses parts et ses NM au journal. */
async function ecrireUnLot(m) {
  const don = donSansMaitrise(m.db);
  const fait = await deposerEtAppliquer(() => m.db, { format: FORMAT_DU_LOT, titre: 'Maîtrise d’essai', nature: 'decision', decision: 'R309',
    operations: [{ table: 'capacite', cle: { id: don.id }, operation: 'modifier', avant: { effet: don.effet }, apres: { effet: `${don.effet}${AJOUT}` } }] },
  { par: 'cle_de_depot', enArrierePlan: false, dossier: m.dossier, controle: { ouvertHorsEdition: true } });
  const lot = q(m.db, 'SELECT lot_id FROM lot_de_changements WHERE id = ?', fait.id)[0].lot_id;
  return { don, fait, lot };
}

/**
 * Remet le journal du lot à l'ancienne : chaque ligne de maitrise_arme_part est citée par sa clé d'avant (source_id, rang), sans `id` ni règle d'options ; chaque
 * famille proposée redevient une ligne de maitrise_arme_part_famille (table retirée). Rend le nombre de lignes d'avant.
 */
function vieillir(db, lot) {
  let rang = q(db, 'SELECT max(rang) AS r FROM modification WHERE lot_id = ?', lot)[0].r;
  let anciennes = 0;
  const maitrisables = q(db, 'SELECT id FROM arme_famille WHERE maitrisable = 1 ORDER BY ordre').map((f) => f.id);
  for (const m of q(db, "SELECT rowid AS r, * FROM modification WHERE lot_id = ? AND table_nom = 'maitrise_arme_part' ORDER BY rang", lot)) {
    const { id: _id, choix_base: base, choix_sauf_arme_famille_id: _s, ...ligne } = JSON.parse(m.operation === 'supprimer' ? m.avant : m.apres);
    const source_id = ligne.capacite_id ?? `${ligne.classe_id}#maitrise-arme:${ligne.classe_rang}`;
    const ancienne = { source_id, ...ligne };
    db.prepare('UPDATE modification SET cle = ?, avant = ?, apres = ? WHERE rowid = ?')
      .run(JSON.stringify({ source_id, rang: ligne.rang }), m.operation === 'supprimer' ? JSON.stringify(ancienne) : null, m.operation === 'supprimer' ? null : JSON.stringify(ancienne), m.r);
    anciennes += 1;
    if (m.operation === 'inserer' && base) {
      for (const f of maitrisables) {
        rang += 1;
        db.prepare("INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, ?, 'maitrise_arme_part_famille', ?, 'inserer', NULL, ?, ?)")
          .run(lot, rang, JSON.stringify({ source_id, rang: ligne.rang, arme_famille_id: f }), JSON.stringify({ source_id, rang: ligne.rang, arme_famille_id: f }), m.etat);
        anciennes += 1;
      }
    }
  }
  return anciennes;
}

test('les lignes d’avant la 0167 se reconnaissent à leur clé ; une clé d’aujourd’hui n’en est pas une', () => {
  assert.equal(estUneLigneDAvant0167('maitrise_arme_part', { source_id: 'capacites/x', rang: 1 }), true);
  assert.equal(estUneLigneDAvant0167('maitrise_arme_part_famille', { source_id: 'capacites/x', rang: 1, arme_famille_id: 'a' }), true);
  assert.equal(estUneLigneDAvant0167('maitrise_arme_part', { id: 12 }), false);
  assert.equal(estUneLigneDAvant0167('maitrise_arme_part_liste', { part_id: 12, arme_famille_id: 'a' }), false);
  assert.equal(estUneLigneDAvant0167('classe_maitrise_arme', { classe_id: 'c', rang: 1 }), false);
  assert.equal(sourceDeLaLigneDAvant0167('maitrise_arme_part', { source_id: 'classes/x#maitrise-arme:2', rang: 1 }), 'classes/x#maitrise-arme:2');
  assert.equal(sourceDeLaLigneDAvant0167('maitrise_arme_part', { id: 3 }), null);
});

test('l’adaptateur du rejeu : une part citée par sa clé d’avant et une ligne de maitrise_arme_part_famille sont sautées ; une ligne d’aujourd’hui passe telle quelle', () => {
  const m = nouvelle();
  const adapte = ancienneEcritureDuMenage0144(m.db);
  const ecriture = (table, operation, cle, avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: table, cle: JSON.stringify(cle), operation,
    avant: avant && JSON.stringify(avant), apres: apres && JSON.stringify(apres) });
  assert.equal(adapte(ecriture('maitrise_arme_part', 'modifier', { source_id: 'capacites/x', rang: 1 }, { points: 1 }, { points: 2 })).sansEffet, true);
  assert.equal(adapte(ecriture('maitrise_arme_part', 'inserer', { source_id: 'capacites/x', rang: 1 }, null, { source_id: 'capacites/x', rang: 1, points: 2 })).sansEffet, true);
  assert.equal(adapte(ecriture('maitrise_arme_part_famille', 'supprimer', { source_id: 'capacites/x', rang: 1, arme_famille_id: 'a' }, { arme_famille_id: 'a' }, null)).sansEffet, true);
  assert.equal(adapte(ecriture('maitrise_arme_part', 'modifier', { id: 5 }, { points: 1 }, { points: 2 })).sansEffet, undefined, 'une part d’aujourd’hui n’est pas sautée');
  assert.equal(adapte(ecriture('maitrise_arme_part_liste', 'inserer', { part_id: 5, arme_famille_id: 'a' }, null, { part_id: 5, arme_famille_id: 'a' })).sansEffet, undefined);
  m.db.close();
});

test('le rejeu d’un lot passé qui cite des parts à l’ancienne : aucun conflit, ses lignes d’avant sont intégrées, les parts sont refaites depuis le texte du don', async () => {
  const source = nouvelle();
  const { don, lot } = await ecrireUnLot(source);
  assert.ok(q(source.db, 'SELECT 1 FROM maitrise_arme_part WHERE capacite_id = ?', don.id).length > 0, 'le service a écrit la part du don');
  const anciennes = vieillir(source.db, lot);
  assert.ok(anciennes > 1, 'une part et ses familles, à l’ancienne');
  const journal = journalExporte(source.db);
  assert.ok(journal.lots.some((l) => l.modifications.some((x) => x.table === 'maitrise_arme_part_famille')), 'le journal exporté cite la table retirée');
  source.db.close();

  const neuve = nouvelle();
  neuve.db.exec('PRAGMA foreign_keys = OFF');
  neuve.db.exec('BEGIN');
  chargerJournal(neuve.db, journal);
  const sortie = {};
  const bilan = rejouerLeJournal(neuve.db, sortie);
  neuve.db.exec('COMMIT');
  neuve.db.exec('PRAGMA foreign_keys = ON');
  assert.equal(bilan.conflits, 0, JSON.stringify(q(neuve.db, "SELECT detail FROM modification WHERE etat = 'conflit'")));
  assert.deepEqual(q(neuve.db, "SELECT DISTINCT etat FROM modification WHERE table_nom IN ('maitrise_arme_part', 'maitrise_arme_part_famille')"), [{ etat: 'integree' }]);
  assert.equal(q(neuve.db, 'SELECT effet FROM capacite WHERE id = ?', don.id)[0].effet, `${don.effet}${AJOUT}`);
  assert.deepEqual(q(neuve.db, 'SELECT genre, points, choix_base FROM maitrise_arme_part WHERE capacite_id = ?', don.id), [{ genre: 'choix', points: 2, choix_base: 'toutes' }]);
  assert.ok(sortie.tablesCompletees.includes('maitrise_arme_part'), 'les parts refaites au-delà du journal');
  sourcesJustes(neuve.db, 'les parts sont celles du lecteur');
  neuve.db.close();
});

test('l’annulation d’un lot passé qui cite des parts à l’ancienne : rien à remettre pour ces lignes (R291), le don revient et ses parts partent', async () => {
  const m = nouvelle();
  const { don, fait, lot } = await ecrireUnLot(m);
  const anciennes = vieillir(m.db, lot);
  const marquees = netsDuLot(m.db, lot).filter((x) => x.menage0144 && ['maitrise_arme_part', 'maitrise_arme_part_famille'].includes(x.table));
  assert.equal(marquees.length, anciennes, 'chaque ligne d’avant est marquée : rien à remettre');
  const annule = annuler(m.db, fait.id);
  assert.equal(annule.etat, 'annule');
  assert.equal(q(m.db, 'SELECT effet FROM capacite WHERE id = ?', don.id)[0].effet, don.effet);
  assert.deepEqual(q(m.db, 'SELECT 1 FROM maitrise_arme_part WHERE capacite_id = ?', don.id), [], 'les parts du don retiré suivent son texte');
  sourcesJustes(m.db, 'les parts sont celles du lecteur');
  m.db.close();
});

test('l’historique d’un lot livré qui cite des parts à l’ancienne se lit, et la remise à l’état d’import refait les parts de leur source (base d’import des tests)', async () => {
  const m = nouvelle();
  const { don, lot } = await ecrireUnLot(m);
  const anciennes = vieillir(m.db, lot);
  // le lot livré : ses lignes passent du journal à l'historique (nature décision), comme à la livraison
  m.db.exec('PRAGMA foreign_keys = OFF');
  m.db.prepare('INSERT INTO historique_lot (lot_id, fait_le, resume, nature, decision, version) SELECT id, fait_le, resume, nature, decision, NULL FROM modification_lot WHERE id = ?').run(lot);
  m.db.prepare(`INSERT INTO historique_modification (lot_id, rang, table_nom, cle, operation, avant, apres)
    SELECT lot_id, rang, table_nom, cle, operation, avant, apres FROM modification WHERE lot_id = ?`).run(lot);
  m.db.prepare('DELETE FROM modification WHERE lot_id = ?').run(lot);
  m.db.exec('PRAGMA foreign_keys = ON');
  const lues = lireHistorique(m.db).filter((e) => e.lot === lot && ['maitrise_arme_part', 'maitrise_arme_part_famille'].includes(e.table));
  assert.equal(lues.length, anciennes, 'la clé d’avant ne fait plus échouer la lecture');
  assert.ok(lues.every((e) => e.cle.source_id !== undefined), 'elles gardent leur clé d’avant');
  const plafonds = q(m.db, "SELECT plafond FROM numero_donne WHERE table_nom = 'maitrise_arme_part'");
  const ecarts = defaireLeSite(m.db);
  assert.deepEqual(ecarts, []);
  assert.equal(q(m.db, 'SELECT effet FROM capacite WHERE id = ?', don.id)[0].effet, don.effet, 'le don est à son état d’avant');
  assert.deepEqual(q(m.db, 'SELECT 1 FROM maitrise_arme_part WHERE capacite_id = ?', don.id), [], 'ses parts d’après le lot n’y sont plus');
  assert.deepEqual(q(m.db, "SELECT plafond FROM numero_donne WHERE table_nom = 'maitrise_arme_part'"), plafonds, 'refaire les parts ne donne aucun numéro (la copie d’import reste celle de l’import)');
  sourcesJustes(m.db, 'les parts sont celles du lecteur');
  m.db.close();
});
