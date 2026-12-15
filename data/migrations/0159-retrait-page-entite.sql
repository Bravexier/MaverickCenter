-- Chantier 6, tranche 2 : retrait de page_entite. La page d'un élément se lit désormais par la seule vue v_page_entite (migration 0157), calculée de la
-- structure des éléments (id partagé, clé étrangère vers le parent, page_table, colonne page_id). La vue ne lit pas la table retirée : aucun
-- lecteur SQL (vue, déclencheur, index d'une autre table) ne la cite. Structure seule, aucune donnée.
DROP INDEX page_entite_page;
DROP INDEX page_entite_principale;
DROP TABLE page_entite;
