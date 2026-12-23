// Un lot de changements qui crée une page du Codex, son mot-clé, des blocs de description de la chronologie et supprime un événement (R464, R465 ;
// serveur/edition-lots.mjs ; docs/serveur.md, « Lots de changements ») : créé par le service à la place que le lot donne, annulable, et strict sur les colonnes.
// Aucun texte du site n'est figé : les lignes se prennent par ordre d'id, les textes écrits sont ceux du test.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, appliquer, deposer, lire, traduire } from '../serveur/edition-lots.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-lots-codex');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'b') }).chemin);
const un = (sql, ...p) => { const l = db.prepare(sql).get(...p); return l ? { ...l } : undefined; };
const toutes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
const etat = () => ['evenement', 'evenement_extrait', 'evenement_categorie', 'page', 'page_tag', 'page_source', 'source', 'mot_cle', 'alias']
  .map((t) => toutes(`SELECT * FROM ${t} ORDER BY 1, 2`));

const [garde, parti] = toutes('SELECT e.id FROM evenement e JOIN evenement_extrait x ON x.evenement_id = e.id GROUP BY e.id HAVING count(*) = 1 ORDER BY e.id LIMIT 2').map((e) => e.id);
const type = un("SELECT m.categorie_id AS id FROM page p JOIN mot_cle m ON m.id = p.mot_cle_id WHERE p.type = 'lore' AND m.categorie_id IS NOT NULL ORDER BY p.id LIMIT 1").id;
const page = {
  id: 'lore/essai-du-codex', type: 'lore', slug: 'essai-du-codex', titre: 'Essai du Codex', titre_cle: 'essai-du-codex', resume: 'Résumé d’essai.',
  corps_md: 'Texte d’essai.', statut: 'draft', origine: 'docs', source_ref: 'Essai', mot_cle_id: null, slug_adresse: null, definition: null, couleur: null, icone: null,
};
const bloc = { evenement_id: garde, rang: 7, page_id: page.id, section: null, texte: 'Bloc d’essai.', date_brut: null, origine: 'chronologie', source_ref: 'Essai' };
const lot = () => ({
  format: 'maverick-lot/1', titre: 'Essai du Codex', nature: 'code',
  operations: [
    { table: 'page', cle: { id: page.id }, operation: 'inserer', apres: page },
    { table: 'mot_cle', cle: { id: { $numero: 'm' } }, operation: 'inserer', apres: { id: { $numero: 'm' }, libelle: page.titre, url: '/lore/essai-du-codex/' }, ancrage: { table: 'page', id: page.id, type } },
    { table: 'evenement_extrait', cle: { evenement_id: garde, rang: 7 }, operation: 'inserer', apres: bloc },
    { table: 'evenement', cle: { id: parti }, operation: 'supprimer', avant: un('SELECT * FROM evenement WHERE id = ?', parti) },
  ],
});

test('page du Codex, mot-clé ancré, bloc de description à sa place et événement supprimé : appliqués, puis annulés à l’identique', async () => {
  const avant = etat();
  const depose = await deposer(() => db, lot(), { enArrierePlan: false, dossier: join(racine, 'essais'), controle: { ouvertHorsEdition: true } });
  assert.equal(lire(db, depose.id).essai.verdict, 'applicable', JSON.stringify(lire(db, depose.id).essai.operations));
  assert.equal((await appliquer(db, depose.id, {})).etat, 'applique');
  const creee = un('SELECT * FROM page WHERE id = ?', page.id);
  assert.deepEqual([creee.titre, creee.corps_md, creee.source_ref, creee.resume], [page.titre, page.corps_md, page.source_ref, page.resume]);
  assert.ok(creee.mot_cle_id, 'son mot-clé est ancré');
  const x = un('SELECT * FROM evenement_extrait WHERE evenement_id = ? AND rang = 7', garde);
  assert.deepEqual([x.page_id, x.texte, x.source_ref], [page.id, bloc.texte, bloc.source_ref]);
  assert.equal(un('SELECT count(*) AS n FROM evenement_extrait WHERE evenement_id = ?', parti).n, 0, 'la suppression de l’événement emporte ses blocs');
  assert.equal((await annuler(db, depose.id, {})).etat, 'annule');
  assert.deepEqual(etat(), avant);
});

test('annulation : une page retouchée sur le site reste, avec son mot-clé (le site prime, R291)', async () => {
  const depose = await deposer(() => db, lot(), { enArrierePlan: false, dossier: join(racine, 'essais'), controle: { ouvertHorsEdition: true } });
  assert.equal((await appliquer(db, depose.id, {})).etat, 'applique');
  db.prepare("UPDATE page SET corps_md = 'Texte réécrit sur le site.' WHERE id = ?").run(page.id);
  await annuler(db, depose.id, {});
  const restee = un('SELECT corps_md, mot_cle_id FROM page WHERE id = ?', page.id);
  assert.equal(restee?.corps_md, 'Texte réécrit sur le site.');
  assert.ok(un('SELECT 1 AS x FROM mot_cle WHERE id = ?', restee.mot_cle_id), 'son mot-clé reste');
  assert.ok(un('SELECT 1 AS x FROM evenement WHERE id = ?', parti), 'le reste du lot est annulé');
});

test('strict : une autre colonne, ou une autre origine, est refusée ; les autres tables créées par le service restent refusées', () => {
  const inserer = (table, apres) => traduire({ table, cle: {}, operation: 'inserer', apres });
  assert.match(inserer('page', { ...page, definition: 'x' }).refus, /« definition »/);
  assert.match(inserer('page', { ...page, origine: 'site' }).refus, /origine/);
  assert.match(inserer('evenement_extrait', { ...bloc, autre: 1 }).refus, /« autre »/);
  assert.match(inserer('page', { ...page, type: 'guide' }).refus, /se crée par le service/);
});
