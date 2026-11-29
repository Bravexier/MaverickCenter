// Le type et les synonymes d'un mot-clé dans un lot de changements (migration 0137, docs/chantier-type-et-synonymes.md, §3 et §4 ; serveur/edition-lots.mjs) :
//   - `mot_cle_categorie` et `mot_cle_synonyme` restent des tables LOGIQUES du format `maverick-lot/1` : un lot qui les écrit reste valide, le service les traduit
//     (une ligne de `mot_cle_categorie` pose `mot_cle.categorie_id` ; une ligne de `mot_cle_synonyme` est une ligne de `synonyme` sur l'élément du mot-clé) ;
//   - un mot-clé a toujours un seul type : retirer le seul sans en poser un autre, ou en avoir deux à la fin du lot, est refusé en le disant ;
//   - une ligne ANCIENNE du journal (d'avant la 0137) s'annule par la table d'aujourd'hui ; ce qui n'a plus rien à remettre le dit, jamais un refus (R291).
// Aucune valeur de règle figée : les mots-clés sont ceux que le test pose, les catégories se prennent par ordre d'id.
//   node --test test/serveur-edition-lots-type-et-synonymes.test.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { deposer as deposerLot, traduire } from '../serveur/edition-lots.mjs';
import { controlerLeLot, FORMAT_DU_LOT, TABLES_LOGIQUES_DES_LOTS } from '../src/lib/lot-de-changements.mjs';
import { elementDuSynonyme } from '../src/lib/mots-cles-db.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { poserUnMotCle } from './aide-mots-cles.mjs';

const racine = dossierTemporaire('edition-lots-type-et-synonymes');
const JSON_ = { 'content-type': 'application/json' };
let n = 0;

/** Une base vivante neuve (règles de l'import) et le service qui l'écrit ; l'essai tourne dans le fil du service. */
function nouvelle() {
  const chemin = preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, `b${(n += 1)}`) }).chemin;
  const db = ouvrirBaseVivante(chemin);
  const service = { base: () => db, etat: () => ({}), edition: true, journal: () => {}, lots: { enArrierePlan: false } };
  const appel = async (methode, adresse, corps) => traiter({ methode, chemin: adresse, entetes: JSON_, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  const un = (sql, ...p) => {
    const l = db.prepare(sql).get(...p);
    return l ? { ...l } : undefined;
  };
  const tout = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
  return { db, chemin, service, appel, un, tout };
}
const ok = (r, statut = 200) => {
  assert.equal(r.statut, statut, JSON.stringify(r.corps));
  return r.corps;
};
const unLot = (operations, plus = {}) => ({ format: FORMAT_DU_LOT, titre: `Lot du type et des synonymes ${(n += 1)}`, nature: 'code', operations, ...plus });
const adresse = (id, suite = '') => `/api/edition/lots/${id}/${suite}`;

/** Dépose (les tables logiques sont hors édition : l'option de test les ouvre, comme le site de dev) puis applique ; rend la proposition essayée et l'application. */
async function appliquer(m, lot) {
  const proposition = await deposerLot(() => m.db, lot, { enArrierePlan: false, controle: { ouvertHorsEdition: true } });
  assert.notEqual(proposition.verdict, 'a_corriger', JSON.stringify(proposition.essai?.operations?.map((o) => o.message ?? o.etat)));
  return { proposition, applique: ok(await m.appel('POST', adresse(proposition.id, 'appliquer/'), {})) };
}
/** Le motif du refus d'un lot (essai à blanc), ou null s'il est applicable. */
async function refusDe(m, lot) {
  const proposition = await deposerLot(() => m.db, lot, { enArrierePlan: false, controle: { ouvertHorsEdition: true } });
  return proposition.verdict === 'a_corriger' ? proposition.essai.operations.filter((o) => o.etat === 'refusee').map((o) => o.message) : null;
}

const ligneDeType = (motCle, categorie, operation = 'inserer') => ({
  table: 'mot_cle_categorie', cle: { mot_cle_id: motCle, categorie_id: categorie }, operation,
  ...(operation === 'inserer' ? { apres: { mot_cle_id: motCle, categorie_id: categorie } } : { avant: { mot_cle_id: motCle, categorie_id: categorie } }),
});
const ecriture = (libelle) => libelle.toLowerCase().replaceAll(' ', '-');
const valeursDuSynonyme = (motCle, libelle, id, ordre) => ({ id, mot_cle_id: motCle, libelle, libelle_cle: ecriture(libelle), ordre });
const typeDe = (m, id) => m.un('SELECT categorie_id AS c FROM mot_cle WHERE id = ?', id)?.c;
const synonymesDe = (m, id) => m.tout('SELECT id, libelle, libelle_cle, ordre FROM v_mot_cle_synonyme WHERE mot_cle_id = ? ORDER BY ordre, id', id);
/** Deux catégories distinctes de la base (par ordre d'id). */
const deuxCategories = (m) => m.tout('SELECT id FROM categorie_mot_cle ORDER BY id LIMIT 3').map((c) => c.id);

test('les tables logiques : un lot qui les écrit est valide sur une base qui ne les a plus, avec leur structure d’alors', () => {
  const lot = unLot([ligneDeType(1, 2), { table: 'mot_cle_synonyme', cle: { id: { $numero: 's' } }, operation: 'inserer', apres: { ...valeursDuSynonyme(1, 'Zqxw un', { $numero: 's' }, 0) } }]);
  // la base ne connaît aucune des deux tables
  const sansElles = () => null;
  assert.deepEqual(controlerLeLot(lot, { structure: sansElles, ouvertHorsEdition: true }), { valide: true, erreurs: [] });
  assert.ok(Object.keys(TABLES_LOGIQUES_DES_LOTS).every((t) => ['mot_cle_categorie', 'mot_cle_synonyme'].includes(t)));
  // une colonne qu'elles n'ont pas, une clé incomplète : refusées comme sur une vraie table
  const mauvais = unLot([{ table: 'mot_cle_categorie', cle: { mot_cle_id: 1 }, operation: 'inserer', apres: { mot_cle_id: 1, couleur: 'x' } }]);
  const { valide, erreurs } = controlerLeLot(mauvais, { structure: sansElles, ouvertHorsEdition: true });
  assert.equal(valide, false);
  assert.ok(erreurs.length >= 1);
  // le dépôt ordinaire (sans l'option de test) les refuse comme toute table hors édition : leur statut n'a pas changé
  assert.equal(controlerLeLot(lot, { structure: sansElles }).valide, false);
});

test('traduire : une ligne de type pose la colonne du mot-clé, une ligne de synonyme est une ligne de `synonyme` ; sans le marqueur logique, la voie générique d’avant', () => {
  const type = traduire(ligneDeType(7, 3), { logique: true });
  assert.deepEqual(type.ops, [{ op: 'ecrire_modifier', table: 'mot_cle', cle: { id: 7 }, valeurs: { categorie_id: 3 } }]);
  const synonyme = valeursDuSynonyme(7, 'Zqxw deux', 11, 1);
  const insere = traduire({ table: 'mot_cle_synonyme', cle: { id: 11 }, operation: 'inserer', apres: synonyme }, { logique: true });
  assert.deepEqual(insere.ops.map((o) => [o.op, o.table, o.logique]), [['ecrire_inserer', 'synonyme', true]]);
  assert.deepEqual(traduire({ table: 'mot_cle_synonyme', cle: { id: 11 }, operation: 'supprimer', avant: synonyme }, { logique: true }).ops,
    [{ op: 'ecrire_supprimer', table: 'synonyme', cle: { id: 11 } }]);
  // une base d'avant la 0137 : les deux tables existent, la voie générique les écrit
  assert.deepEqual(traduire(ligneDeType(7, 3)).ops.map((o) => [o.op, o.table]), [['ecrire_inserer', 'mot_cle_categorie']]);
  // un mot-clé créé reçoit le type de sa ligne ; sans ligne de type, le lot est refusé en le disant
  const creation = { table: 'mot_cle', cle: { id: 7 }, operation: 'inserer', apres: { id: 7, libelle: 'Zqxw' } };
  assert.deepEqual(traduire(creation, { type: () => 3 }).ops[0].valeurs.categories, [3]);
  assert.match(traduire(creation, { type: () => undefined }).refus, /type/);
});

test('créer un mot-clé par lot : il naît avec le type de sa ligne `mot_cle_categorie`, rien n’est écrit deux fois ; sans cette ligne, le lot est refusé', async () => {
  const m = nouvelle();
  const [premiere] = deuxCategories(m);
  const creation = (jeton) => ({ table: 'mot_cle', cle: { id: { $numero: jeton } }, operation: 'inserer', apres: { id: { $numero: jeton }, libelle: `Zqxw cree ${jeton}`, verrou: 0 } });
  const sans = await refusDe(m, unLot([creation('a')]));
  assert.ok(sans?.some((message) => /type/.test(message)), JSON.stringify(sans));

  const { applique } = await appliquer(m, unLot([creation('a'), ligneDeType({ $numero: 'a' }, premiere)]));
  const id = applique.bilan.numeros.find((x) => x.table === 'mot_cle').numero;
  assert.equal(typeDe(m, id), premiere);
  assert.ok(m.un('SELECT 1 AS x FROM v_mot_cle WHERE id = ?', id));
});

test('changer le type d’un mot-clé : la ligne insérée remplace la ligne retirée, dans l’un ou l’autre ordre ; les clés se recalculent', async () => {
  const m = nouvelle();
  const [x, y, z] = deuxCategories(m);
  const motCle = poserUnMotCle(m.db, { libelle: 'Zqxw reclasse', categorie_id: x });
  assert.equal(typeDe(m, motCle), x);
  await appliquer(m, unLot([ligneDeType(motCle, x, 'supprimer'), ligneDeType(motCle, y)]));
  assert.equal(typeDe(m, motCle), y, 'retirer l’ancien puis poser le nouveau');
  await appliquer(m, unLot([ligneDeType(motCle, z), ligneDeType(motCle, y, 'supprimer')]));
  assert.equal(typeDe(m, motCle), z, 'poser le nouveau puis retirer l’ancien');
  const journal = m.tout("SELECT table_nom, operation FROM modification WHERE table_nom IN ('mot_cle', 'mot_cle_categorie') AND json_extract(cle, '$.id') = ? OR json_extract(cle, '$.mot_cle_id') = ?", motCle, motCle);
  assert.ok(journal.every((l) => l.table_nom === 'mot_cle'), 'le journal note la colonne du mot-clé, jamais une table qui n’existe plus');
});

test('un mot-clé a toujours un seul type : retirer le seul sans en poser un autre, ou en avoir deux, est refusé en le disant', async () => {
  const m = nouvelle();
  const [x, y, z] = deuxCategories(m);
  const motCle = poserUnMotCle(m.db, { libelle: 'Zqxw sans type', categorie_id: x });
  const retire = await refusDe(m, unLot([ligneDeType(motCle, x, 'supprimer')]));
  assert.ok(retire?.some((message) => /plus de type/.test(message)), JSON.stringify(retire));
  const deux = await refusDe(m, unLot([ligneDeType(motCle, y), ligneDeType(motCle, z)]));
  assert.ok(deux?.some((message) => /seul type/.test(message)), JSON.stringify(deux));
  assert.equal(typeDe(m, motCle), x, 'rien n’a été écrit');
});

test('les synonymes : insérer, modifier, retirer par un lot, sur l’élément du mot-clé, mêmes id, écriture, clé d’écriture et rang', async () => {
  const m = nouvelle();
  const motCle = poserUnMotCle(m.db, { libelle: 'Zqxw avec synonymes' });
  const element = elementDuSynonyme(m.db, motCle);
  assert.ok(element && element.repere_id === motCle, 'un mot-clé nu a son repère pour élément');
  const ligne = (jeton, libelle, ordre) => ({ table: 'mot_cle_synonyme', cle: { id: { $numero: jeton } }, operation: 'inserer', apres: valeursDuSynonyme(motCle, libelle, { $numero: jeton }, ordre) });
  const { applique } = await appliquer(m, unLot([ligne('a', 'Zqxw syn un', 0), ligne('b', 'Zqxw syn deux', 1)]));
  const [un, deux] = applique.bilan.numeros.map((x) => x.numero);
  assert.deepEqual(synonymesDe(m, motCle), [
    { id: un, libelle: 'Zqxw syn un', libelle_cle: ecriture('Zqxw syn un'), ordre: 0 }, { id: deux, libelle: 'Zqxw syn deux', libelle_cle: ecriture('Zqxw syn deux'), ordre: 1 },
  ]);
  assert.deepEqual(m.un('SELECT page_id, sort_id, repere_id FROM synonyme WHERE id = ?', un), { page_id: null, sort_id: null, repere_id: motCle }, 'écrit sur l’élément, jamais sur une table de mots-clés');
  // modifier : le rang et l'écriture
  await appliquer(m, unLot([{ table: 'mot_cle_synonyme', cle: { id: deux }, operation: 'modifier', avant: { ordre: 1 }, apres: { ordre: 5 } }]));
  assert.equal(m.un('SELECT ordre FROM synonyme WHERE id = ?', deux).ordre, 5);
  // retirer
  await appliquer(m, unLot([{ table: 'mot_cle_synonyme', cle: { id: un }, operation: 'supprimer', avant: valeursDuSynonyme(motCle, 'Zqxw syn un', un, 0) }]));
  assert.deepEqual(synonymesDe(m, motCle).map((s) => s.id), [deux]);
  // la numérotation ne revient pas en arrière : le plafond de la table logique et celui de `synonyme` ont monté
  assert.ok(m.un("SELECT plafond FROM numero_donne WHERE table_nom = 'mot_cle_synonyme' AND colonne = 'id'").plafond >= deux);
  assert.ok(m.un("SELECT plafond FROM numero_donne WHERE table_nom = 'synonyme' AND colonne = 'id'").plafond >= deux);
});

test('un synonyme d’un mot-clé sans élément n’a nulle part où s’écrire : refusé en le disant, rien n’est écrit', async () => {
  const m = nouvelle();
  const motCle = poserUnMotCle(m.db, { libelle: 'Zqxw sans element' });
  m.db.exec('PRAGMA foreign_keys = OFF');
  m.db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(motCle);
  m.db.exec('PRAGMA foreign_keys = ON');
  assert.equal(elementDuSynonyme(m.db, motCle), null);
  const lot = unLot([{ table: 'mot_cle_synonyme', cle: { id: { $numero: 'a' } }, operation: 'inserer', apres: valeursDuSynonyme(motCle, 'Zqxw nulle part', { $numero: 'a' }, 0) }]);
  const refus = await refusDe(m, lot);
  assert.ok(refus?.some((message) => /élément/.test(message)), JSON.stringify(refus));
  assert.equal(m.un("SELECT count(*) AS n FROM synonyme WHERE libelle = 'Zqxw nulle part'").n, 0);
});

/** Un lot du journal d'AVANT la 0137 : ses lignes notent `mot_cle_categorie` et `mot_cle_synonyme`. `lignes` : { table, cle, operation, avant?, apres? }. Rend l'id du lot déposé. */
function ancienLot(m, lignes) {
  const journal = randomUUID();
  const depose = randomUUID();
  const instant = '2026-11-01T10:00:00Z';
  m.db.prepare("INSERT INTO modification_lot (id, fait_le, resume, nature) VALUES (?, ?, 'Lot d’avant la 0137', 'code')").run(journal, instant);
  lignes.forEach((l, i) => {
    m.db.prepare('INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(journal, i + 1, l.table, JSON.stringify(l.cle), l.operation, l.avant ? JSON.stringify(l.avant) : null, l.apres ? JSON.stringify(l.apres) : null, 'en_attente');
  });
  const contenu = { format: FORMAT_DU_LOT, titre: 'Lot d’avant la 0137', nature: 'code', operations: lignes.map((l) => ({ table: l.table, cle: l.cle, operation: l.operation, ...(l.avant ? { avant: l.avant } : {}), ...(l.apres ? { apres: l.apres } : {}) })) };
  m.db.prepare(`INSERT INTO lot_de_changements (id, depose_le, titre, nature, contenu, etat, decide_le, lot_id, bilan)
    VALUES (?, ?, 'Lot d’avant la 0137', 'code', ?, 'applique', ?, ?, '{}')`).run(depose, instant, JSON.stringify(contenu), instant, journal);
  return depose;
}
const poserUnSynonyme = (m, id, motCle, libelle, ordre) => {
  const e = elementDuSynonyme(m.db, motCle);
  m.db.prepare('INSERT INTO synonyme (id, page_id, sort_id, repere_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, e.page_id, e.sort_id, e.repere_id, libelle, ecriture(libelle), ordre);
};

test('annuler un lot d’avant la 0137 : le type revient par la colonne, le synonyme par sa ligne de `synonyme` ; ce qui n’a plus rien à remettre le dit, sans refus', async () => {
  const m = nouvelle();
  const [x, y, z] = deuxCategories(m);
  // un mot-clé reclassé de x en y par le lot d'avant (le type d'aujourd'hui est y)
  const reclasse = poserUnMotCle(m.db, { libelle: 'Zqxw annule type', categorie_id: y });
  // un type posé seul par le lot d'avant sur un mot-clé qui en avait plusieurs : rien à remettre aujourd'hui (un seul type, que ce lot ne remplace pas)
  const seul = poserUnMotCle(m.db, { libelle: 'Zqxw annule seul', categorie_id: z });
  // le synonyme que le lot d'avant avait posé, et celui d'un mot-clé que le lot avait retiré, parti depuis
  const avecSynonyme = poserUnMotCle(m.db, { libelle: 'Zqxw annule synonyme' });
  poserUnSynonyme(m, 970001, avecSynonyme, 'Zqxw ancien syn', 0);
  const parti = 970099;
  const lot = ancienLot(m, [
    { table: 'mot_cle_categorie', cle: { mot_cle_id: reclasse, categorie_id: x }, operation: 'supprimer', avant: { mot_cle_id: reclasse, categorie_id: x } },
    { table: 'mot_cle_categorie', cle: { mot_cle_id: reclasse, categorie_id: y }, operation: 'inserer', apres: { mot_cle_id: reclasse, categorie_id: y } },
    { table: 'mot_cle_categorie', cle: { mot_cle_id: seul, categorie_id: z }, operation: 'inserer', apres: { mot_cle_id: seul, categorie_id: z } },
    { table: 'mot_cle_synonyme', cle: { id: 970001 }, operation: 'inserer', apres: valeursDuSynonyme(avecSynonyme, 'Zqxw ancien syn', 970001, 0) },
    { table: 'mot_cle_synonyme', cle: { id: 970002 }, operation: 'supprimer', avant: valeursDuSynonyme(parti, 'Zqxw syn d’un parti', 970002, 0) },
  ]);

  const vu = ok(await m.appel('GET', adresse(lot, 'annulation/')));
  const etats = Object.fromEntries(vu.operations.map((o) => [`${o.table}:${o.genre}:${o.cle.id ?? o.cle.mot_cle_id}:${o.cle.categorie_id ?? ''}`, o.etat]));
  assert.equal(etats[`mot_cle_categorie:supprimer:${reclasse}:${x}`], 'remise', JSON.stringify(vu.operations.map((o) => [o.table, o.genre, o.etat, o.message])));
  assert.equal(etats[`mot_cle_categorie:inserer:${reclasse}:${y}`], 'deja');
  assert.equal(etats[`mot_cle_categorie:inserer:${seul}:${z}`], 'gardee');
  assert.equal(etats['mot_cle_synonyme:inserer:970001:'], 'remise');
  assert.equal(etats['mot_cle_synonyme:supprimer:970002:'], 'gardee');
  const dit = vu.operations.filter((o) => o.etat === 'gardee');
  assert.ok(dit.every((o) => /Rien à remettre/.test(o.message)), JSON.stringify(dit.map((o) => o.message)));
  assert.equal(typeDe(m, reclasse), y, 'l’aperçu n’écrit rien');

  ok(await m.appel('POST', adresse(lot, 'annuler/'), {}));
  assert.equal(typeDe(m, reclasse), x, 'le type d’avant le lot revient, par la colonne');
  assert.equal(typeDe(m, seul), z, 'rien à remettre : le type reste');
  assert.deepEqual(synonymesDe(m, avecSynonyme), [], 'le synonyme posé par le lot d’avant est retiré de `synonyme`');
});

test('annuler une ligne d’un lot d’avant la 0137 : le synonyme retiré revient sur l’élément d’aujourd’hui, le type retiré seul ne revient pas', async () => {
  const m = nouvelle();
  const [x, y] = deuxCategories(m);
  const motCle = poserUnMotCle(m.db, { libelle: 'Zqxw revient', categorie_id: y });
  const lot = ancienLot(m, [
    { table: 'mot_cle_synonyme', cle: { id: 970010 }, operation: 'supprimer', avant: valeursDuSynonyme(motCle, 'Zqxw revient syn', 970010, 2) },
    { table: 'mot_cle_categorie', cle: { mot_cle_id: motCle, categorie_id: x }, operation: 'supprimer', avant: { mot_cle_id: motCle, categorie_id: x } },
  ]);
  const vu = ok(await m.appel('GET', `${adresse(lot, 'lignes/1/annulation/')}`));
  assert.ok(vu.operations.some((o) => o.etat === 'remise'), JSON.stringify(vu.operations));
  ok(await m.appel('POST', adresse(lot, 'lignes/1/annuler/'), {}));
  assert.deepEqual(synonymesDe(m, motCle), [{ id: 970010, libelle: 'Zqxw revient syn', libelle_cle: ecriture('Zqxw revient syn'), ordre: 2 }]);
  assert.equal(m.un('SELECT repere_id FROM synonyme WHERE id = 970010').repere_id, motCle);
  // la ligne du type retiré seul : rien à remettre, dit comme tel (l'aperçu de la ligne, jamais un refus de l'aperçu)
  const type = ok(await m.appel('GET', adresse(lot, 'lignes/2/annulation/')));
  assert.ok(type.operations.every((o) => o.etat === 'gardee' && /Rien à remettre/.test(o.message)), JSON.stringify(type.operations));
  assert.equal(typeDe(m, motCle), y);
});
