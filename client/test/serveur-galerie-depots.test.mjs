// Le tag enregistré avec la fiche et le bestiaire (R447, contrat C6) : dans la transaction de la fiche ou du lot, jamais dedans ; un prétiré copié ou
// rangé garde le sien. Base sans contenu : test/aide-galerie.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { IMAGES, mondeDeLaGalerie } from './aide-galerie.mjs';
import { empreinte } from '../src/lib/portrait.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { appliquerUnLot } from '../serveur/edition.mjs';

const IA = { genre: 'ia', nom: 'Essai', proprietaire: null, liens: [] };
const ARTISTE = { genre: 'artiste', nom: 'Peintre', proprietaire: null, liens: ['https://exemple.fr/'] };
const INCONNU = { genre: 'artiste', nom: null, proprietaire: null, liens: [] };
const url = (id) => `/api/personnages/${encodeURIComponent(id)}/`;
const json = (r) => JSON.parse(r.brut ?? JSON.stringify(r.corps));

/** Le monde, avec de quoi lire, enregistrer et regarder la galerie. */
// les fiches d'un joueur se jouent en production (le site de dev est fermé sous le niveau MJ) ; le bestiaire et la clé, au site de dev
function monde(t, options = { edition: false }) {
  const m = mondeDeLaGalerie(t, options);
  const lire = (de, id) => json(m.appel('GET', url(id), { de }));
  const appel = (methode, chemin, o) => {
    const r = m.appel(methode, chemin, o);
    return { statut: r.statut, corps: json(r) };
  };
  const enregistrer = (de, id, corps) => appel('PUT', url(id), { de, corps: { version: lire(de, id).personnage.version, ...corps } });
  const creer = (de, corps, joueur = true) => appel('POST', `/api/personnages/${joueur ? '?nature=joueur' : ''}`, { de, corps: { ...ficheVide('Neuve'), ...corps } });
  const ligne = (id) => ({ ...m.db.prepare('SELECT * FROM galerie_image WHERE id = ?').get(id) });
  const lignes = () => m.db.prepare('SELECT * FROM galerie_image ORDER BY id').all().map((l) => ({ ...l }));
  const idDeFiche = (fiche, image) => `fiche:${fiche}:${empreinte(image)}`;
  const idDuSite = (image) => `portrait:${empreinte(image)}`;
  return { ...m, lire, req: appel, enregistrer, creer, ligne, lignes, idDeFiche, idDuSite };
}

test('R447 : image neuve avec portrait_tag : la ligne a le tag, le compte et la date ; la réponse le rend, la fiche n’en dit rien', (t) => {
  const m = monde(t);
  const r = m.creer('a', { portrait: IMAGES.webp, portrait_tag: IA });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const l = m.ligne(m.idDeFiche(r.corps.personnage.id, IMAGES.webp));
  assert.deepEqual([l.genre, l.nom, l.mise_en_ligne_par], ['ia', 'Essai', 'u-a']);
  assert.ok(l.mise_en_ligne_le && l.modifiee_le);
  assert.deepEqual(r.corps.portrait_tag, { ...IA, modifiable: true });
  assert.ok(!('portrait_tag' in r.corps.personnage));
});

test('R447 : sans portrait_tag, 200 et une ligne sans tag, celui-ci calculé ; une fiche sans portrait n’écrit rien', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Sans image', null);
  assert.equal(m.enregistrer('a', id, { surnom: 'Rien' }).statut, 200);
  assert.deepEqual(m.lignes(), []);
  const r = m.enregistrer('a', id, { portrait: IMAGES.webp });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(m.ligne(m.idDeFiche(id, IMAGES.webp)).genre, null);
  assert.ok(r.corps.portrait_tag.genre);
});

test('C2, 6 : sur une image neuve, le tag montré par défaut ne s’écrit pas', (t) => {
  const m = monde(t, { edition: true, depot: true });
  const r = m.creer('createur', { portrait: IMAGES.webp, portrait_tag: INCONNU }, false);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const l = m.ligne(m.idDuSite(IMAGES.webp));
  assert.deepEqual([l.genre, l.modifiee_le, l.mise_en_ligne_par], [null, null, 'u-createur']);
  const credit = m.req('POST', '/api/galerie/', { de: 'cle', corps: { id: m.idDuSite(IMAGES.webp), tag: ARTISTE } });
  assert.equal(credit.statut, 201, JSON.stringify(credit.corps));
});

test('R447 : le même portrait réenregistré, avec ou sans le tag montré, n’écrit rien dans la galerie', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Alice', null);
  assert.equal(m.enregistrer('a', id, { portrait: IMAGES.webp }).statut, 200);
  const l = m.idDeFiche(id, IMAGES.webp);
  m.db.prepare("UPDATE galerie_image SET mise_en_ligne_le = '2020-01-01T00:00:00Z' WHERE id = ?").run(l);
  const avant = m.ligne(l);
  const montre = m.lire('a', id).portrait_tag;
  assert.equal(m.enregistrer('a', id, { portrait: IMAGES.webp, surnom: 'Encore' }).statut, 200);
  const { modifiable, ...tag } = montre;
  assert.equal(m.enregistrer('a', id, { portrait: IMAGES.webp, portrait_tag: tag }).statut, 200);
  assert.deepEqual(m.ligne(l), avant);
});

test('un tag corrigé dans la galerie pendant que la fiche est ouverte : la fiche s’enregistre et le tag corrigé reste', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Alice', IMAGES.webp);
  const version = m.lire('a', id).personnage.version;
  const image = m.une('createur', m.idDeFiche(id, IMAGES.webp));
  assert.equal(m.req('PUT', `/api/galerie/${encodeURIComponent(image.id)}/`, { de: 'createur', corps: { version: image.version, tag: ARTISTE } }).statut, 200);
  const r = m.req('PUT', url(id), { de: 'a', corps: { version, surnom: 'Après', portrait: IMAGES.webp } });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.portrait_tag.nom, ARTISTE.nom);
});

test('R448 : tag seul sur la même image : son joueur l’écrit ; la copie d’un prétiré ne le change pas', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Alice', IMAGES.webp);
  assert.equal(m.enregistrer('a', id, { portrait_tag: ARTISTE }).statut, 200);
  const corrige = m.ligne(m.idDeFiche(id, IMAGES.webp));
  assert.deepEqual([corrige.nom, corrige.mise_en_ligne_le, corrige.mise_en_ligne_par], [ARTISTE.nom, null, null]);

  const modele = m.pretire('Modèle', IMAGES.jpeg);
  const copie = json(m.appel('POST', `${url(modele)}copie/`, { de: 'b', corps: {} })).id;
  const [fiche, galerie] = [m.lire('b', copie), m.lignes()];
  assert.equal(fiche.portrait_tag.modifiable, false);
  const r = m.enregistrer('b', copie, { surnom: 'Refusé', portrait_tag: IA });
  assert.equal(r.statut, 403, JSON.stringify(r.corps));
  assert.deepEqual([m.lire('b', copie), m.lignes()], [fiche, galerie]);
});

test('tag invalide : 400 avec ses problèmes, rien d’écrit ; le 409 porte portrait_tag', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Alice', IMAGES.webp);
  const avant = [m.lire('a', id), m.lignes()];
  const r = m.enregistrer('a', id, { surnom: 'Non', portrait: IMAGES.jpeg, portrait_tag: { genre: 'autre', liens: ['rien'] } });
  assert.equal(r.statut, 400);
  assert.equal(r.corps.problemes.length, 2, JSON.stringify(r.corps));
  assert.deepEqual([m.lire('a', id), m.lignes()], avant);
  const conflit = m.req('PUT', url(id), { de: 'a', corps: { version: 'ancienne', surnom: 'Non' } });
  assert.equal(conflit.statut, 409);
  assert.deepEqual(conflit.corps.portrait_tag, m.lire('a', id).portrait_tag);
});

/** Les quatre façons dont un prétiré perd son image. */
const PERTES = {
  'change de portrait': (m, id) => assert.equal(m.enregistrer('createur', id, { portrait: IMAGES.jpeg }).statut, 200),
  'perd son portrait': (m, id) => assert.equal(m.enregistrer('createur', id, { portrait: null }).statut, 200),
  'est supprimé': (m, id) => assert.equal(m.req('DELETE', url(id), { de: 'createur', corps: { version: m.lire('createur', id).personnage.version } }).statut, 200),
  'est rangé à un compte': (m, id) => assert.equal(m.req('PUT', `${url(id)}proprietaire/`, { de: 'createur', corps: { utilisateur_id: 'u-a' } }).statut, 200),
};

for (const [perte, faire] of Object.entries(PERTES)) {
  test(`R447 : un prétiré sans tag écrit ${perte} : la copie garde un artiste inconnu que son joueur ne change pas`, (t) => {
    const m = monde(t);
    const id = m.pretire('Modèle', IMAGES.webp);
    const copie = json(m.appel('POST', `${url(id)}copie/`, { de: 'b', corps: {} })).id;
    faire(m, id);
    const restantes = [['b', copie], ...(perte === 'est rangé à un compte' ? [['a', id]] : [])];
    for (const [de, fiche] of restantes) {
      assert.deepEqual(m.lire(de, fiche).portrait_tag, { ...INCONNU, modifiable: false });
      assert.equal(m.enregistrer(de, fiche, { portrait_tag: IA }).statut, 403);
    }
  });

  test(`R447 : un prétiré au tag, au flou et au retrait écrits ${perte} : ils suivent, corrections comprises`, (t) => {
    const m = monde(t);
    const id = m.pretire('Modèle', IMAGES.webp);
    const copie = json(m.appel('POST', `${url(id)}copie/`, { de: 'b', corps: {} })).id;
    const cle = m.idDuSite(IMAGES.webp);
    assert.equal(m.enregistrer('createur', id, { portrait_tag: ARTISTE }).statut, 200);
    m.db.prepare("UPDATE galerie_image SET floutee = 1, retiree_le = '2026-01-02T00:00:00Z', moderee_le = '2026-01-02T00:00:00Z' WHERE id = ?").run(cle);
    const avant = m.ligne(cle);
    faire(m, id);
    assert.deepEqual(m.ligne(cle), avant);
    assert.equal(m.lire('b', copie).portrait_tag.nom, ARTISTE.nom);
    const image = m.une('createur', cle);
    assert.equal(m.req('PUT', `/api/galerie/${encodeURIComponent(cle)}/`, { de: 'createur', corps: { version: image.version, tag: IA } }).statut, 200);
    assert.equal(m.lire('b', copie).portrait_tag.nom, IA.nom);
  });
}

const SUPPRIMEE = '2026-01-02T00:00:00Z';
const supprimer = (m, id) => assert.equal(m.db.prepare(`UPDATE galerie_image SET floutee = 1, retiree_le = '${SUPPRIMEE}', supprimee_le = '${SUPPRIMEE}', moderee_le = '${SUPPRIMEE}' WHERE id = ?`).run(id).changes, 1, id);
/** La suppression levée et datée, le flou et le retrait inchangés. */
const revenue = (m, id) => {
  const l = m.ligne(id);
  assert.deepEqual([l.supprimee_le, l.floutee, l.retiree_le], [null, 1, SUPPRIMEE], id);
  assert.ok(l.moderee_le > SUPPRIMEE, id);
};

test('C2, 8 : une image remise après une suppression totale, sur un prétiré comme sur la fiche d’un joueur, revient', (t) => {
  const m = monde(t);
  m.monstre('bete', IMAGES.png);
  const pretire = m.pretire('Modèle', IMAGES.webp);
  const joueur = m.joueur('u-a', 'Alice', IMAGES.jpeg);
  const autre = m.joueur('u-a', 'Autre', null);
  // les lignes d'abord : un tag écrit sur les deux fiches, et celui d'une image du site par la galerie
  assert.equal(m.enregistrer('createur', pretire, { portrait_tag: ARTISTE }).statut, 200);
  assert.equal(m.enregistrer('a', joueur, { portrait_tag: ARTISTE }).statut, 200);
  m.db.prepare("INSERT INTO galerie_image (id, source, empreinte) VALUES (?, 'portrait', ?)").run(m.idDuSite(IMAGES.png), empreinte(IMAGES.png));
  for (const [id, de, image, ligne] of [
    [pretire, 'createur', IMAGES.webp, m.idDuSite(IMAGES.webp)],
    [joueur, 'a', IMAGES.jpeg, m.idDeFiche(joueur, IMAGES.jpeg)],
    [autre, 'a', IMAGES.png, m.idDuSite(IMAGES.png)],
  ]) {
    supprimer(m, ligne);
    m.db.prepare('DELETE FROM personnage_portrait WHERE personnage_id = ?').run(id);
    assert.equal(m.enregistrer(de, id, { portrait: image }).statut, 200);
    revenue(m, ligne);
  }
});

test('C2, 7 : une image du site posée sur la fiche d’un joueur avec un autre tag : la fiche s’enregistre, le tag du site reste', (t) => {
  const m = monde(t);
  m.monstre('bete', IMAGES.webp);
  const id = m.joueur('u-a', 'Alice', null);
  const r = m.enregistrer('a', id, { portrait: IMAGES.webp, portrait_tag: IA });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(r.corps.portrait_tag, { ...INCONNU, modifiable: false });
  assert.deepEqual(m.lignes(), []);
});

test('C2, 1 et 7 : une image du bestiaire posée sur la fiche d’un joueur n’y note rien : ni son dépôt suivant ni sa sortie du bestiaire n’en souffrent', (t) => {
  const m = monde(t);
  m.monstre('bete', IMAGES.webp);
  const id = m.joueur('u-a', 'Alice', null);
  assert.equal(m.enregistrer('a', id, { portrait: IMAGES.webp }).statut, 200);
  assert.deepEqual(m.lignes(), []);
  m.db.prepare("UPDATE monstre SET portrait = NULL WHERE id = 'bete'").run();
  assert.deepEqual(m.lire('a', id).portrait_tag, { genre: 'ia', nom: null, proprietaire: null, liens: [], modifiable: true });
  m.db.prepare("UPDATE monstre SET portrait = ? WHERE id = 'bete'").run(IMAGES.webp);
  assert.equal(m.creer('createur', { portrait: IMAGES.webp }, false).statut, 201);
  assert.equal(m.ligne(m.idDuSite(IMAGES.webp)).mise_en_ligne_par, 'u-createur');
});

test('R456 : un prétiré créé avec la clé de dépôt ne remplace pas un tag déjà écrit', (t) => {
  const m = monde(t, { edition: true, depot: true });
  assert.equal(m.creer('createur', { portrait: IMAGES.webp, portrait_tag: ARTISTE }, false).statut, 201);
  const r = m.creer('cle', { portrait: IMAGES.webp, portrait_tag: IA }, false);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal(m.ligne(m.idDuSite(IMAGES.webp)).nom, ARTISTE.nom);
});

test('base sans les tables de la galerie : portrait_tag refusé (503) sans rien écrire ; sans lui, la fiche s’enregistre', (t) => {
  const m = monde(t);
  const id = m.joueur('u-a', 'Alice', IMAGES.webp);
  m.db.exec('DROP TABLE galerie_fichier; DROP TABLE galerie_lien; DROP TABLE galerie_image');
  const avant = m.lire('a', id);
  assert.equal(avant.portrait_tag, null);
  const r = m.enregistrer('a', id, { portrait: IMAGES.jpeg, portrait_tag: IA });
  assert.equal(r.statut, 503, JSON.stringify(r.corps));
  assert.deepEqual(m.lire('a', id), avant);
  assert.equal(m.enregistrer('a', id, { portrait: IMAGES.jpeg }).statut, 200);
  assert.equal(m.portrait(id), IMAGES.jpeg);
});

// ---------------------------------------------------------------- le bestiaire

const cle = { id: 'bete' };
const operation = (valeurs, avant) => ({ op: 'modifier', table: 'monstre', cle, valeurs, avant });
const tags = (tag, plus = {}) => [{ table: 'monstre', cle, tag, ...plus }];
const poser = (m, corps) => m.req('POST', '/api/edition/', { de: 'createur', corps: { page: 'bestiaire/', ...corps } });
const nombreDeLots = (m) => m.db.prepare('SELECT count(*) AS n FROM modification_lot').get().n;

test('R447 : au bestiaire, image et tag dans le même lot', (t) => {
  const m = monde(t, { edition: true });
  m.monstre('bete', null);
  const r = poser(m, { operations: [operation({ portrait: IMAGES.webp }, { portrait: null })], galerie: tags(IA) });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.galerie, 1);
  assert.ok(r.corps.lot);
  const l = m.ligne(m.idDuSite(IMAGES.webp));
  assert.deepEqual([l.nom, l.mise_en_ligne_par], ['Essai', 'u-createur']);
});

test('R447 : tag seul : écrit sans lot au journal ; le même tag renvoyé n’écrit rien', (t) => {
  const m = monde(t, { edition: true });
  m.monstre('bete', IMAGES.webp);
  m.db.exec('UPDATE monstre SET portrait_x = 0.5, portrait_y = 0.5, portrait_zoom = 1'); // le portrait renvoyé tel quel ne change rien
  const corps = { operations: [operation({ portrait: IMAGES.webp }, { portrait: { empreinte: empreinte(IMAGES.webp) } })] };
  const defaut = poser(m, { ...corps, galerie: tags(INCONNU) });
  assert.deepEqual([defaut.corps.lot, defaut.corps.galerie, m.lignes().length], [null, 0, 0], JSON.stringify(defaut.corps));
  const r = poser(m, { ...corps, galerie: tags(ARTISTE) });
  assert.deepEqual([r.statut, r.corps.lot, r.corps.galerie, nombreDeLots(m)], [200, null, 1, 0], JSON.stringify(r.corps));
  const l = m.ligne(m.idDuSite(IMAGES.webp));
  assert.deepEqual([l.nom, l.mise_en_ligne_le], [ARTISTE.nom, null], 'corriger n’est pas mettre en ligne');
});

test('au bestiaire : un lot refusé ou un tag mal demandé n’écrit rien', (t) => {
  const m = monde(t, { edition: true });
  m.monstre('bete', IMAGES.webp);
  m.monstre('nue', null);
  const avant = { empreinte: empreinte(IMAGES.webp) };
  const change = [operation({ portrait: IMAGES.jpeg }, { portrait: avant })];
  for (const [corps, statut] of [
    [{ operations: [operation({ portrait: IMAGES.jpeg }, { portrait: null })], galerie: tags(IA) }, 409],
    [{ operations: change, galerie: tags(IA, { cle: { id: 'nue' } }) }, 400],
    [{ operations: change, galerie: tags(IA, { table: 'sort' }) }, 400],
    [{ operations: change, galerie: tags({ genre: 'autre' }) }, 400],
    [{ operations: change, galerie: Array(51).fill(tags(IA)[0]) }, 400],
  ]) {
    const r = poser(m, corps);
    assert.equal(r.statut, statut, JSON.stringify(r.corps));
  }
  assert.deepEqual([m.lignes(), nombreDeLots(m), m.db.prepare("SELECT portrait FROM monstre WHERE id = 'bete'").get().portrait], [[], 0, IMAGES.webp]);
});

test('R447 : edition/portrait/ rend le tag ; sans_image ne rend pas l’image', (t) => {
  const m = monde(t, { edition: true });
  m.monstre('bete', IMAGES.webp);
  const lire = (plus) => m.req('POST', '/api/edition/portrait/', { de: 'createur', corps: { table: 'monstre', cle, ...plus } }).corps;
  assert.deepEqual(lire({ sans_image: true }), { table: 'monstre', cle, tag: INCONNU });
  assert.deepEqual([lire().portrait, lire().tag], [IMAGES.webp, INCONNU]);
});

test('R447 : au bestiaire, une espèce reçoit son tag ; un cadrage changé avec un tag corrige, sans compter comme un dépôt', (t) => {
  const m = monde(t, { edition: true });
  m.monstre('bete', IMAGES.webp);
  const espece = { table: 'monstre_espece', cle: { id: 'espece-bete' } };
  const r = poser(m, { operations: [{ op: 'modifier', ...espece, valeurs: { portrait: IMAGES.jpeg }, avant: { portrait: null } }], galerie: [{ ...espece, tag: ARTISTE }] });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(m.ligne(m.idDuSite(IMAGES.jpeg)).nom, ARTISTE.nom);
  const cadre = poser(m, { operations: [operation({ portrait_x: 0.25 }, { portrait_x: null })], galerie: tags(IA) });
  assert.equal(cadre.statut, 200, JSON.stringify(cadre.corps));
  assert.equal(cadre.corps.galerie, 1);
  const l = m.ligne(m.idDuSite(IMAGES.webp));
  assert.deepEqual([l.nom, l.mise_en_ligne_le, l.mise_en_ligne_par], [IA.nom, null, null]);
});

test('au bestiaire, base sans les tables de la galerie : un lot qui porte un tag est refusé (503) sans rien écrire', (t) => {
  const m = monde(t, { edition: true });
  m.monstre('bete', null);
  m.db.exec('DROP TABLE galerie_fichier; DROP TABLE galerie_lien; DROP TABLE galerie_image');
  const r = poser(m, { operations: [operation({ portrait: IMAGES.webp }, { portrait: null })], galerie: tags(IA) });
  assert.equal(r.statut, 503, JSON.stringify(r.corps));
  assert.deepEqual([nombreDeLots(m), m.db.prepare("SELECT portrait FROM monstre WHERE id = 'bete'").get().portrait], [0, null]);
});

test('C2, 8 : au bestiaire, une image supprimée revient sans tag, par la page comme par un lot de changements ; une annulation n’est pas un dépôt', (t) => {
  const m = monde(t, { edition: true });
  m.monstre('bete', null);
  const id = m.idDuSite(IMAGES.webp);
  m.db.prepare("INSERT INTO galerie_image (id, source, empreinte) VALUES (?, 'portrait', ?)").run(id, empreinte(IMAGES.webp));
  const vider = () => m.db.prepare("UPDATE monstre SET portrait = NULL WHERE id = 'bete'").run();
  const parUnLot = (annulation) => appliquerUnLot(m.db, { titre: 'essai', nature: 'saisie', annulation, travail: (h) => h.executer(operation({ portrait: IMAGES.webp }, { portrait: null })) });
  const gestes = [() => assert.equal(poser(m, { operations: [operation({ portrait: IMAGES.webp }, { portrait: null })] }).statut, 200), () => assert.ok(parUnLot(false).lot)];
  for (const remettre of gestes) {
    supprimer(m, id);
    vider();
    remettre();
    revenue(m, id);
  }
  supprimer(m, id);
  vider();
  assert.ok(parUnLot(true).lot);
  assert.equal(m.ligne(id).supprimee_le, SUPPRIMEE);
});
