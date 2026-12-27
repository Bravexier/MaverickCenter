---
name: zone-fiche-dons
description: "Fiche /fiche/ : bonus des dons (table don_bonus, R502), permanents et du moment (R509), armes, sorts, zones du corps et dégâts reçus visés, choix d'un don, patte et bouclier qui frappent (R511), mécaniques lues dans le texte (R505 à R513). À charger avant de lire, modifier ou relire ces calculs ou leurs tests."
paths: ["client/src/lib/don-bonus.mjs", "client/src/lib/don-mecanique-texte.mjs", "client/test/aide-bonus-des-dons.mjs", "client/test/fiche-bonus-des-dons.test.mjs", "client/test/fiche-bonus-permanents.test.mjs", "client/test/fiche-bonus-du-moment.test.mjs", "client/test/fiche-choix-des-dons.test.mjs", "client/test/fiche-dons-a-mecanique.test.mjs", "client/test/fiche-dons-sorts-et-armes.test.mjs", "client/test/fiche-entrees-du-mage-bleu.test.mjs"]
user-invocable: false
---
# Fiche : bonus et mécaniques des dons

Noyau : skill `zone-fiche` (moteur `lib/fiche-moteur.mjs`). Saisie des bonus sur le site : skill `zone-edition`. Détail : `docs/character-generator.md`, « Bonus chiffrés des dons ».

## Quels dons comptent
- Dons de classe passifs, entrées obtenues par les dons « Variable » du Mage Bleu (`donsDeClasseComptes`, R505) et dons de race. D'une entrée, seuls ses bonus chiffrés et les phrases que lit `fiche-regles.mjs#entreeEcrite` comptent.
- Une donnée de `don_bonus` l'emporte (`aUnBonus`) sur la phrase du don pour la même cible, et, sur le don d'une ethnie, sur la colonne de l'ethnie (AP, vitesse) : rien ne compte deux fois.
- La progression suit le niveau de la classe du don, le niveau global pour un don de race (R110).

## Permanents et du moment
- Deux fonctions, jamais une seule. `bonusDesDons` : les permanents (ni posture, ni mesure, ni santé, ni chakra, ni premier coup). `bonusDuMomentDesDons` (R509, exception à R128) : santé perdue, chakra, moitié de la santé ou du chakra, posture, premier coup du tour, chacun avec sa `raison`.
- `attributsDe` rend `dons` et `donsDuMoment` à part : les seconds ne sont ni dans ses totaux ni dans l'export en tableur ; la page les ajoute et les nomme.
- `degatsDArmeDuMoment` : `total` reste le permanent, `moment: [{ nom, valeur }]` à part ; seul `texte` les réunit.
- Un sort préparé garde la posture de sa préparation (R115) et prend la santé et le chakra du moment.

## Ce qu'un bonus vise
- Armes (R507, `viseLArme`) : une famille, ou un genre (`contact`, `distance`, `legeres` = une compétence « Arme légère », `elementaires`), ou `choisie` = la famille que le joueur choisit (`choixDuDon`, `personnage_don_choix`). La condition `deux_armes` demande les armes 1 et 2 portées et ne vise qu’elles, jamais la ligne du bouclier qui frappe (`viseLArme`).
- Endroit du corps (`zone`, ou `choisie`, R510) : hors des totaux d'`attributsDe` ; `defenseDe` l'ajoute à la partie touchée, avec ou sans armure, et « Partie touchée » paraît alors même sans armure.
- Dégâts reçus (R508, `degats_subis`, `degats_magiques_subis`) : montants fixes à la toute fin de `degatsRecus`, avant l'arrondi, jamais sous 0 ; un coup annulé ou nul le reste. « Magiques » = tout coup qui a un élément. La case « Premier coup du tour » ne paraît que si `uneFoisParTour` n'est pas vide.
- Sorts : les dégâts qu'un don donne aux sorts : skill `zone-fiche-sorts`.

## Lu dans le texte (`lib/don-mecanique-texte.mjs`, jamais par le nom ni l'id : R165 (6))
- Barre d'âme ou de sang débloquée (R512) : `attributsDe` rend `quatriemeBarre` de la magie qui porte la ressource (son maximum, sa couleur), `don` la nomme.
- Coup de patte et ses dés en plus (R511, `coupDePatte`) : son dé seul, aucun bonus d'arme, derrière une arme de contact ; type selon `personnage.sexe`, les deux nommés sans lui ; « Pattagique » ajoute la magie innée (`element`).
- Bouclier compté comme une arme de pugilat (R511, `degatsDuBouclier`) : dégâts de Frappe, sa propre ligne, nul s'il est cassé ou incomplet ; son bonus n'est pas compté sur les armes.
- En Symbiose par un don (« Matérialiste », R505, R513), un « +N aux dégâts de X » de la magie de la Symbiose s'ajoute à toute arme ; celui d'une autre magie est dans `nonComptes`.
- Chakra de l'Omnittant (R345, `lib/chakra-texte.mjs`), affiché avec le passif : Tension dorée (+1 par 15 de chakra courant), condition « au dessus de N% » (strict). Le texte n'applique rien d'autre ; ce qui se calcule vient de `don_bonus`. Test : `chakra-texte`.

## Tests
`test/fiche-bonus-des-dons`, `fiche-bonus-permanents`, `fiche-bonus-du-moment`, `fiche-choix-des-dons`, `fiche-dons-a-mecanique`, `fiche-dons-sorts-et-armes`, `fiche-entrees-du-mage-bleu` ; `test/navigateur/fiche.test.mjs` pose ses propres bonus (`aide-bonus-des-dons.mjs#poserDesBonus`).
