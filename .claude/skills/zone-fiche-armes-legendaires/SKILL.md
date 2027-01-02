---
name: zone-fiche-armes-legendaires
description: "Fiche /fiche/, armes légendaires (R524, R525, R527) : lecture des textes d'un objet (lib/armes-legendaires.mjs), choix dans la liste des armes, arme d'origine, prise, nombre, dés, dégâts, solidité, amélioration. À charger avant de lire, modifier ou relire ces calculs, ces champs ou leurs tests."
paths: ["client/src/lib/armes-legendaires.mjs", "client/src/lib/fiche-armes-legendaires.mjs", "client/test/fiche-armes-legendaires*.test.mjs", "client/test/db-0206-*.test.mjs"]
user-invocable: false
---
# Fiche : armes légendaires

Armes et maîtrises communes : skill `zone-fiche-equipement`. La page de l'objet et son tag : skill `zone-objets-legendaires`. Table `personnage_arme` : skill `zone-fiches-base`. Classeur : skill `zone-fiche-tableur`. Détail : `docs/character-generator.md`, « Armes légendaires ».

## Choix du propriétaire
- Chaque arme légendaire porte le tag de sa famille et de son dé, et se choisit parmi les armes de la fiche (R524).
- Une arme unique (toutes sauf Champicer et Foudre étincelante) n'a que ce que sa page écrit : rien n'est pris à une arme ordinaire (ni mains, portée, types physiques, compétence, bonus ni effet) ; ce qui n'est pas écrit reste absent (R525).
- Champicer et Foudre étincelante modifient l'arme d'origine : elles en gardent le type d'arme, les types de dégâts et le dé, et aucun autre bonus (ni son « +N », matériau, amélioration, AP ignorés, effet ni solidité) (R525).
- Une arme légendaire ne s'améliore que par une seconde forme que le propriétaire n'a pas finalisée : d'ici là la fiche ne propose aucune amélioration, Champicer et Foudre étincelante comprises ; ne rien inventer de la forme ni de ses valeurs (R527).
- Le reste est un choix de l'équipe, pas ses mots (R524, R525 ; élément « au choix », aucun avertissement de magie ni d'alignement, Symbiose, reprise de la compétence, des mains et de la portée de l'arme d'origine quand la page ne les écrit pas) : questions LE1 et suivantes de `docs/sql/a-valider.md`, §22.

## Lecture au build
- `lib/fiche-regles.mjs` tire `regles.armes_legendaires` (une entrée par bloc choisissable, `id` « <page>#<rang> ») par `lib/armes-legendaires.mjs`, que la page ne charge jamais.
- Les textes de l'objet sont la seule source : rien n'est recopié en base, aucune arme du catalogue n'est lue. Une écriture non reconnue n'est jamais devinée (`non_lu`, citée parmi les non comptés).
- L'aide du champ « Dégâts » (`lib/edition-modele.mjs`) énonce les écritures comptées : elle change avec `lireLesDegats`.
- Mains : la case « Prise » (`lireLaPrise`, aussi « Une ou deux mains », « Bâtarde »), sinon le type écrit (`lireLesMainsDuType` : « bâtarde » ou « une ou deux mains » → `une_ou_deux`, « à deux mains », « à une main »).

## Moteur
- `armeDeLaLigne` rend `legendaire` et `origine`. Un lecteur de lignes d'armes compte les trois sortes : tester `arme_id` ou `arme_elementaire_id` seuls saute les légendaires (`idDArmeDeLaLigne`).
- Aucune arme légendaire n'a de composition (`materiauDeLaLigne` rend null ; champ grisé ; à l'import du classeur, une composition est non reprise).
- `armesApresChoix` : choisir une légendaire vide l'amélioration, et la composition (« effet en plus » reste) ; elle ne se règle pas (champ caché, résumé « effet en plus… ») ; remplacer une légendaire vide aussi celle qu'une ligne d'avant portait.
- Les lecteurs d'amélioration passent par `ameliorationDeLArme` (null pour une légendaire). `lib/fiche-format.mjs#sansPartiesRetirees` la vide à la lecture (page et service) ; à l'import du classeur elle est dite non reprise, comme la composition.
- Dés : ceux de la maîtrise (au moins le minimum écrit), puis ceux de l'arme, ajoutés après le plafond de R149. Bonus : le sien seul ; tant que l'arme d'origine demandée manque, pas de dégâts.
- Solidité : la seule valeur écrite ; sinon aucune, arme d'origine comprise.

## Page
- Libellés, champs et détail des dés : `lib/fiche-armes-legendaires.mjs` (pur), dessinés par `scripts/fiche.mjs`. Chaque champ porte `data-choix-cle` (choix à faire : skill `zone-fiche-tiroir`).
- Rien n'est choisi d'office (arme d'origine, prise, nombre). Une arme de monstre n'est jamais arme d'origine, ni proposée ni héritée de l'emplacement.
- Une arme que les règles ne proposent plus (forme retirée, tag de famille ou « Dégâts » vidés) reste dans l'emplacement, nommée, jusqu'à un autre choix (`armeLegendaireDisparue`), avec sa solidité du moment (`durabiliteAEcrire` rend la valeur enregistrée tant qu'elle ne se résout pas) ; ne jamais la dire disparue.

## Tests
`test/fiche-armes-legendaires.test.mjs` (lecture, moteur), `fiche-armes-legendaires-page`, `db-0206-armes-legendaires-sur-la-fiche`.
