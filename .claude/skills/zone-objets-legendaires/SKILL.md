---
name: zone-objets-legendaires
description: "Objets légendaires (R523) : liste /objets-legendaires/, fiche d'un objet sur sa page du Codex, écus, Mode Super, lore, dessin de la galerie, tables objet_legendaire*. À charger avant de lire, modifier ou relire ces pages, leurs modules, styles ou tests."
paths: ["client/src/lib/objets-legendaires*.{mjs,ts}", "client/src/components/objets/**", "client/src/pages/objets-legendaires/**", "client/src/scripts/objets-*.mjs", "client/src/styles/objets/**", "client/test/objets-legendaires*.test.mjs", "client/test/serveur-edition-objets-legendaires.test.mjs", "client/test/db-020{3,4,5}-*.test.mjs", "data/migrations/020{3,4,5}-*.sql"]
user-invocable: false
---
# Objets légendaires (R523)

## À lire
`docs/superpowers/specs/2026-12-31-objets-legendaires-design.md` (données, fiche, liste, écus, lore).

## Données
- Tables `objet_legendaire`, `objet_legendaire_magie`, `objet_legendaire_bloc` (0203 ; `illustration` : 0204 ; `objet_legendaire_bloc.famille_id` et `arme_id` : 0205, R524). Le nom et le lore sont ceux de la page du Codex (`page.titre`, `corps_md`) : rien n'est recopié. La page qui a une ligne prend le gabarit des objets (`pages/[type]/[slug].astro`).
- Ne se modifient pas sur le site, seulement par lot de changements : `figure`, `categorie`, `mode_super`, `illustration` et les magies. Le reste : skill `zone-edition`.
- `illustration` désigne l'image par son identifiant (`illustration:<16 hex>`), jamais par son titre, que deux images peuvent partager.
- Les rangs ordonnent magies et blocs sans être continus ; le bloc de rang 1 est l'objet lui-même. Le rang d'un bloc ne change plus : des fiches le citent (skill `zone-fiche-armes-legendaires`).
- `famille_id` seul donne le dé et se change sur le site par le tag ; `arme_id` (arme du catalogue de ce nom) se pose par un lot et n'est pas lu s'il est d'une autre famille.

## Invariants
- Un seul module découpe les textes (`lib/objets-legendaires.mjs`), un seul les rend (`lib/objets-legendaires-rendu.mjs`), pour la page construite et le mode modification.
- Arme légendaire (R524 : le tag de la famille et de son dé) : un seul rendu, `htmlDuTagDeFamille`, pour la page (`components/objets/TagDeFamille.astro`) et le mode modification (`ctx.famillesDuTag`, liste du service). Arme à arme d'origine sans famille : « Selon l'arme d'origine », sans lien ; dans l'encart du choix, la famille de l'arme choisie et le dé avec son bonus (« D10+10 »), les deux.
- Une puce dont le titre nomme une magie porte son écu (`icone icone--magie icone--magie-<id> couleur-magie-<id>`).
- Teintes de la fiche : un objet à `figure` a celles de sa figure, même avec des magies ; sinon celles de ses deux premières magies.
- Recherche et filtres de la liste restent dans l'adresse (`?q=`, `?filtre=`) : rien en mémoire du navigateur.
- Filtres « Lore à écrire », « Mode Super manquant » et boutons du lore : Créateur seul.
- Au téléphone, `/objets-legendaires/` montre la liste seule, la page d'un objet la fiche seule.
- Les règles du Mode Super viennent de la page `guide/liste-des-effets-mode-super` (protégée, `lib/pages-protegees.mjs`), sans sa partie « Objets », et le bonus de dégâts de `regle_constante` : jamais recopiés dans le code.
- Le dessin : la galerie n'est lue qu'au navigateur (elle est propre à chaque site), et la figure reste cachée sans image montrable (skill `zone-galerie`). Imports de ses modules : skill `site-version-portable`.
- Menu : skill `zone-menu`.

## Tests
`objets-legendaires`, `objets-legendaires-rendu`, `objets-legendaires-html`, `objets-legendaires-illustration`, `serveur-edition-objets-legendaires`, `db-0203-objets-legendaires`, `db-0204-illustration-des-objets`, `db-0205-armes-legendaires-famille`.
