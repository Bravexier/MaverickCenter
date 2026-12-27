// La fiche de personnage dans un vrai navigateur (aide-navigateur.mjs) : ce que les tests au faux DOM ne peuvent pas voir, du premier clic à la fiche rouverte.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : on compare la page à elle-même, avant et après un geste.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { REPONSES_SEULES } from '../../src/lib/dieux-seuls.mjs';
import { ouvrirLeSite } from './aide-navigateur.mjs';

const TELEPHONE = { largeur: 360, hauteur: 740, isMobile: true, hasTouch: true };
const NOM = '[data-champ="nom"]';

let site;
before(async () => { site = await ouvrirLeSite(); });
after(() => site?.fermer());

/** Une fiche de joueur vierge, ses règles chargées. */
async function ficheVierge(t, options) {
  const o = await site.page(t, options);
  await o.page.goto('/fiche/?nouvelle=joueur');
  await o.page.locator('#fiche-enregistrer:enabled').waitFor();
  await o.page.locator('#races button').first().waitFor({ state: 'attached' });
  return o;
}

/** Ouvre un menu de la fiche et clique son n-ième choix, à la souris ; rend le nom cliqué. */
async function choisir(page, menu, n = 0) {
  await page.locator(`#${menu} > summary`).click();
  const choix = page.locator(`#${menu} button[aria-pressed]:visible`).nth(n);
  const nom = (await choix.innerText()).trim();
  await choix.click();
  return nom;
}

/** Un personnage nommé, avec sa race, sa magie innée et sa classe ; rend les trois noms choisis. */
async function remplir(page, nom) {
  await page.locator(NOM).fill(nom);
  return [await choisir(page, 'choix-race'), await choisir(page, 'choix-magie-innee', 1), await choisir(page, 'choix-classe-1')];
}

async function enregistrer(page) {
  await page.locator('#fiche-enregistrer').click();
  await page.waitForURL(/[?&]id=/);
}

for (const [ecran, options] of [['un ordinateur', { largeur: 1280 }], ['une tablette', { largeur: 768, hauteur: 1024, hasTouch: true }], ['un téléphone', TELEPHONE]]) {
  test(`la fiche s’ouvre sans erreur sur ${ecran} ; chacun de ses onglets montre son seul panneau, sans que la page défile de côté`, async (t) => {
    const { page, erreurs } = await ficheVierge(t, options);
    const onglets = await page.locator('nav[data-onglets] a[href^="#zone-"]').evaluateAll((l) => l.map((a) => a.hash));
    assert.ok(onglets.length > 1, 'les onglets de la fiche');
    for (const cible of onglets) {
      await page.locator(`a[href="${cible}"]`).click();
      assert.deepEqual(await page.locator('.fiche-panneau:visible').evaluateAll((l) => l.map((z) => `#${z.id}`)), [cible]);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `${cible} déborde de l’écran`);
    }
    assert.deepEqual(erreurs, []);
  });
}

test('créer un personnage à la souris : le bandeau suit chaque choix ; enregistrée puis rouverte, la fiche est la même, et la liste la montre', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  const bandeau = page.locator('#zone-bandeau');
  const jauges = await page.locator('#attributs-barres').innerText();
  const choisis = await remplir(page, 'Essai du navigateur');
  for (const nom of ['Essai du navigateur', ...choisis]) assert.ok((await bandeau.innerText()).includes(nom), `${nom} dans le bandeau`);
  assert.notEqual(await page.locator('#attributs-barres').innerText(), jauges, 'les attributs sont recalculés');
  await enregistrer(page);
  const avant = await bandeau.innerText();
  await page.reload();
  await page.waitForFunction((champ) => document.querySelector(champ).value !== '', NOM);
  assert.equal(await bandeau.innerText(), avant);
  await page.locator('#fiche-retour').click();
  await page.waitForURL(/\/personnages\/$/);
  await page.getByText('Essai du navigateur').first().waitFor();
  assert.deepEqual(erreurs, []);
});

test('le métier se choisit au clavier sur un téléphone : la liste tient dans l’écran, Échap ne change rien, Entrée choisit et rend le focus', async (t) => {
  const { page, erreurs } = await ficheVierge(t, TELEPHONE);
  const metier = page.locator('#metiers');
  const bouton = page.locator(':has(> #metiers) > [aria-haspopup="listbox"]');
  const liste = page.locator('[role="listbox"]:visible');
  const aLeFocus = () => bouton.evaluate((b) => b === document.activeElement);
  await bouton.focus();
  await page.keyboard.press('Enter');
  const cadre = await liste.boundingBox();
  assert.ok(cadre.x >= 0 && cadre.y >= 0 && cadre.x + cadre.width <= TELEPHONE.largeur && cadre.y + cadre.height <= TELEPHONE.hauteur, `la liste sort de l’écran : ${JSON.stringify(cadre)}`);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  assert.deepEqual([await liste.count(), await metier.inputValue(), await aLeFocus()], [0, '', true]);
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  const vise = await page.evaluate(() => document.activeElement.textContent.trim());
  await page.keyboard.press('Enter');
  assert.notEqual(await metier.inputValue(), '');
  assert.deepEqual([await liste.count(), (await bouton.innerText()).trim(), await aLeFocus()], [0, vise, true]);
  assert.deepEqual(erreurs, []);
});

test('le classeur téléchargé, importé dans une fiche vierge, rend le même personnage', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  await remplir(page, 'Essai du classeur');
  await enregistrer(page);
  await page.locator('#fiche-telecharger-choix').click();
  const [fichier] = await Promise.all([page.waitForEvent('download'), page.locator('#fiche-telecharger').click()]);
  const autre = await ficheVierge(t);
  await autre.page.locator('#fiche-importer-choix').click();
  const [choix] = await Promise.all([autre.page.waitForEvent('filechooser'), autre.page.locator('#importer-choix .fiche-bouton-fichier').click()]);
  await choix.setFiles(await fichier.path());
  await autre.page.waitForFunction((champ) => document.querySelector(champ).value !== '', NOM);
  assert.equal(await autre.page.locator('#zone-bandeau').innerText(), await page.locator('#zone-bandeau').innerText());
  assert.deepEqual([...erreurs, ...autre.erreurs], []);
});

test('R474 : le cadre des notes grandit avec le texte, sans ascenseur ; enregistrées puis rouvertes, elles tiennent encore dans leur cadre', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  await remplir(page, 'Notes longues');
  const notes = page.locator('[data-champ="notes"]');
  const mesure = () => notes.evaluate((e) => ({ haut: e.offsetHeight, reste: e.scrollHeight - e.clientHeight }));
  const texte = Array.from({ length: 60 }, (_, i) => `ligne ${i + 1}`).join('\n');
  await page.locator('a[href="#zone-notes"]').click();
  const vide = await mesure();
  await notes.fill(texte);
  const plein = await mesure();
  assert.ok(plein.haut > vide.haut, `${vide.haut} px vide, ${plein.haut} px rempli`);
  assert.ok(plein.reste <= 1, `${plein.reste} px de texte caché`);
  await enregistrer(page);
  await page.goto(`${page.url().split('#')[0]}#etape-notes`);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('[data-champ="notes"]').value !== '');
  assert.equal(await notes.isVisible(), true, 'l’ancre d’un bloc de l’onglet « Notes » l’ouvre');
  assert.equal(await notes.inputValue(), texte);
  assert.ok((await mesure()).reste <= 1);
  assert.deepEqual(erreurs, []);
});

test('chaque curseur de la fiche annonce la saisie au clic droit dans son infobulle ; le clic droit ouvre bien la case', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  await remplir(page, 'Essai des curseurs');
  // l'infobulle d'un curseur est la sienne, ou celle de sa ligne (la solidité) : la plus proche, comme components/Infobulles.astro
  const curseurs = await page.locator('#fiche input[type="range"]:enabled').evaluateAll((l) => l.filter((c) => !c.closest('[hidden]'))
    .map((c) => ({ nom: c.getAttribute('aria-label') ?? c.id, bulle: c.closest('[data-infobulle]')?.dataset.infobulle ?? '' })));
  assert.ok(curseurs.length > 1, 'les curseurs de la fiche');
  assert.deepEqual(curseurs.filter((c) => !/clic droit/i.test(c.bulle)).map((c) => c.nom), []);
  await page.locator('a[href="#zone-jeu"]').click();
  const curseur = page.locator('#fiche input.curseur[type="range"]:enabled:visible').first();
  await curseur.hover();
  await page.locator('#bulle-du-titre:visible').filter({ hasText: /clic droit/i }).waitFor();
  await curseur.click({ button: 'right' });
  await page.locator('.curseur-saisie:focus').waitFor();
  assert.deepEqual(erreurs, []);
});

test('quitter une fiche modifiée demande confirmation ; une fois enregistrée, non', async (t) => {
  const { page } = await ficheVierge(t);
  const demandes = [];
  page.on('dialog', async (d) => { demandes.push(d.type()); await d.dismiss(); });
  await page.locator(NOM).fill('Essai du départ');
  const demande = page.waitForEvent('dialog');
  await page.locator('#fiche-retour').click({ noWaitAfter: true });
  await demande;
  assert.deepEqual([demandes, await page.locator(NOM).inputValue()], [['beforeunload'], 'Essai du départ']);
  await enregistrer(page);
  await page.locator('#fiche-retour').click();
  await page.waitForURL(/\/personnages\/$/);
  assert.equal(demandes.length, 1);
});

test('sans réseau, Enregistrer garde la saisie et le dit ; le réseau revenu, la fiche s’enregistre', async (t) => {
  const { page, contexte } = await ficheVierge(t);
  await page.locator(NOM).fill('Essai sans réseau');
  await contexte.setOffline(true);
  await page.locator('#fiche-enregistrer').click();
  await page.locator('#fiche-message[data-ton="erreur"]').waitFor();
  assert.ok(await page.locator('#fiche-indisponible').isVisible());
  assert.equal(await page.locator(NOM).inputValue(), 'Essai sans réseau');
  await contexte.setOffline(false);
  await enregistrer(page);
  await page.reload();
  await page.waitForFunction((champ) => document.querySelector(champ).value === 'Essai sans réseau', NOM);
});

test('R478 : « + » ajoute un dieu, « ✕ » le retire ; une réponse seule, parcourue au clavier, n’efface rien une fois dépassée ; choisie, elle reste seule', async (t) => {
  const { page, erreurs } = await ficheVierge(t, TELEPHONE);
  await remplir(page, 'Essai des dieux');
  const listes = page.locator('#dieux-choisis select:visible');
  const plus = page.locator('#dieux-choisis button[aria-label="Ajouter un dieu"]:visible');
  const choisis = () => listes.evaluateAll((l) => l.map((s) => s.value));
  const options = await listes.first().locator('option').evaluateAll((l) => l.map((o) => o.value).filter(Boolean));
  const [a, b] = options.filter((v) => !REPONSES_SEULES.includes(v));
  const [seule] = REPONSES_SEULES;
  await page.locator('a[href="#zone-identite"]').click();
  assert.equal(await plus.count(), 0, 'pas de « + » sans dieu choisi');
  await listes.first().selectOption(a);
  await plus.focus();
  await page.keyboard.press('Enter');
  assert.equal(await listes.nth(1).evaluate((e) => e === document.activeElement), true, 'la liste ajoutée a le focus');
  assert.equal(await listes.nth(1).locator(`option[value="${a}"]`).count(), 0, 'pas deux fois le même dieu');
  await listes.nth(1).selectOption(b);
  assert.deepEqual(await choisis(), [a, b]);
  await listes.nth(1).selectOption(seule);
  assert.deepEqual(await choisis(), [seule]);
  await listes.first().selectOption(b);   // le focus n'a pas quitté la ligne : la liste d'avant revient
  assert.deepEqual(await choisis(), [a, b]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'déborde de l’écran');
  await enregistrer(page);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#dieux-choisis select').length === 2);
  await page.locator('a[href="#zone-identite"]').click();
  assert.deepEqual(await choisis(), [a, b]);
  await page.locator('#dieux-choisis button[aria-label^="Retirer"]:visible').first().click();
  assert.deepEqual(await choisis(), [b]);
  await listes.first().selectOption(seule);
  await page.locator(NOM).focus();
  assert.deepEqual([await choisis(), await plus.count()], [[seule], 0]);
  assert.deepEqual(erreurs, []);
});

// ------------------------------------------------------------------ la biographie (R479)
const ZONE = '#bio-zone';
/** Le site sert le thème sombre (layouts/Base.astro) ; le clair, celui de ses jetons, se pose ici comme le ferait un choix de thème. */
const enThemeClair = (page) => page.addInitScript(() => document.addEventListener('readystatechange', () => { document.documentElement.dataset.theme = 'light'; }));
const IMAGE = fileURLToPath(new URL('../../public/logo.webp', import.meta.url));
const structure = (page) => page.locator(ZONE).evaluate((z) => [...z.children].filter((e) => e.textContent.trim() || e.matches('figure, hr'))
  .map((e) => [e.localName, e.textContent.trim(), [...e.querySelectorAll('b, i, u, li')].map((x) => `${x.localName}:${x.textContent}`), e.dataset.position ?? '', e.dataset.taille ?? '']));
const jauge = async (page) => {
  await page.waitForTimeout(400);
  return Number(/(\d+) %/.exec(await page.locator('#bio-jauge').innerText())[1]);
};
const imageChargee = (page) => page.locator(`${ZONE} figure img`).evaluate((i) => i.decode().then(() => i.naturalWidth > 0));

/** Un titre, un paragraphe à mots en gras et en italique, deux puces et une image, saisis comme à la main. */
async function ecrireUneBiographie(page) {
  await page.locator(ZONE).click();
  await page.locator('#bio-outils [data-bio="titre1"]').click();
  await page.keyboard.type('Les origines');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Né au ');
  await page.keyboard.press('Control+b');
  await page.keyboard.type('nord');
  await page.keyboard.press('Control+b');
  await page.keyboard.type(', parti à l’');
  await page.locator('#bio-outils [data-bio="italique"]').click();
  await page.keyboard.type('aube');
  await page.locator('#bio-outils [data-bio="italique"]').click();
  await page.keyboard.press('Enter');
  await page.locator('#bio-outils [data-bio="puces"]').click();
  await page.keyboard.type('une dette');
  await page.keyboard.press('Enter');
  await page.keyboard.type('un serment');
  await page.locator('#bio-fichier').setInputFiles(IMAGE);
  const boite = page.locator('#bio-image-dialogue');
  await boite.waitFor();
  assert.equal(await boite.locator('button[value="ok"]').isDisabled(), true, 'R446 : artiste ou IA, sans valeur par défaut');
  await boite.locator('label', { hasText: 'Un artiste' }).click();
  await boite.locator('button[value="ok"]').click();
  await page.locator(`${ZONE} figure`).waitFor();
}

test('R479 : la biographie saisie avec sa mise en forme et une image est rendue au rechargement ; la jauge est la même sur téléphone et sur ordinateur, dans les deux thèmes', async (t) => {
  const { page, erreurs, contexte } = await ficheVierge(t);
  await remplir(page, 'Essai de biographie');
  await ecrireUneBiographie(page);
  await page.locator(`${ZONE} figure`).click();
  await page.locator('#bio-image-outils [data-position="gauche"]').click();
  await page.locator('#bio-image-outils [data-taille="petite"]').click();
  const saisie = await structure(page);
  assert.deepEqual(saisie.map(([e]) => e), ['h4', 'p', 'ul', 'figure']);
  assert.deepEqual(saisie[1][2], ['b:nord', 'i:aube']);
  assert.deepEqual(saisie[2][2], ['li:une dette', 'li:un serment']);
  const pourcent = await jauge(page);
  assert.ok(pourcent > 0 && pourcent <= 100, `${pourcent} %`);
  const depots = [];
  page.on('request', (r) => { if (r.method() === 'PUT' && r.url().endsWith('/biographie/')) depots.push(r.url()); });
  await enregistrer(page);
  await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  assert.equal(depots.length, 1, 'fiche neuve : la fiche, puis son image, puis la biographie');
  // une saisie de plus ne redépose pas l'image enregistrée
  await page.locator(NOM).fill('Essai de biographie, bis');
  await page.locator('#fiche-enregistrer').click();
  await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  assert.equal(depots.length, 1);
  const adresse = page.url();
  await page.reload();
  await page.locator(`${ZONE} figure`).waitFor();
  assert.deepEqual(await structure(page), saisie);
  assert.equal(await imageChargee(page), true);
  assert.equal(await jauge(page), pourcent);
  for (const { theme, ...options } of [TELEPHONE, { theme: 'light' }, { ...TELEPHONE, theme: 'light' }]) {
    const autre = await site.page(t, { ...options });
    if (theme) await enThemeClair(autre.page);
    await autre.contexte.addCookies(await contexte.cookies());
    await autre.page.goto(adresse);
    await autre.page.locator(`${ZONE} figure`).waitFor();
    await imageChargee(autre.page);
    assert.equal(await autre.page.locator('html').getAttribute('data-theme'), theme ?? 'dark');
    assert.equal(await jauge(autre.page), pourcent, JSON.stringify([theme, options]));
    assert.equal(await autre.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'déborde de l’écran');
    assert.deepEqual(autre.erreurs, []);
  }
  await page.emulateMedia({ media: 'print' });
  assert.deepEqual([await page.locator('#bio-outils').isVisible(), await page.locator(ZONE).isVisible()], [false, true]);
  assert.deepEqual(erreurs, []);
});

test('R479 : une biographie de plus d’une page ne part pas, reste à l’écran, et le reste de la fiche s’enregistre', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  await remplir(page, 'Essai trop long');
  await page.locator(ZONE).click();
  await page.keyboard.type('Avant.');
  await enregistrer(page);
  await page.locator(ZONE).click();
  for (let i = 0; i < 70; i += 1) {
    await page.keyboard.press('Enter');
    await page.keyboard.type('x');
  }
  assert.ok(await jauge(page) > 100);
  await page.locator(NOM).fill('Essai trop long, renommé');
  await page.locator('#fiche-enregistrer').click();
  await page.locator('#fiche-message[data-ton="erreur"]').waitFor();
  assert.ok((await page.locator('#fiche-message').innerText()).includes('biographie'));
  assert.equal((await structure(page)).length, 71, 'la saisie reste à l’écran');
  assert.equal(await page.locator('#fiche-enregistrer').isEnabled(), true, 'la biographie reste à enregistrer');
  page.on('dialog', (d) => d.accept());
  await page.reload();
  await page.waitForFunction((champ) => document.querySelector(champ).value === 'Essai trop long, renommé', NOM);
  assert.equal(await page.locator(ZONE).innerText().then((x) => x.trim()), 'Avant.');
  assert.deepEqual(erreurs, []);
});

test('R479 : un collage depuis Google Docs ou Word garde titres, gras, italique et listes, et rien d’autre', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  const dehors = [];
  page.on('request', (r) => { if (!r.url().startsWith(site.adresse)) dehors.push(r.url()); });
  const html = `<html><body><b style="font-weight:normal" id="docs-internal-guid-1">
    <h1><span style="font-family:Arial;color:#ff0000;font-weight:400">Titre collé</span></h1>
    <p><span style="font-weight:700">gras</span><span> et </span><span style="font-style:italic">penché</span> <a href="https://exemple.invalid">lien</a></p>
    <ul><li><p><span>premier</span></p></li><li><p><span>second</span></p></li></ul></b>
    <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span> </span></span>numéro de Word</p>
    <p><img src="https://exemple.invalid/image.png" onerror="window.pirate = true"><script>window.pirate = true</script></p>
    <table><tr><td onclick="window.pirate = true">case</td></tr></table></body></html>`;
  await page.locator(ZONE).click();
  await page.locator(ZONE).evaluate((z, source) => {
    const presse = new DataTransfer();
    presse.setData('text/html', source);
    z.dispatchEvent(new ClipboardEvent('paste', { clipboardData: presse, bubbles: true, cancelable: true }));
  }, html);
  assert.deepEqual((await structure(page)).map(([e, texte, marques]) => [e, texte, marques]), [
    ['h4', 'Titre collé', []],
    ['p', 'gras et penché lien', ['b:gras', 'i:penché']],
    ['ul', 'premiersecond', ['li:premier', 'li:second']],
    ['ol', 'numéro de Word', ['li:numéro de Word']],
    ['p', 'case', []],
  ]);
  const restes = await page.locator(ZONE).evaluate((z) => [z.querySelectorAll('img, a, script, table, [style], [onclick]').length, Boolean(window.pirate)]);
  assert.deepEqual(restes, [0, false]);
  assert.deepEqual(dehors, []);
  assert.deepEqual(erreurs, []);
});

test('R479, R355 : un prétiré montre sa biographie et ses images en lecture seule, et sa copie les emporte', async (t) => {
  const maitre = await site.page(t, { niveau: 'createur' });
  await maitre.page.goto('/fiche/');
  await maitre.page.locator('#races button').first().waitFor({ state: 'attached' });
  await remplir(maitre.page, 'Prétiré biographe');
  await ecrireUneBiographie(maitre.page);
  await enregistrer(maitre.page);
  await maitre.page.locator('#fiche-message[data-ton="ok"]').waitFor();
  const attendue = await structure(maitre.page);
  const { page, erreurs } = await site.page(t);
  await enThemeClair(page);
  await page.goto(maitre.page.url());
  await page.locator(`${ZONE} figure`).waitFor();
  assert.deepEqual([await page.locator(ZONE).getAttribute('contenteditable'), await page.locator('#bio-outils').isVisible()], ['false', false]);
  assert.deepEqual(await structure(page), attendue);
  assert.equal(await imageChargee(page), true);
  await page.locator('#fiche-copier').click();
  await page.waitForURL((u) => u.search !== new URL(maitre.page.url()).search);
  await page.locator(`${ZONE}[contenteditable="true"] figure`).waitFor();
  assert.deepEqual(await structure(page), attendue);
  assert.equal(await imageChargee(page), true);
  assert.deepEqual([...erreurs, ...maitre.erreurs], []);
});

test('R479 : un classeur importé en mise à jour garde la biographie ; une fiche changée ailleurs ne fait pas perdre la saisie', async (t) => {
  const { page, contexte, erreurs } = await ficheVierge(t, { niveau: 'joueur' });
  await remplir(page, 'Essai de conflit');
  await page.locator(ZONE).click();
  await page.keyboard.type('Récit gardé.');
  await enregistrer(page);
  await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  await page.locator('#fiche-telecharger-choix').click();
  const [fichier] = await Promise.all([page.waitForEvent('download'), page.locator('#fiche-telecharger').click()]);
  await page.locator('#fiche-importer-choix').click();
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#importer-choix .fiche-bouton-fichier').click()]);
  await choix.setFiles(await fichier.path());
  await page.locator('#import-cible-maj').click();
  await page.locator('#fiche-message[data-ton="attente"]').waitFor();
  assert.equal((await page.locator(ZONE).innerText()).trim(), 'Récit gardé.');
  await page.locator('#fiche-enregistrer').click();
  await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  // une autre session enregistre, puis celle-ci : 409, et la saisie reste après « Recharger la fiche »
  const autre = await contexte.newPage();
  await autre.goto(page.url());
  await autre.waitForFunction((champ) => document.querySelector(champ).value !== '', NOM);
  await autre.locator(NOM).fill('Essai de conflit, ailleurs');
  await autre.locator('#fiche-enregistrer').click();
  await autre.locator('#fiche-message[data-ton="ok"]').waitFor();
  await page.locator(ZONE).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Suite saisie.');
  await page.locator('#fiche-enregistrer').click();
  await page.getByRole('button', { name: 'Recharger la fiche' }).click();
  assert.equal(await page.locator(NOM).inputValue(), 'Essai de conflit, ailleurs');
  assert.equal((await page.locator(ZONE).innerText()).trim(), 'Récit gardé. Suite saisie.');
  await page.locator('#fiche-enregistrer').click();
  await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  await page.reload();
  await page.waitForFunction((zone) => document.querySelector(zone).textContent.includes('Suite saisie.'), ZONE);
  // le 409 lui-même est signalé par le navigateur en console
  assert.deepEqual(erreurs.filter((e) => !e.includes('409')), []);
});

test('R479, R449 : une image revenue par Ctrl+Z est redéposée ; supprimée de la galerie, ou que la page n’a plus, elle est retirée en le disant', async (t) => {
  const { page, contexte } = await ficheVierge(t, { niveau: 'joueur' });
  await remplir(page, 'Essai d’image revenue');
  await ecrireUneBiographie(page);
  await enregistrer(page);
  await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  const figure = page.locator(`${ZONE} figure`);
  const enregistrerSurPlace = async () => {
    await page.locator('#fiche-enregistrer').click();
    await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  };
  const effacerTout = async () => {
    await page.locator(`${ZONE} h4`).click();   // un clic au milieu de la zone tomberait sur l'image
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Récit.');
    await figure.waitFor({ state: 'detached' });
    await enregistrerSurPlace();   // l'image n'est plus citée : le service la purge
  };
  const annuler = async () => {
    await page.locator(ZONE).click();
    for (let i = 0; i < 20 && !(await figure.count()); i += 1) await page.keyboard.press('Control+z');
  };

  await effacerTout();
  await annuler();
  await figure.waitFor();
  assert.equal(await imageChargee(page), true);
  await enregistrerSurPlace();
  await page.reload();
  await figure.waitFor();
  assert.equal(await imageChargee(page), true, 'redéposée');

  // la page rechargée n'a plus les octets : une autre session retire l'image, la saisie d'ici la cite encore
  const autre = await contexte.newPage();
  await autre.goto(page.url());
  await autre.locator(`${ZONE} figure`).click();
  await autre.locator('#bio-image-outils .retirer').click();
  await autre.locator('#fiche-enregistrer').click();
  await autre.locator('#fiche-message[data-ton="ok"]').waitFor();
  await page.locator(`${ZONE} h4`).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Suite.');
  await page.locator('#fiche-enregistrer').click();
  await page.getByRole('button', { name: 'Recharger la fiche' }).click();
  await figure.waitFor({ state: 'detached' });
  assert.match(await page.locator('#bio-avis').innerText(), /retirée de la biographie/);
  assert.match(await page.locator(ZONE).innerText(), /Suite\./);
  await enregistrerSurPlace();

  // supprimée de la galerie (410) : la page ne la fait pas revenir et le dit
  await page.locator('#bio-fichier').setInputFiles(IMAGE);
  const boite = page.locator('#bio-image-dialogue');
  await boite.locator('label', { hasText: 'Un artiste' }).click();
  await boite.locator('button[value="ok"]').click();
  await figure.waitFor();
  await page.route('**/biographie/', (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 410, contentType: 'application/json', body: '{}' }) : route.continue()));
  await enregistrerSurPlace();
  await figure.waitFor({ state: 'detached' });
  assert.match(await page.locator('#bio-avis').innerText(), /retirée de la biographie/);
  await page.unroute('**/biographie/');
  await page.reload();
  await page.waitForFunction((zone) => document.querySelector(zone).textContent.includes('Suite.'), ZONE);
  assert.equal(await figure.count(), 0);
});

test('R481 : un bouclier amalgame se compose au doigt sur un téléphone, sans que la page défile de côté ; enregistré puis rouvert, il est le même', async (t) => {
  const { page, erreurs } = await ficheVierge(t, TELEPHONE);
  await page.locator(NOM).fill('Porteur d’un amalgame');
  const bloc = page.locator('#bouclier');
  await page.locator(`a[href="#${await bloc.evaluate((b) => b.closest('.fiche-panneau').id)}"]`).click();
  // la dernière forme de la liste (la plus grande classe), puis un autre matériau tant que la fiche en propose un
  const forme = bloc.locator('select').first();
  await forme.selectOption({ index: await forme.locator('option').count() - 1 });
  const materiau = (i) => bloc.locator('.bouclier__materiau select').nth(i);
  for (let i = 0; await materiau(i).isVisible(); i += 1) await materiau(i).selectOption({ index: i + 1 });
  const unites = async () => (await bloc.locator('.bouclier__quantite:visible').allInnerTexts()).map(Number);
  const avant = await unites();
  assert.ok(avant.length > 1, 'plusieurs matériaux');
  // une unité de plus du dernier : le principal (le premier) la donne, le compte ne bouge pas
  await bloc.locator('.bouclier__materiau:visible').last().getByRole('button', { name: /plus$/ }).tap();
  assert.deepEqual(await unites(), avant.map((n, i) => n + (i === 0 ? -1 : i === avant.length - 1 ? 1 : 0)));
  // ce qu'un lecteur d'écran entend : les unités de chaque matériau, telles qu'elles viennent de changer
  assert.deepEqual((await bloc.locator('output.visuellement-cache').innerText()).match(/\d+/g).map(Number), await unites());
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'la page déborde de l’écran');
  const lire = () => bloc.evaluate((b) => [...b.querySelectorAll('select, .bouclier__quantite, .bouclier__tuile strong, output')].map((e) => e.value || e.textContent));
  const compose = await lire();
  await enregistrer(page);
  await page.reload();
  await page.waitForFunction((champ) => document.querySelector(champ).value !== '', NOM);
  assert.deepEqual(await lire(), compose);
  assert.deepEqual(erreurs, []);
});

/** Ce que l'on voit de chaque pastille : son texte et ses couleurs (celles de son dégradé, ou son fond uni). */
const pastillesVues = (l) => l.map((e) => {
  const { backgroundImage, backgroundColor } = getComputedStyle(e);
  return { texte: e.textContent, couleurs: [...new Set((backgroundImage === 'none' ? backgroundColor : backgroundImage).match(/rgba?\([^)]+\)/g))] };
});

test('sous l’arme choisie, la pastille de sa compétence est celle de la page Armes, suivie de ses mains, d’un seul tenant ; « Aucune » les enlève ; la fiche rouverte les remontre', async (t) => {
  // une arme de chaque couple compétence et mains, lu sur la page Armes ; celles d'une même compétence se suivent : seules leurs mains changent
  const { page: armes } = await site.page(t);
  await armes.goto('/ressources/armes/');
  const modeles = armes.locator('tr.arme:not(.arme--elementaire) .arme-comp');
  const lignes = await modeles.evaluateAll((l) => l.map((e) => ({ id: e.closest('tr').dataset.arme, mention: e.closest('tr').querySelector('.arme__mains').textContent.trim() })));
  const sortes = [...new Map((await modeles.evaluateAll(pastillesVues))
    .map((vue, i) => [`${vue.texte} ${lignes[i].mention}`, { id: lignes[i].id, vue, mains: lignes[i].mention ? [lignes[i].mention] : [] }])).values()]
    .sort((a, b) => a.vue.texte.localeCompare(b.vue.texte));
  assert.ok(sortes.some(({ vue }) => vue.couleurs.length === 1) && sortes.some(({ vue }) => vue.couleurs.length === 2), 'des pastilles d’une et de deux couleurs');
  for (const options of [{ largeur: 1280 }, { largeur: 768, hauteur: 1024, hasTouch: true }, TELEPHONE]) {
    const { page, erreurs } = await ficheVierge(t, options);
    await page.locator(NOM).fill('Porteur d’une arme');
    await page.locator('a[href="#zone-jeu"]').click();
    await page.locator('a[href="#etape-armes"]').click();
    const carte = page.locator('#armes > .objet').first();
    const pastille = carte.locator('.choix__pastille');
    const verifier = async ({ id, vue, mains }) => {
      const [competence, ...suite] = await pastille.evaluateAll(pastillesVues);
      assert.deepEqual([competence, suite.map((v) => v.texte)], [vue, mains], id);
      assert.ok(await pastille.evaluateAll((l) => l.every((e) => e.getClientRects().length === 1)), `${id} : une pastille est coupée`);
    };
    const porter = async (id) => {
      const rang = await carte.locator('select').first().evaluate((s, valeur) => [...s.options].findIndex((o) => o.value === valeur), id);
      await carte.locator('[aria-haspopup="listbox"]').click();
      await page.locator('[role="listbox"]:visible [role="option"]').nth(rang).click();
    };
    assert.equal(await pastille.count(), 0, 'sans arme, aucune pastille');
    for (const sorte of sortes) {
      await porter(sorte.id);
      await verifier(sorte);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'la page déborde de l’écran');
    await enregistrer(page);
    await page.reload();
    await page.waitForFunction((champ) => document.querySelector(champ).value !== '', NOM);
    await verifier(sortes.at(-1));
    await porter('');
    assert.equal(await pastille.count(), 0, '« Aucune » les enlève');
    assert.deepEqual(erreurs, []);
  }
});

test('R482 : un portrait que la galerie floute est voilé à l’ouverture, dans la fiche et le bandeau ; un clic ou le clavier le montrent, jusqu’au rechargement', async (t) => {
  const { page, erreurs } = await ficheVierge(t);
  await remplir(page, 'Portrait voilé');
  const { png } = JSON.parse(readFileSync(new URL('../fixtures/portraits.json', import.meta.url), 'utf8'));
  await page.locator('#portrait-fichier').setInputFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: Buffer.from(png.slice(png.indexOf(',') + 1), 'base64') });
  const boite = page.locator('#recadrage');
  await boite.locator('label', { hasText: 'Un artiste' }).click();
  await boite.locator('#recadrage-valider').click();
  const bouton = page.locator('#portrait-voile');
  const voiles = () => page.locator('#portrait-image, #bandeau-portrait').evaluateAll((l) => l.map((i) => getComputedStyle(i).filter !== 'none'));
  await enregistrer(page);
  await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  assert.deepEqual([await bouton.isVisible(), await voiles()], [false, [false, false]], 'une image choisie ici n’est pas voilée');
  const maitre = await site.page(t, { niveau: 'createur' });
  await maitre.page.goto('/fiche/');
  const id = new URL(page.url()).searchParams.get('id');
  assert.equal(await maitre.page.evaluate(async (fiche) => {
    const { images } = await (await fetch('/api/galerie/')).json();
    const carte = images.find((i) => i.id.startsWith(`fiche:${fiche}:`));
    const r = await fetch(`/api/galerie/${encodeURIComponent(carte.id)}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: carte.version, floutee: true }) });
    return r.status;
  }, id), 200);
  const rouvrir = async () => {
    await page.reload();
    await bouton.waitFor();
    assert.deepEqual(await voiles(), [true, true]);
  };
  await rouvrir();
  await bouton.click();
  assert.deepEqual([await bouton.isVisible(), await voiles()], [false, [false, false]]);
  await page.locator(NOM).fill('Portrait voilé, bis');
  await page.locator('#fiche-enregistrer').click();
  await page.locator('#fiche-message[data-ton="ok"]').waitFor();
  assert.deepEqual([await bouton.isVisible(), await voiles()], [false, [false, false]], 'enregistrer ne le voile pas de nouveau');
  await rouvrir();
  await bouton.press('Enter');
  assert.deepEqual(await voiles(), [false, false]);
  await rouvrir();
  await bouton.press('Space');
  assert.deepEqual(await voiles(), [false, false]);
  assert.deepEqual([...erreurs, ...maitre.erreurs], []);
});

test('R484 : un portrait que la galerie floute est voilé dans la liste des personnages et celle des prétirés ; le logo de secours ne l’est pas', async (t) => {
  const { png } = JSON.parse(readFileSync(new URL('../fixtures/portraits.json', import.meta.url), 'utf8'));
  const { page, erreurs } = await site.page(t, { niveau: 'createur' });
  await page.goto('/fiche/');
  const ids = await page.evaluate(async (image) => {
    const envoyer = async (adresse, method, corps) => (await fetch(adresse, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })).json();
    const tag = { genre: 'artiste', nom: null, proprietaire: null, liens: [] };
    const creer = async (nature, nom) => (await envoyer(`/api/personnages/${nature}`, 'POST', { nom, portrait: image, portrait_tag: tag })).personnage.id;
    const crees = [await creer('?nature=joueur', 'Voilé de la liste'), await creer('', 'Voilé des prétirés')];
    const { images } = await (await fetch('/api/galerie/')).json();
    for (const carte of images.filter((i) => crees.some((id) => i.id.startsWith(`fiche:${id}:`)) || i.id.startsWith('portrait:'))) {
      await envoyer(`/api/galerie/${encodeURIComponent(carte.id)}/`, 'PUT', { version: carte.version, floutee: true });
    }
    return crees;
  }, png);
  const portrait = (id) => page.locator(`a.perso[href*="${encodeURIComponent(id)}"] .perso__portrait`);
  const voile = (id) => portrait(id).locator('img').evaluate((i) => getComputedStyle(i).filter !== 'none');
  for (const [adresse, id] of [['/personnages/', ids[0]], ['/pretires/', ids[1]]]) {
    await page.goto(adresse);
    await portrait(id).waitFor();
    assert.equal(await voile(id), true, adresse);
  }
  await page.route('**/portrait/**', (route) => route.abort());
  await page.goto('/personnages/');
  await portrait(ids[0]).and(page.locator('[data-vide]')).waitFor();
  assert.equal(await voile(ids[0]), false, 'logo de secours');
  assert.deepEqual(erreurs.filter((e) => !/portrait|ERR_FAILED/.test(String(e))), []);
});

// ------------------------------------------------------------------ R505 : les dons que la fiche lit dans leur texte

/** Les noms qu'affiche la page pour ces identifiants, lus dans la base construite (un nom se change sur le site de dev). */
function nomsConstruits(ids) {
  const db = new DatabaseSync(fileURLToPath(new URL('../../dist/donnees/maverick.db', import.meta.url)), { readOnly: true });
  const noms = Object.fromEntries(Object.entries(ids).map(([cle, [table, id]]) => [cle, db.prepare(`SELECT nom FROM ${table} WHERE id = ?`).get(id).nom]));
  db.close();
  return noms;
}
const echapperNom = (nom) => nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Une fiche nommée avec sa magie innée, sa classe, sa spécialité, l'expérience du dernier niveau et ce don coché. */
async function ficheAvecLeDon(t, { magie, classe, specialite, don }) {
  const o = await ficheVierge(t);
  const { page } = o;
  const pastille = async (menu, nom) => {
    await page.locator(`#${menu} > summary`).click();
    await page.locator(`#${menu} button[aria-pressed]:visible`).filter({ hasText: new RegExp(`^${echapperNom(nom)}`) }).first().click();
  };
  await page.locator(NOM).fill('Porteur d’un don lu');
  await pastille('choix-magie-innee', magie);
  await pastille('choix-classe-1', classe);
  // la spécialité ne s'ouvre qu'à son niveau de classe : l'expérience d'abord
  await page.locator('a[href="#zone-progression"]').click();
  await page.locator('#xp').fill('1000000');
  await page.locator('#xp').blur();
  await page.locator('a[href="#zone-identite"]').click();
  await pastille('choix-specialite-1', specialite);
  await page.locator('a[href="#zone-progression"]').click();
  await page.locator('#dons').getByRole('radio', { name: new RegExp(`^${echapperNom(don)} \\(`) }).check();
  return o;
}

async function rouvrir(page) {
  await page.reload();
  await page.waitForFunction((champ) => document.querySelector(champ).value !== '', NOM);
}

test('R505 : le choix d’« Adaptation » s’affiche, s’enregistre et se retrouve', async (t) => {
  const noms = nomsConstruits({
    magie: ['magie', 'magies/magie-du-feu'], classe: ['classe', 'classes/ocultomancien'],
    specialite: ['specialite', 'classes/ocultomancien#specialite:specialiste'], don: ['capacite', 'capacites/ocultomancien-adaptation'],
  });
  const { page, erreurs } = await ficheAvecLeDon(t, noms);
  await page.locator('a[href="#zone-equipement"]').click();
  const choix = page.locator('#resistances-a-choisir').getByRole('combobox', { name: new RegExp(`^${echapperNom(noms.don)}`) });
  const EAU = 'magies/magie-de-leau';
  assert.ok((await choix.locator('option').evaluateAll((l) => l.map((o) => o.value))).includes(EAU), 'une vulnérabilité de la magie innée est proposée');
  const table = page.locator('#resistances');
  const avant = await table.innerText();
  await choix.selectOption(EAU);
  const apres = await table.innerText();
  assert.notEqual(apres, avant, 'le cran choisi se voit dans le tableau');
  await enregistrer(page);
  await rouvrir(page);
  await page.locator('a[href="#zone-equipement"]').click();
  await page.waitForFunction((valeur) => document.querySelector('#resistances-a-choisir select')?.value === valeur, EAU);
  assert.equal(await table.innerText(), apres);
  assert.deepEqual(erreurs, []);
});

test('R505 : par « Matérialiste », l’arme portée en Symbiose montre ses dégâts, et son infobulle la magie de la Symbiose', async (t) => {
  const noms = nomsConstruits({
    magie: ['magie', 'magies/magie-du-feu'], classe: ['classe', 'classes/martiale'],
    specialite: ['specialite', 'classes/martiale#specialite:heros'], don: ['capacite', 'capacites/martiale-materialiste'],
    posture: ['posture', 'guide/postures#posture:symbiose'],
  });
  const { page, erreurs } = await ficheAvecLeDon(t, noms);
  await page.locator('a[href="#zone-jeu"]').click();
  await page.locator('a[href="#etape-armes"]').click();
  const carte = page.locator('#armes > .objet').first();
  const liste = carte.locator('select').first();
  const rang = await liste.evaluate((s) => [...s.options].findIndex((o) => o.value !== ''));
  await carte.locator('[aria-haspopup="listbox"]').click();
  await page.locator('[role="listbox"]:visible [role="option"]').nth(rang).click();
  const degats = carte.locator('.objet__des');
  const lu = () => degats.evaluate((e) => ({ texte: e.textContent, bulle: e.dataset.infobulle ?? e.title, grisee: e.hasAttribute('data-cassee') }));
  const sansPosture = await lu();
  await page.locator('#postures button.posture-carte').filter({ hasText: noms.posture }).click();
  const enSymbiose = await lu();
  assert.equal(enSymbiose.grisee, false);
  assert.equal(enSymbiose.texte, sansPosture.texte, 'l’arme garde ses dégâts');
  assert.match(enSymbiose.texte, /\d/);
  assert.ok(enSymbiose.bulle.includes(noms.don) && enSymbiose.bulle.includes(`(${noms.magie})`), enSymbiose.bulle);
  assert.deepEqual(erreurs, []);
});
