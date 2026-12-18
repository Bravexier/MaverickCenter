-- 0170 : vocabulaires du bestiaire en tables, jumeaux de `creature_attaque_type` retirés, vocabulaire des résistances élargi (chantier 10, relecture du 2026-12-14,
-- constats D6, D8 et D11 ; R366 : une information à un seul endroit ; R377 : type et alignement sont ceux de l'espèce). Structure seule : aucune valeur nouvelle, aucune fiche touchée.
-- 1. `monstre_type` et `alignement` : un vocabulaire par table (id = écriture normalisée en minuscules sans accent, `nom` = l'écriture la plus fréquente). `monstre_espece`
--    perd `type_brut` et `alignement_brut` et reçoit `type_id`, `alignement_id` (clés étrangères) ; une espèce dont l'écriture diffère de celle du vocabulaire (casse :
--    « Non-Mort » / « Non-mort », « Neutre mauvais » / « Neutre Mauvais ») la garde dans `type_ecriture` / `alignement_ecriture`, NULL sinon : aucune écriture d'origine perdue.
--    Une écriture qui ne diffère que par la casse n'est pas une valeur de plus ; « Chaotique Mauvaise » (autre mot) reste une valeur à part, rien n'est corrigé.
-- 2. `monstre.nom_brut` est retirée : c'est `nom` en capitales (311/311 avec toUpperCase de JavaScript, que SQLite ne sait pas faire avec les accents), servie calculée.
--    `monstre.categorie_brut` reste : 7 écritures d'origine (« Mini-Boss », « Mini boss »…) pour 3 valeurs, qu'aucune formule ne retrouve.
-- 3. `creature_attaque_type` : `type` n'est plus qu'une clé étrangère vers `type_degats` (le CHECK de 7 valeurs part), `libelle` (= `type` : 89/89) et `magie_id`
--    (= `type_degats.magie_id` : 89/89) sont retirés ; la magie d'un type se lit par `type_degats`. Aucune vue ne lit ces colonnes.
-- 4. `creature_capacite_resistance` et `invocation_resistance` : le CHECK de 5 valeurs de `cible_degat` part, la clé vers `type_degats` reste ; le CHECK d'exclusivité de l'arc
--    (`cible_type` et une seule colonne cible) existe déjà et est gardé. La vue `v_creature_resistance` se retire avant et se recrée à l'identique après.

CREATE TEMP TABLE garde_0170 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));
INSERT INTO garde_0170 (quoi, lignes) VALUES ('attaque_type_libelle_different_du_type', (SELECT count(*) FROM creature_attaque_type WHERE libelle IS NOT type));
INSERT INTO garde_0170 (quoi, lignes) VALUES ('attaque_type_magie_differente_de_celle_du_type',
  (SELECT count(*) FROM creature_attaque_type a JOIN type_degats t ON t.id = a.type WHERE a.magie_id IS NOT t.magie_id));
INSERT INTO garde_0170 (quoi, lignes) VALUES ('attaque_type_hors_type_degats', (SELECT count(*) FROM creature_attaque_type WHERE type NOT IN (SELECT id FROM type_degats)));
INSERT INTO garde_0170 (quoi, lignes) VALUES ('resistance_degat_hors_type_degats',
  (SELECT count(*) FROM creature_capacite_resistance WHERE cible_degat IS NOT NULL AND cible_degat NOT IN (SELECT id FROM type_degats))
  + (SELECT count(*) FROM invocation_resistance WHERE cible_degat IS NOT NULL AND cible_degat NOT IN (SELECT id FROM type_degats)));

-- Les écritures distinctes de chaque vocabulaire, leur clé (minuscules, sans accent, espace -> tiret) et leur effectif.
CREATE TEMP TABLE ecriture_0170 (genre TEXT NOT NULL, ecriture TEXT NOT NULL, cle TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL, PRIMARY KEY (genre, ecriture));
INSERT INTO ecriture_0170 (genre, ecriture, n) SELECT 'type', type_brut, count(*) FROM monstre_espece WHERE type_brut IS NOT NULL GROUP BY type_brut;
INSERT INTO ecriture_0170 (genre, ecriture, n) SELECT 'alignement', alignement_brut, count(*) FROM monstre_espece WHERE alignement_brut IS NOT NULL GROUP BY alignement_brut;
UPDATE ecriture_0170 SET cle = replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(ecriture), char(233), 'e'), char(232), 'e'), char(234), 'e'), char(235), 'e'), char(201), 'e'), char(200), 'e'), char(202), 'e'), char(224), 'a'), char(226), 'a'), char(228), 'a'), char(192), 'a'), char(194), 'a'), char(238), 'i'), char(239), 'i'), char(206), 'i'), char(244), 'o'), char(246), 'o'), char(212), 'o'), char(251), 'u'), char(249), 'u'), char(252), 'u'), char(217), 'u'), char(231), 'c'), char(199), 'c'), char(339), 'oe'), char(32), '-');
-- Une clé qui garderait un accent ou un signe non prévu est refusée par le CHECK de `id` (forme de `nom_cle`) à l'insertion ; une clé vide se garde ici.
INSERT INTO garde_0170 (quoi, lignes) VALUES ('cle_de_vocabulaire_vide', (SELECT count(*) FROM ecriture_0170 WHERE length(cle) = 0));

CREATE TABLE monstre_type (
  id  TEXT NOT NULL PRIMARY KEY CHECK (id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
  nom TEXT NOT NULL UNIQUE CHECK (length(nom) > 0)
) STRICT;

CREATE TABLE alignement (
  id  TEXT NOT NULL PRIMARY KEY CHECK (id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
  nom TEXT NOT NULL UNIQUE CHECK (length(nom) > 0)
) STRICT;

INSERT INTO monstre_type (id, nom)
SELECT cle, ecriture FROM (SELECT genre, cle, ecriture, row_number() OVER (PARTITION BY genre, cle ORDER BY n DESC, ecriture) AS rang FROM ecriture_0170)
WHERE genre = 'type' AND rang = 1 ORDER BY cle;
INSERT INTO alignement (id, nom)
SELECT cle, ecriture FROM (SELECT genre, cle, ecriture, row_number() OVER (PARTITION BY genre, cle ORDER BY n DESC, ecriture) AS rang FROM ecriture_0170)
WHERE genre = 'alignement' AND rang = 1 ORDER BY cle;

ALTER TABLE monstre_espece ADD COLUMN type_id TEXT REFERENCES monstre_type(id);
ALTER TABLE monstre_espece ADD COLUMN type_ecriture TEXT CHECK (type_ecriture IS NULL OR (length(type_ecriture) > 0 AND type_id IS NOT NULL));
ALTER TABLE monstre_espece ADD COLUMN alignement_id TEXT REFERENCES alignement(id);
ALTER TABLE monstre_espece ADD COLUMN alignement_ecriture TEXT CHECK (alignement_ecriture IS NULL OR (length(alignement_ecriture) > 0 AND alignement_id IS NOT NULL));

UPDATE monstre_espece SET
  type_id       = (SELECT e.cle FROM ecriture_0170 e WHERE e.genre = 'type' AND e.ecriture = monstre_espece.type_brut),
  alignement_id = (SELECT e.cle FROM ecriture_0170 e WHERE e.genre = 'alignement' AND e.ecriture = monstre_espece.alignement_brut);
UPDATE monstre_espece SET
  type_ecriture       = CASE WHEN type_brut IS NOT NULL AND type_brut IS NOT (SELECT t.nom FROM monstre_type t WHERE t.id = monstre_espece.type_id) THEN type_brut END,
  alignement_ecriture = CASE WHEN alignement_brut IS NOT NULL AND alignement_brut IS NOT (SELECT a.nom FROM alignement a WHERE a.id = monstre_espece.alignement_id) THEN alignement_brut END;

INSERT INTO garde_0170 (quoi, lignes) VALUES ('type_ou_alignement_non_restitue',
  (SELECT count(*) FROM monstre_espece e
     WHERE e.type_brut IS NOT coalesce(e.type_ecriture, (SELECT t.nom FROM monstre_type t WHERE t.id = e.type_id))
        OR e.alignement_brut IS NOT coalesce(e.alignement_ecriture, (SELECT a.nom FROM alignement a WHERE a.id = e.alignement_id))));

ALTER TABLE monstre_espece DROP COLUMN type_brut;
ALTER TABLE monstre_espece DROP COLUMN alignement_brut;
ALTER TABLE monstre DROP COLUMN nom_brut;

CREATE INDEX monstre_espece_type_fk ON monstre_espece (type_id) WHERE type_id IS NOT NULL;
CREATE INDEX monstre_espece_alignement_fk ON monstre_espece (alignement_id) WHERE alignement_id IS NOT NULL;

DROP VIEW v_creature_resistance;

CREATE TABLE creature_attaque_type_neuve (
  attaque_id TEXT    NOT NULL REFERENCES creature_attaque(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  type       TEXT    NOT NULL REFERENCES type_degats(id),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (attaque_id, rang),
  UNIQUE (attaque_id, type)
) STRICT, WITHOUT ROWID;
INSERT INTO creature_attaque_type_neuve (attaque_id, rang, type, origine, source_ref) SELECT attaque_id, rang, type, origine, source_ref FROM creature_attaque_type;
DROP TABLE creature_attaque_type;
ALTER TABLE creature_attaque_type_neuve RENAME TO creature_attaque_type;
CREATE INDEX creature_attaque_type_type ON creature_attaque_type (type);

CREATE TABLE creature_capacite_resistance_neuve (
  capacite_id    TEXT    NOT NULL REFERENCES creature_capacite(id),
  rang           INTEGER NOT NULL CHECK (rang >= 1),
  sens           TEXT    NOT NULL CHECK (sens IN ('resistance', 'vulnerabilite', 'immunite', 'sensibilite')),
  sens_brut      TEXT    NOT NULL,
  cible_type     TEXT    NOT NULL CHECK (cible_type IN ('magie', 'etat', 'degat', 'autre')),
  cible_magie_id TEXT    REFERENCES magie(id),
  cible_etat_id  TEXT    REFERENCES etat(id),
  cible_degat    TEXT    REFERENCES type_degats(id),
  cible_brut     TEXT    NOT NULL,
  extrait        TEXT    NOT NULL,
  origine        TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref     TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (capacite_id, rang),
  CHECK ((cible_type = 'magie' AND cible_magie_id IS NOT NULL AND cible_etat_id IS NULL     AND cible_degat IS NULL)
      OR (cible_type = 'etat'  AND cible_etat_id  IS NOT NULL AND cible_magie_id IS NULL    AND cible_degat IS NULL)
      OR (cible_type = 'degat' AND cible_degat    IS NOT NULL AND cible_magie_id IS NULL    AND cible_etat_id IS NULL)
      OR (cible_type = 'autre' AND cible_magie_id IS NULL     AND cible_etat_id IS NULL     AND cible_degat IS NULL))
) STRICT, WITHOUT ROWID;
INSERT INTO creature_capacite_resistance_neuve (capacite_id, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref)
SELECT capacite_id, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref FROM creature_capacite_resistance;
DROP TABLE creature_capacite_resistance;
ALTER TABLE creature_capacite_resistance_neuve RENAME TO creature_capacite_resistance;
CREATE INDEX creature_capacite_resistance_cible ON creature_capacite_resistance (sens, cible_type, cible_magie_id, cible_etat_id, cible_degat);
CREATE INDEX creature_capacite_resistance_cible_degat_fk ON creature_capacite_resistance (cible_degat) WHERE cible_degat IS NOT NULL;
CREATE INDEX creature_capacite_resistance_cible_etat_fk ON creature_capacite_resistance (cible_etat_id) WHERE cible_etat_id IS NOT NULL;
CREATE INDEX creature_capacite_resistance_cible_magie_fk ON creature_capacite_resistance (cible_magie_id) WHERE cible_magie_id IS NOT NULL;

CREATE TABLE invocation_resistance_neuve (
  capacite_commune_id TEXT    NOT NULL REFERENCES invocation_capacite_commune(id),
  rang                INTEGER NOT NULL CHECK (rang >= 1),
  sens                TEXT    NOT NULL CHECK (sens IN ('resistance', 'vulnerabilite', 'immunite', 'sensibilite')),
  sens_brut           TEXT    NOT NULL,
  cible_type          TEXT    NOT NULL CHECK (cible_type IN ('magie', 'etat', 'degat', 'autre')),
  cible_magie_id      TEXT    REFERENCES magie(id),
  cible_etat_id       TEXT    REFERENCES etat(id),
  cible_degat         TEXT    REFERENCES type_degats(id),
  cible_brut          TEXT    NOT NULL,
  extrait             TEXT    NOT NULL,
  origine             TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref          TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (capacite_commune_id, rang),
  CHECK ((cible_type = 'magie' AND cible_magie_id IS NOT NULL AND cible_etat_id IS NULL     AND cible_degat IS NULL)
      OR (cible_type = 'etat'  AND cible_etat_id  IS NOT NULL AND cible_magie_id IS NULL    AND cible_degat IS NULL)
      OR (cible_type = 'degat' AND cible_degat    IS NOT NULL AND cible_magie_id IS NULL    AND cible_etat_id IS NULL)
      OR (cible_type = 'autre' AND cible_magie_id IS NULL     AND cible_etat_id IS NULL     AND cible_degat IS NULL))
) STRICT, WITHOUT ROWID;
INSERT INTO invocation_resistance_neuve (capacite_commune_id, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref)
SELECT capacite_commune_id, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref FROM invocation_resistance;
DROP TABLE invocation_resistance;
ALTER TABLE invocation_resistance_neuve RENAME TO invocation_resistance;
CREATE INDEX invocation_resistance_cible ON invocation_resistance (sens, cible_type, cible_magie_id, cible_etat_id, cible_degat);
CREATE INDEX invocation_resistance_cible_degat_fk ON invocation_resistance (cible_degat) WHERE cible_degat IS NOT NULL;
CREATE INDEX invocation_resistance_cible_etat_fk ON invocation_resistance (cible_etat_id) WHERE cible_etat_id IS NOT NULL;
CREATE INDEX invocation_resistance_cible_magie_fk ON invocation_resistance (cible_magie_id) WHERE cible_magie_id IS NOT NULL;

CREATE VIEW v_creature_resistance AS
  SELECT ca.creature_id AS creature_id, r.sens AS sens, r.sens_brut AS sens_brut, r.cible_type AS cible_type,
         r.cible_magie_id AS cible_magie_id, r.cible_etat_id AS cible_etat_id, r.cible_degat AS cible_degat,
         r.cible_brut AS cible_brut, 'capacite' AS provenance, ca.id AS source_id, ca.npm_min AS npm_min,
         NULL AS via_magie_id
    FROM creature_capacite_resistance r JOIN creature_capacite ca ON ca.id = r.capacite_id
  UNION ALL
  SELECT c.id, r.sens, r.sens_brut, r.cible_type, r.cible_magie_id, r.cible_etat_id, r.cible_degat, r.cible_brut,
         'commune', r.capacite_commune_id, NULL, NULL
    FROM invocation_resistance r
    JOIN invocation_capacite_commune k ON k.id = r.capacite_commune_id
    JOIN creature c ON c.invocation_id = k.invocation_id
  UNION ALL
  SELECT DISTINCT c.id, mr.sens, NULL, 'magie', mr.cible_magie_id, NULL, NULL, mr.cible_brut,
         'element', k.id, NULL, mr.magie_id
    FROM creature c
    JOIN invocation_capacite_commune k ON k.invocation_id = c.invocation_id AND k.nom_cle = 'elementaire'
    JOIN invocation_bloc_magie bm ON bm.bloc_id = c.bloc_id
    JOIN magie_resistance mr ON mr.magie_id = bm.magie_id AND mr.cible_type = 'magie';
