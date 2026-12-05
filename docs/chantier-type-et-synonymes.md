# Chantier 4 des mots-clés, lot 2 : le type en colonne, les synonymes sur l'élément

Suite de `docs/chantier-retrait-des-colonnes.md` (§8). Conçu le 2026-11-28 par la session du chantier 4, sans décision nouvelle du propriétaire : R309 (13) « Un seul type par mot-clé » et R309 (14) « Synonymes, couleurs et icônes passent sur l'élément ; rien n'est perdu ». Choix de l'équipe en fin de document.

## Ce qui est en place (site de dev, 2026-11-28, structure 136)

- 1 764 mots-clés ; `mot_cle_categorie` en a exactement une ligne par mot-clé (1 764 lignes), sur 24 catégories (`categorie_mot_cle`).
- 54 synonymes (`mot_cle_synonyme` : `id`, `mot_cle_id`, `libelle`, `libelle_cle` UNIQUE, `ordre`) : 52 sur des mots-clés de page, 2 sur des mots-clés à repère, aucun sur un mot-clé de sort.
- L'élément d'un mot-clé : sa page, sinon son sort, sinon son repère (chantier 4, PR #480).

## Buts

1. `mot_cle.categorie_id`, obligatoire, remplace la table `mot_cle_categorie`. La clé d'un homonyme suit ce type unique, comme elle suivait sa seule catégorie : aucune clé ne change.
2. Les synonymes quittent `mot_cle_synonyme` pour la table `synonyme`, tenue par l'élément (une page, un sort ou un repère). L'unicité reste globale (R233 (4), `libelle_cle` UNIQUE) ; ids, écritures et ordres sont gardés.
3. Rien ne change pour le lecteur ni pour qui dépose, applique ou annule un lot : même Glossaire, mêmes « Aussi appelé », même saisie d'une balise par un synonyme, même recherche.
4. La simulation de mise à jour reste verte, et sous la limite du job `controles` (30 minutes par partie).

Hors périmètre : les alias d'une page (`alias`) ne deviennent pas des synonymes (choix 8 du chantier) ; les monnaies restent figées (R219 (3)).

## 1. Le modèle

- `mot_cle` : `id`, `cle`, `verrou`, `monnaie_id`, `categorie_id INTEGER NOT NULL REFERENCES categorie_mot_cle(id) ON DELETE RESTRICT`. La table est refaite (comme à la 0136 : `mot_cle__0137`, recopiée, renommée), la vue `v_mot_cle` retirée puis refaite ; `mot_cle_categorie` et son index sont retirés.
- `synonyme` : `id` (celui du synonyme, figé), `page_id TEXT REFERENCES page(id) ON DELETE CASCADE`, `sort_id TEXT REFERENCES sort(id) ON DELETE CASCADE`, `repere_id INTEGER REFERENCES repere(mot_cle_id) ON DELETE CASCADE` — exactement un des trois (CHECK) —, `libelle`, `libelle_cle` UNIQUE, `ordre`, mêmes contraintes que `mot_cle_synonyme` ; un index par élément. `mot_cle_synonyme` est retirée.
- La migration recopie : le type de chaque mot-clé depuis sa seule ligne de `mot_cle_categorie` ; chaque synonyme sur l'élément de son mot-clé. Une garde (motif de la 0122) arrête la migration si un mot-clé n'a pas exactement une catégorie, ou si un synonyme n'a pas d'élément : rien ne se perd en silence.

## 2. Lire

`lib/mots-cles-db.mjs` garde la forme de l'objet (`categories` : un tableau d'un élément ; `synonymes` : la liste dans l'ordre), et lit aussi les deux structures d'avant (note de version : la production reste à l'ancienne). Le SQL qui a besoin des catégories ou des synonymes d'un mot-clé passe par lui, ou par une vue `v_mot_cle_synonyme` (`id`, `mot_cle_id`, `libelle`, `libelle_cle`, `ordre`) qui rend à chaque synonyme son mot-clé par l'élément.

## 3. Écrire

- Le service garde ses opérations et routes : `categories_mot_cle` (poser ou retirer une catégorie) devient « changer le type » — retirer la seule catégorie sans en poser une autre dans la même opération est refusé (409, message clair) ; `synonymes_mot_cle` écrit dans `synonyme`, sur l'élément.
- Toute bascule d'élément (ancrage d'un mot-clé à repère sur une page ou un sort, page de notion qui reprend un repère, page ou sort retiré dont le mot-clé survit, annulations qui défont ces bascules, fusion) emporte les synonymes avec la définition, la couleur et l'icône, aux mêmes endroits du code (`creerLeRepere`, `repereDuSurvivant`, `reprendreLeRepere`, `repereApresLAnnulation`, `repereDeLElementQuitte`, fusion). Un synonyme ne part jamais en cascade quand son mot-clé survit.
- Un lot garde `mot_cle_categorie` et `mot_cle_synonyme` comme tables **logiques** (comme les colonnes logiques de `mot_cle`, B4-1) : les lots déjà déposés, les tests et le Glossaire restent valides ; le service les traduit vers `mot_cle.categorie_id` et `synonyme`.

## 4. Le journal

Les entrées anciennes de `mot_cle_categorie` et `mot_cle_synonyme` ne sont pas réécrites. Le rejeu et l'annulation d'une ligne les traduisent (catégorie → type du mot-clé ; synonyme → ligne de `synonyme` sur l'élément d'aujourd'hui) ; ce qui n'a plus rien à remettre le dit (« rien à remettre »), jamais un refus (R291). L'aide de tests de la base d'import (`test/aide-base-d-import.mjs`) fait de même.

## 5. Le paquet de mise à jour

`synonyme` rejoint `FILLES_DU_MOT_CLE` et `TABLES_DES_FILLES_DU_MOT_CLE` (comme `repere`, PR #476) : elle change avec son mot-clé. `mot_cle` a déjà ses traces. Aucun lot de contenu n'est nécessaire : la migration seule suffit.

## 6. Contrôles

- Migration : structure, contraintes, gardes ; aucune valeur perdue (1 764 types, 54 synonymes, mêmes ids, écritures et ordres), sur la copie du dépôt, sur une copie ancrée et sur une base fabriquée dans le test (qui tourne en CI).
- Lecture : l'objet de chaque mot-clé est le même, champ par champ, avant et après.
- Écriture : changer le type, poser, réordonner et retirer un synonyme, chaque bascule d'élément, fusion, verrou (R233 (6)).
- Journal : rejeu et annulation d'une ligne ancienne de chaque table retirée ; note de version entre une base à l'ancienne structure et une base à la nouvelle.
- Avant la PR : `test:cible`, `db:check`, `db:controler-migrations`, build sur les deux contenus ; et un contenu qui reproduit le site de dev (`var/chantier4/simulation/fabriquer.mjs`).

## Choix de l'équipe

Pris par la session, non validés ; chacun se défait sans perte.

1. **Une colonne `categorie_id` obligatoire** sur `mot_cle`, plutôt qu'une table à une ligne par mot-clé. Autre option : garder la table et un UNIQUE sur `mot_cle_id`.
2. **Une seule table `synonyme`** à trois références exclusives, plutôt qu'une table par sorte d'élément : l'unicité globale (R233 (4)) reste un simple UNIQUE. Autre option : `page_synonyme`, `sort_synonyme`, `repere_synonyme`, l'unicité tenue par le service et `db:check`.
3. **Tables logiques dans les lots** (`mot_cle_categorie`, `mot_cle_synonyme`) : le format des lots ne change pas. Autre option : de nouvelles opérations, et les lots anciens traduits.
4. **Aucun lot de contenu** : la migration seule, la table nouvelle étant fille du mot-clé pour le paquet. Autre option : un lot qui écrirait les 54 synonymes, comme celui des repères.
5. **Le seul type ne se retire pas** (409), et poser un second type remplace le premier. C'est la conséquence de la colonne obligatoire ; R309 (13) dit « un seul type », pas ce que devient un mot-clé à qui on retire le sien. Autre option : accepter un mot-clé sans type (colonne facultative).
6. **Un mot-clé ne naît plus sans type** : la création est refusée (400), y compris pour une page de notion dont la catégorie « Notion » manque, et `baliser-mot-cle.mjs` demande `categorie`. Avant, un mot-clé sans catégorie était permis. Autre option : un type par défaut, qui serait inventé.
7. **Race hybride** : le mot-clé « race hybride », que le service crée avec la première race hybride, prend le type du mot-clé « race » ; avant, il naissait sans catégorie. Autre option : demander le type à la création.
8. **Annuler ou rejouer une ligne ancienne de type ou de synonyme** écrit la structure nouvelle ; ce qui n'a plus rien à remettre est dit « rien à remettre ». Une création ancienne de mot-clé sans ligne de type passe en conflit au rejeu, plutôt que de recevoir un type inventé.

## Passage des bases en place

- **Production** : la 0137 ne s'applique pas à son ancien contenu ; une mise à jour y pose la base du paquet, déjà à la structure nouvelle (`base-vivante.mjs`, `activer.sh`).
- **Site de dev** : la migration s'applique sur place. Un mot-clé à zéro ou deux types l'arrêterait (échec sûr, l'installation n'est pas faite) : l'état se relève sur le site juste avant la fusion.
- **`data/rows`** : il doit avoir un type par mot-clé, donc venir d'une copie du site de dev postérieure au chantier 1.
