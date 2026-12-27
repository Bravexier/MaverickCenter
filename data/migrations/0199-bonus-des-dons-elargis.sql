-- 0199 : les bonus chiffrés d'un don (don_bonus, R502) disent davantage (décisions R506 à R510) : un genre d'armes, une posture, ce que « tous les N » mesure
-- (santé perdue, chakra), un endroit du corps, un type de dégâts, et de nouvelles cibles et conditions. Structure seule : la table est reconstruite (ses CHECK
-- changent), les lignes et leurs numéros sont gardés, les colonnes nouvelles sont vides. Aucune table ni vue ne cite don_bonus.
CREATE TABLE don_bonus__0199 (
  id              INTEGER PRIMARY KEY,
  capacite_id     TEXT    REFERENCES capacite(id) ON DELETE CASCADE,
  entree_id       TEXT    REFERENCES classe_annexe_entree(id) ON DELETE CASCADE,
  race_don_id     TEXT    REFERENCES race_don(id) ON DELETE CASCADE,
  cible           TEXT    NOT NULL CONSTRAINT don_bonus_cible CHECK (cible IN ('armure_ap', 'armure_am', 'sante', 'chakra', 'barriere', 'initiative', 'vitesse_sol',
                                                                              'vitesse_nage', 'portee_armes', 'degats_armes', 'symbiose_am', 'degats_sorts',
                                                                              'portee_sorts', 'degats_subis', 'degats_magiques_subis')),
  arme_famille_id TEXT    REFERENCES arme_famille(id),   -- portee_armes, degats_armes : la seule famille visée ; NULL avec arme_genre NULL = toutes les armes
  valeur          INTEGER NOT NULL,
  pas             INTEGER,                               -- NULL : le bonus ne change pas avec le niveau ni la mesure
  niveaux         INTEGER,
  condition       TEXT    CONSTRAINT don_bonus_condition CHECK (condition IN ('sans_armure', 'avec_armure', 'deux_armes', 'sante_sous_moitie',
                                                                              'chakra_sur_moitie', 'premier_coup_du_tour')),   -- NULL = toujours
  arme_genre      TEXT    CONSTRAINT don_bonus_arme_genre CHECK (arme_genre IN ('contact', 'distance', 'legeres', 'elementaires', 'choisie')),
  posture_id      TEXT    REFERENCES posture(id),        -- le bonus ne joue que dans cette posture ; NULL = toutes
  mesure          TEXT    CONSTRAINT don_bonus_mesure CHECK (mesure IN ('sante_perdue', 'chakra')),   -- ce que « tous les N » (niveaux) compte ; NULL = le niveau
  zone            TEXT    CONSTRAINT don_bonus_zone CHECK (zone IN ('tete', 'torse', 'bras', 'jambes', 'choisie')),   -- armure_ap, armure_am : NULL = partout
  type_degats_id  TEXT    REFERENCES type_degats(id),    -- degats_subis : le seul type visé ; NULL = tous les coups
  CONSTRAINT don_bonus_un_seul_don CHECK ((capacite_id IS NOT NULL) + (entree_id IS NOT NULL) + (race_don_id IS NOT NULL) = 1),
  CONSTRAINT don_bonus_valeur CHECK (valeur <> 0 OR pas IS NOT NULL),
  CONSTRAINT don_bonus_progression CHECK ((pas IS NULL) = (niveaux IS NULL) AND (pas IS NULL OR (pas <> 0 AND niveaux >= 1))),
  CONSTRAINT don_bonus_famille CHECK ((arme_famille_id IS NULL AND arme_genre IS NULL) OR cible IN ('portee_armes', 'degats_armes')),
  CONSTRAINT don_bonus_famille_ou_genre CHECK (arme_famille_id IS NULL OR arme_genre IS NULL),
  CONSTRAINT don_bonus_mesure_avec_pas CHECK (mesure IS NULL OR pas IS NOT NULL),
  CONSTRAINT don_bonus_zone_armure CHECK (zone IS NULL OR cible IN ('armure_ap', 'armure_am')),
  CONSTRAINT don_bonus_type_de_degats CHECK (type_degats_id IS NULL OR cible = 'degats_subis'),
  CONSTRAINT don_bonus_moment CHECK (cible NOT IN ('sante', 'chakra', 'barriere', 'symbiose_am')
    OR (posture_id IS NULL AND mesure IS NULL AND (condition IS NULL OR condition NOT IN ('sante_sous_moitie', 'chakra_sur_moitie')))),
  CONSTRAINT don_bonus_premier_coup CHECK (condition IS NULL OR condition <> 'premier_coup_du_tour' OR cible IN ('degats_subis', 'degats_magiques_subis')),
  CONSTRAINT don_bonus_symbiose CHECK (cible <> 'symbiose_am' OR (valeur >= 2 AND pas IS NULL AND condition IS NULL))
) STRICT;

INSERT INTO don_bonus__0199 (id, capacite_id, entree_id, race_don_id, cible, arme_famille_id, valeur, pas, niveaux, condition)
SELECT id, capacite_id, entree_id, race_don_id, cible, arme_famille_id, valeur, pas, niveaux, condition FROM don_bonus ORDER BY id;

DROP TABLE don_bonus;
ALTER TABLE don_bonus__0199 RENAME TO don_bonus;

CREATE UNIQUE INDEX don_bonus_capacite ON don_bonus (capacite_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, ''), COALESCE(arme_genre, ''), COALESCE(posture_id, ''),
  COALESCE(mesure, ''), COALESCE(zone, ''), COALESCE(type_degats_id, '')) WHERE capacite_id IS NOT NULL;
CREATE UNIQUE INDEX don_bonus_entree ON don_bonus (entree_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, ''), COALESCE(arme_genre, ''), COALESCE(posture_id, ''),
  COALESCE(mesure, ''), COALESCE(zone, ''), COALESCE(type_degats_id, '')) WHERE entree_id IS NOT NULL;
CREATE UNIQUE INDEX don_bonus_race_don ON don_bonus (race_don_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, ''), COALESCE(arme_genre, ''), COALESCE(posture_id, ''),
  COALESCE(mesure, ''), COALESCE(zone, ''), COALESCE(type_degats_id, '')) WHERE race_don_id IS NOT NULL;
CREATE INDEX don_bonus_arme_famille ON don_bonus (arme_famille_id) WHERE arme_famille_id IS NOT NULL;
CREATE INDEX don_bonus_posture ON don_bonus (posture_id) WHERE posture_id IS NOT NULL;
CREATE INDEX don_bonus_type_degats ON don_bonus (type_degats_id) WHERE type_degats_id IS NOT NULL;
