// Migration 0166 (chantier 9, PR 2 ; relecture du 2026-12-14, constat C5 ; décision R375 et décision R402 « Rendre depuis valeurs ») :
// un fait, un seul endroit, dans les dons raciaux.
//   - le descriptif d'une ethnie qui a un don est celui du don : quatre déclencheurs refusent d'écrire les deux, un seul don par ethnie, v_ethnie_descriptif rend l'un ou l'autre ;
//   - les cellules d'un tableau en panneaux que l'ethnie de la ligne porte déjà (race_don_tableau_colonne.derive) se rendent par v_race_don_tableau_cellule.
// Le test ne lit aucun contenu : il bâtit la structure de data/schema.sql et y pose des lignes d'essai (races et ethnies fictives, aucune règle). Le rejeu de la
// migration sur l'extrait du jour est passé par `db:controler-migrations` (schéma obtenu = data/schema.sql, clés étrangères intactes).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { trouverRacine } from '../src/lib/donnees.mjs';

const SCHEMA = readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8');
const MIGRATION = readFileSync(join(trouverRacine(), 'data', 'migrations', '0166-races-un-fait-un-endroit.sql'), 'utf8');
const SRC = { origine: 'races', source_ref: 'essai' };

/** Une base à la structure courante, clés étrangères suspendues (les parents ne sont pas posés), avec une race à tableau et une race à dons. */
function base() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(SCHEMA);
  const ins = (table, ligne) => {
    const cles = Object.keys(ligne);
    db.prepare(`INSERT INTO ${table} (${cles.join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`).run(...Object.values(ligne));
  };
  const ethnie = (n, extra = {}) => ins('ethnie', { id: `races/essai#ethnie:e${n}`, race_id: 'races/essai', slug: `e${n}`, nom: `Essai ${n}`, ordre: n, race_brut: 'Essai', ...SRC, ...extra });
  return { db, ins, ethnie };
}
const E = (n) => `races/essai#ethnie:e${n}`;
const don = (n, ethnie, texte = 'texte du don') => ({ id: `races/essai#don:d${n}`, race_id: 'races/essai', slug: `d${n}`, rang: n, forme: 'ethnie', etiquette: `Don ${n}`, texte, ethnie_id: ethnie, ...SRC });
const refuse = (fn) => assert.throws(fn, /ethnie_descriptif_deja_dans_le_don/);

test('un don par ethnie : race_don_ethnie est unique (les dons sans ethnie restent libres)', () => {
  const { ins, ethnie } = base();
  ethnie(1);
  ins('race_don', don(1, E(1)));
  assert.throws(() => ins('race_don', don(2, E(1))), /UNIQUE/);
  ins('race_don', { ...don(3, null), forme: 'unique', etiquette: null, nom: 'Sans ethnie' });
  ins('race_don', { ...don(4, null), forme: 'unique', etiquette: null, nom: 'Aussi sans ethnie' });
});

test('descriptif et don de la même ethnie : les quatre déclencheurs refusent d’écrire les deux', () => {
  const { db, ins, ethnie } = base();
  ethnie(1);
  ethnie(2, { descriptif: 'descriptif propre' });
  ins('race_don', don(1, E(1)));
  // l'ethnie a un don : pas de descriptif, à l'insertion comme à la modification
  refuse(() => db.prepare('UPDATE ethnie SET descriptif = ? WHERE id = ?').run('x', E(1)));
  ethnie(4, { descriptif: 'x' });
  refuse(() => ins('race_don', don(4, E(4))));
  // une ethnie qui a déjà un don n'admet pas non plus un descriptif à l'insertion de sa ligne (don posé avant l'ethnie)
  ins('race_don', don(6, E(6)));
  refuse(() => ethnie(6, { descriptif: 'x' }));
  // un don déplacé vers une ethnie qui a un descriptif
  refuse(() => db.prepare('UPDATE race_don SET ethnie_id = ? WHERE id = ?').run(E(2), don(1).id));
  // et l'ordre qui marche : vider l'ethnie, puis lui donner un don ; vider le descriptif d'une ethnie qui a un don reste permis
  ethnie(5);
  ins('race_don', don(5, E(5)));
  db.prepare('UPDATE ethnie SET descriptif = NULL WHERE id = ?').run(E(1));
  db.prepare('UPDATE ethnie SET descriptif = NULL WHERE id = ?').run(E(2));
  db.prepare('UPDATE race_don SET ethnie_id = ? WHERE id = ?').run(E(2), don(1).id);
});

test('v_ethnie_descriptif : le texte du don quand l’ethnie en a un, sinon son descriptif ; une ligne par ethnie', () => {
  const { db, ins, ethnie } = base();
  ethnie(1);
  ethnie(2, { descriptif: 'descriptif propre' });
  ethnie(3);
  ins('race_don', don(1, E(1), 'texte du don'));
  const lire = Object.fromEntries(db.prepare('SELECT * FROM v_ethnie_descriptif').all().map((r) => [r.ethnie_id, r]));
  assert.equal(Object.keys(lire).length, 3);
  assert.equal(lire[E(1)].descriptif, 'texte du don');
  assert.equal(lire[E(1)].don_id, don(1).id);
  assert.equal(lire[E(2)].descriptif, 'descriptif propre');
  assert.equal(lire[E(2)].don_id, null);
  assert.equal(lire[E(3)].descriptif, null);
  // le texte du don se modifie sur le don : la vue suit
  db.prepare('UPDATE race_don SET texte = ? WHERE id = ?').run('texte changé', don(1).id);
  assert.equal(db.prepare('SELECT descriptif FROM v_ethnie_descriptif WHERE ethnie_id = ?').get(E(1)).descriptif, 'texte changé');
});

test('v_race_don_tableau_cellule : cellules rendues depuis l’ethnie de la ligne (colonne `derive`), cellules stockées intactes, la stockée l’emporte', () => {
  const { db, ins, ethnie } = base();
  ethnie(1, { libelle: 'Magie A', bonus_ap: 1, bonus_am: 3 });
  ethnie(2, { libelle: 'Magie B', bonus_ap: 0, bonus_am: 4 });
  ethnie(3, { libelle: null, bonus_ap: null, bonus_am: null });
  ins('ethnie_resistance', { ethnie_id: E(1), rang: 1, cible_etat_id: 'etats/essai', cible_brut: 'Brûlure', valeur: 1, ...SRC });
  ins('ethnie_resistance', { ethnie_id: E(2), rang: 1, cible_etat_id: 'etats/essai', cible_brut: 'Gel', valeur: 1, ...SRC });
  ins('ethnie_resistance', { ethnie_id: E(2), rang: 2, cible_etat_id: 'etats/essai', cible_brut: 'Peur', valeur: 1, ...SRC });
  [['libelle', 'Magie innée'], ['ap_am', 'AP/AM'], [null, 'Stockée'], ['resistance', 'Résistance']].forEach(([derive, libelle], i) =>
    ins('race_don_tableau_colonne', { race_id: 'races/essai', rang: i + 1, libelle, derive, ...SRC }));
  [1, 2, 3].forEach((n) => ins('race_don_tableau_ligne', { race_id: 'races/essai', rang: n, ethnie_id: E(n), ...SRC }));
  const cellule = (ligne, colonne, valeur) => ins('race_don_tableau_cellule', { race_id: 'races/essai', ligne, colonne, valeur, ...SRC });
  cellule(1, 3, '5% A'); cellule(2, 3, '5% B'); cellule(3, 3, '5% parmi les autres');
  cellule(3, 4, 'Au choix parmi les autres');   // ligne sans résistance typée : la cellule stockée reste (R124)
  const vue = Object.fromEntries(db.prepare('SELECT * FROM v_race_don_tableau_cellule').all().map((r) => [`${r.ligne}.${r.colonne}`, r]));
  assert.deepEqual(Object.keys(vue).sort(), ['1.1', '1.2', '1.3', '1.4', '2.1', '2.2', '2.3', '2.4', '3.3', '3.4']);
  assert.equal(vue['1.1'].valeur, 'Magie A');
  assert.equal(vue['1.2'].valeur, '1AP/3AM');
  assert.equal(vue['2.2'].valeur, '0AP/4AM');
  assert.equal(vue['1.4'].valeur, 'Brûlure');
  assert.equal(vue['2.4'].valeur, 'Gel', 'la résistance de rang 1 seule');
  assert.equal(vue['3.4'].valeur, 'Au choix parmi les autres');
  assert.equal(vue['3.4'].derivee, 0);
  assert.equal(vue['1.3'].derivee, 0);
  assert.equal(vue['1.1'].derivee, 1);
  // rien n'est rendu pour une valeur absente : l'ethnie sans libellé ni bonus n'a ni cellule 3.1 ni 3.2
  assert.equal(vue['3.1'], undefined);
  assert.equal(vue['3.2'], undefined);
  // la cellule stockée l'emporte sur la dérivée, et n'est jamais doublée
  cellule(1, 1, 'Écriture stockée');
  const premiere = db.prepare('SELECT valeur, derivee FROM v_race_don_tableau_cellule WHERE ligne = 1 AND colonne = 1').all();
  assert.deepEqual(premiere.map((r) => [r.valeur, r.derivee]), [['Écriture stockée', 0]]);
});

test('colonne `derive` : seuls les trois codes sont admis, NULL = colonne stockée', () => {
  const { ins } = base();
  ins('race_don_tableau_colonne', { race_id: 'races/essai', rang: 1, libelle: 'Stockée', ...SRC });
  assert.throws(() => ins('race_don_tableau_colonne', { race_id: 'races/essai', rang: 2, libelle: 'x', derive: 'autre', ...SRC }), /CHECK/);
});

test('la migration ne porte que de la structure : ses seuls littéraux sont des codes (derive, messages) et deux jetons d’affichage', () => {
  assert.ok(!/INSERT\s+INTO/i.test(MIGRATION), 'aucun INSERT : aucune valeur nouvelle');
  assert.match(MIGRATION, /UPDATE ethnie SET descriptif = NULL WHERE EXISTS/);
  assert.match(MIGRATION, /DELETE FROM race_don_tableau_cellule/);
});
