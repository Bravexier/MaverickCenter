---
name: zone-mise-a-jour-paquet
description: "Mise à jour par paquet : serveur/paquet.mjs, paquets-de-la-production.mjs, activation.mjs, scripts mise-a-jour-{github,paquet}.mjs, workflows mise-a-jour.yml et livraison.yml, interrupteur tools/flux-git/bascule-2*, refus et identité du paquet, paquets gardés. À charger avant de lire, modifier ou relire ces fichiers ou leurs tests. La page : `zone-mise-a-jour`."
paths: ["client/serveur/paquet.mjs", "client/serveur/paquets-de-la-production.mjs", "client/serveur/activation.mjs", "client/scripts/mise-a-jour-{github,paquet}.mjs", ".github/workflows/{mise-a-jour,livraison}.yml", "tools/flux-git/bascule-2*", "client/test/serveur-paquet*.test.mjs", "client/test/mise-a-jour-{github,paquet,identite}.test.mjs", "client/test/flux-git-bascule-2.test.mjs", "client/test/serveur-activation.test.mjs", "client/test/serveur-bascule-2.test.mjs", "client/test/scripts-controler-le-contenu-ecrit-paquet.test.mjs"]
user-invocable: false
---
# Mise à jour : le paquet, le workflow, la bascule 2

La page et les notes de version : skill `zone-mise-a-jour`. Procédure et retour arrière de la bascule 2 : `docs/chantier-base-de-dev.md`, section 16.

## À lire
- `docs/serveur.md`, « Mise à jour depuis la base source » et « Bascule 2 : préparation » ; `docs/flux-git.md`, « Ce que GitHub publie avec la bascule 2 » et « Gel des fusions pendant une mise à jour ».

## Circuit actif : paquet (base source, `db/source`)
Le site de dev porte le marqueur (skill `zone-service`) : toute mise à jour ou simulation passe par un paquet. Sa base n'est jamais refaite. Le dépôt ne porte aucun contenu : le paquet n'entre dans aucun fichier, le commit de lot ne porte que `data/paquet.json`.
- « Effectuer la mise à jour » et la Simulation figent un **paquet** : `fabriquerPaquet` à partir de `fabriquerExtrait` (skill `zone-service-extrait`), servi octet pour octet à `GET /api/mise-a-jour/lots/<lot>/`, ouvert sans clé comme le lot figé. La base source n'est pas écrite.
- Refus avant l'envoi (409 `refus`, que des nombres, jamais un nom de fiche) : attestation de la production absente ou périmée. Un élément retiré que des fiches citent ne fait pas refuser (R280) : la production adapte la fiche et le note (R42 et suites), sauf une race, une classe ou une magie, dont la production garde sa base d'avant (R292).
- **Sous `db/bascule-2`, trois refus de plus** (mise à jour et simulation) : `code_pas_a_jour` (la version qui tourne n'est pas la dernière livraison de test publiée), `code_inconnu` avec sa `cause` (`jeton`, `injoignable`, `aucune_livraison`, `version_illisible`, `version_en_avance`) et `contenu` (`controlerLeContenu` sur le paquet fini : 20 problèmes nommés au plus, `total` exact). Sans le marqueur, ils n'existent pas.
- **Fiche d'identité du paquet** (toujours écrite) : `commit_du_code`, `empreinte_du_code`, `empreintes` (JSON par table) ajoutées à `paquet_meta` ; format `maverick-paquet/1` inchangé. `controlerLActivation` (garde-fou 17, pur) : `kit_sans_paquet`, `empreinte`, `structure`, `note_manquante`, `version_en_arriere`.
- **Paquets gardés** : les 10 derniers livrés sous `db/archives/paquets-livres/<X.Y>-<lot>.db` (`garderLesPaquetsLivres`, actif sans interrupteur) ; ils survivent à l'élagage `PAQUETS_GARDES`.
- **Paquets déposés pour la production** (`paquets-de-la-production.mjs`) : seulement avec `db/bascule-2`, dans le dossier `/paquets` (jamais créé par le service ; sans réglage `/dev/null` en lecture seule), copie écrite à côté puis renommée, jamais écrasée ; la production s'en méfie (le dossier est atteint par le site de dev). `GET /api/mise-a-jour/` porte `activation_production` (rapport de l'activation lu avec `O_NOFOLLOW`, 16 Kio, liste blanche) avec le marqueur seulement.
- Job `preparer` : `scripts/mise-a-jour-paquet.mjs` (`controlerLePaquet` : forme, structure, version de la note, aucune table de fiches ni du journal, contrôles du contenu ; codes 2 à 6) ne tire rien du paquet ; le job ne commite que `data/paquet.json`. `MODES_DU_PAQUET` : `mise-a-jour`, `simulation`.
- Job `livrer` : il recalcule `data/paquet.json` et l'exige octet pour octet ; ni npm ni `node_modules`. Les constantes recopiées dans `mise-a-jour-github.mjs` sont comparées par le test.
- Report (`reporterPaquet`) : idempotent, en une transaction, refusé sur une base plus ancienne que le paquet ; un paquet d'avant 0156 (`parties` en JSON) est converti à `reporterPaquet` (`serveur/paquet.mjs`), qui lit les deux formes de paquet (ancienne : en-tête du lot dans chaque ligne d'historique ; nouvelle : `historique_lot` + lignes).
- Une livraison n'a qu'une note de version réelle (index unique `note_version_livraison`, migrations 0149 et 0182). Le report saute déjà un lot déjà reporté (`deja`, `paquet.mjs`) : le refus de l'index (`UNIQUE constraint failed: note_version.livraison_id`) ne se voit que si on contourne ce contrôle.

## Interrupteurs de GitHub (`tools/flux-git/bascule-2.json`)
- Deux clés indépendantes, allumées, lues sur `origin/dev` jamais dans la PR contrôlée : `actif` (kits seuls, `data/paquet.json`, règles du contenu écrit) et `gel_des_fusions` (job `gel-des-fusions` de `ci.yml`, **check requis** : R305, `docs/flux-git.md`, « Gel des fusions pendant une mise à jour »).
- Lecture unique de `actif` : `tools/flux-git/bascule-2-interrupteur.mjs`, **sans aucun import** (le script du job `livrer`, qui tourne avec des jetons, ne dépend que de modules sans import ; test `mise-a-jour-github`).
- `data/paquet.json` (identité du lot : `lot`, `version`, `empreinte`, `structure`, `commit_du_code`, `fabrique_le`, jamais de contenu) est écrit par `preparer` quand `actif` ; `livrer` le recalcule et l'exige octet pour octet. Règles du contenu écrit (`controle-du-contenu-ecrit`) : `paquet-a-la-main` (ne change que dans un commit du workflow) et `correctif-urgent` (refuse `data/paquet.json` dans un `hotfix/*`). Sans `actif` (retour arrière), elles n'existent pas.
- `livraison-installateur.yml` (appelé par `livraison.yml`) : `bascule-2.mjs decider` ; sans `actif`, tout est comme avant, test comme production.

## Workflow (`.github/workflows/mise-a-jour.yml`)
- `scripts/mise-a-jour-github.mjs#CHECKS_REQUIS` = les checks requis de `.github/rulesets/` : `client`, `regles-de-branches`, `controle-des-migrations`, `controle-du-contenu-ecrit` (R282), `gel-des-fusions` (R305 ; vert d'office pour les fusions du workflow). Un check requis de plus entre aux trois endroits.
- `[V: X+1]` n'est jamais repris d'un texte (`neutraliserMarqueur`) ; posé seulement dans le titre de la PR de livraison d'un lot `majeure` (`titreLivraison`, `versionDeLivraison(…, { majeure })`) ; la livraison s'arrête si la PR et le lot ne s'accordent pas (`desaccordMajeure`).
- Trois jobs : `preparer` (15 min : paquet recontrôlé, `CONTROLES_DE_LA_BASE` seulement, commit local dans l'artefact), `controles` (30 min, matrice `PARTIES` : chaque partie relance `CONTROLES_DE_LA_BASE` puis un des 8 lots de `npm test` ou le site construit, `controlesDeLaPartie`), `livrer` (120 min, attend toutes les parties). `npm test` ne tourne plus dans `preparer`. Changer le nombre de lots : la matrice de `PARTIES` et `ci.yml`. Seul le lot du lancement actuel est servi (`lireLot`, sinon `410`) ; un suivi en retard n'écrase jamais un état plus récent. « terminé » se pose au succès du run.

## Tests
- `serveur-paquet`, `serveur-paquets-livres`, `serveur-paquets-de-la-production`, `serveur-bascule-2`, `serveur-activation`, `mise-a-jour-paquet`, `mise-a-jour-identite`, `mise-a-jour-github`, `flux-git-bascule-2` (cas éteint), `scripts-controler-le-contenu-ecrit-paquet`.
