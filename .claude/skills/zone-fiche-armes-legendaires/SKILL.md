---
name: zone-fiche-armes-legendaires
description: "Fiche /fiche/, armes légendaires (R524) : lecture des textes d'un objet (lib/armes-legendaires.mjs), choix dans la liste des armes, arme d'origine, prise, nombre, dés, dégâts, solidité, composition. À charger avant de lire, modifier ou relire ces calculs, ces champs ou leurs tests."
paths: ["client/src/lib/armes-legendaires.mjs", "client/src/lib/fiche-armes-legendaires.mjs", "client/test/fiche-armes-legendaires*.test.mjs", "client/test/db-0206-*.test.mjs"]
user-invocable: false
---
# Fiche : armes légendaires

Armes et maîtrises communes : skill `zone-fiche-equipement`. La page de l'objet et son tag : skill `zone-objets-legendaires`. Table `personnage_arme` : skill `zone-fiches-base`. Classeur : skill `zone-fiche-tableur`. Détail : `docs/character-generator.md`, « Armes légendaires ».

## Choix du propriétaire (R524)
Chaque arme légendaire porte le tag de sa famille et de son dé, et se choisit parmi les armes de la fiche. Le reste de la règle (bonus écrit, valeurs reprises de l'arme de base, élément « au choix », aucun avertissement de magie ni d'alignement, Symbiose) est un choix de l'équipe, pas ses mots : questions LE1 et suivantes de `docs/sql/a-valider.md`, §22.

## Lecture au build
- `lib/fiche-regles.mjs` tire `regles.armes_legendaires` (une entrée par bloc choisissable, `id` « <page>#<rang> ») par `lib/armes-legendaires.mjs`, que la page ne charge jamais.
- Les textes de l'objet sont la seule source : rien n'est recopié en base. Une écriture non reconnue n'est jamais devinée (`non_lu`, citée parmi les non comptés).
- L'aide du champ « Dégâts » (`lib/edition-modele.mjs`) énonce les écritures comptées : elle change avec `lireLesDegats`.
- L'arme de base (`arme_id`) ne donne que ce que le bloc n'écrit pas (mains, portée, types physiques, compétence), et seulement si elle est de sa famille ; ni bonus ni effet.

## Moteur
- `armeDeLaLigne` rend `legendaire` et `origine`. Un lecteur de lignes d'armes compte les trois sortes : tester `arme_id` ou `arme_elementaire_id` seuls saute les légendaires (`idDArmeDeLaLigne`).
- Le matériau se lit par `materiauDeLaLigne` seulement : le matériau imposé (argent de Champicer) vient des règles et n'est jamais enregistré dans la fiche.
- Dés : ceux de la maîtrise (au moins le minimum écrit), puis ceux de l'arme, ajoutés après le plafond de R149. Avec une arme d'origine, son bonus et le bonus légendaire sur deux lignes ; tant qu'elle manque, pas de dégâts.
- Solidité : la valeur écrite et les crans de l'amélioration, sans le matériau ; sinon celle de l'arme d'origine ; sinon aucune.

## Page
- Libellés, champs et détail des dés : `lib/fiche-armes-legendaires.mjs` (pur), dessinés par `scripts/fiche.mjs`. Chaque champ porte `data-choix-cle` (choix à faire : skill `zone-fiche-tiroir`).
- Rien n'est choisi d'office (arme d'origine, prise, nombre). Une arme de monstre n'est jamais arme d'origine, ni proposée ni héritée de l'emplacement.
- Une arme que les règles ne proposent plus (forme retirée, tag de famille ou « Dégâts » vidés) reste dans l'emplacement, nommée, jusqu'à un autre choix (`armeLegendaireDisparue`), avec sa solidité du moment (`durabiliteAEcrire` rend la valeur enregistrée tant qu'elle ne se résout pas) ; ne jamais la dire disparue.

## Tests
`test/fiche-armes-legendaires.test.mjs` (lecture, moteur), `fiche-armes-legendaires-page`, `db-0206-armes-legendaires-sur-la-fiche`.
