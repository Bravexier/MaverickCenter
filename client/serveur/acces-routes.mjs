// Classement des routes du service pour l'accès au site de dev (docs/serveur.md, « Accès au site de dev » ; R275, R310). Sans état et sans dépendance :
// api.mjs le consulte, le test `serveur-acces-routes` le compare à la liste des routes d'en-tête d'api.mjs (une route nouvelle non classée échoue).
//
// Le site de dev est FERMÉ (R310 (3)) : plus rien sans une session Discord de niveau MJ au moins, ou une clé. Quatre classes, du moins au plus fermé :
//   ouverte      sans rien, même sur le site de dev : la connexion elle-même (page de connexion, routes /api/connexion/…, /api/moi/, /api/acces/…) et ce qu'un
//                service extérieur doit joindre sans connexion : le lot figé de la mise à jour (le workflow GitHub le télécharge), l'état du service
//                (`/api/etat/` : les contrôles de santé de l'activation et de la bascule le lisent dans le conteneur, sans la liste des fiches adaptées) et la relève de
//                la maintenance ;
//   lecture      une session MJ au moins, OU la clé de lecture (en-tête X-Maverick-Cle ou X-Maverick-Key) : tout le reste de la lecture (prétirés, ce que les
//                pages lisent pour montrer la base vivante, le journal des modifications,
//                l'API /api/v1/ en lecture, les lots de changements déposés) ;
//   copie        une SESSION MJ au moins, jamais une clé : « Copier le prétiré » (R320, R360) ; elle écrit une fiche au compte de la session, rien du contenu ;
//   sa_fiche     une SESSION de niveau Joueur, MJ ou Créateur, jamais une clé : modifier SA fiche de joueur, régler son « Visible par » et la liste des joueurs à qui elle
//                est montrée (R430, qui amende R310 (3) et R322 (4) pour ces seules routes, R432). La porte ne juge pas à qui est la fiche : le service exige le propriétaire
//                (R351 : 403, ou 404 d'une fiche non vue) et refuse toujours un prétiré à un non-Créateur (R355) et une fiche détachée à tous (R313 (2)). La création, la copie
//                et la suppression d'une fiche ne bougent pas (R430) ; « ranger au compte » (prétiré, fiche détachée : R431) reste `ecriture` ;
//   proposition  les routes de DÉPÔT : déposer un lot de changements, refaire son essai, « tout recalculer ». Tant que les clés ne posent pas de clé de dépôt
//                (état sûr, R275 (4)), la porte est la clé de lecture OU une session Créateur, et un dépôt n'écrit que dans `lot_de_changements` (la proposition
//                et son essai à blanc, sur une copie) : rien du contenu ne change avant le clic (« appliquer », classé `ecriture`). Une fois la clé de dépôt posée
//                (R291, qui remplace R275 (4)), la porte demande la clé de dépôt OU une session Créateur : la clé de lecture, que détient aussi la CI, ne dépose
//                plus, et le lot déposé est appliqué aussitôt (serveur/acces.mjs#controler, api.mjs#traiterLots) ;
//   pretire      CRÉER un prétiré (`POST /api/personnages/`, R400, qui amende R355) : une session Créateur OU la clé de dépôt, quand elle est posée (jamais la clé de lecture) ;
//                ni la modification ni la suppression (classe `ecriture`) ; `?nature=joueur` passe la porte avec la clé mais le service le refuse (aucune session) ;
//   ecriture     une session Créateur seule : la page Debug et ses tables (R356), toute écriture (édition, prétirés, /api/v1/, appliquer, refuser ou annuler un lot de changements, ou une seule de
//                ses lignes), « Effectuer la mise à jour », la simulation, lever la maintenance.
// Une route absente de cette table (inconnue) se classe `ecriture` : fermée par défaut.
//
// Sur la production, il n'y a aucune porte (R307 : rien de plus qu'avant) : la table ne sert que le site de dev. Les routes de connexion y existent, ouvertes.
//
// Aucune route ouverte ne montre une fiche de joueur, un compte ou un groupe : l'état masque la liste des fiches adaptées (`retraits`) quand l'appelant n'a pas
// la lecture (api.mjs), et `/api/moi/` ne rend que le profil de la session de l'appelant.

export const CLASSES = Object.freeze(['ouverte', 'lecture', 'copie', 'sa_fiche', 'proposition', 'pretire', 'ecriture']);

const LECTURE = ['GET'];
const ECRITURE_V1 = ['POST', 'PUT', 'PATCH', 'DELETE'];

/** [méthodes, chemin sans « / » finale, classe] */
const TABLE = [
  // service et pages : l'état sert aux contrôles de santé de l'activation et de la bascule (lu dans le conteneur, sans cookie) et reste masqué sans la lecture ;
  // la relève de la maintenance, que chaque page demande ; le reste de la lecture demande une session MJ ou une clé
  [LECTURE, /^\/api\/etat$/, 'ouverte'],
  [LECTURE, /^\/api\/maintenance$/, 'ouverte'],
  [['POST'], /^\/api\/maintenance\/lever$/, 'ecriture'],
  [LECTURE, /^\/api\/tipeee$/, 'lecture'],
  [['POST'], /^\/api\/classeur$/, 'lecture'],
  [['POST'], /^\/api\/metriques\/page$/, 'lecture'],
  // prétirés et fiches de joueur : « Importer » et la page /personnages/ se lisent avec la lecture (MJ au moins ; le service montre à chacun ce que
  // v_personnage_visible lui ouvre, R318) ; les créer, les modifier et les supprimer demande un Créateur
  [LECTURE, /^\/api\/personnages$/, 'lecture'],
  [LECTURE, /^\/api\/personnages\/[^/]+$/, 'lecture'],
  [LECTURE, /^\/api\/personnages\/[^/]+\/portrait$/, 'lecture'],
  // les images de la biographie (R479) : lues comme le portrait ; déposées par le propriétaire comme sa fiche (R430)
  [LECTURE, /^\/api\/personnages\/[^/]+\/biographie(\/[^/]+)?$/, 'lecture'],
  [['PUT'], /^\/api\/personnages\/[^/]+\/biographie$/, 'sa_fiche'],
  [['POST'], /^\/api\/personnages$/, 'pretire'], // R400 ; aussi `?nature=joueur` (R322 : la chaîne de requête est retirée avant le classement) : le service exige alors une session, au site de dev le Créateur seul
  [['PUT'], /^\/api\/personnages\/[^/]+$/, 'sa_fiche'], // R430 : le propriétaire modifie sa fiche au site de dev (le service garde R351, R355, R313 (2)) ; un prétiré reste au Créateur
  [['DELETE'], /^\/api\/personnages\/[^/]+$/, 'ecriture'], // R430 ne touche pas la suppression
  // R318 : ranger une fiche à un compte (un prétiré, R318 ; une fiche détachée, R431 : écriture, un Créateur à la porte et au service) ;
  // le « Visible par » (R430 : `sa_fiche`, le service exige le propriétaire, R351) ; la liste des comptes du menu de transfert (la lecture à la porte ; le service exige une session Créateur)
  [['PUT'], /^\/api\/personnages\/[^/]+\/proprietaire$/, 'ecriture'],
  [['PUT'], /^\/api\/personnages\/[^/]+\/visibilite$/, 'sa_fiche'],
  // R432 : les joueurs à qui le propriétaire montre sa fiche, et ceux qu'il peut choisir (les membres de ses groupes) ; le service exige le propriétaire
  [['GET', 'PUT'], /^\/api\/personnages\/[^/]+\/partage$/, 'sa_fiche'],
  [LECTURE, /^\/api\/utilisateurs$/, 'lecture'],
  // la galerie des images, avec les fiches : se lit avec la lecture (le service montre à chacun ce qu'il peut voir, R451) ; son déposant ou le joueur en
  // change le tag (R448, comme sa fiche) ; la suppression reste à un Créateur (le service l'exige)
  [LECTURE, /^\/api\/galerie$/, 'lecture'],
  [LECTURE, /^\/api\/galerie\/[^/]+\/(image|vignette)$/, 'lecture'],
  // poser une image de la galerie au bestiaire (R457) : la liste des monstres se lit, l'ajout écrit du contenu (un Créateur, jamais une clé)
  [LECTURE, /^\/api\/galerie\/monstres$/, 'lecture'],
  [['POST'], /^\/api\/galerie\/[^/]+\/bestiaire$/, 'ecriture'],
  [['PUT'], /^\/api\/galerie\/[^/]+$/, 'sa_fiche'],
  [['DELETE'], /^\/api\/galerie\/[^/]+$/, 'ecriture'],
  // ajouter une image, ou dire qui a fait une image du site sans tag : la classe `pretire` (un Créateur, ou la clé de dépôt : R400, R456)
  [['POST'], /^\/api\/galerie$/, 'pretire'],
  // les règles de la page /fiche/ lues dans la base vivante (serveur/regles-de-la-fiche.mjs, R367) : la lecture, comme les fiches que la page ouvre
  [LECTURE, /^\/api\/fiche\/regles$/, 'lecture'],
  // R320, R310 (3) et R360 : « Copier le prétiré » est faite par un Joueur, un MJ ou un Créateur en production (sans porte : le service exige la session et son niveau, jamais une clé) ;
  // sur le site de dev, dès le MJ, jamais par une clé : la classe `copie` (écrire ou supprimer un prétiré reste au Créateur, R355)
  [['POST'], /^\/api\/personnages\/[^/]+\/copie$/, 'copie'],
  // édition : ce que les pages lisent au chargement pour montrer la base vivante (surcouche), puis les écritures
  [LECTURE, /^\/api\/edition\/(en-attente|listes|pages|mots-cles|chronologie|plan|page-de-l-adresse)$/, 'lecture'],
  [['POST'], /^\/api\/edition\/(lignes|race|classe|bestiaire|portrait|evenement)$/, 'lecture'],
  // l'extrait du contenu pour les sessions de Claude (serveur/extrait.mjs) : règles, notes et historique ; les tables des fiches, comptes, groupes et du journal y sont vides
  [LECTURE, /^\/api\/edition\/extrait(\/meta)?$/, 'lecture'],
  [['POST'], /^\/api\/edition$/, 'ecriture'],
  // « le bouton » de l'atelier du site de dev : l'extrait refait tout de suite (serveur/atelier.mjs) ; ce n'est pas un dépôt de contenu : un Créateur seul
  [['POST'], /^\/api\/edition\/atelier$/, 'ecriture'],
  // les lots de changements (serveur/edition-lots.mjs) : se lisent avec la lecture ; un Créateur dépose (classe `proposition` : la clé de lecture tant que la clé
  // de dépôt n'est pas posée, puis la clé de dépôt, R291) ; appliquer, refuser et annuler, qui décident, demandent un Créateur, comme l'aperçu et le clic
  // d'une annulation ligne par ligne (R291)
  [LECTURE, /^\/api\/edition\/lots(\/[0-9a-f-]{36}(\/annulation)?)?$/, 'lecture'],
  [['POST'], /^\/api\/edition\/lots$/, 'proposition'],
  [['POST'], /^\/api\/edition\/lots\/[0-9a-f-]{36}\/essai$/, 'proposition'],
  [['POST'], /^\/api\/edition\/lots\/recalcul$/, 'proposition'], // « tout recalculer » : dépose un lot de nature « code » (aucune écriture du contenu)
  [['POST'], /^\/api\/edition\/lots\/ancrage$/, 'proposition'], // « préparer l'ancrage » (R309) : dépose ses lots, appliqués seulement avec la clé de dépôt ou une session Créateur (R291)
  [LECTURE, /^\/api\/edition\/lots\/ancrage$/, 'lecture'], // son état (en cours, dernier résultat)
  [['POST'], /^\/api\/edition\/lots\/[0-9a-f-]{36}\/(appliquer|refuser|annuler)$/, 'ecriture'],
  [LECTURE, /^\/api\/edition\/lots\/[0-9a-f-]{36}\/lignes\/[0-9]+\/annulation$/, 'ecriture'], // l'aperçu d'une seule ligne : une copie de la base, comme un clic
  [['POST'], /^\/api\/edition\/lots\/[0-9a-f-]{36}\/lignes\/[0-9]+\/annuler$/, 'ecriture'],
  // page « Mise à jour » : le lot figé que le workflow GitHub télécharge (adresse à uuid aléatoire, ni fiche ni compte) reste ouvert ; la note en préparation et
  // l'état du lancement se lisent avec la lecture (la page /mise-a-jour/ est elle-même fermée)
  [LECTURE, /^\/api\/mise-a-jour\/lots\/[0-9a-f-]{36}$/, 'ouverte'],
  [LECTURE, /^\/api\/mise-a-jour(\/lancement)?$/, 'lecture'],
  [['POST'], /^\/api\/mise-a-jour\/(brouillon|majeure|lancer|liberer)$/, 'ecriture'],
  // page Debug : le contenu de toutes les tables, fiches, comptes et groupes compris. R356 : une session Créateur seule (classe `ecriture`, que ni la clé de
  // lecture ni la clé de dépôt n'ouvrent) ; en production la route répond 403, la page n'existe pas
  [LECTURE, /^\/api\/debug\/(journal|systeme|base|structure|atelier|metriques|metriques\/(requetes|export)|tables|tables\/[^/]+)$/, 'ecriture'],
  // page Paramètres (paramètres communs aux deux sites, serveur/parametres.mjs) : un Créateur, en lecture comme en écriture
  [['GET', 'POST'], /^\/api\/parametres$/, 'ecriture'],
  // API REST
  [LECTURE, /^\/api\/v1(\/.*)?$/, 'lecture'],
  [ECRITURE_V1, /^\/api\/v1(\/.*)?$/, 'ecriture'],
  // l'accès lui-même : savoir où l'on en est, la vérification d'un mandataire (forward_auth de Caddy), la connexion par Discord (R310), le profil de la session, la déconnexion
  [LECTURE, /^\/api\/acces$/, 'ouverte'],
  [LECTURE, /^\/api\/acces\/verifier$/, 'ouverte'],
  [LECTURE, /^\/api\/moi$/, 'ouverte'],
  [LECTURE, /^\/api\/connexion\/discord$/, 'ouverte'],
  [LECTURE, /^\/api\/connexion\/discord\/retour$/, 'ouverte'],
  [['POST'], /^\/api\/deconnexion$/, 'ouverte'],
];

/** Le chemin d'une adresse du service : sans chaîne de requête, sans « / » finale (« /api/etat/ » et « /api/etat » sont la même route). */
export function cheminSansFin(adresse) {
  const texte = String(adresse ?? '');
  const fin = texte.search(/[?#]/);
  const chemin = fin >= 0 ? texte.slice(0, fin) : texte;
  return chemin.length > 1 && chemin.endsWith('/') ? chemin.slice(0, -1) : chemin;
}

/** La classe d'une route : { classe, connue }. `connue` est faux pour une route que la table ne nomme pas (elle se classe `ecriture`). */
export function classer(methode, adresse) {
  const m = String(methode ?? '').toUpperCase();
  const chemin = cheminSansFin(adresse);
  for (const [methodes, motif, classe] of TABLE) {
    if (methodes.includes(m) && motif.test(chemin)) return { classe, connue: true };
  }
  return { classe: 'ecriture', connue: false };
}

/** Toutes les lignes de la table (méthodes, motif, classe) : pour les tests. */
export const ROUTES_CLASSEES = Object.freeze(TABLE.map(([methodes, motif, classe]) => Object.freeze({ methodes, motif, classe })));
