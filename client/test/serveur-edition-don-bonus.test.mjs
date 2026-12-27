// Les bonus chiffrés d'un don (décision R502 ; serveur/edition-don-bonus.mjs), ajoutés, modifiés et retirés depuis le site de dev. La forme d'un bonus se juge
// sur la ligne entière et se refuse en clair, jamais par une contrainte de la base ; tout est noté au journal, et la page d'une classe ou d'une race lit les
// bonus avec ses dons ; le formulaire de la page (lib/don-bonus-edition.mjs) s'accorde avec lui. Les dons de classe sont créés ici ; un don de race et une entrée
// du tableau annexe sont pris par structure ; les valeurs sont celles du test.
//   node --test test/serveur-edition-don-bonus.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { donneesDeClasse, donneesDeRace, enregistrer, ErreurEdition, listes } from '../serveur/edition.mjs';
import { lireTables } from '../serveur/notes-de-version.mjs';
import { texteDuBonus } from '../src/lib/don-bonus.mjs';
import { operationsDesBonus, refusDesBonus, saisieDuBonus } from '../src/lib/don-bonus-edition.mjs';
import { comparerBases, TABLES_LUES } from '../src/lib/notes-de-version.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminDImport(), dossier: dossierTemporaire('don-bonus') }).chemin);
after(() => db.close());

const ligne = (sql, ...p) => db.prepare(sql).get(...p);
const lignes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
const ops = (operations) => enregistrer(db, { page: 'classes/', operations });
const bonusDe = (id) => ({ ...ligne('SELECT * FROM don_bonus WHERE id = ?', id) });
const resumeDuLot = (r) => ligne('SELECT resume FROM modification_lot WHERE id = ?', r.lot).resume;
const journal = (r) => lignes("SELECT operation, table_nom, cle, avant, apres FROM modification WHERE lot_id = ? AND table_nom = 'don_bonus' ORDER BY rang", r.lot);

// une classe d'essai et deux de ses dons
const [CLASSE, FIDELITE, POSTURES] = (() => {
  const classe = ops([{ op: 'creer', entite: 'classe', valeurs: { categorie_id: ligne('SELECT id FROM categorie_classe ORDER BY ordre').id, nom: 'Essai des bonus' } }]).crees[0].id;
  const dons = ops(['Fidélité d’essai', 'Postures d’essai'].map((nom) => ({ op: 'creer', entite: 'capacite', valeurs: { classe_id: classe, niveau: '1', nom, type: 'Passif' } }))).crees;
  return [classe, dons[0].id, dons[1].id];
})();
const DON_DE_RACE = { ...ligne('SELECT * FROM race_don WHERE nom IS NOT NULL ORDER BY race_id, rang, id') };
const ENTREE = { ...ligne("SELECT * FROM classe_annexe_entree WHERE type = 'passif' ORDER BY id") };
// deux familles d'armes que la liste propose, et la seule qui ne se maîtrise pas (R45), qu'elle ne propose pas
const [FAMILLE, AUTRE_FAMILLE] = listes(db).famillesDArmes;
const HORS_LISTE = ligne('SELECT id FROM arme_famille WHERE maitrisable = 0 ORDER BY id');

const creer = (valeurs) => ({ op: 'creer', entite: 'don_bonus', valeurs });
const modifier = (id, valeurs, avant) => ({ op: 'modifier', table: 'don_bonus', cle: { id }, valeurs, ...(avant ? { avant } : {}) });
const supprimer = (id) => ({ op: 'supprimer', entite: 'don_bonus', cle: { id } });
const ajouter = (valeurs) => ops([creer(valeurs)]).crees[0].id;
/** L'opération est refusée avec ce statut et ce motif, et rien n'est écrit. */
function refuse(operation, statut, motif, quoi = JSON.stringify(operation.valeurs ?? operation)) {
  const avant = lignes('SELECT * FROM don_bonus ORDER BY id');
  assert.throws(() => ops([operation]), (e) => {
    assert.ok(e instanceof ErreurEdition, `${quoi} : ${e.stack}`);
    assert.equal(e.statut, statut, `${quoi} : ${e.message}`);
    assert.match(e.message, motif, quoi);
    return true;
  }, quoi);
  assert.deepEqual(lignes('SELECT * FROM don_bonus ORDER BY id'), avant, `${quoi} : rien d’écrit`);
}
/** Les bonus de l'essai partent : chaque test repart de dons sans bonus. */
const vider = () => {
  const ids = lignes('SELECT id FROM don_bonus ORDER BY id');
  if (ids.length) ops(ids.map((b) => supprimer(b.id)));
};

test('R502 — un bonus s’ajoute à un don de classe, à une entrée du tableau annexe ou à un don de race : numéro donné par le service, noté au journal, dit en clair', () => {
  vider();
  const r = ops([
    creer({ capacite_id: FIDELITE, cible: 'armure_am', valeur: '5' }),
    creer({ entree_id: ENTREE.id, cible: 'initiative', valeur: 1, pas: 1, niveaux: 5, condition: 'sans_armure' }),
    creer({ race_don_id: DON_DE_RACE.id, cible: 'portee_armes', arme_famille_id: FAMILLE.valeur, valeur: 2 }),
  ]);
  const [a, b, c] = r.crees.map((x) => x.id);
  assert.ok([a, b, c].every(Number.isInteger) && a < b && b < c, `des numéros croissants : ${a}, ${b}, ${c}`);
  const vide = { capacite_id: null, entree_id: null, race_don_id: null, arme_famille_id: null, pas: null, niveaux: null, condition: null, arme_genre: null, posture_id: null, mesure: null, zone: null, type_degats_id: null };
  assert.deepEqual(bonusDe(a), { ...vide, id: a, capacite_id: FIDELITE, cible: 'armure_am', valeur: 5 });
  assert.deepEqual(bonusDe(b), { ...vide, id: b, entree_id: ENTREE.id, cible: 'initiative', valeur: 1, pas: 1, niveaux: 5, condition: 'sans_armure' });
  assert.deepEqual(bonusDe(c), { ...vide, id: c, race_don_id: DON_DE_RACE.id, cible: 'portee_armes', arme_famille_id: FAMILLE.valeur, valeur: 2 });
  // le journal : une ligne par bonus, avec tout ce qu'il faut pour le retirer
  assert.deepEqual(journal(r).map((l) => [l.operation, JSON.parse(l.cle), l.avant]), [a, b, c].map((id) => ['inserer', { id }, null]));
  // le résumé nomme le don et le bonus, jamais un numéro
  const resume = resumeDuLot(r);
  assert.ok(resume.includes('Bonus ajouté à « Fidélité d’essai » : Armure magique (AM) de base +5'), resume);
  assert.ok(resume.includes(`Bonus ajouté à « ${ENTREE.nom} » : Initiative +1, puis +1 tous les 5 niveaux, sans armure portée`), resume);
  assert.ok(resume.includes(`Bonus ajouté à « ${DON_DE_RACE.nom} » : Portée des armes (`), resume);
  assert.ok(!resume.includes(FIDELITE) && !resume.includes(DON_DE_RACE.id), resume);
});

test('R502 — le formulaire de la page et le service disent la même chose : ce que l’un refuse, l’autre le refuserait ; ce qu’il envoie passe', () => {
  vider();
  const combiner = (listes) => listes.reduce((sorties, liste) => sorties.flatMap((s) => liste.map((x) => [...s, x])), [[]]);
  const essais = combiner([['sante', 'portee_armes', 'symbiose_am'], [0, 1, 2], [null, 0, -1], [null, 0, 5], [null, FAMILLE.valeur], [null, 'sans_armure']]);
  let [refuses, envoyes] = [0, 0];
  for (const [cible, valeur, pas, niveaux, arme_famille_id, condition] of essais) {
    const saisis = { cible, valeur, pas, niveaux, arme_famille_id, condition };
    const dons = [{ nom: 'Fidélité d’essai', colonne: 'capacite_id', id: FIDELITE, lignes: [{ avant: null, saisie: saisieDuBonus(saisis), retire: false }] }];
    if (refusDesBonus(dons)) {
      refuse(creer({ capacite_id: FIDELITE, ...saisis }), 400, /./);
      refuses += 1;
      continue;
    }
    const r = ops(operationsDesBonus(dons));
    assert.equal(r.crees.length, 1, JSON.stringify(saisis));
    ops([supprimer(r.crees[0].id)]);
    envoyes += 1;
  }
  assert.ok(refuses && envoyes, `${refuses} refus, ${envoyes} envois`);
});

test('R502 — le formulaire de la page change plusieurs bonus d’un don en un lot : places échangées, ronde, retrait et ajout, sans doublon en chemin', () => {
  vider();
  const [sante, chakra, barriere] = ops(['sante', 'chakra', 'barriere'].map((cible, i) => creer({ capacite_id: FIDELITE, cible, valeur: i + 1 }))).crees.map((x) => x.id);
  /** Envoie le formulaire : pour chaque bonus de la base, ce que la main y change (« retire » : à retirer) ; `ajouts` : les bonus ajoutés. */
  const envoyer = (changements, ajouts = []) => {
    const enPlace = lignes('SELECT * FROM don_bonus WHERE capacite_id = ? ORDER BY id', FIDELITE);
    const ligneDe = (avant, change) => ({ avant, saisie: { ...saisieDuBonus(avant), ...(change === 'retire' ? {} : change) }, retire: change === 'retire' });
    const dons = [{ nom: 'Fidélité d’essai', colonne: 'capacite_id', id: FIDELITE, lignes: [...enPlace.map((b) => ligneDe(b, changements[b.id])), ...ajouts.map((a) => ligneDe(null, a))] }];
    assert.equal(refusDesBonus(dons), null);
    return ops(operationsDesBonus(dons));
  };
  const enBase = () => lignes('SELECT cible, valeur FROM don_bonus WHERE capacite_id = ?', FIDELITE).map((b) => `${b.cible} ${b.valeur}`).sort();
  envoyer({ [sante]: { cible: 'chakra' }, [chakra]: { cible: 'sante' } });
  assert.deepEqual(enBase(), ['barriere 3', 'chakra 1', 'sante 2'], 'deux places échangées');
  const id = (cible) => ligne('SELECT id FROM don_bonus WHERE capacite_id = ? AND cible = ?', FIDELITE, cible).id;
  envoyer({ [id('sante')]: { cible: 'chakra' }, [id('chakra')]: { cible: 'barriere' }, [barriere]: { cible: 'sante' } });
  assert.deepEqual(enBase(), ['barriere 1', 'chakra 2', 'sante 3'], 'une ronde à trois');
  envoyer({ [id('sante')]: 'retire', [id('chakra')]: { cible: 'initiative', valeur: '+4' } }, [{ cible: 'sante', valeur: '9' }, { cible: 'chakra', valeur: '−1' }]);
  assert.deepEqual(enBase(), ['barriere 1', 'chakra -1', 'initiative 4', 'sante 9']);
});

test('R502 — un bonus naît avec son don : « @i » désigne le don créé plus haut dans le lot, et rien d’autre', () => {
  vider();
  const don = { op: 'creer', entite: 'capacite', valeurs: { classe_id: CLASSE, niveau: '1', nom: 'Don né avec son bonus', type: 'Passif' } };
  const r = ops([don, creer({ capacite_id: '@0', cible: 'sante', valeur: 0, pas: 2, niveaux: 5 }), creer({ capacite_id: '@0', cible: 'chakra', valeur: -1 })]);
  assert.deepEqual(lignes('SELECT capacite_id, cible, valeur, pas, niveaux FROM don_bonus ORDER BY id'), [
    { capacite_id: r.crees[0].id, cible: 'sante', valeur: 0, pas: 2, niveaux: 5 },
    { capacite_id: r.crees[0].id, cible: 'chakra', valeur: -1, pas: null, niveaux: null },
  ]);
  assert.match(resumeDuLot(r), /Bonus ajouté à « Don né avec son bonus » : Santé \+2 tous les 5 niveaux/);
  refuse(creer({ capacite_id: '@0', cible: 'sante', valeur: 1 }), 400, /« @0 » ne désigne pas un don créé plus haut dans ce lot/);
});

test('R502 — la forme d’un bonus se juge sur la ligne entière : chaque refus est dit en français, à la création', () => {
  vider();
  const deFidelite = (valeurs) => creer({ capacite_id: FIDELITE, ...valeurs });
  const cas = [
    // à quel don
    [creer({ cible: 'sante', valeur: 1 }), 400, /à quel don/],
    [creer({ capacite_id: FIDELITE, race_don_id: DON_DE_RACE.id, cible: 'sante', valeur: 1 }), 400, /un seul don/],
    [creer({ capacite_id: 'capacites/aucun-don-de-ce-nom', cible: 'sante', valeur: 1 }), 404, /Don introuvable/],
    [creer({ entree_id: 'aucune-entree', cible: 'sante', valeur: 1 }), 404, /Entrée .*introuvable/],
    [creer({ race_don_id: 'aucun-don-de-race', cible: 'sante', valeur: 1 }), 404, /Don de race introuvable/],
    // ce qu'il change, et de combien
    [deFidelite({ valeur: 1 }), 400, /« Ce que le bonus change » obligatoire/],
    [deFidelite({ cible: 'charisme', valeur: 1 }), 400, /hors de la liste/],
    [deFidelite({ cible: 'sante' }), 400, /« Valeur » obligatoire/],
    [deFidelite({ cible: 'sante', valeur: 1.5 }), 400, /nombre entier attendu/],
    [deFidelite({ cible: 'sante', valeur: 0 }), 400, /vaut 0/],
    // l'augmentation avec le niveau : les deux champs, ou aucun
    [deFidelite({ cible: 'sante', valeur: 1, pas: 2 }), 400, /vont ensemble/],
    [deFidelite({ cible: 'sante', valeur: 1, niveaux: 5 }), 400, /vont ensemble/],
    [deFidelite({ cible: 'sante', valeur: 1, pas: 0, niveaux: 5 }), 400, /vaut 0/],
    [deFidelite({ cible: 'sante', valeur: 1, pas: 2, niveaux: 0 }), 400, /au moins 1/],
    // la famille d'armes : pour les armes seulement, et de la liste
    [deFidelite({ cible: 'sante', valeur: 1, arme_famille_id: FAMILLE.valeur }), 400, /ne porte pas sur les armes/],
    [deFidelite({ cible: 'degats_armes', valeur: 1, arme_famille_id: 'aucune-famille' }), 400, /famille d’armes inconnue/i],
    ...(HORS_LISTE ? [[deFidelite({ cible: 'degats_armes', valeur: 1, arme_famille_id: HORS_LISTE.id }), 400, /famille d’armes inconnue/i]] : []),
    [deFidelite({ cible: 'sante', valeur: 1, condition: 'la nuit' }), 400, /hors de la liste/],
    // la Symbiose multiplie : 2 au moins, à tous les niveaux et toujours
    [deFidelite({ cible: 'symbiose_am', valeur: 1 }), 400, /multiplie.*2 au moins/],
    [deFidelite({ cible: 'symbiose_am', valeur: -2 }), 400, /multiplie.*2 au moins/],
    [deFidelite({ cible: 'symbiose_am', valeur: 2, pas: 1, niveaux: 5 }), 400, /multiplie.*niveau/],
    [deFidelite({ cible: 'symbiose_am', valeur: 2, condition: 'sans_armure' }), 400, /multiplie.*condition/],
  ];
  for (const [operation, statut, motif] of cas) refuse(operation, statut, motif);
});

test('R502, R128 — seul un don passif porte des bonus : une action, un actif, une réaction ou un don « Variable » les refuse, comme une entrée du tableau annexe', () => {
  vider();
  for (const type of ['action', 'actif', 'reaction', 'variable']) {
    const don = ligne('SELECT id FROM capacite WHERE type = ? ORDER BY id', type);
    refuse(creer({ capacite_id: don.id, cible: 'armure_ap', valeur: 4 }), 400, /n’est pas un passif/, type);
  }
  const active = ligne("SELECT id FROM classe_annexe_entree WHERE type <> 'passif' ORDER BY id");
  refuse(creer({ entree_id: active.id, cible: 'armure_ap', valeur: 4 }), 400, /n’est pas un passif/);
  // un passif, une entrée passive et un don de race, qui n'a pas de type
  for (const don of [{ capacite_id: FIDELITE }, { entree_id: ENTREE.id }, { race_don_id: DON_DE_RACE.id }]) ajouter({ ...don, cible: 'armure_ap', valeur: 4 });
  assert.equal(lignes('SELECT id FROM don_bonus').length, 3);
});

test('R502 — un même don ne donne qu’une fois un même bonus (409) ; une autre famille, une autre condition ou un autre don en font un autre', () => {
  vider();
  const armes = (valeurs) => ({ cible: 'degats_armes', valeur: 1, ...valeurs });
  ops([
    creer({ capacite_id: FIDELITE, ...armes({}) }),
    creer({ capacite_id: FIDELITE, ...armes({ arme_famille_id: FAMILLE.valeur }) }),
    creer({ capacite_id: FIDELITE, ...armes({ arme_famille_id: AUTRE_FAMILLE.valeur }) }),
    creer({ capacite_id: FIDELITE, ...armes({ condition: 'sans_armure' }) }),
    creer({ capacite_id: POSTURES, ...armes({}) }),
  ]);
  // le refus nomme le don et le bonus déjà donné
  refuse(creer({ capacite_id: FIDELITE, ...armes({ valeur: 3 }) }), 409, /« Fidélité d’essai » donne déjà ce bonus : Dégâts des armes \+1\b/);
  refuse(creer({ capacite_id: FIDELITE, ...armes({ valeur: 3, arme_famille_id: FAMILLE.valeur }) }), 409, /donne déjà ce bonus : Dégâts des armes \(/);
  refuse(creer({ capacite_id: FIDELITE, ...armes({ valeur: 3, condition: 'sans_armure' }) }), 409, /donne déjà ce bonus : Dégâts des armes \+1, sans armure portée/);
  // à la modification aussi, sans se compter soi-même
  const [toutes, bombes] = lignes('SELECT id FROM don_bonus WHERE capacite_id = ? ORDER BY id', FIDELITE).map((b) => b.id);
  refuse(modifier(bombes, { arme_famille_id: null }), 409, /donne déjà ce bonus/);
  ops([modifier(toutes, { cible: 'degats_armes', arme_famille_id: null, valeur: 4 })]);
  assert.equal(bonusDe(toutes).valeur, 4);
});

test('R502 — un bonus modifié : valeur, augmentation ajoutée puis vidée, famille qui part avec la cible d’armes ; les refus portent sur la ligne entière', () => {
  vider();
  const id = ajouter({ capacite_id: FIDELITE, cible: 'portee_armes', arme_famille_id: FAMILLE.valeur, valeur: 2 });
  const r = ops([modifier(id, { valeur: '3' }, { valeur: 2 })]);
  assert.equal(bonusDe(id).valeur, 3);
  assert.deepEqual(journal(r).map((l) => [l.operation, JSON.parse(l.avant), JSON.parse(l.apres)]), [['modifier', { valeur: 2 }, { valeur: 3 }]], 'seul ce qui change est noté');
  assert.match(resumeDuLot(r), /^Bonus de « Fidélité d’essai » modifié : Portée des armes \(.+\) \+3, au lieu de Portée des armes \(.+\) \+2$/);

  ops([modifier(id, { pas: 1, niveaux: 5 })]);
  assert.deepEqual([bonusDe(id).pas, bonusDe(id).niveaux], [1, 5]);
  // jugé avec ce que la ligne a déjà : un seul des deux champs vidé, la valeur à 0 sans l'augmentation
  refuse(modifier(id, { pas: null }), 400, /vont ensemble/);
  refuse(modifier(id, { niveaux: '' }), 400, /vont ensemble/);
  refuse(modifier(id, { valeur: 0, pas: null, niveaux: null }), 400, /vaut 0/);
  refuse(modifier(id, { cible: 'symbiose_am' }), 400, /multiplie.*niveau/);
  refuse(modifier(id, { cible: 'sante', arme_famille_id: AUTRE_FAMILLE.valeur }), 400, /ne porte pas sur les armes/);
  refuse(modifier(id, { arme_famille_id: 'aucune-famille' }), 400, /famille d’armes inconnue/i);
  // l'augmentation seule suffit, et s'enlève en vidant les deux champs
  ops([modifier(id, { valeur: 0 })]);
  ops([modifier(id, { valeur: 3, pas: '', niveaux: '' })]);
  assert.deepEqual([bonusDe(id).valeur, bonusDe(id).pas, bonusDe(id).niveaux], [3, null, null]);
  // la cible n'est plus celle des armes : la famille part d'elle-même, notée avec elle
  const sansFamille = ops([modifier(id, { cible: 'vitesse_nage', condition: 'sans_armure' })]);
  assert.deepEqual(bonusDe(id), {
    id, capacite_id: FIDELITE, entree_id: null, race_don_id: null, cible: 'vitesse_nage', arme_famille_id: null, valeur: 3, pas: null, niveaux: null, condition: 'sans_armure', arme_genre: null, posture_id: null, mesure: null, zone: null, type_degats_id: null,
  });
  assert.equal(JSON.parse(journal(sansFamille)[0].avant).arme_famille_id, FAMILLE.valeur);
  // la Symbiose n'a pas de condition : elle s'enlève dans le même enregistrement
  refuse(modifier(id, { cible: 'symbiose_am' }), 400, /multiplie.*condition/);
  ops([modifier(id, { cible: 'symbiose_am', condition: '' })]);
  assert.deepEqual([bonusDe(id).cible, bonusDe(id).condition], ['symbiose_am', null]);
  // le don d'un bonus ne se change pas ici, et une valeur identique n'écrit rien
  refuse(modifier(id, { capacite_id: POSTURES }), 400, /ne se modifie pas ici/);
  assert.equal(ops([modifier(id, { valeur: 3 })]).modifications, 0);
});

test('R502 — une famille d’armes que la liste ne propose plus reste en place tant que personne n’y touche', () => {
  if (!HORS_LISTE) return;
  vider();
  const id = ajouter({ capacite_id: FIDELITE, cible: 'degats_armes', arme_famille_id: FAMILLE.valeur, valeur: 1 });
  db.prepare('UPDATE don_bonus SET arme_famille_id = ? WHERE id = ?').run(HORS_LISTE.id, id);
  ops([modifier(id, { valeur: 2, arme_famille_id: HORS_LISTE.id })]);
  assert.deepEqual([bonusDe(id).valeur, bonusDe(id).arme_famille_id], [2, HORS_LISTE.id]);
});

test('R502 — un bonus modifié entre-temps par quelqu’un d’autre : 409 avec la ligne actuelle, rien d’écrasé', () => {
  vider();
  const id = ajouter({ capacite_id: FIDELITE, cible: 'barriere', valeur: 2 });
  ops([modifier(id, { valeur: 6 })]);
  assert.throws(() => ops([modifier(id, { valeur: 3 }, { valeur: 2 })]), (e) => e.statut === 409 && /modifié entre-temps/.test(e.message)
    && e.details.table === 'don_bonus' && e.details.ligne.valeur === 6 && e.details.cle.id === id);
  assert.equal(bonusDe(id).valeur, 6);
});

test('R502 — un bonus retiré est noté en entier et dit en clair ; son numéro n’est jamais redonné ; retiré deux fois, ce n’est pas une erreur ; le modifier se refuse en clair', () => {
  vider();
  const id = ajouter({ capacite_id: FIDELITE, cible: 'vitesse_sol', valeur: -2 });
  const avant = bonusDe(id);
  const r = ops([supprimer(id)]);
  assert.deepEqual(journal(r).map((l) => [l.operation, JSON.parse(l.avant), l.apres]), [['supprimer', avant, null]]);
  assert.equal(resumeDuLot(r), 'Bonus retiré de « Fidélité d’essai » : Vitesse au sol −2');
  assert.ok(ajouter({ capacite_id: FIDELITE, cible: 'vitesse_sol', valeur: -2 }) > id);
  // déjà retiré (autre onglet, autre personne) : rien à faire, et le reste du même envoi part
  const encore = ops([supprimer(id)]);
  assert.deepEqual([encore.lot, encore.modifications], [null, 0]);
  const avecAutre = ops([supprimer(id), creer({ capacite_id: FIDELITE, cible: 'chakra', valeur: 1 })]);
  assert.match(resumeDuLot(avecAutre), /^Bonus ajouté à « Fidélité d’essai » : Chakra \+1$/);
  // le retrait d'un bonus qu'un ajout du même envoi reprend : refusé comme une modification, rien n'est recréé en silence
  assert.throws(() => ops([{ ...supprimer(id), present: true }, creer({ capacite_id: FIDELITE, cible: 'sante', valeur: 1 })]),
    (e) => e.statut === 404 && /a déjà été retiré/.test(e.message) && e.details.table === 'don_bonus' && e.details.cle.id === id);
  refuse(modifier(id, { valeur: 1 }), 404, /a déjà été retiré/);
  assert.throws(() => ops([modifier(id, { valeur: 1 })]), (e) => !e.message.includes('{') && e.details.table === 'don_bonus' && e.details.cle.id === id);
});

test('R502 — la page d’une classe et celle d’une race lisent les bonus par don, dans l’ordre de leur numéro', () => {
  vider();
  const [a, b, c, d, e] = ops([
    creer({ capacite_id: FIDELITE, cible: 'sante', valeur: 4 }),
    creer({ capacite_id: POSTURES, cible: 'symbiose_am', valeur: 2 }),
    creer({ capacite_id: FIDELITE, cible: 'armure_am', valeur: 5 }),
    creer({ entree_id: ENTREE.id, cible: 'chakra', valeur: 3 }),
    creer({ race_don_id: DON_DE_RACE.id, cible: 'initiative', valeur: 1 }),
  ]).crees.map((x) => x.id);
  const nus = (parDon) => Object.fromEntries(Object.entries(parDon).map(([id, liste]) => [id, liste.map((l) => ({ ...l }))]));
  const classe = donneesDeClasse(db, CLASSE);
  assert.deepEqual(nus(classe.bonus), { [FIDELITE]: [bonusDe(a), bonusDe(c)], [POSTURES]: [bonusDe(b)] });
  assert.deepEqual(classe.entreesBonus, {}, 'une classe sans tableau annexe');
  const annexe = donneesDeClasse(db, ENTREE.classe_id);
  assert.deepEqual(nus(annexe.entreesBonus), { [ENTREE.id]: [bonusDe(d)] });
  assert.deepEqual(annexe.bonus, {}, 'les bonus d’une autre classe ne sont pas ici');
  assert.deepEqual(nus(donneesDeRace(db, DON_DE_RACE.race_id).bonus), { [DON_DE_RACE.id]: [bonusDe(e)] });
  const autreRace = ligne('SELECT id FROM race WHERE id <> ? ORDER BY id', DON_DE_RACE.race_id).id;
  assert.deepEqual(donneesDeRace(db, autreRace).bonus, {});
  // les familles d'armes du formulaire sont dans les listes de la page (toutes les pages de l'édition les lisent)
  assert.ok(FAMILLE.valeur && FAMILLE.libelle);
});

test('R502 — la note de version dit un bonus sous son don, par leurs noms : la même sur la page « Mise à jour » et dans la note publiée, qui n’a pas les « autres tables »', () => {
  vider();
  const lire = (options) => lireTables(db, TABLES_LUES, options);
  const [page, publiee] = [lire({ autres: true }), lire()];
  const [bonus] = ops([
    creer({ capacite_id: FIDELITE, cible: 'armure_am', valeur: 5 }), creer({ entree_id: ENTREE.id, cible: 'sante', valeur: 3 }),
    creer({ race_don_id: DON_DE_RACE.id, cible: 'degats_armes', arme_famille_id: FAMILLE.valeur, valeur: 2 }),
  ]).crees;
  const nom = (table, id) => ligne(`SELECT nom FROM "${table}" WHERE id = ?`, id).nom;
  const attendues = [
    ['classes', nom('classe', CLASSE), 'Don Fidélité d’essai', 'Bonus', null, 'Armure magique (AM) de base +5'],
    ['classes', nom('classe', ENTREE.classe_id), `Entrée du tableau annexe ${ENTREE.nom}`, 'Bonus', null, 'Santé +3'],
    ['races', nom('race', DON_DE_RACE.race_id), `Don racial ${DON_DE_RACE.nom}`, 'Bonus', null, texteDuBonus({ cible: 'degats_armes', valeur: 2 }, { famille: FAMILLE.libelle })],
  ];
  const dire = (avant, options) => comparerBases(avant, lire(options)).map((l) => [l.domaine, l.groupe, l.entite, l.champ, l.avant, l.apres]);
  const parDon = (a, b) => (a[2] < b[2] ? -1 : 1);
  assert.deepEqual(dire(page, { autres: true }).sort(parDon), attendues.toSorted(parDon));
  assert.deepEqual(dire(publiee).sort(parDon), attendues.toSorted(parDon));
  // modifié : l'ancien texte et le nouveau
  const ensuite = lire();
  ops([modifier(bonus.id, { valeur: 6 })]);
  assert.deepEqual(dire(ensuite), [['classes', nom('classe', CLASSE), 'Don Fidélité d’essai', 'Bonus', 'Armure magique (AM) de base +5', 'Armure magique (AM) de base +6']]);
});

test('R502 — une base d’avant la table (migration 0198) se lit encore : aucun bonus, aucune erreur', () => {
  const ancienne = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminDImport(), dossier: join(dossierTemporaire('don-bonus-ancienne'), 'db') }).chemin);
  try {
    ancienne.exec('DROP TABLE don_bonus');
    const classe = donneesDeClasse(ancienne, ENTREE.classe_id);
    assert.deepEqual([classe.bonus, classe.entreesBonus], [{}, {}]);
    assert.deepEqual(donneesDeRace(ancienne, DON_DE_RACE.race_id).bonus, {});
  } finally {
    ancienne.close();
  }
});

test('R502 — l’API /api/v1/bonus-des-dons/ crée, lit, modifie et retire un bonus, avec les refus du service', () => {
  vider();
  const service = { base: () => db, etat: () => ({}), edition: true };
  const appel = (methode, chemin, corps) => traiter({ methode, chemin, recherche: '', entetes: { 'content-type': 'application/json' }, corps: corps && JSON.stringify(corps) }, service);
  const cree = appel('POST', '/api/v1/bonus-des-dons/', { capacite_id: FIDELITE, cible: 'initiative', valeur: 1, pas: 1, niveaux: 5 });
  assert.equal(cree.statut, 201, JSON.stringify(cree.corps));
  const { id } = lignes('SELECT id FROM don_bonus')[0];
  const adresse = `/api/v1/bonus-des-dons/${id}/`;
  assert.equal(cree.entetes.Location, adresse);
  assert.deepEqual({ ...appel('GET', adresse).corps.element }, bonusDe(id));
  // les bonus d'un don : un filtre de la liste
  const liste = appel('GET', '/api/v1/bonus-des-dons/');
  assert.deepEqual(liste.corps.elements.map((e) => [e.id, e.capacite_id]), [[id, FIDELITE]]);
  assert.equal(appel('PATCH', adresse, { valeur: 2, pas: null, niveaux: null }).statut, 200);
  assert.deepEqual([bonusDe(id).valeur, bonusDe(id).pas, bonusDe(id).niveaux], [2, null, null]);
  // les refus sont ceux du service, et le don d'un bonus ne se change pas
  const refusee = appel('PATCH', adresse, { valeur: 0 });
  assert.deepEqual([refusee.statut, /vaut 0/.test(refusee.corps.erreur)], [400, true], JSON.stringify(refusee.corps));
  assert.equal(appel('PATCH', adresse, { capacite_id: POSTURES }).statut, 400);
  assert.equal(appel('POST', '/api/v1/bonus-des-dons/', { cible: 'sante', valeur: 1 }).statut, 400);
  assert.equal(appel('POST', '/api/v1/bonus-des-dons/', { capacite_id: FIDELITE, cible: 'initiative', valeur: 4 }).statut, 409);
  assert.equal(appel('DELETE', adresse).statut, 200);
  assert.equal(appel('GET', adresse).statut, 404);
});

// Les limites de la migration 0199 (décisions R506 à R510) : la famille choisie, l'endroit, le type de dégâts, la posture, la mesure
const [POSTURE, AUTRE_POSTURE] = listes(db).postures;
const TYPES = listes(db).typesDeDegats;
const typeDe = (id) => TYPES.find((t) => t.valeur === id);
const deFidelite = (valeurs) => creer({ capacite_id: FIDELITE, ...valeurs });

test('R506 à R510 — le service propose les postures et les types de dégâts par leur nom', () => {
  assert.deepEqual(listes(db).postures.map((p) => ({ ...p })), lignes('SELECT id AS valeur, nom AS libelle FROM posture ORDER BY ordre'));
  // les types qu'un coup de la fiche peut être : physiques, ou d'une magie
  const offerts = lignes("SELECT id FROM type_degats WHERE magie_id IS NOT NULL OR id IN ('estoc', 'frappe', 'taille', 'physique')");
  assert.deepEqual(TYPES.map((t) => t.valeur).toSorted(), offerts.map((t) => t.id).toSorted());
  for (const { valeur, libelle } of TYPES) {
    const magie = ligne('SELECT m.nom FROM type_degats t JOIN magie m ON m.id = t.magie_id WHERE t.id = ?', valeur);
    assert.equal(libelle, magie?.nom ?? `${valeur[0].toUpperCase()}${valeur.slice(1)}`);
  }
});

test('R508 — un type qu’aucun coup de la fiche ne peut être (sonore, acide) est refusé en clair ; un bonus déjà posé avec lui reste lisible et se corrige', () => {
  vider();
  for (const type of ['sonore', 'acide']) refuse(deFidelite({ cible: 'degats_subis', type_degats_id: type, valeur: -1 }), 400, /aucun coup de la fiche/);
  const [id] = ops([deFidelite({ cible: 'degats_subis', type_degats_id: 'glace', valeur: -1 })]).crees.map((x) => x.id);
  refuse(modifier(id, { type_degats_id: 'sonore' }), 400, /aucun coup de la fiche/);
  // un bonus posé avant ce refus
  db.prepare("UPDATE don_bonus SET type_degats_id = 'sonore' WHERE id = ?").run(id);
  assert.ok(resumeDuLot(ops([modifier(id, { valeur: -2 })])).includes('Dégâts reçus (Sonore) −2'));
  assert.equal(bonusDe(id).type_degats_id, 'sonore');
  ops([modifier(id, { type_degats_id: 'feu' })]);
  assert.equal(bonusDe(id).type_degats_id, 'feu');
  vider();
});

test('R506 à R510 — un bonus à limites s’enregistre et se dit avec le nom de la posture et du type de dégâts', () => {
  vider();
  const r = ops([
    deFidelite({ cible: 'degats_armes', arme_genre: 'contact', valeur: 8, posture_id: POSTURE.valeur }),
    deFidelite({ cible: 'degats_subis', type_degats_id: 'glace', valeur: -6 }),
    deFidelite({ cible: 'armure_ap', zone: 'jambes', valeur: 2, pas: 2, niveaux: 5 }),
    deFidelite({ cible: 'degats_sorts', valeur: 0, pas: 1, niveaux: 15, mesure: 'chakra' }),
  ]);
  const resume = resumeDuLot(r);
  for (const attendu of [
    `Dégâts des armes (de contact) +8, posture ${POSTURE.libelle}`,
    `Dégâts reçus (${typeDe('glace').libelle}) −6`,
    'Armure physique (AP) de base (jambes) +2, puis +2 tous les 5 niveaux',
    'Dégâts des sorts d’attaque +1 tous les 15 points de chakra',
  ]) assert.ok(resume.includes(attendu), `${attendu} : ${resume}`);
});

test('R506 à R510 — chaque combinaison que la table refuse est dite en clair', () => {
  vider();
  const cas = [
    [{ cible: 'degats_armes', arme_famille_id: FAMILLE.valeur, arme_genre: 'contact', valeur: 1 }, /une famille d’armes précise ou un genre d’armes/],
    [{ cible: 'sante', arme_genre: 'contact', valeur: 1 }, /ne porte pas sur les armes/],
    [{ cible: 'initiative', zone: 'tete', valeur: 1 }, /ne protège pas un endroit/],
    [{ cible: 'armure_ap', type_degats_id: 'glace', valeur: 1 }, /ne porte pas sur un type de dégâts/],
    [{ cible: 'initiative', type_degats_id: 'glace', valeur: 1 }, /ne porte pas sur un type de dégâts/],
    [{ cible: 'degats_subis', type_degats_id: 'aucun-type', valeur: -1 }, /type de dégâts inconnu/],
    [{ cible: 'initiative', posture_id: 'aucune-posture', valeur: 1 }, /posture inconnue/],
    [{ cible: 'sante', posture_id: POSTURE.valeur, valeur: 1 }, /la posture/],
    [{ cible: 'symbiose_am', posture_id: POSTURE.valeur, valeur: 2 }, /la posture/],
    [{ cible: 'chakra', valeur: 1, pas: 1, niveaux: 5, mesure: 'sante_perdue' }, /ne se compte pas/],
    [{ cible: 'initiative', valeur: 1, mesure: 'chakra' }, /augmentation/],
    [{ cible: 'barriere', condition: 'sante_sous_moitie', valeur: 1 }, /condition/],
    [{ cible: 'sante', condition: 'chakra_sur_moitie', valeur: 1 }, /condition/],
    [{ cible: 'initiative', condition: 'premier_coup_du_tour', valeur: 1 }, /dégâts reçus/],
  ];
  for (const [valeurs, motif] of cas) refuse(deFidelite(valeurs), 400, motif);
  // une valeur hors du vocabulaire : un refus en français, jamais la contrainte de la base
  for (const valeurs of [{ condition: 'un-jour' }, { arme_genre: 'lourdes' }, { mesure: 'x' }, { zone: 'x' }]) {
    refuse(deFidelite({ cible: 'degats_armes', valeur: 1, ...valeurs }), 400, /^(?!.*CHECK)/);
  }
  assert.equal(lignes('SELECT id FROM don_bonus').length, 0);
});

test('R506 à R510 — deux bonus qui diffèrent par une limite en font deux ; les mêmes limites, un seul (409)', () => {
  vider();
  const autres = [
    { cible: 'degats_subis', valeur: -1 }, { cible: 'degats_subis', valeur: -1, type_degats_id: 'glace' }, { cible: 'degats_subis', valeur: -1, type_degats_id: 'feu' },
    { cible: 'armure_ap', valeur: 1 }, { cible: 'armure_ap', valeur: 1, zone: 'bras' },
    { cible: 'degats_armes', valeur: 1 }, { cible: 'degats_armes', valeur: 1, arme_genre: 'legeres' }, { cible: 'degats_armes', valeur: 1, posture_id: POSTURE.valeur },
    { cible: 'degats_armes', valeur: 1, posture_id: AUTRE_POSTURE.valeur }, { cible: 'degats_armes', valeur: 1, pas: 1, niveaux: 10, mesure: 'sante_perdue' },
  ];
  ops(autres.map(deFidelite));
  for (const valeurs of autres) refuse(deFidelite({ ...valeurs, valeur: valeurs.valeur * 3 }), 409, /donne déjà ce bonus/);
});

test('R510 — un don ne mêle pas une famille d’armes choisie et un endroit choisi : la fiche n’a qu’un choix par don', () => {
  vider();
  const [zone] = ops([deFidelite({ cible: 'armure_ap', valeur: 2, zone: 'choisie' })]).crees.map((x) => x.id);
  refuse(deFidelite({ cible: 'degats_armes', valeur: 2, arme_genre: 'choisie' }), 400, /un seul choix/);
  // un autre don, et une autre zone, ne sont pas concernés
  ops([creer({ capacite_id: POSTURES, cible: 'degats_armes', valeur: 2, arme_genre: 'choisie' }), deFidelite({ cible: 'armure_am', valeur: 2, zone: 'choisie' })]);
  refuse(creer({ capacite_id: POSTURES, cible: 'armure_am', valeur: 2, zone: 'choisie' }), 400, /un seul choix/);
  const armes = ops([deFidelite({ cible: 'degats_armes', valeur: 2 })]).crees[0].id;
  refuse(modifier(armes, { arme_genre: 'choisie' }), 400, /un seul choix/);
  assert.ok(zone);
});

test('R506 à R510 — changer la cible vide les limites que la nouvelle n’admet pas', () => {
  vider();
  const [a, b, c, d] = ops([
    deFidelite({ cible: 'degats_armes', arme_genre: 'contact', valeur: 1, posture_id: POSTURE.valeur }),
    deFidelite({ cible: 'armure_ap', zone: 'bras', valeur: 1 }),
    deFidelite({ cible: 'degats_subis', type_degats_id: 'glace', valeur: -1 }),
    deFidelite({ cible: 'initiative', valeur: 1, pas: 1, niveaux: 5, mesure: 'chakra' }),
  ]).crees.map((x) => x.id);
  ops([modifier(a, { cible: 'sante' }), modifier(b, { cible: 'vitesse_sol' }), modifier(c, { cible: 'vitesse_nage' }), modifier(d, { pas: null, niveaux: null })]);
  assert.deepEqual([bonusDe(a).arme_genre, bonusDe(a).posture_id, bonusDe(b).zone, bonusDe(c).type_degats_id, bonusDe(d).mesure], [null, null, null, null, null]);
  // une famille précise remplace le genre, et le genre la famille
  vider();
  const e = ajouter({ capacite_id: FIDELITE, cible: 'degats_armes', arme_genre: 'contact', valeur: 1 });
  ops([modifier(e, { arme_famille_id: FAMILLE.valeur })]);
  assert.deepEqual([bonusDe(e).arme_genre, bonusDe(e).arme_famille_id], [null, FAMILLE.valeur]);
  ops([modifier(e, { arme_genre: 'distance' })]);
  assert.deepEqual([bonusDe(e).arme_genre, bonusDe(e).arme_famille_id], ['distance', null]);
});

test('R506 à R510 — le formulaire et le service s’accordent sur les nouvelles limites, et le formulaire envoie un échange de choix sans refus', () => {
  vider();
  const combiner = (tous) => tous.reduce((sorties, liste) => sorties.flatMap((s) => liste.map((x) => [...s, x])), [[]]);
  const essais = combiner([['initiative', 'sante', 'degats_armes', 'armure_ap', 'degats_subis'], [null, 'sante_sous_moitie', 'premier_coup_du_tour'], [null, 'chakra'], [null, 1]]);
  for (const [cible, condition, mesure, pas] of essais) {
    const saisis = { cible, valeur: 1, condition, mesure, pas, niveaux: pas && 5 };
    const dons = [{ nom: 'Fidélité d’essai', colonne: 'capacite_id', id: FIDELITE, lignes: [{ avant: null, saisie: saisieDuBonus(saisis), retire: false }] }];
    if (refusDesBonus(dons)) refuse(deFidelite(saisis), 400, /./);
    else ops([supprimer(ops(operationsDesBonus(dons)).crees[0].id)]);
  }
  const [zone, armes] = ops([deFidelite({ cible: 'armure_ap', valeur: 2, zone: 'choisie' }), deFidelite({ cible: 'degats_armes', valeur: 2 })]).crees.map((x) => x.id);
  const ligneDe = (id, change) => ({ avant: bonusDe(id), saisie: { ...saisieDuBonus(bonusDe(id)), ...change }, retire: false });
  const dons = [{ nom: 'Fidélité d’essai', colonne: 'capacite_id', id: FIDELITE, lignes: [ligneDe(armes, { armes: 'genre:choisie' }), ligneDe(zone, { zone: 'tete' })] }];
  assert.equal(refusDesBonus(dons), null);
  ops(operationsDesBonus(dons));
  assert.deepEqual([bonusDe(zone).zone, bonusDe(armes).arme_genre], ['tete', 'choisie']);
});
