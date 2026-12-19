// Les vocabulaires simples des règles se modifient depuis le site de dev et par l'API (R367 : « Toutes celles que le site ne laisse pas modifier doivent le
// devenir ») : types de don, niveaux de relation, emplacements d'accessoire, niveaux d'alchimie, catégories de classe, codes de la légende des sorts.
// Le texte seulement ; l'identifiant, l'ordre, le rang et le jet restent figés, ni création ni suppression. Un niveau d'alchimie renommé est refait dans
// le corps des pages de potions, une catégorie de classe dans celui des classes. Les tests lisent l'état avant d'écrire (les essais du site de dev
// ont pu modifier ces lignes) et ne figent aucun texte.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { TABLES } from '../src/lib/edition-modele.mjs';
import { RESSOURCES, capacitesDe } from '../src/lib/ressources.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-vocabulaires');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'b1') }).chemin);
const service = { base: () => db, etat: () => ({}), edition: true };
const enregistrer = (operations) =>
  traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'regles/', operations }) }, service);
const ligne = (sql, ...p) => db.prepare(sql).get(...p);

// table → { cle de la ressource, colonne de clé, colonne de texte nommée, autres colonnes de texte, colonnes qui restent figées }
const VOCABULAIRES = {
  type_don: { ressource: 'types-de-don', cle: 'id', texte: 'nom', autres: ['definition', 'remarque'], figees: ['ordre'] },
  echelle_relation: { ressource: 'niveaux-de-relation', cle: 'id', texte: 'libelle', autres: ['remarque'], figees: ['ordre'] },
  accessoire_emplacement: { ressource: 'emplacements-d-accessoire', cle: 'id', texte: 'nom', autres: ['remarque'], figees: ['jet'] },
  niveau_alchimie: { ressource: 'niveaux-d-alchimie', cle: 'id', texte: 'nom', autres: ['remarque'], figees: ['rang'] },
  categorie_classe: { ressource: 'categories-de-classe', cle: 'id', texte: 'libelle', autres: [], figees: ['ordre', 'note', 'am_base'] },
  legende_sort: { ressource: 'codes-de-la-legende-des-sorts', cle: 'code', texte: 'libelle', autres: ['description'], figees: ['groupe'] },
};

for (const [table, v] of Object.entries(VOCABULAIRES)) {
  test(`R367 : ${table} se modifie (texte seulement, ni création ni suppression, identifiant et ordre figés)`, () => {
    assert.ok(TABLES[table], `${table} : écrite par le site de dev`);
    assert.deepEqual(Object.keys(TABLES[table].colonnes).sort(), [v.texte, ...v.autres].sort(), `${table} : les colonnes de texte, rien d'autre`);
    const r = RESSOURCES.find((x) => x.cle === v.ressource);
    assert.equal(r.table, table);
    assert.deepEqual(capacitesDe(r), { lire: true, creer: false, modifier: true, supprimer: false }, `${v.ressource} : modifier seulement`);

    const avant = ligne(`SELECT * FROM ${table} ORDER BY ${v.cle} LIMIT 1`);
    const cle = { [v.cle]: avant[v.cle] };
    const nouveau = `${avant[v.texte]} (essai)`;
    const ecrit = enregistrer([{ op: 'modifier', table, cle, valeurs: { [v.texte]: nouveau } }]);
    assert.equal(ecrit.statut, 200, ecrit.corps);
    const apres = ligne(`SELECT * FROM ${table} WHERE ${v.cle} = ?`, avant[v.cle]);
    assert.equal(apres[v.texte], nouveau);
    for (const c of Object.keys(avant)) if (c !== v.texte) assert.equal(apres[c], avant[c], `${table}.${c} : inchangée`);
    // le texte ne se vide pas
    assert.equal(enregistrer([{ op: 'modifier', table, cle, valeurs: { [v.texte]: '' } }]).statut, 400, `${table}.${v.texte} : obligatoire`);
    // ce qui reste figé : refusé, la ligne ne change pas
    for (const c of ['id', 'code', ...v.figees].filter((x) => x in avant)) {
      const refus = enregistrer([{ op: 'modifier', table, cle, valeurs: { [c]: avant[c] } }]);
      assert.ok(refus.statut >= 400, `${table}.${c} : figée (${refus.statut})`);
    }
    // ni création ni suppression
    assert.ok(enregistrer([{ op: 'supprimer', table, cle }]).statut >= 400, `${table} : pas de suppression`);
    assert.equal(ligne(`SELECT count(*) AS n FROM ${table} WHERE ${v.cle} = ?`, avant[v.cle]).n, 1);
  });
}

test('R367 : un niveau d’alchimie renommé est refait dans le tableau de chaque potion de ce niveau', () => {
  const potion = ligne('SELECT p.ressource_id, p.niveau_id, r.page_id, r.nom FROM potion p JOIN ressource r ON r.id = p.ressource_id ORDER BY r.page_id, r.ordre LIMIT 1');
  const niveau = ligne('SELECT * FROM niveau_alchimie WHERE id = ?', potion.niveau_id);
  const nouveau = `${niveau.nom} nouveau`;
  const avant = ligne('SELECT corps_md FROM page WHERE id = ?', potion.page_id).corps_md;
  assert.ok(avant.includes(`| ${niveau.nom} |`), 'le tableau de la potion écrit son niveau');
  assert.equal(enregistrer([{ op: 'modifier', table: 'niveau_alchimie', cle: { id: niveau.id }, valeurs: { nom: nouveau } }]).statut, 200);
  const apres = ligne('SELECT corps_md FROM page WHERE id = ?', potion.page_id).corps_md;
  assert.ok(apres.includes(`| ${nouveau} |`), 'le corps de la page porte le nouveau nom');
  assert.equal(apres.split('\n').length, avant.split('\n').length, 'le reste du corps ne bouge pas');
});

test('R367 : une catégorie de classe renommée est refaite dans la page de chacune de ses classes', () => {
  const classe = ligne('SELECT c.id, c.categorie_id FROM classe c JOIN page p ON p.id = c.id ORDER BY c.ordre LIMIT 1');
  const categorie = ligne('SELECT * FROM categorie_classe WHERE id = ?', classe.categorie_id);
  const avant = ligne('SELECT corps_md FROM page WHERE id = ?', classe.id).corps_md;
  assert.ok(avant.includes(categorie.libelle), 'la page de la classe écrit sa catégorie');
  const nouveau = `${categorie.libelle} nouvelle`;
  assert.equal(enregistrer([{ op: 'modifier', table: 'categorie_classe', cle: { id: categorie.id }, valeurs: { libelle: nouveau } }]).statut, 200);
  const apres = ligne('SELECT corps_md FROM page WHERE id = ?', classe.id).corps_md;
  assert.ok(apres.includes(nouveau), 'le corps de la page porte la nouvelle catégorie');
  assert.ok(!apres.includes(`${categorie.libelle}\n`), 'l’ancien libellé n’y est plus');
  // l'AM de base et la note ne bougent pas
  const intacte = ligne('SELECT note, am_base FROM categorie_classe WHERE id = ?', categorie.id);
  assert.deepEqual({ ...intacte }, { note: categorie.note, am_base: categorie.am_base });
});
