-- 0196 : sur la fiche, plusieurs dieux choisis et une biographie avec des images. Structure seule : aucune fiche perdue, aucun dieu choisi perdu.
--
-- 1. `personnage.dieu_choisi_id` devient la table personnage_dieu, une ligne par dieu choisi, dans l'ordre de `rang` (à partir de 1). Le dieu déjà choisi y
--    est recopié au rang 1, puis la colonne est retirée. Une fiche où rien n'est choisi (NULL) n'a aucune ligne ; la réponse « Pas de Dieu choisi » est un
--    dieu de la table `dieu`, recopié comme les autres.
-- 2. `personnage.biographie` (texte, 6000 caractères au plus) et personnage_biographie_image, les images que ce texte cite. La galerie n'a rien à changer :
--    une image de biographie a la place d'une image de la fiche (`fiche:<fiche>:<empreinte>`) ou d'une image du site (`portrait:<empreinte>`).
-- Aucune vue ni aucun index ne lit la colonne retirée.

-- 1. Dieux choisis
CREATE TABLE personnage_dieu (
  personnage_id TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  dieu_id       TEXT    NOT NULL REFERENCES dieu(id),
  rang          INTEGER NOT NULL CHECK (rang >= 1),
  PRIMARY KEY (personnage_id, dieu_id),
  UNIQUE (personnage_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_dieu_dieu ON personnage_dieu (dieu_id);

INSERT INTO personnage_dieu (personnage_id, dieu_id, rang)
SELECT id, dieu_choisi_id, 1 FROM personnage WHERE dieu_choisi_id IS NOT NULL;

ALTER TABLE personnage DROP COLUMN dieu_choisi_id;

-- 2. Biographie
ALTER TABLE personnage ADD COLUMN biographie TEXT CONSTRAINT personnage_biographie_longueur CHECK (biographie IS NULL OR length(biographie) BETWEEN 1 AND 6000);

CREATE TABLE personnage_biographie_image (
  personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  empreinte     TEXT NOT NULL CHECK (length(empreinte) = 16 AND empreinte NOT GLOB '*[^0-9a-f]*'),
  image         TEXT NOT NULL CHECK (image GLOB 'data:image/*' AND length(image) <= 300000),
  PRIMARY KEY (personnage_id, empreinte)
) STRICT;
