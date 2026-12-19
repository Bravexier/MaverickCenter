-- 0183 : les fiches enregistrées, un fait un endroit (chantier 13, dernière PR ; relecture du 2026-12-14, constats F5, F11, F12). Structure seule : aucune
-- fiche perdue ni changée de sens, le JSON de l'API des fiches ne change pas (le service recompose les mêmes objets).
--
-- 1. F5 : les six colonnes `prepare*` de personnage_sort (une par sort, presque toujours vides) deviennent la table 1:1 personnage_sort_prepare, une ligne
--    par fiche qui a un sort préparé (R115, R172, R182). Les CHECK « prepare = 1 » n'ont plus lieu d'être : la ligne existe seulement pour le sort préparé,
--    et la clé étrangère composite vers personnage_sort le retire avec lui (R42). L'index unique partiel du même nom est retiré d'abord (la table le reprend).
-- 2. F11 : personnage_inventaire (le sac) et personnage_ceinture (R89) deviennent personnage_objet(personnage_id, lieu, rang). Le `nom` est toujours écrit,
--    copié tel quel (R89 : un carquois renommé sur le site de dev se reconnaît à son identifiant, la fiche garde l'ancien nom).
-- 3. F12 : le portrait d'une fiche (image + cadrage, quatre colonnes de personnage presque toujours vides) devient personnage_portrait, une ligne par fiche qui
--    a une image. Un cadrage sans image ne se lit nulle part (NULL = le logo) : il n'a pas de ligne. Le portrait du bestiaire (monstre, monstre_espece) ne bouge pas.
-- Aucune vue ne lit ces colonnes ni ces tables : aucune n'est recréée.

-- 1. Sort préparé
DROP INDEX personnage_sort_prepare;

CREATE TABLE personnage_sort_prepare (
  personnage_id TEXT    NOT NULL PRIMARY KEY,
  sort_id       TEXT    NOT NULL,
  jet           INTEGER CHECK (jet IS NULL OR jet BETWEEN 1 AND 100),
  posture_id    TEXT    REFERENCES posture(id),
  hyper         INTEGER NOT NULL DEFAULT 0 CHECK (hyper IN (0, 1)),
  cent          INTEGER NOT NULL DEFAULT 0 CHECK (cent IN (0, 1))
                  CONSTRAINT personnage_sort_prepare_cent_avec_hyper CHECK (cent = 0 OR hyper = 1),
  critique      INTEGER CONSTRAINT personnage_sort_prepare_critique_bornes CHECK (critique IS NULL OR critique BETWEEN 1 AND 15),
  FOREIGN KEY (personnage_id, sort_id) REFERENCES personnage_sort (personnage_id, sort_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

INSERT INTO personnage_sort_prepare (personnage_id, sort_id, jet, posture_id, hyper, cent, critique)
SELECT personnage_id, sort_id, prepare_jet, prepare_posture_id, prepare_hyper, prepare_cent, prepare_critique
FROM personnage_sort WHERE prepare = 1;

ALTER TABLE personnage_sort DROP COLUMN prepare_critique;
ALTER TABLE personnage_sort DROP COLUMN prepare_cent;
ALTER TABLE personnage_sort DROP COLUMN prepare_hyper;
ALTER TABLE personnage_sort DROP COLUMN prepare_posture_id;
ALTER TABLE personnage_sort DROP COLUMN prepare_jet;
ALTER TABLE personnage_sort DROP COLUMN prepare;

-- 2. Objets du sac et de la ceinture
CREATE TABLE personnage_objet (
  personnage_id TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  lieu          TEXT    NOT NULL CHECK (lieu IN ('sac', 'ceinture')),
  rang          INTEGER NOT NULL,
  ressource_id  TEXT    REFERENCES ressource(id),
  nom           TEXT    NOT NULL CHECK (length(nom) > 0),
  quantite      INTEGER NOT NULL,
  PRIMARY KEY (personnage_id, lieu, rang),
  CHECK ((lieu = 'sac' AND rang >= 1 AND quantite >= 1) OR (lieu = 'ceinture' AND rang BETWEEN 1 AND 3 AND quantite >= 0))
) STRICT, WITHOUT ROWID;

INSERT INTO personnage_objet (personnage_id, lieu, rang, ressource_id, nom, quantite)
SELECT personnage_id, 'sac', rang, ressource_id, nom, quantite
FROM personnage_inventaire;

INSERT INTO personnage_objet (personnage_id, lieu, rang, ressource_id, nom, quantite)
SELECT personnage_id, 'ceinture', rang, ressource_id, nom, quantite
FROM personnage_ceinture;

DROP TABLE personnage_inventaire;
DROP TABLE personnage_ceinture;

-- 3. Portrait
CREATE TABLE personnage_portrait (
  personnage_id TEXT NOT NULL PRIMARY KEY REFERENCES personnage(id) ON DELETE CASCADE,
  image         TEXT NOT NULL CHECK (image GLOB 'data:image/*' AND length(image) <= 700000),
  x             REAL CHECK (x IS NULL OR x BETWEEN 0 AND 1),
  y             REAL CHECK (y IS NULL OR y BETWEEN 0 AND 1),
  zoom          REAL CHECK (zoom IS NULL OR zoom BETWEEN 1 AND 4)
) STRICT;

INSERT INTO personnage_portrait (personnage_id, image, x, y, zoom)
SELECT id, portrait, portrait_x, portrait_y, portrait_zoom FROM personnage WHERE portrait IS NOT NULL;

ALTER TABLE personnage DROP COLUMN portrait_zoom;
ALTER TABLE personnage DROP COLUMN portrait_y;
ALTER TABLE personnage DROP COLUMN portrait_x;
ALTER TABLE personnage DROP COLUMN portrait;
