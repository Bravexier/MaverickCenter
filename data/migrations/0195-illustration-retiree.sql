-- 0195-illustration-retiree : une illustration que des monstres portent se retire de la galerie et reste au bestiaire (décision R457). Migration de STRUCTURE
-- (section 13). La contrainte galerie_image_retrait l'interdisait : une illustration ne servait alors nulle part ailleurs. SQLite ne retire pas un CHECK :
-- galerie_image est refaite (mêmes colonnes, même ordre, mêmes autres contraintes, mêmes index) et ses lignes recopiées telles quelles. galerie_lien et
-- galerie_fichier la citent par son nom : elles ne changent pas.
CREATE TABLE galerie_image__0195 (
  id                 TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),
  source             TEXT    NOT NULL CHECK (source IN ('illustration', 'portrait', 'fiche', 'site')),   -- 'site' : le logo et les écus, des fichiers du code
  personnage_id      TEXT    REFERENCES personnage(id) ON DELETE CASCADE,   -- source 'fiche' : la fiche dont c'est (ou c'était) le portrait
  empreinte          TEXT    CHECK (empreinte IS NULL OR (length(empreinte) = 16 AND empreinte NOT GLOB '*[^0-9a-f]*')),   -- portrait et fiche : lib/portrait.mjs#empreinte de la
                                                                            -- data URL ; illustration : début du sha256 des octets reçus ; NULL : image du code
  titre              TEXT    CHECK (titre IS NULL OR length(titre) > 0),   -- d'une illustration ; NULL : sans titre
  genre              TEXT    CHECK (genre IS NULL OR genre IN ('artiste', 'ia')),   -- NULL : aucun tag écrit, le service le calcule
  nom                TEXT    CHECK (nom IS NULL OR length(nom) > 0),   -- de l'artiste ou de l'outil ; NULL : inconnu
  proprietaire       TEXT    CHECK (proprietaire IS NULL OR length(proprietaire) > 0),   -- d'une image faite par une IA
  modifiee_le        TEXT    CHECK (modifiee_le IS NULL OR modifiee_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- du tag
  floutee            INTEGER NOT NULL DEFAULT 0 CHECK (floutee IN (0, 1)),
  retiree_le         TEXT    CHECK (retiree_le IS NULL OR retiree_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- hors de la galerie, toujours où elle sert
  supprimee_le       TEXT    CHECK (supprimee_le IS NULL OR supprimee_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- trace d'une image effacée du site
  moderee_le         TEXT    CHECK (moderee_le IS NULL OR moderee_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- des trois précédents
  mise_en_ligne_par  TEXT    REFERENCES utilisateur(id) ON DELETE SET NULL,   -- NULL : inconnu, compte effacé ou absent de ce site
  mise_en_ligne_le   TEXT    CHECK (mise_en_ligne_le IS NULL OR mise_en_ligne_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- NULL : inconnu
  CONSTRAINT galerie_image_place CHECK ((source = 'fiche') = (personnage_id IS NOT NULL) AND (source = 'site') = (empreinte IS NULL)),
  CONSTRAINT galerie_image_id_de_sa_place CHECK (CASE source
    WHEN 'fiche' THEN id = 'fiche:' || personnage_id || ':' || empreinte
    WHEN 'site' THEN id GLOB 'site:?*'
    ELSE id = source || ':' || empreinte END),
  CONSTRAINT galerie_image_tag_date CHECK ((genre IS NULL) = (modifiee_le IS NULL)),
  CONSTRAINT galerie_image_sans_tag CHECK (genre IS NOT NULL OR (nom IS NULL AND proprietaire IS NULL AND source <> 'illustration')),
  CONSTRAINT galerie_image_titre_d_une_illustration CHECK (titre IS NULL OR source = 'illustration'),
  CONSTRAINT galerie_image_proprietaire_d_une_ia CHECK (proprietaire IS NULL OR genre = 'ia'),
  CONSTRAINT galerie_image_moderation_datee CHECK (moderee_le IS NOT NULL OR (floutee = 0 AND retiree_le IS NULL AND supprimee_le IS NULL)),
  CONSTRAINT galerie_image_trace CHECK (supprimee_le IS NULL OR source <> 'site')
) STRICT;

INSERT INTO galerie_image__0195 (id, source, personnage_id, empreinte, titre, genre, nom, proprietaire, modifiee_le, floutee, retiree_le, supprimee_le, moderee_le, mise_en_ligne_par, mise_en_ligne_le)
SELECT id, source, personnage_id, empreinte, titre, genre, nom, proprietaire, modifiee_le, floutee, retiree_le, supprimee_le, moderee_le, mise_en_ligne_par, mise_en_ligne_le FROM galerie_image;

DROP TABLE galerie_image;
ALTER TABLE galerie_image__0195 RENAME TO galerie_image;

CREATE INDEX galerie_image_personnage ON galerie_image (personnage_id) WHERE personnage_id IS NOT NULL;
CREATE INDEX galerie_image_mise_en_ligne_par ON galerie_image (mise_en_ligne_par) WHERE mise_en_ligne_par IS NOT NULL;
