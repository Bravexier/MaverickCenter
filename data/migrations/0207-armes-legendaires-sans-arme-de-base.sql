-- 0207 : une arme légendaire n'a plus d'arme de base (demande du propriétaire, R525) : plus rien n'est pris à une arme ordinaire. objet_legendaire_bloc.arme_id,
-- posée par la 0205, part avec son index. Les armes élémentaires gardent la leur (R401). Structure seule : les lots passés qui nomment la colonne sont lus sans
-- elle (lib/tables-de-la-base.mjs#COLONNES_DE_CONTENU_RETIREES).
DROP INDEX objet_legendaire_bloc_arme;
ALTER TABLE objet_legendaire_bloc DROP COLUMN arme_id;
