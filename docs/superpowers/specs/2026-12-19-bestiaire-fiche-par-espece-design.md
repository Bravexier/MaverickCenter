# Bestiaire : une fiche par espèce, réglée par catégorie

Demande du propriétaire (2026-12-19) : « On a toujours 3 catégories Ennemi simple, mini boss et boss. Il serait mieux de regrouper les fiches et de pouvoir
avoir 3 boutons pour changer la fiche d'une catégorie à l'autre, à la manière dont sont faits les ennemis avec une échelle de puissance variable. De cette
manière dans le tableau, on a une ligne pour chaque espèce, on retire la colonne "nom" et la colonne "espèce" devient "nom". Cas spécifique de l'Ottar : il
faudra dans sa fiche choisir une liste parmi les différents Ottar. »

## Intention

Un tableau plus court (une ligne par espèce) ; on cherche une créature, puis on règle sa puissance dans sa fiche, comme on règle déjà l'échelle (EP).

## Ce qui existe (base du 2026-12-04, le site de dev fait foi)

- 144 espèces : 86 ont exactement une carte par catégorie ; 29 n'en ont qu'une ; 20 aucune (presque tous les Ottar).
- 9 espèces ont plusieurs cartes d'une même catégorie : Darvask (3 ennemis simples), Fulgurâme (3 ennemis simples), Golem de boue / de pain / de sel
  (I et II ennemis simples, III boss), Golem d'argile (II et III mini-boss), Potironcier (mage et Magicien, ennemis simples). Aucune espèce n'a plus de 3 cartes.
- Le nom de la carte change avec la catégorie (Blob bleu → Blob prune → Blob de l'Eau).
- Groupe Ottar (R64) : 22 espèces, 2 cartes (Presque-Ottar, Ottar Chariot, boss).

## Décisions du propriétaire

1. Une ligne par espèce ; une seule ligne « Ottar » pour le groupe. Colonnes : **Nom** (l'espèce, ou le groupe) | Type | Catégorie | EP | Lieux.
2. **Trois boutons fixes** Ennemi simple / Mini-boss / Boss dans la fiche ; une catégorie qui a plusieurs cartes affiche en plus **une liste** pour choisir la carte.
3. Ottar : une **liste des Ottar** dans la fiche.
4. **Approche 2 : une seule fiche fusionnée** par espèce, où chaque valeur propre à une carte porte sa carte, comme les valeurs par EP portent leur échelle
   (`data-eps`) ; et non une fiche qui empile les cartes actuelles.

## Approches considérées

1. Fiche d'espèce contenant les cartes actuelles inchangées, une barre de boutons en choisit une. Peu de code touché. *Écartée par le propriétaire.*
2. **Fiche fusionnée (retenue)** : un seul `article` par espèce ; l'en-tête, la partie espèce et le butin une fois ; chaque rubrique une fois (son titre), avec
   la valeur de chaque carte dedans, marquée de sa variante ; le choix montre la variante choisie par une règle CSS, comme `data-ep`.

## Conception

### Variantes

- Les cartes d'une espèce sont ses **variantes**, numérotées 1 à 3 dans l'ordre du doc (`monstre.rang`), sur toute l'espèce et non par catégorie
  (Golem de boue : I = 1, II = 2, III = 3 ; le bouton Ennemi simple choisit 1 et sa liste propose I et II). *Mon choix.*
- Groupe (Ottar) : chaque espèce du groupe est une **sous-fiche** (`data-sous-fiche`), dans l'ordre du doc ; chacune a ses propres variantes 1 à 3 (deux
  niveaux). Les sous-fiches se montrent par l'attribut `hidden`, posé par le script (pas de règle CSS par Ottar ; sans JavaScript, toutes visibles). Presque-Ottar
  et Ottar Chariot gardent leur carte dans leur propre sous-fiche ; les 20 autres n'ont que leur partie espèce et leur description. *Mon choix.*
- La fiche porte `data-variante="<n>"` ; un élément propre à une variante porte `data-variantes="<n>"`. Une règle CSS par variante (1 à 9)
  cache ce qui n'est pas de la variante choisie, à l'écran comme à l'impression (écart décidé à la revue : imprimer toutes les cartes mêlait leurs
  valeurs). Sans JavaScript : toutes les variantes, chaque valeur annoncée par le nom de sa carte.
- Choix par défaut (fonction pure, testée) : la variante de la catégorie cochée dans le filtre « Catégorie » s'il n'y en a qu'une, sinon l'ennemi simple,
  sinon la première catégorie qui existe ; dans une catégorie à plusieurs cartes, la première du doc. Une adresse de carte (`#monstre-<carte>`) choisit
  cette carte.

### Boutons et liste

- Trois boutons (`button`, `aria-pressed`), toujours présents ; une catégorie sans carte : bouton désactivé. Espèce sans carte : trois boutons désactivés.
- Catégorie à plusieurs cartes : son bouton choisit sa première carte et fait apparaître sous les boutons un `select` des cartes de cette catégorie (leurs noms).
- Ottar : un `select` des 22 Ottar au-dessus des boutons ; choisir un Ottar montre sa sous-fiche (sa description de créature, sa partie espèce, ses cartes).

### Ce qui est commun / propre à une variante

- Commun : nom de l'espèce (ou du groupe), type, alignement, EP, description de l'espèce (R65), partie espèce (lieu, complément, blocs), butin. La colonne
  du butin de la catégorie choisie est mise en avant (`est-sienne`, qui suit la variante).
- Propre à une variante : titre (le nom de la carte), badge de catégorie, description de la créature, portrait (`monstre.portrait`), curseur d'échelle
  (il dépend de la catégorie), note « variable », chaque valeur de rubrique, bloc des capacités.
- Rubriques : l'union des rubriques des variantes, dans l'ordre de la première variante qui les a ; clé = rubrique + occurrence (deux « Dégâts » restent deux
  lignes). Une rubrique absente d'une variante disparaît quand cette variante est choisie. Pas de fusion des textes identiques : chaque valeur garde son
  champ (`data-ed-lecture` de sa ligne `monstre_rubrique`). Une rubrique = un seul `dt` et un `dd` qui contient une valeur par variante qui l'a, chacune
  marquée `data-variantes`. *Mon choix.*
- Le trio santé/chakra/barrière (`btrio`) et les règles par EP (`data-eps`) restent valables à l'intérieur de chaque variante.

### Tableau

- Ligne d'espèce : Nom (lien vers la fiche), Type, Catégorie (les pastilles des catégories qui ont une carte), EP, Lieux. Compte : « N espèces · M cartes ».
- Facettes et tri par espèce : Catégorie = union des catégories ; EP = celles de l'espèce (l'échelle appartient à l'espèce, R377). La recherche lit toute la fiche (toutes les variantes).
- Ottar : facettes et recherche sur l'union de ses espèces.
- Ancre d'une ligne : `espece-<slug de l'identifiant d'espèce>` (`groupe-<slug>` pour l'Ottar), pour ne pas heurter l'ancre d'une carte qui porte le nom de
  son espèce (Archidémon). Les anciennes ancres `#monstre-<carte>` restent valides : la ligne liste les ancres de ses cartes, l'adresse ouvre la fiche sur
  cette carte. *Mon choix.*

### Pages par monstre (écran étroit)

- Les adresses ne changent pas (`cheminDeMonstre`, une par carte ou espèce sans carte) ; chaque page montre la fiche fusionnée avec sa carte choisie. Les
  boutons et les listes y sont des liens vers les pages des autres cartes (et des autres Ottar) ; « Même espèce » disparaît.
- Le lien du nom d'une ligne mène à la page de la variante par défaut ; celui de la ligne « Ottar », à la page du premier Ottar du doc (Presque-Ottar). *Mon choix.*

### Mode modification (site de dev)

- Les champs ne changent pas ; « carte ouverte » devient « fiche ouverte » : l'extension monte **toute** la fiche ouverte (toutes ses cartes et, d'un
  groupe, toutes ses espèces). Écart décidé au plan : monter la seule variante affichée demandait de suivre chaque changement de variante pour un gain
  faible (trois cartes au plus par espèce).
- Le service (`serveur/edition-bestiaire.mjs#lignesDuBestiaire`) rend désormais des **fiches d'espèce** : une carte créée ou supprimée refait la fiche de
  son espèce (et la ligne) ; une carte qui change d'espèce refait les deux fiches ; `ordre` devient l'ordre des espèces du doc (`monstre_espece.ordre`,
  un groupe à la place de sa première espèce). *Mon choix.*

## Non-objectifs

- Aucun changement de base, de règle ni de catégorie ; les 9 doublons restent tels quels.
- Créatures invoquées : inchangées.

## Laissé au plan

- Le détail de l'extension d'édition et du service (lecture de `src/scripts/edition/bestiaire.mjs`).
- Les tests HTML du site construit (`bestiaire-html`, `bestiaire-pages-html`) à adapter, et l'état de l'adresse (variante choisie).
