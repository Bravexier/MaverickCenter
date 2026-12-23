// L'identité du lot (lot 11, PR 4 ; lot 12 : toujours écrite, le dépôt ne porte plus de contenu ; docs/serveur.md, « Mise à jour ») : le commit d'une mise à jour
// porte data/paquet.json (lot, version, empreinte du paquet, structure, commit du code, date : aucun contenu) et rien d'autre, et le code désigne son paquet. Contre
// un vrai git (dépôts temporaires) et des commandes simulées.
//   node --test test/mise-a-jour-identite.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { FICHIER_D_IDENTITE as FICHIER_DU_KIT, FORMAT_D_IDENTITE as FORMAT_DU_KIT } from '../../deploy/installateur/kit.mjs';
import {
  FICHIER_D_IDENTITE, FORMAT_D_IDENTITE, FORMAT_PAQUET, appliquerSurDev, creerBundle, enveloppeGit, gitLocal, horodatage,
  identiteDuPaquet, importerCommit, lirePaquet, preparer, texteDeLIdentite, verifierCommit, verifierIdentite, verifierPreparation,
} from '../scripts/mise-a-jour-github.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const LOT = '0f8fad5b-d9cb-469f-a165-70867728950e';
const DEPOT = 'Bravexier/MaverickCenter';
const ADRESSE = `https://dev.maverick-jdr.com/api/mise-a-jour/lots/${LOT}/`;
const RUN = `https://github.com/${DEPOT}/actions/runs/123`;
const DEBUT = new Date('2026-10-11T12:30:00Z');
const COMMIT_DU_CODE = 'c'.repeat(40);
const racine = dossierTemporaire('mise-a-jour-identite');
let n = 0;
const dossier = (prefixe) => dossierTemporaire(`${prefixe}-${(n += 1)}`, { dans: racine });
const empreinte = (octets) => createHash('sha256').update(octets).digest('hex');

/** Un paquet minimal : la seule vue que lirePaquet lit (paquet_meta, ici une table). `meta` surcharge les valeurs. */
function paquetDEssai(meta = {}) {
  const chemin = join(dossier('paquet'), 'paquet.db');
  const v = {
    format: FORMAT_PAQUET, id: LOT, mode: 'mise-a-jour', version: '0.2', majeure: 0, tables_de_contenu: JSON.stringify(['metier']), schema: 12,
    fabrique_le: '2026-10-11T12:00:00.000Z', commit_du_code: COMMIT_DU_CODE, ...meta,
  };
  const db = new DatabaseSync(chemin);
  db.exec('CREATE TABLE paquet_meta (format TEXT, id TEXT, mode TEXT, version TEXT, majeure INTEGER, tables_de_contenu TEXT, schema INTEGER, fabrique_le TEXT, commit_du_code TEXT)');
  db.prepare('INSERT INTO paquet_meta VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(v.format, v.id, v.mode, v.version, v.majeure, v.tables_de_contenu, v.schema, v.fabrique_le, v.commit_du_code);
  db.close();
  const octets = readFileSync(chemin);
  return { chemin, octets, empreinte: empreinte(octets), donnees: lirePaquet(octets, chemin, { empreinte: empreinte(octets), lot: LOT }) };
}

describe('l’identité du paquet (pure)', () => {
  test('lirePaquet donne la fiche ; le format et le nom du fichier sont ceux du kit', () => {
    const p = paquetDEssai();
    assert.deepEqual(p.donnees.fiche, { schema: 12, fabrique_le: '2026-10-11T12:00:00.000Z', commit_du_code: COMMIT_DU_CODE });
    assert.equal(FICHIER_D_IDENTITE, FICHIER_DU_KIT, 'copie de kit.mjs');
    assert.equal(FORMAT_D_IDENTITE, FORMAT_DU_KIT, 'copie de kit.mjs');
    assert.equal(FICHIER_D_IDENTITE, 'data/paquet.json');
  });

  test('l’identité : lot, version, empreinte, structure, commit du code, date ; texte stable, LF final, aucun contenu', () => {
    const p = paquetDEssai();
    const identite = identiteDuPaquet(p.donnees, p.empreinte);
    assert.deepEqual(identite, { format: FORMAT_D_IDENTITE, lot: LOT, version: '0.2', empreinte: p.empreinte, structure: 12, commit_du_code: COMMIT_DU_CODE, fabrique_le: '2026-10-11T12:00:00.000Z' });
    assert.deepEqual(Object.keys(identite), ['format', 'lot', 'version', 'empreinte', 'structure', 'commit_du_code', 'fabrique_le'], 'l’ordre des clés est figé : le job livrer compare des octets');
    const texte = texteDeLIdentite(identite);
    assert.ok(texte.endsWith('}\n'));
    assert.deepEqual(JSON.parse(texte), identite);
    assert.equal(texteDeLIdentite(identiteDuPaquet(p.donnees, p.empreinte)), texte, 'déterministe');
  });

  test('un commit du code inconnu s’écrit null ; une empreinte, un commit ou une structure invalides sont refusés', () => {
    const sansCode = paquetDEssai({ commit_du_code: null });
    assert.equal(identiteDuPaquet(sansCode.donnees, sansCode.empreinte).commit_du_code, null);
    const p = paquetDEssai();
    assert.throws(() => identiteDuPaquet(p.donnees, 'abc'), (e) => e.etape === 'paquet');
    assert.throws(() => identiteDuPaquet({ ...p.donnees, fiche: { ...p.donnees.fiche, commit_du_code: 'pas-un-commit' } }, p.empreinte), (e) => e.etape === 'paquet');
    assert.throws(() => identiteDuPaquet({ ...p.donnees, fiche: { ...p.donnees.fiche, schema: null } }, p.empreinte), (e) => e.etape === 'paquet', 'un paquet d’avant la fiche');
    assert.throws(() => identiteDuPaquet({ ...p.donnees, fiche: { ...p.donnees.fiche, fabrique_le: '' } }, p.empreinte), (e) => e.etape === 'paquet');
  });

  test('verifierPreparation : la liste des fichiers d’un lot prêt est l’identité seule', () => {
    const base = 'a'.repeat(40);
    const pret = (extra) => ({
      format: 'maverick-mise-a-jour-preparation/1', lot: LOT, empreinte: 'e'.repeat(64), essai: false, etat: 'pret', base, commit: 'b'.repeat(40), version: '0.2', markdown: 'note',
      fichiers: ['data/paquet.json'], quand: horodatage(DEBUT), ...extra,
    });
    const entrees = { lot: LOT, empreinte: 'e'.repeat(64), essai: false };
    assert.ok(verifierPreparation(pret(), entrees));
    assert.throws(() => verifierPreparation(pret({ fichiers: [] }), entrees), (e) => e.etape === 'artefact');
    assert.throws(() => verifierPreparation(pret({ fichiers: ['data/paquet.json', 'data/autre.json'] }), entrees), (e) => e.etape === 'artefact');
    assert.throws(() => verifierPreparation(pret({ fichiers: ['data/rows/metier.sql'] }), entrees), (e) => e.etape === 'artefact', 'plus de copie du contenu dans le dépôt');
  });
});

const avecGit = spawnSync('git', ['--version']).status === 0;
const passer = { skip: !avecGit && 'git indisponible' };
const configurer = (g) => {
  g(['config', 'user.name', 'test']);
  g(['config', 'user.email', 'test@example.com']);
  g(['config', 'commit.gpgsign', 'false']);
};
const LIGNES = Array.from({ length: 12 }, (_, i) => `ligne ${i + 1}`);

/** Un dépôt « distant » (nu) avec dev et master, et des clones ; data/paquet.json y est l'identité d'un lot précédent (ici des lignes de texte). */
function distant() {
  const dir = dossier('distant');
  const origine = join(dir, 'origine.git');
  enveloppeGit(gitLocal(dir))(['init', '--quiet', '--bare', '-b', 'dev', origine]);
  const cloner = (nom) => {
    enveloppeGit(gitLocal(dir))(['clone', '--quiet', origine, nom]);
    const d = join(dir, nom);
    const g = enveloppeGit(gitLocal(d));
    configurer(g);
    return { d, g };
  };
  const amorce = cloner('amorce');
  mkdirSync(join(amorce.d, 'data'), { recursive: true });
  writeFileSync(join(amorce.d, FICHIER_D_IDENTITE), `${LIGNES.join('\n')}\n`);
  writeFileSync(join(amorce.d, 'data', 'schema.sql'), '-- schema\n');
  amorce.g(['add', '-A']);
  amorce.g(['commit', '--quiet', '-m', 'départ']);
  amorce.g(['push', '--quiet', 'origin', 'HEAD:refs/heads/dev', 'HEAD:refs/heads/master']);
  return { dir, origine, cloner, amorce };
}

describe('preparer : l’identité du lot dans le commit', () => {
  /** Prépare un paquet sur un clone de `distant()`. Les commandes sont simulées : mise-a-jour-paquet.mjs écrit le résumé, les contrôles réussissent. */
  async function preparerUnLot({ essai = false, mode = 'mise-a-jour', paquetMeta = {} } = {}) {
    const { cloner } = distant();
    const prep = cloner('preparer');
    const p = paquetDEssai({ mode, ...paquetMeta });
    const artefact = dossier('artefact');
    const fetch = async () => ({ status: 200, arrayBuffer: async () => new Uint8Array(p.octets).buffer });
    const executees = [];
    const executer = (commande, args) => {
      executees.push([commande, ...args]);
      if (args.some((a) => a.endsWith('mise-a-jour-paquet.mjs'))) {
        writeFileSync(args[args.indexOf('--resume') + 1], JSON.stringify({ version: '0.2', depuis: '0.1', lignes: 1, markdown: '## Version 0.2' }));
      }
      return { code: 0 };
    };
    const entrees = { lot: LOT, empreinte: p.empreinte, adresse: ADRESSE, essai, depot: DEPOT, run: RUN, artefact, debut: DEBUT, racine: prep.d, temp: dossier('run') };
    const preparation = await preparer(entrees, { fetch, git: gitLocal(prep.d), executer });
    return { preparation, prep, p, artefact, executees };
  }

  test('le commit porte data/paquet.json seul ; le fichier est l’identité du paquet, octet pour octet', passer, async () => {
    const r = await preparerUnLot();
    assert.equal(r.preparation.etat, 'pret');
    assert.deepEqual(r.preparation.fichiers, ['data/paquet.json']);
    assert.equal(readFileSync(join(r.prep.d, FICHIER_D_IDENTITE), 'utf8'), texteDeLIdentite(identiteDuPaquet(r.p.donnees, r.p.empreinte)));
    const identite = JSON.parse(readFileSync(join(r.prep.d, FICHIER_D_IDENTITE), 'utf8'));
    assert.deepEqual([identite.lot, identite.version, identite.empreinte, identite.structure, identite.commit_du_code], [LOT, '0.2', r.p.empreinte, 12, COMMIT_DU_CODE]);
    // le commit : l'identité, rien d'autre ; la ligne « Lot : » y est
    const dansLeCommit = r.prep.g(['diff-tree', '-r', '--no-commit-id', '--name-only', r.preparation.commit]).sortie.trim().split('\n');
    assert.deepEqual(dansLeCommit, ['data/paquet.json']);
    assert.match(r.prep.g(['log', '-1', '--format=%B', r.preparation.commit]).sortie, new RegExp(`^Lot : ${LOT}$`, 'm'));
    assert.ok(existsSync(join(r.artefact, 'commit.bundle')), 'le commit part dans l’artefact');
  });

  test('une simulation écrit aussi l’identité (elle éprouve le même commit)', passer, async () => {
    const simulation = await preparerUnLot({ essai: true, mode: 'simulation' });
    assert.deepEqual(simulation.preparation.fichiers, ['data/paquet.json']);
  });

  test('un paquet sans de quoi écrire son identité (fiche absente) arrête la préparation : rien n’est commité', passer, async () => {
    await assert.rejects(preparerUnLot({ paquetMeta: { schema: null } }), (e) => e.etape === 'paquet');
  });
});

describe('livrer : la liste blanche et la comparaison à l’identité du paquet', () => {
  /** Un commit de lot préparé sur un clone : data/paquet.json (le texte `identite`) ; `autre` : un fichier de plus. */
  function commitDeLot(prep, { identite, autre = null }) {
    const base = prep.g(['rev-parse', 'origin/dev']).sortie.trim();
    prep.g(['checkout', '--quiet', '-B', 'preparation', 'origin/dev']);
    writeFileSync(join(prep.d, FICHIER_D_IDENTITE), identite);
    if (autre) writeFileSync(join(prep.d, autre), 'x\n');
    prep.g(['add', '-A']);
    prep.g(['-c', 'user.name=github-actions[bot]', 'commit', '--quiet', '--no-verify', '-m', 'Mise à jour des règles V0.2', '-m', `Lot : ${LOT}`]);
    return { base, commit: prep.g(['rev-parse', 'HEAD']).sortie.trim() };
  }

  test('verifierCommit : data/paquet.json admis, jamais un autre fichier', passer, () => {
    const { cloner } = distant();
    const p = paquetDEssai();
    const texte = texteDeLIdentite(identiteDuPaquet(p.donnees, p.empreinte));
    const prep = cloner('preparer');
    const { base, commit } = commitDeLot(prep, { identite: texte });
    assert.deepEqual(verifierCommit(prep.g, { base, commit }), ['data/paquet.json']);
    assert.deepEqual(verifierCommit(prep.g, { base, commit, fichiers: ['data/paquet.json'] }), ['data/paquet.json']);
    assert.throws(() => verifierCommit(prep.g, { base, commit, fichiers: ['data/autre.json'] }), (e) => e.etape === 'liste');
    const autre = cloner('autre');
    const c2 = commitDeLot(autre, { identite: texte, autre: 'data/autre.json' });
    assert.throws(() => verifierCommit(autre.g, { base: c2.base, commit: c2.commit }), (e) => e.etape === 'liste' && /autre\.json/.test(e.message));
  });

  test('verifierIdentite : le fichier du commit est exactement l’identité recalculée du paquet', passer, () => {
    const { cloner } = distant();
    const p = paquetDEssai();
    const bon = texteDeLIdentite(identiteDuPaquet(p.donnees, p.empreinte));
    const prep = cloner('preparer');
    const { commit } = commitDeLot(prep, { identite: bon });
    assert.doesNotThrow(() => verifierIdentite(prep.g, { commit, donnees: p.donnees, empreinte: p.empreinte }));
    // un octet de plus, une valeur changée, une empreinte d'un autre paquet : refusés
    for (const [nom, texte] of [['espace de fin', `${bon} `], ['version changée', bon.replace('"0.2"', '"0.3"')], ['autre empreinte', bon.replace(p.empreinte, 'f'.repeat(64))]]) {
      const c = cloner(nom.replace(/\W/g, ''));
      const cc = commitDeLot(c, { identite: texte });
      assert.throws(() => verifierIdentite(c.g, { commit: cc.commit, donnees: p.donnees, empreinte: p.empreinte }), (e) => e.etape === 'paquet', nom);
    }
    // un commit sans le fichier : refusé (la base du clone n'en porte pas sur cette branche)
    const sans = cloner('sans');
    sans.g(['checkout', '--quiet', '-B', 'preparation', 'origin/dev']);
    sans.g(['rm', '--quiet', FICHIER_D_IDENTITE]);
    sans.g(['-c', 'user.name=github-actions[bot]', 'commit', '--quiet', '--no-verify', '-m', 'sans']);
    const sha = sans.g(['rev-parse', 'HEAD']).sortie.trim();
    assert.throws(() => verifierIdentite(sans.g, { commit: sha, donnees: p.donnees, empreinte: p.empreinte }), (e) => e.etape === 'paquet' && /ne porte pas/.test(e.message));
  });

  test('appliquerSurDev : le commit rejoué sur un dev qui a bougé ailleurs garde l’identité ; sur data/paquet.json, c’est un conflit', passer, () => {
    const d = distant();
    const p = paquetDEssai();
    const texte = texteDeLIdentite(identiteDuPaquet(p.donnees, p.empreinte));
    const prep = d.cloner('preparer');
    const { base, commit } = commitDeLot(prep, { identite: texte });
    const fichier = join(prep.d, '..', 'commit.bundle');
    creerBundle(prep.g, { base, commit, fichier });
    const livr = d.cloner('livrer');
    const preparation = { format: 'x', lot: LOT, etat: 'pret', base, commit, version: '0.2', markdown: 'note', fichiers: ['data/paquet.json'], quand: horodatage(DEBUT) };
    importerCommit(livr.g, fichier, preparation);
    const pousser = (changer) => {
      d.amorce.g(['fetch', '--quiet', 'origin']);
      d.amorce.g(['checkout', '--quiet', '-B', 'dev', 'origin/dev']);
      changer(d.amorce.d);
      d.amorce.g(['commit', '--quiet', '-am', 'autre travail sur dev']);
      d.amorce.g(['push', '--quiet', 'origin', 'HEAD:refs/heads/dev']);
      livr.g(['fetch', '--quiet', 'origin', '+refs/heads/dev:refs/remotes/origin/dev']);
    };
    pousser((dir) => writeFileSync(join(dir, 'data', 'schema.sql'), '-- dev\n'));
    const a = appliquerSurDev(livr.g, { preparation, branche: 'feature/mise-a-jour-regles-20261011-1430' });
    assert.equal(a.rejoue, true);
    assert.equal(livr.g(['show', `${a.sha}:${FICHIER_D_IDENTITE}`]).sortie, texte, 'l’identité traverse le rebase telle quelle');
    // un autre lot est arrivé sur dev entre-temps (il a changé la même ligne de l'identité) : conflit net
    pousser((dir) => writeFileSync(join(dir, FICHIER_D_IDENTITE), LIGNES.map((l, i) => (i === 1 ? 'ligne 2 autre lot' : l)).join('\n') + '\n'));
    assert.throws(() => appliquerSurDev(livr.g, { preparation, branche: 'feature/mise-a-jour-regles-20261011-1430-2' }), (e) => e.etape === 'rebase');
  });
});
