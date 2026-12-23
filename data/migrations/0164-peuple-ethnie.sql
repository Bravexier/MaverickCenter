-- 0164 : un peuple de la matrice des relations peut être une ethnie de la fiche (chantier 9, PR 1 ; relecture du 2026-12-14, constat C11 ; décision R374 :
-- « un peuple de la matrice est une ethnie de la fiche : on les relie »). Structure seule : peuple.ethnie_id, nullable, vise ethnie(id). Les 20 peuples qui ne sont pas
-- une ethnie (« Fenrir Foudre », « Jackalope Urbain »…) restent sans lien. Le lien des peuples qui le sont est du contenu : il se dépose en lot de changements sur le
-- site de dev, pas ici.
ALTER TABLE peuple ADD COLUMN ethnie_id TEXT REFERENCES ethnie(id);
CREATE INDEX peuple_ethnie ON peuple (ethnie_id) WHERE ethnie_id IS NOT NULL;
