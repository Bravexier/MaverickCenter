# Remplissage de la base

La base SQLite vit sur le **site de dev** ; le dépôt n'en garde que la structure (`data/schema.sql`) : `data/rows/` (les lignes) est sorti au lot 12 (R296). Les sessions lisent
l'extrait du jour (`npm run db:extrait`, `var/extrait/maverick-dev.db`), que le build, les pages et les tests prennent par `MAVERICK_CONTENU`. Un changement de contenu se dépose comme lot de changements sur le site de dev.

```bash
cd client
npm run db:extrait       # l'extrait du jour du site de dev -> var/extrait/maverick-dev.db
npm run db:check         # contrôles d'intégrité (clés, entités rattachées aux pages, trace des corrections…) : code 1 au moindre problème ; sans base en argument, MAVERICK_CONTENU posée = la copie préparée du contenu fourni, sinon une erreur (plus de var/maverick.db bâtie depuis data/rows)
npm run db:pages-check   # les pages de la base sont-elles celles des .md ? (pages_md.py check --base <fichier.db> : celles d'une base)
```

## Ce qui est rempli

Pages (991), magies et sorts, annexes des magies, règles de la fiche, classes et capacités, races, bestiaire, équipement et craft, notes de cellule, écarts
entre sources, trace des corrections orthographiques : voir [`structure.md`](structure.md) pour les tables, `npm run db:check` (bilan) pour les comptes.

## Qui met quoi à jour

| Donnée | Mise à jour | Garde |
| --- | --- | --- |
| Contenu des **pages** (titre, résumé, corps, mots-clés, sources) | le site de dev, par un lot de changements (skill `modifier-une-page-wiki`) ; les `.md` fabriqués depuis l'extrait par `db:export-pages` ne sont qu'un produit, écrasé au prochain export (`db:sync-pages` et `pages_md.py sync` sont retirés au lot 12) | `db:pages-check` (`pages_md.py check --base <fichier.db>`) dit si les `.md` sont ceux de la base |
| **Lignes typées** (sorts, capacités, races, créatures, armes…) | ⚠️ lignes validées en séance, produites par des chargeurs de **prototype** qui lisaient les classeurs ; ils ne sont pas dans le dépôt | aucune : si un classeur change, ces lignes ne bougent pas tant que l'importeur de la famille n'est pas porté |
| **Monstres du « Bestiaire 2.0 »** (tables `monstre_*`, famille `monstres`) | `tools/bestiaire/extraire.mjs` relit l'export texte du doc (`bestiaire-2-0.txt`, dans l'archive restaurée de `sources/raw` : `--raw <dossier>` ou `MAVERICK_SOURCES_RAW`, `docs/sources.md`) ; une nouvelle version du doc = un nouvel export, qui se dépose comme lot de changements sur le site de dev (plus de migration de données, R274) ([`../bestiaire.md`](../bestiaire.md)) | `client/test/bestiaire-extraction.test.mjs` échoue si la base n'est plus l'extraction de l'export |
| **Chronologie** (tables `evenement`, `evenement_extrait`, famille `chronologie`) | le registre `tools/chronologie/evenements.json` (extraits repérés dans les pages du Codex et des races), résolu par `tools/chronologie/chronologie.mjs` ; une mise à jour se dépose comme lot de changements sur le site de dev, plus en migration de données (R274 ; [`../chronologie.md`](../chronologie.md)) ; un nouvel export du Codex (`MAVERICK_SOURCES_RAW`) : `--verifier` dit les extraits à reprendre | `client/test/chronologie.test.mjs` échoue si la base n'est plus le registre résolu sur les pages d'import |
| **Ajout ou retrait d'une page** `docs` ou `exemple` | le site de dev (lot de changements) ; les pages d'exemple viennent de `data/pages-d-exemple.sql` (fixtures, figé : voir plus bas) | — |
| **Page créée sur le site de dev** (métier, race, classe, capacité, page des Règles `guide/…`) | le site de dev ; sa première source est « Site de dev › édition du AAAA-MM-JJ », sans source Google Doc. `client/serveur/edition.mjs#FAMILLE_DES_PAGES_DU_SITE` (et `tools/db/pages_md.py#FAMILLE_DES_PAGES_DU_SITE`, qui la relit) la rattache à la famille des pages de son type : une page `guide/…` entre en famille `docs` (pas de nouvelle famille : la provenance sera retirée à la 1.0) | tests du service d'édition (`client/test/serveur-edition-*.test.mjs`) |
| **Ajout ou retrait d'une autre page** (magie, classe, race…) | le site de dev (lot de changements) ; une mise à jour issue d'un classeur passe par le rapprochement (skill `sources-rapprochement`), jamais par un réimport des lignes typées | — |

Autrement dit : le site de dev est la source de tout le contenu (R274). Les lignes typées ne se réimportent pas depuis les classeurs. Le site tire de la base **toutes ses pages** (fichiers `.md` fabriqués au build, voir ci-dessous) et l'onglet **DB** (explorateur de données).


## `data/rows` n'est plus dans le dépôt

`data/rows/` (une instruction `INSERT` par ligne, un fichier par table) était la persistance versionnée de la base : elle rendait le contenu relisible dans git et reconstruisait la base sans accès à Google. Il est sorti au lot 12 (R296), avec les migrations de données, `sources/raw/` et les outils qui l'écrivaient (`db:build`, `db:sync-pages`, `db:appliquer-edition`, `tools/db/exporter.py`, `tools/db/migrer.py`, la reconstruction et la session d'importeur de `tools/db/maverick.py`). La base du site de dev fait foi ; on la lit par l'extrait du jour (`db:extrait`), et ce que le site y a changé par `historique_modification` (`client/src/lib/historique-site.mjs`).


## Explorateur de données du site (`/donnees/`)

Le site affiche toutes les tables et vues de la base, en lecture seule : `/donnees/` (liste par domaine, avec le nombre de lignes) et `/donnees/<table>/` (colonnes, type,
description du schéma, puis toutes les lignes avec filtre et tri). Une valeur absente est marquée ∅. Une clé étrangère est un lien vers la ligne de l'autre table ; une ligne
qui a sa page dans le wiki porte un lien ↗. La table `page` n'affiche que la longueur du texte : le texte intégral est dans le wiki.

- **Au build** : `src/lib/donnees.mjs` copie le contenu fourni (`MAVERICK_CONTENU`), le prépare (`db-preparer-contenu.mjs`) et le dérive (`db-derive.mjs`) dans un dossier temporaire, puis le lit avec `node:sqlite`. `HIDE_EXAMPLES=1` retire les pages d'exemple. Sans `MAVERICK_CONTENU`, le build échoue.
- **Logique testée** (`client/test/donnees.test.mjs`) : ancres uniques et sans collision pour chaque ligne de chaque table, chaque lien de clé étrangère mène à une ligne qui existe,
  un sort renvoie à sa magie, une capacité à sa page. Les gabarits Astro (`src/pages/donnees/`) ne contiennent que des boucles.
- **Poids** : environ 15 Mo de HTML (la plus grosse page, `relation_peuple`, fait 2,8 Mo avant compression).

## Les pages du wiki viennent de la base

Les fichiers `client/src/content/wiki/<type>/<slug>.md` **ne sont plus dans git** (ignorés) : `npm run db:export-pages` les fabrique depuis la base du contenu fourni (`MAVERICK_CONTENU`, environ 3 s), automatiquement avant
`npm run dev`, `npm run build` et `npm test` (scripts `pre…`) et au début de `tools/build-artifact.mjs`. Le site, les liens `[[…]]` et les extracteurs `tools/sheets/*.py` les lisent donc comme avant.
Le format écrit est le sous-ensemble YAML des importeurs (`src/lib/pages-db.mjs`) ; les pages de magies sont écrites octet pour octet comme leur importeur les écrit. Au moment de la bascule, le
site construit avec ces fichiers fabriqués était identique (`diff -r`, 1 527 pages) à celui construit avec les anciens `.md` committés.

Un `.md` fabriqué qu'on modifie est écrasé au prochain `db:export-pages` : un changement de page passe par un lot de changements sur le site de dev, jamais par le `.md`.
`tools/db/pages_md.py check --base <fichier.db>` et `tools/db/races_onglet.py --verifier --base <fichier.db>` relisent une base construite (copie préparée de l'extrait) ; ni l'un ni l'autre n'écrit ni ne lit plus `data/rows`.

## Changer le schéma : une migration de structure

Un changement de structure se fait par une **migration** `data/migrations/NNNN-<nom>.sql` (structure seule : nouvelle table, `ADD COLUMN` facultatif, ou SQL explicite pour une table reconstruite, sans texte de règle) : modifier `data/schema.sql` (nouvelle colonne **en dernier**, `PRAGMA user_version` + 1), écrire la migration, `npm run db:doc` (régénère `structure.md` et `apercu.md`). Le service du site de dev applique la migration sur place au démarrage, après un essai sur une copie (`client/serveur/structure-sur-place.mjs`) ; la production refait sa base depuis les règles. Voir `docs/sql/conception.md` §10.1 et le skill `ecrire-une-migration`.

`npm run db:migrate` (`tools/db/migrer.py`), qui transformait les lignes de `data/rows`, est retiré au lot 12. Ce que la migration doit tenir se contrôle par `npm run db:controler-migrations -- --base origin/dev` (la migration rejouée sur la base remplie du merge-base) et par les tests de migration rejouée (`client/test/aide-migration-rejouee.mjs`), qui comparent la structure obtenue à `data/schema.sql` (colonnes dans l'ordre).

Les migrations restantes (`data/migrations/`) sont toutes de structure ; l'historique de celles qui sont sorties du dépôt (migrations de données, mixtes) se lit dans git et dans le skill `base-sqlite-migrations`.

`data/pages-d-exemple.sql` n'est plus généré (`db-pages-d-exemple.mjs` est retiré) : c'est un jeu d'essai figé, que le service injecte dans une copie préparée du contenu (`scripts/db-preparer-contenu.mjs#injecterLesPagesDExemple`). Une migration qui change `page`, `alias`, `source` ou `page_source` le corrige à la main, dans la même PR.


## La colonne `remarque`

Chaque table d'entités (les 59 tables que visent `v_page_entite`, `note_cellule` et `ecart_source`, hors `page`) a une colonne `remarque` : texte libre, **vide par défaut**. Les notes de cellule des classeurs y sont
recopiées dans la ligne qu'elles commentent (sorts, capacités, armes, armes élémentaires, effets d'accessoire, créatures, maladies) ; plusieurs notes sur une ligne sont réunies, séparées par une ligne vide. La table
`note_cellule` garde chaque note avec sa cellule d'origine et sa nature (note ou commentaire résolu). `npm run db:check` vérifie qu'aucune note n'est absente de la remarque de sa ligne. La remarque est dans le plein
texte des entités et dans l'explorateur de l'onglet DB.

## L'onglet DB

`/donnees/` (onglet **DB** du site) : toutes les tables et vues, ligne par ligne. `/donnees/maverick.db` : la base SQLite elle-même, en téléchargement, pour la déboguer avec un outil externe
(DB Browser for SQLite, `sqlite3`). La version portable (page claude.ai) n'embarque pas ce fichier.
