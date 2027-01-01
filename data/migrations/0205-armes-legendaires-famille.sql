-- 0205 : la famille d'arme d'un bloc d'objet légendaire et son arme de base (demande du propriétaire, R524). objet_legendaire_bloc.famille_id donne le dé et la
-- maîtrise ; arme_id, l'arme du catalogue qui porte ce nom. Structure seule : les colonnes naissent vides ; un lot de changements du site de dev les pose.
ALTER TABLE objet_legendaire_bloc ADD COLUMN famille_id TEXT REFERENCES arme_famille(id);
ALTER TABLE objet_legendaire_bloc ADD COLUMN arme_id TEXT REFERENCES arme(id);
CREATE INDEX objet_legendaire_bloc_famille ON objet_legendaire_bloc (famille_id);
CREATE INDEX objet_legendaire_bloc_arme ON objet_legendaire_bloc (arme_id);
