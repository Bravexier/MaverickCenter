-- 0198 : les bonus chiffrés d'un don (décision R502), rangés comme des données du don et comptés par la fiche. Structure seule : la table naît vide, ses lignes
-- sont un lot de changements du site de dev. Une ligne par bonus ; son don est un don de classe, une entrée du tableau annexe d'une classe ou un don de race.
CREATE TABLE don_bonus (
  id              INTEGER PRIMARY KEY,
  capacite_id     TEXT    REFERENCES capacite(id) ON DELETE CASCADE,
  entree_id       TEXT    REFERENCES classe_annexe_entree(id) ON DELETE CASCADE,
  race_don_id     TEXT    REFERENCES race_don(id) ON DELETE CASCADE,
  cible           TEXT    NOT NULL CONSTRAINT don_bonus_cible CHECK (cible IN ('armure_ap', 'armure_am', 'sante', 'chakra', 'barriere', 'initiative', 'vitesse_sol',
                                                                              'vitesse_nage', 'portee_armes', 'degats_armes', 'symbiose_am')),
  arme_famille_id TEXT    REFERENCES arme_famille(id),   -- portee_armes, degats_armes : la seule famille visée ; NULL = toutes les armes
  valeur          INTEGER NOT NULL,
  pas             INTEGER,                               -- NULL : le bonus ne change pas avec le niveau
  niveaux         INTEGER,
  condition       TEXT    CONSTRAINT don_bonus_condition CHECK (condition IN ('sans_armure')),   -- NULL = toujours ; sans_armure : aucune armure portée
  CONSTRAINT don_bonus_un_seul_don CHECK ((capacite_id IS NOT NULL) + (entree_id IS NOT NULL) + (race_don_id IS NOT NULL) = 1),
  CONSTRAINT don_bonus_valeur CHECK (valeur <> 0 OR pas IS NOT NULL),
  CONSTRAINT don_bonus_progression CHECK ((pas IS NULL) = (niveaux IS NULL) AND (pas IS NULL OR (pas <> 0 AND niveaux >= 1))),
  CONSTRAINT don_bonus_famille CHECK (arme_famille_id IS NULL OR cible IN ('portee_armes', 'degats_armes')),
  CONSTRAINT don_bonus_symbiose CHECK (cible <> 'symbiose_am' OR (valeur >= 2 AND pas IS NULL AND condition IS NULL))
) STRICT;

CREATE UNIQUE INDEX don_bonus_capacite ON don_bonus (capacite_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, '')) WHERE capacite_id IS NOT NULL;
CREATE UNIQUE INDEX don_bonus_entree   ON don_bonus (entree_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, ''))   WHERE entree_id IS NOT NULL;
CREATE UNIQUE INDEX don_bonus_race_don ON don_bonus (race_don_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, '')) WHERE race_don_id IS NOT NULL;
CREATE INDEX don_bonus_arme_famille ON don_bonus (arme_famille_id) WHERE arme_famille_id IS NOT NULL;
