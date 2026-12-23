// Migration data/migrations/0111-relecture-des-regles-contre-les-decisions.sql (registre 0111-relecture-des-regles-contre-les-decisions.json,
// `textes` : une entrée par remplacement, avec sa correction C1 à C25 du cahier de game-design et sa décision ; `titres`, `alias`, `mots_cles_crees`,
// `constantes`) : les pages des Règles relues contre les décisions (R224 à R227 et celles qu'elles appliquent) et la réponse G43 ; R224 (1) : les copies
// de source sont corrigées là où elles contredisent une décision ; R225 : la santé du Potentiel Illimité, contrôlée par v_personnage_controle.
// Lecture seule de la base construite, sauf le test de R225, qui écrit ses fiches dans une copie.
// Ces textes (corps et résumés des pages du guide) sont modifiables sur le site de dev, source de ce qu'il modifie : ce que la 0111 a écrit se lit
// dans l'état de la migration (baseDImport({ garder: lotsAvant('0111') }), skill tests-conventions) ; aucun texte courant n'est figé. Les tests portent
// sur ce que la migration garantit : chaque fragment en place, les libellés de liens égaux au titre de la page visée, les balises canoniques, plus de
// numéro de décision dans les deux pages, l'AP et l'AM écrits égaux à ceux de la table armure.
//   node --test test/db-0111-relecture-des-regles.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexDesAdresses, pageDeLAdresse } from '../src/lib/adresses-db.mjs';
import { adresseDuGuide } from '../src/lib/livres.mjs';
import { lireUnMotCle, motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { baseDImport, lotsAvant } from './aide-base-d-import.mjs';
import { idDuMotCleNomme } from './aide-mots-cles.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

const NOM = '0111-relecture-des-regles-contre-les-decisions';
// Le registre et le SQL sortent avec les migrations mixtes, et les tests qui comparent l'import à ses remplacements (du texte de règle) avec eux
// (RETIRES_AVEC_LES_MIXTES) ; les tests des mots-clés n'en lisent que des ids, libellés, adresses et pages, gardés dans
// test/fixtures/registres-sortis.json (aide-registres-sortis.mjs).
const registre = registreDeMigration(NOM);
const apresLa0111 = () => baseDImport({ garder: lotsAvant('0111') });
/** Le mot-clé de chaque id et la page où mène son adresse, dans `db`. */
function cibles(db) {
  const index = indexDesAdresses(db, { exemples: true });
  return new Map(motsClesDeLaBase(db).map((m) => [m.id, { ...m, page: m.url ? pageDeLAdresse(index, m.url) : null }]));
}
// Le registre de la 0111 nomme un mot-clé par son id texte d'alors, que ses balises citent ; depuis la migration 0113, l'id est un entier figé (le
// registre de la 0113 fait le pont : idDuMotCleNomme) et les balises citent la clé (avecLesClesDe).
const motCleNomme = (mc, ancienId) => mc.get(idDuMotCleNomme(ancienId));

test('R224 (2) : le mot-clé créé par la 0111 mène à sa page, porte son titre, sans définition, verrouillé comme tout mot-clé à adresse (0110)', () => {
  const imp = apresLa0111();
  const mc = cibles(imp);
  assert.ok(registre.mots_cles_crees.length > 0);
  for (const c of registre.mots_cles_crees) {
    const m = motCleNomme(mc, c.id);
    assert.ok(m, c.id);
    assert.equal(m.page, c.page, `${c.id} : son adresse mène à ${c.page}`);
    assert.equal(m.libelle, imp.prepare('SELECT titre FROM page WHERE id = ?').get(c.page).titre, `${c.id} : libellé = titre de la page`);
    // la définition se lit sur l'élément du mot-clé (migration 0136 : ici, sa page)
    assert.deepEqual([m.description, m.verrou], [null, 1], c.id);
    // une seule adresse mène à la page (sinon un lien saisi vers elle serait ambigu : lib/mots-cles-liens.mjs#motsClesDeLAdresse)
    assert.deepEqual([...mc.values()].filter((x) => x.page === c.page).map((x) => x.id), [idDuMotCleNomme(c.id)]);
  }
});

test('R228 : le mot-clé mode-super mène à la page du Mode Super, à l’adresse que le site lui donne (lib/livres.mjs#adresseDuGuide), verrouillé comme tout mot-clé à adresse', () => {
  const imp = apresLa0111();
  const mc = cibles(imp);
  assert.ok(registre.mots_cles.length > 0);
  for (const m of registre.mots_cles) {
    assert.equal(m.decision, 'R228');
    // l'adresse se lit sur l'élément du mot-clé (migration 0136)
    const ligne = lireUnMotCle(imp, idDuMotCleNomme(m.id));
    assert.ok(ligne, m.id);
    assert.equal(ligne.url, `/${adresseDuGuide(m.page)}`, `${m.id} : l'adresse de ${m.page}`);
    assert.equal(ligne.verrou, 1, `${m.id} : un mot-clé à adresse est verrouillé (0110)`);
    assert.equal(motCleNomme(mc, m.id).page, m.page, `${m.id} : son adresse mène à ${m.page}`);
    assert.deepEqual([...mc.values()].filter((x) => x.page === m.page).map((x) => x.id), [idDuMotCleNomme(m.id)], 'une seule adresse mène à la page');
  }
});
