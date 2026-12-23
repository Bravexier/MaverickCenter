// Réponses du 8 novembre : plafond d'une caractéristique (R469 (3)), seconde classe au niveau 0 (R469 (4)), bouclier sans classe (R469 (2)),
// créatures invoquées à deux magies (R471 (1)). Aucun texte ni valeur modifiable sur le site de dev n'est figé : les règles d'essai les posent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { donneUnBouclier } from '../src/lib/bouclier-texte.mjs';
import { controlesParGravite, libelleDuControle } from '../src/lib/fiche-controles.mjs';
import { defensesElementaires } from '../src/lib/bestiaire-db.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { attributsDe, bouclierDe, bouclierSansClasse, caracteristiquesDe, classesDe } from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';

const regles = JSON.parse(JSON.stringify(chargerReglesDeFiche(ouvrirBase({ sansExemples: false }))));
const fiche = (autres = {}) => ({ ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', ...autres });
const classes = (...ids) => ids.map((classe_id, i) => ({ rang: i + 1, classe_id, specialite_id: null }));

test('plafond (R469 (3)) : l’accessoire monte la base, le +1 de la magie innée s’ajoute par-dessus', () => {
  const effet = regles.accessoires.find((a) => (a.effets ?? []).some((c) => c.cible === 'caracteristique' && c.cible_id === 'social'));
  const f = (base) => fiche({
    magie_innee_id: 'magies/magie-du-feu', accessoires: [{ emplacement: 'chef', accessoire_effet_id: effet.id, valeur: null, maudit: 0 }],
    caracteristiques: [{ caracteristique_id: 'social', base, croix: 0 }],
  });
  const social = (base) => caracteristiquesDe(regles, f(base)).find((c) => c.id === 'social');
  const max = Math.min(regles.constantes['accessoire.caracteristique_max'], social(1).max);
  const plus = social(1).bonus;
  assert.ok(plus > 0, 'la magie innée donne son bonus');
  assert.deepEqual([social(max - 1).accessoire, social(max - 1).valeur], [1, max + plus]);
  assert.deepEqual([social(max).accessoire, social(max).valeur], [0, max + plus]);
});

test('seconde classe (R469 (4)) : sa santé, son chakra et sa barrière de départ comptent à partir de son niveau 1', () => {
  const avec = (xp) => fiche({ xp, mode_classe: 'mono', classes: classes('classes/guerrier', 'classes/moine') });
  const moine = regles.classes.find((c) => c.id === 'classes/moine');
  const guerrier = regles.classes.find((c) => c.id === 'classes/guerrier');
  const debut = avec(0);
  assert.equal(classesDe(regles, debut)[1].niveau, 0);
  assert.equal(attributsDe(regles, debut).detail.sante.classes, guerrier.sante, 'la classe 1 compte même à son premier niveau');
  const tard = avec(10 ** 9);
  assert.ok(classesDe(regles, tard)[1].niveau >= 1);
  const a = attributsDe(regles, tard).detail;
  assert.deepEqual([a.sante.classes, a.chakra.classes, a.barriere.classes], [guerrier.sante + moine.sante, guerrier.chakra + moine.chakra, guerrier.barriere + moine.barriere]);
});

test('bouclier (R469 (2)) : signalé sans ligne de bouclier ni don ; biclassage, une classe suffit ; le Porte-étendard n’est pas visé', () => {
  const sans = (xp, ...ids) => bouclierSansClasse(regles, fiche({ xp, mode_classe: 'bi', classes: classes(...ids) }));
  assert.equal(sans(0, 'classes/moine'), true);
  assert.equal(sans(0, 'classes/porte-etendard'), false);
  assert.equal(sans(0, 'classes/guerrier'), false);
  assert.equal(sans(0, 'classes/moine', 'classes/guerrier'), false, 'en biclassage, une des deux suffit');
  assert.equal(sans(0, 'classes/moine', 'classes/flagelleur'), true);
  // le don qui en donne un, une fois débloqué et choisi
  const moine = regles.classes.find((c) => c.id === 'classes/moine');
  const don = moine.dons.find((d) => d.boucliers_donnes);
  assert.ok(don, 'un don du Moine donne un bouclier');
  const templier = fiche({ xp: 10 ** 9, mode_classe: 'bi', classes: [{ rang: 1, classe_id: 'classes/moine', specialite_id: don.specialite_id }], capacites: [{ capacite_id: don.id }] });
  assert.equal(bouclierSansClasse(regles, templier), false);
  // signalé sur le bouclier, rien n'est retiré
  const b = bouclierDe(regles, fiche({ classes: classes('classes/moine'), bouclier_classe_id: 'targe' }));
  assert.deepEqual([b.forme.id, b.interdit], ['targe', true]);
});

test('bouclier : la maîtrise qu’écrit un don se lit (R469 (2)), pas un don qui parle seulement des boucliers', () => {
  assert.equal(donneUnBouclier('Maîtrise les boucliers classe 1 à 3, +2 points de maîtrise Arbalètes.'), true);
  assert.equal(donneUnBouclier('+5% Intimidation. Maîtrise les 3 armures, les Boucliers 1 à 4, +2 points de maîtrise à répartir.'), true);
  assert.equal(donneUnBouclier('Les boucliers donnent +2AP et AM'), false);
  assert.equal(donneUnBouclier('+10% à la parade, Les boucliers sont considérés comme des Pugilats'), false);
});

test('créatures à deux magies (R471 (1)) : grande résistance, grande vulnérabilité, neutre absent', () => {
  const paliers = [{ id: 'gr', libelle: 'GR', min: 2, max: 2 }, { id: 'r', libelle: 'R', min: 1, max: 1 }, { id: 'v', libelle: 'V', min: -1, max: -1 }, { id: 'gv', libelle: 'GV', min: -2, max: -2 }];
  const l = (cible, sens) => ({ cible, cible_type: 'magie', cible_magie_id: cible, sens });
  const d = defensesElementaires(paliers, [l('a', 'resistance'), l('a', 'resistance'), l('b', 'vulnerabilite'), l('b', 'vulnerabilite'),
    l('c', 'resistance'), l('c', 'vulnerabilite'), l('d', 'resistance'), l('e', 'vulnerabilite')], ['X', 'Y']);
  assert.deepEqual(d.magies, ['X', 'Y']);
  assert.deepEqual(d.paliers.map((p) => [p.id, p.cibles.map((c) => c.nom)]), [['gr', ['a']], ['r', ['d']], ['v', ['e']], ['gv', ['b']]]);
  assert.equal(defensesElementaires(paliers, [], ['X']), null);
});

test('contrôle « bouclier sans classe » : libellé et erreur à revoir', () => {
  assert.notEqual(libelleDuControle('bouclier_sans_classe'), 'bouclier_sans_classe');
  assert.equal(controlesParGravite([{ regle: 'bouclier_sans_classe', detail: 'targe' }]).erreurs, 1);
});

