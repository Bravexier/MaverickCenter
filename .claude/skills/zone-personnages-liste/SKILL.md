---
name: zone-personnages-liste
description: "Pages de recherche des personnages : /personnages/ (Mes personnages, Fiches des joueurs) et /pretires/ (entrée « Personnages prétirés »). Liste triable, ligne entière en lien vers la fiche, bordure aux couleurs des magies, réglages « Visible par », « Ranger au compte », « Copier le prétiré ». À charger avant de lire, modifier ou relire ces pages, leurs scripts, modules ou tests."
paths: ["client/src/pages/personnages.astro", "client/src/pages/pretires.astro", "client/src/scripts/personnages.mjs", "client/src/scripts/pretires.mjs", "client/src/lib/personnages-liste.mjs", "client/src/lib/pretires-liste.mjs", "client/src/styles/personnages/**", "client/test/personnages-liste.test.mjs", "client/test/pretires-liste.test.mjs", "client/test/personnages-fiches-de-joueur.test.mjs", "client/test/copie-du-pretire.test.mjs", "client/test/nouvelle-fiche-de-joueur.test.mjs"]
user-invocable: false
---
# Recherche des personnages (`/personnages/`, `/pretires/`)

## Fichiers

- `pages/personnages.astro`, `src/scripts/personnages.mjs`, `lib/personnages-liste.mjs` ; `pages/pretires.astro`, `src/scripts/pretires.mjs`, `lib/pretires-liste.mjs` ; `styles/personnages/`.
- La fiche elle-même : skill `zone-fiche`. Le service qui sert les fiches et leur portrait : skill `zone-service`.

## À lire

- `docs/character-generator.md`, « La page `/personnages/` ».

## La page

- Deux pages (R395) : `/pretires/`, entrée « Personnages prétirés » de la rubrique Personnages (R319, R385), et `/personnages/`, hors rubrique (`autres`), que « Mes personnages » du menu du profil ouvre à `#mes-personnages` (skill `zone-menu`).
- `/pretires/` : liste des prétirés sans filtre ni colonne de niveau, triée par nom, race, magies ou classes (R395), avec « Copier le prétiré ».
- `/personnages/` : filtres, puis une liste de 6 colonnes seulement : portrait, nom, race, magies (« Innée, Acquise »), classes, niveau (demande du propriétaire).
- Classes : par rang, chacune suivie de sa spécialité entre parenthèses s'il en a une, « Guerrier (Épéiste), Mage » : la classe telle que la base la donne, la spécialité avec juste une majuscule et le reste en minuscules (`lib/personnages-liste.mjs#casseDeSpecialite`, demande du propriétaire) ; la base et la fiche gardent leur casse, le tri ignore la casse (`#classesDe`, résumé `GET /api/personnages/` : `classes[].classe`, `classes[].specialite`).
- Triée par chaque colonne sauf le portrait.
- Toute la ligne est le lien vers la fiche, bordée de la couleur de la magie innée, en dégradé vers l'acquise en bi-magie : la page pose au build les classes de la palette de chaque magie (`data-couleurs` : `[classe, classe de second rang]`, `lib/palette-css.mjs#classesDeDeuxMagies`), le script pose sur la ligne `perso--magie`, la classe de l'innée et la classe de second rang de l'acquise (`classesDeBordure`), jamais une couleur ; `liste.css` en tire `--magie-1`, `--magie-2` (skill `ui-couleurs`). Le module, importé par le navigateur, n'importe pas la palette.
- Trois sections (R318, R395, R433 ; clés `mes`, `autres`, `sans` de `sectionsDeLaListe`) : « Mes personnages » (les fiches `a_moi`, ancre `#mes-personnages`), Fiches des joueurs (celles des autres, avec le nom de leur propriétaire) et « Fiches sans joueur » (les `detachee`, selon leur visibilité, ancre `#fiches-sans-joueur`). Le tri et les filtres valent dans chaque section ; le script garde les natures `joueur` et `detachee` (`personnagesDeLaPage`), jamais les prétirés.
- Le portrait vient de `GET /api/personnages/<id>/portrait/`.
- Sur les deux pages, un portrait que la galerie floute est voilé (R484) : le service le dit par `portrait.floute` dans `GET /api/personnages/`, lu à chaque demande ; `data-voile` est posé sur le cadre `.perso__portrait` avant que l'image ne se charge, et retiré pour le logo de secours. Ni bouton ni texte : la ligne-lien ouvre la fiche, qui permet de le montrer (R482).
- Filtres et tri dans l'adresse.
- Pas de phrase d'introduction ; seul bouton de création : le + de « Mes personnages » (R322), lien `#nouvelle-fiche` vers `/fiche/?nouvelle=joueur`. Il suit `lib/personnages-liste.mjs#peutCreerUneFiche`, qui lit `NIVEAUX_QUI_COPIENT` (accord épinglé par `nouvelle-fiche-de-joueur.test.mjs`). Caché tant que le niveau est inconnu ; visible d'un Joueur ou d'un MJ sur le site de dev (la porte y refuse l'écriture).
- Les réglages sont sous la ligne, jamais dans le lien (un menu ne se met pas dans un lien) ; le service reste juge de chaque droit (R318) :
  - « Visible par » (`VISIBILITES` : Tous (Joueurs et +), MJ (MJ et Créateur), Privé (Utilisateur et Créateur)) : sur une fiche de joueur seulement, à soi seulement, un Créateur non plus (`peutRegler`, R351). `optionsDeVisibilite` : « MJ » n'est choisissable que d'une session MJ ou Créateur, mais une fiche déjà en « mj » l'affiche.
  - « Copier le prétiré » (R320), sous chaque prétiré, sur `/pretires/` seulement : le bouton suit `peutCopier` de `lib/pretires-liste.mjs` (Joueur et plus), sans tenir compte du site de dev, comme les autres réglages (au dev, un MJ le voit et reçoit le refus de la porte) ; `POST /api/personnages/<id>/copie/` puis redirection vers `/fiche/?id=<copie>` (`adresseDeLaCopie`). Grisé pendant l'appel, même si la liste est redessinée ; un refus le dit, rien n'est copié. Le service reste juge (403, 400). Le 403 de la porte nomme le niveau lu dans `niveau_requis` de la réponse (`phraseDeLaPorte`, identique dans `lib/pretires-liste.mjs` et `lib/fiche-copie.mjs` ; accord épinglé par `copie-du-pretire.test.mjs`).
  - « Ranger au compte… » : Créateur seul (R351, R431), sur un prétiré (`/pretires/`) ou sur une fiche détachée de « Fiches sans joueur » (`peutRangerUneFiche`, `peut_ranger` du service, détachées seulement dans la liste) ; les comptes viennent de `GET /api/utilisateurs/` (`comptesRangeables`, sans le propriétaire actuel).
  - Le niveau vient de la réponse que `scripts/compte.mjs` publie (`window.maverickMoi` / `maverick:moi`, `niveauDeLaSession` ; skill `zone-menu`) : le script ne fait aucune requête `/api/moi/`. La liste s'affiche sans attendre ce niveau ; sans niveau lisible, aucun réglage. Un échec dit toujours que rien n'a changé (`messageDEchec`).
- `scripts/personnages.mjs` et `scripts/pretires.mjs` n'importent jamais `lib/compte.mjs` (seul `scripts/compte.mjs` l'importe : skill `site-version-portable`) ; `LIBELLES_DE_NIVEAU` en est recopié, le test vérifie l'accord.
- `lib/personnages-liste.mjs` et `lib/pretires-liste.mjs` sont importés côté navigateur : sans dépendance navigateur ni Astro, chacun seul module importé par le script de sa page (skill `site-version-portable`). `pretires-liste.mjs` recopie de `personnages-liste.mjs` `classesDe`, `magiesDe`, `classesDeBordure`, `adresseDuPortrait`, `niveauDeLaSession`, `phraseDeLaPorte`, `NIVEAUX_QUI_COPIENT` ; `pretires-liste.test.mjs` vérifie l'accord. La fiche a sa copie de la règle de copie (`lib/fiche-copie.mjs`, skill `zone-fiche`).

## Tests

- `test/personnages-liste.test.mjs` ; `test/pretires-liste.test.mjs` (R395 : tri, accord avec `personnages-liste`) ; `test/personnages-fiches-de-joueur.test.mjs` (R318 : sections, réglages, messages) ; `test/copie-du-pretire.test.mjs` (R320 : bouton, règle de `pretires-liste.mjs`, accord avec la fiche) ; `test/nouvelle-fiche-de-joueur.test.mjs` (R322 : le +, `peutCreerUneFiche`) ; `test/serveur-galerie-biographie.test.mjs` et `test/navigateur/fiche.test.mjs` (R484).
