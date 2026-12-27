-- 0199 : la mention « arme de monstre » d'une arme (décision R517 : les armes de monstres se rangent dans les autres armes, sans être supprimées).
-- Structure seule : la colonne naît à 0 ; les armes à marquer et leur famille sont un lot de changements du site de dev.
ALTER TABLE arme ADD COLUMN de_monstre INTEGER NOT NULL DEFAULT 0 CHECK (de_monstre IN (0, 1));
