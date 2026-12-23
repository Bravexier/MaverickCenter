-- 0147 : garde-fous du bestiaire (chantier 3 de la correction de la base, 2026-12-14 : relecture du 2026-12-14, constats D6 et D11). Structure seule : aucune valeur écrite.
--   * D6 (part garde-fou) : creature_attaque_type.type reçoit une clé étrangère vers type_degats(id) EN PLUS de son CHECK de sept valeurs, qui reste : l'élargissement au vocabulaire de type_degats (19 valeurs) revient au chantier 10, une contrainte ne relâche rien. libelle et magie_id restent
--     (chantier 10) ; le CHECK « feu, eau, glace <=> magie_id » reste. monstre_defense.cible_cle n'a pas de clé : 253 de ses lignes ne sont ni un type de dégâts ni un
--     état (pétrification, maladie, contrôle mental…), la contrainte est refusée par la base du jour (écart) et n'est pas posée ;
--   * D11 : creature_capacite_resistance.cible_degat et invocation_resistance.cible_degat reçoivent une clé étrangère vers type_degats(id) EN PLUS de leur CHECK
--     de cinq valeurs, qui reste (élargissement : chantier 10), chacune avec son index partiel (« une clé étrangère, un index »). L'exclusivité de l'arc (cible_type, cible_magie_id, cible_etat_id, cible_degat)
--     est déjà gardée par le CHECK de ces tables ; ethnie_resistance a la forme à deux branches (magie, état), sans cible_degat.
-- Les tables sont refaites (copie, retrait de l'ancienne, renommage) comme aux 0136 et 0137 ; les clés étrangères sont suspendues par qui l'applique. Les vues qui
-- les lisent sont retirées d'abord et recréées à l'identique. La garde arrête la migration, sans rien écrire, si une ligne ne respecte pas la clé nouvelle ou si une
-- copie perd une ligne.

-- Les vues qui lisent une table refaite (ou une vue qui en lit une) se retirent d'abord et se recréent à l'identique à la fin : v_creature_resistance.
DROP VIEW v_creature_resistance;

CREATE TEMP TABLE garde_0147 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

INSERT INTO garde_0147 (quoi, lignes)
  VALUES ('creature_attaque_type_hors_type_degats',
          (SELECT count(*) FROM creature_attaque_type t WHERE NOT EXISTS (SELECT 1 FROM type_degats d WHERE d.id = t.type)));
INSERT INTO garde_0147 (quoi, lignes)
  VALUES ('creature_capacite_resistance_hors_type_degats',
          (SELECT count(*) FROM creature_capacite_resistance t WHERE t.cible_degat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM type_degats d WHERE d.id = t.cible_degat)));
INSERT INTO garde_0147 (quoi, lignes)
  VALUES ('invocation_resistance_hors_type_degats',
          (SELECT count(*) FROM invocation_resistance t WHERE t.cible_degat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM type_degats d WHERE d.id = t.cible_degat)));

-- creature_attaque_type
CREATE TABLE creature_attaque_type__0147 (
  attaque_id TEXT    NOT NULL REFERENCES creature_attaque(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  type       TEXT    NOT NULL REFERENCES type_degats(id) CHECK (type IN ('frappe', 'taille', 'estoc', 'sonore', 'feu', 'eau', 'glace')),
  libelle    TEXT    NOT NULL,
  magie_id   TEXT    REFERENCES magie(id),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (attaque_id, rang),
  UNIQUE (attaque_id, type),
  CHECK ((type IN ('feu', 'eau', 'glace')) = (magie_id IS NOT NULL))
) STRICT, WITHOUT ROWID;

INSERT INTO creature_attaque_type__0147 (attaque_id, rang, type, libelle, magie_id, origine, source_ref)
  SELECT attaque_id, rang, type, libelle, magie_id, origine, source_ref
  FROM creature_attaque_type;

INSERT INTO garde_0147 (quoi, lignes, attendu)
  VALUES ('creature_attaque_type_recopiee', (SELECT count(*) FROM creature_attaque_type__0147), (SELECT count(*) FROM creature_attaque_type));

DROP TABLE creature_attaque_type;

ALTER TABLE creature_attaque_type__0147 RENAME TO creature_attaque_type;

CREATE INDEX creature_attaque_type_type ON creature_attaque_type (type);

CREATE INDEX creature_attaque_type_magie_fk ON creature_attaque_type (magie_id) WHERE magie_id IS NOT NULL;

-- creature_capacite_resistance
CREATE TABLE creature_capacite_resistance__0147 (
  capacite_id    TEXT    NOT NULL REFERENCES creature_capacite(id),
  rang           INTEGER NOT NULL CHECK (rang >= 1),
  sens           TEXT    NOT NULL CHECK (sens IN ('resistance', 'vulnerabilite', 'immunite', 'sensibilite')),
  sens_brut      TEXT    NOT NULL,
  cible_type     TEXT    NOT NULL CHECK (cible_type IN ('magie', 'etat', 'degat', 'autre')),
  cible_magie_id TEXT    REFERENCES magie(id),
  cible_etat_id  TEXT    REFERENCES etat(id),
  cible_degat    TEXT    REFERENCES type_degats(id) CHECK (cible_degat IN ('physique', 'frappe', 'taille', 'estoc', 'sonore')),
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

INSERT INTO creature_capacite_resistance__0147 (capacite_id, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref)
  SELECT capacite_id, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref
  FROM creature_capacite_resistance;

INSERT INTO garde_0147 (quoi, lignes, attendu)
  VALUES ('creature_capacite_resistance_recopiee', (SELECT count(*) FROM creature_capacite_resistance__0147), (SELECT count(*) FROM creature_capacite_resistance));

DROP TABLE creature_capacite_resistance;

ALTER TABLE creature_capacite_resistance__0147 RENAME TO creature_capacite_resistance;

CREATE INDEX creature_capacite_resistance_cible ON creature_capacite_resistance (sens, cible_type, cible_magie_id, cible_etat_id, cible_degat);

CREATE INDEX creature_capacite_resistance_cible_degat_fk ON creature_capacite_resistance (cible_degat) WHERE cible_degat IS NOT NULL;

CREATE INDEX creature_capacite_resistance_cible_etat_fk ON creature_capacite_resistance (cible_etat_id) WHERE cible_etat_id IS NOT NULL;

CREATE INDEX creature_capacite_resistance_cible_magie_fk ON creature_capacite_resistance (cible_magie_id) WHERE cible_magie_id IS NOT NULL;

-- invocation_resistance
CREATE TABLE invocation_resistance__0147 (
  capacite_commune_id TEXT    NOT NULL REFERENCES invocation_capacite_commune(id),
  rang                INTEGER NOT NULL CHECK (rang >= 1),
  sens                TEXT    NOT NULL CHECK (sens IN ('resistance', 'vulnerabilite', 'immunite', 'sensibilite')),
  sens_brut           TEXT    NOT NULL,
  cible_type          TEXT    NOT NULL CHECK (cible_type IN ('magie', 'etat', 'degat', 'autre')),
  cible_magie_id      TEXT    REFERENCES magie(id),
  cible_etat_id       TEXT    REFERENCES etat(id),
  cible_degat         TEXT    REFERENCES type_degats(id) CHECK (cible_degat IN ('physique', 'frappe', 'taille', 'estoc', 'sonore')),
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

INSERT INTO invocation_resistance__0147 (capacite_commune_id, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref)
  SELECT capacite_commune_id, rang, sens, sens_brut, cible_type, cible_magie_id, cible_etat_id, cible_degat, cible_brut, extrait, origine, source_ref
  FROM invocation_resistance;

INSERT INTO garde_0147 (quoi, lignes, attendu)
  VALUES ('invocation_resistance_recopiee', (SELECT count(*) FROM invocation_resistance__0147), (SELECT count(*) FROM invocation_resistance));

DROP TABLE invocation_resistance;

ALTER TABLE invocation_resistance__0147 RENAME TO invocation_resistance;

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

DROP TABLE garde_0147;
