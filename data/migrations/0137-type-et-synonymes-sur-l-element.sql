-- 0137-type-et-synonymes-sur-l-element : le type d'un mot-clé devient une colonne, et ses synonymes passent sur son ÉLÉMENT (chantier 4 des mots-clés,
-- lot 2 : docs/chantier-type-et-synonymes.md, §1, §2 et §6 ; décisions R309 (13) « Un seul type par mot-clé » et R309 (14) « Synonymes, couleurs et icônes
-- passent sur l'élément ; rien n'est perdu »).
-- Elle ne porte aucun texte : elle recopie des valeurs d'une table à l'autre, puis retire les tables d'avant. Elle ne perd rien :
--   * le type : mot_cle.categorie_id (obligatoire, ON DELETE RESTRICT) reçoit l'unique catégorie de chaque mot-clé, lue dans mot_cle_categorie, retirée ensuite
--     avec son index. La clé d'un homonyme suivait sa seule catégorie : aucune clé ne change ;
--   * les synonymes : la table synonyme (page_id, sort_id ou repere_id, exactement un) reçoit chaque ligne de mot_cle_synonyme sur l'élément de son mot-clé
--     (sa page, sinon son sort, sinon son repère : l'ordre de v_mot_cle), avec son id, son libellé, sa clé d'écriture (UNIQUE : l'unicité reste globale,
--     R233 (4)) et son ordre. mot_cle_synonyme est retirée avec son index. La vue v_mot_cle_synonyme rend à chaque synonyme le mot-clé de son élément.
-- La garde (motif de la 0122 ; ses étiquettes sont des codes : une migration de structure ne porte aucun texte) arrête la migration, sans rien écrire :
--   categorie_unique (un mot-clé n'a pas exactement une catégorie), categorie_sans_mot_cle, synonyme_a_un_element (un synonyme n'a ni page, ni sort, ni repère
--   à son mot-clé), puis synonymes_recopies et mots_cles_recopies (rien ne se perd en silence).
-- La table mot_cle est refaite (mot_cle__0137, recopiée, puis renommée), comme à la 0136 : une colonne obligatoire avec clé étrangère ne s'ajoute pas par
-- ALTER TABLE (valeur par défaut exigée). Les clés étrangères sont suspendues par qui l'applique. La vue v_mot_cle, qui lit mot_cle, est retirée d'abord
-- et refaite à l'identique.

DROP VIEW v_mot_cle;

CREATE TEMP TABLE garde_0137 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

INSERT INTO garde_0137 (quoi, lignes)
  VALUES ('categorie_unique',
          (SELECT count(*) FROM mot_cle m WHERE (SELECT count(*) FROM mot_cle_categorie c WHERE c.mot_cle_id = m.id) <> 1));
INSERT INTO garde_0137 (quoi, lignes)
  VALUES ('categorie_sans_mot_cle',
          (SELECT count(*) FROM mot_cle_categorie c WHERE NOT EXISTS (SELECT 1 FROM mot_cle m WHERE m.id = c.mot_cle_id)));
INSERT INTO garde_0137 (quoi, lignes)
  VALUES ('synonyme_a_un_element',
          (SELECT count(*) FROM mot_cle_synonyme y
           WHERE NOT EXISTS (SELECT 1 FROM page p WHERE p.mot_cle_id = y.mot_cle_id)
             AND NOT EXISTS (SELECT 1 FROM sort s WHERE s.mot_cle_id = y.mot_cle_id)
             AND NOT EXISTS (SELECT 1 FROM repere r WHERE r.mot_cle_id = y.mot_cle_id)));

CREATE TABLE synonyme (
  id          INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),
  page_id     TEXT    REFERENCES page(id) ON DELETE CASCADE,
  sort_id     TEXT    REFERENCES sort(id) ON DELETE CASCADE,
  repere_id   INTEGER REFERENCES repere(mot_cle_id) ON DELETE CASCADE,
  libelle     TEXT    NOT NULL CHECK (length(libelle) > 0),
  libelle_cle TEXT    NOT NULL UNIQUE CHECK (length(libelle_cle) > 0 AND libelle_cle NOT GLOB '*[^a-z0-9-]*' AND libelle_cle NOT GLOB '*--*' AND libelle_cle NOT GLOB '-*' AND libelle_cle NOT GLOB '*-'),
  ordre       INTEGER NOT NULL CHECK (ordre >= 0),
  CHECK ((page_id IS NOT NULL) + (sort_id IS NOT NULL) + (repere_id IS NOT NULL) = 1)
) STRICT;

CREATE INDEX synonyme_page ON synonyme (page_id, ordre);

CREATE INDEX synonyme_sort ON synonyme (sort_id, ordre);

CREATE INDEX synonyme_repere ON synonyme (repere_id, ordre);

-- chaque synonyme sur l'élément de son mot-clé : la page d'abord, sinon le sort, sinon le repère (les mêmes ids, libellés, clés d'écriture et ordres)
INSERT INTO synonyme (id, page_id, sort_id, repere_id, libelle, libelle_cle, ordre)
  WITH e AS (
    SELECT y.id, y.libelle, y.libelle_cle, y.ordre,
      (SELECT p.id FROM page p WHERE p.mot_cle_id = y.mot_cle_id ORDER BY p.id LIMIT 1) AS page_id,
      (SELECT s.id FROM sort s WHERE s.mot_cle_id = y.mot_cle_id ORDER BY s.id LIMIT 1) AS sort_id,
      (SELECT r.mot_cle_id FROM repere r WHERE r.mot_cle_id = y.mot_cle_id) AS repere_id
    FROM mot_cle_synonyme y
  )
  SELECT id, page_id,
    CASE WHEN page_id IS NULL THEN sort_id END,
    CASE WHEN page_id IS NULL AND sort_id IS NULL THEN repere_id END,
    libelle, libelle_cle, ordre
  FROM e
  ORDER BY id;

INSERT INTO garde_0137 (quoi, lignes, attendu)
  VALUES ('synonymes_recopies', (SELECT count(*) FROM synonyme), (SELECT count(*) FROM mot_cle_synonyme));

CREATE TABLE mot_cle__0137 (
  id           INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),
  cle          TEXT    NOT NULL UNIQUE CHECK (length(cle) > 0 AND cle NOT GLOB '*[^a-z0-9-]*' AND cle NOT GLOB '*--*' AND cle NOT GLOB '-*' AND cle NOT GLOB '*-'),
  verrou       INTEGER NOT NULL DEFAULT 0 CHECK (verrou IN (0,1)),
  monnaie_id   TEXT    UNIQUE REFERENCES monnaie(id) ON DELETE SET NULL,
  categorie_id INTEGER NOT NULL REFERENCES categorie_mot_cle(id) ON DELETE RESTRICT
) STRICT;

INSERT INTO mot_cle__0137 (id, cle, verrou, monnaie_id, categorie_id)
  SELECT m.id, m.cle, m.verrou, m.monnaie_id, (SELECT c.categorie_id FROM mot_cle_categorie c WHERE c.mot_cle_id = m.id)
  FROM mot_cle m
  ORDER BY m.id;

INSERT INTO garde_0137 (quoi, lignes, attendu)
  VALUES ('mots_cles_recopies', (SELECT count(*) FROM mot_cle__0137), (SELECT count(*) FROM mot_cle));

DROP INDEX mot_cle_categorie_categorie;

DROP TABLE mot_cle_categorie;

DROP INDEX mot_cle_synonyme_mot_cle;

DROP TABLE mot_cle_synonyme;

DROP TABLE mot_cle;

ALTER TABLE mot_cle__0137 RENAME TO mot_cle;

CREATE INDEX mot_cle_par_categorie ON mot_cle (categorie_id);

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

CREATE VIEW v_mot_cle_synonyme AS
  SELECT y.id, coalesce(p.mot_cle_id, s.mot_cle_id, y.repere_id) AS mot_cle_id, y.libelle, y.libelle_cle, y.ordre
  FROM synonyme y
    LEFT JOIN page p ON p.id = y.page_id
    LEFT JOIN sort s ON s.id = y.sort_id;

DROP TABLE garde_0137;
