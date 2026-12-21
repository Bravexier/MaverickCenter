-- Migration 0191 (décision R416) : le nom de l'auteur d'un lot de modifications est gardé quand son compte est supprimé (visible des seuls Créateurs).
-- Le compte d'un auteur de lot ne bloque plus son effacement : un déclencheur recopie le nom puis met auteur_id à NULL (pas de reconstruction de la table).
-- Structure seule ; la colonne des lots existants se remplit depuis leur compte (aucun littéral).

ALTER TABLE modification_lot ADD COLUMN auteur_nom TEXT CHECK (auteur_nom IS NULL OR length(auteur_nom) > 0);

UPDATE modification_lot SET auteur_nom = (SELECT u.nom_affichage FROM utilisateur u WHERE u.id = modification_lot.auteur_id) WHERE auteur_id IS NOT NULL;

CREATE TRIGGER modification_lot_auteur_nom_ajout AFTER INSERT ON modification_lot
WHEN NEW.auteur_id IS NOT NULL AND NEW.auteur_nom IS NULL
BEGIN
  UPDATE modification_lot SET auteur_nom = (SELECT u.nom_affichage FROM utilisateur u WHERE u.id = NEW.auteur_id) WHERE id = NEW.id;
END;

CREATE TRIGGER utilisateur_garde_le_nom_des_lots BEFORE DELETE ON utilisateur
BEGIN
  UPDATE modification_lot SET auteur_nom = COALESCE(auteur_nom, OLD.nom_affichage), auteur_id = NULL WHERE auteur_id = OLD.id;
END;
