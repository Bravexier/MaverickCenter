-- 0161 : v_mot_cle_synonyme se lit par ses trois parents (chantier 8 de la correction de la base, A1 : la cible `synonyme.mot_cle_id` est abandonnée, R368 ;
-- `synonyme` garde `page_id`, `sort_id` et `repere_id`). Même contenu, mêmes colonnes dans le même ordre, mêmes lignes : l'ancienne vue coalesçait deux LEFT JOIN
-- sur un `coalesce`, donc `WHERE mot_cle_id = ?` parcourait toute la table (SCAN y) ; la nouvelle est l'UNION ALL des trois parents (CHECK « exactement un » :
-- chaque synonyme est dans une seule branche), et un filtre sur `mot_cle_id` descend dans chacune, par `page_ancre_mot_cle`, `sort_ancre_mot_cle` et
-- `synonyme_repere`. Structure seule : aucune table ni donnée touchée ; aucune vue ni déclencheur ne lit celle-ci.
DROP VIEW v_mot_cle_synonyme;
CREATE VIEW v_mot_cle_synonyme AS
  SELECT y.id, p.mot_cle_id AS mot_cle_id, y.libelle, y.libelle_cle, y.ordre
  FROM synonyme y JOIN page p ON p.id = y.page_id
  UNION ALL
  SELECT y.id, s.mot_cle_id, y.libelle, y.libelle_cle, y.ordre
  FROM synonyme y JOIN sort s ON s.id = y.sort_id
  UNION ALL
  SELECT y.id, y.repere_id, y.libelle, y.libelle_cle, y.ordre
  FROM synonyme y WHERE y.repere_id IS NOT NULL;
