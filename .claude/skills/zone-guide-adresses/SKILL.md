---
name: zone-guide-adresses
description: "Anciennes adresses et anciens liens du guide : renvois figés de livres.mjs (plan précédent, pages éclatées, absorbées, retirées, supprimées), 404, liens Markdown écrits. À charger avant de lire ou modifier ces listes ou leurs tests."
paths: ["client/src/lib/livres.mjs","client/src/lib/guide.mjs","client/src/lib/guide-rendu.ts","client/src/lib/pages-protegees.mjs","client/test/livres.test.mjs"]
user-invocable: false
---
# Anciennes adresses et anciens liens du guide

Noyau (fichiers, plan, adresses à plat) : skill `zone-guide`.

## Renvois figés

- Des listes, jamais un préfixe deviné. Elles sont servies par la page 404 (`lib/metiers.mjs#renvoisDuGuide`) et par les liens Markdown écrits (`guide.mjs#adresseDesAnciensLiens`, `guide-rendu.ts`) ; requête et ancre écrites gardées. Les anciennes adresses d'une page renommée viennent de `page_ancienne_adresse`, non de ces listes. Un lien écrit garde son adresse en `data-lien-ecrit` (`markdown-edition.mjs#versMarkdown`).
- `ADRESSES_DU_PLAN_PRECEDENT` : `/regles/avancees/` (vers `guide/le-mode-hyper`) et chaque `/regles/avancees/<slug>/`, les six étapes `/decouvrir/<étape>/`, `/decouvrir/campagne-ou-scenario-one-shot/`, l'adresse tirée de l'id de chaque page renommée (`/regles/liste-des-effets-mode-super/`) et celle de chaque page des Règles absorbée (`PAGES_DES_REGLES_ABSORBEES`, deux pages : `/regles/les-neuf-alignements/` mène à `/regles/alignement/#les-neuf-alignements`, `/regles/fiche-accessoires-et-ceinture/` à `/regles/inventaire-sac-a-dos/#accessoires`, l'ancre écrite est gardée) ; `/regles/fiche-inventaire-sac-a-dos/` (adresse renommée) mène à `/regles/inventaire-sac-a-dos/`.
- `PAGES_ECLATEES_DU_GUIDE` (`pagesEclateesDuGuide(existe)` retire les cibles absentes : sans cible, 404 ; format de `RENVOIS_DES_PAGES_ECLATEES`, skill `zone-equipement` ; `data-eclatees`) : `/decouvrir/creer-son-personnage/` (chaque étape et sous-intertitre à sa page, le reste à l'introduction) et « Les situations avancées » (chaque section à sa page, le reste à la tenaille ; l'ancre `#les-boss-et-leurs-postures` mène à `/regles/les-postures/#les-boss`).
- `PAGES_ABSORBEES` (`le-jeu-de-role` dans Bienvenue, `resistance-faiblesse-magie` dans Résistances et faiblesses, `situations-avancees` dans la prise en tenaille, `les-neuf-alignements` dans `alignement`, à l'ancre `les-neuf-alignements`, `fiche-accessoires-et-ceinture` dans `fiche-inventaire-sac-a-dos`, à l'ancre `accessoires`) ; `ANCRES_DES_PAGES_ABSORBEES` mène à l'intertitre où se lit le contenu (`test/livres.test.mjs`, site construit).
- `livres.mjs#PAGES_RETIREES` : le Lexique, devenu des mots-clés (R183), `/regles/lexique/` et `/guide/lexique/` mènent au Glossaire, `/regles/glossaire/` (R190) (`adresseDeLaPageRetiree`).
- `PAGES_SUPPRIMEES` (R184 (9), R187 (1), R185 (6), `guide/la-montee-de-niveau` en 0122, `guide/fiche-classe` voulue par le propriétaire sur le site de dev) : 404 sans renvoi ; `verifierLePlan` arrête le build si l'une revient (une page nommée absente est seulement omise, R424 M1). Elle sort de `ANCIENNES_REGLES_AVANCEES`. Les tests comparent un segment d'adresse (`aPourSegment`), pas une sous-chaîne ; `livres.test.mjs` vérifie l'invariant (une page supprimée par le site est absente de la base courante, aucune page deux fois, aucune n'est dans `ANCIENNES_REGLES_AVANCEES`), pas une liste figée.
- La cible d'un renvoi peut être supprimée sur le site de dev (R185 (6)) ; `lib/pages-protegees.mjs` (seule source de la protection, skill `zone-edition-menus`) protège les pages des listes de `livres.mjs` : `PAGES_DE_LA_CREATION`, `PAR_OU_COMMENCER`, `PAGES_ABSORBEES`, `RUBRIQUES_SOUS_LA_PAGE`.
- `nav.mjs` n'importe pas `livres.mjs` : la 404 reçoit les renvois au build (`data-renvois`).
- Le texte de la base n'est réécrit ni au rendu ni à la modification (`test/markdown-edition.test.mjs`).
