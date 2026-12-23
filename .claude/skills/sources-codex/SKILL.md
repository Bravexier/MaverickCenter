---
name: sources-codex
description: "Codex : export Markdown du Google Doc « CODEX Maverick » (dossier --raw ou MAVERICK_SOURCES_RAW), découpage en 116 pages lore/ par tools/docs/codex.py, registre de corrections (R21), --verifier, pages modifiables sur le site de dev. À charger avant de lire, modifier ou relire le Codex, son script ou son test."
paths: ["tools/docs/codex.py","tools/docs/codex-corrections.json","client/test/codex.test.mjs","docs/codex.md","client/test/eaunoire.test.mjs"]
user-invocable: false
---
# Codex (Google Doc « CODEX Maverick »)

## Fichiers
- `<dossier des exports>/1tH-T9k-a3sADBtKWHxcuMcN94_VA8-Zo2BTzee9O7Tg.md` : l'export Markdown de la copie du propriétaire (2026-10-11), tel quel ; ses images à part dans le dossier
  du même nom.
- Dossier des exports : `sources/raw/` n'est plus dans le dépôt (`docs/sources.md`, « Après le lot 12 : où lire les exports ») : `--raw <dossier>` ou `MAVERICK_SOURCES_RAW`, sinon `codex.py` s'arrête (même règle que `tools/sources/dossier-des-exports.mjs#dossierDesExportsDonne`). Un export ancien se restaure par `git archive 938c65b308e198bba9b6133610d192f57e48b26a sources/raw` ou par l'archive du serveur, dans `var/sources-raw/`. R83 : les originaux Google font foi, une archive n'est qu'un instantané daté.
- `tools/docs/codex.py` : le découpage en pages `lore/` (famille `docs`) et son vérificateur `--verifier`.
- `tools/docs/codex-corrections.json` : les corrections appliquées avant le découpage.
- `client/test/codex.test.mjs` : vérificateur, pages dans la base, R21, registre.

## À lire
- `docs/codex.md` : ce qui est importé, les parties du document, règles du découpage, « Modifier le Codex (site de dev) », corrections, questions au
  propriétaire.
- Chronologie tirée du texte des pages du Codex : skill `zone-chronologie`. Mots-clés (vocabulaire, jamais créé par un import) : skill `zone-mots-cles`.
  Éditeur des pages : skill `zone-edition` (et skill `zone-guide` pour l'éditeur de texte partagé).

## Ce que produit le script
- 116 pages `lore/` : une par divinité, temple ou guilde, nation ou région, objet légendaire, plus les sommaires et `lore/codex` (sommaire de tout le document).
- Menu Codex › Mythologie et › Factions mènent aux sommaires (skill `zone-menu`).

## Invariants
- Le texte est copié, jamais réécrit (coquilles, majuscules, formulations du document ; seule la forme Markdown change). Seules exceptions : les corrections
  du registre `codex-corrections.json`, limitées à ce qu'impose une décision ou une correction déjà faite dans toute la base (décision R21 « Eaunoire » ;
  « ect » → « etc. » comme 0005, « purée de poix » → « purée de pois » comme 0006). Chaque entrée a son nombre d'occurrences attendu.
- Exception R266 : « Super Gemme », « Mort Fertile » et « Dieu de la Terre » sont corrigés dans le Codex, limités à ces trois graphies (skill `base-orthographe`). La migration 0121 a réécrit les pages en base ; leurs entrées du registre portent `migration`, et `--verifier` les applique aussi à l'état d'import des pages que le site avait modifiées avant elle (`graphies_de_migration`). `codex.test.mjs` met à part ces pages dans ses lectures de `baseDImport()`.
- L'export reste tel quel ; les corrections se font dans le script, avant le découpage.
- `--verifier` relit l'export ligne par ligne, par un code qui ne partage pas le découpage. Il (comme l'écriture) lit l'historique et le vocabulaire dans la base : `--base <fichier.db>`, par défaut l'extrait du jour `var/extrait/maverick-dev.db` (`npm run db:extrait`) ; `codex.test.mjs` passe `--base` (`cheminBase`).
- Le site de dev est la source de ce qu'il modifie. Les pages du Codex se modifient sur le site de dev comme celles du guide (titre, texte). Le texte est modifiable pour un type de page `guide` ou `lore` (R369, `lib/edition-modele.mjs#texteDePageModifiable`), non plus selon `page.source_ref` ni la première source ; `lore/relations-entre-les-races` se modifie ainsi, comme une page du Codex. Une page modifiée est contrôlée par `--verifier` dans son état d'import (`historique_modification`,
  `pages_du_site`), et `codex.py` la garde telle quelle à l'écriture.
- Un import ne crée jamais de mot-clé : le script n'écrit que les mots-clés du vocabulaire (`--vocabulaire`, `vocabulaire()` → `Vocabulaire`), chaque page ne porte que « codex », posé par l'id entier de `maverick.py#MOTS_CLES_PROTEGES` (`MOT_CLE_DU_CODEX`, libellé courant par `Vocabulaire.protege`, jamais retrouvé par son écriture) ; le mot-clé à adresse d'une page n'est jamais posé en étiquette (`Vocabulaire.etiquette`).
- Un renvoi (sommaires, « Voir aussi ») est la balise du mot-clé dont l'adresse mène à la page (`/lore/<slug>/`, sans ancre) : s'il n'y en a pas exactement un, le renvoi est écrit en texte simple et signalé (`Codex.lien`). `{{clé}}` quand le texte est le libellé d'import du mot-clé, `{{clé|texte}}` sinon (`mot_cle.cle`) ; un renommage sur le site réécrit les balises qui citent la clé (R232 (3)) ; jamais un `[[…]]` (`db:check`). Détail : `docs/codex.md`.
- `--verifier` refait le découpage avec le vocabulaire de l'état d'import (`codex.py` `Vocabulaire.defaire_le_site` : l'historique du site rejoué à l'envers, depuis la 0136 traces de l'élément comprises : page, sort, repère), pas celui d'aujourd'hui : un mot-clé que le site crée, supprime (R196) ou dont il change l'adresse ne change pas les renvois écrits à l'import. L'écriture garde le vocabulaire courant.
- Depuis la 0136, le vocabulaire lit la base (`codex.py#tables_du_vocabulaire` ; ou `page.sql`, `sort.sql`, `repere.sql` voisins d'un export SQL de `mot_cle`) et remet `mot_cle` à sa forme d'avant (`id`, `cle`, `libelle`, `url` : `codex.py#mot_cle_a_l_ancienne`, nom par `maverick.py#_libelles`).
- `--verifier` lit un état d'import d'avant la 0098 en convertissant ses `[[…]]` comme le script les écrit (`liens_en_balises`).
- Le script n'écrit que dans `lore/`, refuse d'écraser une page qui ne vient pas du document et signale, sans les supprimer, les pages qu'il ne produit plus.

## Nouvel export
1. Remplacer l'export dans le dossier des exports (`var/sources-raw/`).
2. `python3 -I tools/docs/codex.py --raw <dossier>`, puis `python3 -I tools/docs/codex.py --raw <dossier> --verifier` (sur l'extrait du jour).
3. Les pages changées se proposent en lot de changements sur le site de dev (skill `modifier-une-page-wiki` ; `db:sync-pages` n'existe plus : le lot s'écrit par `scripts/lot-de-source.mjs`), jamais un commit de contenu.
4. La chronologie, qui cite le texte des pages : `node tools/chronologie/chronologie.mjs --verifier` (détail : `docs/codex.md`, « Règles du découpage »).

## Choix du propriétaire
- Décision R21 : « Eaunoire », en un seul mot ; la page s'appelle « Eaunoire », alias « Eaunoir ».
- La relecture orthographique du Codex (R10) reste à faire, par un lot de changements sur le site de dev (skill `base-orthographe`).

## Tests
- `client/test/codex.test.mjs`. Il lit l'export par `dossierDesExports()` (l'archive restaurée au jour J) ; ses tests d'extraction restent des tests ordinaires, que la PR du jour J ne retire que si le propriétaire retient la reco (e). Son vocabulaire d'essai a des ids entiers et une `cle` ; l'id de « codex » vient de `IDS_DES_MOTS_CLES_PROTEGES`, un autre mot-clé de la base se trouve par la référence de la 0113 (`idDuMotCleNomme`). Un renommage se simule avec la réécriture des pages qui le citent, notée au journal (R232 (3)). Un test qui simule une édition de page part de son état d'import (titre, texte, alias), pas du `.md` courant (le site peut modifier les 116 pages) ; les liens se résolvent comme le site (`lib/wikilinks-resolution.mjs`, slug compris), sur la base d'import (`test/aide-base-d-import.mjs`).
- `client/test/eaunoire.test.mjs` : R21 dans la base (migration `0012-eaunoire`, nom corrigé partout, identifiant inchangé, le sort « Eau noire » garde le sien).
- L'aller-retour de l'éditeur sur les pages du Codex : `client/test/markdown-edition.test.mjs` (skill `zone-edition-texte`).
