-- 0176 : l'affinité et le type d'un ingrédient d'alchimie ne sont plus écrits deux fois (chantier 11 « Équipement », relecture du 2026-12-14, constat E7 cas (a) ;
-- R366 : la valeur typée fait foi, le texte se rend à partir d'elle).
-- 1. `affinite.libelle` redisait `magie.nom` pour les 14 affinités liées à une magie (`magie_id`, migration 0158) : il n'est plus écrit que pour une affinité sans
--    magie (« Santé + Chakra », « 4ème barre ») ; NULL = le nom de sa magie. Le libellé effectif se lit sur la vue `v_affinite`.
-- 2. `ingredient_alchimie.type_brut` (= `type` suivi de « (majeur) » quand `majeur` = 1) et `affinite_brut` (= le libellé de son affinité) sont retirées : la vue
--    `v_ingredient_alchimie` les rend. La saisie garde ces deux champs (colonnes virtuelles) : le service en tire `type`, `majeur` et `affinite_id`.
-- Structure seule : ce que chaque lecteur sert est inchangé. La garde arrête la migration, sans rien écrire, au moindre écart. Les recettes gardent leur fragment
-- (`recette_ingredient.texte`) : c'est l'écriture de la source (16 lignes écrivent « Chakra + Barrière » pour l'affinité « Barrière + Chakra »).

CREATE TEMP TABLE garde_0176 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

INSERT INTO garde_0176 (quoi, lignes) VALUES ('affinite_libelle_different_de_sa_magie',
  (SELECT count(*) FROM affinite a JOIN magie m ON m.id = a.magie_id WHERE a.libelle IS NOT m.nom));
INSERT INTO garde_0176 (quoi, lignes) VALUES ('ingredient_affinite_differente',
  (SELECT count(*) FROM ingredient_alchimie i JOIN affinite a ON a.id = i.affinite_id LEFT JOIN magie m ON m.id = a.magie_id
    WHERE i.affinite_brut IS NOT coalesce(m.nom, a.libelle)));
INSERT INTO garde_0176 (quoi, lignes) VALUES ('ingredient_type_different',
  (SELECT count(*) FROM ingredient_alchimie WHERE type_brut IS NOT type || CASE WHEN majeur = 1 THEN char(32, 40) || 'majeur' || char(41) ELSE '' END));

DROP VIEW v_page_entite;

CREATE TABLE affinite__0176 (
  id              TEXT    NOT NULL PRIMARY KEY,       -- composantes normalisées, triées, jointes par '+' : 'sante', 'chakra+sante', 'regeneration-chakra', '4eme-barre', 'espace-temps'
  libelle         TEXT    CHECK (libelle IS NULL OR length(libelle) > 0),   -- première écriture rencontrée (ordre des listes d'ingrédients) : « Santé + Chakra » ; NULL = celui de sa magie (migration 0176) : voir v_affinite
  nb_composantes  INTEGER NOT NULL CHECK (nb_composantes >= 1),
  origine         TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  magie_id        TEXT    REFERENCES magie(id),       -- la magie de même nom, là où l'id de l'affinité est la clé du nom de la magie (migration 0158 : 'feu', 'arcane'…) ; NULL : pas de magie
  CHECK ((libelle IS NULL) = (magie_id IS NOT NULL))
) STRICT;

INSERT INTO affinite__0176 (id, libelle, nb_composantes, origine, source_ref, remarque, magie_id)
  SELECT id, CASE WHEN magie_id IS NULL THEN libelle END, nb_composantes, origine, source_ref, remarque, magie_id FROM affinite;

DROP TABLE affinite;
ALTER TABLE affinite__0176 RENAME TO affinite;

CREATE UNIQUE INDEX affinite_magie ON affinite (magie_id) WHERE magie_id IS NOT NULL;   -- deux affinités n'ont jamais la même magie (migration 0158) ; clé étrangère

ALTER TABLE ingredient_alchimie DROP COLUMN type_brut;
ALTER TABLE ingredient_alchimie DROP COLUMN affinite_brut;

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
    SELECT 'regle_constante', id, page_id, 0 FROM regle_constante WHERE page_id IS NOT NULL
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

CREATE VIEW v_affinite (id, libelle, nb_composantes, magie_id) AS
  SELECT a.id, coalesce(a.libelle, m.nom), a.nb_composantes, a.magie_id
  FROM affinite a LEFT JOIN magie m ON m.id = a.magie_id;

CREATE VIEW v_ingredient_alchimie (ressource_id, type_brut, affinite_brut) AS
  SELECT i.ressource_id, i.type || CASE WHEN i.majeur = 1 THEN ' (majeur)' ELSE '' END, coalesce(a.libelle, m.nom)
  FROM ingredient_alchimie i JOIN affinite a ON a.id = i.affinite_id LEFT JOIN magie m ON m.id = a.magie_id;
