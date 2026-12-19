-- 0182 : une ligne de modification ne vit plus qu'à un endroit, et la livraison d'une note porte son nom (chantier 13 de la correction de la base, relecture du
-- 2026-12-14, constats F2 et F9). Structure seule : aucune valeur littérale de contenu.
-- 1. F2 : `modification` (journal propre au site, jamais livré) et `historique_modification` (livré) gardaient la même ligne deux fois, la première en état
--    'integree'. Une ligne livrée quitte le journal : elle ne vit plus que dans l'historique (clé (lot_id, rang), mêmes valeurs avant et après). Les lignes
--    'en_attente' et 'conflit' ne sont jamais touchées ; une ligne 'integree' que l'historique n'a pas (le rejeu l'a trouvée déjà dans les règles) reste.
--    Les en-têtes `modification_lot` restent : cibles de lot_de_changements, auteur, résolution. Le service retire désormais lui-même les lignes qu'une
--    livraison apporte (serveur/base-vivante.mjs#integrerLivrees).
-- 2. F9 : note_version.lot et note_version_brouillon.lot ne sont pas un lot du journal, mais l'identifiant de la livraison (le paquet) : `livraison_id`.
--    L'index partiel est refait sous son nouveau nom, à l'identique. L'API garde son champ `lot` (ressources.mjs#COLONNES_CALCULEES).

DELETE FROM modification
  WHERE etat = 'integree'
    AND EXISTS (SELECT 1 FROM historique_modification h WHERE h.lot_id = modification.lot_id AND h.rang = modification.rang);

DROP INDEX note_version_lot;
ALTER TABLE note_version RENAME COLUMN lot TO livraison_id;
ALTER TABLE note_version_brouillon RENAME COLUMN lot TO livraison_id;
CREATE UNIQUE INDEX note_version_livraison ON note_version (livraison_id) WHERE livraison_id IS NOT NULL AND exemple = 0;

-- Le contrôle des renommages (docs/flux-git.md, « Règles des migrations ») veut, pour chaque renommage de colonne, un UPDATE de chacune des quatre tables qui gardent
-- des noms. note_version et note_version_brouillon ne sont jamais journalisées (jamais dans modification, historique_modification ni un lot de changements :
-- TABLES_DE_LA_BASE) : ces mises à jour ne touchent aucune ligne, elles en gardent la preuve.
UPDATE modification SET table_nom = table_nom WHERE table_nom IN ('note_version', 'note_version_brouillon') AND table_nom NOT IN ('lot', 'livraison_id');
UPDATE historique_modification SET table_nom = table_nom WHERE table_nom IN ('note_version', 'note_version_brouillon') AND table_nom NOT IN ('lot', 'livraison_id');
UPDATE lot_de_changements SET nature = nature WHERE nature IN ('lot', 'livraison_id');
UPDATE numero_donne SET table_nom = table_nom WHERE table_nom IN ('note_version', 'note_version_brouillon') AND table_nom NOT IN ('lot', 'livraison_id');
