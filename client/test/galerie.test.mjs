// Galerie (lib/galerie.mjs) : le tag d'une image (qui l'a faite, artiste ou IA ; décisions R445 et suivantes), ses liens et le tag par défaut.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  CONTENU_MAX, GENRES, LIENS_MAX, LOGO, TAG_DES_ECUS, TEXTE_MAX, VIGNETTE_MAX,
  adresseCourte, adresseValide, lireLesLiens, memeTag, tagCourt, tagLong, tagParDefaut, verifierLeTag,
} from '../src/lib/galerie.mjs';

const tag = (genre, nom = null, proprietaire = null, liens = []) => ({ genre, nom, proprietaire, liens });

test('R445 : textes exacts du tag', () => {
  for (const [t, court, long] of [
    [tag('artiste'), 'Artiste inconnu', 'Artiste inconnu'],
    [tag('artiste', 'Jonathan Noyau'), 'Jonathan Noyau', 'Artiste : Jonathan Noyau'],
    [tag('ia'), 'IA inconnue', 'IA inconnue'],
    [tag('ia', 'Claude', 'Bravexier'), 'Claude · Bravexier', 'IA Claude - Bravexier'],
    [tag('ia', 'Claude'), 'Claude', 'IA Claude'],
    [tag('ia', null, 'Bravexier'), 'Bravexier', 'IA inconnue - Bravexier'],
  ]) assert.deepEqual([tagCourt(t), tagLong(t)], [court, long], JSON.stringify(t));
  assert.deepEqual(GENRES, ['artiste', 'ia']);
});

test('R446 : adresses', () => {
  assert.equal(adresseValide('HTTPS://Exemple.fr/A'), 'https://Exemple.fr/A');
  for (const x of ['javascript:alert(1)', 'http://localhost', 'https://', 'ftp://a.fr', 'https://a b.fr', '', `https://a.fr/${'x'.repeat(500)}`]) assert.equal(adresseValide(x), null, x);
  assert.equal(adresseCourte('https://www.exemple.fr/'), 'exemple.fr');
  assert.equal(adresseCourte('http://exemple.fr/a/b'), 'exemple.fr/a/b');
});

test('R446 : liens, une adresse par ligne', () => {
  assert.deepEqual(lireLesLiens(' https://a.fr/x \n\nHTTP://b.fr'), { liens: ['https://a.fr/x', 'http://b.fr'], erreur: null });
  assert.equal(lireLesLiens('https://a.fr\n\npas une adresse').erreur, 'Ligne 3 : « pas une adresse » n’est pas une adresse valide. Elle doit commencer par https://');
  assert.equal(lireLesLiens('x'.repeat(60)).erreur, `Ligne 1 : « ${'x'.repeat(40)}… » n’est pas une adresse valide. Elle doit commencer par https://`);
  assert.equal(lireLesLiens(`https://a.fr/${'x'.repeat(500)}`).erreur, 'Ligne 1 : cette adresse dépasse 500 caractères.');
  assert.equal(lireLesLiens(Array(LIENS_MAX).fill('https://a.fr').join('\n')).erreur, null);
  assert.equal(lireLesLiens(Array(LIENS_MAX + 1).fill('https://a.fr').join('\n')).erreur, '20 adresses au plus.');
});

test('R446 : verifierLeTag range et refuse', () => {
  assert.deepEqual(verifierLeTag({ genre: 'artiste', nom: '  Un nom ', proprietaire: 'x', liens: [], autre: 1 }), { tag: { genre: 'artiste', nom: 'Un nom', proprietaire: null, liens: [] }, problemes: [] });
  assert.deepEqual(verifierLeTag({ genre: null, liens: ['https://a.fr', 'x'] }), { tag: null, problemes: ['Dites qui a fait cette image : un artiste ou une IA.', 'Lien 2 : une adresse http ou https est attendue.'] });
  assert.deepEqual(verifierLeTag({ genre: 'ia', nom: ' ', liens: ['', ' HTTPS://a.fr '] }), { tag: tag('ia', null, null, ['https://a.fr']), problemes: [] });
  const long = 'x'.repeat(TEXTE_MAX + 1);
  assert.deepEqual(verifierLeTag({ genre: 'ia', nom: long, proprietaire: long, liens: Array(LIENS_MAX + 1).fill('https://a.fr') }),
    { tag: null, problemes: ['Nom : un texte de 200 caractères au plus.', 'Propriétaire : un texte de 200 caractères au plus.', 'Liens : 20 adresses au plus.'] });
  for (const rien of [null, undefined, 'artiste']) assert.equal(verifierLeTag(rien).tag, null);
});

test('R446 : bornes de verifierLeTag', () => {
  const nom = (n) => verifierLeTag({ genre: 'artiste', nom: 'x'.repeat(n), liens: [] }).problemes.length;
  assert.deepEqual([nom(200), nom(201)], [0, 1]);
  const liens = (n) => verifierLeTag({ genre: 'artiste', liens: Array(n).fill('https://a.fr') }).problemes.length;
  assert.deepEqual([liens(20), liens(21)], [0, 1]);
});

test('un caractère que la base ne garderait pas est refusé', () => {
  for (const c of ['\u0000', '\u001f', '\ud800', '\udc00']) {
    const nom = verifierLeTag({ genre: 'ia', nom: `a${c}bc`, proprietaire: `${c}x`, liens: [`https://a.fr/${c}`] });
    assert.deepEqual(nom, { tag: null, problemes: ['Nom : un caractère n’est pas admis.', 'Propriétaire : un caractère n’est pas admis.', 'Lien 1 : une adresse http ou https est attendue.'] }, JSON.stringify(c));
  }
  // une paire complète (un émoji) reste admise
  assert.equal(verifierLeTag({ genre: 'artiste', nom: 'a\u{1F600}', liens: [] }).tag.nom, 'a\u{1F600}');
});

test('R453 : tag par défaut de chaque sorte d’image', () => {
  assert.deepEqual(tagParDefaut('fiche:abc:0123456789abcdef'), tag('ia'));
  assert.deepEqual(tagParDefaut('site:ecu-feu'), TAG_DES_ECUS);
  assert.deepEqual(tagParDefaut('site:logo'), LOGO.tag);
  assert.deepEqual(tagParDefaut('portrait:0123456789abcdef'), tag('artiste'));
  assert.deepEqual(tagParDefaut('illustration:0123456789abcdef'), tag('artiste'));
  // une copie à chaque fois : le service pose le lien des écus sur la sienne
  tagParDefaut('site:ecu-feu').liens.push('https://a.fr');
  tagParDefaut('site:logo').liens.push('https://a.fr');
  assert.deepEqual([TAG_DES_ECUS.liens, LOGO.tag.liens.length], [[], 1]);
});

test('memeTag : l’ordre des liens compte', () => {
  const a = tag('ia', 'N', 'P', ['https://a.fr', 'https://b.fr']);
  assert.equal(memeTag(a, { ...a, liens: [...a.liens] }), true);
  assert.equal(memeTag(a, { ...a, liens: [...a.liens].reverse() }), false);
  assert.equal(memeTag(a, { ...a, nom: null }), false);
  assert.equal(memeTag(a, { ...a, genre: 'artiste' }), false);
  assert.equal(memeTag(a, { ...a, proprietaire: 'Q' }), false);
  assert.equal(memeTag(null, null), true);
  assert.equal(memeTag(a, null), false);
});

test('le logo : ses dimensions sont celles du fichier (WebP), pour réserver la place de l’image', () => {
  const octets = readFileSync(new URL(`../public/${LOGO.fichier}`, import.meta.url));
  assert.equal(octets.toString('ascii', 12, 16), 'VP8X', `${LOGO.fichier} : en-tête WebP étendu attendu`);
  assert.deepEqual([LOGO.largeur, LOGO.hauteur], [1 + octets.readUIntLE(24, 3), 1 + octets.readUIntLE(27, 3)]);
  // les bornes des illustrations sont celles des CHECK de galerie_fichier (contrat C1)
  assert.deepEqual([CONTENU_MAX, VIGNETTE_MAX], [525000, 100000]);
});
