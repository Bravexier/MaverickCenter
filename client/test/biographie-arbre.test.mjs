// R479 : d'une zone de saisie ou d'un HTML collé aux blocs de la biographie (lib/biographie-arbre.mjs), sur des nœuds d'essai (sans navigateur).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocsDeLArbre, blocsDuTexteBrut } from '../src/lib/biographie-arbre.mjs';
import { controlerBiographie, ecrireBiographie, lireBiographie } from '../src/lib/biographie.mjs';

const texte = (data) => ({ nodeType: 3, nodeName: '#text', data, childNodes: [] });
/** `n('p', { style: '…' }, 'mot', n('b', {}, 'gras'))` */
const n = (nom, attributs = {}, ...enfants) => ({
  nodeType: 1, nodeName: nom.toUpperCase(), childNodes: enfants.map((e) => (typeof e === 'string' ? texte(e) : e)), getAttribute: (a) => attributs[a] ?? null,
});
const ecrit = (enfants, options) => ecrireBiographie(blocsDeLArbre(n('body', {}, ...enfants), options));

test('titres, gras, italique, souligné, listes, citation et séparation donnent le format, relu tel quel', () => {
  const source = ecrit([
    n('h1', {}, 'Titre'), n('h3', {}, n('b', {}, 'Sous-titre')),
    n('p', {}, 'un ', n('strong', {}, 'mot ', n('em', {}, 'penché')), ' et ', n('u', {}, 'souligné'), n('br'), 'suite'),
    n('ul', {}, n('li', {}, 'a'), n('li', {}, 'b', n('ul', {}, n('li', {}, 'c')))), n('ol', {}, n('li', {}, 'un')),
    n('blockquote', {}, n('p', {}, 'dit'), n('p', {}, 'redit')), n('hr'),
  ]);
  assert.equal(source, '# Titre\n\n## Sous-titre\n\nun **mot _penché_** et ++souligné++\nsuite\n\n- a\n- b\n- c\n\n1. un\n\n> dit\n> redit\n\n---');
  assert.deepEqual(controlerBiographie(source).problemes, []);
  assert.equal(ecrireBiographie(lireBiographie(source).blocs), source);
});

test('un collage ne garde ni police, ni couleur, ni lien, ni script, ni image extérieure ; le style dit le gras et l’italique', () => {
  const source = ecrit([
    n('b', { style: 'font-weight:normal' },
      n('p', {}, n('span', { style: 'color:#f00;font-weight:700' }, 'fort'), n('span', { style: 'font-style:italic;font-family:Arial' }, ' penché'),
        n('a', { href: 'https://exemple.invalid' }, n('span', { style: 'text-decoration:underline' }, ' lien')))),
    n('p', {}, n('img', { src: 'https://exemple.invalid/x.png' })), n('script', {}, 'alert(1)'), n('style', {}, 'p{}'),
  ]);
  assert.equal(source, '**fort** _penché_ lien');
});

test('les listes de Word : la puce ou le numéro écrit n’est pas repris, et dit la sorte de la liste', () => {
  const element = (marqueur, mot) => n('p', { class: 'MsoListParagraph', style: 'mso-list:l0 level1 lfo1' }, n('span', { style: 'mso-list:Ignore' }, marqueur), mot);
  assert.equal(ecrit([element('1. ', 'premier'), element('2. ', 'second')]), '1. premier\n2. second');
  assert.equal(ecrit([element('· ', 'puce')]), '- puce');
});

test('seule une image de la fiche est reprise, à sa place ; le texte qui ressemble à du balisage reste du texte', () => {
  const ref = '0123456789abcdef';
  const enfants = [n('p', {}, '# pas un titre <b> [lien](x)'), n('figure', { 'data-bio-ref': ref, 'data-position': 'gauche', 'data-taille': 'petite' }, n('img', {}))];
  const source = ecrit(enfants, { images: new Set([ref]) });
  assert.deepEqual(controlerBiographie(source, { images: [ref] }).problemes, []);
  assert.deepEqual(lireBiographie(source).blocs.map((b) => b.type), ['paragraphe', 'image']);
  assert.ok(source.endsWith(`![gauche petite](image:${ref})`));
  assert.ok(!ecrit(enfants).includes('image:'), 'image inconnue : laissée');
});

test('un texte brut collé n’est pas interprété', () => {
  const blocs = blocsDuTexteBrut('- pas une puce\r\n\r\nfin');
  assert.deepEqual(lireBiographie(ecrireBiographie(blocs)).blocs.map((b) => b.type), ['paragraphe', 'paragraphe']);
});
