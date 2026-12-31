-- 0204 : le dessin d'un objet légendaire (demande du propriétaire) : objet_legendaire.illustration, l'identifiant d'une image de la galerie.
-- Structure seule : la colonne naît vide ; un lot de changements du site de dev la pose.
ALTER TABLE objet_legendaire ADD COLUMN illustration TEXT
  CHECK (illustration IS NULL OR (illustration GLOB 'illustration:*' AND length(illustration) = 29 AND substr(illustration, 14) NOT GLOB '*[^0-9a-f]*'));
