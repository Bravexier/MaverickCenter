// Les écus des quinze magies (lib/ecus-symboles.mjs, lib/ecus.mjs ; maquette F « Braise et blason », validée par le propriétaire le 2026-12-14) : le
// fonctionnement, pas un dessin figé. Les ids suivent les magies du site, le SVG est autonome et à ids propres, la variante simple n'a ni filtre ni
// flou, le cercle est bien placé, la feuille des icônes n'écrit aucune couleur, et (site construit, sauté sans `dist/`) les trente fichiers existent.
//   node --test test/ecus.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cssDesEcus, ECU, IDS_DES_ECUS, positionsDuCercle, svgDeLEcu } from '../src/lib/ecus.mjs';
import { SYMBOLES_DES_MAGIES } from '../src/lib/ecus-symboles.mjs';
import { ICONES } from '../src/lib/icones.mjs';
import { COULEURS_DES_MAGIES } from '../src/lib/sort-format.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const present = existsSync(join(dist, 'index.html'));
const options = present ? {} : { skip: 'site non construit (npm run build)' };
const triees = (liste) => [...liste].sort();

test('les clés des symboles = celles des couleurs de règle des magies = les icônes de magie ; IDS_DES_ECUS suit les symboles', () => {
  const magies = triees(Object.keys(COULEURS_DES_MAGIES));
  assert.deepEqual(triees(Object.keys(SYMBOLES_DES_MAGIES)), magies);
  assert.deepEqual(triees(ICONES.filter((i) => i.famille === 'magie').map((i) => i.id)), magies);
  assert.deepEqual([...IDS_DES_ECUS], Object.keys(SYMBOLES_DES_MAGIES));
  for (const [id, s] of Object.entries(SYMBOLES_DES_MAGIES)) {
    assert.ok(s.champ && s.calques.length === 2, `${id} : un champ et deux calques (cerne, couleur)`);
  }
});

for (const relief of [false, true]) {
  test(`svgDeLEcu (${relief ? 'relief' : 'simple'}) : SVG autonome, sans « § », aux ids uniques et préfixés par la magie`, () => {
    for (const id of IDS_DES_ECUS) {
      const svg = svgDeLEcu(id, { relief });
      assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 112"'), id);
      assert.ok(svg.endsWith('</svg>'), id);
      assert.ok(svg.includes(ECU), `${id} : le tracé de l'écu`);
      assert.ok(!svg.includes('§'), `${id} : aucun repère « § » restant`);
      const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, `${id} : ids uniques`);
      for (const x of ids) assert.ok(x.startsWith(`ecu-${id}`), `${id} : ${x} préfixé`);
      for (const r of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(r[1]), `${id} : #${r[1]} existe`);
      assert.equal(svg, svgDeLEcu(id, { relief }), `${id} : déterministe`);
    }
  });
}

test('variante simple : ni <filter ni feGaussianBlur ; variante relief : les deux ; la variante simple est celle par défaut', () => {
  for (const id of IDS_DES_ECUS) {
    const simple = svgDeLEcu(id, { relief: false });
    assert.doesNotMatch(simple, /<filter|feGaussianBlur|filter=/, `${id} : simple`);
    assert.equal(svgDeLEcu(id), simple, `${id} : simple par défaut`);
    const luisant = svgDeLEcu(id, { relief: true });
    assert.match(luisant, /<filter/, `${id} : relief`);
    assert.match(luisant, /feGaussianBlur/, `${id} : relief`);
    assert.ok(simple.length < luisant.length, `${id} : la variante simple est plus légère`);
  }
});

test('un id inconnu (ou hérité de Object) : null', () => {
  for (const id of ['inconnue', '', 'toString', '__proto__', undefined]) {
    assert.equal(svgDeLEcu(id), null, String(id));
    assert.equal(svgDeLEcu(id, { relief: true }), null, String(id));
  }
});

test('positionsDuCercle(15) : le premier en haut, tous à 43 % du centre, dans le sens horaire, distincts', () => {
  const p = positionsDuCercle(15);
  assert.equal(p.length, 15);
  assert.ok(Math.abs(p[0].x - 50) < 0.01 && Math.abs(p[0].y - (50 - 43)) < 0.01, 'en haut');
  for (const { x, y } of p) assert.ok(Math.abs(Math.hypot(x - 50, y - 50) - 43) < 0.02, `${x},${y}`);
  assert.ok(p[1].x > 50 && p[1].y > p[0].y, 'le deuxième est à droite du premier : sens horaire');
  assert.ok(p[14].x < 50, 'le dernier est à gauche');
  assert.equal(new Set(p.map((q) => `${q.x},${q.y}`)).size, 15);
  const large = positionsDuCercle(4, 30);
  assert.deepEqual(large.map((q) => [q.x, q.y]), [[50, 20], [80, 50], [50, 80], [20, 50]]);
});

test('cssDesEcus : une règle par magie, qui pose l’image donnée par l’adresse ; aucune couleur', () => {
  const css = cssDesEcus((id) => `/base/ecus/${id}.svg`);
  const regles = [...css.matchAll(/\.icone--magie-([a-z-]+)\{background-image:url\(([^)]+)\)\}/g)];
  assert.deepEqual(regles.map((m) => m[1]), [...IDS_DES_ECUS]);
  for (const m of regles) assert.equal(m[2], `/base/ecus/${m[1]}.svg`);
  assert.equal(regles.map((m) => m[0]).join(''), css, 'rien d’autre que ces règles');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i);
});

test('site construit : les trente fichiers ecus/*.svg existent et sont des SVG', options, () => {
  for (const id of IDS_DES_ECUS) {
    for (const nom of [`${id}.svg`, `${id}-relief.svg`]) {
      const chemin = join(dist, 'ecus', nom);
      assert.ok(existsSync(chemin), nom);
      assert.ok(readFileSync(chemin, 'utf8').startsWith('<svg'), nom);
    }
  }
});
