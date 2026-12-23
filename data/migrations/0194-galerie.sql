-- 0194-galerie : les images de la galerie et leur auteur (décisions R445 et suivantes, docs/decisions-regles.md). Migration de STRUCTURE (section 13) : trois
-- tables de plus, vides ; aucune table, vue ni ligne existante ne change. Une image sans ligne a un tag calculé par le service : aucune reprise de données.

-- Image de la galerie : qui l'a faite, qui l'a mise en ligne, si elle est floutée, retirée ou supprimée ; jamais le fichier. L'identifiant dit l'image, et les
-- deux sites parlent de la même ligne : portrait:<empreinte> (un prétiré ou le bestiaire la porte, ou l'a portée : une seule ligne, où qu'elle serve),
-- fiche:<fiche>:<empreinte> (portrait d'une autre fiche), illustration:<empreinte>, site:<clé>. Une ligne dont l'image n'est plus en place est sans effet. Deux dates, une par groupe de champs, départagent les deux sites : le tag d'un côté
-- (`modifiee_le` : titre, genre, nom, proprietaire et les liens), ce qu'un Créateur décide de l'autre (`moderee_le` : floutee, retiree_le, supprimee_le).
CREATE TABLE galerie_image (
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
  CONSTRAINT galerie_image_retrait CHECK (retiree_le IS NULL OR source <> 'illustration'),
  CONSTRAINT galerie_image_trace CHECK (supprimee_le IS NULL OR source <> 'site')
) STRICT;

CREATE INDEX galerie_image_personnage ON galerie_image (personnage_id) WHERE personnage_id IS NOT NULL;

CREATE INDEX galerie_image_mise_en_ligne_par ON galerie_image (mise_en_ligne_par) WHERE mise_en_ligne_par IS NOT NULL;

-- Liens du tag d'une image, dans l'ordre où ils s'affichent : l'adresse seule, http ou https.
CREATE TABLE galerie_lien (
  image_id  TEXT    NOT NULL REFERENCES galerie_image(id) ON DELETE CASCADE,
  rang      INTEGER NOT NULL CHECK (rang >= 1),
  url       TEXT    NOT NULL CHECK (url GLOB 'http://?*' OR url GLOB 'https://?*'),
  PRIMARY KEY (image_id, rang)
) STRICT, WITHOUT ROWID;

-- Fichier d'une illustration (déposée dans la galerie) : l'image et sa vignette, les seuls BLOB de la base ; à part, pour que la liste ne les lise jamais. Une
-- illustration supprimée n'a plus de ligne ici (la trace reste dans galerie_image) ; les images des fiches et du bestiaire restent dans leurs tables.
CREATE TABLE galerie_fichier (
  image_id  TEXT    NOT NULL PRIMARY KEY REFERENCES galerie_image(id) ON DELETE CASCADE CHECK (image_id GLOB 'illustration:?*'),
  type      TEXT    NOT NULL CHECK (type IN ('image/webp', 'image/jpeg')),   -- de l'image et de sa vignette
  largeur   INTEGER NOT NULL CHECK (largeur BETWEEN 1 AND 1400),
  hauteur   INTEGER NOT NULL CHECK (hauteur BETWEEN 1 AND 1400),
  vignette  BLOB    NOT NULL CHECK (length(vignette) BETWEEN 1 AND 100000),   -- avant `contenu` : la lire ne parcourt pas l'image entière
  contenu   BLOB    NOT NULL CHECK (length(contenu) BETWEEN 1 AND 525000)     -- octets : la limite des portraits (700 000 caractères de data URL)
) STRICT;
