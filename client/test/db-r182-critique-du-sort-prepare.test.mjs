// Décision R182 du propriétaire (2026-10-30), suite de R180 (réussite critique) : réponses à Q89, Q90 et Q91 (docs/sql/a-valider.md).
// Migration data/migrations/0089-r182-critique-du-sort-prepare.sql (la colonne est devenue personnage_sort_prepare.critique à la migration 0183 : la ligne de
// cette table n'existe que pour le sort préparé, plus de contrainte « seulement sur le sort préparé ») :
//   - personnage_sort.prepare_critique : le N de « Réussite critique : 1 à N (figée à la préparation) », de 1, le bas de la plage « 1 à N » (un
//     accessoire maudit retire de la réussite critique, R180 et R54 : Concentration peut n'avoir que 1 à 4), à 15 (regle_constante
//     'critique.plafond'), seulement sur le sort préparé, NULL tant qu'il n'est pas noté (Q91 : « c'est le critique au moment de la préparation qui
//     va taper quand le sort est relaché ») ;
//   - posture_critique sans ligne 'don_de_posture' : « Sci du Crit » n'est que mentionné sur la fiche, jamais compté (Q90 : « Tout jet d'attaque au
//     corps à corps », armes de contact seulement, jamais un sort).
// Pages du guide passées par db:sync-pages : l'échec critique au-delà de 95 % (Q89) et le paragraphe « Le sort préparé ». Les écritures se font dans
// une COPIE de la base construite, jamais dans var/maverick.db ni dans data/rows. Les textes (pages du guide, effet et remarque des dons) sont
// modifiables sur le site de dev, source de ce qu'il modifie : ceux que la décision a fait écrire se lisent dans l'état d'import
// (test/aide-base-d-import.mjs) ; le moteur (Sci du Crit mentionné, jamais compté ; plage figée du sort préparé) : test/fiche-critique.test.mjs,
// test/fiche-critique-sort-prepare.test.mjs.
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { cheminBase, ouvrirBase } from '../src/lib/donnees.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';
import { texteDImport } from './aide-base-d-import.mjs';

const BORNES = 'personnage_sort_prepare_critique_bornes';
const INSTANT = '2026-10-30T12:00:00Z';
const db = ouvrirBase({ sansExemples: false });
const corpsDImport = (id) => texteDImport('page', { id }, 'corps_md');
const constante = (id) => db.prepare('SELECT valeur FROM regle_constante WHERE id = ?').get(id).valeur;

/** Une copie de la base construite, ouverte en écriture, fermée à la fin du test `t`, avec un prétiré minimal `p` et deux de ses sorts. */
function copie(t) {
  const chemin = fichierTemporaire('maverick.db', 'r182-critique', { t });
  copyFileSync(cheminBase({ sansExemples: false }), chemin);
  const base = new DatabaseSync(chemin);
  base.exec('PRAGMA foreign_keys = ON');
  t.after(() => base.close());
  base.prepare(`INSERT INTO personnage (id, nature, proprietaire_id, visibilite, nom, mode_classe, xp, alignement_loyal, alignement_chaotique,
    alignement_bon, alignement_mauvais, bourse_pp, bourse_ro, bourse_rf, ambidextrie, cree_le, modifie_le)
    VALUES ('p', 'pretire', NULL, 'tous', 'Essai R182 sort préparé', 'mono', 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)`).run(INSTANT, INSTANT);
  const [a, b] = base.prepare('SELECT id FROM sort ORDER BY id LIMIT 2').all().map((s) => s.id);
  return { base, a, b };
}

/** Insère le sort `sortId` au rang `rang` de la fiche `p` ; avec `plus`, c'est le sort préparé (une ligne de personnage_sort_prepare avec ces colonnes). */
function inserer(base, sortId, rang, plus = null) {
  base.prepare('INSERT INTO personnage_sort (personnage_id, sort_id, rang, niveau_maitrise) VALUES (?, ?, ?, 0)').run('p', sortId, rang);
  if (!plus) return;
  const ligne = { personnage_id: 'p', sort_id: sortId, ...plus };
  const cols = Object.keys(ligne);
  base.prepare(`INSERT INTO personnage_sort_prepare (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...Object.values(ligne));
}
const critiqueDe = (base, sortId) => base.prepare('SELECT critique FROM personnage_sort_prepare WHERE personnage_id = ? AND sort_id = ?').get('p', sortId)?.critique;

test('R182 : personnage_sort_prepare finit par critique (INTEGER, nullable, sans défaut), sa contrainte de bornes nommée ; les tables des fiches sont vides', () => {
  const colonnes = db.prepare('PRAGMA table_xinfo(personnage_sort_prepare)').all();
  assert.deepEqual({ ...colonnes.at(-1) }, { cid: colonnes.length - 1, name: 'critique', type: 'INTEGER', notnull: 0, dflt_value: null, pk: 0, hidden: 0 });
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'personnage_sort_prepare'").get().sql;
  assert.ok(sql.includes(`CONSTRAINT ${BORNES} CHECK (critique IS NULL OR critique BETWEEN 1 AND 15)`));
  assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_sort_prepare').get().n, 0);
});

test('R182 : la borne haute écrite dans le CHECK est le plafond de regle_constante (critique.plafond) : une constante changée demande une migration', () => {
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'personnage_sort_prepare'").get().sql;
  const [, min, max] = /critique BETWEEN (\d+) AND (\d+)/.exec(sql);
  assert.equal(Number(max), constante('critique.plafond'));
  // la borne basse est le bas de la plage « 1 à N », pas critique.base : un accessoire maudit la fait descendre sous la base (R180, R54)
  assert.deepEqual([Number(min), Number(max)], [1, 15]);
});

test('R182 : la plage figée se note de 1 à 15 (4 avec un accessoire maudit, R180) sur la ligne du sort préparé ; NULL tant qu’elle ne l’est pas ; « Lâcher le sort » retire la ligne', (t) => {
  const { base, a, b } = copie(t);
  // le sort et sa préparation s'insèrent en deux ordres : un refus de la préparation laisse le sort, retiré ici
  const refusee = (plus, message, quoi) => {
    assert.throws(() => inserer(base, b, 9, plus), { message }, quoi);
    base.prepare('DELETE FROM personnage_sort WHERE sort_id = ?').run(b);
  };
  refusee({ critique: 16 }, `CHECK constraint failed: ${BORNES}`, 'au-delà du plafond de 15');
  refusee({ critique: 0 }, `CHECK constraint failed: ${BORNES}`, 'zéro, sous le bas de la plage « 1 à N »');
  refusee({ critique: 7.5 }, /cannot store REAL value in INTEGER column personnage_sort_prepare\.critique/, 'un nombre non entier (STRICT)');
  inserer(base, a, 1);
  assert.equal(critiqueDe(base, a), undefined, 'sort non préparé : pas de ligne de préparation');
  for (const n of [1, 4, 5, 15]) {   // 4 : Concentration avec un accessoire maudit (−1 %, R180, R54), que le moteur écrit
    base.prepare('DELETE FROM personnage_sort WHERE sort_id = ?').run(b);   // la ligne de préparation part avec son sort (clé étrangère en cascade)
    inserer(base, b, 2, { jet: 42, critique: n });
    assert.equal(critiqueDe(base, b), n, `N = ${n}`);
  }
  // préparé sans plage notée (une fiche d'avant 0089) : accepté
  base.prepare('UPDATE personnage_sort_prepare SET critique = NULL WHERE sort_id = ?').run(b);
  assert.equal(critiqueDe(base, b), null);
  // « Lâcher le sort » : plus de ligne (plus de plage à vider)
  base.prepare('DELETE FROM personnage_sort_prepare WHERE sort_id = ?').run(b);
  assert.equal(critiqueDe(base, b), undefined);
});

test('R182 (Q90) : posture_critique n’a plus aucune ligne de don de posture ; son CHECK refuse « don_de_posture » ; les lignes de la posture restent', (t) => {
  assert.equal(db.prepare("SELECT count(*) AS n FROM posture_critique WHERE bonus <> 'posture'").get().n, 0);
  assert.deepEqual(db.prepare('SELECT DISTINCT bonus FROM posture_critique').all().map((r) => r.bonus), ['posture']);
  assert.equal(db.prepare('SELECT count(*) AS n FROM posture_critique').get().n, 8, 'Offensif sur six jets, Défensif sur Esquive et Parade (R180)');
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'posture_critique'").get().sql;
  assert.ok(sql.includes("CHECK (bonus IN ('posture'))"), sql);
  const { base } = copie(t);
  assert.throws(() => base.prepare("INSERT INTO posture_critique (posture_id, bonus, competence_id) VALUES ('guide/postures#posture:offensif', 'don_de_posture', 'arme-legere')").run(),
    { message: /CHECK constraint failed: bonus IN/ });
  // le don lui-même ne change pas : son texte reste tel quel (mentionné sur la fiche), à l'import
  assert.equal(texteDImport('capacite', { id: 'capacites/martiale-sci-du-crit' }, 'effet'), '(Posture Offensif)\nAugmente la réussite critique de +5%.');
});

test('R182 (Q89, Q91) : le guide dit l’échec critique au-delà de 95 % et le sort préparé (critique de la préparation, Double coup), décisions citées', () => {
  // « Les quatre résultats » de « Réussir une action » est devenu la page « Réussites / échecs / critiques » (R184, migration 0091) ; textes de l'import
  const critiques = corpsDImport('guide/reussites-echecs-et-critiques');
  const ECHEC = 'C’est vrai même pour un score au-delà de 95 % : de 96 à 100, le jet reste un échec critique.';
  assert.ok(critiques.includes(ECHEC));
  const debut = critiques.indexOf('## L’échec critique : de 96 à 100');
  assert.ok(debut >= 0);
  const section = critiques.slice(debut);
  assert.ok(section.includes(ECHEC), 'dans la section « L’échec critique : de 96 à 100 »');
  const magie = corpsDImport('guide/la-magie-en-jeu');
  const lancer = magie.slice(magie.indexOf('## Lancer un sort'), magie.indexOf('## Ce que coûte un sort'));
  assert.ok(lancer.includes('### Le sort préparé'), 'sous « Lancer un sort »');
  for (const phrase of [
    'Le Mage Rouge et le Mage Vert préparent un sort dans la main',
    'Le jet se fait et se note à la préparation, et la cible se défend contre ce nombre.',
    'La réussite critique est celle du moment de la préparation, et c’est elle qui compte au relâchement.',
    'Avec « Double coup » (niveau 20), le même sort se relâche à chaque coup, au corps à corps pour le Mage Rouge, à distance pour le Mage Vert',
    'seul le premier relâchement peut être un critique, les suivants sont fixés à 40 de réussite, et le {{chakra|chakra}} se consomme à chaque sort.',
  ]) assert.ok(lancer.includes(phrase), phrase);
  const sources = (id) => db.prepare(`SELECT s.texte FROM page_source ps JOIN source s ON s.id = ps.source_id WHERE ps.page_id = ?`).all(id).map((r) => r.texte).join('\n');
  for (const r of ['R115', 'R179', 'R182']) assert.match(sources('guide/la-magie-en-jeu'), new RegExp(`\\b${r}\\b`), r);
  assert.match(sources('guide/reussir-une-action'), /\bR182\b/);
  // la remarque citée de Double coup (Classe Maverick V7) que le guide reprend, intacte (à l'import)
  for (const id of ['capacites/mage-rouge-double-coup', 'capacites/mage-vert-double-coup']) {
    assert.ok(texteDImport('capacite', { id }, 'remarque')
      .startsWith("Dans le cas d'un critique, ce sera que pour le premier coup, les prochains c'est fixé à 40 de réussite."), id);
  }
});
