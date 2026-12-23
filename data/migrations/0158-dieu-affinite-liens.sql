-- 0158 : le dieu et l'affinité disent leur page et leur magie par une clé (chantier 6 « Page ↔ élément », tranche 1, 2026-12-15 : relecture du 2026-12-14, constat B6).
--   * dieu.mot_cle_id (nullable, clé étrangère vers mot_cle, comme competence.mot_cle_id, 0142) : le mot-clé de la page du dieu. Rempli là où une page a pour titre
--     le nom du dieu (même écriture, au caractère près) ; NULL pour les dieux sans page (Agnostique, Athée, Évravonie, Neutralno, Ni Dieu Ni Maître, Pas de Dieu choisi).
--   * affinite.magie_id (nullable, clé étrangère vers magie) : la magie dont l'affinité porte le nom. Rempli là où l'id de l'affinité est la clé du nom de la magie
--     (affinite.id = magie.nom_cle : « feu », « arcane »…) ; NULL pour les affinités sans magie (santé, chakra, fiole…).
-- Un index unique partiel pour chacun (deux dieux n'ont jamais le même mot-clé, deux affinités jamais la même magie) : la création échoue si une base du jour
-- ne les respecte pas. affinite.libelle et les autres colonnes ne bougent pas.

ALTER TABLE dieu ADD COLUMN mot_cle_id INTEGER REFERENCES mot_cle(id);
ALTER TABLE affinite ADD COLUMN magie_id TEXT REFERENCES magie(id);

UPDATE dieu SET mot_cle_id = (SELECT p.mot_cle_id FROM page AS p WHERE p.titre = dieu.nom AND p.mot_cle_id IS NOT NULL);
UPDATE affinite SET magie_id = (SELECT m.id FROM magie AS m WHERE m.nom_cle = affinite.id);

CREATE UNIQUE INDEX dieu_mot_cle ON dieu (mot_cle_id) WHERE mot_cle_id IS NOT NULL;
CREATE UNIQUE INDEX affinite_magie ON affinite (magie_id) WHERE magie_id IS NOT NULL;
