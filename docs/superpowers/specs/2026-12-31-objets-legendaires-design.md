# Les objets légendaires : un onglet à eux dans « Le monde »

Disposition choisie par le propriétaire sur maquette le 2026-12-31 (« Liste A. », décision R523). Maquette cliquable (page privée) : https://claude.ai/artifact/JV5Nhq88z8TaEJwxVnzaKd,
pages « Liste et fiche », « Écrire le lore » et « Téléphone ». Elle fait foi pour l'apparence et les textes d'interface ; ce document dit comment le site la réalise.

## 1. But

Montrer les 22 objets du Google Doc « Armes légendaires » dans un seul onglet : leurs effets, leur Mode Super et leur lore, avec de quoi écrire le lore qui manque.

**Ce qui compte :** en ouvrant un objet, on lit d'abord ce qu'il fait en jeu. Un effet qui cite un don, une magie ou une règle le nomme par son mot-clé.

**Hors sujet :** ajouter, retirer ou réordonner un objet, une forme ou une phase depuis la page (cela passe par un lot de changements) ; relier un objet à la fiche de personnage (traité depuis par
`2027-01-01-armes-legendaires-sur-la-fiche-design.md`, R524) ;
le dessin d'un objet (lot suivant, par la galerie).

## 2. Ce que le propriétaire a décidé

Ses mots, dans l'ordre (R523) :
1. « Il faudra inclure tout ça, mais dans un onglet a part , et incluant le mode super . »
2. « Il faudra ranger ça dans un onglet a part dans le codex ('longlet du monde) et prévoir aussi un champ de saisie pour le lore »
3. « Liste A. »
4. « Et exemple pour 400 , Il faudra donner le nom du don avec mot clé et pas juste le texte. » et « Il faudra le préciser dans le tooltip si c'est pas déjà le cas » (infobulle : PR #769)

Annoncé au propriétaire avec la maquette, sans objection de sa part : le document l'emporte sur les valeurs du Codex ; Soir-matin, absent du document, est gardé ; seul un Créateur écrit le lore, les joueurs le
lisent ; l'entrée du menu s'appelle « Objets légendaires ».

## 3. Approches

| | Où vit un objet | Pour | Contre |
| --- | --- | --- | --- |
| **A (retenue)** | Sa page du Codex (`lore/<nom>`) garde le lore ; des tables portent ce qu'il fait en jeu, et la page prend un gabarit, comme une race ou une magie | L'éditeur de texte, les mots-clés, les adresses et la recherche existent déjà ; `{{excalibur}}` mène à la fiche | Une migration |
| B | Tout dans le texte de la page du Codex | Aucune migration | Ni écu, ni « Mode Super manquant » ; une faute de mise en forme casse la fiche |
| C | Une seule page qui échange les 22 fiches par un script | Rien ne se recharge | Page lourde ; l'éditeur modifie une page à la fois ; aucun objet n'a son adresse |

## 4. Données (migration 0203, structure seule)

Trois tables de contenu (`TABLES_DE_REGLES`), vides à la naissance. Les textes acceptent les mots-clés `{{…}}`. Toute colonne facultative vaut NULL quand elle est vide (`length > 0` sinon).

**`objet_legendaire`** : une ligne par objet.
- `page_id` : clé primaire, sa page du Codex (`REFERENCES page(id)`, `GLOB 'lore/?*'`). Le nom, l'adresse et le lore sont ceux de la page (`page.titre`, `page.corps_md`) : rien n'est recopié.
- `categorie` : `arme` ou `autre`.
- `figure` : le dessin propre de l'écu, facultatif : `epee`, `champignon`, `baton`, `batons`, `gemme`. Sans lui, l'écu ne montre que ses magies.
- `arme_origine` : la légende du choix de l'arme d'origine (« Choisir l'arme en argent d'origine »), facultative. Remplie, la fiche propose les armes du site. Le propriétaire le demande dans son document, au sujet de Champicer :
  « il va être nécessaire de déterminé ce uq'elle était à la base, ça peut changer ses dégâts et son type de dégâts ».
- `lore_origine`, `lore_rarete`, `lore_statut` : les trois lignes en tête du lore, facultatives.
- `mode_super_effet`, `mode_super_apparence` : facultatifs. Sans effet, le Mode Super de l'objet est « à écrire ».
- `illustration` (migration `0204`) : le dessin de l'objet, facultatif, l'identifiant d'une image de la galerie (`illustration:<16 chiffres hexadécimaux>`) — jamais son titre, que deux images peuvent partager. Posée par un lot de
- `objet_legendaire_bloc.famille_id` et `arme_id` (migration `0205`, R524) : la famille d'arme du bloc (dé et maîtrise, modifiable par le tag de la fiche) et l'arme de base du catalogue (posée par un lot, sans champ sur le site) ; conception : `2027-01-01-armes-legendaires-sur-la-fiche-design.md`.
  changements, comme `figure` : pas de champ sur le site.

**`objet_legendaire_magie`** (`page_id`, `rang`, `magie_id`) : les magies de l'objet, dans l'ordre de ses écus ; clé `(page_id, rang)`, une magie une seule fois par objet, index sur `magie_id`.

**`objet_legendaire_bloc`** (`page_id`, `rang`, …) : ce que fait l'objet, en blocs. Le bloc de rang 1 est l'objet lui-même, sans titre ; les suivants ont un `titre` : une forme (Saturio), une phase
(Phase I — Le Réveil), une liste (les gemmes-étoiles).
- `mode_super` (0 ou 1) : la forme que l'objet prend en Mode Super (Concordia), montrée dans l'encart du Mode Super.
- Les caractéristiques, toutes facultatives, dans l'ordre de la fiche : `degats`, `bonus`, `solidite`, `competence` (codes `arme-lourde`, `arme-legere`, `les-deux`), `magie_requise`, `element`
  (« Tape dans l'élément »), `alignement`, `prise`, `bouclier`, `poids` ; et `type_objet`, sous le nom.
- `texte` : les effets, une puce « - » par ligne, ou des paragraphes (type `texte` de l'édition).

Pourquoi un bloc plutôt que des colonnes sur l'objet : une forme de Concordia a les mêmes caractéristiques que l'objet. Une seule table les porte, un seul rendu les montre.

Les valeurs restent des textes, telles que le document les écrit (« +10 à une main, +15 à deux mains »). Aucun nombre n'est calculé.

`mode_super_objet` (l'ancienne liste, que la page « Mode Super » montre aussi dans son texte) ne change pas dans ce lot.

## 5. Service

- `lib/edition-modele.mjs#TABLES` : les colonnes de `objet_legendaire` (sauf `categorie` et `figure`) et de `objet_legendaire_bloc` (sauf `mode_super`) se modifient par l'opération « modifier », sans opération nouvelle. Libellés de
  champ : ceux de la maquette. `titre` d'un bloc est requis, et refusé au bloc de rang 1.
- `/api/v1/` : une ressource « Objets légendaires », et sous elle ses magies (lecture) et ses blocs (lecture, PATCH).
- Supprimer la page d'un objet emporte ses lignes (`serveur/edition-suppression-page.mjs`), avec retour par l'annulation.
- Les tables entrent dans tous les registres qu'une table de règles demande : modèle, le commit a5958c72 (R521, `race_mensuration`).

## 6. Pages

**La fiche** : `/lore/<nom>/`, adresse inchangée. Une page du Codex qui a une ligne dans `objet_legendaire` prend le gabarit des objets (`pages/[type]/[slug].astro`, comme `magie`, `race` et `classe`) ; les autres ne
changent pas. À gauche la liste, à droite la fiche, dans l'ordre de la maquette :
1. écu, nom, type ;
2. caractéristiques remplies, dans l'ordre : Dégâts, Bonus, Solidité, Compétence, Bouclier, Poids, Magie requise, Tape dans l'élément, Prise, Alignement obligatoire ;
3. l'arme d'origine, si `arme_origine` est remplie : la liste des armes du site par famille (`arme_famille.maitrisable`, hors armes de monstres), puis Dé, Type de dégâts et Portée de l'arme choisie. Le choix ne s'enregistre pas ;
4. effets, puis les blocs suivants : une **carte** quand le bloc a une caractéristique (Saturio, Barthélemy), avec l'écu des magies que cite sa `magie_requise` ; une **étape** d'une frise verticale quand il n'en a aucune (les
   phases de Soléone) ;
5. encart du Mode Super : effet, apparence, forme propre au Mode Super, et « Règles du Mode Super » à déplier ; sans effet, l'encart est en pointillés, écu éteint : « Pas encore d'effet écrit pour cet objet. » ;
6. lore : Origine, Rareté, Statut, puis le texte de la page, replié s'il est long (« Lire tout le lore »).

**Le dessin** : une fiche dont l'objet a une `illustration` porte une figure cachée, à droite de l'en-tête, des caractéristiques et des effets. Le script `scripts/objets-illustration.mjs` lit `GET /api/galerie/` et la montre une fois
l'image chargée, recadrée au centre (6,5 × 23 rem, soit 104 × 368 px ; 3,875 × 14,75 rem au téléphone, les tailles de la maquette), son fond blanc effacé à l'affichage (filtre SVG, contour rogné d'un demi-pixel puis adouci pour ne laisser aucun liseré ; le fichier de l'artiste intact), avec une lueur de la couleur de la fiche. Légende : « Dessin d'Aela »
(« de » devant une consonne) ; artiste inconnu ou image par IA : le texte du tag de la galerie. Image absente, retirée, floutée, illisible, ou sans service (version portable, où le script est un module vide) : la figure reste
cachée et le texte a toute la largeur. Rien n'est lu à la fabrication : la galerie est propre à chaque site.

Sur la fiche, le nom de l'objet est le `<h1>` ; « Objets légendaires » le surmonte, avec la phrase d'introduction. À `/objets-legendaires/`, c'est l'inverse : la rubrique est le `<h1>`, l'objet montré un `<h2>`.
L'introduction (« Quinze armes et sept autres objets : leurs effets, leur Mode Super et leur lore. ») compte les objets de la base.

**L'onglet** : `/objets-legendaires/`. La liste et, à droite, la fiche du premier objet : le même composant, modifiable de la même façon. Sans aucun objet : « Aucun objet pour l'instant. »

**La liste** : deux groupes, « Armes » et « Autres », chacun avec son compte ; dans chacun, l'ordre alphabétique du site. Une ligne = l'écu et le nom, lien vers la fiche ; l'objet ouvert est marqué (`aria-current`).
- La recherche porte sur le nom, le type, les magies, les effets et le Mode Super, sans accent ni casse. Le texte cherché et le filtre passent dans l'adresse (`?q=`, `?filtre=`) et suivent d'une fiche à l'autre :
  rien n'est gardé dans le navigateur.
- Un Créateur voit en plus « Lore à écrire » et « Mode Super manquant », avec leur compte, qui filtrent la liste, et un crayon sur les objets sans lore.

**L'écu** : un SVG par objet, fabriqué au build comme ceux des magies (`lib/ecus.mjs`, `pages/ecus/`). Une magie : écu plein. Deux : parti. Quatre : écartelé. Les autres nombres : un secteur par magie autour de la `figure`. Sans magie :
la figure sur son champ, ou l'écu neutre. Les symboles des magies sont ceux du site. Les deux couleurs de la fiche (fond, halo, bord du Mode Super) sont celles de sa figure ; sans figure, celles de ses deux premières magies,
lues dans la palette du site ; sans magie ni figure, le bronze.

**Téléphone** : `/objets-legendaires/` ne montre que la liste, `/lore/<nom>/` que la fiche, avec « Tous les objets » pour revenir. Tout tient à 390 px sans défilement de côté.

**Un effet** : « Titre : suite » garde son titre en gras ; une puce dont le titre nomme une magie porte l'écu de cette magie à la place du losange. Une suite d'au moins huit puces à titre (les gemmes) passe sur deux colonnes, titre à gauche et valeur à droite, avec l'écu de la magie que nomme le titre (« Sang/Grenat ») ou, à
défaut, un losange ; les puces avant et après gardent toute la largeur. Un seul module rend ces textes, pour la page et pour le mode modification.

**Typographie** : apostrophe courbe dans les titres, espace insécable entre un nombre et son mot, première lettre d'une caractéristique en capitale (à l'affichage seulement : le texte enregistré ne change pas).

**Le menu** : « Objets légendaires » après « Factions », avec « Armes » et « Autres » en sous-entrées si le mécanisme des sous-entrées le permet sans cas particulier. L'entrée est la courante sur la fiche d'un objet
(`entree` de `layouts/Base.astro`).

**Les règles du Mode Super** viennent de la page `guide/liste-des-effets-mode-super`, sans sa partie « Objets » : jamais une copie dans le code. « +10 aux dégâts physiques » se lit dans `regle_constante`
(`mode_super.bonus_degats_physiques`, posée par le lot de contenu) ; sans cette ligne, rien ne s'affiche.

**La recherche du site** trouve un objet par ses effets et son Mode Super, comme par son lore.

## 7. Écrire le lore

- C'est le texte de la page, dans l'éditeur existant (`scripts/edition/guide.mjs`), avec sa barre d'outils et le bouton « Enregistrer » du site.
- Un Créateur voit « Modifier le lore », ou « Écrire le lore » s'il n'y en a pas : le bouton passe la page en mode modification et place le curseur dans le texte.
- **Pas de lore** : le texte de la page est vide ou vaut « À compléter. » (`A_COMPLETER`). Un joueur lit « Pas encore de lore pour cet objet. » À l'écriture, ce texte d'attente s'efface et le champ dit
  « Écrire ici le lore de <nom>. » La surcouche des lignes en attente ne pose pas ce texte d'attente à la place du champ vide (`data-obj-attente`,
  `lib/markdown-edition.mjs#etatDuTexte`) : l'invite et son bouton restent.
- « Ajouter une partie » : cinq boutons posent un titre à la fin du texte — Présentation, Histoire et création, Apparence, Utilisation et Symbolique, Rareté et Héritage. Ce sont les parties des pages du Codex ; celles que le
  texte a déjà ne sont pas proposées.
- Origine, Rareté, Statut et toutes les caractéristiques se modifient sur place. Une case vide ne se voit qu'en mode modification (modèle : l'encart « Informations générales » d'une race, R521).

## 8. Ce qui diffère de la maquette

- Choisir un objet ouvre sa page au lieu d'échanger la fiche sur place : même aspect, et chaque objet a son adresse.
- L'enregistrement passe par le crayon et le bouton « Enregistrer » du site, pour toute la page, au lieu de deux boutons sous le champ.
- L'infobulle de « Rage » s'intitule « Rage (Martiale) », le libellé du mot-clé (R233 (9)).
- Le dessin d'Excalibur (lot suivant, migration `0204`) n'apparaît qu'une fois la galerie lue : le texte à sa gauche se resserre alors.

## 9. Contenu, après la mise en ligne

Un lot de changements déposé sur le site de dev, **après l'accord du propriétaire** :
- les 22 objets, leurs magies et leurs blocs, mots-clés compris ;
- les huit pages qui manquent, avec leur mot-clé (type « Objet légendaire ») et « À compléter. » pour lore : Absolvence, Anneau du Crépuscule, Astérial, Bouclier Miroir, Concordia, L’Entredeux, Soléone, Tissu Éclatant ;
- pour les 14 pages existantes : les lignes Type, Origine, Rareté et Statut et la partie « Fonctionnement » quittent le texte, puisque la fiche les porte. Les deux lignes que le document ne reprend ni ne contredit passent sur la
  fiche telles quelles (Champicer : la forme supérieure ; Excalibur : « Casse-barrière ») ; les serments que le document ne cite pas restent dans le lore. R443 n'est pas touchée : les bâtons légendaires gardent leurs sorts ;
- `mode_super.bonus_degats_physiques`, et la partie « Objets » de la page « Mode Super » remplacée par un renvoi vers l'onglet (mot-clé « Objets légendaires »).

Les effets du Mode Super viennent de la feuille du propriétaire, plus récente que la liste du site. Quatre anciens effets n'y sont plus et quittent donc le site : l'infection de Champicer, le lancer de sel de Selcalibur, l'initiative
réduite par Foudre étincelante, le sort un cran au-dessus de la Super Gemme. `mode_super_objet` les garde.

## 10. Contrôles

- Tests : lecture des tables, écu (une, deux, quatre, sept magies, sans magie, avec figure), découpe d'un effet, carte ou étape, choix de l'arme d'origine, « pas de lore », filtres, modification d'une colonne de chaque table et refus, suppression d'une page, rendu de la fiche et de la liste (site construit, table vide et
  table remplie d'objets d'essai). Aucun texte du contenu n'est figé.
- Regardé sur une copie de l'extrait remplie par le lot du § 9 : 400, Excalibur, Champicer, Astérial, Concordia, Soléone, Super Gemme, Bouclier Miroir ; 1 440 et 390 px ; lecture et modification ; joueur et Créateur.
