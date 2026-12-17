// Migration 0163 (chantier 9, PR 1) : race_onglet fondue dans race, race_magie_onglet dans race_magie.rang_onglet. Un lot, un journal ou une trace d'historique d'avant
// qui nomment ces tables sont lus sur les tables d'aujourd'hui (lib/lignes-d-avant-0163.mjs), comme avec la 0154 : rejouables et annulables, jamais refusés (R291).
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { ancienneEcritureDuMenage0144 } from '../serveur/edition.mjs';
import { ecritureDAvant0163, estUneTableFondue0163, operationDAvant0163, operationsDAvant0163, TABLES_FONDUES_0163 } from '../src/lib/lignes-d-avant-0163.mjs';
import { operationDAujourdhui } from '../src/lib/lignes-d-avant-0154.mjs';
import { lireHistorique, historiqueSite } from '../src/lib/historique-site.mjs';
import { FORMAT_DU_LOT, lireUnLot } from '../src/lib/lot-de-changements.mjs';
import { aLaStructureDe0163, comparerBases } from '../src/lib/notes-de-version.mjs';
import { COLONNES_DE_CONTENU_RETIREES, TABLES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const CLE = { race_id: 'races/humain' };
const MAGIE = { race_id: 'races/nain', magie_id: 'magies/magie-du-feu' };

test('les deux tables fondues sont déclarées retirées ; rien d’autre n’est touché', () => {
  assert.deepEqual([...TABLES_FONDUES_0163], ['race_onglet', 'race_magie_onglet']);
  for (const t of TABLES_FONDUES_0163) assert.ok(TABLES_DE_CONTENU_RETIREES.includes(t), t);
  assert.equal(estUneTableFondue0163('race'), false);
  const autre = { table: 'race_magie', cle: MAGIE, operation: 'modifier', avant: { accessible: 0 }, apres: { accessible: 1 } };
  assert.equal(operationDAvant0163(autre), autre, 'la même opération, sans copie');
  assert.equal(operationDAvant0163(null), null);
});

test('race_onglet : la table, la clé et la provenance deviennent celles de race ; les colonnes de l’onglet gardent leur nom', () => {
  const o = operationDAvant0163({
    rang: 3, table: 'race_onglet', cle: CLE, operation: 'modifier',
    avant: { histoire: 'a', sante_depart: 10, origine: 'races', source_ref: 'x' }, apres: { histoire: 'b', sante_depart: 11 },
  });
  assert.deepEqual(o, { rang: 3, table: 'race', cle: { id: 'races/humain' }, operation: 'modifier', avant: { histoire: 'a', sante_depart: 10 }, apres: { histoire: 'b', sante_depart: 11 } });
  const ligne = operationDAvant0163({ table_nom: 'race_onglet', cle: CLE, operation: 'inserer', avant: null, apres: { race_id: 'races/humain', onglet: 'Humain', histoire: 'h' } });
  assert.deepEqual([ligne.table_nom, ligne.cle, ligne.apres], ['race', { id: 'races/humain' }, { onglet: 'Humain', histoire: 'h' }]);
});

test('race_magie_onglet : poser la ligne donne son rang à la case, la retirer le remet à NULL, changer son rang change rang_onglet', () => {
  const pose = operationDAvant0163({ table: 'race_magie_onglet', cle: MAGIE, operation: 'inserer', avant: null, apres: { ...MAGIE, rang: 4, origine: 'races', source_ref: 'x' } });
  assert.deepEqual(pose, { table: 'race_magie', cle: MAGIE, operation: 'modifier', avant: { rang_onglet: null }, apres: { rang_onglet: 4 } });
  const retire = operationDAvant0163({ table: 'race_magie_onglet', cle: MAGIE, operation: 'supprimer', avant: { ...MAGIE, rang: 2 }, apres: null });
  assert.deepEqual(retire, { table: 'race_magie', cle: MAGIE, operation: 'modifier', avant: { rang_onglet: 2 }, apres: { rang_onglet: null } });
  const change = operationDAvant0163({ table: 'race_magie_onglet', cle: MAGIE, operation: 'modifier', avant: { rang: 2 }, apres: { rang: 3 } });
  assert.deepEqual([change.avant, change.apres], [{ rang_onglet: 2 }, { rang_onglet: 3 }]);
});

test('une ligne du journal ou de l’historique (clé, avant et après en JSON) se lit de la même façon ; operationDAujourdhui et les lots la reprennent', () => {
  const m = { table_nom: 'race_onglet', cle: JSON.stringify(CLE), operation: 'modifier', avant: JSON.stringify({ histoire: 'a' }), apres: JSON.stringify({ histoire: 'b' }), lot_id: 'L' };
  assert.deepEqual(ecritureDAvant0163(m), { ...m, table_nom: 'race', cle: '{"id":"races/humain"}' });
  assert.equal(ecritureDAvant0163({ ...m, table_nom: 'sort' }).table_nom, 'sort');
  assert.equal(operationDAujourdhui({ table: 'race_onglet', cle: CLE, operation: 'modifier', avant: { histoire: 'a' }, apres: { histoire: 'b' } }).table, 'race');
  assert.deepEqual(operationsDAvant0163([{ table: 'race_onglet', cle: CLE, operation: 'modifier', apres: { histoire: 'b' } }]).map((o) => o.table), ['race']);
  const lot = lireUnLot(JSON.stringify({
    format: FORMAT_DU_LOT, titre: 't', nature: 'decision', decision: 'R13',
    operations: [
      { table: 'race_onglet', cle: CLE, operation: 'modifier', avant: { histoire: 'a' }, apres: { histoire: 'b' } },
      { table: 'race_magie_onglet', cle: MAGIE, operation: 'supprimer', avant: { ...MAGIE, rang: 1 }, apres: null },
    ],
  }));
  assert.deepEqual(lot.operations.map((o) => [o.table, o.operation]), [['race', 'modifier'], ['race_magie', 'modifier']]);
});

test('historique : une trace d’avant la 0163 est lue sur race et race_magie, la valeur d’import suit', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE race (id TEXT PRIMARY KEY, histoire TEXT);
    CREATE TABLE race_magie (race_id TEXT, magie_id TEXT, rang_onglet INTEGER, PRIMARY KEY (race_id, magie_id));
    CREATE TABLE historique_modification (lot_id TEXT, rang INTEGER, fait_le TEXT, resume TEXT, version TEXT, table_nom TEXT, cle TEXT, operation TEXT, avant TEXT, apres TEXT, nature TEXT, decision TEXT);
    INSERT INTO race VALUES ('races/humain', 'b');
    INSERT INTO race_magie VALUES ('races/nain', 'magies/magie-du-feu', 3);
  `);
  const ligne = db.prepare('INSERT INTO historique_modification VALUES (?, 1, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL)');
  ligne.run('L1', '2026-12-01T10:00:00Z', 'Histoire', 'race_onglet', JSON.stringify(CLE), 'modifier', JSON.stringify({ histoire: 'a' }), JSON.stringify({ histoire: 'b' }), 'saisie');
  ligne.run('L2', '2026-12-02T10:00:00Z', 'Liste', 'race_magie_onglet', JSON.stringify(MAGIE), 'inserer', null, JSON.stringify({ ...MAGIE, rang: 3 }), 'saisie');
  const traces = lireHistorique(db);
  assert.deepEqual(traces.map((t) => [t.table, t.cle]), [['race', { id: 'races/humain' }], ['race_magie', MAGIE]]);
  const h = historiqueSite(db);
  assert.equal(h.valeurDImport('race', { id: 'races/humain' }, 'histoire'), 'a', 'la valeur d’avant la saisie du site');
  assert.equal(h.modifiee('race_magie', MAGIE, 'rang_onglet'), true);
  db.close();
});

test('notes de version : la production d’avant la 0163 (race_onglet, race_magie_onglet) est ramenée à la structure d’aujourd’hui, sans fausse différence', () => {
  const race = { id: 'races/nain', nom: 'Nain', ordre: 1 };
  const avant = {
    tables: {
      race: [race],
      race_onglet: [{ race_id: 'races/nain', onglet: 'Nain', histoire: 'H', sante_depart: 10, origine: 'races', source_ref: 'x' }],
      race_magie: [{ race_id: 'races/nain', magie_id: 'magies/magie-du-feu', accessible: 1 }, { race_id: 'races/nain', magie_id: 'magies/magie-de-lombre', accessible: 1 }],
      race_magie_onglet: [{ race_id: 'races/nain', magie_id: 'magies/magie-du-feu', rang: 1 }],
      magie: [{ id: 'magies/magie-du-feu', nom: 'Feu', ordre: 1 }, { id: 'magies/magie-de-lombre', nom: 'Ombre', ordre: 2 }],
    },
  };
  const ramenee = aLaStructureDe0163(avant);
  assert.ok(!('race_onglet' in ramenee.tables) && !('race_magie_onglet' in ramenee.tables));
  assert.deepEqual([ramenee.tables.race[0].histoire, ramenee.tables.race[0].sante_depart, ramenee.tables.race[0].origine], ['H', 10, undefined]);
  assert.deepEqual(ramenee.tables.race_magie.map((l) => l.rang_onglet), [1, null]);
  assert.equal(aLaStructureDe0163(ramenee), ramenee, 'sans effet sur une base d’aujourd’hui');
  // la même base, déjà à la structure d'aujourd'hui, ne donne aucune ligne de note ; une valeur changée n'en donne qu'une, sur la race
  const aujourdhui = { tables: { ...ramenee.tables, race: [{ ...ramenee.tables.race[0] }] } };
  assert.deepEqual(comparerBases(avant, aujourdhui), []);
  aujourdhui.tables.race[0].histoire = 'H2';
  const lignes = comparerBases(avant, aujourdhui);
  assert.deepEqual(lignes.map((l) => [l.table_nom, l.colonne, l.nature]), [['race', 'histoire', 'modifie']]);
});

test('rejeu : l’adaptateur du journal lit race_onglet et race_magie_onglet sur race et race_magie ; les copies de la fiche retirées de race sont ôtées', () => {
  const racine = dossierTemporaire('lignes-d-avant-0163');
  mkdirSync(racine, { recursive: true });
  const db = ouvrirBaseVivante(copieDeLaBaseLegere(racine, 'base'));
  const adapte = ancienneEcritureDuMenage0144(db);
  const ecriture = (table, operation, cle, avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: table, cle: JSON.stringify(cle), operation,
    avant: avant === null ? null : JSON.stringify(avant), apres: apres === null ? null : JSON.stringify(apres) });
  const onglet = adapte(ecriture('race_onglet', 'modifier', CLE, { histoire: 'a' }, { histoire: 'b' }));
  assert.deepEqual([onglet.table_nom, onglet.cle, onglet.apres], ['race', '{"id":"races/humain"}', '{"histoire":"b"}']);
  const liste = adapte(ecriture('race_magie_onglet', 'inserer', MAGIE, null, { ...MAGIE, rang: 2 }));
  assert.deepEqual([liste.table_nom, liste.operation, liste.apres], ['race_magie', 'modifier', '{"rang_onglet":2}']);
  // les copies de la fiche (race.sante, vitesse_terre, don_base_*) : ôtées de l'avant et de l'après ; la modification qui ne portait qu'elles est sautée
  const retirees = COLONNES_DE_CONTENU_RETIREES.race;
  assert.deepEqual([...retirees].sort(), ['don_base_brut', 'don_base_effets', 'don_base_nom', 'don_base_type', 'sante', 'vitesse_terre']);
  const seule = adapte(ecriture('race', 'modifier', { id: 'races/humain' }, { sante: 10, vitesse_terre: 4 }, { sante: 11, vitesse_terre: 5 }));
  assert.equal(seule.sansEffet, true);
  const mixte = adapte(ecriture('race', 'modifier', { id: 'races/humain' }, { sante: 10, presentation: 'a' }, { sante: 11, presentation: 'b' }));
  assert.equal(mixte.sansEffet, undefined);
  assert.deepEqual([JSON.parse(mixte.avant), JSON.parse(mixte.apres)], [{ presentation: 'a' }, { presentation: 'b' }]);
  db.close();
});
