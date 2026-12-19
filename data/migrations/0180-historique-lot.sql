-- 0180 : l'en-tête d'un lot de l'historique a sa table (chantier 13 de la correction de la base, relecture du 2026-12-14, constat F1 ; R381). Structure seule :
-- aucune valeur littérale, les valeurs viennent de la table elle-même et de note_version.
-- 1. historique_lot : une ligne par lot (lot_id, fait_le, resume, nature, decision, version), avec les CHECK que ces colonnes portaient dans
--    historique_modification. Elle est remplie par « SELECT DISTINCT » des six colonnes ; si un lot avait deux en-têtes, la clé primaire fait échouer la migration
--    (voulu : aucun lot n'a deux en-têtes dans l'extrait du jour).
-- 2. R381 (« On ne garde pas la mention : chaque lot est rattaché à la version qui le contient ») : un lot sans version dont fait_le est antérieur au dernier lot
--    livré (le plus récent des lots à version) reçoit la première note de version réelle (exemple = 0) publiée à sa date ou après. Un lot postérieur (pas encore
--    livré) reste à NULL : `version` NULL ne veut plus dire que « pas encore livré ».
-- 3. historique_modification est refaite : (lot_id, rang, table_nom, cle, operation, avant, apres), clé étrangère lot_id vers historique_lot (ON DELETE CASCADE),
--    mêmes CHECK de ligne. fait_le, resume, nature, decision et version quittent la table ; l'index sur version passe à historique_lot.
--    Les index historique_modification_ligne (0145) et historique_modification_suppression (0179) sont recréés.

CREATE TABLE historique_lot (
  lot_id      TEXT    NOT NULL PRIMARY KEY CHECK (length(lot_id) > 0),
  fait_le     TEXT    NOT NULL CHECK (fait_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  resume      TEXT    NOT NULL CHECK (length(resume) > 0),
  nature      TEXT    NOT NULL DEFAULT 'saisie' CHECK (nature IN ('saisie', 'source', 'decision', 'migration', 'code')),
  decision    TEXT    CHECK ((nature = 'decision') = (decision IS NOT NULL) AND (decision IS NULL OR (decision GLOB 'R[0-9]*' AND decision NOT GLOB 'R*[^0-9]*'))),
  version     TEXT    REFERENCES note_version(version)
) STRICT;

INSERT INTO historique_lot (lot_id, fait_le, resume, nature, decision, version)
  SELECT DISTINCT lot_id, fait_le, resume, nature, decision, version FROM historique_modification;

UPDATE historique_lot
   SET version = (SELECT n.version FROM note_version n
                   WHERE n.exemple = 0 AND n.publiee_le >= substr(historique_lot.fait_le, 1, 10)
                   ORDER BY n.publiee_le, n.version LIMIT 1)
 WHERE version IS NULL
   AND fait_le < (SELECT max(fait_le) FROM historique_lot WHERE version IS NOT NULL);

CREATE INDEX historique_lot_version ON historique_lot (version) WHERE version IS NOT NULL;

CREATE TABLE historique_modification_nouvelle (
  lot_id      TEXT    NOT NULL REFERENCES historique_lot(lot_id) ON DELETE CASCADE,
  rang        INTEGER NOT NULL CHECK (rang >= 1),
  table_nom   TEXT    NOT NULL CHECK (length(table_nom) > 0 AND table_nom NOT GLOB '*[^a-z0-9_]*'),
  cle         TEXT    NOT NULL CHECK (json_valid(cle) AND json_type(cle) = 'object'),
  operation   TEXT    NOT NULL CHECK (operation IN ('inserer', 'modifier', 'supprimer')),
  avant       TEXT    CHECK (avant IS NULL OR (json_valid(avant) AND json_type(avant) = 'object')),
  apres       TEXT    CHECK (apres IS NULL OR (json_valid(apres) AND json_type(apres) = 'object')),
  PRIMARY KEY (lot_id, rang),
  CHECK ((operation = 'inserer') = (avant IS NULL)),
  CHECK ((operation = 'supprimer') = (apres IS NULL))
) STRICT;

INSERT INTO historique_modification_nouvelle (lot_id, rang, table_nom, cle, operation, avant, apres)
  SELECT lot_id, rang, table_nom, cle, operation, avant, apres FROM historique_modification;

DROP TABLE historique_modification;
ALTER TABLE historique_modification_nouvelle RENAME TO historique_modification;

CREATE INDEX historique_modification_ligne ON historique_modification (table_nom, cle);
CREATE INDEX historique_modification_suppression ON historique_modification (lot_id) WHERE operation = 'supprimer';
