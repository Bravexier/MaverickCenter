---
name: zone-mots-cles-ancrage
description: "Ancrage des mots-clés (R309) : un mot-clé par page, sort et type de sort, son verrou (refusDuVerrou, refusDuDetachement), ce qui suit l'élément, l'`ancrage` d'une opération de lot, « Préparer l'ancrage » et ses lots. À charger avant de lire, modifier ou relire edition-ancrage*.mjs, mots-cles-ancrage.mjs, lots-d-ancrage.mjs ou leurs tests."
paths: ["client/serveur/edition-ancrage.mjs","client/serveur/edition-ancrage-lots.mjs","client/src/lib/mots-cles-ancrage.mjs","client/src/lib/lots-d-ancrage.mjs","client/test/serveur-edition-ancrage*.test.mjs","client/test/serveur-edition-lots-ancrage.test.mjs","client/test/mots-cles-ancrage*.test.mjs","client/test/notes-de-version-ancrage.test.mjs","client/test/aide-ancrage.mjs","client/test/db-0131-ancrage-mots-cles.test.mjs"]
user-invocable: false
---
# Mots-clés : l'ancrage (R309)

Tables, clé, balises : skill `zone-mots-cles`. Champs lus et écrits sur l'élément (0136), pages de notion, autre verrou (`mot_cle.verrou`) : skill `zone-mots-cles-service`. Adresse qui suit le titre (R316) : skills `zone-mots-cles-service` et `zone-edition-lots`.

## Fichiers
- `serveur/edition-ancrage.mjs` : le verrou (`refusDuVerrou`, `refusDuDetachement`, `sousLeVerrou`), le suivi (`outilsDeLAncrage`), sans import de `serveur/edition.mjs`.
- `lib/mots-cles-ancrage.mjs` : le plan, calcul pur (`planDeLAncrage`, `estAncre`, `TYPE_DE_RUBRIQUE`, `TYPE_UNIQUE`, `REPRISES`, `categorieDuType`) ; `lib/lots-d-ancrage.mjs#estUnLotDAncrage` (décision R309 **et** auteur `préparer l’ancrage`).
- `serveur/edition-ancrage-lots.mjs` : « Préparer l'ancrage ». Format : `lib/lot-de-changements.mjs#controlerLAncrage` ; traduction : `serveur/edition-lots.mjs#traduire`.

## À lire
- `docs/chantier-ancrage-mots-cles.md`, §5 (mise en place), §6 (tout suit seul), §7 (verrou au Glossaire), §10 (note de version). Ce qu'il dit des copies `mot_cle.libelle` et `url`, et de l'adresse qui ne bouge pas, ne vaut plus depuis la 0136 et R316.

## Modèle
- Ancre : `page.mot_cle_id`, `sort.mot_cle_id`, `type_sort.mot_cle_id` (0131, index UNIQUE partiel ; `TABLES_ANCRABLES`). Un mot-clé est **ancré** (`estAncre`) s'il a une référence de la base (ces trois tables, une magie, un type de dégâts : `referencesDesMotsCles`) ou une monnaie (`monnaie_id`). Le navigateur le lit à `element` (`lib/mots-cles.mjs#aUnElement`).
- Un type de sort n'est pas l'élément de son mot-clé : le nom se lit sur sa page de notion, sinon sur son repère.
- Un seul type par mot-clé (R309 (13)) : la colonne `mot_cle.categorie_id` (0137). Deux éléments de même nom : le type s'ajoute à la clé ; même type, le parent (la magie d'un sort : seule extension de R232 (9)).
- Un mot-clé ancré par le service naît à `verrou` 0 (R219 (5)) ; l'ancrage le protège autrement, ci-dessous.

## Le verrou d'un mot-clé ancré (`refusDuVerrou`, 409)
- À ne pas confondre avec `mot_cle.verrou` : il rétablit, pour les seuls ancrés (verrouillés ou non), l'interdiction de modifier (R309 (9)).
- Une **route** ne fait aucun geste : ni nom, adresse, définition, couleur, icône, ni `categories`, `synonymes`, `suppression` (forcée comprise), `fusion` dans un autre. Renvoyer les valeurs en place n'est pas un geste.
- Un **lot** corrige le type, la couleur, l'icône, les synonymes et la définition (R309 (17)) ; jamais `FERME_AUX_LOTS` (`libelle`, `url`, `cle`, `suppression`, `fusion`), session Créateur comprise.
- **Aucun refus du module ne cite un `R<n>`** : un refus qui en cite un devient un verrou qu'une session Créateur ouvre (`edition-lots.mjs#ecrireLesOperations`). `sansNumeroDeDecision` retire ceux de la règle des clés. Le verrou se lit avant `mot_cle.verrou` et les refus des autres règles.
- `sousLeVerrou` : ni l'annulation d'un lot (R291), ni le rejeu (`gel` faux : R219 (6)) ; sur un lot, `gel` faux ne le lève pas.
- Une balise réécrite dans la définition d'un ancré, parce qu'on fusionne ou supprime un autre mot-clé, n'est pas un geste sur lui (`modifier`, option `reecriture`).
- Cible de fusion : un ancré reçoit la clé de la source et rien d'autre ; une source à synonymes est refusée (`refusDesSynonymesTransmis`).
- `refusDuDetachement` (lots seulement) : retirer ou remplacer un lien non nul de `magie`, `type_degats`, `type_sort` ou `mot_cle.monnaie_id`, supprimer la ligne qui le porte, supprimer une monnaie citée par un mot-clé : refusé, pour qu'un lot ne contourne pas le verrou en détachant d'abord. Poser un lien sur NULL reste permis. Pour une page ou un sort, `ancrerElement` refuse de même.
- Type : la création par une route avec plusieurs est refusée (`refusDeLaSecondeCategorie`) ; un lot se juge à l'état de fin, sur les mots-clés dont il écrit une ligne `mot_cle_categorie` (`edition-lots.mjs#planDesTypes` : ni aucun, ni plusieurs). `secondesCategories` ne juge plus que la structure d'avant la 0137.

## Tout suit l'élément (R309 (5), (11), (16))
- Créer une page (`creerPage`) l'ancre (`ancrerLaPage`, type de sa rubrique). La création ou le renommage d'une page ou d'un sort n'est **jamais** refusé à cause du mot-clé : un nom que la règle ne sait pas distinguer laisse la page sans ancre (création) ou la clé telle quelle (renommage, `edition-mots-cles.mjs#clesTenues`), « à trancher » à la prochaine « Préparer l'ancrage ».
- `suivreLesElements`, en fin de tout lot du service, lit ce que **ce** lot a changé (`w.lignes`, jamais l'état de la base : un renommage annulé ne revient pas) : `page.titre`, `sort.nom`, `repere.nom`, `magie.nom` (parent des sorts homonymes) ou un mot-clé retiré recalculent les clés ; pour ces deux derniers le recalcul est dû, son refus remonte. Ni en annulation ni au rejeu.
- Supprimer une page, un métier, une fiche de don ou un sort : `motCleARetirer` avant toute écriture (409 si le mot-clé est verrouillé, ou cité hors des textes de l'élément : `details.citations`, un seul message avec les liens rompus, `motsClesPropres`), `retirerLeMotCle` après ; les synonymes d'un mot-clé qui reste sont mis de côté avant (`mettreDeCoteLesSynonymesDe`) et remis sur son nouvel élément. Son propre mot-clé ne cite pas l'élément. Tenu par un autre élément ou porté par un sort (`sort_mot_cle`), il reste (R289).
- Un sort se supprime par un lot (`ecrire_supprimer`) ; un sort créé par un lot est ancré par la prochaine « Préparer l'ancrage » (après la prochaine installation, R348).

## L'`ancrage` d'une opération de lot
- Insertion d'un `mot_cle` : `{ table: 'page' | 'sort' | 'type_sort', id, type }` (`type` : un id de catégorie) → `ancrer_nouveau` puis `verifier_ligne`. `apres` : `id` ; pour un type de sort, aussi `libelle`. `libelle` et `url` donnés doivent être ceux de l'élément (409). Le lien lu sur la page ou le sort doit mener à une page du site (`refusDuLienDeLAncre`).
- Modification d'un `mot_cle` : `{ aligner: true }`, gardé pour les lots d'avant la 0136 (déjà déposés, rejoués ou repris). `alignerMotCle` n'écrit plus rien : il refuse un mot-clé introuvable (404) ou qui n'ancre aucun élément (409) ; `verifier_ligne` compare `libelle` et `url`.
- Insertion d'une `page` : `{ notion: true }` (skill `zone-edition-lots`).
- Poser l'ancre d'un élément existant : modifier son `mot_cle_id` (`ancrer_element`) ; en changer ou la retirer, seulement à l'annulation. Une catégorie de mots-clés s'insère par le service (`id` en jeton, `libelle`).
- Catégorie, ancre, alignement et nom de repère ne recalculent pas les clés sur le moment : une fois après la dernière opération (`changeUneCle`, `recalculer_les_cles`), sur l'état final ; un refus à ce moment n'est pas un verrou.
- Annulation : annuler la ligne d'un mot-clé créé et ancré emporte ses lignes, celle d'un reclassement d'un lot d'ancrage aussi ; l'ancre d'un mot-clé existant s'annule seule. La clé recalculée d'un voisin ne s'annule pas seule, elle suit la ligne qui l'a causée. Un lot de l'équipe qui cite R309 sans l'auteur de l'action est ordinaire.

## « Préparer l'ancrage »
- `POST /api/edition/lots/ancrage/` (classe `proposition` ; `{ reprendre? }`) lance en tâche de fond et répond 202, 409 si elle tourne ; `GET` rend `{ en_cours, resultat, erreur }`, gardé en mémoire (perdu au redémarrage). R348 : plus de bouton, le service la lance seul après chaque installation, après le recalcul (`serveur/apres-installation.mjs`, une fois par version, `db/apres-installation.json`) ; la page garde « Reprendre les lignes annulées » et le message (skill `zone-mise-a-jour-lots`).
- Cinq lots de nature `decision`, dans l'ordre : `noms` (catégories nouvelles, type unique, ancres existantes), `sorts`, `pages`, `capacites`, puis `notions` quand les quatre autres n'ont plus rien. Le plan est recalculé après chacun ; les créations attendent les quatre catégories de `CATEGORIES_NOUVELLES`.
- Avec la clé de dépôt ou une session Créateur, chaque lot s'applique ; le premier refus arrête la suite avec son motif. Sinon, un seul lot en proposition. Une proposition en attente ou le gel des écritures, relu avant chaque lot, arrêtent aussi ; le lot parti va au bout.
- Rejouable et sans devinette : ce qui manque seulement ; une page que plusieurs mots-clés désignent, un mot-clé repris disparu, un nom refusé, un mot-clé sans type unique hors de `TYPE_UNIQUE` vont dans `a_trancher`. Le plan écarte les pages d'exemple.
- Une ligne annulée reste écartée (R291 ; `lignesAnnuleesDeLAncrage`, lots lus du plus ancien au plus récent) jusqu'à « Reprendre les lignes annulées » (`reprendre: true`). Une catégorie annulée bloque les créations et les pages de notion.

## Ailleurs
- Note de version : les mots-clés ajoutés à des éléments existants font une ligne condensée (`notes-de-version.mjs#comparerLesMotsClesAncres`) ; un mot-clé créé ou renommé avec son élément n'a pas de ligne à lui.
- Infobulle, Glossaire, Recherche : la définition écrite, sinon le texte de l'élément, lu à l'affichage (`mots-cles-balises.mjs#definitionDuMotCle`).
- `GET edition/en-attente/` (`edition-journal.mjs#lignesEnAttente`, `pourLesPages`) n'envoie aux pages ni les tables du vocabulaire ni les lignes qui n'écrivent que `mot_cle_id` : des milliers de lignes bloquaient le Glossaire.

## Tests
- `serveur-edition-ancrage` (« Préparer l'ancrage »), `-ancrage-suivi`, `-ancrage-verrou`, `-ancrage-categories`, `-ancrage-notions`, `serveur-edition-lots-ancrage`, `mots-cles-ancrage` et `mots-cles-ancrage-notions` (le plan), `notes-de-version-ancrage`, `db-0131-ancrage-mots-cles`. Aide : `test/aide-ancrage.mjs`.
