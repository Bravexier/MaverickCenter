-- 0148 : garde-fous des ressources (chantier 3 de la correction de la base, 2026-12-14 : relecture du 2026-12-14, constats E9 et E10). Structure seule : aucune valeur écrite.
--   * E9 : chacune des neuf extensions de ressource (materiau_arme, materiau_armure, materiau_bouclier, materiau, gemme, bois, ingredient_alchimie, potion, kit_alchimie)
--     a un genre constant. Elle reçoit la colonne « genre » (NOT NULL, valeur par défaut et CHECK de son genre : aucune insertion ne change) et la clé
--     étrangère composée (ressource_id, genre) vers ressource(id, genre) à la place de la clé simple : une ligne gemme sur une ressource de genre bois est refusée.
--     La clé parente est l'index UNIQUE ressource_id_genre. recette_produit et baton_magique ne changent pas ;
--   * E10 : bouclier.materiau_id, armure.materiau_ligne_id et materiau_colonne_id, accessoire_monture.materiau_id, accessoire_effet_gemme.gemme_id visent l'extension
--     (materiau_bouclier, materiau_armure, materiau, gemme) au lieu de ressource. Leurs index existent déjà.
-- Les tables sont refaites (copie, retrait de l'ancienne, renommage) comme aux 0136 et 0137 : une clé étrangère ne s'ajoute pas par ALTER TABLE. Les clés étrangères
-- sont suspendues par qui l'applique. Les vues qui lisent ces tables sont retirées d'abord et recréées à l'identique. La garde arrête la migration, sans rien écrire,
-- si une ligne ne respecte pas la clé nouvelle ou si une copie perd une ligne.

-- Les vues qui lisent une table refaite (ou une vue qui en lit une) se retirent d'abord et se recréent à l'identique à la fin : v_objet_ceinture, v_personnage_controle.
DROP VIEW v_objet_ceinture;
DROP VIEW v_personnage_controle;

CREATE TEMP TABLE garde_0148 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('materiau_arme_hors_genre',
          (SELECT count(*) FROM materiau_arme x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'materiau')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('materiau_armure_hors_genre',
          (SELECT count(*) FROM materiau_armure x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'materiau')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('materiau_bouclier_hors_genre',
          (SELECT count(*) FROM materiau_bouclier x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'materiau')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('materiau_hors_genre',
          (SELECT count(*) FROM materiau x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'materiau')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('gemme_hors_genre',
          (SELECT count(*) FROM gemme x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'gemme')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('bois_hors_genre',
          (SELECT count(*) FROM bois x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'bois')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('ingredient_alchimie_hors_genre',
          (SELECT count(*) FROM ingredient_alchimie x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'ingredient_alchimie')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('potion_hors_genre',
          (SELECT count(*) FROM potion x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'potion')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('kit_alchimie_hors_genre',
          (SELECT count(*) FROM kit_alchimie x WHERE NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = x.ressource_id AND r.genre = 'kit_alchimie')));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('bouclier_hors_materiau_bouclier',
          (SELECT count(*) FROM bouclier b WHERE NOT EXISTS (SELECT 1 FROM materiau_bouclier m WHERE m.ressource_id = b.materiau_id)));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('armure_hors_materiau_armure',
          (SELECT count(*) FROM armure a WHERE (a.materiau_ligne_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM materiau_armure m WHERE m.ressource_id = a.materiau_ligne_id)) OR (a.materiau_colonne_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM materiau_armure m WHERE m.ressource_id = a.materiau_colonne_id))));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('accessoire_monture_hors_materiau',
          (SELECT count(*) FROM accessoire_monture a WHERE NOT EXISTS (SELECT 1 FROM materiau m WHERE m.ressource_id = a.materiau_id)));
INSERT INTO garde_0148 (quoi, lignes)
  VALUES ('accessoire_effet_gemme_hors_gemme',
          (SELECT count(*) FROM accessoire_effet_gemme a WHERE NOT EXISTS (SELECT 1 FROM gemme m WHERE m.ressource_id = a.gemme_id)));

CREATE UNIQUE INDEX ressource_id_genre ON ressource (id, genre);

-- materiau_arme
CREATE TABLE materiau_arme__0148 (
  ressource_id      TEXT    NOT NULL PRIMARY KEY,
  prix_brut         TEXT    NOT NULL,
  prix_rf           INTEGER CHECK (prix_rf IS NULL OR prix_rf >= 0),
  effet_brut        TEXT    NOT NULL,
  bonus_degats      INTEGER,
  cran_solidite     INTEGER,
  effet_secondaire  TEXT,
  ordre             INTEGER NOT NULL CHECK (ordre >= 1),
  origine           TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref        TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,
  genre         TEXT    NOT NULL DEFAULT 'materiau' CHECK (genre = 'materiau'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO materiau_arme__0148 (ressource_id, prix_brut, prix_rf, effet_brut, bonus_degats, cran_solidite, effet_secondaire, ordre, origine, source_ref, remarque)
  SELECT ressource_id, prix_brut, prix_rf, effet_brut, bonus_degats, cran_solidite, effet_secondaire, ordre, origine, source_ref, remarque
  FROM materiau_arme
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('materiau_arme_recopiee', (SELECT count(*) FROM materiau_arme__0148), (SELECT count(*) FROM materiau_arme));

DROP TABLE materiau_arme;

ALTER TABLE materiau_arme__0148 RENAME TO materiau_arme;

-- materiau_armure
CREATE TABLE materiau_armure__0148 (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  type          TEXT    NOT NULL CHECK (type IN ('Léger', 'Intermédiaire', 'Lourd')),
  prix          REAL    CHECK (prix IS NULL OR prix >= 0),
  prix_brut     TEXT,
  stats_brut    TEXT    NOT NULL,
  ap            INTEGER,
  am            INTEGER,
  solidite      INTEGER NOT NULL CHECK (solidite >= 0),
  ordre         INTEGER NOT NULL CHECK (ordre >= 1),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,
  genre         TEXT    NOT NULL DEFAULT 'materiau' CHECK (genre = 'materiau'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO materiau_armure__0148 (ressource_id, type, prix, prix_brut, stats_brut, ap, am, solidite, ordre, origine, source_ref, remarque)
  SELECT ressource_id, type, prix, prix_brut, stats_brut, ap, am, solidite, ordre, origine, source_ref, remarque
  FROM materiau_armure
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('materiau_armure_recopiee', (SELECT count(*) FROM materiau_armure__0148), (SELECT count(*) FROM materiau_armure));

DROP TABLE materiau_armure;

ALTER TABLE materiau_armure__0148 RENAME TO materiau_armure;

-- materiau_bouclier
CREATE TABLE materiau_bouclier__0148 (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  prix          REAL    CHECK (prix IS NULL OR prix >= 0),
  prix_brut     TEXT,
  stats_brut    TEXT    NOT NULL,
  ap            INTEGER,
  am            INTEGER,
  solidite      INTEGER NOT NULL CHECK (solidite >= 0),
  ordre         INTEGER NOT NULL CHECK (ordre >= 1),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'materiau' CHECK (genre = 'materiau'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO materiau_bouclier__0148 (ressource_id, prix, prix_brut, stats_brut, ap, am, solidite, ordre, origine, source_ref)
  SELECT ressource_id, prix, prix_brut, stats_brut, ap, am, solidite, ordre, origine, source_ref
  FROM materiau_bouclier
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('materiau_bouclier_recopiee', (SELECT count(*) FROM materiau_bouclier__0148), (SELECT count(*) FROM materiau_bouclier));

DROP TABLE materiau_bouclier;

ALTER TABLE materiau_bouclier__0148 RENAME TO materiau_bouclier;

-- materiau
CREATE TABLE materiau__0148 (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  type          TEXT    NOT NULL CHECK (type IN ('Léger', 'Intermédiaire', 'Lourd', 'Autres')),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'materiau' CHECK (genre = 'materiau'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO materiau__0148 (ressource_id, type, origine, source_ref)
  SELECT ressource_id, type, origine, source_ref
  FROM materiau
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('materiau_recopiee', (SELECT count(*) FROM materiau__0148), (SELECT count(*) FROM materiau));

DROP TABLE materiau;

ALTER TABLE materiau__0148 RENAME TO materiau;

-- gemme
CREATE TABLE gemme__0148 (
  ressource_id           TEXT    NOT NULL PRIMARY KEY,
  magie_id               TEXT    NOT NULL UNIQUE REFERENCES magie(id),
  prix_commune_brut      TEXT,  prix_commune_rf      INTEGER CHECK (prix_commune_rf IS NULL OR prix_commune_rf >= 0),
  prix_raffinee_brut     TEXT,  prix_raffinee_rf     INTEGER CHECK (prix_raffinee_rf IS NULL OR prix_raffinee_rf >= 0),
  prix_parfaite_brut     TEXT,  prix_parfaite_rf     INTEGER CHECK (prix_parfaite_rf IS NULL OR prix_parfaite_rf >= 0),
  quart_commune_brut     TEXT,  quart_commune_rf     INTEGER CHECK (quart_commune_rf IS NULL OR quart_commune_rf >= 0),
  quart_raffinee_brut    TEXT,  quart_raffinee_rf    INTEGER CHECK (quart_raffinee_rf IS NULL OR quart_raffinee_rf >= 0),
  quart_parfaite_brut    TEXT,  quart_parfaite_rf    INTEGER CHECK (quart_parfaite_rf IS NULL OR quart_parfaite_rf >= 0),
  origine                TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref             TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'gemme' CHECK (genre = 'gemme'),
  CONSTRAINT gemme_sans_potentiel_illimite CHECK (magie_id <> 'magies/potentiel-illimite'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO gemme__0148 (ressource_id, magie_id, prix_commune_brut, prix_commune_rf, prix_raffinee_brut, prix_raffinee_rf, prix_parfaite_brut, prix_parfaite_rf, quart_commune_brut, quart_commune_rf, quart_raffinee_brut, quart_raffinee_rf, quart_parfaite_brut, quart_parfaite_rf, origine, source_ref)
  SELECT ressource_id, magie_id, prix_commune_brut, prix_commune_rf, prix_raffinee_brut, prix_raffinee_rf, prix_parfaite_brut, prix_parfaite_rf, quart_commune_brut, quart_commune_rf, quart_raffinee_brut, quart_raffinee_rf, quart_parfaite_brut, quart_parfaite_rf, origine, source_ref
  FROM gemme
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('gemme_recopiee', (SELECT count(*) FROM gemme__0148), (SELECT count(*) FROM gemme));

DROP TABLE gemme;

ALTER TABLE gemme__0148 RENAME TO gemme;

-- bois
CREATE TABLE bois__0148 (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  magie_id      TEXT    NOT NULL UNIQUE REFERENCES magie(id),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'bois' CHECK (genre = 'bois'),
  CONSTRAINT bois_sans_potentiel_illimite CHECK (magie_id <> 'magies/potentiel-illimite'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO bois__0148 (ressource_id, magie_id, origine, source_ref)
  SELECT ressource_id, magie_id, origine, source_ref
  FROM bois
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('bois_recopiee', (SELECT count(*) FROM bois__0148), (SELECT count(*) FROM bois));

DROP TABLE bois;

ALTER TABLE bois__0148 RENAME TO bois;

-- ingredient_alchimie
CREATE TABLE ingredient_alchimie__0148 (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  categorie     TEXT    NOT NULL CHECK (categorie IN ('solvant', 'essence', 'amplificateur', 'catalyseur', 'stabilisateur')),
  type_brut     TEXT    NOT NULL,
  type          TEXT    NOT NULL,
  majeur        INTEGER NOT NULL CHECK (majeur IN (0, 1)),
  affinite_brut TEXT    NOT NULL,
  affinite_id   TEXT    NOT NULL REFERENCES affinite(id),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'ingredient_alchimie' CHECK (genre = 'ingredient_alchimie'),
  CHECK (majeur = 0 OR categorie = 'amplificateur'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO ingredient_alchimie__0148 (ressource_id, categorie, type_brut, type, majeur, affinite_brut, affinite_id, origine, source_ref)
  SELECT ressource_id, categorie, type_brut, type, majeur, affinite_brut, affinite_id, origine, source_ref
  FROM ingredient_alchimie
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('ingredient_alchimie_recopiee', (SELECT count(*) FROM ingredient_alchimie__0148), (SELECT count(*) FROM ingredient_alchimie));

DROP TABLE ingredient_alchimie;

ALTER TABLE ingredient_alchimie__0148 RENAME TO ingredient_alchimie;

CREATE INDEX ingredient_alchimie_aff ON ingredient_alchimie (affinite_id, categorie, majeur);

-- potion
CREATE TABLE potion__0148 (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  famille       TEXT    NOT NULL CHECK (famille IN ('fiole', 'huile', 'philtre', 'remede', 'primitive')),
  rang          INTEGER NOT NULL CHECK (rang >= 1),
  niveau_id     TEXT    NOT NULL REFERENCES niveau_alchimie(id),
  effet         TEXT    NOT NULL,
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'potion' CHECK (genre = 'potion'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO potion__0148 (ressource_id, famille, rang, niveau_id, effet, origine, source_ref)
  SELECT ressource_id, famille, rang, niveau_id, effet, origine, source_ref
  FROM potion
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('potion_recopiee', (SELECT count(*) FROM potion__0148), (SELECT count(*) FROM potion));

DROP TABLE potion;

ALTER TABLE potion__0148 RENAME TO potion;

CREATE INDEX potion_niveau_fk ON potion (niveau_id);

-- kit_alchimie
CREATE TABLE kit_alchimie__0148 (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  niveau_id     TEXT    NOT NULL REFERENCES niveau_alchimie(id),
  permet_brut   TEXT    NOT NULL,
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'kit_alchimie' CHECK (genre = 'kit_alchimie'),
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

INSERT INTO kit_alchimie__0148 (ressource_id, niveau_id, permet_brut, origine, source_ref)
  SELECT ressource_id, niveau_id, permet_brut, origine, source_ref
  FROM kit_alchimie
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('kit_alchimie_recopiee', (SELECT count(*) FROM kit_alchimie__0148), (SELECT count(*) FROM kit_alchimie));

DROP TABLE kit_alchimie;

ALTER TABLE kit_alchimie__0148 RENAME TO kit_alchimie;

CREATE INDEX kit_alchimie_niveau_fk ON kit_alchimie (niveau_id);

-- bouclier
CREATE TABLE bouclier__0148 (
  id            TEXT    NOT NULL PRIMARY KEY,
  classe_id     TEXT    NOT NULL REFERENCES bouclier_classe(id),
  materiau_id   TEXT    NOT NULL REFERENCES materiau_bouclier(ressource_id),
  nom           TEXT    NOT NULL CHECK (length(nom) > 0),
  prix          REAL    CHECK (prix IS NULL OR prix >= 0),
  prix_brut     TEXT,
  defense_brut  TEXT    NOT NULL,
  ap            INTEGER,
  am            INTEGER,
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,
  poids_id      TEXT    REFERENCES bouclier_poids(id),
  UNIQUE (classe_id, materiau_id)
) STRICT;

INSERT INTO bouclier__0148 (id, classe_id, materiau_id, nom, prix, prix_brut, defense_brut, ap, am, origine, source_ref, remarque, poids_id)
  SELECT id, classe_id, materiau_id, nom, prix, prix_brut, defense_brut, ap, am, origine, source_ref, remarque, poids_id
  FROM bouclier
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('bouclier_recopiee', (SELECT count(*) FROM bouclier__0148), (SELECT count(*) FROM bouclier));

DROP TABLE bouclier;

ALTER TABLE bouclier__0148 RENAME TO bouclier;

CREATE INDEX bouclier_materiau ON bouclier (materiau_id);

CREATE INDEX bouclier_par_poids ON bouclier (poids_id);

-- armure
CREATE TABLE armure__0148 (
  id               TEXT    NOT NULL PRIMARY KEY,
  sorte            TEXT    NOT NULL CHECK (sorte IN ('combinaison', 'particuliere')),
  nom              TEXT    NOT NULL CHECK (length(nom) > 0),
  nom_cle          TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  materiau_ligne_id    TEXT REFERENCES materiau_armure(ressource_id),
  materiau_colonne_id  TEXT REFERENCES materiau_armure(ressource_id),
  type             TEXT    NOT NULL CHECK (type IN ('Vêtement', 'Léger', 'Intermédiaire', 'Lourd', 'Familier')),
  prix             REAL    CHECK (prix IS NULL OR prix >= 0),
  prix_brut        TEXT,
  stats_brut       TEXT    NOT NULL,
  ap               INTEGER,
  am               INTEGER,
  solidite         INTEGER NOT NULL CHECK (solidite >= 0),
  solidite_uni     INTEGER CHECK (solidite_uni IN (1)),
  resistance_brut  TEXT,
  faiblesse_brut   TEXT,
  effet            TEXT,
  ordre            INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,
  CHECK ((sorte = 'combinaison') = (materiau_ligne_id IS NOT NULL)),
  CHECK ((sorte = 'combinaison') = (materiau_colonne_id IS NOT NULL))
) STRICT;

INSERT INTO armure__0148 (id, sorte, nom, nom_cle, materiau_ligne_id, materiau_colonne_id, type, prix, prix_brut, stats_brut, ap, am, solidite, solidite_uni, resistance_brut, faiblesse_brut, effet, ordre, origine, source_ref, remarque)
  SELECT id, sorte, nom, nom_cle, materiau_ligne_id, materiau_colonne_id, type, prix, prix_brut, stats_brut, ap, am, solidite, solidite_uni, resistance_brut, faiblesse_brut, effet, ordre, origine, source_ref, remarque
  FROM armure
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('armure_recopiee', (SELECT count(*) FROM armure__0148), (SELECT count(*) FROM armure));

DROP TABLE armure;

ALTER TABLE armure__0148 RENAME TO armure;

CREATE INDEX armure_materiaux   ON armure (materiau_ligne_id, materiau_colonne_id) WHERE materiau_ligne_id IS NOT NULL;

CREATE INDEX armure_materiau_colonne_fk ON armure (materiau_colonne_id) WHERE materiau_colonne_id IS NOT NULL;

-- accessoire_monture
CREATE TABLE accessoire_monture__0148 (
  niveau        INTEGER NOT NULL PRIMARY KEY CHECK (niveau BETWEEN 1 AND 5),
  materiau_id   TEXT    NOT NULL REFERENCES materiau(ressource_id),
  prix_brut     TEXT    NOT NULL,
  prix_ro       INTEGER CHECK (prix_ro IS NULL OR prix_ro >= 0),
  effet_brut    TEXT    NOT NULL,
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

INSERT INTO accessoire_monture__0148 (niveau, materiau_id, prix_brut, prix_ro, effet_brut, origine, source_ref)
  SELECT niveau, materiau_id, prix_brut, prix_ro, effet_brut, origine, source_ref
  FROM accessoire_monture
  ORDER BY rowid;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('accessoire_monture_recopiee', (SELECT count(*) FROM accessoire_monture__0148), (SELECT count(*) FROM accessoire_monture));

DROP TABLE accessoire_monture;

ALTER TABLE accessoire_monture__0148 RENAME TO accessoire_monture;

CREATE INDEX accessoire_monture_materiau_fk ON accessoire_monture (materiau_id);

-- accessoire_effet_gemme
CREATE TABLE accessoire_effet_gemme__0148 (
  effet_id     TEXT    NOT NULL REFERENCES accessoire_effet(id),
  rang         INTEGER NOT NULL CHECK (rang >= 1),
  option       INTEGER NOT NULL CHECK (option >= 1),
  gemme_id     TEXT    NOT NULL REFERENCES gemme(ressource_id),
  nom_source   TEXT    NOT NULL,
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (effet_id, rang, option)
) STRICT, WITHOUT ROWID;

INSERT INTO accessoire_effet_gemme__0148 (effet_id, rang, option, gemme_id, nom_source, origine, source_ref)
  SELECT effet_id, rang, option, gemme_id, nom_source, origine, source_ref
  FROM accessoire_effet_gemme;

INSERT INTO garde_0148 (quoi, lignes, attendu)
  VALUES ('accessoire_effet_gemme_recopiee', (SELECT count(*) FROM accessoire_effet_gemme__0148), (SELECT count(*) FROM accessoire_effet_gemme));

DROP TABLE accessoire_effet_gemme;

ALTER TABLE accessoire_effet_gemme__0148 RENAME TO accessoire_effet_gemme;

CREATE INDEX accessoire_effet_gemme_gemme ON accessoire_effet_gemme (gemme_id);

CREATE VIEW v_objet_ceinture AS
  SELECT p.famille AS famille, p.ressource_id AS ressource_id, CAST(NULL AS TEXT) AS baton_id
  FROM potion p
  UNION ALL
  SELECT 'contenant', r.id, CAST(NULL AS TEXT)
  FROM ressource r
  WHERE r.genre = 'materiel'
    AND (r.nom_cle LIKE '%carquois%' OR r.nom_cle LIKE '%sac-de-bombe%' OR r.nom_cle LIKE '%sac-de-pierre%')
  UNION ALL
  SELECT 'baton', CAST(NULL AS TEXT), b.id
  FROM baton_magique b;

CREATE VIEW v_personnage_controle AS
  -- Race : classe accessible (matrice « Accessibilité de Classe », décision R8)
  SELECT pc.personnage_id, 'classe_inaccessible' AS regle, pc.classe_id AS detail
  FROM personnage_classe pc JOIN personnage p ON p.id = pc.personnage_id
  WHERE p.race_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM race_classe rc WHERE rc.race_id = p.race_id AND rc.classe_id = pc.classe_id AND rc.accessible = 1)
  UNION ALL
  -- Race et magie innée : toute fiche en a une (jusqu'à la migration 0038, une contrainte de la table pour toute fiche hors brouillon)
  SELECT p.id, 'race_manquante', NULL
  FROM personnage p
  WHERE p.race_id IS NULL
  UNION ALL
  SELECT p.id, 'magie_innee_manquante', NULL
  FROM personnage p
  WHERE p.magie_innee_id IS NULL
  UNION ALL
  -- Classe réservée à une magie innée, qui ne l'impose plus (classe.magie_innee_id ; l'Archimage et le Potentiel Illimité, décisions R23 et R238 (5))
  SELECT pc.personnage_id, 'classe_reservee', pc.classe_id
  FROM personnage_classe pc JOIN classe c ON c.id = pc.classe_id JOIN personnage p ON p.id = pc.personnage_id
  WHERE c.magie_innee_id IS NOT NULL AND c.magie_innee_id IS NOT p.magie_innee_id
  UNION ALL
  -- Classe que ferme la magie innée, à tous les rangs (classe.magie_innee_exclue_id ; le Mage Bleu et le Potentiel Illimité, décision R25)
  SELECT pc.personnage_id, 'classe_exclue', pc.classe_id
  FROM personnage_classe pc JOIN classe c ON c.id = pc.classe_id JOIN personnage p ON p.id = pc.personnage_id
  WHERE c.magie_innee_exclue_id = p.magie_innee_id
  UNION ALL
  -- Magie innée accessible à la race : matrice « Accessibilité Magie » (R8), sauf liste de l'onglet de la race qui prime (R11)
  SELECT p.id, 'magie_innee_inaccessible', p.magie_innee_id
  FROM personnage p
  WHERE p.race_id IS NOT NULL AND p.magie_innee_id IS NOT NULL
    AND CASE WHEN EXISTS (SELECT 1 FROM race_magie_onglet o WHERE o.race_id = p.race_id)
             THEN NOT EXISTS (SELECT 1 FROM race_magie_onglet o WHERE o.race_id = p.race_id AND o.magie_id = p.magie_innee_id)
             ELSE NOT EXISTS (SELECT 1 FROM race_magie rm WHERE rm.race_id = p.race_id AND rm.magie_id = p.magie_innee_id AND rm.accessible = 1)
        END
  UNION ALL
  -- Magies incompatibles entre elles (bloc « Magie non compatible » des onglets de magie)
  SELECT p.id, 'magies_incompatibles', p.magie_innee_id || ' / ' || p.magie_acquise_id
  FROM personnage p
  JOIN v_magie_incompatible i ON i.a = p.magie_innee_id AND i.b = p.magie_acquise_id
  UNION ALL
  -- Mono-magie (décision R15) : pas de magie acquise avec une magie mono-magie, sauf ethnie citée par magie_ethnie_secondaire, que la magie
  -- mono-magie soit l'innée ou l'acquise (décision R20 : l'Elfe Noir Charbon et le Felfe Noir peuvent acquérir la Corruption)
  SELECT p.id, 'mono_magie', m.id
  FROM personnage p
  JOIN magie m ON m.mono_magie = 1 AND m.id IN (p.magie_innee_id, p.magie_acquise_id)
  WHERE p.magie_acquise_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM magie_ethnie_secondaire s WHERE s.magie_id = m.id AND s.ethnie_id = p.ethnie_id)
  UNION ALL
  -- Race à une seule magie (race.mono_magie ; la Lamia, décision R28) : pas de magie acquise
  SELECT p.id, 'race_mono_magie', p.magie_acquise_id
  FROM personnage p JOIN race r ON r.id = p.race_id
  WHERE r.mono_magie = 1 AND p.magie_acquise_id IS NOT NULL
  UNION ALL
  -- Ethnie : de la race choisie ; obligatoire quand la race en a ; liée à la magie innée quand elle porte une magie (BDD!X2). Sans race ou sans magie
  -- innée, rien à comparer : race_manquante, magie_innee_manquante le disent (migration 0038)
  SELECT p.id, 'ethnie_hors_race', p.ethnie_id
  FROM personnage p JOIN ethnie e ON e.id = p.ethnie_id
  WHERE e.race_id <> p.race_id
  UNION ALL
  SELECT p.id, 'ethnie_manquante', p.race_id
  FROM personnage p
  WHERE p.ethnie_id IS NULL AND EXISTS (SELECT 1 FROM ethnie e WHERE e.race_id = p.race_id)
  UNION ALL
  SELECT p.id, 'ethnie_magie', p.ethnie_id
  FROM personnage p JOIN ethnie e ON e.id = p.ethnie_id
  WHERE e.magie_id <> p.magie_innee_id
  UNION ALL
  -- Point de caractéristique de la magie innée : à choisir seulement quand la magie ne le fixe pas
  SELECT p.id, 'caracteristique_magie', COALESCE(p.caracteristique_magie_id, '(absente)')
  FROM personnage p JOIN magie m ON m.id = p.magie_innee_id
  WHERE (m.caracteristique_id IS NULL) <> (p.caracteristique_magie_id IS NOT NULL)
  UNION ALL
  -- Caractéristiques : les six, dans les bornes de la race, total exact du niveau (seuil 'caracteristiques_total', décision R3)
  SELECT p.id, 'caracteristique_manquante', c.id
  FROM personnage p CROSS JOIN caracteristique c
  WHERE NOT EXISTS (SELECT 1 FROM personnage_caracteristique pc WHERE pc.personnage_id = p.id AND pc.caracteristique_id = c.id)
  UNION ALL
  SELECT pc.personnage_id, 'caracteristique_hors_bornes', pc.caracteristique_id || ' = ' || pc.base
  FROM personnage_caracteristique pc
  JOIN personnage p ON p.id = pc.personnage_id
  JOIN v_race_carac_borne b ON b.race_id = p.race_id AND b.caracteristique_id = pc.caracteristique_id
  WHERE pc.base < b.minimum OR pc.base > b.maximum
  UNION ALL
  SELECT n.personnage_id, 'caracteristiques_total', (SELECT SUM(pc.base) FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id) || ' / ' || s.valeur
  FROM v_personnage_niveau n
  JOIN seuil_niveau s ON s.regle = 'caracteristiques_total'
   AND s.niveau_min = (SELECT MAX(t.niveau_min) FROM seuil_niveau t WHERE t.regle = 'caracteristiques_total' AND t.niveau_min <= n.niveau_global)
  WHERE EXISTS (SELECT 1 FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id)
    AND (SELECT SUM(pc.base) FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id) <> s.valeur
  UNION ALL
  -- Compétences : naturel au plus le maximum du niveau, total naturel = budget cumulé (R3)
  SELECT pc.personnage_id, 'competence_naturel_max', pc.competence_id || ' = ' || pc.naturel
  FROM personnage_competence pc
  JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE pc.naturel > v.competence_naturel_max
  UNION ALL
  SELECT n.personnage_id, 'competences_total', COALESCE((SELECT SUM(pc.naturel) FROM personnage_competence pc WHERE pc.personnage_id = n.personnage_id), 0) || ' / ' || v.points_competences_cumul
  FROM v_personnage_niveau n
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE COALESCE((SELECT SUM(pc.naturel) FROM personnage_competence pc WHERE pc.personnage_id = n.personnage_id), 0) <> v.points_competences_cumul
  UNION ALL
  -- Entraînement (décision R104) : 15 compétences au plus (« Vous ne pouvez monter que 15 compétences maximum »), 10 points au plus chacune (« à hauteur
  -- maximum 10% de bonus » ; une ligne à 0 ne monte rien) ; l'Acquis, lui, se calcule (le plafond de 5 par point de caractéristique est appliqué par la page)
  SELECT pe.personnage_id, 'entrainement_competences', COUNT(*) || ' / ' || (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.competences_max')
  FROM personnage_entrainement pe
  WHERE pe.competence_id IS NOT NULL AND pe.valeur > 0
  GROUP BY pe.personnage_id
  HAVING COUNT(*) > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.competences_max')
  UNION ALL
  SELECT pe.personnage_id, 'entrainement_valeur', pe.competence_id || ' = ' || pe.valeur
  FROM personnage_entrainement pe
  WHERE pe.valeur > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.bonus_max_pct')
  UNION ALL
  -- Métier (décision R33) : un bonus choisi est une compétence d'un rang à choix du métier de la fiche ; chaque rang à choix a le sien
  SELECT c.personnage_id, 'metier_bonus_hors_choix', c.competence_id
  FROM personnage_metier_bonus c JOIN personnage p ON p.id = c.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM metier_bonus b WHERE b.metier_id = p.metier_id AND b.rang = c.rang AND b.competence_id = c.competence_id
                      AND (SELECT count(*) FROM metier_bonus o WHERE o.metier_id = b.metier_id AND o.rang = b.rang) > 1)
  UNION ALL
  SELECT p.id, 'metier_bonus_manquant', b.texte
  FROM personnage p JOIN metier_bonus b ON b.metier_id = p.metier_id AND b.option = 1
  WHERE (SELECT count(*) FROM metier_bonus o WHERE o.metier_id = b.metier_id AND o.rang = b.rang AND o.competence_id IS NOT NULL) > 1
    AND NOT EXISTS (SELECT 1 FROM personnage_metier_bonus c WHERE c.personnage_id = p.id AND c.rang = b.rang)
  UNION ALL
  -- Gains de niveau (décision R73) : santé + chakra gagnés (personnage.gains_sante, gains_chakra) = les points d'attributs des niveaux atteints
  -- (v_niveau.points_attributs_cumul : 15 par niveau à partir du 2), plus le dé bonus de chaque niveau atteint qui en donne un, entre son plus petit
  -- et son plus grand résultat (niveau_global.de_attributs_min, de_attributs_max : 1 et 8) ; au niveau 1, rien. Détail : « total / à saisir », ou
  -- « total / minimum à maximum » quand un dé est atteint
  SELECT n.personnage_id, 'gains_niveau', (p.gains_sante + p.gains_chakra) || ' / ' || (v.points_attributs_cumul + v.de_attributs_min_cumul)
         || CASE WHEN v.de_attributs_max_cumul > v.de_attributs_min_cumul THEN ' à ' || (v.points_attributs_cumul + v.de_attributs_max_cumul) ELSE '' END
  FROM v_personnage_niveau n
  JOIN personnage p ON p.id = n.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE p.gains_sante + p.gains_chakra NOT BETWEEN v.points_attributs_cumul + v.de_attributs_min_cumul
                                               AND v.points_attributs_cumul + v.de_attributs_max_cumul
  UNION ALL
  -- Santé du Potentiel Illimité (décision R225, migration 0111) : avec le Potentiel Illimité en magie innée, au plus N santé par niveau sur les points
  -- d'attributs (regle_constante potentiel_illimite.sante_max_par_niveau ; les niveaux atteints dont niveau_global.points_attributs est renseigné), le
  -- dé bonus des niveaux qui en donnent un en plus, à son plus grand résultat (v_niveau.de_attributs_max_cumul). Signalé, jamais rogné ; la somme
  -- reste la règle gains_niveau. Détail : « santé / plafond »
  SELECT n.personnage_id, 'gains_sante_potentiel', p.gains_sante || ' / ' || (r.valeur * (SELECT count(*) FROM niveau_global g
           WHERE g.niveau <= n.niveau_global AND g.points_attributs IS NOT NULL) + v.de_attributs_max_cumul)
  FROM v_personnage_niveau n
  JOIN personnage p ON p.id = n.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  JOIN regle_constante r ON r.id = 'potentiel_illimite.sante_max_par_niveau'
  WHERE p.magie_innee_id = 'magies/potentiel-illimite'
    AND p.gains_sante > r.valeur * (SELECT count(*) FROM niveau_global g WHERE g.niveau <= n.niveau_global AND g.points_attributs IS NOT NULL)
                        + v.de_attributs_max_cumul
  UNION ALL
  -- Classes : la 2e existe exactement quand elle a des niveaux (R2) ; une spécialité se choisit au niveau de classe 10 (BDD!I2, J2)
  SELECT n.personnage_id, 'classe_2_manquante', CAST(n.niveau_classe_2 AS TEXT)
  FROM v_personnage_niveau n
  WHERE n.niveau_classe_2 > 0
    AND NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = n.personnage_id AND pc.rang = 2)
  UNION ALL
  SELECT n.personnage_id, 'classe_2_en_trop', pc.classe_id
  FROM v_personnage_niveau n JOIN personnage_classe pc ON pc.personnage_id = n.personnage_id AND pc.rang = 2
  WHERE n.niveau_classe_2 = 0
  UNION ALL
  SELECT n.personnage_id, 'classe_1_manquante', NULL
  FROM v_personnage_niveau n
  WHERE NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = n.personnage_id AND pc.rang = 1)
  UNION ALL
  SELECT pc.personnage_id, 'specialite_trop_tot', pc.specialite_id
  FROM personnage_classe pc JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  WHERE pc.specialite_id IS NOT NULL
    AND CASE pc.rang WHEN 1 THEN n.niveau_classe_1 ELSE n.niveau_classe_2 END < 10
  UNION ALL
  -- Dons choisis : d'une classe du personnage, de sa spécialité s'ils en dépendent, jamais deux options exclusives ensemble
  SELECT pk.personnage_id, 'capacite_hors_classe', pk.capacite_id
  FROM personnage_capacite pk JOIN capacite c ON c.id = pk.capacite_id
  WHERE NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = pk.personnage_id AND pc.classe_id = c.classe_id
                      AND (c.specialite_id IS NULL OR c.specialite_id = pc.specialite_id))
  UNION ALL
  SELECT a.personnage_id, 'capacites_exclusives', a.capacite_id || ' / ' || b.capacite_id
  FROM personnage_capacite a
  JOIN v_capacite_exclusive x ON x.capacite_id = a.capacite_id
  JOIN personnage_capacite b ON b.personnage_id = a.personnage_id AND b.capacite_id = x.autre_id
  WHERE a.capacite_id < b.capacite_id
  UNION ALL
  -- Sorts : d'une magie du personnage (le Potentiel Illimité « pioche ses sorts dans toutes les magies existantes », son Explication) ;
  -- NPM au plus la puissance magique du niveau (niveau_global : niveau 16 pour la 5, décision R16), le palier dont la note dit « non disponible pour
  -- les personnages avec une magie acquise » ne comptant pas pour eux. NM (décision R26) : au plus 3 sur un sort, toutes origines comprises ; ceux de niveau
  -- au plus niveau global − 1 sur un sort (BDD!BB6) et au plus les NM gagnés en tout ; au-delà, ils viennent d'un livre ou du MJ (décision R24). Depuis la
  -- décision R118 (migration 0066), les NM du MJ sont ceux de la fiche (personnage.nm_mj), pas d'un sort : les NM d'un sort sans celui de son livre
  -- comptent, au plus niveau global − 1 plus les NM du MJ sur un sort, au plus les NM gagnés plus ceux du MJ en tout (tant qu'un niveau donne un NM, la
  -- seconde règle implique la première, qui nomme le sort). Le livre d'un sort (personnage_livre_sort, décision R169, migration 0082) n'est ôté que
  -- d'un sort choisi (une ligne de personnage_sort, jointe par la clé primaire du livre : jamais deux lignes) qui a au moins 1 NM (comme
  -- lib/fiche-moteur.mjs#nmDuSort : jamais moins de 0 NM comptés) ; le livre d'un sort non choisi, en attente, ne change rien. Plafond de NPM (décision
  -- R188, migration 0097) : une magie innée qui en a un (magie_npm_plafond : le Potentiel Illimité, 3) borne aussi le NPM du sort, relevé par un don acquis
  -- (capacite_npm_plafond, v_personnage_don_acquis : « Semi-complet », 4) ; NPM au plus min(puissance du niveau, max de ces plafonds)
  SELECT ps.personnage_id, 'sort_hors_magie', ps.sort_id
  FROM personnage_sort ps JOIN sort s ON s.id = ps.sort_id JOIN personnage p ON p.id = ps.personnage_id
  WHERE s.magie_id <> COALESCE(p.magie_innee_id, '') AND s.magie_id <> COALESCE(p.magie_acquise_id, '')
    AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
  UNION ALL
  -- Spécialisations magiques (décision R236, migration 0118) : seul le bi-magie (une magie acquise, une magie innée autre que le Potentiel Illimité)
  -- choisit, une spécialisation par magie (R236 (3), personnage_specialisation_magie). Un sort d'une de ses magies qui a une spécialisation (NPM 3 à 5)
  -- hors de celle choisie pour cette magie, ou sans choix, est signalé (sort_hors_specialisation) ; une spécialisation choisie pour une magie qui n'est
  -- ni son innée ni son acquise aussi (specialisation_hors_magie). Mono-magie (R236 (2) : les deux spécialisations) et Potentiel Illimité (R236 (7) :
  -- celles de chaque magie) : jamais signalés, leurs lignes gardées sans effet. Le choix reste modifiable (R236 (6)) : signalé, jamais refusé
  SELECT ps.personnage_id, 'sort_hors_specialisation', ps.sort_id
  FROM personnage_sort ps JOIN sort s ON s.id = ps.sort_id JOIN personnage p ON p.id = ps.personnage_id
  WHERE s.specialisation_id IS NOT NULL
    AND p.magie_acquise_id IS NOT NULL AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
    AND s.magie_id IN (COALESCE(p.magie_innee_id, ''), p.magie_acquise_id)
    AND NOT EXISTS (SELECT 1 FROM personnage_specialisation_magie m
                    WHERE m.personnage_id = ps.personnage_id AND m.magie_id = s.magie_id AND m.specialisation_id = s.specialisation_id)
  UNION ALL
  SELECT m.personnage_id, 'specialisation_hors_magie', m.specialisation_id
  FROM personnage_specialisation_magie m JOIN personnage p ON p.id = m.personnage_id
  WHERE p.magie_acquise_id IS NOT NULL AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
    AND m.magie_id <> COALESCE(p.magie_innee_id, '') AND m.magie_id <> p.magie_acquise_id
  UNION ALL
  SELECT ps.personnage_id, 'sort_puissance', ps.sort_id || ' : NPM ' || s.niveau
  FROM personnage_sort ps
  JOIN sort s ON s.id = ps.sort_id
  JOIN personnage p ON p.id = ps.personnage_id
  JOIN v_personnage_niveau n ON n.personnage_id = ps.personnage_id
  LEFT JOIN magie_npm_plafond mp ON mp.magie_id = p.magie_innee_id
  WHERE s.niveau > (SELECT MAX(g.puissance_magique) FROM niveau_global g
                    WHERE g.niveau <= n.niveau_global AND (p.magie_acquise_id IS NULL OR g.puissance_magique_note IS NULL))
     OR (s.niveau > mp.npm
         AND NOT EXISTS (SELECT 1 FROM v_personnage_don_acquis a JOIN capacite_npm_plafond c ON c.capacite_id = a.capacite_id
                         WHERE a.personnage_id = ps.personnage_id AND c.npm >= s.niveau))
  UNION ALL
  SELECT ps.personnage_id, 'sort_nm_plafond', ps.sort_id || ' = ' || ps.niveau_maitrise
  FROM personnage_sort ps
  WHERE ps.niveau_maitrise > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'sort.nm_max')
  UNION ALL
  SELECT ps.personnage_id, 'sort_nm_max', ps.sort_id || ' = ' || (ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END)
  FROM personnage_sort ps
  LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
  JOIN personnage p ON p.id = ps.personnage_id
  JOIN v_personnage_niveau n ON n.personnage_id = ps.personnage_id
  WHERE ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END > n.niveau_global - (SELECT r.valeur FROM regle_constante r WHERE r.id = 'sort.nm_ecart_niveau_global') + p.nm_mj
  UNION ALL
  -- NM gagnés : ceux des niveaux (v_niveau.niveaux_maitrise_cumul), plus ceux qu'écrit un don acquis (« Gagne 4 niveaux de maîtrise (NM). » de
  -- l'Ocultomancien : capacite_nm_gagne, v_personnage_don_acquis ; décision R154, migration 0076), plus ceux du MJ ; sort_nm_max ne les lit pas.
  -- Détail : « comptés / des niveaux », puis « + N des dons » et « + N du MJ » quand il y en a
  SELECT n.personnage_id, 'sorts_nm_total', (SELECT SUM(ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END) FROM personnage_sort ps
                                             LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
                                             WHERE ps.personnage_id = n.personnage_id) || ' / '
         || v.niveaux_maitrise_cumul || CASE WHEN d.nm > 0 THEN ' + ' || d.nm || ' des dons' ELSE '' END
         || CASE WHEN p.nm_mj > 0 THEN ' + ' || p.nm_mj || ' du MJ' ELSE '' END
  FROM v_personnage_niveau n JOIN v_niveau v ON v.niveau = n.niveau_global JOIN personnage p ON p.id = n.personnage_id
  JOIN (SELECT q.id AS personnage_id, COALESCE((SELECT SUM(g.nm) FROM v_personnage_don_acquis a JOIN capacite_nm_gagne g ON g.capacite_id = a.capacite_id
                                                WHERE a.personnage_id = q.id), 0) AS nm
        FROM personnage q) d ON d.personnage_id = n.personnage_id
  WHERE (SELECT SUM(ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END) FROM personnage_sort ps
         LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
         WHERE ps.personnage_id = n.personnage_id) > v.niveaux_maitrise_cumul + d.nm + p.nm_mj
  UNION ALL
  -- Bouclier (décision R96) : une forme et une matière ; la matière, l'amélioration ou la solidité n'existent qu'avec la forme, et la forme attend sa matière
  SELECT p.id, 'bouclier_manquant', COALESCE(p.bouclier_materiau_id, p.bouclier_amelioration_id, CAST(p.bouclier_solidite AS TEXT))
  FROM personnage p
  WHERE p.bouclier_classe_id IS NULL AND COALESCE(p.bouclier_materiau_id, p.bouclier_amelioration_id, CAST(p.bouclier_solidite AS TEXT)) IS NOT NULL
  UNION ALL
  SELECT p.id, 'bouclier_matiere_manquante', p.bouclier_classe_id
  FROM personnage p
  WHERE p.bouclier_classe_id IS NOT NULL AND p.bouclier_materiau_id IS NULL
  UNION ALL
  -- la forme et la matière désignent un bouclier de la liste (table bouclier) : un couple que l'onglet Boucliers n'écrit pas est signalé
  SELECT p.id, 'bouclier_inconnu', p.bouclier_classe_id || ' + ' || p.bouclier_materiau_id
  FROM personnage p
  WHERE p.bouclier_classe_id IS NOT NULL AND p.bouclier_materiau_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM bouclier b WHERE b.classe_id = p.bouclier_classe_id AND b.materiau_id = p.bouclier_materiau_id)
  UNION ALL
  -- Posture Symbiose (décision R100) : sa magie est la magie innée ou la magie acquise du personnage, pas le Potentiel Illimité (question Q15)
  SELECT p.id, 'symbiose_magie', p.symbiose_magie_id
  FROM personnage p
  WHERE p.symbiose_magie_id IS NOT NULL
    AND (p.symbiose_magie_id = 'magies/potentiel-illimite' OR p.symbiose_magie_id NOT IN (coalesce(p.magie_innee_id, ''), coalesce(p.magie_acquise_id, '')))
  UNION ALL
  -- Maîtrises d'armes (décisions R148 à R151, migration 0076) : chaque point à choisir d'une source acquise (v_personnage_maitrise_part) a sa famille
  -- (personnage_maitrise_choix), parmi les options de sa part ; une ligne de choix relève d'une seule de ces règles : sur une famille sans maîtrise,
  -- maitrise_arme_exclue (ARME DE MONSTRES, R45) ; sinon, d'une source qui n'est plus acquise ou d'un point qu'elle n'a pas, maitrise_source_perdue ;
  -- sinon, hors des options, maitrise_hors_choix. Détail d'une ligne de choix : « source : point = famille ».
  -- Point sans famille (R148) : détail « source = nombre de points à choisir » ; l'accessoire « Un point de maîtrise d'arme » sans famille (R151),
  -- « accessoire:<emplacement> = 1 »
  SELECT a.personnage_id, 'maitrise_a_choisir', a.source_id || ' = ' || (a.points - (SELECT count(*) FROM personnage_maitrise_choix ch
                                                 WHERE ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points))
  FROM v_personnage_maitrise_part a
  WHERE a.genre = 'choix'
    AND (SELECT count(*) FROM personnage_maitrise_choix ch WHERE ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points) < a.points
  UNION ALL
  SELECT pa.personnage_id, 'maitrise_a_choisir', 'accessoire:' || pa.emplacement || ' = ' || e.valeur
  FROM personnage_accessoire pa JOIN accessoire_effet_cible e ON e.effet_id = pa.accessoire_effet_id AND e.cible = 'maitrise_arme'
  WHERE pa.arme_famille_id IS NULL
  UNION ALL
  -- Maîtrise d'arme : pas sur une famille qui n'en a pas (arme_famille.maitrisable = 0 : ARME DE MONSTRES, armes exclusives aux monstres, décision R45),
  -- ni par un choix ni par l'accessoire (« accessoire:<emplacement> : 1 = famille »)
  SELECT ch.personnage_id, 'maitrise_arme_exclue', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM personnage_maitrise_choix ch JOIN arme_famille f ON f.id = ch.arme_famille_id
  WHERE f.maitrisable = 0
  UNION ALL
  SELECT pa.personnage_id, 'maitrise_arme_exclue', 'accessoire:' || pa.emplacement || ' : 1 = ' || pa.arme_famille_id
  FROM personnage_accessoire pa
  JOIN accessoire_effet_cible e ON e.effet_id = pa.accessoire_effet_id AND e.cible = 'maitrise_arme'
  JOIN arme_famille f ON f.id = pa.arme_famille_id
  WHERE f.maitrisable = 0
  UNION ALL
  -- Choix d'une source perdue (classe changée, spécialité perdue, niveau baissé, don à choix retiré) ou d'un point que sa part n'a pas : la page retire
  -- ces choix (comme acquisChoixValables), la base les signale
  SELECT ch.personnage_id, 'maitrise_source_perdue', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM personnage_maitrise_choix ch JOIN arme_famille f ON f.id = ch.arme_famille_id
  WHERE f.maitrisable = 1
    AND NOT EXISTS (SELECT 1 FROM v_personnage_maitrise_part a WHERE a.personnage_id = ch.personnage_id AND a.source_id = ch.source AND a.genre = 'choix'
                      AND ch.rang <= a.points)
  UNION ALL
  -- Famille qui n'est pas une option de la part (Ménestrel : les quatre familles à distance, R151 ; « sauf », R138 ; catégorie, R127)
  SELECT ch.personnage_id, 'maitrise_hors_choix', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM personnage_maitrise_choix ch
  JOIN arme_famille f ON f.id = ch.arme_famille_id
  JOIN v_personnage_maitrise_part a ON a.personnage_id = ch.personnage_id AND a.source_id = ch.source AND a.genre = 'choix' AND ch.rang <= a.points
  WHERE f.maitrisable = 1
    AND NOT EXISTS (SELECT 1 FROM maitrise_arme_part_famille o WHERE o.source_id = a.source_id AND o.rang = a.rang AND o.arme_famille_id = ch.arme_famille_id)
  UNION ALL
  -- Limite écrite par famille (R150 : Maître d'arme 2, Combattant libre 3, lignes Bimane, Frappeur, Mercenaire 1 ; « catégorie » = famille, seuls les
  -- points de cette source comptent) ; sans limite écrite, la même famille peut revenir. Détail : « source : famille = points / limite »
  SELECT a.personnage_id, 'maitrise_meme_famille', a.source_id || ' : ' || ch.arme_famille_id || ' = ' || COUNT(*) || ' / ' || a.limite_famille
  FROM v_personnage_maitrise_part a
  JOIN personnage_maitrise_choix ch ON ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points
  JOIN maitrise_arme_part_famille o ON o.source_id = a.source_id AND o.rang = a.rang AND o.arme_famille_id = ch.arme_famille_id
  WHERE a.genre = 'choix' AND a.limite_famille IS NOT NULL
  GROUP BY a.personnage_id, a.source_id, a.limite_famille, ch.arme_famille_id
  HAVING COUNT(*) > a.limite_famille
  UNION ALL
  -- Plafond (R149) : 4 points au plus par famille (maitrise_arme.des_max − maitrise_arme.des_sans_maitrise), les sources additionnées ; au-delà, signalé
  -- sans rien refuser, les points en trop ne donnent pas de dé. Détail : « famille = points / plafond »
  SELECT m.personnage_id, 'maitrise_plafond', m.arme_famille_id || ' = ' || m.points || ' / ' || m.points_comptes
  FROM v_personnage_maitrise_arme m
  WHERE m.points > m.points_comptes
  UNION ALL
  -- Dons « Variable » du Mage Bleu (décision R181) : un don acquis (v_personnage_don_acquis) de capacite_variable obtient une entrée du tableau libre
  -- de sa classe (classe_annexe_entree), sur la ligne de sa magie innée, ou acquise pour Secondaire (capacite_variable.magie). Don qui vise la magie
  -- acquise sans magie acquise : il ne se choisit pas (détail : le don)
  SELECT a.personnage_id, 'don_obtenu_sans_magie_acquise', a.capacite_id
  FROM v_personnage_don_acquis a
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = a.personnage_id
  WHERE v.magie = 'acquise' AND p.magie_acquise_id IS NULL
  UNION ALL
  -- Don acquis sans choix, quand sa liste garde une entrée que la fiche n'a pas prise (« chaque entrée ne se prend qu'une fois ») : sans entrée libre
  -- (une magie à 3 entrées pour 4 dons « Variable », question Q96 ; une magie absente ou sans ligne), rien n'est exigé (détail : le don)
  SELECT a.personnage_id, 'don_obtenu_a_choisir', a.capacite_id
  FROM v_personnage_don_acquis a
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = a.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM personnage_don_obtenu o WHERE o.personnage_id = a.personnage_id AND o.source = a.capacite_id)
    AND EXISTS (SELECT 1 FROM classe_annexe x JOIN classe_annexe_entree e ON e.classe_id = x.classe_id AND e.annexe_rang = x.rang
                WHERE x.classe_id = a.classe_id
                  AND x.magie_id = CASE v.magie WHEN 'innee' THEN p.magie_innee_id ELSE p.magie_acquise_id END
                  AND NOT EXISTS (SELECT 1 FROM personnage_don_obtenu o WHERE o.personnage_id = a.personnage_id AND o.entree_id = e.id))
  UNION ALL
  -- Un choix relève d'une seule règle : d'un don qui n'est plus acquis (classe, spécialité, niveau, don à choix perdus) ou qui n'est pas un don
  -- « Variable », don_obtenu_source_perdue (gardé sans effet, comme maitrise_source_perdue) ; sinon, d'une entrée hors de la liste du don (autre classe,
  -- autre magie, magie visée absente), don_obtenu_hors_liste. Détail : « source = entrée »
  SELECT o.personnage_id, 'don_obtenu_source_perdue', o.source || ' = ' || o.entree_id
  FROM personnage_don_obtenu o
  WHERE NOT EXISTS (SELECT 1 FROM v_personnage_don_acquis a JOIN capacite_variable v ON v.capacite_id = a.capacite_id
                    WHERE a.personnage_id = o.personnage_id AND a.capacite_id = o.source)
  UNION ALL
  SELECT o.personnage_id, 'don_obtenu_hors_liste', o.source || ' = ' || o.entree_id
  FROM personnage_don_obtenu o
  JOIN v_personnage_don_acquis a ON a.personnage_id = o.personnage_id AND a.capacite_id = o.source
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = o.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM classe_annexe_entree e JOIN classe_annexe x ON x.classe_id = e.classe_id AND x.rang = e.annexe_rang
                    WHERE e.id = o.entree_id AND x.classe_id = a.classe_id
                      AND x.magie_id = CASE v.magie WHEN 'innee' THEN p.magie_innee_id ELSE p.magie_acquise_id END)
  UNION ALL
  -- Équipement : chaque amélioration vise le bon genre d'objet ; celle d'une arme, du catalogue ou élémentaire, est une ligne du tableau fondu des armes
  -- (cible 'arme' : décision R167, migration 0081)
  SELECT pa.personnage_id, 'amelioration_cible', pa.rang || ' : ' || ae.id
  FROM personnage_arme pa JOIN amelioration_equipement ae ON ae.id = pa.amelioration_id
  WHERE ae.cible <> 'arme'
  UNION ALL
  -- Arme élémentaire d'une magie que le personnage n'a ni en innée ni en acquise (page « Pièces élémentaires » : « il est nécessaire de posséder la magie
  -- pour utiliser les armes ou les armures » ; décision R167 : « les armes élémentaires de ses magies (innée et acquise, sans le Potentiel Illimité) »,
  -- le Potentiel Illimité n'en ouvre aucune autre) : signalée, jamais refusée. Détail : « rang : arme élémentaire »
  SELECT pa.personnage_id, 'arme_elementaire_hors_magie', pa.rang || ' : ' || ael.id
  FROM personnage_arme pa
  JOIN arme_elementaire ael ON ael.id = pa.arme_elementaire_id
  JOIN personnage p ON p.id = pa.personnage_id
  WHERE ael.magie_id <> COALESCE(p.magie_innee_id, '') AND ael.magie_id <> COALESCE(p.magie_acquise_id, '')
  UNION ALL
  -- Type physique choisi (personnage_arme.type_degats_choisi ; décision R167, Bombe : « Au choix » entre Estoc, Frappe et Taille) sur une arme élémentaire
  -- dont le type ne se choisit pas (arme_elementaire_type.type_degats_au_choix = 0), ou hors des types qu'offre son type élémentaire
  -- (arme_elementaire_type_degats) : signalé, jamais refusé (une arme du catalogue, elle, le refuse : CHECK). Détail : « rang : type choisi »
  SELECT pa.personnage_id, 'arme_type_degats_choisi', pa.rang || ' : ' || pa.type_degats_choisi
  FROM personnage_arme pa
  JOIN arme_elementaire ael ON ael.id = pa.arme_elementaire_id
  JOIN arme_elementaire_type t ON t.type_id = ael.type_id
  WHERE pa.type_degats_choisi IS NOT NULL
    AND (t.type_degats_au_choix = 0
         OR NOT EXISTS (SELECT 1 FROM arme_elementaire_type_degats d WHERE d.type_id = t.type_id AND d.type_degats = pa.type_degats_choisi))
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'armure : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.armure_amelioration_id
  WHERE ae.cible <> 'armure'
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'armure élémentaire : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.armure_amelioration_elementaire_id
  WHERE ae.cible <> 'armure_elementaire'
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'bouclier : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.bouclier_amelioration_id
  WHERE ae.cible <> 'bouclier'
  UNION ALL
  -- Armure (décisions R95, R165) : une armure, de base ou élémentaire, jamais les deux (armure_double ; détail « armure / armure élémentaire ») ; une
  -- amélioration n'existe qu'avec son armure (armure_manquante) ; jamais une armure « Familier » (armure_familier) ; une armure élémentaire d'une
  -- magie innée ou acquise du personnage (armure_magie_absente ; le Potentiel Illimité n'en a pas) ; une partie n'a de solidité que si l'armure
  -- l'a (armure_partie_hors_armure) : une armure élémentaire a ses six parties, jamais « armure-complete » ; une armure de base à solidité unifiée
  -- (armure.solidite_uni = 1) n'a que « armure-complete », les autres les six parties (sans armure, toute partie est signalée ; une armure élémentaire
  -- compte comme une armure sans cran uni). Une fiche qui porte les deux armures est jugée sur l'élémentaire.
  SELECT p.id, 'armure_double', p.armure_id || ' / ' || p.armure_elementaire_id
  FROM personnage p
  WHERE p.armure_id IS NOT NULL AND p.armure_elementaire_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_manquante', p.armure_amelioration_id
  FROM personnage p
  WHERE p.armure_id IS NULL AND p.armure_amelioration_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_manquante', p.armure_amelioration_elementaire_id
  FROM personnage p
  WHERE p.armure_elementaire_id IS NULL AND p.armure_amelioration_elementaire_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_familier', p.armure_id
  FROM personnage p JOIN armure a ON a.id = p.armure_id
  WHERE a.type = 'Familier'
  UNION ALL
  SELECT p.id, 'armure_magie_absente', p.armure_elementaire_id
  FROM personnage p JOIN armure_elementaire e ON e.id = p.armure_elementaire_id
  WHERE e.magie_id NOT IN (coalesce(p.magie_innee_id, ''), coalesce(p.magie_acquise_id, ''))
  UNION ALL
  SELECT ap.personnage_id, 'armure_partie_hors_armure', ap.emplacement_id
  FROM personnage_armure_partie ap JOIN personnage p ON p.id = ap.personnage_id LEFT JOIN armure a ON a.id = p.armure_id
  WHERE (p.armure_elementaire_id IS NULL AND a.id IS NULL)
     OR (CASE WHEN p.armure_elementaire_id IS NOT NULL THEN 0 ELSE COALESCE(a.solidite_uni, 0) END = 1) <> (ap.emplacement_id = 'armure-complete')
  UNION ALL
  -- Accessoire : valeur tirée dans la fourchette de l'effet
  SELECT pa.personnage_id, 'accessoire_valeur', pa.emplacement || ' = ' || COALESCE(CAST(pa.valeur AS TEXT), '(absente)')
  FROM personnage_accessoire pa JOIN accessoire_effet ae ON ae.id = pa.accessoire_effet_id
  WHERE (ae.bonus_min IS NULL) <> (pa.valeur IS NULL)
     OR pa.valeur < ae.bonus_min OR pa.valeur > ae.bonus_max;

DROP TABLE garde_0148;
