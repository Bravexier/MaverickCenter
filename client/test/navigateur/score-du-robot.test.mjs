// Le robot Discord lance avec le même score que la page (décision R526 ; conception 2027-01-02, §4 et §10) : le score que la page de la fiche affiche pour
// chaque compétence est celui que calcule le service, `competencesDe(regles, preparerLaFiche(regles, fiche))` (src/lib/jet-de-des.mjs), dans un vrai navigateur.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les choix se prennent dans les règles de la base, la page se compare au calcul.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { appelantDe, enregistrerFiche, lireFiche } from '../../serveur/fiches.mjs';
import { reglesDeLaBaseVivante } from '../../serveur/regles-de-la-fiche.mjs';
import { competencesDe, retraitsDeLArmureHorsListe } from '../../src/lib/fiche-moteur.mjs';
import { preparerLaFiche } from '../../src/lib/jet-de-des.mjs';
import { ouvrirLeSite } from './aide-navigateur.mjs';

// le compte de niveau Joueur que pose l'aide ; une armure que tout le monde peut porter et une armure élémentaire, par leur identifiant figé
const COMPTE = 'utilisateur-joueur';
const ARMURE = 'ressources/armures#armure:vetement-de-voyage';
const ARMURE_ELEMENTAIRE = 'ressources/pieces-elementaires#armure-elementaire:vetement:sang';

let site;
const cas = {};

/** Les scores qu'une fiche (préparée ou non) donne : { « Nom : points naturels » (l'étiquette du curseur de la page) : score affiché }. */
const scores = (regles, fiche) => Object.fromEntries(competencesDe(regles, fiche)
  .map((c) => [`${c.nom} : points naturels`, c.scoreDuMoment === null ? 'N/A' : `${c.scoreDuMoment} %`]));

function poserLesFiches(db) {
  // l'armure écrit une croix, comme dans fiche.test.mjs : son effet du jour se change librement sur le site de dev
  db.prepare('UPDATE armure SET effet = ? WHERE id = ?').run('1 Croix en AGI', ARMURE);
  const regles = JSON.parse(reglesDeLaBaseVivante(db).texte);
  const appelant = appelantDe({ u: COMPTE, n: 'joueur' });
  const enregistrer = (fiche) => enregistrerFiche(db, fiche, { appelant, auCompte: true }).personnage.id;

  const saisie = {
    nom: 'Essai complet',
    xp: 0,
    race_id: regles.races[0].id,
    magie_innee_id: regles.magies.find((m) => m.id !== 'magies/potentiel-illimite').id,
    classes: [{ rang: 1, classe_id: regles.classes[0].id }],
    caracteristiques: regles.caracteristiques.map((k) => ({ caracteristique_id: k.id, base: 2, croix: 0 })),
    competences: regles.competences.map((k, i) => ({ competence_id: k.id, naturel: i % 4 })),
    armure_id: ARMURE,
  };
  // une posture qui change au moins un score de ce personnage
  const sansPosture = JSON.stringify(scores(regles, preparerLaFiche(regles, saisie)));
  const posture = regles.postures.find((p) => JSON.stringify(scores(regles, preparerLaFiche(regles, { ...saisie, posture_id: p.id }))) !== sansPosture);
  assert.ok(posture, 'une posture qui change un score');
  cas.complete = enregistrer({ ...saisie, posture_id: posture.id });

  // à peine remplie : un nom, aucune caractéristique, et une armure élémentaire d'une magie que le personnage n'a pas (la page la retire)
  cas.vide = enregistrer({ nom: 'Essai à peine rempli' });
  db.prepare('DELETE FROM personnage_caracteristique WHERE personnage_id = ?').run(cas.vide);
  db.prepare('UPDATE personnage SET armure_elementaire_id = ? WHERE id = ?').run(ARMURE_ELEMENTAIRE, cas.vide);

  cas.regles = regles;
  cas.fiches = Object.fromEntries([cas.complete, cas.vide].map((id) => [id, lireFiche(db, id, appelant)]));
}

before(async () => { site = await ouvrirLeSite({ preparer: poserLesFiches }); });
after(() => site?.fermer());

/** Les scores que la page de la fiche `id` affiche. */
async function scoresAffiches(t, id) {
  const { page, erreurs } = await site.page(t);
  await page.goto(`/fiche/?id=${encodeURIComponent(id)}`);
  await page.waitForFunction((nom) => document.querySelector('[data-champ="nom"]')?.value === nom, cas.fiches[id].nom);
  await page.locator('#competences .score').first().filter({ hasText: /%|N\/A/ }).waitFor({ state: 'attached' });
  const lus = await page.locator('#competences tbody tr').evaluateAll((lignes) => lignes.flatMap((l) => {
    const score = l.querySelector('.score');
    return score ? [[l.querySelector('input[type="range"]').getAttribute('aria-label'), score.textContent]] : [];
  }));
  assert.deepEqual(erreurs, []);
  return Object.fromEntries(lus);
}

/** Le score du robot pour la fiche `id`, comme serveur/commandes-discord.mjs le calcule. */
const scoresDuRobot = (id) => scores(cas.regles, preparerLaFiche(cas.regles, cas.fiches[id]));

test('R526 : une fiche complète (armure portée, posture) a sur la page le score du robot, compétence par compétence', async (t) => {
  const fiche = cas.fiches[cas.complete];
  // l'armure et la posture comptent dans ce qu'on compare
  for (const sans of [{ armure_id: null }, { posture_id: null }]) {
    assert.notDeepEqual(scores(cas.regles, preparerLaFiche(cas.regles, { ...fiche, ...sans })), scoresDuRobot(cas.complete), JSON.stringify(sans));
  }
  const affiches = await scoresAffiches(t, cas.complete);
  assert.equal(Object.keys(affiches).length, cas.regles.competences.length);
  assert.deepEqual(affiches, scoresDuRobot(cas.complete));
});

test('R526 : une fiche à peine remplie aussi : le robot la prépare comme la page avant de calculer', async (t) => {
  const fiche = cas.fiches[cas.vide];
  assert.ok(retraitsDeLArmureHorsListe(cas.regles, fiche), 'une armure hors de la liste');
  assert.notDeepEqual(scores(cas.regles, fiche), scoresDuRobot(cas.vide), 'sans la préparation, le calcul diffère');
  const affiches = await scoresAffiches(t, cas.vide);
  assert.equal(Object.keys(affiches).length, cas.regles.competences.length);
  assert.deepEqual(affiches, scoresDuRobot(cas.vide));
});
