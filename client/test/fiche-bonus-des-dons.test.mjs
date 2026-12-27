// Les bonus chiffrés des dons comptés par la fiche (décision R502 : « Il faudra repenser la table des dons pour inclure ce type de bonus » ; table don_bonus,
// migration 0198 ; lib/fiche-moteur.mjs#bonusDesDons) : AP et AM de base, santé, chakra, barrière, initiative, vitesses, portée et dégâts des armes, AM de la
// Symbiose. Les bonus sont posés par le test sur une copie de l'état d'import (test/aide-bonus-des-dons.mjs) : ceux du site de dev se modifient librement.
//   node --test test/fiche-bonus-des-dons.test.mjs
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { CIBLES_DES_BONUS, CONDITIONS_DES_BONUS } from '../src/lib/don-bonus.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { reglesAvecDesBonus } from './aide-bonus-des-dons.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';

const don = (id, cible, valeur, reste = {}) => ({ capacite_id: `capacites/${id}`, cible, valeur, ...reste });
const entree = (id, cible, valeur, reste = {}) => ({ entree_id: `classes/mage-bleu#entree:${id}`, cible, valeur, ...reste });
const deRace = (id, cible, valeur, reste = {}) => ({ race_don_id: id, cible, valeur, ...reste });
const avec = reglesAvecDesBonus('avec', [
  don('moine-fidelite', 'armure_am', 5),
  don('mage-mage-blanc', 'armure_am', 4),
  don('pugiliste-vivre-et-vivre', 'armure_ap', 3),
  don('pugiliste-lutteur', 'sante', 10),
  don('archimage-elementaliste', 'chakra', 7),
  don('jackalope-empressement', 'initiative', 1, { pas: 1, niveaux: 5 }),
  don('namazu-poisson-frais', 'vitesse_sol', 1),
  don('namazu-poisson-frais', 'vitesse_nage', -2),
  don('mage-vert-cest-la-defense', 'symbiose_am', 2),
  don('grenadier-dartifice', 'portee_armes', 2, { arme_famille_id: 'bombes' }),
  don('lancier-plus-loin', 'portee_armes', 2, { arme_famille_id: 'arme-de-jet' }),
  don('lancier-plus-loin', 'portee_armes', 2, { arme_famille_id: 'lance-arme-dhast' }),
  entree('terre:peau-dure', 'armure_ap', 2),
  entree('necromancie:squelettique', 'armure_ap', 2, { condition: 'sans_armure' }),
  deRace('races/orios#don:terre-en-innee', 'degats_armes', 2, { pas: 2, niveaux: 5 }),
]);
const sans = reglesAvecDesBonus('sans', []);

const xpDuNiveau = (n) => sans.niveaux.find((l) => l.niveau === n).xp_min;
/** Un personnage d'essai : une classe, sa spécialité, ses dons à choix ; en bi-classe, le niveau de sa classe est le niveau global `niveau` (R2). */
const fiche = (classe, niveau, { specialite = null, dons = [], ...reste } = {}) => ({
  ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', magie_innee_id: 'magies/magie-du-feu', xp: xpDuNiveau(niveau), mode_classe: 'bi',
  classes: classe ? [{ rang: 1, classe_id: `classes/${classe}`, specialite_id: specialite && `classes/${classe}#specialite:${specialite}` }] : [],
  capacites: dons.map((id) => ({ capacite_id: `capacites/${id}` })), ...reste,
});
/** Ce que les bonus ajoutent à un attribut de la fiche. */
const ecart = (f, cle, regles = avec) => M.attributsDe(regles, f)[cle] - M.attributsDe(sans, f)[cle];
const nomDuDon = (id) => sans.classes.flatMap((c) => c.dons.map((d) => ({ ...d, classe: c.nom }))).find((d) => d.id === `capacites/${id}`);

test('R502 : l’AM de base d’un don de classe compte dès son niveau, sous son nom dans le détail de la défense', () => {
  assert.equal(ecart(fiche('moine', 4), 'am'), 0, 'pas encore acquis');
  const f = fiche('moine', 5);
  assert.equal(ecart(f, 'am'), 5);
  assert.equal(ecart(f, 'ap'), 0);
  const d = nomDuDon('moine-fidelite');
  const [defense, avant] = [M.defenseDe(avec, f), M.defenseDe(sans, f)];
  assert.equal(defense.am.total, avant.am.total + 5);
  assert.deepEqual(defense.am.detail, [...avant.am.detail, { nom: `${d.nom} (${d.classe})`, valeur: 5 }], 'la base ne change pas, le don a sa ligne');
  // et l'armure magique plus haute retire autant des dégâts magiques reçus
  const coup = { entrants: 40, type: 'magique', element: 'magies/magie-de-leau' };
  assert.equal(M.degatsRecus(avec, f, coup).armure, M.degatsRecus(sans, f, coup).armure + 5);
});

test('R502 : « +4 AM » d’une spécialité s’ajoute au +4 de la classe magique ; une autre spécialité ou un don à choix pas pris ne donne rien', () => {
  const blanc = fiche('mage', 10, { specialite: 'mage-blanc' });
  assert.equal(ecart(blanc, 'am'), 4);
  assert.equal(M.attributsDe(avec, blanc).am, 2 * avec.am_classe_magique, 'la classe magique, puis le don');
  assert.equal(ecart(fiche('mage', 9, { specialite: 'mage-blanc' }), 'am'), 0);
  assert.equal(ecart(fiche('mage', 10), 'am'), 0);
  assert.equal(ecart(fiche('pugiliste', 20, { specialite: 'lutteur' }), 'ap'), 0, 'un don à choix compte une fois choisi');
  assert.equal(ecart(fiche('pugiliste', 20, { specialite: 'lutteur', dons: ['pugiliste-vivre-et-vivre'] }), 'ap'), 3);
});

test('R502 : santé et chakra d’un don montent le maximum ; la barrière suit la moitié du chakra', () => {
  const lutteur = fiche('pugiliste', 10, { specialite: 'lutteur' });
  assert.equal(ecart(lutteur, 'sante'), 10);
  assert.equal(M.attributsDe(avec, lutteur).detail.sante.dons, 10);
  assert.equal(M.valeursDuMoment(avec, lutteur).find((j) => j.champ === 'sante_actuelle').max, M.attributsDe(sans, lutteur).sante + 10);
  const omnittant = fiche('archimage', 10, { magie_innee_id: 'magies/potentiel-illimite', dons: ['archimage-elementaliste'] });
  assert.equal(ecart(omnittant, 'chakra'), 7);
  assert.equal(ecart(omnittant, 'corruptionMax'), 7);
  const [a, b] = [M.attributsDe(avec, omnittant), M.attributsDe(sans, omnittant)];
  assert.equal(a.barriere - b.barriere, Math.floor(a.chakra / 2) - Math.floor(b.chakra / 2));
});

test('R502, R110 : une progression se compte au niveau de la classe du don, « base + pas × ⌊niveau ÷ N⌋ »', () => {
  for (const [niveau, valeur] of [[1, 1], [4, 1], [5, 2], [9, 2], [10, 3], [20, 5]]) {
    const f = fiche('jackalope', niveau);
    assert.equal(ecart(f, 'initiativeBonus'), valeur, `niveau ${niveau}`);
    assert.equal(M.attributsDe(avec, f).initiativeDons, valeur);
  }
  // mono-classe : deux niveaux de classe par niveau global (R2) ; c'est le niveau de la classe qui compte
  const mono = fiche('jackalope', 5, { mode_classe: 'mono' });
  assert.equal(M.classesDe(avec, mono)[0].niveau, 10);
  assert.equal(ecart(mono, 'initiativeBonus'), 3);
});

test('R502, R110 : le bonus d’un don de race se compte au niveau global, sur toutes les armes', () => {
  const orios = (niveau, reste = {}) => fiche('guerrier', niveau, { race_id: 'races/orios', ethnie_id: 'races/orios#ethnie:orios-de-terre', magie_innee_id: 'magies/magie-de-la-terre', ...reste });
  for (const famille of ['epees', 'arc', 'pugilat']) {
    const arme = avec.armes.find((a) => a.famille_id === famille);
    for (const [niveau, valeur] of [[1, 2], [4, 2], [5, 4], [10, 6]]) {
      const f = orios(niveau, { armes: [{ rang: 1, arme_id: arme.id }] });
      const [a, b] = [M.degatsDArme(avec, f, 1), M.degatsDArme(sans, f, 1)];
      assert.equal(a.total - b.total, valeur, `${famille}, niveau ${niveau}`);
      assert.equal(a.bonus.length, b.bonus.length + 1);
      assert.ok(a.bonus.at(-1).nom.includes(avec.races.find((r) => r.id === 'races/orios').nom), a.bonus.at(-1).nom);
    }
  }
  // mono-classe : la classe est au niveau 10, le personnage au niveau global 5
  const mono = orios(5, { mode_classe: 'mono', armes: [{ rang: 1, arme_id: avec.armes.find((a) => a.famille_id === 'epees').id }] });
  assert.equal(M.degatsDArme(avec, mono, 1).total - M.degatsDArme(sans, mono, 1).total, 4);
});

test('R502 : les vitesses au sol et dans l’eau, un bonus négatif compris', () => {
  const f = fiche('namazu', 10, { specialite: 'batailleur', dons: ['namazu-poisson-frais'] });
  assert.deepEqual([ecart(f, 'vitesseSol'), ecart(f, 'vitesseNage')], [1, -2]);
  const a = M.attributsDe(avec, f);
  assert.deepEqual([a.vitesseDons, a.vitesseNageDons], [1, -2]);
  const sansRace = M.attributsDe(avec, { ...f, race_id: null, ethnie_id: null });
  assert.deepEqual([sansRace.vitesseSol, sansRace.vitesseNage], [null, null], 'sans race, pas de vitesse');
  // changer de race ne retire pas la classe : chez une race qui ne nage pas, le −2 ne descend pas sous 0
  const rokh = avec.races.find((r) => r.vitesse_nage === 0);
  assert.equal(M.attributsDe(avec, { ...f, race_id: rokh.id, ethnie_id: null }).vitesseNage, 0);
});

test('R502 : en bi-classe, un don de la seconde classe compte comme celui de la première, au niveau de sa classe', () => {
  const deux = (premiere, seconde, niveau) => fiche(null, niveau, { classes: [premiere, seconde].map((c, i) => ({ rang: i + 1, classe_id: `classes/${c}`, specialite_id: null })) });
  assert.equal(ecart(deux('guerrier', 'moine', 5), 'am'), 5);
  assert.equal(ecart(deux('moine', 'guerrier', 5), 'am'), 5);
  assert.equal(ecart(deux('guerrier', 'moine', 4), 'am'), 0);
});

test('R502, R128 : un bonus posé sur un don qui n’est pas un passif (action, actif, réaction) ne compte pas : son texte ne joue que sur le moment', () => {
  for (const type of ['action', 'actif', 'reaction']) {
    const cible = sans.classes.flatMap((c) => c.dons.map((d) => ({ ...d, classe: c.id.split('/')[1] }))).find((d) => d.type === type && d.nature === 'classe' && !d.choix);
    assert.ok(cible, type);
    const regles = reglesAvecDesBonus(`type-${type}`, [{ capacite_id: cible.id, cible: 'armure_ap', valeur: 4 }]);
    const f = fiche(cible.classe, 20);
    assert.ok(M.donsAcquis(regles, f).some((c) => c.dons.some((d) => d.id === cible.id && d.bonus)), `${cible.id} : acquis, avec son bonus`);
    assert.equal(ecart(f, 'ap', regles), 0, cible.id);
  }
  const bleu = sans.classes.find((c) => c.id === 'classes/mage-bleu');
  const active = bleu.entrees.find((e) => e.type !== 'passif');
  const source = bleu.dons.find((d) => d.magie_visee === 'innee' && d.niveau <= 10);
  const regles = reglesAvecDesBonus('type-entree', [{ entree_id: active.id, cible: 'armure_ap', valeur: 4 }]);
  const f = fiche('mage-bleu', 10, { magie_innee_id: active.magie_id, dons_obtenus: [{ source: source.id, entree_id: active.id }] });
  assert.ok(M.donsVariables(regles, f).dons.some((v) => v.etat === 'choisi' && v.entree.id === active.id && v.entree.bonus), `${active.id} : obtenue, avec son bonus`);
  assert.equal(ecart(f, 'ap', regles), 0, active.id);
});

test('R502, R181 : une entrée du tableau du Mage Bleu compte une fois obtenue ; « sans armure » tombe avec une armure, de base ou élémentaire', () => {
  const source = avec.classes.find((c) => c.id === 'classes/mage-bleu').dons.find((d) => d.magie_visee === 'innee' && d.niveau <= 10);
  const bleu = (magie, entreeId, reste = {}) => fiche('mage-bleu', 10, { magie_innee_id: `magies/${magie}`, dons_obtenus: entreeId ? [{ source: source.id, entree_id: `classes/mage-bleu#entree:${entreeId}` }] : [], ...reste });
  assert.equal(ecart(bleu('magie-de-la-terre', 'terre:peau-dure'), 'ap'), 2);
  assert.equal(ecart(bleu('magie-de-la-terre', null), 'ap'), 0, 'pas choisie');
  assert.equal(ecart(bleu('magie-du-feu', 'terre:peau-dure'), 'ap'), 0, 'hors de la liste de sa magie : sans effet');
  const nu = bleu('magie-de-la-necromancie', 'necromancie:squelettique');
  assert.equal(ecart(nu, 'ap'), 2);
  assert.equal(ecart({ ...nu, armure_id: avec.armures[0].id }, 'ap'), 0);
  assert.equal(ecart({ ...nu, armure_elementaire_id: avec.armures_elementaires[0].id }, 'ap'), 0);
  // la progression d'une entrée suit le niveau de sa classe : mono-classe, deux niveaux de classe par niveau global (R2)
  const progresse = reglesAvecDesBonus('entree-progressive', [entree('terre:peau-dure', 'armure_ap', 1, { pas: 1, niveaux: 5 })]);
  const mono = { ...bleu('magie-de-la-terre', 'terre:peau-dure'), mode_classe: 'mono' };
  assert.deepEqual([M.classesDe(progresse, mono)[0].niveau, ecart(mono, 'ap', progresse)], [20, 5]);
});

test('R502 : chaque condition que le site de dev propose est tenue par la fiche : le bonus tombe dès qu’elle n’est plus vraie', () => {
  const epee = avec.armes.find((a) => a.famille_id === 'epees').id;
  const armure = { armure_id: avec.armures[0].id };
  const deuxArmes = { armes: [{ rang: 1, arme_id: epee }, { rang: 2, arme_id: epee }] };
  // par condition : la fiche où elle est vraie, puis la même où elle ne l'est plus (R507, R509, R510). La défense compte aussi les bonus du moment
  // (R509), que les totaux des attributs ne comptent pas
  const ROMPUE = {
    sans_armure: [{}, armure], avec_armure: [armure, {}], deux_armes: [deuxArmes, { armes: deuxArmes.armes.slice(1) }],
    sante_sous_moitie: [{ sante_actuelle: 0 }, {}], chakra_sur_moitie: [{}, { chakra_actuel: 0 }],
  };
  // « premier coup du tour » ne vise que les dégâts reçus : la condition est l'option de degatsRecus (R508)
  assert.deepEqual(CONDITIONS_DES_BONUS.map((c) => c.valeur).sort(), [...Object.keys(ROMPUE), 'premier_coup_du_tour'].sort(), 'une condition nouvelle s’ajoute au moteur et à ce test');
  const ap = (regles, f) => M.defenseDe(regles, f).ap.total;
  for (const [condition, [vraie, rompue]] of Object.entries(ROMPUE)) {
    const regles = reglesAvecDesBonus(`condition-${condition}`, [don('moine-fidelite', 'armure_ap', 3, { condition })]);
    assert.deepEqual([vraie, rompue].map((x) => ap(regles, fiche('moine', 5, x)) - ap(sans, fiche('moine', 5, x))), [3, 0], condition);
  }
  const regles = reglesAvecDesBonus('condition-premier-coup', [don('moine-fidelite', 'degats_subis', -3, { condition: 'premier_coup_du_tour' })]);
  const recus = (premierCoup) => M.degatsRecus(regles, fiche('moine', 5), { entrants: 100, type: 'taille', premierCoup }).recus;
  assert.equal(recus(false) - recus(true), 3);
});

test('R502 : « L’AM de Symbiose est Doublée » double l’AM de la posture, en Symbiose comme au Mode Hyper 100 %, et rien d’autre', () => {
  const SYMBIOSE = avec.postures.find((p) => p.chiffres?.some((c) => c?.cible === 'symbiose_am')).id;
  const vert = (reste) => fiche('mage-vert', 20, { specialite: 'mage-jade', dons: ['mage-vert-cest-la-defense'], ...reste });
  const f = vert({ posture_id: SYMBIOSE });
  const [a, b] = [M.postureDuMoment(avec, f), M.postureDuMoment(sans, f)];
  assert.ok(b.symbiose.am > 0);
  assert.deepEqual([a.symbiose.am, a.am, a.symbiose.degats, a.ap], [2 * b.symbiose.am, 2 * b.am, b.symbiose.degats, b.ap]);
  assert.equal(M.defenseDe(avec, f).am.total, M.defenseDe(sans, f).am.total + b.symbiose.am);
  // la posture garde sa ligne, le don a la sienne
  const nom = nomDuDon('mage-vert-cest-la-defense');
  assert.deepEqual(M.defenseDe(avec, f).am.detail, M.defenseDe(sans, f).am.detail.flatMap((l) => (
    l.nom === b.libelle ? [l, { ...l, nom: `${nom.nom} (${nom.classe})`, valeur: b.symbiose.am }] : [l])));
  assert.equal(ecart(f, 'am'), 0, 'l’AM de base ne bouge pas');
  assert.equal(M.defenseDe(avec, vert({})).am.total, M.defenseDe(sans, vert({})).am.total, 'hors de la posture, rien');
  const cent = vert({ mode_hyper: 1, mode_hyper_100: 1 });
  const [c, d] = [M.postureDuMoment(avec, cent), M.postureDuMoment(sans, cent)];
  assert.ok(d.cent);
  assert.equal(c.am, d.am + d.symbiose.am);
});

test('R502 : la portée d’une famille d’armes, avec le nom de ce qui la donne', () => {
  const portee = (regles, f) => M.degatsDArme(regles, f, 1);
  const de = (famille) => ({ armes: [{ rang: 1, arme_id: avec.armes.find((a) => a.famille_id === famille).id }] });
  const grenadier = (famille) => fiche('grenadier', 10, { specialite: 'bombardier', dons: ['grenadier-dartifice'], ...de(famille) });
  const nom = nomDuDon('grenadier-dartifice');
  assert.equal(portee(avec, grenadier('bombes')).porteeEnPlus, 2);
  assert.deepEqual(portee(avec, grenadier('bombes')).porteeDetail, [{ nom: `${nom.nom} (${nom.classe})`, valeur: 2 }]);
  assert.deepEqual([portee(avec, grenadier('arc')).porteeEnPlus, portee(avec, grenadier('arc')).porteeDetail], [0, []]);
  const lancier = (famille) => fiche('lancier', 20, { specialite: 'maitre-dhast', dons: ['lancier-plus-loin'], ...de(famille) });
  assert.deepEqual(['arme-de-jet', 'lance-arme-dhast', 'epees'].map((x) => portee(avec, lancier(x)).porteeEnPlus), [2, 2, 0]);
  assert.equal(portee(avec, grenadier('bombes')).total, portee(sans, grenadier('bombes')).total, 'la portée ne change pas les dégâts');
  // les dégâts d'une seule famille : l'arc les reçoit, l'épée non
  const archer = reglesAvecDesBonus('famille', [don('moine-fidelite', 'degats_armes', 3, { arme_famille_id: 'arc' })]);
  const plus = (famille) => portee(archer, fiche('moine', 5, de(famille))).total - portee(sans, fiche('moine', 5, de(famille))).total;
  assert.deepEqual([plus('arc'), plus('epees')], [3, 0]);
});

test('R502 : pour un même don, les données l’emportent sur la lecture de son texte (dégâts des armes, armure d’un don de race)', () => {
  // un don de classe dont le texte donne déjà des dégâts à toutes les armes de mêlée ou à une famille
  const lu = sans.classes.flatMap((c) => c.dons.map((d) => ({ ...d, classe: c }))).find((d) => d.nature === 'classe' && d.degats?.valeur && !d.degats.raison && !d.degats.parCranPerdu && d.degats.portee.familles);
  const arme = sans.armes.find((a) => a.famille_id === lu.degats.portee.familles[0] && (!lu.degats.portee.mains || a.mains === lu.degats.portee.mains));
  const f = fiche(lu.classe.id.split('/')[1], 20, { armes: [{ rang: 1, arme_id: arme.id }] });
  const regles = reglesAvecDesBonus('priorite', [{ capacite_id: lu.id, cible: 'degats_armes', valeur: 40 }, deRace('races/marcass#don:terre-en-innee', 'armure_am', 30)]);
  assert.equal(M.degatsDArme(regles, f, 1).total, M.degatsDArme(sans, f, 1).total - lu.degats.valeur + 40);
  const marcass = fiche('guerrier', 1, { race_id: 'races/marcass', ethnie_id: sans.races.find((r) => r.id === 'races/marcass').dons.find((d) => d.id === 'races/marcass#don:terre-en-innee').ethnie_id });
  assert.ok(M.armureDesDonsDeRace(sans, marcass, 'am') > 0);
  assert.equal(ecart(marcass, 'am', regles), 30 - M.armureDesDonsDeRace(sans, marcass, 'am'));
});

test('R502 : la donnée d’un don de race remplace ce que l’ethnie porte déjà dans ses colonnes : rien ne compte deux fois', () => {
  const de = (ethnie) => fiche('guerrier', 1, { race_id: 'races/drassahthac', ethnie_id: `races/drassahthac#ethnie:drassahthac-${ethnie}` });
  const colonnes = (ethnie) => sans.ethnies.find((e) => e.id === de(ethnie).ethnie_id);
  // Ouest écrit « +2 santé » et « +3 AP », Sud « +1 vitesse » : dans le texte de leur don, et dans les colonnes de l'ethnie que la fiche compte
  assert.deepEqual([colonnes('ouest').sante, colonnes('ouest').ap, colonnes('sud').vitesse], [2, 3, 1]);
  const deLEthnie = (ethnie, cible, valeur) => deRace(`races/drassahthac#don:drassahthac-${ethnie}`, cible, valeur);
  const regles = reglesAvecDesBonus('ethnie', [deLEthnie('ouest', 'armure_ap', 4), deLEthnie('ouest', 'sante', 7), deLEthnie('sud', 'vitesse_sol', 3)]);
  assert.deepEqual([ecart(de('ouest'), 'ap', regles), ecart(de('ouest'), 'sante', regles)], [4 - 3, 7 - 2]);
  assert.deepEqual([ecart(de('sud'), 'vitesseSol', regles), ecart(de('sud'), 'vitesseNage', regles)], [3 - 1, 0], 'la nage garde le bonus de l’ethnie');
  const { sante } = M.attributsDe(regles, de('ouest')).detail;
  assert.deepEqual([sante.ethnie, sante.dons], [0, 7]);
  assert.equal(ecart(de('nord'), 'sante', regles), 0, 'une autre ethnie ne change pas');
});

test('R502 : chaque cible que le site de dev propose est comptée par la fiche', () => {
  const sort = { id: 'essai#sort', nom: 'Essai', magie_id: 'magies/magie-du-feu', niveau: 1, types: ['attaque'], attaque: true };
  const chiffres = (regles, f) => {
    const a = M.attributsDe(regles, f);
    const d = M.degatsDArme(regles, f, 1);
    const lance = M.sortDuMoment(regles, f, sort, { dsb: '3d6 dégâts', portee: '5', cout: '4', effets: '' });
    // l'armure ignorée : seuls les montants fixes des dons changent ce qui est reçu
    const recus = (coup) => M.degatsRecus(regles, f, { entrants: 100, ignoreArmure: true, ...coup }).recus;
    const physiques = recus({ type: 'taille' });
    return {
      degats_sorts: lance.dsb.detail.reduce((s, l) => s + l.valeur, 0), portee_sorts: Number(lance.portee.texte), degats_subis: physiques,
      // ce que « dégâts magiques reçus » ajoute à un coup qui a un élément, au-delà d'un coup physique
      degats_magiques_subis: recus({ type: 'magique', element: 'magies/magie-du-vide' }) - physiques,
      armure_ap: a.ap, armure_am: a.am, sante: a.sante, chakra: a.chakra, barriere: a.barriere, initiative: a.initiativeBonus, vitesse_sol: a.vitesseSol, vitesse_nage: a.vitesseNage,
      portee_armes: d.porteeEnPlus, degats_armes: d.total, symbiose_am: M.postureDuMoment(regles, f).symbiose.am,
    };
  };
  const f = fiche('moine', 5, { posture_id: sans.postures.find((p) => p.chiffres?.some((c) => c?.cible === 'symbiose_am')).id, armes: [{ rang: 1, arme_id: sans.armes.find((a) => a.famille_id === 'epees').id }] });
  const avant = chiffres(sans, f);
  assert.deepEqual(CIBLES_DES_BONUS.map((c) => c.valeur).sort(), Object.keys(avant).sort(), 'une cible nouvelle s’ajoute au moteur et à ce test');
  for (const { valeur: cible, multiplie } of CIBLES_DES_BONUS) {
    const apres = chiffres(reglesAvecDesBonus(`cible-${cible}`, [don('moine-fidelite', cible, 4)]), f);
    assert.equal(apres[cible], multiplie ? 4 * avant[cible] : avant[cible] + 4, cible);
    // le chakra emporte la moitié de son bonus à la barrière ; toute autre cible ne change qu'elle
    const changes = Object.keys(avant).filter((k) => apres[k] !== avant[k]);
    assert.deepEqual(changes, cible === 'chakra' ? ['chakra', 'barriere'] : [cible], cible);
  }
});

test('R502 : les règles de la fiche portent chaque bonus de la base du jour, sur son don', () => {
  const db = ouvrirBase();
  const enBase = db.prepare('SELECT capacite_id, entree_id, race_don_id, cible, valeur FROM don_bonus').all();
  const regles = chargerReglesDeFiche(db);
  const portes = [...regles.classes.flatMap((c) => [...c.dons, ...(c.entrees ?? [])]), ...regles.races.flatMap((r) => r.dons)].flatMap((d) => (d.bonus ?? []).map((b) => `${d.id} ${b.cible} ${b.valeur}`));
  assert.deepEqual(portes.sort(), enBase.map((b) => `${b.capacite_id ?? b.entree_id ?? b.race_don_id} ${b.cible} ${b.valeur}`).sort());
});

test('R506 à R510 : chaque bonus arrive à la fiche avec ses limites, et la magie de son type de dégâts', () => {
  const posture = sans.postures[0].id;
  const db = new DatabaseSync(cheminDImport(), { readOnly: true });
  const [elementaire, physique] = ['IS NOT NULL', 'IS NULL'].map((q) => ({ ...db.prepare(`SELECT id, magie_id FROM type_degats WHERE magie_id ${q} ORDER BY id`).get() }));
  db.close();
  const regles = reglesAvecDesBonus('limites', [
    don('moine-fidelite', 'degats_subis', -6, { type_degats_id: elementaire.id }),
    don('moine-fidelite', 'degats_subis', 2, { type_degats_id: physique.id }),
    don('moine-fidelite', 'degats_armes', 0, { pas: 2, niveaux: 10, mesure: 'sante_perdue', arme_genre: 'contact', posture_id: posture }),
    don('moine-fidelite', 'armure_ap', 2, { zone: 'jambes', condition: 'sans_armure' }),
  ]);
  const lus = regles.classes.flatMap((c) => c.dons).find((d) => d.id === 'capacites/moine-fidelite').bonus;
  const vide = { arme_famille_id: null, arme_genre: null, pas: null, niveaux: null, mesure: null, condition: null, posture_id: null, zone: null, type_degats_id: null, element: null };
  assert.deepEqual(lus, [
    { ...vide, cible: 'degats_subis', valeur: -6, type_degats_id: elementaire.id, element: elementaire.magie_id },
    { ...vide, cible: 'degats_subis', valeur: 2, type_degats_id: physique.id },
    { ...vide, cible: 'degats_armes', arme_genre: 'contact', valeur: 0, pas: 2, niveaux: 10, mesure: 'sante_perdue', posture_id: posture },
    { ...vide, cible: 'armure_ap', valeur: 2, condition: 'sans_armure', zone: 'jambes' },
  ]);
});

test('R507, R510 : le choix que la fiche porte pour un don se retrouve par le don ; rien tant qu’il n’est pas fait', () => {
  const choix = [{ source: 'capacites/a', arme_famille_id: 'epees' }, { source: 'races/b#don:c', zone: 'torse' }];
  assert.deepEqual(M.choixDuDon({ don_choix: choix }, 'races/b#don:c'), choix[1]);
  assert.deepEqual(M.choixDuDon({ don_choix: choix }, 'capacites/a'), choix[0]);
  assert.equal(M.choixDuDon({ don_choix: choix }, 'capacites/z'), null);
  assert.equal(M.choixDuDon(ficheVide('Essai'), 'capacites/a'), null, 'une fiche sans ce champ');
});
