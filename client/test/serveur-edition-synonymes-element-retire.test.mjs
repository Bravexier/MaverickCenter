// Les synonymes d'un mot-clé suivent son élément quand une page est retirée puis remise, ou quand une ligne ancienne de `page` / `sort` change le mot-clé d'un élément
// (migration 0137, docs/chantier-type-et-synonymes.md, §3 et §4) : rien ne part en cascade hors du journal.
//   - annulation d'un lot ancien qui avait supprimé une page ancrée dont le mot-clé a survécu (la migration lui a donné un repère portant ses synonymes) : la page
//     revient, le repère part, les synonymes passent sur la page ;
//   - rejeu d'une ligne ancienne de `page` (supprimer, ou `mot_cle_id` changé) : les synonymes passent sur le nouvel élément du mot-clé, ou restent sur celui qui le garde.
// Aucune valeur de règle figée : les mots-clés sont ceux que le test pose.
//   node --test test/serveur-edition-synonymes-element-retire.test.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { elementDuSynonyme } from '../src/lib/mots-cles-db.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { poserUnMotCle } from './aide-mots-cles.mjs';

const racine = dossierTemporaire('edition-synonymes-element-retire');
const JSON_ = { 'content-type': 'application/json' };
let n = 0;

function nouvelle() {
  const chemin = preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, `b${(n += 1)}`) }).chemin;
  const db = ouvrirBaseVivante(chemin);
  const service = { base: () => db, etat: () => ({}), edition: true, journal: () => {}, lots: { enArrierePlan: false } };
  const appel = async (methode, adresse, corps) => traiter({ methode, chemin: adresse, entetes: JSON_, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  const un = (sql, ...p) => {
    const l = db.prepare(sql).get(...p);
    return l ? { ...l } : undefined;
  };
  const tout = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
  return { db, appel, un, tout };
}
const ok = (r) => {
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps;
};
const ecriture = (libelle) => libelle.toLowerCase().replaceAll(' ', '-');

/** Un lot du journal ancien, déjà appliqué : `lignes` { table, cle, operation, avant?, apres? }. Rend l'id du lot déposé. */
function ancienLot(m, lignes) {
  const journal = randomUUID();
  const depose = randomUUID();
  const instant = '2026-11-01T10:00:00Z';
  m.db.prepare("INSERT INTO modification_lot (id, fait_le, resume, nature) VALUES (?, ?, 'Lot ancien', 'code')").run(journal, instant);
  lignes.forEach((l, i) => {
    m.db.prepare('INSERT INTO modification (lot_id, rang, table_nom, cle, operation, avant, apres, etat) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(journal, i + 1, l.table, JSON.stringify(l.cle), l.operation, l.avant ? JSON.stringify(l.avant) : null, l.apres ? JSON.stringify(l.apres) : null, 'en_attente');
  });
  const contenu = { format: FORMAT_DU_LOT, titre: 'Lot ancien', nature: 'code', operations: lignes.map((l) => ({ table: l.table, cle: l.cle, operation: l.operation, ...(l.avant ? { avant: l.avant } : {}), ...(l.apres ? { apres: l.apres } : {}) })) };
  m.db.prepare(`INSERT INTO lot_de_changements (id, depose_le, titre, nature, contenu, etat, decide_le, lot_id, bilan)
    VALUES (?, ?, 'Lot ancien', 'code', ?, 'applique', ?, ?, '{}')`).run(depose, instant, JSON.stringify(contenu), instant, journal);
  return depose;
}
const poserUnSynonyme = (m, id, motCle, libelle, ordre) => {
  const e = elementDuSynonyme(m.db, motCle);
  m.db.prepare('INSERT INTO synonyme (id, page_id, sort_id, repere_id, libelle, libelle_cle, ordre) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, e.page_id, e.sort_id, e.repere_id, libelle, ecriture(libelle), ordre);
};
const synonymesDe = (m, motCle) => m.tout('SELECT id, libelle, ordre FROM v_mot_cle_synonyme WHERE mot_cle_id = ? ORDER BY ordre, id', motCle);

test('annuler un lot ancien qui a supprimé une page ancrée dont le mot-clé survit : la page revient, le repère part, les synonymes passent sur la page', async () => {
  const m = nouvelle();
  // la page que le lot ancien avait supprimée : la copie d'une page libre, ancrée au mot-clé ; le mot-clé a survécu (un repère, avec ses synonymes)
  const k = poserUnMotCle(m.db, { libelle: 'Zqxw retirée' });
  poserUnSynonyme(m, 980001, k, 'Zqxw premier syn', 0);
  poserUnSynonyme(m, 980002, k, 'Zqxw second syn', 1);
  const modele = m.un("SELECT * FROM page WHERE type = 'guide' AND mot_cle_id IS NULL ORDER BY id LIMIT 1");
  const page = { ...modele, id: 'guide/zqxw-retiree', slug: 'zqxw-retiree', titre: 'Zqxw retirée', titre_cle: 'zqxw-retiree', mot_cle_id: k };
  const lot = ancienLot(m, [{ table: 'page', cle: { id: page.id }, operation: 'supprimer', avant: page }]);
  assert.equal(m.un('SELECT 1 AS x FROM repere WHERE mot_cle_id = ?', k)?.x, 1, 'le mot-clé a un repère (donc ses synonymes)');

  ok(await m.appel('POST', `/api/edition/lots/${lot}/annuler/`, {}));
  assert.equal(m.un('SELECT mot_cle_id AS k FROM page WHERE id = ?', page.id)?.k, k, 'la page est revenue, ancrée');
  assert.equal(m.un('SELECT 1 AS x FROM repere WHERE mot_cle_id = ?', k), undefined, 'le repère est parti');
  assert.deepEqual(synonymesDe(m, k).map((s) => [s.id, s.libelle, s.ordre]), [[980001, 'Zqxw premier syn', 0], [980002, 'Zqxw second syn', 1]], 'les synonymes suivent le mot-clé sur sa page');
  assert.equal(m.un('SELECT count(*) AS n FROM synonyme WHERE page_id = ?', page.id).n, 2);
  assert.deepEqual(m.db.prepare('PRAGMA foreign_key_check').all(), []);
  // la cascade n'a rien retiré hors du journal : chaque déplacement est une modification notée
  const notees = m.tout("SELECT table_nom, operation FROM modification WHERE table_nom = 'synonyme'");
  assert.ok(notees.every((x) => x.operation === 'modifier'), JSON.stringify(notees));
  assert.equal(notees.length, 2);
});

// Le rejeu (serveur/edition.mjs#rejouerLeJournal) d'une ligne ancienne de `page` : retirée, ou qui change de mot-clé.
import { adaptateurDuJournal, rejouerLeJournal } from '../serveur/edition.mjs';
import { chargerJournal } from '../serveur/edition-journal.mjs';

/** Une base où une page libre (copie) tient un mot-clé, sans repère, avec deux synonymes sur la page : { db, page, k }. */
function avecUnePageAncree() {
  const m = nouvelle();
  const k = poserUnMotCle(m.db, { libelle: 'Zqxw rejeu' });
  const modele = m.un("SELECT * FROM page WHERE type = 'guide' AND mot_cle_id IS NULL ORDER BY id LIMIT 1");
  const page = { ...modele, id: 'guide/zqxw-rejeu', slug: 'zqxw-rejeu', titre: 'Zqxw rejeu', titre_cle: 'zqxw-rejeu' };
  m.db.exec('PRAGMA foreign_keys = OFF');
  const colonnes = Object.keys(page);
  m.db.prepare(`INSERT INTO page (${colonnes.map((c) => `"${c}"`).join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`).run(...colonnes.map((c) => page[c]));
  m.db.exec('PRAGMA foreign_keys = ON');
  poserUnSynonyme(m, 981001, k, 'Zqxw rejeu un', 0);
  poserUnSynonyme(m, 981002, k, 'Zqxw rejeu deux', 1);
  // le mot-clé passe à la page : ses synonymes la suivent, le repère part (l'état d'après la 0136 et la 0137)
  m.db.prepare('UPDATE page SET mot_cle_id = ? WHERE id = ?').run(k, page.id);
  m.db.prepare('UPDATE synonyme SET repere_id = NULL, page_id = ? WHERE repere_id = ?').run(page.id, k);
  m.db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(k);
  return { ...m, page: { ...page, mot_cle_id: k }, k };
}
const repereDe = (k) => ({ mot_cle_id: k, nom: 'Zqxw rejeu', adresse: null, definition: null, couleur: null, icone: null });

function rejouer(m, lot) {
  m.db.exec('PRAGMA foreign_keys = OFF');
  m.db.exec('BEGIN');
  chargerJournal(m.db, { format: 'maverick-edition/1', lots: [{ id: `essai-${randomUUID()}`, fait_le: '2026-11-28T00:00:00Z', resume: 'page retirée', modifications: lot }] });
  rejouerLeJournal(m.db);
  const conflits = m.db.prepare("SELECT detail FROM modification WHERE etat = 'conflit'").all().map((x) => x.detail);
  m.db.exec('COMMIT');
  m.db.exec('PRAGMA foreign_keys = ON');
  return conflits;
}

test('rejeu : une ligne ancienne qui retire la page d’un mot-clé (son repère créé dans le même lot) : les synonymes passent sur le repère, aucun ne part en cascade', () => {
  const m = avecUnePageAncree();
  try {
    assert.ok(adaptateurDuJournal(m.db)({ lot_id: 'l', rang: 1, table_nom: 'page', operation: 'supprimer', cle: JSON.stringify({ id: m.page.id }), avant: JSON.stringify(m.page), apres: null }).deCote);
    const conflits = rejouer(m, [
      { rang: 1, table: 'page', cle: { id: m.page.id }, operation: 'supprimer', avant: m.page, apres: null },
      { rang: 2, table: 'repere', cle: { mot_cle_id: m.k }, operation: 'inserer', avant: null, apres: repereDe(m.k) },
    ]);
    assert.deepEqual(conflits, []);
    assert.equal(m.un('SELECT 1 AS x FROM page WHERE id = ?', m.page.id), undefined, 'la page est retirée');
    assert.deepEqual(synonymesDe(m, m.k).map((s) => [s.id, s.libelle, s.ordre]), [[981001, 'Zqxw rejeu un', 0], [981002, 'Zqxw rejeu deux', 1]]);
    assert.equal(m.un('SELECT count(*) AS n FROM synonyme WHERE repere_id = ?', m.k).n, 2, 'sur le repère');
    assert.deepEqual(m.db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    m.db.close();
  }
});

test('rejeu : une ligne ancienne qui met `mot_cle_id` d’une page à NULL (son repère créé dans le même lot) : les synonymes ne restent pas sur la page', () => {
  const m = avecUnePageAncree();
  try {
    const conflits = rejouer(m, [
      { rang: 1, table: 'page', cle: { id: m.page.id }, operation: 'modifier', avant: { mot_cle_id: m.k }, apres: { mot_cle_id: null } },
      { rang: 2, table: 'repere', cle: { mot_cle_id: m.k }, operation: 'inserer', avant: null, apres: repereDe(m.k) },
    ]);
    assert.deepEqual(conflits, []);
    assert.equal(m.un('SELECT mot_cle_id AS k FROM page WHERE id = ?', m.page.id).k, null);
    assert.equal(m.un('SELECT count(*) AS n FROM synonyme WHERE page_id = ?', m.page.id).n, 0, 'aucun sur la page sans mot-clé');
    assert.equal(m.un('SELECT count(*) AS n FROM synonyme WHERE repere_id = ?', m.k).n, 2, 'sur le repère du mot-clé');
    assert.deepEqual(m.db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    m.db.close();
  }
});

// --- Rejeu : le mot-clé survit sans aucun élément (la ligne ancienne ne note pas de repère), un sort, M -> B, plusieurs lignes, page recréée, synonyme déjà là ---

/** Une base où un sort (copie d'un sort libre) tient un mot-clé, sans repère, avec deux synonymes sur le sort : { db, sort, k }. */
function avecUnSortAncre() {
  const m = nouvelle();
  const k = poserUnMotCle(m.db, { libelle: 'Zqxw sortilège' });
  const modele = m.un('SELECT * FROM sort WHERE mot_cle_id IS NULL ORDER BY id LIMIT 1');
  const sort = { ...modele, id: 'zqxw-sortilege', nom: 'Zqxw sortilège', mot_cle_id: null, ordre: m.un('SELECT max(ordre) + 1000 AS o FROM sort').o };
  m.db.exec('PRAGMA foreign_keys = OFF');
  const colonnes = Object.keys(sort);
  m.db.prepare(`INSERT INTO sort (${colonnes.map((c) => `"${c}"`).join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`).run(...colonnes.map((c) => sort[c]));
  m.db.exec('PRAGMA foreign_keys = ON');
  m.db.prepare('UPDATE sort SET mot_cle_id = ? WHERE id = ?').run(k, sort.id);
  m.db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(k);
  poserUnSynonyme(m, 982001, k, 'Zqxw sortilege un', 0);
  poserUnSynonyme(m, 982002, k, 'Zqxw sortilege deux', 1);
  return { ...m, sort: { ...sort, mot_cle_id: k }, k };
}
const lesIds = (m, motCle) => synonymesDe(m, motCle).map((s) => s.id);
const surLeRepere = (m, k) => m.un('SELECT count(*) AS n FROM synonyme WHERE repere_id = ?', k).n;

test('rejeu : une page retirée sans ligne `repere` dans le lot : le mot-clé survivant reçoit son repère (nom de la page) et ses synonymes, rien ne se perd', () => {
  const m = avecUnePageAncree();
  try {
    const conflits = rejouer(m, [{ rang: 1, table: 'page', cle: { id: m.page.id }, operation: 'supprimer', avant: m.page, apres: null }]);
    assert.deepEqual(conflits, []);
    assert.equal(m.un('SELECT 1 AS x FROM page WHERE id = ?', m.page.id), undefined);
    assert.equal(m.un('SELECT nom FROM repere WHERE mot_cle_id = ?', m.k)?.nom, m.page.titre, 'le repère porte le nom de la page quittée');
    assert.deepEqual(lesIds(m, m.k), [981001, 981002]);
    assert.equal(surLeRepere(m, m.k), 2);
    assert.deepEqual(m.db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    m.db.close();
  }
});

test('rejeu : un sort retiré, avec ou sans ligne `repere` dans le lot : les synonymes passent sur le repère', () => {
  for (const avecLeRepere of [false, true]) {
    const m = avecUnSortAncre();
    try {
      const lignes = [{ rang: 1, table: 'sort', cle: { id: m.sort.id }, operation: 'supprimer', avant: m.sort, apres: null }];
      if (avecLeRepere) lignes.push({ rang: 2, table: 'repere', cle: { mot_cle_id: m.k }, operation: 'inserer', avant: null, apres: { ...repereDe(m.k), nom: 'Zqxw sortilège' } });
      assert.deepEqual(rejouer(m, lignes), [], `repère dans le lot : ${avecLeRepere}`);
      assert.equal(m.un('SELECT 1 AS x FROM sort WHERE id = ?', m.sort.id), undefined);
      assert.deepEqual(lesIds(m, m.k), [982001, 982002]);
      assert.equal(surLeRepere(m, m.k), 2, 'sur le repère');
      assert.deepEqual(m.db.prepare('PRAGMA foreign_key_check').all(), []);
    } finally {
      m.db.close();
    }
  }
});

test('rejeu : la page (ou le sort) passe du mot-clé M à un autre mot-clé B, sans ligne `repere` : les synonymes de M gardent M (un repère), B ne reçoit rien de M', () => {
  for (const sorte of ['page', 'sort']) {
    const m = sorte === 'page' ? avecUnePageAncree() : avecUnSortAncre();
    try {
      const b = poserUnMotCle(m.db, { libelle: `Zqxw autre ${sorte}` });
      m.db.prepare('DELETE FROM repere WHERE mot_cle_id = ?').run(b); // B n'a ni page ni sort : il aura celui-ci
      const element = m[sorte];
      const conflits = rejouer(m, [{ rang: 1, table: sorte, cle: { id: element.id }, operation: 'modifier', avant: { mot_cle_id: m.k }, apres: { mot_cle_id: b } }]);
      assert.deepEqual(conflits, [], sorte);
      assert.equal(m.un(`SELECT mot_cle_id AS k FROM "${sorte}" WHERE id = ?`, element.id).k, b);
      assert.equal(m.un(`SELECT count(*) AS n FROM synonyme WHERE "${sorte}_id" = ?`, element.id).n, 0, 'aucun synonyme de M ne reste sur l’élément de B');
      assert.equal(surLeRepere(m, m.k), 2, 'ceux de M sont sur son repère');
      assert.deepEqual(lesIds(m, m.k), sorte === 'page' ? [981001, 981002] : [982001, 982002]);
      assert.deepEqual(lesIds(m, b), [], 'B n’a reçu aucun synonyme de M');
      assert.deepEqual(m.db.prepare('PRAGMA foreign_key_check').all(), []);
    } finally {
      m.db.close();
    }
  }
});

test('rejeu : deux lignes du même lot sur la même page (M -> B, puis retirée), sans ligne `repere` : les synonymes de M ne sont ni perdus ni doublés', () => {
  const m = avecUnePageAncree();
  try {
    const b = poserUnMotCle(m.db, { libelle: 'Zqxw deux lignes' });
    const conflits = rejouer(m, [
      { rang: 1, table: 'page', cle: { id: m.page.id }, operation: 'modifier', avant: { mot_cle_id: m.k }, apres: { mot_cle_id: b } },
      { rang: 2, table: 'page', cle: { id: m.page.id }, operation: 'supprimer', avant: { ...m.page, mot_cle_id: b }, apres: null },
    ]);
    assert.deepEqual(conflits, []);
    assert.equal(m.un('SELECT 1 AS x FROM page WHERE id = ?', m.page.id), undefined);
    assert.deepEqual(lesIds(m, m.k), [981001, 981002]);
    assert.equal(m.un("SELECT count(*) AS n FROM synonyme WHERE libelle LIKE 'Zqxw rejeu%'").n, 2, 'ni perdus ni doublés');
    assert.deepEqual(m.db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    m.db.close();
  }
});

test('rejeu : la page est retirée puis recréée dans le même lot : les synonymes suivent le mot-clé sur la page recréée, sans repère', () => {
  const m = avecUnePageAncree();
  try {
    const conflits = rejouer(m, [
      { rang: 1, table: 'page', cle: { id: m.page.id }, operation: 'supprimer', avant: m.page, apres: null },
      { rang: 2, table: 'page', cle: { id: m.page.id }, operation: 'inserer', avant: null, apres: m.page },
    ]);
    assert.deepEqual(conflits, []);
    assert.equal(m.un('SELECT mot_cle_id AS k FROM page WHERE id = ?', m.page.id)?.k, m.k, 'la page est revenue');
    assert.equal(m.un('SELECT count(*) AS n FROM synonyme WHERE page_id = ?', m.page.id).n, 2, 'les synonymes sont sur la page recréée');
    assert.equal(m.un('SELECT 1 AS x FROM repere WHERE mot_cle_id = ?', m.k), undefined, 'aucun repère inutile');
    assert.deepEqual(m.db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    m.db.close();
  }
});

test('rejeu : un synonyme que le lot pose lui-même (même id) n’est pas refait ; une autre ligne de même écriture met le lot en conflit, sans perte', () => {
  // même id : la ligne du lot l'a déjà posé sur le repère, la remise ne le double pas
  const m = avecUnePageAncree();
  try {
    const conflits = rejouer(m, [
      { rang: 1, table: 'page', cle: { id: m.page.id }, operation: 'supprimer', avant: m.page, apres: null },
      { rang: 2, table: 'repere', cle: { mot_cle_id: m.k }, operation: 'inserer', avant: null, apres: repereDe(m.k) },
      { rang: 3, table: 'synonyme', cle: { id: 981001 }, operation: 'inserer', avant: null, apres: { id: 981001, page_id: null, sort_id: null, repere_id: m.k, libelle: 'Zqxw rejeu un', libelle_cle: 'zqxw-rejeu-un', ordre: 0 } },
    ]);
    assert.deepEqual(conflits, []);
    assert.deepEqual(lesIds(m, m.k), [981001, 981002], 'chaque synonyme une fois');
  } finally {
    m.db.close();
  }
  // une autre ligne, même écriture : conflit clair, la page reste (le lot est annulé)
  const n2 = avecUnePageAncree();
  try {
    const conflits = rejouer(n2, [
      { rang: 1, table: 'page', cle: { id: n2.page.id }, operation: 'supprimer', avant: n2.page, apres: null },
      { rang: 2, table: 'repere', cle: { mot_cle_id: n2.k }, operation: 'inserer', avant: null, apres: repereDe(n2.k) },
      { rang: 3, table: 'synonyme', cle: { id: 989999 }, operation: 'inserer', avant: null, apres: { id: 989999, page_id: null, sort_id: null, repere_id: n2.k, libelle: 'Zqxw rejeu un', libelle_cle: 'zqxw-rejeu-un', ordre: 5 } },
    ]);
    assert.ok(conflits.length >= 1);
    assert.ok(conflits.some((c) => /existe déjà/.test(c)), JSON.stringify(conflits));
    assert.equal(n2.un('SELECT 1 AS x FROM page WHERE id = ?', n2.page.id)?.x, 1, 'le lot en conflit n’a rien écrit : la page est encore là');
    assert.equal(n2.un('SELECT count(*) AS n FROM synonyme WHERE page_id = ?', n2.page.id).n, 2, 'et ses synonymes avec elle');
  } finally {
    n2.db.close();
  }
});
