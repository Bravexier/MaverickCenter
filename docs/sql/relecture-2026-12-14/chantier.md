# Chantier de correction de la base (suite de la relecture du 2026-12-14)

Cadre commun des quinze chantiers du [rapport](../relecture-2026-12-14.md) (§3). Chaque chantier est mené par une session dédiée, que supervise la session du propriétaire. Les rapports détaillés des six lots (preuves, structures cibles, requêtes à rejouer) sont à côté : `lot-A.md` à `lot-F.md`. Ce sont des relevés datés (extrait du 2026-12-12, schéma 143) : une preuve se rejoue sur l'extrait du jour avant d'agir.

## 1. La demande du propriétaire (2026-12-14, mot pour mot)

> J'aimerai faire un audit complet sur la qualité de la base de données. Je veux que les tables soient les mieux organisées possible pour une architecture globale rest . Je ne veux pas de valeurs doublées ni de tables qui soient trop imbriquées de façon indirecte.

Puis, après le rapport :

> Je te te laisse bosser sur ce chantier en autonomie.
> Les objectifs sont :
> 1) Aucune régression.
> 2) Une stabilité de la base de données.
> 3) Une performance optimisée dans les requêtages.
>
> Pour répondre à tes questions :
> 1. B / 2. A / 3. B / 4. A / 5. B / 6. A / 7. A / 8. B / 9. - / 10. - / 11. A / 12. A / 13. A / 14. A / 15. A A / 16. - / 17. A / 18. A / 19. B / 20. B

## 2. Ses réponses aux questions (Qn du §8 du rapport = RLn du §14 de `a-valider.md`)

Les numéros R… du registre sont donnés par la session « Décisions » ; tant qu'ils manquent, on cite « réponse du 2026-12-14 à Qn ».

| Q | Réponse | Ce qu'elle dit (option du rapport) | Chantiers |
| --- | --- | --- | --- |
| Q1 | B | Quand le texte d'une règle et sa valeur chiffrée s'écartent, la valeur chiffrée fait foi, le texte se rend | 9, 10, 11, 12 |
| Q2 | A | Toutes les règles et listes non modifiables sur le site doivent le devenir | 14 |
| Q3 | B | Un synonyme du glossaire appartient à l'élément (page, sort ou repère), comme dans R309 (14) : la cible `synonyme.mot_cle_id` de A1 n'est pas retenue | 8 |
| Q4 | A | La page « Relations entre les races » se modifie comme les pages du Codex | 6 |
| Q5 | B | Les 168 notes de cellule des classeurs sont retirées | 15 |
| Q6 | A | « IC » et « Action rapide » désignent « Instant Cast » | 8 |
| Q7 | A | On trie et filtre les sorts par chakra, portée, zone : les valeurs chiffrées de `sort` restent | 12 |
| Q8 | B | La phrase recopiée dans les constantes de règle est retirée, seule la valeur chiffrée fait foi | 11 |
| Q9 | - | Déjà décidée (R163) : B8 garde les deux exceptions | 12 |
| Q10 | - | Déjà décidée (R13) : l'onglet de la race est la source | 9 |
| Q11 | A | Un « peuple » de la matrice des relations est une « ethnie » : on les relie | 9 |
| Q12 | A | Le texte d'un don d'ethnie se modifie sur le don de la race | 9 |
| Q13 | A | Les cordes de départ des 15 classes sont reliées à « Corde (5-10m) » ; la longueur reste écrite sur la ligne de la classe | Décisions (lot de site) |
| Q14 | A | Type, alignement et échelle de puissance d'une carte de monstre montent à l'espèce | 10 |
| Q15 | A, A | Capacités des créatures invoquées et des monstres : une seule liste. Glossaire du butin : séparé des objets d'équipement (R57) | 10 |
| Q16 | - | Déjà décidée (R328) : lot de site à déposer | Décisions (lot de site) |
| Q17 | A | Acier d'arme et les 7 autres matériaux : 2 000 RF, soit 20 RO, comme les Armures | Décisions (lot de site), 11 |
| Q18 | A | Les totaux d'amélioration se calculent | 5 |
| Q19 | B | Les 320 lots d'avant la 0.7 sont rattachés à la version qui les contient | 13 |
| Q20 | B | La table des rôles d'utilisateur est gardée pour des rôles à venir | 15 |

Une réponse ne s'étend pas au-delà de sa question (règle d'or). Un cas qu'elle ne couvre pas, ou une contradiction avec le registre (R283), remonte à la session de supervision, qui pose la question au propriétaire.

## 3. Organisation

- **Un chantier = une session = une branche = une PR vers `dev`**, fusionnée dès que la CI est verte. Rien vers `master` : le propriétaire décide.
- **Un seul chantier de structure à la fois**, dans l'ordre du rapport (1 à 15). Le suivant ne part que lorsque la version du précédent est servie par le site de dev (`/api/etat/` : version, schéma) et que sa base a été constatée saine. Motif : numéros de migration, `data/schema.sql`, documentation fabriquée, et surtout la base du site de dev, qui fait foi et se migre sur place.
- La session « Décisions » (registre, `a-valider.md`, lots de contenu) avance à côté : elle ne touche ni au schéma ni au code.
- Chaque session suit `CLAUDE.md` : circuit des chefs, skills de zone, tests, publication. Elle rend compte à la supervision à la fusion, ou dès qu'elle est bloquée.
- Un chantier trop gros se découpe en plusieurs PR successives de la même session, chacune livrable seule.
- Ce qu'un chantier découvre hors de son périmètre se note dans son compte rendu ; il ne le corrige pas.

## 4. Garde-fous communs

**Aucune régression.**
- Avant de retirer une colonne, une table ou une vue : tous ses lecteurs sont trouvés (code, vues, déclencheurs, tests, outils, importeurs, registre REST, format des lots, extrait, paquet, version portable) et la valeur retirée est prouvée soit morte, soit recalculable à l'identique (requête de comparaison, 0 écart).
- Chaque logique changée a son test, écrit par son auteur. Jamais de test sauté ni affaibli.
- Comparaison avant et après, sur une copie de l'extrait du jour : pages fabriquées (`db-export-pages`), réponses de `/api/v1/` des ressources non visées, contrôles du contenu (`db:check`). Tout écart est voulu et expliqué dans la PR.
- Format des lots : un lot passé qui nomme une colonne ou une table retirée reste rejouable et annulable (traduction, comme en 0137).
- Fiches enregistrées (section 13) : converties sur place, test sur base remplie, aucune fiche perdue ni changée de sens.

**Stabilité de la base.**
- Migration de structure seule (`ecrire-une-migration`, `npm run db:controler-migrations`), essayée sur une copie de l'extrait du jour (`base-remplie`) ; `integrity_check` et `foreign_key_check` propres après.
- Les valeurs à déplacer le sont par la migration elle-même quand c'est de la structure (une colonne qui monte à son parent) ; un contenu nouveau ou corrigé passe par un lot de site, jamais par le dépôt.
- Une contrainte nouvelle (CHECK, clé étrangère, NOT NULL, UNIQUE) ne s'ajoute que si la base du jour la respecte déjà (0 écart) ; sinon l'écart remonte, il ne se corrige pas d'office.
- Identifiants figés, adresses inchangées sauf mention du rapport ; `data/paquet.json` et la version ne s'écrivent pas à la main.
- Après la mise à jour du site de dev : version et schéma servis, sauvegarde de structure présente, pas de modification en attente perdue.

**Performance des requêtes.**
- Chaque requête ajoutée ou changée a son `EXPLAIN QUERY PLAN` : pas de parcours complet d'une grande table, pas d'index temporaire.
- Un index n'existe que pour une requête nommée ; un index sans lecteur se retire.
- Une vue qui remplace une colonne stockée est mesurée avant et après sur l'extrait (temps de la fabrication des pages, de l'extrait, des modules `lib/*-db.mjs` touchés). Une lecture qui ralentit nettement se signale avant la fusion.

## 5. Ajustements du rapport après les réponses

- Chantier 8 : la cible `synonyme.mot_cle_id` (A1) est abandonnée (Q3) ; restent A8, A12 et ce qui, dans A1, ne dépend pas de ce choix.
- Chantier 12 : les colonnes chiffrées de `sort` restent (Q7).
- Chantier 15 : `utilisateur_role` reste (Q20) ; `note_cellule` part (Q5).
- Chantier 9, choix technique C3 : la source des classes est la valeur chiffrée (Q1).
