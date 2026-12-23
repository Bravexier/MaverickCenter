# La galerie : toutes les images du site, chacune avec son auteur

Conception validée par le propriétaire sur maquette le 2026-12-23 (« Valider la maquette »), à partir de sa demande du 2026-12-22. Maquette cliquable (page privée) :
https://claude.ai/artifact/QS8h7QbRAtCTocJ2rxkyxm. Elle fait foi pour l'apparence et les textes ; ce document dit comment le site la réalise.
Sections 4 à 11 corrigées le même jour, après relecture contre le code et relecture du plan ; section 11 ajoutée (l'accueil, demandé après la maquette) ; section 10 : ce que la session principale a tranché sur sa délégation. Plan : `docs/superpowers/plans/2026-12-23-galerie.md`.

## 1. But

La page Galeries ne montrait que le logo, sous un texte « En construction ». Elle devient la page de toutes les images de Maverick, où chaque image dit qui l'a faite :
un artiste (que l'on crédite et que l'on peut contacter) ou une IA.

**Ce qui compte :** créditer les artistes. Une image sans auteur connu le dit (« Artiste inconnu », « IA inconnue ») au lieu de se taire.

**Hors sujet :** albums, commentaires, votes, téléchargement, droits d'auteur, retouche d'image, changement de la règle de copie des fiches (R405).

## 2. Ce que le propriétaire a décidé

Demande du 2026-12-22 et réponses du 2026-12-23 : « Valider la maquette », à un message qui posait trois questions (points 6, 7 et 8) et disait « sans précision de votre part, je prends (a) partout ». À consigner au registre à partir de R445.

1. **Un tag par image**, sous forme de badge : vert avec un pinceau pour un artiste, bleu avec une tête de robot pour une IA. Textes exacts : `Artiste inconnu` ;
   `Artiste : <nom>` ; `IA inconnue` ; `IA <outil> - <propriétaire>` ; suivis de zéro, un ou plusieurs liens.
2. **Champs libres** : nom de l'artiste, nom de l'IA, propriétaire de l'IA. **Liens** : une adresse valide par ligne. Tous peuvent être vides : le tag devient « inconnu(e) ».
   Le choix entre artiste et IA est obligatoire et n'a pas de valeur par défaut quand on dépose une image.
3. **Une image déposée sur une fiche de personnage ou dans le bestiaire arrive toujours dans la galerie**, avec ce choix demandé au dépôt.
4. **Modifier un tag** : un Créateur, ou la personne qui a mis l'image en ligne.
5. **Supprimer** : un Créateur. L'image quitte la galerie et reste où elle sert ; une case à cocher la supprime totalement du site.
6. **Synchronisation** : du site de dev vers la production pendant la mise à jour, de la production vers le site de dev après. La dernière modification est gardée en cas de conflit.
   **Pour la galerie seulement** : la règle des fiches (R405, « la production écrase, toujours ») ne change pas.
7. **Le portrait d'une fiche privée ou réservée au MJ** n'apparaît dans la galerie qu'à ceux qui peuvent voir la fiche.
8. **Une image qui montre de la nudité** est floutée jusqu'au clic.
9. **Images déjà en place** : logo = artiste Jonathan Noyau (https://www.legrog.org/biographies/jonathan-noyau) ; prétirés = artistes ; fiches de joueur = « IA inconnue » ;
   écus des magies = `IA Claude - Bravexier`, avec le lien vers son compte Discord.

Ajouts montrés dans la maquette et validés avec elle : recherche, filtres (genre, nom, provenance), titres, bouton « Ajouter des images » réservé aux Créateurs.

## 3. Approches

| | Où vivent les images et leurs tags | Pour | Contre |
| --- | --- | --- | --- |
| **A (retenue)** | Des tables vivantes de la base, comme les fiches ; une image de fiche ou de bestiaire y est décrite, pas recopiée | Un joueur dépose aussi en production ; une seule règle de copie entre les sites ; sauvegardes et bascule déjà en place | La base grossit (environ 30 Mo pour les images reçues) |
| B | Du contenu, livré par le paquet de mise à jour | Journal et annulation existants | Le contenu ne s'écrit que sur le site de dev : un joueur ne pourrait rien déposer en production |
| C | Des fichiers sur le disque du serveur | Base légère | Un volume, des sauvegardes et une copie de plus à tenir dans `deploy/` ; une image et son tag peuvent diverger |

## 4. Données

Trois tables vivantes (section 13 du schéma, migration 0194), recensées avec les tables de fiches (`TABLES_FICHES`) pour survivre à la bascule et rester vides dans l'extrait. Elles restent **hors de la
copie des fiches** (`TABLES_HORS_PERIMETRE` de `synchro-fiches-lib.mjs`) : `galerie_image` cite `personnage`, et R405 remplacerait sinon les lignes du site de dev par celles de la production.

**`galerie_image`** : une ligne par image *décrite*.
- `id` dit l'image, et les deux sites parlent de la même ligne : `portrait:<empreinte>` pour une **image du site** (un prétiré ou le bestiaire la porte, ou l'a portée), `fiche:<fiche>:<empreinte>` pour le
  portrait d'une autre fiche, `illustration:<empreinte>`, `site:<clé>`. **Le tag suit l'image, pas la place** : une image remplacée n'hérite jamais de l'auteur de la précédente.
- Pourquoi l'empreinte seule pour une image du site : constaté le 2026-12-23, les 17 prétirés portent les mêmes images en production et sur le site de dev, mais n'ont aucun identifiant commun. Un tag rangé
  par fiche n'aurait jamais atteint l'autre site.
- `source` : `illustration` (déposée dans la galerie), `portrait` (image du site), `fiche`, `site` (logo, écus). `personnage_id` (source `fiche`) : clé étrangère, `ON DELETE CASCADE`. Aucune clé vers le
  bestiaire : le contenu est remplacé à chaque bascule, et le portrait d'une espèce passe à sa première carte.
- **Le tag**, daté par `modifiee_le` : `genre` (`artiste`, `ia`, ou vide si aucun tag n'est écrit), `nom`, `proprietaire`, `titre` (illustration seulement : une image de fiche ou de monstre porte le nom de
  sa fiche ou de son monstre), et les liens.
- **Ce qu'un Créateur décide**, daté par `moderee_le` : `floutee` ; `retiree_le` (hors de la galerie, toujours où elle sert) ; `supprimee_le` (effacée du site : la ligne reste comme trace, sans son fichier,
  pour que l'autre site l'apprenne). Deux dates, sinon un tag corrigé en production effacerait un flou posé sur le site de dev.
- `mise_en_ligne_par` (compte, `ON DELETE SET NULL`) et `mise_en_ligne_le` : le premier dépôt.

**`galerie_lien`** : `(image_id, rang, url)`. **`galerie_fichier`** : le fichier d'une illustration seulement (`type`, `largeur`, `hauteur`, `vignette` et `contenu` en BLOB) ; à part, pour que la liste ne lise
jamais les images.

**Toute image a un tag** : celui de sa ligne, sinon un tag calculé : image du site → artiste inconnu, portrait d'une autre fiche → IA inconnue, logo et écus → leur tag écrit dans `lib/galerie.mjs`. Aucune
reprise de données n'est donc nécessaire au lancement.

**Une image du site, une ligne et une carte**, où qu'elle serve : la copie d'un prétiré n'ajoute pas de carte, suit son tag, son flou et son retrait, et son joueur ne change pas ce crédit. Quand un prétiré va
perdre une image (portrait changé ou retiré, fiche supprimée ou rangée à un compte), la ligne est créée si elle manque : l'image reste créditée à un artiste là où elle sert encore.

**Poids.** Une image déposée est réduite par la page : 1 400 px de côté au plus, WebP (JPEG à défaut), 525 000 octets au plus ; sa vignette, 480 px et 100 000 octets. Les portraits gardent leurs règles, et
n'ont pas de vignette ; le réglage « taille maximale d'un portrait » (R363) ne vaut que pour eux. Mesuré : + 29,6 Mo pour les images reçues.

## 5. Service

| Route | Effet | Qui |
| --- | --- | --- |
| `GET /api/galerie/` | La liste, sans les fichiers : tag, liens, provenance, dimensions, et ce que l'appelant peut faire (`modifiable`, `floutable`, `supprimable`, `ajouter`) ; `?hasard=12` : le tirage de l'accueil (§ 11) | qui lit le site ; un prétiré est vu de tous, une autre fiche par `v_personnage_visible` |
| `GET /api/galerie/<id>/image/`, `…/vignette/` | Le fichier, aussi pour une image de fiche ou de bestiaire (sans vignette) ; cache long quand l'adresse porte l'empreinte, toujours privé ; pour la fiche d'un joueur, le droit se revérifie à chaque demande | comme la liste |
| `POST /api/galerie/` | Ajouter une illustration et son tag ; ou dire qui a fait une image du site qui n'a pas de tag écrit | Créateur ; la clé de dépôt du site de dev (§ 10) |
| `PUT /api/galerie/<id>/` | Changer le tag, le titre d'une illustration, le flou ; annuler un retrait | Créateur ; la personne qui l'a mise en ligne, pour le tag et le titre seulement |
| `DELETE /api/galerie/<id>/` | Retirer de la galerie ; `?totale=1` supprime du site | Créateur, jamais une clé |

- **`version`** : chaque image en porte une ; une écriture partie d'une image qui a changé entre-temps est refusée (409).
- **« Mise en ligne par »** : le compte de la ligne, sinon le joueur de la fiche. Un Créateur qui corrige le tag d'un joueur ne prend pas sa place. Le nom n'est pas montré à un visiteur non connecté.
- **Suppression totale** : illustration qu'aucun monstre ne porte → toujours totale, fichier effacé, ligne gardée comme trace (portée par un monstre : § 12) ; image du site → elle quitte chaque prétiré et chaque fiche de joueur qui la porte, et sur le site de dev la carte du
  bestiaire, par le journal d'édition ; portrait d'un joueur → il quitte sa fiche. Rien d'autre de la fiche ne change. Une fiche sans joueur (compte effacé) garde son image, hors de la galerie (R313). En
  production, une image portée par le seul bestiaire ne se supprime pas : la case est grisée et le dit. Logo et écus font partie du code : ils quittent la galerie, la case est grisée et le dit.
  La boîte dit avant ce que l'image quitte, et ce qui la garde s'il y a lieu.
- **Dépôt sur une fiche** : le tag voyage à côté de la fiche, jamais dedans (`portrait` est une chaîne, et tout ce qui est dans la fiche entre dans sa version). La page l'envoie dans `portrait_tag` quand sa boîte
  vient d'être validée ; le service l'écrit dans la même transaction que la fiche et le rend dans l'enveloppe de sa réponse, comme `a_moi`. Un portrait nouveau sans tag est refusé par la page ; le service,
  lui, l'accepte et la galerie montre le tag calculé. La ligne n'est écrite que si l'image ou le tag change : sinon chaque enregistrement de la fiche gagnerait la copie entre les sites. L'import d'un classeur
  qui porte une image ouvre la même boîte. Une base qui n'a pas encore les tables (le service retombé sur celle d'avant) refuse une fiche envoyée avec un tag, plutôt que de le perdre sans le dire.
- **Dépôt au bestiaire** : même boîte ; le tag part avec l'enregistrement du portrait (`POST /api/edition/`, clé `galerie`) et s'écrit dans la transaction du lot, hors du journal d'édition, qui refuse les tables
  des fiches.
- **Limite de débit** : les images de la galerie ont leur propre compteur (1 200 par minute, réglable) ; faire défiler 260 vignettes ne doit pas bloquer un visiteur.
- **Liens** : `http` ou `https` seulement, contrôlés par la page et par le service ; affichés en texte échappé, `rel="noopener noreferrer"`.

## 6. Pages

- **`/galeries/`** : la page est fabriquée vide et se remplit par `GET /api/galerie/`. Rangées justifiées, badge court sur chaque image, recherche, filtres, image en grand (flèches, clavier ; balayage du
  doigt : § 10), formulaire du tag, suppression, ajout de plusieurs images (envoyées une à une : 30 écritures par minute et par visiteur). Reprend la maquette (`maquette.css`, `maquette.js`) dans les styles et
  les scripts du site, avec les couleurs du thème. Ordre mêlé et stable, comme la maquette ; une image ajoutée passe en tête jusqu'au rechargement. `?image=<id>` ouvre cette image en grand.
- **Pour le Créateur, en plus de la maquette** : la case « Nudité : flouter l'image », à l'ajout comme sur une image en place, sans laquelle rien ne pose le flou ; la case « Supprimer totalement » grisée, avec
  sa raison, sur le logo et les écus, où la maquette la laissait cocher ; dans la provenance, « Retirées », s'il y en a, pour remettre une image. Une image floutée
  s'ouvre en clair quand on clique sa vignette ; atteinte par les flèches ou une adresse, elle reste floutée jusqu'au clic.
- **Le tag et son formulaire** servent à trois endroits (galerie, fiche, bestiaire) : un seul module, `scripts/tag-image.mjs`, glissé dans la boîte de recadrage qui existe déjà. Une image neuve n'a aucun choix
  coché ; une image en place montre son tag.
- **Version portable** : elle n'emporte pas le script de la galerie (alias vers `scripts/edition-absente.mjs`), car deux scripts de page ne peuvent pas y partager un module. Là, et sans script, la page dit que la
  galerie se lit sur le site.
- **Disparaissent** : le texte « En construction », la liste écrite en dur, le carrousel et ses styles (plus aucune page ne les pose).
- **Confidentialité** : la page dit que le portrait d'une fiche paraît dans la galerie pour ceux qui peuvent voir la fiche, que le site garde qui a mis une image en ligne et quand, à qui ce nom est montré, ce
  qui reste quand le compte est effacé ou l'image supprimée, et que la galerie se copie dans les deux sens entre les deux sites.

## 7. Copie entre les deux sites

À la fin d'une activation réussie, `activer.sh` fait trois gestes, sur le modèle de la synchronisation des fiches (copie `.backup`, conteneur sans réseau, un échec n'annule ni ne bloque la mise à jour) :
1. galerie, du site de dev vers la production, après une sauvegarde datée de la production (trois gardées, hors des copies horaires) ;
2. fiches, de la production vers le site de dev (R405, inchangé) ;
3. galerie, de la production vers le site de dev.

`activer.sh --synchro-galerie [--a-blanc]` refait seulement les gestes 1 et 3. Ces gestes ont lieu aussi après un correctif urgent ; un site qui n'a pas encore les tables est « sans objet ». Le compte rendu va
au journal du serveur. Les copies horaires laissent désormais de côté `sauvegardes-synchro/`, qui ajoutait trois bases du site de dev à chacune.

**Une seule fonction de fusion**, appelée dans les deux sens : par `id`, le tag au `modifiee_le` le plus récent l'emporte avec ses liens, et la décision d'un Créateur au `moderee_le` le plus récent. À date égale,
le départage ne dépend pas du sens. Une suppression est une modification comme une autre, grâce à la trace. Après les trois gestes, les deux galeries sont identiques, hors des fiches nées sur le site de
dev, qui n'en sortent pas (essayé hors du dépôt sur 4 000 paires de bases tirées au hasard, copie des fiches comprise).
- Une ligne de fiche n'est copiée que si la fiche existe à l'arrivée ; une image du site, une illustration ou une image du code, toujours.
- Une suppression totale arrivée d'un site s'applique sur l'autre par l'image : chaque prétiré et chaque fiche de joueur qui la porte la perd (§ 10) ; une fiche sans joueur la garde, hors de la galerie ; le bestiaire,
  qui est du contenu, passe par le paquet de mise à jour.
- Un compte se retrouve par son identifiant Discord ; absent à l'arrivée, `mise_en_ligne_par` reste vide. Aucun compte n'est créé en production, et un compte connu n'est jamais remplacé par rien.

## 8. Mise en ligne des images reçues

243 images. 13 sont déjà sur le site comme portraits de prétirés : elles ne sont pas ajoutées, leur portrait reçoit le tag « Artiste : Aela ». Les 230 autres deviennent des illustrations. Le manifeste
(artiste, liens, titre) et les originaux sont dans une page privée du propriétaire ; rien n'entre dans le dépôt (R296). L'envoi se fait une fois, après l'arrivée de la version sur le site de dev, et peut se
relancer sans doublon : l'empreinte des octets envoyés sert de clé, donc les fichiers réduits se gardent et se renvoient tels quels. Les images arrivent en production au geste 1 de la mise à jour suivante.
Une seule montre de la nudité, celle que la maquette voilait : elle part floutée (section 2, point 8), et le manifeste reçoit cette marque.

Par la clé de dépôt (§ 10), qui pose aussi les 13 tags : une image du site sans tag écrit reçoit son auteur sans être ajoutée en double. Les 17 prétirés existent en production avec les mêmes images (constaté le
2026-12-23) : leurs tags y arrivent au même geste.

## 9. Contrôles

Tests, un par logique : textes exacts du tag ; adresses valides et numéro de la ligne fautive ; droits (Créateur, déposant, autre joueur, visiteur, clé) ; visibilité d'une fiche privée ; tag calculé ; copie d'un
prétiré ; image qu'un prétiré perd (l'artiste reste crédité) ; prétirés d'identifiants différents sur les deux sites ; image remplacée ; suppression simple, annulée et totale ; fusion dans les deux sens (plus récent, trace, compte absent, fiche absente, relance sans effet) ; copie des fiches qui laisse la galerie
intacte ; survie des tables à la bascule ; extrait vide ; tirage de l'accueil. Essai final dans un navigateur, sur ordinateur et téléphone, contre la maquette.

## 10. Tranché sur la délégation du propriétaire

« Je te laisse agir en autonomie jusqu'à complétion. » (2026-12-23). Chaque point lui a été annoncé ou le sera dans le compte rendu ; il peut revenir sur chacun.

| Question | Réponse | Pourquoi |
| --- | --- | --- |
| La clé de dépôt ajoute-t-elle des images ? | Oui, sur le site de dev : ajouter une illustration, dire l'auteur d'une image du site sans tag écrit. Ni changer un tag, ni retirer, ni supprimer. Une clé n'a pas de compte : ses images ne disent pas « Mise en ligne par » | Sa réponse à la question posée : « Ajoute les images » (2026-12-23). Étend R400 |
| Une suppression totale retire-t-elle l'image des fiches de joueur ? | Oui, seule exception à R351 (« Les fiches de personnages ne doivent pas pouvoir être modifiées par une autre personne que le joueur qui l'a crée. », 2026-12-06). Jamais d'une fiche sans joueur (R313) | Sa demande : « supprimer totalement l'image du site » ; la maquette validée le montrait ; R351 lui a été rappelée |
| Le doigt fait-il passer d'une image à l'autre ? | Non : flèches et clavier | 2026-10-22 : « Laisse tomber. Trop de cas spécifiques compliquées. Supprime juste le swipe. » |
| Quelle adresse derrière « Compte Discord de Bravexier » ? | Celle de son compte, calculée par le service depuis les comptes du site (le seul Créateur que le site affiche « Lodjay », son pseudo Discord selon R317, ou « Bravexier ») ; à défaut, le texte seul. Rien dans le dépôt | Il l'a demandée : « [Lien vers mon compte discord sur le site] » |
| La galerie revient-elle sur l'accueil avec le cercle des écus ? | Les deux : le cercle garde sa place, la galerie a sa partie dessous | R390 (2, 2026-12-14) : « Le cercle le remplace (Recommandé) » ; la demande de la section 11 y ramène la galerie |
| Qui voit les monstres dans la galerie, et que montre l'accueil ? | Toute personne qui lit le site voit les monstres dans la galerie ; l'accueil n'en montre pas, et peut montrer une image d'IA | « Les images qui sont uploadées sur le bestiaire arrivent toujours dans la gallerie. » ; R319 (2026-11-27) réserve le menu Bestiaire aux MJ |

## 11. L'accueil : une image au hasard, avec son tag

Demande reçue après la maquette, telle que la session principale la rapporte (2026-12-23) : « Derniere consigne : Un widjet de Gallerie doit être visible sur la page d'acceuil affichant une des image alétoire
avec son tag et qui défile doucement automatiquement ». À consigner à la suite des autres. Le cercle des quinze écus garde sa place (R390 (2)) : la galerie a sa propre partie, entre lui et « Par où commencer ? ».

- **Ce que l'on voit** : une partie « Galerie » ; à gauche une image entière, à droite son titre, son tag complet, « Voir la galerie » et trois boutons (précédente, pause, suivante) ; l'une sous l'autre sur
  téléphone. Une image reste 7 secondes, puis glisse en 1,5 seconde. Cliquer l'image ouvre la galerie sur elle.
- **Ce qui est tiré** : au plus 12 images, au hasard à chaque visite, parmi ce qu'un visiteur sans compte peut voir ; la même réponse pour tous. Jamais une image floutée ou retirée, le logo ni un écu ; pour l'instant, pas de monstre, mais une image d'IA peut sortir (§ 10).
- **Ce qui l'arrête** : le bouton pause, la souris ou le clavier dans le cadre, l'onglet caché, la partie hors de l'écran. « Réduire les animations » : aucun défilement automatique.
- **Sans image, sans service, sans script ou en version portable** : la partie n'existe pas. Une image qui ne se charge pas est sautée.

## 12. De la galerie au bestiaire (R457)

Demande du 2026-12-23 : « Il faudrai aussi pouvoir proposer de rajouter une image au bestiaire (côté dev du coup seulement), l'ajout depuis la gallerie. Profite en pour, d'après le nom de l'image, le lier déjà
avec l'image qui va bien pour les fiches de monstres conserne ».

| Approche | Ce qu'elle donne | Ce qu'elle coûte |
| --- | --- | --- |
| **Copier l'image dans le bestiaire, une seule carte dans la galerie (retenue)** | Le bestiaire garde ses portraits où ils sont (contenu, journal, annulation, mise à jour) ; la galerie reconnaît les mêmes octets | Chaque carte de monstre porte sa copie (environ 170 Ko) |
| Un lien du monstre vers la ligne de la galerie | Pas de copie | Du contenu qui dépend d'une table vivante : la production la reçoit autrement, une image supprimée laisserait un lien mort |
| Copier sans rapprocher | Rien à changer dans la liste | L'image paraît deux fois, avec deux tags à tenir |

- **Le geste** : dans l'image en grand, « Ajouter au bestiaire » ouvre la liste des espèces ; celle que dit le titre de l'image est déjà choisie. Ses cartes sans portrait sont cochées, un portrait déjà là ne se
  remplace que si on le coche. Puis la boîte de recadrage habituelle, et un seul lot au journal d'édition.
- **Une image, une carte, un tag** : une illustration que des monstres portent garde sa carte ; « Monstres » les nomme, le filtre « Bestiaire » et la recherche la trouvent, et son tag est celui que montre le bestiaire.
- **La supprimer** suit R449 : la retirer de la galerie la laisse sur ses monstres (migration 0195 : une illustration ne pouvait pas être retirée) ; totalement, elle quitte aussi le bestiaire, au site de dev seulement.
  Là où un monstre la porte encore (l'autre site, un lot annulé), son auteur reste dit.
- **Déposer une image que le bestiaire a déjà** n'en fait pas une illustration : elle a sa carte, son auteur, et peut-être son flou ou son retrait. La réponse dit qu'elle y est déjà.
- **Tranché ici** : ni prétiré, ni fiche, ni logo, ni écu, ni image retirée ou floutée (le bestiaire la montrerait en clair) ; une illustration reliée à un monstre quitte le tirage de l'accueil (§ 11) ; la clé de
  dépôt n'a pas ce droit (R456), elle passe par un lot de changements.
- **Pas fait** : choisir une image de la galerie depuis le mode modification du bestiaire.
