// Une image de la galerie posée au bestiaire (R457) : les routes GET /api/galerie/monstres/ et POST /api/galerie/<id>/bestiaire/, et ce que devient la carte
// d'une illustration qu'un monstre porte (une seule carte, un seul tag, suppression, tirage). Base sans contenu (test/aide-galerie.mjs).
//   node --test test/serveur-galerie-bestiaire.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tagDuBestiaire } from '../serveur/galerie-tags.mjs';
import { tirerAuHasard } from '../serveur/galerie.mjs';
import { empreinteCourte } from '../serveur/partage.mjs';
import { empreinte } from '../src/lib/portrait.mjs';
import { IMAGES, mondeDeLaGalerie } from './aide-galerie.mjs';

const adresse = (id, suite = '') => `/api/galerie/${encodeURIComponent(id)}/${suite}`;
const site = (image) => `portrait:${empreinte(image)}`;
const tag = (nom = null, genre = 'artiste') => ({ genre, nom, proprietaire: null, liens: [] });
const CADRAGE = { x: 0.4, y: 0.6, zoom: 2 };
const portraitDe = (m, id, table = 'monstre') => {
  const { portrait, portrait_x: x, portrait_y: y, portrait_zoom: zoom } = m.db.prepare(`SELECT portrait, portrait_x, portrait_y, portrait_zoom FROM ${table} WHERE id = ?`).get(id);
  return { portrait, x, y, zoom };
};
const ligne = (m, id) => m.db.prepare('SELECT * FROM galerie_image WHERE id = ?').get(id);
const lots = (m) => m.db.prepare('SELECT count(*) AS n FROM modification_lot').get().n;
const illustrer = (m, plus = {}) => {
  const r = m.appel('POST', '/api/galerie/', { de: 'createur', corps: { image: IMAGES.webpAlpha, vignette: IMAGES.webp, titre: 'Golem', tag: tag('Vatek'), floutee: false, ...plus } });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  return r.corps.image.id;
};
/** Une illustration que ces monstres portent déjà, telle que la mise à jour l'amène en production : ni dépôt, ni ajout au bestiaire. */
const portee = (m, monstres) => {
  for (const id of monstres) m.monstre(id, IMAGES.webpAlpha);
  const octets = Buffer.from(IMAGES.webpAlpha.split(',')[1], 'base64');
  const id = `illustration:${empreinteCourte(octets)}`;
  m.db.prepare("INSERT INTO galerie_image (id, source, empreinte, titre, genre, nom, modifiee_le) VALUES (?, 'illustration', ?, 'Golem', 'artiste', 'Vatek', '2026-01-01T00:00:00Z')")
    .run(id, empreinteCourte(octets));
  m.db.prepare("INSERT INTO galerie_fichier (image_id, type, largeur, hauteur, vignette, contenu) VALUES (?, 'image/webp', 2, 3, ?, ?)").run(id, octets, octets);
  return id;
};
const carte = (id, portrait = null, table = 'monstre') => ({ table, id, portrait });
const poser = (m, id, cartes, { de = 'createur', cadrage = CADRAGE } = {}) => m.appel('POST', adresse(id, 'bestiaire/'), { de, corps: { cartes, ...cadrage } });
const supprimer = (m, id, suite = '') => m.appel('DELETE', adresse(id) + suite, { de: 'createur', corps: { version: m.une('createur', id).version } });

test('une illustration qu’un monstre porte n’a qu’une carte, la sienne, qui dit ses monstres', (t) => {
  const m = mondeDeLaGalerie(t);
  const id = portee(m, ['bete', 'autre']);
  m.monstre('seule', IMAGES.jpeg);
  const image = m.une('mj', id);
  assert.deepEqual([image.provenance, image.titre, image.tag.nom, image.monstres], ['illustration', 'Golem', 'Vatek', ['Monstre autre', 'Monstre bete']]);
  assert.equal(m.une('createur', site(IMAGES.webpAlpha)), undefined);
  const seule = m.une('mj', site(IMAGES.jpeg));
  assert.deepEqual([seule.provenance, seule.monstres], ['bestiaire', ['Monstre seule']], 'une image du seul bestiaire garde sa carte');
  assert.deepEqual(m.une('mj', 'site:logo').monstres, []);
});

test('la fiche qui porte la même image qu’un monstre garde sa carte, à côté de l’illustration', (t) => {
  const m = mondeDeLaGalerie(t);
  const id = portee(m, ['bete']);
  m.pretire('Prétiré', IMAGES.webpAlpha);
  assert.deepEqual([m.une('mj', site(IMAGES.webpAlpha)).provenance, m.une('mj', site(IMAGES.webpAlpha)).monstres], ['pretire', []]);
  assert.deepEqual(m.une('mj', id).monstres, ['Monstre bete']);
});

test('les monstres proposés : les cartes de chaque espèce, ou l’espèce sans carte, avec leur portrait', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('bete', IMAGES.jpeg);
  m.monstre('nue', null);
  m.db.exec("DELETE FROM monstre WHERE id = 'nue'");
  const r = m.appel('GET', '/api/galerie/monstres/', { de: 'createur' });
  assert.equal(r.statut, 200);
  assert.deepEqual(r.corps.especes, [
    { nom: 'Espèce bete', cartes: [{ table: 'monstre', id: 'bete', nom: 'Monstre bete', portrait: empreinte(IMAGES.jpeg) }] },
    { nom: 'Espèce nue', cartes: [{ table: 'monstre_espece', id: 'espece-nue', nom: 'Espèce nue', portrait: null }] },
  ]);
  assert.equal(m.appel('POST', '/api/galerie/monstres/', { de: 'createur', corps: {} }).statut, 405);
  assert.equal(mondeDeLaGalerie(t, { edition: false }).appel('GET', '/api/galerie/monstres/', { de: 'createur' }).statut, 403, 'production');
});

test('R457 : un Créateur pose une image au bestiaire, en un lot du journal, avec son cadrage', (t) => {
  const m = mondeDeLaGalerie(t);
  for (const id of ['a', 'b', 'c', 'nue']) m.monstre(id, null);
  m.db.exec("DELETE FROM monstre WHERE id = 'nue'");
  const id = illustrer(m);
  assert.deepEqual(m.une('createur', id).bestiaire, { possible: true, raison: null });
  const r = poser(m, id, [carte('a'), carte('b'), carte('espece-nue', null, 'monstre_espece')]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  // les octets de l'illustration, tels quels : c'est à eux que la galerie la reconnaît
  for (const p of [portraitDe(m, 'a'), portraitDe(m, 'b'), portraitDe(m, 'espece-nue', 'monstre_espece')]) assert.deepEqual(p, { portrait: IMAGES.webpAlpha, ...CADRAGE });
  assert.equal(portraitDe(m, 'c').portrait, null);
  assert.deepEqual(r.corps.image, m.une('createur', id));
  assert.deepEqual([r.corps.image.monstres, r.corps.autres, r.corps.parties], [['Monstre a', 'Monstre b', 'Espèce nue'], [], []]);
  assert.equal(lots(m), 1);
  assert.equal(m.db.prepare('SELECT auteur_id FROM modification_lot').get().auteur_id, 'u-createur');
  assert.ok(m.journal.some((l) => l.includes('bestiaire')));
  assert.ok(!m.journal.some((l) => /Vatek|Golem|Monstre/.test(l)), 'le journal ne nomme rien');
});

test('une image du bestiaire s’ajoute à un autre monstre : la même image, la même carte', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('a', IMAGES.jpeg);
  m.monstre('b', null);
  const r = poser(m, site(IMAGES.jpeg), [carte('b')]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(portraitDe(m, 'b').portrait, IMAGES.jpeg);
  assert.deepEqual(r.corps.image.monstres, ['Monstre a', 'Monstre b']);
});

test('qui peut poser une image au bestiaire : un Créateur, sur le site de dev', (t) => {
  const dev = mondeDeLaGalerie(t, { depot: true });
  dev.monstre('a', null);
  const id = illustrer(dev);
  assert.equal(dev.une('mj', id).bestiaire, null);
  for (const de of ['mj', 'a', 'cle', 'rien']) assert.ok([401, 403].includes(poser(dev, id, [carte('a')], { de }).statut), de);
  const prod = mondeDeLaGalerie(t, { edition: false });
  prod.monstre('a', null);
  const la = illustrer(prod);
  assert.equal(prod.une('createur', la).bestiaire, null);
  assert.equal(poser(prod, la, [carte('a')]).statut, 403);
  for (const m of [dev, prod]) assert.equal(portraitDe(m, 'a').portrait, null);
});

test('ce qui ne va pas au bestiaire : prétiré, fiche, image du code, image retirée, image floutée (R452)', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('a', null);
  m.pretire('Prétiré', IMAGES.webp);
  const f = m.joueur('u-a', 'Fiche', IMAGES.jpeg);
  for (const id of [site(IMAGES.webp), `fiche:${f}:${empreinte(IMAGES.jpeg)}`, 'site:logo']) {
    assert.equal(m.une('createur', id).bestiaire, null, id);
    assert.equal(poser(m, id, [carte('a')]).statut, 403, id);
  }
  const id = illustrer(m, { floutee: true });
  assert.deepEqual(m.une('createur', id).bestiaire, { possible: false, raison: 'floutee' });
  const r = poser(m, id, [carte('a')]);
  assert.deepEqual([r.statut, r.corps.raison], [403, 'floutee']);
  assert.equal(poser(m, 'illustration:0123456789abcdef', [carte('a')]).statut, 404);
  assert.equal(portraitDe(m, 'a').portrait, null);
  const autre = mondeDeLaGalerie(t);
  const retiree = portee(autre, ['porteur']);
  autre.monstre('a', null);
  assert.equal(supprimer(autre, retiree).corps.image.retiree, true);
  assert.deepEqual([autre.une('createur', retiree).bestiaire, poser(autre, retiree, [carte('a')]).statut, portraitDe(autre, 'a').portrait], [null, 403, null]);
});

test('demande incomplète ou dépassée : refusée, rien n’est écrit', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('a', null);
  m.monstre('b', IMAGES.jpeg);
  const id = illustrer(m);
  for (const [quoi, statut, cartes, cadrage] of [
    ['aucune carte', 400, []],
    ['pas une liste', 400, 'a'],
    ['plus de 50 cartes', 400, Array.from({ length: 51 }, () => carte('a'))],
    ['cadrage hors bornes', 400, [carte('a')], { x: 2, y: 0.5, zoom: 1 }],
    ['monstre parti', 409, [carte('a'), carte('parti')]],
    ['espèce qui a des cartes : son portrait ne se montre pas', 409, [carte('espece-a', null, 'monstre_espece')]],
    ['autre table', 409, [{ table: 'race', id: 'a', portrait: null }]],
    ['portrait posé entre-temps', 409, [carte('a'), carte('b')]],
  ]) assert.equal(poser(m, id, cartes, { cadrage }).statut, statut, quoi);
  assert.deepEqual([portraitDe(m, 'a').portrait, portraitDe(m, 'b').portrait, lots(m)], [null, IMAGES.jpeg, 0]);
});

test('un portrait remplacé : l’image qui n’était que là quitte la galerie, et la réponse le dit', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('a', IMAGES.jpeg);
  const id = illustrer(m);
  const r = poser(m, id, [carte('a', empreinte(IMAGES.jpeg))]);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(r.corps.parties, [site(IMAGES.jpeg)]);
  assert.equal(portraitDe(m, 'a').portrait, IMAGES.webpAlpha);
});

test('un portrait remplacé : l’image qui l’avait perd ce monstre, la réponse la rend à jour, et sa version d’avant ne supprime plus rien', (t) => {
  const m = mondeDeLaGalerie(t);
  const id = portee(m, ['a', 'b']);
  m.monstre('c', IMAGES.jpeg);
  const avant = m.une('createur', id);
  const remplacer = (monstre) => poser(m, site(IMAGES.jpeg), [carte(monstre, empreinte(IMAGES.webpAlpha))]).corps;
  assert.deepEqual([remplacer('a')].map((r) => [r.autres.map((i) => [i.id, i.monstres]), r.parties]), [[[[id, ['Monstre b']]], []]]);
  const { autres } = remplacer('b');
  assert.deepEqual(autres, [m.une('createur', id)]);
  // plus aucun monstre ne la porte : la supprimer l'effacerait, alors que la page d'avant annonçait un simple retrait
  const depasse = m.appel('DELETE', adresse(id), { de: 'createur', corps: { version: avant.version } });
  assert.deepEqual([depasse.statut, depasse.corps.image], [409, autres[0]]);
  assert.ok(m.une('createur', id));
});

test('déposer une image que le bestiaire a déjà ne change rien : ni son auteur, ni son flou, ni son retrait', (t) => {
  const m = mondeDeLaGalerie(t, { depot: true });
  m.monstre('a', IMAGES.webpAlpha);
  const id = site(IMAGES.webpAlpha);
  const deposer = (de) => m.appel('POST', '/api/galerie/', { de, corps: { image: IMAGES.webpAlpha, vignette: IMAGES.webp, titre: 'Golem', tag: tag('Cora'), floutee: false } });
  const changer = (corps) => m.appel('PUT', adresse(id), { de: 'createur', corps: { version: m.une('createur', id).version, ...corps } });
  assert.equal(changer({ tag: tag('Vatek'), floutee: true }).statut, 200);
  for (const de of ['createur', 'cle']) {
    const r = deposer(de);
    assert.deepEqual([r.statut, r.corps.deja, r.corps.image?.id, r.corps.image?.tag.nom, r.corps.image?.floutee], [200, true, id, 'Vatek', true], de);
  }
  supprimer(m, id);
  assert.equal(deposer('cle').statut, 409, 'une clé ne remet pas une image retirée');
  assert.deepEqual([deposer('createur').corps.image.id, m.une('createur', id).retiree, m.une('mj', id)], [id, true, undefined]);
  assert.equal(m.db.prepare("SELECT count(*) AS n FROM galerie_image WHERE source = 'illustration'").get().n, 0);
});

test('un seul tag : lu et corrigé depuis le bestiaire, c’est celui de l’illustration', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('a', null);
  const id = illustrer(m);
  poser(m, id, [carte('a')]);
  const lu = () => m.appel('POST', '/api/edition/portrait/', { de: 'createur', corps: { table: 'monstre', cle: { id: 'a' }, sans_image: true } }).corps.tag;
  assert.equal(lu().nom, 'Vatek');
  const inchangee = { op: 'modifier', table: 'monstre', cle: { id: 'a' }, valeurs: { portrait_x: CADRAGE.x }, avant: { portrait_x: CADRAGE.x } };
  const r = m.appel('POST', '/api/edition/', { de: 'createur', corps: { page: 'bestiaire/', operations: [inchangee], galerie: [{ table: 'monstre', cle: { id: 'a' }, tag: tag('Cora') }] } });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual([lu().nom, m.une('mj', id).tag.nom], ['Cora', 'Cora']);
  assert.equal(ligne(m, site(IMAGES.webpAlpha)), undefined);
});

test('R449 : une illustration du bestiaire se retire de la galerie et reste sur ses monstres', (t) => {
  for (const edition of [true, false]) {
    const m = mondeDeLaGalerie(t, { edition });
    const id = portee(m, ['a']);
    const r = supprimer(m, id);
    assert.deepEqual([r.statut, r.corps.image?.retiree], [200, true], JSON.stringify(r.corps));
    assert.equal(portraitDe(m, 'a').portrait, IMAGES.webpAlpha);
    assert.equal(m.une(edition ? 'mj' : 'rien', id), undefined);
    assert.equal(m.une('createur', site(IMAGES.webpAlpha)), undefined, 'retirée : elle ne revient pas par la carte du bestiaire');
    const remise = m.appel('PUT', adresse(id), { de: 'createur', corps: { version: m.une('createur', id).version, retiree: false } });
    assert.equal(remise.corps.image.retiree, false);
  }
});

test('R449 : supprimée totalement, elle quitte aussi le bestiaire, sur le site de dev seulement', (t) => {
  const prod = mondeDeLaGalerie(t, { edition: false });
  const la = portee(prod, ['a']);
  assert.deepEqual(prod.une('createur', la).totale, { possible: false, raison: 'production', efface: null, reste: null });
  const refus = supprimer(prod, la, '?totale=1');
  assert.deepEqual([refus.statut, refus.corps.raison], [403, 'production']);
  assert.ok(prod.une('createur', la));

  const m = mondeDeLaGalerie(t);
  const id = portee(m, ['a', 'b']);
  assert.deepEqual(m.une('createur', id).totale, { possible: true, raison: null, efface: { fiches: 0, bestiaire: true }, reste: null });
  const r = supprimer(m, id, '?totale=1');
  assert.deepEqual([r.statut, r.corps.supprimee], [200, id], JSON.stringify(r.corps));
  assert.deepEqual([portraitDe(m, 'a').portrait, portraitDe(m, 'b').portrait, lots(m)], [null, null, 1]);
  assert.equal(m.db.prepare('SELECT count(*) AS n FROM galerie_fichier').get().n, 0);
  assert.ok(ligne(m, id).supprimee_le);
});

test('une illustration supprimée sur l’autre site laisse son auteur à l’image que des monstres portent encore : c’est un tag écrit', (t) => {
  const m = mondeDeLaGalerie(t, { depot: true });
  const illustration = portee(m, ['a']);
  const id = site(IMAGES.webpAlpha);
  m.db.prepare('DELETE FROM galerie_fichier').run();
  m.db.prepare("UPDATE galerie_image SET supprimee_le = '2026-02-01T00:00:00Z', moderee_le = '2026-02-01T00:00:00Z' WHERE id = ?").run(illustration);
  const lus = () => [m.une('mj', id).provenance, m.une('mj', id).tag.nom, tagDuBestiaire(m.db, IMAGES.webpAlpha).nom];
  assert.deepEqual(lus(), ['bestiaire', 'Vatek', 'Vatek']);
  const dire = (nom) => m.appel('POST', '/api/galerie/', { de: 'cle', corps: { id, tag: tag(nom) } });
  assert.deepEqual([dire('Vatek').statut, dire('Cora').statut], [200, 409], 'une clé ne change pas un auteur dit');
  // depuis le bestiaire : l'auteur affiché, renvoyé tel quel, ne s'écrit pas ; corrigé, il l'emporte, même pour « artiste inconnu »
  const inchangee = { op: 'modifier', table: 'monstre', cle: { id: 'a' }, valeurs: { nom: 'Monstre a' }, avant: { nom: 'Monstre a' } };
  const corriger = (nom) => m.appel('POST', '/api/edition/', { de: 'createur', corps: { page: 'bestiaire/', operations: [inchangee], galerie: [{ table: 'monstre', cle: { id: 'a' }, tag: tag(nom) }] } });
  corriger('Vatek');
  assert.equal(ligne(m, id), undefined);
  const corrigee = corriger(null);
  assert.equal(corrigee.statut, 200, JSON.stringify(corrigee.corps));
  assert.deepEqual(lus(), ['bestiaire', null, null]);
});

test('R455 : une illustration qu’un monstre porte ne sort plus au tirage de l’accueil', (t) => {
  const m = mondeDeLaGalerie(t);
  m.monstre('a', null);
  const id = illustrer(m);
  assert.deepEqual(tirerAuHasard(m.db, 12).images.map((i) => i.id), [id]);
  poser(m, id, [carte('a')]);
  assert.deepEqual(tirerAuHasard(m.db, 12).images, []);
});
