// Les bonus chiffrés d'un don en mode modification (décision R502 ; src/scripts/edition/bonus-des-dons.mjs), dans un vrai navigateur (aide-navigateur.mjs) : sous un
// don de classe, une entrée du tableau d'une classe et un don de race, un bonus s'ajoute, se change et se retire, et part avec « Enregistrer » ; un refus se dit avant
// l'envoi ; les frappes restent dans le bloc ; sur un petit téléphone, tout se voit et se touche. Les opérations : test/don-bonus-edition.test.mjs.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : les pages et les dons se trouvent par leur structure, les valeurs sont celles du test.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { texteDuBonus } from '../../src/lib/don-bonus.mjs';
import { ouvrirLeSite, pagesConstruites } from './aide-navigateur.mjs';

let site;
// les dons partent sans bonus, même ceux qui en ont un sur le site de dev
before(async () => { site = await ouvrirLeSite({ edition: true, preparer: (db) => db.exec('DELETE FROM don_bonus') }); });
after(() => site?.fermer());

const CLASSE = () => pagesConstruites(/data-ed-entree-annexe=/)[0];
const RACE = () => pagesConstruites(/class="race-don"/)[0];
/** Un don de classe qui porte des bonus : un passif (R128). */
const PASSIF = 'article.don[data-type="passif"]';
/** Les trois sortes de dons : la page d'un de chaque, où il est, la colonne de don_bonus qui le cite. */
const SORTES = {
  'un don de classe': { adresse: CLASSE, ou: PASSIF, colonne: 'capacite_id' },
  'une entrée du tableau d’une classe': { adresse: CLASSE, ou: '[data-ed-entree-annexe]', colonne: 'entree_id' },
  'un don de race': { adresse: RACE, ou: 'article.race-don', colonne: 'race_don_id' },
};

async function ouvrir(t, adresse, options) {
  const { page, erreurs } = await site.page(t, { niveau: 'createur', ...options });
  page.setDefaultTimeout(60_000); // le service prépare les listes de l'éditeur à la première page
  await page.goto(adresse);
  return { page, erreurs };
}
/** Le mode modification, les blocs posés sous les dons. */
async function modifier(page) {
  await page.locator('.ed-crayon').click();
  await page.locator('.ed-bonus').first().waitFor({ state: 'attached' });
  await page.keyboard.press('Escape'); // sur un écran étroit, le menu du site s'est ouvert, à modifier lui aussi : il recouvre la page
  await page.mouse.move(0, 0); // restée sur le crayon, la souris y ouvrirait son infobulle, devant « Enregistrer »
}
const envoiVersLeService = (requete) => requete.method() === 'POST' && new URL(requete.url()).pathname === '/api/edition/';
/** Enregistre (`geste` : le bouton par défaut) ; rend les opérations envoyées, une fois la page repassée en lecture. */
async function enregistrer(page, geste = () => page.locator('.ed-confirmer').click()) {
  const [requete] = await Promise.all([page.waitForRequest(envoiVersLeService), geste()]);
  await page.waitForFunction(() => !document.body.classList.contains('ed-mode'));
  return requete.postDataJSON().operations;
}
/** Remplit les champs d'une ligne (colonne → valeur). */
async function remplir(ligne, saisie) {
  for (const [colonne, valeur] of Object.entries(saisie)) {
    const champ = ligne.locator(`[data-colonne="${colonne}"]`);
    if (await champ.evaluate((c) => c.matches('select'))) await champ.selectOption(valeur);
    else await champ.fill(valeur);
  }
}
/** Ajoute un bonus au don et le remplit ; rend sa ligne. */
async function ajouter(don, saisie = {}) {
  await don.locator('.ed-bonus__ajouter').click();
  const ligne = don.locator('.ed-bonus__ligne').last();
  await remplir(ligne, saisie);
  return ligne;
}
/** Retient la réponse du service qui donne l'état de la classe ou de la race, jusqu'à l'appel de la fonction rendue. */
async function retenirLEtat(page) {
  let relacher;
  const attente = new Promise((fini) => { relacher = fini; });
  await page.route(/\/api\/edition\/(classe|race)\/$/, async (route) => { await attente; await route.continue(); });
  return relacher;
}
/** Vrai si autre chose que le champ actif est à sa place dans l'écran : l'annonce, un bouton flottant. */
const champCouvert = (page) => page.evaluate(() => {
  const { x, y, width, height } = document.activeElement.getBoundingClientRect();
  return document.elementFromPoint(x + width / 2, y + height / 2) !== document.activeElement;
});
const saisieDe = (ligne) => ligne.locator('[data-colonne]').evaluateAll((champs) => Object.fromEntries(champs.map((c) => [c.dataset.colonne, c.value])));
const VIDE = { arme_famille_id: '', pas: '', niveaux: '', condition: '' };
const clair = (bonus) => texteDuBonus({ arme_famille_id: null, pas: null, niveaux: null, condition: null, ...bonus });

for (const [nom, { adresse, ou, colonne }] of Object.entries(SORTES)) {
  test(`R502 : ${nom} : un bonus s’ajoute, se retrouve, se change et se retire ; en lecture, la page ne change pas`, async (t) => {
    const { page, erreurs } = await ouvrir(t, adresse());
    const don = page.locator(ou).first();
    const ligne = don.locator('.ed-bonus__ligne');
    const enLecture = await don.innerText();
    const relire = async () => {
      assert.equal(await page.locator('.ed-bonus').count(), 0, 'aucun bloc en lecture');
      assert.equal(await don.innerText(), enLecture);
    };

    // sans bonus : le seul bouton d'ajout ; le bonus ajouté se remplit au clavier, et Ctrl+S l'enregistre
    await modifier(page);
    assert.equal(await don.locator('.ed-bonus > :visible').count(), 1);
    await don.locator('.ed-bonus__ajouter').click();
    await ligne.locator('[data-colonne="cible"]').selectOption('armure_am');
    await page.keyboard.press('Tab');
    await page.keyboard.type('+5');
    assert.equal(await ligne.locator('legend').innerText(), clair({ cible: 'armure_am', valeur: 5 }));
    const [creation, ...autres] = await enregistrer(page, () => page.keyboard.press('Control+s'));
    assert.deepEqual(autres, []);
    const { [colonne]: id, ...valeurs } = creation.valeurs;
    assert.ok(id, JSON.stringify(creation));
    assert.deepEqual([creation.op, creation.entite, valeurs], ['creer', 'don_bonus', { cible: 'armure_am', valeur: 5 }]);
    await relire();

    // après un rechargement, il est là ; changé, seules ses colonnes changées partent
    await page.reload();
    await modifier(page);
    assert.deepEqual(await saisieDe(ligne), { ...VIDE, cible: 'armure_am', valeur: '5' });
    await remplir(ligne, { valeur: '7', pas: '1', niveaux: '5' });
    const relacher = await retenirLEtat(page);
    const [modification] = await enregistrer(page);
    assert.deepEqual([modification.op, modification.valeurs, modification.avant], ['modifier', { valeur: 7, pas: 1, niveaux: 5 }, { valeur: 5, pas: null, niveaux: null }]);
    await relire();

    // de retour aussitôt, sans recharger : aucun bloc tant que l'état d'après l'enregistrement n'est pas là, puis le bonus tel qu'il vient d'être enregistré
    await page.locator('.ed-crayon').click();
    await page.waitForFunction(() => document.body.classList.contains('ed-mode'));
    assert.equal(await page.locator('.ed-bonus').count(), 0);
    relacher();
    assert.equal(await ligne.locator('legend').innerText(), clair({ cible: 'armure_am', valeur: 7, pas: 1, niveaux: 5 }));
    // retiré (un aller-retour d'abord), il part, et le don n'a plus que son bouton
    const retirer = ligne.locator('.ed-bonus__retirer');
    await retirer.click();
    assert.equal(await ligne.locator('.ed-bonus__champs').isVisible(), false);
    await retirer.click();
    assert.equal(await ligne.locator('.ed-bonus__champs').isVisible(), true);
    await retirer.click();
    assert.deepEqual(await enregistrer(page), [{ op: 'supprimer', entite: 'don_bonus', cle: modification.cle }]);
    await modifier(page);
    assert.equal(await ligne.count(), 0);
    // quitter sans enregistrer n'en laisse rien non plus
    await ajouter(don);
    await page.locator('.ed-crayon').click();
    await relire();
    assert.deepEqual(erreurs, []);
  });
}

test('R502, R128 : un bloc sous chaque don passif de la page d’une classe, aucun sous une action, un actif ou une réaction', async (t) => {
  const { page } = await ouvrir(t, CLASSE());
  await modifier(page);
  const dons = await page.locator('article.don[id^="don-"]').evaluateAll((els) => els.map((el) => [el.dataset.type === 'passif', el.querySelectorAll('.ed-bonus').length === 1]));
  assert.ok(dons.some(([passif]) => passif) && dons.some(([passif]) => !passif), 'des passifs et d’autres');
  assert.deepEqual(dons.filter(([passif, bloc]) => passif !== bloc), []);
});

test('R502 : un refus se dit avant l’envoi, en nommant le don ; son onglet s’ouvre et le champ à reprendre a le focus ; un bonus laissé vide ne bloque pas', async (t) => {
  const { page } = await ouvrir(t, pagesConstruites(/class="specialites" data-onglets/)[0], { largeur: 320, hauteur: 568, hasTouch: true });
  await modifier(page);
  const envois = [];
  page.on('request', (r) => { if (envoiVersLeService(r)) envois.push(r); });
  const onglets = page.locator('.specialites .onglet');
  await onglets.last().click();
  const don = page.locator(`[id="${await page.locator(`.specialite.is-active ${PASSIF}`).last().getAttribute('id')}"]`);
  const nom = await don.locator('.don__nom .ed-saisie').inputValue();
  const ligne = await ajouter(don, { cible: 'sante', valeur: '1', pas: '1' });
  await ajouter(don, { cible: 'chakra' });
  await onglets.first().click();
  assert.equal(await don.isVisible(), false);

  await page.keyboard.press('Control+s');
  const annonce = page.locator('.ed-annonce:visible', { hasText: `« ${nom} »` });
  await annonce.waitFor();
  assert.deepEqual(envois, [], 'rien ne part');
  assert.equal(await don.isVisible(), true, 'l’onglet du don est ouvert');
  assert.deepEqual(await page.evaluate(() => [document.activeElement.dataset.colonne, document.activeElement.getAttribute('aria-invalid')]), ['niveaux', 'true']);

  // passé sous l'annonce, au bas de l'écran, le champ revient en vue au refus suivant
  await page.evaluate(() => {
    const milieu = (el) => el.getBoundingClientRect().top + el.offsetHeight / 2;
    scrollBy({ top: milieu(document.activeElement) - milieu(document.querySelector('.ed-annonce')), behavior: 'instant' });
  });
  assert.equal(await champCouvert(page), true);
  await page.keyboard.press('Control+s');
  assert.equal(await champCouvert(page), false);

  // la correction lève la marque ; le bonus sans valeur, sous elle, ne part pas
  await page.keyboard.type('5');
  assert.equal(await page.locator('[aria-invalid]').count(), 0);
  const operations = await enregistrer(page);
  assert.deepEqual(operations.map((o) => o.valeurs.cible), ['sante']);
  assert.equal(await ligne.count(), 0);
});

test('R502 : sur un téléphone, le premier champ d’un bonus ajouté vient en vue, où que soit le bouton dans l’écran', async (t) => {
  const { page } = await ouvrir(t, RACE(), { largeur: 320, hauteur: 568, hasTouch: true });
  await modifier(page);
  const bouton = page.locator('.ed-bonus__ajouter').first();
  const flottants = (await page.locator('.ed-confirmer').boundingBox()).y;
  for (let haut = 80; haut < flottants - 40; haut += 40) {
    await bouton.evaluate((b, y) => scrollBy({ top: b.getBoundingClientRect().top - y, behavior: 'instant' }), haut);
    await bouton.click();
    assert.equal(await champCouvert(page), false, `le bouton était à ${haut} px`);
    await page.locator('.ed-bonus__retirer').click();
  }
});

test('R502 : un don supprimé emporte ses bonus : rien d’autre ne part pour eux', async (t) => {
  const { page } = await ouvrir(t, CLASSE());
  page.on('dialog', (d) => d.accept());
  await modifier(page);
  const don = page.locator(`${PASSIF}:visible`, { has: page.locator('.ed-supprimer') }).last();
  await ajouter(don, { cible: 'sante', valeur: '1' });
  await ajouter(don, { cible: 'chakra', valeur: 'pas un nombre' });
  await don.locator('.ed-supprimer').click();
  const operations = await enregistrer(page);
  assert.deepEqual(operations.map((o) => [o.op, o.entite]), [['supprimer', 'capacite']]);
});

test('R502 : un bonus changé entre-temps par quelqu’un d’autre : la page garde la saisie, suit le reste et le dit ; un second envoi passe', async (t) => {
  const { adresse, ou } = SORTES['un don de race'];
  const { page } = await ouvrir(t, adresse());
  const don = page.locator(ou).first();
  await modifier(page);
  await ajouter(don, { cible: 'initiative', valeur: '1' });
  await enregistrer(page);
  await modifier(page);
  const ligne = don.locator('.ed-bonus__ligne');

  const ailleurs = (await ouvrir(t, adresse())).page;
  await modifier(ailleurs);
  await remplir(ailleurs.locator(ou).first().locator('.ed-bonus__ligne'), { valeur: '3', condition: 'sans_armure' });
  await enregistrer(ailleurs);

  await remplir(ligne, { valeur: '2' });
  await page.locator('.ed-confirmer').click();
  await page.locator('.ed-annonce:visible', { hasText: clair({ cible: 'initiative', valeur: 3, condition: 'sans_armure' }) }).waitFor();
  assert.deepEqual(await saisieDe(ligne), { ...VIDE, cible: 'initiative', valeur: '2', condition: 'sans_armure' });
  const [modification] = await enregistrer(page);
  assert.deepEqual([modification.valeurs, modification.avant], [{ valeur: 2 }, { valeur: 3 }]);
  await modifier(page);
  await ligne.locator('.ed-bonus__retirer').click();
  await enregistrer(page);
});

test('R502 : les frappes et les clics du bloc y restent : ni raccourci du site, ni ouverture du don', async (t) => {
  const { page } = await ouvrir(t, CLASSE());
  await modifier(page);
  const adresse = page.url();
  await page.evaluate(() => {
    globalThis.recus = [];
    for (const type of ['click', 'keydown', 'keyup', 'pointerdown']) document.addEventListener(type, (e) => { if (e.target.closest('.ed-bonus')) globalThis.recus.push(type); });
  });
  const ligne = await ajouter(page.locator(PASSIF).first(), { cible: 'sante' });
  await ligne.locator('[data-colonne="valeur"]').click();
  await page.keyboard.type('/12');
  await ligne.locator('.ed-bonus__retirer').click();
  assert.deepEqual(await page.evaluate(() => globalThis.recus), []);
  assert.equal(page.url(), adresse);
  assert.equal(await page.evaluate(() => document.activeElement.matches('.ed-bonus__ajouter')), true, 'le focus revient au bouton d’ajout');
});

/** Ce qui ne va pas dans les blocs ouverts : ce qui sort de son don ou de l'écran, un texte coupé, une cible trop basse, un champ recouvert. */
const defauts = (page) => page.evaluate(() => {
  const trouves = [];
  const large = document.documentElement;
  if (large.scrollWidth > large.clientWidth) trouves.push(`la page défile de côté : ${large.scrollWidth} px pour ${large.clientWidth}`);
  for (const bloc of document.querySelectorAll('.ed-bonus:has(.ed-bonus__ligne)')) {
    const cadre = bloc.parentElement.getBoundingClientRect();
    for (const el of bloc.querySelectorAll('*')) {
      if (!el.checkVisibility() || el.matches('option')) continue;
      const nom = el.dataset.colonne ?? el.className;
      el.scrollIntoView({ block: 'center' });
      const { left, right, top, width, height } = el.getBoundingClientRect();
      if (left < Math.max(cadre.left, 0) - 1 || right > Math.min(cadre.right, innerWidth) + 1) trouves.push(`${nom} sort de son cadre`);
      if (!el.matches('select, input') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth) trouves.push(`${nom} est coupé`);
      if (!el.matches('select, input, button')) continue;
      if (innerWidth < 768 && height < 44) trouves.push(`${nom} : ${Math.round(height)} px de haut`);
      if (document.elementFromPoint(left + width / 2, top + height / 2) !== el) trouves.push(`${nom} est recouvert`);
    }
  }
  return trouves;
});

for (const [largeur, hauteur] of [[320, 568], [390, 844], [768, 1024], [1280, 800]]) {
  test(`R502 : à ${largeur} px, un bonus complet se voit et se remplit en entier sous chaque sorte de don, même dans le choix le plus serré`, async (t) => {
    for (const adresse of [CLASSE(), RACE()]) {
      const { page } = await ouvrir(t, adresse, { largeur, hauteur, hasTouch: largeur < 768 });
      await modifier(page);
      const dons = Object.values(SORTES).filter((s) => s.adresse() === adresse).map((s) => page.locator(s.ou).first());
      // la carte la plus étroite : une option du choix qui en a le plus
      const lesChoix = page.locator(`.choix:visible:has(${PASSIF})`);
      const choix = await lesChoix.evaluateAll((tous) => tous.map((c) => c.querySelectorAll('article.don').length));
      if (choix.length) dons.push(lesChoix.nth(choix.indexOf(Math.max(...choix))).locator(PASSIF).first());
      for (const don of dons) {
        const ligne = await ajouter(don, { cible: 'portee_armes' });
        // la famille au nom le plus long
        const famille = await ligne.locator('[data-colonne="arme_famille_id"] option').evaluateAll((o) => o.toSorted((a, b) => b.label.length - a.label.length)[0].value);
        await remplir(ligne, { arme_famille_id: famille, valeur: '-10', pas: '+10', niveaux: '10', condition: 'sans_armure' });
      }
      assert.deepEqual(await defauts(page), [], adresse);
    }
  });
}
