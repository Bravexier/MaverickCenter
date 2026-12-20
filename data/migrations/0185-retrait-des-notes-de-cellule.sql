-- 0185 : la table `note_cellule` est retirée (chantier 15 de la correction de la base, relecture du 2026-12-14, constat A7 ; décision R370, Q5 : « on les retire »).
-- Les 168 notes de cellule des classeurs n'étaient qu'une trace : leur texte est déjà dans la colonne `remarque` de la ligne qu'elles commentent (le site lit
-- `remarque`). Le rapprochement des classeurs (tools/sources/rapprocher.mjs) ne la lit plus. Structure seule : aucune ligne d'une autre table n'en dépend.

DROP TABLE note_cellule;
