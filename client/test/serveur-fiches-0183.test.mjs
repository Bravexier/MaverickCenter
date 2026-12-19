// Le service des fiches après la migration 0183 (relecture du 2026-12-14, F5, F11, F12 ; data/migrations/0183-fiches-sort-prepare-objets-portrait.sql, test de la
// structure : test/db-0183-fiches-enregistrees.test.mjs) : le sort préparé, le sac et la ceinture, le portrait changent de table, le JSON d'une fiche (API des fiches)
// reste le même — mêmes clés, mêmes valeurs, même `version`. Sur une base remplie : une fiche enregistrée puis relue (sort préparé en Mode Hyper et au 100 % avec sa
// réussite critique, objets du catalogue sous leur nom ou sous un nom libre, quantité 0 à la ceinture, portrait cadré) ; « lâcher le sort » ; le nom du catalogue qui
// suit un renommage, puis le retrait d'une ressource (R42, R60) ; la copie d'un prétiré (R320) ; la reconstruction d'une base d'avant, le repli sur elle et la
// synchro des fiches d'une production restée au schéma 182 (R405). Aucune valeur de règle n'est figée : les ids se lisent dans les règles d'import.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { appelantDe, copierUnPretire, enregistrerFiche, lireFiche } from '../serveur/fiches.mjs';
import { detacherDesFiches } from '../serveur/fiches-retraits.mjs';
import { synchroniserLesFiches } from '../scripts/synchro-fiches-lib.mjs';
import { CHAMP_VERSION, COLONNES_DU_SERVICE, ficheVide } from '../src/lib/fiche-format.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { enBaseDAvant0183 } from './aide-base-d-avant-0183.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const IMAGES = JSON.parse(readFileSync(new URL('./fixtures/portraits.json', import.meta.url), 'utf8'));
const REGLES = cheminDImport();
const INSTANT = '2026-12-19T10:00:00Z';
const CHAMPS_DU_SORT = ['sort_id', 'rang', 'niveau_maitrise', 'prepare', 'prepare_jet', 'prepare_posture_id', 'prepare_hyper', 'prepare_cent', 'prepare_critique'];

/** Ce que les règles d'import donnent à la fiche d'essai : deux sorts, une posture, deux ressources du catalogue (lus par id, jamais cités). */
function lesIds() {
  const r = new DatabaseSync(REGLES, { readOnly: true });
  try {
    const sorts = r.prepare('SELECT id FROM sort ORDER BY id LIMIT 2').all().map((x) => x.id);
    const posture = r.prepare('SELECT id FROM posture ORDER BY id LIMIT 1').get().id;
    const ressources = r.prepare('SELECT id, nom FROM ressource WHERE nom IS NOT NULL ORDER BY id LIMIT 2').all().map((x) => ({ ...x }));
    return { sorts, posture, ressources };
  } finally {
    r.close();
  }
}
const IDS = lesIds();

/** La fiche d'essai : tout ce que les trois tables portent, sous la forme du JSON des fiches. */
function ficheComplete(nom = 'Essai 0183') {
  const [a, b] = IDS.sorts;
  const [r1, r2] = IDS.ressources;
  return {
    ...ficheVide(nom),
    sorts: [
      { sort_id: a, rang: 1, niveau_maitrise: 1, prepare: 1, prepare_jet: 57, prepare_posture_id: IDS.posture, prepare_hyper: 1, prepare_cent: 1, prepare_critique: 10 },
      { sort_id: b, rang: 2, niveau_maitrise: 0, prepare: 0, prepare_jet: null, prepare_posture_id: null, prepare_hyper: 0, prepare_cent: 0, prepare_critique: null },
    ],
    // un objet du catalogue sous son nom, un objet hors catalogue, un objet du catalogue sous un autre nom
    inventaire: [
      { rang: 1, nom: r1.nom, quantite: 2, ressource_id: r1.id },
      { rang: 2, nom: 'Corde de l’essai', quantite: 1, ressource_id: null },
      { rang: 3, nom: 'Nom écrit sur la fiche', quantite: 3, ressource_id: r2.id },
    ],
    // quantité 0 : un carquois vide (R89)
    ceinture: [{ rang: 1, nom: r1.nom, quantite: 0, ressource_id: r1.id }, { rang: 3, nom: 'Gourde de l’essai', quantite: 1, ressource_id: null }],
    portrait: IMAGES.webp, portrait_x: 0.25, portrait_y: 0.75, portrait_zoom: 1.5,
  };
}

function nouvelleBase(t, nom) {
  const dossier = dossierTemporaire('fiches-0183', { t });
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier: join(dossier, nom) });
  return { dossier, chemin, base: ouvrirBaseVivante(chemin) };
}
/** Le même JSON que celui de la fiche d'essai, sans ce que le service pose (version, dates, identifiant). */
const sansLeService = (f) => {
  const c = { ...f };
  for (const k of [...COLONNES_DU_SERVICE, CHAMP_VERSION]) delete c[k];
  return c;
};
const lignes = (base, sql, ...p) => base.prepare(sql).all(...p).map((l) => ({ ...l }));

test('0183 : une fiche enregistrée est relue à l’identique — sort préparé, sac, ceinture, portrait ; chaque chose dans sa table, le nom du catalogue jamais recopié', (t) => {
  const { base } = nouvelleBase(t, 'a');
  const entree = ficheComplete();
  const { personnage: p } = enregistrerFiche(base, entree);
  // le JSON : mêmes champs, mêmes valeurs (le sac et la ceinture avec le nom du catalogue relu)
  for (const cle of ['sorts', 'inventaire', 'ceinture', 'portrait', 'portrait_x', 'portrait_y', 'portrait_zoom']) assert.deepEqual(p[cle], entree[cle], cle);
  assert.deepEqual(Object.keys(p.sorts[0]), CHAMPS_DU_SORT, 'les six champs du sort préparé, à la suite des trois du sort');
  assert.deepEqual(Object.keys(p.inventaire[0]), ['rang', 'nom', 'quantite', 'ressource_id']);
  const cles = Object.keys(p);
  assert.equal(cles[cles.indexOf('posture_id') + 1], 'portrait', 'le portrait garde sa place dans la fiche (la `version` reste celle d’avant)');
  assert.deepEqual(lireFiche(base, p.id), p, 'relue à l’identique');

  // les tables : une ligne de préparation pour le seul sort préparé ; un objet du catalogue au nom du catalogue n'a pas de nom
  assert.deepEqual(lignes(base, 'SELECT sort_id, jet, hyper, cent, critique FROM personnage_sort_prepare WHERE personnage_id = ?', p.id),
    [{ sort_id: IDS.sorts[0], jet: 57, hyper: 1, cent: 1, critique: 10 }]);
  assert.deepEqual(lignes(base, 'SELECT lieu, rang, nom FROM personnage_objet WHERE personnage_id = ? ORDER BY lieu, rang', p.id), [
    { lieu: 'ceinture', rang: 1, nom: null }, { lieu: 'ceinture', rang: 3, nom: 'Gourde de l’essai' },
    { lieu: 'sac', rang: 1, nom: null }, { lieu: 'sac', rang: 2, nom: 'Corde de l’essai' }, { lieu: 'sac', rang: 3, nom: 'Nom écrit sur la fiche' },
  ]);
  assert.deepEqual(lignes(base, 'SELECT x, y, zoom FROM personnage_portrait WHERE personnage_id = ?', p.id), [{ x: 0.25, y: 0.75, zoom: 1.5 }]);

  // une liste remplace la sienne seulement : le sac réécrit laisse la ceinture
  const r = enregistrerFiche(base, { version: p.version, inventaire: [{ rang: 1, nom: 'Seul objet', quantite: 1 }] }, { id: p.id });
  assert.deepEqual(r.personnage.inventaire, [{ rang: 1, nom: 'Seul objet', quantite: 1, ressource_id: null }]);
  assert.deepEqual(r.personnage.ceinture, entree.ceinture);
  // le nom est obligatoire, comme avant
  assert.throws(() => enregistrerFiche(base, { version: r.personnage.version, ceinture: [{ rang: 2, quantite: 1 }] }, { id: p.id }),
    (e) => e.statut === 400 && e.details.problemes.includes('ceinture[0] : « nom » est obligatoire'));
});

test('0183 : « Lâcher le sort » n’est plus de ligne ; un autre sort préparé remplace le premier ; le portrait retiré emporte son cadrage', (t) => {
  const { base } = nouvelleBase(t, 'b');
  const { personnage: p } = enregistrerFiche(base, ficheComplete());
  const sorts = p.sorts.map((s) => ({ ...s }));
  const lacher = enregistrerFiche(base, { version: p.version, sorts: sorts.map((s) => ({ ...s, prepare: 0, prepare_jet: null, prepare_posture_id: null, prepare_hyper: 0, prepare_cent: 0, prepare_critique: null })) }, { id: p.id });
  assert.deepEqual(lacher.personnage.sorts.map((s) => s.prepare), [0, 0]);
  assert.equal(lignes(base, 'SELECT * FROM personnage_sort_prepare WHERE personnage_id = ?', p.id).length, 0);
  // préparer le second : un seul par fiche (une clé primaire), la même fiche en refuse deux
  const autre = lacher.personnage.sorts.map((s, i) => (i === 1 ? { ...s, prepare: 1, prepare_jet: 12 } : s));
  const deux = autre.map((s) => ({ ...s, prepare: 1 }));
  assert.throws(() => enregistrerFiche(base, { version: lacher.personnage[CHAMP_VERSION], sorts: deux }, { id: p.id }), (e) => e.statut === 400 && e.details.problemes.some((x) => /un seul sort préparé par fiche/.test(x)));
  const prepare = enregistrerFiche(base, { version: lacher.personnage[CHAMP_VERSION], sorts: autre }, { id: p.id });
  assert.deepEqual(prepare.personnage.sorts.map((s) => [s.prepare, s.prepare_jet]), [[0, null], [1, 12]]);
  // un sort non préparé ne garde rien de la préparation (refus comme avant), la case 100 % exige le Mode Hyper
  for (const plus of [{ prepare_hyper: 1 }, { prepare_critique: 5 }, { prepare_jet: 40 }, { prepare: 1, prepare_cent: 1 }]) {
    const sortsRefuses = prepare.personnage.sorts.map((s, i) => (i === 0 ? { ...s, ...plus } : s));
    assert.throws(() => enregistrerFiche(base, { version: prepare.personnage[CHAMP_VERSION], sorts: sortsRefuses }, { id: p.id }), (e) => e.statut === 400, JSON.stringify(plus));
  }
  assert.deepEqual(lireFiche(base, p.id), prepare.personnage, 'rien n’est écrit par un refus');
  // le portrait : retiré, il n'y a plus de ligne, ses quatre champs relus à null ; un cadrage seul ne s'enregistre nulle part
  const sans = enregistrerFiche(base, { version: prepare.personnage[CHAMP_VERSION], portrait: null }, { id: p.id });
  assert.deepEqual([sans.personnage.portrait, sans.personnage.portrait_x, sans.personnage.portrait_y, sans.personnage.portrait_zoom], [null, null, null, null]);
  assert.equal(lignes(base, 'SELECT * FROM personnage_portrait WHERE personnage_id = ?', p.id).length, 0);
});

test('0183 : le nom d’un objet du catalogue suit son renommage ; une ressource retirée du catalogue (R42, R60) laisse l’objet sous son nom, sa note datée', (t) => {
  const { base } = nouvelleBase(t, 'c');
  const { personnage: p } = enregistrerFiche(base, ficheComplete());
  const [r1, r2] = IDS.ressources;
  base.prepare('UPDATE ressource SET nom = ? WHERE id = ?').run('Nom renommé de l’essai', r1.id);
  const apres = lireFiche(base, p.id);
  assert.equal(apres.inventaire[0].nom, 'Nom renommé de l’essai', 'le nom du catalogue suit');
  assert.equal(apres.ceinture[0].nom, 'Nom renommé de l’essai');
  assert.equal(apres.inventaire[2].nom, 'Nom écrit sur la fiche', 'un nom écrit sur la fiche ne suit pas');
  // le retrait : le nom d'alors est écrit, puis le lien part ; l'objet au nom écrit garde le sien ; une note le dit
  const acc = detacherDesFiches(base, [r1.id, r2.id]);
  const d = lireFiche(base, p.id);
  assert.deepEqual(d.inventaire.map((o) => [o.nom, o.ressource_id]), [['Nom renommé de l’essai', null], ['Corde de l’essai', null], ['Nom écrit sur la fiche', null]]);
  assert.deepEqual(d.ceinture.map((o) => [o.nom, o.ressource_id]), [['Nom renommé de l’essai', null], ['Gourde de l’essai', null]]);
  assert.deepEqual(acc.get(p.id).retraits.map((x) => [x.nature, x.id, x.emplacement]).sort(),
    [['objet', r1.id, 'ceinture'], ['objet', r1.id, 'inventaire'], ['objet', r2.id, 'inventaire']].sort());
  assert.equal(lignes(base, 'SELECT count(*) AS n FROM personnage_objet WHERE personnage_id = ? AND ressource_id IS NOT NULL', p.id)[0].n, 0);
});

test('0183 : copier un prétiré (R320) copie le sort préparé, le sac, la ceinture et le portrait ; la copie se relit comme lui', (t) => {
  const { base } = nouvelleBase(t, 'd');
  poserUnCompte(base, 'u-copie', 'Joueuse', INSTANT, { niveau: 'joueur' });
  const { personnage: pretire } = enregistrerFiche(base, ficheComplete());
  const copie = copierUnPretire(base, pretire.id, appelantDe({ u: 'u-copie', n: 'joueur' }), { maintenant: new Date(INSTANT) });
  assert.deepEqual(sansLeService(lireFiche(base, copie.id, appelantDe({ u: 'u-copie', n: 'joueur' }))), sansLeService(pretire));
  for (const table of ['personnage_sort_prepare', 'personnage_objet', 'personnage_portrait']) {
    assert.equal(lignes(base, `SELECT count(*) AS n FROM ${table} WHERE personnage_id = ?`, copie.id)[0].n, lignes(base, `SELECT count(*) AS n FROM ${table} WHERE personnage_id = ?`, pretire.id)[0].n, table);
  }
});

test('0183 : une base vivante d’avant (schéma 182) est reprise à la reconstruction : la fiche est relue à l’identique, version comprise ; le service sait aussi s’en servir tel quel (repli)', (t) => {
  const dossier = dossierTemporaire('fiches-0183', { t });
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier: join(dossier, 'e') });
  const neuve = ouvrirBaseVivante(chemin);
  const { personnage: p } = enregistrerFiche(neuve, ficheComplete());
  neuve.close();
  enBaseDAvant0183(chemin);

  // le repli : la base d'avant sert telle quelle, le même JSON, et s'écrit encore
  const avant = ouvrirBaseVivante(chemin);
  // (les colonnes de la base d'essai sont ajoutées en fin de table : l'ordre des champs, donc la `version`, diffère de celui d'une vraie base d'avant)
  assert.deepEqual(sansLeService(lireFiche(avant, p.id)), sansLeService(p), 'la forme d’avant se lit comme la nouvelle');
  const reecrite = enregistrerFiche(avant, { version: lireFiche(avant, p.id).version, nom: 'Essai 0183 renommée', inventaire: [{ rang: 1, nom: 'Corde', quantite: 2 }], portrait_zoom: 2 }, { id: p.id });
  assert.deepEqual([reecrite.personnage.nom, reecrite.personnage.inventaire, reecrite.personnage.portrait_zoom, reecrite.personnage.sorts], ['Essai 0183 renommée', [{ rang: 1, nom: 'Corde', quantite: 2, ressource_id: null }], 2, p.sorts]);
  assert.equal(avant.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('personnage_objet', 'personnage_portrait', 'personnage_sort_prepare')").get().n, 0, 'la base d’avant n’a pas les nouvelles tables');
  avant.close();
  // (on remet la fiche d'essai dans sa forme d'avant pour la reconstruction)
  const retour = new DatabaseSync(chemin);
  retour.exec('PRAGMA foreign_keys = OFF');
  retour.prepare('DELETE FROM personnage_inventaire WHERE personnage_id = ?').run(p.id);
  retour.prepare('UPDATE personnage SET nom = ?, portrait_zoom = 1.5, modifie_le = ? WHERE id = ?').run(p.nom, p.modifie_le, p.id);
  const lignesDuSac = ficheComplete().inventaire.map((o) => [o.rang, o.nom, o.quantite, o.ressource_id]);
  for (const [rang, n, q, r] of lignesDuSac) retour.prepare('INSERT INTO personnage_inventaire (personnage_id, rang, nom, quantite, ressource_id) VALUES (?, ?, ?, ?, ?)').run(p.id, rang, n, q, r);
  retour.close();

  // la reconstruction (nouvelles règles) : les lignes passent dans les nouvelles tables, le JSON ne change pas
  const livraison = join(dossier, 'regles.db');
  const copieRegles = new DatabaseSync(REGLES, { readOnly: true });
  copieRegles.exec(`VACUUM INTO '${livraison.replaceAll("'", "''")}'`);
  copieRegles.close();
  const modif = new DatabaseSync(livraison);
  modif.exec("UPDATE race SET nom = nom || ' (suite)' WHERE id = (SELECT id FROM race ORDER BY id LIMIT 1)");
  modif.close();
  const r = preparerBaseVivante({ regles: livraison, dossier: join(dossier, 'e') });
  assert.equal(r.refaite, true);
  const base = ouvrirBaseVivante(chemin);
  try {
    assert.deepEqual(lireFiche(base, p.id), p, 'le JSON de la fiche, version comprise, est celui d’avant la migration');
    assert.deepEqual(lignes(base, 'SELECT sort_id, jet, hyper, cent, critique FROM personnage_sort_prepare WHERE personnage_id = ?', p.id), [{ sort_id: IDS.sorts[0], jet: 57, hyper: 1, cent: 1, critique: 10 }]);
    assert.equal(lignes(base, "SELECT count(*) AS n FROM sqlite_master WHERE name IN ('personnage_inventaire', 'personnage_ceinture')")[0].n, 0);
    assert.deepEqual(lignes(base, "SELECT nom FROM personnage_objet WHERE personnage_id = ? AND lieu = 'sac' AND rang IN (1, 3) ORDER BY rang", p.id), [{ nom: null }, { nom: 'Nom écrit sur la fiche' }]);
    assert.equal(lignes(base, 'PRAGMA foreign_key_check').length, 0);
  } finally {
    base.close();
  }
});

test('0183 : la synchro des fiches (R405) reprend une production restée au schéma 182, et une production au schéma 183 (le sort préparé, fille d’une fille)', (t) => {
  const dossier = dossierTemporaire('fiches-0183', { t });
  for (const [forme, ancienne] of [['183', false], ['182', true]]) {
    const prod = join(dossier, `prod-${forme}`);
    const dev = join(dossier, `dev-${forme}`);
    const { chemin: cProd } = preparerBaseVivante({ regles: REGLES, dossier: prod });
    const { chemin: cDev } = preparerBaseVivante({ regles: REGLES, dossier: dev });
    const base = ouvrirBaseVivante(cProd);
    const { personnage: p } = enregistrerFiche(base, ficheComplete(`Synchro ${forme}`));
    base.close();
    if (ancienne) enBaseDAvant0183(cProd);
    const rapport = synchroniserLesFiches({ prod: cProd, dev: cDev, trace: join(dossier, `trace-${forme}.json`), maintenant: new Date(INSTANT) });
    assert.deepEqual([rapport.creees.map((f) => f.id), rapport.non_copiees, rapport.tables_de_la_production_ignorees, rapport.colonnes_ignorees], [[p.id], [], [], {}], forme);
    const apres = ouvrirBaseVivante(cDev);
    try {
      assert.deepEqual(lireFiche(apres, p.id), p, `la fiche synchronisée (production au schéma ${forme}) est relue à l’identique`);
    } finally {
      apres.close();
    }
  }
});
