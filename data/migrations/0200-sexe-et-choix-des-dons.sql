-- 0200 : le « Sexe » facultatif d'une fiche (R511 : le coup de patte de l'Anansi) et le choix qu'un don demande à la fiche, famille d'armes ou endroit du
-- corps (R507, R510). Structure seule : les fiches en place gardent un sexe vide et aucun choix.
ALTER TABLE personnage ADD COLUMN sexe TEXT CHECK (sexe IN ('F', 'M'));

CREATE TABLE personnage_don_choix (
  personnage_id    TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  source           TEXT    NOT NULL CHECK (length(source) > 0),
  arme_famille_id  TEXT    REFERENCES arme_famille(id),
  zone             TEXT    CHECK (zone IN ('tete', 'torse', 'bras')),
  PRIMARY KEY (personnage_id, source),
  CHECK ((arme_famille_id IS NULL) <> (zone IS NULL))
) STRICT, WITHOUT ROWID;
