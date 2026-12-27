// Ce que l'effet écrit de l'armure portée donne en initiative, en vitesse et en croix (décision R515 : « Vitesse, initiative, croix et compétences suivent
// dès que l'armure est portée » ; les compétences, en Acquis, depuis R104 : fiche-armure-cassee). Cassée, elle ne donne plus rien (R157, R158). La croix de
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
import { reglesDImport } from './aide-base-d-import.mjs';

const regles = reglesDImport();
const ARMURE = (slug) => `ressources/armures#armure:${slug}`;
const armure = (slug) => regles.armures.find((a) => a.id === ARMURE(slug));
const montagne = armure('armure-montagne');
const nomade = armure('vetement-de-nomade');
const AGILITE = 'agilite';
const fiche = (x = {}, croix = {}) => ({
  ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', classes: [],
  caracteristiques: ['force', 'volonte', 'intelligence', 'perception', 'social', AGILITE]
    .map((id) => ({ caracteristique_id: id, base: 3, croix: croix[id] ?? 0 })),
  ...x,
});
const cassee = { armure_parties: [{ emplacement_id: M.ARMURE_ENTIERE, solidite: 0 }] };
const croixDe = (f, id = AGILITE) => M.caracteristiquesDe(regles, f).find((c) => c.id === id);
/** Une compétence d'Agilité sans bonus d'acquis de l'Armure montagne : son score ne change que par la croix. */
const competenceDAgilite = regles.competences.find((k) => k.caracteristique_id === AGILITE && !montagne.acquis.some((b) => b.competence_id === k.id));
const score = (f) => M.competencesDe(regles, f).find((k) => k.id === competenceDAgilite.id).score;

test('effetsPortesEcrits : « ±N INI », « ±N Vitesse », « N Croix en XXX », segment entier ; tout autre segment est ignoré', () => {
  assert.deepEqual(effetsPortesEcrits('+1 Vitesse, +2 INI'), { initiative: 2, vitesse: 1, croix: [] });
  assert.deepEqual(effetsPortesEcrits('-5 INI, 1 Croix en AGI, +25% Stabilité, 5 crans de solidité. 80 en athlétisme nécessaire (carac + nat uniquement)'),
    { initiative: -5, vitesse: 0, croix: [{ lettre: 'AGI', croix: 1 }] });
  assert.deepEqual(effetsPortesEcrits('−2 vitesse. +1 INI'), { initiative: 1, vitesse: -2, croix: [] });
  for (const t of ['', null, 'Aucun', '+5% Magie ou Concentration', '+2 INI par tour', 'Gagne +1 Vitesse au contact', 'Double résistance taille']) {
    assert.equal(effetsPortesEcrits(t), null, String(t));
  }
});

test('les règles de la page : `porte` sur les armures qui l’écrivent, avec l’identifiant de la caractéristique ; absent sinon', () => {
  assert.deepEqual(montagne.porte, { initiative: -5, vitesse: 0, croix: [{ caracteristique_id: AGILITE, croix: 1 }] });
  assert.deepEqual(nomade.porte, { initiative: 2, vitesse: 1, croix: [] });
  assert.deepEqual(armure('vetement-de-voyage').porte, { initiative: 3, vitesse: 0, croix: [] });
  assert.ok(!('porte' in armure('robe-de-mage')));
});

test('effetsDeLArmurePortee : le nom et les effets ; null sans armure, sans effet écrit ou cassée', () => {
  assert.deepEqual(M.effetsDeLArmurePortee(regles, fiche({ armure_id: nomade.id })), { nom: nomade.nom, initiative: 2, vitesse: 1, croix: [] });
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
  const lent = { ...regles, armures: regles.armures.map((a) => (a.id === nomade.id ? { ...a, porte: { initiative: 0, vitesse: -99, croix: [] } } : a)) };
  assert.equal(M.attributsDe(lent, fiche({ armure_id: nomade.id })).vitesseSol, 0);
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
