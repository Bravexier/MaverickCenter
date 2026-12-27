// Les bonus chiffrés d'un don (table don_bonus, décision R502), côté vocabulaire : lib/don-bonus.mjs dit ce qu'un bonus peut changer et quand il compte, comme
// les contraintes de data/schema.sql l'admettent, et l'écrit en une ligne (résumé d'une opération, formulaire, note de version). Lignes d'essai sur la structure
// de data/schema.sql, aucun contenu lu.
//   node --test test/don-bonus.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { CIBLES_DES_BONUS, CONDITIONS_DES_BONUS, GENRES_D_ARMES, MESURES_DES_BONUS, ZONES_DES_BONUS, cibleDuBonus, conditionDuBonus, sujetDuBonus, texteDuBonus } from '../src/lib/don-bonus.mjs';

const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
db.exec(readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8'));

/** Les valeurs qu'une contrainte « colonne IN (…) » de don_bonus admet, lues dans la définition de la table. */
const admises = (contrainte) => {
  const { sql } = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'don_bonus'").get();
  const liste = new RegExp(`CONSTRAINT ${contrainte} CHECK \\(\\w+ IN \\(([^)]*)\\)`).exec(sql);
  assert.ok(liste, `${contrainte} : la liste des valeurs admises`);
  return [...liste[1].matchAll(/'([^']*)'/g)].map((m) => m[1]).sort();
};
/** Cette ligne d'essai passe-t-elle les contraintes de la table ? Rien ne reste en base. */
const passe = (valeurs) => {
  const o = { capacite_id: 'don', ...valeurs };
  const noms = Object.keys(o);
  db.exec('BEGIN');
  try {
    db.prepare(`INSERT INTO don_bonus (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => o[n]));
    return true;
  } catch (e) {
    assert.match(String(e.message), /CHECK constraint failed/);
    return false;
  } finally {
    db.exec('ROLLBACK');
  }
};

test('R502 : le vocabulaire d’un bonus est celui que la table admet, sans valeur en double et chacune avec son nom', () => {
  assert.deepEqual(CIBLES_DES_BONUS.map((c) => c.valeur).sort(), admises('don_bonus_cible'));
  assert.deepEqual(CONDITIONS_DES_BONUS.map((c) => c.valeur).sort(), admises('don_bonus_condition'));
  assert.deepEqual(GENRES_D_ARMES.map((c) => c.valeur).sort(), admises('don_bonus_arme_genre'));
  assert.deepEqual(MESURES_DES_BONUS.map((c) => c.valeur).sort(), admises('don_bonus_mesure'));
  assert.deepEqual(ZONES_DES_BONUS.map((c) => c.valeur).sort(), admises('don_bonus_zone'));
  for (const liste of [CIBLES_DES_BONUS, CONDITIONS_DES_BONUS, GENRES_D_ARMES, MESURES_DES_BONUS, ZONES_DES_BONUS]) {
    assert.equal(new Set(liste.map((c) => c.libelle)).size, liste.length, 'des noms distincts');
    for (const c of liste) assert.ok(c.libelle && c.libelle !== c.valeur, c.valeur);
  }
  for (const c of CIBLES_DES_BONUS) assert.equal(cibleDuBonus(c.valeur), c);
  assert.equal(cibleDuBonus('inconnue'), null);
});

test('R502, R507 à R510 : les drapeaux d’une cible et d’une condition disent ce que la table admet (armes, endroit, type, moment, dégâts reçus)', () => {
  for (const { valeur: cible, armes, multiplie, endroit, typeDeDegats, sansMoment, recus } of CIBLES_DES_BONUS) {
    assert.ok(passe({ cible, valeur: 2 }), cible);
    assert.equal(passe({ cible, valeur: 2, arme_famille_id: 'famille' }), Boolean(armes), `${cible} : une famille d’armes`);
    for (const { valeur: arme_genre } of GENRES_D_ARMES) assert.equal(passe({ cible, valeur: 2, arme_genre }), Boolean(armes), `${cible} : ${arme_genre}`);
    for (const { valeur: zone } of ZONES_DES_BONUS) assert.equal(passe({ cible, valeur: 2, zone }), Boolean(endroit), `${cible} : ${zone}`);
    assert.equal(passe({ cible, valeur: 2, type_degats_id: 'glace' }), Boolean(typeDeDegats), `${cible} : un type de dégâts`);
    assert.equal(passe({ cible, valeur: 2, pas: 1, niveaux: 5 }), !multiplie, `${cible} : une progression`);
    assert.equal(passe({ cible, valeur: 1 }), !multiplie, `${cible} : une valeur de 1`);
    assert.equal(passe({ cible, valeur: 2, posture_id: 'posture' }), !sansMoment, `${cible} : une posture`);
    for (const { valeur: mesure } of MESURES_DES_BONUS) assert.equal(passe({ cible, valeur: 2, pas: 1, niveaux: 5, mesure }), !sansMoment, `${cible} : ${mesure}`);
    for (const { valeur: condition, moment, recus: surLesRecus } of CONDITIONS_DES_BONUS) {
      const admise = !multiplie && !(moment && sansMoment) && !(surLesRecus && !recus);
      assert.equal(passe({ cible, valeur: 2, condition }), admise, `${cible} : ${condition}`);
    }
  }
});

test('R506 à R510 : les phrases d’un bonus à plusieurs dimensions', () => {
  const lignes = [
    [{ cible: 'degats_armes', valeur: 3, arme_genre: 'contact' }, {}, 'Dégâts des armes (de contact) +3'],
    [{ cible: 'degats_armes', valeur: 15, arme_genre: 'choisie' }, {}, 'Dégâts des armes (famille choisie sur la fiche) +15'],
    [{ cible: 'degats_armes', valeur: 0, pas: 2, niveaux: 10, mesure: 'sante_perdue' }, {}, 'Dégâts des armes +2 tous les 10 % de santé perdue'],
    [{ cible: 'degats_sorts', valeur: 0, pas: 1, niveaux: 15, mesure: 'chakra' }, {}, 'Dégâts des sorts d’attaque +1 tous les 15 points de chakra'],
    [{ cible: 'portee_sorts', valeur: 3, condition: 'chakra_sur_moitie' }, {}, 'Portée des sorts +3, chakra au-dessus de 50 %'],
    [{ cible: 'degats_subis', valeur: -6, type_degats_id: 'glace' }, { type: 'Glace' }, 'Dégâts reçus (Glace) −6'],
    [{ cible: 'degats_magiques_subis', valeur: -4, condition: 'premier_coup_du_tour' }, {}, 'Dégâts magiques reçus −4, premier coup du tour'],
    [{ cible: 'armure_ap', valeur: 2, pas: 2, niveaux: 5, zone: 'jambes' }, {}, 'Armure physique (AP) de base (jambes) +2, puis +2 tous les 5 niveaux'],
    [{ cible: 'degats_armes', valeur: 8, arme_genre: 'contact', posture_id: 'guide/postures#posture:neutre' }, { posture: 'Neutre' }, 'Dégâts des armes (de contact) +8, posture Neutre'],
  ];
  for (const [bonus, options, attendu] of lignes) assert.equal(texteDuBonus(bonus, options), attendu);
  // le sujet et la condition seuls, pour les noms d'une ligne (retrait, refus)
  const bonus = { cible: 'degats_armes', arme_genre: 'legeres', posture_id: 'p', condition: 'sante_sous_moitie' };
  assert.equal(sujetDuBonus(bonus), 'Dégâts des armes (légères)');
  assert.equal(conditionDuBonus(bonus, { posture: 'Neutre' }), ', santé sous 50 %, posture Neutre');
  assert.equal(sujetDuBonus({ cible: 'armure_am', zone: 'choisie' }), 'Armure magique (AM) de base (endroit choisi sur la fiche)');
  assert.equal(sujetDuBonus({ cible: 'degats_subis', type_degats_id: 'glace' }), 'Dégâts reçus (glace)', 'sans nom, l’identifiant');
});

test('R502 : un bonus s’écrit en une ligne', () => {
  const lignes = [
    [{ cible: 'armure_am', valeur: 5 }, {}, 'Armure magique (AM) de base +5'],
    [{ cible: 'initiative', valeur: 1, pas: 1, niveaux: 5 }, {}, 'Initiative +1, puis +1 tous les 5 niveaux'],
    [{ cible: 'portee_armes', valeur: 2, arme_famille_id: 'x' }, { famille: 'Bombes' }, 'Portée des armes (Bombes) +2'],
    [{ cible: 'armure_ap', valeur: 2, condition: 'sans_armure' }, {}, 'Armure physique (AP) de base +2, sans armure portée'],
    [{ cible: 'vitesse_nage', valeur: -2 }, {}, 'Vitesse de nage −2'],
    [{ cible: 'symbiose_am', valeur: 2 }, {}, 'Armure magique de la posture Symbiose × 2'],
    // une progression sans valeur de départ, à chaque niveau, ou qui baisse ; avec une condition
    [{ cible: 'sante', valeur: 0, pas: 2, niveaux: 5 }, {}, 'Santé +2 tous les 5 niveaux'],
    [{ cible: 'chakra', valeur: 0, pas: 3, niveaux: 1 }, {}, 'Chakra +3 à chaque niveau'],
    [{ cible: 'barriere', valeur: 4, pas: -1, niveaux: 10 }, {}, 'Barrière +4, puis −1 tous les 10 niveaux'],
    [{ cible: 'armure_ap', valeur: 1, pas: 1, niveaux: 1, condition: 'sans_armure' }, {}, 'Armure physique (AP) de base +1, puis +1 à chaque niveau, sans armure portée'],
    // toutes les armes ; les colonnes vides d'une ligne de la base
    [{ cible: 'degats_armes', valeur: 3, arme_famille_id: null, pas: null, niveaux: null, condition: null }, {}, 'Dégâts des armes +3'],
  ];
  for (const [bonus, options, attendu] of lignes) assert.equal(texteDuBonus(bonus, options), attendu);
  assert.equal(texteDuBonus({ cible: 'sante', valeur: 1 }), 'Santé +1', 'sans options');
});

test('R502 : le nom d’une famille d’armes écrit en capitales s’adoucit ; sans nom, son identifiant dit que le bonus ne vaut pas pour toutes les armes', () => {
  const bonus = { cible: 'degats_armes', valeur: 1, arme_famille_id: 'famille-d-essai' };
  assert.equal(texteDuBonus(bonus, { famille: 'ÉPÉE D’ESSAI' }), 'Dégâts des armes (Épée d’essai) +1');
  assert.equal(texteDuBonus(bonus, { famille: 'Épée d’Essai' }), 'Dégâts des armes (Épée d’Essai) +1', 'une autre écriture reste telle quelle');
  assert.equal(texteDuBonus(bonus), 'Dégâts des armes (famille-d-essai) +1');
});

test('R502 : une cible ou une condition que le vocabulaire n’a pas (base plus récente) se lit sous son nom de colonne, sans lever', () => {
  assert.equal(texteDuBonus({ cible: 'esquive', valeur: 1, condition: 'en_vol' }), 'esquive +1, en_vol');
});
