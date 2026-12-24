// La copie de la galerie entre les deux sites (décision R450 ; scripts/synchro-galerie-lib.mjs) : un sens à la fois, ligne à ligne. Deux bases en mémoire faites de
// data/schema.sql ; la copie des fiches (R405), jouée entre les deux sens, est simulée. Le chemin shell : test/deploy-synchro-galerie.test.mjs.
//   node --test test/synchro-galerie.test.mjs
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fusionnerLaGalerie } from '../scripts/synchro-galerie-lib.mjs';
import { empreinte } from '../src/lib/portrait.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const T = (jour) => `2026-12-${String(jour).padStart(2, '0')}T00:00:00Z`;
const [A, B, C] = ['AAAA', 'BBBB', 'CCCC'].map((x) => `data:image/webp;base64,${x}`);
const E = (n) => String(n).repeat(16).slice(0, 16);

function base() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return db;
}
/** Les deux sites : le même compte Discord '9' y a deux identifiants différents. */
function deux() {
  const [dev, prod] = [base(), base()];
  compte(dev, 'dev-9', '9');
  compte(prod, 'prod-9', '9');
  return [dev, prod];
}
const compte = (db, id, discord) => poserUnCompte(db, id, `Compte ${id}`, T(1), { discord_id: discord });
function fiche(db, id, { nature = 'pretire', a = null, image = null, cree = 1 } = {}) {
  db.prepare(`INSERT INTO personnage (id, nature, proprietaire_id, visibilite, nom, mode_classe, xp, alignement_loyal, alignement_chaotique, alignement_bon,
    alignement_mauvais, bourse_pp, bourse_ro, bourse_rf, ambidextrie, cree_le, modifie_le) VALUES (?, ?, ?, ?, 'N', 'mono', 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)`)
    .run(id, nature, a, nature === 'pretire' ? 'tous' : 'privee', T(cree), T(cree));
  if (image) portrait(db, id, image);
}
const portrait = (db, id, image) => db.prepare('INSERT INTO personnage_portrait (personnage_id, image) VALUES (?, ?)').run(id, image);
function auBestiaire(db, image) {
  db.exec('PRAGMA foreign_keys = OFF');
  db.prepare("INSERT INTO monstre_espece (id, nom, nom_cle, ordre, lettre, ep_brut, origine, source_ref, portrait) VALUES ('m', 'M', 'm', 1, 'M', 'x', 'monstres', 'x', ?)").run(image);
  db.exec('PRAGMA foreign_keys = ON');
}

/** Pose une ligne de galerie_image ; `liens` et, pour une illustration, le fichier (`fichier: octet`). */
function ligne(db, id, champs = {}, { liens = [], fichier } = {}) {
  const [source] = id.split(':');
  const colonnes = { id, source, ...(source === 'fiche' ? { personnage_id: id.slice(6, -17) } : {}), ...(source === 'site' ? {} : { empreinte: id.slice(-16) }), ...champs };
  const noms = Object.keys(colonnes);
  db.prepare(`INSERT INTO galerie_image (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((c) => colonnes[c]));
  liens.forEach((url, i) => db.prepare('INSERT INTO galerie_lien (image_id, rang, url) VALUES (?, ?, ?)').run(id, i + 1, url));
  if (fichier !== undefined) db.prepare("INSERT INTO galerie_fichier (image_id, type, largeur, hauteur, vignette, contenu) VALUES (?, 'image/webp', 2, 3, ?, ?)").run(id, new Uint8Array([fichier]), new Uint8Array([fichier, fichier]));
}
const tag = (nom, jour) => ({ genre: 'artiste', nom, modifiee_le: T(jour) });
const trace = (jour) => ({ supprimee_le: T(jour), moderee_le: T(jour) });
const idF = (f, image) => `fiche:${f}:${empreinte(image)}`;
const idP = (image) => `portrait:${empreinte(image)}`;

/** Ce que les deux sites doivent avoir en commun : les lignes, les comptes par leur identifiant Discord, les liens et les fichiers. */
const galerie = (db, sauf = () => false) => db.prepare(`SELECT g.id, g.titre, g.genre, g.nom, g.proprietaire, g.modifiee_le, g.floutee, g.retiree_le, g.supprimee_le, g.moderee_le,
    u.discord_id, g.mise_en_ligne_le, (SELECT json_group_array(url) FROM (SELECT url FROM galerie_lien l WHERE l.image_id = g.id ORDER BY l.rang)) AS liens,
    (SELECT hex(f.vignette) || hex(f.contenu) FROM galerie_fichier f WHERE f.image_id = g.id) AS fichier
  FROM galerie_image g LEFT JOIN utilisateur u ON u.id = g.mise_en_ligne_par ORDER BY g.id`).all().filter((l) => !sauf(l.id)).map((l) => ({ ...l }));
const une = (db, id) => galerie(db).find((l) => l.id === id);
const portraits = (db, ou = '1') => Object.fromEntries(db.prepare(`SELECT p.id, pp.image FROM personnage p JOIN personnage_portrait pp ON pp.personnage_id = p.id WHERE ${ou} ORDER BY p.id`).all().map((l) => [l.id, l.image]));
const ecritures = (db) => db.prepare('SELECT total_changes() AS n').get().n;
const fusion = (source, arrivee, { jour = 20, ...o } = {}) => fusionnerLaGalerie({ source, arrivee, maintenant: T(jour), ...o });

/** La copie des fiches (R405) : la production écrase ; une fiche reçue qu'elle n'a plus est retirée du dev ; une fiche née sur le dev n'est jamais touchée. */
function copierLesFiches(prod, dev, recues = []) {
  const ids = new Set();
  for (const f of prod.prepare('SELECT p.*, u.discord_id FROM personnage p LEFT JOIN utilisateur u ON u.id = p.proprietaire_id').all()) {
    ids.add(f.id);
    const chercher = () => dev.prepare('SELECT id FROM utilisateur WHERE discord_id = ?').get(f.discord_id)?.id;
    if (f.discord_id && !chercher()) compte(dev, `dev-${f.discord_id}`, f.discord_id); // la copie des fiches crée le compte qui manque
    const a = f.discord_id ? chercher() : null;
    if (!dev.prepare('SELECT 1 FROM personnage WHERE id = ?').get(f.id)) fiche(dev, f.id, { nature: f.nature, a });
    dev.prepare('UPDATE personnage SET nature = ?, proprietaire_id = ?, visibilite = ?, cree_le = ?, modifie_le = ? WHERE id = ?').run(f.nature, a, f.visibilite, f.cree_le, f.modifie_le, f.id);
    dev.prepare('DELETE FROM personnage_portrait WHERE personnage_id = ?').run(f.id);
    const p = prod.prepare('SELECT image FROM personnage_portrait WHERE personnage_id = ?').get(f.id);
    if (p) portrait(dev, f.id, p.image);
  }
  for (const id of recues) if (!ids.has(id)) dev.prepare('DELETE FROM personnage WHERE id = ?').run(id);
  return ids;
}
/** Une mise à jour : la galerie du dev vers la production, les fiches, la galerie de la production vers le dev. */
function miseAJour(dev, prod, { jour = 20, recues = [], sansAller = false, geste = fusion } = {}) {
  const a = sansAller ? null : geste(dev, prod, { jour });
  const ids = copierLesFiches(prod, dev, recues);
  return { a, b: geste(prod, dev, { jour }), ids };
}

/** Le tableau du lot, écrit à part de la fusion : la ligne que l'arrivée doit avoir, d'après les deux lignes d'avant et ses comptes. */
function attendue(s, a, comptes) {
  const ici = (discord) => (comptes.has(discord) ? discord : null);
  if (!a) return { ...s, discord_id: ici(s.discord_id), fichier: s.supprimee_le ? null : s.fichier };
  const n = { ...a };
  const groupes = [['modifiee_le', ['titre', 'genre', 'nom', 'proprietaire'], ['liens']], ['moderee_le', ['supprimee_le', 'retiree_le', 'floutee'], []]];
  for (const [date, champs, aussi] of groupes) {
    const tous = [...champs, ...aussi];
    const cle = (l) => `${l[date] ?? ''} ${JSON.stringify(tous.map((c) => l[c] ?? ''))}`;
    if (cle(s) > cle(a)) for (const c of [date, ...tous]) n[c] = s[c];
  }
  // supprimée d'un côté, déposée pour la première fois de l'autre après cela : le dépôt est le dernier geste
  const depots = [s, a].filter((l) => !l.supprimee_le && l.mise_en_ligne_le).map((l) => l.mise_en_ligne_le);
  if (n.supprimee_le && depots.some((d) => d > n.moderee_le)) Object.assign(n, { supprimee_le: null, moderee_le: depots[0] });
  const rang = (l) => [l.mise_en_ligne_le ?? '~', l.discord_id === null ? Infinity : Number(l.discord_id)];
  const [[ds, qs], [da, qa]] = [rang(s), rang(a)];
  const sansCompteIci = a.discord_id !== null && s.discord_id !== null && !comptes.has(s.discord_id);
  if (!sansCompteIci && (ds < da || (ds === da && qs < qa))) {
    n.mise_en_ligne_le = s.mise_en_ligne_le;
    n.discord_id = ici(s.discord_id) ?? a.discord_id;
  } else n.discord_id = a.discord_id ?? ici(s.discord_id);
  n.fichier = n.supprimee_le ? null : a.fichier ?? s.fichier;
  return n;
}
/** Une fusion dont chaque ligne obtenue est comparée à celle du tableau. */
function verifiee(source, arrivee, options) {
  const comptes = new Set(arrivee.prepare('SELECT discord_id FROM utilisateur').all().map((c) => c.discord_id));
  const avant = new Map(galerie(arrivee).map((l) => [l.id, l]));
  const attendues = galerie(source)
    .filter((l) => !l.id.startsWith('fiche:') || arrivee.prepare('SELECT 1 FROM personnage WHERE id = ?').get(l.id.slice(6, -17)))
    .map((l) => attendue(l, avant.get(l.id) ?? null, comptes));
  const r = fusion(source, arrivee, options);
  const apres = new Map(galerie(arrivee).map((l) => [l.id, l]));
  for (const l of attendues) assert.deepEqual(apres.get(l.id), l, `ligne ${l.id}`);
  return r;
}

test('sans l’une des trois tables d’un côté : sans objet, rien n’est écrit', () => {
  for (const table of ['galerie_image', 'galerie_lien', 'galerie_fichier']) {
    for (const cote of [0, 1]) {
      const [dev, prod] = deux();
      ligne(dev, idP(A), tag('a', 1));
      [dev, prod][cote].exec(`DROP TABLE ${table}`);
      const avant = ecritures(prod);
      assert.deepEqual(fusion(dev, prod), { sans_objet: true }, `${table} côté ${cote}`);
      assert.equal(ecritures(prod), avant);
    }
  }
});

test('une ligne absente arrive avec ses liens et son fichier ; celle d’une fiche que l’arrivée n’a pas est ignorée, les autres sortes se copient toujours', () => {
  const [dev, prod] = deux();
  fiche(dev, 'F', { nature: 'joueur', a: 'dev-9', image: A });
  ligne(dev, idF('F', A), tag('f', 2));
  ligne(dev, idP(B), tag('p', 2), { liens: ['https://b.test/', 'https://a.test/'] });
  ligne(dev, `illustration:${E(1)}`, { ...tag('i', 2), titre: 'T', mise_en_ligne_par: 'dev-9', mise_en_ligne_le: T(2) }, { fichier: 7 });
  ligne(dev, 'site:logo', { floutee: 1, moderee_le: T(2) });
  const r = fusion(dev, prod);
  assert.deepEqual(r, { lues: 4, ajoutees: 3, tags: 0, moderations: 0, comptes: 0, fichiers: 1, fichiers_effaces: 0, portraits_retires: 0, fiches_absentes: 1, inchangees: 0, refusees: [] });
  assert.deepEqual(galerie(prod), galerie(dev, (id) => id.startsWith('fiche:')));
  assert.equal(prod.prepare('SELECT mise_en_ligne_par AS p FROM galerie_image WHERE id = ?').get(`illustration:${E(1)}`).p, 'prod-9', 'le compte se retrouve par Discord');
});

test('le tag le plus récent l’emporte en entier, la modération la plus récente aussi, chacun de son côté', () => {
  const [dev, prod] = deux();
  ligne(dev, `illustration:${E(1)}`, { ...tag('dev', 3), titre: 'Dev', floutee: 0, moderee_le: T(1) }, { liens: ['https://dev.test/'], fichier: 1 });
  ligne(prod, `illustration:${E(1)}`, { genre: 'ia', nom: 'prod', proprietaire: 'x', modifiee_le: T(2), titre: 'Prod', floutee: 1, moderee_le: T(4) }, { liens: ['https://prod.test/', 'https://autre.test/'], fichier: 1 });
  const r = fusion(dev, prod);
  assert.deepEqual([r.tags, r.moderations], [1, 0]);
  const l = une(prod, `illustration:${E(1)}`);
  assert.deepEqual([l.genre, l.nom, l.proprietaire, l.titre, l.liens, l.floutee, l.moderee_le], ['artiste', 'dev', null, 'Dev', '["https://dev.test/"]', 1, T(4)]);
  const s = fusion(prod, dev);
  assert.deepEqual([s.tags, s.moderations], [0, 1]);
  assert.deepEqual(galerie(dev), galerie(prod));
});

test('à date égale et valeurs différentes, le même vainqueur dans les deux sens', () => {
  for (const [x, y] of [[tag('a', 3), tag('b', 3)], [{ floutee: 1, moderee_le: T(3) }, { retiree_le: T(3), moderee_le: T(3) }], [{ floutee: 0, moderee_le: T(3) }, trace(3)]]) {
    const [d1, p1] = deux();
    ligne(d1, idP(A), x);
    ligne(p1, idP(A), y);
    const [d2, p2] = deux();
    ligne(d2, idP(A), x);
    ligne(p2, idP(A), y);
    fusion(d1, p1);
    fusion(p2, d2);
    assert.deepEqual(galerie(p1), galerie(d2));
  }
});

test('mise en ligne : le premier dépôt des deux (date, puis plus petit identifiant Discord, l’inconnu après) ; le compte n’est jamais créé', () => {
  const essai = (dev, prod, { comptesDev = [], comptesProd = [] } = {}) => {
    const [d, p] = [base(), base()];
    for (const n of comptesDev) compte(d, `dev-${n}`, n);
    for (const n of comptesProd) compte(p, `prod-${n}`, n);
    const champs = (site, [jour, qui]) => ({ mise_en_ligne_le: jour === null ? null : T(jour), mise_en_ligne_par: qui ? `${site}-${qui}` : null });
    ligne(d, idP(A), champs('dev', dev));
    ligne(p, idP(A), champs('prod', prod));
    const comptes = p.prepare('SELECT count(*) AS n FROM utilisateur').get().n;
    fusion(d, p);
    assert.equal(p.prepare('SELECT count(*) AS n FROM utilisateur').get().n, comptes, 'aucun compte créé');
    const l = une(p, idP(A));
    return [l.mise_en_ligne_le, l.discord_id];
  };
  const tous = { comptesDev: ['8', '10'], comptesProd: ['8', '10'] };
  assert.deepEqual(essai([2, '10'], [3, '8'], tous), [T(2), '10'], 'la date la plus ancienne');
  assert.deepEqual(essai([3, '10'], [2, '8'], tous), [T(2), '8']);
  assert.deepEqual(essai([2, '10'], [2, '8'], tous), [T(2), '8'], 'à date égale, le plus petit identifiant (comme un nombre)');
  assert.deepEqual(essai([2, '8'], [2, '10'], tous), [T(2), '8']);
  assert.deepEqual(essai([null, null], [3, '8'], tous), [T(3), '8'], 'un dépôt inconnu passe après');
  assert.deepEqual(essai([3, '8'], [null, null], tous), [T(3), '8']);
  assert.deepEqual(essai([2, '10'], [3, '8'], { comptesDev: ['10'], comptesProd: ['8'] }), [T(3), '8'], 'compte introuvable : l’arrivée garde son dépôt, date et compte');
  assert.deepEqual(essai([2, '10'], [null, null], { comptesDev: ['10'] }), [T(2), null], 'sinon NULL');
});

test('le premier déposant, inconnu de l’autre site, garde son crédit sur le sien, mise à jour après mise à jour', () => {
  const [dev, prod] = [base(), base()];
  compte(prod, 'prod-yann', '3000');
  compte(prod, 'prod-bea', '2000');
  compte(dev, 'dev-bea', '2000');
  ligne(prod, idP(A), { mise_en_ligne_le: T(10), mise_en_ligne_par: 'prod-yann' });
  ligne(dev, idP(A), { mise_en_ligne_le: T(12), mise_en_ligne_par: 'dev-bea' });
  const depot = (db) => [une(db, idP(A)).mise_en_ligne_le, une(db, idP(A)).discord_id];
  for (const jour of [20, 21, 22]) {
    const { a, b } = miseAJour(dev, prod, { jour });
    assert.deepEqual([depot(prod), depot(dev)], [[T(10), '3000'], [T(12), '2000']], `jour ${jour}`);
    assert.deepEqual([a.comptes, b.comptes, a.inchangees, b.inchangees], [0, 0, 1, 1]);
  }
});

test('une date de mise en ligne qui change seule est comptée', () => {
  const [dev, prod] = deux();
  ligne(dev, idP(A), { mise_en_ligne_le: T(2) });
  ligne(prod, idP(A), { mise_en_ligne_le: T(3) });
  const r = fusion(dev, prod);
  assert.deepEqual([r.comptes, r.inchangees, une(prod, idP(A)).mise_en_ligne_le], [1, 0, T(2)]);
});

/** Une arrivée en fichier, pour les essais qui ont besoin d'un autre processus. */
function surDisque(t) {
  const dossier = dossierTemporaire('synchro-galerie', { t });
  const [source, arrivee] = ['source.db', 'arrivee.db'].map((f) => join(dossier, f));
  for (const chemin of [source, arrivee]) {
    const db = new DatabaseSync(chemin);
    db.exec(SCHEMA);
    if (chemin === source) ligne(db, idP(A), tag('a', 2));
    db.close();
  }
  return { dossier, source, arrivee };
}

test('une écriture du service sur l’arrivée, dès la première lecture : la fusion attend', async (t) => {
  const f = surDisque(t);
  const code = "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(process.argv[1]); db.exec('BEGIN EXCLUSIVE'); process.stdout.write('pris'); setTimeout(() => db.exec('COMMIT'), 500);";
  const service = spawn(process.execPath, ['--no-warnings', '-e', code, f.arrivee]);
  t.after(() => service.kill());
  await new Promise((resolve, reject) => { service.stdout.once('data', resolve); service.once('error', reject); });
  const [source, arrivee] = [new DatabaseSync(f.source, { readOnly: true }), new DatabaseSync(f.arrivee)];
  t.after(() => { source.close(); arrivee.close(); });
  assert.equal(fusion(source, arrivee).ajoutees, 1);
});

test('un rapport qui ne s’écrit pas, la galerie déjà copiée : dit tel quel, sans code d’échec', (t) => {
  const f = surDisque(t);
  const script = fileURLToPath(new URL('../scripts/synchro-galerie.mjs', import.meta.url));
  const r = spawnSync(process.execPath, ['--no-warnings', script, '--source', f.source, '--arrivee', f.arrivee, '--rapport', join(f.dossier, 'absent', 'r.json')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /1 ajoutée/);
  assert.match(r.stderr, /le rapport n’a pas pu être écrit/);
  assert.doesNotMatch(r.stderr, /rien n’a été écrit/);
  const db = new DatabaseSync(f.arrivee, { readOnly: true });
  t.after(() => db.close());
  assert.equal(db.prepare('SELECT count(*) AS n FROM galerie_image').get().n, 1);
});

test('une illustration supprimée perd son fichier à l’arrivée ; une illustration sans fichier nulle part est refusée et les autres passent', () => {
  const [dev, prod] = deux();
  ligne(dev, `illustration:${E(1)}`, { ...tag('a', 2), ...trace(5) });
  ligne(prod, `illustration:${E(1)}`, tag('a', 2), { fichier: 1 });
  ligne(dev, `illustration:${E(2)}`, tag('sans fichier', 2));
  ligne(dev, `illustration:${E(3)}`, tag('c', 2), { fichier: 3 });
  const r = fusion(dev, prod);
  assert.deepEqual([r.fichiers, r.fichiers_effaces, r.ajoutees, r.refusees.map((x) => x.id)], [1, 1, 1, [`illustration:${E(2)}`]]);
  assert.equal(une(prod, `illustration:${E(1)}`).fichier, null);
  assert.equal(une(prod, `illustration:${E(2)}`), undefined);
  assert.notEqual(une(prod, `illustration:${E(3)}`).fichier, null);
});

test('une ligne que l’arrivée refuse n’arrête pas les autres', () => {
  const [dev, prod] = deux();
  prod.exec(`CREATE TRIGGER refus BEFORE INSERT ON galerie_image WHEN NEW.id = '${idP(A)}' BEGIN SELECT RAISE(ABORT, 'refusée ici'); END`);
  ligne(dev, idP(A), tag('a', 2));
  ligne(dev, idP(B), tag('b', 2));
  const r = fusion(dev, prod);
  assert.deepEqual(r.refusees, [{ id: idP(A), raison: 'refusée ici' }]);
  assert.deepEqual(galerie(prod).map((l) => l.id), [idP(B)]);
});

test('suppression totale d’une image du site : les prétirés et les fiches de joueur la perdent, une fiche détachée la garde, les autres images restent', () => {
  const [dev, prod] = deux();
  fiche(prod, 'P', { image: A });
  fiche(prod, 'J', { nature: 'joueur', a: 'prod-9', image: A });
  fiche(prod, 'X', { nature: 'detachee', image: A });
  fiche(prod, 'Q', { image: B });
  auBestiaire(prod, A);
  ligne(dev, idP(A), trace(5));
  const r = fusion(dev, prod);
  assert.equal(r.portraits_retires, 2);
  assert.deepEqual(portraits(prod), { Q: B, X: A });
  const dates = Object.fromEntries(prod.prepare('SELECT id, modifie_le FROM personnage').all().map((l) => [l.id, l.modifie_le]));
  assert.deepEqual(dates, { J: T(20), P: T(20), Q: T(1), X: T(1) });
  assert.equal(prod.prepare('SELECT portrait FROM monstre_espece').get().portrait, A, 'le bestiaire est du contenu : jamais écrit ici');
});

test('trace sur le portrait d’une fiche : cette fiche seule ; si l’image est « du site » à l’arrivée, la ligne dort', () => {
  const [dev, prod] = deux();
  for (const [id, image] of [['J', A], ['K', A], ['L', B], ['M', B]]) fiche(prod, id, { nature: 'joueur', a: 'prod-9', image });
  fiche(dev, 'J', { nature: 'joueur', a: 'dev-9' });
  fiche(dev, 'L', { nature: 'joueur', a: 'dev-9' });
  fiche(prod, 'P', { image: B });
  ligne(dev, idF('J', A), trace(5));
  ligne(dev, idF('L', B), trace(5));
  assert.equal(fusion(dev, prod).portraits_retires, 1);
  assert.deepEqual(portraits(prod), { K: A, L: B, M: B, P: B });
});

test('rien ne change : aucune écriture ; à la relance non plus', () => {
  const [dev, prod] = deux();
  fiche(dev, 'P'); fiche(prod, 'P', { image: A });
  ligne(dev, idP(A), trace(5));
  ligne(dev, `illustration:${E(1)}`, tag('i', 2), { fichier: 1, liens: ['https://a.test/'] });
  fusion(dev, prod);
  const avant = ecritures(prod);
  const r = fusion(dev, prod, { jour: 25 });
  assert.equal(ecritures(prod), avant);
  assert.deepEqual([r.lues, r.inchangees, r.portraits_retires], [2, 2, 0]);
});

test('à blanc : les mêmes comptes, rien d’écrit', () => {
  const poser = () => {
    const [dev, prod] = deux();
    fiche(prod, 'P', { image: A });
    ligne(dev, idP(A), trace(5));
    ligne(dev, `illustration:${E(1)}`, tag('i', 2), { fichier: 1 });
    return [dev, prod];
  };
  const [dev, prod] = poser();
  const blanc = fusion(dev, prod, { aBlanc: true });
  assert.deepEqual([galerie(prod), portraits(prod)], [[], { P: A }]);
  assert.deepEqual(blanc, fusion(dev, prod));
});

test('une colonne en plus d’un côté est ignorée', () => {
  const [dev, prod] = deux();
  dev.exec('ALTER TABLE galerie_image ADD COLUMN essai_dev TEXT');
  prod.exec('ALTER TABLE galerie_fichier ADD COLUMN essai_prod TEXT');
  ligne(dev, `illustration:${E(1)}`, { ...tag('i', 2), essai_dev: 'x' }, { fichier: 1 });
  assert.deepEqual(fusion(dev, prod).refusees, []);
  assert.equal(une(prod, `illustration:${E(1)}`).nom, 'i');
});

test('un flou posé sur le dev et un tag écrit en production sont gardés tous les deux', () => {
  const [dev, prod] = deux();
  ligne(dev, idP(A), { floutee: 1, moderee_le: T(5) });
  ligne(prod, idP(A), tag('prod', 3));
  miseAJour(dev, prod);
  assert.deepEqual(galerie(dev), galerie(prod));
  assert.deepEqual([une(prod, idP(A)).nom, une(prod, idP(A)).floutee], ['prod', 1]);
});

test('prétirés aux mêmes images et aux identifiants différents : le tag du dev se lit en production, la suppression totale de la production vide le prétiré du dev', () => {
  const [dev, prod] = deux();
  fiche(dev, 'du-dev', { image: A });
  fiche(prod, 'de-la-prod', { image: A });
  ligne(dev, idP(A), tag('dev', 3));
  miseAJour(dev, prod);
  assert.equal(une(prod, idP(A)).nom, 'dev');
  prod.prepare('UPDATE galerie_image SET supprimee_le = ?, moderee_le = ? WHERE id = ?').run(T(21), T(21), idP(A));
  prod.exec('DELETE FROM personnage_portrait');
  miseAJour(dev, prod, { jour: 22 });
  assert.deepEqual(portraits(dev), {});
});

test('suppression totale sur le dev : en production, le prétiré, le prétiré rangé à un joueur et la copie d’un joueur perdent l’image, la fiche détachée la garde', () => {
  const [dev, prod] = deux();
  fiche(dev, 'P'); fiche(prod, 'P', { image: A });
  fiche(prod, 'R', { nature: 'joueur', a: 'prod-9', image: A });
  fiche(prod, 'C', { nature: 'joueur', a: 'prod-9', image: A, cree: 3 });
  fiche(prod, 'X', { nature: 'detachee', image: A });
  ligne(dev, idP(A), trace(5));
  const { a } = miseAJour(dev, prod);
  assert.equal(a.portraits_retires, 3);
  assert.deepEqual(portraits(prod), { X: A });
  assert.deepEqual(portraits(dev), { X: A });
});

test('une image redéposée après la suppression reste en place aux mises à jour suivantes', () => {
  const [dev, prod] = deux();
  fiche(dev, 'P'); fiche(prod, 'P', { image: A });
  ligne(dev, idP(A), trace(5));
  miseAJour(dev, prod);
  portrait(prod, 'P', A);
  prod.prepare('UPDATE galerie_image SET supprimee_le = NULL, moderee_le = ? WHERE id = ?').run(T(21), idP(A)); // ce que fait tout dépôt (C2, 8)
  for (const jour of [22, 23]) {
    miseAJour(dev, prod, { jour });
    assert.deepEqual([portraits(prod), portraits(dev), une(dev, idP(A)).supprimee_le], [{ P: A }, { P: A }, null]);
  }
});

test('une suppression totale et un premier dépôt fait ensuite sur l’autre site, qui ne la connaissait pas : le plus récent des deux gestes l’emporte', () => {
  const illustration = `illustration:${E(1)}`;
  for (const [quoi, jour, garde] of [['après', 8, true], ['le même instant', 5, false], ['avant', 3, false]]) {
    const depot = { ...tag('neuf', jour), mise_en_ligne_le: T(jour) };
    // supprimée sur le dev, déposée en production ; et l'inverse, avec un fichier
    const [dev, prod] = deux();
    fiche(dev, 'P'); fiche(prod, 'P', { image: A });
    ligne(dev, idP(A), { ...trace(5), floutee: 1, mise_en_ligne_le: T(2) });
    ligne(prod, idP(A), { ...depot, mise_en_ligne_par: 'prod-9' });
    ligne(prod, illustration, { ...tag('vieux', 2), ...trace(5) });
    ligne(dev, illustration, { ...depot, mise_en_ligne_par: 'dev-9' }, { fichier: 7 });
    for (const suite of [20, 21]) {
      miseAJour(dev, prod, { jour: suite });
      assert.deepEqual(galerie(dev), galerie(prod), quoi);
      const portee = garde ? { P: A } : {};
      assert.deepEqual([portraits(dev), portraits(prod)], [portee, portee], quoi);
      // comme au service (C2, 8) : le dépôt lève la suppression et la date, le flou reste
      const { supprimee_le, moderee_le, floutee } = une(prod, idP(A));
      assert.deepEqual([supprimee_le, moderee_le, floutee], [garde ? null : T(5), T(garde ? 8 : 5), 1], quoi);
      assert.deepEqual([une(prod, illustration).supprimee_le === null, une(prod, illustration).fichier !== null], [garde, garde], quoi);
    }
    const avant = ecritures(prod) + ecritures(dev);
    fusion(dev, prod, { jour: 25 });
    fusion(prod, dev, { jour: 25 });
    assert.equal(ecritures(prod) + ecritures(dev), avant, 'relance sans effet');
  }
});

test('premier geste en échec : le portrait que la copie des fiches a remis sur le dev en repart au troisième', () => {
  const [dev, prod] = deux();
  fiche(dev, 'P'); fiche(prod, 'P', { image: A });
  ligne(dev, idP(A), trace(5));
  const r = miseAJour(dev, prod, { sansAller: true });
  assert.deepEqual([r.b.portraits_retires, portraits(dev), portraits(prod)], [1, {}, { P: A }]);
  miseAJour(dev, prod, { jour: 21 });
  assert.deepEqual([portraits(dev), portraits(prod)], [{}, {}]);
  assert.deepEqual(galerie(dev), galerie(prod));
});

test('200 paires de bases tirées au hasard (graine fixe) : chaque ligne est celle du tableau, mêmes galeries après les trois gestes (au dépôt près tant qu’un compte manque d’un côté), relance sans effet, aucun portrait ne part sans trace ni d’une fiche détachée', () => {
  let graine = 20261223n;
  const hasard = () => { graine = (graine * 1103515245n + 12345n) % 2147483648n; return Number(graine) / 2147483648; };
  const choix = (l) => l[Math.floor(hasard() * l.length)];
  const [dev, prod] = [base(), base()];
  const vus = { retires: 0, rates: 0, ajoutees: 0, effaces: 0, comptesAbsents: 0, tousLesComptes: 0, deposApresSuppression: 0 };
  const comptesDe = {};
  const images = [A, B, C];
  const auHasard = (db, site, id, source, empreinteDe) => {
    const genre = source === 'illustration' ? choix(['artiste', 'ia']) : choix(['artiste', 'ia', null]);
    const moderee = choix([null, 1, 2, 3]);
    const efface = moderee !== null && source !== 'site' && hasard() < 0.35;
    const depot = choix([null, 1, 2, 4]);
    ligne(db, id, {
      genre, nom: genre && choix(['a', 'b', null]), ...(source === 'illustration' ? { titre: choix(['t', 'u', null]) } : {}), ...(genre === 'ia' ? { proprietaire: choix(['x', 'y', null]) } : {}), modifiee_le: genre && T(choix([1, 2, 3])),
      moderee_le: moderee && T(moderee), floutee: moderee ? choix([0, 1]) : 0,
      retiree_le: moderee && source !== 'illustration' ? choix([null, T(2)]) : null, supprimee_le: efface ? T(Math.min(moderee, 2)) : null,
      mise_en_ligne_le: depot && T(depot), mise_en_ligne_par: depot ? choix([null, ...comptesDe[site]]) : null,
    }, { liens: genre ? choix([[], ['https://a.test/'], ['https://b.test/', 'https://a.test/']]) : [], fichier: source === 'illustration' && !efface ? empreinteDe : undefined });
  };
  for (let k = 0; k < 200; k += 1) {
    for (const [site, db] of [['dev', dev], ['prod', prod]]) {
      db.exec('DELETE FROM personnage; DELETE FROM galerie_image; DELETE FROM utilisateur; PRAGMA foreign_keys = OFF; DELETE FROM monstre_espece; PRAGMA foreign_keys = ON');
      const presents = hasard() < 0.6 ? ['1', '2'] : [choix(['1', '2'])];
      for (const x of presents) compte(db, `${site}-${x}`, x);
      comptesDe[site] = presents.map((x) => `${site}-${x}`);
    }
    const recues = ['F1', 'F2', 'F3', 'F4', 'F5'];
    recues.forEach((id, i) => {
      for (const [site, db] of [['dev', dev], ['prod', prod]]) {
        if (site === 'prod' && hasard() < 0.1) continue;
        const nature = choix(i < 2 ? ['pretire', 'pretire', 'joueur'] : ['joueur', 'joueur', 'detachee']);
        fiche(db, id, { nature, a: nature === 'joueur' ? choix(comptesDe[site]) : null, image: choix([null, A, A, B, C]), cree: i + 1 });
      }
    });
    if (hasard() < 0.5) fiche(dev, 'D1', { nature: 'joueur', a: comptesDe.dev[0], image: choix(images), cree: 9 });
    if (hasard() < 0.5) fiche(prod, 'N1', { nature: 'joueur', a: comptesDe.prod.at(-1), image: choix(images), cree: 9 });
    if (hasard() < 0.3) for (const db of [dev, prod]) auBestiaire(db, A);
    for (const [site, db] of [['dev', dev], ['prod', prod]]) {
      for (const { id } of db.prepare('SELECT id FROM personnage').all()) for (const image of [A, B]) if (hasard() < 0.3) auHasard(db, site, idF(id, image), 'fiche');
      for (const image of images) if (hasard() < 0.25) auHasard(db, site, idP(image), 'portrait');
      for (const n of [1, 2]) if (hasard() < 0.4) auHasard(db, site, `illustration:${E(n)}`, 'illustration', n);
      if (hasard() < 0.3) auHasard(db, site, 'site:logo', 'site');
    }
    const detachees = portraits(prod, "p.nature = 'detachee'");
    for (const d of galerie(dev)) {
      const p = une(prod, d.id);
      if (p && [[d, p], [p, d]].some(([efface, depose]) => efface.supprimee_le && !depose.supprimee_le && depose.mise_en_ligne_le > efface.moderee_le)) vus.deposApresSuppression += 1;
    }
    const avant = { prod: portraits(prod), seulDev: portraits(dev, "p.id = 'D1'") };
    const rate = hasard() < 0.15;
    let r = miseAJour(dev, prod, { recues, sansAller: rate, geste: verifiee });
    if (rate) r = miseAJour(dev, prod, { recues, jour: 21, geste: verifiee });
    for (const x of [r.a, r.b]) {
      assert.deepEqual(x.refusees, [], `monde ${k}`);
      vus.retires += x.portraits_retires;
      vus.ajoutees += x.ajoutees;
      vus.effaces += x.fichiers_effaces;
    }
    vus.rates += rate;
    const neeSurLeDev = (id) => id.startsWith('fiche:') && !r.ids.has(id.slice(6, -17));
    // un compte qui manque d'un côté : chaque site garde alors son dépôt (date et compte)
    const complets = [dev, prod].every((db) => db.prepare('SELECT count(*) AS n FROM utilisateur').get().n === 2);
    vus[complets ? 'tousLesComptes' : 'comptesAbsents'] += 1;
    const commun = (l) => (complets ? l : l.map(({ discord_id, mise_en_ligne_le, ...reste }) => reste));
    assert.deepEqual(commun(galerie(dev, neeSurLeDev)), commun(galerie(prod)), `monde ${k}`);
    // les fiches de la production ont le même portrait des deux côtés
    const surLeDev = portraits(dev);
    for (const id of r.ids) assert.equal(surLeDev[id], portraits(prod)[id], `monde ${k} ${id}`);
    assert.deepEqual(portraits(prod, "p.nature = 'detachee'"), detachees, `monde ${k}`);
    for (const [db, etat] of [[prod, avant.prod], [dev, avant.seulDev]]) {
      const apres = portraits(db);
      for (const [id, image] of Object.entries(etat)) {
        if (apres[id] === image) continue;
        assert.ok([idP(image), idF(id, image)].some((x) => une(db, x)?.supprimee_le), `monde ${k} : ${id} a perdu son image sans trace`);
      }
    }
    const fige = [galerie(dev), galerie(prod), portraits(dev), portraits(prod)];
    const s = miseAJour(dev, prod, { recues, jour: 25 });
    assert.deepEqual([galerie(dev), galerie(prod), portraits(dev), portraits(prod)], fige, `relance, monde ${k}`);
    assert.equal(s.a.inchangees + s.a.fiches_absentes, s.a.lues, `monde ${k}`);
    assert.equal(s.b.inchangees, s.b.lues, `monde ${k}`);
  }
  // le tirage passe bien par les cas qu'il doit éprouver
  for (const [nom, n] of Object.entries(vus)) assert.ok(n > 10, `${nom} : ${n}`);
});

test('R449, R479 : la suppression totale reçue retire aussi l’image d’une biographie et sa citation ; la copie des fiches qui la remet est rattrapée', () => {
  const [dev, prod] = deux();
  const ref = empreinte(A);
  const texte = `Avant\n\n![centre moyenne](image:${ref})\n\nAprès`;
  fiche(prod, 'f', { nature: 'joueur', a: 'prod-9' });
  fiche(prod, 'detachee', { nature: 'detachee' });
  for (const id of ['f', 'detachee']) {
    prod.prepare('UPDATE personnage SET biographie = ? WHERE id = ?').run(texte, id);
    prod.prepare('INSERT INTO personnage_biographie_image (personnage_id, empreinte, image) VALUES (?, ?, ?)').run(id, ref, A);
  }
  ligne(dev, idP(A), trace(5));
  const rapport = fusion(dev, prod);
  assert.equal(rapport.portraits_retires, 1);
  const etat = (id) => [prod.prepare('SELECT biographie FROM personnage WHERE id = ?').get(id).biographie, prod.prepare('SELECT count(*) AS n FROM personnage_biographie_image WHERE personnage_id = ?').get(id).n];
  assert.deepEqual(etat('f'), ['Avant\n\nAprès', 0]);
  assert.deepEqual(etat('detachee'), [texte, 1], 'une fiche détachée garde la sienne (R313)');
});
