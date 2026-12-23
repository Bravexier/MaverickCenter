-- Migration 0188 (décision R410) : on n'inscrit dans un groupe que sa propre fiche ou un prétiré.
-- L'ancienne règle `fiche_d_un_autre` (vue v_groupe_controle, retirée à la 0186) ne faisait que signaler ; deux déclencheurs de garde la remplacent et refusent l'écriture.
-- Structure seule : aucune ligne n'est lue ni modifiée.

CREATE TRIGGER groupe_membre_fiche_d_un_autre_ajout BEFORE INSERT ON groupe_membre
WHEN NEW.personnage_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM personnage p
  WHERE p.id = NEW.personnage_id AND p.nature = 'joueur' AND p.proprietaire_id IS NOT NEW.utilisateur_id)
BEGIN
  SELECT RAISE(ABORT, 'groupe_membre : on n''inscrit que sa propre fiche ou un prétiré, pas la fiche d''un autre joueur');
END;

CREATE TRIGGER groupe_membre_fiche_d_un_autre_maj BEFORE UPDATE OF personnage_id, utilisateur_id ON groupe_membre
WHEN NEW.personnage_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM personnage p
  WHERE p.id = NEW.personnage_id AND p.nature = 'joueur' AND p.proprietaire_id IS NOT NEW.utilisateur_id)
BEGIN
  SELECT RAISE(ABORT, 'groupe_membre : on n''inscrit que sa propre fiche ou un prétiré, pas la fiche d''un autre joueur');
END;
