// Le mur de la galerie, en règles pures (src/lib/galerie-mur.mjs) : filtres croisés et comptes, rangées, titre tiré d'un nom de fichier, provenance, et ce que dit
// la suppression (R449, R454).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEXTE_MAX, tagCourt } from '../src/lib/galerie.mjs';
import {
  FILTRES_VIDES, PROVENANCES, comptesParGenre, filtrer, nomsDuFiltre, ouElleSert, phrasesDeLaSuppression, rangees, texteDeLaProvenance, texteDuCompte, titreDuFichier,
} from '../src/lib/galerie-mur.mjs';

const artiste = (nom = null) => ({ genre: 'artiste', nom, proprietaire: null, liens: [] });
const ia = (nom = null, proprietaire = null) => ({ genre: 'ia', nom, proprietaire, liens: [] });
const image = (id, provenance, tag, plus = {}) => ({ id, provenance, tag, titre: null, de: null, a_moi: false, retiree: false, totale: null, ...plus });

const IMAGES = [
  image('a', 'pretire', artiste('Élodie'), { titre: 'Sire Gauvain' }),
  image('b', 'bestiaire', ia('Claude', 'P'), { titre: 'Dragon' }),
  image('c', 'illustration', artiste(), { titre: 'La forêt' }),
  image('d', 'illustration', artiste('Élodie')),
  image('e', 'personnage', ia(), { retiree: true, titre: 'Retirée' }),
  image('f', 'ecu', ia('Claude', 'P')),
];
const ids = (liste) => liste.map((i) => i.id).join('');
const avec = (f) => ({ ...FILTRES_VIDES, ...f });

test('filtres : genre, provenance, texte sans accent ni casse ; une retirée n’est vue que sous « Retirées »', () => {
  assert.equal(ids(filtrer(IMAGES, FILTRES_VIDES)), 'abcdf');
  assert.equal(ids(filtrer(IMAGES, avec({ genre: 'artiste' }))), 'acd');
  assert.equal(ids(filtrer(IMAGES, avec({ provenance: 'illustration' }))), 'cd');
  assert.equal(ids(filtrer(IMAGES, avec({ provenance: 'personnage' }))), '');
  assert.equal(ids(filtrer(IMAGES, avec({ provenance: 'retirees' }))), 'e');
  assert.equal(ids(filtrer(IMAGES, avec({ texte: 'FORET' }))), 'c');
  assert.equal(ids(filtrer(IMAGES, avec({ texte: 'elodie' }))), 'ad', 'le tag entier');
  assert.equal(ids(filtrer(IMAGES, avec({ texte: 'ecus des' }))), 'f', 'la provenance');
  assert.equal(ids(filtrer(IMAGES, avec({ genre: 'ia', texte: 'dragon' }))), 'b');
});

test('comptes par genre et noms du filtre : chacun ignore son propre filtre ; les inconnus à la fin', () => {
  assert.deepEqual(comptesParGenre(IMAGES, avec({ genre: 'ia' })), { '': 5, artiste: 3, ia: 2 });
  assert.deepEqual(comptesParGenre(IMAGES, avec({ provenance: 'illustration' })), { '': 2, artiste: 2, ia: 0 });
  const noms = nomsDuFiltre(IMAGES, FILTRES_VIDES);
  assert.deepEqual(noms.map((n) => [tagCourt(n.tag), n.n]), [['Élodie', 2], ['Claude · P', 2], ['Artiste inconnu', 1]]);
  const claude = noms[1].cle;
  assert.equal(ids(filtrer(IMAGES, avec({ nom: claude }))), 'bf');
  assert.deepEqual(nomsDuFiltre(IMAGES, avec({ nom: claude })), noms, 'le filtre de nom ne réduit pas ses propres choix');
  assert.deepEqual(nomsDuFiltre(IMAGES, avec({ genre: 'ia' })).map((n) => n.n), [2]);
  assert.equal(PROVENANCES.length, 6);
});

test('texte du compte', () => {
  assert.equal(texteDuCompte(262, 262), '262 images');
  assert.equal(texteDuCompte(1, 262), '1 image sur 262');
  assert.equal(texteDuCompte(3, 262), '3 images sur 262');
  assert.equal(texteDuCompte(1, 1), '1 image');
});

test('rangées : chaque ligne pleine tient dans la largeur, la dernière garde la hauteur visée', () => {
  const rapports = [1.5, 0.7, 1, 2, 0.6];
  const r = rangees(rapports, 900, 8);
  assert.equal(r.length, 5);
  const premiere = r.slice(0, 4);
  const prise = premiere.reduce((s, t) => s + t.largeur, 0) + 8 * 3;
  assert.ok(prise <= 900 && 900 - prise < 2, `${prise}`);
  assert.equal(new Set(premiere.map((t) => t.hauteur)).size, 1);
  assert.equal(r[4].hauteur, 235);
  assert.equal(rangees([1], 400, 8)[0].hauteur, 165);
  assert.equal(rangees([1], 700, 8)[0].hauteur, 200);
  assert.equal(rangees([10], 4000, 8)[0].largeur, 2 * 235, 'rapport borné à 2');
  assert.equal(rangees([0.1], 4000, 8)[0].largeur, Math.floor(0.55 * 235 * 10) / 10, 'rapport borné à 0,55');
});

test('titre tiré d’un nom de fichier : rien pour un nom d’appareil', () => {
  for (const nom of ['IMG_2022.jpg', 'image.png', 'unknown.webp', 'Sans titre.png', 'RN image.jpg', 'DSC0001.JPG', 'Screenshot 1.png', '20260101.jpg']) assert.equal(titreDuFichier(nom), '', nom);
  assert.equal(titreDuFichier('dragon_rouge.png'), 'dragon rouge');
  assert.equal(titreDuFichier(`${'a'.repeat(300)}.png`).length, TEXTE_MAX);
});

test('provenance d’une image', () => {
  const de = (provenance, plus) => texteDeLaProvenance(image('x', provenance, artiste(), { de: { id: '1', nom: 'N' }, ...plus }));
  assert.equal(de('pretire'), 'Portrait de N, prétiré');
  assert.equal(de('personnage'), 'Portrait de N');
  assert.equal(de('personnage', { a_moi: true }), 'Portrait de votre personnage');
  assert.equal(de('bestiaire'), 'Bestiaire, N');
  assert.equal(de('ecu'), 'Écus des magies');
  assert.equal(de('illustration'), 'Illustration');
  assert.equal(de('site'), 'Logo du site');
});

const portee = (efface, reste = null, plus = {}) => image('x', 'pretire', artiste(), { de: { id: '1', nom: 'N' }, totale: { possible: true, raison: null, efface, reste }, ...plus });
const fiches = (n, bestiaire = false) => ({ fiches: n, bestiaire });

test('suppression : ce que l’image quitte, selon les fiches et le bestiaire', () => {
  for (const [efface, ou] of [
    [fiches(1), 'la fiche de N'],
    [fiches(2), 'la fiche de N et d’une autre fiche'],
    [fiches(4), 'la fiche de N et de 3 autres fiches'],
    [fiches(1, true), 'la fiche de N et du bestiaire'],
    [fiches(2, true), 'la fiche de N, d’une autre fiche et du bestiaire'],
    [fiches(4, true), 'la fiche de N, de 3 autres fiches et du bestiaire'],
    [fiches(0, true), 'la carte « N » du bestiaire'],
  ]) {
    const p = phrasesDeLaSuppression(portee(efface));
    assert.equal(p.simple, `Elle restera sur ${ou}.`);
    assert.equal(p.totale, `Elle disparaîtra aussi de ${ou}. C’est définitif.`);
    assert.equal(p.raison, null);
  }
  assert.equal(ouElleSert(portee(fiches(1), null, { a_moi: true })), 'la fiche de personnage');
});

test('suppression : ce qui garde l’image', () => {
  for (const [reste, suite] of [
    [fiches(1), ' Elle restera sur 1 autre fiche.'],
    [fiches(3), ' Elle restera sur 3 autres fiches.'],
    [fiches(0, true), ' Elle restera au bestiaire.'],
    [fiches(3, true), ' Elle restera sur 3 autres fiches et au bestiaire.'],
  ]) assert.ok(phrasesDeLaSuppression(portee(fiches(1), reste)).totale.endsWith(`C’est définitif.${suite}`), suite);
});

test('suppression : illustration, et chaque raison d’une case grisée', () => {
  const seule = 'Cette image n’est utilisée nulle part ailleurs : elle sera effacée du site.';
  const illustration = image('x', 'illustration', artiste(), { totale: { possible: true, raison: null, efface: null, reste: null } });
  assert.deepEqual(phrasesDeLaSuppression(illustration), { simple: seule, totale: seule, raison: null });
  assert.equal(ouElleSert(illustration), null);
  const impossible = (provenance, raison) => phrasesDeLaSuppression(image('x', provenance, artiste(), { de: { id: '1', nom: 'N' }, totale: { possible: false, raison, efface: null, reste: null } }));
  assert.deepEqual(impossible('bestiaire', 'production'), { simple: 'Elle restera sur la carte « N » du bestiaire.', totale: null, raison: 'Le bestiaire ne se modifie que sur le site de dev.' });
  assert.deepEqual(impossible('ecu', 'code'), { simple: 'Elle restera sur les pages du site.', totale: null, raison: 'Cette image fait partie du site lui-même : elle ne se supprime pas d’ici.' });
  assert.equal(impossible('site', 'code').simple, 'Elle restera sur les pages du site.');
  assert.deepEqual(impossible('personnage', 'sans_joueur'), { simple: 'Elle restera sur la fiche de N.', totale: null, raison: 'Cette fiche n’a plus de joueur : personne ne peut la modifier.' });
});
