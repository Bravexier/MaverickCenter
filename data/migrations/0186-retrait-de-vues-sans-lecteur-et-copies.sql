-- 0186 : dix vues sans lecteur, un index sans requête et une copie sont retirés (relecture finale du 2026-12-20, docs/sql/relecture-2026-12-20.md : § 5, E-3, B-4 ;
-- règle de la 0145 : ce qui n'a aucun lecteur se retire ; R366 : une valeur liée ne se recopie pas). Structure seule.
--   - vues : v_classe_capacite, v_race_classe_accessible, v_race_magie_accessible, v_mode_hyper_lectures, v_sort_bonus_au_nm, v_competence, v_resistance_combinaison,
--     v_creature_sort, v_groupe_controle, v_personnage_metier_bonus (aucun code, aucune autre vue, aucun outil ne les lit ; leur logique vit dans lib/sort-maitrise.mjs,
--     lib/fiche-moteur.mjs, serveur/ressources et les contrôles de la fiche) ;
--   - index accessoire_effet_cible_par_cible (aucune requête nommée) ;
--   - colonne mode_hyper_effet.libelle (la cible telle qu'écrite : copie du nom de la magie ou de la race liée) ; un lot passé qui l'écrit est lu sans elle
--     (COLONNES_DE_CONTENU_RETIREES). Sa seule lecture, le tableau du Mode Hyper du guide, lit désormais le nom lié.

DROP VIEW v_classe_capacite;
DROP VIEW v_race_classe_accessible;
DROP VIEW v_race_magie_accessible;
DROP VIEW v_mode_hyper_lectures;
DROP VIEW v_sort_bonus_au_nm;
DROP VIEW v_competence;
DROP VIEW v_resistance_combinaison;
DROP VIEW v_creature_sort;
DROP VIEW v_groupe_controle;
DROP VIEW v_personnage_metier_bonus;

DROP INDEX accessoire_effet_cible_par_cible;

ALTER TABLE mode_hyper_effet DROP COLUMN libelle;
