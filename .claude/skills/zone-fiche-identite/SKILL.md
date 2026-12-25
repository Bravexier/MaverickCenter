---
name: zone-fiche-identite
description: "Onglet Identité de /fiche/ : plusieurs dieux choisis (R478) et biographie mise en forme avec images (R479), page et service (format, dépôt, jauge d'une page). À charger avant de lire, modifier ou relire ces modules ou leurs tests."
paths: ["client/src/lib/dieux-seuls.mjs", "client/src/lib/biographie.mjs", "client/src/lib/biographie-arbre.mjs", "client/src/scripts/fiche-biographie.mjs", "client/serveur/fiches-biographie.mjs", "client/test/dieux-seuls.test.mjs", "client/test/biographie.test.mjs", "client/test/biographie-arbre.test.mjs", "client/test/serveur-fiches-biographie.test.mjs", "client/test/db-0196-fiche-dieux-et-biographie.test.mjs"]
user-invocable: false
---
# Fiche : dieux choisis et biographie

Page et moteur : skill `zone-fiche`. Tables : skill `zone-fiches-base`. Images dans la galerie : skill `zone-galerie`.

## À lire
`docs/character-generator.md`, « La page `/fiche/` », onglet « Identité » ; `docs/serveur.md`, « Une fiche en JSON » et « Biographie ».

## Dieux choisis (R478)
- Une liste native par dieu dans `#dieux-choisis`, sans `data-champ` (`scripts/fiche.mjs#construireDieuxChoisis`). « + » ajoute, « ✕ » retire ; ni doublon ni maximum, ordre conservé ; aucun calcul n'en dépend, le dieu inné ne change pas.
- « Pas de Dieu choisi », « Agnostique », « Athée » et « Ni Dieu Ni Maître » restent seuls, sans « + » : la liste, par identifiants, est dans `lib/dieux-seuls.mjs` seul, lu par la page, le service (`400` sur un mélange) et l'import du tableur.
- Une liste native parcourue au clavier choisit chaque option au passage : tant que le focus reste sur la ligne, chaque valeur repart de la liste d'avant le choix, sinon passer par une réponse seule effacerait les autres dieux.

## Biographie (R479)
- En bas de l'onglet (`#etape-biographie`) : `scripts/fiche-biographie.mjs`. `lib/biographie.mjs` est le seul format (Markdown restreint, limites), pour la page et le service ; `lib/biographie-arbre.mjs` lit la zone de saisie et le collage. `biographie-arbre` n'est importé que par `fiche-biographie`, lui-même importé seulement par `scripts/fiche.mjs` (skill `site-version-portable`).
- Aucun texte de fiche ne passe par `innerHTML` ; le collage est lu dans un document inerte ; rien n'entre par glisser-déposer.
- La page n'envoie `biographie` que si elle a changé. La saisie n'est jamais écrasée par une réponse (refus, frappe pendant l'envoi, rechargement après `409`).
- Une image demande « artiste ou IA » (R446) et se dépose à l'enregistrement, avant le texte (fiche neuve : la fiche, les images, la biographie). Une image en base n'est jamais redéposée.
- Une image revenue dans la saisie (Ctrl+Z, « Recharger la fiche ») se redépose avec `remise` si la page l'a encore : `410` si la galerie l'a supprimée, elle ne revient jamais d'elle-même (R449) ; la choisir de nouveau, si. Sur un `410`, ou si la page ne l'a plus, elle est retirée avec un avis dans `#bio-avis` : jamais de perte silencieuse.
- Service (`serveur/fiches-biographie.mjs`, `fiches.mjs#deposerImageDeBiographie`) : le dépôt exige un tag sur une image neuve pour la fiche et ne réécrit jamais un tag écrit (R446).
- La jauge « Page remplie » mesure un gabarit caché à polices et dimensions fixes (A4, marges de 2 cm, 11 pt) : même valeur sur tout écran. Une page tient environ 3 900 à 4 500 caractères : la jauge arrête bien avant les 6 000 de la base. Au-delà de 100 %, la biographie n'est pas envoyée, le reste de la fiche s'enregistre.
- La fiche floute jusqu'au clic les images de biographie que la galerie floute (R452). Elle le demande à `GET /api/personnages/<id>/biographie/` (`{ floutees }`, droits de lecture de la fiche), jamais à la liste de la galerie, qui tait les images retirées ; sans réponse, elles restent voilées.
- Le portrait aussi, onglet Identité et bandeau (R482). Le service le dit par `portrait_floute`, à côté de `portrait_tag` dans la réponse de la fiche (GET, PUT, POST, corps du `409`), jamais dans `personnage` : l'image ne paraît jamais nette avant la réponse. Un clic ou le clavier le montrent jusqu'au chargement d'une autre fiche (un enregistrement ne le refloute pas) ; une image choisie ou importée sur la page n'est pas floutée. État tenu par image (`scripts/fiche.mjs#voilerLePortrait`). Les listes le voilent aussi (R484, skill `zone-personnages-liste`).
- Hors du classeur : un import en mise à jour ne l'efface pas.

## Tests
Ceux de `paths` ; `serveur-galerie-biographie` (skill `zone-galerie`) ; `test/navigateur/fiche.test.mjs`.
