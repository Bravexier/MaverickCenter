// Rendu d'une fiche d'espèce et de sa ligne (demande du propriétaire, 2026-12-19 : une ligne par espèce, trois boutons de catégorie, une liste pour les
// doublons et pour les Ottar ; approche « fiche fusionnée ») : lib/bestiaire-rendu.mjs#htmlDeFiche, #htmlDeLigneFiche. Données construites, aucune valeur du jeu.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fichesDeMonstres } from '../src/lib/bestiaire-fiches.mjs';
import { htmlDeCarteMonstre, htmlDeFiche, htmlDeLigneFiche } from '../src/lib/bestiaire-rendu.mjs';

const especeDe = (slug, extra = {}) => ({ id: `monstres/${slug}`, nom: slug, groupe: null, ep: '3', description: '', lieu: 'Forêt', complement: '', lieux: ['Forêt'], blocs: [], butin: [], ...extra });
const carte = (e, slug, categorie, rubriques = [{ rang: 1, rubrique: 'tactique', titre: 'Tactique', texte: `tactique de ${slug}` }]) => ({
  id: `${e.id}#carte:${slug}`,
  ancre: `monstre-${slug}`,
  nom: slug,
  portrait: null,
  espece: e,
  carte: { nomBrut: slug, description: '', echelle: '3', categorie, categorieBrut: null, type: 'Bête', alignement: '', variable: false, capacites: [], attaques: [], rubriques },
  facettes: { espece: [e.nom], type: ['bete'], categorie: [categorie], ep: [3], lieu: ['foret'] },
  tri: { espece: e.nom, nom: slug, type: 'Bête', categorie: ['ennemi_simple', 'mini_boss', 'boss'].indexOf(categorie), ep: 3, lieu: 'Forêt' },
});
const seule = (e) => ({
  id: e.id,
  ancre: `monstre-${e.id.split('/')[1]}`,
  nom: e.nom,
  portrait: null,
  espece: e,
  carte: null,
  facettes: { espece: [e.nom], ep: [3], lieu: [] },
  tri: { espece: e.nom, nom: e.nom, ep: 3, lieu: null },
});
const opts = { logo: '/logo.webp' };
const compte = (html, re) => (html.match(re) ?? []).length;

test('trois cartes, une par catégorie : trois boutons actifs, aucune liste, une valeur par carte dans la rubrique, chacune avec son champ', () => {
  const e = especeDe('blob');
  const [f] = fichesDeMonstres([carte(e, 'blob-a', 'ennemi_simple'), carte(e, 'blob-b', 'mini_boss'), carte(e, 'blob-c', 'boss')]);
  const html = htmlDeFiche(f, opts);
  assert.match(html, /^<article class="bcarte bfiche" id="carte-espece-blob"/);
  assert.equal(compte(html, /<button type="button" class="bfiche__cat"/g), 3);
  assert.equal(compte(html, /<button[^>]*disabled/g), 0);
  assert.equal(compte(html, /data-choix-variante/g), 0);
  assert.equal(compte(html, /<dt>Tactique<\/dt>/g), 1, 'la rubrique une fois');
  for (const k of [1, 2, 3]) assert.match(html, new RegExp(`<div data-variantes="${k}" data-ed-lecture="[^"]+"[^>]*>`), `valeur de la carte ${k}`);
  assert.match(html, /class="bfiche__sous"[^>]* data-variante="1"/);
  assert.match(html, /aria-pressed="true"[^>]*>Ennemi simple</);
});

test('doublons : bouton sans carte désactivé, une liste pour la catégorie à plusieurs cartes seulement ; carte choisie', () => {
  const e = especeDe('golem');
  const [f] = fichesDeMonstres([carte(e, 'golem-1', 'ennemi_simple'), carte(e, 'golem-2', 'ennemi_simple'), carte(e, 'golem-3', 'boss')]);
  const html = htmlDeFiche(f, opts);
  assert.match(html, /<button type="button" class="bfiche__cat" data-categorie="mini_boss" aria-pressed="false" disabled>/);
  assert.equal(compte(html, /<select[^>]*data-choix-variante/g), 1);
  assert.match(html, /<select[^>]*data-choix-variante[^>]*data-categorie="ennemi_simple"[^>]*>(<option[^>]*>[^<]*<\/option>){2}<\/select>/);
  const deux = htmlDeFiche(f, { ...opts, choisie: 'monstres/golem#carte:golem-3' });
  assert.match(deux, /class="bfiche__sous"[^>]* data-variante="3"/);
  assert.match(deux, /aria-pressed="true"[^>]*>Boss</);
});

test('espèce sans carte : trois boutons désactivés, ni rubrique ni variante', () => {
  const [f] = fichesDeMonstres([seule(especeDe('lapin'))]);
  const html = htmlDeFiche(f, opts);
  assert.equal(compte(html, /<button[^>]*disabled>/g), 3);
  assert.doesNotMatch(html, /brubriques/);
  assert.doesNotMatch(html, /data-variante="/);
});

test('groupe : une liste des espèces, une sous-fiche chacune, seule celle de départ visible', () => {
  const groupe = { id: 'groupes/ottar', nom: 'Ottar', description: 'les Ottar' };
  const [a, b, c] = ['ottar-a', 'ottar-b', 'ottar-c'].map((s) => especeDe(s, { groupe }));
  const [f] = fichesDeMonstres([carte(a, 'ottar-a', 'boss'), carte(b, 'ottar-b', 'boss'), seule(c)]);
  const html = htmlDeFiche(f, opts);
  assert.match(html, /<select[^>]*data-choix-sous-fiche[^>]*>(<option[^>]*>[^<]*<\/option>){3}<\/select>/);
  assert.equal(compte(html, /<div class="bfiche__sous"/g), 3);
  assert.equal(compte(html, /<div class="bfiche__sous"[^>]* hidden>/g), 2);
  const deB = htmlDeFiche(f, { ...opts, choisie: 'monstres/ottar-b#carte:ottar-b' });
  assert.match(deB, /<div class="bfiche__sous" data-sous-fiche="monstres\/ottar-b"[^>]*data-variante="1"[^>]*>/);
  assert.match(deB, /<option value="monstres\/ottar-b" selected>/);
});

test('page d’un monstre (seule) : la seule sous-fiche de la carte, un h1 ; boutons et listes en liens vers les autres pages', () => {
  const groupe = { id: 'groupes/ottar', nom: 'Ottar', description: '' };
  const [a, b] = ['ottar-a', 'ottar-b'].map((s) => especeDe(s, { groupe }));
  const [f] = fichesDeMonstres([carte(a, 'ottar-a', 'boss'), carte(a, 'ottar-a2', 'boss'), carte(b, 'ottar-b', 'boss')]);
  const page = (l) => `/p/${l.nom}/`;
  const html = htmlDeFiche(f, { ...opts, seule: true, choisie: 'monstres/ottar-a#carte:ottar-a2', liensDesVariantes: page });
  assert.equal(compte(html, /<div class="bfiche__sous"/g), 1);
  assert.equal(compte(html, /<h1[ >]/g), 1);
  assert.match(html, /<article class="bcarte bfiche bcarte--seule"/);
  assert.match(html, /<select[^>]*data-choix-page[^>]*><option value="\/p\/ottar-a\/" selected>ottar-a<\/option><option value="\/p\/ottar-b\/">/);
  assert.match(html, /<a class="bfiche__cat" data-categorie="boss" href="\/p\/ottar-a\/" aria-current="page">/);
  assert.match(html, /<select class="bfiche__liste" data-choix-page data-categorie="boss"[^>]*><option value="\/p\/ottar-a\/">ottar-a<\/option><option value="\/p\/ottar-a2\/" selected>/);
  assert.doesNotMatch(html, /<button|bcarte__fermer/);
});

test('rubriques fusionnées : l’union, dans l’ordre des cartes ; une rubrique absente d’une carte ne porte pas son numéro', () => {
  const e = especeDe('loup');
  const r = (rubrique, titre) => ({ rang: 1, rubrique, titre, texte: rubrique });
  const [f] = fichesDeMonstres([carte(e, 'loup-a', 'ennemi_simple', [r('tactique', 'Tactique')]), carte(e, 'loup-b', 'boss', [r('tactique', 'Tactique'), { ...r('vitesse', 'Vitesse'), rang: 2 }])]);
  const html = htmlDeFiche(f, opts);
  assert.ok(html.indexOf('<dt>Tactique</dt>') < html.indexOf('<dt>Vitesse</dt>'));
  assert.match(html, /<div class="brubrique brubrique--vitesse" data-variantes="2"><dt>Vitesse<\/dt>/);
  assert.match(html, /<div class="brubrique brubrique--tactique" data-variantes="1 2"><dt>Tactique<\/dt>/);
});

test('ligne : cinq cellules, une pastille par catégorie présente, les anciennes ancres des cartes', () => {
  const e = especeDe('golem');
  const [f] = fichesDeMonstres([carte(e, 'golem-1', 'ennemi_simple'), carte(e, 'golem-2', 'ennemi_simple'), carte(e, 'golem-3', 'boss')]);
  const tr = htmlDeLigneFiche(f, 4, { page: '/bestiaire/monstres/golem/golem-1/' });
  assert.match(tr, /^<tr class="bligne" id="espece-golem" data-ligne data-ordre="4" data-carte="carte-espece-golem"/);
  assert.equal(compte(tr, /<t[hd][ >]/g), 5);
  assert.equal(compte(tr, /class="bcat bcat--/g), 2);
  assert.deepEqual(JSON.parse(/data-ancres="([^"]*)"/.exec(tr)[1].replaceAll('&quot;', '"')), ['monstre-golem-1', 'monstre-golem-2', 'monstre-golem-3']);
  assert.match(tr, /<a class="bligne__ouvrir" href="\/bestiaire\/monstres\/golem\/golem-1\/" aria-controls="carte-espece-golem"/);
});

test('la carte d’un seul monstre (htmlDeCarteMonstre) : une fiche d’une carte, à l’ancre de la carte', () => {
  const e = especeDe('blob');
  const html = htmlDeCarteMonstre(carte(e, 'blob-a', 'ennemi_simple'), opts);
  assert.match(html, /^<article class="bcarte bfiche" id="carte-monstre-blob-a"/);
  assert.match(html, /data-variante="1"/);
});

test('descriptions d’une fiche : l’espèce, puis une par carte, marquées de leur carte ; d’un groupe, l’espèce du doc (aide des tests du site construit)', async () => {
  const { ecartsDeLaDescription } = await import('./aide-bestiaire.mjs');
  const { attributEd } = await import('../src/lib/edition-modele.mjs');
  const e = especeDe('blob', { description: 'Un blob.' });
  const [f] = fichesDeMonstres([carte(e, 'blob-petit', 'ennemi_simple'), carte(e, 'blob-roi', 'boss')]);
  const html = htmlDeFiche(f, opts);
  assert.deepEqual(ecartsDeLaDescription(html, f.sousFiches[0], attributEd), []);
  assert.match(html, /<p class="texte bcarte__desc-creature" data-variantes="2"/);
  const groupe = { id: 'groupes/ottar', nom: 'Ottar', description: 'Les Ottar.' };
  const [g] = fichesDeMonstres([carte(especeDe('ottar-a', { groupe }), 'ottar-a', 'boss')]);
  assert.deepEqual(ecartsDeLaDescription(htmlDeFiche(g, opts), g.sousFiches[0], attributEd), []);
  const sans = especeDe('vide');
  const [v] = fichesDeMonstres([seule(sans)]);
  assert.deepEqual(ecartsDeLaDescription(htmlDeFiche(v, opts), v.sousFiches[0], attributEd), []);
});

test('sans JavaScript (toutes les cartes à la suite) : chaque valeur d’une rubrique annoncée par le nom de sa carte ; rien de plus pour une seule carte', () => {
  const e = especeDe('loup');
  const [f] = fichesDeMonstres([carte(e, 'loup-gris', 'ennemi_simple'), carte(e, 'loup-roi', 'boss')]);
  const html = htmlDeFiche(f, opts);
  assert.match(html, /<dd><span class="bfiche__variante" data-variantes="1" data-hors-recherche>loup-gris<\/span><div data-variantes="1"[^>]*>[\s\S]*?<span class="bfiche__variante" data-variantes="2" data-hors-recherche>loup-roi<\/span><div data-variantes="2"/);
  const [seul] = fichesDeMonstres([carte(especeDe('ours'), 'ours-brun', 'boss')]);
  assert.doesNotMatch(htmlDeFiche(seul, opts), /bfiche__variante/);
});

test('ligne : la page de la première carte de chaque catégorie (petit écran : la page suit le filtre Catégorie)', () => {
  const e = especeDe('loup');
  const [f] = fichesDeMonstres([carte(e, 'loup-gris', 'ennemi_simple'), carte(e, 'loup-noir', 'ennemi_simple'), carte(e, 'loup-roi', 'boss')]);
  const ligne = htmlDeLigneFiche(f, 0, { page: '/p/loup-gris/', pages: { ennemi_simple: '/p/loup-gris/', boss: '/p/loup-roi/' } });
  assert.ok(ligne.includes(`data-pages="${JSON.stringify({ ennemi_simple: '/p/loup-gris/', boss: '/p/loup-roi/' }).replace(/"/g, '&quot;')}"`));
  assert.doesNotMatch(htmlDeLigneFiche(f, 0), /data-pages/);
});
