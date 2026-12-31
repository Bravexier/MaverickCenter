-- 0203 : les objets légendaires (demande du propriétaire) : objet_legendaire (la page du Codex d'un objet et ce qu'il fait en jeu),
-- objet_legendaire_magie (ses magies) et objet_legendaire_bloc (ses caractéristiques et effets, par blocs).
-- Structure seule : tout naît vide ; le contenu est un lot de changements du site de dev.
CREATE TABLE objet_legendaire (
  page_id              TEXT NOT NULL PRIMARY KEY REFERENCES page(id) CHECK (page_id GLOB 'lore/?*'),   -- la page du Codex de l'objet
  categorie            TEXT NOT NULL CHECK (categorie IN ('arme', 'autre')),   -- arme ou autre objet
  figure               TEXT CHECK (figure IS NULL OR figure IN ('epee', 'champignon', 'baton', 'batons', 'gemme')),   -- dessin propre de l'écu ; NULL : ses seules magies
  arme_origine         TEXT CHECK (arme_origine IS NULL OR length(arme_origine) > 0),   -- légende du choix de l'arme d'origine ; remplie, la fiche propose les armes
  lore_origine         TEXT CHECK (lore_origine IS NULL OR length(lore_origine) > 0),   -- ligne « Origine » en tête du lore
  lore_rarete          TEXT CHECK (lore_rarete IS NULL OR length(lore_rarete) > 0),     -- ligne « Rareté » en tête du lore
  lore_statut          TEXT CHECK (lore_statut IS NULL OR length(lore_statut) > 0),     -- ligne « Statut » en tête du lore
  mode_super_effet     TEXT CHECK (mode_super_effet IS NULL OR length(mode_super_effet) > 0),   -- effet du Mode Super de l'objet ; NULL : « à écrire »
  mode_super_apparence TEXT CHECK (mode_super_apparence IS NULL OR length(mode_super_apparence) > 0)   -- apparence de l'objet en Mode Super
) STRICT, WITHOUT ROWID;

CREATE TABLE objet_legendaire_magie (
  page_id  TEXT    NOT NULL REFERENCES objet_legendaire(page_id),   -- l'objet
  rang     INTEGER NOT NULL CHECK (rang >= 1),                      -- ordre des écus
  magie_id TEXT    NOT NULL REFERENCES magie(id),                   -- la magie
  PRIMARY KEY (page_id, rang),
  UNIQUE (page_id, magie_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX objet_legendaire_magie_magie ON objet_legendaire_magie (magie_id);   -- clé étrangère

CREATE TABLE objet_legendaire_bloc (
  page_id       TEXT    NOT NULL REFERENCES objet_legendaire(page_id),   -- l'objet
  rang          INTEGER NOT NULL CHECK (rang >= 1),                      -- ordre des blocs ; 1 : l'objet lui-même
  titre         TEXT CHECK (titre IS NULL OR length(titre) > 0),         -- titre du bloc ; NULL au seul rang 1
  mode_super    INTEGER NOT NULL DEFAULT 0 CHECK (mode_super IN (0, 1)),   -- 1 : la forme prise en Mode Super (encart du Mode Super), jamais au rang 1
  type_objet    TEXT CHECK (type_objet IS NULL OR length(type_objet) > 0),         -- type, sous le nom
  degats        TEXT CHECK (degats IS NULL OR length(degats) > 0),                 -- dégâts
  bonus         TEXT CHECK (bonus IS NULL OR length(bonus) > 0),                   -- bonus
  solidite      TEXT CHECK (solidite IS NULL OR length(solidite) > 0),             -- solidité
  competence    TEXT CHECK (competence IS NULL OR competence IN ('arme-lourde', 'arme-legere', 'les-deux')),   -- compétence d'arme
  magie_requise TEXT CHECK (magie_requise IS NULL OR length(magie_requise) > 0),   -- magie requise
  element       TEXT CHECK (element IS NULL OR length(element) > 0),               -- « Tape dans l'élément »
  alignement    TEXT CHECK (alignement IS NULL OR length(alignement) > 0),         -- alignement
  prise         TEXT CHECK (prise IS NULL OR length(prise) > 0),                   -- prise en main
  bouclier      TEXT CHECK (bouclier IS NULL OR length(bouclier) > 0),             -- bouclier
  poids         TEXT CHECK (poids IS NULL OR length(poids) > 0),                   -- poids
  texte         TEXT CHECK (texte IS NULL OR length(texte) > 0),                   -- effets : une puce « - » par ligne, ou des paragraphes
  PRIMARY KEY (page_id, rang),
  CHECK ((rang = 1) = (titre IS NULL)),
  CHECK (mode_super = 0 OR rang > 1)
) STRICT, WITHOUT ROWID;
