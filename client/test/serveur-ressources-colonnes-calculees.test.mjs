// Les copies que les migrations 0150 et 0151 retirent de la base (chantier 4 de la correction de la base) restent dans la réponse de l'API REST `/api/v1/` : le service les
// calcule à la lecture (src/lib/ressources.mjs#COLONNES_CALCULEES, serveur/ressources.mjs), avec la valeur et le nom qu'elles avaient, d'après ce qu'elles copiaient.
// Le test relit chaque colonne calculée contre ce qu'elle copiait (une autre écriture de la même règle : une jointure, une vue), sur le contenu courant : aucune valeur
// précise n'est figée. Une base d'avant la migration, qui a encore la colonne, la sert telle quelle (jamais en double).
//   node --test test/serveur-ressources-colonnes-calculees.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { COLONNES_CALCULEES, COLONNES_VIRTUELLES_SERVIES, enCapitalesSql, ressourceDe } from '../src/lib/ressources.mjs';
import { detail, lister, trouver, vueDe } from '../serveur/ressources.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';

const db = ouvrirBase({ sansExemples: false });
const tout = (r, enfant = null, parent = null) => lister(db, vueDe(db, r, enfant), new URLSearchParams('limite=500'), parent).elements;
const ressource = (cle) => ressourceDe(cle);
/** Les éléments d'une ressource avec toutes leurs colonnes (le détail : la liste n'en rend que quelques-unes). */
function complets(r) {
  const v = vueDe(db, r);
  return tout(r).map((el) => detail(db, v, trouver(db, v, el.cle), el.cle).element);
}
const lignes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
/** Les lignes de l'enfant `cle` du premier élément de la ressource qui en a. */
function enfants(cleRessource, cle) {
  const r = ressource(cleRessource);
  const e = r.enfants.find((x) => x.cle === cle);
  for (const el of tout(r)) {
    const parent = { ligne: trouver(db, vueDe(db, r), el.cle), segment: el.cle };
    const l = tout(r, e, parent);
    if (l.length) return l;
  }
  return [];
}

test('le registre : chaque colonne calculée a un type et une expression, et n’est jamais une colonne de TABLES (l’API ne l’écrit pas)', async () => {
  const { TABLES } = await import('../src/lib/edition-modele.mjs');
  assert.ok(Object.keys(COLONNES_CALCULEES).length >= 14);
  for (const [table, colonnes] of Object.entries(COLONNES_CALCULEES)) {
    for (const [c, d] of Object.entries(colonnes)) {
      assert.ok(['TEXT', 'INTEGER', 'REAL'].includes(d.type) && d.sql.length > 5, `${table}.${c}`);
      assert.ok(!TABLES[table]?.colonnes[c], `${table}.${c} : une colonne calculée ne se modifie pas`);
    }
  }
});

test('compétences : libelle_fiche est le nom suivi de la lettre de sa caractéristique (colonne calculée du service)', () => {
  const lues = complets(ressource('competences'));
  const attendues = new Map(lignes("SELECT c.id, c.nom || ' (' || k.lettre || ')' AS libelle_fiche FROM competence c JOIN caracteristique k ON k.id = c.caracteristique_id").map((c) => [c.id, c.libelle_fiche]));
  assert.ok(lues.length > 0);
  for (const c of lues) assert.equal(c.libelle_fiche, attendues.get(c.id), c.id);
  // la recherche et le tri lisent la colonne calculée
  const une = lues[0];
  assert.ok(tout(ressource('competences')).length === attendues.size);
  const q = lister(db, vueDe(db, ressource('competences')), new URLSearchParams({ q: une.libelle_fiche })).elements;
  assert.ok(q.some((c) => c.id === une.id));
});

test('caractéristiques d’une créature invoquée : le rang est caracteristique.ordre_carte (F, P, V, S, I, A)', () => {
  const lues = enfants('creatures-invoquees', 'caracteristiques');
  assert.ok(lues.length > 0);
  const ordre = new Map(lignes('SELECT id, ordre_carte FROM caracteristique').map((c) => [c.id, c.ordre_carte]));
  for (const l of lues) assert.equal(l.rang, ordre.get(l.caracteristique_id), l.caracteristique_id);
  assert.deepEqual(lues.map((l) => l.rang), [...lues.map((l) => l.rang)].sort((a, b) => a - b), 'rendues dans l’ordre de la carte');
});

test('butin d’une espèce : score_min, score_max et score_brut sont ceux de la tranche', () => {
  const lues = enfants('especes-de-monstres', 'cases-de-butin');
  assert.ok(lues.length > 0);
  const tranches = new Map(lignes('SELECT rang, score_min, score_max FROM monstre_butin_tranche').map((t) => [t.rang, t]));
  for (const l of lues) {
    const t = tranches.get(l.rang);
    assert.deepEqual([l.score_min, l.score_max, l.score_brut], [t.score_min, t.score_max, `${t.score_min}-${t.score_max}`], `rang ${l.rang}`);
  }
});

test('monstres (R377, 0169) : l’échelle, le type, l’alignement et la phrase « varie » d’une carte sont ceux de son espèce, servis calculés', () => {
  const lues = complets(ressource('monstres'));
  assert.ok(lues.length > 0);
  // 0170 : le type et l'alignement écrits d'une espèce : l'écriture d'origine (coalesce(*_ecriture, nom du vocabulaire))
  const especes = new Map(lignes('SELECT e.*, coalesce(e.type_ecriture, t.nom) AS type_brut, coalesce(e.alignement_ecriture, a.nom) AS alignement_brut FROM monstre_espece e LEFT JOIN monstre_type t ON t.id = e.type_id LEFT JOIN alignement a ON a.id = e.alignement_id').map((e) => [e.id, e]));
  for (const c of lues) {
    const e = especes.get(c.espece_id);
    assert.deepEqual([c.type_brut, c.alignement_brut, c.variable, c.ep_min, c.ep_max], [e.type_brut, e.alignement_brut, e.variable, e.ep_min, e.ep_max], c.id);
    assert.equal(c.echelle_brut, e.ep_brut.replace(/^\s*EP\s*/i, '').trim(), `${c.id} : l'écriture de l'espèce sans son « EP »`);
  }
  // la liste garde ses colonnes, la recherche lit le type de l'espèce
  const une = lues.find((c) => c.type_brut);
  assert.ok(une);
  const q = lister(db, vueDe(db, ressource('monstres')), new URLSearchParams({ q: une.type_brut, limite: '500' })).elements;
  assert.ok(q.some((c) => c.id === une.id));
});

test('monstres (0170, R366) : nom_brut est le nom en capitales (toUpperCase), servi calculé ; la table ne le stocke plus', () => {
  assert.ok(!lignes('PRAGMA table_info(monstre)').some((c) => c.name === 'nom_brut'));
  const lues = complets(ressource('monstres'));
  assert.ok(lues.length > 0);
  for (const c of lues) assert.equal(c.nom_brut, c.nom.toUpperCase(), c.id);
  // la même règle pour toute lettre accentuée du français : l'expression SQL rend ce que rend JavaScript
  const essai = 'àâäçéèêëîïôöùûüœÿ abc ÉCOLE Œuf';
  assert.equal(db.prepare(`SELECT ${enCapitalesSql('?')} AS t`).get(essai).t, essai.toUpperCase());
});

test('espèces de monstres (0170, R366) : type_brut et alignement_brut sont l’écriture d’origine (écriture à part, sinon nom du vocabulaire) ; type_id et alignement_id sont servis', () => {
  const lues = complets(ressource('especes-de-monstres'));
  assert.ok(lues.length > 0);
  const attendues = new Map(lignes(`SELECT e.id, coalesce(e.type_ecriture, t.nom) AS type_brut, coalesce(e.alignement_ecriture, a.nom) AS alignement_brut
    FROM monstre_espece e LEFT JOIN monstre_type t ON t.id = e.type_id LEFT JOIN alignement a ON a.id = e.alignement_id`).map((e) => [e.id, e]));
  for (const e of lues) assert.deepEqual([e.type_brut, e.alignement_brut], [attendues.get(e.id).type_brut, attendues.get(e.id).alignement_brut], e.id);
  assert.ok(lues.some((e) => e.type_id !== null), 'des espèces ont un type');
  // la recherche des cartes lit le type de l'espèce, servi calculé
  const carte = complets(ressource('monstres')).find((c) => c.type_brut);
  assert.ok(lister(db, vueDe(db, ressource('monstres')), new URLSearchParams({ q: carte.type_brut, limite: '500' })).elements.some((c) => c.id === carte.id));
});

test('types de dégâts d’une attaque de créature invoquée (0170, R366, R298) : libelle est le type, magie_id celle de type_degats ; la table ne les stocke plus', () => {
  assert.deepEqual(lignes('PRAGMA table_info(creature_attaque_type)').map((c) => c.name).sort(), ['attaque_id', 'origine', 'rang', 'source_ref', 'type']);
  const lues = enfants('attaques-de-creatures-invoquees', 'types');
  assert.ok(lues.length > 0);
  const magies = new Map(lignes('SELECT id, magie_id FROM type_degats').map((t) => [t.id, t.magie_id]));
  for (const l of lues) assert.deepEqual([l.libelle, l.magie_id], [l.type, magies.get(l.type)], `${l.attaque_id} #${l.rang}`);
});

test('recettes : le test d’artisanat est celui de son genre (recette_genre_test), vide pour l’alchimie', () => {
  const tests = new Map(lignes('SELECT * FROM recette_genre_test').map((t) => [t.genre, t]));
  const lues = complets(ressource('recettes'));
  assert.ok(lues.length > 0);
  for (const r of lues) {
    const t = tests.get(r.genre);
    assert.deepEqual([r.test_brut ?? null, r.test_carac_1_id ?? null, r.test_carac_2_id ?? null], t ? [t.test_brut, t.test_carac_1_id, t.test_carac_2_id] : [null, null, null], r.id);
  }
});

test('effets d’accessoire : la caractéristique, la valeur et la cible d’un attribut se lisent sur ses cibles', () => {
  const lues = complets(ressource('effets-d-accessoire'));
  assert.ok(lues.length > 0);
  const ATTRIBUTS = { sante: 'Santé', barriere: 'Barrière', chakra: 'Chakra', initiative: 'Initiative', vitesse: 'Vitesse' };
  for (const e of lues) {
    const cibles = lignes('SELECT cible, cible_id, valeur FROM accessoire_effet_cible WHERE effet_id = ? ORDER BY rang', e.id);
    const carac = cibles.find((c) => ['caracteristique', 'competence'].includes(c.cible));
    assert.equal(e.caracteristique_id ?? null, carac?.cible_id ?? null, e.id);
    const attribut = e.propriete_id === 'attributs' ? ATTRIBUTS[cibles[0]?.cible] : undefined;
    assert.deepEqual([e.bonus_cible ?? null, e.bonus_valeur ?? null], attribut ? [attribut, cibles[0].valeur] : [null, null], e.id);
  }
});

test('magies : mot_cle_id est celui de la page de la magie ; matrice des races : valeur_brut est « accessible » écrit ; résistance d’ethnie : cible_type se déduit de la clé', () => {
  const pages = new Map(lignes('SELECT id, mot_cle_id FROM page').map((p) => [p.id, p.mot_cle_id]));
  const magies = complets(ressource('magies'));
  assert.ok(magies.length > 0);
  for (const m of magies) assert.equal(m.mot_cle_id ?? null, pages.get(m.id) ?? null, m.id);
  for (const l of enfants('races', 'acces-aux-classes')) assert.equal(l.valeur_brut, String(l.accessible), l.classe_id);
  for (const l of enfants('races', 'acces-aux-magies')) assert.equal(l.valeur_brut, String(l.accessible), l.magie_id);
  const resistances = enfants('ethnies', 'resistances');
  assert.ok(resistances.length > 0);
  for (const l of resistances) {
    assert.equal(l.cible_type, l.cible_magie_id === null ? 'etat' : 'magie', l.ethnie_id);
    assert.equal(l.cible_brut === null, l.cible_magie_id !== null, 'seule une altération d’état garde l’écriture de la cellule');
  }
});

test('matériau d’armure et ingrédient (extensions du détail) : le type et l’ordre d’un côté, la catégorie de l’autre, lus sur le matériau et la ressource', () => {
  const materiaux = ressource('materiaux');
  const v = vueDe(db, materiaux);
  const fiche = tout(materiaux).find((m) => db.prepare('SELECT 1 FROM materiau_armure WHERE ressource_id = ?').get(m.id));
  const d = detail(db, v, trouver(db, v, fiche.cle), fiche.cle);
  const attendu = db.prepare('SELECT t.type, r.ordre FROM materiau t JOIN ressource r ON r.id = t.ressource_id WHERE t.ressource_id = ?').get(fiche.id);
  assert.deepEqual([d.extensions.materiau_armure.type, d.extensions.materiau_armure.ordre], [attendu.type, attendu.ordre]);
  const ingredients = ressource('ingredients-d-alchimie');
  const vi = vueDe(db, ingredients);
  const un = tout(ingredients)[0];
  const di = detail(db, vi, trouver(db, vi, un.cle), un.cle);
  assert.equal(di.extensions.ingredient_alchimie.categorie, db.prepare('SELECT lower(section) AS s FROM ressource WHERE id = ?').get(un.id).s);
});

test('une base d’avant la migration, qui a encore la colonne, la sert telle quelle, jamais en double', () => {
  const ancienne = new DatabaseSync(':memory:');
  ancienne.exec(`CREATE TABLE caracteristique (id TEXT PRIMARY KEY, nom TEXT, lettre TEXT, ordre INTEGER);
    CREATE TABLE competence (id TEXT PRIMARY KEY, nom TEXT, caracteristique_id TEXT, ordre INTEGER, libelle_fiche TEXT, description TEXT, origine TEXT, source_ref TEXT, remarque TEXT, mot_cle_id INTEGER);
    INSERT INTO caracteristique VALUES ('force', 'Force', 'F', 1);
    INSERT INTO competence VALUES ('arme', 'Arme', 'force', 1, 'Écrite autrement', NULL, 'fiche', 'essai', NULL, NULL);`);
  const v = vueDe(ancienne, ressource('competences'));
  assert.equal(v.colonnes.filter((c) => c === 'libelle_fiche').length, 1);
  assert.equal(lister(ancienne, v, new URLSearchParams()).elements[0].libelle_fiche, 'Écrite autrement');
  ancienne.close();
});

test('classes (0168, R366) : les textes de départ et le plafond de bouclier sont ceux de la vue v_classe_depart, jamais stockés ; le PATCH n’en fait pas des colonnes calculées', () => {
  const lues = complets(ressource('classes'));
  const vue = new Map(lignes('SELECT * FROM v_classe_depart').map((v) => [v.classe_id, v]));
  assert.ok(lues.length > 0);
  for (const c of lues) {
    for (const col of ['maitrise_arme', 'maitrise_armure', 'inventaire_depart', 'bouclier_classe_max']) assert.equal(c[col], vue.get(c.id)[col], `${c.id}.${col}`);
  }
  assert.deepEqual(Object.keys(COLONNES_CALCULEES.classe), ['bouclier_classe_max'], 'seul le plafond n’est jamais écrit');
  assert.deepEqual(Object.keys(COLONNES_VIRTUELLES_SERVIES.classe), ['maitrise_arme', 'maitrise_armure', 'inventaire_depart']);
  assert.equal(lignes("SELECT name FROM pragma_table_info('classe') WHERE name IN ('maitrise_arme', 'maitrise_armure', 'inventaire_depart', 'bouclier_classe_max')").length, 0);
});

test('effets du Mode Hyper : libelle est le nom de la magie ou de la race liée (migration 0186, B-4)', () => {
  const lues = complets(ressource('effets-mode-hyper'));
  const attendus = new Map(lignes('SELECT e.id, COALESCE(m.nom, r.nom) AS libelle FROM mode_hyper_effet e LEFT JOIN magie m ON m.id = e.magie_id LEFT JOIN race r ON r.id = e.race_id').map((l) => [l.id, l.libelle]));
  assert.ok(lues.length > 0);
  for (const e of lues) assert.equal(e.libelle, attendus.get(e.id), e.id);
});

test('copies `*_brut` et cible de métier retirées (migration 0187, B10, E6) : l’API les sert calculées d’après la valeur typée ou liée', () => {
  const calc = (table, colonne) => COLONNES_CALCULEES[table][colonne].sql;
  // le type d'une altération d'état en toutes lettres, et le bonus d'initiative écrit « +N initiative »
  const etats = complets(ressource('alterations-d-etat'));
  assert.ok(etats.length > 0);
  for (const e of etats) assert.equal(e.type_brut, e.type.charAt(0).toUpperCase() + e.type.slice(1), e.id);
  const initiative = complets(ressource('bonus-d-initiative'));
  assert.ok(initiative.length > 0);
  for (const i of initiative) assert.equal(i.bonus_brut, `${i.bonus >= 0 ? '+' : ''}${i.bonus} initiative`, `agilité ${i.agilite}`);
  const depassements = complets(ressource('depassements-du-mode-hyper'));
  assert.ok(depassements.length > 0);
  for (const d of depassements) assert.equal(d.tours_brut, `${d.tours} ${d.tours > 1 ? 'tours supplémentaires' : 'tour supplémentaire'}`, `${d.tours} tours`);
  // l'élément d'un effet de météo et l'ethnie d'une magie secondaire sont le nom de leur ligne liée ; la cible d'un bonus de métier, la compétence liée
  const meteo = lignes(`SELECT t.meteo_id, ${calc('meteo_effet', 'element_brut')} AS element, m.nom FROM meteo_effet t LEFT JOIN magie m ON m.id = t.element_magie_id`);
  assert.ok(meteo.some((l) => l.nom));
  for (const l of meteo) assert.equal(l.element, l.nom, l.meteo_id);
  const ethnies = lignes(`SELECT ${calc('magie_ethnie_secondaire', 'ethnie_brut')} AS ethnie, e.nom FROM magie_ethnie_secondaire t JOIN ethnie e ON e.id = t.ethnie_id`);
  assert.ok(ethnies.length > 0);
  for (const l of ethnies) assert.equal(l.ethnie, l.nom);
  const bonus = lignes(`SELECT t.competence_id, ${calc('metier_bonus', 'cible')} AS cible, ${calc('metier_bonus', 'cible_cle')} AS cle, c.nom FROM metier_bonus t LEFT JOIN competence c ON c.id = t.competence_id`);
  assert.ok(bonus.some((l) => l.competence_id));
  for (const l of bonus) { assert.equal(l.cible, l.nom); assert.equal(l.cle, l.competence_id); }
  // la base ne stocke plus ces colonnes
  for (const [t, c] of [['etat', 'type_brut'], ['meteo_effet', 'element_brut'], ['magie_ethnie_secondaire', 'ethnie_brut'], ['initiative_agilite', 'bonus_brut'],
    ['mode_hyper_depassement', 'tours_brut'], ['metier_bonus', 'cible'], ['metier_bonus', 'cible_cle']]) {
    assert.equal(lignes('SELECT name FROM pragma_table_info(?) WHERE name = ?', t, c).length, 0, `${t}.${c}`);
  }
});
