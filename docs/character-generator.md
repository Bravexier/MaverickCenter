# Fiche de personnage

Deux pages (demande du propriétaire), branchées sur le service des personnages ([`serveur.md`](serveur.md)) :

| Page | Rôle | Fichiers |
| --- | --- | --- |
| `/fiche/` (et `/fiche/?id=<id>`) | **Créer et modifier** un prétiré, sur le même écran | `client/src/pages/fiche/index.astro`, `src/scripts/fiche.mjs`, `styles/fiche/fiche.css` |
| `/personnages/` | **Rechercher** les personnages : filtres, puis une liste (portrait, nom, race, magies, niveau) triée par la colonne choisie, chaque ligne étant le lien vers la fiche | `client/src/pages/personnages.astro`, `src/scripts/personnages.mjs`, `lib/personnages-liste.mjs` |

L'ancienne adresse `/generateur/` mène à `/fiche/` (page 404, `lib/nav.mjs#nouvelleAdresse`). Le générateur n'a pas d'entrée au menu (R319 (6),
jusqu'à E8) : on y arrive par « Personnages prétirés » (`/personnages/#pretires`, la section Prétirés, R320 (4) ; rubrique Personnages, R385 : chaque ligne mène à `/fiche/?id=…`) et par l'onglet « Fiche de personnage »
des Règles ; sa page ouvre tout de même la rubrique Personnages (`autres` de `lib/nav.mjs`).

## La page `/fiche/`

La fiche est rangée en un **bandeau** et **cinq onglets** (avant le 2026-12-05 : quatre zones empilées, maquette du 2026-10-11) ; le bandeau et chaque
onglet gardent la couleur d'une partie du guide pour leurs accents (la classe de sa partie, `.couleur-partie-<id>`,
posée par la page : `docs/content-guide.md`, « Couleurs du site : la palette en classes »), et chaque bloc le cadre aux couleurs des magies :

Depuis la **refonte visuelle du 2026-12-05** (maquette validée par le propriétaire ; aucun calcul, aucune règle, aucun format enregistré ni aucune API ne
change), la page n'empile plus quatre zones : un **bandeau** toujours visible, puis **cinq onglets** (quatre à la refonte, « Notes » depuis R474 ; `components/Onglets.astro`, rôles ARIA et clavier ;
l'ancre de l'onglet choisi s'écrit dans l'adresse, et un lien vers un élément d'un panneau fermé ouvre son onglet). Un panneau fermé reste dans la page : ses
éléments se calculent comme avant ; sans JavaScript et à l'impression, les panneaux se suivent. Chaque onglet tient dans environ 1440×900 sans défilement de page
pour un personnage courant.

- **Bandeau** : à gauche le **portrait** cerclé et le **médaillon du niveau**, le nom, le surnom, le lieu d'origine et le métier en petit, les pastilles de race,
  d'ethnie, de magie, de classe et spécialité et d'alignement (copies de celles des menus de l'onglet « Identité » : `construireBandeau`, rien n'y est calculé) ;
  à droite les **attributs** (santé, barrière, chakra, 4ᵉ barre, corruption) en cartes avec leur curseur ; sur sa **2ᵉ ligne** (demande du propriétaire du
  2026-10-29 : « Dans la tuile des attributs, je veux que tu rajoute une 2em ligne où tu y déplacera : les AP / AM / Vitesse et initiative , ainsi que
  l'interface pour les dégâts reçu. », gardée à la refonte) l'AP, l'AM, l'initiative, les vitesses et les **dégâts reçus**.
  **Resserré** (demande du propriétaire du 2026-12-05 : « Le bandeau est trop haut ») : le portrait à gauche sur deux lignes ; en haut le nom, le sous-titre
  et les pastilles sur la même ligne ; dessous les attributs, puis les cinq tuiles AP, AM, initiative, vitesse, nage à droite de la corruption (écran d'au
  moins 88rem ; en deçà, sur leur propre ligne) ; les dégâts reçus sur toute la largeur.
  Il reste **collé sous la barre d'enregistrement** quand on fait défiler (demande du propriétaire du 2026-12-05), sur un écran d'au moins 48rem de large et
  40rem de haut, jamais à l'impression : `collerLeBandeau` mesure la barre et le bandeau (`--fiche-hauteur-barre`, `--fiche-hauteur-bandeau`), qui placent
  le bandeau et règlent la marge de défilement des blocs.
- **Sous-onglet retenu** (même demande) : « En jeu » rouvre le dernier sous-onglet choisi (Armes, Sorts, Actions, Passifs), gardé dans le stockage local
  (`fiche:sous-onglet`, déclaré sur la page Confidentialité ; `retenirLeSousOnglet`) ; une ancre dans l'adresse l'emporte. Test : `fiche-onglets`.
1. **En jeu** : trois colonnes. Les **caractéristiques et compétences** ; un cadre à **sous-onglets Armes · Sorts · Actions · Passifs** (les actions puis les
   passifs : décision R173 ; les armes, avec leur **solidité**, ne sont plus à côté des caractéristiques mais dans leur sous-onglet : le choix du propriétaire du
   2026-10-23 « Garder l'armes visibles à coté des caractéristiques comme avant » est remplacé par la maquette de la refonte) avec la **ceinture** dessous ; les
   **postures** et le Mode Hyper. Les **maîtrises d'armes** sont dans le cadre « Choix » de l'onglet « Progression » (demande du 2026-10-23).
2. **Équipement** : l'armure, le bouclier, les résistances et faiblesses · les accessoires, la bourse · le sac (**inventaire** ; demande du 2026-10-17), puis, sur
   toute la largeur, **« Préparer les sorts »** (le tableau des emplacements, ci-dessous « Sorts »).
3. **Identité** : le portrait (recadrable) et l'**alignement** · le nom, le surnom, le « Sexe » (vide, F ou M, R511), le lieu d'origine, le métier, le dieu inné et les
   **dieux choisis** (R478) · race, ethnie, magies (et leurs
   spécialisations), case **« Bi-classé »**, classe(s) et spécialités (menus déroulants et pastilles).
   **Dieux choisis** (R478) : une liste du navigateur par dieu, dans l'ordre choisi (`dieux` : `[{ dieu_id, rang }]` ; liste vide = rien choisi). « + », à
   côté de la dernière, ajoute une ligne ; « ✕ » retire un dieu. Ni doublon (un dieu choisi manque aux autres listes) ni maximum ; aucun calcul n'en
   dépend. « Pas de Dieu choisi », « Agnostique », « Athée » et « Ni Dieu Ni Maître » restent seuls (`lib/dieux-seuls.mjs`, lu aussi par le service) : pas de
   « + », et les choisir retire les autres dieux (au clavier, ils reviennent tant que le focus n'a pas quitté la ligne). Le dieu inné ne change pas.
   **Biographie** (R479, `#etape-biographie`), en bas de l'onglet sur toute la largeur (`scripts/fiche-biographie.mjs`, format : `lib/biographie.mjs` ;
   zone de saisie et HTML collé lus par `lib/biographie-arbre.mjs`) : titres, sous-titres, gras, italique, souligné, listes, citation, séparation et images
   (à gauche, au centre, à droite ; trois tailles), saisis dans la mise en forme avec la barre d'outils ou Ctrl+B, I, U. Un collage garde titres, gras, italique,
   souligné et listes ; polices, couleurs, liens et images extérieures sont perdus. Une image demande « artiste ou IA » (R446), arrive dans la galerie (R447) et
   est déposée à l'enregistrement, avant la biographie (fiche neuve : la fiche, les images, puis la biographie). La jauge « Page remplie : N % » mesure une
   page A4 aux marges de 2 cm (17 × 25,7 cm), corps de 11 pt, dans un gabarit caché : même valeur sur tout écran. Au-delà de 100 %, ou hors des limites du
   service, la biographie n'est pas envoyée : la saisie reste, le reste de la fiche s'enregistre. Environ 3 900 à 4 500 caractères de texte courant tiennent sur
   la page (selon les paragraphes) : la jauge arrête avant les 6 000 caractères. Une image floutée dans la galerie l'est ici jusqu'au clic (R452), même retirée de la galerie. Une image revenue dans la
   saisie (Ctrl+Z après un enregistrement, fiche rechargée) est redéposée si la page l'a encore et que la galerie ne l'a pas supprimée (R449) ; sinon elle est
   retirée de la saisie, et un message le dit. La
   biographie s'imprime avec la fiche, sans barre d'outils ; elle n'est pas dans le tableur (dit dans la fenêtre « Télécharger »), et un classeur importé en
   mise à jour ne l'efface pas. Un prétiré en lecture seule la montre sans la modifier.
4. **Progression** : la jauge d'XP et les gains de niveau · **Choix** (ce que donne le métier et ses choix, le +1 d'une magie au choix,
   la spécialité, les dons de classe à choisir, ce que donnent la race et les magies ; dessous, les **maîtrises d'armes** : « La partie maitrise d'arme vont
   déscendre dans l'encart des "choix" », 2026-10-23) · l'**entraînement** (« Le tableau d'entrainement devrait être dans un onglet à part à coté des choix. »,
   2026-10-29 ; `#etape-entrainement`), les **événements**. L'onglet « Progression » porte la pastille **« N choix »**, visible seulement s'il reste des
   choix à faire (`pastilleDesChoix`, même calcul que `choixEnAttente`). Le **contrôle des règles** n'est dans aucun onglet : il est en ligne au-dessus du bandeau
   (« Contrôle », ci-dessous).
5. **Notes** (R474) : les notes seules, sur toute la largeur, dans un cadre qui grandit avec le texte (`.champ-extensible`) ; du texte simple, il part dans la
   case NOTE du tableur. Le lien « Voir les notes » de la bannière des retraits (R42) ouvre cet onglet.

La page prend plus de largeur que les autres (100rem au plus) ; sur un écran étroit, les colonnes d'un onglet passent l'une sous l'autre. Le panneau d'un menu déroulant
s'étend sur toute sa rangée de menus. **Compacte** (demandes du propriétaire) : pas de lien vers le guide ;
race, ethnie, magies innée et acquise, classes et spécialités sont des **menus déroulants** (`<details class="choix">` : fermé, le choix fait ; ouvert, les
**pastilles** dans les couleurs de `/races/`, `/magies/`, `/classes/` (leurs classes de la palette, ci-dessous), celles que les règles ferment grisées ; un choix, un clic ailleurs ou Échap le
referme) ; les **tuiles de choix ont une infobulle** avec leur
description (demande du propriétaire du 2026-10-29 : « les tuiles de choix de classe / dons […] devraient avoir une infobulle avec leur description »),
au survol et au focus du clavier, le texte de la base tel qu'écrit, sans lien : une classe, sa `description` (`infobulleDeClasse`) ; une spécialité, dans le
menu de l'identité et dans l'onglet « Choix », sa `description`, sinon l'effet de son cartouche (choix du propriétaire ; sans l'un ni l'autre, aucune :
`infobulleDeSpecialite`, la seule fonction de ce choix) ; une option des « Dons de classe à choisir », le texte de son don, son type et sa précision
d'abord (« Actif (1 fois/combat) », `infobulleDuDonAChoisir`, `texteDuDon`) ; sous la raison d'un refus ou d'un verrou quand il y en a une ; les caractéristiques sont des **curseurs** bornés par la race, à 1 (le minimum) par défaut, jamais vides (`caracteristiquesCompletes`), et le
naturel des compétences un curseur (jusqu'au maximum du niveau ; l'**acquis** n'est plus un curseur : le nombre calculé, son détail en infobulle, décision
R104). Un **clic droit**
sur un curseur (ou Entrée) le remplace par une case de saisie : le nombre tapé est ramené au maximum au-dessus, au minimum en dessous (`borner`) ; Échap
abandonne. L'infobulle de chaque curseur le dit (demande du propriétaire du 2026-12-26 : `AIDE_DE_SAISIE`).

**Listes avec infobulles** (demande du propriétaire : « Il faudrai également une infobulle au survol des choix pour voir ce qu'ils apportent. » ; réponses
« Liste personnalisée (Recommandé) » et « Métier + sorts, armes élémentaires, armures ») : les menus dont les options ont un texte en base sont des
**listes dessinées par le site** (`src/scripts/liste-choix.mjs#listeDeChoix`) — le **métier**, les **sorts** des emplacements, le **sort préparé**, le sort
d'un **livre** de l'entraînement (des sorts aussi), les **armes 1 et 2** (toute la liste : catalogue et armes élémentaires) et l'**armure** ; « Dieu
choisi » et les autres menus restent des menus du navigateur (aucune description en base). Fermée, la liste a l'aspect du menu qu'elle remplace (la couleur
du choix, `aria-invalid`, grisée quand il n'y a rien à choisir) ; ouverte, ses groupes et ses options, chacune sur la couleur de sa magie comme avant, et
**l'infobulle du site** à côté de l'option, au survol et à l'option active du clavier (pas au toucher, où un appui choisit) : les textes de la base tels
qu'écrits, une ligne par champ, un champ vide omis, aucune infobulle sans texte (`lib/fiche-moteur.mjs`) :
- un métier, `infobulleDeMetier` : « Bonus », « Artisanat possible », « Équipement supplémentaire possible », « Avantage possible » (les colonnes de
  `/metiers/`, `regles.metiers[].apport`) ;
- un sort, `infobulleDeSort` : « Feu, NPM 1 », puis « Type », « Coût », « Coût secondaire », « Portée », « Zone », « D/S », « Effets », « Remarque »
  tels qu'écrits, « (+1/NM) » compris ;
- une arme élémentaire, `infobulleDArmeElementaire` : « Arme élémentaire : Feu », puis son effet tel que la fiche l'écrit sous la liste (capacité,
  effet du tableau) ; une arme du catalogue, `infobulleDArme` : « Effet » tel qu'écrit (`regles.armes[].effet` ; réponse du propriétaire :
  « Oui, l'ajouter », « Chaque arme du catalogue montre son effet au survol, texte de la base tel qu'écrit »), aucune infobulle sans effet ;
- une armure de base, `infobulleDArmure` (son nom, son AP et son AM sont dans l'option, son poids dans le groupe) : « Solidité » (« 5 uni »),
  « Résistance », « Faiblesse » (« ×2 Frappe »), « Effet » (`regles.armures[].effet`, montré, jamais lu par un calcul) ; une armure élémentaire,
  `infobulleDArmureElementaire` : « Feu : armure élémentaire », puis ses effets.

Le `<select>` reste dans la page, caché, et garde la valeur : la fiche le lit, le pose et écoute son `input` et son `change` comme avant (enregistrement,
tableur, contrôles inchangés). Au clavier (motif WAI-ARIA d'une liste déroulante, l'option active a le focus réel : `components/Infobulles.astro` n'ouvre
au clavier que la bulle de l'élément qui a le focus) : sur le bouton, Entrée, Espace, ↓, ↑, Alt+↓, Début, Fin ou une lettre ouvrent la liste ; dans la
liste, ↓ ↑ Début Fin et les pages déplacent, une lettre (ou quelques-unes à la suite) saute à l'option qui commence par elles (`lib/liste-choix.mjs`),
Entrée, Espace ou Alt+↑ choisissent, Tab choisit et passe au champ suivant, Échap ferme sans rien changer et rend le focus au bouton ; une liste que la
fiche refait après le choix (le tableau des sorts, le bloc de l'armure) rend le focus au nouveau bouton. La liste ouverte est en position fixe sous le
bouton (au-dessus quand la place manque), bornée à l'écran, téléphone compris, et défile en elle-même ; un clic ailleurs la ferme. Tests :
`test/liste-choix.test.mjs`, `test/liste-choix-script.test.mjs` (le script sur un faux document), `test/fiche-listes-infobulles.test.mjs`.

- **Portrait** (migration `0031-fiche-zones`) : « Choisir une image » ouvre le **recadrage** (un cadre carré où l'image se déplace au doigt, à la souris ou aux
  flèches ; un curseur ou la molette zoome de 1 à 4) ; la fiche garde l'image, réduite à 600 000 pixels et sous 700 000 caractères en data URL
  (`personnage_portrait.image` depuis la migration 0183, `portrait` dans le JSON), et son cadrage (`personnage_portrait.x`, `y`, `zoom` ; `portrait_x`, `portrait_y`, `portrait_zoom` dans le JSON) : « Modifier » rouvre l'image d'origine, « ✕ » revient au logo.
  Réduction et dialogue : `src/scripts/portrait.mjs` (CSS `styles/portrait/recadrage.css`, inséré à la première ouverture), partagé avec le portrait des
  monstres du bestiaire (mode modification, `docs/bestiaire.md`) ; bornes, formats et empreinte : `lib/portrait.mjs` (`test/portrait.test.mjs`).
  Le dialogue demande aussi qui a fait l'image, artiste ou IA (R447, `scripts/tag-image.mjs`) : ce tag arrive dans la galerie, à côté de la fiche (`portrait_tag`), jamais dedans ; son badge est sous le cadre.
  Un portrait flouté dans la galerie est flouté ici jusqu'au clic (R482), dans le cadre et dans le bandeau ; une image choisie sur la page ne l'est pas.
- **Ceinture** (section « Ceinture » de la page « Inventaire/Sac à dos » du guide, R272 ; migration `0031-fiche-zones`, décision R89) : ses **3 emplacements** d'objets
  rapides, chacun **[objet][quantité]** (`personnage_objet`, `lieu` = `ceinture`, rang 1 à 3). Un emplacement **propose tous les objets du sac** (`suggestionsDeCeinture` :
  « On peut assigner n'importe quel objet de l'inventaire », matériel et objets du MJ compris) et **n'accepte qu'eux** (réponse du propriétaire :
  « Sac seulement » ; un nom absent du sac est refusé, la raison dite sous la ceinture, `#ceinture-refus` : un objet du MJ s'ajoute d'abord à
  l'inventaire). **Assigner un objet le sort du sac** (`mettreALaCeinture`) : **3 exemplaires, ou tous s'il y en a moins** (4 avec le don « Organisé »
  qui l'écrit : « Permet d'avoir 4 fois le même objet sur un emplacement de ceinture », `exemplairesParEmplacement`, texte lu par `lib/ceinture-texte.mjs`,
  constante `ceinture.exemplaires_par_emplacement`, migration `0050-inventaire-ceinture`) ; **un bâton magique, seul** (« Le max est 1 ») ; **un carquois
  ou un sac de projectiles, plein** (réponse « Plein » : sa contenance, « jusqu'à N » de sa description, que « Organisé » ne change pas) ; ce que
  l'emplacement portait retourne d'abord au sac. Choisi dans la liste, un objet du sac se pose aussitôt ; tapé, il attend que le champ soit validé
  (`objetChoisiDansLaListe` : « Méga fiole verte » ne sort pas du sac avant « … foncée »). **La quantité s'affiche « N / max » et ne change que par
  trois boutons** (réponse « Boutons seulement » ; `actionsDeLEmplacement` dit lesquels se montrent) : **« Utiliser »** retire 1 sans toucher au sac
  (`utiliserLObjet` ; masqué pour un bâton ; le dernier exemplaire libère l'emplacement, un carquois reste à 0 et le bouton disparaît :
  `minimumDeLEmplacement`, migration `0052-ceinture-carquois-vide`) ; **« Remplir »** remonte au maximum avec ce que le sac a (`remplirLEmplacement` ;
  masqué au maximum, grisé quand le sac n'en a plus, et il prend ce qu'il y a quand le sac en a moins que le manque : décision R131 ; un carquois gagne 1 projectile sans rien sortir du sac) ; **« Ranger »** remet l'objet au sac
  (`rangerLEmplacement`, un objet du MJ comme les autres, un carquois sans ses projectiles) ; un nom effacé ne vide pas l'emplacement (le champ reprend
  son objet ; décision R131 : « seul « Ranger » le vide »). « Remplir » grisé l'est par `aria-disabled` : il garde le focus et son infobulle dit pourquoi. **En posture Symbiose** (décision R112 : « on
  ne peut que lancer des sorts »), **« Utiliser » est grisé** de même (`actionsDeLEmplacement`, `refus` : « Posture Symbiose : on ne peut que lancer des
  sorts » ; `utiliserLObjet` ne fait rien), **sauf pour un parchemin** (`estUnParchemin` : un objet du catalogue de genre « parchemin », la page « Livre /
  Parchemin », par l'identifiant de la ligne ou, à défaut, par son nom exact ; le « Parchemin vierge » de l'équipement d'inventaire, un matériel, n'en est
  pas un) ; « Remplir » et « Ranger », des gestes de rangement, restent permis. Un carquois renommé sur le site de dev se
  reconnaît à son identifiant (`objetDeCeinture`, la fiche garde l'ancien nom) ; supprimé du catalogue (R60, plus d'identifiant), il devient un objet
  ordinaire, que « Ranger » rend au sac en autant d'exemplaires que ses projectiles (limite connue, R89). Une quantité hors des bornes (un import, un don
  perdu) est marquée en rouge, la raison en infobulle. Un bâton se reconnaît à son nom (« Bâton magique Feu, niveau 2 »,
  `nomDeBaton`) : il n'est pas lié au catalogue dans la fiche (pas de clé vers `baton_magique`) ; une magie renommée sur le site de dev fait de ses
  bâtons des objets ordinaires (maximum 3 au lieu de 1).
- **Sac** (bloc Inventaire, sous les accessoires ; décision R88) : **autant d'emplacements que la Force en donne** — une colonne = 12 lignes (la grille de la fiche auto), 24
  à Force 1, 28, 32, 36, puis 48 (« tout l'inventaire ») à partir de Force 5 (`emplacementsSelonLaForce`, constantes `inventaire.*` de `regle_constante`,
  migration `0050-inventaire-ceinture`) ; la Force est la valeur affichée (base, magie innée, accessoire ; les croix n'y sont pas) ; **avec le don
  « Organisé »**, le sac de Force 5 quelle que soit la Force (« un inventaire équivalent à 5 de Force, quelque soit la force du personnage » :
  `donDuSacSansForce`, `regles.sac.force_avec_le_don`), dit à côté du compte. **Une ligne = un emplacement**, chacune [objet][quantité], la quantité un
  nombre saisi **de 1 à 99** (`quantiteDuSac`, `regles.sac.quantite_max`), qui ne se voit qu'au survol de la ligne ou au focus quand elle vaut 1 ; le
  tableau montre autant de lignes que d'emplacements : les objets, l'emplacement libre suivant (y écrire crée la ligne ; une ligne dont le nom a été
  effacé en tient lieu), puis les emplacements vides. Chaque ligne propose le catalogue (ressources et bâtons magiques : `catalogueDuSac`) dans une liste
  qui se filtre à la frappe **à partir de deux caractères** (demande du propriétaire du 2026-10-17 : « un véritable autocomplete ») : sans accents ni casse,
  les noms qui commencent par la saisie d'abord, puis ceux dont un mot commence par elle, puis les autres, douze au plus (`propositionsDuCatalogue`) ; ↑ ↓
  pour la parcourir, Entrée pour choisir, Échap pour la fermer (combobox ARIA, `src/scripts/fiche.mjs#autocompletion`) ; la saisie libre reste possible. Un objet
  rendu par la ceinture remplit sa ligne jusqu'à 99, le reste sur une ligne nouvelle. Au-delà de la place (une Force qui baisse, un import), les lignes
  restent, signalées en rouge (`inventaireDe`) : rien n'est retiré. Ni le sac trop plein ni une ceinture au-delà du maximum ne sont des règles de
  `v_personnage_controle` : la page les signale seule.
- **Choix à faire** (`choixEnAttente`) : l'ethnie d'une race choisie, la spécialité d'une classe au niveau de son don de spécialité, chaque groupe de dons à
  choisir, chaque bonus ou objet de départ du métier à choisir, les objets de départ de la classe (au niveau 1), le +1 d'une magie qui le laisse au choix, chaque point de maîtrise d'arme à choisir (et
  l'acquis, l'accessoire, la résistance au choix), l'entrée qu'obtient chaque don « Variable » du Mage Bleu (nature `don_obtenu`, ci-dessous), la **spécialisation magique** de chaque magie d'un bi-magie (nature
  `specialisation_magie`, « Sorts » ci-dessous). Leur champ est **surligné** (ambre, `data-a-choisir`),
  et tant qu'il en reste l'onglet « Progression » porte la pastille **« N choix »** et le cadre « Choix » montre en tête la **liste** de ce qui manque. (Le tiroir
  « Choix à faire » fixé en bas de l'écran, avec « Réduire » et « Aller aux choix », est supprimé depuis la refonte visuelle du 2026-12-05.) La bulle d'un choix de
  la liste montre sa tuile au focus ; **Entrée** met le focus dans la bulle, où le choix se fait aussi (Tab passe
  d'un choix à l'autre sans entrer dans les bulles) ; dans la bulle, Échap la ferme et rend le focus au choix, Tab après le dernier champ va au choix
  suivant, Maj+Tab avant le premier revient au choix. Un choix terminé depuis sa bulle quitte la liste et le focus va au choix suivant (un choix en
  plusieurs parts, comme les points d'une maîtrise, garde le focus dans sa bulle jusqu'au bout) ; au dernier, la liste disparaît et le focus va sur la
  tuile de la page (son onglet est ouvert) ; quand le choix fait était le dernier de la liste, le focus va au choix juste avant, et quand il fait apparaître de nouveaux choix à sa
  place (les dons d'une spécialité), au premier d'entre eux. Ce qui se parcourt aux flèches dans la bulle n'est pris qu'à la validation : une liste
  déroulante ou un champ nombre (flèches et chiffres tapés), à Entrée ou en le quittant par Tab ou Maj+Tab ; un groupe de dons (boutons ronds), à Entrée,
  Espace, Tab ou Maj+Tab ; Échap l'annule, et un clic ailleurs aussi (réponses du propriétaire). Tout cela vaut quand on est entré dans la bulle
  au clavier, par Entrée : entré à la souris, un champ de la bulle prend sa valeur à son changement, comme avant (« la souris ne change pas »). Les mêmes
  champs sur la page, et la souris dans la bulle (un clic, une valeur prise dans la liste ouverte), prennent la valeur aussitôt ; au toucher, le second
  appui sur un choix laisse sa bulle ouverte. Le focus du clavier dans la bulle la garde ouverte quand le pointeur
  passe dessus puis repart, et le survol d'un autre choix n'ouvre pas sa bulle à la place (la souris seule, comme avant). L'ethnie est un bouton qui ouvre son menu, sans bulle.
  La spécialité s'y choisit aussi (demande du propriétaire : « le doubler dans le menu de choix »), et les maîtrises d'armes, dont le bloc est dans ce cadre.
- **Armes élémentaires** (décision R401, qui remplace R167 côté armes, migration 0165) : la liste de chaque arme propose les armes du catalogue et,
  **directement, les armes élémentaires des magies du personnage** (innée puis acquise ; jamais le Potentiel Illimité : un personnage au Potentiel Illimité
  seul n'en a aucune ; `armesElementairesProposees`), chacune à la fin du groupe de la famille de son arme de base et **sur le fond de sa magie** (la classe
  de la palette de sa magie et `teinte-palette`, comme un sort ; la liste aussi quand elle est choisie), son effet en infobulle (« Listes avec infobulles »,
  plus haut) ; une arme élémentaire déjà posée d'une autre magie reste dans un groupe « Hors des magies du personnage », la liste en rouge. Plus de champ
  « Élément » ni « Amélioration de l'élément » : une ligne porte soit une arme du catalogue (avec sa composition), soit une arme élémentaire (sans
  matériau : la composition est grisée), et **un seul niveau d'amélioration**, qui ne sert qu'aux dégâts et à la solidité. Choisir une arme élémentaire
  vide le matériau mais garde l'amélioration et l'effet en plus (« Dans la fiche de personnage on ne fait que noter ce que PJ a en sa posession ») ;
  revenir au catalogue reprend le fer (R49) ; une autre arme est neuve (R74). Le moteur la décrit comme une arme de la famille de son arme de base
  (`armeDeLaLigne`) : le dé de l'arme de base (le Pugilat selon la Force), la portée du tableau si elle y est écrite, sinon celle de l'arme de base, le
  bonus écrit dans son tableau (`bonus_degats`), ses mains (`lib/arme-champs.mjs#mainsDUneArmeElementaire` : deux si le tableau l'écrit, celles de son arme
  de base pour une arbalète, R518, sinon une ou deux), ses compétences au choix
  (`armes_elementaires[].competences`, celles du type de l'arme de base : rien n'est enregistré, comme pour une arme du catalogue à deux compétences), ses
  types de dégâts (les types physiques écrits par le tableau, `armes_elementaires[].types_degats`, puis le type de sa magie, l'identifiant de la magie ; ils
  comptent partout où la fiche lit un type de dégâts d'arme). Aucun type de dégâts ne se choisit. **Ses dégâts de magie comptent comme des dégâts de cette
  magie** : « Tissière » (Anansi : « Les dégâts d'Arcane, Nécromancie et Ombre augmentent de +10. ») compte +10
  sur une arme élémentaire d'Arcane, de Nécromancie ou d'Ombre (« Tissière (Anansi) » dans le détail), et de même les onze autres dons de cette
  écriture, « Les dégâts de X, Y et Z augmentent de +N » (R167 : « Oui, tous » ; Orios « Au poil », Fenrir « Magicien », Kitsune « Aisance », Namazu
  « Hadale », Rokh « Ciel père », Minotaure « Soif », Satyre « Jouet d'enfer », Médusain « Abyssal », Jackalope « Jambière », Marcass, Olwman « Obscure »,
  dont « Temps » écrit seul est l'Espace/Temps) : lus par leur écriture commune, sans liste (`lib/degats-texte.mjs#degatsDeMagieEcrits`, rendus comme un
  bonus visant les types de dégâts de magie de l'arme). Une autre écriture n'est pas lue : « Fil conducteur » (Médusain, « quand ils sont faits dans
  l'eau ») reste non compté (R128), une liste qui nomme autre chose que des magies aussi. La même lecture compte ces dons sur les **dégâts des sorts** de
  leurs magies (décision R505 : « Sorts du moment », plus bas). Sous la liste, son **effet** : sa capacité « Nom (mode) :
  texte », puis l'effet de son tableau tel qu'écrit (`effetDeLArmeElementaire`). **Sorts « Fer »** (`regles.sorts[].fer`) :
  sous une arme élémentaire, un rappel en rouge pour chaque sort « Fer » de la fiche d'un autre élément que l'arme (« Fer brûlant : sort « Fer » d'un autre
  élément que cette arme », la phrase de la page « Pièces élémentaires » en infobulle ; `sortsFerDAutreElement`) ; rien n'est compté.
- **Armes légendaires** (décision R524) : la liste de chaque arme les propose toutes, à tout personnage, sans avertissement, « Nom (arme légendaire) »
  (« (arme légendaire, Concordia) » pour une forme, « (arme légendaire, Mode Super) »), à la fin du groupe de leur famille ; celles à arme d'origine
  (Champicer, Foudre étincelante) dans un dernier groupe « Selon l'arme d'origine » ; en infobulle, type, magie requise, alignement, élément, effets et Mode Super. Sous
  la liste, ce qu'elles demandent, rien n'étant choisi d'office (`lib/fiche-armes-legendaires.mjs`, choix à faire) : « Arme d'origine » (catalogue sans
  armes de monstre), « Prise » (« À une main (+10) »), ou le nombre sous le texte écrit (liste jusqu'au maximum, sinon champ). Puis la pastille
  « Arme légendaire » (lien vers la page de l'objet, nouvel onglet) et le volet replié « Effets » (« Effets et Mode Super »), l'élément dans lequel l'arme frappe en tête. Dégâts : les dés de la maîtrise de la
  famille, au moins le minimum écrit, plus les dés de l'arme (nommés en infobulle) et le bonus écrit, le seul bonus (R525). Une arme unique n'a que ce que sa
  page écrit : les mains se lisent dans « Prise », sinon dans le type (« bâtarde », « une ou deux mains », « à deux mains ») ; ni portée, ni type de dégâts
  physiques, ni compétence pris à une arme ordinaire. Champicer et Foudre étincelante gardent de l'arme d'origine le type d'arme, les types de dégâts et le
  dé (et, faute d'écriture sur leur page, compétence, mains, portée), ni son bonus, ni sa composition, ni son amélioration, ni ses AP ignorés, ni son effet ;
  sans elle, pas de pastille. Un bonus écrit qui ne se lit pas est cité parmi les non comptés. Solidité : la seule valeur écrite ;
  sans valeur écrite, pas de curseur. Composition : toujours grisée et vide. Pas d'amélioration sur une arme légendaire tant que sa
  seconde forme n'est pas finalisée (R527) : le champ est caché, choisir une légendaire la vide, une amélioration enregistrée avant ne compte plus et l'import
  d'un classeur la dit non reprise. Une arme que les règles ne proposent plus (forme retirée, tag de famille ou « Dégâts » vidés) reste dans l’emplacement,
  solidité du moment comprise, jusqu’à un autre choix ; son objet n’est nommé que si une autre de ses formes est encore proposée.
- **Mise à jour de Décembre, suites** (décisions R253, R255, R257, R259, R260, R267, R269, R270 ; tests `fiche-maj-decembre-suites`, `boxeur-bouclier`, `fiche-acquis`, `fiche-listes-infobulles`).
  **Gemmoïde** (Gémidien) : « +3 dégâts (+2/5 niveau global) » se lit comme R110, 3 + 2 × ⌊niveau global ÷ 5⌋ (+3 au niveau 4, +5 au 5, +11 au 20), sur les dégâts des
  sorts de la magie innée seulement (`lib/sort-bonus-texte.mjs`, `vises: { innee }`), jamais sur une arme. **Chef résiliant, agile, fort et malin** (Porte-étendard,
  R267 (2)) : « Tant qu'il est debout, les alliés ont un bonus de 5% à tous les jets de … » est, pour le Porte-étendard lui-même (R254 (2)), un **bonus au jet** de
  chaque compétence nommée (`lib/acquis-texte.mjs`, `jet_competence` ; `acquisDesDons().jetsParCompetence`, ajouté à `jetDetail` de `competencesDe`) : dans le score,
  hors acquis et hors plafond, comme R122 ; « Motivation » (action) reste mentionnée. **Boxeur qui porte un bouclier** (R255, R267 ; `lib/bouclier-texte.mjs`, `bouclierDesDons`) :
  dès qu'un bouclier complet est porté (sa forme et tous ses matériaux), « Bouclier d'attaque » ajoute aux dégâts de pugilat (AP + AM du bouclier, +2 et +2 de Mur compris) ÷ 4, **toujours arrondi à
  l'inférieur** (R269 (2), R175), au moins 1 (`extensionDeDegats`) ; avec « Égide d'assaut » le diviseur est 3 (R269 (1), lu dans son texte : `diviseurDeLExtension`), et « Bouragé » +2 par poids du bouclier (Léger 1, Moyen 2, Lourd 3, Très lourd 4 : `POIDS_DU_BOUCLIER`) ; « Mur » (+2 AP et +2 AM du
  bouclier) ajoute toute l'AP et l'AM du bouclier, ses +2 compris, à la défense **à chaque attaque subie**, même sans parade partielle (exception à R96 : `defenseDe`,
  `ap.bouclier` ; `degatsRecus` n'ajoute plus le bouclier en parade partielle pour ce Boxeur) ; un bouclier cassé n'ajoute rien, ni Mur, ni Bouragé, ni Bouclier d'attaque (R108, R269 (3)). « Boucassant », « Posture
  inébranlable » (Réaction) et « Posture d'urgence » restent un texte. **Dés** (R257) : une montée et une baisse s'additionnent avant le plafond D12 (`deMonte`). **Barrière**
  **Spécialisations** (R260) : l'infobulle d'un sort ajoute le nom de sa
  spécialisation (« Arcane, NPM 3 · Construction », `infobulleDeSort`, initiale seule en majuscule à l'affichage : R270, `nomDeSpecialisation` ; la base garde ses capitales), le groupe « Hors des magies ou du niveau » garde son nom, et la pastille d'une spécialisation (même nom) montre sa
  description (`regles.magies[].specialisations[].description`).
- **Dégâts des armes** (`degatsDArme`) : une pastille « XDY+Z » par arme — les dés de la maîtrise de sa famille, le dé de l'arme (son effet, sinon son type ;
  le Pugilat selon la Force ; avant eux, celui qu'un don acquis donne à sa famille, décision R505 : « Artilleur » du Grenadier, « les bombes passent sur le
  D12 », lu par `lib/degats-texte.mjs#deDesArmesEcrit`, « Artilleur (Grenadier) : D12 au lieu du D6 » en infobulle ; que ces bombes « n'infligent plus les
  dégâts de zone » reste dans son texte), plus les bonus qui se cumulent (page « Armes ») : l'arme, sa composition et son amélioration (une arme élémentaire : le dé
  de son arme de base, le bonus de son tableau et l'effet de sa ligne d'amélioration, sans matériau, décision R401), et les **dons passifs acquis** dont le texte dit quelles armes ils visent (`lib/degats-texte.mjs` : famille, type de dégâts, armes de corps à corps,
  toutes les armes ; formule « 3+x […] x = +2 dégâts/6 niveaux » au niveau de la classe ; un don qui a une ligne « dégâts des armes » dans `don_bonus`
  compte par elle, R502). « Augmente tous les dégâts de +5 […] » (« Force solaire », une entrée qu'obtient le Mage Bleu, R181) vaut pour chaque arme portée
  (décision R505, `tousLesDegatsEcrits`). Le détail est en infobulle, avec les bonus de dons qui ne se
  comptent pas (situation, au choix, deux armes, bouclier, armes visées non écrites : « augmente les dégâts de 3 » de Tir renforcé, par exemple).
  « Vieille Branche » du Mage Vert (« Pour chaque cran de solidité perdu, l'arme en question fera +4 Dégâts », décision R107) compte sur **chaque arme
  portée, avec ses propres crans perdus** : +4 par cran que le curseur de solidité a perdu (maximum de l'arme forgée moins sa solidité du moment), dans sa
  pastille (« Vieille Branche (Mage Vert) : 2 crans perdus » en infobulle) ; une arme intacte n'a rien, une arme cassée non plus (« Cassée », R74 : sa valeur
  réparée est celle de l'arme sans cran perdu). Seule cette écriture se lit ainsi (`lib/degats-texte.mjs`, `parCranPerdu`) ; à l'import d'un classeur, les
  dégâts écrits qui départagent deux armes du même nom sont recalculés avec la solidité écrite.
- **Solidité des armes** (décision R74 : « Un slider qui va de 0 au max de l'arme. A zéro, l'arme est cassée ») : sous chaque arme, un **curseur** de 0 au
  maximum de l'arme forgée et « N / M » à côté (clic droit ou Entrée : saisir le nombre) ; le maximum est celui de la page « Armes » (R51 : crans de l'arme,
  de sa composition et de son amélioration, au moins 1 ; une arme élémentaire : `constantes['piece_elementaire.solidite_base']`, 4, plus les crans de sa
  ligne d'amélioration, sans cumul : 4, 5 du +5 au +9, 6 au +10, décision R167, sans fer ni matériau), le détail en infobulle (`durabiliteDArme`). La fiche ne
  garde que ce qui manque : à son maximum, rien (`personnage_arme.durabilite` NULL, `durabiliteAEcrire`) ; une autre arme est neuve (`armesApresChoix`), une
  autre composition ou amélioration ramène la solidité sous le nouveau maximum (`armesApresReglage`, une arme pleine le reste ; `armesValables` à
  l'enregistrement). À 0, la pastille des dégâts est **grisée** et dit **« Cassée »**, ses dégâts (réparée) en infobulle ; ils restent comptés ailleurs (tableur,
  attaque à deux armes). Pas de curseur pour une arme restée dans ARME DE MONSTRES (sans solidité, R45) ; une arme de monstre rangée dans une famille (R517) a sa solidité. Le moteur recopie le calcul de `lib/arme-forge.mjs`, que son script ne
  peut pas importer (le script de la page Armes l'importe) : `test/fiche-durabilite.test.mjs` compare les deux sur toutes les combinaisons de la base
  (`forgerArme`, et `forgerArmeElementaire` pour chaque arme élémentaire et chaque niveau).
- **Armure** (décision R95 : « Les emplacement d'armure restent. L'armure peut casser à certains endroits seulement. (sauf si comme pour les armures
  spéciales, elle disposent de durabilité unifiée) » ; « L'amélioration est pour l'armure complète ») : **une armure complète** (une armure ne se fabrique
  plus pièce par pièce, R93), **de base ou élémentaire, jamais les deux** (décision R165 : une pièce élémentaire **transforme** l'armure), et son
  amélioration, pour l'armure entière (`personnage.armure_id` et `armure_amelioration_id`, ou `armure_elementaire_id` et
  `armure_amelioration_elementaire_id`). **Une seule liste** (R165 (5), `armuresProposees`) : les armures de base dont le poids est au plus le **poids
  portable**, par poids, jamais une armure « Familier » ; puis les **armures élémentaires des magies innée et acquise**, au plus du poids portable, un
  groupe par magie (« Armures élémentaires : Feu »), chaque option **sur la couleur de sa magie** (sa classe et `teinte-palette`, comme les sorts ; le
  nom de la magie est aussi celui de son groupe ; fermée, la liste prend la couleur de l'armure élémentaire choisie), ce que chaque armure apporte en
  infobulle (« Listes avec infobulles », plus haut) ; aucune
  pour le Potentiel Illimité, qui n'en a pas (la magie tirée par le MJ pour un don du Flagelleur, R163, ne sert qu'au calcul du don : la liste lit
  les vraies magies innée et acquise de la fiche, R165 (5)). Plus de choix « Élément ». L'amélioration suit le genre de l'armure : le tableau des armures, ou celui des
  armures élémentaires (+1 à +5, R165 (2) ; la fiche note ce que le personnage possède, la perte des améliorations ne vaut qu'à la transformation)
  (`armureApresChoix`, champ `armure` : une autre armure est neuve ; une armure de l'autre genre perd l'amélioration de l'ancienne). Sous la liste, le
  **poids portable** (R165 (6), `poidsPortableDe`, son calcul en infobulle), une valeur de 0 (Vêtement) à 3 (Lourd), dans cet ordre : le plus grand poids de
  la « Maîtrise Armures » des classes prises (`classes[].maitrise_armures`, 0 pour Mage, Mage Vert, Ocultomancien et Flagelleur ; l'Omnittant écrit « Légère », R345) ; relevé par
  les dons débloqués qui écrivent un poids, lus dans leur texte (`poidsEcritDuDon` : « Maîtrise les armures lourdes », « Peut porter une armure
  intermédiaire », « Maîtrise les 3 armures »… ; pas « L'armure lourde ne ralentit plus » : `test/fiche-armure-elementaire.test.mjs` épingle les 20 dons de la
  base) ; +1 par le don des ethnies du Nain (« Peut porter une catégorie supérieure d'armure selon les classes », dons compris), et pour tout Nain,
  l'ethnie choisie ou non (sans ethnie : +1 quand chaque ethnie de la race a un don qui l'écrit ; réponse du propriétaire « Oui, tout Nain ») ; au moins ce qu'écrivent
  les avantages de la race (Lamia : Léger) ; 3 au plus ; 2 au plus pour un Potentiel Illimité inné (son explication, celle de la vraie magie innée,
  jamais de la magie tirée d'un don du Flagelleur, R163), en dernier (`poidsPortableDesTextes`, la même lecture pour le service). **Une armure qui sort de la liste est retirée et notée, datée** (R165 (7), « Retirer et
  noter » : `retraitsDeLArmureHorsListe`, au texte du service, `lib/fiche-format.mjs#ligneDeRetrait`) : trop lourde (y compris quand le poids baisse :
  classe, spécialité, niveau, don, race changés), élémentaire d'une magie que le personnage n'a plus, « Familier ». Au chargement, aussitôt ; après un
  changement, **une fois le choix arrêté** : tant que le geste reste dans son contrôle (l'XP tapée chiffre à chiffre, des dons à choisir parcourus aux
  flèches, une classe retirée puis remplacée dans le même menu), l'armure reste dans un groupe « Hors de la liste (retirée une fois le choix arrêté) »,
  et revenir au choix d'origine ne retire ni ne note rien ; elle est retirée quand un clic ou le focus quitte ce contrôle (hors du bloc de l'armure, où
  en choisir une autre la remplace sans retrait), et avant chaque enregistrement, téléchargement ou export. Dessous, un **curseur de solidité par partie** — casque, torse, bras gauche, bras droit, jambe gauche, jambe droite — de 0
  (**« Cassée »**) au maximum de l'armure : sa solidité et les crans de son amélioration (R77 ; `soliditeMaxDeLArmure`, recopie de
  `lib/armure-forge.mjs#forgerArmure`, que `test/fiche-armure.test.mjs` compare sur toutes les armures et améliorations) ; une armure élémentaire a ses
  **six parties, de 4 crans** (la constante `piece_elementaire.solidite_base`, jamais 4 en dur) **plus ceux de son amélioration** (5 au +4 et au +5 :
  R165 (3)) ; une armure à **solidité
  unifiée** (`armure.solidite_uni`) n'a qu'un curseur, « Armure entière ». Chaque partie se répare individuellement (« utilisation d'un kit de réparation ou métier
  adapté + matériau ») : la fiche n'en calcule rien. Seules les parties abîmées sont gardées (`personnage_armure_partie`, `partiesValables` ; une autre
  amélioration borne les parties au nouveau maximum : `armureApresChoix`, par `partiesValables`). **Une partie cassée** (décision R108 : « Chacune des 6
  parties […] a sa propre solidité et son propre compte d'AP / AM en cas d'attaque précise à cet endroit. A 0 de solidité les AP et AM tombent à 0 ») :
  l'AP et l'AM **de l'armure** y tombent à 0, ailleurs ils valent ceux de l'armure portée (l'armure et son amélioration, de base ou élémentaire : R99, R165 ;
  `armureParPartie`) ; le reste de la défense demeure (voir « Défense et dégâts reçus ») ; une armure à solidité unifiée à 0 : ses six parties sont cassées.
  **Une armure à solidité unifiée à 0 ne donne plus aucun de ses effets** jusqu'à sa réparation (décisions R157, R158 : `armureCassee`) : ni son acquis,
  listé « non compté » (raison `armure_cassee`, « armure cassée (R158) ») ; une armure à six parties ne l'est jamais, une armure élémentaire non plus
  (R165 : ses bonus de sorts comptent, R102, **sauf si elle est incomplète** : une partie à 0, R207 ; alors seuls son AP, son AM et sa solidité comptent, plus de
  bonus de sorts, de cran de résistance, d'action ni d'effet permanent, décision R413 : `armureElementaireIncomplete`). Une
  armure élémentaire n'a plus rien de l'armure d'origine (R99) : la raison `element` des acquis n'existe plus. Le malus de la catégorie *Lourd* reste
  (« Non, elle pèse toujours »).
  **L'initiative, la vitesse et les croix écrites dans l'effet d'une armure de base** (décision R515 ; « -5 INI, 1 Croix en AGI », « +1 Vitesse, +2 INI » :
  `lib/armure-texte.mjs#effetsPortesEcrits`, `effetsDeLArmurePortee`) comptent dès qu'elle est portée, plus quand elle est cassée. La vitesse est celle au
  sol, jamais la nage. La croix s'ajoute à celles du joueur, deux au plus (`croixComptees`, que lisent les compétences et l'artisanat) ; les cases restent
  les siennes, seules enregistrées et cochées dans le tableur, dont la note nomme l'armure ; la page montre la croix de l'armure à côté (« +1 croix »).
  **Les effets permanents d'une armure élémentaire** (décision R518, mêmes fonctions) comptent dès qu'elle est portée, plus quand elle est incomplète : « Donne
  +25 Chakra max au porteur. » dans le chakra maximum (que suivent la barrière et la corruption, comme avec un accessoire), « +2 cases de déplacement dans
  l'eau » dans la nage, « Le maximum de sang augmente de 5. » et « Augmente de 2 le maximum d'âmes » dans la 4ᵉ barre, si c'est celle de cette ressource.
  Chacun se lit sur sa ligne entière : une condition ou une durée écrite à côté, et rien ne compte. L'infobulle de chaque valeur nomme l'armure.
  **Malus de vitesse d'une armure lourde** (décision R503, `malusDeLArmureLourde`) : une armure du poids *Lourd*, de base ou élémentaire, ajoute à la vitesse
  au sol le malus de la constante `armure.malus_vitesse_lourde` (−1) et met la vitesse de nage à 0, quels que soient les bonus de nage. Ce
  qui y fait exception se lit dans les textes, comme le poids portable : « L'armure lourde ne ralentit plus » (Cuirassé « Vindicatif ») et « Les armures
  lourdes ne les ralentissent pas » (Nain) lèvent le −1, pas la nage à 0 (question DA17 de `docs/sql/a-valider.md`) ; « Permet de nager avec l'armure
  lourde » (armure élémentaire lourde de l'Eau) garde la nage du personnage tant que l'armure est complète (R413). Une base sans la constante ne compte rien.
  Cassée n'est pas détruite : le curseur remonte (réparation). Une fiche d'avant la décision R165 (une armure et son « élément ») : **l'élément devient
  l'armure**, avec l'amélioration de l'élément, à sa solidité maximum ; l'armure d'origine, son amélioration et la solidité de ses parties sont notées,
  datées (R165 (8) : `sansPartiesRetirees`, `armureTransformee` ; au chargement, à l'import d'un classeur, et par le service). Une fiche d'avant R95 (une
  armure par emplacement) garde la première pièce
  dans l'ordre des emplacements, l'armure complète d'abord ; une pièce gardée qui devient l'armure complète (ni l'armure complète, ni la même armure sur
  les six parties) et chaque autre pièce deviennent une ligne datée de ses notes (base vivante, JSON reçu : `armureDesArmures`, `retraitsDeLArmure` ;
  import du tableur : une remarque et une ligne de `nonRepris`).
- **Liste des armes 1 et 2** : les armes groupées par famille ; les familles dans l'ordre de leur maîtrise sur la fiche, la plus haute d'abord, puis par
  ordre alphabétique (accents et majuscules ignorés) à maîtrise égale (demande du propriétaire du 2026-10-23 : « trier les catégories d'arme dans la
  dropdown en fonction de leur niveau de maitrise. (les plus hauts d'abord) ensuite parordre alphabétique si même niveau de maitrise. ») ; le niveau est
  celui des points comptés, 4 au plus (R149 ; `groupesDArmesParMaitrise`), une famille sans maîtrise à 0, les armes sans famille (« Autres ») à la fin.
  L'ordre suit la fiche en direct (un point de maîtrise choisi, une classe, un don, un accessoire) ; l'arme choisie le reste.
- **Catégorie et mains d'une arme portée** (demandes du propriétaire, 2026-12-26 : « mettre le tag de la catégorie de l'arme dans la fiche de personnage »,
  « rajouter le fait que ça soit une arme a une ou deux mains, ou mixte ») : sous l'arme choisie, la pastille de sa compétence, celle de la page Armes (décision
  R48 : Lourde, Légère, Arc ou Arbalète, dans la couleur de leur caractéristique, en dégradé pour deux), la compétence et sa caractéristique en infobulle ; puis
  ses mains, au contour seul : « Une main », « Deux mains » ou « Bâtarde » (décision R504 : `arme.mains` ; la définition de son mot-clé en infobulle, sans
  lien), rien quand elles ne sont pas écrites. Une arme élémentaire montre les compétences au choix du porteur (R167) et les mains que lui donne la page
  Armes (`mainsDUneArmeElementaire` : R401, R518, R167). Données : `regles.armes[].competences`, `regles.armes[].mains`, `regles.competences[].libelle_arme`,
  `regles.libelles_des_mains` et `regles.liens.mains` ; rendu : `pastilleDeLArme` et
  `pastilleDesMains` (`scripts/fiche.mjs`).
- **Arme de monstre** (décision R517, `regles.armes[].de_monstre`) : sous l'arme choisie, après les deux pastilles, le tag « Arme de monstre »
  (`pastilleDeMonstre`), et dans la liste déroulante « Nom (arme de monstre) » (`nomDArmeDeLaListe`). Rangée dans sa famille, elle la suit sans
  exception (maîtrise, solidité, matériau).
- **Attaque à deux armes** (décision R46, `attaqueADeuxArmes`) : avec deux armes de mêlée, une **étoile** à côté des dégâts de chaque arme donne son malus en
  infobulle (« −10 % si ambidextre ») : −20 % main directrice (l'arme 1), −40 % main secondaire, moitié pour la main qui tient une dague, moitié pour un
  Bimane, cumulables ; Équilibré et Équilibre s'en retranchent (texte des dons), Directrice, Fausse Patte et Ravageur sont signalés. Plus de case « Ambidextrie ».
- **Postures et Mode Hyper** : une **case par posture**, ses effets toujours lisibles, **avantages en vert, inconvénients en rouge** (décision R47,
  `posture_effet.inconvenient`), sur deux lignes : Offensif, Neutre, Défensif, puis Focus, Vigilance, Symbiose (`regles.ordre_postures`) ; un clic choisit la
  posture du moment. À droite, une fois débloqués (`modeHyperDe` : niveaux 2 et 10, constantes `mode_hyper.niveau_deblocage` et `mode_hyper.niveau_100` ; puces et suite du Mode Hyper 100 % lues dans son texte `mode_texte`, R187), les cases du **Mode Hyper** (effets
  de base de la fiche, décision R5 ; effet de la magie, « Mono-Magie » ou « Bi-magie » ; effet de la race, R13) et du **Mode Hyper 100 %**,
  chacune dans la classe de son mode (`mode_hyper.classe`, `mode_hyper.cent.classe` de `regles.json` : famille `mode` de la palette). **Activables**
  (décision R172, « Deux cases activables, comme les postures ») : le nom de la case est le bouton qui la coche (`aria-pressed`, pleine comme la posture
  choisie), enregistrée avec la fiche (`personnage.mode_hyper`, `mode_hyper_100`, migration 0084 ; `modeHyperApres`) ; le Mode Hyper 100 % ne se coche
  qu'avec le Mode Hyper, décocher le Mode Hyper décoche aussi le 100 % ; une case cochée au-dessus du niveau du personnage est décochée
  (`modeHyperValable`). Sous le Mode Hyper, le **compteur « une fois par semaine »** (« Oui, compteur manuel » : `personnage.mode_hyper_semaine`, NULL au
  maximum, la constante `mode_hyper.usage_par_semaine`) : consommé à l'activation, remonté seulement à la main (boutons − et +, `semaineDuModeHyperApres`) ;
  à 0, la case est grisée, comme une action épuisée. **Boutons des jauges** (R172, R175, R18, R186 ; fonctions pures `tourDeModeHyper`, `finDuModeHyperCent`,
  `payerDuChakra`) : « Tour de Mode Hyper » (Mode Hyper actif hors 100 %) retire ⌊10 % du chakra maximum⌋, à la fin du tour du joueur (décision R200 (3) : son
  infobulle le dit, « en fin de tour ») ; « Fin du Mode Hyper 100 % » consomme
  ⌊75 % du chakra maximum⌋, décoche le 100 % et laisse le Mode Hyper (65 de chakra maximum : 6 par tour, 48 à la sortie) ; le chakra qui manque se paie
  3 santé pour 1 chakra (R186, `SANTE_PAR_CHAKRA_MANQUANT`), un prix qui ignore la barrière (elle ne l'absorbe pas et ne baisse pas, R186), le chakra
  ne descend pas sous 0, la santé peut devenir négative (R171) ; le coût en infobulle. Le dépassement de durée (R161)
  n'est pas appliqué.
  **Le Mode Hyper actif recalcule** (`modeHyperDuMoment`, constantes `mode_hyper.*` de la base) : dégâts des armes +15 ; dégâts des sorts de ses magies
  +15 avec une seule magie, +7 avec deux (R5 ; le Potentiel Illimité : tous ses sorts) ; soins des sorts +15 ; coût des sorts : 0 chakra (R18 ; le coût
  secondaire n'est pas visé ; un sort de la Corruption est gratuit dans les deux monnaies, chakra et corruption : « Oui, aussi à 0 ») ; résistances, origine « Mode Hyper » (voir « Résistances et faiblesses ») ;
  les effets de magie et de race lus dans le texte des onglets (`lib/mode-hyper-texte.mjs`, `mode_hyper.chiffres_magies` et `races[].chiffres` de
  `regles.json`, jamais par le nom ; l'Espace/Temps : l'onglet de la magie) : Glace, AM de base +25 (+10 avec deux magies) ; Terre, AP de base +25
  (+10) ; Humain, +1 dé à toutes les attaques (armes et sorts, du type du premier dé, rien sur un sort sans dé) et +2 en Vitesse ; Nain, +2 dés aux
  armes ; Felfe, +2 dés aux dégâts et aux soins des sorts ; Jackalope, +3 en Vitesse ; Marcass, son AP et son AM naturelles ajoutées à la réduction de
  tout coup (décision R178 ; voir « Défense et dégâts reçus ») ; Fenrir, Orios et Elfe forestier (décision R528) : tout test de Perception, de Force ou d'Agilité
  à 95 % au moins, sans croix ni malus de posture (un score déjà plus haut reste tel quel, question ouverte ; à deux croix, pas de test ; l'artisanat n'est pas
  touché) ; Fongeoïde (R528) : aucune croix ne compte, ni pour les compétences ni pour l'artisanat, cocher ou décocher le Mode Hyper vide les croix du joueur et
  les cases sont grisées tant qu'il dure. L'infobulle du score dit le minimum et chaque malus « non compté » ; les scores de la fiche (tableur) ne comptent pas le
  Mode Hyper ; les autres effets restent affichés. La vitesse du moment (`attributsDe`, `vitesseModeHyper`) et
  les dégâts du moment changent, pas les valeurs de la fiche (tableur). **Le Mode Hyper 100 % actif** : les avantages chiffrés de toutes les postures se
  cumulent (`postureDuMoment`, `cent` ; R100), sans leurs inconvénients (ni −10 de l'Offensif, ni ÷ 2 du Défensif, armes utilisables, l'autre magie
  active : R111, R112 levés) ; la posture cochée est ignorée tant qu'il dure (ses cases toutes pleines, leurs inconvénients barrés) ; sur un même dé, le
  cran de Focus puis le maximum de l'Offensif (6D6+4 → 6D8+4 → 52, l'accessoire qui monte le dé compris) ; le Défensif à 2 × ⌈N ÷ 4⌉ (R175) ; la
  Symbiose pour ses deux magies (bonus de dégâts et de soins, immunité ; son AM une fois) ; +10 dégâts à toutes les attaques, en plus du Mode Hyper ; la
  surcharge des sorts est seulement affichée. Le sort préparé est **figé à sa préparation** (décisions R172, R179) : il ne reçoit du Mode Hyper que ce
  qu'il avait alors, jamais celui du lancer (voir « Sort préparé »).
- **Méditation ou Repos** : le don de base de la race s'affiche sous son nom (`donDeBase`), en tête des dons raciaux.
- **Compétences** : six blocs sur deux colonnes remplies de haut en bas, comme la fiche auto : Force, Volonté, Intelligence ; Perception, Social, Agilité.
- **Métier** (décisions R33 à R40) : choisi dans la liste de l'identité, chaque métier avec ce qu'il apporte en infobulle (« Listes avec infobulles »,
  plus haut) ; dans l'onglet « Choix », ce que donne le métier choisi (`bonusDuMetier`, `artisanatDe`, `objetsDuMetier`) — ses
  bonus, chacun **en Acquis** de sa compétence ou à un attribut : l'**initiative** (« +1 INI »), la **vitesse** ou la **vitesse de nage** (R37) ; un rang à plusieurs compétences (« +3% Diplomatie OU Intimidation »,
  « une compétence sociale au choix ») **se choisit ici** en pastilles (`personnage_metier_bonus`) ; un bonus en texte libre est rappelé sans effet. Sa
  **compétence d'artisanat** : 10 × chacune de ses deux caractéristiques, avec leur valeur (« Force 3 × 10 + Intelligence 2 × 10 = 50 % ») ; une croix sur
  l'une retire 20 (comme −2 à la caractéristique), deux croix la rendent inutilisable (R39). Ses **objets de
  départ** : choisir le métier les ajoute à l'inventaire, en changer retire ceux de l'ancien encore tels quels (même nom, même quantité :
  `inventaireSelonLeMetier`) ; un objet à choisir (« Pelle OU faucille… ») se choisit en pastilles (`choisirObjetDeMetier`). Dans les compétences, l'Acquis
  du métier s'affiche « +N » à côté du curseur : il compte dans le score, mais **le plafond de 5 par point de caractéristique de base prévaut sur lui**
  (R38 : au-delà, il est rogné, sans erreur ; le curseur s'arrête à ce qu'il laisse) ; l'initiative affiche 1D20 + l'Agilité + le métier,
  les accessoires et les dons (R502), la vitesse celle de la race, de l'ethnie, du métier, des accessoires et des dons, moins le malus d'une armure
  lourde (R503).
- **Objets de départ de la classe** (`objetsDesClasses`, `classe_objet_depart`), dans l'onglet « Choix », sous le métier. Source : guide, « Inventaire (Sac à
  dos) » : « L'inventaire de départ est déterminé par la Classe […]. Si jamais vous commencez avec 2 classes, prenez 5 objets parmi les 10 disponibles. »
  Choisir la classe les ajoute à l'inventaire, en changer retire ceux de l'ancienne encore tels quels (`inventaireSelonLesClasses`) ; chacun est une
  pastille qui le prend ou le rend (`prendreObjetDeClasse`). Un bi-classé les prend lui-même, autant qu'une seule classe en donne ; la seconde classe
  d'un mono-classé (niveau 11, R2) n'en donne pas. Les choix à faire ne les réclament qu'au niveau 1 : ensuite, le personnage a pu s'en servir. Une fiche
  d'avant ne reçoit rien toute seule.
- **Alignement** : les quatre scores (L, C, B, M) serrés, axe Loi/Chaos puis axe Bien/Mal, et l'alignement qui en résulte à côté (`alignementDe`) : sur
  chaque axe, 5 points d'écart ou plus donnent la tendance, en dessous le personnage est Neutre (guide « Alignement », constante `alignement.ecart_axe`) ;
  les neuf noms sont ceux du guide « Les neuf alignements » (« Neutre » sur les deux axes, que la fiche auto écrit « Neutre Pur »).
- **Attributs et valeurs du moment**, fusionnés : une carte par attribut, santé · barrière · chakra (· Âme ou Sang, la 4ᵉ barre de la Nécromancie ou du
  Sang, ou d'un don qui débloque l'une de ces barres : R512, `quatriemeBarre.don`, nommé en infobulle), puis la corruption, sur une ligne ; sur une **2ᵉ ligne**, l'AP et l'AM (voir « Défense et dégâts reçus »), l'initiative, la vitesse et la
  vitesse de nage en **tuiles** de même largeur, puis les dégâts reçus ; santé **rouge**, barrière **jaune**,
  chakra **bleu**, corruption **noire**, la 4ᵉ barre dans la **couleur de la magie qui la donne** (la classe `couleur-magie-sang` ou
  `couleur-magie-necromancie`, `quatriemeBarre.classe` de `lib/fiche-moteur.mjs#attributsDe`, lue depuis la magie et non depuis le nom de la ressource ;
  demande du propriétaire du 2026-10-23 : « La 4eme barre doit être de couleur différente en fonction de la magie qui l'utilise (Sang ou nécromancie) ») ;
  pas d'armure de base (les AP/AM viendront avec l'armure portée). Pas de texte de calcul (demande du propriétaire) : le
  détail d'un maximum est en infobulle sur sa valeur. Une valeur du moment s'affiche « actuelle / maximum », un curseur de 0 au maximum (au maximum tant qu'on n'y touche
  pas, la corruption à 0 ; la **santé peut devenir négative**, sans plancher — décision R171 : « Peut devenir négative » —, affichée en rouge, son
  curseur à 0 ; les autres valeurs restent au moins à 0 ; le chakra actuel au plus chakra − corruption, pour tous, magie de la Corruption comprise (R142), et la corruption qui monte emporte le chakra
  actuel, celle qui baisse ne le rend pas : `valeursDuMoment`, `ecrireValeurDuMoment`, guide « Fiche de personnage : Attributs »), et deux boutons **−** et
  **+** qui ouvrent une case où saisir le nombre à retirer ou à ajouter (`ajusterValeurDuMoment`, borné comme le curseur ; Entrée ou OK l'applique, Échap
  abandonne). La posture du moment se choisit dans les cases des postures (zone 3 ; un second clic la retire) : la fiche la garde (`personnage.posture_id`,
  migration `0027-posture-du-moment`).
- **Résistances et faiblesses**, dans l’onglet « Équipement » (demande du propriétaire, sur le modèle du tableau « Résistance / Faiblesse (Magie et Altération
  d'état) » de la fiche auto, `Personnage!BA2:BI12`) : les six paliers (`resistance_palier` : immunité, grande résistance, résistance, vulnérabilité, grande
  vulnérabilité, sensibilité, avec leur effet sur les dégâts ; le trait de chaque ligne dans la couleur de son palier : le champ `classe` de chaque
  palier de `regles.json`, posée par le script sur la ligne), chacun avec ses magies, dans leur couleur, puis ses altérations d'état, cerclées de la couleur
  de leur magie, puis les **types physiques** (décision R174 : « rajouter les 3 type de physique dans le tableau de résistance » ; Estoc, Frappe, Taille,
  dans l'ordre que le propriétaire écrit, `RESISTANCES_PHYSIQUES`), cerclés de la couleur de leur palier (sa classe `couleur-palier-…`, aucun texte
  sur elle) ; le détail des crans en infobulle (`resistancesDe`). Un type physique suit les mêmes paliers et additionne ses crans comme une magie ; à 0,
  il n'a pas de ligne, comme une magie sans cran. Sa seule source aujourd'hui : le malus du **Potentiel Illimité** (toujours la magie innée, R176), un
  cran de moins à chacun (« Surtension corporelle », `magie_resistance` de type `physique` : la Vulnérabilité, × 2 ; origine « Potentiel Illimité
  (magie innée) ») ; ni race, ni don (« Squelettique » et « Gluant » du Mage Bleu jouent sur l'armure), ni équipement. Le Mode Hyper actif l'annule
  (R172 : `sansMalusPhysique` de `resistancesDe` et de `degatsRecus`, passé par le Mode Hyper, l'option le force ou l'empêche), seulement les crans
  négatifs de la liste du Potentiel Illimité. **Le Mode Hyper actif** (décision R172, origine « Mode Hyper », pas dans l'export : `avecLeModeHyper`) : une
  seule magie, l'immunité à sa magie innée ; deux magies, le palier Grande résistance fixé à chacune (un palier, pas un cran), sauf une magie déjà en
  immunité, qui le reste ; le Potentiel Illimité, +1 cran à chacune des quatorze magies et son malus physique annulé. Une cible additionne ses crans (guide « Créer sa fiche », Tableau Résistances/Faiblesses :
  deux résistances font une grande résistance) : ceux des listes de la magie innée et de la magie acquise (`magie_resistance`, les listes des pages de magie et
  du guide ; l'Arcane et la Corruption se résistent l'une à l'autre, décision R90), et ceux que les dons écrivent
  (`lib/resistance-texte.mjs` : dons de la race et de l'ethnie de l'onglet, R13 — « 1 cran de résistance en plus à la magie innée et son altération d'état »,
  « Résistance à la magie du Sang », colonne « +1 cran de résistance » du Drakos —, dons de classe débloqués — « Augmente d'un cran la résistance à la magie
  innée et à son altération d'état » du Clerc). Les deux dons du Flagelleur Masochiste (décision R163) : « Punis-moi ... » (« Augmente d'un cran la
  résistance aux altérations d'état lié à la magie innée ») donne +1 cran à **chaque altération de la liste de résistances** de la magie innée, en plus
  des crans de la magie (« + ça rajoute en plus de ce qui est déjà présent par la magie » : Feu inné, Brûlure, Gel et Pétrifié à +2, rien de plus sur
  la magie Feu ; type `etats_resistes_magie_innee`) ; « ... plus fort ! » (« Annule les faiblesses aux altérations d'état liées à la magie innée »)
  retire, après tous les autres crans (magies, dons, accessoires maudits), les **crans négatifs** des altérations de la liste de faiblesses de la magie
  innée et garde les positifs (« Retirer les crans négatifs » : +1 et −2 donnent +1 ; Glace innée : Brûlure et Surdité ; les faiblesses aux magies
  restent ; type `faiblesses_etats_magie_innee`) ; une ligne ramenée à 0 disparaît, sans mention ; l'infobulle garde les crans retirés et le don les
  rend. Sous ce don, dans les dons débloqués, une aide : la fiche retire les faiblesses qu'elle connaît, le MJ annule aussi en jeu celles qu'elle ne
  connaît pas (sorts ennemis, météo, armure, états en jeu). Les deux s'appliquent aussi en Symbiose, magie innée désactivée (R111). Pour un personnage
  du **Potentiel Illimité**, leur remarque (« Dans le cas du potentiel illimité, lancer un D14 pour déterminer une résistance magique aléatoire »,
  `capacite.remarque`, lue par `lib/resistance-texte.mjs` : `si_magie_innee`) devient un choix du tiroir : la magie tirée au D14 par le MJ, parmi les 14
  magies (Arcane et Corruption comprises), « tient lieu de magie innée pour ce don » seulement (`remplace_magie_innee` de `resistances.au_choix` ; le
  PI n'hérite pas de ses listes : R139, R160) ; table `personnage_resistance_choix` (`source` = le don, `magie_id`) ; le choix part quand la magie
  innée n'est plus le PI (`resistanceChoixValables`) ; rien ne compte tant qu'il n'est pas fait. Une **immunité écrite** range la cible en immunité, dans un don
  comme dans une armure élémentaire (décision R505, question Q59) : « Immunisé contre le poison » (Mort-Vivant), « Immunité au saignement » (Minotaure et
  Orios, « Sang contrôlé »), « Immunité à la paralysie » (Rokh, « Isolant »), « une immunité à l'altération d'état lié à la magie innée » (Tueur,
  « Anticorps ... » : l'altération de la magie innée du personnage, `etat_magie_innee` ; rien pour le Potentiel Illimité, qui n'en a pas) et « Ne peut pas
  subir l'état « Fatigue » » (Pugiliste, « Infatigable »). La phrase négative du même texte qui précise cette immunité (« N'immunise pas de la fatigue due à
  des combats trop longs ») est montrée avec elle dans l'infobulle, en réserve. L'immunité ouvre la phrase (avec ou sans « Il », « Elle » ou le nom d'une
  race ; « Il » et « Elle » ne comptent pas après une phrase qui nomme un autre : cible, allié, adversaire, familier, invocation, golem, monture…), ou suit un autre gain (« +1 cran de résistance au Feu et immunité à la
  brûlure ») ; seules comptent les magies et les altérations connues (« pièges au sol » : rien). Jamais celle qui ne vaut pas tout le temps (R128 : « pendant
  2 tours », « en cas de », « en combat », « sauf la nuit », « (Rage) » ou « (Posture …) » en tête du don, une autre phrase qui n'est tout entière qu'une durée ou une limite
  d'usage (« Dure 2 tours. », « Peut être utilisé une fois par jour. » ; elle écarte alors aussi les crans du don, alors que « Une fois par jour, vous pouvez
  cracher des flammes. » décrit une autre capacité et n'écarte rien), un don actif), d'un autre que le porteur ou
  partielle (« à 95% », « Poison 1 »). Une phrase négative (« N'immunise pas de la fatigue due à des combats trop longs ») ne donne ni cran ni immunité.
  L'Ocultomancien « Adaptation » (« Réduit de 1 cran une vulnérabilité magique possédée en raison de la magie innée », décision R505) donne +1 cran à **une
  des magies auxquelles la magie innée est vulnérable** (sa liste de faiblesses, `magie_resistance`) : aucune (le Potentiel Illimité), rien ; une seule (le
  Vide : l'Espace/Temps), comptée d'office ; plusieurs (le Feu : l'Eau ou le Vent), un choix du tiroir et de la liste sous le tableau, enregistré comme celui de « Résilience »
  ci-dessous (`resistances.au_choix` avec `vulnerabilites_magie_innee` au lieu d'`options`, que `resistancesDe` lit dans la magie innée de la fiche) ; il part
  quand la magie innée n'a plus cette vulnérabilité. En Symbiose, magie innée désactivée (R111), il n'y a rien à réduire : le cran ne compte pas, le choix reste.
  Une autre résistance au choix n'est pas comptée et la fiche la signale sous le tableau. Une **magie au choix ou
  tirée** (décision R137, qui ne vaut plus que pour l'Ocultomancien « Résilience » : « Augmente de 1 cran la résistance à une magie au choix. », Arcane et Corruption comprises depuis R346 (3) ; l'Anansi d'Arcane
  n'en a plus depuis R339 : +1 cran à la magie innée et son altération d'état, comme Nécromancie et Ombre) est un choix du tiroir : une liste des magies sous le tableau, les 14 sans
  le Potentiel Illimité, moins celles que le texte exclut (`lib/resistance-texte.mjs`, `magies_au_choix` ; `lib/fiche-regles.mjs`, `resistances.au_choix` avec `magie` ; le
  Potentiel Illimité, qui n'est pas une forme de magie qu'on subit, R98 : lecture de Claude, question Q46) ; la magie retenue gagne +1 cran (l'Anansi d'Arcane, R339, reçoit +1 cran à sa magie innée et à son altération d'état, `etat_magie`, sans choix) ; table `personnage_resistance_choix`, colonne `magie_id` (migration 0071). Le Drakos orange (« Au choix parmi les
  autres », décision R124) **choisit** son cran : une liste sous le tableau (surlignée, et dans le tiroir des choix tant qu'elle n'est pas faite) propose les
  altérations des autres lignes du tableau « Écaille draconique », lues au build (`lib/fiche-regles.mjs`, `resistances.au_choix` de la ligne : Saignement à
  Peur, 13, jamais écrites à la main), et le cran choisi compte (`resistancesDe`, `aChoisir`, `resistanceApresChoix` ; table `personnage_resistance_choix`,
  migration 0069 ; un choix d'une autre ethnie part à l'enregistrement : `resistanceChoixValables`). Les accessoires portés (« Résistance X et Y »,
  R54) et **l'armure élémentaire portée** (décisions R165, R166, « Le compter dans ce lot ») ajoutent leurs crans : ceux qu'écrivent ses effets
  (`regles.armures_elementaires[].resistances`, lus par `lib/resistance-texte.mjs` comme ceux d'un don) — le
  rang 1 de chacune, « +1 cran de résistance au Feu… », l'Arcane et la Corruption tels qu'écrits (la colonne Arcane donne +1 à la Corruption, la colonne
  Corruption +1 à l'Arcane), et Vêtement Glace « +1 cran de résistance au Feu et immunité à la brûlure » (+1 au Feu, immunité à la Brûlure) ; rien des
  bonus de sorts ni des effets sur les ennemis, temporaires ou situationnels ; l'amélioration n'en donne aucune. L'origine de l'infobulle : « <nom>
  (armure élémentaire) ». Ils comptent armure complète (une partie à 0 : plus rien, R413) et quand sa magie est
  celle que la Symbiose désactive (un effet d'équipement, comme les accessoires) ; pour le Flagelleur (R163), ce sont des crans positifs, que
  « ... plus fort ! » garde et que « Punis-moi ... » complète (une immunité écrite prévaut toujours) ; `degatsRecus` et l'export en tableur suivent. Pas encore : les autres objets
  (armure de base, bouclier).
  Les résistances et faiblesses des combinaisons de deux magies (R85 ; la vue `v_resistance_combinaison`, sans lecteur, est retirée à la 0186) ne sont pas affichées : « Il seront dans leur onglet
  statistiques après qu'on ai finalisé toute la fiche de personnages. » ; pas dans la fiche : « Non c'est pour la page du site plus tard » (le propriétaire, 2026-10-16) : la page
  Statistiques du site (E12, `feuille-de-route.md`).
- **Caractéristiques et compétences** : plus de bloc de six cartes. Sous le titre « Caractéristiques et compétences », deux pastilles de budget (gauche
  « Caractéristiques : N / M », droite « Compétences naturelles : N / M », `etatBudget`) ; chaque tableau de compétences (un par caractéristique, dans sa
  couleur) commence par la **ligne de la caractéristique** (`enteteDeCaracteristique`, `tr.carac-ligne`) : son nom, le curseur de la valeur de base, puis, empilés,
  le chiffre final et les **deux cases de croix** (cochées = le nombre de croix, R19 ; infobulles « 1ʳᵉ croix : −20 % aux compétences », « 2ᵉ croix : compétences
  inutilisables »), à côté la croix de l'armure portée s'il y en a une (R515), puis les titres Compétence, Naturel, Acquis, Score. La piste du curseur va toujours de `caracteristique.base_min` à `base_max` (1 à 4) sans
  graduation ; la partie hors des bornes de la race est hachurée et le curseur s'y bloque (`pisteDeCaracteristique`, `baseDansLesBornes` : valeur rognée à
  [min, max]). Le chiffre final est `calcul.caracs[].valeur` (base, magie innée, accessoire ; `valeurDeCaracteristique`) : avec la magie innée, il est coloré et
  cerclé de la classe de palette de la magie, en infobulle « base + bonus (magie innée) » puis l'accessoire (R54). L'accessoire monte la base (4 au plus, et la
  borne de la race), le +1 de la magie innée s'ajoute par-dessus (R469 (3)). Le nom d'une caractéristique et d'une
  compétence est un mot-clé du glossaire (`regles.liens.caracteristiques` / `.competences`, migration 0142 ; `motCleDeLaFiche`, dessiné par `motCleAffiche` : gras,
  classe de couleur, définition en infobulle ; sans définition, gras sans bulle ; sans mot-clé, texte simple). À deux croix, le score des
  compétences est « N/A ». L'**acquis** d'une compétence **se calcule** (décision R104) : l'entraînement, les dons débloqués (race, ethnie, classes) dont le
  texte écrit « +N% Compétence » sans ambiguïté (`lib/acquis-texte.mjs`, lu au build ; dons de classe passifs seulement, ligne de l'ethnie du tableau de
  la race comprise : « Bonus compétence » du Drakos), l'armure de base portée (« +25% Stabilité » ; une armure élémentaire n'a plus rien de l'armure d'origine, R99, R165 ; sauf à cran uni et
  cassée, R157 et R158 : dans « Bonus d'acquis non comptés », son choix gardé pour quand elle sera réparée), le métier (R33) et
  l'accessoire « Compétence X » (R54), dans cet ordre (un arbitrage),
  rognés à 5 par point de la caractéristique **totale**, le +1 de la magie innée compris (décision R41 ; « le plafond prévaut », R38) ; le nombre s'affiche
  en gras, rouge s'il est rogné, son détail en infobulle (`competencesDe` : `entrainement`, `dons`, `metier`, `accessoire` et leurs `…Brut`). Un bonus « X ou Y »
  d'un don est un **choix** (« Acquis à choisir », sous les dons, et le tiroir des choix : `acquisDesDons`, `acquisApresChoix`) ; « 10% de compétence en acquis à
  répartir au choix » (Humain central), une **répartition** : une ligne par compétence et ses points, « + Compétence » tant qu'il en reste
  (`acquisApresRepartition`) ; les choix gardés sont ceux d'un don encore débloqué (`acquisChoixValables`, table `personnage_acquis_choix`). « Pour les
  compétences d'arme » (Mercenaire, « Polyvalence » et « Combattant libre ») est le choix d'une compétence parmi Arc, Arbalète, Arme Légère et Arme Lourde
  (décision R120) ; « choisir 2 sur les 3 » (Moine, « Templier ») deux choix, deux compétences différentes parmi les quatre, +5 à chacune (R121 : la liste de
  l'un grise la compétence de l'autre). « +5% à tout jet impliquant la Perception » (Fenrir) et « +5% à tout test d'Agilité » (Elfe forestier) sont un
  **bonus au jet** de chaque compétence de la caractéristique, compté dans le score, hors acquis et hors plafond (R122 : `jet`, `jetDetail`, en infobulle du
  score comme la posture) ; les « tests d'artisanat » du Nain de Londolor ouest et de l'Elfe noir Sang purifié s'ajoutent à la compétence d'artisanat du
  métier (R123 : `artisanatDe`, `bonus`), et ne comptent pas sans métier. « +N% de la compétence de l'arme choisie » (Tueur Flétrisseur et Sicaire, Mage
  Bleu Mage saphir), « de l'arme de départ* » (Mage Vert Mage émeraude et Mage jade) et « Arme à distance liée » (Barde Ménestrel) sont un **choix d'arme**
  (décisions R119, R152) : l'arme est la famille choisie pour la **maîtrise au choix de la classe** du don (son point 1 dans `maitrise_choix` : la
  ligne `au_choix` de `classe_maitrise_arme`, une seule par classe, `ligneAuChoixDeLaClasse`, `familleDeLaMaitriseAuChoix` ; ses familles sont les
  maîtrisables de sa catégorie, contact ou distance, `arme_famille.categorie`, R127 : Arc, Arbalète, Arme de jet et Bombes pour le Mage Vert et le
  Barde, toutes pour le Tueur et le Mage Bleu ; sans celle de son « sauf » ; jamais ARME DE MONSTRES), sans autre choix de famille (R152, « Un seul
  choix » : l'écart de Q45, un bonus sur une arme sans maîtrise, ne peut plus arriver) ; puis la compétence, déduite quand les armes de la famille n'en
  donnent qu'une (Arbalète : rien ne s'enregistre), au choix sinon (`familles_armes[].competences`, lues au build dans `arme.competence_brut`, R48 : Arme
  lourde ou Arme légère, l'Arc : Arc ou Arme légère, R126), gardée dans `personnage_acquis_choix.competence_id` (`acquisApresChoix`) et d'une famille à
  l'autre quand la nouvelle l'offre. Tant que la maîtrise au choix n'est pas posée, le bonus attend (« choisissez d'abord la maîtrise au choix de
  <classe> », dans le tiroir). Le « sauf » d'une maîtrise au choix est la famille que nomme le bandeau, chaque nom séparé par « / », tel quel ou au
  singulier (« Épée » : ÉPÉES, « Dague » : DAGUES), ou celle que la décision R138 lui rattache quand il s'écrit autrement (« Hast » : LANCE/ARME D'HAST,
  « Bâton » : BÂTON DE COMBAT, « Arme jet » : ARME DE JET, « Masse » : MASSE/MARTEAU ; `lib/maitrise-arme.mjs#FAMILLES_DES_SAUF`, `famillesAuChoix`).
  Une classe sans maîtrise au choix lisible (aucune, plusieurs, ou un « sauf » qui ne nommerait aucune famille) laisse le bonus non compté
  (raison « arme choisie »). « 5% parmi les autres » du Drakos orange (décision R124) est un « X ou Y » parmi les compétences des autres lignes du
  tableau « Écaille draconique » (Athlétisme à Sabotage, 14, lues au build), +5, indépendant du choix de sa résistance. Un bonus que la phrase lie à une
  situation, ou dont le don pose la condition dans une autre phrase (« Doit être dans l'eau. » du Namazu, « Roi des Eaux » ; « (Rage) » en tête : décision
  R128, « On ne fait que les calculs automatique pour ce qui se passe tout le temps »), un bonus à un jet ou à la réussite d'une situation (« Contre un seul
  ennemi, Bonus de 5% à un jet de défense », « Augmente le prochain jet de défense de 5% après un tir », « (Rage) Augmente les jets de défense de +10% »…),
  ou la falsification de documents (au MJ : R123) n'est pas compté : listé sous « Bonus d'acquis non comptés », avec sa raison. « Son acquis max en Social
  est augmenté de +20 » (Mort-vivant, « Trompe-mort ») relève le plafond de chaque compétence du Social (`plafondBonus`, décision R125 : 25, le Social
  verrouillé à 1 ; 30 avec le Feu ou l'Eau inné).
  **Réussite critique** (décision R180) : chaque compétence porte son bonus de réussite critique **du moment** (`competencesDe` : `critique`,
  `critiqueDe` ; null à deux croix), en infobulle du score dès qu'il n'est pas nul (`lignesDuCritique` : le total et la plage, « Réussite critique :
  +10 % (1 à 15) », une ligne par origine, « +5 % (score de 103 % et plus) », « +5 % (posture Offensif) », « +1 % (Accessoire : Collier) », et
  « Plafond : +12 % ramené à +10 % (jamais plus de 1 à 15) » quand le plafond rogne, « Plancher : -6 % ramené à -4 % (jamais moins de 1 à 1) » quand
  le plancher relève : décision R203). Les origines : le **palier**, lu sur le score du
  moment (posture comprise : 113 en Offensif donne 103), de 96 à 102 % +2, à partir de 103 % +5 au total, sans borne haute, sur tout jet ; la
  **posture** (ci-dessous, « Posture du moment ») ; un **don** passif dont tout le texte l'écrit, sans posture ni situation, « Cette créature a +2 à la réussite
  critique et à l'échec critique. » (« Science du critique », une entrée qu'obtient le Mage Bleu, R181 ; décision R505, `critiqueDuDon`), sur toutes les
  compétences, « +2 % (Science du critique) » (l'échec critique n'est pas sur la fiche, R182 (1)) ; un **accessoire** porté « Augmente la réussite critique
  de N%, peu importe le jet. »
  (`critiqueDeLAccessoire`), sur toutes les compétences (maudit : l'effet contraire, R54). Le total est **plafonné** pour que la base (5) plus le bonus
  ne dépasse pas 15, et **relevé** pour que la plage ne descende jamais sous « 1 à 1 » (décision R203, constante `critique.plancher` : six
  accessoires maudits sur un score sans palier donnent −6, ramené à −4, « 1 à 1 » ; la plage figée d'un sort préparé ne descend donc jamais sous 1).
  Les nombres viennent des constantes `critique.*` de `regle_constante` (`regles.constantes`), les compétences de `posture_critique`
  (`regles.postures[].critique`), jamais du code.
  **Un don de posture est mentionné, jamais compté** (décision R182 (3), Q90 : « Tout jet d'attaque au corps à corps », « Le mentionner seulement ») :
  un don acquis, passif, dont le texte s'ouvre sur « (Posture X) » et écrit « Augmente la réussite critique de +N% » (`lib/critique-texte.mjs#critiqueDuDon`,
  jamais par le nom : aujourd'hui Sci du Crit, Martiale, Héros) ne vaut qu'avec une arme de contact et dépend de l'arme utilisée (R128). Quand X est la
  posture du moment, ou au Mode Hyper 100 %, l'infobulle du score des compétences des armes de contact le dit après le total, hors du total et du
  plafond : « Sci du Crit : +5 % avec une arme de contact (non compté) » (`critique.mentions`). Ces compétences sont celles que donnent les armes des
  familles `categorie = 'contact'` (R127, R151 : `competencesDeContact`, lues dans `regles.familles_armes[].competences`, aujourd'hui Arme légère et
  Arme lourde), jamais une liste du code ; un sort d'attaque n'en est jamais une.
  **Ne sont pas comptés** (R128, Q88 : « Seulement ce qui joue en permanence ») : les sorts « à la prochaine attaque », les dons actifs (Tout ou rien,
  Prends ça …, Coup mortel), l'arme utilisée, la tenaille, une situation (milieu urbain, vol à la tire, soins, divinité) ; `lib/acquis-texte.mjs` écarte
  toujours la réussite critique des acquis. `score`, `scoreDuMoment` et le tableur ne changent pas (`test/fiche-critique.test.mjs`,
  `test/fiche-critique-sort-prepare.test.mjs`).
- **Maîtrises d'armes** (décision R148, variante A de la maquette retenue par le propriétaire, « Bloc des sources » : « tous les choix dans le bloc
  Maîtrises, une carte par source, à côté du tableau calculé par famille ») : rien ne se saisit par famille, plus de curseur ni de quota. Le bloc est dans
  le cadre « Choix » de l’onglet « Progression », en bas du cadre, sous ses deux piles (demande du propriétaire du 2026-10-23), donc aussi dans le
  tiroir des choix.
  - **Une carte par source** (`sourcesDeMaitrise`, `carteDeMaitrise`), dans l'ordre de la fiche : chaque ligne de `classe_maitrise_arme` des classes prises
    (« Guerrier (maîtrise 2) », « Classe 1 · ligne de maîtrise 2 »), chaque don acquis qui en donne (« Épéiste (Guerrier) », « Spécialité · niveau de
    classe 10 »), l'accessoire « Un point de maîtrise d'arme » (« Accessoire : Bague 1 » ; maudit, −1, R54). Elle porte son texte tel qu'écrit, entre
    guillemets, puis une ligne par part : la famille **imposée** (« +1 ÉPÉES imposée »), la famille **suivie** (« +2 ÉPÉES suit : maîtrise au choix du
    Mage Bleu », R151 ; tant qu'elle n'est pas choisie, « Se pose dès que la maîtrise au choix du Mage Bleu est choisie. »), le **retrait** de l'Épéiste
    (« −1 HACHE retrait · suit : maîtrise au choix du Guerrier »), ou **un sélecteur par point à choisir** (« Famille », ou « Point 1 », « Point 2 »…,
    chacun avec son libellé ; `maitriseApresChoix`). Une famille qui a atteint la limite écrite d'une source sort des autres sélecteurs de cette source
    (R150) ; un point au-delà (une fiche importée) reste affiché, cerclé de rouge, avec sa raison (« Pas plus de 1 point dans la même famille : ÉPÉES en
    reçoit 2 de cette source. »). L'état de la carte est écrit en toutes lettres : « complète », « N à choisir », « en attente d'un choix » ou « limite
    dépassée ». Un point vide est surligné (`data-a-choisir`, « à choisir ») et passe dans le tiroir (`choixEnAttente`, nature `maitrise`, sa tuile par
    `data-choix-cle`) ; la carte qui attend une maîtrise au choix aussi ; une limite dépassée ne va pas dans le tiroir (`data-erreur`, en rouge).
    L'accessoire se choisit dans sa carte ou sous les accessoires, la même valeur (`personnage_accessoire.arme_famille_id`).
  - **À côté, le tableau calculé des familles** (`maitrisesParFamille`, `ligneDeMaitrise`), sous la carte quand la place manque (le bloc mesure sa
    largeur : `@container`) : famille, points, dés (`notationDesDes`, 5 dés au plus) et d'où viennent les points (« Mage Bleu (maîtrise 1) +1 · Mage saphir
    (Mage Bleu) +2 (suit un choix) ») ; les points au-delà du plafond sont signalés sur la ligne (« 5 points : 1 au-delà du plafond, non compté », R149)
    comme un **avertissement**, pas une erreur, même pour des points imposés (décision R170 : ton `avertissement` de `ligneDeMaitrise`, aux couleurs
    `--warn-bg` et `--warn-text` du thème ; la limite écrite d'un don, R150, reste en rouge), un total des sources sous 0 aussi (« ramené à 0 », R151). Pas de ligne pour « ARME DE MONSTRES », des armes exclusives aux monstres (décision R45,
    `arme_famille.maitrisable`, `famillesMaitrisables`) ; une famille créée sur le site de dev a sa ligne, et entre dans les sélecteurs de sa catégorie
    et dans celui de l'accessoire (décision R159 ; le classeur exporté garde sa grille de 11 familles : `docs/serveur.md`, « Édition »). Le **Pugilat** montre le seul dé de la Force du personnage, +1 de la magie innée compris
    (`deDeLaFamille` : « D6 1-2 Force, D8 3-4 Force, D10 5 Force », note de la famille, lue par `lib/maitrise-arme.mjs#desSelonLaForce`), en infobulle.
    Une famille dont un don change le dé montre celui du don, nommé après les sources de ses points (« Artilleur (Grenadier) : D12 », décision R505).
    La légende dit la règle depuis les constantes (`maitrise_arme.*`).
  - **Dans le coin du bloc**, « N points · M à choisir » (`compteurDeMaitrise`, `presentationDuCompteurDeMaitrise` : la somme signée des sources, et les
    points sans famille ; les points de chaque source en infobulle ; en rouge quand une limite écrite est dépassée).
  - Pas de « Points du MJ » (R148). Rien de calculé ne s'enregistre : la page envoie `maitrise_choix` (`maitriseChoixValables`), jamais `maitrises_armes`.
    Les contrôles `maitrise_*` du service nomment la source et la famille (« Mage Bleu (maîtrise 1) = 1 »).
- **Sorts** : l'onglet Détails › Sorts est une grille de **tuiles** (2 colonnes ; `lib/fiche-tuiles-sorts.mjs`, `scripts/fiche.mjs#construireTuilesDeSorts`), une par
  sort choisi dans Équipement › **« Préparer les sorts »** (demande du propriétaire, maquette validée) ; ce dernier est le tableau d'avant (choix des sorts, NM, décomptes
  Sorts / NM / + MJ) aux **valeurs de base seules** (au NM du curseur : plus de posture, d'accessoire, de bâton ni de don dans ce tableau). Une tuile : la bande de
  la couleur de la magie, le nom et ses badges (chargé, IC et autres modes atteints, ★ de la remarque), l'**effet en gros** (D/S chiffré, sinon la description sur
  deux lignes), Portée et Zone, le réglage « × N » du coût par unité quand le sort en a un (R129 : `multiplicateurDuCout`, seul paramètre que les règles donnent ;
  réglage du moment, non enregistré ; un coût variable **sans paramètre connu** (« X », « N/A ») a à la place un **réglage libre** − / +, R352), puis la barre d'actions :
  **Lancer** (le coût que `sortDuMoment` calcule en pastille, retiré du **chakra actuel** du bandeau, et **chaque coût annexe de sa jauge** : âmes ou Sang de la 4ᵉ barre
  quand c'est la sienne, santé ; `aria-disabled` quand le chakra actuel ne le couvre pas), **Échec** (la **moitié du coût arrondie à l'inférieur**, R175, **grisé** (`disabled`)
  quand le chakra actuel est inférieur à cette moitié, R352 ; sans coût annexe) et **Charger** (seulement les sorts que le don de préparation autorise : `sortsAPreparer`,
  R115 ; **le NPM 3 avec le don de niveau 20**, lu dans son effet « Permet de charger un sort offensif de niveau 3 » par `preparationEcrite`, même don pour le Mage Rouge et le
  Mage Vert : R353). Un sort de la Corruption a la case **« avec corruption »** (R354, `m.cout.corruption`, R102) : cochée, Lancer retire de la jauge de corruption 2 × le coût au lieu du
  chakra, et Échec la moitié de cette somme ; grisés quand la jauge ne la couvre pas (R520). Avec la Corruption innée ou acquise, le chakra consommé par Lancer ou Échec, quel que soit le sort, monte d'autant la corruption ;
  pour le Potentiel Illimité, seulement un sort de la Corruption (R519, `chakraPasseEnCorruption`). La **créature d'une invocation** se choisit dans la tuile (R352 (4), `invocationDeSort`, logique de R130 inchangée). Les jauges s'écrivent par
  `ajusterValeurDuMoment`, comme les boutons ± du bandeau ; une ligne `aria-live` (`#sorts-annonce`) dit ce qui a été dépensé et ce qui n'a pas de jauge. Survol de la tuile ou focus sur Lancer : l'infobulle (description, valeurs calculées de `sortDuMoment` : coût réduit, portée, dégâts,
  posture, accessoires, NM ; mot-clé de la magie avec sa définition du glossaire). Rien n'est modifiable sur la tuile. Un sort **chargé** : sa tuile est bordée de
  rouge, et une ligne en haut de l'onglet (« Sort préparé » ci-dessous) donne son nom, la posture notée, le jet D100 et « Lâcher ». Test :
  `test/fiche-tuiles-sorts.test.mjs`. Le tableau de « Préparer les sorts » : un tableau d'une ligne par emplacement, sans emplacement en plus (décision R27), chacune avec la liste des sorts possibles moins ceux des autres
  lignes (`lignesDeSorts`). Les **emplacements** (`emplacementsDeSorts`) : conditions remplies (magie innée, magie acquise, chaque classe magique, et
  chaque don acquis marqué `capacite_condition_emplacements` : il compterait **exactement comme une magie acquise** sans en donner une ; aucun don ne
  l'écrit plus, « Grimoire » n'existe plus et R189 est abrogée par R345 (6)) × la puissance magique du niveau (`puissanceMagique`). **Super-magie** (décision R236 (4), (5)) : dès que la puissance
  magique du niveau atteint le seuil des spécialisations (le plus petit NPM d'un sort qui en a une, lu dans les règles : `seuilDesSpecialisations`, 3,
  niveau global 8), une fiche **sans magie acquise** (mono-magie, Corruption innée et Potentiel Illimité compris) compte une condition de plus, comme
  une magie acquise, sans seconde magie ni changement de NPM ; R236 (5) se lit sans « Grimoire » (R345 (6)) : avec un don
  `condition_emplacements` acquis (aucun aujourd'hui) elle ne s'ajoute pas ; un Omnittant (ancien Archimage, même identifiant) du Potentiel Illimité de
  niveau 8 reste à 9 emplacements avec sa classe magique. Le bi-magie ne gagne rien. `emplacementsDeSorts` rend alors `superMagie: true`, et la page dit « dont la
  Super-magie » dans le détail des conditions. Les **sorts possibles** (`sortsPossibles`) vont jusqu'au **NPM des
  sorts** (`npmDesSorts`, décision R188) : la puissance du niveau (`npmMax`), bornée pour une magie innée qui a un plafond (`magie_npm_plafond` : le
  Potentiel Illimité, 3) relevé par un don acquis (`capacite_npm_plafond` : « Semi-complet », 4), soit min(NPM du niveau, plafond) : le don n'ouvre jamais
  le NPM 4 avant le niveau global 12. **Spécialisations magiques** (décision R236) : deux par magie à partir du NPM 3, sauf le Potentiel Illimité
  (`regles.magies[].specialisations`, `regles.sorts[].specialisation_id`, `null` pour un sort commun). Le **mono-magie** (sans magie acquise) et le
  **Potentiel Illimité** gardent tous les sorts de leurs magies, sous `npmDesSorts` ; le **bi-magie** (`estBiMagie` : une magie acquise, une innée autre
  que le Potentiel Illimité) choisit **une spécialisation par magie** et n'a que les sorts communs et ceux de la spécialisation choisie de chaque magie
  (`sortsPossibles` ; sans choix, aucun sort à spécialisation de cette magie). Le choix, `fiche.specialisations_magie` ([{ `magie_id`,
  `specialisation_id` }], une par magie, table `personnage_specialisation_magie`), est dans le panneau « Choix » (`#choix-specialisations-magie`, des
  pastilles par magie, comme la spécialité d'une classe) dès que le NPM des sorts atteint le seuil, **à faire** tant qu'une magie n'a pas le sien
  (`specialisationsAChoisir`, `choixEnAttente`, nature `specialisation_magie`, clé `cleDeChoix.specialisationMagie` ; une fiche d'avant y tombe, rien n'est
  choisi à la place du joueur) et **modifiable à tout moment** (R236 (6)) : le sort d'une spécialisation non choisie, ou changée depuis, passe en rouge
  dans sa ligne, à remplacer (`lignesDeSorts.horsDesRegles`, comme R27 ; le contrôle `sort_hors_specialisation` de la base le signale, comme
  `specialisation_hors_magie` un choix pour une magie que le personnage n'a pas). `aEnvoyer` n'envoie que les choix valables
  (`specialisationsValables`). Les **livres de sort** du bi-magie ne portent que sur un sort commun ou d'une spécialisation choisie (R236 (8) :
  `sortsDesLivres`). Seul le choix des sorts est plafonné (la mention « sorts jusqu'au NPM » au-dessus du tableau, « NPM … au plus » de la
  liste de sorts du tableur) ; la Symbiose, les invocations et le multiplicateur des emplacements gardent la puissance du niveau (R188 (2)). La liste est groupée par NPM, le nom seul, chaque sort sur la couleur de sa magie comme sur les pages de magie, la liste fermée dans celle du
  sort choisi (`sortsParNpm`, demande du propriétaire), ce que chaque sort apporte en infobulle (« Listes avec infobulles », plus haut) ; le **NM** d'un sort se règle à **un seul curseur, de 0 à 3** (décision R118, qui précise
  R26 : plus de cases « livre » ni « MJ » ; `bornesDuNm`, `sortAuNm`), **de 1 à 3** quand l'entraînement note un livre de ce sort (« livre » à côté du
  curseur ; la page le borne, la base ne l'impose plus), dont le NM **ne compte pas** dans le décompte ; le livre d'un sort qui n'est pas choisi
  **attend** (décision R169 : son NM n'est pas utilisé, le décompte ne change pas ; l'infobulle du décompte compte les livres en attente) ; un sort qui
  a son livre et prend un emplacement y arrive à 1 NM, celui du livre (`sortsApresChoixDEmplacement`), et un sort retiré laisse son livre noté ; les **NM du MJ** valent **pour toute la fiche** (`personnage.nm_mj`, migration 0066), notés dans
  un champ « + MJ » juste à côté du décompte des NM (« NM : 9 / 11 », les NM comptés sur ceux gagnés, plus ceux du MJ : `maitriseDesSorts`) ; les NM gagnés
  sont ceux des niveaux et ceux qu'écrit un don acquis (décision R154 : « Gagne 4 niveaux de maîtrise (NM). », le don « Maîtrise » de l'Ocultomancien au
  niveau de classe 20, `nm_gagnes` ; `maitriseDesSorts` : `niveaux`, `dons`, `disponibles` ; l'infobulle du décompte les détaille : « 19 par les
  niveaux, +4 Maîtrise (Ocultomancien) »), qui ne sont pas des NM du MJ ;
  sur un sort, au plus niveau − 1 NM comptés plus les NM du MJ (le curseur est signalé au-delà, sans bloquer). Colonnes (demandes du propriétaire) : coût, portée et **dégâts/soins/barrière**, à la **valeur du NM du sort** plutôt que
  « (+1/NM) » (`lib/sort-maitrise.mjs#valeurAuNm` : voir `content-guide.md`, « Niveaux de maîtrise ») ; le **coût secondaire** (âmes, Sang, « Par tour » : décisions R105, R106) sous
  le coût de chakra, dans la même case, et dans la case « Coût » de la fiche en tableur les deux en une (« 3 + 1 Sang », « 3 par tour et par cible »,
  `lib/sort-cout.mjs#coutEnUneCase`, relue ainsi par l'import) ; un coût « N/A » dont le coût secondaire est un pourcentage du chakra maximum (« 25% Chakra
  maximum », Pluie de Chakra) s'affiche calculé, ce pourcentage du chakra du personnage arrondi à l'inférieur, puis réduit comme les autres (R106 : « sur la
  fiche de personnage, on donnera directement la valeur calculée » ; `fiche-moteur.mjs#sortDuMoment`, `cout.calcule`) ; pas de colonne NPM ; l'**effet secondaire** sur sa
  propre ligne, sous le sort (au NM aussi) ; une **étoile** quand le sort a une remarque, son texte en infobulle.
- **Sort préparé** (décision R115, présentation validée par le propriétaire le 2026-10-18), en **ligne** en haut de l'onglet Sorts (`#sort-prepare-bloc`, visible seulement quand un sort est chargé ; il se charge par le bouton « Charger » de sa tuile) : il n'existe qu'avec un don
  qui permet de préparer un sort, « Préparation » du Mage Rouge (« Permet de charger un sort d'attaque lvl1 ou lvl2 le premier tour et de l'utiliser en
  même temps que l'attaque de contact le tour suivant. ») ou « Chargement » du Mage Vert (« Permet d'influer un sort d'attaque lvl1 ou 2 dans la main et
  de l'utiliser en même temps que l'attaque de distance le tour suivant. »), débloqués au niveau de classe 1 (`donDePreparation` ; le texte lu au build par
  `lib/sort-bonus-texte.mjs#preparationEcrite` : un sort d'attaque, `sort_type` `attaque`, de NPM 1 ou 2, `regles.classes[].dons[].preparation`). « Charger »
  ne se propose que pour les sorts de la fiche qu'il autorise, en Symbiose ceux de sa magie seulement (R135 : un sort d'une autre magie y serait perdu ;
  `sortsAPreparer`) ; en choisir un le **prépare à la posture cochée à cet instant** (affichée à
  côté, sur sa couleur ; aucune si rien n'est coché : `sortsApresPreparation`), un seul par fiche ; le **jet de magie** (D100, de 1 à 100, facultatif :
  « si réussi ») se note ensuite (`sortsApresLeJet` ; les bornes du D100, valeurs de la décision, dans `regles.sort_prepare`) ; « **Lâcher** » remet tout à zéro. Sa tuile porte le badge « chargé » (bordure rouge) et **se calcule à la posture de sa préparation**, même si une autre est cochée ensuite (« préparé en posture offensive, fera les dégâts
  maximals, même si l'attaque physique a lieu en posture défensive » : `contexteDesSorts`, `prepare`) ; les autres sorts suivent la posture cochée.
  **Le sort préparé est figé à sa préparation** (décision R179 : « Dans l'idée le sort préparé est comme "figé" à un instant T près à être lancé plus
  tard ») : sa posture (R115) et ce qu'il tient du Mode Hyper (R172), jamais le Mode Hyper du lancer. **Préparé en Mode Hyper** (réponses aux questions
  Q82 « Oui : 2d6+20 » et Q87 « Oui : 3d6+20 »), il garde son +15 (+7 avec deux magies ; tous les sorts du Potentiel Illimité) aux dégâts et aux soins
  et le dé de race du Mode Hyper (Humain +1 dé à toutes les attaques, Felfe +2 dés aux dégâts et aux soins magiques, lus dans le texte de la race),
  **même après la fin du Mode Hyper** (2d6+5 préparé en Mode Hyper, une magie, lancé après : 2d6+20, un Humain 3d6+20 ; détail « Mode Hyper (à la
  préparation) ») ; lancé au Mode Hyper 100 %, il ne reçoit ni le +10 ni le cumul des postures (« Non : reste figé comme préparé » : un Humain, 3d6+20).
  **Préparé au Mode Hyper 100 %** (Q84, « Oui : 3D8 au maximum + 30 = 54 »), il garde en plus le cumul des postures sans inconvénients et le +10 du
  100 %, même après la sortie du 100 % ou du Mode Hyper. **Préparé hors Mode Hyper** (Q85, « Non : 2d6+5 »), il ne reçoit rien du Mode Hyper ni du
  Mode Hyper 100 % du lancer (ni +15, ni dé de race, ni +10, ni cumul : la posture de sa préparation). Le coût et les résistances, qui ne sont pas des
  valeurs du sort préparé, sont ceux du moment ; le nombre de magies du +15 ou +7 est lu au lancer (il ne change pas en combat, R179).
  `sortsApresPreparation` écrit l'état de `modeHyperDe` à cet instant ; `modeHyperDuSortPrepare`, `contexteDesSorts` (`postureDuMoment` avec `cent`
  forcé), `sortDuMoment`. Relancer le Mode Hyper ne change rien à un sort déjà préparé ; le bloc dit « · Mode Hyper » ou « Mode Hyper 100 % (toutes
  les postures) » à côté de la posture, son infobulle ce qui est figé. **Un sort préparé ne demeure que jusqu'à la fin d'un combat** (R179) : « Fin de
  combat » le lâche, comme « Lâcher le sort » (`finDeCombat`, Q86 : « Oui, « Fin de combat » le lâche aussi »).
  **Sa réussite critique est celle de la préparation** (décision R182 (4), Q91 : « c'est le critique au moment de la préparation qui va taper quand le
  sort est relaché ») : préparer note la plage de critique de **Concentration** à cet instant (`regles.sort_prepare.competence_id`,
  `critiqueAlaPreparation` : `critiqueDe` à la posture cochée, au score du moment et au Mode Hyper de l'instant, Mode Hyper 100 % compris, avec les
  sources permanentes de R180). Le bloc l'affiche sous ses champs, « Réussite critique : 1 à 12 (figée à la préparation) » (`texteDuCritiquePrepare`),
  sans jamais dire si le jet noté est un critique ; passer ensuite en Neutre ne la change pas, alors que l'infobulle de Concentration montre la plage
  du moment. « Lâcher le sort », « Fin de combat », un autre sort sur la ligne ou la Symbiose d'une autre magie l'effacent avec le reste ; une fiche
  d'avant (NULL) n'est jamais recalculée et n'a pas la ligne. Le rappel du critique du premier coup de « Double coup » (devenu « Super coup », Mage Rouge et
  Mage Vert, niveau 20) est abandonné (R182 (5), R345) : la remarque est supprimée, le bloc n'a plus de rappel.
  Depuis la migration 0183 le sort préparé est la table `personnage_sort_prepare` (une ligne, donc un seul sort préparé par fiche : clé primaire `personnage_id` ; colonnes `jet`, `posture_id`, `hyper`, `cent`,
  `critique` ; « Lâcher le sort » retire la ligne) ; le JSON garde, par sort, `prepare` (0/1 : la ligne existe) et les cinq champs `prepare_*`. Champs `prepare`, `prepare_jet`, `prepare_posture_id` (migration 0067), `prepare_hyper` et `prepare_cent` (0/1, migration 0086 :
  `prepare_hyper` exige `prepare`, `prepare_cent` exige `prepare_hyper` ; « Lâcher le sort » les remet à 0 avec le reste), `prepare_critique` (R182,
  migration 0089 : le N de « Réussite critique : 1 à N », figé à la préparation, de 1 à 15 (sous la base de 5 avec un accessoire maudit, R180), seulement sur le sort préparé, NULL tant qu'il n'est pas
  noté ; une fiche d'avant le garde NULL ; « Lâcher le sort » la remet à NULL) ; une préparation que le don ne permet plus (classe changée,
  sort d'un autre NPM) n'est plus comptée et part à l'enregistrement (`sortPrepare`, `sortsAEnregistrer`) ; changer le sort d'un emplacement ne lui
  donne pas la préparation de l'ancien (`sortsApresChoixDEmplacement`). **En Symbiose avec une autre magie que la sienne, le sort préparé est perdu**
  (décision R135 : « Si le sort préparé est d'une magie différente de la posture symbiose, il est perdu ») : la page lâche sa préparation à chaque
  rafraîchissement (`sortsApresLaSymbiose`), elle ne revient pas en quittant la Symbiose ; rien n'est perdu tant que la magie de la Symbiose reste à
  choisir, ni avec le Potentiel Illimité inné (sa Symbiose n'a pas de magie, R109). **Un seul sort préparé à la fois**, même bi-classé Mage Rouge et
  Mage Vert, utilisable pour n'importe quel type d'attaque, de contact ou à distance (décision R136) : l'aide du bloc le dit. Le sort préparé se lit à
  son **NM du moment** (`nmDuMoment`) : celui du curseur, plus les NM que lui donnent les dons débloqués, lus dans leur texte (« À l'aise » du Mage Vert,
  nouvelle version de la décision R134 : « Donne un NM supplémentaire au sort préparé. Ne peut pas dépasser 3 NM. », migration 0071 ; ou dans l'écriture de
  R346 (6), qui la confirme : « Le sort influé obtient +1NM. (Maximum 3) », décision R505) ; la case NM
  garde le NM du curseur, les valeurs de la tuile se lisent au NM du moment et son infobulle dit d'où vient le NM ajouté (« NM 1, +1 À l'aise (Mage
  Vert) »), qui ne compte pas dans le décompte ni ne s'enregistre.
- **Actions**, juste sous la ceinture (décision R173 : « Il faudrait lister toutes les actions utilisables (dons, accessoire activable(s) directement sous
  la case de la ceinture. ») : `actionsDeLaFiche`, dans cet ordre — le **don de base de la race** (« Méditation » ou « Repos », « Action 3 fois/jour »,
  lu dans le texte de l'onglet par `lib/limite-texte.mjs`, jamais par son nom ; `races[].don_base_action` des règles), les **dons de classe débloqués
  de type Action, Actif et Réaction** (`donsAcquis`, `TYPES_D_ACTION` ; leur limite, celle de leur type : `classes[].dons[].limite`, tirée de
  `capacite.limite_nombre` et `limite_periode`), les **effets d'accessoire activables** (`accessoire_effet.usage` : « (Action) » ou usage compté, R54 ;
  un accessoire maudit garde « (maudit : l'effet est le contraire) »), les **capacités « actif » et « action » des armes élémentaires** portées (armes 1
  et 2) et les **effets « (Action) », « (Réaction) » et « (actif) » de l'armure élémentaire** portée (l'entrée Actif, Action ou Réaction qu'obtient un don
  « Variable » du Mage Bleu suit les dons de sa classe : décision R181, ci-dessous), ainsi que ceux qui écrivent une limite d'usage
  (réponse du propriétaire à Q79, « Deviennent des actions » : les trois météos « (actif) », sans compteur ; « (1 fois par combat) » de
  l'Intermédiaire Espace/Temps et de l'Intermédiaire Glace, un compteur par combat ; lus dans le texte : `armures_elementaires[].actions`). Les objets de la ceinture
  n'y sont pas (leurs boutons restent, R89, R131). Chaque action dit d'où elle vient (la race, la classe, l'objet), son type et sa précision telle
  qu'écrite, son texte tel qu'écrit. **Compteurs** : la limite écrite (`lib/limite-texte.mjs`, lecteur rejoué sur toute la base par
  `test/limite-texte.test.mjs`) a un genre — **par combat** (« N fois/combat », « une seule fois par combat ») : remis au maximum par le bouton
  **« Fin de combat »** (`finDeCombat`, montré quand une action a un tel compteur ou qu'un sort est préparé, qu'il lâche aussi : décision R179, `finDeCombatMontree`) ; **par jour, 24 h (le jour), semaine, « 1 semaine de recharge »,
  mois, nuit, session, partie** : remonté **seulement à la main** ; **par tour, par N tours, par Mode Hyper, par personnage, allié, ennemi, dialogue** :
  un **rappel** en texte, sans compteur ; les six précisions illisibles (« X tour/combat »…) : le texte seulement. Le nom d'une action à compteur est le
  bouton qui la **consomme** (`consommerLAction` : une utilisation de moins) ; à 0 elle est **grisée** ; « + » la remonte d'une utilisation
  (`remonterLAction` : la remontée à la main, et la reprise d'une sélection faite par erreur). Une action sans limite écrite (ou en rappel) n'a pas
  de compteur, son nom n'est pas un bouton, et elle n'est jamais grisée par sa limite. Un accessoire « l'objet se brise après » **quitte son
  emplacement** dès qu'il est utilisé. **En Symbiose**, les actions d'équipement (accessoires, armes et armure élémentaires) sont **grisées comme
  « Utiliser » à la ceinture** (R112), sauf l'arme élémentaire de la magie de la Symbiose (R167) et, avec « Matérialiste », toute arme élémentaire (R505) ;
  rien n'est grisé pour cette raison en Mode Hyper 100 %
  (R172) ; les dons ne le sont jamais. La capacité d'une **arme élémentaire cassée** (solidité à 0, R74) est grisée, la raison dessous (réponse du
  propriétaire à Q80 : « Non, grisée ») ; réparée, elle resert. Une action qui quitte la liste (un accessoire qui se brise) rend le focus à sa voisine. Un don présent dans deux classes d'un bi-classé a **un compteur par classe** (sa clé est l'identifiant du don).
  Les compteurs entamés s'enregistrent avec la fiche (`actions_usage`, table `personnage_action_usage`) ; la **clé** d'une action (`cleDAction`) porte
  l'objet porté (`accessoire:<emplacement>:<effet>`, `arme:<rang>:<arme élémentaire>`, `armure:<armure élémentaire>:<rang de l'effet>`,
  `capacite:<don>`, `race:don-de-base:<race>`, `entree:<entrée du Mage Bleu>`, R181) : un objet changé ou retiré perd sa ligne dès le rafraîchissement (`actionsUsageSansObjetRetire`) et
  repart au maximum ; une clé orpheline (un don perdu) est ignorée à l'affichage et retirée à l'enregistrement (`actionsUsageValables`).
- **Dons « Variable » du Mage Bleu** (décision R181 : « Il devra choisir l'un dons disponible en bas de la fiche de la classe du mage bleu, limité sa
  magie innée (sauf mention contraire) pour le don "secondaire". ») : Mimétisme (niveau 1), Mime (10, Mage saphir), Principale ou Secondaire (15),
  Ultime raison (20) obtiennent chacun une **entrée du tableau du bas de l'onglet de la classe** (`classes[].entrees` des règles, table
  `classe_annexe_entree`), sur la ligne de la **magie innée**, ou de la **magie acquise** pour Secondaire (`classes[].dons[].magie_visee`). Le choix se
  fait dans le panneau « Choix », bloc « Dons obtenus », sous les dons à choisir (`construireDonsObtenus`) : un groupe de boutons ronds par don acquis,
  qui ne propose que les **entrées libres** de sa magie (« chaque entrée ne se prend qu'une fois » : une entrée prise par un autre don « Variable », même
  gardée sans effet, sort de la liste des autres), chacune avec son en-tête et son effet tels qu'écrits en infobulle (`infobulleDEntree`) ; il est aussi
  dans le tiroir (nature `don_obtenu`, `cleDeChoix.donObtenu(<don>)`). « (Ne peut pas être changé une fois choisi) » est **seulement rappelé** sous le
  groupe : le choix reste modifiable (Q95). **Sans magie acquise, Secondaire ne peut pas être choisi** : son option est grisée parmi les dons à choisir,
  la raison en infobulle (`refusDuDon`), sauf s'il est déjà choisi (la base le signale). Quand la magie visée **n'a plus d'entrée libre** (l'Arcane et
  l'Espace/Temps n'en ont que 3, pour jusqu'à 4 dons de magie innée), le don **ne donne rien** et la fiche le dit, dans le bloc et dans les passifs (Q96).
  Un choix dont le don n'est **plus acquis** (niveau baissé, Anti-monstre au lieu de Mime, Mage Bleu retiré, choisi avant son niveau) est **gardé sans
  effet** et signalé (`don_obtenu_source_perdue`), listé sous le bloc avec « Retirer » ; un choix **hors de la liste** (magie changée) aussi, et revient
  dans le tiroir. Une entrée Actif, Action ou Réaction obtenue est une **action** (ci-dessus : clé `entree:<entrée>`, compteur, « Fin de combat » ou
  rappel comme un don de R173) ; une entrée Passif est un **passif**, juste après son don. L'effet d'une entrée est affiché tel
  qu'écrit (« cette créature ») ; la fiche n'en compte que ses **bonus chiffrés** (`don_bonus`, R502) et, pour une entrée Passif, **trois phrases** qui jouent
  tout le temps, comme un don de sa classe (décision R505 ; `lib/fiche-regles.mjs#entreeEcrite`, `donsDeClasseComptes`) : « Augmente tous les dégâts de +5 (+7 en
  grand soleil) mais prend 10% de la santé max […] » (« Force solaire » : +5 à chaque arme portée et à chaque sort d'attaque ; le grand soleil et la santé perdue
  restent dans le texte, R128), « […] a +2 à la réussite critique […] » (« Science du critique ») et « Diminue de 5% le malus pour toucher une cible de la
  posture offensive. » (« Téméraire »). Un don de classe passif qui écrit l'une d'elles compte pareil ; toute autre entrée reste un texte
  (`test/fiche-entrees-du-mage-bleu.test.mjs`). Moteur : `donsVariables` (états `choisi`, `a_choisir`, `hors_liste`, `epuise`, `sans_magie_acquise`,
  `sans_magie_innee` ; les choix gardés dans `perdus`), `texteDuDonVariable`, `donsObtenusApresChoix`, `donsObtenusValables` (l'envoi : un choix par don,
  une entrée une fois, les choix gardés compris) ; tests `test/fiche-dons-variables.test.mjs` (comparés aux règles `don_obtenu_*` de la base).
- **Passifs**, juste après les actions (décision R173 ; ils remplacent les « Dons débloqués ») : `passifsDeLaFiche` — les **dons raciaux** (le don de
  l'ethnie, `race_don`, et la ligne de l'ethnie dans le tableau de dons de la race, Drakos, Mort-vivant : `donsDeRace` ; le don de base est une action),
  puis les **dons de classe débloqués qui ne sont pas des actions**, classe par classe (passifs, les « Variable » du Mage Bleu avec ce qu'ils obtiennent,
  « → <entrée> » ou pourquoi ils ne donnent rien, suivis de l'entrée Passif obtenue, R181 ; dons de la classe et de
  la spécialité choisie jusqu'au niveau de classe, dons à choix choisis : `donsAcquis`), avec leur niveau, leur type et leur précision (« Noyau dur » du
  Flagelleur, « Passif (1 fois/combat) », reste ici, sa limite en rappel), puis l'**équipement**, ses effets **tels qu'écrits**, comptés par la fiche ou
  non : accessoires sans usage, effet de l'armure de base portée (une armure cassée le dit : R157, R158), effets de l'armure élémentaire ni « (Action) »
  ni « (Réaction) » ni « (actif) » sans limite écrite, bâtons magiques à la ceinture (R101), effet de chaque arme du catalogue portée et **effet
  secondaire de son matériau** (`materiaux_armes[].effet_secondaire` : « +1d de dégâts contre les non-morts » de l'Argent…), lignes d'effet d'une arme
  élémentaire (sa capacité passive, l'effet de son tableau ; sa capacité quand elle est une action est dans les actions), **texte de
  l'amélioration** de l'armure, des armes et du bouclier portés (`ameliorations[].effet`, de sa cible ; réponse du propriétaire : « Oui, dans ce lot D »). Sous « ... plus fort ! » du
  Flagelleur, l'aide de la décision R163 (« Oui, à appliquer par le MJ ») : « La fiche retire les faiblesses qu'elle connaît ; le MJ annule aussi en jeu
  celles qu'elle ne connaît pas (sorts ennemis, météo, armure, états en jeu). »
- **Entraînement**, dans son **cadre « Entraînement »** de l’onglet « Progression », à côté de « Choix » (demande du propriétaire du 2026-10-29 : « Le tableau
  d'entrainement devrait être dans un onglet à part à coté des choix. » ; avant, entre les dons de la race et ceux des classes ; `#etape-entrainement`,
  hors du tiroir des choix) ; calculs inchangés (décision R104, table `personnage_entrainement` ; avant, un texte libre jamais compté : R71) : des
  **lignes** qu'on ajoute (« + Compétence », « + Livre de sort », « + Texte »), chacune une **compétence** et ses points (un curseur de 0 à 10, comptés
  dans l'acquis ; 15 compétences au plus : règles `entrainement_valeur`, `entrainement_competences` de la vue, qui signalent sans bloquer ; deux lignes de
  la même compétence n'en font qu'une à l'enregistrement, points additionnés : `entrainementsAEnregistrer`), un **livre de sort** (décision R169 : un
  livre par sort, `livres_sorts` de la fiche, table `personnage_livre_sort` ; le sort se choisit parmi **tous ceux de la magie innée et de la magie
  acquise, quel que soit le NPM, choisis ou non**, ceux de **toutes les magies** pour le Potentiel Illimité, toujours la magie innée (R176) — `sortsDesLivres`, la seule liste ; pour un bi-magie, seulement les sorts communs et ceux d'une spécialisation choisie : R236 (8) —, groupés
  par magie sur leur couleur, sans ceux qui ont déjà leur livre ; « + Livre de sort » prend le premier sort choisi sans livre sous le plafond, sinon le
  premier sort possible sans livre, `sortPourUnLivre` ; sur un sort choisi, noter le livre ajoute son NM, au plus 3, le retirer le lui reprend, le
  déplacer d'un sort à l'autre ne fait perdre aucun NM : `sortAvecLivre`, `livresApresAjout`, `livresApresRetrait`, `livresApresChangement`, R118 ; sur
  un sort non choisi, la ligne dit « **en attente** » (`livresDe`) ; le livre d'un sort dont la magie est perdue reste, en attente, son sort dans un
  groupe « Hors des magies du personnage » ; aucun contrôle ne le refuse ; le tableau des sorts ne montre que « livre » à côté du curseur) ou un
  **texte libre** (« dons évènementiels », jamais compté) ; son aide cite, tel que la base l'écrit, le
  paragraphe du guide « S’entraîner et exercer un métier » (son titre seul, sans numéro de chapitre ni lien : la fiche reste sans lien vers le guide) qui en dit les limites (`lib/fiche-regles.mjs#aideDeLEntrainement`, écrit dans la page
  au build ; en texte : sans gras ni italique, un lien par son texte, un lien du wiki sans texte par le titre de sa page ; rien si la page ne l'écrit plus).
- **Gains de niveau** (décision R73) : deux champs, la santé gagnée (bordée de rouge) et le chakra gagné (de bleu), jamais négatifs ni vides, et à côté le
  **total attribué** et le **total à saisir** — « entre min et max » quand un dé bonus est atteint —, en rouge hors de la plage (`gainsDeNiveau`, les mêmes
  bornes que la règle `gains_niveau` de la base : `test/fiche-moteur.test.mjs` les compare aux niveaux 1 à 20) ; au-dessus, d'où vient le total : les points
  par niveau et les dés atteints, leur texte et ce que chacun ajoute (`gainsAttendus`, tout lu dans `regles.niveaux`). Visible dès le niveau 1 (rien à
  saisir) ; pas dans les choix à faire.
  - **Santé du Potentiel Illimité** (décision R225) : quand la magie innée est le Potentiel Illimité (repéré par son id, `magies/potentiel-illimite`),
    un second total, « Santé attribuée : S / au plus : P », sous le premier (`#gains-sante-potentiel`, caché pour toute autre magie innée), en rouge
    au-delà de P, avec en infobulle le calcul. P = N × les niveaux atteints qui donnent des points d'attributs (`niveau_global.points_attributs`
    renseigné) + le plus grand résultat cumulé des dés bonus atteints (`v_niveau.de_attributs_max_cumul` : le dé s'ajoute en plus, V5 bis). N est la
    donnée `regle_constante` `potentiel_illimite.sante_max_par_niveau` (`regles.constantes`), jamais écrite dans le code. La fiche n'a que deux totaux
    (R73) : le contrôle porte sur la santé gagnée. Il s'ajoute à la plage de `gains_niveau`, qui ne change pas ; il signale sans rien bloquer, et
    les fiches existantes ne sont pas réécrites (`santeDuPotentiel`, rendu par `gainsDeNiveau().potentiel` ; la même que la règle
    `gains_sante_potentiel` de la base, détail « santé / plafond » : `test/fiche-sante-potentiel.test.mjs` les compare aux niveaux 1, 4 et 5).
- **Couleurs des cadres** : la bordure et le bandeau du titre de chaque bloc, le portrait et le médaillon du niveau prennent la couleur de la magie innée, en dégradé vers celle de
  la magie acquise (demande du propriétaire) ; sans magie innée, celle de la partie du guide. Seuls les cadres changent : caractéristiques, attributs,
  pastilles et curseurs gardent leurs couleurs. Les couleurs des magies sont des classes de la palette du site, jamais un style (`docs/content-guide.md`,
  « Couleurs du site : la palette en classes ») : `regles.json` donne de chaque magie `classe` (`couleur-magie-<id>`) et `classe_2` (sa classe de second
  rang, `couleur-2-magie-<id>`), sans couleur ; le script pose sur la fiche la classe de l'innée et la classe de second rang de l'acquise (de l'innée
  sans acquise), que `fiche.css` lit en `--couleur` et `--couleur-2` pour les cadres ; une pastille, une résistance ou un sort (liste et options) sur
  la couleur d'une magie porte sa classe et `teinte-palette` (`teinteDe`), qui la fait lire dans `--c`, `--c-texte`, `--texte-sur-c` ; une
  créature à invoquer, sur la couleur de ses magies (celles de la créature, sinon celle du sort), porte `invocation-choix--magie`, la classe de la
  première et la classe de second rang de la seconde (`--c1`, `--c2`) ; un effet du Mode Hyper propre à une magie porte la classe de cette magie, que
  son filet lit (`--couleur`).
- **Niveau** : la **jauge d'XP** (`progressionXp`) ouvre le bloc de progression : l'XP se modifie dans son champ ou s'ajoute avec le bouton +, le niveau
  suit (rappelé dans la barre d'enregistrement).

Une fiche enregistrée se **supprime** (bouton « Supprimer », après confirmation ; retour à la liste des personnages). Chaque caractéristique, et le tableau de ses compétences, a sa couleur
(demande du propriétaire, `lib/caracteristiques-postures.mjs`), comme chaque posture et l'alignement calculé : `regles.json` en donne la classe de la palette du site,
jamais la couleur (`classe` de chaque caractéristique, de chaque posture et de chaque alignement, `caracteristique_par_defaut` et `alignement_par_defaut`
pour un id inconnu ; `docs/content-guide.md`, « Couleurs du site : la palette en classes »). Le script la pose avec `teinte-palette` (`teinteDe`) sur la
carte de la caractéristique, le tableau de ses compétences, une compétence au choix d'un métier, une caractéristique d'une créature invoquée, la case
d'une posture, la posture du sort préparé et l'alignement (`poserTeinte`). De même, les races, ethnies, classes et spécialités : `regles.json` donne
`classe` de chaque race (la classe de sa nature, `couleur-race-pure` ou `couleur-race-hybride`, celle de `/races/`) et de chaque classe (celle de sa
catégorie de `/classes/`, `couleur-classe-<clé>`), `race_par_nature` (la couleur d'un groupe de races, même vide) et `neutre`
(`couleur-neutre-par-defaut`, la valeur `COULEUR_NEUTRE` : la magie acquise « Aucune », un objet de départ au choix, une ethnie sans race choisie ;
réponse du propriétaire à « Sur la fiche, trois pastilles sans couleur propre étaient en brun-gris (#8a7a66) avec un texte blanc, peu lisible (4,15:1) :
la magie acquise « Aucune », un objet de départ au choix et une ethnie sans race. Quelle couleur prennent-elles ? » : « Gris neutre du site
(Recommandé) » ; option : « Le gris neutre déjà utilisé ailleurs sur le site (#cccccc), texte foncé : lisible, sans ajouter une couleur. ») ;
une ethnie, une spécialité et les dons d'une classe prennent la classe de leur race ou de leur classe. Pastilles, groupes et choix faits portent
`teinte-palette` et la classe, jamais un style ni un repli écrit ; le texte d'une pastille pleine est celui de sa classe (`--texte-sur-c`). De même, le
poids d'un bouclier (R92) : `regles.json` donne `classe` de chaque poids (`poids_bouclier[].classe`, `couleur-poids-<id>`, sans couleur ni texte), que le
script pose avec `teinte-palette` sur la tuile du poids. Les classes des postures, alignements, catégories de classe, races, paliers, du Mode Hyper, le
neutre et les poids des boucliers sont émises par la page (`pages/fiche/index.astro`, `cssDesFamilles(FAMILLES_DE_LA_FICHE)`), celles des caractéristiques sont sur chaque page. Les couleurs d'interface de la fiche (l'action principale,
un choix à faire, l'étoile d'une remarque, le texte blanc des boutons pleins) sont des jetons du thème (`styles/global/base.css` : `--vert-action`,
`--a-choisir`, `--a-choisir-plein`, `--etoile`, `--texte-sur-fonce`). Le **Potentiel Illimité** en magie innée n'impose plus l'Omnittant (ancien Archimage)
(R238 (5)) : il peut la prendre en classe 1, en classe 2, en seconde classe au niveau 11, ou pas du tout ; sans lui, l'Omnittant (ancien Archimage) est grisée à tous les rangs,
et quitter le Potentiel Illimité la retire (décision R23, partie « réservée ») ; le Mage Bleu lui est fermé, à tous les rangs (décision R25), toute autre seconde classe reste permise. Les dons à choix d'une classe ou d'une spécialité retirée partent avec elle, comme un don qu'aucun choix des règles ne range (supprimé ou devenu reçu d'office sur le site de dev, D11) ; un don, une spécialité, un sort, un métier ou une arme que les règles suppriment est retiré de la fiche par le service, avec sa note datée (R42, R52, ci-dessous « Quand les règles changent »). Tout ce que la base
garde d'une fiche se saisit (section 13 de `data/schema.sql`, ci-dessous).

- **Règles** : `/fiche/regles.json`, tiré de la base au build par `lib/fiche-regles.mjs` (races et leurs bornes, ethnies, magies, dieux, métiers, classes,
  spécialités, dons à choix groupés comme sur la page de chaque classe, maîtrises d'armes des classes et points de maîtrise de leurs dons, sorts, tables
  de niveau, constantes, catalogues d'équipement et paliers du dé selon la Force, paliers de résistance, altérations d'état, résistances de chaque magie),
  dont les **sources de maîtrise d'arme** (décisions R148 à R151) lues dans leurs tables (`maitrise_arme_part`, `maitrise_arme_part_liste` et la vue `v_maitrise_arme_part_famille`) : chaque
  ligne typée de `classes[].maitrises[]` reçoit sa `source` (`<classe>#maitrise-arme:<rang>`, l'identifiant que la fiche enregistre) et ses `parts`,
  chaque don qui en a, `maitrise: { parts }` ; une part est `{ rang, genre: 'imposee' | 'choix' | 'suit', points (signés), famille (imposée, sinon
  null), options (familles d'une part à choisir, dans l'ordre d'`arme_famille`), limite (par famille, R150 ; null) }` ; un don de `capacite_nm_gagne`
  reçoit `nm_gagnes` (R154). Une famille non maîtrisable (R45), une source à plus d'une part à choisir (ses choix se rangent par source et numéro
  du point) ou un don qui suit la maîtrise au choix d'une classe qui n'en a pas exactement une (R151) arrête le build. `au_choix.familles` reste
  (l'arme du bonus « de l'arme choisie », R152) ; plus de total de points par don (l'ancien `points_maitrise` du quota de R32) ;
  rien de recalculé : les seuls textes lus le sont par `lib/maitrise-arme.mjs` (parts de maîtrise d'un don, paliers du Pugilat ; `test/maitrise-arme.test.mjs`
  le rejoue sur toute la base) et par `lib/resistance-texte.mjs` (crans et immunités d'un don ; `test/resistance-texte.test.mjs` le rejoue sur toute la base et
  vérifie, sur les textes de l'import, l'accord des onglets avec les résistances des ethnies de la fiche auto, `ethnie_resistance` ;
  `test/fiche-dons-resistances.test.mjs` : ce qu'en fait la fiche, R505). Les balises du
  glossaire des mots-clés (« {{recharge-longue}} », `docs/content-guide.md`, « Mots-clés (glossaire) ») sont retirées de tout texte lu dans la base,
  avant ces lectures comme dans le JSON, et lues comme les découpages : la fiche n'en montre que le texte affiché (le texte écrit, que la balise d'une
  case porte toujours, sinon le libellé ; jamais la définition, même pour le mode complet), ni gras ni infobulle.
- **Calculs pendant la saisie** : `lib/fiche-moteur.mjs`, fonctions pures (testées par `test/fiche-moteur.test.mjs`, contre les vues de la base et les
  personnages fil rouge du guide) : niveau global et niveaux de classe (R2) ; classes et magies innées que la race permet (R8, R11), classe réservée à une
  magie innée (`classe.magie_innee_id` : l'Omnittant (ancien Archimage) et le Potentiel Illimité, R23 ; elle n'est plus imposée, R238 (5)), ethnies et ethnie sans choix posée d'office
  (`ethnieImposee` : la seule de la race — Lamia, Majin, Hujin, Elfe doré — ou la seule de la magie innée — races hybrides, Drakos ; demande du propriétaire),
  magie acquise refusée et pourquoi (race à une seule magie R28, incompatibilité, mono-magie R15, exceptions R20) et retirée d'office quand un changement de race
  ou de magie innée la ferme (`magieAcquiseValable`, demande du propriétaire) ; caractéristiques (+1 de la magie innée, bornes de la race) et budget exact (R3) ;
  scores de compétences (10 × caractéristique + naturel + acquis, croix R19), plafonds et budget ; gains de niveau à saisir (`gainsAttendus`,
  `gainsDeNiveau`, R73) ; solidité des armes (`durabiliteDArme`, R74) ; classe magique (R6, R7) ;
  attributs comme la fiche automatique (santé, chakra, barrière, vitesse, armure de base, initiative, 4ᵉ barre, Corruption), bonus chiffrés des dons
  compris (`bonusDesDons`, R502, voir « Bonus chiffrés des dons »), et valeurs du moment
  (`valeursDuMoment`, `ajusterValeurDuMoment`) ; alignement (`alignementDe`) ; dé d'une famille d'armes selon la Force (`deDeLaFamille`) et maîtrises
  d'armes par source (`sourcesDeMaitrise`, `maitrisesParFamille`, `compteurDeMaitrise`, R148 à R151) ; emplacements de sorts
  (conditions × puissance magique, R16 ; aucun don ne compte plus comme une magie acquise : « Grimoire » n'existe plus, R189 abrogée par R345 (6)), sorts possibles (jusqu'au NPM des sorts, `npmDesSorts` : le
  plafond du Potentiel Illimité, R188), NM ; dons à choisir selon la classe, la spécialité et le niveau de classe ; dons de classe
  débloqués (`donsAcquis`) et dons de la race (`donsDeRace`) ; résistances et faiblesses (`resistancesDe`).
- **Accessoires** (demande du propriétaire : « l'accessoire influe sur le reste de la fiche » ; décision R54 ; **six emplacements**, Chef, Collier, Bracelet 1 et 2,
  Bague 1 et 2, chacun un effet de la table, ni nom ni effet hors table : décision R97) : un tableau Emplacement, Effet, Valeur, Maudit ; la liste des effets
  rangée (`effetsDAccessoireProposes` : par propriété dans l'ordre de la page Accessoires, puis par cible et valeur croissante, sans les lignes « MALÉDICTION »
  des tableaux) ; une « Compétence X » est une entrée par caractéristique, la **valeur** tirée (de 1 à 20, la seule saisie) en donne le niveau
  (`effetDeCompetence`) ; ce que chaque effet change est dans la table
  `accessoire_effet_cible` (migration `0037`, découpage `lib/accessoire-champs.mjs`, comme les armes) ; `effetsDesAccessoires` le lit pour les accessoires
  portés, signé par la malédiction (effet contraire). Caractéristique : +1, sans dépasser 4 ni la borne de la race ; « Compétence X » : la valeur tirée en
  Acquis d'une compétence de cette caractéristique choisie sous l'effet (`personnage_accessoire.competence_id`), rognée au plafond après le métier ;
  santé, chakra, barrière, initiative, vitesse, 4ᵉ barre, AP et AM de base ; dégâts physiques de toutes les armes et dégâts de la famille choisie
  (`arme_famille_id`), portée des armes à distance (infobulle des dégâts) ; « Dégâts magie » et portée sur les sorts (`accessoiresDesSorts` : dégâts des
  seuls sorts d'attaque, `sort_type`) ; point de maîtrise (une source du bloc Maîtrises, sa famille au choix parmi les 11 maîtrisables, dans sa carte ou
  sous l'effet comme celle des dégâts ; « (ne peut changer une fois décidé) » n'est qu'un rappel, R151) ; tour de Mode Hyper ; un cran de résistance par cible (`resistancesDe`).
  Un choix qui manque est dans le tiroir (`choixEnAttente`, nature `accessoire`). Les effets « (Action) » et à usage compté (`accessoire_effet.usage`)
  sont dans les **actions**, avec leur compteur (décision R173), les autres dans les **passifs**. Sous chaque effet, ce qu'il change en quelques mots.
- **Bouclier** (décision R481, comme la page Boucliers) : la forme, ses matériaux et l'amélioration (+1 à +5). Un bouclier prend autant d'unités de matériau que sa
  classe, de trois matériaux différents au plus (`bouclier.materiaux_differents_max`), dans la limite de sa classe : une ligne par matériau, − et + pour ses unités,
  « × » pour le retirer, et une ligne vide « Ajouter un matériau » tant qu'il en admet un de plus ; le premier, le principal, complète toujours les autres (geste de
  `bouclierApresChoix`, champ `bouclier_materiaux`). L'AP et l'AM sont la somme de ceux de chaque unité (plus l'AP du niveau d'amélioration, R76), le poids celui du
  plus lourd de ses matériaux pour cette forme (R92 : tuile dans la couleur de l'onglet, la classe de son poids, en rouge quand la Force est sous son
  minimum, signalé sans rien bloquer) ; sa solidité est la moyenne de ses matériaux, à l'inférieur, plus les crans de l'amélioration (R481, R76), avec un curseur de 0 (« Cassé »)
  au maximum (`bouclierDe`, `bouclierApresChoix`, `soliditeDuBouclierAEcrire` ; le calcul de `lib/armure-forge.mjs`, comparé geste par geste et mélange par mélange : `test/bouclier-amalgame.test.mjs`) ; **un bouclier cassé** (solidité 0) : ses AP et AM ne comptent plus, même en parade partielle au bouclier (décision R108 : « Bouclier à 0 : ses
  AP/AM cessent-ils de compter, comme une arme cassée ? Oui »), ce que dit l'infobulle de la case « Au bouclier » des dégâts reçus ; ses tuiles AP et AM sont alors grisées
  à 0, comme la pastille d'une arme cassée, l'infobulle le dit et donne ses valeurs une fois réparé. D'autres matériaux font un bouclier neuf. Une forme sans ses matériaux, un compte d'unités
  qui n'est pas sa classe, trop de matériaux différents ou un matériau que la liste n'écrit pas pour cette forme sont signalés (règles `bouclier_matiere_manquante`,
  `bouclier_quantites`, `bouclier_trop_de_materiaux`, `bouclier_inconnu`). Un bouclier qu'**aucune classe prise** (niveau 1 ou plus) ne permet, faute de ligne de bouclier dans sa « Maîtrise
  Armures » et de don débloqué qui en donne un (`donneUnBouclier`, `bouclierSansClasse`), est signalé sous le choix et dans « Contrôle des règles »
  (`bouclier_sans_classe`, R469 (2)), sans rien retirer ; le Porte-étendard n'est pas visé. La santé, le chakra et la barrière de départ de la seconde classe
  ne comptent qu'à partir de son niveau 1 (R469 (4), `attributsDe`).
- **Bonus chiffrés des dons** (décision R502, table `don_bonus`, `bonusDesDons`) : un bonus qui joue tout le temps est une **donnée du don**, pas une
  phrase à deviner. Une ligne par bonus, sur un don de classe acquis (`donsAcquis`), un don de race ou d'ethnie (`donsDeRace`) ou l'entrée obtenue d'un
  don « Variable » du Mage Bleu (R181) : sa **cible** (les quinze de `lib/don-bonus.mjs#CIBLES_DES_BONUS` : AP et AM de base, santé, chakra, barrière,
  initiative, vitesse au sol et à la nage, portée et dégâts des armes, AM de la Symbiose multipliée, dégâts des sorts d'attaque, portée des sorts, dégâts
  reçus, dégâts magiques reçus), sa valeur, sa progression éventuelle (« +P tous les M niveaux », R110 : niveau de classe pour un don de classe, niveau
  global pour un don de race) et ses limites : avec ou sans armure (aucune armure choisie sur la fiche ; un bouclier n'en est pas une), deux armes
  portées, une posture. Un don de classe ou une entrée qui n'est pas un **passif** n'y compte pas (R128). Une vitesse ne descend jamais sous 0.
  **Les armes visées** (R507, `viseLArme`) : toutes, une famille, un genre (de contact, à distance, légères : une compétence d'Arme Légère ; élémentaires :
  l'arme élémentaire portée) ou une famille **que le joueur choisit** dans ses passifs (`personnage_don_choix`). « Avec deux armes » vise ces deux armes.
  **Un endroit du corps** (R510 : tête, torse, bras, jambes, ou celui que le joueur choisit) : l'AP et l'AM vont à la seule partie touchée (`defenseDe`),
  pas aux totaux ; la partie touchée se choisit alors même sans armure.
  **Les bonus du moment** (R509, `bonusDuMomentDesDons`, exception à R128) : tant de dégâts par tranche de santé perdue ou de chakra, santé sous 50 %,
  chakra au-dessus de 50 %, une posture. La fiche les ajoute et les retire seule quand la valeur bouge ; ils sont montrés avec leur raison, jamais
  dans les totaux enregistrés ni dans le tableur.
  **Les montants fixes sur les dégâts reçus** (R508) : tout à la fin de la formule, avant l'arrondi, jamais sous 0 ; un coup annulé ou à 0 le reste. Celui
  qui vaut pour le « premier coup du tour » a sa case dans « Dégâts reçus », cochée d'office, montrée seulement pour un coup qu'il touche.
  **Où il compte** : `attributsDe` (AP et AM naturelles, santé, chakra, barrière, initiative, vitesses ; l'infobulle dit « dons »), `defenseDe` (une ligne
  par don, sous son nom : « Fidélité (Moine) »), `degatsDArme` (dégâts et portée, le don nommé dans l'infobulle), `postureDuMoment` (la Symbiose
  doublée), l'export et l'import du classeur (un bonus n'est jamais pris pour un gain de niveau, R73) et les personnages d'exemple du guide.
  **La donnée l'emporte sur le texte** : là où un petit lecteur lit encore la phrase du don (dégâts d'arme, armure d'un don de race, R177), une ligne de
  la même cible sur ce don le fait taire ; elle remplace de même ce que l'ethnie porte dans ses colonnes (`bonus_ap`, `bonus_pv`, `bonus_vitesse`…, que
  le texte de son don redit). Rien ne compte donc deux fois.
  **Le bois triplé** (R510, Elfe forestier ; phrase lue par `materiauRenforceEcrit`, jamais par le nom) : chaque partie de bois de l'armure portée (ses deux matériaux)
  et chaque unité de bois du bouclier donne 3 AP et 3 AM au lieu de 1 ; ces points sont de l'armure et du bouclier (résistance au type, partie cassée, attaque qui
  les ignore), détaillés sous le nom du don (`defenseDe`, `bouclierDe().renforts`) ; l'AP et l'AM écrites sur l'ethnie de ce don ne comptent plus. « Mur » du Boxeur, qui dépend du bouclier porté, reste lu dans son texte.
  **Ce que la table ne porte pas** : un bonus de situation (R128 : « (Rage) », « lors d'une agression »…) reste mentionné.
  **Ce qu'un don fait autrement que par un nombre** se lit dans son texte (`lib/don-mecanique-texte.mjs`, jamais par le nom : R165) : une barre débloquée
  (R512, Omnittant : la règle de la magie de cette ressource), le **coup de patte** de l'Anansi (R511, `coupDePatte` : une ligne « Patte » sous chaque arme
  de contact, son dé seul, sans bonus d'arme ; Estoc ou Frappe selon le « Sexe » de la fiche, les deux nommés s'il est vide, et l'élément de la magie
  innée avec « Pattagique »), le **bouclier du Protecteur** (R511, `degatsDuBouclier` : une ligne « Bouclier » calculée comme une arme de pugilat, de
  Frappe, avec le bonus écrit ; rien s'il est cassé ou incomplet).
- **Défense et dégâts reçus** (décisions R98, R171), dans la 2ᵉ ligne des attributs (le bandeau, demande du propriétaire du 2026-10-29) : l'**AP** et l'**AM totaux** (`defenseDe` : base de la race, de l'ethnie et des
  classes magiques, dons (R177, R502), accessoires, posture, armure portée et son amélioration, de base ou élémentaire : R99, R165)
  **sur la partie touchée** (décision R108 : un choix « Partie touchée » parmi les six parties, avec une armure seulement, **le torse par défaut** — « Une
  attaque "non ciblée" touche par défaut le torse, sauf indication contraire du MJ » —, une partie cassée marquée « (cassée) » ; l'armure d'une partie
  cassée ne compte pas, « Seul l'AP et l'AM de l'armure tombe à zéro […] le reste demeure »), le détail en infobulle avec la partie touchée et les parties
  cassées ; puis les **dégâts reçus**
  (`degatsRecus`, option `partie`) : dégâts entrants, **type** (Estoc, Taille, Frappe ou **Magique**, `TYPES_DE_COUP`) et **élément** (l'une des
  quatorze magies, sans le Potentiel Illimité, `elementsDeDegats` ; facultatif, **obligatoire avec « Magique »** : sans lui, pas de calcul, la liste
  marquée « à choisir ») — décision R171, `coupDeDegats` ; l'écriture d'avant, une magie en type, vaut « Magique » et cette magie —, partie touchée,
  « Dégâts réduits » (esquive ou parade partielle, ÷ 2 après l'armure ; pas de case de défense parfaite : 0 dégât, rien à calculer), « Au bouclier »
  (son infobulle donne les AP et AM du bouclier : « pour qu'ils soient comptés, ça implique une “Parade partielle” » ; cassé, plus du tout), « Don ÷ 2 »
  (l'étape « ÷ 2 si un don divise les dégâts » de la formule, à cocher : la fiche ne lit pas ces dons) ; la formule du guide (armure, défense partielle,
  don, palier de résistance à la magie, arrondi à l'inférieur) : un type physique prend l'AP, l'armure portée appliquant à sa seule part (rien sur une partie cassée : R108) la marche de l'échelle où elle
  est contre ce type (R506, `lib/armure-texte.mjs`) : double faiblesse (AP ÷ 3), faiblesse (÷ 2), normal, résistance (× 2), double résistance (× 3, comme la
  « Double résistance taille » des cottes de mailles, `degatsDeLEffet`), immunisé (le coup ne fait rien). « Squelettique » (estoc) et « Gluant » (frappe), entrées
  obtenues du Mage Bleu, montent l'armure portée, de base ou élémentaire, d'un cran : rien sans armure, sur une partie cassée ou si l'attaque l'ignore. « Gluant »
  retire aussi un cran à la Foudre du personnage, avec ou sans armure. Contre un type qui « passe à travers les AP » de l'armure (cotte de mailles, estoc), la part de
  l'armure portée, amélioration comprise, ne compte pas, même un cran plus haut ; base, dons, accessoires et posture comptent toujours ; « Magique » prend l'AM ; un type physique prend ensuite le **palier physique personnel** de ce type (décision R174 : « Oui, armure
  puis palier » ; le Potentiel Illimité, × 2), puis l'élément le palier de résistance à sa magie, ou l'immunité de la Symbiose (R100) ; un coup
  physique avec un élément prend l'AP, puis les deux paliers, qui se multiplient (« Ils se multiplient » : 30 entrants, AP 4, × 2, grande résistance au
  Feu ÷ 3 → 26 × 2 ÷ 3 = 17 ; 30 en Estoc, armure qui résiste à l'estoc, AP 4 → 8, × 2 → 44), arrondis à l'inférieur une seule fois, à la fin (R175) ;
  « Magique » n'a pas de palier physique ; pas de case pour les dons d'attaquant qui ignorent une résistance physique (« Pas de case »).
  **Le Marcass en Mode Hyper** (décision R178 ; « Corps isolant », lu dans le texte de l'onglet de sa race, jamais par le nom : « Les AP et AM naturels
  s'ajoutent à toute réduction de dégâts, quel que soit le type d'attaque ») : la réduction de **tout coup** est son **AP naturelle + son AM naturelle +
  l'armure du calcul classique** (l'armure portée : sa part d'AP, avec sa résistance ou sa faiblesse au type, contre un coup physique, sa part d'AM
  contre un coup magique ; le bouclier en parade partielle), chaque part naturelle comptée une fois. « Naturel » = tout ce qui n'est pas l'armure portée
  (de base ou élémentaire, avec son amélioration) ni le bouclier (« Quand on parle d'AP nat, c'est tout ce qui n'est pas "armure" ») : le total de
  `defenseDe` moins la part de l'armure portée — race, ethnie, classes magiques, dons (dont celui de R177), accessoires, posture (dont le Défensif cumulé
  du 100 %), AP de base de la Terre et AM de base de la Glace en Mode Hyper. Marcass de Terre de niveau 10, AP naturelle 25, AM naturelle 6, armure AP 8
  et AM 3 : 50 physiques → 25 + 6 + 8 = 39, il prend 11 ; 50 magiques → 25 + 6 + 3 = 34, il prend 16. L'infobulle en fait trois étapes (« − AP
  naturelle (Mode Hyper, Marcass) », « − AM naturelle (Mode Hyper, Marcass) », « − AP de l'armure portée »). La case **« L'attaque ignore l'armure »**
  (décisions R172, R178, option `ignoreArmure` : « Ignore l'armure, ou Igore AP ou AM, tout passe à 0. Même pour le Marcass. ») : **aucune réduction**,
  ni l'armure portée, ni sa résistance au type, ni le bouclier, ni l'armure naturelle, Marcass compris. Le don d'ethnie du Marcass « +2 Armure magique
  (+2 tous les 5 niveaux) », lu dans le texte par `lib/mode-hyper-texte.mjs#armureNaturelleEcrite` tant que le don n'a pas de ligne d'armure dans
  `don_bonus` (R502), au niveau global comme R110 (2 + 2 × ⌊N ÷ 5⌋), est
  toujours dans l'armure de base de la fiche (décision R177, « Oui, toujours » : `attributsDe`, `armureDesDonsDeRace` ; l'AM d'un Marcass : 2 aux niveaux
  1 à 4, 4 aux niveaux 5 à 9, 6 au niveau 10 ; l'« AM Base » du tableur, AA24, l'écrit), donc dans son AM naturelle, une fois. En
  Mode Hyper 100 %, l'immunité de la Symbiose vaut pour ses deux magies. Un type physique sans élément et « Magique » + élément donnent exactement les
  dix-sept types d'avant (`typesDeDegats`, `typeDeDegatsDuCoup`, `test/fiche-degats-recus.test.mjs`). Les étapes en infobulle, rien d'enregistré (ni
  la partie touchée, ni le coup).
- **« Appliquer »** (décisions R171 et R414, `appliquerDegatsRecus`, `degatsALaBarriere`) : le résultat baisse d'abord la **barrière du moment** ; si elle passe
  à 0, ou y est déjà, **le reste baisse la santé**, qui peut devenir négative (la barrière reste ≥ 0). **Une seule case de la barrière**
  (`CASES_DE_LA_BARRIERE`) : « Deux fois moins » (Médusain : chaque point retire 0,5 de barrière, arrondi à l'inférieur, R175). Les cases « Passe la barrière »,
  « Casse la barrière » et « Dégâts doublés contre la barrière » sont **supprimées** (décision R414 : elles dépendaient d'anciennes versions des matériaux, sans effet
  de remplacement). « Deux fois moins » se **coche d'office**
  (`medusainDOffice`) quand le personnage a un don dont le texte écrit « La barrière prend deux fois moins de dégâts physiques » (« Barrière
  résistante ») et que le coup a un type physique, ou « … magiques » (« Barrière isolante ») et que le coup a un élément (`barriereMoinsToucheeEcrite`,
  lu dans le texte, jamais par le nom) ; elle se décoche à la main, et suit de nouveau le don quand le coup change. À côté du bouton, ce que deviendront
  la barrière et la santé (« Barrière 12 → 2 · Santé 40 → 40 ») ; le coup appliqué, le champ des dégâts entrants se vide. Exemple de R171 (20 reçus,
  barrière 12, santé 40) : sans case, barrière 0 et santé 32 ; Médusain,
  barrière 2 et santé 40 (30 reçus : santé 34).
- **Arme à pièce élémentaire** : le volet arme de la décision R99 est remplacé (R167, puis R401 : voir « Armes élémentaires » plus haut) ;
  son volet armure ne change pas. Les armes légendaires (R524) : voir « Armes légendaires » plus haut.
- **Posture du moment** (décision R100) : la posture cochée recalcule ce que son tableau chiffre (`lib/posture-texte.mjs`, `postureDuMoment`) — le
  score du moment des compétences (`scoreDuMoment` : Neutre +5 Social et Volonté, Focus +10 partout, Vigilance +5 Perception, Offensif −10 aux
  compétences d'attaque ; −5 avec « Téméraire » du Mage Bleu, « Diminue de 5% le malus pour toucher une cible de la posture offensive » : décision R505,
  `malusDePostureDiminue`, jamais plus que le malus, rien au Mode Hyper 100 % qui ne l'a pas ; en vert ou en rouge, le détail en infobulle, le don nommé :
  `lignesDeLaPosture`), la réussite critique (décision R180 : « +5% à la réussite critique » de
  l'Offensif sur Arc, Arbalète, Arme légère, Arme lourde, Magie et Concentration — Concentration sans le −10 —, « +5% à la RC à la défense » du
  Défensif sur Esquive et Parade, les deux au Mode Hyper 100 % ; les compétences de `posture_critique`, `bonus = 'posture'` ; `postureDuMoment` :
  `critique` ; un don de posture est seulement mentionné, sur `noms`, R182 ; détail plus haut, « Caractéristiques »), l'initiative (Vigilance +2), l'AP et l'AM (Défensif 2 × ⌈N ÷ 4⌉, Symbiose AM
  +4 +2 par puissance magique au-delà de la première), les dégâts des armes (`degatsDArmeDuMoment` : Offensif le maximum, « 6D6+4 » → « 40 » ;
  Défensif « ÷ 2 » ; Symbiose : pastille grisée, sauf l'arme élémentaire de la magie de la Symbiose, décision R167, exception à R112 : utilisable,
  avec le bonus de dégâts de la posture, +5 et +2 par puissance magique au-delà de la première, « Posture Symbiose (Sang) » en infobulle ; tant que
  la magie de la Symbiose est à choisir, et pour le Potentiel Illimité, aucune arme élémentaire ne correspond ; avec « Matérialiste » de la Martiale,
  « Permet d'utiliser son arme dans cette posture et l'arme inflige les dégâts de la magie en symbiose », toute autre arme portée sert aussi, décision
  R505 : sa pastille garde ses dégâts, sans le bonus de la posture, que le don n'écrit pas (R168), et son infobulle dit qu'ils sont ceux de la magie de la
  Symbiose, nommée une fois choisie ; pour le Potentiel Illimité, qui n'en a pas, qu'elle reste utilisable seulement, et rien sur une arme cassée. Un don
  « les dégâts de X augmentent » s'ajoute à toute arme qui sert ainsi quand X est la magie de la Symbiose (décision R513 : une arme à 12 inflige 22) ; celui
  d'une autre magie, même celle de l'arme élémentaire, est dans les « Non comptés » ; le bonus propre de l'arme reste ; `lib/degats-texte.mjs#armeEnSymbioseEcrite`),
  les sorts (ci-dessous) et les dégâts reçus (Symbiose : immunité à sa magie). La magie de la
  Symbiose se choisit à côté des postures quand le personnage en a deux (`personnage.symbiose_magie_id`, migration 0061) ; l'autre magie est
  désactivée : ses sorts grisés et **ses résistances et faiblesses retirées** (décision R111 : « La seule perte de la magie sont ses sorts et ses
  résistances et faiblesses » ; `resistancesDe` ne compte plus ses listes, ni leur part du cumul ou de l'annulation avec l'autre magie (R85), et le dit
  sous le tableau des résistances ; les dons, l'ethnie et les accessoires restent, et les dégâts reçus suivent ; le classeur, lui, les écrit sans la
  posture du moment, comme le reste de l'export : `resistancesDe(…, { avecLaPosture: false })`) ; elle garde son effet de Mode Hyper,
  sa 4ᵉ barre (Sang, âmes…), la santé et le chakra qu'elle donne et le +1 de caractéristique de la magie innée. En Symbiose (décision R112 : « on ne
  peut que lancer des sorts »), les armes des emplacements sont grisées (sauf l'arme élémentaire de sa magie : R167, et toute arme avec « Matérialiste » : R505) et « Utiliser » à la ceinture aussi, sauf pour un parchemin ; **tous les effets
  passifs restent** : accessoires, bâtons à la ceinture, armure et bouclier (en parade partielle). **Le Potentiel Illimité** (décision R109 : « Le cas du PI est particulier / Il a les bonus de dégâts, d'AM / Mais il
  n'a pas l'immunité à une magie ni même le devoir de choisir une magie ») : en Symbiose, ni magie à choisir ni immunité, l'AM de la posture et son
  bonus de dégâts et de soin (« +5 (+2/NPM) ») sur **tous ses sorts, quelle que soit leur magie** (« Posture Symbiose (Potentiel Illimité) » dans le
  détail ; `postureDuMoment`, `symbiose.potentielIllimite`). Les scores et l'initiative de la fiche, eux, ne changent pas (tableur, contrôles), ni les
  résistances du tableur.
- **Bâtons magiques** (décision R101) : le sac propose « Bâton magique », dont la ligne demande sa magie puis son niveau ; réglé, il prend le nom du
  bâton et peut aller à la ceinture (pas avant). À la ceinture, ses effets passifs (`effetsDeBaton`, lus dans `baton_magique.bonus_brut`) valent pour
  tous les sorts du personnage ; deux bâtons au même effet : le plus fort seul (`effetsDesBatons`).
- **Invocations** (décision R130 : « avoir la liste des invocations possibles pour les sorts qui invoquent des créatures », « Toutes, les miennes
  d'abord ») : sous un sort qui invoque (`regles.invocations`, `creaturesDuSort`), une ligne repliée « Créatures invocables : N à votre portée sur M » :
  celles à la portée du personnage (la combinaison mono et celle de sa seconde magie, l'innée ou l'acquise qui n'est pas celle du sort, jamais le
  Potentiel Illimité ; une marionnette jusqu'au NPM du niveau, `npmMax`, jamais le plafond des sorts du Potentiel Illimité : R188 (2)), puis celles qui demandent un allié (ou au-delà du NPM), un bouton chacune sur la couleur
  de ses magies ; la carte resserrée de la créature choisie au NPM du sort, le « × N » de son coût (R129 ; `lib/creature-npm.mjs#creatureAuNpm`) ; une
  marionnette est la créature d'un NPM : la choisir règle le « × N ». Sous un sort qui sacrifie une invocation (`sacrificeDuSort`) : l'effet « Manteau noir »
  de la marionnette du NPM du sort (le tableau d'« Amélioration cadavérique » est retiré : R237 (7)). Le choix d'une créature
  est un réglage du moment, non enregistré.
- **Sorts du moment** (décision R102) : `sortDuMoment` refait le coût (dons « réduits de 4 », Économe, bâton ; jamais moins de 1 ; Corruption :
  « ou 2 × le coût − bâton » en corruption ; un coût par unité — « Par NPM de la créature invoquée », « Pour 1 dégât supplémentaire », « Par taille
  créée »… : `multiplicateurDuCout`, sans la canalisation ni Échange — se multiplie d'abord par le « × N » de sa case, puis se réduit, Économe
  comptant le NPM de la créature d'une invocation surchargée (pas d'une créature sacrifiée) : décision R129 ; « × N » est un réglage du moment, non
  enregistré, borné par `bornesDuMultiplicateur` : le NPM accessible pour une créature, 30 chakra pour Charge d'énergie, sinon 99 ; **Projectile arcanique**
  (décisions R248, R251) : le « × N » est le nombre de projectiles ; le coût écrit « 4/projectile » et le coût secondaire « +1 au coût de chaque projectile
  supplémentaire » sont lus dans les données (`multiplicateurDuCout`, `progressif: { pas }` ; la même unité des deux, sinon rien n'est deviné), jamais
  par l'id du sort ; N projectiles coûtent 4 + 5 + … + (N + 3), soit 4, 9, 15… et 85 pour dix (`coutProgressifDe`, `cout.fois.progressif`), puis les
  réductions s'appliquent au total), la portée (accessoires, dons, bâton) et les dégâts ou soins d'une écriture sans ambiguïté
  (`lireDegatsDeSort` : crans de dé (Focus, accessoire, « Augmente d'un cran les dés des soins magiques » du Farfadet maritime ; une montée s'arrête au D12, `deMonte`, décision R252 : un D12 monté reste D12, un D20 de nature reste D20, une baisse part de l'échelle entière, D20 − 1 cran = D12), un dé au maximum, bonus des dons, accessoires, bâton, armure élémentaire, Symbiose ; Offensif, Défensif) ;
  une valeur **par tour** (« 3d6 dégâts par tour », « 5d6 + 10 soin/tour ») se compte comme une autre, ses bonus **à chaque tour** (décision R113 :
  « 3d6 dégâts par tour » avec +5 → « 3d6 + 5 dégâts par tour », la période écrite après la valeur) ;
  un sort dont aucun type n'est « Attaque » garde ses dégâts écrits, à son NM : ni bonus de dégâts ni dé en plus, dits non comptés, « ce sort n’est pas une
  attaque » (décision R500 ; les crans de dé, le dé au maximum d'un accessoire, Offensif et Défensif restent ; soins inchangés) ;
  chaque valeur changée en gras souligné, le détail, ce qui n'est pas compté et les rappels des bâtons en infobulle. Les bonus de sorts des dons et
  des armures élémentaires sont lus dans leur texte au build (`lib/sort-bonus-texte.mjs`) ; un bonus lié à une situation n'est jamais compté ; ceux de
  l'armure élémentaire portée comptent toujours (décision R165 : six parties, jamais cassée au sens de R158). « Les dégâts de X, Y et Z augmentent de +N »
  (« Tissière » de l'Anansi et les onze autres dons de cette écriture, plus haut avec les armes élémentaires) ajoute N aux dégâts de chaque sort d'attaque de ces
  magies (décisions R505 et R500 ; R102 : « avoir le calcul des dégâts de chaque sort […] à jour avec différents passifs de classe »), jamais à un soin ni à un sort
  « Fer » (R164) ; « Augmente tous les dégâts de +5 […] » (« Force solaire » du Mage Bleu, R181) l'ajoute de même aux sorts d'attaque de toutes les magies
  (décision R505). **Sorts
  grenades** (décision R114) : « Pardon ?!? » du Grenadier (niveau de classe 20, passif : « Les bombes et les sorts "grenades" font +11 dégâts. ») ajoute
  +11 aux sorts qui portent l'**étiquette** « Sort grenade » (`sort_mot_cle`, migration 0067 : les 14 sorts « Grenade… », `regles.sorts[].mots_cles` ;
  jamais un sort par son nom : `ETIQUETTES_DES_SORTS`) et aux armes de la famille BOMBES (`degatsDArme`, `lib/degats-texte.mjs`). **Sorts fer**
  (décision R164) : « ... Brutale » (Mage Vert, spécialité Mage Émeraude, niveau de classe 10, passif : « (Posture Focus) Les enchantements d'armes sont
  augmentés de +2 ») ajoute, **en posture Focus seulement**, +2 aux dégâts des sorts qui portent l'étiquette « Sort fer » (`sort_mot_cle`, migration 0079 :
  les 13 sorts « Fer… ») : « Les enchantements d'armes » se lisent comme ces sorts (`ETIQUETTES_DES_SORTS`, avec « les sorts "fer" » et « les sorts de
  Fer Élémentaire »), jamais un sort par son nom ni le don par le sien ; leur « +8 dégâts » d'amplification devient « +10 dégâts », « ... Brutale (Mage
  Vert) » dans l'infobulle, cumulé avec le bâton (« Sort qui amplifie dégâts »). Hors Focus, « +8 dégâts » et le bonus « non compté (dans une autre
  posture) » ; les autres sorts d'amplification n'ont rien ; les « 5 points de corruption » de Fer corrompu restent du texte. **Sorts préparés**
  (décision R115) : « Charge lente… » (Mage Rouge, spécialité Rubis, niveau de classe 10 : « Les sorts offensifs préparés infligent +5 dégâts. »)
  ajoute +5 au sort préparé, « … ou rapide » (« Les sorts offensifs non préparés infligent +5 dégâts. ») +5 à tous les autres sorts offensifs, lus
  « d'attaque » (`sort_type` `attaque`, comme le sort que « Préparation » permet de préparer ; décision R132) ; sans sort
  préparé, « … ou rapide » vaut pour tous les sorts d'attaque. Le Mage Vert n'a pas d'équivalent écrit de ces deux dons. « Soralongé » (« Augmente la
  portée des sorts d'attaque chargés de +2 ») donne +2 de portée au sort préparé, le sort chargé (décision R133 : `SORTS_CHARGES`) ; « À l'aise » lui
  donne un NM (décisions R134 et R505, ci-dessus : « le sort influé » y est le sort préparé). Ses autres dons qui parlent du sort influé — « Point Faible », « Visée Laser », « ... Enchanté ! » —, comme
  « Instant Sort » du Mage Rouge (« Préparer un sort de niveau 1 et 2 dans la main devient un IC. »), ne sont pas comptés (aucune décision ne les
  nomme). Une
  **progression par niveau** (décision R110 : arrondi à l'inférieur) : « +2 aux dégâts magiques, qui augmente de +2 tous les 5 niveaux globaux »
  (Elfe argenté ; « +1 … +1 » du Felfe argenté) vaut 2 + 2 × ⌊niveau global ÷ 5⌋ (+2, +4 au niveau 5, +6 au niveau 10… +10 au niveau 20 ; le niveau
  global pour un don de race ou d'ethnie) ; « 3+x […] x = +2 dégâts/6 niveaux » (Mage « Puissance ») vaut 3 + 2 × ⌊niveau de classe ÷ 6⌋.
  `bonusDeSortsDuPersonnage` donne à chaque bonus son niveau de référence (un don de classe qui écrit « niveaux globaux » : le niveau global). Une autre
  écriture d'un bonus de sort « qui augmente de +N tous les M niveaux » (« +2 aux dégâts des sorts, qui augmente… », « La magie innée inflige +2
  dégâts, qui augmente… ») n'est pas comptée, pas même sa base : « Non compté (progression par niveau à préciser) » dans l'infobulle, jusqu'à ce que sa
  lecture soit ajoutée. « +2 aux dégâts avec les armes, qui augmente de +2 tous les 5 niveaux globaux » (Orios ; « +1 … +1 » de
  Drassah'thac Est : des dons de race, que `degatsDArme` ne lit pas dans leur texte) se compte par sa ligne de `don_bonus` (R502). Ne sont pas encore lus du tout (rien n'est compté, pas même
  la base) : « Écaille solide » de la Lamia (AP par partie), « Sournois » du Tueur (« +2d4 dégâts tous les 5 niveaux de classe ») et les tours des Rages.
- **Contrôle** : à chaque enregistrement, le service rend les règles de `v_personnage_controle` que la fiche enfreint, affichées en français
  (`lib/fiche-controles.mjs`) : elles signalent, elles n'empêchent jamais d'enregistrer, et toute fiche est contrôlée, même inachevée (une fiche n'a
  plus de statut brouillon / validé / archivé : demande du propriétaire, migration 0038). Une arme élémentaire d'une magie que le personnage n'a pas
  (`arme_elementaire_hors_magie`, R167) : « Arme élémentaire d'une magie que le personnage n'a pas (ni innée ni acquise) : 1 : Dague de grenat ». Une règle est une **erreur**, sauf le plafond de maîtrise d'une famille, `maitrise_plafond`,
  un **avertissement** (décision R170 ; la gravité est portée par `lib/fiche-controles.mjs`, `GRAVITES_DES_CONTROLES`, `graviteDuControle`, la vue ne
  change pas). Demande du propriétaire : le contrôle n'a plus de cadre dans un onglet, il est **en ligne, directement au-dessus du bandeau** (`#fiche-controles`,
  visible depuis tous les onglets) : les règles à revoir côte à côte, les erreurs puis les avertissements, marqués « Avertissement · » (`controlesParGravite`) ;
  une fiche conforme ou pas encore enregistrée tient en une ligne ; l'explication est en infobulle du titre. Chaque règle est un bouton qui ouvre l'onglet (et le
  sous-onglet) de l'endroit à corriger et y amène. Une **pastille « ⚠ À revoir »** (ou « ⚠ Avertissement », avec le nombre s'il y en a plusieurs) marque ce bloc,
  et une pastille « ⚠ N » l'onglet qui le contient, à côté de « N choix » : elles partent quand la règle n'est plus rendue. La correspondance règle → endroit
  est `ENDROITS_DES_CONTROLES` (`lib/fiche-controles.mjs`, test `fiche-controles` : chaque règle a un bloc de la page). Le message d'enregistrement dit
  « N règles à revoir, M avertissements ». Ce que la base ne contrôle pas encore (bonus d'équipement, nombre de
  sorts par emplacement) n'est montré que comme compteur.
- **Enregistrement** : création (`POST`) puis modification (`PUT` avec la version lue : si quelqu'un a modifié la fiche entre-temps, rien n'est écrasé et
  la page propose de la recharger), suppression (`DELETE` avec la version lue). Sans le service (service arrêté), ou quand il refuse
  l'enregistrement (version changée entre-temps, requête trop volumineuse, fiche refusée), la fiche se remplit et se **télécharge** (« Télécharger »
  reste alors actif, pour ne rien perdre) ; le classeur téléchargé se **réimporte** pour créer le prétiré (ou, après rechargement, mettre à jour le
  prétiré ouvert). La barre,
  le classeur et Google Sheets : voir « Tableur » ci-dessous.
- La page ne crée que des **prétirés** (à personne, visibles de tous) : les fiches de joueur arriveront avec la connexion Discord.

### Tableur : export et import (demande du propriétaire, 2026-10-15)

> La fiche de personnage doit pouvoir être importée et exportée à tout moment depuis un Excel ou Google Sheet et réexportée sous le même modèle.
> Le portrait peut remplacer l'icône du logo en haut à gauche. Inutile de mettre les formules dans le fichier généré, seul le résultat.
> Évidemment toutes les infos ne rentrent peut-être pas dans ces fiches-là. Toute info supplémentaire peut être notée dans les « Notes ».

La barre (demande du propriétaire, 2026-10-15 : « [Nouveau] => Inchangé ; [Exporter(Tableur)] => [Télécharger] Le nom du fichier deviens juste nom
du personnage. Grisé tant que la fiche n'a pas été enregistrée ; [Exporter(Json)] =>[Exporter] Exporte sous le format Google Sheet. ; [Importer] =>
[Importer(PC)] Demande un fichier Xlsx ; [Imprimer] => [Importer(EnLigne)] Demande l'url d'un Google Sheet. » ; précisions choisies : Exporter =
« Créer un Google Sheet en ligne », Importer (en ligne) = « Feuille partagée par lien ») : **Nouveau**, **Télécharger**, **Exporter**, **Importer
(PC)**, **Importer (en ligne)**, Supprimer. Plus d'export ni d'import en JSON (un ancien `.json` choisi par « Importer (PC) » est refusé en le
disant), plus de bouton « Imprimer » (Ctrl+P reste possible : la mise en page d'impression ne change pas).

Barre réordonnée (demande du propriétaire, 2026-12-04) : à gauche **Retour**, **Importer**, **Télécharger** (et « Copier le prétiré » quand il s'applique) ;
à droite Supprimer, **Assigner à** (l'ancien « Ranger au compte », Créateur seulement), **Visible par**, **Enregistrer**. « Importer » ouvre un dialogue
(`#importer-choix`) : fichier du PC (.xlsx, l'ancien « Importer (PC) ») ou Google Sheets (le lien, l'ancien « Importer (en ligne) ») ; « Télécharger »
aussi (`#telecharger-choix`) : fichier pour le PC (.xlsx) ou Google Sheets (l'ancien « Exporter »). « Télécharger » est grisé quand aucune des deux
options ne l'est pas. Plus de bouton **Nouveau** ni de badge du niveau dans la barre : une fiche neuve se crée avec le « + » de « Mes personnages ».

**Nouvelle fiche de joueur** (décision R322, 2026-11-28) : `/fiche/?nouvelle=joueur` (le « + » de « Mes personnages ») ouvre le générateur **vierge**, sans rien créer (« Créée au 1er
enregistrement » : aucune fiche vide ne traîne). Au premier **Enregistrer**, la page envoie `POST /api/personnages/?nature=joueur` (corps : la fiche, comme une création de prétiré ;
`requeteDEnregistrement` de `lib/fiche-copie.mjs`) : le service la range au compte de la session, **privée** (« Comme une copie de prétiré (R320) : visible du joueur et du Créateur, jusqu'à ce qu'il
l'ouvre aux autres. »). Il répond 201 avec `personnage.id`, `nature: 'joueur'` et `visibilite: 'privee'` ; la page bascule sur `/fiche/?id=<id>` (`history.replaceState`) et les enregistrements
suivants sont des `PUT` avec `version`. Un refus (401 : session expirée ; 403 : niveau insuffisant, ou, au site de dev, la porte qui ne laisse créer qu'un Créateur, `acces: 'niveau'`)
se dit sans perdre la saisie (`messageDeNouvelleFiche`) : la fiche reste à l'écran, et Télécharger redevient possible. Un `?id=` l'emporte sur `?nouvelle=` ; l'import d'un classeur avec le choix « créer » (l'ancien « Nouveau », retiré de la barre le 2026-12-04) **reste en mode fiche de joueur** (demande du propriétaire : un joueur parti du « + » ne crée jamais un prétiré par mégarde) :
l'adresse devient `/fiche/?nouvelle=joueur` et le prochain premier Enregistrer fait le POST `?nature=joueur`, aussi après un premier enregistrement ou à l'ouverture d'une fiche de joueur par `?id=`
(`modeDeLaFicheVierge` : mode en cours, ou fiche à l'écran de nature `joueur`). Sans paramètre (prétiré), la création d'un prétiré est inchangée (`POST /api/personnages/`). Droits : Joueur, MJ et Créateur en production, le Créateur seul au site de dev ;
le service est juge, la page ne fait que le dire (le niveau lu dans `window.maverickMoi` ne sert pas à bloquer l'ouverture).

- **Télécharger** : le classeur `.xlsx` au modèle ci-dessous, nommé d'après le personnage seul (`nomDuFichier` de `lib/fiche-tableur-export.mjs` :
  chaque suite de caractères qu'un système de fichiers refuse remplacée par « - », 120 caractères au plus, « Personnage » s'il ne reste rien ;
  « Kaël/Nox » → `Kaël-Nox.xlsx`). **Grisé** tant que la fiche n'est pas enregistrée telle qu'elle est (jamais enregistrée, ou modifiée depuis ;
  infobulle « Enregistrez la fiche pour la télécharger »), sauf quand le service ne répond pas, ou qu'il a **refusé le dernier enregistrement**
  (toute réponse non OK : version changée entre-temps — 409, la fiche ouverte dans un autre onglet, ou un retrait R42 —, requête trop volumineuse —
  413 —, fiche refusée — 400 — ; infobulle « L’enregistrement a échoué : téléchargez la fiche pour ne rien perdre ») : la fiche ne peut alors pas être
  enregistrée, et la télécharger évite de la perdre (`etatDesExports`, recalculé par `etatDesBoutons` de `src/scripts/fiche.mjs` à chaque
  rafraîchissement et à la fin de chaque action ; le refus est oublié quand une autre fiche est à l'écran : relue, enregistrée, rechargée, nouvelle, ou
  nouveau prétiré tiré d'un classeur). Message : « Classeur téléchargé. », suivi de ce que le classeur n'a pas pu garder.
- **Exporter** (Google Sheets) : le même classeur, envoyé dans le Drive de la personne et converti en **nouvelle feuille Google Sheets** à chaque
  export (nommée d'après le personnage). Même condition de grisé que « Télécharger » (après un refus : « L’enregistrement a échoué : exportez la
  fiche pour ne rien perdre ») ; grisé aussi sans **identifiant client OAuth** (variable de
  build `SITE_GOOGLE_CLIENT_ID`, infobulle « Export vers Google Sheets pas encore configuré » ; mise en place : [`deploy/vps/README.md`](../deploy/vps/README.md),
  « Export vers Google Sheets »). La page charge **Google Identity Services** (`https://accounts.google.com/gsi/client`, créé par
  `document.createElement` dès que le pointeur ou le focus approche du bouton : ni balise dans le HTML ni import), demande le droit
  `drive.file` (le site ne voit que les fichiers qu'il crée) dans le clic même (`requestAccessToken`, sinon le navigateur bloque la fenêtre de
  connexion : un message invite alors à cliquer de nouveau), garde le jeton **en mémoire** jusqu'à son expiration (jamais enregistré, jamais
  envoyé au service), puis envoie le classeur à l'API Drive (`POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`,
  `corpsMultipart` de `lib/google-sheets.mjs`). Message « Feuille Google créée. », le rappel « pour la réimporter ici, partagez-la par lien », et un
  lien « Ouvrir dans Google Sheets » (une fenêtre s'ouvre aussi quand le navigateur le permet). La page `/fiche/` porte `<meta name="referrer"
  content="strict-origin-when-cross-origin">` (le reste du site garde `Referrer-Policy: same-origin`).
- **Importer (PC)** : un `.xlsx` (le chemin de l'import ci-dessous ; la lecture sait aussi les `.ods` et `.csv`, que le sélecteur ne propose plus).
- **Importer (en ligne)** : un dialogue (`#import-en-ligne`) demande le lien d'une feuille Google Sheets **partagée par lien** (« Partager », Accès
  général « Tous les utilisateurs disposant du lien ») ; le lien est vérifié dans le dialogue (`idDeFeuille` : `https://docs.google.com/spreadsheets/d/<id>…`),
  puis le **service** télécharge la feuille au format `.xlsx` (`POST /api/classeur/`, [`serveur.md`](serveur.md) ; une page ne peut pas la lire
  elle-même) et la page l'importe comme un classeur de l'ordinateur (dialogue « import-cible », notes datées au nom de la feuille). Une feuille
  non partagée, un lien d'autre chose, une feuille trop grosse : le message du service le dit ; service injoignable : télécharger la feuille
  depuis Google Sheets (Fichier › Télécharger › Microsoft Excel), puis « Importer (PC) ».
- **Version portable** : « Télécharger », « Exporter » et « Importer (en ligne) » masqués (`tools/build-artifact.mjs` : ni téléchargement, ni
  fenêtre de Google, ni service dans un cadre isolé) ; « Importer (PC) » reste.
- **À vérifier avec le vrai Google** (rien n'a pu être essayé contre Google : les tests et la vérification dans Chromium remplacent Google par
  des faux) : la connexion et la création de la feuille sur `dev.maverick-jdr.com`, puis « Importer (en ligne) » de cette feuille partagée par
  lien — ce que la conversion de Google garde du classeur (portrait et sa description « portrait:<empreinte> », couleurs des maîtrises, notes).

- **Le modèle** : « Fiche-de-personnage-Maverick-V15.2.2 ordinateur » du propriétaire, rangé en texte dans `client/src/modeles/fiche-personnage/`
  (14 parties fabriquées par `tools/fiche/modele.py` depuis son `.ods` : aucun classeur binaire dans le dépôt ; fins de ligne LF, `.gitattributes`),
  assemblé au build en `/fiche/modele.xlsx` (`lib/fiche-modele.mjs`, `pages/fiche/modele.xlsx.ts`, mêmes octets d'un build à l'autre). Feuille unique
  « Personnage », A1:BZ75, aucune formule ; le logo (A1 → E5) est marqué « Logo » / « logo ». Les adresses des cases, de ce modèle et de la fiche
  auto, sont dans `lib/fiche-tableur-cases.mjs`.
- **Export** (`lib/fiche-tableur-export.mjs`, `cellulesDeLaFiche`) : les valeurs de la fiche, calculées par les mêmes fonctions du moteur que la
  page, jamais une règle de plus. Deux sommes pour l'affichage, comme la fiche auto : bonus d'une caractéristique = magie + accessoires (G18,
  correction 9 de [`fiche-auto.md`](fiche-auto.md)), acquis d'une compétence = l'acquis calculé (R104 : entraînement, dons, métier, accessoires, rognés
  au plafond) ; dégâts de l'arme forgée (R49), au dé qu'un don donne à sa famille, que le libellé de la famille suit alors (« Bombes (d12) » au lieu du
  « Bombes (d6) » du modèle : « Artilleur », décision R505, `MAITRISES[].libelle` ; l'import ne le relit pas) ; portée d'une arme, celle de la page
  « Armes » (R50 : la portée écrite, 1 par défaut), plus celle des accessoires et des dons (R502) ; « Deux armes : −N % » dans l'effet de l'arme (R46) ; sorts au NM du
  sort ; paliers de résistance et leur effet tels que la base les écrit (R155), leurs cibles dans la case de chaque palier (BI2 à BI12 : les
  magies, les altérations, puis les types physiques, R174 : « Estoc, Frappe, Taille » en BI8 pour le Potentiel Illimité ; non relues), sans la posture du moment (en Symbiose, la magie désactivée garde ses
  listes dans le classeur : R111 ne vaut que sur la page). **L'AP et l'AM de la grille de l'armure** (AI22:AN23, une colonne par
  partie, R108) : ceux de l'armure portée sur chaque partie, 0 sur une partie cassée (`armureParPartie` ; l'« AP Base » et l'« AM Base », AA22 et AA24,
  restent la base : race, ethnie, classes magiques, dons (R177, R502), accessoires), calculés et non relus. Le **bouclier** (R481) : la forme en AA26, ses matériaux et
  l'amélioration en AF26 (« Bois · niv. 2 — +4 AP + matériaux » quand un matériau donne toute la classe ; sinon leurs quantités, « 2 Fer, 1 Mythril,
  2 Bois · niv. 2 — … » ; d'un bouclier incomplet, ses matériaux seuls, sans AP, AM ni solidité), sa classe en AK26, son AP et son AM (calculés et non relus, comme ceux de la grille ;
  0 cassé : R108, `apAmDuBouclier`) en AN26 et AS26, sa
  solidité du moment « N / M » en AX26, relue. La **solidité de chaque partie de l'armure** (ligne « Sol. » de la grille, AI24:AN24, R95) s'écrit
  « N / M », la même sur les six pour une armure à solidité unifiée. La **solidité d'une arme** (AK17, AX17) s'écrit « N / M » : la solidité du moment et le maximum de
  l'arme forgée (R74, `durabiliteDArme`, le calcul R51 de la page « Armes » ; d'une arme élémentaire, 4 + les crans de sa ligne, R167) ; une arme
  élémentaire s'écrit par son nom (« Dague de grenat ») dans la case de l'arme, son niveau dans la ligne « Amélioration » de la case de l'effet, sa
  capacité et l'effet de son tableau à la place de l'effet du catalogue, sa portée (celle du tableau si elle y est écrite, sinon celle de son arme de
  base) ; l'import la relit par son nom (nom, niveau et solidité reviennent ; une composition, un élément, une amélioration de l'élément ou un type de
  dégâts écrits avec elle vont dans `nonRepris`). D'un classeur d'avant (une arme du catalogue, « Élément : X » et « Amélioration de l'élément :
  niv. N » ; à la fiche auto, l'élément en AI17 / AV17 ; « Type de dégâts : … ») : ni l'élément, ni son amélioration, ni le type de dégâts ne sont
  repris (`nonRepris`, R401) ; l'arme garde sa composition et son amélioration ; une arme cassée, « 0 / M », garde ses dégâts en AG10 (ils départagent
  deux armes du même nom à l'import) ; une arme restée dans ARME DE MONSTRES (sans solidité, R45) laisse le « / » du modèle. La case **« Entraînement »** (L42) porte les
  compétences de l'entraînement (R104), « Nom points » jointes par « | » (« Magie 2 | Concentration 10 », la forme de la fiche auto ; une case relue, sa
  suite dans la note si elle est trop longue) ; chaque ligne de texte libre est une ligne « Entraînement : … » de la note, et chaque choix d'acquis d'un don
  une ligne « Acquis au choix : <don> : <compétence> » (« … : Arc 6, Calme 4 » pour une répartition ; les deux choix du Templier, R121, deux lignes dans
  l'ordre, une compétence répétée n'est pas reprise ; un choix d'arme, R119, la famille entre parenthèses : « Flétrisseur (Tueur) : Arme Légère
  (ÉPÉES) » — la famille de la maîtrise au choix de la classe, calculée (R152), pas relue ; la compétence relue si cette famille l'offre ;
  celui d'une armure cassée est écrit comme à l'enregistrement, R157 : `acquisChoixGardes`), et chaque choix de maîtrise d'arme (R148) une ligne « Maîtrise d'arme au choix : <source> : <famille>, <famille>, ? » avant eux (`texteDesChoixDeMaitrise`,
  `lireChoixDeMaitrise` : le titre de la source comme sur la page, « Guerrier (maîtrise 2) », « Maître d'arme (Guerrier) », puis le bandeau de la
  famille de chaque point dans l'ordre, « ? » pour un point pas encore choisi, jusqu'au dernier choisi ; l'accessoire « Un point de maîtrise d'arme »
  garde sa famille dans sa case, « → ÉPÉES »), chaque entrée qu'obtient un don « Variable » du Mage Bleu (R181) une ligne « Don obtenu : <don> (<classe>) :
  <entrée> (<magie>) » avant les acquis au choix (« Mimétisme (Mage Bleu) : Moteur thermique (Feu) », `texteDuDonObtenu`, `lireDonObtenu` ; les choix
  gardés sans effet compris ; relue par les noms du don parmi les dons « Variable » de la classe nommée et de l'entrée sur la ligne de la magie nommée,
  jamais rapprochés : un nom introuvable, un don déjà servi ou une entrée déjà obtenue sont perdus et dits), chaque spécialisation magique choisie (R236) une ligne
  « Spécialisation magique : <magie> : <spécialisation> » (une par magie, dans l'ordre des magies des règles ; `texteDeLaSpecialisation`, `lireSpecialisation` ;
  relue par les noms de la magie et de la spécialisation, jamais rapprochés : un nom introuvable ou un doublon par magie est perdu et dit ; sans case dans
  la fiche auto, comme « Don obtenu »), les dieux choisis après le premier (R478 ; S5 garde le premier) une ligne « Autre dieu choisi : <dieu> » chacun, dans
  l'ordre (relue par son nom ; un nom introuvable, un doublon ou une réponse seule mêlée à un autre dieu sont perdus et dits), et chaque résistance au choix une
  ligne « Résistance au choix : <ligne ou don> : <altération ou magie> » (d'une ligne du tableau de la race : « Écaille draconique : Poison », R124 ; d'un
  don qui laisse une magie au choix ou tirée : « Résilience (Ocultomancien) : Glace », R137 ; une vulnérabilité de la magie innée,
  quand elle en a plusieurs : « Adaptation (Ocultomancien) : Eau », R505 ; la magie tirée d'un don du
  Flagelleur d'un personnage du Potentiel Illimité : « Punis-moi ... (Flagelleur) : Feu », R163 ; relue si c'est une option du choix de la fiche), le « Sexe » une ligne « Sexe : F » ou « Sexe : M » (R511) et chaque choix d'un don une ligne
  « Choix d’un don : <don> : <famille d'armes ou endroit> » (R507, R510 ; relue si c'est une option d'un don de la fiche) ; le nom et le type du modèle restent. Les dés de maîtrise
  calculés (`maitrisesParFamille`, R148, R149 : 5 au plus) sont remplis de gris (`REMPLISSAGE_DE_ATTEINT`), la posture du moment marquée « ✔ ». Ce qui n'a pas de case (bi-classe, caractéristique du
  Potentiel Illimité, gains de niveau — deux totaux, R73 : « Gains de niveau : santé X, chakra Y » ; la note d'un classeur exporté avant, niveau par
  niveau, se relit sommée, le dé « les deux » sur chacun —, NM offerts de livre (« NM offerts : Boule de feu (livre 1) » : chaque livre de la fiche, dans l'ordre de l'entraînement, son sort choisi ou non, R169 ; relus sur n'importe quel sort, le nom cherché dans la liste des sorts, puis dans `sortsDesLivres`, puis dans toutes les règles : seul un sort inconnu, ou un nom qui en désigne plusieurs, est perdu ; un second livre du même sort aussi, R26), NM du MJ de la fiche (R118 :
  « NM du MJ : 2 » ; un classeur d'avant les écrit sort par sort, « Boule de feu (livre 1, MJ 1) », relus comme NM du MJ de la fiche), magie de la symbiose (R100 : « Magie de la symbiose : Glace », relue si c'est une magie du personnage), sort
  préparé (R115 : « Sort préparé : Boule de feu (jet 57, posture Offensif) », le nom seul sans jet ni posture ; préparé en Mode Hyper ou au Mode
  Hyper 100 %, R172 : « (jet 57, posture Offensif, Mode Hyper) », « (jet 57, Mode Hyper 100 %) », relus dans `prepare_hyper` et `prepare_cent`,
  cohérents ; sa plage de critique figée, R182 : « (jet 57, posture Offensif, critique 1 à 12) », relue telle quelle dans `prepare_critique` si elle
  va de « 1 à 1 » à « 1 à 15 » (le bas de la plage « 1 à N », puis la constante `critique.plafond`), sinon perdu et dit, jamais recalculée, absente d'une fiche d'avant ; relu si c'est un sort de la liste que le don de préparation de la fiche autorise, son jet de 1 à 100 et sa posture une des six, sinon
  perdu et dit : `texteDuSortPrepare`, `lireSortPrepare`), Mode Hyper (R172 : « Mode Hyper : actif, 100 %, semaine 0/1 », écrite seulement quand il est actif ou que le compteur n'est pas
  au maximum ; relue si le niveau du classeur le débloque, sinon perdu et dit : `texteDuModeHyper`, `lireModeHyper`), compteurs entamés des actions
  (R173 : « Compteur d'action : Méditation (Humain) 1/3 [race:don-de-base:races/humain] », une ligne par compteur sous son maximum ; la clé entre
  crochets est relue si la fiche importée a cette action à compteur, sinon perdu et dit : `texteDuCompteurDAction`, `lireCompteurDAction`), dons, sorts, objets et événements au-delà des places du modèle : 7 dons par classe, 20 sorts,
  48 objets, 4 événements ; un événement par ligne non vide de `evenements`, blancs de bord retirés : lignes vides et retraits ne reviennent pas) va dans la case **NOTE**, sous les notes du joueur et la ligne `MARQUEUR_DES_NOTES`, en lignes « Clé : valeur » que
  l'import relit ; suivent des lignes d'information refaites à chaque export (résistances au choix, « Mode Hyper 100 % : débloqué », choix à faire),
  que l'import ignore. La note ne porte que des **données du personnage**, jamais un texte de règles. Le classeur est écrit par
  `lib/tableur-ecriture.mjs` (le modèle, ses styles gardés, les valeurs, les fonds, la taille des polices réduites, le portrait).
- **Écritures courtes** (pour que les cases que l'import relit tiennent d'ordinaire) : un accessoire, l'effet sur une ligne, « <libellé>[ = valeur][ →
  compétence ou famille choisie] » (« <propriété> : » devant seulement quand le libellé seul ne suffit pas : vide, comme « Attaque : », ou partagé par
  plusieurs propriétés, comme « MALÉDICTION »), « Maudit » sur sa ligne (un classeur d'avant R97 : son nom, son « Effet : <texte> » hors table, et les
  « Accessoire Ceinture : … », « Accessoire Autre : … » de la note vont dans `nonRepris`) ; l'armure sur une ligne (AQ21, R95, R165), « <armure> · amél. niv. N (effet) », de base ou élémentaire (son nom, son amélioration du tableau
  élémentaire ; l'import la reconnaît à son nom), avec les statistiques du catalogue (AP, AM) quand la case les tient, sans elles sinon, puis sans l'effet
  de l'amélioration ; « Nom Armure » (AD22) : l'armure, de base ou élémentaire. Un classeur d'avant R165 (« · élément <nom> · amél. élément niv. N »), comme
  la fiche auto (l'élément écrit par sa magie), donne une fiche d'avant : la page la convertit comme la base vivante (l'élément devient l'armure, l'armure
  d'origine et sa solidité notées, datées), puis retire et note une armure hors de la liste. Une case d'une seule rangée (description et
  colonnes d'un sort, dons de base, de race et du métier) écrit ses parties sur une ligne, séparées par « · ». L'import lit aussi l'ancienne
  écriture (« Caractéristique : Force » puis « → … » sur sa ligne ; « Torse : … · Amélioration : niv. 1 — … » ; parties sur plusieurs lignes) ; d'un
  classeur d'avant R95, une ligne par pièce, il garde la première dans l'ordre des emplacements (l'armure complète d'abord), les autres vont dans `nonRepris`.
- **Textes trop longs** (« toute info supplémentaire peut être notée dans les Notes ») : la page lit la taille des cases du modèle
  (`zonesDuClasseur`) et mesure chaque texte (`lib/tableur-mesure.mjs` : chasses de Calibri et d'Arial). Une case de plusieurs rangées prend le retour
  à la ligne ; une case d'une rangée rapetisse son texte (réduction au besoin, jusqu'à 60 %, comme les noms et types de dons du modèle) ; s'il ne tient
  toujours pas, la case en garde le début, fini par « … », écrit à 60 % (comme ses voisines réduites de la même colonne). Chaque case est **relue**
  (l'import en tire un choix du personnage : noms, sorts et NM, noms des dons, accessoires, ceinture, inventaire, événements, armure et solidité de ses parties,
  composition, amélioration, effet en plus et solidité d’une arme ou d’une arme élémentaire, choix du métier, entraînement…) ou **affichée** (un texte de règles ou un
  calcul que le site
  refait : type, coût, portée, zone et description des sorts, type et effets des dons, textes de la race, don de base, artisanat, Mode Hyper,
  résistances, dégâts, effet du catalogue d'une arme, titres…). Une case affichée coupée perd sa fin, **sans rien dans la note** ; seule la part
  relue d'une case coupée a une suite dans la note (« Suite de la case AA51 : … », sauts de ligne en « ⏎ »), que l'import recolle avant de lire la
  case. Une case à la fois relue et affichée écrit d'abord ses lignes relues : l'effet d'une arme (AA13, AN13) donne la composition, l'amélioration
  et l'effet en plus (plus de lignes « Élément » ni « Amélioration de l'élément », R167 ; relues encore d'un classeur d'avant), puis l'effet du catalogue, « Deux armes » et « Non compté » (`partiesDeLArme`) — une ligne « Deux armes :
  … » ou « Non compté : … » que la fiche relue n'écrit plus (celle de Vieille Branche d'un classeur exporté avant R107) n'est jamais reprise comme effet
  en plus, hors du bloc « Effet en plus : » (`lireEffetDArme`) ; une telle ligne, qui n'est pas celle que la fiche écrit aujourd'hui pour cette arme,
  est dite par une remarque qui la cite (« … non reprise (recalculée par le site) », `ecartees`), dans tout classeur ; le métier (L41), les
  rangs à choix « → compétence », puis les autres rangs et l'artisanat (`partiesDuMetier`). Un texte affiché coupé sert encore à départager deux
  homonymes (sorts, armes) par son début. Une note qui déborde elle-même s'aligne en haut : ses premières lignes restent lisibles à l'impression.
  Google Sheets ne réduit pas un texte : il rogne ce qui dépasse.
- **Plus de 32 767 caractères** (ce qu'une case de tableur garde) : dans la case NOTE, le marqueur et les lignes qui le suivent restent toujours
  entiers ; les notes du joueur sont raccourcies (fin remplacée par « … »), puis, s'il le faut encore, les dernières lignes de données retirées
  (une dernière ligne « Lignes retirées (case NOTE pleine) : N » le dit, et l'import le rappelle).
  Chaque perte est un avertissement (`avertissements` de `cellulesDeLaFiche`) que la page ajoute à son message : « Classeur téléchargé. Notes trop
  longues pour une case de tableur (32 767 caractères) : les N derniers caractères ne sont pas dans le classeur. » (« Télécharger » ; « Feuille Google
  créée. Notes trop longues… » pour « Exporter »), sur le ton « attente » (au lieu de « ok », `messageDExport`). À l'import, une remarque le dit.
- **Portrait** : la vignette cadrée de la page (JPEG) remplace le logo en A1, décrite « portrait:<empreinte de l'image d'origine> » ; sans portrait,
  le logo reste, décrit « logo ». Le fichier s'appelle « <nom du personnage>.xlsx » (`nomDuFichier`, plus haut).
- **Lecture** (`lib/tableur-lecture.mjs`) : `.xlsx` (Excel, Google Sheets, LibreOffice), `.ods` (LibreOffice ; les blancs d'une case lus comme
  LibreOffice les relit), `.csv` (« ; », « , » ou tabulation ; UTF-8, UTF-16 ou Windows-1252) ; aucune formule évaluée (le résultat en cache) ;
  d'un `.xlsx`, une date se lit JJ/MM/AAAA et un pourcentage « 18 % » (un `.ods` porte le texte affiché) ; un `.xls` ou un classeur protégé par mot
  de passe est refusé en le disant. Bornes, pour un onglet de navigateur : 16 Mio par partie et 64 Mio en tout une fois décompressés (tailles
  annoncées vérifiées avant toute décompression, puis tailles réelles), 500 000 cases par feuille, 40 000 caractères par case (au-delà, la case est
  coupée et l'import le dit).
- **Import** (`lib/fiche-tableur-import.mjs`, `ficheDuClasseur`) : l'onglet « Personnage » s'il suit le modèle ordinateur ou la **fiche auto
  V15.2.2** (voir [`fiche-auto.md`](fiche-auto.md)), sinon le premier onglet qui suit l'un des deux (`feuilleDeLaFiche` : un onglet renommé ou
  déplacé est retrouvé à son contenu, et le message le nomme). Un nom se retrouve dans son contexte (sorts : les magies du personnage ; dons et
  spécialités : la classe ; ethnie : la race…), par sa clé puis par l'ancienne graphie gardée dans l'identifiant (depuis la migration 0006, un nom
  corrigé garde son identifiant : « Démon d'Eau Noire » mène à Eaunoire, R21, migration 0012) ; rien n'est rapproché par vraisemblance. Puis la même chaîne que la
  page (caractéristiques complètes, ethnie imposée, magie acquise valable, classes selon la magie innée, dons et choix de métier valables,
  choix de maîtrise valables, `maitriseChoixValables`). Les écritures de la page (lignes de la note, objets, accessoires, armure, effet d'une arme, choix du métier) se relisent par les
  lecteurs de `lib/fiche-tableur-export.mjs`, qui les écrit (un seul jeu de lecteurs ; la fiche auto a les siens). Ce que la fiche calcule n'est
  pas relu, sauf pour retrouver un choix que le classeur n'écrit pas, dit dans `remarques` (sauf le mode bi-classe et la spécialité tirée d'un don
  de spécialité) :
  - **bi-classe** : la ligne de la note ; sinon deux classes au niveau global, sous le niveau 20 (R2 : en mono-classe, la classe 1 est à deux fois
    le niveau global, 20 au plus ; au niveau 20, les deux s'écrivent pareil : mono-classe) ;
  - **acquis** : il se calcule (R104), l'acquis écrit n'est pas repris ; il est comparé au calcul, le bonus du métier que le classeur comptait remplacé
    par celui de la base — pour un classeur de la page, celui de la base, qu'elle a écrit ; pour un classeur qui n'en vient pas (fiche auto, modèle
    rempli à la main), **celui qu'écrit sa case L41** (R72 : « Le métier suit la base » ; `bonusDuMetierEcrit`). Plus que le calcul : une ligne de
    `nonRepris` (« Acquis Arbalète : « 6 » dans le classeur, 0 calculé (l'acquis se calcule : … ; décision R104) », des points saisis que la fiche n'a
    plus) ; moins : une remarque (le calcul compte davantage : dons, armure, métier). Avant, un **choix « X ou Y »** d'un don que le classeur ne dit pas (fiche
    auto, classeur de la page d'avant R104) est déduit quand une seule option l'explique — celle dont l'acquis écrit dépasse le calcul de la valeur du
    bonus (un arbitrage, dit par une remarque : « Acquis au choix de Épéiste (Guerrier) (+5 %) déduit : Arme Légère (l'acquis du classeur) ») ; une
    répartition (« à répartir au choix ») ne se déduit pas, ce que l'acquis écrit a de plus pouvant venir d'ailleurs : elle reste à faire. Une remarque de synthèse quand l'ancien bonus du
    métier n'est pas celui de la base (« Métier Acrobate : le classeur comptait Esquive +2, Réflexe +2, Ruse +2 ; la base donne Esquive +3, Réflexe +3 :
    les acquis suivent la base (R72) ») ; une case L41 qui ne se lit pas exactement (liste en « OU » sans « → », liste où se mêlent compétences et
    autres mots, nom de compétence écrit avant son « N% » (« Esquive +3% ») ou pris dans d'autres mots (« aux jets d'Esquive »), nombre précédé d'un
    signe moins, décimal, case coupée dans un bonus) : le bonus de la base, et « à vérifier » si le métier en donne un ; un métier introuvable : son
    ancien bonus est retiré quand même, et dit. L41 se lit comme la page l'écrit (rangs à choix « … → Compétence », « → ? » pas choisi ; l'artisanat
    « = N % » n'est pas un bonus) et comme la fiche auto (« 4% Connaissance. … », « Bonus +2% Reflexe, Esquive et Ruse. ») ; le test relit la case de
    chaque métier de la base, pour chaque choix ;
  - **entraînement** : la case L42 lue en compétences (« 2 Magie | 10 Concentration » ou « Magie 2 | Concentration 10 », `bonusDEntrainement`), une
    ligne chacune ; une case qui ne se lit pas ainsi (le texte libre d'avant, R71), une ligne de texte libre par ligne de la case ; puis les lignes
    « Entraînement » de la note ;
  - **gains de niveau** (classeur qui ne vient pas de la page, sans la ligne de la note) : deux totaux (R73 : « gains = maximum lu − le reste du
    calcul »), le maximum de santé et de chakra lu (fiche auto : F14, M14 ; modèle ordinateur : le « b » de « a / b ») moins ce que la fiche calcule
    sans gains (race, ethnie, magies, classes, dons (R502), accessoires : `gainsDesMaximums`) ; une remarque dit la déduction (« Gains de niveau déduits des
    maximums du classeur (santé 60, chakra 150) : santé 41, chakra 121 »), « à vérifier » quand un maximum est sous ce calcul (ramené à 0) ou que le
    total sort de ce que donnent les niveaux atteints (« : hors du total à saisir (152 à 166), à vérifier » : `gainsDeNiveau`, la règle
    `gains_niveau`) ; d'un Potentiel Illimité inné, aussi quand la santé déduite passe son plafond (R225, R230 (2) : « santé au-delà du plafond de
    Potentiel Illimité (S / au plus P), à vérifier », `gainsDeNiveau().potentiel`, le calcul du moteur et de la règle `gains_sante_potentiel`), sans
    rien refuser ni réécrire ;
  - **NM** : une fiche auto ne dit pas lesquels viennent d'un livre ou du MJ (R26, R118) : tous comptés, et dit si cela dépasse les NM gagnés ;
  - **maîtrises d'armes** (R148, R152, R153) : les choix se relisent dans les lignes « Maîtrise d'arme au choix » de la note (la source par son titre
    parmi celles de la fiche, chaque famille parmi les options de son point ; un point que la source n'a pas, une famille qu'elle ne propose pas : dits),
    la famille de l'accessoire dans sa case. Les dés de la grille (couleurs ou marques du modèle ordinateur, « Nd » de la fiche auto) se calculent : ils
    sont comparés au calcul, comme l'AP et l'AM ; une famille qui a plus de dés écrits que calculés, ou une arme choisie écrite avec une autre famille
    que la maîtrise au choix de sa classe, donne une ligne de `nonRepris` au texte de la note datée de la base vivante (`texteDesMaitrisesDAvant`) :
    pour un classeur d'avant la refonte (sans ligne « Maîtrise d'arme au choix »), « Maîtrises d'armes avant la refonte : « ÉPÉES 2D10, DAGUES 3D6 ;
    arme choisie : Flétrisseur (Tueur) DAGUES » (non reprises : aucun choix n'est posé, les maîtrises se choisissent sur la fiche ; décision R153) »,
    sinon « Maîtrises d'armes du classeur : « … » (non reprises : la fiche les calcule d'après ses choix ; décision R148) ». Aucun choix n'est déduit
    des dés ; la compétence d'une ancienne arme choisie est gardée comme choix d'acquis (R152) et compte dès que la maîtrise au choix posée l'offre ;
  - élément d'armure écrit par sa magie (fiche auto) : l'armure élémentaire de cette magie et de la catégorie de l'armure ; caractéristique du
    Potentiel Illimité d'après le bonus ; compétence d'un accessoire « Compétence X » de la fiche auto d'après la case « Entraînement » ; sans
    remarque, la composition d'une arme absente : le fer (R49), comme sur la page.
  Un nombre : celui qu'écrit la case quand elle montre « % » (« 20% » = 20) ; un décimal où la fiche veut un entier est arrondi vers le bas (une
  remarque). **Rien ne se perd sans être dit** (`nonRepris`, une ligne par information avec sa valeur) : nom introuvable ou ambigu, ce que la chaîne
  de la page retire, la case « Ambidextrie » de la fiche auto (l'attaque à deux armes est calculée, R46) ; dans le modèle ordinateur, les saisies
  sans place sur le site (sac de l'inventaire en AA38), un AP ou un AM de la grille de l'armure autre que celui que calcule le site (R108 ; sans armure
  reconnue aussi), de même pour l'AP et l'AM du bouclier (AN26, AS26 : 0 cassé, R108 ; sans bouclier complet aussi), une composition de bouclier
  qui ne se lit pas entière (ci-dessous), une solidité de bouclier sans bouclier complet ou illisible, une solidité d'arme illisible,
  sans arme reconnue ou pour une arme sans solidité (ARME DE MONSTRES), une ligne de « Bonus/ Malus » (AQ21) qui ne nomme pas d'armure, une pièce d'armure au-delà de la première (R95), la solidité d'une partie
  de l'armure illisible ou sans armure reconnue, une
  ligne de note en double (la première compte), une image hors de A1 ou une seconde image. Les **matériaux du bouclier** (R481) se relisent de AF26 (« Fer », « 2 Fer, 1 Mythril, 2 Bois »,
  « Fer ×2, Mythril ×1 ») : un seul nom sans quantité donne toute la classe de la forme ; une somme différente de la classe est gardée telle quelle (le
  contrôle `bouclier_quantites` la signale). Rien n'en est repris, et la case est citée entière, pour un nom inconnu, une matière sans forme, une quantité
  nulle ou illisible, un matériau écrit deux fois, plus de matériaux que la constante `bouclier.materiaux_differents_max` ou plusieurs noms sans toutes
  leurs quantités. **Relus** aussi : l'**entraînement** (L42, R104), dans les
  deux dispositions, en lignes de compétence (recollé à sa suite dans la note quand la page l'a coupé) ; dans le modèle ordinateur, la **solidité** de chaque arme
  (AK17, AX17, R74 : « N / M » lu sur la ligne d'arme finale, composition et amélioration relues ; à son maximum ou au-delà, rien d'enregistré ; le
  « / » du modèle n'est pas une valeur ; un décimal arrondi vers le bas, dit) et celle de chaque partie de l'armure (AI24:AN24, R95 : à son maximum,
  rien ; une armure à solidité unifiée prend la plus basse) ; la « Solidité » de la fiche auto (AK15, AX15) n'est qu'un maximum
  calculé, jamais relu. Remarques encore : un maximum de solidité écrit autre que celui du site (R51) ; « Nom Armure » (AD22, toujours lu) qui ne
  nomme pas l'armure de AQ21 (ou, d'un classeur d'avant R95, ses pièces) ; un maximum de solidité de l'armure écrit autre que celui du site (R77, R95) ; lignes libres sous « Effet en
  plus » (AA13) reprises comme effet en plus de l'arme ; case relue finie par « … » sans sa suite dans la note, quand la page a dû retirer des lignes de données (sinon le « … » est celui du joueur) ; case NOTE pleine ; un `.csv` du
  modèle ordinateur sans choix de maîtrise dans la note ne porte pas les couleurs des dés, que la page ne peut donc pas noter (`REMARQUE_MAITRISES_CSV`). Le type d'un événement (colonne I, rangées 71 à 74) entre
  dans son texte, « titre (type) : texte ». Dans la note, c'est le **dernier** marqueur qui compte (des notes collées peuvent en contenir un). Le
  tout s'ajoute à la fin des notes, sous une ligne « [JJ/MM/AAAA] Import du classeur « <fichier> » : » ; pour un fichier exporté par la page, il
  n'y a rien.
- **Où va la fiche importée** : le message « Lecture du classeur… » est retiré, puis, si un prétiré enregistré est ouvert, le dialogue « Importer la
  fiche » (`#import-cible`) propose de le **mettre à jour** (il garde son identifiant et sa version), de **créer un nouveau prétiré** (l'un et l'autre
  oubliés) ou d'annuler, en rappelant la perte des modifications non enregistrées ; sinon, une confirmation s'il y a des modifications. De même
  pour une feuille d'« Importer (en ligne) ». Rien n'est enregistré avant « Enregistrer ». Le **portrait** (`portraitDeLImport`) : celui de la fiche ouverte, avec son cadrage,
  quand le classeur porte son empreinte (exporté par la page avec ce portrait), ou pour une **mise à jour** depuis un classeur sans image (fiche
  auto, `.csv`, export sans portrait) ; sinon l'image ancrée en A1 qui n'est pas le logo (celui du modèle, ou celui, plus grand, d'un classeur
  d'origine : `estLeLogoDOrigine`, R480), réduite comme une image choisie (cadrage par
  défaut ; illisible, elle est dite dans les notes et l'on fait comme sans elle) ; un **nouveau prétiré** tiré d'un classeur sans image n'a pas de
  portrait.
- **Messages** (`messageDImport`, `messageDExport`) : « Classeur importé (modèle ordinateur|auto[, onglet « <nom> »])[ : N informations sans
  équivalent et N remarques ajoutées aux notes]. Enregistrez pour mettre à jour « <nom> » | créer le prétiré. » (l'onglet n'est nommé que si ce
  n'est pas « Personnage » ; un `.csv` n'en a pas) ; une erreur : « Ce classeur n’a pas pu être lu : <raison> » ; l'export : « Classeur téléchargé. »
  (« Télécharger ») ou « Feuille Google créée. » (« Exporter »), suivi de ses avertissements (`messageDExport(avertissements, debut)` ; « Classeur
  exporté. » par défaut).
- **Aller-retour** (`test/fiche-tableur-aller-retour.test.mjs`) : export → `.xlsx` → lecture → import redonne la fiche, sans rien dans les notes, et
  l'export de la fiche relue redonne les mêmes cases, pour une fiche riche (débordements et textes coupés compris, une arme abîmée et une arme cassée,
  des gains de niveau, un entraînement long sur trois lignes, coupé, sa suite dans la note), une bi-classe au Potentiel
  Illimité, les personnages fil rouge du guide et les deux fiches auto du propriétaire ; des notes trop longues reviennent raccourcies, avec toutes
  leurs données ; par un `.csv`, tout revient, maîtrises comprises (les choix sont dans la note, les dés se calculent) ; une fiche des choix de
  maîtrise de chaque genre (maîtrise au choix, ligne à répartir, dons limité et sans limite, points laissés à choisir, accessoire) revient à
  l'identique, `maitrise_choix` compris. L'aller-retour exact vaut pour le `.xlsx` ; les blancs d'une
  case d'un `.ods` se lisent comme LibreOffice les relit (`test/tableur-lecture.test.mjs`).
- **Modules** : `zip.mjs`, `xml-mini.mjs`, `tableur-lecture.mjs`, `tableur-ecriture.mjs`, `tableur-mesure.mjs`, `fiche-tableur-cases.mjs`,
  `fiche-tableur-export.mjs`, `fiche-tableur-import.mjs` (dans `client/src/lib/`) : purs, sans DOM ; parmi les scripts de page, seul
  `src/scripts/fiche.mjs` les importe (un module partagé entre deux scripts de page casse la version portable), jamais `lib/text.mjs` (`cle()` de
  `fiche-tableur-cases.mjs` le remplace) ; `fiche-modele.mjs` (Node : il importe `zip.mjs` pour assembler le modèle) ne sert qu'au build et aux
  tests. Ce que la page fait d'un classeur hors du DOM (onglet, portrait, messages, nom du fichier, état des boutons) est testé dans
  `test/fiche-tableur-page.test.mjs`. `lib/google-sheets.mjs` (Google : identifiant client, lien d'une feuille, envoi à l'API Drive) suit la même
  règle (seul script de page : `src/scripts/fiche.mjs` ; le service et la page Astro l'importent aussi), sans aucun import (`test/google-sheets.test.mjs`).
- **Décisions du 2026-10-15** (questions Q6 à Q11 de [`sql/a-valider.md`](sql/a-valider.md)) : les paliers de résistance sont =0, ÷3, ÷2, x2,
  x3, x4 (R155 du 2026-10-22, qui remplace R70 et ses ÷4, x4, x8 de la fiche auto : les valeurs du modèle ordinateur ; l'export écrit ceux de la base,
  les dégâts reçus divisent par 3 exactement, arrondi à l'inférieur) ; la case « Entraînement » est
  un texte libre de la fiche (R71, remplacée le 2026-10-17 par des lignes : R104) ; à l'import, le métier suit la base (R72) ; les gains de niveau sont deux totaux (R73) ; la durabilité d'une arme se
  note (R74) ; un texte de règles trop long est coupé par « … » (Q11).
- **Questions ouvertes** : « Vague déferlante » (Corruption et Arcane) reste ambiguë dans les lignes de la note d'un Potentiel Illimité qui aurait les
  deux ; maximum de solidité d'une arme élémentaire (Q12) : [`sql/a-valider.md`](sql/a-valider.md). Les bonus d'acquis des dons que la fiche ne comptait
  pas (Q22 à Q31) sont tranchés par les décisions R119 à R128 (« l'arme choisie », le Drakos orange, le plafond du Mort-vivant, rien à compter à la main).

**Arme légendaire** (R524) : son nom dans la case de l'arme ; dans celle de l'effet, « Arme d'origine : … », « Prise : … » ou « Nombre : … » (relues), puis ses effets. L'import la retrouve à son nom ; sans arme d'origine lisible, il la pose et le dit. Une arme que les règles ne proposent plus est écrite « (arme légendaire non proposée) » et signalée à l'export.

## La page `/personnages/`

La liste montre les personnages que la session voit : les prétirés (visibles de tous, sans session) et, avec une session, les fiches de joueur que la base lui ouvre
(décision R318, « Joueurs, prétirés, groupes et visibilité » plus bas). Elle est rangée en trois sections, sous un seul en-tête de colonnes : **Mes personnages**
(les fiches rangées au compte de la session, `a_moi`, section vide mais visible pour une session connectée : le lien « Mes personnages » de l'Espace joueur et du
profil mène à `/personnages/#mes-personnages`), les **Prétirés**, puis les **Fiches des joueurs** (celles des autres comptes qui se voient, avec le nom de leur propriétaire sous la
ligne). Une section vide est cachée ; filtres et tri valent pour les trois (`sectionsDeLaListe`). Colonnes de chaque ligne (demande du propriétaire, 2026-10-14) : **portrait** (le carré cadré de l'image, le logo en attendant ;
l'image vient de `GET /api/personnages/<id>/portrait/`, la liste n'en reçoit que l'empreinte et le style du cadrage), **nom**, **race**, **magies** (une
case : l'innée puis l'acquise, « Feu, Eau »), **classes** (demande du propriétaire, 2026-10-29 : une case, par rang, la spécialité entre
parenthèses s'il en a une, « Guerrier (Épéiste), Mage » : la classe telle que la base la donne, la spécialité avec juste une majuscule,
le reste en minuscules, « ÉPÉISTE » → « Épéiste », `classesDe`, `casseDeSpecialite` ; la base et la fiche gardent leur casse) et **niveau** (trié par l'XP). **Toute la ligne est le lien vers la fiche** (le nom n'a pas l'air d'un lien),
et sa bordure prend la couleur de la magie innée, en dégradé vers celle de l'acquise en bi-magie (celles des pages de magie : les classes de la palette
de chaque magie, `data-couleurs`, posées au build ; le script pose sur la ligne la classe de l'innée et la classe de second rang de l'acquise,
`classesDeBordure`, jamais une couleur). Chaque colonne sauf le portrait **se trie** dans les deux sens (bouton dans l'en-tête) ; filtres : texte (nom, surnom, origine,
sans accents), race, magie (innée ou acquise), classe (1ʳᵉ ou 2ᵉ), niveaux, règles à revoir. Pas de phrase d'introduction ; le seul bouton de création est le « + » de « Mes personnages » (R322, plus bas). Filtres et tri vivent dans l'adresse de la page : une recherche se garde et se partage. Logique pure
et testée : `lib/personnages-liste.mjs`.

**Fiches sans joueur** (R433, R431) : une quatrième section, `#fiches-sans-joueur`, liste les fiches détachées (`nature: "detachee"`, compte effacé ; R313 (2)) que la session voit, cachée si vide
(`sectionsDeLaListe(…).sans`) ; comme « Fiches des joueurs », elle disparaît avec « Mes personnages seulement ». Sous chaque carte, pour une session Créateur et si le service dit `peut_ranger`
(`peutRangerUneFiche`), « Ranger au compte… » : un menu des comptes Joueur, MJ ou Créateur de `GET /api/utilisateurs/` (`comptesPourRanger`), une confirmation, `PUT /api/personnages/<id>/proprietaire/` ;
la réponse met la liste à jour (`ficheRangee` : la fiche devient une fiche de joueur privée de ce compte et quitte la section).

**« Mes personnages seulement »** (R330) : une case des filtres, cochée par défaut (`mes` dans l'adresse, `mes=0` décochée ; vers `#pretires` ou `#fiches-des-joueurs` elle part
décochée). Cochée, la liste ne garde que les fiches de la session et sa dernière colonne, toute à droite, est **« Visibilité »** : un œil ouvert (Tous), mi-clos (MJ) ou fermé (Privé)
(`TRACES_DE_L_OEIL`) ; décochée, cette colonne est **« Joueur »**, le nom d'affichage Discord du propriétaire (vide pour un prétiré). La case ne s'applique et ne se montre qu'à une
session qui a des fiches ou un niveau connu (`mesSeulement`) : un visiteur et la version portable voient tout. Les magies d'une bi-magie portent leur spécialisation entre parenthèses,
comme les classes (« Feu (Cendre), Ombre (Songe) », `magiesDe`).

**Réglages d'une fiche, sur sa page** (R318, déplacés de la liste par R330 ; `scripts/fiche.mjs` et `lib/fiche-visibilite.mjs`, le niveau de la session vient de la réponse de `GET /api/moi/` que `scripts/compte.mjs` publie (`window.maverickMoi` et événement `maverick:moi` sur `document` : une seule demande par page, jamais une seconde ici), et le service reste
juge de chaque droit) :
- **« Visible par »**, à côté d'« Enregistrer », sur une fiche de joueur que la session règle (la sienne, ou toute fiche pour une session Créateur) : un menu déroulant « Tous », « MJ »,
  « Privé » (`VISIBILITES`, sans parenthèses depuis R330). « MJ » n'est proposé qu'à une session de niveau MJ ou Créateur (« option accessible que pour les MJ ») ; une fiche déjà en
  « MJ » l'affiche, non rechoisissable pour qui ne le peut pas (`optionsDeVisibilite`). Un changement part aussitôt (`PUT /api/personnages/<id>/visibilite/`), puis la fiche est relue
  (sa version change) : une saisie en cours est gardée si seul le réglage a changé (`memeContenuHorsReglages`). Un échec dit pourquoi et que rien n'a changé (`messageDuReglage`).
  Une fiche de joueur neuve (`?nouvelle=joueur`) le montre grisé sur « Privé », sa visibilité à la création. Jamais montré sur un prétiré ni à qui ne peut pas s'en servir (`peutRegler`).
- **« Assigner à »** (« Ranger au compte » jusqu'au 2026-12-04), dans la barre de la fiche enregistrée (prétiré compris) pour une session Créateur seulement (`peutRanger`) : un menu des comptes de `GET /api/utilisateurs/`
  (nom d'affichage et niveau, sans le propriétaire actuel : `comptesRangeables`), une confirmation, `PUT /api/personnages/<id>/proprietaire/`, puis la fiche est relue.
- **Partage à des joueurs** (R432) : la fiche ne le propose plus (demande du propriétaire : « Quand on aura fait les groupe, le partage sera automatique
  avec les membres du groupe » ; ce partage automatique reste à faire, E9). Le service garde `GET` et `PUT /api/personnages/<id>/partage/`, la table
  `personnage_partage` et ses effets sur la visibilité (R435), pour plus tard.
- **« Retour »** (R330), en tête de la barre : vers la liste d'où l'on vient (filtres compris), sinon `/personnages/` ; il remplace le surtitre « Fiche de personnage · prétiré · tous les personnages ».

**Sous la ligne d'un prétiré**, dans la liste (hors du lien, qui est la ligne entière) :
- **« Copier le prétiré »** (R320), sous chaque prétiré (`peutCopier(niveau, fiche)` : nature `pretire` et session Joueur, MJ ou Créateur ; un Observateur ou un visiteur ne le voit pas, et le
  service refuse) : un réglage de la ligne, sous le lien, pas un bouton de création de la page. Il envoie `POST /api/personnages/<id>/copie/` (corps `{}`), grisé pendant l'appel ;
  la copie est une fiche de joueur privée du compte, que la page ouvre aussitôt (`/fiche/?id=<copie>`, `adresseDeLaCopie`). Un refus (400, 403, 404, service muet) le dit et que rien n'est copié
  (`messageDEchec('copie', …)`). La page `/fiche/` a le même bouton (`#fiche-copier`, barre de la fiche) sur un prétiré enregistré, aux mêmes niveaux ; sa règle est recopiée dans `lib/fiche-copie.mjs`
  (deux scripts de page n'importent jamais le même module), `test/copie-du-pretire.test.mjs` vérifie l'accord. Sans compte (version portable), il ne se montre jamais.
- **Le « + »** (R322, demande du propriétaire du 2026-11-28 : « Un bouton + en bas de la section « Mes personnages » de `/personnages/` : crée une nouvelle fiche vide, liée automatiquement
  au compte connecté, puis l'ouvre. Réservé aux niveaux Joueur et plus (pas les Observateurs ni les non-membres) ; absent de la version portable. »), en bas de la section
  `#mes-personnages` : un lien rond (`#nouvelle-fiche`, `aria-label` et `title` « Créer une nouvelle fiche de personnage ») vers `/fiche/?nouvelle=joueur`
  (`adresseDeLaNouvelleFiche`). Aucune requête n'est faite par la liste : la fiche se crée au premier « Enregistrer » du générateur (voir « Nouvelle fiche de joueur », plus haut). Visible aux mêmes
  niveaux que « Copier le prétiré » (`peutCreerUneFiche`, qui lit `NIVEAUX_QUI_COPIENT` : Joueur, MJ, Créateur ; `test/nouvelle-fiche-de-joueur.test.mjs` épingle l'accord avec `peutCopier`),
  caché tant que le niveau n'est pas connu, jamais montré sans compte (version portable). Le service reste juge ; au site de dev, seul le Créateur crée une fiche (la porte répond 403,
  `acces: 'niveau'`).

## Fiches dans la base

Les vraies fiches de personnages ont leurs tables dans la base (section 13 de `data/schema.sql`, migration `0011-personnages`). Elles reprennent la
« Fiche personnage Maverick Auto V15.2.2 » (onglet Personnage) **hormis ses bugs** (liste dans [`sql/a-valider.md`](sql/a-valider.md) §3) : chaque colonne cite sa cellule.

**Principe : on stocke les choix, jamais les calculs.** Une fiche garde ce que le joueur décide ou tire aux dés ; tout ce que la fiche auto calcule se recalcule
depuis les règles de la base, si bien qu'une règle corrigée corrige toutes les fiches.

**Quand les règles changent (décision R42).** Une fiche ne garde que des **identifiants** de règles (race, classe, spécialité, don, sort, métier…), qui
ne changent jamais, même quand on renomme (migration 0006) : un élément **renommé ou modifié** se lit sous son nouveau nom, sans toucher la fiche (ni
ligne, ni note, ni version ; « Si par contre le don / sort / métier est juste modifié, il reste dans les fiches concernées (juste automatiquement mis à
jour) »). Un **don, une spécialité (avec les dons choisis qui en dépendent), un sort ou un métier supprimé** — sur le site de dev, ou par une livraison
qui refait la base vivante — est **retiré** des fiches qui l'utilisent (la fiche reste, la classe d'une spécialité retirée aussi) et une **ligne datée**
par élément s'ajoute à la fin de ses notes (« NOTE », BA53), pour que le joueur s'en souvienne et s'adapte (« Le don supprimé peut subsister en tant que
note dans la fiche ») :
`[11/10/2026] Retrait (règles modifiées) : le don « Botte secrète » (classe Bretteur des dunes, spécialité LAME COURBE, niveau 20) n’existe plus dans
les règles. Choisissez autre chose ou adaptez la fiche à la nouvelle règle.` (texte : `lib/fiche-format.mjs#ligneDeRetrait` ; retrait :
`serveur/fiches-retraits.mjs`, voir `docs/serveur.md`, « Fiches de personnage (R42) »). La version de la fiche change : ouverte ailleurs, son prochain
enregistrement reçoit `409` et la page dit combien d'éléments ont été retirés depuis son ouverture (« Recharger la fiche » garde le comportement
habituel : les saisies non enregistrées sont perdues). Tant que ces lignes sont dans les notes, une **bannière** en haut de `/fiche/` les résume
(« Règles modifiées : 1 élément retiré de cette fiche le 11/10/2026. », lien vers les notes ; `resumeDesRetraits`) ; elle part quand le joueur les
efface, et ne s'imprime pas (les notes, si). Une race, une classe ou une magie disparue n'est pas retirée (non tranché : la reconstruction reste
bloquée), ni un don, une spécialité ou un sort qui en relève. Après un retrait, aucun contrôle de la base ne signale le manque : une spécialité ou
un don à choix retiré revient dans les choix à faire de la page `/fiche/` (`choixEnAttente`) ; un métier, un sort ou une arme retiré n'y apparaît
pas, et la note datée est le seul signal.

### Joueurs, prétirés, groupes et visibilité (demande du propriétaire)

- **Deux natures de fiche** (`personnage.nature`) : la fiche d'un **joueur** (`joueur`), qu'il crée pour son propre personnage, et le **prétiré** (`pretire`),
  qui n'est à personne (`proprietaire_id` vide) et que **tout le monde voit**.
- **Visibilité** d'une fiche de joueur (décision R318 : « Visible par : Tous (Joueurs et +) / MJ (MJ et Créateur) (option accessible que pour les MJ) / Privé (Utilisateur et
  Créateur) ») : `visibilite = 'privee'` (**le propriétaire et le Créateur**), `'mj'` (les comptes de **niveau** MJ ou Créateur, option que seules
  les sessions MJ ou Créateur choisissent) ou `'tous'` (les comptes de niveau Joueur, MJ ou Créateur, jamais l'Observateur). Le prétiré est toujours « tous » (`CHECK` du schéma). La visibilité se lit dans
  `utilisateur.niveau` (R310, migration 0134), pas dans les rôles. Le propriétaire pourra aussi la montrer à des **utilisateurs désignés** (`personnage_partage` : lot suivant).
- **Groupes de jeu** (`groupe` : un one-shot ou une campagne ; `groupe_membre`) : un joueur peut avoir plusieurs fiches et être dans plusieurs groupes, mais
  n'inscrit **qu'une fiche par groupe** (une ligne par membre et par groupe) : en inscrire une autre **désinscrit** la précédente. La fiche inscrite devient
  **visible de tous les membres de ce groupe**, et d'eux seuls : ses autres fiches restent cachées. On inscrit sa propre fiche ou un prétiré.
- **Niveaux** (`utilisateur.niveau`, R310 : `observateur`, `joueur`, `mj`, `createur`, donnés par les rôles du serveur Discord) : ce sont eux, et non plus `utilisateur_role`
  (`mj`, `editeur`, `admin`, jamais rempli), qui décident de la visibilité depuis la migration 0134 (R318) ; le niveau `createur` voit et règle toutes les fiches.
- `v_personnage_visible` dit qui voit quelle fiche : une ligne par (fiche, utilisateur, motif), motif `proprietaire`, `admin` (niveau `createur`), `tous`, `mj`, `groupe`
  (avec le groupe) ou `partage`. Un utilisateur voit une fiche s'il y a au moins une ligne. Le prétiré n'est pas dans la vue : le service l'ouvre à tout visiteur (R307).
- **Ranger une fiche** (R318) : une session Créateur la range au compte de son choix (`PUT /api/personnages/<id>/proprietaire/`) ; elle devient une fiche de joueur et garde sa
  visibilité. Les six fiches du site, qui ne sont pas des prétirés mais celles du propriétaire, passent ainsi à son profil, en « Tous ». Hors de ce lot : partage, création d'une
  fiche neuve à son nom par un joueur, fiches détachées (R313 (2)). La copie d'un prétiré est faite (R320).

### Les tables

| Table | Contenu (cellules de la fiche) |
| --- | --- |
| `utilisateur`, `utilisateur_role` | Personne connectée (identifiant Discord, nom d'affichage, **niveau** : R310, la visibilité des fiches le lit depuis la migration 0134, R318) ; `utilisateur_role` (rôles `mj`, `editeur`, `admin`) ne décide plus de la visibilité |
| `personnage` | Nature (joueur ou prétiré), propriétaire, visibilité ; identité (F1, P1, F3), « Sexe » (F, M ou vide, R511), race (I2), ethnie (C40), magies innée et acquise (S2, S3), point de caractéristique d'une magie « au choix » (Potentiel Illimité), dieux choisis (table `personnage_dieu`, R478 ; le premier en S5, les suivants dans la note du tableur), métier (C41), mode mono/bi-classe (BDD!K26), XP (S11), scores d'alignement L/C/B/M (L5:O5), bourse PP/RO/RF (I6, N6, T6), ambidextrie (AU8), classe de bouclier (AA26), valeurs courantes (santé, chakra, barrière, corruption, 4ᵉ barre), notes et événements (plus de statut depuis la migration 0038) ; **portrait** et son cadrage (demande du propriétaire, migration 0031) ; **gains de niveau** en deux totaux, `gains_sante` et `gains_chakra` (la santé et le chakra gagnés par les niveaux atteints, décision R73) : migration 0045, qui a remplacé la table `personnage_progression` (une ligne par niveau) par la somme de ses lignes (l'entraînement en texte, `entrainement`, ajouté par la même migration (R71), est retiré par la migration 0062 : `personnage_entrainement`) ; les **NM du MJ**, `nm_mj`, pour toute la fiche (décision R118, migration 0066) ; le **Mode Hyper** et le **Mode Hyper 100 %** du moment, `mode_hyper` et `mode_hyper_100` (0/1, décision R172, migration 0084 ; le 100 % exige le Mode Hyper : contrainte `personnage_mode_hyper_100_avec_mode_hyper`, la base ne décoche rien d'elle-même ; les niveaux qui les débloquent sont au moteur), et le compteur « une fois par semaine », `mode_hyper_semaine` (les utilisations qui restent, NULL au maximum), dans la note du tableur (« Mode Hyper : actif, 100 %, semaine 0/1 ») |
| `personnage_partage` | Utilisateurs à qui le propriétaire montre sa fiche |
| `personnage_classe` | Classes 1 et 2 (A9, A11) et leur spécialité (choisie au niveau de classe 10) |
| `personnage_caracteristique` | Valeur de base des six caractéristiques (E18…U19) et leurs **croix** (cases H18, I18… ; 0 à 2, décision R19 : 1 croix = −20 % à tout test de la caractéristique, 2 = plus utilisable) |
| `personnage_competence` | Points « Nat. » de chaque compétence (G22…) ; l'**Acquis** n'y est plus écrit depuis la migration 0062 : il se calcule (décision R104) |
| `personnage_entrainement` | Les lignes de l'entraînement (L42 ; décision R104, migration 0062) : une compétence et ses points (0 à 10, 15 compétences au plus : règles de la vue), ou un texte libre |
| `personnage_acquis_choix` | Les choix d'acquis des dons (décision R104) : pour un bonus « X ou Y », la compétence retenue ; pour « à répartir au choix », chaque compétence et ses points (`valeur`) ; `source` = le don (pour la ligne de l'ethnie du tableau de la race, `<race>#tableau:<ethnie>` : « 5% parmi les autres » du Drakos orange, R124), `rang` = le rang du choix dans son texte ; pour « de la compétence de l'arme choisie » (décision R119), la compétence qui reçoit le bonus : l'arme est la famille choisie pour la maîtrise au choix de la classe (`personnage_maitrise_choix`, décision R152) ; la colonne `arme_famille_id` (migration 0067), qui doublait ce choix, est retirée par la migration 0076 |
| `personnage_resistance_choix` | Un choix de résistance : `source` (celle du choix d'acquis de la ligne, ou l'identifiant du don), `rang` (1 = le premier) et l'altération d'état (`etat_id`) ou la magie (`magie_id`) retenue, l'une ou l'autre. Quatre sortes : une altération d'une ligne du tableau de la race (« Au choix parmi les autres » du Drakos orange, décision R124, migration 0069), +1 cran ; une magie au choix ou tirée d'un don (Ocultomancien « Résilience », Anansi d'Arcane : décision R137, migration 0071), +1 cran à cette magie (et, pour l'Anansi, à son altération, lue dans `etat_magie`) ; une des magies auxquelles la magie innée est vulnérable (Ocultomancien « Adaptation » : décision R505, sans migration), +1 cran à cette magie ; la magie tirée au D14 par le MJ pour « Punis-moi ... » ou « ... plus fort ! » d'un personnage du Potentiel Illimité (une des 14 magies : décision R163, sans migration), sans cran par elle-même : elle tient lieu de magie innée pour ce don seulement (ses listes de résistances et de faiblesses aux altérations servent au don, le PI n'en hérite pas) ; une de ses options (la page les lit, la base ne les écrit pas) ; un choix d'une autre ethnie ou d'un don qui n'est plus débloqué part à l'enregistrement (`resistanceChoixValables`) ; ligne « Résistance au choix » de la note du tableur |
| `personnage_don_choix` | Le choix qu'un don acquis demande à la fiche : `source` (l'identifiant du don) et une famille d'armes (`arme_famille_id`, bonus d'armes « au choix », décision R507) ou un endroit du corps (`zone` : `tete`, `torse`, `bras`, décision R510), l'une ou l'autre ; un choix par don. Une ligne par don à choix dans les passifs de la page (`choixDesDons`), surlignée tant qu'il n'est pas fait ; le choix d'un don qui n'est plus acquis part à l'enregistrement (`donChoixValables`). Migration 0200 |
| `personnage_metier_bonus` | Pour chaque rang de bonus du métier qui propose plusieurs compétences, celle que le joueur retient (décision R33) |
| `personnage_capacite` | Dons de classe **à choix** (options d'une ligne, paliers de l'Omnittant) ; les autres se déduisent |
| `personnage_sort` | Sorts de la liste (AA55:AY74) et leur NM (toutes origines comprises), dont celui d'un livre quand le sort en a un (`personnage_livre_sort` ; décisions R118, R169 : la colonne `nm_livre` est retirée par la migration 0082) ; les NM du MJ, notés sort par sort jusqu'à la migration 0066 (`nm_cadeau`), sont ceux de la fiche ; le sort préparé (décision R115, migration 0067 : `prepare`, un seul par fiche), son jet de magie (`prepare_jet`, D100) et la posture du moment de sa préparation (`prepare_posture_id`), et s'il a été préparé en Mode Hyper ou au Mode Hyper 100 % (`prepare_hyper`, `prepare_cent`, 0/1, décision R172, migration 0086 : `prepare_hyper` exige `prepare`, `prepare_cent` exige `prepare_hyper`), que les autres sorts n'ont pas ; pas de case dans la fiche auto |
| `personnage_specialisation_magie` | La spécialisation magique choisie par magie (décision R236, migration 0118) : `magie_id` et `specialisation_id` (clé étrangère composée vers `magie_specialisation`), une ligne par magie (clé `personnage_id`, `magie_id`) ; aucune ligne = pas encore choisie (choix à faire du bi-magie) ; la ligne d'un mono-magie ou du Potentiel Illimité est sans effet ; modifiable (R236 (6)) ; règles `sort_hors_specialisation` et `specialisation_hors_magie` de `v_personnage_controle` ; clé `specialisations_magie` du JSON ; « Spécialisation magique » de la note du tableur ; pas de case dans la fiche auto |
| `personnage_livre_sort` | Les livres de sort de l'entraînement (décision R169, migration 0082) : un par sort (clé `personnage_id`, `sort_id`), sur un sort de la liste ou non, rangés (`rang`, unique par fiche) ; le NM d'un livre ne compte (hors du décompte) que si son sort est choisi avec au moins 1 NM ; clé `livres_sorts` du JSON ; « NM offerts » de la note du tableur |
| `personnage_maitrise_choix` | Maîtrises d'armes (AA2:AV7) : plus rien ne se saisit par famille (décision R148, migration 0076, qui retire `personnage_maitrise_arme` et ses dés par famille) ; une ligne par point à choisir d'une source acquise : la source (`source` : l'id du don, ou `<classe>#maitrise-arme:<rang>` pour une ligne de `classe_maitrise_arme`, sans clé étrangère ; depuis la migration 0167 la table range cette source en `capacite_id` ou `classe_id` + `classe_rang`, la vue `v_personnage_maitrise_choix` la redonne, et le JSON de la fiche garde `source`), le numéro du point dans sa part à choisir (`rang`) et la famille choisie, parmi les options de la part (la vue `v_maitrise_arme_part_famille`) ; la même famille peut revenir sauf limite écrite (R150) ; jamais ARME DE MONSTRES (R45) ; la famille de la ligne `au_choix` d'une classe est aussi celle des dons qui la suivent (R151) et l'arme du bonus « de l'arme choisie » (R152). L'accessoire « Un point de maîtrise d'arme » garde sa famille dans `personnage_accessoire.arme_famille_id` (R151). Les points et les dés se calculent (`v_personnage_maitrise_arme`) |
| `personnage_arme`, `personnage_armure_partie`, `personnage_accessoire`, `personnage_objet` (`lieu` = `sac`, migration 0183) | Équipement : catalogue de la base (armes, matériaux, améliorations, pièces élémentaires, effets d'accessoire et valeur tirée, case « Malédiction » : six emplacements, R97) et sac ; deux armes (`personnage_arme`, rangs 1 et 2), chacune **un seul modèle** (décision R167, migration 0081) : soit une arme du catalogue (`arme_id`) avec sa composition (`materiau_id`), soit une arme élémentaire (`arme_elementaire_id`, sans matériau : l'une des 42 armes élémentaires, chacune issue d'une arme de base, décision R401), soit une arme légendaire (`objet_legendaire_id` et `objet_legendaire_rang`, avec `arme_origine_id`, sa composition pour celle-ci, et `nombre` : la prise ou le nombre de ses dégâts ; décision R524, migration 0206), et un seul niveau d'amélioration (`amelioration_id`, une ligne du tableau fondu des armes, cible `arme`), qui ne sert qu'aux dégâts et à la solidité ; plus d'élément posé sur une arme du catalogue ni d'amélioration de l'élément (`amelioration_elementaire_id`, retirée ; la base vivante convertit ses fiches) ; le bouclier dans `personnage` (forme, amélioration, solidité du moment : décision R96, migration 0060) et ses matériaux dans `personnage_bouclier_materiau` (`rang`, le premier étant le principal, `materiau_id`, `quantite` : décision R481, migration 0197) ; durabilité du moment d'une arme (`personnage_arme.durabilite`, « Solidité » AK17, AX17 : NULL = à son maximum, 0 = cassée ; décision R74, migration 0045) ; l'armure portée dans `personnage` (une armure complète, son amélioration, son élément et l'amélioration de l'élément) et la solidité du moment de chacune de ses parties abîmées (`personnage_armure_partie` ; décision R95, migration 0055, qui remplace `personnage_armure`, une armure par emplacement) |
| `personnage_objet` (`lieu` = `ceinture`) | Les 3 emplacements de la ceinture (section « Ceinture » de la page « Inventaire/Sac à dos » du guide, R272) : objet et quantité ; demande du propriétaire, migration 0031 |
| `personnage_don_obtenu` | L'entrée du tableau du bas de la classe qu'obtient chaque don « Variable » du Mage Bleu (décision R181, migration 0088) : la source (`source`, l'id du don) et l'entrée (`entree_id`, `classe_annexe_entree`) ; un choix par don (clé), une entrée une seule fois par fiche (UNIQUE) ; un choix d'un don plus acquis ou hors de sa liste reste, signalé ; clé `dons_obtenus` du JSON ; « Don obtenu » de la note du tableur ; pas de case dans la fiche auto |
| `personnage_action_usage` | Les compteurs entamés des actions de la fiche (décision R173, migration 0085) : la clé de l'action (`action_id`, fabriquée par le moteur, `lib/fiche-moteur.mjs#cleDAction`, sans clé étrangère : elle porte l'objet porté pour une action d'équipement) et les utilisations restantes (`restants` ≥ 0) ; une ligne absente = au maximum (le maximum est une règle, jamais stocké) : remettre au maximum, à la main ou par « Fin de combat », supprime la ligne ; clé `actions_usage` du JSON ; « Compteur d'action » de la note du tableur ; pas de case dans la fiche auto |
| `groupe`, `groupe_membre` | Groupe de jeu (one-shot ou campagne), ses membres (MJ ou joueur) et la fiche que chacun y a inscrite |

### Les vues

- `v_personnage_niveau` : niveau global (d'après l'XP) et niveaux de classe 1 et 2 (décision R2).
- Ce que le métier apporte (décision R33) se calcule dans `lib/fiche-moteur.mjs` : une ligne par rang lié, la compétence (Acquis) ou l'initiative, et la valeur ; un rang
  à choix ne compte que par la compétence choisie (les vues `v_personnage_metier_bonus` et `v_groupe_controle`, sans lecteur, sont retirées à la 0186).
- `v_personnage_visible` : voir plus haut.
- `v_personnage_don_acquis` (`personnage_id`, `classe_rang`, `classe_id`, `capacite_id`) : les dons acquis, miroir de `donsAcquis` (classe prise à un niveau de
  classe d'au moins 1, dons jusqu'au niveau atteint, de la spécialité de la fiche, à choix seulement s'ils sont choisis : R32).
- `v_personnage_maitrise_part` (`personnage_id`, `source_id`, `rang`, `classe_rang`, `classe_id`, `capacite_id`, `genre`, `points`, `arme_famille_id`,
  `limite_famille`) : les parts de maîtrise d'arme des sources acquises (lignes de `classe_maitrise_arme` des classes prises, dons acquis), lues dans
  `maitrise_arme_part` (section 6, migrations 0076 et 0167 : ce que donne chaque ligne de classe et chaque don, en parts `imposee`, `choix` ou `suit`, avec la règle des options d'une part à choisir en `choix_base` et `choix_sauf_arme_famille_id` ; la liste écrite dans `maitrise_arme_part_liste` ; écrites par
  `lib/maitrise-arme.mjs` et rejouées par `test/maitrise-arme-sources.test.mjs`).
- `v_personnage_maitrise_arme` (`personnage_id`, `arme_famille_id`, `points`, `points_comptes`, `des`) : les points de chaque famille (R148, R149, R151) —
  parts imposées, points choisis sur une option de leur part, parts qui suivent la maîtrise au choix de la classe (Mages, Épéiste), accessoire (±1, R54) —,
  au moins 0 ; `points_comptes` au plus 4 (`maitrise_arme.des_max` − `maitrise_arme.des_sans_maitrise`), `des` = 1 + `points_comptes`. Le pendant SQL du
  calcul de la page.
- `v_personnage_controle` : une ligne par règle enfreinte (`regle`, `detail`) : classe ou magie innée hors de la matrice de la race (R8, R11), classe réservée
  à une autre magie innée (l'Omnittant et le Potentiel Illimité, R23 ; la règle « classe 1 imposée » est retirée, R238 (5)), classe fermée à la magie innée (le Mage Bleu
  et le Potentiel Illimité, R25), magie acquise d'une race à une seule magie (la Lamia, R28), magies incompatibles,
  mono-magie (R15 ; l'Elfe Noir Charbon et le Felfe Noir peuvent aussi acquérir la Corruption, R20), ethnie (de la race, liée à la magie innée quand elle en porte
  une), bornes et total exact des caractéristiques (R3), plafonds et total exact des compétences (R3 ; l'Acquis compte le bonus du métier, R33), bonus de métier choisi
  hors des options du métier ou rang à choix sans choix (R33), maîtrises d'armes (R148 à R151 : `maitrise_a_choisir` « source = points à choisir »,
  `maitrise_hors_choix` et `maitrise_source_perdue` « source : point = famille », `maitrise_meme_famille` « source : famille = points / limite » pour les seules limites
  écrites, `maitrise_plafond` « famille = points / 4 », `maitrise_arme_exclue` sur ARME DE MONSTRES, R45 ; l'accessoire a pour source `accessoire:<emplacement>`), gains de niveau (`gains_niveau`, R73 : santé + chakra gagnés = 15 points par niveau à partir du 2,
  plus 1 à 8 par dé atteint, `niveau_global.de_attributs_min` et `de_attributs_max` ; détail « total / à saisir » ou « total / minimum à maximum »), santé gagnée d'un Potentiel Illimité inné au-delà de son plafond (`gains_sante_potentiel`, R225 :
  N santé par niveau qui donne des points d'attributs, `regle_constante` `potentiel_illimite.sante_max_par_niveau`, plus le plus grand résultat des dés atteints ; détail « santé / plafond »), 2ᵉ classe, spécialité
  avant le niveau de classe 10, dons hors classe ou exclusifs, sorts (magie du personnage, toutes pour le Potentiel Illimité ; NPM au plus la puissance magique
  du niveau, la 5 au niveau 16 et sans magie acquise, R16 ; pour une magie innée qui a un plafond, `magie_npm_plafond` (le Potentiel Illimité, 3), au plus
  aussi ce plafond, relevé par un don acquis de `capacite_npm_plafond` (« Semi-complet », 4), comme `npmDesSorts` du moteur, R188 ; 3 NM au plus sur un sort ; NM d'un sort sans celui de son livre au plus niveau global − 1 plus les NM du MJ de la fiche, et en tout au plus ceux gagnés — par les niveaux et par les dons acquis qui l'écrivent, `capacite_nm_gagne`, R154 — plus ceux du MJ, R24, R26, R118), bouclier (forme et matériaux : autant d'unités que sa classe, trois matériaux différents au plus, R481), armure (R95, R165 : une armure, de base ou élémentaire, jamais les deux, `armure_double` ; une amélioration sans son armure, `armure_manquante` ; une armure « Familier », `armure_familier` ; une armure élémentaire d'une magie que le personnage n'a pas, `armure_magie_absente` ; une partie que l'armure n'a pas, `armure_partie_hors_armure`, une armure élémentaire ayant ses six parties ; le poids portable est au moteur), améliorations (celle d'une arme, du catalogue ou élémentaire : cible `arme`, R167), arme élémentaire d'une magie que le personnage n'a ni en innée ni en acquise (`arme_elementaire_hors_magie` « rang : arme élémentaire », R167 ; le Potentiel Illimité n'en ouvre aucune), valeur d'un
  accessoire, dons « Variable » du Mage Bleu (R181 : `don_obtenu_a_choisir` « don », seulement quand sa liste garde une entrée libre, Q96 ;
  `don_obtenu_sans_magie_acquise` « don », Secondaire sans magie acquise ; `don_obtenu_source_perdue` et `don_obtenu_hors_liste` « don = entrée », un
  choix gardé sans effet ; libellés dans `lib/fiche-controles.mjs`, noms par `indexerNoms`) ; une fiche sans race ou sans magie innée (`race_manquante`, `magie_innee_manquante` : contrainte de la table jusqu'à la migration 0038).
  Toute fiche est contrôlée, même inachevée ; une fiche conforme n'y a aucune ligne. Ce qui demande le moteur (bonus de classe, d'équipement et de race, nombre de sorts, résistances — calculées par le moteur, `resistancesDe` —, valeurs dérivées) n'y est pas encore.

Les tables restent **vides dans `data/rows`** : les fiches réelles vivent dans la base vivante du service des personnages (`db/` de l'instance,
[`serveur.md`](serveur.md) : les prétirés dès maintenant, les fiches de joueur à la 1.0), jamais dans git ni dans la base téléchargeable de `/donnees/`. `client/test/personnages-db.test.mjs` crée des fiches dans une copie de la base et vérifie chaque contrôle et chaque règle de
visibilité.

Le moteur pur (`lib/fiche-moteur.mjs`, ci-dessus) calcule déjà depuis ces choix le niveau, les budgets, les scores de compétences, les attributs et les
emplacements de sorts et les résistances ; restent à coder, sans les déduire, les effets d'équipement (AP/AM des pièces, bonus des améliorations, résistances
des objets) et ce qui sert à la simulation (`feuille-de-route.md`).
