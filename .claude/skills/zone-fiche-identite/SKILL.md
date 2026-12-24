---
name: zone-fiche-identite
description: "Onglet Identité de /fiche/ : plusieurs dieux choisis (R475) et biographie mise en forme avec images (R476), page et service (format, dépôt, jauge d'une page). À charger avant de lire, modifier ou relire ces modules ou leurs tests."
paths: ["client/src/lib/dieux-seuls.mjs", "client/src/lib/biographie.mjs", "client/src/lib/biographie-arbre.mjs", "client/src/scripts/fiche-biographie.mjs", "client/serveur/fiches-biographie.mjs", "client/test/dieux-seuls.test.mjs", "client/test/biographie.test.mjs", "client/test/biographie-arbre.test.mjs", "client/test/serveur-fiches-biographie.test.mjs", "client/test/db-0196-fiche-dieux-et-biographie.test.mjs"]
user-invocable: false
---
# Fiche : dieux choisis et biographie

Page et moteur : skill `zone-fiche`. Tables : skill `zone-fiches-base`. Images dans la galerie : skill `zone-galerie`.

## À lire
`docs/character-generator.md`, « La page `/fiche/` », onglet « Identité » ; `docs/serveur.md`, « Une fiche en JSON » et « Biographie ».

## Dieux choisis (R475)
- Une liste native par dieu dans `#dieux-choisis`, sans `data-champ` (`scripts/fiche.mjs#construireDieuxChoisis`). « + » ajoute, « ✕ » retire ; ni doublon ni maximum, ordre conservé ; aucun calcul n'en dépend, le dieu inné ne change pas.
- « Pas de Dieu choisi », « Agnostique », « Athée » et « Ni Dieu Ni Maître » restent seuls, sans « + » : la liste, par identifiants, est dans `lib/dieux-seuls.mjs` seul, lu par la page, le service (`400` sur un mélange) et l'import du tableur.
- Une liste native parcourue au clavier choisit chaque option au passage : tant que le focus reste sur la ligne, chaque valeur repart de la liste d'avant le choix, sinon passer par une réponse seule effacerait les autres dieux.

## Biographie (R476)
- En bas de l'onglet (`#etape-biographie`) : `scripts/fiche-biographie.mjs`. `lib/biographie.mjs` est le seul format (Markdown restreint, limites), pour la page et le service ; `lib/biographie-arbre.mjs` lit la zone de saisie et le collage. `biographie-arbre` n'est importé que par `fiche-biographie`, lui-même importé seulement par `scripts/fiche.mjs` (skill `site-version-portable`).
- Aucun texte de fiche ne passe par `innerHTML` ; le collage est lu dans un document inerte ; rien n'entre par glisser-déposer.
- La page n'envoie `biographie` que si elle a changé. La saisie n'est jamais écrasée par une réponse (refus, frappe pendant l'envoi, rechargement après `409`).
- Une image demande « artiste ou IA » (R446) et se dépose à l'enregistrement, avant le texte (fiche neuve : la fiche, les images, la biographie). Une image déjà enregistrée n'est jamais redéposée : elle reviendrait après sa suppression dans la galerie.
- Service (`serveur/fiches-biographie.mjs`, `fiches.mjs#deposerImageDeBiographie`) : le dépôt exige un tag sur une image neuve pour la fiche et ne réécrit jamais un tag écrit (R446).
- La jauge « Page remplie » mesure un gabarit caché à polices et dimensions fixes (A4, marges de 2 cm, 11 pt) : même valeur sur tout écran. Une page tient environ 3 900 à 4 500 caractères : la jauge arrête bien avant les 6 000 de la base. Au-delà de 100 %, la biographie n'est pas envoyée, le reste de la fiche s'enregistre.
- La fiche floute jusqu'au clic les images de biographie que la galerie floute (R452), pas le portrait.
- Hors du classeur : un import en mise à jour ne l'efface pas.

## Tests
Ceux de `paths` ; `serveur-galerie-biographie` (skill `zone-galerie`) ; `test/navigateur/fiche.test.mjs`.
