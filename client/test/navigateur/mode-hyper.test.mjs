// La fiche d'un Fongeoïde dans un vrai navigateur (décision R528 : « Ne peut pas subir de croix, les soigne si il en possède ») : cocher le Mode Hyper vide
// ses croix, grise les cases et remonte le score.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : l'effet est posé dans la base d'essai, les scores viennent des règles de la base.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { appelantDe, enregistrerFiche } from '../../serveur/fiches.mjs';
import { reglesDeLaBaseVivante } from '../../serveur/regles-de-la-fiche.mjs';
import { competencesDe } from '../../src/lib/fiche-moteur.mjs';
import { preparerLaFiche } from '../../src/lib/jet-de-des.mjs';
import { ouvrirLeSite } from './aide-navigateur.mjs';

const COMPTE = 'utilisateur-joueur';
let site;
const cas = {};

function poserLaFiche(db) {
  // l'effet tel que R528 le cite, posé dans cette base d'essai : le texte du jour se change librement sur le site de dev
  db.prepare("UPDATE mode_hyper_effet SET effet = ? WHERE version = 'onglet_race' AND race_id = ?")
    .run('Ne peut pas subir de croix, les soigne si il en possède.', 'races/fongoide');
  const regles = JSON.parse(reglesDeLaBaseVivante(db).texte);
  const race = regles.races.find((r) => regles.mode_hyper.races[r.id]?.chiffres.some((x) => x.cible === 'sans_croix'));
  assert.ok(race, 'une race dont l’effet de Mode Hyper écarte les croix');
  const [carac] = regles.caracteristiques;
  const saisie = {
    nom: 'Essai Unité',
    xp: regles.niveaux.at(-1).xp_min,
    race_id: race.id,
    caracteristiques: regles.caracteristiques.map((k) => ({ caracteristique_id: k.id, base: 2, croix: k.id === carac.id ? 1 : 0 })),
  };
  cas.id = enregistrerFiche(db, saisie, { appelant: appelantDe({ u: COMPTE, n: 'joueur' }), auCompte: true }).personnage.id;
  const competence = regles.competences.find((c) => c.caracteristique_id === carac.id);
  const score = (f) => competencesDe(regles, preparerLaFiche(regles, f)).find((c) => c.id === competence.id).scoreDuMoment;
  Object.assign(cas, { carac, competence, effet: regles.mode_hyper.races[race.id].nom, blesse: score(saisie), sain: score({ ...saisie, caracteristiques: saisie.caracteristiques.map((c) => ({ ...c, croix: 0 })) }) });
}

before(async () => { site = await ouvrirLeSite({ preparer: poserLaFiche }); });
after(() => site?.fermer());

test('R528 : un Fongeoïde avec une croix coche le Mode Hyper : ses croix se vident et se grisent, le score remonte', async (t) => {
  const { page, erreurs } = await site.page(t);
  await page.goto(`/fiche/?id=${encodeURIComponent(cas.id)}`);
  await page.waitForFunction(() => document.querySelector('[data-champ="nom"]')?.value === 'Essai Unité');
  await page.locator('a[href="#zone-jeu"]').click();
  const cases = page.getByRole('group', { name: `${cas.carac.nom} : croix` }).locator('input[type="checkbox"]');
  const score = page.locator('#competences tbody tr').filter({ has: page.getByRole('slider', { name: `${cas.competence.nom} : points naturels`, exact: true }) }).locator('.score');
  const bouton = page.locator('.posture-carte--hyper:not(.posture-carte--cent) .posture-carte__bascule');
  const bulles = () => cases.evaluateAll((l) => l.map((e) => e.dataset.infobulle ?? e.title));   // title, que components/Infobulles.astro déplace
  const ordinaires = await bulles();
  assert.deepEqual([await cases.nth(0).isChecked(), await cases.nth(0).isDisabled()], [true, false]);
  assert.equal(await score.textContent(), `${cas.blesse} %`);
  await bouton.click();
  assert.deepEqual([await cases.nth(0).isChecked(), await cases.nth(0).isDisabled(), await cases.nth(1).isDisabled()], [false, true, true]);
  assert.equal(await score.textContent(), `${cas.sain} %`);
  assert.ok(cas.sain > cas.blesse);
  assert.ok((await bulles()).every((b, i) => b.includes(cas.effet) && b !== ordinaires[i]), 'les cases grisées disent quel effet écarte les croix');
  await bouton.click();
  assert.deepEqual([await cases.nth(0).isChecked(), await cases.nth(0).isDisabled()], [false, false]);
  assert.deepEqual(await bulles(), ordinaires);
  assert.deepEqual(erreurs, []);
});
