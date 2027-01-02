// La page Paramètres dans un vrai navigateur (aide-navigateur.mjs) : un réglage `oui_non` (décision R526) est une case à cocher, au clavier et au doigt, et part au
// service en booléen JSON, le seul changement envoyé. Le service des réglages est simulé ici (page.route) d'après les définitions du code ; le vrai est vérifié
// par test/serveur-parametres.test.mjs.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { DEFINITIONS } from '../../serveur/parametres.mjs';
import { ouvrirLeSite } from './aide-navigateur.mjs';

let site;
before(async () => { site = await ouvrirLeSite(); });
after(() => site?.fermer());

test('R526 : une case à cocher, décochée par défaut, cochée au clavier puis décochée d’un clic sur son libellé, envoie un booléen ; le téléphone ne défile pas de côté', async (t) => {
  const { page, erreurs } = await site.page(t, { largeur: 360, hauteur: 740, niveau: 'createur' });
  const reglages = Object.entries(DEFINITIONS).map(([nom, d]) => ({ nom, ...d, valeur: d.defaut }));
  const envois = [];
  await page.route('**/api/parametres/', async (route) => {
    if (route.request().method() === 'POST') {
      const { valeurs } = route.request().postDataJSON();
      envois.push(valeurs);
      for (const r of reglages) if (r.nom in valeurs) r.valeur = valeurs[r.nom];
    }
    await route.fulfill({ json: { reglages, ecriture: true } });
  });
  await page.goto('/parametres/');
  const cases = reglages.filter((r) => r.type === 'oui_non');
  assert.ok(cases.length, 'un réglage oui_non');
  const [{ nom, libelle }] = cases;
  const saisie = page.getByRole('checkbox', { name: libelle, exact: true });
  const enregistrer = async () => {
    const reponse = page.waitForResponse((r) => r.request().method() === 'POST');
    await page.locator('[data-parametres-formulaire] button').click();
    await reponse;
  };
  assert.equal(await saisie.isChecked(), false);
  await saisie.focus();
  await page.keyboard.press('Space');
  await enregistrer();
  assert.equal(await saisie.isChecked(), true);
  await page.locator(`label[for="parametre-${nom}"]`).click();
  await enregistrer();
  assert.equal(await saisie.isChecked(), false);
  assert.deepEqual(envois, [{ [nom]: true }, { [nom]: false }]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'la page déborde de l’écran');
  assert.deepEqual(erreurs, []);
});
