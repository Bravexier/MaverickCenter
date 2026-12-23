# Bestiaire : les rubriques rendues depuis les valeurs (R366, R421)

Décision R421 (propriétaire, 2026-12-21) : R366 s'applique au bestiaire « prudemment », rubrique par rubrique, seulement là où le texte et les valeurs concordent déjà. Les autres restent du texte. Suite du constat D4 de `relecture-2026-12-20.md`.

## Mesure

Extrait du site de dev du 2026-12-21 (site 0.8.141, schéma 192) : 311 cartes, 3 453 rubriques. Une rubrique « concorde » quand son texte est, au caractère près, ce que les valeurs typées de la carte donnent (`monstre.sante`…, `monstre_caracteristique`, `monstre_defense`). Le relevé se refait par `interroger-la-base` sur l'extrait (comparer le texte de chaque rubrique à son rendu depuis les valeurs).

| Rubrique | Cartes avec valeurs | Concordent | Écart | Sans valeur (texte seul) |
| --- | --- | --- | --- | --- |
| `attributs` (santé, chakra, barrière sur une ligne) | 271 | 271 | 0 | 0 |
| `vitesse` | 305 | 305 | 0 | 6 (valeurs par échelle) |
| `caracteristiques` (F.P.V.S.I.A.) | 270 | 270 | 0 | 41 (valeurs par échelle) |
| `vulnerabilite`, `grande_vulnerabilite`, `resistance`, `grande_resistance`, `immunite`, `reflexion` | 245, 22, 242, 22, 238, 7 | tous | 0 | listes sans cibles (« Varie… », tableaux) |
| `defense` | 265 | 3 | 262 | 46 |
| `sante`, `chakra`, `barriere` (par échelle) | 0 | 0 | 0 | 40 cartes |
| `degats`, `competences`, `tactique`, `capacites` | texte libre (R287) ou repère (R66) | | | tout |

## Ce qui est rendu depuis les valeurs (premier lot)

`attributs`, `vitesse`, `caracteristiques` : zéro écart. Leur texte est fabriqué par `client/src/lib/monstre-rubriques-valeurs.mjs` ; une valeur modifiée (`monstre.sante`…, `monstre_caracteristique.valeur`) le réécrit, et un texte modifié qui n'écrit que ses valeurs est ramené à leur écriture. **Un texte qui porte une note à la main (ou une balise du glossaire) est gardé tel quel** (choix de la supervision, sur délégation du propriétaire du 2026-12-21, R421 : aucune note ne se perd ; pas de colonne `remarque` sur ces tables) : il est la source de ce monstre, jamais rendu depuis les valeurs, et la valeur n'y est plus modifiable seule (`porteUneNote`). La défense reste du texte pour la V0.9 (choix 2 (b)), question rouverte après la MEP.
Les cartes dont la rubrique est écrite par échelle (valeurs NULL) restent du texte, carte par carte : la concordance se juge à chaque écriture.

## Ce qui reste du texte, avec son écart

- **`defense`** : 262 écarts sur 265. La **matière** entre parenthèses (« (Peau) » 216, « (Armure) » 23, et 23 cartes à plusieurs lignes ou plusieurs matières) n'a aucune valeur typée : `monstre.armure_physique` et `armure_magique` ne la portent pas. 19 cartes écrivent une formule « N (+k/EP) », 12 une ligne par échelle, 15 autres écritures : pas de valeur du tout. Question au propriétaire : la matière est-elle une valeur (une colonne à poser, puis tout se rend) ?
- **Vulnérabilités, résistances, immunités, réflexions** : zéro écart, mais ce sont des listes de cibles (lignes `monstre_defense`) : les rendre depuis les valeurs demande d'ouvrir leur édition par ligne ; suivant lot.
- **`sante`, `chakra`, `barriere` par échelle** (40 cartes) : valeurs par échelle sans table typée ; texte.
- **`degats`, `competences`, `tactique`** : textes libres (R287) ; `capacites` : repère vide (R66).
