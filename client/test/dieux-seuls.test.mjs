// R475 : les réponses qui restent seules dans la liste des dieux d'une fiche (src/lib/dieux-seuls.mjs), et leurs identifiants présents dans les règles.
//   node --test test/dieux-seuls.test.mjs
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { REPONSES_SEULES, ajouterUnDieu, choisirAuRang, estReponseSeule, idsDesDieux, lignesDeDieux, melangeDeDieux } from '../src/lib/dieux-seuls.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';

test('R475 : quatre réponses restent seules, chacune un dieu de la base', () => {
  assert.deepEqual([...REPONSES_SEULES], ['pas-de-dieu-choisi', 'agnostique', 'atheiste', 'ni-dieu-ni-maitre']);
  const db = new DatabaseSync(cheminDImport(), { readOnly: true });
  try {
    for (const id of REPONSES_SEULES) assert.ok(db.prepare('SELECT 1 FROM dieu WHERE id = ?').get(id), id);
  } finally {
    db.close();
  }
});

test('R475 : un mélange se reconnaît, un ajout le résout, sans doublon et en gardant l’ordre', () => {
  assert.equal(melangeDeDieux(['anna', 'volt']), false);
  assert.equal(melangeDeDieux(['agnostique']), false);
  for (const seule of REPONSES_SEULES) {
    assert.ok(estReponseSeule(seule));
    assert.ok(melangeDeDieux(['anna', seule]), seule);
    assert.deepEqual(ajouterUnDieu(['anna', 'volt'], seule), [seule]);
    assert.deepEqual(ajouterUnDieu([seule], 'anna'), ['anna']);
  }
  assert.deepEqual(ajouterUnDieu(['volt', 'anna'], 'mora'), ['volt', 'anna', 'mora']);
  assert.deepEqual(ajouterUnDieu(['volt', 'anna'], 'volt'), ['volt', 'anna']);
});

test('R475 : choisir à un rang remplace à sa place, vide la ligne, ajoute à la fin ; une réponse seule remplace tout ; jamais de doublon', () => {
  assert.deepEqual(choisirAuRang(['volt', 'anna'], 0, 'mora'), ['mora', 'anna']);
  assert.deepEqual(choisirAuRang(['volt', 'anna'], 2, 'mora'), ['volt', 'anna', 'mora']);
  assert.deepEqual(choisirAuRang(['volt', 'anna', 'mora'], 1, ''), ['volt', 'mora']);
  assert.deepEqual(choisirAuRang(['volt'], 1, ''), ['volt']);
  assert.deepEqual(choisirAuRang(['volt', 'anna'], 1, 'volt'), ['volt', 'anna']);
  assert.deepEqual(choisirAuRang(['volt', 'anna'], 1, 'agnostique'), ['agnostique']);
  assert.deepEqual(choisirAuRang(['agnostique'], 0, 'anna'), ['anna']);
  assert.deepEqual(choisirAuRang([], 0, 'anna'), ['anna']);
});

test('R475 : la liste d’une fiche se lit dans l’ordre des rangs, et se réécrit avec des rangs comptés de 1', () => {
  assert.deepEqual(idsDesDieux([{ dieu_id: 'anna', rang: 2 }, { dieu_id: 'volt', rang: 1 }]), ['volt', 'anna']);
  assert.deepEqual(idsDesDieux(undefined), []);
  assert.deepEqual(lignesDeDieux(['volt', 'anna']), [{ dieu_id: 'volt', rang: 1 }, { dieu_id: 'anna', rang: 2 }]);
});
