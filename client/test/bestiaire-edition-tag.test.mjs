// Le tag du portrait d'un monstre (mode modification, src/scripts/edition/bestiaire.mjs ; contrat C6, décision R447) : une image choisie part avec son tag
// dans un seul POST edition/, un tag changé seul est enregistré, et le badge sous les boutons le suit.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { htmlDuPortrait } from '../src/lib/bestiaire-portrait.mjs';
import { tagCourt } from '../src/lib/galerie.mjs';
import { attendre, el, fauxDocument } from './aide-faux-dom.mjs';

// les feuilles de style que Vite importe en texte (`?raw`) : vides ici
registerHooks({ load: (url, contexte, suite) => (url.includes('.css') ? { format: 'module', source: "export default '';", shortCircuit: true } : suite(url, contexte)) });

const CLE = { id: 'monstres/a' };
const IMAGE = 'data:image/webp;base64,AAAA';
const DU_SERVICE = { genre: 'artiste', nom: 'Un nom', proprietaire: null, liens: [] };

const document = fauxDocument(el('section', { 'data-bestiaire-tableau': '', 'data-prefixe': '' }));
globalThis.document = document;
const creer = document.createElement;
document.createElement = (nom) => (nom === 'canvas' ? { getContext: () => ({ drawImage() {} }), toDataURL: () => IMAGE } : creer(nom));
URL.createObjectURL = () => 'blob:essai';
URL.revokeObjectURL = () => {};
globalThis.Image = class {
  set src(_) {
    this.naturalWidth = 300;
    this.naturalHeight = 300;
    queueMicrotask(() => this.onload());
  }
};
const { bestiaire } = await import('../src/scripts/edition/bestiaire.mjs');

/** La carte ouverte d'un monstre, en mode modification, avec ou sans portrait ; `reponses` : ce que répond le service, par route. */
async function ouvrirUneCarte(portrait, reponses) {
  const modele = document.createElement('template');
  modele.innerHTML = htmlDuPortrait({ table: 'monstre', cle: CLE, nom: 'A', portrait }, { logo: 'logo.webp', adresse: (d) => d });
  const carte = el('article', { class: 'bcarte' }, modele.content.firstElementChild);
  document.body.append(carte);
  const appels = [];
  const annonces = [];
  const ed = {
    enEdition: true, page: 'bestiaire/', lignes: new Map(), editeurs: new Map(), appliquerLigne() {},
    annoncer: (texte, genre) => annonces.push([texte, genre]),
    appel: async (methode, route, corps) => {
      appels.push([route, corps]);
      return reponses(route, corps);
    },
  };
  bestiaire.debut(ed);
  document.dispatchEvent(new CustomEvent('bestiaire:carte-ouverte', { detail: { carte } }));
  for (let i = 0; i < 3; i += 1) await attendre();
  const outils = carte.querySelector('.ed-portrait');
  return {
    appels, annonces, outils,
    badge: () => outils.querySelector('.ed-portrait__tag').textContent,
    fermer: () => {
      bestiaire.fin();
      carte.remove();
    },
  };
}

/** La boîte ouverte : son image chargée, le genre coché, les champs saisis, puis validée et fermée. */
async function valider({ genre, nom } = {}) {
  for (let i = 0; i < 3; i += 1) await attendre();
  const d = document.getElementById('recadrage');
  const q = (id) => d.querySelector(`#${id}`);
  q('recadrage-vue').clientWidth = 200;
  Object.assign(q('recadrage-image'), { style: {}, naturalWidth: 300, naturalHeight: 300 });
  q('recadrage-image').onload();
  if (genre) {
    const radio = d.querySelectorAll('input[type="radio"]').find((r) => r.value === genre);
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
  }
  if (nom !== undefined) {
    const champ = d.querySelector(`[name="tag-${genre}"]`);
    champ.value = nom;
    champ.dispatchEvent(new Event('input'));
  }
  q('recadrage-formulaire').onsubmit({ preventDefault() {} });
  d.onclose();
  for (let i = 0; i < 3; i += 1) await attendre();
}

test('R447 : une image choisie part avec son tag, dans un seul envoi ; le badge le montre', async () => {
  const c = await ouvrirUneCarte(null, () => ({ modifications: 1, galerie: 1, lignes: [] }));
  assert.equal(c.badge(), '');
  assert.deepEqual(c.appels, [], 'sans portrait, rien à lire');
  const fichier = c.outils.querySelector('input');
  fichier.files = [{}];
  fichier.dispatchEvent(new Event('change'));
  await valider({ genre: 'artiste' });
  const tag = { genre: 'artiste', nom: null, proprietaire: null, liens: [] };
  assert.equal(c.appels.length, 1);
  const [route, corps] = c.appels[0];
  assert.equal(route, 'edition/');
  assert.equal(corps.operations.length, 1);
  assert.equal(corps.operations[0].valeurs.portrait, IMAGE);
  assert.deepEqual(corps.galerie, [{ table: 'monstre', cle: CLE, tag }]);
  assert.equal(c.badge(), tagCourt(tag));
  c.fermer();
});

test('le tag est lu à l’ouverture de la carte, sans l’image ; le changer seul est dit enregistré', async () => {
  const c = await ouvrirUneCarte({ donnees: IMAGE }, (route, corps) => {
    if (route !== 'edition/portrait/') return { modifications: 0, galerie: 1, lignes: [] };
    return corps.sans_image ? { table: 'monstre', cle: CLE, tag: DU_SERVICE } : { portrait: IMAGE, portrait_x: 0.5, portrait_y: 0.5, portrait_zoom: 1, tag: DU_SERVICE };
  });
  assert.deepEqual(c.appels, [['edition/portrait/', { table: 'monstre', cle: CLE, sans_image: true }]]);
  assert.equal(c.badge(), tagCourt(DU_SERVICE));
  c.outils.querySelector('[data-action="recadrer"]').dispatchEvent(new Event('click'));
  await valider({ genre: 'ia', nom: 'Un outil' });
  const tag = { genre: 'ia', nom: 'Un outil', proprietaire: null, liens: [] };
  assert.deepEqual(c.appels.at(-1)[1].galerie, [{ table: 'monstre', cle: CLE, tag }]);
  assert.equal(c.annonces.length, 1);
  assert.doesNotMatch(c.annonces[0][0], /Rien n’a changé/);
  assert.equal(c.badge(), tagCourt(tag));
  c.fermer();
});

/** La boîte ouverte, fermée sans valider. */
async function annuler() {
  for (let i = 0; i < 3; i += 1) await attendre();
  document.getElementById('recadrage').onclose();
  for (let i = 0; i < 3; i += 1) await attendre();
}

test('R447 : boîte annulée, rien n’est enregistré', async () => {
  const c = await ouvrirUneCarte(null, () => ({ modifications: 1, lignes: [] }));
  const fichier = c.outils.querySelector('input');
  fichier.files = [{}];
  fichier.dispatchEvent(new Event('change'));
  await annuler();
  assert.deepEqual(c.appels, []);
  assert.equal(c.badge(), '');
  c.fermer();
});

test('« Modifier » : le badge suit le tag que le service vient de rendre, même si la boîte est annulée', async () => {
  const change = { ...DU_SERVICE, nom: 'Changé ailleurs' };
  const c = await ouvrirUneCarte({ donnees: IMAGE }, (route, corps) => (corps.sans_image
    ? { tag: DU_SERVICE }
    : { portrait: IMAGE, portrait_x: 0.5, portrait_y: 0.5, portrait_zoom: 1, tag: change }));
  assert.equal(c.badge(), tagCourt(DU_SERVICE));
  c.outils.querySelector('[data-action="recadrer"]').dispatchEvent(new Event('click'));
  await annuler();
  assert.equal(c.badge(), tagCourt(change));
  assert.equal(c.appels.some(([route]) => route === 'edition/'), false);
  c.fermer();
});

test('cadrage seul : le tag inchangé ne part pas ; ✕ retire aussi le badge', async () => {
  const c = await ouvrirUneCarte({ donnees: IMAGE }, (route) => (route === 'edition/portrait/'
    ? { portrait: IMAGE, portrait_x: 0.5, portrait_y: 0.5, portrait_zoom: 1, tag: DU_SERVICE }
    : { modifications: 1, lignes: [] }));
  c.outils.querySelector('[data-action="recadrer"]').dispatchEvent(new Event('click'));
  await valider();
  assert.equal('galerie' in c.appels.at(-1)[1], false);
  assert.equal(c.badge(), tagCourt(DU_SERVICE));
  globalThis.confirm = () => true;
  c.outils.querySelector('[data-action="retirer"]').dispatchEvent(new Event('click'));
  for (let i = 0; i < 3; i += 1) await attendre();
  assert.equal('galerie' in c.appels.at(-1)[1], false);
  assert.equal(c.badge(), '');
  c.fermer();
});
