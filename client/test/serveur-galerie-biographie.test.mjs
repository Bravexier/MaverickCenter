// Les images de biographie dans la galerie (R447, R449, R451, R479) : le dépôt et son tag, une seule carte avec le portrait, les droits sur les images,
// l'image « du site » d'un prétiré et la suppression totale. Base sans contenu : test/aide-galerie.mjs.
//   node --test test/serveur-galerie-biographie.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { IMAGES, mondeDeLaGalerie } from './aide-galerie.mjs';
import { empreinte as E } from '../src/lib/portrait.mjs';

const IA = { genre: 'ia', nom: 'Essai', proprietaire: null, liens: [] };
const ARTISTE = { genre: 'artiste', nom: 'Peintre', proprietaire: null, liens: [] };
const citer = (image) => `![centre moyenne](image:${E(image)})`;
const site = (image) => `portrait:${E(image)}`;
const deFiche = (id, image) => `fiche:${id}:${E(image)}`;
const url = (id, reste = '') => `/api/personnages/${encodeURIComponent(id)}/${reste}`;
const galerie = (id, reste = '') => `/api/galerie/${encodeURIComponent(id)}/${reste}`;
const json = (r) => JSON.parse(r.brut ?? JSON.stringify(r.corps));

function monde(t) {
  const m = mondeDeLaGalerie(t, { edition: false });
  const req = (methode, chemin, o) => {
    const r = m.appel(methode, chemin, o);
    return { statut: r.statut, corps: json(r) };
  };
  const deposer = (id, image, { de = 'a', tag = IA } = {}) => req('PUT', url(id, 'biographie/'), { de, corps: { image, tag } });
  const lire = (id, de) => req('GET', url(id), { de }).corps.personnage;
  const ecrireTexte = (id, biographie, de = 'a') => req('PUT', url(id), { de, corps: { version: lire(id, de).version, biographie } });
  const lignes = () => m.db.prepare('SELECT id, genre, nom, mise_en_ligne_par, supprimee_le FROM galerie_image ORDER BY id').all().map((l) => ({ ...l }));
  const images = (id) => m.db.prepare('SELECT empreinte FROM personnage_biographie_image WHERE personnage_id = ?').all(id).map((l) => l.empreinte);
  const octets = (id, de) => m.appel('GET', galerie(id, 'image/'), { de }).statut;
  return { ...m, req, deposer, lire, ecrireTexte, lignes, images, octets };
}

test('R446, R447 : le dépôt d’une image neuve exige son tag et la note ; le redépôt ne le redemande pas et n’écrase pas un tag écrit', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Alice', null);
  for (const tag of [null, { nom: 'Sans genre' }]) {
    const r = m.deposer(id, IMAGES.png, { tag });
    assert.equal(r.statut, 400, JSON.stringify(r.corps));
    assert.ok(r.corps.problemes.length);
  }
  assert.deepEqual([m.lignes(), m.images(id)], [[], []]);
  assert.equal(m.deposer(id, IMAGES.png).statut, 201);
  const carte = m.une('a', deFiche(id, IMAGES.png));
  assert.deepEqual([carte.tag.genre, carte.tag.nom, carte.provenance, carte.mise_en_ligne.par, carte.modifiable], ['ia', 'Essai', 'personnage', 'Alice', true]);
  assert.equal(m.deposer(id, IMAGES.png, { tag: null }).statut, 200);
  assert.equal(m.deposer(id, IMAGES.png, { tag: ARTISTE }).statut, 200);
  assert.equal(m.une('a', deFiche(id, IMAGES.png)).tag.nom, 'Essai');
});

test('la même image en portrait et en biographie : une carte, un tag, une fiche comptée une fois', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Alice', IMAGES.webp);
  assert.equal(m.deposer(id, IMAGES.webp).statut, 201);
  assert.equal(m.liste('createur').filter((i) => i.empreinte === E(IMAGES.webp)).length, 1);
  assert.equal(m.lignes().length, 1);
  assert.equal(m.une('createur', deFiche(id, IMAGES.webp)).totale.efface.fiches, 1);
});

test('R451 : une image de biographie et ses octets ne se voient que de qui voit la fiche (privée, MJ, tous, groupe)', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Alice', null);
  m.deposer(id, IMAGES.png);
  const carte = deFiche(id, IMAGES.png);
  const vu = (de) => {
    const present = Boolean(m.une(de, carte));
    assert.equal(m.octets(carte, de), present ? 200 : 404, de);
    return present;
  };
  assert.deepEqual(['a', 'b', 'mj', 'createur', 'rien'].map(vu), [true, false, false, true, false]);
  m.db.prepare("UPDATE personnage SET visibilite = 'mj' WHERE id = ?").run(id);
  assert.deepEqual(['b', 'mj'].map(vu), [false, true]);
  m.db.prepare("UPDATE personnage SET visibilite = 'tous' WHERE id = ?").run(id);
  assert.deepEqual(['b', 'mj', 'rien'].map(vu), [true, true, false], 'tous : tout compte');
  m.db.prepare("UPDATE personnage SET visibilite = 'privee' WHERE id = ?").run(id);
  m.db.prepare("INSERT INTO personnage_partage (personnage_id, utilisateur_id) VALUES (?, 'u-b')").run(id);
  assert.equal(vu('b'), true, 'fiche partagée');
  m.db.prepare('DELETE FROM personnage_partage').run();
  m.db.prepare("INSERT INTO groupe (id, nom, nature, cree_le) VALUES ('g', 'G', 'campagne', '2026-01-01T00:00:00Z')").run();
  for (const u of ['u-a', 'u-b']) m.db.prepare("INSERT INTO groupe_membre (groupe_id, utilisateur_id, role, rejoint_le) VALUES ('g', ?, 'joueur', '2026-01-01T00:00:00Z')").run(u);
  assert.equal(vu('b'), false, 'un groupe sans la fiche');
  m.db.prepare("UPDATE groupe_membre SET personnage_id = ? WHERE utilisateur_id = 'u-a'").run(id);
  assert.equal(vu('b'), true, 'fiche inscrite au groupe');
});

test('R447 : l’image de biographie d’un prétiré est « du site », vue de tous, et le reste sur la copie quand le prétiré la perd', (t) => {
  const m = monde(t);
  const pretire = m.pretire('Prétiré', null);
  assert.equal(m.deposer(pretire, IMAGES.png, { de: 'createur' }).statut, 201);
  assert.equal(m.ecrireTexte(pretire, citer(IMAGES.png), 'createur').statut, 200);
  assert.equal(m.octets(site(IMAGES.png), 'rien'), 200);
  const copie = m.req('POST', url(pretire, 'copie/'), { de: 'a' }).corps.id;
  assert.equal(m.liste('createur').filter((i) => i.empreinte === E(IMAGES.png)).length, 1);
  // la ligne du dépôt retirée, comme pour une image d'avant la galerie : la purge la retient
  m.db.prepare('DELETE FROM galerie_image').run();
  assert.equal(m.ecrireTexte(pretire, null, 'createur').statut, 200);
  assert.deepEqual(m.images(pretire), []);
  assert.deepEqual(m.lignes().map((l) => l.id), [site(IMAGES.png)]);
  assert.equal(m.une('a', site(IMAGES.png)).de.id, copie);
  assert.equal(m.octets(site(IMAGES.png), 'b'), 404, 'la copie est privée');
});

test('R449 : la suppression totale retire la ligne image et sa citation de chaque fiche, jamais d’une fiche détachée', (t) => {
  const m = monde(t);
  const pretire = m.pretire('Prétiré', null);
  m.deposer(pretire, IMAGES.png, { de: 'createur' });
  m.ecrireTexte(pretire, `Début\n\n${citer(IMAGES.png)}\n\nFin`, 'createur');
  const copie = m.req('POST', url(pretire, 'copie/'), { de: 'a' }).corps.id;
  const detachee = m.req('POST', url(pretire, 'copie/'), { de: 'b' }).corps.id;
  m.db.prepare("UPDATE personnage SET nature = 'detachee', proprietaire_id = NULL WHERE id = ?").run(detachee);
  const carte = m.une('createur', site(IMAGES.png));
  assert.deepEqual([carte.totale.efface.fiches, carte.totale.reste.fiches], [2, 1]);
  const version = m.lire(copie, 'a').version;
  const r = m.req('DELETE', `${galerie(carte.id)}?totale=1`, { de: 'createur', corps: { version: carte.version } });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  for (const id of [pretire, copie]) {
    assert.deepEqual(m.images(id), []);
    assert.equal(m.db.prepare('SELECT biographie FROM personnage WHERE id = ?').get(id).biographie, 'Début\n\nFin');
  }
  assert.deepEqual(m.images(detachee), [E(IMAGES.png)]);
  assert.notEqual(m.lire(copie, 'a').version, version, 'un envoi d’avant ne la remet pas');
});

test('R449 : une image que la page remet d’elle-même (`remise`) ne revient pas d’une suppression totale ; choisie de nouveau, si', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Héroïne', null);
  const remettre = () => m.req('PUT', url(id, 'biographie/'), { de: 'a', corps: { image: IMAGES.png, tag: IA, remise: true } });
  m.deposer(id, IMAGES.png);
  m.ecrireTexte(id, citer(IMAGES.png));
  // purgée par un enregistrement, pas supprimée : elle se remet
  m.ecrireTexte(id, 'Sans image.');
  assert.deepEqual(m.images(id), []);
  assert.equal(remettre().statut, 201);
  m.ecrireTexte(id, citer(IMAGES.png));
  const carte = m.une('createur', deFiche(id, IMAGES.png));
  assert.equal(m.req('DELETE', `${galerie(carte.id)}?totale=1`, { de: 'createur', corps: { version: carte.version } }).statut, 200);
  assert.equal(remettre().statut, 410);
  assert.deepEqual(m.images(id), []);
  assert.ok(m.lignes().find((l) => l.id === carte.id).supprimee_le, 'la suppression tient');
  assert.equal(m.deposer(id, IMAGES.png).statut, 201);
});

test('R452 : la fiche dit ses images floutées, retirées de la galerie comprises, à qui la voit', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Héroïne', null);
  m.deposer(id, IMAGES.png);
  m.ecrireTexte(id, citer(IMAGES.png));
  const floutees = (de) => m.req('GET', url(id, 'biographie/'), { de });
  assert.deepEqual(floutees('a').corps, { floutees: [] });
  const carte = m.une('createur', deFiche(id, IMAGES.png));
  const floue = m.req('PUT', galerie(carte.id), { de: 'createur', corps: { version: carte.version, floutee: true } }).corps.image;
  assert.equal(m.req('DELETE', galerie(carte.id), { de: 'createur', corps: { version: floue.version } }).statut, 200);
  assert.equal(m.une('a', carte.id), undefined, 'la liste de la galerie la tait à son joueur');
  assert.deepEqual(floutees('a').corps, { floutees: [E(IMAGES.png)] });
  assert.equal(floutees('b').statut, 404);
});

test('R482 : la fiche dit, à côté d’elle, que la galerie floute son portrait ; faux sans portrait, sans ligne et après un changement d’image', (t) => {
  const m = monde(t);
  const flouter = (carte) => {
    const { version } = m.une('createur', carte);
    assert.equal(m.req('PUT', galerie(carte), { de: 'createur', corps: { version, floutee: true } }).statut, 200);
  };
  const ecrire = (id, de, corps) => m.req('PUT', url(id), { de, corps: { version: m.lire(id, de).version, ...corps } });
  const dit = (id, de) => m.req('GET', url(id), { de }).corps.portrait_floute;
  assert.equal(dit(m.joueur('u-b', 'Sans portrait', null), 'b'), false);
  const joueur = m.joueur('u-a', 'Alice', IMAGES.png);
  const pretire = m.pretire('Prétiré', IMAGES.jpeg);
  for (const [id, de, carte] of [[joueur, 'a', deFiche(joueur, IMAGES.png)], [pretire, 'createur', site(IMAGES.jpeg)]]) {
    assert.equal(dit(id, de), false);
    flouter(carte);
    const lue = m.req('GET', url(id), { de }).corps;
    assert.deepEqual([lue.portrait_floute, 'portrait_floute' in lue.personnage], [true, false]);
    assert.equal(ecrire(id, de, { surnom: 'Un' }).corps.portrait_floute, true);
    const conflit = m.req('PUT', url(id), { de, corps: { version: lue.version, surnom: 'Deux' } });
    assert.deepEqual([conflit.statut, conflit.corps.portrait_floute], [409, true]);
  }
  assert.equal(ecrire(joueur, 'a', { portrait: IMAGES.webp }).corps.portrait_floute, false, 'image neuve');
  assert.equal(ecrire(joueur, 'a', { portrait: null }).corps.portrait_floute, false, 'portrait retiré');
  assert.equal(ecrire(joueur, 'a', { portrait: IMAGES.png }).corps.portrait_floute, true, 'la même image revenue');
  m.db.prepare('DELETE FROM galerie_image').run();
  assert.equal(dit(joueur, 'a'), false, 'sans ligne dans la galerie');
});

test('R484 : la liste des personnages dit, avec chaque portrait, que la galerie le floute, et suit le flou posé ou levé', (t) => {
  const m = monde(t);
  const joueur = m.joueur('u-a', 'Alice', IMAGES.png);
  const pretire = m.pretire('Prétiré', IMAGES.jpeg);
  const flou = (id) => m.req('GET', '/api/personnages/', { de: 'a' }).corps.personnages.find((p) => p.id === id).portrait.floute;
  for (const [id, carte] of [[joueur, deFiche(joueur, IMAGES.png)], [pretire, site(IMAGES.jpeg)]]) {
    assert.equal(flou(id), false);
    for (const floutee of [true, false]) {
      const { version } = m.une('createur', carte);
      assert.equal(m.req('PUT', galerie(carte), { de: 'createur', corps: { version, floutee } }).statut, 200);
      assert.equal(flou(id), floutee, carte);
    }
  }
  m.db.prepare('DELETE FROM galerie_image').run();
  assert.equal(flou(joueur), false, 'sans ligne dans la galerie');
});
