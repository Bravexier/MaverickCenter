// Fiche par espèce du tableau des monstres (demande du propriétaire, 2026-12-19 : une ligne par espèce, trois boutons de catégorie, une liste pour les
// doublons et pour les Ottar) : regroupement des cartes (lib/bestiaire-fiches.mjs) et choix de la carte affichée (lib/bestiaire-filtres.mjs). Données construites.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { empreinteDeFiche, fichesDeMonstres } from '../src/lib/bestiaire-fiches.mjs';
import { CATEGORIES_ORDRE, varianteParDefaut, variantesDeCategorie } from '../src/lib/bestiaire-filtres.mjs';

test('variante par défaut : la catégorie cochée seule, sinon l’ennemi simple, sinon la première ; la première carte d’une catégorie', () => {
  const trois = ['ennemi_simple', 'mini_boss', 'boss'];
  assert.deepEqual(CATEGORIES_ORDRE, trois);
  assert.equal(varianteParDefaut(trois), 0);
  assert.equal(varianteParDefaut(trois, ['boss']), 2);
  assert.equal(varianteParDefaut(trois, ['boss', 'mini_boss']), 0);
  assert.equal(varianteParDefaut(['boss']), 0);
  assert.equal(varianteParDefaut(['mini_boss', 'boss'], ['ennemi_simple']), 0);
  assert.equal(varianteParDefaut(['mini_boss', 'boss']), 0);
  assert.equal(varianteParDefaut(['boss', 'mini_boss']), 1);
  assert.equal(varianteParDefaut([]), null);
  const doublons = ['ennemi_simple', 'ennemi_simple', 'boss'];
  assert.equal(varianteParDefaut(doublons), 0);
  assert.equal(varianteParDefaut(doublons, ['boss']), 2);
});

test('les cartes d’une catégorie, dans l’ordre', () => {
  const doublons = ['ennemi_simple', 'ennemi_simple', 'boss'];
  assert.deepEqual(variantesDeCategorie(doublons, 'ennemi_simple'), [0, 1]);
  assert.deepEqual(variantesDeCategorie(doublons, 'mini_boss'), []);
  assert.deepEqual(variantesDeCategorie(doublons, 'boss'), [2]);
});

const espece = (id, extra = {}) => ({ id, nom: id.split('/')[1], groupe: null, ep: '3', lieux: [], butin: [], blocs: [], ...extra });
const carte = (e, n, categorie, ordre) => ({
  id: `${e.id}#carte:${n}`,
  nom: n,
  ancre: `monstre-${n}`,
  espece: e,
  carte: { categorie, type: 'Bête' },
  facettes: { espece: [e.groupe?.nom ?? e.nom], type: ['bete'], categorie: [categorie], ep: [3], lieu: ['foret'] },
  tri: { espece: e.groupe?.nom ?? e.nom, type: 'Bête', categorie: ['ennemi_simple', 'mini_boss', 'boss'].indexOf(categorie), ep: 3, lieu: 'Forêt' },
  ordre,
});
const seule = (e, ordre) => ({
  id: e.id,
  nom: e.nom,
  ancre: `monstre-${e.id.split('/')[1]}`,
  espece: e,
  carte: null,
  facettes: { espece: [e.groupe?.nom ?? e.nom], ep: [3], lieu: [] },
  tri: { espece: e.groupe?.nom ?? e.nom, nom: e.nom, ep: 3, lieu: null },
  ordre,
});

test('une fiche par espèce : ses cartes en variantes, une espèce sans carte gardée seule', () => {
  const blob = espece('monstres/blob-bleu');
  const vide = espece('monstres/lapin');
  const fiches = fichesDeMonstres([carte(blob, 'blob-bleu', 'ennemi_simple'), carte(blob, 'blob-prune', 'mini_boss'), carte(blob, 'blob-eau', 'boss'), seule(vide)]);
  assert.equal(fiches.length, 2);
  assert.equal(fiches[0].id, 'monstres/blob-bleu');
  assert.equal(fiches[0].ancre, 'espece-blob-bleu');
  assert.equal(fiches[0].nom, 'blob-bleu');
  assert.equal(fiches[0].sousFiches.length, 1);
  assert.deepEqual(fiches[0].sousFiches[0].variantes.map((v) => v.nom), ['blob-bleu', 'blob-prune', 'blob-eau']);
  assert.deepEqual(fiches[0].facettes.categorie, ['ennemi_simple', 'mini_boss', 'boss']);
  assert.equal(fiches[0].tri.categorie, 0);
  assert.equal(fiches[0].ordre, 0);
  assert.deepEqual(fiches[1].sousFiches[0].variantes, []);
  assert.equal(fiches[1].sousFiches[0].seule.id, 'monstres/lapin');
  assert.equal(fiches[1].ordre, 1);
  assert.equal(fiches[1].facettes.categorie, undefined);
});

test('doublons : une catégorie une fois dans les facettes ; groupe : une fiche, une sous-fiche par espèce', () => {
  const darvask = espece('monstres/darvask');
  const [f] = fichesDeMonstres([carte(darvask, 'jeune', 'ennemi_simple'), carte(darvask, 'gros', 'ennemi_simple'), carte(darvask, 'delta', 'ennemi_simple')]);
  assert.deepEqual(f.facettes.categorie, ['ennemi_simple']);
  const groupe = { id: 'groupes/ottar', nom: 'Ottar', description: '' };
  const [a, b, c] = ['presque-ottar', 'ottar-chariot', 'ottar-fou'].map((n) => espece(`monstres/${n}`, { groupe }));
  const fiches = fichesDeMonstres([carte(a, 'presque-ottar', 'boss'), carte(b, 'ottar-chariot', 'boss'), seule(c)]);
  assert.equal(fiches.length, 1);
  assert.equal(fiches[0].id, 'groupes/ottar');
  assert.equal(fiches[0].ancre, 'groupe-ottar');
  assert.equal(fiches[0].nom, 'Ottar');
  assert.deepEqual(fiches[0].sousFiches.map((s) => s.espece.id), [a.id, b.id, c.id]);
  assert.deepEqual(fiches[0].facettes.categorie, ['boss']);
});

test('empreinte d’une fiche : change quand une carte s’ajoute à l’une de ses espèces, pas sinon', () => {
  const blob = espece('monstres/blob-bleu');
  const avant = fichesDeMonstres([carte(blob, 'blob-bleu', 'ennemi_simple')])[0];
  const meme = fichesDeMonstres([carte(blob, 'blob-bleu', 'ennemi_simple')])[0];
  const apres = fichesDeMonstres([carte(blob, 'blob-bleu', 'ennemi_simple'), carte(blob, 'blob-prune', 'mini_boss')])[0];
  assert.equal(empreinteDeFiche(avant), empreinteDeFiche(meme));
  assert.notEqual(empreinteDeFiche(avant), empreinteDeFiche(apres));
});

test('la ligne par défaut d’une fiche : la carte par défaut de sa première espèce, sinon l’espèce sans carte', async () => {
  const { ligneParDefaut } = await import('../src/lib/bestiaire-fiches.mjs');
  const blob = espece('monstres/blob-bleu');
  const [f] = fichesDeMonstres([carte(blob, 'blob-boss', 'boss'), carte(blob, 'blob-simple', 'ennemi_simple')]);
  assert.equal(ligneParDefaut(f).nom, 'blob-simple');
  const groupe = { id: 'groupes/ottar', nom: 'Ottar', description: '' };
  const [a, b] = ['ottar-fou', 'ottar-chariot'].map((n) => espece(`monstres/${n}`, { groupe }));
  const [g] = fichesDeMonstres([seule(a), carte(b, 'ottar-chariot', 'boss')]);
  assert.equal(ligneParDefaut(g).id, 'monstres/ottar-fou');
});
