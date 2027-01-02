// Armes légendaires sur la fiche de personnage (décisions R524 et R525) : la lecture des textes d'un bloc (lib/armes-legendaires.mjs) et ce que le moteur en fait
// (lib/fiche-moteur.mjs). Les objets et leurs textes sont posés par le test, sur les armes du catalogue de l'état d'import ; aucun texte ni valeur du site
// n'est épinglé. La lecture est aussi rejouée sur les blocs de la base courante : jamais d'erreur, chaque valeur du bon genre.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as L from '../src/lib/armes-legendaires.mjs';
import { RAISONS } from '../src/lib/degats-texte.mjs';
import { ficheVide, sansPartiesRetirees } from '../src/lib/fiche-format.mjs';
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
const arme = (nom, champs = {}, objet = {}) => L.armeLegendaireDuBloc({
  objet: { id: `lore/essai-${nom}`, nom, arme_origine: null, mode_super_effet: null, adresse: null, ...objet },
  bloc: bloc(champs), magies: socle.magies,
});
const ESSAIS = {
  fixe: arme('Fixe', { degats: '+18', solidite: '4' }),
  des: arme('Dés', { degats: '+2 dés et +40 fixes' }),
  seuil: arme('Seuil', { degats: '+20', texte: 'Monte la maîtrise des Épées à 2d si jamais le porteur n’en a pas.' }),
  prise: arme('Prise', { degats: '+10 à une main, +15 à deux mains' }),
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

test('lecture : solidité, prise, mains du type, élément au choix ou toujours, dés garantis', () => {
  assert.deepEqual([L.lireLaSolidite('4'), L.lireLaSolidite('4 crans')], [4, null]);
  assert.deepEqual([L.lireLaPrise('Deux mains'), L.lireLaPrise('2 mains uniquement'), L.lireLaPrise('Une main'), L.lireLaPrise('Une ou deux mains')], ['deux', 'deux', 'une', 'une_ou_deux']);
  assert.equal(L.lireLaPrise('Bâtarde'), 'une_ou_deux');
  assert.deepEqual(['Épée bâtarde', 'Épée bâtarde (une ou deux mains)', 'Épée à deux mains', 'Marteau à une main', 'Hache'].map(L.lireLesMainsDuType), ['une_ou_deux', 'une_ou_deux', 'deux', 'une', null]);
  const magies = [{ id: 'f', nom: 'Feu' }, { id: 'e', nom: 'Eau' }];
  assert.deepEqual(L.lireLElement('Eau et Feu en même temps', magies).au_choix, []);
  assert.deepEqual(L.lireLElement('Feu ou neutre', magies), { toujours: [], au_choix: ['f'] });
  assert.equal(L.lireLesDesAuMoins('Monte la maîtrise des Haches à 3 dés'), 3);
});

test('lecture : sans famille ni dégâts, pas d’arme ; les unités comptent les effets « -étoile » ; rien n’est pris à une arme ordinaire (R525)', () => {
  assert.equal(arme('Rien', { degats: null }), null);
  assert.equal(arme('Sans famille', { famille_id: null }), null);
  const nue = arme('Nue', { type_objet: 'Hache' });
  assert.deepEqual([nue.mains, nue.types_degats, nue.competences, nue.solidite], [null, [], [], null]);
  assert.equal(arme('Typée', { type_objet: 'Épée bâtarde' }).mains, 'une_ou_deux');
  assert.equal(arme('Prise écrite', { type_objet: 'Épée bâtarde', prise: 'Deux mains' }).mains, 'deux');
  const lue = M.armeDeLaLigne(regles, choisir(ESSAIS.fixe).armes[0]);
  assert.deepEqual([lue.portee, lue.type_id, lue.arme_id, lue.ignore_ap, lue.types_degats, lue.competences], [null, null, null, null, [], []]);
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
  assert.deepEqual(f.armes[0], { rang: 1, arme_id: null, arme_elementaire_id: null, materiau_id: null, objet_legendaire_id: ESSAIS.fixe.objet_id, objet_legendaire_rang: 1, arme_origine_id: null, nombre: null, amelioration_id: null });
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

test('arme d’origine (R525) : sa nature, jamais son bonus ni son matériau ; solidité écrite seule', () => {
  let f = choisir(ESSAIS.origine);
  assert.equal(degats(f), null, 'pas de pastille sans arme d’origine');
  assert.ok(M.choixEnAttente(regles, f).some((c) => c.nature === 'arme_origine' && c.libelle === 'Origine : arme d’origine'));
  f = regler(f, 'arme_origine_id', EPEE.id);
  const a = M.armeDeLaLigne(regles, f.armes[0]);
  assert.deepEqual([a.famille_id, a.type_id, a.de, a.portee, a.ignore_ap], [EPEE.famille_id, EPEE.type_id, EPEE.de, EPEE.portee, null]);
  assert.deepEqual(a.types_degats, EPEE.types_degats);
  assert.equal(M.materiauDeLaLigne(regles, f.armes[0]), null);
  assert.deepEqual(degats(f).bonus, [{ nom: 'Origine', valeur: 10 }]);
  assert.equal(solidite(f), null, 'sans solidité écrite, celle de l’arme d’origine n’est pas gardée');
  assert.equal(regler(f, 'materiau_id', FER.id).armes[0].materiau_id, null);
  const g = choisir(ESSAIS.libreOrigine, choisir(HACHE));
  assert.equal(g.armes[0].arme_origine_id, HACHE.id);
  assert.deepEqual(degats(g).bonus, [{ nom: 'Libre origine', valeur: 7 }]);
  assert.equal(solidite(g), 4);
  const vide = regler(g, 'arme_origine_id', '');
  assert.deepEqual([vide.armes[0].arme_origine_id, vide.armes[0].materiau_id], [null, null]);
  // sans arme d'origine dans l'entrée, le réglage n'a pas d'effet
  assert.equal(regler(choisir(ESSAIS.fixe), 'arme_origine_id', EPEE.id).armes[0].arme_origine_id, null);
});

test('R525 : une arme ordinaire avec matériau et amélioration, remplacée par une arme à arme d’origine, ne laisse que le bonus de la légendaire', () => {
  let f = regler(regler(choisir(EPEE), 'materiau_id', ARGENT.id), 'amelioration_id', AMELIORATION.id);
  for (const e of [ESSAIS.origine, ESSAIS.libreOrigine]) {
    f = choisir(e, f);
    assert.deepEqual([f.armes[0].arme_origine_id, f.armes[0].materiau_id, f.armes[0].amelioration_id], [EPEE.id, null, null]);
    assert.deepEqual(degats(f).bonus, [{ nom: e.nom, valeur: e.degats.fixe }]);
  }
  assert.equal(choisir(ESSAIS.fixe, choisir(HACHE, ficheVide('Essai'))).armes[0].amelioration_id, null);
});

test('R525 : l’effet et les AP ignorés de l’arme d’origine ne sont pas gardés, la liste des effets de l’équipement comprise', () => {
  const EFFET = 'Effet d’essai de l’épée.';
  const r = { ...regles, armes: regles.armes.map((a) => (a.id === EPEE.id ? { ...a, effet: EFFET, ignore_ap: 5 } : a)) };
  const textes = (armes) => M.passifsDeLaFiche(r, { ...ficheVide('Essai'), armes }).equipement.map((p) => p.texte);
  const ordinaire = M.armesApresChoix(r, ficheVide('Essai'), 1, EPEE.id);
  assert.ok(textes(ordinaire).includes(EFFET), 'portée seule, l’arme ordinaire montre son effet');
  const legendaire = M.armesApresChoix(r, { ...ficheVide('Essai'), armes: ordinaire }, 1, ESSAIS.origine.id);
  assert.equal(legendaire[0].arme_origine_id, EPEE.id);
  assert.equal(M.armeDeLaLigne(r, legendaire[0]).ignore_ap, null);
  assert.ok(!textes(legendaire).includes(EFFET), 'sous l’arme légendaire, il n’est plus là');
});

test('R527 : pas d’amélioration sur une arme légendaire, ni au choix ni au réglage', () => {
  for (const e of [ESSAIS.fixe, ESSAIS.seuil, ESSAIS.origine]) {
    assert.equal(regler(choisir(e), 'amelioration_id', AMELIORATION.id).armes[0].amelioration_id, null);
  }
  // choisir une légendaire vide l'amélioration, quelle que soit l'arme d'avant, légendaire comprise, la même comprise
  const avec = (f) => ({ ...f, armes: [{ ...f.armes[0], amelioration_id: AMELIORATION.id }] });
  for (const [avant, e] of [[choisir(EPEE), ESSAIS.fixe], [choisir(ESSAIS.des), ESSAIS.fixe], [choisir(ESSAIS.fixe), ESSAIS.fixe]]) {
    assert.equal(choisir(e, avec(avant)).armes[0].amelioration_id, null);
  }
});

test('R527 : une amélioration déjà enregistrée sur une arme légendaire ne compte plus et ne revient pas', () => {
  const nue = choisir(ESSAIS.libreOrigine, choisir(HACHE));
  const enregistree = { ...nue, armes: [{ ...nue.armes[0], amelioration_id: AMELIORATION.id }] };
  assert.deepEqual(degats(enregistree), degats(nue));
  assert.equal(solidite(enregistree), solidite(nue));
  assert.deepEqual(M.durabiliteDArme(regles, enregistree, 1), M.durabiliteDArme(regles, nue, 1));
  assert.deepEqual(M.passifsDeLaFiche(regles, enregistree), M.passifsDeLaFiche(regles, nue));
  // convertie à sa lecture (page et service) : la ligne ne la garde pas
  const convertie = sansPartiesRetirees(enregistree);
  assert.equal(convertie.armes[0].amelioration_id, null);
  assert.equal(sansPartiesRetirees(convertie), convertie);
  // remplacée par une arme ordinaire : le champ revient vide
  for (const f of [enregistree, convertie]) {
    assert.equal(choisir(EPEE, f).armes[0].amelioration_id, null);
    assert.equal(choisir(HACHE, f).armes[0].amelioration_id, null);
  }
  // une arme ordinaire garde la sienne
  const ordinaire = regler(choisir(EPEE), 'amelioration_id', AMELIORATION.id);
  assert.equal(sansPartiesRetirees(ordinaire), ordinaire);
  assert.equal(choisir(HACHE, ordinaire).armes[0].amelioration_id, AMELIORATION.id);
});

test('deux armes : une arme dont le texte parle d’ambidextrie est nommée ; effets de l’équipement, Mode Super à part', () => {
  const e = arme('Double', { texte: 'Réduit le malus d’ambidextrie de moitié.\nUn effet.' }, { mode_super_effet: 'Plus fort.' });
  const r = { ...regles, armes_legendaires: [...regles.armes_legendaires, e] };
  let f = { ...ficheVide('Essai') };
  f = { ...f, armes: M.armesApresChoix(r, f, 1, e.id) };
  f = { ...f, armes: M.armesApresChoix(r, f, 2, EPEE.id) };
  assert.ok(M.attaqueADeuxArmes(r, f).aPreciser.includes('Double'));
  const noms = M.passifsDeLaFiche(r, f).equipement.map((p) => p.nom);
  assert.ok(noms.includes('Double') && noms.includes('Double (Mode Super)'), noms.join(', '));
});

test('cas de la conception §6 : Champicer D10+10, Foudre sur une hache en fer D10+15, Astérial avec 4 gemmes-étoiles D10+8', () => {
  const champicer = arme('Champicer', { degats: '+10', famille_id: null }, { arme_origine: 'Choisir l’arme d’origine' });
  const foudre = arme('Foudre', { degats: '+15', famille_id: null, solidite: '4' }, { arme_origine: 'Choisir l’arme d’origine' });
  const asterial = arme('Astérial', { degats: '+2 par gemme-étoile présente', texte: '- A-étoile : a\n- B-étoile : b\n- C-étoile : c\n- D-étoile : d' });
  const r = { ...regles, armes_legendaires: [champicer, foudre, asterial] };
  const texte = (e, champ, valeur) => {
    const f = { ...ficheVide('Essai') };
    const avecArme = { ...f, armes: M.armesApresChoix(r, f, 1, e.id) };
    return M.degatsDArme(r, { ...avecArme, armes: M.armesApresReglage(r, avecArme, 1, champ, valeur) }, 1).texte;
  };
  assert.equal(texte(champicer, 'arme_origine_id', EPEE.id), `1${EPEE.de ?? DE}+10`);
  assert.equal(texte(foudre, 'arme_origine_id', HACHE.id), `1${HACHE.de ?? socle.familles_armes.find((x) => x.id === 'hache').de}+15`);
  assert.equal(texte(asterial, 'nombre', 4), `1${DE}+8`);
});
