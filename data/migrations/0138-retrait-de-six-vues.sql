-- 0138 : retrait de six vues que rien ne lit (décision R325). Structure seule : aucune table ni ligne ne change.
-- v_ressource_recette lit v_ingredient_possible : elle part la première.
DROP VIEW v_ressource_recette;
DROP VIEW v_ingredient_possible;
DROP VIEW v_metier_recette;
DROP VIEW v_potion;
DROP VIEW v_arme_composee;
DROP VIEW v_armure_piece;
