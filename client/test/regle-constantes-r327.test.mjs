// R327 : les groupes de constantes de `regle_constante` que la fiche applique sont confirmés par le propriétaire, valeurs inchangées (relecture du 2026-11-19, B1).
// Les valeurs sont celles de l'import (état d'import, aide-base-d-import.mjs) : le site de dev peut les changer ensuite, d'où cette lecture de la base d'import.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reglesDImport } from './aide-base-d-import.mjs';

const VALEURS = {
  'barriere.diviseur_chakra': 2,
  'entrainement.bonus_max_pct': 10,
  'entrainement.competences_max': 15,
  'potentiel_illimite.sante_max_par_niveau': 5,
  'caracteristique.base_min': 1,
  'caracteristique.base_max': 4,
  'caracteristique.bonus_magie_innee': 1,
  'competence.acquis_max_par_point_caracteristique': 5,
  'ceinture.exemplaires_par_emplacement': 3,
  'maitrise_arme.des_sans_maitrise': 1,
  'inventaire.colonnes_de_depart': 2,
  'inventaire.colonnes_max': 4,
  'inventaire.emplacements_force_2': 4,
  'inventaire.emplacements_force_3': 8,
  'inventaire.emplacements_force_4': 12,
  'inventaire.force_tout_l_inventaire': 5,
  'inventaire.lignes_par_colonne': 12,
};

test('R327 : les constantes confirmées de la fiche gardent leurs valeurs d’import', () => {
  const regles = reglesDImport();
  for (const [id, valeur] of Object.entries(VALEURS)) assert.equal(regles.constantes[id], valeur, id);
});
