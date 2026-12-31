// L'encart « Informations générales » d'une race (R521, migration 0202) : ce que le service écrit (site, lot de changements), ce que la page reçoit, le corps
// de la page, l'annulation et la suppression d'une race. Valeurs d'essai inventées ; la race est prise par sa place dans la base d'essai.
//   node --test test/serveur-edition-races-informations.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, appliquer, deposer, lire } from '../serveur/edition-lots.mjs';
import { donneesDeRace, enregistrer, rejouerLeJournal } from '../serveur/edition.mjs';
import { corpsDeRace, etatDeRace } from '../src/lib/corps-races.mjs';
import { chargerRaces } from '../src/lib/races-db.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { chargerJournal, journalExporte } from './aide-journal.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-races-informations');
const ouvertes = [];
after(() => ouvertes.forEach((db) => db.close()));

function monde(nom) {
  const db = ouvrirBaseVivante(copieDeLaBaseLegere(racine, nom));
  ouvertes.push(db);
  db.exec('DELETE FROM race_mensuration');
  db.exec('UPDATE race SET nom_masculin = NULL, nom_feminin = NULL, nom_pluriel = NULL, note_noms = NULL, esperance_de_vie = NULL, culture_reference = NULL, informations = NULL');
  const un = (sql, ...p) => { const l = db.prepare(sql).get(...p); return l ? { ...l } : undefined; };
  const race = un('SELECT id, nom FROM race ORDER BY ordre');
  const corps = () => un('SELECT corps_md FROM page WHERE id = ?', race.id).corps_md;
  const etat = () => etatDeRace((sql, ...p) => db.prepare(sql).all(...p), race.id);
  const site = (operation) => enregistrer(db, { page: 'essai', operations: [operation] });
  return { db, un, race, corps, etat, site };
}

test('le site pose, change, vide et retire les champs et les mensurations ; la page et le corps suivent', () => {
  const m = monde('site');
  const { db, race } = m;
  // le corps de l'extrait peut porter des balises posées hors des tables : on part du corps recalculé
  const avant = corpsDeRace(m.corps(), m.etat());
  m.site({ op: 'modifier', table: 'race', cle: { id: race.id }, valeurs: { nom_feminin: '  Essaine  ', informations: 'Texte libre\n- un point', nom_pluriel: '' } });
  m.site({ op: 'mensurations_de_race', race: race.id, sexe: 'M', taille_min_cm: '150', taille_max_cm: 190 });
  m.site({ op: 'mensurations_de_race', race: race.id, sexe: 'commun', poids_moy_kg: 70 });
  m.site({ op: 'mensurations_de_race', race: race.id, sexe: 'M', taille_moy_cm: 170 });
  const page = chargerRaces(db).races.get(race.id);
  assert.equal(page.informationsGenerales.nom_feminin, 'Essaine');
  assert.equal(page.informationsGenerales.nom_pluriel, null);
  assert.equal(page.informationsGenerales.blocs.length, 2);
  assert.deepEqual(page.mensurations.map((l) => [l.sexe, l.taille_min_cm, l.taille_moy_cm, l.taille_max_cm, l.poids_moy_kg]), [['commun', null, null, null, 70], ['M', 150, 170, 190, null]]);
  const vivant = donneesDeRace(db, race.id);
  assert.deepEqual(vivant.mensurations, page.mensurations);
  assert.deepEqual(vivant.informationsGenerales, page.informationsGenerales);
  assert.match(m.corps(), /## Informations générales/);
  assert.match(m.corps(), /Essaine/);
  assert.match(m.corps(), /Texte libre/);
  assert.equal(corpsDeRace(m.corps(), m.etat()), m.corps(), 'corps d’accord avec les tables');

  // refus en clair, rien n'est écrit
  for (const [valeurs, motif] of [
    [{ taille_min_cm: 200 }, /dépasse/], [{ taille_moy_cm: 1.5 }, /nombre entier/], [{ poids_min_kg: 0 }, /positif/], [{ poids_min_kg: '1,85 m' }, /nombre entier/], [{ taille: 3 }, /inconnu/],
  ]) {
    assert.throws(() => m.site({ op: 'mensurations_de_race', race: race.id, sexe: 'M', ...valeurs }), (e) => e.statut === 400 && motif.test(e.message));
  }
  assert.throws(() => m.site({ op: 'mensurations_de_race', race: race.id, sexe: 'X', taille_min_cm: 1 }), (e) => e.statut === 400);
  assert.equal(m.un('SELECT taille_min_cm FROM race_mensuration WHERE race_id = ? AND sexe = ?', race.id, 'M').taille_min_cm, 150);

  // la dernière valeur vidée retire la ligne ; tout vidé, le corps d'avant revient
  m.site({ op: 'mensurations_de_race', race: race.id, sexe: 'M', taille_min_cm: null, taille_moy_cm: '', taille_max_cm: null });
  m.site({ op: 'mensurations_de_race', race: race.id, sexe: 'commun', poids_moy_kg: null });
  assert.equal(m.un('SELECT count(*) AS n FROM race_mensuration').n, 0);
  m.site({ op: 'modifier', table: 'race', cle: { id: race.id }, valeurs: { nom_feminin: '', informations: '' } });
  assert.equal(m.corps(), avant);
});

test('une race créée sur le site reçoit l’encart', () => {
  const m = monde('creee');
  m.site({ op: 'creer', entite: 'race', valeurs: { nom: 'Race d’essai informations', nature: 'pure' } });
  const id = m.un("SELECT id FROM race WHERE nom = 'Race d’essai informations'").id;
  m.site({ op: 'mensurations_de_race', race: id, sexe: 'F', poids_max_kg: 90 });
  m.site({ op: 'modifier', table: 'race', cle: { id }, valeurs: { culture_reference: 'Culture d’essai' } });
  const corps = m.un('SELECT corps_md FROM page WHERE id = ?', id).corps_md;
  assert.match(corps, /^(?:[^\n]*\n\n)?## Informations générales/);
  assert.match(corps, /Culture d’essai/);
  assert.match(corps, /90 kg/);
});

/** Le format d'un lot à déposer qui remplit tout l'encart d'une race. */
const lotComplet = (raceId) => ({
  format: 'maverick-lot/1',
  titre: 'Informations générales d’une race (essai)',
  nature: 'source',
  operations: [
    {
      table: 'race', cle: { id: raceId }, operation: 'modifier',
      avant: { nom_masculin: null, nom_feminin: null, nom_pluriel: null, note_noms: null, esperance_de_vie: null, culture_reference: null, informations: null },
      apres: {
        nom_masculin: 'Essain', nom_feminin: 'Essaine', nom_pluriel: 'Essains', note_noms: 'Note d’essai', esperance_de_vie: 'Environ cent ans (essai)',
        culture_reference: 'Culture d’essai', informations: 'Un paragraphe d’essai.\n\n- un point\n- un autre',
      },
    },
    ...[['commun', 160, 170, 180, 50, 60, 70], ['F', 150, 160, 170, 45, 55, 65], ['M', 170, 180, 190, 60, 75, 90]].map(([sexe, a, b, c, d, e, f]) => ({
      table: 'race_mensuration', cle: { race_id: raceId, sexe }, operation: 'inserer',
      apres: { race_id: raceId, sexe, taille_min_cm: a, taille_moy_cm: b, taille_max_cm: c, poids_min_kg: d, poids_moy_kg: e, poids_max_kg: f },
    })),
  ],
});

test('un lot déposé remplit tout l’encart, s’applique puis s’annule', async () => {
  const m = monde('lot');
  const { db, race } = m;
  const avant = corpsDeRace(m.corps(), m.etat());
  const deposerUnLot = async (lot) => {
    const { id } = await deposer(() => db, lot, { enArrierePlan: false, dossier: join(racine, 'essais'), controle: { ouvertHorsEdition: true } });
    return lire(db, id);
  };
  const lot = await deposerUnLot(lotComplet(race.id));
  assert.equal(lot.essai.verdict, 'applicable', JSON.stringify(lot.essai));
  assert.equal((await appliquer(db, lot.id, {})).etat, 'applique');
  assert.deepEqual(chargerRaces(db).races.get(race.id).mensurations.map((l) => l.sexe), ['commun', 'F', 'M']);
  assert.match(m.corps(), /Essaine/);
  assert.equal(corpsDeRace(m.corps(), m.etat()), m.corps());
  assert.equal((await annuler(db, lot.id, {})).etat, 'annule');
  assert.equal(m.un('SELECT count(*) AS n FROM race_mensuration').n, 0);
  assert.equal(m.un('SELECT nom_feminin FROM race WHERE id = ?', race.id).nom_feminin, null);
  assert.equal(m.corps(), avant);

  // une ligne incohérente ne s'applique pas
  const faux = lotComplet(race.id);
  faux.operations = [{ ...faux.operations[1], apres: { ...faux.operations[1].apres, taille_min_cm: 999 } }];
  const refuse = await deposerUnLot(faux);
  assert.notEqual(refuse.essai.verdict, 'applicable');
  assert.match(JSON.stringify(refuse.essai), /dépasse/);
});

test('le journal rejoué sur des règles neuves redonne les champs, les mensurations et le corps', () => {
  const m = monde('rejeu-source');
  m.site({ op: 'modifier', table: 'race', cle: { id: m.race.id }, valeurs: { nom_pluriel: 'Essains' } });
  m.site({ op: 'mensurations_de_race', race: m.race.id, sexe: 'commun', taille_moy_cm: 170 });
  const neuve = monde('rejeu-cible');
  neuve.db.exec('PRAGMA foreign_keys = OFF');
  neuve.db.exec('BEGIN');
  chargerJournal(neuve.db, journalExporte(m.db));
  const sortie = {};
  rejouerLeJournal(neuve.db, sortie);
  neuve.db.exec('COMMIT');
  assert.deepEqual(sortie.illisibles, []);
  assert.deepEqual(donneesDeRace(neuve.db, m.race.id).mensurations, donneesDeRace(m.db, m.race.id).mensurations);
  assert.equal(neuve.corps(), m.corps());
});

test('supprimer la page d’une race emporte ses tailles et poids', async () => {
  const { planDeLaPage } = await import('../serveur/edition-suppression-page.mjs');
  const m = monde('suppression');
  m.site({ op: 'mensurations_de_race', race: m.race.id, sexe: 'F', poids_max_kg: 90 });
  assert.match(JSON.stringify(planDeLaPage(m.db, m.race.id)), /race_mensuration/);
});
