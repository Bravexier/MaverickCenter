-- 0139 : retrait de la recherche plein texte et des liens de la base (décision R326, choix A du propriétaire). Structure seule.
-- Quatre tables dérivées (page_fts, entite_fts, lien, lien_candidat), jamais exportées dans data/rows, que le site ne lit plus.
-- Les deux vues qui lisent `lien` partent d'abord ; lien_candidat (clé étrangère vers lien) part avant lien, avec son index.
-- Aucun déclencheur ne les touche ; les tables d'ombre de FTS5 partent avec leur table.
DROP VIEW lien_a_creer;
DROP VIEW lien_page;
DROP INDEX lien_candidat_candidat_page_fk;
DROP TABLE lien_candidat;
DROP INDEX lien_cible;
DROP INDEX lien_etat;
DROP TABLE lien;
DROP TABLE page_fts;
DROP TABLE entite_fts;
