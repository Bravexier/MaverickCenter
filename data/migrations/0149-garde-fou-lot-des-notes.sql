-- 0149 : garde-fou du lot des notes de version (chantier 3 de la correction de la base, 2026-12-14 : relecture du 2026-12-14, constat F9). Structure seule : aucune valeur écrite.
--   * F9 : un lot de livraison n'a qu'une note réelle. L'index UNIQUE partiel note_version_lot (lot) WHERE lot IS NOT NULL AND exemple = 0 le fait tenir : les lectures
--     de serveur/paquet.mjs (« WHERE lot = ? AND exemple = 0 ») s'y appuient (recherche au lieu d'un parcours), et un second report du même lot sous une autre version est refusé.
--     Les notes sans lot (NULL) et les notes d'exemple (exemple = 1) ne sont pas concernées. Aucune colonne ni table ne change.
-- La garde arrête la migration, sans rien écrire, si un lot porte déjà deux notes réelles.

CREATE TEMP TABLE garde_0149 (quoi TEXT NOT NULL, lignes INTEGER NOT NULL, attendu INTEGER NOT NULL DEFAULT 0, CHECK (lignes = attendu));

INSERT INTO garde_0149 (quoi, lignes)
  VALUES ('lot_avec_deux_notes_reelles',
          (SELECT count(*) FROM (SELECT lot FROM note_version WHERE lot IS NOT NULL AND exemple = 0 GROUP BY lot HAVING count(*) > 1)));

CREATE UNIQUE INDEX note_version_lot ON note_version (lot) WHERE lot IS NOT NULL AND exemple = 0;
