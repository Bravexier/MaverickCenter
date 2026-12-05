// Décision R231 du propriétaire (2026-11-08), appliquée par la migration data/migrations/0112-r231-attaquer-et-se-defendre.sql (registre
// 0112-r231-attaquer-et-se-defendre.json : `textes`, `mots_cles_crees`, `mots_cles_colores`, `renvois`). Lecture seule de la base construite.
//   - (1) guide/attaquer-et-se-defendre porte l'attaque, guide/attaque-et-defense la défense ; ids et adresses figés, l'ancien titre en alias, et
//     l'alias « Localisation des dégâts » passe à la page de l'attaque, qui porte le tableau ; les renvois des autres pages visent la page qui porte
//     maintenant le texte ; le mot-clé (verrouillé) de chaque page suit son titre.
//   - (4) les mots-clés de la fiche : chaque compétence de la table `competence` (Magie sous l'id magie-competence) et chaque caractéristique ont le
//     leur, de la couleur de leur caractéristique ; cinq notions ; aucun n'est verrouillé (R219 (5)).
// Les textes, titres, alias et mots-clés non verrouillés sont modifiables sur le site de dev, source de ce qu'il modifie : ce que la 0112 a écrit se lit
// dans l'état de la migration (baseDImport({ garder: lotsAvant('0112') }), skill tests-conventions), comparé au registre et aux tables, jamais à un
// texte écrit ici. `competence`, `caracteristique` et `magie.caracteristique_id` ne sont écrits ni par lib/edition-modele.mjs ni par le service.
// L'état courant ne garde que des invariants : les mots-clés verrouillés des deux pages y mènent.
//   node --test test/db-r231-attaquer-et-se-defendre.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { cheminDePage } from '../src/lib/metiers.mjs';
import { lireBalises } from '../src/lib/mots-cles-balises.mjs';
import { lireUnMotCle, motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { baseDImport, lotsAvant } from './aide-base-d-import.mjs';
import { idDuMotCleNomme } from './aide-mots-cles.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

const NOM = '0112-r231-attaquer-et-se-defendre';
// Le registre sort avec la migration mixte, et les tests qui comparent l'import à ses textes (du texte de règle) avec lui (RETIRES_AVEC_LES_MIXTES) ;
// les tests des compétences et des caractéristiques n'en lisent que les mots-clés (ids, libellés, couleurs), gardés dans
// test/fixtures/registres-sortis.json (aide-registres-sortis.mjs).
const registre = registreDeMigration(NOM);
const apresLa0112 = () => baseDImport({ garder: lotsAvant('0112') });
const ATTAQUE = 'guide/attaquer-et-se-defendre';
const DEFENSE = 'guide/attaque-et-defense';
const adresse = (pageId) => `/${cheminDePage(pageId)}`;
/** L'id du mot-clé d'une compétence (R231 (4) : Magie prend magie-competence, sinon l'importeur des magies poserait l'étiquette « magie »). */
const idDeCompetence = (id) => (id === 'magie' ? 'magie-competence' : id);
/** Les ids des mots-clés que citent les balises d'un texte. */
const cites = (texte, markdown = false) => lireBalises(texte, { markdown }).map((b) => b.ref);
// libellé, adresse, définition et couleur d'un mot-clé se lisent sur son élément (page, sort ou repère : migration 0136)
const motCle = (db, ancienId) => lireUnMotCle(db, idDuMotCleNomme(ancienId)) ?? undefined;
/** Le mot-clé dont l'adresse est `url` (lue sur son élément), ou undefined. */
const motsClesLus = new WeakMap();
const motCleDeLAdresse = (db, url) => {
  if (!motsClesLus.has(db)) motsClesLus.set(db, motsClesDeLaBase(db, { elements: false }));
  return motsClesLus.get(db).find((m) => m.url === url);
};
const cleDe = (db, ancienId) => motCle(db, ancienId)?.cle;
const sansSynonyme = (db, m) => db.prepare('SELECT count(*) AS n FROM v_mot_cle_synonyme WHERE mot_cle_id = ?').get(m.id).n === 0;

test('R231 (4) : chaque compétence de la fiche a son mot-clé, de la couleur de sa caractéristique, sans adresse, abréviation ni verrou ; sa définition reprend sa phrase et cite sa caractéristique', () => {
  const db = apresLa0112();
  const competences = db.prepare('SELECT id, nom, caracteristique_id, description FROM competence ORDER BY ordre').all();
  assert.equal(competences.length, db.prepare('SELECT count(*) AS n FROM competence').get().n);
  assert.ok(competences.length > 0);
  const colores = new Map(registre.mots_cles_colores.map((m) => [m.id, m]));
  for (const c of competences) {
    const id = idDeCompetence(c.id);
    const m = motCle(db, id);
    assert.ok(m, `${c.id} : son mot-clé ${id}`);
    assert.equal(m.couleur, `caracteristique:${c.caracteristique_id}`, id);
    assert.equal(m.url, null, `${id} : sans adresse`);
    assert.ok(sansSynonyme(db, m), `${id} : sans abréviation`);
    assert.equal(m.verrou, 0, `${id} : R219 (5)`);
    if (colores.has(id)) {
      // Parade et Esquive existaient : id et définition gardés, seule la couleur change
      assert.equal(colores.get(id).couleur, m.couleur, id);
      assert.ok(!registre.mots_cles_crees.some((x) => x.id === id), id);
      continue;
    }
    assert.ok(registre.mots_cles_crees.some((x) => x.id === id && x.competence === c.id), `${id} : créé par la 0112`);
    assert.equal(m.cle, normalize(m.libelle));
    if (c.id !== 'magie') assert.equal(m.libelle, c.nom, id);
    else assert.equal(m.cle, id, 'la compétence Magie : un libellé distinct de l’étiquette « magie » des pages de magie');
    // la phrase de la compétence (le point final près, ajouté à une phrase qui n'en a pas), puis la balise de sa caractéristique, la dernière
    assert.ok(m.description.startsWith(c.description), `${id} : sa phrase`);
    assert.equal(cites(m.description).at(-1), cleDe(db, c.caracteristique_id), `${id} : sa caractéristique`);
  }
  // l'étiquette « magie » que tools/sheets/magies.py écrit sur les pages de magie n'a pas de mot-clé (un import ne pose qu'une écriture connue)
  assert.equal(db.prepare("SELECT count(*) AS n FROM mot_cle WHERE cle = 'magie'").get().n, 0);
});

test('R231 (4) : chaque caractéristique a son mot-clé, de sa couleur ; sa définition cite ses compétences et les magies innées qui lui donnent son +1', () => {
  const db = apresLa0112();
  const caracteristiques = db.prepare('SELECT id, nom FROM caracteristique ORDER BY ordre').all();
  assert.ok(caracteristiques.length > 0);
  for (const k of caracteristiques) {
    const m = motCle(db, k.id);
    assert.ok(m, k.id);
    assert.deepEqual([m.libelle, m.couleur, m.url, sansSynonyme(db, m), m.verrou], [k.nom, `caracteristique:${k.id}`, null, true, 0], k.id);
    assert.ok(registre.mots_cles_crees.some((x) => x.id === k.id && x.caracteristique === k.id), k.id);
    const refs = cites(m.description);
    const competences = db.prepare('SELECT id FROM competence WHERE caracteristique_id = ? ORDER BY ordre').all(k.id).map((c) => cleDe(db, idDeCompetence(c.id)));
    // le mot-clé de chaque magie innée de la caractéristique : celui qui mène à sa page (jamais `sang`, la barre)
    const magies = db.prepare('SELECT id FROM magie WHERE caracteristique_id = ? ORDER BY ordre').all(k.id)
      .map((r) => motCleDeLAdresse(db, `/${r.id}/`)?.cle).filter(Boolean);
    assert.ok(magies.length > 0, `${k.id} : une magie innée au moins`);
    assert.deepEqual(refs, [cleDe(db, 'caracteristiques'), ...competences, ...magies], k.id);
  }
});

test('aujourd’hui : les mots-clés verrouillés des deux pages y mènent toujours', () => {
  const db = ouvrirBase({ sansExemples: false });
  for (const id of [ATTAQUE, DEFENSE]) {
    const m = motCle(db, id.slice('guide/'.length));
    assert.deepEqual([m?.url, m?.verrou], [adresse(id), 1], id);
  }
});
