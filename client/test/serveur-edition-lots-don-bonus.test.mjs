// Un lot de changements qui écrit des bonus chiffrés de dons (don_bonus, décision R502 ; serveur/edition-lots.mjs, serveur/edition-don-bonus.mjs) : insérés avec
// un numéro que le service donne, modifiés, retirés, avec les mêmes refus en clair que sur le site, puis annulés à l'identique ; chaque ligne se nomme par son don.
// Les dons sont pris par structure (les premiers de leur table), les valeurs sont celles du test.
//   node --test test/serveur-edition-lots-don-bonus.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, annulerUneLigne, appliquer, deposer, lire, traduire } from '../serveur/edition-lots.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-lots-don-bonus');
const ouvertes = [];
after(() => ouvertes.forEach((db) => db.close()));

const COLONNES = ['id', 'capacite_id', 'entree_id', 'race_don_id', 'cible', 'arme_famille_id', 'valeur', 'pas', 'niveaux', 'condition'];
/** Une ligne entière de don_bonus. */
const bonus = (valeurs) => ({ ...Object.fromEntries(COLONNES.map((c) => [c, null])), ...valeurs });
const inserer = (jeton, valeurs) => ({ table: 'don_bonus', cle: { id: { $numero: jeton } }, operation: 'inserer', apres: bonus({ id: { $numero: jeton }, ...valeurs }) });
const modifier = (ligne, apres) => ({ table: 'don_bonus', cle: { id: ligne.id }, operation: 'modifier', avant: Object.fromEntries(Object.keys(apres).map((c) => [c, ligne[c]])), apres });
const retirer = (table, ligne) => ({ table, cle: { id: ligne.id }, operation: 'supprimer', avant: ligne });

/** Une base d'essai : trois bonus en place sur deux dons, sans ceux du contenu, et les outils du test. */
function monde(nom) {
  const db = ouvrirBaseVivante(copieDeLaBaseLegere(racine, nom));
  ouvertes.push(db);
  assert.ok(db instanceof DatabaseSync);
  const un = (sql, ...p) => { const l = db.prepare(sql).get(...p); return l ? { ...l } : undefined; };
  const toutes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
  const [don, autre] = toutes("SELECT id, nom FROM capacite WHERE nature <> 'specialite' AND type = 'passif' ORDER BY id LIMIT 2");
  const donDeRace = un('SELECT * FROM race_don WHERE nom IS NOT NULL ORDER BY id');
  const entree = un("SELECT * FROM classe_annexe_entree WHERE type = 'passif' ORDER BY id");
  const [famille] = toutes('SELECT id, nom FROM arme_famille WHERE maitrisable = 1 ORDER BY ordre');
  const poser = (valeurs) => db.prepare(`INSERT INTO don_bonus (${COLONNES.map((c) => `"${c}"`).join(', ')}) VALUES (${COLONNES.map(() => '?').join(', ')})`)
    .run(...COLONNES.map((c) => bonus(valeurs)[c]));
  db.exec('DELETE FROM don_bonus');
  poser({ id: 1, capacite_id: don.id, cible: 'armure_am', valeur: 5 });
  poser({ id: 2, capacite_id: don.id, cible: 'portee_armes', arme_famille_id: famille.id, valeur: 2 });
  poser({ id: 3, capacite_id: autre.id, cible: 'sante', valeur: 0, pas: 2, niveaux: 5 });
  const m = {
    db, un, toutes, don, autre, donDeRace, entree, famille,
    lignes: () => toutes('SELECT * FROM don_bonus ORDER BY id'),
    ligne: (id) => un('SELECT * FROM don_bonus WHERE id = ?', id),
    deposer: async (operations) => {
      const { id } = await deposer(() => db, { format: 'maverick-lot/1', titre: 'Bonus d’essai', nature: 'decision', decision: 'R502', operations },
        { enArrierePlan: false, dossier: join(racine, `essais-${nom}`), controle: { ouvertHorsEdition: true } });
      return lire(db, id);
    },
  };
  return m;
}
const applicable = (lot) => assert.equal(lot.essai.verdict, 'applicable', JSON.stringify(lot.essai.operations));

test('R502 — un lot insère plusieurs bonus (numéros donnés par le service), en modifie et en retire ; annulé, tout revient à l’identique', async () => {
  const m = monde('tout');
  const avant = m.lignes();
  const lot = await m.deposer([
    inserer('a', { capacite_id: m.autre.id, cible: 'armure_am', valeur: 4 }),
    inserer('b', { entree_id: m.entree.id, cible: 'initiative', valeur: 1, pas: 1, niveaux: 5 }),
    inserer('c', { race_don_id: m.donDeRace.id, cible: 'degats_armes', arme_famille_id: m.famille.id, valeur: -1, condition: 'sans_armure' }),
    modifier(m.ligne(1), { valeur: 6 }),
    // la cible n'est plus celle des armes : le service retire la famille lui-même, sans que le lot le dise
    modifier(m.ligne(2), { cible: 'vitesse_nage' }),
    retirer('don_bonus', m.ligne(3)),
  ]);
  applicable(lot);
  assert.equal((await appliquer(m.db, lot.id, {})).etat, 'applique');
  const numeros = m.un('SELECT bilan FROM lot_de_changements WHERE id = ?', lot.id);
  const donnes = JSON.parse(numeros.bilan).numeros.map((x) => x.numero);
  assert.equal(donnes.length, 3);
  assert.ok(donnes.every((n, i) => Number.isInteger(n) && n > (i ? donnes[i - 1] : 3)), `des numéros neufs, dans l’ordre du lot : ${donnes}`);
  assert.deepEqual(m.lignes(), [
    bonus({ id: 1, capacite_id: m.don.id, cible: 'armure_am', valeur: 6 }),
    bonus({ id: 2, capacite_id: m.don.id, cible: 'vitesse_nage', valeur: 2 }),
    bonus({ id: donnes[0], capacite_id: m.autre.id, cible: 'armure_am', valeur: 4 }),
    bonus({ id: donnes[1], entree_id: m.entree.id, cible: 'initiative', valeur: 1, pas: 1, niveaux: 5 }),
    bonus({ id: donnes[2], race_don_id: m.donDeRace.id, cible: 'degats_armes', arme_famille_id: m.famille.id, valeur: -1, condition: 'sans_armure' }),
  ]);
  assert.equal((await annuler(m.db, lot.id, {})).etat, 'annule');
  assert.deepEqual(m.lignes(), avant, 'annulé : les lignes d’avant, famille d’armes comprise');
  // un numéro d'un lot annulé n'est jamais redonné
  const suivant = await m.deposer([inserer('z', { capacite_id: m.autre.id, cible: 'chakra', valeur: 1 })]);
  assert.ok(suivant.essai.numeros[0].numero > donnes[2], `${suivant.essai.numeros[0].numero} après ${donnes[2]}`);
});

test('R502 — chaque ligne d’un lot se reconnaît : le bonus par son don, sa famille par son nom, jamais par un numéro', async () => {
  const m = monde('noms');
  const lot = await m.deposer([
    inserer('a', { race_don_id: m.donDeRace.id, cible: 'degats_armes', valeur: 1, condition: 'sans_armure' }),
    modifier(m.ligne(2), { valeur: 3 }),
    retirer('don_bonus', m.ligne(1)),
  ]);
  applicable(lot);
  const noms = lot.essai.operations.map((o) => o.apercu.ligne);
  assert.equal(noms[0], `Bonus d’un don « ${m.donDeRace.nom} » : Dégâts des armes, sans armure portée`);
  assert.ok(noms[1].startsWith(`Bonus d’un don « ${m.don.nom} » : Portée des armes (`), noms[1]);
  assert.ok(noms[1].toLocaleLowerCase('fr').endsWith(`(${m.famille.nom.toLocaleLowerCase('fr')})`), noms[1]);
  assert.equal(noms[2], `Bonus d’un don « ${m.don.nom} » : Armure magique (AM) de base`);
  // appliqué : les mêmes noms, là où une ligne s'annule seule (R291)
  await appliquer(m.db, lot.id, {});
  const lignes = lire(m.db, lot.id).lignes;
  assert.deepEqual(lignes.map((l) => l.ligne).sort(), [...noms].sort());
  // une seule ligne annulée : le bonus retiré revient avec son numéro
  const retiree = lignes.find((l) => l.ligne === noms[2]);
  await annulerUneLigne(m.db, lot.id, retiree.n, {});
  assert.deepEqual(m.ligne(1), bonus({ id: 1, capacite_id: m.don.id, cible: 'armure_am', valeur: 5 }));
});

test('R502 — un bonus mal formé d’un lot est refusé avec les mots du site, et n’empêche pas les autres de garder leur numéro', async () => {
  const m = monde('refus');
  const lot = await m.deposer([
    inserer('a', { capacite_id: m.don.id, cible: 'sante', valeur: 0 }),
    inserer('b', { capacite_id: m.don.id, cible: 'armure_am', valeur: 1 }),
    inserer('c', { cible: 'sante', valeur: 1 }),
    inserer('d', { capacite_id: m.don.id, cible: 'chakra', valeur: 3 }),
    modifier(m.ligne(3), { pas: null }),
  ]);
  const raisons = lot.essai.operations.map((o) => o.raison ?? o.message ?? null);
  assert.match(raisons[0], /vaut 0/);
  assert.match(raisons[1], /donne déjà ce bonus : Armure magique \(AM\) de base \+5/);
  assert.match(raisons[2], /à quel don/);
  assert.match(raisons[4], /vont ensemble/);
  // la quatrième s'écrirait, sous le numéro que le lot lui a donné : les refus d'avant ne le décalent pas
  assert.ok(!raisons[3], JSON.stringify(lot.essai.operations[3]));
  // une colonne que la table n'a pas
  await assert.rejects(m.deposer([{ ...inserer('a', {}), apres: { ...bonus({ id: { $numero: 'a' }, capacite_id: m.don.id, cible: 'sante', valeur: 1 }), autre: 1 } }]), (e) => e.statut === 400 && /autre/.test(`${e.message} ${JSON.stringify(e.details ?? null)}`));
});

test('R502 — un lot qui retire un don de race ou une entrée du tableau annexe retire ses bonus avant lui, notés : l’annulation les remet', async () => {
  const m = monde('parents');
  const pose = await m.deposer([
    inserer('a', { race_don_id: m.donDeRace.id, cible: 'sante', valeur: 3 }),
    inserer('b', { entree_id: m.entree.id, cible: 'chakra', valeur: 2 }),
    inserer('c', { entree_id: m.entree.id, cible: 'sante', valeur: 1 }),
  ]);
  applicable(pose);
  await appliquer(m.db, pose.id, {});
  // aucune des deux tables n'a d'entité au service : ces lignes partent par la voie générique du journal
  for (const [table, colonne, ligne] of [['race_don', 'race_don_id', m.donDeRace], ['classe_annexe_entree', 'entree_id', m.entree]]) {
    assert.deepEqual(traduire(retirer(table, ligne)).ops.map((o) => o.op), ['ecrire_supprimer'], table);
    const avant = m.lignes();
    const siens = avant.filter((b) => b[colonne] === ligne.id);
    const lot = await m.deposer([retirer(table, ligne)]);
    applicable(lot);
    await appliquer(m.db, lot.id, {});
    assert.deepEqual(m.lignes(), avant.filter((b) => b[colonne] !== ligne.id), table);
    const notes = m.toutes("SELECT table_nom, cle, avant FROM modification WHERE lot_id = (SELECT lot_id FROM lot_de_changements WHERE id = ?) AND operation = 'supprimer' ORDER BY rang", lot.id);
    assert.deepEqual(notes.slice(0, siens.length + 1).map((n) => [n.table_nom, JSON.parse(n.cle).id]), [...siens.map((b) => ['don_bonus', b.id]), [table, ligne.id]], `${table} : ses bonus notés, puis lui`);
    assert.deepEqual(JSON.parse(notes[0].avant), siens[0], 'en entier');
    await annuler(m.db, lot.id, {});
    assert.deepEqual(m.lignes(), avant, table);
    assert.deepEqual(m.un(`SELECT * FROM "${table}" WHERE id = ?`, ligne.id), ligne);
  }
});

test('R502 — un lot qui a changé un bonus s’annule même si son don n’est plus un passif ; écrire ce bonus reste refusé', async () => {
  const m = monde('plus-un-passif');
  const avant = m.lignes();
  const poser = async () => {
    const lot = await m.deposer([modifier(m.ligne(1), { valeur: 6 }), modifier(m.ligne(3), { pas: 4 })]);
    applicable(lot);
    await appliquer(m.db, lot.id, {});
    return lot.id;
  };
  const typer = (type) => m.db.prepare('UPDATE capacite SET type = ? WHERE id = ?').run(type, m.don.id);
  // la ligne seule, puis le lot entier : l'annulation remet la valeur d'avant, elle n'en choisit pas une
  const seule = await poser();
  typer('action');
  await annulerUneLigne(m.db, seule, 1, {});
  assert.equal(m.ligne(1).valeur, 5);
  const refuse = await m.deposer([modifier(m.ligne(1), { valeur: 7 })]);
  assert.match(refuse.essai.operations[0].raison ?? refuse.essai.operations[0].message, /n’est pas un passif/);
  await annuler(m.db, seule, {});
  assert.deepEqual(m.lignes(), avant);
  typer('passif');
  const entier = await poser();
  typer('action');
  assert.equal((await annuler(m.db, entier, {})).etat, 'annule');
  assert.deepEqual(m.lignes(), avant);
});

test('R502 — un lot crée un don avec ses bonus', async () => {
  const m = monde('don-neuf');
  // un don d'essai à une place libre de sa classe, décrit comme le service l'écrit
  const { classe_id: classe, ligne } = m.un('SELECT classe_id, max(ligne) AS ligne FROM capacite GROUP BY classe_id ORDER BY classe_id');
  const nom = 'Don d’essai à bonus';
  const id = `capacites/${classe.slice('classes/'.length)}-don-dessai-a-bonus`;
  const operations = (idDuDon) => [
    {
      table: 'capacite', cle: { id: idDuDon }, operation: 'inserer', apres: {
        id: idDuDon, classe_id: classe, specialite_id: null, niveau: 1, nature: 'classe', ligne: ligne + 1, rang: 1, nom, type_brut: 'Passif', effet: null,
      },
    },
    inserer('a', { capacite_id: idDuDon, cible: 'armure_ap', valeur: 2 }),
  ];
  const lot = await m.deposer(operations(id));
  applicable(lot);
  await appliquer(m.db, lot.id, {});
  assert.deepEqual(m.toutes('SELECT capacite_id, cible, valeur FROM don_bonus WHERE capacite_id = ?', id), [{ capacite_id: id, cible: 'armure_ap', valeur: 2 }]);
  await annuler(m.db, lot.id, {});
  assert.equal(m.lignes().length, 3);
  assert.equal(m.un('SELECT count(*) AS n FROM capacite WHERE id = ?', id).n, 0);
});
