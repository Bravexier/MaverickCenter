-- 0171 : les lieux de rencontre du bestiaire en table (chantier 10, relecture du 2026-12-14, constat D7 ; R366 : une information à un seul endroit).
-- `lieu(id, nom)` est le vocabulaire des lieux : l'id est la clé de l'écriture (`lieu_cle` d'avant : minuscules, sans accent), le nom l'écriture la plus fréquente
-- (« Champs » et « champs », « Ici et là » et « ici et là » ne sont plus qu'un lieu). `monstre_espece_lieu` ne garde que `lieu_id` (clé étrangère) ; l'écriture d'origine
-- n'est gardée dans `lieu_ecriture` que si elle diffère du nom du vocabulaire (casse), et se retrouve par `coalesce(lieu_ecriture, nom)` : aucune écriture perdue.
-- La ligne dont la clé est vide (« ??? », le Golem de maverium, R389) reste acceptée : `lieu_id` NULL et `lieu_ecriture` seule ; aucune contrainte ne la refuse.
-- `monstre_espece.lieu_brut` (le texte écrit, source des lignes) ne change pas. Structure seule : aucune valeur nouvelle, aucune fiche touchée.

CREATE TEMP TABLE garde_0171 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));
-- Une clé hors forme (accent, signe non prévu) est refusée par le CHECK de `lieu.id` à l'insertion : pas de garde à part.

CREATE TABLE lieu (
  id  TEXT NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
  nom TEXT NOT NULL UNIQUE CHECK (length(nom) > 0)
) STRICT;

INSERT INTO lieu (id, nom)
SELECT lieu_cle, lieu FROM (
  SELECT lieu_cle, lieu, row_number() OVER (PARTITION BY lieu_cle ORDER BY n DESC, lieu) AS rang
    FROM (SELECT lieu_cle, lieu, count(*) AS n FROM monstre_espece_lieu WHERE lieu_cle <> '' GROUP BY lieu_cle, lieu))
WHERE rang = 1 ORDER BY lieu_cle;

CREATE TABLE monstre_espece_lieu_neuve (
  espece_id     TEXT    NOT NULL REFERENCES monstre_espece(id),
  rang          INTEGER NOT NULL CHECK (rang >= 1),
  lieu_id       TEXT    REFERENCES lieu(id),
  lieu_ecriture TEXT    CHECK (lieu_ecriture IS NULL OR length(lieu_ecriture) > 0),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (espece_id, rang),
  CHECK (lieu_id IS NOT NULL OR lieu_ecriture IS NOT NULL)
) STRICT, WITHOUT ROWID;
INSERT INTO monstre_espece_lieu_neuve (espece_id, rang, lieu_id, lieu_ecriture, origine, source_ref)
SELECT l.espece_id, l.rang, nullif(l.lieu_cle, ''),
       CASE WHEN l.lieu_cle = '' OR l.lieu IS NOT (SELECT v.nom FROM lieu v WHERE v.id = l.lieu_cle) THEN l.lieu END, l.origine, l.source_ref
  FROM monstre_espece_lieu l;

INSERT INTO garde_0171 (quoi, lignes) VALUES ('lignes_perdues', (SELECT count(*) FROM monstre_espece_lieu) - (SELECT count(*) FROM monstre_espece_lieu_neuve));
INSERT INTO garde_0171 (quoi, lignes) VALUES ('ecriture_non_restituee',
  (SELECT count(*) FROM monstre_espece_lieu a JOIN monstre_espece_lieu_neuve n ON n.espece_id = a.espece_id AND n.rang = a.rang
     WHERE a.lieu IS NOT coalesce(n.lieu_ecriture, (SELECT v.nom FROM lieu v WHERE v.id = n.lieu_id))));

DROP TABLE monstre_espece_lieu;
ALTER TABLE monstre_espece_lieu_neuve RENAME TO monstre_espece_lieu;
CREATE INDEX monstre_espece_lieu_lieu_fk ON monstre_espece_lieu (lieu_id) WHERE lieu_id IS NOT NULL;
