// Migration 0207 (R525) : objet_legendaire_bloc.arme_id est retirée. Les lots passés qui la nomment s'annulent, se montrent et se rejouent sans elle. Lignes
// d'essai inventées (objet, blocs, lots) ; les familles et les armes sont prises par leur id dans la base, aucun contenu n'est épinglé.
//   node --test test/db-0207-armes-legendaires-sans-arme-de-base.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, appliquer, deposer, lire } from '../serveur/edition-lots.mjs';
import { rejouerLeJournal } from '../serveur/edition.mjs';
import { comparerLesSchemas } from '../serveur/structure-sur-place.mjs';
import { cheminBase, trouverRacine } from '../src/lib/donnees.mjs';
import { comparerBases } from '../src/lib/notes-de-version.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const MIGRATION = readFileSync(join(trouverRacine(), 'data', 'migrations', '0207-armes-legendaires-sans-arme-de-base.sql'), 'utf8');
const ARME_ID = `ALTER TABLE objet_legendaire_bloc ADD COLUMN arme_id TEXT REFERENCES arme(id);
  CREATE INDEX objet_legendaire_bloc_arme ON objet_legendaire_bloc (arme_id);`;

const racine = dossierTemporaire('sans-arme-de-base');
const { chemin } = preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'b') });
let db = ouvrirBaseVivante(chemin);
after(() => db.close());

const toutes = (base, sql, ...p) => base.prepare(sql).all(...p).map((l) => ({ ...l }));
const blocs = (base) => toutes(base, 'SELECT rang, famille_id FROM objet_legendaire_bloc WHERE page_id = ? ORDER BY rang', PAGE);

const PAGE = 'lore/essai-sans-arme-de-base';
const type = db.prepare("SELECT m.categorie_id AS id FROM page p JOIN mot_cle m ON m.id = p.mot_cle_id WHERE p.type = 'lore' AND m.categorie_id IS NOT NULL ORDER BY p.id LIMIT 1").get().id;
const arme = db.prepare('SELECT id, famille_id FROM arme ORDER BY id LIMIT 1').get();

const page = {
  id: PAGE, type: 'lore', slug: 'essai-sans-arme-de-base', titre: 'Essai sans arme de base', titre_cle: 'essai-sans-arme-de-base', resume: 'Résumé d’essai.',
  corps_md: 'Lore d’essai.', statut: 'draft', origine: 'docs', source_ref: 'Essai', mot_cle_id: null, slug_adresse: null, definition: null, couleur: null, icone: null,
};
const inserer = (table, cle, apres) => ({ table, cle, operation: 'inserer', apres });
const modifierLeBloc = (rang, apres) => ({
  table: 'objet_legendaire_bloc', cle: { page_id: PAGE, rang }, operation: 'modifier', avant: Object.fromEntries(Object.keys(apres).map((c) => [c, null])), apres,
});
const poser = async (titre, operations) => {
  const depose = await deposer(() => db, { format: 'maverick-lot/1', titre, nature: 'code', operations }, { enArrierePlan: false, dossier: join(racine, 'essais'), controle: { ouvertHorsEdition: true } });
  assert.equal(lire(db, depose.id).essai.verdict, 'applicable', JSON.stringify(lire(db, depose.id).essai));
  assert.equal((await appliquer(db, depose.id, {})).etat, 'applique');
  return depose.id;
};

test('0207 : la colonne et son index partent, la structure est celle de data/schema.sql', () => {
  const schema = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
  const [avant, attendue] = [0, 1].map(() => new DatabaseSync(':memory:', { enableForeignKeyConstraints: false }));
  avant.exec(schema);
  attendue.exec(schema);
  avant.exec(ARME_ID);
  avant.exec(MIGRATION);
  assert.deepEqual(comparerLesSchemas(avant, attendue), []);
});

test('après la 0207, les lots d’avant qui nomment arme_id s’annulent, se montrent et se rejouent sans elle', async () => {
  db.exec(ARME_ID); // la base d'avant : schéma 206
  await poser('Objet d’essai', [
    inserer('page', { id: PAGE }, page),
    { table: 'mot_cle', cle: { id: { $numero: 'm' } }, operation: 'inserer', apres: { id: { $numero: 'm' }, libelle: page.titre, url: `/${PAGE}/` }, ancrage: { table: 'page', id: PAGE, type } },
    inserer('objet_legendaire', { page_id: PAGE }, { page_id: PAGE, categorie: 'arme', figure: 'epee' }),
    inserer('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { page_id: PAGE, rang: 1, type_objet: 'Épée d’essai' }),
    inserer('objet_legendaire_bloc', { page_id: PAGE, rang: 2 }, { page_id: PAGE, rang: 2, titre: 'Forme d’essai' }),
  ]);
  const regles = join(racine, 'regles-d-avant.db');
  db.exec(`VACUUM INTO '${regles}'`);
  const journalDAvant = toutes(db, 'SELECT lot_id FROM modification').map((l) => l.lot_id);
  const lesDeux = await poser('Famille et arme de base', [modifierLeBloc(1, { famille_id: arme.famille_id, arme_id: arme.id })]);
  const armeSeule = await poser('Arme de base seule', [modifierLeBloc(2, { arme_id: arme.id })]);
  const journal = toutes(db, 'SELECT * FROM modification').filter((l) => !journalDAvant.includes(l.lot_id));
  assert.ok(journal.length >= 2);
  const production = join(racine, 'production-d-avant.db');
  db.exec(`VACUUM INTO '${production}'`);

  db.exec(MIGRATION);
  db.close(); // comme au service : la migration passe au démarrage, avant toute lecture de la structure
  db = ouvrirBaseVivante(chemin);

  // la page « Mise à jour » : les lignes des deux lots, face à une production qui porte encore la colonne
  const avant = new DatabaseSync(production, { readOnly: true });
  after(() => avant.close());
  for (const id of [lesDeux, armeSeule]) {
    const montre = lire(db, id, { production: () => new DatabaseSync(production, { readOnly: true }) });
    assert.equal(montre.lignes_indisponibles, undefined);
    assert.ok(montre.lignes.length >= 1);
    assert.ok(montre.lignes.every((l) => l.colonnes.every((c) => c.colonne !== 'arme_id')), JSON.stringify(montre.lignes));
  }
  const seule = lire(db, armeSeule).lignes[0];
  assert.deepEqual([seule.annulable_seule, Boolean(seule.motif)], [false, true]);
  assert.ok(comparerBases(avant, db));

  // le rejeu du journal sur des règles au schéma 207
  const copie = join(racine, 'rejeu.db');
  copyFileSync(regles, copie);
  const neuve = ouvrirBaseVivante(copie);
  after(() => neuve.close());
  neuve.exec(MIGRATION);
  neuve.exec('DELETE FROM modification'); // l'objet est déjà dans ces règles : seuls les deux lots sont à rejouer
  const recopier = (table, ligne) => {
    const colonnes = Object.keys(ligne);
    neuve.prepare(`INSERT OR IGNORE INTO ${table} (${colonnes.join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`).run(...colonnes.map((c) => ligne[c]));
  };
  for (const lot of toutes(avant, 'SELECT * FROM modification_lot')) if (journal.some((l) => l.lot_id === lot.id)) recopier('modification_lot', lot);
  for (const ligne of journal) recopier('modification', ligne);
  rejouerLeJournal(neuve, {});
  assert.equal(toutes(neuve, 'SELECT * FROM modification').length, journal.length);
  assert.deepEqual(toutes(neuve, "SELECT * FROM modification WHERE etat = 'conflit'"), []);
  assert.deepEqual(blocs(neuve), [{ rang: 1, famille_id: arme.famille_id }, { rang: 2, famille_id: null }]);

  // annuler la ligne qui portait les deux colonnes remet la famille
  assert.equal((await annuler(db, lesDeux, {})).etat, 'annule');
  assert.deepEqual(blocs(db), [{ rang: 1, famille_id: null }, { rang: 2, famille_id: null }]);
});
