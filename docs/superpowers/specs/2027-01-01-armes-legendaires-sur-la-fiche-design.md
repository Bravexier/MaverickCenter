# Armes légendaires : famille, dé d'attaque et choix sur la fiche de personnage

Suite de `2026-12-31-objets-legendaires-design.md` (R523), qui laissait la fiche de personnage hors sujet.

Demande du propriétaire (2027-01-01), mot pour mot :

> « Il faudra pour chaque arme légendaires rajouter le tag de la famille d'arme (et son de d'attaque)
> Les armes sont aussi a inclure dans le choix des armes de la fiche de personnage »

(« son de d'attaque » = son dé d'attaque.) Les 15 armes sont celles de l'onglet « Objets légendaires » (R523 : `objet_legendaire.categorie = 'arme'`). Les 7 autres objets (anneau, bouclier, bâtons, gemme, pierre, robe) ne sont pas concernés.

## 1. Ce que disent les sources

Document du propriétaire « Armes légendaires », repris dans `objet_legendaire_bloc` du site de dev (extrait du 2027-01-01). Aucune famille n'y est écrite, mais le type l'est. La famille se lit donc dans le type, par l'arme du catalogue de ce nom. La phrase de Champicer « il va être nécessaire de déterminer… » vient du Google Doc, pas des blocs du site. Aucun texte ne dit si le « +N » remplace le bonus de l'arme ordinaire ou s'y ajoute. Bonus des armes du catalogue citées : Épée bâtarde +2, Hallebarde +7, Bardiche +6, Épée temple +8, Espadon +10, Étoile du Matin +2, Épée Longue, Hache, Lance et Bâton aucun.

| Arme | Ce que le document écrit | Famille (dé) | Arme du catalogue de ce nom |
| --- | --- | --- | --- |
| 400 | Épée bâtarde (léger ou lourd) ; +15 ; solidité 4 | ÉPÉES (D10) | Épée bâtarde |
| Absolvence | Hallebarde ; deux mains ; +18 ; solidité 4 | LANCE/ARME D'HAST (D10) | Hallebarde |
| Astérial | Épée à deux mains ; +2 par gemme-étoile présente ; solidité 4 | ÉPÉES (D10) | aucune de ce nom |
| Bardiche du Bourreau déchiré | Arme d'hast (bardiche) ; +15 ; solidité 3 | LANCE/ARME D'HAST (D10) | Bardiche |
| Champicer | « Arme unique vivante (… il va être nécessaire de déterminé ce uq'elle était à la base, ça peut changer ses dégâts et son type de dégâts) » ; « L'arme doit être en argent » ; « n'importe quelle arme forgée en argent » ; +10 | celle de l'arme d'origine | l'arme d'origine, choisie |
| Concordia | Épée légendaire transformable : Saturio, épée longue, +15, solidité 3 ; Barthélemy, épée longue, +7, solidité 3 ; Concordia (Mode Super), épée temple, +20 | ÉPÉES (D10) | Épée Longue (deux fois), Épée temple |
| Croc du Volcan | « Arme unique », « L'arme est toujours une hache » ; +20 ; solidité 4 | HACHE (D10) | Hache |
| Excalibur | Épée longue légendaire ; « +2 dés et +40 fixes » ; solidité non écrite | ÉPÉES (D10) | Épée Longue |
| Foudre étincelante | « Arme variable (épée, lance, marteau… selon le porteur) », « peut être appliquée sur n'importe quelle arme mortelle » ; +15 ; solidité 4 | celle de l'arme d'origine | l'arme d'origine, choisie |
| Hache du Bourreau déchiré | Hache ; +14 ; solidité 3 | HACHE (D10) | Hache |
| Lame-Seuil | Espadon rituel ; 2 mains uniquement ; +20 ; « Monte la maîtrise des Épées à 2d si jamais le porteur n'a pas de maîtrise dans ces armes » ; solidité non écrite | ÉPÉES (D10) | Espadon |
| Lance du Bourreau déchiré | Lance ; +10 ; solidité 3 | LANCE/ARME D'HAST (D10) | Lance |
| L'Entredeux | « C'est un bâton magique ET de combat » ; +4 physiques ; solidité 3 | BÂTON DE COMBAT (D8) | Bâton |
| Selcalibur | Épée bâtarde (une ou deux mains) ; « à une main […] +10. […] à deux mains […] +15 » ; solidité 4 | ÉPÉES (D10) | Épée bâtarde |
| Soir-matin | Étoile du matin (masse à tête piquée) ; +10 ; solidité 4 | MASSE/MARTEAU (D10) | Étoile du Matin |

## 2. La règle (R524)

Du propriétaire : le tag (famille et dé) et le choix des armes légendaires sur la fiche. Tout le reste est un **choix de l'équipe**, avec sa question (§7).

**A. Le tag.** Chaque arme légendaire montre sa famille d'arme et le dé d'attaque de cette famille. Champicer et Foudre étincelante : la famille et le dé de l'arme d'origine.

**B. La fiche de personnage.** La liste de chaque arme (1 et 2) propose toutes les armes légendaires, à tout personnage, avec la mention « arme légendaire ».
- Aucun avertissement ni refus sur la magie ou l'alignement demandés : ils se lisent dans l'infobulle. *Choix de l'équipe (LE6).* R522 ne le fonde pas : elle ne retire que le contrôle de l'arme de base possédée, et garde celui de la magie des armes élémentaires (`arme_elementaire_hors_magie`, R401 (5)).
- Concordia se choisit par ses trois formes : Saturio, Barthélemy, Concordia (Mode Super).

**C. Les dégâts** : les dés de la maîtrise de sa famille, avec le dé de cette famille, plus le bonus écrit sur la fiche de l'objet, plus l'amélioration choisie et les bonus du personnage, comme pour toute arme de la famille.
- **Arme à nom propre : le bonus écrit est le bonus de l'arme**, il ne s'ajoute pas à celui de l'arme ordinaire du même nom (Absolvence : D10+18, pas D10+25). *Choix de l'équipe (LE1, posée au propriétaire).* Analogie avec R401 (4) (dé de l'arme de base + bonus du tableau), pas une règle des armes légendaires.
- **Champicer et Foudre étincelante : le bonus s'ajoute** à celui de l'arme d'origine. *Choix de l'équipe (LE1).* Il va à l'inverse de l'analogie R167 et R401 (une arme transformée perd son bonus propre) ; il se fonde sur « peut être appliquée sur n'importe quelle arme » et sur la fusion de Champicer avec une arme qui existe.
- Excalibur : 2 dés de plus que la maîtrise (sans maîtrise : 3D10+40). Le plafond de 4 points, donc 5 dés (R149), porte sur la maîtrise : les 2 dés de l'arme s'ajoutent après lui (LE4).
- Astérial : +2 par gemme-étoile, le joueur écrit combien il en porte.
- Selcalibur : +10 ou +15 selon la prise, choisie par le joueur.
- Lame-Seuil : jamais moins de 2 dés, sur elle seule.
- Champicer et Foudre étincelante : le joueur choisit l'arme d'origine dans le catalogue (pas une arme élémentaire ni légendaire). Elle garde son dé, son bonus, sa composition, son amélioration, ses types de dégâts ; le bonus légendaire s'y ajoute. Champicer : l'arme d'origine est en argent, toujours.
- Un bonus écrit dans les effets, et non dans « dégâts », n'est pas compté : il se lit sous l'arme (LE9). Le « +10 » de Soir-matin écrit aux deux endroits ne compte qu'une fois.

**D. Le reste** : ce que la fiche de l'objet écrit l'emporte (prise, compétence, solidité). Ce qu'elle n'écrit pas est celui de l'arme du catalogue de ce nom : **mains, portée, types de dégâts physiques et compétence, rien d'autre**. Ses effets ne suivent pas (AP ignorés, dégâts contre les montures, Force requise, recharge, chance d'altération) (LE8). Exception, la solidité : non écrite, la fiche n'en montre pas (Excalibur, Lame-Seuil, Concordia en Mode Super) (LE2). Champicer et Foudre étincelante : la solidité écrite sur l'objet (Foudre : 4) l'emporte ; sinon (Champicer) celle de l'arme d'origine.
- Une arme légendaire sans arme d'origine n'a pas de composition (champ grisé). L'amélioration et l'effet en plus restent possibles (LE7) ; l'amélioration ajoute ses dégâts et ses crans de solidité comme à toute arme, aucun cran sans solidité écrite.
- « Tape dans l'élément X » : l'arme frappe dans le type physique de son arme de base et dans X. Un don qui augmente « les dégâts de X » (R167) compte si l'arme frappe toujours dans X (« Ombre », « Eau et Terre en même temps », « foudre et lumière »). Si le porteur choisit (« ou » : « arcane ou neutre », « sang, ou non », « les deux ou aucun »), aucun type de magie n'est ajouté d'office et le don est listé parmi les bonus non comptés, raison « au choix ». Extension de R167 aux armes légendaires : choix de l'équipe.
- Martiale « Matérialiste » en Symbiose (R513) : le +10 de la magie de la Symbiose s'ajoute aussi à une arme légendaire, et elle ne garde pas celui d'une autre magie tant que dure la posture.
- Les autres effets (caractéristiques, jauges, sorts, bonus contre un camp, Mode Super) se lisent sous l'arme ; la fiche ne les calcule pas.

Ce qui ne change pas : R443 (les bâtons légendaires ne rejoignent pas les bâtons magiques de la fiche : L'Entredeux n'est proposé que comme arme) ; R401 et R167 ; la page « Armes » n'affiche toujours aucune arme légendaire (R523 : un onglet à part) ; la posture Symbiose suit la règle commune (arme inutilisable, sauf don) : l'exception de R401 (5) ne vise que les armes élémentaires (LE5).

## 3. Données (migration 0205, structure seule)

- `objet_legendaire_bloc.famille_id TEXT REFERENCES arme_famille(id)` : la famille d'arme (son dé, sa maîtrise). Modifiable sur le site, par le tag. NULL : pas une arme, ou arme d'origine à choisir.
- `objet_legendaire_bloc.arme_id TEXT REFERENCES arme(id)` : l'arme du catalogue dont elle prend ce que sa fiche n'écrit pas. NULL : aucune (Astérial). Posée par un lot, comme `figure` et `illustration` : pas de champ sur le site.
- `objet_legendaire.materiau_id TEXT REFERENCES materiau_arme(ressource_id)` : le matériau imposé à l'arme d'origine (Champicer : argent). Posé par un lot.
- `personnage_arme` reconstruite (précédent : 0167 pour `personnage_maitrise_choix`) :
  - `objet_legendaire_id TEXT`, `objet_legendaire_rang INTEGER`, clé étrangère `(objet_legendaire_id, objet_legendaire_rang)` → `objet_legendaire_bloc(page_id, rang)`, les deux remplies ou aucune ;
  - `nombre INTEGER CHECK (nombre >= 0)` : le nombre que demandent ses dégâts écrits (Astérial : gemmes-étoiles ; Selcalibur : mains, 1 ou 2) ; NULL hors d'une arme légendaire ;
  - une ligne porte soit une arme du catalogue, soit une arme élémentaire, soit une arme légendaire ; cette dernière peut porter en plus `arme_id`, son arme d'origine ;
  - `type_degats_choisi`, inerte depuis R401, part avec la reconstruction (le commentaire du schéma l'annonce) si cela ne casse ni l'import ni une page ouverte d'avant ; sinon elle reste.
- Les fiches existantes sont recopiées à l'identique.

Les textes restent la seule source des valeurs : `degats`, `solidite`, `prise`, `competence`, `element` et `texte` sont lus, jamais recopiés dans une colonne de plus. Une modification du propriétaire sur la page de l'objet change donc la fiche de personnage.

### Approches écartées

| | Comment une fiche garde une arme légendaire | Pour | Contre |
| --- | --- | --- | --- |
| **A (retenue)** | `personnage_arme` pointe le bloc de l'objet ; l'arme d'origine, elle seule, reste dans `arme_id` | Un fait à un seul endroit ; une modification de l'objet sur le site suit sur les fiches | Une table à reconstruire |
| B | `arme_id` toujours rempli (l'arme de base) et des colonnes ajoutées | Aucune reconstruction | L'arme de base recopiée dans chaque fiche ; rien pour Astérial, qui n'a pas d'arme de base |
| C | Les 15 armes ajoutées au catalogue `arme` | Aucun changement de la fiche | Chaque arme écrite deux fois ; elles apparaîtraient sur la page « Armes », contre « un onglet a part » (R523) |

## 4. Lecture des dégâts écrits

Un module pur (`lib/degats-legendaires.mjs`) lit `degats` :

| Écriture | Lecture |
| --- | --- |
| « +15 », « +4 physiques » | bonus fixe |
| « +2 dés et +40 fixes » | 2 dés de plus, bonus fixe 40 |
| « +10 à une main, +15 à deux mains » | selon la prise |
| « +2 par gemme-étoile présente » | par unité, avec son texte ; nombre saisi, de 0 au nombre d'effets dont le titre finit par « -étoile » |
| autre | non lu : aucun bonus compté, le texte est listé parmi les bonus non comptés |

`solidite` : un entier, sinon rien. `prise` : « Deux mains », « 2 mains uniquement » → deux mains. Maîtrise minimale : « maîtrise des … à 2d » dans `texte`. Éléments : `magiesCitees(element)` ; au choix si le texte contient « ou ».

## 5. La fiche de l'objet

- Sous le type, dans l'en-tête de la fiche et de chaque forme : un tag « Épées D10 » (famille, puis dé dans une pastille), lien vers le tableau de la famille sur la page Armes (`/ressources/armes/#famille-<id>`). Nom de la famille en minuscules avec capitale (« Lance/arme d'hast »), dé de `arme_famille.de_brut` avec son infobulle (Pugilat selon la Force).
- Arme d'origine (Champicer, Foudre étincelante) : le tag dit « Selon l'arme d'origine », sans lien. Dans l'encart du choix, la case « Dé » devient « Famille », avec le même tag (« Épées D10 »), qui suit l'arme choisie.
- Mode modification : le tag se modifie (liste des familles) ; vide, il ne se voit qu'en modification, comme les autres cases.

## 6. La fiche de personnage

- `regles.armes_legendaires` : une entrée par bloc choisissable (bloc avec une famille et des dégâts ; ou bloc 1 d'un objet à arme d'origine). `id` = `<page_id>#<rang>`.
- Liste des armes : à la fin du groupe de leur famille, après les armes élémentaires, « Absolvence (arme légendaire) », « Saturio (arme légendaire, Concordia) », « Concordia (arme légendaire, Mode Super) » ; les deux armes à arme d'origine dans un dernier groupe « Selon l'arme d'origine ». Infobulle : type, magie requise, alignement, effets, Mode Super, en texte simple.
- Une fois choisie : la pastille « Arme légendaire » (lien vers la page de l'objet) avec la compétence et les mains ; ses effets dans un volet replié ; et, selon l'arme, « Arme d'origine » (liste du catalogue), « Prise » (« À une main (+10) », « À deux mains (+15) ») ou le nombre de gemmes-étoiles.
- Choisir une arme à arme d'origine quand l'emplacement porte une arme du catalogue : cette arme devient l'arme d'origine. Sinon elle reste à choisir, et la fiche le dit dans ses choix en attente.
- `armeDeLaLigne` rend une arme légendaire dans la même forme que les autres (`legendaire` : son entrée des règles). Une seule fonction dit le matériau d'une ligne (catalogue : celui de la ligne ; élémentaire et légendaire : aucun ; arme d'origine : celui imposé, sinon celui de la ligne).
- Deux armes (R46) : une arme légendaire dont le texte parle d'ambidextrie (Barthélemy) est nommée dans « À appliquer à la main ».
- Liste des effets de l'équipement (passifs) : ses effets et son Mode Super.
- Export et import du classeur : son nom, ses dégâts, ses effets ; l'import la reconnaît à son nom.
- Suppression de la page d'un objet : la ligne de la fiche est retirée et notée, comme une arme élémentaire (R42). Suppression d'une arme du catalogue qui sert d'arme d'origine : l'arme légendaire reste, son arme d'origine redevient « à choisir ».

## 7. Questions à consigner (docs/sql/a-valider.md)

Consignées en §22 (LE1 à LE12), avec ce qui est appliqué en attendant. À poser au propriétaire :
- LE1 : le « +N » est-il le bonus de l'arme, ou s'ajoute-t-il à celui de l'arme ordinaire (et, pour Champicer et Foudre étincelante, à celui de l'arme d'origine) ? Appliqué : remplace pour une arme à nom propre, s'ajoute à l'arme d'origine.
- LE12 : Mode Super de la Hache et de la Lance du Bourreau déchiré, à échanger ? Rien d'appliqué.

## 8. Valeurs à déposer sur le site de dev après la mise en ligne (par la session principale)

| Bloc | famille_id | arme_id (`ressources/armes#arme:` …) |
| --- | --- | --- |
| lore/400 1 | epees | epees:epee-batarde |
| lore/absolvence 1 | lance-arme-dhast | lance-arme-dhast:hallebarde |
| lore/asterial 1 | epees | — |
| lore/bardiche-du-bourreau-dechire 1 | lance-arme-dhast | lance-arme-dhast:bardiche |
| lore/concordia 1 | epees | — (pas de dégâts : non proposé) |
| lore/concordia 2 et 3 | epees | epees:epee-longue |
| lore/concordia 4 | epees | epees:epee-temple |
| lore/croc-du-volcan 1 | hache | hache:hache |
| lore/excalibur 1 | epees | epees:epee-longue |
| lore/hache-du-bourreau-dechire 1 | hache | hache:hache |
| lore/lame-seuil 1 | epees | epees:espadon |
| lore/lance-du-bourreau-dechire 1 | lance-arme-dhast | lance-arme-dhast:lance |
| lore/lentredeux 1 | baton-de-combat | baton-de-combat:baton |
| lore/selcalibur 1 | epees | epees:epee-batarde |
| lore/soir-matin 1 | masse-marteau | masse-marteau:etoile-du-matin |
| lore/champicer 1, lore/foudre-etincelante 1 | — (arme d'origine) | — |

`objet_legendaire.materiau_id` de lore/champicer = `ressources/armures#materiau:argent`.
