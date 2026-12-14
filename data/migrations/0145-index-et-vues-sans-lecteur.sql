-- 0145 : index et vues sans lecteur (chantier 2 de la correction de la base, 2026-12-14). Structure seule : aucune valeur écrite.
-- Relevé, méthode et preuves : docs/sql/index-releve-0145.md.
-- 1. Retrait de 48 index : 46 sans lecteur (aucun plan des requêtes du site, du service, des importeurs et des vues ne les choisit ; aucun ne sert une
--    contrainte UNIQUE ou clé primaire, ni une clé étrangère) et 2 préfixes d'un autre index (capacite_specialite, monstre_par_espece).
-- 2. Retrait de la vue v_capacite_partagee (aucun lecteur) et de la colonne puissance_magique_max_feuille de v_niveau (aucun lecteur ; la vue est recréée sans elle).
-- 3. Neuf index ajoutés, chacun pour une requête nommée (plan SCAN puis SEARCH) : huit clés étrangères sans index, et la lecture de historique_modification par version.

-- 1. Index retirés
DROP INDEX accessoire_effet_bonus;
DROP INDEX arme_cout;
DROP INDEX arme_nom_cle;
DROP INDEX armure_ap_am;
DROP INDEX armure_nom_cle;
DROP INDEX armure_type;
DROP INDEX bouclier_ap_am;
DROP INDEX capacite_limite;
DROP INDEX capacite_nom_cle;
DROP INDEX capacite_type;
DROP INDEX creature_sante;
DROP INDEX creature_vitesse;
DROP INDEX creature_attaque_nom;
DROP INDEX creature_capacite_nom;
DROP INDEX creature_capacite_npm;
DROP INDEX etat_type;
DROP INDEX ethnie_bonus_am;
DROP INDEX ethnie_bonus_ap;
DROP INDEX ethnie_bonus_barriere;
DROP INDEX ethnie_bonus_chakra;
DROP INDEX ethnie_bonus_pv;
DROP INDEX ethnie_bonus_vitesse;
DROP INDEX evenement_titre;
DROP INDEX familier_nom_cle;
DROP INDEX machine_guerre_degats;
DROP INDEX maladie_nom_cle;
DROP INDEX materiau_arme_bonus;
DROP INDEX materiau_armure_type;
DROP INDEX metier_peut_fabriquer;
DROP INDEX monstre_categorie;
DROP INDEX monstre_ep;
DROP INDEX potion_famille;
DROP INDEX race_am;
DROP INDEX race_ap;
DROP INDEX race_barriere_bonus;
DROP INDEX race_chakra_depart;
DROP INDEX race_don_base_nom;
DROP INDEX race_sante;
DROP INDEX race_vitesse_nage;
DROP INDEX race_vitesse_terre;
DROP INDEX ressource_prix;
DROP INDEX sort_cout_chakra;
DROP INDEX sort_nom_cle;
DROP INDEX sort_portee;
DROP INDEX sort_zone_forme;
DROP INDEX utilisateur_role_role;
DROP INDEX capacite_specialite;
DROP INDEX monstre_par_espece;

-- 2. Vues
DROP VIEW v_capacite_partagee;
DROP VIEW v_niveau;
CREATE VIEW v_niveau AS
SELECT n.niveau,
       n.xp_min,
       (SELECT MIN(s.xp_min) - 1 FROM niveau_global s WHERE s.niveau = n.niveau + 1) AS xp_max,
       SUM(COALESCE(n.points_competences, 0))          OVER w AS points_competences_cumul,
       SUM(COALESCE(n.points_attributs, 0))            OVER w AS points_attributs_cumul,
       SUM(COALESCE(n.caracteristiques_a_repartir, 0)) OVER w AS caracteristiques_a_repartir_cumul,
       SUM(COALESCE(n.maximum_naturel_bonus, 0))       OVER w AS maximum_naturel_bonus_cumul,
       SUM(COALESCE(n.niveaux_classe, 0))              OVER w AS niveaux_classe_cumul,
       SUM(COALESCE(n.niveaux_maitrise, 0))            OVER w AS niveaux_maitrise_cumul,
       SUM(CASE WHEN n.de_attributs_bonus IS NULL THEN 0 ELSE 1 END) OVER w AS des_attributs_cumul,
       SUM(COALESCE(n.de_attributs_min, 0))            OVER w AS de_attributs_min_cumul,
       SUM(COALESCE(n.de_attributs_max, 0))            OVER w AS de_attributs_max_cumul,
       (SELECT s.valeur FROM seuil_niveau s WHERE s.regle = 'caracteristiques_total'
         AND s.niveau_min <= n.niveau ORDER BY s.niveau_min DESC LIMIT 1) AS caracteristiques_total,
       (SELECT s.valeur FROM seuil_niveau s WHERE s.regle = 'competence_naturel_max'
         AND s.niveau_min <= n.niveau ORDER BY s.niveau_min DESC LIMIT 1) AS competence_naturel_max,
       MAX(n.puissance_magique) OVER w AS puissance_magique_max_guide
FROM niveau_global n
WINDOW w AS (ORDER BY n.niveau ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW);

-- 3. Index ajoutés
CREATE INDEX arme_elementaire_type_competence_fk ON arme_elementaire_type_competence (competence_id);
CREATE INDEX arme_famille_type_elementaire_fk ON arme_famille (type_elementaire_id) WHERE type_elementaire_id IS NOT NULL;
CREATE INDEX maitrise_arme_part_sauf_famille_fk ON maitrise_arme_part (sauf_arme_famille_id) WHERE sauf_arme_famille_id IS NOT NULL;
CREATE INDEX monstre_attaque_type_type_fk ON monstre_attaque_type (type);
CREATE INDEX monstre_espece_groupe_fk ON monstre_espece (groupe_id) WHERE groupe_id IS NOT NULL;
CREATE INDEX posture_critique_competence_fk ON posture_critique (competence_id);
CREATE INDEX type_degats_magie_fk ON type_degats (magie_id) WHERE magie_id IS NOT NULL;
CREATE INDEX type_degats_mot_cle_fk ON type_degats (mot_cle_id) WHERE mot_cle_id IS NOT NULL;
CREATE INDEX historique_modification_version ON historique_modification (version) WHERE version IS NOT NULL;
