// Les six déclencheurs de la migration 0151 (« un ingrédient majeur est un amplificateur », « le type d'un matériau d'armure est Léger, Intermédiaire ou Lourd ») ne
// bloquent aucun flux légitime : l'ordre d'écriture compte (la ressource, puis son matériau, puis sa fiche d'armure ; pour un ingrédient majeur, la ressource en
// section « Amplificateur » AVANT majeur = 1) et chaque flux le respecte. Le test passe par le service comme le site :
//   - les six déclencheurs refusent, avec leur message (edition.mjs#GARDES_DE_LA_BASE le dit en français) et l'ordre d'écriture légitime passe ;
//   - l'édition crée, modifie et supprime un ingrédient majeur et un matériau ; le journal est rejoué sur des règles neuves (livraison) ;
//   - un lot déposé (R291) qui change le type d'un matériau d'armure ou le type d'un ingrédient (donc son majeur) s'applique, puis s'annule : le lot entier, et la ligne seule.
// Un lot ne crée pas ces lignes (le service les crée : `refuserLeDepot`), un seul flux d'écriture existe donc pour chacune.
//   node --test test/db-0151-gardes-flux.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, annulerUneLigne, deposerEtAppliquer } from '../serveur/edition-lots.mjs';
import { GARDES_DE_LA_BASE, messageSqlite, rejouerLeJournal } from '../serveur/edition.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { chargerJournal, journalExporte } from './aide-journal.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('db-0151-gardes-flux');
let n = 0;
/** Une base vivante neuve (copie de la base d'import) et le dossier de travail du service. */
function monde() {
  n += 1;
  const dossier = join(racine, `essais${n}`);
  mkdirSync(dossier, { recursive: true });
  const db = ouvrirBaseVivante(copieDeLaBaseLegere(racine, `b${n}`));
  const service = { base: () => db, etat: () => ({}), edition: true, connexion: { session: () => ({ u: 'u-createur', n: 'createur' }) } };
  const appel = (operations) => traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' },
    corps: JSON.stringify({ page: 'ressources/composants/', operations }) }, service);
  return { db, dossier, appel };
}
const lot = (operations) => ({ format: FORMAT_DU_LOT, titre: `Gardes d’essai ${(n += 1)}`, nature: 'decision', decision: 'R309', operations });
const deposer = (m, operations) => deposerEtAppliquer(() => m.db, lot(operations), { par: 'cle_de_depot', enArrierePlan: false, dossier: m.dossier, controle: { ouvertHorsEdition: true } });
const ligne = (m, sql, ...p) => ({ ...m.db.prepare(sql).get(...p) });
const modifier = (table, cle, avant, apres) => ({ table, cle, operation: 'modifier', avant, apres });
const existe = (m, table, colonne, valeur) => Boolean(m.db.prepare(`SELECT 1 FROM "${table}" WHERE "${colonne}" = ?`).get(valeur));
const nomLibre = (base) => `${base} ${process.pid} ${(n += 1)}`;
const ok = (r) => assert.equal(r.statut, 200, JSON.stringify(r.corps));
/** L'erreur d'une écriture SQL, ou null. */
const essayer = (m, sql, ...p) => {
  try {
    m.db.prepare(sql).run(...p);
    return null;
  } catch (e) {
    return e;
  }
};
const COLONNES_DE_RESSOURCE = ['id', 'genre', 'section', 'nom', 'nom_cle', 'description', 'prix_brut', 'prix_rf', 'page_id', 'ordre', 'origine', 'source_ref', 'remarque'];
/** Une ressource d'essai : copie d'une ressource du genre, sous un identifiant neuf et la rubrique `section`. */
function poserUneRessource(m, genre, section) {
  const modele = ligne(m, 'SELECT * FROM ressource WHERE genre = ? ORDER BY id LIMIT 1', genre);
  const r = { ...modele, id: `${modele.id}-essai-${(n += 1)}`, section, nom: `Essai ${n}`, nom_cle: `essai-${n}`, ordre: 9000 + n };
  m.db.prepare(`INSERT INTO ressource (${COLONNES_DE_RESSOURCE.join(', ')}) VALUES (${COLONNES_DE_RESSOURCE.map(() => '?').join(', ')})`).run(...COLONNES_DE_RESSOURCE.map((c) => r[c]));
  return r;
}
const poserUnIngredient = (m, id, majeur) => essayer(m,
  "INSERT INTO ingredient_alchimie (ressource_id, type, majeur, affinite_id, origine, source_ref) VALUES (?, 'Fruit', ?, 'sante', 'docs_typees', 'essai')", id, majeur);
const poserUnMateriau = (m, id, type) => essayer(m, "INSERT INTO materiau (ressource_id, type, origine, source_ref) VALUES (?, ?, 'equipement', 'essai')", id, type);
const poserUneFiche = (m, id) => essayer(m, "INSERT INTO materiau_armure (ressource_id, stats_brut, solidite, origine, source_ref) VALUES (?, '+1AP', 1, 'equipement', 'essai')", id);
const MESSAGE_MAJEUR = 'ingredient_alchimie_majeur_amplificateur';
const MESSAGE_TYPE = 'materiau_armure_type_leger_intermediaire_lourd';

test('les six déclencheurs : chacun refuse avec son message, et l’ordre d’écriture légitime (ressource, matériau, fiche ; section avant majeur) passe', () => {
  const m = monde();
  // ingrédient majeur : insertion, mise à jour de majeur ou de la ressource, section de la ressource
  const solvant = poserUneRessource(m, 'ingredient_alchimie', 'Solvant');
  assert.equal(String(poserUnIngredient(m, solvant.id, 1).message), MESSAGE_MAJEUR, 'ingredient_alchimie_majeur_ajout');
  assert.equal(poserUnIngredient(m, solvant.id, 0), null, 'un ingrédient non majeur passe');
  assert.equal(String(essayer(m, 'UPDATE ingredient_alchimie SET majeur = 1 WHERE ressource_id = ?', solvant.id).message), MESSAGE_MAJEUR, 'ingredient_alchimie_majeur_maj');
  const ampli = poserUneRessource(m, 'ingredient_alchimie', 'Amplificateur');
  assert.equal(poserUnIngredient(m, ampli.id, 1), null, 'la ressource « Amplificateur » écrite avant : l’ingrédient majeur passe');
  assert.equal(String(essayer(m, 'UPDATE ingredient_alchimie SET ressource_id = ? WHERE ressource_id = ?', solvant.id, ampli.id).message), MESSAGE_MAJEUR, 'majeur déplacé hors amplificateur');
  assert.equal(String(essayer(m, "UPDATE ressource SET section = 'Solvant' WHERE id = ?", ampli.id).message), MESSAGE_MAJEUR, 'ressource_section_majeur');
  assert.equal(essayer(m, 'UPDATE ingredient_alchimie SET majeur = 0 WHERE ressource_id = ?', ampli.id), null, 'majeur retiré d’abord');
  assert.equal(essayer(m, "UPDATE ressource SET section = 'Solvant' WHERE id = ?", ampli.id), null, 'puis la section change');
  // matériau d'armure : insertion, mise à jour de sa ressource, type du matériau
  const brut = poserUneRessource(m, 'materiau', null);
  assert.equal(String(poserUneFiche(m, brut.id).message), MESSAGE_TYPE, 'la fiche avant son matériau : materiau_armure_type_ajout');
  assert.equal(poserUnMateriau(m, brut.id, 'Autres'), null);
  assert.equal(String(poserUneFiche(m, brut.id).message), MESSAGE_TYPE, 'un matériau « Autres » n’a pas de fiche d’armure');
  assert.equal(essayer(m, "UPDATE materiau SET type = 'Léger' WHERE ressource_id = ?", brut.id), null);
  assert.equal(poserUneFiche(m, brut.id), null, 'ressource, puis matériau, puis fiche : passe');
  assert.equal(String(essayer(m, "UPDATE materiau SET type = 'Autres' WHERE ressource_id = ?", brut.id).message), MESSAGE_TYPE, 'materiau_type_armure');
  const autre = poserUneRessource(m, 'materiau', null);
  assert.equal(poserUnMateriau(m, autre.id, 'Autres'), null);
  assert.equal(String(essayer(m, 'UPDATE materiau_armure SET ressource_id = ? WHERE ressource_id = ?', autre.id, brut.id).message), MESSAGE_TYPE, 'materiau_armure_type_maj');
  assert.equal(essayer(m, 'DELETE FROM materiau_armure WHERE ressource_id = ?', brut.id), null, 'la fiche part d’abord');
  assert.equal(essayer(m, "UPDATE materiau SET type = 'Autres' WHERE ressource_id = ?", brut.id), null, 'puis le type devient « Autres »');
  // chaque garde est dite en français par le service
  for (const message of [MESSAGE_MAJEUR, MESSAGE_TYPE]) {
    assert.equal(messageSqlite(new Error(message)), GARDES_DE_LA_BASE[message]);
    assert.match(GARDES_DE_LA_BASE[message], /[a-zé]+ [a-zé]+ [a-zé]+/, 'une phrase, pas un identifiant');
  }
  m.db.close();
});

test('l’édition crée, modifie et supprime un ingrédient majeur et un matériau ; le journal rejoué sur des règles neuves les refait', () => {
  const m = monde();
  // un ingrédient amplificateur majeur : la ressource en « Amplificateur », puis l'ingrédient (majeur = 1)
  const ampli = m.appel([{ op: 'creer', entite: 'ingredient', valeurs: { categorie: 'amplificateur', nom: nomLibre('Baie'), type_brut: 'Fruit (majeur)', affinite_brut: 'Santé' } }]);
  ok(ampli);
  const idAmpli = ampli.corps.crees[0].id;
  assert.equal(ligne(m, 'SELECT majeur FROM ingredient_alchimie WHERE ressource_id = ?', idAmpli).majeur, 1);
  // il perd puis retrouve sa marque majeur (type_brut) : sa section ne bouge pas
  ok(m.appel([{ op: 'modifier', table: 'ingredient_alchimie', cle: { ressource_id: idAmpli }, valeurs: { type_brut: 'Baie' } }]));
  assert.equal(ligne(m, 'SELECT majeur FROM ingredient_alchimie WHERE ressource_id = ?', idAmpli).majeur, 0);
  ok(m.appel([{ op: 'modifier', table: 'ingredient_alchimie', cle: { ressource_id: idAmpli }, valeurs: { type_brut: 'Baie (majeur)' } }]));
  assert.equal(ligne(m, 'SELECT majeur FROM ingredient_alchimie WHERE ressource_id = ?', idAmpli).majeur, 1);
  // un majeur hors amplificateur est refusé par le service, en clair, avant la base
  const hors = m.appel([{ op: 'creer', entite: 'ingredient', valeurs: { categorie: 'catalyseur', nom: nomLibre('Mûre'), type_brut: 'Fruit (majeur)', affinite_brut: 'Santé' } }]);
  assert.equal(hors.statut, 400, JSON.stringify(hors.corps));
  assert.match(hors.corps.erreur, /seul un amplificateur est majeur/);
  const catalyseur = m.appel([{ op: 'creer', entite: 'ingredient', valeurs: { categorie: 'catalyseur', nom: nomLibre('Écorce'), type_brut: 'Écorce', affinite_brut: 'Santé' } }]);
  ok(catalyseur);
  const idCatalyseur = catalyseur.corps.crees[0].id;
  assert.equal(m.appel([{ op: 'modifier', table: 'ingredient_alchimie', cle: { ressource_id: idCatalyseur }, valeurs: { type_brut: 'Écorce (majeur)' } }]).statut, 400);
  // un matériau (« Autres », puis un type d'armure : sa fiche d'armure n'est jamais créée par le site)
  const materiau = m.appel([{ op: 'creer', entite: 'materiau', valeurs: { nom: nomLibre('Matière'), type: 'Autres', prix_brut: '5 RO', description: 'Essai.' } }]);
  ok(materiau);
  const idMateriau = materiau.corps.crees[0].id;
  ok(m.appel([{ op: 'modifier', table: 'materiau', cle: { ressource_id: idMateriau }, valeurs: { type: 'Léger' } }]));
  // un matériau qui a une fiche d'armure change de type d'armure, jamais en « Autres » (400 du service, avant le déclencheur)
  const aFiche = ligne(m, "SELECT t.ressource_id, t.type FROM materiau t JOIN materiau_armure a ON a.ressource_id = t.ressource_id WHERE t.type = 'Lourd' ORDER BY t.ressource_id LIMIT 1");
  ok(m.appel([{ op: 'modifier', table: 'materiau', cle: { ressource_id: aFiche.ressource_id }, valeurs: { type: 'Léger' } }]));
  assert.equal(m.appel([{ op: 'modifier', table: 'materiau', cle: { ressource_id: aFiche.ressource_id }, valeurs: { type: 'Autres' } }]).statut, 400);
  ok(m.appel([{ op: 'modifier', table: 'materiau', cle: { ressource_id: aFiche.ressource_id }, valeurs: { type: aFiche.type } }]));
  // suppressions
  ok(m.appel([{ op: 'supprimer', entite: 'materiau', cle: { ressource_id: idMateriau } }]));
  ok(m.appel([{ op: 'supprimer', entite: 'ingredient', cle: { ressource_id: idAmpli } }]));
  assert.equal(existe(m, 'ingredient_alchimie', 'ressource_id', idAmpli), false);
  assert.equal(existe(m, 'materiau', 'ressource_id', idMateriau), false);
  // le journal rejoué sur des règles neuves (livraison) : mêmes lignes, aucun lot illisible
  const neuve = monde();
  neuve.db.exec('PRAGMA foreign_keys = OFF');
  neuve.db.exec('BEGIN');
  chargerJournal(neuve.db, journalExporte(m.db));
  const sortie = {};
  rejouerLeJournal(neuve.db, sortie);
  neuve.db.exec('COMMIT');
  assert.deepEqual(sortie.illisibles, []);
  for (const t of ['ingredient_alchimie', 'materiau', 'materiau_armure']) {
    assert.deepEqual(neuve.db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all(), m.db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all(), t);
  }
  m.db.close();
  neuve.db.close();
});

test('un lot déposé qui change le type d’un matériau d’armure ou d’un ingrédient s’applique et s’annule (le lot entier, puis la ligne seule), sans bloquer', async () => {
  const m = monde();
  const fiche = ligne(m, "SELECT ressource_id, type FROM materiau WHERE type IN ('Léger', 'Intermédiaire', 'Lourd') AND ressource_id IN (SELECT ressource_id FROM materiau_armure) ORDER BY ressource_id LIMIT 1");
  const autreType = fiche.type === 'Lourd' ? 'Léger' : 'Lourd';
  const lotType = await deposer(m, [modifier('materiau', { ressource_id: fiche.ressource_id }, { type: fiche.type }, { type: autreType })]);
  assert.equal(ligne(m, 'SELECT type FROM materiau WHERE ressource_id = ?', fiche.ressource_id).type, autreType);
  annuler(m.db, lotType.id);
  assert.equal(ligne(m, 'SELECT type FROM materiau WHERE ressource_id = ?', fiche.ressource_id).type, fiche.type);
  // « Autres » avec une fiche d'armure : refusé, rien n'est écrit
  await assert.rejects(deposer(m, [modifier('materiau', { ressource_id: fiche.ressource_id }, { type: fiche.type }, { type: 'Autres' })]));
  assert.equal(ligne(m, 'SELECT type FROM materiau WHERE ressource_id = ?', fiche.ressource_id).type, fiche.type);
  // un ingrédient amplificateur majeur perd sa marque (son type_brut), puis la retrouve à l'annulation : la ligne seule
  const ampli = ligne(m, "SELECT i.ressource_id, v.type_brut FROM ingredient_alchimie i JOIN ressource r ON r.id = i.ressource_id JOIN v_ingredient_alchimie v ON v.ressource_id = i.ressource_id WHERE i.majeur = 1 AND lower(r.section) = 'amplificateur' ORDER BY i.ressource_id LIMIT 1");
  const sansMajeur = ampli.type_brut.replace(/\s*\(majeur\)\s*/i, '').trim();
  const lotIngredient = await deposer(m, [modifier('ingredient_alchimie', { ressource_id: ampli.ressource_id }, { type_brut: ampli.type_brut }, { type_brut: sansMajeur })]);
  assert.equal(ligne(m, 'SELECT majeur FROM ingredient_alchimie WHERE ressource_id = ?', ampli.ressource_id).majeur, 0);
  annulerUneLigne(m.db, lotIngredient.id, 1);
  assert.deepEqual(ligne(m, 'SELECT v.type_brut, i.majeur FROM ingredient_alchimie i JOIN v_ingredient_alchimie v ON v.ressource_id = i.ressource_id WHERE i.ressource_id = ?', ampli.ressource_id), { type_brut: ampli.type_brut, majeur: 1 });
  m.db.close();
});
