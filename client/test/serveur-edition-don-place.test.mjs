// R333 : Omnittant n'a aucune spécialité, ses dons sont des rangées de choix ; le service doit donc (1) supprimer une spécialité SANS don de spécialité, puis ses
// dons « miroirs » (même nom, hors spécialité), et (2) créer un don par un lot de changements à la place EXACTE que le lot donne (`creer_don_place`,
// serveur/edition-lots.mjs#traduireLaCreationDUnDon), avec l'annulation du lot (R291).
// Tout est fabriqué ici (classes d'essai, noms absents de la base) : aucune valeur de règle ni contenu de l'Archimage n'est lu.
//   node --test test/serveur-edition-don-place.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { ErreurEdition, enregistrer } from '../serveur/edition.mjs';
import { annuler, deposer, deposerEtAppliquer, traduire } from '../serveur/edition-lots.mjs';
import { normalize } from '../src/lib/text.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('don-place');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, 'db') }).chemin);
const dossierDesEssais = join(racine, 'essais');
const ligne = (sql, ...p) => db.prepare(sql).get(...p);
const lignes = (sql, ...p) => db.prepare(sql).all(...p);
const ops = (operations) => enregistrer(db, { page: 'classes/x', operations });
const refus = (operations, statut, motif) => assert.throws(() => ops(operations), (e) => e instanceof ErreurEdition && e.statut === statut && motif.test(e.message), `${statut} ${motif}`);

let compteur = 0;
/** Un nom de classe absent de la base (classe, page et pages de dons). */
function nomLibre(base) {
  for (;;) {
    compteur += 1;
    const nom = `${base} ${compteur}${String.fromCharCode(97 + (process.pid % 26))}`;
    if (!ligne('SELECT 1 FROM classe WHERE nom = ? OR id = ?', nom, `classes/${normalize(nom)}`)) return nom;
  }
}
function nouvelleClasse(base) {
  const nom = nomLibre(base);
  const r = ops([{ op: 'creer', entite: 'classe', valeurs: { categorie_id: 'classe-physique-corps-a-corps', nom } }]);
  const id = r.crees?.[0]?.id ?? ligne('SELECT id FROM classe WHERE nom = ?', nom).id;
  return { id, nom, slug: id.slice('classes/'.length) };
}
const creerDon = (valeurs) => ops([{ op: 'creer', entite: 'capacite', valeurs }]);
const idDuDonCree = (r) => r.crees[0].id;

/**
 * Une classe comme l'Archimage d'avant R333 : deux spécialités SANS don de spécialité, et leurs dons « miroirs » (même nom, hors spécialité, sur une même
 * ligne de choix). Le service ne crée pas une telle spécialité : les lignes de la spécialité sont posées en SQL, après les dons.
 */
function classeAMiroirs() {
  const C = nouvelleClasse('Mage miroir');
  const a = `Feu ${C.slug}`;
  const b = `Givre ${C.slug}`;
  const premier = idDuDonCree(creerDon({ classe_id: C.id, niveau: '10', nom: a, type: 'Passif' }));
  const second = idDuDonCree(creerDon({ classe_id: C.id, avec: premier, nom: b, type: 'Passif' }));
  const specialites = [a, b].map((nom, i) => {
    const id = `${C.id}#specialite:${normalize(nom)}`;
    db.prepare("INSERT INTO specialite (id, classe_id, rang, nom, nom_cle, description_titre, description, origine, source_ref, remarque) VALUES (?, ?, ?, ?, ?, NULL, NULL, 'classes', 'essai', NULL)")
      .run(id, C.id, i + 1, nom, normalize(nom));
    db.prepare("INSERT INTO page_entite (entite_table, entite_id, page_id, principale, origine) VALUES ('specialite', ?, ?, 0, 'classes')").run(id, C.id);
    return id;
  });
  return { ...C, miroirs: [premier, second], specialites, noms: [a, b] };
}
/** Une fiche de joueur qui a la spécialité (la classe est lue par `personnage_classe`). */
function ficheQuiACite(id, classeId, specialiteId) {
  if (!ligne('SELECT 1 FROM utilisateur WHERE id = ?', 'utilisateur-don-place')) poserUnCompte(db, 'utilisateur-don-place', 'Joueur essai', '2026-10-11T00:00:00Z');
  db.prepare(`INSERT INTO personnage (id, nature, proprietaire_id, visibilite, nom, mode_classe, xp, alignement_loyal, alignement_chaotique, alignement_bon,
    alignement_mauvais, bourse_pp, bourse_ro, bourse_rf, ambidextrie, cree_le, modifie_le) VALUES (?, 'joueur', 'utilisateur-don-place', 'privee', 'Fiche essai', 'mono',
    0, 0, 0, 0, 0, 0, 0, 0, 0, '2026-10-11T00:00:00Z', '2026-10-11T00:00:00Z')`).run(id);
  db.prepare('INSERT INTO personnage_classe (personnage_id, rang, classe_id, specialite_id) VALUES (?, 1, ?, ?)').run(id, classeId, specialiteId);
}

test('R333 — une spécialité sans don de spécialité se supprime (aucun don emporté), puis ses dons miroirs ; l’ordre inverse reste refusé', () => {
  const C = classeAMiroirs();
  // les garde-fous qui restent : pas de spécialité ajoutée à une classe qui en a sans cartouche, pas d'option au choix miroir, pas de suppression du miroir d'abord
  refus([{ op: 'creer', entite: 'specialite', valeurs: { classe_id: C.id, nom: 'AUTRE', don_nom: 'Autre', don_type: 'Passif' } }], 409, /ne s’ajoutent pas ici/);
  refus([{ op: 'creer', entite: 'capacite', valeurs: { classe_id: C.id, avec: C.miroirs[0], nom: `Troisième ${C.slug}`, type: 'Passif' } }], 409, /donne les spécialités de la classe/);
  refus([{ op: 'supprimer', entite: 'capacite', cle: { id: C.miroirs[0] } }], 409, /supprimez d’abord cette spécialité/);
  assert.equal(ligne('SELECT count(*) AS n FROM capacite WHERE classe_id = ?', C.id).n, 2, 'rien d’écrit par les refus');
  // une fiche cite la première spécialité : elle en est retirée, avec une note (R42, R280)
  ficheQuiACite('fiche-don-place-1', C.id, C.specialites[0]);
  const avantDons = lignes('SELECT id FROM capacite WHERE classe_id = ? ORDER BY id', C.id).map((k) => k.id);
  const r = ops(C.specialites.map((id) => ({ op: 'supprimer', entite: 'specialite', cle: { id } })));
  assert.ok(Array.isArray(r.fiches) || r.fiches === undefined);
  assert.deepEqual(lignes('SELECT id FROM specialite WHERE classe_id = ?', C.id), []);
  assert.deepEqual(lignes('SELECT id FROM capacite WHERE classe_id = ? ORDER BY id', C.id).map((k) => k.id), avantDons, 'la suppression d’une spécialité sans cartouche n’emporte aucun don');
  assert.deepEqual(lignes("SELECT 1 FROM page_entite WHERE entite_table = 'specialite' AND page_id = ?", C.id), []);
  const fiche = ligne('SELECT notes FROM personnage WHERE id = ?', 'fiche-don-place-1');
  assert.match(fiche.notes, /Retrait/, 'la note datée du retrait (R42)');
  assert.equal(ligne('SELECT specialite_id FROM personnage_classe WHERE personnage_id = ?', 'fiche-don-place-1').specialite_id, null);
  // les miroirs ne le sont plus : des dons ordinaires, que l'on supprime (le dernier d'un choix devient reçu sans choix)
  ops([{ op: 'supprimer', entite: 'capacite', cle: { id: C.miroirs[0] } }]);
  assert.equal(ligne('SELECT nature FROM capacite WHERE id = ?', C.miroirs[1]).nature, 'classe');
  ops([{ op: 'supprimer', entite: 'capacite', cle: { id: C.miroirs[1] } }]);
  assert.deepEqual(lignes('PRAGMA foreign_key_check'), []);
});

test('R333 — une spécialité qui a un don de spécialité se supprime toujours avec ses dons ; son don de spécialité ne se supprime pas seul', () => {
  const C = nouvelleClasse('Lame ordinaire');
  const r = ops([{ op: 'creer', entite: 'specialite', valeurs: { classe_id: C.id, nom: `LAME ${C.slug}`, don_nom: `Lame ${C.slug}`, don_type: 'Passif' } }]);
  const specialite = r.crees[0].id;
  const cartouche = ligne('SELECT id FROM capacite WHERE specialite_id = ?', specialite).id;
  refus([{ op: 'supprimer', entite: 'capacite', cle: { id: cartouche } }], 409, /supprimez la spécialité/);
  ops([{ op: 'supprimer', entite: 'specialite', cle: { id: specialite } }]);
  assert.equal(ligne('SELECT 1 FROM capacite WHERE id = ?', cartouche), undefined);
});

// ---------------------------------------------------------------------------------------------------------------------------------------------
// La création d'un don par un lot, à la place exacte
// ---------------------------------------------------------------------------------------------------------------------------------------------
const lot = (operations) => ({ format: 'maverick-lot/1', titre: `Dons d’essai ${(compteur += 1)}`, nature: 'decision', decision: 'R333', operations });
const controle = { ouvertHorsEdition: true };
const appliquer = (operations, options = {}) => deposerEtAppliquer(() => db, lot(operations), { dossier: dossierDesEssais, controle, ...options });
/** Ce que le service tire du nom : « capacites/<slug de la classe>-<nom normalisé> » tant que l'identifiant est libre. */
const idDuDon = (C, nom) => `capacites/${C.slug}-${normalize(nom)}`;
const insertion = (C, nom, place, plus = {}) => ({
  table: 'capacite', cle: { id: idDuDon(C, nom) }, operation: 'inserer',
  apres: {
    id: idDuDon(C, nom), classe_id: C.id, specialite_id: null, nom, nom_cle: normalize(nom), type: 'passif', type_brut: 'Passif', limite_nombre: null, limite_periode: null,
    effet: `Effet de ${nom}.`, source_ref: `Classeur d'essai › ${C.nom} › A1`, remarque: null, origine: 'classes', ...place, ...plus,
  },
});

test('traduire : l’insertion d’un don est une création à sa place (creer_don_place), puis source_ref, puis la vérification de la ligne créée ; le reste est refusé', () => {
  const C = { id: 'classes/x', nom: 'X', slug: 'x' };
  const t = traduire(insertion(C, 'Alpha', { niveau: 10, nature: 'choix', ligne: 18, rang: 2 }));
  assert.deepEqual(t.ops.map((o) => o.op), ['creer_don_place', 'verifier_ligne', 'ecrire_modifier']);
  assert.deepEqual(t.ops[0].place, { specialite_id: null, niveau: 10, nature: 'choix', ligne: 18, rang: 2 });
  assert.equal(t.ops[0].valeurs.type_brut, 'Passif');
  assert.deepEqual(t.ops[2].valeurs, { source_ref: `Classeur d'essai › X › A1` });
  assert.equal(t.ops[1].attendu.id, 'capacites/x-alpha');
  assert.match(traduire(insertion(C, 'Alpha', {}, { hors_table: 1 })).refus, /hors_table/);
  assert.match(traduire(insertion(C, 'Alpha', {}, { origine: 'autre' })).refus, /origine/);
  assert.match(traduire(insertion(C, 'Alpha', {}, { type_brut: null })).refus, /type_brut/);
  // une autre entité que le service crée lui-même reste refusée
  assert.match(traduire({ table: 'specialite', cle: { id: 's' }, operation: 'inserer', apres: { id: 's' } }).refus, /crée lui-même/);
});

test('creer_don_place : jamais par une route (opération inconnue), seulement par un lot', () => {
  assert.throws(() => ops([{ op: 'creer_don_place', valeurs: {}, place: {} }]), (e) => e instanceof ErreurEdition && /opération inconnue/.test(e.message));
  // et la création ordinaire ne prend pas de place donnée : le champ n'existe pas
  const C = nouvelleClasse('Place refusée');
  refus([{ op: 'creer', entite: 'capacite', valeurs: { classe_id: C.id, niveau: '10', ligne: 18, nom: 'X', type: 'Passif' } }], 400, /ne se donne pas à la création/);
});

test('R333 — un lot crée quatre rangées de choix à leur place exacte (ligne, rang, nature), avec la fiche et la page de la classe ; l’annulation les retire', async () => {
  const C = nouvelleClasse('Rangées');
  const rangees = [
    [['Corps', 'Distance', 'Esprit'], 10, 18], [['Perceuse', 'Localisation', 'Tempus'], 10, 25], [['Moissonneur', 'Rituel', 'Pacte'], 15, 33], [['Choix', 'Endurci', 'Repos'], 20, 41],
  ];
  const operations = [
    insertion(C, 'Tension', { niveau: 5, nature: 'classe', ligne: 11, rang: 1 }),
    ...rangees.flatMap(([noms, niveau, ligneDeLaRangee]) => noms.map((nom, i) => insertion(C, nom, { niveau, nature: 'choix', ligne: ligneDeLaRangee, rang: i + 1 }))),
  ];
  const avant = ligne('SELECT count(*) AS n FROM lot_de_changements').n;
  const r = await appliquer(operations);
  assert.equal(r.etat, 'applique', JSON.stringify(r).slice(0, 400));
  assert.equal(ligne('SELECT count(*) AS n FROM lot_de_changements').n, avant + 1);
  const dons = lignes('SELECT * FROM capacite WHERE classe_id = ? ORDER BY ligne, rang', C.id);
  assert.equal(dons.length, operations.length);
  for (const o of operations) {
    const don = dons.find((d) => d.id === o.cle.id);
    assert.ok(don, `${o.cle.id} créé sous l’identifiant du lot`);
    for (const c of ['classe_id', 'specialite_id', 'niveau', 'nature', 'ligne', 'rang', 'nom', 'nom_cle', 'type', 'type_brut', 'effet', 'source_ref', 'remarque']) assert.equal(don[c], o.apres[c], `${o.cle.id} ${c}`);
    assert.ok(ligne('SELECT 1 FROM page WHERE id = ?', don.id), 'sa fiche existe');
    assert.ok(ligne("SELECT 1 FROM page_entite WHERE entite_table = 'capacite' AND entite_id = ?", don.id), 'sa ligne page_entite');
  }
  // chaque rangée est un choix exclusif lu dans les données de la fiche (suivreDonneesDesDons)
  const donnees = (id) => JSON.parse(ligne('SELECT donnees FROM page WHERE id = ?', id).donnees);
  assert.equal(donnees(idDuDon(C, 'Corps')).choix_exclusif_avec.length, 2);
  assert.equal(donnees(idDuDon(C, 'Tension')).choix_exclusif_avec ?? null, null, 'le don reçu sans choix n’a pas d’alternative');
  assert.match(ligne('SELECT corps_md FROM page WHERE id = ?', C.id).corps_md, /Corps/, 'la page de la classe suit ses dons');
  assert.deepEqual(lignes('PRAGMA foreign_key_check'), []);
  // l'annulation du lot retire les dons créés par le service
  const a = annuler(db, r.id, {});
  assert.equal(a.etat, 'annule', JSON.stringify(a).slice(0, 400));
  assert.deepEqual(lignes('SELECT id FROM capacite WHERE classe_id = ?', C.id), []);
  assert.equal(ligne('SELECT 1 FROM page WHERE id = ?', idDuDon(C, 'Corps')), undefined);
});

test('R333 — un lot qui crée un don refuse un emplacement pris, un niveau ou une nature invalides, une ligne d’un autre niveau, un identifiant que le service tire autrement', async () => {
  const C = nouvelleClasse('Refus de place');
  const ok = await appliquer([insertion(C, 'Premier', { niveau: 10, nature: 'choix', ligne: 18, rang: 1 })]);
  assert.equal(ok.etat, 'applique');
  const refusDuLot = async (operations, motif) => {
    await assert.rejects(appliquer(operations), (e) => e instanceof ErreurEdition && e.statut === 409 && motif.test(e.message), String(motif));
    assert.equal(lignes('SELECT id FROM capacite WHERE classe_id = ?', C.id).length, 1, 'rien n’est écrit');
  };
  await refusDuLot([insertion(C, 'Second', { niveau: 10, nature: 'choix', ligne: 18, rang: 1 })], /déjà pris/);
  await refusDuLot([insertion(C, 'Second', { niveau: 15, nature: 'choix', ligne: 18, rang: 2 })], /autre niveau/);
  await refusDuLot([insertion(C, 'Second', { niveau: 7, nature: 'choix', ligne: 19, rang: 1 })], /niveau 7/);
  await refusDuLot([insertion(C, 'Second', { niveau: 10, nature: 'specialite', ligne: 19, rang: 1 })], /nature/);
  await refusDuLot([insertion(C, 'Second', { niveau: 10, nature: 'classe', ligne: 18, rang: 2 })], /sans choix|autre niveau|déjà pris|seul sur sa ligne/);
  await refusDuLot([insertion(C, 'Second', { niveau: 10, nature: 'choix', ligne: 0, rang: 1 })], /ligne/);
  // l'identifiant du lot n'est pas celui que le service tire du nom : refusé, avec les deux
  const autreId = insertion(C, 'Second', { niveau: 10, nature: 'choix', ligne: 19, rang: 1 }, { id: 'capacites/autre-id' });
  autreId.cle = { id: 'capacites/autre-id' };
  await refusDuLot([autreId], /n’a pas créé la ligne attendue/);
  // la classe inconnue
  await refusDuLot([insertion(C, 'Second', { niveau: 10, nature: 'choix', ligne: 19, rang: 1 }, { classe_id: 'classes/inconnue' })], /classe inconnue/);
});

test('R333 — l’essai à blanc d’un lot qui crée un don ne touche pas la base vivante (dépôt sans application)', async () => {
  const C = nouvelleClasse('Essai à blanc');
  const p = await deposer(() => db, lot([insertion(C, 'Seul', { niveau: 5, nature: 'classe', ligne: 11, rang: 1 })]), { dossier: dossierDesEssais, controle, enArrierePlan: false });
  assert.equal(p.etat, 'propose');
  assert.equal(p.essai.verdict, 'applicable', JSON.stringify(p.essai).slice(0, 300));
  assert.deepEqual(lignes('SELECT id FROM capacite WHERE classe_id = ?', C.id), []);
});
