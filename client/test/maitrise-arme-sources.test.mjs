// Les sources de maîtrise d'arme en tables (migration 0076-refonte-maitrises-armes, décisions R148 à R151, R154 ; 0167 : une part a un `id`, sa règle d'options en
// colonnes, la liste écrite dans maitrise_arme_part_liste, les familles proposées par la vue v_maitrise_arme_part_famille) : le lecteur de lib/maitrise-arme.mjs
// (lireLigneDeClasse, lireDon, nmGagnesDuDon), rejoué sur toute la base, redonne exactement les lignes de maitrise_arme_part (hors `id`), les familles proposées
// que rend la vue, la liste écrite et capacite_nm_gagne (comme test/accessoire-champs.test.mjs pour accessoire_effet_cible) : un changement du lecteur ou d'un
// texte demande de réécrire ces lignes. Les règles que la base en tire sur les fiches : test/personnages-db.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { nmGagnesDuDon, regleDesOptions } from '../src/lib/maitrise-arme.mjs';
import { sourcesEtLecteur } from './aide-maitrise-arme.mjs';

const db = ouvrirBase({ sansExemples: false });
const q = (sql) => db.prepare(sql).all().map((l) => ({ ...l }));
const familles = q('SELECT id, nom, nom_lecture, maitrisable, categorie FROM arme_famille ORDER BY ordre');
const MAITRISABLES = new Set(familles.filter((f) => f.maitrisable).map((f) => f.id));
const SOURCE = "coalesce(m.capacite_id, m.classe_id || '#maitrise-arme:' || m.classe_rang)";

test('le lecteur rejoué sur toute la base redonne maitrise_arme_part, la liste écrite et les familles proposées de la vue (R148, R150, R151, 0167)', () => {
  const { tables, lecteur } = sourcesEtLecteur(db);
  assert.deepEqual(tables.parts, lecteur.parts);
  assert.deepEqual(tables.liste, lecteur.liste);
  assert.deepEqual(tables.options, lecteur.options, 'v_maitrise_arme_part_famille redonne les options lues, une à une');
  assert.ok(lecteur.parts.length > 0 && lecteur.options.length > 0);
});

test('chaque part à choisir a sa règle d’options, et elle seule ; une liste n’existe que pour la base `liste` ; jamais de « sauf » avec une liste (0167)', () => {
  for (const p of q('SELECT * FROM maitrise_arme_part')) {
    assert.equal(p.choix_base !== null, p.genre === 'choix', `${p.id} : une règle d'options pour une part à choisir, et pour elle seule`);
    const n = db.prepare('SELECT count(*) AS n FROM maitrise_arme_part_liste WHERE part_id = ?').get(p.id).n;
    if (p.choix_base !== 'liste') assert.equal(n, 0, `${p.id} : pas de liste hors de la base liste`);
    if (p.choix_base === 'liste') assert.equal(p.choix_sauf_arme_famille_id, null, `${p.id} : pas de « sauf » avec une liste`);
  }
});

test('regleDesOptions : la plus petite base qui contient les options et n’en laisse qu’une, sinon la liste (même règle que la migration 0167)', () => {
  const F = (id, categorie, maitrisable = 1) => ({ id, nom: id, nom_lecture: null, categorie, maitrisable });
  const fam = [F('e', 'contact'), F('d', 'contact'), F('h', 'contact'), F('p', 'contact'), F('a', 'distance'), F('b', 'distance'), F('m', null, 0)];
  assert.deepEqual(regleDesOptions(['e', 'd', 'h', 'p'], fam), { base: 'contact', sauf: null, liste: [] });
  assert.deepEqual(regleDesOptions(['e', 'h', 'p'], fam), { base: 'contact', sauf: 'd', liste: [] }, 'sauf une famille');
  assert.deepEqual(regleDesOptions(['a', 'b'], fam), { base: 'distance', sauf: null, liste: [] });
  assert.deepEqual(regleDesOptions(['e', 'd', 'h', 'p', 'a', 'b'], fam), { base: 'toutes', sauf: null, liste: [] }, 'monstres jamais proposée (R45)');
  assert.deepEqual(regleDesOptions(['e', 'd', 'h', 'a', 'b'], fam), { base: 'toutes', sauf: 'p', liste: [] });
  assert.deepEqual(regleDesOptions(['e', 'd'], fam), { base: 'liste', sauf: null, liste: ['e', 'd'] }, 'trop de familles écartées : la liste écrite');
  assert.deepEqual(regleDesOptions([], fam), { base: 'liste', sauf: null, liste: [] });
});

test('le lecteur rejoué sur toute la base redonne capacite_nm_gagne (R154) : les dons qui écrivent « Gagne N niveaux de maîtrise (NM) », et eux seuls', () => {
  const attendu = q('SELECT id, effet FROM capacite ORDER BY id').map((d) => ({ capacite_id: d.id, nm: nmGagnesDuDon(d.effet) })).filter((d) => d.nm > 0);
  assert.deepEqual(q('SELECT capacite_id, nm FROM capacite_nm_gagne ORDER BY capacite_id'), attendu);
});

test('invariants des parts : familles maîtrisables (jamais ARME DE MONSTRES, R45), options d’une part à choisir seulement, une part à choisir au plus par source', () => {
  for (const p of q(`SELECT m.*, ${SOURCE} AS source_id FROM maitrise_arme_part m`)) {
    if (p.genre === 'imposee') assert.ok(MAITRISABLES.has(p.arme_famille_id), `${p.source_id} : R45`);
    const n = db.prepare('SELECT count(*) AS n FROM v_maitrise_arme_part_famille WHERE part_id = ?').get(p.id).n;
    assert.equal(n > 0, p.genre === 'choix', `${p.source_id} ${p.rang} : des options pour une part à choisir, et pour elle seule`);
  }
  for (const o of q('SELECT * FROM v_maitrise_arme_part_famille')) assert.ok(MAITRISABLES.has(o.arme_famille_id), `part ${o.part_id} : R45`);
  for (const o of q('SELECT * FROM maitrise_arme_part_liste')) assert.ok(MAITRISABLES.has(o.arme_famille_id), `part ${o.part_id} : R45`);
  assert.deepEqual(q(`SELECT ${SOURCE} AS source_id FROM maitrise_arme_part m WHERE genre = 'choix' GROUP BY source_id HAVING count(*) > 1`), [],
    'une source a au plus une part à choisir : un choix de la fiche se range par (source, point)');
  // un don qui suit (R151) est d'une classe à une seule maîtrise au choix, sur laquelle il se règle
  for (const p of q("SELECT m.capacite_id AS source_id, k.classe_id FROM maitrise_arme_part m JOIN capacite k ON k.id = m.capacite_id WHERE m.genre = 'suit'")) {
    assert.equal(db.prepare("SELECT count(*) AS n FROM classe_maitrise_arme WHERE classe_id = ? AND forme = 'au_choix'").get(p.classe_id).n, 1, p.source_id);
  }
});
