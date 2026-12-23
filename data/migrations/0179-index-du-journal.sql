-- 0179 : deux index du journal (chantier 13 de la correction de la base, relecture du 2026-12-14, première PR : requêtes du journal). Structure seule : aucune valeur
-- écrite. Chaque index sert une requête nommée (garde-fou « Performance des requêtes » du chantier) :
--  - historique_modification_suppression (partiel) : les contrôles du contenu (`db:check`, serveur/controles-du-contenu.mjs) lisent les lignes supprimées par le
--    site (« WHERE operation = 'supprimer' AND avant IS NOT NULL ») ; sans index, toute la table est parcourue (7 782 lignes, 238 suppressions, extrait du 2026-12-19).
--  - modification_lot_auteur : l'effacement d'un compte (serveur/utilisateurs.mjs#referencesBloquantes, R312) compte les lots de son auteur, puis
--    « DELETE FROM utilisateur » vérifie la clé étrangère `modification_lot.auteur_id` : deux parcours complets du journal sans index. Index entier, pas partiel :
--    SQLite ne se sert jamais d'un index partiel pour vérifier une clé étrangère.
-- `modification_lot.resolu_par` reste sans index : un lot du journal n'est jamais effacé (aucun « DELETE FROM modification_lot »), la clé étrangère n'est donc
-- jamais vérifiée côté parent, et seul l'extrait la lit, toute la table par id.

CREATE INDEX historique_modification_suppression ON historique_modification (lot_id) WHERE operation = 'supprimer';
CREATE INDEX modification_lot_auteur ON modification_lot (auteur_id);
