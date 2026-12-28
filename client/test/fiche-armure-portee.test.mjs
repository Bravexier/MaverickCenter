// Ce que l'effet écrit de l'armure portée donne en initiative, en vitesse et en croix (décision R515 : « Vitesse, initiative, croix et compétences suivent
// dès que l'armure est portée » ; les compétences, en Acquis, depuis R104 : fiche-armure-cassee) ; d'une armure élémentaire, le chakra maximum, la nage, le
// maximum de sang ou d'âmes (décision R518). Cassée (R157, R158) ou incomplète (R413), elle ne donne plus rien. La croix de
// l'armure n'est jamais écrite dans les cases du joueur. Les valeurs attendues sont lues dans les règles de la page (base dans son état d'import) ; la
// lecture des textes se vérifie sur des textes fabriqués.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effetsPortesEcrits } from '../src/lib/armure-texte.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { CLES_DE_LA_NOTE, CLES_D_INFORMATION, cellulesDeLaFiche, lireLigneDeNote } from '../src/lib/fiche-tableur-export.mjs';
import { CASES_CARACTERISTIQUES, CASES_COMPETENCES, ORDINATEUR as O } from '../src/lib/fiche-tableur-cases.mjs';
import { modeleXlsx, partiesDuModele } from '../src/lib/fiche-modele.mjs';
import { ficheDuClasseur } from '../src/lib/fiche-tableur-import.mjs';
import { ecrireXlsx } from '../src/lib/tableur-ecriture.mjs';
import { lireClasseur } from '../src/lib/tableur-lecture.mjs';
import { reglesAvecArmesElementaires } from './aide-armes-elementaires.mjs';
import { reglesDImport } from './aide-base-d-import.mjs';

const regles = reglesDImport();
const ARMURE = (slug) => `ressources/armures#armure:${slug}`;
const armure = (slug) => regles.armures.find((a) => a.id === ARMURE(slug));
const montagne = armure('armure-montagne');
const nomade = armure('vetement-de-nomade');
const AGILITE = 'agilite';
const ELEMENTAIRE = (cle) => `ressources/pieces-elementaires#armure-elementaire:${cle}`;
const [SAIGNEUR, CHAKRATIQUE, AME, MERS] = ['vetement:sang', 'leger:arcane', 'lourd:necromancie', 'intermediaire:eau'].map(ELEMENTAIRE);
const [SANG, ARCANE, NECRO, EAU] = ['du-sang', 'de-larcane', 'de-la-necromancie', 'de-leau'].map((m) => `magies/magie-${m}`);
const fiche = (x = {}, croix = {}) => ({
  ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', classes: [],
  caracteristiques: ['force', 'volonte', 'intelligence', 'perception', 'social', AGILITE]
    .map((id) => ({ caracteristique_id: id, base: 3, croix: croix[id] ?? 0 })),
  ...x,
});
/** Ce que rend le lecteur quand rien n'est écrit : chaque essai n'en change que ce que le texte dit. */
const porteDe = (x) => ({ initiative: 0, vitesse: 0, nage: 0, chakra: 0, sang: 0, ame: 0, croix: [], ...x });
const cassee = { armure_parties: [{ emplacement_id: M.ARMURE_ENTIERE, solidite: 0 }] };
const croixDe = (f, id = AGILITE) => M.caracteristiquesDe(regles, f).find((c) => c.id === id);
/** Une compétence d'Agilité sans bonus d'acquis de l'Armure montagne : son score ne change que par la croix. */
const competenceDAgilite = regles.competences.find((k) => k.caracteristique_id === AGILITE && !montagne.acquis.some((b) => b.competence_id === k.id));
const score = (f) => M.competencesDe(regles, f).find((k) => k.id === competenceDAgilite.id).score;

test('effetsPortesEcrits : « ±N INI », « ±N Vitesse », « N Croix en XXX », segment entier ; tout autre segment est ignoré', () => {
  assert.deepEqual(effetsPortesEcrits('+1 Vitesse, +2 INI'), porteDe({ initiative: 2, vitesse: 1 }));
  assert.deepEqual(effetsPortesEcrits('-5 INI, 1 Croix en AGI, +25% Stabilité, 5 crans de solidité. 80 en athlétisme nécessaire (carac + nat uniquement)'),
    porteDe({ initiative: -5, croix: [{ lettre: 'AGI', croix: 1 }] }));
  assert.deepEqual(effetsPortesEcrits('−2 vitesse. +1 INI'), porteDe({ initiative: 1, vitesse: -2 }));
  for (const t of ['', null, 'Aucun', '+5% Magie ou Concentration', '+2 INI par tour', 'Gagne +1 Vitesse au contact', 'Double résistance taille']) {
    assert.equal(effetsPortesEcrits(t), null, String(t));
  }
});

test('effetsPortesEcrits (R518) : chakra maximum, nage, maximum de sang ou d’âmes, ligne entière ; rien d’un moment, d’une condition, d’un autre total ni de ce qui revient à chaque tour', () => {
  for (const [texte, lu] of [
    ['Donne +25 Chakra max au porteur.', { chakra: 25 }],
    ["Permet de respirer sous l'eau pendant 1h, +2 cases de déplacement dans l'eau", { nage: 2 }],
    ['Permet de respirer sous l’eau pendant 1h, +1 case de déplacement dans l’eau.', { nage: 1 }],
    ['Le maximum de sang augmente de 5.', { sang: 5 }],
    ["Augmente de 2 le maximum d'âmes", { ame: 2 }],
    ['Augmente de 2 le maximum d’âmes.\nDonne +25 Chakra max au porteur.', { ame: 2, chakra: 25 }],
    ['Le maximum de sang augmente de 5.\nLe maximum de sang augmente de 1.', { sang: 6 }],
  ]) assert.deepEqual(effetsPortesEcrits(texte), porteDe(lu), texte);
  for (const t of [
    "Permet de nager avec l'armure lourde, +4 dégâts physiques dans l'eau.", 'Récupère 3 âmes par tour au lieu de 1.', 'Régénère 2d6 santé tous les 2 tours.',
    'Donne 4 initiative au prochain tour si un sort de foudre a été lancé ou tenté', 'Donne +25 Chakra max au porteur quand il pleut', '+4 dégâts avec les sorts d’Arcane',
    'Le maximum de sang augmente de 5 pendant 2 tours', "+2 cases de déplacement dans l'eau par tour", 'Donne +25 Chakra', '+1 cran de résistance au Sang',
    'Augmente de 2 le maximum d’âmes pendant 2 tours', 'Une fois par combat augmente de 2 le maximum d’âmes', 'Une fois par combat donne +25 Chakra max au porteur',
    'Sous la moitié de la santé le maximum de sang augmente de 5', 'Sous la pluie +2 cases de déplacement dans l’eau',
    // la condition ou la durée à part, avant une virgule ou après un point
    'Pendant 3 tours, donne +25 Chakra max au porteur.', 'Donne +25 Chakra max au porteur. Dure 3 tours.', 'Quand il pleut, +2 cases de déplacement dans l’eau',
    'Si la santé descend en dessous de 25%, augmente de 2 le maximum d’âmes', 'Le maximum de sang augmente de 5, une fois par combat.',
  ]) assert.equal(effetsPortesEcrits(t), null, t);
});

test('les règles de la page : `porte` sur les armures qui l’écrivent, avec l’identifiant de la caractéristique ; absent sinon', () => {
  assert.deepEqual(montagne.porte, porteDe({ initiative: -5, croix: [{ caracteristique_id: AGILITE, croix: 1 }] }));
  assert.deepEqual(nomade.porte, porteDe({ initiative: 2, vitesse: 1 }));
  assert.deepEqual(armure('vetement-de-voyage').porte, porteDe({ initiative: 3 }));
  assert.ok(!('porte' in armure('robe-de-mage')));
});

test('R518 : le relevé des armures élémentaires qui portent un effet compté, sur toute la base : ces quatre-là, rien d’autre', () => {
  const lues = regles.armures_elementaires.filter((a) => 'porte' in a);
  assert.deepEqual(Object.fromEntries(lues.map((a) => [a.id, a.porte])), {
    [SAIGNEUR]: porteDe({ sang: 5 }), [CHAKRATIQUE]: porteDe({ chakra: 25 }), [AME]: porteDe({ ame: 2 }), [MERS]: porteDe({ nage: 2 }),
  });
});

test('R518 : chaque effet écrit d’une armure élémentaire est lu, pas seulement le dernier', () => {
  const { regles: r } = reglesAvecArmesElementaires('armure-portee', (copie) => copie
    .prepare('UPDATE armure_elementaire_effet SET texte = ? WHERE armure_elementaire_id = ? AND rang = 1').run('Donne +25 Chakra max au porteur.', SAIGNEUR));
  assert.deepEqual(r.armures_elementaires.find((a) => a.id === SAIGNEUR).porte, porteDe({ chakra: 25, sang: 5 }));
});

test('effetsDeLArmurePortee : le nom et les effets ; null sans armure, sans effet écrit ou cassée', () => {
  assert.deepEqual(M.effetsDeLArmurePortee(regles, fiche({ armure_id: nomade.id })), { nom: nomade.nom, ...porteDe({ initiative: 2, vitesse: 1 }) });
  for (const f of [fiche(), fiche({ armure_id: armure('robe-de-mage').id }), fiche({ armure_id: nomade.id, ...cassee })]) {
    assert.equal(M.effetsDeLArmurePortee(regles, f), null);
  }
});

test('attributsDe : initiative et vitesse au sol comptent l’armure portée, la nage non ; cassée, plus rien ; la vitesse ne passe pas sous 0', () => {
  const nu = M.attributsDe(regles, fiche());
  const porte = M.attributsDe(regles, fiche({ armure_id: nomade.id }));
  assert.equal(nu.initiativeArmure, 0);
  assert.equal(nu.vitesseArmure, 0);
  assert.deepEqual([porte.initiativeArmure, porte.vitesseArmure], [2, 1]);
  assert.equal(porte.initiativeBonus, nu.initiativeBonus + 2);
  assert.equal(porte.vitesseSol, nu.vitesseSol + 1);
  assert.equal(porte.vitesseNage, nu.vitesseNage);
  const rompu = M.attributsDe(regles, fiche({ armure_id: nomade.id, ...cassee }));
  assert.deepEqual([rompu.initiativeBonus, rompu.vitesseSol, rompu.initiativeArmure, rompu.vitesseArmure], [nu.initiativeBonus, nu.vitesseSol, 0, 0]);
  const lent = { ...regles, armures: regles.armures.map((a) => (a.id === nomade.id ? { ...a, porte: porteDe({ vitesse: -99 }) } : a)) };
  assert.equal(M.attributsDe(lent, fiche({ armure_id: nomade.id })).vitesseSol, 0);
});

/** Les attributs d'une fiche de la magie `magie`, sans armure puis avec l'armure élémentaire `armure`. */
const nuEtPorte = (magie, armureId) => [null, armureId].map((id) => M.attributsDe(regles, fiche({ magie_innee_id: magie, armure_elementaire_id: id })));

test('R518, attributsDe : +25 au chakra maximum, compté comme un accessoire (la barrière et la corruption maximum le suivent), nommé dans le détail ; +2 à la nage, pas au sol', () => {
  const [nu, porte] = nuEtPorte(ARCANE, CHAKRATIQUE);
  assert.equal(porte.chakra, nu.chakra + 25);
  assert.deepEqual([nu.detail.chakra.armure, porte.detail.chakra.armure], [0, 25]);
  const moitie = (chakra) => Math.floor(chakra / regles.constantes['barriere.diviseur_chakra']);
  assert.equal(porte.barriere, nu.barriere - moitie(nu.chakra) + moitie(porte.chakra));
  assert.equal(porte.corruptionMax, porte.chakra);
  assert.deepEqual([porte.sante, porte.initiativeBonus, porte.vitesseSol, porte.vitesseNage], [nu.sante, nu.initiativeBonus, nu.vitesseSol, nu.vitesseNage]);
  const jauge = M.valeursDuMoment(regles, fiche({ magie_innee_id: ARCANE, armure_elementaire_id: CHAKRATIQUE })).find((j) => j.champ === 'chakra_actuel');
  assert.equal(jauge.max, porte.chakra);
  const [aSec, nageur] = nuEtPorte(EAU, MERS);
  assert.deepEqual([aSec, nageur].map((a) => [a.vitesseNageArmure, a.armurePortee]), [[0, null], [2, regles.armures_elementaires.find((a) => a.id === MERS).nom]]);
  assert.deepEqual([nageur.vitesseNage, nageur.vitesseSol, nageur.chakra], [aSec.vitesseNage + 2, aSec.vitesseSol, aSec.chakra]);
});

test('R518, attributsDe : le maximum de sang ou d’âmes, sur la barre de cette ressource seulement', () => {
  const barre = (magie, armureId) => nuEtPorte(magie, armureId).map((a) => a.quatriemeBarre?.max ?? null);
  const max = (magie) => regles.magies.find((m) => m.id === magie).barre4.max;
  assert.deepEqual(barre(SANG, SAIGNEUR), [max(SANG), max(SANG) + 5]);
  assert.deepEqual(barre(NECRO, AME), [max(NECRO), max(NECRO) + 2]);
  assert.deepEqual(barre(SANG, AME), [max(SANG), max(SANG)], 'des âmes, pas du sang');
  assert.deepEqual(barre(NECRO, SAIGNEUR), [max(NECRO), max(NECRO)]);
  assert.deepEqual(barre(EAU, AME), [null, null], 'aucune barre n’apparaît');
  for (const [magie, armureId, part] of [[SANG, SAIGNEUR, 5], [NECRO, AME, 2]]) {
    const [nu, porte] = nuEtPorte(magie, armureId).map((a) => a.quatriemeBarre);
    assert.deepEqual([nu.armure, porte.armure], [undefined, part], 'la part de l’armure, pour l’infobulle');
  }
});

test('R413, R518 : une partie à 0 (armure élémentaire incomplète) et l’armure ne donne plus rien ; complète, tout', () => {
  for (const [magie, armureId] of [[SANG, SAIGNEUR], [ARCANE, CHAKRATIQUE], [NECRO, AME], [EAU, MERS]]) {
    const porte = fiche({ magie_innee_id: magie, armure_elementaire_id: armureId });
    const { nom, porte: ecrit } = regles.armures_elementaires.find((a) => a.id === armureId);
    assert.deepEqual(M.effetsDeLArmurePortee(regles, porte), { nom, ...ecrit });
    const [partie] = M.partiesDeLArmure(regles, porte).parties;
    const abimee = { ...porte, armure_parties: [{ emplacement_id: partie.emplacement_id, solidite: 1 }] };
    assert.deepEqual(M.effetsDeLArmurePortee(regles, abimee), { nom, ...ecrit }, 'abîmée, elle donne toujours');
    const incomplete = { ...porte, armure_parties: [{ emplacement_id: partie.emplacement_id, solidite: 0 }] };
    assert.equal(M.effetsDeLArmurePortee(regles, incomplete), null, nom);
    const valeurs = (f) => { const a = M.attributsDe(regles, f); return [a.chakra, a.barriere, a.vitesseNageArmure, a.quatriemeBarre?.max]; };
    assert.deepEqual(valeurs(incomplete), valeurs(fiche({ magie_innee_id: magie })), nom);
  }
});

test('caracteristiquesDe : `croix` reste celle du joueur, `croixArmure` et `croixComptees` à part, au plus 2 ; rien à l’enregistrement', () => {
  const porte = fiche({ armure_id: montagne.id });
  assert.deepEqual([croixDe(porte).croix, croixDe(porte).croixArmure, croixDe(porte).croixComptees], [0, 1, 1]);
  assert.deepEqual([croixDe(porte, 'force').croixArmure, croixDe(porte, 'force').croixComptees], [0, 0]);
  const deux = fiche({ armure_id: montagne.id }, { [AGILITE]: 2 });
  assert.deepEqual([croixDe(deux).croix, croixDe(deux).croixComptees], [2, 2]);
  const rompu = fiche({ armure_id: montagne.id, ...cassee });
  assert.deepEqual([croixDe(rompu).croixArmure, croixDe(rompu).croixComptees], [0, 0]);
  for (const croix of [{}, { [AGILITE]: 1 }]) {
    const f = fiche({ armure_id: montagne.id }, croix);
    for (const borner of [false, true]) {
      assert.deepEqual(M.caracteristiquesCompletes(regles, f, { borner }).map((c) => c.croix), f.caracteristiques.map((c) => c.croix));
    }
  }
});

test('compétences : la croix de l’armure retire comme une croix ; avec celle du joueur, inutilisable', () => {
  const nu = score(fiche());
  const malus = regles.constantes['competence.croix_1_malus'];
  assert.equal(score(fiche({ armure_id: montagne.id })), nu + malus);
  assert.equal(score(fiche({ armure_id: montagne.id }, { [AGILITE]: 1 })), null);
  assert.equal(score(fiche({ armure_id: montagne.id, ...cassee })), nu);
});

test('artisanat : la croix de l’armure compte comme celle du joueur', () => {
  const metier = regles.metiers.find((m) => m.artisanat?.caracteristiques.length === 2 && m.artisanat.caracteristiques.includes(AGILITE));
  assert.ok(metier, 'un métier dont l’artisanat lit l’Agilité');
  const artisanat = (x, croix) => M.artisanatDe(regles, fiche({ metier_id: metier.id, ...x }, croix));
  const malus = regles.constantes['competence.croix_1_malus'];
  assert.equal(artisanat({ armure_id: montagne.id }).score, artisanat({}).score + malus);
  assert.equal(artisanat({ armure_id: montagne.id }, { [AGILITE]: 1 }).inutilisable, true);
});

test('tableur : initiative et vitesse avec l’armure, scores avec sa croix, cases de croix du joueur ; la note le dit, l’import l’ignore', async () => {
  const f = fiche({ armure_id: montagne.id });
  const { cellules, remplis, alignements } = cellulesDeLaFiche(regles, f);
  const a = M.attributsDe(regles, f);
  assert.equal(cellules[O.initiative], `D20${a.initiativeBonus >= 0 ? '+' : '-'}${Math.abs(a.initiativeBonus)}`);
  assert.equal(cellules[O.vitesse], a.vitesseSol);
  const cases = CASES_CARACTERISTIQUES.find((k) => k.id === AGILITE);
  assert.ok(cases.croix.every((c) => !cellules[c]), 'aucune case cochée');
  const k = CASES_COMPETENCES.find((c) => c.id === competenceDAgilite.id);
  assert.equal(cellules[k.total], score(f));
  const lignes = cellules[O.note].split('\n').map(lireLigneDeNote).filter((l) => l?.nom === 'croixArmure');
  assert.equal(lignes.length, 1);
  assert.ok(lignes[0].information && CLES_D_INFORMATION.includes(CLES_DE_LA_NOTE.croixArmure));
  assert.ok(lignes[0].valeur.includes(montagne.nom));
  assert.ok(!cellulesDeLaFiche(regles, fiche({ armure_id: nomade.id })).cellules[O.note].includes(CLES_DE_LA_NOTE.croixArmure));
  const octets = await ecrireXlsx(await modeleXlsx(), { cellules, remplis, alignements, descriptionImage: 'logo', titre: f.nom });
  const classeur = await lireClasseur(octets, { nom: 'essai.xlsx' });
  const relue = ficheDuClasseur(regles, classeur.feuille('Personnage'), { nomFichier: 'essai.xlsx', logo: partiesDuModele().get('xl/media/image1.png'), empreintePortrait: null }).fiche;
  assert.equal(relue.armure_id, montagne.id);
  assert.ok(relue.caracteristiques.every((c) => c.croix === 0));
});
