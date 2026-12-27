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
/** Les champs du formulaire, vides, et les colonnes envoyées, nulles (R506 à R510). */
const VIDE = { armes: '', zone: '', type_degats_id: '', posture_id: '', pas: '', niveaux: '', mesure: '', condition: '' };
const NULLES = { arme_famille_id: null, arme_genre: null, zone: null, type_degats_id: null, posture_id: null, pas: null, niveaux: null, mesure: null, condition: null };
const entier = (bonus) => ({ ...NULLES, ...bonus });
const clair = (bonus, noms) => texteDuBonus(entier(bonus), noms);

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
    // la valeur s'atteint au clavier, après les limites que la cible propose (R506 à R510)
    for (let i = 0; i < 4 && !(await page.evaluate(() => document.activeElement.dataset.colonne === 'valeur')); i += 1) await page.keyboard.press('Tab');
    await page.keyboard.type('+5');
    assert.equal(await ligne.locator('legend').innerText(), clair({ cible: 'armure_am', valeur: 5 }));
    const [creation, ...autres] = await enregistrer(page, () => page.keyboard.press('Control+s'));
    assert.deepEqual(autres, []);
    const { [colonne]: id, ...valeurs } = creation.valeurs;
    assert.ok(id, JSON.stringify(creation));
    assert.deepEqual([creation.op, creation.entite, valeurs], ['creer', 'don_bonus', { cible: 'armure_am', valeur: 5 }]);
    await relire();

    // après un rechargement, il est là ; changé, il part entier, avec ce qu'il valait
    await page.reload();
    await modifier(page);
    assert.deepEqual(await saisieDe(ligne), { ...VIDE, cible: 'armure_am', valeur: '5' });
    await remplir(ligne, { valeur: '7', pas: '1', niveaux: '5' });
    const relacher = await retenirLEtat(page);
    const [modification] = await enregistrer(page);
    assert.deepEqual([modification.op, modification.valeurs, modification.avant],
      ['modifier', entier({ cible: 'armure_am', valeur: 7, pas: 1, niveaux: 5 }), entier({ cible: 'armure_am', valeur: 5 })]);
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
  assert.deepEqual([modification.valeurs, modification.avant], [2, 3].map((valeur) => entier({ cible: 'initiative', valeur, condition: 'sans_armure' })));
  await modifier(page);
  await ligne.locator('.ed-bonus__retirer').click();
  await enregistrer(page);
});

test('R502 : un bonus arrivé ou retiré ailleurs se voit dès que la page d’une classe repasse en modification', async (t) => {
  const { page } = await ouvrir(t, CLASSE());
  const don = page.locator(`${PASSIF}:visible`).nth(1);
  const lignes = don.locator('.ed-bonus__ligne');
  await modifier(page);
  const depart = await lignes.count();
  await page.locator('.ed-crayon').click();

  const ailleurs = (await ouvrir(t, CLASSE())).page;
  const chezLui = ailleurs.locator(`${PASSIF}:visible`).nth(1);
  await modifier(ailleurs);
  await ajouter(chezLui, { cible: 'vitesse_nage', valeur: '-3' });
  await enregistrer(ailleurs);
  await modifier(page);
  await lignes.nth(depart).waitFor();

  await page.locator('.ed-crayon').click();
  await modifier(ailleurs);
  await chezLui.locator('.ed-bonus__retirer').last().click();
  await enregistrer(ailleurs);
  await modifier(page);
  assert.equal(await lignes.count(), depart);
});

// chaque page a son propre branchement du refus (classes.mjs, races.mjs)
for (const [page_, sorte, lequel] of [['d’une classe', 'un don de classe', (p) => p.locator(`${PASSIF}:visible`).nth(2)], ['d’une race', 'un don de race', (p) => p.locator('article.race-don').first()]]) {
  test(`R502 : page ${page_} : un bonus retiré ailleurs pendant qu’on le change : le don est nommé, la saisie reste, et un second envoi le remet`, async (t) => {
    const { adresse } = SORTES[sorte];
    const { page } = await ouvrir(t, adresse());
    const don = lequel(page);
    await modifier(page);
    await ajouter(don, { cible: 'vitesse_sol', valeur: '1' });
    await enregistrer(page);
    await modifier(page);
    const ligne = don.locator('.ed-bonus__ligne').last();
    await ligne.waitFor();

    const ailleurs = (await ouvrir(t, adresse())).page;
    await modifier(ailleurs);
    await lequel(ailleurs).locator('.ed-bonus__retirer').last().click();
    await enregistrer(ailleurs);

    await remplir(ligne, { valeur: '4' });
    await page.locator('.ed-confirmer').click();
    const annonce = page.locator('.ed-annonce:visible', { hasText: /« [^»]+ »/ });
    await annonce.waitFor();
    assert.doesNotMatch(await annonce.innerText(), /[{}]|operations\[/);
    assert.equal((await saisieDe(ligne)).valeur, '4');
    const [remis] = await enregistrer(page);
    assert.deepEqual([remis.op, remis.valeurs.cible, remis.valeurs.valeur], ['creer', 'vitesse_sol', 4]);
    await modifier(page);
    await ligne.locator('.ed-bonus__retirer').click();
    await enregistrer(page);
  });
}

test('R502 : sur un téléphone, « Retirer » laisse la ligne en vue et lève la marque d’un refus', async (t) => {
  const { page } = await ouvrir(t, RACE(), { largeur: 320, hauteur: 568, hasTouch: true });
  await modifier(page);
  const don = page.locator('article.race-don').nth(1);
  await ajouter(don, { cible: 'armure_ap', valeur: '1', pas: '1', niveaux: '5', condition: 'sans_armure' });
  await enregistrer(page);
  await modifier(page);
  await don.locator('.ed-bonus__ligne').first().waitFor();
  const ligne = don.locator('.ed-bonus__ligne').nth(await don.locator('.ed-bonus__ligne').count() - 1);
  await ajouter(don, { cible: 'armure_ap', valeur: '2', condition: 'sans_armure' });
  // Safari n'ancre pas le défilement : sans cela, Chromium garderait le bouton en place tout seul
  await page.evaluate(() => { document.documentElement.style.overflowAnchor = 'none'; });
  await page.locator('.ed-confirmer').click();
  await don.locator('[aria-invalid]').first().waitFor();

  const retirer = ligne.locator('.ed-bonus__retirer');
  await retirer.evaluate((b) => scrollBy({ top: b.getBoundingClientRect().top - 90, behavior: 'instant' }));
  await retirer.click();
  assert.equal(await page.locator('[aria-invalid]').count(), 0);
  const { y, height } = await retirer.boundingBox();
  assert.ok(y >= 0 && y + height <= 568, `« Retirer » est à ${y} px`);
});

test('R502 : revenir vite en modification après un enregistrement ne double aucun outil et n’efface aucun champ', async (t) => {
  const { page, erreurs } = await ouvrir(t, CLASSE());
  page.on('dialog', (d) => d.accept());
  await modifier(page);
  const parti = page.locator(`${PASSIF}:visible`, { has: page.locator('.ed-supprimer') }).last();
  const idParti = await parti.getAttribute('id');
  await parti.locator('.ed-supprimer').click();
  const relacher = await retenirLEtat(page);
  await enregistrer(page); // un don supprimé : la page se redessinera avec l'état neuf
  const crayon = page.locator('.ed-crayon');
  for (let clic = 0; clic < 3; clic += 1) await crayon.click();
  await page.locator(`${PASSIF} .don__nom .ed-saisie`).first().waitFor({ state: 'attached' });
  relacher();
  await page.locator('.ed-bonus').first().waitFor({ state: 'attached' });
  await page.waitForLoadState('networkidle');
  // le don supprimé reste dessiné jusqu'à la sortie, sans rien à modifier
  const parDon = await page.locator(`article.don[id^="don-"]:not([id="${idParti}"])`).evaluateAll((dons) => dons.map((d) => [
    d.querySelectorAll('.ed-outils-classe').length, d.querySelectorAll('.don__nom .ed-saisie').length]));
  assert.ok(parDon.some(([outils]) => outils === 1), JSON.stringify(parDon));
  assert.deepEqual(parDon.filter(([outils, champs]) => outils > 1 || champs !== 1), []);
  // à la sortie, la page se redessine avec la disposition relue
  page.on('dialog', (d) => d.accept());
  await page.locator('.ed-crayon').click();
  await page.locator(`[id="${idParti}"]`).waitFor({ state: 'detached' });
  assert.deepEqual(erreurs, []);
});

test('R502 : l’état d’une race illisible se dit, sans erreur dans la page', async (t) => {
  const { page, erreurs } = await ouvrir(t, RACE());
  await page.route(/\/api\/edition\/race\/$/, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ erreur: 'panne d’essai' }) }));
  await page.locator('.ed-crayon').click();
  await page.locator('.ed-annonce:visible', { hasText: 'panne d’essai' }).waitFor();
  assert.deepEqual(erreurs.filter((e) => /exception|uncaught/i.test(String(e))), []);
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

/** La page construite dont un choix réunit le plus de dons : un « ou » de plus par don, jusqu'à ce qu'aucune n'en ait autant. */
function pageDuPlusGrandChoix() {
  const avec = (n) => pagesConstruites(new RegExp(`class="choix__options">(?:(?:(?!class="choix__options")[^])*?class="choix__ou"){${n}}`));
  let n = 1;
  while (avec(n + 1).length) n += 1;
  return avec(n)[0];
}

/** La valeur et le libellé de l'option au libellé le plus long d'un choix de la ligne. */
const lePlusLong = (ligne, colonne) => ligne.locator(`[data-colonne="${colonne}"] option`)
  .evaluateAll((o) => o.filter((x) => x.value && !x.disabled).map((x) => ({ valeur: x.value, libelle: x.label })).toSorted((a, b) => b.libelle.length - a.libelle.length)[0]);
/** Les champs qu'une ligne montre, dans l'ordre de la page. */
const montres = (ligne) => ligne.locator('[data-colonne]:visible').evaluateAll((champs) => champs.map((c) => c.dataset.colonne));

/** Un bonus de chaque sorte de champ venue avec R506 à R510 : la cible, la saisie, ce qui part, et les noms que sa phrase écrit (lus dans les choix). */
const NEUFS = {
  'un genre d’armes': { cible: 'degats_armes', saisie: { armes: 'genre:contact', valeur: '8' }, envoi: { arme_genre: 'contact', valeur: 8 } },
  'la famille choisie sur la fiche': { cible: 'portee_armes', saisie: { armes: 'genre:choisie', valeur: '2' }, envoi: { arme_genre: 'choisie', valeur: 2 } },
  'un endroit du corps': { cible: 'armure_ap', saisie: { zone: 'jambes', valeur: '2' }, envoi: { zone: 'jambes', valeur: 2 } },
  'un type de dégâts': { cible: 'degats_subis', nomme: ['type_degats_id', 'type'], saisie: { valeur: '-6' }, envoi: { valeur: -6 } },
  'une posture': { cible: 'initiative', nomme: ['posture_id', 'posture'], saisie: { valeur: '3' }, envoi: { valeur: 3 } },
  'une progression à la santé perdue': {
    cible: 'degats_sorts', saisie: { valeur: '0', pas: '1', niveaux: '10', mesure: 'sante_perdue' }, envoi: { valeur: 0, pas: 1, niveaux: 10, mesure: 'sante_perdue' },
  },
};

for (const [quoi, { cible, nomme, saisie, envoi }] of Object.entries(NEUFS)) {
  test(`R506 à R510 : ${quoi} : le champ se montre, part avec « Enregistrer » et se retrouve ; caché par une autre cible, il n’est pas envoyé`, async (t) => {
    const { page, erreurs } = await ouvrir(t, CLASSE());
    await modifier(page);
    const don = page.locator(PASSIF).first();
    const ligne = await ajouter(don, { cible });
    const noms = {};
    const attendu = { ...envoi };
    const tape = { ...saisie };
    if (nomme) {
      const [colonne, nom] = nomme;
      const { valeur, libelle } = await lePlusLong(ligne, colonne);
      [noms[nom], attendu[colonne], tape[colonne]] = [libelle, valeur, valeur];
    }
    await remplir(ligne, tape);
    assert.equal(await ligne.locator('legend').innerText(), clair({ cible, ...attendu }, noms));
    const [creation] = await enregistrer(page);
    const { capacite_id: id, ...valeurs } = creation.valeurs;
    assert.ok(id);
    assert.deepEqual(valeurs, { cible, ...attendu });

    await page.reload();
    await modifier(page);
    const relue = don.locator('.ed-bonus__ligne').last();
    const retrouve = await saisieDe(relue);
    for (const [colonne, valeur] of Object.entries(tape)) assert.equal(retrouve[colonne], colonne === 'valeur' ? String(Number(valeur)) : valeur, colonne);
    // une cible qui n'a ni armes, ni endroit, ni type, ni posture : ses seuls champs se montrent, et le reste part vide
    await remplir(relue, { cible: 'sante', valeur: '1' });
    await remplir(relue, { pas: '', niveaux: '' });
    assert.deepEqual((await montres(relue)).filter((c) => ['armes', 'zone', 'type_degats_id', 'posture_id'].includes(c)), []);
    const [modification] = await enregistrer(page);
    assert.deepEqual(modification.valeurs, entier({ cible: 'sante', valeur: 1 }));
    assert.deepEqual(erreurs, []);
    // le don repart sans bonus pour le test suivant
    await modifier(page);
    await relue.locator('.ed-bonus__retirer').click();
    await enregistrer(page);
  });
}

for (const [largeur, hauteur] of [[320, 568], [390, 844], [768, 1024], [1280, 800]]) {
  test(`R502 : à ${largeur} px, un bonus complet se voit et se remplit en entier sous chaque sorte de don, même dans le choix le plus serré`, async (t) => {
    for (const adresse of new Set([CLASSE(), RACE(), pageDuPlusGrandChoix()])) {
      const { page } = await ouvrir(t, adresse, { largeur, hauteur, hasTouch: largeur < 768 });
      await modifier(page);
      const dons = Object.values(SORTES).filter((s) => s.adresse() === adresse).map((s) => page.locator(s.ou).first());
      // la carte la plus étroite : une option du choix qui en a le plus
      const lesChoix = page.locator(`.choix:visible:has(${PASSIF})`);
      const choix = await lesChoix.evaluateAll((tous) => tous.map((c) => c.querySelectorAll('article.don').length));
      if (choix.length) dons.push(lesChoix.nth(choix.indexOf(Math.max(...choix))).locator(PASSIF).first());
      assert.ok(dons.length, adresse);
      for (const don of dons) {
        // un bonus de chaque sorte de champ, chaque choix sur son option au libellé le plus long
        for (const cible of ['degats_armes', 'armure_ap', 'degats_subis']) {
          const ligne = await ajouter(don, { cible, valeur: '-10', pas: '+10', niveaux: '10' });
          for (const colonne of (await montres(ligne)).filter((c) => !['cible', 'valeur', 'pas', 'niveaux'].includes(c))) {
            await remplir(ligne, { [colonne]: (await lePlusLong(ligne, colonne)).valeur });
          }
        }
      }
      assert.deepEqual(await defauts(page), [], adresse);
    }
  });
}
