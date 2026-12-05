// Le chemin « paquet » du workflow de mise à jour (lot 8 ; lot 12 : le dépôt ne porte plus le contenu ; docs/serveur.md, « Mise à jour ») : scripts/mise-a-jour-paquet.mjs
// recontrôle un paquet de la base source (serveur/paquet.mjs) — lot et mode attendus, structure de data/schema.sql, version de la note, aucune ligne propre au site,
// contrôles du contenu — et n'écrit rien ; puis scripts/mise-a-jour-github.mjs le prend en charge sur un petit dépôt git (preparer, controles, livrer à blanc) :
// mode du paquet et entrée « essai » d'accord, le commit ne porte que l'identité du lot (data/paquet.json).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, describe, test } from 'node:test';
import { controlerLePaquet, ErreurPaquet } from '../scripts/mise-a-jour-paquet.mjs';
import {
  ARTEFACT, ARTEFACT_PAQUET, controler, enveloppeGit, estUnPaquet, FICHIER_D_IDENTITE, FORMAT_PAQUET as FORMAT_DU_SCRIPT, fusionDansDev, gitLocal, livraisonVersMaster,
  MODES_DU_PAQUET as MODES_DU_SCRIPT, preparer, ENTETE_SQLITE as ENTETE_DU_SCRIPT,
} from '../scripts/mise-a-jour-github.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { ENTETE_SQLITE, fabriquerPaquet, FORMAT_PAQUET, MODES_DU_PAQUET } from '../serveur/paquet.mjs';
import { baseDeDepart } from './aide-base-de-depart.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { versionLibre } from './aide-mise-a-jour.mjs';
import { sqlDUnCompte } from './aide-compte-d-essai.mjs';

const racine = dossierTemporaire('mise-a-jour-paquet');
// La base de départ est le contenu fourni (MAVERICK_CONTENU, aide-base-de-depart.mjs) : la source du paquet et la « production » dont il part
const regles = baseDeDepart(join(racine, 'regles.db'), { deriver: true });
const { chemin } = preparerBaseVivante({ regles, dossier: join(racine, 'db') });
const db = ouvrirBaseVivante(chemin);
after(() => db.close());

// une modification en attente dans la base source : le bonus d'un métier (le contenu changé, le journal qui le dit)
const LOT_DU_SITE = '21111111-2222-4333-8444-555555555555';
const metier = db.prepare('SELECT id, bonus_brut FROM metier ORDER BY id LIMIT 1').get();
const nouveauBonus = `${metier.bonus_brut} (zqx)`;
db.prepare('UPDATE metier SET bonus_brut = ? WHERE id = ?').run(nouveauBonus, metier.id);
db.prepare("INSERT INTO modification_lot (id, fait_le, page_id, resume, nature) VALUES (?, '2026-11-14T10:00:00Z', ?, 'Métier : bonus', 'saisie')").run(LOT_DU_SITE, metier.id);
db.prepare("INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, 1, 'metier', ?, 'modifier', ?, ?, 'en_attente')")
  .run(LOT_DU_SITE, JSON.stringify({ id: metier.id }), JSON.stringify({ bonus_brut: metier.bonus_brut }), JSON.stringify({ bonus_brut: nouveauBonus }));

const CIBLE = versionLibre(db);
const LOT = '3f8fad5b-d9cb-469f-a165-70867728950e';
const paquets = dossierTemporaire('paquets', { dans: racine });
const PAQUET = join(paquets, 'mise-a-jour.db');
fabriquerPaquet({ source: chemin, destination: PAQUET, production: regles, id: LOT, mode: 'mise-a-jour', version: CIBLE, depuis: null, date: '2026-11-15', texte: 'Texte' });
/** Une copie du paquet que `changer(db)` modifie (un paquet falsifié, comme un site de dev compromis le ferait). */
const paquetChange = (source, changer) => {
  const f = join(dossierTemporaire('falsifie', { dans: racine }), 'paquet.db');
  copyFileSync(source, f);
  const p = new DatabaseSync(f);
  try {
    p.exec('PRAGMA foreign_keys = OFF');
    changer(p);
  } finally {
    p.close();
  }
  return f;
};
const refuse = (code, fn) => assert.throws(fn, (e) => e instanceof ErreurPaquet && e.code === code, `code ${code} attendu`);

test('les constantes que le workflow recopie (il n\'importe que node:) sont celles du service', () => {
  assert.deepEqual([FORMAT_DU_SCRIPT, MODES_DU_SCRIPT, ENTETE_DU_SCRIPT], [FORMAT_PAQUET, MODES_DU_PAQUET, ENTETE_SQLITE]);
  assert.equal(estUnPaquet(readFileSync(PAQUET)), true);
  assert.equal(estUnPaquet(Buffer.from('{"format":"maverick-mise-a-jour/1"}')), false);
});

test('mise à jour : le paquet est recontrôlé, la note en Markdown ; rien n\'est écrit dans le dépôt', () => {
  const r = controlerLePaquet(PAQUET, { lot: LOT, mode: 'mise-a-jour', version: CIBLE });
  assert.deepEqual([r.version, r.mode, r.traces], [CIBLE, 'mise-a-jour', 1]);
  assert.match(r.markdown, new RegExp(`^## Version ${CIBLE.replace('.', '\\.')}`));
  // la version de la note doit être celle que donnent dev et master
  refuse(6, () => controlerLePaquet(PAQUET, { lot: LOT, mode: 'mise-a-jour', version: '99.9' }));
  // le lot et le mode sont ceux de l'entrée du workflow
  refuse(2, () => controlerLePaquet(PAQUET, { lot: '6f8fad5b-d9cb-469f-a165-70867728950e', mode: 'mise-a-jour', version: CIBLE }));
  refuse(2, () => controlerLePaquet(PAQUET, { lot: LOT, mode: 'simulation', version: CIBLE }));
  refuse(2, () => controlerLePaquet(PAQUET, { lot: LOT, mode: 'copie', version: CIBLE }));
});

test('recontrôles : lignes propres au site, contenu rompu, autre structure — refusés', () => {
  const attendu = { lot: LOT, mode: 'mise-a-jour', version: CIBLE };
  // une fiche (garde-fou 9)
  refuse(2, () => controlerLePaquet(paquetChange(PAQUET, (p) => p.exec(sqlDUnCompte('zqx', 'Zqx', '2026-11-15T00:00:00Z'))), attendu));
  // une clé étrangère rompue : refusée par les contrôles du contenu
  refuse(3, () => controlerLePaquet(paquetChange(PAQUET, (p) => p.exec('DELETE FROM classe WHERE id = (SELECT classe_id FROM capacite LIMIT 1)')), attendu));
  // une autre structure que data/schema.sql
  refuse(5, () => controlerLePaquet(paquetChange(PAQUET, (p) => p.exec(`PRAGMA user_version = ${p.prepare('PRAGMA user_version').get().user_version + 1}`)), attendu));
});

describe('le workflow avec un paquet (dépôts git temporaires)', () => {
  const avecGit = spawnSync('git', ['--version']).status === 0;
  const passer = { skip: !avecGit && 'git indisponible' };
  const DEPOT = 'Bravexier/MaverickCenter';
  const RUN = `https://github.com/${DEPOT}/actions/runs/456`;
  const DEBUT = new Date('2026-11-15T12:30:00Z');
  const adresse = (lot) => `https://dev.maverick-jdr.com/api/mise-a-jour/lots/${lot}/`;
  const empreinte = (octets) => createHash('sha256').update(octets).digest('hex');
  const configurer = (g) => {
    g(['config', 'user.name', 'test']);
    g(['config', 'user.email', 'test@example.com']);
    g(['config', 'commit.gpgsign', 'false']);
  };
  /** Un dépôt « distant » nu (dev et master) et ses clones : la machine du job preparer, celle du job livrer. */
  const distant = () => {
    const dir = dossierTemporaire('distant', { dans: racine });
    const origine = join(dir, 'origine.git');
    enveloppeGit(gitLocal(dir))(['init', '--quiet', '--bare', '-b', 'dev', origine]);
    const cloner = (nom) => {
      enveloppeGit(gitLocal(dir))(['clone', '--quiet', '-c', 'core.autocrlf=false', origine, nom]); // les octets du commit, y compris sur un poste Windows
      const d = join(dir, nom);
      const g = enveloppeGit(gitLocal(d));
      configurer(g);
      return { d, g };
    };
    const amorce = cloner('amorce');
    mkdirSync(join(amorce.d, 'data'), { recursive: true });
    writeFileSync(join(amorce.d, FICHIER_D_IDENTITE), '{}\n'); // l'identité du lot précédent
    amorce.g(['add', '-A']);
    amorce.g(['commit', '--quiet', '-m', 'départ']);
    amorce.g(['push', '--quiet', 'origin', 'HEAD:refs/heads/dev', 'HEAD:refs/heads/master']);
    return { origine, cloner };
  };
  const servir = (lot, octets, api = []) => async (url, init = {}) => {
    if (url === adresse(lot)) return { status: 200, arrayBuffer: async () => new Uint8Array(octets).buffer };
    api.push({ url, methode: init.method ?? 'GET' });
    return { status: 200, text: async () => '[]', json: async () => [] };
  };
  /** Le script du paquet : le vrai recontrôle (controlerLePaquet), son résumé écrit où le job le lit. */
  const executerPaquet = (appels = []) => (commande, args) => {
    appels.push(args.join(' '));
    if (args.some((a) => a.endsWith('mise-a-jour-paquet.mjs'))) {
      const resume = controlerLePaquet(args[args.indexOf('--paquet') + 1], { lot: args[args.indexOf('--lot') + 1], mode: args[args.indexOf('--mode') + 1], version: CIBLE });
      writeFileSync(args[args.indexOf('--resume') + 1], JSON.stringify(resume));
    }
    return { code: 0 };
  };

  test('mise à jour (simulation) : preparer recontrôle le paquet par son script, livrer revérifie l\'artefact et l\'identité du lot, rien n\'est poussé', passer, async () => {
    const SIMU = '5f8fad5b-d9cb-469f-a165-70867728950e';
    const fichier = join(paquets, 'simulation.db');
    fabriquerPaquet({ source: chemin, destination: fichier, production: regles, id: SIMU, mode: 'simulation', version: CIBLE, date: '2026-11-15' });
    const octets = readFileSync(fichier);
    const { origine, cloner } = distant();
    const prep = cloner('preparer');
    const artefact = dossierTemporaire('artefact', { dans: racine });
    const appels = [];
    const api = [];
    const entrees = { lot: SIMU, empreinte: empreinte(octets), adresse: adresse(SIMU), essai: true, depot: DEPOT, run: RUN, artefact, debut: DEBUT };
    const p = await preparer({ ...entrees, racine: prep.d, temp: dossierTemporaire('run', { dans: racine }) },
      { fetch: servir(SIMU, octets, api), git: gitLocal(prep.d), executer: executerPaquet(appels) });
    assert.deepEqual([p.etat, p.paquet, p.version], ['pret', true, CIBLE]);
    assert.deepEqual(p.fichiers, [FICHIER_D_IDENTITE], 'le dépôt ne porte que l\'identité du lot');
    assert.ok(appels.some((a) => a.includes('mise-a-jour-paquet.mjs') && a.includes('--mode simulation') && a.includes(`--lot ${SIMU}`)), 'le script du paquet, pas le rejeu');
    assert.deepEqual([ARTEFACT_PAQUET, ARTEFACT.commit, ARTEFACT.preparation].map((f) => existsSync(join(artefact, f))), [true, true, true]);
    assert.match(prep.g(['log', '-1', '--format=%B']).sortie, new RegExp(`^Lot : ${SIMU}$`, 'm'));

    // une partie des contrôles, sur sa machine : le paquet de l'artefact relu, son commit remis sur la base
    const ctrl = cloner('controles');
    const controle = await controler({ ...entrees, partie: '1/8', commitPrepare: p.commit, racine: ctrl.d, temp: dossierTemporaire('run', { dans: racine }) },
      { git: gitLocal(ctrl.d), executer: () => ({ code: 0 }) });
    assert.deepEqual([controle.etat, controle.commit], ['controle', p.commit]);

    const livr = cloner('livrer');
    const avant = enveloppeGit(gitLocal(origine))(['for-each-ref', '--format=%(refname) %(objectname)']).sortie;
    const outils = { fetch: servir(SIMU, octets, api), git: gitLocal(livr.d, { jeton: 'pat', jetonLecture: 'lecture' }), attendre: async () => {}, journal: () => {} };
    const r = await fusionDansDev({ ...entrees, commitPrepare: p.commit, jeton: 'pat', jetonLecture: 'lecture' }, outils);
    assert.deepEqual([r.etat, r.version, r.fichiers], ['essai', CIBLE, p.fichiers]);
    assert.equal((await livraisonVersMaster({ ...entrees, jeton: 'pat', jetonLecture: 'lecture' }, outils)).etat, 'essai');
    assert.equal(enveloppeGit(gitLocal(origine))(['for-each-ref', '--format=%(refname) %(objectname)']).sortie, avant, 'le distant n\'a pas changé');
    assert.ok(api.every((a) => a.methode === 'GET'));
    // le mode du paquet et l'entrée « essai » doivent s'accorder (un paquet de simulation lancé en vrai : refusé avant tout)
    await assert.rejects(preparer({ ...entrees, essai: false, racine: prep.d, temp: dossierTemporaire('run', { dans: racine }) },
      { fetch: servir(SIMU, octets), git: gitLocal(prep.d), executer: () => ({ code: 0 }) }), (e) => e.etape === 'entrees');
  });
});
