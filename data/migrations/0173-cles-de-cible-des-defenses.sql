-- 0173 : la clé de `monstre_defense.cible_cle` (chantier 10 de la correction de la base, relecture du 2026-12-14, constat D6 ; décision R406). Structure seule : aucune valeur de texte
-- n'est écrite ; aucun état nouveau (R406, réponse du 2026-12-19 : Maladie et Contrôle mental sont des cibles génériques). La garde arrête la migration, sans rien écrire,
-- si une clé n'a pas sa cible.
-- 1. `type_degats` s'ouvre à `acide` (R406 : « nouveau type de dégâts Acide », sans magie liée ni mot-clé). Le CHECK de la liste des id fait refaire la table (copie, retrait de
--    l'ancienne, renommage, index) ; la ligne `acide` est un code, comme les autres.
-- 2. `cible_defense_generique` : la petite liste fermée des cibles ni état ni dégât (R406) : magie, arme-physique, toutes-les-alterations-detats, maladie, controle-mentale. Pas de libellé : l'écriture de la
--    source est le texte `cible` de la défense (comme `type_degats`, qui n'a pas de libellé).
-- 3. `monstre_defense.cible_cle` est une clé recalculée de `cible` (lib/monstre-champs.mjs#cleDeCible) : les 5 écritures que R406 range sur un état ou un type de dégâts qui
--    s'écrit autrement prennent la clé de leur destination (petrification -> petrifie, enragee -> enrage, paralysie-paralysie -> paralysie, temps-espace -> espace-temps,
--    son -> sonore) ; `maladie`, `controle-mentale`, `acide`, `magie`, `arme-physique` et `toutes-les-alterations-detats` gardent leur clé. Le texte `cible` ne change pas.
-- 4. La clé ne peut pas être une clé étrangère (SQLite n'en a pas vers une union de trois tables) : c'est un arc exclusif gardé par des déclencheurs, comme `materiau_armure.type`
--    (0151). Une `cible_cle` est un id de `type_degats`, le slug d'une altération d'état (`etat.id` = `guide/liste-des-alterations-d-etat#etat:<slug>`) ou un id de
--    `cible_defense_generique`, et un état, un type de dégâts ou une cible générique cité par une défense ne se retire pas. La garde arrête la migration si une ligne existante
--    ne respecte pas l'arc après la réécriture (0 écart exigé).

CREATE TEMP TABLE garde_0173 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

-- 1. type_degats
CREATE TABLE type_degats__0173 (
  id          TEXT    NOT NULL PRIMARY KEY CHECK (id IN ('taille', 'estoc', 'frappe', 'physique', 'sonore', 'feu', 'eau', 'glace',
                                                         'foudre', 'lumiere', 'arcane', 'sang', 'terre', 'ombre', 'corruption',
                                                         'espace-temps', 'vide', 'vent', 'necromancie', 'acide')),
  mot_cle_id  INTEGER REFERENCES mot_cle(id),
  magie_id    TEXT    REFERENCES magie(id),
  CHECK (magie_id IS (CASE id
    WHEN 'feu'          THEN 'magies/magie-du-feu'
    WHEN 'eau'          THEN 'magies/magie-de-leau'
    WHEN 'glace'        THEN 'magies/magie-de-la-glace'
    WHEN 'foudre'       THEN 'magies/magie-de-la-foudre'
    WHEN 'lumiere'      THEN 'magies/magie-de-la-lumiere'
    WHEN 'arcane'       THEN 'magies/magie-de-larcane'
    WHEN 'sang'         THEN 'magies/magie-du-sang'
    WHEN 'terre'        THEN 'magies/magie-de-la-terre'
    WHEN 'ombre'        THEN 'magies/magie-de-lombre'
    WHEN 'corruption'   THEN 'magies/magie-de-la-corruption'
    WHEN 'espace-temps' THEN 'magies/magie-de-lespace-temps'
    WHEN 'vide'         THEN 'magies/magie-du-vide'
    WHEN 'vent'         THEN 'magies/magie-du-vent'
    WHEN 'necromancie'  THEN 'magies/magie-de-la-necromancie'
  END)),
  CHECK (magie_id IS NULL OR mot_cle_id IS NULL)
) STRICT;

INSERT INTO type_degats__0173 (id, mot_cle_id, magie_id) SELECT id, mot_cle_id, magie_id FROM type_degats;
INSERT INTO type_degats__0173 (id) VALUES ('acide');

INSERT INTO garde_0173 (quoi, lignes, attendu)
  VALUES ('type_degats_recopie', (SELECT count(*) FROM type_degats__0173), (SELECT count(*) + 1 FROM type_degats));

DROP TABLE type_degats;

ALTER TABLE type_degats__0173 RENAME TO type_degats;

CREATE INDEX type_degats_magie_fk ON type_degats (magie_id) WHERE magie_id IS NOT NULL;

CREATE INDEX type_degats_mot_cle_fk ON type_degats (mot_cle_id) WHERE mot_cle_id IS NOT NULL;

-- 2. cible_defense_generique
CREATE TABLE cible_defense_generique (
  id TEXT NOT NULL PRIMARY KEY CHECK (id IN ('magie', 'arme-physique', 'toutes-les-alterations-detats', 'maladie', 'controle-mentale'))
) STRICT, WITHOUT ROWID;

INSERT INTO cible_defense_generique (id) VALUES ('magie');
INSERT INTO cible_defense_generique (id) VALUES ('arme-physique');
INSERT INTO cible_defense_generique (id) VALUES ('toutes-les-alterations-detats');
INSERT INTO cible_defense_generique (id) VALUES ('maladie');
INSERT INTO cible_defense_generique (id) VALUES ('controle-mentale');

-- 3. les clés recalculées
UPDATE monstre_defense SET cible_cle = CASE cible_cle
    WHEN 'petrification'        THEN 'petrifie'
    WHEN 'enragee'              THEN 'enrage'
    WHEN 'paralysie-paralysie'  THEN 'paralysie'
    WHEN 'temps-espace'         THEN 'espace-temps'
    WHEN 'son'                  THEN 'sonore'
  END
  WHERE cible_cle IN ('petrification', 'enragee', 'paralysie-paralysie', 'temps-espace', 'son');

-- 4. la garde de l'arc : aucune clé sans sa cible (0 écart), avant que les déclencheurs ne la gardent
INSERT INTO garde_0173 (quoi, lignes)
  VALUES ('monstre_defense_cible_cle_sans_cible',
          (SELECT count(*) FROM monstre_defense d
            WHERE NOT EXISTS (SELECT 1 FROM type_degats t WHERE t.id = d.cible_cle)
              AND NOT EXISTS (SELECT 1 FROM etat e WHERE e.id = 'guide/liste-des-alterations-d-etat' || char(35) || 'etat' || char(58) || d.cible_cle)
              AND NOT EXISTS (SELECT 1 FROM cible_defense_generique g WHERE g.id = d.cible_cle)));

CREATE TRIGGER monstre_defense_cible_ajout BEFORE INSERT ON monstre_defense
WHEN NOT EXISTS (SELECT 1 FROM type_degats t WHERE t.id = NEW.cible_cle)
 AND NOT EXISTS (SELECT 1 FROM etat e WHERE e.id = 'guide/liste-des-alterations-d-etat' || char(35) || 'etat' || char(58) || NEW.cible_cle)
 AND NOT EXISTS (SELECT 1 FROM cible_defense_generique g WHERE g.id = NEW.cible_cle)
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;

CREATE TRIGGER monstre_defense_cible_maj BEFORE UPDATE OF cible_cle ON monstre_defense
WHEN NOT EXISTS (SELECT 1 FROM type_degats t WHERE t.id = NEW.cible_cle)
 AND NOT EXISTS (SELECT 1 FROM etat e WHERE e.id = 'guide/liste-des-alterations-d-etat' || char(35) || 'etat' || char(58) || NEW.cible_cle)
 AND NOT EXISTS (SELECT 1 FROM cible_defense_generique g WHERE g.id = NEW.cible_cle)
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;

CREATE TRIGGER etat_cible_de_defense_retrait BEFORE DELETE ON etat
WHEN EXISTS (SELECT 1 FROM monstre_defense d WHERE d.cible_cle = substr(OLD.id, instr(OLD.id, char(58)) + 1))
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;

CREATE TRIGGER type_degats_cible_de_defense_retrait BEFORE DELETE ON type_degats
WHEN EXISTS (SELECT 1 FROM monstre_defense d WHERE d.cible_cle = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;

CREATE TRIGGER cible_defense_generique_de_defense_retrait BEFORE DELETE ON cible_defense_generique
WHEN EXISTS (SELECT 1 FROM monstre_defense d WHERE d.cible_cle = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;

DROP TABLE garde_0173;
