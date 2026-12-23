-- 0142 : le mot-clé du glossaire de chaque caractéristique et de chaque compétence (lot « fiche-caracs-competences »).
-- Colonne `mot_cle_id` nullable, ajoutée en dernier, avec index unique partiel comme `magie_mot_cle` (0125). Liens posés d'après les identifiants
-- (ids entiers figés par la 0113 : data/references/ids-des-mots-cles-0113.json), sans rapprochement par nom ; chaque UPDATE est gardé par l'existence du
-- mot-clé, donc sans effet sur une base qui ne l'a pas (NULL). Calme est l'ancienne « Prouesse » (R204). La compétence `magie` mène au mot-clé 389.

ALTER TABLE caracteristique ADD COLUMN mot_cle_id INTEGER REFERENCES mot_cle(id);
ALTER TABLE competence ADD COLUMN mot_cle_id INTEGER REFERENCES mot_cle(id);
CREATE UNIQUE INDEX caracteristique_mot_cle ON caracteristique (mot_cle_id) WHERE mot_cle_id IS NOT NULL;
CREATE UNIQUE INDEX competence_mot_cle ON competence (mot_cle_id) WHERE mot_cle_id IS NOT NULL;

UPDATE caracteristique SET mot_cle_id = 383 WHERE id = 'force' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 383);
UPDATE caracteristique SET mot_cle_id = 407 WHERE id = 'volonte' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 407);
UPDATE caracteristique SET mot_cle_id = 384 WHERE id = 'intelligence' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 384);
UPDATE caracteristique SET mot_cle_id = 396 WHERE id = 'perception' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 396);
UPDATE caracteristique SET mot_cle_id = 402 WHERE id = 'social' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 402);
UPDATE caracteristique SET mot_cle_id = 368 WHERE id = 'agilite' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 368);

UPDATE competence SET mot_cle_id = 371 WHERE id = 'arc' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 371);
UPDATE competence SET mot_cle_id = 373 WHERE id = 'arme-lourde' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 373);
UPDATE competence SET mot_cle_id = 374 WHERE id = 'athletisme' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 374);
UPDATE competence SET mot_cle_id = 280 WHERE id = 'parade' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 280);
UPDATE competence SET mot_cle_id = 403 WHERE id = 'stabilite' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 403);
UPDATE competence SET mot_cle_id = 375 WHERE id = 'calme' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 375);
UPDATE competence SET mot_cle_id = 376 WHERE id = 'concentration' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 376);
UPDATE competence SET mot_cle_id = 382 WHERE id = 'fermete' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 382);
UPDATE competence SET mot_cle_id = 404 WHERE id = 'survie' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 404);
UPDATE competence SET mot_cle_id = 406 WHERE id = 'vigueur' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 406);
UPDATE competence SET mot_cle_id = 377 WHERE id = 'connaissance' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 377);
UPDATE competence SET mot_cle_id = 389 WHERE id = 'magie' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 389);
UPDATE competence SET mot_cle_id = 391 WHERE id = 'medecine' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 391);
UPDATE competence SET mot_cle_id = 397 WHERE id = 'psychologie' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 397);
UPDATE competence SET mot_cle_id = 405 WHERE id = 'vie-en-nature' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 405);
UPDATE competence SET mot_cle_id = 370 WHERE id = 'arbalete' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 370);
UPDATE competence SET mot_cle_id = 379 WHERE id = 'distinction' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 379);
UPDATE competence SET mot_cle_id = 394 WHERE id = 'observation' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 394);
UPDATE competence SET mot_cle_id = 395 WHERE id = 'orientation' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 395);
UPDATE competence SET mot_cle_id = 401 WHERE id = 'sabotage' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 401);
UPDATE competence SET mot_cle_id = 378 WHERE id = 'diplomatie' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 378);
UPDATE competence SET mot_cle_id = 380 WHERE id = 'dressage' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 380);
UPDATE competence SET mot_cle_id = 385 WHERE id = 'intimidation' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 385);
UPDATE competence SET mot_cle_id = 390 WHERE id = 'manipulation' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 390);
UPDATE competence SET mot_cle_id = 393 WHERE id = 'negociation' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 393);
UPDATE competence SET mot_cle_id = 372 WHERE id = 'arme-legere' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 372);
UPDATE competence SET mot_cle_id = 381 WHERE id = 'equilibre' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 381);
UPDATE competence SET mot_cle_id = 120 WHERE id = 'esquive' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 120);
UPDATE competence SET mot_cle_id = 398 WHERE id = 'reflexe' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 398);
UPDATE competence SET mot_cle_id = 400 WHERE id = 'ruse' AND EXISTS (SELECT 1 FROM mot_cle WHERE id = 400);
