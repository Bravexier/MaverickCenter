// Migration 0160 : `page.donnees` est retirée, les clés de frontmatter en plus d'une page se calculent des tables (lib/pages-db.mjs#donneesDesPages) :
//   - une capacité : lib/dons-edition.mjs#donneesDeDon (classe, spécialité, niveau, nature, rang, ligne, type, choix exclusifs) ;
//   - une magie : nom_court (magie.nom), resiste_a et vulnerable_a (magie_resistance), incompatible_avec (la ligne « Magie non compatible » de la page, quand elle nomme des magies) ;
//   - une race : magies_innees, la liste de l'onglet si la race en a une, sinon la matrice de la fiche (R11, R31), dans l'ordre des magies.
// Aucune valeur précise de l'import n'est figée : le test vérifie la cohérence avec les tables, lues par id.
//   node --test test/pages-donnees-calculees.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { magiesInneesDeRace } from '../src/lib/corps-races.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { donneesDeDon } from '../src/lib/dons-edition.mjs';
import { donneesDesPages, emettrePage, lirePages } from '../src/lib/pages-db.mjs';

const db = ouvrirBase({ sansExemples: false });
const donnees = donneesDesPages(db);
const tous = (sql, ...p) => db.prepare(sql).all(...p);

test('capacité : le frontmatter est donneesDeDon des tables de sa classe, les clés dans l’ordre de l’importeur', () => {
  const dons = tous('SELECT * FROM capacite');
  assert.ok(dons.length > 0);
  const specialites = tous('SELECT * FROM specialite');
  const alternatives = new Map();
  for (const e of tous('SELECT capacite_id, autre_id FROM v_capacite_exclusive')) (alternatives.get(e.capacite_id) ?? alternatives.set(e.capacite_id, []).get(e.capacite_id)).push(e.autre_id);
  for (const d of dons) {
    const attendu = donneesDeDon(d, { specialites: specialites.filter((s) => s.classe_id === d.classe_id), donsDeLaClasse: dons.filter((x) => x.classe_id === d.classe_id), alternatives: alternatives.get(d.id) ?? [] });
    assert.deepEqual(donnees.get(d.id), attendu, d.id);
    assert.deepEqual(Object.keys(donnees.get(d.id)).slice(0, 1), ['classe'], d.id);
  }
});

test('magie : nom_court, résistances, vulnérabilités et incompatibilités viennent des tables, dans leur ordre', () => {
  for (const m of tous('SELECT id, nom FROM magie')) {
    const d = donnees.get(m.id);
    assert.equal(d.nom_court, m.nom, m.id);
    const cibles = (sens) => tous("SELECT g.nom FROM magie_resistance r JOIN magie g ON g.id = r.cible_magie_id WHERE r.magie_id = ? AND r.sens = ? AND r.cible_type = 'magie' ORDER BY r.rang", m.id, sens).map((x) => x.nom);
    assert.deepEqual(d.resiste_a, cibles('resistance'), m.id);
    assert.deepEqual(d.vulnerable_a, cibles('vulnerabilite'), m.id);
    // incompatible_avec : la ligne « Magie non compatible » du bloc « Données » de la page quand elle nomme des magies ; une phrase libre ou l'absence de ligne : pas de clé
    const ligne = tous('SELECT corps_md FROM page WHERE id = ?', m.id)[0].corps_md.split('\n').find((l) => l.startsWith('- **Magie non compatible** :'));
    const noms = ligne?.slice(ligne.indexOf(':') + 1).split(',').map((n) => n.trim()) ?? [];
    const connus = new Set(tous('SELECT nom FROM magie').map((x) => x.nom));
    if (noms.length && noms.every((n) => connus.has(n))) assert.deepEqual(d.incompatible_avec, noms, m.id);
    else assert.ok(!('incompatible_avec' in d), m.id);
  }
});

test('race : magies_innees est la liste de l’onglet si la race en a une, sinon la matrice (R11, R31) ; une race à onglet (le Nain) n’est jamais élargie à sa matrice', () => {
  const magie = tous('SELECT * FROM magie');
  let avecOnglet = 0;
  let sansOnglet = 0;
  for (const r of tous('SELECT id FROM race')) {
    const etat = { magie, race_magie: tous('SELECT * FROM race_magie WHERE race_id = ?', r.id), race_magie_onglet: tous('SELECT * FROM race_magie_onglet WHERE race_id = ?', r.id) };
    assert.deepEqual(donnees.get(r.id), { magies_innees: magiesInneesDeRace(etat) }, r.id);
    if (etat.race_magie_onglet.length) avecOnglet += 1; else sansOnglet += 1;
  }
  assert.ok(avecOnglet > 0 && sansOnglet > 0, 'les deux voies sont couvertes');
  // R11 : la liste d'onglet du Nain est la sienne, pas les magies accessibles de sa matrice
  const nain = donnees.get('races/nain');
  const onglet = tous("SELECT count(*) AS n FROM race_magie_onglet WHERE race_id = 'races/nain'")[0].n;
  const matrice = tous("SELECT count(*) AS n FROM race_magie WHERE race_id = 'races/nain' AND accessible = 1")[0].n;
  if (onglet > 0) assert.equal(nain.magies_innees.length, onglet, 'la liste de l’onglet, pas la matrice (' + matrice + ')');
});

test('une page sans clé en plus (le guide) n’en reçoit aucune ; lirePages et emettrePage écrivent les clés calculées', () => {
  const pages = lirePages(db);
  const guide = pages.find((p) => p.type === 'guide');
  assert.equal(guide.donnees, null);
  const race = pages.find((p) => p.type === 'races');
  assert.deepEqual(race.donnees, donnees.get(race.id));
  assert.match(emettrePage(race), /^magies_innees: \[/m);
  const magie = pages.find((p) => p.type === 'magies');
  const texte = emettrePage(magie).split('\n');
  assert.ok(texte.findIndex((l) => l.startsWith('nom_court:')) < texte.findIndex((l) => l.startsWith('summary:')) || !magie.resume, 'les clés des magies avant le résumé');
});
