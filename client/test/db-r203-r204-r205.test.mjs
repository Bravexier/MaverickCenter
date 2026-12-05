// Décisions R203, R204 et R205 du propriétaire (2026-11-07), appliquées à la base par les migrations data/migrations/0101-r203-plancher-du-critique,
// 0102-r204-description-de-calme et 0103-r205-etat-gel (registre 0103-r205-etat-gel.json). Lecture seule de la base construite.
//   - R203 : la plage de réussite critique ne descend jamais sous « 1 à 1 » : constante critique.plancher, borne basse du CHECK de la plage figée du
//     sort préparé (le calcul est épinglé dans le moteur : test/fiche-critique.test.mjs). regle_constante n'est écrite ni par lib/edition-modele.mjs ni
//     par le service : ses valeurs se lisent telles quelles.
//   - R204 : « Prouesse » est l'ancien nom de Calme ; la phrase du guide est la description de Calme. competence n'est écrite ni par
//     lib/edition-modele.mjs ni par le service : la valeur se lit telle quelle.
//   - R205 (3) : l'état s'appelle « Gel » dans les textes de règles modifiables. Ces textes sont modifiables sur le site de dev, source de ce qu'il
//     modifie : ce que la 0103 a écrit se lit dans l'état de la migration (baseDImport({ garder: lotsAvant('0103') }), skill tests-conventions), et
//     l'état courant ne garde que des invariants (monstre_defense dérive de ses rubriques).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { valeursDeLaCarte } from '../src/lib/monstre-champs.mjs';

const db = ouvrirBase({ sansExemples: false });
const constante = (id) => db.prepare('SELECT * FROM regle_constante WHERE id = ?').get(id);

test('R203 : critique.plancher = 1, de la décision R203, dans la page du plafond ; c’est la borne basse du CHECK de la plage figée du sort préparé', () => {
  const p = constante('critique.plancher');
  assert.deepEqual([p.valeur, p.unite, p.nature, p.page_id, p.source_ref], [1, '%', 'texte', 'guide/reussites-echecs-et-critiques', 'Décision R203 du propriétaire']);
  assert.equal(p.page_id, constante('critique.plafond').page_id, 'à côté du plafond');
  assert.ok(p.valeur <= constante('critique.base').valeur && constante('critique.base').valeur <= constante('critique.plafond').valeur);
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'personnage_sort'").get().sql;
  const [, min, max] = /prepare_critique BETWEEN (\d+) AND (\d+)/.exec(sql);
  assert.deepEqual([Number(min), Number(max)], [p.valeur, constante('critique.plafond').valeur]);
});

test('R204 : Calme a pour description la phrase de « Prouesse », son ancien nom ; les 30 compétences ont la leur ; la trace de l’écart reste', () => {
  assert.equal(db.prepare("SELECT description FROM competence WHERE id = 'calme'").get().description, 'Faire preuve de sang-froid dans les situations dangereuses.');
  assert.deepEqual({ ...db.prepare("SELECT count(*) AS n, count(NULLIF(trim(description), '')) AS d FROM competence").get() }, { n: 30, d: 30 });
  assert.ok(db.prepare("SELECT 1 FROM ecart_source WHERE id = 'competence:calme:nom:nom_different:fiche:guide'").get(), 'ecart_source gardé (provenance, R204)');
});

test('monstre_defense dérive des rubriques de sa carte (lib/monstre-champs.mjs#valeursDeLaCarte), sur la base courante comme le service la refait', () => {
  const rubriques = db.prepare('SELECT monstre_id, rang, rubrique, texte FROM monstre_rubrique ORDER BY monstre_id, rang').all();
  const parCarte = Map.groupBy(rubriques, (r) => r.monstre_id);
  const defense = db.prepare('SELECT sens, rang, cible, cible_cle FROM monstre_defense WHERE monstre_id = ?');
  const ligne = (d) => `${d.sens}|${d.rang}|${d.cible}|${d.cible_cle}`;
  const ecarts = [];
  for (const [carte, rs] of parCarte) {
    const attendu = valeursDeLaCarte(rs).defenses.map(ligne).sort();
    const reel = defense.all(carte).map(ligne).sort();
    if (JSON.stringify(attendu) !== JSON.stringify(reel)) ecarts.push(carte);
  }
  assert.deepEqual(ecarts, []);
  assert.equal(db.prepare('SELECT count(*) AS n FROM monstre_defense WHERE monstre_id NOT IN (SELECT monstre_id FROM monstre_rubrique)').get().n, 0);
});
