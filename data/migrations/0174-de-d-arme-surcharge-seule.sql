-- 0174 : le dé d'une arme n'est écrit qu'une fois (chantier 11 « Équipement », relecture du 2026-12-14, constat E3, partie « dé » ; R366 : une information à un seul endroit).
-- `arme.de` recopiait `arme_type.de` pour toutes les armes dont le dé venait du type (`de_source = 'type'`) ; il ne garde plus que la surcharge (un dé écrit dans l'effet
-- de l'arme) : NULL = le dé du type. Le dé effectif se lit COALESCE(arme.de, arme_type.de) (`v_arme.de`). Retirées : `arme.de_faces`, `arme_type.de_faces` (le nombre de
-- faces se tire de `de` : « D10 » = 10) et `arme.de_source` (implicite : `arme.de IS NOT NULL`). Les portées de `arme` ne bougent pas (E3, autre partie).
-- Structure seule : le dé que chaque lecteur sert est inchangé. La garde arrête la migration, sans rien écrire, au moindre écart : une arme dont le dé « du type » n'est
-- pas celui de son type, une arme sans source de dé qui porterait un dé, une arme dont le dé « de l'effet » égalerait celui du type, un nombre de faces qui ne serait pas
-- celui du dé. Les tables sont refaites (leurs CHECK citaient les colonnes retirées) ; les deux vues qui les lisent se retirent avant et se recréent après.

CREATE TEMP TABLE garde_0174 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

INSERT INTO garde_0174 (quoi, lignes) VALUES ('arme_de_du_type_different',
  (SELECT count(*) FROM arme a JOIN arme_type t ON t.id = a.type_id WHERE a.de_source = 'type' AND a.de IS NOT t.de));
INSERT INTO garde_0174 (quoi, lignes) VALUES ('arme_de_sans_source',
  (SELECT count(*) FROM arme WHERE de_source IS NULL AND de IS NOT NULL));
INSERT INTO garde_0174 (quoi, lignes) VALUES ('arme_sans_de_propre_mais_le_type_en_a_un',
  (SELECT count(*) FROM arme a JOIN arme_type t ON t.id = a.type_id WHERE a.de_source IS NULL AND t.de IS NOT NULL));
INSERT INTO garde_0174 (quoi, lignes) VALUES ('arme_de_de_l_effet_egal_a_celui_du_type',
  (SELECT count(*) FROM arme a JOIN arme_type t ON t.id = a.type_id WHERE a.de_source = 'effet' AND a.de IS t.de));
INSERT INTO garde_0174 (quoi, lignes) VALUES ('arme_faces_differentes',
  (SELECT count(*) FROM arme WHERE de IS NOT NULL AND de_faces IS NOT CAST(substr(de, 2) AS INTEGER)));
INSERT INTO garde_0174 (quoi, lignes) VALUES ('arme_type_faces_differentes',
  (SELECT count(*) FROM arme_type WHERE de IS NOT NULL AND de_faces IS NOT CAST(substr(de, 2) AS INTEGER)));

DROP VIEW v_arme;
DROP VIEW v_page_entite;

CREATE TABLE arme_type__0174 (
  id            TEXT    NOT NULL PRIMARY KEY,         -- slug : 'epee', 'arme-dhast', 'arme-dhast-baton', 'masse-hache', 'baton-de-combat'
  nom           TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),              -- écriture de la fiche : « Épée », « Bâton de Combat », « Arme d'Hast/Baton »
  de            TEXT    CHECK (de IS NULL OR de GLOB 'D[0-9]*'),   -- « D10 » ; NULL pour le Pugilat
  de_regle      TEXT,                                 -- règle du dé quand il n'est pas fixe (Pugilat), recopiée du bandeau
  portee_min    INTEGER NOT NULL CHECK (portee_min >= 0),   -- portée par défaut (« 1-2 » -> 1)
  portee_max    INTEGER NOT NULL CHECK (portee_max >= portee_min),
  portee_brut   TEXT    NOT NULL,                     -- « 1-2 »
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK ((de IS NULL) = (de_regle IS NOT NULL))
) STRICT;

INSERT INTO arme_type__0174 (id, nom, de, de_regle, portee_min, portee_max, portee_brut, origine, source_ref, remarque)
  SELECT id, nom, de, de_regle, portee_min, portee_max, portee_brut, origine, source_ref, remarque FROM arme_type;

CREATE TABLE arme__0174 (
  id               TEXT    NOT NULL PRIMARY KEY,      -- 'ressources/armes#arme:<famille>:<slug du nom>'
  famille_id       TEXT    NOT NULL REFERENCES arme_famille(id),   -- bandeau sous lequel la ligne est écrite
  type_id          TEXT    NOT NULL REFERENCES arme_type(id),      -- 1re ligne de la cellule Catégorie (« Épée »)
  nom              TEXT    NOT NULL CHECK (length(nom) > 0),                  -- cellule Nom sans la mention de mains : « Flamberge »
  nom_cle          TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  nom_brut         TEXT    NOT NULL,                  -- cellule Nom entière : « Flamberge⏎(deux mains) »
  mains            TEXT    CHECK (mains IN ('une', 'deux', 'une_ou_deux')),   -- « (une main) », « (deux mains) », « (une ou deux mains) » ; NULL si non écrit
  categorie_brut   TEXT    NOT NULL,                  -- cellule Catégorie entière : « Épée⏎Arme Lourde »
  competence_brut  TEXT,                              -- 2e ligne de la Catégorie : « Arme Lourde », « Arme Lourde/Légère », « Arc », « Arc / Arme Légère »
  cout_brut        TEXT,                              -- colonne « Coût » / « Coût en plus/moins » : « 10 Ro » ; NULL pour les armes de monstres
  cout_ro          INTEGER CHECK (cout_ro IS NULL OR cout_ro >= 0),   -- N de « N Ro »
  effet            TEXT,                              -- colonne « Effet » entière ; NULL pour les armes de monstres
  description      TEXT,                              -- colonne « Description »
  de               TEXT    CHECK (de IS NULL OR de GLOB 'D[0-9]*'),   -- dé PROPRE de l'arme (surcharge) : « D8 au lieu du D10 » / « tape dans le D6 » de l'effet ; NULL = celui de son type (arme_type.de, Pugilat : aucun) ; le dé effectif se lit COALESCE(arme.de, arme_type.de), v_arme (migration 0174)
  portee_min       INTEGER CHECK (portee_min IS NULL OR portee_min >= 0),   -- portée ÉCRITE dans l'effet (« 1 - 7 portée », « portée 1-2 », « la portée est de 2-3 ») ; NULL = non écrite : voir v_arme
  portee_max       INTEGER,
  bonus_degats     INTEGER,                           -- clause « +N dégâts » / « -N dégâts » ; NULL si absente (la fiche compte 0)
  ignore_ap        INTEGER CHECK (ignore_ap IS NULL OR ignore_ap >= 0),     -- clause « ignore N AP » (« ignore N PA » dans la source) ; NULL si absente ou conditionnelle
  recharge         TEXT    CHECK (recharge IN ('longue', 'tres_longue')),
  solidite_fixee   INTEGER,                           -- « 1 seul cran / point de solidité » -> 1 (les armes ont 2 crans de base, règle générale de l'onglet)
  solidite_delta   INTEGER,                           -- « -1 cran de solidité » / « +1 cran de solidité »
  provenance_mot   TEXT    CHECK (provenance_mot IN ('Origine', 'Facture')),    -- « Origine Majin » / « Facture Fenrir »
  provenance       TEXT,                              -- « Majin », « Temple du Sang », « inconnue »
  depart_possible  INTEGER NOT NULL CHECK (depart_possible IN (0, 1)),   -- 1 : nom sur fond bleu dans la source (« Les armes en bleu sont les armes possible en arme de départ »)
  ordre            INTEGER NOT NULL CHECK (ordre >= 1),   -- rang dans le bandeau
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (famille_id, nom_cle),
  CHECK ((portee_min IS NULL) = (portee_max IS NULL)),
  CHECK (portee_max IS NULL OR portee_max >= portee_min),
  CHECK ((provenance_mot IS NULL) = (provenance IS NULL))
) STRICT;

INSERT INTO arme__0174 (id, famille_id, type_id, nom, nom_cle, nom_brut, mains, categorie_brut, competence_brut, cout_brut, cout_ro, effet, description, de, portee_min, portee_max, bonus_degats, ignore_ap, recharge, solidite_fixee, solidite_delta, provenance_mot, provenance, depart_possible, ordre, origine, source_ref, remarque)
  SELECT id, famille_id, type_id, nom, nom_cle, nom_brut, mains, categorie_brut, competence_brut, cout_brut, cout_ro, effet, description, CASE WHEN de_source = 'type' THEN NULL ELSE de END, portee_min, portee_max, bonus_degats, ignore_ap, recharge, solidite_fixee, solidite_delta, provenance_mot, provenance, depart_possible, ordre, origine, source_ref, remarque FROM arme;

DROP TABLE arme;
DROP TABLE arme_type;
ALTER TABLE arme_type__0174 RENAME TO arme_type;
ALTER TABLE arme__0174 RENAME TO arme;

CREATE INDEX arme_type_bonus ON arme (type_id, bonus_degats);

CREATE INDEX arme_famille_ordre ON arme (famille_id, ordre);

CREATE VIEW v_arme AS
  SELECT a.id, a.nom, f.nom AS famille, t.nom AS type, a.competence_brut, a.mains, a.cout_ro,
         COALESCE(a.de, t.de) AS de, COALESCE(a.bonus_degats, 0) AS bonus_degats_ou_0,
         a.bonus_degats,
         COALESCE(a.portee_min, t.portee_min) AS portee_min_effective,
         COALESCE(a.portee_max, t.portee_max) AS portee_max_effective,
         CASE WHEN a.portee_min IS NULL THEN 'type' ELSE 'effet' END AS portee_source,
         CASE WHEN COALESCE(a.solidite_fixee, k.valeur + COALESCE(a.solidite_delta, 0)) < 1 THEN 1
              ELSE COALESCE(a.solidite_fixee, k.valeur + COALESCE(a.solidite_delta, 0)) END AS solidite_sans_composition,
         a.ignore_ap, a.recharge, a.provenance, a.depart_possible, a.effet
  FROM arme a
  JOIN arme_famille f ON f.id = a.famille_id
  JOIN arme_type t ON t.id = a.type_id
  CROSS JOIN (SELECT valeur FROM constante_equipement WHERE id = 'arme.solidite_base') k;

CREATE VIEW v_page_entite (entite_table, entite_id, page_id, principale) AS
SELECT * FROM (
    SELECT 'capacite' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM capacite
    UNION ALL
    SELECT 'classe' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM classe
    UNION ALL
    SELECT 'creature' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM creature
    UNION ALL
    SELECT 'invocation' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM invocation
    UNION ALL
    SELECT 'magie' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM magie
    UNION ALL
    SELECT 'metier' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM metier
    UNION ALL
    SELECT 'race' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM race
    UNION ALL
    SELECT 'maladie', m.id, m.page_id, NOT EXISTS (SELECT 1 FROM maladie AS autre WHERE autre.page_id = m.page_id AND autre.id <> m.id) FROM maladie AS m
    UNION ALL
    SELECT 'sort', id, magie_id, 0 FROM sort
    UNION ALL
    SELECT 'specialite', id, classe_id, 0 FROM specialite
    UNION ALL
    SELECT 'ethnie', id, race_id, 0 FROM ethnie
    UNION ALL
    SELECT 'race_don', id, race_id, 0 FROM race_don
    UNION ALL
    SELECT 'creature_attaque', id, creature_id, 0 FROM creature_attaque
    UNION ALL
    SELECT 'creature_capacite', id, creature_id, 0 FROM creature_capacite
    UNION ALL
    SELECT 'invocation_bloc', id, invocation_id, 0 FROM invocation_bloc
    UNION ALL
    SELECT 'invocation_capacite_commune', id, invocation_id, 0 FROM invocation_capacite_commune
    UNION ALL
    SELECT 'magie_specialisation', id, magie_id, 0 FROM magie_specialisation
    UNION ALL
    SELECT 'amelioration_equipement', id, (SELECT page_id FROM amelioration_cible WHERE id = amelioration_equipement.cible), 0 FROM amelioration_equipement
    UNION ALL
    SELECT 'ressource', id, page_id, 0 FROM ressource
    UNION ALL
    SELECT 'recette', id, page_id, 0 FROM recette
    UNION ALL
    SELECT 'constante_equipement', id, page_id, 0 FROM constante_equipement
    UNION ALL
    SELECT 'mode_texte', id, page_id, 0 FROM mode_texte
    UNION ALL
    SELECT 'accessoire_effet', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_effet'), 0 FROM accessoire_effet
    UNION ALL
    SELECT 'accessoire_emplacement', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_emplacement'), 0 FROM accessoire_emplacement
    UNION ALL
    SELECT 'accessoire_propriete', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_propriete'), 0 FROM accessoire_propriete
    UNION ALL
    SELECT 'affinite', id, (SELECT page_id FROM page_table WHERE entite_table = 'affinite'), 0 FROM affinite
    UNION ALL
    SELECT 'arme', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme'), 0 FROM arme
    UNION ALL
    SELECT 'arme_elementaire', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_elementaire'), 0 FROM arme_elementaire
    UNION ALL
    SELECT 'arme_famille', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_famille'), 0 FROM arme_famille
    UNION ALL
    SELECT 'arme_type', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_type'), 0 FROM arme_type
    UNION ALL
    SELECT 'armure', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure'), 0 FROM armure
    UNION ALL
    SELECT 'armure_elementaire', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure_elementaire'), 0 FROM armure_elementaire
    UNION ALL
    SELECT 'armure_emplacement', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure_emplacement'), 0 FROM armure_emplacement
    UNION ALL
    SELECT 'batiment', id, (SELECT page_id FROM page_table WHERE entite_table = 'batiment'), 0 FROM batiment
    UNION ALL
    SELECT 'baton_magique', id, (SELECT page_id FROM page_table WHERE entite_table = 'baton_magique'), 0 FROM baton_magique
    UNION ALL
    SELECT 'bouclier', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier'), 0 FROM bouclier
    UNION ALL
    SELECT 'bouclier_classe', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier_classe'), 0 FROM bouclier_classe
    UNION ALL
    SELECT 'bouclier_poids', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier_poids'), 0 FROM bouclier_poids
    UNION ALL
    SELECT 'caracteristique', id, (SELECT page_id FROM page_table WHERE entite_table = 'caracteristique'), 0 FROM caracteristique
    UNION ALL
    SELECT 'classe_annexe_entree', id, (SELECT page_id FROM page_table WHERE entite_table = 'classe_annexe_entree'), 0 FROM classe_annexe_entree
    UNION ALL
    SELECT 'competence', id, (SELECT page_id FROM page_table WHERE entite_table = 'competence'), 0 FROM competence
    UNION ALL
    SELECT 'echelle_relation', id, (SELECT page_id FROM page_table WHERE entite_table = 'echelle_relation'), 0 FROM echelle_relation
    UNION ALL
    SELECT 'etat', id, (SELECT page_id FROM page_table WHERE entite_table = 'etat'), 0 FROM etat
    UNION ALL
    SELECT 'familier', id, (SELECT page_id FROM page_table WHERE entite_table = 'familier'), 0 FROM familier
    UNION ALL
    SELECT 'fiole_verre', id, (SELECT page_id FROM page_table WHERE entite_table = 'fiole_verre'), 0 FROM fiole_verre
    UNION ALL
    SELECT 'machine_guerre', id, (SELECT page_id FROM page_table WHERE entite_table = 'machine_guerre'), 0 FROM machine_guerre
    UNION ALL
    SELECT 'meteo', id, (SELECT page_id FROM page_table WHERE entite_table = 'meteo'), 0 FROM meteo
    UNION ALL
    SELECT 'mode_super_objet', id, (SELECT page_id FROM page_table WHERE entite_table = 'mode_super_objet'), 0 FROM mode_super_objet
    UNION ALL
    SELECT 'monnaie', id, (SELECT page_id FROM page_table WHERE entite_table = 'monnaie'), 0 FROM monnaie
    UNION ALL
    SELECT 'niveau_alchimie', id, (SELECT page_id FROM page_table WHERE entite_table = 'niveau_alchimie'), 0 FROM niveau_alchimie
    UNION ALL
    SELECT 'objet_depart', id, (SELECT page_id FROM page_table WHERE entite_table = 'objet_depart'), 0 FROM objet_depart
    UNION ALL
    SELECT 'peuple', id, (SELECT page_id FROM page_table WHERE entite_table = 'peuple'), 0 FROM peuple
    UNION ALL
    SELECT 'posture', id, (SELECT page_id FROM page_table WHERE entite_table = 'posture'), 0 FROM posture
    UNION ALL
    SELECT 'type_don', id, (SELECT page_id FROM page_table WHERE entite_table = 'type_don'), 0 FROM type_don
) WHERE page_id IS NOT NULL;
