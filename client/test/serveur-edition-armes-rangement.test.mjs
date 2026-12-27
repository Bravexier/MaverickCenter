// Ranger les armes de monstres parmi les autres (décision R517) : une arme change de famille et porte la mention « Arme de monstre », par le site comme par un
// lot ; annuler une ligne ou le lot la remet exactement comme avant, corps de la page compris (R291). La base vivante part de l'état d'import, où les armes de
// monstres sont encore dans leur bandeau : le test vaut avant comme après que le lot R517 a été déposé sur le site de dev. Armes choisies par id ou par
// famille, jamais par leur nom.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { corpsEntierDesArmes } from '../serveur/edition-armes.mjs';
import { netsDuLot } from '../serveur/edition-lots.mjs';
import { lireTables } from '../serveur/notes-de-version.mjs';
import { chargerArmes } from '../src/lib/armes-db.mjs';
import { ligneDArme, PAGE_DES_ARMES, titreDeSectionDeFamille } from '../src/lib/corps-armes.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { comparerBases, TABLES_LUES } from '../src/lib/notes-de-version.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const MONSTRES = 'arme-de-monstres';
const racine = dossierTemporaire('rangement-armes');
let compteur = 0;

function monter() {
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, `b${(compteur += 1)}`) }).chemin);
  // à l'import, des migrations ont réécrit des colonnes que le corps de la page n'a pas suivies : il se refait des tables avant l'essai
  db.prepare('UPDATE page SET corps_md = ? WHERE id = ?').run(corpsEntierDesArmes(db, db.prepare('SELECT corps_md FROM page WHERE id = ?').get(PAGE_DES_ARMES).corps_md), PAGE_DES_ARMES);
  const service = { base: () => db, etat: () => ({}), edition: true, connexion: { session: () => ({ u: 'u-createur', n: 'createur' }) } };
  const appel = (methode, chemin, corps) => traiter({ methode, chemin, entetes: { 'content-type': 'application/json' }, corps: corps && JSON.stringify(corps) }, service);
  const enregistrer = (operations) => appel('POST', '/api/edition/', { page: `${PAGE_DES_ARMES}/`, operations });
  const arme = (id) => ({ ...db.prepare('SELECT * FROM arme WHERE id = ?').get(id) });
  const armes = () => db.prepare('SELECT * FROM arme ORDER BY id').all().map((a) => ({ ...a }));
  const corps = () => db.prepare('SELECT corps_md FROM page WHERE id = ?').get(PAGE_DES_ARMES).corps_md;
  /** Les lignes de tableau de la section d'une famille dans le corps de la page. */
  const section = (familleId) => {
    const titre = titreDeSectionDeFamille(db.prepare('SELECT * FROM arme_famille WHERE id = ?').get(familleId));
    const l = corps().split('\n');
    const debut = l.indexOf(titre);
    const fin = l.findIndex((x, k) => k > debut && x.startsWith('## '));
    return l.slice(debut, fin < 0 ? l.length : fin).filter((x) => x.startsWith('|'));
  };
  /** Chaque famille écrit dans le corps exactement ses armes, dans leur ordre (l'en-tête et le séparateur du tableau passés). */
  const corpsJuste = () => {
    for (const { id, nom } of db.prepare('SELECT id, nom FROM arme_famille').all()) {
      assert.deepEqual(section(id).slice(2), db.prepare('SELECT * FROM arme WHERE famille_id = ? ORDER BY ordre').all(id).map(ligneDArme), nom);
    }
  };
  return { db, appel, enregistrer, arme, armes, corps, section, corpsJuste };
}

const modifier = (id, valeurs) => ({ op: 'modifier', table: 'arme', cle: { id }, valeurs });
const armeDe = (db, familleId, rang = 0) => ({ ...db.prepare('SELECT * FROM arme WHERE famille_id = ? ORDER BY ordre LIMIT 1 OFFSET ?').get(familleId, rang) });

test('R517 : une arme change de famille (à la fin, identifiant inchangé, sa ligne change de section) et porte la mention ; les refus', () => {
  const { db, enregistrer, arme, section, corpsJuste } = monter();
  const avant = armeDe(db, 'hache');
  const dernier = db.prepare("SELECT max(ordre) AS m FROM arme WHERE famille_id = 'epees'").get().m;
  const r = enregistrer([modifier(avant.id, { famille_id: 'epees', de_monstre: '1' })]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const apres = arme(avant.id);
  assert.deepEqual([apres.famille_id, apres.ordre, apres.de_monstre], ['epees', dernier + 1, 1]);
  assert.equal(section('epees').at(-1), ligneDArme(apres));
  assert.ok(!section('hache').includes(ligneDArme(avant)));
  corpsJuste();
  // aucune arme n'entre dans ARME DE MONSTRES ; nom déjà pris dans la famille d'arrivée : 409
  assert.equal(enregistrer([modifier(avant.id, { famille_id: MONSTRES })]).statut, 400);
  const autre = armeDe(db, 'dagues');
  assert.equal(enregistrer([modifier(avant.id, { famille_id: 'dagues', nom: autre.nom })]).statut, 409);
  // une arme encore dans ARME DE MONSTRES ne se modifie qu'en en sortant
  const monstre = armeDe(db, MONSTRES);
  assert.equal(enregistrer([modifier(monstre.id, { de_monstre: '1' })]).statut, 400);
  const sortie = enregistrer([modifier(monstre.id, { famille_id: 'dagues', de_monstre: '1', mains: 'une' })]);
  assert.equal(sortie.statut, 200, JSON.stringify(sortie.corps));
  assert.deepEqual([arme(monstre.id).famille_id, arme(monstre.id).mains, arme(monstre.id).de_monstre], ['dagues', 'une', 1]);
  corpsJuste();
  // la création accepte la mention ; absente, elle vaut « non »
  const creer = (nom, plus = {}) => enregistrer([{ op: 'creer', entite: 'arme', valeurs: { famille_id: 'dagues', nom, competence_brut: 'Arme Légère', type_id: 'dague', depart_possible: '0', ...plus } }]);
  const avec = creer(`Croc d’essai ${process.pid}`, { de_monstre: '1' });
  assert.equal(avec.statut, 200, JSON.stringify(avec.corps));
  assert.equal(arme(avec.corps.crees[0].id).de_monstre, 1);
  assert.equal(arme(creer(`Lame d’essai ${process.pid}`).corps.crees[0].id).de_monstre, 0);
  // la mention arrive jusqu'aux données de la page Armes et de la fiche, avec la famille d'arrivée
  assert.equal(chargerArmes(db).familles.find((f) => f.id === 'dagues').armes.find((x) => x.id === monstre.id).de_monstre, 1);
  const deLaFiche = chargerReglesDeFiche(db).armes.find((x) => x.id === monstre.id);
  assert.deepEqual([deLaFiche.famille_id, deLaFiche.de_monstre], ['dagues', true]);
  assert.ok(deLaFiche.solidite >= 1, 'sortie de la famille sans maîtrise, elle a la solidité d’une arme');
});

test('R517, R291 : le lot range des armes de monstres et en crée une ; annuler une ligne puis le lot les remet comme avant, corps compris', async () => {
  const { db, appel, arme, armes, corps, section, corpsJuste } = monter();
  const [a, b, c] = [armeDe(db, MONSTRES, 0), armeDe(db, MONSTRES, 1), armeDe(db, MONSTRES, 2)];
  assert.ok(c.id, 'trois armes de monstres à l’import');
  const etatAvant = { armes: armes(), corps: corps() };
  const notesAvant = lireTables(db, TABLES_LUES);
  const nom = `Gemme d’essai ${process.pid}`;
  const cree = `ressources/armes#arme:baton-de-combat:gemme-dessai-${process.pid}`;
  // chaque arme vers une famille où son nom est libre
  const familles = ['dagues', 'hache', 'epees'];
  const rangement = (arme0, famille) => ({
    table: 'arme', cle: { id: arme0.id }, operation: 'modifier',
    avant: { famille_id: MONSTRES, de_monstre: 0, mains: arme0.mains }, apres: { famille_id: famille, de_monstre: 1, mains: 'une_ou_deux' },
  });
  const depot = await appel('POST', '/api/edition/lots/', {
    titre: 'Armes rangées (essai)', nature: 'decision', decision: 'R517',
    operations: [
      ...[a, b, c].map((x, i) => rangement(x, familles[i])),
      { table: 'arme', cle: { id: cree }, operation: 'inserer', apres: { id: cree, famille_id: 'baton-de-combat', type_id: 'arme-dhast-baton', nom, mains: 'deux', competence_brut: 'Arme Lourde', depart_possible: 0, de_monstre: 1 } },
    ],
  });
  assert.equal(depot.statut, 201, JSON.stringify(depot.corps));
  const id = depot.corps.id ?? depot.corps.lot.id;
  const applique = await appel('POST', `/api/edition/lots/${id}/appliquer/`, {});
  assert.equal(applique.statut, 200, JSON.stringify(applique.corps));
  [a, b, c].forEach((x, i) => {
    assert.deepEqual([arme(x.id).famille_id, arme(x.id).de_monstre, arme(x.id).mains], [familles[i], 1, 'une_ou_deux']);
    assert.equal(section(familles[i]).at(-1), ligneDArme(arme(x.id)));
  });
  assert.equal(arme(cree).de_monstre, 1);
  corpsJuste();
  // les notes de version disent le changement de famille et la mention en français
  const notes = comparerBases(notesAvant, lireTables(db, TABLES_LUES)).filter((l) => l.domaine === 'armes' && l.entite === a.nom);
  const dit = (champ) => notes.find((l) => l.champ === champ);
  const nomDeFamille = (f) => db.prepare('SELECT nom FROM arme_famille WHERE id = ?').get(f).nom;
  assert.deepEqual([dit('Famille d’armes')?.avant, dit('Famille d’armes')?.apres], [nomDeFamille(MONSTRES), nomDeFamille('dagues')], JSON.stringify(notes));
  assert.deepEqual([dit('Arme de monstre')?.avant, dit('Arme de monstre')?.apres], ['Non', 'Oui']);

  // une seule ligne : celle de la deuxième arme, qui revient à sa place au milieu du bandeau
  const lotId = db.prepare('SELECT lot_id FROM lot_de_changements WHERE id = ?').get(id).lot_id;
  const ligne = netsDuLot(db, lotId).find((n) => n.table === 'arme' && n.cle.id === b.id);
  const une = await appel('POST', `/api/edition/lots/${id}/lignes/${ligne.rang}/annuler/`, {});
  assert.equal(une.statut, 200, JSON.stringify(une.corps));
  assert.deepEqual(arme(b.id), b);
  assert.ok(section(MONSTRES).includes(ligneDArme(b)));
  corpsJuste();

  const tout = await appel('POST', `/api/edition/lots/${id}/annuler/`, {});
  assert.equal(tout.statut, 200, JSON.stringify(tout.corps));
  assert.deepEqual(armes(), etatAvant.armes);
  assert.equal(corps(), etatAvant.corps);
});
