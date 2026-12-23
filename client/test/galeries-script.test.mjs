// La page Galeries dans un faux navigateur (src/scripts/galeries.mjs ; R447 à R449, R454) : le service est simulé selon ses routes (/api/galerie/).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { adresseCourte, tagCourt } from '../src/lib/galerie.mjs';
import { RAISONS, phrasesDeLaSuppression, texteDeLaProvenance } from '../src/lib/galerie-mur.mjs';
import { Element, attendre, cliquer, el, fauxDocument } from './aide-faux-dom.mjs';

// le faux DOM ne suit pas le focus : il est noté ici
Element.prototype.focus = function focus() {
  let racine = this;
  while (racine.parentElement) racine = racine.parentElement;
  racine.activeElement = this;
};

// les feuilles de style que Vite importe en texte (`?raw`) : vides ici
registerHooks({ load: (url, contexte, suite) => (url.includes('.css') ? { format: 'module', source: "export default '';", shortCircuit: true } : suite(url, contexte)) });

const image = (id, plus = {}) => ({
  id, provenance: 'pretire', titre: `Titre ${id}`, de: { id: '1', nom: `Nom ${id}` }, a_moi: false, monstres: [], bestiaire: null, tag: { genre: 'artiste', nom: 'Un nom', proprietaire: null, liens: [] }, lien_texte: null,
  floutee: false, retiree: false, largeur: 400, hauteur: 600, empreinte: 'aaaa', fichier: null, vignette: false, mise_en_ligne: { le: null, par: null, par_moi: false }, version: 'v1',
  modifiable: true, floutable: true, supprimable: true, totale: { possible: true, raison: null, efface: { fiches: 3, bestiaire: false }, reste: { fiches: 1, bestiaire: false } }, ...plus,
});
const PORTRAIT = image('portrait:aaaa', { tag: { genre: 'artiste', nom: 'Un nom', proprietaire: null, liens: ['https://www.exemple.fr/page/'] } });
const ECU = image('site:ecu-feu', { provenance: 'ecu', de: null, fichier: 'ecus/feu-relief.svg', empreinte: null, tag: { genre: 'ia', nom: 'Claude', proprietaire: 'P', liens: [] },
  totale: { possible: false, raison: 'code', efface: null, reste: null } });

let numero = 0;
/** La page montée comme pages/galeries.astro, le script chargé à neuf, `service(methode, chemin, corps)` → { statut, corps, retry_apres }. */
async function monter({ images = [PORTRAIT, ECU], ajouter = false, service = () => ({ statut: 500 }), panne = false, attente = null, recherche = '' } = {}) {
  const bouton = (g) => el('button', { type: 'button', 'data-genre': g }, el('small', {}));
  const racine = el('div', { class: 'galeries', 'data-api': '/api/', 'data-base': '/' },
    el('button', { id: 'ajouter', hidden: '' }), el('input', { id: 'fichiers', type: 'file' }),
    el('div', { id: 'filtres' }, el('div', { id: 'genres' }, bouton(''), bouton('artiste'), bouton('ia')), el('input', { id: 'cherche' }), el('select', { id: 'lieu' }), el('div', { id: 'noms' })),
    el('p', { id: 'compte' }, 'Chargement…'), el('ul', { id: 'mur' }), el('div', { id: 'vide', hidden: '' }, el('button', {})), el('p', { id: 'indisponible', hidden: '' }),
    el('dialog', { id: 'visionneuse' }), el('dialog', { id: 'ajout' }));
  const document = fauxDocument(racine);
  const appels = [];
  globalThis.document = document;
  globalThis.location = { search: recherche };
  globalThis.fetch = async (adresse, options = {}) => {
    const appel = { methode: options.method ?? 'GET', chemin: adresse, corps: options.body && JSON.parse(options.body), entetes: options.headers };
    appels.push(appel);
    if (panne) throw new TypeError('hors ligne');
    if (attente && appel.methode === 'GET') await attente;
    const r = adresse === '/api/galerie/' && appel.methode === 'GET' ? { statut: 200, corps: { ajouter, images: structuredClone(images) } } : await service(appel.methode, adresse, appel.corps);
    return { ok: r.statut < 300, status: r.statut, json: async () => r.corps, headers: { get: (nom) => (nom === 'Retry-After' ? r.retry_apres ?? null : null) } };
  };
  await import(`../src/scripts/galeries.mjs?${(numero += 1)}`);
  await repos();
  const $ = (s) => document.querySelector(s);
  return { document, $, appels, tous: (s) => document.querySelectorAll(s) };
}
const repos = async () => { for (let i = 0; i < 5; i += 1) await attendre(); };
const par = (racine, texte) => racine.querySelectorAll('button').find((b) => b.textContent === texte);
const appuyer = async (cible) => { cliquer(cible); await repos(); };
const tuile = (p, id) => p.$(`li[data-id="${id}"] button`);

test('la liste est rendue avec ses badges ; le bouton d’ajout seulement si le service l’accorde', async () => {
  const p = await monter();
  assert.equal(p.appels[0].chemin, '/api/galerie/');
  assert.equal(p.tous('#mur li').length, 2);
  assert.deepEqual(p.tous('#mur .tag-image').map((b) => b.textContent), [tagCourt(PORTRAIT.tag), tagCourt(ECU.tag)]);
  assert.equal(p.$('#compte').textContent, '2 images');
  assert.equal(p.$('#ajouter').hidden, true);
  assert.equal(tuile(p, PORTRAIT.id).querySelector('img').getAttribute('src'), '/api/galerie/portrait%3Aaaaa/image/?v=aaaa');
  assert.equal(tuile(p, ECU.id).querySelector('img').getAttribute('src'), '/ecus/feu-relief.svg');
  assert.equal(tuile(p, ECU.id).classList.contains('sombre'), true);
  assert.equal((await monter({ ajouter: true })).$('#ajouter').hidden, false);
});

test('service en panne : #indisponible, sans filtres', async () => {
  const p = await monter({ panne: true });
  assert.equal(p.$('#indisponible').hidden, false);
  assert.equal(p.$('#filtres').hidden, true);
  assert.equal(p.$('#compte').hidden, true);
});

test('un filtre cache les tuiles sans les reconstruire', async () => {
  const p = await monter();
  const avant = p.$('li[data-id="portrait:aaaa"]');
  await appuyer(p.$('[data-genre="ia"]'));
  assert.equal(p.$('li[data-id="portrait:aaaa"]'), avant);
  assert.equal(avant.hidden, true);
  assert.equal(p.$('#compte').textContent, '1 image sur 2');
});

test('image en grand : provenance, lien en adresse courte ; aucun bouton sans droit', async () => {
  const sansDroit = { ...PORTRAIT, modifiable: false, floutable: false, supprimable: false, totale: null };
  const p = await monter({ images: [sansDroit] });
  await appuyer(tuile(p, PORTRAIT.id));
  const vis = p.$('#visionneuse');
  assert.ok(vis.textContent.includes(texteDeLaProvenance(PORTRAIT)));
  const lien = vis.querySelector('a');
  assert.equal(lien.textContent, adresseCourte(PORTRAIT.tag.liens[0]));
  assert.equal(lien.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(lien.getAttribute('target'), '_blank');
  assert.equal(par(vis, 'Modifier le tag'), undefined);
  assert.equal(par(vis, 'Supprimer'), undefined);
  assert.ok(!vis.textContent.includes('Mise en ligne'), 'compte inconnu : pas de ligne');
});

test('image floutée : en clair depuis sa vignette, floutée quand on l’atteint autrement', async () => {
  const floutee = { ...PORTRAIT, floutee: true };
  const p = await monter({ images: [floutee] });
  assert.equal(tuile(p, floutee.id).classList.contains('voile'), true);
  await appuyer(tuile(p, floutee.id));
  assert.equal(par(p.$('#visionneuse'), 'Nudité : cliquer pour voir'), undefined);
  const q = await monter({ images: [floutee], recherche: '?image=portrait%3Aaaaa' });
  assert.ok(q.$('#visionneuse').querySelector('.visionneuse__scene img.voile'), 'atteinte par son adresse : floutée');
  await appuyer(par(q.$('#visionneuse'), 'Nudité : cliquer pour voir'));
  assert.equal(q.$('#visionneuse').querySelector('.voile'), null);
  const r = await monter({ images: [floutee, { ...ECU, floutee: true }] });
  await appuyer(tuile(r, floutee.id));
  await appuyer(r.$('.visionneuse__sens--apres'));
  assert.ok(r.$('#visionneuse').querySelector('.visionneuse__scene img.voile'), 'atteinte par les flèches : floutée');
});

test('« Nudité : cliquer pour voir » pendant une correction : la saisie reste', async () => {
  const p = await monter({ images: [{ ...PORTRAIT, floutee: true }], recherche: '?image=portrait%3Aaaaa' });
  const vis = p.$('#visionneuse');
  await appuyer(par(vis, 'Modifier le tag'));
  vis.querySelector('[name="tag-artiste"]').value = 'Saisie en cours';
  await appuyer(par(vis, 'Nudité : cliquer pour voir'));
  assert.equal(vis.querySelector('[name="tag-artiste"]').value, 'Saisie en cours');
  assert.equal(vis.querySelector('.voile'), null);
  assert.equal(par(vis, 'Nudité : cliquer pour voir'), undefined);
});

test('« Nudité : flouter l’image » seulement si `floutable`', async () => {
  const p = await monter({ images: [{ ...PORTRAIT, floutable: false }] });
  await appuyer(tuile(p, PORTRAIT.id));
  await appuyer(par(p.$('#visionneuse'), 'Modifier le tag'));
  assert.equal(p.$('#visionneuse').querySelector('[name="tag-flou"]'), null);
});

/** Un évènement du pointeur écouté sur `boite`, parti de `cible`. */
const pointer = (type, boite, cible) => {
  const e = new Event(type);
  Object.defineProperty(e, 'target', { value: cible });
  boite.dispatchEvent(e);
};

test('le fond ferme la boîte, pas une sélection commencée dedans et relâchée dehors', async () => {
  const p = await monter();
  for (const id of ['#visionneuse', '#ajout']) {
    const boite = p.$(id);
    let fermetures = 0;
    boite.addEventListener('close', () => { fermetures += 1; });
    pointer('pointerdown', boite, p.$('#cherche'));
    pointer('click', boite, boite);
    assert.equal(fermetures, 0, id);
    pointer('pointerdown', boite, boite);
    pointer('click', boite, boite);
    assert.equal(fermetures, 1, id);
  }
});

test('boîte fermée : le focus revient à la vignette, même refaite ; à la recherche si elle n’est plus montrée', async () => {
  const p = await monter({ service: (methode) => ({ statut: 200, corps: methode === 'PUT' ? { image: { ...PORTRAIT, floutee: true, version: 'v2' } } : { supprimee: PORTRAIT.id } }) });
  const vis = p.$('#visionneuse');
  const avant = tuile(p, PORTRAIT.id);
  await appuyer(avant);
  await appuyer(par(vis, 'Modifier le tag'));
  vis.querySelector('[name="tag-flou"]').checked = true;
  vis.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await repos();
  assert.notEqual(tuile(p, PORTRAIT.id), avant);
  vis.close();
  assert.equal(p.document.activeElement, tuile(p, PORTRAIT.id));
  await appuyer(tuile(p, PORTRAIT.id));
  await appuyer(par(vis, 'Supprimer'));
  await appuyer(par(vis, 'Supprimer'));
  assert.equal(p.document.activeElement, p.$('#cherche'));
});

test('« Image suivante » au clavier : le focus reste sur la flèche, qui dit l’image atteinte', async () => {
  const p = await monter({ images: ['a', 'b', 'c'].map((n) => image(`portrait:${n}`, { empreinte: n })) });
  const vis = p.$('#visionneuse');
  const fleche = (sens) => vis.querySelector(`.visionneuse__sens--${sens}`);
  const description = (e) => e.getAttribute('aria-describedby').split(' ').map((id) => vis.querySelector(`#${id}`).textContent).join(' ');
  await appuyer(tuile(p, 'portrait:a'));
  const depart = vis.querySelector('h2').textContent;
  assert.equal(p.document.activeElement.getAttribute('aria-label'), 'Fermer');
  for (const sens of ['apres', 'apres', 'avant']) {
    fleche(sens).focus();
    await appuyer(fleche(sens));
    assert.equal(p.document.activeElement, fleche(sens));
    assert.ok(description(fleche(sens)).includes(vis.querySelector('h2').textContent));
    assert.match(description(fleche(sens)), /\d sur 3/);
  }
  assert.notEqual(vis.querySelector('h2').textContent, depart);
});

test('« Supprimer » au clavier : la case si elle est libre, sinon « Annuler »', async () => {
  globalThis.matchMedia = () => ({ matches: true });
  const p = await monter();
  const vis = p.$('#visionneuse');
  await appuyer(tuile(p, ECU.id));
  await appuyer(par(vis, 'Supprimer'));
  assert.equal(p.document.activeElement, par(vis, 'Annuler'));
  vis.close();
  await appuyer(tuile(p, PORTRAIT.id));
  await appuyer(par(vis, 'Supprimer'));
  assert.equal(p.document.activeElement, vis.querySelector('input[type="checkbox"]'));
  delete globalThis.matchMedia;
});

test('le choix d’un nom garde le focus sur sa puce', async () => {
  const p = await monter();
  const cle = p.$('#noms button').dataset.cle;
  await appuyer(p.$('#noms button'));
  assert.equal(p.document.activeElement.dataset.cle, cle);
  assert.equal(p.document.activeElement.parentElement, p.$('#noms'));
});

test('service lent : une écriture par image, bouton grisé ; la réponse ne ferme ni ne dit rien sur une autre image', async () => {
  const reponses = [];
  const p = await monter({ service: () => new Promise((r) => { reponses.push(r); }) });
  const vis = p.$('#visionneuse');
  let fermetures = 0;
  vis.addEventListener('close', () => { fermetures += 1; });
  const corriger = async (id) => {
    await appuyer(tuile(p, id));
    await appuyer(par(vis, 'Modifier le tag'));
    vis.querySelector('[name="tag-liens"]').value = 'https://exemple.fr/';
    vis.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await repos();
  };
  await corriger(PORTRAIT.id);
  assert.equal(par(vis, 'Enregistrer').disabled, true);
  vis.close();
  await corriger(ECU.id);
  assert.equal(p.appels.filter((a) => a.methode === 'PUT').length, 2, 'les deux partent');
  reponses[0]({ statut: 200, corps: { image: { ...PORTRAIT, version: 'v2' } } });
  await repos();
  assert.ok(!p.$('.galeries').textContent.includes('Tag enregistré.'), 'pas dans la boîte d’une autre image');
  assert.equal(par(vis, 'Enregistrer').disabled, true, 'la sienne attend encore');
  reponses[1]({ statut: 500, corps: { erreur: 'Refusée.' } });
  await repos();
  assert.equal(par(vis, 'Enregistrer').disabled, false);
  // une suppression lente ne ferme pas la boîte d'une autre image
  vis.close();
  await appuyer(tuile(p, PORTRAIT.id));
  await appuyer(par(vis, 'Supprimer'));
  await appuyer(par(vis, 'Supprimer'));
  vis.close();
  await appuyer(tuile(p, ECU.id));
  const avant = fermetures;
  reponses[2]({ statut: 200, corps: { supprimee: PORTRAIT.id } });
  await repos();
  assert.equal(fermetures, avant);
});

test('avant la réponse, rien n’est peint ; les dessins des boutons sont déjà là', async () => {
  let arriver;
  const p = await monter({ attente: new Promise((r) => { arriver = r; }) });
  assert.ok(p.$('style[data-tag-image]'));
  p.$('#cherche').value = 'dragon';
  p.$('#cherche').dispatchEvent(new Event('input'));
  assert.equal(p.$('#compte').textContent, 'Chargement…');
  assert.equal(p.$('#vide').hidden, true);
  arriver();
  await repos();
  assert.equal(p.$('#compte').textContent, '0 image sur 2', 'la saisie faite pendant l’attente s’applique');
});

test('image déjà retirée : « Supprimer » ne propose que la suppression totale', async () => {
  const p = await monter({ images: [{ ...PORTRAIT, retiree: true }], recherche: '?image=portrait%3Aaaaa', service: () => ({ statut: 200, corps: { supprimee: PORTRAIT.id } }) });
  const vis = p.$('#visionneuse');
  await appuyer(par(vis, 'Supprimer'));
  const coche = vis.querySelector('input[type="checkbox"]');
  assert.equal(coche.checked, true);
  assert.equal(coche.disabled, true);
  await appuyer(par(vis, 'Supprimer'));
  assert.equal(p.appels[1].chemin, '/api/galerie/portrait%3Aaaaa/?totale=1');
});

test('retrait puis « Annuler » : PUT { version, retiree: false } avec la version reçue', async () => {
  const p = await monter({ service: (methode, chemin, corps) => ({ statut: 200, corps: { image: { ...PORTRAIT, retiree: methode === 'DELETE', version: methode === 'DELETE' ? 'v2' : 'v3' } } }) });
  await appuyer(tuile(p, PORTRAIT.id));
  await appuyer(par(p.$('#visionneuse'), 'Supprimer'));
  await appuyer(par(p.$('#visionneuse'), 'Supprimer'));
  assert.deepEqual([p.appels[1].methode, p.appels[1].chemin, p.appels[1].corps], ['DELETE', '/api/galerie/portrait%3Aaaaa/', { version: 'v1' }]);
  assert.equal(p.appels[1].entetes['Content-Type'], 'application/json');
  assert.equal(p.$('li[data-id="portrait:aaaa"]').hidden, true);
  assert.ok(p.$('.toast').textContent.includes('Image retirée de la galerie.'));
  await appuyer(par(p.$('.toast'), 'Annuler'));
  assert.deepEqual([p.appels[2].methode, p.appels[2].corps], ['PUT', { version: 'v2', retiree: false }]);
  assert.equal(p.$('li[data-id="portrait:aaaa"]').hidden, false);
});

test('suppression totale : la boîte dit ce que l’image quitte et ce qui la garde', async () => {
  const p = await monter({ service: () => ({ statut: 200, corps: { supprimee: PORTRAIT.id } }) });
  await appuyer(tuile(p, PORTRAIT.id));
  const vis = p.$('#visionneuse');
  await appuyer(par(vis, 'Supprimer'));
  const phrases = phrasesDeLaSuppression(PORTRAIT);
  assert.ok(vis.textContent.includes(phrases.simple));
  const coche = vis.querySelector('input[type="checkbox"]');
  assert.equal(coche.disabled, false);
  coche.checked = true;
  coche.dispatchEvent(new Event('change'));
  assert.ok(vis.textContent.includes(phrases.totale));
  await appuyer(par(vis, 'Supprimer'));
  assert.equal(p.appels[1].chemin, '/api/galerie/portrait%3Aaaaa/?totale=1');
  assert.equal(p.$('li[data-id="portrait:aaaa"]'), null);
  assert.ok(p.$('.toast').textContent.includes('Image supprimée, sauf là où elle reste.'));
});

test('écu : case grisée avec sa raison', async () => {
  const p = await monter();
  await appuyer(tuile(p, ECU.id));
  const vis = p.$('#visionneuse');
  await appuyer(par(vis, 'Supprimer'));
  const coche = vis.querySelector('input[type="checkbox"]');
  assert.equal(coche.disabled, true);
  assert.equal(coche.checked, false);
  assert.ok(vis.textContent.includes(phrasesDeLaSuppression(ECU).raison));
});

test('409 : l’image rendue remplace l’ancienne et l’avis le dit', async () => {
  const neuve = { ...PORTRAIT, titre: 'Changée ailleurs', version: 'v9' };
  const p = await monter({ service: () => ({ statut: 409, corps: { erreur: 'La galerie a changé.', image: neuve } }) });
  await appuyer(tuile(p, PORTRAIT.id));
  await appuyer(par(p.$('#visionneuse'), 'Supprimer'));
  p.$('#visionneuse').open = true;
  await appuyer(par(p.$('#visionneuse'), 'Supprimer'));
  assert.ok(tuile(p, PORTRAIT.id).textContent.includes(neuve.titre));
  assert.equal(p.$('#visionneuse .toast').textContent, 'La galerie a changé.', 'boîte ouverte : l’avis y entre');
});

test('modifier le tag : seuls les champs changés partent, avec la version', async () => {
  const p = await monter({ service: (methode, chemin, corps) => ({ statut: 200, corps: { image: { ...PORTRAIT, floutee: corps.floutee, version: 'v2' } } }) });
  await appuyer(tuile(p, PORTRAIT.id));
  const vis = p.$('#visionneuse');
  await appuyer(par(vis, 'Modifier le tag'));
  assert.equal(vis.querySelector('[name="tag-titre"]'), null, 'le titre ne se change que sur une illustration');
  vis.querySelector('[name="tag-flou"]').checked = true;
  vis.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await repos();
  assert.deepEqual([p.appels[1].methode, p.appels[1].corps], ['PUT', { version: 'v1', floutee: true }]);
  assert.ok(vis.parentElement.textContent.includes('Tag enregistré.'));
});

test('?image=<id> ouvre cette image ; une image absente n’ouvre rien', async () => {
  const p = await monter({ recherche: '?image=site%3Aecu-feu' });
  assert.ok(p.$('#visionneuse').textContent.includes(ECU.titre));
  assert.equal((await monter({ recherche: '?image=absente' })).$('#visionneuse').textContent, '');
});

test('ajout : deux réductions par fichier, une image par envoi ; la refusée reste dans la boîte avec sa raison', async () => {
  let envois = 0;
  const p = await monter({
    ajouter: true,
    service: (methode, chemin, corps) => ((envois += 1) === 2 ? { statut: 400, corps: { erreur: 'Refusée.' } } : { statut: 201, corps: { image: image('illustration:bbbb', { provenance: 'illustration', titre: corps.titre }) } }),
  });
  const revoquees = [];
  const apercus = [];
  URL.createObjectURL = (f) => { const u = `blob:${apercus.length}`; apercus.push({ nom: f.name, u }); return u; };
  URL.revokeObjectURL = (u) => revoquees.push(u);
  globalThis.Image = class { naturalWidth = 3000; naturalHeight = 1500; set src(_) { queueMicrotask(() => this.onload()); } };
  const creer = p.document.createElement;
  p.document.createElement = (nom) => (nom === 'canvas' ? { getContext: () => ({ drawImage() {} }), toDataURL: (type) => `data:${type};base64,AAAA` } : creer(nom));
  const fichiers = p.$('#fichiers');
  fichiers.files = [{ name: 'dragon_rouge.png' }, { name: 'IMG_1.jpg' }];
  fichiers.dispatchEvent(new Event('change'));
  await repos();
  const boite = p.$('#ajout');
  assert.ok(boite.textContent.includes('Ajouter 2 images'));
  const valider = par(boite, 'Ajouter les 2 images');
  assert.equal(valider.disabled, true, 'aucun genre coché');
  const radio = boite.querySelector('input[value="ia"]');
  radio.checked = true;
  radio.dispatchEvent(new Event('change'));
  assert.equal(valider.disabled, false);
  boite.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await repos();
  const posts = p.appels.filter((a) => a.methode === 'POST');
  assert.deepEqual(posts.map((a) => a.corps.titre), ['dragon rouge', null]);
  assert.deepEqual(Object.keys(posts[0].corps), ['image', 'vignette', 'titre', 'tag', 'floutee']);
  assert.equal(p.tous('#mur li')[0].dataset.id, 'illustration:bbbb', 'en tête');
  assert.ok(boite.textContent.includes('Refusée.'));
  assert.ok(boite.textContent.includes('1 image n’a pas été ajoutée.'));
  assert.equal(valider.textContent, 'Ajouter l’image');
  // le premier des deux aperçus de la boîte est libéré (envoyé), le second attend la fermeture
  const reste = apercus.find((a) => a.nom === 'IMG_1.jpg').u;
  assert.equal(revoquees.includes(reste), false);
  boite.close();
  assert.ok(revoquees.includes(reste), 'l’aperçu est libéré à la fermeture');
});

/** La boîte d'ajout, remplie de ces fichiers, genre coché, envoyée ; les images se « réduisent » sans navigateur. */
async function ajouterDesImages(p, noms) {
  URL.createObjectURL = (f) => `blob:${f.name}`;
  URL.revokeObjectURL = () => {};
  globalThis.Image = class { naturalWidth = 300; naturalHeight = 150; set src(_) { queueMicrotask(() => this.onload()); } };
  const creer = p.document.createElement;
  p.document.createElement = (nom) => (nom === 'canvas' ? { getContext: () => ({ drawImage() {} }), toDataURL: (type) => `data:${type};base64,AAAA` } : creer(nom));
  p.$('#fichiers').files = noms.map((name) => ({ name }));
  p.$('#fichiers').dispatchEvent(new Event('change'));
  await repos();
  const boite = p.$('#ajout');
  const radio = boite.querySelector('input[value="ia"]');
  radio.checked = true;
  radio.dispatchEvent(new Event('change'));
  boite.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await repos();
}

test('ajout au 429 : la page attend `Retry-After`, le dit, et reprend la même image', async () => {
  let envois = 0;
  const p = await monter({
    ajouter: true,
    service: () => ((envois += 1) === 1 ? { statut: 429, corps: {}, retry_apres: '42' } : { statut: 201, corps: { image: image('illustration:cccc', { provenance: 'illustration' }) } }),
  });
  const vrai = globalThis.setTimeout;
  const attentes = [];
  globalThis.setTimeout = (action, ms, ...reste) => {
    if (ms < 10000) return vrai(action, ms, ...reste);
    attentes.push([ms, p.$('.ajout__etat').textContent]);
    return vrai(action, 0);
  };
  try {
    await ajouterDesImages(p, ['a.png']);
  } finally {
    globalThis.setTimeout = vrai;
  }
  assert.deepEqual(attentes.map(([ms]) => ms), [42000]);
  assert.ok(attentes[0][1].includes('reprise dans 42 s'));
  assert.equal(envois, 2);
});

test('ajout d’une image déjà là : elle n’est pas annoncée comme ajoutée', async () => {
  let envois = 0;
  const neuve = image('illustration:dddd', { provenance: 'illustration' });
  const p = await monter({ ajouter: true, service: () => ((envois += 1) === 1 ? { statut: 201, corps: { image: neuve } } : { statut: 200, corps: { image: neuve, deja: true } }) });
  await ajouterDesImages(p, ['a.png', 'a.png']);
  assert.equal(p.$('.toast').textContent, '1 image ajoutée à la galerie. 1 image était déjà dans la galerie : elle n’a pas changé.');
  const q = await monter({ ajouter: true, service: () => ({ statut: 200, corps: { image: neuve, deja: true } }) });
  await ajouterDesImages(q, ['a.png']);
  assert.equal(q.$('.toast').textContent, '1 image était déjà dans la galerie : elle n’a pas changé.');
});

/* ---- l'ajout au bestiaire (R457) ---- */
const ILLUSTRATION = image('illustration:eeee', { provenance: 'illustration', titre: 'ogre', de: null, bestiaire: { possible: true, raison: null } });
const ESPECES = [
  { nom: 'Loup', cartes: [{ table: 'monstre_espece', id: 'loup', nom: 'Loup', portrait: null }] },
  { nom: 'Ogre', cartes: [{ table: 'monstre', id: 'ogre-1', nom: 'Ogre I', portrait: null }, { table: 'monstre', id: 'ogre-2', nom: 'Ogre II', portrait: 'ffff' }] },
];
/** La page, l'illustration ouverte sur le choix des monstres ; `reponse` : ce que rend l'ajout. */
async function choisirUnMonstre({ images = [ILLUSTRATION, PORTRAIT], reponse, monstres = { statut: 200, corps: { especes: ESPECES } } } = {}) {
  const p = await monter({ images, service: (methode) => (methode === 'GET' ? structuredClone(monstres) : reponse) });
  await appuyer(tuile(p, ILLUSTRATION.id));
  const vis = p.$('#visionneuse');
  await appuyer(par(vis, 'Ajouter au bestiaire'));
  const cases = (type) => vis.querySelectorAll(`input[type="${type}"]`);
  return {
    ...p, vis, cases,
    libelles: (type) => cases(type).filter((c) => !c.parentElement.hidden).map((c) => c.parentElement.textContent),
    posts: () => p.appels.filter((a) => a.methode === 'POST'),
    /** Le portrait cadré : `valide` faux ferme la boîte sans valider. */
    cadrer: async (valide = true) => {
      vis.querySelector('form').dispatchEvent(new Event('submit'));
      const d = p.document.getElementById('recadrage');
      const q = (id) => d.querySelector(`#${id}`);
      q('recadrage-vue').clientWidth = 200;
      Object.assign(q('recadrage-image'), { style: {}, naturalWidth: 300, naturalHeight: 300 });
      q('recadrage-image').onload();
      if (valide) q('recadrage-formulaire').onsubmit({ preventDefault() {} });
      d.onclose?.();
      await repos();
      return d;
    },
  };
}

test('R457 : « Ajouter au bestiaire » si le service le propose, grisé avec sa raison ; le panneau dit les monstres', async () => {
  const floutee = image('illustration:ffff', { provenance: 'illustration', bestiaire: { possible: false, raison: 'floutee' } });
  const p = await monter({ images: [{ ...PORTRAIT, monstres: ['Ogre I', 'Ogre II'] }, ILLUSTRATION, floutee] });
  const vis = p.$('#visionneuse');
  await appuyer(tuile(p, PORTRAIT.id));
  assert.equal(par(vis, 'Ajouter au bestiaire'), undefined);
  assert.deepEqual(['dt', 'dd'].map((s) => vis.querySelectorAll(s)[1].textContent), ['Monstres', 'Ogre I, Ogre II']);
  await appuyer(tuile(p, ILLUSTRATION.id));
  assert.equal(par(vis, 'Ajouter au bestiaire').hasAttribute('disabled'), false);
  await appuyer(tuile(p, floutee.id));
  assert.equal(par(vis, 'Ajouter au bestiaire').hasAttribute('disabled'), true);
  assert.ok(vis.textContent.includes(RAISONS.floutee));
});

test('R457 : le monstre du titre est proposé ; un portrait déjà là ne se remplace pas sans qu’on le coche', async () => {
  const neuve = { ...ILLUSTRATION, monstres: ['Ogre I'] };
  const autre = image('illustration:abcd', { provenance: 'illustration', monstres: ['Ogre I', 'Loup'] });
  const p = await choisirUnMonstre({
    images: [ILLUSTRATION, PORTRAIT, autre], reponse: { statut: 200, corps: { image: neuve, autres: [{ ...autre, monstres: ['Loup'] }], parties: [PORTRAIT.id] } },
  });
  assert.deepEqual([p.libelles('radio'), p.cases('checkbox').map((c) => c.checked)], [['Ogre'], [true, false]]);
  assert.ok(p.libelles('checkbox')[1].includes('remplacé'));
  const boite = await p.cadrer();
  assert.equal(boite.querySelector('img').src, `/api/galerie/${encodeURIComponent(ILLUSTRATION.id)}/image/?v=aaaa`);
  const [envoi] = p.posts();
  assert.equal(envoi.chemin, `/api/galerie/${encodeURIComponent(ILLUSTRATION.id)}/bestiaire/`);
  assert.deepEqual(envoi.corps, { cartes: [{ table: 'monstre', id: 'ogre-1', portrait: null }], x: 0.5, y: 0.5, zoom: 1 });
  assert.ok(p.vis.textContent.includes('Ogre I'), 'le panneau dit le monstre');
  assert.equal(tuile(p, PORTRAIT.id), null, 'une carte qui ne tenait qu’au portrait remplacé');
  await appuyer(tuile(p, autre.id));
  assert.deepEqual(p.vis.querySelectorAll('dd').map((d) => d.textContent).filter((d) => /Ogre|Loup/.test(d)), ['Loup'], 'l’image remplacée ne dit plus ce monstre');
});

test('R457 : un portrait remplacé part avec l’empreinte lue, que le service compare à celle en place', async () => {
  const p = await choisirUnMonstre({ reponse: { statut: 409, corps: { erreur: 'Changé entre-temps.' } } });
  p.cases('checkbox')[1].checked = true;
  await p.cadrer();
  assert.deepEqual(p.posts()[0].corps.cartes.map((c) => [c.id, c.portrait]), [['ogre-1', null], ['ogre-2', 'ffff']]);
});

test('R449 : une illustration qu’un monstre porte se retire simplement ; la suppression totale reste à cocher', async () => {
  const portee = { ...ILLUSTRATION, monstres: ['Ogre I'], totale: { possible: true, raison: null, efface: { fiches: 0, bestiaire: true }, reste: null } };
  const p = await monter({ images: [portee], service: () => ({ statut: 200, corps: { image: { ...portee, retiree: true } } }) });
  await appuyer(tuile(p, portee.id));
  const vis = p.$('#visionneuse');
  await appuyer(par(vis, 'Supprimer'));
  const coche = vis.querySelector('input[type="checkbox"]');
  assert.deepEqual([coche.checked, coche.disabled], [false, false]);
  await appuyer(par(vis, 'Supprimer'));
  const [envoi] = p.appels.filter((a) => a.methode === 'DELETE');
  assert.equal(envoi.chemin, `/api/galerie/${encodeURIComponent(portee.id)}/`);
  assert.ok(tuile(p, portee.id), 'retirée, elle reste sous les yeux du Créateur');
});

test('R457 : un autre monstre, cherché sans accent ni casse ; sans carte cochée ou sans cadrage, rien ne part', async () => {
  const p = await choisirUnMonstre({ images: [{ ...ILLUSTRATION, titre: null }] });
  assert.deepEqual([p.libelles('radio'), p.libelles('checkbox')], [['Loup', 'Ogre'], []], 'aucun monstre proposé');
  p.vis.querySelector('form').dispatchEvent(new Event('submit'));
  await repos();
  assert.ok(p.$('.toast'));
  const champ = p.vis.querySelector('input[type="search"]');
  champ.value = 'LOÛP';
  champ.dispatchEvent(new Event('input'));
  assert.deepEqual(p.libelles('radio'), ['Loup']);
  p.cases('radio')[0].dispatchEvent(new Event('change'));
  assert.deepEqual(p.libelles('checkbox'), ['Loup']);
  await p.cadrer(false);
  assert.deepEqual(p.posts(), []);
});

test('R457 : refusé, la liste se relit et le choix reste ouvert ; une liste refusée dit pourquoi', async () => {
  const p = await choisirUnMonstre({ reponse: { statut: 409, corps: { erreur: 'Changé entre-temps.' } } });
  await p.cadrer();
  assert.equal(p.appels.filter((a) => a.chemin.endsWith('/monstres/')).length, 2);
  assert.ok(p.vis.querySelector('form') && p.$('.toast').textContent.includes('Changé entre-temps.'));
  const refusee = await choisirUnMonstre({ monstres: { statut: 403, corps: { erreur: 'Sur le site de dev.' } } });
  assert.ok(refusee.vis.textContent.includes('Sur le site de dev.'));
});
