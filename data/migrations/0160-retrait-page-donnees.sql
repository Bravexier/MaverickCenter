-- 0160 : retrait de page.donnees (chantier 7 de la correction de la base, 2026-12-15). La colonne JSON (739 pages) ne portait que des valeurs que les tables
-- donnent déjà : classe, niveau, nature, ligne, rang, specialite, type_capacite et choix_exclusif_avec des capacités (calculés de capacite et de ses liaisons,
-- lib/dons-edition.mjs#donneesDeDon), nom_court, resiste_a, vulnerable_a et incompatible_avec des magies (magie.nom, magie_resistance, v_magie_incompatible),
-- magies_innees des races (race_magie). Le frontmatter d'une page se recalcule de ces tables à l'export : aucune valeur n'est doublée. Structure seule : la
-- colonne n'a que son propre CHECK (json_valid), qu'aucune vue, aucun déclencheur ni aucun index ne cite ; ALTER TABLE ... DROP COLUMN suffit, l'ordre des
-- autres colonnes ne change pas. Les clés étrangères sont suspendues par qui applique la migration. (creature_capacite.donnees est une autre colonne : le
-- tableau numéroté d'une capacité de créature, hors périmètre.)
ALTER TABLE page DROP COLUMN donnees;
