---
name: zone-composants
description: "Page /ressources/composants/ : un onglet par tableau (composant_onglet), monnaie, matériaux (seule source, R62), gemmes, bois, ingrédients d'alchimie, objets de l'inventaire, recherche, édition et corps des pages suivi. À charger avant de lire, modifier ou relire ce code."
paths: ["client/src/lib/composants-db.mjs", "client/src/lib/composants-rendu.mjs", "client/src/lib/composants-champs.mjs", "client/src/lib/corps-composants.mjs", "client/src/components/composants/**", "client/src/pages/ressources/composants.astro", "client/src/scripts/composants.mjs", "client/src/styles/composants/**", "client/serveur/edition-composants.mjs", "client/src/scripts/edition/composants.mjs", "client/test/composants-*.test.mjs", "client/test/corps-composants.test.mjs", "client/test/serveur-edition-composants.test.mjs"]
user-invocable: false
---
# Composants

## Fichiers
- Page : `client/src/pages/ressources/composants.astro`, `components/composants/ComposantsPage.astro` (pose `components/Onglets.astro` une fois : skill `ui-onglets`), CSS `styles/composants/`.
- Lecture : `lib/composants-db.mjs` (`TABLEAUX_DES_COMPOSANTS`, `ongletsDeLaPage`) ; lignes : `lib/composants-rendu.mjs` ; champs tirés : `lib/composants-champs.mjs` (`conversionsDe`, `prixEnRf`).
- Corps Markdown des pages qui écrivent ces composants : `lib/corps-composants.mjs`.
- Recherche : `src/scripts/composants.mjs`.
- Édition : `serveur/edition-composants.mjs`, `src/scripts/edition/composants.mjs`. L'écart `prix_incoherent` d'une ressource (RF et RO écrits qui se contredisent) est tenu par `serveur/ecart-de-prix.mjs` à chaque création ou changement de `prix_brut` ; rien d'autre ne recalcule `ecart_source` (R296).
- Tables : `monnaie`, `ressource` (genres), `materiau`, `materiau_arme`, `recette`, `gemme`, `bois`, `ingredient_alchimie`, `composant_onglet`.

## À lire
- `docs/content-guide.md`, « Composants (`/ressources/composants/`) : tout ce qui sert à fabriquer sans être consommé » : contenu de chaque tableau, onglets, recherche, mode modification, pages dont le corps suit.

## Invariants
- Tout ce qui sert à fabriquer sans être consommé (demande du propriétaire) ; rendu depuis les tables, sans page du wiki. Potions, livres et parchemins n'y sont pas.
- Un onglet par tableau : chaque onglet est une ligne de `composant_onglet` (migration `0057-onglets-des-composants`) ; son id est l'ancre de l'onglet et l'id du panneau `section.composants-panneau`, qui désigne son tableau de `TABLEAUX_DES_COMPOSANTS` ; titre, note, ordre.
- Un tableau sans onglet ou un onglet sans tableau arrête le build (`ongletsDeLaPage`).
- Titre et note d'un onglet se modifient sur le site de dev, celui de Monnaie compris (R222 (2) : seules les lignes de `monnaie` sont figées) ; ni création ni suppression d'onglet.
- Chaque tableau passe par le gabarit commun (`Tableau.astro`) : skill `ui-tableaux`.
- Matériaux : seule source (R62, migration `0041-materiaux-types`, table `materiau`, type Léger / Intermédiaire / Lourd / Autres). Nom, type, prix et effets sur une arme ne se modifient qu'ici ; armes et armures les lisent (skill `zone-armes`, skill `zone-armures`). « Autres » est refusé pour un matériau d'armure.
- La fabrication d'une matière (table `recette` de genre `materiau`) est en lecture ; elle vient du tableau MATÉRIAUX retiré des pages Armures et Boucliers.
- Onglet Monnaie figé (R219 (3) : ni création, ni modification, ni suppression ; service et API v1 en 409, `TABLES_FIGEES` de `lib/edition-modele.mjs`, skill `zone-edition`) : aucune case n'a de `data-ed` ; le symbole porte `data-ed-lecture` (il suit la base, pour un lot ancien rejoué : R220 (1)) ; `scripts/edition/composants.mjs` n'offre ni ajout ni suppression pour une entité de `TABLES_FIGEES`, et `ComposantsPage.astro` donne `ajout: null` (`composants-rendu.mjs#htmlDeLigneDeMonnaie`). Valeurs (R61) et noms (R193) l'étaient déjà ; le RF vaut 1.
- Gemme et bois : une par magie à l'ajout, hors Potentiel Illimité (R160 : ni gemme, ni bois, ni bâton magique, ni pièce élémentaire du PI). Les listes `magiesSansGemme`, `magiesSansBois` ne le proposent pas ; le service le refuse en 422 (`REFUS_R160`) avant d'écrire, et la base aussi (migration 0078, erreur traduite par `serveur/edition.mjs#messageSqlite`) ; la seule liste de ces magies : `lib/edition-modele.mjs#MAGIES_SANS_OBJET_PAR_MAGIE` (skill `zone-edition`). Leur ligne (`composant composant--magie`) et leur pastille (`comp-magie`) portent la classe de la magie (`couleur-magie-<id>`, `lib/palette-css.mjs`, skill `ui-couleurs`), jamais un style ; `styles/composants/composants.css` en tire le filet et `--mag` (teinte des infobulles de la ligne). Le même HTML sert au mode modification (`lib/composants-rendu.mjs`).
- Matériaux : la pastille (`comp-teinte`) porte la classe du matériau (`palette-css.mjs#classeDeMateriau`, `couleur-materiau-<id>`, `par-defaut` pour un matériau sans couleur ou ajouté en mode modification), jamais un style ; `ComposantsPage.astro` émet `cssDesFamilles(['materiau'])` ; `composants.css` lit `--couleur` (skill `ui-couleurs`).
- Un composant ne se supprime que si rien d'autre ne le cite (le bouton grisé dit pourquoi).
- Un objet supprimé reste dans l'inventaire ou la ceinture des fiches sous son nom, avec une note datée (R60, `serveur/fiches-retraits.mjs#OBJETS_AU_CATALOGUE`).
- Ce qui est tiré d'une case est recalculé par le service (prix en RF, ligne du CONVERTISSEUR, type et marque majeur, affinité).
- Le prix ou le type d'un matériau refait le type, l'AP, l'AM et le prix des armures de la grille et des boucliers qui l'emploient (R207 (1) : `serveur/edition-armures.mjs#suivreLesValeursCalculees`, skill `zone-armures`).
- Le corps des pages qui écrivent ces composants suit, case par case (`corps-composants.mjs`). Corps entier (« Tout recalculer ») : seules « Équipement inventaire » et « Liste d'ingrédients » sont refaites en entier (`corpsDeLaPageDesComposantsEntier`, tableaux remplacés en bloc). Matériaux, fiches des matières, gemmes et bois ne se refont jamais par rang ordre : le site en crée sans ligne dans ces pages et une création reprend le rang d'un élément supprimé ; ils restent suivis ligne à ligne (`corpsDuComposantApres`, `TABLES_REJOUEES_DES_COMPOSANTS`). Le nom d'un matériau renommé passe aussi par `lib/corps-armes.mjs#corpsAvecMateriauRenomme`.
- Notes de version : domaine des composants (migration `0040-composants`).
- Prix en icônes de monnaie et montants décomposés (R61, R63) : skill `ui-monnaies`.

## Choix du propriétaire
- Un onglet par tableau, comme les onglets des pages de l'Équipement, modifiables et liés en base.
- Monnaie avec ses conversions vers les plus petites ; table des fruits à part, puis une table par catégorie d'ingrédient ; les six tableaux de l'onglet « Équipement inventaire ».
- Recherche sur toutes les lignes, le nombre trouvé dans chaque onglet.
- Au menu : première page de l'Équipement › Artisanat (skill `zone-menu`).

## Tests
- `client/test/serveur-edition-composants.test.mjs` (la création et la suppression d'une gemme et d'un bois sur une magie d'essai ajoutée à une copie à part, la base n'ayant plus de magie libre, et le rejeu de leur journal sur une base neuve qui a la même magie d'essai), `serveur-edition-r160.test.mjs`, `corps-composants.test.mjs`, `composants-onglets.test.mjs`, `composants-html.test.mjs` (site construit).
