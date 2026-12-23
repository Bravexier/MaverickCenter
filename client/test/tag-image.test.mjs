// Le tag d'une image à l'écran (src/scripts/tag-image.mjs) : le badge, le formulaire et leur place dans la boîte « Recadrer le portrait »
// (src/scripts/portrait.mjs ; décisions R445 et suivantes).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { lireLesLiens, memeTag, tagCourt, tagLong } from '../src/lib/galerie.mjs';
import { LONGUEUR_MAX_PORTRAIT, PIXELS_MAX_PORTRAIT } from '../src/lib/portrait.mjs';
import { attendre, fauxDocument } from './aide-faux-dom.mjs';

// les feuilles de style que Vite importe en texte (`?raw`) : vides ici
registerHooks({ load: (url, contexte, suite) => (url.includes('.css') ? { format: 'module', source: "export default '';", shortCircuit: true } : suite(url, contexte)) });

const document = fauxDocument();
globalThis.document = document;
const { badgeDuTag, formulaireDuTag } = await import('../src/scripts/tag-image.mjs');
const { ouvrirRecadrage, reduireImage } = await import('../src/scripts/portrait.mjs');

const champ = (racine, nom) => racine.querySelector(`[name="tag-${nom}"]`);
const bloc = (racine, nom) => champ(racine, nom).closest('.tag-champ');
const cocher = (racine, genre) => {
  const radio = racine.querySelector(`input[value="${genre}"]`);
  radio.checked = true;
  radio.dispatchEvent(new Event('change'));
};
const saisir = (racine, nom, valeur) => {
  champ(racine, nom).value = valeur;
  champ(racine, nom).dispatchEvent(new Event('input'));
};

test('badge : classes et texte ; un nom qui contient des balises reste du texte', () => {
  const t = { genre: 'ia', nom: '<img src=x>', proprietaire: 'P', liens: [] };
  const petit = badgeDuTag(t);
  assert.equal(petit.className, 'tag-image tag-image--ia');
  assert.equal(petit.textContent, tagCourt(t));
  assert.equal(petit.querySelector('img'), null);
  const grand = badgeDuTag({ ...t, genre: 'artiste', proprietaire: null }, { grand: true });
  assert.equal(grand.className, 'tag-image tag-image--grand');
  assert.equal(grand.textContent, tagLong({ ...t, genre: 'artiste', proprietaire: null }));
  badgeDuTag(t);
  assert.equal(document.querySelectorAll('style[data-tag-image]').length, 1, 'la feuille n’est insérée qu’une fois');
});

test('formulaire neuf : rien de coché ; cocher « Une IA » montre ses champs', () => {
  const appels = [];
  const f = formulaireDuTag({ surChange: (ok) => appels.push(ok) });
  assert.deepEqual(appels, [false]);
  assert.equal(f.lire().tag, null);
  assert.equal(f.valide(), false);
  assert.equal(f.racine.querySelector('.tag-apercu').classList.contains('tag-erreur'), true, 'le genre manquant est montré');
  cocher(f.racine, 'ia');
  assert.equal(appels.at(-1), true);
  assert.equal(bloc(f.racine, 'ia').hidden, false);
  assert.equal(bloc(f.racine, 'proprietaire').hidden, false);
  assert.equal(bloc(f.racine, 'artiste').hidden, true);
  assert.equal(f.racine.querySelector('.tag-apercu').classList.contains('tag-erreur'), false);
  assert.equal(f.valide(), true);
  assert.deepEqual(f.lire(), { tag: { genre: 'ia', nom: null, proprietaire: null, liens: [] } });
});

test('formulaire prérempli : lire() rend le même tag', () => {
  for (const tag of [
    { genre: 'ia', nom: 'Claude', proprietaire: 'P', liens: ['https://a.fr', 'https://b.fr'] },
    { genre: 'artiste', nom: 'Un nom', proprietaire: null, liens: [] },
  ]) {
    const f = formulaireDuTag({ tag });
    assert.equal(memeTag(f.lire().tag, tag), true, JSON.stringify(f.lire().tag));
  }
});

test('adresse fautive : valide() faux, l’erreur est montrée', () => {
  const f = formulaireDuTag({ tag: { genre: 'artiste', nom: null, proprietaire: null, liens: [] } });
  saisir(f.racine, 'liens', 'https://a.fr\npas une adresse');
  assert.equal(f.valide(), false);
  const erreur = f.racine.querySelector('p.tag-erreur');
  assert.equal(erreur.hidden, false);
  assert.equal(erreur.textContent, lireLesLiens('https://a.fr\npas une adresse').erreur);
  assert.equal(champ(f.racine, 'liens').getAttribute('aria-invalid'), 'true');
  saisir(f.racine, 'liens', 'https://a.fr');
  assert.equal(erreur.hidden, true);
  assert.equal(champ(f.racine, 'liens').getAttribute('aria-invalid'), 'false');
});

test('adresse fautive quittée au pointeur : l’erreur attend le relâchement, pour ne pas déplacer le bouton visé', async () => {
  const f = formulaireDuTag({ tag: { genre: 'artiste', nom: null, proprietaire: null, liens: [] } });
  const saisie = champ(f.racine, 'liens');
  const erreur = f.racine.querySelector('p.tag-erreur');
  const quitter = () => {
    document.activeElement = saisie;
    saisir(f.racine, 'liens', 'non');
    assert.equal(erreur.hidden, true, 'rien pendant la frappe');
    document.activeElement = null;
    saisie.dispatchEvent(new Event('blur'));
  };
  document.dispatchEvent(new Event('pointerdown'));
  quitter();
  assert.equal(erreur.hidden, true, 'bouton encore enfoncé');
  document.dispatchEvent(new Event('pointerup'));
  assert.equal(erreur.hidden, true, 'le clic passe d’abord');
  await attendre();
  assert.equal(erreur.hidden, false);
  // au clavier (aucun bouton enfoncé), tout de suite
  quitter();
  assert.equal(erreur.hidden, false);
});

test('titre et flou : seulement s’ils sont donnés', () => {
  const nu = formulaireDuTag();
  assert.equal(champ(nu.racine, 'titre'), null);
  assert.equal(champ(nu.racine, 'flou'), null);
  assert.deepEqual(Object.keys(nu.lire()), ['tag']);
  const f = formulaireDuTag({ titre: null, flou: false });
  assert.equal(f.lire().titre, null);
  assert.equal(f.lire().floutee, false);
  saisir(f.racine, 'titre', '  Un titre ');
  champ(f.racine, 'flou').checked = true;
  assert.equal(f.lire().titre, 'Un titre');
  assert.equal(f.lire().floutee, true);
  const rempli = formulaireDuTag({ titre: 'Un titre', flou: true });
  assert.equal(rempli.lire().titre, 'Un titre');
  assert.equal(rempli.lire().floutee, true);
});

test('une IA avec propriétaire, puis « Un artiste » : le propriétaire ne suit pas', () => {
  const f = formulaireDuTag({ tag: { genre: 'ia', nom: 'N', proprietaire: 'P', liens: [] } });
  cocher(f.racine, 'artiste');
  assert.equal(f.lire().tag.proprietaire, null);
});

/** Une image et une toile d'essai pour reduireImage ; rend les toiles dessinées. */
function toilesDEssai(largeur, hauteur) {
  const toiles = [];
  URL.createObjectURL = () => 'blob:essai';
  URL.revokeObjectURL = () => {};
  globalThis.Image = class {
    set src(_) {
      this.naturalWidth = largeur;
      this.naturalHeight = hauteur;
      queueMicrotask(() => this.onload());
    }
  };
  const creer = document.createElement;
  document.createElement = (nom) => {
    if (nom !== 'canvas') return creer(nom);
    const toile = { getContext: () => ({ drawImage() {} }), toDataURL: () => 'data:image/webp;base64,AAAA' };
    toiles.push(toile);
    return toile;
  };
  return { toiles, rendre: () => { document.createElement = creer; } };
}

test('reduireImage : le plus grand côté est borné à la demande ; sans option, comme avant', async () => {
  const { toiles, rendre } = toilesDEssai(3000, 2000);
  try {
    await reduireImage({}, { coteMax: 1400, pixelsMax: Infinity });
    assert.deepEqual([toiles.at(-1).width, toiles.at(-1).height], [1400, 933]);
    await reduireImage({});
    assert.ok(toiles.at(-1).width * toiles.at(-1).height <= PIXELS_MAX_PORTRAIT);
    assert.ok(toiles.at(-1).width > 900);
    // la longueur visée se règle aussi : une image qui n'y tient jamais est refusée
    await assert.rejects(reduireImage({}, { longueurMax: 5 }), /trop lourde/);
    assert.ok(LONGUEUR_MAX_PORTRAIT > 5);
  } finally {
    rendre();
  }
});

test('reduireImage : une image en hauteur est bornée par sa hauteur', async () => {
  const { toiles, rendre } = toilesDEssai(2000, 3000);
  try {
    await reduireImage({}, { coteMax: 1400, pixelsMax: Infinity });
    assert.deepEqual([toiles.at(-1).width, toiles.at(-1).height], [933, 1400]);
  } finally {
    rendre();
  }
});

/** Ouvre la boîte et charge son image, comme le ferait un navigateur ; `fermer` rend la réponse de la boîte. */
function ouvrir(options) {
  const reponse = ouvrirRecadrage('data:image/webp;base64,AAAA', undefined, options);
  const d = document.getElementById('recadrage');
  const q = (id) => d.querySelector(`#${id}`);
  q('recadrage-vue').clientWidth = 200;
  Object.assign(q('recadrage-image'), { style: {}, naturalWidth: 300, naturalHeight: 300 });
  q('recadrage-image').onload();
  return {
    d,
    q,
    envoyer: () => q('recadrage-formulaire').onsubmit({ preventDefault() {} }),
    fermer: async () => {
      d.close();
      d.onclose();
      await attendre();
      return reponse;
    },
  };
}

test('boîte du portrait avec un tag à choisir : « Valider » grisé, puis le tag avec le cadrage', async () => {
  globalThis.document = document;
  document.getElementById('recadrage')?.remove();
  const boite = ouvrir({ tag: null });
  assert.ok(boite.d.querySelector('.tag-champs'));
  assert.ok(boite.d.textContent.includes('L’image arrive aussi dans la galerie, avec ce tag.'));
  assert.equal(boite.q('recadrage-valider').disabled, true);
  cocher(boite.d, 'artiste');
  assert.equal(boite.q('recadrage-valider').disabled, false);
  // une adresse fautive garde la boîte ouverte
  saisir(boite.d, 'liens', 'non');
  boite.envoyer();
  assert.equal(boite.d.ouvert, true);
  saisir(boite.d, 'liens', '');
  boite.envoyer();
  assert.equal(boite.d.ouvert, false);
  const rendu = await boite.fermer();
  assert.deepEqual(rendu, { x: 0.5, y: 0.5, zoom: 1, tag: { genre: 'artiste', nom: null, proprietaire: null, liens: [] } });
  assert.equal(boite.d.querySelector('.tag-champs'), null, 'le formulaire est retiré à la fermeture');
  assert.ok(!boite.d.textContent.includes('galerie'));
});

test('boîte du portrait sans tag : ni formulaire, ni clé « tag »', async () => {
  // après une ouverture annulée avec le genre à choisir, « Valider » est resté grisé : l'ouverture suivante le remet en service
  const annulee = ouvrir({ tag: null });
  assert.equal(annulee.q('recadrage-valider').disabled, true);
  assert.equal(await annulee.fermer(), null);
  const boite = ouvrir({});
  assert.equal(boite.d.querySelector('.tag-champs'), null);
  assert.equal(boite.q('recadrage-valider').disabled, false);
  boite.envoyer();
  assert.deepEqual(Object.keys(await boite.fermer()).sort(), ['x', 'y', 'zoom']);
});

test('le dialogue écrit dans la page de la fiche porte ce dont portrait.mjs se sert', () => {
  const page = readFileSync(new URL('../src/pages/fiche/index.astro', import.meta.url), 'utf8');
  const dialogue = page.match(/<dialog class="recadrage" id="recadrage"[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(dialogue);
  const script = readFileSync(new URL('../src/scripts/portrait.mjs', import.meta.url), 'utf8');
  const ids = new Set([...script.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]));
  assert.ok(ids.has('recadrage-valider'));
  for (const id of ids) assert.ok(dialogue.includes(`id="${id}"`), id);
  assert.ok(dialogue.includes('class="recadrage__boutons"'));
});
