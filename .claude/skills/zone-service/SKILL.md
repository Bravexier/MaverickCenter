---
name: zone-service
description: "Service des personnages client/serveur/ : API /api/, surveillance des fichiers, base source (db/source, db/bascule-2), gel des écritures, route de l'atelier, accès au site de dev, accès et connexion Discord (`zone-service-connexion`). À charger avant de lire, modifier ou relire le service, fiche-format.mjs ou leurs tests. Base vivante et conversions : `zone-service-base-vivante`."
paths: ["client/serveur/api.mjs", "client/serveur/service.mjs", "client/serveur/index.mjs", "client/serveur/dev.mjs", "client/serveur/fiches.mjs", "client/serveur/fiches-biographie.mjs", "client/serveur/livraison.mjs", "client/serveur/partage.mjs", "client/serveur/instant.mjs", "client/serveur/structure-sur-place.mjs", "client/serveur/base-source.mjs", "client/serveur/gel.mjs", "client/test/serveur-gel.test.mjs", "client/test/serveur-bascule-2.test.mjs", "client/test/serveur-base-source.test.mjs", "client/serveur/essai-de-structure.mjs", "client/serveur/essai-dans-l-ombre.mjs", "client/serveur/atelier.mjs", "client/src/lib/atelier-bilan.mjs", "client/test/atelier-bilan.test.mjs", "client/test/serveur-atelier.test.mjs", "client/test/serveur-structure-sur-place*.test.mjs", "client/test/serveur-essai-de-structure.test.mjs", "client/test/serveur-essai-dans-l-ombre.test.mjs", "client/test/aide-structure-sur-place.mjs", "client/src/lib/fiche-format.mjs", "client/test/serveur-api.test.mjs", "client/test/serveur-fiches-de-joueur.test.mjs", "client/test/serveur-copie-du-pretire.test.mjs", "client/test/serveur-fiche-neuve-au-compte.test.mjs", "client/test/serveur-livraison.test.mjs", "docs/serveur.md"]
user-invocable: false
---
# Service des personnages (`client/serveur/`)

## Fichiers
- `serveur/index.mjs` (point d'entrée livré), `service.mjs` (HTTP, surveillance), `api.mjs` (routes), `fiches.mjs`, `livraison.mjs` (Astro), `structure-sur-place.mjs` (bilan `maverick-structure/1`), `base-source.mjs` (`estUneBaseSource`, `etatDeLaBaseSource`), `essai-de-structure.mjs` (option `essaiDeStructure`), `essai-dans-l-ombre.mjs`, `dev.mjs` (`npm run serveur`, jamais livré), `gel.mjs` ; porte et connexion : skill `zone-service-connexion`.
- `serveur/atelier.mjs` : l'atelier du site de dev (option `atelier` de `demarrerService`, `service.atelier`), skill `zone-hebergement-atelier`.
- `src/lib/fiche-format.mjs` : format d'une fiche, partagé avec les pages (sans dépendance).
- Autres skills : `zone-service-base-vivante` (`base-vivante.mjs`, `fiches-retraits.mjs`, retraits R42, conversions) ; `zone-edition` (`/api/edition/`) ; `zone-hebergement` ; `zone-maintenance` ; `zone-mise-a-jour` ; `zone-api-rest` (`/api/v1/`) ; `zone-debug-metriques` ; `zone-fiches-base` (section 13) ; `zone-service-connexion` (porte, Discord, rangs) ; `zone-service-sorties` (`POST /api/classeur/`, `GET /api/tipeee/`) ; `zone-service-extrait` (extrait, attestation, empreintes).

## À lire
- `docs/serveur.md` : « Le code », « La base vivante (`db/`) », « L'API » (routes, format d'une fiche, refus), « Hébergement », « Développement ».

## Ce que fait le service
- Node ≥ 22.13, `node:sqlite`, aucun paquet npm. Sous `/api/` : fiches (modification avec `version`), portrait ; les contrôles de `v_personnage_controle` signalent seulement. Galerie (`/api/galerie/`) : skill `zone-galerie`.
- Il écrit dans la base vivante `db/vivante.db`. Site de dev : la base source, jamais refaite (« Structure de la base »). Production : copie de `site/donnees/maverick.db` + section 13, refaite seulement quand les règles changent (archives dans `db/archives/`).
- À la reconstruction, un don, une spécialité, un sort (avec son livre), un métier ou une arme (R52) disparu est retiré des fiches avec une note datée (R42, `fiches-retraits.mjs`), liste dans `/api/etat` (`retraits_fiches`). Toute autre référence rompue : rien ne change, `/api/etat` dit pourquoi.
- Livré : `livraison.mjs` le copie dans `dist/_serveur/` avec `version.json` et `FICHIERS_JOINTS` (migrations, `schema.sql`, scripts de bascule et de répétition, `serveur/activation.mjs` ; modules livrés seulement). Prétirés seulement.
- `/api/etat` : `modifications.en_attente`, `.conflit`, `.lots_en_conflit` ne comptent que les lots à résoudre.

## Invariants
- Le service n'importe que `node:…` et des chemins relatifs (`modulesDuServeur` de `serveur/livraison.mjs`, testé). `tools/build-artifact.mjs` n'emporte pas `_serveur/` mais `lib/fiche-moteur.mjs` (pur) par `lib/poids-portable-db.mjs`, jamais `lib/fiche-regles.mjs`.
- Une écriture exige `Content-Type: application/json` et refuse un autre `Sec-Fetch-Site`.
- Les adresses de l'API finissent par « / » (`/api/personnages/<id>/`) : en développement, Astro (`trailingSlash: 'always'`) refuse les autres.
- `traiter` (`serveur/api.mjs`) est synchrone, sauf `POST /api/classeur/`, `GET /api/tipeee/`, `GET /api/edition/extrait/`, `GET /api/connexion/discord/retour/`, `POST /api/mise-a-jour/lancer/` (base source), qui rendent une promesse que `service.mjs` attend.
- Confidentialité (demande du propriétaire) : un lot qui change ce que le site collecte, garde ou transmet (comptes, fiches, cookies, stockage du navigateur, journaux, métriques, service tiers) met à jour `client/src/pages/confidentialite.astro` (`/confidentialite/`) dans la même PR, avec sa constante `MISE_A_JOUR` (date du dernier changement du texte, jamais celle du build). Le texte ne dit que ce que fait le code. Une seule page pour le dev et la production : elle couvre les deux et nomme ce qui diffère (demande du propriétaire).
- Surveillance (`service.mjs`) : un changement compte vu deux fois de suite (`guetteur`). `version.json` changé : le service s'arrête (code 0), Docker le relance ; `maverick.db` changé : base vivante préparée (refaite ou non) ; `db/vivante.db` remplacée : rouverte.

## Frontmatter des pages (0160)
- `page.donnees` n'existe plus : le frontmatter (capacités, magies, races) est calculé à l'export par `client/src/lib/pages-db.mjs#donneesDesPages` et n'est écrit nulle part. `colonneDerivee` (`serveur/edition.mjs`) ne couvre plus que `corps_md` et `resume`.
- `magies_innees` d'une race suit R11/R31 : liste de l'onglet (`race_magie.rang_onglet`), sinon `race_magie` `accessible = 1` (vue `v_race_magie_innee`), jamais `accessible` seul (Nain = 5). Magie ajoutée à la liste alors que sa case de la matrice est fermée ou absente : 400. `lib/lignes-d-avant-0163.mjs` traduit les lots passés (`race_onglet`, `race_magie_onglet`). `peuple.ethnie_id` (nullable, R374) se modifie par lot. `incompatible_avec` d'une magie se lit dans le bloc « Magie non compatible » de `corps_md`.

## Accès au site de dev et connexion Discord (R310)
- Détail de la porte, des niveaux et de la connexion : skill `zone-service-connexion`. Routes de fiches : section suivante.


## Fiches de joueur (R318 ; `fiches.mjs`, `api.mjs`)
- L'appelant d'une fiche est la session du cookie, jamais une clé de lecture ou de dépôt. Sans session, il ne voit que les prétirés (`nature = 'pretire'`, R307).
- Un prétiré ne s'écrit (création, modification, suppression) que d'une session Créateur, sur les deux sites (R355) : 403 `MESSAGE_PRETIRE_AU_CREATEUR` (`api.mjs`, `fiches.mjs#droitsSurLaFiche`, `peut_ecrire`). La copie R320 reste ouverte dès Joueur.
- Les routes `/api/debug/…` sont en classe `ecriture` dans `acces-routes.mjs` : Créateur seul, ni MJ ni clé de lecture ou de dépôt ; 403 en production (R356).
- La lecture suit `v_personnage_visible` (skill `zone-fiches-base`). Une fiche de joueur non vue répond 404, sans dire qu'elle existe. L'écriture est réservée au propriétaire ou au Créateur. Un PUT ne change ni la nature, ni le propriétaire, ni la visibilité.
- `PUT …/proprietaire/` (transfert) : Créateur seul. `PUT …/visibilite/` : le réglage « mj » est réservé aux sessions MJ ou Créateur. `GET /api/utilisateurs/` : Créateur seul, sans jamais rendre l'identifiant Discord.
- `POST …/copie/` (« Copier le prétiré », R320) : session Joueur, MJ ou Créateur (jamais une clé) ; copie complète du prétiré (ligne et toutes ses parties, en une transaction) en fiche de joueur privée (`visibilite='privee'`) du compte de la session. Refus : 403 avant tout (n'en révèle pas l'existence), puis 404, puis 400 si ce n'est pas un prétiré. Classée `copie` à la porte (`acces-routes.mjs`, R360) : au site de dev une session MJ au moins, jamais une clé ; production inchangée. 
- Une fiche `detachee` (sans propriétaire) se lit selon `v_personnage_visible` ; personne, Créateur compris, ne l'écrit, ne la supprime ni ne la copie : 403 `MESSAGE_FICHE_DETACHEE` (`fiches.mjs`). Seul le Créateur la range : `PUT …/proprietaire/` (R431) la fait devenir `joueur`, privée, au compte Joueur/MJ/Créateur visé.
- Porte `sa_fiche` (R430, `acces-routes.mjs`) : `PUT /personnages/<id>/`, `PUT …/visibilite/`, `GET`/`PUT …/partage/` sont ouverts à une session Joueur, MJ ou Créateur, jamais à une clé ; le service garde ses refus (R351, R355, R313). Partage (R432 ; API gardée pour E9, la fiche ne l'appelle plus, R475) : seulement des membres des groupes du propriétaire, tout ou rien (un destinataire hors groupe : toute la demande est refusée, `MESSAGE_PARTAGE_HORS_GROUPE`, `fiches.mjs`). La lecture ne filtre ni ne bloque rien « hors groupe » : un partage dont le groupe commun a disparu est déjà retiré par la base (R435).
- Biographie (R479) : `PUT /api/personnages/<id>/biographie/` (dépôt d'une image) est en classe `sa_fiche`, `GET …/biographie/` (`{ floutees }`, R452) et `…/<empreinte>/` en `lecture`, comme le portrait ; droits de la fiche vérifiés par le service (skill `zone-fiche-identite`).
- Liste et fiche portent `peut_ranger` (vrai : Créateur et fiche détachée ou prétiré).
- `POST /api/personnages/?nature=joueur` (R322, le + de « Mes personnages ») : crée une fiche de joueur privée au compte de la session. Le rattachement est partagé avec « Copier le prétiré » (`fiches.mjs#rattachementAuCompte`, `peutSeRattacher`) et ne se duplique jamais. Toute autre valeur de `nature` : 400. Au site de dev, seul le Créateur passe (la porte).
- Détail : `docs/serveur.md`, « Fiches de joueur ».

## Gel des écritures (`serveur/gel.mjs`, garde-fou 16 ; éteint sans `db/gel.json`)
- `db/gel.json`, posé par root (`gel.sh`, skill `zone-hebergement-activation`) : non échu, toute écriture de `/api/` répond 503 (`{ erreur, gel }`, `Retry-After`) sur cette instance ; les lectures restent ouvertes. Sans fichier, `traiter` ne change rien (test). Fichier illisible ou trop gros : gel tenu par prudence. Détail : `docs/serveur.md`, « Gel des écritures (garde-fou 16) ».
- Toute route qui écrit est gelée par défaut, une route nouvelle ou inconnue aussi ; seules `ROUTES_EXEMPTEES` passent, chacune avec sa raison.
- `GET /api/etat/` porte `gel` (`null` sans gel) ; son `geste` (un chemin de l'hôte) est `null` en production et sans droit de lecture du site de dev, comme dans le corps du 503. Le report d'une livraison (`actualiser`) reste admis pendant un gel.
- Tests : `serveur-gel`, `deploy-gel`.

## Atelier du site de dev (`serveur/atelier.mjs`)
- L'extrait de l'atelier vit dans le dépôt de l'atelier (`/atelier-depot`, `contenu-<version>.db`), jamais sous `db/essai-de-structure/` (effacé au premier passage ; skill `zone-service-extrait`).
- `POST /api/edition/atelier/` (« le bouton », `refaireMaintenant`) : l'extrait est refait tout de suite, rien d'autre (le service ne commande pas root) ; l'atelier fabrique ensuite et sert les pages (skill `zone-hebergement-atelier`).
- Il lit les rapports de root (`/atelier`, lecture seule). Le champ `bilan` (`maverick-atelier-bilan/1`) est calculé à chaque lecture par `src/lib/atelier-bilan.mjs` (module pur, livré avec le service) ; ses `SEUILS` sont des choix techniques, réglables. Détail : `docs/serveur.md`, « Atelier du site de dev » ; skill `zone-debug-metriques`.

## Structure de la base (R274, R275)
- Le site de dev porte le marqueur `db/source` (R274 ; seul `bascule.sh` le pose, le retire : skill `zone-hebergement`). Le marqueur `db/bascule-2` (seulement avec `db/source`, relu à chaque fois, posé par `bascule.sh poser-bascule-2`) fait refuser le bouton de mise à jour si le site de dev n'a pas le dernier code ou si le contenu a un problème, et le service dépose ses paquets (skill `zone-mise-a-jour-paquet`) ; sans lui, service d'avant. La production n'en a pas : sa base est refaite depuis les règles, et un essai de structure qui échoue n'y arrête ni le site ni l'installation.
- Sur la base source :
  - elle n'est jamais refaite depuis les règles : ni rejeu, ni archive de reconstruction, ni essai dans l'ombre ;
  - base absente : le service ne démarre pas (sortie 1) et ne la recrée pas, même retirée en route (toute écriture répond 503) ; une restauration repasse par les mêmes contrôles ;
  - `preparerBaseSource`, avant toute écriture : les migrations livrées de numéro > `user_version` sont essayées sur une copie, puis appliquées sur place avec sauvegarde `db/archives/structure-*.db` (5 gardées) ; structure comparée au `schema.sql` livré. La version livrée (`structure-sur-place.mjs#versionLivree`) est la plus haute de la dernière migration et de `versionDuSchemaSql(schema.sql)` (plancher : en dessous, une migration manque, refus). Migration ou schéma non livrés, essai ou application refusés, structure différente : le service ne démarre pas (raison au journal, catégorie `base`, et évènement `base_source`) ;
  - `vivante.json` porte `source` et `sur_place` ; `/api/etat` porte `base.source` et `base.sur_place` ; l'option `service.source` (vraie avec le marqueur) ouvre le paquet et les lots sur toutes les tables (skills `zone-edition-lots`, `zone-mise-a-jour`).
  - Détail : `docs/serveur.md`, « Base source » et « Restauration de la base du site de dev ».
- Le contenu du site en développement (`dev.mjs`, build) vient du fichier fourni : `MAVERICK_CONTENU` est obligatoire, le dépôt n'a plus de repli (skill `zone-service-extrait`).
- Les copies d'essai sont toujours effacées. Pas de WAL.

## Tests
- `serveur-base-source`, `serveur-atelier`, `atelier-bilan`, `serveur-structure-sur-place*`, `serveur-essai-de-structure`, `serveur-essai-dans-l-ombre`, `serveur-api`, `serveur-fiches-de-joueur` (R318), `serveur-copie-du-pretire` (R320), `serveur-fiche-neuve-au-compte` (R322), `serveur-bascule-2`, `serveur-livraison`. Base vivante : skill `zone-service-base-vivante`.
- `test/site-html.test.mjs` contrôle `dist/_serveur/` après le build.
