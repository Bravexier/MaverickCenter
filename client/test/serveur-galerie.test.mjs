// Le service de la galerie des images (R445 et suivantes) : les routes /api/galerie/, leurs droits, les lignes de galerie_image et la suppression totale.
// Chaque appel passe par `traiter` (serveur/api.mjs) ; base sans contenu, comptes et images d'essai (test/aide-galerie.mjs).
//   node --test test/serveur-galerie.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copierUnPretire, appelantDe } from '../serveur/fiches.mjs';
import { ajouterUneImage, tirerAuHasard } from '../serveur/galerie.mjs';
import { empreinteCourte } from '../serveur/partage.mjs';
import { placeDuPortrait, retenirLImageDuSite, tagDuPortrait } from '../serveur/galerie-tags.mjs';
import { empreinte } from '../src/lib/portrait.mjs';
import { EMPREINTES_DU_LOGO, LOGO, TAG_DES_ECUS, TEXTE_DU_LIEN_DES_ECUS } from '../src/lib/galerie.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { IMAGES, mondeDeLaGalerie } from './aide-galerie.mjs';

const ADRESSE = '/api/galerie/';
const adresse = (id, suite = '') => `${ADRESSE}${encodeURIComponent(id)}/${suite}`;
const E = (image) => empreinte(image);
const site = (image) => `portrait:${E(image)}`;
const deFiche = (id, image) => `fiche:${id}:${E(image)}`;
const tag = (genre = 'artiste', nom = null, liens = []) => ({ genre, nom, proprietaire: null, liens });
const ligne = (m, id) => m.db.prepare('SELECT * FROM galerie_image WHERE id = ?').get(id);
const illustration = (plus = {}) => ({ image: IMAGES.webpAlpha, vignette: IMAGES.webp, titre: null, tag: tag('ia'), floutee: false, ...plus });
/** Un PUT ou un DELETE avec la version que voit l'appelant. */
const ecrire = (m, methode, de, id, corps = {}, suite = '') => m.appel(methode, adresse(id) + suite, { de, corps: { version: m.une(de, id)?.version, ...corps } });

/** Un WebP « VP8X » dont l'en-tête annonce ces dimensions. */
function webpDe(largeur, hauteur) {
  const o = Buffer.alloc(30);
  o.write('RIFF', 0);
  o.writeUInt32LE(22, 4);
  o.write('WEBPVP8X', 8);
  o.writeUInt32LE(10, 16);
  o.writeUIntLE(largeur - 1, 24, 3);
  o.writeUIntLE(hauteur - 1, 27, 3);
  return `data:image/webp;base64,${o.toString('base64')}`;
}

test('R453 : sans aucune ligne, un visiteur voit les prétirés, le bestiaire, les écus et le logo, avec leur tag par défaut', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  const id = m.pretire('Prétiré', IMAGES.webp);
  m.monstre('bete', IMAGES.jpeg);
  m.magie('feu', 'Feu', 1);
  m.magie('inconnue', 'Sans écu', 2);
  const r = m.appel('GET', ADRESSE);
  assert.equal(r.statut, 200);
  assert.equal(r.entetes['Cache-Control'], 'private, no-cache');
  assert.equal(m.appel('GET', ADRESSE, { entetes: { 'if-none-match': r.entetes.ETag } }).statut, 304);
  const { ajouter, images } = JSON.parse(r.brut);
  assert.equal(ajouter, false);
  assert.deepEqual(images.map((i) => i.id).sort(), [site(IMAGES.webp), site(IMAGES.jpeg), 'site:ecu-feu', 'site:logo'].sort());
  const par = Object.fromEntries(images.map((i) => [i.id, i]));
  const p = par[site(IMAGES.webp)];
  assert.deepEqual([p.provenance, p.titre, p.de, p.empreinte], ['pretire', 'Prétiré', { id, nom: 'Prétiré' }, E(IMAGES.webp)]);
  assert.deepEqual(p.tag, tag());
  assert.deepEqual([p.modifiable, p.floutable, p.supprimable, p.totale.possible, p.mise_en_ligne.par], [false, false, false, false, null]);
  assert.ok(p.largeur > 0 && p.hauteur > 0);
  assert.equal(par[site(IMAGES.jpeg)].provenance, 'bestiaire');
  assert.deepEqual([par['site:ecu-feu'].provenance, par['site:ecu-feu'].titre, par['site:ecu-feu'].fichier, par['site:ecu-feu'].largeur, par['site:ecu-feu'].hauteur],
    ['ecu', 'Écu Feu', 'ecus/feu-relief.svg', 100, 112]);
  assert.deepEqual(par['site:ecu-feu'].tag, TAG_DES_ECUS);
  assert.equal(par['site:ecu-feu'].lien_texte, TEXTE_DU_LIEN_DES_ECUS);
  assert.deepEqual([par['site:logo'].provenance, par['site:logo'].titre, par['site:logo'].fichier, par['site:logo'].tag], ['site', LOGO.titre, LOGO.fichier, LOGO.tag]);
});

test('R453 : lien des écus, l’adresse du seul Créateur affiché « Lodjay » (R317) ou « Bravexier » ; aucun lien sinon', (t) => {
  const m = mondeDeLaGalerie(t);
  m.magie('feu', 'Feu', 1);
  const avec = () => m.une('createur', 'site:ecu-feu').tag.liens;
  const renommer = (id, nom) => m.db.prepare('UPDATE utilisateur SET nom_affichage = ? WHERE id = ?').run(nom, id);
  assert.deepEqual(avec(), [], 'aucun compte à ce nom');
  poserUnCompte(m.db, 'u-homonyme', 'Lodjay', undefined, { niveau: 'mj', discord_id: '323456789012345678' });
  assert.deepEqual(avec(), [], 'un MJ du même nom ne donne pas son adresse');
  poserUnCompte(m.db, 'u-brave', 'Lodjay', undefined, { niveau: 'createur', discord_id: '123456789012345678' });
  assert.deepEqual(avec(), ['https://discord.com/users/123456789012345678']);
  poserUnCompte(m.db, 'u-brave2', 'bravexier bis', undefined, { niveau: 'createur', discord_id: '223456789012345678' });
  assert.deepEqual(avec(), [], 'deux comptes');
  m.db.prepare("DELETE FROM utilisateur WHERE id = 'u-brave2'").run();
  renommer('u-brave', 'Le BRÁVEXIER du site');
  assert.deepEqual(avec(), ['https://discord.com/users/123456789012345678'], 'l’autre nom, sans regarder casse ni accents');
  renommer('u-brave', 'Quelqu’un d’autre');
  assert.deepEqual(avec(), [], 'aucun des deux noms');
  renommer('u-brave', 'Lodjay');
  m.db.prepare("UPDATE utilisateur SET discord_id = '42' WHERE id = 'u-brave'").run();
  assert.deepEqual(avec(), [], 'identifiant qui n’a pas la forme attendue');
});

test('R451 : le portrait d’une fiche privée n’est listé et servi qu’à son joueur et à un Créateur', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  const fiche = m.joueur('u-a', 'Secrète', IMAGES.webp);
  const id = deFiche(fiche, IMAGES.webp);
  for (const de of ['a', 'createur']) {
    assert.equal(m.une(de, id).provenance, 'personnage', de);
    assert.equal(m.appel('GET', adresse(id, 'image/'), { de }).statut, 200, de);
  }
  assert.equal(m.une('a', id).a_moi, true);
  assert.deepEqual(m.une('a', id).tag, tag('ia'), 'une image de fiche est d’abord « IA inconnue »');
  assert.deepEqual(m.une('a', id).mise_en_ligne, { le: null, par: 'Alice', par_moi: true });
  for (const de of ['rien', 'b', 'mj']) {
    assert.equal(m.une(de, id), undefined, de);
    assert.equal(m.appel('GET', adresse(id, 'image/'), { de }).statut, 404, de);
  }
});

test('R480 : l’image par défaut (le logo enregistré comme portrait) n’entre pas dans la galerie, d’où qu’elle vienne', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  EMPREINTES_DU_LOGO.add(E(IMAGES.webp)); // une image d'essai tient lieu de logo
  t.after(() => EMPREINTES_DU_LOGO.delete(E(IMAGES.webp)));
  const fiches = [m.joueur('u-a', 'Une', IMAGES.webp), m.joueur('u-a', 'Deux', IMAGES.webp, 'tous')];
  m.pretire('Prétiré', IMAGES.webp);
  m.monstre('bete', IMAGES.webp);
  const montree = deFiche(m.joueur('u-a', 'Trois', IMAGES.jpeg), IMAGES.jpeg);
  for (const de of ['a', 'createur']) {
    assert.deepEqual(m.liste(de).map((i) => i.id).sort(), [montree, 'site:logo'].sort(), de);
    for (const id of [site(IMAGES.webp), ...fiches.map((f) => deFiche(f, IMAGES.webp))]) assert.equal(m.appel('GET', adresse(id, 'image/'), { de }).statut, 404, id);
  }
  assert.deepEqual(tirerAuHasard(m.db, 12).images, []);
  assert.equal(m.portrait(fiches[0]), IMAGES.webp, 'la fiche garde son image');
});

test('R445 : une image du site, une carte et une ligne, où qu’elle serve', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  const premier = m.pretire('Premier', IMAGES.webp);
  m.pretire('Second', IMAGES.webp);
  m.monstre('bete', IMAGES.webp);
  const copie = copierUnPretire(m.db, premier, appelantDe({ u: 'u-a', n: 'joueur' })).id;
  const cartes = m.liste('createur').filter((i) => i.empreinte === E(IMAGES.webp));
  assert.deepEqual(cartes.map((i) => [i.id, i.titre]), [[site(IMAGES.webp), 'Premier']]);
  assert.equal(ecrire(m, 'PUT', 'createur', site(IMAGES.webp), { tag: tag('artiste', 'Nom') }).statut, 200);
  assert.equal(m.une('a', site(IMAGES.webp)).tag.nom, 'Nom');
  assert.equal(tagDuPortrait(m.db, copie, appelantDe({ u: 'u-a', n: 'joueur' })).nom, 'Nom', 'la copie suit le tag du prétiré');
  assert.equal(m.une('a', site(IMAGES.webp)).modifiable, false);
  assert.equal(tagDuPortrait(m.db, copie, appelantDe({ u: 'u-a', n: 'joueur' })).modifiable, false);
  assert.equal(ecrire(m, 'PUT', 'a', site(IMAGES.webp), { tag: tag() }).statut, 403);
  assert.equal(m.appel('GET', adresse(deFiche(copie, IMAGES.webp), 'image/'), { de: 'a' }).statut, 404);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM galerie_image').get().n, 1);
});

test('image du site que plus aucun prétiré ne porte : la ligne retenue la garde « du site », vue de qui voit une fiche qui la porte', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  const pretire = m.pretire('Prétiré', IMAGES.webp);
  const copie = copierUnPretire(m.db, pretire, appelantDe({ u: 'u-a', n: 'joueur' })).id;
  assert.equal(retenirLImageDuSite(m.db, copie), false, 'rien pour une autre fiche');
  assert.equal(retenirLImageDuSite(m.db, pretire), true);
  assert.equal(retenirLImageDuSite(m.db, pretire), false, 'la ligne existe');
  m.db.prepare('DELETE FROM personnage WHERE id = ?').run(pretire);
  assert.equal(retenirLImageDuSite(m.db, pretire), false);
  const carte = m.une('a', site(IMAGES.webp));
  assert.deepEqual([carte.provenance, carte.tag.genre, carte.tag.nom], ['personnage', 'artiste', null]);
  assert.equal(m.une('b', site(IMAGES.webp)), undefined);
  assert.deepEqual(placeDuPortrait(m.db, copie), { source: 'portrait', empreinte: E(IMAGES.webp) });
});

test('R447 : un Créateur ajoute une illustration ; les mêmes octets : `deja` ; refus sans rien écrire', (t) => {
  const m = mondeDeLaGalerie(t);
  const rien = () => m.db.prepare('SELECT count(*) AS n FROM galerie_image').get().n;
  const poster = (de, corps) => m.appel('POST', ADRESSE, { de, corps });
  for (const de of ['a', 'mj', 'rien']) assert.ok([401, 403].includes(poster(de, illustration()).statut), de);
  const refuses = [
    illustration({ image: IMAGES.png }), illustration({ vignette: IMAGES.jpeg }), illustration({ image: webpDe(1401, 10) }),
    illustration({ vignette: webpDe(10, 481) }), illustration({ tag: { nom: 'Sans genre' } }), illustration({ titre: 'x'.repeat(201) }), illustration({ floutee: 'oui' }),
  ];
  for (const corps of refuses) {
    const r = poster('createur', corps);
    assert.equal(r.statut, 400, JSON.stringify(r.corps));
    assert.ok(r.corps.problemes.length);
  }
  assert.equal(rien(), 0);
  const cree = poster('createur', illustration({ titre: '  Un titre  ' }));
  assert.equal(cree.statut, 201, JSON.stringify(cree.corps));
  const { image } = cree.corps;
  assert.deepEqual([image.provenance, image.titre, image.vignette, image.mise_en_ligne.par, image.mise_en_ligne.par_moi], ['illustration', 'Un titre', true, 'Créatrice', true]);
  assert.equal(image.totale.possible, true);
  const encore = poster('createur', illustration({ titre: 'Autre' }));
  assert.deepEqual([encore.statut, encore.corps.deja, encore.corps.image.titre], [200, true, 'Un titre']);
  assert.equal(m.appel('GET', adresse(image.id, 'vignette/')).statut, 200);
  assert.equal(m.appel('GET', adresse(image.id, 'image/')).entetes['Content-Type'], 'image/webp');
});

test('R456 : la clé de dépôt ajoute une illustration et dit l’auteur d’une image du site sans tag écrit ; rien d’autre', (t) => {
  const m = mondeDeLaGalerie(t, { depot: true });
  m.pretire('Prétiré', IMAGES.webp);
  const fiche = m.joueur('u-a', 'Privée', IMAGES.jpeg);
  const poster = (corps) => m.appel('POST', ADRESSE, { de: 'cle', corps });
  const cree = poster(illustration({ floutee: true }));
  assert.equal(cree.statut, 201, JSON.stringify(cree.corps));
  assert.deepEqual([cree.corps.image.floutee, cree.corps.image.mise_en_ligne.par], [true, null]);
  assert.equal(ligne(m, cree.corps.image.id).mise_en_ligne_par, null);

  const corps = { id: site(IMAGES.webp), tag: tag('artiste', 'Une artiste') };
  assert.equal(poster(corps).statut, 201);
  assert.equal(ligne(m, corps.id).mise_en_ligne_le, null);
  const deja = poster(corps);
  assert.deepEqual([deja.statut, deja.corps.deja], [200, true]);
  const autre = poster({ ...corps, tag: tag('ia') });
  assert.deepEqual([autre.statut, autre.corps.image.tag.nom], [409, 'Une artiste']);
  assert.equal(poster({ id: site(IMAGES.webpAlpha), tag: tag() }).statut, 404);
  for (const id of [deFiche(fiche, IMAGES.jpeg), cree.corps.image.id, 'site:logo']) assert.equal(poster({ id, tag: tag() }).statut, 400, id);

  assert.equal(m.appel('PUT', adresse(corps.id), { de: 'cle', corps: { version: 'x', tag: tag() } }).statut, 403);
  assert.equal(m.appel('DELETE', adresse(corps.id), { de: 'cle', corps: { version: 'x' } }).statut, 403);
  m.db.prepare('DELETE FROM galerie_fichier').run();
  m.db.prepare("UPDATE galerie_image SET supprimee_le = '2026-01-01T00:00:00Z', moderee_le = '2026-01-01T00:00:00Z' WHERE source = 'illustration'").run();
  assert.equal(poster(illustration()).statut, 409);
});

test('R456 : une ancienne image du site que seule la fiche d’un joueur porte ne reçoit plus son auteur ainsi', (t) => {
  const m = mondeDeLaGalerie(t, { depot: true });
  const pretire = m.pretire('Prétiré', IMAGES.webp);
  copierUnPretire(m.db, pretire, appelantDe({ u: 'u-a', n: 'joueur' }));
  retenirLImageDuSite(m.db, pretire);
  m.db.prepare('DELETE FROM personnage WHERE id = ?').run(pretire);
  assert.ok(m.une('createur', site(IMAGES.webp)), 'la carte est là, par la fiche du joueur');
  for (const de of ['createur', 'cle']) {
    assert.equal(m.appel('POST', ADRESSE, { de, corps: { id: site(IMAGES.webp), tag: tag('ia') } }).statut, 404, de);
  }
  assert.equal(ligne(m, site(IMAGES.webp)).genre, null);
});

test('R447 : la borne de poids et le type annoncé sont vérifiés sur les octets', (t) => {
  const m = mondeDeLaGalerie(t);
  const gonfle = (poids) => {
    const o = Buffer.alloc(poids);
    Buffer.from(webpDe(10, 10).split(',')[1], 'base64').copy(o);
    return `data:image/webp;base64,${o.toString('base64')}`;
  };
  const poster = (corps) => m.appel('POST', ADRESSE, { de: 'createur', corps });
  assert.equal(poster(illustration({ image: gonfle(525_001) })).statut, 400);
  assert.equal(poster(illustration({ image: IMAGES.jpeg.replace('image/jpeg', 'image/webp') })).statut, 400);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM galerie_image').get().n, 0);
  assert.equal(poster(illustration({ image: gonfle(525_000) })).statut, 201);
});

test('C2 (7, 8) : redéposée par un autre compte, une image garde son premier dépôt et son flou', (t) => {
  const m = mondeDeLaGalerie(t);
  poserUnCompte(m.db, 'u-c2', 'Second', undefined, { niveau: 'createur' });
  const { id } = m.appel('POST', ADRESSE, { de: 'createur', corps: illustration({ floutee: true }) }).corps.image;
  m.db.prepare("UPDATE galerie_image SET mise_en_ligne_le = '2026-01-01T00:00:00Z' WHERE id = ?").run(id);
  assert.equal(ecrire(m, 'DELETE', 'createur', id).statut, 200);
  const { image } = ajouterUneImage(m.db, illustration(), { appelant: appelantDe({ u: 'u-c2', n: 'createur' }) });
  assert.equal(image.floutee, true);
  assert.deepEqual([ligne(m, id).mise_en_ligne_par, ligne(m, id).mise_en_ligne_le], ['u-createur', '2026-01-01T00:00:00Z']);
});

test('en production, sans clé, un visiteur n’ajoute rien', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  m.pretire('Prétiré', IMAGES.webp);
  assert.equal(m.appel('POST', ADRESSE, { corps: illustration() }).statut, 403);
  assert.equal(m.appel('POST', ADRESSE, { corps: { id: site(IMAGES.webp), tag: tag() } }).statut, 403);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM galerie_image').get().n, 0);
});

test('R446 : le schéma d’une adresse est gardé en minuscules', (t) => {
  const m = mondeDeLaGalerie(t);
  const r = m.appel('POST', ADRESSE, { de: 'createur', corps: illustration({ tag: tag('artiste', null, ['HTTPS://Exemple.fr']) }) });
  assert.deepEqual(r.corps.image.tag.liens, ['https://Exemple.fr']);
});

test('R448 : le déposant, le joueur de la fiche et un Créateur changent le tag, un autre joueur non ; version dépassée : 409', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  const fiche = m.joueur('u-a', 'Publique', IMAGES.webp, 'tous');
  const id = deFiche(fiche, IMAGES.webp);
  assert.equal(ecrire(m, 'PUT', 'b', id, { tag: tag() }).statut, 403);
  assert.equal(ecrire(m, 'PUT', 'createur', id, { tag: tag('artiste', 'Corrigé') }).statut, 200);
  assert.equal(ligne(m, id).mise_en_ligne_par, null, 'corriger n’est pas mettre en ligne');
  const r = ecrire(m, 'PUT', 'a', id, { tag: tag('artiste', 'Du joueur') });
  assert.equal(r.statut, 200);
  assert.deepEqual([r.corps.image.tag.nom, r.corps.image.mise_en_ligne.par, r.corps.image.modifiable], ['Du joueur', 'Alice', true]);
  const perime = m.appel('PUT', adresse(id), { de: 'a', corps: { version: 'ancienne', tag: tag() } });
  assert.deepEqual([perime.statut, perime.corps.image.tag.nom], [409, 'Du joueur']);
  // le déposant d'une illustration garde son droit même sans être Créateur
  const ill = m.appel('POST', ADRESSE, { de: 'createur', corps: illustration() }).corps.image.id;
  m.db.prepare("UPDATE galerie_image SET mise_en_ligne_par = 'u-b' WHERE id = ?").run(ill);
  assert.equal(ecrire(m, 'PUT', 'b', ill, { titre: 'Le mien', tag: tag('ia') }).statut, 200);
  assert.equal(ecrire(m, 'PUT', 'a', ill, { titre: 'Pris' }).statut, 403);
  assert.equal(ecrire(m, 'PUT', 'b', ill, { floutee: true }).statut, 403);
  assert.equal(ecrire(m, 'PUT', 'createur', id, { titre: 'Non' }).statut, 400);
  assert.equal(ecrire(m, 'PUT', 'createur', id, { retiree: true }).statut, 400);
});

test('C8 : un PUT qui ne change rien est refusé aussi à qui n’a pas le droit, sans rien noter ni montrer', (t) => {
  for (const edition of [false, true]) {
    const m = mondeDeLaGalerie(t, { edition });
    const fiche = deFiche(m.joueur('u-a', 'Publique', IMAGES.webp, 'tous'), IMAGES.webp);
    m.pretire('Prétiré', IMAGES.jpeg);
    // un visiteur sans compte ne voit que le prétiré
    const essais = edition ? [['b', fiche], ['mj', fiche], ['b', site(IMAGES.jpeg)]] : [['b', fiche], ['rien', site(IMAGES.jpeg)], ['b', site(IMAGES.jpeg)]];
    for (const [de, id] of essais) {
      const { version } = m.une('createur', id);
      for (const corps of [{}, { version }, { version, floutee: false }]) {
        const r = m.appel('PUT', adresse(id), { de, corps });
        assert.equal(r.statut, 403, `${de} ${id} ${JSON.stringify(corps)}`);
        assert.equal(r.corps.image, undefined);
      }
    }
    assert.deepEqual(m.journal, []);
  }
});

test('le journal dit ce qui a changé, pas ce que la requête a envoyé', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  m.pretire('Prétiré', IMAGES.webp);
  const id = site(IMAGES.webp);
  const notes = (methode, corps) => {
    m.journal.length = 0;
    assert.equal(ecrire(m, methode, 'createur', id, corps).statut, 200);
    return [...m.journal];
  };
  assert.deepEqual(notes('PUT', {}), []);
  assert.deepEqual(notes('PUT', { tag: m.une('createur', id).tag }), [], 'le tag par défaut');
  assert.deepEqual(notes('PUT', { tag: tag('artiste', 'Nom') }), ['galerie : tag changé']);
  assert.deepEqual(notes('PUT', { tag: tag('artiste', 'Nom') }), []);
  assert.deepEqual(notes('PUT', { tag: tag('artiste', 'Nom'), floutee: true }), ['galerie : image modifiée'], 'le flou seul');
  assert.deepEqual(notes('PUT', { tag: tag('ia'), floutee: false }), ['galerie : tag changé', 'galerie : image modifiée']);
  assert.deepEqual(notes('DELETE'), ['galerie : image retirée']);
  assert.deepEqual(notes('DELETE'), [], 'déjà retirée');
});

test('deux dates : le tag ne pose que `modifiee_le`, le flou que `moderee_le` ; rien ne s’écrit si rien ne change', (t) => {
  const m = mondeDeLaGalerie(t);
  m.pretire('Prétiré', IMAGES.webp);
  const id = site(IMAGES.webp);
  assert.equal(ecrire(m, 'PUT', 'createur', id, { floutee: true, tag: m.une('createur', id).tag }).statut, 200);
  assert.equal(ligne(m, id).genre, null, 'le tag par défaut renvoyé tel quel ne s’écrit pas');
  assert.ok(ligne(m, id).moderee_le);
  assert.equal(ligne(m, id).modifiee_le, null);
  ecrire(m, 'PUT', 'createur', id, { tag: tag('artiste', 'Nom') });
  m.db.prepare("UPDATE galerie_image SET modifiee_le = '2026-01-01T00:00:00Z', moderee_le = '2026-01-01T00:00:00Z' WHERE id = ?").run(id);
  ecrire(m, 'PUT', 'createur', id, { tag: tag('artiste', 'Nom'), floutee: true });
  const ANCIENNE = '2026-01-01T00:00:00Z';
  const dates = () => [ligne(m, id).modifiee_le, ligne(m, id).moderee_le];
  assert.deepEqual(dates(), [ANCIENNE, ANCIENNE]);
  const vieillir = () => m.db.prepare('UPDATE galerie_image SET modifiee_le = ?, moderee_le = ? WHERE id = ?').run(ANCIENNE, ANCIENNE, id);
  ecrire(m, 'PUT', 'createur', id, { floutee: false });
  assert.equal(dates()[0], ANCIENNE, 'le flou ne date pas le tag');
  assert.notEqual(dates()[1], ANCIENNE);
  vieillir();
  ecrire(m, 'PUT', 'createur', id, { tag: tag('artiste', 'Autre') });
  assert.notEqual(dates()[0], ANCIENNE);
  assert.equal(dates()[1], ANCIENNE, 'le tag ne date pas la modération');
});

test('R449 : retrait simple, l’image reste sur la fiche et n’est listée qu’à un Créateur ; `retiree: false` la remet', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  const p = m.pretire('Prétiré', IMAGES.webp);
  const id = site(IMAGES.webp);
  assert.equal(ecrire(m, 'DELETE', 'a', id).statut, 403);
  const perime = m.appel('DELETE', adresse(id), { de: 'createur', corps: { version: 'ancienne' } });
  assert.deepEqual([perime.statut, perime.corps.image.retiree], [409, false]);
  assert.ok(m.une('a', id));
  const r = ecrire(m, 'DELETE', 'createur', id);
  assert.deepEqual([r.statut, r.corps.image.retiree], [200, true]);
  assert.equal(m.portrait(p), IMAGES.webp);
  assert.equal(m.une('a', id), undefined);
  assert.equal(m.appel('GET', adresse(id, 'image/'), { de: 'a' }).statut, 404);
  assert.equal(ecrire(m, 'PUT', 'a', id, { tag: tag() }).statut, 404);
  assert.equal(ecrire(m, 'PUT', 'createur', id, { retiree: false }).corps.image.retiree, false);
  assert.ok(m.une('a', id));
});

test('R449 : une illustration est effacée avec ou sans `?totale=1` ; redéposée par un Créateur, la trace s’efface', (t) => {
  const m = mondeDeLaGalerie(t);
  for (const suite of ['', '?totale=1']) {
    const { id } = m.appel('POST', ADRESSE, { de: 'createur', corps: illustration() }).corps.image;
    const r = ecrire(m, 'DELETE', 'createur', id, {}, suite);
    assert.deepEqual([r.statut, r.corps.supprimee], [200, id]);
    assert.equal(m.db.prepare('SELECT count(*) AS n FROM galerie_fichier').get().n, 0);
    assert.ok(ligne(m, id).supprimee_le);
    assert.equal(m.une('createur', id), undefined);
    assert.equal(m.appel('GET', adresse(id, 'image/'), { de: 'createur' }).statut, 404);
  }
  const r = m.appel('POST', ADRESSE, { de: 'createur', corps: illustration() });
  assert.equal(r.statut, 201);
  assert.equal(ligne(m, r.corps.image.id).supprimee_le, null);
});

for (const edition of [true, false]) {
  test(`R449 : suppression totale d’une image du site (${edition ? 'site de dev' : 'production'})`, (t) => {
    const m = mondeDeLaGalerie(t, { edition });
    const premier = m.pretire('Premier', IMAGES.webp);
    const second = m.pretire('Second', IMAGES.webp);
    const copie = copierUnPretire(m.db, premier, appelantDe({ u: 'u-a', n: 'joueur' })).id;
    const detachee = m.detachee('Détachée', IMAGES.webp);
    m.monstre('bete', IMAGES.webp);
    const id = site(IMAGES.webp);
    // des dates anciennes (les mêmes écarts entre fiches) : la suppression, à la seconde, les change
    m.db.prepare("UPDATE personnage SET modifie_le = cree_le").run();
    m.db.prepare("UPDATE personnage SET cree_le = '2025' || substr(cree_le, 5), modifie_le = '2025' || substr(modifie_le, 5)").run();
    const { totale, version } = m.une('createur', id);
    assert.deepEqual(totale, { possible: true, raison: null, efface: { fiches: 3, bestiaire: edition }, reste: { fiches: 1, bestiaire: !edition } });
    const lire = (fiche) => m.db.prepare('SELECT nom, notes, modifie_le FROM personnage WHERE id = ?').get(fiche);
    const avant = [premier, second, copie].map(lire);
    const r = m.appel('DELETE', `${adresse(id)}?totale=1`, { de: 'createur', corps: { version } });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    [premier, second, copie].forEach((fiche, i) => {
      assert.equal(m.portrait(fiche), null);
      const apres = lire(fiche);
      assert.deepEqual([apres.nom, apres.notes], [avant[i].nom, avant[i].notes]);
      assert.notEqual(apres.modifie_le, avant[i].modifie_le);
    });
    assert.equal(m.portrait(detachee), IMAGES.webp);
    assert.equal(m.db.prepare("SELECT portrait FROM monstre WHERE id = 'bete'").get().portrait, edition ? null : IMAGES.webp);
    assert.equal(m.db.prepare('SELECT count(*) AS n FROM modification_lot').get().n, edition ? 1 : 0);
    assert.ok(ligne(m, id).supprimee_le);
    assert.equal(m.une('createur', id).retiree, true);
    assert.equal(m.une(edition ? 'mj' : 'b', id), undefined);
  });
}

test('R449 : suppression totale d’une fiche seule, du seul bestiaire, d’une fiche détachée, du code', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  const a = m.joueur('u-a', 'A', IMAGES.webp);
  const b = m.joueur('u-b', 'B', IMAGES.webp);
  m.monstre('bete', IMAGES.jpeg);
  const d = m.detachee('Détachée', IMAGES.webpAlpha);
  m.magie('feu', 'Feu', 1);
  const id = deFiche(a, IMAGES.webp);
  assert.deepEqual(m.une('createur', id).totale, { possible: true, raison: null, efface: { fiches: 1, bestiaire: false }, reste: { fiches: 1, bestiaire: false } });
  assert.equal(ecrire(m, 'DELETE', 'createur', id, {}, '?totale=1').statut, 200);
  assert.deepEqual([m.portrait(a), m.portrait(b)], [null, IMAGES.webp]);
  for (const [refuse, raison] of [[site(IMAGES.jpeg), 'production'], [deFiche(d, IMAGES.webpAlpha), 'sans_joueur'], ['site:logo', 'code'], ['site:ecu-feu', 'code']]) {
    assert.deepEqual(m.une('createur', refuse).totale, { possible: false, raison, efface: null, reste: null }, refuse);
    const r = ecrire(m, 'DELETE', 'createur', refuse, {}, '?totale=1');
    assert.deepEqual([r.statut, r.corps.raison], [403, raison], refuse);
    assert.equal(ligne(m, refuse), undefined, refuse);
  }
});

test('R449 : au site de dev, une image du seul bestiaire se supprime par le journal d’édition, sans trace', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('bete', IMAGES.jpeg);
  assert.equal(ecrire(m, 'DELETE', 'createur', site(IMAGES.jpeg), {}, '?totale=1').statut, 200);
  assert.equal(m.db.prepare("SELECT portrait FROM monstre WHERE id = 'bete'").get().portrait, null);
  assert.equal(ligne(m, site(IMAGES.jpeg)), undefined);
  assert.equal(m.une('createur', site(IMAGES.jpeg)), undefined);
});

test('R449 : suppression totale, chaque ligne du bestiaire en un lot ; version dépassée ou refus du bestiaire : rien n’est ôté', (t) => {
  const m = mondeDeLaGalerie(t);
  const fiche = m.pretire('Prétiré', IMAGES.webp);
  m.monstre('bete', IMAGES.webp);
  m.monstre('autre', IMAGES.webp);
  m.monstre('seule', IMAGES.jpeg);
  m.db.prepare("UPDATE monstre_espece SET portrait = ? WHERE id = 'espece-bete'").run(IMAGES.webp);
  m.db.prepare("UPDATE monstre_espece SET portrait = ? WHERE id = 'espece-seule'").run(IMAGES.webpAlpha);
  const id = site(IMAGES.webp);
  const porteurs = () => ["monstre WHERE id = 'bete'", "monstre WHERE id = 'autre'", "monstre_espece WHERE id = 'espece-bete'"]
    .map((ou) => m.db.prepare(`SELECT portrait FROM ${ou}`).get().portrait);
  const intacts = () => {
    assert.deepEqual([m.portrait(fiche), ...porteurs()], [IMAGES.webp, IMAGES.webp, IMAGES.webp, IMAGES.webp]);
    assert.equal(m.db.prepare('SELECT count(*) AS n FROM modification_lot').get().n, 0);
  };
  const espece = m.appel('GET', adresse(site(IMAGES.webpAlpha), 'image/'));
  assert.deepEqual(Buffer.from(espece.brut), Buffer.from(IMAGES.webpAlpha.split(',')[1], 'base64'), 'l’image d’une seule espèce');
  const { version } = m.une('createur', id);
  const supprimer = (v) => m.appel('DELETE', `${adresse(id)}?totale=1`, { de: 'createur', corps: { version: v } });
  assert.equal(supprimer('ancienne').statut, 409);
  intacts();
  // un portrait changé en base sans que le service l'ait relu : le bestiaire refuse, les fiches ne sont pas touchées
  m.db.prepare("UPDATE monstre SET portrait = ? WHERE id = 'autre'").run(IMAGES.jpeg);
  const refus = supprimer(version);
  assert.equal(refus.statut, 409, JSON.stringify(refus.corps));
  m.db.prepare("UPDATE monstre SET portrait = ? WHERE id = 'autre'").run(IMAGES.webp);
  intacts();
  const r = supprimer(version);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual([m.portrait(fiche), ...porteurs()], [null, null, null, null]);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM modification_lot').get().n, 1);
});

test('le journal d’édition ne se relit, pour le bestiaire, qu’après une écriture', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('bete', IMAGES.jpeg);
  const preparer = m.db.prepare.bind(m.db);
  let lectures = 0;
  m.db.prepare = (sql) => {
    if (/FROM modification\b/.test(sql)) lectures += 1;
    return preparer(sql);
  };
  const voir = () => assert.equal(m.appel('GET', adresse(site(IMAGES.jpeg), 'image/')).statut, 200);
  voir();
  assert.equal(lectures, 1);
  voir();
  m.liste();
  assert.equal(lectures, 1, 'rien n’a été écrit');
  preparer("UPDATE utilisateur SET nom_affichage = 'Autre' WHERE id = 'u-a'").run();
  voir();
  assert.equal(lectures, 2);
});

test('transaction déjà annulée par SQLite : l’erreur d’origine passe', (t) => {
  const m = mondeDeLaGalerie(t);
  m.db.exec("CREATE TRIGGER plein BEFORE INSERT ON galerie_image BEGIN SELECT RAISE(ROLLBACK, 'disque plein'); END");
  assert.throws(() => ajouterUneImage(m.db, illustration(), { appelant: appelantDe({ u: 'u-createur', n: 'createur' }) }), /disque plein/);
});

test('une trace sur une image en place : listée au Créateur seul, retirée ; `retiree: false` efface la trace', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  m.pretire('Prétiré', IMAGES.webp);
  const id = site(IMAGES.webp);
  m.db.prepare("INSERT INTO galerie_image (id, source, empreinte, supprimee_le, moderee_le) VALUES (?, 'portrait', ?, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')").run(id, E(IMAGES.webp));
  assert.equal(m.une('mj', id), undefined);
  assert.equal(m.une('createur', id).retiree, true);
  assert.equal(ecrire(m, 'PUT', 'createur', id, { retiree: false }).statut, 200);
  assert.equal(ligne(m, id).supprimee_le, null);
  assert.ok(m.une('a', id));
});

test('les octets : `?v=` juste, gardés un an ; portrait de fiche revérifié à chaque demande', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  m.pretire('Prétiré', IMAGES.webp);
  const fiche = m.joueur('u-a', 'Publique', IMAGES.jpeg, 'tous');
  const voir = (id, suite, entetes) => m.appel('GET', adresse(id) + suite, { de: 'b', entetes });
  const p = site(IMAGES.webp);
  const juste = voir(p, `image/?v=${E(IMAGES.webp)}`);
  assert.match(juste.entetes['Cache-Control'], /immutable/);
  assert.ok(juste.brut.length);
  assert.equal(voir(p, 'image/?v=faux').entetes['Cache-Control'], 'private, no-cache');
  assert.equal(voir(p, 'image/', { 'if-none-match': juste.entetes.ETag }).statut, 304);
  const f = deFiche(fiche, IMAGES.jpeg);
  const r = voir(f, `image/?v=${E(IMAGES.jpeg)}`);
  assert.deepEqual([r.statut, r.entetes['Cache-Control']], [200, 'private, no-cache']);
  assert.equal(voir(f, 'vignette/').statut, 404);
  // les octets servis sont ceux déposés, avec leur type
  const octets = (donnees) => Buffer.from(donnees.split(',')[1], 'base64');
  assert.deepEqual(Buffer.from(juste.brut), octets(IMAGES.webp));
  assert.deepEqual([Buffer.from(r.brut), r.entetes['Content-Type']], [octets(IMAGES.jpeg), 'image/jpeg']);
  const ill = m.appel('POST', ADRESSE, { de: 'cle', corps: illustration() });
  assert.equal(ill.statut, 403, 'en production, aucune clé');
  const { image } = ajouterUneImage(m.db, illustration(), { appelant: appelantDe({ u: 'u-createur', n: 'createur' }) });
  for (const [suite, donnees] of [['image/', IMAGES.webpAlpha], ['vignette/', IMAGES.webp]]) {
    const servi = voir(image.id, suite);
    assert.deepEqual([Buffer.from(servi.brut), servi.entetes['Content-Type']], [octets(donnees), 'image/webp'], suite);
  }
  m.db.prepare("UPDATE personnage SET visibilite = 'privee' WHERE id = ?").run(fiche);
  assert.equal(voir(f, `image/?v=${E(IMAGES.jpeg)}`, { 'if-none-match': r.entetes.ETag }).statut, 404);
});

test('R455 : le tirage de l’accueil, le même pour tous', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  m.pretire('Prétiré', IMAGES.webp);
  m.joueur('u-a', 'Privée', IMAGES.jpeg);
  m.monstre('bete', IMAGES.webpSansPerte);
  m.magie('feu', 'Feu', 1);
  const garde = m.appel('POST', ADRESSE, { de: 'createur', corps: illustration() }).corps.image.id;
  m.appel('POST', ADRESSE, { de: 'createur', corps: illustration({ image: IMAGES.webpSansPerte, floutee: true }) });
  const tirer = (de, n) => m.appel('GET', `${ADRESSE}?hasard=${n}`, { de });
  // le nom d'un compte ne se montre qu'aux personnes connectées (C5) : jamais au tirage, quel que soit l'appelant
  assert.equal(m.une('rien', garde).mise_en_ligne.par, null);
  assert.equal(m.une('b', garde).mise_en_ligne.par, 'Créatrice');
  for (const de of ['rien', 'a', 'createur']) {
    const r = tirer(de, 12);
    assert.deepEqual(r.corps.images.map((i) => i.mise_en_ligne.par), r.corps.images.map(() => null), de);
    assert.equal(r.entetes['Cache-Control'], 'no-store');
    assert.deepEqual(r.corps.images.map((i) => i.id).sort(), [garde, site(IMAGES.webp)].sort(), de);
  }
  assert.equal(tirer('rien', 1).corps.images.length, 1);
  for (const n of ['0', '13', 'x']) assert.equal(tirer('rien', n).statut, 400, n);
  // le tirage mêle : un `hasard` différent donne une autre première image
  const premiere = (hasard) => tirerAuHasard(m.db, 1, { hasard: () => hasard }).images[0].id;
  assert.notEqual(premiere(0), premiere(0.99));
});

test('la liste est rangée par l’empreinte courte des identifiants : mêlée et stable', (t) => {
  const m = mondeDeLaGalerie(t, { edition: false });
  m.pretire('Prétiré', IMAGES.webp);
  m.monstre('bete', IMAGES.jpeg);
  for (const [i, cle] of ['feu', 'eau', 'air', 'terre'].entries()) m.magie(cle, cle, i + 1);
  const cles = m.liste('rien').map((i) => empreinteCourte(i.id));
  assert.ok(cles.length >= 5);
  assert.deepEqual(cles, [...cles].sort());
});

test('le journal ne nomme ni titre, ni artiste, ni joueur', (t) => {
  const m = mondeDeLaGalerie(t);
  const { image } = m.appel('POST', ADRESSE, { de: 'createur', corps: illustration({ titre: 'Titre secret', tag: tag('artiste', 'Nom secret') }) }).corps;
  ecrire(m, 'PUT', 'createur', image.id, { floutee: true });
  ecrire(m, 'DELETE', 'createur', image.id);
  assert.deepEqual(m.journal, ['galerie : image ajoutée', 'galerie : image modifiée', 'galerie : image supprimée']);
});

test('base d’avant, sans les tables : 503', (t) => {
  const m = mondeDeLaGalerie(t);
  m.db.exec('DROP TABLE galerie_fichier; DROP TABLE galerie_lien; DROP TABLE galerie_image;');
  assert.equal(m.appel('GET', ADRESSE).statut, 503);
});
