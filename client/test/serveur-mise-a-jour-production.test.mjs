// Référence de la page « Mise à jour » (lot 3 du chantier de la base de dev, R274) : le contenu que la production publie (son dossier monté en lecture
// seule) ; sans lui, la référence manque (la copie de master tirée du dépôt n'existe plus : lot 12) ; et la comparaison des tables que DEFINITIONS ne décrit pas
// (domaine « Autres tables »).
import assert from 'node:assert/strict';
import { copyFileSync, linkSync, mkdirSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { noteLivree } from '../serveur/paquet.mjs';
import { demarrerService } from '../serveur/service.mjs';
import { CONFIRMATION, lignesALivrer, lireAutresTables, lireReference, noteEnPreparation } from '../serveur/notes-de-version.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { comparerBases, estUneTableAutre } from '../src/lib/notes-de-version.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { figerLot, versionLibre } from './aide-mise-a-jour.mjs';

const racine = dossierTemporaire('production');
const regles = cheminBase({ sansExemples: false });
const { chemin } = preparerBaseVivante({ regles, dossier: join(racine, 'db') });
const db = ouvrirBaseVivante(chemin);
after(() => db.close());

/** Le site d'une production : donnees/maverick.db et _serveur/version.json. */
function site(nom, { version = '0.4.10', modifier } = {}) {
  const dossier = join(racine, nom);
  mkdirSync(join(dossier, 'donnees'), { recursive: true });
  mkdirSync(join(dossier, '_serveur'), { recursive: true });
  copyFileSync(regles, join(dossier, 'donnees', 'maverick.db'));
  if (version) writeFileSync(join(dossier, '_serveur', 'version.json'), `${JSON.stringify({ version })}\n`);
  if (modifier) {
    const base = new DatabaseSync(join(dossier, 'donnees', 'maverick.db'));
    modifier(base);
    base.close();
  }
  return dossier;
}

/** Une table de contenu hors DEFINITIONS, avec une clé primaire et au moins une ligne. */
const tableAutre = (() => {
  const noms = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name).filter(estUneTableAutre);
  for (const nom of noms) {
    const pk = db.prepare(`PRAGMA table_info("${nom}")`).all().filter((c) => c.pk > 0);
    if (pk.length === 1 && db.prepare(`SELECT count(*) AS n FROM "${nom}"`).get().n > 1) return { nom, cle: pk[0].name };
  }
  throw new Error('aucune table de contenu hors DEFINITIONS');
})();

test('le dossier de la production sert de référence, avec sa version', () => {
  const ref = lireReference({ production: site('prod-ok') });
  assert.equal(ref.source, 'production');
  assert.equal(ref.disponible, true);
  assert.equal(ref.version, '0.4.10');
  assert.ok(ref.chemin.endsWith(join('donnees', 'maverick.db')));
});

test('sans dossier monté, la référence manque et la page dit pourquoi (plus de copie du dépôt)', () => {
  for (const production of [null, join(racine, 'absent')]) {
    const ref = lireReference({ production });
    assert.equal(ref.disponible, false);
    assert.equal(ref.source, null);
    assert.equal(Boolean(ref.raison), Boolean(production), 'la raison n’est donnée que si la production est configurée');
  }
  assert.equal(lireReference(undefined).disponible, false);
  assert.equal(lireReference('un/chemin').disponible, false, 'une chaîne n’est plus le chemin d’une copie du dépôt');
});

test('une production sans version lisible ne sert pas : la référence manque, raison dite', () => {
  const ref = lireReference({ production: site('prod-sans-version', { version: null }) });
  assert.equal(ref.disponible, false);
  assert.match(ref.raison, /version/);
});

test('juste après une mise à jour, la comparaison ne montre aucun écart', () => {
  const note = noteEnPreparation(db, { reference: { production: site('prod-pareille') }, versionDev: '0.4.10' });
  assert.equal(note.reference.source, 'production');
  assert.deepEqual(note.lignes, []);
});

test('les autres tables : ligne changée, retirée ou ajoutée, structure changée dite à part', () => {
  const { nom, cle } = tableAutre;
  const colonnes = db.prepare(`PRAGMA table_info("${nom}")`).all().map((c) => c.name);
  const texteur = db.prepare(`PRAGMA table_info("${nom}")`).all().find((c) => c.name !== cle && c.type === 'TEXT');
  const premiere = db.prepare(`SELECT "${cle}" AS k FROM "${nom}" ORDER BY "${cle}" LIMIT 1`).get().k;
  const seconde = db.prepare(`SELECT "${cle}" AS k FROM "${nom}" ORDER BY "${cle}" LIMIT 1 OFFSET 1`).get().k;
  const production = site('prod-ecarts', {
    modifier(base) {
      base.exec('PRAGMA foreign_keys = OFF');
      base.prepare(`DELETE FROM "${nom}" WHERE "${cle}" = ?`).run(premiere); // retirée de la production : ajoutée à la dev
      if (texteur) base.prepare(`UPDATE "${nom}" SET "${texteur.name}" = 'autre valeur' WHERE "${cle}" = ?`).run(seconde);
      base.exec(`ALTER TABLE "${nom}" ADD COLUMN colonne_de_la_production TEXT`);
    },
  });
  const lignes = noteEnPreparation(db, { reference: { production }, versionDev: '0.4.10' }).lignes.filter((l) => l.domaine === 'autres-tables');
  assert.ok(lignes.every((l) => l.groupe === nom && l.sens === 'neutre'));
  assert.ok(lignes.some((l) => l.champ === 'Structure changée' && /colonne_de_la_production/.test(l.avant)));
  assert.ok(lignes.some((l) => l.nature === 'ajoute' && l.cle[cle] === premiere));
  if (texteur) assert.ok(lignes.some((l) => l.nature === 'modifie' && l.colonne === texteur.name && l.apres !== l.avant));
  assert.ok(colonnes.length > 1);
});

test('ce que la fabrication calcule elle-même n’est jamais comparé', () => {
  for (const nom of ['lien', 'lien_candidat', 'page_fts', 'entite_fts', 'page_fts_data', 'personnage', 'modification', 'note_version']) assert.equal(estUneTableAutre(nom), false, nom);
  const tables = lireAutresTables(db);
  assert.ok(!Object.keys(tables).some((t) => /^(lien|lien_candidat|page_fts|entite_fts)/.test(t)));
  const vide = { tables: {}, autres: { t: { colonnes: ['id'], cle: ['id'], lignes: [] } } };
  assert.deepEqual(comparerBases(vide, vide), []);
});

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Relecture du lot 3 : exemples, compte « à livrer », base illisible, production = ce site, version de la production
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Les autres tables d'une base synthétique : { <table>: { colonnes, cle, lignes } }. */
const TABLE = {
  alias: { colonnes: ['page_id', 'ordre', 'texte'], cle: ['page_id', 'ordre'] },
  source: { colonnes: ['id', 'texte'], cle: ['id'] },
  page_source: { colonnes: ['page_id', 'ordre', 'source_id'], cle: ['page_id', 'ordre'] },
};
const autres = (lignes) => Object.fromEntries(Object.entries(TABLE).map(([nom, t]) => [nom, { ...t, lignes: lignes[nom] ?? [] }]));
const page = (id, statut = 'validated') => ({ id, statut, type: 'autre', titre: id });
const lignesAutres = (ref, dev) => comparerBases(ref, dev).filter((l) => l.domaine === 'autres-tables');

test('les lignes d’une page d’exemple ne sont jamais comparées : la copie de master les garde, le site de dev les masque', () => {
  const reel = { alias: [{ page_id: 'r', ordre: 1, texte: 'a' }], source: [{ id: 's2', texte: 'x' }], page_source: [{ page_id: 'r', ordre: 1, source_id: 's2' }] };
  const exemple = {
    alias: [{ page_id: 'ex', ordre: 1, texte: 'b' }, { page_id: 'ex', ordre: 2, texte: 'c' }],
    source: [{ id: 's1', texte: 'y' }],
    page_source: [{ page_id: 'ex', ordre: 1, source_id: 's1' }, { page_id: 'ex', ordre: 2, source_id: 's2' }],
  };
  const avec = { tables: { page: [page('r'), page('ex', 'example')] }, autres: autres({ alias: [...reel.alias, ...exemple.alias], source: [...reel.source, ...exemple.source], page_source: [...reel.page_source, ...exemple.page_source] }) };
  const sans = { tables: { page: [page('r')] }, autres: autres(reel) };
  assert.deepEqual(lignesAutres(avec, sans), [], 'référence avec exemples contre dev sans');
  assert.deepEqual(lignesAutres(sans, avec), [], 'et l’inverse');
  assert.deepEqual(lignesAutres(avec, avec), []);
  // une source citée par une page réelle reste comparée, et une ligne d'une page réelle aussi
  const perdue = { tables: sans.tables, autres: autres({ ...reel, alias: [], source: [] }) };
  const ecarts = lignesAutres(avec, perdue);
  assert.deepEqual(ecarts.map((l) => [l.groupe, l.nature]).sort(), [['alias', 'retire'], ['source', 'retire']]);
  assert.ok(ecarts.some((l) => l.groupe === 'alias' && l.cle.page_id === 'r'));
  assert.ok(ecarts.some((l) => l.groupe === 'source' && l.cle.id === 's2'));
});

test('une production avec exemples et un site de dev sans exemples ne montrent aucun écart « Autres tables »', () => {
  const sansExemples = preparerBaseVivante({ regles: cheminBase({ sansExemples: true }), dossier: join(racine, 'db-sans-exemples') }).chemin;
  const dev = ouvrirBaseVivante(sansExemples);
  try {
    assert.ok(db.prepare("SELECT count(*) AS n FROM page WHERE statut = 'example'").get().n > 0, 'la production a des exemples');
    assert.equal(dev.prepare("SELECT count(*) AS n FROM page WHERE statut = 'example'").get().n, 0, 'le site de dev n’en a pas');
    const note = noteEnPreparation(dev, { reference: { production: site('prod-avec-exemples') }, versionDev: '0.4.10' });
    assert.deepEqual(note.lignes.filter((l) => l.domaine === 'autres-tables'), [], note.reference.source);
  } finally {
    dev.close();
  }
});

test('« à livrer » ne compte pas les lignes « Autres tables » : affichées, mais le workflow ne les écrit pas dans la note', () => {
  assert.equal(lignesALivrer(null), null);
  assert.equal(lignesALivrer([]), 0);
  assert.equal(lignesALivrer([{ domaine: 'autres-tables' }, { domaine: 'sorts' }, { domaine: 'autres-tables' }]), 1);
  const production = site('prod-autre-colonne', { modifier: (base) => base.exec(`ALTER TABLE "${tableAutre.nom}" ADD COLUMN colonne_de_la_production TEXT`) });
  const note = noteEnPreparation(db, { reference: { production }, versionDev: '0.4.10' });
  assert.ok(note.lignes.length > 0 && note.lignes.every((l) => l.domaine === 'autres-tables'), 'la ligne est affichée');
  assert.equal(lignesALivrer(note.lignes), 0);
  // rien d'autre à livrer : la mise à jour est refusée, sans modification en attente ni texte
  const dossier = dossierTemporaire('rien-a-livrer');
  const vivante = ouvrirBaseVivante(preparerBaseVivante({ regles, dossier: join(dossier, 'db') }).chemin);
  try {
    assert.throws(() => figerLot(vivante, join(dossier, 'db'), {
      versionDev: '0.4.10', versionCible: '0.5', instant: '2026-11-14T10:00:00Z', confirmation: CONFIRMATION, adresse: 'https://dev.exemple.org',
      aLivrer: lignesALivrer(note.lignes),
    }), /Rien à livrer/);
  } finally {
    vivante.close();
  }
});

test('une base de production à moitié copiée ne fait pas échouer la note : la référence est dite absente, raison dite', () => {
  const production = site('prod-a-moitie');
  const chemin = join(production, 'donnees', 'maverick.db');
  truncateSync(chemin, Math.floor(statSync(chemin).size / 2));
  const note = noteEnPreparation(db, { reference: { production }, versionDev: '0.4.10' });
  assert.equal(note.reference.disponible, false);
  assert.equal(note.lignes, null);
  assert.match(note.reference.raison, /illisible/);
});

test('un version.json sans « version » ne sert pas la production : la référence manque', () => {
  const production = site('prod-version-vide', { version: null });
  writeFileSync(join(production, '_serveur', 'version.json'), '{}\n');
  const ref = lireReference({ production });
  assert.equal(ref.disponible, false);
  assert.match(ref.raison, /version/);
});

test('une « production » qui est la base de ce site (même fichier) ne sert pas : le dev ne se compare pas à lui-même', () => {
  const production = site('prod-meme-fichier');
  const propre = join(racine, 'regles-du-site.db');
  linkSync(join(production, 'donnees', 'maverick.db'), propre); // le même fichier sous un autre chemin (même périphérique, même inode)
  const ref = lireReference({ production, propre });
  assert.equal(ref.disponible, false);
  assert.match(ref.raison, /ce site/);
  // un autre fichier, même copie de règles : la production sert
  const autre = join(racine, 'regles-autre.db');
  copyFileSync(regles, autre);
  assert.equal(lireReference({ production, propre: autre }).source, 'production');
  assert.equal(lireReference({ production, propre: join(racine, 'inexistant.db') }).source, 'production');
});

test('le service donne la base de ses règles à la référence : une production montée sur son propre fichier est refusée', async () => {
  const production = site('prod-du-service');
  const propre = join(racine, 'regles-service.db');
  linkSync(join(production, 'donnees', 'maverick.db'), propre);
  const s = await demarrerService({ regles: propre, dossier: join(racine, 'instance-service'), port: 0, intervalle: 0, edition: true, journal: () => {}, relancer: () => {},
    reference: { production } });
  try {
    const r = await fetch(`${s.url}/api/mise-a-jour/`);
    assert.equal(r.status, 200);
    const { reference } = await r.json();
    assert.equal(reference.disponible, false);
    assert.match(reference.raison, /ce site/);
  } finally {
    await s.arreter();
  }
});

test('« terminé » attend la note du lot dans la base que la production publie : sa base a la note, ou la référence manque ou ne l’a pas — rien ne se termine', () => {
  const lot = 'lot-d-essai-de-la-note-livree';
  const version = versionLibre(db);
  const avecLaNote = site('prod-avec-la-note', {
    modifier: (base) => base.prepare("INSERT INTO note_version (version, publiee_le, depuis, texte, livraison_id, exemple) VALUES (?, '2026-11-14', '0.1', NULL, ?, 0)").run(version, lot),
  });
  assert.equal(noteLivree(lireReference({ production: avecLaNote }), lot), version, 'la production publie la note du lot');
  assert.equal(noteLivree(lireReference({ production: avecLaNote }), 'autre-lot'), null, 'la note d’un autre lot n’est pas la sienne');
  assert.equal(noteLivree(lireReference({ production: site('prod-sans-la-note') }), lot), null, 'production en retard : la note n’y est pas');
  assert.equal(noteLivree(lireReference({ production: null }), lot), null, 'référence absente');
  assert.equal(noteLivree(lireReference({ production: join(racine, 'absent') }), lot), null, 'dossier non monté');
  // sans la note d'exemple : une note d'exemple (exemple = 1) ne compte jamais
  const exemple = site('prod-note-d-exemple', {
    modifier: (base) => base.prepare("INSERT INTO note_version (version, publiee_le, depuis, texte, livraison_id, exemple) VALUES (?, '2026-11-14', '0.1', NULL, ?, 1)").run(version, lot),
  });
  assert.equal(noteLivree(lireReference({ production: exemple }), lot), null);
});
