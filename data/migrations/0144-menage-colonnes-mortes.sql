-- 0144 : ménage de la base (chantier 1 de la correction du 2026-12-14). Structure seule : des retraits, aucune valeur écrite.
-- Quatre objets que rien ne remplit ni ne lit plus : dieu.dans_liste_magie (constante), la table magie_role (vide),
-- invocation.tableau_titre et invocation.tableau_sort_id (jamais renseignés depuis la 0117, R237 (7)), classe.chose_a_savoir_lien (jamais renseignée).
-- Les index partent avant leur colonne ou leur table. Aucune vue ni aucun déclencheur ne les cite.
-- tableau_sort_id part avant tableau_titre : sa contrainte CHECK lit tableau_titre.
DROP INDEX magie_role_role;
DROP TABLE magie_role;
DROP INDEX invocation_tableau_sort;
ALTER TABLE invocation DROP COLUMN tableau_sort_id;
ALTER TABLE invocation DROP COLUMN tableau_titre;
ALTER TABLE classe DROP COLUMN chose_a_savoir_lien;
ALTER TABLE dieu DROP COLUMN dans_liste_magie;
