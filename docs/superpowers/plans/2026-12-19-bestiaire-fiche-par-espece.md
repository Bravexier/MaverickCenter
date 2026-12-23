# Bestiaire : fiche par espèce — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** une ligne par espèce (une pour le groupe Ottar) dans le tableau des monstres, et une fiche fusionnée par espèce, réglée par trois boutons de catégorie (plus une liste pour les doublons, et une liste des Ottar).

**Architecture:** `chargerMonstres` garde ses `lignes` (une par carte, utilisées par le service, les pages et les tests) et gagne `fiches`, leur regroupement par espèce ou groupe (module pur `lib/bestiaire-fiches.mjs`). Le rendu (`lib/bestiaire-rendu.mjs`) écrit une fiche : un `article.bcarte` qui contient une sous-fiche par espèce ; dans une sous-fiche, chaque élément propre à une carte porte `data-variantes="<n>"`, et la sous-fiche porte `data-variante` (règle CSS par variante, comme `data-ep`). Le script de page choisit la variante ; le choix par défaut est une fonction pure de `lib/bestiaire-filtres.mjs` (le seul module que le script importe).

**Tech Stack:** Astro 7 statique, modules ES sans dépendance (`src/lib/*.mjs`), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-19-bestiaire-fiche-par-espece-design.md`

## Global Constraints

- Catégories : `ennemi_simple`, `mini_boss`, `boss` (`CATEGORIES` de `lib/bestiaire-db.mjs`), boutons « Ennemi simple », « Mini-boss », « Boss », dans cet ordre.
- Colonnes : Nom | Type | Catégorie | EP | Lieux (clés de tri et de facette : `espece`, `type`, `categorie`, `ep`, `lieu` ; libellé de `espece` : « Nom »).
- Variantes numérotées 1 à 3 dans l'ordre `monstre.rang`, par espèce ; défaut : catégorie cochée seule > ennemi simple > première catégorie existante ; dans une catégorie, la première carte.
- Ancre d'une ligne : `espece-<slug de l'id d'espèce>` / `groupe-<slug de l'id de groupe>` ; la carte `carte-<ancre>`. Les anciennes ancres `monstre-<…>` d'une carte restent reconnues.
- Adresses des pages inchangées (`cheminDeMonstre`).
- `src/lib/*.mjs` sans dépendance navigateur ni Astro ; `lib/bestiaire-filtres.mjs` sans aucun import ; un seul script de page.
- Pas de texte figé dans un test (skill `tests-conventions`) ; aucune modification de base, de règle ni de catégorie.
- Tests locaux : `MAVERICK_CONTENU=<copie SQLite>` (copie du 2026-12-04 : `C:/Git/MaverickCenter/.claude/worktrees/fiches-usage/client/dist/donnees/maverick.db`) ; la CI lit l'extrait du site de dev.

## Review Focus

1. Espèce sans aucune carte (20, dont 20 Ottar) : fiche qui ne montre que la partie espèce, trois boutons désactivés, aucune erreur de choix par défaut → test dans la tâche 1 (`varianteParDefaut([])` vaut `null`) et la tâche 3.
2. Catégorie à 3 cartes (Darvask) : la liste propose les 3 noms, le bouton choisit la 1ʳᵉ → tâche 1 (`variantesDeCategorie`) et tâche 3 (un `select` par catégorie à plusieurs cartes, seulement).
3. Filtre « Catégorie » à deux valeurs cochées : retour à l'ennemi simple (règle « seule ») → tâche 1.
4. Ancienne adresse `#monstre-<carte>` d'une carte non par défaut (Blob prune) : la fiche s'ouvre sur cette variante → tâche 4 (`data-ancres` sur la ligne, test statique sur le site construit en tâche 4).
5. Recherche d'un mot qui n'est que dans une variante non affichée (nom « Blob prune ») : la ligne « Blob bleu » est trouvée → tâche 4 (le texte de recherche est celui de toute la fiche, déjà le cas par `texteDeCarte`).

---

### Task 1: regroupement et choix de variante (pur)

**Files:**
- Create: `client/src/lib/bestiaire-fiches.mjs`
- Modify: `client/src/lib/bestiaire-filtres.mjs`
- Test: `client/test/bestiaire-fiches.test.mjs`

**Interfaces:**
- Produces:
  - `fichesDeMonstres(lignes) -> Fiche[]` ; `Fiche = { id, ancre, nom, groupe: {id,nom,description}|null, sousFiches: SousFiche[], facettes, tri, ordre }` ; `SousFiche = { espece, variantes: Ligne[] }` (`variantes` : les lignes avec carte de l'espèce, ordre des `lignes`, au plus 3 ; `[]` pour une espèce sans carte, sa ligne gardée en `sousFiche.seule`). `id` : `espece.groupe.id` ou `espece.id` ; `ordre` : rang de la première ligne. `facettes` : union par clé, sans doublon, clés `espece, type, categorie, ep, lieu` (absentes si vides) ; `tri` : `{ espece: nom affiché, type: type de la 1ʳᵉ variante, categorie: plus petit indice de catégorie, ep: plus petit ep, lieu: de la 1ʳᵉ espèce }`.
  - dans `bestiaire-filtres.mjs` : `varianteParDefaut(categories: (string|null)[], cochees: string[] = []) -> number|null` (indice 0-based dans `categories` ; `null` si vide) ; `variantesDeCategorie(categories, categorie) -> number[]` (indices).
  - `CATEGORIES_ORDRE = ['ennemi_simple','mini_boss','boss']` exporté par `bestiaire-filtres.mjs`.
  - `empreinteDeFiche(fiche) -> string` (dans `bestiaire-fiches.mjs`) : ids des espèces et de leurs cartes, dans l'ordre (sert au service, tâche 6).

- [ ] **Step 1: tests qui échouent** (`bestiaire-fiches.test.mjs`, données construites, pas la base)
  - `varianteParDefaut(['ennemi_simple','mini_boss','boss'])` = 0 ; avec `['boss']` cochée = 2 ; avec `['boss','mini_boss']` cochées = 0 ; `varianteParDefaut(['boss'])` = 0 ; `varianteParDefaut(['mini_boss','boss'], ['ennemi_simple'])` = 0 ; `varianteParDefaut([])` = null ; doublons `['ennemi_simple','ennemi_simple','boss']` = 0, avec `['boss']` = 2.
  - `variantesDeCategorie(['ennemi_simple','ennemi_simple','boss'],'ennemi_simple')` = `[0,1]` ; `'mini_boss'` = `[]`.
  - `empreinteDeFiche` change quand une carte est ajoutée à une espèce de la fiche, pas sinon.
  - `fichesDeMonstres` : deux espèces de 3 et 0 cartes → 2 fiches, la 1ʳᵉ avec 3 variantes, la 2ᵉ avec `variantes: []` et `seule` ; trois espèces d'un même groupe → 1 fiche (`id` du groupe, 3 sous-fiches, `ancre` `groupe-<slug>`) ; `facettes.categorie` d'une espèce à doublons sans doublon ; `ancre` `espece-<slug>` où slug = id après `/`.
- [ ] **Step 2:** `node --test test/bestiaire-fiches.test.mjs` → FAIL (modules absents).
- [ ] **Step 3:** implémenter ; `bestiaire-fiches.mjs` n'importe rien d'autre que `bestiaire-filtres.mjs` si utile (pur).
- [ ] **Step 4:** même commande → PASS.
- [ ] **Step 5:** commit `Bestiaire : regroupement des cartes par espèce et choix de la variante`.

### Task 2: `chargerMonstres` donne les fiches

**Files:**
- Modify: `client/src/lib/bestiaire-db.mjs`
- Test: `client/test/bestiaire-db.test.mjs`

**Interfaces:**
- Consumes: `fichesDeMonstres`.
- Produces: `chargerMonstres(db).fiches` (Fiche[]) ; `facettes` comptées par fiche (`optionsDeFacette(fiches, …)`), libellé de `espece` : « Nom » ; `especes` = `fiches.length` ; `cartes` inchangé.

- [ ] **Step 1: test** : `monstres.fiches.length === monstres.especes` ; chaque carte (`lignes` avec `carte`) apparaît dans exactement une variante ; chaque fiche a au plus 3 variantes par sous-fiche ; le nombre d'une option de facette = nombre de fiches qui la portent.
- [ ] **Step 2:** `MAVERICK_CONTENU=… node --test test/bestiaire-db.test.mjs` → FAIL.
- [ ] **Step 3:** implémenter.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** commit.

### Task 3: rendu d'une fiche et de sa ligne

**Files:**
- Modify: `client/src/lib/bestiaire-rendu.mjs`
- Test: `client/test/bestiaire-fiche-rendu.test.mjs` (Create)

**Interfaces:**
- Consumes: `Fiche` (tâche 1), `CATEGORIES_ORDRE`, `variantesDeCategorie`.
- Produces:
  - `htmlDeLigneFiche(fiche, i, { page = null } = {}) -> string` : `tr.bligne#<ancre>` avec `data-ligne`, `data-ordre`, `data-carte="carte-<ancre>"`, `data-facettes`, `data-tri`, `data-ancres` (JSON : ancres des cartes et espèces de la fiche), `data-ed-fiche="<fiche.id>"` ; cellules : `th.bligne__nom` (lien `.bligne__ouvrir`), type, catégorie (une pastille `htmlDeCategorie` par catégorie présente, ordre `CATEGORIES_ORDRE`), EP, lieux.
  - `htmlDeFiche(fiche, opts) -> string` (`opts` = ceux de `htmlDeCarteMonstre` + `choisie` : id de carte ou d'espèce à afficher d'abord, `liensDesVariantes` : `(ligne) => adresse|null` pour la page) : `article.bcarte.bfiche#carte-<ancre>` ; si groupe : en tête un `select.bfiche__ottar` (`data-choix-sous-fiche`, une option par sous-fiche, nom de l'espèce) ; puis une `div.bfiche__sous` par sous-fiche (`data-sous-fiche="<espece.id>"`, `data-ed-espece`, `data-variante="<n>"` de départ, `hidden` sauf celle de départ quand il y en a plusieurs).
  - Dans une sous-fiche, dans cet ordre : en-tête (titres des variantes `data-variantes`, espèce et EP communs, badge catégorie par variante, type/alignement communs, description espèce commune et créature par variante, portrait par variante), `nav.bfiche__choix` (3 `button[data-categorie]` avec `aria-pressed`, `disabled` sans carte ; puis un `select[data-choix-variante][data-categorie]` par catégorie à ≥ 2 cartes, `hidden` sauf la catégorie de départ ; sur la page : `a` au lieu de `button`, `liensDesVariantes`), échelle par variante, rubriques fusionnées (clé `rubrique#occurrence`, `dt` une fois, dans le `dd` une `div[data-variantes]` par variante qui l'a, portant le `champ(...)` de sa `monstre_rubrique` ; le bloc des capacités dans `div[data-capacites-de]`), partie espèce, butin (`est-sienne` remplacé par `data-categorie` sur les cellules, mis en avant en CSS d'après la variante).
  - `htmlDeCarteMonstre(l, opts)` reste exporté : `htmlDeFiche(ficheDUneLigne(l), { ...opts, choisie: l.id })` (mêmes champs `data-ed-lecture`, testé par les tests existants).
  - `htmlDeLigneMonstre` supprimé (remplacé) ; mettre à jour ses appelants dans les tâches 4 et 7.

- [ ] **Step 1: tests** (données construites comme `test/bestiaire-attaques-types-rendu.test.mjs`) : fiche à 3 cartes → 3 boutons, aucun `disabled`, aucun `select[data-choix-variante]`, chaque `div[data-variantes]` d'une rubrique a son `data-ed-lecture` ; fiche à doublons `['ennemi_simple','ennemi_simple','boss']` → bouton Mini-boss `disabled`, un seul `select[data-choix-variante][data-categorie="ennemi_simple"]` à 2 options ; espèce sans carte → 3 boutons `disabled`, pas de rubrique ; groupe de 3 espèces → 1 `select.bfiche__ottar` à 3 options, 3 `div.bfiche__sous`, 2 `hidden` ; `choisie` = 2ᵉ carte → `data-variante="2"` ; ligne : `data-ancres` contient l'ancre de chaque carte, une pastille par catégorie présente, 5 cellules.
- [ ] **Step 2:** FAIL. **Step 3:** implémenter (découper `htmlDeCarteMonstre` actuel en morceaux réutilisés : en-tête, rubriques, espèce, butin). **Step 4:** PASS, et `node --test test/bestiaire-attaques-types-rendu.test.mjs test/bestiaire-echelles.test.mjs` PASS (`MAVERICK_CONTENU`).
- [ ] **Step 5:** commit.

### Task 4: tableau, CSS et script de page

**Files:**
- Modify: `client/src/components/bestiaire/TableauMonstres.astro`, `client/src/components/bestiaire/Bestiaire.astro` (compte, intro), `client/src/styles/bestiaire/bestiaire.css`, `client/src/styles/bestiaire/carte.css`, `client/src/scripts/bestiaire.mjs`
- Test: `client/test/bestiaire-html.test.mjs`

**Interfaces:**
- Consumes: `fiches`, `htmlDeLigneFiche`, `htmlDeFiche`, `varianteParDefaut`, `variantesDeCategorie`.
- Produces: évènement `bestiaire:variante-choisie` `{ detail: { carte, sousFiche } }` (lu par la tâche 7) ; `bestiaire:carte-ouverte` garde son `detail.carte` (l'article).

- [ ] **Step 1: tests** (site construit, sautés sans `dist/`) : nombre de `tr[data-ligne]` du tableau des monstres = `chargerMonstres().fiches.length` ; 5 en-têtes ; chaque `data-carte` mène à un `article.bfiche` ; ancres uniques ; chaque ancre de `data-ancres` est unique dans la page ; CSS : une règle `[data-variante="n"] [data-variantes]:not([data-variantes~="n"])` pour n = 1..3, dans `@media screen`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: implémenter**
  - Tableau et `Bestiaire.astro` : fiches, colonnes, compte « N espèces · M cartes ».
  - CSS : règles par variante ; boutons (état `aria-pressed`) ; butin de la catégorie choisie (`[data-variante]` → cellule `data-categorie` de la variante : poser `data-categorie-choisie` sur la sous-fiche, règle CSS par catégorie).
  - Script : `choisirVariante(sousFiche, n)` (pose `data-variante`, `data-categorie-choisie`, `aria-pressed`, montre le `select` de la catégorie, cale ses options, refait l'échelle dans la sous-fiche, émet `bestiaire:variante-choisie`) ; clic sur un bouton → première variante de sa catégorie ; `change` d'un select ; select des Ottar → `hidden` des sous-fiches ; à l'ouverture : `varianteParDefaut` avec `etat.facettes.categorie`, ou la carte désignée par l'adresse ; `caseDe` reconnaît aussi `data-ancres` ; `curseurDe` cherche le curseur de la variante visible de la sous-fiche visible.
- [ ] **Step 4:** `npm run build` puis `node --test test/bestiaire-html.test.mjs` PASS (`MAVERICK_CONTENU`). Contrôle à l'écran (`npm run dev`) : Blob bleu (3 boutons), Darvask (liste), Ottar (liste), espèce sans carte, filtre Boss.
- [ ] **Step 5:** commit.

### Task 5: page d'un monstre

**Files:**
- Modify: `client/src/components/bestiaire/PageMonstre.astro`, `client/src/pages/bestiaire/monstres/[...chemin].astro` (si elle passe la ligne), `client/src/scripts/bestiaire.mjs` (partie `[data-monstre-seul]`)
- Test: `client/test/bestiaire-pages-html.test.mjs`

- [ ] **Step 1: tests** : toujours une page par ligne de `lignes` ; la page montre la fiche de son espèce (`article.bfiche`) avec `data-variante` de sa carte ; plus de `.bmonstre__voisines` ; les liens `nav.bfiche__choix a` mènent à des pages qui existent ; une page d'Ottar a un `select` (ou liste de liens) vers les autres Ottar.
- [ ] **Step 2:** FAIL. **Step 3:** implémenter (`htmlDeFiche(fiche, { …, seule: true, choisie: l.id, liensDesVariantes })` ; le script garde `?ep=` sur ces liens, comme pour les anciennes voisines, et la marque `RETOUR`). **Step 4:** build + PASS. **Step 5:** commit.

### Task 6: service et mode modification

**Files:**
- Modify: `client/serveur/edition-bestiaire.mjs`, `client/src/scripts/edition/bestiaire.mjs`
- Test: `client/test/serveur-edition-bestiaire.test.mjs`

**Interfaces:**
- `lignesDuBestiaire(db, { connues, logo, capacites })` : `connues` = `[{ id: <fiche id>, empreinte }]` ; renvoie `{ ordre: [fiche ids], fiches: [{ id, ancre, empreinte, ligne, carte, portraits: [{ table, cle, vu }] }] }` pour les fiches absentes ou dont l'`empreinte` diffère. `empreinteDeFiche` (tâche 1). La ligne porte `data-ed-empreinte`. `capacites` inchangé.
- Extension : rangées = `tr[data-ed-fiche]` ; `reconcilier` remplace ligne et article d'une fiche changée ; « Supprimer » : un bouton par variante dans l'en-tête de la sous-fiche (« Supprimer cette carte ») et, pour une espèce sans carte, dans sa sous-fiche (« Supprimer cette espèce ») ; `monterCarte` monte toute la fiche ouverte (≤ 3 cartes par sous-fiche) ; `formulaireMonstre` prend l'espèce de la sous-fiche visible ; `ligne()` sur `monstre_espece.ep_brut` refait les curseurs des cartes de cette espèce (`.bfiche__sous[data-ed-espece] [data-echelle-de]`) ; `dd[data-capacites-de]` → `[data-capacites-de]`.
- Écart à la conception (décision de plan, à signaler) : toute la fiche ouverte est montée, pas seulement la variante affichée ; mettre la ligne correspondante de la conception à jour.

- [ ] **Step 1: tests** (adapter ceux des lignes 293-330) : `POST /api/edition/bestiaire/` avec `connues: []` donne `ordre` = ids des fiches ; une carte créée dans une espèce existante → cette fiche revient avec une `empreinte` nouvelle, les autres non ; une espèce créée → une fiche nouvelle.
- [ ] **Step 2:** FAIL. **Step 3:** implémenter. **Step 4:** `node --test test/serveur-edition-bestiaire.test.mjs test/serveur-edition-rejeu-capacites.test.mjs` PASS. **Step 5:** commit.

### Task 7: documentation et vérification finale

**Files:**
- Modify: `docs/bestiaire.md` (page : une ligne par espèce, fiche fusionnée, boutons, Ottar), en-têtes de commentaire des fichiers touchés.
- Le skill `zone-bestiaire` (« Choix du propriétaire ») ne se modifie que par `tech-skills` : laisser la demande dans le compte rendu.

- [ ] **Step 1:** `npm run test:cible` (skill `choisir-les-tests`) puis `npm test` → tout vert, sinon rapport.
- [ ] **Step 2:** commit, push de `feature/bestiaire-categories`, PR vers `dev` (merge commit), CI verte, fusion (consigne permanente).
