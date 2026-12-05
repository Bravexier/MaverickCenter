-- 0140-maitrise-arme-sauf-famille : la structure de « -1 point de maîtrise de l'autre arme (sauf si c'est dague) » (décision R346 (6) ; R150, R151 tiennent).
-- Migration de STRUCTURE seule : elle n'écrit aucune ligne ; la famille exceptée vient du lecteur lib/maitrise-arme.mjs (`sauf` d'une part 'suit'), qui la
-- pose avec les autres parts, par le service ou un lot du site de dev.
--   maitrise_arme_part.sauf_arme_famille_id : la famille pour laquelle la part 'suit' ne retire rien quand c'est elle qui est choisie ; NULL = aucune exception.
--   Clé étrangère vers arme_famille(id), comme arme_famille_id ; CHECK : seulement sur une part 'suit'. Colonne ajoutée en dernier (ADD COLUMN).

ALTER TABLE maitrise_arme_part ADD COLUMN sauf_arme_famille_id TEXT REFERENCES arme_famille(id) CHECK (sauf_arme_famille_id IS NULL OR genre = 'suit');
