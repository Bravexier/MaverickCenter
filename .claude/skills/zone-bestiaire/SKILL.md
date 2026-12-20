---
name: zone-bestiaire
description: "Bestiaire (/bestiaire/, menu Codex ; pages /bestiaire/monstres/…) : monstres et créatures invoquées, tableaux, filtres, cartes, échelles EP, curseur NPM, capacités communes, portraits, types de dégâts des attaques, édition sur le site de dev. Tables monstre_*. Extracteur : skill `zone-bestiaire-extraction`. À charger avant de lire, modifier ou relire ce code."
paths: ["client/src/lib/bestiaire-*.mjs", "client/src/lib/monstre-*.mjs", "client/src/lib/creature-npm.mjs", "client/src/lib/portraits-publies.mjs", "client/src/components/bestiaire/**", "client/src/pages/bestiaire/**", "client/src/scripts/bestiaire.mjs", "client/src/scripts/edition/bestiaire.mjs", "client/src/styles/bestiaire/**", "client/serveur/edition-bestiaire.mjs", "client/test/bestiaire-*.test.mjs", "client/test/aide-bestiaire.mjs", "client/test/creature-npm.test.mjs", "client/test/serveur-edition-bestiaire.test.mjs", "client/test/serveur-edition-lots-types-attaques.test.mjs", "client/test/serveur-edition-rejeu-capacites.test.mjs", "client/test/serveur-edition-rejeu-resistances.test.mjs", "client/src/scripts/portrait.mjs", "client/src/lib/portrait.mjs", "client/test/portrait.test.mjs", "tools/sheets/invocations.py", "docs/bestiaire.md"]
user-invocable: false
---
# Bestiaire

## Fichiers
- `lib/` : `bestiaire-db.mjs` (`libelleDuBloc`, `chargerInvocations`), `monstre-champs.mjs` (découpage de la carte, partagé avec l'extracteur et le service), `monstre-rendu.mjs`, `bestiaire-rendu.mjs` (`htmlDeCarteMonstre`, `htmlDesCapacitesDeLaCarte`, `cheminDeMonstre`), `bestiaire-filtres.mjs` (logique pure), `creature-npm.mjs`, `portraits-publies.mjs`.
- Page `pages/bestiaire/monstres/[...chemin].astro`, `components/bestiaire/`, script `src/scripts/bestiaire.mjs`, CSS `styles/bestiaire/` (`carte.css` partagée avec les pages de magie ; tuiles santé, chakra, barrière : `--attribut-<clé>`, skill `ui-couleurs`).
- Édition : `serveur/edition-bestiaire.mjs`, `src/scripts/edition/bestiaire.mjs` ; portrait : `src/scripts/portrait.mjs`, `lib/portrait.mjs` (partagés avec la fiche). Invoquées : `tools/sheets/invocations.py`.
- Extracteur, registre `capacites.json`, corrections de l'import : skill `zone-bestiaire-extraction`.
- Base : section 8 bis de `data/schema.sql` (`monstre_*`), invoquées section 8 (`invocation_bloc`…). Migrations : `ls data/migrations | grep -i 'bestiaire\|invocation\|capacites-communes'`.

## À lire
- `docs/bestiaire.md` : toute la zone (page, échelles, butin, capacités, résistances, Ottar, édition, extraction, questions au propriétaire).
- `docs/serveur.md`, ligne « Bestiaire » du tableau de l'édition et `POST /api/edition/portrait/`.
- La carte d'une créature invoquée en infobulle sur les pages de magie : skill `zone-magies`.

## Choix du propriétaire
- Page `/bestiaire/`, menu Codex, deux onglets : monstres du Google Doc « Bestiaire 2.0 » et créatures invoquées (demande du propriétaire).
- Monstres : une ligne par carte (et par espèce sans carte), colonnes Espèce, Nom, Type, Catégorie, EP, Lieux ; tri par en-tête, recherche, filtres à cases (OU dans un filtre, ET entre filtres), état dans l'adresse (préfixe `i-` pour les invoquées).
- Invoquées : trois tableaux dépliables. Golems et morts : une ligne par combinaison de magies (mono d'abord). Marionnettes : une ligne par NPM.
- R53 : le « EP » du classeur des invocations est une faute ; les invoquées n'ont pas d'échelle de puissance. Le NPM est `invocation_bloc.npm` (marge écrite : `marge_brut`).
- R130 : la carte d'un golem ou d'un non-mort se règle au NPM (1 à 5) par un curseur (« X/NPM » = X × NPM, dés, bonus « au niveau N magique », capacités « (NPM n) ») : `lib/creature-npm.mjs`, `data-npm`, `data-npms`, `data-npm-min`. Une marionnette n'a pas de curseur.
- R206 : `coutAuNpm` lit aussi « +N% Barrière » (N × NPM) ; un second « /NPM » après la formule multiplie aussi les dés (`attaqueAuNpm` : « 1d6+2/NPM dégâts sonores/NPM » donne 3d6+6 au NPM 3).
- « Tableau élargi » (demande du propriétaire) : monstres en grille 1.6fr/1fr sur grand écran (1366 px), invoquées en moitié-moitié (`.bvue`, `bestiaire.css`). Sous 70rem, une page par monstre `/bestiaire/monstres/<espèce>/<carte>/`, tirée de l'id figé (`cheminDeMonstre`), jamais du nom ; une invoquée passe par-dessus la page, le retour arrière la referme. Tableau et carte ont chacun leur barre de défilement ; la carte tient entière à l'écran.
- Une carte à plusieurs échelles a un curseur (`div.bcarte__echelle`, `data-ep-brut`, `data-categorie`) qui ne montre que les valeurs écrites pour l'échelle choisie ; l'extension d'édition le refait quand l'une change.
- R377 : type, alignement et échelle appartiennent à l'espèce (`monstre_espece`), servis sur `monstre` par `COLONNES_CALCULEES.monstre` (`lib/ressources.mjs`), jamais écrits : une modification passe par l'espèce.
- R366, R377 (0170) : `monstre_type` et `alignement` sont des vocabulaires (id = écriture normalisée sans accent ni majuscule, tirets ; `lib/vocabulaires-du-bestiaire.mjs` seul) ; `type_id` / `alignement_id` de `monstre_espece` les citent, `type_ecriture` / `alignement_ecriture` gardent l'écriture d'origine si elle diffère de `nom`, `type_brut` / `alignement_brut` sont virtuels (`ecritureSql`). `monstre.nom_brut` est calculée (`enCapitalesSql`), `categorie_brut` gardée.
- Pas de glossaire du butin ; règles des EP repliées au-dessus du tableau. Description repliée dans l'en-tête de la carte (`details.bcarte__description`) : celle de l'espèce (groupe, sinon espèce du doc), puis `monstre.description` (R65, `descriptionsDe`).
- R64 : les 22 Ottar (Presque-Ottar compris) forment une espèce « Ottar » (`monstre_groupe`, `groupe_id`) : son nom remplit Espèce, le filtre et « Même espèce » ; sa description (R65) est en tête de chaque carte.
- Ce qui suit un trait « ________________ » du doc va, tel qu'écrit, dans un panneau « Attention » (`apresUnTrait`, `htmlDAttention`, demande du propriétaire).
- Chaque capacité (monstre et invoquée) est une tuile (`htmlDeCapacite` ; ni titre hN ni lien) dans un encadré (`ul.bcapacites`). Santé, chakra et barrière : un bloc d'une ligne (`btrio`).
- La couleur d'une vulnérabilité ou résistance est celle de sa magie, ou de la magie liée de l'altération (`magiesDesCibles`, `etat_magie`) : classes de `lib/palette-css.mjs#classesDeDeuxMagies` (skill `ui-couleurs`), jamais un style ; `bcible--deux` montre la seconde en bande. `.bmagie` et `.bcarac` (`classeDeCaracteristique`) portent leur classe, lue par `carte.css`.
- Invoquées, magies et types (0125, skill `zone-mots-cles`) : `.bmagie` et cibles de `defensesEcrites` sont des balises du glossaire si `chargerInvocations().liens` existe (la bulle d'une page de magie n'en reçoit pas : nus), liées par identifiant (`cible_magie_id`, `magiesIds`, `defensesParMagie`, `htmlDeLaCible`), sinon par nom court ; jamais une altération d'état ni un texte libre.
- Types d'attaque (R288, R295, R299, R300) : `attaques[].types` = `[{ type, libelle, magie_id }]` par `rang`, `[]` sans ligne ; rien n'est déduit du texte. Invoquée : `creature_attaque_type` (`type` clé vers `type_degats`, 0170), liée par `valeurs-fermees-rendu.mjs#htmlDesTypesDeLAttaque`. Monstre : `monstre_attaque_type` (0130), rendue après la ligne d'attaque de « Dégâts » (`monstre-rendu.mjs#typesParLigne`). En modification, `monstre-rubrique` reçoit `ctx.attaquesDesCartes` et `ctx.liens` : même HTML que la page.
- Lieux (0171, D7) : `lieu` est un vocabulaire ; `monstre_espece_lieu` cite `lieu_id`, `lieu_ecriture` seulement si elle diffère du nom (lecture `coalesce(lieu_ecriture, nom)`). `lieu_brut` reste la source, les lignes en sont dérivées (`suivreLesLieux`). Lieu « ??? » du Golem de maverium (R389) : `lieu_id` NULL, `lieu_ecriture` seule.
- `monstre_defense.cible_cle` (0173, R406) : id de `type_degats`, slug d'état (`etat.id` après `#etat:`) ou id de `cible_defense_generique` (magie, arme-physique, toutes-les-alterations-detats, maladie, controle-mentale ; l'écriture de la source reste `cible`). Sans clé étrangère (union) : cinq déclencheurs. Calculée par `monstre-champs.mjs#cleDeCible` (`CLES_DE_CIBLE` pour les slugs figés qui diffèrent du nom), jamais à la main (`db-0173-cles-de-cible-des-defenses`). Cible hors vocabulaire : lot refusé, créer d'abord l'état ou la cible.

## Invariants
- Une ligne et sa carte sont rendues depuis les tables, jamais d'un Markdown ; les monstres n'ont pas de page du wiki, les invoquées gardent la leur. Le HTML est celui de `lib/bestiaire-rendu.mjs` pour la page construite ET le service (`POST /api/edition/bestiaire/`).
- La carte entière est dans `monstre_rubrique`, sauf ses capacités (R66) : la rubrique « Capacité(s) » n'est qu'un repère vide, le bloc des tuiles s'affiche à sa place (`htmlDesCapacitesDeLaCarte`).
- R155 (0075) : multiplicateurs de la base (`resistance_palier`, `monstre-champs.mjs#RUBRIQUES`) : `grande_resistance` ÷3, `grande_vulnerabilite` x3, sensibilité x4 ; plus de `double_resistance`. Le rejeu traduit l'écriture d'avant et met en conflit un lot qui note un titre d'avant (`ancienneEcritureDesResistances`). Tests : `bestiaire-db`, `serveur-edition-rejeu-resistances`.
- Un seul script de page (`src/scripts/bestiaire.mjs`), qui n'importe que `lib/bestiaire-filtres.mjs`, lui-même sans import.
- Une ligne `tr[data-ligne]` porte `data-facettes` / `data-tri` et ouvre une carte (`data-carte`) ou a des cases qui en ouvrent chacune (`[data-case][data-carte]`, `casesTrouvees`). Un `details[data-repli]` sans ligne se cache. Le lien d'une ligne mène à sa page (intercepté sur grand écran) ; un monstre du service garde `#carte-…`.
- Pas de `max-width` sur une cellule de tableau (Chrome décale les colonnes) : borner son contenu.
- Échelle choisie : `data-ep` sur la carte, `data-eps` sur chaque valeur écrite par échelle, une règle CSS par échelle de 1 à 10 (écran seulement). Jamais une valeur calculée pour une échelle que la carte n'écrit pas ; le filtre EP suit l'écriture (`echellesEcrites`).
- Seule valeur calculée : la défense « N (+k/mEP) » ou « N (+k/EP) » = N + k × ⌊(EP − 1) / m⌋, l'EP 1 non compté, quelle que soit la première échelle (R55, R59 : Collecteur, EP 2 à 6, compris).
- Une capacité « [EPN] » porte `data-eps` de N à 10 (R56). L'étiquette « EP n » d'une ligne ou tuile se cache dès que le curseur a choisi.
- Une case de butin cite un objet du glossaire par son nom exact (`objetDuButin`, ligature œ tolérée), ou avec son élément pour `FAMILLES_PAR_ELEMENT` ou un fruit dont la définition nomme l'élément (R57). Rien d'autre par vraisemblance.
- Groupe Ottar : espèces, identifiants, pages et description gardés. Une espèce créée se range sous un groupe à sa création seulement (`groupesDeMonstres`) ; les clés « groupe: » et « espèce: » ne se mêlent pas.
- Capacités communes (R66 à R69) : `monstre_capacite_commune`, citée par `monstre_capacite` ; tout unifié sauf « Lanceur de sorts » (`monstre_capacite.sorts`), textes retenus par le chef (R68). Invoquées et Mage Bleu à part (R67).
- Gabarits (R69) : un nombre variable d'une carte à l'autre est un emplacement « {N} » de la description (N = valeur commune) ; une autre valeur va dans `monstre_capacite_valeur`, réglée au curseur sur le site de dev. `emplacements` et `avecLesValeurs` remplacent avant tout rendu ; `suiteDesEmplacements` quand une description change. Chaque tuile porte `data-capacite` et `data-rang`.
- La description repliée n'a pas de `data-repli` (le script la prendrait pour un tableau) ; dépliée à l'impression et en modification.
- Le découpage d'une carte (`monstre-champs.mjs`) n'est jamais dupliqué. Une rubrique modifiée refait les valeurs typées et tables de détail de sa carte, jamais ses capacités.
- Capacités côté service : ne jamais renuméroter `monstre_capacite.rang` (un ajout prend un rang jamais employé, journal compris) ; refuser de supprimer une capacité commune encore portée ; refaire le bloc d'une carte par `POST /api/edition/bestiaire/` `{ capacites }`. `valeurs_de_capacite` n'écrit que les valeurs autres que la commune.
- Types côté service (`suivreLesTypesDesAttaques`, R295, R299) : ils ne restent que si chaque libellé est encore écrit dans le texte de l'attaque du même rang, dans l'ordre ; sinon retirés au journal avant l'attaque (clé étrangère sans cascade). Une carte supprimée retire `monstre_attaque_type` avant `monstre_attaque`.
- Un lot noté avant 0044 qui touche les capacités passe en conflit au rejeu (`ancienneEcritureDesCapacites`).
- Identifiants tirés du nom puis figés ; un identifiant supprimé ne resert jamais (suffixe `-2`). Plus de tableau de sorts par invocation (R237 (7), 0144).
- Les champs d'une carte portent `data-ed-lecture` + `data-ed-sur-demande` : l'extension n'en fait des saisies qu'à l'ouverture de la carte (300 cartes).
- Script de page et extension ne communiquent que par évènements (`bestiaire:rafraichir`, `bestiaire:echelle-reecrite`, `bestiaire:carte-ouverte`). Un seul composant pose le script (`ScriptDuBestiaire.astro`), jamais un second `<script>` qui importerait `bestiaire.mjs` (skill `site-version-portable`).
- Le seuil de 70rem du script (`large`) est celui de `bestiaire.css` : changer l'un, c'est changer l'autre. Défilement : pas d'`overscroll-behavior: contain` hors du plein écran étroit (skill `ui-defilement`).

## Portrait
- Demande du propriétaire : « de la même manière que dans la feuille de personnage » (`portrait`, `portrait_x`, `portrait_y`, `portrait_zoom`, comme `personnage`). Sur le site de dev : monstres et espèces se créent, se modifient, se suppriment ; les invoquées ne s'y modifient pas.
- Une colonne `image` n'est jamais une saisie de l'éditeur commun (`ligneSansImage`). L'image entière passe par `POST /api/edition/portrait/`, seule dans son lot (1 Mio) ; le journal la porte, l'historique un résumé (`journalSansImage`). Acceptée si elle se décode (`estUnPortrait`).
- Choix et recadrage partagés avec `fiche.mjs` ; absents de la version portable (skill `zone-fiche`).

## Tests
- `bestiaire-db`, `bestiaire-echelles` (R55, R59), `bestiaire-filtres`, `bestiaire-attaques-types` (R288), `bestiaire-attaques-types-rendu` (R299, R300), `creature-npm`, `capacites`, `db-0173-cles-de-cible-des-defenses` (R406). Un test qui épingle l'import le lit par `lib/historique-site.mjs`.
- `bestiaire-html`, `bestiaire-pages-html` : site construit (CI après le build).
- Service : `serveur-edition-bestiaire`, `serveur-edition-rejeu-capacites`, `serveur-edition-rejeu-resistances`, `serveur-edition-lots-types-attaques` ; `portrait`.
