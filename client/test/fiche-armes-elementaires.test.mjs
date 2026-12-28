// Armes élémentaires sur la fiche de personnage (décision R401, qui remplace R167 côté armes ; migration 0165) : 42 armes, 3 par magie, chacune issue d'UNE
// arme de base ; la liste des armes propose les armes élémentaires des magies du personnage (innée et acquise, jamais le Potentiel Illimité), sur le fond de
// leur magie ; une ligne d'arme porte soit une arme du catalogue, soit une arme élémentaire, et un seul niveau d'amélioration ; dégâts = dé de l'arme de base
// + le bonus du tableau + l'effet de la ligne ; portée = celle du tableau si elle y est écrite, sinon celle de l'arme de base ; solidité = 4 + les crans de la
// ligne ; types de dégâts = ceux du tableau puis celui de la magie (plus de choix) ; la maîtrise et les bonus de la famille de l'arme de base ; en Symbiose,
// l'arme élémentaire de la magie de la Symbiose reste utilisable ; les sorts « Fer » d'un autre élément sont signalés ; la règle arme_elementaire_hors_magie de
// v_personnage_controle (par le service) et le contrôle de la fiche « arme de base non possédée » (fiche-controles.mjs) ; les fiches d'avant sont converties par
// la page (ses noms, src/scripts/fiche.mjs#nomsDesRetraits, lus comme un texte et évalués). Les 42 armes ne sont pas dans l'état d'import (un lot du site de dev
// les dépose) : le test pose les siennes (test/aide-armes-elementaires.mjs). Solidité comparée à lib/arme-forge.mjs : test/fiche-durabilite.test.mjs ;
// tableur : test/fiche-tableur-aller-retour.test.mjs et test/fiche-tableur-import.test.mjs.
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { enregistrerFiche } from '../serveur/fiches.mjs';
import { controlesDArmeDeBase, graviteDuControle, libelleDuControle, LIBELLES_DES_CONTROLES } from '../src/lib/fiche-controles.mjs';
import { ficheVide, ligneDeRetrait, sansPartiesRetirees } from '../src/lib/fiche-format.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { partiesDeLArme } from '../src/lib/fiche-tableur-export.mjs';
import { texteSansBalises } from '../src/lib/mots-cles-balises.mjs';
import { poserUneArmeElementaire } from './aide-armes-elementaires.mjs';
import { dossierTemporaire, fichierTemporaire } from './aide-dossier-temporaire.mjs';
import { baseDImport, cheminDImport, reglesDImport } from './aide-base-d-import.mjs';

const db = baseDImport();
const script = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/fiche/fiche.css', import.meta.url), 'utf8');

const SANG = 'magies/magie-du-sang';
const FEU = 'magies/magie-du-feu';
const CORRUPTION = 'magies/magie-de-la-corruption';
const ARCANE = 'magies/magie-de-larcane';
const NECRO = 'magies/magie-de-la-necromancie';
const OMBRE = 'magies/magie-de-lombre';
const ESPACE = 'magies/magie-de-lespace-temps';
const PI = 'magies/potentiel-illimite';
const SYMBIOSE = 'guide/postures#posture:symbiose';

// les règles de l'import et une copie qui porte les armes élémentaires d'essai (une arme de base par famille, par id de famille figé)
const reglesDImportSeules = reglesDImport();
const premiere = (famille) => reglesDImportSeules.armes.find((a) => a.famille_id === famille);
const BASES = { arc: premiere('arc'), epee: premiere('epees'), dague: premiere('dagues'), pugilat: premiere('pugilat'), arbalete: premiere('arbalete'), bombe: premiere('bombes') };
const copieDesRegles = fichierTemporaire('regles-armes-elementaires.db', 'fiche-armes-elementaires');
copyFileSync(cheminDImport(), copieDesRegles);
const ecriture = new DatabaseSync(copieDesRegles);
ecriture.exec('PRAGMA foreign_keys = ON');
const FIXTURES = {};
const poser = (cle, arme, magie, options = {}) => { FIXTURES[cle] = poserUneArmeElementaire(ecriture, { arme_id: BASES[arme].id, magie_id: magie, ...options }); };
poser('arcSang', 'arc', SANG, { bonus_degats: 8, portee: [2, 9], types: ['estoc'], nom: 'Arc d’essai de Sang' });
poser('arcFeu', 'arc', FEU, { types: ['estoc'] });
poser('pugilatSang', 'pugilat', SANG, { bonus_degats: 13 });
poser('dagueSang', 'dague', SANG, { bonus_degats: 10, types: ['estoc', 'taille'] });
poser('arbaleteSang', 'arbalete', SANG, { deux_mains: 1 });
// (R518) une arbalète à une main et une à deux mains, sans mention du tableau ; un arc et une dague, qui s'adaptent au porteur, sont plus haut
const arbaleteA = (mains) => reglesDImportSeules.armes.find((a) => a.famille_id === 'arbalete' && a.mains === mains);
for (const mains of ['une', 'deux']) FIXTURES[`arbalete-${mains}`] = poserUneArmeElementaire(ecriture, { arme_id: arbaleteA(mains).id, magie_id: FEU, types: ['estoc'] });
poser('bombeFeu', 'bombe', FEU, { bonus_degats: 6, types: ['taille'], capacite: null });
for (const magie of [SANG, FEU, CORRUPTION, ARCANE, NECRO, OMBRE, ESPACE]) poser(`epee_${magie}`, 'epee', magie, { types: ['taille'] });
ecriture.close();
const lecture = new DatabaseSync(copieDesRegles, { readOnly: true });
const regles = JSON.parse(JSON.stringify(chargerReglesDeFiche(lecture)));
lecture.close();

const elementaire = (cle) => {
  const a = regles.armes_elementaires.find((x) => x.id === FIXTURES[cle].id);
  assert.ok(a, cle);
  return a;
};
const epeeDe = (magie) => elementaire(`epee_${magie}`);
const niveau = (n) => regles.ameliorations.find((a) => a.cible === 'arme' && a.niveau === n);
const fiche = (x = {}) => ({ ...ficheVide('Essai'), race_id: 'races/humain', magie_innee_id: SANG, ...x });
const arme = (rang, id, x = {}) => ({ rang, arme_elementaire_id: id, ...x });
const ARC_DE_SANG = elementaire('arcSang');

test('R401 : la liste propose les armes élémentaires de la magie innée puis de l’acquise, chacune avec la classe de sa magie ; aucune pour le Potentiel Illimité seul', () => {
  const duSang = regles.armes_elementaires.filter((a) => a.magie_id === SANG).map((a) => a.id);
  const duFeu = regles.armes_elementaires.filter((a) => a.magie_id === FEU).map((a) => a.id);
  assert.ok(duSang.length > 0 && duFeu.length > 0);
  assert.deepEqual(M.armesElementairesProposees(regles, fiche()).map((a) => a.id), duSang);
  assert.deepEqual(M.armesElementairesProposees(regles, fiche({ magie_acquise_id: FEU })).map((a) => a.id), [...duSang, ...duFeu], 'l’innée, puis l’acquise');
  assert.deepEqual(M.armesElementairesProposees(regles, fiche({ magie_innee_id: PI })), [], 'Potentiel Illimité seul : aucune');
  assert.deepEqual(M.armesElementairesProposees(regles, fiche({ magie_innee_id: PI, magie_acquise_id: FEU })).map((a) => a.id), duFeu, 'jamais le Potentiel Illimité');
  assert.deepEqual(M.armesElementairesProposees(regles, fiche({ magie_innee_id: null })), []);
  // le fond de la magie : la classe de la palette de sa magie (regles.magies[].classe), jamais une couleur
  for (const a of regles.armes_elementaires) assert.equal(a.classe, regles.magies.find((m) => m.id === a.magie_id).classe, a.id);
  // la page : la liste de chaque arme, refaite quand les magies changent ; chaque arme élémentaire dans le groupe de la famille de son arme de base, sur le
  // fond de sa magie (teinteDe, comme un sort) ; la liste choisie aussi (data-couleur) ; plus de champ « Élément » ni « Amélioration de l'élément »
  const bloc = script.slice(script.indexOf('function construireEquipement()'), script.indexOf("// l'armure portée (décision R95"));
  assert.match(bloc, /const armesProposees = armesElementairesProposees\(regles, fiche\);/);
  assert.match(bloc, /el\('option', \{ value: a\.id, class: teinteDe\(a\)\.join\(' '\) \|\| null/);
  assert.match(bloc, /trouver\(regles\.armes, a\.arme_id\)\?\.famille_id/, 'la famille de l’arme de base');
  assert.match(bloc, /composition\.disabled = !x \|\| Boolean\(element\);/);
  assert.doesNotMatch(bloc, /champ\('Élément'|Amélioration de l’élément'/);
  assert.match(bloc, /listeDeChoix\(choixDArme, \{ cle: `arme-\$\{rang\}` \}\)/);
  assert.match(css, /\.fiche \.liste-choix__bouton\[data-couleur\] \{ background-color: var\(--c\); color: var\(--texte-sur-c\);/);
});

test('R401 : choisir une arme élémentaire vide le matériau sans remettre l’amélioration à zéro ; revenir au catalogue reprend le fer (R49)', () => {
  const avant = fiche({ armes: [{ rang: 1, arme_id: premiere('arc').id, materiau_id: regles.materiau_arme_defaut, amelioration_id: niveau(3).id, durabilite: 1, effet_en_plus: 'Gravé' }] });
  const [l] = M.armesApresChoix(regles, avant, 1, ARC_DE_SANG.id);
  assert.deepEqual(l, { rang: 1, arme_id: null, arme_elementaire_id: ARC_DE_SANG.id, materiau_id: null, amelioration_id: niveau(3).id, effet_en_plus: 'Gravé' }, 'une autre arme est neuve (R74)');
  // le matériau ne se pose pas sur une arme élémentaire
  assert.deepEqual(M.armesApresReglage(regles, { armes: [l] }, 1, 'materiau_id', regles.materiau_arme_defaut), [l]);
  const [retour] = M.armesApresChoix(regles, { armes: [l] }, 1, regles.armes[0].id);
  assert.deepEqual([retour.arme_id, retour.arme_elementaire_id, retour.materiau_id, retour.amelioration_id], [regles.armes[0].id, null, regles.materiau_arme_defaut, niveau(3).id]);
  // plus de type de dégâts à choisir (R401) : un choix posé par une fiche d'avant part
  const ancien = M.armesApresChoix(regles, { armes: [{ ...l, type_degats_choisi: 'estoc' }] }, 1, ARC_DE_SANG.id)[0];
  assert.equal(ancien.type_degats_choisi ?? null, null);
});

test('R518 : une arbalète élémentaire a les mains de son arme de base, jamais « Bâtarde » : « Attaquons ... » compte sur celle à une main ; les autres armes s’adaptent au porteur', () => {
  const mains = (cle) => M.armeDeLaLigne(regles, arme(1, elementaire(cle).id)).mains;
  assert.deepEqual(['une', 'deux'].map((m) => mains(`arbalete-${m}`)), ['une', 'deux']);
  assert.equal(mains('arbaleteSang'), 'deux', 'la mention du tableau');
  assert.deepEqual(['arcSang', 'dagueSang'].map(mains), ['une_ou_deux', 'une_ou_deux'], 'R167');
  // le seul don qui dépend des mains d'une arme : « Les arbalètes à une main font +7 dégâts. »
  const classe = regles.classes.find((c) => c.id === 'classes/arbaletrier');
  const don = classe.dons.find((d) => d.degats?.portee?.mains === 'une');
  const xp = regles.niveaux.find((n) => n.niveau === don.niveau).xp_min;
  const bonus = (ligne) => {
    const f = fiche({ magie_innee_id: FEU, xp, classes: [{ rang: 1, classe_id: classe.id, specialite_id: classe.specialites[0].id }], capacites: [{ capacite_id: don.id }], armes: [ligne] });
    return M.degatsDArme(regles, f, 1).bonus.filter((b) => b.nom.startsWith(don.nom)).map((b) => b.valeur);
  };
  for (const m of ['une', 'deux']) {
    const attendu = m === 'une' ? [don.degats.valeur] : [];
    assert.deepEqual(bonus(arme(1, elementaire(`arbalete-${m}`).id)), attendu, `élémentaire, ${m}`);
    assert.deepEqual(bonus({ rang: 1, arme_id: arbaleteA(m).id }), attendu, `son arme de base, ${m}`);
  }
});

test('R401 : une arme élémentaire a le dé et la famille de son arme de base, le bonus du tableau, la portée du tableau ou celle de l’arme de base, 4 crans (+ ceux de la ligne), une ou deux mains', () => {
  const a = M.armeDeLaLigne(regles, arme(1, ARC_DE_SANG.id));
  const base = regles.armes.find((x) => x.id === ARC_DE_SANG.arme_id);
  assert.deepEqual([a.nom, a.famille_id, a.type_id, a.de, a.bonus_degats, a.solidite, a.mains, a.arme_id],
    ['Arc d’essai de Sang', base.famille_id, base.type_id, base.de, 8, 4, 'une_ou_deux', base.id]);
  assert.equal(a.portee, '2 - 9', 'la portée écrite par le tableau');
  assert.deepEqual(a.competences, ARC_DE_SANG.competences);
  // sans portée écrite : celle de l'arme de base
  const sansPortee = M.armeDeLaLigne(regles, arme(1, elementaire('arcFeu').id));
  assert.equal(sansPortee.portee, regles.armes.find((x) => x.id === elementaire('arcFeu').arme_id).portee);
  assert.equal(sansPortee.ignore_ap, null, 'rien n’est déduit de « Ignore N AP » : il reste dans l’effet écrit');
  const degats = (n) => M.degatsDArme(regles, fiche({ armes: [arme(1, ARC_DE_SANG.id, { amelioration_id: n ? niveau(n).id : null })] }), 1);
  assert.deepEqual([degats(0).de, degats(0).total], [base.de, 8]);
  assert.deepEqual([degats(5).de, degats(5).total], [base.de, 8 + niveau(5).bonus_degats]);
  assert.deepEqual(degats(5).bonus, [{ nom: 'Arc d’essai de Sang', valeur: 8 }, { nom: 'Amélioration niveau 5', valeur: niveau(5).bonus_degats }]);
  const solidite = (n) => M.durabiliteDArme(regles, { armes: [arme(1, ARC_DE_SANG.id, { amelioration_id: n ? niveau(n).id : null })] }, 1).max;
  assert.deepEqual([solidite(0), solidite(5), solidite(10)], [0, 5, 10].map((n) => 4 + (n ? niveau(n).bonus_cran ?? 0 : 0)));
  // sa capacité « Nom (mode) : texte » puis l'effet du tableau tel qu'écrit, dans l'effet de l'arme (la page et la case de l'effet du tableur)
  assert.equal(a.effet, [`${ARC_DE_SANG.capacite_nom} (${ARC_DE_SANG.capacite_mode}) : ${ARC_DE_SANG.capacite_texte}`, ARC_DE_SANG.effet].join('\n'));
  assert.deepEqual(partiesDeLArme(regles, fiche({ armes: [arme(1, ARC_DE_SANG.id)] }), 1).affichees, [a.effet]);
  // une arme sans capacité : l'effet seul
  assert.equal(M.armeDeLaLigne(regles, arme(1, elementaire('bombeFeu').id)).effet, elementaire('bombeFeu').effet);
  // le pugilat élémentaire : le dé de la Force, comme son arme de base
  const gants = elementaire('pugilatSang');
  const f = (l) => fiche({ caracteristiques: [{ caracteristique_id: 'force', base: 4, croix: 0 }], armes: [l] });
  assert.equal(M.degatsDArme(regles, f(arme(1, gants.id)), 1).de, M.degatsDArme(regles, f({ rang: 1, arme_id: BASES.pugilat.id }), 1).de);
  assert.equal(M.armeDeLaLigne(regles, arme(1, gants.id)).de, BASES.pugilat.de ?? null);
});

test('R401 : types de dégâts — ceux du tableau puis celui de sa magie ; sans type écrit, celui de la magie seul ; plus de choix (« Estoc, Frappe ou Taille ») pour la bombe', () => {
  const magiques = new Map(M.typesDeDegats(regles).filter((t) => !t.physique).map((t) => [t.id, t.nom]));
  for (const a of regles.armes_elementaires) {
    assert.deepEqual(M.armeDeLaLigne(regles, arme(1, a.id)).types_degats, [...a.types_degats, a.magie_id], a.id);
    assert.ok(magiques.has(a.magie_id), `${a.id} : un type de dégâts de magie de la fiche`);
  }
  assert.deepEqual(M.armeDeLaLigne(regles, arme(1, elementaire('dagueSang').id)).types_degats, ['estoc', 'taille', SANG], 'Dague : Estoc + Taille + Sang');
  assert.deepEqual(M.armeDeLaLigne(regles, arme(1, elementaire('arcFeu').id)).types_degats, ['estoc', FEU], 'Arc de Feu : Estoc + Feu');
  assert.deepEqual(M.armeDeLaLigne(regles, arme(1, elementaire('pugilatSang').id)).types_degats, [SANG], 'aucun type écrit : celui de la magie seul, rien de deviné');
  // la bombe : plus de choix, même avec une valeur posée par une fiche d'avant
  const bombe = M.armeDeLaLigne(regles, arme(1, elementaire('bombeFeu').id, { type_degats_choisi: 'frappe' }));
  assert.deepEqual(bombe.types_degats, ['taille', FEU]);
  assert.ok(!bombe.type_degats_au_choix && !bombe.types_offerts);
  assert.ok(!('typeDegatsChoisi' in M) && !('typeDegatsAuChoix' in M));
  assert.equal(M.armesApresReglage(regles, { armes: [arme(1, elementaire('bombeFeu').id)] }, 1, 'type_degats_choisi', 'frappe')[0].type_degats_choisi, 'frappe', 'la colonne reste inerte : rien ne la lit');
});

test('R401 : la maîtrise et les bonus de la famille de son arme de base, comme une arme du catalogue de cette famille ; deux armes de mêlée (R46)', () => {
  const maitrise = regles.accessoires.find((a) => a.effets.some((e) => e.cible === 'maitrise_arme'));
  const parCategorie = regles.accessoires.find((a) => a.effets.some((e) => e.cible === 'degats_famille'));
  assert.ok(maitrise && parCategorie);
  const accessoires = [{ emplacement: 'bague-1', accessoire_effet_id: maitrise.id, valeur: null, maudit: 0, arme_famille_id: 'arc' },
    { emplacement: 'bague-2', accessoire_effet_id: parCategorie.id, valeur: null, maudit: 0, arme_famille_id: 'arc' }];
  const arcCourt = regles.armes.find((x) => x.nom === 'Arc court');
  const f = fiche({ accessoires, armes: [arme(1, ARC_DE_SANG.id), { rang: 2, arme_id: arcCourt.id }] });
  const des = M.maitrisesParFamille(regles, f).find((m) => m.famille === 'arc').des;
  assert.ok(des >= 2, 'le point de maîtrise de l’accessoire sur ARC');
  const elem = M.degatsDArme(regles, f, 1);
  assert.equal(elem.nombre, des, 'les dés de la maîtrise d’ARC');
  assert.equal(elem.nombre, M.degatsDArme(regles, f, 2).nombre, 'les mêmes que l’Arc court');
  const bonus = M.effetsDesAccessoires(regles, f).find((e) => e.cible === 'degats_famille').valeur;
  assert.ok(elem.bonus.some((b) => b.nom.endsWith('(accessoire)') && b.valeur === bonus), '« +N dégâts avec une catégorie d’arme » sur ARC');
  // deux armes de mêlée (R46) : une épée élémentaire et une dague élémentaire, comme deux armes du catalogue (la dague : moitié du malus)
  const deux = M.attaqueADeuxArmes(regles, fiche({ armes: [arme(1, epeeDe(SANG).id), arme(2, elementaire('dagueSang').id)] }));
  assert.deepEqual(deux.mains.map((m) => [m.malus, m.dague]), [[20, false], [20, true]]);
  assert.equal(M.attaqueADeuxArmes(regles, fiche({ armes: [arme(1, ARC_DE_SANG.id), arme(2, elementaire('dagueSang').id)] })), null, 'un arc n’est pas une arme de mêlée');
});

test('R401 : Symbiose — l’arme élémentaire de sa magie reste utilisable avec le bonus de dégâts de la posture (R100) ; une autre arme, grisée ; magie à choisir : grisée ; PI : aucune', () => {
  const f = (x = {}) => fiche({ magie_acquise_id: FEU, posture_id: SYMBIOSE, symbiose_magie_id: SANG, armes: [arme(1, ARC_DE_SANG.id), arme(2, elementaire('arcFeu').id)], ...x });
  const posture = M.postureDuMoment(regles, f());
  assert.equal(posture.symbiose.magie.id, SANG);
  assert.equal(posture.symbiose.degats, 5 + 2 * Math.max(0, M.npmMax(regles, f()) - 1), 'R100 : +5, +2 par NPM au-delà du premier');
  const sang = M.degatsDArmeDuMoment(regles, f(), 1);
  assert.equal(sang.inutilisable, null, 'utilisable');
  assert.deepEqual(sang.moment, [{ nom: `Posture ${posture.posture.nom} (${posture.symbiose.magie.nom})`, valeur: posture.symbiose.degats }]);
  assert.equal(sang.texte, `${sang.notation}+${M.degatsDArme(regles, f(), 1).total + posture.symbiose.degats}`);
  assert.equal(M.degatsDArmeDuMoment(regles, f(), 2).inutilisable, posture.posture.nom, 'l’arme élémentaire de l’autre magie : grisée');
  const catalogue = f({ armes: [{ rang: 1, arme_id: regles.armes[0].id }] });
  assert.equal(M.degatsDArmeDuMoment(regles, catalogue, 1).inutilisable, posture.posture.nom, 'une arme du catalogue : grisée (R112)');
  const aChoisir = f({ symbiose_magie_id: null });
  assert.equal(M.postureDuMoment(regles, aChoisir).symbiose.aChoisir, true);
  assert.equal(M.degatsDArmeDuMoment(regles, aChoisir, 1).inutilisable, posture.posture.nom);
  assert.equal(M.degatsDArmeDuMoment(regles, f({ magie_acquise_id: null, symbiose_magie_id: null }), 1).inutilisable, null);
  const pi = f({ magie_innee_id: PI, magie_acquise_id: null, symbiose_magie_id: null });
  assert.equal(M.postureDuMoment(regles, pi).symbiose.potentielIllimite, true);
  assert.equal(M.degatsDArmeDuMoment(regles, pi, 1).inutilisable, posture.posture.nom);
  const neutre = M.degatsDArmeDuMoment(regles, f({ posture_id: null }), 1);
  assert.deepEqual([neutre.inutilisable, neutre.moment], [null, []]);
});

test('R401 : un sort « Fer » d’un autre élément que l’arme élémentaire portée est signalé (rien de compté) ; du même élément, ou sur une arme du catalogue, rien', () => {
  const fers = regles.sorts.filter((s) => s.fer);
  assert.equal(fers.length, regles.sorts.filter((s) => s.mots_cles?.includes('sort-fer')).length);
  assert.equal(new Set(fers.map((s) => s.magie_id)).size, fers.length, 'un par magie');
  const ferSanglant = fers.find((s) => s.magie_id === SANG);
  const ferBrulant = fers.find((s) => s.magie_id === FEU);
  const sorts = [{ sort_id: ferSanglant.id, rang: 1, niveau_maitrise: 0 }, { sort_id: ferBrulant.id, rang: 2, niveau_maitrise: 0 }];
  const f = fiche({ magie_acquise_id: FEU, sorts, armes: [arme(1, ARC_DE_SANG.id), arme(2, epeeDe(FEU).id)] });
  assert.deepEqual(M.sortsFerDAutreElement(regles, f).map((r) => [r.rang, r.sort.nom]), [[1, ferBrulant.nom], [2, ferSanglant.nom]]);
  assert.deepEqual(M.sortsFerDAutreElement(regles, { ...f, sorts: [sorts[0]], armes: [arme(1, ARC_DE_SANG.id)] }), [], 'même élément : rien');
  assert.deepEqual(M.sortsFerDAutreElement(regles, { ...f, armes: [{ rang: 1, arme_id: regles.armes[0].id }] }), [], 'une arme du catalogue : rien');
  assert.equal(M.degatsDArme(regles, f, 1).total, M.degatsDArme(regles, { ...f, sorts: [] }, 1).total);
  assert.match(script, /texte: \(sort\) => `\$\{sort\.nom\} : sort « Fer » d’un autre élément que cette arme`/);
  const page = texteSansBalises(db.prepare("SELECT corps_md FROM page WHERE corps_md LIKE '%sont utilisables sur les armes élémentaires%'").get()?.corps_md ?? '');
  const phrase = /Les sorts "fer" sont utilisables[^\n]*/.exec(page)?.[0];
  assert.ok(phrase, 'la phrase est dans la page « Pièces élémentaires »');
  assert.ok(script.includes(phrase.replace(/'/g, "\\'")), 'citée telle qu’écrite');
  // « Fer corrompu » (Corruption) sur une épée de Feu : un rappel ; sur une épée de Corruption : rien ; reconnu par l'étiquette `fer`, jamais par le nom
  const ferCorrompu = regles.sorts.find((s) => s.magie_id === CORRUPTION && s.fer);
  const corrompu = [{ sort_id: ferCorrompu.id, rang: 1, niveau_maitrise: 0 }];
  const avec = (id, r = regles) => M.sortsFerDAutreElement(r, fiche({ magie_innee_id: CORRUPTION, magie_acquise_id: FEU, sorts: corrompu, armes: [arme(1, id)] }));
  assert.deepEqual(avec(epeeDe(FEU).id).map((r) => r.rang), [1]);
  assert.deepEqual(avec(epeeDe(CORRUPTION).id), []);
  for (const s of regles.sorts) assert.equal(Boolean(s.fer), (s.mots_cles ?? []).includes('sort-fer'), s.id);
  const sansEtiquette = { ...regles, sorts: regles.sorts.map((s) => (s.id === ferCorrompu.id ? { ...s, fer: undefined } : s)) };
  assert.deepEqual(avec(epeeDe(FEU).id, sansEtiquette), []);
  const autreNom = { ...regles, sorts: regles.sorts.map((s) => (s.id === ferCorrompu.id ? { ...s, nom: 'Lame noire' } : s)) };
  assert.deepEqual(avec(epeeDe(FEU).id, autreNom).map((r) => r.sort.nom), ['Lame noire']);
});

test('R401 : contrôle arme_elementaire_hors_magie (vue v_personnage_controle, par le service) : une arme élémentaire d’une magie que le personnage n’a pas, libellée ; ses magies, rien', (t) => {
  assert.ok(LIBELLES_DES_CONTROLES.arme_elementaire_hors_magie);
  assert.notEqual(libelleDuControle('arme_elementaire_hors_magie'), 'arme_elementaire_hors_magie');
  assert.ok(!('arme_type_degats_choisi' in LIBELLES_DES_CONTROLES), 'la règle du type choisi n’existe plus');
  const vivante = ouvrirBaseVivante(preparerBaseVivante({ regles: copieDesRegles, dossier: dossierTemporaire('armes-elementaires', { t }) }).chemin);
  try {
    const regle = (f) => enregistrerFiche(vivante, f).controles.filter((c) => c.regle === 'arme_elementaire_hors_magie').map((c) => c.detail);
    const feu = epeeDe(FEU);
    assert.deepEqual(regle(fiche({ nom: 'Hors magie R401', armes: [arme(1, ARC_DE_SANG.id), arme(2, feu.id)] })), [`2 : ${feu.id}`]);
    assert.deepEqual(regle(fiche({ nom: 'Deux magies R401', magie_acquise_id: FEU, armes: [arme(1, ARC_DE_SANG.id), arme(2, feu.id)] })), []);
    assert.deepEqual(regle(fiche({ nom: 'PI R401', magie_innee_id: PI, armes: [arme(1, ARC_DE_SANG.id)] })), [`1 : ${ARC_DE_SANG.id}`], 'le Potentiel Illimité n’en ouvre aucune');
  } finally {
    vivante.close();
  }
  const index = script.slice(script.indexOf('function indexerNoms()'), script.indexOf('function remplirListesFixes()'));
  assert.match(index, /'armes', 'armes_elementaires', 'armures'/);
});

test('R401 : contrôle de la fiche « arme de base non possédée » (controlesDArmeDeBase) : l’arme de base dans l’autre arme ou l’inventaire, sinon un avertissement', () => {
  const base = regles.armes.find((x) => x.id === ARC_DE_SANG.arme_id);
  const sans = fiche({ armes: [arme(1, ARC_DE_SANG.id)] });
  const attendu = [{ regle: 'arme_elementaire_sans_arme_de_base', detail: `1 : ${ARC_DE_SANG.nom} (arme de base : ${base.nom})` }];
  assert.deepEqual(controlesDArmeDeBase(sans, regles), attendu);
  // l'arme de base portée dans l'autre arme, ou écrite dans l'inventaire (sans tenir compte de la casse ni des accents) : rien
  assert.deepEqual(controlesDArmeDeBase(fiche({ armes: [arme(1, ARC_DE_SANG.id), { rang: 2, arme_id: base.id }] }), regles), []);
  assert.deepEqual(controlesDArmeDeBase(fiche({ armes: [arme(1, ARC_DE_SANG.id)], inventaire: [{ rang: 1, nom: base.nom.toUpperCase(), quantite: 1 }] }), regles), []);
  assert.deepEqual(controlesDArmeDeBase(fiche({ armes: [arme(1, ARC_DE_SANG.id)], inventaire: [{ rang: 1, nom: 'Autre chose', quantite: 1 }] }), regles), attendu);
  // une arme du catalogue, une ligne vide, une fiche sans arme : aucun contrôle
  assert.deepEqual(controlesDArmeDeBase(fiche({ armes: [{ rang: 1, arme_id: base.id }] }), regles), []);
  assert.deepEqual(controlesDArmeDeBase(fiche(), regles), []);
  // un avertissement (l'inventaire est du texte libre), libellé
  assert.equal(graviteDuControle('arme_elementaire_sans_arme_de_base'), 'avertissement');
  assert.notEqual(libelleDuControle('arme_elementaire_sans_arme_de_base'), 'arme_elementaire_sans_arme_de_base');
  // la page ajoute ce contrôle à ceux de la base
  assert.match(script, /controlesDArmeDeBase\(fiche, regles\)/);
});

test('R401 : une fiche d’avant (un élément posé sur une arme du catalogue) convertie par la page : l’élément est retiré et noté, l’arme garde matériau et amélioration ; l’amélioration de l’élément seule aussi', () => {
  const source = script.slice(script.indexOf('const nomsDesRetraits = () => ('), script.indexOf('function appliquer('));
  const nomsDesRetraits = new Function('regles', 'trouver', `${source}\nreturn nomsDesRetraits;`)(regles, M.trouver);
  const noms = nomsDesRetraits();
  const epeeLongue = regles.armes.find((a) => a.nom === 'Épée Longue');
  const arcCourt = regles.armes.find((a) => a.nom === 'Arc court');
  const epeeDeFeu = epeeDe(FEU);
  assert.deepEqual(noms.arme(epeeLongue.id), { nom: 'Épée Longue', famille: 'ÉPÉES' });
  assert.deepEqual(noms.armeElementaire(epeeDeFeu.id), { nom: epeeDeFeu.nom });
  assert.equal(noms.niveau(niveau(3).id), 3);
  const ancienne = (n) => `ressources/pieces-elementaires#amelioration:arme-elementaire:${n}`;
  const instant = '2026-10-23T10:00:00Z';
  const avant = fiche({
    magie_innee_id: FEU, notes: null,
    armes: [
      { rang: 1, arme_id: epeeLongue.id, materiau_id: regles.materiau_arme_defaut, amelioration_id: niveau(3).id, arme_elementaire_id: epeeDeFeu.id, amelioration_elementaire_id: ancienne(5), durabilite: 2 },
      { rang: 2, arme_id: arcCourt.id, materiau_id: regles.materiau_arme_defaut, amelioration_id: niveau(1).id, arme_elementaire_id: epeeDeFeu.id, amelioration_elementaire_id: ancienne(2) },
    ],
  });
  const apres = sansPartiesRetirees(avant, { instant, noms });
  // R401 : plus d'arme élémentaire « du type de l'arme » : l'élément part, l'arme garde son matériau, son amélioration et sa solidité
  assert.deepEqual(apres.armes[0], { rang: 1, arme_id: epeeLongue.id, materiau_id: regles.materiau_arme_defaut, amelioration_id: niveau(3).id, arme_elementaire_id: null, type_degats_choisi: null, durabilite: 2 });
  assert.deepEqual(apres.armes[1], { rang: 2, arme_id: arcCourt.id, materiau_id: regles.materiau_arme_defaut, amelioration_id: niveau(1).id, arme_elementaire_id: null, type_degats_choisi: null });
  const lignes = apres.notes.split('\n');
  for (const [arme_, rang] of [[epeeLongue, 1], [arcCourt, 2]]) {
    assert.ok(lignes.some((l) => l.includes(`l’élément « ${epeeDeFeu.nom} » de l’arme « ${arme_.nom} »`) && l.includes('n’est plus posé') && l.includes('R401')), `arme ${rang} : ${apres.notes}`);
  }
  const seule = sansPartiesRetirees(fiche({ armes: [{ rang: 1, arme_id: arcCourt.id, amelioration_elementaire_id: ancienne(2) }] }), { instant, noms });
  assert.deepEqual(seule.armes, [{ rang: 1, arme_id: arcCourt.id }]);
  assert.match(seule.notes, /l’amélioration de l’élément \+2 de l’arme « Arc court »/);
  // une fiche déjà dans la forme d'aujourd'hui : rendue telle quelle
  const neuve = fiche({ armes: [arme(1, ARC_DE_SANG.id, { amelioration_id: niveau(2).id })] });
  assert.equal(sansPartiesRetirees(neuve, { instant, noms }), neuve);
  // le descripteur d'une ancienne arme élémentaire retirée de la fiche (R401 (6) : « Retirée de la fiche »), écrit par la base vivante
  const retiree = { nature: 'arme_elementaire', cas: 'retiree', id: 'ressources/pieces-elementaires#arme-elementaire:arc:sang', nom: 'Arc de Sang', famille: null, rang: 2, niveau_element: null };
  const ligne = ligneDeRetrait(retiree, instant);
  assert.ok(ligne.includes('l’arme « Arc de Sang »') && ligne.includes('est retirée') && ligne.includes('R401') && ligne.includes('arme 2'), ligne);
});

/**
 * Une fiche qui a le don `donId` (dons de classe : sa classe au niveau global 10, mono-classe, sa spécialité, le don choisi), une arme `ligne` au rang 1 ;
 * les dégâts de cette arme et le nom affiché du don.
 */
function degatsAvecLeDon(donId, ligne) {
  const classe = regles.classes.find((c) => (c.dons ?? []).some((d) => d.id === donId));
  assert.ok(classe, donId);
  const don = classe.dons.find((d) => d.id === donId);
  const f = fiche({ xp: regles.niveaux.find((l) => l.niveau === 10).xp_min, classes: [{ rang: 1, classe_id: classe.id, specialite_id: don.specialite_id ?? null }],
    capacites: don.nature === 'choix' ? [{ capacite_id: don.id }] : [], armes: [{ rang: 1, ...ligne }] });
  assert.ok(M.donsAcquis(regles, f).some((c) => c.dons.some((d) => d.id === donId)), `${donId} acquis`);
  return { degats: M.degatsDArme(regles, f, 1), nom: `${don.nom} (${classe.nom})` };
}
const compte = ({ degats, nom }) => degats.bonus.filter((b) => b.nom === nom).map((b) => b.valeur);

test('R401 : « Tissière » (Anansi) compte sur une arme élémentaire d’Arcane, de Nécromancie ou d’Ombre ; rien sur une autre ; les autres dons de même écriture (Orios, Olwman, Médusain)', () => {
  const tissiere = regles.classes.find((c) => c.id === 'classes/anansi').dons.find((d) => d.id === 'capacites/anansi-tissiere');
  assert.deepEqual(tissiere.degats, { valeur: 10, portee: { types: [ARCANE, NECRO, OMBRE] } });
  for (const magie of [ARCANE, NECRO, OMBRE]) {
    const r = degatsAvecLeDon(tissiere.id, { arme_elementaire_id: epeeDe(magie).id });
    assert.equal(r.nom, 'Tissière (Anansi)');
    assert.deepEqual(compte(r), [10], magie);
  }
  for (const autre of [{ arme_elementaire_id: epeeDe(FEU).id }, { arme_id: regles.armes.find((a) => a.famille_id === 'epees').id }]) {
    const { degats } = degatsAvecLeDon(tissiere.id, autre);
    assert.ok(!degats.bonus.some((b) => b.nom.startsWith('Tissière')) && !degats.nonComptes.some((b) => b.nom.startsWith('Tissière')), JSON.stringify(autre));
  }
  const orios = degatsAvecLeDon('capacites/orios-au-poil', { arme_elementaire_id: epeeDe(SANG).id });
  assert.deepEqual(compte(orios), [10], 'Orios « Au poil » + arme de Sang');
  assert.equal(orios.nom, 'Au poil (Orios)', 'le même affichage que Tissière');
  assert.deepEqual(compte(degatsAvecLeDon('capacites/olwman-obscure', { arme_elementaire_id: epeeDe(ESPACE).id })), [10], 'Olwman « Obscure » + arme d’Espace/Temps');
  assert.deepEqual(compte(degatsAvecLeDon('capacites/olwman-obscure', { arme_elementaire_id: epeeDe(FEU).id })), [], 'Olwman « Obscure » + arme de Feu');
  assert.deepEqual(compte(degatsAvecLeDon('capacites/orios-au-poil', { arme_id: regles.armes.find((a) => a.famille_id === 'epees').id })), [], 'une arme du catalogue n’a pas de type de magie');
});

test('R401 : plus de type élémentaire par famille : une famille créée sur le site de dev reste sans arme élémentaire (son modèle), chaque arme élémentaire est dans la famille de son arme de base', async () => {
  const { MODELE_DE_FAMILLE } = await import('../src/lib/armes-rendu.mjs');
  assert.deepEqual([...MODELE_DE_FAMILLE.armes_elementaires], []);
  const creee = { id: 'frondes-de-test', nom: 'FRONDES', nom_lecture: 'FRONDES', de: 'D6', de_selon_force: null, maitrisable: true, categorie: 'distance', competences: [] };
  const avecCreee = { ...regles, familles_armes: [...regles.familles_armes, creee] };
  for (const a of regles.armes_elementaires) {
    assert.notEqual(M.armeDeLaLigne(avecCreee, arme(1, a.id)).famille_id, creee.id, a.id);
    assert.equal(M.armeDeLaLigne(avecCreee, arme(1, a.id)).famille_id, regles.armes.find((x) => x.id === a.arme_id).famille_id, a.id);
  }
});

test('R401 : solidité d’une arme élémentaire — la constante de toute pièce élémentaire (`piece_elementaire.solidite_base`) et le cran de la ligne d’arme', () => {
  assert.equal(regles.constantes['piece_elementaire.solidite_base'], 4);
  assert.ok(!('arme_elementaire.solidite_base' in regles.constantes));
  const max = (n) => M.durabiliteMaxDArme(regles, arme(1, ARC_DE_SANG.id, { amelioration_id: niveau(n).id }));
  assert.deepEqual([max(4), max(5)], [4 + (niveau(4).bonus_cran ?? 0), 4 + (niveau(5).bonus_cran ?? 0)]);
  assert.deepEqual(M.durabiliteDArme(regles, { armes: [arme(1, ARC_DE_SANG.id, { amelioration_id: niveau(5).id })] }, 1).detail,
    [{ nom: ARC_DE_SANG.nom, valeur: 4 }, { nom: 'Amélioration niveau 5', valeur: niveau(5).bonus_cran }]);
});
