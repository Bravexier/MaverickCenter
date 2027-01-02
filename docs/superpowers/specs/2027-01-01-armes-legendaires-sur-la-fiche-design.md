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

## 2. La règle (R524, changée par R525)

Du propriétaire : le tag (famille et dé) et le choix des armes légendaires sur la fiche (R524) ; les armes uniques n'ont que leurs propres statistiques, Champicer et Foudre étincelante gardent la nature de l'arme d'origine et aucun autre bonus (R525). Le reste est un **choix de l'équipe** (§7).

**A. Le tag.** Chaque arme légendaire montre sa famille d'arme et le dé d'attaque de cette famille. Champicer et Foudre étincelante : la famille et le dé de l'arme d'origine.

**B. La fiche de personnage.** La liste de chaque arme (1 et 2) propose toutes les armes légendaires, à tout personnage, avec la mention « arme légendaire ».
- Aucun avertissement ni refus sur la magie ou l'alignement demandés : ils se lisent dans l'infobulle. *Choix de l'équipe (LE6).* R522 ne le fonde pas : elle ne retire que le contrôle de l'arme de base possédée, et garde celui de la magie des armes élémentaires (`arme_elementaire_hors_magie`, R401 (5)).
- Concordia se choisit par ses trois formes : Saturio, Barthélemy, Concordia (Mode Super).

**C. Les dégâts** : les dés de la maîtrise de sa famille, avec le dé de cette famille, plus le bonus écrit sur la fiche de l'objet, plus l'amélioration choisie et les bonus du personnage, comme pour toute arme de la famille.
- **Arme unique : le bonus écrit est le bonus de l'arme**, il ne s'ajoute pas à celui de l'arme ordinaire du même nom (Absolvence : D10+18, pas D10+25) (R525).
- **Champicer et Foudre étincelante : leur bonus est seul.** Celui de l'arme d'origine n'est pas gardé (Champicer sur un Espadon : D10+10 ; Foudre étincelante sur une Hache : D10+15) (R525).
- Excalibur : 2 dés de plus que la maîtrise (sans maîtrise : 3D10+40). Le plafond de 4 points, donc 5 dés (R149), porte sur la maîtrise : les 2 dés de l'arme s'ajoutent après lui (LE4).
- Astérial : +2 par gemme-étoile, le joueur écrit combien il en porte.
- Selcalibur : +10 ou +15 selon la prise, choisie par le joueur.
- Lame-Seuil : jamais moins de 2 dés, sur elle seule.
- Champicer et Foudre étincelante : le joueur choisit l'arme d'origine dans le catalogue (pas une arme élémentaire ni légendaire). Elle en garde la nature : famille (et maîtrise), dé, types de dégâts et, quand la page de l'objet ne les écrit pas, compétence, mains et portée. Rien d'autre : ni son « +N », ni sa composition, ni son amélioration, ni ses AP ignorés, ni son effet (R525).
- Un bonus écrit dans les effets, et non dans « dégâts », n'est pas compté : il se lit sous l'arme (LE9). Le « +10 » de Soir-matin écrit aux deux endroits ne compte qu'une fois.

**D. Le reste** (R525) : une arme unique n'a que ce que sa page écrit. Rien n'est pris à une arme ordinaire (mains, portée, types de dégâts physiques, compétence, bonus, effets) ; ce qui n'est pas écrit n'est pas montré. Les mains se lisent dans la case « Prise », sinon dans le type écrit (§4). Conséquence : les dons qui ajoutent des dégâts de taille, d'estoc ou de frappe (Terreur du CAC, Énorme trique, Lame canine, Pointu) ne comptent plus sur les armes uniques, dont ni le document ni les pages ne disent les types physiques. Solidité : celle que la page écrit, sinon aucune, Champicer comprise (LE2).
- Aucune arme légendaire n'a de composition (champ grisé) ; l'argent de Champicer est une condition de la fusion et n'ajoute rien. L'amélioration (réglée sur l'arme légendaire elle-même) et l'effet en plus restent possibles (LE7) ; l'amélioration ajoute ses dégâts et ses crans de solidité comme à toute arme, aucun cran sans solidité écrite. Pour l'amélioration : remplacé par R527.
- « Tape dans l'élément X » : l'arme frappe dans X, et, pour Champicer et Foudre étincelante, aussi dans les types physiques de l'arme d'origine. Un don qui augmente « les dégâts de X » (R167) compte si l'arme frappe toujours dans X (« Ombre », « Eau et Terre en même temps », « foudre et lumière »). Si le porteur choisit (« ou » : « arcane ou neutre », « sang, ou non », « les deux ou aucun »), aucun type de magie n'est ajouté d'office et le don est listé parmi les bonus non comptés, raison « au choix ». Extension de R167 aux armes légendaires : choix de l'équipe.
- Martiale « Matérialiste » en Symbiose (R513) : le +10 de la magie de la Symbiose s'ajoute aussi à une arme légendaire, et elle ne garde pas celui d'une autre magie tant que dure la posture.
- Les autres effets (caractéristiques, jauges, sorts, bonus contre un camp, Mode Super) se lisent sous l'arme ; la fiche ne les calcule pas.

Ce qui ne change pas : R443 (les bâtons légendaires ne rejoignent pas les bâtons magiques de la fiche : L'Entredeux n'est proposé que comme arme) ; R401 et R167 ; la page « Armes » n'affiche toujours aucune arme légendaire (R523 : un onglet à part) ; la posture Symbiose suit la règle commune (arme inutilisable, sauf don) : l'exception de R401 (5) ne vise que les armes élémentaires (LE5).

## 3. Données (migrations 0205, 0206 et 0207, structure seule)

**0207** (R525) : retire `objet_legendaire_bloc.arme_id`, l'arme de base : plus rien n'est pris à une arme ordinaire.

**0205, additive, `objet_legendaire_bloc`** :
- `famille_id TEXT REFERENCES arme_famille(id)` : la famille d'arme. Elle seule donne le dé et la maîtrise. Modifiable sur le site, par le tag. NULL : pas une arme, ou arme d'origine à choisir.

**0206, `personnage_arme` reconstruite** (le CHECK « arme du catalogue ou arme élémentaire » l'impose ; précédent : 0167) :

```sql
  arme_id               TEXT REFERENCES arme(id),                        -- arme du catalogue : sens inchangé
  arme_elementaire_id   TEXT REFERENCES arme_elementaire(id),
  objet_legendaire_id   TEXT REFERENCES objet_legendaire(page_id),       -- arme légendaire
  objet_legendaire_rang INTEGER CHECK (objet_legendaire_rang >= 1),      -- son bloc : 1, ou la forme (Saturio)
  arme_origine_id       TEXT REFERENCES arme(id),                        -- arme d'origine de Champicer, de Foudre étincelante
  nombre                INTEGER CHECK (nombre >= 0),                     -- le nombre que demandent ses dégâts écrits (gemmes-étoiles portées, mains)
  CHECK ((arme_id IS NOT NULL) + (arme_elementaire_id IS NOT NULL) + (objet_legendaire_id IS NOT NULL) = 1),
  CHECK ((objet_legendaire_id IS NULL) = (objet_legendaire_rang IS NULL)),
  CHECK (arme_origine_id IS NULL OR objet_legendaire_id IS NOT NULL),
  CHECK (nombre IS NULL OR objet_legendaire_id IS NOT NULL),
  CHECK (materiau_id IS NULL OR arme_id IS NOT NULL OR arme_origine_id IS NOT NULL)
```

- `arme_id` garde son sens : tous ses lecteurs d'aujourd'hui restent justes sans changement. L'arme d'origine a sa colonne à elle.
- `objet_legendaire_rang` n'a pas de clé étrangère (précédent : `classe_rang`, 0167) : les retraits des fiches et leur filet de sécurité ne lisent qu'une colonne (`serveur/fiches-retraits-elements.mjs`), et une forme retirée seule ne doit pas bloquer une reconstruction. Une forme disparue est signalée (`v_personnage_controle`, contrôle `arme_legendaire_sans_forme`), jamais refusée. Le commentaire du schéma sur `objet_legendaire_bloc.rang` dit que le rang d'un bloc ne change plus : des fiches le citent.
- `type_degats_choisi`, inerte depuis R401 et toujours NULL, part avec la reconstruction, comme le schéma l'annonce : `COLONNES_RETIREES.personnage_arme` la tait dans un export d'avant, `DEPART_DES_COLONNES_AJOUTEES.personnage_arme` la garde pour une page restée ouverte, et le moteur cesse de l'écrire.
- Les quatre colonnes neuves entrent dans `DEPART_DES_COLONNES_AJOUTEES.personnage_arme` (page neuve, base pas encore refaite).
- `v_personnage_controle` se retire et se recrée à l'identique, avec le contrôle de plus.
- Les fiches existantes sont recopiées à l'identique.

Les textes restent la seule source des valeurs : `degats`, `solidite`, `prise`, `competence`, `element`, `texte` et la légende `arme_origine` sont lus, jamais recopiés dans une colonne de plus. Une modification du propriétaire sur la page de l'objet change donc la fiche de personnage.

### Approches écartées

| | Comment une fiche garde une arme légendaire | Pour | Contre |
| --- | --- | --- | --- |
| **A (retenue)** | `personnage_arme` pointe l'objet et la forme ; l'arme d'origine a sa colonne | Un fait à un seul endroit ; une modification de l'objet suit sur les fiches ; aucun lecteur de `arme_id` à revoir | Une table à reconstruire |
| B | `arme_id` toujours rempli (l'arme de base) et des colonnes ajoutées | Aucune reconstruction | L'arme de base recopiée dans chaque fiche ; rien pour Astérial, qui n'en a pas |
| C | Les 15 armes ajoutées au catalogue `arme` | Aucun changement de la fiche | Chaque arme écrite deux fois ; elles apparaîtraient sur la page « Armes », contre « un onglet a part » (R523) |
| D | Clé étrangère composée vers le bloc, ou identifiant figé sur chaque bloc | La base garantit la forme | Les retraits à une colonne ne la portent pas ; un identifiant de plus à donner à chaque bloc nouveau, pour la seule Concordia |

## 4. Lecture des textes d'une arme légendaire

Un module pur, `lib/armes-legendaires.mjs`, lit un bloc et rend l'arme : une seule fonction, appelée une fois à la fabrication des règles de la fiche. Grammaire stricte, sur la valeur entière ; casse, apostrophes et espaces ignorés.

| `degats` | Lecture |
| --- | --- |
| « +15 », « +4 physiques » | bonus fixe |
| « +2 dés et +40 fixes » | 2 dés de plus, bonus fixe 40 |
| « +10 à une main, +15 à deux mains » | selon la prise (1 ou 2 mains, dans `nombre`) |
| « +2 par gemme-étoile présente » | par unité : `nombre`, de 0 au nombre d'effets dont le titre finit par le même mot (« -étoile ») ; sans tel effet, pas de maximum |
| autre | non lu : aucun bonus compté, le texte entier parmi les bonus non comptés |

- `solidite` : un entier, sinon aucune. `prise` : « Deux mains », « 2 mains uniquement » → deux mains. `competence` : ses codes, sinon aucune.
- Mains (R525) : la case `prise`, sinon le type écrit. « bâtarde » ou « une ou deux mains » → Bâtarde (R504) ; « à deux mains » → deux mains ; sinon aucune.
- `element` : `magiesCitees` ; « au choix » dès que le texte contient « ou ».
- Maîtrise minimale : « maîtrise des … à 2d » dans `texte`.
- Un test rejoue la lecture sur tous les blocs d'armes de l'extrait, sans figer un texte : elle ne lève jamais d'erreur et chaque valeur lue est du bon genre.
- Sur le site, l'aide du champ « Dégâts » d'un objet dit quelles écritures la fiche de personnage compte.

## 5. La fiche de l'objet

- **Où** : sous le type, dans l'en-tête de l'objet et de chaque forme (carte), pour les armes seulement (`categorie = 'arme'`). Ni les sept autres objets, ni les phases.
- **Quoi** : un tag « Épées | D10 », la famille puis le dé dans une pastille pleine, lien vers le tableau de la famille sur la page Armes (`/ressources/armes/#famille-<id>`). Nom de la famille en casse de phrase (« Lance/arme d'hast »), dé de `arme_famille.de_brut` avec son infobulle (Pugilat selon la Force).
- **Arme d'origine** (Champicer, Foudre étincelante) : le tag dit « Selon l'arme d'origine », sans lien. Dans l'encart du choix, une case « Famille » s'ajoute, avec le même tag (« Épées | D10 »), qui suit l'arme choisie ; la case « Dé » reste : le dé seul (« D10 »), sans le bonus de l'arme d'origine, qui n'est pas gardé (R525).
- **Mode modification** : la famille se choisit par le tag (liste des familles d'armes, vide possible) ; vide, il ne se voit qu'en modification, comme les autres cases. Un seul rendu pour la page construite et pour le mode modification.
## 6. La fiche de personnage

**Règles** : `regles.armes_legendaires`, une entrée par bloc choisissable : un bloc d'une arme qui a une famille et des dégâts, ou le bloc 1 d'un objet à arme d'origine. `id` = `<page_id>#<rang>` ; l'entrée porte tout ce que §4 a lu, plus le nom, l'objet d'une forme, la forme du Mode Super, le type, l'adresse de la page, la magie requise, l'alignement, les effets et le Mode Super en texte simple (mots-clés rendus en clair).

**La liste** : à la fin du groupe de leur famille, après les armes élémentaires, « Absolvence (arme légendaire) », « Saturio (arme légendaire, Concordia) », « Concordia (arme légendaire, Mode Super) ». Champicer et Foudre étincelante : un dernier groupe « Selon l'arme d'origine ». Infobulle : type, magie requise, alignement, élément, effets, Mode Super. Toutes, pour tout personnage (R524).

**Une fois choisie** :
- à côté de la compétence et des mains, la pastille « Arme légendaire », lien vers la page de l'objet ;
- sous elle, selon l'arme : « Arme d'origine » (les armes du catalogue, par famille), « Prise » (« À une main (+10) », « À deux mains (+15) ») ou le nombre, sous le texte écrit (« +2 par gemme-étoile présente »). Rien n'est choisi d'office : tant qu'il manque, la fiche le dit sur place et dans ses choix en attente, et le bonus qui en dépend n'est pas compté ;
- l'élément dans lequel elle frappe (« Tape dans l'élément : … », les mots de sa page), ses effets et son Mode Super, dans un volet replié ;
- « Composition » : toujours grisée et vide (R525).

**Le choix** (`armesApresChoix`) : une arme légendaire choisie à la place d'une arme ordinaire ou élémentaire vide la composition et l'amélioration (R525, choix de l'équipe) ; l'effet en plus reste. Quand l'emplacement porte une arme du catalogue et qu'on choisit une arme à arme d'origine, cette arme devient l'arme d'origine, sans sa composition ni son amélioration ; de Champicer à Foudre étincelante, et l'inverse, l'arme d'origine déjà choisie reste. Une arme de monstre ne peut pas être arme d'origine, comme sur la page de l'objet : la liste ne la propose pas, et celle que l'emplacement portait ne le devient pas. D'une légendaire à une autre (formes de Concordia comprises), l'amélioration, réglée sur l'arme légendaire, reste ; la solidité d'une autre arme repart de son maximum (R74), y compris d'une légendaire à une autre. Choisir une arme ordinaire ou élémentaire vide les colonnes de la légendaire.

**Le moteur** :
- `armeDeLaLigne` rend une arme légendaire dans la forme commune, avec `legendaire` (son entrée des règles) et `origine` (l'arme d'origine, ou null). Avec une arme d'origine, famille, type, dé et types de dégâts physiques sont les siens ; mains, compétence et portée aussi, si l'objet n'en écrit pas. Ni son bonus, ni ses AP ignorés, ni son effet, ni sa solidité (R525).
- Une seule fonction dit le matériau d'une ligne : arme du catalogue, celui de la ligne ; élémentaire ou légendaire, aucun, même avec une arme d'origine. Tous les lecteurs du matériau passent par elle (dégâts, solidité, résumé, export). Un `materiau_id` déjà enregistré sur une ligne légendaire n'est plus lu.
- `degatsDArme` : dés = maîtrise de la famille, au moins le minimum écrit (Lame-Seuil), plus les dés de l'arme (Excalibur), chacun nommé dans le détail ; le seul bonus est le légendaire, aucune ligne pour celui de l'arme d'origine ; bonus par unité « Astérial : 4 × +2 ». Sans arme d'origine choisie, pas de pastille de dégâts.
- Un don « aux dégâts de X » dont la magie est au choix du porteur est rendu parmi les bonus non comptés, raison « au choix ».
- Solidité : la valeur écrite, plus les crans de l'amélioration ; sans valeur écrite, aucun curseur, avec ou sans arme d'origine.
- Posture Symbiose : règle commune. Avec « Matérialiste » (R513), le bonus de la magie de la Symbiose compte sur elle, celui d'une autre magie non.
- Deux armes (R46) : une arme légendaire dont le texte cite l'ambidextrie (Barthélemy) est nommée dans « À appliquer à la main ».
- Liste des effets de l'équipement : ses effets, et son Mode Super s'il est écrit.

**Retraits** (R42) : la page d'un objet supprimée retire la ligne de la fiche et la note, comme une arme élémentaire (`ELEMENTS_RETIRES`, parent `objet_legendaire`, clé `page_id`). Une arme du catalogue supprimée qui sert d'arme d'origine : l'arme légendaire reste, `arme_origine_id` et `materiau_id` se vident, et c'est noté.

**Classeur** : le nom de l'arme, ses dégâts et ses effets s'exportent ; « Arme d'origine : … » et le nombre s'écrivent dans la case de l'effet, avec les lignes que l'import relit. L'import reconnaît l'arme à son nom.

**Cas à épingler par des tests** (personnage sans maîtrise, sans don) : Absolvence D10+18 ; Excalibur 3D10+40, et 7D10+40 avec 5 dés de maîtrise ; Lame-Seuil 2D10+20 ; Champicer sur un Espadon D10+10 (son seul bonus : ni Espadon +10, ni argent) ; Foudre étincelante sur une Hache en fer D10+15 ; Selcalibur D10+10 à une main, D10+15 à deux mains, D10 et un choix en attente sans prise ; Astérial avec 4 gemmes-étoiles D10+8. Les tests posent leurs propres textes : aucun n'épingle une valeur du site.

## 7. Questions à consigner (docs/sql/a-valider.md)

Consignées en §22 (LE1 à LE14), avec ce qui est appliqué.
- LE1, LE3, LE8, LE11 : décidées (R525). LE2 et LE14 : lectures de l'équipe (R525 (5) et (6)).
- LE7 (améliorer une arme légendaire) : à poser au propriétaire (2027-01-01) ; permis en attendant. Remplacé par R527.
- LE12 : Mode Super de la Hache et de la Lance du Bourreau déchiré, à échanger ? Réglée le 2027-01-01 : échangés par une saisie sur le site de dev.

## 8. Valeurs déposées sur le site de dev après la mise en ligne (2027-01-01, un lot de 16 lignes)

Les `arme_id` déposées par ce lot sont remises à vide par un lot du 2027-01-01, avant la migration 0207 qui retire la colonne (R525). Restent les familles.

| Bloc | famille_id |
| --- | --- |
| lore/400 1, lore/asterial 1, lore/concordia 1 à 4, lore/excalibur 1, lore/lame-seuil 1, lore/selcalibur 1 | epees |
| lore/absolvence 1, lore/bardiche-du-bourreau-dechire 1, lore/lance-du-bourreau-dechire 1 | lance-arme-dhast |
| lore/croc-du-volcan 1, lore/hache-du-bourreau-dechire 1 | hache |
| lore/lentredeux 1 | baton-de-combat |
| lore/soir-matin 1 | masse-marteau |
| lore/champicer 1, lore/foudre-etincelante 1 | — (arme d'origine) |
