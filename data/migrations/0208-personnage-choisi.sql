-- Le personnage qu'un compte a choisi pour le robot Discord (jets de dés) : structure seule.
-- Personnage avec lequel un compte lance les dés depuis le robot Discord (`/personnage`) : un choix par compte au plus, propre à chaque site (la synchro des
-- fiches ne le copie pas). Effacer le compte ou la fiche emporte le choix ; que la fiche soit bien celle du compte, le service le vérifie à chaque lecture.
CREATE TABLE personnage_choisi (
  utilisateur_id  TEXT    NOT NULL PRIMARY KEY REFERENCES utilisateur(id) ON DELETE CASCADE,
  personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_choisi_personnage ON personnage_choisi (personnage_id);   -- la cascade à l'effacement d'une fiche
