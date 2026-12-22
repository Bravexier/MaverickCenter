// Les cartes du bestiaire chargées à la demande (demande du propriétaire : « ne charger que la liste et changer la carte du monstre qu'à l'affichage de
// sa carte et à la sélection ») : lib/bestiaire-fragments.mjs (coquille, fichier d'une carte, texte de la recherche) et le script de la page
// (src/scripts/bestiaire.mjs) sur un faux navigateur. La page construite : test/bestiaire-html.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoriesDeLaFiche, fragmentDeCarte, htmlDeCoquille, indexDeRecherche, texteDeRecherche } from '../src/lib/bestiaire-fragments.mjs';
import { attendre, cliquer, el, fauxDocument } from './aide-faux-dom.mjs';

const VOCABULAIRE = [{ id: 9001, libelle: 'Essai', cle: 'essai', description: 'Définition d’essai.', url: null, couleur: null }];

test('la coquille d’une carte : son identifiant, son fichier, un lien sans JavaScript, rien de son contenu ; texte échappé', () => {
  const html = htmlDeCoquille({ ancre: 'espece-a', nom: 'A <b> "c"', fragment: '/bestiaire/cartes/espece-a.json', page: '/p/', categories: { 'x#carte:a': 'boss' } });
  assert.equal(
    html,
    '<article class="bcarte" id="carte-espece-a" aria-label="A &lt;b&gt; &quot;c&quot;" data-carte="espece-a" data-fragment="/bestiaire/cartes/espece-a.json"'
      + ' data-ed-categories="{&quot;x#carte:a&quot;:&quot;boss&quot;}"><p class="bcarte__sans-js"><a href="/p/">A &lt;b&gt; &quot;c&quot;</a></p></article>',
  );
  assert.deepEqual(categoriesDeLaFiche({ sousFiches: [{ variantes: [{ id: 'a', carte: { categorie: 'boss' } }] }, { variantes: [] }] }), { a: 'boss' });
});

test('le texte de la recherche : celui de la carte, sans ce qui est hors recherche ni les attributs ; les entités lues', () => {
  const html = '<article title="caché"><p>Un&nbsp;&amp; &#39;deux&#39;</p><p data-hors-recherche><b>voisine</b><br> autre</p>'
    + '<span data-x="data-hors-recherche">trois<img alt="x"></span> <!-- note --> fin</article>';
  assert.equal(texteDeRecherche(html), "Un & 'deux'trois  fin");
  assert.deepEqual(indexDeRecherche([{ ancre: 'a', html: '<p>{{essai}} !</p>' }], VOCABULAIRE), { 'carte-a': 'Essai !' });
});

test('le fichier d’une carte : ses mots-clés rendus, leurs bulles après elle', () => {
  const { html } = fragmentDeCarte('<article class="bcarte"><p>{{essai}}</p></article>', VOCABULAIRE);
  assert.match(html, /^<article class="bcarte"><p><[^>]*data-mot-cle="essai"/);
  assert.ok(html.indexOf('id="mot-cle-essai"') > html.indexOf('</article>'));
});

// --- Le script de la page ------------------------------------------------------------------------------------------------------------------------
const demandes = [];
const reponses = new Map(); // adresse -> () => promesse de réponse
const bon = (corps) => () => Promise.resolve({ ok: true, json: () => Promise.resolve(corps) });
const coquille = (n) => el('article', { class: 'bcarte', id: `carte-${n}`, 'data-carte': n, 'data-fragment': `/c/${n}.json`, 'aria-label': n });
const ligne = (n, k) => el('tr', { class: 'bligne', 'data-ligne': '', 'data-ordre': k, 'data-carte': `carte-${n}`, id: n, 'data-facettes': '{}', 'data-tri': '{}' },
  el('th', {}, el('a', { class: 'bligne__ouvrir', href: `#carte-${n}` }, n)));
const cartes = ['a', 'b', 'c', 'd'].map(coquille);
const lignes = ['a', 'b', 'c', 'd'].map(ligne);
const saisie = el('input', { type: 'search' });
const formulaire = el('form', { 'data-filtres': '' }, saisie);
formulaire.elements = { namedItem: () => saisie };
const compte = el('p', { 'data-compte': '' });
const zone = el('aside', { class: 'bcartes', 'data-cartes': '' }, ...cartes);
const section = el('section', { 'data-bestiaire-tableau': '', 'data-recherche': '/c/recherche.json' }, formulaire, compte, el('ul', { 'data-puces': '' }),
  el('button', { 'data-effacer': '' }), el('div', { class: 'bvue' }, el('table', { class: 'btable' }, el('tbody', {}, ...lignes)), zone), el('p', { 'data-aucune': '' }));

async function lancerLaPage() {
  const document = fauxDocument(section);
  document.documentElement = document;
  const tout = document.querySelectorAll.bind(document);
  document.querySelectorAll = (s) => (s.includes(' > ') ? [] : tout(s));
  const ouvertes = [];
  document.addEventListener('bestiaire:carte-ouverte', (e) => ouvertes.push(e.detail.carte.id));
  Object.assign(globalThis, {
    document,
    location: { pathname: '/bestiaire/', search: '', hash: '', href: 'http://x/bestiaire/' },
    history: { state: null, replaceState() {}, pushState() {}, back() {} },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 1,
    addEventListener() {},
    window: { addEventListener() {} },
    getSelection: () => null,
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: (adresse) => {
      demandes.push(adresse);
      return (reponses.get(adresse) ?? (() => Promise.reject(new Error('réseau'))))();
    },
  });
  await import('../src/scripts/bestiaire.mjs');
  return ouvertes;
}
const clic = (n) => {
  const a = lignes[['a', 'b', 'c', 'd'].indexOf(n)].querySelector('a');
  const e = new Event('click', { cancelable: true });
  Object.defineProperties(e, { target: { value: a }, button: { value: 0 } });
  section.dispatchEvent(e);
};
const fichier = (n, texte) => bon({ html: `<article class="bcarte" id="carte-${n}" data-carte="${n}"><h3 id="t-${n}">${texte}</h3></article><span class="bulle" id="mot-cle-${n}">x</span>` });

test('le script de la page : rien au chargement ; une carte demandée une fois et gardée ; l’attente ; la dernière choisie seule est montrée ; l’échec se réessaie ; la recherche demande le texte', async () => {
  const ouvertes = await lancerLaPage();
  assert.deepEqual(demandes, [], 'aucune carte au chargement');
  const [a, b, c] = cartes;

  // deux clics rapides : la réponse de la première arrive après le second
  let lacher;
  reponses.set('/c/a.json', () => new Promise((r) => (lacher = () => r(fichier('a', 'Alpha')()))));
  reponses.set('/c/b.json', fichier('b', 'Bêta'));
  clic('a');
  assert.match(a.textContent, /Chargement de la carte/);
  assert.deepEqual(ouvertes, [], 'pas d’ouverture avant le contenu');
  clic('b');
  await attendre();
  lacher();
  await attendre();
  await attendre();
  assert.deepEqual(ouvertes, ['carte-b']);
  assert.ok(b.classList.contains('est-ouverte') && !a.classList.contains('est-ouverte'));
  assert.equal(a.textContent, 'Alpha', 'la carte dépassée est gardée');
  assert.equal(globalThis.document.getElementById('mot-cle-b')?.textContent, 'x', 'ses bulles sont dans la page');
  clic('a');
  assert.deepEqual(ouvertes, ['carte-b', 'carte-a']);
  assert.deepEqual(demandes, ['/c/a.json', '/c/b.json'], 'jamais redemandée');

  // échec, puis « Réessayer »
  clic('c');
  await attendre();
  await attendre();
  assert.match(c.textContent, /n’a pas pu être chargée/);
  reponses.set('/c/c.json', fichier('c', 'Gamma'));
  cliquer(c.querySelector('[data-reessayer]'), zone);
  await attendre();
  await attendre();
  assert.equal(c.textContent, 'Gamma');
  assert.equal(ouvertes.at(-1), 'carte-c');

  // la coquille remplacée par la carte entière (mode modification) pendant sa demande, qui échoue ensuite : la carte se montre, sans message d’échec
  let couper;
  reponses.set('/c/d.json', () => new Promise((_, non) => (couper = () => non(new Error('réseau')))));
  clic('d');
  const entiere = el('article', { class: 'bcarte est-ouverte', id: 'carte-d', 'data-carte': 'd' }, el('h3', {}, 'Delta'));
  cartes[3].replaceWith(entiere);
  globalThis.document.dispatchEvent(new CustomEvent('bestiaire:rafraichir'));
  couper();
  await attendre();
  await attendre();
  assert.equal(entiere.textContent, 'Delta');
  assert.equal(ouvertes.at(-1), 'carte-d');

  // la recherche : le texte des cartes pas encore chargées vient du fichier ; une carte chargée donne le sien
  reponses.set('/c/recherche.json', bon({ 'carte-a': 'périmé', 'carte-b': 'périmé' }));
  saisie.value = 'gamma';
  saisie.dispatchEvent(new Event('input'));
  await new Promise((r) => setTimeout(r, 220));
  assert.deepEqual(demandes.filter((d) => d === '/c/recherche.json'), ['/c/recherche.json']);
  assert.deepEqual(lignes.map((l) => l.hidden), [true, true, false, true]);
});
