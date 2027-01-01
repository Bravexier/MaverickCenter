// Ce que le mode modification demande et dessine pour un objet légendaire (lib/objets-legendaires-edition.mjs), et l'aide de l'effet d'une arme. Objets inventés.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ECRITURES_COMPTEES } from '../src/lib/arme-champs.mjs';
import { ENTITES, TABLES } from '../src/lib/edition-modele.mjs';
import { COLONNES_DES_CARACTERISTIQUES, LORE_A_ECRIRE } from '../src/lib/objets-legendaires.mjs';
import {
  adresseDeLEcu, champsDeCategorieEtMagies, champsDeCreationDObjet, champsDeForme, htmlDeLaPageDObjet, htmlDUneForme, magiesApres,
} from '../src/lib/objets-legendaires-edition.mjs';

const listes = { famillesDArmes: [{ valeur: 'famille-essai', libelle: 'Famille d’essai' }], magiesDesEcus: [{ id: 'feu', valeur: 'feu', libelle: 'Feu' }] };

test('le formulaire de création reprend les champs du modèle, leurs aides et la catégorie « arme » d’office', () => {
  const champs = champsDeCreationDObjet(listes);
  assert.deepEqual(champs.map((c) => c.nom), Object.keys(ENTITES.objet_legendaire.champs));
  const par = Object.fromEntries(champs.map((c) => [c.nom, c]));
  assert.equal(par.categorie.valeur, 'arme');
  assert.equal(par.categorie.aide, ENTITES.objet_legendaire.champs.categorie.aide);
  assert.deepEqual(par.magies.choix, listes.magiesDesEcus);
  assert.deepEqual(par.magies.valeur, []);
  assert.ok(par.magies.vide);
  assert.deepEqual(par.famille_id.choix, listes.famillesDArmes);
  assert.equal(par.degats.aide, ENTITES.objet_legendaire.champs.degats.aide);
  assert.deepEqual(champs.filter((c) => c.requis).map((c) => c.nom), ['nom', 'categorie']);
});

test('les formulaires « Catégorie et magies » et « Nouvelle forme »', () => {
  const [categorie, magies] = champsDeCategorieEtMagies(listes, { categorie: 'autre', magies: ['feu'] });
  assert.equal(categorie.valeur, 'autre');
  assert.deepEqual(magies.valeur, ['feu']);
  assert.deepEqual(champsDeForme().map((c) => [c.nom, c.requis]), [['titre', true]]);
});

test('les magies d’un objet suivent les lignes en attente, dans l’ordre des rangs', () => {
  let magies = [[1, 'feu'], [2, 'eau']];
  magies = magiesApres(magies, 1, { magie_id: 'terre' });
  magies = magiesApres(magies, 2, null);
  magies = magiesApres(magies, 4, { magie_id: 'air' });
  assert.deepEqual(magies, [[1, 'terre'], [4, 'air']]);
  assert.match(adresseDeLEcu(listes, ['feu']), /^data:image\/svg\+xml/);
  assert.match(adresseDeLEcu(listes, ['magie-inconnue']), /^data:image\/svg\+xml/);
});

test('une forme a un champ par caractéristique ; le tag de famille pour une arme seulement', () => {
  const arme = htmlDUneForme('lore/objet-d-essai', 2, 'arme');
  for (const colonne of ['titre', 'type_objet', 'famille_id', 'texte', ...COLONNES_DES_CARACTERISTIQUES]) {
    assert.ok(arme.includes(`&quot;rang&quot;:2},&quot;${colonne}&quot;`), colonne);
  }
  assert.ok(!htmlDUneForme('lore/objet-d-essai', 2, 'autre').includes('famille_id'));
});

test('la page dessinée d’un objet porte tous ses champs, son lore à écrire et échappe son titre', () => {
  const page = (corps) => htmlDeLaPageDObjet({ id: 'lore/objet-d-essai', titre: '<Essai>', base: '/', categorie: 'arme', magies: [[1, 'feu']], formes: [2], corps });
  const html = page(`${LORE_A_ECRIRE}\n`);
  assert.ok(!html.includes('<Essai>'));
  for (const colonne of Object.keys(TABLES.objet_legendaire.colonnes).filter((c) => c !== 'categorie')) assert.ok(html.includes(`&quot;${colonne}&quot;`), colonne);
  assert.ok(html.includes('data-ed-corps="lore/objet-d-essai"') && html.includes('data-obj-invite'));
  assert.ok(!page('Un lore d’essai.').includes('data-obj-invite'));
});

test('l’aide de l’effet d’une arme cite les écritures comptées', () => {
  for (const ecriture of ECRITURES_COMPTEES) assert.ok(TABLES.arme.colonnes.effet.aide.includes(ecriture), ecriture);
});
