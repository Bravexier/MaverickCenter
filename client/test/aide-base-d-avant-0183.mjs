// Une base vivante ramenée à la forme d'avant la migration 0183 (relecture du 2026-12-14, F5, F11, F12) : le sort préparé en colonnes de personnage_sort
// (prepare, prepare_jet, prepare_posture_id, prepare_hyper, prepare_cent, prepare_critique), le portrait en colonnes de personnage (portrait, portrait_x,
// portrait_y, portrait_zoom), le sac et la ceinture dans personnage_inventaire et personnage_ceinture (le nom toujours écrit). Les lignes passent d'une forme
// à l'autre : c'est la base d'une production restée au schéma 182, ou celle que le service retrouve quand une reconstruction échoue (docs/serveur.md).
import { DatabaseSync } from 'node:sqlite';

export function enBaseDAvant0183(chemin) {
  const db = new DatabaseSync(chemin);
  try {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec(`
      CREATE TABLE personnage_inventaire (
        personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE, rang INTEGER NOT NULL CHECK (rang >= 1), nom TEXT NOT NULL CHECK (length(nom) > 0),
        quantite INTEGER NOT NULL CHECK (quantite >= 1), ressource_id TEXT REFERENCES ressource(id), PRIMARY KEY (personnage_id, rang)) STRICT, WITHOUT ROWID;
      CREATE TABLE personnage_ceinture (
        personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE, rang INTEGER NOT NULL CHECK (rang BETWEEN 1 AND 3), nom TEXT NOT NULL CHECK (length(nom) > 0),
        quantite INTEGER NOT NULL CHECK (quantite >= 0), ressource_id TEXT REFERENCES ressource(id), PRIMARY KEY (personnage_id, rang)) STRICT, WITHOUT ROWID;
      INSERT INTO personnage_inventaire (personnage_id, rang, nom, quantite, ressource_id)
        SELECT o.personnage_id, o.rang, coalesce(o.nom, r.nom), o.quantite, o.ressource_id FROM personnage_objet o LEFT JOIN ressource r ON r.id = o.ressource_id WHERE o.lieu = 'sac';
      INSERT INTO personnage_ceinture (personnage_id, rang, nom, quantite, ressource_id)
        SELECT o.personnage_id, o.rang, coalesce(o.nom, r.nom), o.quantite, o.ressource_id FROM personnage_objet o LEFT JOIN ressource r ON r.id = o.ressource_id WHERE o.lieu = 'ceinture';
      DROP TABLE personnage_objet;

      ALTER TABLE personnage ADD COLUMN portrait TEXT CHECK (portrait IS NULL OR (portrait GLOB 'data:image/*' AND length(portrait) <= 700000));
      ALTER TABLE personnage ADD COLUMN portrait_x REAL CHECK (portrait_x IS NULL OR portrait_x BETWEEN 0 AND 1);
      ALTER TABLE personnage ADD COLUMN portrait_y REAL CHECK (portrait_y IS NULL OR portrait_y BETWEEN 0 AND 1);
      ALTER TABLE personnage ADD COLUMN portrait_zoom REAL CHECK (portrait_zoom IS NULL OR portrait_zoom BETWEEN 1 AND 4);
      UPDATE personnage SET (portrait, portrait_x, portrait_y, portrait_zoom) = (SELECT image, x, y, zoom FROM personnage_portrait p WHERE p.personnage_id = personnage.id)
        WHERE id IN (SELECT personnage_id FROM personnage_portrait);
      DROP TABLE personnage_portrait;

      ALTER TABLE personnage_sort ADD COLUMN prepare INTEGER NOT NULL DEFAULT 0 CHECK (prepare IN (0, 1));
      ALTER TABLE personnage_sort ADD COLUMN prepare_jet INTEGER CHECK (prepare_jet IS NULL OR (prepare = 1 AND prepare_jet BETWEEN 1 AND 100));
      ALTER TABLE personnage_sort ADD COLUMN prepare_posture_id TEXT REFERENCES posture(id) CHECK (prepare_posture_id IS NULL OR prepare = 1);
      ALTER TABLE personnage_sort ADD COLUMN prepare_hyper INTEGER NOT NULL DEFAULT 0 CHECK (prepare_hyper IN (0, 1));
      ALTER TABLE personnage_sort ADD COLUMN prepare_cent INTEGER NOT NULL DEFAULT 0 CHECK (prepare_cent IN (0, 1));
      ALTER TABLE personnage_sort ADD COLUMN prepare_critique INTEGER;
      UPDATE personnage_sort SET prepare = 1, prepare_jet = p.jet, prepare_posture_id = p.posture_id, prepare_hyper = p.hyper, prepare_cent = p.cent, prepare_critique = p.critique
        FROM personnage_sort_prepare p WHERE p.personnage_id = personnage_sort.personnage_id AND p.sort_id = personnage_sort.sort_id;
      DROP TABLE personnage_sort_prepare;
      CREATE UNIQUE INDEX personnage_sort_prepare ON personnage_sort (personnage_id) WHERE prepare = 1;
      PRAGMA user_version = 182;`);
  } finally {
    db.close();
  }
}
