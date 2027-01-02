# Robot Discord : choisir son personnage et lancer les dés

Première brique « commandes » de E10 (`docs/feuille-de-route.md`). Le robot existe et reste connecté à Discord (R357) ; il ne sait aujourd'hui que lire les rangs.

## 1. Demande du propriétaire, mot pour mot

2027-01-01 :

> « J'aimerai rajouter une nouvelle feature sur le site où plus précisément pour le bot. Est-ce possible de le faire lancer des dés et qu'il donne automatiquement le résultat réussi (critique ou pas) ou echecj (critique ou pas) en prennant le personnage de l'utilisateur. Exemple si moi je fait la commande /roll magie ça me fait lancer un d100 et me donne le résultat exemple 12 - critique car j'aurai sélectionné mon personnage qui a + 10 en critique de part 1 ses stats et la posture mode hyper 100% (par exemple) »

Puis, en réponse à une première proposition :

> « Non le /roll magie ne lance que la compétence magie. Le joueur soir choisir une autre compétences pour les mages colorés et flageleur.
> En fait je cherche le /roll [nom de la compétence]
> Il faut aussi que quand on choisi le personnage avec la commande /personnage on a la liste des personnages du compte a choisir (dans un message que seul l'utilisateur peut voir)
> Ce choix reste uniquement pour l'utilisateur.
> Attention a ne pas installer tout de suite car un autre bot gère déjà une autre commande /roll
> D'ailleurs je veux copier son fonctionnement pour quand au lieu d'une compétence on note la formule de des ça marche (exemple /roll 2D20+6)
> Il faudra d'ailleurs afficher le résultat sur trois ligne : chaque des individuellement, le résultat total, le résultat en texte »

## 2. Ce qui est décidé, ce qui est notre choix

**Décidé par lui** (à consigner en R526) :

1. `/roll <compétence>` lance la compétence écrite, jamais une autre. `/roll magie` lance Magie pour tout le monde ; un Mage Rouge, Vert ou Bleu ou un Flagelleur (R364, R365) écrit lui-même `concentration`.
2. `/personnage` montre la liste des personnages du compte, dans un message que seul l'utilisateur voit. Son choix ne vaut que pour lui.
3. `/roll <formule de dés>` (« 2D20+6 ») lance les dés écrits.
4. Le résultat tient sur trois lignes : chaque dé, le total, le résultat en texte.
5. **Rien n'est installé sur Discord tant qu'il ne le demande pas** : un autre robot a déjà sa commande `/roll`.

**Choix de l'équipe, pas ses mots** (à écrire comme tels au registre) :

- Une formule de dés n'a pas de score, donc ni réussite ni échec : deux lignes seulement, sans la troisième.
- Au-dessus des trois lignes, **une** ligne dit qui lance, quoi, et avec quoi (score, plage de critique, posture prise) : sans elle, le salon ne saurait pas lire le résultat.
- Les paliers de critique du score (96 et 103) se lisent sur le score du jet, bonus ou malus du MJ compris : « le score gagne ou perd alors des points avant le jet » (`guide/reussir-une-action`).
- La posture est celle **enregistrée** sur la fiche, ou celle écrite dans la commande pour ce seul jet ; le robot dit toujours laquelle il a prise. Il n'écrit jamais sur la fiche.
- Avec un seul personnage, pas besoin de le choisir.
- Le robot lance ce qu'on lui demande : ni refus, ni avertissement pour une parade ou une esquive en Offensif ou en Focus (la fiche n'en met pas non plus).
- « Science du critique » (Mage Bleu, « Cette créature a +2 à la réussite critique et à l'échec critique. ») : lu tel quel, l'échec critique va de 94 à 100. La page de la fiche ne change pas (R182 (1), R505).
- L'échec critique bouge aussi en jeu, par des effets que la fiche ne connaît pas : « Tout ou rien » (Guerrier, +5), « Hache fétiche » (+2) et « Lance fétiche » (−2) des Marcass, les sorts « Défaite annoncée » (+5) et « Amplification sombre » (+5, cumulable deux fois), un objet légendaire (−1). Comme pour la réussite critique, le joueur l'écrit dans la commande (`échec-critique`). Sans cela le robot annoncerait un échec simple là où la règle dit critique.
- La ligne de contexte dit l'échec critique seulement quand il ne va pas de 96 à 100.
- En Mode Hyper, l'effet de la race change parfois le jet : « Chaque test de Perception se fait à 95% et impossible d'imposer de malus dessus » (Fenrir ; même phrase pour la Force de l'Orios et l'Agilité de l'Elfe forestier), « Ne peut pas subir de croix » (Fongeoïde). La fiche ne le calcule pas (R172 : « les autres effets restent affichés »), le robot non plus : la ligne de contexte, ou le refus à deux croix, le nomme « non compté », pour que le salon ne prenne pas le verdict pour définitif. Le calculer attend une réponse du propriétaire (RD1 et RD2, `docs/sql/a-valider.md`, §23) ; d'ici là, l'option `bonus` ramène le score à 95. **Remplacé par la décision R528 (2027-01-02)** : la fiche et le robot calculent ces effets, la mention « non compté » disparaît.
- L'autre robot n'est nommé nulle part : on prend la notation commune à tous (`NdX`, `+`, `−`), sans les options propres à chacun (garder les meilleurs dés, relances, dés explosifs) ; question RD3, même registre.

## 3. Ce que voit le joueur

`/personnage`, message visible de lui seul :

```
Choisissez votre personnage : /roll lancera avec lui.
[ <nom du personnage> — niveau <n> · <race> · <classes>   ▾ ]
```

Après le choix, le même message devient « **<nom du personnage>** est votre personnage. Lancez par exemple `/roll magie`. », menu toujours présent pour en changer.

`/roll jet:magie`, message public du salon :

```
<nom du personnage> · Magie 110 % · critique de 1 à 15 · Mode Hyper 100 %
Dé : 12
Total : 12
Réussite critique
```

`/roll jet:2D20+6`, message public :

```
2D20+6
Dés : 14, 3
Total : 23
```

Avec un avantage : « Dés : 12, 87 (avantage) », « Total : 12 ». Plusieurs groupes : « Dés : 2D6 : 4, 2 · 1D8 : 7 ».

Une ligne de contexte, puis les trois lignes demandées, rien d'autre. Avec un bonus ou un malus : « Magie 90 % (110 % − 20) ». Avec un échec critique élargi ou réduit : « critique de 1 à 7 · échec critique de 94 à 100 ». Avec un effet de race non compté : « effet « Truffe ultime » non compté » (remplacé par R528 : « effet « Truffe ultime » : 95 % au moins »). Sans posture : « sans posture ». Texte simple, pas d'« embed » : il s'affiche partout, même chez qui a coupé les aperçus.

## 4. Les règles du jet

Tout vient des sources et des décisions ; rien n'est inventé. Les valeurs se lisent par le moteur de la fiche (`regle_constante`, `critique.*`), jamais recopiées.

| Cas, dans cet ordre | Résultat en texte | Source |
| --- | --- | --- |
| dé de 96 à 100 (94 à 100 avec « Science du critique » ; élargi ou réduit par l'option `échec-critique`) | Échec critique | `guide/reussites-echecs-et-critiques` ; R182 (1) : « même pour un score au-delà de 95 % » |
| dé dans la plage de critique (1 à N) | Réussite critique | même page : « La réussite critique : de 1 à 5 ». Le dé seul compte, même au-dessus du score : une action « normalement irréalisable […] ne réussira alors que sur une réussite critique » |
| dé ≤ score du jet | Réussite | `guide/reussir-une-action` |
| sinon | Échec | `guide/reussir-une-action` |

- **Score du jet** = `scoreDuMoment` (posture comprise, `competencesDe`) + le bonus ou malus du MJ écrit dans la commande.
- **Plage de critique** = `critiqueDe(regles, posture, k, scoreDuJet, sources)` : les paliers 96 et 103 se lisent sur le score du jet ; plafond 1 à 15, plancher 1 à 1 (R180, R203). Le critique en plus écrit dans la commande est une source de plus, **sous le même plafond**.
- **Avantage / désavantage** (`guide/reussir-une-action`) : deux D100, on garde « le plus avantageux », c'est-à-dire le plus bas (le plus haut pour un désavantage).
- **Deux croix** : « la caractéristique n'est plus utilisable, ni aucune de ses compétences » : pas de jet, une réponse privée le dit, et nomme l'effet de race non compté s'il y en a un (remplacé par R528 : le refus ne le nomme plus).
- « Sci du Crit » reste une mention, jamais comptée (R182 (3)) : elle s'ajoute à la ligne de contexte.
- Le hasard : `crypto.randomInt(1, faces + 1)`, injecté dans les fonctions pour les tests.

**Même score que sur la page.** La page prépare la fiche avant de calculer (`scripts/fiche.mjs#rafraichir`) : armure hors liste retirée (`retraitsDeLArmureHorsListe`), six caractéristiques complétées au minimum de la race (`caracteristiquesCompletes`), magie de Symbiose oubliée si le personnage ne l'a plus. Sans cela, une fiche peu remplie donne 0 % au lieu de 10 %. Le robot fait les mêmes trois étapes par une fonction pure de `lib/`, sans rien écrire ; un test compare ses scores à ceux de la page.

## 5. Les commandes

Noms sur le **site public** : `/personnage`, `/roll`. Sur le **site de dev** : `/personnage-essai`, `/roll-essai`. Les deux sites écoutent sans doute le même robot et reçoivent les mêmes événements : chacun ne répond qu'à ses propres noms (et à ses propres menus, par un préfixe du `custom_id`), et se tait pour le reste.

`/personnage` : sans option.

`/roll` :

| Option | Type | Rôle |
| --- | --- | --- |
| `jet` (obligatoire, autocomplétion) | texte | une compétence ou une formule de dés |
| `bonus` | entier, −200 à 200 | bonus ou malus du MJ au score |
| `avantage` | choix : Avantage, Désavantage | deux D100 |
| `posture` | choix : les postures de la base, « Mode Hyper 100 % », « Aucune » | pour ce seul jet |
| `critique` | entier, −15 à 15 | arme, tenaille, don actif… |
| `échec-critique` | entier, −4 à 50 | don actif, arme, sort… ; limites de saisie, pas une règle : aucune source ne plafonne l'échec critique ; à −4, seul 100 reste un échec critique (98 à 100 avec « Science du critique »), aucune source ne le supprime |
| `caché` | booléen | niveau MJ ou Créateur seulement (`guide/reussir-une-action` : les jets des joueurs se font « toujours à découvert ») |

- **`jet`** : s'il contient un dé (`d` suivi d'un nombre), c'est une formule ; sinon une compétence. Comparaison sans accent ni majuscule : nom exact, sinon début de nom s'il n'y en a qu'une (« obs » : Observation) ; « arme » répond en privé « Arme Légère ou Arme Lourde ? ». L'autocomplétion propose au plus 25 noms (limite de Discord, pour 30 compétences), filtrés par ce qui est tapé.
- **Posture écrite** : elle remplace celle de la fiche et coupe son Mode Hyper 100 %. « Mode Hyper 100 % » demande qu'il soit débloqué (`modeHyperDe(…).cent.debloque`) ; les deux drapeaux `mode_hyper` et `mode_hyper_100` se posent ensemble.
- **Formule** : `[N]dX` et nombres, reliés par `+` ou `-`, espaces et majuscules libres, `d20` = `1d20`. Bornes : 100 dés au total, 2 à 1 000 faces, nombres jusqu'à 10 000, 100 caractères. Avec une formule, seul `caché` a un sens : les autres options reçoivent une réponse privée qui le dit. Une formule ne demande ni compte ni personnage.
- **Le personnage** : celui choisi ; sans choix, l'unique ; sinon, en privé, la même liste que `/personnage`.

Tout ce qui n'est pas un résultat (erreur, liste, refus) est **privé** (`flags: 64`). Un résultat public part sans aperçu de lien (`flags: 4`) : un nom de personnage peut contenir une adresse. Le robot vouvoie, comme le site.

## 6. Éteint par défaut : deux interrupteurs

Dans la page **Paramètres** du site de dev (Créateurs ; fichier commun aux deux sites, `serveur/parametres.mjs`), un nouveau type de réglage `oui_non` (case à cocher) et deux réglages, **non par défaut** :

| Réglage | Lu par | Effet quand il est coché |
| --- | --- | --- |
| `commandes_discord` | le site public | `/personnage` et `/roll` pour tout le serveur |
| `commandes_discord_essai` | le site de dev | `/personnage-essai` et `/roll-essai`, visibles des seuls administrateurs du serveur Discord (`default_member_permissions: "0"`), servis à partir du niveau MJ (le site de dev est fermé en dessous, R310) |

- L'aide de `commandes_discord` dit qu'un autre robot peut avoir déjà une commande `/roll` : Discord accepte les deux, les joueurs en verraient deux.
- Coché : le service enregistre ses commandes auprès de Discord en une trentaine de secondes (la veille de la passerelle). Décoché : il les retire.
- **Jamais de `PUT` de la liste entière** (il effacerait les commandes de l'autre site) : `GET` de la liste de notre application, puis `POST` des définitions absentes ou changées, `DELETE` de nos seuls noms en trop. Les commandes d'un autre robot ne sont pas dans cette liste : elles ne peuvent pas être touchées. La comparaison porte sur nos seuls champs (Discord en renvoie d'autres).
- L'accord avec Discord se refait à la connexion (`READY`) et quand le réglage change, pas à chaque veille ; après un échec, pas de nouvel essai avant 5 minutes (Discord compte les créations par jour). Une même panne ne se note qu'une fois au journal, jusqu'au prochain succès.
- À l'arrêt du service, rien n'est retiré.
- Une commande reçue alors que l'interrupteur est éteint : réponse privée « fermées pour l'instant ».

## 7. Le service

```
Discord ──(passerelle R357, INTERACTION_CREATE)──▶ passerelle-discord.mjs ──▶ commandes-discord.mjs ──▶ réponse par l'API
                                                                                │
                        personnage-choisi.mjs · fiches.mjs#lireFiche · regles-de-la-fiche.mjs · lib/jet-de-des.mjs
```

- **`client/src/lib/jet-de-des.mjs`** (pur, sans DOM ni Node) : lire une formule, la lancer, trouver une compétence, préparer la fiche, juger un D100, écrire les lignes du résultat. Hasard injecté.
- **`client/serveur/personnage-choisi.mjs`** : la liste des personnages d'un compte (nature `joueur`, `proprietaire_id` = le compte : jamais ceux qu'il voit sans les posséder), le choix, son enregistrement.
- **`client/serveur/commandes-discord.mjs`** : définitions, enregistrement, réponses. Une fabrique à dépendances injectées (`fetch`, horloge, hasard, base, réglage, paramètres, gel), comme `creerPasserelle`.
- **`passerelle-discord.mjs`** : un `case 'INTERACTION_CREATE'` (serveur du jeu seulement) et un appel dans `READY` et dans la veille. **`INTENTIONS` ne change pas** : les commandes n'en demandent aucune.

Garde-fous :

- **Les rangs d'abord (R357).** Aucune erreur d'une commande ne peut arrêter la passerelle ni le service : tout est asynchrone et rattrapé (`.catch` sur chaque promesse ; le service n'a pas de `unhandledRejection`), chaque appel à Discord a un délai (8 s, `DELAI_DISCORD_MS`).
- **Discord attend une réponse en 3 secondes.** Réponse directe (type 4), sans « réflexion » : le calcul prend quelques millisecondes une fois les règles lues. Les règles se lisent à l'ouverture des commandes (environ 1 s), puis se gardent décodées tant que `reglesDeLaBaseVivante(db).version` ne change pas.
- **Secrets.** Ni le jeton du robot, ni celui d'une interaction (il est dans l'adresse de la réponse) au journal ou aux métriques ; ni nom de personnage, ni texte tapé.
- **Droits.** Le personnage est relu et son propriétaire revérifié **à chaque jet** ; la lecture passe par `lireFiche(db, id, appelant)`, jamais par `lireLaFiche`.
- **Pas d'injection.** Le nom du personnage est échappé (Markdown, retours à la ligne, caractères de contrôle et marques de sens d'écriture ; vide : « Sans nom ») ; une formule est réécrite depuis ce qui a été lu, jamais recopiée ; `allowed_mentions: { parse: [] }` sur chaque message.
- **Gel d'une mise à jour** : `/roll` marche (lecture) ; `/personnage` répond en privé que le choix n'a pas pu être enregistré.

## 8. La base

Une table de structure, migration suivante (`ecrire-une-migration`), section des comptes et des fiches : un compte → un personnage au plus.

- Clé primaire : le compte (`utilisateur`, `ON DELETE CASCADE`). Le personnage : `ON DELETE CASCADE` (une fiche effacée emporte le choix).
- Une table à part plutôt qu'une colonne de `utilisateur` : la synchronisation des fiches de la production vers le dev recopie les colonnes d'un compte qu'elle crée, et citerait une fiche pas encore copiée.
- À ajouter à `TABLES_HORS_PERIMETRE` (`client/scripts/synchro-fiches-lib.mjs`) : le choix est propre à chaque site.
- Classée avec les fiches et les comptes (`client/src/lib/fiche-format.mjs` : `TABLES_FICHES` et `HORS_FICHE` ; libellé dans `client/src/lib/ressources/wiki.mjs`) : c'est ce qui la fait recopier quand la base du site est refaite, et vider dans l'extrait.
- Données personnelles : la page Confidentialité en parle, l'effacement du compte l'emporte.

## 9. Pages et documentation

- **Paramètres** : la case à cocher, dans `scripts/parametres.mjs`.
- **Confidentialité** : le robot n'est plus seulement en « lecture seule » : il répond aux commandes quand elles sont ouvertes ; ce qu'il lit (identifiant Discord de la personne, ce qu'elle a tapé, sa fiche choisie), ce qu'il garde (le personnage choisi, jusqu'à l'effacement du compte ou de la fiche), ce qui s'affiche dans le salon (nom du personnage, compétence, score, résultat, même pour une fiche privée). Date de mise à jour de la page.
- **`docs/serveur.md`** : une section « Commandes du robot », et la ligne des réglages dans « Paramètres communs ». **`docs/feuille-de-route.md`** E10 : commandes écrites, éteintes. **Registre** : R526.
- Skills de zone : demandes à `tech-skills` en fin de lot.

## 10. Tests

- `jet-de-des` : formules (valides, bornes, refus), compétences (accents, début de nom, ambigu), verdict aux bords (1, N, N+1, score, score+1, 93 à 96, 100), score au-delà de 95 %, score nul, avantage, deux croix, plafond et plancher avec le critique de la commande, les trois lignes.
- Même score que la page : un test dans le vrai navigateur (`client/test/navigateur/`) compare le score affiché des 30 compétences à celui du robot, sur une fiche complète et sur une fiche à peine remplie.
- `personnage-choisi` : seulement les siens (ni prétiré, ni partagé, ni détaché), un choix par compte, le choix d'un autre compte intact, cascade.
- Commandes avec un Discord simulé : **par défaut, aucune écriture vers Discord** ; coché puis décoché ; les noms de l'autre site jamais touchés ; réponses privées ou publiques ; menu d'un autre site ignoré ; `caché` refusé à un joueur ; gel ; panne de Discord sans effet sur la passerelle ; aucun jeton au journal.
- Migration, synchronisation (table hors périmètre), paramètres (type `oui_non`), page Confidentialité.

## 11. Approches écartées

| Approche | Pourquoi non |
| --- | --- |
| Commandes reçues en HTTP signé (ce que proposait E10) | Une porte publique de plus à tenir et à signer, et Discord n'accepte qu'une seule adresse pour tout le robot, donc un seul des deux sites. La passerelle est déjà ouverte. |
| Lire les messages du salon (`!roll magie`) | Demande à Discord le droit de lire tous les messages du serveur. |
| Un robot de dés tout fait | Il ne connaît pas les fiches. |
| Ouvrir les commandes par une commande de l'hôte | Un accès au serveur à chaque essai ; la page Paramètres suffit. |
| Une constante du code à changer pour ouvrir | Une publication complète pour allumer, une autre pour éteindre. |

## 12. Hors sujet

Jets de dégâts et de sorts, chakra dépensé, jets pour un monstre ou un PNJ, enregistrement automatique de la posture, historique des jets, options avancées d'un autre robot.

## 13. Mise en service, par le propriétaire

1. Essai : cocher « Commandes d'essai », puis `/personnage-essai` et `/roll-essai` sur Discord, à côté de l'autre robot.
2. Publier la version sur le site public (circuit habituel, à sa demande).
3. Retirer l'autre robot, ou lui fermer sa commande (Discord : Paramètres du serveur, Intégrations).
4. Cocher « Commandes du robot ».

## 14. Ce que Discord attend (API v10)

- **Reçu** (`INTERACTION_CREATE`, champ `d`) : `{ id, token, type, guild_id, member: { user: { id } }, data }`. `type` 2 : commande (`data.name`, `data.options[] = { name, type, value }`) ; `type` 3 : menu (`data.custom_id`, `data.values[]`) ; `type` 4 : autocomplétion (comme 2, l'option en cours porte `focused: true`).
- **Répondre** : `POST /interactions/{id}/{token}/callback`, sans en-tête `Authorization`, corps JSON `{ type, data }`, dans les 3 secondes. `type` 4 : message (`data.content` 2 000 caractères au plus, `data.flags: 64` pour un message privé, `data.components`, `data.allowed_mentions`) ; `type` 7 : remplace le message du menu ; `type` 8 : `data.choices[] = { name, value }`, 25 au plus.
- **Menu** : `{ type: 1, components: [{ type: 3, custom_id, placeholder, options: [{ label, value, description, default }] }] }` ; 25 options par menu, 5 menus par message, 100 caractères par champ.
- **Commandes du serveur** : `GET`, `POST` (crée, ou remplace celle du même nom) sur `/applications/{application}/guilds/{serveur}/commands`, `DELETE …/commands/{id}`, avec `Authorization: Bot …`. L'application est `d.application.id` du `READY`. Types d'option : 3 texte, 4 entier (`min_value`, `max_value`), 5 booléen ; les obligatoires d'abord ; `choices` et `autocomplete` s'excluent.
- Un compte qui a plus de 125 personnages (5 menus de 25) ne voit que les 125 premiers par ordre alphabétique, et le message le dit.
