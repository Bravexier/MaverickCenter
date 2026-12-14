// Garde-fous de la base vus par le service (migrations 0146 à 0148, chantier 3 de la correction de la base, 2026-12-14) :
//   - la colonne `genre` des neuf extensions de ressource (clé composée (ressource_id, genre)) n'est ni servie (API v1 : extensions, structure décrite,
//     openapi.json), ni lue ni écrite par le journal d'édition (serveur/edition-journal.mjs#COLONNES_INTERNES) ;
//   - une clé étrangère qui vise une extension (accessoire_effet_gemme -> gemme, bouclier -> materiau_bouclier…) compte comme une citation de la ressource
//     (src/lib/composants-db.mjs#citationsDeRessource) : la suppression est refusée en 409 « encore cité par », pas par une erreur brute ;
//   - un refus de clé étrangère nomme la clé en cause (serveur/edition-journal.mjs#detailDUneCleEtrangere, serveur/edition.mjs#messageSqlite).
// Les lignes d'essai se choisissent dans l'état courant (par clé, jamais par nom) ; toute écriture est défaite (transaction annulée).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { messageSqlite } from '../serveur/edition.mjs';
import { COLONNES_INTERNES, lireLigne, nouveauLot, ouvrirLot, structure } from '../serveur/edition-journal.mjs';
import { citationsDeRessource } from '../src/lib/composants-db.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('garde-fous-ressources');
const { chemin } = preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, 'db') });
const db = ouvrirBaseVivante(chemin);
const service = { base: () => db, etat: () => ({ service: 'essai', version: '0.0.0-essai' }), journal: () => {}, edition: true, connexion: { session: () => ({ u: 'u-createur', n: 'createur' }) } };
const appel = (methode, chemin_, entetes = {}) => traiter({ methode, chemin: chemin_, entetes: { 'content-type': 'application/json', ...entetes } }, service);
const EXTENSIONS = Object.keys(COLONNES_INTERNES);
const un = (sql, ...p) => db.prepare(sql).get(...p);

/** Exécute `corps` dans une transaction toujours annulée. */
function essai(corps) {
  db.exec('BEGIN');
  try {
    return corps();
  } finally {
    db.exec('ROLLBACK');
  }
}

test('la base porte `genre` dans les neuf extensions, avec le genre pour seule valeur ; le service ne la voit pas (structure, lecture d\'une ligne)', () => {
  assert.equal(EXTENSIONS.length, 9);
  for (const t of EXTENSIONS) {
    assert.ok(db.prepare(`PRAGMA table_info("${t}")`).all().some((c) => c.name === 'genre'), `${t} : colonne genre`);
    assert.ok(!structure(db, t).colonnes.includes('genre'), `${t} : structure sans genre`);
    assert.ok(!('genre' in structure(db, t).types));
    const l = db.prepare(`SELECT ressource_id FROM "${t}" LIMIT 1`).get();
    if (l) assert.ok(!('genre' in lireLigne(db, t, { ressource_id: l.ressource_id })), `${t} : ligne lue sans genre`);
  }
});

test('API v1 : ni la réponse d\'une extension, ni sa structure décrite, ni openapi.json ne portent `genre` ; la ressource elle-même garde le sien', () => {
  const cat = appel('GET', '/api/v1/').corps;
  let vues = 0;
  for (const r of cat.ressources) {
    for (const e of r.extensions ?? []) {
      if (!EXTENSIONS.includes(e.table)) continue;
      assert.ok(!e.colonnes.some((c) => c.nom === 'genre'), `${r.cle} / ${e.table} : structure décrite sans genre`);
      const liste = appel('GET', `/api/v1/${r.cle}/?limite=200`).corps.elements ?? [];
      for (const el of liste.slice(0, 200)) {
        const d = appel('GET', el.adresse ?? `/api/v1/${r.cle}/${encodeURIComponent(el.id)}/`).corps;
        const ext = d.extensions?.[e.table];
        if (!ext) continue;
        vues += 1;
        assert.ok(!('genre' in ext), `${r.cle} / ${e.table} : réponse sans genre`);
        if (vues > 400) break;
      }
    }
  }
  assert.ok(vues > 0, 'au moins une extension rendue');
  const proprietes = [];
  const parcourir = (o) => {
    if (Array.isArray(o)) return o.forEach(parcourir);
    if (!o || typeof o !== 'object') return;
    if (o.properties && typeof o.properties === 'object') proprietes.push(o.properties);
    Object.values(o).forEach(parcourir);
  };
  parcourir(appel('GET', '/api/v1/openapi.json').corps);
  for (const p of proprietes) {
    // l'extension (ressource_id) : jamais genre ; la ressource (nom_cle) : son genre est le sien
    if ('ressource_id' in p && !('nom_cle' in p)) assert.ok(!('genre' in p), `openapi : schéma d'extension sans genre (${Object.keys(p).join(', ')})`);
  }
});

test('le journal n\'écrit ni ne note `genre` : suppression puis réinsertion d\'une extension, valeur par défaut seule', () => {
  // une extension dont une ligne se supprime telle quelle (aucune clé ne la cite)
  let cible = null;
  for (const t of EXTENSIONS) {
    for (const l of db.prepare(`SELECT ressource_id FROM "${t}" ORDER BY ressource_id LIMIT 30`).all()) {
      db.exec('SAVEPOINT cherche');
      try {
        db.prepare(`DELETE FROM "${t}" WHERE ressource_id = ?`).run(l.ressource_id);
        cible ??= { table: t, ressource_id: l.ressource_id };
      } catch { /* encore citée */ }
      db.exec('ROLLBACK TO cherche; RELEASE cherche');
      if (cible) break;
    }
    if (cible) break;
  }
  assert.ok(cible, 'une ligne d\'extension non citée');
  const g = cible;
  essai(() => {
    const lot = nouveauLot();
    const w = ouvrirLot(db, { id: lot.id, instant: lot.instant });
    const avant = w.supprimer(g.table, { ressource_id: g.ressource_id });
    assert.ok(!('genre' in avant));
    const remise = w.inserer(g.table, avant);
    assert.ok(!('genre' in remise));
    assert.equal(un(`SELECT genre FROM "${g.table}" WHERE ressource_id = ?`, g.ressource_id).genre, un('SELECT genre FROM ressource WHERE id = ?', g.ressource_id).genre, 'la valeur par défaut, celle du genre de la ressource');
    for (const m of db.prepare('SELECT avant, apres FROM modification WHERE lot_id = ?').all(lot.id)) {
      assert.ok(!/"genre"/.test(`${m.avant}${m.apres}`), 'aucune trace de genre au journal');
    }
  });
});

test('E10 : une gemme citée par un accessoire est citée par citationsDeRessource, et sa suppression est refusée en 409 « encore cité par »', () => {
  const c = un('SELECT gemme_id AS id, count(*) AS n FROM accessoire_effet_gemme GROUP BY gemme_id ORDER BY n DESC LIMIT 1');
  assert.ok(c, 'un effet d\'accessoire cite une gemme');
  assert.ok(citationsDeRessource(db, c.id).includes(`accessoire_effet_gemme (${c.n})`));
  // chaque clé qui vise une extension est lue (matière de bouclier, d'armure, d'accessoire de monture)
  for (const [table, colonne] of [['bouclier', 'materiau_id'], ['armure', 'materiau_ligne_id'], ['accessoire_monture', 'materiau_id']]) {
    const l = un(`SELECT "${colonne}" AS id FROM "${table}" WHERE "${colonne}" IS NOT NULL LIMIT 1`);
    if (l) assert.ok(citationsDeRessource(db, l.id).some((x) => x.startsWith(`${table} (`)), `${table}.${colonne}`);
  }
  // la clé composée d'une extension ne compte que par ressource_id ; la ressource sans citation autre que sa propre extension se supprime
  const libre = un(`SELECT g.ressource_id AS id FROM gemme g WHERE NOT EXISTS (SELECT 1 FROM accessoire_effet_gemme a WHERE a.gemme_id = g.ressource_id)
    AND NOT EXISTS (SELECT 1 FROM recette_ingredient i WHERE i.ressource_id = g.ressource_id) LIMIT 1`);
  if (libre) assert.deepEqual(citationsDeRessource(db, libre.id, ['gemme']).filter((x) => /^(accessoire_effet_gemme|recette_ingredient) /.test(x)), []);
  const liste = appel('GET', '/api/v1/gemmes/?limite=200').corps.elements;
  const cible = liste.find((e) => (e.id ?? e.ressource_id) === c.id);
  assert.ok(cible, 'la gemme citée est servie');
  const r = appel('DELETE', cible.adresse ?? `/api/v1/gemmes/${encodeURIComponent(c.id)}/`);
  assert.equal(r.statut, 409, JSON.stringify(r.corps).slice(0, 300));
  assert.match(r.corps.erreur, /encore cité par/);
  assert.match(r.corps.erreur, /accessoire_effet_gemme/);
  assert.ok(un('SELECT 1 FROM gemme WHERE ressource_id = ?', c.id), 'rien n\'est supprimé');
});

test('un refus de clé étrangère nomme la clé en cause : écriture vers une ligne absente, mauvais genre, suppression d\'une ligne encore citée', () => {
  const effet = un('SELECT * FROM accessoire_effet_gemme LIMIT 1');
  const bois = un("SELECT id FROM ressource WHERE genre = 'bois' LIMIT 1");
  const gemme = un('SELECT gemme_id AS id FROM accessoire_effet_gemme LIMIT 1');
  essai(() => {
    const lot = nouveauLot();
    const w = ouvrirLot(db, { id: lot.id, instant: lot.instant });
    // la clé visée n'existe pas (ici une ressource de bois, pas une gemme)
    assert.throws(() => w.modifier('accessoire_effet_gemme', Object.fromEntries(db.prepare('PRAGMA table_info("accessoire_effet_gemme")').all().filter((c) => c.pk).map((c) => [c.name, effet[c.name]])),
      { gemme_id: bois.id }), (e) => {
      assert.match(e.detailCle, /accessoire_effet_gemme\.gemme_id/);
      assert.match(messageSqlite(e), /clé étrangère\) : accessoire_effet_gemme\.gemme_id/);
      return true;
    });
    // suppression d'une ligne encore citée
    assert.throws(() => w.supprimer('gemme', { ressource_id: gemme.id }), (e) => {
      assert.match(e.detailCle, /^gemme : encore cité par .*accessoire_effet_gemme\.gemme_id \(\d+\)/);
      assert.match(messageSqlite(e), /encore cité par/);
      return true;
    });
    // le genre d'une extension est celui de sa ressource : une gemme sur une ressource de bois est refusée, la clé composée est nommée
    const une = lireLigne(db, 'gemme', { ressource_id: gemme.id });
    w.supprimer('accessoire_effet_gemme', Object.fromEntries(db.prepare('PRAGMA table_info("accessoire_effet_gemme")').all().filter((c) => c.pk).map((c) => [c.name, effet[c.name]])));
    db.prepare('DELETE FROM accessoire_effet_gemme WHERE gemme_id = ?').run(gemme.id);
    w.supprimer('gemme', { ressource_id: gemme.id });
    assert.throws(() => w.inserer('gemme', { ...une, ressource_id: bois.id }), (e) => {
      assert.match(e.detailCle, /^gemme\.ressource_id, genre : « .*, gemme » ne correspond à aucune ligne de ressource$/);
      return true;
    });
  });
});
