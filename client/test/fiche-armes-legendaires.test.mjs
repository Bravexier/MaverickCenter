// Armes légendaires sur la fiche de personnage (décision R524) : la lecture des textes d'un bloc (lib/armes-legendaires.mjs) et ce que le moteur en fait
// (lib/fiche-moteur.mjs). Les objets et leurs textes sont posés par le test, sur les armes du catalogue de l'état d'import ; aucun texte ni valeur du site
// n'est épinglé. La lecture est aussi rejouée sur les blocs de la base courante : jamais d'erreur, chaque valeur du bon genre.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as L from '../src/lib/armes-legendaires.mjs';
import { RAISONS } from '../src/lib/degats-texte.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { baseDImport, reglesDImport } from './aide-base-d-import.mjs';

const socle = reglesDImport();
const premiere = (famille) => socle.armes.find((a) => a.famille_id === famille && a.bonus_degats);
const EPEE = premiere('epees');
const HACHE = premiere('hache');
const FER = socle.materiaux_armes.find((m) => m.id === socle.materiau_arme_defaut);
const ARGENT = socle.materiaux_armes.find((m) => m.id !== FER.id && m.bonus_degats);
const AMELIORATION = socle.ameliorations.find((a) => a.cible === 'arme' && a.bonus_cran);

const bloc = (champs = {}) => ({
  rang: 1, titre: null, mode_super: 0, type_objet: 'Essai', famille_id: 'epees', degats: '+5', solidite: null, competence: null, prise: null, element: null,
  magie_requise: null, alignement: null, texte: null, ...champs,
});
const arme = (nom, champs = {}, objet = {}, base = null) => L.armeLegendaireDuBloc({
  objet: { id: `lore/essai-${nom}`, nom, arme_origine: null, mode_super_effet: null, adresse: null, ...objet },
  bloc: bloc(champs), base, magies: socle.magies, materiaux: socle.materiaux_armes,
});
const ESSAIS = {
  fixe: arme('Fixe', { degats: '+18', solidite: '4' }, {}, EPEE),
  des: arme('Dés', { degats: '+2 dés et +40 fixes' }, {}, EPEE),
  seuil: arme('Seuil', { degats: '+20', texte: 'Monte la maîtrise des Épées à 2d si jamais le porteur n’en a pas.' }, {}, EPEE),
  prise: arme('Prise', { degats: '+10 à une main, +15 à deux mains' }, {}, EPEE),
  gemmes: arme('Gemmes', { degats: '+2 par gemme-étoile présente', texte: '- Rubis-étoile : a\n- Saphir-étoile : b' }),
  libre: arme('Libre', { degats: 'selon la lune' }),
  origine: arme('Origine', { degats: '+10', famille_id: null, solidite: null }, { arme_origine: `Choisir l’arme en ${ARGENT.nom} d’origine` }),
  libreOrigine: arme('Libre origine', { degats: '+7', famille_id: null, solidite: '4' }, { arme_origine: 'Choisir l’arme d’origine' }),
};
const regles = { ...socle, armes_legendaires: Object.values(ESSAIS) };

const choisir = (e, fiche = ficheVide('Essai'), rang = 1) => ({ ...fiche, armes: M.armesApresChoix(regles, fiche, rang, e.id ?? e) });
const regler = (fiche, champ, valeur, rang = 1) => ({ ...fiche, armes: M.armesApresReglage(regles, fiche, rang, champ, valeur) });
const degats = (f) => M.degatsDArme(regles, f, 1);
const solidite = (f) => M.durabiliteMaxDArme(regles, f.armes[0]);
const DE = socle.familles_armes.find((x) => x.id === 'epees').de;

test('lecture des dégâts écrits : fixe, dés et fixe, selon la prise, par unité ; toute autre écriture est rendue telle quelle', () => {
  assert.deepEqual(L.lireLesDegats('+15'), { fixe: 15 });
  assert.deepEqual(L.lireLesDegats('+4 physiques'), { fixe: 4 });
  assert.deepEqual(L.lireLesDegats('+2 dés et +40 fixes'), { des: 2, fixe: 40 });
  assert.deepEqual(L.lireLesDegats('+10 à une main, +15 à deux mains'), { selon_la_prise: [10, 15] });
  assert.deepEqual(L.lireLesDegats('+2 par gemme-étoile présente'), { par_unite: 2, unite: 'gemme-étoile présente' });
  for (const t of ['+15 contre les morts-vivants', '15', '+10 et +5 de feu', 'D10+15', '+10 à une main']) assert.deepEqual(L.lireLesDegats(t), { non_lu: t }, t);
  assert.equal(L.lireLesDegats(null), null);
});

test('lecture : solidité, prise, élément au choix ou toujours, dés garantis, matériau imposé', () => {
  assert.deepEqual([L.lireLaSolidite('4'), L.lireLaSolidite('4 crans')], [4, null]);
  assert.deepEqual([L.lireLaPrise('Deux mains'), L.lireLaPrise('2 mains uniquement'), L.lireLaPrise('Une main'), L.lireLaPrise('Une ou deux mains')], ['deux', 'deux', 'une', null]);
  const magies = [{ id: 'f', nom: 'Feu' }, { id: 'e', nom: 'Eau' }];
  assert.deepEqual(L.lireLElement('Eau et Feu en même temps', magies).au_choix, []);
  assert.deepEqual(L.lireLElement('Feu ou neutre', magies), { toujours: [], au_choix: ['f'] });
  assert.equal(L.lireLesDesAuMoins('Monte la maîtrise des Haches à 3 dés'), 3);
  assert.equal(L.materiauImpose('Choisir l’arme en argent d’origine', [{ id: 'ar', nom: 'Argent' }]), 'ar');
  assert.equal(L.materiauImpose('Choisir l’arme en argenterie', [{ id: 'ar', nom: 'Argent' }]), null);
});

test('lecture : sans famille ni dégâts, pas d’arme ; une arme de base d’une autre famille n’est pas lue ; les unités comptent les effets « -étoile »', () => {
  assert.equal(arme('Rien', { degats: null }), null);
  assert.equal(arme('Sans famille', { famille_id: null }), null);
  const autre = arme('Autre', {}, {}, HACHE);
  assert.deepEqual([autre.arme_id, autre.mains, autre.portee, autre.types_degats], [null, null, null, []]);
  assert.equal(ESSAIS.gemmes.degats.maximum, 2);
});

test('lecture de tous les blocs d’armes de la base courante : aucune erreur, chaque valeur du bon genre', () => {
  const lues = chargerReglesDeFiche(baseDImport()).armes_legendaires;
  for (const e of lues) {
    assert.equal(e.id, `${e.objet_id}#${e.rang}`);
    assert.ok(e.famille_id === null ? e.origine : typeof e.famille_id === 'string', e.id);
    assert.ok(e.solidite === null || Number.isInteger(e.solidite), e.id);
    assert.ok([null, 'une', 'deux', 'une_ou_deux'].includes(e.mains), e.id);
    for (const k of ['types_degats', 'competences', 'effets', 'mode_super_effet']) assert.ok(Array.isArray(e[k]), `${e.id} ${k}`);
    if (e.degats) assert.equal(typeof e.degats.texte, 'string', e.id);
  }
});

test('le choix pose les colonnes de la légendaire ; une arme ordinaire les vide et reprend le fer', () => {
  const f = choisir(ESSAIS.fixe);
  assert.deepEqual(f.armes[0], { rang: 1, arme_id: null, arme_elementaire_id: null, materiau_id: null, objet_legendaire_id: ESSAIS.fixe.objet_id, objet_legendaire_rang: 1, arme_origine_id: null, nombre: null });
  assert.equal(M.idDArmeDeLaLigne(f.armes[0]), ESSAIS.fixe.id);
  assert.equal(M.materiauDeLaLigne(regles, f.armes[0]), null);
  const g = choisir(EPEE, f);
  assert.deepEqual([g.armes[0].objet_legendaire_id, g.armes[0].objet_legendaire_rang, g.armes[0].arme_id, g.armes[0].materiau_id], [null, null, EPEE.id, FER.id]);
  // « autre arme » : la solidité du moment disparaît ; la même garde ses réglages
  const abimee = { ...f, armes: [{ ...f.armes[0], durabilite: 1 }] };
  assert.equal(choisir(ESSAIS.fixe, abimee).armes[0].durabilite, 1);
  assert.equal('durabilite' in choisir(ESSAIS.des, abimee).armes[0], false);
});

test('dégâts : bonus écrit, dés en plus après la maîtrise, dés garantis, prise et unités', () => {
  const de = DE;
  const d = degats(choisir(ESSAIS.fixe));
  assert.equal(d.texte, `1${de}+18`);
  assert.deepEqual(d.bonus, [{ nom: 'Fixe', valeur: 18 }]);
  const ex = degats(choisir(ESSAIS.des));
  assert.equal(ex.texte, `3${de}+40`);
  assert.deepEqual(ex.desDetail, [{ nom: 'Dés', valeur: 2 }]);
  const seuil = degats(choisir(ESSAIS.seuil));
  assert.equal(seuil.texte, `2${de}+20`);
  assert.equal(seuil.desDetail[0].valeur, 1);

  const prise = choisir(ESSAIS.prise);
  assert.equal(degats(prise).total, 0);
  assert.ok(M.choixEnAttente(regles, prise).some((c) => c.nature === 'arme_prise' && c.cle === M.cleDeChoix.armePrise(1)));
  assert.equal(degats(regler(prise, 'nombre', 1)).total, 10);
  assert.deepEqual(degats(regler(prise, 'nombre', '2')).bonus, [{ nom: 'Prise, à deux mains', valeur: 15 }]);
  assert.equal(degats(regler(prise, 'nombre', 3)).total, 0, 'hors bornes : pas compté');

  const gemmes = choisir(ESSAIS.gemmes);
  assert.deepEqual(degats(regler(gemmes, 'nombre', 2)).bonus, [{ nom: 'Gemmes : 2 × +2', valeur: 4 }]);
  assert.equal(degats(regler(gemmes, 'nombre', 3)).total, 0, 'au-delà du nombre d’effets « -étoile »');
  assert.ok(M.choixEnAttente(regles, regler(gemmes, 'nombre', 3)).some((c) => c.nature === 'arme_nombre'));
  assert.ok(!M.choixEnAttente(regles, regler(gemmes, 'nombre', 0)).some((c) => c.nature === 'arme_nombre'));
  assert.equal(regler(gemmes, 'nombre', -1).armes[0].nombre, null);

  const libre = degats(choisir(ESSAIS.libre));
  assert.deepEqual([libre.total, libre.nonComptes], [0, [{ nom: 'Libre', valeur: null, texte: 'selon la lune', raison: 'non_lu' }]]);
  assert.ok(RAISONS.non_lu);
});

test('5 dés de maîtrise : les dés de l’arme s’ajoutent après le plafond, les dés garantis n’ajoutent rien', () => {
  const xp = socle.niveaux.find((l) => l.niveau === 11).xp_min;
  const ligne = (classe, rang) => `classes/${classe}#maitrise-arme:${rang}`;
  const f = {
    ...ficheVide('Essai'), race_id: 'races/humain', magie_innee_id: 'magies/magie-du-feu', xp, mode_classe: 'mono',
    classes: [{ rang: 1, classe_id: 'classes/guerrier', specialite_id: 'classes/guerrier#specialite:epeiste' }, { rang: 2, classe_id: 'classes/mercenaire', specialite_id: null }],
    maitrise_choix: [{ source: ligne('mercenaire', 1), rang: 1, arme_famille_id: 'epees' }],
    accessoires: [{ emplacement: 'bague-1', accessoire_effet_id: socle.accessoires.find((a) => a.effets.some((e) => e.cible === 'maitrise_arme')).id, valeur: null, maudit: 0, arme_famille_id: 'epees' }],
  };
  const des = M.maitrisesParFamille(regles, f).find((m) => m.famille === 'epees').des;
  assert.equal(degats(choisir(ESSAIS.des, f)).nombre, des + 2);
  const seuil = degats(choisir(ESSAIS.seuil, f));
  assert.deepEqual([seuil.nombre, seuil.desDetail], [des, []]);
});

test('arme d’origine : choisie à part, sa famille et son bonus, le matériau imposé, la solidité de l’arme forgée', () => {
  let f = choisir(ESSAIS.origine);
  assert.equal(degats(f), null, 'pas de pastille sans arme d’origine');
  assert.equal(solidite(f), null);
  assert.ok(M.choixEnAttente(regles, f).some((c) => c.nature === 'arme_origine' && c.libelle === 'Origine : arme d’origine'));
  f = regler(f, 'arme_origine_id', EPEE.id);
  assert.equal(M.materiauDeLaLigne(regles, f.armes[0]).id, ARGENT.id);
  assert.equal(f.armes[0].materiau_id, null, 'le matériau imposé n’est pas enregistré');
  assert.equal(degats(f).total, EPEE.bonus_degats + ARGENT.bonus_degats + 10);
  assert.deepEqual(degats(f).bonus.slice(0, 2), [{ nom: EPEE.nom, valeur: EPEE.bonus_degats }, { nom: 'Origine', valeur: 10 }]);
  assert.equal(solidite(f), EPEE.solidite + (ARGENT.cran_solidite ?? 0));
  assert.equal(regler(f, 'materiau_id', FER.id).armes[0].materiau_id, null, 'matériau imposé : le réglage est ignoré');
  // l'arme du catalogue portée devient l'arme d'origine, avec son matériau ; sans matériau imposé, la solidité écrite l'emporte
  let g = choisir(HACHE);
  g = choisir(ESSAIS.libreOrigine, regler(g, 'materiau_id', ARGENT.id));
  assert.deepEqual([g.armes[0].arme_origine_id, g.armes[0].materiau_id], [HACHE.id, ARGENT.id]);
  assert.equal(solidite(g), 4, 'sans le matériau');
  assert.equal(solidite(regler(g, 'amelioration_id', AMELIORATION.id)), 4 + AMELIORATION.bonus_cran);
  const vide = regler(g, 'arme_origine_id', '');
  assert.deepEqual([vide.armes[0].arme_origine_id, vide.armes[0].materiau_id], [null, null]);
  assert.equal('durabilite' in regler({ ...g, armes: [{ ...g.armes[0], durabilite: 1 }] }, 'arme_origine_id', EPEE.id).armes[0], false);
  // sans arme d'origine dans l'entrée, le réglage n'a pas d'effet
  assert.equal(regler(choisir(ESSAIS.fixe), 'arme_origine_id', EPEE.id).armes[0].arme_origine_id, null);
});

test('sans solidité écrite ni arme d’origine : pas de curseur, l’amélioration n’en crée pas', () => {
  const f = regler(choisir(ESSAIS.seuil), 'amelioration_id', AMELIORATION.id);
  assert.equal(solidite(f), null);
  assert.equal(M.durabiliteDArme(regles, f, 1), null);
});

test('deux armes : une arme dont le texte parle d’ambidextrie est nommée ; effets de l’équipement, Mode Super à part', () => {
  const e = arme('Double', { texte: 'Réduit le malus d’ambidextrie de moitié.\nUn effet.' }, { mode_super_effet: 'Plus fort.' }, EPEE);
  const r = { ...regles, armes_legendaires: [...regles.armes_legendaires, e] };
  let f = { ...ficheVide('Essai') };
  f = { ...f, armes: M.armesApresChoix(r, f, 1, e.id) };
  f = { ...f, armes: M.armesApresChoix(r, f, 2, EPEE.id) };
  assert.ok(M.attaqueADeuxArmes(r, f).aPreciser.includes('Double'));
  const noms = M.passifsDeLaFiche(r, f).equipement.map((p) => p.nom);
  assert.ok(noms.includes('Double') && noms.includes('Double (Mode Super)'), noms.join(', '));
});
