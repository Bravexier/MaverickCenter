---
name: base-sqlite
description: "Base SQLite : data/schema.sql (sections, tables STRICT, vues), contenu lu par l'extrait du site de dev, commandes db:*, colonne remarque, onglet DB /donnees/, identifiants figés. À charger avant de lire, modifier ou relire le schéma, les scripts db-* ou tools/db/."
user-invocable: false
---
# Base SQLite (`data/schema.sql`)

## Fichiers
- `data/schema.sql` : la structure. 223 tables STRICT, 32 vues, aucune table dérivée ni FTS5, rangées en sections numérotées (en-têtes `-- N. …` du fichier) :
  0 familles d'import ; 1 pages (dont `page.slug_adresse` et `page_ancienne_adresse`, R316 ; `page.definition`, `page.couleur`, `page.icone`, 0136), liens, mots-clés (`mot_cle` : `id`, `cle`, `verrou`, `monnaie_id`, `categorie_id` ; `repere`, l'élément d'un mot-clé sans page ni sort, 0135 ; `synonyme`, tenu par l'élément, 0137), sources ; 2 règles de la fiche ; 3 magies et sorts ; 4 annexes des magies ; 5 dieux ;
  5 bis chronologie ; 6 classes, spécialités, capacités ; 7 races ; 8 bestiaire (invocations et créatures) ; 8 bis monstres du Bestiaire 2.0 et leurs
  capacités communes ; 9 équipement, ressources, craft, métiers ; 10 notes de cellule et écarts entre sources ; 11 tables dérivées ; 12 vues ;
  13 fiches de personnages et groupes de jeu ; 14 journal de l'édition et brouillon de la note de version ; 15 notes de version et historique des
  modifications du site.
- Le contenu n'est plus dans le dépôt (`data/rows/` retiré) : il se lit par l'extrait du site de dev (`MAVERICK_CONTENU`, skill `zone-service-extrait`).
- `data/pages-d-exemple.sql` : figé, corrigé à la main avec la migration qui touche `page`, `alias`, `source` ou `page_source` (plus de script). Les pages d'exemple (`statut = 'example'`) et leurs dépendants : des fixtures, que le site de dev n'a pas et que les tests attendent (skill `zone-service-extrait`).
- `data/migrations/NNNN-<nom>.sql` : tout changement de structure (skill `ecrire-une-migration`) ; un registre `.json` accompagne les anciennes migrations de données. Le code qui tourne (service, build) n'en lit aucun.
- `data/references/` : les fichiers de référence que le service et le build lisent à leur place, sans texte de règle, figés comme leur migration (`client/src/lib/references-des-migrations.mjs#REFERENCES`) ; livrés au service (`serveur/livraison.mjs`) et au kit (skill `zone-hebergement-atelier`).
- `client/scripts/db-*.mjs` (derive, check, doc, init, export-pages, extrait, preparer-contenu), `tools/db/` (`maverick.py`, `pages_md.py`, `races_onglet.py`, `homonymes.py`).
- Onglet DB : `client/src/lib/donnees.mjs`, `client/src/pages/donnees/` (`index.astro`, `[table].astro`, `maverick.db.ts`).

## À lire
- `docs/sql/remplissage.md` : commandes, onglet DB, pages fabriquées, colonne `remarque`.
- `docs/sql/conception.md` : conventions (`nom`, `titre`, `*_cle`, `origine`, `source_ref`, cascades), §10.1 migrations.
- Toute nouvelle référence vers `utilisateur(id)` choisit son `ON DELETE` en tenant compte de l'effacement du compte d'un non-membre ou de celui qui quitte le serveur (R312, R313) : sans cascade ni `SET NULL`, elle bloque l'effacement (skill `zone-service`).
- `docs/sql/structure.md`, `docs/sql/apercu.md` : générés par `npm run db:doc`, jamais écrits à la main.
- Procédures voisines : skill `ecrire-une-migration`, skill `interroger-la-base`, skill `modifier-une-page-wiki`, skill `revue-sql`, skill `relecture-db`.

## Commandes (depuis `client/`)
Détail : `docs/sql/remplissage.md`. `db:extrait` (l'extrait du jour), `db:check` (code 1 ; ses contrôles vivent dans `client/serveur/controles-du-contenu.mjs#controlerLeContenu(db)`, `scripts/db-check.mjs` n'est que la ligne de commande), `db:export-pages` (lancé avant `dev`, `build`, `test` ; `--verifier` contrôle les `.md`), `db:init`, `db:doc` (régénère `structure.md` et `apercu.md`), `db:controler-migrations` (contrôle, ne réécrit rien : le service applique la migration au démarrage), `node scripts/lot-de-source.mjs --apres <base.db> --lot <lot.json> --titre <t> [--avant <extrait>]` (lot `source` depuis une base réimportée ; n'envoie rien). `db:check` contrôle, dans l'ordre, la base donnée en argument, la copie préparée du contenu fourni (`MAVERICK_CONTENU`, obligatoire : sans argument ni lui, erreur).

## Invariants
- La base du site de dev fait foi (R274). Le dépôt ne porte aucun contenu : `data/rows/`, `sources/raw/`, les migrations de données et mixtes n'existent plus, et `controle-du-contenu-ecrit` refuse tout ajout (`docs/flux-git.md`, « Contenu écrit à la main »). `races_onglet.py --verifier` lit une base (`--base <db>`) ; `maverick.py` (`vocabulaire_des_mots_cles`, `libelle_protege`) lit un `.db`.
- `MAVERICK_CONTENU` (un extrait du contenu, skill `zone-service-extrait`) est obligatoire au build, à `db:check` et à `db-export-pages` : `ouvrirBase` copie le fichier puis le dérive (ou le copie tel quel s'il est déjà dérivé).
- Un changement de structure passe par une migration de structure seule (skill `ecrire-une-migration`).
- Les 25 tables de la section 13 (fiches, groupes de jeu) et 5 des 6 de la section 14 (journal de l'édition, brouillon de la note de version, `lot_de_changements` et `numero_donne` : migration 0128)
  restent vides dans l'extrait ; les vraies fiches vivent dans la base vivante (skill `zone-fiches-base`, skill `zone-service`).
- La 6e, `migration_recue` (migration 0129), est propre à chaque base et vide dans l'extrait, mais pas après une reconstruction : le service y note les migrations reçues (mode `reconstruction` ou `sur_place`). Table vide = migrations ≤ `user_version` présumées reçues (skill `zone-service`).
- Journal de l'édition (section 14) : un lot en conflit n'est jamais effacé ni réécrit. Les colonnes `resolu_le`, `resolution` et `resolu_par` (migration 0072) restent au schéma : plus de résolution depuis la page (skill `zone-edition-rejeu`).
- Les commentaires de `data/schema.sql` (recopiés par `db:doc`) ne citent que du code qui existe : fichier cité, `fichier.mjs#Nom`, `#Nom.prop` d'un module de `lib/` (`db-schema.test.mjs`). Un renommage dans le code corrige le commentaire dans le même lot, sans migration (`maverick.py#comparer_schemas` ignore les commentaires), sauf dans le corps d'une `CREATE VIEW` ou `CREATE TRIGGER` : SQLite le garde dans `sqlite_master.sql`, que les tests de migration rejouée (`aide-migration-rejouee.mjs#rejouerLaMigration`) comparent à `data/schema.sql` ; il reste identique à celui de la dernière migration qui crée l'objet, et le changer demande une migration qui le recrée.
- Classement des tables : toute table nouvelle se range dans `client/src/lib/tables-de-la-base.mjs`, dans l'une des trois classes : contenu (`TABLES_DE_REGLES` pour les sections 0 à 10 ; notes de version et historique), propre au site (fiches, journal) ou calculée. Sinon `test/tables-de-la-base.test.mjs` échoue ; l'extrait du site de dev (skill `zone-service-extrait`) s'appuie dessus.
- Noms d'affichage : une table ou une colonne nouvelle d'une table que l'édition écrit a son nom français dans `client/src/lib/libelles-de-la-base.mjs` (skill `zone-edition`), sinon `test/libelles-de-la-base.test.mjs` échoue ; une clé normalisée `X_cle` et la provenance n'en demandent pas.
- Identifiants figés : un id ne dérive plus du nom depuis la migration 0006 ; un nom corrigé ou renommé garde son id ; l'adresse d'une page renommée suit son titre (`page.slug_adresse`, R316) et l'ancienne mène à la page (`page_ancienne_adresse`) (skill `base-orthographe`).
- Les lignes typées ne se réimportent pas depuis les classeurs : une mise à jour passe par le rapprochement (skill `sources-rapprochement`).
- Colonne `remarque` : chaque table d'entités en a une, texte libre, vide par défaut, qui reprend les notes de cellule des classeurs (réunies, séparées par une ligne vide). `note_cellule` n'est qu'une trace : le site lit la remarque. `db:check` vérifie qu'aucune note n'est absente de la remarque de sa ligne.
- Provenance (`famille`, `origine`, `source_ref`) : retirée à la 1.0 (`CLAUDE.md`) ; n'y rien investir.
- Registre `.json` d'une ancienne migration de données : `textes` ou `valeurs` pour ce qui n'est pas une correction d'un classeur ; `corrections` (avant/apres en chaînes) est lu comme de l'orthographe et défait par `tools/sources/rapprocher.mjs` (skill `sources-rapprochement`) ; `evenements` est lu par la chronologie (skill `zone-chronologie`).
- Ce que chaque migration a fixé (mots-clés, plan des Règles, ordre des races, critique, spécialisations, classes, plafonds de NPM, résistances physiques, 0121…) : skill `base-sqlite-migrations` (retraits de colonnes, de tables et de vues : `base-sqlite-retraits` ; textes de migrations passées : `base-sqlite-migrations-donnees`).
- `PRAGMA user_version` = 160 ; 223 tables, 467 clés étrangères par id (`test/debug-schema.test.mjs`). Les 9 extensions de ressource portent `genre` (CHECK constant) et une clé composée `(ressource_id, genre)` vers `ressource(id, genre)` ; détail (0148, 0152 à 0156 : parent direct, ids `<monstre_id>#capacite:<rang>`, `amelioration_cible`, `note_version_ligne_partie` WITHOUT ROWID donc `ORDER BY version, rang, n`) : skill `base-sqlite-migrations`. `page.donnees` est retirée (0160) : `creature_capacite.donnees` est le seul JSON restant ; le frontmatter se calcule à l'export (skill `zone-service`).
- Déclencheurs : le §10.3 de `docs/sql/conception.md` (« sans déclencheur SQL caché ») ne vise que le journal d'édition. La migration 0151 pose six déclencheurs de garde (les premiers du schéma ; les anciens CHECK citant une colonne retirée) : skill `base-sqlite-retraits`, messages : skill `zone-edition`.
- Copies pures retirées (0150, 0151) : `caracteristique.ordre_carte` (rang 1 à 6 sur la carte, unique) remplace `monstre_caracteristique.rang` ; `monstre_butin_tranche` (score du butin par rang) et `recette_genre_test` (test d'artisanat par genre) portent ce que des lignes copiaient.
- Page ↔ élément : `v_page_entite(entite_table, entite_id, page_id, principale)` rend la page d'un élément par quatre voies (id partagé ; FK vers le parent ; `page_table` pour une table à page constante ; `page_id` propre : ressource, recette, constante_equipement, mode_texte, maladie). La table `page_entite` n'existe plus (0159) : la vue est l'unique forme, et `page_entite` figure dans `TABLES_DE_CONTENU_RETIREES`. Une table reconstruite par migration retire la vue avant et la recrée après (elle lit 55 tables). Une nouvelle table à page constante s'ajoute à `page_table` ET à la vue ; une maladie sans `page_id` est hors vue.
- Index et vues sans lecteur (0145) : une clé étrangère, un index ; tout autre index a une requête nommée et son `EXPLAIN QUERY PLAN`, sinon il se retire ; une vue ou une colonne de vue sans lecteur se retire (`docs/sql/conception.md`, `docs/sql/index-releve-0145.md`). L'ordre de `capacite WHERE classe_id = ?` et de `v_capacite_exclusive` ne tient qu'à l'index `capacite_ligne` (aucun `ORDER BY`) : ne pas le retirer sans ajouter un `ORDER BY`. Idem `posture_critique` et `arme_elementaire_type_competence` (ordre d'un `SELECT *` changé, sans lecteur connu).
- Plus de table dérivée (R326, migration 0139) : `lien`, `lien_candidat`, `page_fts`, `entite_fts`, `lien_a_creer`, `lien_page` n'existent plus (ni `data/derive.sql`). Les liens d'une page se relisent dans son texte (tests : `test/aide-liens-des-pages.mjs`). `lib/tables-de-la-base.mjs#TABLES_CALCULEES_RETIREES` tolère une base d'avant 0139.
- `COLONNES_DE_CONTENU_RETIREES` (`lib/tables-de-la-base.mjs`) liste les colonnes retirées (ici `page: ['donnees']`) ; cette déclaration suffit au rejeu et à l'annulation des lots passés, sans module `lignes-d-avant` (test `serveur-edition-lots-passes-copies-pures` exclut `page`, comptée dans `serveur-edition-lots-passes-page-donnees`).
- Le site de dev est la source de tout le contenu (`CLAUDE.md`) : valeur d'import par `lib/historique-site.mjs` (`valeurDImport`, `lignesDImport`, `effectifDImport`).

## Choix du propriétaire
- Le site tire de la base toutes ses pages et l'onglet **DB** : `/donnees/` (tables et vues) et la base en téléchargement `/donnees/maverick.db` (absente de la version portable).
- Le Potentiel Illimité n'a ni gemme, ni bois, ni bâton magique, ni pièce élémentaire (décision R160) : la base le refuse. `gemme`, `bois`,
  `baton_magique`, `arme_elementaire` et `armure_elementaire` portent la contrainte nommée `<table>_sans_potentiel_illimite`
  (`CHECK (magie_id <> 'magies/potentiel-illimite')`, migration 0078) ; une migration ou une édition qui en ajoute une échoue (`bois_sans_potentiel_illimite`). Une table reconstruite garde cette contrainte.

## Tests
- `client/test/db-donnees.test.mjs` (`db:check`, `db:export-pages`), `db-schema.test.mjs`, `db-remarque.test.mjs`, `donnees.test.mjs`, `historique-site.test.mjs`, `db-index-retires.test.mjs`, `db-arme-famille-nom-lecture.test.mjs`, `r160-potentiel-illimite-sans-gemme.test.mjs`, `db-pages-du-site.test.mjs`, `tables-de-la-base.test.mjs`.
- Un test par migration (`db-<NNNN>-…`, `db-r<N>-…`) : skill `base-sqlite-migrations`.
