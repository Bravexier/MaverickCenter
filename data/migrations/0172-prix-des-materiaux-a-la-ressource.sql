-- 0172 : le prix d'un matériau n'est écrit que sur sa ressource (chantier 11 « Équipement », relecture du 2026-12-14, constat E2 ; R366 : une information à un seul
-- endroit, la valeur chiffrée fait foi ; R379 : un matériau d'arme coûte 1 000, 2 000, 3 500, 3 500, 4 000, 4 000, 8 500 et 9 000 RF ; R397 : écriture unique, le prix d'abord).
-- Structure seule : aucune valeur nouvelle, le prix que chaque lecteur sert est déjà celui de `ressource.prix_brut` et `ressource.prix_rf`.
-- Retirées : materiau_arme.prix_brut et .prix_rf (copies qui divergeaient de la ressource pour 8 matériaux : « 100 RF / 10 RO » contre « 1 000 RF / 10 RO »),
-- materiau_armure.prix et .prix_brut, materiau_bouclier.prix et .prix_brut (le prix en RO de la fiche est `ressource.prix_rf` / 100).
-- La garde arrête la migration, sans rien écrire, au moindre écart : un matériau d'arme sans prix de ressource, ou un prix de matière d'armure ou de bouclier qui ne
-- serait pas celui de sa ressource (le calcul ne perdrait alors rien).

CREATE TEMP TABLE garde_0172 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

INSERT INTO garde_0172 (quoi, lignes) VALUES ('materiau_arme_sans_prix_de_ressource',
  (SELECT count(*) FROM materiau_arme m JOIN ressource r ON r.id = m.ressource_id WHERE r.prix_rf IS NULL OR r.prix_brut IS NULL));
INSERT INTO garde_0172 (quoi, lignes) VALUES ('materiau_armure_prix_different',
  (SELECT count(*) FROM materiau_armure m JOIN ressource r ON r.id = m.ressource_id WHERE m.prix IS NOT NULL AND (r.prix_rf IS NULL OR r.prix_rf IS NOT m.prix * 100)));
INSERT INTO garde_0172 (quoi, lignes) VALUES ('materiau_bouclier_prix_different',
  (SELECT count(*) FROM materiau_bouclier m JOIN ressource r ON r.id = m.ressource_id WHERE m.prix IS NOT NULL AND (r.prix_rf IS NULL OR r.prix_rf IS NOT m.prix * 100)));

ALTER TABLE materiau_arme DROP COLUMN prix_brut;
ALTER TABLE materiau_arme DROP COLUMN prix_rf;
ALTER TABLE materiau_armure DROP COLUMN prix;
ALTER TABLE materiau_armure DROP COLUMN prix_brut;
ALTER TABLE materiau_bouclier DROP COLUMN prix;
ALTER TABLE materiau_bouclier DROP COLUMN prix_brut;
