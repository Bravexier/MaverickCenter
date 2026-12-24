// Le format de la biographie d'une fiche (R479 ; src/lib/biographie.mjs), partagé par la page et le service : lecture, écriture, contrôle, retrait d'une image.
//   node --test test/biographie.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BIOGRAPHIE_MAX, IMAGES_DE_BIOGRAPHIE_MAX, controlerBiographie, ecrireBiographie, lireBiographie, longueurDeBiographie, normaliserBiographie, referencesDesImages, sansImage,
} from '../src/lib/biographie.mjs';

const A = '0123456789abcdef';
const B = 'fedcba9876543210';
const image = (ref, options = 'gauche petite') => `![${options}](image:${ref})`;
const t = (valeur) => ({ type: 'texte', valeur });

const COMPLET = [
  '# Enfance', '', '## Le village', '', 'Né **sous** _la_ ++pluie++.\nDeuxième ligne, +2 en force.', '', '- un\n- **deux**', '', '1. premier\n2. second', '',
  '> Une citation\n> sur deux lignes', '', '---', '', image(A, 'droite grande'),
].join('\n');

test('lecture : chaque élément du format donne son bloc, sans problème', () => {
  const { blocs, problemes } = lireBiographie(COMPLET);
  assert.deepEqual(problemes, []);
  assert.deepEqual(blocs.map((b) => b.type), ['titre', 'titre', 'paragraphe', 'liste', 'liste', 'citation', 'separation', 'image']);
  assert.deepEqual(blocs.map((b) => b.niveau).slice(0, 2), [1, 2]);
  assert.deepEqual(blocs[2].contenu.map((n) => n.type), ['texte', 'gras', 'texte', 'italique', 'texte', 'souligne', 'texte', 'saut', 'texte']);
  assert.deepEqual([blocs[3].ordonnee, blocs[4].ordonnee, blocs[3].elements.length], [false, true, 2]);
  assert.deepEqual(blocs[7], { type: 'image', ref: A, position: 'droite', taille: 'grande' });
});

test('écriture : un aller-retour rend le même texte et les mêmes blocs, deux fois de suite', () => {
  const une = ecrireBiographie(lireBiographie(COMPLET).blocs);
  assert.equal(une, COMPLET);
  assert.equal(ecrireBiographie(lireBiographie(une).blocs), une);
});

test('écriture : un texte littéral (marques, chevrons, crochets, début de bloc) est échappé et relu tel quel, sans refus', () => {
  for (const litteral of ['**pas gras**', '<b>x</b>', '[a](http://x)', '![a](image:zz)', '# pas un titre', '- pas une puce', '> pas une citation', '---', '3. pas un numéro', 'C++', 'a_b_c', '* pas une puce', 'a \\ b', '+2', '1+1++']) {
    const blocs = [{ type: 'paragraphe', contenu: [t(litteral)] }];
    const texte = ecrireBiographie(blocs);
    assert.deepEqual(controlerBiographie(texte).problemes, [], `${litteral} → ${texte}`);
    assert.deepEqual(lireBiographie(texte).blocs, blocs, `${litteral} → ${texte}`);
  }
});

test('gras et italique imbriqués, dans les deux sens ; une marque sans fermeture reste du texte ; les blancs sortent des marques', () => {
  for (const contenu of [
    [{ type: 'italique', contenu: [{ type: 'gras', contenu: [t('a')] }, t(' b')] }],
    [{ type: 'gras', contenu: [{ type: 'italique', contenu: [t('x')] }] }],
    [{ type: 'italique', contenu: [t('a')] }, { type: 'gras', contenu: [t('b')] }, { type: 'souligne', contenu: [t('+c+')] }],
  ]) {
    const blocs = [{ type: 'paragraphe', contenu }];
    assert.deepEqual(lireBiographie(ecrireBiographie(blocs)).blocs, blocs, ecrireBiographie(blocs));
  }
  assert.deepEqual(lireBiographie('a ** b ++ c _ d').blocs[0].contenu, [t('a ** b ++ c _ d')]);
  assert.equal(ecrireBiographie([{ type: 'paragraphe', contenu: [t('x'), { type: 'gras', contenu: [t(' y '), { type: 'gras', contenu: [t('z')] }] }] }]), 'x **y z**');
});

test('un `+` que seuls des blancs séparent du bord d’une marque est échappé : « Force + » souligné ou gras se relit tel quel', () => {
  for (const type of ['souligne', 'gras', 'italique']) {
    for (const [dedans, apres] of [['Force + ', 'x'], [' + Force', 'x'], ['Force +', '+ x'], ['+ ', 'x']]) {
      const blocs = [{ type: 'paragraphe', contenu: [{ type, contenu: [t(dedans)] }, t(apres)] }];
      const texte = ecrireBiographie(blocs);
      const relu = lireBiographie(texte);
      const plat = (contenu) => contenu.map((n) => (n.type === 'texte' ? n.valeur : plat(n.contenu))).join('');
      assert.equal(plat(relu.blocs[0].contenu), (dedans + apres).trim(), texte);
      assert.equal(relu.blocs[0].contenu.find((n) => n.type !== 'texte')?.type, type, texte);
      assert.equal(ecrireBiographie(relu.blocs), texte);
    }
  }
});

test('refus : HTML, lien, image extérieure ou mal placée, position inconnue, caractère nul', () => {
  for (const [texte, motif] of [
    ['<script>x</script>', /HTML/], ['a <br> b', /HTML/], ['<!-- c -->', /HTML/], ['<http://x.fr>', /HTML/],
    ['[ici](http://x.fr)', /liens/], ['[a]: http://x.fr', /liens/], ['[a][b]', /liens/],
    ['![x](https://x.fr/i.png)', /extérieure/], ['![x](data:image/png;base64,AAAA)', /extérieure/], ['![](image:abc)', /extérieure/],
    [`texte ${image(A)}`, /seule sa ligne/], [`- ${image(A)}`, /seule sa ligne/], [image(A, 'haut'), /inconnue/], [image(A, 'gauche geante'), /inconnue/],
    ['a\u0000b', /contrôle/],
  ]) {
    const { problemes } = controlerBiographie(texte);
    assert.ok(problemes.some((p) => motif.test(p)), `${JSON.stringify(texte)} : ${JSON.stringify(problemes)}`);
  }
});

test('limites : longueur en points de code, nombre d’images, images inconnues de la fiche', () => {
  assert.deepEqual(controlerBiographie('é'.repeat(BIOGRAPHIE_MAX)).problemes, []);
  assert.equal(longueurDeBiographie('🐉'), 1);
  assert.match(controlerBiographie('a'.repeat(BIOGRAPHIE_MAX + 1)).problemes[0], /au plus 6000/);
  const refs = Array.from({ length: IMAGES_DE_BIOGRAPHIE_MAX + 1 }, (_, i) => String(i).repeat(16));
  assert.ok(controlerBiographie(refs.map((r) => image(r)).join('\n')).problemes.some((p) => /au plus 4/.test(p)));
  // la même image citée cinq fois n'en fait qu'une
  assert.deepEqual(controlerBiographie(Array(5).fill(image(A)).join('\n\n')).problemes, []);
  assert.deepEqual(controlerBiographie(image(A), { images: [A] }).problemes, []);
  assert.match(controlerBiographie(image(A), { images: [B] }).problemes[0], /pas déposée/);
});

test('vide et fins de ligne : null, `\\n`', () => {
  for (const v of [null, undefined, '', '  \n \r\n']) assert.equal(normaliserBiographie(v), null);
  assert.equal(normaliserBiographie('\n\na\r\nb\n\n'), 'a\nb');
  assert.deepEqual(lireBiographie(null), { blocs: [], problemes: [] });
});

test('R449 : retirer une image ôte sa référence, le reste du texte ne change pas', () => {
  const texte = `Avant **gras**\n\n${image(A)}\n\nAprès\n\n${image(B)}`;
  assert.deepEqual(referencesDesImages(texte), [A, B]);
  assert.equal(sansImage(texte, A), `Avant **gras**\n\nAprès\n\n${image(B)}`);
  assert.equal(sansImage(texte, 'aaaaaaaaaaaaaaaa'), texte);
  assert.equal(sansImage(image(A), A), null);
});

test('limites : un texte trop long est refusé sans être analysé (il bloquerait le service)', () => {
  const debut = performance.now();
  for (const motif of ['[', '![']) {
    const { problemes, references } = controlerBiographie(`a${motif.repeat(100_000)}`);
    assert.equal(problemes.length, 1);
    assert.deepEqual(references, []);
  }
  assert.ok(performance.now() - debut < 2000);
});
