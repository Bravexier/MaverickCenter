// Routes de l'API du service (docs/serveur.md, « API ») : une requête déjà lue (méthode, chemin, en-têtes, corps) → une réponse JSON.
// Sans réseau ni état propre : service.mjs lit la requête HTTP et fournit la base vivante (et le téléchargeur de /api/classeur/ et le lecteur de
// /api/tipeee/, les deux routes qui rendent une promesse) ; les tests appellent `traiter` directement.
//
//   GET  /api/etat/                 état du service et de la base vivante
//   GET  /api/maintenance/          ce serveur est-il en maintenance (vraie mise à jour en cours, nouvelle version pas encore ici) ? — maintenance.mjs
//   POST /api/maintenance/lever/    { lot } → lève la maintenance des deux serveurs (site de dev seulement : il tient le lancement)
//   GET  /api/personnages/          résumé de chaque prétiré et des fiches de joueur que la session voit (R318 ; nature, proprietaire, visibilite, a_moi ; du portrait,
//                                   son empreinte, son cadrage et `floute`, R484, seulement) : sans session (clé de lecture comprise), les prétirés seuls
//   POST /api/personnages/          crée un prétiré (session Créateur, R355 ; ou, au site de dev seul, la clé de dépôt, R400 ; 403 sinon) → 201, { personnage, controles, niveau, proprietaire, a_moi, peut_ecrire, portrait_tag, portrait_floute } ; `portrait_tag` (R447), à la racine du corps : l’auteur du portrait, rangé dans la galerie, jamais dans la fiche ; `portrait_floute` (R482) : la galerie floute ce portrait, jamais dans la fiche non plus
//   POST /api/personnages/?nature=joueur   crée une fiche de joueur (R322 : « + » de « Mes personnages »), même corps et même réponse (201) : nature 'joueur', au compte de la
//                                   session, visibilite 'privee' ; session Joueur, MJ ou Créateur en production, le Créateur seul au site de dev (porte : classe `ecriture`) ; 403 sans
//                                   session (clé comprise), Observateur ou compte absent, avant toute lecture du corps ; 400 pour toute autre `nature`
//   GET  /api/personnages/<id>/     une fiche                             → { personnage, controles, niveau, proprietaire, a_moi, peut_ecrire, portrait_tag, portrait_floute } ; 404 pour une fiche de joueur que la session ne voit pas
//   PUT  /api/personnages/<id>/     modifie une fiche (avec sa `version`) → { personnage, controles, niveau, proprietaire, a_moi, peut_ecrire, portrait_tag, portrait_floute } ; 409 si elle a changé entre-temps ;
//                                   fiche de joueur : son seul propriétaire (R351), sinon 403 (404 si elle n'est pas vue) ; ni nature, ni propriétaire, ni visibilité
//   DELETE /api/personnages/<id>/   supprime une fiche (corps { version })  → { supprime } ; 409 si elle a changé entre-temps ; mêmes droits qu'un PUT
//   GET  /api/personnages/<id>/portrait/   l'image du portrait (ses octets, pas du JSON) ; 304 si l'empreinte est celle qu'a le navigateur (ETag) ; 404 si la fiche n'est pas vue
//   PUT  /api/personnages/<id>/biographie/   { image: data URL, tag } : une image de la biographie (R479 ; `tag` obligatoire si elle est neuve, R446), une par une ; mêmes droits qu'un PUT → 201 { empreinte } (200 : déjà là)
//   GET  /api/personnages/<id>/biographie/   { floutees: [empreinte] } : les images de la biographie que la galerie floute (R452) ; 404 si la fiche n'est pas vue
//   GET  /api/personnages/<id>/biographie/<empreinte>/   ses octets ; 404 si la fiche n'est pas vue
//   PUT  /api/personnages/<id>/proprietaire/   { utilisateur_id } → { id, nature: 'joueur', proprietaire: { id, nom_affichage }, visibilite } : range le prétiré au compte (R318) ;
//                                   OU range une fiche détachée au compte d'un autre joueur (R431 : compte de niveau Joueur, MJ ou Créateur, visibilité remise à 'privee') ;
//                                   session Créateur seulement (403 sinon, et 403 sur une fiche de joueur : R351) ; 400 si le compte n'existe pas (ou, pour une fiche détachée, est un Observateur), 404 si la fiche n'existe pas ; un prétiré garde sa visibilité
//   POST /api/personnages/<id>/copie/   « Copier le prétiré » (R320), sans corps utile (JSON exigé comme toute écriture) → 201 { id, nature: 'joueur', proprietaire: { id, nom_affichage },
//                                   visibilite: 'privee', copie_de } : copie complète (ligne, parties, portrait) du prétiré, sous un nouvel identifiant, au compte de la session ; la page l'ouvre par
//                                   /fiche/?id=<id> ; session de niveau Joueur, MJ ou Créateur en production (403 sinon : sans session, clé comprise, ou Observateur) ; au site de dev, classe `copie` : MJ ou Créateur (R360) ; 404 fiche absente ou fiche de joueur non vue ;
//                                   400 si la fiche n'est pas un prétiré
//   PUT  /api/personnages/<id>/visibilite/   { visibilite: 'tous' | 'mj' | 'privee' } → { id, visibilite } : le menu « Visible par » d'une fiche de joueur (R318) ; son seul propriétaire
//                                   (R351 ; 403 sinon, 404 si elle n'est pas vue ; au site de dev, la porte laisse passer Joueur, MJ et Créateur : R430) ; 'mj' seulement d'une session de niveau MJ ou Créateur ; 400 pour un prétiré
//   GET  /api/personnages/<id>/partage/   R432 : { id, destinataires: [{ id, nom_affichage }], possibles: [{ id, nom_affichage }] } : les joueurs à qui le propriétaire montre sa fiche, et ceux qu'il
//                                   peut choisir (les membres d'au moins un groupe où il est membre, lui exclu) ; son seul propriétaire (403 sinon, 404 si elle n'est pas vue, 400 pour un prétiré)
//   PUT  /api/personnages/<id>/partage/   { utilisateurs: [<id de compte>, …] } → le même état : remplace la liste (vide : plus de partage) ; 400 pour un compte inconnu, le sien ou hors de ses groupes
//   GET  /api/utilisateurs/         { utilisateurs: [{ id, nom_affichage, niveau }] } : les comptes, pour le menu de transfert ; session Créateur seulement (403 sinon, clé comprise)
//   GET  /api/fiche/regles/         les règles de la page /fiche/ lues dans la base vivante (même document que /fiche/regles.json, fabriqué au build), pour qu'une valeur du moteur modifiée sur le site de dev
//                                   change le calcul sans reconstruction (R367) ; ETag, 304, no-cache ; la page se replie sur /fiche/regles.json si la route manque
//   GET  /api/galerie/              { ajouter, images } : les images de la galerie que la session voit (R445, R451, serveur/galerie.mjs) ; `?hasard=<n>` (1 à 12) : n images au hasard pour l'accueil (R455)
//   GET  /api/galerie/<id>/image/   les octets d'une image (ETag ; `?v=<empreinte>` juste : gardée un an, sauf le portrait d'une fiche) ; 404 à qui ne la voit pas
//   GET  /api/galerie/<id>/vignette/   la vignette d'une illustration ; mêmes règles que l'image
//   POST /api/galerie/              { image, vignette, titre, tag, floutee } : une illustration (Créateur, ou clé de dépôt au site de dev, R456) ; { id, tag } : l'auteur d'une image du site sans tag écrit
//   PUT  /api/galerie/<id>/         { version, tag?, titre?, floutee?, retiree?: false } (R448) → { image } ; 409 si la version est dépassée
//   DELETE /api/galerie/<id>/       { version } : retire l'image (R449) ; `?totale=1`, et toujours pour une illustration qui ne sert nulle part : l'efface → { supprimee }
//   GET  /api/galerie/monstres/     (site de dev) { especes } : les lignes du bestiaire qui peuvent recevoir un portrait (R457)
//   POST /api/galerie/<id>/bestiaire/  (site de dev, Créateur, R457) { cartes, x, y, zoom } : l'image devient le portrait de ces lignes → { image, autres, parties }
//   POST /api/classeur/             { url } → les octets .xlsx d'une feuille Google Sheets partagée par lien (« Importer (en ligne) » de /fiche/ ;
//                                   serveur/classeur.mjs, la seule route qui sort sur Internet vers une adresse que donne le visiteur ; l'autre sortie
//                                   de la production est GET /api/tipeee/, à adresse fixe ; le site de dev joint aussi l'API GitHub, routes
//                                   /api/mise-a-jour/) ; les deux instances, sans la base ; la réponse est une PROMESSE (service.mjs l'attend)
//   GET  /api/tipeee/               { paragraphes, lu_le, origine } : la partie « Bienvenue » de Tipeee, en texte (l'accueil ; serveur/tipeee.mjs,
//                                   relue par le service avec un cache, une sortie sur Internet à adresse fixe ; origine « tipeee » = lue il y a moins
//                                   que la durée du cache, « repli » = le dernier texte connu ou l'instantané du site) ; les deux instances, sans la
//                                   base ; une PROMESSE aussi
// Édition des règles, sur le site de dev seulement (service lancé avec MAVERICK_EDITION=1 ; ailleurs 403) — serveur/edition.mjs :
//   GET  /api/edition/en-attente/   lignes modifiées depuis la construction des pages (ce que les pages statiques doivent montrer à la place)
//   POST /api/edition/lignes/       { lignes: [{ table, cle }] } → la ligne actuelle de chacune (passage en mode modification)
//   GET  /api/edition/listes/       listes des formulaires (compétences, catégories de classe, races hybrides…)
//   GET  /api/edition/pages/        les pages du wiki (id, titre) : cibles d'un lien posé dans le texte du guide
//   GET  /api/edition/page-de-l-adresse/?adresse=<chemin>   { page } : l'id de la page vivante à cette adresse (relative à la racine du site, sans « / » initiale :
//                                   « races/elfe/ »), sinon celle dont c'est une ancienne adresse (R316), sinon null — la page 404 du site de dev, avant la refabrication
//   GET  /api/edition/mots-cles/    le vocabulaire des mots-clés (/regles/glossaire/ en mode modification) : id entier, clé, synonymes, catégories et
//                                   clés quittées (R232, R233), leurs pages, leur lien, leur couleur et sa classe, leur verrou, leurs mentions (R196) et le
//                                   refus prévu de leur suppression forcée (`refus_du_forcage`, R223) ; les catégories des mots-clés (`categories`) ; la
//                                   feuille des classes de couleur (`css` : migration 0098)
//   GET  /api/edition/chronologie/  les événements de la chronologie dans l'ordre de lecture avec leurs catégories, et les catégories (surcouche de la frise)
//   GET  /api/edition/plan/         le plan vivant des Règles (onglets, page d'ouverture, entrées de chaque menu ; pour chaque page : sa protection et
//                                   ses citations) et les races par groupe dans l'ordre de leur liste — serveur/edition-plan.mjs#planVivant
//   POST /api/edition/race/         { race } → magies innées et relations de la race, bonus chiffrés de ses dons (R502), dans la base vivante
//   POST /api/edition/classe/       { classe } → spécialités, dons, choix, fiches qui les citent, magie des dons « Variable » et bonus chiffrés des dons (R502 ; ajout et
//                                   suppression depuis sa page)
//   POST /api/edition/bestiaire/    { connues, logo } → l'ordre des fiches du tableau des monstres, et la ligne et la fiche de celles que la page n'a pas ou qui ont changé
//   POST /api/edition/evenement/    { evenement } → un événement de la chronologie, ses blocs de description et ses catégories, dans la base vivante
//   POST /api/edition/portrait/     { table, cle } → le portrait d'une carte de monstre ou d'une espèce, en entier, et son cadrage (les autres réponses
//                                   de l'édition ne donnent d'une image que son empreinte : ligneSansImage ; le journal la porte en entier)
//                                   `tag` : l’auteur de l’image dans la galerie (R447), null sans image ; `sans_image: true` → { table, cle, tag }
//   POST /api/edition/              { page, operations, galerie? } → applique un lot d’un bloc et le note au journal ; `galerie` (R447) : les tags des portraits du
//                                   bestiaire, [{ table, cle, tag }], écrits avec le lot mais hors du journal ; la réponse porte alors `galerie`, leur nombre
//   GET  /api/edition/extrait/      l'extrait du contenu : un fichier SQLite neuf (règles, notes de version, historique avec les modifications en attente ;
//                                   ni fiche, ni compte, ni journal), refait au premier téléchargement qui suit un changement (serveur/extrait.mjs ; ETag, 304) ;
//                                   GET /api/edition/extrait/meta/ : son méta en JSON (date, version du site, empreinte de chaque table) — `npm run db:extrait`
//   POST /api/edition/atelier/      « le bouton » de l'atelier du site de dev (serveur/atelier.mjs#refaireMaintenant) : l'extrait du contenu est refait TOUT DE SUITE, sans le délai de 10 minutes qui suit les
//                                   saisies ; root le voit à sa ronde (minuteur « contenu », au plus 10 minutes) et, avec l'interrupteur <atelier>/servir, fabrique et pose le site. Sans corps. 200 { format:
//                                   'maverick-atelier-refaire/1', etat: 'fabrique' | 'a_jour', message, version, fabrique_le } ; 409 `occupe` (déjà en cours) ou `inactif` (atelier non installé) ; 500 `echec` ;
//                                   503 sans atelier ; 403 en production ; classe `ecriture` (session Créateur)
// Lots de changements (R274, R275, R291 ; serveur/edition-lots.mjs), site de dev seulement. Tant que la clé de dépôt n'est pas posée, une session de Claude DÉPOSE
// une proposition (rien n'est écrit dans le contenu) que le propriétaire applique ou refuse d'un clic ; une fois posée, le dépôt par la clé de dépôt ou le mot de
// passe est APPLIQUÉ aussitôt (R291), et le propriétaire annule le lot ou une seule de ses lignes :
//   GET  /api/edition/lots/                    les lots, le plus récent d'abord (résumé : état, verdict de l'essai, lignes annulées)
//   POST /api/edition/lots/                    le lot (maverick-lot/1 : titre, nature, decision, operations ; `verrous_ouverts?` pour le dépôt appliqué) → contrôle du format,
//                                              essai à blanc sur une copie ; proposition (201, « propose ») ou, avec la clé de dépôt posée, lot appliqué (201, « applique »)
//                                              ou refusé (409, « refuse », motifs) ; 400 dit l'opération à corriger ; 401 / 403 : la clé de dépôt est nécessaire
//   GET  /api/edition/lots/<id>/               un lot : contenu déposé, essai (aperçu avant et après), bilan, et pour un lot appliqué ses lignes (état, annulable seule ou non)
//   GET  /api/edition/lots/<id>/lignes/<n>/annulation/  l'aperçu de l'annulation d'une seule ligne d'un lot appliqué (copie de la base ; rien n'est écrit ; session Créateur)
//   POST /api/edition/lots/<id>/lignes/<n>/annuler/     { verrous_ouverts? } → remet cette ligne seule, sous le même verrou que le lot entier (session Créateur) ; 409 dit ce qui la refuse
//   POST /api/edition/lots/<id>/essai/         refait l'essai (n'écrit que `essai`) → la proposition
//   POST /api/edition/lots/<id>/appliquer/     { verrous_ouverts? } → écrit le lot d'un bloc par le service d'édition (session Créateur) ; 409 dit ce qui le refuse
//   POST /api/edition/lots/<id>/refuser/       refuse la proposition (session Créateur) ; rien n'est écrit dans le contenu
//   GET  /api/edition/lots/<id>/annulation/    l'aperçu de l'annulation d'un lot appliqué, calculé sur une copie (la réponse est une promesse ; rien n'est écrit) :
//                                              par ligne du lot du journal, « remise » si la valeur vaut encore ce que le lot a écrit, « gardée » sinon
//   POST /api/edition/lots/recalcul/           « tout recalculer » : les écarts entre les colonnes dérivées stockées (corps des pages de races, classes, dons, métiers, magies, armes, armures, boucliers, composants, potions) et ce que le
//                                              code d'aujourd'hui en dérive, calculés sur une copie et DÉPOSÉS comme un lot de nature « code » (essai à blanc, clic du propriétaire :
//                                              comme tout lot) ; la réponse (une promesse) porte { lot, recalcul } (lot null sans écart ; rien n'est écrit dans le contenu)
//   POST /api/edition/lots/ancrage/            { reprendre? } → lance « préparer l'ancrage » (R309, serveur/edition-ancrage-lots.mjs) sans l'attendre : 202 { en_cours: true }, 409 s'il tourne déjà ;
//                                              les lots du plan, enchaînés avec la clé de dépôt ou une session Créateur, un seul en proposition sinon
//   GET  /api/edition/lots/ancrage/            → { en_cours, resultat, erreur } : `resultat` { lots, arret, suite, a_trancher, ecartees, comptes } ou `erreur` { statut, message }, gardés jusqu'au
//                                              lancement suivant ; tous deux à null après un redémarrage du service
//   POST /api/edition/lots/<id>/annuler/       { verrous_ouverts? } → remet `avant` là où la valeur vaut encore ce que le lot a écrit, d'un bloc (session Créateur) ; 409 dit ce qui le refuse
// Page « Mise à jour », sur le site de dev seulement (même garde) — serveur/notes-de-version.mjs :
//   GET  /api/mise-a-jour/              la note en préparation : modifications production → dev (calculées), brouillon, état du lancement
//   POST /api/mise-a-jour/brouillon/    { texte, avant } → enregistre le champ libre des admins
//   POST /api/mise-a-jour/majeure/      { majeure } → la case « Version majeure » (true : la prochaine mise à jour est la X+1.0) ; rien n'est
//                                       déclenché ; rend la note en préparation
//   POST /api/mise-a-jour/lancer/       { confirmation, simulation?, version_cible? } → fige le lot et déclenche le workflow GitHub de mise à jour →
//                                       202 (simulation : true = simulation de mise à jour, le workflow vérifie tout sans rien pousser ; version_cible :
//                                       celle que la page a montrée, 409 si ce n'est plus celle qui serait livrée)
//   POST /api/mise-a-jour/liberer/      { lot } → annule ce lancement s'il n'est pas parti, a échoué avant dev, ou se lance à la main : le brouillon
//                                       redevient modifiable, le lot n'est plus servi (et son run est annulé sur GitHub)
//   GET  /api/mise-a-jour/lancement/    état du lancement (suivi du run GitHub) et son avancement (avancement.mjs)
//   GET  /api/mise-a-jour/lots/<id>/    un lot figé, tel quel (le workflow le télécharge et vérifie son empreinte) ; avec la base source, le paquet
//                                       (SQLite, serveur/paquet.mjs)
// API REST /api/v1/ et page Debug, sur le site de dev seulement (même garde ; décision du propriétaire du 2026-10-15 : en production, tout /api/v1/
// répond 403, lectures comprises) :
//   GET  /api/v1/ , /api/v1/openapi.json, /api/v1/<ressource>/[<cle>/[<enfant>/[<cle>/]]]   le CRUD des éléments du jeu (serveur/ressources.mjs,
//                                   registre lib/ressources.mjs ; description OpenAPI : serveur/openapi.mjs) ; POST, PATCH, DELETE par le service d'édition
//   GET  /api/debug/journal/        le journal du service gardé en mémoire (serveur/journal-du-service.mjs) : ?depuis=&niveau=&categorie=&q=&limite=&min_ms=
//   GET  /api/debug/metriques/      les métriques d'une instance (serveur/metriques.mjs#lire) : ?instance=dev|prod&periode=1h|24h|7j|30j|365j|tout&tri=
//                                   moyenne|mediane|p95|p99|max|n|erreurs|total|sql — statistiques globales et par route, série, pages vues,
//                                   navigateurs, origines ; le site de dev lit aussi le fichier de la production (lecture seule) ; instance absente : 404
//   GET  /api/debug/metriques/requetes/   les dernières requêtes une à une, gardées en mémoire (site de dev) : ?limite=&route=&route_exacte=&min_ms=&statut=
//   GET  /api/debug/metriques/export/     les agrégats bruts en pièce jointe (la fenêtre de la page ; « 1h » : par 5 minutes ; 100 000 lignes au plus,
//                                   X-Export-Tronque sinon) : ?instance=&periode=&format=csv|json
//   GET  /api/debug/systeme/        processus, disque et sa répartition par type de données (jauge), fichiers, échantillons par minute, évènements,
//                                   volume des métriques et alertes : ?instance=&periode=
//   GET  /api/debug/tables/         chaque table et vue de la base vivante : { tables: [{ nom, genre, lignes }] } (menu « DB » de la page Debug ;
//                                   serveur/debug-tables.mjs, ni tables internes sqlite_… ni tables FTS5)
//   GET  /api/debug/tables/<nom>/   une page de ses lignes, en lecture seule : ?limite=1..500 (100)&decalage=&tri=<colonne>&ordre=asc|desc →
//                                   { table, genre, colonnes, total, limite, decalage, tri, ordre, lignes } (images et textes longs résumés) ; toutes les
//                                   tables et vues, fiches (section 13) comprises (décision du propriétaire du 2026-10-15 : « Il faut tout rendre
//                                   ouvert. Ce qui est fermé c'est que la base du serveur de prod. ») ; ETag (empreinte du corps), 304 sur If-None-Match
//   GET  /api/debug/atelier/        l'atelier du site de dev (serveur/atelier.mjs) : { format: 'maverick-atelier-etat/1', etat, message, kit, installe, extrait, en_cours, dernier,
//                                   historique, resume } (forme : src/lib/debug-atelier.mjs), Cache-Control: no-store ; 503 sans atelier ; 403 en production
//   GET  /api/debug/structure/      le dernier essai d'une livraison sur une copie de la base (serveur/essai-de-structure.mjs) : { format, en_cours, en_attente,
//                                   dernier, ombre } ; `dernier` : le bilan `maverick-structure/1` (verdict, versions, migrations, tables…) et `demande`, `essaye_le`,
//                                   `instance`, `resume`, ou null (aucun essai depuis que le dossier existe) ; `ombre` : { en_cours, dernier } de l'essai dans l'ombre
//                                   (serveur/essai-dans-l-ombre.mjs, rapport `maverick-ombre/1`), null sans lui ; Cache-Control: no-store
//   GET  /api/debug/base/           { version } : la version de la base vivante, qui change à chaque écriture validée (coût fixe, aucune table lue) ;
//                                   la page la relève toutes les 2 s, menu « DB » ouvert, pour suivre les tables en direct (une relève : ni au journal
//                                   du service ni dans la mémoire des requêtes)
// Mesure des pages vues, sur les DEUX instances (décision du propriétaire du 2026-10-15 : « Active-le aussi en prod dans un premier temps » ;
// MAVERICK_METRIQUES_PAGES=0 la ferme : 403) — chaque instance l'écrit dans SA base des métriques, jamais dans la base vivante :
//   POST /api/metriques/page/       { page, ttfb_ms, dom_ms, charge_ms, lcp_ms } (navigator.sendBeacon : Content-Type application/json ou text/plain,
//                                   2 Kio au plus, Sec-Fetch-Site same-origin, sinon Origin du même hôte) → 204 ; 400 invalide, 413 trop gros,
//                                   429 trop de balises cette minute
// Gel des écritures (serveur/gel.mjs ; docs/serveur.md, « Gel des écritures ») : avec le fichier db/gel.json non échu, toute écriture de /api/ répond 503 (échéance, motif,
// geste qui lève le gel ; routes exemptées : ROUTES_EXEMPTEES) et /api/etat/ porte `gel` ; les lectures restent ouvertes. Sans fichier, rien ne change.
// Accès au site de dev (serveur/acces.mjs ; docs/serveur.md, « Accès au site de dev » ; R275, R310). Sur le site de dev seulement, une porte unique : chaque
// route est classée (serveur/acces-routes.mjs : ouverte, lecture, proposition, ecriture) et le site est FERMÉ sans session Discord de niveau MJ au moins ou clé ;
// refus : 401 { erreur, acces: 'connexion' } sans session ni clé, 403 { erreur, acces: 'niveau', niveau, niveau_requis } avec une session de niveau trop bas,
// 403 { acces: 'cle' } avec une clé qui ne suffit pas, { acces: 'cle_de_depot' } pour un dépôt une fois la clé de dépôt posée (clés : en-tête X-Maverick-Cle ou
// X-Maverick-Key). Hors du site de dev (production), aucune porte : seules la connexion et le profil existent (R307, R310 (4)).
//   GET  /api/acces/                { protege, connecte, niveau, droit, expire_le } : où en est ce visiteur (droit : ecriture | depot | lecture | aucun) ; toujours ouverte
//   GET  /api/acces/verifier/       204 si la requête a au moins le droit de lecture (session MJ ou clé), 401 sans rien, 403 avec une session de niveau trop bas :
//                                   pour le forward_auth de Caddy, qui ferme les pages du site de dev
// Connexion par Discord (serveur/discord.mjs ; R310) : toutes ouvertes, sur les deux instances ; sans réglage Discord (secrets/discord.json), « indisponible »
//   GET  /api/connexion/discord/    302 vers Discord (état aléatoire dans un cookie signé de 10 min) ; ?retour=<chemin> : un chemin du site seulement
//   GET  /api/connexion/discord/retour/            le retour de Discord : vérifie l'état, lit le profil et l'appartenance au serveur, écrit `utilisateur`, révoque le
//                                   jeton, pose le cookie de session `maverick_session` (72 h, repoussées à chaque action : R344) et renvoie (302) vers `retour` ;
//                                   erreur : 302 vers /connexion/?erreur=refus|indisponible|discord|etat ; compte bot ou système : 403 { acces: 'bot' }, rien d'écrit
//   GET  /api/moi/                  { connexion_disponible, connecte, utilisateur: { nom, avatar_url, banniere_url, niveau, serveur_rejoint_le } | null } ; session d'un non-membre : en plus `non_membre: true` (R313)
//   POST /api/deconnexion/          (JSON, requête d'une page du site) retire le cookie de session → { connecte: false }
// Les adresses finissent par « / », comme celles du site (en développement, Astro refuse une adresse sans « / » finale avant de la transmettre) ;
// le service accepte aussi la forme sans « / ». La chaîne de requête (« ?q=… ») vient dans `requete.recherche`, ou à la suite du chemin.
//
// Les prétirés se lisent et s'écrivent selon les classes ci-dessus (site de dev) ou sans porte (production). Les écritures exigent un corps JSON
// (Content-Type: application/json) et refusent une requête qu'un navigateur dit venir d'un autre site (Sec-Fetch-Site) : un formulaire ou un
// script d'un autre site ne peut pas écrire à la place de quelqu'un de connecté.
import {
  ErreurEdition, donneesDeClasse, donneesDeRace, enregistrer, lignesDuBestiaire, listes, lireLignes, pagesDuWiki, portraitDe, refusDesForcages, emporteDesForcages,
} from './edition.mjs';
import { ligneSansImage } from '../src/lib/edition-modele.mjs';
import { memeTag, verifierLeTag } from '../src/lib/galerie.mjs';
import { empreinte } from '../src/lib/portrait.mjs';
import { indexDesAdresses, pageDeLAdresse, pageDeLAncienneAdresse } from '../src/lib/adresses-db.mjs';
import { lignesEnAttente } from './edition-journal.mjs';
import { chronologieVivante, donneesDEvenement, vocabulaireEtFeuille } from './edition-chronologie.mjs';
import { planVivant } from './edition-plan.mjs';
import * as lots from './edition-lots.mjs';
import { etatDeLAncrage, lancerLAncrage } from './edition-ancrage-lots.mjs';
import {
  CONFIRMATION, enregistrerBrouillon, enregistrerMajeure, ErreurNotes, estLiberable, leverMaintenance, libererLot, lireLot,
  lignesALivrer, lireReference, noteEnPreparation, occupe,
} from './notes-de-version.mjs';
import { avancement } from './avancement.mjs';
import { actualiser, figerPaquet } from './paquet.mjs';
import { lireLActivation } from './paquets-de-la-production.mjs';
import { creerLesInterrupteursDeGithub, estUnDossier, etatDeLaBascule2 } from './bascule-2-etat.mjs';
import {
  ErreurFiche, MESSAGE_CREATION_AU_COMPTE, MESSAGE_PRETIRE_AU_CREATEUR, estCreateur as appelantCreateur, appelantDe, controlesDe, copierUnPretire, deposerImageDeBiographie, imageDeBiographie, imagesFlouteesDeBiographie, portraitFloute, droitsSurLaFiche, enregistrerFiche, lireFiche, lirePartage, listerFiches, niveauDe, peutRanger, peutSeRattacher, portraitDeFiche, proprietaireDe, reglerLaVisibilite, remplacerLePartage, supprimerFiche, transfererFiche,
} from './fiches.mjs';
import { CHAMP_VERSION } from '../src/lib/fiche-format.mjs';
import {
  ajouterAuBestiaire, ajouterUneImage, direLAuteur, imageDeLaGalerie, listerLaGalerie, modifierUneImage, monstresDuBestiaire, retirerUneImage, tirerAuHasard,
} from './galerie.mjs';
import { aLaGalerie, ecrireLeTag, noterLeDepot, placeDuBestiaire, tagDuBestiaire, tagDuPortrait } from './galerie-tags.mjs';
import { instant } from './instant.mjs';
import { traiterApiV1 } from './ressources.mjs';
import { BALISE, ErreurMetriques } from './metriques.mjs';
import { ErreurTables, lireTable, listerTables, versionDeLaBase, versionDuContenu } from './debug-tables.mjs';
import { ErreurClasseur } from './classeur.mjs';
import { TYPE_XLSX } from '../src/lib/google-sheets.mjs';
import { ErreurHttp, empreinteCourte, etiquetteCorrespond, etiquettesDe, reponseVersionnee, segmentDecode } from './partage.mjs';
import { ErreurExtrait } from './extrait.mjs';
import { reglesDeLaBaseVivante } from './regles-de-la-fiche.mjs';
import { etatDeLaProduction, retraitsBloquantsPourLaProduction } from './attestation.mjs';
import { connexionSecurisee, refus as refusDeLAcces } from './acces.mjs';
import { cookieDeSessionRetire } from './discord.mjs';
import { auteurDeLEcriture, effacerLeCompte, enregistrerLaConnexion, lireLeProfil, listerLesComptes } from './utilisateurs.mjs';

export const PREFIXE = '/api/';
/** Taille maximale d'un corps de requête (une fiche fait quelques kilo-octets). */
export const CORPS_MAX = 1024 * 1024;

const json = (statut, corps, entetes = {}) => ({ statut, corps, entetes });
const erreur = (statut, message, details = {}) => json(statut, { erreur: message, ...details });

/** Une écriture doit être du JSON, envoyé par une page de ce site (pas par un autre site ouvert dans le navigateur). */
function refusEcriture(entetes) {
  const type = String(entetes['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return erreur(415, 'Corps JSON attendu (Content-Type: application/json).');
  const site = String(entetes['sec-fetch-site'] ?? '').toLowerCase();
  if (site && site !== 'same-origin' && site !== 'none') return erreur(403, 'Requête refusée : elle ne vient pas d’une page de ce site.');
  return null;
}

function lireCorps(corps) {
  try {
    return { valeur: JSON.parse(corps ?? '') };
  } catch {
    return { refus: erreur(400, 'Corps JSON illisible.') };
  }
}

/** Une écriture : { valeur } = le corps JSON, ou { refus } = la réponse à rendre (mauvais type, autre site, JSON illisible). */
function lireEcriture(requete) {
  const interdit = refusEcriture(requete.entetes ?? {});
  return interdit ? { refus: interdit } : lireCorps(requete.corps);
}

/** La base vivante, ou { refus: 503 } tant qu'elle n'est pas disponible. */
function baseOuRefus(service, message) {
  const db = service.base();
  return db ? { db } : { refus: erreur(503, message, { etat: service.etat() }) };
}

/** Exécute `agir` ; une erreur métier de la classe `Erreur` devient sa réponse (statut, message, détails), toute autre remonte. */
function repondre(Erreur, agir) {
  try {
    return agir();
  } catch (e) {
    if (e instanceof Erreur) return erreur(e.statut, e.message, e.details);
    throw e;
  }
}

/** L'identifiant d'une fiche dans l'adresse, décodé ; null s'il est illisible, vide ou trop long. */
function idDeFiche(brut) {
  const id = segmentDecode(brut);
  return id && id.length <= 200 ? id : null;
}

/**
 * @param {{ methode: string, chemin: string, recherche?: string, entetes: Record<string, string>, corps?: string }} requete chemin (« /api/… »), avec
 *   ou sans sa chaîne de requête (« ?q=… », sinon dans `recherche`)
 * @param {{ base: () => import('node:sqlite').DatabaseSync | null, etat: () => object, journal?: (message: string, options?: object) => void,
 *   journalDuService?: { lire: (filtres: object) => object } }} service
 * @returns {{ statut: number, corps: object, entetes: Record<string, string> } | Promise<object>} la réponse ; une promesse de réponse pour
 *   POST /api/classeur/ (requete.signal : le visiteur est parti ; service.classeur : serveur/classeur.mjs#creerClasseurEnLigne) et GET /api/tipeee/
 *   (service.tipeee : serveur/tipeee.mjs#creerTipeee) et GET /api/connexion/discord/retour/ (service.connexion : serveur/discord.mjs#creerConnexion, qui parle à Discord) seulement
 */
export function traiter(requete, service) {
  const { methode, entetes = {} } = requete;
  const separation = requete.chemin.indexOf('?');
  const chemin = separation >= 0 ? requete.chemin.slice(0, separation) : requete.chemin;
  const params = new URLSearchParams(requete.recherche ?? (separation >= 0 ? requete.chemin.slice(separation) : ''));
  if (!chemin.startsWith(PREFIXE)) return erreur(404, 'Adresse inconnue.');
  const morceaux = chemin.slice(PREFIXE.length).split('/');
  if (morceaux.at(-1) === '') morceaux.pop(); // « /api/personnages/ » = « /api/personnages »
  const [ressource, brut, ...reste] = morceaux;
  const permis = (...methodes) => (methodes.includes(methode) ? null : json(405, { erreur: `Méthode ${methode} non permise ici.` }, { Allow: methodes.join(', ') }));

  // accès au site de dev : une seule porte, avant toute route (serveur/acces-routes.mjs classe chacune ; une route inconnue demande une session Créateur).
  // Sans réglage (ou hors du site de dev), `controler` rend null : rien ne change.
  const acces = service.edition ? service.acces ?? null : null;
  if (acces) {
    const interdit = acces.controler({ methode, chemin, entetes });
    if (interdit) return interdit;
  }
  // un appelant sans droit de lecture (route ouverte) ne reçoit jamais la liste des fiches adaptées (`retraits` de l'état, qui nomme des fiches) ni leurs
  // libellés : `service.etat()` rend l'état masqué pour toute la suite, donc aussi dans les 503 « base indisponible » des routes ouvertes
  const lecture = () => !acces || acces.droit(entetes).droit !== 'aucun';
  if (acces && !lecture()) {
    const entier = service;
    service = { ...entier, etat: () => {
      const etat = entier.etat();
      // `erreur` (pourquoi la base vivante n'a pas pu se refaire) peut citer une fiche : réservée à la lecture, comme `retraits`
      return etat?.base ? { ...etat, base: { ...etat.base, retraits: null, erreur: etat.base.erreur ? 'La base vivante est en erreur (le détail demande la clé de lecture ou une session Créateur).' : null } } : etat;
    } };
  }

  // le gel des écritures (serveur/gel.mjs, garde-fou 16 de la bascule 2) : un fichier db/gel.json non échu arrête toute écriture (503, avec l'échéance, le motif et
  // le geste qui le lève) ; les lectures et les routes exemptées passent. Sans fichier, `service.gel` rend null : rien ne change. Le geste est un chemin de l'hôte :
  // le 503 le tait en production et à un visiteur sans droit de lecture
  const gele = service.gel?.refus(methode, chemin, { sansGeste: !service.edition || Boolean(acces && !lecture()) });
  if (gele) return gele;
  // le geste du gel est un chemin de l'hôte : ni la production (aucun droit de lecture n'y existe) ni un visiteur sans droit de lecture du site de dev ne le reçoivent
  // dans l'état, comme dans le 503 d'une écriture (ci-dessus)
  if (!service.edition || (acces && !lecture())) {
    const entier = service;
    service = { ...entier, etat: () => {
      const etat = entier.etat();
      return etat?.gel ? { ...etat, gel: { ...etat.gel, geste: null } } : etat;
    } };
  }

  if (ressource === 'acces') return traiterAcces(requete, service, acces, brut, reste, permis);
  if (ressource === 'connexion') return traiterConnexion(requete, service, brut, reste, permis, params);
  if (ressource === 'moi' && brut === undefined) return traiterMoi(requete, service, permis);
  if (ressource === 'deconnexion' && brut === undefined) return traiterDeconnexion(requete, permis, service);
  if (ressource === 'etat' && brut === undefined) return permis('GET') ?? json(200, service.etat());
  if (ressource === 'maintenance') return traiterMaintenance(requete, service, brut, reste, permis);
  if (ressource === 'edition') return traiterEdition(requete, service, brut, reste, permis, lecture, params);
  if (ressource === 'mise-a-jour') return traiterMiseAJour(requete, service, brut, reste, permis);
  if (ressource === 'v1') return traiterApiV1(requete, service, { segments: morceaux.slice(1), params, refusEcriture });
  if (ressource === 'parametres' && brut === undefined) return traiterParametres(requete, service, permis);
  if (ressource === 'debug') return traiterDebug(requete, service, brut, reste, permis, params);
  if (ressource === 'metriques') return traiterMetriques(requete, service, brut, reste, permis);
  if (ressource === 'classeur') return traiterClasseur(requete, service, brut, reste, permis);
  if (ressource === 'tipeee') return traiterTipeee(service, brut, reste, permis);
  if (ressource === 'utilisateurs' && brut === undefined) return traiterComptes(requete, service, permis);
  if (ressource === 'fiche' && brut === 'regles' && !reste.length) return traiterLesReglesDeLaFiche(requete, service, permis);
  if (ressource === 'galerie') return traiterGalerie(requete, service, brut, reste, permis, params, acces);
  if (ressource !== 'personnages') return erreur(404, 'Adresse inconnue.');
  if (reste.length) {
    if (brut !== undefined && reste[0] === 'biographie' && reste.length <= 2) return traiterBiographie(requete, service, brut, reste[1], permis);
    if (reste.length !== 1 || brut === undefined) return erreur(404, 'Adresse inconnue.');
    if (reste[0] === 'portrait') return traiterPortrait(requete, service, brut, permis);
    if (reste[0] === 'proprietaire') return traiterProprietaire(requete, service, brut, permis);
    if (reste[0] === 'visibilite') return traiterVisibilite(requete, service, brut, permis);
    if (reste[0] === 'partage') return traiterPartage(requete, service, brut, permis);
    if (reste[0] === 'copie') return traiterCopie(requete, service, brut, permis);
    return erreur(404, 'Adresse inconnue.');
  }

  let id = null;
  if (brut !== undefined) {
    id = idDeFiche(brut);
    if (id === null) return erreur(404, 'Fiche introuvable.');
  }
  const refus = id === null ? permis('GET', 'POST') : permis('GET', 'PUT', 'DELETE');
  if (refus) return refus;
  // R322 : `POST /api/personnages/?nature=joueur` crée une fiche de joueur au compte de la session ; sans `nature`, un prétiré ; toute autre valeur : 400
  const naturesDemandees = methode === 'POST' && id === null ? params.getAll('nature') : [];
  const natureDemandee = naturesDemandees.length ? naturesDemandees.join('&') : null; // plusieurs valeurs : jamais « joueur » seul
  if (natureDemandee !== null && natureDemandee !== 'joueur') return erreur(400, 'La nature d’une fiche neuve est « joueur » (ou absente : un prétiré).');

  const { db, refus: indisponible } = baseOuRefus(service, 'La base des fiches n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;

  // R318 : qui appelle (la session du cookie ; sans session, y compris avec la clé de lecture, les prétirés seulement)
  const appelant = appelantDeLaRequete(service, entetes);
  // R322 : le niveau passe avant la lecture du corps, comme pour la copie : un visiteur ou un Observateur reçoit 403, jamais une erreur de forme
  if (natureDemandee === 'joueur' && !peutSeRattacher(appelant)) return erreur(403, MESSAGE_CREATION_AU_COMPTE);
  // R355 : un prétiré neuf ne se crée que d'une session de niveau Créateur (la copie, elle, reste ouverte dès le niveau Joueur) ; R400 : ou, au site de dev seul,
  // avec la clé de dépôt posée (`acces` est null en production : jamais de clé là)
  const parCleDeDepot = Boolean(acces && acces.droit(entetes).cle === 'depot');
  if (methode === 'POST' && id === null && natureDemandee === null && !appelantCreateur(appelant) && !parCleDeDepot) return erreur(403, MESSAGE_PRETIRE_AU_CREATEUR);
  // la fiche et ce que l'appelant en fait (le propriétaire, « à moi », « je peux l'écrire »), pour les pages
  const avecLesDroits = (corps, ficheId) => {
    const droits = droitsSurLaFiche(db, ficheId, appelant);
    return { ...corps, proprietaire: proprietaireDe(db, ficheId), a_moi: Boolean(droits?.a_moi), peut_ecrire: Boolean(droits?.peut_ecrire), peut_ranger: peutRanger(droits?.nature, appelant), portrait_tag: tagDuPortrait(db, ficheId, appelant), portrait_floute: portraitFloute(db, ficheId) };
  };

  if (methode === 'GET') {
    if (id === null) return json(200, { personnages: listerFiches(db, appelant) });
    const personnage = lireFiche(db, id, appelant);
    if (!personnage) return erreur(404, 'Fiche introuvable.');
    return json(200, avecLesDroits({ personnage, controles: controlesDe(db, id), niveau: niveauDe(db, id) }, id));
  }

  // R355 : modifier ou supprimer un prétiré demande une session de niveau Créateur (404 d'abord si la fiche n'existe pas pour l'appelant)
  if (id !== null && !appelantCreateur(appelant) && droitsSurLaFiche(db, id, appelant)?.nature === 'pretire') return erreur(403, MESSAGE_PRETIRE_AU_CREATEUR);
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  return repondre(ErreurFiche, () => {
    const t0 = performance.now();
    // le journal dit la nature (R318), jamais le nom d'un joueur ; « fiches : » le range avec les fiches (journal-du-service.mjs)
    const nom = (action, ficheId) => (droitsSurLaFiche(db, ficheId, appelant)?.nature === 'joueur' ? `fiches : ${action} de la fiche de joueur ${ficheId}` : `${action} du prétiré ${ficheId}`);
    if (methode === 'DELETE') {
      const message = nom('suppression', id);
      supprimerFiche(db, id, valeur?.[CHAMP_VERSION], appelant);
      service.journal?.(message);
      // métriques : l'écriture et sa durée, jamais l'identifiant de la fiche
      service.evenement?.('fiche', { duree_ms: performance.now() - t0, detail: { action: 'suppression' } });
      return json(200, { supprime: id });
    }
    const resultat = enregistrerFiche(db, valeur, { id, appelant, auCompte: natureDemandee === 'joueur', plafond: service.parametres?.valeur('plafond_fiches_par_joueur') ?? null });
    service.journal?.(nom(id === null ? 'création' : 'modification', resultat.personnage.id));
    service.evenement?.('fiche', { duree_ms: performance.now() - t0, detail: { action: id === null ? 'creation' : 'modification' } });
    if (id === null) return json(201, avecLesDroits(resultat, resultat.personnage.id), { Location: `${PREFIXE}personnages/${encodeURIComponent(resultat.personnage.id)}/` });
    return json(200, avecLesDroits(resultat, id));
  });
}

/**
 * GET et POST /api/parametres/ : les paramètres communs aux deux sites (serveur/parametres.mjs, page Paramètres du site de dev). Site de dev seulement, session de
 * niveau Créateur seulement (lecture comme écriture ; une clé n'y suffit pas). GET : l'état { format, ecriture, source, reglages: [{ nom, valeur, min, max, … }] } ;
 * POST { valeurs: { nom: valeur } } : les change (tout ou rien, 400 sur un réglage inconnu ou hors bornes) et rend l'état. Chaque changement est noté au journal.
 */
function traiterParametres(requete, service, permis) {
  if (!service.edition) return erreur(403, 'Les paramètres ne se changent que sur le site de dev (page Paramètres).');
  const refus = permis('GET', 'POST');
  if (refus) return refus;
  const entetes = requete.entetes ?? {};
  const session = service.connexion?.session(entetes) ?? null;
  if (session?.n !== 'createur') return erreur(403, 'Les paramètres demandent une session de niveau Créateur.');
  if (!service.parametres) return erreur(503, 'Les paramètres ne sont pas disponibles sur ce service.');
  if (requete.methode === 'GET') return json(200, service.parametres.etat(), { 'Cache-Control': 'no-store' });
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  try {
    return json(200, service.parametres.regler(valeur?.valeurs, session.u));
  } catch (e) {
    return erreur(/n’ont pas pu être écrits/.test(e.message) ? 500 : 400, e.message);
  }
}

/** Qui appelle les routes des fiches : le compte et le niveau de la session du cookie (fiches.mjs#appelantDe), jamais une clé. */
const appelantDeLaRequete = (service, entetes) => appelantDe(service.connexion?.session(entetes) ?? null);

/** Vrai si la requête porte une session de niveau Créateur (le cookie ; ni une clé, ni un autre niveau). */
const estCreateur = (service, entetes) => (service.connexion?.session(entetes) ?? null)?.n === 'createur';

/**
 * GET /api/utilisateurs/ : { utilisateurs: [{ id, nom_affichage, niveau }] }, les comptes du site pour le menu de transfert d'une fiche (R318). Une session
 * de niveau Créateur seulement : 403 pour tout autre appelant, une clé comprise (la porte du site de dev la classe `lecture` ; le service est plus strict).
 */
function traiterComptes(requete, service, permis) {
  const refus = permis('GET');
  if (refus) return refus;
  if (!estCreateur(service, requete.entetes ?? {})) return erreur(403, 'Les comptes ne se listent qu’avec une session de niveau Créateur.');
  const { db, refus: indisponible } = baseOuRefus(service, 'La base des fiches n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  return json(200, { utilisateurs: listerLesComptes(db) });
}

/**
 * PUT /api/personnages/<id>/proprietaire/ { utilisateur_id } : range le prétiré au compte (R318 : « Assigne-les à mon profil »). Une session de niveau Créateur
 * seulement, sur les deux sites (403 sinon), et un prétiré seulement (403 sur une fiche de joueur : R351). Rend { id, nature, proprietaire, visibilite } ;
 * 400 si le compte n'existe pas, 404 si la fiche n'existe pas.
 */
function traiterProprietaire(requete, service, brut, permis) {
  const refus = permis('PUT');
  if (refus) return refus;
  const entetes = requete.entetes ?? {};
  if (!estCreateur(service, entetes)) return erreur(403, 'Ranger une fiche à un compte demande une session de niveau Créateur.');
  const id = idDeFiche(brut);
  if (id === null) return erreur(404, 'Fiche introuvable.');
  const { db, refus: indisponible } = baseOuRefus(service, 'La base des fiches n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  return repondre(ErreurFiche, () => {
    const t0 = performance.now();
    const resultat = transfererFiche(db, id, valeur?.utilisateur_id);
    service.journal?.(`fiches : fiche ${id} rangée au compte ${resultat.proprietaire.id}`);
    service.evenement?.('fiche', { duree_ms: performance.now() - t0, detail: { action: 'transfert' } });
    return json(200, resultat);
  });
}

/**
 * POST /api/personnages/<id>/copie/ (sans corps utile) : « Copier le prétiré » (R320). Une session de niveau Joueur, MJ ou Créateur (403 sinon : sans session, clé
 * de lecture comprise, ou Observateur) ; la copie complète du prétiré devient une fiche de joueur privée de ce compte. Rend 201 { id, nature, proprietaire,
 * visibilite, copie_de } et `Location` ; 404 fiche absente ou fiche de joueur non vue, 400 si la fiche n'est pas un prétiré. La page l'ouvre par /fiche/?id=<id>.
 */
function traiterCopie(requete, service, brut, permis) {
  const refus = permis('POST');
  if (refus) return refus;
  const appelant = appelantDeLaRequete(service, requete.entetes ?? {});
  if (!peutSeRattacher(appelant)) return erreur(403, 'Copier un prétiré demande une session de niveau Joueur, MJ ou Créateur.');
  const id = idDeFiche(brut);
  if (id === null) return erreur(404, 'Fiche introuvable.');
  const { db, refus: indisponible } = baseOuRefus(service, 'La base des fiches n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const interdit = refusEcriture(requete.entetes ?? {});
  if (interdit) return interdit;
  return repondre(ErreurFiche, () => {
    const t0 = performance.now();
    const resultat = copierUnPretire(db, id, appelant, { plafond: service.parametres?.valeur('plafond_fiches_par_joueur') ?? null });
    // le journal dit les identifiants, jamais le nom d'un joueur
    service.journal?.(`fiches : copie du prétiré ${id} en la fiche de joueur ${resultat.id}`);
    service.evenement?.('fiche', { duree_ms: performance.now() - t0, detail: { action: 'copie' } });
    return json(201, resultat, { Location: `${PREFIXE}personnages/${encodeURIComponent(resultat.id)}/` });
  });
}

/**
 * PUT /api/personnages/<id>/visibilite/ { visibilite: 'tous' | 'mj' | 'privee' } : le menu « Visible par » d'une fiche de joueur (R318). Son propriétaire ou une
 * session de niveau Créateur ; « mj » seulement d'une session de niveau MJ ou Créateur. Rend { id, visibilite } ; 400 valeur inconnue ou prétiré, 403, 404.
 */
function traiterVisibilite(requete, service, brut, permis) {
  const refus = permis('PUT');
  if (refus) return refus;
  const id = idDeFiche(brut);
  if (id === null) return erreur(404, 'Fiche introuvable.');
  const { db, refus: indisponible } = baseOuRefus(service, 'La base des fiches n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  const appelant = appelantDeLaRequete(service, requete.entetes ?? {});
  return repondre(ErreurFiche, () => {
    const t0 = performance.now();
    const resultat = reglerLaVisibilite(db, id, valeur?.visibilite, appelant);
    service.journal?.(`fiches : visibilité de la fiche ${id} : ${resultat.visibilite}`);
    service.evenement?.('fiche', { duree_ms: performance.now() - t0, detail: { action: 'visibilite' } });
    return json(200, resultat);
  });
}

/**
 * GET et PUT /api/personnages/<id>/partage/ (R432) : à qui le propriétaire montre sa fiche de joueur, parmi les membres de ses groupes. Le propriétaire seul (R351 :
 * 403 sinon, 404 si la fiche n'est pas vue, 400 pour un prétiré). GET rend { id, destinataires: [{ id, nom_affichage }], possibles: [{ id, nom_affichage }] } ;
 * PUT { utilisateurs: [<id de compte>, …] } remplace la liste (vide : plus aucun partage) et rend le même état ; 400 pour un compte inconnu, le sien, ou qui n'est dans
 * aucun de ses groupes (rien n'est écrit). Jamais le niveau, l'identifiant Discord ni le courriel d'un compte.
 */
function traiterPartage(requete, service, brut, permis) {
  const refus = permis('GET', 'PUT');
  if (refus) return refus;
  const id = idDeFiche(brut);
  if (id === null) return erreur(404, 'Fiche introuvable.');
  const { db, refus: indisponible } = baseOuRefus(service, 'La base des fiches n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const appelant = appelantDeLaRequete(service, requete.entetes ?? {});
  if (requete.methode === 'GET') return repondre(ErreurFiche, () => json(200, lirePartage(db, id, appelant), { 'Cache-Control': 'no-store' }));
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  return repondre(ErreurFiche, () => {
    const t0 = performance.now();
    const resultat = remplacerLePartage(db, id, valeur?.utilisateurs, appelant);
    service.journal?.(`fiches : partage de la fiche ${id} : ${resultat.destinataires.length} compte(s)`);
    service.evenement?.('fiche', { duree_ms: performance.now() - t0, detail: { action: 'partage' } });
    return json(200, resultat);
  });
}

/**
 * GET /api/fiche/regles/ : les règles de la page /fiche/ lues dans la base vivante (serveur/regles-de-la-fiche.mjs), au même format que /fiche/regles.json (fabriqué
 * au build) : une valeur du moteur modifiée sur le site de dev s'y lit sans reconstruction (R367). Même garde que les fiches (classe `lecture`). Le navigateur la
 * redemande à chaque ouverture avec son ETag (no-cache) : 304 tant que la base vivante n'a pas changé ; la page se replie sur /fiche/regles.json si la route manque.
 */
function traiterLesReglesDeLaFiche(requete, service, permis) {
  const refus = permis('GET');
  if (refus) return refus;
  const { db, refus: indisponible } = baseOuRefus(service, 'La base des règles n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const regles = reglesDeLaBaseVivante(db);
  return reponseVersionnee(requete.entetes, regles.version, (cache) => ({ statut: 200, corps: null, brut: regles.texte, entetes: { ...cache, 'Content-Type': 'application/json; charset=utf-8' } }), 'no-cache');
}

/**
 * GET /api/personnages/<id>/portrait/ : l'image du portrait d'une fiche, telle quelle (la liste des personnages n'en reçoit que l'empreinte). Le
 * navigateur la garde et la redemande avec son empreinte (ETag, If-None-Match) : 304 tant qu'elle n'a pas changé. 404 sans fiche, sans portrait, ou pour une
 * fiche de joueur que la session ne voit pas (R318).
 */
function traiterPortrait(requete, service, brut, permis) {
  const refus = permis('GET');
  if (refus) return refus;
  const id = idDeFiche(brut);
  if (id === null) return erreur(404, 'Fiche introuvable.');
  const { db, refus: indisponible } = baseOuRefus(service, 'La base des fiches n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const portrait = portraitDeFiche(db, id, appelantDeLaRequete(service, requete.entetes ?? {}));
  if (!portrait) return erreur(404, 'Pas de portrait pour cette fiche.');
  return reponseVersionnee(requete.entetes, portrait.empreinte, (cache) => {
    const octets = portrait.octets();
    if (!octets) return erreur(404, 'Pas de portrait pour cette fiche.');
    return { statut: 200, corps: null, brut: octets, entetes: { ...cache, 'Content-Type': portrait.type } };
  });
}

/**
 * Les images de la biographie d'une fiche (R479), hors de son JSON. PUT /api/personnages/<id>/biographie/ { image: data URL, tag } : dépose une image (droits
 * d'écriture de la fiche, idempotent) → 201 { empreinte } (200 si déjà là). GET /api/personnages/<id>/biographie/<empreinte>/ : ses octets, 304 si le
 * navigateur l'a ; 404 si la fiche n'est pas vue.
 */
function traiterBiographie(requete, service, brut, ref, permis) {
  const refus = ref === undefined ? permis('GET', 'PUT') : permis('GET');
  if (refus) return refus;
  const id = idDeFiche(brut);
  if (id === null) return erreur(404, 'Fiche introuvable.');
  const { db, refus: indisponible } = baseOuRefus(service, 'La base des fiches n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const appelant = appelantDeLaRequete(service, requete.entetes ?? {});
  if (ref === undefined && (requete.methode === 'GET' || requete.methode === 'HEAD')) {
    const floutees = imagesFlouteesDeBiographie(db, id, appelant);
    return floutees === null ? erreur(404, 'Fiche introuvable.') : json(200, { floutees });
  }
  if (ref !== undefined) {
    const image = /^[0-9a-f]{16}$/.test(ref) ? imageDeBiographie(db, id, ref, appelant) : null;
    if (!image) return erreur(404, 'Image introuvable.');
    // la visibilité de la fiche peut changer : l'image se revérifie à chaque demande
    return reponseVersionnee(requete.entetes, image.empreinte, (cache) => {
      const octets = image.octets();
      if (!octets) return erreur(404, 'Image introuvable.');
      return { statut: 200, corps: null, brut: octets, entetes: { ...cache, 'Content-Type': image.type } };
    });
  }
  if (!appelantCreateur(appelant) && droitsSurLaFiche(db, id, appelant)?.nature === 'pretire') return erreur(403, MESSAGE_PRETIRE_AU_CREATEUR);
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  return repondre(ErreurFiche, () => {
    const t0 = performance.now();
    const { empreinte: deposee, nouvelle } = deposerImageDeBiographie(db, id, valeur?.image, appelant, { tag: valeur?.tag ?? null, remise: valeur?.remise === true });
    service.evenement?.('fiche', { duree_ms: performance.now() - t0, detail: { action: 'modification' } });
    return json(nouvelle ? 201 : 200, { empreinte: deposee });
  });
}

/**
 * /api/galerie/… : la galerie des images (serveur/galerie.mjs, qui vérifie chaque droit). Les lectures se font avec la session du cookie ; l'ajout et l'auteur
 * d'une image du site se font aussi avec la clé de dépôt, au site de dev seul (`acces` est null en production).
 */
function traiterGalerie(requete, service, brut, reste, permis, params, acces) {
  const [quoi] = reste;
  if (reste.length && (reste.length > 1 || brut === undefined || !['image', 'vignette', 'bestiaire'].includes(quoi))) return erreur(404, 'Adresse inconnue.');
  const auBestiaire = quoi === 'bestiaire';
  const monstres = brut === 'monstres' && !quoi; // l'identifiant d'une image porte toujours un « : »
  const refus = brut === undefined ? permis('GET', 'POST') : auBestiaire ? permis('POST') : quoi || monstres ? permis('GET') : permis('PUT', 'DELETE');
  if (refus) return refus;
  const id = brut === undefined ? null : idDeFiche(brut);
  if (brut !== undefined && id === null) return erreur(404, 'Image introuvable.');
  const { db, refus: indisponible } = baseOuRefus(service, 'La galerie n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  if (!aLaGalerie(db)) return erreur(503, 'La galerie n’est pas disponible pour le moment.');
  const entetes = requete.entetes ?? {};
  const appelant = appelantDeLaRequete(service, entetes);
  const edition = Boolean(service.edition);

  if (monstres) return edition ? json(200, monstresDuBestiaire(db), { 'Cache-Control': 'no-store' }) : erreur(403, 'Le bestiaire se modifie sur le site de dev.');
  if (requete.methode === 'GET' && quoi) {
    const image = imageDeLaGalerie(db, id, appelant, { vignette: quoi === 'vignette' });
    if (!image) return erreur(404, 'Image introuvable.');
    // le portrait d'une fiche se revérifie à chaque demande : sa visibilité peut changer
    const durable = params.get('v') === image.empreinte && image.provenance !== 'personnage';
    return reponseVersionnee(entetes, image.empreinte, (cache) => {
      const octets = image.octets();
      if (!octets) return erreur(404, 'Image introuvable.');
      return { statut: 200, corps: null, brut: octets, entetes: { ...cache, 'Content-Type': image.type } };
    }, durable ? 'private, max-age=31536000, immutable' : 'private, no-cache');
  }
  if (requete.methode === 'GET') {
    if (params.has('hasard')) {
      const n = params.get('hasard');
      if (!/^\d{1,2}$/.test(n) || Number(n) < 1 || Number(n) > 12) return erreur(400, 'hasard : un nombre entier de 1 à 12 est attendu.');
      return json(200, tirerAuHasard(db, Number(n)), { 'Cache-Control': 'no-store' });
    }
    const texte = JSON.stringify(listerLaGalerie(db, appelant, { edition }));
    return reponseVersionnee(entetes, empreinteCourte(texte), (cache) => ({ statut: 200, corps: null, brut: texte, entetes: { ...cache, 'Content-Type': 'application/json; charset=utf-8' } }));
  }

  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  const parCle = Boolean(acces && acces.droit(entetes).cle === 'depot');
  // ErreurHttp : les refus de la galerie, et celui d'un lot du bestiaire
  return repondre(ErreurHttp, () => {
    // le journal ne nomme ni titre, ni artiste, ni joueur
    const noter = (message) => service.journal?.(`galerie : ${message}`);
    if (auBestiaire) {
      const rendu = ajouterAuBestiaire(db, id, valeur, { appelant, edition });
      noter('image posée au bestiaire');
      return json(200, rendu);
    }
    if (requete.methode === 'POST') {
      const parId = valeur?.id !== undefined && valeur.image === undefined;
      const rendu = parId ? direLAuteur(db, valeur, { appelant, parCle, edition }) : ajouterUneImage(db, valeur, { appelant, parCle, edition });
      if (!rendu.deja) noter(parId ? 'tag changé' : 'image ajoutée');
      return json(rendu.deja ? 200 : 201, rendu.deja ? rendu : { image: rendu.image });
    }
    if (requete.methode === 'PUT') {
      // on note ce qui a changé, pas ce que la requête a envoyé
      const { tagEcrit, moderee, ...rendu } = modifierUneImage(db, id, valeur, { appelant, edition });
      if (tagEcrit) noter('tag changé');
      if (moderee) noter('image modifiée');
      return json(200, rendu);
    }
    const { change, ...rendu } = retirerUneImage(db, id, valeur, { appelant, edition, totale: params.get('totale') === '1' });
    if (change) noter(rendu.supprimee ? 'image supprimée' : 'image retirée');
    return json(200, rendu);
  });
}

/**
 * L'en-tête Content-Disposition d'un classeur : le nom en ASCII (repli), puis en entier (RFC 5987). Rendu bien formé d'abord (toWellFormed : une
 * demi-paire de substitution seule devient « � ») : encodeURIComponent lèverait une URIError, que le service changerait en 500.
 */
function pieceJointe(brut) {
  const nom = String(brut).toWellFormed();
  const ascii = nom.replace(/[^\x20-\x7e]|["\\]/gu, '_'); // un caractère, un « _ » (un emoji aussi : mode u)
  const encode = encodeURIComponent(nom).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encode}`;
}

/**
 * POST /api/classeur/ { url } (« Importer (en ligne) » de /fiche/) : la feuille Google Sheets d'un lien partagé, au format .xlsx (ses octets, pas du
 * JSON), téléchargée par serveur/classeur.mjs (bornes de taille, de délai et de débit, redirections vérifiées). Sur les deux instances, sans la base
 * (répond pendant qu'elle se refait). Même garde que les écritures (JSON, page de ce site). Rend une PROMESSE (comme GET /api/tipeee/).
 */
function traiterClasseur(requete, service, brut, reste, permis) {
  if (brut !== undefined || reste.length) return erreur(404, 'Adresse inconnue.');
  const refus = permis('POST');
  if (refus) return refus;
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  if (!service.classeur) return erreur(503, 'L’import en ligne n’est pas disponible sur ce service.');
  return service.classeur.telecharger(valeur?.url, { signal: requete.signal ?? null }).then(
    ({ octets, nom }) => ({ statut: 200, corps: null, brut: octets, entetes: { 'Content-Type': TYPE_XLSX, 'Content-Disposition': pieceJointe(nom) } }),
    (e) => {
      if (e instanceof ErreurClasseur) return erreur(e.statut, e.message);
      throw e;
    },
  );
}

/**
 * GET /api/tipeee/ : la partie « Bienvenue » de Tipeee en paragraphes de texte (serveur/tipeee.mjs : cache, une requête à la fois, dernier texte
 * gardé, repli sur l'instantané du site) → { paragraphes, lu_le, origine }. Sur les deux instances, sans la base. Rend une PROMESSE, jamais rejetée.
 */
function traiterTipeee(service, brut, reste, permis) {
  if (brut !== undefined || reste.length) return erreur(404, 'Adresse inconnue.');
  const refus = permis('GET');
  if (refus) return refus;
  if (!service.tipeee) return erreur(503, 'Le texte de Tipeee n’est pas disponible sur ce service.');
  return service.tipeee.lire().then((r) => json(200, r));
}

/**
 * GET /api/edition/extrait/ (le fichier SQLite de l'extrait du contenu, ses octets) et GET /api/edition/extrait/meta/ (son méta en JSON) : site de dev
 * seulement (403 ailleurs, avant tout). L'extrait est fabriqué au premier appel qui suit un changement du contenu (serveur/extrait.mjs) : la réponse
 * est une PROMESSE. ETag = l'empreinte du fichier : 304 sans le relire si l'appelant l'a déjà.
 */
function traiterExtrait(requete, service, reste, permis) {
  if (reste.length > 1 || (reste.length === 1 && reste[0] !== 'meta')) return erreur(404, 'Adresse inconnue.');
  const refus = permis('GET');
  if (refus) return refus;
  if (!service.extrait) return erreur(503, 'L’extrait du contenu n’est pas disponible sur ce service.');
  const echec = (e) => {
    if (e instanceof ErreurExtrait) return erreur(e.statut, e.message);
    throw e;
  };
  if (reste[0] === 'meta') return service.extrait.meta().then((meta) => json(200, meta), echec);
  return service.extrait.meta().then((meta) => {
    const cache = { ETag: `"${meta.fichier.sha256}"`, 'Cache-Control': 'private, no-cache', 'X-Extrait-Fabrique-Le': meta.fabrique_le };
    const connues = etiquettesDe(requete.entetes?.['if-none-match']);
    if (connues && etiquetteCorrespond(connues, meta.fichier.sha256)) return { statut: 304, corps: null, brut: '', entetes: cache };
    return service.extrait.lire().then(({ meta: lue, octets }) => ({
      statut: 200,
      corps: null,
      brut: octets,
      entetes: { ...cache, ETag: `"${lue.fichier.sha256}"`, 'X-Extrait-Fabrique-Le': lue.fabrique_le, 'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': 'attachment; filename="maverick-extrait.db"' },
    }));
  }).catch(echec);
}

const FORME_D_UN_LOT = /^[0-9a-f-]{36}$/;

/** POST /api/edition/lots/recalcul/ : « tout recalculer » (serveur/edition-lots.mjs#recalculerTout), classe `proposition` : il dépose un lot de nature « code », rien de plus. */
function traiterLeRecalcul(requete, service, permis) {
  const refus = permis('POST');
  if (refus) return refus;
  const { refus: indisponible } = baseOuRefus(service, 'La base n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const { refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  const options = { enArrierePlan: service.lots?.enArrierePlan !== false };
  const echec = (e) => {
    if (e instanceof ErreurEdition) return erreur(e.statut, e.message, e.details);
    throw e;
  };
  // R291 : la clé de dépôt posée, le dépôt par elle ou par une session Créateur s'applique aussitôt
  const depot = service.acces?.depot?.(requete.entetes ?? {}) ?? { direct: false };
  try {
    return lots.recalculerTout(service.base, depot.direct ? { ...options, par: depot.par, auteurId: auteurDeLEcriture(service.connexion?.session(requete.entetes ?? {}) ?? null) } : options).then(({ lot, recalcul }) => {
      service.journal?.(lot ? `lots : recalcul ${lot.etat === 'applique' ? `appliqué aussitôt (${lot.id}, par ${depot.par})` : `déposé en proposition ${lot.id}`} (${recalcul.ecarts} page(s) écartée(s) sur ${recalcul.pages_examinees}, essai : ${lot.verdict ?? '?'})` : `lots : recalcul sans écart (${recalcul.pages_examinees} page(s) examinée(s))`);
      return json(lot ? 201 : 200, { lot, recalcul });
    }, echec);
  } catch (e) {
    return echec(e);
  }
}

/**
 * /api/edition/lots/ancrage/ : « préparer l'ancrage » en tâche de fond (serveur/edition-ancrage-lots.mjs), car nginx coupe une requête à 60 s. POST (classe `proposition`)
 * lance et répond 202 ; GET (classe `lecture`) rend l'état. Un arrêt sur un refus est un résultat : il dit où la suite s'est arrêtée.
 */
function traiterLAncrage(requete, service, permis) {
  const refus = permis('GET', 'POST');
  if (refus) return refus;
  if (requete.methode === 'GET') return json(200, etatDeLAncrage());
  const { refus: indisponible } = baseOuRefus(service, 'La base n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  if (valeur?.reprendre !== undefined && typeof valeur.reprendre !== 'boolean') return erreur(400, '« reprendre » vaut true ou false.');
  const options = {
    enArrierePlan: service.lots?.enArrierePlan !== false,
    reprendre: valeur?.reprendre === true,
    controle: service.source?.() ? { ouvertHorsEdition: true } : {}, // `mot_cle_categorie` est hors édition : comme un dépôt, le lot ne s'y ouvre que sur la base source
    // l'entrée de `traiter` ne contrôle le gel qu'au lancement : l'enchaînement le relit avant chaque lot
    ...(service.gel ? { gelee: () => Boolean(service.gel.refus('POST', '/api/edition/lots/ancrage/')) } : {}),
  };
  const depot = service.acces?.depot?.(requete.entetes ?? {}) ?? { direct: false }; // R291 : la clé de dépôt posée, chaque lot s'applique aussitôt
  const surFin = ({ resultat: r, erreur: e, cause }) => {
    if (r) service.journal?.(`lots : préparer l'ancrage, ${r.lots.length} lot(s) ${depot.direct ? `appliqué(s) par ${depot.par}` : 'proposé(s)'}${r.arret ? `, arrêt sur « ${r.arret.titre} »` : ''}, ${r.a_trancher.length} à trancher, ${r.ecartees.length} écartée(s)`);
    else service.journal?.(`lots : préparer l'ancrage en échec (${e.statut}) : ${cause?.message ?? e.message}`);
  };
  try {
    lancerLAncrage(service.base, depot.direct ? { ...options, par: depot.par, auteurId: auteurDeLEcriture(service.connexion?.session(requete.entetes ?? {}) ?? null) } : options, surFin);
  } catch (e) {
    if (e instanceof ErreurEdition) return erreur(e.statut, e.message, e.details);
    throw e;
  }
  return json(202, { en_cours: true });
}

/**
 * Les routes /api/edition/lots/… (lots de changements, serveur/edition-lots.mjs ; site de dev seulement, 403 ailleurs avant tout). Le dépôt, l'essai et
 * l'aperçu d'une annulation rendent une PROMESSE (ils tournent dans un fil à part : une copie de la base et les contrôles du contenu) ; lire, appliquer, refuser et annuler
 * répondent aussitôt.
 * `service.lots.enArrierePlan === false` : l'essai dans le fil du service (les tests). `service.source()` vrai (la base source, lot 8) : le dépôt ouvre le lot aux
 * tables de contenu hors édition (`ouvertHorsEdition` de `controlerLeLot`).
 */
function traiterLots(requete, service, reste, permis) {
  if (!service.edition) return erreur(403, 'Les lots de changements ne s’ouvrent que sur le site de dev.');
  const [id, action, ...suite] = reste;
  if (id === 'recalcul' && action === undefined) return traiterLeRecalcul(requete, service, permis);
  if (id === 'ancrage' && action === undefined) return traiterLAncrage(requete, service, permis);
  // `…/<id>/lignes/<n>/annulation/` et `…/annuler/` (R291) : une seule ligne du lot ; `quoi` nomme l'action
  let numero = null;
  let quoi = action;
  if (action === 'lignes') {
    const [n, sous, ...apres] = suite;
    if (apres.length || !/^[1-9][0-9]{0,6}$/.test(n ?? '') || !['annulation', 'annuler'].includes(sous)) return erreur(404, 'Adresse inconnue.');
    numero = Number(n);
    quoi = `ligne-${sous}`;
  } else if (suite.length) return erreur(404, 'Adresse inconnue.');
  if ((id !== undefined && !FORME_D_UN_LOT.test(id)) || (quoi !== undefined && !['essai', 'appliquer', 'refuser', 'annuler', 'annulation', 'ligne-annulation', 'ligne-annuler'].includes(quoi))) return erreur(404, 'Adresse inconnue.');
  const refus = permis(...(id === undefined ? ['GET', 'POST'] : quoi === undefined || quoi === 'annulation' || quoi === 'ligne-annulation' ? ['GET'] : ['POST']));
  if (refus) return refus;
  const { db, refus: indisponible } = baseOuRefus(service, 'La base n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const echec = (e) => {
    if (e instanceof ErreurEdition) return erreur(e.statut, e.message, e.details);
    throw e;
  };
  const options = { enArrierePlan: service.lots?.enArrierePlan !== false };
  const session = () => service.connexion?.session(requete.entetes ?? {}) ?? null;
  if (requete.methode === 'GET') {
    try {
      if (quoi === 'annulation') return lots.previsualiserLAnnulation(service.base, id, options).then((apercu) => json(200, apercu), echec);
      if (quoi === 'ligne-annulation') return lots.previsualiserLAnnulation(service.base, id, { ...options, ligne: numero }).then((apercu) => json(200, apercu), echec);
      // la référence de la note en préparation : la page ne montre que ce qui diffère de la production
      const lue = lireReference(service.reference);
      const production = lue.disponible ? lue.chemin : null;
      // R434 : la liste porte `auteur_compte` pour une session Créateur seule (comme le détail, R416) ; pour tout autre appelant la clé est absente
      if (id === undefined) {
        const liste = lots.lister(db, { production });
        if (session()?.n !== 'createur') return json(200, { lots: liste });
        const auteurs = lots.auteursDesLots(db);
        return json(200, { lots: liste.map((l) => ({ ...l, auteur_compte: auteurs.get(l.lot_id) ?? null })) });
      }
      const lot = lots.lire(db, id, { production });
      // R416 : le compte auteur du lot appliqué ne se lit que d'une session Créateur (la route se lit aussi par un MJ ou une clé de lecture : ils n'ont pas même la clé
      // `auteur_compte`) ; `auteur` (déjà là) est le texte libre du dépôt, sans rapport avec un compte
      return json(200, session()?.n === 'createur' ? { ...lot, auteur_compte: lots.auteurDuLot(db, lot.lot_id) } : lot);
    } catch (e) {
      return echec(e);
    }
  }
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  try {
    if (id === undefined) {
      // la base source (db/source, lot 8 : serveur/base-source.mjs) : un lot vaut pour toutes les tables de contenu, hors édition comprises (la voie générique du
      // journal) ; sans elle, le défaut du module (LOT_OUVERT_AUX_TABLES_HORS_EDITION, faux) : seules les tables de l'édition
      const controle = service.source?.() ? { ouvertHorsEdition: true } : {};
      // R291 : la clé de dépôt posée, le dépôt par elle ou par une session Créateur est appliqué aussitôt (un refus enregistre le lot « refuse », 409 avec ses motifs) ;
      // sinon (clé pas posée, ou aucun réglage d'accès) une proposition qui attend le clic, comme avant
      const depot = service.acces?.depot?.(requete.entetes ?? {}) ?? { direct: false };
      if (depot.direct) {
        const t1 = performance.now();
        return lots.deposerEtAppliquer(service.base, valeur, { ...options, controle, par: depot.par, auteurId: auteurDeLEcriture(session()) }).then((lot) => {
          service.journal?.(`lots : lot ${lot.id} déposé et appliqué aussitôt par ${depot.par} (lot ${lot.lot_id}, ${lot.bilan?.ecrites ?? 0} opération(s) écrite(s), ${lot.bilan?.changees ?? 0} changée(s) entre-temps)`);
          service.evenement?.('lot_edition', { duree_ms: performance.now() - t1, detail: { lot: lot.lot_id, operations: lot.operations, modifications: lot.bilan?.ecrites ?? 0, page: null, fiches_adaptees: 0 } });
          return json(201, lot);
        }, (e) => {
          if (e instanceof ErreurEdition && e.details?.lot) service.journal?.(`lots : lot ${e.details.lot.id} déposé par ${depot.par} refusé aux contrôles, rien n'est écrit`);
          return echec(e);
        });
      }
      return lots.deposer(service.base, valeur, { ...options, controle }).then((lot) => {
        service.journal?.(`lots : proposition ${lot.id} déposée (${lot.operations} opération(s), essai : ${lot.verdict ?? '?'})`);
        return json(201, lot);
      }, echec);
    }
    if (action === 'essai') return lots.essayerLaProposition(service.base, id, options).then((lot) => json(200, lot), echec);
    if (action === 'refuser') {
      const lot = lots.refuser(db, id);
      service.journal?.(`lots : proposition ${id} refusée`);
      return json(200, lot);
    }
    const t0 = performance.now();
    if (quoi === 'ligne-annuler') {
      const lot = lots.annulerUneLigne(db, id, numero, valeur, { auteurId: auteurDeLEcriture(session()) });
      const annulation = lot.bilan?.lignes_annulees?.[numero];
      service.journal?.(`lots : ligne ${numero} du lot ${id} annulée (lot ${annulation?.lot_id}${lot.etat === 'annule' ? ', plus aucune ligne en place : le lot est annulé' : ''})`);
      service.evenement?.('lot_edition', { duree_ms: performance.now() - t0, detail: { lot: annulation?.lot_id ?? null, operations: 1, modifications: annulation?.colonnes?.length ?? 0, page: null, fiches_adaptees: 0 } });
      return json(200, lot);
    }
    if (action === 'annuler') {
      const lot = lots.annuler(db, id, valeur, { auteurId: auteurDeLEcriture(session()) });
      const annulation = lot.bilan?.annulation;
      service.journal?.(`lots : proposition ${id} annulée (lot ${lot.annulation_lot_id}, ${annulation?.remises ?? 0} ligne(s) remise(s), ${annulation?.gardees ?? 0} gardée(s) : changée(s) depuis)`);
      service.evenement?.('lot_edition', { duree_ms: performance.now() - t0, detail: { lot: lot.annulation_lot_id, operations: annulation?.operations?.length ?? 0, modifications: annulation?.remises ?? 0, page: null, fiches_adaptees: 0 } });
      return json(200, lot);
    }
    const lot = lots.appliquer(db, id, valeur, { auteurId: auteurDeLEcriture(session()) });
    service.journal?.(`lots : proposition ${id} appliquée (lot ${lot.lot_id}, ${lot.bilan?.ecrites ?? 0} opération(s) écrite(s), ${lot.bilan?.changees ?? 0} changée(s) entre-temps)`);
    service.evenement?.('lot_edition', { duree_ms: performance.now() - t0, detail: { lot: lot.lot_id, operations: lot.operations, modifications: lot.bilan?.ecrites ?? 0, page: null, fiches_adaptees: 0 } });
    return json(200, lot);
  } catch (e) {
    return echec(e);
  }
}

/** POST /api/edition/atelier/ : le bouton de l'atelier (l'extrait refait tout de suite ; serveur/atelier.mjs#refaireMaintenant). Rend une promesse. */
function traiterLAtelier(service, reste, permis) {
  if (reste.length) return erreur(404, 'Adresse inconnue.');
  const refus = permis('POST');
  if (refus) return refus;
  if (!service.atelier) return erreur(503, 'L’atelier n’est pas disponible sur ce service.');
  return service.atelier.refaireMaintenant().then((r) => {
    if (r.etat === 'echec') return erreur(500, r.message);
    return json(r.etat === 'fabrique' || r.etat === 'a_jour' ? 200 : 409, r);
  });
}

/** Une adresse demandée à la page 404 : un chemin relatif à la racine du site (« races/elfe/ »), de 300 caractères au plus, sans requête, ancre, « \ », caractère de commande ni « / » initiale. */
const ADRESSE_DEMANDEE = /^[^/?#\\\u0000-\u001f\u007f][^?#\\\u0000-\u001f\u007f]{0,299}$/;

/** L'id de la page vivante à l'adresse demandée, sinon de celle dont c'est une ancienne adresse (R316), sinon null (aussi pour une adresse absente ou mal formée). */
function pageDeLAdresseDemandee(db, adresse) {
  if (typeof adresse !== 'string' || !ADRESSE_DEMANDEE.test(adresse)) return null;
  return pageDeLAdresse(indexDesAdresses(db), `/${adresse}`) ?? pageDeLAncienneAdresse(db, adresse);
}

/** Les tables du bestiaire dont le portrait reçoit un tag avec son lot, et au plus autant de tags par lot. */
const TABLES_DES_TAGS = ['monstre', 'monstre_espece'];
const TAGS_PAR_LOT_MAX = 50;

/**
 * La clé `galerie` d'un lot (R447) : contrôlée avant la transaction, elle rend la `suite` d'enregistrer, qui écrit les tags hors du journal d'édition
 * (il refuse les tables de la galerie) ; undefined sans elle. Image changée par le lot : un dépôt ; sinon un tag corrigé.
 */
function suiteDesTags(db, galerie, auteur) {
  if (galerie === undefined) return undefined;
  if (!Array.isArray(galerie) || galerie.length > TAGS_PAR_LOT_MAX) throw new ErreurEdition(400, `« galerie » : une liste de ${TAGS_PAR_LOT_MAX} tags au plus est attendue.`);
  if (galerie.length && !aLaGalerie(db)) throw new ErreurEdition(503, 'La galerie n’est pas disponible pour le moment : rien n’a été enregistré, l’auteur du portrait serait perdu.');
  const demandes = galerie.map((d, i) => {
    if (!TABLES_DES_TAGS.includes(d?.table) || typeof d.cle?.id !== 'string') throw new ErreurEdition(400, `galerie[${i}] : table ou clé invalide`);
    const { tag, problemes } = verifierLeTag(d.tag);
    if (!tag) throw new ErreurEdition(400, `galerie[${i}] : le tag est refusé.`, { problemes });
    return { table: d.table, id: d.cle.id, tag };
  });
  return (lignes) => demandes.filter(({ table, id, tag }) => {
    const image = db.prepare(`SELECT portrait FROM "${table}" WHERE id = ?`).get(id)?.portrait; // table : une des deux de TABLES_DES_TAGS
    if (!image) throw new ErreurEdition(400, `Cette ligne n’a pas de portrait : ${id}`);
    const place = placeDuBestiaire(db, image);
    const maintenant = new Date();
    if (lignes.some((l) => l.table === table && l.cle.id === id && (l.operation === 'inserer' || l.colonnes?.includes('portrait')))) {
      return noterLeDepot(db, place, { tag }, { auteur, maintenant });
    }
    // le tag affiché, renvoyé tel quel, ne s'écrit pas
    return !memeTag(tag, tagDuBestiaire(db, image)) && ecrireLeTag(db, place, { tag }, { maintenant });
  }).length;
}

/** Les routes /api/edition/… (site de dev seulement). */
function traiterEdition(requete, service, action, reste, permis, lecture = () => true, params = new URLSearchParams()) {
  if (!service.edition) return erreur(403, 'L’édition des règles n’est ouverte que sur le site de dev.');
  if (action === 'extrait') return traiterExtrait(requete, service, reste, permis);
  if (action === 'lots') return traiterLots(requete, service, reste, permis);
  if (action === 'atelier') return traiterLAtelier(service, reste, permis);
  if (reste.length || !['en-attente', 'lignes', 'listes', 'pages', 'mots-cles', 'chronologie', 'plan', 'page-de-l-adresse', 'race', 'classe', 'bestiaire', 'portrait', 'evenement', undefined].includes(action)) {
    return erreur(404, 'Adresse inconnue.');
  }
  const refus = action === undefined || ['lignes', 'race', 'classe', 'bestiaire', 'portrait', 'evenement'].includes(action) ? permis('POST') : permis('GET');
  if (refus) return refus;
  const { db, refus: indisponible } = baseOuRefus(service, 'La base n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;

  if (action === 'en-attente') return json(200, { lignes: lignesEnAttente(db, { pourLesPages: true }).map((l) => ({ ...l, ligne: ligneSansImage(l.table, l.ligne) })) });
  if (action === 'listes') return json(200, listes(db));
  if (action === 'pages') return json(200, { pages: pagesDuWiki(db) });
  if (action === 'mots-cles') return json(200, vocabulaireEtFeuille(db, { refusDesForcages, emporteDesForcages }));
  if (action === 'chronologie') return json(200, chronologieVivante(db));
  if (action === 'plan') return json(200, planVivant(db));
  if (action === 'page-de-l-adresse') return json(200, { page: pageDeLAdresseDemandee(db, params.get('adresse')) });
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  return repondre(ErreurEdition, () => {
    if (action === 'lignes') return json(200, { lignes: lireLignes(db, valeur?.lignes) });
    if (action === 'race') return json(200, donneesDeRace(db, valeur?.race));
    // les libellés de fiches (un prétiré par son nom, un joueur par un numéro) ne se montrent qu'avec la lecture : la page n'en tire que la confirmation d'une suppression
    if (action === 'classe') return json(200, lecture() ? donneesDeClasse(db, valeur?.classe) : { ...donneesDeClasse(db, valeur?.classe), fiches: {} });
    if (action === 'bestiaire') return json(200, lignesDuBestiaire(db, valeur));
    if (action === 'portrait') return json(200, portraitDe(db, valeur));
    if (action === 'evenement') {
      const donnees = donneesDEvenement(db, valeur?.evenement);
      return donnees ? json(200, donnees) : erreur(404, `Événement introuvable : ${valeur?.evenement}`);
    }
    const t0 = performance.now();
    // une route du site : un mot-clé créé l'est avec sa page de notion (docs/chantier-pages-de-notion.md, §4)
    // R416 : l'auteur du lot est le compte de la session Créateur ; à une clé (sans compte), personne
    const auteurId = auteurDeLEcriture(service.connexion?.session(requete.entetes ?? {}) ?? null);
    const resultat = enregistrer(db, valeur, { voie: 'route', auteurId, suite: suiteDesTags(db, valeur?.galerie, auteurId) });
    if (resultat.galerie) service.journal?.('galerie : tag changé'); // ni titre, ni artiste
    // les fiches dont le lot a retiré un élément supprimé (R42) : un compte, jamais leurs noms (le journal du service n'est pas la réponse)
    const adaptees = resultat.fiches?.length ? ` ; ${resultat.fiches.length} fiche(s) de personnage adaptée(s)` : '';
    if (resultat.lot) service.journal?.(`édition : lot ${resultat.lot} (${resultat.modifications} ligne(s)) depuis ${valeur.page ?? '?'}${adaptees}`);
    service.evenement?.('lot_edition', {
      duree_ms: performance.now() - t0,
      detail: { lot: resultat.lot ?? null, operations: Array.isArray(valeur?.operations) ? valeur.operations.length : null, modifications: resultat.modifications ?? 0,
        page: typeof valeur?.page === 'string' ? valeur.page.slice(0, 200) : null, fiches_adaptees: resultat.fiches?.length ?? 0 },
    });
    return json(200, resultat);
  });
}

/** Les paramètres d'adresse nommés : leur première valeur, s'ils sont donnés. */
function parametres(params, noms) {
  const o = {};
  for (const nom of noms) if (params.has(nom)) o[nom] = params.get(nom);
  return o;
}

/**
 * Les routes /api/debug/… (page Debug, site de dev seulement ; 403 ailleurs, avant tout 404 et 405) :
 *   GET /api/debug/journal/ : les entrées du journal du service gardé en mémoire qui suivent ?depuis=<n>, filtrées (?niveau=, ?categorie= : une
 *     valeur, « a,b » ou répétée ; ?q= ; ?limite= ; ?min_ms=) — journal-du-service.mjs#lire, tel quel ;
 *   GET /api/debug/metriques/, …/requetes/, …/export/ et /api/debug/systeme/ : les métriques (serveur/metriques.mjs) ;
 *   GET /api/debug/tables/ et /api/debug/tables/<nom>/ : le contenu des tables de la base vivante, en lecture seule, toutes les tables et vues
 *     (serveur/debug-tables.mjs) ; le contenu d'une table porte son ETag (versionDuContenu : l'empreinte du JSON du corps) et répond 304 sans corps
 *     à un If-None-Match qui la contient ;
 *   GET /api/debug/base/ : { version } de la base vivante (debug-tables.mjs#versionDeLaBase), Cache-Control: no-store ;
 *   GET /api/debug/atelier/ : l'état de l'atelier du site de dev (serveur/atelier.mjs : l'extrait de son contenu, les rapports de fabrication lus en lecture seule),
 *     Cache-Control: no-store ;
 *   GET /api/debug/structure/ : l'état de l'essai d'une livraison avant son installation (serveur/essai-de-structure.mjs) et de l'essai dans l'ombre (`ombre` :
 *     serveur/essai-dans-l-ombre.mjs), Cache-Control: no-store.
 * En production, tout répond 403 : c'est la base du serveur de prod qui reste fermée (décisions du propriétaire du 2026-10-15).
 */
function traiterDebug(requete, service, action, reste, permis, params) {
  if (!service.edition) {
    const quoi = action === 'journal' ? 'Le journal du service ne se lit'
      : action === 'tables' ? 'Le contenu des tables ne se lit'
        : action === 'base' ? 'La version de la base ne se lit' : action === 'structure' ? 'L’essai de structure ne se lit' : action === 'atelier' ? 'L’atelier ne se lit' : 'Les métriques ne se lisent';
    // décision du propriétaire (2026-10-15) : en production, la base ne s'ouvre que par les pages du site
    return erreur(403, `${quoi} que sur le site de dev (page Debug).`);
  }
  const metriques = action === 'metriques' && (!reste.length || (reste.length === 1 && ['requetes', 'export'].includes(reste[0])));
  const tables = action === 'tables' && reste.length <= 1;
  const base = action === 'base' && !reste.length;
  const structure = action === 'structure' && !reste.length;
  const atelier = action === 'atelier' && !reste.length;
  if (!(action === 'journal' && !reste.length) && !metriques && !(action === 'systeme' && !reste.length) && !tables && !base && !structure && !atelier) return erreur(404, 'Adresse inconnue.');
  const refus = permis('GET');
  if (refus) return refus;
  if (atelier) {
    if (!service.atelier) return erreur(503, 'L’atelier n’est pas disponible sur ce service.');
    return json(200, service.atelier.lire(), { 'Cache-Control': 'no-store' });
  }
  if (structure) {
    if (!service.essaiDeStructure) return erreur(503, 'L’essai de structure n’est pas disponible sur ce service.');
    return json(200, service.essaiDeStructure.lire(), { 'Cache-Control': 'no-store' });
  }
  if (tables || base) {
    const { db, refus: indisponible } = baseOuRefus(service, 'La base n’est pas disponible pour le moment.');
    if (indisponible) return indisponible;
    // la relève de la page (toutes les 2 s, menu « DB » ouvert) : jamais gardée par un cache
    if (base) return json(200, { version: versionDeLaBase(db) }, { 'Cache-Control': 'no-store' });
    return repondre(ErreurTables, () => {
      if (!reste.length) return json(200, { tables: listerTables(db) });
      const page = lireTable(db, reste[0], params);
      // le texte servi tel quel (`brut`) : son empreinte est l'ETag, le service ne le refait pas ; `corps` reste pour qui appelle `traiter` (tests)
      const texte = JSON.stringify(page);
      return reponseVersionnee(requete.entetes, versionDuContenu(texte), (cache) => ({ statut: 200, corps: page, brut: texte, entetes: cache }), 'no-cache');
    });
  }
  if (action === 'journal') {
    if (!service.journalDuService) return erreur(503, 'Le journal du service n’est pas disponible.');
    const filtres = {};
    for (const nom of ['depuis', 'niveau', 'categorie', 'q', 'limite', 'min_ms']) {
      const valeurs = params.getAll(nom);
      if (valeurs.length) filtres[nom] = valeurs.length > 1 ? valeurs : valeurs[0];
    }
    return json(200, service.journalDuService.lire(filtres));
  }
  if (!service.metriques) return erreur(503, 'Les métriques ne sont pas disponibles sur ce service.');
  return repondre(ErreurMetriques, () => {
    // `bascule_2` (lecture seule) : le bloc « Activation » du menu Système (demande du propriétaire du 2026-11-21 : il quitte la page Mise à jour). GitHub n'est jamais
    // attendu (valeur en cache, relue en arrière-plan) ; serveur/bascule-2-etat.mjs
    if (action === 'systeme') {
      const bascule_2 = etatDeLaBascule2({ marqueur: Boolean(service.bascule2?.()), servir: service.atelier?.servir?.() ?? null, github: (service.interrupteursGithub ?? creerLesInterrupteursDeGithub({ github: null })).lire(),
        activation: lireLActivation(service.paquets ?? null), dossierDesPaquets: estUnDossier(service.paquets) });
      return json(200, { ...service.metriques.systeme(parametres(params, ['instance', 'periode'])), bascule_2 });
    }
    if (!reste.length) return json(200, service.metriques.lire(parametres(params, ['instance', 'periode', 'tri'])));
    if (reste[0] === 'requetes') return json(200, service.metriques.requetes(parametres(params, ['limite', 'route', 'route_exacte', 'min_ms', 'statut'])));
    const e = service.metriques.exporter(parametres(params, ['instance', 'periode', 'format']));
    // X-Export-Tronque : l'export s'est arrêté aux EXPORT_LIGNES_MAX lignes les plus récentes
    const entetes = { 'Content-Type': e.type, 'Content-Disposition': `attachment; filename="${e.nom}"`, ...(e.tronque ? { 'X-Export-Tronque': '1' } : {}) };
    return { statut: 200, corps: null, brut: e.contenu, entetes };
  });
}

/**
 * POST /api/metriques/page/ : la balise d'une page vue (navigator.sendBeacon), sur les deux instances (décision du propriétaire du 2026-10-15) ;
 * MAVERICK_METRIQUES_PAGES=0 la ferme (403). Corps JSON de BALISE.octets_max au plus, en application/json ou text/plain (ce qu'envoie sendBeacon avec
 * une chaîne), d'une page de ce site : Sec-Fetch-Site same-origin quand le navigateur le donne ; sans lui (navigateur sans Fetch Metadata), un en-tête
 * Origin d'un autre hôte que la requête est refusé (memeOrigine : un POST text/plain est une requête « simple », qu'une page tierce peut envoyer sans
 * requête préalable). Rien n'est écrit dans la base vivante : la mesure va aux agrégats de la base des métriques de CETTE instance
 * (serveur/metriques.mjs#recevoirPage). → 204 sans corps.
 */
function traiterMetriques(requete, service, action, reste, permis) {
  if (action !== 'page' || reste.length) return erreur(404, 'Adresse inconnue.');
  const refus = permis('POST');
  if (refus) return refus;
  if (!service.metriques) return erreur(503, 'Les métriques ne sont pas disponibles sur ce service.');
  if (!service.metriques.pagesOuvertes) return erreur(403, 'La mesure des pages est fermée sur ce serveur (MAVERICK_METRIQUES_PAGES=0).');
  const entetes = requete.entetes ?? {};
  const type = String(entetes['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json' && type !== 'text/plain') return erreur(415, 'Corps JSON attendu (Content-Type: application/json ou text/plain).');
  const site = String(entetes['sec-fetch-site'] ?? '').toLowerCase();
  if (site ? site !== 'same-origin' : !memeOrigine(entetes)) return erreur(403, 'Requête refusée : elle ne vient pas d’une page de ce site.');
  if (Buffer.byteLength(String(requete.corps ?? '')) > BALISE.octets_max) return erreur(413, `Mesure trop volumineuse (${BALISE.octets_max} octets au plus).`);
  const { valeur, refus: illisible } = lireCorps(requete.corps);
  if (illisible) return illisible;
  return repondre(ErreurMetriques, () => {
    service.metriques.recevoirPage(valeur, entetes);
    return { statut: 204, corps: null, entetes: {} };
  });
}

/**
 * Vrai si l'en-tête Origin est absent (un outil, un vieux navigateur sur une requête du même site) ou désigne l'hôte de la requête
 * (X-Forwarded-Host derrière le mandataire, sinon Host) ; « null » (page sans origine : fichier, cadre isolé) ou un autre hôte : faux.
 */
export function memeOrigine(entetes) {
  const origine = entetes.origin;
  if (origine === undefined || origine === '') return true;
  const hote = String(entetes['x-forwarded-host'] ?? entetes.host ?? '').split(',')[0].trim().toLowerCase();
  try {
    return Boolean(hote) && new URL(String(origine)).host.toLowerCase() === hote;
  } catch {
    return false;
  }
}

/**
 * L'état d'accès de ce visiteur, pour les pages : { protege, connecte, niveau, droit, expire_le }. `protege` : le site de dev ferme ses routes (une porte est posée) ;
 * `connecte` / `niveau` : la session Discord du cookie ; `droit` : ecriture (session Créateur ; tout est permis sans porte) | depot (clé de dépôt) | lecture (session MJ ou
 * clé de lecture) | aucun.
 */
function etatDAcces(service, acces, entetes) {
  const session = service.connexion?.session(entetes) ?? null;
  const d = acces ? acces.droit(entetes) : null;
  const expire = d?.expire_s ?? session?.exp ?? null;
  return {
    protege: Boolean(acces),
    connecte: Boolean(session),
    niveau: session?.n ?? null,
    droit: d ? d.droit : 'ecriture',
    expire_le: expire ? new Date(expire * 1000).toISOString() : null,
  };
}

/**
 * Les routes /api/acces/… (serveur/acces.mjs) : savoir où l'on en est (GET) et la vérification d'un mandataire (GET …/verifier/ : 204, 401 sans rien, 403 avec une session
 * de niveau trop bas ; sans corps utile). Toujours ouvertes (la porte ne les arrête pas). Se connecter se fait par Discord (/api/connexion/discord/), plus par un mot de passe (R310).
 */
function traiterAcces(requete, service, acces, action, reste, permis) {
  const entetes = requete.entetes ?? {};
  if (reste.length || ![undefined, 'verifier'].includes(action)) return erreur(404, 'Adresse inconnue.');
  const refus = permis('GET');
  if (refus) return refus;
  if (action === 'verifier') {
    const d = acces?.droit(entetes);
    if (!acces || d.droit !== 'aucun') return { statut: 204, corps: null, entetes: {} };
    return refusDeLAcces('lecture', d);
  }
  return json(200, etatDAcces(service, acces, entetes));
}

/** Une redirection (302) : `Location` et les cookies à poser ; jamais de corps. */
const redirection = ({ location, cookies = [] }) => ({ statut: 302, corps: null, entetes: { Location: location, ...(cookies.length ? { 'Set-Cookie': cookies } : {}), 'Cache-Control': 'no-store' } });

/**
 * Les routes /api/connexion/discord/ (le début : 302 vers Discord) et …/retour/ (le retour de Discord : une promesse, car le service parle à Discord ; serveur/discord.mjs).
 * Ouvertes sur les deux instances ; sans réglage Discord, ou sans base, ou pendant un gel des écritures : 302 vers /connexion/?erreur=indisponible, rien d'écrit.
 */
function traiterConnexion(requete, service, action, reste, permis, params) {
  if (action !== 'discord' || reste.length > 1 || (reste.length === 1 && reste[0] !== 'retour')) return erreur(404, 'Adresse inconnue.');
  const refus = permis('GET');
  if (refus) return refus;
  const entetes = requete.entetes ?? {};
  const connexion = service.connexion ?? null;
  const indisponible = () => redirection({ location: '/connexion/?erreur=indisponible' });
  if (!connexion) return indisponible();
  if (reste.length === 0) {
    const debut = connexion.commencer({ retour: params.get('retour'), entetes });
    return debut.erreur ? indisponible() : redirection(debut);
  }
  // le retour écrit la ligne de `utilisateur` : jamais pendant un gel des écritures (la base se prépare), ni sans base
  if (service.gel?.refus('POST', '/api/connexion/discord/retour/', { sansGeste: true })) return indisponible();
  const db = service.base();
  if (!db) return indisponible();
  return connexion.terminer({
    code: params.get('code'),
    etat: params.get('state'),
    erreur: params.get('error'),
    entetes,
    enregistrer: (profil) => enregistrerLaConnexion(db, profil),
    effacer: (discordId) => effacerLeCompte(db, discordId),
  }).then((r) => (r.interdit
    ? json(403, { erreur: 'Connexion refusée : les comptes bot et système n’ont pas accès au site.', acces: 'bot' }, { 'Set-Cookie': r.cookies })
    : redirection(r)));
}

/** GET /api/moi/ : le profil de la session de l'appelant (jamais l'identifiant Discord), ou « non connecté » (pas de session, compte effacé : R312) ; la session d'un non-membre, sans compte, porte en plus `non_membre: true` (R313). Ouverte. */
function traiterMoi(requete, service, permis) {
  const refus = permis('GET');
  if (refus) return refus;
  const connexion = service.connexion ?? null;
  const session = connexion?.session(requete.entetes ?? {}) ?? null;
  // une session sans compte (non-membre, `u` null, R312) ou dont le compte a été effacé depuis : « non connecté », jamais une erreur
  const db = session?.u ? service.base() : null;
  const profil = db ? lireLeProfil(db, session.u) : null;
  // le niveau est celui du cookie (celui que la porte applique) : une autre session plus récente ne change pas celle-ci
  const utilisateur = profil ? { ...profil, niveau: session.n } : null;
  // R313 (1) : la session d'un non-membre (`u` null) est connectée mais sans compte ni niveau : `non_membre: true` permet aux pages de l'en avertir. Le champ n'existe que dans ce
  // cas (les autres réponses gardent leur forme) ; aucun nom n'est mis dans le cookie : rien de lui n'est gardé (R312 (1)), pas même chez lui
  return json(200, { connexion_disponible: Boolean(connexion?.disponible()), connecte: Boolean(utilisateur), utilisateur, ...(session && session.u === null ? { non_membre: true } : {}) });
}

/**
 * POST /api/deconnexion/ : retire le cookie de session (sans révocation côté serveur : le jeton expire seul) ; avec la connexion commune, aussi celui du domaine commun,
 * ce qui déconnecte des deux sites (R315 (3)). Mêmes refus que les écritures : JSON, requête d'une page du site.
 */
function traiterDeconnexion(requete, permis, service) {
  const refus = permis('POST');
  if (refus) return refus;
  const { refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  const entetes = requete.entetes ?? {};
  const cookies = service.connexion?.cookiesDeDeconnexion?.(entetes) ?? [cookieDeSessionRetire({ securise: connexionSecurisee(entetes) })];
  return json(200, { connecte: false }, { 'Set-Cookie': cookies });
}

const sansMaintenance = { active: false };

/**
 * Les routes /api/maintenance/… : l'état de maintenance de ce serveur (lu par chaque page du site, sans la base : il répond même pendant qu'elle
 * se refait), et « Lever la maintenance » sur le site de dev.
 */
function traiterMaintenance(requete, service, action, reste, permis) {
  if (reste.length || ![undefined, 'lever'].includes(action)) return erreur(404, 'Adresse inconnue.');
  if (action === undefined) return permis('GET') ?? json(200, service.maintenance?.() ?? sansMaintenance);
  const refus = permis('POST');
  if (refus) return refus;
  if (!service.edition) return erreur(403, 'La maintenance ne se lève que depuis le site de dev.');
  const { valeur, refus: interdit } = lireEcriture(requete);
  if (interdit) return interdit;
  return repondre(ErreurNotes, () => {
    const lancement = leverMaintenance(service.dossier, { lot: valeur?.lot, instant: instant() });
    service.journal?.(`maintenance levée depuis la page (lot ${lancement.lot})`);
    service.evenement?.('maintenance', { detail: { action: 'levee', lot: lancement.lot } });
    return json(200, service.maintenance?.() ?? sansMaintenance);
  });
}

/** L'adresse publique du site (le workflow GitHub y télécharge le lot figé) : MAVERICK_ADRESSE_PUBLIQUE, sinon d'après la requête. */
function adressePublique(service, entetes) {
  if (service.adresse) return String(service.adresse).replace(/\/+$/, '');
  const hote = String(entetes['x-forwarded-host'] ?? entetes.host ?? '').split(',')[0].trim();
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(hote)) return null;
  // derrière Caddy (TLS) puis nginx, la requête arrive en http : un hôte public se joint en https
  const local = /^(localhost|127\.|\[::1\])/.test(hote);
  return `${local ? String(entetes['x-forwarded-proto'] ?? 'http').split(',')[0].trim() : 'https'}://${hote}`;
}

/**
 * POST /api/mise-a-jour/lancer/ (base source : serveur/paquet.mjs) : le paquet est fabriqué dans un fil à part,
 * la réponse est une PROMESSE. 202 { lancement, github } ; 409 { erreur, refus? } (refus avant l'envoi : `refus.raison` = `attestation` ou `citations`,
 * avec `elements`, `fiches` et `tables` [{ table, elements, fiches }] ; avec le marqueur db/bascule-2 (lot 11) aussi `code_pas_a_jour`, `code_inconnu` et `contenu` :
 * `problemes` [{ table, id, regle, message }], `total`) ; sans la base source : 409.
 */
function figerUnPaquet(requete, service, db, { valeur, versionDev, github, maintenant, t0 }) {
  const mode = valeur?.simulation === true ? 'simulation' : 'mise-a-jour';
  const note = noteEnPreparation(db, { reference: service.reference, versionDev });
  if (valeur?.version_cible !== undefined && valeur.version_cible !== note.version_cible) {
    return erreur(409, `La version en préparation est maintenant la V${note.version_cible} (la page montrait la V${valeur.version_cible}) : rechargez la page.`, { version_cible: note.version_cible });
  }
  const config = service.reference && typeof service.reference === 'object' ? service.reference : {};
  return figerPaquet(db, service.dossier, {
    mode, versionDev, versionCible: note.version_cible, instant: maintenant, confirmation: valeur?.confirmation, adresse: adressePublique(service, requete.entetes ?? {}),
    etat: github.configure ? 'envoi' : 'manuel', aLivrer: lignesALivrer(note.lignes), reference: lireReference(service.reference),
    production: { attestations: service.attestations ?? null, production: config.production ?? null, propre: config.propre ?? null },
    ...(service.limites ? { limites: service.limites } : {}), ...(service.paquetEnArrierePlan === false ? { enArrierePlan: false } : {}),
    // la fiche d'identité du paquet (toujours) ; la bascule 2 (marqueur db/bascule-2, éteinte par défaut) : garde du code installé et contrôle du contenu
    codeDuService: service.codeDuService?.() ?? null,
    ...(service.bascule2?.() ? { bascule2: true, livraisons: service.github?.etiquettesDeLivraison ? () => service.github.etiquettesDeLivraison() : null,
      ...(service.paquets ? { paquets: service.paquets } : {}), journal: service.journal ?? (() => {}) } : {}),
  }).then((lancement) => {
    const quoi = lancement.simulation ? 'simulation de mise à jour' : 'mise à jour';
    service.journal?.(`${quoi} : paquet ${lancement.lot} figé (${lancement.modifications} modification(s), V${lancement.version_cible}, ${lancement.octets} octets)`);
    service.evenement?.('mise_a_jour', {
      duree_ms: performance.now() - t0,
      detail: { etape: 'figer', lot: lancement.lot, paquet: true, mode, simulation: Boolean(lancement.simulation), modifications: lancement.modifications ?? null, version_cible: lancement.version_cible ?? null, etat: lancement.etat },
    });
    service.maintenance?.();
    if (github.configure) service.github.declencher().then(() => service.maintenance?.()).catch(() => {});
    return json(202, { lancement, github });
  }, (e) => {
    if (!(e instanceof ErreurNotes)) throw e;
    if (e.details?.refus) {
      service.journal?.(`mise à jour : paquet refusé avant l’envoi (${e.details.refus.raison})`);
      service.evenement?.('mise_a_jour', { detail: { etape: 'refus', mode, raison: e.details.refus.raison, elements: e.details.refus.elements ?? null, fiches: e.details.refus.fiches ?? null } });
    }
    return erreur(e.statut, e.message, e.details);
  });
}

/** Les routes /api/mise-a-jour/… (site de dev seulement). */
function traiterMiseAJour(requete, service, action, reste, permis) {
  if (!service.edition) return erreur(403, 'La page Mise à jour ne se prépare que sur le site de dev.');
  if (action === 'lots') {
    if (reste.length !== 1) return erreur(404, 'Adresse inconnue.');
    const refus = permis('GET');
    if (refus) return refus;
    if (!/^[0-9a-f-]{36}$/.test(reste[0])) return erreur(404, 'Lot introuvable.');
    // seul le lot du lancement actuel, toujours en jeu, est servi : un lot annulé, remplacé ou de simulation finie ne peut plus être livré
    const lot = lireLot(service.dossier, reste[0]);
    if (lot === null) return erreur(410, 'Lot introuvable, annulé ou remplacé : il ne peut plus être livré.');
    // le paquet de la base source (serveur/paquet.mjs) : un fichier SQLite, servi octet pour octet
    const entetes = Buffer.isBuffer(lot) ? { 'Content-Type': 'application/vnd.sqlite3', 'Content-Disposition': `attachment; filename="paquet-${reste[0]}.db"` } : {};
    return { statut: 200, corps: null, brut: lot, entetes };
  }
  if (reste.length || ![undefined, 'brouillon', 'majeure', 'lancer', 'liberer', 'lancement'].includes(action)) return erreur(404, 'Adresse inconnue.');
  const refus = action === undefined || action === 'lancement' ? permis('GET') : permis('POST');
  if (refus) return refus;
  const { db, refus: indisponible } = baseOuRefus(service, 'La base n’est pas disponible pour le moment.');
  if (indisponible) return indisponible;
  const versionDev = service.etat().version ?? null;
  const github = { configure: Boolean(service.github?.configure()), depot: service.depot ?? null };
  const maintenant = instant();
  if (action === undefined || action === 'lancement') {
    service.github?.suivre().catch(() => {}); // en arrière-plan : la réponse suivante aura l'état à jour
    // (un paquet de la base source : sa note reportée dans la base quand la production la publie, serveur/paquet.mjs#actualiser)
    const lancement = actualiser(db, service.dossier, { reference: lireReference(service.reference), journal: service.journal ?? (() => {}), ...(service.bascule2?.() && service.paquets ? { paquets: service.paquets } : {}) });
    // mêmes règles que le service pour la page : annulable, et place occupée (un nouveau lancement serait refusé)
    // `avancement` : la barre de progression, calculée à chaque demande ; livrée, la mise à jour est finie pour cette page (l'installation se suit sur /maintenance/)
    const regles = { liberable: estLiberable(lancement, maintenant), occupe: occupe(lancement, maintenant),
      avancement: lancement && lancement.etat !== 'termine' ? avancement({ ...lancement, depuis: lancement.lance_le }, maintenant) : null };
    if (action === 'lancement') return json(200, { lancement, ...regles, github });
    // `etat_production` : la production a-t-elle appliqué sa dernière mise à jour ? (son attestation comparée à ce qu'elle publie : serveur/attestation.mjs)
    const reference = service.reference && typeof service.reference === 'object' ? service.reference : {};
    const etat_production = etatDeLaProduction({ dossier: service.attestations ?? null, production: reference.production ?? null, propre: reference.propre ?? null });
    // `retraits_bloquants` (R292) : une race, une classe ou une magie que des fiches de la production citent et que la mise à jour retirerait (la production ne les adapte pas : elle garderait sa base)
    const retraits_bloquants = retraitsBloquantsPourLaProduction({ dossier: service.attestations ?? null, db, production: reference.production ?? null, propre: reference.propre ?? null });
    // `base_source` : le marqueur db/source — « Effectuer la mise à jour » fige alors un paquet
    const baseSource = Boolean(service.source?.());
    // `activation_production` (bascule 2, db/bascule-2 : lot 11, PR 5a) : le dernier rapport de l'activation par paquet de la production (serveur/paquets-de-la-production.mjs), absent sans le marqueur
    const bascule2 = Boolean(service.bascule2?.());
    return json(200, { ...noteEnPreparation(db, { reference: service.reference, versionDev }), lancement, ...regles, github, confirmation: CONFIRMATION, etat_production, retraits_bloquants,
      base_source: baseSource, ...(bascule2 ? { activation_production: lireLActivation(service.paquets ?? null) } : {}) });
  }
  const interdit = refusEcriture(requete.entetes ?? {});
  if (interdit) return interdit;
  const { valeur, refus: illisible } = lireCorps(requete.corps);
  if (illisible) return illisible;
  try {
    if (action === 'brouillon') return json(200, { brouillon: enregistrerBrouillon(db, valeur ?? {}, { instant: maintenant }) });
    if (action === 'majeure') {
      // la case « Version majeure » : rien n'est déclenché, seule la note en préparation change de version cible (rendue entière pour la page)
      const brouillon = enregistrerMajeure(db, valeur ?? {});
      service.journal?.(`mise à jour : prochaine version ${brouillon.majeure ? 'majeure' : 'mineure'}`);
      return json(200, noteEnPreparation(db, { reference: service.reference, versionDev }));
    }
    if (action === 'liberer') {
      // `lot` : le lancement que la page affiche (un onglet périmé n'annule pas le suivant) ; le run éventuel est annulé sur GitHub
      const lancement = libererLot(db, service.dossier, { instant: maintenant, lot: valeur?.lot, annulerRun: service.github?.annulerRun ?? null });
      service.evenement?.('mise_a_jour', { detail: { etape: 'liberer', lot: lancement?.lot ?? null, etat: lancement?.etat ?? null } });
      service.maintenance?.(); // annulé : l'annonce de maintenance est retirée tout de suite (les deux serveurs rouvrent)
      return json(200, { lancement, liberable: estLiberable(lancement, maintenant), occupe: occupe(lancement, maintenant) });
    }
    const t0 = performance.now();
    if (!service.source?.()) return erreur(409, 'La mise à jour ne se lance qu’avec la base source (marqueur db/source).');
    return figerUnPaquet(requete, service, db, { valeur, versionDev, github, maintenant, t0 });
  } catch (e) {
    if (e instanceof ErreurNotes) return erreur(e.statut, e.message, e.details);
    throw e;
  }
}
