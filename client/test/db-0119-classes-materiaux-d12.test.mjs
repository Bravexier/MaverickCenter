// Migration data/migrations/0119-classes-materiaux-d12.sql (lot 3 de la mise à jour de Décembre) : classes (R238), effets secondaires des matériaux
// d'armes (R241), limite D12 des montées de dé (R252), coquilles des onglets de classe (R10).
// Le site de dev est la source de ce qu'il modifie : les valeurs précises (ordre, catégorie, textes, effets) se lisent à l'import
// (test/aide-base-d-import.mjs), où une cellule que la migration a réécrite garde sa valeur ; l'état courant ne porte que des invariants (la vue sans
// classe_imposee, les colonnes d'un matériau relues de son effet). Les ids et les textes viennent du registre de la migration (0119-…json), jamais d'un nom.
//   node --test test/db-0119-classes-materiaux-d12.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyserEffetDeMateriau } from '../src/lib/arme-champs.mjs';
import { MOT_CLE_DE_CATEGORIE, decouperMaitriseArme } from '../src/lib/classe-champs.mjs';
import { corpsDeDon, resumeDeDon } from '../src/lib/corps-classes.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { sourcesDeLaClasse, sourcesDuDon, famillesDuLecteur } from '../serveur/edition-maitrises.mjs';
import { baseDImport } from './aide-base-d-import.mjs';
import { idDuMotCleNomme } from './aide-mots-cles.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

const NOM = '0119-classes-materiaux-d12';
// Le registre et le SQL sortent avec les migrations mixtes, et les tests qui les comparent à l'import avec eux (RETIRES_AVEC_LES_MIXTES) ; les tests
// d'invariants ne lisent du registre que les classes nouvelles (ids), gardées dans test/fixtures/registres-sortis.json (aide-registres-sortis.mjs).
const REGISTRE = registreDeMigration(NOM);
const db = ouvrirBase({ sansExemples: false });
const imp = () => baseDImport();
const NOUVELLES = Object.keys(REGISTRE.classes.nouvelles);
const tri = (lignes) => lignes.map((l) => JSON.stringify(Object.fromEntries(Object.keys(l).sort().map((k) => [k, l[k]])))).sort();

test('R238 (1) : Boxeur et Porte-étendard, « Classe Physique Corps à Corps », en fin de colonne ; l’ordre relatif des autres classes est gardé', () => {
  const b = imp();
  const classes = b.prepare('SELECT id, categorie_id, ordre FROM classe ORDER BY ordre').all();
  assert.equal(classes.length, 41);
  const cac = classes.filter((c) => c.categorie_id === 'classe-physique-corps-a-corps').map((c) => c.id);
  assert.deepEqual(cac.slice(-2), NOUVELLES, 'les deux nouvelles classes, dans l’ordre du registre, en fin de colonne');
  for (const id of NOUVELLES) assert.equal(classes.find((c) => c.id === id).ordre, REGISTRE.classes.nouvelles[id].ordre);
  // les ordres se suivent de 1 à 41 ; la colonne « corps à corps » se termine avant la suivante (le Parleur mis à part, qui garde sa place : R238 (3))
  assert.deepEqual(classes.map((c) => c.ordre), Array.from({ length: 41 }, (_, i) => i + 1));
  const finCac = Math.max(...classes.filter((c) => c.categorie_id === 'classe-physique-corps-a-corps').map((c) => c.ordre));
  assert.ok(classes.filter((c) => c.ordre > finCac).every((c) => c.categorie_id !== 'classe-physique-corps-a-corps'));
  // ouvertes aux 27 races de la base (MAJ-R7), colonnes 40 et 41 de la matrice
  const races = b.prepare('SELECT id FROM race').all().map((r) => r.id);
  NOUVELLES.forEach((id, i) => {
    const l = b.prepare('SELECT race_id, ordre, accessible, valeur_brut FROM race_classe WHERE classe_id = ?').all(id);
    assert.deepEqual(l.map((x) => x.race_id).sort(), [...races].sort(), id);
    assert.ok(l.every((x) => x.accessible === 1 && x.valeur_brut === '1' && x.ordre === 40 + i), id);
  });
  // les pages de race comptent les deux colonnes (« Classes accessibles » : « Nombre : N sur 41. »)
  for (const r of races) {
    const corps = b.prepare('SELECT corps_md FROM page WHERE id = ?').get(r).corps_md;
    const n = b.prepare('SELECT count(*) AS n FROM race_classe WHERE race_id = ? AND accessible = 1').get(r).n;
    assert.ok(corps.includes(`Nombre : ${n} sur 41.`), r);
  }
});

test('R238 (1) : spécialités, dons, fiches de dons et sources de maîtrise des deux classes suivent leurs tables (à l’import)', () => {
  const b = imp();
  const familles = famillesDuLecteur(b);
  const tag = (page) => b.prepare('SELECT tag_id FROM page_tag WHERE page_id = ? ORDER BY ordre').all(page).map((r) => r.tag_id);
  const [motCleClasse, motCleCac, motCleDon] = ['classe', MOT_CLE_DE_CATEGORIE['classe-physique-corps-a-corps'], 'capacite-de-classe'].map(idDuMotCleNomme);
  for (const id of NOUVELLES) {
    const attendu = REGISTRE.classes.nouvelles[id];
    assert.deepEqual(tag(id), [motCleClasse, motCleCac], id);
    assert.deepEqual(b.prepare('SELECT id FROM specialite WHERE classe_id = ? ORDER BY rang').all(id).map((r) => r.id), attendu.specialites);
    const dons = b.prepare('SELECT * FROM capacite WHERE classe_id = ?').all(id);
    assert.deepEqual(dons.map((d) => d.id).sort(), [...attendu.dons].sort());
    for (const d of dons) {
      const p = b.prepare('SELECT corps_md, resume FROM page WHERE id = ?').get(d.id);
      assert.equal(p.corps_md, corpsDeDon(d), d.id);
      assert.equal(p.resume, resumeDeDon(d), d.id);
      assert.deepEqual(tag(d.id), [motCleDon], d.id);
      assert.ok(b.prepare("SELECT 1 FROM page_entite WHERE entite_table = 'capacite' AND entite_id = ? AND page_id = ?").get(d.id, d.id), d.id);
    }
    const lignes = b.prepare('SELECT rang, brut, forme, nombre, arme, arme_cle, categorie, sauf, sauf_cle FROM classe_maitrise_arme WHERE classe_id = ? ORDER BY rang').all(id);
    assert.deepEqual(tri(lignes), tri(decouperMaitriseArme(b.prepare('SELECT maitrise_arme AS m FROM classe WHERE id = ?').get(id).m)), id);
    const voulues = sourcesDeLaClasse(id, lignes, familles);
    for (const d of dons) { const s = sourcesDuDon(d.id, d.effet, familles); voulues.parts.push(...s.parts); voulues.options.push(...s.options); }
    const ids = [...new Set(voulues.parts.map((p) => p.source_id))];
    const enBase = (table) => b.prepare(`SELECT * FROM ${table} WHERE source_id IN (${ids.map(() => '?').join(', ')})`).all(...ids);
    assert.deepEqual(tri(enBase('maitrise_arme_part')), tri(voulues.parts), `${id} : parts`);
    assert.deepEqual(tri(enBase('maitrise_arme_part_famille')), tri(voulues.options), `${id} : options`);
  }
});

test('R241 (1), état courant : les colonnes de chaque matériau d’arme sont celles que le site relit dans son effet', () => {
  for (const l of db.prepare('SELECT * FROM materiau_arme').all()) {
    const lu = analyserEffetDeMateriau(l.effet_brut);
    assert.deepEqual([l.bonus_degats, l.cran_solidite, l.effet_secondaire], [lu.bonus_degats, lu.cran_solidite, lu.effet_secondaire], l.ressource_id);
  }
});
