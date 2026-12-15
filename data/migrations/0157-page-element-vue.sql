-- 0157 : la page d'un élément se dit une fois, par la structure de l'élément (chantier 6 « Page ↔ élément », tranche 1, 2026-12-15 : relecture du 2026-12-14,
-- constat A2). page_entite (3 957 lignes) dit la même chose que quatre structures : l'id partagé (l'élément a l'id de sa page : principale = 1), la clé
-- étrangère vers l'élément parent qui a sa page (sort.magie_id, specialite.classe_id…), la page constante d'une table, et une colonne page_id propre à la table.
-- Cette migration ne retire pas page_entite (elle reste stockée et écrite pendant la transition) : elle pose les trois choses que la vue v_page_entite lit.
--   * page_table(entite_table, page_id) : la page des tables dont toutes les lignes pointent la même page (32 tables : armure, arme, bouclier, peuple, objet_depart…).
--     Ses lignes sont du mapping de structure ; elles sont recopiées de page_entite, jamais écrites ici. La garde arrête la migration si l'une de ces tables
--     a plus d'une page.
--   * maladie.page_id (nullable, clé étrangère vers page, index) : 17 lignes sur 2 pages (« ressources/maladie » et « ressources/fievre-des-marais »), que ni l'id
--     partagé ni une clé étrangère ne disent ; remplie depuis page_entite.
--   * v_page_entite(entite_table, entite_id, page_id, principale) : l'union des quatre voies, sans la colonne origine (provenance retirée). principale = 1 pour
--     l'id partagé et pour la maladie seule sur sa page, 0 ailleurs. Une ligne de plus que page_entite si une table à page_id a une ligne absente de page_entite.
-- Les tables d'une voie qui lisent une clé étrangère (sort, specialite, ethnie, race_don, creature_attaque, creature_capacite, invocation_bloc,
-- invocation_capacite_commune, magie_specialisation) ont déjà leur index ; amelioration_equipement lit la page de sa cible (amelioration_cible, 0155).
-- Les lectures par (entite_table, entite_id) ne parcourent rien : la constante du branchement écarte les autres tables ; le filtre extérieur écarte la page NULL
-- (une table absente de page_table).

CREATE TEMP TABLE garde_0157 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));
INSERT INTO garde_0157 (quoi, lignes) VALUES ('table_a_page_constante_sur_plusieurs_pages',
  (SELECT count(*) FROM (SELECT entite_table FROM page_entite WHERE entite_table IN (
    'accessoire_effet', 'accessoire_emplacement', 'accessoire_propriete', 'affinite', 'arme', 'arme_elementaire', 'arme_famille', 'arme_type', 'armure',
    'armure_elementaire', 'armure_emplacement', 'batiment', 'baton_magique', 'bouclier', 'bouclier_classe', 'bouclier_poids', 'caracteristique',
    'classe_annexe_entree', 'competence', 'echelle_relation', 'etat', 'familier', 'fiole_verre', 'machine_guerre', 'meteo', 'mode_super_objet',
    'monnaie', 'niveau_alchimie', 'objet_depart', 'peuple', 'posture', 'type_don'
  ) GROUP BY entite_table HAVING count(DISTINCT page_id) > 1)));

CREATE TABLE page_table (
  entite_table TEXT NOT NULL PRIMARY KEY CHECK (length(entite_table) > 0 AND entite_table NOT GLOB '*[^a-z_]*'),
  page_id      TEXT NOT NULL REFERENCES page(id)
) STRICT;
CREATE INDEX page_table_page ON page_table (page_id);

INSERT INTO page_table (entite_table, page_id)
  SELECT entite_table, min(page_id) FROM page_entite WHERE entite_table IN (
    'accessoire_effet', 'accessoire_emplacement', 'accessoire_propriete', 'affinite', 'arme', 'arme_elementaire', 'arme_famille', 'arme_type', 'armure',
    'armure_elementaire', 'armure_emplacement', 'batiment', 'baton_magique', 'bouclier', 'bouclier_classe', 'bouclier_poids', 'caracteristique',
    'classe_annexe_entree', 'competence', 'echelle_relation', 'etat', 'familier', 'fiole_verre', 'machine_guerre', 'meteo', 'mode_super_objet',
    'monnaie', 'niveau_alchimie', 'objet_depart', 'peuple', 'posture', 'type_don'
  ) GROUP BY entite_table;

ALTER TABLE maladie ADD COLUMN page_id TEXT REFERENCES page(id);
UPDATE maladie SET page_id = (SELECT page_id FROM page_entite WHERE entite_table = 'maladie' AND entite_id = maladie.id);
CREATE INDEX maladie_page ON maladie (page_id);

DROP TABLE garde_0157;

CREATE VIEW v_page_entite (entite_table, entite_id, page_id, principale) AS
SELECT * FROM (
    SELECT 'capacite' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM capacite
    UNION ALL
    SELECT 'classe' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM classe
    UNION ALL
    SELECT 'creature' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM creature
    UNION ALL
    SELECT 'invocation' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM invocation
    UNION ALL
    SELECT 'magie' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM magie
    UNION ALL
    SELECT 'metier' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM metier
    UNION ALL
    SELECT 'race' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM race
    UNION ALL
    SELECT 'maladie', m.id, m.page_id, NOT EXISTS (SELECT 1 FROM maladie AS autre WHERE autre.page_id = m.page_id AND autre.id <> m.id) FROM maladie AS m
    UNION ALL
    SELECT 'sort', id, magie_id, 0 FROM sort
    UNION ALL
    SELECT 'specialite', id, classe_id, 0 FROM specialite
    UNION ALL
    SELECT 'ethnie', id, race_id, 0 FROM ethnie
    UNION ALL
    SELECT 'race_don', id, race_id, 0 FROM race_don
    UNION ALL
    SELECT 'creature_attaque', id, creature_id, 0 FROM creature_attaque
    UNION ALL
    SELECT 'creature_capacite', id, creature_id, 0 FROM creature_capacite
    UNION ALL
    SELECT 'invocation_bloc', id, invocation_id, 0 FROM invocation_bloc
    UNION ALL
    SELECT 'invocation_capacite_commune', id, invocation_id, 0 FROM invocation_capacite_commune
    UNION ALL
    SELECT 'magie_specialisation', id, magie_id, 0 FROM magie_specialisation
    UNION ALL
    SELECT 'amelioration_equipement', id, (SELECT page_id FROM amelioration_cible WHERE id = amelioration_equipement.cible), 0 FROM amelioration_equipement
    UNION ALL
    SELECT 'ressource', id, page_id, 0 FROM ressource
    UNION ALL
    SELECT 'recette', id, page_id, 0 FROM recette
    UNION ALL
    SELECT 'constante_equipement', id, page_id, 0 FROM constante_equipement
    UNION ALL
    SELECT 'mode_texte', id, page_id, 0 FROM mode_texte
    UNION ALL
    SELECT 'accessoire_effet', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_effet'), 0 FROM accessoire_effet
    UNION ALL
    SELECT 'accessoire_emplacement', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_emplacement'), 0 FROM accessoire_emplacement
    UNION ALL
    SELECT 'accessoire_propriete', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_propriete'), 0 FROM accessoire_propriete
    UNION ALL
    SELECT 'affinite', id, (SELECT page_id FROM page_table WHERE entite_table = 'affinite'), 0 FROM affinite
    UNION ALL
    SELECT 'arme', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme'), 0 FROM arme
    UNION ALL
    SELECT 'arme_elementaire', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_elementaire'), 0 FROM arme_elementaire
    UNION ALL
    SELECT 'arme_famille', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_famille'), 0 FROM arme_famille
    UNION ALL
    SELECT 'arme_type', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_type'), 0 FROM arme_type
    UNION ALL
    SELECT 'armure', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure'), 0 FROM armure
    UNION ALL
    SELECT 'armure_elementaire', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure_elementaire'), 0 FROM armure_elementaire
    UNION ALL
    SELECT 'armure_emplacement', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure_emplacement'), 0 FROM armure_emplacement
    UNION ALL
    SELECT 'batiment', id, (SELECT page_id FROM page_table WHERE entite_table = 'batiment'), 0 FROM batiment
    UNION ALL
    SELECT 'baton_magique', id, (SELECT page_id FROM page_table WHERE entite_table = 'baton_magique'), 0 FROM baton_magique
    UNION ALL
    SELECT 'bouclier', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier'), 0 FROM bouclier
    UNION ALL
    SELECT 'bouclier_classe', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier_classe'), 0 FROM bouclier_classe
    UNION ALL
    SELECT 'bouclier_poids', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier_poids'), 0 FROM bouclier_poids
    UNION ALL
    SELECT 'caracteristique', id, (SELECT page_id FROM page_table WHERE entite_table = 'caracteristique'), 0 FROM caracteristique
    UNION ALL
    SELECT 'classe_annexe_entree', id, (SELECT page_id FROM page_table WHERE entite_table = 'classe_annexe_entree'), 0 FROM classe_annexe_entree
    UNION ALL
    SELECT 'competence', id, (SELECT page_id FROM page_table WHERE entite_table = 'competence'), 0 FROM competence
    UNION ALL
    SELECT 'echelle_relation', id, (SELECT page_id FROM page_table WHERE entite_table = 'echelle_relation'), 0 FROM echelle_relation
    UNION ALL
    SELECT 'etat', id, (SELECT page_id FROM page_table WHERE entite_table = 'etat'), 0 FROM etat
    UNION ALL
    SELECT 'familier', id, (SELECT page_id FROM page_table WHERE entite_table = 'familier'), 0 FROM familier
    UNION ALL
    SELECT 'fiole_verre', id, (SELECT page_id FROM page_table WHERE entite_table = 'fiole_verre'), 0 FROM fiole_verre
    UNION ALL
    SELECT 'machine_guerre', id, (SELECT page_id FROM page_table WHERE entite_table = 'machine_guerre'), 0 FROM machine_guerre
    UNION ALL
    SELECT 'meteo', id, (SELECT page_id FROM page_table WHERE entite_table = 'meteo'), 0 FROM meteo
    UNION ALL
    SELECT 'mode_super_objet', id, (SELECT page_id FROM page_table WHERE entite_table = 'mode_super_objet'), 0 FROM mode_super_objet
    UNION ALL
    SELECT 'monnaie', id, (SELECT page_id FROM page_table WHERE entite_table = 'monnaie'), 0 FROM monnaie
    UNION ALL
    SELECT 'niveau_alchimie', id, (SELECT page_id FROM page_table WHERE entite_table = 'niveau_alchimie'), 0 FROM niveau_alchimie
    UNION ALL
    SELECT 'objet_depart', id, (SELECT page_id FROM page_table WHERE entite_table = 'objet_depart'), 0 FROM objet_depart
    UNION ALL
    SELECT 'peuple', id, (SELECT page_id FROM page_table WHERE entite_table = 'peuple'), 0 FROM peuple
    UNION ALL
    SELECT 'posture', id, (SELECT page_id FROM page_table WHERE entite_table = 'posture'), 0 FROM posture
    UNION ALL
    SELECT 'type_don', id, (SELECT page_id FROM page_table WHERE entite_table = 'type_don'), 0 FROM type_don
) WHERE page_id IS NOT NULL;
