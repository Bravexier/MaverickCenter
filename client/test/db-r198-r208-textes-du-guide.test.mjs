// Décisions R198 à R208 du propriétaire (2026-11-07), appliquées aux TEXTES par la migration data/migrations/0104-r198-r208-textes-du-guide.sql
// (registre 0104-r198-r208-textes-du-guide.json, `textes` : une entrée par remplacement ; `mots_cles_crees`), puis par sa suite, la migration
// 0107-r198-r200-posture-et-mode-hyper.sql (R198 (6) dans le mot-clé posture, R200 (3) dans guide/la-magie-en-jeu ; même registre `textes`). Lecture
// seule de la base construite.
// Ces textes (corps des pages, définitions des mots-clés) sont modifiables sur le site de dev, source de ce qu'il modifie : ce que la 0104 a écrit se
// lit dans l'état de la migration (baseDImport({ garder: lotsAvant('0104') }), skill tests-conventions) ; aucun texte courant n'est figé.
// La migration 0112 (R231) réécrit ensuite les pages « Attaquer » et « Se défendre » en entier : un fragment de la 0104 qu'elle a remplacé se lit par
// son registre `textes` (son `avant` le contient, son `apres` est dans le texte ; test/aide-textes-reecrits.mjs), sans figer l'écriture de la 0112.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cheminDePage } from '../src/lib/metiers.mjs';
import { baseDImport, lotsAvant } from './aide-base-d-import.mjs';
import { idDuMotCleNomme, lireUnMotCle } from './aide-mots-cles.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

// Les registres de la 0104 et de la 0107 sortent avec les migrations mixtes, et les tests qui comparent l'import à leurs remplacements (du texte de
// règle) avec eux (RETIRES_AVEC_LES_MIXTES) ; le test des métiers ne lit que les mots-clés créés (ids, adresses, pages), gardés dans
// test/fixtures/registres-sortis.json (aide-registres-sortis.mjs).
const registre = registreDeMigration('0104-r198-r208-textes-du-guide');
const apresLa0104 = () => baseDImport({ garder: lotsAvant('0104') });
// Les registres nomment un mot-clé par son id texte d'alors ; depuis la migration 0113, son id est un entier figé, que donne la correspondance de la
// 0113 (ancien id texte -> id entier, jamais réécrite : sa référence, aide-mots-cles.mjs#idDuMotCleNomme).
const ID_ENTIER = { get: idDuMotCleNomme };

test('R199 (3) : plus aucune « attaque gratuite » dans les pages du guide ; le mot-clé attaque-gratuite garde son identifiant et renvoie à l’attaque d’opportunité, sans adresse', () => {
  const imp = apresLa0104();
  assert.deepEqual(imp.prepare("SELECT id FROM page WHERE id LIKE 'guide/%' AND corps_md LIKE '%attaque gratuite%'").all(), []);
  const m = lireUnMotCle(imp, ID_ENTIER.get('attaque-gratuite')); // adresse et définition : sur l'élément (migration 0136)
  assert.ok(m, 'identifiant figé : le mot-clé reste');
  // une seconde adresse vers la page des attaques d'opportunité rendrait ambigu un lien saisi vers elle (lib/mots-cles-liens.mjs#motsClesDeLAdresse)
  assert.equal(m.url, null);
  assert.match(m.description, /\{\{attaque-dopportunite(\|[^}]*)?\}\}/);
  // aucune balise ni étiquette ne l'employait
  assert.equal(imp.prepare('SELECT count(*) AS n FROM page_tag WHERE tag_id = ?').get(ID_ENTIER.get('attaque-gratuite')).n, 0);
  assert.equal(imp.prepare("SELECT count(*) AS n FROM page WHERE instr(corps_md, '{{attaque-gratuite') > 0").get().n, 0);
});

test('R207 : les mots-clés maroquinier et armurier mènent à leur métier, comme forgeron et couturier (lib/metiers.mjs#cheminDePage)', () => {
  const imp = apresLa0104();
  assert.deepEqual(registre.mots_cles_crees.map((m) => m.id).sort(), ['armurier', 'maroquinier']);
  for (const { id, page } of [...registre.mots_cles_crees, { id: 'forgeron', page: 'metiers/forgeron' }, { id: 'couturier', page: 'metiers/couturier' }]) {
    const m = lireUnMotCle(imp, ID_ENTIER.get(id)); // l'adresse : sur l'élément (migration 0136)
    assert.ok(m, id);
    assert.ok(imp.prepare('SELECT 1 FROM page WHERE id = ?').get(page), `${page} existe`);
    assert.equal(m.url, `/${cheminDePage(page)}`, id);
  }
  // R207 (9) : le « travailleur du cuir » est le Maroquinier, lié dans la page de l'équipement
  assert.ok(imp.prepare("SELECT corps_md FROM page WHERE id = 'guide/equipement-et-butin'").get().corps_md.includes('{{maroquinier|'));
});
