-- 0141-vues-maitrise-arme-sauf : met les vues SQL d'accord avec le moteur de la fiche pour « -1 point de maîtrise de l'autre arme (sauf si c'est dague) »
-- (décision R345 (6)), maintenant que maitrise_arme_part porte sauf_arme_famille_id (0140). Migration de STRUCTURE seule : aucune ligne n'est écrite.
--   v_personnage_maitrise_part  : sélectionne aussi sauf_arme_famille_id (en dernier, dans les deux branches).
--   v_personnage_maitrise_arme  : une part 'suit' ne compte rien quand la famille qu'elle suit est celle de son sauf_arme_famille_id.
-- v_personnage_controle lit les deux vues par nom et par les colonnes d'avant : elle ne change pas, et n'a pas à être recréée.

DROP VIEW v_personnage_maitrise_arme;
DROP VIEW v_personnage_maitrise_part;

CREATE VIEW v_personnage_maitrise_part AS
  SELECT pc.personnage_id, m.source_id, m.rang, pc.rang AS classe_rang, pc.classe_id, m.capacite_id, m.genre, m.points, m.arme_famille_id, m.limite_famille, m.sauf_arme_famille_id
  FROM personnage_classe pc
  JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  JOIN maitrise_arme_part m ON m.classe_id = pc.classe_id
  WHERE CASE pc.rang WHEN 1 THEN n.niveau_classe_1 ELSE n.niveau_classe_2 END >= 1
  UNION ALL
  SELECT d.personnage_id, m.source_id, m.rang, d.classe_rang, d.classe_id, m.capacite_id, m.genre, m.points, m.arme_famille_id, m.limite_famille, m.sauf_arme_famille_id
  FROM v_personnage_don_acquis d
  JOIN maitrise_arme_part m ON m.capacite_id = d.capacite_id;

CREATE VIEW v_personnage_maitrise_arme AS
  WITH choisis AS (
    SELECT a.personnage_id, a.source_id, ch.rang, ch.arme_famille_id
    FROM v_personnage_maitrise_part a
    JOIN personnage_maitrise_choix ch ON ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points
    JOIN maitrise_arme_part_famille o ON o.source_id = a.source_id AND o.rang = a.rang AND o.arme_famille_id = ch.arme_famille_id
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
