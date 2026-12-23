-- 0167 : une valeur par fait, dans les parts de maîtrise d'arme (chantier 9, PR 3 ; relecture du 2026-12-14, constat C4). Structure seule : aucune valeur
-- nouvelle, aucune fiche perdue ; ce que la migration retire se recalcule à l'identique (vues ci-dessous).
--
-- 1. maitrise_arme_part : clé `id` entier ; `source_id`, qui redisait ses parents (coalesce(capacite_id, classe_id || '#maitrise-arme:' || classe_rang)), est retiré.
--    Les ids se donnent dans l'ordre de l'ancienne clé (source_id, rang).
-- 2. maitrise_arme_part_famille (une ligne par famille proposée, 19 jeux de familles distincts) est remplacée par la vue v_maitrise_arme_part_famille : la
--    part garde la règle (`choix_base` : toutes, contact, distance ou liste ; `choix_sauf_arme_famille_id`). Pour chaque part, la règle est celle de plus petite
--    base dont les familles stockées sont exactement la base moins au plus une ; sinon `liste` (maitrise_arme_part_liste), si bien que toute ligne se recalcule
--    à l'identique, quelle que soit la base.
-- 3. personnage_maitrise_choix : la source (texte '<classe_id>#maitrise-arme:<rang>' ou id du don) devient deux colonnes typées (capacite_id, ou classe_id +
--    classe_rang). Les fiches enregistrées sont converties ici, ligne à ligne ; une source qui ne se lit pas comme une ligne de classe est un don, jamais écartée.
--    La source ne passe pas par l'id de la part : la ligne de classe est refaite (cascade) à chaque modification du texte de la classe, l'id changerait.
-- 4. Les vues qui lisaient ces tables sont recréées (v_personnage_maitrise_part garde `source_id`, calculé, et gagne `part_id`).

DROP VIEW v_personnage_controle;
DROP VIEW v_personnage_maitrise_arme;
DROP VIEW v_personnage_maitrise_part;

-- La règle de chaque part à choisir, d'après les familles stockées : la plus petite base (contact, distance, toutes) qui contient toutes les options et n'en
-- laisse qu'une au plus de côté (le « sauf »), sinon la liste écrite.
CREATE TEMP TABLE regle_part AS
SELECT m.source_id, m.rang,
       (SELECT count(*) FROM maitrise_arme_part_famille o WHERE o.source_id = m.source_id AND o.rang = m.rang) AS n,
       (SELECT count(*) FROM maitrise_arme_part_famille o JOIN arme_famille f ON f.id = o.arme_famille_id
         WHERE o.source_id = m.source_id AND o.rang = m.rang AND f.categorie IS 'contact') AS n_contact,
       (SELECT count(*) FROM maitrise_arme_part_famille o JOIN arme_famille f ON f.id = o.arme_famille_id
         WHERE o.source_id = m.source_id AND o.rang = m.rang AND f.categorie IS 'distance') AS n_distance,
       (SELECT count(*) FROM maitrise_arme_part_famille o JOIN arme_famille f ON f.id = o.arme_famille_id
         WHERE o.source_id = m.source_id AND o.rang = m.rang AND f.maitrisable = 1) AS n_maitrisable
FROM maitrise_arme_part m
WHERE m.genre = 'choix';

CREATE TEMP TABLE base_part AS
SELECT r.source_id, r.rang,
       CASE WHEN r.n > 0 AND r.n = r.n_contact AND (SELECT count(*) FROM arme_famille WHERE categorie IS 'contact' AND maitrisable = 1) - r.n <= 1 THEN 'contact'
            WHEN r.n > 0 AND r.n = r.n_distance AND (SELECT count(*) FROM arme_famille WHERE categorie IS 'distance' AND maitrisable = 1) - r.n <= 1 THEN 'distance'
            WHEN r.n > 0 AND r.n = r.n_maitrisable AND (SELECT count(*) FROM arme_famille WHERE maitrisable = 1) - r.n <= 1 THEN 'toutes'
            ELSE 'liste' END AS base
FROM regle_part r;

-- 1. Parts
CREATE TABLE maitrise_arme_part_neuve (
  id              INTEGER PRIMARY KEY,                              -- clé de la part (migration 0167) ; la source d'une fiche n'en dépend pas (voir personnage_maitrise_choix)
  rang            INTEGER NOT NULL CHECK (rang >= 1),               -- rang de la part dans le texte de la source
  capacite_id     TEXT    REFERENCES capacite(id) ON DELETE CASCADE,   -- la source est un don ; NULL pour une ligne de classe
  classe_id       TEXT,                                             -- la source est une ligne de classe_maitrise_arme (classe_id, classe_rang) ; NULL pour un don
  classe_rang     INTEGER,
  genre           TEXT    NOT NULL CHECK (genre IN ('imposee', 'choix', 'suit')),
  points          INTEGER NOT NULL CHECK (points <> 0),             -- points de la part, signés (le −1 de l'Épéiste, R151) ; toujours > 0 pour une part à choisir
  arme_famille_id TEXT    REFERENCES arme_famille(id),              -- la famille imposée ('imposee' seulement ; jamais ARME DE MONSTRES, R45 : test)
  limite_famille  INTEGER CHECK (limite_famille >= 1),              -- 'choix' : au plus N points de la part sur une même famille, quand la source l'écrit (R150)
  -- Colonne ajoutée par la migration 0140 (décision R346 (6)) : la famille que la part 'suit' laisse intacte, lue par lib/maitrise-arme.mjs (`sauf` d'une part
  -- 'suit') ; NULL = la part s'applique à toute famille choisie. Jamais sur une part 'imposee' ou 'choix' ; jamais ARME DE MONSTRES (R45 : test).
  sauf_arme_famille_id TEXT REFERENCES arme_famille(id) CHECK (sauf_arme_famille_id IS NULL OR genre = 'suit'),
  -- Les familles proposées à chaque point d'une part 'choix' (R148 à R151, migration 0167 ; avant, une ligne par famille dans maitrise_arme_part_famille) : la
  -- base que la source écrit, `toutes` (toutes les familles maîtrisables), `contact` ou `distance` (la catégorie de la ligne : « contact », « à distance » ;
  -- « corps à corps » = contact : R127, R151 ; arme_famille.categorie), ou `liste` (la liste écrite, « entre Masse, Pugilat, Bâton combat » : maitrise_arme_part_liste) ;
  -- moins la famille de son « sauf » (R138). NULL pour une part qui n'est pas à choisir.
  choix_base      TEXT    CHECK (choix_base IN ('toutes', 'contact', 'distance', 'liste')),
  choix_sauf_arme_famille_id TEXT REFERENCES arme_famille(id),      -- 'choix' : la famille retirée de la base (« (sauf épée) », R138) ; jamais avec `liste`
  FOREIGN KEY (classe_id, classe_rang) REFERENCES classe_maitrise_arme (classe_id, rang) ON DELETE CASCADE,
  CHECK ((capacite_id IS NULL) <> (classe_id IS NULL)),             -- un don ou une ligne de classe, jamais les deux ni aucun
  CHECK ((classe_id IS NULL) = (classe_rang IS NULL)),
  CHECK ((genre = 'imposee') = (arme_famille_id IS NOT NULL)),
  CHECK (genre = 'choix' OR limite_famille IS NULL),
  CHECK (genre <> 'choix' OR points > 0),
  CHECK (genre <> 'suit' OR capacite_id IS NOT NULL),               -- seul un don suit la maîtrise au choix de sa classe
  CHECK ((genre = 'choix') = (choix_base IS NOT NULL)),
  CHECK (choix_sauf_arme_famille_id IS NULL OR (genre = 'choix' AND choix_base <> 'liste'))
) STRICT;

INSERT INTO maitrise_arme_part_neuve (rang, capacite_id, classe_id, classe_rang, genre, points, arme_famille_id, limite_famille, sauf_arme_famille_id, choix_base, choix_sauf_arme_famille_id)
SELECT m.rang, m.capacite_id, m.classe_id, m.classe_rang, m.genre, m.points, m.arme_famille_id, m.limite_famille, m.sauf_arme_famille_id, b.base,
       (SELECT f.id FROM arme_famille f
         WHERE b.base IN ('toutes', 'contact', 'distance') AND f.maitrisable = 1 AND (b.base = 'toutes' OR f.categorie IS b.base)
           AND NOT EXISTS (SELECT 1 FROM maitrise_arme_part_famille o WHERE o.source_id = m.source_id AND o.rang = m.rang AND o.arme_famille_id = f.id))
FROM maitrise_arme_part m
LEFT JOIN base_part b ON b.source_id = m.source_id AND b.rang = m.rang
ORDER BY m.source_id, m.rang;

-- Correspondance ancienne clé -> nouvel id (le temps de la migration)
CREATE TEMP TABLE correspondance_part AS
SELECT m.source_id, m.rang, n.id AS part_id
FROM maitrise_arme_part m
JOIN maitrise_arme_part_neuve n ON n.rang = m.rang
  AND ((m.capacite_id IS NOT NULL AND n.capacite_id = m.capacite_id) OR (m.classe_id IS NOT NULL AND n.classe_id = m.classe_id AND n.classe_rang = m.classe_rang));

-- Les listes écrites : les familles stockées des parts de base `liste`
CREATE TEMP TABLE liste_part AS
SELECT c.part_id, o.arme_famille_id
FROM maitrise_arme_part_famille o
JOIN base_part b ON b.source_id = o.source_id AND b.rang = o.rang AND b.base = 'liste'
JOIN correspondance_part c ON c.source_id = o.source_id AND c.rang = o.rang;

-- 3. Fiches : la source en colonnes typées
CREATE TABLE personnage_maitrise_choix_neuve (
  id              INTEGER PRIMARY KEY,                           -- clé de substitution : l'identité d'un choix est son index unique (don ou ligne de classe)
  personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  capacite_id     TEXT    CHECK (capacite_id IS NULL OR length(capacite_id) > 0),   -- la source est un don (capacite.id, sans clé étrangère) ; NULL pour une ligne de classe
  classe_id       TEXT    CHECK (classe_id IS NULL OR length(classe_id) > 0),       -- la source est une ligne de classe (classe_maitrise_arme (classe_id, classe_rang), sans clé étrangère)
  classe_rang     INTEGER CHECK (classe_rang >= 1),
  rang            INTEGER NOT NULL CHECK (rang >= 1),            -- le numéro du point dans la part à choisir de la source (de 1 à ses points)
  arme_famille_id TEXT    NOT NULL REFERENCES arme_famille(id),  -- la famille choisie pour ce point
  CHECK ((capacite_id IS NULL) <> (classe_id IS NULL)),          -- un don ou une ligne de classe, jamais les deux ni aucun
  CHECK ((classe_id IS NULL) = (classe_rang IS NULL))
) STRICT;

INSERT INTO personnage_maitrise_choix_neuve (personnage_id, capacite_id, classe_id, classe_rang, rang, arme_famille_id)
SELECT personnage_id,
       CASE WHEN instr(source, char(35) || 'maitrise-arme' || char(58)) = 0 THEN source END,
       CASE WHEN instr(source, char(35) || 'maitrise-arme' || char(58)) > 0 THEN substr(source, 1, instr(source, char(35) || 'maitrise-arme' || char(58)) - 1) END,
       CASE WHEN instr(source, char(35) || 'maitrise-arme' || char(58)) > 0 THEN CAST(substr(source, instr(source, char(35) || 'maitrise-arme' || char(58)) + 15) AS INTEGER) END,
       rang, arme_famille_id
FROM personnage_maitrise_choix;

DROP TABLE maitrise_arme_part_famille;
DROP TABLE personnage_maitrise_choix;
DROP TABLE maitrise_arme_part;
ALTER TABLE maitrise_arme_part_neuve RENAME TO maitrise_arme_part;
ALTER TABLE personnage_maitrise_choix_neuve RENAME TO personnage_maitrise_choix;

CREATE TABLE maitrise_arme_part_liste (
  part_id         INTEGER NOT NULL REFERENCES maitrise_arme_part(id) ON DELETE CASCADE,
  arme_famille_id TEXT    NOT NULL REFERENCES arme_famille(id),
  PRIMARY KEY (part_id, arme_famille_id)
) STRICT, WITHOUT ROWID;

INSERT INTO maitrise_arme_part_liste (part_id, arme_famille_id) SELECT part_id, arme_famille_id FROM liste_part;

DROP TABLE liste_part;
DROP TABLE correspondance_part;
DROP TABLE base_part;
DROP TABLE regle_part;

CREATE UNIQUE INDEX maitrise_arme_part_capacite ON maitrise_arme_part (capacite_id, rang) WHERE capacite_id IS NOT NULL;

CREATE UNIQUE INDEX maitrise_arme_part_classe ON maitrise_arme_part (classe_id, classe_rang, rang) WHERE classe_id IS NOT NULL;

CREATE INDEX maitrise_arme_part_arme_famille ON maitrise_arme_part (arme_famille_id) WHERE arme_famille_id IS NOT NULL;

CREATE INDEX maitrise_arme_part_sauf_famille_fk ON maitrise_arme_part (sauf_arme_famille_id) WHERE sauf_arme_famille_id IS NOT NULL;

CREATE INDEX maitrise_arme_part_choix_sauf_fk ON maitrise_arme_part (choix_sauf_arme_famille_id) WHERE choix_sauf_arme_famille_id IS NOT NULL;

CREATE INDEX maitrise_arme_part_liste_arme ON maitrise_arme_part_liste (arme_famille_id);

CREATE UNIQUE INDEX personnage_maitrise_choix_don ON personnage_maitrise_choix (personnage_id, capacite_id, rang) WHERE capacite_id IS NOT NULL;

CREATE UNIQUE INDEX personnage_maitrise_choix_classe ON personnage_maitrise_choix (personnage_id, classe_id, classe_rang, rang) WHERE classe_id IS NOT NULL;

CREATE INDEX personnage_maitrise_choix_personnage ON personnage_maitrise_choix (personnage_id);

CREATE VIEW v_maitrise_arme_part_famille (part_id, arme_famille_id) AS
  SELECT m.id, f.id
  FROM maitrise_arme_part m
  JOIN arme_famille f
  WHERE m.genre = 'choix'
    AND CASE WHEN m.choix_base = 'liste'
             THEN EXISTS (SELECT 1 FROM maitrise_arme_part_liste l WHERE l.part_id = m.id AND l.arme_famille_id = f.id)
             ELSE f.maitrisable = 1 AND (m.choix_base = 'toutes' OR f.categorie = m.choix_base) AND f.id IS NOT m.choix_sauf_arme_famille_id
        END;

CREATE VIEW v_personnage_maitrise_choix (personnage_id, source, rang, arme_famille_id) AS
  SELECT personnage_id, coalesce(capacite_id, classe_id || '#maitrise-arme:' || classe_rang), rang, arme_famille_id
  FROM personnage_maitrise_choix;

CREATE VIEW v_personnage_maitrise_part AS
  SELECT pc.personnage_id, coalesce(m.capacite_id, m.classe_id || '#maitrise-arme:' || m.classe_rang) AS source_id, m.rang, pc.rang AS classe_rang, pc.classe_id, m.capacite_id, m.genre, m.points, m.arme_famille_id, m.limite_famille, m.sauf_arme_famille_id, m.id AS part_id
  FROM personnage_classe pc
  JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  JOIN maitrise_arme_part m ON m.classe_id = pc.classe_id
  WHERE CASE pc.rang WHEN 1 THEN n.niveau_classe_1 ELSE n.niveau_classe_2 END >= 1
  UNION ALL
  SELECT d.personnage_id, m.capacite_id, m.rang, d.classe_rang, d.classe_id, m.capacite_id, m.genre, m.points, m.arme_famille_id, m.limite_famille, m.sauf_arme_famille_id, m.id
  FROM v_personnage_don_acquis d
  JOIN maitrise_arme_part m ON m.capacite_id = d.capacite_id;

CREATE VIEW v_personnage_maitrise_arme AS
  WITH choisis AS (
    SELECT a.personnage_id, a.source_id, ch.rang, ch.arme_famille_id
    FROM v_personnage_maitrise_part a
    JOIN v_personnage_maitrise_choix ch ON ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points
    JOIN v_maitrise_arme_part_famille o ON o.part_id = a.part_id AND o.arme_famille_id = ch.arme_famille_id
    WHERE a.genre = 'choix'
  ),
  apports AS (
    SELECT a.personnage_id, a.arme_famille_id, a.points
    FROM v_personnage_maitrise_part a
    WHERE a.genre = 'imposee'
    UNION ALL
    SELECT c.personnage_id, c.arme_famille_id, 1
    FROM choisis c
    UNION ALL
    SELECT a.personnage_id, c.arme_famille_id, a.points
    FROM v_personnage_maitrise_part a
    JOIN classe_maitrise_arme l ON l.classe_id = a.classe_id AND l.forme = 'au_choix'
    JOIN choisis c ON c.personnage_id = a.personnage_id AND c.source_id = l.classe_id || '#maitrise-arme:' || l.rang AND c.rang = 1
    WHERE a.genre = 'suit' AND a.sauf_arme_famille_id IS NOT c.arme_famille_id
    UNION ALL
    SELECT pa.personnage_id, pa.arme_famille_id, CASE WHEN pa.maudit = 1 THEN -e.valeur ELSE e.valeur END
    FROM personnage_accessoire pa
    JOIN accessoire_effet_cible e ON e.effet_id = pa.accessoire_effet_id AND e.cible = 'maitrise_arme'
    JOIN arme_famille f ON f.id = pa.arme_famille_id AND f.maitrisable = 1
  ),
  sommes AS (
    SELECT personnage_id, arme_famille_id, CASE WHEN SUM(points) > 0 THEN SUM(points) ELSE 0 END AS points
    FROM apports
    GROUP BY personnage_id, arme_famille_id
  ),
  bornes AS (
    SELECT (SELECT r.valeur FROM regle_constante r WHERE r.id = 'maitrise_arme.des_sans_maitrise') AS sans,
           (SELECT r.valeur FROM regle_constante r WHERE r.id = 'maitrise_arme.des_max')
             - (SELECT r.valeur FROM regle_constante r WHERE r.id = 'maitrise_arme.des_sans_maitrise') AS plafond
  )
  SELECT s.personnage_id, s.arme_famille_id, s.points,
         CASE WHEN s.points > b.plafond THEN b.plafond ELSE s.points END AS points_comptes,
         b.sans + CASE WHEN s.points > b.plafond THEN b.plafond ELSE s.points END AS des
  FROM sommes s CROSS JOIN bornes b;

CREATE VIEW v_personnage_controle AS
  -- Race : classe accessible (matrice « Accessibilité de Classe », décision R8)
  SELECT pc.personnage_id, 'classe_inaccessible' AS regle, pc.classe_id AS detail
  FROM personnage_classe pc JOIN personnage p ON p.id = pc.personnage_id
  WHERE p.race_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM race_classe rc WHERE rc.race_id = p.race_id AND rc.classe_id = pc.classe_id AND rc.accessible = 1)
  UNION ALL
  -- Race et magie innée : toute fiche en a une (jusqu'à la migration 0038, une contrainte de la table pour toute fiche hors brouillon)
  SELECT p.id, 'race_manquante', NULL
  FROM personnage p
  WHERE p.race_id IS NULL
  UNION ALL
  SELECT p.id, 'magie_innee_manquante', NULL
  FROM personnage p
  WHERE p.magie_innee_id IS NULL
  UNION ALL
  -- Classe réservée à une magie innée, qui ne l'impose plus (classe.magie_innee_id ; l'Archimage et le Potentiel Illimité, décisions R23 et R238 (5))
  SELECT pc.personnage_id, 'classe_reservee', pc.classe_id
  FROM personnage_classe pc JOIN classe c ON c.id = pc.classe_id JOIN personnage p ON p.id = pc.personnage_id
  WHERE c.magie_innee_id IS NOT NULL AND c.magie_innee_id IS NOT p.magie_innee_id
  UNION ALL
  -- Classe que ferme la magie innée, à tous les rangs (classe.magie_innee_exclue_id ; le Mage Bleu et le Potentiel Illimité, décision R25)
  SELECT pc.personnage_id, 'classe_exclue', pc.classe_id
  FROM personnage_classe pc JOIN classe c ON c.id = pc.classe_id JOIN personnage p ON p.id = pc.personnage_id
  WHERE c.magie_innee_exclue_id = p.magie_innee_id
  UNION ALL
  -- Magie innée accessible à la race : matrice « Accessibilité Magie » (R8), sauf liste de l'onglet de la race qui prime (R11, v_race_magie_innee)
  SELECT p.id, 'magie_innee_inaccessible', p.magie_innee_id
  FROM personnage p
  WHERE p.race_id IS NOT NULL AND p.magie_innee_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM v_race_magie_innee i WHERE i.race_id = p.race_id AND i.magie_id = p.magie_innee_id)
  UNION ALL
  -- Magies incompatibles entre elles (bloc « Magie non compatible » des onglets de magie)
  SELECT p.id, 'magies_incompatibles', p.magie_innee_id || ' / ' || p.magie_acquise_id
  FROM personnage p
  JOIN v_magie_incompatible i ON i.a = p.magie_innee_id AND i.b = p.magie_acquise_id
  UNION ALL
  -- Mono-magie (décision R15) : pas de magie acquise avec une magie mono-magie, sauf ethnie citée par magie_ethnie_secondaire, que la magie
  -- mono-magie soit l'innée ou l'acquise (décision R20 : l'Elfe Noir Charbon et le Felfe Noir peuvent acquérir la Corruption)
  SELECT p.id, 'mono_magie', m.id
  FROM personnage p
  JOIN magie m ON m.mono_magie = 1 AND m.id IN (p.magie_innee_id, p.magie_acquise_id)
  WHERE p.magie_acquise_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM magie_ethnie_secondaire s WHERE s.magie_id = m.id AND s.ethnie_id = p.ethnie_id)
  UNION ALL
  -- Race à une seule magie (race.mono_magie ; la Lamia, décision R28) : pas de magie acquise
  SELECT p.id, 'race_mono_magie', p.magie_acquise_id
  FROM personnage p JOIN race r ON r.id = p.race_id
  WHERE r.mono_magie = 1 AND p.magie_acquise_id IS NOT NULL
  UNION ALL
  -- Ethnie : de la race choisie ; obligatoire quand la race en a ; liée à la magie innée quand elle porte une magie (BDD!X2). Sans race ou sans magie
  -- innée, rien à comparer : race_manquante, magie_innee_manquante le disent (migration 0038)
  SELECT p.id, 'ethnie_hors_race', p.ethnie_id
  FROM personnage p JOIN ethnie e ON e.id = p.ethnie_id
  WHERE e.race_id <> p.race_id
  UNION ALL
  SELECT p.id, 'ethnie_manquante', p.race_id
  FROM personnage p
  WHERE p.ethnie_id IS NULL AND EXISTS (SELECT 1 FROM ethnie e WHERE e.race_id = p.race_id)
  UNION ALL
  SELECT p.id, 'ethnie_magie', p.ethnie_id
  FROM personnage p JOIN ethnie e ON e.id = p.ethnie_id
  WHERE e.magie_id <> p.magie_innee_id
  UNION ALL
  -- Point de caractéristique de la magie innée : à choisir seulement quand la magie ne le fixe pas
  SELECT p.id, 'caracteristique_magie', COALESCE(p.caracteristique_magie_id, '(absente)')
  FROM personnage p JOIN magie m ON m.id = p.magie_innee_id
  WHERE (m.caracteristique_id IS NULL) <> (p.caracteristique_magie_id IS NOT NULL)
  UNION ALL
  -- Caractéristiques : les six, dans les bornes de la race, total exact du niveau (seuil 'caracteristiques_total', décision R3)
  SELECT p.id, 'caracteristique_manquante', c.id
  FROM personnage p CROSS JOIN caracteristique c
  WHERE NOT EXISTS (SELECT 1 FROM personnage_caracteristique pc WHERE pc.personnage_id = p.id AND pc.caracteristique_id = c.id)
  UNION ALL
  SELECT pc.personnage_id, 'caracteristique_hors_bornes', pc.caracteristique_id || ' = ' || pc.base
  FROM personnage_caracteristique pc
  JOIN personnage p ON p.id = pc.personnage_id
  JOIN v_race_carac_borne b ON b.race_id = p.race_id AND b.caracteristique_id = pc.caracteristique_id
  WHERE pc.base < b.minimum OR pc.base > b.maximum
  UNION ALL
  SELECT n.personnage_id, 'caracteristiques_total', (SELECT SUM(pc.base) FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id) || ' / ' || s.valeur
  FROM v_personnage_niveau n
  JOIN seuil_niveau s ON s.regle = 'caracteristiques_total'
   AND s.niveau_min = (SELECT MAX(t.niveau_min) FROM seuil_niveau t WHERE t.regle = 'caracteristiques_total' AND t.niveau_min <= n.niveau_global)
  WHERE EXISTS (SELECT 1 FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id)
    AND (SELECT SUM(pc.base) FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id) <> s.valeur
  UNION ALL
  -- Compétences : naturel au plus le maximum du niveau, total naturel = budget cumulé (R3)
  SELECT pc.personnage_id, 'competence_naturel_max', pc.competence_id || ' = ' || pc.naturel
  FROM personnage_competence pc
  JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE pc.naturel > v.competence_naturel_max
  UNION ALL
  SELECT n.personnage_id, 'competences_total', COALESCE((SELECT SUM(pc.naturel) FROM personnage_competence pc WHERE pc.personnage_id = n.personnage_id), 0) || ' / ' || v.points_competences_cumul
  FROM v_personnage_niveau n
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE COALESCE((SELECT SUM(pc.naturel) FROM personnage_competence pc WHERE pc.personnage_id = n.personnage_id), 0) <> v.points_competences_cumul
  UNION ALL
  -- Entraînement (décision R104) : 15 compétences au plus (« Vous ne pouvez monter que 15 compétences maximum »), 10 points au plus chacune (« à hauteur
  -- maximum 10% de bonus » ; une ligne à 0 ne monte rien) ; l'Acquis, lui, se calcule (le plafond de 5 par point de caractéristique est appliqué par la page)
  SELECT pe.personnage_id, 'entrainement_competences', COUNT(*) || ' / ' || (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.competences_max')
  FROM personnage_entrainement pe
  WHERE pe.competence_id IS NOT NULL AND pe.valeur > 0
  GROUP BY pe.personnage_id
  HAVING COUNT(*) > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.competences_max')
  UNION ALL
  SELECT pe.personnage_id, 'entrainement_valeur', pe.competence_id || ' = ' || pe.valeur
  FROM personnage_entrainement pe
  WHERE pe.valeur > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.bonus_max_pct')
  UNION ALL
  -- Métier (décision R33) : un bonus choisi est une compétence d'un rang à choix du métier de la fiche ; chaque rang à choix a le sien
  SELECT c.personnage_id, 'metier_bonus_hors_choix', c.competence_id
  FROM personnage_metier_bonus c JOIN personnage p ON p.id = c.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM metier_bonus b WHERE b.metier_id = p.metier_id AND b.rang = c.rang AND b.competence_id = c.competence_id
                      AND (SELECT count(*) FROM metier_bonus o WHERE o.metier_id = b.metier_id AND o.rang = b.rang) > 1)
  UNION ALL
  SELECT p.id, 'metier_bonus_manquant', b.texte
  FROM personnage p JOIN metier_bonus b ON b.metier_id = p.metier_id AND b.option = 1
  WHERE (SELECT count(*) FROM metier_bonus o WHERE o.metier_id = b.metier_id AND o.rang = b.rang AND o.competence_id IS NOT NULL) > 1
    AND NOT EXISTS (SELECT 1 FROM personnage_metier_bonus c WHERE c.personnage_id = p.id AND c.rang = b.rang)
  UNION ALL
  -- Gains de niveau (décision R73) : santé + chakra gagnés (personnage.gains_sante, gains_chakra) = les points d'attributs des niveaux atteints
  -- (v_niveau.points_attributs_cumul : 15 par niveau à partir du 2), plus le dé bonus de chaque niveau atteint qui en donne un, entre son plus petit
  -- et son plus grand résultat (niveau_global.de_attributs_min, de_attributs_max : 1 et 8) ; au niveau 1, rien. Détail : « total / à saisir », ou
  -- « total / minimum à maximum » quand un dé est atteint
  SELECT n.personnage_id, 'gains_niveau', (p.gains_sante + p.gains_chakra) || ' / ' || (v.points_attributs_cumul + v.de_attributs_min_cumul)
         || CASE WHEN v.de_attributs_max_cumul > v.de_attributs_min_cumul THEN ' à ' || (v.points_attributs_cumul + v.de_attributs_max_cumul) ELSE '' END
  FROM v_personnage_niveau n
  JOIN personnage p ON p.id = n.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE p.gains_sante + p.gains_chakra NOT BETWEEN v.points_attributs_cumul + v.de_attributs_min_cumul
                                               AND v.points_attributs_cumul + v.de_attributs_max_cumul
  UNION ALL
  -- Santé du Potentiel Illimité (décision R225, migration 0111) : avec le Potentiel Illimité en magie innée, au plus N santé par niveau sur les points
  -- d'attributs (regle_constante potentiel_illimite.sante_max_par_niveau ; les niveaux atteints dont niveau_global.points_attributs est renseigné), le
  -- dé bonus des niveaux qui en donnent un en plus, à son plus grand résultat (v_niveau.de_attributs_max_cumul). Signalé, jamais rogné ; la somme
  -- reste la règle gains_niveau. Détail : « santé / plafond »
  SELECT n.personnage_id, 'gains_sante_potentiel', p.gains_sante || ' / ' || (r.valeur * (SELECT count(*) FROM niveau_global g
           WHERE g.niveau <= n.niveau_global AND g.points_attributs IS NOT NULL) + v.de_attributs_max_cumul)
  FROM v_personnage_niveau n
  JOIN personnage p ON p.id = n.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  JOIN regle_constante r ON r.id = 'potentiel_illimite.sante_max_par_niveau'
  WHERE p.magie_innee_id = 'magies/potentiel-illimite'
    AND p.gains_sante > r.valeur * (SELECT count(*) FROM niveau_global g WHERE g.niveau <= n.niveau_global AND g.points_attributs IS NOT NULL)
                        + v.de_attributs_max_cumul
  UNION ALL
  -- Classes : la 2e existe exactement quand elle a des niveaux (R2) ; une spécialité se choisit au niveau de classe 10 (BDD!I2, J2)
  SELECT n.personnage_id, 'classe_2_manquante', CAST(n.niveau_classe_2 AS TEXT)
  FROM v_personnage_niveau n
  WHERE n.niveau_classe_2 > 0
    AND NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = n.personnage_id AND pc.rang = 2)
  UNION ALL
  SELECT n.personnage_id, 'classe_2_en_trop', pc.classe_id
  FROM v_personnage_niveau n JOIN personnage_classe pc ON pc.personnage_id = n.personnage_id AND pc.rang = 2
  WHERE n.niveau_classe_2 = 0
  UNION ALL
  SELECT n.personnage_id, 'classe_1_manquante', NULL
  FROM v_personnage_niveau n
  WHERE NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = n.personnage_id AND pc.rang = 1)
  UNION ALL
  SELECT pc.personnage_id, 'specialite_trop_tot', pc.specialite_id
  FROM personnage_classe pc JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  WHERE pc.specialite_id IS NOT NULL
    AND CASE pc.rang WHEN 1 THEN n.niveau_classe_1 ELSE n.niveau_classe_2 END < 10
  UNION ALL
  -- Dons choisis : d'une classe du personnage, de sa spécialité s'ils en dépendent, jamais deux options exclusives ensemble
  SELECT pk.personnage_id, 'capacite_hors_classe', pk.capacite_id
  FROM personnage_capacite pk JOIN capacite c ON c.id = pk.capacite_id
  WHERE NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = pk.personnage_id AND pc.classe_id = c.classe_id
                      AND (c.specialite_id IS NULL OR c.specialite_id = pc.specialite_id))
  UNION ALL
  SELECT a.personnage_id, 'capacites_exclusives', a.capacite_id || ' / ' || b.capacite_id
  FROM personnage_capacite a
  JOIN v_capacite_exclusive x ON x.capacite_id = a.capacite_id
  JOIN personnage_capacite b ON b.personnage_id = a.personnage_id AND b.capacite_id = x.autre_id
  WHERE a.capacite_id < b.capacite_id
  UNION ALL
  -- Sorts : d'une magie du personnage (le Potentiel Illimité « pioche ses sorts dans toutes les magies existantes », son Explication) ;
  -- NPM au plus la puissance magique du niveau (niveau_global : niveau 16 pour la 5, décision R16), le palier dont la note dit « non disponible pour
  -- les personnages avec une magie acquise » ne comptant pas pour eux. NM (décision R26) : au plus 3 sur un sort, toutes origines comprises ; ceux de niveau
  -- au plus niveau global − 1 sur un sort (BDD!BB6) et au plus les NM gagnés en tout ; au-delà, ils viennent d'un livre ou du MJ (décision R24). Depuis la
  -- décision R118 (migration 0066), les NM du MJ sont ceux de la fiche (personnage.nm_mj), pas d'un sort : les NM d'un sort sans celui de son livre
  -- comptent, au plus niveau global − 1 plus les NM du MJ sur un sort, au plus les NM gagnés plus ceux du MJ en tout (tant qu'un niveau donne un NM, la
  -- seconde règle implique la première, qui nomme le sort). Le livre d'un sort (personnage_livre_sort, décision R169, migration 0082) n'est ôté que
  -- d'un sort choisi (une ligne de personnage_sort, jointe par la clé primaire du livre : jamais deux lignes) qui a au moins 1 NM (comme
  -- lib/fiche-moteur.mjs#nmDuSort : jamais moins de 0 NM comptés) ; le livre d'un sort non choisi, en attente, ne change rien. Plafond de NPM (décision
  -- R188, migration 0097) : une magie innée qui en a un (magie_npm_plafond : le Potentiel Illimité, 3) borne aussi le NPM du sort, relevé par un don acquis
  -- (capacite_npm_plafond, v_personnage_don_acquis : « Semi-complet », 4) ; NPM au plus min(puissance du niveau, max de ces plafonds)
  SELECT ps.personnage_id, 'sort_hors_magie', ps.sort_id
  FROM personnage_sort ps JOIN sort s ON s.id = ps.sort_id JOIN personnage p ON p.id = ps.personnage_id
  WHERE s.magie_id <> COALESCE(p.magie_innee_id, '') AND s.magie_id <> COALESCE(p.magie_acquise_id, '')
    AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
  UNION ALL
  -- Spécialisations magiques (décision R236, migration 0118) : seul le bi-magie (une magie acquise, une magie innée autre que le Potentiel Illimité)
  -- choisit, une spécialisation par magie (R236 (3), personnage_specialisation_magie). Un sort d'une de ses magies qui a une spécialisation (NPM 3 à 5)
  -- hors de celle choisie pour cette magie, ou sans choix, est signalé (sort_hors_specialisation) ; une spécialisation choisie pour une magie qui n'est
  -- ni son innée ni son acquise aussi (specialisation_hors_magie). Mono-magie (R236 (2) : les deux spécialisations) et Potentiel Illimité (R236 (7) :
  -- celles de chaque magie) : jamais signalés, leurs lignes gardées sans effet. Le choix reste modifiable (R236 (6)) : signalé, jamais refusé
  SELECT ps.personnage_id, 'sort_hors_specialisation', ps.sort_id
  FROM personnage_sort ps JOIN sort s ON s.id = ps.sort_id JOIN personnage p ON p.id = ps.personnage_id
  WHERE s.specialisation_id IS NOT NULL
    AND p.magie_acquise_id IS NOT NULL AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
    AND s.magie_id IN (COALESCE(p.magie_innee_id, ''), p.magie_acquise_id)
    AND NOT EXISTS (SELECT 1 FROM personnage_specialisation_magie m
                    WHERE m.personnage_id = ps.personnage_id AND m.magie_id = s.magie_id AND m.specialisation_id = s.specialisation_id)
  UNION ALL
  SELECT m.personnage_id, 'specialisation_hors_magie', m.specialisation_id
  FROM personnage_specialisation_magie m JOIN personnage p ON p.id = m.personnage_id
  WHERE p.magie_acquise_id IS NOT NULL AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
    AND m.magie_id <> COALESCE(p.magie_innee_id, '') AND m.magie_id <> p.magie_acquise_id
  UNION ALL
  SELECT ps.personnage_id, 'sort_puissance', ps.sort_id || ' : NPM ' || s.niveau
  FROM personnage_sort ps
  JOIN sort s ON s.id = ps.sort_id
  JOIN personnage p ON p.id = ps.personnage_id
  JOIN v_personnage_niveau n ON n.personnage_id = ps.personnage_id
  LEFT JOIN magie_npm_plafond mp ON mp.magie_id = p.magie_innee_id
  WHERE s.niveau > (SELECT MAX(g.puissance_magique) FROM niveau_global g
                    WHERE g.niveau <= n.niveau_global AND (p.magie_acquise_id IS NULL OR g.puissance_magique_note IS NULL))
     OR (s.niveau > mp.npm
         AND NOT EXISTS (SELECT 1 FROM v_personnage_don_acquis a JOIN capacite_npm_plafond c ON c.capacite_id = a.capacite_id
                         WHERE a.personnage_id = ps.personnage_id AND c.npm >= s.niveau))
  UNION ALL
  SELECT ps.personnage_id, 'sort_nm_plafond', ps.sort_id || ' = ' || ps.niveau_maitrise
  FROM personnage_sort ps
  WHERE ps.niveau_maitrise > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'sort.nm_max')
  UNION ALL
  SELECT ps.personnage_id, 'sort_nm_max', ps.sort_id || ' = ' || (ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END)
  FROM personnage_sort ps
  LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
  JOIN personnage p ON p.id = ps.personnage_id
  JOIN v_personnage_niveau n ON n.personnage_id = ps.personnage_id
  WHERE ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END > n.niveau_global - (SELECT r.valeur FROM regle_constante r WHERE r.id = 'sort.nm_ecart_niveau_global') + p.nm_mj
  UNION ALL
  -- NM gagnés : ceux des niveaux (v_niveau.niveaux_maitrise_cumul), plus ceux qu'écrit un don acquis (« Gagne 4 niveaux de maîtrise (NM). » de
  -- l'Ocultomancien : capacite_nm_gagne, v_personnage_don_acquis ; décision R154, migration 0076), plus ceux du MJ ; sort_nm_max ne les lit pas.
  -- Détail : « comptés / des niveaux », puis « + N des dons » et « + N du MJ » quand il y en a
  SELECT n.personnage_id, 'sorts_nm_total', (SELECT SUM(ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END) FROM personnage_sort ps
                                             LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
                                             WHERE ps.personnage_id = n.personnage_id) || ' / '
         || v.niveaux_maitrise_cumul || CASE WHEN d.nm > 0 THEN ' + ' || d.nm || ' des dons' ELSE '' END
         || CASE WHEN p.nm_mj > 0 THEN ' + ' || p.nm_mj || ' du MJ' ELSE '' END
  FROM v_personnage_niveau n JOIN v_niveau v ON v.niveau = n.niveau_global JOIN personnage p ON p.id = n.personnage_id
  JOIN (SELECT q.id AS personnage_id, COALESCE((SELECT SUM(g.nm) FROM v_personnage_don_acquis a JOIN capacite_nm_gagne g ON g.capacite_id = a.capacite_id
                                                WHERE a.personnage_id = q.id), 0) AS nm
        FROM personnage q) d ON d.personnage_id = n.personnage_id
  WHERE (SELECT SUM(ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END) FROM personnage_sort ps
         LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
         WHERE ps.personnage_id = n.personnage_id) > v.niveaux_maitrise_cumul + d.nm + p.nm_mj
  UNION ALL
  -- Bouclier (décision R96) : une forme et une matière ; la matière, l'amélioration ou la solidité n'existent qu'avec la forme, et la forme attend sa matière
  SELECT p.id, 'bouclier_manquant', COALESCE(p.bouclier_materiau_id, p.bouclier_amelioration_id, CAST(p.bouclier_solidite AS TEXT))
  FROM personnage p
  WHERE p.bouclier_classe_id IS NULL AND COALESCE(p.bouclier_materiau_id, p.bouclier_amelioration_id, CAST(p.bouclier_solidite AS TEXT)) IS NOT NULL
  UNION ALL
  SELECT p.id, 'bouclier_matiere_manquante', p.bouclier_classe_id
  FROM personnage p
  WHERE p.bouclier_classe_id IS NOT NULL AND p.bouclier_materiau_id IS NULL
  UNION ALL
  -- la forme et la matière désignent un bouclier de la liste (table bouclier) : un couple que l'onglet Boucliers n'écrit pas est signalé
  SELECT p.id, 'bouclier_inconnu', p.bouclier_classe_id || ' + ' || p.bouclier_materiau_id
  FROM personnage p
  WHERE p.bouclier_classe_id IS NOT NULL AND p.bouclier_materiau_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM bouclier b WHERE b.classe_id = p.bouclier_classe_id AND b.materiau_id = p.bouclier_materiau_id)
  UNION ALL
  -- Posture Symbiose (décision R100) : sa magie est la magie innée ou la magie acquise du personnage, pas le Potentiel Illimité (question Q15)
  SELECT p.id, 'symbiose_magie', p.symbiose_magie_id
  FROM personnage p
  WHERE p.symbiose_magie_id IS NOT NULL
    AND (p.symbiose_magie_id = 'magies/potentiel-illimite' OR p.symbiose_magie_id NOT IN (coalesce(p.magie_innee_id, ''), coalesce(p.magie_acquise_id, '')))
  UNION ALL
  -- Maîtrises d'armes (décisions R148 à R151, migration 0076) : chaque point à choisir d'une source acquise (v_personnage_maitrise_part) a sa famille
  -- (personnage_maitrise_choix), parmi les options de sa part ; une ligne de choix relève d'une seule de ces règles : sur une famille sans maîtrise,
  -- maitrise_arme_exclue (ARME DE MONSTRES, R45) ; sinon, d'une source qui n'est plus acquise ou d'un point qu'elle n'a pas, maitrise_source_perdue ;
  -- sinon, hors des options, maitrise_hors_choix. Détail d'une ligne de choix : « source : point = famille ».
  -- Point sans famille (R148) : détail « source = nombre de points à choisir » ; l'accessoire « Un point de maîtrise d'arme » sans famille (R151),
  -- « accessoire:<emplacement> = 1 »
  SELECT a.personnage_id, 'maitrise_a_choisir', a.source_id || ' = ' || (a.points - (SELECT count(*) FROM v_personnage_maitrise_choix ch
                                                 WHERE ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points))
  FROM v_personnage_maitrise_part a
  WHERE a.genre = 'choix'
    AND (SELECT count(*) FROM v_personnage_maitrise_choix ch WHERE ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points) < a.points
  UNION ALL
  SELECT pa.personnage_id, 'maitrise_a_choisir', 'accessoire:' || pa.emplacement || ' = ' || e.valeur
  FROM personnage_accessoire pa JOIN accessoire_effet_cible e ON e.effet_id = pa.accessoire_effet_id AND e.cible = 'maitrise_arme'
  WHERE pa.arme_famille_id IS NULL
  UNION ALL
  -- Maîtrise d'arme : pas sur une famille qui n'en a pas (arme_famille.maitrisable = 0 : ARME DE MONSTRES, armes exclusives aux monstres, décision R45),
  -- ni par un choix ni par l'accessoire (« accessoire:<emplacement> : 1 = famille »)
  SELECT ch.personnage_id, 'maitrise_arme_exclue', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM v_personnage_maitrise_choix ch JOIN arme_famille f ON f.id = ch.arme_famille_id
  WHERE f.maitrisable = 0
  UNION ALL
  SELECT pa.personnage_id, 'maitrise_arme_exclue', 'accessoire:' || pa.emplacement || ' : 1 = ' || pa.arme_famille_id
  FROM personnage_accessoire pa
  JOIN accessoire_effet_cible e ON e.effet_id = pa.accessoire_effet_id AND e.cible = 'maitrise_arme'
  JOIN arme_famille f ON f.id = pa.arme_famille_id
  WHERE f.maitrisable = 0
  UNION ALL
  -- Choix d'une source perdue (classe changée, spécialité perdue, niveau baissé, don à choix retiré) ou d'un point que sa part n'a pas : la page retire
  -- ces choix (comme acquisChoixValables), la base les signale
  SELECT ch.personnage_id, 'maitrise_source_perdue', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM v_personnage_maitrise_choix ch JOIN arme_famille f ON f.id = ch.arme_famille_id
  WHERE f.maitrisable = 1
    AND NOT EXISTS (SELECT 1 FROM v_personnage_maitrise_part a WHERE a.personnage_id = ch.personnage_id AND a.source_id = ch.source AND a.genre = 'choix'
                      AND ch.rang <= a.points)
  UNION ALL
  -- Famille qui n'est pas une option de la part (Ménestrel : les quatre familles à distance, R151 ; « sauf », R138 ; catégorie, R127)
  SELECT ch.personnage_id, 'maitrise_hors_choix', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM v_personnage_maitrise_choix ch
  JOIN arme_famille f ON f.id = ch.arme_famille_id
  JOIN v_personnage_maitrise_part a ON a.personnage_id = ch.personnage_id AND a.source_id = ch.source AND a.genre = 'choix' AND ch.rang <= a.points
  WHERE f.maitrisable = 1
    AND NOT EXISTS (SELECT 1 FROM v_maitrise_arme_part_famille o WHERE o.part_id = a.part_id AND o.arme_famille_id = ch.arme_famille_id)
  UNION ALL
  -- Limite écrite par famille (R150 : Maître d'arme 2, Combattant libre 3, lignes Bimane, Frappeur, Mercenaire 1 ; « catégorie » = famille, seuls les
  -- points de cette source comptent) ; sans limite écrite, la même famille peut revenir. Détail : « source : famille = points / limite »
  SELECT a.personnage_id, 'maitrise_meme_famille', a.source_id || ' : ' || ch.arme_famille_id || ' = ' || COUNT(*) || ' / ' || a.limite_famille
  FROM v_personnage_maitrise_part a
  JOIN v_personnage_maitrise_choix ch ON ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points
  JOIN v_maitrise_arme_part_famille o ON o.part_id = a.part_id AND o.arme_famille_id = ch.arme_famille_id
  WHERE a.genre = 'choix' AND a.limite_famille IS NOT NULL
  GROUP BY a.personnage_id, a.source_id, a.limite_famille, ch.arme_famille_id
  HAVING COUNT(*) > a.limite_famille
  UNION ALL
  -- Plafond (R149) : 4 points au plus par famille (maitrise_arme.des_max − maitrise_arme.des_sans_maitrise), les sources additionnées ; au-delà, signalé
  -- sans rien refuser, les points en trop ne donnent pas de dé. Détail : « famille = points / plafond »
  SELECT m.personnage_id, 'maitrise_plafond', m.arme_famille_id || ' = ' || m.points || ' / ' || m.points_comptes
  FROM v_personnage_maitrise_arme m
  WHERE m.points > m.points_comptes
  UNION ALL
  -- Dons « Variable » du Mage Bleu (décision R181) : un don acquis (v_personnage_don_acquis) de capacite_variable obtient une entrée du tableau libre
  -- de sa classe (classe_annexe_entree), sur la ligne de sa magie innée, ou acquise pour Secondaire (capacite_variable.magie). Don qui vise la magie
  -- acquise sans magie acquise : il ne se choisit pas (détail : le don)
  SELECT a.personnage_id, 'don_obtenu_sans_magie_acquise', a.capacite_id
  FROM v_personnage_don_acquis a
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = a.personnage_id
  WHERE v.magie = 'acquise' AND p.magie_acquise_id IS NULL
  UNION ALL
  -- Don acquis sans choix, quand sa liste garde une entrée que la fiche n'a pas prise (« chaque entrée ne se prend qu'une fois ») : sans entrée libre
  -- (une magie à 3 entrées pour 4 dons « Variable », question Q96 ; une magie absente ou sans ligne), rien n'est exigé (détail : le don)
  SELECT a.personnage_id, 'don_obtenu_a_choisir', a.capacite_id
  FROM v_personnage_don_acquis a
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = a.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM personnage_don_obtenu o WHERE o.personnage_id = a.personnage_id AND o.source = a.capacite_id)
    AND EXISTS (SELECT 1 FROM classe_annexe_entree e
                WHERE e.classe_id = a.classe_id
                  AND e.magie_id = CASE v.magie WHEN 'innee' THEN p.magie_innee_id ELSE p.magie_acquise_id END
                  AND NOT EXISTS (SELECT 1 FROM personnage_don_obtenu o WHERE o.personnage_id = a.personnage_id AND o.entree_id = e.id))
  UNION ALL
  -- Un choix relève d'une seule règle : d'un don qui n'est plus acquis (classe, spécialité, niveau, don à choix perdus) ou qui n'est pas un don
  -- « Variable », don_obtenu_source_perdue (gardé sans effet, comme maitrise_source_perdue) ; sinon, d'une entrée hors de la liste du don (autre classe,
  -- autre magie, magie visée absente), don_obtenu_hors_liste. Détail : « source = entrée »
  SELECT o.personnage_id, 'don_obtenu_source_perdue', o.source || ' = ' || o.entree_id
  FROM personnage_don_obtenu o
  WHERE NOT EXISTS (SELECT 1 FROM v_personnage_don_acquis a JOIN capacite_variable v ON v.capacite_id = a.capacite_id
                    WHERE a.personnage_id = o.personnage_id AND a.capacite_id = o.source)
  UNION ALL
  SELECT o.personnage_id, 'don_obtenu_hors_liste', o.source || ' = ' || o.entree_id
  FROM personnage_don_obtenu o
  JOIN v_personnage_don_acquis a ON a.personnage_id = o.personnage_id AND a.capacite_id = o.source
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = o.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM classe_annexe_entree e
                    WHERE e.id = o.entree_id AND e.classe_id = a.classe_id
                      AND e.magie_id = CASE v.magie WHEN 'innee' THEN p.magie_innee_id ELSE p.magie_acquise_id END)
  UNION ALL
  -- Équipement : chaque amélioration vise le bon genre d'objet ; celle d'une arme, du catalogue ou élémentaire, est une ligne du tableau fondu des armes
  -- (cible 'arme' : décision R167, migration 0081)
  SELECT pa.personnage_id, 'amelioration_cible', pa.rang || ' : ' || ae.id
  FROM personnage_arme pa JOIN amelioration_equipement ae ON ae.id = pa.amelioration_id
  WHERE ae.cible <> 'arme'
  UNION ALL
  -- Arme élémentaire d'une magie que le personnage n'a ni en innée ni en acquise (page « Pièces élémentaires » : « il est nécessaire de posséder la magie
  -- pour utiliser les armes ou les armures » ; décision R167 : « les armes élémentaires de ses magies (innée et acquise, sans le Potentiel Illimité) »,
  -- le Potentiel Illimité n'en ouvre aucune autre) : signalée, jamais refusée. Détail : « rang : arme élémentaire »
  SELECT pa.personnage_id, 'arme_elementaire_hors_magie', pa.rang || ' : ' || ael.id
  FROM personnage_arme pa
  JOIN arme_elementaire ael ON ael.id = pa.arme_elementaire_id
  JOIN personnage p ON p.id = pa.personnage_id
  WHERE ael.magie_id <> COALESCE(p.magie_innee_id, '') AND ael.magie_id <> COALESCE(p.magie_acquise_id, '')
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'armure : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.armure_amelioration_id
  WHERE ae.cible <> 'armure'
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'armure élémentaire : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.armure_amelioration_elementaire_id
  WHERE ae.cible <> 'armure_elementaire'
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'bouclier : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.bouclier_amelioration_id
  WHERE ae.cible <> 'bouclier'
  UNION ALL
  -- Armure (décisions R95, R165) : une armure, de base ou élémentaire, jamais les deux (armure_double ; détail « armure / armure élémentaire ») ; une
  -- amélioration n'existe qu'avec son armure (armure_manquante) ; jamais une armure « Familier » (armure_familier) ; une armure élémentaire d'une
  -- magie innée ou acquise du personnage (armure_magie_absente ; le Potentiel Illimité n'en a pas) ; une partie n'a de solidité que si l'armure
  -- l'a (armure_partie_hors_armure) : une armure élémentaire a ses six parties, jamais « armure-complete » ; une armure de base à solidité unifiée
  -- (armure.solidite_uni = 1) n'a que « armure-complete », les autres les six parties (sans armure, toute partie est signalée ; une armure élémentaire
  -- compte comme une armure sans cran uni). Une fiche qui porte les deux armures est jugée sur l'élémentaire.
  SELECT p.id, 'armure_double', p.armure_id || ' / ' || p.armure_elementaire_id
  FROM personnage p
  WHERE p.armure_id IS NOT NULL AND p.armure_elementaire_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_manquante', p.armure_amelioration_id
  FROM personnage p
  WHERE p.armure_id IS NULL AND p.armure_amelioration_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_manquante', p.armure_amelioration_elementaire_id
  FROM personnage p
  WHERE p.armure_elementaire_id IS NULL AND p.armure_amelioration_elementaire_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_familier', p.armure_id
  FROM personnage p JOIN armure a ON a.id = p.armure_id
  WHERE a.type = 'Familier'
  UNION ALL
  SELECT p.id, 'armure_magie_absente', p.armure_elementaire_id
  FROM personnage p JOIN armure_elementaire e ON e.id = p.armure_elementaire_id
  WHERE e.magie_id NOT IN (coalesce(p.magie_innee_id, ''), coalesce(p.magie_acquise_id, ''))
  UNION ALL
  SELECT ap.personnage_id, 'armure_partie_hors_armure', ap.emplacement_id
  FROM personnage_armure_partie ap JOIN personnage p ON p.id = ap.personnage_id LEFT JOIN armure a ON a.id = p.armure_id
  WHERE (p.armure_elementaire_id IS NULL AND a.id IS NULL)
     OR (CASE WHEN p.armure_elementaire_id IS NOT NULL THEN 0 ELSE COALESCE(a.solidite_uni, 0) END = 1) <> (ap.emplacement_id = 'armure-complete')
  UNION ALL
  -- Accessoire : valeur tirée dans la fourchette de l'effet
  SELECT pa.personnage_id, 'accessoire_valeur', pa.emplacement || ' = ' || COALESCE(CAST(pa.valeur AS TEXT), '(absente)')
  FROM personnage_accessoire pa JOIN accessoire_effet ae ON ae.id = pa.accessoire_effet_id
  WHERE (ae.bonus_min IS NULL) <> (pa.valeur IS NULL)
     OR pa.valeur < ae.bonus_min OR pa.valeur > ae.bonus_max;
