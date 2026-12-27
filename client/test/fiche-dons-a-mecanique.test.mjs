// Les dons à mécanique propre : les barres d'âme et de sang de l'Omnittant et son « Choix » (décision R512), le coup de patte de l'Anansi et le bouclier du
// Protecteur (décision R511). Le test fabrique ses données dans une copie de la base : les textes qu'il lit sont les siens, et les valeurs se comparent
// entre elles, jamais à celles que le site de dev modifie.
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import * as T from '../src/lib/don-mecanique-texte.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const PHRASES = {
  'capacites/archimage-moissonneur': 'Débloque la barre d’âme.',
  'capacites/archimage-rituel-interdit': 'Débloque la barre de sang.',
  'capacites/archimage-choix': 'Choisissez 2 magies auxquelles vous allez être résistant.',
  'capacites/anansi-coup-dpatte': "Chaque attaque de corps à corps sera suivie d'un coup de patte qui infligera 1d8 de dégâts. (Estoc pour les F, Frappe pour les M)",
  'capacites/anansi-frappatte': 'Le coup de patte inflige 1d8 dégâts supplémentaires.',
  'capacites/anansi-pattagique': 'La patte peut taper dans l’élément de la magie innée.',
  'capacites/cuirasse-protecteur': '+10% à la parade, +5% Arme lourde, Les boucliers sont considérés comme des Pugilats et infligent un bonus de 4 dégâts, 2 points de maîtrise à répartir.',
};
const PI = 'magies/potentiel-illimite';

const regles = (() => {
  const copie = fichierTemporaire('dons-a-mecanique.db', 'dons-a-mecanique');
  copyFileSync(cheminDImport(), copie);
  const db = new DatabaseSync(copie);
  for (const [id, effet] of Object.entries(PHRASES)) assert.equal(db.prepare("UPDATE capacite SET effet = ?, type = 'passif' WHERE id = ?").run(effet, id).changes, 1, id);
  db.exec('DELETE FROM don_bonus');
  const r = JSON.parse(JSON.stringify(chargerReglesDeFiche(db)));
  db.close();
  return r;
})();

const xp = (niveau) => regles.niveaux.find((l) => l.niveau === niveau).xp_min;
const fiche = (classe, { niveau = 20, specialite = null, dons = [], ...x } = {}) => ({
  ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', mode_classe: 'mono', xp: xp(niveau),
  classes: [{ rang: 1, classe_id: `classes/${classe}`, specialite_id: specialite && `classes/${classe}#specialite:${specialite}` }],
  capacites: dons.map((capacite_id) => ({ capacite_id })), ...x,
});

test('les phrases se lisent en entier : une phrase voisine ne donne rien', () => {
  assert.equal(T.barreDebloqueeEcrite('Débloque la barre d’âme.'), 'ame');
  assert.equal(T.barreDebloqueeEcrite("Débloque la barre de sang."), 'sang');
  for (const t of ['Débloque la barre de chakra.', 'Débloque la barre d’âme pendant un tour.', 'Ne débloque pas la barre de sang.', 'Augmente la barre de sang.']) {
    assert.equal(T.barreDebloqueeEcrite(t), null, t);
  }
  assert.deepEqual(T.coupDePatteEcrit(PHRASES['capacites/anansi-coup-dpatte']), { nombre: 1, de: 'D8', types: { F: 'estoc', M: 'frappe' } });
  for (const t of ["Chaque attaque à distance sera suivie d'un coup de patte qui infligera 1d8 de dégâts. (Estoc pour les F, Frappe pour les M)",
    "Chaque attaque de corps à corps sera suivie d'un coup de patte qui infligera 1d8 de dégâts.", 'La patte peut taper dans l’élément de la magie innée.']) {
    assert.equal(T.coupDePatteEcrit(t), null, t);
  }
  assert.deepEqual(T.desDePatteEcrits(PHRASES['capacites/anansi-frappatte']), { nombre: 1, de: 'D8' });
  for (const t of ['L’attaque inflige 1d8 dégâts supplémentaires.', 'Le coup de patte inflige 1d8 dégâts supplémentaires une fois par combat.']) assert.equal(T.desDePatteEcrits(t), null, t);
  assert.equal(T.bouclierArmeEcrit(PHRASES['capacites/cuirasse-protecteur']), 4);
  for (const t of ['Les boucliers donnent +4AP et AM', 'Les boucliers ne sont pas considérés comme des Pugilats et infligent un bonus de 4 dégâts',
    'Les boucliers sont considérés comme des Pugilats et infligent un bonus de 4 dégâts en posture Offensif.']) assert.equal(T.bouclierArmeEcrit(t), null, t);
});

test('R512 : « Moissonneur » et « Rituel Interdit » donnent la 4ᵉ barre de la magie qui porte la ressource', () => {
  const omnittant = (don, x = {}) => fiche('archimage', { niveau: 15, magie_innee_id: PI, dons: don ? [don] : [], ...x });
  assert.equal(M.attributsDe(regles, omnittant(null)).quatriemeBarre, null);
  for (const [don, ressource, nom] of [['capacites/archimage-moissonneur', 'ame', 'Âme'], ['capacites/archimage-rituel-interdit', 'sang', 'Sang']]) {
    const magie = regles.magies.find((m) => m.barre4?.ressource === ressource);
    const barre = M.attributsDe(regles, omnittant(don)).quatriemeBarre;
    assert.ok(barre, don);
    assert.equal(barre.ressource, nom);
    assert.equal(barre.max, magie.barre4.max);
    assert.equal(barre.magie_id, magie.id);
    assert.equal(barre.classe, magie.classe ?? null);
    assert.match(barre.don, /\(/, 'le don et sa classe');
    const jauge = M.valeursDuMoment(regles, omnittant(don)).find((j) => j.champ === 'barre4_actuelle');
    assert.deepEqual([jauge.max, jauge.valeur], [magie.barre4.max, magie.barre4.max]);
    // le don n'est pas encore débloqué au niveau de la classe
    assert.equal(M.attributsDe(regles, omnittant(don, { xp: xp(5) })).quatriemeBarre, null);
    // la magie, elle, garde sa forme : sans nom de don
    const deLaMagie = M.attributsDe(regles, fiche('archimage', { magie_innee_id: magie.id })).quatriemeBarre;
    assert.equal('don' in deLaMagie, false);
  }
  // l'accessoire « maximum de sang ou d'âme » s'ajoute comme à la barre d'une magie
  const effet = regles.accessoires.find((e) => e.effets?.some((c) => c.cible === 'barre4_max' && c.valeur > 0));
  if (effet) {
    const avec = omnittant('capacites/archimage-moissonneur', { accessoires: [{ emplacement: 'collier', accessoire_effet_id: effet.id }] });
    assert.equal(M.attributsDe(regles, avec).quatriemeBarre.max, regles.magies.find((m) => m.barre4?.ressource === 'ame').barre4.max + effet.effets.find((c) => c.cible === 'barre4_max').valeur);
  }
});

test('R512 : « Choix » laisse choisir deux magies différentes, un cran chacune, sans le Potentiel Illimité', () => {
  const f = fiche('archimage', { magie_innee_id: PI, dons: ['capacites/archimage-choix'] });
  const choix = (x) => M.resistancesDe(regles, x).aChoisir.filter((c) => c.source === 'capacites/archimage-choix');
  const toutes = regles.magies.filter((m) => m.id !== PI).map((m) => m.id);
  assert.deepEqual(choix(f).map((c) => [c.rang, c.magie, c.crans, c.fait]), [[1, true, 1, false], [2, true, 1, false]]);
  for (const c of choix(f)) assert.deepEqual(c.options, toutes);
  assert.equal(M.choixEnAttente(regles, f).filter((a) => a.nature === 'resistance').length, 2);

  const [a, b] = toutes;
  const un = { ...f, ...M.resistanceApresChoix(f, 'capacites/archimage-choix', 1, a, true) };
  assert.equal(choix(un)[1].options.includes(a), false, 'la même magie deux fois n’est pas proposée');
  const deux = { ...un, ...M.resistanceApresChoix(un, 'capacites/archimage-choix', 2, b, true) };
  assert.equal(choix(deux)[0].options.includes(b), false);
  const crans = (x, id) => M.resistancesDe(regles, x).paliers.flatMap((p) => p.cibles).find((c) => c.type === 'magie' && c.id === id)?.crans ?? 0;
  assert.equal(crans(deux, a) - crans(f, a), 1);
  assert.equal(crans(deux, b) - crans(f, b), 1);
  assert.deepEqual(M.resistanceChoixValables(regles, deux), [{ source: 'capacites/archimage-choix', rang: 1, magie_id: a }, { source: 'capacites/archimage-choix', rang: 2, magie_id: b }]);
  // deux fois la même magie enregistrée : la seconde ne compte pas
  const double = { ...f, resistance_choix: [1, 2].map((rang) => ({ source: 'capacites/archimage-choix', rang, magie_id: a })) };
  assert.equal(crans(double, a) - crans(f, a), 1);
  assert.deepEqual(M.resistanceChoixValables(regles, double), [{ source: 'capacites/archimage-choix', rang: 1, magie_id: a }]);
});

const armeDe = (critere) => regles.armes.find((a) => critere(regles.familles_armes.find((f) => f.id === a.famille_id), a));
const contact = armeDe((f) => f?.categorie === 'contact');
const distance = armeDe((f) => f?.categorie === 'distance');
const anansi = (x = {}) => fiche('anansi', { niveau: 10, specialite: 'marionnettiste', armes: [{ rang: 1, arme_id: contact.id }, { rang: 2, arme_id: distance.id }], ...x });
const FRAPPATTE = { dons: ['capacites/anansi-frappatte'] };

test('R511 : le coup de patte suit chaque arme de contact, son dé seul', () => {
  const { nom } = regles.classes.find((c) => c.id === 'classes/anansi').dons.find((d) => d.id === 'capacites/anansi-coup-dpatte');
  assert.deepEqual(M.coupDePatte(regles, anansi(), 1), {
    notation: '1D8', texte: '1D8', moment: [], type: null, typeTexte: 'Estoc (F) ou Frappe (M)', noms: [`${nom} (${regles.classes.find((c) => c.id === 'classes/anansi').nom})`], diviseur: 1, element: null,
  });
  assert.equal(M.coupDePatte(regles, anansi(), 2), null, 'arme à distance');
  assert.equal(M.coupDePatte(regles, anansi(), 3), null, 'pas d’arme à ce rang');
  assert.equal(M.coupDePatte(regles, anansi({ classes: [] }), 1), null, 'sans le don');
  const deux = M.coupDePatte(regles, anansi(FRAPPATTE), 1);
  assert.deepEqual([deux.notation, deux.texte, deux.noms.length], ['2D8', '2D8', 2]);
  for (const sexe of [undefined, null]) assert.equal(M.coupDePatte(regles, anansi({ sexe }), 1).type, null);
  assert.deepEqual(M.coupDePatte(regles, anansi({ sexe: 'F' }), 1).type, { id: 'estoc', nom: 'Estoc' });
  assert.deepEqual(M.coupDePatte(regles, anansi({ sexe: 'M' }), 1).type, { id: 'frappe', nom: 'Frappe' });
  assert.equal(M.coupDePatte(regles, anansi({ sexe: 'F' }), 1).typeTexte, 'Estoc');
});

test('R511 : « Pattagique » laisse la patte frapper dans l’élément de la magie innée, son type physique gardé', () => {
  assert.equal(T.patteElementaireEcrite(PHRASES['capacites/anansi-pattagique']), true);
  for (const t of ['La patte peut taper dans l’élément de la magie acquise.', 'La patte peut taper dans l’élément de la magie innée une fois par combat.', '', null]) {
    assert.equal(T.patteElementaireEcrite(t), false, String(t));
  }
  const magie = regles.magies.find((m) => m.id !== PI);
  const patte = (x = {}) => M.coupDePatte(regles, anansi({ sexe: 'F', specialite: 'cemies', magie_innee_id: magie.id, dons: ['capacites/anansi-pattagique'], ...x }), 1);
  assert.deepEqual([patte().element, patte().typeTexte], [{ id: magie.id, nom: magie.nom }, 'Estoc']);
  assert.equal(patte({ dons: [] }).element, null, 'sans le don');
  assert.equal(patte({ xp: xp(4) }).element, null, 'le don n’est pas encore débloqué');
  assert.equal(patte({ magie_innee_id: null }).element, null, 'sans magie innée');
  assert.equal(patte({ magie_innee_id: PI }).element, null, 'Potentiel Illimité');
});

test('R511 : les postures jouent sur la patte comme sur tout dégât infligé', () => {
  const magie = regles.magies.find((m) => m.id !== PI && !(regles.armes_elementaires ?? []).some((a) => a.magie_id === m.id && a.arme_id === contact.id)).id;
  const enPosture = (critere) => {
    const p = regles.postures.find((x) => critere(M.postureDuMoment(regles, anansi({ ...FRAPPATTE, magie_innee_id: magie, posture_id: x.id })) ?? {}));
    assert.ok(p, 'posture attendue');
    return M.coupDePatte(regles, anansi({ ...FRAPPATTE, magie_innee_id: magie, posture_id: p.id }), 1);
  };
  const offensif = enPosture((p) => p.degatsMaximum);
  assert.deepEqual([offensif.notation, offensif.texte], ['2D8', '16']);
  const { posture } = M.postureDuMoment(regles, anansi({ posture_id: regles.postures.find((x) => M.postureDuMoment(regles, anansi({ posture_id: x.id }))?.degatsMaximum).id }));
  assert.equal(offensif.moment.length, 1, 'la page dit d’où vient la valeur');
  assert.equal(offensif.moment[0].valeur, 16);
  assert.ok(offensif.moment[0].nom.includes(posture.nom), offensif.moment[0].nom);
  assert.equal(enPosture((p) => p.diviseur > 1).diviseur, 2);
  const inutilisable = regles.postures.find((x) => M.postureDuMoment(regles, anansi({ magie_innee_id: magie, posture_id: x.id }))?.armesInutilisables);
  assert.equal(M.coupDePatte(regles, anansi({ magie_innee_id: magie, posture_id: inutilisable.id }), 1), null);
});

const forme = regles.boucliers[0];
const matiere = regles.boucliers_formes_matieres.find((b) => b.classe_id === forme.id);
const pugilat = regles.armes.find((a) => a.famille_id === 'pugilat' && !a.bonus_degats);
const BOUCLIER = { bouclier_classe_id: forme.id, bouclier_materiaux: [{ rang: 1, materiau_id: matiere.materiau_id, quantite: forme.classe }] };
const cuirasse = (x = {}) => fiche('cuirasse', { niveau: 10, specialite: 'protecteur', ...BOUCLIER, armes: [{ rang: 1, arme_id: pugilat.id }], ...x });

test('R511 : le bouclier du Protecteur frappe comme une arme de pugilat, avec le bonus que son don écrit', () => {
  for (const force of [0, 2, 4]) {
    const f = cuirasse({ caracteristiques: [{ caracteristique_id: 'force', valeur: force }] });
    const arme = M.degatsDArmeDuMoment(regles, f, 1);
    const b = M.degatsDuBouclier(regles, f);
    assert.equal(b.nom, M.bouclierDe(regles, f).nom);
    assert.deepEqual([b.nombre, b.de], [arme.nombre, arme.de], 'la maîtrise Pugilat et le dé selon la Force');
    assert.equal(b.total, arme.total + 4);
    assert.ok(b.bonus.some((x) => x.valeur === 4 && /Protecteur|\(/.test(x.nom)));
    assert.deepEqual(b.nonComptes, arme.nonComptes);
  }
  const f = cuirasse();
  for (const x of regles.postures.map((p) => ({ ...f, posture_id: p.id }))) {
    const arme = M.degatsDArmeDuMoment(regles, x, 1);
    const b = M.degatsDuBouclier(regles, x);
    assert.deepEqual([b.diviseur, b.inutilisable, b.moment.length], [arme.diviseur, arme.inutilisable, arme.moment.length]);
  }
});

test('R511 : le bouclier du Protecteur inflige des dégâts de Frappe, et ce qui vise la Frappe le touche', () => {
  const f = cuirasse();
  const b = M.degatsDuBouclier(regles, f);
  assert.deepEqual(b.type, { id: 'frappe', nom: 'Frappe' });
  // un bonus de don « aux dégâts de Frappe » s'ajoute à la ligne du bouclier
  const autre = regles.classes.find((c) => c.id === 'classes/cuirasse').dons.find((d) => d.type === 'passif' && !d.bouclier_arme && d.niveau <= 10);
  const copie = structuredClone(regles);
  const don = copie.classes.find((c) => c.id === 'classes/cuirasse').dons.find((d) => d.id === autre.id);
  don.degats = { valeur: 3, portee: { types: ['frappe'] } };
  const acquis = cuirasse({ dons: [autre.id] });
  assert.equal(M.degatsDuBouclier(copie, acquis).total, M.degatsDuBouclier(regles, acquis).total + 3);
});

test('R507, R511 : un bonus « avec deux armes » va aux deux armes portées, pas au bouclier qui frappe', () => {
  const autre = regles.classes.find((c) => c.id === 'classes/cuirasse').dons.find((d) => d.type === 'passif' && !d.bouclier_arme && d.niveau <= 10);
  const copie = structuredClone(regles);
  const don = copie.classes.find((c) => c.id === 'classes/cuirasse').dons.find((d) => d.id === autre.id);
  const f = cuirasse({ dons: [autre.id], armes: [1, 2].map((rang) => ({ rang, arme_id: pugilat.id })) });
  const totaux = (r) => [M.degatsDArme(r, f, 1).total, M.degatsDArme(r, f, 2).total, M.degatsDuBouclier(r, f).total];
  delete don.bonus;
  const [un, deux, bouclier] = totaux(copie);
  don.bonus = [{ cible: 'degats_armes', valeur: 5, condition: 'deux_armes' }];
  assert.deepEqual(totaux(copie), [un + 5, deux + 5, bouclier]);
  // sans condition, le bonus vaut pour toute arme, le bouclier compris
  don.bonus = [{ cible: 'degats_armes', valeur: 5 }];
  assert.deepEqual(totaux(copie), [un + 5, deux + 5, bouclier + 5]);
});

test('R511 : sans bouclier complet, avec un bouclier cassé ou sans le don, pas de ligne ; le compte des deux armes ne change pas', () => {
  assert.equal(M.degatsDuBouclier(regles, cuirasse({ bouclier_classe_id: null })), null);
  assert.equal(M.degatsDuBouclier(regles, cuirasse({ bouclier_materiaux: [] })), null);
  assert.equal(M.degatsDuBouclier(regles, cuirasse({ bouclier_solidite: 0 })), null);
  assert.equal(M.degatsDuBouclier(regles, cuirasse({ xp: xp(4) })), null);
  const f = cuirasse();
  assert.equal(M.attaqueADeuxArmes(regles, f), null);
  assert.deepEqual(M.bonusDesDons(regles, f), M.bonusDesDons(regles, { ...f, ...{ bouclier_classe_id: null } }));
  // le +4 est celui du bouclier : la ligne de l'arme ne le compte ni ne le signale
  assert.equal(M.degatsDArme(regles, f, 1).nonComptes.some((n) => n.raison === 'bouclier'), false);
});
