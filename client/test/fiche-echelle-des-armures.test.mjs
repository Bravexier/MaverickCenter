// L'armure et ses résistances (décision R506 : armure ×3 et ÷3, échelle des résistances, crans des dons, cottes de mailles ; R510 : bois triplé). Le test
// fabrique ses données dans une copie de la base : les textes, les AP et les résistances qu'il lit sont les siens, jamais ceux que le site de dev modifie.
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import * as T from '../src/lib/armure-texte.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { bouclierAmalgame } from './aide-bouclier.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';

const BLEU = 'classes/mage-bleu';
const MIMETISME = 'capacites/mage-bleu-mimetisme';
const SQUELETTIQUE = `${BLEU}#entree:necromancie:squelettique`;
const GLUANT = `${BLEU}#entree:eau:gluant`;
const FOUDRE = 'magies/magie-de-la-foudre';
const FORET = 'races/elfe-forestier#ethnie:elfe-forestier-foret';
const A = (slug) => `ressources/armures#armure:${slug}`;
const MATERIAU = (slug) => `ressources/armures#materiau:${slug}`;
const PHRASES = {
  estoc: 'Augmente d’un cran la résistance aux dégâts d’estoc des armures. Être sans armure donne 2AP base.',
  frappe: "Augmente d'un cran la résistance aux dégâts de frappe des armures mais augmente la faiblesse à la foudre.",
  cotte: "Double résistance taille, les dégâts d'estoc passent à travers les AP",
  bois: "- +5% à tout test d'Agilité\n- Le matériau BOIS a ses effets triplés (3AP/AM au lieu de 1AP/AM) (Armure ou Bouclier)",
};

const regles = (() => {
  const copie = fichierTemporaire('echelle-des-armures.db', 'echelle-des-armures');
  copyFileSync(cheminDImport(), copie);
  const db = new DatabaseSync(copie);
  const poser = (sql, ...valeurs) => assert.ok(db.prepare(sql).run(...valeurs).changes >= 1, `${sql} ${valeurs.join(' ')}`);
  poser('UPDATE classe_annexe_entree SET effet = ? WHERE id = ?', PHRASES.estoc, SQUELETTIQUE);
  poser('UPDATE classe_annexe_entree SET effet = ? WHERE id = ?', PHRASES.frappe, GLUANT);
  poser("UPDATE race_don SET texte = ? WHERE ethnie_id = ?", PHRASES.bois, FORET);
  poser('UPDATE ethnie SET bonus_ap = 3 WHERE id = ?', FORET);
  db.exec('DELETE FROM don_bonus');
  // armures d'essai : la cotte (effet seul), et quatre armures dont les résistances et les AP sont posées ici
  poser('UPDATE armure SET ap = 10, am = 4, effet = ? WHERE id = ?', PHRASES.cotte, A('cotte-de-maille-fer'));
  db.prepare('DELETE FROM armure_degats WHERE armure_id IN (?, ?, ?, ?, ?)').run(A('cotte-de-maille-fer'), A('armure-cuir-bois'), A('armure-de-bois-complet'), A('armure-bois-acier'), A('armure-bois-argent'));
  const degats = db.prepare("INSERT INTO armure_degats (armure_id, sens, sens_brut, type_degats, multiplicateur, origine, source_ref) VALUES (?, ?, 'essai', ?, ?, 'equipement', 'essai')");
  degats.run(A('armure-bois-acier'), 'resistance', 'taille', 2);
  degats.run(A('armure-bois-acier'), 'vulnerabilite', 'frappe', 2);
  degats.run(A('armure-bois-acier'), 'resistance', 'estoc', 2);
  degats.run(A('armure-bois-argent'), 'resistance', 'taille', null);
  degats.run(A('armure-bois-argent'), 'vulnerabilite', 'frappe', null);
  poser('UPDATE armure SET ap = 10, effet = NULL WHERE id = ?', A('armure-bois-acier'));
  poser('UPDATE armure SET ap = 10, effet = NULL WHERE id = ?', A('armure-bois-argent'));
  poser('UPDATE armure SET ap = 3, am = 1 WHERE id = ?', A('armure-cuir-bois'));
  poser('UPDATE armure SET ap = 2, am = 2 WHERE id = ?', A('armure-de-bois-complet'));
  poser('UPDATE materiau_bouclier SET ap = 1, am = 1 WHERE ressource_id = ?', MATERIAU('bois'));
  const r = JSON.parse(JSON.stringify(chargerReglesDeFiche(db)));
  db.close();
  return r;
})();

const fiche = (x = {}) => ({ ...ficheVide('Essai'), race_id: 'races/humain', ethnie_id: 'races/humain#ethnie:humain-central', ...x });
const armure = (slug, x = {}) => fiche({ armure_id: A(slug), ...x });
const entreeDe = (id) => regles.classes.flatMap((c) => c.entrees ?? []).find((e) => e.id === id);
/** Un Mage Bleu qui a obtenu l'entrée `id` par Mimétisme. */
const mageBleu = (id, x = {}) => fiche({
  magie_innee_id: entreeDe(id).magie_id, mode_classe: 'bi', xp: regles.niveaux.find((l) => l.niveau === 5).xp_min,
  classes: [{ rang: 1, classe_id: BLEU, specialite_id: null }], dons_obtenus: [{ source: MIMETISME, entree_id: id }], ...x,
});
const coup = (f, type, entrants = 45, x = {}) => M.degatsRecus(regles, f, { type, entrants, ...x });
const textes = (r) => r.etapes.map((e) => e.texte).join('\n');
/** L'AP du personnage hors de toute armure portée. */
const apNaturelle = (f, type = 'taille') => coup({ ...f, armure_id: null }, type).armure;

test('R506 : « x2 » multiplie ou divise l’AP de l’armure par 3, la résistance simple par 2', () => {
  assert.equal(coup(armure('armure-bois-acier'), 'taille').recus, 15, '45 − 10 × 3');
  assert.equal(coup(armure('armure-bois-acier'), 'frappe').armure, 10 / 3);
  assert.equal(coup(armure('armure-bois-acier'), 'frappe').recus, 41, '⌊45 − 10 ÷ 3⌋');
  assert.match(textes(coup(armure('armure-bois-acier'), 'frappe')), /armure ÷ 3 contre frappe/);
  assert.equal(coup(armure('armure-bois-argent'), 'taille').recus, 25, '45 − 10 × 2');
  assert.equal(coup(armure('armure-bois-argent'), 'frappe').recus, 40, '45 − 10 ÷ 2');
});

test('R506 : un tiers d’AP et un palier physique ne font qu’un arrondi, à la fin', () => {
  const f = armure('armure-bois-acier', { magie_innee_id: 'magies/potentiel-illimite' });
  const recu = M.degatsRecus(regles, f, { type: 'frappe', entrants: 20 });
  assert.equal(recu.recus, Math.floor(((20 * 3 - 10) * 2) / 3), 'Potentiel Illimité : × 2 sur les types physiques');
});

test('R506 : la phrase d’un cran se lit en entier, et rien d’autre', () => {
  assert.deepEqual(T.cransDArmureEcrits(PHRASES.estoc), { crans: [{ type: 'estoc', crans: 1 }], faiblesse: null });
  assert.deepEqual(T.cransDArmureEcrits(PHRASES.frappe), { crans: [{ type: 'frappe', crans: 1 }], faiblesse: 'foudre' });
  for (const texte of [
    "Permet d'ignorer d'un cran la résistance à l'estoc d'une armure.", "Augmente d'un cran la résistance aux dégâts d'estoc des armures pendant 2 tours.",
    "Augmente d'un cran la résistance aux dégâts d'estoc des armures si la cible est à terre.", "Augmente d'un cran la résistance à la magie innée.", '', null,
  ]) assert.equal(T.cransDArmureEcrits(texte), null, String(texte));
  assert.deepEqual(T.apTraverseeEcrite(PHRASES.cotte), ['estoc']);
  for (const texte of ["Si la cible charge, les dégâts d'estoc passent à travers les AP", 'Double résistance taille', null]) assert.deepEqual(T.apTraverseeEcrite(texte), [], String(texte));
  assert.deepEqual(T.materiauRenforceEcrit(PHRASES.bois), { materiau: 'bois', ap: 2, am: 2 });
  assert.equal(T.materiauRenforceEcrit('Le matériau BOIS a ses effets triplés pendant 2 tours.'), null);
});

test('R506 : la marche de l’armure va de double faiblesse (÷ 3) à immunisé, par pas d’un cran', () => {
  const r = (sens, multiplicateur = 1) => ({ sens, type: 'estoc', multiplicateur });
  assert.equal(T.marcheDeLArmure([r('vulnerabilite', 2)]), -2);
  assert.equal(T.marcheDeLArmure([r('vulnerabilite', 2)], 1), -1);
  assert.equal(T.marcheDeLArmure([r('vulnerabilite')], 1), 0);
  assert.equal(T.marcheDeLArmure([], 1), 1);
  assert.equal(T.marcheDeLArmure([r('resistance')], 1), 2);
  assert.equal(T.marcheDeLArmure([r('resistance', 2)], 1), T.MARCHE_IMMUNITE);
  assert.equal(T.marcheDeLArmure([r('resistance', 2)], 5), T.MARCHE_IMMUNITE, 'pas de marche au-delà');
  assert.equal(T.marcheDeLArmure([r('vulnerabilite', 2)], -1), -2, 'ni en deçà');
  assert.deepEqual([-2, -1, 0, 1, 2].map((m) => T.apSurLaMarche(12, m)), [4, 6, 12, 24, 36]);
});

test('R506 : « Squelettique » monte d’un cran l’armure portée contre l’estoc, jusqu’à l’immunité ; l’étape nomme le don', () => {
  const nue = mageBleu(SQUELETTIQUE);
  const base = apNaturelle(nue, 'estoc');
  // sans résistance écrite : normal → résistance
  const bois = { ...nue, armure_id: A('armure-de-bois-complet') };
  const portee = M.defenseDe(regles, bois).ap.armure;
  assert.equal(coup(bois, 'estoc').armure, base + portee * 2);
  assert.match(textes(coup(bois, 'estoc')), /Squelettique \(Mage Bleu\)/);
  assert.equal(coup(bois, 'taille').armure, apNaturelle(nue) + portee, 'un autre type : rien');
  // double résistance → immunisé : aucun dégât de ce type
  const acier = { ...nue, armure_id: A('armure-bois-acier') };
  assert.equal(coup(acier, 'estoc', 500).recus, 0);
  assert.match(textes(coup(acier, 'estoc', 500)), /Immunisé.*Squelettique \(Mage Bleu\)/);
  // sans armure, partie cassée ou armure ignorée : rien
  assert.equal(coup(nue, 'estoc').recus, 45 - base);
  assert.doesNotMatch(textes(coup(nue, 'estoc')), /Squelettique/);
  const cassee = { ...acier, armure_parties: [{ emplacement_id: 'torse', solidite: 0 }] };
  assert.equal(coup(cassee, 'estoc').recus, 45 - base);
  assert.equal(coup(acier, 'estoc', 45, { ignoreArmure: true }).recus, 45);
  // une armure élémentaire monte aussi
  const element = regles.armures_elementaires.find((a) => a.magie_id === 'magies/magie-de-la-necromancie' && a.ap > 0);
  const vetue = { ...nue, armure_elementaire_id: element.id };
  const part = M.defenseDe(regles, vetue).ap.armure;
  assert.ok(part > 0);
  assert.equal(coup(vetue, 'estoc', 500).armure, M.defenseDe(regles, vetue).ap.total + part);
});

test('R506 : « Gluant » monte la frappe d’un cran et retire un cran à la Foudre du personnage, avec ou sans armure', () => {
  const nue = mageBleu(GLUANT);
  const acier = { ...nue, armure_id: A('armure-bois-acier') };
  assert.equal(coup(acier, 'frappe').armure, apNaturelle(nue, 'frappe') + M.defenseDe(regles, acier).ap.armure / 2, 'double faiblesse → faiblesse');
  const sans = { ...nue, dons_obtenus: [] };
  const foudre = (f) => M.resistancesDe(regles, f).paliers.flatMap((p) => p.cibles).find((c) => c.id === FOUDRE);
  for (const f of [nue, acier]) {
    assert.equal(foudre(f).crans, (foudre(sans)?.crans ?? 0) - 1);
    assert.ok(foudre(f).origines.some((o) => o.nom === 'Gluant (Mage Bleu)' && o.crans === -1));
  }
  // la magie de l'Eau est vulnérable à la Foudre ou non, selon le site : le cran de Gluant aggrave toujours ce qu'il en était
  const recus = (f) => coup(f, 'magique', 30, { element: FOUDRE }).recus - 0;
  assert.ok(recus(nue) > recus(sans));
});

test('R506 : contre l’estoc, l’AP de la cotte de mailles ne compte pas ; le reste compte, et un cran de plus ne bouche pas le trou', () => {
  const nue = fiche();
  const cotte = armure('cotte-de-maille-fer');
  assert.equal(coup(cotte, 'estoc', 20).recus, 20 - apNaturelle(nue, 'estoc'));
  assert.match(textes(coup(cotte, 'estoc', 20)), /passent à travers/);
  assert.equal(coup(cotte, 'taille', 45).recus, 45 - apNaturelle(nue) - 30);
  assert.equal(coup(cotte, 'frappe', 45).recus, 45 - apNaturelle(nue) - 10);
  assert.equal(M.defenseDe(regles, cotte).ap.armure, 10, 'la défense montrée ne change pas');
  const squelette = mageBleu(SQUELETTIQUE, { armure_id: A('cotte-de-maille-fer') });
  assert.equal(coup(squelette, 'estoc', 20).recus, 20 - apNaturelle(squelette, 'estoc'));
});

test('R510 : chaque part de bois de l’armure portée donne 3 AP et 3 AM ; les points en plus suivent l’armure, sous le nom du don', () => {
  const foret = (slug, x = {}) => armure(slug, { race_id: 'races/elfe-forestier', ethnie_id: FORET, ...x });
  const nom = M.donsDeRace(regles, foret('armure-cuir-bois')).dons.find((d) => d.materiau_renforce);
  const libelle = nom.nom ?? nom.etiquette;
  const d = M.defenseDe(regles, foret('armure-cuir-bois'));
  assert.equal(d.ap.armure, 5);
  assert.equal(d.am.armure, 3);
  assert.deepEqual(d.ap.detail.find((l) => l.nom === libelle), { nom: libelle, valeur: 2 });
  assert.deepEqual([M.defenseDe(regles, foret('armure-de-bois-complet')).ap.armure, M.defenseDe(regles, foret('armure-de-bois-complet')).am.armure], [6, 6]);
  // les 3 AP que l'ethnie porte dans ses colonnes ne comptent plus : sans bois, rien
  const sansArmure = fiche({ race_id: 'races/elfe-forestier', ethnie_id: FORET });
  const autre = { ...regles, races: regles.races.map((r) => ({ ...r, dons: (r.dons ?? []).map(({ materiau_renforce, ...x }) => x) })) };
  assert.equal(M.attributsDe(autre, sansArmure).ap - M.attributsDe(regles, sansArmure).ap, 3, 'sans la phrase, les colonnes de l’ethnie comptent');
  // l'armure suit sa résistance, sa partie cassée et une attaque qui l'ignore
  const acier = foret('armure-bois-acier');
  assert.equal(M.defenseDe(regles, acier).ap.armure, 12);
  assert.equal(coup(acier, 'taille').armure - coup({ ...acier, armure_id: null }, 'taille').armure, 36);
  assert.equal(M.defenseDe(regles, { ...acier, armure_parties: [{ emplacement_id: 'torse', solidite: 0 }] }).ap.armure, 0);
  assert.equal(coup(acier, 'taille', 45, { ignoreArmure: true }).recus, 45);
  // une autre ethnie ou une autre race ne gagne rien
  assert.equal(M.defenseDe(regles, armure('armure-cuir-bois')).ap.armure, 3);
});

test('R510 : chaque unité de bois du bouclier donne 3 AP et 3 AM, les autres matériaux ne changent pas', () => {
  const forme = regles.boucliers.find((f) => f.classe === 3).id;
  const bois = bouclierAmalgame(forme, [[MATERIAU('bois'), 3]]);
  const foret = fiche({ race_id: 'races/elfe-forestier', ethnie_id: FORET, ...bois });
  const b = M.bouclierDe(regles, foret);
  assert.equal(b.complet, true);
  assert.deepEqual([b.ap, b.am], [9, 9]);
  assert.equal(b.renforts.length, 1);
  assert.deepEqual([b.renforts[0].ap, b.renforts[0].am], [6, 6]);
  const humain = M.bouclierDe(regles, fiche(bois));
  assert.deepEqual([humain.ap, humain.am, humain.renforts], [3, 3, undefined]);
  const autre = regles.materiaux_bouclier.find((m) => m.id !== MATERIAU('bois')).id;
  const mele = bouclierAmalgame(forme, [[autre, 2], [MATERIAU('bois'), 1]]);
  assert.equal(M.bouclierDe(regles, { ...foret, ...mele }).ap - M.bouclierDe(regles, fiche(mele)).ap, 2);
});
