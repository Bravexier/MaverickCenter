-- 0193 (R435) : le partage d'une fiche (`personnage_partage`) est retiré dès que son destinataire n'est plus membre d'aucun groupe du propriétaire de la fiche :
-- le destinataire quitte le groupe, le propriétaire le quitte, ou le groupe est supprimé (la cascade vers `groupe_membre` déclenche aussi le déclencheur).
-- Deux déclencheurs sur `groupe_membre` (sortie, ou changement de groupe / de membre) ; une fiche sans propriétaire (prétiré, fiche détachée) n'est pas concernée.
-- La migration purge aussi les partages déjà sans groupe commun (R432 : on ne partage qu'à un membre de ses groupes). Structure seule, aucun texte.

DELETE FROM personnage_partage
WHERE EXISTS (SELECT 1 FROM personnage p WHERE p.id = personnage_partage.personnage_id AND p.proprietaire_id IS NOT NULL)
  AND NOT EXISTS (
    SELECT 1 FROM personnage p
    JOIN groupe_membre a ON a.utilisateur_id = p.proprietaire_id
    JOIN groupe_membre b ON b.groupe_id = a.groupe_id AND b.utilisateur_id = personnage_partage.utilisateur_id
    WHERE p.id = personnage_partage.personnage_id);

CREATE TRIGGER groupe_membre_partage_retire_sortie AFTER DELETE ON groupe_membre
BEGIN
  DELETE FROM personnage_partage
  WHERE (utilisateur_id = OLD.utilisateur_id
         OR personnage_id IN (SELECT id FROM personnage WHERE proprietaire_id = OLD.utilisateur_id))
    AND EXISTS (SELECT 1 FROM personnage p WHERE p.id = personnage_partage.personnage_id AND p.proprietaire_id IS NOT NULL)
    AND NOT EXISTS (
      SELECT 1 FROM personnage p
      JOIN groupe_membre a ON a.utilisateur_id = p.proprietaire_id
      JOIN groupe_membre b ON b.groupe_id = a.groupe_id AND b.utilisateur_id = personnage_partage.utilisateur_id
      WHERE p.id = personnage_partage.personnage_id);
END;

CREATE TRIGGER groupe_membre_partage_retire_maj AFTER UPDATE OF groupe_id, utilisateur_id ON groupe_membre
BEGIN
  DELETE FROM personnage_partage
  WHERE (utilisateur_id = OLD.utilisateur_id
         OR personnage_id IN (SELECT id FROM personnage WHERE proprietaire_id = OLD.utilisateur_id))
    AND EXISTS (SELECT 1 FROM personnage p WHERE p.id = personnage_partage.personnage_id AND p.proprietaire_id IS NOT NULL)
    AND NOT EXISTS (
      SELECT 1 FROM personnage p
      JOIN groupe_membre a ON a.utilisateur_id = p.proprietaire_id
      JOIN groupe_membre b ON b.groupe_id = a.groupe_id AND b.utilisateur_id = personnage_partage.utilisateur_id
      WHERE p.id = personnage_partage.personnage_id);
END;
