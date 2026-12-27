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
import { enregistrer } from '../serveur/edition.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-lots-don-bonus');
const ouvertes = [];
after(() => ouvertes.forEach((db) => db.close()));

const COLONNES = ['id', 'capacite_id', 'entree_id', 'race_don_id', 'cible', 'arme_famille_id', 'valeur', 'pas', 'niveaux', 'condition', 'arme_genre', 'posture_id', 'mesure', 'zone', 'type_degats_id'];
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

/** Deux bonus de plus sur le premier don (nᵒˢ 4 et 5), posés sans passer par le journal. */
function deuxDePlus(m) {
  const poser = (id, cible, valeur) => m.db.prepare('INSERT INTO don_bonus (id, capacite_id, cible, valeur) VALUES (?, ?, ?, ?)').run(id, m.don.id, cible, valeur);
  poser(4, 'sante', 2);
  poser(5, 'barriere', 3);
}
/** Un changement fait à la main sur le site, noté au journal. */
const aLaMain = (m, operations) => enregistrer(m.db, { page: 'classes/', operations });
const deposerEtAppliquer = async (m, operations) => {
  const lot = await m.deposer(operations);
  applicable(lot);
  assert.equal((await appliquer(m.db, lot.id, {})).etat, 'applique');
  return lot;
};

test('R502, R291 — un lot qui remplace ou déplace un bonus s’annule : les places se libèrent avant d’être reprises', async () => {
  const remplacements = {
    'retirer puis ajouter le même bonus': (m) => [retirer('don_bonus', m.ligne(1)), inserer('a', { capacite_id: m.don.id, cible: 'armure_am', valeur: 6 })],
    'retirer puis passer un autre à sa place': (m) => [retirer('don_bonus', m.ligne(1)), modifier(m.ligne(4), { cible: 'armure_am' })],
    'deux cibles qui se suivent': (m) => [modifier(m.ligne(4), { cible: 'chakra' }), modifier(m.ligne(5), { cible: 'sante' })],
  };
  let n = 0;
  for (const [quoi, operations] of Object.entries(remplacements)) {
    const m = monde(`remplace-${n += 1}`);
    deuxDePlus(m);
    const avant = m.lignes();
    const lot = await deposerEtAppliquer(m, operations(m));
    assert.equal((await annuler(m.db, lot.id, {})).etat, 'annule', quoi);
    assert.deepEqual(m.lignes(), avant, quoi);
  }
});

test('R502, R291 — un bonus changé ou remis à la main après le lot est gardé en entier ; le reste du lot s’annule', async () => {
  const cas = {
    'remis après son retrait': {
      lot: (m) => retirer('don_bonus', m.ligne(1)),
      main: (m) => ({ op: 'creer', entite: 'don_bonus', valeurs: { capacite_id: m.don.id, cible: 'armure_am', valeur: 7 } }),
    },
    'progression posée par le lot, nombre de niveaux changé à la main': {
      lot: (m) => modifier(m.ligne(1), { pas: 1, niveaux: 5 }),
      main: () => ({ op: 'modifier', table: 'don_bonus', cle: { id: 1 }, valeurs: { niveaux: 10 } }),
    },
    'cible changée par le lot, progression ajoutée à la main': {
      lot: (m) => modifier(m.ligne(1), { cible: 'sante' }),
      main: () => ({ op: 'modifier', table: 'don_bonus', cle: { id: 1 }, valeurs: { pas: 1, niveaux: 5 } }),
    },
    'progression posée par le lot, valeur changée à la main': {
      lot: (m) => modifier(m.ligne(1), { pas: 1, niveaux: 5 }),
      main: () => ({ op: 'modifier', table: 'don_bonus', cle: { id: 1 }, valeurs: { valeur: 4 } }),
    },
    'le don donne de nouveau le bonus que le lot avait déplacé': {
      lot: (m) => modifier(m.ligne(1), { cible: 'sante' }),
      main: (m) => ({ op: 'creer', entite: 'don_bonus', valeurs: { capacite_id: m.don.id, cible: 'armure_am', valeur: 9 } }),
    },
  };
  let n = 0;
  for (const [quoi, { lot: changement, main }] of Object.entries(cas)) {
    const m = monde(`main-${n += 1}`);
    const temoin = m.ligne(3);
    const lot = await deposerEtAppliquer(m, [changement(m), modifier(temoin, { pas: 4 })]);
    aLaMain(m, [main(m)]);
    const attendues = m.lignes().map((b) => (b.id === temoin.id ? temoin : b));
    assert.equal((await annuler(m.db, lot.id, {})).etat, 'annule', quoi);
    assert.deepEqual(m.lignes(), attendues, quoi);
  }
});

test('R502 — un lot ne fait pas passer un bonus d’un don à un autre : refusé en clair', async () => {
  const m = monde('change-de-don');
  const vers = [
    { capacite_id: m.autre.id },
    { capacite_id: null, race_don_id: m.donDeRace.id },
    { capacite_id: null, entree_id: m.entree.id },
  ];
  for (const apres of vers) {
    const lot = await m.deposer([modifier(m.ligne(1), apres)]);
    assert.notEqual(lot.essai.verdict, 'applicable', JSON.stringify(apres));
    assert.match(JSON.stringify(lot.essai.operations), /ne change pas de don/, JSON.stringify(apres));
  }
});

test('R502 — la page d’un lot juge un bonus en entier : changé à la main dans une autre colonne, sa ligne ne s’annule pas seule', async () => {
  const m = monde('page-en-entier');
  const lot = await deposerEtAppliquer(m, [modifier(m.ligne(1), { valeur: 6 }), modifier(m.ligne(3), { pas: 4 })]);
  aLaMain(m, [{ op: 'modifier', table: 'don_bonus', cle: { id: 1 }, valeurs: { cible: 'chakra' } }]);
  const ligne = lire(m.db, lot.id).lignes.find((l) => l.n === 1);
  assert.deepEqual([ligne.etat, ligne.annulable_seule], ['modifiee_depuis', false]);
  assert.match(ligne.motif, /changé depuis/);
  assert.throws(() => annulerUneLigne(m.db, lot.id, 1, {}), (e) => e.statut === 409 && /changé depuis/.test(e.message));
  assert.equal(m.ligne(1).valeur, 6);
});

test('R502 — un lot qui remplace ou déplace un bonus : la ligne qui attend sa place le dit, et s’annule après celle qui l’occupe', async () => {
  for (const [quoi, liberer] of Object.entries({
    remplace: (m) => retirer('don_bonus', m.ligne(1)),
    deplace: (m) => modifier(m.ligne(1), { cible: 'sante' }),
  })) {
    const m = monde(`place-${quoi}`);
    const avant = m.lignes();
    const lot = await deposerEtAppliquer(m, [liberer(m), inserer('a', { capacite_id: m.don.id, cible: 'armure_am', valeur: 6 })]);
    const [ancienne, ajout] = lire(m.db, lot.id).lignes;
    assert.deepEqual([ancienne.etat, ancienne.annulable_seule, ancienne.depend_de], ['en_place', false, [ajout.n]], quoi);
    assert.match(ancienne.motif, /ne s’annule pas seule/, quoi);
    assert.equal(ajout.annulable_seule, true, quoi);
    assert.throws(() => annulerUneLigne(m.db, lot.id, ancienne.n, {}), (e) => e.statut === 409 && /ne s’annule pas seule/.test(e.message), quoi);
    annulerUneLigne(m.db, lot.id, ajout.n, {});
    annulerUneLigne(m.db, lot.id, ancienne.n, {});
    assert.deepEqual(m.lignes(), avant, quoi);
  }
});

test('R502 — la place prise à la main après le lot : la page et le refus de la ligne seule disent que le don donne déjà ce bonus', async () => {
  const m = monde('place-prise-a-la-main');
  const lot = await deposerEtAppliquer(m, [retirer('don_bonus', m.ligne(1)), modifier(m.ligne(3), { pas: 4 })]);
  aLaMain(m, [{ op: 'creer', entite: 'don_bonus', valeurs: { capacite_id: m.don.id, cible: 'armure_am', valeur: 9 } }]);
  const ligne = lire(m.db, lot.id).lignes.find((l) => l.genre === 'supprimer');
  assert.deepEqual([ligne.etat, ligne.annulable_seule], ['modifiee_depuis', false]);
  assert.match(ligne.motif, /donne déjà ce bonus/);
  assert.throws(() => annulerUneLigne(m.db, lot.id, ligne.n, {}), (e) => e.statut === 409 && /donne déjà ce bonus/.test(e.message));
});

test('R502 — un lot qui écrit deux fois un bonus, un autre passant entre les deux : annulé en entier', async () => {
  const m = monde('deux-ecritures');
  const avant = m.lignes();
  const lot = await deposerEtAppliquer(m, [
    modifier(m.ligne(1), { cible: 'initiative' }),
    modifier(m.ligne(2), { cible: 'armure_am' }),
    { table: 'don_bonus', cle: { id: 1 }, operation: 'modifier', avant: { valeur: 5 }, apres: { valeur: 9 } },
  ]);
  annuler(m.db, lot.id, {});
  assert.deepEqual(m.lignes(), avant);
});

test('R502, R291 — un lot écrit avant la migration 0199 (ses lignes sans les colonnes venues après) s’annule, ligne par ligne puis en entier', async () => {
  const m = monde('avant-0199');
  const avant = m.lignes();
  const lot = await m.deposer([
    inserer('a', { capacite_id: m.autre.id, cible: 'armure_am', valeur: 4 }),
    inserer('b', { entree_id: m.entree.id, cible: 'initiative', valeur: 1, pas: 1, niveaux: 5 }),
    modifier(m.ligne(1), { valeur: 6 }),
    retirer('don_bonus', m.ligne(3)),
  ]);
  applicable(lot);
  assert.equal((await appliquer(m.db, lot.id, {})).etat, 'applique');
  // le journal tel qu'il a été écrit avant la migration 0199 : ses lignes ne disent pas les colonnes venues depuis
  const venues = COLONNES.slice(COLONNES.indexOf('condition') + 1);
  const tables = m.toutes("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('modification', 'historique_modification')").map((t) => t.name);
  let vieillies = 0;
  for (const table of tables) {
    for (const image of ['avant', 'apres']) {
      vieillies += Number(m.db.prepare(`UPDATE ${table} SET ${image} = json_remove(${image}, ${venues.map((c) => `'$.${c}'`).join(', ')})
        WHERE table_nom = 'don_bonus' AND ${image} IS NOT NULL`).run().changes);
    }
  }
  assert.ok(vieillies >= 4, `des lignes du journal ramenées à l’ancienne forme : ${vieillies}`);

  const sansEcart = (etat) => assert.deepEqual(etat.bilan.annulation?.operations?.filter((o) => o.etat === 'gardee') ?? [], []);
  annulerUneLigne(m.db, lot.id, 1, {});
  assert.deepEqual(m.lignes().map((l) => [l.cible, l.valeur]), [['armure_am', 6], ['portee_armes', 2], ['initiative', 1]], 'la ligne insérée est retirée');
  sansEcart(await annuler(m.db, lot.id, {}));
  assert.deepEqual(m.lignes(), avant, 'aucune ligne jugée « changée depuis » : tout est remis, la ligne retirée comprise');
});

test('R502 — un lot de la forme d’avant la migration 0199 se rejoue : insertion, modification et retrait sans les colonnes venues après', async () => {
  const m = monde('rejoue-avant-0199');
  const ancienne = (ligne) => Object.fromEntries(Object.entries(ligne).slice(0, Object.keys(ligne).indexOf('condition') + 1));
  const insertion = inserer('a', { capacite_id: m.autre.id, cible: 'armure_am', valeur: 4 });
  const lot = await m.deposer([{ ...insertion, apres: ancienne(insertion.apres) }, modifier(m.ligne(1), { valeur: 6 }), retirer('don_bonus', ancienne(m.ligne(3)))]);
  applicable(lot);
  assert.equal((await appliquer(m.db, lot.id, {})).etat, 'applique');
  assert.deepEqual(m.lignes().map((l) => [l.cible, l.valeur, l.zone]), [['armure_am', 6, null], ['portee_armes', 2, null], ['armure_am', 4, null]]);
});

test('R506 à R510 — un lot écrit les limites d’un bonus, les nomme, et s’annule ligne par ligne', async () => {
  const m = monde('limites');
  const avant = m.lignes();
  const [posture] = m.toutes('SELECT id, nom FROM posture ORDER BY ordre');
  const lot = await m.deposer([
    inserer('a', { capacite_id: m.autre.id, cible: 'degats_armes', arme_genre: 'contact', valeur: 8, posture_id: posture.id }),
    inserer('b', { capacite_id: m.autre.id, cible: 'degats_subis', type_degats_id: 'glace', valeur: -6 }),
    inserer('c', { capacite_id: m.autre.id, cible: 'degats_sorts', valeur: 0, pas: 1, niveaux: 15, mesure: 'chakra' }),
    modifier(m.ligne(1), { zone: 'jambes' }),
    // la cible n'admet plus l'endroit ni la famille : le service vide les limites sans que le lot le dise
    modifier(m.ligne(2), { cible: 'vitesse_sol' }),
  ]);
  applicable(lot);
  const noms = lot.essai.operations.map((o) => o.apercu.ligne);
  assert.ok(noms[0].includes(posture.nom), noms[0]);
  assert.ok(noms[1].includes('(Glace)'), noms[1]);
  assert.equal((await appliquer(m.db, lot.id, {})).etat, 'applique');
  assert.deepEqual(m.lignes().map((l) => [l.cible, l.arme_genre, l.posture_id, l.mesure, l.zone, l.type_degats_id]), [
    ['armure_am', null, null, null, 'jambes', null], ['vitesse_sol', null, null, null, null, null], ['sante', null, null, null, null, null],
    ['degats_armes', 'contact', posture.id, null, null, null], ['degats_subis', null, null, null, null, 'glace'], ['degats_sorts', null, null, 'chakra', null, null],
  ]);
  const ecrites = lire(m.db, lot.id).lignes;
  await annulerUneLigne(m.db, lot.id, ecrites.find((l) => l.ligne === noms[1]).n, {});
  assert.equal(m.lignes().some((l) => l.type_degats_id === 'glace'), false, 'la ligne ajoutée s’annule seule');
  assert.equal((await annuler(m.db, lot.id, {})).etat, 'annule');
  assert.deepEqual(m.lignes(), avant);
});

test('R506 à R510 — un lot refuse avec une raison lisible une valeur hors du vocabulaire ou une combinaison interdite', async () => {
  const m = monde('hors-vocabulaire');
  const de = (valeurs) => ({ capacite_id: m.autre.id, cible: 'degats_armes', valeur: 1, ...valeurs });
  const cas = [
    de({ arme_genre: 'lourdes' }), de({ condition: 'un-jour' }), de({ mesure: 'x', pas: 1, niveaux: 1 }), de({ cible: 'armure_am', zone: 'x' }),
    de({ posture_id: 'aucune-posture' }), de({ cible: 'degats_subis', type_degats_id: 'aucun-type' }), de({ cible: 'sante', zone: 'tete' }),
  ];
  const lot = await m.deposer(cas.map((valeurs, i) => inserer(`x${i}`, valeurs)));
  assert.notEqual(lot.essai.verdict, 'applicable');
  for (const [i, o] of lot.essai.operations.entries()) {
    const raison = o.raison ?? o.message;
    assert.ok(raison, `${i} : ${JSON.stringify(o)}`);
    assert.doesNotMatch(raison, /CHECK|constraint|SQLITE|\{/i, raison);
  }
});

// chaque colonne venue après cible, famille et condition : trois valeurs que trois bonus d'un même don portent, le reste étant égal
const DIMENSIONS_VENUES = [
  ['type_degats_id', { cible: 'degats_subis', valeur: -1 }, ['glace', 'feu', 'frappe']],
  ['zone', { cible: 'armure_ap', valeur: 1 }, ['tete', 'torse', 'bras']],
  ['arme_genre', { cible: 'degats_armes', valeur: 1 }, ['contact', 'distance', null]],
  ['posture_id', { cible: 'degats_armes', valeur: 1 }, null],
  ['mesure', { cible: 'degats_armes', valeur: 1, pas: 1, niveaux: 10 }, ['sante_perdue', 'chakra', null]],
];

for (const [colonne, commun, choisies] of DIMENSIONS_VENUES) {
  test(`R506 à R510, R291 — deux bonus d’un don qui ne diffèrent que par « ${colonne} » coexistent, s’annulent et se remettent chacun sans toucher l’autre`, async () => {
    const m = monde(`dimension-${colonne}`);
    m.db.exec('DELETE FROM don_bonus');
    const [x, y, z] = choisies ?? m.toutes('SELECT id FROM posture ORDER BY ordre LIMIT 3').map((p) => p.id);
    const de = (v, valeur) => ({ capacite_id: m.don.id, ...commun, [colonne]: v, ...(valeur ? { valeur } : {}) });
    const lire2 = () => m.lignes().map((l) => [l.id, l[colonne], l.valeur]);

    // deux ajouts du même lot coexistent ; l'un s'annule sans toucher l'autre
    const pose = await deposerEtAppliquer(m, [inserer('a', de(x)), inserer('b', de(y))]);
    const [a, b] = m.lignes();
    assert.deepEqual([a[colonne], b[colonne]], [x, y]);
    annulerUneLigne(m.db, pose.id, lire(m.db, pose.id).lignes[0].n, {});
    assert.deepEqual(m.lignes(), [b]);

    // « a » retiré, « b » prend sa place, « c » reste à côté : le lot annulé en entier remet les trois
    await deposerEtAppliquer(m, [inserer('a', de(x)), inserer('c', de(z))]);
    const avant = lire2();
    const lot = await deposerEtAppliquer(m, [
      retirer('don_bonus', m.lignes().find((l) => l[colonne] === x)),
      modifier(m.lignes().find((l) => l[colonne] === y), { [colonne]: x }),
    ]);
    // la place du bonus retiré est prise par l'autre, qui doit être annulé d'abord
    const retire = lire(m.db, lot.id).lignes.find((l) => l.genre === 'supprimer');
    assert.deepEqual([retire.annulable_seule, retire.depend_de.length], [false, 1], JSON.stringify(retire));
    assert.equal((await annuler(m.db, lot.id, {})).etat, 'annule');
    assert.deepEqual(lire2().sort(), avant.sort());
  });
}

test('R510, R291 — un lot qui passe un don d’un choix à l’autre s’applique et s’annule', async () => {
  const m = monde('deux-choix');
  const de = (valeurs) => ({ capacite_id: m.autre.id, valeur: 2, ...valeurs });
  await appliquer(m.db, (await m.deposer([inserer('a', de({ cible: 'armure_ap', zone: 'choisie' }))])).id, {});
  const avant = m.lignes();
  const zone = avant.find((l) => l.zone === 'choisie');
  const lot = await m.deposer([modifier(zone, { zone: 'tete' }), inserer('b', de({ cible: 'degats_armes', arme_genre: 'choisie' }))]);
  applicable(lot);
  assert.equal((await appliquer(m.db, lot.id, {})).etat, 'applique');
  assert.equal((await annuler(m.db, lot.id, {})).etat, 'annule');
  assert.deepEqual(m.lignes(), avant);
});
