// Les objets de départ de la classe sur la fiche (lib/fiche-moteur.mjs#objetsDesClasses et ses voisines). Source : guide, « L'inventaire de départ est
// déterminé par la Classe […] Si jamais vous commencez avec 2 classes, prenez 5 objets parmi les 10 disponibles. » (guide/fiche-inventaire-sac-a-dos).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choixEnAttente, inventaireSelonLesClasses, objetsDesClasses, prendreObjetDeClasse } from '../src/lib/fiche-moteur.mjs';
import { baseDImport, cheminDImport, lotsAvant, reglesDImport } from './aide-base-d-import.mjs';

const vraies = reglesDImport();
const classe = (id, objets) => ({ ...vraies.classes[0], id, nom: id, specialites: [], choix: [], dons: [], maitrises: [], maitrise_armures: [], objets: objets.map((o, i) => ({ rang: i + 1, options: [o].flat() })) });
const regles = {
  ...vraies,
  classes: [classe('a', ['Fiole', 'Torche', ['Kit', 'Carquois'], 'Bandage (x2)']), classe('b', ['Fiole', 'Corde', 'Lanterne', 'Plume'])],
};
const fiche = (classes, mode = 'mono', inventaire = []) => ({ xp: 0, mode_classe: mode, classes: classes.map((id, i) => ({ rang: i + 1, classe_id: id, specialite_id: null })), inventaire });
const noms = (l) => l.map((o) => o.nom);
/** La fiche `apres`, son inventaire recalculé depuis celui de `avant`. */
const passer = (avant, apres) => {
  const f = { ...apres, inventaire: avant.inventaire };
  return { ...f, inventaire: inventaireSelonLesClasses(regles, f, avant) };
};
const pris = (f) => objetsDesClasses(regles, f).objets.map((o) => o.choisie);

test('une seule classe : ses objets entrent dans l’inventaire au choix de la classe, sortent quand on en change ; un objet au choix attend', () => {
  const pain = [{ rang: 1, nom: 'Pain', quantite: 2, ressource_id: null }];
  let f = passer(fiche([], 'mono', pain), fiche(['a']));
  assert.deepEqual(f.inventaire.map((o) => [o.rang, o.nom, o.quantite]), [[1, 'Pain', 2], [2, 'Fiole', 1], [3, 'Torche', 1], [4, 'Bandage', 2]]);
  assert.deepEqual(pris(f), [0, 0, -1, 0]);
  f = { ...f, inventaire: prendreObjetDeClasse(regles, f, 'a', 3, 1) };
  assert.deepEqual(pris(f), [0, 0, 1, 0]);
  f = { ...f, inventaire: prendreObjetDeClasse(regles, f, 'a', 3, 0) };
  assert.ok(noms(f.inventaire).includes('Kit') && !noms(f.inventaire).includes('Carquois'), 'l’autre option part');
  f = { ...f, inventaire: prendreObjetDeClasse(regles, f, 'a', 3, 0) };
  assert.ok(!noms(f.inventaire).includes('Kit'), 'un second clic rend l’objet');
  // un objet dont la quantité a changé reste au joueur
  f = { ...f, inventaire: f.inventaire.map((o) => (o.nom === 'Bandage' ? { ...o, quantite: 1 } : o)) };
  f = passer(f, fiche(['b']));
  assert.deepEqual(noms(f.inventaire), ['Pain', 'Bandage', 'Fiole', 'Corde', 'Lanterne', 'Plume']);
});

test('la seconde classe d’un mono-classé, prise au niveau 11, ne donne pas d’objet : le guide ne parle que de commencer avec deux classes', () => {
  const avant = passer(fiche([]), fiche(['a']));
  const apres = passer(avant, fiche(['a', 'b']));
  assert.deepEqual(apres.inventaire, avant.inventaire);
  assert.ok(objetsDesClasses(regles, apres).objets.every((o) => o.classe.id === 'a'));
});

test('bi-classé : rien n’entre tout seul, on prend parmi les objets des deux classes autant qu’une seule classe en donne', () => {
  let f = passer(fiche([], 'bi'), fiche(['a', 'b'], 'bi'));
  assert.deepEqual(f.inventaire, []);
  const { maximum, objets } = objetsDesClasses(regles, f);
  assert.equal(maximum, 4);
  assert.equal(objets.length, 8);
  // le même objet dans les deux classes compte deux fois
  for (const [id, rang, option] of [['a', 1, 0], ['b', 1, 0], ['a', 3, 0], ['b', 2, 0]]) f = { ...f, inventaire: prendreObjetDeClasse(regles, f, id, rang, option) };
  assert.deepEqual(noms(f.inventaire), ['Fiole', 'Fiole', 'Kit', 'Corde']);
  assert.equal(objetsDesClasses(regles, f).pris, 4);
  assert.deepEqual(noms(prendreObjetDeClasse(regles, f, 'b', 3, 0)), noms(f.inventaire), 'au maximum, un objet de plus est refusé');
  assert.deepEqual(noms(prendreObjetDeClasse(regles, f, 'a', 3, 1)), ['Fiole', 'Fiole', 'Corde', 'Carquois'], 'changer d’option reste permis');
  // la seconde classe part avec ses objets, ceux de la première restent
  f = passer(f, fiche(['a'], 'mono'));
  assert.deepEqual(noms(f.inventaire), ['Fiole', 'Kit']);
});

test('cocher puis décocher « Bi-classé » laisse l’inventaire tel quel', () => {
  const avant = passer(fiche([]), fiche(['a']));
  avant.inventaire = avant.inventaire.slice(1);   // la fiole a été bue
  const bi = passer(avant, fiche(['a'], 'bi'));
  assert.deepEqual(bi.inventaire, avant.inventaire);
  assert.deepEqual(passer(bi, fiche(['a'], 'mono')).inventaire, avant.inventaire);
});

test('les choix à faire ne réclament les objets de la classe qu’au niveau 1 : un personnage avancé a pu s’en servir', () => {
  const attente = (f) => choixEnAttente(regles, f).filter((c) => c.nature === 'classe_objet');
  const mono = passer(fiche([]), fiche(['a']));
  assert.equal(attente(mono).length, 1);
  assert.equal(attente({ ...mono, inventaire: prendreObjetDeClasse(regles, mono, 'a', 3, 0) }).length, 0);
  assert.equal(attente(fiche(['a', 'b'], 'bi')).length, 1);
  assert.equal(attente({ ...mono, xp: 1e9 }).length, 0);
});

test('dans la base : chaque classe a ses objets, toutes en donnent autant ; un objet du catalogue y est rattaché', () => {
  const nombres = new Set(vraies.classes.map((c) => c.objets.length));
  assert.equal(nombres.size, 1, `nombres d’objets différents : ${[...nombres]}`);
  assert.ok(vraies.classes.every((c) => c.objets.length > 0 && c.objets.every((o) => o.options.length && o.options.every((t) => t.trim()))));
  const ressource = vraies.ressources[0];
  const r = { ...regles, classes: [classe('c', [ressource.nom.toLowerCase()])] };
  const f = fiche(['c']);
  assert.equal(inventaireSelonLesClasses(r, f, fiche([]))[0].ressource_id, ressource.id, 'sans égard aux majuscules');
});
