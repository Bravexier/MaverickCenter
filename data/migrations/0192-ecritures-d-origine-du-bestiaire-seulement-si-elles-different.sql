-- 0192 : trois copies du bestiaire ne gardent plus que leur écart (relecture du 2026-12-20, lot 2 ; R366 : la valeur chiffrée ou typée fait foi, le texte se rend à partir
-- d'elle ; une copie sans écart est retirée, un écart réel est gardé). Structure seule, aucune valeur nouvelle : l'écriture d'origine n'est gardée que si elle diffère de
-- la valeur de référence, calculée ici en SQL ; une garde vérifie le retour exact (coalesce(écriture, référence) IS ancienne valeur) avant chaque retrait.
-- La valeur de référence s'écrit par expression sur les colonnes (la règle des migrations de structure refuse un libellé en littéral) : « Ennemi simple », « Mini-boss »,
-- « Boss » = initiale en capitale de `categorie`, « _ » devenu espace (trait d'union pour mini_boss) ; la garde en éprouve le résultat.
-- 1. `monstre.categorie_brut` (NOT NULL) -> `categorie_ecriture` : NULL si l'écriture est celle de `categorie` (libellé de bestiaire-db.mjs#CATEGORIES) ; la casse et le
--    trait d'union comptent (« Mini-Boss », « Mini boss » sont des écarts réels, gardés).
-- 2. `monstre_attaque_type.libelle` -> `libelle_ecriture` : NULL si le libellé est `type` ; la lecture est coalesce(libelle_ecriture, type).
-- 3. `creature_attaque.type_brut` -> `type_ecriture` : NULL si l'écriture est « de » + les types liés (creature_attaque_type, dans l'ordre de `rang`) joints par « / », ou
--    si l'attaque n'a ni écriture ni type ; une élision (« d' ») ou une autre écriture reste dans `type_ecriture`.

CREATE TEMP TABLE garde_0191 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

ALTER TABLE monstre ADD COLUMN categorie_ecriture TEXT CHECK (categorie_ecriture IS NULL OR length(categorie_ecriture) > 0);
UPDATE monstre SET categorie_ecriture = CASE WHEN categorie_brut IS NOT
  (upper(substr(categorie, 1, 1)) || substr(replace(categorie, '_', CASE categorie WHEN 'mini_boss' THEN '-' ELSE char(32) END), 2)) THEN categorie_brut END;
INSERT INTO garde_0191 (quoi, lignes) VALUES ('categorie_non_restituee',
  (SELECT count(*) FROM monstre WHERE categorie_brut IS NOT coalesce(categorie_ecriture,
     upper(substr(categorie, 1, 1)) || substr(replace(categorie, '_', CASE categorie WHEN 'mini_boss' THEN '-' ELSE char(32) END), 2))));
ALTER TABLE monstre DROP COLUMN categorie_brut;

ALTER TABLE monstre_attaque_type ADD COLUMN libelle_ecriture TEXT CHECK (libelle_ecriture IS NULL OR length(libelle_ecriture) > 0);
UPDATE monstre_attaque_type SET libelle_ecriture = CASE WHEN libelle IS NOT type THEN libelle END;
INSERT INTO garde_0191 (quoi, lignes) VALUES ('libelle_non_restitue',
  (SELECT count(*) FROM monstre_attaque_type WHERE libelle IS NOT coalesce(libelle_ecriture, type)));
ALTER TABLE monstre_attaque_type DROP COLUMN libelle;

ALTER TABLE creature_attaque ADD COLUMN type_ecriture TEXT CHECK (type_ecriture IS NULL OR length(type_ecriture) > 0);
UPDATE creature_attaque SET type_ecriture = CASE WHEN type_brut IS NOT
  (SELECT 'de' || char(32) || group_concat(t.type, char(47)) FROM (SELECT type FROM creature_attaque_type WHERE attaque_id = creature_attaque.id ORDER BY rang) t) THEN type_brut END;
INSERT INTO garde_0191 (quoi, lignes) VALUES ('type_d_attaque_non_restitue',
  (SELECT count(*) FROM creature_attaque a WHERE a.type_brut IS NOT coalesce(a.type_ecriture,
     (SELECT 'de' || char(32) || group_concat(t.type, char(47)) FROM (SELECT type FROM creature_attaque_type WHERE attaque_id = a.id ORDER BY rang) t))));
ALTER TABLE creature_attaque DROP COLUMN type_brut;
