---
name: zone-galerie
description: "Galerie des images (/galeries/, /api/galerie/, tables galerie_*) : tag artiste ou IA, cartes, droits, suppression, portraits des fiches et du bestiaire, copie entre les deux sites. À charger avant de lire, modifier ou relire la page, le service, la copie ou leurs tests."
paths: ["client/serveur/galerie*.mjs", "client/src/lib/{galerie,galerie-mur,galerie-envoi,fiche-tag}.mjs", "client/src/scripts/{galeries,tag-image}.mjs", "client/src/styles/galerie/**", "client/src/pages/galeries.astro", "client/scripts/synchro-galerie*.mjs", "client/test/{galerie,galerie-mur,galerie-envoi,galeries-script,tag-image,fiche-tag,bestiaire-edition-tag,serveur-galerie,serveur-galerie-bestiaire,serveur-galerie-depots,synchro-galerie}.test.mjs", "client/test/aide-galerie.mjs", "client/test/serveur-galerie-biographie.test.mjs"]
user-invocable: false
---
# Galerie des images (R445 à R457)

## Fichiers
- Service : `serveur/galerie.mjs` (liste, tirage, octets, écritures), `serveur/galerie-tags.mjs` (lignes et tags, sans ouvrir de transaction, sans cycle : fiches, édition et copie l'importent).
- Pur : `lib/galerie.mjs` (sans import : page, formulaires et service), `lib/galerie-mur.mjs`, `lib/galerie-envoi.mjs`, `lib/fiche-tag.mjs` (importé par `scripts/fiche.mjs` seul).
- Page : `pages/galeries.astro`, `scripts/galeries.mjs`, `scripts/tag-image.mjs` (badge et formulaire, communs à la fiche, au bestiaire et à l'accueil), `styles/galerie/`. Partie de l'accueil : skill `zone-accueil`.
- Copie : `scripts/synchro-galerie-lib.mjs`, `synchro-galerie.mjs` ; lancement : skill `zone-hebergement-activation`.

## À lire
`docs/serveur.md` (« L'API », « Copie de la galerie entre les deux sites ») ; `docs/content-guide.md`, « La galerie et l'accueil ».

## Cartes et tags
- Identifiant = l'image, le même sur les deux sites : `portrait:<E>` (portée ou retenue par un prétiré ou le bestiaire : « image du site »), `fiche:<fiche>:<E>` (autre fiche), `illustration:<E>`, `site:logo` et `site:ecu-<magie>`. `<E>` : 16 hex ; un id de fiche se lit par la fin.
- Une image du site n'a qu'une carte, où qu'elle serve : la fiche d'un joueur qui la porte n'a pas de ligne à elle. Avant qu'un prétiré perde son image, `retenirLImageDuSite` crée la ligne `portrait:<E>`, sinon elle passerait pour celle d'un joueur.
- Une illustration que des monstres portent (mêmes octets) n'a que sa carte, `monstres` les nomme (R457) : pas de `portrait:<E>` de bestiaire (une fiche ou un prétiré de même image garde la sienne). `galerie-tags.mjs#placeDuBestiaire` rend la place de l'illustration, sinon `portrait:<E>` : un seul tag. Sans tag propre, l'image du bestiaire garde l'auteur de l'illustration, même supprimée (`tagDuBestiaire`).
- La `version` d'une carte compte ses monstres : d'eux dépend ce que fait « Supprimer ».
- `imagesDuBestiaire` reste en mémoire tant que le journal d'édition ne bouge pas : un test qui écrit `monstre` en SQL après une première lecture ne le voit pas.
- La liste part des images présentes puis cherche leur ligne : une ligne sans image en place dort. Sans tag écrit, le service le calcule (`tagDe`) : artiste inconnu, `fiche:` en IA inconnue, logo et écus fixés par le code. Le tag par défaut renvoyé tel quel ne s'écrit pas (il daterait un tag, qui gagnerait la copie).
- Le lien des écus vient des comptes (le seul Créateur dont le nom affiché contient « lodjay », R317, ou « bravexier » ; sinon le texte seul) : aucune adresse ni identifiant Discord dans le dépôt (R453).
- Deux dates : `modifiee_le` (tag : titre, genre, nom, propriétaire, liens) et `moderee_le` (flou, retrait, suppression). Une ligne sans tag ne porte pas de date de tag.
- `mise_en_ligne_par` et `_le` : le premier dépôt seulement. Une image supprimée redéposée revient, flou et retrait inchangés. Une image que le bestiaire porte déjà ne devient pas une illustration : `deja`, rien ne change (`409` si elle est retirée et l'appelant n'est pas Créateur).

- Une image de biographie (R447, R479) prend les places d'un portrait (`fiche:` ou `portrait:`), sans table de galerie de plus : la même image en portrait et en biographie ne fait qu'une carte et un tag, et la fiche ne compte qu'une fois. Posée sur un prétiré, elle est « du site » ; `retenirLesImagesDeBiographie` s'appelle avant qu'il la perde (purge, suppression, rangement à un compte).

## Droits (C8, vérifiés dans le service : la production n'a ni porte ni clé)
- Voir : qui lit le site pour illustration, code et image d'un prétiré ou du bestiaire ; sinon qui voit une fiche qui la porte (R451). Invisible = `404`.
- Ajouter, flouter, retirer, remettre, supprimer : session Créateur. Clé de dépôt (dev, R456) : ajoute une illustration ou dit l'auteur d'une image du site sans tag, rien d'autre.
- Ajouter au bestiaire (R457) : session Créateur, site de dev ; une illustration ou une image de provenance `bestiaire`, ni retirée ni floutée (R452 : le bestiaire ne floute rien). Un seul lot au journal d'édition, `409` si un portrait a changé depuis sa lecture ; réponse `{ image, autres, parties }`, que la page applique toute. La clé de dépôt n'a pas ce droit : lot de changements.
- Changer un tag : Créateur, `mise_en_ligne_par`, ou le joueur de la fiche pour `fiche:` (R448) ; jamais une clé. Le droit se vérifie avant de regarder si quelque chose change.
- Suppression totale (R449), Créateur : seule exception à R351, retire l'image des fiches de joueur, jamais d'une fiche détachée (R313 (2)) ; bestiaire seulement au dev, par le journal d'édition et avant les fiches.
- La suppression totale retire aussi la ligne de l'image de biographie et sa citation dans le texte (`retirerDesFiches`), y compris par la copie entre sites.
- Illustration portée par un monstre : retirer (`retiree_le`, migration 0195) la laisse sur ses monstres ; la suppression totale vide le bestiaire puis le fichier, au dev seulement (impossible en production tant qu'un monstre la porte).
- Le journal du service ne nomme ni titre, ni artiste, ni joueur.

## Portraits (R447)
- Le tag n'entre jamais dans la fiche ni dans sa `version` : `portrait_tag` à côté (l'envoyer seulement quand la boîte vient d'être validée).
- Une image du site posée sur la fiche d'un joueur ne note rien (ni ligne, ni date, ni compte) : seule une suppression est levée.
- Une image supprimée remise au bestiaire revient par la page comme par un lot de changements, jamais par une annulation (`serveur/edition.mjs#faireRevenirLesImagesRemises`).
- Choisir une image (fiche, bestiaire, classeur) ouvre la boîte : artiste ou IA obligatoire, sans valeur par défaut (R446) ; au classeur, fermée sans valider, le portrait est laissé de côté et les notes le disent. Bouton « Modifier ».

## Copie entre les sites (R450, R405 inchangée)
- Sens dev → production, puis fiches, puis production → dev. Le bestiaire n'est jamais écrit (contenu).
- Chaque groupe daté, le plus récent l'emporte en entier ; une suppression totale perd devant un premier dépôt plus récent fait de l'autre côté sans la connaître.
- Date et compte du premier dépôt voyagent ensemble ; déposant sans compte à l'arrivée : elle garde les siens. Comptes par `discord_id`, jamais créés.
- Jamais `INSERT OR REPLACE` (la cascade effacerait liens et fichier). Seule une contrainte écarte une ligne ; disque plein ou base occupée annule tout.

## Page
- Ce qui est permis vient du service (`ajouter`, `modifiable`, `floutable`, `supprimable`, `totale`, `bestiaire`), jamais du niveau de session. Tout texte par `textContent`.
- Écritures verrouillées par image ; le fond d'une boîte ne ferme que si l'appui et le clic y sont ; gouttière de défilement gardée (`galeries.css`).
- Image en grand : flèches et clavier, jamais de balayage du doigt (skill `ui-defilement`).

- La fiche d'un objet légendaire lit `GET /api/galerie/` : une image floutée ou retirée n'y est pas montrée, même au Créateur (skill `zone-objets-legendaires`).

## Tests
Ceux de `paths` ; `deploy-synchro-galerie`, `db-0194-galerie`, `db-0195-illustration-retiree` ; `test/aide-faux-dom.mjs` ne remonte pas les événements.
