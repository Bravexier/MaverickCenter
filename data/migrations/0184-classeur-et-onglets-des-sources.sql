-- 0184 : les sources citées par les pages ne mêlent plus trois niveaux dans une table (chantier 15 de la correction de la base, relecture du 2026-12-14,
-- constat A6). Structure seule : les valeurs sont déplacées par la migration elle-même, aucune n'est créée ni changée.
--  - `classeur` : le fichier Google cité (un document ou un classeur), une ligne par fichier. Il se dit par son identifiant Google (source par adresse) OU par
--    son titre (source par libellé « Google Sheet « Les races », onglet « Elfe » ») : l'appariement titre <-> identifiant n'est pas dans la source, il n'est pas déduit.
--  - `source.classeur_id` remplace `genre`, `google_id` et `fichier` (le genre et l'identifiant sont ceux du classeur, le fichier son titre ; l'identifiant
--    de la source, `google-doc:<id>` ou `google-sheet:<id>`, ne change pas) ;
--  - `source_onglet` remplace `source.onglets` (liste JSON) : un onglet par ligne, dans l'ordre de la source.
-- Les 29 sources qui ne citent aucun fichier Google gardent un classeur_id NULL.

CREATE TABLE classeur (
  id        INTEGER PRIMARY KEY,
  genre     TEXT NOT NULL CHECK (genre IN ('doc', 'sheet')),
  google_id TEXT UNIQUE,
  titre     TEXT CHECK (titre IS NULL OR length(titre) > 0),
  UNIQUE (genre, titre),
  CHECK ((google_id IS NULL) <> (titre IS NULL))
) STRICT;

INSERT INTO classeur (genre, google_id, titre)
  SELECT genre, google_id, NULL FROM source WHERE google_id IS NOT NULL ORDER BY id;
INSERT INTO classeur (genre, google_id, titre)
  SELECT DISTINCT genre, NULL, fichier FROM source WHERE google_id IS NULL AND fichier IS NOT NULL ORDER BY genre, fichier;

CREATE TABLE source_nouvelle (
  id         TEXT NOT NULL PRIMARY KEY,
  nature     TEXT NOT NULL CHECK (nature IN ('url', 'libelle')),
  texte      TEXT NOT NULL UNIQUE,
  url        TEXT CHECK ((nature = 'url') = (url IS NOT NULL)),
  classeur_id INTEGER REFERENCES classeur(id)
) STRICT;

INSERT INTO source_nouvelle (id, nature, texte, url, classeur_id)
  SELECT s.id, s.nature, s.texte, s.url,
         (SELECT c.id FROM classeur c
           WHERE (s.google_id IS NOT NULL AND c.google_id = s.google_id)
              OR (s.google_id IS NULL AND s.fichier IS NOT NULL AND c.genre = s.genre AND c.titre = s.fichier))
    FROM source s;

CREATE TABLE source_onglet (
  source_id TEXT    NOT NULL REFERENCES source(id) ON DELETE CASCADE,
  ordre     INTEGER NOT NULL CHECK (ordre >= 0),
  onglet    TEXT    NOT NULL CHECK (length(onglet) > 0),
  PRIMARY KEY (source_id, ordre)
) STRICT;

INSERT INTO source_onglet (source_id, ordre, onglet)
  SELECT s.id, j.key, j.value FROM source s, json_each(s.onglets) j WHERE s.onglets IS NOT NULL;

DROP TABLE source;
ALTER TABLE source_nouvelle RENAME TO source;
CREATE INDEX source_classeur ON source (classeur_id);
