-- ====================================================================================================================
-- Maverick Center : schéma UNIQUE de la base de données  (SQLite >= 3.45 : tables STRICT, fonctions de fenêtre)
-- ====================================================================================================================
-- La base du site de dev fait foi (R274) ; le dépôt n'en porte que la structure, CE fichier. Le contenu (data/rows/, export texte déterministe) est sorti du
-- dépôt au lot 12 (R296) : une base se fabrique depuis un extrait du site de dev (`npm run db:extrait`), jamais depuis le dépôt.
--
-- Conventions (design.md §2 les détaille)
--   * Noms en français, singulier, snake_case, ASCII sans accent (termes universels en anglais : id, slug). `nom` = libellé court, `titre` = titre de page.
--   * Clés primaires TEXT lisibles et STABLES entre deux imports (jamais d'auto-incrément) : une page = '<type>/<slug>' ; une entité qui a SA page
--     réutilise l'id de la page ; une sous-entité = '<id de la page>#<sorte>:<slug>' ; un référentiel garde sa clé courte ('force', 'ro', 'epee').
--     Exceptions assumées : clés numériques naturelles (niveau_global.niveau, initiative_agilite.agilite…) : le nombre EST la clé ; les mots-clés
--     et leurs catégories (mot_cle.id, categorie_mot_cle.id : entier attribué à la création, décision du propriétaire, migration 0113).
--   * Tables STRICT, clés étrangères (PRAGMA foreign_keys = ON à CHAQUE connexion : SQLite ne le mémorise pas), CHECK pour les énumérations,
--     index sur toute colonne servant de filtre.
--   * Absent = NULL. Jamais de valeur par défaut inventée : l'importeur écrit toujours explicitement ce qu'il sait.
--   * Texte conservé tel que dans la source ; colonne typée (INTEGER, REAL, énumération) seulement si la forme est sans ambiguïté, sinon NULL et la
--     colonne `*_brut` fait foi. `*_cle` = normalize() de client/src/lib/text.mjs (clé de recherche et de jointure par nom).
--   * Listes courtes : table de liaison (rang = position 1-based dans la liste du parent ; `ordre` = position d'une entité dans sa liste d'origine).
--     Structure irrégulière : colonne JSON (json_valid en CHECK) : seule creature_capacite.donnees en a besoin aujourd'hui (page.donnees retirée, 0160).
--   * Provenance : toute table importée a `origine` (famille d'importeur, FK vers `famille`) et `source_ref` (« classeur › onglet › plage »).
--   * Tables DÉRIVÉES : précédées de `-- @derivee <commande>` ; aucune aujourd'hui (R326). Vues : toujours à jour.
--   * SQL PORTABLE (docs/feuille-de-route.md : une bascule vers PostgreSQL doit rester possible) : seuls STRICT / WITHOUT ROWID, GLOB dans quelques CHECK,
--     json_valid / json_type, instr, group_concat (une vue), BLOB (galerie_fichier) et PRAGMA sont propres à SQLite ; design.md §10.4 donne leur équivalent.
--     L'export de lignes est du INSERT standard.
-- ====================================================================================================================

PRAGMA user_version = 208;  -- version du schéma (voir design.md §10 : migrations)

-- ====================================================================================================================
-- 0. FAMILLES D'IMPORT
-- Registre des importeurs. Toute ligne importée porte `origine` = l'id d'une famille : « supprime et réimporte cette famille » =
-- DELETE FROM <chaque table qui a une colonne origine> WHERE origine = :famille, dans une transaction (design.md, §4).
-- Une famille citée par une autre (une magie renommée que le bestiaire cite) se réimporte AVEC elle : session('magies', 'bestiaire', …).
-- ====================================================================================================================

CREATE TABLE famille (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z_]*'),   -- 'magies', 'classes', 'docs', 'docs_typees'…
  libelle    TEXT    NOT NULL UNIQUE,
  importeur  TEXT,                                   -- script qui écrit la famille (tools/…) ; NULL = saisie directe (docs, exemple)
  sources    TEXT,                                   -- classeurs / Docs d'origine, en clair
  ordre      INTEGER NOT NULL UNIQUE CHECK (ordre >= 1)    -- rang de livraison des importeurs (design.md §11). PAS un ordre de dépendance : fiche, annexes, magies, classes et races
                                                    -- se citent mutuellement (noyau des règles) et se réimportent ENSEMBLE (design.md §4.2)
) STRICT;

-- ====================================================================================================================
-- 1. PAGES, LIENS, MOTS-CLÉS, SOURCES (couche générique)
-- Une page = un fichier client/src/content/wiki/<type>/<slug>.md d'aujourd'hui. `corps_md` est conservé octet pour octet : les pages restent
-- affichables ; pour une entité typée, les tables typées font référence (le Markdown n'est qu'une présentation).
-- ====================================================================================================================

-- Registre des catégories du wiki : reprend client/src/lib/types.mjs (aujourd'hui une constante JavaScript).
-- Les 10 clés existent même quand aucune page n'y est encore rangée (cartes).
CREATE TABLE type_page (
  id            TEXT    NOT NULL PRIMARY KEY,        -- clé = nom de dossier : 'races', 'guide', 'metiers'…
  libelle       TEXT    NOT NULL,                    -- 'Races', 'Ressources & craft'     (types.mjs : label)
  singulier     TEXT    NOT NULL,                    -- 'Race', 'Ressource'                (types.mjs : singular)
  salon_discord TEXT    NOT NULL,                    -- salon source dans « L'univers de Maverick » (types.mjs : discord)
  description   TEXT    NOT NULL,                    -- phrase d'accueil                   (types.mjs : blurb)
  ordre         INTEGER NOT NULL UNIQUE CHECK (ordre >= 1)             -- rang d'affichage (ordre de déclaration dans types.mjs)
) STRICT;

-- Une page du wiki = un fichier client/src/content/wiki/<type>/<slug>.md d'aujourd'hui.
CREATE TABLE page (
  id         TEXT NOT NULL PRIMARY KEY,              -- '<type>/<slug>' ; identique à l'id de la collection Astro
  type       TEXT NOT NULL REFERENCES type_page(id),
  slug       TEXT NOT NULL CHECK (length(slug) > 0 AND slug NOT GLOB '*[^a-z0-9-]*'
                                  AND slug NOT GLOB '*--*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-'),
                                                     -- ASCII minuscule + tirets (URL) ; garantit normalize(slug) = slug
  titre      TEXT NOT NULL CHECK (length(titre) > 0),                                   -- frontmatter `title`
  titre_cle  TEXT NOT NULL CHECK (titre_cle NOT GLOB '*[^a-z0-9-]*' AND titre_cle NOT GLOB '*--*' AND titre_cle NOT GLOB '-*' AND titre_cle NOT GLOB '*-'),                          -- normalize(titre) (text.mjs) : clé de tri et de comparaison.
                                                     -- Calculée par l'importeur ; client/scripts/db-derive.mjs refuse la base si elle diffère.
  resume     TEXT,                                   -- frontmatter `summary` ; NULL = absent de la source
  corps_md   TEXT NOT NULL,                          -- corps Markdown, octet pour octet. Le fichier .md ajoute seulement
                                                     -- la ligne vide qui suit l'en-tête (présente dans les 330 pages).
  statut     TEXT NOT NULL CHECK (statut IN ('example', 'draft', 'verified')),   -- frontmatter `status` (valeurs de zod)
  origine    TEXT NOT NULL REFERENCES famille(id) CHECK (length(origine) > 0),  -- clé de l'importeur : docs, magies, classes, races, bestiaire,
                                                     -- equipement, craft, annexes ; 'exemple' pour les fixtures de démo
  source_ref TEXT CHECK (source_ref IS NULL OR length(source_ref) > 0),   -- provenance fine, lisible : « Google Sheet « Magie Maverick V8 », onglet « Feu » ».
                                                     -- NULL quand la source n'en cite aucune (pages d'exemple).
  -- Colonne ajoutée par la migration 0131 (décision R309, « les mots-clés au centre » : une page = un mot-clé) : le mot-clé que la page ancre, dont le
  -- nom, l'adresse et la clé suivront la page (chantier de l'ancrage). NULL tant que la page n'est pas ancrée. Un mot-clé ancre au plus une page (index
  -- UNIQUE page_ancre_mot_cle) ; la même clé peut aussi être celle d'un type de sort (type_sort : Météo). Pas de cascade : un mot-clé ancré ne se supprime pas.
  mot_cle_id INTEGER REFERENCES mot_cle(id),   -- le mot-clé que la page ancre (R309) ; NULL = page pas encore ancrée
  -- Colonne ajoutée par la migration 0133 (décision R316, « l'adresse d'une page suit son titre ») : le dernier segment de l'adresse de la page quand il ne
  -- se tire plus de son identifiant, qui ne change jamais. NULL : l'adresse est celle d'aujourd'hui, tirée de l'identifiant. Même forme que `slug`. Écrite par
  -- le service au renommage, jamais à la main ; l'ancienne adresse est gardée dans page_ancienne_adresse.
  slug_adresse TEXT CHECK (slug_adresse IS NULL OR (length(slug_adresse) > 0 AND slug_adresse NOT GLOB '*[^a-z0-9-]*'
                                                    AND slug_adresse NOT GLOB '*--*' AND slug_adresse NOT GLOB '-*' AND slug_adresse NOT GLOB '*-')),
  -- Colonnes ajoutées par la migration 0136 (chantier 4 des mots-clés, « le retrait des colonnes » : docs/chantier-retrait-des-colonnes.md §3) : la
  -- définition, la couleur et l'icône que portait le mot-clé de la page (mot_cle.description, couleur, icone, retirées par la même migration), avec
  -- les contraintes du repère. NULL sauf pour une page que désigne un mot-clé (mot_cle_id). La définition n'est pas le résumé : `resume` s'affiche sous
  -- le titre, dans la Recherche et dans les listes ; `definition` est le texte de l'infobulle et du Glossaire (client/src/lib/mots-cles-db.mjs#lireUnMotCle).
  definition TEXT CHECK (definition IS NULL OR length(definition) > 0),   -- la définition du glossaire : texte simple, balises du glossaire comprises ; NULL : aucune
  couleur    TEXT CHECK (couleur IS NULL OR couleur GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]' OR (couleur GLOB '[a-z]*:[a-z0-9]*' AND couleur NOT GLOB '*[^a-z0-9:-]*' AND couleur NOT GLOB '*[^a-z]*:*' AND couleur NOT GLOB '*:*:*' AND couleur NOT GLOB '*--*' AND couleur NOT GLOB '*-')),
                                                     -- une référence « <famille>:<id> » d'une couleur de la palette (lib/palette-css.mjs#FAMILLES_DE_LA_PALETTE ;
                                                     -- id = celui de sa classe CSS, lib/palette-css.mjs#idDeCouleur) ou « #rrggbb » (minuscules) ; NULL : aucune
  icone      TEXT CHECK (icone IS NULL OR (icone GLOB '[a-z]*:[a-z0-9]*' AND icone NOT GLOB '*[^a-z0-9:-]*' AND icone NOT GLOB '*[^a-z]*:*' AND icone NOT GLOB '*:*:*' AND icone NOT GLOB '*--*' AND icone NOT GLOB '*-')),
                                                     -- une référence « <famille>:<id> » d'une icône du site ; NULL : aucune
  CHECK (id = type || '/' || slug)
) STRICT;

CREATE INDEX page_type_titre ON page (type, titre_cle);   -- liste d'une catégorie triée par titre

CREATE INDEX page_titre_cle  ON page (titre_cle);         -- recherche d'une page par son titre normalisé

CREATE INDEX page_slug       ON page (slug);              -- recherche d'une page par son slug (vue cle_page)

CREATE INDEX page_statut     ON page (statut);            -- masquer les pages d'exemple, lister les « verified »

CREATE INDEX page_origine    ON page (origine);           -- « supprime et réimporte cette famille »

CREATE UNIQUE INDEX page_ancre_mot_cle ON page (mot_cle_id) WHERE mot_cle_id IS NOT NULL;   -- un mot-clé ancre au plus une page (R309) ; clé étrangère

-- Alias d'une page (frontmatter `aliases`) : autres noms utilisables dans [[ ]]. `texte` garde l'écriture d'origine ;
-- `cle` est sa forme normalisée (casse, accents, apostrophes ignorés), celle qui sert à retrouver la page (vue cle_page).
CREATE TABLE alias (
  page_id TEXT    NOT NULL REFERENCES page(id) ON DELETE CASCADE,
  ordre   INTEGER NOT NULL CHECK (ordre >= 0),       -- rang dans la liste `aliases:` (0 = premier) : l'ordre est conservé
  texte   TEXT    NOT NULL CHECK (length(texte) > 0),
  cle     TEXT    NOT NULL CHECK (cle NOT GLOB '*[^a-z0-9-]*' AND cle NOT GLOB '*--*' AND cle NOT GLOB '-*' AND cle NOT GLOB '*-'),                          -- normalize(texte), calculé par l'importeur ; client/scripts/db-derive.mjs le vérifie
  PRIMARY KEY (page_id, ordre),
  UNIQUE (page_id, texte)
) STRICT, WITHOUT ROWID;

CREATE INDEX alias_cle   ON alias (cle);

-- Les anciennes adresses d'une page (décision R316, migration 0133) : une ligne par adresse que la page a eue, telle que `cheminDePage` la donnait, relative à la
-- racine du site et sans barre initiale (« capacites/anansi-anti-corps/ », « metiers/#metier-forgeron » : la forme des clés de data-renvois). Elle mène toujours à
-- la page vivante (la page 404 en fait un renvoi) ; elle part avec sa page (ON DELETE CASCADE). Écrite par le service au renommage, jamais à la main. Pas d'index
-- UNIQUE entre pages : l'unicité des adresses est un contrôle du contenu (service et db:check). Même idée que mot_cle_ancienne_cle.
CREATE TABLE page_ancienne_adresse (
  adresse TEXT NOT NULL PRIMARY KEY CHECK (length(adresse) > 0 AND adresse NOT GLOB '/*' AND (adresse GLOB '*/' OR adresse GLOB '*#*')),   -- 'capacites/x/' ou 'metiers/#metier-x'
  page_id TEXT NOT NULL REFERENCES page(id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
CREATE INDEX page_ancienne_adresse_page ON page_ancienne_adresse (page_id);

-- Vocabulaire des mots-clés, devenu un glossaire : un mot-clé = son id, son libellé et sa définition (migrations 0043 et 0056). Demandes du
-- propriétaire : en mode modification, « supprimer / ajouter / modifier des mots clés » (page Glossaire, /regles/glossaire/) ; une suppression le retire de tous les
-- endroits qui le citent (0043 : les pages qui le portent, page_tag, par ON DELETE CASCADE) ; le 2026-10-16, la refonte en glossaire (0056) :
-- `description` est la définition, texte simple, balises du glossaire comprises (forme canonique) ; NULL : pas encore décrit. Dans un texte
-- (corps d'une page, bloc d'un panneau de règles, définition…), le mot-clé n'est jamais repéré tout seul : une balise explicite le cite, « {{<ref>}} » (le mot-clé en gras, sa définition en infobulle),
-- « {{<ref>|<texte>}} » (un autre texte affiché) ou « {{<ref>:}} » (« mode complet » : le libellé, « : », la définition) ; <ref> est l'id ou
-- l'écriture du mot-clé, le service enregistre la forme canonique par l'id (« {{<id>|<texte>}} », « {{<id>:}} ») ; le rendu est celui du site.
-- Depuis la migration 0113, la forme canonique cite la clé (mot_cle.cle) ; depuis la 0115, <ref> peut aussi être un synonyme (mot_cle_synonyme).
-- Ces balises ne sont PAS des clés étrangères : à la suppression d'un mot-clé, le service les retire des textes (à la fusion, il les recible vers
-- le mot-clé qui reçoit) par le chemin normal d'une modification, et db:check contrôle qu'aucune ne vise un mot-clé absent (règle du site).
-- Depuis 0056, le vocabulaire ne garde que les mots-clés dont le site se sert pour ranger ses pages (client/src/lib/mots-cles.mjs#MOTS_CLES_PROTEGES)
-- et ceux du glossaire ; les autres ont été retirés des pages. Un mot-clé existe ici même sans page (créé sur le site de dev). Il est posé sur les
-- pages (page_tag) et, en étiquette, sur les sorts (sort_mot_cle, migration 0067 : décision R114 ; sans cascade : un mot-clé qui étiquette un sort
-- ne se supprime pas) ; les événements de la chronologie ont leurs catégories (categorie_chronologie). Jusqu'à la migration 0113 (plus bas) :
-- id = normalize(libelle) à la création, puis FIGÉ : un renommage ne change que `libelle` (et `libelle_cle`), les liens restent ; un id n'est jamais réutilisé (historique du site), sauf ceux
-- des 400 mots-clés que la migration 0056 a retirés, qui peuvent resservir (une nouvelle entrée du glossaire « Feu » reprend `feu`, et l'ancienne
-- adresse /recherche/?mot-cle=feu mène à elle : voulu). libelle_cle = normalize(libelle) : les écritures « espace/temps », « espace temps » et
-- « espace-temps » sont UN seul mot-clé. Pas de provenance : dictionnaire partagé (comme `source`).
-- Le vocabulaire est celui du site de dev (le service le crée et le modifie : serveur/edition.mjs) : un import ne CRÉE jamais de mot-clé (0056). Les
-- importeurs (tools/db/maverick.py#mot_cle, pages_md.py) cherchent un libellé par libelle_cle et ne posent qu'un mot-clé qui existe (une écriture
-- inconnue n'est pas posée) ; aucun import ne supprime un mot-clé, ni ne repose une écriture que le site a renommée,
-- fusionnée ou supprimée (historique_modification : tools/db/maverick.py#mot_cle). Le 2026-11-05, le Lexique du guide (page « Lexique », retirée)
-- est devenu des mots-clés (migration 0090, demande du propriétaire : « Toutes les informations comprises dedans doivent être converties en
-- mot-clés ») : une entrée = un mot-clé, un doublon fusionné dans le mot-clé existant (id gardé), un renvoi (« voir … ») = une définition qui cite
-- l'autre mot-clé ; l'abréviation que l'entrée écrivait (« AM », « INI ») était la colonne `abreviation`, devenue un synonyme (migration 0115,
-- R233 (7) : mot_cle_synonyme). « CR » y a rejoint « Corruption » (réponse du propriétaire : « Fusionner dans Corruption ») : l'id `cr` n'existe
-- plus, « CR » est un synonyme de `corruption`.
-- Le 2026-11-06, les liens des textes sont devenus des balises (migration 0098, générée par client/scripts/liens-en-mots-cles.mjs ; réponses du
-- propriétaire : `couleur` et `url`, « NULL par défaut, ajoutées en dernier », « URL interne seulement » ; les [[…]] et les liens Markdown internes
-- [texte](/…) deviennent des balises ; un mot-clé par page visée, libellé = titre de la page, url = son adresse, sans définition ni abréviation ; un
-- mot-clé existant de même écriture garde id et définition et ne reçoit que l'url, « alignement », « artisanat », « bouclier », « ceinture »,
-- « codex » (« Le mot-clé existant prend l'URL ») ; 13 pages ou routes fondues dans un mot-clé existant qui prend leur url, sans mot-clé nouveau,
-- les balises gardant le texte affiché (« Fusionner dans l'existant » : « posture », « mode-hyper », « classe », « race », « metier », « tenaille »,
-- « des »… : client/scripts/liens-en-mots-cles.mjs#FUSIONS_DANS_L_EXISTANT) ; « il ne faut pas de changement par rapport à avant en terme de résultat. Tu feras donc en sorte
-- que le mot clé reprenne la couleur de la page d'avant » ; « Un mot-clé par page colorée » ; une route sans page (/fiche/, /magies/…) a le mot-clé
-- du libellé de son menu ; homonymes race/classe : « La race garde le nom », la classe prenait le suffixe de classe, retiré par R232 (4)).
-- Les pages d'exemple gardent leurs liens ; lib/liens-en-mots-cles.mjs#convertirLesLiens convertit un texte avec la table du registre de la migration.
-- Le 2026-11-08, identifiant entier, clé et catégories (migration 0113, demande du propriétaire : « ID devrait être un nombre ou un GUID », « Libelle
-- ne devrai pas être unique », « Libelle_cle devrai être renommée Key », « la table Keyword_category qui liste toutes les catégories possibles de
-- mots clés » ; réponses : un entier auto-incrémenté ; noms français mot_cle, categorie_mot_cle, cle ; les 13 classes raciales suffixées de R191
-- redeviennent « X » avec la catégorie Classe). `id` est un entier attribué à la création, jamais réutilisé ni changé ; les 407 mots-clés d'avant ont reçu 1 à 407
-- dans l'ordre de leur ancien id texte, les 40 ajoutés par les migrations 0111 et 0112 de dev après les autres (registre
-- data/migrations/0113-mots-cles-id-entier.json). `cle` remplace libelle_cle : c'est ce que citent les
-- balises « {{<cle>}} » et l'adresse /recherche/?mot-cle=<cle>, et elle SUIT le libellé et les catégories (réponse du propriétaire : chaque renommage
-- ou changement de catégorie réécrit les textes qui citent le mot-clé). Règle (réponse du propriétaire) : sans homonyme, cle = normalize(libelle) ;
-- des homonymes (même normalize(libelle)) ont chacun au moins une catégorie propre face à chacun des autres (refusés : un homonyme sans catégorie,
-- ou dont les catégories sont incluses dans celles d'un autre, sauf si son parent le distingue : R309), et chacun a pour clé normalize(libelle) suivi, après un tiret, du normalize du
-- libellé de chacune de SES catégories qui n'est pas commune à tous ses homonymes, dans l'ordre croissant de l'id de catégorie (« namazu-race »,
-- « namazu-classe »), puis, pour un homonyme de même type, du normalize du nom de son parent (la magie d'un sort ancré : « contre-sort-arcane », R309) ; une clé déjà prise est refusée. Refus du service et de db:check ; référence de la règle :
-- tools/db/maverick.py#cles_des_mots_cles. Aucun écart admis depuis la migration 0114 (catégories assignées, R232 (7) : les 13 races homonymes
-- des classes raciales, sans catégorie à la 0113, ont reçu Race et la clé « x-race », la classe garde « x-classe »). Le libellé
-- n'est plus unique : une écriture que portent plusieurs homonymes est ambiguë, la saisie écrit alors la clé. Une clé quittée (renommage,
-- catégorie changée, ancien id texte) mène encore au mot-clé par mot_cle_ancienne_cle.
-- Le 2026-11-28, le retrait des colonnes (migration 0136 ; chantier 4 des mots-clés, docs/chantier-retrait-des-colonnes.md) : le mot-clé ne porte plus
-- ni nom (libelle), ni adresse (url), ni définition (description), ni couleur, ni icône. Ces cinq valeurs se lisent sur son ÉLÉMENT : sa page
-- (page.mot_cle_id : page.titre, l'adresse de la page, page.definition, page.couleur, page.icone), sinon son sort (sort.mot_cle_id : sort.nom, la place
-- du sort dans la page de sa magie ; ni définition, ni couleur, ni icône), sinon son repère (repere : nom, adresse, definition, couleur, icone). Un
-- mot-clé a un repère si et seulement s'il n'a ni page ni sort. Ce qui précède, quand il parle du libellé, de l'adresse, de la définition, de la couleur
-- ou de l'icône d'un mot-clé, parle depuis lors de ceux de son élément ; le code les lit par client/src/lib/mots-cles-db.mjs#lireUnMotCle et
-- client/src/lib/mots-cles-db.mjs#motsClesDeLaBase, le SQL par la vue v_mot_cle (sans l'adresse, qui ne se calcule pas en SQL pour une page).
CREATE TABLE mot_cle (
  id          INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),             -- entier attribué à la création (le suivant), FIGÉ, jamais réutilisé (migration 0113)
  cle         TEXT    NOT NULL UNIQUE CHECK (length(cle) > 0 AND cle NOT GLOB '*[^a-z0-9-]*' AND cle NOT GLOB '*--*' AND cle NOT GLOB '-*' AND cle NOT GLOB '*-'),
                                                                 -- la clé citée par les balises et les adresses : normalize du nom de l'élément, suivi des
                                                                 -- catégories qui distinguent un homonyme (règle plus haut) ; recalculée à chaque
                                                                 -- renommage ou changement de catégorie ; client/scripts/db-check.mjs la vérifie.
                                                                 -- Migration 0113 (remplace libelle_cle, à sa place)
  verrou      INTEGER NOT NULL DEFAULT 0 CHECK (verrou IN (0,1)),  -- 1 : le mot-clé est verrouillé (décisions R218, R219) ; le site de dev n'en modifie aucun champ
                                                                 -- (libellé, définition, synonymes (R233 (6)), adresse, couleur) et ne le supprime pas, ni par
                                                                 -- fusion dans un autre ; il se pose, se cite et reçoit une fusion. Aucune route n'écrit
                                                                 -- verrou : il ne change que par une migration (« seul un admin », à venir). 0 par défaut :
                                                                 -- un mot-clé créé plus tard n'est pas verrouillé (R219 (5)), sauf race-hybride (R220 (2)).
                                                                 -- Le rejeu du journal ne le contrôle pas (R219 (6)). Migration 0110
  monnaie_id  TEXT    UNIQUE REFERENCES monnaie(id) ON DELETE SET NULL,
                                                                 -- la monnaie dont c'est le mot-clé (« ricken-de-fer » -> 'rf') ; NULL : aucune. Avant la
                                                                 -- 0113, un mot-clé de monnaie avait pour id celui de sa monnaie (R183 : reconnu à cet
                                                                 -- id, jamais à son abréviation) : ce lien est cette colonne. Aucune route ne l'écrit.
                                                                 -- Supprimer la monnaie (le rejeu d'un ancien lot, R220 (1)) garde le mot-clé, qui n'est
                                                                 -- plus celui d'une monnaie (SET NULL). Migration 0113
  categorie_id INTEGER NOT NULL REFERENCES categorie_mot_cle(id) ON DELETE RESTRICT
                                                                 -- le type du mot-clé : sa seule catégorie (R309 (13) « Un seul type par mot-clé »). Une
                                                                 -- catégorie qui range encore un mot-clé ne se supprime pas (RESTRICT). Migration 0137
                                                                 -- (remplace la table mot_cle_categorie, une ligne par mot-clé) ; la clé d'un homonyme
                                                                 -- suit ce type, comme elle suivait sa seule catégorie
) STRICT;
CREATE INDEX mot_cle_par_categorie ON mot_cle (categorie_id);   -- les mots-clés d'une catégorie ; contrôle du RESTRICT


-- Les catégories des mots-clés (migration 0113, demande du propriétaire : « la table Keyword_category qui liste toutes les catégories possibles de
-- mots clés (ID + libelle) », « Il sera possible d'en ajouter par la suite ») : un vocabulaire géré sur le site de dev (ajout, renommage, suppression
-- d'une catégorie vide). Les 11 premières, dans l'ordre des réponses du propriétaire (ids 1 à 11) : Règles, Magie, Race, Combat, Fiche de personnage,
-- Classe, Équipement, Événement, Objet légendaire, puis Métier et Bestiaire. id entier attribué à la création, figé, jamais réutilisé. Deux catégories n'ont jamais la même
-- écriture (libelle_cle, comme categorie_chronologie) : le normalize du libellé entre dans la clé d'un mot-clé homonyme (mot_cle.cle).
CREATE TABLE categorie_mot_cle (
  id          INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),
  libelle     TEXT    NOT NULL UNIQUE CHECK (length(libelle) > 0),
  libelle_cle TEXT    NOT NULL UNIQUE CHECK (length(libelle_cle) > 0 AND libelle_cle NOT GLOB '*[^a-z0-9-]*' AND libelle_cle NOT GLOB '*--*' AND libelle_cle NOT GLOB '-*' AND libelle_cle NOT GLOB '*-')
                                                     -- normalize(libelle) ; client/scripts/db-check.mjs le vérifie
) STRICT;

-- Le type d'un mot-clé est sa colonne mot_cle.categorie_id (migration 0137, chantier 4 des mots-clés, lot 2 : docs/chantier-type-et-synonymes.md ; R309 (13)).
-- Avant elle, une table de liaison mot_cle_categorie (migrations 0113 et 0114 : « La colonne Category des Keyword serai une liste des ID » ; à la 0113,
-- seules les 13 classes raciales avaient la catégorie Classe, la 0114 a assigné celles des autres, R232 (7), registre
-- data/migrations/0114-mots-cles-categories-assignees.json) en donnait une ligne par mot-clé. Les lots déposés avant la 0137 la nomment encore : le
-- service la traduit vers la colonne (mot_cle_categorie reste une table LOGIQUE des lots).

-- Les clés qu'un mot-clé a quittées (migration 0113 ; « une correspondance des anciennes clés est bienvenue ») : une balise d'un ancien lot du journal
-- ou une ancienne adresse /recherche/?mot-cle=<clé> mène encore à lui. La clé courante (mot_cle.cle) se cherche d'abord, puis celle-ci. À la migration,
-- les anciens ids texte qui ne sont pas la nouvelle clé : 'pp', 'rf', 'ro', 'attaque-et-defense', 'attaquer-et-se-defendre',
-- 'reussites-echecs-et-critiques' (la clé suit le libellé : « pierre-precieuse », « se-defendre »…) ; à la 0114, les
-- 13 clés des races devenues « x-race » (« orios »…) ; le service y ajoute la
-- clé quittée à chaque renommage ou changement de catégorie, et retire celle qui redevient la clé courante d'un mot-clé. Supprimer le mot-clé retire
-- ses lignes (ON DELETE CASCADE). La correspondance figée des 407 anciens ids, pour le rejeu des lots d'avant la 0113, est le registre
-- data/migrations/0113-mots-cles-id-entier.json.
CREATE TABLE mot_cle_ancienne_cle (
  cle        TEXT    NOT NULL PRIMARY KEY CHECK (length(cle) > 0 AND cle NOT GLOB '*[^a-z0-9-]*' AND cle NOT GLOB '*--*' AND cle NOT GLOB '-*' AND cle NOT GLOB '*-'),
  mot_cle_id INTEGER NOT NULL REFERENCES mot_cle(id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
CREATE INDEX mot_cle_ancienne_cle_mot_cle ON mot_cle_ancienne_cle (mot_cle_id);

-- Le repère d'un mot-clé (migration 0135 ; chantier 4 des mots-clés, « le retrait des colonnes », docs/chantier-retrait-des-colonnes.md §2) : l'élément
-- d'un mot-clé que ne désigne ni une page (page.mot_cle_id) ni un sort (sort.mot_cle_id). Il mène à un endroit du site qui n'est pas une ligne de la
-- base (une rubrique, une page calculée, une section de page), ou nomme une notion dont le nom attend un arbitrage. Une ligne par mot-clé au plus
-- (mot_cle_id est la clé primaire) ; supprimer le mot-clé retire son repère (ON DELETE CASCADE). Les contraintes de `adresse`, `definition`, `couleur`
-- et `icone` sont celles qu'avaient les colonnes url, description, couleur et icone du mot-clé, recopiées. Qu'un mot-clé à repère n'ait ni page ni sort
-- ne se lit pas dans un CHECK : le service le refuse à l'écriture d'un lot (client/serveur/edition-mots-cles.mjs#refusDuRepere) et db:check le contrôle.
-- Depuis la migration 0136, le repère FAIT FOI : les colonnes du mot-clé sont retirées, tout mot-clé sans page ni sort a le sien (la migration l'a posé
-- depuis les colonnes), aucun autre n'en a ; son nom, sa définition et le reste se lisent par client/src/lib/mots-cles-db.mjs#lireUnMotCle et la vue
-- v_mot_cle.
CREATE TABLE repere (
  mot_cle_id INTEGER NOT NULL PRIMARY KEY REFERENCES mot_cle(id) ON DELETE CASCADE,   -- le mot-clé dont c'est l'élément
  nom        TEXT    NOT NULL CHECK (length(nom) > 0),          -- le nom du mot-clé (l'écriture affichée) : ce qu'était la colonne libelle du mot-clé
  adresse    TEXT    CHECK (adresse IS NULL OR (adresse GLOB '/*' AND adresse NOT GLOB '//*' AND adresse NOT GLOB '*[^!-~]*' AND instr(adresse, '\') = 0)),
                                                                 -- l'adresse où mène le mot-clé : interne, relative à la racine du site, sans le préfixe de
                                                                 -- déploiement (« /classes/ », « /fiche/ ») ; NULL : aucune. Ce qu'était la colonne url du mot-clé
  definition TEXT    CHECK (definition IS NULL OR length(definition) > 0),   -- la définition du glossaire ; NULL : pas encore décrit. Ce qu'était sa colonne description
  couleur    TEXT    CHECK (couleur IS NULL OR couleur GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]' OR (couleur GLOB '[a-z]*:[a-z0-9]*' AND couleur NOT GLOB '*[^a-z0-9:-]*' AND couleur NOT GLOB '*[^a-z]*:*' AND couleur NOT GLOB '*:*:*' AND couleur NOT GLOB '*--*' AND couleur NOT GLOB '*-')),
                                                                 -- une référence « <famille>:<id> » de la palette ou « #rrggbb » ; NULL : aucune. Ce qu'était sa colonne couleur
  icone      TEXT    CHECK (icone IS NULL OR (icone GLOB '[a-z]*:[a-z0-9]*' AND icone NOT GLOB '*[^a-z0-9:-]*' AND icone NOT GLOB '*[^a-z]*:*' AND icone NOT GLOB '*:*:*' AND icone NOT GLOB '*--*' AND icone NOT GLOB '*-'))
                                                                 -- une référence « <famille>:<id> » d'une icône du site ; NULL : aucune. Ce qu'était sa colonne icone
) STRICT;

-- Les synonymes d'un mot-clé (décision R233, migration 0115, table mot_cle_synonyme ; demande du propriétaire : « Il faudra aussi prévoir plieurs labelles
-- secondaires pour les cas des tages avec des synonymes (exemple : Action bonus / Action rapide / Instant Cast) »), tenus depuis la migration 0137 (chantier 4
-- des mots-clés, lot 2 : docs/chantier-type-et-synonymes.md ; R309 (14) « Synonymes, couleurs et icônes passent sur l'élément ; rien n'est perdu ») par l'ÉLÉMENT
-- du mot-clé : exactement un de page_id (sa page), sort_id (son sort) ou repere_id (son repère, la clé primaire de repere). Ses libellés secondaires (aucun, un
-- ou plusieurs) servent à la saisie d'une balise, à la recherche et à l'affichage (« Aussi appelé », R233 (8)) ; la clé du mot-clé n'en dépend pas (R232 (2)).
-- Une balise saisie par un synonyme s'enregistre « {{<clé>|<synonyme>}} » et affiche le synonyme (R233 (2)) ; le libellé principal reste celui de l'infobulle,
-- du Glossaire et des étiquettes (R233 (3)). L'abréviation (colonne mot_cle.abreviation, migrations 0090 à 0114, R183 (2)) est un synonyme parmi d'autres
-- (R233 (7)) ; la table monnaie garde la sienne. « Action bonus » et « Action rapide » sont fondus dans « Instant Cast », dont ils sont les synonymes, après
-- « IC » (R233 (5)). Le verrou du mot-clé (R218) couvre ses synonymes (R233 (6)). Unicité (R233 (4)) : deux synonymes, du même mot-clé ou de deux, n'ont
-- jamais la même écriture normalisée (libelle_cle UNIQUE, globale : une seule table pour les trois sortes d'élément) ; le reste de la règle (un synonyme
-- n'égale, après normalize, ni le libellé ni la clé d'un autre mot-clé, ni le libellé de son propre mot-clé) compare au libellé d'un mot-clé, qui n'a pas de
-- colonne normalisée : client/scripts/db-check.mjs et le service le vérifient. Le synonyme suit son élément : supprimer la page, le sort ou le repère le retire
-- (ON DELETE CASCADE) ; le service l'emporte avec la définition quand le mot-clé change d'élément (un synonyme ne part jamais quand son mot-clé survit).
-- Le mot-clé d'un synonyme se lit par la vue v_mot_cle_synonyme (section 12) ou client/src/lib/mots-cles-db.mjs#elementDuSynonyme. Les lots déposés avant la
-- 0137 nomment encore mot_cle_synonyme : le service la traduit vers cette table (mot_cle_synonyme reste une table LOGIQUE des lots).
CREATE TABLE synonyme (
  id          INTEGER NOT NULL PRIMARY KEY CHECK (id >= 1),          -- entier attribué à la création, figé (celui qu'avait la ligne de mot_cle_synonyme)
  page_id     TEXT    REFERENCES page(id) ON DELETE CASCADE,         -- la page du mot-clé (page.mot_cle_id)
  sort_id     TEXT    REFERENCES sort(id) ON DELETE CASCADE,         -- ou son sort (sort.mot_cle_id)
  repere_id   INTEGER REFERENCES repere(mot_cle_id) ON DELETE CASCADE,   -- ou son repère
  libelle     TEXT    NOT NULL CHECK (length(libelle) > 0),          -- l'écriture telle qu'enregistrée (« AM », « Nat. », « Action bonus »)
  libelle_cle TEXT    NOT NULL UNIQUE CHECK (length(libelle_cle) > 0 AND libelle_cle NOT GLOB '*[^a-z0-9-]*' AND libelle_cle NOT GLOB '*--*' AND libelle_cle NOT GLOB '-*' AND libelle_cle NOT GLOB '*-'),
                                                     -- normalize(libelle) ; client/scripts/db-check.mjs le vérifie
  ordre       INTEGER NOT NULL CHECK (ordre >= 0),   -- rang parmi les synonymes du mot-clé (0 = premier) ; sans UNIQUE, pour échanger deux places
                                                     -- dans un même lot : à égalité, l'id départage
  CHECK ((page_id IS NOT NULL) + (sort_id IS NOT NULL) + (repere_id IS NOT NULL) = 1)   -- un seul élément par synonyme
) STRICT;
CREATE INDEX synonyme_page ON synonyme (page_id, ordre);       -- les synonymes d'une page, dans l'ordre ; contrôle de la cascade
CREATE INDEX synonyme_sort ON synonyme (sort_id, ordre);       -- ceux d'un sort
CREATE INDEX synonyme_repere ON synonyme (repere_id, ordre);   -- ceux d'un repère

-- Mots-clés d'une page (frontmatter `tags`, dans l'ordre) : l'écriture est celle du vocabulaire (mot_cle.libelle ; jusqu'à la migration 0043, chaque page
-- gardait la sienne). Supprimer un mot-clé retire ses lignes (ON DELETE CASCADE : le service les note une à une ; au rejeu du journal, clés coupées, la
-- cascade retire aussi celles des pages d'exemple, absentes de la base du site de dev). La migration 0056 a retiré des pages les mots-clés qu'elle a
-- retirés du vocabulaire (les ordres des autres ne changent pas : un trou reste).
CREATE TABLE page_tag (
  page_id TEXT    NOT NULL REFERENCES page(id) ON DELETE CASCADE,
  ordre   INTEGER NOT NULL CHECK (ordre >= 0),       -- rang dans la liste `tags:` (un mot-clé supprimé laisse un trou : l'ordre des autres ne change pas)
  tag_id  INTEGER NOT NULL REFERENCES mot_cle(id) ON DELETE CASCADE,   -- mot_cle.id (entier depuis la migration 0113)
  PRIMARY KEY (page_id, ordre),
  UNIQUE (page_id, tag_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX page_tag_tag ON page_tag (tag_id);      -- /recherche/?mot-cle=<cle> : toutes les pages d'un mot-clé

-- Fichier Google cité par une source (migration 0184, chantier 15, constat A6) : un document (`doc`) ou un classeur (`sheet`), une ligne par fichier.
-- Il se dit par son identifiant Google (source par adresse) OU par son titre (source par libellé « Google Sheet « Les races », onglet « Elfe » ») : l'appariement
-- titre <-> identifiant n'est PAS dans la source, il n'est pas déduit (un seul des deux est renseigné). Extraits mécaniques du texte, jamais une interprétation.
CREATE TABLE classeur (
  id        INTEGER PRIMARY KEY,
  genre     TEXT NOT NULL CHECK (genre IN ('doc', 'sheet')),   -- « Google Doc » / « Google Sheet », ou /document/d/ / /spreadsheets/d/
  google_id TEXT UNIQUE,                                       -- identifiant du fichier Google extrait de l'URL (clé `id` de sources/sources.json)
  titre     TEXT CHECK (titre IS NULL OR length(titre) > 0),   -- titre du fichier cité par « Google Doc|Sheet « … » »
  UNIQUE (genre, titre),
  CHECK ((google_id IS NULL) <> (titre IS NULL))
) STRICT;

-- Provenance au niveau de la page : une entrée de frontmatter `sources` = une ligne (texte exact).
-- Deux natures : une URL (https://docs.google.com/…) ou un libellé (« Google Sheet « Invocation », onglet « Appel aux golems » »).
-- L'appariement libellé <-> URL n'est PAS dans la source (un libellé peut précéder plusieurs URL) : il n'est pas déduit.
-- Le fichier cité est dans `classeur` (classeur_id : NULL pour une source qui ne cite aucun fichier Google), ses onglets dans `source_onglet`.
CREATE TABLE source (
  id          TEXT NOT NULL PRIMARY KEY,            -- 'google-doc:<id>' | 'google-sheet:<id>' | 'url:<url>' | 'ref:<normalize(texte)>'
  nature      TEXT NOT NULL CHECK (nature IN ('url', 'libelle')),
  texte       TEXT NOT NULL UNIQUE,                 -- entrée exacte de `sources:`
  url         TEXT CHECK ((nature = 'url') = (url IS NOT NULL)),    -- = texte pour une URL, NULL sinon
  classeur_id INTEGER REFERENCES classeur(id)       -- le fichier Google cité, sinon NULL
) STRICT;

CREATE INDEX source_classeur ON source (classeur_id);   -- les sources d'un classeur ; clé étrangère

-- Onglets cités par une source (« onglet(s) « … » »), un par ligne, dans l'ordre du texte.
CREATE TABLE source_onglet (
  source_id TEXT    NOT NULL REFERENCES source(id) ON DELETE CASCADE,
  ordre     INTEGER NOT NULL CHECK (ordre >= 0),
  onglet    TEXT    NOT NULL CHECK (length(onglet) > 0),
  PRIMARY KEY (source_id, ordre)
) STRICT, WITHOUT ROWID;

CREATE TABLE page_source (
  page_id   TEXT    NOT NULL REFERENCES page(id) ON DELETE CASCADE,
  ordre     INTEGER NOT NULL CHECK (ordre >= 0),     -- rang dans la liste `sources:`
  source_id TEXT    NOT NULL REFERENCES source(id),
  PRIMARY KEY (page_id, ordre),
  UNIQUE (page_id, source_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX page_source_source ON page_source (source_id);

-- Page d'un élément typé (chantier 6 « Page ↔ élément ») : elle se dit une fois, par la structure de l'élément, et se lit par la vue v_page_entite
-- (section 12), l'unique forme depuis le retrait de la table page_entite (migration 0159). Convention d'id : l'entité qui a SA page réutilise l'id de la
-- page (principale = 1) ; une sous-entité a l'id '<id de la page qui la contient>#<sorte>:<slug>' (principale = 0).
-- Exception : les postures (« guide/postures#posture:… », ids figés) sont rattachées à guide/les-postures, qui affiche leur tableau, depuis le retrait de
-- la page guide/postures (migration 0094) ; la voie « page_table » les y rattache. De même, les trois textes du Mode Hyper (mode_texte,
-- « guide/liste-des-effets-mode-hyper#texte:… », ids figés) sont rattachés à guide/le-mode-hyper depuis le retrait de la page « Liste des effets mode
-- hyper » (migration 0095), par leur colonne page_id. db:check contrôle leur page par la table de ces préfixes retirés
-- (client/serveur/controles-du-contenu.mjs#PAGES_DES_PREFIXES_RETIRES).

-- Page constante d'une table (migration 0157) : les tables dont toutes les lignes pointent la même page (armure, arme, bouclier, peuple, objet_depart…, 32 tables
-- en 2026-12-15) la disent ici, une fois, au lieu d'une ligne par élément (page_entite, retirée en 0159). `entite_table` n'est pas une clé étrangère (SQLite ne vise pas une table variable) : db:check vérifie que (entite_table, entite_id) existe.
CREATE TABLE page_table (
  entite_table TEXT NOT NULL PRIMARY KEY CHECK (length(entite_table) > 0 AND entite_table NOT GLOB '*[^a-z_]*'),
  page_id      TEXT NOT NULL REFERENCES page(id)
) STRICT;
CREATE INDEX page_table_page ON page_table (page_id);   -- clé étrangère

-- Panneaux de règles : l'encart replié en tête de chaque page de l'équipement (migration 0056). Pages /ressources/armes/, /ressources/armures/,
-- /ressources/bouclier/, /ressources/accessoires/, et sous-onglet Bâtons magiques (#batons-magiques) de la page Ceinture /ressources/objets-a-la-ceinture/
-- (client/src/lib/equipement.mjs#PAGES_SERVIES_PAR_L_EQUIPEMENT) ; jusqu'au 2026-10-29, les onglets de la page /ressources/equipement/, éclatée en ces
-- pages. Demandes du propriétaire du 2026-10-16, pour les onglets Armes, Armures, Boucliers, Bâtons magiques et Accessoires : sans chapeau (la première phrase n'est plus répétée au-dessus du
-- panneau), un titre et un contenu qui se modifient sur le site de dev, un contenu qui peut comprendre des tuiles (insérées et modifiées en mode
-- modification). À la création, le texte des blocs est COPIÉ, jamais réécrit, des règles que le site tirait du corps de la page (page.corps_md, qui
-- reste tel quel : la trace de l'import, pour la recherche) ; depuis, le site de dev en est la source. Pas de provenance (origine, source_ref :
-- feuille de route, retirées à la 1.0).
CREATE TABLE panneau_regles (
  id      TEXT NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),   -- l'id de sa page ou de son sous-onglet
                                                     -- ('armes', 'armures', 'boucliers', 'batons-magiques', 'accessoires')
  titre   TEXT NOT NULL CHECK (length(titre) > 0),   -- le titre du panneau replié
  page_id TEXT NOT NULL REFERENCES page(id)          -- la page dont le texte se lit (contexte des [[liens]], recherche) : 'ressources/armes'…
) STRICT;

CREATE INDEX panneau_regles_page_fk ON panneau_regles (page_id);

-- Un bloc d'un panneau, dans l'ordre de lecture : du texte (tuile = 0), qui suit les colonnes du panneau, ou une tuile (tuile = 1 : encadrée, titre
-- facultatif). `texte` : le Markdown des pages ([[liens]], gras, listes, monnaies…), balises du glossaire comprises (« {{<id>}} »,
-- « {{<id>|<texte>}} », « {{<id>:}} » : mot_cle) ; une tuile qui n'écrit que « {{recharge-longue:}} » montre la définition du mot-clé en mode complet.
CREATE TABLE panneau_regles_bloc (
  panneau_id TEXT    NOT NULL REFERENCES panneau_regles(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),     -- identifiant du bloc dans son panneau, jamais redonné (un bloc créé prend le plus grand + 1, journal
                                                     -- et historique compris)
  ordre      INTEGER NOT NULL CHECK (ordre >= 1),    -- place de lecture ; pas UNIQUE : déplacer un bloc échange deux ordres dans un même lot (à égalité, le rang)
  tuile      INTEGER NOT NULL CHECK (tuile IN (0, 1)),   -- 1 : une tuile (encadrée, titre facultatif) ; 0 : du texte qui suit les colonnes
  titre      TEXT    CHECK (titre IS NULL OR length(titre) > 0),   -- le titre d'une tuile ; NULL : sans titre (toujours NULL pour du texte)
  texte      TEXT    NOT NULL CHECK (length(texte) > 0),   -- Markdown des pages, balises du glossaire comprises
  PRIMARY KEY (panneau_id, rang),
  CHECK (tuile = 1 OR titre IS NULL)
) STRICT, WITHOUT ROWID;

CREATE INDEX panneau_regles_bloc_ordre ON panneau_regles_bloc (panneau_id, ordre);   -- les blocs d'un panneau dans l'ordre de lecture (puis le rang, clé de la table)

-- Onglets de la page « Composants » (/ressources/composants/, migration 0057) : un onglet par tableau de la page. Demande du propriétaire du
-- 2026-10-17 : « à l'image de la page d'équipement avoir des onglets pour chaque table. Il faudrait aussi qu'elles soient modifiables et directement
-- liées en base ». Son id est l'ancre de l'onglet et l'id de son panneau, et désigne le tableau qu'il montre (client/src/lib/composants-db.mjs :
-- 'monnaie', 'materiaux', 'gemmes', 'bois', 'fruits', 'ingredients-<catégorie>', 'objets-<section>') : le build s'arrête si un tableau n'a pas son
-- onglet ou un onglet pas son tableau. Le titre et la note se modifient sur le site de dev ; les lignes des tableaux, elles, sont celles de leurs tables
-- (monnaie, ressource, gemme…). Pas de provenance (origine, source_ref : feuille de route, retirées à la 1.0).
CREATE TABLE composant_onglet (
  id     TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),   -- l'ancre de l'onglet
                                                       -- et l'id du panneau de son tableau (client/src/lib/composants-db.mjs#TABLEAUX_DES_COMPOSANTS)
  titre  TEXT    NOT NULL CHECK (length(titre) > 0),     -- le nom de l'onglet
  note   TEXT    CHECK (note IS NULL OR length(note) > 0),   -- le texte au-dessus du tableau ; NULL : sans note
  ordre  INTEGER NOT NULL CHECK (ordre >= 1)             -- place dans la barre d'onglets (pas encore modifiable) ; pas UNIQUE, pour qu'un futur réordonnancement
                                                       -- puisse échanger deux ordres dans un même lot (à égalité, l'id départage)
) STRICT;

-- Annonces placées par le site (migration 0068) : aujourd'hui l'encart « Notre prochaine rencontre IRL » sur l'accueil (/,
-- components/accueil/LiensEtRencontre.astro, depuis le 2026-10-23 ; sur la page Liens jusqu'au 2026-10-22, puis sous le texte de Bienvenue).
-- Demande du propriétaire du 2026-10-18 : « un encart « Notre prochaine rencontre IRL » pour faire la place à une annonce dédiée aux prochaines
-- conventions où Maverick sera présent » ; titre fixe et texte d'attente (« Aucune rencontre annoncée pour le moment. ») écrits par le site
-- (client/src/lib/livres.mjs#LIENS_ET_RENCONTRE.rencontre), l'annonce seule ici, modifiable sur le site de dev et livrée par la mise à jour. Pas de provenance
-- (origine, source_ref : feuille de route, retirées à la 1.0).
CREATE TABLE annonce (
  id    TEXT NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),   -- l'annonce
                                                     -- que le site place ('prochaine-rencontre-irl')
  texte TEXT CHECK (texte IS NULL OR length(texte) > 0)   -- Markdown des pages, balises du glossaire comprises ; NULL : rien d'annoncé (le texte d'attente s'affiche)
) STRICT;

-- Plan des onglets de la rubrique Règles (migration 0091, décisions R184 et R185 : « Fiche de personnage », « Mécaniques générales », « Les combats »,
-- « Exploration », après Découvrir et L'univers, que le site écrit lui-même) : un onglet, son titre, sa place et la page qu'il ouvre. Son menu latéral
-- est la liste de ses entrées (regles_onglet_entree), dans l'ordre de `rang`. Depuis R385 (2026-12-14, qui remplace « Non, fixe » de R184 et
-- R319 (5)), l'édition du site de dev crée un onglet (entité `onglet_des_regles`), change leur ordre et leur page d'ouverture, en plus de leurs entrées et de
-- leur titre (R319 (5), domaine `onglet`) ; aucun onglet ne s'y supprime. Les invariants (jamais vide, ouverture dans l'onglet, ordres sans doublon) se jugent à
-- la fin de l'écriture (serveur/edition-plan.mjs#verifierLesOnglets) ; l'adresse `regles/<id>/` ne suit pas encore le titre, et l'id, figé, ne heurte
-- aucune adresse de page (adresses à plat). La page d'ouverture est une
-- entrée page de l'onglet (clé étrangère composée vers regles_onglet_entree,
-- vérifiée à la fin de la transaction : un onglet et ses entrées s'écrivent ensemble) : déplacer cette page dans un autre onglet, ou la supprimer, est
-- refusé tant qu'une autre page n'ouvre pas l'onglet. Pas de provenance (origine, source_ref : feuille de route, retirées à la 1.0).
CREATE TABLE regles_onglet (
  id                TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
                                                       -- 'fiche-de-personnage', 'mecaniques-generales', 'combats', 'exploration', et ceux que le site de dev crée (R385)
  titre             TEXT    NOT NULL CHECK (length(titre) > 0),   -- le nom de l'onglet (« Les combats ») ; modifiable sur le site de dev (R319 (5))
  ordre             INTEGER NOT NULL CHECK (ordre >= 1),          -- place parmi ces onglets (1 = le premier après L'univers) ; modifiable sur le site de dev (R385) ; pas UNIQUE, pour qu'un
                                                                  -- réordonnancement puisse échanger deux ordres dans un même lot (à égalité, l'id)
  ouverture_page_id TEXT    NOT NULL,                             -- la page montrée à l'adresse de l'onglet, qui n'est pas forcément la première du menu
                                                                  -- (« Fiche de personnage » ouvre sur guide/creer-son-personnage)
  FOREIGN KEY (id, ouverture_page_id) REFERENCES regles_onglet_entree (onglet_id, page_id) DEFERRABLE INITIALLY DEFERRED
) STRICT;

-- Une entrée du menu latéral d'un onglet des Règles, à sa place (`rang`). Trois sortes, exactement une par ligne :
--   * une page (`page_id`, une page `guide/…`) : son titre est celui de la page ; id 'page:<id de la page>' ; une page n'est que dans un onglet (UNIQUE) ;
--   * un lien vers une adresse du site qui n'est pas une page du guide (`libelle` et `adresse`) : « Artisanat » (regles/artisanat/), id 'lien:<adresse
--     sans la barre finale>' ;
--   * une entrée grisée « bientôt » (`libelle` seul) : une puce du propriétaire sans texte encore (R184 (1)) ; aucune aujourd'hui, id 'bientot:<clé>'.
-- `rang` n'est pas UNIQUE dans l'onglet (comme panneau_regles_bloc.ordre) : SQLite contrôle une contrainte UNIQUE ligne par ligne, et un déplacement
-- par glisser-déposer renumérote plusieurs entrées dans un même lot ; à égalité, l'id départage. Retirer une page retire son entrée (ON DELETE CASCADE),
-- sauf la page d'ouverture d'un onglet (regles_onglet). Les entrées se modifient par l'édition du site de dev (choix du propriétaire, lot de l'édition
-- des menus) : leur ordre par glisser-déposer (entrées « bientôt » comprises), l'onglet d'une page, une page des Règles créée (en fin de menu, ou à la
-- place d'une entrée « bientôt » qu'elle remplit) ou supprimée. Pas de provenance (origine, source_ref : feuille de route, retirées à la 1.0).
CREATE TABLE regles_onglet_entree (
  id        TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),
  onglet_id TEXT    NOT NULL REFERENCES regles_onglet(id),
  rang      INTEGER NOT NULL CHECK (rang >= 1),           -- place dans le menu latéral de l'onglet (1 = en haut)
  page_id   TEXT    UNIQUE REFERENCES page(id) ON DELETE CASCADE,   -- la page de l'entrée ; NULL : un lien ou une entrée « bientôt »
  libelle   TEXT    CHECK (libelle IS NULL OR length(libelle) > 0), -- le texte d'un lien ou d'une entrée « bientôt » ; NULL pour une page (son titre)
  adresse   TEXT    CHECK (adresse IS NULL OR (adresse GLOB '[a-z0-9]*/' AND adresse NOT GLOB '*[^a-z0-9/-]*' AND adresse NOT GLOB '*//*')),
                                                          -- l'adresse d'un lien, sans la base ni la barre initiale ('regles/artisanat/') ; NULL sinon
  CHECK ((page_id IS NULL) = (libelle IS NOT NULL)),      -- une page, ou un libellé
  CHECK (adresse IS NULL OR libelle IS NOT NULL),         -- un lien a son libellé
  CHECK (CASE WHEN page_id IS NULL THEN id GLOB 'lien:?*' OR id GLOB 'bientot:?*' ELSE id = 'page:' || page_id END),   -- 'page:<id de la page>', 'lien:…', 'bientot:…'
  CHECK (id NOT GLOB 'lien:*' OR adresse IS NOT NULL),
  CHECK (id NOT GLOB 'bientot:*' OR (adresse IS NULL AND page_id IS NULL)),
  UNIQUE (onglet_id, page_id)                             -- cible de la clé étrangère de la page d'ouverture (regles_onglet)
) STRICT;

-- ====================================================================================================================
-- 2. RÈGLES DE LA FICHE : caractéristiques, compétences, niveaux, constantes, postures (famille « fiche »)
-- Ce que le générateur de fiche lit : `npm run db:export-rules` (design.md, §8) en tire client/src/data/rules.json par des SELECT simples.
-- ====================================================================================================================

-- Les six caractéristiques (Personnage!B18:R19). Valeurs de base, bornes et bonus : voir regle_constante, seuil_niveau et,
-- pour les restrictions par race, race_restriction_carac / v_race_carac_borne (domaine races).
CREATE TABLE caracteristique (
  id         TEXT    NOT NULL PRIMARY KEY,
  nom        TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                       -- « Force » (étiquette de la fiche)
  lettre     TEXT    NOT NULL UNIQUE CHECK (lettre GLOB '[A-Z]'),   -- suffixe des compétences : « Arc (F) » : F V I P S A
  ordre      INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),    -- ordre de la fiche : Force, Volonté, Intelligence, Perception, Social, Agilité
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  mot_cle_id INTEGER REFERENCES mot_cle(id),   -- le mot-clé du glossaire de la caractéristique (migration 0142) ; NULL = pas de mot-clé
  ordre_carte INTEGER CHECK (ordre_carte IS NULL OR ordre_carte BETWEEN 1 AND 6)   -- rang de la caractéristique dans la cellule F.P.V.S.I.A. d'une carte de créature ou de monstre
                                                                                   -- (Force 1, Perception 2, Volonté 3, Social 4, Intelligence 5, Agilité 6), à ne pas confondre avec `ordre`, celui de la fiche (migration 0150, D9)
) STRICT;

CREATE UNIQUE INDEX caracteristique_mot_cle ON caracteristique (mot_cle_id) WHERE mot_cle_id IS NOT NULL;   -- deux caractéristiques n'ont jamais le même mot-clé (migration 0142)

CREATE UNIQUE INDEX caracteristique_ordre_carte ON caracteristique (ordre_carte) WHERE ordre_carte IS NOT NULL;   -- un rang de carte, une caractéristique (migration 0150)

-- Les 30 compétences : 5 par caractéristique (Personnage!B22:B36 et O22:O36). Le libellé de la fiche (« Arme Lourde (F) ») n'est plus stocké (migration 0150, B10) :
-- le service le calcule (nom, puis la lettre de la caractéristique entre parenthèses). « Nat. » et « Acquis » sont saisis par le joueur :
-- ils ne sont pas des données de règle (plafonds : seuil_niveau 'competence_naturel_max' et regle_constante
-- 'competence.acquis_max_par_point_caracteristique').
CREATE TABLE competence (
  id                 TEXT    NOT NULL PRIMARY KEY,          -- normalize(nom) : 'arme-lourde'
  nom                TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),               -- libellé de la fiche sans le suffixe : « Arme Lourde »
  caracteristique_id TEXT    NOT NULL REFERENCES caracteristique(id),
  ordre              INTEGER NOT NULL UNIQUE CHECK (ordre BETWEEN 1 AND 30),   -- ordre de la fiche (blocs de 5 par caractéristique)
  description        TEXT,                                  -- phrase du guide « Compétences » (italiques retirés, [[liens]] conservés) ;
                                                            -- NULL quand le guide ne décrit pas cette compétence. Calme : le guide décrit
                                                            -- « Prouesse », son ancien nom (décision R204, migration 0102) : sa phrase est celle de
                                                            -- Calme ; l'écart des deux noms reste dans ecart_source
  origine            TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref         TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  mot_cle_id INTEGER REFERENCES mot_cle(id)   -- le mot-clé du glossaire de la compétence (migration 0142) ; NULL = pas de mot-clé
) STRICT;

CREATE INDEX competence_caracteristique ON competence (caracteristique_id, ordre);
CREATE UNIQUE INDEX competence_mot_cle ON competence (mot_cle_id) WHERE mot_cle_id IS NOT NULL;   -- deux compétences n'ont jamais le même mot-clé (migration 0142)

-- Table « Expérience / Niveau global » du guide, une ligne par niveau, recoupée avec BDD!G2:H21 (même 20 paliers).
-- Les colonnes typées sont les « Dons » du guide ; NULL = le guide n'écrit pas ce don à ce niveau (pas « 0 »). Pour les cumuls
-- et les valeurs de la fiche à un niveau donné : vue v_niveau.
CREATE TABLE niveau_global (
  niveau                      INTEGER NOT NULL PRIMARY KEY CHECK (niveau BETWEEN 1 AND 20),
  xp_min                      INTEGER NOT NULL UNIQUE CHECK (xp_min >= 0),   -- « Xp nécessaire » = BDD!G « Palier XP » ; niveau = dernier palier <= XP (VLOOKUP approché)
  points_competences          INTEGER CHECK (points_competences > 0),         -- « 100 points de compétences » (niveau 1), 20, ou 40 aux niveaux 5, 10, 15, 20
  points_attributs            INTEGER CHECK (points_attributs > 0),           -- « 15 points d'attributs à répartir »
  caracteristiques_a_repartir INTEGER CHECK (caracteristiques_a_repartir > 0),-- « +1 Caractéristique à répartir » (niveaux 5, 10, 15)
  maximum_naturel_bonus       INTEGER CHECK (maximum_naturel_bonus > 0),      -- « +10 maximum naturel » (niveaux 5 et 10)
  niveaux_classe              INTEGER CHECK (niveaux_classe > 0),             -- « +2 Niveaux de classe »
  niveaux_maitrise            INTEGER CHECK (niveaux_maitrise > 0),           -- « 1 Niveau de maîtrise pour un sort »
  puissance_magique           INTEGER CHECK (puissance_magique BETWEEN 1 AND 5),   -- « Puissance magique niveau N » obtenue à ce niveau (version du GUIDE : 5 au niveau 16)
  puissance_magique_note      TEXT,                                           -- parenthèse du guide : « non disponible pour les personnages avec une magie acquise »
  de_attributs_bonus          TEXT,                                           -- « 1d8 santé OU 1d8 chakra OU 1d4 pour les deux » (niveaux 5, 10, 15, 20), texte du guide
  dons_brut                   TEXT    NOT NULL,                               -- cellule « Dons » telle qu'écrite (les <br> sont conservés)
  origine                     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref                  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  -- Bornes du dé bonus du niveau (« 1d8 santé OU 1d8 chakra OU 1d4 pour les deux »), santé + chakra : décision R73 du propriétaire, migration 0045
  -- (« entre la valeur théorique minimale (au cas où le joueur fait 1) et la valeur maximale (s'il fait 8, ou 4 pour les 2 stats) »). NULL sans dé.
  de_attributs_min            INTEGER CHECK (de_attributs_min >= 1),          -- au moins : 1 (le joueur fait 1)
  de_attributs_max            INTEGER CHECK (de_attributs_max >= 1)           -- au plus : 8 (1d8 sur l'un, ou 4 sur chacun avec « 1d4 pour les deux »)
) STRICT;

-- Déblocages écrits dans la colonne « Dons » qui ne sont pas des quantités : mode hyper (niveau 2), mode hyper 100 % et
-- récupération par Méditation / Repos (niveau 10). `code` est un vocabulaire fermé : le chargeur s'arrête devant une ligne inconnue.
CREATE TABLE niveau_deblocage (
  niveau     INTEGER NOT NULL REFERENCES niveau_global(niveau),
  rang       INTEGER NOT NULL CHECK (rang >= 1),             -- rang du don dans la cellule
  code       TEXT    NOT NULL CHECK (code IN ('mode_hyper', 'mode_hyper_100', 'meditation_repos')),
  texte      TEXT    NOT NULL,                               -- ligne du guide, sans le tiret : « Mode Hyper débloqué ! »
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (niveau, rang)
) STRICT, WITHOUT ROWID;

-- Valeurs par palier de niveau global lues dans les formules de la fiche (BDD!K28, K36, AK2:AK6) : « à partir du niveau
-- `niveau_min` (inclus), la valeur est `valeur` ». Le chargeur lit la FORMULE (IF imbriqués) ; elle est recopiée dans `formule`.
--   valeur au niveau N = valeur de la ligne de plus grand niveau_min <= N (voir v_niveau).
--   regle 'caracteristiques_total'    : total des 6 bases à répartir (BDD!K36, « Caractéristiques Max ») : 14, 15, 16, 17
--   regle 'competence_naturel_max'    : plafond de la colonne « Nat. » de chaque compétence (BDD!K28, « Maximum naturel ») : 20, 30, 40
--   regle 'puissance_magique_max'     : niveau de puissance magique maximal de la FEUILLE (BDD!AK2:AK6) : 1, 2, 3, 4, 5.
--                                       Le guide dit 16 pour le niveau 5 de puissance, la feuille 17 (voir ecart_source).
CREATE TABLE seuil_niveau (
  regle      TEXT    NOT NULL CHECK (regle IN ('caracteristiques_total', 'competence_naturel_max', 'puissance_magique_max')),
  niveau_min INTEGER NOT NULL CHECK (niveau_min BETWEEN 1 AND 20),
  valeur     INTEGER NOT NULL,
  condition  TEXT    CHECK (condition IN ('sans_magie_acquise')),   -- puissance 5 : « AND(W8>16, S3="") » : refusée avec une magie acquise
  libelle    TEXT    NOT NULL,                               -- étiquette de la cellule dans la fiche : « Caractéristiques Max »
  formule    TEXT    NOT NULL,                               -- cellule et formule d'origine
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  PRIMARY KEY (regle, niveau_min)
) STRICT, WITHOUT ROWID;

-- Constantes chiffrées de règle, de la fiche, du guide et de l'équipement (la table `regle_constante` y est fondue, migration 0175 : une règle chiffrée à un
-- seul endroit, R366). Une ligne = un nombre dont une règle a besoin : `valeur`, avec son unité ; la phrase qui l'écrit est dans la page citée (nature 'texte' :
-- page du guide, de la fiche ou des ressources, `page_id`) ou dans la formule de la cellule de la fiche (nature 'formule', `source_ref`). La phrase n'est pas
-- recopiée ici (R373 : seule la valeur chiffrée fait foi). Le code les lit par leur identifiant.
-- Les douze constantes `mode_hyper.*` et `mode_hyper_100.*` (classeur « Mode hyper et co ») sont rattachées à guide/le-mode-hyper depuis le retrait de
-- la page « Liste des effets mode hyper » (migration 0095) : leur phrase se lit dans la cellule citée (mode_texte.texte, ou la cellule du tableau
-- pour les dégâts et le soin), pas dans le corps de la page.
CREATE TABLE regle_constante (
  id         TEXT    NOT NULL PRIMARY KEY,                   -- 'caracteristique.base_min', 'competence.acquis_max_par_point_caracteristique', 'arme.solidite_base'…
  valeur     INTEGER NOT NULL,
  unite      TEXT,                                           -- 'points', '%', 'tours', 'crans', 'unites', 'materiaux'… ; NULL si le nombre n'a pas d'unité propre
  nature     TEXT    NOT NULL CHECK (nature IN ('texte', 'formule')),   -- 'texte' : écrite dans une page (page_id) ; 'formule' : facteur d'une formule de la fiche
  page_id    TEXT    REFERENCES page(id),                    -- page qui présente la phrase (nature 'texte') ; NULL pour une formule
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('fiche', 'annexes', 'equipement', 'docs_typees')),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK ((nature = 'texte') = (page_id IS NOT NULL))
) STRICT;

CREATE INDEX regle_constante_page ON regle_constante (page_id) WHERE page_id IS NOT NULL;

-- Table d'entraînement (guide « Capacités/Don » : un D100 donne un bonus d'Acquis). Une ligne = une plage de dé.
CREATE TABLE entrainement_palier (
  de_min           INTEGER NOT NULL PRIMARY KEY CHECK (de_min BETWEEN 1 AND 100),
  de_max           INTEGER NOT NULL CHECK (de_max BETWEEN 1 AND 100),
  bonus_acquis_pct INTEGER CHECK (bonus_acquis_pct > 0),     -- « 5% d'acquis » -> 5 ; NULL quand l'entraînement est raté
  rate             INTEGER NOT NULL CHECK (rate IN (0, 1)),  -- 1 = « Entraînement raté ! »
  valeur_brut      TEXT    NOT NULL,                         -- « 1-20 »
  resultat_brut    TEXT    NOT NULL,                         -- « 5% d'acquis »
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  CHECK (de_min <= de_max),
  CHECK ((bonus_acquis_pct IS NULL) = (rate = 1))
) STRICT;

-- Bonus d'initiative selon l'Agilité (guide « Attributs » : « D20 + … »). L'Agilité 5 n'est atteignable qu'avec une magie précise.
CREATE TABLE initiative_agilite (
  agilite    INTEGER NOT NULL PRIMARY KEY CHECK (agilite BETWEEN 1 AND 5),
  bonus      INTEGER NOT NULL,                               -- « -2 initiative » -> -2 ; « +0 initiative » -> 0
  note       TEXT,                                           -- parenthèse de l'en-tête : « Atteignable uniquement avec la magie du Vent ou de la Foudre/Vent »
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- Les quatre types de don (guide « Capacités/Don »). Le domaine classes écrit capacite.type avec les mêmes clés
-- (+ 'variable', qui n'est pas dans le guide) ; une clé étrangère pourra les relier.
CREATE TABLE type_don (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (id IN ('passif', 'actif', 'action', 'reaction')),
  nom        TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                        -- « Réaction »
  definition TEXT    NOT NULL,                               -- phrase du guide après les deux-points
  ordre      INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- ▸ POSTURES DE COMBAT
-- Six postures. Trois textes coexistent : le tableau de la fiche (Personnage!BA16:BR25, versions courtes), la page « Tableau Posture »
-- du Google Doc de la fiche et la page « Postures » du Google Doc « Guide pour MJ ». Ils diffèrent par endroits (voir ecart_source).
-- La page du wiki qui transcrivait celle du guide MJ (guide/postures) est retirée (migration 0094, demande du propriétaire : un doublon de
-- guide/les-postures) ; les ids gardent son préfixe (identifiants figés) et la vue v_page_entite rattache les postures à guide/les-postures (page_table).
CREATE TABLE posture (
  id          TEXT    NOT NULL PRIMARY KEY CHECK (id GLOB 'guide/postures#posture:*'),
  nom         TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                       -- « Offensif » (titre de la page « Postures » du guide MJ)
  ordre       INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),    -- ordre de la page « Postures » du guide MJ
  libelle_fiche TEXT  NOT NULL UNIQUE,                       -- libellé du tableau de la fiche : « OFFENSIF », « DEFENSIF »
  description TEXT    NOT NULL,                              -- paragraphe de présentation de la page « Postures » du guide MJ (avant « Ses effets sont : »)
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

CREATE TABLE posture_effet (
  posture_id TEXT    NOT NULL REFERENCES posture(id),
  version    TEXT    NOT NULL CHECK (version IN ('fiche', 'guide_fiche', 'guide_mj')),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  intitule   TEXT,                                           -- partie en gras du guide : « +5% à la réussite critique » ; NULL pour la version 'fiche' (une ligne de texte)
  texte      TEXT    NOT NULL,                               -- version 'fiche' : la ligne sans le tiret ; versions guide : l'explication après « : »
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  -- Colonne ajoutée par la migration 0031 (une colonne ajoutée va en dernier)
  inconvenient INTEGER CHECK (inconvenient IS NULL OR inconvenient IN (0, 1)),   -- version 'fiche' : 1 = un inconvénient de la posture (en rouge sur la
                                                             -- fiche), 0 = un avantage (en vert), décision R47 ; NULL pour les versions du guide
  PRIMARY KEY (posture_id, version, rang),
  CHECK ((version = 'fiche') = (intitule IS NULL))
) STRICT, WITHOUT ROWID;

-- Jets sur lesquels compte un bonus de réussite critique lié à une posture (décision R180, migration 0087). Une ligne = une compétence où le bonus
-- compte. `bonus` dit d'où vient le bonus :
--   'posture'         : l'effet de la posture elle-même (« +5% à la réussite critique », posture_effet) : Offensif sur toutes les compétences
--                       (« Oui, tous les jets », décision R473, qui remplace R180 (3) : les seuls jets d'attaque) ; Défensif sur Esquive et Parade (« quand on esquive ou pare », R180 (4),
--                       confirmé par R182 (2)). Liste propre au critique : le −10 % de l'Offensif reste sur ses cinq compétences (R100,
--                       lib/posture-texte.mjs#COMPETENCES_D_ATTAQUE).
--   La valeur 'don_de_posture' (un don passif écrit « (Posture X) », « Sci du Crit » : les six jets de l'Offensif, choix provisoire de R180) est
--   retirée par la décision R182 (migration 0089, Q90) : Sci du Crit ne compte que pour les jets d'attaque faits avec une arme de contact (R151,
--   R127), jamais sur un sort ; il dépend de l'arme utilisée (R128) et n'est donc que mentionné sur la fiche, jamais compté : aucune ligne ne le dit.
-- Les nombres du critique (base 5, paliers 96 et 103, +2 et +5, plafond 15) sont dans regle_constante ('critique.*').
CREATE TABLE posture_critique (
  posture_id    TEXT NOT NULL REFERENCES posture(id),
  bonus         TEXT NOT NULL CHECK (bonus IN ('posture')),
  competence_id TEXT NOT NULL REFERENCES competence(id),
  PRIMARY KEY (posture_id, bonus, competence_id)
) STRICT, WITHOUT ROWID;

-- ====================================================================================================================
-- 3. MAGIES ET SORTS (famille « magies »)
-- id d'une magie = id de sa page ; id d'un sort = '<id de la magie>#sort:<slug du nom>'. Les dieux (`dieu`) sont dans la section 5.
-- ====================================================================================================================

-- MAGIE : une ligne par onglet de magie (15 : Potentiel Illimité + 14 magies)
CREATE TABLE magie (
  id                    TEXT    NOT NULL PRIMARY KEY REFERENCES page(id),   -- = id de la page (entité typée qui a SA page)
  nom                   TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),    -- nom court tel qu'écrit dans les listes de résistances et d'incompatibilités :
                                                    -- 'Sang', 'Espace/Temps', 'Potentiel Illimité' (onglet « Magie » de la fiche)
  nom_cle               TEXT    NOT NULL UNIQUE CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),    -- normalize(nom) comme text.mjs : 'sang', 'espace-temps', 'potentiel-illimite'
  onglet                TEXT    NOT NULL,           -- nom exact de l'onglet du classeur de la magie (V8, puis le classeur de Décembre depuis la migration 0117 :
                                                    -- « EspaceTemps » ; le dump tronque 'Potentiel illimité (magie diffi')
  ordre                 INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),   -- rang de l'onglet dans le classeur (1 = Potentiel illimité)
  banniere              TEXT,                       -- texte d'avertissement de la bannière d'en-tête (Potentiel : « MAGIE DIFFICILE A JOUER !! »)
  description           TEXT,                       -- texte d'introduction (A4), paragraphes séparés par des lignes vides
  description_physique  TEXT,                       -- bloc « Description physique »
  explication           TEXT,                       -- bloc « Explication » (Arcane, Corruption, Potentiel Illimité seulement)
  sante_offerte         INTEGER CHECK (sante_offerte >= 0),   -- « Santé offert » (valeurs entières dans la source)
  chakra_offert         INTEGER CHECK (chakra_offert >= 0),   -- « Chakra offert »
  caracteristique_id    TEXT    REFERENCES caracteristique(id),   -- « Caractéritiques bonus » reconnue ; NULL pour « AU CHOIX ou ALEATOIRE »
  caracteristique_brut  TEXT,                       -- cellule telle qu'écrite (« FORCE », « AU CHOIX ou ALEATOIRE »)
  barre4_ressource      TEXT    CHECK (barre4_ressource IN ('sang', 'ame')),   -- ressource de la « 4ème barre » (Sang, Nécromancie) ; NULL = pas de 4ème barre
  barre4_texte          TEXT,                       -- cellule « 4ème barre » telle qu'écrite
  barre4_max            INTEGER,                    -- « maximum de 10 Sang » : extrait du texte ci-dessus (NULL si la forme ne correspond pas)
  barre4_regen          INTEGER,                    -- « la régénère de 1 par tour » : idem
  incompatibilite_note  TEXT,                       -- bloc « Magie non compatible » quand ce n'est PAS une liste de noms de magies (Corruption : phrase de la source,
                                                    -- gardée comme trace : la page affiche « Mono-magie uniquement », voir mono_magie)
  origine               TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref            TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  mono_magie            INTEGER NOT NULL CHECK (mono_magie IN (0, 1)),   -- 1 = « Mono-magie uniquement » : ne se combine avec aucune autre magie, sauf pour les
                                                    -- ethnies de magie_ethnie_secondaire (décision R15 du propriétaire : Potentiel Illimité et Corruption ; migration 0010)
  -- Le mot-clé du glossaire de la magie (« Magie du Feu » pour « Feu ») est celui de sa page : page.mot_cle_id, l'id étant partagé (migration 0150, B1 ; migration 0125 pour le choix).
  -- Colonne ajoutée par la migration 0178 (constat B11 ; elle remplace la table magie_npm_plafond, 1 ligne) : le plafond de puissance magique (NPM) des sorts d'un
  -- personnage de cette magie innée (décision R188, migration 0097) : le Potentiel Illimité, 3 (son bloc « Explication » : « ne pouvoir atteindre que le niveau 3 de
  -- puissance magique maximum »). Il s'ajoute à la table des niveaux (R16) : NPM des sorts = min(puissance magique du niveau, plafond) ; un don acquis peut le
  -- relever (capacite_npm_plafond). Il ne borne que le choix des sorts (règle sort_puissance de v_personnage_controle ; lib/fiche-regles.mjs, `magies[].npm_plafond`),
  -- jamais la Symbiose, les invocations ni le multiplicateur des emplacements de sorts (R188 (2)). NULL = aucun plafond. Valeur de la décision, jamais relue d'un texte.
  npm_plafond           INTEGER CHECK (npm_plafond BETWEEN 1 AND 5),
  CHECK ((barre4_ressource IS NULL) = (barre4_texte IS NULL))
) STRICT;

CREATE INDEX magie_caracteristique ON magie (caracteristique_id) WHERE caracteristique_id IS NOT NULL;

-- Résistances et vulnérabilités de la magie (4 blocs de l'onglet : « Résistance magique », « Vulnérabilité magique »,
-- « Résistance altération d'état », « Vulnérabilité altération d'état » ; « Aucune » = aucune ligne).
-- Une ligne = un nom de la liste, dans l'ordre de la source (rang).
--   cible_type = 'magie' : cible_magie_id renseigné (liste de noms de magies).
--   cible_type = 'etat'  : cible_etat_id renseigné. La source écrit « Gelé » et « Pétrification » là où la liste des
--                          altérations dit « Gel » et « Pétrifié » : le rapprochement est fait par l'importeur (table
--                          d'alias explicite) ; cible_brut garde l'écriture d'origine, sauf « Gelé », écrit « Gel » depuis la
--                          décision R205 (migration 0103, registre 0103-r205-etat-gel.json).
-- Les lignes 'etat' sont, d'après la fiche (spécification resist.total-etat), l'image des lignes 'magie' par la colonne
-- « Magie Liée » de la liste des altérations ; elles sont conservées parce que la source les écrit : la ligne « état » est une SAISIE du classeur, pas un calcul
-- (constat B8 de la relecture du 2026-12-14, statu quo : aucune vue v_magie_resistance_etat). L'image n'est pas exacte : la Somnolence n'a pas de résistance (R250,
-- ses deux lignes d'exception) ; en sens inverse, la résistance de l'Arcane et de la Corruption à la Surcharge magique est voulue (R408, 2026-12-19 :
-- « non, résistants », ni vulnérables ni sans ligne) et c'est une saisie que porte le classeur de Décembre (« Nouveauté mise à jour Décembre », R237 : les lignes
-- ont ce classeur pour source_ref). Une vue rendrait la première fausse et ne verrait pas la seconde, ou demanderait des exceptions que la source ne dit pas.
--   cible_type = 'physique' : cible_physique renseigné, un des trois types de dégâts physiques (estoc, taille, frappe : le vocabulaire de
--                          creature_attaque_type). Décision R174 (migration 0083) : le malus « Surtension corporelle » du Potentiel Illimité
--                          (magie.explication : « Surtension corporelle (Vulnérabilité contre les dégâts physiques ») est un palier personnel,
--                          un cran de moins à chacun des trois types (sens 'vulnerabilite', rangs 1 à 3 : estoc, taille, frappe) ; cible_brut
--                          garde ce texte, le même sur les trois lignes. Ses crans s'additionnent comme ceux d'une magie (resistance_palier, R155) ;
--                          leur annulation en Mode Hyper (R172, R174) n'est pas une donnée de cette table.
CREATE TABLE magie_resistance (
  magie_id        TEXT    NOT NULL REFERENCES magie(id),
  sens            TEXT    NOT NULL CHECK (sens IN ('resistance', 'vulnerabilite')),
  cible_type      TEXT    NOT NULL CHECK (cible_type IN ('magie', 'etat', 'physique')),
  rang            INTEGER NOT NULL CHECK (rang >= 1),
  cible_magie_id  TEXT    REFERENCES magie(id),
  cible_etat_id   TEXT    REFERENCES etat(id),
  cible_brut      TEXT    NOT NULL,
  origine         TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0),
  cible_physique  TEXT    CHECK (cible_physique IN ('estoc', 'taille', 'frappe')),   -- 'physique' : type de dégâts physiques visé (R174)
  PRIMARY KEY (magie_id, sens, cible_type, rang),
  UNIQUE (magie_id, sens, cible_magie_id),
  UNIQUE (magie_id, sens, cible_etat_id),
  UNIQUE (magie_id, sens, cible_physique),
  -- exactement une cible renseignée, celle de cible_type
  CONSTRAINT magie_resistance_une_cible CHECK (
         (cible_type = 'magie'    AND cible_magie_id IS NOT NULL AND cible_etat_id  IS NULL AND cible_physique IS NULL)
      OR (cible_type = 'etat'     AND cible_etat_id  IS NOT NULL AND cible_magie_id IS NULL AND cible_physique IS NULL)
      OR (cible_type = 'physique' AND cible_physique IS NOT NULL AND cible_magie_id IS NULL AND cible_etat_id  IS NULL))
) STRICT, WITHOUT ROWID;

CREATE INDEX magie_resistance_cible_magie ON magie_resistance (cible_magie_id, sens) WHERE cible_magie_id IS NOT NULL;

CREATE INDEX magie_resistance_cible_etat  ON magie_resistance (cible_etat_id, sens)  WHERE cible_etat_id  IS NOT NULL;

-- Magies qu'on ne peut pas combiner. Une ligne = « magie_id cite autre_magie_id » dans sa liste d'incompatibilités, telle
-- que la source la porte (donc dirigée) : la liste structurée de l'onglet V8 quand il y en a une (Sang, Arcane, Espace/Temps,
-- Vide, Nécromancie), sinon la colonne « Incompatible » de la fiche (`Magie!T`) : Corruption (l'onglet V8 n'a qu'une phrase, voir
-- magie.incompatibilite_note), Potentiel Illimité (pas de bloc) et les 8 magies élémentaires/lumière/ombre (pas de bloc :
-- elles ne citent que Potentiel Illimité). Les 15 listes de la fiche sont symétriques (22 paires) : la vue v_magie_incompatible
-- donne la relation symétrique, c'est elle qu'il faut interroger (une paire citée d'un seul côté compte dans les deux sens).
CREATE TABLE magie_incompatibilite (
  magie_id        TEXT NOT NULL REFERENCES magie(id),
  autre_magie_id  TEXT NOT NULL REFERENCES magie(id),
  origine         TEXT NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref      TEXT NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (magie_id, autre_magie_id),
  CHECK (magie_id <> autre_magie_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX magie_incompatibilite_autre ON magie_incompatibilite (autre_magie_id);

-- Ethnies pour lesquelles une magie secondaire reste possible malgré les incompatibilités (fiche `Magie!U5`, colonne
-- « Magie secondaire si Race » : « Elfe Noir Charbon, Elfe Noir Salé, Felfe Noir » pour Corruption). `ethnie_id` est l'ethnie rapprochée (0187 : le nom écrit n'est plus copié ;
-- les noms de la source se résolvent exactement : « Felfe Noir » = races/felfe#ethnie:felfe-noir).
-- L'Elfe Noir Salé de la cellule est une erreur (décision R15 du propriétaire, comme le dit la phrase de l'onglet : « Seuls les Elfes noirs (Charbon)
-- et les Felfes noirs ») : sa ligne est retirée par la migration 0010.
CREATE TABLE magie_ethnie_secondaire (
  magie_id   TEXT    NOT NULL REFERENCES magie(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  ethnie_id  TEXT    NOT NULL REFERENCES ethnie(id),   -- ethnie de la table `ethnie` (domaine races)
  origine    TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (magie_id, rang),
  UNIQUE (magie_id, ethnie_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE magie_dieu (
  magie_id   TEXT    NOT NULL REFERENCES magie(id),
  dieu_id    TEXT    NOT NULL REFERENCES dieu(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),    -- ordre d'écriture dans la cellule (« Notix & Capse » : 1 et 2)
  origine    TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (magie_id, dieu_id),
  UNIQUE (magie_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX magie_dieu_dieu ON magie_dieu (dieu_id);

-- Le tableau « AMELIORATION CADAVERIQUE » de la Nécromancie (table amelioration_cadaverique, 13 lignes) est supprimé par la migration 0117
-- (décision R237 (7) : « Supprimés du site : les améliorations cadavériques »), avec le sort « Amélioration Cadavérique ».

-- SPÉCIALISATIONS MAGIQUES (décision R236 (1), migration 0117, classeur de Décembre « Nouveauté mise à jour Décembre », onglets 03 à 16) : deux par
-- magie, sauf le Potentiel Illimité (28). Chacune porte les sorts de NPM 3, 4 et 5 d'un des deux tableaux « SPÉCIALISATION <nom> » de l'onglet
-- (sort.specialisation_id) ; les sorts de NPM 1 et 2 restent communs à la magie. Qui y a accès (mono-magie : les deux ; bi-magie : une par magie,
-- R236 (2), (3)) est une règle de la fiche, pas une donnée de cette table.
CREATE TABLE magie_specialisation (
  id          TEXT    NOT NULL PRIMARY KEY,          -- '<magie.id>#specialisation:<nom_cle à la création>' ; figé : un renommage change nom et nom_cle, jamais l'id
  magie_id    TEXT    NOT NULL REFERENCES magie(id),
  ordre       INTEGER NOT NULL CHECK (ordre IN (1, 2)),   -- 1 = tableau de gauche de l'onglet, 2 = tableau de droite
  nom         TEXT    NOT NULL CHECK (length(nom) > 0),   -- tel qu'écrit dans le bandeau, en capitales (« SANGUILONANT », « DÉFERLANTE »)
  nom_cle     TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),   -- normalize(nom)
  description TEXT,                                  -- texte sous le bandeau, tel qu'écrit ; NULL = aucun
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'magies'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),   -- « Nouveauté mise à jour Décembre › Sang › M70:AK73 » (bandeau et description)
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (magie_id, ordre),
  UNIQUE (magie_id, nom_cle),
  CHECK (substr(id, 1, length(magie_id) + 16) = magie_id || '#specialisation:')
) STRICT;

-- Cible de la clé étrangère composée de personnage_specialisation_magie (migration 0118) : une spécialisation de CETTE magie, comme specialite (id, classe_id)
CREATE UNIQUE INDEX magie_specialisation_id_magie ON magie_specialisation (id, magie_id);

-- SORT : une ligne par sort des tables de sorts du classeur de Décembre (migration 0117, R237 : 14 magies x 30 sorts = 420 ; ils étaient 23 par
-- magie dans le classeur V8). Par magie : 10 sorts communs (NPM 1 et 2), puis 10 par spécialisation (NPM 3 à 5). Potentiel Illimité n'a pas de table
-- propre : il pioche dans les 14 autres, règle de la fiche, hors de ce domaine.
CREATE TABLE sort (
  id                    TEXT    NOT NULL PRIMARY KEY,   -- '<magie.id>#sort:<clé du nom à l'import>' ; gelé : un renommage change nom et nom_cle, jamais l'id (0006)
  magie_id              TEXT    NOT NULL REFERENCES magie(id),
  nom                   TEXT    NOT NULL CHECK (length(nom) > 0),               -- espaces insécables remplacés par des espaces (identifiant)
  nom_cle               TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),               -- normalize(nom) comme text.mjs : 'boule-de-sang' ; recherche d'un sort par son nom
  niveau                INTEGER NOT NULL CHECK (niveau BETWEEN 1 AND 5),   -- colonne « Niveau » : niveau de PUISSANCE du sort
                                                        -- (palier 1 à 5), à ne pas confondre avec le niveau de maîtrise (NM, 0 à 3)
  ordre                 INTEGER NOT NULL CHECK (ordre >= 1),   -- rang dans la magie, l'ordre de lecture (migration 0117) : 1 à 10 le tableau commun,
                                                               -- 11 à 20 la spécialisation de gauche (ordre 1), 21 à 30 celle de droite (ordre 2)
  -- Type ------------------------------------------------------------------------------------------------------------
  type_brut             TEXT    NOT NULL,               -- « Amplification (IC pour 3 NM) », « Attaque\n(Imparable) »… tel qu'écrit
  -- (migration 0177, R372 : ic_direct, ic_nm_min, imparable et inesquivable, qui redisaient type_brut, ne sont plus stockés ; l'API les rend calculés)
  -- Coût, en deux colonnes (décision R105 du propriétaire, migration 0063 : « séparer le cout avec une seconde colonne cout secondaire ») : « Coût »
  -- (cout_brut) n'a que la consommation de chakra, un nombre (guide/fiche-attributs : « La consommation de chakra est indiqué sur les sorts »), « X »
  -- (au choix), « 0 » pour un sort qui n'en consomme pas, « N/A » pour un coût qui n'est pas un nombre de chakra (« 25% Chakra maximum », « Aléatoire ») ;
  -- « Coût secondaire » (cout_secondaire, en dernière colonne) le second coût du sort (la 4ème barre : âmes de la Nécromancie, Sang ; « 20% PV »,
  -- « 5% santé par tour »…) ou une précision du coût (décision R106, migration 0065 : la canalisation, « Par tour », « Par tour et par cible », « Par
  -- jour » ; « Pour 1 barrière », « Par taille créée », « Par NPM de la créature invoquée »…). Le classeur les écrivait dans une seule case (« 3 + 1 Sang »,
  -- « 3xN/tour ») : lib/sort-cout.mjs#repartirLeCout, puis les réponses du propriétaire (registre 0065-couts-des-sorts-tranches.json).
  cout_brut             TEXT    NOT NULL,               -- « 3 », « 55 (-5/NM) », « 0 », « X », « N/A » ; les coûts du classeur de Décembre que
                                                        -- repartirLeCout ne sait pas lire (« 8xN/tour », « 5/boule ») sont répartis par la décision R244
                                                        -- (migration 0117) ; Projectile arcanique (« *4 / projectile ») : « 4/projectile » et son coût
                                                        -- secondaire, décision R251 (migration 0118 ; le calcul par projectile est celui de la fiche, R248)
  cout_chakra           INTEGER CHECK (cout_chakra >= 0),   -- la consommation de chakra quand la forme est « N » ou « N (-k/NM) » ; sinon NULL
  cout_ressource        TEXT    CHECK (cout_ressource IN ('sang', 'ame')),   -- ressource de la 4ème barre quand le coût secondaire est « M Sang » ou « M âme(s) »
  cout_ressource_valeur INTEGER CHECK (cout_ressource_valeur >= 0),          -- sa quantité ; NULL si « X » ou absente
  -- Portée (colonne « Portée »)
  portee_brut           TEXT    NOT NULL,               -- « 6 », « Soi même », « 5 (+1/NM) », « Vue »…
  portee_nature         TEXT    NOT NULL CHECK (portee_nature IN ('nombre', 'soi', 'vue', 'illimitee', 'variable', 'autre')),
  portee_valeur         INTEGER CHECK (portee_valeur >= 0),   -- valeur de base quand portee_nature = 'nombre' (unité non écrite dans la cellule :
                                                              -- des cases, cf. guide/vitesse-et-portee pour les armes)
  -- Zone (colonne « Zone »)
  zone_brut             TEXT    NOT NULL,               -- « 1 », « Cercle de 5 », « 3x1 », « Carré 4x4 », « Cône »…
  zone_forme            TEXT    NOT NULL CHECK (zone_forme IN ('unique', 'cercle', 'ligne', 'cone', 'carre', 'rectangle', 'croix',
                                                               'terrain', 'cibles', 'vue', 'variable', 'autre')),
                                                        -- 'unique' = « 1 » (une seule case/cible) ; 'rectangle' = « NxM » ou « Rectangle … » ;
                                                        -- 'autre' = texte non reconnu (voir zone_brut)
  zone_taille           INTEGER CHECK (zone_taille >= 0),   -- premier nombre de « Cercle de N », « Ligne de N », « Carré … N », « Croix de N », « N cibles »
  -- D/S/B : D = Dégâts, S = Soin (R205), B non défini (colonne « D/S/B »)
  dsb_brut              TEXT,                           -- NULL quand la cellule vaut « / » (la fiche la traite comme vide)
  -- Effets
  effets                TEXT,                           -- colonne « Effets secondaires »
  texte_niveau5         TEXT,                           -- texte du pied d'onglet (« Textes des sorts de niveau 5 ») titré du nom de ce sort ;
                                                        -- NULL quand l'onglet n'en porte pas (ou quand le titre est sans texte). Classeur de Décembre : un
                                                        -- titre qui n'est plus un sort est rattaché au sort de niveau 5 de sa spécialisation (R237 (9)) ; les six
                                                        -- textes de Glace et de Terre, absents de ce classeur, restent (R243 (1)) et citent le V8 dans source_ref
  origine               TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref            TEXT    NOT NULL CHECK (length(source_ref) > 0), -- « Magie Maverick V8 › Sang › AL4:BR6 »
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  -- Colonnes ajoutées par la migration 0004 (une colonne ajoutée va en dernier) : le mode séparé du type, et les bonus de niveau de maîtrise (NM)
  mode_brut             TEXT,                           -- le MODE du sort : ce qui est entre parenthèses dans la colonne « Type » (« IC pour 3 NM », « Imparable », « IC » puis « IC x 2 si 3NM » à la ligne) ;
                                                        -- NULL quand le type n'a pas de parenthèses. Le TYPE (attaque, entrave…) est dans sort_type, le mode dans sort_mode (valeur de base)
                                                        -- et sort_bonus_maitrise (condition de NM)
  -- (migration 0177 : bonus_maitrise, recopie lisible de sort_bonus_maitrise, n'est plus stockée ; l'API la rend calculée)
  -- Colonne ajoutée par la migration 0063 (décision R105) : la colonne « Coût secondaire » des tables de sorts. Elle n'écrit pas d'expression de NM (le
  -- bonus de NM du coût est dans « Coût » : sort_bonus_maitrise n'a pas de champ pour elle, le service et db:check refusent un NM ici)
  cout_secondaire       TEXT    CHECK (cout_secondaire IS NULL OR (length(cout_secondaire) > 0 AND cout_secondaire = trim(cout_secondaire))),   -- « 1 Sang », « 2 âmes », « X Sang », « 20% PV », « Par tour et par cible », « Pour 1 barrière » ; NULL = pas de second coût
  -- Colonne ajoutée par la migration 0117 (décision R236 (1)) : la spécialisation dont le tableau porte le sort ; NULL = sort commun (NPM 1 et 2).
  -- Le CHECK garde qu'elle ne porte que des sorts de NPM 3 à 5 ; la clé étrangère composée (specialisation_id, magie_id) en fin de table garde qu'elle est de
  -- la magie du sort (migration 0146, à la place du CHECK de préfixe : même patron que personnage_specialisation_magie). Que chaque sort de NPM 3 à 5 en ait
  -- une n'est pas un CHECK (le contrôle est à db:check).
  specialisation_id     TEXT
    CHECK (specialisation_id IS NULL OR niveau >= 3),
  -- Colonne ajoutée par la migration 0131 (décision R309 : un sort = un mot-clé) : le mot-clé que le sort ancre, dont le nom suivra celui du sort. NULL tant
  -- que le sort n'est pas ancré. Un mot-clé ancre au plus un sort (index UNIQUE sort_ancre_mot_cle). Distinct de sort_mot_cle (R114), qui ÉTIQUETTE le sort
  -- de plusieurs mots-clés : ici le mot-clé est l'identité du sort. Pas de cascade.
  mot_cle_id            INTEGER REFERENCES mot_cle(id),   -- le mot-clé que le sort ancre (R309) ; NULL = sort pas encore ancré
  -- Colonnes ajoutées par la migration 0136 (chantier 4 des mots-clés, « le retrait des colonnes ») : la définition, la couleur et l'icône du mot-clé
  -- que le sort ancre, comme celles de la page (décision R309 (14) et (17) : elles passent sur l'élément et s'y corrigent par un lot), avec les mêmes
  -- contraintes. NULL sauf pour un sort ancré ; la page l'emporte quand un mot-clé a les deux (client/src/lib/mots-cles-db.mjs#lireUnMotCle).
  definition TEXT CHECK (definition IS NULL OR length(definition) > 0),   -- la définition du glossaire : texte simple, balises du glossaire comprises ; NULL : aucune
  couleur    TEXT CHECK (couleur IS NULL OR couleur GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]' OR (couleur GLOB '[a-z]*:[a-z0-9]*' AND couleur NOT GLOB '*[^a-z0-9:-]*' AND couleur NOT GLOB '*[^a-z]*:*' AND couleur NOT GLOB '*:*:*' AND couleur NOT GLOB '*--*' AND couleur NOT GLOB '*-')),
                                                     -- même forme que page.couleur ; NULL : aucune
  icone      TEXT CHECK (icone IS NULL OR (icone GLOB '[a-z]*:[a-z0-9]*' AND icone NOT GLOB '*[^a-z0-9:-]*' AND icone NOT GLOB '*[^a-z]*:*' AND icone NOT GLOB '*:*:*' AND icone NOT GLOB '*--*' AND icone NOT GLOB '*-')),
                                                     -- même forme que page.icone ; NULL : aucune
  UNIQUE (magie_id, ordre),
  UNIQUE (magie_id, nom),
  FOREIGN KEY (specialisation_id, magie_id) REFERENCES magie_specialisation(id, magie_id),   -- une spécialisation de CETTE magie ; NULL pour un sort commun (aucune vérification)
  -- le typé suit toujours le brut (la valeur typée n'est jamais une valeur saisie : le service la recalcule avec lib/sort-analyse.mjs, que
  -- test/sort-analyse.test.mjs rejoue sur toute la base ; db:check refait le coût, analyserCout)
  CHECK (cout_chakra IS NULL OR (substr(cout_brut, 1, length(CAST(cout_chakra AS TEXT))) = CAST(cout_chakra AS TEXT)
                                 AND substr(cout_brut || ' ', length(CAST(cout_chakra AS TEXT)) + 1, 1) NOT GLOB '[0-9]')),
  CHECK (cout_ressource IS NULL OR (cout_ressource = 'sang' AND instr(coalesce(cout_secondaire, ''), 'Sang') > 0)
                                OR (cout_ressource = 'ame' AND instr(coalesce(cout_secondaire, ''), 'âme') > 0)),
  CHECK (portee_valeur IS NULL OR (substr(portee_brut, 1, length(CAST(portee_valeur AS TEXT))) = CAST(portee_valeur AS TEXT)
                                   AND substr(portee_brut || ' ', length(CAST(portee_valeur AS TEXT)) + 1, 1) NOT GLOB '[0-9]')),
  CHECK (texte_niveau5 IS NULL OR niveau = 5),
  CHECK ((portee_nature = 'nombre') = (portee_valeur IS NOT NULL)),
  CHECK (cout_ressource_valeur IS NULL OR cout_ressource IS NOT NULL)
) STRICT;

CREATE INDEX sort_magie_niveau ON sort (magie_id, niveau, ordre);     -- « tous les sorts d'une magie triés par palier »

CREATE INDEX sort_specialisation ON sort (specialisation_id, magie_id) WHERE specialisation_id IS NOT NULL;   -- « les sorts d'une spécialisation » ; clé étrangère composée (0146)

CREATE UNIQUE INDEX sort_ancre_mot_cle ON sort (mot_cle_id) WHERE mot_cle_id IS NOT NULL;   -- un mot-clé ancre au plus un sort (R309) ; clé étrangère

-- Types d'un sort : « Attaque/ Entrave (Imparable) » = deux types. Les parenthèses sont retirées avant de couper sur « / ».
-- Le libellé affiché d'un type est celui du mot-clé que type_sort ancre (v_mot_cle.libelle) : `libelle`, qui le redisait (483 lignes sur 483), n'est plus stocké
-- (migration 0178, constat B4). L'écriture d'origine de la source reste dans sort.type_brut.
CREATE TABLE sort_type (
  sort_id    TEXT    NOT NULL REFERENCES sort(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  type       TEXT    NOT NULL REFERENCES type_sort(id),   -- migration 0146 : la liste fermée des types est celle de type_sort (son CHECK), plus écrite deux fois
  origine    TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (sort_id, rang),
  UNIQUE (sort_id, type)
) STRICT, WITHOUT ROWID;

CREATE INDEX sort_type_type ON sort_type (type);

-- Les types de sort (migration 0131, décision R309 : un type de sort = un mot-clé) : une ligne par code, dans l'ordre du CHECK de `id` ; sort_type.type y
-- renvoie par une clé étrangère (migration 0146). `id` est le code (identifiant figé : le CHECK fait foi, ajouter un type = migration), `mot_cle_id` le mot-clé que le type ancre, dont le nom
-- suivra le type ; NULL tant que le type n'est pas ancré. Un mot-clé ancre au plus un type (index UNIQUE type_sort_ancre_mot_cle) ; la même clé peut
-- aussi être celle d'une page (Météo : sa page et son type de sort). Pas de cascade. La migration pose les dix lignes sans mot-clé : les mots-clés viennent
-- plus tard par des lots de changements.
CREATE TABLE type_sort (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (id IN ('attaque', 'entrave', 'soin', 'amplification', 'placement', 'invocation',
                                                       'construction', 'protection', 'meteo', 'aleatoire')),
  mot_cle_id INTEGER REFERENCES mot_cle(id)   -- le mot-clé que le type ancre (R309) ; NULL = type pas encore ancré
) STRICT, WITHOUT ROWID;

CREATE UNIQUE INDEX type_sort_ancre_mot_cle ON type_sort (mot_cle_id) WHERE mot_cle_id IS NOT NULL;   -- un mot-clé ancre au plus un type de sort (R309) ; clé étrangère

-- Mode d'un sort : ce que la colonne « Type » écrit entre parenthèses (« Amplification (IC) », « Attaque\n(Imparable) »), séparé du TYPE (sort_type : attaque, entrave…).
-- Valeur de BASE seulement : « IC », « Imparable », « Inesquivable », « IC x 2 », « IC x 3 ». Un mode qui dépend d'un niveau de maîtrise (« IC pour 3 NM », « IC x 2 si 3NM »,
-- « IC x 1/NM ») est un bonus de maîtrise : voir sort_bonus_maitrise (champ 'type'). `libelle` garde l'écriture d'origine ; `fois` = N de « IC x N » (NULL sinon).
-- Rien n'est déduit : « IC x 2 » n'est pas expliqué par la source, sa valeur est seulement typée.
CREATE TABLE sort_mode (
  sort_id    TEXT    NOT NULL REFERENCES sort(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  mode       TEXT    NOT NULL CHECK (mode IN ('ic', 'imparable', 'inesquivable')),
  libelle    TEXT    NOT NULL CHECK (length(libelle) > 0),
  fois       INTEGER CHECK (fois >= 2),
  origine    TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (sort_id, rang),
  UNIQUE (sort_id, mode),
  CHECK (fois IS NULL OR mode = 'ic')
) STRICT, WITHOUT ROWID;

-- Bonus de niveau de maîtrise (NM) d'un sort : chaque renforcement que les cellules du classeur écrivent, quelle que soit la colonne. Un sort cumule 3 NM au plus ; il est renforcé
-- à chaque NM ou quand il atteint un palier (en général 3 NM) : devenir IC, coût en chakra qui baisse, portée, zone, dégâts / soins / barrière, effet secondaire en plus.
-- Trois natures :
--   'par_nm'  : « (+1d6/NM) », « (-5/NM) », « (+1d/3NM) », « 1%/NM », « IC x 1/NM » : increment_brut = ce qui précède la barre (« +1d6 », « -5 »), pas_nm = 1 (« /NM ») ou 3 (« /3NM »),
--             increment_entier = l'entier signé quand l'incrément en est un (-5, +2 ; « –1 » avec tiret demi-cadratin = -1) ;
--   'palier'  : « 3NM = Sur un coup critique… », « IC pour 3 NM », « … à 3NM », « … au niveau 3 de maîtrise » : seuil_nm = N, l'effet vaut à partir de N NM ;
--   'texte'   : une mention de NM qui n'est ni l'un ni l'autre (« Les NM sont utiles pour le sort aléatoire ») : rien de typé.
-- Rien n'est calculé : `texte_brut` est l'expression recopiée de la cellule, `contexte` le passage de la cellule qui dit ce qu'elle modifie (« Dure 2 tours (+1/NM) » ;
-- identique à texte_brut quand la colonne le dit déjà : « -5/NM » dans un coût). Les valeurs typées ne sont posées que quand l'écriture est sans ambiguïté.
-- Les sorts sans NM écrit n'ont aucune ligne. Ce qui s'applique à un niveau de maîtrise donné (0 à 3) se calcule dans lib/sort-maitrise.mjs.
-- Remplace sort_progression_nm (migration 0004) : même contenu, désormais exhaustif (champs type et remarque, natures complétées).
CREATE TABLE sort_bonus_maitrise (
  sort_id          TEXT    NOT NULL REFERENCES sort(id),
  champ            TEXT    NOT NULL CHECK (champ IN ('type', 'cout', 'portee', 'zone', 'dsb', 'effets', 'remarque')),   -- colonne de la source où l'expression est écrite
  rang             INTEGER NOT NULL CHECK (rang >= 1),     -- ordre d'apparition dans la cellule
  nature           TEXT    NOT NULL CHECK (nature IN ('par_nm', 'palier', 'texte')),
  texte_brut       TEXT    NOT NULL CHECK (length(texte_brut) > 0),    -- l'expression de NM, exacte : « +1d6/NM », « 3NM = Croix 1x1 », « IC pour 3 NM »
  contexte         TEXT    NOT NULL CHECK (length(contexte) > 0),      -- le passage de la cellule qui la contient et dit ce qu'elle modifie
  increment_brut   TEXT,
  increment_entier INTEGER,
  pas_nm           INTEGER CHECK (pas_nm IN (1, 3)),
  seuil_nm         INTEGER CHECK (seuil_nm BETWEEN 1 AND 3),
  origine          TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (sort_id, champ, rang),
  CHECK (instr(contexte, texte_brut) > 0),
  CHECK ((nature = 'par_nm'  AND increment_brut IS NOT NULL AND pas_nm IS NOT NULL AND seuil_nm IS NULL)
      OR (nature = 'palier'  AND seuil_nm IS NOT NULL AND increment_brut IS NULL AND increment_entier IS NULL AND pas_nm IS NULL)
      OR (nature = 'texte'   AND seuil_nm IS NULL AND increment_brut IS NULL AND increment_entier IS NULL AND pas_nm IS NULL))
) STRICT, WITHOUT ROWID;

-- Sort <-> altération d'état. INDEX DÉRIVÉ DU TEXTE (la source n'a pas de colonne « états ») : l'importeur ne retient que les
-- tournures explicites, et `relation` redit la tournure, pas une règle :
--   'inflige' : « Inflige / infliger / Rend la cible / État « … » <état> [n] » ;
--   'prend'   : « pour ne pas prendre / ne pas être <état> [n] » (état subi en cas d'échec du jet ; qui le subit — la cible ou
--               le lanceur — se lit dans l'extrait) ;
--   'soigne'  : « soigner [un état de] <état>, <état>… ».
-- `extrait` donne la phrase d'où la ligne est tirée, `forme_trouvee` le mot rapproché de l'état (table d'alias de l'importeur).
-- Non exhaustif : une mention libre (« Coma. », « lien de gel », « Peur 3 pour la cible ») n'est pas retenue.
CREATE TABLE sort_etat (
  sort_id        TEXT    NOT NULL REFERENCES sort(id),
  etat_id        TEXT    NOT NULL REFERENCES etat(id),
  relation       TEXT    NOT NULL CHECK (relation IN ('inflige', 'prend', 'soigne')),
  rang           INTEGER NOT NULL CHECK (rang >= 1),    -- occurrence dans le sort (un même état peut revenir : stade 1 puis stade 2)
  stade          INTEGER CHECK (stade BETWEEN 1 AND 3), -- nombre qui suit le nom (« brûlure 2 », « gel 1 »), sinon NULL
  champ          TEXT    NOT NULL CHECK (champ IN ('type', 'cout', 'zone', 'dsb', 'effets')),
  forme_trouvee  TEXT    NOT NULL,
  extrait        TEXT    NOT NULL,
  origine        TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref     TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (sort_id, etat_id, relation, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX sort_etat_etat ON sort_etat (etat_id, relation);

-- Étiquettes d'un sort : un mot-clé du glossaire (mot_cle) posé sur un sort (décision R114 du propriétaire, migration 0067 : « Il faudra d'ailleurs
-- redéfinir ce qu'est un sort "grenade" autrement que pas juste son nom (un tag en base par exemple, qu'on pourrait utiliser pour d'autres choses ») :
-- le site reconnaît un sort à son étiquette, jamais à son nom (les +11 dégâts de « Pardon ?!? » du Grenadier vont aux sorts étiquetés « Sort
-- grenade »). 0067 pose « Sort grenade » (id `sort-grenade`) sur les 14 sorts « Grenade… », un dans chaque magie (réponse du propriétaire à la
-- question Q20, 1) ; 0079 pose « Sort fer » (id `sort-fer`, décision R164 : les +2 dégâts de « ... Brutale » en posture Focus vont aux sorts
-- étiquetés) sur les 13 sorts « Fer… », un par magie sauf l'Arcane et le Potentiel Illimité. Pas d'ordre (un sort se lit avec ses étiquettes dans l'ordre de leur libellé)
-- ni de provenance (origine, source_ref : une décision du propriétaire, pas une cellule ; feuille de route). Une étiquette est une règle posée par
-- décision : pas de cascade vers mot_cle (à la différence de page_tag), la clé étrangère refuse de supprimer un mot-clé qui étiquette encore un sort ;
-- le site refuse aussi de le supprimer ou de le fusionner (409 : client/serveur/edition-chronologie.mjs#verifierSansSort) et protège « Sort grenade »
-- et « Sort fer » (décision R164), dont il se sert (client/src/lib/mots-cles.mjs#MOTS_CLES_PROTEGES).
CREATE TABLE sort_mot_cle (
  sort_id     TEXT NOT NULL REFERENCES sort(id),
  mot_cle_id  INTEGER NOT NULL REFERENCES mot_cle(id),   -- mot_cle.id (entier depuis la migration 0113)
  PRIMARY KEY (sort_id, mot_cle_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX sort_mot_cle_mot_cle ON sort_mot_cle (mot_cle_id);   -- « les sorts grenades » : tous les sorts qui portent un mot-clé

-- Types de dégâts : une ligne par valeur fermée des colonnes de type de dégâts (arme_degats.type_degats, arme_elementaire_degats.type_degats,
-- armure_degats.type_degats, personnage_arme.type_degats_choisi, magie_resistance.cible_physique, invocation_resistance.cible_degat,
-- creature_capacite_resistance.cible_degat, creature_attaque_type.type), et ce qui la lie au glossaire (migration 0125, demande du propriétaire du
-- 2026-11-14 : « les armes et armures référencera leur type ou résistance (taille, estoc et frappe) via ce mot clé », « Si ils existent! »).
-- Ces colonnes gardent leur valeur et leur CHECK, sans clé étrangère vers cette table (choix du propriétaire : leurs données et leur format ne
-- changent pas). Pas de libellé ici : le mot-clé (ou la magie) donne le nom affiché.
-- Migration 0130 (R298) : onze types écrits par les attaques des cartes de monstre (monstre_attaque_type.type, clé étrangère vers cette table),
-- chacun lié à la magie du même nom : foudre, lumiere, arcane, sang, terre, ombre, corruption, espace-temps, vide, vent, necromancie. La liste
-- des id ne s'élargit que par migration : un type hors liste sans magie du même nom reste une question au propriétaire (R298).
-- Migration 0173 (R406) : `acide`, sans magie ni mot-clé (les défenses de 9 cartes le citent).
--   mot_cle_id : le mot-clé du type (Taille, Estoc, Frappe) ; NULL quand le glossaire n'en a pas (physique, sonore). Pas de cascade, comme
--                sort_mot_cle : la clé étrangère refuse de supprimer un mot-clé qui définit un type de dégâts.
--   magie_id   : un type élémentaire se lie à la magie du même nom (choix du propriétaire pour feu, eau, glace, attaques de créature, comme
--                creature_attaque_type, dont la magie se lit ici depuis la 0170 ; R298 pour les onze de 0130) ; son mot-clé est celui de la magie (magie.mot_cle_id). Le CHECK
--                fixe la magie de chaque id (les id de magie sont figés) : NULL pour les autres, jamais avec mot_cle_id.
CREATE TABLE type_degats (
  id          TEXT    NOT NULL PRIMARY KEY CHECK (id IN ('taille', 'estoc', 'frappe', 'physique', 'sonore', 'feu', 'eau', 'glace',
                                                         'foudre', 'lumiere', 'arcane', 'sang', 'terre', 'ombre', 'corruption',
                                                         'espace-temps', 'vide', 'vent', 'necromancie', 'acide')),
  mot_cle_id  INTEGER REFERENCES mot_cle(id),
  magie_id    TEXT    REFERENCES magie(id),
  CHECK (magie_id IS (CASE id
    WHEN 'feu'          THEN 'magies/magie-du-feu'
    WHEN 'eau'          THEN 'magies/magie-de-leau'
    WHEN 'glace'        THEN 'magies/magie-de-la-glace'
    WHEN 'foudre'       THEN 'magies/magie-de-la-foudre'
    WHEN 'lumiere'      THEN 'magies/magie-de-la-lumiere'
    WHEN 'arcane'       THEN 'magies/magie-de-larcane'
    WHEN 'sang'         THEN 'magies/magie-du-sang'
    WHEN 'terre'        THEN 'magies/magie-de-la-terre'
    WHEN 'ombre'        THEN 'magies/magie-de-lombre'
    WHEN 'corruption'   THEN 'magies/magie-de-la-corruption'
    WHEN 'espace-temps' THEN 'magies/magie-de-lespace-temps'
    WHEN 'vide'         THEN 'magies/magie-du-vide'
    WHEN 'vent'         THEN 'magies/magie-du-vent'
    WHEN 'necromancie'  THEN 'magies/magie-de-la-necromancie'
  END)),
  CHECK (magie_id IS NULL OR mot_cle_id IS NULL)
) STRICT;

-- Les cibles génériques des défenses de monstre (migration 0173, R406) : celles qui ne sont ni un état ni un type de dégâts, liste fermée comme `type_degats` (elle ne
-- s'élargit que par migration). Pas de libellé : l'écriture de la source est le texte `cible` de la défense (« Magie », « Arme physique », « Toutes les altérations d’états », « Maladie », « Contrôle mentale »).
CREATE TABLE cible_defense_generique (
  id TEXT NOT NULL PRIMARY KEY CHECK (id IN ('magie', 'arme-physique', 'toutes-les-alterations-detats', 'maladie', 'controle-mentale'))
) STRICT, WITHOUT ROWID;

-- Fils de commentaires du Sommaire ancrés en A1 : commentaires de cellules supprimées, sans sort identifiable (certains portent
-- des textes de règle). Conservés tels quels, sans rattachement inventé.
CREATE TABLE commentaire_orphelin (
  id         TEXT    NOT NULL PRIMARY KEY,           -- 'magies#commentaire-orphelin:<empreinte>' ; '…~2' si le même texte figure dans deux fils (6 cas)
                                                             -- (le rang du fil dans le .xlsx n'entre pas dans l'identifiant)
  empreinte  TEXT    NOT NULL CHECK (length(empreinte) = 12 AND empreinte NOT GLOB '*[^0-9a-f]*'),
                                                             -- 12 premiers caractères hexadécimaux de sha256(texte en UTF-8) ; db:check la recalcule
  occurrence INTEGER NOT NULL CHECK (occurrence >= 1),       -- n° d'apparition de ce texte parmi les fils : 1, sauf texte répété
  onglet     TEXT    NOT NULL,
  cellule    TEXT    NOT NULL,
  resolu     INTEGER NOT NULL CHECK (resolu IN (0, 1)),
  texte      TEXT    NOT NULL,
  origine    TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  UNIQUE (empreinte, occurrence),
  CHECK (id = 'magies#commentaire-orphelin:' || empreinte || CASE WHEN occurrence > 1 THEN '~' || occurrence ELSE '' END)
) STRICT;

-- Légende commune des 14 tables de sorts (identique dans chaque onglet) : « IC = Instant Cast » et les trois modes d'obtention
-- d'un niveau de maîtrise (N, L, C).
CREATE TABLE legende_sort (
  code        TEXT NOT NULL PRIMARY KEY,             -- 'IC', 'N', 'L', 'C', 'NM'
  groupe      TEXT NOT NULL CHECK (groupe IN ('type', 'obtention_nm', 'abreviation')),
  libelle     TEXT NOT NULL,                         -- « Instant Cast », « Par Niveau »…
  description TEXT,                                  -- complément de la source (IC : « Le sort ne consomme pas le Tour du joueur… »)
  origine     TEXT NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref  TEXT NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- Règles de magie qui valent pour toutes les magies (Sommaire!A31 du classeur V8 : « Règle spéciale pour sort niveau 5 », gardée par R237 (7) ;
-- Sommaire!AP1 du classeur de Décembre : « CHOSES A SAVOIR », les spécialisations, R236, migration 0117, titre = sa première ligne).
CREATE TABLE regle_magie (
  id           TEXT    NOT NULL PRIMARY KEY,         -- 'magies#regle:<slug du titre>' ('magies#regle:regle-speciale-pour-sort-niveau-5')
  titre        TEXT    NOT NULL,                     -- début du texte jusqu'à « : »
  niveau_sort  INTEGER CHECK (niveau_sort BETWEEN 1 AND 5),   -- niveau de sort concerné quand le titre le dit
  texte        TEXT    NOT NULL,                     -- cellule entière, telle qu'écrite
  origine      TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'magies'),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- ====================================================================================================================
-- 4. ANNEXES DES MAGIES : états, résistances, météo, modes hyper et super (famille « annexes »)
-- Altérations d'état (`etat` : id 'guide/liste-des-alterations-d-etat#etat:<slug>', visé par les autres domaines), résistances, météo, modes.
-- ====================================================================================================================

-- Les 6 paliers de la fiche (Personnage!BA2:BA12) : une valeur de résistance V (somme des crans) donne un palier.
-- V >= 3 immunité, 2 grande résistance, 1 résistance, -1 vulnérabilité, -2 grande vulnérabilité, V <= -3 sensibilité ; V = 0 : neutre
-- (aucune ligne). Les bornes sont lues dans les formules BI2:BI12 (BDD!V > 2, = 2, = 1, = -1, = -2, < -2).
-- Les multiplicateurs sont ceux de la décision R155 (migration 0074, remplace R70) : =0, ÷3, ÷2, x2, x3, x4 ; la fiche auto V15.2.2 écrit ÷4, x4 et x8.
CREATE TABLE resistance_palier (
  id             TEXT    NOT NULL PRIMARY KEY CHECK (id IN ('immunite', 'grande_resistance', 'resistance', 'vulnerabilite', 'grande_vulnerabilite', 'sensibilite')),
  libelle        TEXT    NOT NULL UNIQUE,                    -- « Grande résistance »
  valeur_min     INTEGER,                                    -- V >= valeur_min ; NULL = pas de borne basse
  valeur_max     INTEGER,                                    -- V <= valeur_max ; NULL = pas de borne haute
  multiplicateur REAL    NOT NULL CHECK (multiplicateur >= 0),   -- « dégâts subis ÷3 » -> 1/3 ; « =0 » -> 0 ; « x4 » -> 4 (R155)
  effet_brut     TEXT    NOT NULL,                           -- « dégâts subis ÷3 »
  ordre          INTEGER NOT NULL UNIQUE CHECK (ordre >= 1), -- ordre d'affichage de la fiche (immunité en premier)
  origine        TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref     TEXT    NOT NULL CHECK (length(source_ref) > 0),
  CHECK (valeur_min IS NOT NULL OR valeur_max IS NOT NULL),
  CHECK (valeur_min IS NULL OR valeur_max IS NULL OR valeur_min <= valeur_max)
) STRICT;

-- La matrice de résistance de la fiche auto (Magie!F2:S16, table resistance_magie) est retirée (migration 0051) : décision R90, l'Arcane et la
-- Corruption se résistent l'une à l'autre, comme le disent leurs listes dans le classeur V8 (magie_resistance), seule lecture des résistances entre magies.

-- Résistances et faiblesses d'une combinaison de deux magies (bi-magie) : calculées depuis magie_resistance (la vue v_resistance_combinaison, retirée par la migration 0186, les
-- calculait ; décisions R85, R86 : le tableau « Résistance Faiblesse » de l'onglet Statistiques, qui les recopiait, est ignoré).

-- ▸ ALTÉRATIONS D'ÉTAT (classeur V8, onglet « Altération détats » : 20 blocs de 5 lignes)
CREATE TABLE etat (
  id              TEXT    NOT NULL PRIMARY KEY CHECK (id GLOB 'guide/liste-des-alterations-d-etat#etat:*'),
  nom             TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                   -- « Pétrifié », « Surcharge Magique » (retours à la ligne de la cellule remplacés par une espace)
  ordre           INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),    -- ordre de l'onglet
  type            TEXT    NOT NULL CHECK (type IN ('physique', 'mental')),
  magie_liee_brut TEXT,                                      -- cellule « Magie Liée » sur une ligne : « Temps/ Espace », « Arcane/ Corruption » ; NULL pour « / »
  origine         TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Magie(s) liée(s) d'une altération : 14 altérations sur 21 en ont (Surcharge Magique : deux, Arcane et Corruption ; Somnolence, « Ombre (Songe) » :
-- l'Ombre, la spécialisation SONGE restant dans magie_liee_brut, migration 0117). Les 7 autres ont « / » dans la source et aucune ligne ici.
-- R417 : une altération liée par magie (la Somnolence de la spécialité Songe n'est pas une altération liée ; `magie_liee_brut` garde « Ombre (Songe) » comme texte de la source) ;
-- aucune contrainte d'unicité sur `magie_id` : R417 dit « en principe », et une ligne encore posée par le contenu ne doit pas arrêter une migration.
CREATE TABLE etat_magie (
  etat_id    TEXT    NOT NULL REFERENCES etat(id),
  magie_id   TEXT    NOT NULL REFERENCES magie(id),
  rang       INTEGER NOT NULL CHECK (rang BETWEEN 1 AND 2),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (etat_id, magie_id),
  UNIQUE (etat_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX etat_magie_magie ON etat_magie (magie_id);

-- Effet d'une altération par stade (colonnes « Stade 1 », « Stade 2 », « Stade 3 »). Pour 6 altérations la source fusionne les trois
-- colonnes en une seule cellule : une ligne, stade NULL (la source ne distingue pas de stade). Texte tel que dans la cellule.
CREATE TABLE etat_stade (
  etat_id    TEXT    NOT NULL REFERENCES etat(id),
  rang       INTEGER NOT NULL CHECK (rang BETWEEN 1 AND 3),
  stade      INTEGER CHECK (stade BETWEEN 1 AND 3),          -- NULL = cellule fusionnée sur les trois stades
  effet      TEXT    NOT NULL,
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (etat_id, rang),
  CHECK (CASE WHEN stade IS NULL THEN rang = 1 ELSE stade = rang END)
) STRICT, WITHOUT ROWID;

-- Effet d'une altération selon la résistance ou la vulnérabilité de la cible (colonnes AQ / AV : une paire « libellé / effet » par
-- ligne du bloc). Les paliers sont ceux de resistance_palier (« Résistances » de la source = 'resistance'). Une paire dont l'effet
-- est vide dans la source n'a pas de ligne.
CREATE TABLE etat_palier (
  etat_id      TEXT    NOT NULL REFERENCES etat(id),
  palier_id    TEXT    NOT NULL REFERENCES resistance_palier(id),
  libelle_brut TEXT    NOT NULL,                             -- « Résistances », « Grande vulnérabilité »
  effet        TEXT    NOT NULL,
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (etat_id, palier_id),
  CHECK (palier_id <> 'immunite')
) STRICT, WITHOUT ROWID;

CREATE INDEX etat_palier_palier ON etat_palier (palier_id);

-- ▸ MÉTÉO (classeur V8, onglet « Météo » : une entrée de 7 lignes par météo)
CREATE TABLE meteo (
  id          TEXT    NOT NULL PRIMARY KEY CHECK (id GLOB 'guide/meteo#meteo:*'),
  nom         TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                       -- « Pluie diluvienne »
  ordre       INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  description TEXT    NOT NULL,
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Effets d'une météo : une ligne « - … » de la cellule « Effet(s) » = une ligne. Pour la forme « Élément X = +N dégâts, +M Soin » (ou « Magie X = … »)
-- les colonnes typées sont renseignées (élément = magie, bonus signés) ; la forme « (TOUR PAIR) +10 dégâts | (TOUR IMPAIR) -10 dégâts »
-- (Éclipse) remplit les deux colonnes par tour. Toute autre ligne reste du texte (type 'autre'), y compris « Toutes les autres magies = -3 dégâts ».
CREATE TABLE meteo_effet (
  meteo_id           TEXT    NOT NULL REFERENCES meteo(id),
  rang               INTEGER NOT NULL CHECK (rang >= 1),
  type               TEXT    NOT NULL CHECK (type IN ('element', 'autre')),
  texte              TEXT    NOT NULL,                       -- la ligne, sans le tiret : « Élément Lumière = +6 dégâts, +6 Soin »
  element_magie_id   TEXT    REFERENCES magie(id),           -- type 'element' : la magie visée
  degats             INTEGER,                                -- « +6 dégâts » -> 6 ; « -5 dégâts » -> -5 ; NULL si la ligne n'en dit pas
  soin               INTEGER,                                -- « +6 Soin » -> 6
  degats_tour_pair   INTEGER,                                -- « (TOUR PAIR) +10 dégâts » -> 10 (Éclipse)
  degats_tour_impair INTEGER,                                -- « (TOUR IMPAIR) -10 dégâts » -> -10
  origine            TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref         TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (meteo_id, rang),
  CHECK ((type = 'element') = (element_magie_id IS NOT NULL)),
  CHECK (type = 'element' OR (degats IS NULL AND soin IS NULL AND degats_tour_pair IS NULL AND degats_tour_impair IS NULL)),
  CHECK (type = 'autre' OR degats IS NOT NULL OR soin IS NOT NULL OR degats_tour_pair IS NOT NULL),
  CHECK ((degats_tour_pair IS NULL) = (degats_tour_impair IS NULL)),
  CHECK (degats_tour_pair IS NULL OR (degats IS NULL AND soin IS NULL))
) STRICT, WITHOUT ROWID;

CREATE INDEX meteo_effet_element ON meteo_effet (element_magie_id, degats) WHERE element_magie_id IS NOT NULL;

-- Textes d'explication du classeur « Mode hyper et co » (Mode Hyper!AA1, AA14, AA30 ; Mode Super!AI1) : cellule entière, telle quelle.
-- Les chiffres qu'ils contiennent (niveau 2, 10 %, durée = niveau ÷ 2…) sont aussi dans regle_constante.
-- Les trois textes du Mode Hyper gardent le préfixe de la page « Liste des effets mode hyper » (guide/liste-des-effets-mode-hyper, identifiants
-- figés : les registres de corrections les citent) ; la page est retirée (migration 0095, demande du propriétaire : un doublon de guide/le-mode-hyper)
-- et ils sont rattachés à guide/le-mode-hyper. Le dernier CHECK n'admet que cette exception.
CREATE TABLE mode_texte (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (instr(id, '#texte:') > 0),   -- '<page>#texte:<normalize(intitule)>' (db:check recalcule la fin)
  mode       TEXT    NOT NULL CHECK (mode IN ('hyper', 'super')),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  intitule   TEXT    NOT NULL,                               -- première ligne de la cellule : « Au delà des limites »
  texte      TEXT    NOT NULL,                               -- cellule entière
  page_id    TEXT    NOT NULL REFERENCES page(id),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (mode, rang),
  CHECK (substr(id, 1, length(page_id) + 7) = page_id || '#texte:'
      OR (page_id = 'guide/le-mode-hyper' AND id GLOB 'guide/liste-des-effets-mode-hyper#texte:*'))
) STRICT;

CREATE INDEX mode_texte_page ON mode_texte (page_id);

-- « Au delà des limites » (Mode Hyper!AA14) : conséquences d'un mode hyper maintenu N tours de plus, une fois relâché.
CREATE TABLE mode_hyper_depassement (
  tours      INTEGER NOT NULL PRIMARY KEY CHECK (tours BETWEEN 1 AND 5),   -- « 3 tours supplémentaires » -> 3
  effet      TEXT    NOT NULL,                               -- « 3 croix caractéristiques aléatoires pendant 24h. »
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- Mode super : objets légendaires ou enchantés (Mode Super!A3:T59). Cellule « Effets mode super » = « Effet passif = … / Effet actif = … » ;
-- la partie après le « = » est NULL quand elle est vide dans la source (10 objets sur 15 n'ont encore aucun effet écrit).
CREATE TABLE mode_super_objet (
  id           TEXT    NOT NULL PRIMARY KEY CHECK (id GLOB 'guide/liste-des-effets-mode-super#objet:*'),
  nom          TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                      -- colonne « Objet » : « Excalibur/ Joyeuse » ; le premier est la cellule numérique 400.0, conservée telle quelle
  ordre        INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  effet_passif TEXT,
  effet_actif  TEXT,
  effets_brut  TEXT    NOT NULL,                             -- cellule « Effets mode super » entière
  description  TEXT,                                         -- colonne « Description/apparence »
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'annexes'),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Effets du mode hyper que le site de dev tient (migration 0178, constat B5 : l'ancienne table mêlait ces 58 lignes modifiables et 217 lectures archivées,
-- désormais dans mode_hyper_lecture). Une ligne par cible, selon `version` :
--   version 'onglet_magie' : classeur V8, bloc « Capacité Mode Hyper » de chaque onglet de magie (15 magies : mono, bi ou forme complète) ; clé `magie_id` ;
--   version 'onglet_race'  : classeur « Les races », bloc « Capacité Mode Hyper » de l'onglet de chaque race (décision du propriétaire : PRIME sur la
--                            fiche pour les races ; migration 0007, `nom` = nom de la capacité ; la cible est le nom de la race, lié par `race_id` : la copie `libelle`, retirée à la 0186, ne le doublait plus) ; clé `race_id` ; Fongoïde et
--                            Gémidien : onglets 21 et 22 de la mise à jour de Décembre (migration 0120, R239 ; rang 28 et 29, après l'index du classeur).
--   variante 'mono' / 'bi' : colonnes « Mono magie » / « Bi magie » ; 'mono_et_bi' : cellule fusionnée sur les deux ; 'forme_complete' : Potentiel
--   Illimité (« Forme Complète ») ; NULL pour une race (la source n'en distingue pas). `variante_brut` : libellé de colonne écrit.
CREATE TABLE mode_hyper_effet (
  id            TEXT    NOT NULL PRIMARY KEY,                -- magie : 'onglet_magie:magies/magie-du-sang:mono' ; race : 'onglet_race:races/humain'
  version       TEXT    NOT NULL CHECK (version IN ('onglet_magie', 'onglet_race')),
  rang          INTEGER NOT NULL CHECK (rang >= 1),          -- rang de la cible dans la source au sein de la version : mono et bi d'une même magie ont le même rang
  magie_id      TEXT    REFERENCES magie(id),
  race_id       TEXT    REFERENCES race(id),
  variante      TEXT    CHECK (variante IN ('mono', 'bi', 'mono_et_bi', 'forme_complete')),
  variante_brut TEXT,                                        -- libellé de colonne : « Mono-Magie », « Bi-magie », « Forme Complète » ; NULL si la source n'en écrit pas
  effet         TEXT    NOT NULL,                            -- cellule telle quelle
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('annexes', 'magies', 'races')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  nom           TEXT,                                        -- nom de la capacité quand la source en écrit un (version 'onglet_race' : « Sang du condamné ») ; NULL sinon
  CHECK ((version = 'onglet_magie' AND magie_id IS NOT NULL AND race_id IS NULL AND variante IS NOT NULL)
      OR (version = 'onglet_race'  AND race_id IS NOT NULL AND magie_id IS NULL AND variante IS NULL))
) STRICT;
CREATE UNIQUE INDEX mode_hyper_effet_rang ON mode_hyper_effet (version, rang, variante) WHERE variante IS NOT NULL;
CREATE UNIQUE INDEX mode_hyper_effet_rang_race ON mode_hyper_effet (version, rang) WHERE variante IS NULL;
CREATE INDEX mode_hyper_effet_magie ON mode_hyper_effet (magie_id, variante) WHERE magie_id IS NOT NULL;
CREATE INDEX mode_hyper_effet_race  ON mode_hyper_effet (race_id) WHERE race_id IS NOT NULL;

-- Les LECTURES archivées du mode hyper (migration 0178, constat B5), en lecture seule : plusieurs lectures du même sujet coexistent et ne disent pas toujours
-- la même chose ; elles sont TOUTES conservées, une ligne par (version, cible), et la requête choisit sa version (aucune source ne dit laquelle prévaut,
-- voir ecart_source). Aucune n'est écrite par le site de dev ; les deux lectures qu'il tient sont dans mode_hyper_effet.
--   version 'classeur_modes' : classeur « Mode hyper et co », onglet Mode Hyper (général, 15 magies mono / bi, 27 races) ;
--   version 'magie_masque'   : classeur V8, onglet masqué « Mode Hyper (Magie) » (14 magies seules + 73 couples + « Avantages de base ») ;
--   version 'fiche'          : fiche auto V15.2.2 : Magie!V2:W16 (15 magies mono / bi), Personnage!BI32 (« Effets de base »), Race!W (races).
--   portee 'general' : effet commun (libelle = « Général » ou le titre de l'encadré) ; 'magie' : une magie ; 'duo' : un couple de magies
--   (version 'magie_masque') ; 'race' : une race (variante NULL : la source n'en distingue pas).
--   variante : comme mode_hyper_effet ; le couple d'une version 'magie_masque' est une variante 'bi'.
CREATE TABLE mode_hyper_lecture (
  id            TEXT    NOT NULL PRIMARY KEY,                -- general : 'classeur_modes:general:2:mono' ; magie : 'classeur_modes:magies/magie-du-sang:mono' ;
                                                             -- duo : 'magie_masque:duo:magies/magie-du-sang+magies/magie-du-feu' ; race : 'fiche:races/humain'
  version       TEXT    NOT NULL CHECK (version IN ('classeur_modes', 'magie_masque', 'fiche')),
  portee        TEXT    NOT NULL CHECK (portee IN ('general', 'magie', 'duo', 'race')),
  rang          INTEGER NOT NULL CHECK (rang >= 1),          -- rang de la cible dans la source au sein de (version, portee) : mono et bi d'une même magie ont le même rang
  libelle       TEXT    NOT NULL,                            -- cible telle qu'écrite : « Général », « Temps/Espace », « Sang + Vide », « Namazus »
  magie_id      TEXT    REFERENCES magie(id),
  magie2_id     TEXT    REFERENCES magie(id),                -- portee 'duo' : seconde magie du couple (ordre de la source)
  race_id       TEXT    REFERENCES race(id),
  variante      TEXT    CHECK (variante IN ('mono', 'bi', 'mono_et_bi', 'forme_complete')),
  variante_brut TEXT,                                        -- libellé de colonne : « Mono-Magie », « Bi-magie », « Forme Complète » ; NULL si la source n'en écrit pas
  effet         TEXT    NOT NULL,                            -- cellule telle quelle
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('annexes', 'magies', 'races')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne et, depuis la 0178, le commentaire de cellule du .xlsx (colonne `commentaire` retirée)
  CHECK ((portee = 'general' AND magie_id IS NULL AND magie2_id IS NULL AND race_id IS NULL)
      OR (portee = 'magie'   AND magie_id IS NOT NULL AND magie2_id IS NULL AND race_id IS NULL)
      OR (portee = 'duo'     AND magie_id IS NOT NULL AND magie2_id IS NOT NULL AND race_id IS NULL)
      OR (portee = 'race'    AND race_id IS NOT NULL AND magie_id IS NULL AND magie2_id IS NULL)),
  CHECK ((portee = 'race') = (variante IS NULL)),
  CHECK (portee <> 'duo' OR (COALESCE(variante, '') = 'bi' AND version = 'magie_masque')),
  CHECK (portee <> 'race' OR version IN ('classeur_modes', 'fiche'))
) STRICT;
CREATE UNIQUE INDEX mode_hyper_lecture_rang ON mode_hyper_lecture (version, portee, rang, variante) WHERE variante IS NOT NULL;
CREATE UNIQUE INDEX mode_hyper_lecture_rang_race ON mode_hyper_lecture (version, portee, rang) WHERE variante IS NULL;
CREATE INDEX mode_hyper_lecture_magie ON mode_hyper_lecture (magie_id, version, variante) WHERE magie_id IS NOT NULL;
CREATE INDEX mode_hyper_lecture_magie2 ON mode_hyper_lecture (magie2_id) WHERE magie2_id IS NOT NULL;
CREATE INDEX mode_hyper_lecture_race  ON mode_hyper_lecture (race_id) WHERE race_id IS NOT NULL;

-- ====================================================================================================================
-- 5. DIEUX
-- Une seule table `dieu` (28 noms : la liste « Dieu choisi » de la fiche + la colonne « Dieux » de la feuille Magie). `magie_dieu` (section 3) relie un dieu à sa magie.
-- ====================================================================================================================

-- Noms de la liste déroulante « Dieu choisi » (Personnage!S5, 26 valeurs) et de la colonne « Dieux » de la feuille Magie (X2:X29).
-- Les sources ne disent pas quelles entrées sont des divinités (« Pas de Dieu choisi », « Agnostique »… figurent dans les deux listes) :
-- aucune classification n'est ajoutée. Le dieu inné d'une magie est dans magie_dieu (domaine magies).
CREATE TABLE dieu (
  id               TEXT    NOT NULL PRIMARY KEY,
  nom              TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),
  ordre_choix      INTEGER UNIQUE CHECK (ordre_choix >= 1),   -- rang dans la liste S5 ; NULL = absent de cette liste (Eirnn, Onir)
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'fiche'),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  mot_cle_id       INTEGER REFERENCES mot_cle(id)   -- le mot-clé de la page du dieu (migration 0158 : la page de même titre que le nom) ; NULL : le dieu n'a pas de page
) STRICT;
CREATE UNIQUE INDEX dieu_mot_cle ON dieu (mot_cle_id) WHERE mot_cle_id IS NOT NULL;   -- deux dieux n'ont jamais le même mot-clé (migration 0158) ; clé étrangère

-- ====================================================================================================================
-- 5 bis. CHRONOLOGIE : les événements datés du Codex et des races (famille « chronologie » ; migration 0035, docs/chronologie.md)
-- Pages /chronologie/<id>/ : une par événement, ouverte à droite d'une frise verticale en dégradé, chevrons Haut et Bas (client/src/lib/chronologie.mjs).
-- Les lignes viennent du registre tools/chronologie/evenements.json, résolu contre le texte des pages par tools/chronologie/chronologie.mjs :
-- le texte d'un extrait est COPIÉ d'une page du Codex (lore/…) ou d'une race (races/…), jamais réécrit.
-- ====================================================================================================================

-- Un événement, dans l'ordre de lecture (`rang`) : un fait que le Codex ou une page de race date, plus l'ouverture « Au début » (Origine du monde, les trois
-- premières races), les « Date inconnue » de la liste des Impacts et « Aujourd'hui » (Situation actuelle). Le titre d'un événement de la page « Les Impacts
-- mineur et majeur » est la ligne de la liste, telle quelle ; les autres titres sont du site, faits des mots de leurs extraits.
CREATE TABLE evenement (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
                                                     -- adresse /chronologie/<id>/ ; court, choisi dans tools/chronologie/evenements.json, puis figé
  rang       INTEGER NOT NULL UNIQUE CHECK (rang >= 1),        -- ordre à date égale (la frise trie par époque, année, rang : lib/chronologie.mjs#ordonner) ;
                                                               -- un événement créé sur le site prend le plus grand + 1 (migration 0043 : plus forcément contigu)
  titre      TEXT    NOT NULL CHECK (length(titre) > 0),
  titre_cle  TEXT    NOT NULL CHECK (titre_cle NOT GLOB '*[^a-z0-9-]*' AND titre_cle NOT GLOB '*--*' AND titre_cle NOT GLOB '-*' AND titre_cle NOT GLOB '*-'),
  epoque     TEXT    NOT NULL CHECK (epoque IN ('debut', 'datee', 'inconnue', 'aujourdhui')),   -- place dans la frise (EPOQUES de lib/chronologie.mjs)
  annee      INTEGER,                                          -- année écrite par la source (signe moins compris) ; NULL hors de l'époque 'datee'
  annee_fin  INTEGER,                                          -- seconde année d'un intervalle écrit (« dans les ans -400 à -350 ») ; NULL sinon
  portee     TEXT    CHECK (portee IN ('majeur', 'mineur')),   -- « Impact majeur » / « Impact mineur » : liste de la page « Les Impacts mineur et majeur »
  lieu       TEXT    CHECK (lieu IS NULL OR length(lieu) > 0), -- le lieu entre parenthèses de cette liste, tel quel (« Erisia », « Ici et là »)
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'chronologie'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),  -- provenance du premier extrait
  CHECK ((epoque = 'datee') = (annee IS NOT NULL)),
  CHECK (annee_fin IS NULL OR annee_fin > annee),
  CHECK (lieu IS NULL OR portee IS NOT NULL)
) STRICT;

-- Les blocs de description d'un événement, dans l'ordre (la « Description » et le « Lien » de la demande du propriétaire : le texte d'un bloc et sa page).
-- À l'import, un bloc est un extrait : un passage contigu d'une page, copié de page.corps_md (Markdown) tel qu'il était à l'import ; une modification de la
-- page sur le site de dev ne refait pas l'extrait (test/chronologie.test.mjs relit les pages dans leur état d'import). Depuis la migration 0043, un bloc se
-- modifie, s'ajoute et se retire sur le site de dev (serveur/edition-chronologie.mjs) : son texte, et son lien vers une page du wiki (ou aucun).
CREATE TABLE evenement_extrait (
  evenement_id TEXT    NOT NULL REFERENCES evenement(id),
  rang         INTEGER NOT NULL CHECK (rang >= 1),
  page_id      TEXT    REFERENCES page(id),                -- le lien du bloc (légende sous le texte) ; NULL : aucun (bloc écrit sur le site de dev)
  section      TEXT    CHECK (section IS NULL OR length(section) > 0),   -- titre de la section de la page où commence le passage ; NULL = avant tout titre,
                                                                         -- ou lien changé sur le site de dev
  texte        TEXT    NOT NULL CHECK (length(texte) > 0),
  date_brut    TEXT    CHECK (date_brut IS NULL OR instr(texte, date_brut) > 0),   -- l'expression de date du passage, surlignée ; NULL = aucune
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'chronologie'),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),   -- « CODEX Maverick › <page> › <section> », « Les races › <onglet> › <section> »,
                                                                  -- « Site de dev › édition du AAAA-MM-JJ »
  PRIMARY KEY (evenement_id, rang),
  CHECK (page_id IS NOT NULL OR section IS NULL)
) STRICT, WITHOUT ROWID;
CREATE INDEX evenement_extrait_page_fk ON evenement_extrait (page_id);

-- Les catégories de la chronologie (migration 0043, demande du propriétaire : « Les mots clés sont trop nombreux et trop libres pour faire de vraies
-- catégories stables. Le filtre sera donc sous forme de liste déroulante sur un champ catégorie. On peut choisir plusieurs catégories pour chaque entrée,
-- mais pas pour le filtre. Le mode édition ajoute un bouton pour pouvoir créer, modifier et supprimer une catégorie. Une catégorie supprimée la retire de
-- l'entrée. ») : un vocabulaire à part, créé sur le site de dev (aucune à l'import : rien dans les sources ne range les événements). id = normalize(libelle)
-- à la création, puis FIGÉ (adresse /chronologie/?filtre=<id>) ; jamais « sans-categorie », la valeur du filtre « Sans catégorie (à trier) » (site de dev
-- seulement) ; un id n'est jamais réutilisé (historique du site). Deux catégories n'ont jamais la même écriture (libelle_cle). Affichées dans l'ordre de
-- leur libellé.
CREATE TABLE categorie_chronologie (
  id          TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-' AND id <> 'sans-categorie'),
  libelle     TEXT    NOT NULL CHECK (length(libelle) > 0),
  libelle_cle TEXT    NOT NULL UNIQUE CHECK (length(libelle_cle) > 0 AND libelle_cle NOT GLOB '*[^a-z0-9-]*' AND libelle_cle NOT GLOB '*--*' AND libelle_cle NOT GLOB '-*' AND libelle_cle NOT GLOB '*-')
                                                     -- normalize(libelle) ; client/scripts/db-check.mjs le vérifie
) STRICT;

-- Les catégories d'un événement (plusieurs au choix). Un événement sans catégorie est « Sans catégorie (à trier) ». Supprimer une catégorie retire ses
-- lignes (ON DELETE CASCADE : le service les note une à une).
CREATE TABLE evenement_categorie (
  evenement_id TEXT    NOT NULL REFERENCES evenement(id),
  categorie_id TEXT    NOT NULL REFERENCES categorie_chronologie(id) ON DELETE CASCADE,
  PRIMARY KEY (evenement_id, categorie_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX evenement_categorie_categorie ON evenement_categorie (categorie_id);

-- ====================================================================================================================
-- 6. CLASSES, SPÉCIALITÉS, CAPACITÉS (famille « classes »)
-- id d'une classe = id de sa page ; id d'une capacité = id de SA page ('capacites/<classe>-<nom>') : une page par capacité, une ligne par page.
-- ====================================================================================================================

-- CATÉGORIES DU SOMMAIRE
-- Les six en-têtes de colonne du Sommaire (A1, C1, E1, G1, I1, K1) : « Classe Physique Corps à Corps », « Classe Physique
-- Distance », « Classe Magique », « Classe Hybride », « Classe Hybride Animal », « Classe spéciale ».
CREATE TABLE categorie_classe (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),   -- normalize(libelle)
  libelle    TEXT    NOT NULL UNIQUE,                               -- en-tête du Sommaire, tel quel
  ordre      INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),            -- rang de la colonne dans le Sommaire (1 = la plus à gauche)
  note       TEXT,                                                  -- texte posé sous la liste des classes de la catégorie (Sommaire!E10 pour « Classe Magique »)
  am_base    INTEGER CHECK (am_base >= 0),                          -- « Octroie 4 AM de base par classe magique » -> 4 ; NULL = la note n'en dit rien.
                                                                    -- Extrait du texte de `note` uniquement ; la fiche auto applique une liste de classes écrite
                                                                    -- en dur (BDD!H40) qui diffère : voir design.md §12, points ouverts.
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  CHECK (am_base IS NULL OR note IS NOT NULL)
) STRICT;

-- CLASSE : une ligne par onglet de classe (41 : les 39 du classeur V7, le Boxeur et le Porte-étendard de la migration 0119, décision R238 (1))
CREATE TABLE classe (
  id                 TEXT    NOT NULL PRIMARY KEY REFERENCES page(id),   -- = id de la page (entité typée qui a SA page)
  nom                TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),    -- nom de l'onglet = nom dans le Sommaire (« Cuirassé », « Orios ») = titre de la page.
                                                 -- Les 13 classes « Hybride Animal » portent le nom de leur race, sans suffixe (migration 0009).
  nom_cle            TEXT    NOT NULL UNIQUE CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),    -- normalize(nom) : 'cuirasse', 'mage-bleu' ; sert aux jointures par nom avec les autres domaines
  categorie_id       TEXT    NOT NULL REFERENCES categorie_classe(id),   -- colonne du Sommaire où la classe est listée
  ordre              INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),         -- rang dans le Sommaire : catégories de gauche à droite, puis de haut en bas
  -- « Don de départ » (A2:F5) : trois nombres entiers par onglet. La fiche auto les lit comme « PV / Chakra / Barrière LVL 1 »
  -- (BDD!K30, K32, K34) : voir la requête n° 6 du domaine classes dans queries.json (« apport à un niveau donné »). Aucune autre valeur par niveau n'existe.
  sante_depart       INTEGER NOT NULL CHECK (sante_depart >= 0),
  chakra_depart      INTEGER NOT NULL CHECK (chakra_depart >= 0),
  barriere_depart    INTEGER NOT NULL CHECK (barriere_depart >= 0),
  -- Blocs de départ, cellule telle qu'écrite (retours à la ligne et « - » de liste conservés).
  -- Les listes « Maîtrise Arme » (A7), « Maîtrise Armures » (A11), « Inventaire de départ » (G3) et le plafond de bouclier ne sont plus stockés (migration
  -- 0168) : les lignes typées (classe_maitrise_arme, classe_maitrise_armure, classe_objet_depart) sont la source (R366) ; la vue v_classe_depart les rend.
  arme_depart        TEXT,                       -- « Arme de départ » : G7 (« Arme en acier selon la maîtrise »)
  armure_depart      TEXT,                       -- « Armure de départ » : G11
  chose_a_savoir     TEXT,                       -- bloc « CHOSE A SAVOIR » (colonne Z) : note libre de règle ; NULL = bloc absent OU intitulé sans texte (Bimane)
  description_titre  TEXT,                       -- titre du texte de présentation de la classe (AM1) : « Description Guerrier »
  description       TEXT,                        -- texte de présentation (AM2). NULL : Anansi, Goleois (titre sans texte), Grenadier (pas de zone de description)
  origine            TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref         TEXT    NOT NULL CHECK (length(source_ref) > 0), -- onglet + zones lues (départ, à savoir, description) + cellule du Sommaire
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  magie_innee_id     TEXT    REFERENCES magie(id),  -- magie innée qui RÉSERVE la classe : sans elle on ne prend pas la classe (elle ne l'impose plus, décision
                                                 -- R238 (5), migration 0119). Archimage : Potentiel Illimité (« CHOSE A SAVOIR » de son onglet, décision R23, migration 0015) ;
                                                 -- NULL pour les autres classes. Contrôlé par v_personnage_controle (classe_reservee)
  magie_innee_exclue_id TEXT  REFERENCES magie(id)   -- magie innée qui FERME la classe, à tous les rangs. Mage Bleu : Potentiel Illimité (« CHOSE A SAVOIR » de son
                                                 -- onglet : « Un potentiel illimité ne peut pas avoir cette classe. », décision R25, migration 0020) ; NULL pour les autres.
                                                 -- Contrôlé par v_personnage_controle (classe_exclue)
) STRICT;

CREATE INDEX classe_categorie ON classe (categorie_id, ordre);   -- « les classes d'une catégorie »

CREATE UNIQUE INDEX classe_magie_innee ON classe (magie_innee_id) WHERE magie_innee_id IS NOT NULL;   -- une magie innée impose au plus une classe

CREATE INDEX classe_magie_innee_exclue ON classe (magie_innee_exclue_id) WHERE magie_innee_exclue_id IS NOT NULL;   -- « les classes que ferme une magie innée »

-- SPÉCIALITÉ : deux par classe, choisies au niveau de classe 10
-- Onglet normal : bannières en majuscules de la ligne 17 (A17 = rang 1, X17 = rang 2) ; description = titre + texte dans la zone AM.
-- Archimage (pas de bannières) : les deux cartouches « Lvl 10 » J18 (Élémentaliste) et U18 (Occultiste), que la fiche auto
-- lit comme spécialités (BDD!I2, I3 : Archimage!L18, W18) ; pas de description.
CREATE TABLE specialite (
  id                TEXT    NOT NULL PRIMARY KEY,
  classe_id         TEXT    NOT NULL REFERENCES classe(id),
  rang              INTEGER NOT NULL CHECK (rang >= 1),   -- 1 = bannière de gauche (A17), 2 = bannière de droite (X17)
  nom               TEXT    NOT NULL CHECK (length(nom) > 0),                     -- telle qu'écrite dans la bannière (« ÉPÉISTE », « MAÎTRE D'ARME ») ; Archimage : nom du cartouche
  nom_cle           TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),                     -- normalize(nom)
  description_titre TEXT,                                 -- « Description Épéiste »
  description       TEXT,                                 -- NULL : titre sans texte (Tueur, Archer/Grand Archer, Mage Bleu, Anansi, Goleois) ou pas de zone
  origine           TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref        TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (classe_id, rang),
  UNIQUE (classe_id, nom_cle),
  UNIQUE (id, classe_id),                                 -- cible de la clé étrangère composite de capacite
  CHECK (substr(id, 1, length(classe_id) + 12) = classe_id || '#specialite:')
) STRICT;

-- CAPACITÉ (aptitude) : une ligne par page `capacites/<slug>` (694 depuis la migration 0119, 660 avant). Une aptitude du classeur = cellule « Lvl N » + nom + bloc d'effet + cellule de type.
-- Les choix « l'un OU l'autre » ne sont pas un attribut : ils se lisent dans la mise en page (view v_capacite_exclusive) :
--   nature = 'classe'     : colonne P de l'onglet (Lvl 1, Lvl 5, Lvl 20) ; specialite_id NULL ; reçue sans choix.
--   nature = 'specialite' : le cartouche « Lvl 10 » qui porte le nom de la spécialité ; les DEUX cartouches sont sur la même ligne et s'excluent.
--   nature = 'choix'      : les colonnes d'aptitudes (Lvl 10, 15, 20). Onglet normal : deux colonnes sous chaque bannière (specialite_id renseignée),
--                           côte à côte sur la même ligne : l'une OU l'autre. Archimage : groupes de 2 ou 3 colonnes sans spécialité (specialite_id NULL),
--                           y compris les deux cartouches « Lvl 10 » (Élémentaliste, Occultiste : règle du site, capacites.mjs ; la fiche V15.2.2 les lit
--                           comme des spécialités, d'où les deux lignes `specialite` de l'Archimage, sans capacité rattachée).
--   ligne = ligne de la cellule « Lvl N » dans l'onglet (ordre de haut en bas) ; rang = position de gauche à droite sur la ligne, parmi les capacités
--   du même groupe (même specialite_id ; NULL = sans spécialité). « Niveau de classe >= N » est la lecture de la fiche, le classeur ne l'écrit pas.
-- Cinq capacités sont écrites mot pour mot dans deux classes (Contre-attaque, Rage, Gigantisme, Glissade, Sang contrôlé) : deux lignes, deux pages.
CREATE TABLE capacite (
  id             TEXT    NOT NULL PRIMARY KEY REFERENCES page(id),   -- 'capacites/anansi-anti-corps'
  classe_id      TEXT    NOT NULL REFERENCES classe(id),
  specialite_id  TEXT,
  niveau         INTEGER NOT NULL CHECK (niveau >= 1),               -- N de « Lvl N »
  nature         TEXT    NOT NULL CHECK (nature IN ('classe', 'specialite', 'choix')),
  ligne          INTEGER NOT NULL CHECK (ligne >= 1),
  rang           INTEGER NOT NULL CHECK (rang >= 1),
  nom            TEXT    NOT NULL CHECK (length(nom) > 0),                                   -- tel qu'écrit : « Contact », « Puni-moi ... », « ... plus fort ! »
  nom_cle        TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),                                   -- normalize(nom) ; NON unique (noms portés par des effets différents) ; '' si aucun caractère ASCII
  type           TEXT    CHECK (type IN ('passif', 'actif', 'action', 'reaction', 'variable')),
                                                                     -- premier mot de type_brut, sans accent ni casse. Vocabulaire du guide : Passif, Actif, Action, Réaction (type_don)
  type_brut      TEXT,                                               -- cellule de type telle qu'écrite : « Actif (2 fois/combat) », « Réaction (1/combat) »
  limite_nombre  INTEGER CHECK (limite_nombre >= 0),                 -- N de « (N fois/période) » ou « (N/période) » ; NULL pour toute autre forme
  limite_periode TEXT,                                               -- période de cette limite, minuscules (« combat », « 24h », « jour », « tour »…) ; NULL avec limite_nombre
  effet          TEXT,                                               -- bloc d'effet, texte libre (retours à la ligne et listes « - » conservés)
  origine        TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref     TEXT    NOT NULL CHECK (length(source_ref) > 0), -- plage de l'aptitude dans l'onglet : « Classe Maverick V7 › Guerrier › P4:U9 »
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  FOREIGN KEY (specialite_id, classe_id) REFERENCES specialite (id, classe_id),   -- la spécialité est bien celle de la classe (inactif si NULL)
  CHECK (nature <> 'classe' OR specialite_id IS NULL),
  CHECK (nature <> 'specialite' OR specialite_id IS NOT NULL),
  CHECK ((limite_nombre IS NULL) = (limite_periode IS NULL)),
  CHECK (limite_nombre IS NULL OR type_brut IS NOT NULL)
) STRICT;
-- Un emplacement physique = une seule capacité (l'expression remplace NULL par '' : UNIQUE ignore les NULL).
CREATE UNIQUE INDEX capacite_emplacement ON capacite (classe_id, ligne, COALESCE(specialite_id, ''), rang);
CREATE INDEX capacite_niveau     ON capacite (classe_id, niveau, ligne, rang);   -- « capacités d'une classe au niveau N »
CREATE INDEX capacite_ligne      ON capacite (classe_id, ligne);                 -- choix exclusifs : même ligne

-- OBJETS DE DÉPART
-- Glossaire « OBJETS DES INVENTAIRES DE DEPART » (Sommaire!A21, une grande cellule : un objet par paragraphe, « nom : description »).
-- Rangé aussi dans la page ressources/objets-de-depart-des-classes (dont les objets sont les sous-entités).
CREATE TABLE objet_depart (
  id          TEXT    NOT NULL PRIMARY KEY,
  nom         TEXT    NOT NULL CHECK (length(nom) > 0),                          -- « P fiole rouge », « KDR Arme », « Corde (5-10m) »
  nom_cle     TEXT    NOT NULL UNIQUE CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),                   -- normalize(nom)
  description TEXT    NOT NULL,
  ordre       INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),   -- rang dans la cellule du glossaire
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK (instr(id, '#objet:') > 0)
) STRICT;

-- Inventaire de départ : une ligne par objet de la cellule « Inventaire de départ » (G3), dans l'ordre. Le texte de chaque
-- objet est conservé tel qu'écrit (« P fiole rouge », « corde (5m) », « Bandage (x3) ») : les noms ne sont pas normalisés
-- dans le classeur. « A OU B » (« KDR Arme OU carquois N ») est écrit par la source : une ligne par option (option 1, 2).
-- objet_depart_id n'est renseigné que si le texte de l'option, sans un éventuel suffixe « (xN) », est le nom d'un objet du
-- glossaire (casse, accents et tirets ignorés) ; sinon NULL (« corde (5m) » : le glossaire dit « Corde (5-10m) »).
-- Ces lignes sont la source : le texte de la cellule se rend par la vue v_classe_depart (migration 0168).
CREATE TABLE classe_objet_depart (
  id               INTEGER PRIMARY KEY,                  -- identité stable d'un objet de départ (migration 0168, R376) : l'édition du texte de la classe le garde quand l'objet ne change pas
  classe_id        TEXT    NOT NULL REFERENCES classe(id),
  rang             INTEGER NOT NULL CHECK (rang >= 1),   -- position dans la liste de la cellule (1 à 5)
  option           INTEGER NOT NULL CHECK (option >= 1), -- 1 sauf pour « A OU B » (A = 1, B = 2)
  texte            TEXT    NOT NULL,
  objet_depart_id  TEXT    REFERENCES objet_depart(id),
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  UNIQUE (classe_id, rang, option)
) STRICT;

CREATE INDEX classe_objet_depart_objet ON classe_objet_depart (objet_depart_id) WHERE objet_depart_id IS NOT NULL;

-- MAÎTRISES DE DÉPART : cellules « Maîtrise Arme » (A7:F9) et « Maîtrise Armures » (A11:F13) de l'onglet de la classe.
-- Chaque ligne de la liste à tirets est une ligne de ces deux tables (la cellule se rend par la vue v_classe_depart, migration 0168). Règle d'or : une colonne typée n'est remplie que pour une forme SANS AMBIGUÏTÉ (même analyseur à l'import et dans db:check :
-- tools/db/classes_maitrise.py) ; une ligne qui ne ressemble à aucune forme reconnue garde son texte (`brut`) et le reste est NULL.
-- Aucun ordre « Légère < Intermédiaire < Lourde » n'est écrit ici : seules les bornes écrites sont stockées (« Légère à Lourde »).
-- `arme_depart`, `armure_depart` (« Arme en acier selon la maîtrise », « Armure de Peau, Bocle cuir ») restent du texte : ce sont des phrases de règle
-- qui dépendent d'autres cellules, pas des listes (design.md §12).
CREATE TABLE classe_maitrise_armure (
  classe_id  TEXT    NOT NULL REFERENCES classe(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),               -- position dans la liste (1 = première ligne)
  brut       TEXT    NOT NULL CHECK (length(brut) > 0),        -- la ligne sans son tiret de liste : « Légère à Intermédiaire », « Bouclier classe 1 à 5 »
  objet      TEXT    CHECK (objet IN ('armure', 'bouclier')),  -- NULL = forme non reconnue (« Aucun », « Comment ça une armure ? »)
  poids_min  TEXT    CHECK (poids_min IN ('Légère', 'Intermédiaire', 'Lourde')),   -- armure : bornes écrites ; « Légère » seul = min et max
  poids_max  TEXT    CHECK (poids_max IN ('Légère', 'Intermédiaire', 'Lourde')),
  classe_min INTEGER CHECK (classe_min BETWEEN 1 AND 5),       -- bouclier : « Bouclier classe 1 à 3 » ; « Bouclier de classe 1 » = 1 à 1
  classe_max INTEGER CHECK (classe_max BETWEEN 1 AND 5),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),  -- « Classe Maverick V7 › Guerrier › A11:F13 »
  PRIMARY KEY (classe_id, rang),
  -- `IS` et non `=` : objet NULL (forme non reconnue) doit refuser toute valeur typée (NULL = 'armure' vaut NULL et ferait passer le CHECK)
  CHECK ((objet IS 'armure') = (poids_min IS NOT NULL AND poids_max IS NOT NULL)),
  CHECK ((objet IS 'bouclier') = (classe_min IS NOT NULL AND classe_max IS NOT NULL)),
  CHECK ((poids_min IS NULL) = (poids_max IS NULL) AND (classe_min IS NULL) = (classe_max IS NULL)),     -- deux bornes ou aucune
  CHECK (classe_min IS NULL OR classe_min <= classe_max)
) STRICT, WITHOUT ROWID;

CREATE INDEX classe_maitrise_armure_objet ON classe_maitrise_armure (objet, poids_max, classe_max);

CREATE TABLE classe_maitrise_arme (
  classe_id  TEXT    NOT NULL REFERENCES classe(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),               -- position dans la liste (1 = première ligne)
  brut       TEXT    NOT NULL CHECK (length(brut) > 0),        -- la ligne sans son tiret de liste : « 1 maîtrise Épée », « 1 maîtrise au choix (sauf Épée) »
  forme      TEXT    CHECK (forme IN ('nommee', 'au_choix', 'repartie')),
                                                               -- nommee = « N maîtrise <arme> » ; au_choix = « … au choix » ; repartie = « N maîtrise à répartir … » ;
                                                               -- NULL = la ligne ne commence pas par « N maîtrise(s) »
  nombre     INTEGER CHECK (nombre >= 1),                      -- N de « N maîtrise(s) »
  arme       TEXT,                                             -- forme nommee : l'arme telle qu'écrite (« Épée », « Hast », « Arme Jet ») ; NULL sinon
  arme_famille_id TEXT REFERENCES arme_famille(id),            -- forme nommee : la famille d'armes que l'écriture désigne (« Hast » : lance-arme-dhast), jamais ARME DE MONSTRES (R45) ; NULL sinon
  categorie  TEXT    CHECK (categorie IN ('contact', 'distance')),   -- forme au_choix : « arme contact au choix », « arme à distance au choix » ;
                                                               -- les familles de chaque catégorie : arme_famille.categorie (décision R127)
  sauf       TEXT,                                             -- forme au_choix : « (sauf épée) » -> « épée » (tel qu'écrit)
  sauf_arme_famille_id TEXT REFERENCES arme_famille(id),       -- forme au_choix : la famille que désigne le « sauf » ; NULL sans « sauf »
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),  -- « Classe Maverick V7 › Guerrier › A7:F9 »
  PRIMARY KEY (classe_id, rang),
  -- `IS` et non `=` : forme NULL (ligne qui ne commence pas par « N maîtrise(s) ») doit refuser toute valeur typée
  CHECK ((forme IS NULL) = (nombre IS NULL)),
  CHECK ((forme IS 'nommee') = (arme IS NOT NULL)),
  CHECK ((arme IS NULL) = (arme_famille_id IS NULL)),
  CHECK (categorie IS NULL OR forme IS 'au_choix'),
  CHECK (sauf IS NULL OR forme IS 'au_choix'),
  CHECK ((sauf IS NULL) = (sauf_arme_famille_id IS NULL))
) STRICT, WITHOUT ROWID;

CREATE INDEX classe_maitrise_arme_arme_famille ON classe_maitrise_arme (arme_famille_id) WHERE arme_famille_id IS NOT NULL;

CREATE INDEX classe_maitrise_arme_sauf_famille ON classe_maitrise_arme (sauf_arme_famille_id) WHERE sauf_arme_famille_id IS NOT NULL;

-- SOURCES DE MAÎTRISE D'ARME (décisions R148 à R151, migration 0076) : ce que donne chaque ligne de classe_maitrise_arme et chaque don (capacite.effet),
-- en parts, telles que les lit client/src/lib/maitrise-arme.mjs (lireLigneDeClasse, lireDon), que test/maitrise-arme-sources.test.mjs rejoue sur toute la
-- base (un changement du lecteur ou d'un texte demande de réécrire ces lignes). Rien n'est déduit : seul ce que le texte écrit compte, jamais le nom du
-- don ni celui de la classe ; une source qui ne donne aucun point de maîtrise d'arme n'a pas de ligne. Une fiche enregistre le choix d'une famille par
-- point à choisir (personnage_maitrise_choix, sous la source : don ou ligne de classe) ; les points de chaque famille se calculent (v_personnage_maitrise_arme).
-- Tables de règles tirées des textes, sans provenance (`origine`, `source_ref` : retirées à la 1.0) ; une source supprimée emporte ses parts.
-- Depuis la migration 0167 (chantier 9, constat C4) : une part a un `id` entier, sa source se lit par ses deux parents exclusifs (`capacite_id`, ou
-- `classe_id` + `classe_rang`), jamais par un texte qui les redit ; la liste des familles proposées à une part à choisir se calcule (v_maitrise_arme_part_famille)
-- d'après `choix_base` et `choix_sauf_arme_famille_id`, et n'est plus stockée.
--   genre 'imposee' : `points` sur une famille fixe (`arme_famille_id`), sans choix (« 1 maîtrise Épée », « +2 points de maîtrise Arcs » ; R151 : chaque
--                     nom d'une ligne nommée désigne sa famille, comme les « sauf » de R138) ;
--   genre 'choix'   : `points` choix d'un point, chacun parmi les options de la part (v_maitrise_arme_part_famille) ; au plus `limite_famille` points de
--                     la part sur une même famille quand la source l'écrit (Maître d'arme 2, Combattant libre 3, lignes Bimane, Frappeur, Mercenaire 1 ;
--                     « catégorie » = famille, la limite ne compte que les points de cette source : R150) ; NULL = rien d'écrit, répartition libre (R150) ;
--   genre 'suit'    : `points` (signés : le −1 de l'Épéiste) sur la famille choisie pour la ligne `au_choix` de la classe du don (« avec l'arme
--                     déterminée avant », « de l'autre arme choisie » : R151), sans choix ; `sauf_arme_famille_id` : la famille pour laquelle la part ne
--                     retire rien quand c'est elle qui est choisie (« -1 point de maîtrise de l'autre arme (sauf si c'est dague) » : R346 (6), migration 0140).
-- `rang` est le rang de la part dans le texte de sa source (1 = la première) ; une source a au plus une part 'choix' (test/maitrise-arme.test.mjs).
CREATE TABLE maitrise_arme_part (
  id              INTEGER PRIMARY KEY,                              -- clé de la part (migration 0167) ; la source d'une fiche n'en dépend pas (voir personnage_maitrise_choix)
  rang            INTEGER NOT NULL CHECK (rang >= 1),               -- rang de la part dans le texte de la source
  capacite_id     TEXT    REFERENCES capacite(id) ON DELETE CASCADE,   -- la source est un don ; NULL pour une ligne de classe
  classe_id       TEXT,                                             -- la source est une ligne de classe_maitrise_arme (classe_id, classe_rang) ; NULL pour un don
  classe_rang     INTEGER,
  genre           TEXT    NOT NULL CHECK (genre IN ('imposee', 'choix', 'suit')),
  points          INTEGER NOT NULL CHECK (points <> 0),             -- points de la part, signés (le −1 de l'Épéiste, R151) ; toujours > 0 pour une part à choisir
  arme_famille_id TEXT    REFERENCES arme_famille(id),              -- la famille imposée ('imposee' seulement ; jamais ARME DE MONSTRES, R45 : test)
  limite_famille  INTEGER CHECK (limite_famille >= 1),              -- 'choix' : au plus N points de la part sur une même famille, quand la source l'écrit (R150)
  -- Colonne ajoutée par la migration 0140 (décision R346 (6)) : la famille que la part 'suit' laisse intacte, lue par lib/maitrise-arme.mjs (`sauf` d'une part
  -- 'suit') ; NULL = la part s'applique à toute famille choisie. Jamais sur une part 'imposee' ou 'choix' ; jamais ARME DE MONSTRES (R45 : test).
  sauf_arme_famille_id TEXT REFERENCES arme_famille(id) CHECK (sauf_arme_famille_id IS NULL OR genre = 'suit'),
  -- Les familles proposées à chaque point d'une part 'choix' (R148 à R151, migration 0167 ; avant, une ligne par famille dans maitrise_arme_part_famille) : la
  -- base que la source écrit, `toutes` (toutes les familles maîtrisables), `contact` ou `distance` (la catégorie de la ligne : « contact », « à distance » ;
  -- « corps à corps » = contact : R127, R151 ; arme_famille.categorie), ou `liste` (la liste écrite, « entre Masse, Pugilat, Bâton combat » : maitrise_arme_part_liste) ;
  -- moins la famille de son « sauf » (R138). NULL pour une part qui n'est pas à choisir.
  choix_base      TEXT    CHECK (choix_base IN ('toutes', 'contact', 'distance', 'liste')),
  choix_sauf_arme_famille_id TEXT REFERENCES arme_famille(id),      -- 'choix' : la famille retirée de la base (« (sauf épée) », R138) ; jamais avec `liste`
  FOREIGN KEY (classe_id, classe_rang) REFERENCES classe_maitrise_arme (classe_id, rang) ON DELETE CASCADE,
  CHECK ((capacite_id IS NULL) <> (classe_id IS NULL)),             -- un don ou une ligne de classe, jamais les deux ni aucun
  CHECK ((classe_id IS NULL) = (classe_rang IS NULL)),
  CHECK ((genre = 'imposee') = (arme_famille_id IS NOT NULL)),
  CHECK (genre = 'choix' OR limite_famille IS NULL),
  CHECK (genre <> 'choix' OR points > 0),
  CHECK (genre <> 'suit' OR capacite_id IS NOT NULL),               -- seul un don suit la maîtrise au choix de sa classe
  CHECK ((genre = 'choix') = (choix_base IS NOT NULL)),
  CHECK (choix_sauf_arme_famille_id IS NULL OR (genre = 'choix' AND choix_base <> 'liste'))
) STRICT;

CREATE UNIQUE INDEX maitrise_arme_part_capacite ON maitrise_arme_part (capacite_id, rang) WHERE capacite_id IS NOT NULL;   -- « les parts d'un don » (dons acquis)

CREATE UNIQUE INDEX maitrise_arme_part_classe ON maitrise_arme_part (classe_id, classe_rang, rang) WHERE classe_id IS NOT NULL;   -- « les parts des lignes d'une classe »

CREATE INDEX maitrise_arme_part_arme_famille ON maitrise_arme_part (arme_famille_id) WHERE arme_famille_id IS NOT NULL;

-- La liste que d'une part `choix_base = 'liste'` écrit (R148 à R151 : « 2 maîtrises à répartir entre Masse, Pugilat, Bâton combat » du Frappeur) ; les autres
-- parts n'ont aucune ligne ici : leurs familles se calculent d'après leur base (v_maitrise_arme_part_famille). Jamais ARME DE MONSTRES (R45 : test).
CREATE TABLE maitrise_arme_part_liste (
  part_id         INTEGER NOT NULL REFERENCES maitrise_arme_part(id) ON DELETE CASCADE,
  arme_famille_id TEXT    NOT NULL REFERENCES arme_famille(id),
  PRIMARY KEY (part_id, arme_famille_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX maitrise_arme_part_liste_arme ON maitrise_arme_part_liste (arme_famille_id);

-- NM de sorts gagnés qu'écrit un don (décision R154, migration 0076) : le N de « Gagne N niveaux de maîtrise (NM) » (lib/maitrise-arme.mjs#nmGagnesDuDon,
-- rejoué sur toute la base par test/maitrise-arme-sources.test.mjs ; l'Ocultomancien « Maîtrise », 4, seul à l'écrire). Un don acquis
-- (v_personnage_don_acquis) les ajoute aux NM gagnés par les niveaux : règle sorts_nm_total de v_personnage_controle (sort_nm_max ne les lit pas).
CREATE TABLE capacite_nm_gagne (
  capacite_id  TEXT    NOT NULL PRIMARY KEY REFERENCES capacite(id) ON DELETE CASCADE,
  nm           INTEGER NOT NULL CHECK (nm >= 1)
) STRICT, WITHOUT ROWID;

-- TABLEAU LIBRE D'UN ONGLET
-- Tableau sans titre sous les aptitudes de Mage Bleu (A58:AR127, 14 lignes de 5 rangées : libellé en A, texte en G). Chaque libellé est un
-- nom de magie en majuscules (SANG, ESPACE/TEMPS, NÉCROMANCIE…) et chaque texte une ou plusieurs lignes « (Passif) Nom. Effet. ».
-- Le classeur ne donne pas de titre à ce tableau : rien n'est déduit de son rôle. Depuis la migration 0153 (relecture du 2026-12-14, constat C7), le
-- tableau n'a plus de table propre : une ligne est une magie de la classe (classe_annexe_entree.magie_id), son libellé le nom de la magie en majuscules, son
-- texte les entrées de cette magie jointes par un saut de ligne (type_brut || ' ' || nom || '. ' || effet, dans l'ordre de `rang`), et les lignes se
-- rangent dans l'ordre des magies (magie.ordre) : les 14 lignes de Mage Bleu se retrouvaient ainsi à l'identique.
-- Les entrées du tableau libre, une par ligne « (Type) Nom. Effet » du texte d'une ligne du tableau (décision R181, migration 0088 : « Il devra
-- choisir l'un dons disponible en bas de la fiche de la classe du mage bleu, limité sa magie innée (sauf mention contraire) pour le don "secondaire". »).
-- Mage Bleu : 54 entrées, 3 ou 4 par magie (Arcane et Espace/Temps en ont 3). Découpage sans rien réécrire : la ligne de la source est exactement
-- type_brut || ' ' || nom || '. ' || effet (test/db-r181-dons-variables.test.mjs). Le texte parle de « cette créature » : il est cité tel quel. La magie d'une
-- entrée est celle de sa ligne du tableau (migration 0153 : clé étrangère directe, comme la classe). R67 laisse ce tableau à part des capacités de monstre
-- communes.
-- id = '<classe_id>#entree:<libelle_cle de la ligne>:<normalize(nom) à la création>' (« classes/mage-bleu#entree:sang:temeraire »), figé : un nom
-- corrigé garde son id. Les choix des fiches : personnage_don_obtenu.
CREATE TABLE classe_annexe_entree (
  id             TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),
  classe_id      TEXT    NOT NULL REFERENCES classe(id),
  magie_id       TEXT    NOT NULL REFERENCES magie(id),                      -- la magie de la ligne du tableau
  rang           INTEGER NOT NULL CHECK (rang >= 1),                 -- position de l'entrée dans le texte de la ligne, de haut en bas
  nom            TEXT    NOT NULL CHECK (length(nom) > 0),           -- tel qu'écrit, entre la parenthèse et le premier « . » : « Attrape-moi ! », « 25h »
  nom_cle        TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),   -- normalize(nom)
  type           TEXT    NOT NULL CHECK (type IN ('passif', 'actif', 'action', 'reaction')),   -- premier mot de type_brut, sans accent ni casse (comme capacite.type)
  type_brut      TEXT    NOT NULL CHECK (length(type_brut) > 0),     -- l'en-tête tel qu'écrit, parenthèses comprises : « (Actif 2 fois/combat) », « (Passif] » (Terre)
  limite_brute   TEXT,                                               -- la limite de l'en-tête, telle qu'écrite : « 2 fois/combat », « 1 fois/tour » ; NULL sans limite
  limite_nombre  INTEGER CHECK (limite_nombre >= 1),                 -- N de « N fois/période » (comme capacite.limite_nombre) ; NULL pour toute autre forme
  limite_periode TEXT,                                               -- période de cette limite, telle qu'écrite (« combat », « tour ») ; NULL avec limite_nombre
  effet          TEXT    NOT NULL CHECK (length(effet) > 0),         -- le reste de la ligne, tel qu'écrit (« cette créature »…)
  origine        TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'classes'),
  source_ref     TEXT    NOT NULL CHECK (length(source_ref) > 0),    -- la plage de la ligne du tableau
  remarque       TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (classe_id, magie_id, rang),
  CHECK ((limite_nombre IS NULL) = (limite_periode IS NULL)),
  CHECK (limite_nombre IS NULL OR limite_brute IS NOT NULL)
) STRICT, WITHOUT ROWID;

-- La liste d'un don « Variable » (capacite.type = 'variable' ; décision R181, migration 0088) : le don obtient une entrée du tableau libre de sa classe
-- (classe_annexe_entree), sur la ligne de la magie que son texte vise. `magie` : 'innee' (« lié à sa magie innée » : Mimétisme, Mime, Principale,
-- Ultime raison) ou 'acquise' (« lié à sa magie acquise » : Secondaire, la « mention contraire » de R181 ; sans magie acquise, il ne se choisit pas :
-- règle don_obtenu_sans_magie_acquise de v_personnage_controle). Écrite par la migration d'après le texte du don, relu par
-- test/db-r181-dons-variables.test.mjs. Le site de dev l'écrit, noté au journal : à la création d'un don « Variable » (réponse du propriétaire
-- « Demander la magie » : la magie est exigée, serveur/edition.mjs#magieDuDonVariable) et au changement de type (« Demander ou retirer » : passer à
-- « Variable » demande la magie, quitter « Variable » retire la ligne, serveur/edition.mjs#suivreLaMagieDuDon). Quand un don quitte « Variable » ou
-- que sa magie visée change (innée ↔ acquise), l'entrée qu'il a obtenue est retirée des fiches (personnage_don_obtenu), avec une note datée, comme pour
-- un don supprimé (R42 ; décision R192 (3) : serveur/fiches-retraits.mjs#retirerLesChoixDesDonsChanges).
CREATE TABLE capacite_variable (
  capacite_id  TEXT    NOT NULL PRIMARY KEY REFERENCES capacite(id) ON DELETE CASCADE,
  magie        TEXT    NOT NULL CHECK (magie IN ('innee', 'acquise'))
) STRICT, WITHOUT ROWID;

-- Plafond de NPM qu'un don acquis relève (décision R188, migration 0097) : « Semi-complet » de l'Archimage, 4 (« Permet d'utiliser les sorts de lvl 4 de
-- puissance. »). N'a d'effet que si la magie innée du personnage a un plafond (magie.npm_plafond) : plafond effectif = max(plafond de la magie innée,
-- plafonds des dons acquis, v_personnage_don_acquis) ; il relève le plafond sans ouvrir un NPM que le niveau n'ouvre pas (R188 (1) : min avec la puissance
-- magique du niveau, R16). Règle sort_puissance de v_personnage_controle ; lib/fiche-regles.mjs, `classes[].dons[].npm_plafond`. Écrite par la migration,
-- jamais relue du texte du don ; le site de dev ne l'écrit pas, mais un don supprimé sur le site retire sa ligne, notée au journal
-- (serveur/edition.mjs#retirerDon, qui appelle serveur/edition.mjs#retirerLesReglesDuDon).
CREATE TABLE capacite_npm_plafond (
  capacite_id  TEXT    NOT NULL PRIMARY KEY REFERENCES capacite(id) ON DELETE CASCADE,
  npm          INTEGER NOT NULL CHECK (npm BETWEEN 1 AND 5)
) STRICT, WITHOUT ROWID;

-- Dons acquis qui comptent comme une condition de plus dans le nombre d'emplacements de sorts, exactement comme une magie acquise (décision R189, migration
-- 0097) : « Grimoire » de l'Archimage (« Permet de débloquer les emplacements de sorts de magie acquise. »). R189 est ABROGÉE (R345 (6)) : Grimoire a disparu
-- avec l'Omnittant, qui remplace l'Archimage, et la table n'a plus de ligne (R236 (5) se lit sans lui) ; la structure reste. Il ne donnait pas de seconde magie (R176) : ni
-- Mode Hyper, ni Symbiose, ni palier NPM 5 réservé aux personnages sans magie acquise. Lu par le moteur seulement (lib/fiche-regles.mjs,
-- `classes[].dons[].condition_emplacements` ; lib/fiche-moteur.mjs#emplacementsDeSorts) : aucune règle de v_personnage_controle (aucun contrôle ne compte
-- les emplacements). Écrite par la migration, jamais relue du texte du don ; le site de dev ne l'écrit pas, mais un don supprimé sur le site retire sa
-- ligne, notée au journal (serveur/edition.mjs#retirerDon, qui appelle serveur/edition.mjs#retirerLesReglesDuDon).
CREATE TABLE capacite_condition_emplacements (
  capacite_id  TEXT    NOT NULL PRIMARY KEY REFERENCES capacite(id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

-- Bonus chiffrés d'un don, comptés par la fiche (décision R502, migration 0198 ; demande du propriétaire : « Il faudra repenser la table des dons pour inclure
-- ce type de bonus. ») : ce que le don donne tout le temps et que la fiche additionne (l'AM de base du Moine, la santé du Lutteur, l'initiative du
-- Myrmidon…), rangé comme une donnée du don et jamais relu de son texte. Un bonus de situation (« contre les non-morts ») n'a pas de ligne : le texte du don
-- le mentionne (R128) ; ni un don de classe ou une entrée qui n'est pas un passif. Posé sur un don de race, il remplace ce que l'ethnie porte déjà
-- (ethnie.bonus_ap…). Écrits et modifiés sur le site de dev, avec le don ; lus par lib/fiche-regles.mjs (`bonus` d'un don), comptés par
-- lib/fiche-moteur.mjs#bonusDesDons ; le vocabulaire et ses noms : lib/don-bonus.mjs#CIBLES_DES_BONUS.
-- Un bonus appartient à un seul don : un don de classe (`capacite_id`), une entrée du tableau annexe d'une classe (`entree_id`, les dons « Variable » du Mage
-- Bleu, R181) ou un don de race (`race_don_id`).
--   cible   : armure_ap, armure_am (de base), sante, chakra, barriere, initiative, vitesse_sol, vitesse_nage ; portee_armes et degats_armes : les armes de la
--             famille `arme_famille_id` (une ligne par famille quand le don en cite plusieurs) ou du genre `arme_genre`, ou toutes sans eux ; symbiose_am :
--             l'armure magique que donne la posture Symbiose (R100), multipliée par `valeur` ; degats_sorts (les sorts d'attaque, R102, R500), portee_sorts,
--             degats_subis et degats_magiques_subis (dégâts reçus, montant fixe retiré à la toute fin du calcul, R508) ;
--   arme_genre (R507) : contact, distance (catégorie de la famille), legeres (une compétence de l'arme est l'Arme Légère), elementaires, choisie (la famille
--             que le joueur choisit sur sa fiche pour ce don : personnage_don_choix) ; jamais avec `arme_famille_id` ;
--   posture_id : le bonus ne joue que dans cette posture ; mesure (R509) : « tous les N » compte N % de santé perdue ou N points de chakra du moment au lieu
--             de N niveaux ; zone (R510) : l'endroit du corps protégé (armure_ap, armure_am), `choisie` = choisi sur la fiche ; type_degats_id : degats_subis
--             contre ce seul type ; ce qui dépend du moment (posture, mesure, santé, chakra) ne vise jamais santé, chakra, barrière ni Symbiose ;
--   valeur  : signée (« perd -2 mouvement sur l'eau ») ; avec `pas` et `niveaux`, elle augmente de `pas` tous les `niveaux` niveaux, à l'inférieur (R110) :
--             valeur + pas × ⌊N ÷ niveaux⌋, N le niveau de la classe du don, ou le niveau global pour un don de race (avec `mesure`, N la santé perdue
--             en % ou le chakra du moment) ;
--   condition : sans_armure, avec_armure, deux_armes, sante_sous_moitie, chakra_sur_moitie, premier_coup_du_tour (dégâts reçus seulement) ; NULL = toujours.
CREATE TABLE don_bonus (
  id              INTEGER PRIMARY KEY,
  capacite_id     TEXT    REFERENCES capacite(id) ON DELETE CASCADE,
  entree_id       TEXT    REFERENCES classe_annexe_entree(id) ON DELETE CASCADE,
  race_don_id     TEXT    REFERENCES race_don(id) ON DELETE CASCADE,
  cible           TEXT    NOT NULL CONSTRAINT don_bonus_cible CHECK (cible IN ('armure_ap', 'armure_am', 'sante', 'chakra', 'barriere', 'initiative', 'vitesse_sol',
                                                                              'vitesse_nage', 'portee_armes', 'degats_armes', 'symbiose_am', 'degats_sorts',
                                                                              'portee_sorts', 'degats_subis', 'degats_magiques_subis')),
  arme_famille_id TEXT    REFERENCES arme_famille(id),   -- portee_armes, degats_armes : la seule famille visée ; NULL avec arme_genre NULL = toutes les armes
  valeur          INTEGER NOT NULL,
  pas             INTEGER,                               -- NULL : le bonus ne change pas avec le niveau ni la mesure
  niveaux         INTEGER,
  condition       TEXT    CONSTRAINT don_bonus_condition CHECK (condition IN ('sans_armure', 'avec_armure', 'deux_armes', 'sante_sous_moitie',
                                                                              'chakra_sur_moitie', 'premier_coup_du_tour')),   -- NULL = toujours
  arme_genre      TEXT    CONSTRAINT don_bonus_arme_genre CHECK (arme_genre IN ('contact', 'distance', 'legeres', 'elementaires', 'choisie')),
  posture_id      TEXT    REFERENCES posture(id),        -- le bonus ne joue que dans cette posture ; NULL = toutes
  mesure          TEXT    CONSTRAINT don_bonus_mesure CHECK (mesure IN ('sante_perdue', 'chakra')),   -- ce que « tous les N » (niveaux) compte ; NULL = le niveau
  zone            TEXT    CONSTRAINT don_bonus_zone CHECK (zone IN ('tete', 'torse', 'bras', 'jambes', 'choisie')),   -- armure_ap, armure_am : NULL = partout
  type_degats_id  TEXT    REFERENCES type_degats(id),    -- degats_subis : le seul type visé ; NULL = tous les coups
  CONSTRAINT don_bonus_un_seul_don CHECK ((capacite_id IS NOT NULL) + (entree_id IS NOT NULL) + (race_don_id IS NOT NULL) = 1),
  CONSTRAINT don_bonus_valeur CHECK (valeur <> 0 OR pas IS NOT NULL),
  CONSTRAINT don_bonus_progression CHECK ((pas IS NULL) = (niveaux IS NULL) AND (pas IS NULL OR (pas <> 0 AND niveaux >= 1))),
  CONSTRAINT don_bonus_famille CHECK ((arme_famille_id IS NULL AND arme_genre IS NULL) OR cible IN ('portee_armes', 'degats_armes')),
  CONSTRAINT don_bonus_famille_ou_genre CHECK (arme_famille_id IS NULL OR arme_genre IS NULL),
  CONSTRAINT don_bonus_mesure_avec_pas CHECK (mesure IS NULL OR pas IS NOT NULL),
  CONSTRAINT don_bonus_zone_armure CHECK (zone IS NULL OR cible IN ('armure_ap', 'armure_am')),
  CONSTRAINT don_bonus_type_de_degats CHECK (type_degats_id IS NULL OR cible = 'degats_subis'),
  CONSTRAINT don_bonus_moment CHECK (cible NOT IN ('sante', 'chakra', 'barriere', 'symbiose_am')
    OR (posture_id IS NULL AND mesure IS NULL AND (condition IS NULL OR condition NOT IN ('sante_sous_moitie', 'chakra_sur_moitie')))),
  CONSTRAINT don_bonus_premier_coup CHECK (condition IS NULL OR condition <> 'premier_coup_du_tour' OR cible IN ('degats_subis', 'degats_magiques_subis')),
  CONSTRAINT don_bonus_symbiose CHECK (cible <> 'symbiose_am' OR (valeur >= 2 AND pas IS NULL AND condition IS NULL))
) STRICT;

-- « les bonus d'un don » ; un don ne donne pas deux fois le même bonus : une dimension de plus (famille ou genre d'armes, condition, posture, mesure,
-- endroit, type de dégâts) en fait un autre
CREATE UNIQUE INDEX don_bonus_capacite ON don_bonus (capacite_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, ''), COALESCE(arme_genre, ''), COALESCE(posture_id, ''),
  COALESCE(mesure, ''), COALESCE(zone, ''), COALESCE(type_degats_id, '')) WHERE capacite_id IS NOT NULL;
CREATE UNIQUE INDEX don_bonus_entree ON don_bonus (entree_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, ''), COALESCE(arme_genre, ''), COALESCE(posture_id, ''),
  COALESCE(mesure, ''), COALESCE(zone, ''), COALESCE(type_degats_id, '')) WHERE entree_id IS NOT NULL;
CREATE UNIQUE INDEX don_bonus_race_don ON don_bonus (race_don_id, cible, COALESCE(arme_famille_id, ''), COALESCE(condition, ''), COALESCE(arme_genre, ''), COALESCE(posture_id, ''),
  COALESCE(mesure, ''), COALESCE(zone, ''), COALESCE(type_degats_id, '')) WHERE race_don_id IS NOT NULL;
CREATE INDEX don_bonus_arme_famille ON don_bonus (arme_famille_id) WHERE arme_famille_id IS NOT NULL;
CREATE INDEX don_bonus_posture ON don_bonus (posture_id) WHERE posture_id IS NOT NULL;
CREATE INDEX don_bonus_type_degats ON don_bonus (type_degats_id) WHERE type_degats_id IS NOT NULL;

-- ====================================================================================================================
-- 7. RACES, ETHNIES, ACCESSIBILITÉS (famille « races »)
-- id d'une race = id de sa page ; id d'une ethnie = '<id de la race>#ethnie:<slug>'. Les valeurs de départ viennent de la fiche V15.2.2 ;
-- l'onglet de la race du classeur « Les races » PRIME (décision du propriétaire) : l'importeur races le lira au lot 4 (écarts dans ecart_source).
-- ====================================================================================================================

-- RACE : une ligne par race (29 : les 27 des cinq onglets du classeur, plus Fongoïde et Gémidien, races pures de la mise à jour de Décembre, décision
-- R239, migration 0120 ; le guide dit « 23 disponibles », voir design.md §12). Une seule ligne porte tout ce que la fiche V15.2.2 (onglet « Race ») et l'onglet de
-- la race du classeur « Les races » disent de la race : décision R13, l'onglet est la SOURCE, la fiche un dérivé fait à la main ; la migration 0163 a fondu l'ancienne
-- race_onglet dans race (relecture du 2026-12-14, constat C1) et retiré les copies de la fiche (sante, vitesse_terre, don_base_brut/nom/type/effets).
CREATE TABLE race (
  id              TEXT    NOT NULL PRIMARY KEY REFERENCES page(id),   -- = id de la page 'races/<slug>'
  nom             TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),    -- « Race » col. A, identique dans les 5 onglets, l'index et le titre de la page : 'Elfe noir', « Drassah'thac »
  ordre           INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),   -- rang dans l'onglet « Race » (1 = Humain) : c'est l'ordre d'affichage de la fiche ;
                                              -- Fongoïde 13 et Gémidien 14, à la fin des races pures, les suivantes décalées de 2 (migration 0120)
  presentation    TEXT,                       -- phrase de présentation du classeur « Les races » (première feuille, col. B) ; NULL si absente
  -- « DONNÉES » de l'onglet de la race (décision R13 : elles priment sur celles de la fiche). Entiers : la source les écrit en flottant (10.0).
  sante_depart    INTEGER NOT NULL,           -- « Santé de départ » : PV de départ apportés par la race
  chakra_depart   INTEGER NOT NULL,           -- « Chakra de départ »
  barriere_bonus  INTEGER NOT NULL,           -- « Barrière bonus » (s'ajoute à la moitié du chakra : règle de la fiche, hors de cette table)
  vitesse_sol     INTEGER NOT NULL,           -- « Vitesse Sol/Nage » : première valeur (unité non écrite dans la cellule)
  vitesse_nage    INTEGER NOT NULL,           -- « Vitesse Sol/Nage » : seconde valeur ; 0 pour Olwman et Rokh (leur « Divers » dit « ne peut pas nager »)
  -- Armure naturelle et texte libre de la fiche (onglet « Race », col. G et suivantes)
  ap              INTEGER,                    -- « AP » : armure physique naturelle de la race (0 partout sauf Namazu)
  am              INTEGER,                    -- « AM » : armure magique naturelle de la race (0 partout)
  divers          TEXT,                       -- « Divers » (col. G) : texte libre d'information, jamais lu par une formule de la fiche. 13 races.
                                              -- Non typé : « Peut voler » et « Ne peut pas voler » y cohabitent, aucune recherche par LIKE n'est fiable.
  origine         TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'races'),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0), -- « Fiche auto V15.2.2 › Race › A3:W3 ; Les races › première feuille › A2:B2 »
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  mono_magie      INTEGER NOT NULL CHECK (mono_magie IN (0, 1)),   -- 1 = « Une seule magie autorisé » (inconvénients de l'onglet de la race) : pas de magie
                                              -- acquise, quelle que soit l'innée (décision R28 du propriétaire : la Lamia ; migration 0022)
  rang_liste      INTEGER CHECK (rang_liste IS NULL OR rang_liste >= 1),   -- ordre du menu latéral des races, de la liste /races/ et du tableau des
                                              -- magies innées en bas de /races/ (migration 0092 ; réponse du propriétaire) ; distinct de `ordre`. La fiche
                                              -- et /magies/ gardent l'ordre du code (client/src/lib/race-kinds.mjs#ORDRE_DES_RACES). NULL : pas encore
                                              -- rangée, en fin de liste, par nom. Pas UNIQUE : un réordonnancement renumérote plusieurs races dans un même
                                              -- lot (à égalité, le nom). Valeur d'import : celle de ORDRE_DES_RACES, pures puis hybrides, de 1 à 27 ;
                                              -- la migration 0120 range Fongoïde (14) et Gémidien (15) à la fin des pures et décale les hybrides de 2 (1 à 29).
  -- ▸ CONTENU DE L'ONGLET DE LA RACE : classeur « Les races », un onglet par race (migration 0007, fondu dans race par la 0163). Textes tels qu'écrits : paragraphes
  -- séparés par une ligne vide, retours à la ligne et puces « - » conservés ; un nombre n'est typé que s'il est écrit en chiffres. Lignes tirées des pages
  -- races/<slug> par tools/db/races_onglet.py ; Fongoïde et Gémidien : onglets 21 et 22 de la mise à jour de Décembre, écrits par la migration 0120 (leur page est
  -- le rendu de leurs seules tables, lib/corps-races.mjs#corpsDeRaceCreee). Les pages de race du site sont rendues depuis ces colonnes (lib/races-db.mjs).
  onglet               TEXT    NOT NULL UNIQUE CHECK (length(onglet) > 0),            -- nom de l'onglet : « Elfe Noir », « Namazus »
  description_generale TEXT    NOT NULL CHECK (length(description_generale) > 0),     -- description générale (A4)
  histoire             TEXT    NOT NULL CHECK (length(histoire) > 0),                 -- « HISTOIRE » (AK3)
  description          TEXT    CHECK (description IS NULL OR length(description) > 0),   -- « DESCRIPTION » (AK30) : physique et culture, un bloc pour toute la race
  avantages            TEXT    NOT NULL CHECK (length(avantages) > 0),       -- « Avantage(s) »
  inconvenients        TEXT    NOT NULL CHECK (length(inconvenients) > 0),   -- « Inconvénient(s) »
  don_base             TEXT    NOT NULL CHECK (length(don_base) > 0),        -- « Don B (Base) » : le texte de l'onglet, seul écrit du don de base (R13)
  -- En-têtes du tableau des ethnies du bloc « Don R (Race) » (NULL : pas de tableau d'ethnies, la race a un don unique ou un tableau en panneaux)
  dons_rubrique        TEXT    CHECK (dons_rubrique IN ('Type', 'Condition d''origine', 'Magie innée')),   -- 1re colonne : ce qui distingue l'ethnie
  dons_rubrique_nom    TEXT    CHECK (dons_rubrique_nom IS NULL OR length(dons_rubrique_nom) > 0),          -- colonne du nom du don (« Nom ») ; NULL si absente
  dons_rubrique_don    TEXT    CHECK (dons_rubrique_don IS NULL OR length(dons_rubrique_don) > 0),          -- colonne du don (« Don »)
  dons_tableau_titre   TEXT    CHECK (dons_tableau_titre IS NULL OR length(dons_tableau_titre) > 0),        -- nom écrit sur le tableau en panneaux (Drakos : « Écaille draconique »)
  -- ▸ ENCART « Informations générales » de la page de race (migration 0202, demande du propriétaire). Tout est facultatif, NULL = rien à afficher ;
  -- tailles et poids sont dans race_mensuration. Les noms ne se déduisent pas de `nom` : seul ce qui est écrit s'affiche (Lamia : le féminin seul).
  nom_masculin      TEXT CHECK (nom_masculin IS NULL OR length(nom_masculin) > 0),             -- nom d'un membre masculin de la race
  nom_feminin       TEXT CHECK (nom_feminin IS NULL OR length(nom_feminin) > 0),               -- nom d'un membre féminin (« Farfadette »)
  nom_pluriel       TEXT CHECK (nom_pluriel IS NULL OR length(nom_pluriel) > 0),               -- nom au pluriel
  note_noms         TEXT CHECK (note_noms IS NULL OR length(note_noms) > 0),                   -- précision sur ces noms (différence seulement à l'écrit…)
  esperance_de_vie  TEXT CHECK (esperance_de_vie IS NULL OR length(esperance_de_vie) > 0),     -- texte court, un nombre compris : jamais typé
  culture_reference TEXT CHECK (culture_reference IS NULL OR length(culture_reference) > 0),   -- culture du monde réel prise pour référence
  informations      TEXT CHECK (informations IS NULL OR length(informations) > 0),             -- texte libre, blocs Markdown comme `description`
  CHECK ((dons_rubrique IS NULL) = (dons_rubrique_don IS NULL)),
  CHECK (dons_rubrique_nom IS NULL OR dons_rubrique IS NOT NULL)
) STRICT;

-- RACE_RESTRICTION_CARAC : restrictions de caractéristique d'une race (onglet « Race », 6 paires de colonnes
-- « < ou > » / « Restrictions <caractéristique> »). Une ligne par restriction RENSEIGNÉE : 17 lignes pour 13 races
-- (les 14 autres races n'ont rien : pas de ligne, donc aucune restriction). Remplace 12 colonnes presque toujours vides.
CREATE TABLE race_restriction_carac (
  race_id            TEXT    NOT NULL REFERENCES race(id),
  caracteristique_id TEXT    NOT NULL REFERENCES caracteristique(id),
  operateur          TEXT    NOT NULL CHECK (operateur IN ('<', '>', '=')),   -- cellule « < ou > » : les trois textes de la source
  valeur             INTEGER NOT NULL,         -- cellule « Restrictions <caractéristique> » (4.0 -> 4)
  origine            TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'races'),
  source_ref         TEXT    NOT NULL CHECK (length(source_ref) > 0),         -- « Fiche auto V15.2.2 › Race › J3:K3 »
  PRIMARY KEY (race_id, caracteristique_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX race_restriction_carac_carac ON race_restriction_carac (caracteristique_id, operateur, valeur);

-- RACE_MENSURATION : tailles et poids d'une race (encart « Informations générales », migration 0202, demande du propriétaire). Une ligne par race et par
-- public : 'commun' (valeur sans distinction de sexe), 'F' ou 'M' (mêmes codes que personnage.sexe). Seules les valeurs écrites sont posées : pas de
-- ligne vide, chaque borne est facultative. Une ligne 'commun' et des lignes par sexe peuvent coexister (taille commune, poids par sexe).
CREATE TABLE race_mensuration (
  race_id       TEXT    NOT NULL REFERENCES race(id),
  sexe          TEXT    NOT NULL CHECK (sexe IN ('commun', 'F', 'M')),
  taille_min_cm INTEGER CHECK (taille_min_cm > 0),   -- tailles en centimètres entiers (1m85 = 185)
  taille_moy_cm INTEGER CHECK (taille_moy_cm > 0),
  taille_max_cm INTEGER CHECK (taille_max_cm > 0),
  poids_min_kg  INTEGER CHECK (poids_min_kg > 0),    -- poids en kilogrammes entiers
  poids_moy_kg  INTEGER CHECK (poids_moy_kg > 0),
  poids_max_kg  INTEGER CHECK (poids_max_kg > 0),
  PRIMARY KEY (race_id, sexe),
  CHECK (coalesce(taille_min_cm, taille_moy_cm, taille_max_cm, poids_min_kg, poids_moy_kg, poids_max_kg) IS NOT NULL),
  CHECK (taille_min_cm <= taille_moy_cm),
  CHECK (taille_moy_cm <= taille_max_cm),
  CHECK (taille_min_cm <= taille_max_cm),
  CHECK (poids_min_kg <= poids_moy_kg),
  CHECK (poids_moy_kg <= poids_max_kg),
  CHECK (poids_min_kg <= poids_max_kg)
) STRICT, WITHOUT ROWID;

-- ETHNIE : une ligne par ligne de l'onglet « Bonus Race » (96) : sous-race, origine ou variété d'une race ; plus les ethnies uniques « Fongoïde » et
-- « Gémidien » (décision R239 (3), migration 0120 : sans don d'ethnie, descriptif NULL, race_brut = le nom de la race)
-- (« Elfe Noir Charbon », « Drakos Rouge », « Mort-Vivant Eau », « Orios de Terre »…). La clé de la source est le nom (col. B).
CREATE TABLE ethnie (
  id          TEXT    NOT NULL PRIMARY KEY,   -- '<race.id>#ethnie:<slug>'
  race_id     TEXT    NOT NULL REFERENCES race(id),   -- race de rattachement, déduite de la col. A (« Race ») après rapprochement des noms
  slug        TEXT    NOT NULL CHECK (length(slug) > 0 AND slug NOT GLOB '*[^a-z0-9-]*'
                                      AND slug NOT GLOB '*--*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-'),   -- normalize(nom)
  nom         TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),   -- col. B (sans en-tête dans la source) : valeur que le joueur choisit dans la fiche
  ordre       INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),        -- rang de la ligne dans l'onglet (ligne 2 = 1) ; ordre d'affichage
  libelle     TEXT,                   -- col. C « Nom », telle qu'écrite ('Adaptation humaine', 'Sang corrompu', 'Terre ' avec son espace final) ;
                                      -- NULL pour Elfe Doré, Majin, Hujin, Lamia (cellule vide). Pour 14 races c'est le nom de la magie innée liée.
  magie_id    TEXT    REFERENCES magie(id),   -- magie dont le nom est `libelle` (comparaison sans casse, sans accent, sans espace parasite) ;
                                              -- NULL sinon. La fiche s'en sert pour imposer l'ethnie par la magie innée choisie (BDD!X2).
  descriptif  TEXT,                   -- col. D « Descriptif », texte multiligne tel qu'écrit (puces « - » comprises) ; seule description de l'effet, POUR LES ETHNIES SANS DON
                                      -- (Drakos, Mort-vivant, Fongoïde, Gémidien). Migration 0166 (décision R375) : NULL quand un `race_don` vise l'ethnie, dont `texte` fait foi ;
                                      -- quatre déclencheurs refusent d'écrire les deux ('ethnie_descriptif_deja_dans_le_don'). Lecture des deux cas : v_ethnie_descriptif
  race_brut   TEXT    NOT NULL,       -- col. A « Race » telle qu'écrite : 'Felfle' (coquille), 'Satyre ' (espace final), 'Elfe Forestier' (casse).
                                      -- Conservée pour que les anomalies de la source restent visibles (voir design.md §12, points ouverts).
  -- Bonus chiffrés (col. I à N) : dans le classeur ce sont des FORMULES qui extraient du descriptif le premier « N santé », « N chakra »,
  -- « N barrière », « N AP », « N AM », « N vitesse ». Valeurs en cache reprises telles quelles (texte '3' -> 3). NULL = pas de mot clé
  -- (cellule vide), 0 = « 0 AM » écrit dans le descriptif. Le texte du descriptif contient d'autres bonus que la formule ne lit pas.
  bonus_pv       INTEGER,
  bonus_chakra   INTEGER,
  bonus_barriere INTEGER,
  bonus_ap       INTEGER,
  bonus_am       INTEGER,
  bonus_vitesse  INTEGER,
  origine     TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'races'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0), -- « Fiche auto V15.2.2 › Bonus Race › A6:N6 »
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (race_id, slug),
  CHECK (id = race_id || '#ethnie:' || slug)
) STRICT;

CREATE INDEX ethnie_race_ordre     ON ethnie (race_id, ordre);       -- « ethnies d'une race » dans l'ordre de la fiche

CREATE INDEX ethnie_magie          ON ethnie (magie_id) WHERE magie_id IS NOT NULL;

-- Résistances d'une ethnie (col. E/F = résistance 1, G/H = résistance 2 : un nom et une valeur). Le nom est soit une magie
-- (« Sang », « Espace/Temps »), soit une altération d'état (« Brûlure », « Surcharge magique », « Pétrification ») : la clé étrangère renseignée le dit
-- (l'une des deux, jamais les deux ; `cible_type` est retiré, migration 0150, C10). `valeur` est le nombre de crans écrit dans la cellule (+1 = un cran
-- de résistance, -1 = un cran de vulnérabilité : les Mort-Vivant ont +1 à une magie et -1 à la magie opposée).
-- 78 lignes : 65 ethnies ont au moins une résistance, dont 13 en ont deux (12 Mort-Vivant et Drassah'thac Nord). Drakos Orange (« résistance à l'altération
-- choisie parmi toutes ») et Anansi d'Arcane (« sur une magie aléatoire ») n'ont rien de codé : pas de ligne, le choix reste dans le descriptif.
-- La résistance que le joueur d'un Drakos orange choisit (décision R124 : une de celles des autres lignes du tableau « Écaille draconique ») est
-- gardée dans sa fiche : personnage_resistance_choix (section 13, migration 0069).
CREATE TABLE ethnie_resistance (
  ethnie_id       TEXT    NOT NULL REFERENCES ethnie(id),
  rang            INTEGER NOT NULL CHECK (rang IN (1, 2)),   -- 1 = colonnes E/F, 2 = colonnes G/H
  cible_magie_id  TEXT    REFERENCES magie(id),
  cible_etat_id   TEXT    REFERENCES etat(id),   -- rapprochement explicite fait par l'importeur : « Pétrification » = l'état « Pétrifié »
  cible_brut      TEXT,                          -- nom tel qu'écrit dans la cellule, pour une altération d'état seulement ; NULL pour une magie : son nom est celui de la magie (migration 0150, C9)
  valeur          INTEGER NOT NULL,              -- 1.0 -> 1, -1.0 -> -1
  origine         TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'races'),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0),              -- « Fiche auto V15.2.2 › Bonus Race › E27:F27 »
  PRIMARY KEY (ethnie_id, rang),
  CHECK ((cible_magie_id IS NULL) <> (cible_etat_id IS NULL)),
  CHECK ((cible_etat_id IS NULL) = (cible_brut IS NULL))
) STRICT, WITHOUT ROWID;

CREATE INDEX ethnie_resistance_magie  ON ethnie_resistance (cible_magie_id, valeur) WHERE cible_magie_id IS NOT NULL;

CREATE INDEX ethnie_resistance_etat   ON ethnie_resistance (cible_etat_id, valeur)  WHERE cible_etat_id  IS NOT NULL;

-- RACE_CLASSE : matrice « Accessibilité de Classe » : 27 races x 39 classes = 1 053 lignes (712 à 1, 341 à 0) ; plus les colonnes 40 (Boxeur) et 41
-- (Porte-étendard), absentes de la fiche, ouvertes à toutes les races (décision R238 (1), migration 0119) ; plus Fongoïde et Gémidien (décision R239 (4),
-- migration 0120 : comme les races pures, le Fongoïde sans Barde ni Parleur ; Boxeur et Porte-étendard ouverts) : 29 x 41 = 1 189 lignes (820 à 1, 369 à 0).
-- 26 classes générales (colonnes B à AA) + 13 classes raciales (AB à AN). La légende 0/1 n'est pas écrite dans le classeur :
-- 1 = accessible est la lecture de la source (le « 1 » d'Orios sur la classe Orios et le « Classe possible : Orios » de Race!G14 la confirment).
-- AUCUNE formule du classeur ne lit cet onglet (donnée d'information) ; voir design.md §12 pour ses contradictions avec la fiche.
CREATE TABLE race_classe (
  race_id     TEXT    NOT NULL REFERENCES race(id),
  classe_id   TEXT    NOT NULL REFERENCES classe(id),   -- classe de la colonne, rapprochée par son nom d'en-tête (normalize(« Mage Bleu ») = 'mage-bleu')
  ordre       INTEGER NOT NULL CHECK (ordre >= 1),      -- rang de la colonne dans la matrice (B = 1 ... AN = 39) : ordre des classes de la fiche
  accessible  INTEGER NOT NULL CHECK (accessible IN (0, 1)),
  origine     TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'races'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),                         -- « Fiche auto V15.2.2 › Accessibilité de Classe › AB2 »
  PRIMARY KEY (race_id, classe_id),
  UNIQUE (race_id, ordre)
) STRICT, WITHOUT ROWID;

CREATE INDEX race_classe_classe ON race_classe (classe_id, accessible);   -- « races qui peuvent prendre la classe X »

-- RACE_MAGIE : matrice « Accessibilité Magie » : 27 races x 15 magies = 405 lignes (245 à 1, 160 à 0), plus Fongoïde (14 à 1, sans le Potentiel Illimité)
-- et Gémidien (13 à 1, ni Potentiel Illimité ni Corruption) de la migration 0120 (décision R239) : 435 lignes (272 à 1). Une case corrigée par le propriétaire :
-- Lamia × Corruption, à 0 dans la fiche (E24), vaut 1 (décision R22, migration 0013 ; source_ref le dit).
-- Selon les formules de la fiche, elle ne restreint que la magie INNÉE (BDD!D2 -> liste de Personnage!S2) ; la liste des magies
-- acquises ne la lit pas. Elle remplace le champ de frontmatter `magies_innees` des pages de race.
CREATE TABLE race_magie (
  race_id     TEXT    NOT NULL REFERENCES race(id),
  magie_id    TEXT    NOT NULL REFERENCES magie(id),   -- magie de la colonne, rapprochée par son nom d'en-tête (« Espace/Temps », « Potentiel Illimité »)
  ordre       INTEGER NOT NULL CHECK (ordre >= 1),     -- rang de la colonne dans la matrice (B = 1 ... P = 15) : la fiche liste les magies dans cet ordre
  accessible  INTEGER NOT NULL CHECK (accessible IN (0, 1)),
  origine     TEXT    NOT NULL REFERENCES famille(id)
    CHECK (origine = 'races'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),                        -- « Fiche auto V15.2.2 › Accessibilité Magie › C2 »
  rang_onglet INTEGER CHECK (rang_onglet IS NULL OR (rang_onglet >= 1 AND accessible = 1)),   -- migration 0162 (constat C6) : rang de la magie dans la liste que l'onglet de la race
                                              -- donne en « Inconvénient(s) » (« Magie du Feu, Terre, Foudre, Arcane, Potentiel illimité en inné uniquement »), dans l'ordre où
                                              -- il les cite ; NULL = la case n'est pas dans cette liste. Quand une race a une liste, elle PRIME sur la matrice (décision R11 : le
                                              -- Nain, 5 magies) ; sans liste, la matrice fait foi (décision R8). La liste fait foi sur la phrase (décision R31) et ne se vide
                                              -- pas (R210). Une magie de la liste est accessible dans la matrice. Lue par v_race_magie_innee, jamais recodée.
  PRIMARY KEY (race_id, magie_id),
  UNIQUE (race_id, ordre)
) STRICT, WITHOUT ROWID;

CREATE INDEX race_magie_magie ON race_magie (magie_id, accessible);       -- « races qui peuvent avoir la magie M comme magie innée »
CREATE UNIQUE INDEX race_magie_rang_onglet ON race_magie (race_id, rang_onglet) WHERE rang_onglet IS NOT NULL;   -- un rang par race ; « la race a-t-elle une liste ? » (v_race_magie_innee)

-- RACE_DON : dons raciaux de l'onglet, dans son ordre. forme 'ethnie' = une ligne du tableau des ethnies (étiquette = 1re colonne : « Elfe Charbon »,
-- « Londolor Est », « Eau en innée ») ; 'unique' = le don de toute la race, sans tableau (Elfe doré, Majin, Hujin, Lamia, et « Trompe-mort » du Mort-vivant).
-- Les ethnies de l'onglet ne portent pas le nom des sous-races de la fiche : `ethnie_id` est la correspondance explicite de l'importeur (ETHNIE_FICHE).
-- Migration 0152 (relecture du 2026-12-14, constat C2) : race_don, race_don_tableau_colonne, race_don_tableau_ligne et race_don_tableau_cellule visent race(id),
-- leur parent d'API ; une cellule garde en plus ses deux clés vers sa ligne et sa colonne.
CREATE TABLE race_don (
  id          TEXT    NOT NULL PRIMARY KEY,                    -- '<race_id>#don:<slug>'
  race_id     TEXT    NOT NULL REFERENCES race(id),
  slug        TEXT    NOT NULL CHECK (length(slug) > 0 AND slug NOT GLOB '*[^a-z0-9-]*' AND slug NOT GLOB '*--*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-'),   -- normalize(etiquette) ou, pour un don unique, normalize(nom)
  rang        INTEGER NOT NULL CHECK (rang >= 1),              -- ordre de l'onglet
  forme       TEXT    NOT NULL CHECK (forme IN ('ethnie', 'unique')),
  etiquette   TEXT    CHECK (etiquette IS NULL OR length(etiquette) > 0),   -- 1re colonne du tableau des ethnies (retours à la ligne réduits à une espace) ; NULL pour un don unique
  nom         TEXT    CHECK (nom IS NULL OR length(nom) > 0),               -- nom du don (« Sang corrompu ») ; NULL quand l'onglet n'en écrit pas
  texte       TEXT    NOT NULL CHECK (length(texte) > 0),                   -- le don, tel qu'écrit
  ethnie_id   TEXT    REFERENCES ethnie(id),                                -- sous-race de la fiche qui lui correspond ; NULL = aucune (Trompe-mort)
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'races'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (race_id, slug),
  UNIQUE (race_id, rang),
  CHECK (id = race_id || '#don:' || slug),
  CHECK ((forme = 'ethnie') = (etiquette IS NOT NULL)),
  CHECK (forme = 'ethnie' OR nom IS NOT NULL)
) STRICT;

-- Un don par ethnie (migration 0166 : 69 ethnies, 69 dons liés) : la vue v_ethnie_descriptif et les déclencheurs ci-dessous en dépendent.
CREATE UNIQUE INDEX race_don_ethnie ON race_don (ethnie_id) WHERE ethnie_id IS NOT NULL;

-- Le texte d'un don d'ethnie se modifie sur le don (décision R375) : l'ethnie qu'un don vise n'a plus de descriptif (migration 0166) ; le descriptif ne reste que sans don.
-- Écrire l'un des deux quand l'autre existe est refusé ; pour passer un texte de l'ethnie au don, vider ethnie.descriptif d'abord.
CREATE TRIGGER ethnie_descriptif_ajout BEFORE INSERT ON ethnie
WHEN NEW.descriptif IS NOT NULL AND EXISTS (SELECT 1 FROM race_don d WHERE d.ethnie_id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'ethnie_descriptif_deja_dans_le_don');
END;
CREATE TRIGGER ethnie_descriptif_maj BEFORE UPDATE OF descriptif ON ethnie
WHEN NEW.descriptif IS NOT NULL AND EXISTS (SELECT 1 FROM race_don d WHERE d.ethnie_id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'ethnie_descriptif_deja_dans_le_don');
END;
CREATE TRIGGER race_don_ethnie_ajout BEFORE INSERT ON race_don
WHEN NEW.ethnie_id IS NOT NULL AND EXISTS (SELECT 1 FROM ethnie e WHERE e.id = NEW.ethnie_id AND e.descriptif IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'ethnie_descriptif_deja_dans_le_don');
END;
CREATE TRIGGER race_don_ethnie_maj BEFORE UPDATE OF ethnie_id ON race_don
WHEN NEW.ethnie_id IS NOT NULL AND EXISTS (SELECT 1 FROM ethnie e WHERE e.id = NEW.ethnie_id AND e.descriptif IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'ethnie_descriptif_deja_dans_le_don');
END;

-- RACE_DON_TABLEAU_* : le tableau en panneaux du bloc « Don R (Race) » (Drakos : magie innée -> AP/AM, bonus de compétence, cran de résistance ;
-- Mort-vivant : lieu de résurrection / raison de la mort -> don), cellule par cellule. Une race en a au plus un ; son titre est race.dons_tableau_titre.
CREATE TABLE race_don_tableau_colonne (
  race_id    TEXT    NOT NULL REFERENCES race(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  libelle    TEXT    NOT NULL CHECK (length(libelle) > 0),        -- en-tête tel qu'écrit (« Lieu de résurrection\nRaison de la mort »)
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'races'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  derive     TEXT    CHECK (derive IN ('libelle', 'ap_am', 'resistance')),   -- migration 0166 (décision R402 « Rendre depuis valeurs ») : NULL = colonne stockée ;
                                                                             -- sinon les cellules se rendent depuis l'ethnie de la ligne (v_race_don_tableau_cellule) : 'libelle' = ethnie.libelle,
                                                                             -- 'ap_am' = bonus_ap || 'AP/' || bonus_am || 'AM', 'resistance' = cible_brut de la résistance de rang 1
  PRIMARY KEY (race_id, rang)
) STRICT, WITHOUT ROWID;

CREATE TABLE race_don_tableau_ligne (
  race_id    TEXT    NOT NULL REFERENCES race(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  ethnie_id  TEXT    REFERENCES ethnie(id),                      -- sous-race de la fiche qui correspond à la ligne (« Drakos Rouge » pour Feu)
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'races'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (race_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX race_don_tableau_ligne_ethnie ON race_don_tableau_ligne (ethnie_id) WHERE ethnie_id IS NOT NULL;

CREATE TABLE race_don_tableau_cellule (
  race_id    TEXT    NOT NULL REFERENCES race(id),
  ligne      INTEGER NOT NULL,
  colonne    INTEGER NOT NULL,
  valeur     TEXT    NOT NULL CHECK (length(valeur) > 0),         -- texte de la cellule tel qu'écrit (puces « - » et retours à la ligne conservés)
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'races'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (race_id, ligne, colonne),
  FOREIGN KEY (race_id, ligne) REFERENCES race_don_tableau_ligne (race_id, rang),
  FOREIGN KEY (race_id, colonne) REFERENCES race_don_tableau_colonne (race_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX race_don_tableau_cellule_colonne_fk ON race_don_tableau_cellule (race_id, colonne);

-- ▸ RELATIONS ENTRE PEUPLES : classeur « Les races », onglet « Relation entre les races » (page lore/relations-entre-les-races).
-- Matrice carrée de 69 peuples en lignes et en colonnes ; chaque case porte un niveau de l'échelle (de « Même peuple » à « Ennemie »). La matrice n'est
-- PAS symétrique. SENS (décision R12 du propriétaire) : la case (ligne A, colonne B) dit comment A voit B ; la légende de l'onglet (« Verticale = Comment le
-- peuple voit les autres », « Horizontale = Comment le peuple est vu par les autres ») vise les étiquettes. Les colonnes gardent les noms de l'axe
-- (ligne = étiquette de gauche, colonne = étiquette du haut) ; la vue v_regard_peuple les nomme « qui voit qui ».
CREATE TABLE echelle_relation (
  id         TEXT    NOT NULL PRIMARY KEY,                   -- normalize(libelle) : 'meme-peuple', 'alliee', 'appreciee', 'acceptee', 'neutre', 'evitee', 'haine', 'ennemie'
  libelle    TEXT    NOT NULL UNIQUE,                        -- « Même peuple », « Alliée »… tel qu'écrit
  ordre      INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),     -- ordre de l'onglet, de gauche à droite : du plus favorable au plus défavorable
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'races'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Un peuple = une étiquette de l'onglet (« Elfe Forestier Forêt », « Humain Central »…) : recopiée telle qu'écrite (coquilles comprises : « Supprémaciste »).
CREATE TABLE peuple (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (instr(id, '#peuple:') > 0),   -- 'lore/relations-entre-les-races#peuple:elfe-noir-charbon'
  nom        TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),
  nom_cle    TEXT    NOT NULL UNIQUE CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),                                          -- normalize(nom)
  ordre      INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),                       -- rang de l'étiquette dans l'onglet (1 à 69)
  race_id    TEXT    REFERENCES race(id),                                      -- rapprochement INFORMATIF : l'unique race dont le titre commence le nom ; NULL sinon
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'races'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  ethnie_id  TEXT    REFERENCES ethnie(id)                                     -- migration 0164 (décision R374) : l'ethnie de la fiche que ce peuple est ; NULL = le peuple n'est pas une ethnie
) STRICT;
CREATE INDEX peuple_race ON peuple (race_id) WHERE race_id IS NOT NULL;
CREATE INDEX peuple_ethnie ON peuple (ethnie_id) WHERE ethnie_id IS NOT NULL;

CREATE TABLE relation_peuple (
  ligne_peuple_id   TEXT    NOT NULL REFERENCES peuple(id),                    -- étiquette de GAUCHE de la case : le peuple qui voit (R12)
  colonne_peuple_id TEXT    NOT NULL REFERENCES peuple(id),                    -- étiquette du HAUT de la case : le peuple vu (R12)
  echelle_id        TEXT    NOT NULL REFERENCES echelle_relation(id),
  origine           TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'races'),
  source_ref        TEXT    NOT NULL CHECK (length(source_ref) > 0),                                          -- « Les races › Relation entre les races › E23:H26 »
  PRIMARY KEY (ligne_peuple_id, colonne_peuple_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX relation_peuple_colonne ON relation_peuple (colonne_peuple_id, echelle_id);
CREATE INDEX relation_peuple_echelle ON relation_peuple (echelle_id);

-- ====================================================================================================================
-- 8. BESTIAIRE : invocations et créatures (famille « bestiaire »)
-- id d'une créature = id de sa page ; blocs, capacités et attaques : '<id de la créature ou de l'invocation>#<sorte>:<clé>'.
-- ====================================================================================================================

-- INVOCATION : une ligne par onglet du classeur (3)
-- Une « invocation » est un TYPE de créatures qu'un sort permet d'invoquer : golems (Appel aux golems), non-morts
-- (Animation des morts), marionettes d'ombre (Marionette de lombre).
CREATE TABLE invocation (
  id            TEXT    NOT NULL PRIMARY KEY REFERENCES page(id),   -- = id de la page d'introduction de l'onglet
  nom           TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),    -- nom de l'onglet = titre de la page : 'Appel aux golems', « Marionnette de l'ombre » (onglet « Marionette de lombre », nom corrigé par 0006)
  nom_cle       TEXT    NOT NULL UNIQUE CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),    -- normalize(nom)
  ordre         INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),   -- rang de l'onglet dans le classeur
  bandeau       TEXT    NOT NULL,           -- bandeau de l'onglet (AJ1, AP1, Z1) : 'INVOCATION GOLEM', 'INVOCATION NON-MORT'
  genre         TEXT    NOT NULL CHECK (genre IN ('golem', 'non-mort', 'marionette')),
                                            -- mot qui suit « INVOCATION » dans le bandeau, en minuscules (tag de page actuel)
  sort_id       TEXT    REFERENCES sort(id),
                                            -- sort (domaine magies) qui invoque ces créatures. Le classeur ne porte AUCUNE clé :
                                            -- rapprochement explicite de l'importeur (3 lignes, SORT_INVOCATION) justifié par
                                            -- les effets des sorts (« voir invocation ») et par le texte de l'onglet (« le sort
                                            -- « Appel aux golems » »). NULL = rapprochement non établi.
  texte_general TEXT,                       -- texte général de l'onglet (AJ3, AP3, Z3), tel qu'écrit, paragraphes séparés par une ligne vide
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT    -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

CREATE INDEX invocation_sort ON invocation (sort_id) WHERE sort_id IS NOT NULL;

-- Capacités communes d'une invocation : la liste « ▸ Toutes ces créatures ont ceci en capacité commune » du texte général
-- (golems : Inerte, Élémentaire ; non-morts : Non-Mort, Élémentaire). Une ligne = un élément de la liste « - Nom. Texte ».
-- Reconstruction : '- ' || nom || '. ' || texte = l'élément de liste de texte_general.
CREATE TABLE invocation_capacite_commune (
  id            TEXT    NOT NULL PRIMARY KEY,         -- '<invocation.id>#commune:<clé du nom à l'import>' ; gelé : un renommage change nom et nom_cle, jamais l'id (0006)
  invocation_id TEXT    NOT NULL REFERENCES invocation(id),
  rang          INTEGER NOT NULL CHECK (rang >= 1),   -- ordre dans la liste
  nom           TEXT    NOT NULL CHECK (length(nom) > 0),                     -- « Inerte », « Non-Mort », « Élémentaire » : jusqu'au premier « . »
  nom_cle       TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),                     -- normalize(nom) : 'inerte', 'non-mort', 'elementaire'
  texte         TEXT    NOT NULL,                     -- le reste de l'élément
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (invocation_id, rang),
  UNIQUE (invocation_id, nom_cle)
) STRICT;

-- Résistances / vulnérabilités / immunités écrites dans une capacité COMMUNE (aujourd'hui : « Non-Mort » : immunisée à la peur, à la
-- couardise, à la fatigue, au poison, à la maladie). INDEX DÉRIVÉ DU TEXTE par une table explicite de l'importeur (RESISTANCES_COMMUNES) :
-- `extrait` est la tournure exacte de la capacité (contrôlée à l'import : elle doit figurer dans `texte`). La règle « Élémentaire »
-- n'est PAS ici : elle se déduit de la magie de la créature (vue v_creature_resistance).
-- Les lignes s'appliquent à CHAQUE créature de l'invocation (vue v_creature_resistance).
CREATE TABLE invocation_resistance (
  capacite_commune_id TEXT    NOT NULL REFERENCES invocation_capacite_commune(id),
  rang                INTEGER NOT NULL CHECK (rang >= 1),
  sens                TEXT    NOT NULL CHECK (sens IN ('resistance', 'vulnerabilite', 'immunite', 'sensibilite')),
  sens_brut           TEXT    NOT NULL,       -- mot de la source : « immunisée », « résistante », « faiblesse », « sensibilité »…
  cible_type          TEXT    NOT NULL CHECK (cible_type IN ('magie', 'etat', 'degat', 'autre')),
  cible_magie_id      TEXT    REFERENCES magie(id),   -- 'magie' : « résistante contre le Feu »
  cible_etat_id       TEXT    REFERENCES etat(id),    -- 'etat'  : « faiblesse contre la paralysie »
  cible_degat         TEXT    REFERENCES type_degats(id),   -- 'degat' : « aux attaques d'estoc » ; migration 0170 : tout type de dégâts (type_degats), plus de CHECK de vocabulaire
  cible_brut          TEXT    NOT NULL,       -- la cible comme écrite (« la peur », « Acide », « maladie »)
  extrait             TEXT    NOT NULL,       -- tournure exacte de la capacité d'où la ligne est tirée
  origine             TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref          TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (capacite_commune_id, rang),
  CHECK ((cible_type = 'magie' AND cible_magie_id IS NOT NULL AND cible_etat_id IS NULL     AND cible_degat IS NULL)
      OR (cible_type = 'etat'  AND cible_etat_id  IS NOT NULL AND cible_magie_id IS NULL    AND cible_degat IS NULL)
      OR (cible_type = 'degat' AND cible_degat    IS NOT NULL AND cible_magie_id IS NULL    AND cible_etat_id IS NULL)
      OR (cible_type = 'autre' AND cible_magie_id IS NULL     AND cible_etat_id IS NULL     AND cible_degat IS NULL))
) STRICT, WITHOUT ROWID;

CREATE INDEX invocation_resistance_cible ON invocation_resistance (sens, cible_type, cible_magie_id, cible_etat_id, cible_degat);

-- BLOC : une ligne de marge du classeur (A13:C16, A42:C45…) = une combinaison de magies avec ses deux créatures
-- Onglets « Appel aux golems » (15 blocs) et « Animation des morts » (14) : la marge dit la ou les magies (« Terre Mono »,
-- « Terre + Sang », « Nécromancie + Espace/Temps »), la carte de gauche et celle de droite sont les deux créatures du bloc.
-- Onglet « Marionette de lombre » (5 blocs) : la marge écrit « EP1 » à « EP5 », une faute du classeur pour le NPM de la créature, « NPM 1 » à
-- « NPM 5 » (décision R53 : les créatures invoquées n'ont pas d'échelle de puissance) ; UNE créature par bloc.
CREATE TABLE invocation_bloc (
  id            TEXT    NOT NULL PRIMARY KEY,         -- '<invocation.id>#bloc:<cle>'
  invocation_id TEXT    NOT NULL REFERENCES invocation(id),
  rang          INTEGER NOT NULL CHECK (rang >= 1),   -- ordre des blocs dans l'onglet (de haut en bas)
  cle           TEXT    NOT NULL CHECK (cle NOT GLOB '*[^a-z0-9-]*' AND cle NOT GLOB '*--*' AND cle NOT GLOB '-*' AND cle NOT GLOB '*-'),                     -- normalize(marge_brut) à l'import : 'terre-feu', 'terre-mono', 'ep3' (dans l'id : ne change plus)
  marge_brut    TEXT    NOT NULL,                     -- libellé de marge tel qu'écrit, espaces compactés : 'Terre + Sang', 'Terre Mono', 'EP1' (trace de la source)
  npm           INTEGER CHECK (npm BETWEEN 1 AND 5),  -- niveau de puissance magique de la créature du bloc (onglet Marionette seulement) : N de « EPN », une
                                                      -- faute du classeur pour « NPM N » (décision R53, migration 0036 : les créatures invoquées n'ont pas
                                                      -- d'échelle de puissance, leur rang est le NPM)
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (invocation_id, rang),
  UNIQUE (invocation_id, cle),
  UNIQUE (id, invocation_id),                          -- clé visée par creature (bloc et invocation cohérents)
  CHECK (id = invocation_id || '#bloc:' || cle)
) STRICT;

-- Magies de la marge d'un bloc, dans l'ordre d'écriture. « Terre Mono » = une ligne ; « Terre + Feu » = deux lignes ;
-- « Terre + Terre » = deux lignes identiques (double magie de la même magie : pas d'UNIQUE sur magie_id). Le classeur dit que
-- l'utilisateur de la Terre (resp. de la Nécromancie) lance le sort et que la seconde magie vient de lui ou d'un allié : la
-- première magie de la marge est donc celle du sort (vérifié à l'import contre invocation.sort_id).
-- Aucune ligne pour l'onglet Marionette (marge « EPN »).
CREATE TABLE invocation_bloc_magie (
  bloc_id    TEXT    NOT NULL REFERENCES invocation_bloc(id),
  rang       INTEGER NOT NULL CHECK (rang BETWEEN 1 AND 2),
  magie_id   TEXT    NOT NULL REFERENCES magie(id),
  magie_brut TEXT    NOT NULL,                       -- écriture dans la marge : 'Terre', 'Espace/Temps' (sans « Mono »)
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (bloc_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX invocation_bloc_magie_magie ON invocation_bloc_magie (magie_id);

-- CREATURE : une ligne par carte (63 = 30 golems/poupées + 28 non-morts + 5 marionettes)
CREATE TABLE creature (
  id            TEXT    NOT NULL PRIMARY KEY REFERENCES page(id),   -- = id de la page (entité typée qui a SA page)
  nom           TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),    -- nom de la carte (D1 / T1) = titre de la page ; orthographe corrigée par 0006 (l'id garde la clé d'origine)
  nom_cle       TEXT    NOT NULL UNIQUE CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),    -- normalize(nom) : 'golem-de-magma' ; jointures par nom avec les autres domaines
  invocation_id TEXT    NOT NULL REFERENCES invocation(id),
  bloc_id       TEXT    NOT NULL,           -- bloc de marge (combinaison de magies ou NPM de la marionnette) ; FK composite plus bas
  rang          INTEGER NOT NULL CHECK (rang IN (1, 2)),   -- 1 = carte de gauche, 2 = carte de droite du bloc (2 seulement en onglets « duo »)
  description   TEXT,                       -- cellule de description (D3 / T3) ; NULL = absente
  -- Santé / Chakra / Barrière : ligne « Santé » de la carte. `*_forme` dit la forme du texte, `*_valeur` le nombre quand il y en a un.
  --   'fixe'                : un nombre (« 10.0 » -> brut '10', valeur 10)
  --   'par_npm'             : « 20/NPM » -> valeur 20 (le nombre écrit devant « /NPM »)
  --   'selon_chakra'        : « Selon le chakra » (barrière des poupées et de certains non-morts) -> valeur NULL
  --   'pct_barriere_lanceur': « 10% de la barrière courant du lanceur » (marionettes) -> valeur 10
  sante_brut    TEXT    NOT NULL,
  sante_forme   TEXT    NOT NULL CHECK (sante_forme IN ('fixe', 'par_npm')),
  sante_valeur  INTEGER NOT NULL CHECK (sante_valeur >= 0),
  chakra_brut   TEXT,                       -- NULL : pas de ligne « Chakra » (onglet Marionette)
  chakra_forme  TEXT    CHECK (chakra_forme IN ('fixe', 'par_npm')),
  chakra_valeur INTEGER CHECK (chakra_valeur >= 0),
  barriere_brut TEXT,
  barriere_forme TEXT   CHECK (barriere_forme IN ('fixe', 'par_npm', 'selon_chakra', 'pct_barriere_lanceur')),
  barriere_valeur INTEGER CHECK (barriere_valeur >= 0),
  -- Défense (ligne « Défense ») : trois écritures dans la source.
  --   'separee' : « 3/NPM Armure Physique | 3 Armure Magique » (une valeur par armure, « /NPM » facultatif sur chacune)
  --   'commune' : « 2 Armure Physique et Magique/NPM » (UN nombre pour les deux ; le suffixe « /NPM » éventuel est écrit une
  --               seule fois, après « Magique » : les deux colonnes *_par_npm sont alors renseignées de la même façon, lecture
  --               « il vaut pour les deux » à confirmer, voir design.md §12)
  defense_brut  TEXT,
  defense_forme TEXT    CHECK (defense_forme IN ('separee', 'commune')),
  armure_physique        INTEGER CHECK (armure_physique >= 0),
  armure_physique_par_npm INTEGER CHECK (armure_physique_par_npm IN (0, 1)),
  armure_magique         INTEGER CHECK (armure_magique >= 0),
  armure_magique_par_npm  INTEGER CHECK (armure_magique_par_npm IN (0, 1)),
  -- Vitesse (ligne « Vitesse ») : « 4 cases sol / 8 cases nage » (« case » ou « cases » selon la cellule, unité = cases)
  vitesse_brut  TEXT,
  vitesse_sol   INTEGER CHECK (vitesse_sol >= 0),
  vitesse_nage  INTEGER CHECK (vitesse_nage >= 0),
  -- FPVSIA (ligne « FPVSIA ») : la cellule entière ; les six nombres sont dans creature_caracteristique, les bonus entre
  -- parenthèses dans creature_bonus_npm.
  fpvsia_brut   TEXT,
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0), -- « Invocation › Appel aux golems › D1:R28 » (la carte entière)
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (bloc_id, rang),
  FOREIGN KEY (bloc_id, invocation_id) REFERENCES invocation_bloc (id, invocation_id),
  CHECK ((chakra_brut IS NULL) = (chakra_forme IS NULL)),
  CHECK ((chakra_valeur IS NULL) = (chakra_forme IS NULL)),
  CHECK ((barriere_brut IS NULL) = (barriere_forme IS NULL)),
  CHECK ((barriere_valeur IS NULL) = (barriere_forme IS NULL OR barriere_forme = 'selon_chakra')),
  CHECK ((defense_brut IS NULL) = (defense_forme IS NULL)),
  CHECK ((defense_forme IS NULL) = (armure_physique IS NULL) AND (defense_forme IS NULL) = (armure_magique IS NULL)
     AND (defense_forme IS NULL) = (armure_physique_par_npm IS NULL) AND (defense_forme IS NULL) = (armure_magique_par_npm IS NULL)),
  CHECK ((vitesse_brut IS NULL) = (vitesse_sol IS NULL) AND (vitesse_brut IS NULL) = (vitesse_nage IS NULL))
) STRICT;

CREATE INDEX creature_invocation ON creature (invocation_id);

-- Ligne facultative « ressource supplémentaire » de la carte (D9 + ligne suivante : Sang, Corruption, Âme) : 3 poupées seulement.
CREATE TABLE creature_ressource (
  creature_id TEXT    NOT NULL REFERENCES creature(id),
  ressource   TEXT    NOT NULL CHECK (ressource IN ('sang', 'corruption', 'ame')),   -- normalize(libelle)
  libelle     TEXT    NOT NULL,                       -- « Sang », « Corruption », « Âme » tel qu'écrit
  brut        TEXT    NOT NULL,                       -- « 10 » ou « 10/NPM »
  forme       TEXT    NOT NULL CHECK (forme IN ('fixe', 'par_npm')),
  valeur      INTEGER NOT NULL CHECK (valeur >= 0),
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (creature_id, ressource)
) STRICT, WITHOUT ROWID;

-- Les six nombres de la cellule FPVSIA, dans l'ordre d'écriture (caracteristique.ordre_carte, 1 à 6 ; plus de colonne `rang`, migration 0150). Le classeur n'explicite pas le sigle : l'importeur lit
-- F, P, V, S, I, A comme Force, Perception, Volonté, Social, Intelligence, Agilité (constante FPVSIA_ORDRE). Indices dans la source :
-- l'ordre « 1 Force, 2 Perception, 3 Volonté, 4 Social, 5 Intelligence, 6 Agilité » de la table des accessoires, la capacité commune
-- des golems « Inerte. Boost la volonté à 10 » (3e nombre = 10 pour les 30 golems/poupées), et les bonus « +1 Force au niveau 2
-- magique » toujours posés sur une caractéristique de valeur supérieure à 1 (contrôle à l'import). À confirmer par le propriétaire
-- (design.md §12, points ouverts) : en cas d'erreur, seule la constante de l'importeur change, pas le schéma.
CREATE TABLE creature_caracteristique (
  creature_id        TEXT    NOT NULL REFERENCES creature(id),
  caracteristique_id TEXT    NOT NULL REFERENCES caracteristique(id),   -- domaine fiche : 'force', 'perception', 'volonte', 'social', 'intelligence', 'agilite'
  valeur             INTEGER NOT NULL CHECK (valeur >= 0),
  origine            TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref         TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (creature_id, caracteristique_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX creature_caracteristique_valeur ON creature_caracteristique (caracteristique_id, valeur);

-- Bonus écrits entre parenthèses après les six nombres : « (+1 Force au niveau 2 magique, +1 Force au niveau 4 magique) ».
-- Une ligne par « +N <caractéristique(s)> au niveau M magique ». `niveau_magique` est le M écrit (la capacité écrit « NPM M » : même
-- échelle probable, non dite). `caracteristique_id` n'est renseigné que si la cible est UNE caractéristique ; « Force/Agilité »
-- (Zombinox, Embrasé) reste dans cible_brut avec caracteristique_id NULL : le classeur ne dit pas « l'une ou l'autre » ou « les deux ».
CREATE TABLE creature_bonus_npm (
  creature_id        TEXT    NOT NULL REFERENCES creature(id),
  rang               INTEGER NOT NULL CHECK (rang >= 1),
  niveau_magique     INTEGER NOT NULL CHECK (niveau_magique BETWEEN 1 AND 5),
  increment          INTEGER NOT NULL,                 -- « +1 » -> 1
  cible_brut         TEXT    NOT NULL,                 -- « Force », « Force/Agilité »
  caracteristique_id TEXT    REFERENCES caracteristique(id),
  origine            TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref         TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (creature_id, rang)
) STRICT, WITHOUT ROWID;

-- ATTAQUES : ligne « Dégâts » de la carte, une ligne de texte par attaque
-- « Poing - 1d10/NPM dégâts de frappe », « Canon magma - 1d10/NPM dégâts de frappe/feu (portée 4-18|zone 2x2|Coûte 10% de santé) ».
-- `brut` = la ligne entière (reconstruction : nom || ' - ' || reste ; contrôlée à l'import). Les colonnes typées ne sont remplies que
-- pour les formes sans ambiguïté ; `precisions` garde TOUTES les parenthèses (zone, cône, coût en santé, « 2Po-Cône »…).
CREATE TABLE creature_attaque (
  id          TEXT    NOT NULL PRIMARY KEY,           -- '<creature.id>#attaque:<clé du nom à l'import>' ; gelé : un renommage change nom et nom_cle, jamais l'id (0006) ; '…~2' pour une attaque écrite deux fois à l'identique (Golem d'ombre)
  creature_id TEXT    NOT NULL REFERENCES creature(id),
  rang        INTEGER NOT NULL CHECK (rang >= 1),     -- ligne dans la cellule « Dégâts » (position : n'entre pas dans l'identifiant)
  nom         TEXT    NOT NULL CHECK (length(nom) > 0),                       -- avant le premier « - » : « Poing », « Arbalécho », « L'arme du lanceur »
  nom_cle     TEXT    NOT NULL CHECK (length(nom_cle) > 0 AND nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),   -- normalize(nom)
  occurrence  INTEGER NOT NULL CHECK (occurrence >= 1),       -- n° d'apparition de ce nom dans la cellule : 1, sauf attaque écrite deux fois
  brut        TEXT    NOT NULL,
  formule_brut TEXT   NOT NULL,                       -- avant « dégâts » : « 1d10/NPM », « 1d10+2/NPM », « (1d4/NPM)x1d4 », « 6d6 »
  des_nombre  INTEGER CHECK (des_nombre >= 1),        -- « 1d10+2/NPM » -> 1 ; NULL si la formule n'est pas « NdM[+K][/NPM] »
  des_faces   INTEGER CHECK (des_faces >= 2),         --                    10
  bonus_fixe  INTEGER CHECK (bonus_fixe >= 0),        --                    2 (NULL si pas de « +K »)
  par_npm     INTEGER NOT NULL CHECK (par_npm IN (0, 1)),   -- 1 si « /NPM » est écrit dans la formule OU juste après le type (« 1d6 dégâts d'eau/NPM »)
  precisions  TEXT,                                   -- parenthèses telles qu'écrites : « (portée 1-8) », « (4Po-Cône) (5 chakra) », « (sans type) »
  portee_min  INTEGER CHECK (portee_min >= 0),        -- « portée 4-18 », « Portée 1 - 6 », « Po = 1 - 8 » ; NULL pour « 2Po-Cône » (ambigu)
  portee_max  INTEGER CHECK (portee_max >= 0),
  cout_chakra INTEGER CHECK (cout_chakra >= 0),       -- « (5 chakra) »
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0), -- plage de la cellule « Dégâts » (G11:R12)
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  -- ce qui suit « dégâts » hors parenthèses, sans « /NPM » final, seulement s'il diffère de « de » + les types liés (creature_attaque_type, dans l'ordre de `rang`) joints par « / »
  -- (migration 0192, R366) : « de taille/estoc » est rendu depuis les types ; une élision (« d'eau ») ou une autre écriture reste ici. NULL = l'écriture de référence, ou aucune
  type_ecriture TEXT CHECK (type_ecriture IS NULL OR length(type_ecriture) > 0),
  UNIQUE (creature_id, rang),
  UNIQUE (creature_id, nom_cle, occurrence),
  CHECK ((des_nombre IS NULL) = (des_faces IS NULL)),
  CHECK (bonus_fixe IS NULL OR des_nombre IS NOT NULL),
  CHECK ((portee_min IS NULL) = (portee_max IS NULL)),
  CHECK (portee_min IS NULL OR portee_min <= portee_max)
) STRICT;

-- Types de dégâts d'une attaque : « de taille/estoc » = deux lignes ; « de frappe/feu » = frappe + feu. Aucune ligne si la ligne
-- n'a pas de type (« 6d6 dégâts », « (sans type) »). Les vocabulaires physique (frappe, taille, estoc) et élémentaire (feu, eau,
-- glace : lié à la magie du même nom par type_degats) sont ceux du classeur ; « sonore » n'est ni l'un ni l'autre.
CREATE TABLE creature_attaque_type (
  attaque_id TEXT    NOT NULL REFERENCES creature_attaque(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  type       TEXT    NOT NULL REFERENCES type_degats(id),   -- migration 0170 : le vocabulaire est celui de type_degats ; sa magie (feu, eau, glace) se lit par type_degats.magie_id, son mot par type_degats
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (attaque_id, rang),
  UNIQUE (attaque_id, type)
) STRICT, WITHOUT ROWID;

CREATE INDEX creature_attaque_type_type ON creature_attaque_type (type);

-- CAPACITÉS : cellule « Capacité(s) », un paragraphe (séparé par une ligne vide) = une capacité
-- Forme du paragraphe : « [(NPM n) ][[étiquette] ]Nom. Texte ». Reconstruction exacte :
--   ['(NPM ' || npm_min || ') '] || ['[' || etiquette || '] '] || nom || '. ' || texte   (contrôlée à l'import)
CREATE TABLE creature_capacite (
  id          TEXT    NOT NULL PRIMARY KEY,           -- '<creature.id>#capacite:<clé du nom à l'import>' ; gelé : un renommage change nom et nom_cle, jamais l'id (0006) ; '…#capacite:sort-supplementaire:npm3' quand le nom se répète à un autre NPM
  creature_id TEXT    NOT NULL REFERENCES creature(id),
  rang        INTEGER NOT NULL CHECK (rang >= 1),     -- ordre des paragraphes
  npm_min     INTEGER CHECK (npm_min BETWEEN 1 AND 5),   -- préfixe « (NPM 3) » : niveau de puissance magique à partir duquel la capacité s'ajoute ; NULL = capacité de base
  etiquette   TEXT,                                   -- « [Non enflammé] » (Golem de pétrole, NPM 3) : sans les crochets ; NULL = aucune
  nom         TEXT    NOT NULL CHECK (length(nom) > 0),                       -- jusqu'au premier « . » : « Bouclier de feu », « Lanceur de sorts », « Annule 12 »
  nom_cle     TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),                       -- normalize(nom)
  texte       TEXT    NOT NULL,                       -- le reste du paragraphe, retours à la ligne conservés
  donnees     TEXT    CHECK (donnees IS NULL OR (json_valid(donnees) AND json_type(donnees) = 'object')),
                                                      -- liste numérotée « 1. … 8. … » du texte (Golem de chair, « Forme changeante ») :
                                                      -- {"elements":[{"rang":1,"texte":"Muscles difformes : +2 Force, …"},…]} ; NULL = aucune
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0), -- plage de la cellule « Capacité(s) » (G19:R28)
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (creature_id, rang),
  CHECK (length(nom_cle) > 0)
) STRICT;

-- Sorts cités par une capacité « Lanceur de sorts » (« avec les niveaux de maîtrises maximum : Boule de feu, Cautérisation ») ou
-- « Sort supplémentaire » (« obtient de nouveaux sorts en plus des autres : … »). Une ligne par nom de la liste.
-- sort_id = le sort de la table `sort` (domaine magies) de même nom (normalize) parmi les sorts des magies du bloc ; NULL (et
-- sort_nom_brut seul) quand aucun ne porte ce nom : 6 cas sur 105 (« Boule de foudre » pour « Boules de foudre », « Veilliessement »…)
-- sont laissés NULL : rapprocher serait deviner (voir design.md §12). Le niveau de maîtrise « maximum » n'est pas stocké : il est
-- dans le texte de la capacité.
CREATE TABLE creature_capacite_sort (
  capacite_id   TEXT    NOT NULL REFERENCES creature_capacite(id),
  rang          INTEGER NOT NULL CHECK (rang >= 1),
  sort_nom_brut TEXT    NOT NULL,                     -- nom écrit dans la liste
  sort_id       TEXT    REFERENCES sort(id),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (capacite_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX creature_capacite_sort_sort ON creature_capacite_sort (sort_id) WHERE sort_id IS NOT NULL;

-- Résistances / vulnérabilités / immunités déclarées par le texte d'une capacité de la créature (« Fait de verre. Cette créature est
-- résisantante contre le Feu, Terre… », « Gluant… faiblesse contre la paralysie », « Squelettique. … immunisée aux attaques d'estoc »).
-- INDEX DÉRIVÉ DU TEXTE par une table explicite de l'importeur (RESISTANCES_CAPACITES) : `extrait` est la tournure exacte, contrôlée à
-- l'import (elle doit figurer dans le texte de la capacité). NON exhaustif : les résistances chiffrées (« la moitié des dégâts… »,
-- « 4 fois moins de dégâts de foudre ») et dynamiques (« une résistance à l'élément du dernier sort subi ») restent dans le texte.
-- `sens` : 'sensibilite' est gardé distinct de 'vulnerabilite' (le classeur des états distingue « Sensibilité » et « Vulnérabilité »).
CREATE TABLE creature_capacite_resistance (
  capacite_id    TEXT    NOT NULL REFERENCES creature_capacite(id),
  rang           INTEGER NOT NULL CHECK (rang >= 1),
  sens           TEXT    NOT NULL CHECK (sens IN ('resistance', 'vulnerabilite', 'immunite', 'sensibilite')),
  sens_brut      TEXT    NOT NULL,                    -- « résisantante » (coquille conservée), « immunisée », « faiblesse », « sensibilité »…
  cible_type     TEXT    NOT NULL CHECK (cible_type IN ('magie', 'etat', 'degat', 'autre')),
  cible_magie_id TEXT    REFERENCES magie(id),
  cible_etat_id  TEXT    REFERENCES etat(id),
  cible_degat    TEXT    REFERENCES type_degats(id),   -- migration 0170 : tout type de dégâts (type_degats), plus de CHECK de vocabulaire
  cible_brut     TEXT    NOT NULL,
  extrait        TEXT    NOT NULL,
  origine        TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref     TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (capacite_id, rang),
  CHECK ((cible_type = 'magie' AND cible_magie_id IS NOT NULL AND cible_etat_id IS NULL     AND cible_degat IS NULL)
      OR (cible_type = 'etat'  AND cible_etat_id  IS NOT NULL AND cible_magie_id IS NULL    AND cible_degat IS NULL)
      OR (cible_type = 'degat' AND cible_degat    IS NOT NULL AND cible_magie_id IS NULL    AND cible_etat_id IS NULL)
      OR (cible_type = 'autre' AND cible_magie_id IS NULL     AND cible_etat_id IS NULL     AND cible_degat IS NULL))
) STRICT, WITHOUT ROWID;

CREATE INDEX creature_capacite_resistance_cible ON creature_capacite_resistance (sens, cible_type, cible_magie_id, cible_etat_id, cible_degat);

-- AUTRES BLOCS DE LA CARTE
-- Panneau « Effet "Manteau noir" » de la carte des marionettes (S12 / S13 : libellé puis texte) : les bonus que procure la créature
-- quand on la sacrifie avec le sort « Manteau noir » (domaine magies : « Permet de sacrifier l'invocation de l'ombre pour avoir des
-- bonus pendant 3 tours (voir invocation) »). sort_id = le sort de la magie de l'invocation dont le nom est celui des guillemets.
CREATE TABLE creature_effet (
  creature_id TEXT    NOT NULL REFERENCES creature(id),
  rang        INTEGER NOT NULL CHECK (rang >= 1),
  libelle     TEXT    NOT NULL,                       -- « Effet "Manteau noir" » tel qu'écrit
  nom         TEXT    NOT NULL CHECK (length(nom) > 0),                       -- ce qui est entre guillemets : « Manteau noir »
  sort_id     TEXT    REFERENCES sort(id),            -- le sort de ce nom dans la magie du sort d'invocation ; NULL si introuvable
  texte       TEXT    NOT NULL,                       -- « - +2 dégâts\n- Chaque attaque qui touche… »
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'bestiaire'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (creature_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX creature_effet_sort ON creature_effet (sort_id) WHERE sort_id IS NOT NULL;

-- ====================================================================================================================
-- 8 bis. BESTIAIRE 2.0 : monstres, butin, échelles de puissance (famille « monstres »)
-- Source : le Google Doc « Bestiaire 2.0 » (copie du propriétaire, sources/sources.json), exporté en texte dans sources/raw/bestiaire-2-0.txt et découpé
-- par tools/bestiaire/extraire.mjs ; source_ref = « Bestiaire 2.0 › ligne(s) N » de cet export. Les créatures INVOQUÉES (section 8) sont à part :
-- elles ne fonctionnent pas comme les monstres (demande du propriétaire, 2026-10-11).
-- id d'une espèce = 'monstres/<normalize(nom)>' (« Golem de corail » est écrit deux fois dans le doc : la seconde est 'monstres/golem-de-corail-2') ;
-- id d'une carte = '<id de l'espèce>#carte:<normalize(nom écrit sur la carte)>'. Pas de page du wiki par monstre (pas de clé vers `page`).
-- ====================================================================================================================

-- Règles générales de l'introduction (« Quelques règles qui marchent dans toutes les échelles de puissance »), dans l'ordre de la liste.
CREATE TABLE monstre_regle (
  rang       INTEGER NOT NULL PRIMARY KEY CHECK (rang >= 1),
  texte      TEXT    NOT NULL CHECK (length(texte) > 0),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- Échelles de puissance (EP 1 à 10) : les deux tableaux de l'introduction. Cellules telles qu'écrites (*_brut) ; les nombres de « Ennemi simple : 35 /
-- Mini boss : 70 / Boss : 140 » (attributs moyens à répartir, expérience reçue) sont repris par catégorie.
CREATE TABLE monstre_echelle (
  ep                      INTEGER NOT NULL PRIMARY KEY CHECK (ep BETWEEN 1 AND 10),
  regle_brut              TEXT    NOT NULL,       -- cellule « Règle carac/comp » (points de carac à répartir, plafond, bonus de compétences)
  degats_brut             TEXT    NOT NULL,       -- cellule « Dégâts moyen »
  niveau_min              INTEGER NOT NULL CHECK (niveau_min >= 1),   -- « (Niveau 1-2) »
  niveau_max              INTEGER NOT NULL CHECK (niveau_max >= niveau_min),
  attributs_brut          TEXT    NOT NULL,       -- cellule « Attributs moyens »
  xp_brut                 TEXT    NOT NULL,       -- cellule « Expérience reçu »
  attributs_ennemi_simple INTEGER CHECK (attributs_ennemi_simple >= 0),
  attributs_mini_boss     INTEGER CHECK (attributs_mini_boss >= 0),
  attributs_boss          INTEGER CHECK (attributs_boss >= 0),
  xp_ennemi_simple        INTEGER CHECK (xp_ennemi_simple >= 0),
  xp_mini_boss            INTEGER CHECK (xp_mini_boss >= 0),
  xp_boss                 INTEGER CHECK (xp_boss >= 0),
  origine                 TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref              TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- Glossaire du butin (fin du doc, « GLOSSAIRE BUTIN ») : « Nom. Définition ».
CREATE TABLE monstre_butin_objet (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),   -- normalize(nom)
  rang       INTEGER NOT NULL UNIQUE CHECK (rang >= 1),
  nom        TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),
  texte      TEXT    NOT NULL,
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- GROUPE D'ESPÈCES (décision R64, migration 0042) : des espèces du doc qui n'en font qu'une pour le propriétaire (« regrouper tous les Ottar (et le
-- presqu'Ottar) sous la même espèce d'Ottar, dont la description était auparavant perdue dans la mauvaise fiche ») ; un titre « Nom (explication) » du
-- doc, sa description (les paragraphes qui le suivent), et les espèces qui le suivent dont le nom contient le sien (aujourd'hui : « Ottar », 22 espèces).
-- Ni carte ni ligne à lui : le tableau écrit son nom dans la colonne Espèce de ses espèces, la carte de chacune montre sa description.
CREATE TABLE monstre_groupe (
  id          TEXT    NOT NULL PRIMARY KEY,                      -- « monstres/<nom_cle> »
  nom         TEXT    NOT NULL CHECK (length(nom) > 0),          -- titre tel qu'écrit, sans « (explication) »
  nom_cle     TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  description TEXT,                                              -- paragraphes qui suivent le titre, jusqu'au trait, séparés par une ligne vide
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- Types de créature (« Vermine », « Non-mort », « Mécanique ») : le vocabulaire des espèces (migration 0170, D8). `id` : l'écriture en minuscules sans accent, espaces en
-- tirets ; `nom` : l'écriture la plus fréquente. Une espèce qui l'écrit autrement garde son écriture dans monstre_espece.type_ecriture.
CREATE TABLE monstre_type (
  id  TEXT NOT NULL PRIMARY KEY CHECK (id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
  nom TEXT NOT NULL UNIQUE CHECK (length(nom) > 0)
) STRICT;

-- Alignements des espèces (« Neutre », « Chaotique Mauvais »), même forme que monstre_type ; « Chaotique Mauvaise » est une valeur à part, telle qu'écrite par la source.
CREATE TABLE alignement (
  id  TEXT NOT NULL PRIMARY KEY CHECK (id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
  nom TEXT NOT NULL UNIQUE CHECK (length(nom) > 0)
) STRICT;

-- ESPÈCE : un titre « Nom (EPx) » du doc, rangé sous sa lettre ; sa description, son lieu de rencontre, puis ses cartes (de 0 à 3 : ennemi simple,
-- mini-boss, boss), les blocs qui suivent les cartes et le tableau du butin ; son groupe éventuel (« Ottar »).
CREATE TABLE monstre_espece (
  id          TEXT    NOT NULL PRIMARY KEY,
  nom         TEXT    NOT NULL CHECK (length(nom) > 0),          -- titre tel qu'écrit, sans « (EPx) »
  nom_cle     TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  ordre       INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),        -- rang du titre dans le doc
  lettre      TEXT    NOT NULL CHECK (length(lettre) = 1),       -- lettre de l'index sous laquelle le titre est rangé
  ep_brut     TEXT    NOT NULL,                                  -- « EP2 », « EP1 - 10 », « EP3, 5, 7 »
  ep_min      INTEGER CHECK (ep_min BETWEEN 1 AND 10),
  ep_max      INTEGER CHECK (ep_max BETWEEN 1 AND 10),
  description TEXT,                                              -- paragraphes avant « Lieu de rencontre », séparés par une ligne vide
  lieu_brut   TEXT,                                              -- « Marais », « Mer, Océan, Lac, Plage » ; NULL = pas de ligne « Lieu de rencontre »
  complement  TEXT,                                              -- texte entre le lieu de rencontre et la première carte (rare)
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  -- portrait (demande du propriétaire : « enregistrer le portrait de la même manière que dans la feuille de personnage », migration 0033) : l'image réduite par
  -- la page (data URL WebP ou JPEG, 700 000 caractères au plus) et son cadrage (centre du cadre carré dans l'image, de 0 à 1 ; zoom de 1 à 4). NULL = le logo.
  portrait    TEXT    CHECK (portrait IS NULL OR (portrait GLOB 'data:image/*' AND length(portrait) <= 700000)),
  portrait_x  REAL    CHECK (portrait_x IS NULL OR portrait_x BETWEEN 0 AND 1),
  portrait_y  REAL    CHECK (portrait_y IS NULL OR portrait_y BETWEEN 0 AND 1),
  portrait_zoom REAL  CHECK (portrait_zoom IS NULL OR portrait_zoom BETWEEN 1 AND 4),
  groupe_id   TEXT    REFERENCES monstre_groupe(id),             -- son groupe (décision R64, migration 0042) ; NULL = aucun
  -- R377 (migration 0169) : le type, l'alignement et l'échelle de puissance sont ceux de l'espèce ; une carte n'en a pas d'autre. NULL = l'espèce n'a aucune carte.
  variable        INTEGER CHECK (variable IN (0, 1)),            -- 1 : « Ses stats varient selon son échelle de puissance. »
  -- migration 0170 : le type et l'alignement sont des vocabulaires (monstre_type, alignement) ; l'espèce les cite par id. `*_ecriture` n'est renseignée que si l'écriture de
  -- l'espèce diffère de celle du vocabulaire (casse : « Non-Mort » pour « Non-mort ») ; l'écriture d'origine est alors `coalesce(*_ecriture, nom du vocabulaire)`. NULL = aucune carte.
  type_id             TEXT REFERENCES monstre_type(id),
  type_ecriture       TEXT CHECK (type_ecriture IS NULL OR (length(type_ecriture) > 0 AND type_id IS NOT NULL)),
  alignement_id       TEXT REFERENCES alignement(id),
  alignement_ecriture TEXT CHECK (alignement_ecriture IS NULL OR (length(alignement_ecriture) > 0 AND alignement_id IS NOT NULL)),
  CHECK (ep_min IS NULL OR ep_min <= ep_max)
) STRICT;

CREATE INDEX monstre_espece_nom ON monstre_espece (nom_cle);

-- Lieux de rencontre (migration 0171, R366) : un vocabulaire, comme monstre_type. L'id est la clé de l'écriture (minuscules, sans accent), `nom` l'écriture la plus
-- fréquente : « Champs » et « champs » sont un seul lieu.
CREATE TABLE lieu (
  id  TEXT NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '*--*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
  nom TEXT NOT NULL UNIQUE CHECK (length(nom) > 0)
) STRICT;

-- Lieux de rencontre d'une espèce : `lieu_brut` découpé aux virgules. `lieu_id` cite le vocabulaire ; l'écriture d'origine n'est gardée dans `lieu_ecriture` que si elle
-- diffère du nom (casse), et se retrouve par `coalesce(lieu_ecriture, nom)`. « ??? » (Golem de maverium, R389) est accepté : `lieu_id` NULL, `lieu_ecriture` seule.
CREATE TABLE monstre_espece_lieu (
  espece_id     TEXT    NOT NULL REFERENCES monstre_espece(id),
  rang          INTEGER NOT NULL CHECK (rang >= 1),
  lieu_id       TEXT    REFERENCES lieu(id),
  lieu_ecriture TEXT    CHECK (lieu_ecriture IS NULL OR length(lieu_ecriture) > 0),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (espece_id, rang),
  CHECK (lieu_id IS NOT NULL OR lieu_ecriture IS NOT NULL)
) STRICT, WITHOUT ROWID;

CREATE INDEX monstre_espece_lieu_lieu_fk ON monstre_espece_lieu (lieu_id) WHERE lieu_id IS NOT NULL;

-- Blocs qui suivent les cartes d'une espèce, ouverts par un titre en capitales (aujourd'hui : les quinze tableaux du Presque-Ottar, un par magie).
CREATE TABLE monstre_espece_bloc (
  espece_id  TEXT    NOT NULL REFERENCES monstre_espece(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  titre      TEXT    NOT NULL CHECK (length(titre) > 0),         -- « POTENTIEL ILLIMITÉ », « SANG »
  texte      TEXT    NOT NULL,
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (espece_id, rang)
) STRICT, WITHOUT ROWID;

-- Les tranches de score du butin (« 3-15 », « 16-60 »…), une ligne par rang : les mêmes pour toutes les espèces (migration 0150, D2 ; l'écriture « 3-15 » se recompose).
CREATE TABLE monstre_butin_tranche (
  rang      INTEGER NOT NULL PRIMARY KEY CHECK (rang >= 1),                 -- rang de la tranche dans le tableau
  score_min INTEGER NOT NULL CHECK (score_min >= 3),
  score_max INTEGER NOT NULL CHECK (score_max <= 300 AND score_max >= score_min)
) STRICT;

-- Butin d'une espèce : le tableau « Score (3d100) | Butin possible », une ligne par (tranche de score, catégorie) ; une cellule vide n'a pas de ligne.
CREATE TABLE monstre_butin (
  espece_id  TEXT    NOT NULL REFERENCES monstre_espece(id),
  rang       INTEGER NOT NULL REFERENCES monstre_butin_tranche(rang),   -- rang de la tranche dans le tableau
  categorie  TEXT    NOT NULL CHECK (categorie IN ('ennemi_simple', 'mini_boss', 'boss')),
  texte      TEXT    NOT NULL CHECK (length(texte) > 0),         -- « Petite chitine x 2d8 », « RIEN ! »
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (espece_id, rang, categorie)
) STRICT, WITHOUT ROWID;

CREATE INDEX monstre_butin_tranche_fk ON monstre_butin (rang);

-- MONSTRE : une carte « NOM   Créature échelle N » ; « Type | Alignement | Catégorie » sur la ligne suivante.
-- Valeurs typées seulement quand l'écriture est sans ambiguïté (sinon NULL ; la rubrique garde le texte) :
--   sante / chakra / barriere : la ligne « Santé : 70  Chakra : 0  Barrière : 0 » (pas les valeurs « EP 1 : 20 … » d'une carte qui varie selon l'échelle) ;
--   armure_physique / armure_magique : « 4 armure physique / 2 armure magique » ou « 4 AP / 2 AM » ; « points d'armure » et « résistance magique » sont
--     les anciens noms de l'AP et de l'AM (décision R209 (5) : la migration 0106 les a réécrits, lib/monstre-champs.mjs#defense lit aussi l'ancienne
--     écriture) ; NULL sans nombre (« ? », « ∞ », une valeur par EP) ;
--   vitesse_sol / vitesse_nage : « 4 cases sol / 4 cases nage ».
CREATE TABLE monstre (
  id              TEXT    NOT NULL PRIMARY KEY,
  espece_id       TEXT    NOT NULL REFERENCES monstre_espece(id),
  rang            INTEGER NOT NULL CHECK (rang >= 1),            -- rang de la carte dans l'espèce
  nom             TEXT    NOT NULL CHECK (length(nom) > 0),      -- nom de la carte remis en minuscules (voir tools/bestiaire/extraire.mjs) : « Amblypyge de brai »
  nom_cle         TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  categorie       TEXT    NOT NULL CHECK (categorie IN ('ennemi_simple', 'mini_boss', 'boss')),
  sante           INTEGER CHECK (sante >= 0),
  chakra          INTEGER CHECK (chakra >= 0),
  barriere        INTEGER CHECK (barriere >= 0),
  armure_physique INTEGER CHECK (armure_physique >= 0),
  armure_magique  INTEGER CHECK (armure_magique >= 0),
  vitesse_sol     INTEGER CHECK (vitesse_sol >= 0),
  vitesse_nage    INTEGER CHECK (vitesse_nage >= 0),
  origine         TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0),
  -- portrait (demande du propriétaire : « enregistrer le portrait de la même manière que dans la feuille de personnage », migration 0033) : l'image réduite par
  -- la page (data URL WebP ou JPEG, 700 000 caractères au plus) et son cadrage (centre du cadre carré dans l'image, de 0 à 1 ; zoom de 1 à 4). NULL = le logo.
  portrait        TEXT    CHECK (portrait IS NULL OR (portrait GLOB 'data:image/*' AND length(portrait) <= 700000)),
  portrait_x      REAL    CHECK (portrait_x IS NULL OR portrait_x BETWEEN 0 AND 1),
  portrait_y      REAL    CHECK (portrait_y IS NULL OR portrait_y BETWEEN 0 AND 1),
  portrait_zoom   REAL    CHECK (portrait_zoom IS NULL OR portrait_zoom BETWEEN 1 AND 4),
  -- la description de la créature elle-même, après celle de son espèce (décision R65, migration 0042) ; le doc n'en écrit aucune (NULL), le site de dev la
  -- modifie. Une espèce d'un groupe (les Ottar) est elle-même la créature : sa description est celle de `monstre_espece`
  description     TEXT,
  -- l'écriture d'origine de la catégorie (migration 0192, R366) : NULL si c'est le libellé de `categorie` (« Ennemi simple », « Mini-boss », « Boss » : bestiaire-db.mjs#CATEGORIES) ;
  -- sinon l'écart réel, casse et trait d'union compris (« Mini-Boss », « Mini boss »). L'écriture se lit par coalesce(categorie_ecriture, libellé de categorie)
  categorie_ecriture TEXT CHECK (categorie_ecriture IS NULL OR length(categorie_ecriture) > 0),
  UNIQUE (espece_id, rang),
  CHECK ((sante IS NULL) = (chakra IS NULL) AND (sante IS NULL) = (barriere IS NULL)),
  CHECK ((armure_physique IS NULL) = (armure_magique IS NULL)),
  CHECK ((vitesse_sol IS NULL) = (vitesse_nage IS NULL))
) STRICT;

-- Rubriques d'une carte, dans l'ordre du doc, TOUT leur texte (rien de la carte n'est perdu) : 'attributs' = la ligne « Santé : … Chakra : … Barrière : … »
-- (ou « [EP3] Santé : 330 … ») ; 'sante' / 'chakra' / 'barriere' = les mêmes, par échelle, sous un titre seul ; les autres rubriques suivent leur titre
-- (`titre` tel qu'écrit, NULL pour 'attributs' qui n'en a pas). Sauf 'capacites', qui n'est qu'un repère (texte vide) : la place et le titre du bloc des
-- capacités de la carte, qui sont dans monstre_capacite -> monstre_capacite_commune (décision R66 ; texte du doc : sources/raw et l'extracteur).
-- 'double_resistance' n'est plus écrite depuis la migration 0075 (R155 : remplacée par 'grande_resistance') ; le CHECK l'admet encore (rien à reconstruire).
CREATE TABLE monstre_rubrique (
  monstre_id TEXT    NOT NULL REFERENCES monstre(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  rubrique   TEXT    NOT NULL CHECK (rubrique IN ('attributs', 'sante', 'chakra', 'barriere', 'degats', 'defense', 'vitesse', 'caracteristiques', 'competences',
                                                  'vulnerabilite', 'grande_vulnerabilite', 'resistance', 'grande_resistance', 'double_resistance', 'immunite',
                                                  'reflexion', 'capacites', 'tactique')),
  titre      TEXT,                                               -- « Vulnérabilité(s) Dégâts x2 », « Grande(s) Résistance(s) Dégâts ÷3 »
  texte      TEXT    NOT NULL,                                   -- paragraphes séparés par une ligne vide ; '' = rubrique vide
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (monstre_id, rang),
  CHECK (rubrique <> 'capacites' OR texte = '')
) STRICT, WITHOUT ROWID;

CREATE INDEX monstre_rubrique_rubrique ON monstre_rubrique (rubrique);

-- F.P.V.S.I.A. d'une carte quand la rubrique est UNE ligne « F : 6 / P : 4 / V : 6 / S : 2 / I : 3 / A : 6 » (le sigle est écrit en clair sur la carte ;
-- même ordre que creature_caracteristique : caracteristique.ordre_carte). Une carte qui varie selon l'échelle n'a pas de ligne ici.
CREATE TABLE monstre_caracteristique (
  monstre_id         TEXT    NOT NULL REFERENCES monstre(id),
  caracteristique_id TEXT    NOT NULL REFERENCES caracteristique(id),
  valeur             INTEGER NOT NULL CHECK (valeur >= 0),
  origine            TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref         TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (monstre_id, caracteristique_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX monstre_caracteristique_valeur ON monstre_caracteristique (caracteristique_id, valeur);

-- Attaques : les lignes « Nom - texte » (ou « Nom: texte ») de la rubrique Dégâts dont le texte porte un nombre (« Pince - 2d10 + 2 dégâts d’estoc »).
-- id = '<monstre.id>#attaque:<rang>' (migration 0154, comme creature_attaque) : refaite depuis le texte de la carte, une attaque retrouve le même.
CREATE TABLE monstre_attaque (
  id         TEXT    NOT NULL PRIMARY KEY,
  monstre_id TEXT    NOT NULL REFERENCES monstre(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  nom        TEXT    NOT NULL CHECK (length(nom) > 0),
  texte      TEXT    NOT NULL CHECK (length(texte) > 0),
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  UNIQUE (monstre_id, rang),
  CHECK (id = monstre_id || '#attaque:' || rang)
) STRICT;

-- Types de dégâts d'une attaque de carte (migration 0130 ; R288, R295, R298 à R300) : zéro, un ou plusieurs par attaque, dans l'ordre où le texte de
-- l'attaque les écrit (`rang` : « taille/estoc » = taille 1, estoc 2 ; R299). Un type n'est posé que si le texte copié du doc le nomme (R295) : aucune
-- ligne pour une attaque qui n'en écrit pas, « neutre » ou « élémentaire » (R300) ; la ligne « Arme de la créature » reste du texte (R301).
-- Le vocabulaire est celui de type_degats (clé étrangère, pas de CHECK recopié) ; son mot-clé ou sa magie s'y lisent (une information à un seul endroit).
-- Pas de cascade : la carte qui supprime ou refait ses attaques retire d'abord leurs types (au journal), comme ses autres tables de détail.
--   libelle_ecriture : l'écriture d'origine du mot dans le texte de l'attaque (« Foudre », « tailles »), seulement si elle diffère de `type` (migration 0192, R366) ;
--   le libellé se lit par coalesce(libelle_ecriture, type) ; le nom affiché vient du mot-clé ou de la magie.
CREATE TABLE monstre_attaque_type (
  attaque_id   TEXT    NOT NULL REFERENCES monstre_attaque(id),
  rang         INTEGER NOT NULL CHECK (rang >= 1),
  type         TEXT    NOT NULL REFERENCES type_degats(id),
  libelle_ecriture TEXT CHECK (libelle_ecriture IS NULL OR length(libelle_ecriture) > 0),
  PRIMARY KEY (attaque_id, rang),
  UNIQUE (attaque_id, type)
) STRICT, WITHOUT ROWID;

-- Capacités de monstre communes (décision R66 : « notées dans des tables à part (pour l'instant juste Nom et Description) histoire de mutualiser les
-- capacités communes », « Elle change pour tous ») : le nom et la description d'une capacité, écrits une fois et cités par chaque carte qui l'a
-- (monstre_capacite). Les capacités des créatures invoquées et les bonus du Mage Bleu restent à part (R67). Deux capacités peuvent porter le même nom avec
-- deux textes (« Les textes doivent rester différents », R68). Registre : tools/bestiaire/capacites.json (chaque écriture du doc -> sa capacité), lu par
-- l'extracteur. Une description peut porter des emplacements « {N} » (décision R69 : « si l'effet ne diffère que d'un chiffre, le mettre modifiable par un
-- slider ») : N, un entier, est la valeur commune ; une carte qui en a une autre l'écrit dans monstre_capacite_valeur.
-- id : normalize(nom) à la création (« + » écrit « plus »), suffixe -2, -3… si l'id est pris ou a déjà servi ; FIGÉ (un renommage ne le change pas).
CREATE TABLE monstre_capacite_commune (
  id             TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0 AND id NOT GLOB '*[^a-z0-9-]*' AND id NOT GLOB '-*' AND id NOT GLOB '*-'),
  nom            TEXT    NOT NULL CHECK (length(nom) > 0),        -- « Inerte », « Science du critique+ », « Tome de l’ombre niv. 1 »
  nom_cle        TEXT    NOT NULL,                                -- normalize(nom) ; non unique (deux textes d'une même capacité, R68)
  description    TEXT    NOT NULL CHECK (length(description) > 0), -- paragraphes séparés par une ligne vide ; « {N} » = emplacement de valeur commune N (R69)
  liste_de_sorts INTEGER NOT NULL DEFAULT 0 CHECK (liste_de_sorts IN (0, 1)),   -- 1 : chaque carte écrit sa liste de sorts (monstre_capacite.sorts) : « Lanceur de
                                                                                 -- sorts », seule capacité à liste (R66 : « Tout doit être unifié, sauf "Lanceur de sort" »)
  origine        TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref     TEXT    NOT NULL CHECK (length(source_ref) > 0)  -- la première carte du doc qui l'écrit ; « Décision R68 » pour un texte du propriétaire ;
                                                                  -- « Site de dev › … » pour une capacité créée sur le site
) STRICT;

CREATE INDEX monstre_capacite_commune_nom ON monstre_capacite_commune (nom_cle);

-- Capacités d'une carte : la place d'une capacité commune sur la carte (ordre du doc, préfixe « [EP2] Nom. ») ; son nom et sa description sont ceux de
-- monstre_capacite_commune (R66). Le bloc s'affiche à la place de la rubrique 'capacites' de la carte. `rang` n'est jamais renuméroté : une capacité retirée
-- laisse un trou, une capacité ajoutée va à la fin. id = '<monstre.id>#capacite:<rang>' (migration 0154, comme creature_capacite) : figé comme le rang.
CREATE TABLE monstre_capacite (
  id                  TEXT    NOT NULL PRIMARY KEY,
  monstre_id          TEXT    NOT NULL REFERENCES monstre(id),
  rang                INTEGER NOT NULL CHECK (rang >= 1),
  prefixe             TEXT    CHECK (prefixe IS NULL OR length(prefixe) > 0),  -- crochets et parenthèses avant le nom : « [EP2] », « [Gauche] », « (Neige) [EP3] »
  ep_min              INTEGER CHECK (ep_min BETWEEN 1 AND 10),            -- N du premier « [EPN] » du préfixe (R56) ; recalculé, jamais saisi
  capacite_commune_id TEXT    NOT NULL REFERENCES monstre_capacite_commune(id),
  sorts               TEXT    CHECK (sorts IS NULL OR length(sorts) > 0), -- la liste de CETTE carte, telle qu'écrite (« Boule de feu, Souffle chaud. »), pour une
                                                                          -- capacité à liste_de_sorts seulement ; affichée après la description
  origine             TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref          TEXT    NOT NULL CHECK (length(source_ref) > 0),
  UNIQUE (monstre_id, rang),
  CHECK (id = monstre_id || '#capacite:' || rang)
) STRICT;

CREATE INDEX monstre_capacite_commune_id ON monstre_capacite (capacite_commune_id);

-- Valeur d'un emplacement « {N} » de la description pour une carte qui n'a pas la valeur commune (R69 : « Minus » à 15 % pour le Gobelin demi-vie, la
-- description écrivant {10}) ; sans ligne, la carte a la valeur commune. numero = le rang de l'emplacement dans la description (1 = le premier « {…} »).
CREATE TABLE monstre_capacite_valeur (
  capacite_id TEXT    NOT NULL REFERENCES monstre_capacite(id),
  numero      INTEGER NOT NULL CHECK (numero >= 1),
  valeur      INTEGER NOT NULL CHECK (valeur >= 0),
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (capacite_id, numero)
) STRICT, WITHOUT ROWID;

-- Cibles des vulnérabilités, résistances, immunités et réflexions : la rubrique quand elle est UNE liste « Brûlure, Paralysie » de noms courts
-- (« Varie selon la magie », un tableau ou plusieurs lignes : aucune ligne ici, la rubrique fait foi). `sens` = la rubrique d'où vient la cible.
-- 'double_resistance' n'est plus écrite depuis la migration 0075 (R155 : remplacée par 'grande_resistance') ; le CHECK l'admet encore (rien à reconstruire).
CREATE TABLE monstre_defense (
  monstre_id TEXT    NOT NULL REFERENCES monstre(id),
  sens       TEXT    NOT NULL CHECK (sens IN ('vulnerabilite', 'grande_vulnerabilite', 'resistance', 'grande_resistance', 'double_resistance', 'immunite', 'reflexion')),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  cible      TEXT    NOT NULL CHECK (length(cible) > 0),         -- « Brûlure », « Terre », « Estoc »
  cible_cle  TEXT    NOT NULL CHECK (cible_cle NOT GLOB '*[^a-z0-9-]*'),   -- migration 0173 (R406) : un id de type_degats, le slug d'une altération d'état (etat.id = '…#etat:<slug>') ou un id de cible_defense_generique ; gardée par les déclencheurs ci-dessous
  origine    TEXT    NOT NULL REFERENCES famille(id) CHECK (origine = 'monstres'),
  source_ref TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (monstre_id, sens, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX monstre_defense_cible ON monstre_defense (cible_cle, sens);

-- L'arc de `cible_cle` (migration 0173, R406) : une clé étrangère ne vise pas une union de trois tables, des déclencheurs gardent la clé (comme materiau_armure.type) et
-- empêchent de retirer une altération d'état, un type de dégâts ou une cible générique que cite une défense. La clé d'une défense est recalculée de sa cible (lib/monstre-champs.mjs#cleDeCible).
CREATE TRIGGER monstre_defense_cible_ajout BEFORE INSERT ON monstre_defense
WHEN NOT EXISTS (SELECT 1 FROM type_degats t WHERE t.id = NEW.cible_cle)
 AND NOT EXISTS (SELECT 1 FROM etat e WHERE e.id = 'guide/liste-des-alterations-d-etat' || char(35) || 'etat' || char(58) || NEW.cible_cle)
 AND NOT EXISTS (SELECT 1 FROM cible_defense_generique g WHERE g.id = NEW.cible_cle)
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;
CREATE TRIGGER monstre_defense_cible_maj BEFORE UPDATE OF cible_cle ON monstre_defense
WHEN NOT EXISTS (SELECT 1 FROM type_degats t WHERE t.id = NEW.cible_cle)
 AND NOT EXISTS (SELECT 1 FROM etat e WHERE e.id = 'guide/liste-des-alterations-d-etat' || char(35) || 'etat' || char(58) || NEW.cible_cle)
 AND NOT EXISTS (SELECT 1 FROM cible_defense_generique g WHERE g.id = NEW.cible_cle)
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;
CREATE TRIGGER etat_cible_de_defense_retrait BEFORE DELETE ON etat
WHEN EXISTS (SELECT 1 FROM monstre_defense d WHERE d.cible_cle = substr(OLD.id, instr(OLD.id, char(58)) + 1))
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;
CREATE TRIGGER type_degats_cible_de_defense_retrait BEFORE DELETE ON type_degats
WHEN EXISTS (SELECT 1 FROM monstre_defense d WHERE d.cible_cle = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;
CREATE TRIGGER cible_defense_generique_de_defense_retrait BEFORE DELETE ON cible_defense_generique
WHEN EXISTS (SELECT 1 FROM monstre_defense d WHERE d.cible_cle = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'monstre_defense_cible_cle_etat_degat_ou_generique');
END;

-- ====================================================================================================================
-- 9. ÉQUIPEMENT, RESSOURCES, CRAFT, MÉTIERS (familles « equipement », « craft », « docs_typees »)
-- Un catalogue unique `ressource` (tout ce qui a un nom et un prix) + une table de détail par genre ; id = '<id de la page>#<sorte>:<slug>'.
-- ====================================================================================================================

-- Monnaies de l'onglet « Équipement inventaire » (MONNAIE A3:D7 et CONVERTISSEUR A12:D16).
CREATE TABLE monnaie (
  id                  TEXT    NOT NULL PRIMARY KEY,   -- abréviation en minuscules : 'rf', 'ro', 'pp'
  nom                 TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),        -- « Ricken de fer », « Ricken d'or », « Pierre précieuse »
  abreviation         TEXT    NOT NULL UNIQUE,        -- « RF », « RO », « PP »
  valeur_rf           INTEGER NOT NULL CHECK (valeur_rf >= 1),   -- valeur en RF : 1 / 100 / 100 000. Le RF est l'unité du CONVERTISSEUR (valeur 1 par définition)
  convertisseur_brut  TEXT,                           -- ligne du CONVERTISSEUR telle qu'écrite (« 1 RO : 100 RF ») ; NULL pour le RF (aucune ligne)
  origine             TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref          TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Niveaux de difficulté des recettes d'alchimie : Novice < Apprenti < Avancé < Expert < Maître (colonne « Niveau » des potions et
-- table des kits : « Faire les recettes novice / apprentis ou moins / avancées ou moins… »). L'ordre est celui de la table des kits.
CREATE TABLE niveau_alchimie (
  id          TEXT    NOT NULL PRIMARY KEY,           -- 'novice', 'apprenti', 'avance', 'expert', 'maitre'
  nom         TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                -- « Novice », « Apprenti », « Avancé », « Expert », « Maître »
  rang        INTEGER NOT NULL UNIQUE CHECK (rang >= 1),   -- 1 = Novice
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Affinités alchimiques (colonne « Affinité » des listes d'ingrédients et cellules des tables « Recette »). Une affinité composée
-- (« Santé + Chakra ») est UNE affinité : elle a sa propre ligne, dont la clé est l'ensemble de ses composantes, triées
-- (« Barrière + Chakra » des ingrédients et « Chakra + Barrière » d'une recette désignent donc la même ligne).
CREATE TABLE affinite (
  id              TEXT    NOT NULL PRIMARY KEY,       -- composantes normalisées, triées, jointes par '+' : 'sante', 'chakra+sante', 'regeneration-chakra', '4eme-barre', 'espace-temps'
  libelle         TEXT    CHECK (libelle IS NULL OR length(libelle) > 0),   -- première écriture rencontrée (ordre des listes d'ingrédients) : « Santé + Chakra » ; NULL = celui de sa magie (migration 0176) : voir v_affinite
  nb_composantes  INTEGER NOT NULL CHECK (nb_composantes >= 1),
  origine         TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  magie_id        TEXT    REFERENCES magie(id),       -- la magie de même nom, là où l'id de l'affinité est la clé du nom de la magie (migration 0158 : 'feu', 'arcane'…) ; NULL : pas de magie
  CHECK ((libelle IS NULL) = (magie_id IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX affinite_magie ON affinite (magie_id) WHERE magie_id IS NOT NULL;   -- deux affinités n'ont jamais la même magie (migration 0158) ; clé étrangère

-- Familles d'armes = bandeaux de l'onglet « Armes » (12 : ÉPÉES - D10, DAGUES - D6, … ARME DE MONSTRES). Une arme est listée sous UN
-- bandeau ; les armes à deux catégories (Crochet grappin, Étendard de guerre…) apparaissent sous deux bandeaux, avec deux lignes distinctes.
-- Arme de contact ou à distance (décision R127 du propriétaire, migration 0069 : « Arc / arbalète / arme de jet ou Bombe sont bien les 4 types d'armes à
-- distance. ») : `categorie`, dans le vocabulaire de classe_maitrise_arme.categorie ; ce sont les familles que propose une maîtrise « arme à distance
-- au choix » ou « arme contact au choix » d'une classe (décision R119 ; la répartition des points de maîtrise, R32, ne la lit pas).
CREATE TABLE arme_famille (
  id            TEXT    NOT NULL PRIMARY KEY,         -- slug du nom du bandeau : 'epees', 'masse-marteau', 'lance-arme-dhast', 'arme-de-monstres'
  libelle_brut  TEXT    NOT NULL,                     -- bandeau complet tel qu'écrit : « ARME DE JET - D6 [Un matériau permet d'en faire 10 sauf pour la fronde qui elle est unique] »
  nom           TEXT    NOT NULL CHECK (length(nom) > 0),                     -- partie avant « - » : « ARME DE JET »
  de_brut       TEXT,                                 -- dé(s) écrit(s) après « - » : « D10 », « D6/D8/D10 » ; NULL pour ARME DE MONSTRES (renvoi à la catégorie d'arme)
  note_brut     TEXT,                                 -- le reste du bandeau sans ses parenthèses ni crochets : « D6 1-2 Force, D8 3-4 Force, D10 5 Force », « Disponible en l'an 150 » ; NULL sinon
  cout_libelle  TEXT    NOT NULL,                     -- en-tête de la colonne de coût du bandeau : « Coût » (Épées) ou « Coût en plus/moins » ; « … (unité) » : coût d'une pièce de munition ou de bombe
  ordre         INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),   -- rang du bandeau de gauche à droite
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,  -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  maitrisable   INTEGER NOT NULL CHECK (maitrisable IN (0, 1)),   -- 1 = une maîtrise d'arme peut s'y mettre (personnage_maitrise_choix) ; 0 = ARME DE MONSTRES :
                                                    -- des armes exclusives aux monstres, pas de maîtrise (décision R45 du propriétaire, migration 0030)
  categorie     TEXT    CHECK (categorie IS NULL OR (categorie IN ('contact', 'distance') AND maitrisable = 1)),  -- R127 (migration 0069) : 'distance' = ARC, ARBALÈTE, ARME DE JET, BOMBES ; 'contact' = les
                                                    -- 7 autres familles maîtrisables (ÉPÉES, DAGUES, MASSE/MARTEAU, HACHE, LANCE/ARME D'HAST, PUGILAT, BÂTON DE
                                                    -- COMBAT) ; NULL = ARME DE MONSTRES (maitrisable = 0) : la décision ne classe que les familles maîtrisables, et
                                                    -- le bandeau renvoie chaque arme à sa propre catégorie (« Se référer à la catégorie d'arme ») ; le CHECK
                                                    -- garantit « classée ⇒ maîtrisable », l'inverse est tenu par la garde de 0069 et par
                                                    -- client/test/fiche-arme-choisie.test.mjs (pas de CHECK possible par ADD COLUMN)
  nom_lecture   TEXT    CHECK (nom_lecture IS NULL OR length(nom_lecture) > 0)  -- R159 (migration 0077) : nom de lecture, figé ; le `nom` du bandeau à l'import
                                                    -- (les 12 familles), ou à la création sur le site de dev (une famille créée reçoit son nom de création),
                                                    -- jamais modifié ensuite, même quand le site renomme la famille ; client/src/lib/maitrise-arme.mjs le lit
                                                    -- en plus de `nom` pour que les « sauf » et les lignes nommées (« 1 maîtrise Épée », « (sauf épée) » :
                                                    -- R138, R151) désignent toujours la même famille ; jamais NULL ni vide : garde de 0077 et
                                                    -- client/test/db-arme-famille-nom-lecture.test.mjs (pas de NOT NULL sans DEFAULT par ADD COLUMN)
) STRICT;

-- Types d'armes = table BDD!AD2:AF14 de la fiche automatique (13 types) : dé de dégâts et portée par défaut. C'est le « type » que la
-- fiche lit (première ligne de la cellule Catégorie : « Épée / Arme Lourde » -> Épée). Dé du Pugilat : il dépend de la Force
-- (D6 jusqu'à 2, D8 à 3-4, D10 à 5 : bandeau PUGILAT de l'onglet Armes) : `de` est NULL et la règle est dans `de_regle`.
CREATE TABLE arme_type (
  id            TEXT    NOT NULL PRIMARY KEY,         -- slug : 'epee', 'arme-dhast', 'arme-dhast-baton', 'masse-hache', 'baton-de-combat'
  nom           TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),              -- écriture de la fiche : « Épée », « Bâton de Combat », « Arme d'Hast/Baton »
  de            TEXT    CHECK (de IS NULL OR de GLOB 'D[0-9]*'),   -- « D10 » ; NULL pour le Pugilat
  de_regle      TEXT,                                 -- règle du dé quand il n'est pas fixe (Pugilat), recopiée du bandeau
  portee_min    INTEGER NOT NULL CHECK (portee_min >= 0),   -- portée par défaut (« 1-2 » -> 1)
  portee_max    INTEGER NOT NULL CHECK (portee_max >= portee_min),
  portee_brut   TEXT    NOT NULL,                     -- « 1-2 »
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK ((de IS NULL) = (de_regle IS NOT NULL))
) STRICT;

-- ▸ CATALOGUE : RESSOURCES
-- Tout ce qui porte un nom et un prix dans les listes de la source et peut entrer dans une recette ou en sortir : matériaux, gemmes,
-- bois, ingrédients d'alchimie, potions, matériel, produits non monétaires, parchemins, livres, kits, matériaux de construction.
-- Genre 'mentionne' : nom rencontré UNIQUEMENT dans le texte d'une recette (« minerais de fer », « Bas Fourneau ») : la source n'en
-- dit rien d'autre ; la ligne existe pour que « les recettes qui utilisent X » se joigne par clé et non par LIKE.
CREATE TABLE ressource (
  id           TEXT    NOT NULL PRIMARY KEY,          -- '<page>#<sorte>:<slug>', sorte ∈ materiau, gemme, bois, ingredient, potion, produit, materiel, parchemin, livre, kit, materiau-construction, mentionne ;
                                                      -- ingrédients : '<page>#ingredient:<catégorie>:<slug>' (« Gelée orange » existe en Essence ET en Stabilisateur) ; un matériau a l'id de la page Armures (ou Armes pour « Os »)
  genre        TEXT    NOT NULL CHECK (genre IN ('materiau', 'gemme', 'bois', 'ingredient_alchimie', 'potion', 'produit', 'materiel',
                                                'parchemin', 'livre', 'kit_alchimie', 'materiau_construction', 'mentionne')),
  section      TEXT,                                  -- rubrique de la source : 'VEGETAUX', 'MATOS AVENTURES', 'Essence', 'PARCHEMIN'… ; NULL si la liste n'en a pas
  nom          TEXT    NOT NULL CHECK (length(nom) > 0),   -- tel qu'écrit (espaces de bord retirés)
  nom_cle      TEXT    NOT NULL CHECK (length(nom_cle) > 0),   -- normalize(nom) : clé de jointure par nom
  description  TEXT,                                  -- colonne « Description » quand la liste en a une ; NULL sinon
  prix_brut    TEXT,                                  -- « 100 RF / 1 RO », « 2 Ro », « 0,6 Ro » ; NULL si la source n'en donne pas
  prix_rf      INTEGER CHECK (prix_rf IS NULL OR prix_rf >= 0),   -- voir règles communes ; 0,6 Ro = 60
  page_id      TEXT    NOT NULL REFERENCES page(id),  -- page du wiki où la ressource est définie
  ordre        INTEGER CHECK (ordre IS NULL OR ordre >= 1),       -- rang dans sa liste (de haut en bas)
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK (prix_rf IS NULL OR prix_brut IS NOT NULL)
) STRICT;

CREATE UNIQUE INDEX ressource_genre_section_cle ON ressource (genre, COALESCE(section, ''), nom_cle);

CREATE INDEX ressource_page    ON ressource (page_id);

-- Clé parente des clés composées (ressource_id, genre) des neuf extensions (migration 0148) : chaque extension, de genre constant, ne porte que des ressources de son genre.
CREATE UNIQUE INDEX ressource_id_genre ON ressource (id, genre);

-- Matériau d'arme : onglet Armes › MATERIAUX (14 matières ; effet = « Dégâts +N pour l'arme » puis lignes d'effets secondaires). Le prix d'un matériau (d'arme, d'armure
-- ou de bouclier) est celui de sa `ressource` (prix_brut, prix_rf), seul endroit où il s'écrit (migration 0172, R366, R379, R397 : copies retirées).
CREATE TABLE materiau_arme (
  ressource_id      TEXT    NOT NULL PRIMARY KEY,
  effet_brut        TEXT    NOT NULL,                 -- cellule « Effets » entière
  bonus_degats      INTEGER,                          -- N de « Dégâts +N pour l'arme » ; NULL pour « rien de particulier » (Fer)
  cran_solidite     INTEGER,                          -- ±N de « ±N cran de solidité » ; NULL si la ligne est absente
  effet_secondaire  TEXT,                             -- lignes de l'effet autres que le bonus et le cran (« 1d4 de corruption a chaque coup qui touche ») ; NULL si aucune
  ordre             INTEGER NOT NULL CHECK (ordre >= 1),
  origine           TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref        TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  genre         TEXT    NOT NULL DEFAULT 'materiau' CHECK (genre = 'materiau'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

-- Matériau d'armure : « Fiches des matières de la grille » (en-têtes de colonne de l'onglet Armures, 21 matières). Son type est celui de `materiau` et son ordre
-- celui de sa `ressource` (colonnes retirées, migration 0151, E8 ; son prix en RO est ressource.prix_rf / 100 : migration 0172).
CREATE TABLE materiau_armure (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  stats_brut    TEXT    NOT NULL,                     -- « +2AP +4AM »
  ap            INTEGER,                              -- N de « +NAP » ; NULL si « AP » n'est pas écrit (la fiche compte 0)
  am            INTEGER,
  solidite      INTEGER NOT NULL CHECK (solidite >= 0),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  genre         TEXT    NOT NULL DEFAULT 'materiau' CHECK (genre = 'materiau'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

-- Matériau de bouclier : « Fiches des matières pour boucliers » (20 matières : pas de Peau). « Les matériaux n'ont pas les mêmes stats pour les boucliers par rapport aux armures. »
CREATE TABLE materiau_bouclier (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  stats_brut    TEXT    NOT NULL,
  ap            INTEGER,
  am            INTEGER,
  solidite      INTEGER NOT NULL CHECK (solidite >= 0),
  ordre         INTEGER NOT NULL CHECK (ordre >= 1),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'materiau' CHECK (genre = 'materiau'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

-- La fiche d'un matériau sur la page « Composants » (décision R62, migration 0041 : « La table des matériaux de l'onglet Composants devient désormais la
-- seule source de vérité ») : son type, d'après l'armure (« Léger, Intermédiaire, Lourd et autres pour tout ce qui ne rentre pas dans ces catégories » ;
-- inutile pour l'arme). Une ligne par ressource de genre 'materiau' ; le type d'un matériau d'armure est aussi materiau_armure.type, que l'édition suit.
CREATE TABLE materiau (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  type          TEXT    NOT NULL CHECK (type IN ('Léger', 'Intermédiaire', 'Lourd', 'Autres')),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'materiau' CHECK (genre = 'materiau'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

-- « Le type d'un matériau d'armure est Léger, Intermédiaire ou Lourd » (l'ancien CHECK de materiau_armure.type, migration 0151) : garde lue sur materiau.type, qui admet aussi « Autres » ;
-- le matériau est écrit avant sa fiche d'armure.
CREATE TRIGGER materiau_armure_type_ajout BEFORE INSERT ON materiau_armure
WHEN NOT EXISTS (SELECT 1 FROM materiau t WHERE t.ressource_id = NEW.ressource_id AND t.type IN ('Léger', 'Intermédiaire', 'Lourd'))
BEGIN
  SELECT RAISE(ABORT, 'materiau_armure_type_leger_intermediaire_lourd');
END;
CREATE TRIGGER materiau_armure_type_maj BEFORE UPDATE OF ressource_id ON materiau_armure
WHEN NOT EXISTS (SELECT 1 FROM materiau t WHERE t.ressource_id = NEW.ressource_id AND t.type IN ('Léger', 'Intermédiaire', 'Lourd'))
BEGIN
  SELECT RAISE(ABORT, 'materiau_armure_type_leger_intermediaire_lourd');
END;
CREATE TRIGGER materiau_type_armure BEFORE UPDATE OF type ON materiau
WHEN NEW.type NOT IN ('Léger', 'Intermédiaire', 'Lourd') AND EXISTS (SELECT 1 FROM materiau_armure m WHERE m.ressource_id = NEW.ressource_id)
BEGIN
  SELECT RAISE(ABORT, 'materiau_armure_type_leger_intermediaire_lourd');
END;

-- Gemmes précieuses (14, une par magie sauf le Potentiel Illimité : décision R160, « Il n'existe aucune gemme ni aucune piece élémentaire du PI » ;
-- la contrainte gemme_sans_potentiel_illimite le refuse, migration 0078) : onglet Bâton magique (prix de la gemme entière) et onglet Accessoires (prix d'un QUART de gemme,
-- « Chaque accessoire possède des morceaux de gemmes, ce sont des quarts de gemmes »). Qualités : commune (= « normal » / « classique »),
-- raffinée, parfaite (= « Prix (Parfait) » / « parfaite »).
CREATE TABLE gemme (
  ressource_id           TEXT    NOT NULL PRIMARY KEY,
  magie_id               TEXT    NOT NULL UNIQUE REFERENCES magie(id),   -- gemme « liée à une magie »
  prix_commune_brut      TEXT,  prix_commune_rf      INTEGER CHECK (prix_commune_rf IS NULL OR prix_commune_rf >= 0),   -- Bâton magique : gemme entière
  prix_raffinee_brut     TEXT,  prix_raffinee_rf     INTEGER CHECK (prix_raffinee_rf IS NULL OR prix_raffinee_rf >= 0),
  prix_parfaite_brut     TEXT,  prix_parfaite_rf     INTEGER CHECK (prix_parfaite_rf IS NULL OR prix_parfaite_rf >= 0),
  quart_commune_brut     TEXT,  quart_commune_rf     INTEGER CHECK (quart_commune_rf IS NULL OR quart_commune_rf >= 0),   -- Accessoires : quart de gemme
  quart_raffinee_brut    TEXT,  quart_raffinee_rf    INTEGER CHECK (quart_raffinee_rf IS NULL OR quart_raffinee_rf >= 0),
  quart_parfaite_brut    TEXT,  quart_parfaite_rf    INTEGER CHECK (quart_parfaite_rf IS NULL OR quart_parfaite_rf >= 0),
  origine                TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref             TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'gemme' CHECK (genre = 'gemme'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  CONSTRAINT gemme_sans_potentiel_illimite CHECK (magie_id <> 'magies/potentiel-illimite'),   -- R160 : aucune gemme du Potentiel Illimité
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

-- Bois pour bâton magique (14, un par magie) : onglet Bâton magique › MATERIAUX NECESSAIRE PAR MAGIE (Bois : Matière, Description, Prix).
-- Aucun bois du Potentiel Illimité (décision R160, étendue au bois par le propriétaire : « Oui, aucun bois du PI » ; « Même garde-fou que les
-- gemmes : la base refuse un bois du PI et le site de dev ne le propose plus. ») : contrainte bois_sans_potentiel_illimite, migration 0078.
CREATE TABLE bois (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  magie_id      TEXT    NOT NULL UNIQUE REFERENCES magie(id),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'bois' CHECK (genre = 'bois'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  CONSTRAINT bois_sans_potentiel_illimite CHECK (magie_id <> 'magies/potentiel-illimite'),   -- R160 : aucun bois du Potentiel Illimité
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

-- Ingrédients d'alchimie (Google Doc « Alchimie » › Liste d'ingrédient : 5 tables Solvant, Essence, Amplificateur, Catalyseur, Stabilisateur). La catégorie
-- est la rubrique de la ressource (`ressource.section`, en minuscules : solvant, essence, amplificateur, catalyseur, stabilisateur ; colonne retirée, migration 0151, E8).
CREATE TABLE ingredient_alchimie (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  type          TEXT    NOT NULL,                     -- colonne « Type » sans la mention « (majeur) » : « Fruit » ; l'écriture entière (« Fruit (majeur) ») se lit sur v_ingredient_alchimie (migration 0176)
  majeur        INTEGER NOT NULL CHECK (majeur IN (0, 1)),   -- 1 si « (majeur) » : « utiles pour faire les potions ultimes » (sixième emplacement « Amplificateur majeur »)
  affinite_id   TEXT    NOT NULL REFERENCES affinite(id),   -- colonne « Affinité » (« Santé + Chakra ») ; son libellé se lit sur v_ingredient_alchimie (migration 0176)
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'ingredient_alchimie' CHECK (genre = 'ingredient_alchimie'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

CREATE INDEX ingredient_alchimie_aff ON ingredient_alchimie (affinite_id);   -- clé étrangère

-- « Un ingrédient majeur est un amplificateur » (l'ancien CHECK sur la catégorie, migration 0151) : garde lue sur la rubrique de la ressource ; la ressource est écrite avant son ingrédient.
CREATE TRIGGER ingredient_alchimie_majeur_ajout BEFORE INSERT ON ingredient_alchimie
WHEN NEW.majeur = 1 AND NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = NEW.ressource_id AND lower(r.section) = 'amplificateur')
BEGIN
  SELECT RAISE(ABORT, 'ingredient_alchimie_majeur_amplificateur');
END;
CREATE TRIGGER ingredient_alchimie_majeur_maj BEFORE UPDATE OF majeur, ressource_id ON ingredient_alchimie
WHEN NEW.majeur = 1 AND NOT EXISTS (SELECT 1 FROM ressource r WHERE r.id = NEW.ressource_id AND lower(r.section) = 'amplificateur')
BEGIN
  SELECT RAISE(ABORT, 'ingredient_alchimie_majeur_amplificateur');
END;
CREATE TRIGGER ressource_section_majeur BEFORE UPDATE OF section ON ressource
WHEN lower(NEW.section) IS NOT 'amplificateur' AND EXISTS (SELECT 1 FROM ingredient_alchimie i WHERE i.ressource_id = NEW.id AND i.majeur = 1)
BEGIN
  SELECT RAISE(ABORT, 'ingredient_alchimie_majeur_amplificateur');
END;

-- Potions (une ligne par palier : « Petite fiole rouge », « Grande huile givrante »…). Le prix est dans ressource.prix_*.
CREATE TABLE potion (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  famille       TEXT    NOT NULL CHECK (famille IN ('fiole', 'huile', 'philtre', 'remede', 'primitive')),   -- famille de la recette (solvant : Fiole, Huile, Philtre, Remède ; sans solvant : alchimie primitive)
  rang          INTEGER NOT NULL CHECK (rang >= 1),   -- rang du palier dans la page (1 = premier tableau Prix/Niveau/Effet)
  niveau_id     TEXT    NOT NULL REFERENCES niveau_alchimie(id),   -- colonne « Niveau »
  effet         TEXT    NOT NULL,                     -- colonne « Effet », lignes séparées par des retours à la ligne
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'potion' CHECK (genre = 'potion'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

-- État d'altération cité par l'effet d'une potion : « Inflige gel 1 » (huiles) ou « Réduit d'un cran la brûlure » (remèdes).
CREATE TABLE potion_etat (
  ressource_id  TEXT    NOT NULL REFERENCES ressource(id),
  etat_id       TEXT    NOT NULL REFERENCES etat(id),
  action        TEXT    NOT NULL CHECK (action IN ('inflige', 'reduit', 'soigne')),   -- « Inflige … », « Réduit … cran(s) », « Soigne totalement … »
  valeur        INTEGER CHECK (valeur IS NULL OR valeur >= 1),   -- niveau infligé (« gel 1 » -> 1) ou nombre de crans retirés (« deux crans » -> 2) ; NULL pour « Soigne totalement »
  texte         TEXT    NOT NULL,                     -- fragment de l'effet analysé
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (ressource_id, etat_id, action)
) STRICT, WITHOUT ROWID;

CREATE INDEX potion_etat_etat ON potion_etat (etat_id, action);

-- Kits d'alchimie du Doc (table « Kit d'alchimie | Prix | Permet … »). Les kits de l'onglet « Équipement inventaire » (MATOS FABRICATION)
-- ont d'autres noms et d'autres prix : ce sont d'autres ressources (genre 'materiel').
CREATE TABLE kit_alchimie (
  ressource_id  TEXT    NOT NULL PRIMARY KEY,
  niveau_id     TEXT    NOT NULL REFERENCES niveau_alchimie(id),   -- niveau cité par « Permet … » : « Faire les recettes avancées ou moins » -> avance
  permet_brut   TEXT    NOT NULL,
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  genre         TEXT    NOT NULL DEFAULT 'kit_alchimie' CHECK (genre = 'kit_alchimie'),   -- migration 0148 : le genre constant de l'extension (jamais écrit : la valeur par défaut est la seule) ; clé étrangère composée ci-dessous
  FOREIGN KEY (ressource_id, genre) REFERENCES ressource(id, genre)
) STRICT;

-- Types de fioles de verre du Doc (table « Type de fiole en verre | Niveau | Nombre d'ingrédient »).
CREATE TABLE fiole_verre (
  id                    TEXT    NOT NULL PRIMARY KEY, -- 'ressources/alchimie#fiole-verre:petite-fiole'
  nom                   TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),      -- « Petite fiole »
  niveau_brut           TEXT    NOT NULL,             -- « Novice », « Expert, Maître »
  nb_ingredients_brut   TEXT    NOT NULL,             -- « 2 ingrédients », « 5 ou plus ingrédients »
  nb_ingredients_min    INTEGER NOT NULL CHECK (nb_ingredients_min >= 1),   -- premier nombre du texte
  nb_ingredients_ou_plus INTEGER NOT NULL CHECK (nb_ingredients_ou_plus IN (0, 1)),   -- 1 si « ou plus »
  ordre                 INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  origine               TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref            TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Une recette = une façon d'obtenir un ou plusieurs produits.
--   genre 'materiau'      : « Fabrication (Pour obtenir une matière) » de l'onglet Armures (la table de l'onglet Bouclier est identique
--                           mot pour mot : pas de seconde ligne) ;
--   genre 'alchimie'      : table « Recette » d'une page de potions (une ligne de la table = une variante) ; `famille` obligatoire ;
--   genre 'baton_magique' : « 1 Gemme <qualité> + 1 bois [magie] » d'un niveau de bâton (onglet Bâton magique).
CREATE TABLE recette (
  id            TEXT    NOT NULL PRIMARY KEY,         -- alchimie : '<page>#recette:<slug nom>:<variante>' ; matériaux : '…#recette:materiau:<matière>' ; bâtons : '…#recette:<magie>:<niveau>'
  genre         TEXT    NOT NULL CHECK (genre IN ('materiau', 'alchimie', 'baton_magique')),
  famille       TEXT    CHECK (famille IN ('fiole', 'huile', 'philtre', 'remede', 'primitive')),
  nom           TEXT    NOT NULL CHECK (length(nom) > 0),                     -- libellé de la source (titre de page ou de section, matière, « Sang › Niveau 1 »)
  variante      INTEGER CHECK (variante IS NULL OR variante >= 1),   -- alchimie : numéro de la ligne de la table « Recette » (1 s'il n'y en a qu'une) ; NULL pour les autres genres
  page_id       TEXT    NOT NULL REFERENCES page(id),
  texte_brut    TEXT,                                 -- recette telle qu'écrite quand c'est une phrase (« 10 minerais de fer + 1 charbon + Bas Fourneau »)
  produit_brut  TEXT,                                 -- produit tel qu'écrit quand il n'a pas de ligne ressource (« Bâton élémentaire vierge »)
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK ((genre = 'alchimie') = (famille IS NOT NULL))
) STRICT;

CREATE INDEX recette_genre ON recette (genre, famille);

CREATE INDEX recette_page  ON recette (page_id);

-- Le test d'artisanat d'un genre de recette (migration 0151, E8 : il était recopié sur chaque recette du genre ; constant par genre). « Test de Perception + Volonté »
-- pour les bâtons magiques, « jet de FORCE + INTELLIGENCE » pour les matériaux ; l'alchimie n'en a pas (son test est celui du métier : pas de ligne).
CREATE TABLE recette_genre_test (
  genre           TEXT NOT NULL PRIMARY KEY CHECK (genre IN ('materiau', 'alchimie', 'baton_magique')),
  test_brut       TEXT NOT NULL CHECK (length(test_brut) > 0),   -- le test tel qu'écrit dans la source
  test_carac_1_id TEXT NOT NULL REFERENCES caracteristique(id),
  test_carac_2_id TEXT NOT NULL REFERENCES caracteristique(id)
) STRICT;

CREATE INDEX recette_genre_test_carac_1_fk ON recette_genre_test (test_carac_1_id);
CREATE INDEX recette_genre_test_carac_2_fk ON recette_genre_test (test_carac_2_id);

-- Produits d'une recette (une page de potions : tous les paliers Petite … Ultime ; un matériau : lui-même).
CREATE TABLE recette_produit (
  recette_id    TEXT    NOT NULL REFERENCES recette(id) ON DELETE CASCADE,
  ressource_id  TEXT    NOT NULL REFERENCES ressource(id),
  ordre         INTEGER NOT NULL CHECK (ordre >= 1),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (recette_id, ressource_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX recette_produit_ressource ON recette_produit (ressource_id);

-- Éléments d'une recette. `rang` = position (emplacement d'alchimie, ou terme séparé par « + » d'une phrase) ; `option` = alternative
-- (« A ou B » : une ligne par option, comme classe_objet_depart). Deux formes, exclusives :
--   * ressource_id : un élément nommé (« 10 minerais de fer », « Herbe rouge (Ingrédient précis) », « 1 gemme commune ») ;
--   * affinite_id  : exigence d'un emplacement d'alchimie (« Essence : Santé ») : n'importe quel ingrédient de la catégorie et de
--                    l'affinité.
-- Alchimie : « Chaque ingrédient indiqué dans une recette représente deux unités de cet ingrédient » (règle du Doc, non recopiée
-- dans chaque ligne : quantite NULL).
CREATE TABLE recette_ingredient (
  recette_id    TEXT    NOT NULL REFERENCES recette(id) ON DELETE CASCADE,
  rang          INTEGER NOT NULL CHECK (rang >= 1),
  option        INTEGER NOT NULL CHECK (option >= 1),
  texte         TEXT    NOT NULL,                     -- fragment exact de la source
  role          TEXT    CHECK (role IN ('solvant', 'essence', 'amplificateur', 'catalyseur', 'stabilisateur', 'amplificateur_majeur')),
  emplacement   TEXT,                                 -- en-tête de colonne tel qu'écrit (« Amplificateur 1 », « Amplificateur majeur ») ; alchimie seulement
  quantite      INTEGER CHECK (quantite IS NULL OR quantite >= 1),   -- « 10 » de « 10 minerais de fer » ; NULL si aucun nombre n'est écrit (« Bas Fourneau »)
  unite         TEXT    CHECK (unite IN ('L', 'kg')),                -- « 2L acide » -> 2, 'L'
  qualite       TEXT    CHECK (qualite IN ('commune', 'raffinee', 'parfaite')),   -- gemmes des bâtons
  ressource_id  TEXT    REFERENCES ressource(id),
  affinite_id   TEXT    REFERENCES affinite(id),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (recette_id, rang, option),
  CHECK ((ressource_id IS NULL) <> (affinite_id IS NULL)),
  CHECK (affinite_id IS NULL OR role IS NOT NULL OR emplacement IS NOT NULL)
) STRICT, WITHOUT ROWID;

CREATE INDEX recette_ingredient_ressource ON recette_ingredient (ressource_id) WHERE ressource_id IS NOT NULL;

CREATE INDEX recette_ingredient_affinite  ON recette_ingredient (affinite_id, role) WHERE affinite_id IS NOT NULL;

-- Bâtons magiques (onglet Bâton magique › « Bonus passifs » : 14 magies x 3 niveaux). La source ne leur donne pas de nom propre.
-- Aucun bâton du Potentiel Illimité (décision R160 : il « n'a pas d'élement propre », ni gemme ni pièce élémentaire) : contrainte
-- baton_magique_sans_potentiel_illimite, migration 0078.
CREATE TABLE baton_magique (
  id            TEXT    NOT NULL PRIMARY KEY,         -- 'ressources/baton-magique#baton:feu:2'
  magie_id      TEXT    NOT NULL REFERENCES magie(id),
  niveau        INTEGER NOT NULL CHECK (niveau BETWEEN 1 AND 3),
  bonus_brut    TEXT    NOT NULL,                     -- « Dégâts sort +6 », « ampli am = +2 am donné⏎protection = +5 dégâts bloqué »
  recette_id    TEXT    NOT NULL UNIQUE REFERENCES recette(id),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (magie_id, niveau),
  CONSTRAINT baton_magique_sans_potentiel_illimite CHECK (magie_id <> 'magies/potentiel-illimite')   -- R160 : aucun bâton du Potentiel Illimité
) STRICT;

-- Métiers (Google Doc « MÉTIER » : une page par métier, 72). `bonus_brut`, `artisanat_brut`, `equipement_brut`, `avantage_brut` sont les
-- quatre champs de la page, tels qu'écrits (liens [[…]] et échappements Markdown retirés ; depuis la migration 0098, le lien « alchimie primitive »
-- d'Alchimiste et d'Apothicaire y est la balise du mot-clé de sa page, « {{alchimie-primitive|alchimie primitive}} », dans `artisanat_brut` comme
-- dans `artisanat_texte`, et le corps de leur page la rend : lib/corps-metiers.mjs#corpsDeMetier). Artisanat (décision R34) : un texte libre (ce que le
-- métier fabrique, `artisanat_texte`) et deux caractéristiques (`test_carac_1_id`, `test_carac_2_id`) ; la compétence d'artisanat vaut 10 × la
-- première + 10 × la seconde (regle_constante 'metier.artisanat_par_point_caracteristique'). Sur le site de dev, ce sont ces trois colonnes qui se
-- modifient ; `artisanat_brut`, `test_brut` et `peut_fabriquer` en sont recalculés.
CREATE TABLE metier (
  id                 TEXT    NOT NULL PRIMARY KEY REFERENCES page(id),   -- id de la page : 'metiers/forgeron'
  nom                TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),         -- titre de la page : « Éleveur (choix animal) »
  nom_cle            TEXT    NOT NULL UNIQUE CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),         -- normalize(nom)
  description        TEXT    NOT NULL,                -- « Description du métier »
  bonus_brut         TEXT    NOT NULL,                -- « Bonus » : « +3% Arme lourde OU Arme légère »
  artisanat_brut     TEXT    NOT NULL,                -- « Artisanat possible » entier : « Peut faire des armes métalliques [FORCE  + VOLONTÉ] »
  peut_fabriquer     INTEGER NOT NULL CHECK (peut_fabriquer IN (0, 1)),   -- 0 si « Artisanat possible : Rien »
  artisanat_texte    TEXT,                            -- partie avant le crochet : « Peut faire des armes métalliques » ; NULL si « Rien »
  test_brut          TEXT,                            -- contenu du crochet : « FORCE  + VOLONTÉ », « PERCEPTION x2 », « Artisanat SOCIAL + INTELLIGENCE » ; NULL si aucun
  test_carac_1_id    TEXT    REFERENCES caracteristique(id),   -- les deux caractéristiques de la compétence d'artisanat (décision R34) : « CARAC + CARAC »,
  test_carac_2_id    TEXT    REFERENCES caracteristique(id),   -- « Artisanat CARAC + CARAC », et « CARAC x2 » = deux fois la même ; NULL sans crochet
  equipement_brut    TEXT    NOT NULL,                -- « Équipement supplémentaire possible » : « Kit de réparation d'arme, Maillet en fer » ; « Rien ».
                                                      -- Ses objets de départ (décision R35) : metier_objet_depart
  avantage_brut      TEXT,                            -- « Avantage possible » ; NULL si vide (Artisan)
  origine            TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref         TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK ((test_carac_1_id IS NULL) = (test_carac_2_id IS NULL)),
  CHECK (test_carac_1_id IS NULL OR test_brut IS NOT NULL),
  CHECK ((peut_fabriquer = 0) = (artisanat_texte IS NULL))
) STRICT;

-- Bonus d'un métier : le champ « Bonus » découpé sur les virgules suivies d'un signe (« +3% Esquive, +3% Réflexe » -> 2 rangs ;
-- « Diplomatie OU Intimidation » -> 2 options du même rang). `valeur`/`unite` ne sont renseignés que pour la forme
-- « +N% Cible » ou « +N Cible » ; tout autre fragment garde son texte et valeur NULL. (0187, R366 : la cible et sa clé, redites de `competence_id` ou `attribut`, ne sont plus stockées.)
-- Lien de règle (décision R33) : `competence_id` quand la cible est une compétence de la fiche (le bonus s'ajoute à son Acquis, au plus jusqu'au
-- plafond : décision R38), `attribut` pour un attribut de la fiche : 'initiative' (« +N INI »), 'vitesse' (« +1 Vitesse au sol pour le sprint ») et
-- 'vitesse_nage' (« +1 Vitesse nage ») (décision R37) ; « +N% dans une compétence sociale au choix » donne une option par compétence de la
-- caractéristique Social. Un rang à plusieurs options liées est un choix, fait dans la fiche (personnage_metier_bonus).
CREATE TABLE metier_bonus (
  metier_id   TEXT    NOT NULL REFERENCES metier(id),
  rang        INTEGER NOT NULL CHECK (rang >= 1),
  option      INTEGER NOT NULL CHECK (option >= 1),
  texte       TEXT    NOT NULL,                       -- fragment exact
  valeur      INTEGER,                                -- 3 de « +3% Esquive »
  unite       TEXT    CHECK (unite IN ('%')),         -- '%' si le nombre est suivi de « % » ; NULL sinon (« +1 INI »)
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  competence_id TEXT  REFERENCES competence(id),      -- compétence que le bonus augmente (Acquis), décision R33
  attribut    TEXT    CHECK (attribut IN ('initiative', 'vitesse', 'vitesse_nage')),   -- attribut que le bonus augmente (décisions R33, R37)
  PRIMARY KEY (metier_id, rang, option),
  CHECK (competence_id IS NULL OR attribut IS NULL),
  CHECK ((competence_id IS NULL AND attribut IS NULL) OR valeur IS NOT NULL)
) STRICT, WITHOUT ROWID;

CREATE INDEX metier_bonus_competence ON metier_bonus (competence_id) WHERE competence_id IS NOT NULL;

-- Familles de recettes qu'un métier dit pouvoir fabriquer : le champ « Artisanat possible » cite « fioles », « philtres », « remèdes »,
-- « huiles », « alchimie primitive ». Seuls ces cinq mots désignent une famille de recettes de la base ; les autres artisanats
-- (« armes métalliques », « lingots »…) restent dans metier.artisanat_texte.
CREATE TABLE metier_recette_famille (
  metier_id   TEXT    NOT NULL REFERENCES metier(id),
  famille     TEXT    NOT NULL CHECK (famille IN ('fiole', 'huile', 'philtre', 'remede', 'primitive')),
  mot_source  TEXT    NOT NULL,                       -- mot repéré dans le champ : « fioles », « alchimie primitive »
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (metier_id, famille)
) STRICT, WITHOUT ROWID;

CREATE INDEX metier_recette_famille_famille ON metier_recette_famille (famille);

-- Objets de départ d'un métier (décision R35 : l'« Équipement supplémentaire possible » s'ajoute à l'inventaire à la création du personnage) :
-- le champ découpé comme l'inventaire de départ d'une classe (classe_objet_depart, lib/classe-champs.mjs#decouperInventaire) : un rang par objet
-- séparé par « , », une option par « OU » (un choix, fait dans la fiche) ; « Rien » : aucun objet. Le texte reste tel qu'écrit (« Crochet (x3) ») ;
-- objet_depart_id quand il est, sans « (xN) », le nom d'un objet du glossaire des inventaires de départ.
CREATE TABLE metier_objet_depart (
  metier_id        TEXT    NOT NULL REFERENCES metier(id),
  rang             INTEGER NOT NULL CHECK (rang >= 1),
  option           INTEGER NOT NULL CHECK (option >= 1),
  texte            TEXT    NOT NULL CHECK (length(texte) > 0),
  objet_depart_id  TEXT    REFERENCES objet_depart(id),
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (metier_id, rang, option)
) STRICT, WITHOUT ROWID;

CREATE INDEX metier_objet_depart_objet ON metier_objet_depart (objet_depart_id) WHERE objet_depart_id IS NOT NULL;

-- Une ligne par arme listée (161 : 147 + 14 armes de monstres). Les colonnes typées sont extraites des clauses du texte d'effet
-- (séparées par des virgules ou des retours à la ligne) ; une clause qui n'a pas exactement la forme attendue n'est pas interprétée
-- (« +4 dégâts estoc » n'est PAS un bonus de dégâts : il ne vaut que pour l'estoc). Effet à plusieurs modes (« Ouvert = … » / « Fermé = … »,
-- « Une main = … » / « Deux main = … ») : une valeur n'est retenue que si TOUS les modes la donnent (Éventail : NULL, écart consigné).
-- L'effet complet reste dans `effet`.
CREATE TABLE arme (
  id               TEXT    NOT NULL PRIMARY KEY,      -- 'ressources/armes#arme:<famille>:<slug du nom>'
  famille_id       TEXT    NOT NULL REFERENCES arme_famille(id),   -- bandeau sous lequel la ligne est écrite
  type_id          TEXT    NOT NULL REFERENCES arme_type(id),      -- 1re ligne de la cellule Catégorie (« Épée »)
  nom              TEXT    NOT NULL CHECK (length(nom) > 0),                  -- cellule Nom sans la mention de mains : « Flamberge »
  nom_cle          TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  nom_brut         TEXT    NOT NULL,                  -- cellule Nom entière : « Flamberge⏎(deux mains) »
  mains            TEXT    CHECK (mains IN ('une', 'deux', 'une_ou_deux')),   -- « (une main) », « (deux mains) », « (une ou deux mains) » ; NULL si non écrit
  categorie_brut   TEXT    NOT NULL,                  -- cellule Catégorie entière : « Épée⏎Arme Lourde »
  competence_brut  TEXT,                              -- 2e ligne de la Catégorie : « Arme Lourde », « Arme Lourde/Légère », « Arc », « Arc / Arme Légère »
  cout_brut        TEXT,                              -- colonne « Coût » / « Coût en plus/moins » : « 10 Ro » ; NULL pour les armes de monstres
  cout_ro          INTEGER CHECK (cout_ro IS NULL OR cout_ro >= 0),   -- N de « N Ro »
  effet            TEXT,                              -- colonne « Effet » entière ; NULL pour les armes de monstres
  description      TEXT,                              -- colonne « Description »
  de               TEXT    CHECK (de IS NULL OR de GLOB 'D[0-9]*'),   -- dé PROPRE de l'arme (surcharge) : « D8 au lieu du D10 » / « tape dans le D6 » de l'effet ; NULL = celui de son type (arme_type.de, Pugilat : aucun) ; le dé effectif se lit COALESCE(arme.de, arme_type.de), v_arme (migration 0174)
  portee_min       INTEGER CHECK (portee_min IS NULL OR portee_min >= 0),   -- portée ÉCRITE dans l'effet (« 1 - 7 portée », « portée 1-2 », « la portée est de 2-3 ») ; NULL = non écrite : voir v_arme
  portee_max       INTEGER,
  bonus_degats     INTEGER,                           -- clause « +N dégâts » / « -N dégâts » ; NULL si absente (la fiche compte 0)
  ignore_ap        INTEGER CHECK (ignore_ap IS NULL OR ignore_ap >= 0),     -- clause « ignore N AP » (« ignore N PA » dans la source) ; NULL si absente ou conditionnelle
  recharge         TEXT    CHECK (recharge IN ('longue', 'tres_longue')),
  solidite_fixee   INTEGER,                           -- « 1 seul cran / point de solidité » -> 1 (les armes ont 2 crans de base, règle générale de l'onglet)
  solidite_delta   INTEGER,                           -- « -1 cran de solidité » / « +1 cran de solidité »
  provenance_mot   TEXT    CHECK (provenance_mot IN ('Origine', 'Facture')),    -- « Origine Majin » / « Facture Fenrir »
  provenance       TEXT,                              -- « Majin », « Temple du Sang », « inconnue »
  depart_possible  INTEGER NOT NULL CHECK (depart_possible IN (0, 1)),   -- 1 : nom sur fond bleu dans la source (« Les armes en bleu sont les armes possible en arme de départ »)
  ordre            INTEGER NOT NULL CHECK (ordre >= 1),   -- rang dans le bandeau
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  de_monstre       INTEGER NOT NULL DEFAULT 0 CHECK (de_monstre IN (0, 1)),   -- 1 : arme de monstre, rangée dans sa famille comme les autres, avec la mention (décision R517, migration 0201)
  UNIQUE (famille_id, nom_cle),
  CHECK ((portee_min IS NULL) = (portee_max IS NULL)),
  CHECK (portee_max IS NULL OR portee_max >= portee_min),
  CHECK ((provenance_mot IS NULL) = (provenance IS NULL))
) STRICT;

CREATE INDEX arme_type_bonus ON arme (type_id, bonus_degats);

CREATE INDEX arme_famille_ordre ON arme (famille_id, ordre);

-- Types de dégâts de l'arme : première clause « Dégâts taille/estoc » (ou « dégâts de frappe » des bombes) -> 1 ligne par type.
-- Les armes dont la clause n'a pas la forme attendue ou dont les modes divergent (Éventail : taille ouvert, estoc fermé) n'ont pas de ligne.
CREATE TABLE arme_degats (
  arme_id       TEXT    NOT NULL REFERENCES arme(id),
  type_degats   TEXT    NOT NULL CHECK (type_degats IN ('taille', 'estoc', 'frappe')),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (arme_id, type_degats)
) STRICT, WITHOUT ROWID;

CREATE INDEX arme_degats_type ON arme_degats (type_degats);

-- Minimums de caractéristique cités par l'effet : « 4 de Force minimum », « 3 de Force et Agilité minimum », « 5 d'Agilité obligatoire ».
-- Pas de ligne = aucun minimum écrit (la fiche compte 1). Pour 5 armes la fiche lit 1 en Agilité alors que le texte dit 2 à 5 :
-- la valeur du texte est conservée, l'écart est dans ecart_source.
CREATE TABLE arme_prerequis (
  arme_id             TEXT    NOT NULL REFERENCES arme(id),
  caracteristique_id  TEXT    NOT NULL REFERENCES caracteristique(id),
  minimum             INTEGER NOT NULL CHECK (minimum >= 1),
  exigence            TEXT    CHECK (exigence IN ('minimum', 'obligatoire', 'nécessaire')),   -- mot écrit après la caractéristique ; NULL si aucun
  texte               TEXT    NOT NULL,               -- clause exacte
  origine             TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref          TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (arme_id, caracteristique_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX arme_prerequis_carac ON arme_prerequis (caracteristique_id, minimum);

-- Armes élémentaires (décision R401, migration 0165 : onglet « Pièces élémentaires », colonnes Q Magie, V Nom, AB Arme de base, AF Effet) : 42 armes, 3 par magie
-- (les 14 magies sauf le Potentiel Illimité, décision R160 : contrainte arme_elementaire_sans_potentiel_illimite, migration 0078), chacune issue d'UNE arme de
-- base du catalogue (arme_id) : « Il est nécessaire de posséder la bonne arme de base pour avoir sa version élémentaire » (contrôle de la fiche, pas de la
-- base : l'inventaire est du texte libre). Remplace R167 côté armes (les armures restent sous R99, R165, R166 : armure_elementaire). Dégâts = dé de l'arme de
-- base (arme.de) + bonus_degats + l'effet de la ligne d'amélioration (amelioration_equipement, cible 'arme') ; portée = celle du tableau (portee_min,
-- portee_max) si elle y est écrite, sinon celle de l'arme de base ; solidité = piece_elementaire.solidite_base de regle_constante (4 crans) + bonus_cran
-- de la ligne d'amélioration. Types de dégâts physiques : ceux du tableau (arme_elementaire_degats), puis celui de la magie. Compétence : arme_elementaire_type_competence,
-- selon le type de l'arme de base (arme.type_id). Nom, magie, arme de base, mention « (deux mains) » et effet : tels que dans le tableau.
CREATE TABLE arme_elementaire (
  id               TEXT    NOT NULL PRIMARY KEY,      -- 'ressources/pieces-elementaires#arme-elementaire:<arme de base>:<magie>'
  arme_id          TEXT    NOT NULL REFERENCES arme(id),   -- l'arme de base (colonne « Arme de base ») : la seule qui se transforme en celle-ci
  magie_id         TEXT    NOT NULL REFERENCES magie(id),   -- colonne « Magie » (SANG, ARCANE, … OMBRE)
  nom              TEXT    NOT NULL CHECK (length(nom) > 0),   -- « Pugilat de grenat », sans la mention « (deux mains) »
  deux_mains       INTEGER NOT NULL CHECK (deux_mains IN (0, 1)),   -- 1 : le nom du tableau porte « (deux mains) » ; 0 sinon (aucune mention)
  bonus_degats     INTEGER NOT NULL,                  -- N de « +N dégâts » de l'effet : remplace le « +8 » de R167
  portee_min       INTEGER CHECK (portee_min IS NULL OR portee_min >= 0),   -- portée ÉCRITE dans l'effet (« 2 - 13 portée », « portée 1-2 ») ; NULL = celle de l'arme de base
  portee_max       INTEGER,
  effet_brut       TEXT    NOT NULL CHECK (length(effet_brut) > 0),   -- 1re ligne de la case Effet telle qu'écrite : « Dégâts frappe, +13 dégâts, … »
  capacite_nom     TEXT    CHECK (capacite_nom IS NULL OR length(capacite_nom) > 0),   -- 2e ligne : « Exanguination » de « Exanguination (passif) : … »
  capacite_mode    TEXT    CHECK (capacite_mode IN ('actif', 'passif', 'action')),   -- le mot entre parenthèses, en minuscules
  capacite_texte   TEXT    CHECK (capacite_texte IS NULL OR length(capacite_texte) > 0),   -- ce qui suit « : »
  ordre            INTEGER NOT NULL CHECK (ordre >= 1),   -- rang dans le tableau
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (magie_id, arme_id),
  CHECK ((portee_min IS NULL) = (portee_max IS NULL)),
  CHECK (portee_max IS NULL OR portee_max >= portee_min),
  CHECK ((capacite_nom IS NULL) = (capacite_texte IS NULL)),
  CONSTRAINT arme_elementaire_sans_potentiel_illimite CHECK (magie_id <> 'magies/potentiel-illimite')   -- R160 : aucune arme élémentaire du Potentiel Illimité
) STRICT;

-- Type(s) de dégâts physiques d'une arme élémentaire, ceux que le tableau écrit (« Dégâts frappe », « taille/estoc » : une ligne par type) ; celui de sa magie
-- s'y ajoute (arme_elementaire.magie_id, qui n'est pas ici). Le porteur n'en choisit plus (R401 : les bombes perdent le choix).
CREATE TABLE arme_elementaire_degats (
  arme_elementaire_id TEXT    NOT NULL REFERENCES arme_elementaire(id),
  type_degats         TEXT    NOT NULL CHECK (type_degats IN ('taille', 'estoc', 'frappe')),   -- comme arme_degats.type_degats
  PRIMARY KEY (arme_elementaire_id, type_degats)
) STRICT, WITHOUT ROWID;

-- Compétence d'une arme élémentaire, au choix du porteur parmi celles du TYPE de son arme de base (arme.type_id ; R401 : « la métamorphose s'adapte au
-- porteur », R167, migration 0081 : « Mêlée / arme de jets / bombes => Légère / Lourde, Arc => Arc / Légère, Arbalète => Arbalète »). Une ligne par compétence
-- possible ; depuis 0165, la clé est arme_type(id) (et non plus un type élémentaire, retiré).
CREATE TABLE arme_elementaire_type_competence (
  type_id        TEXT    NOT NULL REFERENCES arme_type(id),
  competence_id  TEXT    NOT NULL REFERENCES competence(id) CHECK (competence_id IN ('arme-legere', 'arme-lourde', 'arc', 'arbalete')),
  PRIMARY KEY (type_id, competence_id)
) STRICT, WITHOUT ROWID;

-- Emplacements d'armure = onglet Armures › FABRICATION (« Armure | Coût ») : Armure Complète, Casque, Torse, Bras Gauche, Bras Droit,
-- Jambe Gauche, Jambe Droit (coquille de la source), Bouclier. La source ne donne pas d'AP/AM par emplacement : une armure a UNE valeur
-- (la fiche la recopie sur les six pièces) ; seul le coût de fabrication varie par pièce.
CREATE TABLE armure_emplacement (
  id          TEXT    NOT NULL PRIMARY KEY,           -- 'armure-complete', 'casque', 'torse', 'bras-gauche', 'bras-droit', 'jambe-gauche', 'jambe-droit', 'bouclier'
  nom         TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                -- tel qu'écrit : « Jambe Droit »
  cout_brut   TEXT    NOT NULL,                       -- « 150 RF / 1,5 RO », « 250 RF / Classe »
  cout_rf     INTEGER CHECK (cout_rf IS NULL OR cout_rf >= 0),   -- NULL pour « 250 RF / Classe » (dépend de la classe)
  ordre       INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Armures : 231 combinaisons de deux matières (grille matière x matière de l'onglet Armures) + 11 armures particulières
-- (vêtements, cottes de mailles, armure montagne, armures de familiers).
-- Décision R207 (1), E6 (migration 0105) : le type, l'AP, l'AM et le prix d'une combinaison se calculent d'après ses deux matériaux : type = le plus
-- lourd (materiau_armure.type) ; ap, am = la somme de ceux des deux matériaux (R75) ; prix = « Armure Complète » (armure_emplacement 'armure-complete')
-- + regle_constante 'armure.unites_par_materiau' (6) x le prix de chaque matériau (ressource, R62 ; R93). Une armure particulière garde ses
-- valeurs écrites (R80). Registres : data/migrations/0105-r207-armures-boucliers-et-fabrication.json (AP, AM), 0108-r207-prix-des-armures.json (prix).
CREATE TABLE armure (
  id               TEXT    NOT NULL PRIMARY KEY,      -- 'ressources/armures#armure:peau-peau', '…#armure:cuir-peau', '…#armure:tenue-du-flagelleur'
  sorte            TEXT    NOT NULL CHECK (sorte IN ('combinaison', 'particuliere')),
  nom              TEXT    NOT NULL CHECK (length(nom) > 0),                  -- « Armure Cuir/Peau », « Cotte de maille (Fer) »
  nom_cle          TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  materiau_ligne_id    TEXT REFERENCES materiau_armure(ressource_id), -- combinaison : matière en tête de ligne de la grille (migration 0148 : une matière d'armure, plus une ressource quelconque)
  materiau_colonne_id  TEXT REFERENCES materiau_armure(ressource_id), -- combinaison : matière en tête de colonne
  type             TEXT    NOT NULL CHECK (type IN ('Vêtement', 'Léger', 'Intermédiaire', 'Lourd', 'Familier')),
  prix             REAL    CHECK (prix IS NULL OR prix >= 0),   -- « Prix : 2 050 » -> 2050.0 ; « ???? » -> NULL ; en RO (R79, R207 (2))
  prix_brut        TEXT,
  stats_brut       TEXT    NOT NULL,                  -- « +10AP +14AM », « Aucune »
  ap               INTEGER,                           -- N de « +NAP » ; NULL si AP n'est pas écrit (« Aucune » aussi) : la fiche compte 0
  am               INTEGER,
  solidite         INTEGER NOT NULL CHECK (solidite >= 0),
  solidite_uni     INTEGER CHECK (solidite_uni IN (1)),   -- 1 pour « Solidité uni : N » (« Si un cran de solidité est perdu, c'est TOUTE l'armure qui est abîmée ») ; NULL pour « Solidité : N »
  resistance_brut  TEXT,                              -- « x2 Frappe », « Taille » ; NULL pour les armures particulières
  faiblesse_brut   TEXT,
  effet            TEXT,                              -- « Effet : … » des armures particulières (« Aucun », « Rien » conservés)
  ordre            INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK ((sorte = 'combinaison') = (materiau_ligne_id IS NOT NULL)),
  CHECK ((sorte = 'combinaison') = (materiau_colonne_id IS NOT NULL))
) STRICT;

CREATE INDEX armure_materiaux   ON armure (materiau_ligne_id, materiau_colonne_id) WHERE materiau_ligne_id IS NOT NULL;

-- Résistances et faiblesses d'une armure : « Résistance : x2 Frappe », « Faiblesse : Estoc/Frappe » -> une ligne par type de dégâts.
-- Le sens de « x2 » n'est pas défini par la source : le multiplicateur est conservé tel quel.
CREATE TABLE armure_degats (
  armure_id       TEXT    NOT NULL REFERENCES armure(id),
  sens            TEXT    NOT NULL CHECK (sens IN ('resistance', 'vulnerabilite')),   -- même vocabulaire que magie_resistance
  sens_brut       TEXT    NOT NULL,                       -- « Résistance » / « Faiblesse » tel qu'écrit dans la fiche d'armure
  type_degats     TEXT    NOT NULL CHECK (type_degats IN ('taille', 'estoc', 'frappe')),
  multiplicateur  INTEGER CHECK (multiplicateur IS NULL OR multiplicateur >= 2),   -- 2 de « x2 » ; NULL si non écrit
  origine         TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref      TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (armure_id, sens, type_degats)
) STRICT, WITHOUT ROWID;

CREATE INDEX armure_degats_type ON armure_degats (sens, type_degats);

-- Armures élémentaires (onglet Pièces élémentaires : 4 catégories x 14 éléments = 56) : vêtement, armure légère, intermédiaire, lourde.
-- Les 14 éléments sont les magies sauf le Potentiel Illimité (décision R160 : aucune pièce élémentaire du PI) : contrainte
-- armure_elementaire_sans_potentiel_illimite, migration 0078.
CREATE TABLE armure_elementaire (
  id            TEXT    NOT NULL PRIMARY KEY,         -- 'ressources/pieces-elementaires#armure-elementaire:leger:sang'
  categorie     TEXT    NOT NULL CHECK (categorie IN ('Vêtement', 'Léger', 'Intermédiaire', 'Lourd')),
  magie_id      TEXT    NOT NULL REFERENCES magie(id),
  colonne_brut  TEXT    NOT NULL,
  nom           TEXT    NOT NULL CHECK (length(nom) > 0),                     -- « Garde coeur », « Tissu du saigneur »
  ap            INTEGER CHECK (ap IS NULL OR ap >= 0),   -- « 7.0 » -> 7
  am            INTEGER CHECK (am IS NULL OR am >= 0),
  effets_brut   TEXT    NOT NULL,                     -- cellule « Effet(s) » entière (lignes « - … »)
  ordre         INTEGER NOT NULL CHECK (ordre >= 1),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (categorie, magie_id),
  CONSTRAINT armure_elementaire_sans_potentiel_illimite CHECK (magie_id <> 'magies/potentiel-illimite')   -- R160 : aucune armure élémentaire du Potentiel Illimité
) STRICT;

CREATE INDEX armure_elementaire_magie ON armure_elementaire (magie_id);

CREATE TABLE armure_elementaire_effet (
  armure_elementaire_id  TEXT    NOT NULL REFERENCES armure_elementaire(id),
  rang                  INTEGER NOT NULL CHECK (rang >= 1),
  texte                  TEXT    NOT NULL,            -- une ligne « - … » sans le tiret
  origine                TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref             TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (armure_elementaire_id, rang)
) STRICT, WITHOUT ROWID;

-- Classes de boucliers (onglet Bouclier › « Classes de boucliers » : Bocle, Targe, Bouclier Rond, Écu, Pavoi).
CREATE TABLE bouclier_classe (
  id            TEXT    NOT NULL PRIMARY KEY,         -- 'bocle', 'targe', 'bouclier-rond', 'ecu', 'pavoi'
  nom           TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),
  classe        INTEGER NOT NULL UNIQUE CHECK (classe BETWEEN 1 AND 5),   -- « Catégorie : Classe 4 » : un bouclier de classe 4 demande 4 matériaux
  prix          REAL    NOT NULL CHECK (prix >= 0),   -- « Prix : 2,5 » (unité non écrite ; « Coût (RO) : 2,5 / Classe » dans FABRICATION)
  prix_brut     TEXT    NOT NULL,
  categorie_brut TEXT   NOT NULL,
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Poids de boucliers (onglet Bouclier, liste « Léger / Moyen / Lourd / Très lourd » sous la mention « A refaire » : « il est necessaire d'avoir le score de Force ou plus »).
CREATE TABLE bouclier_poids (
  id            TEXT    NOT NULL PRIMARY KEY,         -- 'leger', 'moyen', 'lourd', 'tres-lourd'
  nom           TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),
  force_min     INTEGER NOT NULL CHECK (force_min >= 1),
  force_brut    TEXT    NOT NULL,                     -- « 1 de Force minimum »
  ordre         INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Boucliers préfabriqués (100 : 5 classes x 20 matériaux). Le poids de chacun est la couleur de fond de sa case dans l'onglet (vert Léger, jaune Moyen,
-- orange Lourd, rouge Très lourd : décision R92, migration 0054) ; la liste des poids elle-même n'est pas reliée aux classes : aucun lien n'est déduit.
-- Décision R207 (1), E6 (migration 0105) : ap, am = classe x AP ou AM du matériau (materiau_bouclier) ; prix = classe x prix du matériau (ressource, R62)
-- + le prix de sa forme (bouclier_classe.prix, RO par classe : « Coût (RO) : 2,5 / Classe » ; R49, R79). « 250 RF / Classe » d'armure_emplacement
-- 'bouclier' n'en est qu'une autre écriture.
CREATE TABLE bouclier (
  id            TEXT    NOT NULL PRIMARY KEY,         -- 'ressources/bouclier#bouclier:ecu:fer-noir'
  classe_id     TEXT    NOT NULL REFERENCES bouclier_classe(id),
  materiau_id   TEXT    NOT NULL REFERENCES materiau_bouclier(ressource_id),   -- migration 0148 : une matière de bouclier, plus une ressource quelconque
  nom           TEXT    NOT NULL CHECK (length(nom) > 0),                     -- « Bocle Corne » (sic : la matière s'écrit Corne/Os ailleurs)
  prix          REAL    CHECK (prix IS NULL OR prix >= 0),   -- en RO (R79) ; « Prix : » vide du Bouclier Rond Argent : le prix calculé (R207, migration 0105)
  prix_brut     TEXT,
  defense_brut  TEXT    NOT NULL,                     -- « +20AP +25AM »
  ap            INTEGER,
  am            INTEGER,
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  poids_id      TEXT    REFERENCES bouclier_poids(id),   -- la couleur de fond de la case du bouclier dans l'onglet (décision R92) ; NULL = pas de couleur dans la source
  UNIQUE (classe_id, materiau_id)
) STRICT;

CREATE INDEX bouclier_materiau ON bouclier (materiau_id);

CREATE INDEX bouclier_par_poids ON bouclier (poids_id);

-- Les quatre tableaux d'améliorations (migration 0155, constat E1 de la relecture du 2026-12-14) : la cible d'un niveau d'amélioration et la page qui porte son
-- tableau (constante par cible : les niveaux de la cible 'arme' sont tous sur ressources/armes). `amelioration_equipement.cible` vise cette table ; la page
-- d'un niveau se lit ici, plus sur chaque ligne. `ordre` : celui des tableaux (arme, armure, bouclier, armure élémentaire). Les totaux de chaque tableau ne
-- s'écrivent plus (décision R380) : la vue v_amelioration_total les calcule.
CREATE TABLE amelioration_cible (
  id       TEXT    NOT NULL PRIMARY KEY,   -- 'arme', 'armure', 'bouclier', 'armure_elementaire'
  page_id  TEXT    NOT NULL REFERENCES page(id),
  ordre    INTEGER NOT NULL UNIQUE CHECK (ordre >= 1)
) STRICT;

-- Améliorations (+1 à +10) : armes (Armes et Pièces élémentaires), armures (Armures), boucliers (Bouclier), armures élémentaires (Pièces élémentaires).
-- Les coûts sont écrits « 20 RO », « 1 Matériel + 50 RO », « 100 + 1 Matériau », « 100.0 », « 2 gemmes communes », « 1 pièce élémentaire »,
-- les effets « +2 dégâts », « +10 dégâts, +1 cran de solidité », « +4 AP/AM », « +2 AP, +1 cran de solidité ».
-- Armes : UN tableau pour l'arme du catalogue et l'arme élémentaire (décision R167, migration 0081 : « il faudrai mélanger les deux tableaux
-- d'amélioration (dans la DB uniquement) pour avoir "Niveau|Coût matériel|Coût élémentaire| effet" ») : une ligne par niveau, de cible 'arme', qui
-- garde l'id de la ligne de l'onglet Armes ; son coût matériel (cout_brut, cout_ro, cout_materiaux : Armes › O35:T53), son coût élémentaire
-- (cout_elementaire_brut, cout_gemmes, cout_gemmes_qualite, cout_pieces_elementaires : Pièces élémentaires › A60:F78, les deux plages dans
-- source_ref) et son effet, le même dans les deux tableaux niveau par niveau (dégâts, crans ; épinglé par client/test/db-armes-elementaires.test.mjs).
-- R167 : le coût est cumulatif (du 0 au +N, les lignes 1 à N), l'effet est celui de la ligne ; les gemmes sont celles de la magie de l'arme
-- élémentaire (gemme.magie_id). Les dix lignes 'arme_elementaire' (ids '…/pieces-elementaires#amelioration:arme-elementaire:N') sont fondues ici.
CREATE TABLE amelioration_equipement (
  id                     TEXT    NOT NULL PRIMARY KEY,   -- '<page>#amelioration:<cible>:<niveau>'
  cible                  TEXT    NOT NULL REFERENCES amelioration_cible(id),
  niveau                 INTEGER NOT NULL CHECK (niveau BETWEEN 1 AND 10),
  cout_brut              TEXT    NOT NULL,               -- le coût écrit ; d'une arme : le coût matériel (« 1 Matériel + 50 RO »)
  cout_ro                INTEGER CHECK (cout_ro IS NULL OR cout_ro >= 0),    -- montant en RO écrit dans le coût ; NULL si le coût n'en contient pas
  cout_materiaux         INTEGER CHECK (cout_materiaux IS NULL OR cout_materiaux >= 1),   -- nombre de « Matériel(s) » / « Matériau(x) »
  -- gemmes et pièce élémentaire : du coût élémentaire (cout_elementaire_brut) pour une arme, du coût (cout_brut) pour une armure élémentaire
  cout_gemmes            INTEGER CHECK (cout_gemmes IS NULL OR cout_gemmes >= 1),
  cout_gemmes_qualite    TEXT    CHECK (cout_gemmes_qualite IN ('commune', 'raffinee', 'parfaite')),
  cout_pieces_elementaires INTEGER CHECK (cout_pieces_elementaires IS NULL OR cout_pieces_elementaires >= 1),
  effet_brut             TEXT    NOT NULL,
  bonus_degats           INTEGER,
  bonus_ap               INTEGER,
  bonus_am               INTEGER,
  bonus_cran             INTEGER,                        -- crans de solidité gagnés (« +2 cran de solidité » -> 2)
  origine                TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref             TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  cout_elementaire_brut  TEXT    CHECK (cout_elementaire_brut IS NULL OR length(cout_elementaire_brut) > 0),   -- d'une arme (et d'elle seule) : le coût
                                                         -- élémentaire tel qu'écrit dans l'onglet Pièces élémentaires (« 2 gemmes communes », « 1 pièce élémentaire »)
  UNIQUE (cible, niveau),
  CHECK ((cout_gemmes IS NULL) = (cout_gemmes_qualite IS NULL)),
  CHECK ((cible = 'arme') = (cout_elementaire_brut IS NOT NULL))
) STRICT;

-- Étape 1 de la création (1d4) : emplacement de l'accessoire.
CREATE TABLE accessoire_emplacement (
  id          TEXT    NOT NULL PRIMARY KEY,           -- 'tete', 'collier', 'anneau', 'bracelet'
  nom         TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                -- « Tête », « Collier », « Anneau », « Bracelet »
  jet         INTEGER NOT NULL UNIQUE CHECK (jet BETWEEN 1 AND 4),   -- résultat du 1d4
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Étape 2 (1d100) : propriété de l'accessoire. 8 plages : 1-5 Caractéristique, 6-20 Compétence, 21-35 Attributs, 36-50 Attaque,
-- 51-66 Défense, 67-80 Jet de dé, 81-95 Autre, 96-100 Malédiction.
CREATE TABLE accessoire_propriete (
  id          TEXT    NOT NULL PRIMARY KEY,           -- 'caracteristique', 'competence', 'attributs', 'attaque', 'defense', 'jet-de-de', 'autre', 'malediction'
  nom         TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),                -- « Caractéristique », « Jet de dé »
  jet_min     INTEGER NOT NULL CHECK (jet_min BETWEEN 1 AND 100),
  jet_max     INTEGER NOT NULL CHECK (jet_max BETWEEN jet_min AND 100),
  ordre       INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
) STRICT;

-- Étape 3 : effets possibles, par propriété (« SI CARACTERISTIQUE / COMPETENCE / ATTRIBUTS / ATTAQUE / DÉFENSE / JET DE DÉS / AUTRE »).
-- Caractéristique : 6 lignes (1d6). Compétence : 6 caractéristiques x 4 niveaux (1d6 puis 1d20 « bonus d'acquis » 1-5 %, 6-10 %…).
-- Autres : 20 lignes (1d20), dont la ligne « MALÉDICTION » (jet 10) et quelques lignes vides.
-- Ce que l'effet change (la caractéristique tirée d'une propriété Caractéristique ou Compétence, la valeur et la cible d'un attribut « +N Santé ») est dans
-- accessoire_effet_cible (colonnes caracteristique_id, bonus_cible et bonus_valeur retirées, migration 0151, E4).
CREATE TABLE accessoire_effet (
  id                   TEXT    NOT NULL PRIMARY KEY,  -- 'ressources/accessoires#effet:attributs:5', '…#effet:caracteristique:force', '…#effet:competence:force:2'
  propriete_id         TEXT    NOT NULL REFERENCES accessoire_propriete(id),
  jet                  INTEGER NOT NULL CHECK (jet >= 1),   -- résultat du dé de la table (1d6 ou 1d20)
  libelle              TEXT,                          -- cellule « Effet » : « +25 Santé », « Force », « Compétence F » ; NULL si la ligne est vide dans la source
  niveau               INTEGER CHECK (niveau IS NULL OR niveau BETWEEN 1 AND 5),   -- « Niveau 4 » -> 4 ; NULL si « Niveau ? » ou vide
  niveau_brut          TEXT,
  bonus_min            INTEGER,                       -- compétence : « 6% -10% » -> 6
  bonus_max            INTEGER,                       -- compétence : -> 10
  gemmes_brut          TEXT,                          -- « Grenat + Malachite », « Onix + Grenat/Malachite » ; NULL si vide
  prix_brut            TEXT,                          -- « 189 Ro », « A calculer », « ? »
  prix_ro              INTEGER CHECK (prix_ro IS NULL OR prix_ro >= 0),   -- N de « N Ro » ; NULL pour « A calculer » / « ? »
  malediction          INTEGER NOT NULL CHECK (malediction IN (0, 1)),   -- 1 pour la ligne « MALÉDICTION »
  ordre                INTEGER NOT NULL CHECK (ordre >= 1),
  origine              TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref           TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  usage                TEXT    CHECK (usage IS NULL OR usage IN ('action', 'limite')),   -- rappel sous les dons de la fiche (décision R54, migration 0037) :
                                                      -- 'action' = effet écrit « (Action) … » ; 'limite' = usage compté (« 1 fois par combat », « l'objet se brise »…)
  CHECK ((bonus_min IS NULL) = (bonus_max IS NULL)),
  -- identifiant : l'entier final est une valeur ÉCRITE dans la source, pas un rang (insérer une ligne ne le décale pas) : résultat du dé (colonne « Jet »),
  -- « Niveau N » pour une compétence, caractéristique pour la propriété Caractéristique
  CHECK (substr(id, instr(id, '#effet:') + 7, length(propriete_id) + 1) = propriete_id || ':'),
  CHECK (CASE propriete_id WHEN 'caracteristique' THEN 1
                           WHEN 'competence' THEN niveau IS NOT NULL AND id LIKE '%:' || niveau
                           ELSE id LIKE '%:' || jet END)
) STRICT;

CREATE INDEX accessoire_effet_propriete ON accessoire_effet (propriete_id, jet);

-- Gemmes d'un effet d'accessoire (« Grenat + Malachite » : 2 rangs ; « Grenat/Malachite » ou « Turquoise ou + Perle ou … » : options d'un même rang).
-- `nom_source` = écriture de la source ; les coquilles (Gyspe, Emmeraude, Diament rose, Onyx) sont rapprochées du nom de gemme
-- (liste fermée du chargeur, chaque rapprochement est dans ecart_source).
CREATE TABLE accessoire_effet_gemme (
  effet_id     TEXT    NOT NULL REFERENCES accessoire_effet(id),
  rang         INTEGER NOT NULL CHECK (rang >= 1),
  option       INTEGER NOT NULL CHECK (option >= 1),
  gemme_id     TEXT    NOT NULL REFERENCES gemme(ressource_id),   -- migration 0148 : une gemme, plus une ressource quelconque
  nom_source   TEXT    NOT NULL,
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (effet_id, rang, option)
) STRICT, WITHOUT ROWID;

CREATE INDEX accessoire_effet_gemme_gemme ON accessoire_effet_gemme (gemme_id);

-- Ce que l'effet d'un accessoire change sur la fiche de personnage (demande du propriétaire, migration 0037 ; « une table adaptée, à l'instar des armes » :
-- comme arme_degats, tirée de l'effet écrit par client/src/lib/accessoire-champs.mjs, que test/accessoire-champs.test.mjs rejoue sur toute la base).
-- Une ligne par valeur que l'effet écrit sans ambiguïté ; un effet qui ne change aucune valeur de la fiche n'a pas de ligne. Décision R54 :
-- Caractéristique = +1 à cette caractéristique (plafonné à 4 et aux bornes de la race) ; Compétence = la valeur tirée (personnage_accessoire.valeur) en
-- Acquis d'UNE compétence de cette caractéristique, choisie dans la fiche ; « Dégâts magie » : les sorts d'attaque. Malédiction : la valeur change de signe.
--   cible       : caracteristique, competence (cible_id = la caractéristique), sante, chakra, barriere, initiative, vitesse, barre4_max (sang ou âme),
--                 armure_ap, armure_am (de base), degats_physiques (toutes les armes), degats_magie (sorts d'attaque), degats_famille (une famille d'armes
--                 choisie), portee_distance, portee_sorts, maitrise_arme (points, sur une famille choisie : R151, migration 0076), mode_hyper_tours,
--                 resistance (cible_id = une magie ou une altération d'état : un cran),
--                 cran_des_sorts (le dé des sorts d'un cran), de_maximum (un dé de dégâts au maximum), des_soins (un dé de plus aux soins) : décision R102, migration 0061
--   valeur      : NULL = la valeur tirée de l'accessoire (compétence)
--   choix       : 1 = la cible exacte se choisit dans la fiche (personnage_accessoire.competence_id ; .arme_famille_id pour degats_famille et, depuis la
--                 migration 0076, maitrise_arme : « Un point de maîtrise d'arme », dont la famille se choisit, R151)
CREATE TABLE accessoire_effet_cible (
  effet_id     TEXT    NOT NULL REFERENCES accessoire_effet(id),
  rang         INTEGER NOT NULL CHECK (rang >= 1),
  cible        TEXT    NOT NULL CHECK (cible IN ('caracteristique', 'competence', 'sante', 'chakra', 'barriere', 'initiative', 'vitesse', 'barre4_max',
                                                 'armure_ap', 'armure_am', 'degats_physiques', 'degats_magie', 'degats_famille', 'portee_distance',
                                                 'portee_sorts', 'maitrise_arme', 'mode_hyper_tours', 'resistance',
                                                 'cran_des_sorts', 'de_maximum', 'des_soins')),
  cible_id     TEXT,
  valeur       INTEGER,
  choix        INTEGER NOT NULL CHECK (choix IN (0, 1)),
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (effet_id, rang),
  CHECK ((cible IN ('caracteristique', 'competence', 'resistance')) = (cible_id IS NOT NULL)),
  CHECK (valeur IS NOT NULL OR cible = 'competence')
) STRICT, WITHOUT ROWID;

-- Montures d'accessoires (onglet Accessoires › Monture : 5 niveaux ; « Un lingot permet de faire 2 montures d'anneau, 2 de collier… »).
CREATE TABLE accessoire_monture (
  niveau        INTEGER NOT NULL PRIMARY KEY CHECK (niveau BETWEEN 1 AND 5),
  materiau_id   TEXT    NOT NULL REFERENCES materiau(ressource_id),   -- « Fer », « Argent », « Bronze », « Or », « Mythril » ; migration 0148 : un matériau, plus une ressource quelconque
  prix_brut     TEXT    NOT NULL,                     -- « 5 Ro »
  prix_ro       INTEGER CHECK (prix_ro IS NULL OR prix_ro >= 0),
  effet_brut    TEXT    NOT NULL,                     -- « Petit effet » … « Effet suprème »
  origine       TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0)
) STRICT;

-- Familiers (onglet Familiers : petits familiers, gros familiers, montures).
CREATE TABLE familier (
  id           TEXT    NOT NULL PRIMARY KEY,          -- 'ressources/familiers#familier:petit:chat'
  categorie    TEXT    NOT NULL CHECK (categorie IN ('petit', 'gros', 'monture')),
  nom          TEXT    NOT NULL CHECK (length(nom) > 0),
  nom_cle      TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  effet_brut   TEXT,                                  -- colonne « Effet » (petits familiers seulement) entière
  description  TEXT    NOT NULL,
  ordre        INTEGER NOT NULL CHECK (ordre >= 1),
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (categorie, nom_cle)
) STRICT;

-- Effets d'un petit familier : une ligne « - … » de la cellule « Effet » = une ligne.
CREATE TABLE familier_effet (
  familier_id  TEXT    NOT NULL REFERENCES familier(id),
  rang        INTEGER NOT NULL CHECK (rang >= 1),
  texte        TEXT    NOT NULL,                      -- sans le tiret : « +5% Vie en nature »
  origine      TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (familier_id, rang)
) STRICT, WITHOUT ROWID;

-- Bâtiments standard (onglet Maison › BATIMENT STANDARD). Les matériaux de construction (Bois, Pierre, Brique) sont des ressources
-- (genre 'materiau_construction').
CREATE TABLE batiment (
  id               TEXT    NOT NULL PRIMARY KEY,      -- 'ressources/maison#batiment:manoir'
  nom              TEXT    NOT NULL UNIQUE CHECK (length(nom) > 0),
  surface_brut     TEXT    NOT NULL,                  -- « 600 mètres² »
  surface_m2       INTEGER CHECK (surface_m2 IS NULL OR surface_m2 > 0),
  materiaux_brut   TEXT    NOT NULL,                  -- « 80 000 kg »
  materiaux_kg     INTEGER CHECK (materiaux_kg IS NULL OR materiaux_kg > 0),
  prix_brut        TEXT    NOT NULL,                  -- « 40 000 - 50 000 Ro »
  prix_min_ro      INTEGER CHECK (prix_min_ro IS NULL OR prix_min_ro >= 0),
  prix_max_ro      INTEGER CHECK (prix_max_ro IS NULL OR prix_max_ro >= 0),
  description      TEXT    NOT NULL,
  ordre            INTEGER NOT NULL UNIQUE CHECK (ordre >= 1),
  origine          TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref       TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  CHECK ((prix_min_ro IS NULL) = (prix_max_ro IS NULL)),
  CHECK (prix_max_ro IS NULL OR prix_max_ro >= prix_min_ro)
) STRICT;

-- Machines de guerre et de siège (onglet « Machine de GuerreSiège » : ATTAQUE AU SOL, ATTAQUE AU MUR, DEFENSE AU SOL).
CREATE TABLE machine_guerre (
  id             TEXT    NOT NULL PRIMARY KEY,        -- 'ressources/machine-de-guerresiege#machine:attaque-au-sol:belier'
  categorie      TEXT    NOT NULL CHECK (categorie IN ('attaque_sol', 'attaque_mur', 'defense_sol')),
  nom            TEXT    NOT NULL CHECK (length(nom) > 0),
  description    TEXT    NOT NULL,
  effet          TEXT    NOT NULL,
  degats         INTEGER CHECK (degats IS NULL OR degats >= 0),         -- N de « N dégâts » / « N points de dégâts » quand l'effet n'en cite qu'un seul
  points_de_vie  INTEGER CHECK (points_de_vie IS NULL OR points_de_vie >= 0),   -- N de « Possède N points de vie »
  ordre          INTEGER NOT NULL CHECK (ordre >= 1),
  origine        TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref     TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  UNIQUE (categorie, nom)
) STRICT;

-- Maladies : onglet « Maladie » (une ligne par maladie) et gabarit « Maladie V2 » (une seule maladie, Fièvre des marais, avec des champs en plus).
CREATE TABLE maladie (
  id                  TEXT    NOT NULL PRIMARY KEY,   -- 'ressources/maladie#maladie:botulisme-bleu', 'ressources/fievre-des-marais#maladie:fievre-des-marais'
  version             TEXT    NOT NULL CHECK (version IN ('liste', 'v2')),
  nom                 TEXT    NOT NULL CHECK (length(nom) > 0),
  nom_cle             TEXT    NOT NULL CHECK (nom_cle NOT GLOB '*[^a-z0-9-]*' AND nom_cle NOT GLOB '*--*' AND nom_cle NOT GLOB '-*' AND nom_cle NOT GLOB '*-'),
  effets              TEXT,                           -- champ « Effets » entier (retours à la ligne conservés)
  nature              TEXT,
  lieu_contraction    TEXT,                           -- « Où le contracter ? »
  incubation_brut     TEXT,                           -- « 24h à 72h », « 72 heures »
  incubation_h_min    INTEGER CHECK (incubation_h_min IS NULL OR incubation_h_min >= 0),   -- heures, seulement pour « Nh » / « N heures » / « Nh à Mh »
  incubation_h_max    INTEGER,
  soin_methode_brut   TEXT,                           -- champ « Méthode de soin » entier
  temps_soin_brut     TEXT,                           -- champ « Temps de soin » entier
  conseil             TEXT,                           -- gabarit V2 : champ « Conseil »
  description         TEXT,                           -- gabarit V2 : cellule A5 entière (description, symptômes, puis les trois lignes « Race … : »)
  race_plus_sensible  TEXT,                           -- gabarit V2 : ligne « Race plus sensible : X » de A5 (X tel qu'écrit : « Aucune ») ; NULL hors V2
  race_resistante     TEXT,
  race_immunisee      TEXT,
  ordre               INTEGER NOT NULL CHECK (ordre >= 1),
  origine             TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref          TEXT    NOT NULL CHECK (length(source_ref) > 0),
  remarque TEXT,   -- remarque ou information supplémentaire (texte libre, vide par défaut) ; reprend les notes de cellule du classeur de la ligne
  page_id             TEXT    REFERENCES page(id),    -- la page de la maladie : « ressources/maladie » (la liste) ou « ressources/fievre-des-marais » (migration 0157 ; lue par v_page_entite)
  UNIQUE (version, nom_cle),
  CHECK ((incubation_h_min IS NULL) = (incubation_h_max IS NULL))
) STRICT;
CREATE INDEX maladie_page ON maladie (page_id);   -- v_page_entite lit les maladies d'une page (migration 0157) ; clé étrangère

-- Listes du champ « Méthode de contraction » et « Méthode de soin » (lignes « - … » ou texte unique).
CREATE TABLE maladie_methode (
  maladie_id  TEXT    NOT NULL REFERENCES maladie(id),
  sorte       TEXT    NOT NULL CHECK (sorte IN ('contraction', 'soin')),
  rang       INTEGER NOT NULL CHECK (rang >= 1),
  texte       TEXT    NOT NULL,
  origine     TEXT    NOT NULL REFERENCES famille(id) CHECK (origine IN ('equipement', 'craft', 'docs_typees')),
  source_ref  TEXT    NOT NULL CHECK (length(source_ref) > 0),
  PRIMARY KEY (maladie_id, sorte, rang)
) STRICT, WITHOUT ROWID;

-- OBJET_LEGENDAIRE : ce que fait en jeu un objet légendaire (rubrique « Objets légendaires », migration 0203, demande du propriétaire). Une ligne par objet ;
-- son nom, son adresse et son lore sont ceux de sa page du Codex (page.titre, page.corps_md), rien n'est recopié. Les textes acceptent les mots-clés
-- « {{…}} » ; une colonne facultative vide vaut NULL.
CREATE TABLE objet_legendaire (
  page_id              TEXT NOT NULL PRIMARY KEY REFERENCES page(id) CHECK (page_id GLOB 'lore/?*'),   -- la page du Codex de l'objet
  categorie            TEXT NOT NULL CHECK (categorie IN ('arme', 'autre')),   -- arme ou autre objet
  figure               TEXT CHECK (figure IS NULL OR figure IN ('epee', 'champignon', 'baton', 'batons', 'gemme')),   -- dessin propre de l'écu ; NULL : ses seules magies
  arme_origine         TEXT CHECK (arme_origine IS NULL OR length(arme_origine) > 0),   -- légende du choix de l'arme d'origine ; remplie, la fiche propose les armes
  lore_origine         TEXT CHECK (lore_origine IS NULL OR length(lore_origine) > 0),   -- ligne « Origine » en tête du lore
  lore_rarete          TEXT CHECK (lore_rarete IS NULL OR length(lore_rarete) > 0),     -- ligne « Rareté » en tête du lore
  lore_statut          TEXT CHECK (lore_statut IS NULL OR length(lore_statut) > 0),     -- ligne « Statut » en tête du lore
  mode_super_effet     TEXT CHECK (mode_super_effet IS NULL OR length(mode_super_effet) > 0),   -- effet du Mode Super de l'objet ; NULL : « à écrire »
  mode_super_apparence TEXT CHECK (mode_super_apparence IS NULL OR length(mode_super_apparence) > 0),   -- apparence de l'objet en Mode Super
  illustration         TEXT CHECK (illustration IS NULL OR (illustration GLOB 'illustration:*' AND length(illustration) = 29 AND substr(illustration, 14) NOT GLOB '*[^0-9a-f]*'))   -- dessin de l'objet : galerie_image.id d'une illustration, sans clé étrangère (la galerie est propre à chaque site) ; posé par un lot de changements, comme figure : pas de champ sur le site (migration 0204)
) STRICT, WITHOUT ROWID;

-- Magies d'un objet légendaire, dans l'ordre de ses écus (migration 0203) ; une magie une seule fois par objet.
CREATE TABLE objet_legendaire_magie (
  page_id  TEXT    NOT NULL REFERENCES objet_legendaire(page_id),   -- l'objet
  rang     INTEGER NOT NULL CHECK (rang >= 1),                      -- ordre des écus
  magie_id TEXT    NOT NULL REFERENCES magie(id),                   -- la magie
  PRIMARY KEY (page_id, rang),
  UNIQUE (page_id, magie_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX objet_legendaire_magie_magie ON objet_legendaire_magie (magie_id);   -- clé étrangère

-- Ce que fait un objet légendaire, en blocs (migration 0203). Le rang 1 est l'objet lui-même, sans titre ; les suivants ont un titre : une forme, une
-- phase, une liste. Les caractéristiques sont des textes, tels que le document les écrit (aucun nombre calculé) ; vide vaut NULL.
CREATE TABLE objet_legendaire_bloc (
  page_id       TEXT    NOT NULL REFERENCES objet_legendaire(page_id),   -- l'objet
  rang          INTEGER NOT NULL CHECK (rang >= 1),                      -- ordre des blocs ; 1 : l'objet lui-même. Le rang d'un bloc ne change plus : des fiches le citent (personnage_arme, R524)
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
  famille_id    TEXT REFERENCES arme_famille(id),   -- famille d'arme (dé et maîtrise), modifiable par le tag de la fiche ; NULL : pas une arme, ou arme d'origine à choisir (migration 0205)
  PRIMARY KEY (page_id, rang),
  CHECK ((rang = 1) = (titre IS NULL)),
  CHECK (mode_super = 0 OR rang > 1)
) STRICT, WITHOUT ROWID;
CREATE INDEX objet_legendaire_bloc_famille ON objet_legendaire_bloc (famille_id);   -- clé étrangère

-- ====================================================================================================================
-- 10. TRANSVERSAL : écarts entre sources
-- Table générique adressée par (entite_table, entite_id), comme v_page_entite : toute entité retrouve ses écarts en une requête.
-- ====================================================================================================================

-- (La table des notes de cellule du classeur, `note_cellule`, est retirée par la migration 0185 : décision R370, leur texte est dans les remarques.)

-- Écarts constatés entre deux sources, ou anomalies d'une source (coquille, prix incohérent, forme non reconnue). AUCUNE correction n'est
-- appliquée : la valeur retenue reste dans la colonne typée de l'entité, l'autre est ici avec sa source. Calculés par l'importeur, jamais saisis.
--   source_a = la source dont la valeur est dans la table typée ; source_b = l'autre source, NULL pour une anomalie interne à source_a.
--   `id` est la clé naturelle écrite en clair (CHECK) : entite_table:entite_id:champ:nature:source_a[:source_b].
CREATE TABLE ecart_source (
  id           TEXT    NOT NULL PRIMARY KEY,
  entite_table TEXT    NOT NULL CHECK (length(entite_table) > 0 AND entite_table NOT GLOB '*[^a-z_]*'),
  entite_id    TEXT    NOT NULL,
  champ        TEXT    NOT NULL,                             -- colonne ou notion concernée
  nature       TEXT    NOT NULL CHECK (nature IN ('valeur_differente', 'texte_different', 'nom_different', 'valeur_absente', 'calcul_different',
                                                  'coquille_rapprochee', 'prix_incoherent', 'doublon_de_nom', 'ecart_entre_onglets',
                                                  'ecart_avec_fiche', 'forme_non_reconnue', 'conflit_entre_sources')),
  source_a     TEXT    NOT NULL,                             -- 'fiche', 'guide', 'v8', 'modes', 'ressources_craft'…
  valeur_a     TEXT,
  source_b     TEXT,
  valeur_b     TEXT,
  detail       TEXT    NOT NULL,
  origine      TEXT    NOT NULL REFERENCES famille(id),
  source_ref   TEXT    NOT NULL CHECK (length(source_ref) > 0),
  CHECK (id = entite_table || ':' || entite_id || ':' || champ || ':' || nature || ':' || source_a || COALESCE(':' || source_b, ''))
) STRICT, WITHOUT ROWID;
CREATE INDEX ecart_source_entite ON ecart_source (entite_table, entite_id);

-- Corrections de coquilles et de fautes d'orthographe : TRACE MIROIR du registre versionné `tools/sheets/corrections.json` (décision du propriétaire :
-- le registre est la source, il est appliqué au dump AVANT les extracteurs par `tools/sheets/corriger-dump.py` ; les colonnes typées, les *_brut et les
-- index plein texte portent donc déjà le texte corrigé). La table n'est jamais saisie à la main : l'importeur de la famille qui lit le dump la remplit
-- (`Famille.corrections(registre)`, `origine` = cette famille) et elle est effacée / recréée avec elle. Elle permet de répondre « qu'a-t-on corrigé,
-- où, pourquoi, et quel était le texte d'origine ? » sans rouvrir le classeur. Colonnes alignées sur le registre.
--   dump        = section du registre (classes-v7, magie-v8, les-races, les-races-annexes, fiche-auto-v15, ressources-craft, invocation, mode-hyper, races-index)
--   champ       = 'v' (valeur de la cellule) ou 'note' (note de la cellule) ; occurrences = nombre de remplacements attendus dans la cellule.
-- Garde-fous (db:check) : `avant` ne figure plus dans une table typée dont la `source_ref` couvre la cellule ; les chiffres, dés et signes de `avant` et `apres`
-- sont identiques (une correction n'est jamais une règle).
CREATE TABLE correction (
  dump          TEXT    NOT NULL CHECK (length(dump) > 0 AND dump NOT GLOB '*[^a-z0-9-]*'),
  classeur      TEXT    NOT NULL,                          -- libellé du classeur : « Classe Maverick V7 »
  onglet        TEXT    NOT NULL,
  cellule       TEXT    NOT NULL CHECK (cellule GLOB '[A-Z]*[0-9]' AND cellule NOT GLOB '*[^A-Z0-9]*' AND cellule NOT GLOB '*[0-9][A-Z]*' AND cellule NOT GLOB '[A-Z]*[A-Z]0*'),
  champ         TEXT    NOT NULL DEFAULT 'v' CHECK (champ IN ('v', 'note')),
  avant         TEXT    NOT NULL CHECK (length(avant) > 0),   -- extrait EXACT de la source
  apres         TEXT    NOT NULL,
  occurrences   INTEGER NOT NULL DEFAULT 1 CHECK (occurrences >= 1),
  nature        TEXT    NOT NULL CHECK (nature IN ('orthographe', 'accent', 'grammaire', 'ponctuation', 'casse', 'espace', 'frappe')),
  note          TEXT    NOT NULL CHECK (length(note) > 0), -- pourquoi (le propriétaire confirme / la bannière dit…)
  origine       TEXT    NOT NULL REFERENCES famille(id),   -- famille dont l'importeur lit le dump corrigé
  source_ref    TEXT    NOT NULL CHECK (length(source_ref) > 0),                          -- « Classe Maverick V7 › Mercenaire › AC22 » (même forme que les autres source_ref)
  PRIMARY KEY (dump, onglet, cellule, champ, avant),
  CHECK (avant <> apres)
) STRICT, WITHOUT ROWID;
CREATE INDEX correction_origine ON correction (origine);

-- ====================================================================================================================
-- 11. TABLES DÉRIVÉES (aucune aujourd'hui : R326, migration 0139)
-- Une table dérivée serait précédée d'une ligne `-- @derivee <commande>` ; le build la remplirait après le chargement du contenu fourni.
-- ====================================================================================================================

-- Aucune table dérivée depuis la migration 0139 (décision R326) : la recherche plein texte et la table des liens [[…]] ne sont plus dans la base ;
-- le site calcule la recherche et le graphe de pages lui-même.

-- ====================================================================================================================
-- 12. VUES (toujours à jour : rien à recalculer)
-- ====================================================================================================================


-- La page de chaque élément (migration 0157), sans la colonne `origine` : l'unique forme de la page d'un élément (la table page_entite est retirée, 0159), calculée de la structure des éléments par quatre voies.
--   1. id partagé : l'élément a l'id de sa page (capacite, classe, creature, invocation, magie, metier, race) ; principale = 1.
--   2. clé étrangère vers l'élément parent qui a sa page (sort.magie_id, specialite.classe_id, ethnie.race_id, race_don.race_id, creature_attaque / creature_capacite
--      .creature_id, invocation_bloc / invocation_capacite_commune.invocation_id, magie_specialisation.magie_id) ; amelioration_equipement : la page de sa cible.
--   3. page constante de la table : page_table (cf. ci-dessus).
--   4. colonne page_id de la table (ressource, recette, regle_constante, mode_texte, maladie).
-- principale : 1 pour la voie 1 et pour la maladie seule sur sa page, 0 ailleurs. Lecture par (entite_table, entite_id) : le branchement de la table seul
-- répond ; par page_id : chaque voie lit sa clé (index), les tables à page constante ne sont lues que si leur page est celle demandée, et les 25 niveaux
-- d'amélioration se parcourent (leur page est celle de leur cible). Une table qui n'est pas dans page_table n'a pas de ligne dans la vue (le filtre
-- extérieur écarte la page NULL ; il laisse les lectures par table et par id aussi rapides que la table). Une table reconstruite par migration retire la vue
-- avant et la recrée après (elle lit ses tables).
CREATE VIEW v_page_entite (entite_table, entite_id, page_id, principale) AS
SELECT * FROM (
    SELECT 'capacite' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM capacite
    UNION ALL
    SELECT 'classe' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM classe
    UNION ALL
    SELECT 'creature' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM creature
    UNION ALL
    SELECT 'invocation' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM invocation
    UNION ALL
    SELECT 'magie' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM magie
    UNION ALL
    SELECT 'metier' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM metier
    UNION ALL
    SELECT 'race' AS entite_table, id AS entite_id, id AS page_id, 1 AS principale FROM race
    UNION ALL
    SELECT 'maladie', m.id, m.page_id, NOT EXISTS (SELECT 1 FROM maladie AS autre WHERE autre.page_id = m.page_id AND autre.id <> m.id) FROM maladie AS m
    UNION ALL
    SELECT 'sort', id, magie_id, 0 FROM sort
    UNION ALL
    SELECT 'specialite', id, classe_id, 0 FROM specialite
    UNION ALL
    SELECT 'ethnie', id, race_id, 0 FROM ethnie
    UNION ALL
    SELECT 'race_don', id, race_id, 0 FROM race_don
    UNION ALL
    SELECT 'creature_attaque', id, creature_id, 0 FROM creature_attaque
    UNION ALL
    SELECT 'creature_capacite', id, creature_id, 0 FROM creature_capacite
    UNION ALL
    SELECT 'invocation_bloc', id, invocation_id, 0 FROM invocation_bloc
    UNION ALL
    SELECT 'invocation_capacite_commune', id, invocation_id, 0 FROM invocation_capacite_commune
    UNION ALL
    SELECT 'magie_specialisation', id, magie_id, 0 FROM magie_specialisation
    UNION ALL
    SELECT 'amelioration_equipement', id, (SELECT page_id FROM amelioration_cible WHERE id = amelioration_equipement.cible), 0 FROM amelioration_equipement
    UNION ALL
    SELECT 'ressource', id, page_id, 0 FROM ressource
    UNION ALL
    SELECT 'recette', id, page_id, 0 FROM recette
    UNION ALL
    SELECT 'regle_constante', id, page_id, 0 FROM regle_constante WHERE page_id IS NOT NULL
    UNION ALL
    SELECT 'mode_texte', id, page_id, 0 FROM mode_texte
    UNION ALL
    SELECT 'accessoire_effet', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_effet'), 0 FROM accessoire_effet
    UNION ALL
    SELECT 'accessoire_emplacement', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_emplacement'), 0 FROM accessoire_emplacement
    UNION ALL
    SELECT 'accessoire_propriete', id, (SELECT page_id FROM page_table WHERE entite_table = 'accessoire_propriete'), 0 FROM accessoire_propriete
    UNION ALL
    SELECT 'affinite', id, (SELECT page_id FROM page_table WHERE entite_table = 'affinite'), 0 FROM affinite
    UNION ALL
    SELECT 'arme', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme'), 0 FROM arme
    UNION ALL
    SELECT 'arme_elementaire', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_elementaire'), 0 FROM arme_elementaire
    UNION ALL
    SELECT 'arme_famille', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_famille'), 0 FROM arme_famille
    UNION ALL
    SELECT 'arme_type', id, (SELECT page_id FROM page_table WHERE entite_table = 'arme_type'), 0 FROM arme_type
    UNION ALL
    SELECT 'armure', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure'), 0 FROM armure
    UNION ALL
    SELECT 'armure_elementaire', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure_elementaire'), 0 FROM armure_elementaire
    UNION ALL
    SELECT 'armure_emplacement', id, (SELECT page_id FROM page_table WHERE entite_table = 'armure_emplacement'), 0 FROM armure_emplacement
    UNION ALL
    SELECT 'batiment', id, (SELECT page_id FROM page_table WHERE entite_table = 'batiment'), 0 FROM batiment
    UNION ALL
    SELECT 'baton_magique', id, (SELECT page_id FROM page_table WHERE entite_table = 'baton_magique'), 0 FROM baton_magique
    UNION ALL
    SELECT 'bouclier', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier'), 0 FROM bouclier
    UNION ALL
    SELECT 'bouclier_classe', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier_classe'), 0 FROM bouclier_classe
    UNION ALL
    SELECT 'bouclier_poids', id, (SELECT page_id FROM page_table WHERE entite_table = 'bouclier_poids'), 0 FROM bouclier_poids
    UNION ALL
    SELECT 'caracteristique', id, (SELECT page_id FROM page_table WHERE entite_table = 'caracteristique'), 0 FROM caracteristique
    UNION ALL
    SELECT 'classe_annexe_entree', id, (SELECT page_id FROM page_table WHERE entite_table = 'classe_annexe_entree'), 0 FROM classe_annexe_entree
    UNION ALL
    SELECT 'competence', id, (SELECT page_id FROM page_table WHERE entite_table = 'competence'), 0 FROM competence
    UNION ALL
    SELECT 'echelle_relation', id, (SELECT page_id FROM page_table WHERE entite_table = 'echelle_relation'), 0 FROM echelle_relation
    UNION ALL
    SELECT 'etat', id, (SELECT page_id FROM page_table WHERE entite_table = 'etat'), 0 FROM etat
    UNION ALL
    SELECT 'familier', id, (SELECT page_id FROM page_table WHERE entite_table = 'familier'), 0 FROM familier
    UNION ALL
    SELECT 'fiole_verre', id, (SELECT page_id FROM page_table WHERE entite_table = 'fiole_verre'), 0 FROM fiole_verre
    UNION ALL
    SELECT 'machine_guerre', id, (SELECT page_id FROM page_table WHERE entite_table = 'machine_guerre'), 0 FROM machine_guerre
    UNION ALL
    SELECT 'meteo', id, (SELECT page_id FROM page_table WHERE entite_table = 'meteo'), 0 FROM meteo
    UNION ALL
    SELECT 'mode_super_objet', id, (SELECT page_id FROM page_table WHERE entite_table = 'mode_super_objet'), 0 FROM mode_super_objet
    UNION ALL
    SELECT 'monnaie', id, (SELECT page_id FROM page_table WHERE entite_table = 'monnaie'), 0 FROM monnaie
    UNION ALL
    SELECT 'niveau_alchimie', id, (SELECT page_id FROM page_table WHERE entite_table = 'niveau_alchimie'), 0 FROM niveau_alchimie
    UNION ALL
    SELECT 'objet_depart', id, (SELECT page_id FROM page_table WHERE entite_table = 'objet_depart'), 0 FROM objet_depart
    UNION ALL
    SELECT 'peuple', id, (SELECT page_id FROM page_table WHERE entite_table = 'peuple'), 0 FROM peuple
    UNION ALL
    SELECT 'posture', id, (SELECT page_id FROM page_table WHERE entite_table = 'posture'), 0 FROM posture
    UNION ALL
    SELECT 'type_don', id, (SELECT page_id FROM page_table WHERE entite_table = 'type_don'), 0 FROM type_don
) WHERE page_id IS NOT NULL;

-- Le libellé effectif d'une affinité alchimique (migration 0176, R366) : celui qu'elle écrit, sinon le nom de sa magie (affinite.libelle est NULL quand magie_id est posé).
CREATE VIEW v_affinite (id, libelle, nb_composantes, magie_id) AS
  SELECT a.id, coalesce(a.libelle, m.nom), a.nb_composantes, a.magie_id
  FROM affinite a LEFT JOIN magie m ON m.id = a.magie_id;

-- Les colonnes « Type » et « Affinité » d'un ingrédient d'alchimie telles que la liste les écrit (migration 0176, R366 : rendues des colonnes typées) : le type suivi de
-- « (majeur) » pour un amplificateur majeur, le libellé de son affinité. Lues par la page des composants, le corps de la « Liste d'ingrédients » et l'API.
CREATE VIEW v_ingredient_alchimie (ressource_id, type_brut, affinite_brut) AS
  SELECT i.ressource_id, i.type || CASE WHEN i.majeur = 1 THEN ' (majeur)' ELSE '' END, coalesce(a.libelle, m.nom)
  FROM ingredient_alchimie i JOIN affinite a ON a.id = i.affinite_id LEFT JOIN magie m ON m.id = a.magie_id;

-- Index de résolution des [[liens]] = buildIndex() de wikilinks.mjs : toute clé normalisée -> pages qui la portent
-- (slug, titre ou alias). Une clé qui mène à plusieurs pages = nom ambigu. Les clés vides sont écartées comme dans le site.
-- Retrouver une page à partir d'un nom saisi :  WHERE cle = normalize(saisie)  (normalize = text.mjs, côté application).
CREATE VIEW cle_page AS
  SELECT slug      AS cle, id      AS page_id, 'slug'  AS nature FROM page  WHERE slug <> ''
  UNION
  SELECT titre_cle AS cle, id      AS page_id, 'titre' AS nature FROM page  WHERE titre_cle <> ''
  UNION
  SELECT cle       AS cle, page_id AS page_id, 'alias' AS nature FROM alias WHERE cle <> '';

-- Le vocabulaire des mots-clés et les pages qui les portent (page Glossaire du site de dev, /regles/glossaire/ : un mot-clé supprimé est retiré de
-- nb_pages pages). Refaite par la migration 0136 (le retrait des colonnes) : le nom (`libelle`), la définition (`description`), la couleur et l'icône
-- se lisent sur l'élément du mot-clé. `libelle` : le titre de sa page, sinon le nom de son sort, sinon le nom de son repère. `description`, `couleur`,
-- `icone` : ceux de la page si le mot-clé en a une, sinon ceux de son sort, sinon ceux du repère. Sans l'adresse : celle
-- d'une page ne se calcule pas en SQL (client/src/lib/adresses-db.mjs#adresseDeLaPage ; client/src/lib/mots-cles-db.mjs#lireUnMotCle la rend). Une ligne
-- par mot-clé (un mot-clé ancre au plus une page et au plus un sort, et n'a qu'un repère). Le type est la colonne mot_cle.categorie_id (migration 0137) ; les
-- synonymes se lisent par v_mot_cle_synonyme. Le corps de la vue est sans commentaire : il reste identique à celui de la migration.
CREATE VIEW v_mot_cle AS
  SELECT m.id, m.cle,
    coalesce(p.titre, s.nom, r.nom) AS libelle,
    CASE WHEN p.id IS NOT NULL THEN p.definition WHEN s.id IS NOT NULL THEN s.definition ELSE r.definition END AS description,
    CASE WHEN p.id IS NOT NULL THEN p.couleur WHEN s.id IS NOT NULL THEN s.couleur ELSE r.couleur END AS couleur,
    CASE WHEN p.id IS NOT NULL THEN p.icone WHEN s.id IS NOT NULL THEN s.icone ELSE r.icone END AS icone,
    m.verrou, m.monnaie_id,
    (SELECT count(*) FROM page_tag t WHERE t.tag_id = m.id) AS nb_pages
  FROM mot_cle m
    LEFT JOIN page p ON p.mot_cle_id = m.id
    LEFT JOIN sort s ON s.mot_cle_id = m.id
    LEFT JOIN repere r ON r.mot_cle_id = m.id;

-- Les synonymes avec leur mot-clé (migration 0137, réécrite par la 0161) : chacun rejoint le mot-clé de son élément (page.mot_cle_id, sort.mot_cle_id, ou
-- repere_id, qui est le mot_cle_id du repère). UNION ALL des trois parents, sans ordre garanti (les lecteurs trient) : un filtre sur mot_cle_id passe par les
-- index d'ancrage et par synonyme_repere. Le corps de la vue est sans commentaire : il reste identique à celui de la migration.
CREATE VIEW v_mot_cle_synonyme AS
  SELECT y.id, p.mot_cle_id AS mot_cle_id, y.libelle, y.libelle_cle, y.ordre
  FROM synonyme y JOIN page p ON p.id = y.page_id
  UNION ALL
  SELECT y.id, s.mot_cle_id, y.libelle, y.libelle_cle, y.ordre
  FROM synonyme y JOIN sort s ON s.id = y.sort_id
  UNION ALL
  SELECT y.id, y.repere_id, y.libelle, y.libelle_cle, y.ordre
  FROM synonyme y WHERE y.repere_id IS NOT NULL;

-- Relation d'incompatibilité symétrique : (a, b) est présent dans les deux sens dès que l'un des deux cite l'autre.
CREATE VIEW v_magie_incompatible AS
  SELECT magie_id AS a, autre_magie_id AS b FROM magie_incompatibilite
  UNION
  SELECT autre_magie_id AS a, magie_id AS b FROM magie_incompatibilite;

-- Bornes de saisie d'une caractéristique selon la race, telles que la fiche les calcule (BDD!K2:K24) :
--   '>' est strict (« > 2 » = au moins 3), '<' est strict (« < 4 » = au plus 3), '=' fixe la valeur ;
--   le minimum ne descend jamais sous 1 et le maximum ne monte jamais au-dessus de 4 (« minimum de 1 et maximum de 4 de
--   manière générale », guide/fiche-caracteristiques) ; sans restriction : 1 à 4.
-- La vue produit une ligne par (race, caracteristique) : 29 x 6 = 174. Les bornes portent sur la BASE saisie, avant le bonus de la
-- magie innée (règle de la fiche, hors de ce domaine). operateur/valeur sont NULL quand la race n'a pas de restriction.
CREATE VIEW v_race_carac_borne AS
  SELECT r.id AS race_id, c.id AS caracteristique_id, rr.operateur, rr.valeur,
         MAX(1, CASE rr.operateur WHEN '>' THEN rr.valeur + 1 WHEN '=' THEN rr.valeur ELSE 0 END) AS minimum,
         MIN(4, CASE rr.operateur WHEN '<' THEN rr.valeur - 1 WHEN '=' THEN rr.valeur ELSE 4 END) AS maximum
  FROM race r
  CROSS JOIN caracteristique c
  LEFT JOIN race_restriction_carac rr ON rr.race_id = r.id AND rr.caracteristique_id = c.id;

-- Magies innées possibles d'une race (décisions R11, R31, R210) : la liste de l'onglet quand la race en a une (rang = son rang, dans_la_liste = 1), sinon les
-- cases accessibles de la matrice (rang = leur ordre, dans_la_liste = 0). `ordre` est toujours l'ordre de la matrice (celui des magies). Une race « a une
-- liste » quand l'une de ses cases porte un rang_onglet : la lecture passe par l'index partiel race_magie_rang_onglet.
CREATE VIEW v_race_magie_innee (race_id, magie_id, rang, ordre, dans_la_liste) AS
  SELECT rm.race_id, rm.magie_id, COALESCE(rm.rang_onglet, rm.ordre), rm.ordre, rm.rang_onglet IS NOT NULL
  FROM race_magie rm
  WHERE CASE WHEN EXISTS (SELECT 1 FROM race_magie l WHERE l.race_id = rm.race_id AND l.rang_onglet IS NOT NULL)
             THEN rm.rang_onglet IS NOT NULL
             ELSE rm.accessible = 1
        END;

-- Descriptif d'une ethnie, quel que soit l'endroit où il vit (migration 0166, décision R375) : le texte du don de l'ethnie (race_don.ethnie_id, `don_id`) quand elle en a un,
-- sinon son propre descriptif (Drakos, Mort-vivant, Fongoïde, Gémidien). Une ligne par ethnie ; NULL = sans descriptif (Fongoïde, Gémidien).
CREATE VIEW v_ethnie_descriptif (ethnie_id, descriptif, don_id) AS
  SELECT e.id, COALESCE(d.texte, e.descriptif), d.id
  FROM ethnie e LEFT JOIN race_don d ON d.ethnie_id = e.id;

-- Cellules du tableau en panneaux d'une race (migration 0166, décision R402) : celles qui sont stockées (derivee = 0 : Mort-vivant, « Bonus compétence »
-- du Drakos, et « Au choix parmi les autres » du Drakos orange, R124, qui n'a pas de résistance typée) et celles que la colonne `derive` fait rendre depuis l'ethnie de la ligne
-- (derivee = 1 : magie innée, AP/AM, résistance du Drakos). La cellule stockée l'emporte ; une cellule dérivée sans valeur typée n'existe pas.
CREATE VIEW v_race_don_tableau_cellule (race_id, ligne, colonne, valeur, derivee) AS
  SELECT c.race_id, c.ligne, c.colonne, c.valeur, 0
  FROM race_don_tableau_cellule c
  UNION ALL
  SELECT l.race_id, l.rang, col.rang,
         CASE col.derive
           WHEN 'libelle' THEN e.libelle
           WHEN 'ap_am' THEN CASE WHEN e.bonus_ap IS NOT NULL AND e.bonus_am IS NOT NULL THEN e.bonus_ap || 'AP/' || e.bonus_am || 'AM' END
           WHEN 'resistance' THEN (SELECT r.cible_brut FROM ethnie_resistance r WHERE r.ethnie_id = e.id AND r.rang = 1)
         END,
         1
  FROM race_don_tableau_ligne l
  JOIN race_don_tableau_colonne col ON col.race_id = l.race_id AND col.derive IS NOT NULL
  JOIN ethnie e ON e.id = l.ethnie_id
  WHERE NOT EXISTS (SELECT 1 FROM race_don_tableau_cellule c WHERE c.race_id = l.race_id AND c.ligne = l.rang AND c.colonne = col.rang)
    AND CASE col.derive
          WHEN 'libelle' THEN e.libelle IS NOT NULL
          WHEN 'ap_am' THEN e.bonus_ap IS NOT NULL AND e.bonus_am IS NOT NULL
          WHEN 'resistance' THEN EXISTS (SELECT 1 FROM ethnie_resistance r WHERE r.ethnie_id = e.id AND r.rang = 1 AND r.cible_brut IS NOT NULL)
        END;

-- Regard d'un peuple sur un autre (décision R12 : la case (ligne A, colonne B) de « Relation entre les races » dit comment A voit B).
-- « Comment les Elfes Noirs Charbon voient-ils les autres ? » : WHERE peuple_id = ? ; « Comment sont-ils vus ? » : WHERE vu_peuple_id = ?.
-- echelle_ordre : 1 = Même peuple, 2 = Alliée … 8 = Ennemie (du plus favorable au plus défavorable).
CREATE VIEW v_regard_peuple AS
  SELECT r.ligne_peuple_id AS peuple_id, r.colonne_peuple_id AS vu_peuple_id, r.echelle_id, e.ordre AS echelle_ordre
  FROM relation_peuple r JOIN echelle_relation e ON e.id = r.echelle_id;

-- Magies d'une créature : celles de la marge de son bloc (« Terre + Feu » -> Terre et Feu) ET celle du sort qui invoque son
-- invocation (Terre pour tous les golems, Nécromancie pour les non-morts, Ombre pour les marionettes, dont la marge « EPN »
-- ne nomme aucune magie). Une ligne par (créature, magie) ; dans_marge / par_sort disent d'où vient le lien.
CREATE VIEW v_creature_magie AS
  SELECT creature_id, magie_id, MAX(lien = 'marge') AS dans_marge, MAX(lien = 'sort') AS par_sort
  FROM (
    SELECT c.id AS creature_id, bm.magie_id AS magie_id, 'marge' AS lien
      FROM creature c JOIN invocation_bloc_magie bm ON bm.bloc_id = c.bloc_id
    UNION ALL
    SELECT c.id, s.magie_id, 'sort'
      FROM creature c JOIN invocation i ON i.id = c.invocation_id JOIN sort s ON s.id = i.sort_id
  )
  GROUP BY creature_id, magie_id;

-- Résistances, vulnérabilités, immunités et sensibilités d'une créature, toutes provenances confondues (une ligne par fait) :
--   provenance 'capacite' : écrit dans une capacité de la créature (creature_capacite_resistance) ; source_id = capacite.id
--   provenance 'commune'  : écrit dans une capacité commune de son invocation (invocation_resistance) ; source_id = capacité commune
--   provenance 'element'  : règle « Élémentaire » des capacités communes (« Chaque créature possède la/les résistances magiques ainsi
--                           que la/les vulnérabilités magiques de son élément ») appliquée à CHAQUE magie de la marge du bloc, avec
--                           les listes de la table magie_resistance (cible_type 'magie' seulement) ; via_magie_id = la magie d'où vient
--                           la ligne. NE FAIT PAS la synthèse de deux magies : pour « Terre + Feu » on a les lignes de Terre ET
--                           celles de Feu, éventuellement contradictoires (Terre vulnérable au Feu, Feu résistante au Feu) ;
--                           le classeur ne dit pas comment on les combine (design.md §12, points ouverts). Seules les invocations
--                           dont les capacités communes nomment « Élémentaire » sont concernées (pas les marionettes).
-- PRIORITÉ : la source n'en donne une que pour les non-morts (« Élémentaire … (sauf capacité lui donnant autre chose) »). Une capacité
-- peut contredire la règle (Golem de verre : « résisantante contre le Feu » alors que la Terre est vulnérable au Feu) : les lignes
-- de provenance 'capacite' sont plus précises que celles de provenance 'element' ; le consommateur choisit (design.md §12, points ouverts).
CREATE VIEW v_creature_resistance AS
  SELECT ca.creature_id AS creature_id, r.sens AS sens, r.sens_brut AS sens_brut, r.cible_type AS cible_type,
         r.cible_magie_id AS cible_magie_id, r.cible_etat_id AS cible_etat_id, r.cible_degat AS cible_degat,
         r.cible_brut AS cible_brut, 'capacite' AS provenance, ca.id AS source_id, ca.npm_min AS npm_min,
         NULL AS via_magie_id
    FROM creature_capacite_resistance r JOIN creature_capacite ca ON ca.id = r.capacite_id
  UNION ALL
  SELECT c.id, r.sens, r.sens_brut, r.cible_type, r.cible_magie_id, r.cible_etat_id, r.cible_degat, r.cible_brut,
         'commune', r.capacite_commune_id, NULL, NULL
    FROM invocation_resistance r
    JOIN invocation_capacite_commune k ON k.id = r.capacite_commune_id
    JOIN creature c ON c.invocation_id = k.invocation_id
  UNION ALL
  SELECT DISTINCT c.id, mr.sens, NULL, 'magie', mr.cible_magie_id, NULL, NULL, mr.cible_brut,
         'element', k.id, NULL, mr.magie_id
    FROM creature c
    JOIN invocation_capacite_commune k ON k.invocation_id = c.invocation_id AND k.nom_cle = 'elementaire'
    JOIN invocation_bloc_magie bm ON bm.bloc_id = c.bloc_id
    JOIN magie_resistance mr ON mr.magie_id = bm.magie_id AND mr.cible_type = 'magie';

-- Coût d'invocation : il n'est PAS sur la carte, il est écrit sur le SORT qui invoque (colonnes « Coût » et « Coût secondaire », décisions R105 et R106 :
-- « 6 » et « Par NPM de la créature invoquée », « 5 » et « Par NPM de la créature invoquée. +1 Âme par NPM de la créature invoquée. », « 5 » et « Par NPM
-- de la créature invoquée. +10% Barrière » ; lus en une case par lib/bestiaire-db.mjs, lib/sort-cout.mjs#coutEnUneCase). Le commentaire du sort (sa colonne
-- remarque) précise que « chaque niveau de puissance de la créature invoqué double de le coût précédent ».
CREATE VIEW v_creature_cout_invocation AS
  SELECT c.id AS creature_id, i.id AS invocation_id, s.id AS sort_id, s.nom AS sort_nom,
         s.cout_brut AS cout_brut, s.cout_chakra AS cout_chakra, s.cout_ressource AS cout_ressource,
         s.cout_ressource_valeur AS cout_ressource_valeur, b.npm AS npm, s.cout_secondaire AS cout_secondaire
  FROM creature c
  JOIN invocation i ON i.id = c.invocation_id
  JOIN invocation_bloc b ON b.id = c.bloc_id
  JOIN sort s ON s.id = i.sort_id;

-- « Autre créature du bloc » (ligne de la page actuelle) : la ou les autres cartes du même bloc.
CREATE VIEW v_creature_meme_bloc AS
  SELECT a.id AS creature_id, b.id AS autre_creature_id
  FROM creature a JOIN creature b ON b.bloc_id = a.bloc_id AND b.id <> a.id;

-- Arme avec les valeurs « effectives » : portée écrite dans l'effet, sinon portée par défaut du type (BDD!AF de la fiche) ;
-- solidité de l'arme nue (2 crans de base, règle de l'onglet, corrigée par « 1 seul cran » / « ±1 cran » de l'effet : sans matériau ni amélioration),
-- jamais moins de 1 (décision R51 : « il est impossible de descendre à moins de 1 », sur la valeur fixée comme sur la valeur corrigée ; la même que
-- lib/arme-champs.mjs#durabiliteDeLArme, migration 0099). Ce plancher n'est plus qu'une sécurité : une arme a toujours au moins 1 cran propre
-- (décision R194 (1) : l'édition, l'API v1 et le rejeu refusent un effet qui en donnerait moins, lib/arme-champs.mjs#refusDesCransPropres,
-- serveur/edition.mjs#armesSansCranPropre) ; le plancher de R51 joue sur le total, arme + matériau + amélioration (R194 (2),
-- lib/arme-forge.mjs#forgerArme) ; libellés de famille et de type.
CREATE VIEW v_arme AS
  SELECT a.id, a.nom, f.nom AS famille, t.nom AS type, a.competence_brut, a.mains, a.cout_ro,
         COALESCE(a.de, t.de) AS de, COALESCE(a.bonus_degats, 0) AS bonus_degats_ou_0,
         a.bonus_degats,
         COALESCE(a.portee_min, t.portee_min) AS portee_min_effective,
         COALESCE(a.portee_max, t.portee_max) AS portee_max_effective,
         CASE WHEN a.portee_min IS NULL THEN 'type' ELSE 'effet' END AS portee_source,
         CASE WHEN COALESCE(a.solidite_fixee, k.valeur + COALESCE(a.solidite_delta, 0)) < 1 THEN 1
              ELSE COALESCE(a.solidite_fixee, k.valeur + COALESCE(a.solidite_delta, 0)) END AS solidite_sans_composition,
         a.ignore_ap, a.recharge, a.provenance, a.depart_possible, a.effet
  FROM arme a
  JOIN arme_famille f ON f.id = a.famille_id
  JOIN arme_type t ON t.id = a.type_id
  CROSS JOIN (SELECT valeur FROM regle_constante WHERE id = 'arme.solidite_base') k;

-- Le total de chaque tableau d'améliorations, calculé des niveaux (migration 0155, décision R380 : « ils se calculent » ; la ligne « TOTAL » des classeurs, texte
-- recopié dans l'ancienne table amelioration_total, n'est plus stockée). Une ligne par cible (lire avec ORDER BY ordre) ; une somme sans valeur est NULL, non 0.
-- cout_ro, cout_materiaux : le coût matériel des niveaux (R167 : cumulatif, la somme des lignes +1 à +10) ; gemmes_*, pieces_elementaires : le coût élémentaire
-- (cible 'arme' : le « total d'arme élémentaire » de l'ancienne table, 6 communes + 6 raffinées + 6 parfaites + 1 pièce élémentaire ; cible 'armure_elementaire' :
-- ses gemmes et sa pièce). La lecture du texte est au code (client/src/lib/arme-champs.mjs#totalDesAmeliorations, armure-champs.mjs).
CREATE VIEW v_amelioration_total AS
  SELECT c.id AS cible, c.ordre AS ordre, count(e.id) AS niveaux,
         sum(e.cout_ro) AS cout_ro, sum(e.cout_materiaux) AS cout_materiaux,
         sum(CASE WHEN e.cout_gemmes_qualite = 'commune' THEN e.cout_gemmes END) AS gemmes_communes,
         sum(CASE WHEN e.cout_gemmes_qualite = 'raffinee' THEN e.cout_gemmes END) AS gemmes_raffinees,
         sum(CASE WHEN e.cout_gemmes_qualite = 'parfaite' THEN e.cout_gemmes END) AS gemmes_parfaites,
         sum(e.cout_pieces_elementaires) AS pieces_elementaires
  FROM amelioration_cible c
  LEFT JOIN amelioration_equipement e ON e.cible = c.id
  GROUP BY c.id, c.ordre;

-- Objets à la ceinture (décision R81 ; page « Ceinture » /ressources/objets-a-la-ceinture/, onglet « Ceinture » de /ressources/equipement/ jusqu'au 2026-10-29) :
-- les objets du catalogue que la page liste parmi ceux qu'un personnage met dans les 3 emplacements de sa ceinture (guide « Fiche de personnage :
-- Accessoires et Ceinture », dont la liste est « non exhaustive » : « Voyez avec votre mj » ; section Ceinture dans la page « Inventaire/Sac à dos »
-- depuis la migration 0124, décision R272). Une ligne par objet, `famille` :
--   'fiole', 'philtre', 'remede', 'primitive', 'huile' : toutes les potions (table potion, famille de leur recette ; la panacée est un remède) ;
--   'contenant' : les carquois, sacs de bombes et sacs de pierres du matériel (« Les carquois, sac de bombe ou sac de pierre DOIVENT être mis dans la
--                 ceinture pour être utilisés ») : une ressource 'materiel' dont la clé du nom (normalize(nom)) écrit l'un d'eux ;
--   'baton'     : les bâtons magiques (onglet « Bâton magique » : « Ces objets peuvent être portés à la ceinture ou dans un emplacement d'arme pour que
--                 l'effet soit actif »).
-- `ressource_id` (potion, contenant) ou `baton_id` (bâton magique) : l'un des deux. Le bouclier n'en est pas (décision R82 : son emplacement est dans
-- l'armure). Le matériel que le guide cite aussi (briquet, torche, corde, kits) va à la ceinture mais n'est pas listé (décision R81 : il reste dans
-- « Composants »).
CREATE VIEW v_objet_ceinture AS
  SELECT p.famille AS famille, p.ressource_id AS ressource_id, CAST(NULL AS TEXT) AS baton_id
  FROM potion p
  UNION ALL
  SELECT 'contenant', r.id, CAST(NULL AS TEXT)
  FROM ressource r
  WHERE r.genre = 'materiel'
    AND (r.nom_cle LIKE '%carquois%' OR r.nom_cle LIKE '%sac-de-bombe%' OR r.nom_cle LIKE '%sac-de-pierre%')
  UNION ALL
  SELECT 'baton', CAST(NULL AS TEXT), b.id
  FROM baton_magique b;

-- Le moteur de la fiche, niveau par niveau : cumuls des dons du guide et valeurs par palier de la fiche.
--   *_cumul : somme des dons des niveaux <= niveau (un don NULL compte 0 dans la SOMME : c'est un calcul, pas une donnée)
--   caracteristiques_total / competence_naturel_max : seuil_niveau (formules de la fiche)
--   puissance_magique_max_guide : plus haute puissance écrite par le guide aux niveaux <= niveau
--   de_attributs_min_cumul / de_attributs_max_cumul : bornes des dés bonus des niveaux <= niveau (santé + chakra, décision R73) ; avec
--   points_attributs_cumul, la plage des gains de niveau à saisir (règle gains_niveau de v_personnage_controle)
CREATE VIEW v_niveau AS
SELECT n.niveau,
       n.xp_min,
       (SELECT MIN(s.xp_min) - 1 FROM niveau_global s WHERE s.niveau = n.niveau + 1) AS xp_max,
       SUM(COALESCE(n.points_competences, 0))          OVER w AS points_competences_cumul,
       SUM(COALESCE(n.points_attributs, 0))            OVER w AS points_attributs_cumul,
       SUM(COALESCE(n.caracteristiques_a_repartir, 0)) OVER w AS caracteristiques_a_repartir_cumul,
       SUM(COALESCE(n.maximum_naturel_bonus, 0))       OVER w AS maximum_naturel_bonus_cumul,
       SUM(COALESCE(n.niveaux_classe, 0))              OVER w AS niveaux_classe_cumul,
       SUM(COALESCE(n.niveaux_maitrise, 0))            OVER w AS niveaux_maitrise_cumul,
       SUM(CASE WHEN n.de_attributs_bonus IS NULL THEN 0 ELSE 1 END) OVER w AS des_attributs_cumul,
       SUM(COALESCE(n.de_attributs_min, 0))            OVER w AS de_attributs_min_cumul,
       SUM(COALESCE(n.de_attributs_max, 0))            OVER w AS de_attributs_max_cumul,
       (SELECT s.valeur FROM seuil_niveau s WHERE s.regle = 'caracteristiques_total'
         AND s.niveau_min <= n.niveau ORDER BY s.niveau_min DESC LIMIT 1) AS caracteristiques_total,
       (SELECT s.valeur FROM seuil_niveau s WHERE s.regle = 'competence_naturel_max'
         AND s.niveau_min <= n.niveau ORDER BY s.niveau_min DESC LIMIT 1) AS competence_naturel_max,
       MAX(n.puissance_magique) OVER w AS puissance_magique_max_guide
FROM niveau_global n
WINDOW w AS (ORDER BY n.niveau ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW);

-- Les textes de départ d'une classe, calculés d'après ses lignes typées (migration 0168) : « - » + la ligne de classe_maitrise_arme ou de classe_maitrise_armure,
-- jointes par un retour à la ligne ; l'inventaire : les objets d'un même rang joints par « OU », les rangs par une virgule ; le plafond de bouclier :
-- le plus grand classe_max des lignes d'armure (NULL sans ligne de bouclier).
CREATE VIEW v_classe_depart (classe_id, maitrise_arme, maitrise_armure, inventaire_depart, bouclier_classe_max) AS
  SELECT c.id,
         (SELECT group_concat('- ' || a.brut, char(10)) FROM (SELECT brut FROM classe_maitrise_arme WHERE classe_id = c.id ORDER BY rang) a),
         (SELECT group_concat('- ' || a.brut, char(10)) FROM (SELECT brut FROM classe_maitrise_armure WHERE classe_id = c.id ORDER BY rang) a),
         (SELECT group_concat(l.ligne, ', ')
            FROM (SELECT (SELECT group_concat(o.texte, ' OU ') FROM (SELECT texte FROM classe_objet_depart WHERE classe_id = c.id AND rang = r.rang ORDER BY option) o) AS ligne
                    FROM (SELECT DISTINCT rang FROM classe_objet_depart WHERE classe_id = c.id ORDER BY rang) r) l),
         (SELECT max(classe_max) FROM classe_maitrise_armure WHERE classe_id = c.id)
  FROM classe c;

-- Choix exclusifs, lus dans la mise en page (règle du propriétaire, client/src/lib/capacites.mjs) : deux capacités sont des alternatives quand
-- elles sont côte à côte sur la même ligne de l'onglet : deux colonnes sous la même bannière (nature 'choix'), les deux cartouches de spécialité
-- (nature 'specialite'), les trois colonnes de l'Archimage (specialite_id NULL). La relation est symétrique : une ligne par sens.
CREATE VIEW v_capacite_exclusive AS
  SELECT a.id AS capacite_id, b.id AS autre_id
  FROM capacite a
  JOIN capacite b ON b.classe_id = a.classe_id AND b.ligne = a.ligne AND b.nature = a.nature AND b.id <> a.id
  WHERE a.nature <> 'classe'
    AND (a.nature = 'specialite' OR COALESCE(a.specialite_id, '') = COALESCE(b.specialite_id, ''));

-- ====================================================================================================================
-- INDEX DES CLÉS ÉTRANGÈRES (hors `origine`) : toute clé étrangère est servie par un index (vérification à la suppression ou au changement du parent) ; les tables des fiches font exception.
-- Les clés étrangères clairsemées ont un index partiel « WHERE col IS NOT NULL ». `origine` n'est pas indexée : design.md §4.2. Tout autre index a sa requête : docs/sql/index-releve-0145.md.
-- ====================================================================================================================

CREATE INDEX accessoire_monture_materiau_fk ON accessoire_monture (materiau_id);

CREATE INDEX amelioration_cible_page_fk ON amelioration_cible (page_id);

CREATE INDEX armure_materiau_colonne_fk ON armure (materiau_colonne_id) WHERE materiau_colonne_id IS NOT NULL;

CREATE INDEX capacite_specialite_classe_fk ON capacite (specialite_id, classe_id) WHERE specialite_id IS NOT NULL;

CREATE INDEX classe_annexe_entree_magie_fk ON classe_annexe_entree (magie_id);

CREATE INDEX creature_bloc_invocation_fk ON creature (bloc_id, invocation_id);

CREATE INDEX creature_bonus_npm_caracteristique_fk ON creature_bonus_npm (caracteristique_id) WHERE caracteristique_id IS NOT NULL;

CREATE INDEX creature_capacite_resistance_cible_degat_fk ON creature_capacite_resistance (cible_degat) WHERE cible_degat IS NOT NULL;

CREATE INDEX creature_capacite_resistance_cible_etat_fk ON creature_capacite_resistance (cible_etat_id) WHERE cible_etat_id IS NOT NULL;

CREATE INDEX creature_capacite_resistance_cible_magie_fk ON creature_capacite_resistance (cible_magie_id) WHERE cible_magie_id IS NOT NULL;

CREATE INDEX invocation_resistance_cible_degat_fk ON invocation_resistance (cible_degat) WHERE cible_degat IS NOT NULL;

CREATE INDEX invocation_resistance_cible_etat_fk ON invocation_resistance (cible_etat_id) WHERE cible_etat_id IS NOT NULL;

CREATE INDEX invocation_resistance_cible_magie_fk ON invocation_resistance (cible_magie_id) WHERE cible_magie_id IS NOT NULL;

CREATE INDEX kit_alchimie_niveau_fk ON kit_alchimie (niveau_id);

CREATE INDEX magie_ethnie_secondaire_ethnie_fk ON magie_ethnie_secondaire (ethnie_id);

CREATE INDEX metier_test_carac_2_fk ON metier (test_carac_2_id) WHERE test_carac_2_id IS NOT NULL;

CREATE INDEX metier_test_carac_1_fk ON metier (test_carac_1_id) WHERE test_carac_1_id IS NOT NULL;


CREATE INDEX potion_niveau_fk ON potion (niveau_id);

CREATE INDEX arme_elementaire_type_competence_fk ON arme_elementaire_type_competence (competence_id);

CREATE INDEX arme_elementaire_arme ON arme_elementaire (arme_id);

CREATE INDEX maitrise_arme_part_sauf_famille_fk ON maitrise_arme_part (sauf_arme_famille_id) WHERE sauf_arme_famille_id IS NOT NULL;

CREATE INDEX maitrise_arme_part_choix_sauf_fk ON maitrise_arme_part (choix_sauf_arme_famille_id) WHERE choix_sauf_arme_famille_id IS NOT NULL;

CREATE INDEX monstre_attaque_type_type_fk ON monstre_attaque_type (type);

CREATE INDEX monstre_espece_groupe_fk ON monstre_espece (groupe_id) WHERE groupe_id IS NOT NULL;

CREATE INDEX monstre_espece_type_fk ON monstre_espece (type_id) WHERE type_id IS NOT NULL;

CREATE INDEX monstre_espece_alignement_fk ON monstre_espece (alignement_id) WHERE alignement_id IS NOT NULL;

CREATE INDEX posture_critique_competence_fk ON posture_critique (competence_id);

CREATE INDEX type_degats_magie_fk ON type_degats (magie_id) WHERE magie_id IS NOT NULL;

CREATE INDEX type_degats_mot_cle_fk ON type_degats (mot_cle_id) WHERE mot_cle_id IS NOT NULL;

-- Les familles proposées à chaque point d'une part 'choix' (R148 à R151), calculées (migration 0167 ; la table maitrise_arme_part_famille, 1 020 lignes pour
-- 19 jeux de familles, est retirée) : la base de la part (`choix_base`) lue dans arme_famille (maîtrisable, et catégorie quand la base en est une : R127), moins
-- `choix_sauf_arme_famille_id` (R138) ; pour `liste`, les lignes de maitrise_arme_part_liste. Une famille créée sur le site (R159) y entre d'office quand sa
-- catégorie ou la base `toutes` le veut. Jamais ARME DE MONSTRES (maîtrisable = 0 : R45). Une famille hors de cette liste est signalée (règle
-- maitrise_hors_choix de v_personnage_controle). Une seule requête, sans UNION : le lecteur la joint par (part, famille) en deux recherches par clé.
CREATE VIEW v_maitrise_arme_part_famille (part_id, arme_famille_id) AS
  SELECT m.id, f.id
  FROM maitrise_arme_part m
  JOIN arme_famille f
  WHERE m.genre = 'choix'
    AND CASE WHEN m.choix_base = 'liste'
             THEN EXISTS (SELECT 1 FROM maitrise_arme_part_liste l WHERE l.part_id = m.id AND l.arme_famille_id = f.id)
             ELSE f.maitrisable = 1 AND (m.choix_base = 'toutes' OR f.categorie = m.choix_base) AND f.id IS NOT m.choix_sauf_arme_famille_id
        END;

-- ====================================================================================================================
-- 13. PERSONNAGES : les vraies fiches (joueurs et prétirés), les groupes de jeu et la visibilité (saisie, jamais importée ; migration 0011)
-- Une fiche = les CHOIX du joueur, rangés comme sur la « Fiche personnage Maverick Auto V15.2.2 » (onglet Personnage, cellules citées) ; tout ce
-- que la fiche CALCULE (niveau global, niveaux de classe, santé, chakra, barrière, initiative, totaux de compétences, résistances…) est recalculé
-- depuis les règles de la base et n'est jamais stocké : une règle corrigée corrige toutes les fiches. Les vues v_personnage_niveau et
-- v_personnage_controle en donnent la première part ; le reste viendra du moteur pur (client/src/lib/, docs/feuille-de-route.md).
-- Qui voit quelle fiche (demande du propriétaire) : v_personnage_visible ; les groupes de jeu (one-shot ou campagne) : groupe, groupe_membre.
-- Ces tables n'ont ni `origine` ni `source_ref` (rien n'est importé) ni `remarque` (réservée aux entités des classeurs) ; elles restent VIDES dans un extrait :
-- les fiches réelles vivent dans la base du serveur, pas dans git (docs/character-generator.md, « Fiches dans la base »).
-- Les images de la galerie et leur auteur (décision R445) : galerie_image, galerie_lien, galerie_fichier.
-- Instants : texte ISO 8601 en UTC ('2026-10-09T14:03:00Z'), portable tel quel vers PostgreSQL.
-- ====================================================================================================================

-- Personne qui s'est connectée au site, toujours par Discord (décision R310, migration 0132 ; plus de compte local : docs/feuille-de-route.md, E7).
-- On ne garde que ce que dit R310 (5) : l'identifiant Discord (immuable), le nom affiché, l'avatar et la bannière, la date d'arrivée sur le serveur et le
-- niveau ; jamais l'e-mail, ni les serveurs, ni les connexions, ni les rôles Discord bruts, ni de mot de passe ou de jeton. Le service réécrit la ligne à
-- chaque connexion. Le niveau dit aussi qui voit quelle fiche (décision R318, migration 0134 : v_personnage_visible).
CREATE TABLE utilisateur (
  id                     TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),   -- identifiant stable du site, jamais réutilisé
  discord_id             TEXT    NOT NULL UNIQUE CHECK (length(discord_id) > 0 AND discord_id NOT GLOB '*[^0-9]*'),   -- « snowflake » Discord (`id`), chiffres seuls
  nom_affichage          TEXT    NOT NULL CHECK (length(nom_affichage) > 0),   -- surnom sur le serveur, sinon `global_name`, sinon `username` (R310 (5))
  cree_le                TEXT    NOT NULL CHECK (cree_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- première connexion
  niveau                 TEXT    NOT NULL CHECK (niveau IN ('observateur', 'joueur', 'mj', 'createur')),   -- R310 (2), recalculé à chaque connexion
  avatar_url             TEXT    NOT NULL CHECK (avatar_url GLOB 'https://cdn.discordapp.com/?*'),   -- image complète : celle du serveur, sinon du compte, sinon
                                                                                                    -- l'avatar par défaut ; chargée par le navigateur
  banniere_url           TEXT    CHECK (banniere_url IS NULL OR banniere_url GLOB 'https://cdn.discordapp.com/?*'),   -- de même ; NULL = pas de bannière
  serveur_rejoint_le     TEXT    CHECK (serveur_rejoint_le IS NULL OR serveur_rejoint_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- `joined_at` du membre, tronqué à la
                                                                                                    -- seconde ; NULL hors du serveur
  derniere_connexion_le  TEXT    NOT NULL CHECK (derniere_connexion_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- date du niveau affiché
  version_session        INTEGER NOT NULL DEFAULT 0 CHECK (version_session >= 0)   -- numéro de version des sessions du compte (R357) : le cookie de session le porte ;
                                                                                          -- un cookie d'une autre version est refusé ; il monte pour retirer une personne seule
) STRICT;

-- Rôles d'un utilisateur, cumulables : 'mj', 'editeur' (modifie les règles), 'admin'. Rien ne l'écrit ni ne la lit plus : depuis la décision R318
-- (migration 0134), la visibilité des fiches suit utilisateur.niveau (v_personnage_visible), plus ces rôles. La table reste, vide.
CREATE TABLE utilisateur_role (
  utilisateur_id  TEXT    NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
  role            TEXT    NOT NULL CHECK (role IN ('mj', 'editeur', 'admin')),
  PRIMARY KEY (utilisateur_id, role)
) STRICT, WITHOUT ROWID;

-- Une fiche de personnage : le haut de l'onglet Personnage (identité, magies, alignement, bourse, expérience) et les choix uniques.
-- Trois natures (demande du propriétaire ; R313 (2), migration 0190) : la fiche d'un JOUEUR, qu'il crée pour son personnage (visible de lui seul et des comptes
-- Créateur, sauf ce qu'il ouvre : visibilité, partage, inscription dans un groupe) ; le PRÉTIRÉ, qui n'appartient à personne et que tout le monde voit ;
-- la fiche DÉTACHÉE, celle d'un joueur dont le compte a été effacé : gardée, sans propriétaire, avec sa visibilité (« privée » : seuls les Créateurs la voient),
-- et jamais inscrite dans un groupe (déclencheurs de groupe_membre).
CREATE TABLE personnage (
  id                    TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),   -- identifiant stable, jamais réutilisé (un personnage renommé le garde)
  nature                TEXT    NOT NULL CHECK (nature IN ('joueur', 'pretire', 'detachee')),
  proprietaire_id       TEXT    REFERENCES utilisateur(id),   -- joueur qui l'a créée ; NULL pour un prétiré et une fiche détachée, jamais pour une fiche de joueur
  visibilite            TEXT    NOT NULL CHECK (visibilite IN ('privee', 'mj', 'tous')),
                                                    -- menu « Visible par » (R318) : qui la voit EN PLUS du propriétaire, des comptes de niveau 'createur',
                                                    -- des membres des groupes où elle est inscrite et des utilisateurs désignés (personnage_partage) :
                                                    -- 'privee' personne d'autre (« Privé »), 'mj' les niveaux 'mj' et 'createur' (« MJ »), 'tous' les
                                                    -- niveaux 'joueur', 'mj' et 'createur' (« Tous », jamais l'Observateur) ; toujours 'tous' pour un
                                                    -- prétiré, que le service ouvre en plus à tout visiteur (R307) ; calcul : v_personnage_visible
  nom                   TEXT    NOT NULL CHECK (length(nom) > 0),   -- « NOM » (F1)
  surnom                TEXT,                         -- « Surnom » (P1)
  lieu_origine          TEXT,                         -- « Lieu origine » (F3)
  race_id               TEXT    REFERENCES race(id),  -- « RACE » (I2) ; NULL tant que la fiche ne l'a pas choisie (contrôle race_manquante)
  ethnie_id             TEXT    REFERENCES ethnie(id),   -- don racial de la ligne « R » (C40, onglet « Bonus Race ») : l'ethnie, de la race choisie
  magie_innee_id        TEXT    REFERENCES magie(id), -- « Magie inn » (S2)
  magie_acquise_id      TEXT    REFERENCES magie(id), -- « Magie acq » (S3) ; NULL = pas de magie acquise (facultative, guide « Personnage »)
  caracteristique_magie_id TEXT REFERENCES caracteristique(id),   -- point de caractéristique de la magie innée quand elle ne le fixe pas
                                                    -- (magie.caracteristique_id NULL : Potentiel Illimité, « AU CHOIX ou ALEATOIRE ») ; NULL sinon
  metier_id             TEXT    REFERENCES metier(id),   -- don de la ligne « M » (C41, « Métier ? ») ; NULL = sans métier
  mode_classe           TEXT    NOT NULL CHECK (mode_classe IN ('mono', 'bi')),   -- « Mono classe » / « Bi classe » (BDD!K26) : figé à la création
                                                    -- (la fiche le fige dès 201 XP) ; règle de progression : décision R2
  xp                    INTEGER NOT NULL CHECK (xp >= 0),   -- « TOTAL XP » (S11) ; le niveau global s'en déduit (v_personnage_niveau)
  alignement_loyal      INTEGER NOT NULL CHECK (alignement_loyal >= 0),       -- scores L, C, B, M (L5:O5, guide « Alignement ») ;
  alignement_chaotique  INTEGER NOT NULL CHECK (alignement_chaotique >= 0),   -- le libellé (« Neutre Pur »…, I4) se calcule
  alignement_bon        INTEGER NOT NULL CHECK (alignement_bon >= 0),
  alignement_mauvais    INTEGER NOT NULL CHECK (alignement_mauvais >= 0),
  bourse_pp             INTEGER NOT NULL CHECK (bourse_pp >= 0),   -- « Bourse » : Précieuse (I6), Or (N6), Fer (T6) = monnaie 'pp', 'ro', 'rf'
  bourse_ro             INTEGER NOT NULL CHECK (bourse_ro >= 0),
  bourse_rf             INTEGER NOT NULL CHECK (bourse_rf >= 0),
  ambidextrie           INTEGER NOT NULL CHECK (ambidextrie IN (0, 1)),   -- case « Ambidextrie » (AU8)
  bouclier_classe_id    TEXT    REFERENCES bouclier_classe(id),   -- « Nom Bouclier » (AA26) : la forme du bouclier (Bocle, Targe…) ; ses matériaux sont
                                                    -- dans personnage_bouclier_materiau ; son amélioration et sa solidité du moment : bouclier_amelioration_id, bouclier_solidite
  -- État en jeu (valeurs courantes ; les maximums se calculent). NULL = non suivi (au maximum).
  sante_actuelle        INTEGER,
  chakra_actuel         INTEGER CHECK (chakra_actuel IS NULL OR chakra_actuel >= 0),
  barriere_actuelle     INTEGER CHECK (barriere_actuelle IS NULL OR barriere_actuelle >= 0),
  corruption            INTEGER CHECK (corruption IS NULL OR corruption >= 0),   -- « Corruption » (K15), guide « Attributs »
  barre4_actuelle       INTEGER CHECK (barre4_actuelle IS NULL OR barre4_actuelle >= 0),   -- Sang / Âme, la « 4ème barre » (A15:F15)
  notes                 TEXT,                         -- « NOTE » (BA53)
  evenements            TEXT,                         -- « ÉVÉNEMENTS » (B71)
  cree_le               TEXT    NOT NULL CHECK (cree_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  modifie_le            TEXT    NOT NULL CHECK (modifie_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z' AND modifie_le >= cree_le),
  posture_id            TEXT    REFERENCES posture(id),   -- posture du moment (sélecteur des 6 postures de la page /fiche/, demande du propriétaire ;
                                                    -- migration 0027) ; NULL = aucune choisie
  -- Gains de niveau (décision R73, migration 0045) : deux totaux, la santé et le chakra gagnés par les niveaux atteints (15 points d'attributs par
  -- niveau à partir du 2, plus le dé bonus des niveaux qui en donnent un), que la fiche auto ajoute à la main dans la formule de F14/M14 (« +0 ») ;
  -- leur somme est contrôlée (règle gains_niveau de v_personnage_controle). Plus de détail niveau par niveau : « Les bonus de chakra / santé par
  -- niveau ne devraient pas être un niveau à part. »
  gains_sante           INTEGER NOT NULL DEFAULT 0 CHECK (gains_sante >= 0),
  gains_chakra          INTEGER NOT NULL DEFAULT 0 CHECK (gains_chakra >= 0),
  -- Armure portée (décision R165, migration 0080 ; avant, R95, migration 0055) : UNE armure, de base OU élémentaire, jamais les deux (règle
  -- armure_double de v_personnage_controle). Armure de base : armure_id, une armure complète (une armure ne se fabrique plus pièce par pièce, décision
  -- R93 ; « Nom Armure » AD21 de la fiche auto), et son amélioration armure_amelioration_id (AT20, cible 'armure') ; jamais une armure « Familier »,
  -- gardée pour de futures fiches de familier (règle armure_familier). Armure élémentaire : une armure transformée par une pièce élémentaire, qui n'a
  -- plus rien de l'armure d'origine (R99, R165) : armure_elementaire_id, et son amélioration armure_amelioration_elementaire_id (+1 à +5, cible
  -- 'armure_elementaire') ; d'une magie innée ou acquise du personnage (règle armure_magie_absente ; aucune pour le Potentiel Illimité, qui n'en a
  -- pas). Le poids portable (R165 : Maîtrise Armures des classes, dons, Nain, Lamia, Potentiel Illimité) se calcule dans la page (lib/fiche-moteur.mjs),
  -- pas ici. La solidité du moment de ses parties : personnage_armure_partie. NULL = pas d'armure (ou pas d'amélioration). Jusqu'à 0080,
  -- armure_elementaire_id était l'« élément » posé sur armure_id (R95) : une fiche qui porte les deux est une fiche d'avant, que la migration 0080 et la
  -- base vivante convertissent (l'élément devient l'armure, avec son amélioration ; l'armure d'origine notée, datée, dans `notes`).
  armure_id             TEXT    REFERENCES armure(id),
  armure_amelioration_id TEXT   REFERENCES amelioration_equipement(id),
  armure_elementaire_id TEXT    REFERENCES armure_elementaire(id),
  armure_amelioration_elementaire_id TEXT REFERENCES amelioration_equipement(id),
  -- Bouclier porté (décision R481, comme la page Boucliers /ressources/bouclier/) : la forme (bouclier_classe_id, plus haut) et ses matériaux
  -- (personnage_bouclier_materiau) donnent son AP, son AM, son prix, sa solidité et son poids (lib/armure-forge.mjs#forgerBouclier) ; son amélioration
  -- +1 à +5 (cible 'bouclier' : AP et crans de solidité) ; `bouclier_solidite` : sa solidité du moment, de 0 (cassé) au maximum (celui des matériaux et
  -- les crans de l'amélioration, calculé par la page, pas ici), NULL = à son maximum.
  bouclier_amelioration_id TEXT REFERENCES amelioration_equipement(id),
  bouclier_solidite     INTEGER CHECK (bouclier_solidite IS NULL OR bouclier_solidite >= 0),
  -- Magie de la posture Symbiose (décision R100, migration 0061 : « Quand vous avez 2 magies, 1 de ces magies doit être désactivée temporairement ») :
  -- choisie sur la case de la posture quand le personnage a deux magies (avec une seule, c'est elle : la page ne l'écrit pas) ; gardée quand la
  -- posture change. Contrôlée par la règle symbiose_magie de v_personnage_controle (une magie du personnage, pas le Potentiel Illimité).
  symbiose_magie_id     TEXT    REFERENCES magie(id),
  -- NM donnés par le MJ (décision R118, migration 0066 : « Les NM du MJ seront noté à coté de la limit de NM et vaudront donc pour toute la fiche ») :
  -- ils s'ajoutent aux NM gagnés par les niveaux (v_niveau.niveaux_maitrise_cumul), sans être liés à un sort ; contrôlés par les règles sort_nm_max et
  -- sorts_nm_total de v_personnage_controle. Jusqu'à 0066, ils se notaient sort par sort (personnage_sort.nm_cadeau, décision R26).
  nm_mj                 INTEGER NOT NULL DEFAULT 0 CHECK (nm_mj >= 0),   -- NM donnés par le MJ, pour toute la fiche (R118)
  -- Mode Hyper et Mode Hyper 100 % du moment (décision R172, migration 0084) : deux cases activables comme une posture (posture_id), à côté des postures
  -- de la page /fiche/ ; 1 = actif. Le Mode Hyper 100 % n'est actif qu'avec le Mode Hyper (contrainte nommée personnage_mode_hyper_100_avec_mode_hyper :
  -- le Mode Hyper décoché le décoche). Les niveaux qui les débloquent (2 et 10) sont des règles, lues par lib/fiche-moteur.mjs#modeHyperDe, pas ici.
  -- mode_hyper_semaine : le compteur « une fois par semaine », les utilisations qui restent dans la semaine du jeu, consommé à l'activation et remonté
  -- seulement à la main (R172) ; NULL = non suivi, au maximum, comme les jauges du moment (sante_actuelle…). Le dépassement de durée (R161) n'est pas
  -- appliqué.
  mode_hyper            INTEGER NOT NULL DEFAULT 0 CHECK (mode_hyper IN (0, 1)),
  mode_hyper_100        INTEGER NOT NULL DEFAULT 0 CHECK (mode_hyper_100 IN (0, 1))
                          CONSTRAINT personnage_mode_hyper_100_avec_mode_hyper CHECK (mode_hyper_100 = 0 OR mode_hyper = 1),
  mode_hyper_semaine    INTEGER CHECK (mode_hyper_semaine IS NULL OR mode_hyper_semaine >= 0),
  -- biographie : le lore du personnage, écrit par son joueur, en Markdown restreint que le service vérifie ; NULL : aucune (jamais de texte vide). La limite
  -- d'une page A4 est mesurée par la page /fiche/ ; ce CHECK n'est qu'un garde-fou, en caractères (balisage et références d'images compris).
  biographie            TEXT CONSTRAINT personnage_biographie_longueur CHECK (biographie IS NULL OR length(biographie) BETWEEN 1 AND 6000),
  -- « Sexe » de l'onglet Identité, facultatif (décision R511, migration 0200) : il décide du type du coup de patte de l'Anansi (F : estoc, M : frappe).
  sexe                  TEXT CHECK (sexe IN ('F', 'M')),
  CHECK ((nature = 'joueur') = (proprietaire_id IS NOT NULL)),   -- seule la fiche d'un joueur a un propriétaire ; un prétiré et une fiche détachée n'en ont pas
  CHECK (nature <> 'pretire' OR visibilite = 'tous'),         -- « Les prétirés sont visibles par tous »
  CHECK (magie_acquise_id IS NULL OR magie_acquise_id <> magie_innee_id)
) STRICT;

CREATE INDEX personnage_proprietaire ON personnage (proprietaire_id) WHERE proprietaire_id IS NOT NULL;   -- « mes personnages »

-- Portrait d'une fiche (demande du propriétaire, migration 0031 ; migration 0183, relecture du 2026-12-14, F12 : avant, quatre colonnes de personnage) :
-- l'image choisie, réduite par la page /fiche/ (`image`, data URL WebP ou JPEG, 700 000 caractères au plus), et son cadrage, pour la recadrer plus tard :
-- centre du cadre carré dans l'image (`x`, `y`, de 0 à 1) et `zoom` (de 1 à 4), NULL tant que l'image n'a pas été cadrée. Une ligne par fiche qui a une
-- image ; sans ligne, le logo. Table à rowid : la ligne porte une grosse image. Le portrait du bestiaire (monstre, monstre_espece) reste dans sa table.
CREATE TABLE personnage_portrait (
  personnage_id TEXT NOT NULL PRIMARY KEY REFERENCES personnage(id) ON DELETE CASCADE,
  image         TEXT NOT NULL CHECK (image GLOB 'data:image/*' AND length(image) <= 700000),
  x             REAL CHECK (x IS NULL OR x BETWEEN 0 AND 1),
  y             REAL CHECK (y IS NULL OR y BETWEEN 0 AND 1),
  zoom          REAL CHECK (zoom IS NULL OR zoom BETWEEN 1 AND 4)
) STRICT;

-- Dieux choisis par le personnage (« Dieu choisi », S5) : une ligne par dieu, dans l'ordre de `rang`, un dieu au plus une fois par fiche ; aucune ligne :
-- rien de choisi (« Pas de Dieu choisi » est un dieu de la table `dieu`, donc une ligne). Quelles réponses restent seules : le service. Le dieu inné se
-- déduit de la magie innée (magie_dieu), il n'est pas stocké.
CREATE TABLE personnage_dieu (
  personnage_id TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  dieu_id       TEXT    NOT NULL REFERENCES dieu(id),
  rang          INTEGER NOT NULL CHECK (rang >= 1),
  PRIMARY KEY (personnage_id, dieu_id),
  UNIQUE (personnage_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_dieu_dieu ON personnage_dieu (dieu_id);   -- « les fiches qui ont ce dieu » (retrait d'un dieu, R42)

-- Images de la biographie d'une fiche, une ligne par image ; le texte (personnage.biographie) la cite par `empreinte` (lib/portrait.mjs#empreinte de la
-- data URL). La même image citée deux fois n'a qu'une ligne. Le nombre d'images au plus par fiche se vérifie dans le service : une image déposée avant
-- l'enregistrement du texte peut y être en plus de celles qu'il cite encore.
CREATE TABLE personnage_biographie_image (
  personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  empreinte     TEXT NOT NULL CHECK (length(empreinte) = 16 AND empreinte NOT GLOB '*[^0-9a-f]*'),
  image         TEXT NOT NULL CHECK (image GLOB 'data:image/*' AND length(image) <= 300000),
  PRIMARY KEY (personnage_id, empreinte)
) STRICT;

-- Utilisateurs à qui le propriétaire montre sa fiche en plus de sa visibilité (« un utilisateur spécifique », plusieurs possibles).
CREATE TABLE personnage_partage (
  personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  utilisateur_id  TEXT    NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
  PRIMARY KEY (personnage_id, utilisateur_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_partage_utilisateur ON personnage_partage (utilisateur_id);   -- « les fiches qu'on m'a montrées »

-- Classes du personnage : « CLASSE » 1 (A9) et 2 (A11), chacune avec sa spécialité (I9, I11 : choisie au niveau de classe 10). Les niveaux de classe
-- se déduisent de l'XP et du mode (v_personnage_niveau), ils ne sont pas stockés.
CREATE TABLE personnage_classe (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  rang           INTEGER NOT NULL CHECK (rang IN (1, 2)),
  classe_id      TEXT    NOT NULL REFERENCES classe(id),
  specialite_id  TEXT,                                -- NULL tant qu'elle n'est pas choisie
  PRIMARY KEY (personnage_id, rang),
  UNIQUE (personnage_id, classe_id),
  FOREIGN KEY (specialite_id, classe_id) REFERENCES specialite (id, classe_id)   -- une spécialité de CETTE classe
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_classe_classe ON personnage_classe (classe_id);

-- Spécialisation magique choisie (décision R236, migration 0118) : une ligne par magie de la fiche dont la spécialisation est choisie ; aucune ligne =
-- pas encore choisie. Seul le bi-magie choisit (R236 (3) : une par magie) ; le mono-magie a les deux (R236 (2)) et le Potentiel Illimité les sorts des
-- deux spécialisations de chaque magie (R236 (7)) : une ligne de leur fiche est gardée, sans effet. Le choix reste modifiable (R236 (6), comme
-- personnage_classe.specialite_id). Contrôlé par v_personnage_controle (sort_hors_specialisation, specialisation_hors_magie).
CREATE TABLE personnage_specialisation_magie (
  personnage_id      TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  magie_id           TEXT    NOT NULL REFERENCES magie(id),
  specialisation_id  TEXT    NOT NULL,
  PRIMARY KEY (personnage_id, magie_id),
  FOREIGN KEY (specialisation_id, magie_id) REFERENCES magie_specialisation (id, magie_id)   -- une spécialisation de CETTE magie
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_specialisation_magie_specialisation ON personnage_specialisation_magie (specialisation_id);

-- Valeur de base de chaque caractéristique (E18, M18, U18, E19, M19, U19), choisie dans les bornes de la race (v_race_carac_borne) ; le total suit
-- seuil_niveau 'caracteristiques_total' (décision R3 : exactement). Le point de la magie innée (G18…) et les bonus d'accessoires se calculent.
CREATE TABLE personnage_caracteristique (
  personnage_id      TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  caracteristique_id TEXT    NOT NULL REFERENCES caracteristique(id),
  base               INTEGER NOT NULL CHECK (base >= 1),
  croix              INTEGER NOT NULL CHECK (croix BETWEEN 0 AND 2),   -- croix sous la caractéristique (cases H18, I18…), décision R19 : handicap ou malus
                                                    -- (blessure grave, trauma, maladie, mauvaise nuit) ; 1 = −20 % à tout test de la caractéristique,
                                                    -- 2 = ses compétences ne sont plus utilisables (regle_constante 'competence.croix_1_malus', 'competence.croix_2_malus')
  PRIMARY KEY (personnage_id, caracteristique_id)
) STRICT, WITHOUT ROWID;

-- Points de compétence : « Nat. » (naturel, budget de niveau_global, plafond seuil_niveau 'competence_naturel_max'). L'« Acquis » ne se saisit plus
-- (décision R104, migration 0062 : il se calcule, de l'entraînement, des dons, du métier et des accessoires, au plus 5 par point de caractéristique),
-- ni le total (K22…). Compétence absente = 0.
CREATE TABLE personnage_competence (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  competence_id  TEXT    NOT NULL REFERENCES competence(id),
  naturel        INTEGER NOT NULL CHECK (naturel >= 0),
  PRIMARY KEY (personnage_id, competence_id)
) STRICT, WITHOUT ROWID;

-- « Entraînement » (L42 du modèle ordinateur ; décision R104, migration 0062, qui remplace personnage.entrainement, un texte libre : décision R71) :
-- des lignes qu'on ajoute, chacune un entraînement de compétence — la compétence et ses points (« Vous ne pouvez monter que 15 compétences maximum
-- grâce à cette case et à hauteur maximum 10% de bonus » : constantes entrainement.competences_max, entrainement.bonus_max_pct, contrôlées par
-- v_personnage_controle), qui s'ajoutent à l'Acquis — ou un texte libre (« dons évènementiels »). Les livres de sort sont dans personnage_livre_sort
-- (décision R169, migration 0082 ; jusque-là la colonne personnage_sort.nm_livre) ; la page les montre avec l'entraînement (le curseur de NM d'un sort
-- choisi qui a son livre part de 1 : R118).
CREATE TABLE personnage_entrainement (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  rang           INTEGER NOT NULL CHECK (rang >= 1),
  competence_id  TEXT    REFERENCES competence(id),
  valeur         INTEGER CHECK (valeur >= 0),
  texte          TEXT,
  PRIMARY KEY (personnage_id, rang),
  CHECK ((competence_id IS NOT NULL AND valeur IS NOT NULL AND texte IS NULL)
      OR (competence_id IS NULL AND valeur IS NULL AND texte IS NOT NULL AND length(trim(texte)) > 0))
) STRICT, WITHOUT ROWID;

CREATE UNIQUE INDEX personnage_entrainement_competence ON personnage_entrainement (personnage_id, competence_id) WHERE competence_id IS NOT NULL;

-- Acquis à choisir (décision R104 : « Armes légères ou lourdes » dans le texte d'un don devient un choix du tiroir) : pour un don débloqué de la fiche
-- (capacite.id ou race_don.id, `source` : pas de clé étrangère, un don disparu laisse un choix sans effet, que la page retire) et le rang de ce choix
-- dans son texte (lib/acquis-texte.mjs, 1 = le premier), la compétence retenue (`valeur` NULL : le bonus du don), ou, pour « 10% de compétence en
-- acquis à répartir au choix », chaque compétence et ses points (`valeur`, leur somme au plus le bonus : la page le garde).
-- « +N% de la compétence de l'arme choisie » (décision R119 : « La classe choisi une maîtrise pour une arme. C'est cette arme qui détermine le bonus. En
-- cas d'arme qui peu tout aussi bien avoir des armes lourdes et légère, ça reste au choix. » ; Tueur Flétrisseur et Sicaire, Mage Bleu Mage saphir, Mage
-- Vert Mage émeraude et Mage jade, Barde Ménestrel) : l'arme du bonus est la famille choisie pour la ligne `au_choix` de la classe du don
-- (personnage_maitrise_choix, décision R152 : « Un seul choix », migration 0076, qui retire la colonne arme_famille_id posée par 0067 : elle doublait ce
-- choix) ; `competence_id` est la compétence qui reçoit le bonus, celle de l'arme (R48 : arme.competence_brut), au choix quand l'arme peut être lourde
-- ou légère (R119, R126). Le choix d'une compétence est celui d'un don, comme « X ou Y » : une ligne, `valeur` NULL.
CREATE TABLE personnage_acquis_choix (
  personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  source          TEXT    NOT NULL CHECK (length(source) > 0),
  rang            INTEGER NOT NULL CHECK (rang >= 1),
  competence_id   TEXT    NOT NULL REFERENCES competence(id),
  valeur          INTEGER CHECK (valeur >= 1),
  PRIMARY KEY (personnage_id, source, rang, competence_id)
) STRICT, WITHOUT ROWID;

-- Résistance à choisir (décision R124, migration 0069) : Drakos orange, tableau « Écaille draconique » de l'onglet de la race, colonne « +1 cran de
-- résistance » : « Au choix parmi les autres » = « au choix entre les bonus de compétence listés des autres possiblité, pareil pour les résistance » ;
-- les deux choix de la ligne sont indépendants (« Tu peux en avoir un avec +5% Ruse et résisstance Poison »). La compétence (« 5% parmi les autres »)
-- est un choix d'acquis (personnage_acquis_choix) ; la résistance, un choix à part, sur le même modèle : la source du choix (`source` : celle de
-- personnage_acquis_choix, pour la ligne d'une ethnie dans le tableau de dons de sa race l'identifiant que la fiche lui donne, `<race>#tableau:<ethnie>` ;
-- pas de clé étrangère, une source disparue laisse un choix sans effet, que la page retire), le rang de ce choix de résistance dans la source (1 = le
-- premier) et l'altération d'état retenue, +1 cran. Les options sont les résistances des autres lignes du tableau (race_don_tableau_cellule, que
-- ethnie_resistance type déjà pour leurs ethnies : 13 altérations, de Saignement à Peur), lues par la fiche, jamais écrites ici ; une seule résistance
-- par choix (clé primaire).
-- Résistance à une magie au choix (décision R137, migration 0071 : « Q43: Oui ») : Ocultomancien « Résilience » (« Augmente de 1 cran la résistance à
-- une magie au choix », Arcane et Corruption comprises depuis R346 (3) ; source = l'identifiant du don, capacite.id) et Anansi d'Arcane (« 1 cran de
-- résistance sur une magie aléatoire (sauf arcane et corruption) et son altération d'état », source = race_don.id) : la magie choisie ou tirée
-- (`magie_id`), dont l'altération d'état (etat_magie) se lit dans les règles quand le don l'écrit, jamais gardée ici. Une ligne retient une altération
-- (`etat_id`) ou une magie (`magie_id`), jamais les deux ni aucune.
-- Flagelleur au Potentiel Illimité (décision R163 : « A chaque choix de don, tu choisi la résistance / altération associée », « Les 14 magies ») :
-- « Punis-moi ... » et « ... plus fort ! » (source = capacite.id, rang 1) retiennent une magie hors PI (`magie_id`), qui tient lieu de magie innée
-- pour ces deux dons seulement ; le choix est retiré par la page et l'import du tableur quand la magie innée n'est plus le Potentiel Illimité
-- (lib/fiche-moteur.mjs#resistanceChoixValables), ni la base ni le service ne le retirent : une ligne restée est ignorée par le moteur (comme R137).
-- Vulnérabilité réduite (décision R505) : Ocultomancien « Adaptation » (« Réduit de 1 cran une vulnérabilité magique possédée en raison de la magie
-- innée », source = capacite.id) retient la magie (`magie_id`) quand la magie innée est vulnérable à plusieurs ; une seule se compte sans choix.
CREATE TABLE personnage_resistance_choix (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  source         TEXT    NOT NULL CHECK (length(source) > 0),
  rang           INTEGER NOT NULL CHECK (rang >= 1),
  etat_id        TEXT    REFERENCES etat(id),    -- l'altération d'état retenue (R124) ; NULL pour une magie
  magie_id       TEXT    REFERENCES magie(id),   -- la magie choisie ou tirée (R137, migration 0071) ; NULL pour une altération
  PRIMARY KEY (personnage_id, source, rang),
  CHECK ((etat_id IS NULL) <> (magie_id IS NULL))
) STRICT, WITHOUT ROWID;

-- Ce qu'un don fait choisir sur la fiche (décisions R507, R510 ; migration 0200) : la famille d'armes qu'il vise (don_bonus.arme_genre = 'choisie') ou
-- l'endroit du corps qu'il protège en plus des jambes (don_bonus.zone = 'choisie'), `source` = l'id du don (de classe, d'entrée ou de race) ; une ligne
-- retient l'un ou l'autre, jamais les deux (un don ne demande qu'un choix par fiche). Un choix devenu sans effet est ignoré par la fiche.
CREATE TABLE personnage_don_choix (
  personnage_id    TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  source           TEXT    NOT NULL CHECK (length(source) > 0),
  arme_famille_id  TEXT    REFERENCES arme_famille(id),
  zone             TEXT    CHECK (zone IN ('tete', 'torse', 'bras')),
  PRIMARY KEY (personnage_id, source),
  CHECK ((arme_famille_id IS NULL) <> (zone IS NULL))
) STRICT, WITHOUT ROWID;

-- Bonus de métier choisis (décision R33 : « En cas de choix c'est à saisir dans la fiche de personnage ») : pour chaque rang de metier_bonus du métier
-- de la fiche qui propose plusieurs compétences (« +3% Diplomatie OU Intimidation »), la compétence retenue. Un rang à une seule option ne se choisit pas ;
-- le bonus de métier se calcule (lib/fiche-moteur.mjs), comme tout l'Acquis depuis la migration 0062 (décision R104).
CREATE TABLE personnage_metier_bonus (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  rang           INTEGER NOT NULL CHECK (rang >= 1),   -- rang du bonus dans metier_bonus (métier de la fiche)
  competence_id  TEXT    NOT NULL REFERENCES competence(id),
  PRIMARY KEY (personnage_id, rang)
) STRICT, WITHOUT ROWID;

-- Dons de classe choisis (lignes « CLASSE 1 » / « CLASSE 2 », C43:L67) : seulement ceux qui demandent un CHOIX (v_capacite_exclusive : options d'une
-- même ligne, une spécialité contre l'autre, paliers de l'Archimage). Les dons sans alternative se déduisent de la classe, du niveau et de la spécialité.
CREATE TABLE personnage_capacite (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  capacite_id    TEXT    NOT NULL REFERENCES capacite(id),
  PRIMARY KEY (personnage_id, capacite_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_capacite_capacite ON personnage_capacite (capacite_id);

-- Don obtenu par un don « Variable » du Mage Bleu (décision R181, migration 0088 ; pas de case dans la fiche auto V15.2.2) : une ligne par don
-- « Variable » (capacite_variable) qui a son choix : `source`, l'id du don, et `entree_id`, l'entrée du tableau libre de la classe
-- (classe_annexe_entree) qu'il obtient. Un choix par don (clé primaire) ; « chaque entrée ne se prend qu'une fois » (R181) : une entrée par fiche
-- (UNIQUE). Rien d'autre n'est refusé ici, car la magie et le niveau changent : la bonne liste (sa magie innée, ou acquise pour Secondaire) et le don
-- encore acquis sont des règles de v_personnage_controle (don_obtenu_hors_liste, don_obtenu_source_perdue), qui signalent un choix gardé sans effet,
-- comme les maîtrises (R148). « (Ne peut pas être changé une fois choisi) » n'est qu'un rappel (R181) : le choix reste modifiable.
CREATE TABLE personnage_don_obtenu (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  source         TEXT    NOT NULL REFERENCES capacite(id),               -- le don « Variable » (capacite_variable.capacite_id)
  entree_id      TEXT    NOT NULL REFERENCES classe_annexe_entree(id),   -- l'entrée obtenue
  PRIMARY KEY (personnage_id, source),
  UNIQUE (personnage_id, entree_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_don_obtenu_source ON personnage_don_obtenu (source);   -- « les fiches qui ont ce don » (retrait d'un don, R42)

-- « LISTE DE SORTS » (AA55:AY74) : sorts de la magie innée ou acquise, avec leur niveau de maîtrise (« NM », AY). Un NM vient d'un niveau (au plus niveau
-- global − 1 sur un sort, BDD!BB6, et au plus les NM gagnés en tout), d'un livre de sort (un seul par sort, lié à ce sort : page « Livre / Parchemin ») ou
-- d'un cadeau du MJ ; un sort a au plus 3 NM en tout (regle_constante 'sort.nm_max', décision R26). Type, coût, portée, zone et effets se lisent dans `sort`.
-- Le livre de sort se note à part, indépendamment de la liste (personnage_livre_sort, décision R169, migration 0082, qui retire la colonne nm_livre) : un
-- sort choisi qui a son livre compte ce NM dans niveau_maitrise, mais pas dans le décompte des NM (décision R118, migration 0066 ; les NM du MJ sont ceux
-- de la fiche, personnage.nm_mj).
CREATE TABLE personnage_sort (
  personnage_id      TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  sort_id            TEXT    NOT NULL REFERENCES sort(id),
  rang               INTEGER NOT NULL CHECK (rang >= 1),   -- ligne de la liste sur la fiche
  niveau_maitrise    INTEGER NOT NULL CHECK (niveau_maitrise >= 0),   -- NM du sort, toutes origines comprises, livre compris (un curseur de 0 à 3 sur la fiche : R118)
  PRIMARY KEY (personnage_id, sort_id),
  UNIQUE (personnage_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_sort_sort ON personnage_sort (sort_id);

-- Sort préparé (décision R115, migration 0067 : « Le don niveau 1 (et son équivalent mage vert) permettrai de choisir le sort qui est préparé et de noter le
-- résultat du jet de magie si réussi » ; pas de case dans la fiche auto V15.2.2 ; migration 0183, relecture du 2026-12-14, F5 : les colonnes `prepare*` de
-- personnage_sort deviennent cette table) : un des sorts de la fiche, chargé par « Préparation » (Mage Rouge : « Permet de charger un sort d'attaque lvl1 ou
-- lvl2 le premier tour… ») ou « Chargement » (Mage Vert). Une ligne par fiche qui en a un (clé primaire : un seul par fiche), jamais pour un sort qui ne
-- serait pas de la fiche (clé étrangère composite vers personnage_sort) ; « Lâcher le sort » retire la ligne, un sort retiré des fiches (R42) l'emporte avec
-- lui (ON DELETE CASCADE). Il se lance, même répété (un don de niveau 20 de Mage Rouge ou Mage Vert), avec la posture du moment où il a été préparé (« préparé
-- en posture offensive, fera les dégâts maximals, même si l'attaque physique a lieu en posture défensive ») ; les sorts « non préparés » (« … ou rapide »)
-- sont tous les autres. `jet` : le résultat du jet de magie (un D100, de 1 à 100 ; NULL tant qu'il n'est pas noté) ; `posture_id` : la posture au moment de
-- la préparation (NULL quand aucune n'était choisie : personnage.posture_id NULL).
-- Sort préparé en Mode Hyper (décision R172, migration 0086 : « un sort préparé pendant le Mode Hyper 100 % reste "préparé au 100 %", même après la sortie du
-- 100 % », « Aussi le +15/+7 » ; réponse à Q82 pour le Mode Hyper normal : « Oui : 2d6+20 ») : la posture de préparation ne peut pas le dire, deux cases le
-- disent, comme personnage.mode_hyper et mode_hyper_100 (migration 0084). hyper = 1 : préparé pendant le Mode Hyper, le sort garde le +15 (ou +7) du Mode
-- Hyper ; cent = 1 : préparé pendant le Mode Hyper 100 %, il garde en plus le cumul des postures sans inconvénients et le +10 du 100 % (contrainte nommée
-- personnage_sort_prepare_cent_avec_hyper). Dans les deux cas jusqu'au lancer, à « Lâcher le sort » ou à une nouvelle préparation (R115), même une fois le Mode
-- Hyper (ou le 100 %) terminé ; une nouvelle préparation les réécrit selon le moment. Ce que vaut le sort se calcule (lib/fiche-moteur.mjs), rien n'en est stocké.
-- Réussite critique du sort préparé (décision R182, migration 0089, Q91 : « c'est le critique au moment de la préparation qui va taper quand le sort est
-- relaché ») : le jet se fait et se note à la préparation, la cible se défend contre ce nombre. critique = N de « Réussite critique : 1 à N (figée à la
-- préparation) », la plage de critique de Concentration au moment de la préparation (posture, score du moment et sources permanentes de R180), enregistrée à
-- la préparation, jamais recalculée ; NULL tant qu'elle n'est pas notée (une fiche d'avant 0089 la garde NULL). Bornes (personnage_sort_prepare_critique_bornes) :
-- de 1, regle_constante 'critique.plancher' (décision R203, migration 0101 : la plage ne descend jamais sous « 1 à 1 » ; des accessoires maudits qui retirent de
-- la réussite critique, R180 et R54, la ramènent au plus à 1 à 1, le moteur borne le bonus total : une plage calculée sous 1 n'existe plus, la préparation
-- n'est donc jamais refusée pour elle), à 15, regle_constante 'critique.plafond' ; un CHECK ne lit pas une autre table, les bornes sont écrites ici et
-- test/db-r182-critique-du-sort-prepare.test.mjs compare le plafond à regle_constante (une constante changée demande une migration). Le rappel « seul le
-- premier relâchement peut être un critique » d'un ancien « Double coup » (R182 (5)) est abandonné (R346 (2)) : rien n'est stocké.
CREATE TABLE personnage_sort_prepare (
  personnage_id TEXT    NOT NULL PRIMARY KEY,
  sort_id       TEXT    NOT NULL,
  jet           INTEGER CHECK (jet IS NULL OR jet BETWEEN 1 AND 100),   -- jet de magie (D100)
  posture_id    TEXT    REFERENCES posture(id),   -- posture du moment de la préparation
  hyper         INTEGER NOT NULL DEFAULT 0 CHECK (hyper IN (0, 1)),   -- 1 = préparé en Mode Hyper (R172)
  cent          INTEGER NOT NULL DEFAULT 0 CHECK (cent IN (0, 1))
                  CONSTRAINT personnage_sort_prepare_cent_avec_hyper CHECK (cent = 0 OR hyper = 1),   -- 1 = préparé au 100 % (R172)
  critique      INTEGER CONSTRAINT personnage_sort_prepare_critique_bornes CHECK (critique IS NULL OR critique BETWEEN 1 AND 15),   -- N de « 1 à N », figé (R182)
  FOREIGN KEY (personnage_id, sort_id) REFERENCES personnage_sort (personnage_id, sort_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

-- Livres de sort lus (ligne « Livre de sort » de l'entraînement, décision R104 ; décision R169, migration 0082 : « on peux apprendre n'importe quel
-- "entainement" livre de sort pour n'importe quel sort de sa magie, même si on l'a pas sélectionné. Son NM ne sera juste pas utilisé si le sort n'est pas
-- choisi. »). Page « Livre / Parchemin » (classeur « Ressources et craft ») : « le NM obtenu par un livre reste lié au sort concerné […] Si un personnage
-- retire un sort auquel est lié un NM provenant d'un livre, ce NM est mis en attente tant que le sort n'est pas réintégré dans la liste du personnage.
-- Une fois le sort repris, le NM est automatiquement réactivé. C'est qu'un seul NM par sort obtenable par les livres. » Un livre par sort au plus (clé
-- primaire ; décision R26). Le livre se note indépendamment de la liste des sorts (personnage_sort) : sur un sort non choisi, il est en attente, son NM
-- n'est pas utilisé et le décompte des NM ne change pas ; sur un sort choisi, son NM est compris dans personnage_sort.niveau_maitrise sans compter dans
-- le décompte (décision R118 : règles sort_nm_max et sorts_nm_total de v_personnage_controle) ; le sort retiré de la liste, le livre reste. Jusqu'à la
-- migration 0082, la colonne personnage_sort.nm_livre (0 ou 1), sur un sort choisi seulement.
CREATE TABLE personnage_livre_sort (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  sort_id        TEXT    NOT NULL REFERENCES sort(id),
  rang           INTEGER NOT NULL CHECK (rang >= 1),   -- ordre des livres dans l'entraînement de la fiche
  PRIMARY KEY (personnage_id, sort_id),
  UNIQUE (personnage_id, rang)
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_livre_sort_sort ON personnage_livre_sort (sort_id);

-- « Maîtrise d'armes » (AA2:AV7 de la fiche auto : des dés saisis par famille, jusqu'à la migration 0076, table personnage_maitrise_arme) : depuis la
-- décision R148 (« la valeur ne sera plus des sliders mais une valeur calculée », migration 0076), plus rien ne se saisit par famille. Les points de
-- chaque famille sont la somme de ses sources (lignes des classes prises, dons acquis, accessoire « Un point de maîtrise d'arme » : R32, R54, R148),
-- au moins 0, au plus 4 comptés (R149 : 5 dés ; au-delà, signalé), calculés par v_personnage_maitrise_arme et par la page, jamais stockés. La fiche
-- garde seulement le choix d'une famille pour chaque point à choisir : une ligne par point d'une part 'choix' (maitrise_arme_part) d'une source acquise —
-- la source (un don : `capacite_id` ; une ligne de classe : `classe_id` + `classe_rang`, la ligne de classe_maitrise_arme ; ni l'une ni l'autre n'est une clé
-- étrangère, comme personnage_acquis_choix.source : une source disparue ou perdue laisse un choix sans effet, signalé par maitrise_source_perdue ; la source ne
-- passe pas par l'`id` de la part, qui change quand la ligne de classe est refaite), le numéro du point dans cette part (`rang`, de 1 à ses points ; une source
-- a au plus une part à choisir) et la famille choisie, parmi les options de la part (v_maitrise_arme_part_famille ; R150 : la même famille peut revenir, sauf limite écrite ; jamais ARME DE MONSTRES, R45). La famille choisie pour la ligne
-- `au_choix` d'une classe est aussi celle des dons qui la suivent (R151) et l'arme du bonus « de l'arme choisie » (R152). L'accessoire garde la sienne
-- dans personnage_accessoire.arme_famille_id. Les fiches d'avant 0076 : tout est à rechoisir, l'ancien tableau noté dans les notes (R153 : base vivante).
CREATE TABLE personnage_maitrise_choix (
  id              INTEGER PRIMARY KEY,                           -- clé de substitution : l'identité d'un choix est son index unique (don ou ligne de classe)
  personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  capacite_id     TEXT    CHECK (capacite_id IS NULL OR length(capacite_id) > 0),   -- la source est un don (capacite.id, sans clé étrangère) ; NULL pour une ligne de classe
  classe_id       TEXT    CHECK (classe_id IS NULL OR length(classe_id) > 0),       -- la source est une ligne de classe (classe_maitrise_arme (classe_id, classe_rang), sans clé étrangère)
  classe_rang     INTEGER CHECK (classe_rang >= 1),
  rang            INTEGER NOT NULL CHECK (rang >= 1),            -- le numéro du point dans la part à choisir de la source (de 1 à ses points)
  arme_famille_id TEXT    NOT NULL REFERENCES arme_famille(id),  -- la famille choisie pour ce point
  CHECK ((capacite_id IS NULL) <> (classe_id IS NULL)),          -- un don ou une ligne de classe, jamais les deux ni aucun
  CHECK ((classe_id IS NULL) = (classe_rang IS NULL))
) STRICT;

CREATE UNIQUE INDEX personnage_maitrise_choix_don ON personnage_maitrise_choix (personnage_id, capacite_id, rang) WHERE capacite_id IS NOT NULL;

CREATE UNIQUE INDEX personnage_maitrise_choix_classe ON personnage_maitrise_choix (personnage_id, classe_id, classe_rang, rang) WHERE classe_id IS NOT NULL;

CREATE INDEX personnage_maitrise_choix_personnage ON personnage_maitrise_choix (personnage_id);   -- « les choix d'une fiche » (v_personnage_maitrise_choix)

-- Les choix de maîtrise d'une fiche avec leur source écrite comme le texte des règles de la fiche : l'id du don, ou '<classe_id>#maitrise-arme:<rang de la ligne>'
-- (lib/maitrise-arme.mjs#idDeSourceDeClasse) ; calculée, jamais stockée (migration 0167).
CREATE VIEW v_personnage_maitrise_choix (personnage_id, source, rang, arme_famille_id) AS
  SELECT personnage_id, coalesce(capacite_id, classe_id || '#maitrise-arme:' || classe_rang), rang, arme_famille_id
  FROM personnage_maitrise_choix;

-- « ARMES » (AA9:AY18) : deux emplacements. Un seul modèle d'arme (décision R167, migration 0081, qui reconstruit la table) : une ligne porte SOIT une
-- arme du catalogue (arme_id, avec sa composition), SOIT une arme élémentaire (arme_elementaire_id, sans matériau : une pièce élémentaire transforme
-- l'arme, qui perd tout ce qu'elle avait), SOIT une arme légendaire (objet_legendaire_id et le rang de son bloc, décision R524, migration 0206 ; avec une
-- arme d'origine du catalogue, arme_origine_id, pour Champicer et Foudre étincelante), et UN seul niveau d'amélioration (amelioration_id, cible 'arme' : le tableau fondu de R167), qui ne sert dans la
-- fiche qu'aux dégâts et à la solidité (R401, migration 0165 : l'arme élémentaire est l'une des 42 du tableau, issue d'une arme de base). Avant 0081, l'élément (arme_elementaire_id) se posait sur une arme du catalogue, avec sa propre amélioration
-- (amelioration_elementaire_id, cible 'arme_elementaire') : la base vivante convertit ses fiches à sa reconstruction (serveur/base-vivante.mjs : la ligne
-- refusée, LIGNES_ECARTEES, et la colonne retirée, COLONNES_CONVERTIES, réécrites par serveur/base-vivante.mjs#convertirLesArmesDAvant).
-- Les cases de la fiche auto V15.2.2 (client/src/lib/fiche-tableur-cases.mjs) : arme 1 Nom AA10, Composition AE10, Amélioration AI13, Élément AI17 ;
-- arme 2 AN10, AR10, AV13, AV17.
CREATE TABLE personnage_arme (
  personnage_id                TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  rang                         INTEGER NOT NULL CHECK (rang IN (1, 2)),   -- arme 1 (AA10) ou 2 (AN10)
  arme_id                      TEXT    REFERENCES arme(id),                      -- arme du catalogue (« Nom » AA10) ; NULL pour une arme élémentaire ou légendaire
  materiau_id                  TEXT    REFERENCES materiau_arme(ressource_id),   -- « Composition » (AE10) : d'une arme du catalogue, ou de l'arme d'origine d'une arme légendaire
  amelioration_id              TEXT    REFERENCES amelioration_equipement(id),   -- « Amélioration » (AI13) : le niveau, cible 'arme', pour toutes les armes
  arme_elementaire_id          TEXT    REFERENCES arme_elementaire(id),          -- l'arme élémentaire (« Élément » AI17 de la fiche auto) ; NULL pour les autres
  effet_en_plus                TEXT,                                             -- « Effet en plus » (AA12), texte libre
  -- Durabilité du moment (« Solidité » AK17, AX17 du modèle ordinateur ; décision R74, migration 0045) : de 0 (l'arme est cassée) au maximum de
  -- l'arme (calculé par la page, pas ici) : arme du catalogue, celui de l'arme forgée (arme + matériau + amélioration, au moins 1 : R51) ; arme
  -- élémentaire, piece_elementaire.solidite_base de regle_constante + crans de la ligne d'amélioration (R167) ; NULL = à son maximum
  durabilite                   INTEGER CHECK (durabilite >= 0),
  -- Arme légendaire (décision R524) : son objet et le rang de son bloc (1 : l'objet lui-même ; au-delà, une forme). Le rang n'a pas de clé étrangère :
  -- une forme disparue est signalée (v_personnage_controle, 'arme_legendaire_sans_forme'), jamais refusée
  objet_legendaire_id          TEXT    REFERENCES objet_legendaire(page_id),
  objet_legendaire_rang        INTEGER CHECK (objet_legendaire_rang >= 1),
  arme_origine_id              TEXT    REFERENCES arme(id),                      -- arme d'origine, du catalogue, de Champicer et de Foudre étincelante
  nombre                       INTEGER CHECK (nombre >= 0),                      -- le nombre que demandent ses dégâts écrits (gemmes-étoiles portées, mains)
  PRIMARY KEY (personnage_id, rang),
  CHECK ((arme_id IS NOT NULL) + (arme_elementaire_id IS NOT NULL) + (objet_legendaire_id IS NOT NULL) = 1),   -- exactement l'une des trois
  CHECK ((objet_legendaire_id IS NULL) = (objet_legendaire_rang IS NULL)),
  CHECK (arme_origine_id IS NULL OR objet_legendaire_id IS NOT NULL),
  CHECK (nombre IS NULL OR objet_legendaire_id IS NOT NULL),
  CHECK (materiau_id IS NULL OR arme_id IS NOT NULL OR arme_origine_id IS NOT NULL)   -- un matériau : à une arme du catalogue ou d'origine
) STRICT, WITHOUT ROWID;
CREATE INDEX personnage_arme_objet_legendaire ON personnage_arme (objet_legendaire_id);   -- « les fiches qui ont cet objet » (retrait, R42)
CREATE INDEX personnage_arme_arme_origine ON personnage_arme (arme_origine_id);         -- idem pour l'arme d'origine

-- « ARMURE / DÉFENSE » (AA19:AX23) : la solidité du moment des parties de l'armure portée, de base (personnage.armure_id) ou élémentaire
-- (personnage.armure_elementaire_id, décision R165) ; décision R95, migration 0055 : « L'armure peut casser à certains endroits seulement. (sauf si
-- comme pour les armures spéciales, elle disposent de durabilité unifiée) . Chaque partie est à réparer individuellement pour remonter (utilisation
-- d'un kit de réparation ou métier adapté + matériau) » ; ligne « Sol. » de la grille T C BG BD JG JD du modèle ordinateur, AI24:AN24) : une ligne
-- par partie abîmée (casque, torse, bras, jambes), de 0 (cassée) au maximum de l'armure, calculé par la page, pas ici : pour une armure de base, sa
-- solidité et les crans de son amélioration ; pour une armure élémentaire, 4 crans (« Chaque pièce élémentaire possède 4 crans de
-- solidité/durabilité », regle_constante 'piece_elementaire.solidite_base') et les crans de son amélioration (+1 au +4 et au +5, R165). Une
-- partie sans ligne est à son maximum. Une armure de base à solidité unifiée (armure.solidite_uni) n'a qu'une solidité, sous l'emplacement
-- « armure-complete » ; une armure élémentaire a toujours ses six parties (R165). Avant 0055, personnage_armure portait une armure par emplacement :
-- la base vivante la convertit à sa reconstruction (serveur/base-vivante.mjs, CONVERSIONS).
CREATE TABLE personnage_armure_partie (
  personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  emplacement_id  TEXT    NOT NULL REFERENCES armure_emplacement(id) CHECK (emplacement_id <> 'bouclier'),
  solidite        INTEGER NOT NULL CHECK (solidite >= 0),
  PRIMARY KEY (personnage_id, emplacement_id)
) STRICT, WITHOUT ROWID;

-- Matériaux du bouclier porté (décision R481) : la forme (personnage.bouclier_classe_id) prend autant d'unités que sa classe, d'un à trois matériaux
-- différents (regle_constante 'bouclier.materiaux_differents_max'), dans la limite de sa classe. Une ligne par matériau, `quantite` = son nombre
-- d'unités, `rang` = sa place dans la composition (1 = le matériau principal). Un seul matériau : le bouclier de la liste (table bouclier). La base ne
-- refuse pas une composition anormale : v_personnage_controle la signale.
CREATE TABLE personnage_bouclier_materiau (
  personnage_id TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  rang          INTEGER NOT NULL CHECK (rang BETWEEN 1 AND 5),
  materiau_id   TEXT    NOT NULL REFERENCES materiau_bouclier(ressource_id),
  quantite      INTEGER NOT NULL CHECK (quantite >= 1),
  PRIMARY KEY (personnage_id, rang),
  UNIQUE (personnage_id, materiau_id)
) STRICT, WITHOUT ROWID;

-- « ACCESSOIRES » (AA28:AY37) : Chef, Collier, Bracelet 1 et 2, Bague 1 et 2 (décision R97, migration 0060 : plus de Ceinture ni d'Autre, ni de nom
-- donné à l'objet, ni d'effet hors table). Chacun porte un effet de la table des accessoires (propriété en AD29…, effet en AA30…), sa valeur tirée
-- quand l'effet est une fourchette (une « Compétence X »), et la case « Malédiction » (AD31…).
CREATE TABLE personnage_accessoire (
  personnage_id       TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  emplacement         TEXT    NOT NULL CHECK (emplacement IN ('chef', 'collier', 'bracelet-1', 'bracelet-2', 'bague-1', 'bague-2')),
  accessoire_effet_id TEXT    NOT NULL REFERENCES accessoire_effet(id),
  valeur              INTEGER,                        -- valeur tirée dans [bonus_min, bonus_max] de l'effet ; NULL si l'effet n'a pas de fourchette
  maudit              INTEGER NOT NULL CHECK (maudit IN (0, 1)),
  competence_id       TEXT    REFERENCES competence(id),     -- effet « Compétence X » : la compétence choisie, de cette caractéristique (décision R54, migration 0037)
  arme_famille_id     TEXT    REFERENCES arme_famille(id),   -- effet « +5 dégâts avec une catégorie d'arme » : la famille choisie (migration 0037) ; effet « Un point
                                                             -- de maîtrise d'arme » : la famille du point (R151, migration 0076 ; « ne peut changer une fois
                                                             -- décidé » n'est qu'un rappel), +1, −1 maudit (R54) : v_personnage_maitrise_arme
  PRIMARY KEY (personnage_id, emplacement)
) STRICT, WITHOUT ROWID;

-- Les objets du personnage (migration 0183, relecture du 2026-12-14, F11 ; avant, personnage_inventaire et personnage_ceinture, deux tables du même dessin),
-- un par emplacement : `lieu` 'sac' (« INVENTAIRE | SAC », AA39:AY… : une ligne par objet, `rang` de la ligne, quantité d'au moins 1) ou 'ceinture' (demande du
-- propriétaire, migration 0031 : ses 3 emplacements d'objets rapides, utilisables en IC ; guide « Fiche de personnage : Accessoires et Ceinture » : « La
-- ceinture […] possède 3 emplacements d'objets rapides », « Les objets dans la ceinture ne peuvent pas dépasser le nombre de 3 » ; section Ceinture dans la
-- page « Inventaire/Sac à dos » depuis la migration 0124, décision R272 ; `rang` de 1 à 3 = l'emplacement, un objet par emplacement ; quantité de 0 : un carquois
-- ou un sac de projectiles vide, décision R89, migration 0052). `ressource_id` : l'objet du catalogue ; `nom` : le nom écrit sur la fiche, toujours écrit
-- (doublon voulu de ressource.nom : un carquois renommé sur le site de dev se reconnaît à son identifiant et la fiche garde l'ancien nom, R89 ; il ne suit
-- jamais le catalogue). Quand le catalogue retire la ressource (R42), l'objet reste sous son nom : le service détache seulement `ressource_id`.
CREATE TABLE personnage_objet (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  lieu           TEXT    NOT NULL CHECK (lieu IN ('sac', 'ceinture')),
  rang           INTEGER NOT NULL,
  ressource_id   TEXT    REFERENCES ressource(id),
  nom            TEXT    NOT NULL CHECK (length(nom) > 0),
  quantite       INTEGER NOT NULL,
  PRIMARY KEY (personnage_id, lieu, rang),
  CHECK ((lieu = 'sac' AND rang >= 1 AND quantite >= 1) OR (lieu = 'ceinture' AND rang BETWEEN 1 AND 3 AND quantite >= 0))
) STRICT, WITHOUT ROWID;

-- Compteurs d'usage des actions (décision R173, migration 0085 : « Il faudrait lister toutes les actions utilisables […]. Il faudrai pouvoir les
-- sélectionner pour les "consommer" (et griser si plus utilisable). Un bouton "fin de combat" permet de remettre tous les compteur X/combat au maximum.
-- Le compteur 1/ jour / semainee lui ne peut que remonter manuellement. » ; « les compteurs s'enregistrent avec la fiche »). Une ligne par action à
-- limite lisible dont le compteur est entamé : `action_id`, la clé de l'action fabriquée par le moteur de la fiche (lib/fiche-moteur.mjs : un don de
-- classe, le don de base de la race, l'effet d'un accessoire, une capacité d'une arme élémentaire, un effet de l'armure élémentaire, une entrée du tableau du Mage Bleu obtenue
-- par un don « Variable » (`entree:<id>`, décision R181) ; un don présent dans
-- deux classes d'un bi-classé a un compteur par identifiant de don) ; pas de clé étrangère : l'action dépend de l'équipement porté et de l'état de la
-- fiche, et une clé sans action correspondante est ignorée par la page. `restants` : les utilisations qui restent (entier >= 0 ; 0 = action grisée).
-- Une ligne absente = compteur au maximum, comme personnage.mode_hyper_semaine NULL (R172) : le maximum est une règle (limite lue dans le texte du don,
-- de l'accessoire, de l'arme ou de l'armure), jamais stocké. « Fin de combat » remonte au maximum les compteurs « par combat », les autres ne remontent
-- qu'à la main (R173).
CREATE TABLE personnage_action_usage (
  personnage_id  TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE,
  action_id      TEXT    NOT NULL CHECK (length(action_id) > 0),   -- clé de l'action du moteur de la fiche (sans clé étrangère)
  restants       INTEGER NOT NULL CHECK (restants >= 0),           -- utilisations restantes ; ligne absente = au maximum
  PRIMARY KEY (personnage_id, action_id)
) STRICT, WITHOUT ROWID;

-- Groupe de jeu : la table d'un one-shot (« OS ») ou d'une campagne. Ses membres voient les fiches qui y sont inscrites.
CREATE TABLE groupe (
  id       TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),
  nom      TEXT    NOT NULL CHECK (length(nom) > 0),
  nature   TEXT    NOT NULL CHECK (nature IN ('one_shot', 'campagne')),
  cree_le  TEXT    NOT NULL CHECK (cree_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z')
) STRICT;

-- Membres d'un groupe et fiche inscrite (demande du propriétaire) : un joueur peut être dans plusieurs groupes et avoir plusieurs fiches, mais n'inscrit
-- qu'UNE fiche par groupe : une ligne par (groupe, membre), et inscrire une autre fiche remplace `personnage_id` (la précédente est désinscrite).
-- La fiche inscrite devient visible de tous les membres du groupe, et d'eux seuls : ses autres fiches restent cachées (v_personnage_visible).
-- On inscrit sa propre fiche ou un prétiré (décision R410) : les déclencheurs groupe_membre_fiche_d_un_autre_ajout et _maj, ci-dessous, refusent la fiche d'un autre joueur.
CREATE TABLE groupe_membre (
  groupe_id       TEXT    NOT NULL REFERENCES groupe(id) ON DELETE CASCADE,
  utilisateur_id  TEXT    NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
  role            TEXT    NOT NULL CHECK (role IN ('mj', 'joueur')),   -- MJ de la table ou joueur
  personnage_id   TEXT    REFERENCES personnage(id) ON DELETE SET NULL,   -- fiche inscrite ; NULL = aucune (membre qui n'a pas encore inscrit de fiche, MJ)
  rejoint_le      TEXT    NOT NULL CHECK (rejoint_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  PRIMARY KEY (groupe_id, utilisateur_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX groupe_membre_utilisateur ON groupe_membre (utilisateur_id);   -- « mes groupes »

CREATE INDEX groupe_membre_personnage ON groupe_membre (personnage_id) WHERE personnage_id IS NOT NULL;   -- « où cette fiche est inscrite »

CREATE TRIGGER groupe_membre_fiche_d_un_autre_ajout BEFORE INSERT ON groupe_membre
WHEN NEW.personnage_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM personnage p
  WHERE p.id = NEW.personnage_id AND p.nature <> 'pretire' AND p.proprietaire_id IS NOT NEW.utilisateur_id)
BEGIN
  SELECT RAISE(ABORT, 'groupe_membre : on n''inscrit que sa propre fiche ou un prétiré, pas la fiche d''un autre joueur');
END;

CREATE TRIGGER groupe_membre_fiche_d_un_autre_maj BEFORE UPDATE OF personnage_id, utilisateur_id ON groupe_membre
WHEN NEW.personnage_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM personnage p
  WHERE p.id = NEW.personnage_id AND p.nature <> 'pretire' AND p.proprietaire_id IS NOT NEW.utilisateur_id)
BEGIN
  SELECT RAISE(ABORT, 'groupe_membre : on n''inscrit que sa propre fiche ou un prétiré, pas la fiche d''un autre joueur');
END;

-- Partage retiré à la sortie du groupe (décision R435) : quand un membre quitte un groupe (ou que le groupe est supprimé, la cascade supprimant ses membres), ou change de groupe,
-- les partages de `personnage_partage` qui le touchent (comme destinataire ou comme propriétaire de la fiche) et qui n'ont plus aucun groupe commun sont supprimés.
-- Une fiche sans propriétaire (prétiré, fiche détachée) n'est pas concernée.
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

-- Personnage avec lequel un compte lance les dés depuis le robot Discord (`/personnage`) : un choix par compte au plus, propre à chaque site (la synchro des
-- fiches ne le copie pas). Effacer le compte ou la fiche emporte le choix ; que la fiche soit bien celle du compte, le service le vérifie à chaque lecture.
CREATE TABLE personnage_choisi (
  utilisateur_id  TEXT    NOT NULL PRIMARY KEY REFERENCES utilisateur(id) ON DELETE CASCADE,
  personnage_id   TEXT    NOT NULL REFERENCES personnage(id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

CREATE INDEX personnage_choisi_personnage ON personnage_choisi (personnage_id);   -- la cascade à l'effacement d'une fiche

-- Image de la galerie : qui l'a faite, qui l'a mise en ligne, si elle est floutée, retirée ou supprimée ; jamais le fichier. L'identifiant dit l'image, et les
-- deux sites parlent de la même ligne : portrait:<empreinte> (un prétiré ou le bestiaire la porte, ou l'a portée : une seule ligne, où qu'elle serve),
-- fiche:<fiche>:<empreinte> (portrait ou image de biographie d'une autre fiche), illustration:<empreinte>, site:<clé>. Une ligne dont l'image n'est plus en place est sans effet. Deux dates, une par groupe de champs, départagent les deux sites : le tag d'un côté
-- (`modifiee_le` : titre, genre, nom, proprietaire et les liens), ce qu'un Créateur décide de l'autre (`moderee_le` : floutee, retiree_le, supprimee_le).
CREATE TABLE galerie_image (
  id                 TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),
  source             TEXT    NOT NULL CHECK (source IN ('illustration', 'portrait', 'fiche', 'site')),   -- 'site' : le logo et les écus, des fichiers du code
  personnage_id      TEXT    REFERENCES personnage(id) ON DELETE CASCADE,   -- source 'fiche' : la fiche dont c'est (ou c'était) le portrait ou une image de biographie
  empreinte          TEXT    CHECK (empreinte IS NULL OR (length(empreinte) = 16 AND empreinte NOT GLOB '*[^0-9a-f]*')),   -- portrait et fiche : lib/portrait.mjs#empreinte de la
                                                                            -- data URL ; illustration : début du sha256 des octets reçus ; NULL : image du code
  titre              TEXT    CHECK (titre IS NULL OR length(titre) > 0),   -- d'une illustration ; NULL : sans titre
  genre              TEXT    CHECK (genre IS NULL OR genre IN ('artiste', 'ia')),   -- NULL : aucun tag écrit, le service le calcule
  nom                TEXT    CHECK (nom IS NULL OR length(nom) > 0),   -- de l'artiste ou de l'outil ; NULL : inconnu
  proprietaire       TEXT    CHECK (proprietaire IS NULL OR length(proprietaire) > 0),   -- d'une image faite par une IA
  modifiee_le        TEXT    CHECK (modifiee_le IS NULL OR modifiee_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- du tag
  floutee            INTEGER NOT NULL DEFAULT 0 CHECK (floutee IN (0, 1)),
  retiree_le         TEXT    CHECK (retiree_le IS NULL OR retiree_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- hors de la galerie, toujours où elle sert
  supprimee_le       TEXT    CHECK (supprimee_le IS NULL OR supprimee_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- trace d'une image effacée du site
  moderee_le         TEXT    CHECK (moderee_le IS NULL OR moderee_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- des trois précédents
  mise_en_ligne_par  TEXT    REFERENCES utilisateur(id) ON DELETE SET NULL,   -- NULL : inconnu, compte effacé ou absent de ce site
  mise_en_ligne_le   TEXT    CHECK (mise_en_ligne_le IS NULL OR mise_en_ligne_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),   -- NULL : inconnu
  CONSTRAINT galerie_image_place CHECK ((source = 'fiche') = (personnage_id IS NOT NULL) AND (source = 'site') = (empreinte IS NULL)),
  CONSTRAINT galerie_image_id_de_sa_place CHECK (CASE source
    WHEN 'fiche' THEN id = 'fiche:' || personnage_id || ':' || empreinte
    WHEN 'site' THEN id GLOB 'site:?*'
    ELSE id = source || ':' || empreinte END),
  CONSTRAINT galerie_image_tag_date CHECK ((genre IS NULL) = (modifiee_le IS NULL)),
  CONSTRAINT galerie_image_sans_tag CHECK (genre IS NOT NULL OR (nom IS NULL AND proprietaire IS NULL AND source <> 'illustration')),
  CONSTRAINT galerie_image_titre_d_une_illustration CHECK (titre IS NULL OR source = 'illustration'),
  CONSTRAINT galerie_image_proprietaire_d_une_ia CHECK (proprietaire IS NULL OR genre = 'ia'),
  CONSTRAINT galerie_image_moderation_datee CHECK (moderee_le IS NOT NULL OR (floutee = 0 AND retiree_le IS NULL AND supprimee_le IS NULL)),
  CONSTRAINT galerie_image_trace CHECK (supprimee_le IS NULL OR source <> 'site')
) STRICT;

CREATE INDEX galerie_image_personnage ON galerie_image (personnage_id) WHERE personnage_id IS NOT NULL;

CREATE INDEX galerie_image_mise_en_ligne_par ON galerie_image (mise_en_ligne_par) WHERE mise_en_ligne_par IS NOT NULL;

-- Liens du tag d'une image, dans l'ordre où ils s'affichent : l'adresse seule, http ou https.
CREATE TABLE galerie_lien (
  image_id  TEXT    NOT NULL REFERENCES galerie_image(id) ON DELETE CASCADE,
  rang      INTEGER NOT NULL CHECK (rang >= 1),
  url       TEXT    NOT NULL CHECK (url GLOB 'http://?*' OR url GLOB 'https://?*'),
  PRIMARY KEY (image_id, rang)
) STRICT, WITHOUT ROWID;

-- Fichier d'une illustration (déposée dans la galerie) : l'image et sa vignette, les seuls BLOB de la base ; à part, pour que la liste ne les lise jamais. Une
-- illustration supprimée n'a plus de ligne ici (la trace reste dans galerie_image) ; les images des fiches et du bestiaire restent dans leurs tables.
CREATE TABLE galerie_fichier (
  image_id  TEXT    NOT NULL PRIMARY KEY REFERENCES galerie_image(id) ON DELETE CASCADE CHECK (image_id GLOB 'illustration:?*'),
  type      TEXT    NOT NULL CHECK (type IN ('image/webp', 'image/jpeg')),   -- de l'image et de sa vignette
  largeur   INTEGER NOT NULL CHECK (largeur BETWEEN 1 AND 1400),
  hauteur   INTEGER NOT NULL CHECK (hauteur BETWEEN 1 AND 1400),
  vignette  BLOB    NOT NULL CHECK (length(vignette) BETWEEN 1 AND 100000),   -- avant `contenu` : la lire ne parcourt pas l'image entière
  contenu   BLOB    NOT NULL CHECK (length(contenu) BETWEEN 1 AND 525000)     -- octets : la limite des portraits (700 000 caractères de data URL)
) STRICT;

-- Niveau global et niveaux de classe d'un personnage. Niveau global = plus haut niveau dont l'XP minimale est atteinte (Personnage!W8 :
-- VLOOKUP(S11; BDD!G2:H21; 2; 1)). Niveaux de classe : décision R2 (« un "monoclasse" choisit automatiquement sa 2e classe au niveau 11 ») :
-- mono-classe : classe 1 = min(20, 2 × niveau global), classe 2 = 2 × niveau global − classe 1 ; bi-classe : chacune = niveau global (G9, G11).
CREATE VIEW v_personnage_niveau AS
  SELECT p.id AS personnage_id, n.niveau AS niveau_global,
         CASE WHEN p.mode_classe = 'bi' THEN n.niveau WHEN 2 * n.niveau > 20 THEN 20 ELSE 2 * n.niveau END AS niveau_classe_1,
         CASE WHEN p.mode_classe = 'bi' THEN n.niveau WHEN 2 * n.niveau > 20 THEN 2 * n.niveau - 20 ELSE 0 END AS niveau_classe_2
  FROM personnage p
  JOIN niveau_global n ON n.niveau = (SELECT MAX(g.niveau) FROM niveau_global g WHERE g.xp_min <= p.xp);

-- Dons acquis d'une fiche (décision R32, migration 0076) : le miroir de lib/fiche-moteur.mjs#donsAcquis. Pour chaque classe prise qui a des niveaux
-- (niveau de classe >= 1, v_personnage_niveau ; la seconde d'un mono-classe n'en a qu'au niveau global 11, R2), ses dons jusqu'au niveau de classe
-- atteint, de sa spécialité quand ils en ont une (celle de la fiche), et, pour un don à choix (nature 'choix'), seulement s'il est choisi
-- (personnage_capacite). Sert aux sources de maîtrise d'arme (R148), aux NM gagnés des dons (R154), aux dons « Variable » du Mage Bleu (R181) et
-- au plafond de NPM relevé par un don (R188).
CREATE VIEW v_personnage_don_acquis AS
  SELECT pc.personnage_id, pc.rang AS classe_rang, pc.classe_id, c.id AS capacite_id
  FROM personnage_classe pc
  JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  JOIN capacite c ON c.classe_id = pc.classe_id
  WHERE CASE pc.rang WHEN 1 THEN n.niveau_classe_1 ELSE n.niveau_classe_2 END >= 1
    AND c.niveau <= CASE pc.rang WHEN 1 THEN n.niveau_classe_1 ELSE n.niveau_classe_2 END
    AND (c.specialite_id IS NULL OR c.specialite_id = pc.specialite_id)
    AND (c.nature <> 'choix' OR EXISTS (SELECT 1 FROM personnage_capacite k WHERE k.personnage_id = pc.personnage_id AND k.capacite_id = c.id));

-- Sources de maîtrise d'arme acquises par une fiche (décisions R32, R148) : les parts (maitrise_arme_part) des lignes de classe_maitrise_arme des classes
-- prises, dès le niveau de classe 1, et des dons acquis (v_personnage_don_acquis). `classe_id` : la classe de la source (celle du don pour un don) ;
-- `classe_rang` : son rang sur la fiche (1 ou 2). Une ligne par part ; ce que chaque part donne, avec les choix de la fiche : v_personnage_maitrise_arme.
-- `sauf_arme_famille_id` (migration 0141, R346 (6)) : la famille pour laquelle une part 'suit' ne retire rien ; NULL = aucune exception.
-- `source_id` (calculé, migration 0167) : l'id du don, ou '<classe_id>#maitrise-arme:<rang de la ligne>' ; `part_id` : maitrise_arme_part.id.
CREATE VIEW v_personnage_maitrise_part AS
  SELECT pc.personnage_id, coalesce(m.capacite_id, m.classe_id || '#maitrise-arme:' || m.classe_rang) AS source_id, m.rang, pc.rang AS classe_rang, pc.classe_id, m.capacite_id, m.genre, m.points, m.arme_famille_id, m.limite_famille, m.sauf_arme_famille_id, m.id AS part_id
  FROM personnage_classe pc
  JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  JOIN maitrise_arme_part m ON m.classe_id = pc.classe_id
  WHERE CASE pc.rang WHEN 1 THEN n.niveau_classe_1 ELSE n.niveau_classe_2 END >= 1
  UNION ALL
  SELECT d.personnage_id, m.capacite_id, m.rang, d.classe_rang, d.classe_id, m.capacite_id, m.genre, m.points, m.arme_famille_id, m.limite_famille, m.sauf_arme_famille_id, m.id
  FROM v_personnage_don_acquis d
  JOIN maitrise_arme_part m ON m.capacite_id = d.capacite_id;

-- Points de maîtrise d'arme d'une fiche, par famille (décisions R148, R149, R151, R54, migration 0076) : le pendant SQL du calcul de la page /fiche/.
-- Une ligne par famille qui reçoit au moins une source :
--   * les parts imposées des sources acquises (v_personnage_maitrise_part) ;
--   * chaque point choisi (personnage_maitrise_choix) d'une part à choisir acquise, de rang au plus ses points, sur une de ses options
--     (v_maitrise_arme_part_famille) ; un choix hors de la liste ou d'une source perdue ne compte pas (règles maitrise_hors_choix, maitrise_source_perdue) ;
--   * les parts qui suivent (« avec l'arme déterminée avant », le −1 de l'Épéiste : R151) : leurs points sur la famille choisie pour le point 1 de la ligne
--     `au_choix` de la classe du don ; rien tant qu'elle n'est pas choisie, ni quand c'est la famille exceptée de la part (sauf_arme_famille_id : « -1 point
--     de maîtrise de l'autre arme (sauf si c'est dague) » de l'Épéiste, R346 (6), migration 0141) ;
--   * l'accessoire « Un point de maîtrise d'arme » (accessoire_effet_cible 'maitrise_arme') : sa valeur sur sa famille (personnage_accessoire.arme_famille_id),
--     de signe contraire s'il est maudit (R54) ; jamais ARME DE MONSTRES (R45).
-- `points` : leur somme, au moins 0 (« sans descendre sous 0 », R151), sans plafond ; `points_comptes` : au plus le plafond (maitrise_arme.des_max −
-- maitrise_arme.des_sans_maitrise = 4 points, R149 ; au-delà, règle maitrise_plafond de v_personnage_controle) ; `des` : maitrise_arme.des_sans_maitrise +
-- points_comptes (5 dés au plus). Une limite écrite dépassée (maitrise_meme_famille, R150) ne retire aucun point : la vue compte, le contrôle signale.
CREATE VIEW v_personnage_maitrise_arme AS
  WITH choisis AS (
    SELECT a.personnage_id, a.source_id, ch.rang, ch.arme_famille_id
    FROM v_personnage_maitrise_part a
    JOIN v_personnage_maitrise_choix ch ON ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points
    JOIN v_maitrise_arme_part_famille o ON o.part_id = a.part_id AND o.arme_famille_id = ch.arme_famille_id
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

-- Qui voit quelle fiche (demande du propriétaire) : une ligne par (fiche, utilisateur, motif) ; un utilisateur voit une fiche s'il a au moins une ligne.
-- Motifs, d'après utilisateur.niveau (décision R318, migration 0134) : 'proprietaire' ; 'admin' (niveau 'createur' : toutes les fiches) ; 'tous'
-- (visibilité 'tous' : niveaux 'joueur', 'mj' et 'createur', jamais l'Observateur) ; 'mj' (visibilité 'mj' : niveaux 'mj' et 'createur') ; 'groupe'
-- (membres du groupe `groupe_id` où la fiche est inscrite) ; 'partage' (utilisateur désigné par le propriétaire). La vue ne connaît que les comptes :
-- le prétiré, ouvert à tout visiteur connecté ou non (R307), l'est par le service (`nature = 'pretire'`, serveur/fiches.mjs), pas par elle.
CREATE VIEW v_personnage_visible AS
  SELECT p.id AS personnage_id, p.proprietaire_id AS utilisateur_id, 'proprietaire' AS motif, NULL AS groupe_id
  FROM personnage p WHERE p.proprietaire_id IS NOT NULL
  UNION ALL
  SELECT p.id, u.id, 'admin', NULL
  FROM personnage p CROSS JOIN utilisateur u WHERE u.niveau = 'createur'
  UNION ALL
  SELECT p.id, u.id, 'tous', NULL
  FROM personnage p CROSS JOIN utilisateur u WHERE p.visibilite = 'tous' AND u.niveau IN ('joueur', 'mj', 'createur')
  UNION ALL
  SELECT p.id, u.id, 'mj', NULL
  FROM personnage p CROSS JOIN utilisateur u WHERE p.visibilite = 'mj' AND u.niveau IN ('mj', 'createur')
  UNION ALL
  SELECT i.personnage_id, m.utilisateur_id, 'groupe', i.groupe_id
  FROM groupe_membre i JOIN groupe_membre m ON m.groupe_id = i.groupe_id
  WHERE i.personnage_id IS NOT NULL
  UNION ALL
  SELECT s.personnage_id, s.utilisateur_id, 'partage', NULL
  FROM personnage_partage s;

-- Contrôle d'une fiche : une ligne par règle enfreinte (vide = fiche conforme pour ces règles). `regle` est une clé stable ; `detail` dit quoi.
-- Seules des règles écrites dans la base sont vérifiées (matrices de la fiche, onglets, guide, décisions R2, R3, R8, R11, R15, R16, R20, R23, R24, R25, R26, R33, R45, R73, R95, R96, R481,
-- R100, R104, R118, les maîtrises d'armes de R148 à R151, R154, l'armure de R165, les armes élémentaires de R167, les dons « Variable » de R181, le plafond
-- de NPM de R188, la santé du Potentiel Illimité de R225 et les spécialisations magiques de R236) ; ce qui demande le moteur (bonus de classe, d'équipement, nombre de sorts, poids d'armure portable de R165) n'est pas ici. Toute fiche est
-- contrôlée, même inachevée : il n'y a plus de statut (demande du propriétaire, migration 0038) ; une ligne signale, elle n'empêche pas d'enregistrer.
CREATE VIEW v_personnage_controle AS
  -- Race : classe accessible (matrice « Accessibilité de Classe », décision R8)
  SELECT pc.personnage_id, 'classe_inaccessible' AS regle, pc.classe_id AS detail
  FROM personnage_classe pc JOIN personnage p ON p.id = pc.personnage_id
  WHERE p.race_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM race_classe rc WHERE rc.race_id = p.race_id AND rc.classe_id = pc.classe_id AND rc.accessible = 1)
  UNION ALL
  -- Race et magie innée : toute fiche en a une (jusqu'à la migration 0038, une contrainte de la table pour toute fiche hors brouillon)
  SELECT p.id, 'race_manquante', NULL
  FROM personnage p
  WHERE p.race_id IS NULL
  UNION ALL
  SELECT p.id, 'magie_innee_manquante', NULL
  FROM personnage p
  WHERE p.magie_innee_id IS NULL
  UNION ALL
  -- Classe réservée à une magie innée, qui ne l'impose plus (classe.magie_innee_id ; l'Archimage et le Potentiel Illimité, décisions R23 et R238 (5))
  SELECT pc.personnage_id, 'classe_reservee', pc.classe_id
  FROM personnage_classe pc JOIN classe c ON c.id = pc.classe_id JOIN personnage p ON p.id = pc.personnage_id
  WHERE c.magie_innee_id IS NOT NULL AND c.magie_innee_id IS NOT p.magie_innee_id
  UNION ALL
  -- Classe que ferme la magie innée, à tous les rangs (classe.magie_innee_exclue_id ; le Mage Bleu et le Potentiel Illimité, décision R25)
  SELECT pc.personnage_id, 'classe_exclue', pc.classe_id
  FROM personnage_classe pc JOIN classe c ON c.id = pc.classe_id JOIN personnage p ON p.id = pc.personnage_id
  WHERE c.magie_innee_exclue_id = p.magie_innee_id
  UNION ALL
  -- Magie innée accessible à la race : matrice « Accessibilité Magie » (R8), sauf liste de l'onglet de la race qui prime (R11, v_race_magie_innee)
  SELECT p.id, 'magie_innee_inaccessible', p.magie_innee_id
  FROM personnage p
  WHERE p.race_id IS NOT NULL AND p.magie_innee_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM v_race_magie_innee i WHERE i.race_id = p.race_id AND i.magie_id = p.magie_innee_id)
  UNION ALL
  -- Magies incompatibles entre elles (bloc « Magie non compatible » des onglets de magie)
  SELECT p.id, 'magies_incompatibles', p.magie_innee_id || ' / ' || p.magie_acquise_id
  FROM personnage p
  JOIN v_magie_incompatible i ON i.a = p.magie_innee_id AND i.b = p.magie_acquise_id
  UNION ALL
  -- Mono-magie (décision R15) : pas de magie acquise avec une magie mono-magie, sauf ethnie citée par magie_ethnie_secondaire, que la magie
  -- mono-magie soit l'innée ou l'acquise (décision R20 : l'Elfe Noir Charbon et le Felfe Noir peuvent acquérir la Corruption)
  SELECT p.id, 'mono_magie', m.id
  FROM personnage p
  JOIN magie m ON m.mono_magie = 1 AND m.id IN (p.magie_innee_id, p.magie_acquise_id)
  WHERE p.magie_acquise_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM magie_ethnie_secondaire s WHERE s.magie_id = m.id AND s.ethnie_id = p.ethnie_id)
  UNION ALL
  -- Race à une seule magie (race.mono_magie ; la Lamia, décision R28) : pas de magie acquise
  SELECT p.id, 'race_mono_magie', p.magie_acquise_id
  FROM personnage p JOIN race r ON r.id = p.race_id
  WHERE r.mono_magie = 1 AND p.magie_acquise_id IS NOT NULL
  UNION ALL
  -- Ethnie : de la race choisie ; obligatoire quand la race en a ; liée à la magie innée quand elle porte une magie (BDD!X2). Sans race ou sans magie
  -- innée, rien à comparer : race_manquante, magie_innee_manquante le disent (migration 0038)
  SELECT p.id, 'ethnie_hors_race', p.ethnie_id
  FROM personnage p JOIN ethnie e ON e.id = p.ethnie_id
  WHERE e.race_id <> p.race_id
  UNION ALL
  SELECT p.id, 'ethnie_manquante', p.race_id
  FROM personnage p
  WHERE p.ethnie_id IS NULL AND EXISTS (SELECT 1 FROM ethnie e WHERE e.race_id = p.race_id)
  UNION ALL
  SELECT p.id, 'ethnie_magie', p.ethnie_id
  FROM personnage p JOIN ethnie e ON e.id = p.ethnie_id
  WHERE e.magie_id <> p.magie_innee_id
  UNION ALL
  -- Point de caractéristique de la magie innée : à choisir seulement quand la magie ne le fixe pas
  SELECT p.id, 'caracteristique_magie', COALESCE(p.caracteristique_magie_id, '(absente)')
  FROM personnage p JOIN magie m ON m.id = p.magie_innee_id
  WHERE (m.caracteristique_id IS NULL) <> (p.caracteristique_magie_id IS NOT NULL)
  UNION ALL
  -- Caractéristiques : les six, dans les bornes de la race, total exact du niveau (seuil 'caracteristiques_total', décision R3)
  SELECT p.id, 'caracteristique_manquante', c.id
  FROM personnage p CROSS JOIN caracteristique c
  WHERE NOT EXISTS (SELECT 1 FROM personnage_caracteristique pc WHERE pc.personnage_id = p.id AND pc.caracteristique_id = c.id)
  UNION ALL
  SELECT pc.personnage_id, 'caracteristique_hors_bornes', pc.caracteristique_id || ' = ' || pc.base
  FROM personnage_caracteristique pc
  JOIN personnage p ON p.id = pc.personnage_id
  JOIN v_race_carac_borne b ON b.race_id = p.race_id AND b.caracteristique_id = pc.caracteristique_id
  WHERE pc.base < b.minimum OR pc.base > b.maximum
  UNION ALL
  SELECT n.personnage_id, 'caracteristiques_total', (SELECT SUM(pc.base) FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id) || ' / ' || s.valeur
  FROM v_personnage_niveau n
  JOIN seuil_niveau s ON s.regle = 'caracteristiques_total'
   AND s.niveau_min = (SELECT MAX(t.niveau_min) FROM seuil_niveau t WHERE t.regle = 'caracteristiques_total' AND t.niveau_min <= n.niveau_global)
  WHERE EXISTS (SELECT 1 FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id)
    AND (SELECT SUM(pc.base) FROM personnage_caracteristique pc WHERE pc.personnage_id = n.personnage_id) <> s.valeur
  UNION ALL
  -- Compétences : naturel au plus le maximum du niveau, total naturel = budget cumulé (R3)
  SELECT pc.personnage_id, 'competence_naturel_max', pc.competence_id || ' = ' || pc.naturel
  FROM personnage_competence pc
  JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE pc.naturel > v.competence_naturel_max
  UNION ALL
  SELECT n.personnage_id, 'competences_total', COALESCE((SELECT SUM(pc.naturel) FROM personnage_competence pc WHERE pc.personnage_id = n.personnage_id), 0) || ' / ' || v.points_competences_cumul
  FROM v_personnage_niveau n
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE COALESCE((SELECT SUM(pc.naturel) FROM personnage_competence pc WHERE pc.personnage_id = n.personnage_id), 0) <> v.points_competences_cumul
  UNION ALL
  -- Entraînement (décision R104) : 15 compétences au plus (« Vous ne pouvez monter que 15 compétences maximum »), 10 points au plus chacune (« à hauteur
  -- maximum 10% de bonus » ; une ligne à 0 ne monte rien) ; l'Acquis, lui, se calcule (le plafond de 5 par point de caractéristique est appliqué par la page)
  SELECT pe.personnage_id, 'entrainement_competences', COUNT(*) || ' / ' || (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.competences_max')
  FROM personnage_entrainement pe
  WHERE pe.competence_id IS NOT NULL AND pe.valeur > 0
  GROUP BY pe.personnage_id
  HAVING COUNT(*) > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.competences_max')
  UNION ALL
  SELECT pe.personnage_id, 'entrainement_valeur', pe.competence_id || ' = ' || pe.valeur
  FROM personnage_entrainement pe
  WHERE pe.valeur > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'entrainement.bonus_max_pct')
  UNION ALL
  -- Métier (décision R33) : un bonus choisi est une compétence d'un rang à choix du métier de la fiche ; chaque rang à choix a le sien
  SELECT c.personnage_id, 'metier_bonus_hors_choix', c.competence_id
  FROM personnage_metier_bonus c JOIN personnage p ON p.id = c.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM metier_bonus b WHERE b.metier_id = p.metier_id AND b.rang = c.rang AND b.competence_id = c.competence_id
                      AND (SELECT count(*) FROM metier_bonus o WHERE o.metier_id = b.metier_id AND o.rang = b.rang) > 1)
  UNION ALL
  SELECT p.id, 'metier_bonus_manquant', b.texte
  FROM personnage p JOIN metier_bonus b ON b.metier_id = p.metier_id AND b.option = 1
  WHERE (SELECT count(*) FROM metier_bonus o WHERE o.metier_id = b.metier_id AND o.rang = b.rang AND o.competence_id IS NOT NULL) > 1
    AND NOT EXISTS (SELECT 1 FROM personnage_metier_bonus c WHERE c.personnage_id = p.id AND c.rang = b.rang)
  UNION ALL
  -- Gains de niveau (décision R73) : santé + chakra gagnés (personnage.gains_sante, gains_chakra) = les points d'attributs des niveaux atteints
  -- (v_niveau.points_attributs_cumul : 15 par niveau à partir du 2), plus le dé bonus de chaque niveau atteint qui en donne un, entre son plus petit
  -- et son plus grand résultat (niveau_global.de_attributs_min, de_attributs_max : 1 et 8) ; au niveau 1, rien. Détail : « total / à saisir », ou
  -- « total / minimum à maximum » quand un dé est atteint
  SELECT n.personnage_id, 'gains_niveau', (p.gains_sante + p.gains_chakra) || ' / ' || (v.points_attributs_cumul + v.de_attributs_min_cumul)
         || CASE WHEN v.de_attributs_max_cumul > v.de_attributs_min_cumul THEN ' à ' || (v.points_attributs_cumul + v.de_attributs_max_cumul) ELSE '' END
  FROM v_personnage_niveau n
  JOIN personnage p ON p.id = n.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  WHERE p.gains_sante + p.gains_chakra NOT BETWEEN v.points_attributs_cumul + v.de_attributs_min_cumul
                                               AND v.points_attributs_cumul + v.de_attributs_max_cumul
  UNION ALL
  -- Santé du Potentiel Illimité (décision R225, migration 0111) : avec le Potentiel Illimité en magie innée, au plus N santé par niveau sur les points
  -- d'attributs (regle_constante potentiel_illimite.sante_max_par_niveau ; les niveaux atteints dont niveau_global.points_attributs est renseigné), le
  -- dé bonus des niveaux qui en donnent un en plus, à son plus grand résultat (v_niveau.de_attributs_max_cumul). Signalé, jamais rogné ; la somme
  -- reste la règle gains_niveau. Détail : « santé / plafond »
  SELECT n.personnage_id, 'gains_sante_potentiel', p.gains_sante || ' / ' || (r.valeur * (SELECT count(*) FROM niveau_global g
           WHERE g.niveau <= n.niveau_global AND g.points_attributs IS NOT NULL) + v.de_attributs_max_cumul)
  FROM v_personnage_niveau n
  JOIN personnage p ON p.id = n.personnage_id
  JOIN v_niveau v ON v.niveau = n.niveau_global
  JOIN regle_constante r ON r.id = 'potentiel_illimite.sante_max_par_niveau'
  WHERE p.magie_innee_id = 'magies/potentiel-illimite'
    AND p.gains_sante > r.valeur * (SELECT count(*) FROM niveau_global g WHERE g.niveau <= n.niveau_global AND g.points_attributs IS NOT NULL)
                        + v.de_attributs_max_cumul
  UNION ALL
  -- Classes : la 2e existe exactement quand elle a des niveaux (R2) ; une spécialité se choisit au niveau de classe 10 (BDD!I2, J2)
  SELECT n.personnage_id, 'classe_2_manquante', CAST(n.niveau_classe_2 AS TEXT)
  FROM v_personnage_niveau n
  WHERE n.niveau_classe_2 > 0
    AND NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = n.personnage_id AND pc.rang = 2)
  UNION ALL
  SELECT n.personnage_id, 'classe_2_en_trop', pc.classe_id
  FROM v_personnage_niveau n JOIN personnage_classe pc ON pc.personnage_id = n.personnage_id AND pc.rang = 2
  WHERE n.niveau_classe_2 = 0
  UNION ALL
  SELECT n.personnage_id, 'classe_1_manquante', NULL
  FROM v_personnage_niveau n
  WHERE NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = n.personnage_id AND pc.rang = 1)
  UNION ALL
  SELECT pc.personnage_id, 'specialite_trop_tot', pc.specialite_id
  FROM personnage_classe pc JOIN v_personnage_niveau n ON n.personnage_id = pc.personnage_id
  WHERE pc.specialite_id IS NOT NULL
    AND CASE pc.rang WHEN 1 THEN n.niveau_classe_1 ELSE n.niveau_classe_2 END < 10
  UNION ALL
  -- Dons choisis : d'une classe du personnage, de sa spécialité s'ils en dépendent, jamais deux options exclusives ensemble
  SELECT pk.personnage_id, 'capacite_hors_classe', pk.capacite_id
  FROM personnage_capacite pk JOIN capacite c ON c.id = pk.capacite_id
  WHERE NOT EXISTS (SELECT 1 FROM personnage_classe pc WHERE pc.personnage_id = pk.personnage_id AND pc.classe_id = c.classe_id
                      AND (c.specialite_id IS NULL OR c.specialite_id = pc.specialite_id))
  UNION ALL
  SELECT a.personnage_id, 'capacites_exclusives', a.capacite_id || ' / ' || b.capacite_id
  FROM personnage_capacite a
  JOIN v_capacite_exclusive x ON x.capacite_id = a.capacite_id
  JOIN personnage_capacite b ON b.personnage_id = a.personnage_id AND b.capacite_id = x.autre_id
  WHERE a.capacite_id < b.capacite_id
  UNION ALL
  -- Sorts : d'une magie du personnage (le Potentiel Illimité « pioche ses sorts dans toutes les magies existantes », son Explication) ;
  -- NPM au plus la puissance magique du niveau (niveau_global : niveau 16 pour la 5, décision R16), le palier dont la note dit « non disponible pour
  -- les personnages avec une magie acquise » ne comptant pas pour eux. NM (décision R26) : au plus 3 sur un sort, toutes origines comprises ; ceux de niveau
  -- au plus niveau global − 1 sur un sort (BDD!BB6) et au plus les NM gagnés en tout ; au-delà, ils viennent d'un livre ou du MJ (décision R24). Depuis la
  -- décision R118 (migration 0066), les NM du MJ sont ceux de la fiche (personnage.nm_mj), pas d'un sort : les NM d'un sort sans celui de son livre
  -- comptent, au plus niveau global − 1 plus les NM du MJ sur un sort, au plus les NM gagnés plus ceux du MJ en tout (tant qu'un niveau donne un NM, la
  -- seconde règle implique la première, qui nomme le sort). Le livre d'un sort (personnage_livre_sort, décision R169, migration 0082) n'est ôté que
  -- d'un sort choisi (une ligne de personnage_sort, jointe par la clé primaire du livre : jamais deux lignes) qui a au moins 1 NM (comme
  -- lib/fiche-moteur.mjs#nmDuSort : jamais moins de 0 NM comptés) ; le livre d'un sort non choisi, en attente, ne change rien. Plafond de NPM (décision
  -- R188, migration 0097) : une magie innée qui en a un (magie.npm_plafond : le Potentiel Illimité, 3) borne aussi le NPM du sort, relevé par un don acquis
  -- (capacite_npm_plafond, v_personnage_don_acquis : « Semi-complet », 4) ; NPM au plus min(puissance du niveau, max de ces plafonds)
  SELECT ps.personnage_id, 'sort_hors_magie', ps.sort_id
  FROM personnage_sort ps JOIN sort s ON s.id = ps.sort_id JOIN personnage p ON p.id = ps.personnage_id
  WHERE s.magie_id <> COALESCE(p.magie_innee_id, '') AND s.magie_id <> COALESCE(p.magie_acquise_id, '')
    AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
  UNION ALL
  -- Spécialisations magiques (décision R236, migration 0118) : seul le bi-magie (une magie acquise, une magie innée autre que le Potentiel Illimité)
  -- choisit, une spécialisation par magie (R236 (3), personnage_specialisation_magie). Un sort d'une de ses magies qui a une spécialisation (NPM 3 à 5)
  -- hors de celle choisie pour cette magie, ou sans choix, est signalé (sort_hors_specialisation) ; une spécialisation choisie pour une magie qui n'est
  -- ni son innée ni son acquise aussi (specialisation_hors_magie). Mono-magie (R236 (2) : les deux spécialisations) et Potentiel Illimité (R236 (7) :
  -- celles de chaque magie) : jamais signalés, leurs lignes gardées sans effet. Le choix reste modifiable (R236 (6)) : signalé, jamais refusé
  SELECT ps.personnage_id, 'sort_hors_specialisation', ps.sort_id
  FROM personnage_sort ps JOIN sort s ON s.id = ps.sort_id JOIN personnage p ON p.id = ps.personnage_id
  WHERE s.specialisation_id IS NOT NULL
    AND p.magie_acquise_id IS NOT NULL AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
    AND s.magie_id IN (COALESCE(p.magie_innee_id, ''), p.magie_acquise_id)
    AND NOT EXISTS (SELECT 1 FROM personnage_specialisation_magie m
                    WHERE m.personnage_id = ps.personnage_id AND m.magie_id = s.magie_id AND m.specialisation_id = s.specialisation_id)
  UNION ALL
  SELECT m.personnage_id, 'specialisation_hors_magie', m.specialisation_id
  FROM personnage_specialisation_magie m JOIN personnage p ON p.id = m.personnage_id
  WHERE p.magie_acquise_id IS NOT NULL AND COALESCE(p.magie_innee_id, '') <> 'magies/potentiel-illimite'
    AND m.magie_id <> COALESCE(p.magie_innee_id, '') AND m.magie_id <> p.magie_acquise_id
  UNION ALL
  SELECT ps.personnage_id, 'sort_puissance', ps.sort_id || ' : NPM ' || s.niveau
  FROM personnage_sort ps
  JOIN sort s ON s.id = ps.sort_id
  JOIN personnage p ON p.id = ps.personnage_id
  JOIN v_personnage_niveau n ON n.personnage_id = ps.personnage_id
  LEFT JOIN magie mi ON mi.id = p.magie_innee_id
  WHERE s.niveau > (SELECT MAX(g.puissance_magique) FROM niveau_global g
                    WHERE g.niveau <= n.niveau_global AND (p.magie_acquise_id IS NULL OR g.puissance_magique_note IS NULL))
     OR (s.niveau > mi.npm_plafond
         AND NOT EXISTS (SELECT 1 FROM v_personnage_don_acquis a JOIN capacite_npm_plafond c ON c.capacite_id = a.capacite_id
                         WHERE a.personnage_id = ps.personnage_id AND c.npm >= s.niveau))
  UNION ALL
  SELECT ps.personnage_id, 'sort_nm_plafond', ps.sort_id || ' = ' || ps.niveau_maitrise
  FROM personnage_sort ps
  WHERE ps.niveau_maitrise > (SELECT r.valeur FROM regle_constante r WHERE r.id = 'sort.nm_max')
  UNION ALL
  SELECT ps.personnage_id, 'sort_nm_max', ps.sort_id || ' = ' || (ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END)
  FROM personnage_sort ps
  LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
  JOIN personnage p ON p.id = ps.personnage_id
  JOIN v_personnage_niveau n ON n.personnage_id = ps.personnage_id
  WHERE ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END > n.niveau_global - (SELECT r.valeur FROM regle_constante r WHERE r.id = 'sort.nm_ecart_niveau_global') + p.nm_mj
  UNION ALL
  -- NM gagnés : ceux des niveaux (v_niveau.niveaux_maitrise_cumul), plus ceux qu'écrit un don acquis (« Gagne 4 niveaux de maîtrise (NM). » de
  -- l'Ocultomancien : capacite_nm_gagne, v_personnage_don_acquis ; décision R154, migration 0076), plus ceux du MJ ; sort_nm_max ne les lit pas.
  -- Détail : « comptés / des niveaux », puis « + N des dons » et « + N du MJ » quand il y en a
  SELECT n.personnage_id, 'sorts_nm_total', (SELECT SUM(ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END) FROM personnage_sort ps
                                             LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
                                             WHERE ps.personnage_id = n.personnage_id) || ' / '
         || v.niveaux_maitrise_cumul || CASE WHEN d.nm > 0 THEN ' + ' || d.nm || ' des dons' ELSE '' END
         || CASE WHEN p.nm_mj > 0 THEN ' + ' || p.nm_mj || ' du MJ' ELSE '' END
  FROM v_personnage_niveau n JOIN v_niveau v ON v.niveau = n.niveau_global JOIN personnage p ON p.id = n.personnage_id
  JOIN (SELECT q.id AS personnage_id, COALESCE((SELECT SUM(g.nm) FROM v_personnage_don_acquis a JOIN capacite_nm_gagne g ON g.capacite_id = a.capacite_id
                                                WHERE a.personnage_id = q.id), 0) AS nm
        FROM personnage q) d ON d.personnage_id = n.personnage_id
  WHERE (SELECT SUM(ps.niveau_maitrise - CASE WHEN l.sort_id IS NULL OR ps.niveau_maitrise = 0 THEN 0 ELSE 1 END) FROM personnage_sort ps
         LEFT JOIN personnage_livre_sort l ON l.personnage_id = ps.personnage_id AND l.sort_id = ps.sort_id
         WHERE ps.personnage_id = n.personnage_id) > v.niveaux_maitrise_cumul + d.nm + p.nm_mj
  UNION ALL
  -- Bouclier (décision R481) : des matériaux, une amélioration ou une solidité n'existent qu'avec la forme, et la forme attend au moins un matériau
  SELECT p.id, 'bouclier_manquant', COALESCE((SELECT m.materiau_id FROM personnage_bouclier_materiau m WHERE m.personnage_id = p.id ORDER BY m.rang LIMIT 1),
                                             p.bouclier_amelioration_id, CAST(p.bouclier_solidite AS TEXT))
  FROM personnage p
  WHERE p.bouclier_classe_id IS NULL AND (p.bouclier_amelioration_id IS NOT NULL OR p.bouclier_solidite IS NOT NULL
    OR EXISTS (SELECT 1 FROM personnage_bouclier_materiau m WHERE m.personnage_id = p.id))
  UNION ALL
  SELECT p.id, 'bouclier_matiere_manquante', p.bouclier_classe_id
  FROM personnage p
  WHERE p.bouclier_classe_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM personnage_bouclier_materiau m WHERE m.personnage_id = p.id)
  UNION ALL
  -- chaque matériau, avec la forme, désigne un bouclier de la liste (table bouclier) : un couple que l'onglet Boucliers n'écrit pas est signalé
  SELECT p.id, 'bouclier_inconnu', p.bouclier_classe_id || ' + ' || m.materiau_id
  FROM personnage p
  JOIN personnage_bouclier_materiau m ON m.personnage_id = p.id
  WHERE p.bouclier_classe_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM bouclier b WHERE b.classe_id = p.bouclier_classe_id AND b.materiau_id = m.materiau_id)
  UNION ALL
  -- autant d'unités que la classe de la forme
  SELECT p.id, 'bouclier_quantites', SUM(m.quantite) || ' / ' || c.classe
  FROM personnage p
  JOIN bouclier_classe c ON c.id = p.bouclier_classe_id
  JOIN personnage_bouclier_materiau m ON m.personnage_id = p.id
  GROUP BY p.id, c.classe
  HAVING SUM(m.quantite) <> c.classe
  UNION ALL
  -- pas plus de matériaux différents que la constante (une ligne par matériau)
  SELECT m.personnage_id, 'bouclier_trop_de_materiaux', COUNT(*) || ' / ' || k.valeur
  FROM personnage_bouclier_materiau m
  JOIN regle_constante k ON k.id = 'bouclier.materiaux_differents_max'
  GROUP BY m.personnage_id, k.valeur
  HAVING COUNT(*) > k.valeur
  UNION ALL
  -- Posture Symbiose (décision R100) : sa magie est la magie innée ou la magie acquise du personnage, pas le Potentiel Illimité (question Q15)
  SELECT p.id, 'symbiose_magie', p.symbiose_magie_id
  FROM personnage p
  WHERE p.symbiose_magie_id IS NOT NULL
    AND (p.symbiose_magie_id = 'magies/potentiel-illimite' OR p.symbiose_magie_id NOT IN (coalesce(p.magie_innee_id, ''), coalesce(p.magie_acquise_id, '')))
  UNION ALL
  -- Maîtrises d'armes (décisions R148 à R151, migration 0076) : chaque point à choisir d'une source acquise (v_personnage_maitrise_part) a sa famille
  -- (personnage_maitrise_choix), parmi les options de sa part ; une ligne de choix relève d'une seule de ces règles : sur une famille sans maîtrise,
  -- maitrise_arme_exclue (ARME DE MONSTRES, R45) ; sinon, d'une source qui n'est plus acquise ou d'un point qu'elle n'a pas, maitrise_source_perdue ;
  -- sinon, hors des options, maitrise_hors_choix. Détail d'une ligne de choix : « source : point = famille ».
  -- Point sans famille (R148) : détail « source = nombre de points à choisir » ; l'accessoire « Un point de maîtrise d'arme » sans famille (R151),
  -- « accessoire:<emplacement> = 1 »
  SELECT a.personnage_id, 'maitrise_a_choisir', a.source_id || ' = ' || (a.points - (SELECT count(*) FROM v_personnage_maitrise_choix ch
                                                 WHERE ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points))
  FROM v_personnage_maitrise_part a
  WHERE a.genre = 'choix'
    AND (SELECT count(*) FROM v_personnage_maitrise_choix ch WHERE ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points) < a.points
  UNION ALL
  SELECT pa.personnage_id, 'maitrise_a_choisir', 'accessoire:' || pa.emplacement || ' = ' || e.valeur
  FROM personnage_accessoire pa JOIN accessoire_effet_cible e ON e.effet_id = pa.accessoire_effet_id AND e.cible = 'maitrise_arme'
  WHERE pa.arme_famille_id IS NULL
  UNION ALL
  -- Maîtrise d'arme : pas sur une famille qui n'en a pas (arme_famille.maitrisable = 0 : ARME DE MONSTRES, armes exclusives aux monstres, décision R45),
  -- ni par un choix ni par l'accessoire (« accessoire:<emplacement> : 1 = famille »)
  SELECT ch.personnage_id, 'maitrise_arme_exclue', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM v_personnage_maitrise_choix ch JOIN arme_famille f ON f.id = ch.arme_famille_id
  WHERE f.maitrisable = 0
  UNION ALL
  SELECT pa.personnage_id, 'maitrise_arme_exclue', 'accessoire:' || pa.emplacement || ' : 1 = ' || pa.arme_famille_id
  FROM personnage_accessoire pa
  JOIN accessoire_effet_cible e ON e.effet_id = pa.accessoire_effet_id AND e.cible = 'maitrise_arme'
  JOIN arme_famille f ON f.id = pa.arme_famille_id
  WHERE f.maitrisable = 0
  UNION ALL
  -- Choix d'une source perdue (classe changée, spécialité perdue, niveau baissé, don à choix retiré) ou d'un point que sa part n'a pas : la page retire
  -- ces choix (comme acquisChoixValables), la base les signale
  SELECT ch.personnage_id, 'maitrise_source_perdue', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM v_personnage_maitrise_choix ch JOIN arme_famille f ON f.id = ch.arme_famille_id
  WHERE f.maitrisable = 1
    AND NOT EXISTS (SELECT 1 FROM v_personnage_maitrise_part a WHERE a.personnage_id = ch.personnage_id AND a.source_id = ch.source AND a.genre = 'choix'
                      AND ch.rang <= a.points)
  UNION ALL
  -- Famille qui n'est pas une option de la part (Ménestrel : les quatre familles à distance, R151 ; « sauf », R138 ; catégorie, R127)
  SELECT ch.personnage_id, 'maitrise_hors_choix', ch.source || ' : ' || ch.rang || ' = ' || ch.arme_famille_id
  FROM v_personnage_maitrise_choix ch
  JOIN arme_famille f ON f.id = ch.arme_famille_id
  JOIN v_personnage_maitrise_part a ON a.personnage_id = ch.personnage_id AND a.source_id = ch.source AND a.genre = 'choix' AND ch.rang <= a.points
  WHERE f.maitrisable = 1
    AND NOT EXISTS (SELECT 1 FROM v_maitrise_arme_part_famille o WHERE o.part_id = a.part_id AND o.arme_famille_id = ch.arme_famille_id)
  UNION ALL
  -- Limite écrite par famille (R150 : Maître d'arme 2, Combattant libre 3, lignes Bimane, Frappeur, Mercenaire 1 ; « catégorie » = famille, seuls les
  -- points de cette source comptent) ; sans limite écrite, la même famille peut revenir. Détail : « source : famille = points / limite »
  SELECT a.personnage_id, 'maitrise_meme_famille', a.source_id || ' : ' || ch.arme_famille_id || ' = ' || COUNT(*) || ' / ' || a.limite_famille
  FROM v_personnage_maitrise_part a
  JOIN v_personnage_maitrise_choix ch ON ch.personnage_id = a.personnage_id AND ch.source = a.source_id AND ch.rang <= a.points
  JOIN v_maitrise_arme_part_famille o ON o.part_id = a.part_id AND o.arme_famille_id = ch.arme_famille_id
  WHERE a.genre = 'choix' AND a.limite_famille IS NOT NULL
  GROUP BY a.personnage_id, a.source_id, a.limite_famille, ch.arme_famille_id
  HAVING COUNT(*) > a.limite_famille
  UNION ALL
  -- Plafond (R149) : 4 points au plus par famille (maitrise_arme.des_max − maitrise_arme.des_sans_maitrise), les sources additionnées ; au-delà, signalé
  -- sans rien refuser, les points en trop ne donnent pas de dé. Détail : « famille = points / plafond »
  SELECT m.personnage_id, 'maitrise_plafond', m.arme_famille_id || ' = ' || m.points || ' / ' || m.points_comptes
  FROM v_personnage_maitrise_arme m
  WHERE m.points > m.points_comptes
  UNION ALL
  -- Dons « Variable » du Mage Bleu (décision R181) : un don acquis (v_personnage_don_acquis) de capacite_variable obtient une entrée du tableau libre
  -- de sa classe (classe_annexe_entree), sur la ligne de sa magie innée, ou acquise pour Secondaire (capacite_variable.magie). Don qui vise la magie
  -- acquise sans magie acquise : il ne se choisit pas (détail : le don)
  SELECT a.personnage_id, 'don_obtenu_sans_magie_acquise', a.capacite_id
  FROM v_personnage_don_acquis a
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = a.personnage_id
  WHERE v.magie = 'acquise' AND p.magie_acquise_id IS NULL
  UNION ALL
  -- Don acquis sans choix, quand sa liste garde une entrée que la fiche n'a pas prise (« chaque entrée ne se prend qu'une fois ») : sans entrée libre
  -- (une magie à 3 entrées pour 4 dons « Variable », question Q96 ; une magie absente ou sans ligne), rien n'est exigé (détail : le don)
  SELECT a.personnage_id, 'don_obtenu_a_choisir', a.capacite_id
  FROM v_personnage_don_acquis a
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = a.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM personnage_don_obtenu o WHERE o.personnage_id = a.personnage_id AND o.source = a.capacite_id)
    AND EXISTS (SELECT 1 FROM classe_annexe_entree e
                WHERE e.classe_id = a.classe_id
                  AND e.magie_id = CASE v.magie WHEN 'innee' THEN p.magie_innee_id ELSE p.magie_acquise_id END
                  AND NOT EXISTS (SELECT 1 FROM personnage_don_obtenu o WHERE o.personnage_id = a.personnage_id AND o.entree_id = e.id))
  UNION ALL
  -- Un choix relève d'une seule règle : d'un don qui n'est plus acquis (classe, spécialité, niveau, don à choix perdus) ou qui n'est pas un don
  -- « Variable », don_obtenu_source_perdue (gardé sans effet, comme maitrise_source_perdue) ; sinon, d'une entrée hors de la liste du don (autre classe,
  -- autre magie, magie visée absente), don_obtenu_hors_liste. Détail : « source = entrée »
  SELECT o.personnage_id, 'don_obtenu_source_perdue', o.source || ' = ' || o.entree_id
  FROM personnage_don_obtenu o
  WHERE NOT EXISTS (SELECT 1 FROM v_personnage_don_acquis a JOIN capacite_variable v ON v.capacite_id = a.capacite_id
                    WHERE a.personnage_id = o.personnage_id AND a.capacite_id = o.source)
  UNION ALL
  SELECT o.personnage_id, 'don_obtenu_hors_liste', o.source || ' = ' || o.entree_id
  FROM personnage_don_obtenu o
  JOIN v_personnage_don_acquis a ON a.personnage_id = o.personnage_id AND a.capacite_id = o.source
  JOIN capacite_variable v ON v.capacite_id = a.capacite_id
  JOIN personnage p ON p.id = o.personnage_id
  WHERE NOT EXISTS (SELECT 1 FROM classe_annexe_entree e
                    WHERE e.id = o.entree_id AND e.classe_id = a.classe_id
                      AND e.magie_id = CASE v.magie WHEN 'innee' THEN p.magie_innee_id ELSE p.magie_acquise_id END)
  UNION ALL
  -- Équipement : chaque amélioration vise le bon genre d'objet ; celle d'une arme, du catalogue ou élémentaire, est une ligne du tableau fondu des armes
  -- (cible 'arme' : décision R167, migration 0081)
  SELECT pa.personnage_id, 'amelioration_cible', pa.rang || ' : ' || ae.id
  FROM personnage_arme pa JOIN amelioration_equipement ae ON ae.id = pa.amelioration_id
  WHERE ae.cible <> 'arme'
  UNION ALL
  -- Arme élémentaire d'une magie que le personnage n'a ni en innée ni en acquise (page « Pièces élémentaires » : « il est nécessaire de posséder la magie
  -- pour utiliser les armes ou les armures » ; décision R167 : « les armes élémentaires de ses magies (innée et acquise, sans le Potentiel Illimité) »,
  -- le Potentiel Illimité n'en ouvre aucune autre) : signalée, jamais refusée. Détail : « rang : arme élémentaire »
  SELECT pa.personnage_id, 'arme_elementaire_hors_magie', pa.rang || ' : ' || ael.id
  FROM personnage_arme pa
  JOIN arme_elementaire ael ON ael.id = pa.arme_elementaire_id
  JOIN personnage p ON p.id = pa.personnage_id
  WHERE ael.magie_id <> COALESCE(p.magie_innee_id, '') AND ael.magie_id <> COALESCE(p.magie_acquise_id, '')
  UNION ALL
  -- Arme légendaire dont le bloc de ce rang n'existe plus (une forme retirée de son objet, décision R524) : signalée, jamais refusée. Détail : « rang : objet#bloc »
  SELECT pa.personnage_id, 'arme_legendaire_sans_forme', pa.rang || ' : ' || pa.objet_legendaire_id || '#' || pa.objet_legendaire_rang
  FROM personnage_arme pa
  WHERE pa.objet_legendaire_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM objet_legendaire_bloc b WHERE b.page_id = pa.objet_legendaire_id AND b.rang = pa.objet_legendaire_rang)
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'armure : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.armure_amelioration_id
  WHERE ae.cible <> 'armure'
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'armure élémentaire : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.armure_amelioration_elementaire_id
  WHERE ae.cible <> 'armure_elementaire'
  UNION ALL
  SELECT p.id, 'amelioration_cible', 'bouclier : ' || ae.id
  FROM personnage p JOIN amelioration_equipement ae ON ae.id = p.bouclier_amelioration_id
  WHERE ae.cible <> 'bouclier'
  UNION ALL
  -- Armure (décisions R95, R165) : une armure, de base ou élémentaire, jamais les deux (armure_double ; détail « armure / armure élémentaire ») ; une
  -- amélioration n'existe qu'avec son armure (armure_manquante) ; jamais une armure « Familier » (armure_familier) ; une armure élémentaire d'une
  -- magie innée ou acquise du personnage (armure_magie_absente ; le Potentiel Illimité n'en a pas) ; une partie n'a de solidité que si l'armure
  -- l'a (armure_partie_hors_armure) : une armure élémentaire a ses six parties, jamais « armure-complete » ; une armure de base à solidité unifiée
  -- (armure.solidite_uni = 1) n'a que « armure-complete », les autres les six parties (sans armure, toute partie est signalée ; une armure élémentaire
  -- compte comme une armure sans cran uni). Une fiche qui porte les deux armures est jugée sur l'élémentaire.
  SELECT p.id, 'armure_double', p.armure_id || ' / ' || p.armure_elementaire_id
  FROM personnage p
  WHERE p.armure_id IS NOT NULL AND p.armure_elementaire_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_manquante', p.armure_amelioration_id
  FROM personnage p
  WHERE p.armure_id IS NULL AND p.armure_amelioration_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_manquante', p.armure_amelioration_elementaire_id
  FROM personnage p
  WHERE p.armure_elementaire_id IS NULL AND p.armure_amelioration_elementaire_id IS NOT NULL
  UNION ALL
  SELECT p.id, 'armure_familier', p.armure_id
  FROM personnage p JOIN armure a ON a.id = p.armure_id
  WHERE a.type = 'Familier'
  UNION ALL
  SELECT p.id, 'armure_magie_absente', p.armure_elementaire_id
  FROM personnage p JOIN armure_elementaire e ON e.id = p.armure_elementaire_id
  WHERE e.magie_id NOT IN (coalesce(p.magie_innee_id, ''), coalesce(p.magie_acquise_id, ''))
  UNION ALL
  SELECT ap.personnage_id, 'armure_partie_hors_armure', ap.emplacement_id
  FROM personnage_armure_partie ap JOIN personnage p ON p.id = ap.personnage_id LEFT JOIN armure a ON a.id = p.armure_id
  WHERE (p.armure_elementaire_id IS NULL AND a.id IS NULL)
     OR (CASE WHEN p.armure_elementaire_id IS NOT NULL THEN 0 ELSE COALESCE(a.solidite_uni, 0) END = 1) <> (ap.emplacement_id = 'armure-complete')
  UNION ALL
  -- Accessoire : valeur tirée dans la fourchette de l'effet
  SELECT pa.personnage_id, 'accessoire_valeur', pa.emplacement || ' = ' || COALESCE(CAST(pa.valeur AS TEXT), '(absente)')
  FROM personnage_accessoire pa JOIN accessoire_effet ae ON ae.id = pa.accessoire_effet_id
  WHERE (ae.bonus_min IS NULL) <> (pa.valeur IS NULL)
     OR pa.valeur < ae.bonus_min OR pa.valeur > ae.bonus_max;

-- ====================================================================================================================
-- 14. ÉDITION : le journal des modifications faites depuis le site de dev (saisie, jamais importée ; migration 0017)
-- Demande du propriétaire : sur le site de dev (serveur de test, service lancé avec MAVERICK_EDITION=1), les pages du guide, des races, des magies,
-- des classes et des métiers se modifient en place. Le service écrit chaque modification dans la base vivante ET dans ce journal, dans la même
-- transaction (docs/sql/conception.md §10.3) : une ligne par ligne de table touchée (dérivées comprises), avec ses valeurs avant et après. Le journal
-- sert à deux choses : rejouer les modifications quand une livraison refait la base vivante (client/serveur/edition-journal.mjs) et montrer sur les
-- pages statiques ce qui a changé depuis leur construction (le rapatriement dans data/rows est retiré au lot 12).
-- Comme la section 13, ces tables n'ont ni `origine`, ni `source_ref`, ni `remarque`, et restent VIDES dans un extrait. Instants : ISO 8601 en UTC.
-- ====================================================================================================================

-- Un enregistrement fait depuis une page (le bouton de confirmation) : toutes ses modifications passent ou aucune.
-- Un lot en conflit est résolu sur /mise-a-jour/ : resolu_le, resolu_par, resolution (migration 0072). Ses lignes de `modification` restent
-- 'conflit', avec leur `detail`, comme trace : le lot n'est jamais effacé ; ce qui en est gardé passe par un NOUVEAU lot normal du journal.
CREATE TABLE modification_lot (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),   -- UUID tiré par le service
  fait_le    TEXT    NOT NULL CHECK (fait_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  auteur_id  TEXT    REFERENCES utilisateur(id),                     -- NULL avant la connexion Discord (1.0) : quiconque ouvre le site de dev
  page_id    TEXT    CHECK (page_id IS NULL OR length(page_id) > 0), -- page d'où l'enregistrement est fait (« races/elfe-noir ») ; sans clé étrangère :
                                                                     -- une page créée par l'édition peut ne pas encore être dans les règles livrées
  resume     TEXT    NOT NULL CHECK (length(resume) > 0),            -- « Métier Forgeron : bonus_brut » : ce que le service a fait, lisible
  resolu_le  TEXT    CHECK (resolu_le IS NULL OR resolu_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
                                                                     -- instant de la résolution du conflit (UTC, à la seconde) ; NULL : pas résolu
  resolu_par TEXT    REFERENCES modification_lot(id) CHECK (resolu_par IS NULL OR (resolu_le IS NOT NULL AND resolu_par <> id)),
                                                                     -- le lot normal qui reprend celui-ci ; NULL : pas résolu, ou tous les choix ont
                                                                     -- abandonné (rien à écrire). Sans index : un lot n'est jamais effacé, la clé
                                                                     -- n'est jamais vérifiée côté parent ; lue par id (migration 0179)
  resolution TEXT    CHECK ((resolution IS NULL) = (resolu_le IS NULL) AND (resolution IS NULL OR (json_valid(resolution) AND json_type(resolution) = 'array'))),
                                                                     -- les choix faits : [{"rang": n, "colonne": "corps_md" | null, "choix": 1 | 2 | 3}] ;
                                                                     -- la valeur saisie au choix 3 est dans le nouveau lot, pas ici
  nature     TEXT    NOT NULL DEFAULT 'saisie' CHECK (nature IN ('saisie', 'source', 'decision', 'migration', 'code')),
                                                                     -- d'où vient le lot (migration 0127, R275) : 'saisie' = fait sur le site de dev ;
                                                                     -- 'source' = réimport d'une source ; 'decision' = application d'une décision du
                                                                     -- propriétaire (son numéro dans `decision`) ; 'migration' = changement de données du
                                                                     -- dépôt ; 'code' = recalcul après un changement de code
  decision   TEXT    CHECK ((nature = 'decision') = (decision IS NOT NULL) AND (decision IS NULL OR (decision GLOB 'R[0-9]*' AND decision NOT GLOB 'R*[^0-9]*'))),
                                                                     -- numéro de la décision appliquée (« R275 », docs/decisions-regles.md) ;
                                                                     -- présent si et seulement si nature = 'decision'
  auteur_nom TEXT    CHECK (auteur_nom IS NULL OR length(auteur_nom) > 0)
                                                                     -- le nom de l'auteur, gardé quand son compte est supprimé (migration 0191, R416 :
                                                                     -- visible des seuls Créateurs). Posé à l'ouverture du lot (client/serveur/edition-journal.mjs#ouvrirLot) ;
                                                                     -- le déclencheur modification_lot_auteur_nom_ajout le complète si le service l'a omis, et
                                                                     -- utilisateur_garde_le_nom_des_lots le garde puis met auteur_id à NULL à l'effacement du compte.
                                                                     -- NULL : lot sans auteur (avant la connexion Discord)
) STRICT;
CREATE INDEX modification_lot_auteur ON modification_lot (auteur_id);  -- la clé étrangère vérifiée à l'effacement d'un compte (R312, R416) : sans cet index, chaque effacement
                                                                     -- parcourt la table ; lu aussi par client/serveur/utilisateurs.mjs#referencesBloquantes ; entier : un index partiel n'y sert pas

-- R416 : le nom de l'auteur d'un lot survit à son compte. À l'ajout d'un lot qui a un auteur mais pas de nom, le nom du compte est recopié (le service le pose déjà
-- à l'ouverture : le nom gardé est celui du moment, jamais écrasé). Une table STRICT à clé étrangère n'étant pas reconstruite pour un CHECK, ce lien
-- (auteur_id présent => auteur_nom présent) est tenu par ce déclencheur.
CREATE TRIGGER modification_lot_auteur_nom_ajout AFTER INSERT ON modification_lot
WHEN NEW.auteur_id IS NOT NULL AND NEW.auteur_nom IS NULL
BEGIN
  UPDATE modification_lot SET auteur_nom = (SELECT u.nom_affichage FROM utilisateur u WHERE u.id = NEW.auteur_id) WHERE id = NEW.id;
END;

-- Avant l'effacement d'un compte : ses lots gardent le nom (celui de l'ouverture s'il existe, sinon le nom du compte) et perdent la clé vers le compte,
-- si bien que la clé étrangère ne bloque plus l'effacement (R312, R416).
CREATE TRIGGER utilisateur_garde_le_nom_des_lots BEFORE DELETE ON utilisateur
BEGIN
  UPDATE modification_lot SET auteur_nom = COALESCE(auteur_nom, OLD.nom_affichage), auteur_id = NULL WHERE auteur_id = OLD.id;
END;

-- Une ligne de table touchée par un lot. `cle` = la clé primaire de la ligne ({"id": "metiers/forgeron"}) ; `avant` / `apres` = les colonnes
-- modifiées (toute la ligne pour une insertion ou une suppression). État : 'en_attente' (dans la base vivante, pas encore dans les règles livrées),
-- 'integree' (les règles contiennent déjà la ligne, sans qu'une livraison l'ait apportée : le rejeu l'a trouvée faite), 'conflit' (les règles livrées
-- ont changé la ligne autrement : elle n'est pas rejouée, `detail` dit pourquoi). Un lot en conflit le reste en entier jusqu'à sa résolution
-- (modification_lot.resolu_le), qui écrit un nouveau lot ; ses lignes restent alors 'conflit', comme trace.
-- Une ligne LIVRÉE (sa clé (lot_id, rang) est dans historique_modification, section 15) quitte ce journal : elle ne vit plus que dans l'historique
-- (migration 0182, serveur/base-vivante.mjs#integrerLivrees) ; l'en-tête du lot (modification_lot) reste.
CREATE TABLE modification (
  lot_id     TEXT    NOT NULL REFERENCES modification_lot(id),
  rang       INTEGER NOT NULL CHECK (rang >= 1),                     -- ordre d'application dans le lot
  table_nom  TEXT    NOT NULL CHECK (length(table_nom) > 0 AND table_nom NOT GLOB '*[^a-z0-9_]*'),
  cle        TEXT    NOT NULL CHECK (json_valid(cle) AND json_type(cle) = 'object'),
  operation  TEXT    NOT NULL CHECK (operation IN ('inserer', 'modifier', 'supprimer')),
  avant      TEXT    CHECK (avant IS NULL OR (json_valid(avant) AND json_type(avant) = 'object')),
  apres      TEXT    CHECK (apres IS NULL OR (json_valid(apres) AND json_type(apres) = 'object')),
  etat       TEXT    NOT NULL CHECK (etat IN ('en_attente', 'integree', 'conflit')),
  detail     TEXT,                                                   -- raison d'un conflit ; NULL sinon
  apercu     TEXT    CHECK (apercu IS NULL OR (json_valid(apercu) AND json_type(apercu) = 'array')),
                                                                     -- page du guide : le HTML de l'éditeur, un élément par morceau de texte du corps,
                                                                     -- que le site montre tant que la page construite ne l'a pas (assaini à l'affichage)
  PRIMARY KEY (lot_id, rang),
  CHECK ((operation = 'inserer') = (avant IS NULL)),
  CHECK ((operation = 'supprimer') = (apres IS NULL)),
  CHECK ((etat = 'conflit') = (detail IS NOT NULL))
) STRICT;
CREATE INDEX modification_etat ON modification (etat);
CREATE INDEX modification_ligne ON modification (table_nom, cle);

-- Un lot de changements déposé par une session de Claude (lot 6 du chantier « la base du site de dev devient la source de vérité », R274, R275 ;
-- migration 0128 ; format : client/src/lib/lot-de-changements.mjs). Le dépôt n'écrit rien dans le contenu : le service l'essaie à blanc sur une
-- copie, puis le propriétaire l'applique ou le refuse. L'application écrit les tables et un lot du journal (`lot_id`, de la nature du lot) d'un seul
-- bloc ; une valeur changée entre-temps n'est pas écrite. « Annuler ce lot » écrit un autre lot du journal (`annulation_lot_id`). Une proposition
-- n'est jamais effacée. Sans index sur `etat` : petite table, lue par id ou en entier.
CREATE TABLE lot_de_changements (
  id                TEXT    NOT NULL PRIMARY KEY CHECK (length(id) > 0),   -- UUID tiré par le service
  depose_le         TEXT    NOT NULL CHECK (depose_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  titre             TEXT    NOT NULL CHECK (length(titre) > 0),            -- l'en-tête du lot, tiré du dépôt (titre, nature, decision, auteur : les colonnes font foi, 0181)
  nature            TEXT    NOT NULL CHECK (nature IN ('source', 'decision', 'migration', 'code')),
                                                                           -- celle de modification_lot.nature, jamais 'saisie' (un lot n'est pas une
                                                                           -- saisie du site) ; recopiée de l'en-tête, comme `decision`
  decision          TEXT    CHECK (decision IS NULL OR (decision GLOB 'R[0-9]*' AND decision NOT GLOB 'R*[^0-9]*')),
                                                                           -- numéro de la décision appliquée (« R275 ») ; présent ssi nature = 'decision'
  auteur            TEXT    CHECK (auteur IS NULL OR length(auteur) > 0),  -- texte libre de l'en-tête ; NULL : non dit
  contenu           TEXT    NOT NULL CHECK (json_valid(contenu) AND json_type(contenu) = 'object'
                                   AND coalesce(json_type(contenu, '$.operations'), '') = 'array'),
                                                                           -- le lot déposé sans ce que disent les colonnes de l'en-tête : operations (et format) ; une clé d'en-tête n'y reste que si elle diffère de sa colonne (0181, F3)
  etat              TEXT    NOT NULL CHECK (etat IN ('propose', 'applique', 'refuse', 'annule')),
  essai             TEXT    CHECK (essai IS NULL OR (json_valid(essai) AND json_type(essai) = 'object')),
                                                                           -- le dernier essai à blanc (aperçu, contrôles) ; NULL : jamais essayé
  essaye_le         TEXT    CHECK (essaye_le IS NULL OR essaye_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  decide_le         TEXT    CHECK (decide_le IS NULL OR decide_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
                                                                           -- instant de l'application ou du refus ; NULL ssi etat = 'propose'
  lot_id            TEXT    REFERENCES modification_lot(id),               -- le lot du journal écrit à l'application ; présent ssi appliqué ou annulé
  verrous_ouverts   TEXT    CHECK (verrous_ouverts IS NULL OR (json_valid(verrous_ouverts) AND json_type(verrous_ouverts) = 'array'
                                   AND json_type(verrous_ouverts, '$[0]') IS NOT NULL)),
                                                                           -- les numéros « R… » que le propriétaire a accepté d'ouvrir au clic
                                                                           -- d'application ; NULL : aucun verrou ouvert
  annule_le         TEXT    CHECK (annule_le IS NULL OR annule_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  annulation_lot_id TEXT    REFERENCES modification_lot(id),               -- le lot du journal qui annule celui-ci ; présent ssi etat = 'annule'
  bilan             TEXT    CHECK (bilan IS NULL OR (json_valid(bilan) AND json_type(bilan) = 'object')),
                                                                           -- ce que l'application a fait : opérations écrites, valeurs changées
                                                                           -- entre-temps et non écrites (avec la valeur trouvée au clic), numéros
                                                                           -- donnés ; NULL ssi proposé ou refusé
  CHECK ((nature = 'decision') = (decision IS NOT NULL)),
  CHECK ((essai IS NULL) = (essaye_le IS NULL)),
  CHECK ((etat = 'propose') = (decide_le IS NULL)),
  CHECK ((etat IN ('applique', 'annule')) = (lot_id IS NOT NULL)),
  CHECK ((etat = 'annule') = (annule_le IS NOT NULL)),
  CHECK ((etat = 'annule') = (annulation_lot_id IS NOT NULL)),
  CHECK ((etat IN ('applique', 'annule')) = (bilan IS NOT NULL)),
  CHECK (verrous_ouverts IS NULL OR etat IN ('applique', 'annule')),
  CHECK (annulation_lot_id IS NULL OR annulation_lot_id <> lot_id),
  CHECK (essaye_le IS NULL OR essaye_le >= depose_le),
  CHECK (decide_le IS NULL OR decide_le >= depose_le),
  CHECK (annule_le IS NULL OR annule_le >= decide_le)
) STRICT;
-- un lot du journal n'est écrit que par une application ou une annulation (index aussi des clés étrangères)
CREATE UNIQUE INDEX lot_de_changements_lot ON lot_de_changements (lot_id);
CREATE UNIQUE INDEX lot_de_changements_annulation ON lot_de_changements (annulation_lot_id);

-- Le plus haut numéro jamais donné, par table et colonne de clé entière (lot 6 du chantier, garde-fou 11 : « Un numéro n'est jamais redonné, même
-- par un lot ou après une restauration » ; migration 0128). Jamais diminué : le service le monte quand il donne un numéro (application d'un lot).
-- Le numéro suivant dépasse le maximum de ce plafond, de la table et des traces du journal (`modification`) et de l'historique
-- (`historique_modification`) : une ligne retirée, un lot annulé ou une base restaurée ne font pas redonner un numéro.
CREATE TABLE numero_donne (
  table_nom TEXT    NOT NULL CHECK (length(table_nom) > 0 AND table_nom NOT GLOB '*[^a-z0-9_]*'),
  colonne   TEXT    NOT NULL CHECK (length(colonne) > 0 AND colonne NOT GLOB '*[^a-z0-9_]*'),
  plafond   INTEGER NOT NULL CHECK (plafond >= 0),
  PRIMARY KEY (table_nom, colonne)
) STRICT;

-- La note de version en préparation sur le site de dev (page /mise-a-jour/ : le champ libre que les admins remplissent, en plus de la liste
-- calculée ; migration 0023). Une seule ligne. `livraison_id` : la livraison figée quand « Effectuer la mise à jour » est lancée (son texte part avec elle ;
-- migration 0182, ex-`lot`) ; la ligne est vidée quand une livraison apporte la note de version de cette livraison (client/serveur/base-vivante.mjs).
CREATE TABLE note_version_brouillon (
  id          INTEGER NOT NULL PRIMARY KEY CHECK (id = 1),
  texte       TEXT,                                                  -- Markdown ; NULL : rien d'écrit
  modifie_le  TEXT    CHECK (modifie_le IS NULL OR modifie_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  livraison_id TEXT   CHECK (livraison_id IS NULL OR length(livraison_id) > 0),
  majeure     INTEGER CHECK (majeure IS NULL OR majeure = 1)         -- la case « Version majeure » (migration 0070) : 1 = cochée, la prochaine mise à jour
                                                                     -- est la X+1.0 (PR de livraison avec [V: X+1]) ; NULL = décochée ; part avec le lot
) STRICT;

-- Ce que la base a reçu : une ligne par migration data/migrations/NNNN-<nom>.sql reçue par CETTE base (lot 7 du chantier « la base du site de dev
-- devient la source de vérité », R274, R275 ; migration 0129). Propre à chaque base : un extrait la garde VIDE, le
-- service remplit celle de sa base vivante, jamais dans un extrait ni un paquet (lib/tables-de-la-base.mjs#TABLES_DU_JOURNAL). Une ligne n'est jamais
-- réécrite : une migration reçue l'est une fois, sur place ou par une reconstruction. Sans index : petite table, lue par numéro ou en entier.
CREATE TABLE migration_recue (
  numero          INTEGER NOT NULL PRIMARY KEY CHECK (numero >= 1),        -- le NNNN du fichier (« 129 » pour 0129-…)
  fichier         TEXT    NOT NULL CHECK (fichier GLOB '[0-9][0-9][0-9][0-9]-?*.sql' AND fichier NOT GLOB '*[^a-z0-9.-]*'
                                          AND CAST(substr(fichier, 1, 4) AS INTEGER) = numero),
                                                                           -- nom du fichier dans data/migrations/ (« 0129-migrations-recues.sql »)
  empreinte       TEXT    NOT NULL CHECK (length(empreinte) = 64 AND empreinte NOT GLOB '*[^0-9a-f]*'),
                                                                           -- sha256 du fichier SQL reçu, octets tels quels, en hexadécimal minuscule :
                                                                           -- une migration fusionnée ne se modifie plus, un écart se voit
  recue_le        TEXT    NOT NULL CHECK (recue_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  mode            TEXT    NOT NULL CHECK (mode IN ('reconstruction', 'sur_place')),
                                                                           -- 'reconstruction' : base refaite depuis le dépôt à une version qui la
                                                                           -- contient ; 'sur_place' : appliquée par le service à la base en place
  version_du_site TEXT    CHECK (version_du_site IS NULL OR (version_du_site GLOB '[0-9]*.[0-9]*.[0-9]*'
                                 AND version_du_site NOT GLOB '*[^0-9.]*' AND version_du_site NOT GLOB '*.*.*.*'))
                                                                           -- version X.Y.Z du site qui l'a reçue (client/package.json) ; NULL : non dite
) STRICT;

-- ====================================================================================================================
-- 15. NOTES DE VERSION : ce que chaque version a changé dans les règles, et l'historique des modifications faites sur le site de dev
-- Page /mise-a-jour/ ; migration 0023 ; demande du propriétaire. Écrites par le processus « Effectuer la mise à jour » (.github/workflows/mise-a-jour.yml)
-- dans la PR qui apporte les modifications du site, juste avant la livraison dev → master : la production montre la dernière note, et l'historique de toutes.
-- Elles font partie du contenu (les règles) : le site les lit au build.
-- ====================================================================================================================

-- Une version livrée (dev → master) : « 0.2 » (X.Y : la production ne porte que deux chiffres), sa date, le champ libre des admins.
CREATE TABLE note_version (
  version     TEXT    NOT NULL PRIMARY KEY CHECK (version GLOB '[0-9]*.[0-9]*' AND version NOT GLOB '*[^0-9.]*' AND version NOT GLOB '*.*.*'),
  publiee_le  TEXT    NOT NULL CHECK (publiee_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  depuis      TEXT    CHECK (depuis IS NULL OR (depuis GLOB '[0-9]*.[0-9]*' AND depuis NOT GLOB '*[^0-9.]*')),
                                                                     -- version de production d'où part la liste (master avant la livraison)
  texte       TEXT,                                                  -- champ libre des admins (Markdown) ; NULL : rien d'écrit
  livraison_id TEXT   CHECK (livraison_id IS NULL OR length(livraison_id) > 0),
                                                                     -- la livraison figée sur le site de dev qui l'a produite (identifiant du paquet ;
                                                                     -- migration 0182, ex-`lot` : ce n'est pas un lot du journal)
  exemple     INTEGER NOT NULL DEFAULT 0 CHECK (exemple IN (0, 1))   -- 1 : donnée de démonstration (lorem ipsum, demande du propriétaire tant qu'aucune
                                                                     -- version n'a été livrée), retirée par la première vraie mise à jour
) STRICT;
-- Une livraison n'a qu'une note réelle (migration 0149) : serveur/paquet.mjs lit « WHERE livraison_id = ? AND exemple = 0 » ; les notes sans livraison et les notes d'exemple n'y comptent pas.
CREATE UNIQUE INDEX note_version_livraison ON note_version (livraison_id) WHERE livraison_id IS NOT NULL AND exemple = 0;

-- Une ligne de la liste calculée : une modification d'un champ d'une entité entre la production et la nouvelle version. `domaine` range la ligne
-- (sorts, magies, classes et leurs dons, races, métiers, guide, Codex, bestiaire : migration 0032 ; armes : 0034 ; composants : 0040 ; chronologie, mots-clés : 0043 ;
-- armures et boucliers : 0046 ; équipement, les panneaux de règles des pages de l'équipement : 0056), `groupe` et `entite` la nomment (« Lumière » › « Flash »), au nom qu'elle porte
-- dans la nouvelle version (l'ancien pour une entité retirée). `sens` : la couleur (vert, rouge, gris) d'après les critères du propriétaire
-- (client/src/lib/notes-de-version.mjs) ; le détail d'une case qui se lit en morceaux (valeur de base, expression de NM), chacun avec son sens : note_version_ligne_partie
-- (migration 0156 : c'était la colonne JSON `parties`).
-- `table_nom`, `cle`, `colonne` : la trace de la ligne de la base d'où elle vient.
CREATE TABLE note_version_ligne (
  version     TEXT    NOT NULL REFERENCES note_version(version) ON DELETE CASCADE,
  rang        INTEGER NOT NULL CHECK (rang >= 1),                    -- ordre d'affichage
  domaine     TEXT    NOT NULL CHECK (domaine IN ('sorts', 'magies', 'classes', 'races', 'metiers', 'guide', 'codex', 'bestiaire', 'armes', 'composants', 'chronologie', 'mots-cles', 'armures', 'equipement')),
  groupe      TEXT    CHECK (groupe IS NULL OR length(groupe) > 0),
  entite      TEXT    NOT NULL CHECK (length(entite) > 0),
  champ       TEXT    CHECK (champ IS NULL OR length(champ) > 0),    -- libellé de la colonne (« Coût ») ; NULL : l'entité entière (ajoutée, retirée)
  nature      TEXT    NOT NULL CHECK (nature IN ('ajoute', 'retire', 'modifie')),
  avant       TEXT,
  apres       TEXT,
  sens        TEXT    NOT NULL CHECK (sens IN ('amelioration', 'affaiblissement', 'neutre')),
  table_nom   TEXT    CHECK (table_nom IS NULL OR (length(table_nom) > 0 AND table_nom NOT GLOB '*[^a-z0-9_]*')),
  cle         TEXT    CHECK (cle IS NULL OR (json_valid(cle) AND json_type(cle) = 'object' AND cle <> '{}')),  -- clés dans l'ordre de la clé primaire de table_nom (0181, F10) ; NULL : ligne agrégée (F8)
  colonne     TEXT    CHECK (colonne IS NULL OR length(colonne) > 0),
  PRIMARY KEY (version, rang),
  CHECK (nature <> 'ajoute' OR avant IS NULL),                      -- ajouté : rien avant (l'entité, ou un champ qui n'existait pas)
  CHECK (nature <> 'retire' OR apres IS NULL),                      -- retiré : rien après
  CHECK (nature <> 'modifie' OR champ IS NOT NULL)                  -- modifié : un champ précis
) STRICT;

-- Un morceau du détail d'une ligne (migration 0156, constat F7 de la relecture du 2026-12-14) : `n` son rang dans la ligne (1, 2…), `partie` ce qu'il détaille
-- ('valeur' : la valeur de base de la case ; 'nm' : l'expression de NM), avant et après tels qu'écrits (NULL : rien de ce côté), `sens` la couleur de ce morceau.
-- Le `sens` de la ligne est calculé de ses morceaux (client/src/lib/notes-de-version-sens.mjs#sensDuChangement) et reste stocké sur la ligne. Une ligne sans
-- détail n'a aucun morceau. Lire avec ORDER BY version, rang, n.
CREATE TABLE note_version_ligne_partie (
  version     TEXT    NOT NULL,
  rang        INTEGER NOT NULL,
  n           INTEGER NOT NULL CHECK (n >= 1),
  partie      TEXT    NOT NULL CHECK (partie IN ('valeur', 'nm')),
  avant       TEXT,
  apres       TEXT,
  sens        TEXT    NOT NULL CHECK (sens IN ('amelioration', 'affaiblissement', 'neutre')),
  PRIMARY KEY (version, rang, n),
  FOREIGN KEY (version, rang) REFERENCES note_version_ligne (version, rang) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

-- Le journal du site de dev une fois livré : qui a changé quoi, quand, avant et après (docs/feuille-de-route.md : modifications historisées). Les tests qui
-- vérifient l'import (effectifs, textes cités, fidélité d'une page à son onglet) s'en servent pour ne plus contrôler ce que le site a modifié : le propriétaire
-- a fait du site la source des règles. Deux tables (migration 0180, constat F1 de la relecture du 2026-12-14) : l'en-tête du lot, puis ses lignes.
-- Un lot : son en-tête (comme modification_lot). `version` : la note de version qui le contient ; NULL : pas encore livré, rien d'autre (R381 : les lots d'avant
-- la 0.7, « rapatriés à la main », sont rattachés à la version qui les contient, la mention n'est pas gardée).
CREATE TABLE historique_lot (
  lot_id      TEXT    NOT NULL PRIMARY KEY CHECK (length(lot_id) > 0),
  fait_le     TEXT    NOT NULL CHECK (fait_le GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  resume      TEXT    NOT NULL CHECK (length(resume) > 0),          -- résumé du lot (modification_lot.resume)
  nature      TEXT    NOT NULL DEFAULT 'saisie' CHECK (nature IN ('saisie', 'source', 'decision', 'migration', 'code')),
                                                                     -- celle du lot (modification_lot.nature, migration 0127) ; les lots d'avant la 0127
                                                                     -- sont des saisies du site de dev
  decision    TEXT    CHECK ((nature = 'decision') = (decision IS NOT NULL) AND (decision IS NULL OR (decision GLOB 'R[0-9]*' AND decision NOT GLOB 'R*[^0-9]*'))),
                                                                     -- celle du lot (modification_lot.decision)
  version     TEXT    REFERENCES note_version(version)               -- version qui l'a livré ; NULL : pas encore livré
) STRICT;
CREATE INDEX historique_lot_version ON historique_lot (version) WHERE version IS NOT NULL;   -- les lots livrés par une version ; clé étrangère vers note_version

-- Une ligne d'un lot (une ligne de table touchée, comme `modification`) : lue par rang dans son lot.
CREATE TABLE historique_modification (
  lot_id      TEXT    NOT NULL REFERENCES historique_lot(lot_id) ON DELETE CASCADE,
  rang        INTEGER NOT NULL CHECK (rang >= 1),
  table_nom   TEXT    NOT NULL CHECK (length(table_nom) > 0 AND table_nom NOT GLOB '*[^a-z0-9_]*'),
  cle         TEXT    NOT NULL CHECK (json_valid(cle) AND json_type(cle) = 'object'),
  operation   TEXT    NOT NULL CHECK (operation IN ('inserer', 'modifier', 'supprimer')),
  avant       TEXT    CHECK (avant IS NULL OR (json_valid(avant) AND json_type(avant) = 'object')),
  apres       TEXT    CHECK (apres IS NULL OR (json_valid(apres) AND json_type(apres) = 'object')),
  PRIMARY KEY (lot_id, rang),
  CHECK ((operation = 'inserer') = (avant IS NULL)),
  CHECK ((operation = 'supprimer') = (apres IS NULL))
) STRICT;
CREATE INDEX historique_modification_ligne ON historique_modification (table_nom, cle);
CREATE INDEX historique_modification_suppression ON historique_modification (lot_id) WHERE operation = 'supprimer';  -- les lignes supprimées par le site,
                                                                     -- lues par les contrôles du contenu (controles-du-contenu.mjs, migration 0179)
