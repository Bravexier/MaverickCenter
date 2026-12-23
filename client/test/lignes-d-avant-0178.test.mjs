// Migration 0178 (chantier 12 de la correction de la base, B5, B4, B11) : les lectures archivées des effets du Mode Hyper sont dans `mode_hyper_lecture`, `mode_hyper_effet` ne
// garde que les deux versions que le site de dev tient, le plafond de NPM est `magie.npm_plafond`, et `sort_type.libelle` n'est plus stockée (le libellé d'un type est celui de
// son mot-clé). Un lot, un journal ou une trace d'historique d'avant qui nomment une lecture archivée sur `mode_hyper_effet` sont lus sur `mode_hyper_lecture`
// (lib/lignes-d-avant-0178.mjs) : rejouables et annulables, jamais refusés (R291) ; les ressources REST gardent leurs adresses.
//   node --test test/lignes-d-avant-0178.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { ancienneEcritureDuMenage0144 } from '../serveur/edition.mjs';
import { detail, lister, trouver, vueDe } from '../serveur/ressources.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { ENTITES, TABLES } from '../src/lib/edition-modele.mjs';
import { historiqueSite, lireHistorique } from '../src/lib/historique-site.mjs';
import { operationDAujourdhui } from '../src/lib/lignes-d-avant-0154.mjs';
import { ecritureDAvant0178, estUneLectureArchivee, operationDAvant0178, VERSIONS_ARCHIVEES_0178 } from '../src/lib/lignes-d-avant-0178.mjs';
import { FORMAT_DU_LOT, lireUnLot } from '../src/lib/lot-de-changements.mjs';
import { textesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { capacitesDe, ressourceDe } from '../src/lib/ressources.mjs';
import { COLONNES_DE_CONTENU_RETIREES, TABLES_DE_CONTENU_RETIREES, TABLES_DE_REGLES } from '../src/lib/tables-de-la-base.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const ARCHIVEE = 'classeur_modes:general:1:bi';
const DUO = 'magie_masque:duo:magies/magie-du-sang+magies/magie-du-vide';
const ONGLET = 'onglet_magie:magies/magie-du-sang:mono';

test('une lecture archivée se reconnaît à son identifiant (version:cible) ; les deux versions que le site tient restent sur mode_hyper_effet', () => {
  assert.deepEqual([...VERSIONS_ARCHIVEES_0178], ['classeur_modes', 'magie_masque', 'fiche']);
  for (const id of [ARCHIVEE, DUO, 'fiche:general:3:mono_et_bi']) assert.equal(estUneLectureArchivee(id), true, id);
  for (const id of [ONGLET, 'onglet_race:races/humain', undefined, null, 7]) assert.equal(estUneLectureArchivee(id), false, String(id));
  const onglet = { table: 'mode_hyper_effet', cle: { id: ONGLET }, operation: 'modifier', avant: { effet: 'a' }, apres: { effet: 'b' } };
  assert.equal(operationDAvant0178(onglet), onglet, 'la même opération, sans copie');
  assert.equal(operationDAvant0178(null), null);
  const autre = { table: 'sort', cle: { id: 'x' }, operation: 'modifier' };
  assert.equal(operationDAvant0178(autre), autre);
});

test('une opération sur une lecture archivée passe sur mode_hyper_lecture, clé et valeurs inchangées (lot de la voie `table`, journal de la voie `table_nom`)', () => {
  const o = operationDAvant0178({ table: 'mode_hyper_effet', cle: { id: ARCHIVEE }, operation: 'modifier', avant: { effet: 'a' }, apres: { effet: 'b' }, rang: 2 });
  assert.deepEqual(o, { table: 'mode_hyper_lecture', cle: { id: ARCHIVEE }, operation: 'modifier', avant: { effet: 'a' }, apres: { effet: 'b' }, rang: 2 });
  // la clé absente de l'opération (une insertion) : l'identifiant se lit dans `apres`
  assert.equal(operationDAvant0178({ table_nom: 'mode_hyper_effet', cle: null, operation: 'inserer', avant: null, apres: { id: DUO } }).table_nom, 'mode_hyper_lecture');
  assert.equal(operationDAujourdhui({ table: 'mode_hyper_effet', cle: { id: DUO }, operation: 'modifier', avant: { effet: 'a' }, apres: { effet: 'b' } }).table, 'mode_hyper_lecture');
  const lot = lireUnLot(JSON.stringify({
    format: FORMAT_DU_LOT, titre: 't', nature: 'decision', decision: 'R5',
    operations: [
      { table: 'mode_hyper_effet', cle: { id: ARCHIVEE }, operation: 'modifier', avant: { effet: 'a' }, apres: { effet: 'b' } },
      { table: 'mode_hyper_effet', cle: { id: ONGLET }, operation: 'modifier', avant: { effet: 'a' }, apres: { effet: 'b' } },
    ],
  }));
  assert.deepEqual(lot.operations.map((x) => x.table), ['mode_hyper_lecture', 'mode_hyper_effet']);
});

test('une ligne du journal ou de l’historique (clé, avant et après en JSON) se lit de la même façon', () => {
  const m = { table_nom: 'mode_hyper_effet', cle: JSON.stringify({ id: ARCHIVEE }), operation: 'modifier', avant: JSON.stringify({ effet: 'a' }), apres: JSON.stringify({ effet: 'b' }), lot_id: 'L' };
  assert.deepEqual(ecritureDAvant0178(m), { ...m, table_nom: 'mode_hyper_lecture' });
  const onglet = { ...m, cle: JSON.stringify({ id: ONGLET }) };
  assert.equal(ecritureDAvant0178(onglet), onglet);
  assert.equal(ecritureDAvant0178({ ...m, table_nom: 'sort' }).table_nom, 'sort');
  assert.equal(ecritureDAvant0178({ ...m, cle: 'pas du json' }).table_nom, 'mode_hyper_effet', 'une clé illisible n’est jamais traduite au hasard');
});

test('historique : une trace d’avant la 0178 sur une lecture archivée est lue sur mode_hyper_lecture, la valeur d’import suit', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE mode_hyper_lecture (id TEXT PRIMARY KEY, effet TEXT);
    CREATE TABLE historique_modification (lot_id TEXT, rang INTEGER, fait_le TEXT, resume TEXT, version TEXT, table_nom TEXT, cle TEXT, operation TEXT, avant TEXT, apres TEXT, nature TEXT, decision TEXT);
    INSERT INTO mode_hyper_lecture VALUES ('${ARCHIVEE}', 'b');
  `);
  db.prepare('INSERT INTO historique_modification VALUES (?, 1, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL)')
    .run('L1', '2026-12-01T10:00:00Z', 'Balisage', 'mode_hyper_effet', JSON.stringify({ id: ARCHIVEE }), 'modifier', JSON.stringify({ effet: 'a' }), JSON.stringify({ effet: 'b' }), 'saisie');
  assert.deepEqual(lireHistorique(db).map((t) => [t.table, t.cle]), [['mode_hyper_lecture', { id: ARCHIVEE }]]);
  assert.equal(historiqueSite(db).valeurDImport('mode_hyper_lecture', { id: ARCHIVEE }, 'effet'), 'a', 'la valeur d’avant la saisie du site');
  db.close();
});

test('rejeu : l’adaptateur du journal lit la lecture archivée sur mode_hyper_lecture (portée gardée) et ôte les colonnes que mode_hyper_effet n’a plus', () => {
  const racine = dossierTemporaire('lignes-d-avant-0178');
  mkdirSync(racine, { recursive: true });
  const db = ouvrirBaseVivante(copieDeLaBaseLegere(racine, 'base'));
  const adapte = ancienneEcritureDuMenage0144(db);
  const ecriture = (table, cle, avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: table, cle: JSON.stringify(cle), operation: 'modifier', avant: JSON.stringify(avant), apres: JSON.stringify(apres) });
  const archivee = adapte(ecriture('mode_hyper_effet', { id: DUO }, { effet: 'a', portee: 'duo' }, { effet: 'b', portee: 'duo' }));
  assert.equal(archivee.table_nom, 'mode_hyper_lecture');
  assert.deepEqual([JSON.parse(archivee.avant), JSON.parse(archivee.apres)], [{ effet: 'a', portee: 'duo' }, { effet: 'b', portee: 'duo' }], 'la portée est une colonne de mode_hyper_lecture');
  const onglet = adapte(ecriture('mode_hyper_effet', { id: ONGLET }, { effet: 'a', portee: 'magie', commentaire: null }, { effet: 'b', portee: 'magie', commentaire: null }));
  assert.equal(onglet.table_nom, 'mode_hyper_effet');
  assert.deepEqual([JSON.parse(onglet.avant), JSON.parse(onglet.apres)], [{ effet: 'a' }, { effet: 'b' }], 'portee et commentaire ne sont plus des colonnes de mode_hyper_effet');
  const seule = adapte(ecriture('mode_hyper_effet', { id: ONGLET }, { portee: 'magie' }, { portee: 'magie' }));
  assert.equal(seule.sansEffet, true, 'la modification qui ne portait que des colonnes retirées est sautée');
  // sort_type : le libellé du type n'est plus stocké
  const type = adapte({ lot_id: 'L', rang: 1, table_nom: 'sort_type', cle: JSON.stringify({ sort_id: 's', rang: 1 }), operation: 'inserer', avant: null,
    apres: JSON.stringify({ sort_id: 's', rang: 1, type: 'attaque', libelle: 'Attaque', origine: 'magies', source_ref: 'x' }) });
  assert.deepEqual(JSON.parse(type.apres), { sort_id: 's', rang: 1, type: 'attaque', origine: 'magies', source_ref: 'x' });
  db.close();
});

test('classement : mode_hyper_lecture est une table de règles, magie_npm_plafond une table de contenu retirée, les colonnes retirées sont déclarées', () => {
  assert.ok(TABLES_DE_REGLES.includes('mode_hyper_lecture'));
  assert.ok(!TABLES_DE_REGLES.includes('magie_npm_plafond'));
  assert.ok(TABLES_DE_CONTENU_RETIREES.includes('magie_npm_plafond'));
  assert.deepEqual([...COLONNES_DE_CONTENU_RETIREES.mode_hyper_effet].sort(), ['commentaire', 'libelle', 'magie2_id', 'portee']);
  assert.deepEqual([...COLONNES_DE_CONTENU_RETIREES.sort_type], ['libelle']);
  const db = ouvrirBase({ sansExemples: false });
  const colonnes = (t) => db.prepare(`PRAGMA table_info("${t}")`).all().map((c) => c.name);
  for (const c of COLONNES_DE_CONTENU_RETIREES.mode_hyper_effet) assert.ok(!colonnes('mode_hyper_effet').includes(c), c);
  assert.ok(!colonnes('sort_type').includes('libelle'));
  assert.ok(colonnes('magie').includes('npm_plafond'));
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'magie_npm_plafond'").get().n, 0);
});

// ── les ressources REST : mêmes adresses, deux tables ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const db = ouvrirBase({ sansExemples: false });
const tout = (r, enfant = null, parent = null) => lister(db, vueDe(db, r, enfant), new URLSearchParams('limite=500'), parent).elements;
const complets = (r) => {
  const v = vueDe(db, r);
  return tout(r).map((el) => detail(db, v, trouver(db, v, el.cle), el.cle).element);
};
const n = (sql) => db.prepare(sql).get().n;

test('effets-mode-hyper : toute la table mode_hyper_effet (ses deux versions), éditable ; la portée se lit de la cible', () => {
  const r = ressourceDe('effets-mode-hyper');
  assert.equal(r.table, 'mode_hyper_effet');
  assert.equal(r.condition, undefined, 'aucune condition de version : la table ne porte plus que les versions que le site tient');
  assert.equal(capacitesDe(r).modifier, true);
  assert.equal(capacitesDe(r).creer, false);
  assert.deepEqual(db.prepare('SELECT DISTINCT version FROM mode_hyper_effet ORDER BY 1').all().map((l) => l.version), ['onglet_magie', 'onglet_race']);
  const lues = complets(r);
  assert.equal(lues.length, n('SELECT count(*) AS n FROM mode_hyper_effet'));
  for (const l of lues) {
    assert.equal(l.portee, l.magie_id ? 'magie' : 'race', `${l.id} : portee calculée`);
    assert.equal(l.magie2_id, null);
    assert.equal(l.commentaire, null);
  }
  // seuls le nom et l'effet se modifient : les colonnes retirées ne sont jamais des colonnes modifiables
  assert.deepEqual(Object.keys(TABLES.mode_hyper_effet.colonnes).sort(), ['effet', 'nom']);
  assert.equal(TABLES.mode_hyper_lecture, undefined, 'mode_hyper_lecture n’est pas modifiable par l’édition des valeurs');
  assert.equal(ENTITES.mode_hyper_lecture, undefined);
});

test('effets-mode-hyper-autres-lectures : toute la table mode_hyper_lecture, sans condition de version, en lecture seule', () => {
  const r = ressourceDe('effets-mode-hyper-autres-lectures');
  assert.equal(r.table, 'mode_hyper_lecture');
  assert.equal(r.condition, undefined);
  assert.equal(r.lectureSeule, true);
  assert.deepEqual(capacitesDe(r), { lire: true, creer: false, modifier: false, supprimer: false });
  assert.deepEqual(db.prepare('SELECT DISTINCT version FROM mode_hyper_lecture ORDER BY 1').all().map((l) => l.version), ['classeur_modes', 'fiche', 'magie_masque']);
  const lues = complets(r);
  assert.equal(lues.length, n('SELECT count(*) AS n FROM mode_hyper_lecture'));
  assert.ok(lues.every((l) => estUneLectureArchivee(l.id)), 'chaque identifiant commence par sa version');
  // aucune ligne n'est dans les deux ressources
  const ids = new Set(complets(ressourceDe('effets-mode-hyper')).map((l) => l.id));
  assert.ok(lues.every((l) => !ids.has(l.id)));
});

test('types-de-sort : une ligne par type (type_sort), le libellé est celui du mot-clé du type ; lecture seule', () => {
  const r = ressourceDe('types-de-sort');
  assert.equal(r.table, 'type_sort');
  assert.deepEqual(capacitesDe(r), { lire: true, creer: false, modifier: false, supprimer: false });
  const lues = complets(r);
  assert.equal(lues.length, n('SELECT count(*) AS n FROM type_sort'));
  for (const l of lues) {
    const attendu = db.prepare('SELECT v.libelle FROM v_mot_cle v WHERE v.id = ?').get(l.mot_cle_id)?.libelle ?? null;
    assert.equal(l.libelle, attendu, `${l.id} : le libellé du type est celui de son mot-clé`);
  }
});

test('sorts : la dérivée sort_type garde son libellé, calculé d’après le mot-clé du type (colonne retirée par la 0178)', () => {
  const r = ressourceDe('sorts');
  const derivee = r.derivees.find((d) => d.table === 'sort_type');
  assert.ok(derivee);
  const vue = vueDe(db, r);
  const sort = db.prepare('SELECT sort_id FROM sort_type ORDER BY sort_id LIMIT 1').get().sort_id;
  const lues = detail(db, vue, trouver(db, vue, sort), sort).derivees?.sort_type ?? detail(db, vue, trouver(db, vue, sort), sort).element.derivees?.sort_type;
  assert.ok(Array.isArray(lues) && lues.length > 0, 'les types du sort sont servis');
  for (const t of lues) {
    const attendu = db.prepare('SELECT v.libelle FROM type_sort ts JOIN v_mot_cle v ON v.id = ts.mot_cle_id WHERE ts.id = ?').get(t.type)?.libelle ?? null;
    assert.equal(t.libelle, attendu);
  }
});

test('magies : le plafond de NPM est la colonne magie.npm_plafond, servie avec la magie ; plus de dérivée magie_npm_plafond', () => {
  const r = ressourceDe('magies');
  assert.ok(!r.derivees?.some((d) => d.table === 'magie_npm_plafond'));
  const lues = complets(r);
  assert.ok(lues.length > 0 && lues.every((l) => 'npm_plafond' in l));
  assert.deepEqual(lues.filter((l) => l.npm_plafond !== null).map((l) => l.id), db.prepare('SELECT id FROM magie WHERE npm_plafond IS NOT NULL ORDER BY ordre').all().map((l) => l.id));
});

test('balisage : les textes de mode_hyper_lecture sont atteints comme ceux de mode_hyper_effet (sans être ouverts à l’édition)', () => {
  const textes = textesDeLaBase(db);
  for (const colonne of ['effet', 'libelle', 'remarque']) assert.ok(textes.some((t) => t.table === 'mode_hyper_lecture' && t.colonne === colonne && t.cle.join() === 'id'), `mode_hyper_lecture.${colonne}`);
  assert.ok(textes.some((t) => t.table === 'mode_hyper_effet' && t.colonne === 'effet'));
  assert.ok(!textes.some((t) => t.table === 'mode_hyper_effet' && ['portee', 'commentaire'].includes(t.colonne)));
});
