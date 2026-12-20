// Quatrième lot de R367 (« Toutes celles que le site ne laisse pas modifier doivent le devenir », chantier 14) : la remarque libre de onze ressources et le
// texte de deux listes du bestiaire se modifient depuis le site de dev et par l'API (lib/edition-modele.mjs#TABLES). Aucun corps de page ne recopie ces
// colonnes (le service n'a rien à recalculer : le test le prouve sur toutes les pages) ; le reste de la ligne est figé, ni création ni suppression. Les
// ressources dont le corps d'une page copie la ligne restent en lecture seule : leur liste est épinglée plus bas. Les tests lisent l'état avant d'écrire et
// ne figent aucun texte.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { TABLES } from '../src/lib/edition-modele.mjs';
import { RESSOURCES, capacitesDe } from '../src/lib/ressources.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-ressources-r367-4');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'b1') }).chemin);
const service = { base: () => db, etat: () => ({}), edition: true };
const enregistrer = (operations) =>
  traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'regles/', operations }) }, service);
const ligne = (sql, ...p) => db.prepare(sql).get(...p);

// table → { ressource, clé de la ligne, colonne modifiable (la seule), colonnes qui restent figées }
const LOT = {
  ethnie: { ressource: 'ethnies', cle: ['id'], colonne: 'remarque', figees: ['nom', 'slug', 'ordre', 'libelle', 'magie_id', 'descriptif', 'race_brut', 'bonus_pv'] },
  mode_texte: { ressource: 'textes-des-modes', cle: ['id'], colonne: 'remarque', figees: ['mode', 'rang', 'intitule', 'texte', 'page_id'] },
  mode_super_objet: { ressource: 'objets-mode-super', cle: ['id'], colonne: 'remarque', figees: ['nom', 'ordre', 'effet_passif', 'effet_actif', 'effets_brut', 'description'] },
  invocation_bloc: { ressource: 'blocs-d-invocation', cle: ['id'], colonne: 'remarque', figees: ['invocation_id', 'rang', 'cle', 'marge_brut', 'npm'] },
  // le texte d'une capacité commune est recopié dans la page de son invocation : il reste figé
  invocation_capacite_commune: { ressource: 'capacites-communes-d-invocation', cle: ['id'], colonne: 'remarque', figees: ['invocation_id', 'rang', 'nom', 'nom_cle', 'texte'] },
  creature_attaque: { ressource: 'attaques-de-creatures-invoquees', cle: ['id'], colonne: 'remarque', figees: ['creature_id', 'rang', 'nom', 'nom_cle', 'brut', 'formule_brut', 'par_npm'] },
  creature_capacite: { ressource: 'capacites-de-creatures-invoquees', cle: ['id'], colonne: 'remarque', figees: ['creature_id', 'rang', 'npm_min', 'nom', 'nom_cle', 'texte', 'donnees'] },
  arme_type: { ressource: 'types-d-armes', cle: ['id'], colonne: 'remarque', figees: ['nom', 'de', 'de_regle', 'portee_min', 'portee_max', 'portee_brut'] },
  baton_magique: { ressource: 'batons-magiques', cle: ['id'], colonne: 'remarque', figees: ['magie_id', 'niveau', 'bonus_brut', 'recette_id'] },
  affinite: { ressource: 'affinites', cle: ['id'], colonne: 'remarque', figees: ['libelle', 'nb_composantes', 'magie_id'] },
  recette: { ressource: 'recettes', cle: ['id'], colonne: 'remarque', figees: ['genre', 'famille', 'nom', 'variante', 'page_id', 'texte_brut', 'produit_brut'] },
  // les deux listes que la page du bestiaire lit dans sa table : le texte se modifie, le rang et le nom (cité par les cases de butin) restent figés
  monstre_regle: { ressource: 'regles-du-bestiaire', cle: ['rang'], colonne: 'texte', figees: ['rang'] },
  monstre_butin_objet: { ressource: 'objets-de-butin', cle: ['id'], colonne: 'texte', figees: ['id', 'rang', 'nom'] },
};

test('R367 : le quatrième lot compte treize ressources, chacune à une table distincte', () => {
  assert.equal(Object.keys(LOT).length, 13);
  assert.equal(new Set(Object.values(LOT).map((v) => v.ressource)).size, 13);
});

for (const [table, v] of Object.entries(LOT)) {
  test(`R367 : ${table} se modifie (${v.colonne} seule, ni création ni suppression, le reste figé)`, () => {
    assert.ok(TABLES[table], `${table} : écrite par le site de dev`);
    assert.deepEqual(Object.keys(TABLES[table].colonnes), [v.colonne], `${table} : une seule colonne libre`);
    const r = RESSOURCES.find((x) => x.cle === v.ressource);
    assert.equal(r.table, table);
    assert.deepEqual(capacitesDe(r), { lire: true, creer: false, modifier: true, supprimer: false }, `${v.ressource} : modifier seulement`);

    const avant = ligne(`SELECT * FROM ${table} ORDER BY ${v.cle.join(', ')} LIMIT 1`);
    assert.ok(avant, `${table} : au moins une ligne`);
    const cle = Object.fromEntries(v.cle.map((c) => [c, avant[c]]));
    const nouveau = `${avant[v.colonne] ?? ''} (essai)`.trim();
    const ecrit = enregistrer([{ op: 'modifier', table, cle, valeurs: { [v.colonne]: nouveau } }]);
    assert.equal(ecrit.statut, 200, ecrit.corps);
    const apres = ligne(`SELECT * FROM ${table} WHERE ${v.cle.map((c) => `${c} = ?`).join(' AND ')}`, ...v.cle.map((c) => avant[c]));
    assert.equal(apres[v.colonne], nouveau);
    for (const c of Object.keys(avant)) if (c !== v.colonne) assert.equal(apres[c], avant[c], `${table}.${c} : inchangée`);
    // un texte obligatoire ne se vide pas
    if (TABLES[table].colonnes[v.colonne].requis) assert.equal(enregistrer([{ op: 'modifier', table, cle, valeurs: { [v.colonne]: '' } }]).statut, 400, `${table}.${v.colonne} : obligatoire`);
    // ce qui reste figé : refusé, la ligne ne change pas
    for (const c of v.figees) {
      assert.ok(c in avant, `${table}.${c} : une colonne du schéma`);
      const refus = enregistrer([{ op: 'modifier', table, cle, valeurs: { [c]: avant[c] } }]);
      assert.ok(refus.statut >= 400, `${table}.${c} : figée (${refus.statut})`);
    }
    // ni création ni suppression
    assert.ok(enregistrer([{ op: 'supprimer', table, cle }]).statut >= 400, `${table} : pas de suppression`);
    assert.ok(enregistrer([{ op: 'creer', table, valeurs: { ...avant, id: `${avant.id}-essai` } }]).statut >= 400, `${table} : pas de création`);
  });
}

test('R367 : aucun corps de page ne dépend de ces colonnes (le service n’a rien à recalculer)', () => {
  const corps = db.prepare('SELECT id, corps_md FROM page').all().map((p) => [p.id, p.corps_md ?? '']);
  const avant = new Map(corps);
  for (const [table, v] of Object.entries(LOT)) {
    const l = ligne(`SELECT * FROM ${table} ORDER BY ${v.cle.join(', ')} LIMIT 1`);
    enregistrer([{ op: 'modifier', table, cle: Object.fromEntries(v.cle.map((c) => [c, l[c]])), valeurs: { [v.colonne]: `${l[v.colonne] ?? ''} (corps)`.trim() } }]);
  }
  for (const p of db.prepare('SELECT id, corps_md FROM page').all()) assert.equal(p.corps_md ?? '', avant.get(p.id), `${p.id} : corps inchangé`);
});

test('R367 : les ressources dont une page recopie la ligne restent en lecture seule', () => {
  for (const cle of ['creatures-invoquees', 'effets-d-accessoire', 'armes-elementaires', 'armures-elementaires', 'armes-de-monstres']) {
    const r = RESSOURCES.find((x) => x.cle === cle);
    assert.ok(r, cle);
    assert.equal(capacitesDe(r).modifier, false, `${cle} : lecture seule`);
  }
});
