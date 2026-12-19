// Édition de la page « Armes » depuis le site de dev (serveur/edition-armes.mjs ; demande du propriétaire : « tout peut être éditable à l'instar des autres
// pages ») : une cellule modifiée refait ce que la base en tire (colonnes typées, types de dégâts, minimums de caractéristique, bonus d'un matériau, coût et
// effet d'une amélioration, ligne TOTAL) et la ligne du corps Markdown de la page ; le rejeu du journal (livraison) refait le même corps. Les tests lisent
// l'état avant d'écrire : les essais du site de dev peuvent avoir modifié ces lignes.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { rejouerLeJournal } from '../serveur/edition.mjs';
import { chargerJournal, journalExporte } from './aide-journal.mjs';
import { analyserEffetDArme, prixEnRf as prixEnRfDArme, totalDesAmeliorations } from '../src/lib/arme-champs.mjs';
import { ligneDAmelioration, ligneDArme, ligneDeMateriau, ligneDeRemarque, ligneDuTotal, PAGE_DES_ARMES, PAGES_DES_MATERIAUX } from '../src/lib/corps-armes.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { attributEd, CATEGORIES_DE_FAMILLE, COUTS_DE_FAMILLE, ENTITES, lireAttributEd, TABLES } from '../src/lib/edition-modele.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { desSelonLaForce, famillesAuChoix, famillesDuNom, lireLigneDeClasse } from '../src/lib/maitrise-arme.mjs';
import { titreDeSectionDeFamille } from '../src/lib/corps-armes.mjs';
import { famillesDuLecteur } from '../serveur/edition-maitrises.mjs';
import { chargerArmes } from '../src/lib/armes-db.mjs';
import { sourcesJustes } from './aide-maitrise-arme.mjs';
import { poserUneArmeElementaire } from './aide-armes-elementaires.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-armes');
let compteur = 0;
const vivante = () => ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, `b${(compteur += 1)}`) }).chemin);
const db = vivante();
const service = { base: () => db, etat: () => ({}), edition: true, connexion: { session: () => ({ u: 'u-createur', n: 'createur' }) } };
const enregistrer = (operations) =>
  traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: `${PAGE_DES_ARMES}/`, operations }) }, service);
const ligne = (sql, ...p) => db.prepare(sql).get(...p);
const lignes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
const corps = (base = db, id = PAGE_DES_ARMES) => base.prepare('SELECT corps_md FROM page WHERE id = ?').get(id).corps_md;
const appel = (methode, chemin, corps_) => traiter({ methode, chemin, entetes: { 'content-type': 'application/json' }, corps: corps_ && JSON.stringify(corps_) }, service);
/** Un nom qu'aucune arme de la famille ne porte encore (les essais du site peuvent en avoir créé). */
const nomLibre = (famille, nom) => {
  let n = nom;
  for (let i = 2; ligne('SELECT 1 FROM arme WHERE famille_id = ? AND nom = ?', famille, n); i += 1) n = `${nom} ${i}`;
  return n;
};
/** Une arme de la page (pas une arme de monstre), choisie par son identifiant (jamais modifié) : son nom a pu l'être sur le site de dev. */
const armeDeLaPage = () => ligne("SELECT a.* FROM arme a JOIN arme_famille f ON f.id = a.famille_id WHERE f.maitrisable = 1 AND a.effet IS NOT NULL ORDER BY a.id LIMIT 1");

test('le modèle : arme, matériau et amélioration d’arme se modifient ; les attributs data-ed des cellules se relisent', () => {
  for (const t of ['arme', 'materiau_arme', 'amelioration_equipement']) assert.ok(TABLES[t], t);
  assert.deepEqual(lireAttributEd(attributEd('arme', { id: 'x' }, 'effet'))?.table, 'arme');
  assert.equal(lireAttributEd(attributEd('arme', { id: 'x' }, 'bonus_degats')), null, 'une colonne tirée ne se saisit pas');
});

test('arme : l’effet modifié refait les colonnes typées, les types de dégâts, les minimums et sa ligne du corps', () => {
  const avant = armeDeLaPage();
  assert.ok(avant, 'une arme de la page');
  const effet = 'Dégâts taille/estoc, 3 de Force minimum, portée 1-2, +4 dégâts, -1 cran de solidité, Facture Majin, tranche le vent';
  const r = enregistrer([{ op: 'modifier', table: 'arme', cle: { id: avant.id }, valeurs: { effet }, avant: { effet: avant.effet } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const apres = ligne('SELECT * FROM arme WHERE id = ?', avant.id);
  assert.deepEqual([apres.bonus_degats, apres.portee_min, apres.portee_max, apres.solidite_fixee, apres.solidite_delta, apres.provenance_mot, apres.provenance],
    [4, 1, 2, null, -1, 'Facture', 'Majin']);
  assert.deepEqual(lignes('SELECT type_degats FROM arme_degats WHERE arme_id = ? ORDER BY type_degats', avant.id).map((l) => l.type_degats), ['estoc', 'taille']);
  assert.deepEqual(lignes('SELECT caracteristique_id, minimum FROM arme_prerequis WHERE arme_id = ?', avant.id), [{ caracteristique_id: 'force', minimum: 3 }]);
  assert.equal(analyserEffetDArme(effet).autres, '3 de Force minimum, tranche le vent');
  assert.ok(corps().split('\n').includes(ligneDArme(apres)), 'la ligne du corps suit');
  assert.ok(!corps().split('\n').includes(ligneDArme(avant)));
});

test('arme : nom, mains, type, catégorie et case de départ ; la cellule Nom et la liste des armes de départ suivent', () => {
  const avant = lignes("SELECT a.* FROM arme a JOIN arme_famille f ON f.id = a.famille_id JOIN arme_type t ON t.id = a.type_id WHERE f.maitrisable = 1 AND a.depart_possible = 0 AND t.de IS NOT NULL AND COALESCE(a.de, t.de) = t.de ORDER BY a.id LIMIT 1")[0];
  const deDuType = ligne('SELECT de FROM arme_type WHERE id = ?', avant.type_id).de;
  const type = ligne("SELECT * FROM arme_type WHERE id <> ? AND de IS NOT NULL AND de <> ? ORDER BY id LIMIT 1", avant.type_id, deDuType);
  const nom = `${avant.nom} essai ${process.pid}`;
  const r = enregistrer([{ op: 'modifier', table: 'arme', cle: { id: avant.id }, valeurs: { nom, mains: 'deux', type_id: type.id, competence_brut: 'Arc / Arme Légère', depart_possible: '1' } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const apres = ligne('SELECT * FROM arme WHERE id = ?', avant.id);
  assert.equal(apres.nom_brut, `${nom}\n(deux mains)`);
  assert.equal(apres.categorie_brut, `${type.nom}\nArc / Arme Légère`);
  assert.equal(apres.de, null, 'pas de dé propre : le dé de l’arme est celui de son type (0174)');
  assert.equal(ligne('SELECT de FROM v_arme WHERE id = ?', avant.id).de, type.de, 'le dé effectif suit le type quand l’effet n’en écrit pas');
  assert.equal(apres.depart_possible, 1);
  assert.ok(corps().split('\n').some((l) => l.startsWith('- Sous « ') && l.includes(`${nom} (deux mains)`)), 'dans la liste des armes de départ');
  // une catégorie hors de la liste, un type inconnu : refusés
  assert.equal(enregistrer([{ op: 'modifier', table: 'arme', cle: { id: avant.id }, valeurs: { competence_brut: 'Arme Moyenne' } }]).statut, 400);
  assert.equal(enregistrer([{ op: 'modifier', table: 'arme', cle: { id: avant.id }, valeurs: { type_id: 'lance-pierre' } }]).statut, 400);
});

test('arme : la remarque (décision R91 : sa présence et son contenu) se saisit, se modifie et se vide ; l’entrée du corps suit', () => {
  const avant = ligne("SELECT a.* FROM arme a JOIN arme_famille f ON f.id = a.famille_id WHERE f.maitrisable = 1 AND a.effet IS NOT NULL ORDER BY a.id DESC LIMIT 1");
  assert.equal(lireAttributEd(attributEd('arme', { id: avant.id }, 'remarque'))?.champ.type, 'texte', 'la remarque se saisit');
  const entree = (remarque) => ligneDeRemarque({ ...avant, remarque });
  const poser = (remarque, ancienne) => {
    const r = enregistrer([{ op: 'modifier', table: 'arme', cle: { id: avant.id }, valeurs: { remarque }, avant: { remarque: ancienne } }]);
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
  };
  const texte = `Remarque d’essai ${process.pid}.`;
  poser(texte, avant.remarque);
  assert.equal(ligne('SELECT remarque FROM arme WHERE id = ?', avant.id).remarque, texte);
  assert.equal(corps().split('\n').filter((l) => l === entree(texte)).length, 1, 'une entrée dans le corps');
  poser('', texte);
  assert.equal(ligne('SELECT remarque FROM arme WHERE id = ?', avant.id).remarque, null, 'vidée : pas de remarque (ni d’étoile)');
  assert.ok(!corps().includes(entree(texte)), 'l’entrée du corps part');
  // une remarque sur deux paragraphes, laissée en place : le rejeu du journal (plus bas) refait la même entrée
  poser('Remarque\n\nrécrite.', null);
  assert.ok(corps().split('\n').includes(entree('Remarque\n\nrécrite.')) && entree('Remarque\n\nrécrite.').endsWith(' : Remarque récrite.'));
});

test('les armes de monstres ne se modifient pas ici (décision R45)', () => {
  const monstre = ligne("SELECT a.* FROM arme a JOIN arme_famille f ON f.id = a.famille_id WHERE f.maitrisable = 0 LIMIT 1");
  if (!monstre) return;
  const r = enregistrer([{ op: 'modifier', table: 'arme', cle: { id: monstre.id }, valeurs: { description: 'essai' } }]);
  assert.equal(r.statut, 400, JSON.stringify(r.corps));
});

test('matériau : ses effets (modifiés depuis la page « Composants », R62) refont bonus, cran et effet secondaire ; son prix se donne à la ressource ; sa ligne du corps suit', () => {
  const avant = ligne("SELECT * FROM materiau_arme WHERE ressource_id LIKE '%:titane'");
  const nom = ligne('SELECT nom FROM ressource WHERE id = ?', avant.ressource_id).nom;
  const r = enregistrer([{ op: 'modifier', table: 'materiau_arme', cle: { ressource_id: avant.ressource_id }, valeurs: { effet_brut: "Dégâts +11 pour l'arme\n+2 cran de solidité\nBrille dans le noir" } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(enregistrer([{ op: 'modifier', table: 'materiau_arme', cle: { ressource_id: avant.ressource_id }, valeurs: { prix_brut: '250 RO' } }]).statut, 400, 'le prix est celui de la ressource');
  // le prix de la ressource (page « Composants ») est le seul prix du matériau (migration 0172) ; la ligne du corps le suit
  assert.equal(enregistrer([{ op: 'modifier', table: 'ressource', cle: { id: avant.ressource_id }, valeurs: { prix_brut: '250 RO' } }]).statut, 200);
  const apres = ligne('SELECT * FROM materiau_arme WHERE ressource_id = ?', avant.ressource_id);
  assert.deepEqual([apres.bonus_degats, apres.cran_solidite, apres.effet_secondaire], [11, 2, 'Brille dans le noir']);
  assert.equal('prix_brut' in apres || 'prix_rf' in apres, false, 'materiau_arme ne porte plus de prix (0172)');
  assert.equal(ligne('SELECT prix_rf FROM ressource WHERE id = ?', avant.ressource_id).prix_rf, 25000);
  assert.ok(corps().split('\n').includes(ligneDeMateriau(nom, { ...apres, prix_brut: '250 RO' })));
});

test('matériau (R62, R366) : seul un prix changé de la ressource refait la ligne du corps des armes ; une autre colonne (description) n’y touche pas ; le prix se lit avec l’espace des milliers', () => {
  // une base à part : le corps de la page porte un ancien prix de l'onglet Armes (avant la 0172, il différait de celui de la ressource) : la ligne se retrouve par le nom
  const base = vivante();
  const envoyer = (operations) => traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' },
    corps: JSON.stringify({ page: 'ressources/composants/', operations }) }, { base: () => base, etat: () => ({}), edition: true });
  try {
    const id = base.prepare("SELECT r.id FROM ressource r JOIN materiau_arme m ON m.ressource_id = r.id WHERE r.id LIKE '%:cuivre'").get().id;
    const ressource = base.prepare('SELECT * FROM ressource WHERE id = ?').get(id);
    const propre = `${ressource.prix_brut ?? ''} (onglet Armes)`;
    const avant = { ...base.prepare('SELECT * FROM materiau_arme WHERE ressource_id = ?').get(id) };
    // sa ligne du corps de la page des armes (retrouvée par son nom : un extrait d'avant la 0172 porte l'ancien prix), remplacée par une ligne d'un autre prix
    const page = corps(base);
    const enPlace = page.split('\n').find((l) => l.startsWith(ligneDeMateriau(ressource.nom, { prix_brut: '', effet_brut: '' }).split(' |')[0] + ' |'));
    assert.ok(enPlace, 'la ligne du matériau est dans le corps');
    base.prepare('UPDATE page SET corps_md = ? WHERE id = ?').run(page.replace(enPlace, ligneDeMateriau(ressource.nom, { ...avant, prix_brut: propre })), PAGE_DES_ARMES);
    const notees = () => base.prepare("SELECT count(*) AS n FROM modification WHERE table_nom = 'materiau_arme'").get().n;
    const n0 = notees();
    // la description seule (mutation de la prose) : materiau_arme ne bouge pas, rien n'est noté pour lui
    const r = envoyer([{ op: 'modifier', table: 'ressource', cle: { id }, valeurs: { description: `${ressource.description ?? ''} Essai.` } }]);
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.deepEqual({ ...base.prepare('SELECT * FROM materiau_arme WHERE ressource_id = ?').get(id) }, avant);
    assert.equal(notees(), n0);
    // le prix changé (espace des milliers insécable, puis fine insécable) : la ligne du corps le suit (même avec l'ancien prix du corps), lu de la même façon par les deux modules
    for (const prix of ['2 500 RF / 25 RO', '3 000 RF / 30 RO']) {
      const p = envoyer([{ op: 'modifier', table: 'ressource', cle: { id }, valeurs: { prix_brut: prix } }]);
      assert.equal(p.statut, 200, JSON.stringify(p.corps));
      const m = { ...base.prepare('SELECT * FROM materiau_arme WHERE ressource_id = ?').get(id), prix_brut: prix };
      const rf = base.prepare('SELECT prix_rf FROM ressource WHERE id = ?').get(id).prix_rf;
      assert.deepEqual([prixEnRfDArme(prix)], [rf], prix);
      assert.ok(rf >= 1000, `${prix} : ${rf}`);
      assert.ok(corps(base).split('\n').includes(ligneDeMateriau(ressource.nom, m)), `${prix} : la ligne du corps suit`);
    }
  } finally {
    base.close();
  }
});

test('amélioration d’arme : coût et effet refont RO, matériaux, bonus et crans, et la ligne TOTAL du corps (calculée : R380) ; le coût élémentaire de la ligne (R167) reste ; celle d’une armure élémentaire est refusée', () => {
  const avant = ligne("SELECT * FROM amelioration_equipement WHERE cible = 'arme' AND niveau = 3");
  const r = enregistrer([{ op: 'modifier', table: 'amelioration_equipement', cle: { id: avant.id }, valeurs: { cout_brut: '1 Matériel + 120 RO', effet_brut: '+7 dégâts, +1 cran de solidité' } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const apres = ligne('SELECT * FROM amelioration_equipement WHERE id = ?', avant.id);
  assert.deepEqual([apres.cout_ro, apres.cout_materiaux, apres.bonus_degats, apres.bonus_cran], [120, 1, 7, 1]);
  const total = totalDesAmeliorations(lignes("SELECT * FROM amelioration_equipement WHERE cible = 'arme'"));
  // R380 : le total n'est plus une ligne de la base ; la vue v_amelioration_total en donne la somme, la ligne TOTAL du corps le compose (R397 : prix d'abord)
  const somme = ligne("SELECT cout_ro AS ro, cout_materiaux AS mat FROM v_amelioration_total WHERE cible = 'arme'");
  assert.equal(total, `${String(somme.ro).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} RO + ${somme.mat} matériau${somme.mat > 1 ? 'x' : ''}`);
  assert.ok(corps().split('\n').includes(ligneDAmelioration(apres)));
  assert.ok(corps().split('\n').includes(ligneDuTotal(total)));
  // les cases d'une amélioration de bouclier (coût en RO, matériaux, AP, cran : demande du propriétaire, 2026-10-17) ne se saisissent pas pour une arme
  for (const valeurs of [{ cout_ro: '99' }, { bonus_cran: '1' }, { cout_materiaux: '1' }, { bonus_ap: '3' }]) {
    assert.equal(enregistrer([{ op: 'modifier', table: 'amelioration_equipement', cle: { id: avant.id }, valeurs }]).statut, 400, JSON.stringify(valeurs));
  }
  assert.equal(ligne('SELECT cout_ro FROM amelioration_equipement WHERE id = ?', avant.id).cout_ro, 120);
  // le tableau fondu (décision R167, migration 0081) : le coût élémentaire de la ligne n'est ni recalculé ni saisi, la ligne TOTAL du coût élémentaire non plus
  const elementaire = ['cout_elementaire_brut', 'cout_gemmes', 'cout_gemmes_qualite', 'cout_pieces_elementaires'];
  assert.deepEqual(elementaire.map((c) => apres[c]), elementaire.map((c) => avant[c]), 'le coût élémentaire de la ligne reste');
  assert.ok(avant.cout_elementaire_brut, 'la ligne a son coût élémentaire');
  assert.equal(enregistrer([{ op: 'modifier', table: 'amelioration_equipement', cle: { id: avant.id }, valeurs: { cout_elementaire_brut: '9 gemmes communes' } }]).statut, 400);
  assert.equal(ligne('SELECT cout_elementaire_brut FROM amelioration_equipement WHERE id = ?', avant.id).cout_elementaire_brut, avant.cout_elementaire_brut);
  // celles d'armure et de bouclier se modifient sur la page des armures (test/serveur-edition-armures.test.mjs) ; celles des armures élémentaires, nulle part
  const armureElementaire = ligne("SELECT * FROM amelioration_equipement WHERE cible = 'armure_elementaire' LIMIT 1");
  assert.equal(enregistrer([{ op: 'modifier', table: 'amelioration_equipement', cle: { id: armureElementaire.id }, valeurs: { cout_brut: '1 RO' } }]).statut, 400);
  assert.equal(ligne("SELECT count(*) AS n FROM amelioration_equipement WHERE cible NOT IN ('arme', 'armure', 'bouclier', 'armure_elementaire')").n, 0, 'plus de cible arme_elementaire');
});

test('armes élémentaires (décision R401) : en lecture seule dans l’éditeur des armes, comme les matériaux (leur source est la page « Pièces élémentaires ») ; leur arme de base ne se supprime pas', () => {
  // les 42 armes du tableau sont déposées par un lot : la base d'essai n'en a pas, ce test en pose une (lecture : la base vivante d'essai, écrite par le test)
  const base = ligne("SELECT a.id FROM arme a JOIN arme_famille f ON f.id = a.famille_id WHERE f.maitrisable = 1 ORDER BY f.ordre, a.ordre LIMIT 1").id;
  const posee = poserUneArmeElementaire(db, { arme_id: base, magie_id: 'magies/magie-du-sang', types: ['estoc'] });
  const e = ligne('SELECT * FROM arme_elementaire WHERE id = ?', posee.id);
  for (const valeurs of [{ nom: 'Essai' }, { capacite_texte: 'Essai' }, { bonus_degats: '9' }]) {
    assert.equal(enregistrer([{ op: 'modifier', table: 'arme_elementaire', cle: { id: e.id }, valeurs }]).statut, 400, JSON.stringify(valeurs));
  }
  for (const [table, cle] of [['arme_elementaire_degats', { arme_elementaire_id: e.id, type_degats: 'estoc' }],
    ['arme_elementaire_type_competence', { type_id: 'epee', competence_id: 'arme-legere' }]]) {
    assert.equal(enregistrer([{ op: 'modifier', table, cle, valeurs: { type_degats: 'frappe' } }]).statut, 400, table);
  }
  assert.deepEqual(ligne('SELECT * FROM arme_elementaire WHERE id = ?', e.id), e, 'rien n’est écrit');
  // l'arme de base d'une arme élémentaire ne se supprime pas (R401) : refusée, rien n'est retiré
  const r = enregistrer([{ op: 'supprimer', entite: 'arme', cle: { id: base } }]);
  assert.equal(r.statut, 409, JSON.stringify(r.corps));
  assert.ok(JSON.stringify(r.corps).includes('R401'));
  assert.ok(ligne('SELECT 1 FROM arme WHERE id = ?', base), 'l’arme est toujours là');
  assert.ok(ligne('SELECT 1 FROM arme_elementaire WHERE id = ?', e.id));
  // sans arme élémentaire issue d'elle, la même arme se supprimerait : on retire la ligne d'essai (la base d'essai reste celle d'avant)
  db.prepare('DELETE FROM arme_elementaire_degats WHERE arme_elementaire_id = ?').run(e.id);
  db.prepare('DELETE FROM arme_elementaire WHERE id = ?').run(e.id);
});

test('R401 : plus de type élémentaire d’une famille : une famille créée sur le site de dev n’a aucune arme élémentaire (page des armes) ; la colonne n’existe plus et ne se saisit pas', () => {
  const r = creerFamille({ nom: `Frondes R401 ${PID}` });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const id = r.corps.crees[0].id;
  assert.ok(!('type_elementaire_id' in famille(id)));
  const page = chargerArmes(db).familles.find((f) => f.id === id);
  assert.deepEqual([page.armes, page.armes_elementaires], [[], []], 'son onglet, vide, sans arme élémentaire');
  assert.ok(!('type_elementaire' in page) && !('type_elementaire_id' in page));
  // ni à la création, ni en modification
  assert.equal(creerFamille({ nom: `Frondes R401 bis ${PID}`, type_elementaire_id: 'arc' }).statut, 400);
  assert.equal(enregistrer([{ op: 'modifier', table: 'arme_famille', cle: { id }, valeurs: { type_elementaire_id: 'arc' } }]).statut, 400);
});

test('matériau renommé (même ressource que les armures et les boucliers) : le nom suit partout, pages des armures et des boucliers comprises', () => {
  const avant = ligne("SELECT r.* FROM ressource r JOIN materiau_arme m ON m.ressource_id = r.id WHERE r.id LIKE '%:fer-noir'");
  const nom = `${avant.nom} essai ${process.pid}`;
  const pages = Object.fromEntries(PAGES_DES_MATERIAUX.map((id) => [id, corps(db, id)]));
  const r = enregistrer([{ op: 'modifier', table: 'ressource', cle: { id: avant.id }, valeurs: { nom } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const cle = ligne('SELECT nom_cle FROM ressource WHERE id = ?', avant.id).nom_cle;
  assert.equal(cle.startsWith(`${avant.nom_cle}-essai-`), true, `clé du nom recalculée : ${cle}`);
  const m = ligne('SELECT * FROM materiau_arme WHERE ressource_id = ?', avant.id);
  // sa ligne garde son prix (un extrait d'avant la 0172 porte encore l'ancienne copie : seul le nom et l'effet sont comparés)
  assert.ok(corps().split('\n').some((l) => l.startsWith(`| ${nom} | `) && l.endsWith(` | ${ligneDeMateriau(nom, { prix_brut: '', effet_brut: m.effet_brut }).split(' | ').pop()}`)), 'ligne du tableau des matériaux');
  for (const id of PAGES_DES_MATERIAUX) {
    assert.ok(corps(db, id).includes(`| ${nom} |`), `${id} : le nouveau nom dans ses tableaux`);
    assert.ok(!corps(db, id).split('\n').some((l) => l.split('|').some((c) => c.trim().toLowerCase() === avant.nom.toLowerCase())), `${id} : plus de case « ${avant.nom} »`);
    assert.ok(corps(db, id).includes('Armure Peau/Fer Noir') || !pages[id].includes('Armure Peau/Fer Noir'), `${id} : les noms d'armures restent`);
  }
  // une ressource qui n'est pas un composant (page « Composants ») ne se renomme pas
  const autre = ligne("SELECT id FROM ressource WHERE genre = 'livre' LIMIT 1"); // un livre : pas un composant (une potion se modifie dans l'onglet Ceinture)
  assert.equal(enregistrer([{ op: 'modifier', table: 'ressource', cle: { id: autre.id }, valeurs: { nom: 'X' } }]).statut, 400);
});

test('arme créée : id tiré du nom, à la fin de sa famille ; colonnes, détails, page et corps ; refus d’une famille de monstres ou d’un nom pris', () => {
  const famille = 'dagues';
  const nom = nomLibre(famille, 'Dague d’essai');
  const r = enregistrer([{ op: 'creer', entite: 'arme', valeurs: {
    famille_id: famille, nom, mains: 'une', competence_brut: 'Arme Légère', type_id: 'dague', cout_brut: '12 Ro',
    effet: 'Dégâts estoc, 2 de Agilité minimum, +3 dégâts, Origine Elfe, siffle', description: 'Une dague d’essai.', depart_possible: '1',
    remarque: 'Une remarque d’essai.',
  } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const id = r.corps.crees[0].id;
  assert.match(id, /^ressources\/armes#arme:dagues:dague-dessai/);
  const a = ligne('SELECT * FROM arme WHERE id = ?', id);
  assert.equal(a.ordre, ligne('SELECT max(ordre) AS m FROM arme WHERE famille_id = ?', famille).m);
  assert.deepEqual([a.nom_brut, a.categorie_brut, a.cout_ro, a.de, a.bonus_degats, a.provenance, a.depart_possible],
    [`${nom}\n(une main)`, 'Dague\nArme Légère', 12, null, 3, 'Elfe', 1]);
  assert.equal(ligne('SELECT de FROM v_arme WHERE id = ?', id).de, 'D6', 'le dé effectif est celui du type (Dague)');
  assert.deepEqual(lignes('SELECT type_degats FROM arme_degats WHERE arme_id = ?', id).map((l) => l.type_degats), ['estoc']);
  assert.ok(ligne("SELECT 1 FROM v_page_entite WHERE entite_table = 'arme' AND entite_id = ? AND page_id = ?", id, PAGE_DES_ARMES));
  const l = corps().split('\n');
  const titre = l.findIndex((x) => x.startsWith('## DAGUES'));
  const suivante = l.findIndex((x, k) => k > titre && x.startsWith('## '));
  const tableau = l.slice(titre, suivante).filter((x) => x.startsWith('|'));
  assert.equal(tableau.at(-1), ligneDArme(a), 'à la fin du tableau de sa famille');
  assert.equal(a.remarque, 'Une remarque d’essai.');
  assert.ok(l.includes(`**Remarque de l’arme « ${nom} »** : Une remarque d’essai.`), 'sa remarque sous le tableau');
  assert.ok(l.some((x) => x.startsWith('- Sous « DAGUES') && x.includes(`${nom} (une main)`)), 'dans la liste des armes de départ');
  // refus
  const creer = (valeurs) => enregistrer([{ op: 'creer', entite: 'arme', valeurs: { competence_brut: 'Arme Légère', type_id: 'dague', depart_possible: '0', ...valeurs } }]);
  assert.equal(creer({ famille_id: 'arme-de-monstres', nom: 'Interdite' }).statut, 400);
  assert.equal(creer({ famille_id: famille, nom }).statut, 409, 'nom déjà pris dans la famille');
});

test('arme supprimée : retirée des fiches qui l’ont, avec une note datée (décision R52, comme R42) ; détails, page et ligne du corps partent', () => {
  const famille = 'epees';
  const nom = nomLibre(famille, 'Épée à supprimer');
  const id = enregistrer([{ op: 'creer', entite: 'arme', valeurs: { famille_id: famille, nom, competence_brut: 'Arme Lourde', type_id: 'epee', effet: 'Dégâts taille, +1 dégâts', depart_possible: '0' } }]).corps.crees[0].id;
  const fer = ligne("SELECT ressource_id AS id FROM materiau_arme WHERE ressource_id LIKE '%:fer'").id;
  const cree = appel('POST', '/api/personnages/', { ...ficheVide(`Témoin ${process.pid}`), notes: 'Notes du joueur.', armes: [{ rang: 1, arme_id: id, materiau_id: fer }] });
  assert.equal(cree.statut, 201, JSON.stringify(cree.corps));
  const fiche = cree.corps.personnage.id;
  const arme = ligne('SELECT * FROM arme WHERE id = ?', id);
  const r = enregistrer([{ op: 'supprimer', entite: 'arme', cle: { id } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(ligne('SELECT 1 FROM arme WHERE id = ?', id), undefined);
  for (const t of ['arme_degats', 'arme_prerequis']) assert.equal(ligne(`SELECT count(*) AS n FROM ${t} WHERE arme_id = ?`, id).n, 0, t);
  assert.equal(ligne("SELECT 1 FROM v_page_entite WHERE entite_table = 'arme' AND entite_id = ?", id), undefined);
  assert.ok(!corps().split('\n').includes(ligneDArme(arme)), 'sa ligne du corps est partie');
  assert.equal(ligne('SELECT count(*) AS n FROM personnage_arme WHERE personnage_id = ?', fiche).n, 0, 'l’arme a quitté la fiche');
  const notes = ligne('SELECT notes FROM personnage WHERE id = ?', fiche).notes;
  assert.ok(notes.startsWith('Notes du joueur.\n'), 'le texte du joueur reste');
  // la famille nommée comme la base la nomme (le site de dev peut la renommer)
  const nomDeFamille = ligne('SELECT nom FROM arme_famille WHERE id = ?', famille).nom;
  assert.ok(notes.includes(`l’arme « ${nom} » (${nomDeFamille}, arme 1) n’existe plus dans les règles`), notes);
  assert.ok(r.corps.fiches.some((f) => f.fiche === `Témoin ${process.pid}`), 'la fiche est annoncée');
  // une arme de monstre ne se supprime pas ici
  const monstre = ligne("SELECT a.id FROM arme a JOIN arme_famille f ON f.id = a.famille_id WHERE f.maitrisable = 0 LIMIT 1");
  if (monstre) assert.equal(enregistrer([{ op: 'supprimer', entite: 'arme', cle: { id: monstre.id } }]).statut, 400);
});

// ——— Familles d'armes (décision R159 : « la possibilité de changer le nom et leur dés, ou même de créer un nouvel onglet donc un nouveau tableau si
// besoin ») : nom, dé (forme contrôlée) et en-tête de coût se modifient, une famille se crée (catégorie fixée), aucune ne se supprime ; ARME DE MONSTRES
// reste hors de la page (R45) ; un renommage ne change ni l'identifiant ni le nom de lecture (migration 0077), ni la lecture des maîtrises (R138, R151).
const famille = (id) => ligne('SELECT * FROM arme_famille WHERE id = ?', id);
const titres = () => corps().split('\n').filter((l) => /^## /.test(l));
const tablesDesSources = () => ['maitrise_arme_part', 'maitrise_arme_part_liste', 'v_maitrise_arme_part_famille', 'capacite_nm_gagne'].map((t) => lignes(`SELECT * FROM ${t}`).map((x) => JSON.stringify(x)).sort());
const creerFamille = (valeurs) => enregistrer([{ op: 'creer', entite: 'arme_famille', valeurs: { categorie: 'distance', de_brut: 'D6', cout_libelle: 'Coût en plus/moins', ...valeurs } }]);
const PID = process.pid;

test('R159 : le modèle d’une famille d’armes — nom, dé, en-tête de coût ; création avec la catégorie, sans suppression ; ni catégorie ni nom de lecture saisis', () => {
  assert.deepEqual(Object.keys(TABLES.arme_famille.colonnes), ['nom', 'de_brut', 'cout_libelle']);
  assert.deepEqual(Object.keys(ENTITES.arme_famille.champs), ['nom', 'de_brut', 'categorie', 'cout_libelle']);
  assert.ok(!ENTITES.arme_famille.suppression, 'une famille ne se supprime pas');
  for (const c of ['categorie', 'nom_lecture', 'maitrisable', 'ordre', 'libelle_brut']) assert.equal(lireAttributEd(attributEd('arme_famille', { id: 'epees' }, c)), null, c);
  // les en-têtes de coût : les trois de l'import (R159, 3), rien d'autre ; les catégories : celles de R127
  const dImport = historiqueSite(db).lignesDImport('arme_famille');
  assert.deepEqual(COUTS_DE_FAMILLE.map((c) => c.valeur).sort(), [...new Set(dImport.map((f) => f.cout_libelle))].sort());
  assert.deepEqual(CATEGORIES_DE_FAMILLE.map((c) => c.valeur).sort(), [...new Set(dImport.map((f) => f.categorie).filter(Boolean))].sort());
});

test('R159 : une famille renommée, au dé et à l’en-tête de coût changés — identifiant figé, bandeau refait (note gardée), nom de lecture inchangé, section, liste des armes de départ, journal', () => {
  const avant = famille('bombes');
  const nom = `GRENADES ${PID}`;
  const sources = tablesDesSources();
  const cout = COUTS_DE_FAMILLE.map((c) => c.valeur).find((c) => c !== avant.cout_libelle);
  const r = enregistrer([{ op: 'modifier', table: 'arme_famille', cle: { id: 'bombes' }, valeurs: { nom, de_brut: ' d6 / d8 ', cout_libelle: cout }, avant: { nom: avant.nom } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const apres = famille('bombes');
  assert.deepEqual([apres.nom, apres.de_brut, apres.cout_libelle, apres.nom_lecture, apres.categorie, apres.maitrisable, apres.ordre, apres.note_brut],
    [nom, 'D6/D8', cout, avant.nom_lecture, avant.categorie, 1, avant.ordre, avant.note_brut]);
  const suite = avant.libelle_brut.slice(`${avant.nom} - ${avant.de_brut}`.length);
  assert.ok(suite.length > 0, 'BOMBES a une note après son dé');
  assert.equal(apres.libelle_brut, `${nom} - D6/D8${suite}`, 'la note du bandeau est gardée');
  assert.ok(titres().includes(titreDeSectionDeFamille(apres)) && !titres().includes(titreDeSectionDeFamille(avant)), 'la section porte le nouveau bandeau');
  const l = corps().split('\n');
  const i = l.indexOf(titreDeSectionDeFamille(apres));
  assert.equal(l.find((x, k) => k > i && x.startsWith('|')), `| Nom | ${cout} | Catégorie | Effet | Description |`);
  if (ligne("SELECT 1 FROM arme WHERE famille_id = 'bombes' AND depart_possible = 1")) {
    assert.ok(l.some((x) => x.startsWith(`- Sous « ${titreDeSectionDeFamille(apres).slice(3)} » : `)), 'la liste des armes de départ cite le nouveau bandeau');
  }
  const note = lignes("SELECT avant, apres FROM modification WHERE table_nom = 'arme_famille' AND json_extract(cle, '$.id') = 'bombes' ORDER BY lot_id DESC, rang DESC")[0];
  assert.equal(JSON.parse(note.apres).nom, nom, 'noté au journal');
  assert.ok(!('nom_lecture' in JSON.parse(note.apres)), 'le nom de lecture ne change jamais');
  assert.deepEqual(tablesDesSources(), sources, 'un renommage ne change aucune source de maîtrise d’arme');
  // le dé seul : le reste ne bouge pas
  assert.equal(enregistrer([{ op: 'modifier', table: 'arme_famille', cle: { id: 'bombes' }, valeurs: { de_brut: 'D10' } }]).statut, 200);
  assert.equal(famille('bombes').libelle_brut, `${nom} - D10${suite}`);
});

test('R159 : le dé d’une famille dont la note donne des dés selon la Force (PUGILAT) ne se change pas (400, limite technique) ; son nom et son en-tête de coût, si', () => {
  const avant = famille('pugilat');
  assert.ok(desSelonLaForce(avant.note_brut), 'PUGILAT : des paliers selon la Force dans sa note');
  for (const de_brut of ['D10', 'D6/D8']) {
    const r = enregistrer([{ op: 'modifier', table: 'arme_famille', cle: { id: 'pugilat' }, valeurs: { de_brut } }]);
    assert.equal(r.statut, 400, JSON.stringify(r.corps));
    assert.match(r.corps.erreur, /le dé de cette famille dépend de la Force \(D6 1-2 Force, D8 3-4 Force, D10 5 Force\) : il ne se change pas sur le site/);
  }
  assert.equal(famille('pugilat').de_brut, avant.de_brut);
  // le même dé (écrit autrement) n'est pas un changement ; le nom et l'en-tête de coût se changent
  const cout = COUTS_DE_FAMILLE.map((c) => c.valeur).find((c) => c !== avant.cout_libelle);
  const r = enregistrer([{ op: 'modifier', table: 'arme_famille', cle: { id: 'pugilat' }, valeurs: { nom: `POINGS ${PID}`, de_brut: avant.de_brut.toLowerCase(), cout_libelle: cout } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const apres = famille('pugilat');
  assert.deepEqual([apres.nom, apres.de_brut, apres.cout_libelle, apres.note_brut], [`POINGS ${PID}`, avant.de_brut, cout, avant.note_brut]);
  assert.equal(apres.libelle_brut, `POINGS ${PID}${avant.libelle_brut.slice(avant.nom.length)}`, 'le bandeau garde le dé et ses paliers');
});

test('R159, R138, R151 : une famille renommée se lit toujours sous son nom d’import — « 1 maîtrise Épée », « (sauf épée) » désignent la même famille', () => {
  const nom = `LAMES ${PID}`;
  const avant = famille('epees');
  const r = enregistrer([{ op: 'modifier', table: 'arme_famille', cle: { id: 'epees' }, valeurs: { nom } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(famille('epees').nom_lecture, avant.nom_lecture);
  const familles = famillesDuLecteur(db);
  assert.deepEqual(famillesDuNom('Épée', familles), ['epees'], 'par le nom de lecture');
  assert.deepEqual(famillesDuNom(nom, familles), ['epees'], 'et par le nouveau nom');
  assert.deepEqual(famillesDuNom('Épée', familles.map(({ nom_lecture: _n, ...f }) => f)), [], 'sans le nom de lecture, le renommage casserait la lecture');
  const guerrier = lignes("SELECT * FROM classe_maitrise_arme WHERE classe_id = 'classes/guerrier' ORDER BY rang");
  const nommee = guerrier.find((x) => x.forme === 'nommee' && x.arme_famille_id === 'epees');
  if (nommee) assert.deepEqual(lireLigneDeClasse(nommee, familles).parts.map((p) => p.famille), ['epees']);
  const sauf = guerrier.find((x) => x.forme === 'au_choix' && x.sauf_arme_famille_id === 'epees');
  if (sauf) assert.ok(!famillesAuChoix(sauf, familles).includes('epees'), '(sauf épée) exclut toujours ÉPÉES');
  sourcesJustes(db, 'les sources sont celles du lecteur');
});

test('R159 : refus — ARME DE MONSTRES (R45), nom vide, à virgule ou « : », dé hors de sa forme, en-tête hors des trois, catégorie et nom de lecture non saisis, nom déjà pris', () => {
  const modifier = (id, valeurs) => enregistrer([{ op: 'modifier', table: 'arme_famille', cle: { id }, valeurs }]);
  for (const valeurs of [{ nom: 'X' }, { de_brut: 'D8' }, { cout_libelle: 'Coût' }]) assert.equal(modifier('arme-de-monstres', valeurs).statut, 400, JSON.stringify(valeurs));
  assert.equal(famille('arme-de-monstres').categorie, null, 'jamais de catégorie (R45)');
  for (const nom of ['', '   ', 'A, B', 'A : B', '!!!']) assert.equal(modifier('dagues', { nom }).statut, 400, `« ${nom} »`);
  for (const de_brut of ['', '6', 'D', 'D0', 'D6-D8', 'D6/', '2D6', 'D6 ou D8']) assert.equal(modifier('dagues', { de_brut }).statut, 400, `« ${de_brut} »`);
  assert.equal(modifier('dagues', { cout_libelle: 'Prix' }).statut, 400);
  for (const valeurs of [{ categorie: 'distance' }, { nom_lecture: 'X' }, { maitrisable: 0 }, { libelle_brut: 'X - D6' }]) assert.equal(modifier('dagues', valeurs).statut, 400, JSON.stringify(valeurs));
  // un nom déjà pris (409) : le nom d'une autre famille, au singulier près ; son nom de lecture (ÉPÉES, renommée plus haut) ; un nom de R138
  const pris = (nom) => {
    const r = modifier('dagues', { nom });
    assert.equal(r.statut, 409, `« ${nom} » : ${JSON.stringify(r.corps)}`);
    return r.corps.erreur;
  };
  assert.match(pris('Hache'), /HACHE/);
  assert.match(pris('Arcs'), /ARC/, 'au singulier près');
  assert.match(pris('Marteau'), /MASSE\/MARTEAU/, 'un des noms d’un bandeau à « / »');
  assert.match(pris('Épée'), /nom de lecture/, 'le nom de lecture d’une famille renommée');
  // les noms que R138 rattache à une famille la désignent toujours : refusés pour une autre (« Masse » est aussi un nom de MASSE/MARTEAU)
  for (const nom of ['Hast', 'Bâton', 'Arme jet']) assert.match(pris(nom), /R138/, nom);
  assert.match(pris('Masse'), /MASSE\/MARTEAU/);
  assert.equal(creerFamille({ nom: 'Bâton' }).statut, 409, 'à la création aussi');
  assert.equal(famille('dagues').nom, ligne("SELECT nom FROM arme_famille WHERE id = 'dagues'").nom);
  assert.ok(!lignes("SELECT nom FROM arme_famille WHERE id = 'dagues'")[0].nom.includes(','));
});

test('R159 : un renommage ou une création qui changerait la lecture d’une maîtrise existante est refusé (409, avec la liste)', () => {
  // une ligne « à répartir » lue par le bandeau sans « de » (« Bâton combat » : BÂTON DE COMBAT) ; « BÂTON D COMBAT » la rendrait ambiguë. Une ligne nommée,
  // elle, cite sa famille (0168 : arme_famille_id) : un renommage ne change pas ce qu'elle désigne, elle n'est pas dans la liste
  const avant = ligne("SELECT maitrise_arme FROM v_classe_depart WHERE classe_id = 'classes/guerrier'").maitrise_arme;
  const r = enregistrer([{ op: 'modifier', table: 'classe', cle: { id: 'classes/guerrier' }, valeurs: { maitrise_arme: `${avant}\n- 1 maîtrise Bâton combat\n- 2 maîtrises à répartir entre Masse, Bâton combat` } }]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const sources = tablesDesSources();
  for (const op of [
    { op: 'modifier', table: 'arme_famille', cle: { id: 'hache' }, valeurs: { nom: 'BÂTON D COMBAT' } },
    { op: 'creer', entite: 'arme_famille', valeurs: { nom: 'BÂTON D COMBAT', de_brut: 'D8', categorie: 'contact', cout_libelle: 'Coût' } },
  ]) {
    const refus = enregistrer([op]);
    assert.equal(refus.statut, 409, JSON.stringify(refus.corps));
    assert.match(refus.corps.erreur, /changerait la lecture de maîtrises d’armes existantes/);
    assert.ok(refus.corps.sources.includes('« 2 maîtrises à répartir entre Masse, Bâton combat » (Guerrier)'), JSON.stringify(refus.corps.sources));
    assert.ok(!refus.corps.sources.includes('« 1 maîtrise Bâton combat » (Guerrier)'), 'la ligne nommée cite sa famille (0168)');
  }
  assert.equal(famille('hache').nom, ligne("SELECT nom FROM arme_famille WHERE id = 'hache'").nom);
  assert.deepEqual(tablesDesSources(), sources, 'rien n’est écrit');
  assert.equal(enregistrer([{ op: 'modifier', table: 'classe', cle: { id: 'classes/guerrier' }, valeurs: { maitrise_arme: avant } }]).statut, 200);
});

test('R159 : une famille créée — identifiant tiré du nom, dernier rang, maîtrisable, sa catégorie et son nom de lecture ; sa section ; une arme créée dans le même lot (« @0 »)', () => {
  const nom = `Sarbacanes ${PID}`;
  const ordre = ligne('SELECT max(ordre) AS m FROM arme_famille').m;
  const r = enregistrer([
    { op: 'creer', entite: 'arme_famille', valeurs: { nom, de_brut: 'd4', categorie: 'distance', cout_libelle: 'Coût en plus/moins (unité)' } },
    { op: 'creer', entite: 'arme', valeurs: { famille_id: '@0', nom: 'Sarbacane', competence_brut: 'Arme Légère', type_id: 'dague', effet: 'Dégâts estoc', depart_possible: '1' } },
  ]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const id = r.corps.crees[0].id;
  assert.equal(id, `sarbacanes-${PID}`);
  const f = famille(id);
  assert.deepEqual({ ...f, source_ref: f.source_ref.startsWith('Site de dev › édition du ') }, {
    id, libelle_brut: `${nom} - D4`, nom, de_brut: 'D4', note_brut: null, cout_libelle: 'Coût en plus/moins (unité)', ordre: ordre + 1, origine: 'equipement',
    source_ref: true, remarque: null, maitrisable: 1, categorie: 'distance', nom_lecture: nom,
  });
  assert.ok(ligne("SELECT 1 FROM v_page_entite WHERE entite_table = 'arme_famille' AND entite_id = ? AND page_id = ?", id, PAGE_DES_ARMES));
  assert.equal(titres().at(-1), `## ${nom} - D4`, 'sa section à la fin du corps');
  const arme = ligne('SELECT * FROM arme WHERE id = ?', r.corps.crees[1].id);
  assert.equal(arme.famille_id, id, '« @0 » : la famille créée plus haut dans le lot');
  assert.ok(corps().endsWith(`| --- | --- | --- | --- | --- |\n${ligneDArme(arme)}\n`), 'l’arme dans le tableau de la famille créée');
  assert.ok(corps().split('\n').some((x) => x.startsWith(`- Sous « ${nom} - D4 » : Sarbacane`)), 'dans la liste des armes de départ');
  // elle est proposée au formulaire « Nouvelle arme », avec sa catégorie ; la surcouche de la page la donne comme créée
  const listes = appel('GET', '/api/edition/listes/');
  assert.equal(listes.statut, 200, JSON.stringify(listes.corps));
  assert.deepEqual({ ...listes.corps.famillesDArmes.find((x) => x.valeur === id) }, { valeur: id, libelle: nom, categorie: 'distance' });
  const attente = appel('GET', '/api/edition/en-attente/');
  assert.equal(attente.statut, 200);
  const vue = attente.corps.lignes.find((x) => x.table === 'arme_famille' && x.cle.id === id);
  assert.equal(vue.creee, true);
  assert.equal(vue.ligne.nom, nom);
  // un « @i » qui ne désigne pas une famille créée : refusé
  assert.equal(enregistrer([{ op: 'creer', entite: 'arme', valeurs: { famille_id: '@3', nom: 'X', competence_brut: 'Arme Légère', type_id: 'dague', depart_possible: '0' } }]).statut, 400);
  // renommée ensuite : son nom de lecture reste celui de sa création, la section et l'arme suivent (le rejeu plus bas le refait)
  assert.equal(enregistrer([{ op: 'modifier', table: 'arme_famille', cle: { id }, valeurs: { nom: `Tubes ${PID}`, de_brut: 'D6' } }]).statut, 200);
  assert.deepEqual([famille(id).nom, famille(id).nom_lecture], [`Tubes ${PID}`, nom]);
  assert.equal(titres().at(-1), `## Tubes ${PID} - D6`);
  sourcesJustes(db, 'les sources sont celles du lecteur');
});

test('R159 : une famille créée entre d’office dans les maîtrises de sa catégorie (R119, R127 ; R150, R151), jamais dans un « sauf » ni une ligne nommée ; les sources sont refaites et notées au journal', () => {
  const nom = `Fouets ${PID}`;
  const imposees = lignes("SELECT * FROM maitrise_arme_part WHERE genre <> 'choix' ORDER BY capacite_id, classe_id, classe_rang, rang");
  const r = creerFamille({ nom, categorie: 'contact', de_brut: 'D8' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const id = r.corps.crees[0].id;
  // les familles proposées par la part à choisir de la source : la vue v_maitrise_arme_part_famille (migration 0167), sa source calculée de ses parents
  const options = (source) => lignes(`SELECT o.arme_famille_id AS f FROM v_maitrise_arme_part_famille o JOIN maitrise_arme_part m ON m.id = o.part_id
    WHERE coalesce(m.capacite_id, m.classe_id || '#maitrise-arme:' || m.classe_rang) = ?`, source).map((o) => o.f);
  const familles = famillesDuLecteur(db);
  for (const l of lignes("SELECT * FROM classe_maitrise_arme WHERE forme = 'au_choix'")) {
    const source = `${l.classe_id}#maitrise-arme:${l.rang}`;
    assert.equal(options(source).includes(id), famillesAuChoix(l, familles).includes(id), source);
    assert.equal(options(source).includes(id), !l.categorie || l.categorie === 'contact', `${source} : selon sa catégorie (${l.categorie})`);
  }
  // le « sauf épée » du Guerrier exclut toujours ÉPÉES ; la famille créée de contact y entre (R159, 1)
  const guerrier = lignes("SELECT * FROM classe_maitrise_arme WHERE classe_id = 'classes/guerrier' AND forme = 'au_choix'")[0];
  if (guerrier) assert.ok(options(`classes/guerrier#maitrise-arme:${guerrier.rang}`).includes(id) && !options(`classes/guerrier#maitrise-arme:${guerrier.rang}`).includes('epees'));
  // à distance au choix (Mage Vert, Barde : R119) : pas une famille de contact
  for (const classe of ['classes/mage-vert', 'classes/barde']) {
    for (const l of lignes("SELECT * FROM classe_maitrise_arme WHERE classe_id = ? AND categorie = 'distance'", classe)) assert.ok(!options(`${classe}#maitrise-arme:${l.rang}`).includes(id), classe);
  }
  assert.deepEqual(lignes("SELECT * FROM maitrise_arme_part WHERE genre <> 'choix' ORDER BY capacite_id, classe_id, classe_rang, rang"), imposees, 'les parts imposées et suivies ne changent pas');
  // 0167 : la famille entre d'elle-même dans les parts de sa catégorie (la vue lit la catégorie) : le lot n'écrit aucune part ni liste
  assert.deepEqual(lignes("SELECT m.cle FROM modification m WHERE m.lot_id = ? AND m.table_nom LIKE 'maitrise_arme_part%'", r.corps.lot), [], 'rien à noter : les bases contact, distance et toutes la reprennent');
  assert.equal(ligne('SELECT count(*) AS n FROM maitrise_arme_part_liste WHERE arme_famille_id = ?', id).n, 0, 'jamais dans une liste écrite');
  sourcesJustes(db, 'les sources sont celles du lecteur');
});

test('R159 : refus d’une création — catégorie absente ou inconnue, dé, en-tête, nom à virgule ou déjà pris (nom, nom de lecture) ; identifiant déjà employé : suffixe', () => {
  for (const valeurs of [{ nom: `Lassos ${PID}`, categorie: '' }, { nom: `Lassos ${PID}`, categorie: 'jet' }, { nom: `Lassos ${PID}`, de_brut: '1d6' },
    { nom: `Lassos ${PID}`, cout_libelle: 'Prix' }, { nom: `Lassos, ${PID}` }, { nom: `Lassos : ${PID}` }]) {
    assert.equal(creerFamille(valeurs).statut, 400, JSON.stringify(valeurs));
  }
  assert.equal(creerFamille({ nom: 'Dague' }).statut, 409, 'le nom d’une famille');
  assert.equal(creerFamille({ nom: `Sarbacane ${PID}` }).statut, 409, 'le nom de lecture d’une famille renommée (au singulier près)');
  assert.equal(ligne('SELECT count(*) AS n FROM arme_famille WHERE nom LIKE ?', `Lassos%${PID}`).n, 0);
  // un identifiant que l'historique du site a déjà employé (une famille d'un autre lot) n'est jamais repris
  db.prepare(`INSERT INTO historique_modification (lot_id, rang, fait_le, resume, version, table_nom, cle, operation, avant, apres)
    VALUES ('essai-famille-${PID}', 1, '2026-10-23T00:00:00Z', 'essai', NULL, 'arme_famille', ?, 'inserer', NULL, '{}')`).run(JSON.stringify({ id: `lassos-${PID}` }));
  const r = creerFamille({ nom: `Lassos ${PID}` });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.crees[0].id, `lassos-${PID}-2`);
});

test('rejeu du journal (livraison) : les mêmes lignes et le même corps de page sur des règles neuves', () => {
  const journal = journalExporte(db);
  const neuve = vivante();
  neuve.exec('PRAGMA foreign_keys = OFF');
  neuve.exec('BEGIN');
  chargerJournal(neuve, journal);
  const sortie = {};
  rejouerLeJournal(neuve, sortie);
  neuve.exec('COMMIT');
  assert.deepEqual(sortie.illisibles, []);
  assert.ok(sortie.pages.includes(PAGE_DES_ARMES), 'la page des armes est refaite');
  assert.equal(corps(neuve), corps(db));
  for (const id of PAGES_DES_MATERIAUX) assert.equal(corps(neuve, id), corps(db, id), id);
  // les familles créées et renommées (décision R159), avec les sources de maîtrise d'arme (parts, liste écrite, familles proposées par la vue)
  for (const t of ['arme_famille', 'arme', 'arme_degats', 'arme_prerequis', 'materiau_arme', 'amelioration_equipement', 'ressource', 'v_page_entite',
    'maitrise_arme_part', 'maitrise_arme_part_liste', 'v_maitrise_arme_part_famille', 'capacite_nm_gagne', 'classe_maitrise_arme']) {
    assert.deepEqual(neuve.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all(), db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all(), t);
  }
  neuve.close();
});

test('R194 : une arme a toujours au moins 1 cran propre — création et modification refusées à « 0 seul cran » et pour un delta qui mène à 0 (API v1 comprise, 400), acceptées à 1 ; au rejeu, en conflit', () => {
  const base = ligne("SELECT valeur FROM constante_equipement WHERE id = 'arme.solidite_base'").valeur;
  const vers = (n) => `${n - base} cran${Math.abs(n - base) > 1 ? 's' : ''} de solidité`; // un delta qui mène à n crans propres
  const arme = armeDeLaPage();
  const modifier = (effet) => enregistrer([{ op: 'modifier', table: 'arme', cle: { id: arme.id }, valeurs: { effet } }]);
  for (const effet of ['Dégâts taille, 0 seul cran de solidité', `Dégâts taille, ${vers(0)}`]) {
    const r = modifier(effet);
    assert.equal(r.statut, 400, `${effet} : ${JSON.stringify(r.corps)}`);
    assert.match(r.corps.erreur, /au moins 1 cran propre \(décision R194\)/);
  }
  assert.equal(ligne('SELECT effet FROM arme WHERE id = ?', arme.id).effet, arme.effet, 'rien n’est écrit');
  const v1 = appel('PATCH', `/api/v1/armes/${encodeURIComponent(arme.id)}/`, { effet: 'Dégâts taille, 0 seul cran de solidité' });
  assert.equal(v1.statut, 400, JSON.stringify(v1.corps));
  // à 1 cran : accepté (le delta de « -1 cran » sur la base de 2, ou « 1 seul cran »)
  for (const effet of [`Dégâts taille, ${vers(1)}`, 'Dégâts taille, 1 seul cran de solidité']) assert.equal(modifier(effet).statut, 200, effet);
  const famille = arme.famille_id;
  const creer = (nom, effet) => enregistrer([{ op: 'creer', entite: 'arme', valeurs: { famille_id: famille, nom: nomLibre(famille, nom), competence_brut: 'Arme Légère', type_id: 'dague', effet, depart_possible: '0' } }]);
  assert.equal(creer('Lame sans cran', 'Dégâts estoc, 0 seul cran de solidité').statut, 400);
  assert.equal(creer('Lame d’un cran', 'Dégâts estoc, 1 seul cran de solidité').statut, 200);

  // rejeu : un lot noté avant (le service l'aurait refusé depuis) qui met une arme à 0 est en conflit, rien n'en est écrit
  const neuve = vivante();
  try {
    const cible = neuve.prepare('SELECT * FROM arme WHERE id = ?').get(arme.id);
    const effet = 'Dégâts taille, 0 seul cran de solidité';
    const journal = { format: 'maverick-edition/1', lots: [{ id: 'essai-r194', fait_le: '2026-11-07T12:00:00Z', page_id: 'ressources/armes/', resume: 'Arme à 0 cran', modifications: [
      { rang: 1, table: 'arme', cle: { id: arme.id }, operation: 'modifier', avant: { effet: cible.effet, solidite_fixee: cible.solidite_fixee }, apres: { effet, solidite_fixee: 0 } },
    ] }] };
    neuve.exec('PRAGMA foreign_keys = OFF');
    neuve.exec('BEGIN');
    chargerJournal(neuve, journal);
    const bilan = rejouerLeJournal(neuve);
    neuve.exec('COMMIT');
    assert.equal(bilan.conflits, 1, JSON.stringify(bilan));
    assert.equal(neuve.prepare('SELECT effet FROM arme WHERE id = ?').get(arme.id).effet, cible.effet);
    assert.match(neuve.prepare("SELECT detail FROM modification WHERE lot_id = 'essai-r194'").get()?.detail ?? '', /R194/);
  } finally {
    neuve.close();
  }
});

test('R194, aujourd’hui : chaque arme de la base a au moins 1 cran propre (sans plancher)', () => {
  const base = ligne("SELECT valeur FROM constante_equipement WHERE id = 'arme.solidite_base'").valeur;
  const sous = lignes('SELECT id, solidite_fixee, solidite_delta FROM arme').filter((a) => (a.solidite_fixee ?? base + (a.solidite_delta ?? 0)) < 1);
  assert.deepEqual(sous, []);
});
