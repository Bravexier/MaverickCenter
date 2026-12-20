-- 0189 : `alias`, `page_tag`, `page_source` et `source_onglet` passent en WITHOUT ROWID (relecture finale du 2026-12-20, docs/sql/relecture-2026-12-20.md : A10).
-- Chacune a une clé primaire composée (page_id ou source_id, ordre) toute NOT NULL et se lit presque toujours par sa page ou sa source : la table est son propre index,
-- sans rowid ni second B-arbre pour la clé primaire. Aucune colonne, aucun CHECK, aucune clé étrangère ne change ; les index (alias_cle, page_tag_tag, page_source_source)
-- sont recréés à l'identique. Structure seule.
-- Conséquence de lecture : l'ordre d'une table WITHOUT ROWID est celui de sa clé primaire, plus celui de l'insertion ; toute lecture dont l'ordre compte porte un ORDER BY.
-- Deux vues lisent ces tables (cle_page : alias ; v_mot_cle : page_tag) : elles se retirent avant et se recréent à l'identique en fin de migration (SQLite refuse sinon
-- le RENAME des tables refaites).

DROP VIEW cle_page;
DROP VIEW v_mot_cle;

CREATE TABLE alias__0189 (
  page_id TEXT    NOT NULL REFERENCES page(id) ON DELETE CASCADE,
  ordre   INTEGER NOT NULL CHECK (ordre >= 0),
  texte   TEXT    NOT NULL CHECK (length(texte) > 0),
  cle     TEXT    NOT NULL CHECK (cle NOT GLOB '*[^a-z0-9-]*' AND cle NOT GLOB '*--*' AND cle NOT GLOB '-*' AND cle NOT GLOB '*-'),
  PRIMARY KEY (page_id, ordre),
  UNIQUE (page_id, texte)
) STRICT, WITHOUT ROWID;
INSERT INTO alias__0189 (page_id, ordre, texte, cle) SELECT page_id, ordre, texte, cle FROM alias;
DROP TABLE alias;
ALTER TABLE alias__0189 RENAME TO alias;
CREATE INDEX alias_cle   ON alias (cle);

CREATE TABLE page_tag__0189 (
  page_id TEXT    NOT NULL REFERENCES page(id) ON DELETE CASCADE,
  ordre   INTEGER NOT NULL CHECK (ordre >= 0),
  tag_id  INTEGER NOT NULL REFERENCES mot_cle(id) ON DELETE CASCADE,
  PRIMARY KEY (page_id, ordre),
  UNIQUE (page_id, tag_id)
) STRICT, WITHOUT ROWID;
INSERT INTO page_tag__0189 (page_id, ordre, tag_id) SELECT page_id, ordre, tag_id FROM page_tag;
DROP TABLE page_tag;
ALTER TABLE page_tag__0189 RENAME TO page_tag;
CREATE INDEX page_tag_tag ON page_tag (tag_id);

CREATE TABLE source_onglet__0189 (
  source_id TEXT    NOT NULL REFERENCES source(id) ON DELETE CASCADE,
  ordre     INTEGER NOT NULL CHECK (ordre >= 0),
  onglet    TEXT    NOT NULL CHECK (length(onglet) > 0),
  PRIMARY KEY (source_id, ordre)
) STRICT, WITHOUT ROWID;
INSERT INTO source_onglet__0189 (source_id, ordre, onglet) SELECT source_id, ordre, onglet FROM source_onglet;
DROP TABLE source_onglet;
ALTER TABLE source_onglet__0189 RENAME TO source_onglet;

CREATE TABLE page_source__0189 (
  page_id   TEXT    NOT NULL REFERENCES page(id) ON DELETE CASCADE,
  ordre     INTEGER NOT NULL CHECK (ordre >= 0),
  source_id TEXT    NOT NULL REFERENCES source(id),
  PRIMARY KEY (page_id, ordre),
  UNIQUE (page_id, source_id)
) STRICT, WITHOUT ROWID;
INSERT INTO page_source__0189 (page_id, ordre, source_id) SELECT page_id, ordre, source_id FROM page_source;
DROP TABLE page_source;
ALTER TABLE page_source__0189 RENAME TO page_source;
CREATE INDEX page_source_source ON page_source (source_id);

CREATE VIEW cle_page AS
  SELECT slug      AS cle, id      AS page_id, 'slug'  AS nature FROM page  WHERE slug <> ''
  UNION
  SELECT titre_cle AS cle, id      AS page_id, 'titre' AS nature FROM page  WHERE titre_cle <> ''
  UNION
  SELECT cle       AS cle, page_id AS page_id, 'alias' AS nature FROM alias WHERE cle <> '';

CREATE VIEW v_mot_cle AS
  SELECT m.id, m.cle,
    coalesce(p.titre, s.nom, r.nom) AS libelle,
    CASE WHEN p.id IS NOT NULL THEN p.definition WHEN s.id IS NOT NULL THEN s.definition ELSE r.definition END AS description,
    CASE WHEN p.id IS NOT NULL THEN p.couleur WHEN s.id IS NOT NULL THEN s.couleur ELSE r.couleur END AS couleur,
    CASE WHEN p.id IS NOT NULL THEN p.icone WHEN s.id IS NOT NULL THEN s.icone ELSE r.icone END AS icone,
    m.verrou, m.monnaie_id,
    (SELECT count(*) FROM page_tag t WHERE t.tag_id = m.id) AS nb_pages
  FROM mot_cle m
    LEFT JOIN page p ON p.mot_cle_id = m.id
    LEFT JOIN sort s ON s.mot_cle_id = m.id
    LEFT JOIN repere r ON r.mot_cle_id = m.id;
