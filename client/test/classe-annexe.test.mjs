// Migrations 0153 et 0154 (chantier 5, tranche 1) côté code : le tableau annexe d'une classe n'a plus de table (une ligne = une magie de classe_annexe_entree), et les valeurs
// de capacité et types d'attaque de carte citent leur parent par son id. Les colonnes que la base ne stocke plus restent servies par l'API (COLONNES_CALCULEES) ; les
// lignes du tableau se refont des entrées (lib/classe-annexe.mjs). Aucun texte de règle : des rangs, des ordres, des clés.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { entreesDeLAnnexe, lignesDeLAnnexe, texteDUneEntree } from '../src/lib/classe-annexe.mjs';
import { COLONNES_CALCULEES, RESSOURCES } from '../src/lib/ressources.mjs';
import { COLONNES_DE_CONTENU_RETIREES, TABLES_DE_CONTENU_RETIREES, TABLES_DE_REGLES } from '../src/lib/tables-de-la-base.mjs';

const db = ouvrirBase({ sansExemples: false });

test('lignesDeLAnnexe : une ligne par magie, rang 1… par classe, libellé en majuscules (accents compris), texte une ligne par entrée dans l’ordre', () => {
  const e = (classe_id, magie_id, magie, type_brut, nom, effet) => ({ classe_id, magie_id, magie, type_brut, nom, effet });
  const lignes = lignesDeLAnnexe([
    e('c/a', 'm/1', 'Électricité', '(Passif)', 'Un', 'Effet 1.'), e('c/a', 'm/1', 'Électricité', '(Actif 2 fois/combat)', 'Deux', 'Effet 2.'),
    e('c/a', 'm/2', 'Espace-Temps', '(Action)', 'Trois', 'Effet 3.'), e('c/b', 'm/2', 'Espace-Temps', '(Passif)', 'Quatre', 'Effet 4.'),
  ]);
  assert.deepEqual(lignes.map((l) => [l.classe_id, l.rang, l.magie_id, l.libelle]), [['c/a', 1, 'm/1', 'ÉLECTRICITÉ'], ['c/a', 2, 'm/2', 'ESPACE-TEMPS'], ['c/b', 1, 'm/2', 'ESPACE-TEMPS']]);
  assert.equal(lignes[0].texte, '(Passif) Un. Effet 1.\n(Actif 2 fois/combat) Deux. Effet 2.');
  assert.deepEqual(lignes.map((l) => l.entrees.map((x) => x.nom)), [['Un', 'Deux'], ['Trois'], ['Quatre']], 'chaque ligne garde ses entrées');
  assert.equal(texteDUneEntree(e('c', 'm', 'M', '(Passif)', 'N', 'E.')), '(Passif) N. E.');
  assert.deepEqual(lignesDeLAnnexe([]), []);
});

test('base : chaque entrée du tableau a sa classe et sa magie ; les lignes refaites portent un rang continu par classe, dans l’ordre de magie.ordre', () => {
  const entrees = entreesDeLAnnexe(db);
  assert.ok(entrees.length > 0, 'un tableau annexe (le Mage Bleu)');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check(classe_annexe_entree)').all(), []);
  const ordre = new Map(db.prepare('SELECT id, ordre FROM magie').all().map((m) => [m.id, m.ordre]));
  const lignes = lignesDeLAnnexe(entrees);
  // l'id de chaque entrée suit jusqu'à la page : ses bonus s'y modifient (don_bonus.entree_id, R502)
  assert.deepEqual(lignes.flatMap((l) => l.entrees.map((e) => e.id)).sort(), db.prepare('SELECT id FROM classe_annexe_entree').all().map((e) => e.id).sort());
  for (const classe of new Set(lignes.map((l) => l.classe_id))) {
    const siennes = lignes.filter((l) => l.classe_id === classe);
    assert.deepEqual(siennes.map((l) => l.rang), siennes.map((_, i) => i + 1), `${classe} : rangs 1 à n`);
    const ordres = siennes.map((l) => ordre.get(l.magie_id));
    assert.deepEqual(ordres, [...ordres].sort((a, b) => a - b), `${classe} : dans l'ordre des magies`);
    assert.equal(new Set(siennes.map((l) => l.magie_id)).size, siennes.length, `${classe} : une ligne par magie`);
  }
  // une classe d'une seule classe de la base : les entrées d'une classe sont dans l'ordre de leur rang, un rang une fois par ligne
  assert.deepEqual(db.prepare(`SELECT classe_id, magie_id, rang, count(*) AS n FROM classe_annexe_entree GROUP BY classe_id, magie_id, rang HAVING n > 1`).all(), []);
  // les entrées citées par une fiche (personnage_don_obtenu.entree_id, R181) existent toujours : l'id d'une entrée n'a pas changé
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check(personnage_don_obtenu)').all(), []);
});

test('retraits : classe_annexe n’est plus une table de règles ; la colonne annexe_rang et les clés d’avant sont dites retirées', () => {
  assert.ok(!TABLES_DE_REGLES.includes('classe_annexe'));
  assert.ok(TABLES_DE_CONTENU_RETIREES.includes('classe_annexe'));
  assert.ok(TABLES_DE_REGLES.includes('classe_annexe_entree'));
  assert.deepEqual(COLONNES_DE_CONTENU_RETIREES.classe_annexe_entree, ['annexe_rang']);
  assert.deepEqual(COLONNES_DE_CONTENU_RETIREES.monstre_attaque_type, ['monstre_id', 'attaque_rang', 'libelle']);
  assert.deepEqual(COLONNES_DE_CONTENU_RETIREES.monstre_capacite_valeur, ['monstre_id', 'rang']);
  const colonnes = (t) => db.prepare(`SELECT name FROM pragma_table_info('${t}')`).all().map((c) => c.name);
  for (const [table, retirees] of Object.entries(COLONNES_DE_CONTENU_RETIREES)) {
    if (!['classe_annexe_entree', 'monstre_attaque_type', 'monstre_capacite_valeur'].includes(table)) continue;
    for (const c of retirees) assert.ok(!colonnes(table).includes(c), `${table}.${c} n'est plus une colonne`);
  }
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'classe_annexe'").get(), undefined);
});

test('API : les colonnes retirées restent servies, calculées comme avant (annexe_rang, monstre_id, rang, attaque_rang) ; aucune table classe_annexe n’est une sous-ressource', () => {
  const servies = (table) => {
    const stockees = db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map((c) => c.name);
    const calculees = Object.entries(COLONNES_CALCULEES[table] ?? {}).filter(([c]) => !stockees.includes(c));
    return db.prepare(`SELECT t.*${calculees.map(([c, d]) => `, ${d.sql} AS "${c}"`).join('')} FROM "${table}" t`).all();
  };
  // annexe_rang : le rang de la magie parmi celles du tableau de la classe, dans l'ordre de magie.ordre
  const ordre = new Map(db.prepare('SELECT id, ordre FROM magie').all().map((m) => [m.id, m.ordre]));
  for (const e of servies('classe_annexe_entree')) {
    const siennes = [...new Set(entreesDeLAnnexe(db, e.classe_id).map((x) => x.magie_id))].sort((a, b) => ordre.get(a) - ordre.get(b));
    assert.equal(e.annexe_rang, siennes.indexOf(e.magie_id) + 1, e.id);
  }
  // monstre_id et rang d'une valeur, monstre_id et attaque_rang d'un type : ceux de leur parent, et l'id du parent les redit
  const valeurs = servies('monstre_capacite_valeur');
  assert.ok(valeurs.length > 0);
  for (const v of valeurs) {
    assert.equal(v.capacite_id, `${v.monstre_id}#capacite:${v.rang}`);
    assert.equal(typeof v.rang, 'number');
  }
  const types = servies('monstre_attaque_type');
  assert.ok(types.length > 0);
  for (const t of types) assert.equal(t.attaque_id, `${t.monstre_id}#attaque:${t.attaque_rang}`);
  // le registre : les valeurs restent une sous-ressource de la carte (parent calculé), les types une dérivée, les entrées du tableau gardent leur tri
  const carte = RESSOURCES.find((r) => r.cle === 'monstres');
  assert.deepEqual(carte.enfants.find((e) => e.cle === 'valeurs-de-capacites').parent, { monstre_id: 'id' });
  assert.ok(carte.derivees.some((d) => d.table === 'monstre_attaque_type'));
  const classe = RESSOURCES.find((r) => r.cle === 'classes');
  assert.ok(!classe.enfants.some((e) => e.table === 'classe_annexe'));
  assert.equal(classe.enfants.find((e) => e.table === 'classe_annexe_entree').tri, 'annexe_rang');
});
