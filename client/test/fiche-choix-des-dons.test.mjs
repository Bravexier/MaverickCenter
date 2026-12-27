// Le « Sexe » d'un personnage et le choix qu'un don demande à la fiche, famille d'armes ou endroit du corps (R507, R510, R511 ; migration 0200) : le
// moteur (lib/fiche-moteur.mjs#choixDesDons), l'enregistrement et la relecture par le service (serveur/fiches.mjs). Les bonus qui demandent un choix sont
// posés par le test sur une copie de l'état d'import (test/aide-bonus-des-dons.mjs) : ceux du site de dev se modifient librement.
//   node --test test/fiche-choix-des-dons.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { enregistrerFiche, lireFiche } from '../serveur/fiches.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { reglesAvecDesBonus } from './aide-bonus-des-dons.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const FIDELITE = 'capacites/moine-fidelite';
const DON_DE_RACE = 'races/orios#don:terre-en-innee';
const regles = reglesAvecDesBonus('fiche-choix-des-dons', [
  { capacite_id: FIDELITE, cible: 'degats_armes', valeur: 6, arme_genre: 'choisie' },
  { race_don_id: DON_DE_RACE, cible: 'armure_ap', valeur: 2, zone: 'choisie' },
]);
const famille = M.famillesMaitrisables(regles)[0].id;
const xpDuNiveau = (n) => regles.niveaux.find((l) => l.niveau === n).xp_min;
const fiche = (niveau, reste = {}) => ({
  ...ficheVide('Essai'), race_id: 'races/orios', ethnie_id: 'races/orios#ethnie:orios-de-terre', magie_innee_id: 'magies/magie-de-la-terre', xp: xpDuNiveau(niveau), mode_classe: 'bi',
  classes: [{ rang: 1, classe_id: 'classes/moine', specialite_id: null }], ...reste,
});

test('R507, R510 : chaque don acquis à choix a sa ligne, avec sa liste ; un don pas encore acquis n’en a pas', () => {
  const [classe, race] = M.choixDesDons(regles, fiche(5));
  assert.equal(classe.source, FIDELITE);
  assert.equal(classe.genre, 'famille');
  assert.deepEqual(classe.options.map((o) => o.id), M.famillesMaitrisables(regles).map((f) => f.id));
  assert.match(classe.nom, /\(.+\)$/);
  assert.deepEqual([classe.choisi, classe.fait], [null, false]);
  assert.equal(race.source, DON_DE_RACE);
  assert.equal(race.genre, 'zone');
  assert.deepEqual(race.options, [{ id: 'tete', nom: 'Tête' }, { id: 'torse', nom: 'Torse' }, { id: 'bras', nom: 'Bras' }]);
  assert.deepEqual(M.choixDesDons(regles, fiche(4)).map((c) => c.source), [DON_DE_RACE]);
});

test('R507, R510 : le choix fait se pose, se change, se retire ; seul un choix d’un don acquis, parmi sa liste, s’enregistre', () => {
  let f = fiche(5);
  Object.assign(f, M.donChoixApresChoix(f, FIDELITE, 'famille', famille));
  Object.assign(f, M.donChoixApresChoix(f, DON_DE_RACE, 'zone', 'torse'));
  assert.deepEqual(f.don_choix, [{ source: FIDELITE, arme_famille_id: famille }, { source: DON_DE_RACE, zone: 'torse' }]);
  assert.deepEqual(M.choixDesDons(regles, f).map((c) => [c.choisi, c.fait]), [[famille, true], ['torse', true]]);
  assert.deepEqual(M.donChoixValables(regles, f), f.don_choix);
  assert.deepEqual(M.donChoixApresChoix(f, FIDELITE, 'famille', null), { don_choix: [{ source: DON_DE_RACE, zone: 'torse' }] });

  const perime = { ...f, don_choix: [{ source: FIDELITE, arme_famille_id: 'famille-disparue' }, { source: DON_DE_RACE, zone: 'jambes' }] };
  assert.deepEqual(M.donChoixValables(regles, perime), []);
  assert.deepEqual(M.choixDesDons(regles, perime).map((c) => c.fait), [false, false]);
  assert.deepEqual(M.donChoixValables(regles, { ...f, xp: xpDuNiveau(4) }), [{ source: DON_DE_RACE, zone: 'torse' }], 'don plus acquis');
  assert.deepEqual(M.donChoixValables(regles, { ...f, race_id: 'races/humain' }), [{ source: FIDELITE, arme_famille_id: famille }], 'don de race perdu');
});

test('R507, R510 : un choix pas fait figure parmi les choix en attente, sous le nom du don', () => {
  const attente = (f) => M.choixEnAttente(regles, f).filter((c) => c.nature === 'don_choix');
  const sans = attente(fiche(5));
  assert.deepEqual(sans.map((c) => c.cle), [M.cleDeChoix.donChoix(FIDELITE), M.cleDeChoix.donChoix(DON_DE_RACE)]);
  assert.match(sans[0].libelle, /famille d’armes/);
  assert.match(sans[1].libelle, /endroit/);
  assert.deepEqual(attente(fiche(5, { don_choix: [{ source: FIDELITE, arme_famille_id: famille }, { source: DON_DE_RACE, zone: 'bras' }] })), []);
});

test('R511 : « Sexe » (F, M ou vide) et choix d’un don s’enregistrent et se relisent ; une autre valeur est refusée avec un message clair', () => {
  const copie = fichierTemporaire('maverick.db', 'fiche-choix-des-dons-service');
  copyFileSync(cheminDImport(), copie);
  const db = new DatabaseSync(copie);
  db.exec('PRAGMA foreign_keys = ON');
  const envoi = { nom: 'Essai', sexe: 'F', don_choix: [{ source: FIDELITE, arme_famille_id: famille }, { source: DON_DE_RACE, zone: 'tete' }] };
  const { id } = enregistrerFiche(db, envoi).personnage;
  const lue = () => lireFiche(db, id);
  assert.equal(lue().sexe, 'F');
  assert.deepEqual(lue().don_choix, [
    { source: FIDELITE, arme_famille_id: famille, zone: null }, { source: DON_DE_RACE, arme_famille_id: null, zone: 'tete' },
  ]);
  const modifier = (champs) => enregistrerFiche(db, { version: lue().version, ...champs }, { id });
  modifier({ sexe: 'M' });
  assert.equal(lue().sexe, 'M');
  modifier({ sexe: '' });
  assert.equal(lue().sexe, null);
  const refuse = (champs, motif) => assert.throws(() => modifier(champs), (e) => motif.test(JSON.stringify([e.message, e.details])));
  refuse({ sexe: 'X' }, /F, M ou vide/);
  refuse({ don_choix: [{ source: FIDELITE, arme_famille_id: famille, zone: 'tete' }] }, /famille d’armes ou un endroit/);
  refuse({ don_choix: [{ source: FIDELITE, zone: 'jambes' }] }, /Tête, Torse ou Bras/);
  db.close();
});
