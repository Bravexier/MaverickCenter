// Deuxième lot de R367 (« Toutes celles que le site ne laisse pas modifier doivent le devenir », chantier 14) : quatorze ressources des règles, de
// l'équipement, de l'artisanat et de la magie se modifient depuis le site de dev et par l'API. Le texte libre seulement (lib/edition-modele.mjs#TABLES) ;
// l'identifiant, l'ordre, les nombres, les textes « bruts » dont une colonne ou une sous-table est tirée, les clés de rapprochement et le nom des lignes
// qui ancrent un mot-clé (R309 (9)) restent figés ; ni création ni suppression. Les tests lisent l'état avant d'écrire et ne figent aucun texte.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { TABLES } from '../src/lib/edition-modele.mjs';
import { RESSOURCES, capacitesDe } from '../src/lib/ressources.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-ressources-r367');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'b1') }).chemin);
const service = { base: () => db, etat: () => ({}), edition: true };
const enregistrer = (operations) =>
  traiter({ methode: 'POST', chemin: '/api/edition/', entetes: { 'content-type': 'application/json' }, corps: JSON.stringify({ page: 'regles/', operations }) }, service);
const ligne = (sql, ...p) => db.prepare(sql).get(...p);

// table → { ressource, colonnes modifiables (la première est écrite par le test), colonnes qui restent figées }
const LOT = {
  meteo: { ressource: 'meteos', colonnes: ['nom', 'description', 'remarque'], figees: ['ordre'] },
  // le nom d'une posture reste figé : le moteur de la fiche le reconnaît dans « (Posture Offensif) » d'un don (lib/critique-texte.mjs, R180)
  posture: { ressource: 'postures', colonnes: ['description', 'remarque'], figees: ['nom', 'ordre', 'libelle_fiche'] },
  maladie: {
    ressource: 'maladies',
    colonnes: ['nom', 'effets', 'temps_soin_brut', 'conseil', 'description', 'race_plus_sensible', 'race_resistante', 'race_immunisee', 'remarque'],
    suit: 'nom_cle',
    figees: ['version', 'nature', 'lieu_contraction', 'incubation_brut', 'incubation_h_min', 'soin_methode_brut', 'ordre', 'page_id'],
  },
  familier: { ressource: 'familiers', colonnes: ['nom', 'description', 'remarque'], suit: 'nom_cle', figees: ['categorie', 'effet_brut', 'ordre'] },
  batiment: { ressource: 'batiments', colonnes: ['nom', 'description', 'remarque'], figees: ['surface_brut', 'surface_m2', 'materiaux_brut', 'prix_brut', 'prix_min_ro', 'ordre'] },
  machine_guerre: { ressource: 'machines-de-guerre', colonnes: ['nom', 'description', 'remarque'], figees: ['categorie', 'effet', 'degats', 'points_de_vie', 'ordre'] },
  fiole_verre: { ressource: 'fioles-de-verre', colonnes: ['nom', 'remarque'], figees: ['niveau_brut', 'nb_ingredients_brut', 'nb_ingredients_min', 'ordre'] },
  accessoire_propriete: { ressource: 'proprietes-d-accessoire', colonnes: ['nom', 'remarque'], figees: ['jet_min', 'jet_max', 'ordre'] },
  regle_magie: { ressource: 'regles-de-magie', colonnes: ['titre', 'texte'], figees: ['niveau_sort'] },
  competence: { ressource: 'competences', colonnes: ['description', 'remarque'], figees: ['nom', 'caracteristique_id', 'ordre', 'mot_cle_id'] },
  caracteristique: { ressource: 'caracteristiques', colonnes: ['remarque'], figees: ['nom', 'lettre', 'ordre', 'mot_cle_id'] },
  dieu: { ressource: 'dieux', colonnes: ['remarque'], figees: ['nom', 'ordre_choix', 'mot_cle_id'] },
  invocation: { ressource: 'invocations', colonnes: ['texte_general', 'remarque'], figees: ['nom', 'nom_cle', 'ordre', 'bandeau', 'genre', 'sort_id'] },
  // le nom d'un objet de départ reste figé : sa clé (`nom_cle`) reconnaît l'objet dans l'inventaire écrit d'une classe (serveur/edition.mjs, R376)
  objet_depart: { ressource: 'objets-de-depart', colonnes: ['description', 'remarque'], figees: ['nom', 'nom_cle', 'ordre'] },
};

test('R367 : le deuxième lot compte quatorze ressources, chacune à une table distincte', () => {
  assert.equal(Object.keys(LOT).length, 14);
  assert.equal(new Set(Object.values(LOT).map((v) => v.ressource)).size, 14);
});

for (const [table, v] of Object.entries(LOT)) {
  test(`R367 : ${table} se modifie (texte libre seulement, ni création ni suppression, le reste figé)`, () => {
    assert.ok(TABLES[table], `${table} : écrite par le site de dev`);
    assert.deepEqual(Object.keys(TABLES[table].colonnes).sort(), [...v.colonnes].sort(), `${table} : les colonnes de texte libre, rien d'autre`);
    const r = RESSOURCES.find((x) => x.cle === v.ressource);
    assert.equal(r.table, table);
    assert.deepEqual(capacitesDe(r), { lire: true, creer: false, modifier: true, supprimer: false }, `${v.ressource} : modifier seulement`);

    const avant = ligne(`SELECT * FROM ${table} ORDER BY id LIMIT 1`);
    assert.ok(avant, `${table} : au moins une ligne`);
    const cle = { id: avant.id };
    const [colonne] = v.colonnes;
    const nouveau = `${avant[colonne] ?? ''} (essai)`.trim();
    const ecrit = enregistrer([{ op: 'modifier', table, cle, valeurs: { [colonne]: nouveau } }]);
    assert.equal(ecrit.statut, 200, ecrit.corps);
    const apres = ligne(`SELECT * FROM ${table} WHERE id = ?`, avant.id);
    assert.equal(apres[colonne], nouveau);
    for (const c of Object.keys(avant)) if (c !== colonne && c !== v.suit) assert.equal(apres[c], avant[c], `${table}.${c} : inchangée`);
    // la clé de rapprochement suit le nom (recalculée par le service, jamais écrite)
    if (v.suit) assert.notEqual(apres[v.suit], avant[v.suit], `${table}.${v.suit} : suit le nom`);
    // un texte obligatoire ne se vide pas
    for (const [c, champ] of Object.entries(TABLES[table].colonnes)) {
      if (champ.requis) assert.equal(enregistrer([{ op: 'modifier', table, cle, valeurs: { [c]: '' } }]).statut, 400, `${table}.${c} : obligatoire`);
    }
    // ce qui reste figé : refusé, la ligne ne change pas
    for (const c of ['id', ...v.figees, ...(v.suit ? [v.suit] : [])]) {
      assert.ok(c in avant, `${table}.${c} : une colonne du schéma`);
      const refus = enregistrer([{ op: 'modifier', table, cle, valeurs: { [c]: avant[c] } }]);
      assert.ok(refus.statut >= 400, `${table}.${c} : figée (${refus.statut})`);
    }
    // ni création ni suppression
    assert.ok(enregistrer([{ op: 'supprimer', table, cle }]).statut >= 400, `${table} : pas de suppression`);
    assert.equal(ligne(`SELECT count(*) AS n FROM ${table} WHERE id = ?`, avant.id).n, 1);
    assert.ok(enregistrer([{ op: 'creer', table, valeurs: { ...avant, id: `${avant.id}-essai` } }]).statut >= 400, `${table} : pas de création`);
  });
}
