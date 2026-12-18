-- 0169 : le type, l'alignement et l'échelle de puissance d'une créature montent à son espèce (R377 : « Type, alignement et échelle de puissance montent à l'espèce :
-- une carte n'en a pas d'autre que son espèce » ; chantier 9, relecture du 2026-12-14, constat D3). Structure seule : aucune valeur nouvelle, aucune fiche touchée.
-- 1. monstre_espece reçoit `type_brut`, `alignement_brut` et `variable`, recopiés de ses cartes (pour chaque espèce, la valeur est la même sur toutes ses cartes) ;
--    une espèce sans carte les garde à NULL : rien n'est déduit.
-- 2. monstre perd `echelle_brut`, `ep_min`, `ep_max`, `type_brut`, `alignement_brut`, `variable` et le CHECK ep_min <= ep_max : l'échelle d'une carte est celle de son
--    espèce (monstre_espece.ep_brut, ep_min, ep_max, déjà égales sur toutes les cartes). Un CHECK de table cite ep_min : la table est refaite, clés étrangères
--    suspendues par qui applique la migration (serveur/structure-sur-place.mjs). Aucune vue, aucun index ni déclencheur ne lit les colonnes retirées.

CREATE TEMP TABLE garde_0169 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));
INSERT INTO garde_0169 (quoi, lignes) VALUES ('espece_aux_cartes_differentes',
  (SELECT count(*) FROM (SELECT espece_id FROM monstre GROUP BY espece_id
     HAVING count(DISTINCT type_brut) > 1 OR count(DISTINCT alignement_brut) > 1 OR count(DISTINCT variable) > 1
        OR count(DISTINCT ep_min) > 1 OR count(DISTINCT ep_max) > 1 OR count(DISTINCT echelle_brut) > 1)));
INSERT INTO garde_0169 (quoi, lignes) VALUES ('echelle_de_carte_differente_de_l_espece',
  (SELECT count(*) FROM monstre m JOIN monstre_espece e ON e.id = m.espece_id WHERE m.ep_min IS NOT e.ep_min OR m.ep_max IS NOT e.ep_max));

ALTER TABLE monstre_espece ADD COLUMN type_brut TEXT;
ALTER TABLE monstre_espece ADD COLUMN alignement_brut TEXT;
ALTER TABLE monstre_espece ADD COLUMN variable INTEGER CHECK (variable IN (0, 1));

UPDATE monstre_espece SET
  type_brut       = (SELECT min(m.type_brut)       FROM monstre m WHERE m.espece_id = monstre_espece.id),
  alignement_brut = (SELECT min(m.alignement_brut) FROM monstre m WHERE m.espece_id = monstre_espece.id),
  variable        = (SELECT min(m.variable)        FROM monstre m WHERE m.espece_id = monstre_espece.id);

CREATE TABLE monstre_neuve (
  id              TEXT    NOT NULL PRIMARY KEY,
  espece_id       TEXT    NOT NULL REFERENCES monstre_espece(id),
  rang            INTEGER NOT NULL CHECK (rang >= 1),
  nom             TEXT    NOT NULL CHECK (length(nom) > 0),
  nom_brut        TEXT    NOT NULL CHECK (length(nom_brut) > 0),
  nom_cle         TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  categorie_brut  TEXT    NOT NULL,
  categorie       TEXT    NOT NULL CHECK (categorie IN ('ennemi_simple', 'mini_boss', 'boss')),
  sante           INTEGER CHECK (sante >= 0),
  chakra          INTEGER CHECK (chakra >= 0),
  barriere        INTEGER CHECK (barriere >= 0),
  armure_physique INTEGER CHECK (armure_physique >= 0),
  armure_magique  INTEGER CHECK (armure_magique >= 0),
  vitesse_sol     INTEGER CHECK (vitesse_sol >= 0),
  vitesse_nage    INTEGER CHECK (vitesse_nage >= 0),
  origine         TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0),
  portrait        TEXT    CHECK (portrait IS NULL OR (portrait GLOB 'data:image/*' AND length(portrait) <= 700000)),
  portrait_x      REAL    CHECK (portrait_x IS NULL OR portrait_x BETWEEN 0 AND 1),
  portrait_y      REAL    CHECK (portrait_y IS NULL OR portrait_y BETWEEN 0 AND 1),
  portrait_zoom   REAL    CHECK (portrait_zoom IS NULL OR portrait_zoom BETWEEN 1 AND 4),
  description     TEXT,
  UNIQUE (espece_id, rang),
  CHECK ((sante IS NULL) = (chakra IS NULL) AND (sante IS NULL) = (barriere IS NULL)),
  CHECK ((armure_physique IS NULL) = (armure_magique IS NULL)),
  CHECK ((vitesse_sol IS NULL) = (vitesse_nage IS NULL))
) STRICT;

INSERT INTO monstre_neuve (id, espece_id, rang, nom, nom_brut, nom_cle, categorie_brut, categorie, sante, chakra, barriere, armure_physique, armure_magique,
                           vitesse_sol, vitesse_nage, origine, source_ref, portrait, portrait_x, portrait_y, portrait_zoom, description)
SELECT id, espece_id, rang, nom, nom_brut, nom_cle, categorie_brut, categorie, sante, chakra, barriere, armure_physique, armure_magique,
       vitesse_sol, vitesse_nage, origine, source_ref, portrait, portrait_x, portrait_y, portrait_zoom, description
FROM monstre ORDER BY rowid;

DROP TABLE monstre;
ALTER TABLE monstre_neuve RENAME TO monstre;
