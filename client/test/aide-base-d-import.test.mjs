// L'aide test/aide-base-d-import.mjs : la base des règles remise dans son état d'import (demande du propriétaire : les tests ne figent plus les textes
// que le site de dev modifie). Sur une copie dont l'historique est écrit ici : chaque opération défaite (modifier, insérer, supprimer, plusieurs lots
// sur une même cellule), une cellule réécrite depuis par une migration gardée, des lots gardés (l'état d'après une migration) ; puis, sur la base
// construite (quels que soient ses textes), l'accord avec historiqueSite#valeurDImport et le cache par processus.
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { adresseDeLaPageEnBase } from '../src/lib/adresses-db.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { estUneLigneDAvant0167 } from '../src/lib/lignes-d-avant-0167.mjs';
import { lireUnMotCle } from '../src/lib/mots-cles-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { baseDImport, cheminDImport, defaireLeSite, lotsAvant, reglesDImport, remettreDepuisLImport, texteDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';
import { ecrireUneTrace } from './aide-historique.mjs';

/** Les natures de trace que defaireLeSite défait ; les autres (source, migration, code) font partie de l'import (R275). */
const DEFAITES = ['saisie', 'decision'];
/** Les lots de l'historique de `db` (identifiant → nature). */
const lotsDe = (db) => new Map(db.prepare('SELECT lot_id, nature FROM historique_lot').all().map((r) => [r.lot_id, r.nature]));

/**
 * Une copie de la base construite, ramenée à son état d'import, ouverte en écriture. Son historique ne garde que des traces qui font partie de l'import
 * (R275 : un lot de nature source, migration ou code, déposé sur le site de dev, y reste) ; `db.lotsDeLaBase` les nomme, pour que chaque test ne juge que
 * les siens.
 */
function copieDImport(t) {
  const chemin = fichierTemporaire('import.db', 'aide-import-', { t });
  copyFileSync(cheminBase({ sansExemples: false }), chemin);
  const db = new DatabaseSync(chemin);
  t.after(() => db.isOpen && db.close());
  defaireLeSite(db);
  db.lotsDeLaBase = lotsDe(db);
  return db;
}
/** Les lots de l'historique que le test a lui-même écrits. */
const lotsDuTest = (db) => [...lotsDe(db)].filter(([lot]) => !db.lotsDeLaBase.has(lot));

/** Une trace seule dans historique_modification (lot, rang, instant), sans rien appliquer : l'entrée d'un lot ancien, que la base n'a plus la forme d'écrire. */
function tracer(db, { lot, rang, faitLe, table, cle, operation, avant = null, apres = null, nature = 'saisie', decision = null }) {
  ecrireUneTrace(db, { lot, rang, faitLe, table, cle, operation, avant, apres, nature, decision });
}

/** Une opération du site : appliquée à la table, puis notée dans historique_modification (tracer). */
function noter(db, entree) {
  const { table, cle, operation, apres = null } = entree;
  const ou = Object.keys(cle).map((k) => `"${k}" = ?`).join(' AND ');
  if (operation === 'modifier') db.prepare(`UPDATE "${table}" SET ${Object.keys(apres).map((c) => `"${c}" = ?`).join(', ')} WHERE ${ou}`).run(...Object.values(apres), ...Object.values(cle));
  if (operation === 'inserer') {
    // depuis la migration 0137, un mot-clé a un type obligatoire (mot_cle.categorie_id) que la trace d'un lot ancien ne porte pas : la ligne en reçoit un
    const ecrite = table === 'mot_cle' && !('categorie_id' in apres) && db.prepare("SELECT 1 FROM pragma_table_info('mot_cle') WHERE name = 'categorie_id'").get()
      ? { ...apres, categorie_id: db.prepare('SELECT min(id) AS id FROM categorie_mot_cle').get().id } : apres;
    db.prepare(`INSERT INTO "${table}" (${Object.keys(ecrite).map((c) => `"${c}"`).join(', ')}) VALUES (${Object.keys(ecrite).map(() => '?').join(', ')})`).run(...Object.values(ecrite));
  }
  if (operation === 'supprimer') db.prepare(`DELETE FROM "${table}" WHERE ${ou}`).run(...Object.values(cle));
  tracer(db, entree);
}

/**
 * Des mots-clés à repère qui ont une définition (depuis la migration 0136, la définition d'un mot-clé sans page ni sort se lit sur son repère) :
 * [{ id, description }], `n` au plus, dans l'ordre de leur id.
 */
const reperesDecrits = (db, n) => db.prepare('SELECT mot_cle_id AS id, definition AS description FROM repere WHERE definition IS NOT NULL ORDER BY mot_cle_id LIMIT ?')
  .all(n).map((r) => ({ ...r }));
/** La trace d'une définition modifiée sur le repère du mot-clé `m` (entrée du journal depuis la migration 0136). */
const definitionModifiee = (m, avant, apres) => ({ table: 'repere', cle: { mot_cle_id: m.id }, operation: 'modifier', avant: { definition: avant }, apres: { definition: apres } });
const definitionDe = (db, m) => ligne(db, 'SELECT definition FROM repere WHERE mot_cle_id = ?', m.id)?.definition;
/** Un mot-clé d'essai créé par le site (id entier, migration 0113 ; 9001 et suivants : test/aide-mots-cles.mjs#idDEssai) : sa ligne, puis son repère. */
const motCleCree = (id, nom) => [
  { table: 'mot_cle', cle: { id }, operation: 'inserer', apres: { id, cle: normalize(nom) } },
  { table: 'repere', cle: { mot_cle_id: id }, operation: 'inserer', apres: { mot_cle_id: id, nom } },
];

const ligne = (db, sql, ...p) => {
  const l = db.prepare(sql).get(...p);
  return l ? { ...l } : undefined;
};

test('defaireLeSite : chaque opération est défaite, de la dernière à la première ; une cellule qu’une migration a réécrite depuis est gardée', (t) => {
  const db = copieDImport(t);
  assert.deepEqual([...db.lotsDeLaBase.values()].filter((n) => DEFAITES.includes(n)), [], 'la copie part de l’état d’import : aucune trace défaisable');
  const [a, b] = reperesDecrits(db, 2);
  const alias = ligne(db, 'SELECT * FROM alias ORDER BY page_id, ordre LIMIT 1');
  const LOT1 = '2026-11-01T10:00:00.000Z-essai-1';
  const LOT2 = '2026-11-02T10:00:00.000Z-essai-2';
  // lot 1 : deux définitions réécrites, un mot-clé créé (sa ligne, son repère) ; lot 2 : la première réécrite encore, un autre nom de page supprimé
  noter(db, { lot: LOT1, rang: 1, faitLe: '2026-11-01T10:00:00Z', ...definitionModifiee(a, a.description, 'Plif.') });
  noter(db, { lot: LOT1, rang: 2, faitLe: '2026-11-01T10:00:00Z', ...definitionModifiee(b, b.description, 'Plouf.') });
  motCleCree(9001, 'Essai import').forEach((e, i) => noter(db, { lot: LOT1, rang: 3 + i, faitLe: '2026-11-01T10:00:00Z', ...e }));
  noter(db, { lot: LOT2, rang: 1, faitLe: '2026-11-02T10:00:00Z', ...definitionModifiee(a, 'Plif.', 'Plif plof.') });
  noter(db, { lot: LOT2, rang: 2, faitLe: '2026-11-02T10:00:00Z', table: 'alias', cle: { page_id: alias.page_id, ordre: alias.ordre }, operation: 'supprimer', avant: alias });
  // une migration passée depuis réécrit la seconde définition : sa valeur d'import n'existe plus, la migration a le dernier mot
  db.prepare('UPDATE repere SET definition = ? WHERE mot_cle_id = ?').run('Texte de la migration.', b.id);

  assert.deepEqual(defaireLeSite(db), []);
  assert.equal(definitionDe(db, a), a.description, 'deux lots défaits : la valeur d’import');
  assert.equal(definitionDe(db, b), 'Texte de la migration.', 'réécrite par une migration : gardée');
  assert.equal(ligne(db, 'SELECT id FROM mot_cle WHERE id = 9001'), undefined, 'la ligne insérée par le site est retirée');
  assert.equal(ligne(db, 'SELECT nom FROM repere WHERE mot_cle_id = 9001'), undefined, 'son repère aussi');
  assert.deepEqual(ligne(db, 'SELECT * FROM alias WHERE page_id = ? AND ordre = ?', alias.page_id, alias.ordre), alias, 'la ligne supprimée est remise');
  assert.deepEqual(lotsDuTest(db), [], 'les lots défaits quittent l’historique');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('defaireLeSite : une cellule dont une migration n’a remplacé, après le site, que des fragments de son registre `textes` est défaite, le remplacement repris', (t) => {
  const db = copieDImport(t);
  // une entrée réelle d'un registre `textes` (0122 : la balise reciblée) ; la cellule d'essai est la sienne, prise dans l'état courant de la copie
  // (registre de la 0122, ou ce qu'en garde test/fixtures/registres-sortis.json une fois la migration mixte sortie : ses balises reciblées)
  const [r] = registreDeMigration('0122-retrait-la-montee-de-niveau').textes;
  const ou = Object.keys(r.cle).map((k) => `"${k}" = ?`).join(' AND ');
  const lire = () => db.prepare(`SELECT "${r.col}" AS v FROM "${r.table}" WHERE ${ou}`).get(...Object.values(r.cle))?.v;
  assert.equal(typeof lire(), 'string', `${r.table} ${JSON.stringify(r.cle)} : présente`);
  const IMPORT = `Avant ${r.avant} ; la phrase d’import.`;
  const SITE1 = `Avant ${r.avant} ; la phrase du site.`;
  const SITE2 = `Plus tard ${r.avant} ; la phrase du site.`;
  db.prepare(`UPDATE "${r.table}" SET "${r.col}" = ? WHERE ${ou}`).run(IMPORT, ...Object.values(r.cle));
  noter(db, { lot: '2026-11-01T10:00:00.000Z-essai-r1', rang: 1, faitLe: '2026-11-01T10:00:00Z', table: r.table, cle: r.cle, operation: 'modifier', avant: { [r.col]: IMPORT }, apres: { [r.col]: SITE1 } });
  noter(db, { lot: '2026-11-02T10:00:00.000Z-essai-r2', rang: 1, faitLe: '2026-11-02T10:00:00Z', table: r.table, cle: r.cle, operation: 'modifier', avant: { [r.col]: SITE1 }, apres: { [r.col]: SITE2 } });
  // la migration passée depuis : son remplacement, sur la valeur que le site a laissée
  db.prepare(`UPDATE "${r.table}" SET "${r.col}" = ? WHERE ${ou}`).run(SITE2.split(r.avant).join(r.apres), ...Object.values(r.cle));
  assert.deepEqual(defaireLeSite(db), []);
  assert.equal(lire(), IMPORT.split(r.avant).join(r.apres), 'les deux lots défaits, le remplacement de la migration gardé');

  // une réécriture hors du registre (ou un fragment absent de l'« avant ») : la migration a le dernier mot, la cellule est gardée
  const SANS = 'Une phrase sans le fragment.';
  db.prepare(`UPDATE "${r.table}" SET "${r.col}" = ? WHERE ${ou}`).run(SANS, ...Object.values(r.cle));
  noter(db, { lot: '2026-11-03T10:00:00.000Z-essai-r3', rang: 1, faitLe: '2026-11-03T10:00:00Z', table: r.table, cle: r.cle, operation: 'modifier', avant: { [r.col]: SANS }, apres: { [r.col]: SITE2 } });
  db.prepare(`UPDATE "${r.table}" SET "${r.col}" = ? WHERE ${ou}`).run(SITE2.split(r.avant).join(r.apres), ...Object.values(r.cle));
  assert.deepEqual(defaireLeSite(db), []);
  assert.equal(lire(), SITE2.split(r.avant).join(r.apres), 'le fragment n’est pas dans l’« avant » : gardée');
});

test('defaireLeSite : seules les traces de nature saisie et decision sont défaites ; source, migration et code font partie de l’import (R275)', (t) => {
  const db = copieDImport(t);
  const [a, b, c] = reperesDecrits(db, 3);
  const trace = (rang, nature, decision, m, apres) => noter(db, { lot: `2026-11-0${rang}T10:00:00.000Z-nature-${rang}`, rang: 1, faitLe: `2026-11-0${rang}T10:00:00Z`,
    ...definitionModifiee(m, m.description, apres), nature, decision });
  trace(1, 'saisie', null, a, 'Saisie.');
  trace(2, 'decision', 'R275', b, 'Décision.');
  trace(3, 'source', null, c, 'Source.');
  // ni la migration ni le code ne sont défaits : la ligne qu'ils ont insérée reste
  motCleCree(9003, 'Essai migration').forEach((e, i) => noter(db, { lot: '2026-11-04T10:00:00.000Z-nature-4', rang: 1 + i, faitLe: '2026-11-04T10:00:00Z', nature: 'migration', ...e }));
  motCleCree(9004, 'Essai code').forEach((e, i) => noter(db, { lot: '2026-11-05T10:00:00.000Z-nature-5', rang: 1 + i, faitLe: '2026-11-05T10:00:00Z', nature: 'code', ...e }));
  assert.deepEqual(defaireLeSite(db), []);
  const description = (m) => definitionDe(db, m);
  assert.equal(description(a), a.description, 'saisie défaite');
  assert.equal(description(b), b.description, 'décision défaite');
  assert.equal(description(c), 'Source.', 'une source fait partie de l’import');
  assert.ok(ligne(db, 'SELECT id FROM mot_cle WHERE id = 9003'), 'la ligne d’une migration reste');
  assert.ok(ligne(db, 'SELECT id FROM mot_cle WHERE id = 9004'), 'la ligne du code reste');
  assert.deepEqual(lotsDuTest(db).sort(([x], [y]) => x.localeCompare(y)).map(([, n]) => n), ['source', 'migration', 'code'], 'seuls les lots défaits quittent l’historique');
  assert.ok(historiqueSite(db).vide, 'historiqueSite ne voit plus rien à défaire');
});

test('defaireLeSite et historiqueSite s’accordent : une saisie suivie d’une trace code sur la même cellule n’est pas défaite (la cellule garde la valeur du code)', (t) => {
  const db = copieDImport(t);
  const [a] = reperesDecrits(db, 1);
  noter(db, { lot: '2026-11-01T10:00:00.000Z-accord-1', rang: 1, faitLe: '2026-11-01T10:00:00Z', ...definitionModifiee(a, a.description, 'Saisie.') });
  noter(db, { lot: '2026-11-02T10:00:00.000Z-accord-2', rang: 1, faitLe: '2026-11-02T10:00:00Z', ...definitionModifiee(a, 'Saisie.', 'Code.'), nature: 'code' });
  assert.equal(historiqueSite(db).valeurDImport('repere', { mot_cle_id: a.id }, 'definition'), 'Code.');
  assert.deepEqual(defaireLeSite(db), []);
  assert.equal(definitionDe(db, a), 'Code.', 'les deux aides rendent la valeur du code');
});

test('defaireLeSite { garder } : l’état d’après une migration — les lots gardés restent, avec leur historique ; les suivants sont défaits', (t) => {
  const db = copieDImport(t);
  const [a] = reperesDecrits(db, 1);
  const GARDE = '2026-11-01T10:00:00.000Z-garde';
  const APRES = '2026-11-03T10:00:00.000Z-apres';
  noter(db, { lot: GARDE, rang: 1, faitLe: '2026-11-01T10:00:00Z', ...definitionModifiee(a, a.description, 'Écrit par une décision.') });
  noter(db, { lot: APRES, rang: 1, faitLe: '2026-11-03T10:00:00Z', ...definitionModifiee(a, 'Écrit par une décision.', 'Plif.') });
  motCleCree(9002, 'Essai après').forEach((e, i) => noter(db, { lot: APRES, rang: 2 + i, faitLe: '2026-11-03T10:00:00Z', ...e }));
  assert.deepEqual(defaireLeSite(db, { garder: new Set([GARDE]) }), []);
  assert.equal(definitionDe(db, a), 'Écrit par une décision.');
  assert.equal(ligne(db, 'SELECT id FROM mot_cle WHERE id = 9002'), undefined);
  assert.deepEqual(lotsDuTest(db).map(([lot]) => lot), [GARDE]);
});

test('defaireLeSite, migration 0136 : un lot ancien de mot_cle (libelle, url, description, couleur, icone) se défait sur l’élément — une suppression défaite remet le repère avec les valeurs de l’« avant », une définition modifiée revient sur le repère ou la page', (t) => {
  const db = copieDImport(t);
  // une suppression ancienne d'un mot-clé sans page ni sort : l'entrée porte les colonnes d'avant la 0136 (elle ne s'applique plus : tracer seul)
  const ID = 9005;
  assert.equal(ligne(db, 'SELECT id FROM mot_cle WHERE id = ?', ID), undefined, `${ID} : libre dans la copie`);
  const SUPPRIME = { id: ID, libelle: 'Essai supprimé', cle: 'essai-supprime', url: '/classes/', description: 'Une définition d’essai.', couleur: '#a1b2c3', icone: 'monnaie:ro', verrou: 0 };
  tracer(db, { lot: '2026-11-01T10:00:00.000Z-element-1', rang: 1, faitLe: '2026-11-01T10:00:00Z', table: 'mot_cle', cle: { id: ID }, operation: 'supprimer', avant: SUPPRIME });
  // une définition et un nom modifiés par un lot ancien sur un mot-clé à repère, puis une définition sur un mot-clé de page : la base porte la valeur
  // du lot sur l'élément (la migration 0136 l'y a déplacée)
  const [r, q] = reperesDecrits(db, 2);
  const nom = ligne(db, 'SELECT nom FROM repere WHERE mot_cle_id = ?', r.id).nom;
  db.prepare('UPDATE repere SET definition = ?, nom = ? WHERE mot_cle_id = ?').run('Plif.', 'Essai renommé', r.id);
  tracer(db, { lot: '2026-11-02T10:00:00.000Z-element-2', rang: 1, faitLe: '2026-11-02T10:00:00Z', table: 'mot_cle', cle: { id: r.id }, operation: 'modifier',
    avant: { libelle: nom, description: r.description }, apres: { libelle: 'Essai renommé', description: 'Plif.' } });
  // le second est ancré depuis sur une page (l'import n'en ancre aucun : les ancres viennent du site) : son repère s'efface, sa définition est sur la page
  const p = { ...ligne(db, 'SELECT id FROM page WHERE mot_cle_id IS NULL ORDER BY id LIMIT 1'), mot_cle_id: q.id };
  db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(q.id);
  db.prepare('UPDATE page SET mot_cle_id = ?, definition = ? WHERE id = ?').run(q.id, 'Plaf.', p.id);
  tracer(db, { lot: '2026-11-03T10:00:00.000Z-element-3', rang: 1, faitLe: '2026-11-03T10:00:00Z', table: 'mot_cle', cle: { id: q.id }, operation: 'modifier',
    avant: { description: q.description }, apres: { description: 'Plaf.' } });

  assert.deepEqual(defaireLeSite(db), []);
  const remis = lireUnMotCle(db, ID);
  assert.deepEqual({ ...remis, element: { ...remis.element } }, {
    id: ID, cle: SUPPRIME.cle, verrou: 0, monnaie_id: null, libelle: SUPPRIME.libelle, url: SUPPRIME.url, description: SUPPRIME.description,
    couleur: SUPPRIME.couleur, icone: SUPPRIME.icone, element: { table: 'repere', id: ID },
  }, 'la suppression défaite : la ligne du mot-clé et son repère, avec les valeurs de l’« avant »');
  assert.deepEqual(ligne(db, 'SELECT nom, definition FROM repere WHERE mot_cle_id = ?', r.id), { nom, definition: r.description }, 'sur le repère : le nom et la définition d’import');
  assert.equal(ligne(db, 'SELECT definition FROM page WHERE id = ?', p.id).definition, q.description, 'sur la page : la définition d’import');
  assert.equal(ligne(db, 'SELECT 1 AS n FROM repere WHERE mot_cle_id = ?', p.mot_cle_id), undefined, 'un mot-clé de page n’a pas de repère');
  assert.deepEqual(lotsDuTest(db), [], 'les lots défaits quittent l’historique');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('defaireLeSite, migration 0137 : une entrée ancienne de mot_cle_categorie se défait sur mot_cle.categorie_id, une de mot_cle_synonyme sur la ligne de synonyme de l’élément d’aujourd’hui', (t) => {
  const db = copieDImport(t);
  if (!db.prepare("SELECT 1 FROM pragma_table_info('mot_cle') WHERE name = 'categorie_id'").get()) return t.skip('la base construite est restée à la structure 136');
  const [m, autre] = db.prepare('SELECT mot_cle_id AS id FROM repere ORDER BY mot_cle_id LIMIT 2').all().map((r) => r.id);
  const [t1, t2] = db.prepare('SELECT id FROM categorie_mot_cle ORDER BY id LIMIT 2').all().map((c) => c.id);
  const rien = 9999999; // un mot-clé qui n'existe pas (ou plus) : une écriture ancienne qui n'a plus rien à remettre
  // le type : un lot ancien a retiré la catégorie t2 du mot-clé et posé t1 ; la base le porte (t1) ; défaire remet t2
  db.prepare('UPDATE mot_cle SET categorie_id = ? WHERE id = ?').run(t1, m);
  const lotType = '2026-11-04T10:00:00.000Z-type-1';
  tracer(db, { lot: lotType, rang: 1, faitLe: '2026-11-04T10:00:00Z', table: 'mot_cle_categorie', cle: { mot_cle_id: m, categorie_id: t2 }, operation: 'supprimer', avant: { mot_cle_id: m, categorie_id: t2 } });
  tracer(db, { lot: lotType, rang: 2, faitLe: '2026-11-04T10:00:00Z', table: 'mot_cle_categorie', cle: { mot_cle_id: m, categorie_id: t1 }, operation: 'inserer', apres: { mot_cle_id: m, categorie_id: t1 } });
  // une catégorie posée seule, ou retirée sans remplaçante : le type que la migration a gardé reste
  tracer(db, { lot: '2026-11-04T11:00:00.000Z-type-2', rang: 1, faitLe: '2026-11-04T11:00:00Z', table: 'mot_cle_categorie', cle: { mot_cle_id: autre, categorie_id: t2 }, operation: 'supprimer', avant: { mot_cle_id: autre, categorie_id: t2 } });
  tracer(db, { lot: '2026-11-04T11:30:00.000Z-type-3', rang: 1, faitLe: '2026-11-04T11:30:00Z', table: 'mot_cle_categorie', cle: { mot_cle_id: rien, categorie_id: t2 }, operation: 'supprimer', avant: { mot_cle_id: rien, categorie_id: t2 } });
  const typeDeAutre = ligne(db, 'SELECT categorie_id FROM mot_cle WHERE id = ?', autre).categorie_id;
  // les synonymes, sur l'élément d'aujourd'hui du mot-clé (ici son repère) : un créé par le lot (retiré), un retiré par un lot (remis), un modifié (valeurs d'avant)
  const synonyme = (id, libelle, ordre = 0) => ({ id, mot_cle_id: m, libelle, libelle_cle: normalize(libelle), ordre });
  const cree = synonyme(90001, 'Essai créé');
  const retire = synonyme(90002, 'Essai retiré', 3);
  const modifie = synonyme(90003, 'Essai modifié');
  db.prepare('INSERT INTO synonyme (id, repere_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, ?)').run(cree.id, m, cree.libelle, cree.libelle_cle, cree.ordre);
  db.prepare('INSERT INTO synonyme (id, repere_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, ?)').run(modifie.id, m, 'Essai nouveau', 'essai-nouveau', 0);
  tracer(db, { lot: '2026-11-05T10:00:00.000Z-syn-1', rang: 1, faitLe: '2026-11-05T10:00:00Z', table: 'mot_cle_synonyme', cle: { id: cree.id }, operation: 'inserer', apres: cree });
  tracer(db, { lot: '2026-11-05T11:00:00.000Z-syn-2', rang: 1, faitLe: '2026-11-05T11:00:00Z', table: 'mot_cle_synonyme', cle: { id: retire.id }, operation: 'supprimer', avant: retire });
  tracer(db, { lot: '2026-11-05T12:00:00.000Z-syn-3', rang: 1, faitLe: '2026-11-05T12:00:00Z', table: 'mot_cle_synonyme', cle: { id: modifie.id }, operation: 'modifier',
    avant: { libelle: modifie.libelle, libelle_cle: modifie.libelle_cle }, apres: { libelle: 'Essai nouveau', libelle_cle: 'essai-nouveau' } });
  tracer(db, { lot: '2026-11-05T13:00:00.000Z-syn-4', rang: 1, faitLe: '2026-11-05T13:00:00Z', table: 'mot_cle_synonyme', cle: { id: 90004 }, operation: 'supprimer', avant: { ...synonyme(90004, 'Essai orphelin'), mot_cle_id: rien } });

  assert.deepEqual(defaireLeSite(db), [], 'rien de refusé : ce qui n’a plus rien à remettre le dit en silence');
  assert.equal(ligne(db, 'SELECT categorie_id FROM mot_cle WHERE id = ?', m).categorie_id, t2, 'le type d’avant est remis');
  assert.equal(ligne(db, 'SELECT categorie_id FROM mot_cle WHERE id = ?', autre).categorie_id, typeDeAutre, 'une catégorie retirée sans remplaçante : le type reste');
  assert.equal(ligne(db, 'SELECT 1 AS n FROM mot_cle WHERE id = ?', rien), undefined);
  assert.equal(ligne(db, 'SELECT 1 AS n FROM synonyme WHERE id = ?', cree.id), undefined, 'le synonyme créé par le lot est retiré');
  assert.deepEqual(ligne(db, 'SELECT repere_id, page_id, sort_id, libelle, libelle_cle, ordre FROM synonyme WHERE id = ?', retire.id),
    { repere_id: m, page_id: null, sort_id: null, libelle: retire.libelle, libelle_cle: retire.libelle_cle, ordre: retire.ordre }, 'le synonyme retiré revient sur l’élément du mot-clé, avec ses valeurs d’avant');
  assert.deepEqual(ligne(db, 'SELECT libelle, libelle_cle FROM synonyme WHERE id = ?', modifie.id), { libelle: modifie.libelle, libelle_cle: modifie.libelle_cle }, 'le synonyme modifié reprend ses valeurs d’avant');
  assert.equal(ligne(db, 'SELECT 1 AS n FROM synonyme WHERE id = 90004'), undefined, 'un mot-clé disparu : rien à remettre');
  assert.deepEqual(lotsDuTest(db), [], 'les lots défaits quittent l’historique');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('defaireLeSite, migration 0136 : un ancrage défait rend aussitôt son repère au mot-clé (contrat C0), où se défont les lots plus anciens ; un désancrage défait le lui retire', (t) => {
  const db = copieDImport(t);
  const [r, q] = reperesDecrits(db, 2);
  const origine = ligne(db, 'SELECT * FROM repere WHERE mot_cle_id = ?', r.id);
  const [p, p2] = db.prepare('SELECT id, titre FROM page WHERE mot_cle_id IS NULL ORDER BY id LIMIT 2').all().map((l) => ({ ...l }));
  // r : renommé au titre de sa future page et redéfini (lot 1), puis ancré sur cette page, son adresse alignée sur la sienne (lot 2, comme un lot
  // « Ancrage des mots-clés ») ; la base porte l'état d'après la 0136 : plus de repère, définition, couleur et icône sur la page
  db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(r.id);
  db.prepare('UPDATE page SET mot_cle_id = ?, definition = ?, couleur = ?, icone = ? WHERE id = ?').run(r.id, 'Plif.', origine.couleur, origine.icone, p.id);
  tracer(db, { lot: '2026-11-01T10:00:00.000Z-ancre-1', rang: 1, faitLe: '2026-11-01T10:00:00Z', table: 'mot_cle', cle: { id: r.id }, operation: 'modifier',
    avant: { libelle: origine.nom, description: origine.definition }, apres: { libelle: p.titre, description: 'Plif.' } });
  tracer(db, { lot: '2026-11-02T10:00:00.000Z-ancre-2', rang: 1, faitLe: '2026-11-02T10:00:00Z', table: 'page', cle: { id: p.id }, operation: 'modifier',
    avant: { mot_cle_id: null }, apres: { mot_cle_id: r.id } });
  tracer(db, { lot: '2026-11-02T10:00:00.000Z-ancre-2', rang: 2, faitLe: '2026-11-02T10:00:00Z', table: 'mot_cle', cle: { id: r.id }, operation: 'modifier',
    avant: { url: origine.adresse }, apres: { url: adresseDeLaPageEnBase(db, p.id) } });
  // q : une page ancrée sur lui qu'un lot a désancrée ; la 0136 lui a donné son repère
  tracer(db, { lot: '2026-11-03T10:00:00.000Z-ancre-3', rang: 1, faitLe: '2026-11-03T10:00:00Z', table: 'page', cle: { id: p2.id }, operation: 'modifier',
    avant: { mot_cle_id: q.id }, apres: { mot_cle_id: null } });

  assert.deepEqual(defaireLeSite(db), []);
  assert.deepEqual(ligne(db, 'SELECT * FROM repere WHERE mot_cle_id = ?', r.id), origine, 'le repère rendu à l’ancrage défait, puis le lot plus ancien défait dessus : son nom, son adresse, sa définition d’import');
  assert.deepEqual(ligne(db, 'SELECT mot_cle_id, definition, couleur, icone FROM page WHERE id = ?', p.id), { mot_cle_id: null, definition: null, couleur: null, icone: null },
    'la page désancrée ne garde rien du mot-clé');
  assert.deepEqual(ligne(db, 'SELECT mot_cle_id, definition FROM page WHERE id = ?', p2.id), { mot_cle_id: q.id, definition: q.description }, 'le désancrage défait : la page reprend sa définition');
  assert.equal(ligne(db, 'SELECT 1 AS n FROM repere WHERE mot_cle_id = ?', q.id), undefined, 'et le repère part (il ne double jamais une page)');
  assert.deepEqual(lotsDuTest(db), []);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('defaireLeSite, migration 0137 : les synonymes d’un mot-clé suivent son élément quand un lot du site l’ancre ou crée la page qui l’ancre, puis que le lot est défait', (t) => {
  const db = copieDImport(t);
  const [r, q] = reperesDecrits(db, 2);
  const synonyme = (id, motCle, libelle) => db.prepare('INSERT INTO synonyme (id, repere_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, 1)').run(id, motCle, libelle, normalize(libelle));
  const reperesDuTest = () => [r, q].map((m) => db.prepare('SELECT s.libelle FROM synonyme s WHERE s.repere_id = ? ORDER BY s.ordre').all(m.id).map((l) => l.libelle));
  // l'import : un synonyme sur chacun des deux repères
  synonyme(990001, r.id, 'Zéphyrion premier');
  synonyme(990002, q.id, 'Zéphyrion second');
  const [p, p2] = db.prepare('SELECT id FROM page WHERE mot_cle_id IS NULL ORDER BY id LIMIT 2').all().map((l) => ({ ...l }));
  // le site : r ancré sur une page existante (lot 1) ; q ancré sur une page que le site crée (lot 2) ; l'ancrage emporte le repère, et les synonymes passent sur la page
  db.prepare('UPDATE page SET mot_cle_id = ?, definition = coalesce(definition, ?) WHERE id = ?').run(r.id, 'Définie.', p.id);
  db.prepare('UPDATE synonyme SET repere_id = NULL, page_id = ? WHERE repere_id = ?').run(p.id, r.id);
  db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(r.id);
  tracer(db, { lot: '2026-11-01T10:00:00.000Z-ancre-1', rang: 1, faitLe: '2026-11-01T10:00:00Z', table: 'page', cle: { id: p.id }, operation: 'modifier',
    avant: { mot_cle_id: null }, apres: { mot_cle_id: r.id } });
  // la page de q n'existait pas à l'import : le lot 2 la crée (une copie d'une page libre), déjà ancrée
  const colonnes = db.prepare("SELECT name FROM pragma_table_info('page')").all().map((c) => c.name);
  const modele = ligne(db, 'SELECT * FROM page WHERE id = ?', p2.id);
  const neuve = { ...modele, id: `${modele.type}/zephyrion-synonymes`, slug: 'zephyrion-synonymes', titre: 'Zéphyrion synonymes', titre_cle: 'zephyrion-synonymes', mot_cle_id: q.id };
  db.prepare(`INSERT INTO page (${colonnes.map((c) => `"${c}"`).join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`).run(...colonnes.map((c) => neuve[c]));
  db.prepare('UPDATE synonyme SET repere_id = NULL, page_id = ? WHERE repere_id = ?').run(neuve.id, q.id);
  db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(q.id);
  tracer(db, { lot: '2026-11-02T10:00:00.000Z-ancre-2', rang: 1, faitLe: '2026-11-02T10:00:00Z', table: 'page', cle: { id: neuve.id }, operation: 'inserer', apres: { id: neuve.id, mot_cle_id: q.id } });

  assert.deepEqual(defaireLeSite(db), []);
  assert.deepEqual(reperesDuTest(), [['Zéphyrion premier'], ['Zéphyrion second']], 'les synonymes sont revenus sur le repère de leur mot-clé');
  [r, q].forEach((m) => assert.notEqual(ligne(db, 'SELECT 1 AS n FROM repere WHERE mot_cle_id = ?', m.id), undefined, `repère de #${m.id}`));
  assert.equal(ligne(db, 'SELECT 1 AS n FROM synonyme WHERE page_id IS NOT NULL AND id IN (990001, 990002)'), undefined, 'aucun sur une page');
  assert.equal(ligne(db, 'SELECT 1 AS n FROM page WHERE id = ?', neuve.id), undefined, 'la page créée par le site est retirée');
  assert.deepEqual(lotsDuTest(db), []);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('defaireLeSite, migration 0136 : le lot des repères (R309) appliqué avant la 0136 — le repère d’un mot-clé de l’import sans page ni sort reste (C0), les lots plus anciens et plus récents s’y défont ; celui d’un mot-clé créé par le site part avec lui', (t) => {
  const db = copieDImport(t);
  const [r] = reperesDecrits(db, 1);
  const origine = ligne(db, 'SELECT * FROM repere WHERE mot_cle_id = ?', r.id);
  assert.equal(ligne(db, 'SELECT 1 AS n FROM page WHERE mot_cle_id = ? UNION SELECT 1 FROM sort WHERE mot_cle_id = ?', r.id, r.id), undefined, `${r.id} : ni page ni sort`);
  // lot 1 (avant la 0135, sur l'ancienne structure) : le nom et la définition du mot-clé réécrits
  tracer(db, { lot: '2026-11-01T10:00:00.000Z-reperes-1', rang: 1, faitLe: '2026-11-01T10:00:00Z', table: 'mot_cle', cle: { id: r.id }, operation: 'modifier',
    avant: { libelle: origine.nom, description: origine.definition }, apres: { libelle: 'Essai renommé', description: 'Plif.' } });
  // lot 2 (structure 0135, nature decision) : le lot des repères recopie les colonnes du mot-clé ; il pose aussi celui d'un mot-clé créé par le site
  const lot2 = { lot: '2026-11-02T10:00:00.000Z-reperes-2', faitLe: '2026-11-02T10:00:00Z', nature: 'decision', decision: 'R309' };
  const pose = { ...origine, nom: 'Essai renommé', definition: 'Plif.' };
  tracer(db, { ...lot2, rang: 1, table: 'repere', cle: { mot_cle_id: r.id }, operation: 'inserer', apres: pose });
  const [creation, repereCree] = motCleCree(9006, 'Essai repère');
  noter(db, { lot: '2026-11-01T12:00:00.000Z-reperes-cree', rang: 1, faitLe: '2026-11-01T12:00:00Z', ...creation });
  noter(db, { ...lot2, rang: 2, ...repereCree });
  // la 0136 a retiré les colonnes du mot-clé : la base porte le repère posé ; lot 3 (après la 0136) : sa définition réécrite
  db.prepare('UPDATE repere SET nom = ?, definition = ? WHERE mot_cle_id = ?').run(pose.nom, pose.definition, r.id);
  noter(db, { lot: '2026-11-03T10:00:00.000Z-reperes-3', rang: 1, faitLe: '2026-11-03T10:00:00Z', ...definitionModifiee(r, 'Plif.', 'Plouf.') });

  assert.deepEqual(defaireLeSite(db), []);
  assert.deepEqual(ligne(db, 'SELECT * FROM repere WHERE mot_cle_id = ?', r.id), origine, 'le repère reste, avec le nom et la définition d’import');
  assert.equal(ligne(db, 'SELECT id FROM mot_cle WHERE id = 9006'), undefined, 'le mot-clé créé par le site est retiré');
  assert.equal(ligne(db, 'SELECT nom FROM repere WHERE mot_cle_id = 9006'), undefined, 'son repère aussi');
  assert.deepEqual(lotsDuTest(db), [], 'les lots défaits quittent l’historique, celui des repères compris');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('base d’import de la base construite : historique vide, rien d’écarté ; chaque cellule modifiée par le site y a sa valeur d’import (historiqueSite)', () => {
  const imp = baseDImport();
  assert.deepEqual(imp.ecarts, []);
  assert.ok(historiqueSite(imp).vide);
  assert.equal(baseDImport(), imp, 'une copie par processus');
  assert.equal(reglesDImport(), reglesDImport(), 'des règles lues une fois');
  assert.ok(reglesDImport().classes.length > 0 && cheminDImport().endsWith('.db'));
  // l'accord avec valeurDImport : toute cellule que le site a modifiée et qu'aucune migration n'a réécrite entre deux de ses lots, ni depuis (chaque
  // « avant » est l'« après » du lot précédent, la valeur actuelle celle du dernier)
  const courante = new DatabaseSync(cheminBase({ sansExemples: false }), { readOnly: true });
  try {
    const h = historiqueSite(courante);
    const memes = (x, y) => String(x ?? null) === String(y ?? null);
    let comparees = 0;
    for (const e of h.entrees.filter((x) => x.operation === 'modifier')) {
      const ops = h.operations(e.table, e.cle);
      if (ops.some((o) => o.operation !== 'modifier')) continue;
      const ou = `WHERE ${Object.keys(e.cle).map((k) => `"${k}" = ?`).join(' AND ')}`;
      if (estUneLigneDAvant0167(e.table, e.cle)) continue; // une part de maîtrise citée par sa clé d'avant la 0167 : ne se relit plus par cette clé (lib/lignes-d-avant-0167.mjs)
      // une ligne de référence retirée de la base d'import par la cascade (elle cite une ligne créée par le site, ex. le Pugilat de grenat et sa
      // Moufle du titan) n'y a plus de cellule à comparer
      if (!ligne(imp, `SELECT 1 FROM "${e.table}" ${ou}`, ...Object.values(e.cle))) continue;
      const actuelle = ligne(courante, `SELECT * FROM "${e.table}" ${ou}`, ...Object.values(e.cle));
      for (const c of Object.keys(e.apres)) {
        const chaine = ops.filter((o) => c in o.apres);
        // une colonne logique d'un lot ancien de mot_cle (libelle, description…) n'est plus une colonne depuis la migration 0136 : elle se défait sur
        // l'élément du mot-clé (cas « sur l'élément », plus bas)
        if (chaine.at(-1) !== e || !actuelle || !(c in actuelle) || !memes(actuelle[c], e.apres[c]) || chaine.some((o, i) => i > 0 && !memes(o.avant[c], chaine[i - 1].apres[c]))) continue;
        // une page ou un sort que le site a ancré à un mot-clé de l'import : sa définition, sa couleur et son icône étaient alors celles du mot-clé (contrat C0)
        const logique = ['page', 'sort'].includes(e.table) ? { definition: 'description', couleur: 'couleur', icone: 'icone' }[c] : undefined;
        const ancrage = logique && ops.find((o) => 'mot_cle_id' in o.apres && o.avant.mot_cle_id === null);
        const dImport = ancrage ? texteDImport('mot_cle', { id: ancrage.apres.mot_cle_id }, logique) : texteDImport(e.table, e.cle, c);
        assert.equal(dImport, h.valeurDImport(e.table, e.cle, c), `${e.table} ${e.texte} ${c}`);
        comparees += 1;
      }
    }
    if (!h.vide) assert.ok(comparees > 0, 'des cellules comparées');
  } finally {
    courante.close();
  }
  // l'état d'après la migration 0093 : les lots de sa liste restent (leur historique aussi), tout autre lot est défait
  const garder = lotsAvant('0093');
  const apres = baseDImport({ garder });
  assert.notEqual(apres, imp);
  // hors des lots gardés, seules restent les traces qui font partie de l'import (R275 : source, migration, code)
  for (const [lot, nature] of lotsDe(apres)) assert.ok(garder.has(lot) || !DEFAITES.includes(nature), `${lot} (${nature})`);
  assert.ok(chargerReglesDeFiche(apres).classes.length > 0);
});

test('texteDImport, migration 0136 : une colonne logique d’un mot-clé (libelle, url, description, couleur, icone) se lit sur son élément ; une autre colonne absente reste une erreur', () => {
  const imp = baseDImport();
  // un mot-clé de chaque sorte d'élément que la base d'import connaît : sa page, son sort, son repère
  const ids = [
    ligne(imp, 'SELECT mot_cle_id AS id FROM page WHERE mot_cle_id IS NOT NULL ORDER BY mot_cle_id LIMIT 1'),
    ligne(imp, 'SELECT mot_cle_id AS id FROM sort WHERE mot_cle_id IS NOT NULL ORDER BY mot_cle_id LIMIT 1'),
    ligne(imp, 'SELECT mot_cle_id AS id FROM repere ORDER BY mot_cle_id LIMIT 1'),
  ].filter(Boolean).map((l) => l.id);
  assert.ok(ids.length, 'des mots-clés à lire');
  for (const id of ids) {
    const m = lireUnMotCle(imp, id);
    for (const c of ['libelle', 'url', 'description', 'couleur', 'icone']) assert.equal(texteDImport('mot_cle', { id }, c), m[c], `mot_cle ${id} ${c}`);
    assert.equal(texteDImport('mot_cle', { id }, 'cle'), m.cle, 'une colonne en place se lit dans la table');
  }
  const absent = ligne(imp, 'SELECT max(id) + 1 AS id FROM mot_cle').id;
  assert.equal(texteDImport('mot_cle', { id: absent }, 'libelle'), undefined, 'un mot-clé absent de l’import');
  assert.throws(() => texteDImport('mot_cle', { id: ids[0] }, 'inconnue'), /colonne absente/);
  assert.throws(() => texteDImport('page', { id: 'x' }, 'libelle'), /colonne absente/, 'seul un mot-clé a des colonnes logiques');
});

test('remettreDepuisLImport : une ligne supprimée revient telle qu’à l’import, avec ce qu’elle cite et ce qui la compose ; présente, rien ne change', (t) => {
  // une copie de l'import dont on retire un métier, sa page et ses bonus (comme le site de dev, qui les supprime ensemble)
  const chemin = fichierTemporaire('maverick.db', 'remettre-depuis-l-import', { t });
  copyFileSync(cheminDImport(), chemin);
  const db = new DatabaseSync(chemin);
  t.after(() => db.close());
  const dImport = baseDImport();
  const id = dImport.prepare('SELECT m.id FROM metier m WHERE EXISTS (SELECT 1 FROM metier_bonus b WHERE b.metier_id = m.id) ORDER BY m.id LIMIT 1').get().id;
  const etat = (base) => [
    base.prepare('SELECT * FROM metier WHERE id = ?').get(id), base.prepare('SELECT id, titre, corps_md FROM page WHERE id = ?').get(id),
    base.prepare('SELECT * FROM metier_bonus WHERE metier_id = ? ORDER BY rang, option').all(id),
  ].map((x) => JSON.stringify(x));
  const avant = etat(dImport);
  db.exec('PRAGMA foreign_keys = OFF');
  for (const sql of ['DELETE FROM metier_bonus WHERE metier_id = ?', 'DELETE FROM metier WHERE id = ?', 'DELETE FROM page WHERE id = ?']) db.prepare(sql).run(id);
  db.exec('PRAGMA foreign_keys = ON');
  assert.notDeepEqual(etat(db), avant);
  const remises = remettreDepuisLImport(db, 'metier', { id });
  assert.ok(remises >= 3, `${remises} lignes remises : la page, le métier, ses bonus`);
  assert.deepEqual(etat(db), avant);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [], 'aucune référence rompue');
  assert.equal(remettreDepuisLImport(db, 'metier', { id }), 0, 'déjà là : rien');
  assert.throws(() => remettreDepuisLImport(db, 'metier', { id: 'metiers/absent-de-l-import' }), /absente de la base d'import/);
  assert.throws(() => remettreDepuisLImport(db, 'metier', { colonne_inconnue: 'x' }), /clé inconnue/);
});

test('defaireLeSite : une ligne de référence (trace source) qui cite une ligne créée par le site est retirée avec elle ; sans cette dépendance elle reste', (t) => {
  const db = copieDImport(t);
  const modele = ligne(db, 'SELECT * FROM arme ORDER BY id LIMIT 1');
  const [magieA, magieB] = db.prepare('SELECT id FROM magie ORDER BY id LIMIT 2').all().map((m) => m.id);
  const armeDuSite = 'ressources/armes#arme:essai:cascade-site';
  const elementaire = (id, arme, magie) => ({ id, arme_id: arme, magie_id: magie, nom: 'Essai', deux_mains: 0, bonus_degats: 1, portee_min: null, portee_max: null,
    effet_brut: 'Essai', capacite_nom: null, capacite_mode: null, capacite_texte: null, ordre: 1, remarque: null });
  const liee = elementaire('essai#cascade-liee', armeDuSite, magieA);
  const libre = elementaire('essai#cascade-libre', modele.id, magieB);
  const LOT_SITE = '2026-11-01T10:00:00.000Z-cascade-site';
  const LOT_SOURCE = '2026-11-02T10:00:00.000Z-cascade-source';
  noter(db, { lot: LOT_SITE, rang: 1, faitLe: '2026-11-01T10:00:00Z', table: 'arme', cle: { id: armeDuSite }, operation: 'inserer', apres: { ...modele, id: armeDuSite, nom: 'Essai cascade', nom_cle: 'essai-cascade' } });
  noter(db, { lot: LOT_SOURCE, rang: 1, faitLe: '2026-11-02T10:00:00Z', nature: 'source', table: 'arme_elementaire', cle: { id: liee.id }, operation: 'inserer', apres: liee });
  noter(db, { lot: LOT_SOURCE, rang: 2, faitLe: '2026-11-02T10:00:00Z', nature: 'source', table: 'arme_elementaire_degats', cle: { arme_elementaire_id: liee.id, type_degats: 'frappe' }, operation: 'inserer',
    apres: { arme_elementaire_id: liee.id, type_degats: 'frappe' } });
  noter(db, { lot: LOT_SOURCE, rang: 3, faitLe: '2026-11-02T10:00:00Z', nature: 'source', table: 'arme_elementaire', cle: { id: libre.id }, operation: 'inserer', apres: libre });
  assert.deepEqual(defaireLeSite(db), []);
  const nombre = (table, ou, ...p) => db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${ou}`).get(...p).n;
  assert.equal(nombre('arme', 'id = ?', armeDuSite), 0, 'l’arme créée par le site est défaite');
  assert.equal(nombre('arme_elementaire', 'id = ?', liee.id), 0, 'la ligne de référence qui la cite part avec elle');
  assert.equal(nombre('arme_elementaire_degats', 'arme_elementaire_id = ?', liee.id), 0, 'de proche en proche, jusqu’à ses propres dépendantes (table sans rowid)');
  assert.equal(nombre('arme_elementaire', 'id = ?', libre.id), 1, 'une ligne de référence sans dépendance du site reste');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});
