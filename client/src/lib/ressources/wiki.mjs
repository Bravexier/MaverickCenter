// Ressources de l'API REST du module « wiki » (format : lib/ressources.mjs) : la couche générique des pages (section 1 de data/schema.sql : rubriques,
// pages, alias, mots-clés, sources, liens page → entité), le registre des familles d'import (section 0), les traces de l'import (section 10 : notes de
// cellule, écarts entre sources, corrections), les liens entre pages (section 11, calculés au build) et, en lecture, les notes de version et
// l'historique des modifications du site (section 15).
//
// La table `page` est partagée par trois ressources, selon ce que le service sait écrire (lib/edition-modele.mjs#texteDePageModifiable,
// serveur/edition.mjs#PAGE) : les pages du guide et celles du Codex (titre et texte modifiables, TABLES.page), puis toutes les autres, produits de leurs
// tables, en lecture seule. La frontière est le type (R369) : toute page `lore` est une page du Codex, la description des relations
// entre les peuples comprise (tirée du classeur « Les races », elle se modifie comme les autres) ; plus la provenance `source_ref`.
//
// Les écritures sont celles que le site de dev sait déjà faire, rien de plus : le titre et le texte des pages du guide et du Codex (TABLES.page), le texte
// d'une annonce (TABLES.annonce : l'encart « Notre prochaine rencontre IRL » sur l'accueil), le vocabulaire des mots-clés (TABLES.mot_cle,
// ENTITES.mot_cle : serveur/edition-chronologie.mjs, MOT_CLE) et leur fusion (l'opération du lot `fusionner_mots_cles`, ni TABLES ni ENTITES : l'action
// « fusion » d'un mot-clé). Aucune opération ne pose ni ne retire un mot-clé sur une page, ni ne
// change ses alias ou ses sources : ces tables sont en lecture seule ici.

export const RESSOURCES = [
  {
    cle: 'pages-du-guide',
    nom: 'Page du guide',
    noms: 'Pages du guide',
    description:
      'Les pages de la rubrique « guide », rangées par le plan du site (lib/livres.mjs) : « Découvrir » (/decouvrir/…, une page par entrée du menu), ' +
      'les quatre onglets des Règles (Fiche de personnage, Mécaniques générales, Les combats, Exploration ; décisions R184 et R185), chacun en menu ' +
      'latéral, dont le plan est la ressource onglets-des-regles, et le Guide du MJ (/mj/…) ; pages écrites pour le site et pages de référence (Google ' +
      'Docs « Règle du jeu/Guide pour MJ » et « Créer sa fiche de personnage », et quatre pages tirées des classeurs : la liste des altérations d’état, la ' +
      'météo, les effets des modes hyper et super) ; le titre et le texte (Markdown) ' +
      'se modifient par le service : ni HTML brut ni lien non sûr ajouté, blocs <!-- guide:… --> connus seulement, ancre figée d’un intertitre (« {#ancre} ») ni ' +
      'retirée, ni renommée, ni doublée (400), un titre qui est déjà le nom d’une autre page refusé (409), l’ancien titre devient un alias ; l’identifiant <type>/<slug> ne change jamais, l’adresse suit le titre (décision R316 : le service la recalcule au renommage, l’ancienne redirige) ; le résumé (une ' +
      'ligne) se modifie aussi. Une page des Règles (les quatre onglets) se crée — titre, onglet et résumé obligatoires, texte « À compléter. », ' +
      'adresse tirée du titre (recalculée au renommage), en fin du menu de l’onglet ou à la place d’une entrée « bientôt » (`bientot`) — et se supprime avec son ' +
      'entrée de menu, sauf une page protégée (409 avec ses raisons : clé étrangère, famille tirée d’un classeur, ouverture d’onglet, page nommée ' +
      'par le plan du site ou lue par le code, bloc tiré de la base) ou citée par une autre (409 avec les citations) ; une page de Découvrir ou du ' +
      'Guide du MJ ne se supprime pas (400).',
    table: 'page',
    condition: { type: ['guide'] },
    ecriture: { creer: 'page_des_regles', supprimer: 'page_des_regles' },
    libelle: 'titre',
    liste: ['id', 'titre', 'resume', 'origine', 'statut', 'source_ref'],
    recherche: ['titre', 'resume'],
    tri: 'titre_cle',
  },
  {
    cle: 'pages-du-codex',
    nom: 'Page du Codex',
    noms: 'Pages du Codex',
    description:
      'Les pages du Codex (rubrique « lore » tirée du Google Doc « CODEX Maverick », copie du propriétaire) : une par divinité, temple ou guilde, nation ' +
      'ou région, objet légendaire, plus les sommaires (lore/codex, lore/les-divinites…) ; texte copié du document, jamais réécrit à l’import, sauf les ' +
      'corrections du registre (décision R21 « Eaunoire ») ; le titre et le texte se modifient comme ceux du guide (mêmes refus, l’ancien titre en ' +
      'alias) ; le résumé (première phrase) ne se modifie pas ; ni création ni suppression ; la description des relations entre les peuples (lore, ' +
      'tirée du classeur « Les races ») s’y modifie aussi (R369) : la frontière est le type `lore`, plus la provenance.',
    table: 'page',
    condition: { type: ['lore'] },
    libelle: 'titre',
    liste: ['id', 'titre', 'resume', 'statut'],
    recherche: ['titre', 'resume'],
    tri: 'titre_cle',
  },
  {
    cle: 'pages',
    nom: 'Page du wiki',
    noms: 'Pages du wiki',
    description:
      'Les autres pages du wiki (races, classes, dons de classe, magies, bestiaire, ressources, métiers, ' +
      'pages d’exemple hors du guide — celle du guide est dans pages-du-guide, modifiable comme les autres), à l’adresse /<type>/<slug>/ (celle de l’identifiant tant que la page n’est pas renommée, R316 ; un métier : ' +
      'sa ligne de /metiers/) : leur texte ne se modifie pas par le service ; le corps et le ' +
      'résumé des pages typées sont produits depuis leurs tables (lib/corps-*.mjs) et refaits quand l’entité change ; une page se crée ou se supprime ' +
      'avec son entité (métier, race, classe, don…), par la ressource de cette entité : en lecture seule ici.',
    table: 'page',
    condition: { type: { sauf: ['guide', 'lore'] } },
    libelle: 'titre',
    liste: ['id', 'type', 'titre', 'resume', 'origine', 'statut'],
    recherche: ['titre', 'resume'],
    tri: 'titre_cle',
    lectureSeule: true,
  },
  {
    cle: 'annonces',
    nom: 'Annonce',
    noms: 'Annonces',
    description:
      'Les annonces que le site place (migration 0068, demande du propriétaire du 2026-10-18) : aujourd’hui l’encart « Notre prochaine rencontre IRL » ' +
      'sur l’accueil (/, ancre #prochaine-rencontre, ligne « prochaine-rencontre-irl »), dont le titre et le texte d’attente sont fixes ; le texte (Markdown, ' +
      'balises du glossaire comprises) se modifie par le service comme celui d’une page du guide : ni HTML brut ni lien non sûr ajouté ; vidé, NULL ' +
      '(« Aucune rencontre annoncée pour le moment. » s’affiche) ; ni création ni suppression.',
    table: 'annonce',
    libelle: 'id',
    liste: ['id', 'texte'],
    recherche: ['id', 'texte'],
    tri: 'id',
  },
  {
    cle: 'onglets-des-regles',
    nom: 'Onglet des Règles',
    noms: 'Onglets des Règles',
    description:
      'Le plan de la rubrique Règles (migration 0091, décisions R184 et R185) : les onglets qui suivent Découvrir et L’univers (« Fiche de ' +
      'personnage », « Mécaniques générales », « Les combats », « Exploration »), dans l’ordre de `ordre` (à égalité, l’identifiant), chacun avec son ' +
      'titre et la page montrée à son adresse (`ouverture_page_id`, une page de son menu, pas forcément la première) ; son menu latéral en ' +
      'sous-ressource ; liste fermée (aucun onglet ne se crée ni ne se retire) : seul le titre se modifie (PATCH, décision R319 (5) ; l’ordre des ' +
      'onglets, leur page d’ouverture et leur adresse sont fixes) ; l’action `ordre` donne l’ordre de son menu d’un bloc.',
    table: 'regles_onglet',
    libelle: 'titre',
    liste: ['id', 'titre', 'ordre', 'ouverture_page_id'],
    recherche: ['titre'],
    tri: 'ordre',
    enfants: [
      {
        cle: 'entrees',
        nom: 'Entrée du menu d’un onglet des Règles',
        noms: 'Entrées du menu d’un onglet des Règles',
        table: 'regles_onglet_entree',
        parent: { onglet_id: 'id' },
        tri: 'rang',
        description:
          'Le menu latéral de l’onglet, dans l’ordre de `rang` (à égalité, l’identifiant) : une page du guide (`page_id`, identifiant « page:<id de ' +
          'la page> », son libellé est le titre de la page ; une page n’est que dans un onglet), un lien vers une autre adresse du site (`libelle` ' +
          'et `adresse`, « lien:… » : « Artisanat », regles/artisanat/) ou une entrée grisée « bientôt » (`libelle` seul, « bientot:… », aucune ' +
          'aujourd’hui) ; une page retirée emporte son entrée, sauf la page d’ouverture d’un onglet, refusée ; en lecture seule ici (décision du ' +
          'leader-technique : le site de dev change l’onglet d’une page par sa page, l’ordre par l’action `ordre` de l’onglet, une entrée naît et ' +
          'part avec sa page des Règles, pages-du-guide).',
        lectureSeule: true,
      },
    ],
    actions: [
      {
        cle: 'ordre',
        nom: 'Ordonner le menu de l’onglet',
        description:
          'L’ordre du menu latéral de l’onglet, d’un bloc : `ids`, tous les identifiants de ses entrées (pages, liens, entrées « bientôt ») dans le ' +
          'nouvel ordre ; 409 si la liste n’est pas exactement celle du menu (une entrée ajoutée, retirée ou passée dans un autre onglet entre-temps) ; ' +
          'les rangs qu’occupait le menu sont redonnés dans ce nouvel ordre, seules les entrées qui changent de place sont écrites.',
        op: 'ordonner',
      },
    ],
  },
  {
    cle: 'alias-des-pages',
    nom: 'Alias d’une page',
    noms: 'Alias des pages',
    description:
      'Les autres noms d’une page utilisables dans un [[lien]] (frontmatter `aliases`), dans l’ordre de la page : `texte` garde l’écriture, `cle` ' +
      '(normalize du texte) sert à retrouver la page (vue cle_page) ; quand le titre d’une page du guide ou du Codex change, le service ajoute l’ancien ' +
      'titre en alias ; en lecture seule.',
    table: 'alias',
    libelle: 'texte',
    liste: ['page_id', 'ordre', 'texte', 'cle'],
    recherche: ['texte', 'cle'],
    tri: 'page_id',
  },
  {
    cle: 'mots-cles',
    nom: 'Mot-clé',
    noms: 'Mots-clés',
    description:
      'Le glossaire des mots-clés (migrations 0043, 0056 et 0113 à 0115, demandes du propriétaire) : un identifiant entier (`id`, attribué à la ' +
      'création, figé, jamais réutilisé), un libellé (pas unique : des homonymes), une clé (`cle`, en lecture seule : le slug du libellé, suivi pour un ' +
      'homonyme des slugs de ses catégories qui ne sont pas communes à tous ses homonymes ; recalculée à chaque renommage, changement de catégorie, ' +
      'homonyme qui apparaît ou disparaît et catégorie renommée, décision R232), une définition (`description`, NULL tant qu’il n’est pas décrit), ses ' +
      'catégories (sous-ressource `categories`) et ses synonymes (sous-ressource `synonymes`, décision R233 : l’ancienne abréviation en est un). Les ' +
      'textes le citent par une balise (« {{cle}} », « {{cle|texte}} », « {{cle:}} » ; la ref saisie peut être la clé, le libellé quand un seul ' +
      'mot-clé le porte, ou un synonyme, quelle que soit la casse : « {{am}} » s’enregistre « {{armure-magique|am}} », la casse tapée gardée ; un ' +
      'libellé que portent plusieurs homonymes est ambigu, refusé en 400 : il faut écrire la clé ; une balise qui ne cite aucun mot-clé, refusée en ' +
      '400 ; le mode complet refusé dans un texte de case) ; listés sur /recherche/ (?mot-cle=<clé>). Quand la clé change, chaque balise qui la cite ' +
      'est réécrite et la clé quittée mène encore au mot-clé (sous-ressource `anciennes-cles`). Refusés (409, `champ`) : un homonyme sans catégorie ' +
      'qui le distingue de chacun des autres (`categories`), une clé déjà prise (`libelle`), un libellé qui s’écrit comme le synonyme d’un autre ' +
      'mot-clé (`libelle`). La création (POST) accepte `categories` (identifiants) et `synonymes` (écritures). ' +
      'La fusion (action « fusion », opération `fusionner_mots_cles`) verse ses pages dans l’autre mot-clé (une page ' +
      'qui avait les deux perd seulement l’ancien) et y recible ses balises, puis le retire du vocabulaire ; un mot-clé créé n’a pas de page ; il ne se ' +
      'supprime que si rien ne le mentionne (décision R196) : une page qui le porte ou une balise qui le cite, pages d’exemple comprises, refusent la ' +
      'suppression (409, `mentions` : la liste des endroits, page, ou table et ligne ; `refus_du_forcage` : null si la suppression forcée passerait, ' +
      'sinon sa raison), aucun texte n’est réécrit ; DELETE `?forcer=1` (ou le corps `{ "forcer": true }`) la force (décision R223) : dans le même lot, ' +
      'chaque balise qui le cite devient son texte affiché (le libellé, ou le texte écrit de « {{cle|texte}} ») en texte simple et chaque étiquette de page est retirée ; le forçage reste refusé (409, avant ' +
      'toute écriture) pour un mot-clé verrouillé, qui étiquette un sort, cité par la définition d’un mot-clé verrouillé (`mots_cles_verrouilles`), ' +
      'dont le lien mène sans ancre à une page de la base (une ancre, une route sans page ou une rubrique sont épargnées, R223 (7)), ou mentionné là où le site ne sait pas remplacer la balise ' +
      '(`mentions_bloquantes`). Le verrou (`verrou`, migration 0110, ' +
      'décisions R218 et R219 ; en lecture seule : aucune route ne l’écrit, un POST ou un PATCH qui le porte est refusé en 400) : un mot-clé verrouillé ' +
      '(1 : ceux qui mènent à une page, ceux des monnaies et ceux dont le site se sert pour ranger ses pages ou reconnaître un sort) ne se modifie ' +
      'pas (409, quel que soit le champ, synonymes compris), ne se supprime pas, même sans mention (409), et ne se fusionne pas dans un autre (409) ; il se pose encore ' +
      'sur une page, se cite par une balise, reçoit la fusion d’un autre mot-clé, et ses catégories se posent et se retirent (R232 (11)) ; sa clé suit ' +
      'son libellé et ses catégories ; un mot-clé créé n’est pas verrouillé (0), même avec un lien. `monnaie_id` (lecture seule) : la monnaie dont c’est ' +
      'le mot-clé. ' +
      'Un mot-clé non verrouillé se modifie entièrement (décision R195 : le site reconnaît ceux dont il se sert à leur id, jamais à leur écriture). ' +
      'Un mot-clé qui étiquette un sort (sous-ressource `mots-cles` des sorts, migrations 0067 et 0079) ne ' +
      'se supprime ni ne se fusionne (409). Un lien (`url`, migration 0098 : les liens des textes devenus des balises) : une adresse interne, relative ' +
      'à la racine du site et sans le préfixe de déploiement (« /races/elfe/ », « /metiers/#metier-mineur »), dont le chemin mène à une page du site, ' +
      'une rubrique ou une route fixe (400 sinon ; l’ancre et la requête ne sont pas vérifiées) ; une balise du mot-clé mène à cette adresse, et un ' +
      'lien `[[…]]` ou `[texte](/…)` saisi dans un texte devient la balise du seul mot-clé qui mène à sa page (400 s’il n’y en a aucun ou plusieurs). ' +
      'Une couleur (`couleur`) : « #rrggbb » (minuscules) ou « <famille>:<id> » d’une couleur de la palette du site (« classe:melee », 400 sinon). ' +
      'Une icône (`icone`, migration 0116, décision R235) : NULL, ou « <famille>:<id> » d’une icône de la liste du site (les trois ' +
      'monnaies : « monnaie:rf », « monnaie:ro », « monnaie:pp », puis les types de dégâts « degats:taille » et les magies « magie:feu »… ; la liste `icones` de GET /api/edition/listes/ ; 400 sinon, `champ: icone`). ' +
      'Les trois se modifient pour tout mot-clé non verrouillé ; vidés, NULL. Une fusion garde le lien, la couleur et l’icône de la cible, et lui donne ' +
      'ceux de la source qu’elle n’a pas, sauf à une cible verrouillée, qui garde les siens ; elle lui transmet aussi les synonymes de la source (sauf ' +
      'ceux que R233 (4) refuse) et sa clé, qui mène désormais à la cible (R233 (11)) ; une source qui a des synonymes ne se fusionne pas dans une ' +
      'cible verrouillée (409, `champ: synonymes`). ' +
      'Depuis la migration 0136 (docs/chantier-retrait-des-colonnes.md), `libelle`, `url`, `description`, `couleur` et `icone` ne sont plus des ' +
      'colonnes de la table `mot_cle` : ils se lisent sur l’élément du mot-clé (le titre, l’adresse, la définition, la couleur et l’icône de sa page ; ' +
      'sinon le nom, la place dans la page de sa magie, la définition, la couleur et l’icône de son sort ; sinon son repère), et la ressource les rend ' +
      'sous les mêmes noms, filtrables, cherchables et triables. Ils ne s’écrivent ici que pour un mot-clé à repère que rien ne relie à un élément : un ' +
      'mot-clé relié à une page, un sort, un type de sort, une magie, un type de dégâts ou une monnaie est refusé (409). Un lot de changements écrit la ' +
      'définition, la couleur et l’icône d’un mot-clé de page ou de sort sur sa page ou son sort (R309 (14) et (17)) ; son nom et son adresse, qui se ' +
      'lisent sur elle ou lui, y sont refusés aussi (409).',
    table: 'mot_cle',
    // les champs lus sur l'élément du mot-clé (migration 0136 : serveur/ressources.mjs#structureServie, lib/mots-cles-db.mjs#lireUnMotCle) et les tables
    // où le service les écrit (serveur/edition-mots-cles.mjs#ecrireSurLElement : le repère, la définition, la couleur et l'icône d'une page ou d'un sort)
    champsDeLElement: { champs: ['libelle', 'url', 'description', 'couleur', 'icone'], ecritSur: ['repere', 'page', 'sort'] },
    libelle: 'libelle',
    enfants: [
      {
        cle: 'pages',
        nom: 'Page du mot-clé',
        noms: 'Pages du mot-clé',
        table: 'page_tag',
        parent: { tag_id: 'id' },
        tri: 'page_id',
        description:
          'Les pages qui portent le mot-clé, avec son rang dans leur liste `tags:` (un mot-clé supprimé laisse un trou : l’ordre des autres ne change ' +
          'pas) ; aucune opération du site ne pose ni ne retire un mot-clé sur une page : en lecture seule.',
      },
      {
        cle: 'categories',
        nom: 'Catégorie du mot-clé',
        noms: 'Catégories du mot-clé',
        table: 'mot_cle_categorie',
        parent: { mot_cle_id: 'id' },
        tri: 'categorie_id',
        description:
          'Le type que porte le mot-clé (décisions R232 et R309 (13) : un seul ; depuis la migration 0137 c’est sa colonne `categorie_id`, et cette liste n’a ' +
          'qu’une ligne) ; poser une catégorie (POST, `categorie_id`) change le type, retirer la seule (DELETE) est refusé (409), par l’opération ' +
          '`categories_mot_cle` du site de dev, permise sur un mot-clé verrouillé (R232 (11)) ; la clé est recalculée et les textes qui la citent réécrits.',
        operations: { POST: 'categories_mot_cle', DELETE: 'categories_mot_cle' },
      },
      {
        cle: 'synonymes',
        nom: 'Synonyme du mot-clé',
        noms: 'Synonymes du mot-clé',
        table: 'mot_cle_synonyme',
        parent: { mot_cle_id: 'id' },
        tri: 'ordre',
        description:
          'Les synonymes du mot-clé, dans l’ordre (ceux de son élément depuis la migration 0137 ; décision R233 : ils servent à la saisie d’une balise, à la recherche et à l’affichage ; l’ancienne ' +
          'abréviation en est un) ; un synonyme s’ajoute à la fin (POST, `libelle`) ou se retire (DELETE) par l’opération `synonymes_mot_cle`, refusée ' +
          'sur un mot-clé verrouillé (409, R233 (6)) ; un synonyme mal écrit (400) ou qui s’écrit comme le libellé, un synonyme ou la clé d’un autre ' +
          'mot-clé, ou comme son propre libellé, est refusé (409 ou 400, `champ: synonymes`).',
        operations: { POST: 'synonymes_mot_cle', DELETE: 'synonymes_mot_cle' },
      },
      {
        cle: 'anciennes-cles',
        nom: 'Ancienne clé du mot-clé',
        noms: 'Anciennes clés du mot-clé',
        table: 'mot_cle_ancienne_cle',
        parent: { mot_cle_id: 'id' },
        tri: 'cle',
        lectureSeule: true,
        description:
          'Les clés que le mot-clé a quittées (un renommage, une catégorie changée, son ancien identifiant texte d’avant la migration 0113) : une ' +
          'ancienne balise ou une ancienne adresse /recherche/?mot-cle=<clé> mène encore à lui ; tenues par le service : en lecture seule.',
      },
    ],
    liste: ['id', 'libelle', 'cle', 'description', 'url', 'couleur', 'icone', 'verrou', 'monnaie_id'],
    recherche: ['libelle', 'cle', 'description', 'url'],
    tri: 'cle',
    ecriture: { creer: 'mot_cle', supprimer: 'mot_cle' },
    actions: [
      {
        cle: 'fusion',
        nom: 'Fusionner dans un autre mot-clé',
        description:
          'Le mot-clé rejoint `dans` (l’identifiant entier d’un autre mot-clé) : ses pages passent à `dans` (une page qui avait les deux perd seulement ' +
          'l’ancien), puis il quitte le vocabulaire ; le mot-clé fusionné ne peut pas être verrouillé (décisions R218, R219 : 409), `dans` le peut ' +
          '(il garde alors son lien et sa couleur) ; ni l’un ni l’autre ne peut étiqueter un sort (409).',
        op: 'fusionner_mots_cles',
      },
    ],
  },
  {
    cle: 'categories-de-mots-cles',
    nom: 'Catégorie de mots-clés',
    noms: 'Catégories de mots-clés',
    description:
      'Les catégories possibles des mots-clés (migration 0113, décision R232 (5)) : un identifiant entier (attribué à la création, figé, jamais ' +
      'réutilisé) et un libellé unique (deux catégories ne s’écrivent jamais de la même façon : 409) ; elles s’ajoutent, se renomment (la clé des ' +
      'mots-clés homonymes qui la portent est recalculée, et leurs balises réécrites) et se suppriment si elles sont vides (409 sinon, `mots_cles` : ceux ' +
      'qui la portent).',
    table: 'categorie_mot_cle',
    libelle: 'libelle',
    liste: ['id', 'libelle', 'libelle_cle'],
    recherche: ['libelle'],
    tri: 'id',
    ecriture: { creer: 'categorie_mot_cle', supprimer: 'categorie_mot_cle' },
  },
  {
    cle: 'sources',
    nom: 'Source',
    noms: 'Sources',
    description:
      'Les sources citées par les pages (une entrée exacte de `sources:`) : une URL ou un libellé (« Google Sheet « Invocation », onglet « Appel aux ' +
      'golems » ») ; le fichier Google cité est le `classeur` de la source (`classeur_id`, ressource `classeurs`), ses onglets sont l’enfant `onglets` ; ce ne sont ' +
      'que des extraits mécaniques du texte, jamais une interprétation, et l’appariement libellé ↔ URL n’est pas déduit ; identifiant tiré du texte ' +
      '(google-doc:, google-sheet:, url:, ref:) ; une source qu’aucune page ne cite plus est retirée ; en lecture seule.',
    table: 'source',
    libelle: 'texte',
    enfants: [
      {
        cle: 'pages',
        nom: 'Page qui cite la source',
        noms: 'Pages qui citent la source',
        table: 'page_source',
        parent: { source_id: 'id' },
        tri: 'page_id',
        description:
          'Les pages qui citent la source, avec son rang dans leur liste `sources:` (le rang 0 est la provenance de la page : `source_ref` et famille ' +
          'd’import) ; en lecture seule.',
      },
      {
        cle: 'onglets',
        nom: 'Onglet cité par la source',
        noms: 'Onglets cités par la source',
        table: 'source_onglet',
        parent: { source_id: 'id' },
        tri: 'ordre',
        description: 'Les onglets que la source cite (« onglet(s) « … » »), dans l’ordre du texte ; en lecture seule.',
      },
    ],
    liste: ['id', 'nature', 'texte', 'classeur_id'],
    recherche: ['texte'],
    tri: 'texte',
  },
  {
    cle: 'classeurs',
    nom: 'Fichier Google cité',
    noms: 'Fichiers Google cités',
    description:
      'Les documents et classeurs Google que citent les sources (migration 0184) : le genre (`doc` ou `sheet`) et, au choix, l’identifiant Google (source par ' +
      'adresse) ou le titre (source par libellé) : l’appariement titre ↔ identifiant n’est pas déduit ; les sources qui le citent portent son `id` en `classeur_id` ; en ' +
      'lecture seule.',
    table: 'classeur',
    libelle: 'titre',
    liste: ['id', 'genre', 'google_id', 'titre'],
    recherche: ['titre', 'google_id'],
    tri: 'titre',
  },
  {
    cle: 'entites-des-pages',
    nom: 'Entité d’une page',
    noms: 'Entités des pages',
    description:
      'Le lien d’une page à une entité typée, lu par la vue v_page_entite (migration 0157 : l’identifiant partagé, la clé étrangère vers l’élément parent, ' +
      'la page constante d’une table ou la colonne page_id de la table, sans la provenance) : principale = 1 quand la page est cette entité (même ' +
      'identifiant), 0 quand elle la contient (sous-entité « <page>#<sorte>:<slug> ») ; contrôlé par db:check ; il suit l’entité et ne se modifie jamais ' +
      'seul : en lecture seule.',
    table: 'v_page_entite',
    libelle: 'entite_id',
    liste: ['entite_table', 'entite_id', 'page_id', 'principale'],
    recherche: ['entite_id', 'page_id'],
    tri: 'page_id',
  },
  {
    cle: 'types-de-page',
    nom: 'Rubrique du wiki',
    noms: 'Rubriques du wiki',
    description:
      'Les rubriques (types) du wiki, miroir de client/src/lib/types.mjs contrôlé par db:check : la clé est le dossier de la page (races, classes, ' +
      'capacites, magies, bestiaire, ressources, metiers, guide, lore, cartes), avec son libellé, son singulier, le salon Discord source et sa phrase ' +
      'd’accueil, dans l’ordre d’affichage ; en ajouter une est un changement de code (routes, menu, migration) : en lecture seule.',
    table: 'type_page',
    libelle: 'libelle',
    liste: ['id', 'libelle', 'singulier', 'salon_discord', 'ordre'],
    recherche: ['libelle', 'singulier'],
    tri: 'ordre',
  },
  {
    cle: 'familles',
    nom: 'Famille d’import',
    noms: 'Familles d’import',
    description:
      'Le registre des importeurs : toute ligne importée porte `origine` = l’identifiant d’une famille (« supprime et réimporte cette famille ») ; ' +
      'le script qui l’écrit (vide pour une saisie directe : docs, exemple), les classeurs ou documents d’origine, et le rang de livraison des ' +
      'importeurs (pas un ordre de dépendance) ; en lecture seule.',
    table: 'famille',
    libelle: 'libelle',
    liste: ['id', 'libelle', 'importeur', 'ordre'],
    recherche: ['libelle', 'id'],
    tri: 'ordre',
  },
  {
    cle: 'ecarts-de-sources',
    nom: 'Écart entre sources',
    noms: 'Écarts entre sources',
    description:
      'Les écarts constatés entre deux sources, ou les anomalies d’une source (coquille, prix incohérent, forme non reconnue…), calculés par ' +
      'l’importeur, jamais saisis : aucune correction n’est appliquée, la valeur retenue (source_a) reste dans l’entité, l’autre (source_b) est ici avec ' +
      'sa source ; identifiant = entite_table:entite_id:champ:nature:source_a[:source_b] ; en lecture seule.',
    table: 'ecart_source',
    libelle: 'detail',
    liste: ['id', 'entite_table', 'entite_id', 'champ', 'nature', 'source_a', 'source_b'],
    recherche: ['detail', 'entite_id'],
    tri: 'id',
  },
  {
    cle: 'corrections',
    nom: 'Correction de coquille',
    noms: 'Corrections de coquilles',
    description:
      'Les corrections de coquilles et de fautes appliquées aux classeurs avant leur import : trace miroir du registre versionné ' +
      'tools/sheets/corrections.json (la source), remplie par l’importeur de la famille qui lit le classeur, jamais saisie à la main ; le texte exact de ' +
      'la source (avant), le texte retenu (après), la nature et la raison ; une correction n’est jamais une règle (chiffres, dés et signes identiques) ; ' +
      'en lecture seule.',
    table: 'correction',
    libelle: 'avant',
    liste: ['dump', 'classeur', 'onglet', 'cellule', 'champ', 'avant', 'apres', 'nature'],
    recherche: ['avant', 'apres'],
    tri: 'source_ref',
  },
  {
    cle: 'notes-de-version',
    nom: 'Note de version',
    noms: 'Notes de version',
    description:
      'Ce que chaque version livrée (dev → master) a changé dans les règles (page /mise-a-jour/) : la version X.Y, sa date, la version de production ' +
      'd’où part la liste, le champ libre des admins et la livraison figée qui l’a produite (`lot`, calculé d’après `livraison_id`), avec la liste calculée en détail ; écrites par le processus ' +
      '« Effectuer la mise à jour », jamais par l’API : en lecture seule.',
    table: 'note_version',
    libelle: 'version',
    enfants: [
      {
        cle: 'lignes',
        nom: 'Ligne de la note de version',
        noms: 'Lignes de la note de version',
        table: 'note_version_ligne',
        parent: { version: 'version' },
        tri: 'rang',
        description:
          'La liste calculée de la note, dans l’ordre d’affichage : une modification d’un champ d’une entité entre la production et la nouvelle ' +
          'version (domaine, groupe et entité qui la nomment, champ, avant, après), sa couleur d’après les critères du propriétaire (décision R29) et la ' +
          'ligne de la base d’où elle vient ; en lecture seule.',
      },
      {
        cle: 'parties',
        nom: 'Morceau d’une ligne de la note de version',
        noms: 'Morceaux des lignes de la note de version',
        table: 'note_version_ligne_partie',
        parent: { version: 'version' },
        tri: 'rang',
        description:
          'Le détail d’une ligne de la note quand sa case se lit en morceaux (une valeur et son niveau magique, migration 0156) : la ligne (`rang`), ' +
          'le rang du morceau dans la ligne (`n`), ce qu’il est (valeur ou niveau magique), avant, après et sa couleur ; en lecture seule.',
      },
    ],
    liste: ['version', 'publiee_le', 'depuis', 'lot', 'exemple'],
    recherche: ['version', 'texte'],
    tri: '-publiee_le',
  },
  {
    cle: 'historique',
    nom: 'Lot de modifications livré',
    noms: 'Historique des modifications',
    description:
      'Le journal du site de dev une fois livré, un lot par ligne : son résumé, son instant, sa nature (saisie, source, décision, migration, code), le numéro de la ' +
      'décision qui l’a tranché et la version qui l’a livré (vide : pas encore livré) ; ses lignes de table touchées sont dans `modifications` ; les tests qui ' +
      'vérifient l’import s’en servent pour ne plus contrôler ce que le site a modifié ; écrit par la mise à jour, jamais par l’API : en lecture seule.',
    table: 'historique_lot',
    libelle: 'resume',
    enfants: [
      {
        cle: 'modifications',
        nom: 'Modification d’un lot livré',
        noms: 'Modifications d’un lot livré',
        table: 'historique_modification',
        parent: { lot_id: 'lot_id' },
        tri: 'rang',
        description:
          'Une ligne de table touchée par le lot, dans l’ordre du lot (`rang`) : la table, la clé de la ligne, l’opération (inserer, modifier, supprimer) et les ' +
          'valeurs avant et après (JSON) ; en lecture seule.',
      },
    ],
    liste: ['lot_id', 'fait_le', 'nature', 'version', 'resume'],
    recherche: ['resume', 'lot_id'],
    tri: '-fait_le',
  },
];

const FICHES = 'servie par /api/personnages/ (serveur/fiches.mjs ; une fiche de joueur selon son propriétaire et sa visibilité, R318) et /api/utilisateurs/ (les comptes, à un Créateur), jamais par /api/v1/ : section 13, ' +
  'vit dans la base vivante du service (db/), vide dans l’extrait, dans TABLES_INTERDITES du journal';
const GALERIE = 'servie par /api/galerie/ (serveur/galerie.mjs), jamais par /api/v1/ : section 13, vit dans la base vivante du service (db/), vide dans l’extrait, dans TABLES_INTERDITES du journal';
const JOURNAL = 'journal de l’édition du site de dev (section 14), servi par /api/edition/ : vide dans l’extrait, dans TABLES_INTERDITES du journal';

/**
 * Les tables d'enfants que le schéma n'a plus (migration 0137) mais que l'API sert encore, sous la même forme : le type d'un mot-clé est sa colonne
 * `categorie_id`, ses synonymes sont ceux de son élément (table `synonyme`, vue v_mot_cle_synonyme). Le service les relit de là (serveur/ressources.mjs) ; le
 * test du registre ne les cherche donc pas dans le schéma.
 */
export const TABLES_LOGIQUES = Object.freeze(['mot_cle_categorie', 'mot_cle_synonyme']);

/** Tables de ce module qui ne sont pas des éléments de l'API, avec la raison. */
export const HORS_RESSOURCE = {
  repere: 'Repère d’un mot-clé sans page ni sort (migrations 0135 et 0136, docs/chantier-retrait-des-colonnes.md) : son nom, son adresse, sa définition, sa couleur et son icône. La ressource `mots-cles` les rend et les écrit sous les noms `libelle`, `url`, `description`, `couleur` et `icone` ; pas un élément de l’API.',
  synonyme: 'Synonymes des mots-clés (migration 0137, docs/chantier-type-et-synonymes.md) : chacun est tenu par l’élément de son mot-clé (une page, un sort ou un repère). La ressource `mots-cles` les rend et les écrit par son enfant `synonymes` (même forme qu’avant la migration) ; pas un élément de l’API.',
  page_table: 'Page constante d’une table (migration 0157) : pour les 32 tables dont toutes les lignes sont sur la même page (armure, arme, peuple…), la page, dite une fois ; la ressource `entites-des-pages` rend le résultat par ligne (vue v_page_entite) ; mapping de structure, jamais écrit par le contenu ; pas un élément de l’API.',
  page_ancienne_adresse: 'Registre technique des renvois : l’adresse quittée d’une page renommée (décision R316, migration 0133), écrite par le service au renommage, qui sert à la page 404 ; pas un élément de l’API.',
  utilisateur: `Compte utilisateur (identifiant Discord, nom affiché, niveau : observateur, joueur, mj ou créateur, R310), écrit à chaque connexion par Discord ; le niveau dit aussi qui voit quelle fiche (R318) : ${FICHES}.`,
  utilisateur_role: `Rôles cumulables d’un compte (mj, editeur, admin) : table laissée vide, rien ne l’écrit ni ne la lit depuis R318 (la visibilité des fiches suit \`utilisateur.niveau\`) : ${FICHES}.`,
  personnage: `Fiche de personnage (prétiré ou fiche de joueur, ses choix seulement) : ${FICHES}.`,
  personnage_partage: `Partage d’une fiche de joueur avec des utilisateurs désignés (hors du JSON d’une fiche) : ${FICHES}.`,
  personnage_classe: `Classes d’une fiche (partie de la fiche) : ${FICHES}.`,
  personnage_specialisation_magie: `Spécialisation magique choisie par magie d’une fiche, une par magie ; aucune ligne = choix en attente, celle d’un mono-magie ou d’un Potentiel Illimité est sans effet (partie de la fiche, R236) : ${FICHES}.`,
  personnage_caracteristique: `Caractéristiques de base et croix d’une fiche (partie de la fiche, R19) : ${FICHES}.`,
  personnage_competence: `Points de compétences d’une fiche, le naturel (partie de la fiche ; l’acquis se calcule, R104) : ${FICHES}.`,
  personnage_entrainement: `Lignes de l’entraînement d’une fiche, une compétence et ses points ou un texte libre (partie de la fiche, R104) : ${FICHES}.`,
  personnage_acquis_choix: `Choix d’acquis des dons d’une fiche, « X ou Y », « à répartir au choix » ou la compétence de l’arme choisie (partie de la fiche, R104, R119, R152) : ${FICHES}.`,
  personnage_resistance_choix: `Résistance au choix d’une fiche : d’une ligne du tableau de la race, « Au choix parmi les autres » du Drakos orange (R124), ou à une magie au choix ou tirée d’un don, Ocultomancien « Résilience » (R137 ; plus l’Anansi d’Arcane, R339) et « Adaptation », une vulnérabilité de la magie innée (R505) (partie de la fiche) : ${FICHES}.`,
  personnage_don_choix: `Famille d’armes ou endroit du corps choisi pour un don d’une fiche (R507, R510) (partie de la fiche) : ${FICHES}.`,
  personnage_metier_bonus: `Choix d’un rang de bonus de métier à plusieurs compétences (partie de la fiche) : ${FICHES}.`,
  personnage_capacite: `Dons à choix d’une fiche (partie de la fiche) : ${FICHES}.`,
  personnage_don_obtenu: `Dons obtenus d’une fiche : l’entrée du tableau du Mage Bleu qu’obtient chaque don « Variable », une entrée une seule fois (partie de la fiche, R181) : ${FICHES}.`,
  personnage_sort: `Sorts d’une fiche et leurs NM (partie de la fiche, R24, R26) : ${FICHES}.`,
  personnage_livre_sort: `Livres de sort lus d’une fiche, un par sort, sur un sort de la liste ou non ; son NM n’est utilisé que si le sort est choisi (partie de la fiche, R26, R169) : ${FICHES}.`,
  personnage_maitrise_choix: `Choix de maîtrise d’armes d’une fiche, une famille par point à choisir de chaque source ; les points et les dés se calculent (partie de la fiche, R148 à R153) : ${FICHES}.`,
  personnage_arme: `Armes d’une fiche (partie de la fiche) : ${FICHES}.`,
  personnage_armure_partie: `Solidité du moment des parties de l’armure d’une fiche (partie de la fiche ; décision R95) : ${FICHES}.`,
  personnage_bouclier_materiau: `Matériaux du bouclier d’une fiche et leur nombre d’unités, une ligne par matériau (partie de la fiche, R481) : ${FICHES}.`,
  personnage_accessoire: `Accessoires d’une fiche et leurs choix (partie de la fiche, R54, R97) : ${FICHES}.`,
  personnage_objet: `Objets du sac (inventaire) et de la ceinture (trois emplacements) d’une fiche, un lieu par ligne (partie de la fiche, R60, R89) : ${FICHES}.`,
  personnage_sort_prepare: `Le sort préparé d’une fiche, un seul (partie de la fiche, R115, R172, R182) : ${FICHES}.`,
  personnage_dieu: `Dieux choisis d’une fiche, dans l’ordre choisi ; une réponse seule (« Pas de Dieu choisi », « Agnostique »…) ne se mêle à aucun autre (partie de la fiche, R478) : ${FICHES}.`,
  personnage_biographie_image: `Images de la biographie d’une fiche, hors de son JSON, déposées une par une (partie de la fiche, R479) : ${FICHES}.`,
  personnage_portrait: `Le portrait d’une fiche : l’image et son cadrage, une ligne par fiche qui a une image (partie de la fiche) : ${FICHES}.`,
  personnage_action_usage: `Compteurs entamés des actions d’une fiche (usages restants ; une action absente est au maximum ; partie de la fiche, R173) : ${FICHES}.`,
  groupe: `Groupe de jeu (one-shot, campagne) : ${FICHES} ; dépend des comptes, aucun code ne le remplit encore.`,
  groupe_membre: `Membres d’un groupe de jeu et la fiche que chacun y inscrit : ${FICHES}.`,
  personnage_choisi: `Personnage qu’un compte a choisi pour lancer les dés depuis le robot Discord, propre à chaque site : ${FICHES}.`,
  galerie_image: `Image de la galerie : son auteur, qui l’a mise en ligne, floutage, retrait et suppression (R445) : ${GALERIE}.`,
  galerie_lien: `Liens du tag d’une image de la galerie, dans l’ordre d’affichage : ${GALERIE}.`,
  galerie_fichier: `L’image et la vignette d’une illustration de la galerie : ${GALERIE}.`,
  modification_lot: `Un enregistrement fait depuis une page du site de dev (lot atomique) : ${JOURNAL}.`,
  modification: `Une ligne de table touchée par un lot, avec ses valeurs avant et après et son état (en attente, intégrée, conflit) : ${JOURNAL}.`,
  lot_de_changements: `Une proposition de lot de changements déposée par une session, essayée à blanc, appliquée ou refusée d'un clic du propriétaire (R274, R275, migration 0128) : ${JOURNAL}.`,
  numero_donne: `Le plus haut numéro jamais donné à une clé entière par un lot de changements, jamais diminué (un numéro n'est pas redonné, même après une restauration ; migration 0128) : ${JOURNAL}.`,
  note_version_brouillon:
    'Note de version en préparation (champ libre des admins et case « Version majeure » sur /mise-a-jour/, une seule ligne, section 14) : servie et écrite par /api/mise-a-jour/ ' +
    '(serveur/notes-de-version.mjs), dans TABLES_INTERDITES du journal.',
  migration_recue: 'Les migrations que cette base a reçues, une ligne par migration (numéro, fichier, empreinte, instant, reconstruction ou sur place ; ' +
    'lot 7 du chantier de la base de dev, migration 0129) : propre à chaque base, vide dans l’extrait, jamais servie, dans TABLES_INTERDITES du journal.',
};
