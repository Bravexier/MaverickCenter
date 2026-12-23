-- 0156 : le détail d'une ligne de note de version devient une sous-ressource (chantier 5 de la correction de la base, tranche 2, 2026-12-15 : relecture du
-- 2026-12-14, constat F7). Structure seule : les valeurs de la colonne JSON `note_version_ligne.parties` (une liste d'objets {partie, avant, apres, sens}) passent,
-- telles quelles, dans note_version_ligne_partie(version, rang, n, partie, avant, apres, sens), clé (version, rang, n), clé étrangère vers la ligne ; `n` est le rang
-- du morceau dans la liste (1, 2…, l'ordre d'origine). La colonne est ensuite retirée. Le `sens` de la ligne reste ce qu'il est : il est stocké et calculé
-- de ses morceaux par le code (notes-de-version-sens.mjs), la migration n'y touche pas.
-- La garde arrête la migration, sans rien écrire, au moindre écart : toute `parties` est une liste non vide d'objets de quatre clés (partie, avant, apres, sens), la
-- partie et le sens sont du vocabulaire, avant et après du texte ou rien ; et le nombre de morceaux copiés est celui des éléments des listes.
-- La clé étrangère est suspendue par qui applique la migration.

CREATE TEMP TABLE garde_0156 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));
INSERT INTO garde_0156 (quoi, lignes) VALUES ('parties_vide',
  (SELECT count(*) FROM note_version_ligne WHERE parties IS NOT NULL AND json_array_length(parties) = 0));
INSERT INTO garde_0156 (quoi, lignes) VALUES ('morceau_pas_objet_de_quatre_cles',
  (SELECT count(*) FROM note_version_ligne l, json_each(l.parties) p
   WHERE p.type <> 'object' OR (SELECT count(*) FROM json_each(p.value)) <> 4
      OR json_type(p.value, '$.partie') IS NOT 'text' OR json_type(p.value, '$.sens') IS NOT 'text'
      OR json_type(p.value, '$.avant') NOT IN ('text', 'null') OR json_type(p.value, '$.apres') NOT IN ('text', 'null')));
INSERT INTO garde_0156 (quoi, lignes) VALUES ('morceau_hors_vocabulaire',
  (SELECT count(*) FROM note_version_ligne l, json_each(l.parties) p
   WHERE json_extract(p.value, '$.partie') NOT IN ('valeur', 'nm')
      OR json_extract(p.value, '$.sens') NOT IN ('amelioration', 'affaiblissement', 'neutre')));

CREATE TABLE note_version_ligne_partie (
  version     TEXT    NOT NULL,
  rang        INTEGER NOT NULL,
  n           INTEGER NOT NULL CHECK (n >= 1),
  partie      TEXT    NOT NULL CHECK (partie IN ('valeur', 'nm')),
  avant       TEXT,
  apres       TEXT,
  sens        TEXT    NOT NULL CHECK (sens IN ('amelioration', 'affaiblissement', 'neutre')),
  PRIMARY KEY (version, rang, n),
  FOREIGN KEY (version, rang) REFERENCES note_version_ligne (version, rang) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
INSERT INTO note_version_ligne_partie (version, rang, n, partie, avant, apres, sens)
  SELECT l.version, l.rang, p.key + 1, json_extract(p.value, '$.partie'), json_extract(p.value, '$.avant'), json_extract(p.value, '$.apres'), json_extract(p.value, '$.sens')
  FROM note_version_ligne l, json_each(l.parties) p
  ORDER BY l.version, l.rang, p.key;

INSERT INTO garde_0156 (quoi, lignes, attendu) VALUES ('morceaux_copies',
  (SELECT count(*) FROM note_version_ligne_partie),
  (SELECT coalesce(sum(json_array_length(parties)), 0) FROM note_version_ligne));

ALTER TABLE note_version_ligne DROP COLUMN parties;

DROP TABLE garde_0156;
