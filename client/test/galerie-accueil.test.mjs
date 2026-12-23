// La galerie de l'accueil (R455) : la logique de l'image voisine (src/lib/galerie-defilement.mjs) et le script (src/scripts/galerie-accueil.mjs) dans un
// faux navigateur, le service simulé (GET /api/galerie/?hasard=12). Les minuteurs sont simulés : on avance le temps à la main.
//   node --test test/galerie-accueil.test.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { tagLong } from '../src/lib/galerie.mjs';
import { voisine } from '../src/lib/galerie-defilement.mjs';
import { Element, cliquer, el, fauxDocument } from './aide-faux-dom.mjs';

// les feuilles de style que Vite importe en texte (`?raw`) : vides ici
registerHooks({ load: (url, contexte, suite) => (url.includes('.css') ? { format: 'module', source: "export default '';", shortCircuit: true } : suite(url, contexte)) });

/** Les images dont le décodage échoue (une partie de leur adresse). */
let cassees = [];
/** Les images qui tardent (une partie de leur adresse) : chacune arrive quand on appelle son entrée d'`attentes`. */
let lentes = [];
const attentes = new Map();
Element.prototype.decode = async function decode() {
  const src = this.getAttribute('src');
  if (cassees.some((c) => src.includes(c))) throw new Error('illisible');
  const lente = lentes.find((c) => src.includes(c));
  if (lente) await new Promise((r) => attentes.set(lente, r));
};

test('voisine : boucle dans les deux sens, saute une image en échec, null s’il n’en reste pas d’autre', () => {
  assert.equal(voisine(2, 1, 3), 0);
  assert.equal(voisine(0, -1, 3), 2);
  assert.equal(voisine(0, 1, 3, new Set([1])), 2);
  assert.equal(voisine(0, -1, 3, new Set([2])), 1);
  assert.equal(voisine(0, 1, 1), null);
  assert.equal(voisine(0, 1, 3, new Set([1, 2])), null);
});

const image = (id, plus = {}) => ({
  id, provenance: 'pretire', titre: `Titre ${id}`, tag: { genre: 'artiste', nom: 'Un nom', proprietaire: null, liens: [] },
  floutee: false, retiree: false, largeur: 400, hauteur: 600, empreinte: `e${id}`, fichier: null, vignette: false, ...plus,
});
const TROIS = [image('a'), image('b', { titre: null, vignette: true, largeur: 900, hauteur: 1200 }), image('c')];

const tourner = () => new Promise((r) => setImmediate(r));
let numero = 0;

/** La partie montée comme components/accueil/GalerieAccueil.astro, le script chargé à neuf, minuteurs simulés. */
async function monter(t, { images = TROIS, panne = false, muet = false, statut = 200, reduit = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  lentes = [];
  attentes.clear();
  // le délai limite de la demande suit les minuteurs simulés
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  });
  const fenetre = new EventTarget();
  globalThis.addEventListener = fenetre.addEventListener.bind(fenetre);
  const bouton = (geste, nom) => el('button', { type: 'button', 'data-geste': geste, 'aria-label': nom });
  const section = el('section', { class: 'accueil-galerie', 'data-api': '/api/', 'data-base': '/' },
    el('div', { class: 'accueil-galerie__cadre' },
      el('div', { class: 'accueil-galerie__scene' }),
      el('div', { class: 'accueil-galerie__legende' }),
      el('div', { class: 'accueil-galerie__pied' },
        el('a', { href: '/galeries/' }),
        el('div', { class: 'accueil-galerie__commandes', hidden: '' }, bouton('precedente', 'Image précédente'), bouton('pause', 'Pause'), bouton('suivante', 'Image suivante')))));
  const document = fauxDocument(section);
  document.hidden = false;
  const appels = [];
  globalThis.document = document;
  globalThis.matchMedia = () => ({ matches: reduit, addEventListener() {} });
  globalThis.fetch = async (adresse, { signal } = {}) => {
    appels.push(adresse);
    if (muet) await new Promise((_, refuser) => signal?.addEventListener('abort', () => refuser(signal.reason)));
    if (panne) throw new TypeError('hors ligne');
    return { ok: statut < 300, status: statut, json: async () => ({ images: structuredClone(images) }) };
  };
  await import(`../src/scripts/galerie-accueil.mjs?${(numero += 1)}`);
  const repos = async () => { for (let i = 0; i < 8; i += 1) await tourner(); };
  await repos();
  const $ = (s) => document.querySelector(s);
  const vues = () => document.querySelectorAll('.accueil-galerie__image');
  return {
    document, section, $, vues, appels, repos, fenetre,
    arriver: async (partie) => { attentes.get(partie)(); await repos(); },
    retarder: (...parties) => { lentes = parties; },
    cadre: $('.accueil-galerie__cadre'),
    montree: () => vues().find((v) => !v.hasAttribute('data-place'))?.querySelector('img').getAttribute('src'),
    passer: async (ms) => { t.mock.timers.tick(ms); await repos(); },
    geste: async (nom) => { cliquer($(`[data-geste="${nom}"]`)); await repos(); },
  };
}
const source = (id) => `/api/galerie/${id}/image/?v=e${id}`;

test('une image tirée par le service, son tag, son lien vers la galerie ; elle défile après sept secondes, deux images au plus', async (t) => {
  cassees = [];
  const p = await monter(t);
  assert.deepEqual(p.appels, ['/api/galerie/?hasard=12']);
  assert.equal(p.montree(), source('a'));
  assert.equal(p.vues()[0].getAttribute('href'), '/galeries/?image=a');
  assert.equal(p.$('.accueil-galerie__legende .tag-image').textContent, tagLong(TROIS[0].tag));
  assert.equal(p.$('.accueil-galerie__commandes').hidden, false);
  await p.passer(6999);
  assert.equal(p.montree(), source('a'));
  await p.passer(1);
  assert.equal(p.montree(), source('b'));
  assert.equal(p.vues().length, 2, 'l’ancienne glisse encore');
  assert.equal(p.vues()[0].getAttribute('data-place'), 'avant');
  assert.equal(p.$('.accueil-galerie__legende').getAttribute('aria-live'), 'off');
  assert.equal(p.$('.accueil-galerie__titre'), p.document.querySelectorAll('.accueil-galerie__titre')[0]);
  assert.equal(p.document.querySelectorAll('.accueil-galerie__mot').length, 2);
  // la vignette et l'image d'une illustration : srcset ; sans titre, pas de ligne de titre
  const img = p.vues()[1].querySelector('img');
  assert.equal(img.getAttribute('srcset'), '/api/galerie/b/vignette/?v=eb 360w, /api/galerie/b/image/?v=eb 900w');
  assert.equal(img.getAttribute('alt'), tagLong(TROIS[1].tag));
  await p.passer(1599);
  assert.equal(p.vues().length, 2, 'retirée après le glissement de 1,5 s, pas avant');
  await p.passer(1);
  assert.equal(p.vues().length, 1);
  assert.equal(p.document.querySelectorAll('.accueil-galerie__titre').length, 0);
});

test('une seule image : ni boutons ni défilement', async (t) => {
  cassees = [];
  const p = await monter(t, { images: [TROIS[0]] });
  assert.equal(p.$('.accueil-galerie__commandes').hidden, true);
  await p.passer(30000);
  assert.equal(p.vues().length, 1);
  assert.equal(p.section.hidden, false);
});

test('aucune image, service en panne ou refus, images toutes illisibles : la partie est cachée', async (t) => {
  cassees = [];
  for (const cas of [{ images: [] }, { panne: true }, { statut: 500 }]) {
    t.mock.timers.reset();
    assert.equal((await monter(t, cas)).section.hidden, true, JSON.stringify(cas));
  }
  cassees = ['/api/'];
  t.mock.timers.reset();
  assert.equal((await monter(t)).section.hidden, true);
});

test('une image qui échoue est sautée', async (t) => {
  cassees = ['/b/'];
  const p = await monter(t);
  await p.passer(7000);
  assert.equal(p.montree(), source('c'));
});

test('« réduire les animations » : aucun défilement, les flèches changent l’image sans glisser', async (t) => {
  cassees = [];
  const p = await monter(t, { reduit: true });
  await p.passer(30000);
  assert.equal(p.montree(), source('a'));
  assert.equal(p.$('[data-geste="pause"]').hidden, true);
  await p.geste('precedente');
  assert.equal(p.montree(), source('c'));
  assert.equal(p.vues().length, 1);
  assert.equal(p.$('.accueil-galerie__legende').getAttribute('aria-live'), 'polite');
  await p.geste('suivante');
  assert.equal(p.montree(), source('a'));
});

test('pause, puis reprise ; la souris, le focus, l’onglet caché arrêtent aussi le défilement', async (t) => {
  cassees = [];
  const p = await monter(t);
  await p.geste('pause');
  assert.equal(p.$('[data-geste="pause"]').getAttribute('aria-label'), 'Reprendre');
  await p.passer(30000);
  assert.equal(p.montree(), source('a'));
  await p.geste('pause');
  assert.equal(p.$('[data-geste="pause"]').getAttribute('aria-label'), 'Pause');
  await p.passer(7000);
  assert.equal(p.montree(), source('b'));
  await p.passer(1600);

  const arrets = [
    [p.cadre, 'pointerenter', 'pointerleave'],
    [p.cadre, 'focusin', 'focusout'],
  ];
  for (const [cible, debut, fin] of arrets) {
    const avant = p.montree();
    cible.dispatchEvent(new Event(debut));
    await p.passer(30000);
    assert.equal(p.montree(), avant, debut);
    cible.dispatchEvent(new Event(fin));
    await p.passer(7000);
    assert.notEqual(p.montree(), avant, fin);
    await p.passer(1600);
  }
  const avant = p.montree();
  p.document.hidden = true;
  p.document.dispatchEvent(new Event('visibilitychange'));
  await p.passer(30000);
  assert.equal(p.montree(), avant);
  p.document.hidden = false;
  p.document.dispatchEvent(new Event('visibilitychange'));
  await p.passer(7000);
  assert.notEqual(p.montree(), avant, 'l’onglet revenu, le défilement reprend');
});

test('au doigt ou à la souris, rien n’arrête le défilement pour de bon : survol tactile, focus sans :focus-visible', async (t) => {
  cassees = [];
  const p = await monter(t);
  p.cadre.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'touch' }));
  await p.passer(7000);
  assert.equal(p.montree(), source('b'));
  await p.passer(1600);
  p.cadre.matches = () => false; // le focus laissé par un clic de souris
  p.cadre.dispatchEvent(new Event('focusin'));
  await p.passer(7000);
  assert.equal(p.montree(), source('c'));
});

test('un identifiant est encodé dans le lien vers la galerie et dans l’adresse de l’image', async (t) => {
  cassees = [];
  const p = await monter(t, { images: [image('portrait:a b', { empreinte: 'e' })] });
  assert.equal(p.vues()[0].getAttribute('href'), '/galeries/?image=portrait%3Aa%20b');
  assert.equal(p.montree(), '/api/galerie/portrait%3Aa%20b/image/?v=e');
});

test('réseau lent : la demande d’un clic n’est pas remplacée par le défilement', async (t) => {
  cassees = [];
  const p = await monter(t);
  p.retarder('/b/', '/c/');
  await p.geste('suivante');
  p.cadre.dispatchEvent(new Event('pointerenter'));
  p.cadre.dispatchEvent(new Event('pointerleave'));
  await p.passer(30000);
  await p.arriver('/b/');
  assert.equal(p.montree(), source('b'));
});

test('deux clics de suite : la dernière demande s’affiche, même si la première image arrive après', async (t) => {
  cassees = [];
  const p = await monter(t);
  p.retarder('/b/', '/c/');
  await p.geste('suivante');
  await p.geste('suivante');
  await p.arriver('/c/');
  assert.equal(p.montree(), source('c'));
  await p.arriver('/b/');
  assert.equal(p.montree(), source('c'));
});

test('réseau coupé puis rendu : les images en échec sont redemandées, les boutons reviennent', async (t) => {
  cassees = ['/b/', '/c/'];
  const p = await monter(t);
  await p.passer(7000);
  assert.equal(p.$('.accueil-galerie__commandes').hidden, true);
  cassees = [];
  p.fenetre.dispatchEvent(new Event('online'));
  assert.equal(p.$('.accueil-galerie__commandes').hidden, false);
  await p.passer(7000);
  assert.equal(p.montree(), source('b'));
});

test('service muet : la partie est cachée au bout de huit secondes', async (t) => {
  cassees = [];
  const p = await monter(t, { muet: true });
  await p.passer(7999);
  assert.equal(p.section.hidden, false);
  await p.passer(1);
  assert.equal(p.section.hidden, true);
});

test('la partie hors de l’écran : rien n’est demandé avant qu’elle approche, et le défilement attend qu’elle soit vue', async (t) => {
  cassees = [];
  const observes = [];
  globalThis.IntersectionObserver = class {
    constructor(rappel, options = {}) {
      observes.push({ rappel, options });
    }
    observe() {}
    disconnect() {}
  };
  t.after(() => delete globalThis.IntersectionObserver);
  const p = await monter(t);
  assert.deepEqual(p.appels, []);
  const [approche, vue] = observes;
  approche.rappel([{ isIntersecting: false }]);
  await p.repos();
  assert.deepEqual(p.appels, []);
  approche.rappel([{ isIntersecting: true }]);
  await p.repos();
  assert.equal(p.montree(), source('a'));
  await p.passer(30000);
  assert.equal(p.montree(), source('a'));
  vue.rappel([{ isIntersecting: true }]);
  await p.passer(7000);
  assert.equal(p.montree(), source('b'));
});
