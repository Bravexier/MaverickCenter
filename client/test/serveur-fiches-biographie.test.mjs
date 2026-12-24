// Plusieurs dieux choisis (R478) et biographie avec ses images (R479) par le service des fiches : enregistrement et relecture, réponses seules, format et
// limites (une biographie refusée ne bloque pas le reste), images déposées une par une (droits, octets, purge), copie d'un prétiré, envoi d'avant
// (`dieu_choisi_id`), reprise d'une base d'avant la migration 0196 par la base vivante et par la synchro des fiches. Aucune valeur de règle n'est figée.
//   node --test test/serveur-fiches-biographie.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { PAGE_D_AVANT } from '../serveur/fiches.mjs';
import { synchroniserLesFiches } from '../scripts/synchro-fiches-lib.mjs';
import { BIOGRAPHIE_MAX, IMAGES_EN_ATTENTE_MAX } from '../src/lib/biographie.mjs';
import { REPONSES_SEULES } from '../src/lib/dieux-seuls.mjs';
import { ficheVide, IMAGES_DE_LA_FICHE } from '../src/lib/fiche-format.mjs';
import { empreinte } from '../src/lib/portrait.mjs';
import { poserLAcces } from './aide-acces-d-essai.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const IMAGES = JSON.parse(readFileSync(new URL('./fixtures/portraits.json', import.meta.url), 'utf8'));
const REGLES = cheminDImport();
const JSON_ = { 'content-type': 'application/json' };
const ADRESSE = '/api/personnages/';
const lignes = (db, sql, ...v) => db.prepare(sql).all(...v).map((l) => ({ ...l }));
const DIEUX = (() => {
  const r = new DatabaseSync(REGLES, { readOnly: true });
  try {
    return r.prepare('SELECT id FROM dieu ORDER BY id').all().map((d) => d.id).filter((id) => !REPONSES_SEULES.includes(id));
  } finally {
    r.close();
  }
})();
const [A, B, C] = DIEUX;
const liste = (...ids) => ids.map((dieu_id, i) => ({ dieu_id, rang: i + 1 }));
const citer = (image) => `![centre moyenne](image:${empreinte(image)})`;
/** Des images PNG distinctes : la même, suivie d'octets sans effet sur son en-tête. */
const variante = (n) => `data:image/png;base64,${Buffer.concat([Buffer.from(IMAGES.png.split(',')[1], 'base64'), Buffer.from(`essai-${n}`)]).toString('base64')}`;

function monde(t) {
  const dossier = dossierTemporaire('fiches-biographie', { t });
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier: join(dossier, 'db') });
  const db = ouvrirBaseVivante(chemin);
  t.after(() => db.close());
  const a = poserLAcces({ prefixe: 'fiches-biographie', edition: false });
  for (const [id, nom, niveau] of [['u-createur', 'Créatrice', 'createur'], ['u-a', 'Alice', 'joueur'], ['u-b', 'Bob', 'joueur']]) poserUnCompte(db, id, nom, undefined, { niveau });
  const service = { edition: false, base: () => db, etat: () => ({ service: 'essai' }), dossier, acces: a.acces, connexion: a.connexion };
  const session = (niveau, u) => ({ cookie: a.session(niveau, { u }).cookie });
  const qui = { rien: {}, a: session('joueur', 'u-a'), b: session('joueur', 'u-b'), createur: session('createur', 'u-createur') };
  const appel = (methode, chemin_, { de = 'a', corps } = {}) => traiter({ methode, chemin: chemin_, entetes: { ...JSON_, ...qui[de] }, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  const creer = (champs = {}, { de = 'a', nature = true } = {}) => {
    const r = appel('POST', nature ? `${ADRESSE}?nature=joueur` : ADRESSE, { de, corps: { ...ficheVide('Essai'), ...champs } });
    assert.equal(r.statut, 201, JSON.stringify(r.corps));
    return r.corps;
  };
  const modifier = (fiche, champs, de = 'a') => appel('PUT', `${ADRESSE}${fiche.id}/`, { de, corps: { version: fiche.version, ...champs } });
  const deposer = (id, image, de = 'a', tag = { genre: 'ia' }) => appel('PUT', `${ADRESSE}${id}/biographie/`, { de, corps: { image, tag } });
  const voir = (id, image, de = 'a') => appel('GET', `${ADRESSE}${id}/biographie/${empreinte(image)}/`, { de });
  const images = (id) => lignes(db, 'SELECT empreinte FROM personnage_biographie_image WHERE personnage_id = ? ORDER BY empreinte', id).map((l) => l.empreinte);
  return { db, appel, creer, modifier, deposer, voir, images, dossier };
}

test('R478 : plusieurs dieux enregistrés dans l’ordre choisi, relus, listés ; retirés par une liste vide', (t) => {
  const m = monde(t);
  const { personnage: p } = m.creer({ dieux: liste(C, A, B) });
  assert.deepEqual(p.dieux, liste(C, A, B));
  assert.ok(!('dieu_choisi_id' in p));
  const [dansLaListe] = m.appel('GET', ADRESSE).corps.personnages.filter((f) => f.id === p.id);
  assert.deepEqual(dansLaListe.dieux.map((d) => d.dieu_id), [C, A, B]);
  assert.ok(dansLaListe.dieux.every((d) => d.nom));
  assert.deepEqual(m.modifier(p, { dieux: [] }).corps.personnage.dieux, []);
});

test('R478 : une réponse seule ne se mêle à rien, un doublon est refusé ; rien n’est écrit', (t) => {
  const m = monde(t);
  const { personnage: p } = m.creer({ dieux: liste(A) });
  for (const seule of REPONSES_SEULES) {
    const r = m.modifier(p, { dieux: liste(A, seule) });
    assert.equal(r.statut, 400, seule);
    assert.ok(r.corps.problemes.some((x) => /reste seul/.test(x)), JSON.stringify(r.corps));
  }
  assert.equal(m.modifier(p, { dieux: liste(A, A) }).statut, 400);
  assert.deepEqual(m.appel('GET', `${ADRESSE}${p.id}/`).corps.personnage, p);
  assert.deepEqual(m.modifier(p, { dieux: liste(REPONSES_SEULES[0]) }).corps.personnage.dieux, liste(REPONSES_SEULES[0]));
});

test('envoi d’avant (`dieu_choisi_id`) : converti au rang 1 ; en désaccord avec la liste : 409, rien n’est écrit', (t) => {
  const m = monde(t);
  const { personnage: p } = m.creer({ dieux: undefined, dieu_choisi_id: A });
  assert.deepEqual(p.dieux, liste(A));
  const r = m.modifier(p, { dieux: liste(A), dieu_choisi_id: B });
  assert.deepEqual([r.statut, r.corps.erreur], [409, PAGE_D_AVANT]);
  const q = m.modifier(p, { dieux: [], dieu_choisi_id: B }).corps.personnage;
  assert.deepEqual(q.dieux, liste(B));
  assert.deepEqual(m.modifier(q, { dieu_choisi_id: null }).corps.personnage.dieux, []);
});

test('R479 : biographie enregistrée et relue ; refusée (trop longue, HTML, image absente), la précédente reste et le reste s’enregistre', (t) => {
  const m = monde(t);
  let { personnage: p } = m.creer({ biographie: '# Enfance\r\n\r\nNé **sous** la pluie.' });
  assert.equal(p.biographie, '# Enfance\n\nNé **sous** la pluie.');
  const avant = p.biographie;
  for (const [biographie, motif] of [['a'.repeat(BIOGRAPHIE_MAX + 1), /au plus/], ['<img src=x onerror=1>', /HTML/], ['![x](https://exemple.fr/i.png)', /extérieure/], [citer(IMAGES.png), /pas déposée/], [7, /texte/]]) {
    const r = m.modifier(p, { nom: `Nom ${String(motif)}`, biographie });
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    assert.ok(r.corps.biographie_refusee.problemes.some((x) => motif.test(x)), JSON.stringify(r.corps.biographie_refusee));
    p = r.corps.personnage;
    assert.deepEqual([p.biographie, p.nom], [avant, `Nom ${String(motif)}`]);
  }
  // absente : elle ne change pas ; vide : effacée
  p = m.modifier(p, { nom: 'Sans biographie envoyée' }).corps.personnage;
  assert.equal(p.biographie, avant);
  const r = m.modifier(p, { biographie: '  ' });
  assert.deepEqual([r.corps.personnage.biographie, r.corps.biographie_refusee], [null, undefined]);
  // à la création, refusée : la fiche est créée sans elle
  const neuve = m.creer({ biographie: '<b>x</b>' });
  assert.deepEqual([neuve.personnage.biographie, Boolean(neuve.biographie_refusee)], [null, true]);
});

test('R479 : dépôt idempotent, octets servis, version inchangée ; les images non citées partent à chaque enregistrement', (t) => {
  const m = monde(t);
  let { personnage: p } = m.creer();
  const premier = m.deposer(p.id, IMAGES.png);
  assert.deepEqual([premier.statut, premier.corps.empreinte], [201, empreinte(IMAGES.png)]);
  assert.equal(m.deposer(p.id, IMAGES.png).statut, 200);
  assert.equal(m.deposer(p.id, IMAGES.webp).statut, 201);
  assert.equal(m.appel('GET', `${ADRESSE}${p.id}/`).corps.personnage.version, p.version);
  const vue = m.voir(p.id, IMAGES.png);
  assert.deepEqual([vue.statut, vue.entetes['Content-Type']], [200, 'image/png']);
  assert.deepEqual(Buffer.from(vue.brut), Buffer.from(IMAGES.png.split(',')[1], 'base64'));
  p = m.modifier(p, { biographie: citer(IMAGES.png) }).corps.personnage;
  assert.deepEqual(m.images(p.id), [empreinte(IMAGES.png)], 'la non citée est partie');
  // enregistrement sans biographie : l'image en attente part, la citée reste
  m.deposer(p.id, IMAGES.webp);
  p = m.modifier(p, { nom: 'Autre' }).corps.personnage;
  assert.deepEqual(m.images(p.id), [empreinte(IMAGES.png)]);
  // biographie refusée : même purge, la précédente et son image restent
  m.deposer(p.id, IMAGES.webp);
  p = m.modifier(p, { biographie: `${citer(IMAGES.webp)}\n\n<br>` }).corps.personnage;
  assert.deepEqual([m.images(p.id), p.biographie], [[empreinte(IMAGES.png)], citer(IMAGES.png)]);
  // retirée du texte : sa ligne est effacée ; la fiche supprimée les emporte
  p = m.modifier(p, { biographie: 'plus d’image' }).corps.personnage;
  assert.deepEqual(m.images(p.id), []);
  m.deposer(p.id, IMAGES.png);
  assert.equal(m.appel('DELETE', `${ADRESSE}${p.id}/`, { corps: { version: p.version } }).statut, 200);
  assert.deepEqual(m.images(p.id), []);
});

test('R479 : images refusées (type, poids, octets), et au plus 8 déposées', (t) => {
  const m = monde(t);
  const { personnage: p } = m.creer();
  const png = IMAGES.png.split(',')[1];
  for (const [image, motif] of [
    ['https://exemple.fr/i.png', /WebP, JPEG ou PNG/], ['data:image/svg+xml;base64,PHN2Zy8+', /WebP, JPEG ou PNG/], [`data:image/webp;base64,${png}`, /illisible/],
    ['data:image/png;base64,AAAA', /illisible/], [`data:image/png;base64,${'A'.repeat(300_000)}`, /trop lourde/], [null, /attendue/],
  ]) {
    const r = m.deposer(p.id, image);
    assert.equal(r.statut, 400, String(image).slice(0, 40));
    assert.match(r.corps.erreur, motif);
  }
  for (let i = 0; i < IMAGES_EN_ATTENTE_MAX; i += 1) assert.equal(m.deposer(p.id, variante(i)).statut, 201, String(i));
  assert.equal(m.deposer(p.id, variante(99)).statut, 409);
  assert.equal(m.deposer(p.id, variante(0)).statut, 200, 'une image déjà là ne compte pas deux fois');
});

test('R451, R479 : droits sur les images d’une fiche privée, ouverte à tous, d’un prétiré', (t) => {
  const m = monde(t);
  const { personnage: p } = m.creer();
  m.deposer(p.id, IMAGES.png);
  for (const de of ['b', 'rien']) {
    assert.equal(m.voir(p.id, IMAGES.png, de).statut, 404, de);
    assert.equal(m.deposer(p.id, IMAGES.webp, de).statut, 404, de);
  }
  assert.equal(m.voir(p.id, IMAGES.png, 'createur').statut, 200);
  assert.equal(m.deposer(p.id, IMAGES.webp, 'createur').statut, 403, 'le Créateur voit sans écrire (R351)');
  assert.equal(m.appel('PUT', `${ADRESSE}${p.id}/visibilite/`, { corps: { visibilite: 'tous' } }).statut, 200);
  assert.equal(m.voir(p.id, IMAGES.png, 'b').statut, 200);
  assert.equal(m.deposer(p.id, IMAGES.webp, 'b').statut, 403);

  const { personnage: pretire } = m.creer({}, { de: 'createur', nature: false });
  assert.equal(m.deposer(pretire.id, IMAGES.png, 'a').statut, 403);
  assert.equal(m.deposer(pretire.id, IMAGES.png, 'createur').statut, 201);
  assert.equal(m.voir(pretire.id, IMAGES.png, 'rien').statut, 200);
});

test('la copie d’un prétiré emporte dieux, biographie et images', (t) => {
  const m = monde(t);
  const { personnage: cree } = m.creer({ dieux: liste(B, A) }, { de: 'createur', nature: false });
  m.deposer(cree.id, IMAGES.png, 'createur');
  const p = m.modifier(cree, { biographie: citer(IMAGES.png) }, 'createur').corps.personnage;
  const r = m.appel('POST', `${ADRESSE}${p.id}/copie/`);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const copie = m.appel('GET', `${ADRESSE}${r.corps.id}/`).corps.personnage;
  assert.deepEqual([copie.dieux, copie.biographie], [p.dieux, p.biographie]);
  assert.deepEqual(m.images(copie.id), [empreinte(IMAGES.png)]);
  assert.equal(m.voir(copie.id, IMAGES.png).statut, 200);
  assert.ok(IMAGES_DE_LA_FICHE.includes('personnage_biographie_image'));
});

/** Remet une base vivante d'aujourd'hui dans la forme de la version 195 : `dieu_choisi_id`, ni biographie, ni tables de la migration 0196. */
function enBaseDAvant0196(chemin) {
  const db = new DatabaseSync(chemin);
  db.exec(`PRAGMA foreign_keys = OFF; PRAGMA writable_schema = ON;`);
  db.prepare("UPDATE sqlite_master SET sql = replace(sql, ?, '') WHERE name = 'personnage'")
    .run(/,\s*(--[^\n]*\n\s*)*biographie\s+TEXT CONSTRAINT[^\n]*/.exec(db.prepare("SELECT sql FROM sqlite_master WHERE name = 'personnage'").get().sql)?.[0].replace(/,$/, '') ?? '\u0000');
  db.close();
  const suite = new DatabaseSync(chemin);
  suite.exec(`PRAGMA foreign_keys = OFF;
    ALTER TABLE personnage ADD COLUMN dieu_choisi_id TEXT REFERENCES dieu(id);
    UPDATE personnage SET dieu_choisi_id = (SELECT dieu_id FROM personnage_dieu d WHERE d.personnage_id = personnage.id AND d.rang = 1);
    DROP TABLE personnage_dieu; DROP TABLE personnage_biographie_image; PRAGMA user_version = 195;`);
  suite.close();
}

test('reprise d’une base d’avant la migration 0196 par la base vivante : aucune fiche ne perd son dieu, « rien choisi » reste vide', (t) => {
  const dossier = dossierTemporaire('fiches-0196-reprise', { t });
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier: join(dossier, 'e') });
  const base = ouvrirBaseVivante(chemin);
  const m = monde(t);
  const fiches = [[A], [REPONSES_SEULES[0]], []].map((ids) => m.creer({ dieux: liste(...ids) }, { de: 'createur', nature: false }).personnage);
  base.close();
  // les mêmes fiches, dans la base à reconstruire
  m.db.exec(`VACUUM INTO '${join(dossier, 'copie.db').replaceAll("'", "''")}'`);
  const copie = new DatabaseSync(chemin);
  copie.exec(`PRAGMA foreign_keys = OFF; ATTACH '${join(dossier, 'copie.db').replaceAll("'", "''")}' AS source;
    INSERT INTO personnage SELECT * FROM source.personnage; INSERT INTO personnage_dieu SELECT * FROM source.personnage_dieu;`);
  copie.close();
  enBaseDAvant0196(chemin);
  const regles = join(dossier, 'regles.db');
  const source = new DatabaseSync(REGLES, { readOnly: true });
  source.exec(`VACUUM INTO '${regles.replaceAll("'", "''")}'`);
  source.close();
  const modif = new DatabaseSync(regles);
  modif.exec("UPDATE race SET nom = nom || ' (suite)' WHERE id = (SELECT id FROM race ORDER BY id LIMIT 1)");
  modif.close();
  assert.equal(preparerBaseVivante({ regles, dossier: join(dossier, 'e') }).refaite, true);
  const apres = ouvrirBaseVivante(chemin);
  try {
    for (const f of fiches) assert.deepEqual(lignes(apres, 'SELECT dieu_id, rang FROM personnage_dieu WHERE personnage_id = ?', f.id), f.dieux, JSON.stringify(f.dieux));
    assert.equal(lignes(apres, 'PRAGMA foreign_key_check').length, 0);
  } finally {
    apres.close();
  }
});

test('synchro des fiches (R405) : une production d’avant la migration 0196 donne son dieu au dev, qui garde sa biographie et ses images', (t) => {
  const dossier = dossierTemporaire('fiches-0196-synchro', { t });
  const { chemin: cProd } = preparerBaseVivante({ regles: REGLES, dossier: join(dossier, 'prod') });
  const { chemin: cDev } = preparerBaseVivante({ regles: REGLES, dossier: join(dossier, 'dev') });
  const prod = ouvrirBaseVivante(cProd);
  const m = monde(t);
  const p = m.creer({ dieux: liste(A) }, { de: 'createur', nature: false }).personnage;
  prod.exec(`ATTACH '${join(m.dossier, 'db', 'vivante.db').replaceAll("'", "''")}' AS source;
    INSERT INTO personnage SELECT * FROM source.personnage; INSERT INTO personnage_dieu SELECT * FROM source.personnage_dieu;`);
  prod.close();
  const trace = join(dossier, 'trace.json');
  const synchro = () => synchroniserLesFiches({ prod: cProd, dev: cDev, trace, maintenant: new Date('2026-12-24T10:00:00Z') });
  synchro();
  const dev = ouvrirBaseVivante(cDev);
  dev.prepare('UPDATE personnage SET biographie = ? WHERE id = ?').run(citer(IMAGES.png), p.id);
  dev.prepare('INSERT INTO personnage_biographie_image (personnage_id, empreinte, image) VALUES (?, ?, ?)').run(p.id, empreinte(IMAGES.png), IMAGES.png);
  dev.close();
  enBaseDAvant0196(cProd);
  const rapport = synchro();
  assert.deepEqual([rapport.non_copiees, rapport.colonnes_ignorees], [[], {}]);
  const apres = ouvrirBaseVivante(cDev);
  try {
    assert.deepEqual(lignes(apres, 'SELECT dieu_id, rang FROM personnage_dieu WHERE personnage_id = ?', p.id), liste(A));
    assert.equal(apres.prepare('SELECT biographie FROM personnage WHERE id = ?').get(p.id).biographie, citer(IMAGES.png));
    assert.equal(lignes(apres, 'SELECT count(*) AS n FROM personnage_biographie_image')[0].n, 1);
  } finally {
    apres.close();
  }
});
