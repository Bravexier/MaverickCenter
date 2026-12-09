-- 0143-utilisateur-version-session : la révocation d'une session par compte (décision R357 ; R314, R344 tiennent).
-- Migration de STRUCTURE seule : elle n'écrit aucune ligne autre que la valeur de départ de la colonne.
--   utilisateur.version_session : le numéro de version des sessions du compte. Le cookie de session porte la version qu'avait le compte à sa connexion ;
--   le service refuse un cookie dont la version n'est plus celle du compte, et la fait monter pour retirer une personne seule (départ du serveur
--   Discord, révocation demandée). 0 au départ : un cookie d'avant la colonne, sans version, vaut 0. Colonne ajoutée en dernier (ADD COLUMN).

ALTER TABLE utilisateur ADD COLUMN version_session INTEGER NOT NULL DEFAULT 0 CHECK (version_session >= 0);
