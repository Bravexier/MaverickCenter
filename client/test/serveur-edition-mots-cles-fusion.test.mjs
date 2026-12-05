// Les lignes filles d'un mot-clé (mot_cle_categorie, mot_cle_synonyme, mot_cle_ancienne_cle, repere : migrations 0113, 0115, 0135) quand il est supprimé ou
// fusionné sur le site de dev (serveur/edition-mots-cles.mjs#retirerLesFillesDuMotCle, #recevoirLaFusion) :
//   - notées au journal avant la ligne de mot_cle (la cascade du schéma n'en retire alors rien hors du journal) ;
//   - la fusion transmet tout (décision R233 (11) : « Oui, tout transmettre ») : les synonymes de l'absorbé passent au conservé, à la suite des siens,
//     sa clé et ses clés quittées deviennent des clés quittées du conservé ; un mot-clé créé ensuite sous l'une d'elles la reprend (R233 (11),
//     « Le nouveau la prend ») ; un conservé verrouillé ne prend pas les synonymes (R233 (6), comme son lien et sa couleur, R219 (4)).
// Mots-clés d'essai (test/aide-mots-cles.mjs) ajoutés à une copie du contenu fourni ; synonymes et libellés d'essai inventés par le test, absents de la base.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { TABLES_DES_FILLES_DU_MOT_CLE } from '../serveur/edition-mots-cles.mjs';
import { motCleDeLaRef } from '../src/lib/mots-cles-balises.mjs';
import { categoriesDesMotsCles, motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { lotHorsRoute } from './aide-mot-cle-nu.mjs';
import { MOTS_CLES_D_ESSAI, reglesAvecDesMotsClesDEssai } from './aide-mots-cles.mjs';

const racine = dossierTemporaire('mots-cles-fusion');
const A = MOTS_CLES_D_ESSAI['essai-glossaire-a'];
const C = MOTS_CLES_D_ESSAI['essai-glossaire-c'];
const D = MOTS_CLES_D_ESSAI['essai-glossaire-d'];

// le contenu fourni avec les mots-clés d'essai, et ses règles
const REGLES = reglesAvecDesMotsClesDEssai(join(racine, 'regles')).base;

let compteur = 0;
/** Une base vivante neuve tirée de REGLES, et ses outils. */
function base() {
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles: REGLES, dossier: join(racine, `b${(compteur += 1)}`) }).chemin);
  const service = { base: () => db, etat: () => ({}), edition: true };
  const brut = (operations) => traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'regles/glossaire/', operations }) }, service);
  const lot = (operations) => {
    const r = brut(operations);
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    return r.corps;
  };
  // depuis la migration 0137, les synonymes se tiennent sur l'élément du mot-clé : la vue v_mot_cle_synonyme les lui rend
  const synonymes = (id) => db.prepare('SELECT libelle FROM v_mot_cle_synonyme WHERE mot_cle_id = ? ORDER BY ordre, id').all(id).map((s) => s.libelle);
  const anciennes = (id) => db.prepare('SELECT cle FROM mot_cle_ancienne_cle WHERE mot_cle_id = ? ORDER BY cle').all(id).map((a) => a.cle);
  const filles = (id) => TABLES_DES_FILLES_DU_MOT_CLE.filter((t) => db.prepare(t === 'synonyme' ? 'SELECT 1 FROM v_mot_cle_synonyme WHERE mot_cle_id = ?' : `SELECT 1 FROM "${t}" WHERE mot_cle_id = ?`).get(id));
  return { db, brut, lot, synonymes, anciennes, filles };
}
/** Les modifications notées au journal du service, par table et opération (« table:operation »). */
const notees = (db) => new Set(db.prepare('SELECT table_nom, operation FROM modification').all().map((m) => `${m.table_nom}:${m.operation}`));

test('B1 : un mot-clé catégorisé, avec synonyme, clé quittée et repère, supprimé en forçant puis un autre fusionné : tout est noté au journal, la cascade ne retire rien hors de lui', () => {
  const { db, lot, filles } = base();
  const [c1] = categoriesDesMotsCles(db).map((c) => c.id);
  // A : une catégorie, un synonyme, un renommage (sa clé quittée) ; puis supprimé en forçant (il est sur des pages)
  lot([{ op: 'categories_mot_cle', mot_cle: A.id, categories: [c1] }, { op: 'synonymes_mot_cle', mot_cle: A.id, synonymes: ['Zq essai alpha'] }]);
  lot([{ op: 'modifier', table: 'mot_cle', cle: { id: A.id }, valeurs: { libelle: `${A.libelle} zq` } }]);
  // son repère (migrations 0135 et 0136) : un mot-clé sans page ni sort a le sien (data/rows, aide-mots-cles.mjs), rien à poser ; il porte son nom renommé
  assert.equal(db.prepare('SELECT nom FROM repere WHERE mot_cle_id = ?').get(A.id)?.nom, `${A.libelle} zq`);
  assert.deepEqual(filles(A.id), TABLES_DES_FILLES_DU_MOT_CLE, 'A a des lignes dans chaque table fille');
  // D : un synonyme
  lot([{ op: 'synonymes_mot_cle', mot_cle: D.id, synonymes: ['Zq essai delta'] }]);
  lot([{ op: 'supprimer', entite: 'mot_cle', cle: { id: A.id }, forcer: true }]);
  lot([{ op: 'fusionner_mots_cles', mot_cle: D.id, dans: C.id }]);
  // les retraits de chaque table fille, notés au journal (la cascade ne retire rien hors du journal)
  for (const t of TABLES_DES_FILLES_DU_MOT_CLE) assert.ok(notees(db).has(`${t}:supprimer`), `${t} : retrait noté`);
  // plus rien de A ni de D ; C a le synonyme et la clé de D
  for (const id of [A.id, D.id]) {
    assert.equal(db.prepare('SELECT 1 FROM mot_cle WHERE id = ?').get(id), undefined);
    assert.deepEqual(filles(id), [], `plus de ligne fille pour ${id}`);
  }
  assert.ok(db.prepare('SELECT 1 FROM v_mot_cle_synonyme WHERE mot_cle_id = ? AND libelle = ?').get(C.id, 'Zq essai delta'));
  assert.equal(db.prepare('SELECT mot_cle_id FROM mot_cle_ancienne_cle WHERE cle = ?').get(D.cle)?.mot_cle_id, C.id);
  db.close();
});

test('R233 (11) : la fusion transmet les synonymes, la clé et les clés quittées de l’absorbé ; un mot-clé créé ensuite sous une de ces clés la reprend', () => {
  const { db, lot, synonymes, anciennes, filles } = base();
  lot([{ op: 'synonymes_mot_cle', mot_cle: A.id, synonymes: ['Zq essai alpha', 'Zq essai beta'] }, { op: 'synonymes_mot_cle', mot_cle: C.id, synonymes: ['Zq essai gamma'] }]);
  const renomme = `${A.libelle} zq`;
  lot([{ op: 'modifier', table: 'mot_cle', cle: { id: A.id }, valeurs: { libelle: renomme } }]);
  const cleRenommee = db.prepare('SELECT cle FROM mot_cle WHERE id = ?').get(A.id).cle;
  assert.notEqual(cleRenommee, A.cle);
  lot([{ op: 'fusionner_mots_cles', mot_cle: A.id, dans: C.id }]);
  // les synonymes de A, à la suite de ceux de C, dans leur ordre ; ses deux clés mènent à C ; plus rien de A
  assert.deepEqual(synonymes(C.id), ['Zq essai gamma', 'Zq essai alpha', 'Zq essai beta']);
  assert.deepEqual(anciennes(C.id), [A.cle, cleRenommee].sort());
  assert.deepEqual(filles(A.id), []);
  const vocabulaire = motsClesDeLaBase(db);
  for (const ref of [A.cle, cleRenommee, 'zq essai ALPHA']) assert.equal(motCleDeLaRef(vocabulaire, ref)?.id, C.id, ref);
  // R233 (11), « Le nouveau la prend » : un mot-clé créé sous le libellé renommé de A prend sa clé ; la redirection vers C disparaît, l'autre reste
  // nu, hors route (par une route, il naîtrait avec sa page de notion : aide-mot-cle-nu.mjs)
  const neuf = lotHorsRoute(db, [{ op: 'creer', entite: 'mot_cle', valeurs: { libelle: renomme } }], 'regles/glossaire/').corps.crees[0].id;
  assert.equal(db.prepare('SELECT cle FROM mot_cle WHERE id = ?').get(neuf).cle, cleRenommee);
  assert.deepEqual(anciennes(C.id), [A.cle]);
  assert.equal(motCleDeLaRef(motsClesDeLaBase(db), cleRenommee)?.id, neuf);
  db.close();
});

test('R233 (11), (6) : la fusion d’un mot-clé qui a des synonymes dans un verrouillé est refusée (« Refuser la fusion ») ; sans synonyme, elle lui transmet ses clés', () => {
  const { db, brut, lot, synonymes, anciennes, filles } = base();
  // un mot-clé verrouillé qui n'étiquette aucun sort (verifierSansSort) et dont aucune définition verrouillée ne cite D
  const cible = db.prepare('SELECT id FROM mot_cle m WHERE verrou = 1 AND NOT EXISTS (SELECT 1 FROM sort_mot_cle s WHERE s.mot_cle_id = m.id) ORDER BY id').get().id;
  const avant = synonymes(cible);
  const anciennesAvant = anciennes(cible);
  // D a un synonyme : 409, champ synonymes, rien d'écrit
  lot([{ op: 'synonymes_mot_cle', mot_cle: D.id, synonymes: ['Zq essai delta'] }]);
  const refus = brut([{ op: 'fusionner_mots_cles', mot_cle: D.id, dans: cible }]);
  assert.equal(refus.statut, 409, JSON.stringify(refus.corps));
  assert.equal(refus.corps.champ, 'synonymes');
  assert.ok(db.prepare('SELECT 1 FROM mot_cle WHERE id = ?').get(D.id), 'D est toujours là');
  assert.deepEqual(synonymes(D.id), ['Zq essai delta']);
  assert.deepEqual([synonymes(cible), anciennes(cible)], [avant, anciennesAvant]);
  // D sans synonyme (R219 (4) : un verrouillé reçoit la fusion) : la fusion passe, la cible reçoit sa clé, et rien d'autre
  lot([{ op: 'synonymes_mot_cle', mot_cle: D.id, synonymes: [] }]);
  lot([{ op: 'fusionner_mots_cles', mot_cle: D.id, dans: cible }]);
  assert.equal(db.prepare('SELECT 1 FROM mot_cle WHERE id = ?').get(D.id), undefined);
  assert.deepEqual(filles(D.id), []);
  assert.deepEqual(synonymes(cible), avant);
  assert.deepEqual(anciennes(cible), [...anciennesAvant, D.cle].sort());
  db.close();
});
