-- 0181 : le journal et les notes de version sans valeurs doublées (chantier 13 de la correction de la base, relecture du 2026-12-14, constats F3, F8 et F10).
-- Structure seule : aucune valeur littérale de contenu, les valeurs viennent des tables elles-mêmes.
-- 1. F3 : lot_de_changements.contenu ne recopie plus l'en-tête que portent les colonnes titre, nature, decision et auteur. Une clé de l'en-tête n'est ôtée
--    de `contenu` que si sa valeur est celle de la colonne au caractère près (`IS` : un « decision: null » et une colonne NULL vont ensemble) ; une écriture
--    qui diffère (un titre avec des blancs autour, un auteur vide) reste dans `contenu`. Le service relit le lot en remettant les colonnes devant `contenu`
--    (lib/lot-de-changements.mjs#lotDeLaProposition) : l'API rend le même lot qu'avant.
-- 2. F8 et F10 : note_version_ligne est refaite. `cle` NULL pour une ligne agrégée (ex-'{}', « 311 monstres ») et CHECK qui refuse l'objet vide ; les
--    clés de `cle` sont rangées dans l'ordre de la clé primaire de leur table (celui que tient déjà le journal, edition-journal.mjs#cleDe), puis les autres
--    dans leur ordre d'origine (table retirée : ordre gardé). note_version_ligne_partie la cite par son nom : rien à refaire de ce côté.

UPDATE lot_de_changements SET contenu = json_remove(contenu, '$.titre') WHERE json_extract(contenu, '$.titre') IS titre;
UPDATE lot_de_changements SET contenu = json_remove(contenu, '$.nature') WHERE json_extract(contenu, '$.nature') IS nature;
UPDATE lot_de_changements SET contenu = json_remove(contenu, '$.decision') WHERE json_extract(contenu, '$.decision') IS decision;
UPDATE lot_de_changements SET contenu = json_remove(contenu, '$.auteur') WHERE json_extract(contenu, '$.auteur') IS auteur;

CREATE TABLE note_version_ligne_nouvelle (
  version     TEXT    NOT NULL REFERENCES note_version(version) ON DELETE CASCADE,
  rang        INTEGER NOT NULL CHECK (rang >= 1),
  domaine     TEXT    NOT NULL CHECK (domaine IN ('sorts', 'magies', 'classes', 'races', 'metiers', 'guide', 'codex', 'bestiaire', 'armes', 'composants', 'chronologie', 'mots-cles', 'armures', 'equipement')),
  groupe      TEXT    CHECK (groupe IS NULL OR length(groupe) > 0),
  entite      TEXT    NOT NULL CHECK (length(entite) > 0),
  champ       TEXT    CHECK (champ IS NULL OR length(champ) > 0),
  nature      TEXT    NOT NULL CHECK (nature IN ('ajoute', 'retire', 'modifie')),
  avant       TEXT,
  apres       TEXT,
  sens        TEXT    NOT NULL CHECK (sens IN ('amelioration', 'affaiblissement', 'neutre')),
  table_nom   TEXT    CHECK (table_nom IS NULL OR (length(table_nom) > 0 AND table_nom NOT GLOB '*[^a-z0-9_]*')),
  cle         TEXT    CHECK (cle IS NULL OR (json_valid(cle) AND json_type(cle) = 'object' AND cle <> '{}')),
  colonne     TEXT    CHECK (colonne IS NULL OR length(colonne) > 0),
  PRIMARY KEY (version, rang),
  CHECK (nature <> 'ajoute' OR avant IS NULL),
  CHECK (nature <> 'retire' OR apres IS NULL),
  CHECK (nature <> 'modifie' OR champ IS NOT NULL)
) STRICT;

INSERT INTO note_version_ligne_nouvelle (version, rang, domaine, groupe, entite, champ, nature, avant, apres, sens, table_nom, cle, colonne)
  SELECT l.version, l.rang, l.domaine, l.groupe, l.entite, l.champ, l.nature, l.avant, l.apres, l.sens, l.table_nom,
         CASE WHEN EXISTS (SELECT 1 FROM json_each(l.cle))
              THEN (SELECT json_group_object(j.key, json(l.cle -> j.fullkey) ORDER BY coalesce(p.pk, 0) = 0, p.pk, j.id)
                      FROM json_each(l.cle) j LEFT JOIN pragma_table_info(l.table_nom) p ON p.name = j.key) END,
         l.colonne
    FROM note_version_ligne l;

DROP TABLE note_version_ligne;
ALTER TABLE note_version_ligne_nouvelle RENAME TO note_version_ligne;
