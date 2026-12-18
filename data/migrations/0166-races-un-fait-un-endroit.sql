-- 0166 : un fait, un seul endroit, dans les dons raciaux (chantier 9, PR 2 ; relecture du 2026-12-14, constat C5 ; décision R375 pour les descriptifs d'ethnie,
-- décision R402 « Rendre depuis valeurs » pour le tableau des Drakos). Structure seule : aucune valeur nouvelle ; les lignes
-- retirées sont celles que les vues ci-dessous rendent à l'identique ou, pour les écarts d'affichage acceptés par le propriétaire, au sens près.
--
-- 1. Le descriptif d'une ethnie qui a un don est celui du don (R375 : « le texte d'un don d'ethnie se modifie sur le don de la race »).
--    ethnie.descriptif (déjà nullable) n'est plus rempli que pour les ethnies sans don (Drakos, Mort-vivant, Fongoïde, Gémidien). Quatre déclencheurs interdisent
--    d'écrire les deux ; la vue v_ethnie_descriptif rend l'un ou l'autre. Un don par ethnie : race_don_ethnie devient unique (69 ethnies, 69 dons liés).
-- 2. Le tableau en panneaux des Drakos se lit en vue (v_race_don_tableau_cellule) : race_don_tableau_colonne.derive dit d'où vient une colonne.

-- 1. Descriptif
UPDATE ethnie SET descriptif = NULL WHERE EXISTS (SELECT 1 FROM race_don d WHERE d.ethnie_id = ethnie.id);

DROP INDEX race_don_ethnie;
CREATE UNIQUE INDEX race_don_ethnie ON race_don (ethnie_id) WHERE ethnie_id IS NOT NULL;

CREATE TRIGGER ethnie_descriptif_ajout BEFORE INSERT ON ethnie
WHEN NEW.descriptif IS NOT NULL AND EXISTS (SELECT 1 FROM race_don d WHERE d.ethnie_id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'ethnie_descriptif_deja_dans_le_don');
END;
CREATE TRIGGER ethnie_descriptif_maj BEFORE UPDATE OF descriptif ON ethnie
WHEN NEW.descriptif IS NOT NULL AND EXISTS (SELECT 1 FROM race_don d WHERE d.ethnie_id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'ethnie_descriptif_deja_dans_le_don');
END;
CREATE TRIGGER race_don_ethnie_ajout BEFORE INSERT ON race_don
WHEN NEW.ethnie_id IS NOT NULL AND EXISTS (SELECT 1 FROM ethnie e WHERE e.id = NEW.ethnie_id AND e.descriptif IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'ethnie_descriptif_deja_dans_le_don');
END;
CREATE TRIGGER race_don_ethnie_maj BEFORE UPDATE OF ethnie_id ON race_don
WHEN NEW.ethnie_id IS NOT NULL AND EXISTS (SELECT 1 FROM ethnie e WHERE e.id = NEW.ethnie_id AND e.descriptif IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'ethnie_descriptif_deja_dans_le_don');
END;

CREATE VIEW v_ethnie_descriptif (ethnie_id, descriptif, don_id) AS
  SELECT e.id, COALESCE(d.texte, e.descriptif), d.id
  FROM ethnie e LEFT JOIN race_don d ON d.ethnie_id = e.id;

-- 2. Tableau des Drakos
ALTER TABLE race_don_tableau_colonne ADD COLUMN derive TEXT CHECK (derive IN ('libelle', 'ap_am', 'resistance'));

-- Les trois colonnes des Drakos que l'ethnie de la ligne porte déjà (rang 1 : magie innée, 2 : AP/AM, 4 : cran de résistance) ; la 3 (bonus de compétence) reste stockée.
UPDATE race_don_tableau_colonne SET derive = CASE rang WHEN 1 THEN 'libelle' WHEN 2 THEN 'ap_am' ELSE 'resistance' END
  WHERE race_id = 'races/drakos' AND rang IN (1, 2, 4);

-- Les cellules que la vue rend désormais (elle en a la valeur) ; une cellule sans valeur typée (Orange, « parmi les autres », R124) reste stockée.
DELETE FROM race_don_tableau_cellule
WHERE EXISTS (
  SELECT 1
  FROM race_don_tableau_colonne col
  JOIN race_don_tableau_ligne l ON l.race_id = col.race_id AND l.rang = race_don_tableau_cellule.ligne
  JOIN ethnie e ON e.id = l.ethnie_id
  WHERE col.race_id = race_don_tableau_cellule.race_id AND col.rang = race_don_tableau_cellule.colonne
    AND CASE col.derive
          WHEN 'libelle' THEN e.libelle IS NOT NULL
          WHEN 'ap_am' THEN e.bonus_ap IS NOT NULL AND e.bonus_am IS NOT NULL
          WHEN 'resistance' THEN EXISTS (SELECT 1 FROM ethnie_resistance r WHERE r.ethnie_id = e.id AND r.rang = 1 AND r.cible_brut IS NOT NULL)
        END
);

-- Une cellule du tableau : stockée (colonne sans `derive`, ou sans valeur typée dans l'ethnie) ou rendue depuis l'ethnie. La cellule stockée l'emporte.
-- Résistance : cible_brut du rang 1 (le nom écrit de l'altération), comme la cellule qu'elle remplace.
CREATE VIEW v_race_don_tableau_cellule (race_id, ligne, colonne, valeur, derivee) AS
  SELECT c.race_id, c.ligne, c.colonne, c.valeur, 0
  FROM race_don_tableau_cellule c
  UNION ALL
  SELECT l.race_id, l.rang, col.rang,
         CASE col.derive
           WHEN 'libelle' THEN e.libelle
           WHEN 'ap_am' THEN CASE WHEN e.bonus_ap IS NOT NULL AND e.bonus_am IS NOT NULL THEN e.bonus_ap || 'AP/' || e.bonus_am || 'AM' END
           WHEN 'resistance' THEN (SELECT r.cible_brut FROM ethnie_resistance r WHERE r.ethnie_id = e.id AND r.rang = 1)
         END,
         1
  FROM race_don_tableau_ligne l
  JOIN race_don_tableau_colonne col ON col.race_id = l.race_id AND col.derive IS NOT NULL
  JOIN ethnie e ON e.id = l.ethnie_id
  WHERE NOT EXISTS (SELECT 1 FROM race_don_tableau_cellule c WHERE c.race_id = l.race_id AND c.ligne = l.rang AND c.colonne = col.rang)
    AND CASE col.derive
          WHEN 'libelle' THEN e.libelle IS NOT NULL
          WHEN 'ap_am' THEN e.bonus_ap IS NOT NULL AND e.bonus_am IS NOT NULL
          WHEN 'resistance' THEN EXISTS (SELECT 1 FROM ethnie_resistance r WHERE r.ethnie_id = e.id AND r.rang = 1 AND r.cible_brut IS NOT NULL)
        END;
