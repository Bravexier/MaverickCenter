// Relations d'une race avec les autres peuples (lib/race-relations.mjs) : sens tranché par le propriétaire (R12 : la case (ligne A, colonne B) dit comment A
// voit B), listes par niveau, et la règle de regroupement demandée : on ne regroupe jamais deux peuples dont les relations diffèrent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { chargerRaces } from '../src/lib/races-db.mjs';
import { nomCourtDePeuple, relationsDeRace, tonalite } from '../src/lib/race-relations.mjs';
import { races } from '../src/scripts/edition/races.mjs';
import { el, fauxDocument } from './aide-faux-dom.mjs';

const ECHELLE = [
  { id: 'meme-peuple', libelle: 'Même peuple', ordre: 1 },
  { id: 'alliee', libelle: 'Alliée', ordre: 2 },
  { id: 'neutre', libelle: 'Neutre', ordre: 5 },
  { id: 'ennemie', libelle: 'Ennemie', ordre: 8 },
];
// Race A : deux peuples (A1, A2) ; race B : deux peuples (B1, B2) ; race C : un peuple (C1).
const PEUPLES = [
  { id: 'a1', nom: 'Aa Un', ordre: 1, raceId: 'races/a' },
  { id: 'a2', nom: 'Aa Deux', ordre: 2, raceId: 'races/a' },
  { id: 'b1', nom: 'Bb Nord', ordre: 3, raceId: 'races/b' },
  { id: 'b2', nom: 'Bb Sud', ordre: 4, raceId: 'races/b' },
  { id: 'c1', nom: 'Cc', ordre: 5, raceId: 'races/c' },
];
// Matrice : ligne = qui voit, colonne = qui est vu (même convention que relation_peuple).
function donnees(matrice) {
  const regards = [];
  for (const [voit, ligne] of Object.entries(matrice)) for (const [vu, e] of Object.entries(ligne)) regards.push({ peupleId: voit, vuPeupleId: vu, echelleId: e });
  return { peuples: PEUPLES, regards, echelle: ECHELLE };
}
const tout = (base, surcharge = {}) => {
  const m = {};
  for (const a of PEUPLES) {
    m[a.id] = {};
    for (const b of PEUPLES) m[a.id][b.id] = a.id === b.id ? 'meme-peuple' : base;
  }
  for (const [k, v] of Object.entries(surcharge)) {
    const [voit, vu] = k.split('>');
    m[voit][vu] = v;
  }
  return m;
};
const libelles = (bloc) => bloc.niveaux.map((n) => n.echelle.id);
const cibles = (bloc, niveau) =>
  bloc.niveaux.find((n) => n.echelle.id === niveau)?.cibles.map((c) => (c.toute ? c.raceId : c.peuples.map((p) => p.id).join('+'))) ?? [];

test('sens R12 : « voit » lit la ligne du peuple, « vu » sa colonne', () => {
  const r = relationsDeRace(donnees(tout('neutre', { 'a1>c1': 'alliee', 'a2>c1': 'alliee', 'c1>a1': 'ennemie', 'c1>a2': 'ennemie' })), 'races/a');
  assert.deepEqual(cibles(r.voit[0], 'alliee'), ['races/c']);
  assert.deepEqual(cibles(r.vu[0], 'ennemie'), ['races/c']);
  assert.deepEqual(cibles(r.vu[0], 'alliee'), []);
});

test('les peuples de la race au regard identique forment un seul bloc ; ceux qui diffèrent ne sont jamais regroupés', () => {
  const pareil = relationsDeRace(donnees(tout('neutre')), 'races/a');
  assert.equal(pareil.voit.length, 1);
  assert.equal(pareil.voit[0].tous, true);
  assert.deepEqual(pareil.voit[0].peuples.map((p) => p.id), ['a1', 'a2']);
  const different = relationsDeRace(donnees(tout('neutre', { 'a1>c1': 'ennemie' })), 'races/a');
  assert.equal(different.voit.length, 2, 'A1 et A2 diffèrent sur C1 : deux blocs');
  assert.deepEqual(different.voit.map((b) => b.peuples.map((p) => p.id)), [['a1'], ['a2']]);
  assert.ok(different.voit.every((b) => !b.tous));
  assert.equal(different.vu.length, 1, 'les autres les voient pareil : un bloc pour « vu »');
});

test('une race dont tous les peuples sont au même niveau est citée une fois ; sinon chaque peuple l’est à son propre niveau', () => {
  const r = relationsDeRace(donnees(tout('neutre', { 'a1>b2': 'ennemie', 'a2>b2': 'ennemie' })), 'races/a');
  assert.deepEqual(cibles(r.voit[0], 'neutre'), ['b1', 'races/c']);
  assert.deepEqual(cibles(r.voit[0], 'ennemie'), ['b2']);
  const entiere = relationsDeRace(donnees(tout('neutre')), 'races/a');
  assert.deepEqual(cibles(entiere.voit[0], 'neutre'), ['races/b', 'races/c']);
});

test('niveaux rangés du plus favorable au plus défavorable ; la race elle-même n’est pas dans ses listes', () => {
  const r = relationsDeRace(donnees(tout('neutre', { 'a1>b1': 'ennemie', 'a2>b1': 'ennemie', 'a1>c1': 'alliee', 'a2>c1': 'alliee' })), 'races/a');
  assert.deepEqual(libelles(r.voit[0]), ['alliee', 'neutre', 'ennemie']);
  const ids = r.voit[0].niveaux.flatMap((n) => n.cibles.flatMap((c) => c.peuples.map((p) => p.id)));
  assert.ok(!ids.includes('a1') && !ids.includes('a2'));
  assert.equal(ids.length, 3);
});

test('relations entre les peuples de la race : une matrice (ligne = qui voit), sans la diagonale', () => {
  const r = relationsDeRace(donnees(tout('neutre', { 'a1>a2': 'ennemie', 'a2>a1': 'alliee' })), 'races/a');
  assert.equal(r.interne.cases.get('a1').get('a2').id, 'ennemie');
  assert.equal(r.interne.cases.get('a2').get('a1').id, 'alliee');
  assert.equal(r.interne.cases.get('a1').has('a1'), false);
  assert.equal(relationsDeRace(donnees(tout('neutre')), 'races/c').interne, null, 'un seul peuple : pas de matrice');
});

test('race absente de la matrice : aucune relation', () => {
  assert.deepEqual(relationsDeRace(donnees(tout('neutre')), 'races/z'), { peuples: [], voit: [], vu: [], interne: null });
});

test('tonalité autour de « Neutre » ; nom court d’un peuple dans sa race', () => {
  assert.equal(tonalite({ ordre: 2 }, 5), 'amitie');
  assert.equal(tonalite({ ordre: 5 }, 5), 'neutre');
  assert.equal(tonalite({ ordre: 8 }, 5), 'animosite');
  assert.equal(nomCourtDePeuple('Humain Central', 'Humain'), 'Central');
  assert.equal(nomCourtDePeuple('Elfe Argenté Barrage argenté', 'Elfe argenté'), 'Barrage argenté');
  assert.equal(nomCourtDePeuple("Drassah'thac Nord", "Drassah'thac"), 'Nord');
  assert.equal(nomCourtDePeuple('Majin', 'Majin'), 'Majin', 'rien ne reste : nom entier');
  assert.equal(nomCourtDePeuple('Autre Chose', 'Humain'), 'Autre Chose');
});

// Données réelles (matrice « Relation entre les races » de la base). Le site de dev est la source des peuples et des relations qu'il modifie (décision du
// propriétaire) : la matrice de l'import se lit dans historique_modification (lib/historique-site.mjs), l'état courant est contrôlé par sa cohérence.
const db = ouvrirBase({ sansExemples: false });
const { relations } = chargerRaces(db);
const historique = historiqueSite(db);
const peuplesDeRace = (raceId) => new Set([...historique.lignesDImport('peuple'), ...relations.peuples.map((p) => ({ id: p.id, race_id: p.raceId }))]
  .filter((p) => p.race_id === raceId).map((p) => p.id));
/** Ni les peuples d'une race ni une case où l'un d'eux voit ou est vu n'ont été touchés par le site : ses exemples de l'import valent encore. */
const relationsIntactes = (raceId) => {
  const siens = peuplesDeRace(raceId);
  return ![...siens].some((id) => historique.touchee('peuple', { id }))
    && !historique.lignesTouchees('relation_peuple').some((c) => siens.has(c.ligne_peuple_id) || siens.has(c.colonne_peuple_id));
};

test('base : 69 peuples, 69 x 69 regards, 24 races présentes à l’import ; chaque peuple se voit « Même peuple » ; une race sans peuple (Anansi, Farfadet, Goleois) n’a pas de relations', () => {
  // à l'import
  const peuplesImport = historique.lignesDImport('peuple');
  assert.equal(peuplesImport.length, 69);
  assert.equal(historique.effectifDImport('relation_peuple'), 69 * 69);
  const racesImport = new Set(peuplesImport.map((p) => p.race_id));
  assert.equal(racesImport.size, 24);
  for (const slug of ['anansi', 'farfadet', 'goleois']) assert.ok(!racesImport.has(`races/${slug}`), slug);
  // aujourd'hui : chaque regard vise deux peuples existants, chaque peuple a sa case « Même peuple », une race sans peuple n'a pas de relations
  assert.equal(relations.peuples.length, db.prepare('SELECT count(*) AS n FROM peuple').get().n);
  const ids = new Set(relations.peuples.map((p) => p.id));
  for (const r of relations.regards) assert.ok(ids.has(r.peupleId) && ids.has(r.vuPeupleId), `${r.peupleId} → ${r.vuPeupleId}`);
  const diagonale = new Map(relations.regards.filter((r) => r.peupleId === r.vuPeupleId).map((r) => [r.peupleId, r.echelleId]));
  for (const p of relations.peuples) assert.equal(diagonale.get(p.id), 'meme-peuple', `${p.nom} : case « Même peuple »`);
  const avecPeuple = new Set(relations.peuples.map((p) => p.raceId));
  for (const { id } of db.prepare('SELECT id FROM race').all()) {
    if (!avecPeuple.has(id)) assert.equal(relationsDeRace(relations, id).peuples.length, 0, id);
  }
});

test('Elfe noir : Charbon et Salé ne voient pas les autres pareil, ils ne sont pas regroupés ; Charbon voit Salé « Ennemie », Salé voit Charbon « Haine »', (t) => {
  if (!relationsIntactes('races/elfe-noir')) return t.skip('relations de l’Elfe noir modifiées depuis le site');
  const r = relationsDeRace(relations, 'races/elfe-noir');
  assert.deepEqual(r.peuples.map((p) => p.nom), ['Elfe Noir Charbon', 'Elfe Noir Salé']);
  assert.deepEqual(r.voit.map((b) => b.peuples.map((p) => p.nom)), [['Elfe Noir Charbon'], ['Elfe Noir Salé']]);
  const charbon = r.peuples[0].id;
  const sale = r.peuples[1].id;
  assert.equal(r.interne.cases.get(charbon).get(sale).libelle, 'Ennemie');
  assert.equal(r.interne.cases.get(sale).get(charbon).libelle, 'Haine');
});

test('Mort-vivant (R12) : il évite 62 peuples, tous les autres le voient « Neutre » (sauf un allié)', (t) => {
  if (!relationsIntactes('races/mort-vivant')) return t.skip('relations du Mort-vivant modifiées depuis le site');
  const r = relationsDeRace(relations, 'races/mort-vivant');
  const compte = (bloc, niveau) => bloc.niveaux.find((n) => n.echelle.id === niveau)?.cibles.reduce((t, c) => t + c.peuples.length, 0) ?? 0;
  assert.equal(compte(r.voit[0], 'evitee'), 62);
  assert.equal(compte(r.vu[0], 'neutre'), 67);
});

test('toute relation est citée une fois par bloc : un bloc cite exactement les peuples des autres races avec qui la case existe (tous à l’import)', () => {
  const cases = new Set(relations.regards.map((r) => `${r.peupleId}|${r.vuPeupleId}`));
  for (const raceId of new Set(relations.peuples.map((p) => p.raceId))) {
    const r = relationsDeRace(relations, raceId);
    const autres = relations.peuples.filter((p) => p.raceId !== raceId).map((p) => p.id);
    for (const [sens, blocs] of [['voit', r.voit], ['vu', r.vu]]) {
      for (const bloc of blocs) {
        const vus = bloc.niveaux.flatMap((n) => n.cibles.flatMap((c) => c.peuples.map((p) => p.id)));
        assert.equal(new Set(vus).size, vus.length, `${raceId} : un peuple cité deux fois`);
        const ref = bloc.peuples[0].id;
        const attendus = autres.filter((a) => cases.has(sens === 'voit' ? `${ref}|${a}` : `${a}|${ref}`));
        assert.deepEqual([...vus].sort(), attendus.sort(), `${raceId} (${sens})`);
      }
    }
  }
  // à l'import, la matrice est complète : chaque bloc couvre les 69 peuples moins ceux de la race
  const peuplesImport = historique.lignesDImport('peuple');
  const casesImport = new Set(historique.lignesDImport('relation_peuple').map((c) => `${c.ligne_peuple_id}|${c.colonne_peuple_id}`));
  for (const a of peuplesImport) for (const b of peuplesImport) assert.ok(casesImport.has(`${a.id}|${b.id}`), `${a.id} → ${b.id}`);
});

test('R489 : redessiné par l’éditeur, le tableau croisé garde sur chaque case le nom du peuple vu, comme la page construite ; en modification, un choix par case', async () => {
  const { peuples, regards, echelle } = donnees(tout('neutre', { 'a1>a2': 'ennemie' }));
  const section = el('section', { 'data-ed-relations': 'races/a' });
  globalThis.document = fauxDocument(section);
  globalThis.document.body.append(section);
  // l'éditeur ne reçoit pas le regard de A2 sur A1 : sa case est vide, mais nommée
  const ed = { base: '/', enEdition: true, listes: { magies: [] }, appel: async () => ({
    magiesInnees: { ids: [], source: 'matrice' }, bornes: [], races: [], relations: { peuples, echelle, regards: regards.filter((r) => !(r.peupleId === 'a2' && r.vuPeupleId === 'a1')) },
  }) };
  const cases = () => [.../<tbody>([\s\S]*?)<\/tbody>/.exec(section.innerHTML)[1].matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(([, attributs, contenu]) => [/data-label="([^"]*)"/.exec(attributs)?.[1], contenu.replace(/<[^>]+>/g, '')]);
  await races.surcouche(ed, [{ table: 'relation_peuple', cle: {} }]);
  assert.deepEqual(cases(), [[undefined, '—'], ['Aa Deux', 'Ennemie'], ['Aa Un', ''], [undefined, '—']]);
  const enLecture = section.innerHTML;
  await races.debut({ ...ed, enEdition: false });
  assert.equal(section.innerHTML, enLecture, 'repassée en lecture avant la réponse du service, la page n’ouvre rien');
  await races.debut(ed);
  assert.equal(/<tbody>([\s\S]*?)<\/tbody>/.exec(section.innerHTML)[1].match(/<select /g).length, 2, 'un choix par case, sauf celle d’un peuple sur lui-même');
});
