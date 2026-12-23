# Chantier de correction de la base (suite de la relecture du 2026-12-14)

Cadre commun des quinze chantiers du [rapport](../relecture-2026-12-14.md) (§3). Chaque chantier est mené par une session dédiée, que supervise la session du propriétaire. Les rapports détaillés des six lots (preuves, structures cibles, requêtes à rejouer) sont à côté : `lot-A.md` à `lot-F.md`. Ce sont des relevés datés (extrait du 2026-12-12, schéma 143) : une preuve se rejoue sur l'extrait du jour avant d'agir.

## 1. La demande du propriétaire (2026-12-14, mot pour mot)

> J'aimerai faire un audit complet sur la qualité de la base de données. Je veux que les tables soient les mieux organisées possible pour une architecture globale rest . Je ne veux pas de valeurs doublées ni de tables qui soient trop imbriquées de façon indirecte.

Puis, après le rapport :

> Je te te laisse bosser sur ce chantier en autonomie.
> Les objectifs sont :
> 1) Aucune régression.
> 2) Une stabilité de la base de données.
> 3) Une performance optimisée dans les requêtages.
>
> Pour répondre à tes questions :
> 1. B / 2. A / 3. B / 4. A / 5. B / 6. A / 7. A / 8. B / 9. - / 10. - / 11. A / 12. A / 13. A / 14. A / 15. A A / 16. - / 17. A / 18. A / 19. B / 20. B

## 2. Ses réponses aux questions (Qn du §8 du rapport = RLn du §14 de `a-valider.md`)

Les réponses sont au registre (`docs/decisions-regles.md`, R366 à R389 ; détail dans `a-valider.md`, §14) : le code et les tests citent ces numéros.

| Q | Réponse | Ce qu'elle dit (option du rapport) | Décision | Chantiers |
| --- | --- | --- | --- | --- |
| Q1 | B | Quand le texte d'une règle et sa valeur chiffrée s'écartent, la valeur chiffrée fait foi, le texte se rend | R366 | 9, 10, 11, 12 |
| Q2 | A | Toutes les règles et listes non modifiables sur le site doivent le devenir | R367 | 14 |
| Q3 | B | Un synonyme du glossaire appartient à l'élément (page, sort ou repère), comme dans R309 (14) : la cible `synonyme.mot_cle_id` de A1 n'est pas retenue | R368 | 8 |
| Q4 | A | La page « Relations entre les races » se modifie comme les pages du Codex | R369 | 6 |
| Q5 | B | Les 168 notes de cellule des classeurs sont retirées | R370 | 15 |
| Q6 | A | « IC » et « Action rapide » désignent « Instant Cast » | R371 | 8 |
| Q7 | A | On trie et filtre les sorts par chakra, portée, zone : les valeurs chiffrées de `sort` restent | R372 | 12 |
| Q8 | B | La phrase recopiée dans les constantes de règle est retirée, seule la valeur chiffrée fait foi | R373 | 11 |
| Q9 | - | Déjà décidée (R163) : B8 garde les deux exceptions | R163 | 12 |
| Q10 | - | Déjà décidée (R13) : l'onglet de la race est la source | R13 | 9 |
| Q11 | A | Un « peuple » de la matrice des relations est une « ethnie » : on les relie | R374 | 9 |
| Q12 | A | Le texte d'un don d'ethnie se modifie sur le don de la race | R375 | 9 |
| Q13 | A | Les cordes de départ des 15 classes sont reliées à « Corde (5-10m) » ; la longueur reste écrite sur la ligne de la classe | R376 | 9 |
| Q14 | A | Type, alignement et échelle de puissance d'une carte de monstre montent à l'espèce | R377 | 10 |
| Q15 | A, A ; puis B | Glossaire du butin : séparé des objets d'équipement (R57). Capacités des créatures invoquées : sa réponse A contredisait R67 ; la question reposée (R283), il confirme R67 : **elles restent à part**, le constat D5 (une seule liste) est abandonné | R378 ; R388 | 10 |
| Q16 | - | Déjà décidée (R328) : lot déposé le 2026-12-14 (« 800 RF / 8 RO ») | R328 | fait |
| Q17 | A | Acier d'arme et les 7 autres matériaux : 2 000 RF, soit 20 RO, comme les Armures | R379 | 11 |
| Q18 | A | Les totaux d'amélioration se calculent | R380 | 5 |
| Q19 | B | Les 320 lots d'avant la 0.7 sont rattachés à la version qui les contient | R381 | 13 |
| Q20 | B | La table des rôles d'utilisateur est gardée pour des rôles à venir | R382 | 15 |

Réponses complémentaires du même jour, aux questions nées en chemin :

| Sujet | Réponse | Décision | Chantier |
| --- | --- | --- | --- |
| Page « Action Rapides (IC) », en double emploi avec « Instant Cast » | Elle est retirée au profit d'Instant Cast ; le texte qu'elle seule porte est abandonné ; son adresse redirige (R316) | R383, R386 | 8 |
| Section « IC ou Action rapide » de « Actions et mouvements » | Elle renvoie à Instant Cast ; le terme reste sur la page, avec un lien (lot déposé le 2026-12-14) | R384, R387 | fait |
| Lieu « ??? » du Golem de maverium | Laissé tel quel : aucune contrainte ne doit le refuser | R389 | 10 |

R366 (Q1) ne vaut que pour les colonnes des constats B10, C3, D4 et E7 : Codex, citations, chronologie, textes libres et orthographe n'en relèvent pas.

Une réponse ne s'étend pas au-delà de sa question (règle d'or). Un cas qu'elle ne couvre pas, ou une contradiction avec le registre (R283), remonte à la session de supervision, qui pose la question au propriétaire.

## 3. Organisation

- **Un chantier = une session = une branche = une PR vers `dev`**, fusionnée dès que la CI est verte. Rien vers `master` : le propriétaire décide.
- **Un seul chantier de structure à la fois**, dans l'ordre du rapport (1 à 15). Le suivant ne part que lorsque la version du précédent est servie par le site de dev (`/api/etat/` : version, schéma) et que sa base a été constatée saine. Motif : numéros de migration, `data/schema.sql`, documentation fabriquée, et surtout la base du site de dev, qui fait foi et se migre sur place.
- La session « Décisions » (registre, `a-valider.md`, lots de contenu) a fini le 2026-12-14. Une décision nouvelle se consigne par une seule session à la fois, qui relit le dernier numéro R d'`origin/dev` juste avant de pousser : deux sessions en parallèle se prennent les numéros.
- Chaque session suit `CLAUDE.md` : circuit des chefs, skills de zone, tests, publication. Elle rend compte à la supervision à la fusion, ou dès qu'elle est bloquée.
- Un chantier trop gros se découpe en plusieurs PR successives de la même session, chacune livrable seule.
- Ce qu'un chantier découvre hors de son périmètre se note dans son compte rendu ; il ne le corrige pas.

**Sobriété en jetons** (demande du propriétaire, 2026-12-14 ; mesuré sur les quatre premières sessions : 13 à 17 $ chacune, la supervision davantage, car chaque réveil relit tout son contexte) :
- La supervision est une session courte et neuve, réveillée seulement par un compte rendu final, un blocage ou un rappel toutes les trois heures. Elle ne suit pas les PR des chantiers, ne relit ni leur transcription ni leur diff, et ne tient la page de suivi qu'aux changements de chantier.
- Une session de chantier n'envoie que deux sortes de messages : un blocage (tout de suite) et le compte rendu final. Pas de point d'étape.
- Elle n'attend pas la CI en boucle : elle s'abonne à sa PR, ou programme un seul rappel, et fusionne au vert.
- Elle vise un contexte court : elle délègue au `leader-technique` avec un brief qui donne les chemins et les lignes déjà trouvés, et ne relit pas ce qu'un agent a déjà résumé. Les tests suivent `choisir-les-tests` : un seul passage par lot.
- Le brief d'un chantier suit le modèle du §6 ; il ne recopie pas ce fichier, il y renvoie.

## 4. Garde-fous communs

**Aucune régression.**
- Avant de retirer une colonne, une table ou une vue : tous ses lecteurs sont trouvés (code, vues, déclencheurs, tests, outils, importeurs, registre REST, format des lots, extrait, paquet, version portable) et la valeur retirée est prouvée soit morte, soit recalculable à l'identique (requête de comparaison, 0 écart).
- Chaque logique changée a son test, écrit par son auteur. Jamais de test sauté ni affaibli.
- Comparaison avant et après, sur une copie de l'extrait du jour : pages fabriquées (`db-export-pages`), réponses de `/api/v1/` des ressources non visées, contrôles du contenu (`db:check`). Tout écart est voulu et expliqué dans la PR.
- Format des lots : un lot passé qui nomme une colonne ou une table retirée reste rejouable et annulable (traduction, comme en 0137).
- Fiches enregistrées (section 13) : converties sur place, test sur base remplie, aucune fiche perdue ni changée de sens.

**Lots de contenu** (leçon du chantier 1, 2026-12-14 : un lot a retiré un alias qu'un test de décision exigeait, et la CI de toutes les PR a rougi).
- Un lot déposé agit aussitôt sur la CI de tout le monde : elle lit l'extrait du site de dev.
- Avant de déposer : appliquer le lot à une copie de l'extrait du jour et y passer les tests `db-*` et ceux du contenu, en plus de `db:check` et de la comparaison des pages ; chercher (`Grep` dans `client/test/`) les valeurs touchées.
- Un test qui doit changer change d'abord : PR fusionnée, test valable avant et après le lot. Le lot ne se dépose qu'ensuite.
- Deux valeurs ne sont « doublées » que si elles sont identiques au caractère près, ou si l'une se recalcule de l'autre sans perte. Une écriture d'origine qui diffère (casse, trait d'union) se garde.
- Après un dépôt qui casse : lot inverse aussitôt, puis on prévient la supervision.

**Stabilité de la base.**
- Migration de structure seule (`ecrire-une-migration`, `npm run db:controler-migrations`), essayée sur une copie de l'extrait du jour (`base-remplie`) ; `integrity_check` et `foreign_key_check` propres après.
- Les valeurs à déplacer le sont par la migration elle-même quand c'est de la structure (une colonne qui monte à son parent) ; un contenu nouveau ou corrigé passe par un lot de site, jamais par le dépôt.
- Une contrainte nouvelle (CHECK, clé étrangère, NOT NULL, UNIQUE) ne s'ajoute que si la base du jour la respecte déjà (0 écart) ; sinon l'écart remonte, il ne se corrige pas d'office.
- Identifiants figés, adresses inchangées sauf mention du rapport ; `data/paquet.json` et la version ne s'écrivent pas à la main.
- Après la mise à jour du site de dev : version et schéma servis, sauvegarde de structure présente, pas de modification en attente perdue.

**Performance des requêtes.**
- Chaque requête ajoutée ou changée a son `EXPLAIN QUERY PLAN` : pas de parcours complet d'une grande table, pas d'index temporaire.
- Un index n'existe que pour une requête nommée ; un index sans lecteur se retire.
- Une vue qui remplace une colonne stockée est mesurée avant et après sur l'extrait (temps de la fabrication des pages, de l'extrait, des modules `lib/*-db.mjs` touchés). Une lecture qui ralentit nettement se signale avant la fusion.

## 5. Ajustements du rapport après les réponses

- Chantier 1, A11 : le relevé comparait les clés et non les textes. Sur 12 alias, 4 sont des écritures d'origine qui restent (« Mordhau ou Demi épée », exigé par R184 et R185, « FIEVRE DES MARAIS », « Fiole Cyan », « OBJETS DES INVENTAIRES DE DEPART ») ; seuls 8 redisent leur titre au caractère près.
- Chantier 8 : la cible `synonyme.mot_cle_id` (A1) est abandonnée (Q3) ; restent A8, A12 et ce qui, dans A1, ne dépend pas de ce choix. A12 est fait pour « IC » et « Action rapide » (lots du 2026-12-14). S'y ajoute le retrait de la page `guide/action-rapides-ic` (R383, R386) : aucun lot ne sait aujourd'hui rediriger l'adresse d'une page supprimée vers une autre page (`edition-adresses.mjs`, `edition.mjs`), il faut d'abord cette voie (R316) ; partent alors la page, son mot-clé, sa ligne `page_source` et son entrée d'onglet. Aucune décision ni le moteur de la fiche ne s'appuie sur ses phrases, aucun lien n'y mène.
- Chantier 12 : les colonnes chiffrées de `sort` restent (Q7).
- Chantier 15 : `utilisateur_role` reste (Q20) ; `note_cellule` part (Q5).
- Chantier 9, choix technique C3 : la source des classes est la valeur chiffrée (Q1). S'y ajoutent les cordes (R376) : le lien `classe_objet_depart.objet_depart_id` vers « Corde (5-10m) » existe mais retombe à vide à chaque édition de l'inventaire de départ (`decouperInventaire`, `serveur/edition.mjs`, épinglé par `serveur-edition-classes.test.mjs`) ; le rendre durable, puis relier les 15 lignes par lot.
- Chantier 10 : D5 (une seule liste de capacités) est abandonné (R388, R67) ; le glossaire du butin reste séparé (R378) ; le lieu « ??? » du Golem de maverium reste (R389).
- Chantier 11 : les prix en RF de 8 matériaux d'arme (R379 : fer 1 000, acier 2 000, fer noir 3 500, argent 3 500, fonte 4 000, cuivre 4 000, bronze 8 500, laiton 9 000 ; le RO ne bouge pas) n'ont pas pu se déposer : `materiau_arme` n'a pas de prix modifiable par lot, il ne suit que le prix de la `ressource`, qui est déjà bon. E2 (prix lus dans `ressource`) règle le cas. La table `ecart_source` n'est recalculée par aucun code après une édition : 10 écarts `prix_incoherent` restent affichés, Os compris.
- Chantier 15 : le rapprochement des classeurs lit `note_cellule` ; ce lecteur se traite avant le retrait (R370).
- Chantier 8 : les 8 alias qui redisent leur titre au caractère près (A11) restent à retirer, par un lot de même forme que `fd53b74d` moins les 4 écritures d'origine ; preuve : la CI entière de la PR #568 (tentative 1) a tourné sans eux, un seul test rouge (Mordhau, R184/R185).
- Chantier 13 : `historique_modification WHERE operation = 'supprimer'` parcourt toute la table à chaque `db:check` (`controles-du-contenu.mjs`) ; `modification_lot.auteur_id` et `resolu_par` sont à mesurer sur une base qui porte des lots (relevé du chantier 2).
- Chantier 10 : élargir à 19 valeurs les vocabulaires de D6 et D11 (le chantier 3 a gardé l'ancien contrôle à côté des clés vers `type_degats`) ; `monstre_defense.cible_cle` : clé posée par la 0173 (R406).
- Chantier 13 : F8, F10 et le renommage `lot` → `livraison_id`, écartés par le chantier 3 parce qu'ils changent le format enregistré ou une colonne de l'API, reviennent au chantier qui restructure les notes de version ; `base-vivante.mjs:589` lit une note par lot sans exemple = 0, non servi par l'index (relevé du chantier 3).
- Tous (leçons du chantier 3) : une table refaite change l'ordre de `sqlite_master`, rien ne doit en dépendre ; une extension de ressource nouvelle s'ajoute à `COLONNES_INTERNES` et `EXTENSIONS_DE_RESSOURCE` ; le skill `base-sqlite-migrations` est à 92 octets de sa limite : `tech-skills` l'éclate avant la migration 0150 ; un chef qui lance un membre long rend la main à chaque fois (7 relances, 22,65 $) : un brief au chef qui demande d'attendre le membre jusqu'à la fin du lot.
- Tous (leçons du chantier 4) : une colonne retirée reste rendue par l'API, calculée à la lecture (`COLONNES_CALCULEES`) ; la migration 0151 pose les premiers déclencheurs du schéma (ils redisent deux CHECK et dépendent de l'ordre des écritures) ; `base-sqlite-migrations` est éclaté en trois ; les membres du `leader-technique` passent en arrière-plan malgré `run_in_background: false` : le brief au chef prévoit qu'il attende leur notification avant de rendre sa synthèse ; `zone-mots-cles-service` (15,7 Ko) est à éclater un jour.
- Écarts laissés par le chantier 4 (pas des copies exactes) : `ethnie.race_brut` (29 écarts), `accessoire_effet.niveau_brut` (2 « Niveau ? ») et `prix_brut` ; `potion.rang` et `armure.type` restent comme prévu.
- Tous (leçons du chantier 5) : `test:cible` ne lance pas tout : un module `src/lib` nouveau s'ajoute à la liste de `serveur-livraison`, une colonne retirée se cherche (`Grep`) dans `client/test/site-html*` ; les lots passés se traduisent par un module dédié (`lignes-d-avant-0154.mjs`) ; le registre REST garde un second niveau calculé (valeurs de capacités et types d'attaque, enfants de monstres) : le changer modifierait des adresses ; `zone-armes` (18 Ko) est à éclater ; `sources-rapprochement` (6 tests) est rouge en local sur `dev` aussi.
- Questions d'affichage laissées par le chantier 5 (au propriétaire, non bloquantes) : écriture des totaux d'amélioration (armes, armures, boucliers), total d'une armure élémentaire calculé mais non affiché, « Tout recalculer » pour le corps de la page Boucliers.
- Tous (leçons du chantier 6) : `npm run db:doc` après tout changement de `schema.sql` (`docs/sql` vérifié par la CI) ; quand une table part, `Grep` sur `donnees.test` et `ressources-registre` (le registre REST admet maintenant une vue) ; un seul chemin page ↔ élément, rassemblé par `v_page_entite` (id partagé, clé vers un parent à page, `page_table`, `page_id` propre) ; lots qui citent `page_entite` ignorés au rejeu (`lignes-d-avant-0159.mjs`) ; skills `base-sqlite` (13,6 Ko) et `base-sqlite-migrations` (14,2 Ko) à condenser.
- Chantier 10 : D10 (`monstre.id` opaque), non fait au chantier 6, lui revient avec le bestiaire. Restent aussi : `affinite.libelle` ; `tools/db/races_onglet.py` jamais lancé depuis le chantier 6 (syntaxe seule).
- Tous (leçons du chantier 7) : le frontmatter des pages se calcule depuis les tables (`pages-db.mjs#donneesDesPages`) ; les magies innées d'une race viennent de `race_magie_onglet`, sinon de `race_magie` accessible (R11, R31, R210 : Nain = 5) ; un lot passé qui nomme une colonne de contenu retirée se traduit par `COLONNES_DE_CONTENU_RETIREES`, sans module `lignes-d-avant-*` ; une session de chantier évite les outils qui demandent une autorisation (Artifact, ArtifactData : le chantier 6 y a attendu deux heures) ; `zone-service` (19,75 Ko) est à éclater (accès Discord / fiches de joueur).
- Écarts laissés par le chantier 7 : `incompatible_avec` d'une magie se lit encore dans le bloc « Magie non compatible » de `corps_md` (`v_magie_incompatible` ne distingue pas les 5 magies qui le portent) ; `pages_md check` ne compare plus les clés structurées du frontmatter ; F7 de `a-valider.md` est obsolète, à clore.
- Tous (leçons du chantier 8) : un chef lancé en arrière-plan ne peut pas attendre ses membres (sa session s'arrête avant leur notification : deux lancements perdus) ; le circuit court du `leader-technique`, sans membre, a marché : la session de chantier lance les membres au premier plan, ou fait le petit lot elle-même ; un lot de suppression de page peut rediriger son adresse (`ancrage: {redirige_vers}`, R316, test `serveur-edition-lots-redirection`) ; demande à `tech-skills` non faite : `redirige_vers` dans `modifier-une-page-wiki` et `zone-edition-lots`, la 0161 dans `base-sqlite`.
- Laissé par le chantier 8 : NOT NULL sur `page.mot_cle_id` et `sort.mot_cle_id` non posé (la base le respecte, mais la création d'une page, l'écriture d'un lot, l'annulation et `pages-d-exemple.sql` passent par NULL avant l'ancrage) : choix technique pour le chantier 14, dans le cadre de R309 (« Une page -> Un Mot clé ») ; R383 et R386 disent encore « adresse à décider » alors que l'adresse redirige (RL21, lot 73ce7272) : registre à aligner ; lot A11 déposé en nature « code » faute de décision ; trou de rang dans l'onglet « combats ». Vu au site de dev le 2026-12-17 : `capacites/mage-rouge-double-coup/` (ancienne adresse) répond 404, le service des anciennes adresses est à vérifier ; les modifications en attente sont passées de 78 à 117.
- Tous (leçons du chantier 9, 80,9 $ dont une large part en attente et en relances) : **une session par PR** quand un chantier se découpe (une session longue relit 400 à 550 k jetons à chaque réveil) ; d'autres demandes ajoutent aussi des migrations et des numéros R pendant qu'une PR est ouverte : relire les derniers numéros d'`origin/dev` juste avant chaque push ; mise à jour d'une branche sur `dev` : rebase puis `git push --force-with-lease` sur sa propre branche (propriétaire, 2026-12-18 : « Autoriser push forcé ») ; si le mode automatique le refuse, la session s'arrête et le propriétaire l'approuve dans la session, sans contournement ; `git add` par chemins, jamais `-A` (un lien `client/node_modules` est entré dans `dev`, retiré par #617) ; une CI rouge sur `dev` causée par une autre demande : la session attend sans rappel, la supervision la prévient ; quand deux décisions se contredisent, la plus récente s'applique (propriétaire, 2026-12-17 : « Gère en autonomie. En cas de contradiction, la règle la plus récente s'applique. ») ; skills à condenser : `base-sqlite` (14,7 Ko), `base-sqlite-migrations` (15,1 Ko), `zone-edition` (15,3 Ko), `zone-fiches-base` (18,2 Ko), `zone-service` (au plafond), `zone-armures` et `zone-armes` (R397, ligne TOTAL) ; densité de la carte Debug à 0,258 (seuil 0,25).
- Laissé par le chantier 9 : C12 en l'état (le moteur lit la structure) ; colonnes de famille des parts de classe de `maitrise_arme_part`, à retirer une fois le moteur passé à `classe_maitrise_arme` ; tableau du Mort-vivant stocké ; la conversion des fiches (0167) n'est prouvée que sur base remplie, l'extrait ne porte aucune fiche réelle.
- Tous (leçons du chantier 10, mené en trois sessions courtes, 8,7 + ~5 + 4,7 $) : une session par PR tient le coût bas ; `git push --force-with-lease origin <branche>` passe s'il est lancé seul (le hook `git-guard` refuse une commande enchaînée) ; l'archive des exports se récupère par son SHA complet (`git fetch --depth=1 origin 938c65b308e198bba9b6133610d192f57e48b26a`) ; le contrôle des migrations refuse une garde à littéraux dans le DML.
- Fait par la 0173 (R406, branche `feature/base-cibles-defense`) : `monstre_defense.cible_cle` a sa clé (arc gardé par déclencheurs : type de dégâts, altération d'état ou cible générique ; les 11 valeurs rangées, `acide` ajouté à `type_degats`, deux états ajoutés par un lot). Laissé par le chantier 10 : D10 (`monstre.id` opaque) non fait, il changerait les adresses d'API ; « Chaotique Mauvaise » gardé tel quel (texte de source). Chantier 11 : `affinite.libelle` (= `magie.nom` 14/14) avec `ingredient_alchimie.affinite_brut` et les recettes, en lot d'alchimie.
- Fait après le chantier 10 (« 10 bis », #633, 0173, R406) : `monstre_defense.cible_cle` à clé ; petrification → Pétrifié, paralysie-paralysie → Paralysie, enragee → Enragé, temps-espace → espace-temps, son → sonore, `acide` nouveau type de dégâts ; magie, arme-physique, toutes-les-alterations-detats, maladie, controle-mentale dans `cible_defense_generique` (pas d'état nouveau : un état exige sa section et ses stades sur le site).
- Laissé par le chantier 11 : portées `arme.portee_*` égales au type (48/75) gardées (R50 : portée écrite, 1 par défaut) ; `recette_ingredient.texte` gardé (écriture de la source, 16 lignes diffèrent du libellé) ; une saisie « Chakra + Santé » s'affiche « Santé + Chakra » ; à faire par `tech-skills` : 0176 et ses vues dans `base-sqlite` et `zone-composants` ; `zone-armes` (19,9 Ko) et `zone-bestiaire` (19,6 Ko) à condenser.
- Laissé par le chantier 12 : B8 en l'état (une vue serait fausse sur 4 combinaisons sur 54 ; exceptions R163/R250 gardées ; question au propriétaire : Arcane et Corruption sont-elles vulnérables à la Surcharge magique ?) ; écriture REST du mot-clé d'un type de sort non ouverte (déconseillée) ; `v_mode_hyper_lectures` sans lecteur, gardée ; chantier 15 : vérifier les registres `sources/ignorer` qui visent `mode_hyper_effet` ; la casse de `fiche-regles.mjs` relève de E8 ; `index sort_niveau` sans lecteur trouvé, à mesurer.
- Laissé par le chantier 13 : F4 (clés polymorphes des fiches, gros lot sur le moteur, consigné dans `lot-F.md`) ; 4 colonnes en double entre `modification_lot` et `historique_lot` d'un lot livré ; F8 (effectif des lignes agrégées en colonne) écarté : les 14 lignes portent un texte publié ; `serveur/extrait.mjs:68` compte sur `historique_modification` seule (empreinte de l'extrait stable) ; un cadrage de portrait sans image n'a plus de ligne ; le nombre de fiches de joueurs n'est pas lisible sans session (à vérifier par le propriétaire). Chantier 15 ou suivant : le commentaire de `schema.sql` (vers la ligne 740) dit encore que les résistances de l'Arcane et de la Corruption à la Surcharge magique « ne sont pas dans la source » : à reformuler en citant R407.
- Laissé en lecture seule par le chantier 14 (R367), avec la raison : armes et armures élémentaires (recopiées dans le corps de « Pièces élémentaires », R401) ; armes de monstres, autres améliorations, cibles d'amélioration (table `arme`, R45) ; créatures invoquées (description et remarque recopiées dans `corps_md`) ; effets d'accessoire (remarque recopiée, libellé analysé) ; textes analysés des capacités communes et des créatures invoquées, des modes (identifiant tiré de l'intitulé), des objets du Mode Super, des recettes (`texte_brut`, `produit_brut`), des tests d'artisanat ; objets de butin (élément du fruit), tranches de butin et échelles de puissance (chiffres dérivés, contrôle à écrire) ; dépassements du Mode Hyper (recopiés dans le guide) ; altérations d'état ; tables dérivées (`effets-mode-hyper-autres-lectures`, `types-de-sort`) ; kits d'alchimie, livres et parchemins, matériaux de construction, ressources mentionnées (avec les prix et `ecart_source`) ; `ethnie.descriptif` (R375) ; valeurs codées en dur hors des tables (ambidextrie, `bouclier_poids`…, migration nécessaire) ; `data-ed` des tableaux des pages (tech-front) ; NOT NULL de `mot_cle_id` (pas petit) ; tables d'administration, historique, sources.
- Laissé par le chantier 15 : `source_onglet` en table fille (2 sources citent plusieurs onglets) ; un classeur porte un `google_id` ou un titre, sans appariement déduit (132 sources liées sur 161) ; la décision du propriétaire du 2026-12-19 (« non, resistants ») est R408 (PR #642) et le commentaire de `schema.sql` sur la résistance de l'Arcane et de la Corruption à la Surcharge magique la cite depuis la 0189.
- Laissé par les suites de la relecture finale (`relecture-2026-12-20.md`, 2026-12-20) : faits : D-1 (message de la garde 0173 dans `GARDES_DE_LA_BASE`, #662) ; B10 en partie (5 `*_brut` retirés, 0187 ; restent `magie_resistance.cible_brut` et `etat_palier.libelle_brut`, écarts réels), E6, E-1, B-1, E-2 (0187) ; E-3, B-4 et les vues sans lecteur B-2, C-2, D-2, F16 (0186) ; A10 (`alias`, `page_tag`, `page_source`, `source_onglet` en `WITHOUT ROWID`, 0189) ; B-7 (B8 : R408, commentaire de `schema.sql` reformulé, 0189) ; F15, B-3 et D-5 faits par la branche de `tech-back`. Tranchés par le registre : D4 relève de R366 (les valeurs typées du bestiaire font foi, le texte des rubriques se rendra d'elles : gros chantier de structure) ; F18 relève de R313 (2) (fiches détachées mises en œuvre avec E8, état provisoire d'ici là). Laissé en choix : A5 (`regles_onglet.ouverture_page_id` n'est pas dérivable : l'ouverture n'est pas forcément la première page du menu et l'édition la change seule, R385 ; cycle `DEFERRABLE` gardé). Restent : D4, D8, D-3, D-4, D-6 (bestiaire, écriture d'origine contre libellé : même choix que 0170, lot 2, avec R366) ; sur demande seulement : D-7, F14, F17 (changent des adresses ou le format des fiches) ; gardés : A-3 (gain mesuré faible), A-1 (lisibilité), F13 (rejeu), E9 et C-1 (servent encore). Questions envoyées au propriétaire : A-2, B-6, D-7 (B-2, B-4, E-3 ont été réglés par 0186). Lot 2 (2026-12-21, 0192) : D8, D-3, D-4 faits (écriture d'origine gardée seulement si elle diffère de la référence, R366), D-6 gardé (déjà conforme depuis 0171) ; D4 laissé (le texte de `monstre_rubrique` est la source éditable de la carte ; plan dans `relecture-2026-12-20.md` §3) ; R417 : retrait de la ligne `etat_magie` Somnolence/Ombre = lot de contenu, sans contrainte d'unicité (la migration échouerait tant que le lot n'est pas appliqué).
- `conception.md` décrit encore `colonne_non_indexee` (ancienne API) : à reprendre par le premier chantier qui touche cette documentation.

## 6. Modèle de brief d'une session de chantier

Le brief tient en une page ; il renvoie à ce fichier au lieu de le recopier :
1. La demande du propriétaire mot pour mot (§1) et ses trois objectifs.
2. « À lire d'abord » : ce fichier (§2 à §5), la ligne du chantier au §3 du rapport, ses constats au §5, `lot-A.md` à `lot-F.md` par `Grep`, `index-releve-0145.md`.
3. Pratique : extrait du site de dev depuis `client/` (après `npm ci`) par `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm run db:extrait`, puis `MAVERICK_CONTENU=<extrait>` ; `curl` passe seul par le proxy.
4. Leçons des chantiers passés : retraits déclarés dans `tables-de-la-base.mjs` ; tests à compteurs (`donnees`, `debug-schema`, `serveur-debug-tables`, `debug-page`) ; règle des index (`conception.md`) ; « base d'avant » des tests de migration ; `ORDER BY` sur les tables `WITHOUT ROWID` ; build après rebase, 14 échecs locaux normaux faute de `sources/raw`, `test:cible` long après un rebase de `schema.sql` ; fusion → version servie en 6 à 12 minutes ; une CI rouge se compare d'abord sur `origin/dev` seul avec l'extrait du jour (d'autres demandes déposent du contenu) ; skills près de leur limite (`base-sqlite-migrations`, `zone-magies`, `zone-bestiaire`).
5. Le chantier : constats, structure cible, limites propres, ce qui lui revient du §5.
6. Zone et voisins, branche `feature/base-<nom>`, PR vers `dev` ouverte avec la fusion automatique (`gh api -X PUT repos/Bravexier/MaverickCenter/pulls/N/ccr/auto_merge -f merge_method=merge`), sans abonnement (résilier s'il se crée), un rappel `send_later` d'environ 40 minutes tant qu'elle est ouverte ; rien vers `master` (le propriétaire, 2026-12-14 : « Oui active les fusion automatiques. Soit en parfaite autonomie mais économise les tokens. Le plan est validé »).
7. Fin : version et schéma servis, migration appliquée sur place, base saine sur un extrait refait.
8. Messages à la supervision : blocage tout de suite, compte rendu final de vingt lignes ; rien d'autre (§3, sobriété).

## 7. État des chantiers

| # | État | PR | Schéma servi |
| --- | --- | --- | --- |
| Décisions | fini (R366 à R389, 3 lots de contenu) | #566, #568 | — |
| 1 | fini (1 table, 4 colonnes) | #570 | 144 |
| 2 | fini (48 index retirés, 9 ajoutés, 1 vue) | #573 | 145 |
| 3 | fini (4 migrations : clés des sorts, créatures, ressources, notes de version) | #576, #578 | 149 |
| 4 | fini (2 migrations, 2 tables nouvelles, colonnes copiées retirées) | #580 | 151 |
| 5 | fini (5 migrations : races, annexes de classe, monstres, améliorations, notes de version) | #582, #583 | 156 |
| 6 | fini (3 migrations : `v_page_entite`, `page_table`, `page_entite` retirée ; R369) | #585, #586 | 159 |
| 7 | fini (`page.donnees` retirée, migration 0160) | #588 | 160 |
| Pause | du 2026-12-15 au 2026-12-17, demandée par le propriétaire | — | — |
| 8 | fini (`v_mot_cle_synonyme` à trois parents, redirection d'une page supprimée, 2 lots : R383/R386, A11) | #596 | 161 |
| 9 | fini (7 migrations 0162-0168 : `race_onglet` fondue, vue R11, peuples ↔ ethnies, Drakos rendu (R402), `maitrise_arme_part` à id entier, `v_classe_depart` ; 2 lots : R374, R376) | #604, #606, #616, #617, #618 | 168 |
| 10 | fini (3 migrations 0169-0171 : R377, `monstre_type` et `alignement`, `lieu`) | #620, #622, #623 | 171 |
| 10 bis | fini (0173 : clé de `monstre_defense.cible_cle`, R406) | #633 | 173 |
| 11 | fini (4 migrations 0172, 0174-0176 : prix lus dans `ressource`, dé en surcharge, `constante_equipement` fondue, affinités et ingrédients recalculés) | #630, #634, #635, #636 | 176 |
| 12 | fini (2 migrations 0177-0178 : 5 copies de `sort` retirées, `mode_hyper_effet` scindée, `magie.npm_plafond`, `types-de-sort`) | #638, #639 | 178 |
| 13 | fini (5 migrations 0179-0183 : index du journal, `historique_lot` (R381), lots sans en-tête redit, modifications livrées purgées, `livraison_id`, fiches : `personnage_sort_prepare`, `personnage_objet`, `personnage_portrait` ; F4 écarté) | #641, #643, #644, #645, #648 | 183 |
| 14 | fini (R367 : 38 ressources rendues modifiables, dont 6 valeurs chiffrées du moteur avec contrôles, route `GET /api/fiche/regles/` lue dans la base vivante ; aucune migration) | #650, #653, #654, #655, #657 | 183 |
| 15 | fini (0184 : `classeur` et `source_onglet`, `source.classeur_id` ; 0185 : `note_cellule` retirée, R370 ; `utilisateur_role` gardée, R382) | #659 | 185 |
| Relecture finale | suites faites (0186, 0187, 0189, 0192 : D8, D-3, D-4 ; D-6 gardé) ; reste D4 (`monstre_rubrique.texte`, laissé avec son plan : `relecture-2026-12-20.md` §3) et les points sur demande ou gardés (voir §5, « Laissé par les suites ») | — | — |
