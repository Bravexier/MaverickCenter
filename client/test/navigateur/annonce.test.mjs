// L'annonce du mode modification (« Non enregistré… ») dans un vrai navigateur (aide-navigateur.mjs) : sur un téléphone, debout ou couché (R498), comme sur un
// grand écran (R499), elle ne couvre ni le crayon ni « Enregistrer », ne les déplace pas, et tient dans la fenêtre avec son « × » ; quand la barre de mise en
// forme est rangée au-dessus d'eux, elle ne la couvre pas non plus.
//   npm run build, puis npm run test:navigateur (hors de npm test et de test:cible)
// Aucun texte ni aucune valeur du contenu n'est figé : le refus du service est simulé, avec un message d'essai.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ouvrirLeSite, pagesConstruites } from './aide-navigateur.mjs';

const MESSAGES = { court: 'Refus d’essai.', long: 'Une raison d’essai, assez longue pour remplir plusieurs lignes d’un petit écran. '.repeat(10).trim() };
const TELEPHONES = [[320, 568], [390, 844], [568, 320], [667, 375], [844, 390], [915, 412]];
const GRANDS_ECRANS = [[768, 1024], [1024, 768], [1280, 800], [1366, 640], [1920, 1080]];
// les boutons sont au milieu du bord droit (métiers), en bas (chronologie), ou poussés vers le bas par une longue barre de mise en forme (armes, accessoires, guide)
const PAGES = [
  ['des métiers', () => '/metiers/'],
  ['d’un événement de la chronologie', () => pagesConstruites(/class="[^"]*chrono--evenement/)[0]],
  ['des armes', () => '/ressources/armes/'],
  ['des accessoires', () => '/ressources/accessoires/'],
  ['du guide', () => pagesConstruites(/<div data-edition [^>]*data-page="guide\//)[0]],
];
let site;
before(async () => { site = await ouvrirLeSite({ edition: true }); });
after(() => site?.fermer());

/** Le mode modification de la page, une case changée, et le service qui refusera d'enregistrer avec `refus.texte`. */
async function ouvrirEnModification(t, adresse) {
  const { page } = await site.page(t, { niveau: 'createur', largeur: 390, hauteur: 844, hasTouch: true });
  page.setDefaultTimeout(60_000); // le service prépare les listes de l'éditeur à la première page
  const refus = { texte: '' };
  await page.route('**/api/edition/', (route) => (route.request().method() === 'POST'
    ? route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ erreur: refus.texte }) }) : route.continue()));
  await page.goto(adresse);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.ed-crayon').click();
  await page.waitForFunction(() => document.body.classList.contains('ed-mode'));
  await page.keyboard.press('Escape'); // sur un écran étroit, le menu du site s'est ouvert, à modifier lui aussi : il recouvre la page
  await page.mouse.move(0, 0); // restée où elle a cliqué, la souris ouvrirait une infobulle, qui peut couvrir un bouton
  const saisie = page.locator('main :is(input.ed-saisie:not([type]), input.ed-saisie[type="text"], textarea.ed-saisie, [contenteditable="true"]):visible').first();
  await saisie.evaluate((el) => {
    if (el.isContentEditable) el.append(' (essai)'); else el.value += ' (essai)';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return { page, refus };
}

/** Ctrl+S, et l'annonce du refus. */
async function refuser(page, refus, texte) {
  refus.texte = texte;
  await page.locator('.ed-annonce').evaluateAll((l) => l.forEach((a) => { a.hidden = true; }));
  await page.keyboard.press('Control+s');
  await page.locator('.ed-annonce:visible', { hasText: texte.slice(0, 30) }).waitFor();
}

/** Les défauts de l'annonce affichée, à la taille courante de la fenêtre. */
const defautsDeLAnnonce = (page) => page.evaluate(async () => {
  for (let image = 0; image < 3; image += 1) await new Promise(requestAnimationFrame);
  const annonce = document.querySelector('.ed-annonce');
  const place = (el) => el.getBoundingClientRect();
  const recoitLAppui = (bouton) => {
    const { x, y, width, height } = place(bouton);
    return document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button') === bouton;
  };
  const a = place(annonce);
  const sousLAnnonce = (el) => { const b = place(el); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; };
  const boutons = [['le crayon', document.querySelector('.ed-crayon')], ['« Enregistrer »', document.querySelector('.ed-confirmer')]];
  // sous 48rem, la barre est en haut de l'écran, hors de la colonne des boutons
  const barre = matchMedia('(min-width: 48rem)').matches && document.querySelector('.ed-cote > .ed-barre-guide:not([hidden])');
  const defauts = [
    ...boutons.flatMap(([nom, bouton]) => [sousLAnnonce(bouton) && `${nom} est sous l’annonce`, !recoitLAppui(bouton) && `${nom} ne reçoit pas l’appui`]),
    barre && sousLAnnonce(barre) && 'la barre de mise en forme est sous l’annonce',
    !recoitLAppui(annonce.querySelector('button')) && 'le « × » ne reçoit pas l’appui',
    (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) && 'l’annonce sort de la fenêtre',
  ];
  const places = () => JSON.stringify(boutons.map(([, bouton]) => place(bouton)));
  const avec = places();
  annonce.hidden = true;
  if (places() !== avec) defauts.push('l’annonce déplace les boutons');
  annonce.hidden = false;
  return defauts.filter(Boolean);
});

for (const [nom, adresse] of PAGES) {
  test(`mode modification, page ${nom} : l’annonce laisse l’appui au crayon, à « Enregistrer » et à son « × », sur un téléphone (R498) comme sur un grand écran (R499)`, async (t) => {
    const { page, refus } = await ouvrirEnModification(t, adresse());
    const defauts = {};
    for (const [taille, texte] of Object.entries(MESSAGES)) {
      await refuser(page, refus, texte);
      for (const [largeur, hauteur] of [...TELEPHONES, ...GRANDS_ECRANS]) {
        await page.setViewportSize({ width: largeur, height: hauteur });
        const vus = await defautsDeLAnnonce(page);
        if (vus.length) defauts[`${largeur}×${hauteur}, message ${taille}`] = vus;
      }
    }
    assert.deepEqual(defauts, {});
    // le « × » ferme toujours l'annonce
    await page.locator('.ed-annonce button').click();
    assert.equal(await page.locator('.ed-annonce').isVisible(), false);
  });
}
