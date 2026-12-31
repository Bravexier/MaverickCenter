// Le dessin d'un objet légendaire : légende, image montrée ou non, et le script de la fiche. Images fabriquées ici, aucun texte du contenu.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tagLong } from '../src/lib/galerie.mjs';
import { altDuDessin, imageDuDessin, legendeDuDessin } from '../src/lib/objets-legendaires-illustration.mjs';

const artiste = (nom) => ({ genre: 'artiste', nom, proprietaire: null, liens: [] });
const ID = 'illustration:0123456789abcdef';
const image = (plus = {}) => ({ id: ID, titre: 'Un titre', tag: artiste('Mira'), empreinte: '0123456789abcdef', floutee: false, retiree: false, ...plus });

test('légende : « Dessin de … », élidé devant une voyelle même accentuée ; artiste inconnu et IA portent le texte du tag', () => {
  assert.equal(legendeDuDessin(artiste('Aela')), 'Dessin d’Aela');
  assert.equal(legendeDuDessin(artiste('Élise')), 'Dessin d’Élise');
  assert.equal(legendeDuDessin(artiste('oriane')), 'Dessin d’oriane');
  assert.equal(legendeDuDessin(artiste('Mira')), 'Dessin de Mira');
  assert.equal(legendeDuDessin(artiste(null)), tagLong(artiste(null)));
  const ia = { genre: 'ia', nom: 'Outil', proprietaire: 'Essai', liens: [] };
  assert.equal(legendeDuDessin(ia), tagLong(ia));
  assert.ok(!legendeDuDessin(ia).startsWith('Dessin'));
});

test('image : celle de l’identifiant, jamais absente, floutée ou retirée ; le texte de remplacement dit le titre et l’auteur', () => {
  assert.equal(imageDuDessin([image({ id: 'illustration:autre' }), image()], ID).id, ID);
  for (const liste of [[], undefined, [image({ floutee: true })], [image({ retiree: true })], [image({ empreinte: null })]]) assert.equal(imageDuDessin(liste, ID), null);
  assert.equal(altDuDessin(image(), 'L’objet'), 'Un titre, Dessin de Mira');
  assert.equal(altDuDessin(image({ titre: null }), 'L’objet'), 'L’objet, Dessin de Mira');
});

test('script de la fiche : la figure reste cachée sans image à montrer ou sans service, et se montre quand l’image est chargée', async (t) => {
  const avant = { document: globalThis.document, fetch: globalThis.fetch };
  t.after(() => Object.assign(globalThis, avant));
  let essai = 0;
  const lancer = async (reponse) => {
    const ecoutes = {};
    const img = { addEventListener: (nom, f) => { ecoutes[nom] = f; } };
    const legende = {};
    const figure = { hidden: true, dataset: { objDessin: ID, nom: 'L’objet', api: '/api/' }, querySelector: (s) => (s === 'img' ? img : legende) };
    const demandes = [];
    globalThis.document = { querySelector: () => figure };
    globalThis.fetch = async (adresse) => { demandes.push(adresse); return reponse(); };
    essai += 1;
    await import(`../src/scripts/objets-illustration.mjs?essai=${essai}`);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(demandes, ['/api/galerie/']);
    return { figure, img, legende, ecoutes };
  };
  const rend = (images) => () => ({ ok: true, json: async () => ({ images }) });
  for (const reponse of [rend([]), rend([image({ floutee: true })]), () => ({ ok: false }), () => { throw new TypeError('hors ligne'); }]) {
    const { figure, img } = await lancer(reponse);
    assert.equal(figure.hidden, true);
    assert.equal(img.src, undefined);
  }
  const { figure, img, legende, ecoutes } = await lancer(rend([image()]));
  assert.equal(img.src, `/api/galerie/${encodeURIComponent(ID)}/image/?v=0123456789abcdef`);
  assert.equal(legende.textContent, 'Dessin de Mira');
  assert.equal(figure.hidden, true, 'cachée tant que l’image n’est pas là');
  ecoutes.load();
  assert.equal(figure.hidden, false);
});
