-- 0202 : l'encart « Informations générales » d'une race (demande du propriétaire) : noms au masculin, au féminin et au pluriel avec leur note,
-- espérance de vie, culture de référence du monde réel, texte libre (colonnes de race), tailles et poids par public (table race_mensuration).
-- Structure seule : tout naît vide ; le contenu est un lot de changements du site de dev.
ALTER TABLE race ADD COLUMN nom_masculin TEXT CHECK (nom_masculin IS NULL OR length(nom_masculin) > 0);
ALTER TABLE race ADD COLUMN nom_feminin TEXT CHECK (nom_feminin IS NULL OR length(nom_feminin) > 0);
ALTER TABLE race ADD COLUMN nom_pluriel TEXT CHECK (nom_pluriel IS NULL OR length(nom_pluriel) > 0);
ALTER TABLE race ADD COLUMN note_noms TEXT CHECK (note_noms IS NULL OR length(note_noms) > 0);
ALTER TABLE race ADD COLUMN esperance_de_vie TEXT CHECK (esperance_de_vie IS NULL OR length(esperance_de_vie) > 0);
ALTER TABLE race ADD COLUMN culture_reference TEXT CHECK (culture_reference IS NULL OR length(culture_reference) > 0);
ALTER TABLE race ADD COLUMN informations TEXT CHECK (informations IS NULL OR length(informations) > 0);

CREATE TABLE race_mensuration (
  race_id       TEXT    NOT NULL REFERENCES race(id),
  sexe          TEXT    NOT NULL CHECK (sexe IN ('commun', 'F', 'M')),
  taille_min_cm INTEGER CHECK (taille_min_cm > 0),   -- tailles en centimètres entiers (1m85 = 185)
  taille_moy_cm INTEGER CHECK (taille_moy_cm > 0),
  taille_max_cm INTEGER CHECK (taille_max_cm > 0),
  poids_min_kg  INTEGER CHECK (poids_min_kg > 0),    -- poids en kilogrammes entiers
  poids_moy_kg  INTEGER CHECK (poids_moy_kg > 0),
  poids_max_kg  INTEGER CHECK (poids_max_kg > 0),
  PRIMARY KEY (race_id, sexe),
  CHECK (coalesce(taille_min_cm, taille_moy_cm, taille_max_cm, poids_min_kg, poids_moy_kg, poids_max_kg) IS NOT NULL),
  CHECK (taille_min_cm <= taille_moy_cm),
  CHECK (taille_moy_cm <= taille_max_cm),
  CHECK (taille_min_cm <= taille_max_cm),
  CHECK (poids_min_kg <= poids_moy_kg),
  CHECK (poids_moy_kg <= poids_max_kg),
  CHECK (poids_min_kg <= poids_max_kg)
) STRICT, WITHOUT ROWID;
