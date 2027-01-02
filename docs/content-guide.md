# Écrire des pages du wiki

Une page = un fichier Markdown `client/src/content/wiki/<catégorie>/<slug>.md`.

> **Ces fichiers ne sont plus dans git** : ils sont fabriqués depuis la base (`data/rows`) par `npm run db:export-pages`, lancé automatiquement avant `dev`, `build` et `test`.
> Pour modifier une page : éditer son `.md` fabriqué, puis `npm run db:sync-pages -- --lot <lot.json> --titre <titre>` (dans `client/`) : il écrit un lot de changements de nature `source` à proposer au site de dev, jamais `data/rows` (skill `modifier-une-page-wiki`). Pour créer ou supprimer une page à la main, c'est possible
> pour les familles `docs` (provenance « Google Doc … ») et `exemple` (`status: example`) ; pour les autres (magies, classes, races…), l'importeur de la famille crée ses pages.
> `npm run autolink -- --lot <lot.json> --titre <titre>` écrit un lot de changements de nature `source` (`--write` est retiré, lot 12) : voir « Maillage automatique » ci-dessous.
Les catégories sont définies dans `client/src/lib/types.mjs` (`races`, `classes`, `magies`, `bestiaire`, `ressources`,
`metiers`, `guide`, `lore`, `cartes`) ; chacune correspond à un salon Discord.

```markdown
---
title: Elfe sylvestre          # obligatoire
aliases: [Elfes des bois]       # autres noms, utilisables dans [[ ]]
tags: [peuple, forêt]           # mots-clés (vocabulaire mot_cle) : /recherche/?mot-cle=<clé>
summary: Une phrase de résumé.  # affichée dans les listes et la recherche
sources: [Discord #lien-pour-races, https://docs.google.com/document/d/…]
status: draft                   # example | draft | verified
---

Texte en Markdown. Un [[Mage]] ou une [[Magie du feu|magie ardente]] sont des liens vers d'autres pages.
```

## Champs structurés (races et magies)

L'import des classeurs pose, en plus des champs ci-dessus, des listes **structurées** que le site exploite pour relier les pages
(`client/src/lib/magie-relations.mjs`) ; un champ absent veut dire « la source ne donne pas de liste », une liste vide « Aucune » :

| Page | Champ | Contenu |
| --- | --- | --- |
| race | `magies_innees: ["Sang", "Eau"]` | magies innées possibles, noms courts, ordre du classeur (onglet « Accessibilité Magie »), sauf exception (voir plus bas) |
| magie | `nom_court: "Espace/Temps"` | nom de la magie dans ces listes (comparé sans casse ni accents) |
| magie | `resiste_a`, `vulnerable_a`, `incompatible_avec` | « Résistance magique », « Vulnérabilité magique », « Magie non compatible » du bloc « Données » (une phrase libre n'est jamais transformée en liste : la clé est omise) |

Le site en tire : le bloc « Magies innées disponibles » d'une race, « Disponibilité par race » d'une magie, le tableau des magies innées en bas de
`/races/`, celui des relations entre magies sous la carte de `/magies/`, et le rangement des races. (Les résistances, vulnérabilités et incompatibilités affichées sur une page de magie viennent de la base,
voir « Pages de magie » plus bas.)
`test/races-magies-content.test.mjs` vérifie ces champs sur le contenu réel (noms existants, concordance avec le texte de la page, effectifs).

**Priorité entre les sources d'une race** : l'onglet de la race dans le classeur « Les races » (histoire, présentation, avantages et
inconvénients, don de base, ethnies, mode Hyper) prime sur la « Fiche personnage Maverick Auto V15.2.2 » quand les deux divergent
(la fiche est en retard par endroits : don de base, mode Hyper, statistiques du Drakos, magies innées du Nain…). **Décision R13** : l'onglet est la source,
la fiche n'en est qu'un dérivé fait à la main ; la page de race (rendue depuis la base, voir « Pages de race » plus bas) n'affiche plus que l'onglet. Ce qui suit
décrit le Markdown que l'importeur `tools/sheets/races.py` écrit encore (le corps de la page, qui ne sert plus qu'à la recherche et aux `[[liens]]`) : il liste,
dans « Écarts avec la fiche de personnage V15.2.2 », ce que la fiche dit de différent.
Les écarts listés couvrent les valeurs de départ, le don de base, le mode Hyper, les magies innées, les ethnies, et aussi les écarts de texte libre :
une restriction de caractéristique (l'onglet du Majin dit « La Volonté a un maximum de 3 », la colonne « Restrictions Volonté » de la fiche dit « > 2.0 »),
« Accès à toutes les classes / à toutes les magies » ou « Une seule magie autorisé » contre le nombre de 1 des matrices de la fiche (la matrice reste affichée
telle quelle, sans interprétation ; le propriétaire du projet a précisé que ces phrases de l'onglet sont des erreurs de copier-coller, la plupart des races
pures ayant bien toutes les magies mais avec des ratés possibles : la matrice de la fiche est retenue et la page le dit), et les phrases du « Divers » de la fiche que l'onglet ne dit pas. Les sections « Classes accessibles » et « Magies accessibles »
viennent des matrices de la fiche et le disent en introduction. Les notes de cellule de l'onglet (Médusain : « Jet de vigueur pour esquiver l'altération
d'état » sur ses trois dons) sont conservées sous la cellule ; elles n'existent dans le dump que si le masque de champs du connecteur contient `note`
(`docs/sources.md`).

**Exception du Nain** : la matrice « Accessibilité Magie » de la fiche lui donne les 15 magies, mais l'onglet « Nain » du classeur « Les races » limite
sa magie innée à Potentiel Illimité, Arcane, Feu, Terre et Foudre (« Inconvénient(s) : … en inné uniquement »). Cette limitation est une décision du
propriétaire du projet (l'onglet de la race prime sur la fiche), fondée sur la lecture directe de l'onglet « Nain » (le classeur « Les races » est trop lourd
pour l'export .xlsx : le connecteur Google Sheets le lit onglet par onglet, voir `docs/sources.md`, et la page cite cet onglet dans `sources`) : elle est écrite
en clair dans `tools/sheets/races.py` (`RACE_DETAIL_OVERRIDES`), signalée dans le rapport du script, vérifiée par `--verifier` et mentionnée sur la page. Le Nain reste une
race pure (pas de classe raciale). Si le classeur de la fiche est corrigé, retirer l'exception : le script refuse une exception devenue redondante.

**Races pures et hybrides** : une race est hybride quand elle a sa propre classe raciale (une classe « Hybride Animal » qui porte son nom,
`lib/race-kinds.mjs`) ; à l'import, ces 13 races ont exactement 3 magies innées (un constat, pas une règle : décision R30). S'y ajoute le Drassah'thac, race hybride sans classe raciale
et aux 14 magies innées (décision R14, `HYBRIDES_SANS_CLASSE_RACIALE`). Les 13 races pures en ont 13 ou plus, sauf le Nain (5 magies innées d'après son onglet,
voir l'exception ci-dessus).

**Liste des races** (`/races/`, `components/race/RacesPastilles.astro`, CSS `styles/race/liste.css` en `?raw`) : une **pastille par race**, sur le modèle de la
carte des magies et de la page des classes (demande du propriétaire), en deux groupes côte à côte, races pures à gauche et hybrides à droite, l'un sous l'autre
sur un écran étroit. Chaque groupe a sa couleur, celle du bandeau des pages de race (`RACE_COLORS` dans `lib/race-kinds.mjs`, source unique) ; repère visuel
sans valeur de règle. La liste, `RacePage.astro` et la fiche posent la classe de la nature (`couleur-race-pure`, `couleur-race-hybride` : famille `race` de
la palette, émise par la page), jamais un style (« Couleurs du site : la palette en classes »). L'ordre est celui de la liste des races, une donnée de la base
(`race.rang_liste`, migration `0092`, d'abord l'ancien ordre du propriétaire ; réponse du propriétaire « /races/ suit, le reste figé ») : la liste, le menu latéral
des races et le tableau des magies innées le suivent (`lib/races.ts#ordreDeLaListeDesRaces`, passé à `lib/race-kinds.mjs#groupRaces`, qui garde les groupes par
nature), et il se réordonne sur le site de dev, chaque race dans son groupe (glisser-déposer du menu latéral, `docs/serveur.md`, « Plan des Règles et liste des
races ») ; une race sans rang (créée sur le site de dev) vient après les autres de son groupe, par nom. La fiche et `/magies/` gardent l'ordre figé du code
(`ORDRE_DES_RACES`), et l'ordre de l'onglet « Race » de la fiche (`race.ordre`) est un autre ordre encore. Une pastille ne porte que le nom de la race ; son accroche est en infobulle (`Infobulles.astro`,
`title` sans JavaScript) ; ni magies innées ni classe raciale : le tableau du bas de page donne les magies innées, la page de la race sa classe raciale.

**Tableaux des magies** (demande du propriétaire, qui remplacent l'ancienne page `/wiki/races-et-magies/`, supprimée) : en bas de `/races/`, les magies innées
de chaque race (`components/magie/TableauMagiesInnees.astro`, lignes rangées comme les deux listes, sans ligne de séparation entre pures et hybrides) ; sous la carte de `/magies/`, les relations entre
magies (`TableauRelationsMagies.astro`), sans ligne ni colonne pour le Potentiel Illimité (demande du propriétaire : il « ne sert pas vraiment » ici ; sa page garde
ses relations). Les magies y sont dans l'ordre du classeur (`magie.ordre`, `ordreDesMagies` de `lib/magies.ts`) et dans leur couleur
(la classe de la magie, `.couleur-magie-<id>` : « Couleurs du site : la palette en classes ») : colonnes teintées et une pastille de la couleur par magie innée, lignes teintées pour les relations. En-têtes verticaux et largeur fixe
(`styles/magie/tableaux.css`, inséré en `?raw`) : les deux tableaux tiennent sans barre de défilement horizontale, du téléphone (360 px) à la largeur du site.


## Tableaux : un gabarit commun à tout le site

Demande du propriétaire (2026-10-17) : « De manière générale il faudrait uniformiser tous les tableaux sous le même template commun ». Tous les
tableaux de règles suivent le même gabarit, écrit à un seul endroit (`styles/global/tableaux.css`, chargé sur toutes les pages) :

- **le cadre** (`.tableau`) : fond, bordure, coins arrondis ; un **titre** facultatif (`.tableau__titre` : le `<summary>` d'un tableau repliable, avec
  son chevron, ou un titre `<hN>`), le nom (`.tableau__nom`, en lien vers une page s'il le faut) et le compte à droite (`.tableau__compte`) ; une
  **note** sous le titre (`.tableau__note`) ; la **zone qui défile** en largeur (`.tableau__defile`, ou le cadre lui-même : `.tableau--defile`) ;
- **la table** (`.table-donnees`) : en-têtes en petites capitales sur un fond teinté, un filet entre deux lignes, cases alignées en haut à gauche ;
  deux densités (`.table-donnees--serree` : tableaux où l'on choisit une ligne — matériaux, formes, améliorations, étapes des accessoires — et
  bestiaire ; `.table-donnees--aeree` : les armes, « l'affichage est trop serré ») ; une **ligne colorée** (`tr.ligne-couleur`, `--ligne-fond`, `--ligne-texte`) est dans la couleur de sa source (potions, bâtons
  magiques, matériaux des armes) comme les tuiles des caractéristiques de la fiche de personnage (demande du propriétaire, 2026-10-29 : « Je ne veux plus de ligne entièrement colorées de la couleur de la magie. Je péfèrerai une bordure ou un fond plus transparent de la même manière sont soint faites les tuiles de caractéristiques et de compétences dans la fiche de personnage ») : le fond du thème teinté à 12 % de la
  couleur (20 % au survol), un filet de la couleur mêlée à celle des filets (60 %) dessus et dessous, un liseré de la couleur pleine à gauche, bordé
  d'un trait tiré de `--ligne-texte`, et le texte du thème, lisible sur les deux teintes dans les deux thèmes (`test/tableaux.test.mjs`) ; la couleur
  pleine ne sert plus qu'aux liserés et aux pastilles, et aucune ligne de tableau n'est plus posée sur elle (même test) ; les armes élémentaires
  et les lignes des accessoires suivent la même recette dans leur feuille ; ces deux variables viennent d'une classe de la palette du site (les
  potions et les bâtons de la ceinture, les matériaux des armes par `couleur-materiau-<id>` : « Couleurs du site : la palette en classes »
  ci-dessous) ;
- **plusieurs tableaux** : `.tableaux` (l'un sous l'autre) ou `.tableaux--cote-a-cote` (autant par rangée que la largeur en tient : la largeur
  minimale d'un tableau, `--tableau-largeur`, 26rem par défaut, en fixe le nombre ; 30rem pour les potions de la ceinture, deux ou trois dans la page
  de 120rem) ; un tableau dans un groupe de tableaux a un nom plus petit que celui du groupe ;
- **la teinte** : l'accent du site, sauf celle que la page pose sur son conteneur (`--tab`, `--tab-soft`, `--tab-line`) : la couleur de la magie, de
  la race, de la partie du guide…

Le composant `components/Tableau.astro` écrit ce HTML (cadre, titre, compte, note, zone qui défile, `<table>` ; slots `titre`, `outils`, `avant`,
`apres`) ; son `bloc` pose aussi les classes de la page (`armes-famille`, `armes-famille__compte`…), auxquelles s'accrochent les scripts, les tests et
la feuille de la page, qui ne garde que ce qui lui est propre (largeurs de colonnes, couleurs, lignes sélectionnables) ; `attributsNom` et
`attributsNote` posent les champs du mode modification sur le nom et la note (avec `attributsNote`, la note est toujours écrite, cachée tant qu'elle est
vide : les onglets de « Composants », dont chaque panneau est un tableau du gabarit). Ceinture, Composants, Armes,
Armures et boucliers l'emploient ; les accessoires, les sorts, les races, les métiers, le bestiaire et les blocs du guide posent les classes
eux-mêmes. Les tableaux écrits en Markdown (pages du wiki, chapitres du guide) prennent le même gabarit par leur conteneur (`.prose`),
leur cadre à la largeur du tableau, l'alignement que le Markdown écrit gardé (en mode modification, leurs cases sont marquées d'un pointillé, pour
écrire dedans). Ils montrent toutes leurs colonnes à toute largeur (décision R491) : là où le tableau ne tient plus, une fiche par ligne, chaque valeur sous
le nom de sa colonne. Rien à écrire de plus dans le Markdown : le middleware (`lib/tableaux-ecrits.mjs`) estime la largeur que demande un tableau d'après ses
mots et choisit la forme de ses fiches (la première colonne en titre ; les noms écrits en première ligne sous un seul titre, comme dans une recette ; des
colonnes qui sont autant de listes, l'une après l'autre). En mode modification, le tableau reste un tableau, qui défile.
Un tableau rendu depuis la base montre aussi toutes ses colonnes (R494 : accessoires et leurs montures, composants, objets à la ceinture, améliorations de
bouclier ; R495 : bestiaire ; R497 : ce que donne chaque magie, l'initiative selon l'Agilité,
Mode Hyper, Glossaire, dons de race, métiers ; les sorts ont leur propre forme, R496, « Un tableau par niveau de puissance magique ») : là où il ne
tient plus, chaque ligne passe sur plusieurs rangs. Sa table porte `.table-donnees--rangs` ; la feuille de la page écrit la largeur qu'il demande (`--place`) et les
colonnes de la grille où ses cases se suivent (`--rangs`, l'en-tête compris). Une valeur loin de son en-tête porte le nom de sa colonne (`data-label`) ; quand toutes
le portent, le titre de la colonne se cache sur plusieurs rangs (`data-nomme`). Un cadre à la largeur de son tableau (guide) est pris dans une enveloppe
(`.tableau-enveloppe`), dont la largeur décide. Un nom ou un prix plus long, écrit depuis sur le site de dev, relève cette largeur tout seul
(`public/js/tableaux-rangs.js`). En mode modification, le tableau défile.
La table et ses cases sont sous `:where()` : une règle de page les précise toujours, quel que soit l'ordre des feuilles. Restent à
part deux grilles dont les colonnes portent le sens : les matrices des magies de `/magies/` et `/races/` (en-têtes verticaux, une colonne teintée
par magie) et le butin d'une carte de monstre (une colonne par échelle ; il range ses catégories sous le score là où il ne tient plus, et `lib/bestiaire-rendu.mjs`
estime la largeur que demande chacun, R495) ; et les tableaux de saisie de la fiche de personnage, de la page Debug et de
l'onglet DB. `test/tableaux.test.mjs` garde la règle : la présentation des en-têtes n'est écrite qu'une fois, et chaque tableau des
pages de règles construites suit le gabarit, dans sa zone qui défile.

## Couleurs du site : la palette en classes

Demande du propriétaire du 2026-10-22 : « Partout il faut utiliser Que les couleurs du site. Si le site n'a pas de règle il ajoute une nouvelle couleur
au site en se basant sur celle du classeur. Aucune couleur en dur. » ; « Privilégé la lisibilité. » ; et, pour la source des couleurs : « La classe CSS du
site qui va avec la couleur de base, comme pour les magies. Si elle n'existe pas, créer une classe CSS avec la couleur du classeur. »

- **Une classe par couleur des règles** : `.couleur-<famille>-<id>`, qui pose `--couleur` (le fond) et `--couleur-texte` (le texte le plus lisible
  dessus, `sort-format.mjs#texteSurCouleur`). Elle est fabriquée au build depuis le module de sa règle (`lib/palette-css.mjs`), qui n'écrit aucune
  couleur ; son fond est la couleur de la règle rendue lisible (`alchimie-couleurs.mjs#lisible` : inchangée quand son texte atteint déjà 4,5:1, soit
  toutes sauf Loyal Bon, Loyal Neutre et le Titane, à peine éclaircis, testé). Une famille sur la couleur de laquelle aucun texte n'est posé en fond
  (`FAMILLES_SANS_TEXTE` : `palier`, le trait de 3 px d'une ligne de résistance de la fiche ; `arme`, le bleu des armes de départ, une nuance, un
  filet et, mêlé au texte du site, la couleur de la phrase des règles ; `degats`, le liseré des pastilles Taille, Estoc et Frappe) n'est pas corrigée : le seuil de 4,5:1 vaut pour un texte (la grande vulnérabilité garde `#e53935`, les armes de départ `#3c78d8`). Pour ces deux alignements, réponse du propriétaire du 2026-10-23 à « Deux couleurs
  d'alignement du guide pour MJ, Loyal Bon (#45818e) et Loyal Neutre (#3c78d8), n'atteignent pas le contraste minimal de lisibilité (4,5:1), ni avec le
  texte foncé ni avec le blanc (4,2:1 au mieux). Que faire ? » : « Éclaircir (Recommandé) » ; option : « Fond à peine éclairci (#4e8794 et #467fda),
  texte foncé : lisible ; les couleurs de référence du guide restent dans le code. » Leur couleur de référence reste dans
  `lib/caracteristiques-postures.mjs#COULEURS_ALIGNEMENTS`. Le Titane (`#3c78d8`, la même couleur que Loyal Neutre) prend la même correction
  (`#467fda`) depuis que son texte suit la règle du site (le texte foncé, 4,3:1 sur la couleur du classeur) et non plus le noir du classeur ; sa
  couleur de référence reste dans `lib/materiaux-couleurs.mjs`.
- **Où la feuille est émise** : les familles que beaucoup de pages posent (`FAMILLES_DE_CHAQUE_PAGE` : magies, attributs, caractéristiques,
  affinités, cases de tableau, types de dégâts : l'icône d'un mot-clé, dans ses bulles) et les seconds rangs des magies sur chaque page, par `layouts/Base.astro` (`cssDeLaPalette` : environ 3,9 ko, 48 classes
  et 16 de second rang ; version portable comprise ; plafond testé : 4 ko, que toutes les familles sur chaque page dépasseraient) ; les familles d'une zone
  (`FAMILLES_DES_ZONES` : postures, alignements, catégories de classe, races, paliers de résistance, Mode Hyper, neutre, matériaux, armes de départ,
  types d'armure, poids des boucliers, niveaux des accessoires, parties du guide) et les seconds rangs des caractéristiques par le composant des seules pages qui les posent (`cssDesFamilles`,
  `cssDesSecondsRangs` : le bloc `postures` du guide, `pages/fiche/index.astro` (`FAMILLES_DE_LA_FICHE` : celles d'une zone, sans les matériaux, les
  armes de départ, les types d'armure ni les niveaux des accessoires), l'onglet Armes (seconds rangs des caractéristiques, `materiau`, `arme`), `ArmuresPage.astro` (`armure`,
  `poids`), `AccessoiresPage.astro` (`niveau`), `ComposantsPage.astro` (`materiau`), `ClassesPastilles.astro` et `ClassePage.astro` (`classe`),
  `RacesPastilles.astro` et `RacePage.astro` (`race`), `PageDuGuide.astro` (une page de Découvrir) et `pages/index.astro` (l'accueil) (`partie` ; la fiche
  l'émet avec ses autres familles), et le mode modification avec la page d'une race ou d'une classe créée,
  `scripts/edition/nouvelles.mjs`, car la page 404 où il la dessine ne les a pas), comme les combinaisons des potions (`cssDesPotions`) et les couleurs
  des événements de la chronologie (`cssDesEvenements`, ci-dessous). **Troisième mode, celui du menu latéral** : `FAMILLES_DU_MENU` (`classe` : le point des catégories de classes
  sous « Les classes », R321) est posée sur chaque page par `components/MenuDuSite.astro` seul (`cssDuMenu`), dans son propre `<style is:inline>`, placé dans le `<nav>` du menu
  (jamais entre `</header>` et `.site-corps`) : elle n'est ni dans `FAMILLES_DE_CHAQUE_PAGE` (la feuille de `Base.astro` reste sous 4 ko) ni retirée des familles d'une zone,
  que `ClassesPastilles.astro` et `ClassePage.astro` continuent d'émettre. Une autre famille de zone reste interdite hors de sa zone (testé sur le site construit :
  `test/palette-css.test.mjs`). Chaque classe posée existe dans une feuille de sa page (testé sur le site construit).
- **Les couleurs des événements de la chronologie** (lot 7) : une couleur calculée, pas une famille fixe (elle dépend de la liste des événements). La
  règle est celle du site, `lib/chronologie-couleurs.mjs#couleursDesEvenements` (aucune source ne donne de couleur à un événement : une teinte par
  événement sur la roue des couleurs dans l'ordre de lecture, gris pour « Date inconnue », vert sombre pour « Aujourd'hui », chacune assez foncée pour un
  texte blanc) ; la classe `.couleur-evenement-<id>` (`classeDEvenement`) pose `--couleur` et `--couleur-texte` (le blanc pour chaque événement : 4,61:1
  au plus juste). `components/chronologie/Chronologie.astro` émet la feuille de tous les événements (`cssDesEvenements`) dans un `<style
  data-couleurs-chronologie>` à part, sur les pages de la chronologie seules ; la page (`.chrono`) porte la classe de l'événement affiché, chaque ligne de
  la frise la sienne, sa barre celle de l'événement visible précédent et le morceau de barre qu'elle contient celle du suivant (le dégradé) ; le script
  du filtre les repose entre les lignes visibles, et l'éditeur du site de dev réécrit la feuille d'après la base vivante avant de poser les classes.
- **Les couleurs des parties du guide** (lot 8) : famille `partie` (`lib/parties-couleurs.mjs#COULEURS_DES_PARTIES`, clé = l'id de la partie de
  `lib/livres.mjs#PARTIES` : `couleur-partie-decouvrir`, `-creer`, `-jouer`, `-progresser`, `-plus-loin`, `classeDePartie` ; pas de `par-defaut` : une
  page sans partie, d'un onglet des Règles hors création du personnage ou du Guide du MJ, n'a pas de classe et garde l'accent du site ; `-plus-loin` ne colore plus aucune
  page depuis le 2026-11-05, elle reste une partie de l'ancien guide, que nomme le registre de la migration 0064). Les valeurs d'avant, inchangées par la règle de
  lisibilité (texte blanc, de 5,05:1 à 6,84:1). Le plan n'écrit plus aucune couleur (il entre dans la chaîne de l'édition du navigateur) : un groupe porte
  l'id de sa partie (`partie`), `partieDeLaPage` remplace `couleurDeLaPage`. La classe est posée sur la page du guide (`.guide-reference`, d'où
  `blocs.css` tire `--guide` et le texte de ses aplats, `--guide-sur`), sur une carte « Par où commencer ? » (`--c`) et sur chacune des quatre zones
  de la fiche (`--etape`) ; jamais un style (plus de groupe de sommaire en couleur : Les bases n'ont plus de groupes depuis le 2026-11-05). La classe pose aussi `--couleur` et
  `--couleur-texte` sur toute la zone : les enfants directs de la page du guide les remettent à leur valeur initiale, ceux d'une zone de la fiche à celle
  de la fiche (la magie innée, lue sur `.fiche` : `--couleur-de-la-fiche`), sous `:where()` (sans poids : une classe propre l'emporte) ; les cadres de la
  fiche gardent la magie innée, un bloc du guide sans classe propre son repli (comparé dans Chromium au rendu d'avant le lot : aucune différence hors
  des trois corrections de contraste ci-dessous, qui changent le texte coloré des pages à partie en thème clair, plus foncé, et le texte de la marque
  « préparé » de la fiche en thème sombre, plus clair (sa bordure inchangée)).
  Trois contrastes corrigés :
  - le nom d'un personnage fil rouge, en thème clair : question « Sur la page « Créer son personnage », en thème clair, le nom de chaque personnage fil
    rouge est écrit dans le vert de la partie (#2e7d4f) sur la carte teintée de ce vert (#e6eee4) : 4,24:1, sous le contraste minimal de lisibilité
    (4,5:1). Les autres parties l'atteignent (4,6:1 à 5,6:1). Que faire ? » ; réponse du propriétaire du 2026-10-23 : sans préférence ; option
    recommandée appliquée, au nom de sa règle « Privilégé la lisibilité » : « Vert assombri » : « Sur ces cartes, la couleur de la partie est
    assombrie par le calcul, mêlée de 10 % de noir (environ #297147, 5,0:1). Aucune couleur n'est ajoutée, et le thème sombre ne change pas. »
    (`.guide-fil-rouge__nom` lit `--guide-texte`, assombri en clair pour toute partie par le choix du texte coloré, plus bas : le même rendu) ;
  - la marque « préparé » d'un sort de la fiche, en thème sombre : question « Sur la fiche, en thème sombre, la marque « préparé » d'un sort (tableau
    des sorts) est écrite dans la couleur de la zone II, le rouge #b03030, sur le fond sombre (#211b15) : 2,7:1, sous le contraste minimal de
    lisibilité (4,5:1). En thème clair, elle est lisible (6,2:1). Que faire ? » ; réponse du propriétaire du 2026-10-23 : sans préférence ; option
    recommandée appliquée, au nom de sa règle « Privilégé la lisibilité » : « Plus clair en sombre » : « En thème sombre seulement, la couleur de la
    zone est éclaircie par le calcul, comme les intertitres colorés du guide (45 % de la couleur, le reste en blanc, environ #dba2a2, 7,9:1). Aucune
    couleur n'est ajoutée, et le thème clair ne change pas. » (`.sort-prepare__marque` : `--marque`, dans les deux blocs du thème sombre, pour le texte
    seul ; la bordure, sans texte, garde la couleur de la zone).
  - le texte coloré des pages du guide, en thème clair (choix du propriétaire) : question « Sur la page « Créer son personnage », en thème clair, les
    intertitres sont écrits dans le vert de la partie (#2e7d4f) sur le fond de la page (#f6f1e7) : 4,48:1, juste sous le contraste minimal de
    lisibilité (4,5:1). Les autres parties l'atteignent (4,9:1 à 6,1:1). Que faire ? » ; réponse du propriétaire du 2026-10-23 : « Comme les cartes du
    fil rouge (Recommandé) » ; option : « En thème clair, le texte coloré des pages du guide est assombri par le calcul, mêlé de 10 % de noir (environ
    #297147 pour Créer, 5,3:1), comme le nom des personnages fil rouge. Aucune couleur n'est ajoutée, et le thème sombre ne change pas. Vaut pour
    toutes les parties et tout le texte coloré de la page (intertitres, en-têtes du tableau des niveaux, termes des définitions) : les autres parties
    foncent un peu. » (`blocs.css` :
    `--guide-texte: color-mix(in srgb, var(--guide) 90%, #000)` sur `.guide-reference[class*='couleur-partie-']`, que lisent les intertitres, les
    en-têtes du tableau des niveaux, les termes des définitions, les liens des rubriques et le nom d'un personnage fil rouge, sans règle à part ; une
    page sans partie, d'un onglet des Règles hors création du personnage ou du Guide du MJ, garde l'accent du site ; le thème sombre ne change pas ; de 4,99:1 à 7,74:1).
  Tous les autres textes posés sur ou dans la couleur
  d'une partie atteignent 4,5:1 dans les deux thèmes (le plus juste : l'onglet actif de la zone IV en sombre, 4,52:1 ; testé, parts lues dans les
  feuilles).
- **Les familles** : `magie` (`sort-format.mjs#COULEURS_DES_MAGIES` ; id = le nom court normalisé de la magie, `feu`, `espace-temps`, et
  `par-defaut` pour une magie inconnue), `attribut` (`lib/attributs-couleurs.mjs` : `sante`, `barriere`, `chakra`, `corruption` ; la 4ᵉ barre de la fiche prend la classe de sa magie, Sang
  ou Nécromancie, depuis le 2026-10-23),
  `caracteristique` (`lib/caracteristiques-postures.mjs`, ids de la base ; une compétence porte la classe de sa caractéristique), `affinite` (les dix
  affinités d'alchimie sans autre règle, `lib/alchimie-couleurs.mjs#COULEURS_DES_AFFINITES`, d'après le Doc « Alchimie » ; `chakra+sante` →
  `couleur-affinite-chakra-sante`), `posture` (`COULEURS_POSTURES`, la fin de l'id de la base : `offensif`…), `alignement` (`COULEURS_ALIGNEMENTS`,
  `Loyal Bon` → `couleur-alignement-loyal-bon`), `classe` (`lib/class-groups.mjs#CLASS_COLORS`, la catégorie de `/classes/` : `couleur-classe-melee`,
  `-distance`, `-magiques`, `-raciales`, `-speciales` ; `classeDUneClasse` suit `groupeDeCouleur`, Parleur et classe non classée sous « Spéciales »),
  `race` (`lib/race-kinds.mjs#RACE_COLORS` : `couleur-race-pure`, `couleur-race-hybride` ; une ethnie n'a pas de couleur à elle, la fiche la montre
  dans celle de la race), `palier` (`lib/fiche-couleurs.mjs#COULEURS_DES_PALIERS`, `resistance_palier.id` : `couleur-palier-grande-resistance`…),
  `mode` (`COULEURS_DU_MODE_HYPER` : `couleur-mode-hyper`, `couleur-mode-cent`, les cases du Mode Hyper et du Mode Hyper 100 % : pas des postures) et
  `neutre` (la seule classe `couleur-neutre-par-defaut`, de valeur `COULEUR_NEUTRE` : ce que la fiche montre sans couleur de règle, la magie acquise
  « Aucune », un objet de départ au choix, une ethnie sans race choisie ; elle remplace les replis `#8a7a66` et `#6b5a45`, sans doubler de valeur).
  Réponse du propriétaire à « Sur la fiche, trois pastilles sans couleur propre étaient en brun-gris (#8a7a66) avec un texte blanc, peu lisible
  (4,15:1) : la magie acquise « Aucune », un objet de départ au choix et une ethnie sans race. Quelle couleur prennent-elles ? » : « Gris neutre du
  site (Recommandé) » ; option : « Le gris neutre déjà utilisé ailleurs sur le site (#cccccc), texte foncé : lisible, sans ajouter une couleur. »
  Puis `materiau` (`lib/materiaux-couleurs.mjs#COULEURS_DES_MATERIAUX`, relevées dans l'onglet « Armes » du classeur ; la fin de `ressource.id` :
  `couleur-materiau-fer-noir` ; `par-defaut` = `COULEUR_NEUTRE` pour un matériau sans couleur, ceux des armures seulement ou un matériau ajouté :
  `classeDeMateriau`), `arme` (`lib/equipement-couleurs.mjs#COULEURS_DES_ARMES` : `couleur-arme-depart`, le bleu des armes de départ du classeur,
  `CLASSE_DES_ARMES_DE_DEPART`), `armure` (`COULEURS_DES_TYPES`, le type d'une armure ou d'une matière : `Léger` → `couleur-armure-leger` ;
  `par-defaut` = `COULEUR_SANS_TYPE`, le gris `#eeeeee` d'un type sans couleur dans la source : `classeDuTypeDArmure`) et `poids`
  (`COULEURS_DES_POIDS`, `bouclier_poids.id`, R92 : `couleur-poids-tres-lourd` ; `par-defaut` = `COULEUR_SANS_TYPE` : `classeDuPoids`), puis `niveau`
  (`lib/accessoires-couleurs.mjs#COULEURS_DES_NIVEAUX`, les cases « Niveau 1 » à « Niveau 5 » du tableau Monture de l'onglet « Accessoires » du
  classeur : `couleur-niveau-1` à `couleur-niveau-5`, `classeDeNiveau` ; pas de `par-defaut` : un niveau absent, « Niveau ? » ou ligne vide, n'a pas de
  couleur ; des fonds clairs inchangés par la règle de lisibilité, texte foncé ; les niveaux 1, 2 et 4 ont la valeur des types d'armure Léger,
  Intermédiaire et Lourd, le 2 celle de la magie Lumière, chacun garde sa famille), puis `partie` (les parties du guide, ci-dessus), puis `case`
  (les cases de tableau, ci-dessous). Le texte
  d'un matériau suit la règle du site (`texteSurCouleur`) et non plus celle du classeur (noir, sauf Fer noir et Fonte en blanc) : blanc sur Bronze et Maverium, où le noir
  n'atteignait que 3,6:1.
  Une caractéristique, une posture ou un alignement inconnu reçoit la classe `par-defaut` de sa famille (`COULEUR_NEUTRE`, comme
  `couleurDeCaracteristique`) : un neutre a sa classe, jamais un hex de repli. L'id est la clé du module de la règle passée par
  `normalize` : il ne change pas quand le nom affiché change.
- **Choix du propriétaire** (2026-10-22, questions de cadrage) : « Module JS → classe » (la valeur reste dans le module de sa règle, une page ne pose
  que la classe) ; « Thème reste, Debug à part » (« Les variables du thème restent la règle du thème, toute copie ailleurs passe par elles ; la page
  Debug et l'impression ne changent pas. » : celles de `styles/global/base.css`) ; « Règle de calcul » (une couleur calculée part d'une classe du site, la nuance se calcule depuis elle, avec une classe
  par combinaison là seulement où une page en a besoin) ; « Garder séparées » (chaque couleur garde son nom et sa classe, même à valeur égale). Une
  affinité qui est un attribut ou une magie garde la classe de cet attribut ou de cette magie : rien n'est recopié.
- **Exception : le noir et le blanc de mélange** (réponse du propriétaire du 2026-10-22 à « Ce noir ou ce blanc de mélange compte-t-il comme une
  « couleur en dur » ? » : « Non, exception (Recommandé) » ; option : « Le noir et le blanc purs servant à assombrir ou éclaircir restent écrits ;
  l'exception est notée dans la règle des couleurs du site. ») : `#000`, `#fff`, `#000000` ou `#ffffff` comme argument d'un `color-mix(…)` (le liseré
  de la pastille d'une gemme, `color-mix(in srgb, var(--gemme) 65%, #000)`). Aucune autre couleur écrite ; `test/palette-css.test.mjs` tolère
  exactement cette exception.
- **Couleurs d'interface sans règle du jeu** (choix « Thème reste, Debug à part ») : un jeton du thème (`styles/global/base.css`), avec la valeur que
  la feuille écrivait, en clair et en sombre si elle en avait deux : `--texte-sur-fonce` (`#fff`, le texte des bannières des classes, des races et des
  magies, des onglets de spécialité, des boutons et pastilles pleins de la fiche), `--fond-banniere` (`#111`, le noir où se fond la couleur des
  bannières des classes, des races et des magies), `--vert-action` (`#2e7d4f`, l'action principale de la fiche, que sa feuille lit en `--vert`), `--a-choisir`
  (`#b45309`, `#f0a14a` en sombre : un choix qui reste à faire), `--a-choisir-plein` (`#b45309` dans les deux thèmes : le compte des choix en attente ;
  le budget en manque lit `--a-choisir`, lisible en sombre) et `--etoile` (`#c99a06`, l'étoile d'une remarque de sort ou d'arme) ; puis (lot des
  matériaux, des armes et des armures) `--defense-ap` (`#7d6608`) et `--defense-am` (`#2471a3`), les pastilles AP et AM, et
  `--ombre-fiche` (`0 6px 14px -12px rgb(0 0 0 / 0.4)`, l'ombre des fiches d'une arme, d'une armure ou d'un bouclier) ; les types de dégâts Taille
  (`#c0392b`), Estoc (`#2471a3`) et Frappe (`#7d6608`), qui étaient les jetons `--degats-*` (le liseré de leurs pastilles), sont la famille `degats` de la
  palette (`lib/equipement-couleurs.mjs#COULEURS_DES_DEGATS`, mêmes valeurs ; demande du propriétaire : ces trois couleurs manquaient aux choix de
  couleur d'un mot-clé du Glossaire) : la pastille porte `couleur-degats-<type>` et `equipement.css` lit `var(--couleur)` ; `--defense-ap` et
  `--defense-am` restent des jetons séparés (« Garder séparées ») ; puis (lot des niveaux des accessoires) `--maudit` (`#8e44ad`, le violet d'un accessoire maudit,
  qu'aucune source ne donne : la référence, la même dans les deux thèmes, que lit le cadre pointillé de l'encart maudit, sans texte), `--maudit-texte`
  (ce violet en texte sur le fond de la page, la ligne « MALÉDICTION », le mot « Maudit », le titre d'un accessoire détruit : `var(--maudit)` en
  clair, `#a86ec0` en sombre, 4,6:1 ; réponse du propriétaire du 2026-10-23 à « Le violet d'un accessoire maudit (#8e44ad : ligne « MALÉDICTION », mot « Maudit ») n'atteint que 2,9:1 sur le fond du thème sombre, et 3,3:1 sur le niveau 5 dans l'encart, alors que le minimal de lisibilité est 4,5:1. Que faire ? » : « Plus clair en sombre (Recommandé) » ; option : « Un violet plus clair en thème sombre seulement (#a86ec0, 4,6:1) ; le thème clair ne change pas. ») ;
  sur la couleur d'un niveau (tant que l'encart était sur la couleur pleine de son niveau), le mot « Maudit » prenait la référence assombrie, `color-mix(in srgb, var(--maudit) 80%,
  #000)` (environ `#72368a`, 4,5:1 au moins sur les cinq niveaux ; depuis le 2026-10-29, l'encart est teinté à 8 % de la couleur et le mot prend
  `--maudit-choisi`, ci-dessous, 5,0:1 au moins sur les cinq niveaux dans les deux thèmes ; réponse du propriétaire du 2026-10-23 à « Sur l'encart d'un accessoire, le mot « Maudit » est en violet sur la couleur du niveau, un fond clair dans les deux thèmes. Le violet actuel (#8e44ad) n'atteint pas le contraste minimal de lisibilité (4,5:1) aux niveaux 4 et 5 (4,0:1 et 3,3:1). Le violet plus clair choisi pour le thème sombre (#a86ec0) y descendrait de 2,1:1 à 3,3:1. Quel violet sur les fonds de niveau ? » : « Violet assombri (Recommandé) » ; option : « Sur un fond de niveau, dans les deux thèmes, le violet du site est assombri par le calcul (environ #72368a), au moins 4,5:1 sur les cinq niveaux ; aucune couleur ajoutée. ») ; `--maudit-choisi` (le violet d'une ligne « MALÉDICTION » choisie :
  `var(--maudit-texte)` en clair, 4,6:1 ; en sombre, `color-mix(in srgb, var(--maudit-texte) 80%, #fff)`, environ `#b98bcd`, 4,8:1 sur le fond
  `#3c2e1f` de la ligne choisie ; réponse du propriétaire du 2026-10-23 à « Sur l'onglet Accessoires, en thème sombre, une ligne « MALÉDICTION » choisie (surlignée après un tirage ou un clic) a un fond brun foncé (#3c2e1f). Le violet clair choisi pour le thème sombre (#a86ec0) n'y atteint que 3,5:1, sous le contraste minimal de lisibilité (4,5:1). En thème clair, cette ligne est lisible (4,6:1). Que faire ? » : « Plus clair sur la ligne choisie (Recommandé) » ; option : « En thème sombre seulement, sur une ligne choisie, le violet clair est encore éclairci par le calcul (environ #b98bcd), 4,8:1 ; aucune couleur ajoutée, le thème clair ne change pas. ») ; et `--ombre-encart` (`0 6px 12px -10px rgb(0 0 0 / 0.35)`, l'ombre de l'encart de l'accessoire créé) ; puis (lot de la chronologie, la même valeur dans
  les deux thèmes) `--ombre-evenement` (`0 10px 30px rgb(0 0 0 / 0.05)`, la page d'un événement), `--ombre-barre-du-bas` (`0 -4px 18px rgb(0 0 0 /
  0.08)`, la barre du bas du téléphone), `--ombre-poignee` (`0 1px 4px rgb(0 0 0 / 0.12)`, la poignée de la mini-frise), `--ombre-tiroir` (`10px 0 34px
  rgb(0 0 0 / 0.28)`, le tiroir de la frise) et `--voile-tiroir` (`rgb(24 18 12 / 0.48)`, le voile sous le tiroir ouvert : pas un noir pur) ; le masque
  des pointillés de « Date inconnue » s'écrit en `currentColor` (un masque ne lit que l'opacité) ; puis (lot des archives et de la mise à jour, sans
  famille de la palette, avec les valeurs qu'écrivaient les feuilles, en clair et dans les deux blocs du thème sombre ; aucune n'égale un jeton existant)
  `--doc-google`, `--doc-google-fond`, `--sheet-google` et `--sheet-google-fond` (le bleu des Docs et le vert des Sheets, ceux des icônes Google, sur
  les étiquettes des Archives : `#1a56b8` sur `#e3ecfb`, `#1b7340` sur `#e1f3e8` ; en sombre `#9cbcf2` sur `#1d2a40`, `#8fd3a8` sur `#1b3326`),
  `--amelioration`, `--amelioration-fond`, `--affaiblissement` et `--affaiblissement-fond` (le vert et le rouge des notes de version de la page Mise à
  jour : R29 fixe le sens, vert = amélioration, rouge = affaiblissement, et les valeurs sont celles du site, d'aucune source : `#1f7a45` sur `#e3f4ea`,
  `#b3261e` sur `#fbe6e4` ; en sombre `#7fd3a0` sur `#18301f`, `#f2a19a` sur `#3a1d1b` ; de 4,68:1, le vert sur son fond en clair, à 10,3:1) et
  `--texte-sur-good` (le texte des boutons principaux de la page Mise à jour, sur `--good` : `var(--texte-sur-fonce)` en clair, 6,0:1, `var(--bg)` en
  sombre, 9,9:1 ; réponse du propriétaire du 2026-10-23 à « Sur la page « Mise à jour » du site de dev, les boutons principaux (« Effectuer la mise à jour », « Lancer la simulation », « Passer en version majeure », « Résoudre ce lot ») ont un texte blanc sur le vert du site. En thème sombre, ce vert est clair (#7fcf9b) : le blanc n'y atteint que 1,9:1, loin du contraste minimal de lisibilité (4,5:1). En thème clair, c'est lisible (6,0:1). Que faire ? » : « Texte foncé en sombre (Recommandé) » ; option : « En thème sombre seulement, le texte de ces boutons prend le fond sombre du site (#17130f, 9,9:1), comme le choisit déjà la règle du texte sur couleur du site pour un fond clair. Aucune couleur ajoutée ; le thème clair ne change pas. ») ; le voile de ses
  boîtes de dialogue s'écrit `color-mix(in srgb, #000 45%, transparent)` ; puis (lot des restes, avec les valeurs qu'écrivaient les feuilles)
  `--bandeau-dev` (`#b45309`, le bandeau du site de dev de `global/site-shell.css`, le même dans les deux thèmes comme avant, son texte
  `var(--texte-sur-fonce)`, 5,0:1 ; la valeur de `--a-choisir` et `--a-choisir-plein` en clair, mais un autre sens : « Garder séparées »),
  `--regard-evite` (`#c27a12`, le niveau `evitee` de l'échelle des relations entre les peuples, que `race/base.css` mêle à la surface :
  `--regard-evitee: color-mix(in srgb, var(--regard-evite) 70%, var(--surface))`, sans texte) et `--ombre-bulle` (la couleur des deux ombres d'une
  infobulle, `global/infobulles.css` : `rgb(42 33 24 / 0.36)` en clair, `rgb(0 0 0 / 0.6)` dans les deux blocs du thème sombre ; la feuille ne la règle
  plus elle-même). `--discord` (`#5865f2`, le « Blurple » de la page de marque https://discord.com/branding : le fond du bouton « Connexion via Discord »,
  `.site-compte__connexion, .bouton-connexion` de `global/compte.css`, texte et symbole `var(--texte-sur-fonce)`, 4,6:1, le même dans les deux thèmes ; le
  symbole est le tracé du fichier « Symbol.svg » de la même page, sans retouche, en masque CSS ; demande du propriétaire du 2026-11-27 : « Le bouton "Connexion avec Discord" devrait reprendre exactement le logo et la couleur de discord officiel »).
  `--texte-sur-good` sert à tout texte posé sur un aplat `--good` : en plus des boutons de la page Mise à jour, « Enregistrer »
  (`.ed-confirmer`) et le bouton de validation des boîtes de dialogue du mode modification (`edition/edition.css`) ; réponse du propriétaire du 2026-10-23 à « En thème sombre, d'autres boutons et pastilles du site ont un texte blanc sur le vert du site (#7fcf9b) : le blanc n'y atteint que 1,9:1, loin du contraste minimal de lisibilité (4,5:1). En thème clair, c'est lisible (6,0:1). Ce sont le bouton « Enregistrer » du mode modification et le bouton de validation de ses boîtes de dialogue (site de dev), et, sur la fiche, le compteur d'un onglet quand tout est choisi. Pour les boutons principaux de la page « Mise à jour », vous avez choisi « Texte foncé en sombre ». Faut-il appliquer le même choix ici ? » : « Même choix partout (Recommandé) » ; option : « En thème sombre seulement, le texte de ces boutons et de ce compteur prend le fond sombre du site (#17130f, 9,9:1), comme sur la page « Mise à jour ». Aucune couleur ajoutée ; le thème clair ne change pas. ».
  Le compteur garde `var(--texte-sur-fonce)` quand des choix sont en attente, sur `--a-choisir-plein` (5,0:1 dans les deux thèmes). Sur `--danger`
  (règles à revoir), il prend `--texte-sur-danger`, sur le modèle de `--texte-sur-good` : `var(--texte-sur-fonce)` en clair, 7,7:1, `var(--bg)` dans
  les deux blocs du thème sombre, 7,6:1 ; réponse du propriétaire du 2026-10-23 à « En thème sombre, le compteur rouge de l'onglet « Contrôle » de la fiche (le nombre de règles à revoir) a un texte blanc sur le rouge du site (#ef8a8a) : le blanc n'y atteint que 2,4:1, loin du contraste minimal de lisibilité (4,5:1). En thème clair, c'est lisible (7,7:1). Pour les boutons et le compteur verts, vous avez choisi « Texte foncé en sombre ». Faut-il le même choix ici ? » : « Texte foncé en sombre (Recommandé) » ; option : « En thème sombre seulement, le texte de ce compteur prend le fond sombre du site (#17130f, 7,6:1), comme sur le vert. Aucune couleur ajoutée ; le thème clair ne change pas. ». Les pages Debug gardent leurs copies du vert et du rouge (« Thème reste, Debug à part »). Un voile noir ou
  blanc translucide (le survol d'une ligne) s'écrit en noir ou blanc de mélange,
  `color-mix(in srgb, #fff 70%, transparent)`, le même rendu que `rgb(255 255 255 / 0.7)` : ainsi les voiles blancs des bannières (`classe/page.css`,
  `classe/dons.css`, `race/page.css`, `magie/page.css`) et les ombres et voiles noirs du mode modification, de la galerie et du bestiaire
  (`edition/edition.css`, `galerie/galeries.css`, `bestiaire/bestiaire.css`), au lot des restes.
- **Les couleurs des cases de tableau** (lot 11) : famille `case` (`lib/cases-couleurs.mjs#COULEURS_DES_CASES`, sans import ; clés = les noms
  de `lib/markdown-edition.mjs#COULEURS_DE_CASE`, que l'éditeur écrit et relit, dans le même ordre : `couleur-case-rouge`, `-orange`, `-jaune`, `-vert`,
  `-bleu`, `-violet`, `-gris`, `classeDeCase` ; pas de `par-defaut` : une case sans couleur connue n'a pas de classe). Aucune source ne donne ces
  couleurs : ce sont les valeurs que le site écrivait dans `global/wiki.css` (« Si le site n'a pas de règle il ajoute une nouvelle couleur au site »),
  inchangées. Le Markdown (`{couleur:x}`) et l'attribut `data-couleur` (le nom, que relit l'aller-retour) ne changent pas (la marque accepte depuis toute couleur du glossaire, et la case porte aussi la classe `case-coloree` : « Des onglets et des couleurs dans un texte ») : le plugin remark
  (`lib/markdown-couleurs.mjs`, déclaré dans `astro.config.mjs`, `lib/guide-rendu.ts` et, pour le texte que le navigateur du site de dev rend lui-même, `lib/markdown-rendu.mjs#remarkPluginsDuWiki`) pose en plus la classe sur la case, l'aperçu assaini
  (`htmlSur`) la recalcule depuis le nom (jamais celle reçue), et l'éditeur (`scripts/edition/tableaux.mjs`, partagé par toutes les barres) la pose et la retire par `classList`
  avec la valeur écrite ; le nom de la classe vient de `lib/couleurs-ecrites.mjs#classeDeLaCouleurEcrite` (sans couleur ; `markdown-edition.mjs#classeDeCouleurDeCase`
  en est un alias, et son nom pour les sept noms d'avant est celui de `classeDeCase`, testé), car ni le plugin ni le script n'importent la palette pour le nom.
  `global/wiki.css` ne lit que la classe, `:is(td, th).case-coloree.case-coloree` (le poids qui passe devant les en-têtes des gabarits du guide), avec
  `var(--couleur)` mêlée à 26 % à `--surface` ; les sept pastilles de l'éditeur sont retirées : le choix de couleur est celui du glossaire (R277). Choix appliqués au nom de la réponse permanente
  du propriétaire du 2026-10-23 (« Pour toutes tes prochaines questions sur le thème et les palette, considère que je réponds "rcommandé" à chaque
  fois. ») ; ce ne sont pas des choix qu'il a faits sur ce cas :
  - question « Les couleurs des cases de tableau ({couleur:x}) n'ont aucune source (ni Docs, ni Sheets, ni Discord) : ce sont celles que le site
    écrivait dans sa feuille. Quelles valeurs prennent leurs classes ? » ; option retenue : « Garder les valeurs actuelles (Recommandé) : une famille
    `case` de la palette avec les sept couleurs d'aujourd'hui, chacune sous son nom, même quand une autre famille a une teinte proche (« Garder
    séparées »). Le rendu ne change pas. » ;
  - question « Le texte d'une case colorée est-il posé sur la couleur ? » ; option retenue : « Famille sans texte (Recommandé) : la case garde la
    couleur mêlée à 26 % à la surface, sous le texte du site (de 8,1:1, Jaune en sombre, à 12,9:1, Jaune en clair, mesuré dans les deux thèmes) ; la
    couleur de base n'est pas corrigée. » (`FAMILLES_SANS_TEXTE`) ;
  - question « Où la feuille des cases est-elle émise ? » ; option retenue : « Sur chaque page (Recommandé) : avec les familles de chaque page
    (`layouts/Base.astro`), car toute page qui rend du Markdown peut en avoir et l'éditeur du site de dev les pose au navigateur ; environ 3,7 ko, sous
    le plafond de 4 ko. » ;
  - question « Le Markdown des pages et l'attribut des cases changent-ils ? » ; option retenue : « Garder `{couleur:x}` et `data-couleur`
    (Recommandé) : la classe est posée en plus, par le plugin et par l'éditeur ; le Markdown ne l'écrit jamais. ».
- **Les couleurs des mots-clés** (migration `0098` ; réponses du propriétaire du 2026-11-06, Q3 à Q5 et Q13) : la couleur d'un mot-clé (`mot_cle.couleur` jusqu'à la migration `0136`, depuis celle de sa page ou de son repère ; un mot-clé de sort n'en a pas) est une référence
  `famille:id` d'une couleur de la palette (`magie:feu`, `classe:melee`), ou une couleur écrite `#rrggbb`. La classe d'un mot-clé coloré
  (`lib/mots-cles-liens.mjs#classeDuMotCle`) est celle de la palette, ou `couleur-mot-cle-<id>` pour une couleur écrite (sa règle :
  `palette-css.mjs#cssDesMotsCles`, fond rendu lisible comme une couleur des règles). La feuille des mots-clés colorés (couleurs écrites et familles
  d'une zone qu'un mot-clé nomme ; les familles de chaque page y sont déjà) est émise sur chaque page par `layouts/Base.astro`
  (`<style data-couleurs-mots-cles>`, `lib/couleur-de-la-page.mjs#cssDesMotsClesDuSite`, environ 0,6 ko, plafond épinglé à 1,5 ko), et réécrite sur
  le site de dev avec celle du service (`GET /api/edition/mots-cles/`, `css`). **Prennent la couleur du mot-clé** (réponse Q13 : « La couleur inclue
  la tuile (quand on a la définition complète {{X:}} ) et l'habillage de l'infobulle ») : sa balise (le texte, la couleur mêlée de 60 % de noir en
  clair, de 45 % de blanc en sombre, la formule de `--mag-readable`), la tuile du mode complet (filet et fond pâle), l'habillage de sa bulle (filet,
  fond, titre : `--bulle-teinte`), et **la page vers laquelle mène son adresse** (réponse Q5, `lib/couleur-de-la-page.mjs#classeDeLaPage` : le mot-clé
  coloré qui y mène, sans ancre, le premier par libellé ; à défaut, la couleur que la page avait ; un mot-clé dont l'adresse a une ancre, comme les
  neuf alignements de `/regles/alignement/#loyal-bon`, ne colore pas la page : réponse du propriétaire du 2026-11-13, « Ancre = pas de couleur », R271
  ; il garde sa couleur dans le texte). Les gabarits des magies, des classes, des races
  et du guide posent cette classe à la place de la leur ; toute autre page la reçoit sur son `<main>` (`main.page-coloree` : infobulles, tableaux,
  filet du titre), seulement quand un mot-clé coloré y mène. Les 90 mots-clés colorés de la migration reprennent chacun la couleur de sa page : le rendu
  ne change pas (« il ne faut pas de changement par rapport à avant en terme de résultat » ; `test/palette-css.test.mjs`, `test/glossaire-html.test.mjs`).
  Les tuiles des listes (`/classes/`, `/races/`, l'accueil), la carte de `/magies/`, les puces et les tableaux gardent leurs couleurs. `blocs.css` lit la
  couleur d'une page du guide sur son repère `.guide-reference--couleur` (plus sur `[class*='couleur-partie-']`), pour qu'une couleur d'une autre
  famille s'y lise aussi.
- **Deux couleurs d'une famille sur un même élément** (le dégradé de l'innée vers l'acquise des cadres de la fiche et des lignes de `/personnages/`,
  une créature ou une cible de défense à deux magies, le trait d'une relation de la carte de `/magies/`, une arme de deux compétences) : une classe ne
  pose qu'une `--couleur`. La première est la classe de sa couleur (`--couleur`, `--couleur-texte`) ; la seconde, sa **classe de second rang**
  `.couleur-2-<famille>-<id>` (`classeDeSecondeMagie`, `classeDeSecondeCaracteristique`), qui ne pose que `--couleur-2`, de la même valeur. Un élément
  qui peut en avoir deux porte toujours les deux classes, la seconde de la même couleur quand il n'en a qu'une (`classesDeDeuxMagies`,
  `classesDeDeuxCaracteristiques`) : il n'hérite jamais du second rang d'un parent. Sa feuille lit `var(--couleur)` puis `var(--couleur-2)`.
- **Ajouter une couleur** : l'écrire dans le module de sa règle (ou, sans règle, une couleur ajoutée d'après la source, dans le module de son domaine),
  et, si c'est une famille nouvelle, l'ajouter à `FAMILLES_DE_LA_PALETTE` ; la classe suit au build. Une page pose la classe
  (`classeDeMagie`, `classeDAttribut`, `classeDeCaracteristique`, `classeDAffinite`, `classeDePosture`, `classeDAlignement`) et sa feuille lit
  `var(--couleur)` / `var(--couleur-texte)` ; une famille que peu de pages posent s'ajoute à `FAMILLES_DES_ZONES` et sa page l'émet (`cssDesFamilles`).
- **Où elle sert** :
  - les potions et les bâtons magiques de l'onglet Ceinture (« Ceinture » plus bas) ;
  - **toute couleur de magie** (lot des magies) : pages de magie (la page, les onglets du Potentiel Illimité, les créatures invoquées), carte et
    tableaux de `/magies/` et `/races/`, magies innées d'une race (et son éditeur), entrées de l'annexe d'une classe, bloc du guide (ce que donne
    chaque magie), pastilles de magie et cibles de défense du bestiaire, gemmes et bois des composants, gemmes des accessoires (pastille,
    infobulle, copie de l'encart), lignes de `/personnages/`, fiche de personnage (pastilles, résistances, sorts, créatures, Mode Hyper, cadres) ;
  - **les caractéristiques (et leurs compétences), les postures et les alignements** (lot 3) : blocs du guide (« +1 en … », cadres des compétences,
    postures), cases des caractéristiques des cartes du bestiaire, compétence d'une arme et filtre de l'onglet Armes (R48), compétences et
    caractéristiques des métiers (et leur éditeur), fiche de personnage (cartes des caractéristiques, tableaux des compétences, compétence au choix d'un
    métier, caractéristiques d'une créature invoquée, cases des postures, posture du sort préparé, alignement) ;
  - **les catégories de classe, les races et le reste de la fiche** (lot 4) : colonnes de `/classes/` et pages de classe (`--cla` de
    `styles/classe/`), groupes de `/races/` et pages de race (`--rac` de `styles/race/`), pages d'une race ou d'une classe créée sur le site de dev,
    fiche de personnage (pastilles et groupes des races, ethnies, classes et spécialités, choix faits, dons d'une classe, magie acquise « Aucune » et
    objets de départ (neutre), trait des paliers de résistance, cases du Mode Hyper) ;
  - **les matériaux, les armes de départ, les types d'armure et les poids des boucliers** (lot 5) : lignes des matériaux de l'onglet Armes et pastille
    du matériau dans la fiche de l'arme, lignes, filtre, légende et phrase des armes de départ (`--depart` de `styles/armes/armes.css`, tiré de la
    classe posée sur `.armes`), cases des matières, pastilles des types et des matériaux, légende et titres des listes des onglets Armures et Boucliers,
    pastille et liste des poids, tuile du poids de la fiche de personnage, pastille d'un matériau de la page Composants ; les scripts des onglets
    reprennent la classe de la ligne affichée (`classList`) dans la fiche qu'ils écrivent, `regles.json` donne `classe` de chaque poids ;
  - **les niveaux des accessoires** (lot 6) : pastilles des niveaux de l'étape 3, lignes d'effet, de compétence et de monture, encart de l'accessoire
    créé (`styles/accessoires/accessoires.css`, qui ne lit `--couleur` et `--couleur-texte` que sur l'élément qui porte la classe d'un niveau,
    `[class*='couleur-niveau-']` ; depuis le 2026-10-29, les lignes et l'encart sont teintés de la couleur, la couleur pleine restant aux pastilles
    des niveaux, et le texte adouci de la colonne du jet, mêlé au texte du thème, est lisible sur la teinte de chaque niveau dans les deux thèmes,
    testé) ; le script de l'onglet reprend la classe de la ligne de l'effet choisi dans l'encart et, sur une ligne de
    compétence, celle du niveau du bonus d'acquis (`data-niveaux` : `classe`) ;
  - **la chronologie** (lot 7) : la page d'un événement et `/chronologie/` (`--chrono`, et `--chrono-sur` pour le texte de ses aplats, tirés de la classe
    posée sur `.chrono`), lignes de la frise, barre en dégradé (`--c`, `--c-avant`, `--c-apres` lus sur la ligne, sa barre et son morceau de barre, qui
    portent leur classe), mini-frise et tiroir du téléphone, éditeur du site de dev (`styles/chronologie/chronologie.css`) ;
  - **les genres de sort et les types de don** (lot des restes) : familles `genre` et `don` (`lib/genres-couleurs.mjs`, une couleur par valeur des CHECK
    de `sort_type.type` et `capacite.type`, sans `par-defaut`), émises par `MagiePage.astro` et `ClassePage.astro` seules et posées par `LigneDeSort.astro`,
    `DonCarte.astro` et `edition-rendu.mjs` (`classeDeGenre`, `classeDeTypeDeDon`) ; réponse du propriétaire du 2026-10-23 à « Sur les pages des magies, chaque sort affiche son genre (attaque, entrave, soin, amplification, protection, placement, invocation, construction, météo, aléatoire) dans une étiquette teintée. Sur les pages de classe, chaque don affiche son type (passif, actif, action, réaction, variable) de la même façon. Ces teintes ont été choisies par le site : aucune source connue (Docs, Sheets, Discord) ne donne de couleur à un genre de sort ni à un type de don. Elles sont aujourd'hui calculées dans la feuille par une teinte écrite en dur (`hsl(…)`), ce qui contredit « Aucune couleur en dur ». Que faire ? » : « Garder les teintes actuelles (Recommandé) » ; option : « Garder les teintes actuelles comme couleurs du site : chaque genre et chaque type de don reçoit sa classe du site, avec la teinte qu'il a aujourd'hui, comme les parties du guide. Le rendu ne change pas, dans les deux thèmes. Aucune couleur nouvelle. ».
    Chaque valeur est l'ancien `hsl(<teinte> <saturation> 50%)` en hex ; le texte de l'étiquette en est tiré par le noir de mélange en clair
    (`color-mix(in srgb, var(--couleur) 68%, #000)`, l'ancien `hsl(… 34%)`) et le blanc en sombre (52 %, l'ancien `hsl(… 74%)`), puis mêlé à 85 % au
    texte du site ; `--gl` est retiré. Familles sans texte sur la couleur pure (`FAMILLES_SANS_TEXTE`) : le contraste se mesure sur l'étiquette, de
    4,67:1 (Amplification en clair) à 9,3:1. Le Soin en clair (4,37:1 avant) prend 64 % (environ `#756d1f`, 4,8:1) : c'est l'option recommandée de la
    question « Sur les pages des magies, l'étiquette du genre « Soin » d'un sort a un texte jaune foncé sur un fond jaune pâle. En thème clair, ce texte n'atteint que 4,4:1, juste sous le contraste minimal de lisibilité (4,5:1). Les autres genres et les types de don sont lisibles dans les deux thèmes (4,7:1 au moins), et « Soin » l'est en thème sombre (9,1:1). Que faire ? » (option : « Assombrir le Soin en clair (Recommandé) : en thème clair seulement, le texte de l'étiquette « Soin » est un peu plus foncé (#756d1f au lieu de #7c7321), soit 4,8:1 ; les autres étiquettes et le thème sombre ne changent pas ; aucune couleur nouvelle, calculée depuis la teinte du Soin. »), appliquée au nom de la réponse permanente du propriétaire du 2026-10-23 : « Pour toutes tes prochaines questions sur le thème et les palette, considère que je réponds "rcommandé" à chaque fois.  Fait au plus économe en token je suis a sec » ; ce n'est pas un choix qu'il a fait sur ce cas.
  Une feuille garde ses variables locales (`--mag`, `--creature-1`, `--cadre`, `--magie-1`…) mais les tire des propriétés de la classe, jamais d'un
  style. Les scripts du navigateur posent des classes (`classList`), jamais une couleur : ils reçoivent leurs noms de la page (`data-couleurs` de
  `/personnages/`) ou de `regles.json` (`classe` et `classe_2` de chaque magie, `classe` de chaque caractéristique, posture, alignement, race, classe
  et palier, de `mode_hyper` et `mode_hyper.cent`, `race_par_nature`, `neutre` : skill `zone-fiche`), ou d'un module sans couleur qu'ils importent
  déjà (l'éditeur : `lib/couleurs-ecrites.mjs#classeDeLaCouleurEcrite`, le nom de la classe d'une case ou d'un onglet), car un script de page n'importe pas
  `palette-css.mjs`. La carte de `/magies/` : les règles du survol (écrites par le composant) font lire au trait `--couleur` ou `--couleur-2` de ses
  classes selon la magie survolée ; seule la part de la couleur dans le trait se calcule encore depuis la valeur (luminance, au build).
  La page Debug et l'impression ne changent pas (`debug/debug.css`, `debug/schema.css`,
  `magie/print.css`, les blocs `@media print` de `classe/page.css`, `race/page.css` et `global/common.css`). Les dérivées sombres des bannières des magies, des classes et des races (`--hero-1`, `--hero-2`) mêlent la couleur au
  noir `#111` d'avant, par le jeton `--fond-banniere` (les magies, passées au noir pur `#000` au lot 2, ont retrouvé leur rendu d'avant au lot 4).
- Tests : `test/palette-css.test.mjs` (familles, noms, valeur de chaque classe égale à celle de sa règle, contraste de 4,5:1, combinaisons des potions,
  seconds rangs, émission par page et par zone, feuilles qui lisent les propriétés des classes ; aucune couleur écrite — hex, fonction de couleur au
  moins un argument écrit, couleur nommée d'une feuille — dans les fichiers propres aux lots faits ni dans aucune règle d'une feuille qui lit
  `var(--couleur…)` ou `var(--mag…)`, ou, dans `fiche.css` et `guide/blocs.css`, les variables qui en sont tirées (`--c`, `--c1`, `--c2`, `--c-texte`,
  `--texte-sur-c`), ou, dans `styles/classe/` et `styles/race/`, celles de la catégorie ou de la nature (`--cla…`, `--rac…`, `--hero-1`, `--hero-2`),
  ou, partout, les jetons du thème des lots faits et le bleu des armes de départ (`--texte-sur-fonce`, `--fond-banniere`, `--depart…`,
  `--defense-ap`, `--defense-am`, `--ombre-fiche`, `--maudit`, `--maudit-texte`, `--maudit-choisi`, `--ombre-encart`), choisie d'après ce qu'elle lit ; depuis le lot des restes, toutes les feuilles de `src/styles/`, hors les blocs du thème de `global/base.css` et ce
  qui est laissé de côté, nommé avec sa raison : `FEUILLES_LAISSEES_DE_COTE` (Debug, `magie/print.css`), `IMPRESSION_LAISSEE_DE_COTE`,
  `REGLES_LAISSEES_DE_COTE` (vide depuis le lot 11, qui y a retiré les cases de tableau ; une exception future s'y nomme), chacune vérifiée encore
  utile ; les cases de tableau (famille, valeurs d'avant, contraste du mélange dans les deux thèmes, classe posée par le plugin, l'aperçu et l'éditeur,
  aller-retour sans classe, aucune couleur écrite dans `global/wiki.css`, `edition/edition.css`, `scripts/edition/guide.mjs`) ; le texte sur chaque aplat `--good` ; les
  jetons des restes dans les trois blocs et leurs contrastes ; le script de la fiche ne
  lit ni ne pose aucune de ces couleurs ; jetons du thème ; poids borné),
  `test/alchimie-couleurs.test.mjs`, `test/ceinture-html.test.mjs`, `test/equipement-html.test.mjs` ; sur le site construit, `test/site-html.test.mjs`
  (sur toute page, aucune couleur de magie, de caractéristique, de posture, d'alignement, de catégorie de classe, de race, de palier, du Mode Hyper,
  neutre, de matériau, des armes de départ, de type d'armure, de poids ni de niveau d'accessoire en style, ni `--niv`, et chaque classe `couleur-…`
  posée existe) et les
  tests de chaque zone (`magies-html`, `races-html`, `classes-html`, `composants-html`, `accessoires-html`, `fiche-html`, `guide-html`, `armes-html`,
  `armures-html`, `equipement-html`, `metiers-html`, `edition-rendu`, `fiche-regles`, `caracteristiques-postures`, `materiaux-couleurs`,
  `boucliers-poids`).

## Pages de magie : un gabarit commun, alimenté par la base

**La carte de `/magies/`** (`components/magie/MagiesConstellation.astro`, CSS `styles/magie/orbit.css`) : une pastille par magie, le nom seul, **sans infobulle**
(demande du propriétaire : le survol ne montre que les relations) ; dense, comme les pastilles de `/classes/` et `/races/` (demande du propriétaire). **Relations au survol** (demandes du propriétaire), sur grand écran seulement : survoler
une magie affiche ses relations, et seulement les siennes, dans sa couleur, d'après la base (`magie_resistance`, `lib/magie-fleches.mjs`) : un trait par magie liée, une **épée** au bout
de la magie contre laquelle l'autre est efficace (sa « Vulnérabilité magique » cite l'autre), un **bouclier** au bout de celle qui résiste à l'autre (sa « Résistance magique » la cite),
une boucle à bouclier pour une magie qui résiste à elle-même. Les deux sens d'une paire sont sur le même trait : dans la base, quand A est efficace contre B, A résiste aussi à B
(épée chez B, bouclier chez A) ; Vide–Espace-Temps et Lumière–Ombre ont deux épées, Arcane–Corruption deux boucliers (testé sur la base). Au repos, aucun trait ; seuls le survol de la souris et le focus au clavier (`:focus-visible`) les affichent, pas le focus laissé par un clic (sinon, au retour arrière, les relations de la magie cliquée restaient affichées). La légende tient sur une ligne ; là où la place manque (menu latéral ouvert, écran de 961 à 1112 px), sur deux, à la même taille de texte (R492).
Disposition du grand écran (1000 × 440) : le Potentiel Illimité, sans relation, au centre (demande du propriétaire) ; les huit magies liées en anneau autour, symétriques gauche–droite
(Vent↔Nécromancie, Feu↔Eau, Terre↔Sang, Glace↔Foudre : la symétrie des relations le permet) ; Corruption–Arcane et Espace-Temps–Vide aux coins du haut, Lumière–Ombre en bas.
Elle est choisie pour qu'**aucun trait ni aucune boucle ne passe sous une autre pastille** et que deux pointes d'une même magie ne se touchent pas : Feu et Eau sont plus bas que Terre
et Sang parce que le trait Feu–Eau passerait sinon sous eux. Pour déplacer une pastille, vérifier ces conditions (`test/magies-html.test.mjs` les contrôle sur le site construit).
Les tailles des pastilles du grand écran sont en unités de la carte (dans le composant, `LARGEUR_PASTILLE` × `HAUTEUR_PASTILLE` : 150 × 48 ; `TAILLES` : 134 de large pour les
éléments, 200 pour le Potentiel Illimité), posées en
`cqw` (`--l`, `--h`) : la géométrie des traits reste juste à toute largeur de carte. Le texte et les marges d'une pastille rétrécissent avec elle sous 57,5rem de carte, sans descendre
sous 12 px, et un mot encore trop long élargit sa pastille au lieu de se couper ; sur un téléphone de moins de 350 px, le texte rétrécit aussi (R493). Chaque pointe s'arrête à 3 unités de sa pastille, prise comme une pilule (extrémités en
demi-cercles) ; deux pointes qui sortent par la même extrémité glissent le long d'elle (l'une au-dessus de l'autre) au lieu d'être repoussées le long de leur trait, loin de la
pastille (défaut signalé par le propriétaire sur Feu et Eau) ; seules celles qui se touchent encore (plus de place pour glisser) sont échelonnées le long de leur trait. Sous 60rem : deux colonnes, les paires côte à côte reliées par leur pointillé (incompatibles ou opposées), sans relations. Cette disposition est de la mise en page,
pas un classement de règle. `test/magies-html.test.mjs` vérifie aussi qu'aucune pastille n'en touche une autre, du téléphone (320 px) au grand écran, et qu'il n'y a plus d'infobulle ;
`test/magie-fleches.test.mjs` teste les relations et leur géométrie.

Les 15 pages de `/magies/<magie>/` ne sont **pas** rendues depuis leur Markdown : `components/magie/MagiePage.astro` (avec `MagieSorts`, `TableauNpm`, `LigneDeSort`, `SortDetail`, `MagieAffinites`) affiche les lignes
des tables typées de la base, lues par `client/src/lib/magies-db.mjs` : `magie`, `magie_resistance`, `etat`, `v_magie_incompatible`, `magie_ethnie_secondaire`, `mode_hyper_effet`,
`sort`, `sort_type`, `sort_mode`, `sort_bonus_maitrise`, `sort_etat`, `etat`, `etat_magie`, `etat_stade`, `invocation`, `invocation_bloc`, `creature`, `caracteristique`, `creature_caracteristique`, `creature_bonus_npm`, `creature_attaque`, `creature_capacite`, `creature_effet`, `amelioration_cadaverique`, `regle_magie`.
Le corps Markdown de la page (fabriqué depuis `data/rows`) ne sert plus qu'à la recherche plein texte et aux `[[liens]]`. Restent lus dans le front matter : le titre, les alias, le statut, et la
section « Disponibilité par race » (`magies_innees` des pages de race, avec l'exception du Nain, voir plus haut) : **une seule liste**, les races qui peuvent l'avoir en magie innée, dans l'ordre figé
`ORDRE_DES_RACES` (l'ancien ordre de `/races/`, qui suit maintenant `race.rang_liste` : réponse du propriétaire « /races/ suit, le reste figé »), sans séparer races pures et hybrides, sans la liste des races qui ne le peuvent pas ni lien vers le tableau de `/races/` (demande du propriétaire). Une page de magie sans ligne dans `magie` (la magie d'exemple) garde le rendu Markdown.

**Pour changer une magie ou un sort, on change la base, pas le `.md` fabriqué** (une modification du `.md` n'a plus d'effet sur ces pages). Aucun importeur ne réécrit encore ces lignes depuis les classeurs :
le changement passe par une migration `data/migrations/NNNN-<nom>.sql` appliquée par `npm run db:migrate` (voir `docs/sql/remplissage.md`). Les notes de cellule d'un sort sont dans sa colonne `remarque`
(la table `note_cellule`, qui n'en était qu'une trace, est retirée : migration 0185, R370). Le tableau des relations de `/magies/` lit aussi les résistances, vulnérabilités et incompatibilités dans la base
(`entriesAvecRelationsDeLaBase`) : les pages de magie et le tableau n'ont qu'une source.

Mise en page (pure forme, jamais de règle ajoutée ; `lib/sort-format.mjs`, testé dans `test/magies-page.test.mjs`) :

- **Bannière** : nom, rôles (supprimés à la 0117, R237 (7) : la liste n’est affichée que si la magie en a), santé et chakra offerts, caractéristique bonus, 4ᵉ barre ; la couleur de chaque magie (`COULEURS`) est un repère visuel sans valeur de règle.
- **Altération d'état liée** (demande du propriétaire) : après la présentation (et l'Explication), avant les résistances, un encart montre l'altération d'état de la magie
  (colonne « Magie Liée » de la « Liste des altérations d'état » : `etat_magie`) : son nom (lien vers sa section), son type et l'effet de chaque stade ; une altération partagée
  (Surcharge Magique : Arcane et Corruption) nomme l'autre magie. Pas d'encart sans altération liée (Potentiel Illimité). `components/magie/MagieEtats.astro`.
- **Résistances et vulnérabilités** (`components/magie/MagieAffinites.astro`) : deux cartes, chacune avec ses magies puis ses altérations d'état ; une magie qui a des
  lignes physiques (`magie_resistance.cible_physique`, décision R174 : le Potentiel Illimité, « Surtension corporelle ») a de plus un groupe « Dégâts physiques » (Estoc, Frappe,
  Taille, dans l'ordre de la fiche : `RESISTANCES_PHYSIQUES` de `lib/fiche-moteur.mjs`, sans lien), suivi une fois de la phrase de la source, telle qu'écrite ; les autres magies
  n'ont pas ce groupe.
- **Capacité Mode Hyper** : un (+) à côté du titre (titre et `aria-label` « Le Mode Hyper ») mène à la page « Le mode hyper » (`guide/le-mode-hyper`),
  qui porte le tableau des effets de toutes les magies (plus de lien en texte). Sur une page de race, le lien « Le Mode Hyper » sous le titre y mène
  aussi. Depuis R187, la « Liste des effets mode hyper » est supprimée et ses renvois visent cette page (`test/magies-html.test.mjs`, `test/races-html.test.mjs`).
- **Aucune virgule dans les données** : une liste devient des pastilles (une par élément), les bonus du D/S (« +8 dégâts, +2AM ») sont un élément par ligne, « 4.0 » s'affiche « 4 », les précisions entre
  parenthèses passent en petit (parenthèses gardées), un coût qui écrirait encore deux coûts en une case (« 5 + 1 âme ») serait séparé en coût et supplément (il n'y en a plus : décisions R105, R106), les types et les marques (IC, imparable, inesquivable) sont des pastilles.
  Le texte des cellules n'est jamais réécrit.
- **Coût et coût secondaire** (décisions R105 et R106, migrations `0063-cout-secondaire` et `0065-couts-des-sorts-tranches`) : « Coût » (`sort.cout_brut`) n'a que le chakra, un nombre
  avec son expression de NM (lecture qui attend la confirmation du propriétaire : `docs/sql/a-valider.md`, S1), « X » (au choix), « 0 » pour un sort qui n'en consomme pas, « N/A » pour
  un coût qui n'est pas un nombre de chakra ; « Coût secondaire » (`sort.cout_secondaire`) le second coût (âmes, Sang, « 20% PV », « 5% santé par tour », « 25% Chakra maximum ») ou une
  précision du coût (R106 : la canalisation, « Par tour », « Par tour et par cible », « Par jour » ; « Pour 1 barrière », « Par taille créée », « Par NPM de la créature invoquée »).
  **Il n'a pas de colonne** (demande du propriétaire, R106) : il s'écrit juste sous le coût, dans la même case, en plus petit et plus discret, comme sur la fiche de personnage, et rien
  quand le sort n'en a pas. Le classeur les écrivait en une case (« 3 + 1 Sang », « 3xN/tour ») : `lib/sort-cout.mjs#repartirLeCout` (0063), puis les réponses du propriétaire (0065,
  registre `.json`) ; le corps Markdown de la page, la fiche en tableur et le coût d'invocation d'une créature du bestiaire les gardent en une case (`coutEnUneCase` : « 3 + 1 Sang »,
  « 3 par tour et par cible », le coût secondaire seul pour un coût « 0 » ou « N/A »). Sur le site de dev, les deux se modifient, chacun dans sa saisie (celle du coût secondaire
  même vide) ; le service refuse un second coût dans « Coût » (il dit où l'écrire) et une expression de NM dans « Coût secondaire » (`sort_bonus_maitrise` n'a pas de champ pour elle).
- **Sorts communs, puis deux spécialisations** (R236 (1), `components/magie/MagieSorts.astro`, `SortsDeSpecialisation.astro`, `lib/sort-format.mjs#sortsParSpecialisation`) : sous « Sorts », d'abord
  « Sorts communs » (les sorts sans spécialisation, `specialisationId` nul : NPM 1 et 2), puis la section de chacune des deux spécialisations de la magie, dans l'ordre 1, 2 :
  son nom **tel que la base l'écrit, en capitales** (aucun `text-transform`, comme les spécialités des classes), sa description et sa remarque (`magie_specialisation`, modifiables sur le site de dev ;
  un cadre vide est caché en lecture), puis ses sorts, un tableau par NPM (les deux spécialisations ont chacune leur NPM 3 : identifiants `#npm-<spécialisation>-<NPM>`, `#specialisation-<spécialisation>`) ; `<spécialisation>` est **l'ancre figée** : le segment de l'identifiant après `#specialisation:`
  (`lib/sort-format.mjs#ancreDeSpecialisation`), jamais le nom ni `nom_cle`, que le service recalcule au renommage (« Identifiants figés, adresses qui suivent »).
  Les deux spécialisations sont **côte à côte** (R245 (2), classeur : une colonne chacune, `div.specialisations` ; l'une sous l'autre sous 72rem).
  **Zone élargie** (R247 (3), « Elargir la zone sur les cotés pour remplir les espace vides ») : à partir de 72rem, une page qui a des spécialisations (page d'une magie, Potentiel Illimité)
  occupe toute la largeur de la fenêtre, au lieu de rester centrée (`.magie-cadre--large`, posée par `MagiePage.astro` ; `main` jusqu'à `--max-magie-large`, 120rem) ;
  Les autres pages ne changent pas. Dans ce mode, les tableaux sont resserrés (marges des cellules, largeurs minimales du nom et des dégâts levées),
  aucune colonne retirée, police inchangée ; là où ils ne tiennent plus, ils changent de forme (« Largeur », R496, plus bas). Sous 72rem et à l'impression : une colonne, mise en page d'avant.
  **Infobulle sur le titre de chacune** (R245 (1), MAJ-A5, MAJ-A6) : les deux phrases de la règle « CHOSES A SAVOIR » (`regle_magie` `magies#regle:choses-a-savoir`) sur la Super-magie et sur le choix
  des bi-magie, découpées dans la cellule (`lib/sort-format.mjs#phrasesDesSpecialisations` : les puces qui parlent de « super-magie » ou de « bi-magie », mot pour mot), avec le mécanisme de la règle du
  NPM 5 (`Info.astro`) ; les autres phrases ne s'affichent pas. **Chaque onglet du Potentiel Illimité** reprend la même disposition (R249) : deux spécialisations côte à côte dans
  `div.specialisations`, zone élargie, même infobulle sur chaque titre ; la règle du niveau 5 n'y paraît que s'il y a un tableau de niveau 5 (le plafond de la base n'en laisse pas).
  Le nombre de sorts n'est écrit nulle part dans le code : il vient de la base. Le Potentiel Illimité n'a pas de spécialisation à lui.
- **Un tableau par niveau de puissance magique (NPM)** : Nom, Type, Coût (le coût secondaire dessous), Portée, Zone, D/S, une ligne par sort ; **pas de colonne Maîtrise**. Un seul gabarit pour tous les tableaux de sorts du site,
  `components/magie/TableauNpm.astro` (une magie, un NPM ; une ligne : `LigneDeSort.astro` ; le comportement au clic : `SortsInteractifs.astro`, une fois par page). Le bonus de niveau de maîtrise (NM, `sort_bonus_maitrise`, voir « Niveaux de maîtrise »
  ci-dessous) qu'une cellule de Coût, Portée, Zone ou D/S écrit entre parenthèses est une **pastille à sa place, à côté de la valeur** (« 55 » puis la pastille « -5/NM », « 5d6 [+3/NM] dégâts sonores » ;
  `marquerBonus` de `lib/sort-maitrise.mjs`). La colonne Type montre les types (`sort_type`), le **mode** de base (`sort_mode` : IC, imparable, inesquivable) puis, en pastille, le mode qui dépend d'un NM (« IC pour 3 NM »).
  **Largeur** (décision R496) : les six colonnes se voient toutes, sans défiler, de la tablette au grand écran (un téléphone montre des cartes, qui ne cachent rien non plus sur le plus étroit ou
  avec un texte agrandi, R497). `lib/sorts-tableau.mjs#placeDesSorts` estime d'après leurs mots la largeur que demandent les tableaux d'un groupe (les sorts communs ; les deux spécialisations) : plus étroits, ils passent
  tous le Type sous le Nom, puis chaque sort sur trois rangs. En mode modification, ils défilent.
  Les bonus écrits dans les effets ou la remarque restent dans leur texte, dans le panneau du sort.
  La **règle spéciale d'un niveau** (`regle_magie`, « Règle spéciale pour sort niveau 5 ») est dans l'infobulle de la pastille « i » du titre du tableau concerné, pas sous le tableau. Pas de légende sur la page.
- **Un clic sur la ligne** (ou `#sort-<slug>` dans l'adresse) **ouvre juste en dessous un panneau** : un seul cadre « **Effets** » qui contient le texte des effets secondaires (`sort.effets`), puis, à la ligne, la remarque du classeur (`sort.remarque`,
  la note de cellule) et le texte du sort de niveau 5 (`sort.texte_niveau5`) sans intitulé propre. Les **altérations d'état** repérées dans le texte (`sort_etat`, un index dérivé du texte, non exhaustif) sont des **pastilles placées dans le texte**,
  sur le mot de la source, pas une liste à part ; chacune renvoie à sa section de `/regles/liste-des-alterations-d-etat/` et a une **infobulle** (type, magie liée, effet de chaque stade ; le stade cité est mis en avant : `etat`, `etat_magie`, `etat_stade`).
  Les mêmes infobulles servent aux altérations d'état des résistances et vulnérabilités de la magie. Pas de source citée, pas de liste des créatures qui lancent le sort.
  Quand le sort a **ses propres règles**, un bloc dédié : pour une invocation (Animation de mort, Appel aux Golems, Marionnette de l'ombre) les règles de l'onglet de l'invocation (**repliées** par défaut, dans un `<details>`), la liste des créatures invoquées par bloc. **La carte du bestiaire d'une créature est son infobulle** (demande du propriétaire : « La carte sera à garder et servirait de tooltip
  dans leur correspondance dans les tableaux des magies et leurs sorts associés ») : au survol, au focus clavier ou au toucher de son nom (un bouton, dans la liste des créatures et dans les effets « Manteau noir » de la Marionnette de l'ombre),
  la carte entière (`components/bestiaire/CarteInvoquee.astro` en mode `bulle` : sans lien ni bouton ni identifiant, CSS commun `styles/bestiaire/carte.css`) s'ouvre à côté du nom (`data-placement="cote"`), sinon dessous ou dessus comme les autres bulles,
  sa hauteur bornée à l'espace qui reste pour ne pas cacher le nom ; plus haute que sa place, elle défile (molette, ou au clavier les flèches, pages, début et fin tant que le nom a le focus) ; un clic dedans ne la ferme pas.
  Au toucher, elle couvre presque l'écran d'un téléphone : un appui dedans la referme (`data-fermer-au-toucher`), et le nom n'est jamais un lien (le second appui tomberait sur la carte). Une carte par créature et par page (dans `.cartes-creatures`, après les tableaux de sorts, avant « Disponibilité par race »), y compris dans les onglets du Potentiel Illimité ;
  le nom est sur la couleur de sa magie (de la marge du bloc, sinon celle du sort), en dégradé quand il en a deux (la classe de la première et la classe de second rang de la seconde, `creature__bouton--magie`), sans lien « Bestiaire » à côté (demandes du propriétaire). Sans JavaScript, les panneaux des sorts et la règle du NPM 5 sont affichés, la carte reste cachée et l'attribut `title` du nom en donne les valeurs (santé, chakra, barrière, défense, vitesse, dégâts) ;
  les règles d'invocation et l'annexe restent dans leur `<details>` replié.
  **NPM des cartes** (décision R130) : au-dessus de la liste des créatures d'un sort d'invocation dont une carte change avec le NPM (golems, non-morts), un
  curseur « Cartes au NPM » (caché sans JavaScript) pose `data-npm` sur toutes les cartes de la page qui changent avec lui (une bulle par créature et par
  page : tous les curseurs de la page vont ensemble, script de `SortsInteractifs.astro`) ; la carte montre alors ses valeurs à ce NPM (voir `docs/bestiaire.md`).
  **Amélioration cadavérique** : le tableau des améliorations, la table `amelioration_cadaverique` et la branche « tableau » du sacrifice sont retirés (R237 (7),
  migration 0117) ; `invocation.tableau_titre` et `tableau_sort_id` sont retirés (migration 0144). Reste l'effet « Manteau noir » (`creature_effet.sort_id`).
  **Spécialisations** (R236 (1), migration 0117) : `chargerMagies` donne à chaque magie `specialisations` (`magie_specialisation`, ordre 1 puis 2, `nom` tel qu'écrit,
  `description` et `remarque` en blocs, `descriptionBrute`, `remarqueBrute` ; vide pour le Potentiel Illimité) et à chaque sort `specialisationId` (NPM 3 à 5, sinon `null`).
- **Infobulles** (`components/Infobulles.astro`, commun à tout le site, `Info.astro`, `EtatPastille.astro` ; habillage `styles/global/infobulles.css`) : au survol (la bulle reste ouverte quand le pointeur passe dessus), au focus clavier (Échap ferme la bulle seule, pas le panneau du sort) ou au toucher (un premier appui ouvre la bulle,
  un second suit le lien d'une pastille d'état), en position fixe près du déclencheur, bornée à l'écran (le tableau défile et couperait une bulle absolue) ; sans JavaScript l'attribut `title` du déclencheur donne le même contenu en texte simple. La bulle n'est faite que
  d'éléments « en ligne » (`<span>`) : une pastille est posée dans un paragraphe, où un bloc fermerait le `<p>` et ferait fuir le contenu de la bulle (`test/magies-html.test.mjs` le vérifie sur le site construit, ainsi que le câblage `aria-*`) ;
  une bulle à champs (`data-bulle-champs`, `role="dialog"` : seule la bulle d'un choix du tiroir de la fiche, `docs/character-generator.md`) reste ouverte tant que le focus est dans la bulle ou sur son déclencheur (qui porte `aria-expanded`), et Échap, le focus dans la bulle, rend le focus au déclencheur ; les autres bulles n'en changent pas ;
  seule exception, la carte d'une créature invoquée (`<div class="bulle bulle--carte">`), posée hors de tout paragraphe, après les tableaux de sorts.
  Avec JavaScript, **jamais l'infobulle du navigateur** (demande du propriétaire) : tout attribut `title` du site, écrit dans la page ou posé par un script, est
  aussitôt déplacé dans `data-infobulle` et s'affiche dans la bulle habillée (voir le skill `ui-infobulles`).
- **Potentiel Illimité** : il n'a pas de sorts à lui (« cette magie pioche ses sorts dans toutes les magies existantes », bloc « Explication » de son onglet). À la place de la
  section des sorts, sa page montre **« Sorts des autres magies » : 14 onglets, un par autre magie**, dans l'ordre du classeur et dans sa couleur (`components/magie/SortsDuPotentiel.astro`,
  `lib/potentiel-illimite.mjs`, CSS `styles/magie/potentiel.css` inséré en `?raw` sur cette page seulement). Chaque onglet reprend **les sorts de cette magie du NPM 1 au NPM 4**, rangés comme sur sa page : « Sorts communs » puis ses deux spécialisations, dont le Potentiel Illimité peut prendre n'importe quel sort dans la limite de son NPM (R236 (7)) (demande
  du propriétaire ; décision R188 : le plafond est en données, `npmMaxDuPotentiel`, lu dans `chargerMagies` (`npmPlafondAvecDon`) : celui de sa magie,
  `magie_npm_plafond`, 3 d'après l'Explication, relevé par le don de niveau 20 de l'Archimage, sa classe unique, « Semi-complet », `capacite_npm_plafond`, 4 ;
  la fiche applique le même plafond, `npmDesSorts`) avec le gabarit `TableauNpm` (le nombre de sorts par NPM vient de la base : une spécialisation que la limite de NPM vide n'est pas montrée) : mêmes lignes et mêmes panneaux que sur la page de la magie, dont le titre de l'onglet est le lien. Les identifiants y sont
  préfixés du nom court de la magie (`magie.nom_cle`) : `#sort-feu-boule-de-feu`, `#npm-feu-1`, `#npm-feu-volcan-3`, `#sorts-feu` (l'onglet), car deux magies peuvent avoir un sort du même nom ; une adresse vers un sort
  ouvre son onglet puis le sort ; pas de texte d'aide au-dessus des onglets. Les onglets (script commun avec les spécialités des pages de classe : `components/Onglets.astro`) suivent le motif « tabs » de l'ARIA ; sans JavaScript et à
  l'impression, les 14 magies se suivent, chacune sous son titre. `test/potentiel-illimite.test.mjs` et `test/magies-html.test.mjs` (site construit) le vérifient.
- **Sources** : ni « Source : … » dans le panneau d'un sort, ni section « Sources » en pied de page des pages de magie (`sources:` reste dans le front matter pour la traçabilité).
- **Chaque élément renvoie à sa page** : magie → page de la magie, altération d'état → sa section de `/regles/liste-des-alterations-d-etat/` (l'ancre figée de son intertitre, tirée de l'id de l'état et
  jamais de son nom : `## Brûlure {#brulure}` pour `…#etat:brulure`, `lib/magies-db.mjs#ancreDeLEtat` ; « Ancres figées des intertitres » plus bas ;
  `test/etat-ancre.test.mjs`), créature ou invocation → page du bestiaire, race → page de la race.
- `Résistances` et `Vulnérabilités` = `magie_resistance` (cibles « magie » et « état », écriture de la source sur la pastille), `Magie non compatible` = `v_magie_incompatible` (relation symétrique)
  **sans le Potentiel Illimité**, cité dans aucun bloc (il est incompatible avec toutes) ; une magie **mono-magie** (`magie.mono_magie` : Potentiel Illimité, Corruption) affiche à la place
  « Mono-magie uniquement », puis « Excepté pour » et les ethnies de `magie_ethnie_secondaire` (Elfe Noir Charbon, Felfe Noir pour la Corruption) ; décision R15, `lib/magie-non-compatible.mjs`.
  La phrase libre `magie.incompatibilite_note` (celle de la Corruption) reste dans la base comme trace.
- Le CSS de ces pages est dans `client/src/styles/magie/` (`base.css`, `page.css`, `sorts.css`…), injecté par `MagiePage.astro` seulement (`?raw`) : le mettre dans `global.css` alourdirait les 1 500 autres pages (et chacune des pages de la version portable).

## Pages de race : un gabarit commun, alimenté par la base

Les 27 pages de `/races/<race>/` sont rendues comme les pages de magie : `components/race/RacePage.astro` (avec `RaceRelations.astro`) affiche les lignes des tables
typées lues par `client/src/lib/races-db.mjs`, jamais le Markdown. **Aucun tableau Markdown** : ce qui était un tableau dans la page (valeurs de départ, tableau du Drakos ou du Mort-vivant,
écarts) est une table de la base, rendue en tuiles, en cartes ou en vrai tableau HTML.

- **Contenu de l'onglet** (migration `0007-races-onglet`, décision R13) : les colonnes de `race` (migration `0163` : l'ancienne table `race_onglet` y est fondue ; description générale, histoire, description, valeurs de départ, avantages, inconvénients, don de base),
  `race_don` (un don par ethnie du tableau de l'onglet, ou le don unique de la race ; la note de cellule d'un don est dans `remarque`), `race_don_tableau_colonne` / `_ligne` / `_cellule`
  (le tableau en panneaux du Drakos et du Mort-vivant, qui montre toutes ses colonnes à toute largeur, décision R497 : là où il ne tient pas, chaque valeur sous le nom de sa colonne ;
  `RacePage.astro` estime la largeur qu'il demande d'après ses mots), `mode_hyper_effet` version `onglet_race` (avec le nom de la capacité, colonne `nom`). Les lignes ont été tirées des pages par
  `tools/db/races_onglet.py`, qui réécrit chaque section avec le code de l'importeur et exige la page à l'identique (`--verifier` le refait ; `test/races-onglet.test.mjs` le lance).
- **Matrice de la fiche** (décision R8) : magies innées (`race_magie`), sauf quand l'onglet limite lui-même la magie innée :
  `race_magie.rang_onglet` prime (migration `0162` ; vue `v_race_magie_innee` ; « en inné uniquement » : le Nain, décision R11, et les 13 races hybrides, dont la liste est celle de la matrice). Le test vérifie que la liste affichée est celle de `magies_innees`
  (pages de magie, tableau de `/races/`).
- **Race pure ou hybride** : la classe raciale est la classe « Hybride Animal » qui porte le nom de la race (même règle que `lib/race-kinds.mjs`, vérifiée par le test).
- **Retirés** : la section « Écarts avec la fiche de personnage V15.2.2 », les « Sous-races et origines » et les valeurs de la fiche (AP, AM, « Divers », restrictions), la section « Sources », et la liste des
  classes accessibles (demande du propriétaire : `race_classe` reste dans la base, mais seule la classe raciale d'une race hybride est citée, dans le bandeau).
- **Relations avec les autres peuples** (`peuple`, `relation_peuple`, vue `v_regard_peuple` ; `lib/race-relations.mjs`, testé dans `test/race-relations.test.mjs`) : **décision R12**, la case (ligne A, colonne B)
  de l'onglet « Relation entre les races » dit comment A voit B. Deux lectures, chacune en listes par niveau, de « Alliée » à « Ennemie » : comment les peuples de la race voient les autres (ouverte),
  comment les autres les voient (repliée). **On ne regroupe jamais deux peuples dont les relations diffèrent** (demande du propriétaire) : les peuples de la race au regard identique partagent un bloc,
  sinon chacun a le sien (Elfe Noir Charbon et Elfe Noir Salé côte à côte) ; dans un niveau, une autre race n'est citée d'un seul nom que si tous ses peuples y sont, sinon chacun de ses peuples est cité
  à son propre niveau (« Humain » suivi de « Central · Désertique »). Les relations entre peuples d'une même race sont dans une petite matrice (« Entre ses peuples » : en ligne le peuple qui voit, en colonne le peuple vu),
  qui montre tous les regards à toute largeur (décision R489, 2026-12-26) : un tableau là où il tient, ses noms de colonne passant à la ligne s'il le faut ;
  sinon, une fiche par peuple qui voit (« X voit… ») et une tuile par peuple vu, à son nom (`data-label`) et à la couleur de son niveau. La largeur qu'il lui
  faut suit son nombre de peuples (`--place` de `styles/race/relations.css`). En mode modification, elle garde son tableau, qui défile de côté. Une race sans peuple dans l'onglet (Anansi, Farfadet, Goleois) le dit.
- **Menu latéral de toutes les races** (demande du propriétaire : « comme pour chronologie, et les bases, un menu latéral qui récapitule toutes les races sur le menu d'une race ouverte » ; R321, étape 2 de l'imbrication des menus de page) :
  les races sont les **sous-entrées de « Les races » du menu latéral du site** (`lib/menu-sous-entrees.mjs`, posées par `layouts/Base.astro` sur toutes les pages ; l'ancien `MenuDesRaces.astro`, sa feuille et les classes `lateral*` n'existent plus). « Les races » garde son lien (le mot-clé : couleur, icône, infobulle) et un petit chevron déplie les races ; repliées partout, ouverte d'office sur une page de race. Les races de `/races/` dans le même ordre (`groupRaces` : pures puis hybrides, chaque groupe dans l'ordre de `race.rang_liste`),
  en une seule liste sans titre de groupe (réponse du propriétaire : « Une seule liste »), la race ouverte marquée (`aria-current="page"`). Sous 56rem, c'est le tiroir du menu du site.
  Chaque race y porte son id, son rang et son groupe (`data-ed-entree`, `data-ed-rang`, `data-ed-groupe`, la liste `data-ed-menu="races"`) : sur le site de dev, elle se réordonne par glisser-déposer dans le menu du site, une race dans son groupe (les pages des Règles, ci-dessous : « Les pages du guide »).
- **Encart « Informations générales »** (demande du propriétaire ; migration `0202`) : au-dessus de l'encadré « Description » (sur une colonne, en haut, avant le texte) :
  noms au masculin, au féminin, au pluriel et note, tailles et poids (`race_mensuration` : minimum, moyenne et maximum, communs, femelle ou mâle ; `lib/race-informations.mjs`), espérance de vie, culture de référence,
  puis un texte libre. Rien n'est déduit ; un champ vide ne s'affiche pas, ni l'encart quand tout l'est, sauf en mode modification, d'où tout se saisit (`scripts/edition/races.mjs` pour les tailles et les poids).
- Le CSS est dans `client/src/styles/race/`, injecté par `RacePage.astro` (`?raw`) seulement, comme celui des magies (le menu de la page n'existe plus : R321). `test/races-html.test.mjs` contrôle le site construit (la CI le lance après le build).

**Pour changer une race, on change la base** (une migration `data/migrations/NNNN-<nom>.sql`, voir `docs/sql/remplissage.md`) : modifier le `.md` fabriqué n'a plus d'effet sur la page.

## Liste des classes (`/classes/`)

**Cinq colonnes côte à côte** (demande du propriétaire), une par catégorie, dans cet ordre : **Physiques Mêlée**, **Physiques Distance**, **Magiques**, **Raciales**, **Spéciales**
(`lib/class-groups.mjs`, testé ; `components/classes/ClassesPastilles.astro`, CSS `styles/classe/liste.css`). Chaque classe est une **pastille sur le modèle de la carte des magies**
(demande du propriétaire : plus de tableau) : pilule bordée et teintée de la couleur de sa catégorie, point de couleur, nom en gras, légère élévation au survol ; les titres des
colonnes partagent une même rangée (sous-grille), si bien que leurs soulignements restent alignés quand un titre passe à la ligne. La catégorie vient du tag posé par l'import (intitulé du Sommaire du classeur) :
« Classe Physique Corps à Corps », « Classe Physique Distance », « Classe Magique », « Classe Hybride Animal » (raciales), « Classe Hybride » et « Classe spéciale » (spéciales : Flagelleur, Archimage, Parleur).
Le Parleur est en « Classe spéciale » dans la base (décision R238 (3), migration 0119 : plus d'exception dans `class-groups.mjs`) ; une classe sans catégorie reconnue va dans « Non classées », sous « Spéciales ».
Chaque colonne prend la couleur de sa catégorie (celle des pages de classe), par la classe de la catégorie (`couleur-classe-<clé>`, famille `classe` de la palette, émise par la page), jamais un style ; le nom d'une classe est son titre : **« (classe) » est supprimé de partout, base comprise** (demande du propriétaire, migration `0009-classes-sans-suffixe`),
une classe raciale porte le nom de sa race (« Kitsune », page `classes/kitsune`) ; le mot-clé d'une classe raciale homonyme de sa race s'écrit lui
aussi « Kitsune », avec la catégorie Classe (décision R232 (4), qui remplace R191 : plus de « Kitsune (classe) », sur aucune page) ; leurs clés,
« kitsune-race » et « kitsune-classe », les distinguent dans les balises et les adresses ;
le résumé de la page (`summary`) est dans une **infobulle** (`components/Infobulles.astro` : survol, focus clavier, premier appui au toucher puis le second suit le lien ; `title` sans JavaScript).
Sur un écran étroit, les colonnes passent à la ligne. Le fil d'Ariane d'une classe mène à sa colonne (`/classes/#raciales`…).

## Métiers (`/metiers/`) : un tableau, pas de page par métier

Un seul **long tableau** (demande du propriétaire), à l'image des tableaux de sorts : une ligne par métier de la table `metier`, par ordre alphabétique, en cinq colonnes :
- **Nom** ;
- **Bonus** (décisions R33, R37) : un rang de `metier_bonus` par ligne ; chaque compétence que le bonus augmente (`competence_id` : son Acquis) est une **pastille dans la couleur
  de sa caractéristique**, un attribut (`attribut` : l'initiative « +1 INI », la vitesse, la vitesse de nage) une pastille neutre, les options d'un choix reliées par « ou » (le choix se fait dans la fiche) ; un bonus
  qui ne vise ni l'une ni l'autre (« +1AP donné par les armures… », « Peut avoir un faucon ») reste son texte, en italique : il n'a pas d'effet automatique sur la fiche ;
- **Artisanat** (décision R34) : le texte libre de ce que le métier fabrique (« — » s'il ne fabrique rien) ;
- **Caractéristiques** : les deux caractéristiques de la compétence d'artisanat (`test_carac_1_id`, `test_carac_2_id`), en pastilles ; la compétence vaut 10 × chacune
  (constante `metier.artisanat_par_point_caracteristique`, page « Règles des métiers ») ;
- **Équipement supplémentaire** (décision R35) : les objets de départ (`metier_objet_depart`), un par puce, les options d'un choix reliées par « ou » ; un objet du
  glossaire des inventaires de départ a sa description en infobulle.

Les cellules sont les rendus de `lib/edition-rendu.mjs` (`metier-bonus`, `metier-artisanat`, `metier-carac`, `metier-equipement`), ceux que le mode modification réécrit après un
enregistrement : un seul HTML (`test/edition-rendu.test.mjs` le vérifie sur le site construit). Cliquer sur un métier ouvre sous sa ligne sa **description** (et son « Avantage
possible », sauf s'il se réduit à « … ») ; sans JavaScript, tout est affiché (`lib/metiers.mjs#chargerMetiers`, `contexteDesMetiers`, `components/metier/MetiersTableau.astro`,
CSS `styles/metier/tableau.css` inséré en `?raw`).

**Largeur** (décision R497) : le tableau montre ses cinq colonnes à toute largeur. Là où elles ne tiennent pas, sur une tablette, un métier passe sur deux rangs à droite de
son nom (bonus et artisanat, puis caractéristiques et équipement supplémentaire), l'en-tête et ses boutons de tri de même. Un téléphone montre des cartes.

**Champs et liens** (`lib/metier-champs.mjs`, rejoué sur toute la base par `test/metier-champs.test.mjs`) : « Bonus » se découpe sur « , » (rangs) et « OU » (options), et un nom de
compétence (casse et accents ignorés) la lie ; « +N% dans une compétence sociale au choix » donne une option par compétence de la caractéristique nommée. « Équipement
supplémentaire » se découpe comme l'inventaire de départ d'une classe (« , » puis « OU » ; « (xN) » = la quantité, `objetDInventaire`). Sur le site de dev, l'artisanat se
modifie en trois champs (texte, caractéristique 1, caractéristique 2) ; « Artisanat possible » (`artisanat_brut`, que la page du métier écrit) en est recalculé, son crochet
gardant l'écriture de la source tant que ses caractéristiques ne changent pas.

**Filtres et tri** (demande du propriétaire) : au-dessus du tableau, un filtre par colonne (texte cherché sans accents ni casse) ; un clic sur l'en-tête
d'une colonne la trie (puis à l'envers) ; filtres et tri sont dans l'adresse (`?nom=…&tri=bonus`), pour partager une recherche (`lib/metiers-tri.mjs`, testé).
Sur le site de dev, un métier s'ajoute, se modifie ou se supprime depuis le tableau (`docs/serveur.md`, « Édition »).

**Les métiers n'ont plus de page à eux** : les pages `metiers/<slug>` restent dans la base et dans les `.md` fabriqués (recherche, mots-clés, `[[liens]]`), mais aucune route n'est construite
et **tout lien vers un métier mène à sa ligne** (`[[Forgeron]]` → `/metiers/#metier-forgeron`, qui ouvre la description) : `lib/metiers.mjs#cheminDePage`, utilisé par `entryHref`, `pageHref`,
le plugin des `[[liens]]`, l'index de recherche et l'onglet DB. Seule « Règles des métiers » (`PAGE_DES_REGLES`, sans ligne dans `metier`) garde sa page, citée au-dessus du tableau.
`test/metiers.test.mjs` vérifie que les autres pages du type sont exactement les lignes de `metier` ; `test/metiers-html.test.mjs` contrôle le site construit (CI après le build).

## Bestiaire (`/bestiaire/`) : deux tableaux filtrables

Les monstres du Google Doc « Bestiaire 2.0 » et, à part, les créatures invoquées : un onglet chacun, avec recherche et filtres à cases ; un grand tableau
trié par en-tête pour les monstres, trois tableaux dépliables (un par invocation) pour les créatures invoquées ; la carte d'une ligne (ou d'une case) à
côté ; rendus depuis les tables (`lib/bestiaire-db.mjs`), jamais depuis un Markdown. Les monstres n'ont pas de page.
La page, l'extraction du doc et les questions en attente : [`bestiaire.md`](bestiaire.md).
La carte d'une créature invoquée réunit en une seule liste les résistances de ses magies (« Élémentaire ») : deux résistances à la même magie font une grande résistance, deux
vulnérabilités une grande vulnérabilité, une résistance et une vulnérabilité s'annulent (R471 (1), la règle R85 des personnages ; `defensesElementaires`).

## Chronologie (`/chronologie/`) : une page par événement daté

Les événements que datent le Codex et les pages de race, une page chacun, ouverte à droite d'une frise verticale en dégradé (date à gauche de la barre, titre à droite) ; deux chevrons, Haut et Bas, passent au précédent ou au suivant ; rendus depuis les tables
`evenement`, `evenement_extrait`, `categorie_chronologie` et `evenement_categorie` (`lib/chronologie-db.mjs`), jamais depuis un Markdown : un événement n'a pas de page du wiki. À l'import,
ses descriptions ont été **copiées** des pages (registre `tools/chronologie/evenements.json`, aujourd'hui la trace de l'import) ; depuis, elles se modifient
sur le site de dev, avec la date, le titre, le lien de chaque description et les catégories (plusieurs par événement ; sans catégorie, « Sans catégorie
(à trier) », sur le site de dev seulement) ; la frise se filtre par catégorie (une à la fois).
Règles de sélection et questions en attente : [`chronologie.md`](chronologie.md).
## Équipement (rubrique du menu) : cinq pages, armes, armures, boucliers, ceinture et accessoires

Demandes du propriétaire du 2026-10-29 : « Entre le nouvellement créé "Personnage" et "Espace Joueur" il faudra un nouveau menu : "Equipement" Dedans tu
y déplacera les pages "Armes, Armures, Bouclier, Ceinture, Accessoire" en les sortant du sous-menu "Equipement" le remettant à nouveau dans un sous-menu
dédié. Il faudra aussi y déplacer les sous-menu "Artisanat" et "Livres & parchemins". » ; « Le sous-menu "pièce élémentaire" et sa page associé seront
supprimées. » ; ses réponses : « Cinq pages séparées », libellés « Comme les onglets (pluriel) », et pour les Pièces élémentaires « Fusionner dans Armes
et Armures ». Du 2026-10-16 au 2026-10-29, ces cinq pages étaient les onglets d'une seule page « Équipement », `/ressources/equipement/` (« J'aimerai
fusionner "Armes" et "Armures" dans un seule onglet : "Equipement" » ; « J'aimerai rajouter un 5 onglet pour y déplacer les accessoires » ; puis
« renommer l'onglet en "Ceinture" et le mettre dans les onglets de équipement »).

Au menu, la rubrique **Équipement** a une entrée par page (libellé et adresse de `lib/equipement.mjs#PAGES_DE_L_EQUIPEMENT`), puis Artisanat, Livres &
Parchemins et **Autres** : la liste de toutes les pages de ressources, `/ressources/` (`pages/[type]/index.astro`). Réponse du propriétaire du 2026-10-29
sur les pages `/ressources/…` hors menu : « Famillier devrai être dans Personnage, Le reste dans equipement (sous menu-autres pour commencer) » (sic) :
Familiers (`/ressources/familiers/`) est une entrée de la rubrique Personnages (R385 ; « Le Jeu » avant) et ouvre Personnages ; toute autre page `/ressources/…` ouvre
les Ressources (`lib/nav.mjs`, plus long début d'adresse ; R319). Chaque page est rendue depuis la base, sans page du wiki, dans le cadre commun
`components/equipement/EquipementPage.astro` (titre `h1#titre-<id>`, `components/Onglets.astro` posé une fois, `styles/equipement/equipement.css`) ;
ses règles sont rendues par `lib/equipement-rendu.ts` :

| Page (menu) | Adresse (identifiant figé : celle d'avant la page « Équipement ») | Fichier | Page du wiki servie | Contenu |
| --- | --- | --- | --- | --- |
| Armes | `/ressources/armes/` | `src/pages/ressources/armes.astro` | `ressources/armes` | « Armes » ci-dessous (`components/armes/ArmesPage.astro`), puis le texte des Pièces élémentaires qui touche les armes |
| Armures | `/ressources/armures/` | `src/pages/ressources/armures.astro` | `ressources/armures` | « Armures et boucliers » ci-dessous (`components/armures/ArmuresPage.astro`, vue `armures`), puis le texte des Pièces élémentaires qui touche les armures et les vêtements |
| Boucliers | `/ressources/bouclier/` | `src/pages/ressources/bouclier.astro` | `ressources/bouclier` | idem, vue `boucliers` |
| Ceinture | `/ressources/objets-a-la-ceinture/` | `src/pages/ressources/objets-a-la-ceinture.astro` | aucune ; son sous-onglet Bâtons magiques (`#batons-magiques`) sert `ressources/baton-magique` | « Ceinture » ci-dessous (`components/ceinture/CeinturePanneau.astro`) : trois sous-onglets, Consommables, Carquois, Bâtons magiques |
| Accessoires | `/ressources/accessoires/` | `src/pages/ressources/accessoires.astro` | `ressources/accessoires` | « Accessoires » ci-dessous (`components/accessoires/AccessoiresPage.astro`) |

- Le contenu de chaque page est dans un `section.equipement-panneau#<id>` (`armes`, `armures`, `boucliers`, `ceinture`, `accessoires`), l'id de son
  panneau de règles ; plus de barre d'onglets de page.
- Les pages du wiki servies (`lib/equipement.mjs#PAGES_SERVIES_PAR_L_EQUIPEMENT`) et la page « Pièces élémentaires » **ne sont pas construites par la
  route du wiki** (`lib/metiers.mjs#pageSansAdresse`) : elles restent dans la base (recherche, `[[liens]]`, contexte des liens de leur panneau de règles ;
  les armes et armures élémentaires citent « Pièces élémentaires ») ; leurs liens mènent à la page qui les sert (`adresseDePage`,
  `lib/equipement.mjs#ADRESSES_DES_PAGES_SERVIES` : « Bâton magique » → `/ressources/objets-a-la-ceinture/#batons-magiques`, « Pièces élémentaires » →
  `/ressources/armes/#pieces-elementaires`).
- **Anciennes adresses** (page 404, la requête gardée) : `/ressources/equipement/` mène à la page de son ancre (un ancien onglet, `#armes`…, mène à sa
  page sans ancre ; un élément, `#famille-bombes`, `#bouclier-ecu-fer`, `#batons-magiques`, `#objets-huile`, `#effets-…`, à la page qui le contient, l'ancre
  gardée), sinon de son premier paramètre (`?arme=`, `?forme=`, `?materiau1=`, `?emplacement=`…), sinon Armes ; `/ressources/pieces-elementaires/` mène
  à la section « Pièces élémentaires » de la page Armes (ses anciennes ancres : à la famille d'armes, aux améliorations, ou à la section de la page
  Armures). Renvois : `lib/equipement.mjs#RENVOIS_DES_PAGES_ECLATEES`, passés au script de la page 404 (`data-eclatees`), lus par
  `lib/nav.mjs#adresseEclatee` / `adresseDeRenvoi` ; `/ressources/baton-magique/` par `lib/nav.mjs#PAGES_RENOMMEES`.
- **Liens écrits à la main** dans les pages du guide vers l'ancienne page (« [Armures](/ressources/equipement/#armures) », migration
  `0053-liens-page-equipement`) : le texte de la base n'est pas réécrit ; au rendu, ils mènent à la nouvelle page (`lib/guide-rendu.ts`,
  `lib/nav.mjs#cheminVersUnePageEclatee`), l'adresse écrite gardée en `data-lien-ecrit` (relue par l'éditeur du guide). Pas besoin de page 404 : la
  version portable les suit aussi.
- Chaque page garde son script (`src/scripts/armes.mjs`, `armures.mjs` pour Armures et Boucliers, `batons.mjs`, `accessoires.mjs`) et ses paramètres
  d'adresse, **sans aucun en commun** (celui des bâtons n'en a pas ; l'amélioration d'une armure est `amelioration-armure`, celle d'une arme
  `amelioration`) : c'est ce qui permet à l'ancienne adresse de choisir sa page par son paramètre. Un lien vers un élément d'un panneau ouvre tous les
  niveaux d'onglets qui le contiennent (sous-onglet de la Ceinture, famille des consommables) ; sur la page Armes, il affiche la famille qui le
  contient (menu latéral, « Armes » plus bas).
- Identifiants uniques sur chaque page : les matériaux et les améliorations des armes sont `#materiaux-armes`, `#ameliorations-arme`, celles des
  armures et des boucliers `#ameliorations-armure`, `#ameliorations-bouclier`. Le tableau MATÉRIAUX des armures et des boucliers (`#materiaux-armures`,
  lignes `#matiere-<clé>`) n'existe plus : il est mêlé à celui de la page « Composants » (voir « Armures et boucliers »).
- **Pièces élémentaires** (« Fusionner dans Armes et Armures ») : les tableaux de la page sont déjà rendus depuis les tables (armes élémentaires dans
  chaque tableau des armes et leurs améliorations, R167 ; armures élémentaires, leur choix et leurs améliorations sur la page Armures, R165). Son texte,
  avant ses tableaux, est lu tel qu'écrit dans la base (`page.corps_md`, jamais réécrit) par `lib/pieces-elementaires.mjs#texteDesPiecesElementaires` :
  la partie « ▸ Armes » va à la page Armes, « ▸ Armures » et « ▸ Vêtements » à la page Armures, le reste (la pièce, sa solidité et son amélioration,
  son obtention, sa valeur) aux deux pages, en attendant la réponse du propriétaire. Affiché par `components/equipement/PiecesElementaires.astro` : un
  `details.preg#pieces-elementaires` replié sous le panneau de règles, titré par le titre de la page ; en lecture seule sur le site de dev (aucun
  `data-panneau-regles`). Une adresse qui vise le bloc, ou un élément qu'il contient, l'ouvre : au chargement, quand l'ancre change, et au clic d'un
  lien vers l'ancre que l'adresse a déjà, qui ne change pas l'ancre (`src/scripts/pieces-elementaires.mjs`). Une partie « ▸ … » introuvable : tout le
  texte va aux deux pages, et le build le dit.
- Mode modification (site de dev) : les pages Armes, Armures et Boucliers (`src/scripts/edition/armes.mjs`, `armures.mjs`), les panneaux de règles
  (`src/scripts/edition/panneaux.mjs`, ci-dessous), les consommables de la Ceinture (« Ceinture » plus bas : les cases saisies des potions, par
  l'éditeur commun) ; ni les carquois ni les bâtons de la ceinture, ni les tableaux des accessoires.
- Tests : `test/equipement.test.mjs` (pages et sous-onglets, adresses, renvois, menu, texte des Pièces élémentaires, prix et rendu des bâtons),
  `equipement-html.test.mjs` (site construit : chaque page à son adresse, identifiants uniques et renvois de chacun, panneaux de règles, Pièces
  élémentaires sur Armes et Armures, anciennes pages absentes et plus aucun lien vers elles, scripts), `nav.test.mjs` (renvois de la page 404),
  `batons-script.test.mjs` (le curseur des bâtons, dans un faux navigateur) ; le contenu de chaque page : `armes-html`, `armures-html`, `ceinture-html`,
  `accessoires-html.test.mjs` ; les panneaux de règles : `panneaux-regles.test.mjs` (lecture, ordre, rendu, copie de l'import),
  `serveur-edition-panneaux.test.mjs` (le service).

### Panneaux de règles (en tête des pages de l'équipement et du sous-onglet Bâtons magiques)

Demande du propriétaire (2026-10-16) : « Il faudrait refaçonner tous les encarts de début des onglets des équipements. La première ligne serait à
supprimer et intégrer dans le panneau déroulant. Il faudrait que ce champ texte soit modifiable sur son titre, et son contenu. Son contenu peut d'ailleurs
inclure des tuiles génériques (toujours insérables / modifiables en mode édition). Si l'écran est assez large, la zone de texte prendra deux colonnes.
Sinon une seule. Dans le cas présent pour les armes les blocs modulaires à séparer (et garder à part) seraient les définitions sur Recharge longue,
Recharge très longue, Mordhau, Dague et Arme de jet. »

- **Données** (migration `0056-glossaire-et-panneaux-de-regles`) : `panneau_regles` (un par page du wiki que la page sert,
  `lib/equipement.mjs#PAGES_SERVIES_PAR_L_EQUIPEMENT` ; son `id` est l'id de la page de l'équipement ou du sous-onglet : `armes`, `armures`,
  `boucliers`, `accessoires`, et `batons-magiques`, le sous-onglet de la page Ceinture ; son titre ; sa page, `page_id`, contexte des `[[liens]]`) et
  `panneau_regles_bloc` (ses blocs : `rang`, la clé, jamais redonné ; `ordre`, la place de lecture, non unique, à égalité le rang ; `tuile` 0 ou 1 ; le titre facultatif d'une tuile,
  jamais d'un bloc de texte ; le texte, du Markdown des pages). La migration a **copié** le texte que l'onglet affichait (tiré du corps de la page) ;
  depuis, le site de dev en est la source, et le corps de la page (`page.corps_md`) **n'est plus que la trace de l'import** de ces règles : il n'est plus
  affiché ni modifié (la recherche le lit encore, après le texte des panneaux, voir plus bas). Lecture : `lib/panneaux-regles-db.mjs` (`chargerPanneau`,
  `ordonnerBlocs`) ; `test/panneaux-regles.test.mjs` compare les panneaux aux pages servies (un panneau par page, son id = l'ancre :
  `PAGES_SERVIES_PAR_L_EQUIPEMENT`) et vérifie que chaque bloc de l'import se lit mot pour mot dans le corps de sa page.
- **La page Ceinture n'a pas de panneau de règles** (il ne sert pas de page du wiki) : il garde son encart, le chapeau et les règles de la ceinture
  repliées (« Ceinture » plus bas), dont le texte est celui du guide, modifiable sur la page du guide.
- **Affichage** (`components/equipement/PanneauDeRegles.astro`, générique ; HTML des blocs : `lib/panneaux-regles-rendu.mjs`, le même au build et sur le
  site de dev ; CSS `.preg` dans `styles/equipement/equipement.css`) : plus de phrase au-dessus du panneau (le résumé de la page, qui répétait la
  première ligne) ; un `<details>` replié (celui des Accessoires déplié au départ, comme avant), le titre dans son `<summary>`, puis les blocs dans l'ordre
  de lecture : un **bloc de texte** est de la prose qui suit les colonnes, une **tuile** un cadre (filet de couleur à gauche, comme un don de classe ou
  une capacité du bestiaire) avec son titre s'il en a un. **Deux colonnes** séparées d'un filet à partir de 64rem, une seule en dessous ; une tuile, un
  paragraphe ou une liste ne se coupe jamais entre deux colonnes, et la fin d'un bloc de texte suivi d'une tuile reste avec elle (« CAS PARTICULIERS : »
  n'est jamais seul en bas d'une colonne ; `break-after: avoid`, que Firefox n'applique pas aux colonnes). Le Markdown de chaque bloc est rendu au build par `lib/guide-rendu.ts` (`[[liens]]`,
  couleurs, monnaies en icônes) avec la page du panneau comme contexte (`lib/equipement-rendu.ts#panneauRendu`). Dans celui des armes, « Les armes en
  bleu… » prend le bleu des armes de départ (`lib/armes-rendu.mjs#avecPhraseDesArmesDeDepart`, sur le HTML du bloc qui la contient).
- **Panneaux à l'import** : Armes — l'introduction (fabrication, recyclage, bonus du matériau), trois tuiles **Recharge longue**, **Recharge très
  longue** et **Mordhau** (sans titre : chacune n'est que la balise du mot-clé en mode complet, « `{{recharge-longue:}}` », la définition vivant dans le
  glossaire), « Les armes en bleu… » et « CAS PARTICULIERS : », puis les tuiles **Dague**, **Arme de jet** et **Comment déterminer le prix de votre
  arme ?** ; Armures, Boucliers et Accessoires — leur texte en un bloc ; Bâtons magiques — l'introduction, puis la tuile **Comment fabriquer un bâton
  magique ?**. Les titres des panneaux et des tuiles sont ceux de la migration (les intitulés de la page, en minuscules).
- **Mode modification** (site de dev, `src/scripts/edition/panneaux.mjs`, service `serveur/edition-panneaux.mjs`) : chaque panneau s'ouvre et reste
  ouvert ; son titre est un champ (un clic, une espace ou Entrée dans le `<summary>` ne le replient pas) ; le texte de chaque bloc et le contenu de chaque
  tuile se modifient en place (l'éditeur de la chronologie : Texte, Mise en page, Liens, Mots-clés ; sa barre à gauche de l'écran, à la hauteur du bloc
  où est le curseur ; les mots-clés en balises écrites, la tuile **Recharge longue** montre `{{recharge-longue:}}`), le titre d'une tuile est un champ ; sous chaque bloc, « ↑ » et
  « ↓ » (il change de place avec son voisin, enregistré avec le reste), « Supprimer » (à l'enregistrement, après confirmation ; le dernier bloc d'un
  panneau reste), « + Texte » et « + Tuile » (insérés après ce bloc, créés tout de suite, puis modifiables). Un bloc de texte se coupe entre les deux colonnes comme
  en lecture, ses outils restent sous sa fin. Voir [`serveur.md`](serveur.md), « Édition ».
- **Recherche** : le titre et les blocs des panneaux d'une page sont en tête du texte de son entrée (`lib/recherche-index.ts`) ; le corps de la page
  (la trace de l'import) suit.

## Armes (page `/ressources/armes/`) : un menu latéral des familles, un tableau affiché, la fiche de l'arme forgée

Demande du propriétaire (2026-10-13) : « Pas de tableau markdown, inspire-toi des sorts et fais un tableau par type d'arme. » La page est rendue depuis
les tables (`lib/armes-db.mjs`, `components/armes/`), jamais depuis son Markdown ; ses règles sont le panneau de règles de la page (« Panneaux de
règles » plus haut : leur texte a été copié de l'introduction et de « Comment déterminer le prix de votre arme ? ») ; le Markdown de la page (tableaux)
ne sert qu'à la recherche et aux `[[liens]]`, et suit les tables à chaque modification (`lib/corps-armes.mjs`).

- **Règles** (« le texte des règles est mal rendu ») : le Markdown de l'introduction portait la mise en forme de la cellule A1 de l'onglet (lue dans le
  classeur, perdue à l'import), que les blocs du panneau gardent — « Les armes en bleu… » en gras (et en bleu sur la page, le bleu des armes de départ :
  `lib/armes-rendu.mjs#avecPhraseDesArmesDeDepart` ; ce bleu, `--depart`, est la classe `couleur-arme-depart` posée sur `.armes`), ***CAS PARTICULIERS :*** en gras italique ; Recharge longue, Recharge très longue et Mordhau, Dague,
  Arme de jet et le prix sont des tuiles (migration 0056) ; le texte, lui, n'est pas réécrit. Sur un grand écran, deux colonnes.

- **Un menu latéral et un seul tableau** (demande du propriétaire, 2026-11-05 : « Dans la pages des armes, plutôt que 2 tableaux à onglet j'aimerai
  que tu n'affiche qu'un seul tableau et que tu ajoute un menu lattéral sur la gauche comme pour la page chronologie et les bases pour passer d'un type
  d'arme à l'autre. », qui remplace les « deux menus à onglet » du 2026-10-23, l'un sous l'autre, « Un pour les armes de mêlée l'autre pour les armes à
  distances ») : les familles sont les **sous-entrées repliables de l'entrée « Armes » du menu latéral du site** (R321, lot 3 ; `lib/menu-ancre-rendu.mjs#htmlDeLEntreeDeFamille`,
  `lib/armes-rendu.mjs#ancresDesFamilles`, posées par `Base.astro` : l'entrée porte `page: 'armes'` dans `nav.mjs`), la page n'a plus de menu propre
  (`EntreeDeFamille.astro` ne sert plus que de modèle `data-armes-modele="entree"` aux familles créées à chaud) ; l'entrée affichée porte `aria-current` ;
  au milieu, le tableau de la famille choisie, seul ; à droite, le panneau de l'arme. **Une seule liste** (réponse du propriétaire, 2026-11-05 :
  « Liste unique », sans les titres « Armes de mêlée » et « Armes à distance ») : les familles de catégorie `contact`, puis celles à distance
  (`distance` : Arc, Arbalète, Arme de jet et Bombes, décision R127), rangées par `familles[].categorie` de `lib/armes-db.mjs#chargerArmes`
  (`lib/armes-rendu.mjs#menusDesArmes`, aplati ; une famille sans catégorie connue arrête le build), chaque catégorie dans l'ordre de la base. Une
  entrée par famille : son nom, la pastille de son dé, son nombre d'armes ; la pastille du dé (dans le menu et dans le titre du tableau) a pour
  infobulle « Dé de la famille, sauf indication contraire », ou les paliers selon la Force quand la note de la famille en écrit (PUGILAT : « Dé selon
  la Force : D6 1-2 Force, D8 3-4 Force, D10 5 Force », lus dans la note par `lib/armes-de-famille.mjs` ; demande du propriétaire, 2026-10-23 :
  « Juste l'indiquer suffit (en tooltip de la catégorie) » ; la note reste écrite sous le titre du tableau, et ces paliers ne se modifient pas sur le
  site). La première famille est affichée au départ. Le tableau d'une famille garde l'id `famille-<id>` : un lien ou une adresse `#famille-…` (celui
  de la Ceinture vers les bombes, `/ressources/armes/#famille-bombes`) affiche la famille ; **la famille choisie est écrite dans l'adresse** (demande
  du propriétaire, 2026-10-23 : « On peut retenir l'onglet ouvert #epee par exemple » ; forme choisie : « #famille-epees ») : recharger la page ou
  partager l'adresse rouvre la famille (sans ancre, la première) ; aucun paramètre pour la famille. Une famille s'affiche aussi par un lien de la page
  vers une de ses armes (`#arme-…`), par `?arme=`, ou en ouvrant une arme (sans réécrire l'adresse). Le menu du site n'est fait que de liens : Tab et Entrée au
  clavier, Ctrl+clic ouvre un nouvel onglet du navigateur (`src/scripts/armes.mjs`). Le titre du tableau affiché (nom, dé, compte) se voit au-dessus de
  lui, comme celui d'une page des Bases (choix de l'équipe). **Petit écran** : le tiroir du menu du site, que le choix d'une famille ferme. Une entrée garde « Nom, pastille du dé (infobulle), nombre d'armes »
  (choix du propriétaire, complément de R321) ; le compte suit le filtre, et les sous-entrées se cachent quand aucune arme ne reste. Plus de « Tout déplier »
  ni de « Tout replier ». Sans JavaScript, les tableaux se suivent, chacun sous son titre (nom, dé, compte), et le menu n'est fait que de liens d'ancre. Le script des onglets (`components/Onglets.astro`) reste posé sur la page par
  `EquipementPage.astro`, sans groupe.
- **Mains d'une arme** (`arme.mains`, décision R504) : sous le nom, un tag « Une main », « Deux mains » ou « Bâtarde » (une ou deux mains), relié comme
  un type de dégâts au mot-clé de clé `une-main`, `deux-mains` ou `batarde` (ou d'une clé qu'il a quittée) ; sans mot-clé, le libellé nu ; sans valeur, rien.
  Mêmes libellés dans le panneau de l'arme, le mode modification et les notes de version (`lib/arme-champs.mjs#MAINS`). La mention de la cellule Nom
  (« une ou deux mains ») reste celle de l'onglet.
- **Arme de monstre** (`arme.de_monstre`, décision R517) : une arme de monstre est rangée dans sa famille comme les autres, avec la mention « Arme de
  monstre » : un tag sous le nom, à côté de celui des mains, repris dans la fiche de l'arme ; un simple tag, sans mot-clé ni définition. Sans prix écrit,
  la fiche de l'arme ne compte aucun montant pour elle (« — », ni « 0 » ni total « ou … » ; les niveaux d'amélioration et les matériaux se comptent
  comme pour les autres). En mode modification : colonne « Arme de monstre » (Oui / Non), comme « Arme de départ », et le champ du formulaire
  « Nouvelle arme » ; la famille d'une arme ne se change pas à l'écran (le service et les lots le font).
- **Un tableau par famille** (bandeau de l'onglet du classeur : Épées, Dagues…), celui que montre son entrée du menu, qui ne se replie plus ; sans la famille ARME DE
  MONSTRES (décisions R45 et R517 : les armes rangées ailleurs s'affichent), aéré (« l'affichage est trop serré »). Colonnes : Nom (la description en infobulle), Compétence, Type, Dégâts, Type de dégâts, Portée, Solidité, Origine ; les **effets
  supplémentaires** sur une seconde ligne, sous l'arme (« à l'instar des sorts choisis de la fiche de personnage » : `tr.arme-suite`, cachée quand l'arme
  n'en a pas ; survol, sélection et couleur avec l'arme). Les colonnes Dégâts (dé de l'arme, « D8 au lieu du D10 » de son effet, sinon celui de son type ;
  plus son bonus), Type de dégâts, Portée (1 par défaut, décision R50), Solidité (le mot-clé du glossaire, sa définition en infobulle ; 2 crans de base, corrigés par « 1 seul cran » ou « ±1 cran »), Origine
  (« Origine X » ou « Facture X ») sont tirées de l'effet (`lib/arme-champs.mjs`) ; les effets supplémentaires = l'effet sans les clauses montrées ailleurs
  (une clause qui en contredit une autre reste écrite).
- **Compétence** (décision R48) : la compétence que l'onglet écrit sous le type, dans la couleur de sa caractéristique (table `competence`) — Lourde
  (Force), Légère (Agilité), Lourde / Légère (dégradé Force - Agilité), Arc (Force), Arc / Légère (dégradé Force - Agilité), Arbalète (Perception).
  La pastille porte la classe de la première caractéristique et la classe de second rang de la seconde, ou de la même
  (`classesDeDeuxCaracteristiques` : « Couleurs du site : la palette en classes ») ; la page émet les classes de second rang des caractéristiques.
- **Filtre par compétence** (« filtrer les armes par compétence arc / arbalète / légère et lourde ») : quatre boutons à bascule, Lourde, Légère, Arc,
  Arbalète, dans leur couleur (ils servent aussi de légende) ; une arme reste si l'UNE de ses compétences est choisie (« Arc / Arme Légère » sous Arc comme
  sous Légère), « Toutes » efface le choix ; l'entrée du menu d'une famille sans arme affichée se cache, et si la famille affichée n'en a plus, la
  première qui en a s'affiche, mêlée et distance confondues (`lib/armes-filtres.mjs#familleARouvrir`, sans faire défiler ; l'adresse suit quand elle
  désignait la famille fermée : `ancreApresLeFiltre`) ; sans filtre, rien ne se cache (une famille sans arme garde son entrée) ; le compte de toute la page dit « N armes sur M » dès que le filtre est actif, ceux des tableaux et des entrées du menu seulement quand des armes
  sont cachées (sinon le total) ; une arme ouverte qui disparaît se ferme. Plus **« Arme de départ »** (« trier par "arme de départ" ») : seules les armes de départ, en même temps que les compétences. État dans
  l'adresse (`?competence=arc,arbalete&depart=1`) ; pas de filtre sans JavaScript ni en mode modification (`lib/armes-filtres.mjs`, testé).
- **Armes de départ** (nom sur fond bleu dans la source) : ligne en bleu, infobulle « Arme de départ ».
- **Remarque** : une étoile ★ à côté du nom, son texte en infobulle (et dans la fiche de l'arme) ; à l'import, seule la Bombe perçante en avait une,
  supprimée par la décision R91 (elle datait des armes à feu).
- **Panneau de l'arme** (`src/scripts/armes.mjs`) : à côté des tableaux, **toujours affiché** sur un grand écran et **de la largeur de celui des
  armures** (demande du propriétaire, 2026-10-16 : « Avoir l'endroit de l'arme en permanence visible comme c'est le cas pour l'armure, et avec la même
  largeur » : 38 % de la vue, comme les armures, le menu compris dans la vue, quand tout tient) ; **sur écran moyen, plus étroit** (réponse du
  propriétaire, 2026-11-05, à « Que fait-on sur écran moyen ? » : « Panneau de l'arme plus étroit », qui remplace là « avec la même largeur ») : le
  tableau garde d'abord ce que demandent ses 8 colonnes (52.5rem, la plus large des familles), le panneau prend le reste, entre 16rem (fiche, tuiles
  l'une sous l'autre, matériaux et améliorations l'un sous l'autre) et 38 % ; le menu reste à gauche ; sous 80rem, il passe par-dessus la page une fois une arme choisie, comme celui des armures. Il suit le défilement et remonte à la fiche
  quand on choisit une arme ; ouvrir une arme (clic, `?arme=`, `#arme-…`) affiche sa famille ; au bout de son défilement, la molette fait défiler la page (« qu'elle descende la fenêtre entière si le max est atteint sur l'intermédiaire » ; de même pour les armures et les
  accessoires). Cliquer une arme (ou la ligne de ses effets) remplit sa fiche, **un seul cadre réduit à son minimum** (« Pas besoin de détailler les calculs
  en dessous, une tuile en tooltip de la case dégâts / durabilité et coût suffit ») : son bouton Fermer (qui la vide) en haut à droite ; type et mains,
  compétence, arme de départ ; ce dont elle est forgée ; trois tuiles, Dégâts, Solidité, Coût, dont le **détail du calcul est
  l'infobulle** (bulle riche, `[data-armes-bulles]`, hors du panneau qui défile) ; puis, sans titre, les effets (types de dégâts, portée, effets
  supplémentaires, celui du matériau en vert), la description et l'origine (« Origine X » ou « Facture X », le mot de la source) (« On en garderai que l'effet la description et l'origine »). Plus de
  « dés selon la maîtrise » ni de « Le nombre de dés dépend de la maîtrise du personnage ». Dessous, côte à côte quand la place le permet, les
  **matériaux** — la ligne dans la couleur du matériau (`lib/materiaux-couleurs.mjs`, posée par sa classe `couleur-materiau-<id>`, que le script
  reprend sur la pastille du matériau dans la fiche, jamais un style : « Couleurs du site : la palette en classes ») : la ligne colorée du gabarit,
  teintée, avec son filet et son liseré, au texte du thème, depuis le 2026-10-29 (« Tableaux » plus haut ; avant, toute la ligne sur la couleur),
  prix en RO seulement, sur sa ligne le bonus aux dégâts seul, sans le mot « Dégâts » (gardé pour les lecteurs
  d'écran), et ses crans et autres effets **sur une ligne à part**, sous la sienne, dans sa couleur (demande du propriétaire, 2026-11-05 : « Pour
  gagner de la largeur, tu peux mettre l'effet secondaire des matériaux et amélioration sur une ligne à part comme c'est le cas pour les armes elles
  même » ; avant, sur la même ligne, séparés par « | » : « +7 | dégâts doublés contre la barrière »), lignes basses — et les **améliorations** (+1 à
  +10, sans ligne TOTAL : « La ligne "total" des amélioration est inutile », de même pour les armures et les boucliers), dont l'effet garde sur sa
  ligne le bonus aux dégâts et met le reste (« +1 cran de solidité ») sur une ligne à part (`lib/armes-rendu.mjs#decouperEffetDAmelioration` ; en
  mode modification, tout le texte dans son champ). Le texte des effets ne change pas ; une ligne à part vide n'apparaît pas ; on choisit un matériau
  ou une amélioration aussi par sa ligne à part. Le matériau et l'amélioration choisis restent marqués sans arme choisie.
  Le tableau des améliorations montre **toutes ses colonnes à toute largeur** (décision R488, 2026-12-26 : « Oui, corrige-le »), selon la largeur de son
  cadre (`@container`), pas celle du panneau, dont il n'a que la moitié à côté des matériaux : quatre colonnes, aux cases serrées et aux coûts sur plusieurs
  lignes sous 27rem ; sous 19rem (un écran de 1280 à 1550 px environ, ou de 2000 px, à côté des matériaux), l'effet entier du niveau passe sur sa ligne,
  sous les deux coûts. Une arme au nom long n'élargit plus les tableaux hors du panneau. En mode modification, il défile de côté comme avant.
  Le tableau des matériaux aussi (décision R490, 2026-12-26 : « Oui, corrige-le »), sur ses trois colonnes : dans un cadre de moins de 17.5rem (un écran de
  1280 à 1520 px environ, ou un petit téléphone), ses cases se serrent et la colonne « Matière » se règle sur ses noms ; sous 14rem (un téléphone au texte
  agrandi), le texte est plus petit. Le mode modification ne change pas.
  Choisir un matériau (le fer par défaut) et une amélioration ajuste la fiche (`lib/arme-forge.mjs`, décision R49) : dégâts = dé de l'arme + bonus de
  l'arme, du matériau et du niveau d'amélioration ; durabilité = celle de l'arme + crans du matériau et de l'amélioration, au moins 1 (R51) ; coût = arme + niveaux +1 à +N
  + un matériau pour forger et ceux des niveaux, payés en RO ou fournis ; l'effet du matériau en vert. État dans l'adresse (`?arme=…&materiau=…&amelioration=N`,
  avec `competence=…` et `depart=1` du filtre ; le matériau et l'amélioration y restent sans arme).
  Sans JavaScript, tous les tableaux s'affichent, l'un après l'autre, sans fiche.
- **Armes élémentaires** (décision R401, qui remplace R167 côté armes ; R167 reste pour les armures ; design du propriétaire, 2026-10-23 : « Met juste directement l'arme élémentaire dans chaque tableau. » ;
  « en sélectionnant l'arme élémentaire en question ça affichera ou non la bonne colone du tableau "amélioration" et grisera le "matériau" ») : pas
  d'option « Élément » ni de transformation d'une arme choisie. Les **42 armes élémentaires** du tableau « Pièces élémentaires » (3 par magie, sans le Potentiel
  Illimité), **chacune issue d'UNE arme de base**, sont rangées dans le tableau de la famille de cette arme (`familles[].armes_elementaires` de `chargerArmes`), **repliées sous leur arme de base** (demande du propriétaire, 2026-12-17 : « ajouter un bouton sur les armes qu'on peut améliorer avec une pièce élémentaire (tu y mettra l'icone de la magie concernée) En cliquant dessus ça affiche dessous l'arme élémentaire sur une nouvelle ligne » ; le tableau séparé : « Le retirer ») : un bouton par arme élémentaire dans la case du nom de l'arme de base (écu de sa magie, `aria-expanded`, `aria-controls`, libellé « Arme élémentaire de <magie> » ; `htmlDesBoutonsElementaires`), qui montre ou cache sa ligne ; les comptes de la page comptent les armes de base ; dans l'ordre de `arme_elementaire.ordre`, **chacune dans la couleur de sa magie** (aucune pour une famille créée sur le site de dev ; ses deux lignes portent la classe `couleur-magie-<id>`, jamais un style) :
  depuis le 2026-10-29 (« Je ne veux plus de ligne entièrement colorées de la couleur de la magie »), comme la ligne colorée du gabarit, le fond du
  thème teinté à 12 % de la magie (20 % survolée ou choisie), un filet de sa couleur au-dessus de l'arme et sous ses effets, un liseré de la couleur
  pleine à gauche des deux lignes (celui des armes choisies devant lui quand elle est choisie), le texte du thème, et la pastille de sa magie dans les
  types de dégâts dans la couleur pleine (`styles/armes/armes.css`) : `lib/armes-rendu.mjs#htmlDeLigneDArmeElementaire`. Colonnes : son nom (« Pugilat de grenat ») et ses mains (« Deux mains » quand le tableau l'écrit, celles de son arme de base pour une arbalète, R518, sinon « Bâtarde » : « l'arme s'adapte au porteur »), sa compétence au choix du porteur
  (celles du type de son arme de base), son type (**l'arme de base**, en infobulle « Arme de base »), **le dé de l'arme de base** (Pugilat selon la Force) et **la portée** (celle du tableau si elle y est écrite, sinon celle de l'arme de base) **+ le bonus du tableau** (`bonus_degats`, « +13 dégâts »), ses **types de dégâts** (réponse du propriétaire, « Les deux » : « Estoc + Feu pour un arc de feu par exemple » : les
  types physiques que le tableau écrit, `types_degats`, tous, sans choix du porteur, en pastilles de la famille `degats` (`couleur-degats-<type>`), puis « + » et le type de sa magie, son nom, `arme-dgt--magie` ;
  `htmlDesTypesDeDegatsElementaires`), pas d'origine (« — »), solidité **4**
  (`solidite_elementaire`) ; sur la ligne des effets, sa capacité (« Nom (mode) : texte »), puis l'effet du tableau tel qu'écrit (`effet`, « Ignore 8 AP » compris, rien n'en est déduit) ; sa remarque en étoile. Jamais arme de départ ; le filtre Compétence la garde sous chacune
  de ses compétences ; les comptes (menu, tableaux des familles, page) ne comptent que les armes de base (R401 (7)). **La choisir** pose
  `armes--elementaire` sur `.armes` : le tableau des améliorations montre sa colonne **« Coût élémentaire »** (le coût tel que la ligne l'écrit, suivi
  du nom de la gemme de sa magie, `[data-armes-gemme]` ; le cumul du +1 au +N en infobulle) au lieu du coût matériel, **les matériaux sont grisés**
  (boutons désactivés, aucun marqué, une note le dit), l'amélioration repart de « Aucune » (une adresse garde son niveau). Sa fiche
  (`lib/arme-forge.mjs#forgerArmeElementaire`) : type, mains et « Arme élémentaire », ses types de dégâts et sa portée, sa magie en pastille (sa classe), Dégâts = dé de l'arme de base + le bonus du tableau + l'effet de la
  ligne, Solidité = 4 + les crans de la ligne (4, 5 du +5 au +9, 6 au +10), Coût = les gemmes de sa magie cumulées
  (« 6 communes + 3 raffinées de Grenat » au +5), sans RO ; pas de fer (R49 ne s'applique pas). Le métier qui l'améliore est le **Forgeron**
  (décision R207 (4), Q58 : « Forgeron pour les armes, Armurier pour les armures ») : la note du tableau des améliorations le nomme par le mot-clé
  `forgeron` (lien vers sa section de `/metiers/`), comme celle du tableau des améliorations d'une armure élémentaire nomme l'**Armurier** (`armurier`) ;
  la page copiée « Pièces élémentaires » garde son « [Métier à définir] ». Adresse :
  `?arme=arme-elementaire-<type>-<magie>&amelioration=N` (l'ancre de sa ligne) ; un `?materiau=` posé avec elle est ignoré et n'est pas réécrit. Sans
  JavaScript et en mode modification, les deux colonnes de coût se voient ; en mode modification, ses lignes sont en lecture (leur source est la page
  « Pièces élémentaires ») : ni champ, ni Supprimer ; une arme créée prend place à la fin du tableau de sa famille, après les armes élémentaires de la
  dernière arme.
- **Toutes les colonnes d'une famille à toute largeur** (décision R487, 2026-12-26, qui remplace le « Laisser comme ça » du 2026-11-05) : aucun tableau de
  famille ne défile plus de côté en lecture, armes élémentaires dépliées comprises. La forme suit la largeur du **cadre** du tableau, pas celle de l'écran
  (la fiche de l'arme est à côté) : au-delà de 52rem, le tableau d'avant ; jusqu'à 48rem, le même, dont les valeurs passent à la ligne
  (« D6/D8/D10+13 » après un « / », par les `<wbr>` de `lib/armes-rendu.mjs`) ; jusqu'à 39rem, deux rangs par arme, le Type sous la Compétence (un écran de
  1280 px) ; en dessous, une carte par arme (un téléphone), où Portée, Solidité et Origine portent le nom de leur colonne (`data-label`, celui de l'en-tête) ;
  à l'impression, ces noms s'écrivent aussi sur deux rangs, l'en-tête ne se répétant pas d'une page à l'autre. En **mode modification**, le tableau défile
  de côté comme avant (« Garder tel quel ») : aucune de ces formes ne s'y applique (`@container` de `styles/armes/armes.css`, bloc R487).
- **Tableau « Armes élémentaires »** (décision R485, qui complète R401 (7) ; demande du propriétaire, 2026-12-25 : « Dans la pages des armes j'aimerai
  avoir un onglet de plus qui permet de lister toutes les armes élémentaires, triés par magie. On rajouterai après "Bombes" l'option Armes élémentaires.
  Dedans un tableau avec toutes les armes élémentaires, et au sommet, les filtres, magies par magies cliquables. » ; puis « Ajouter, garder les
  boutons ») : les familles gardent leurs boutons à l'écu et la ligne dépliée sous l'arme de base. Après la dernière famille, l'entrée du menu
  « ARMES ÉLÉMENTAIRES » (son compte, sans dé) montre le dernier tableau (`#armes-elementaires`), absent s'il n'y a aucune arme élémentaire
  (`components/armes/TableauElementaires.astro`, `lib/armes-rendu.mjs#armesElementairesParMagie`). Toutes les armes élémentaires, **triées par magie**
  dans l'ordre du menu des magies, puis dans celui des familles du menu. Colonnes Nom, Arme de base, Compétence, Dégâts, Type de dégâts, Portée,
  Solidité (ni Origine ni colonnes du mode modification), **toutes visibles à toute largeur**, comme les listes d'armures (choix de la session, R485) :
  un tableau, serré sous 48rem de cadre, puis sous 39rem une carte par arme, où une valeur que rien d'autre ne nomme porte le nom de sa colonne
  (`data-label` ; `@container` de `styles/armes/armes.css`). En lecture ; chaque ligne dans la couleur de sa magie, ses effets dessous ; cliquer
  une arme ouvre la même fiche que sous son arme de base (ligne à son préfixe, `?arme=liste-arme-elementaire-…` ; les anciennes
  adresses `?arme=arme-elementaire-…` ouvrent toujours la ligne de la famille). Au sommet, « Magie » : un bouton à bascule par magie qui a des armes
  (l'écu puis le nom, dans sa couleur), plusieurs à la fois, « Toutes » efface, état `?magie=feu,eau` ; ce filtre ne joue que dans ce tableau et ne
  fait jamais passer à une autre famille. Le filtre Compétence et « Arme de départ » y valent aussi et cachent l'entrée et le tableau quand ils n'y
  laissent rien ; si les deux filtres ne laissent rien ensemble, un message le dit. Le compte du tableau et de l'entrée suit les deux (« 3 armes sur
  N ») ; celui de la page reste celui des armes de base. Sans JavaScript, le tableau suit les autres, entier ; en mode modification, pas de filtre, et
  une famille créée passe avant lui, au menu comme dans les tableaux. Tests : `armes-elementaires-liste.test.mjs`, `armes-html`, `armes-edition`,
  `armes-menu-familles` ; ses formes : `test/navigateur/armes.test.mjs`.
- **Mode modification** (site de dev) : rien ne se sélectionne ; **le menu et un seul tableau restent** (comme les onglets d'avant : demande du
  propriétaire, 2026-10-23, « Je veux les onglets aussi », qui remplace pour l'affichage la demande antérieure « Quand le mode Edition est lancé, il
  n'est pas possible de "sélectionner" une arme / matériau / amélioration, mais tous les tableaux sont visibles ») : le titre de la famille affichée
  (nom, dé, compte) au-dessus de son tableau ; pas de filtre (il reprend à la sortie) ; les matériaux et les améliorations s'ouvrent, sous le tableau. Une arme créée s'ajoute à
  la fin du tableau de sa famille, qui s'affiche, et la page défile jusqu'à elle. Cinq colonnes de plus (Description, Coût, Effet, Arme de
  départ, Remarque : saisie, l'étoile apparaît ; vidée, elle part, R91) ; une arme se crée (« + Ajouter une arme ») ou se supprime (retirée des fiches, R52) ; le nom d'un matériau change aussi pour les armures et les
  boucliers ; voir `docs/serveur.md`, « Édition ». La fiche de personnage calcule les mêmes dégâts (`degatsDArme`) et pose le fer avec l'arme choisie.
- **Familles d'armes** (décision R159 ; demande du propriétaire, 2026-10-23 : « la possibilité de changer le nom et leur dés, ou même de créer un nouvel
  onglet donc un nouveau tableau si besoin ») : en mode modification, le nom et le dé d'une famille se modifient dans le titre de son tableau, l'en-tête
  de sa colonne de coût dans cette colonne (un des trois de la base : « Coût », « Coût en plus/moins », « Coût en plus/moins (unité) ») ; le dé est
  obligatoire, « D10 » ou « D6/D8/D10 » (« d6 / d8 » s'enregistre « D6/D8 ») ; l'entrée du menu suit. **Un seul « + Nouvelle famille »**, en bas du
  menu (réponse du propriétaire, 2026-11-05 : « Un seul bouton en bas »), crée une famille : nom, dé, catégorie (mêlée ou distance, demandée dans le
  formulaire ; elle ne change plus ensuite, R159), en-tête de coût ; un refus du service (nom déjà pris, maîtrise qui se lirait autrement…) s'affiche
  tel quel. Son entrée et son tableau vide apparaissent aussitôt, à la fin des familles de sa catégorie, et elle s'affiche (les modèles
  `<template data-armes-modele="entree|famille">` de la page, `lib/armes-rendu.mjs#htmlDeFamilleDepuisModele`), et on peut y créer une arme ; une famille créée depuis la
  construction du site apparaît au chargement du site de dev. Pas de suppression ; ARME DE MONSTRES reste hors de la page (R45). Les points de
  maîtrise et le classeur : `docs/serveur.md`, « Édition », et `docs/character-generator.md`.
- `test/arme-champs.test.mjs` (découpages rejoués sur toute la base), `corps-armes.test.mjs`, `arme-forge.test.mjs` (l'exemple du propriétaire : Espadon
  en titane +5 = D10+29, 620 RO et 3 titanes ou 1 220 RO), `armes-filtres.test.mjs` (filtre, comptes, famille à afficher, ancre qui suit le filtre), `armes-effets-a-part.test.mjs` (l'effet secondaire des matériaux et des améliorations sur une ligne à part, texte recollé à l'identique), `armes-menus.test.mjs` (l'ordre du menu, R127), `armes-script.test.mjs`
  (le script dans un faux navigateur : entrée choisie, `#famille-…` écrit et lu, retour arrière, `armes:afficher`, entrées cachées, famille rouverte, arme ouverte, adresse qui suit, famille sans arme, filtre repris à la sortie du mode modification),
  `armes-edition.test.mjs` (l'extension du mode modification dans un faux navigateur : comptes du tableau et de l'entrée après un ajout et une
  suppression, `armes:afficher` à la création, le seul « + Nouvelle famille » et sa catégorie, la place d'une famille créée, la surcouche des familles créées), `serveur-edition-armes.test.mjs`, `armes-html.test.mjs` (site construit : le menu, une seule liste,
  le seul tableau affiché, la mise en page, filtre, seconde ligne des effets, panneau, règles mises en forme, champs d'une famille, modèles d'une famille créée, armes élémentaires et colonnes de coût) ; armes élémentaires (R401) :
  `armes-elementaires-db.test.mjs` (les données), `armes-elementaires-rendu.test.mjs` (leurs lignes), `arme-forge.test.mjs` (arme de base D8 +5 = D8+23,
  solidité 5, 6 communes + 3 raffinées de Grenat ; +10 : le total B80:F80), `armes-script.test.mjs` (colonne des gemmes, matériau grisé, adresse),
  `armes-edition.test.mjs` (en lecture, arme créée à la fin du tableau).


## Armures et boucliers (pages `/ressources/armures/` et `/ressources/bouclier/`) : deux matériaux pour une armure, une forme et ses matériaux pour un bouclier

Demandes du propriétaire (2026-10-15) : « Je souhaite faire la refonte de l'onglet armure, de la même manière que les Armes. […] Les deux seront dans la
page » ; « les autres armures étant composées de deux matériaux il faut donc deux tables des matériaux à sélectionner pour avoir l'armure ainsi créée. Une
liste plus classique est disponible également. Il faut aussi le tableau d'amélioration » ; « Il faut aussi inclure ce fonctionnement pour les
boucliers » ; « un bouclier peut avoir jusqu'à 3 matériaux différents (dans la limite de sa classe) » (2026-12-24, décision R481). La page est rendue depuis les tables (`lib/armures-db.mjs`, `components/armures/ArmuresPage.astro`,
`styles/armures/armures.css`), jamais depuis les Markdown des pages « Armures » et « Bouclier » ; leurs règles sont le panneau de règles de chaque
page (« Panneaux de règles » plus haut : le texte avant les tableaux, copié par la migration 0056) ; le Markdown ne sert qu'à la recherche et aux
`[[liens]]`, et suit les tables à chaque modification (`lib/corps-armures.mjs`).
**Les pages du wiki « Armures » et « Bouclier » ne sont pas construites par la route du wiki** : les pages Armures et Boucliers de la rubrique
Équipement les servent, à leurs adresses (`/ressources/armures/`, `/ressources/bouclier/` ; voir plus haut) ; le lien écrit à la main vers la page
« Bouclier » dans le chapitre du guide « L'équipement » menait à l'onglet Boucliers depuis la migration `0046-armures-boucliers`, puis à celui de la
page « Équipement » depuis la migration `0053-liens-page-equipement` ; au rendu, il mène à `/ressources/bouclier/` (2026-10-29, voir plus haut).

- **Deux pages** de la rubrique Équipement (avant, deux onglets de la page des armures, puis de la page « Équipement ») : Armures et Boucliers, chacune
  avec son panneau de règles replié ; la page Armures, puis le texte des Pièces élémentaires qui touche les armures et les vêtements. **Plus de tableau
  MATÉRIAUX** sous les deux (prix, description, fabrication) : demande du propriétaire, 2026-10-16 (« Les onglets Matériaux présent en bas de page de
  l'Armure et du bouclier (avec les grand textes) devraient disparaitre et être mélangés au tableau des matériaux des Composants ») ; sa description et
  son prix étaient déjà ceux du tableau des matériaux de la page « Composants » (R62), sa fabrication y est une colonne ; chaque page y renvoie
  (`/ressources/composants/#materiaux`), et la description d'une matière reste l'infobulle de son nom dans les tableaux à choisir.
- **Armures** : deux tableaux des matières de la grille, « Premier matériau » et « Second matériau » (case Matière dans la couleur de son type — vert léger,
  jaune intermédiaire, rouge lourd, relevés sur la capture de l'onglet : `lib/equipement-couleurs.mjs#COULEURS_DES_TYPES`, posés par la classe
  `couleur-armure-<type>` de la palette, jamais un style ; description en infobulle ; défense, solidité, prix, et
  « Prix ×6 », le prix pour une armure : les 6 unités du matériau qu'elle demande, décision R93 ; demande du propriétaire, 2026-10-16). Les deux
  tableaux **tiennent dans leur cadre, prix compris**, du téléphone (360 px) au grand écran, serrés par la largeur de ce cadre comme ceux des boucliers (plus
  bas) ; au plus étroit, le texte est plus petit et un prix en deux monnaies passe sur deux lignes. Un
  matériau dans chacun donne l'armure de la grille (dans un ordre ou dans l'autre ; chaque paire de matières a son armure, testé). Dessous, la **liste**
  des armures : **les armures particulières en premier** (Nom, Type, AP, AM, Solidité « uni », Effet, Prix ; demande du propriétaire, 2026-10-16 : « tu
  met le tableau "Armure particulières" en tout premier de la liste des armures »), puis les armures de la grille par type (Nom, Matériaux, Type, AP,
  AM, Solidité, Résistance, Faiblesse, Prix ; « séparer les colonnes d'AP et d'AM », demande du propriétaire, 2026-10-16, comme dans la liste des
  boucliers) ; une ligne choisit l'armure (et ses deux matériaux). Ces listes, comme celle des boucliers, montrent **toutes leurs colonnes, prix compris**, du
  téléphone au grand écran, sous la forme que permet la largeur de leur cadre : un **tableau**, serré s'il le faut ; sous 58rem (45rem pour les boucliers),
  **deux rangs par ligne**, l'en-tête rangé comme les lignes ; sous 31,5rem, **une carte par ligne**, le prix en haut à droite, où une valeur que rien d'autre ne
  nomme (Solidité, Résistance, Faiblesse) porte le nom de sa colonne (`data-label` ; à l'impression, dès les deux rangs), et, sous 20rem (texte agrandi par le
  lecteur), une carte plus haute. Un contenu plus long que la place de sa colonne passe à la ligne. Une colonne de plus demande sa place dans chaque forme
  (`grid-area`, `styles/armures/armures.css`). **L'AP et l'AM sont deux valeurs de la base, chacune dans sa case** (demande du
  propriétaire, 2026-10-17 : « C'est en base que les deux devraient être séparées et donc éditable aussi »), **calculées** pour une armure de la grille
  et un bouclier (décision R207 (1), E6), voir « AP et AM » plus bas. Une armure **ne se fabrique plus pièce par pièce, seulement
  complète** (décision R93) : plus de tableau FABRICATION ; les paragraphes des règles de l'onglet sur la création par pièces sont
  retirés du texte de la page (« Suppression de la création par pièces », décision R95, migration `0055`), et donc du panneau de règles de l'onglet. **Prix d'une armure de la grille** (R93) : la fabrication de l'armure complète (ligne « Armure Complète » du tableau FABRICATION,
  10 RO, écrite dans la phrase du prix au-dessus des matériaux, modifiable sur le site de dev) + 6 unités de chacun de ses deux matériaux (constante
  `armure.unites_par_materiau`, posée en `data-unites-par-materiau` pour le script de la page : R207 (1)), au prix de la
  page Composants (R62) ; calculé partout (au build : `lib/armures-db.mjs#chargerArmures`, `prix_calcule` ; le script de la page le refait quand un prix
  de matériau ou la fabrication est réécrit), le prix écrit dans la grille n'est plus lu ni modifiable ; une armure particulière garde son prix écrit.
- **Fiche de l'armure** (à côté, dans un panneau qui suit le défilement et remonte à la fiche quand on choisit une autre armure ; sur un écran étroit,
  par-dessus la page ; `src/scripts/armures.mjs`, calcul `lib/armure-forge.mjs`) : **réduite à son minimum comme celle des armes** (demande du
  propriétaire, 2026-10-16) — le nom, le type, les matériaux et l'amélioration, quatre tuiles (AP, AM, solidité, coût) qui sont des boutons dont
  l'**infobulle donne le détail du calcul** (bulle riche écrite dans `[data-armures-bulles]`, hors du panneau), puis la résistance et la faiblesse (ou
  l'effet) — ; c'est toujours l'armure complète (R93), dont le coût détaille la fabrication et les 6 unités de chaque matériau, achetées ou fournies
  (« 28 RO, ou, matériaux fournis : 10 RO + 6 Cuir + 6 Peau »), et la fiche suit l'**amélioration** (+1 à +5 : coût des
  niveaux +1 à +N, AP, AM et crans écrits au niveau N, pour l'armure entière : R77 ; ses « Matériau » comptés sans prix, la source ne disant pas lequel
  des deux). Une armure particulière n'a que le prix de l'armure entière, et s'améliore aussi (R80). Les tableaux d'améliorations (armure, bouclier) n'ont plus de ligne TOTAL (demande du propriétaire, 2026-10-16, pour les
  armes : « La ligne "total" des amélioration est inutile »). Au bout du défilement du panneau, la molette fait défiler la page, comme pour les armes.
- **Armures élémentaires** (décision R165 (2) à (4)) : **juste sous les deux tableaux de matériaux**, un double choix (boutons, `js-seul`) **« Élément »**
  — les 14 magies de `armures.elementaires.magies`, dans l'ordre des colonnes de l'onglet « Pièces élémentaires » (Sang, Arcane, Corruption,
  Espace/Temps, Vide, Nécromancie, Feu, Eau, Glace, Terre, Vent, Foudre, Lumière, Ombre), **jamais le Potentiel Illimité**, chacune dans la couleur de sa
  magie (classe `couleur-magie-<clé>` posée par la page, `palette-css.mjs#classeDeMagie`) — et **« Poids »** — Vêtement, Léger, Intermédiaire, Lourd,
  **jamais Familier** (les armures « Familier » restent dans la liste des armures particulières, inchangées). **Les deux choisis, les matériaux se
  désélectionnent** et la fiche montre l'armure élémentaire `(poids, magie)` : son nom, son AP, son AM, ses effets écrits (`armure_elementaire_effet`),
  sa **solidité** (4 de la constante `piece_elementaire.solidite_base`, plus le cran de la ligne de l'amélioration : 5 au +4 et au +5) et **aucun prix**
  (tuile Coût « — inestimable », « inestimable » dans son infobulle). Le **tableau d'amélioration devient celui des armures élémentaires**
  (`#ameliorations-armure-elementaire`, à la place de `#ameliorations-armure` : classe `est-elementaire` de la vue ; sans JavaScript, les deux se
  suivent) : « Aucune » puis +1 à +5, quatre colonnes — le **coût de la ligne** tel qu'écrit, le **coût cumulé** (atteindre +N coûte les lignes +1 à +N :
  au +2, « 2 gemmes communes + 2 gemmes raffinées » ; au +5, « 2 gemmes communes + 2 gemmes raffinées + 5 gemmes parfaites + 1 pièce élémentaire »),
  l'**effet de la ligne**, sans cumul (au +5 : +10 AP/AM, +1 cran). Une fois l'élément choisi, chaque gemme est **nommée par la gemme de la magie**
  (table `gemme`), avec la qualité écrite par la source : « 2 gemmes communes de Rubis », « 5 gemmes parfaites d’Améthyste » (forme choisie par
  `tech-front` : le nom de la gemme en complément, sans accord à faire) ; la pièce du +5 s'écrit « 1 pièce élémentaire ». **Aucune conversion en RO**,
  ni coût de transformation ; la note du tableau nomme le métier qui l'améliore, l'**Armurier** (mot-clé `armurier`, lien vers `/metiers/` ; décision
  R207 (4), Q58). **Choisir de nouveau un matériau** (ou une armure de la liste) **vide le choix élément/poids**. Logique pure
  (testée) dans `lib/armure-forge.mjs` : `ameliorationElementaire`, `coutElementaireEcrit`, `forgerArmureElementaire`, `choixDArmureApres` (le
  basculement matériaux/élément). Les 56 armures sont rendues cachées (`[data-armures-elementaires]`), lues par le script. Adresse :
  `?element-armure=<magie>&poids-armure=<poids>&amelioration-elementaire=<niveau>` (ex. `?element-armure=magie-du-feu&poids-armure=leger`).
- **Boucliers** (demandes du propriétaire, 2026-10-16) : un tableau des **formes** (Bocle, Targe, Bouclier Rond, Écu, Pavois : classe, prix) et,
  **directement sous lui**, les **améliorations** (+1 à +5, **quatre colonnes** : Coût en RO, Matériaux — oui : 1 unité du matériau majoritaire, au choix en cas d'égalité, R76, R481, achetée ou
  fournie —, AP supplémentaire — celui du niveau N —, Solidité — +1 cran ou non, **crans cumulés** — ; voir « Améliorations de bouclier » plus bas) ; à côté, le tableau des **matériaux** (fiche des matières pour boucliers). Une forme et un matériau donnent un bouclier de la liste.
  **Bouclier amalgame** (décision R481) : un bouclier prend autant d'unités de matériau que sa classe, de trois matériaux différents au plus (constante
  `bouclier.materiaux_differents_max`), dans la limite de sa classe. Sous la fiche, le bloc « Matériaux » (`[data-composition]`) en ajoute d'autres et règle leurs
  unités par − et + ; le premier, le **principal**, complète toujours les autres jusqu'à la classe (`lib/armure-forge.mjs#composerBouclier`). L'AP et l'AM sont la
  somme de ceux de chaque unité, la solidité leur **moyenne à l'inférieur**, le poids celui du **plus lourd** de ses matériaux pour cette forme, le prix celui de
  chaque unité et de la forme (`bouclierDesMateriaux` ; la fiche de personnage refait le même calcul, comparé par `test/bouclier-amalgame.test.mjs`). Un clic dans le
  tableau des matériaux change le matériau d'un bouclier qui n'en a qu'un, en ajoute un à un bouclier amalgame (la limite atteinte est rappelée), ou retire celui
  qu'il a déjà. Sur un écran étroit (sous 80rem), le panneau couvre le tableau des améliorations : ce bloc en montre alors les niveaux (« Aucune », +1 à +5,
  `[data-geste="amelioration"]`), qui changent l'amélioration sans fermer le panneau. Les tableaux des améliorations et des matériaux **tiennent dans leur
  cadre, sans colonne coupée**, du téléphone (360 px) au grand écran : c'est la largeur de ce cadre qui les serre (`@container`, `styles/armures/armures.css`), pas celle de
  l'écran, puisque la fiche à côté le rétrécit autant qu'un téléphone. Dessous, **la liste des boucliers d'un seul matériau, repliée par défaut, triable par toutes
  ses colonnes** à toutes les largeurs, sous les mêmes formes que les listes d'armures (Nom, Forme, Matériau, **AP et AM séparés**, Solidité, Poids, Prix : un clic sur l'en-tête trie croissant, puis
  décroissant, puis rend l'ordre de l'onglet ; une valeur absente — prix « ???? », AP ou AM non écrit, bouclier sans poids — va à la fin ; rien dans
  l'adresse ; la part pure dans `lib/armures-tri.mjs`, testée, appliquée par `src/scripts/armures.mjs` ; un poids de bouclier réécrit sur le site de dev
  refait les pastilles des boucliers). Le **poids** de chaque bouclier est **la couleur de fond de sa case dans l'onglet** du classeur original (décision
  R92 : vert Léger, jaune Moyen, orange Lourd, rouge Très lourd, `bouclier.poids_id`, migration `0054-poids-des-boucliers`, `lib/equipement-couleurs.mjs#COULEURS_DES_POIDS`,
  posés par la classe `couleur-poids-<id>`, que le script reprend dans la fiche) : une pastille dans cette couleur, dans la liste avec « Requiert N Force minimum » en infobulle, et dans la fiche une cinquième tuile « Poids » dont
  l'infobulle le dit ; la liste des poids n'est plus affichée (« Pas besoin de tableau pour l'expliquer ») : elle reste dans la page pour le mode
  modification et sans JavaScript. À côté, la fiche (réduite comme celle de l'armure : les tuiles AP, AM, solidité, poids, coût, dont l'infobulle donne
  le détail du calcul, les notes R481 et R76 dans celle de la solidité).
- **Tuiles des fiches** (armure, bouclier, arme) : la valeur ne déborde pas de sa tuile ; un coût en plusieurs monnaies (« 4 [PP] 362 [RO] 50 [RF] »)
  passe à la ligne entre deux monnaies, jamais entre un nombre et sa monnaie, et la tuile grandit (demande du propriétaire, 2026-10-16).
- Les prix de la grille, des boucliers et des formes sont des RO (décision R79, exception à R63) : décomposés en monnaies ; « ???? » et un prix vide
  restent tels qu'écrits, sans calcul. Un écart de la source noté à l'import (la fiche des Écailles en tête de ligne écrit Solidité 4, celle en tête de
  colonne 3) s'affiche sous les tableaux des matériaux, tel qu'écrit (`ecartsDeLaSource`).
- État dans l'adresse : `?materiau1=…&materiau2=…&amelioration-armure=N` (ou `?armure=<ancre>` pour une armure particulière),
  `&forme=…&matiere=…&amelioration-bouclier=N` (`matiere=fer` pour un seul matériau, `matiere=fer.2_mythril.1_bois.2` pour un bouclier amalgame, et `renfort-bouclier=bois` pour le matériau de ses améliorations choisi entre plusieurs à égalité ; un ancien `piece=…` est ignoré : R93) ; l'onglet dans l'ancre (`#armures`, `#boucliers`) ; une ancre `#armure-…` ou `#bouclier-…` choisit la ligne.
- **AP et AM** (demande du propriétaire, 2026-10-17 : « L'édition des colonne AP et AM est mal pris en compte. C'est en base que les deux devraient être
  séparées et donc éditable aussi » ; « Même remarque sur les AP / AM mais pour les armures ») : les colonnes `ap` et `am`, chacune dans sa case. Depuis
  la décision R207 (1), E6 (« D'après les matériaux (+ cout de fabrication pour le prix) »), le **type, l'AP et l'AM d'une armure de la grille** (le
  plus lourd des deux types, la somme des AP et des AM) et l'**AP, l'AM et le prix d'un bouclier** (classe de la forme × ceux de la matière ; prix :
  classe × prix de la matière + prix de la forme) **se calculent** (`lib/armure-forge.mjs`, recalculés par le service) : leurs cases sont en lecture
  (`data-ed-lecture`, jamais `data-ed` : le service refuse ces colonnes), et le script de la page refait le prix des boucliers quand le prix d'une
  forme change. Seule une armure particulière (R80) garde des valeurs saisies (un entier, signe permis ; vide = pas de bonus, « — » dans la liste,
  0 dans la fiche) ; la défense écrite (`armure.stats_brut`, `bouclier.defense_brut`) n'est plus une case : le service la refait depuis l'AP et l'AM
  (`lib/armure-champs.mjs#defenseEcrite` : « +10AP +14AM », « +2AM », « Aucune » quand les deux sont vides), et la garde telle qu'écrite tant qu'elle se lit
  exactement en ces valeurs (`defenseExacte` : l'écriture de la source, « +13AP+12AM » sans espace, reste) ; elle ne sert plus qu'au corps Markdown (recherche) et
  à la trace de l'import (rapprochement des classeurs). Toutes les défenses écrites de la base se lisent exactement en leur AP et AM (testé) : aucune
  valeur n'a été réécrite. Les matières (`materiau_armure`, `materiau_bouclier`) ne se modifient pas (R62) : leur case « Défense » montre leurs colonnes
  `ap` et `am`. Le script de la page lit l'AP dans la case AP et l'AM dans la case AM.
- **Améliorations de bouclier** (demande du propriétaire, 2026-10-17 : « Le +1matériaux devrai être dans le cout (une 2e collonne cout matériaux boolean)
  Les effet séparés en deux autres colones aussi, Valeur d'AP supplémentaire, et Solidité + 1 ou non ») : quatre cases, chacune une colonne de
  `amelioration_equipement` — `cout_ro` (entier, obligatoire), `cout_materiaux` (Oui = 1, Non = NULL : 1 unité du matériau majoritaire du bouclier, R76, R481),
  `bonus_ap` (entier ; vide = aucun), `bonus_cran` (Oui = 1, Non = NULL ; les crans se cumulent, R76) ; le coût et l'effet écrits (`cout_brut`,
  `effet_brut`) en sont refaits (`textesDeBouclierEcrits` : « 100 + 1 Matériau », « +2 AP, +1 cran de solidité »), gardés tels qu'écrits tant qu'ils se
  lisent exactement en ces cases (`ameliorationDeBouclierExacte` : « 100 » / « +4 AP + matériaux » de la source reste) ; la ligne TOTAL reste les RO seuls.
  Les améliorations d'arme et d'armure gardent leur coût et leur effet écrits comme cases : leur écriture n'est pas celle du bouclier (« +N dégâts »,
  « +2 crans de solidité » au +10 d'une arme ; « +N AP/AM » d'une armure, une valeur pour l'AP et l'AM) ; chaque cible refuse les cases de l'autre.
- **Lots notés avant** (journal du site de dev, lot figé, journal exporté) : un lot qui saisissait la défense ou le coût et l'effet d'une amélioration de
  bouclier en texte (le service en tirait les cases, notées avec lui) n'est jamais rejoué vers une ligne dont le texte et les cases divergent : la ligne
  telle qu'elle sera après la modification (celle des règles, les valeurs déjà notées par les lots du journal qui passent, puis les siennes) doit avoir un
  texte qui se lit exactement en ses cases ; sinon (un mot de plus, un signe détaché que l'ancien service ne lisait pas, des cases notées qui ne sont pas
  la lecture du texte…) son lot passe en conflit avec un message qui dit quoi refaire, et ne compte pas pour les lots suivants de la même ligne
  (`serveur/edition-armures.mjs#ancienneEcritureDesArmures`, branché dans `serveur/edition.mjs#rejouerLeJournal`, donc aussi dans la livraison,
  `db:appliquer-edition` et la mise à jour). « Exactement » : `defenseExacte`, `ameliorationDeBouclierExacte`, qui acceptent espaces, virgules et
  points-virgules entre les termes (« +5AP, +6AM » se rejoue : rien n'y est perdu), refusent toute balise du glossaire, et tirent leurs valeurs des
  lectures de l'ancien service (`statsDeProtection`, `analyserAmeliorationDeProtection`) : les deux lectures ne divergent jamais (testé).
- **Choix Oui / Non** (coût en matériaux, cran) : une valeur de la base que la liste n'a pas (un « 2 ») garde son option dans la saisie
  (`lib/edition-modele.mjs#optionsDuChoix`) : rien n'est envoyé tant qu'on n'y touche pas.
- **Mode modification** (site de dev) : rien ne se sélectionne, tous les tableaux s'ouvrent (la liste des boucliers et celle des poids comprises) ; les
  cases des armures et des boucliers (nom, poids au choix pour un bouclier ; type, AP, AM et prix pour une armure particulière seulement, R207 (1)), des formes, des poids, des améliorations (coût et effet écrits
  pour une armure, quatre cases pour un bouclier) et le coût de fabrication du bouclier (sous les formes) se modifient, les matériaux
  restent en lecture (R62) ; ni création ni suppression. Voir `docs/serveur.md`, « Édition ».
- `test/armure-champs.test.mjs` (découpages rejoués sur toute la base), `armure-forge.test.mjs` (décisions R75 à R80, R93), `corps-armures.test.mjs`,
  `serveur-edition-armures.test.mjs` (service, notes de version, rejeu du journal), `boucliers-poids.test.mjs` (décision R92 : le registre de la
  migration 0054 = la base dans son état d'import, couleurs, pastille), `armures-tri.test.mjs` (tri de la liste), `armures-html.test.mjs` (site construit).

## Ceinture (page `/ressources/objets-a-la-ceinture/`) : consommables, carquois et sacs, bâtons magiques

Demandes du propriétaire : le 2026-10-15, « l'ensemble de tous les objets que les joueurs peuvent placer à la ceinture dans le but de pouvoir les
utiliser comme un IC. De plus il faut parler aussi des bâtons magiques. Ils ne sont pas consommables mais ils tiennent tout de même un emplacement à la
ceinture » (d'abord une page, `/ressources/objets-a-la-ceinture/`, aux tableaux repliables) ; le 2026-10-16 : « revoir intégralement la page des objets
à la ceinture, renommer l'onglet en "Ceinture" et le mettre dans les onglets de équipement. Dans cet onglet chaque tableau aurai aussi ses sous onglets
plutôt que la recherche actuel. On y remettrait à ce moment le tableau Bâton magique (actuellement migré dans équipement). Les onglets seront
organisées dans l'ordre Consommable / Carquois / Bâton magiques. Les consommables regrouperai les fioles remêdes philtres huiles et alchimie
privatives dans cet ordre. il faudra aussi récupérer les couleurs utilisé dans les tableaux du GoogleSheet pour les lignes présentes. » ; le
2026-10-29, de nouveau une page à son adresse, « Ceinture » dans la rubrique Équipement (« Cinq pages séparées », voir « Équipement » plus haut).

Le guide ne donne qu'une liste « non exhaustive » (« Voyez avec votre mj ») ; l'onglet liste ce que le propriétaire a retenu (décision R81) : **toutes
les potions** (fioles, remèdes et panacée, philtres, alchimie primitive), **toutes les huiles**, les **carquois, sacs de bombes et sacs de pierres**
(que le guide oblige à mettre à la ceinture pour être utilisés) et les **bâtons magiques**. Le bouclier n'en est pas : son emplacement est dans
l'armure (décision R82). Le matériel que le guide cite aussi (briquet, torche, lanterne, corde, kits) va à la ceinture mais n'est pas listé : il reste
dans « Composants ». L'onglet ne dit donc pas que rien d'autre ne va à la ceinture.

Quels objets : la vue **`v_objet_ceinture`** (migration `0047-objets-a-la-ceinture`), une ligne par objet avec sa famille (`fiole`, `philtre`, `remede`,
`primitive`, `huile`, `contenant`, `baton`) et sa potion ou son contenant (`ressource_id`) ou son bâton (`baton_id`) : les potions de la table `potion`,
les ressources du matériel dont la clé du nom écrit « carquois », « sac de bombe » ou « sac de pierre », les bâtons de `baton_magique`. Une vue et non une
table : elle suit les tables (un carquois créé sur la page « Composants » y entre). La fiche de personnage s'en sert pour ses trois emplacements
(`personnage_ceinture`, décision R89) : elle y reconnaît les bâtons magiques (un seul par emplacement) et les carquois ou sacs (leur contenance) ; les
emplacements, eux, prennent n'importe quel objet du sac (la liste du guide n'est pas exhaustive) ; voir `docs/character-generator.md`, « Ceinture ».

La page est rendue depuis la base (`lib/ceinture-db.mjs`, `components/ceinture/CeinturePanneau.astro`, `styles/ceinture/ceinture.css`, lignes :
`lib/ceinture-rendu.mjs`), dans le panneau `section.equipement-panneau#ceinture` de `src/pages/ressources/objets-a-la-ceinture.astro` :

- en tête, **les règles de la ceinture**, repliées comme celles des autres pages de l'équipement : la section « La ceinture »
  du chapitre « L'équipement » du guide
  (`guide/l-equipement`), rendue depuis la base, et, en dépliable, le texte de la source : la section « Ceinture » de la page de référence « Fiche de
  personnage : Accessoires et Ceinture » (la liste « non exhaustive », « Voyez avec votre mj », le nombre de flèches d'un carquois) ;
- puis **trois sous-onglets** (`lib/equipement.mjs#SOUS_ONGLETS_DE_LA_CEINTURE`, `components/Onglets.astro` ; leur barre est un groupe à elle,
  `data-onglets="Ceinture"`), chacun un panneau `section.ceinture-panneau` dont l'id est l'ancre du sous-onglet :
  - **Consommables** (`#ceinture-consommables`, ouvert au départ) : **un second niveau d'onglets, un par famille**, **Fioles**, **Remèdes**,
    **Philtres**, **Huiles**, **Alchimie primitive**, dans cet ordre (`lib/ceinture-db.mjs#FAMILLES_DE_LA_CEINTURE` ; demande du propriétaire,
    2026-10-22, à la question « Préférez-vous un second niveau d'onglets (Fioles / Remèdes / Philtres / Huiles / Alchimie primitive) ? » : « Oui » ;
    groupe `data-onglets="Consommables"`, barre `nav.ceinture-familles`, panneaux `section.ceinture-famille#objets-<famille>`, Fioles ouvert au
    départ ; un lien vers une potion ouvre son onglet, sa famille et son tableau) ; dans chacun, **un tableau par page de potion**, deux ou trois côte
    à côte selon la largeur, un seul sur un écran étroit (demande du propriétaire, 2026-10-17 : « Les tableaux des fioles sont trop larrges Mettre de
    coté 2 ou 3 tableaux serai plus lisible » ; grille `.tableaux--cote-a-cote` du gabarit commun, largeur minimale d'un tableau 30rem : au-delà de
    trois, l'effet n'aurait plus la place) : son titre (la page, en lien, ancre `#potions-<page>` : `lib/ceinture-rendu.mjs#ancreDePotions`), son
    nombre de paliers, le résumé de la page, puis une potion par ligne (nom, niveau, prix, effet tel qu'écrit), dans l'ordre où la page les écrit ;
  - **Carquois** (`#ceinture-carquois`) : le tableau **Carquois et sacs** (nom en lien vers sa ligne de « Composants », où ils se modifient, prix,
    description) ;
  - **Bâtons magiques** (`#batons-magiques`, l'ancre de l'ancien onglet de la page « Équipement » : ses anciennes adresses,
    `/ressources/equipement/#batons-magiques` et `/ressources/baton-magique/`, mènent à ce sous-onglet par la page 404) : son panneau de règles en tête,
    puis le tableau (« Bâtons magiques » ci-dessous).
- **Plus de recherche** (demande du propriétaire : des sous-onglets « plutôt que la recherche actuel ») : la page n'a pas de script, sauf le curseur des
  bâtons. Sans JavaScript, tout est affiché, chaque sous-onglet sous son titre.
- **Couleurs des lignes : les couleurs du site, jamais une couleur relevée ligne par ligne** (demande du propriétaire du 2026-10-22 : « Partout il
  faut utiliser Que les couleurs du site. Si le site n'a pas de règle il ajoute une nouvelle couleur au site en se basant sur celle du classeur. Aucune
  couleur en dur. » ; « Privilégé la lisibilité. ») :
  - une **potion** suit une règle du site (`lib/alchimie-couleurs.mjs#couleurDePotion`), un **choix du site inspiré des gammes du Google Doc
    « Alchimie »** (lu le 2026-10-16 sur l'original : chaque fiole y a sa teinte et ses paliers du clair au foncé ; le Doc ne suit pas une règle
    unique, ses remèdes, huiles et philtres ont souvent la teinte d'une fiole voisine) : la teinte est celle de l'**affinité de son essence**
    (`recette_ingredient`, rôle « essence », de la première variante de sa recette) — un attribut prend la couleur de l'attribut sur le site
    (`lib/attributs-couleurs.mjs` : santé, chakra, barrière, corruption, la même que la fiche), une magie la couleur de la magie
    (`sort-format.mjs`), la **4ᵉ barre la couleur de la magie Nécromancie** (`MAGIE_DE_L_AFFINITE` ; demande du propriétaire du 2026-10-23 : « La fiole
    verte foncée devrai avoir la couleur verte foncée en s'inspirant de la couleur de la nécromancie. », puis « Le remède du poison couleur
    nécromancie » et « L'huile toxique devrait être couleur nécromancie » : les trois pages d'essence 4ᵉ barre), une autre affinité la couleur que le site lui ajoute d'après le Doc (`COULEURS_DES_AFFINITES` : la fiole de l'affinité au palier
    Super, niveau Avancé) ; un **philtre** (essence Démon, sans fiole dans le Doc) prend la couleur de la caractéristique que nomment les effets de sa
    page (« compétences de Force » : `caracteristiqueDesCompetences` ; l'Ultime, « +1 Force », la reçoit de sa page ; `lib/caracteristiques-postures.mjs`) ;
    l'affinité Anti n'a pas de couleur : une potion d'essence Anti reste neutre ; mais une **page dont le propriétaire a choisi la couleur** prend
    la magie qu'il nomme, avant l'essence (`COULEURS_CHOISIES_PAR_PAGE`, ses retours carte par carte du 2026-10-23 : « Le remède enragé est de la
    couleur du Vide » ; « Le remêde du saignement devrai être couleur sang » ; « Le remêde brûlure devrai couleur feu » ; « L'huile rage devrai être
    couleur du Vide » ; « L'huile séraphine couleur feu » ; puis, à la question « L'Huile hémophile (inflige saignement, rouge-orangé #cc4125)
    passe-t-elle en Sang comme le Remède saignement ? » : « Huile hémophile → Sang » ; soit : Remède enragé et Huile rage en Vide, Remède saignement et
    Huile hémophile en Sang, Remède brûlure et Huile séraphine en Feu ; une carte non citée suit la règle, rien n'en est déduit pour les autres) ; puis la **nuance de son niveau d'alchimie**
    (`NUANCES_DES_NIVEAUX`, parts choisies par le site : plus claire pour Novice et Apprenti, la teinte à Avancé, plus foncée pour Expert et Maître ;
    une base blanche, le Vide, que le blanc n'éclaircit pas, suit `NUANCES_D_UNE_BASE_BLANCHE` : blanche jusqu'à Apprenti, puis gris très clair, gris clair
    et gris, réponse du propriétaire du 2026-10-23 : « Dégradé visible » ; teintes validées par le propriétaire le 2026-10-23 : « Oui, les garder »).
    Une potion dont le niveau ou l'effet change sur le site de dev suit la même règle à la construction suivante du site (l'éditeur réécrit ses cases,
    pas la classe de sa ligne, qui existe donc toujours dans la page) ;
  - un **bâton**, la couleur de sa magie sur le site (la classe `.couleur-magie-<id>`), comme ses infobulles ;
  - les carquois et sacs n'ont pas de couleur (ni dans l'onglet « Équipement inventaire » du classeur, ni de règle sur le site).
  La ligne est la ligne colorée du gabarit (« Tableaux » plus haut : depuis le 2026-10-29, le fond du thème teinté de la couleur, son filet et son
  liseré, le texte du thème ; avant, toute la ligne sur la couleur) ; la couleur de la classe garde son texte le plus lisible (`texteSurCouleur`,
  qui borde le liseré) et le fond d'une potion qui n'atteint pas un contraste de 4,5:1 avec lui (seuil AA du WCAG) est éclairci ou assombri jusqu'à
  l'atteindre (`lisible`) ; le texte du thème est lisible sur la teinte de chaque potion dans les deux thèmes (`test/ceinture-html.test.mjs`). Aucun fichier de l'onglet
  n'écrit de couleur, hors le noir ou le blanc purs de mélange d'un `color-mix` (exception du propriétaire : le liseré de la pastille d'une gemme,
  `styles/equipement/equipement.css` ; `test/alchimie-couleurs.test.mjs`, `test/palette-css.test.mjs`). Repère visuel sans valeur de règle.
  **En classes, jamais en style** (« Couleurs du site : la palette en classes » plus haut ; choix du propriétaire du 2026-10-22, « Module JS → classe »
  et « Règle de calcul ») : `couleurDePotion` rend `{ fond, texte, base, niveau }`, la **base** (`{ famille, cle }`) étant la classe du site d'où la
  couleur se calcule (`couleur-attribut-sante`, `couleur-magie-feu`, `couleur-affinite-coma`, `couleur-caracteristique-force`) ; la ligne porte la
  classe de sa **combinaison** (`lib/palette-css.mjs#classeDePotion` : `couleur-potion-<famille>-<id>-n<rang>`, `n0` sans niveau), qui pose
  `--ligne-fond` et `--ligne-texte`, et `components/ceinture/CeinturePanneau.astro` n'émet (`cssDesPotions`, `<style is:inline>` après la feuille de
  l'onglet) que les combinaisons de ses lignes. Le service n'écrit jamais la ligne : une potion modifiée sur le site de dev garde la classe construite.
  Un bâton porte la classe de sa magie, sur la ligne et sur la pastille de sa gemme ; `styles/ceinture/ceinture.css` en tire `--baton-fond`,
  `--baton-texte`, la ligne colorée et `--mag` (la teinte des infobulles de la ligne). Aucun hex ni style de couleur dans l'onglet construit
  (`test/ceinture-html.test.mjs`), et chaque classe `couleur-…` posée existe dans une feuille de la page.

Rien n'est calculé : chaque case écrit une valeur de la base (seule la valeur en Ricken de fer d'un prix, en infobulle, est une conversion, comme sur
« Composants » ; le prix d'un bâton, celui des matériaux de sa recette) ; les prix et les textes montrent leurs monnaies en icônes (R63). Les titres des
pages citées sont lus dans la base ; une section de règles qu'une page n'écrit plus (titre renommé sur le site de dev) manque à l'onglet, et le build le
dit (avertissement `[ceinture]`).

**Mode modification** (site de dev ; demande du propriétaire, 2026-10-17 : « Les tableaux des consommables devrai pouvoir aussi être modifiées .
(sauf pour les champ calculés) ») : dans les tableaux du sous-onglet Consommables, chaque case **saisie** d'une potion devient une saisie de l'éditeur
commun (`src/scripts/edition/editeur.mjs` : ses `data-ed`, posés par `lib/ceinture-rendu.mjs#htmlDeLigneDePotion` ; rendus `potion-niveau`,
`potion-effet` de `RENDUS_DE_LA_CEINTURE` et `composant-prix`, le même HTML qu'au build), enregistrée par le service (`serveur/edition-consommables.mjs`) :

| Case | Source (saisie) | Ce que le service en refait |
| --- | --- | --- |
| Nom | `ressource.nom` (genre `potion`) | `nom_cle` ; le nom dans l'en-tête du tableau du palier de la page de la potion ; refusé s'il ne diffère d'un autre palier de la même page que par la casse, les accents ou les signes (le tableau se retrouve par son nom) |
| Niveau | `potion.niveau_id` (choix parmi `niveau_alchimie`, liste `niveauxDAlchimie`) | le nom du niveau dans le tableau du palier |
| Prix | `ressource.prix_brut` | `prix_rf` (`lib/composants-champs.mjs#prixEnRf`, la valeur en RF de l'infobulle) ; le prix du tableau du palier |
| Effet | `potion.effet` (texte, ses lignes) | les altérations d'état de `potion_etat` (`lib/potion-etats.mjs` : la règle de l'import, « Inflige gel 1 », « Réduit d'un cran la brûlure », « Soigne totalement la peur », rejouée sur toutes les potions par `test/potion-etats.test.mjs`) ; l'effet du tableau du palier (lignes jointes par `<br>`) |

En lecture, parce qu'ils sont calculés ou tirés d'ailleurs : la **couleur** de la ligne (la règle du site, `lib/alchimie-couleurs.mjs`), la **valeur en RF**
d'un prix (infobulle), le **titre et le résumé d'un groupe** (le titre et la première phrase de la page de la potion), l'ordre des lignes (celui où la
page les écrit), les **carquois et sacs** (ils se modifient sur la page « Composants ») et les **bâtons** (gemme, bois : « Composants » ; effet : non
demandé). Ni création ni suppression de potion. Le corps de la page de la potion (« Fiole rouge »…, rendue depuis son Markdown) suit, case par case
(`lib/corps-potions.mjs`, aussi au rejeu du journal : `serveur/edition.mjs#recalculerLesPages`) ; ni HTML brut ni lien non sûr n'y est ajouté. Une
ressource qui n'est pas une potion reste au domaine des composants (`ressourcesParGenre`). Notes de version : domaine « Équipement », groupe
« Ceinture › Fioles »… ; API REST : `PATCH /api/v1/potions/<id>/` (description figée). Tests : `serveur-edition-consommables.test.mjs` (service,
rejeu, API), `corps-potions.test.mjs`, `potion-etats.test.mjs`.

Tests : `ceinture-db.test.mjs` (la vue, le chargement, l'ordre des tableaux et des sous-onglets, les sections telles que l'import les écrivait, les cases
d'une potion et leurs champs, l'essence et la couleur de chaque potion), `alchimie-couleurs.test.mjs` (la règle des couleurs, les nuances, les bâtons,
aucune couleur en dur), `ceinture-html.test.mjs` (site construit : sous-onglets, onglets des familles, tableaux, un tableau par page de potion côte à
côte, couleurs, liens, plus de recherche ni de page à part, les champs du mode modification sur les seules cases saisies) ;
`edition-rendu.test.mjs` réécrit chaque case modifiable depuis sa ligne de la base et la compare au site construit.

### Bâtons magiques (sous-onglet Bâtons magiques de la ceinture)

Demande du propriétaire (2026-10-16) : « Il faudrait colorer toute la ligne de la couleur de la magie concernée. La colonne magie elle même n'est pas
utile. Il faudra un tooltip pour donner le lien vers l'objet de la gemme ou et du bois utilisé. Il faudrait une colonne "niveau" avec un slider de 1 à 3
à chaque fois. La case de la colonne "effet" se mettra à jour en fonction du niveau. Rajouter une colonne pour le prix. »

- En tête, son **panneau de règles** (« Panneaux de règles » plus haut ; id `batons-magiques`, l'ancre du sous-onglet) : l'introduction de la page
  « Bâton magique », puis la fabrication en tuile, replié comme ceux des autres onglets.
- Une ligne par magie (ordre des magies), **dans la couleur de sa magie sur le site** (la ligne colorée du gabarit depuis le 2026-10-29 : fond
  teinté, filet et liseré de la couleur, texte du thème, la pastille de la gemme dans la couleur pleine ; sa classe `.couleur-magie-<id>`,
  `lib/palette-css.mjs#classeDeMagie` : `--couleur`, et le texte le plus lisible, `--couleur-texte` ; ni style ni couleur dans la ligne ; demande du propriétaire du 2026-10-22 : « Partout il faut utiliser Que les couleurs du site » — la couleur de l'onglet « Bâton
  magique » du classeur, relevée le 2026-10-16, n'est plus lue), **sans colonne Magie** (le nom de la magie reste dans l'en-tête de la ligne pour les lecteurs d'écran, et dans les infobulles) :
  **Gemme | Bois | Niveau | Effet | Prix**.
- **Gemme** et **Bois** : le nom, en lien vers sa ligne de la page « Composants », avec son **infobulle** (`data-bulle`, `components/Infobulles.astro`) : sa
  magie, sa description, son prix (la gemme entière aux trois qualités, celle du niveau de la ligne en avant) et un lien « Voir dans Composants » (hors
  tabulation : le nom l'est déjà). La gemme est **la pastille des accessoires** (`.acc-gemme`, dans la couleur de sa magie, commune aux deux onglets :
  `styles/equipement/equipement.css`, qui lit `--couleur` / `--couleur-texte` de la classe de la magie, que porte la pastille, d'un bâton comme d'un
  accessoire ; ici un lien, avec un liseré qui la détache du fond de même couleur), **sans ligne pour sa qualité** (demande du
  propriétaire, 2026-10-16 : « La case des gemmes doit utiliser le même item que pour les accessoire. Une pastille. Et pas de 2em ligne pour la qualité
  de la gemme ») : la qualité du niveau se lit dans l'infobulle.
- **Niveau** : un curseur de 1 à 3 par ligne (`src/scripts/batons.mjs`, sans import) ; il pose `data-niveau` sur la ligne, et le CSS n'affiche que
  l'effet et le prix de ce niveau (chaque case les écrit tous, `data-niv`) et met sa qualité en avant dans l'infobulle de la gemme. Sans JavaScript : pas de curseur, chaque case écrit ses trois niveaux,
  chacun sous son nom.
- **Effet** : le bonus passif du niveau, tel qu'écrit (`baton_magique.bonus_brut`), **modifiable sur le site de dev** (R367 : `data-ed` sur l'effet de chaque niveau, rendu `baton-effet` ; ni création ni suppression) ; la case du niveau dans le tableau « Bonus passifs » de la page « Bâton magique » suit (`lib/corps-composants.mjs`, aussi au rejeu). Un effet que la fiche ne reconnaît pas reste du texte, affiché sans être compté (`lib/ceinture-texte.mjs#effetsDeBaton`).
- **Prix** : la source n'écrit pas de prix pour un bâton, seulement ceux de ses matériaux et la recette de chaque niveau (« 1 Gemme Commune + 1 bois
  [magie] ») ; le prix affiché est celui des **matériaux de la recette** : la gemme entière de la qualité du niveau + le bois (`lib/batons-db.mjs#prixDuBaton`,
  null si l'un des deux manque), en icônes de monnaie ; l'en-tête le dit en infobulle. Aucun coût de fabrication n'est ajouté.
- Pas encore modifiable sur le site de dev : les prix de la gemme et du bois se modifient dans « Composants » et suivent au build suivant.

## Accessoires (page `/ressources/accessoires/`) : le générateur d'accessoire

Demande du propriétaire (2026-10-14) : « Pas de tableau markdown. Au lieu de ça, je veux un générateur à accessoire », présenté comme la page des armes :
un bloc d'explication, plusieurs tableaux et, sur le côté, un encart qui décrit l'accessoire créé d'après ce qui a été sélectionné. La page est rendue
depuis les tables (`lib/accessoires-db.mjs`, `components/accessoires/AccessoiresPage.astro`, `styles/accessoires/`), jamais depuis son Markdown, dont
seules les consignes écrites sous chaque étape (« Accessoire trouvé ou bien accessoire vierge », « Ne peut dépasser 4 »…) s'affichent ; ses règles (avant
« ## CRÉATION D'ACCESSOIRE ») sont le panneau de règles de la page, déplié au départ (« Panneaux de règles » plus haut) ; le reste (tableaux) ne sert
qu'à la recherche et aux `[[liens]]`. Seul le panneau de règles se modifie sur le site de dev.

- **Tableaux** : Étape 1 Identité (`accessoire_emplacement`), Étape 2 Propriété (`accessoire_propriete`, plages du 1d100), Étape 3 Effet — un tableau
  par propriété (`accessoire_effet`), chacun dans son **onglet** (« Et plutôt que des menus déroulants : ces tableau soient derrière des onglets », demande du
  propriétaire du 2026-10-16 ; `components/Onglets.astro`, sans JavaScript les tableaux se suivent ; choisir une propriété ouvre son onglet, par
  l'évènement `onglets:ouvrir`, sans ancre dans l'adresse), la
  Malédiction sans tableau —, puis la Monture (`accessoire_monture`). Le dé de chaque table est son plus grand jet écrit (1d4, 1d100, 1d6, 1d20).
- **Compétence** (demande du propriétaire du 2026-10-16 : « Lignes trop longues et trop nombreuses », « ne pas avoir le nom de la caractéristique en dessous mais directement dans le titre »,
  « La valeur de "Bonus d’acquis" deviendrai un slider (qui peut être varié par un dé, ou saisi manuellement) ») : **une ligne par compétence**, titrée « Compétence Force » pour
  le « Compétence F » de l'onglet (`lib/accessoires-db.mjs#titreDeCompetence`, affichage seulement : `accessoire_effet.libelle` ne change pas, la fiche et
  le tableur s'en servent) ; le bonus d'acquis se règle au curseur, à son dé (1d20) ou par saisie, borné aux plages écrites (1 % à 20 % :
  `lib/accessoires-generateur.mjs#bonusBorne`), et donne le niveau dont la plage le contient, donc l'effet de la ligne (son identifiant, sa couleur, son
  prix écrit : `data-niveaux`, `lib/accessoires-generateur.mjs#effetDuBonus`, `src/scripts/accessoires.mjs#reglerLAcquis`) ; la ligne est construite au
  plus petit bonus ; une adresse dont le bonus sort de la plage de son effet prend le plus petit de cette plage (`bonusDeLAdresse`). Sans JavaScript :
  chaque plage écrite du bonus, son niveau et son prix écrit, sans couleur.
- **Dé** (« dans chaque tableau une case avec un icône de dé ») : l'en-tête de la première colonne des tableaux des étapes, pas la Monture (« Pas de
  random à faire sur la table des Montures ») ; un clic tire une ligne au hasard et affiche le jet ;
  la Compétence tire 1d6 (la ligne) puis 1d20 (son bonus d'acquis, porté par le curseur de la ligne). « Tirer un accessoire » suit
  les étapes 1 à 3 ; une malédiction (propriété 96-100 ou ligne MALÉDICTION d'un tableau d'effets) rend l'accessoire maudit et fait relancer depuis
  l'**étape 2, avec le même emplacement** (l'étape 1 n'est tirée qu'une fois) ; une seconde malédiction dans cette relance le **détruit** : il tombe en
  poussière, sans troisième tirage (décision R94 : « on relance tout l'item à partir de l'étape 2 (on garde le même emplacement) Dans le 2em roll si
  on retombe à nouveau sur "Malédiction", l'objet est DETRUIT et tombe en poussière » ; `lib/accessoires-generateur.mjs#tirerUnAccessoire`, testé).
  Chaque jet, de « Tirer un accessoire » comme du dé d'un tableau, passe par `apresUnJet` : une malédiction tirée rend l'accessoire maudit, ou le
  détruit s'il l'était déjà (par une malédiction ou par la case « Maudit » cochée) ; **le dé de l'étape 1** commence un nouvel accessoire (R94 garde
  l'emplacement dans la relance : relancer l'emplacement, c'est un autre accessoire) : ni maudit ni détruit, et rien d'autre ne change (propriété,
  effet, monture, gemmes) ; **un dé jeté sur un accessoire détruit** (étape 1, 2 ou 3, le dé d'acquis d'une compétence compris) commence aussi un nouvel
  accessoire avant d'appliquer la transition : un accessoire détruit ne revient jamais (« sans troisième tirage »), l'emplacement reste s'il n'est pas
  relancé ; **le dé de l'étape 2** retire un effet « MALÉDICTION » choisi (relancer l'étape 2, c'est refaire les étapes 2 et 3 ; un autre effet reste
  si la propriété est la même). « Tirer un accessoire » repart de zéro, ne tire l'étape 1 qu'une fois et s'arrête à la destruction ; un dé de
  tableau garde ce qu'il ne relance pas. **Un clic** n'est pas un jet : il ne commence pas d'accessoire, et une ligne de malédiction cliquée rend
  l'accessoire maudit, jamais détruit. « Détruit » ne tient que tant que la propriété ou l'effet choisi est une malédiction (`etatDeMalediction`) :
  choisir une propriété ou un effet qui n'en est pas une le lève (l'accessoire reste maudit), décocher « Maudit », « Tout effacer » et « Tirer un
  accessoire » lèvent tout ; cliquer un emplacement ou une monture n'y change rien. Le texte des règles de la page (la source) n'est pas réécrit :
  l'aide sous les boutons et l'encart disent la décision.
  Rien n'est inversé ni calculé : l'encart le dit (`noteDeMalediction`) — détruit : l'emplacement, la propriété et l'effet de la seconde malédiction,
  la monture si elle a été choisie à la main (pas celle d'office), sans niveau, gemmes ni prix, « Seconde malédiction : l'accessoire est détruit et
  tombe en poussière. » ; une malédiction choisie : relancer depuis l'étape 2, même emplacement.
- **Encart** (`src/scripts/accessoires.mjs`) : identité, propriété, effet (et sa remarque), niveau, gemmes avec la qualité de leur niveau (phrase des règles :
  classique aux niveaux 1 et 2, raffinée aux 3 et 4, parfaite au 5) et le prix d'un quart de chacune, monture, prix écrit dans le tableau, case « Maudit ».
  Choisir un effet choisit d'office la monture de son niveau tant qu'on n'en a pas choisi une (le prix écrit d'un effet compte les quarts de gemme de la
  qualité de son niveau et la monture de ce niveau : vrai pour 115 des 116 effets à prix ; « Grenat + Onyx » au niveau 4, 179 Ro, fait exception).
  **Gemmes au choix** (« Dans le cas où les gemmes sont au choix, laisser la possibilité d'en cocher 2 », « Cela mettra alors le prix à jour » ; puis,
  le 2026-10-16, « Pour l'intelligence, il faut aussi pouvoir cocher au moins deux des gemmes pour justement avoir le calcul du prix. » ; « au moins deux » est lu « deux », comme le 2026-10-14, question posée au propriétaire) : une case par gemme au
  choix, deux gemmes en tout — les quatre de l'Intelligence en laissent cocher deux, « Onyx + Grenat/Malachite » une (`gemmesAuChoix`,
  `gemmesCochees`) —, **dans la ligne de l'effet** (`components/accessoires/GemmesDeLEffet.astro`, cocher choisit la ligne) comme dans l'encart, un seul
  état ; les gemmes cochées, le prix se calcule (`prixDeLAccessoire` : les quarts à la qualité du niveau + la monture, la composition des prix écrits,
  que `test/accessoires-db.test.mjs` vérifie sur chaque effet à gemmes imposées) : dans la ligne avec la monture de son niveau (comme les prix écrits
  du tableau), dans l'encart avec la monture choisie.
  Recliquer une ligne choisie la retire. État dans l'adresse (`?emplacement=…&propriete=…&effet=…&acquis=…&monture=…&gemmes=…&maudit=1&detruit=1`),
  lu tel quel (aucune transition à la lecture ; `detruit=1` n'est retenu qu'avec une malédiction choisie, et il implique `maudit`).
- **Couleurs** : les lignes d'effet, de compétence et les montures (le fond du thème teinté à 12 % de la couleur, 20 % au survol ou choisies, un
  filet et un liseré de la couleur, le texte du thème, et le niveau de la ligne en pastille dans la couleur pleine) et l'encart (teinté à 8 %, cadre
  et liseré de la couleur) dans la couleur de leur niveau (demande du propriétaire, 2026-10-29 : « Je ne veux plus de ligne entièrement colorées de la couleur de la magie. Je péfèrerai une bordure ou un fond plus transparent de la même manière sont soint faites les tuiles de caractéristiques et de compétences dans la fiche de personnage »), celle des cases « Niveau 1 » à
  « Niveau 5 » du tableau Monture de l'onglet (`lib/accessoires-couleurs.mjs#COULEURS_DES_NIVEAUX`), posée par sa classe (`couleur-niveau-<n>`, que
  l'onglet émet ; l'encart reprend celle de la ligne de l'effet choisi : « Couleurs du site : la palette en classes ») ; une gemme dans la couleur de sa magie
  (la classe de la magie, sur sa pastille comme sur son infobulle, `bulle--gemme` : `--mag` ; l'encart copie la pastille telle quelle). **Pas de tableau des gemmes** : une infobulle par gemme (magie, description, prix d'un quart classique, raffiné, parfait).
- Sans JavaScript : tous les tableaux, l'un après l'autre, sans encart, dé, curseur ni case à cocher. `test/accessoires-generateur.test.mjs`, `accessoires-db.test.mjs` (tables complètes :
  chaque jet a sa ligne), `accessoires-html.test.mjs` (site construit), `accessoires-script.test.mjs` (le script dans un faux navigateur : malédiction,
  R94).

## Composants (`/ressources/composants/`) : tout ce qui sert à fabriquer sans être consommé

Demandes du propriétaire (2026-10-14) : « un onglet "Composants". Il comprendra les tableaux des gemmes, des matériaux, la monnaie, et l'ensemble des
tables de l'onglet "équipement inventaire". […] chaque élément est modifiable en édition, supprimable, ajoutable » ; « Il faut aussi y mettre la table des
fruits. Ainsi que tout ce qui n'est pas directement des consommables mais qui peut servir pour fabriquer les potions / fioles et autres ». La page n'a pas
de page du wiki : elle est rendue depuis les tables (`src/pages/ressources/composants.astro`, `lib/composants-db.mjs`, `components/composants/`,
`styles/composants/`, lignes : `lib/composants-rendu.mjs`), **un onglet par tableau**, comme la page « Équipement » (demande du propriétaire du
2026-10-17 : « à l'image de la page d'équipement avoir des onglets pour chaque table. Il faudrait aussi qu'elles soient modifiables et directement liées
en base »). Au menu, elle est la première page d'Équipement › Artisanat (`/regles/artisanat/` ; réponse du propriétaire du 2026-10-18 : « Composants en
Artisanat ok ») :

- **Monnaie** (`monnaie`) : nom, symbole (son icône, décision R61), valeur en RF ; les conversions vers les plus petites (« 1 PP = 1 000 RO = 100 000 RF »)
  sont celles qui tombent juste, comme le CONVERTISSEUR de l'onglet (`lib/composants-champs.mjs#conversionsDe`). Le RF est l'unité (il vaut 1 et ne se
  supprime pas). L'onglet est **figé** sur le site de dev (décision R219 (3) : « Ni création, ni modification, ni suppression dans l'onglet Monnaie ») :
  ni nom, ni abréviation, ni valeur ne se modifient, aucune monnaie ne se crée ni ne se supprime (les valeurs et le nom l'étaient déjà : R61, R193).
- **Matériaux** (`ressource` de genre `materiau` et table `materiau`) : la **seule source** des matériaux (décision R62) — matière (dans la couleur de
  l'onglet « Armes » : sa pastille porte la classe `couleur-materiau-<id>`, `par-defaut` sans couleur, que la page émet, `cssDesFamilles(['materiau'])`), type d'après l'armure (Léger, Intermédiaire, Lourd, Autres : migration `0041-materiaux-types`), prix, description, effets sur une
  arme (`materiau_arme`), et ce qui les utilise (armes, armures, boucliers, montures d'accessoire). La **fabrication** d'une matière (sa recette,
  « 10 minerais de fer + 1 charbon + Bas Fourneau » : table `recette` de genre `materiau`, en lecture) est la colonne du tableau MATÉRIAUX des onglets
  « Armures » et « Bouclier », qui a quitté la page « Équipement » (demande du propriétaire, 2026-10-16) ; l'Os, de la page des armes, n'en a pas ; la
  recherche de la page la lit aussi (« fer » trouve l'Acier, dont la recette en demande). Les
  pages des armes et des armures les reprennent en lecture : le nom suit partout, le type la fiche d'armure (`materiau.type`, « Autres » refusé
  pour un matériau d'armure) ; le prix d'un matériau d'arme est celui de sa ressource (migration 0172).
- **Gemmes** (`gemme`) : magie, gemme, description, prix de la gemme entière (bâton magique) et d'un quart (accessoires), par qualité.
- **Bois** (`bois`) des bâtons magiques : magie, bois, description, prix.
- **Ingrédients d'alchimie** (`ingredient_alchimie`, doc « Alchimie » › Liste d'ingrédients) : la **table des fruits** (les ingrédients de type
  « Fruit » : catégorie — amplificateur majeur ou catalyseur —, type, affinité), puis un tableau par catégorie (Solvant, Essence, Amplificateur,
  Catalyseur, Stabilisateur) sans les fruits.
- **Équipement** : les six tableaux de l'onglet « Équipement inventaire » (Végétaux, Animaux, Autres, Matos aventures, Matos fabrication — fioles de
  verre et kits d'alchimie compris —, Matos projectile).

Les potions, livres et parchemins (des consommables) n'y sont pas. Une recherche filtre les lignes de tous les tableaux (`src/scripts/composants.mjs`) :
chaque onglet dit combien de lignes il garde, un onglet sans ligne trouvée s'estompe, et si l'onglet ouvert n'en a plus, le premier qui en a s'ouvre.

**Onglets** (`components/Onglets.astro`, posé une fois par `ComposantsPage.astro`) : chacun est une ligne de la table `composant_onglet` (migration
`0057-onglets-des-composants`) — son id est l'ancre de l'onglet et l'id du panneau (`section.composants-panneau`) de son tableau (`monnaie`, `materiaux`,
`gemmes`, `bois`, `fruits`, `ingredients-<catégorie>`, `objets-<section>` : `lib/composants-db.mjs#TABLEAUX_DES_COMPOSANTS`), son **titre** est le nom de
l'onglet, sa **note** le texte au-dessus du tableau (facultative), son `ordre` sa place dans la barre. Un tableau sans onglet ou un onglet sans tableau
arrête le build (`ongletsDeLaPage`). Les anciennes ancres (`#materiaux`, `#objets-matos-projectile`, `#composant-…` d'une ligne) ouvrent leur onglet.
Sans JavaScript, les panneaux se suivent, chacun sous son titre.

**Mode modification** (site de dev, `src/scripts/edition/composants.mjs`, `serveur/edition-composants.mjs`) : le titre de chaque onglet (le titre de son
panneau, affiché en mode modification ; l'onglet le reprend à l'enregistrement) et sa note (vidée : sans note) — ni création ni suppression d'onglet ;
chaque case se modifie (nom, prix,
description, prix d'une gemme, type et affinité d'un ingrédient) ; ce qui en est tiré est recalculé (prix en RF,
type sans « (majeur) », marque majeur, affinité — créée si elle est nouvelle). L'onglet **Monnaie** n'offre aucun contrôle (R219 (3) : ni « + Ajouter »,
ni case modifiable, ni « Supprimer » ; seuls le titre et la note de l'onglet se modifient) : le service refuse en `409` toute écriture de la table
`monnaie` (`lib/edition-modele.mjs#TABLES_FIGEES`, API v1 comprise), sauf au rejeu d'un lot ancien du journal, qui passe (R220 (1) ; le renommage
d'une monnaie y reste en conflit, R193). Un bouton « + Ajouter » sous chaque autre tableau (une
gemme ou un bois pour une magie qui n'en a pas : « une par magie » ; un « (majeur) » seulement pour un amplificateur) ; « Supprimer » sur chaque ligne que
rien d'autre ne cite — un composant cité par une armure, une recette, un effet d'accessoire… ne se supprime pas (le bouton grisé dit pourquoi). Un objet
supprimé reste dans l'inventaire ou la ceinture d'une fiche de personnage, sous son nom, sans lien au catalogue, avec une note datée qui demande de mettre
la fiche à jour (décision R60, `serveur/fiches-retraits.mjs#OBJETS_AU_CATALOGUE`). Partout, les prix montrent leurs monnaies en icônes (R61) et un montant se décompose en PP / RO / RF (« 1245,5 RO » : 1 PP 245 RO 50 RF ; R63, `lib/monnaies.mjs`).
Le corps Markdown des pages qui écrivent ces composants suit, case par case (`lib/corps-composants.mjs`) : « Équipement inventaire » (lignes des objets,
MONNAIE et CONVERTISSEUR), « Armures » et « Bouclier » (prix et description d'un matériau ; son nom par `lib/corps-armes.mjs#corpsAvecMateriauRenomme`,
avec la page des armes), « Accessoires » (monture, gemmes et leurs combinaisons « A + B »), « Bâton magique » (gemmes et bois), « Liste d'ingrédients ».
Tests : `serveur-edition-composants.test.mjs`, `corps-composants.test.mjs`, `composants-onglets.test.mjs` (les onglets de la base), `composants-html.test.mjs` (site construit).

## Pages de classe : un gabarit commun, alimenté par la base

Les 39 pages de `/classes/<classe>/` sont rendues comme les pages de magie et de race : `components/classes/ClassePage.astro` (avec `ClasseDons`, `ChoixDeDons`, `DonCarte`) affiche
les lignes des tables lues par `client/src/lib/classes-db.mjs` : `classe`, `categorie_classe`, `specialite`, `capacite`, la vue `v_capacite_exclusive`, `type_don`, `classe_maitrise_arme`,
`classe_maitrise_armure`, `classe_objet_depart`, `objet_depart`, `classe_annexe`. **Aucun tableau Markdown** (le « Don de départ » est en tuiles, le tableau sans titre du Mage Bleu en cartes),
pas de source citée ; le Markdown de la page ne sert plus qu'à la recherche et aux `[[liens]]`. La classe d'exemple, sans ligne dans `classe`, garde le rendu Markdown.

- **Bandeau** : catégorie du Sommaire, santé, chakra et barrière de départ, « Classe magique +4 AM » (la classe elle-même, ou seulement « avec la spécialité … » quand c'est le don
  de cette spécialité qui le dit : classes raciales, Flagelleur ; `lib/classe-magique.mjs`), « Classe raciale » avec le lien vers la race.
- **Couleur** (demande du propriétaire), sur toute la page comme celle d'une magie, d'après la catégorie de `/classes/` (`lib/class-groups.mjs#classColor`, testé) : rouge pour les
  physiques de mêlée, vert pour les physiques à distance, bleu pour les magiques, violet pour les raciales (hybrides), jaune pour les spéciales (Parleur compris). Repère visuel sans valeur de règle.
  La page pose la classe de la catégorie (`couleur-classe-<catégorie>`, `palette-css.mjs#classeDUneClasse` : famille `classe`, émise par la page), que
  `styles/classe/base.css` lit en `--cla` ; jamais un style (« Couleurs du site : la palette en classes »).
- **Menu latéral** (demande du propriétaire : « les 5 types de classes en menu à dérouler avec un seul menu déroulable à la fois », celui de la classe affichée ouvert par défaut ; R321, étape 4 de l'imbrication des menus de page) :
  les cinq catégories de `/classes/` (`lib/class-groups.mjs#groupClasses`, Parleur sous « Spéciales » compris) sont des **sous-groupes repliables de « Les classes » dans le menu latéral du site** (`lib/menu-sous-entrees.mjs#sousEntreesDesClasses`), chacun un bouton sans lien avec son point de couleur (`couleur-classe-<catégorie>`, famille `classe` émise par `MenuDuSite.astro`) et ses classes dessous, par nom. Repliés partout ; celui de la classe affichée est ouvert d'office et la classe marquée (`aria-current="page"`). **Une seule catégorie est ouverte à la fois** (R321 (6) : « Oui, une seule à la fois ») : chaque sous-groupe porte `data-accordeon="classes"` (posé par `menu-rendu.mjs` d'après `accordeon` de `sousEntreesDesClasses`), et le script de `MenuDuSite.astro` referme les sœurs quand l'une s'ouvre (une sœur refermée est gardée comme repliée dans `menu-du-site:etat`) ; au chargement, la catégorie de la page l'emporte, sinon la première ouverte. Les autres groupes, et les classes elles-mêmes, ne sont pas concernés. Les sections de la page (R321 (6) : présentation, chose à savoir, spécialités, départ, dons, tableau de l'onglet, puis une entrée par spécialité qui a des dons) sont des **ancres sous la classe affichée**, sur sa page seulement (`lib/classe-ancres.mjs`, posées par `pages/[type]/[slug].astro` comme celles d'une magie ; la barre `classe-nav` de la page n'existe plus) ; le mode modification les redessine quand une spécialité ou un don est créé ou supprimé (`scripts/edition/classes.mjs`). L'ancien menu de page, sa feuille `styles/classe/menu.css`, son tiroir propre et sa bande n'existent plus : sous 56rem, c'est le tiroir du menu du site. Testé dans `test/classes-html.test.mjs` et `test/menu-sous-entrees.test.mjs`.
- **Sections** : présentation et « Chose à savoir », descriptions des spécialités (un article par spécialité qui a des dons, caché tant qu'il n'a ni description ni remarque :
  le mode modification l'ouvre pour le remplir), « Au départ » (maîtrises, arme, armure, inventaire : chaque objet du glossaire a son infobulle, « A OU B »
  est un emplacement à deux options), **Dons**, tableau sans titre de l'onglet (Mage Bleu : une carte par magie).
- **Dons** (les « capacités » des onglets ; demande du propriétaire : c'est leur nom) : disposés **comme l'onglet** (`lib/classe-dons.mjs#plateauDeDons`, testé dans
  `test/classes-dons.test.mjs`), de haut en bas : les dons reçus sans choix (colonne P : niveaux 1 et 5), les deux spécialités (une seule au choix : elle exclut l'autre et
  tous ses dons), et le don du niveau 20 en bas ; l'Archimage a des groupes de 2 ou 3 dons au choix. **Spécialités en onglets** (demande du propriétaire) : le premier dans le coin gauche,
  le second dans le coin droit (comme les bannières A17 et X17), une pastille « ou » entre eux ; l'onglet ouvert montre le cartouche de la spécialité puis ses trois choix sur toute la largeur.
  Motif « tabs » de l'ARIA (flèches, Début, Fin) posé par le script commun `components/Onglets.astro` ; une adresse ou un lien vers une spécialité ou un de ses dons (`#don-…`, la fiche du don) ouvre son onglet ;
  sans JavaScript et à l'impression, les deux spécialités se suivent avec leur titre ; une classe qui n'a qu'une spécialité (l'autre supprimée sur le site de dev) la montre seule,
  sans « Au choix » (« Niveau 10 : la spécialité de la classe. »). **Chaque choix est encadré** (« Au choix · Niveau N : un seul des deux »), ses options **côte à côte**
  (l'une sous l'autre sur un téléphone) avec une pastille « ou » entre elles ; les choix sont ceux de la vue `v_capacite_exclusive` (la disposition de l'onglet fait foi), le test
  vérifie qu'ils coïncident. Une carte de don : niveau, nom (lien vers la fiche), type (nom du guide, sa définition en infobulle, un `title`) et sa précision telle qu'écrite (« 2 fois/Combat »),
  effet, remarque du classeur. Ancre `#don-<slug>` : la fiche d'un don y renvoie.
- Le CSS est dans `client/src/styles/classe/` (et `styles/magie/tooltips.css` pour les infobulles), injecté par `ClassePage.astro` (`?raw`) seulement. `test/classes-html.test.mjs` contrôle
  le site construit (la CI le lance après le build).

**Pour changer une classe ou un don, on change la base**, depuis le site de dev (mode modification : ses champs, et des spécialités et des dons créés ou supprimés,
D11 ; `docs/serveur.md`, « Édition ») ou par une migration (`data/migrations/NNNN-<nom>.sql`, voir `docs/sql/remplissage.md`) : modifier le `.md` fabriqué n'a plus d'effet sur la page.
Une page construite avant une création ou une suppression est redessinée par le mode modification avec le même HTML (`lib/classe-dons-rendu.mjs`, testé contre le site construit).

## Les pages du guide : rubriques et sommaires

Le guide n'est plus un seul livre de 24 chapitres servi sous `/guide/` (demande du propriétaire, 2026-10-16 puis 2026-10-18 : « éclater le guide pour
retravailler pleinement l'organisation des onglets et de la présentation »), ni deux livres lus dans l'ordre (2026-10-18 : « refaire toutes les anciennes
pages du guide. Retirer le mécanisme de swipe, et les flèches suivant / précédent et la pagination ») : les pages `guide/<slug>` (famille `docs`, ids
inchangés) sont rangées par le **plan du site**, `client/src/lib/livres.mjs` (sans import, testé par `test/livres.test.mjs`), qui donne à chacune son
adresse (`adresseDuGuide`, par `lib/metiers.mjs#adresseDePage` : `[[liens]]`, recherche et index la suivent). Seuls des libellés de
navigation y sont écrits (titres de rubrique, de groupe, libellés des liens) ; les textes sont ceux de la base, sauf une exception : la
présentation du lien Discord de l'accueil (`LIENS_ET_RENCONTRE.liens[].presentation`, plus bas), écrite dans le plan, donc ni modifiable sur le site de
dev (un commit la change) ni cherchée par la recherche.

Une page des Règles peut aussi vivre **hors de tout menu** : c'est une **page de notion** (chantier 3 des mots-clés, R309 (7), `docs/chantier-pages-de-notion.md`),
la page d'un mot-clé sans autre élément (un type de sort, une monnaie, un type de dégâts, une notion du Glossaire). Une page `guide/<slug>` que ni Découvrir, ni un
onglet des Règles, ni le Guide du MJ ne range est admise par `lib/livres.mjs#verifierLePlan` (`estHorsDuPlan`, `estUnePageDeNotion` : pas une page d'exemple ; un nom
réservé, ou l'id d'un onglet, arrête toujours le build) : elle est servie à `/regles/<slug>/` comme les autres, **sans menu latéral**, avec un fil d'Ariane
« Accueil › Glossaire » (`filDAriane(id, { notion })`, `GLOSSAIRE` ; `placeDansLeGuide` la range sous la rubrique « Glossaire » pour les notes de version), et
`PageDuGuide.astro` pose `data-ed-notion` sur son corps pour le mode modification. Aucun onglet n'est créé (R185 (7) : les onglets sont fixes). Elle n'a **pas de
résumé** (facultatif pour une page hors plan, obligatoire dans un onglet) et son texte est la seule ligne `<!-- guide:notion -->` : rien à écrire ni à recopier,
la recherche n'y lit aucun texte. Le service la crée (`serveur/edition-notions.mjs` : `docs/serveur.md`, ligne « Pages de notion » de l'édition des règles).

- **Découvrir** (`/decouvrir/`, en tête de la rubrique Règles du menu — l'ancienne rubrique Découvrir, renommée le 2026-10-29 —, faite pour être vue
  même des non-membres ; `DECOUVRIR`) : **une page par entrée du menu** (choix du propriétaire du 2026-10-18) — « Bienvenue » (servie à `/decouvrir/`,
  entrée « Découvrir » du menu ; elle absorbe « Le jeu de rôle, comment ça marche ? », et n'a plus de sommaire) et « L'univers »
  (`/decouvrir/l-univers/` ; race, magie, classe ; dessous, un bloc de navigation rendu par le gabarit, `RUBRIQUES_SOUS_LA_PAGE`, mène aux Races, aux
  Magies et aux Classes). « Créer son personnage » n'y est plus depuis R184 : c'est l'introduction de l'onglet « Fiche de personnage ». Discord,
  Tipeee et l'encart « Notre prochaine rencontre IRL » sont sur l'accueil (plus bas) ; plus de page « Liens ». Les trois cartes « Par où commencer ? »
  de l'accueil (`PAR_OU_COMMENCER`) : Bienvenue, L'univers et « Créer son personnage » (`/regles/creer-son-personnage/`, défaut confirmé par le
  propriétaire), sous la phrase « Première visite ? Commencez par Découvrir : le jeu, son univers et la création d’un personnage. ».
  **Plus de page « Rejoindre une partie »** (demande du propriétaire du 2026-11-05 : « Efface la page "Rejoindre une partie" et son lien. ») : ni dans
  la base, ni au menu, ni sur l'accueil ; son ancienne adresse `/decouvrir/rejoindre-une-partie/` n'est renvoyée nulle part (réponse « Page 404
  (Recommandé) ») : la page 404 la dit introuvable, comme `/decouvrir/liens/`.
- **Les onglets des Règles** (décisions R184 et R185, migration `0091` ; rubrique Règles du menu, après Découvrir et L'univers) : « Fiche de
  personnage », « Mécaniques générales », « Les combats », « Exploration », aucun onglet « Autre ». **Le plan est une donnée de la base**, jamais
  écrit dans le code : tables `regles_onglet` (id, titre, ordre, page d'ouverture) et `regles_onglet_entree` (le menu latéral de chaque onglet, dans
  l'ordre : une page `guide/…`, dont le libellé est le titre ; un lien vers une autre adresse du site, l'Artisanat ; ou une entrée « bientôt »,
  grisée sans lien, aucune aujourd'hui). `lib/plan-des-regles-db.mjs#chargerPlanDesRegles` le lit ; celui qui charge les pages l'installe dans
  `lib/livres.mjs` (`installerLePlan`, qui contrôle sa forme : `lib/wiki.ts` au build, le service à son démarrage) : `livres.mjs` reste sans import,
  et une fonction qui a besoin du plan (`ongletsDesRegles`, `ongletDe`, `menuLateralDe`, `filDAriane`, `placeDansLeGuide`, `verifierLePlan`) lève
  une erreur claire s'il n'est pas installé. **Adresses à plat** : toute page d'un onglet est à `/regles/<slug>/` (les pages des anciennes Bases
  gardent la leur) ; l'adresse ne dépend pas du plan (`adresseDuGuide` : la chaîne de l'édition du navigateur, qui ne le reçoit pas, la calcule
  aussi). Le `<slug>` est celui de l'id, sauf exception voulue par le propriétaire, figée dans `ADRESSES_RENOMMEES_DU_GUIDE` (id inchangé) : R228,
  `guide/liste-des-effets-mode-super` à `/regles/mode-super/`, puis R272 (migration `0124`), `guide/fiche-inventaire-sac-a-dos` à `/regles/inventaire-sac-a-dos/` ; aucune page ne prend ces adresses (`verifierLePlan`, et le service ne crée pas
  `guide/mode-super`). Chaque onglet est à `/regles/<onglet>/` (`pages/regles/[...page].astro`), qui montre sa page d'ouverture sous le titre de l'onglet, avec
  un `<link rel="canonical">` vers `/regles/<slug>/` ; `/regles/` (`pages/regles/index.astro`) montre celle du premier onglet. Les ids des onglets,
  `artisanat`, `avancees` et `glossaire` (la page du Glossaire) sont des noms réservés (`nomsReserves`) : aucune page ne les prend. Chaque page est une **sous-entrée de son onglet dans le menu latéral du site** (R321, étape 1 de l'imbrication des menus de page ; le menu qui était à côté de la page, sur le modèle de la chronologie — demande du propriétaire du 2026-11-05 pour Les bases —, n'existe plus : ni `MenuLateral.astro`, ni sa feuille, ni les classes `lateral*`). L'entrée de l'onglet garde son lien (le titre de l'onglet) et un petit chevron déplie ses pages (`lib/menu-sous-entrees.mjs`, d'après le plan : `lib/livres.mjs#menuLateralDe` ; une seule liste sans groupes, l'entrée affichée marquée `aria-current="page"`, une entrée « bientôt » grisée par `nav-soon`). Repliées partout, celles de l'onglet qui contient la page sont ouvertes d'office (comme Introduction) ; sous 56rem, c'est le tiroir du menu du site. Liens ordinaires, tout se lit sans JavaScript. La page (`PageDuGuide`, son pied de page compris) est seule dans `<main>`. **L'onglet marqué au menu du site** (`entree` de `layouts/Base.astro`) vient du plan, pas de l'adresse ; toute adresse sous `/regles/`
  ouvre la rubrique Règles (`autres` de `lib/nav.mjs`), sauf l'onglet Fiche de personnage, entrée de la rubrique Personnages (R385 ; R319 : la rubrique d'une page
  d'onglet suit son onglet du plan, `rubriqueCourante`). `lib/nav.mjs` n'importe rien : les chemins des onglets sont écrits à part (leur libellé est le
  titre de la table `regles_onglet`, lu par `lib/menu-db.mjs`), et `test/nav.test.mjs` les compare à la table. Fil d'Ariane « Accueil › <onglet> ». La page « Artisanat » (`/regles/artisanat/`) est
  une entrée lien d'Exploration : sa sous-entrée est marquée ; au menu du site, c'est une entrée des Ressources (R319), et l'onglet Exploration reste marqué dans les Règles. Le mode modification du site de
  dev porte sur la page affichée (adresses des onglets comprises). Le texte des pages reste celui de la base : rien n'est réécrit.
  **Sur le site de dev** (lot de l'édition des menus ; demandes du propriétaire : « changer l'ordre des menu latéraux (par un glisser déposer) », « ajouter
  / supprimer une page » ; réponses « Règles + Races », « Oui, par une liste », « Titre, onglet, résumé », « Refus si citée, puis 404 » ;
  `src/scripts/edition/menus.mjs`, le geste `glisser.mjs`, la logique `lib/ordre-des-menus.mjs` ; le service : `docs/serveur.md`, « Plan des Règles et
  liste des races ») : les sous-entrées de chaque onglet (l'Artisanat compris) dans le menu du site (R321 (3)) portent leur onglet (`data-ed-menu="onglet:<id>"` sur la liste) et, sur chaque entrée, l'id
  et le rang de sa ligne de `regles_onglet_entree` (`data-ed-entree`, `data-ed-rang` ; `lib/livres.mjs#editionDuMenuLateral`). En mode modification :
  une poignée devant chaque entrée (pages, lien, « bientôt ») la fait glisser à la souris ou au doigt (Pointer Events ; `touch-action: none` sur la
  poignée seule ; défilement automatique ; Échap annule) ou au clavier (↑ ↓, Début, Fin ; la nouvelle place annoncée, `aria-live`) ; « Enregistrer » envoie une opération `ordonner` par menu changé. Sous le menu d'un onglet, **« + Ajouter une page »** : titre,
  onglet (celui du menu) et résumé, tous obligatoires, sans source ; l'adresse `/regles/<slug>/` est tirée du titre (un renommage la recalcule et l'ancienne redirige, R316) ; la page est créée tout de
  suite, en fin de menu, avec le texte « À compléter. », puis s'ouvre : tant que le site n'est pas reconstruit, la 404 la dessine (fil
  d'Ariane, titre, texte en place, bandeau « Page créée sur le site de dev » ; `edition/nouvelles.mjs`). Une entrée « bientôt » a **« Créer la page »**
  (son libellé pour titre, son onglet ; la page prend sa place). Sous le titre d'une page du guide, son **résumé** (une ligne ; `edition/guide.mjs`),
  puis, pour une page des Règles, la liste **« Onglet »** (la page passe en fin du menu de l'autre onglet, son adresse ne change pas ; désactivée pour
  la page d'ouverture d'un onglet) et **« Supprimer »**, absent seulement pour une page que le service protège (`protection` de
  `GET /api/edition/plan/`, `lib/ordre-des-menus.mjs#boutonSupprimer`) : une page citée le garde, et son refus liste en liens les textes qui la citent,
  à corriger d'abord (décision du leader-technique) ; la suppression part avec « Enregistrer », après confirmation, puis on revient à l'onglet. Les
  menus sont redessinés d'après le plan vivant (`GET /api/edition/plan/`) au chargement quand le plan a changé depuis la construction, en passant en
  mode modification et après l'enregistrement ; avant la reconstruction, une page supprimée mais encore construite montre à la place de son texte un
  avis « Page supprimée sur le site de dev » et un lien vers son onglet, et `/races/` (pastilles et tableau des magies innées) suit le nouvel ordre
  des races, comme leur menu ; le libellé d'une entrée de page suit le titre de
  la page modifié (demande du propriétaire : « Changer le titre avec l'édition devrai aussi changer le nom sur le menu lattéral »), même pendant sa
  saisie. Les onglets eux-mêmes : le titre se modifie (R319 (5) ; il était fixe, réponse « Non, fixe »), l'ordre et la page d'ouverture se modifient et un onglet se crée (R385, sur le site de dev : `docs/serveur.md`, « Plan des Règles »), aucun ne se supprime.
  **Plan strict** (`verifierLePlan`, au build) : toute page `guide/…` qui n'est pas d'exemple est dans Découvrir, un onglet ou le Guide du MJ, sinon
  le build s'arrête en la nommant (l'ajouter à `regles_onglet_entree`) ; la cible d'un renvoi figé d'une ancienne adresse (ci-dessous) peut, elle,
  manquer (une page des Règles supprimée sur le site de dev : rien ne la protège pour cela) : son ancienne adresse donne alors la 404 (R185 (6)) ; une page d'exemple (la fixture `guide/utiliser-ce-wiki`) garde une adresse
  de repli à `/regles/<slug>/`, sans entrée de menu ni fil d'Ariane. Plus de « Les bases » ni de « Règles avancées » (R184) : leurs anciennes
  adresses sont renvoyées (plus bas). Le Lexique (2026-11-05, « Supprime la page lexique. ») : ses entrées sont des mots-clés du glossaire (migration
  `0090`), ses adresses `/regles/lexique/` et `/guide/lexique/` mènent au Glossaire, `/regles/glossaire/` (R190 ; `PAGES_RETIREES`, ci-dessous ; à
  `/recherche/` jusqu'à ce que le Glossaire ait sa page, réponses du propriétaire du 2026-11-06).
- **Les couleurs** : Découvrir et **la création du personnage** (« Créer son personnage » et ses six étapes, `PAGES_DE_LA_CREATION`) prennent celles des
  anciennes parties (`PARTIES` ; Découvrir #2a6f97, Créer son personnage #2e7d4f ; Jouer #b03030 et Progresser #6a4a9c ne servent plus qu'à la fiche,
  Pour aller plus loin #5a6470 plus à rien ; valeurs dans `lib/parties-couleurs.mjs`), qui restent celles des quatre zones de la fiche : la page a le
  filet de son titre, ses intertitres et ses blocs dans la couleur de sa partie (`partieDeLaPage`, sans le plan ; la classe `.couleur-partie-<id>` :
  « Couleurs du site : la palette en classes »), une carte de l'accueil aussi. **Les autres pages des onglets n'ont pas de couleur de partie** :
  l'accent du site, comme le Guide du MJ (réponses du propriétaire du 2026-11-05 : « Une seule couleur », puis « Accent du site » ; `partieDeLaPage`
  rend null). Une page vers laquelle mène un mot-clé coloré prend la couleur de ce mot-clé (migration `0098`, réponse Q5 ; les mots-clés de la
  création et de Découvrir reprennent la couleur de leur partie : le rendu ne change pas) : « Couleurs du site : la palette en classes ».
- **Toute page du guide est une page simple** (`components/guide/PageDuGuide.astro`, servie par `PageDuPlan.astro`, à côté du menu latéral pour une
  page d'un onglet) : fil d'Ariane vers Découvrir, son onglet ou le Guide du MJ (`filDAriane`), titre, texte coupé à ses blocs tirés de la
  base, puis ses mots-clés (`components/PiedDePage.astro`). **Plus aucune source sous une page**, quelle qu'elle soit (réponse du
  propriétaire du 2026-10-22, G43 : « Plus de sources ailleurs que dans les archives. On va épurer un peu ce qui est redondant. ») : `sources:` reste
  dans le frontmatter et la base (`page_source`, `source`), que `/archives/` lit. Ni flèches, ni touches ← →, ni glissement du doigt, ni pagination,
  ni numéro de chapitre. Le retour arrière du navigateur au glissement horizontal est empêché pour tout le site (`html { overscroll-behavior-x: none; }`,
  `styles/global/base.css` ; réponse du 2026-10-22 : « Supprime juste le swipe. ») ; sur iOS, le geste qui part du bord de l'écran est celui du
  système et aucune règle CSS ne le bloque. Les pages du Guide du MJ gardent le badge « Guide » à côté du titre et la ligne « Aussi appelé » ; celles
  de Découvrir et des onglets n'ont ni l'un ni l'autre (réponse du propriétaire du 2026-11-05 : « Retirer, comme Les bases »).
- **Un sommaire** (`components/guide/Sommaire.astro` : le titre lié et le résumé de chaque page, tel que la base l'écrit, rien si elle n'en a
  pas ; aucune couleur de partie) : « **Guide du MJ** » (`/mj/`, rubrique Règles, [MJ] (R319) : « Un maître du jeu », le guide pour MJ et « « Campagne » ou
  « Scénario one shot » ? », qui y passe, choix du propriétaire du 2026-10-18), pages à `/mj/<slug>/` ; le même composant sert à l'Artisanat. Les
  onglets des Règles n'ont pas de sommaire (menu latéral, plus haut). « Les documents des règles » et son bloc `documents` sont supprimés (R184 (9)).
- **Artisanat** (`/regles/artisanat/`, `lib/livres.mjs#ARTISANAT`) : un sommaire de pages d'autres types — Composants (titre et description de la page,
  `lib/composants-db.mjs`, faute de ligne `page`), les pages d'alchimie et les règles des métiers —, entrée lien du menu latéral d'Exploration (R184 ;
  plus au menu Équipement). La page Composants reste dans l'Équipement (`ressources/`), son fil d'Ariane mène à l'Artisanat.
- **Sur l'accueil**, après « Par où commencer ? » depuis l'identité F (R390 (3)) (`/`, `pages/index.astro` ;
  `components/accueil/LiensEtRencontre.astro`, `LIENS_ET_RENCONTRE`, styles `styles/accueil/liens-et-rencontre.css` ; demandes du propriétaire du
  2026-10-23 : « Ces 3 blocs auraient plus leur place dans l'onglet d'acceuil. », puis, pour leur place, « Sous la bienvenue et le carrousel »).
  Leur rendu reste celui de Bienvenue (réponses du propriétaire du 2026-10-23 : à « Faut-il lever la limite de largeur de lecture (46rem) du texte
  des cadres Discord et Tipeee ? », « Non, garder tel quel » ; à « Faut-il harmoniser la taille des titres Discord/Tipeee avec celle de
  l'encart ? », « Non, garder tel quel »).
  Avant : sur la page Liens, puis sous le texte de Bienvenue (réponses du propriétaire du 2026-10-22, G34 : l'encart et les présentations passent sur
  Bienvenue, « Bonne idée. », et la page Liens qui les portait est supprimée, « Plus d'entrée Liens au menu : tout est sur Bienvenue. L'ancienne
  adresse renverrait vers Bienvenue. »). L'ancienne adresse `/decouvrir/liens/` n'est plus renvoyée nulle part (réponse du propriétaire du
  2026-10-23 : « supprimer ce lien ») : la page 404 la dit introuvable. Un lien écrit dans une page y mène par son ancre
  (Bienvenue : `/#lien-discord`). Dans l'ordre : le serveur Discord « L'univers de Maverick » et Maverick JDR sur Tipeee (liens donnés par le propriétaire, 2026-10-16 et 2026-10-18), chacun
  sous son titre (un `h2` qui porte le lien, au niveau de celui de l'encart : la navigation par titres les trouve ; ancres `#lien-discord`,
  `#lien-tipeee`, celles de l'ancienne page, figées) et suivi de sa **présentation** :
  - Discord : `LIENS_ET_RENCONTRE.liens[].presentation`, Markdown écrit dans le plan (demande du propriétaire : « Étoffe un peu la présentation pour les
    liens Discord et Tipeee »), d'après le texte d'accueil du propriétaire et `docs/sources.md` ;
  - Tipeee : **la partie « Bienvenue » de la page Tipeee elle-même, reprise telle quelle et en direct** (G36 : « autant en faire un hook pour que ça
    reprenne directement le texte au cas où il change sur Tipee », « La partie « Bienvenue » », « En direct par le serveur » ; `docs/sources.md`,
    « Tipeee ») : au build, les paragraphes de l'instantané livré avec le site (`sources/tipeee/bienvenue.json`, `lib/tipeee.mjs`), en texte seul, dans
    une citation ; puis le script de l'accueil (`src/scripts/tipeee.mjs`) demande au service le texte qu'il relit sur Tipeee (`GET /api/tipeee/`,
    `docs/serveur.md`, « Tipeee ») et, s'il diffère, remplace les paragraphes (`textContent` seulement : jamais de HTML de Tipeee). Sans service
    (version portable, service injoignable) ou sans texte valable, l'instantané reste. La reformulation de l'ancienne page Liens a disparu.

  Puis l'encart **« Notre prochaine rencontre IRL »** (`LIENS_ET_RENCONTRE.rencontre`, ancre `#prochaine-rencontre` ; « pour faire la place à une annonce
  dédiée aux prochaines conventions où Maverick sera présent ») : un titre fixe, l'annonce lue dans la table `annonce` (ligne `prochaine-rencontre-irl`,
  migration `0068-annonces`, `lib/annonces.mjs`), ou, tant qu'elle est vide (NULL), « Aucune rencontre annoncée pour le moment. ». Sur le site de dev,
  l'annonce se modifie **en place** en mode modification (`src/scripts/edition/annonces.mjs`, la barre d'outils des panneaux de règles ; vide, la zone
  s'ouvre vide, le texte d'attente en filigrane ; vidée, elle repart à NULL ; l'accueil propose le mode modification pour elle, page `accueil` au
  journal, `LIENS_ET_RENCONTRE.page`) ; le service la contrôle comme le texte d'une page (ni
  HTML brut ni lien non sûr ajouté, balises du glossaire en forme canonique : `serveur/edition.mjs#ANNONCE`), la mise à jour aussi
  (`scripts/mise-a-jour-regles.mjs#TEXTES_EN_MARKDOWN`, `texteNonSurApresLeRejeu`), et elle part en production avec la mise à jour (note de version :
  domaine Guide, groupe Découvrir, « Accueil › Notre prochaine rencontre IRL »). Ni création ni suppression d'annonce : le site place les siennes.
- **Pages fusionnées** (`PAGES_ABSORBEES`) : « Le jeu de rôle, comment ça marche ? » dans Bienvenue (2026-10-18) ; « Résistance/Faiblesse Magie »
  dans « Résistances et faiblesses » et « Les situations avancées » dans « La prise en tenaille et zone d'influence » (R184, R185 (3)). Elles ne sont
  plus dans la base ; `verifierLePlan` arrête le build si l'une revient. Leurs adresses mènent à la page qui les absorbe, à l'intertitre où se lit leur
  contenu quand il est nommé (`ANCRES_DES_PAGES_ABSORBEES` : `#le-jeu-de-rôle-comment-ça-marche-` ; un intertitre renommé change l'ancre,
  `test/livres.test.mjs` et `test/site-html.test.mjs` le vérifient), requête et ancre écrite gardées. Les six étapes de la création, fusionnées dans
  « Créer son personnage » du 2026-10-18 à R184, sont redevenues des pages sous leur id (`/regles/<étape>/`).
  « Les neuf alignements » est fondue dans « Alignement » (migration `0123`, demande du propriétaire : « font doublon. Réunis toutes les informations
  dans la page /regles/alignement/ ») : `/regles/les-neuf-alignements/` (son adresse à plat, ajoutée aux renvois figés : `PAGES_DES_REGLES_ABSORBEES`),
  `/guide/les-neuf-alignements/` et `/regles/avancees/les-neuf-alignements/` mènent à `/regles/alignement/#les-neuf-alignements` (ancre figée), l'ancre
  écrite l'emportant (`/regles/les-neuf-alignements/#loyal-bon` → `/regles/alignement/#loyal-bon`).
  « Accessoires et Ceinture » est fondue dans « Inventaire/Sac à dos » (migration `0124`, R272 : ses sections `{#accessoires}` et `{#ceinture}` passent telles
  quelles à la fin de l'inventaire, que lit l'onglet Ceinture, `lib/ceinture-db.mjs#PAGE_DE_REFERENCE`) : `/regles/fiche-accessoires-et-ceinture/`,
  `/guide/fiche-accessoires-et-ceinture/` et `/regles/avancees/fiche-accessoires-et-ceinture/` mènent à `/regles/inventaire-sac-a-dos/#accessoires` (ancre figée), l'ancre
  écrite l'emportant ; `/regles/fiche-inventaire-sac-a-dos/` et `/regles/avancees/fiche-inventaire-sac-a-dos/` mènent à `/regles/inventaire-sac-a-dos/`.
- **Des sections en onglets** : un groupe `::: onglets` écrit dans le texte, plus un déclenchement par l'ancre d'un intertitre (« Des onglets et des
  couleurs dans un texte », plus bas). Sur « Alignement », la base écrit deux groupes (les quatre tendances, après « Les Quatre Tendances », puis les neuf
  alignements, `### {couleur:alignement:loyal-bon} {{loyal-bon}} {#loyal-bon}`…) : demande du propriétaire, « Cette fois tu auras 2 tableaux ».
- **Pages supprimées sans renvoi** (`PAGES_SUPPRIMEES`, R184 (9), R185 (6)) : « Les documents des règles », « En résumé : déroulement d'un tour »,
  « Aide-mémoire », « Mode Hyper (Magie) » ; puis « Postures », « Les boss et leurs postures » et « Le Mode Super » (migration `0094`, demande du
  propriétaire du 2026-11-06 : « inutile ou doublon » ; « Le Mode Hyper » reste), et la « Liste des effets mode hyper » (R187 (1), migration `0095`,
  même jour : « Supprime la liste »), doublon de « Le mode hyper », qui porte maintenant ses tableaux (bloc `mode-hyper`) ; puis « Altérations
  d'états et Mode Hyper » (migration `0096`, même jour : « L'onglet suivant est à retirer »), un aiguillage vers deux classeurs, doublon de
  « Altérations d’états », « Liste des altérations d'état » et « Le Mode Hyper » : ses cinq liens visent `guide/alterations-d-etats` (Vigueur, dans
  « Fiche de personnage : Compétences » et la compétence ; « Jet de dés » ; le sommaire du « Guide pour MJ - Maverick ») ou `guide/le-mode-hyper`
  (« Fiche de personnage : Tableau Posture »), ses alias « Altérations d'états » et « Mode Hyper » ne sont reportés nulle part. Leurs adresses mènent à la page 404 ; `verifierLePlan` arrête le
  build si l'une revient sans place, et leur id reste réservé (une page créée sur le site de dev prend un suffixe, `serveur/edition-plan.mjs#idPris`).
  « Postures », la Liste et « Altérations d'états et Mode Hyper » sortent aussi des anciennes Règles avancées (`/regles/avancees/postures/`,
  `/regles/avancees/liste-des-effets-mode-hyper/` et `/regles/avancees/alterations-d-etats-et-mode-hyper/` donnent la 404, comme
  `/regles/avancees/mode-hyper-magie/`) ;
  l'alias « Postures » nomme `guide/les-postures`, et les six postures gardent leur id `guide/postures#posture:…` (identifiants figés), rattachées à
  `guide/les-postures`. L'ancienne section « Les boss et leurs postures » de « Les situations avancées » mène à la section « Les boss » de
  `guide/les-postures` (`/regles/les-postures/#les-boss`, `PAGES_ECLATEES_DU_GUIDE`).
- **Pages retirées dont le contenu se lit ailleurs** (`PAGES_RETIREES` : page retirée → `{ vers, adresses }`, adresses relatives à la racine du site) :
  le Lexique, devenu des mots-clés (migration `0090`). Ses anciennes adresses (`regles/lexique/`, `guide/lexique/`) mènent à `vers` (`regles/glossaire/`, R190) par
  la page 404 (`renvoisDuGuide`), requête et ancre d'origine gardées (`/regles/lexique/?q=AM` → `/regles/glossaire/?q=AM`, que le filtre du Glossaire lit), et un lien Markdown écrit vers
  elles au rendu (`lib/livres.mjs#adresseDeLaPageRetiree`, appelée par `adresseDesAnciensLiens`) ; `verifierLePlan` arrête le build si la page revient
  dans la base. Une page simplement effacée, sans renvoi (« Rejoindre une partie », « Liens »), n'y est pas : la page 404 la dit introuvable. Tests :
  `test/livres.test.mjs`, `test/site-html.test.mjs`.
- **Plus de champs `chapitre` ni `partie`** dans le frontmatter (migration `0064-guide-sans-chapitres`, registre de ce qui est parti dans
  `data/migrations/0064-guide-sans-chapitres.json`, `test/guide-sans-chapitres.test.mjs`) : l'ordre et les couleurs sont dans le plan, contrôlé au
  build (`verifierLePlan`). Pour placer une page : l'ajouter à un onglet (table `regles_onglet_entree`), ou la nommer dans `lib/livres.mjs`
  (Découvrir, Guide du MJ) ; une page rangée nulle part arrête le build.
- **Les anciennes adresses** mènent aux nouvelles par la page 404, requête et ancre gardées, d'après des **listes figées** (pas de préfixe deviné) :
  `/guide/` et `/guide/<slug>/` (renvois calculés au build, `lib/metiers.mjs#renvoisDuGuide`) ; les adresses des plans précédents
  (`ADRESSES_DU_PLAN_PRECEDENT` : `/decouvrir/<étape>/` des six étapes, `/decouvrir/le-jeu-de-role/`, `/decouvrir/campagne-ou-scenario-one-shot/`,
  `/regles/avancees/`, qui mène au Mode Hyper, chaque `/regles/avancees/<slug>/` relevée au commit 92a123d, et l'adresse tirée de l'id d'une page
  de `ADRESSES_RENOMMEES_DU_GUIDE` : `/regles/liste-des-effets-mode-super/` mène à `/regles/mode-super/`, R228) ; les pages découpées en plusieurs,
  selon l'ancre (`PAGES_ECLATEES_DU_GUIDE`, au format des pages éclatées de l'équipement, passées à la page 404 par `data-eclatees` sans leurs cibles
  absentes, `pagesEclateesDuGuide` : une ancienne ancre dont la page manque mène à la page qui garde le reste, une page éclatée dont cette page manque
  donne la 404) :
  `/decouvrir/creer-son-personnage/` mène à `/regles/creer-son-personnage/`, et chacune de ses anciennes ancres d'étape (`#étape-5--choisir-ses-premiers-sorts`)
  ou de sous-intertitre (`#une-ou-deux-classes--le-biclassage`) à la page de l'étape ; `/regles/avancees/situations-avancees/` et
  `/guide/situations-avancees/` à la page de la tenaille, chaque ancienne section à sa page. Une page découpée qui garde son adresse (« Réussir une
  action », « Le tour de jeu »…) n'a pas de script d'ancre : `test/guide.test.mjs` vérifie que chaque lien écrit vers une page du guide avec une ancre
  mène à un intertitre existant. Un lien Markdown écrit à la main vers une ancienne adresse mène à la nouvelle au rendu — pages découpées d'abord,
  puis `/guide/<slug>/`, les plans précédents, les pages fusionnées ou retirées — (`lib/guide-rendu.ts`, `lib/guide.mjs#adresseDesAnciensLiens`,
  `remarkAnciensLiensDuGuide` : la version portable n'a pas de page 404), sans que la base change, et garde l'adresse écrite en `data-lien-ecrit` :
  un morceau de texte modifié sur le site de dev la réécrit telle quelle (`lib/markdown-edition.mjs#versMarkdown`), jamais l'adresse du plan qu'il
  montre, qui changerait avec le plan. Vers une page du guide, un `[[lien]]` du wiki (`[[guide/les-postures|les postures]]`) suit la page où que le
  plan la range.
- **Les blocs tirés de la base** : une ligne seule `<!-- guide:<bloc> -->` dans le Markdown (`BLOCS`, chacun appelé une fois dans tout le guide) est
  remplacée au rendu par un tableau lu dans la base (`lib/guide-db.mjs`, `components/guide/GuideBloc.astro`), sur toute page du guide : progression
  (`niveau_global`), postures, compétences, initiative, ce que donne chaque magie, types de don, entraînement, personnages fil rouge, et
  `relations-des-magies` (le tableau « Relations entre magies » de `/magies/#relations`, par son composant `components/magie/TableauRelationsMagies.astro`,
  juste après le premier paragraphe de « Résistances et faiblesses », R185 (4)), et `mode-hyper` (R187 (2), `chargerModeHyper`, dans « Le mode
  hyper » sous « Ce qu'il donne ») : deux tableaux, sans intitulé au-dessus. Le premier, « Magie | Mono-Magie |
  Bi-magie » (lecture `onglet_magie` de `mode_hyper_effet`, R172), a une ligne par magie dans l'ordre de la source, le nom du site en pastille de sa
  couleur liée à sa page ; le Potentiel Illimité y tient une seule case sur les deux colonnes (`colspan="2"`), précédée de son intitulé en gras
  « Forme Complète : ». Le second, « Race | Capacité | Effet » (lecture `onglet_race`, R13, R178), a une ligne par race, le nom lié à sa page. Les
  effets sont tels quels : chaque ligne rendue comme une phrase de la base (`rendreLigne` : `[[liens]]`, typographie), les retours à la ligne gardés
  (`<br />`), les balises `{{…}}` rendues par le middleware… Plus de bloc `sommaire` (demande du propriétaire du 2026-10-18 :
  « Dans la page de bienvenue, retire le sommaire »), ni `magies` (la liste des 15 magies, qui quitte « L’univers » à sa refonte), ni `documents` (sa
  page est supprimée, R184 (9)) : un marqueur inconnu arrête le rendu. Le bloc **`notion`** (chantier 3 des mots-clés, `lib/notion-db.mjs#chargerNotion`,
  `components/guide/BlocNotion.astro`) fait exception à « une fois dans tout le guide » : il est le texte de chaque page de notion, et montre ce que la base sait du
  mot-clé que la page ancre (`page.mot_cle_id`), chaque partie seulement quand elle a quelque chose à montrer, sans phrase de remplacement : sa définition (celle du
  Glossaire, ses balises en liens), son type et ses autres noms (synonymes), les sorts liés (ceux qu'il étiquette et, pour un type de sort, ceux de ce type, groupés
  par magie), les pages qui le portent en étiquette (par rubrique) et un lien vers la Recherche (`/recherche/?mot-cle=<clé>`), qui liste les pages qui le citent.
  Il peut se poser dans le texte de toute page des Règles (la page Météo y gagnerait la liste de ses sorts). Depuis R184, les blocs de la création sont dans la page de leur étape
  (`fil-rouge-race` dans « Choisir sa race », `magie-bonus` et `fil-rouge-magie` dans « Choisir ses magies »…). Ne jamais
  recopier ces chiffres dans le texte. Les caractéristiques (cadre de leurs compétences, « +1 en … » d'une magie) et les postures y sont dans leur
  couleur (demande du propriétaire, `lib/caracteristiques-postures.mjs`, clés = ids de la base, testé : Force #FF6666, Volonté #FF99FF, Intelligence
  #66CCFF, Perception #FFCC00, Social #DDDDDD, Agilité #99FF66 ; Offensif #FF6666, Neutre #EEEEEE, Défensif #99FF99, Focus #9999FF, Vigilance #FFFF66,
  Symbiose #CC66FF) : couleurs claires, en aplat sous un texte foncé. L'élément porte la classe de sa caractéristique ou de sa posture
  (`couleur-caracteristique-<id>`, `couleur-posture-<id>` : « Couleurs du site : la palette en classes »), jamais un style ; le bloc `postures` émet
  lui-même la feuille des postures. Un lien Markdown vers une rubrique s'écrit depuis la racine (`[les races](/races/)`) :
  le préfixe de déploiement est ajouté au rendu (`avecPrefixe`). Les couleurs des pages et les blocs sont dans `styles/guide/blocs.css`.
- **Les textes de Découvrir et des Bases** (refonte du 2026-10-18, demande du propriétaire : « Prends chaque nouvelle page depuis le début à
  recommencer entièrement ») : les seize pages (quatorze depuis que « Rejoindre une partie » et le Lexique sont retirés, 2026-11-05), « Le Mode Hyper et le Mode Super » et la présentation du lien Discord sont réécrits de zéro à partir
  de la base (tables, pages de référence importées des documents), des **originaux** de « Règle du jeu/Guide pour MJ - Maverick » et de « Créer sa
  fiche de personnage » et des décisions R1 à R105 ; quand un original diffère de la base, la page suit la base et les décisions, et l'écart est
  consigné pour le propriétaire (`docs/sql/a-valider.md` §6), jamais appliqué (R83). En réécrivant l'une d'elles : chaque fait vient d'une source
  citée dans `sources:` (la première, « Google Doc « … » ») ; aucun chiffre d'un bloc n'est recopié dans le texte (il explique les colonnes et y
  renvoie), ni celui d'un tableau que la base n'a qu'en texte (la localisation des dégâts de « Attaque et défense ») ; vers une page du guide,
  `[[guide/<slug>|texte]]`, jamais un lien écrit vers `/guide/…` ; on vouvoie le lecteur ; le document « Règle du jeu/Guide pour MJ - Maverick » se
  nomme « le Doc « Guide pour MJ » » (lié une fois par page à sa page d'accueil, `guide/guide-pour-mj-maverick`), « Guide du MJ » étant la rubrique du
  menu. Un bloc des personnages fil rouge se pose sous l'intertitre `##` qu'il illustre (« Quatre personnages pour exemple », ou la section de son
  étape : « Sa race », « Nos quatre personnages »…) ; ses personnages sont des `h3`, comme les groupes du bloc des compétences. Quelques phrases sont **lues par le code** : la section
  `## La ceinture` de « L'équipement » (les règles de la page Ceinture, `/ressources/objets-a-la-ceinture/`, `lib/ceinture-db.mjs`,
  avec le mot « emplacements »), le
  paragraphe de « S'entraîner et exercer un métier » qui écrit « case Entraînement » (l'aide du bloc Entraînement de la fiche,
  `lib/fiche-regles.mjs#aideDeLEntrainement`), « 37 ÷ 2 = 18,5, arrondi à **18 dégâts** » dans « Les dégâts » (R17, `test/guide.test.mjs`),
  « **{{corruption}}** : son maximum est celui du {{chakra|chakra}} » dans « Étape 6 : finaliser son personnage » (`test/fiche-moteur.test.mjs`), le lien vers
  l'onglet Boucliers de « L'équipement » (`test/equipement-html.test.mjs`), le titre « Bienvenue dans Maverick » et son alias « Guide du joueur »
  (`test/serveur-edition-guide.test.mjs`), l'intertitre « Le jeu de rôle, comment ça marche ? » de Bienvenue (l'ancre où mène la page fusionnée,
  `lib/livres.mjs#ANCRES_DES_PAGES_ABSORBEES`, `test/livres.test.mjs`), les sous-intertitres des six étapes et « La prise en tenaille » (les ancres
  où mènent les anciennes adresses découpées, `PAGES_ECLATEES_DU_GUIDE`, `test/livres.test.mjs`), le premier paragraphe de « Résistances et
  faiblesses », suivi du bloc `relations-des-magies` (`test/guide.test.mjs`), le plafond de maîtrise d'arme (« 4 points », « 5 dés », « plafond »)
  dans la phrase des dés de maîtrise de « Étape 4 : répartir caractéristiques et compétences » et de « L'équipement », et dans la définition du
  mot-clé « Maîtrise d'arme » (`maitrise-darme`, qui reprend la phrase de l'ancien Lexique, migration `0090`), sans « et ainsi de suite » (R149,
  G40, `test/guide.test.mjs`) : les garder en modifiant ces pages et ce mot-clé.
- **Les personnages fil rouge** (`lib/guide-fil-rouge.mjs`, `components/guide/FilRouge.astro`) : quatre prétirés (R436, R437), Corbin Nonnel, Lazagna
  Dokikoro, Strong Rivebois et Eleanor Lian, montrés à leur création (niveau 1). Seuls leurs choix sont écrits dans `FIL_ROUGE` (race, ethnie, magies,
  dieu, métier, classe, caractéristiques, points de compétences, maîtrise au choix, sorts), parce que l'extrait qui fabrique les pages ne contient aucune
  fiche ; tous les chiffres (attributs, scores, maîtrises, résistances, emplacements de sorts, dons) sont calculés par le moteur de la fiche
  (`lib/fiche-moteur.mjs`) depuis la base. **Quand une fiche change**, relire la fiche par `/api/personnages/` du site de dev, reporter ses choix au
  niveau 1 (ni gains de niveau, ni armes, ni matériaux, ni portrait, ni identifiant de fiche ; surnom sans guillemets), mettre à jour la date de la
  copie en tête du module, puis les valeurs de `test/guide-fil-rouge.test.mjs`. Une carte par personnage à chaque étape : `fil-rouge` (introduction,
  avec le lien vers `/pretires/`), `fil-rouge-race` (avec le don de race et son effet), `fil-rouge-magie`, `fil-rouge-classe` (avec le don de classe
  et son effet), `fil-rouge-caracteristiques` (caractéristiques, métier et ses bonus, scores de compétences avec leur calcul, maîtrises d'armes ; posé
  par un lot du site de dev), `fil-rouge-sorts` et `fil-rouge-attributs`. Ce que le site de dev supprime est omis (R424) : sans sa race, sa classe ou
  sa magie innée, un personnage n'est pas rendu ; tout autre élément absent (ethnie, magie acquise, dieu, métier, sort, famille d'arme, ligne de
  maîtrise) perd sa ligne, le reste est calculé sans lui.
- **Modifier une page du guide sur le site de dev** (demande du propriétaire ; `docs/serveur.md`, « Édition ») : crayon, puis le texte se modifie en
  place, avec une barre d'outils (paragraphe, titres, citation, listes, gras, italique, barré, lien vers une page du wiki ou une adresse, retirer un
  lien, mot-clé et définition du glossaire, tableau, ajouter ou supprimer une ligne ou une colonne, couleur des cases), à gauche de l'écran, à la hauteur
  de la zone où est le curseur (la page décalée d'autant ; sous 48rem, en haut de l'écran ; demande du propriétaire du 2026-10-17, la même pour la
  chronologie et les panneaux de règles). Les mots-clés du glossaire y sont en balises écrites (« Mots-clés (glossaire) »). Les blocs tirés de la base ne se modifient pas ; le titre, si
  (l'ancien devient un alias). À l'enregistrement, chaque morceau de texte modifié est réécrit en Markdown (`lib/markdown-edition.mjs`, aller-retour
  vérifié sur toutes les pages du guide par `test/markdown-edition.test.mjs`) : un morceau inchangé garde son écriture exacte.
- **Couleur d'une case de tableau** : `{couleur:vert}` en tête de case (`| {couleur:vert} Réussite | … |`) ; couleurs : rouge, orange, jaune, vert,
  bleu, violet, gris (`COULEURS_DE_CASE`). Le plugin `lib/markdown-couleurs.mjs` en fait l'attribut `data-couleur` et la classe de la palette
  `couleur-case-<couleur>` (famille `case`, « Couleurs du site : la palette en classes ») ; tout autre texte entre accolades reste tel quel.

## La galerie et l'accueil (R445 à R457)

- **Page `/galeries/`** (`pages/galeries.astro`, `scripts/galeries.mjs`) : toutes les images du site, remplie par le service (`docs/serveur.md`, « L'API ») ; recherche, filtres
  par genre, nom et provenance, image en grand au clavier et aux flèches, ajout par un Créateur (R454). Une image déposée sur une fiche ou au bestiaire y arrive (R447). La version
  portable n'a qu'une phrase.
- **Vers le bestiaire** (R457, site de dev) : « Ajouter au bestiaire », dans l'image en grand, pose une illustration comme portrait des cartes choisies d'une espèce, celle du
  titre étant proposée ; l'image garde une seule carte et un seul tag. Une image floutée n'y va pas.
- **Tag** : chaque image a son badge, vert pour un artiste, bleu pour une IA (R445, R446 ; `lib/galerie.mjs`, `scripts/tag-image.mjs`). Une image qui montre de la nudité est floutée
  jusqu'au clic (R452). Le logo et les écus sont des fichiers du code (R453). L'image par défaut d'une fiche ou d'un
  monstre, le logo enregistré comme portrait, n'entre pas dans la galerie (R480 ; `EMPREINTES_DU_LOGO`).
- **Accueil** (`/`) : texte de bienvenue et cercle des quinze écus (R390 (2)), puis la partie « Galerie » (R455 : une image tirée au hasard avec son tag, 7 s par image,
  pause au survol, au clavier, onglet caché ou hors écran, aucun geste du doigt ; absente sans service, sans script ou en version portable), puis « Par où commencer ? », puis les
  liens Discord et Tipeee et l'encart.

## Menu du site : cinq rubriques et un menu latéral (R319)

- **Les rubriques, dans l'ordre (R385, 2026-12-14)** : **Règles** (clé `regles` ; Introduction, qui se déplie sur Découvrir et L'univers, puis les onglets Mécaniques de bases, Combat et Avancées, puis Guide du MJ [MJ], Mise à jour [J], Statistiques [J]), **Personnages** (clé `personnages`, l'ancienne « Le Jeu » de R319 (1) : Les races, Les magies, Les classes, Les métiers, Les familiers, La fiche de personnage, Personnages prétirés ; ses pages hors menu `capacites/` et `fiche/`), **Ressources**, **Le monde**, **Taverne**. Règles est la première : son menu est celui de l'accueil et des pages sans rubrique. Les onglets « Créer son personnage » et « Progresser » de R385 viennent avec les lots suivants (création d'un onglet par le service d'édition, puis dépôt du contenu). Un état du menu gardé sous l'ancienne clé (`jeu/…`) est simplement ignoré.
- **En-tête sur une seule ligne**, à sa place d'origine (R317 (3) : aligné sur le texte de la page, le compte déborde à droite ; l'en-tête garde la place du menu latéral à sa gauche, `padding-left: var(--menu-courante)` animé comme lui, et son contenu est centré dans le reste comme `<main>` : les rubriques restent alignées sur le texte, menu ouvert ou réduit). **Logo sur le côté, compte rapproché (R323, R329)** : le logo recule à gauche de la colonne (`--logo-recul`, `styles/global/site-shell.css` : au plus sa largeur et son écart) et les rubriques commencent alors au bord du texte ; la place à sa gauche est la marge de la colonne, puis la largeur du menu latéral : sur un écran étroit, le logo passe au-dessus du menu latéral (R329), la pointe de l'épée dans la place laissée en haut du menu (`--menu-haut`) ; menu réduit et sans marge, il recule de ce que la bande offre ; sous 60 rem (en-tête sur deux lignes), il ne recule pas ; la zone du compte commence juste après la colonne (`min-width`, `styles/global/compte.css`), son contenu rangé à gauche. Dans l'ordre : le logo (lien vers l'accueil), les cinq rubriques (Le Jeu, Règles, Ressources, Le monde, Taverne), puis le compte. La rubrique de la page est marquée (`aria-current`, accent) ; celle dont le menu est montré est enfoncée (`aria-pressed`). L'accueil et les pages du menu du profil (Glossaire, Recherche, profil) ne sont d'aucune rubrique : le menu du Jeu est montré.
- **Menu latéral** (`components/MenuDuSite.astro`, `styles/global/menu-site.css`) : collé au bord gauche de l'écran, sous l'en-tête, la page à côté (centrée dans sa largeur maximale). Une liste par rubrique rendue côté serveur (la bonne montrée, sans JavaScript) ; cliquer une rubrique change la liste sans changer de page et rouvre un menu réduit. Une entrée à sous-pages (Introduction) se plie et se déplie (animée, `grid-template-rows`) ; repliée au départ, ouverte d'office si la page courante est dedans (R321 (6)). Le bouton en tête réduit le menu en une bande de 3,5 rem, à la mesure du bouton, qui ne bouge pas ouvert ou réduit ; largeur animée en 0,3 s, aucune animation sous `prefers-reduced-motion`. En haut du menu, la place de la pointe de l'épée du logo, qui dépasse sous l'en-tête.
- **Écran étroit (<= 56 rem) : un tiroir** de 18,75 rem qui glisse depuis la gauche, sous l'en-tête, sur la page voilée (`--voile-tiroir`, `--ombre-tiroir`). Les rubriques restent en ligne défilante sous le logo ; le bouton à trois barres, à gauche du logo, ou le toucher d'une rubrique l'ouvre ; son bouton, le voile, Échap ou le choix d'une entrée le ferment. Le reste de la page est inerte, le focus est piégé dans l'en-tête et le tiroir et rendu au bouton qui l'a ouvert ; cibles de 44 px. Il se ferme quand le menu du profil s'ouvre (et inversement), et les tiroirs des classes et de la chronologie rendent aussi le menu inerte (`.menu-site`). Sans JavaScript, c'est un bloc ouvert au-dessus de la page.
- **État gardé** d'une page à l'autre dans `localStorage`, clé `menu-du-site:etat` : `{ reduit, replie: ["<rubrique>/<cle>"], ouvert: ["<rubrique>/<cle>"] }` (`replie` : les entrées que le visiteur a repliées ; `ouvert` : celles qu'il a ouvertes alors qu'elles sont repliées au départ, R321 ; absent ou refusé : toléré ; dite sur `/confidentialite/`). Le menu démarre réduit, sans l'écrire, sur une page qui a déjà son menu de gauche (la chronologie seule, `MENU_PROPRE` du script : R321 (4) ; ni le guide, ni les races, ni les magies, ni les classes, dont les pages sont des sous-entrées de ce menu) et sur écran étroit (tiroir fermé).
- **Sous-entrées** (R321, lot 2 de la refonte du menu ; `lib/menu-sous-entrees.mjs`, `lib/menu-sous-entrees-site.ts`, posées par `layouts/Base.astro`) : sur toutes les pages, une entrée d'onglet des Règles (« Mécaniques générales »…) et « Les races » portent leurs sous-entrées (les pages du plan de l'onglet, les races ; et, aux étapes 3 et 4, les magies (un point de la couleur de la magie) et les classes (cinq catégories en sous-groupes repliables, sans lien) ; les familles d'armes viennent à l'étape suivante). Les sections d'une page de magie (`lib/magie-ancres.mjs` : présentation, résistances, sorts, NPM, spécialisations…) sont des ancres sous la magie courante, sur sa page seulement (R321 (2)). Le libellé reste le lien (mot-clé : couleur, icône, infobulle), un petit chevron à côté, bouton seul (`aria-label`, `aria-expanded`, `aria-controls`), déplie et replie ; repliées au départ (`data-ferme-au-depart`), sauf l'entrée qui contient la page courante (`data-contient-la-page`), ouverte d'office, comme Introduction (R321 (6) : Introduction, sans lien, est repliée au départ comme toutes les entrées, ouverte d'office sur Découvrir et L'univers ; `repliee` dans `lib/nav.mjs`). Sur le site de dev, la liste porte `data-ed-menu` et chaque sous-entrée `data-ed-entree`, `data-ed-rang`, `data-ed-groupe` : glisser-déposer, ajout et suppression d'une page se font là (`scripts/edition/menus.mjs`). La Chronologie garde sa frise et son tiroir. Quand le mode modification du site de dev s'active, le menu s'ouvre (la bande réduite se déplie ; sur écran étroit, le tiroir s'ouvre une fois), sans écraser l'état gardé du visiteur : `scripts/edition/menus.mjs` envoie l'événement `menu-du-site:edition` (`detail.actif`) sur `document`, que lit le script de `MenuDuSite.astro` (contrat d'événement, aucun import). La page d'ouverture d'un onglet des Règles, affichée à `/regles/<onglet>/` ou `/regles/`, marque sa propre sous-entrée `aria-current="page"` (`affichee` : `PageDuPlan.astro` → `Base.astro` → `MenuDuSite.astro` → `menu-rendu.mjs#courantDe`). Une ancre garde ses sous-ancres (`enfants` : les spécialités sous « Dons »), rendues dépliées (`menu-ancre-rendu.mjs`). Une page des Règles créée sur le site de dev, dessinée sur la 404 (`scripts/edition/nouvelles.mjs`), marque l'entrée de son onglet (`data-contient-la-page`, d'après `ordre-des-menus.mjs#menuDeLaPageCreee`) : l'extension `menus` s'active, redessine la liste d'après le plan vivant (la page y apparaît) et pose les poignées.
- **Les entrées** (`lib/nav.mjs`, résolues par `lib/menu-db.mjs`, rendues par `lib/menu-rendu.mjs`) : une entrée qui a un mot-clé prend son adresse, son habillage (couleur, icône, infobulle sur le côté) et son libellé, comme la balise d'un mot-clé dans un texte ; dix entrées gardent le nom de l'arborescence (`libelleArbo`) ; une entrée d'onglet des Règles prend le titre de la table `regles_onglet` ; sinon un lien simple, ou « bientôt ». La page courante : `aria-current="page"` ; l'onglet du plan qui y mène (`entree` de `layouts/Base.astro`) : `aria-current="true"` et c'est sa rubrique qui est courante.
- **Menu du profil** (`MENU_DU_PROFIL`, `components/MenuDuProfil.astro`, `components/Compte.astro`, `scripts/compte.mjs`) : connecté, l'avatar et le pseudo ouvrent un menu déroulant (Mon profil ; Mes personnages, Mes groupes, Mes scénarios, « bientôt » ; Glossaire, Recherche ; Site de dev, en production seulement ; Voir le site en tant que…, un choix de niveau réservé au Créateur ; Se déconnecter) ; un compte connecté non membre garde « Connexion via Discord » et voit le menu d'un Observateur (Mon profil, Glossaire, Recherche, Se déconnecter : aucun niveau, R313 (1)) ; un visiteur non connecté garde « Connexion via Discord » et un petit bouton qui ouvre Glossaire et Recherche ; la version portable ne pose que ce petit menu. Les entrées montrées suivent l'état du compte (`lib/compte.mjs#categoriesVisibles`) ; le panneau s'ouvre au bouton (`aria-expanded`) et se ferme à Échap, au clic dehors, au focus qui sort. Seul l'avatar reste sur écran étroit (R317 (3)). Un seul `GET /api/moi/` par page.
- **Niveaux** (`niveau`, `prodSeulement`, `devSeulement` : [J] joueur, [MJ], [C] créateur, [Prod], [Dev] ; lot 4 de R319). Accès cumulatif : Créateur ⊃ MJ ⊃ Joueur ⊃ Observateur (`lib/compte.mjs#ORDRE_DES_NIVEAUX`). Une rubrique à niveau (Ressources, Le monde, Taverne : [J]) disparaît avec ses entrées. [Dev] (Debug) et [Prod] (Site de dev) s'appliquent au build (`SITE_MODE`, `entreesVisibles`). Le niveau du compte s'applique dans le navigateur : le build écrit le menu d'un Observateur (le bouton d'une rubrique à `niveau` et chaque entrée à `niveau` portent `data-niveau-menu` et `hidden` ; la rubrique montrée au départ est la première qu'un Observateur voit), puis `scripts/compte.mjs`, après son unique `GET /api/moi/`, montre les boutons de rubrique et les entrées que le niveau du compte permet (rien d'autre dans la page : d'autres pages ont leurs `data-niveau` et `data-categorie`) et annonce le niveau (`window.maverickNiveau`, événement `maverick:niveau`) ; le script du menu latéral, seul à régler ses listes et titres, montre alors la rubrique de la page si elle est devenue visible et que le visiteur n'a rien choisi, et quitte une rubrique devenue cachée. Sans réponse, hors ligne, non connecté, non-membre ou banni : le menu d'un Observateur. La version portable (sans service) n'a que ce menu : rubriques et entrées à `niveau` y sont retirées. **Cacher un lien ne protège pas la page** : l'accès aux pages et au service reste celui du serveur (R310 (3)). Pas d'entrée pour le générateur `/fiche/` (R319 (6)).
- **Voir le site en tant que…** (Créateur, R319 (1)) : un `<select>` du menu du profil (Créateur, MJ, Joueur, Observateur), montré selon le niveau RÉEL ; le niveau choisi (strictement inférieur au réel) est appliqué aussitôt au menu et gardé dans `localStorage`, clé `menu-du-profil:niveau-vu` (dite sur `/confidentialite/`) ; une marque sur le bouton du compte dit le niveau vu ; choisir Créateur revient au niveau réel. Ne change que le menu.
- Tests : `test/nav.test.mjs`, `test/menu-rendu.test.mjs`, `test/menu-sous-entrees.test.mjs`, `test/menu-du-site-script.test.mjs` et `test/menu-du-profil-script.test.mjs` (les scripts dans un faux navigateur), `test/menu-du-site-css.test.mjs`, `test/compte.test.mjs`, et le site construit (`test/site-html.test.mjs`).

## Niveaux de maîtrise (NM) des sorts

Chaque sort existe sur plusieurs niveaux de maîtrise (0 à 3 NM, jamais plus de 3). Un NM s'obtient par niveau du personnage (à partir du niveau 2, redistribuable parmi les sorts choisis), par la lecture d'un livre de
sort (fixe, propre au sort) ou par un cadeau du MJ (sur la fiche, pour tous les sorts : décision R118) ; ces trois sources s'ajoutent (codes `N`, `L`, `C` de la table `legende_sort`, qui n'est plus affichée sur les pages). Un sort est renforcé à chaque NM, ou quand il atteint 3 NM : devenir IC, coût
en chakra qui baisse, portée, zone, dégâts / soins / barrière, effet secondaire en plus. Les cellules du classeur l'écrivent dans des notations variées (`(+1d6/NM)`, `(-5/NM)`, `3NM = …`, `IC pour 3 NM`, `à 3NM`, `au niveau 3 de maîtrise`).

- **`sort_bonus_maitrise`** : une ligne par expression de NM, **exhaustive** (elle remplace l'index `sort_progression_nm` qui ne retenait que deux formes dans cinq colonnes). `champ` = la colonne où l'expression est écrite
  (type, coût, portée, zone, D/S, effets, remarque) ; `texte_brut` = l'expression recopiée exactement ; `contexte` = le passage de la cellule qui dit ce qu'elle modifie (« Dure 2 tours (+1/NM) ») ; `nature` : `par_nm`
  (un incrément à chaque NM ou chaque tranche de 3 NM : `increment_brut`, `pas_nm`), `palier` (à partir d'un NM : `seuil_nm`), `texte` (une mention de NM sans valeur typable). **Rien n'est calculé ni déduit** : une valeur n'est typée que si
  son écriture est sans ambiguïté. Un sort qui n'écrit aucun NM n'a aucune ligne.
- **`sort.bonus_maitrise`** : la colonne « Bonus Maîtrise » de la table des sorts, la recopie lisible de ces lignes (une ligne « Coût : -5/NM » par bonus) ; plus stockée depuis la migration 0177, l'API la rend calculée (`lib/ressources.mjs#COLONNES_CALCULEES`), accord contrôlé par `test/maitrise-sorts.test.mjs`.
- `lib/sort-maitrise.mjs` (`applications`, `bonusAuNm`) : ce qui s'applique à un niveau de maîtrise donné (0 à 3), pour que la fiche de personnage détermine un sort d'après ses NM : `par_nm` = NM / `pas_nm`
  fois, `palier` = 1 à partir de `seuil_nm`. La vue SQL et la fonction JavaScript disent la même chose (test d'accord sur tous les sorts).
- **Valeur à N NM** (`lib/sort-maitrise.mjs#valeurAuNm`, tableau des sorts de la fiche de personnage ; demande du propriétaire : la valeur calculée plutôt que
  « (+1/NM) ») : un bonus par NM entre parenthèses s'ajoute au terme qui le précède dans sa phrase quand ce n'est qu'un calcul (« 45 (-5/NM) » à 2 NM → 35 ;
  « 2d6 dégâts (+1d6/NM) » → 4d6 ; « 5d6 dégâts (+3/NM) » → 5d6 + 6 ; « 10d6 + 80 (+10/NM) » → 10d6 + 100) ; sinon il est écrit appliqué à la place de son
  expression (« 1 ou 2 clones (+2) ») ; à 0 NM il disparaît (la valeur de base, comme `sansBonus`) ; un palier « 3NM = … » ne garde son effet qu'au seuil ;
  toute autre écriture (« x4/3NM », « au niveau 3 de maîtrise ») reste telle qu'écrite. Les pages de magie, elles, montrent toujours l'expression en pastille.
  `test/maitrise-sorts.test.mjs` le rejoue sur tous les sorts, de 0 à 3 NM.
- **Mode et type séparés** : `sort_type` = le type (attaque, entrave, soin…), `sort_mode` = le mode de base (IC, imparable, inesquivable, `IC x 2`) et `sort.mode_brut` = le texte entre parenthèses de la colonne Type ; un mode qui dépend d'un NM
  (`IC pour 3 NM`, `IC x 2 si 3NM`, `IC x 1/NM`) est un bonus de maîtrise (`champ = 'type'`). `type_brut` reste la cellule telle qu'écrite.
- Les corrections de ces données passent par une migration (`data/migrations/0004-bonus-maitrise.sql`, registre `.json` ligne par ligne) ; le registre est la trace de ce qui a été extrait de quelle cellule.

## Dons de classe (type `capacites`)

Les « capacités » des onglets de classe sont des **dons** (leur nom dans le jeu) : c'est ce qu'affiche le site (« Dons de classe », « Don » ; migration `0008-dons-de-classe`),
alors que les identifiants gardent `capacites/…` et la table `capacite` (identifiants stables). Chaque don d'un onglet de « Classe Maverick V7 » a sa fiche
`capacites/<classe>-<nom>.md` ; la page de la classe les montre tous, disposés comme l'onglet (voir « Pages de classe » plus haut). Champs du frontmatter, déclarés dans `content.config.ts` et lus par `client/src/lib/capacites.mjs` :

| Champ | Contenu |
| --- | --- |
| `classe` | id de la page de la classe (`classes/barde`) |
| `nature` | `classe` (reçue sans choix), `specialite` (cartouche de spécialité, niveau 10) ou `choix` (capacité d'une spécialité ou d'un palier) |
| `specialite` | bannière de la spécialité (absente pour `classe` et pour l'Archimage, qui n'a pas de spécialité) |
| `niveau`, `rang`, `ligne` | niveau de classe ; position de gauche à droite dans son groupe de choix (les capacités de la même ligne sous la même bannière : Nouvel accord, à droite de la ligne 29 du Barde, est de rang 1) ; ligne de la cellule dans l'onglet (commune aux deux bannières) |
| `choix_exclusif_avec` | ids des autres capacités de la **même ligne** : une seule au choix (symétrique) |

**Règle des choix** (confirmée par le propriétaire du projet, lisible dans la mise en page des onglets) : deux capacités côte à côte sur
une même ligne s'excluent ; les deux cartouches de spécialité sont sur une même ligne, donc choisir une spécialité exclut l'autre et
toutes ses capacités ; une capacité seule sur sa ligne est reçue sans choix. Exemple du Barde Ménestrel : Nouvel accord exclut Écho, Balade
guerrière exclut Amplification, Exaltation exclut Touérk. L'Archimage n'a pas de spécialité mais des groupes de 2 ou 3 capacités au même
niveau (Élémentaliste / Occultiste ; Création vivante / Tempus Figus / Obédience…). `checkSelection` contrôle un ensemble de capacités ;
`test/capacites-content.test.mjs` rejoue ces exemples sur les pages de l'import (le site de dev peut ajouter ou retirer des dons).

**Dons et spécialités créés sur le site de dev** (D11, `docs/serveur.md`, « Édition ») : la fiche d'un don créé a pour seule source sa provenance
« Site de dev › édition du AAAA-MM-JJ », son seul mot-clé « capacité de classe » (depuis la migration 0056 : ni la classe ni la spécialité), son corps et
son résumé tirés de sa ligne ; ses champs structurés (`classe`, `specialite`, `niveau`, `nature`, `rang`, `ligne`, `type_capacite`,
`choix_exclusif_avec`) sont **calculés des tables** à l'export (`lib/pages-db.mjs#donneesDesPages`, par `lib/dons-edition.mjs#donneesDeDon` ; la colonne `page.donnees` est retirée, migration 0160), donc suivent
un voisin qui change : le `rang` d'un don reçu sans choix est sa place de haut en bas parmi ceux de sa classe, celui d'un cartouche le rang de sa
spécialité. La même règle des choix décide de la nature : une option fait d'un don reçu d'office un choix ; le dernier don d'un choix hors spécialité
redevient reçu sans choix ; dans une spécialité, il reste un choix sans alternative (la page le montre seul, la fiche ne le propose pas).

**Bonus d'armure magique (+4 AM)** (`lib/classe-magique.mjs`) : toute classe magique l'a (Sommaire : « Octroie 4 AM de base par classe
magique »). Pour une classe raciale, c'est sa 2ᵉ spécialité, le pendant lanceur de sort : la capacité de spécialisation de niveau 10 y dit
« considérer comme classe magique ». Le site lit cette phrase dans la fiche de la capacité, il ne devine pas la spécialité. L'Archimage est
une classe magique : la fiche V15.2.2 (BDD!H40, I40, BB2) le range parmi elles pour ce bonus et le propriétaire du projet le confirme ; le Sommaire le classe « spéciale » parce que
ses règles diffèrent de celles des autres classes (pas de spécialité, des groupes de choix par palier). La page de l'Archimage donne cette explication.

## Codex (type `lore`) : le Google Doc « CODEX Maverick »

Les pages du Codex (116) sont fabriquées par `tools/docs/codex.py` depuis l'export du document rangé dans `sources/raw/` : une page par section
(divinité, temple ou guilde, nation ou région, objet légendaire), des pages de sommaire et `lore/codex` pour tout le document. Le texte est celui du
document ; seules les corrections du registre `tools/docs/codex-corrections.json` s'y appliquent. Ne pas modifier ces pages à la main : un nouvel export
les réécrit (`codex.py`, `--verifier`, `npm run db:sync-pages`). Détail, corrections et questions ouvertes : [`codex.md`](codex.md).

### Objets légendaires (R523, migration `0203`)

La page du Codex d'un objet (`lore/<nom>`) porte son nom, son adresse et son lore. Trois tables portent ce qu'il fait en jeu : `objet_legendaire` (catégorie,
figure de l'écu, choix de l'arme d'origine, origine, rareté, statut, Mode Super), `objet_legendaire_magie` (ses magies, dans l'ordre des écus) et `objet_legendaire_bloc` (caractéristiques et effets ; le
bloc de rang 1 est l'objet lui-même, sans titre ; les suivants ont un titre). Les textes acceptent les mots-clés `{{…}}`. Le contenu entre par un lot de
changements (page, mot-clé, objet, magies, blocs) ou par le mode modification du site de dev ; le site modifie les colonnes (sauf `figure`, `illustration` et `mode_super`) et les magies, et la suppression de la page
emporte ces lignes. La recherche du site lit leurs effets et le Mode Super (`lib/objets-legendaires-db.mjs`, `lib/recherche-index.ts`).

Le dessin d'un objet (`objet_legendaire.illustration`, migration `0204`, l'identifiant d'une image de la galerie, posé par un lot de changements) se montre à droite de sa fiche, lu dans la galerie par `scripts/objets-illustration.mjs` ;
sans image à montrer (absente, retirée, floutée) ou sans service, la fiche n'en dit rien.

Les pages (`components/objets/`, `scripts/objets-legendaires.mjs`, `styles/objets/`) : l'onglet `/objets-legendaires/` (menu « Le monde », avec « Armes » et « Autres » en
ancres) montre la liste et le premier objet ; la page `lore/<nom>` d'un objet prend le même gabarit. La recherche et les filtres sont dans l'adresse (`?q=`, `?filtre=lore|super`).
L'écu (`lib/ecus.mjs#svgDeLEcuDObjet`) : une magie pleine, deux en parti, quatre écartelées, les autres nombres en secteurs autour de la figure. Les textes d'effet
ont un seul rendu (`lib/objets-legendaires-rendu.mjs`, repris par le mode modification). Les filtres, le crayon des lignes sans lore et « Écrire le lore » sont réservés au Créateur.
Au-dessous de 70 rem, l'onglet ne montre que la liste et la page d'un objet que sa fiche.

Mode modification (Créateur, site de dev ; `scripts/edition/objets.mjs`, `lib/objets-legendaires-edition.mjs`) : sur `/objets-legendaires/`, « + Ajouter un objet
légendaire » (seul le nom est obligatoire ; une arme n'est proposée sur la fiche qu'avec une famille d'armes et des dégâts) ; sur la page d'un objet, « Catégorie et
magies », « + Ajouter une forme », « Supprimer cette forme » (rang 2 et plus) et « Supprimer cet objet légendaire » (à l'enregistrement, comme une arme). La page d'un
objet pas encore construite est dessinée sur la 404 depuis la base vivante, avec tous ses champs.

## Coquilles et fautes d'orthographe

Les classeurs sources contiennent des coquilles ; elles se corrigent (demande du propriétaire du projet), **jamais dans la page** mais dans le
registre `tools/sheets/corrections.json`, appliqué aux dumps avant les extracteurs (voir `docs/sources.md`). Seules sont admises les fautes de
frappe, d'orthographe, d'accent, d'accord, de ponctuation, de casse et d'espace : tout ce qui changerait un chiffre, un dé, un signe ou le sens
d'une règle est refusé par l'outil et se demande au propriétaire.

Depuis la conversion en base, la correction se fait **dans la base** : les sorts et les 15 magies (migration `data/migrations/0003-orthographe-magies`), puis toute la base
(migration `0005-orthographe-base` : pages, classes, capacités, races, bestiaire, équipement, guides, lore et tables typées), puis les noms (migration `0006-orthographe-noms` :
sens le plus probable, graphie majoritaire pour un nom propre ; le nom change partout, sa clé suit, son identifiant et l'adresse de sa page jamais), chacune avec son registre `.json` ;
`client/test/orthographe-magies.test.mjs`, `orthographe-base.test.mjs` et `orthographe-noms.test.mjs` vérifient que rien d'autre qu'une graphie n'a changé. Un nouvel import d'un classeur réintroduirait les fautes :
refaire la correction par une migration. Les citations « telles quelles » de la fiche (tableaux des écarts des races) gardent leurs fautes. Les points qui demandent une décision
(mot manquant, accord douteux) sont dans `docs/sql/orthographe-a-valider.md`. Les noms propres et les jeux de mots du classeur sont gardés (les noms
coupés sur deux cases, « Tenir ... » / « ... ou charger ? », sont voulus : ils se répondent pour souligner le choix).

## Mots-clés (glossaire)

Demande du propriétaire du 2026-10-16 : « Le mot-clé devra désormais servir un peu comme un glossaire. Le mot-clé aura son ID, son texte et une
description. Partout où un mot-clé est utilisé, il sera affiché en gras. Une infobulle de sa définition sera visible. » La table `mot_cle`
(migrations `0043`, `0056`, puis `0113` à `0115`) est ce **glossaire** : un identifiant entier, figé, qui ne dit rien du mot-clé (décision R232 (1)) ;
un **libellé**, qui n'est pas unique (R232 (4)) ; une **clé** (`cle`, celle que citent les balises et les adresses), recalculée : le slug du libellé,
suivi, entre homonymes, des slugs de ses catégories qui ne sont pas communes à tous (« orios-race », « orios-classe » ; R232 (2)) ; un **type**, qui est une
**catégorie** (`categorie_mot_cle`, `mot_cle_categorie` : aucune, une ou plusieurs avant l'ancrage ; une seule ensuite, R309 amende R232 (5) : voir « Un mot-clé ancré ») ; des **synonymes** (`mot_cle_synonyme`, dans l'ordre : « IC », « Action
rapide » pour Instant Cast ; les anciennes abréviations en sont devenues, R233 (7)) ; une **définition** (`description`, NULL tant qu'il n'est pas
décrit) ; et les clés qu'il a quittées (`mot_cle_ancienne_cle` : une balise ou une adresse écrite avant un changement de clé mène encore à lui). La migration `0056` a retiré les anciens mots-clés des pages : il reste ceux dont le
site se sert pour ranger ses pages (catégories de `/classes/`, « classe », « race », « race hybride », « capacité de classe », « métier », « codex ») et
ceux du glossaire (Mordhau, Recharge longue, Recharge très longue, Solidité, Chakra, Barrière, Corruption…), auxquels la migration `0090` a ajouté les
entrées de l'ancien Lexique du guide (« CR » y est devenu l'abréviation de Corruption, aujourd'hui l'un de ses synonymes). Un mot-clé peut aussi **étiqueter un
sort** (table `sort_mot_cle`, migration `0067`, décision R114) : « Sort grenade » (défini par le propriétaire « Type particulier de sort provoquant une
explosion localisée ») est posé sur les 14 sorts « Grenade… », et la fiche de personnage reconnaît un sort grenade à cette étiquette, jamais à son nom ;
de même « Sort fer » (migration `0079`, décision R164 : « Type de sort d'amélioration qui s'applique sur une arme. ») sur les 13 sorts « Fer… », que la
fiche reconnaît pour « ... Brutale » ; « Sort grenade » et « Sort fer » sont verrouillés comme les mots-clés qui rangent les pages (voir « Gérer le
vocabulaire »), et tout mot-clé qui
étiquette un sort ne se supprime ni ne se fusionne depuis le
site (`409`, avec les sorts : `serveur/edition-chronologie.mjs#verifierSansSort`) ; ces étiquettes se lisent dans l'API (`/api/v1/sorts/<id>/mots-cles/`),
en lecture seule. « Solidité » (migration `0058`, demande du propriétaire du 2026-10-17 :
« met donc "solidité" partout à la place de durabilité. Et profite en pour en faire un mot clé ») : l'état de l'équipement, sa définition celle du
propriétaire ; « durabilité » n'est plus écrit nulle part sur le site (sauf l'en-tête « Dur. » de la fiche auto, cité par le guide).

**Un mot-clé ancré** (décision R309, migration `0131`, conception : `docs/chantier-ancrage-mots-cles.md`) renvoie à un **élément** du site : une page
(`page.mot_cle_id`), un sort (`sort.mot_cle_id`), un type de sort (`type_sort.mot_cle_id` : la table des dix codes de `sort_type.type`), une magie, un type de
dégâts ou une monnaie (`lib/mots-cles-ancrage.mjs#estAncre`). Un mot-clé ancre au plus un élément de chaque table (index UNIQUE partiels) ; le même peut
désigner une page et un type de sort (Météo). Les mots-clés sans élément (« Boss », « Mêlée », « Battlemap »…) restent ce qu'ils étaient jusqu'au chantier 3.
- **Tout suit seul** (`serveur/edition-ancrage.mjs`) : créer une page crée son mot-clé, **sauf quatre cas où la page est créée sans lui** (sa rubrique n'a pas de type ; la catégorie du type n'existe pas encore, avant le premier lot ; son adresse est déjà tenue par un mot-clé ; le nom que la règle des clés refuse : la création de la page n'échoue jamais à cause de lui, et la prochaine « Préparer l'ancrage » l'ancre ou la liste « à trancher »), du type de sa rubrique (capacités : Don ; classes : Classe ; races :
  Race ; métiers : Métier ; bestiaire : Bestiaire ; guide : **Guide** ; ressources : **Ressource** ; un sort : Sort ; un type de sort : **Type de sort**) ;
  la renommer renomme le mot-clé, recalcule sa clé (R232) et réécrit les balises qui la citent ; la supprimer retire son mot-clé si aucun texte ne le cite
  — sinon la suppression est refusée (409, comme R196), avec **un seul message qui liste les textes à retoucher** — et si aucun autre élément ne le tient
  (R289 : une magie, un type de dégâts). Une page que désigne un mot-clé verrouillé ne se supprime pas (R221). Supprimer un mot-clé ne supprime jamais une
  page ; le forçage de R223 ne reste offert qu'aux mots-clés sans élément. Un sort ne se crée ni ne se supprime depuis le site.
- **Quand la règle ne peut pas suivre** (même nom, même type, pas de parent ; clé déjà prise ; titre qui s'écrit comme le synonyme d'un autre mot-clé,
  R233 (4)), la création ou le renommage de l'élément passe quand même, sans toucher au mot-clé, et « Préparer l'ancrage » le liste « à trancher ». Il se règle
  en changeant le nom de l'élément, ou par un lot sur le type ou les synonymes.
- **« Nouveau mot-clé » crée la notion et sa page** (chantier 3, `docs/chantier-pages-de-notion.md`, §4) : le formulaire du Glossaire demande le **nom**, le **type** (une
  case exclusive, « Notion » présélectionné quand cette catégorie existe) et une **définition** facultative ; le service crée d'un même geste le mot-clé, sa **page de notion** (hors menu, sans résumé,
  `<!-- guide:notion -->` pour texte, voir « Les pages du guide ») et l'ancre, ou rien (`serveur/edition-notions.mjs#creerLaNotion`, voie `route` de `docs/serveur.md`).
  Le site ne crée plus de mot-clé nu ; l'adresse ne se saisit pas (elle est celle de la page). Une fois sa page créée, le mot-clé est ancré : le verrou ci-dessous
  s'applique (ni nom, ni type, ni définition, ni fusion, ni suppression au Glossaire). On le **renomme** en renommant la page (le mot-clé, sa clé et l'adresse suivent),
  on **corrige** son type, sa couleur, son icône, ses synonymes ou sa définition par un lot de l'équipe (R309 (17)), on le **supprime** en supprimant sa page (refusé si un
  texte cite le mot-clé ; le mot-clé part avec elle, sauf s'il désigne aussi un type de sort, de dégâts ou une monnaie). « Préparer l'ancrage » donne leur page aux
  mots-clés existants (cinquième lot, `docs/serveur.md`) ; ceux qui ont déjà une adresse, ou dont le nom est celui d'une autre page, restent « à trancher ».
- **Le nom, l'adresse et la clé** d'un mot-clé ancré viennent de son élément : depuis le retrait des colonnes (migration `0136`, chantier 4, `docs/chantier-retrait-des-colonnes.md`), le
  mot-clé ne porte plus ni nom, ni adresse, ni définition, ni couleur, ni icône : ils se lisent sur sa page, sinon son sort, sinon son **repère** (table `repere`, l'élément d'un
  mot-clé sans page ni sort ; `lib/mots-cles-db.mjs#lireUnMotCle`, `#motsClesDeLaBase`, vue `v_mot_cle` en SQL) ; l'adresse de la page, elle, suit son titre au renommage (R316, ci-dessous). Deux éléments de même nom se distinguent
  par leur type (`force-metier`) et, **à type égal, par leur parent** : la magie d'un sort (`contre-sort-arcane`, `contre-sort-corruption` ; `parent`, lu
  par `lib/mots-cles-db.mjs#motsClesDeLaBase` et donné à `lib/mots-cles-cles.mjs#clesDesMotsCles`, jumelle de `tools/db/maverick.py#cles_des_mots_cles`).
  Le parent ne sert qu'à départager : il n'entre pas dans la clé d'un mot-clé sans homonyme ni d'un homonyme que ses catégories distinguent déjà.
- **Un seul type par mot-clé** (R309 (13), qui amende R232 (5) pour le type unique ; la création, le renommage et la suppression des catégories restent) : le service refuse d'ajouter une seconde catégorie (409), et les mots-clés qui en avaient
  plusieurs reçoivent leur type unique par l'ancrage (« Notion » quand la chose traverse plusieurs domaines). Quatre catégories nouvelles : Notion, Guide,
  Ressource, Type de sort. Les 13 lieux de culte passent en Faction.
- **Ce que montre un mot-clé** (bulle, mode complet, sous-ligne du Glossaire, vue de la Recherche) : **sa définition écrite s'il en a une, sinon le texte
  de son élément** (`page.resume`, `sort.effets`), lu à l'affichage et jamais recopié (`lib/mots-cles-balises.mjs#definitionDuMotCle`, `element.texte`).
  Une définition écrite reste prioritaire jusqu'au chantier 4.
- **« Préparer l'ancrage »** (fait seul par le service après chaque installation, R348, juste après le recalcul ; `POST /api/edition/lots/ancrage/`, `docs/serveur.md`) lit la base vivante,
  calcule ce qui manque et dépose **cinq lots** de nature `decision` (R309), enchaînés par un seul lancement : les catégories, le type unique, les noms et
  les pages déjà désignées ; les sorts et les types de sort ; les pages hors capacités ; les capacités ; les pages de notion. L'action est **rejouable** (elle ne prend que ce qui
  manque), ne devine rien (« à trancher »), arrête la suite au premier refus avec son motif, et **ne refait pas une ligne annulée** : seul « Reprendre les
  lignes annulées » les redépose. Une page dont un mot-clé a exactement l'adresse reprend ce mot-clé, comme les cinq noms que le propriétaire a déclarés identiques (Attributs, Initiative,
  Caractéristiques, Mode Hyper 100 %, et le type de sort Météo) : aucun nouveau mot-clé.
- **L'adresse suit le titre** (décision R316, migration `0133`, conception : `docs/chantier-adresses.md`, suite de R309 (10) ; `serveur/edition-adresses.mjs`) : renommer une page (guide, Codex, capacité, métier)
  change son adresse dans le même lot, l'identifiant ne bouge jamais. Une race ou une classe renommée par un lot déposé (le site ne les renomme pas) : le titre de sa page suit son nom s'il le portait encore, et l'adresse avec lui (R316 (6), adresse tirée du nom de l'élément) ; ne suivent pas le nom de la classe raciale d'une race renommée, ni le titre des capacités « Nom (Classe) » d'une classe renommée. La nouvelle adresse est celle que la création donnerait à ce nom (une capacité garde `<classe>-<nom>`) ; **prise par une autre page, elle reçoit un suffixe**
  (`-2`, le niveau pour une capacité), jamais un refus ; une page vivante reprend une adresse qui redirigeait ailleurs. Corriger un accent ou une majuscule ne déplace rien, ni une page servie par une route fixe. L'ancienne adresse
  mène à la page par la 404 (requête et ancre gardées) ; l'ancre d'un métier suit aussi, l'ancienne mène toujours à sa ligne. L'adresse ne se saisit nulle part : le service l'écrit (`page.slug_adresse`, `page_ancienne_adresse`), le
  mot-clé de la page et les mots-clés qui menaient à l'adresse quittée la suivent. Annuler la ligne du renommage emporte le groupe (élément, page, anciennes adresses, mots-clés suivis) et rend l'état d'avant (R291) ; refusé tant qu'une autre page tient l'adresse d'avant (contrôle du contenu « deux pages à la même adresse », lu aussi par `db:check`). Aucun lot déposé n'écrit `slug_adresse` ni `page_ancienne_adresse`. Les adresses d'aujourd'hui ne bougent qu'à leur prochain renommage.
- **Le nom d'un mot-clé change** pour 20 mots-clés (le titre de leur page) ; 18 changent aussi de clé et 100 balises sont réécrites. Le tri du Glossaire
  ignore l'article de tête et la ponctuation de tête (`lib/mots-cles.mjs#cleDeTri`).

**Citer un mot-clé : une balise, toujours écrite** (marquage explicite, jamais de repérage automatique du texte) :

| Écriture | Rendu |
| --- | --- |
| `{{recharge-longue}}` | **Recharge longue** (le libellé), en gras, la définition en infobulle |
| `{{non-mort\|non-morts}}` | **non-morts** (le texte écrit), en gras, la définition du mot-clé en infobulle |
| `{{mordhau:}}` | le **mode complet** : « **Mordhau** : définition », dans le fil du texte (la définition vient du glossaire et la suit) ; `{{mordhau :}}` (une espace avant les deux-points) est la même balise |

- Dans une saisie, la ref est la **clé** du mot-clé, son **libellé** (quand un seul mot-clé le porte) ou l'un de ses **synonymes**, **quelle que soit
  la casse** (décisions R232 (3), R233 (1), (10)) : `{{Recharge longue}}`, `{{recharge longue}}` et `{{recharge-longue}}` citent le même mot-clé ;
  `{{IC}}`, `{{ic}}`, `{{Action rapide}}` et `{{instant-cast}}` aussi. Une clé qu'il a quittée le désigne encore, en dernier. **Le libellé de deux
  homonymes est ambigu** (R232 (4)) : `{{Orios}}` est refusé, on écrit la clé, `{{orios-race}}` ou `{{orios-classe}}`. **La casse tapée est gardée**
  (R233 (10), « Garder la casse tapée, incluant les synonymes et abréviations ») : une écriture autre que la clé ou le libellé exact est enregistrée comme
  le texte affiché — `{{solidité}}` devient `{{solidite|solidité}}`, `{{ic}}` devient `{{instant-cast|ic}}` (il s'affiche « ic »), `{{Action rapide}}`
  devient `{{instant-cast|Action rapide}}` ; la clé, ou le libellé écrit tel quel, affiche le libellé (et suit ses renommages). La règle d'avant (une
  abréviation enregistrée comme la base l'écrit, `{{cr}}` → `{{corruption|CR}}`, R183 (2)) est abandonnée pour les nouvelles saisies ; les textes déjà en
  base ne changent pas. La balise à copier est écrite à côté de chaque mot-clé sur le Glossaire (`/regles/glossaire/`) en mode modification. **La base
  ne garde que des balises par la clé**, `{{clé…}}` : le service enregistre la forme canonique (ci-dessous) et `db:check` refuse toute autre écriture
  (même règle), sauf le libellé écrit en texte dans un texte mis en forme (`{{clé|Libellé}}`, que le service ramène à `{{clé}}` : le corps d'une page
  typée l'écrit, un renommage peut en faire un).
- **Dans une case de tableau Markdown**, le séparateur s'écrit `\|` : `| Arbalète | {{recharge-longue\|à recharger}} |` (sinon la case s'arrête au
  `|` ; le service réécrit un `|` en `\|` sur une ligne de tableau). Le texte d'une balise est du **texte simple** : ni gras, ni lien, ni accolade, ni
  retour à la ligne dedans.
- **Partout** : corps des pages du guide et du Codex, descriptions de la chronologie, textes des tables (effet d'une arme, rubrique d'une carte de
  monstre, effet d'un don, description d'une capacité de monstre…), blocs des panneaux de règles, définition d'un autre mot-clé (citée en texte simple).
  Le site les rend à la construction (`src/middleware.mjs`, `lib/mots-cles-balises.mjs`) : une bulle par mot-clé et par page, posée en fin de page ;
  un mot-clé qui a une adresse est un **lien** (`a.mot-cle`, l'adresse préfixée de la base du site ; « Liens entre pages »), sans adresse il n'est pas
  cliquable ; un mot-clé sans définition est en gras, sans bulle (et cliquable s'il a une adresse : réponse Q11) ; un mot-clé coloré porte la classe de
  sa couleur (« Couleurs du site ») ; dans un lien, un bouton, un résumé, une étiquette, une liste ou une bulle, pas de lien (le gras seul) ;
  dans une bulle, un mot-clé est en gras sans bulle ; dans un bouton ou un résumé de `details`, en gras sans bulle (le toucher ferait l'action) ; dans un
  `title`, un `alt`, une description de page ou un attribut lu par un script, le texte simple. Rien n'est rendu dans le code (`code`, `pre`, ni dans
  leurs attributs), ni sur `/donnees/`, ni dans les textes d'aide du mode modification et la page Debug (les valeurs telles qu'écrites,
  `data-mots-cles-bruts`). Le passage des monnaies sur le Markdown ne lit aucun montant dans une balise (`{{x|10 RO}}` reste écrit, entier) ; au rendu, le texte affiché de la
  balise a ses monnaies en icônes et un montant s'y décompose comme ailleurs (R183 (12), « Décomposer comme ailleurs » : `{{prix-fixe|1245,5 RO}}`
  montre « 1 [PP] 245 [RO] 50 [RF] ») ; dans un attribut ou une `<option>`, le texte simple, comme le texte courant. La fiche de personnage n'en garde que le
  texte affiché (le texte écrit, ou le libellé ; jamais la définition), l'index de la recherche le texte simple (« Libellé : définition » pour le mode
  complet) ; `/recherche/?mot-cle=<clé>` liste aussi les pages qui **citent** un mot-clé.
- **Valeurs fermées** (migration 0125, demande du propriétaire : lier aux mots-clés du glossaire, « si ils existent », les types de dégâts et les magies) : les
  pages affichent la valeur comme une balise, en gras, la définition du mot-clé en infobulle, un lien quand il a une adresse (le rendu d'un `{{clé|texte}}`,
  écrit par `lib/valeurs-fermees-rendu.mjs` d'après le champ `liens` des lecteurs, `lib/mots-cles-des-valeurs.mjs`, et rendu comme les autres balises : middleware
  au build, `mots-cles-vivants` sur le site de dev). Une magie s'affiche par son nom court (« Feu », l'infobulle de « Magie du Feu ») ; `feu`, `eau`, `glace`
  d'un type de dégâts suivent leur magie ; une valeur sans mot-clé (physique, sonore) ou une page sans `liens` garde son libellé nu. Où : types de dégâts des
  armes (pastilles Taille, Estoc, Frappe, et la magie d'une arme élémentaire), des armures (résistance et faiblesse), cibles écrites et magies d'une créature
  invoquée (carte et tableau du Bestiaire), résistances physiques, magies citées et « même nom dans une autre magie » des pages de magie. Jamais un texte libre
  (effets, descriptions, `*_brut`). Sur la pastille pleine d'une magie (`.arme-dgt--magie`, `.bmagie`) et dans une pastille `.chip`, le mot-clé garde le texte de
  la pastille, pas sa teinte. **Pages de race** : les magies innées (pastilles « disponibles » et « non disponibles » de `RacePage.astro`, de `MagiesDeRace.astro`,
  en-têtes du tableau de `/races/` : `TableauMagiesInnees.astro`) sont liées à leur magie par son nom court, la pastille gardant son lien vers la page de la magie
  (la bulle du mot-clé remplace l'infobulle du nom de page) ; les `liens` sont ceux de `loadMagies()` (`lib/magies.ts`). `classe.magie_innee_id` n'est affiché que par
  la fiche. **Fiche** : le mot-clé d'une magie (pastille des magies du bandeau), comme celui d'une caractéristique ou d'une compétence (noms du tableau des
  compétences), est en gras avec son infobulle (`motCleAffiche`) ; les commandes de la fiche (listes, `<select>`, pastilles de choix, `<optgroup>`, `title`) restent sans lien (réponse du
  propriétaire : une balise ne s'y rend pas). Non liés : la carte d'un monstre (ses cibles sont lues d'un texte), la carte d'une créature dans une infobulle de
  page de magie, les matrices de magies, les champs des éditeurs du mode modification (la section des magies innées d'une race, redessinée après une
  modification, garde ses liens aussitôt : `scripts/edition/races.mjs#htmlMagies` lit `ed.listes.liens`).
- **Forme canonique** (celle que le service du site de dev enregistre) : la ref est toujours la clé, et selon la colonne :
  - un **texte mis en forme** (Markdown : corps des pages du guide et du Codex, descriptions de la chronologie, blocs des panneaux de règles) garde
    `{{clé}}` (le texte affiché suit le libellé : un renommage se voit partout), écrit `{{clé|texte}}` si un autre texte que le libellé est écrit (le
    libellé écrit en texte redevient `{{clé}}`), et permet le mode complet `{{clé:}}`. Une balise dans un **code** (`` `{{clé}}` ``, bloc ` ``` ` ou `~~~`) est
    une écriture littérale : ni mise en forme, ni refusée, ni rendue ;
  - un **texte de case** (cases, effets, descriptions des tables, définitions des mots-clés) porte toujours le texte de sa balise, `{{clé|texte}}` (le
    libellé du moment si rien n'est écrit) : un découpage le lit **sans le vocabulaire** (« Recharge longue » d'un effet d'arme donne toujours la
    recharge longue, quel que soit le libellé du mot-clé). Le mode complet y est **refusé** (« le mode complet ne s'écrit que dans un texte mis en
    forme »). Une case découpée et affichée morceau par morceau (bonus et objets d'un métier, inventaire d'une classe, lieux d'une espèce) garde la
    balise de chaque morceau, que le site met en gras.
- **Refusés** à l'enregistrement : une balise dont la ref n'est pas un mot-clé, et une ref **ambiguë** (le libellé que portent plusieurs homonymes,
  R232 (4) : le refus nomme leurs clés, à écrire à la place) — sauf si le texte l'avait déjà ; au rendu, une ref inconnue (texte d'avant la suppression
  de son mot-clé) s'affiche en texte simple.
- **Les synonymes** (R233) servent à la saisie d'une balise, à la recherche et à l'affichage (« Aussi appelé ») ; la clé n'en dépend pas. Un synonyme est
  **unique** (R233 (4)) : il contient une lettre ou un chiffre, n'a ni espace autour, ni `{`, `}`, `|`, saut de ligne, ni `:` final (`{{AM:}}` serait le
  mode complet) ; une fois normalisé, il n'est ni le libellé de son propre mot-clé, ni le libellé, la clé ou un synonyme d'un autre mot-clé.
  `db:check` le contrôle et le service le refuse par la même règle (`lib/mots-cles-balises.mjs#fautesDuSynonyme`) ; un mot-clé créé ou renommé ne prend
  pas non plus l'écriture d'un synonyme d'un autre (`synonymesPris`). Ceux d'un mot-clé verrouillé ne se modifient pas (R233 (6)).
- **L'infobulle d'un don de classe** dit, sous son nom, son niveau, sa classe et son type (R523) : « Don de niveau 1 du Martiale et du Goleois, actif (X tour/combat) ». Les classes qui ont le même don
  (nom, niveau, type et effet) sont toutes citées ; un don d'une spécialité la nomme (« du Guerrier (Épéiste) »). Rien à écrire : la ligne se lit sur la fiche du don (`lib/mots-cles-db.mjs#lignesDesDons`).
- **Renommer** un mot-clé, **changer ses catégories**, renommer une catégorie qu'il porte, ou **faire apparaître ou disparaître un homonyme**
  **recalcule sa clé** (R232 (2)) : quand elle change, chaque balise qui la citait est réécrite vers la nouvelle, dans tous les textes de la base, ceux
  d'un mot-clé verrouillé compris (R232 (3), (11) ; le texte écrit, le séparateur et le mode complet restent), et la clé quittée est gardée
  (`mot_cle_ancienne_cle`) ; les adresses déjà partagées changent, « c'est voulu ». Un homonyme sans catégorie propre face à chacun des autres, ou dont
  la clé serait déjà prise, est refusé (R232 (9), (10)), sauf si le **parent** l'en distingue (un sort ancré : la magie, R309). Un texte de case garde le texte écrit de ses balises, un texte mis en forme montre le nouveau
  libellé. Le **supprimer** n'est possible que si rien ne le mentionne (R196), sauf en forçant (R223 : chaque balise devient son texte affiché, en texte
  simple) ; le **fusionner** dans un autre les fait citer l'autre (un texte de case garde le texte qu'il montrait). À la livraison (rejeu du journal),
  cela vaut aussi pour les textes que le site de dev n'avait pas (pages d'exemple, textes reçus depuis) ; la cible d'une fusion y est reconnue aux
  étiquettes ou aux balises que le lot a reportées (sinon les balises sont retirées). Dans l'éditeur en place du mode modification (guide, Codex,
  chronologie, panneaux de règles), les mots-clés s'affichent **en balises écrites**, comme dans le Markdown (demande du propriétaire du 2026-10-17 :
  « Quand je passe en mode édition le texte devrai remettre le texte en mode Markdown […] je ne vois pas {{Recharge Longue}} ») : on les lit, les tape
  et les modifie comme le reste du texte ; ils ne sont rendus (gras, infobulle, mode complet) qu'une fois enregistrés. Ses outils « Mot-clé » et
  « Définition » écrivent la balise du mot-clé choisi, par sa clé, à la place du texte choisi (`{{clé}}`, `{{clé|texte}}`, `{{clé:}}`), ou, le curseur
  dans une balise, en changent le mot-clé.
- **Ce qui n'est pas un mot-clé** : une capacité (de monstre, de classe) ou une altération d'état qui porte le nom d'un mot-clé reste la capacité ou
  l'état (le Non-mort, type de monstre ET capacité de monstre : la tuile de capacité n'est jamais un mot-clé) ; seule une balise fait un mot-clé. Les
  valeurs « {N} » des capacités communes (une accolade : `{{12}}` est une balise, jamais un emplacement) et la couleur de case « {couleur:x} » ne sont
  pas des balises.

**Baliser un mot dans tous les textes** (demande du propriétaire du 2026-10-17 : « Transforme dans tous les textes le mot "Chakra" (ou chakra) en mot
clé », puis « Barrière ») : l'outil hors ligne `client/scripts/baliser-mot-cle.mjs --mots <mots.json> --lot <lot.json> --nature <nature> [--decision R…]` pose une fois
les balises, que les textes gardent ensuite (le site, lui, ne repère jamais un mot tout seul). Il passe par le service du site de dev, comme le mode
modification : chaque mot-clé est créé avec sa définition (`mots.json` : `[{ libelle, categorie, motif, casse, description, exclus, contextes, horsDe, sauf }]`,
`categorie` = le libellé d'une catégorie de mot-clé existante, obligatoire pour un mot-clé créé (il a toujours un type, migration 0137), sans objet pour un mot déjà dans la base ;
`motif` = les écritures du mot, « chakras? », avec la casse si `casse` (« CR » n'est pas « cr ») ; ceux des demandes : `tools/glossaire/chakra-barriere.json`,
puis `tools/glossaire/corruption.json`, puis `tools/glossaire/sort-fer.json` (R164)),
puis chaque texte que le site de dev modifie (champs « texte » et « markdown » de `lib/edition-modele.mjs#TABLES` : le guide et le Codex, les sorts, les
dons, les races, les cartes de monstre, les potions…, plus quatre phrases d'une ligne : type d'un don, D/S d'un sort, artisanat d'un métier, case de
butin) est réécrit dans sa forme canonique (« {{chakra}} » pour le libellé dans un texte mis en forme, « {{chakra|chakra}} » sinon) ; tout ce qui en
dépend est refait par le service (un lot par colonne) ; une modification qui ne pose que des balises est neutre pour la note de version (R29 : les cases
se lisent sans elles), mais elle y est listée. L'outil part d'une copie de l'extrait du jour du site de dev (`--base`, défaut `var/extrait/maverick-dev.db`) et
n'écrit jamais `data/rows` (bascule 1) : ce qui a changé devient un lot de changements (`--lot`) à proposer au site de dev (`POST /api/edition/lots/`),
appliqué par le clic du propriétaire (R275 (4)), puis versé dans `historique_modification` : l'état d'import des textes ne change pas. Nature du lot :
`decision` avec son numéro quand le balisage applique une décision (`--decision R164` pour `sort-fer.json`), sinon `code`. Le lot porte les mots-clés créés
en tête, jamais les colonnes que le service refait (corps des pages typées : `serveur/edition.mjs#colonneDerivee`) ; une remarque qui recopie la note d'une
cellule reste telle quelle. L'essai à blanc du site de dev peut encore demander des corrections (un texte modifié depuis l'extrait) :
refaire alors l'extrait et l'outil. Ne sont jamais balisés (`lib/glossaire-balisage.mjs`) : un mot collé (« Nanochakra »,
« chakratique », « Anti-barrière »), le nom d'une chose (« Boule de Chakra », « Barrière rocheuse » : les noms de la base qui contiennent le mot), une
écriture exclue de `mots.json` (`exclus` : un nom propre que la base ne range pas, « Académie de Chakra », « Forteresse de Chakra », « Barrières Crocs » ;
un autre sens du mot, « barrière naturelle », « barrière de glace », les herses du guide), une balise, un code, un lien, une adresse, un titre de section (son ancre)
ou un intitulé en gras seul sur sa ligne (« **Barrière** », le nom d'une ville du Codex), une rubrique de carte de monstre que la carte découpe en tuiles
ou en pastilles (attributs, santé, chakra et barrière par échelle, défense, vitesse, caractéristiques, compétences, vulnérabilités, résistances,
immunités, réflexion), ni les noms, titres et libellés. Les textes que le site de dev ne modifie pas (créatures invoquées, altérations d'état, règles des
niveaux, ethnies, météo, maladies, armes et armures élémentaires, objets de départ, glossaire du butin, introductions des pages de fioles, résumés des
chapitres du guide…) et les libellés écrits par le code (« Chakra de départ », tuiles d'une carte de monstre) ne sont pas touchés.

**Seulement là où il est pertinent** (demande du propriétaire du 2026-10-18, pour la Corruption : « il faudrait faire de même pour limiter les endroits
pour Chakra et Barrière. Seulement là où il est pertinent ») : le mot n'est balisé que là où il a le sens de sa définition, la ressource que le jeu compte
(points, coût, maximum, ce qu'on dépense, perd, vole, récupère ou donne ; l'attribut). L'entrée `tools/glossaire/corruption.json` reprend Chakra et
Barrière et dit où le mot n'est pas balisé : `exclus` (des écritures, rangées par raison), `contextes` (des expressions régulières, rangées par raison,
jamais commencées au milieu d'un mot : « Déesse du chakra », le chakra pur, ambiant, ce qui en est fait — projectiles, cornes, ailes —, le lobe à chakra,
le chakra d'un récit — effondrement, puissance, maîtrise — ; la magie de la Corruption, ses mages et ses sorts, une liste de magies, l'élément Corruption
— dégâts, pièces élémentaires —, la Corruption de l'Elfe Noir Charbon), `horsDe` et `sauf` (les textes qu'il ne balise pas :
le récit du Codex et de la chronologie, et pour la Corruption l'histoire des races ; le glossaire du Codex l'est, et une page du Codex qui écrit la
règle aussi, ses passages de récit exclus : le Tome Universel de Mirada, « sans coût en chakra », la barrière de Londolor). Une écriture exclue ou un
contexte ne cite pas un mot qui le précède dans l'entrée (il y est déjà balisé : refusé). Les balises du mot-clé déjà posées autour du mot sont relues,
celles posées à la main comme celles de l'outil (rien ne les distingue) : l'outil les retire partout puis les repose là où elles sont pertinentes
(`lib/glossaire-balisage.mjs#sansLesBalisesDuMot`) ; un second passage avec les mêmes règles ne change rien ; son rapport (`--rapport`) liste chaque
balise retirée sans être reposée et chaque balise nouvelle (`changements`, avec un extrait), et ce que l'entrée écrit pour rien (`inutilises` : une
exclusion ou un contexte qui ne se lit dans aucun texte relu, un texte de `horsDe` ou de `sauf` qui n'en désigne aucun ; les écritures exclues du Codex,
gardées de la première entrée, le sont tant que le Codex n'est pas balisé). Le texte affiché ne change pas ; une colonne que le service tire d'un texte
réécrit peut, elle, changer si l'import l'avait écrite autrement (le contexte du bonus de maîtrise de « Fouet ténébreux », visible sur `/donnees/`). La
**Corruption** (la jauge : sa définition résume « Fiche de personnage : Attributs », « Étape 6 », l'explication de sa magie et les décisions R141 à R143 et R146) et **CR** (devenu l'abréviation de Corruption : migration `0090`, réponse du propriétaire « Fusionner dans Corruption » ;
ses balises citent `corruption` en gardant le texte « CR » ; « Si CR » : si
le sort est lancé en utilisant la corruption, décision R103 ; dans le coût, la corruption à dépenser ; dans les dégâts, soins ou barrière ou les effets, la corruption que reçoit la cible, le sort de soin Retrait en retire, R140 ; « CR » balisé partout où il s'écrit, jamais « cr ») sont balisés ainsi. Un import ne pose jamais un mot-clé
homonyme d'une magie (`tools/db/homonymes.py#MAGIES_HOMONYMES`, lu par `tools/docs/codex.py`, `tools/sheets/magies.py` et `invocations.py`) : ni un
temple du Codex, ni la page de la magie, ni une créature invoquée de la Corruption ne reçoit le mot-clé « Corruption » de sa magie (le mot-clé est la
jauge ; un homonyme n'est jamais lié implicitement).

Chaque mot-clé a la liste de ses pages, `/recherche/?mot-cle=<clé>` (son libellé, sa définition, **d'abord son élément** — le nom en lien, son type et, à défaut de définition écrite, son texte, lus dans `search-elements.json` chargé à la première vue, R309 — puis les pages qui le portent ou le citent) ; sa clé
suit son libellé et ses catégories (R232 (3)), et une clé qu'il a quittée y mène encore. Les pastilles du pied d'une page et de `/recherche/` y mènent toujours, jamais à l'adresse du mot-clé (réponse Q12).

**Le Glossaire** (`/regles/glossaire/` ; réponses du propriétaire du 2026-11-06, Q6 et Q7 : une entrée « Glossaire » dans le menu Règles, après
Exploration, une page seule ; le Lexique y mène) : le **tableau** de **tous** les mots-clés, avec ou sans définition (décision R234 : « dans le même style
que les autres », le gabarit commun des tableaux, `components/Tableau.astro`). Un mot-clé y est un `<tbody>` de deux lignes : la sienne, en cinq
colonnes — **son icône** seule, dans une colonne étroite, en premier (décision R235 (2) ; vide sans icône), **ses noms** (le libellé seul, en gras, R233 (9) ; puis « Aussi appelé : … », tous ses synonymes, l'ancienne abréviation comprise, R233
(8)), **son type** (sous l'en-tête « Type » : le libellé de sa catégorie ; un mot-clé qui en a encore plusieurs, avant le premier lot d'ancrage, les liste dans l'ordre de leur id ; R232 (5), R309), **son lien** (le titre de la page où mène son adresse, en lien ; l'adresse
brute quand elle ne mène à aucune page de la base, une route ou une rubrique : réponse T5, `lib/mots-cles-db.mjs#pagesDesLiens`) et **ses pages** (un
menu déroulant des pages qui le mentionnent : ses mentions au sens de R196, étiquettes et balises, une ligne par page, sans doublon,
`lib/mots-cles-balises.mjs#pagesDesMentions` ; « Seulement les pages » : le menu ne liste que les pages où l'on peut aller, en lien, et le total au
résumé ne compte qu'elles, une page d'exemple en italique ; « Aucune page » sinon ; réponse T2 : il remplace l'ancien nombre et l'ancien lien vers
`/recherche/` ; le menu des mentions du mode modification, lui, les garde toutes) — puis **sa définition**, dans une ligne pleine
largeur sous la sienne (réponse T3 : « dans une ligne en plus au sein de la ligne du tableau » ; balises rendues, monnaies en icônes, R63 ; « Pas encore
de définition. » sinon ; le texte est dans `div.glossaire-mot__texte`, que la feuille borne à la largeur visible du cadre et colle à son bord quand le cadre défile sur le côté, en mode modification). Là où ses cinq colonnes ne tiennent pas, un mot-clé garde son icône en premier, sur deux rangs : ses noms et son type, puis son lien et ses pages, l'en-tête de même (décision R497). **Sans définition écrite, la sous-ligne montre le texte de l'élément du mot-clé** (R309 : `span.glossaire-mot__element`), suivi de « Texte de la page — le modifier » (`span.glossaire-mot__origine`, un lien vers l'endroit où il se modifie), jamais recopié ; `data-definition` reste la définition écrite, et `data-ancre` porte la table de l'élément d'un mot-clé ancré. Un mot-clé **coloré** a ses deux lignes en ligne colorée du gabarit, le fond à peine teinté et le **liseré** de sa couleur à
gauche, comme les matériaux des armes (R234 (1) ; `tr.ligne-couleur` et la classe de sa couleur) ; les deux lignes se survolent ensemble. Une ligne :
`lib/mots-cles-balises.mjs#htmlDeLaLigneDuGlossaire`, le même HTML au build et dans l'extension de l'éditeur. **Deux filtres** (R234 (4)) : le texte
(libellé, synonymes, définition écrite ou, à défaut, texte de l'élément, sans casse ni accents ; `?q=` dans l'adresse) et le **type** (une liste déroulante : tous les types, « Sans catégorie »,
les mots-clés à classer, présente seulement quand il en reste, puis chaque catégorie) ; ils se combinent : `src/scripts/glossaire.mjs`, qui n'importe que `lib/glossaire-filtre.mjs`.
**Pagination** (R309, §9) : **50 mots-clés par page**, le numéro dans l'adresse (`?page=`, gardé pour que le retour arrière retrouve la même page). Au build, seule la première page est visible : les autres `tbody` portent `hidden`, ce qui évite de les dessiner, et **sans JavaScript tout s'affiche** (un `<noscript>` annule le `hidden`). Les filtres portent sur **tout** le registre, puis la pagination s'applique ; changer un filtre revient à la page 1 ; le compteur dit « N mots-clés » sans filtre et « x sur N » avec un filtre (x : les mots-clés du registre qui correspondent, pas ceux de la page). La navigation (précédent, suivant, numéros par `numerosDePage`, au clavier, avec ses attributs d'accessibilité) est créée par le script sous le tableau, donc absente sans lui. En mode modification, l'évènement `glossaire:mots-cles` la réapplique (`lib/glossaire-filtre.mjs#pageDeLaListe`, `pageDeLAdresse`, `rechercheAvecPage`). Le **nom** d'un mot-clé est son libellé
seul (R233 (9)), dans le titre de sa bulle, sa pastille de `/recherche/` (« Armure magique · 3 » ; sans page, pas de nombre) et le titre de sa vue
(`lib/mots-cles-balises.mjs#htmlDuNomDuMotCle`, `htmlDeLaPastille`, `htmlDeLaBulle`) ; sa bulle porte ensuite « Aussi appelé : … » quand il a des
synonymes (`{{AM}}` montre « AM », sa bulle dit « Armure magique », puis « Aussi appelé : AM »). Deux **homonymes** (R232 (4) : la race et la classe
raciale « Orios ») s'affichent sous le même libellé sur toutes les pages, plus de suffixe « (classe) » (R191 remplacée) ; leurs clés les distinguent.
**L'icône** d'un mot-clé (`mot_cle.icone` jusqu'à la migration `0136`, depuis celle de sa page ou de son repère ; migration `0116`, décision R235 : une icône de la liste du site, `lib/icones.mjs`, celles des
trois monnaies, que le RF, le RO et la PP ont reçues, puis celles des types de dégâts physiques — épée, flèche, marteau — et des quinze magies : le dessin prend la
couleur de sa classe de la palette (`couleur-magie-<id>`, `couleur-degats-<id>`, les couleurs des pastilles de type des armes : « Couleurs des armes », 2026-11-14), sur chaque
page (`FAMILLES_DE_CHAQUE_PAGE`) ; le propriétaire les attribue lui-même sur le site de dev, « Liste seulement » ; dessins : `styles/global/icones.css`) suit son nom partout où il apparaît : dans le texte d'une balise (après le texte affiché, sauf s'il
montre déjà ce dessin : `{{ricken-dor|RO}}` est l'icône elle-même), le nom du mode complet, le titre de sa bulle, sa pastille et sa vue de
`/recherche/` (« Libellé + icône », R63 ; `lib/mots-cles-balises.mjs#htmlDeLIcone`) ; l'affichage passe par `icone`, plus par `monnaie_id`. Dans le
tableau, l'icône a sa colonne, et le nom est le libellé seul. L'abréviation de sa propre monnaie n'est jamais un « Aussi appelé » (R234 (8), R235 (4)). Le texte affiché d'une balise et la définition du mode complet ont aussi leurs monnaies en icônes (R63,
R183 (9) : « R63 est respectée partout ») : `{{RO}}` montre l'icône du Ricken d'or ; un montant écrit dans une balise se décompose comme ailleurs
(R183 (12) : `{{prix-fixe|1245,5 RO}}` montre « 1 [PP] 245 [RO] 50 [RF] » ; `htmlDeLaBalise`). La définition que montre la vue d'un mot-clé de
`/recherche/` est rendue au build (`#definitions-des-mots-cles`, `[data-definition-de]` par l'id du mot-clé : `htmlDeLaDefinition`, monnaies en icônes,
balises rendues par le middleware) ; le script de la page la recopie sans lire aucune monnaie (il n'importe pas `lib/monnaies.mjs`). Le mode complet
(`{{clé:}}`) garde « **Libellé** : définition ». La recherche de `/recherche/` trouve un mot-clé par son libellé **ou** l'un de ses synonymes (« AM »
trouve « Armure magique » : `lib/search.mjs#cleDeRecherche`) ; son adresse `?mot-cle=<clé>` cite sa clé, et une clé qu'il a quittée (un renommage, un
homonyme apparu, un ancien id texte d'avant la migration `0113`) y mène encore (`lib/recherche-mots-cles.mjs#idDeLaCle`) ; elle ne gère plus le
vocabulaire.
**La liste de `/recherche/` est paginée** (R309, §9) : **100 pastilles par page**, le numéro dans l'adresse (`?page=`). La page construite ne montre que la première (les autres pastilles
portent `hidden`, qu'un `<noscript>` annule : sans JavaScript tout s'affiche) ; les filtres portent sur tout le registre, une saisie revient à la page 1, la navigation sous la liste est
créée par le script. Ouvrir un mot-clé garde `page` dans l'adresse (`?mot-cle=<clé>&page=2`) : « Tous les mots-clés » et le retour arrière retrouvent la même page. Le script n'importe que
`lib/recherche-mots-cles.mjs` et `lib/search.mjs` (le premier recopie `pageDeLaListe` et `pageDeLAdresse` de `lib/glossaire-filtre.mjs` : deux scripts de page n'importent jamais le même module ; un test compare
les deux). La vue d'un mot-clé lit en plus `/search-elements.json` (`{ <id du mot-clé>: { nom, type, adresse?, texte? } }`, `lib/recherche-index.ts#elementsDesMotsCles`), à la première vue seulement :
le texte de tous les éléments n'alourdit ni la page ni l'index d'une simple recherche. Sans cet élément, les mots-clés ancrés mèneraient à « Aucune page ne porte ni ne cite ce mot-clé ».

**Gérer le vocabulaire** (site de dev, mode modification du Glossaire ; `src/scripts/edition/mots-cles.mjs` ; R234 (5), réponse T6 : l'édition dans la
ligne du tableau) : au crayon, chaque mot-clé devient une ligne de gestion, dans les colonnes du tableau — ses noms : la **balise à copier** (sa clé,
« {{clé}} »), son **libellé** et ses **synonymes** (une liste ordonnée, un par ligne ; R233 : l'ordre est gardé, une écriture répétée ne compte qu'une
fois) ; ses **catégories** (une case à cocher par catégorie, choix multiple) ; son **adresse** (« Lien » : interne, `/races/humain/` ; vidée, NULL) ; ce
qui le porte, le menu de ses mentions et ses outils, et, en première colonne, son **icône** (un choix dans la liste des icônes du site, `icones` de
`GET /api/edition/mots-cles/` et de `GET /api/edition/listes/` ; vidée, NULL ; R235) — puis, dessous, sa **couleur** (réponses Q3 et Q4 : deux sélecteurs, la liste des couleurs du site —
toutes les familles de la palette, groupées, chaque couleur nommée par son élément de référence, « Feu », « Chakra », « Mythril » :
`lib/glossaire-couleurs.mjs`, que la page donne en `data-couleurs` — et un cercle, `<input type="color">`, qui donne une couleur écrite `#rrggbb` ;
enregistrée en `famille:id` ou `#rrggbb` ; vidée, NULL) et sa **définition**. « + Ajouter un mot-clé » le crée tout de suite, avec sa définition, son
adresse, sa couleur, son icône, ses catégories et ses synonymes. On le **renomme**, le **fusionne**, le **supprime**, ou on **force** sa suppression (R223,
ci-dessous). Un renommage vers le libellé d'un autre mot-clé fait deux **homonymes** quand chacun a une catégorie propre face à l'autre (R232 (9) ; les
cases cochées dans le même lot comptent ; un mot-clé ancré ne se renomme pas ainsi, son nom suit celui de son élément, et le parent d'un sort ancré les distingue alors, R309) ; sinon, la page propose de les fusionner, et un refus laisse le lot non enregistré. **Les catégories** se
gèrent au-dessus du tableau (R232 (5)) : chacune se renomme (saisie commune), se **supprime si elle est vide** (aucun mot-clé ne la porte : « Supprimer »
n'est offert qu'alors, mis en file) ; « + Ajouter une catégorie » la crée tout de suite et l'ajoute, non cochée, aux cases de chaque mot-clé. Le lot part
dans un ordre que le service accepte (`lib/mots-cles-edition.mjs#operationsDuVocabulaire`) : fusions, suppressions, suppressions forcées, catégories des
mots-clés (`categories_mot_cle`, avant les renommages, pour qu'un homonyme ait déjà ses catégories distinctives), renommages et autres champs, synonymes
(`synonymes_mot_cle`), catégories supprimées. Un refus du service (400 ou 409, avec `champ` : `categories` pour un homonyme sans catégorie distinctive,
`libelle` pour une clé déjà prise, `synonymes` pour un synonyme mal écrit ou pris par un autre mot-clé) s'affiche comme tout refus du lot. Chaque
mot-clé a un **menu déroulant des endroits qui le mentionnent** (décision R196 (2) : une page qui le porte ou dont un texte le cite par une balise, en
lien ; un texte qu'aucune page ne montre, par sa table et sa ligne ; les pages d'exemple comptent), et **« Supprimer » n'est offert que si cette liste
est vide** (R196 : un mot-clé mentionné ne se supprime pas, le service refuse en `409` avec la liste ; plus rien n'est retiré des pages ni des textes,
sauf en forçant : ci-dessous). La fusion, elle, reporte ses mentions sur l'autre mot-clé ; la petite boîte « Fusionner dans… » propose chaque cible par
son libellé, ou par sa clé quand des homonymes partagent ce libellé ; elle ne propose pas un mot-clé verrouillé quand la source a au moins un synonyme
(R233 (11), « Refuser la fusion » : le service répond `409`, `champ: 'synonymes'`), mais le propose quand elle n'en a pas. **Un mot-clé ancré (R309) est en lecture seule au Glossaire** : ni nom, ni adresse, ni type, ni définition, ni couleur, ni icône, ni synonymes, ni catégories, ni fusion, ni suppression (le service refuse chacun en `409`, `serveur/edition-ancrage.mjs#refusDuVerrou`, sans citer de numéro de décision). Sa ligne ne montre plus ces gestes : elle dit « Lié à une page : se modifie là-bas, pas ici » (ou à un sort, un type de sort, une magie…, `noteDeLAncrage`), garde la balise à copier et le menu de ses mentions (`lib/mots-cles-edition.mjs`), et reste une cible de fusion qui ne reçoit que la clé (une source qui a des synonymes est refusée). Le Glossaire ne crée plus que des mots-clés sans élément, avec un seul type (« Notion » par défaut une fois la catégorie créée), et les mots-clés sans élément gardent leurs gestes jusqu'à ce qu'ils aient leur page. **Ce qui ne s'écrit jamais**, mot de passe compris, par un lot non plus : le nom, l'adresse et la clé d'un mot-clé ancré, sa suppression seule, sa fusion dans un autre, et le détachement de son élément (retirer ou remplacer le lien). Le refus ne cite aucun numéro de décision : un refus qui en cite un devient un verrou que le mot de passe ouvre. **Ce qui reste corrigeable par un lot de l'équipe** (décision 17, clé de dépôt, application directe R306, ligne visible et annulable sur la page Mise à jour) : le type, la couleur, l'icône, les synonymes et la définition. Au rejeu du journal et à l'annulation d'un lot, ces refus ne jouent pas (R219 (6)) : un ancien lot qui a modifié un mot-clé avant qu'il soit ancré repasse tel quel.
Un mot-clé **verrouillé** (`mot_cle.verrou`, migration `0110` ; décisions R218,
R219) ne se modifie ni ne se supprime depuis le site : aucun de ses champs (libellé, définition, synonymes (R233 (6)), adresse, couleur, icône (R235 (5))), ni sa
suppression, même sans mention, ni sa fusion dans un autre ; **ses catégories, si** (R232 (11) : elles ne sont pas couvertes par le verrou) ; il se pose
encore sur une page et s'en retire, se cite par une balise et **reçoit la fusion** d'un autre mot-clé, sans en prendre l'adresse ni la couleur. Sont
verrouillés les mots-clés qui mènent à une page (leur adresse), ceux des monnaies (RF, RO, PP), des races, des magies et des classes, et ceux dont le site
se sert pour ranger ses pages ou reconnaître un sort (`lib/mots-cles.mjs#MOTS_CLES_PROTEGES` ; « race hybride » est créé verrouillé avec la première race
hybride, R220 (2)) ; un mot-clé créé ensuite ne l'est pas (R219 (5)). Le verrou ne change que par une migration (aucune route ne l'écrit ; un rôle
d'admin pourra le changer « à l'avenir »). En mode modification, sa ligne a un **cadenas**, ses champs et ses synonymes sont désactivés et la raison est
en infobulle (R219 (7)), avec le texte « Verrouillé : ni modification ni suppression sur le site (R218). » ; il n'a ni « Supprimer » ni « Fusionner
dans… », mais il est proposé comme cible d'une fusion et garde son menu des mentions. Hors du mode modification, rien ne le distingue. Une page vers
laquelle mène un mot-clé verrouillé ne se supprime pas sur le site, et l'adresse du mot-clé n'est jamais vidée (R221). Un mot-clé que cite une balise de
la définition d'un mot-clé verrouillé, celle de la cible comprise, ne se fusionne pas tant qu'elle le cite : la définition verrouillée n'est pas réécrite
(R222 (1) ; le service refuse en `409` avec la liste de ces mots-clés) ; un mot écrit sans balise ne compte pas. Les autres mots-clés sans élément se modifient tous,
libellé compris (R195 (1), que R309 remplace pour les mots-clés ancrés). La page et l'extension ne se parlent que par l'évènement `glossaire:mots-cles` (`detail.gestion` : la gestion est affichée ;
`detail.categories` : les catégories, pour la liste du filtre) et les `tbody[data-id][data-cle][data-n][data-libelle]`, plus `data-synonymes` et
`data-categories` (JSON), `data-definition`, `data-url` et `data-couleur` quand le mot-clé en a. Le titre de la page où mène une adresse vient de
`GET /api/edition/mots-cles/` (`page_du_lien`, `titre_du_lien` ; null : l'adresse brute). Dans l'éditeur en place, l'outil « Lien page » lie le
texte choisi par un mot-clé qui a une adresse (sa balise, par sa clé) ; « Lien web » garde les adresses web. Une page créée depuis le site ne porte que les
mots-clés dont le site se sert. Les événements de la chronologie n'ont pas d'étiquette (« trop nombreux et trop libres », demande du propriétaire) mais
des **catégories**, un vocabulaire à part (voir « Chronologie ») ; leurs descriptions peuvent citer des mots-clés.

**Forcer la suppression** (décision R223, qui amende R196 pour les mots-clés non verrouillés ; `lib/mots-cles-edition.mjs#forcageOffert`,
`#ceQueRemplaceLeForcage`) : quand le menu des mentions d'un mot-clé non verrouillé n'est pas vide, sa ligne offre **« Forcer la suppression »** à la place
de « Supprimer » (le « Supprimer » d'une liste vide reste tel quel). Le forçage se met dans la même file que « Supprimer » et « Fusionner dans… » : il
s'annule avant l'enregistrement (« Sera supprimé en forçant — annuler »), part après les fusions et les suppressions ordinaires (opération
`{ op: 'supprimer', entite: 'mot_cle', cle: { id }, forcer: true }`), et la confirmation dit ce qu'il remplace : le nombre des mentions (textes qui le
citent, étiquettes de page), leurs endroits, et ce que chacune devient. **Ce qu'il remplace** (réponse « Le texte affiché ») : chaque balise qui cite le
mot-clé, pages d'exemple comprises, devient son texte affiché, en texte simple, sans lien — `{{clé}}` et `{{clé:}}` donnent le libellé (la définition
n'est pas reprise), `{{clé|texte}}` donne son texte (« les {{elfe|elfes}} » → « les elfes ») ; les étiquettes des pages qui le portent sont retirées ;
puis le mot-clé est supprimé. **Jamais pour un mot-clé verrouillé** : ni bouton, ni envoi (R218 (3), R223 (4)). **Le service refuse le forçage** (`409`,
avant toute écriture) quand le mot-clé étiquette un sort (R114, R164 : le forçage ne lève que le refus des mentions), quand la définition d'un mot-clé
verrouillé le cite (elle n'est pas réécrite, R222 (1) : `mots_cles_verrouilles`), quand le site ne sait pas réécrire une de ses mentions
(`mentions_bloquantes`), quand un mot-clé **verrouillé** mène à la page de son adresse ou en est le mot-clé propre (R221, R223 (4) : `mots_cles_verrouilles`),
et quand la structure de la base interdit de vider ce qui cite la page (le type de dégâts d'une magie : `type_degats.magie_id`). Le mot-clé propre d'une page ou d'un sort emporté, non verrouillé mais cité ailleurs, ne refuse plus (R424 (5)) : ses mentions deviennent leur texte, comme celles du mot-clé forcé. **Son adresse mène à une page de
la base sans ancre** (`lib/adresses-db.mjs#pageDeLAdresse` ; `/ressources/armes/`, par exemple) : le forçage ne la refuse plus (R424, qui lève R223 (7)) ; **la page est
supprimée avec tout ce qui en dépend** (`serveur/edition-suppression-page.mjs`). Une race emporte sa classe raciale (la classe « Hybride Animal » de même nom) et ses
ethnies ; une classe, ses spécialités, ses dons et leurs pages `/capacites/…` ; une page de ressources du **catalogue** (`/ressources/armes/`, `/armures/`,
`/bouclier/`, `/accessoires/`), ses articles (les armes, les armures, les boucliers, les effets d'accessoire : les tables de classement restent) ; toute autre page,
ses lignes de détail et ses pages dépendantes. Une clé facultative qui cite ce qui part est **vidée** (le peuple d'une race, l'affinité d'une magie) ; une constante du
moteur (`regle_constante`) écrite dans la page garde sa valeur et devient un facteur de formule ; une page **dont le site a besoin** (page d'ouverture d'un onglet des
Règles, page du guide protégée) est supprimée quand même (R424, M1) : l'onglet se rouvre sur une autre de ses pages, ou disparaît avec sa dernière page. Les **liens**
vers la page deviennent leur texte (`[[Page]]`, `[texte](adresse)`), l'adresse d'un autre mot-clé qui y mène est vidée (le mot-clé reste : R223 (3)). Les **fiches de
personnage** qui utilisaient un élément emporté (race, ethnie, classe, magie, don, spécialité, sort, métier, arme, armure, accessoire, matériau, amélioration…) le
perdent, avec une **note datée** à la fin de leurs notes (comme R42 : `serveur/fiches-retraits-elements.mjs`) ; la confirmation avant l'envoi les nomme
(`lib/edition-modele.mjs#annonceDeLaSuppressionForcee`, champ `emporte` de `GET /api/edition/mots-cles/`). Une adresse **épargnée** disparaît
simplement avec le mot-clé : une adresse à **ancre** (`/metiers/#metier-mineur`) et une adresse qui ne mène à aucune page de la base (une route comme
`/fiche/` ou `/recherche/`, une rubrique comme `/races/`). `GET /api/edition/mots-cles/` donne pour chaque mot-clé `refus_du_forcage` (`null` si le
forçage passerait, sinon la raison) : le Glossaire n'offre pas le forçage quand il n'est pas `null`, et met à la place la note « Suppression forcée
impossible », la raison en infobulle et au bas du menu des mentions (lisible au toucher). Un refus qui n'était pas prévu s'affiche comme tout refus du
lot. Au rejeu du journal, une suppression forcée se rejoue forcée (R223 (6) : `docs/serveur.md`).

## Liens entre pages

**Un lien est la balise d'un mot-clé** (migration `0098` ; décision du propriétaire : « tous les liens deviendront des mots-clés et tous les mots-clés
deviendront des liens »). Un mot-clé qui porte une adresse (`mot_cle.url` jusqu'à la migration `0136` ; depuis, celle de son élément : sa page, la ligne de son sort, ou `repere.adresse` ; interne, relative à la racine du site, sans le préfixe de déploiement :
`/races/humain/`, `/metiers/#metier-mineur`) mène à cette adresse ; sa balise s'écrit comme toute balise du glossaire :

| Écriture | Effet |
| --- | --- |
| `{{humain}}` | lien vers l'adresse du mot-clé, affiché par son libellé |
| `{{humain\|les humains}}` | idem, avec un texte d'affichage différent |

- Une page à laquelle aucun mot-clé ne mène ne se lie pas : on donne d'abord l'adresse à un mot-clé (page Glossaire du site de dev, `/regles/glossaire/`). Un import ne crée
  jamais de mot-clé.
- Un mot-clé du glossaire peut mener à la page qui traite son sujet : la migration `0098` a donné aux mots-clés existants l'adresse de leur page
  plutôt que d'en créer un second (décision du propriétaire : « Fusionner dans l'existant » ; liste : `FUSIONS_DANS_L_EXISTANT` de
  `client/scripts/liens-en-mots-cles.mjs`) : `{{posture|Les postures}}` mène à « Les postures », `{{classe|classes}}` à `/classes/`, le texte
  affiché du lien d'origine gardé. Un tel lien garde l'infobulle de la définition (« Oui, avec infobulle »).
- `[[Titre]]`, `[[Titre|texte]]` et `[texte](/adresse)` ne s'écrivent plus dans les textes : `db:check` les refuse hors code (sauf pages d'exemple et
  `/#lien-discord`). Saisis sur le site de dev, ils deviennent la balise du seul mot-clé qui mène à la page visée, ou sont refusés
  ([`serveur.md`](serveur.md), « Édition des règles (site de dev) »).
- Les pages d'exemple (`status: example`) gardent leurs `[[…]]` : résolus au build (la casse, les accents et les apostrophes ignorés), un lien sans
  cible s'y affiche en rouge, avec un avertissement `[wikilinks]` et une entrée dans « Pages à créer » de l'index du wiki (`/pages/`).
- Aucune page n'affiche plus ni « Cette page mentionne » ni « Mentionnée par » (demande du propriétaire du 2026-11-05 : « Supprime ces
  colonnes de toutes les pages. Elles polluent l'affichage pour rien. ») ; le pied d'une page ne garde que ses mots-clés.

Une balise ou un `[[…]]` placé dans du code (`` `…` `` ou bloc ```) n'est pas interprété.

## Ancres figées des intertitres

Un intertitre que le code ou un lien vise (une section rattachée à une page, la section d'une altération d'état) porte une **ancre figée** au bout de
sa ligne : `## La ceinture {#la-ceinture}`. L'ancre est un identifiant : renommer l'intertitre sur le site de dev ne la change pas, et le rattachement
ou le lien tient (`lib/ancres-figees.mjs`).

- **Forme.** ` {#ancre}` à la fin d'une ligne d'intertitre `#` à `######`, après au moins une espace ; l'ancre en minuscules ASCII, chiffres et tirets
  entre deux mots (`[a-z0-9]+(-[a-z0-9]+)*`). Ailleurs (paragraphe, code délimité), le texte reste du texte. Deux intertitres d'une page n'ont jamais
  la même ancre.
- **Choix de l'ancre.** Celle que l'intertitre avait déjà (le slug du texte d'origine, `la-ceinture`) : les liens d'avant la marque tiennent. Le
  slug du build garde les accents (`## Brûlure` → `#brûlure`), qu'une ancre figée n'a pas : quand l'ancre vient d'un identifiant (une altération d'état,
  `…#etat:brulure` → `{#brulure}`), l'adresse de la section change une fois, à la pose de la marque.
- **Rendu.** Le plugin remark `remarkAncresFigees` (déclaré dans `astro.config.mjs`, `lib/guide-rendu.ts` et l'aide des tests
  `test/aide-rendu-du-site.mjs`, qui doivent rester d'accord) retire la marque du texte affiché et pose l'ancre en `id` du titre (à la place du slug du
  texte) et en `data-ancre-figee`. L'éditeur visuel (`lib/markdown-edition.mjs`) relit `data-ancre-figee` et réécrit ` {#ancre}` : une page modifiée sur
  le site de dev garde ses ancres. La recherche et les résumés lisent le texte sans la marque (`sansAncresFigees`).
- **Garde du service.** Le service d'édition refuse (`400`, l'ancre nommée) un texte qui retire, renomme ou double une ancre figée ; une ancre
  ajoutée, ou l'intertitre renommé qui garde la sienne, passent ; au rejeu, un lot plus ancien qui en romprait une est en conflit (`docs/serveur.md`).
- **Lecture par le code.** `sectionParAncre(corps, ancre)` donne la section (jusqu'à l'intertitre suivant de même niveau ou plus haut), sans lire le
  texte de l'intertitre (`lib/ceinture-db.mjs` : `ANCRE_DES_REGLES`, `ANCRE_DE_LA_REFERENCE`).

## Des onglets et des couleurs dans un texte

Décision R277 (`docs/decisions-regles.md`). Le script et la feuille des onglets ne sont posés qu'une fois par page, même si la page a déjà ses onglets (`lib/pose-unique.mjs#poserUneFois`,
`components/Onglets.astro`, `components/SupportDuMarkdown.astro` : `test/pose-unique.test.mjs`).

Demande du propriétaire : « La page des alignements a perdu le tableau et les onglets […] Cette fois tu auras 2 tableaux. Un après les "Les Quatre Tendances"
qui est un tableau à 4 onglets : Loyal, Chaotique, Bon, Mauvais. Le 2em tableau avec les 9 onglets pour les alignements », « retravaille le contenu de tous les
menu d'édition : de manière à pouvoir faire manuellement ce genre de tableau et d'onglet », « Pour les couleurs il faudra reprendre la liste des couleurs de
l'édition des mots clés du glossaire ». Réponses : les quatre tendances en 4 onglets sans couleur (« Je les choisirai ») sur une rangée de 4, les neuf alignements en
grille 3×3 ; onglets dans la barre du guide, « Cases : liste du glossaire » (les sept pastilles remplacées), tableaux et onglets aussi dans les barres de la
chronologie, des annonces et des panneaux de règles.

```
::: onglets

Texte facultatif, au-dessus de la barre.

### {couleur:alignement:loyal-bon} {{loyal-bon}} {#loyal-bon}

Le texte du premier onglet (tableaux, listes… tout le Markdown).

### Loyal

Le texte du deuxième.

:::
```

- **Le groupe.** Une ligne `::: onglets`, une ligne `:::` (chacune seule, des lignes vides autour), au premier niveau du texte (ni dans une liste ni dans une
  citation, ni dans un bloc de code) ; chaque `###` du groupe ouvre un onglet, qui court jusqu'au `###` suivant ou à `:::` (un `####` est un sous-titre du
  panneau). Un groupe sans `###` ou sans ligne de fin reste du texte, ses lignes de marque affichées : rien n'est perdu. Il se pose dans toute chaîne Markdown du site
  (plugin remark `remarkOnglets`, `lib/markdown-onglets.mjs`, déclaré après `remarkAncresFigees` dans `astro.config.mjs`, `lib/guide-rendu.ts`,
  `lib/markdown-rendu.mjs#remarkPluginsDuWiki`, `lib/chronologie-rendu.mjs` et l'aide des tests : `test/onglets-markdown.test.mjs` le vérifie) : pages du guide et
  du Codex, descriptions de la chronologie, blocs des panneaux de règles, annonce de l'accueil.
- **L'onglet.** Son nom est le texte de son intertitre (sans la marque de couleur ni l'ancre, qui s'écrit `{#…}` comme toute ancre figée). L'ancre figée est
  l'`id` de son panneau (`section#loyal-bon` : l'adresse `#loyal-bon` ou un mot-clé ouvre l'onglet) ; sans ancre, `onglet-<slug du texte>`. L'intertitre du
  panneau garde `data-ancre-figee` (l'éditeur la réécrit) et prend l'id `titre-<id>`. Le premier onglet est ouvert, sans JavaScript les sections se suivent.
  Le texte avant le premier `###` reste au-dessus de la barre.
- **La barre** (`lib/onglets-groupe.mjs`) : une colonne par onglet jusqu'à 4 (les quatre tendances : une rangée de 4) ; au-delà, 3 colonnes si leur nombre est un
  multiple de 3 (neuf : 3×3), sinon 4 ; 2 colonnes sous 30 rem. L'ordre de la barre est celui du texte.
- **La couleur** (`lib/couleurs-ecrites.mjs`). Facultative : la marque `{couleur:<valeur>}` en tête du texte de l'intertitre. `<valeur>` est ce que rend le choix de
  couleur d'un mot-clé du glossaire : `famille:id` d'une couleur du site (`alignement:loyal-bon`, `magie:feu` ; `lib/glossaire-couleurs.mjs`) ou `#rrggbb`. Les sept
  noms d'avant (`rouge`, `orange`, `jaune`, `vert`, `bleu`, `violet`, `gris`) restent lus (cases des données existantes). Le texte de l'onglet ne montre jamais la
  marque ; sans couleur, l'onglet est neutre (l'accent du site). Le rendu pose la classe de la palette, jamais un style : `couleur-case-<nom>`,
  `couleur-<famille>-<id>`, `couleur-ecrite-<rrggbb>` (la feuille d'une famille d'une zone ou d'une couleur écrite : `palette-css.mjs#cssDesCouleursEcrites`,
  émise par `components/SupportDuMarkdown.astro` sur la page qui en a besoin, avec le script et la feuille des onglets).
- **Les cases de tableau** prennent la même marque en tête de case (`| {couleur:magie:feu} Feu |`) : `data-couleur` (la valeur écrite) et les classes
  `case-coloree` et celle de la couleur (`styles/global/wiki.css`).
- **Le texte lu par le code.** `ancreDuTitre` rend le texte de l'intertitre sans la marque de couleur ; `sansAncresFigees` (recherche) aussi, et
  `sansMarquesDOnglets` retire les lignes `::: onglets` et `:::` ; `fiche-regles.mjs` et les notes de version ignorent la marque.
- **L'éditeur** (site de dev). `versMarkdown` réécrit un groupe en `::: onglets` (un `###` par panneau, la marque de couleur lue sur `data-couleur`, l'ancre figée,
  un `###` du contenu écrit `####`) : l'aller-retour est testé, aperçu assaini compris (`htmlSur` refait la barre d'après les panneaux : un texte en attente garde
  ses onglets, qui s'ouvrent au clic). Barre d'outils (guide, chronologie, annonces, panneaux de règles : `scripts/edition/onglets.mjs`, `tableaux.mjs`,
  `couleurs.mjs`) : groupe « Onglets » (« Onglets » : les sous-titres choisis deviennent un groupe ; « + onglet » ; « − onglet » ; « Sortir des onglets » ; « Couleur : »),
  groupe « Tableau » (insérer, lignes, colonnes) et « Case : » ; le choix de couleur est celui du glossaire (liste du site groupée par famille et cercle,
  « Aucune » pour retirer), sa liste lue sur `/couleurs-du-site.json` (`pages/couleurs-du-site.json.ts`).

## Référencement par les moteurs de recherche (R476)

La production (`SITE_MODE=prod`) est indexable ; le site de dev, le local et la version portable ne le sont pas (toutes les pages en noindex, aucun sitemap). Module : `client/src/lib/referencement.mjs`.

- **Titre** (`<title>`) : « … — Maverick JDR » ; l'accueil a le sien. Les races, les classes et les pages sous `/regles/` disent leur type (« Nom, race », « Nom, classe », « Nom, règles » : jamais « (classe) », R232 (4)), pour distinguer les noms en double. Les titres affichés ne changent pas.
- **Description** : celle de la page (résumé) ; sans elle, le début de son texte, repris après le build. Rien à saisir.
- **Adresse canonique et Open Graph** : sur `https://maverick-jdr.com` (`SITE_URL` la remplace). Une page d'ouverture d'onglet désigne la page qu'elle montre.
- **Hors index** : profil, paramètres, connexion, personnages, prétirés, recherche, données, mise à jour, index du wiki, debug, maintenance, 404, capacités.
- **`sitemap.xml`** : les pages indexables à leur adresse canonique, écrit au build de production.

## Statuts

- `example` : contenu de démonstration (bandeau jaune) — à supprimer.
- `draft` : importé depuis une source, pas encore relu par le MJ (défaut). Sans bandeau sur le site (demande du propriétaire).
- `verified` : relu et validé.

## Conventions

- Noms de fichiers en ASCII minuscule avec tirets (`elfe-sylvestre.md`) : le slug devient l'URL.
- Toujours renseigner `sources:` pour pouvoir retrouver l'origine d'une règle.
- Ne rien inventer : un point de règle absent des sources reste absent (ou marqué « à confirmer »).
- Après l'ajout d'un **nouveau fichier**, relancer `npm run dev` (l'index des liens est lu au démarrage).

## Maillage automatique

Après un import, `npm run autolink` (depuis `client/`) propose de baliser les mentions d'un **mot-clé à adresse** dans le texte des pages : son
libellé, ou le titre ou un alias de la page où il mène quand il est le seul mot-clé à y mener (le mot-clé d'un sort ancré, R309, ne compte pas : son adresse mène à la page de sa magie, qui garde ses termes). La mention devient `{{clé}}` (le libellé) ou
`{{clé|texte}}` (forme canonique) ; jamais un `[[…]]`. Les mots-clés, leurs adresses et le corps des pages (`page.corps_md`) sont lus dans la base de `lib/donnees.mjs#ouvrirBase` : le contenu fourni
(`MAVERICK_CONTENU`, l'extrait du jour du site de dev) ou, sans lui, la base reconstruite depuis `data/rows` ; une page
sans mot-clé n'est pas une cible (le maillage ne crée jamais de mot-clé ; l'aperçu les compte, `--verbose` les liste). **Sans option, il n'écrit
rien** : il affiche les statistiques et les 40 premières balises. `npm run autolink -- --lot <lot.json> --titre <titre>` écrit les balises en **lot de changements de nature
`source`** (`scripts/lot-de-source.mjs` : une opération `modifier` sur `page.corps_md` par page maillée), à proposer au site de dev par un humain (`POST /api/edition/lots/`,
skill `modifier-une-page-wiki`) : l'outil n'envoie rien et n'écrit ni les `.md` ni `data/rows` (`--write` est retiré). `--lot` exige l'extrait du jour, nommé (`--avant <extrait.db>`, sinon `MAVERICK_CONTENU`, sinon `var/extrait/maverick-dev.db` s'il existe ; sinon refus, code 2) : jamais `data/rows` en silence. `-- --verbose` liste tout. Règles (précision d'abord) :

- une seule balise par mot-clé dans une page (une balise déjà écrite compte), jamais vers la page elle-même ni pour un terme de son propre nom ;
- rien dans le frontmatter, les titres, les tableaux, le code, les balises, liens et URLs existants ;
- une écriture partagée par plusieurs mots-clés est ignorée ; un terme d'un seul mot n'est balisé que s'il commence par une majuscule ;
- les locutions courantes qui sont aussi un titre (par exemple « en résumé ») se déclarent dans `client/scripts/autolink-ignore.txt` ;
- les pages de race, de classe, de don, de magie et de métier ne reçoivent pas de balises (`TYPES_SANS_MAILLAGE`, `src/lib/autolink.mjs`) : leur corps
  est refait depuis les tables par le mode modification (rendu de l'importeur ; le corps d'un métier est exactement le rendu de sa ligne), une balise y
  serait perdue, et `races_onglet.py --verifier` la refuserait ; les pages `lore` non plus, que leur importeur réécrit à l'identique (le Codex, dont
  `codex.py --verifier` veut chaque page à l'octet près ; « Relations entre les races »). Leurs mots-clés restent des cibles.

L'outil ne modifie que du balisage (en remplaçant chaque balise par son texte affiché, on retrouve exactement le texte d'origine) et peut être relancé
sans risque après chaque import. Relire le résultat avec `git diff` avant de commiter.
