-- 0154 : une capacité et une attaque de carte de monstre ont leur identifiant (chantier 5 de la correction de la base, tranche 1, 2026-12-15 : relecture du
-- 2026-12-14, constat D1). Structure seule : l'identifiant se tire de la clé qu'elles avaient, `<monstre.id>#capacite:<rang>` et `<monstre.id>#attaque:<rang>`
-- (comme creature_capacite et creature_attaque : `<creature.id>#capacite:…`), et rien d'autre ne change. `rang` n'est jamais renuméroté pour une capacité (un
-- rang retiré ne se reprend pas) et une attaque refaite depuis le texte de la carte retrouve le même : l'identifiant est figé comme le rang, et le CHECK le dit.
-- monstre_capacite_valeur(capacite_id, numero) et monstre_attaque_type(attaque_id, rang) remplacent leurs clés (monstre_id, rang) et (monstre_id, attaque_rang,
-- rang) : même forme que creature_attaque_type(attaque_id, rang). Les deux parents sont refaits sur le modèle de creature_* (table avec rowid, id clé
-- primaire, UNIQUE (monstre_id, rang) qui sert la clé étrangère vers monstre et l'ordre des lignes d'une carte). La garde vérifie que toute valeur et tout type
-- retrouve son parent. Les clés étrangères sont suspendues par qui applique la migration ; aucune vue ni aucun déclencheur ne lit ces tables.

CREATE TEMP TABLE garde_0154 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));
INSERT INTO garde_0154 (quoi, lignes) VALUES ('valeur_sans_capacite',
  (SELECT count(*) FROM monstre_capacite_valeur v WHERE NOT EXISTS (SELECT 1 FROM monstre_capacite c WHERE c.monstre_id = v.monstre_id AND c.rang = v.rang)));
INSERT INTO garde_0154 (quoi, lignes) VALUES ('type_sans_attaque',
  (SELECT count(*) FROM monstre_attaque_type t WHERE NOT EXISTS (SELECT 1 FROM monstre_attaque a WHERE a.monstre_id = t.monstre_id AND a.rang = t.attaque_rang)));

CREATE TABLE monstre_attaque__0154 (
  id         TEXT    NOT NULL PRIMARY KEY,
  monstre_id TEXT    NOT NULL REFERENCES monstre(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  nom        TEXT    NOT NULL CHECK (length(nom) > 0),
  texte      TEXT    NOT NULL CHECK (length(texte) > 0),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  UNIQUE (monstre_id, rang),
  CHECK (id = monstre_id || '#attaque:' || rang)
) STRICT;
INSERT INTO monstre_attaque__0154 (id, monstre_id, rang, nom, texte, origine, source_ref)
  SELECT monstre_id || char(35) || 'attaque' || char(58) || rang, monstre_id, rang, nom, texte, origine, source_ref FROM monstre_attaque ORDER BY monstre_id, rang;

CREATE TABLE monstre_attaque_type__0154 (
  attaque_id TEXT    NOT NULL REFERENCES monstre_attaque(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  type       TEXT    NOT NULL REFERENCES type_degats(id),
  libelle    TEXT    NOT NULL CHECK (length(libelle) > 0),
  PRIMARY KEY (attaque_id, rang),
  UNIQUE (attaque_id, type)
) STRICT, WITHOUT ROWID;
INSERT INTO monstre_attaque_type__0154 (attaque_id, rang, type, libelle)
  SELECT monstre_id || char(35) || 'attaque' || char(58) || attaque_rang, rang, type, libelle FROM monstre_attaque_type ORDER BY 1, rang;

CREATE TABLE monstre_capacite__0154 (
  id                  TEXT    NOT NULL PRIMARY KEY,
  monstre_id          TEXT    NOT NULL REFERENCES monstre(id),
  rang                INTEGER NOT NULL CHECK (rang >= 1),
  prefixe             TEXT    CHECK (prefixe IS NULL OR length(prefixe) > 0),
  ep_min              INTEGER CHECK (ep_min BETWEEN 1 AND 10),
  capacite_commune_id TEXT    NOT NULL REFERENCES monstre_capacite_commune(id),
  sorts               TEXT    CHECK (sorts IS NULL OR length(sorts) > 0),
  origine             TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref          TEXT    NOT NULL CHECK (length(source_ref) > 0),
  UNIQUE (monstre_id, rang),
  CHECK (id = monstre_id || '#capacite:' || rang)
) STRICT;
INSERT INTO monstre_capacite__0154 (id, monstre_id, rang, prefixe, ep_min, capacite_commune_id, sorts, origine, source_ref)
  SELECT monstre_id || char(35) || 'capacite' || char(58) || rang, monstre_id, rang, prefixe, ep_min, capacite_commune_id, sorts, origine, source_ref FROM monstre_capacite ORDER BY monstre_id, rang;

CREATE TABLE monstre_capacite_valeur__0154 (
  capacite_id TEXT    NOT NULL REFERENCES monstre_capacite(id),
  numero      INTEGER NOT NULL CHECK (numero >= 1),
  valeur      INTEGER NOT NULL CHECK (valeur >= 0),
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (capacite_id, numero)
) STRICT, WITHOUT ROWID;
INSERT INTO monstre_capacite_valeur__0154 (capacite_id, numero, valeur, origine, source_ref)
  SELECT monstre_id || char(35) || 'capacite' || char(58) || rang, numero, valeur, origine, source_ref FROM monstre_capacite_valeur ORDER BY 1, numero;

DROP TABLE monstre_capacite_valeur;
DROP TABLE monstre_attaque_type;
DROP TABLE monstre_capacite;
DROP TABLE monstre_attaque;
ALTER TABLE monstre_attaque__0154         RENAME TO monstre_attaque;
ALTER TABLE monstre_attaque_type__0154    RENAME TO monstre_attaque_type;
ALTER TABLE monstre_capacite__0154        RENAME TO monstre_capacite;
ALTER TABLE monstre_capacite_valeur__0154 RENAME TO monstre_capacite_valeur;

CREATE INDEX monstre_capacite_commune_id ON monstre_capacite (capacite_commune_id);
CREATE INDEX monstre_attaque_type_type_fk ON monstre_attaque_type (type);

DROP TABLE garde_0154;
