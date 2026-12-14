# Identité visuelle F « Braise et blason » : conception

Date : 2026-12-14. Maquette validée par le propriétaire : `maquettes-identite/` (branche `feature/identite-visuelle`, hors de la PR).
Sources lues : `kits/braise.css` (D, socle), `kits/ecus.css` (ce que F ajoute), `signatures.mjs` l.42-113, `icones/symboles.mjs`.
Réponses du propriétaire : **sombre pour tous**, **le cercle des quinze écus remplace le carrousel sur l'accueil** (`/galeries/` reste) ; en cas de contradiction entre le site et la maquette, la maquette gagne. Voir § 7 et § 8.

## 1. Principes de pose

- **Rien de neuf dans le HTML là où une classe existe déjà.** Les cinquante feuilles de zone dérivent tout de `--bg`, `--surface`, `--text`, `--muted`, `--border`, `--accent` : ces jetons prennent les valeurs F, et elles suivent sans réécriture.
- **Sombre pour tous** : `layouts/Base.astro` l.83 devient `<html lang="fr" data-theme="dark">`, et on ajoute `<meta name="color-scheme" content="dark">`. Ainsi les blocs `:root[data-theme="dark"]` de `base.css` **et** les quinze règles `:root[data-theme="dark"] …` des feuilles de zone (classes, dons, mots-clés, infobulles, magie…) s'appliquent sur tous les appareils, sans toucher ces feuilles. Le bloc clair reste écrit, inchangé : c'est le repli de Q1.
- **« Aucune couleur en dur »** reste vrai : chaque teinte de F est un jeton de `base.css` ; les feuilles n'écrivent que `var(--…)` et des `color-mix(in srgb, var(--x) N%, transparent | #000 | #fff)`. Les `rgba(255,122,26,.38)` de la maquette s'écrivent `color-mix(in srgb, var(--braise) 38%, transparent)`.
- **Couleurs de règle intouchées** (`sort-format.mjs` l.274-289 `COULEURS_DES_MAGIES`, classes `.couleur-magie-<id>` de `palette-css.mjs` l.179-191). Les lueurs de F (`--c` de la maquette) lisent `var(--couleur)` sur l'élément qui porte la classe de la magie.
- **Coins coupés** partout où la maquette en met (menu, cartes, tableaux, encarts, bannière, bulles), dessinés par un pseudo-élément `::before` (fond de bronze en `clip-path: var(--coupe)`, panneau à un pixel du bord) et jamais par un `clip-path` sur le conteneur : une infobulle qui déborde du menu ou d'un tableau n'est pas coupée.

## 2. Ce que F change, élément par élément

| Élément | Maquette | Site (fichier:ligne) | Pose |
| --- | --- | --- | --- |
| Fond de page | `.k-braise` l.13 (deux halos braise/givre) | `global/base.css:146` `body` | fond `var(--bg)` + deux `radial-gradient` en `color-mix` de `--braise` et `--givre`, `background-attachment: fixed` |
| Polices | `--f-titre`, `--f-texte` (braise l.7) | `base.css:149` (Georgia), `infobulles.css:14`, `magie/tooltips.css:2` | `body` : `var(--police-texte)` ; `h1,h2,h3` (`base.css:153`) et titres de bulle : `var(--police-titre)` en 400 |
| En-tête | `.k-braise .entete` l.17, `.k-ecus .entete` l.103 | `global/site-shell.css:4` `.site-header`, `:27` `__inner` | dégradé de `--surface` vers `--bg`, filet `--bronze`, ombre de bronze ; logo : `drop-shadow` de braise (`:29`) |
| Rubriques en bannières | `.k-ecus .rubrique` l.107-117 (pendant, cinq émaux, hachures) | `site-shell.css:33-38` `.nav-group__toggle` (`data-group` : jeu, regles, ressources, monde, taverne, `lib/nav.mjs` l.40-120) | émail lié à la **clé** de la rubrique (`[data-group="jeu"]` → gueules…), jamais au rang : un visiteur qui n'en voit que deux garde les bons émaux. `aria-current="true"` = bannière qui descend et rougeoie ; `aria-pressed` garde un repère (liseré `--braise` en bas) |
| Menu latéral | `.k-braise .menu` l.23-29, `.k-ecus .menu … [aria-current]` l.121 | `global/menu-site.css:30` `.menu-site`, `:42` `__cadre`, `:76` `__titre`, `:100-102` `[aria-current]` | cadre bronze aux coins coupés (pseudo-élément), titre en `--bronze-clair` police titre, page courante en flamme de braise (dégradé + `clip-path` de flamme sur le seul lien) |
| Point de magie du menu | `.k-ecus .point` l.125 (petit écu) | point de couleur des sous-entrées des magies (`menu-site.css`, sélecteur à trouver par Grep `point`) | forme d'écu (`border-radius`), couleur `var(--couleur)` : rien ne change dans le HTML |
| Titres de section en flamme | `.k-ecus .t2` l.127-130 | `h2` de premier niveau du contenu : `main > h2`, `main > section > h2`, `main > div > section > h2` (`global/common.css`) | flamme de toile sombre, hampe de braise, queue d'aronde (`--flamme`). Pas sur les `h2` des cartes, tableaux, bulles, encarts |
| Boutons | `.k-braise .bouton` l.43-44, `.k-ecus .bouton--principal` l.131 | `accueil/accueil.css:7-10` `.accueil__bouton(--principal)` ; `global/common.css:1` (`button` de base) | principal : hachures en pal + dégradé `--braise-claire`→`--braise-sombre`, texte `--texte-sur-braise` ; secondaire : dégradé de `--surface-2` vers `--surface`, bord `--filet-fort` |
| Cartes | `.k-ecus .carte`, `.carte__titre` l.133-135 | `accueil/accueil.css:26-43` `.accueil-debut__carte` (`--c: var(--couleur)` déjà posé `:25`) | cadre bronze coupé, titre dans le chef hachuré en bandes teinté de `--c` |
| Encarts | `.k-braise .encart` l.23, 67-68 | `accueil/liens-et-rencontre.css:8` `.accueil-liens__element` | cadre bronze coupé, titre `--bronze-clair` |
| Pastilles, étiquettes, NM | braise l.45-47 | `global/pastille.css:5`, étiquettes de genre (`magie/sorts.css`), `.nm` | fond `--fond-creux`, bord et halo de `var(--couleur)` ; NM en `--givre` |
| Onglets | braise l.48-50 | `components/Onglets.astro` (`.onglet`, `.is-active`), styles de zone (`classe/dons.css:59`, `guide/onglets.css:8`…) | une règle commune dans `common.css` : onglet ouvert souligné de braise et lueur ; les dispositions de zone restent |
| Tableaux | braise l.51-60 | `global/tableaux.css:30-31` `.tableau`, `__titre` | cadre bronze aux coins coupés (pseudo-élément), en-têtes `--fond-creux` / `--bronze-clair`, ligne ouverte en dégradé de `var(--couleur)` |
| Pennon NPM | `.k-ecus .npm` l.137 | `magie/sorts.css:5` `.npm__badge` | pennon (`clip-path`) à la couleur de la magie (`--mag`), texte `--mag-texte` |
| Infobulles | braise l.69-71 | `global/infobulles.css:6-12` `.bulle` | fond `--fond-bulle`, bord `--filet-fort`, titre en police titre ; coins coupés (pseudo-élément) |
| Champs | braise l.72 | `global/common.css:1` | fond `--fond-creux`, bord `--filet-fort` |
| Jauges | braise l.73-74 | seule jauge du site : `fiche/fiche.css:39` `.xp__jauge` | piste `--fond-puits`, barre en relief ; rien d'autre (aucune jauge santé/chakra n'existe) |
| Bannière d'une page de magie | `.k-braise .banniere` l.75-77, `.k-ecus .banniere__sceau` l.138 | `components/magie/MagiePage.astro:86` `header.magie-hero` ; `magie/page.css:2` ; `magie/responsive.css:14` | cadre bronze coupé, halo de `--mag` en bas à gauche, givre en haut à droite ; **sceau** : grand écu à gauche du titre ; surtitre « Magie » en `--givre` |
| Héros d'accueil | `.k-braise .cercle` l.35-37, `.k-ecus .cercle .ecu-pose` l.124 | `pages/index.astro:48` `<Carrousel />` | remplacé par le cercle des quinze écus (§ 4) |
| Pied | (la maquette garde le pied du site) | `site-shell.css:40-42` | filet `--bronze` au-dessus, texte `--muted` |
| Bandeau du site de dev | encart d'alerte (gabarits) | `site-shell.css:52` | inchangé (`--bandeau-dev`, choix épinglé) |

## 3. Jetons (`client/src/styles/global/base.css`)

Jetons existants, **valeurs F dans les deux blocs sombres** (l.77-101 et l.107-131) :

| Jeton | Avant (sombre) | F |
| --- | --- | --- |
| `--bg` | `#17130f` | `#120E0C` |
| `--surface` | `#211b15` | `#1D1613` |
| `--text` | `#efe6d8` | `#F2E8DB` |
| `--muted` | `#a99a86` | `#BCAB97` |
| `--border` | `#3a3027` | `#3D3120` (le filet `rgba(184,147,90,.26)` posé sur `--bg`, rendu opaque : les `color-mix` avec `--border` restent justes) |
| `--accent` | `#e0a35e` | `#FF7A1A` (braise) |
| `--accent-soft` | `#33281c` | `#462814` (braise à 18 % sur la surface) |

Le reste des blocs sombres (`--danger`, `--good`, `--warn-*`, `--maudit-*`, jetons des archives et de la mise à jour…) **ne change pas**.

Nouveaux jetons, dans `:root` seulement (mêmes valeurs dans les deux thèmes, comme `--discord`) :
- matière : `--surface-2: #2B211B`, `--fond-creux: #15100D` (en-têtes de tableau, champs, pastilles), `--fond-puits: #0E0A08` (piste de jauge, panneau d'un sort), `--fond-bulle: #0B0807` ;
- lumière : `--braise: #FF7A1A`, `--braise-claire: #FFA04A`, `--braise-sombre: #E85D0C`, `--braise-texte: #FFB37A` (dégâts, états), `--texte-vif: #FFE3C4` (rubrique et titres éclairés, regroupe `#FFE3C4`, `#FFECD8`, `#FFF3E4`, `#F6EBDD`), `--texte-sur-braise: #1A0E05` (bouton principal, bannière d'or), `--givre: #35D0C5` (surtitres, coût, NM), `--lien: #5FE0D4` (liens : `base.css:152` `a { color: var(--lien) }` ; `--lien: var(--accent)` dans le bloc clair) ;
- bronze : `--bronze: #B8935A`, `--bronze-clair: #DDBE8B`, `--bronze-sombre: #6B5437`, `--bronze-ombre: #5A4630`, `--filet-fort: #8C6F45` ;
- émaux (clair, ombre) : `--gueules: #94281F` / `--gueules-ombre: #6A1812`, `--azur: #1E4A8C` / `--azur-ombre: #12305F`, `--sinople: #1C6340` / `--sinople-ombre: #11432A`, `--pourpre: #5E3282` / `--pourpre-ombre: #402059`, `--or: #D2A032` / `--or-ombre: #96690F` ;
- polices : `--police-titre: 'Marcellus', Georgia, serif`, `--police-texte: 'Proza Libre', 'Segoe UI', sans-serif` ;
- formes (sans couleur) : `--coupe`, `--flamme`, `--pendant`, et les hachures `--h-pal`, `--h-fasce`, `--h-bande`, `--h-barre`, `--h-points` écrites en `color-mix(in srgb, #fff 9%, transparent)` (blanc de mélange toléré) et `color-mix(in srgb, var(--texte-sur-braise) 30%, transparent)`.
Les teintes intermédiaires de la maquette qui n'ont pas de nom (`#1B1411`, `#130E0C`, `#36261B`, `#2A160B`, `#191310`, `#17110E`) s'écrivent en `color-mix` de `--surface`, `--bg`, `--bronze-sombre` et `--braise`. Aucun nom de jeton n'existe déjà dans `src/` (vérifié par Grep).

## 4. Les symboles et les écus

**Module de géométrie** : `client/src/lib/ecus-symboles.mjs`, tiré **par programme** de `maquettes-identite/icones/symboles.mjs` (lot B : copie du fichier par un script jetable, puis retrait de l'`import { writeFileSync }` et des deux dernières lignes l.198-200, remplacés par un `export`). Les tracés ne sont jamais retapés. Exporte `SYMBOLES_DES_MAGIES` : `{ [id]: { champ, calques: [cerne, couleur] } }`, les quinze clés de `COULEURS_DES_MAGIES` (le Potentiel Illimité garde son symbole de l'infini, `potentiel()` l.187-195 : « reste tel quel »). Pur, sans import.

**Module des écus** : `client/src/lib/ecus.mjs` (pur, n'importe que `ecus-symboles.mjs`) :
- `ECU` (tracé, viewBox 100 × 112) et `RELIEF(id)` repris de `signatures.mjs` l.42 et l.79-89 ;
- `svgDeLEcu(id, { relief = false } = {})` → le SVG complet autonome (`xmlns`), ids internes préfixés `ecu-<id>` (`§` remplacé), ou `null` pour un id inconnu. `relief: true` = `ecuLuisant` (l.90-109 : reflet, relief des calques, cercle de bronze) ; `relief: false` = la variante **sans filtres ni flou** (champ, calques, cerne et cercle de bronze plat), pour les petites tailles ;
- `IDS_DES_ECUS` (l'ordre des clés) ;
- `positionsDuCercle(n, rayon = 43)` → `[{ x, y }]` en pour cent, premier en haut, sens horaire (l.110-113) ;
- `cssDesEcus(adresse)` → une règle par magie, `.icone--magie-<id>{background-image:url(<adresse(id)>)}` (environ 900 octets pour les quinze).
Les émaux et les teintes **dessinés** des écus sont ceux de l'illustration validée (champ du Feu `#ff0000`, du Sang `#7a0505`…), distincts des couleurs de règle : ils vivent dans le module comme le tracé d'un logo, jamais dans une feuille. Voir § 8 (question).

**Fichiers fabriqués au build** : route statique `client/src/pages/ecus/[fichier].ts` (`getStaticPaths` sur `IDS_DES_ECUS` × { `<id>.svg`, `<id>-relief.svg` }, `Content-Type: image/svg+xml`). Trente fichiers, servis et mis en cache ; aucune copie dans `public/`, rien d'écrit à la main. La version portable les reprend comme tout fichier non HTML (`tools/build-artifact.mjs` l.106-109), et `url()` (préfixe `__BASE__`) les rend relatifs. Les pages fabriquées par l'atelier du site de dev passent par le même build.

**Remplacements** (aucune valeur `magie:<id>` ni classe ne change : ni donnée, ni API, ni service touchés) :
1. **Icône dans le texte, le glossaire, la recherche, le menu, l'édition** : tous passent par la même classe `icone icone--magie icone--magie-<id> couleur-magie-<id>` (`lib/icones.mjs` l.48 ; posée par `mots-cles-balises.mjs` l.715-755 et l.890, `menu-db.mjs` l.64, recalculée par `markdown-edition.mjs` l.527, listée par `serveur/edition.mjs` l.4514). Seul `global/icones.css` change : les quinze `--dessin` en masque (l.45-73) sont retirés ; `.icone--magie` devient un écu en image (`background: center / contain no-repeat`, largeur 0,94 em, hauteur 1,05 em, sans `filter` de contour), avec une lueur `drop-shadow` de `color-mix(in srgb, var(--couleur) 70%, transparent)`. L'image vient de `cssDesEcus`, émise une fois par page par le composant `components/EcusDesMagies.astro` (`<style is:inline set:html={cssDesEcus((id) => url(`ecus/${id}.svg`))}>`), que `Base.astro` pose juste après `cssDeLaPalette`. Un `<style>` en ligne est admis par la CSP (`script-src` seulement). Les icônes des dégâts ne changent pas.
2. **Sceau de la page de magie** : `MagiePage.astro` pose dans `.magie-hero` un `<img class="magie-hero__sceau" src={url(`ecus/${id}-relief.svg`)} alt="" width="100" height="112">` (lueur `drop-shadow` de `--mag`). Potentiel Illimité compris.
3. **Cercle des quinze sur l'accueil** : `components/accueil/CercleDesEcus.astro` ; les magies **dans l'ordre et sous le nom de la base** (`magie.ordre`, comme le menu ; lecture par le même chargeur que `MagiesConstellation.astro`), chacune un lien vers sa page, `<img src="ecus/<id>-relief.svg" alt="">` posé à `positionsDuCercle(15)` (`style="left:…%;top:…%"`, aucune couleur en style), nom dans `aria-label` et `title` ; anneau de bronze et logo au centre (`public/logo.webp`). Un id de la base sans écu est sauté (jamais un dessin inventé).
4. **Constellation de `/magies/`** (`MagiesConstellation.astro`, `magie/orbit.css`) : inchangée (tailles épinglées par `magies-html`, R321) ; elle prend seulement les jetons.

## 5. Tests

À faire évoluer :
- `test/palette-css.test.mjs` : valeurs sombres de `--bg`, `--surface`, `--text`, `--muted`, `--border`, `--accent`, `--accent-soft` là où elles sont épinglées ; les tests de lisibilité « dans les deux thèmes » sont **rejoués tels quels** (ils lisent les valeurs dans le thème) : un échec de contraste se remonte, on ne baisse aucun seuil. Les nouvelles feuilles entrent dans le balayage « les restes » (l.1780) sans exception.
- `test/icones-degats-et-magies.test.mjs` l.85-98 : les dessins en masque ne restent que pour les dégâts ; pour la magie, la règle devient « `.icone--magie` pose une image d'écu et lit `var(--couleur)` pour sa lueur ; aucune couleur écrite dans la feuille » (inchangé).
- `test/site-html.test.mjs` l.324-350 : le carrousel sur l'accueil devient le cercle (quinze liens vers les pages de magie, dans l'ordre de la base, une image d'écu chacun, aucun style de couleur) ; `/galeries/` (l.373) inchangé.
- `test/magies-html.test.mjs` : chaque page de magie a un sceau dont le fichier existe dans `dist/`.

Nouveaux (un par logique, aucun texte modifiable figé) :
- `test/ecus.test.mjs` : les clés de `SYMBOLES_DES_MAGIES` = celles de `COULEURS_DES_MAGIES` = les icônes `magie` de `ICONES` ; `svgDeLEcu` rend un SVG autonome, sans `§`, aux ids uniques et préfixés ; la variante simple n'a ni `<filter` ni `feGaussianBlur`, la variante relief les a ; id inconnu → `null` ; `positionsDuCercle(15)` : premier point en haut, tous à 43 % du centre, sens horaire ; `cssDesEcus` : une règle par magie, aucune couleur ; site construit (sauté sans `dist/`) : les trente fichiers `ecus/*.svg` existent et commencent par `<svg`.
- `test/identite-theme.test.mjs` : `Base.astro` pose `data-theme="dark"` et `color-scheme` ; chaque `@font-face` de `global/polices.css` vise un fichier présent de `public/polices/`, en `font-display: swap` ; aucune adresse `fonts.googleapis`/`gstatic` dans `src/` ; le fragment d'accueil de `build-artifact.mjs` réécrit `:root[data-theme="dark"]` (fonction exportée ou testée sur une chaîne) ; les émaux des cinq rubriques sont liés à des clés de `NAV`, et chaque clé de `NAV` a son émail.

Skills touchés (à mettre à jour par `tech-skills`, demande remise par le `leader-technique`) : `ui-couleurs-theme` (jetons F, thème sombre pour tous), `ui-monnaies` (icône de magie = écu en image), `zone-menu` (bannières), `zone-accueil` (cercle à la place du carrousel), `zone-magies` (sceau), `site-version-portable` (fichiers `ecus/` et polices).
Respectés tels quels : `ui-couleurs` (palette et classes, budget de 4 ko de `cssDeLaPalette` non touché), `site-version-portable` (aucun script ajouté, modules purs), `tests-conventions`.

## 6. Écrans étroits

- **De la maquette** : ses seuils (860 px ; 861 à 1180 px). Sous 860 px : logo à 60 px, bannières courtes qui passent à la ligne sous le logo et le compte, la courante ne descend plus ; héros sur une colonne, écus du cercle à 38 px, sceau à 62 px, flamme des titres resserrée, bannière de magie resserrée. De 861 à 1180 px : les cinq bannières sur leur propre rang, logo à 64 px, le visuel du héros sous le texte.
- **Du site** (la maquette ne le montre pas) : le tiroir du menu latéral, son bouton, son voile et sa mémoire ; son seuil s'aligne sur 860 px si rien ne s'y oppose dans `menu-site.css`, sinon il reste.
- Les tests qui épinglent la hauteur de bande de l'en-tête (`test/site-html.test.mjs`, `test/menu-du-site-css.test.mjs`, R323/R329) évoluent avec l'en-tête de la maquette.

## 7. Hors périmètre et écarts

Consigne du propriétaire (2026-12-14, pendant le lot) : « Tout ce qui est en contradiction avec le site, et la maquette soit se faire comme la maquette. » Là où le site et la maquette se contredisent, la maquette gagne, y compris sur un choix antérieur épinglé par un test (le test évolue et cite cette consigne).

- Hors périmètre : `api/`, `deploy/`, données et règles, contenu (aucun texte ajouté : le cercle n'affiche que les noms de la base), page Debug et impression (`FEUILLES_LAISSEES_DE_COTE`), favicon et fichier du logo.
- Suivent donc la maquette, contre l'état du site :
  - **En-tête** : le logo de 100 px qui déborde sous la barre et les bannières qui pendent (`.k-ecus .entete`, `.marque`, `.rubriques`), le corps de page descendu d'autant (`.k-ecus .corps{padding-top:92px}`) ; la hauteur de bande épinglée (R323, R329) cède, ses tests évoluent.
  - **« Connexion via Discord »** : le bouton de bronze de la maquette (`.bouton` secondaire), plus le Blurple (choix du 2026-11-27, jeton `--discord` gardé mais plus lu par ce bouton).
  - **Cadres de bronze aux coins coupés** sur le menu, les tableaux et les bulles aussi. Pour ne couper aucune infobulle qui déborde, le cadre est dessiné par un pseudo-élément (`::before` en `clip-path`, fond de bronze, panneau à un pixel) et jamais par un `clip-path` posé sur le conteneur lui-même.
  - **Seuils d'écran** : ceux de la maquette (860 px ; 861 à 1180 px) pour l'en-tête, les bannières, le héros, la bannière de page et les titres.
- Gardé du site, parce que la maquette ne le montre pas (ce n'est pas une contradiction) : le tiroir du menu latéral et son bouton sur écran étroit (la maquette, inerte, pose le menu sous la page) ; la constellation de `/magies/` ; le bandeau du site de dev ; tout ce que la maquette ne dessine pas (fiche de personnage, chronologie, édition…) ne reçoit que les jetons, les polices et les gabarits communs.
- Écart technique : Marcellus et Proza Libre en sous-ensemble latin (celui de la maquette) ; un glyphe hors plage retombe sur Georgia ou Segoe UI.

## 8. Réponses du propriétaire (2026-12-14)

- **Thème** : « Sombre pour tous (Recommandé) ». Le bloc clair de `base.css` n'est plus servi ; il reste écrit pour que les tests des deux thèmes gardent leur sens, et pourra être retiré dans un lot à part.
- **Accueil** : « Le cercle le remplace (Recommandé) » : le cercle des quinze écus prend la place du carrousel ; `/galeries/` reste.
- Les écus gardent les émaux dessinés et validés de la maquette (champ du Feu, du Sang…), qui sont de l'illustration et non des couleurs de règle ; le Potentiel Illimité garde le symbole et le champ de `symboles.mjs`, sans retouche.

## 9. Lots d'implémentation (fichiers disjoints)

**Lot A, socle (en premier)** : jetons, thème, polices.
- Modifier : `client/src/styles/global/base.css`, `client/src/styles/global.css` (`@import './global/polices.css'` en tête), `client/src/layouts/Base.astro` (`data-theme`, `color-scheme`, `<EcusDesMagies />` après la palette), `tools/build-artifact.mjs` (`toFragment` : `:root[data-theme="dark"]` → `:root` dans les styles du fragment, qui n'a pas de `<html>`), `client/test/palette-css.test.mjs`.
- Créer : `client/src/styles/global/polices.css` ; `client/public/polices/` : `marcellus-400.woff2`, `proza-libre-400.woff2`, `-400-italique`, `-500`, `-600`, `-700` (extraits des data-URI de `maquettes-identite/polices/braise.css` par un script jetable hors dépôt) et la licence `OFL.txt` des deux familles ; `client/test/identite-theme.test.mjs`.
- Vérifier au build : l'`url('/polices/…')` de `polices.css` est réécrite avec la base (site et portable) ; sinon, la poser par `url()` dans `Base.astro`.

**Lot B, écus** (parallèle à A ; contrat : le composant `components/EcusDesMagies.astro` existe sous ce nom).
- Créer : `client/src/lib/ecus-symboles.mjs`, `client/src/lib/ecus.mjs`, `client/src/pages/ecus/[fichier].ts`, `client/src/components/EcusDesMagies.astro`, `client/test/ecus.test.mjs`.
- Modifier : `client/src/styles/global/icones.css`, `client/test/icones-degats-et-magies.test.mjs` ; commentaire d'en-tête de `client/src/lib/icones.mjs` (aucune valeur changée).

**Lot C, gabarits communs** (après A) : en-tête, bannières, menu, titres, boutons, champs, onglets, tableaux, pastilles, bulles, pied, bouton de connexion.
- Modifier : `client/src/styles/global/site-shell.css`, `menu-site.css`, `common.css`, `tableaux.css`, `pastille.css`, `infobulles.css`, `compte.css` (bouton de connexion), `client/test/site-html.test.mjs` (partie en-tête, si elle épingle la hauteur), `client/src/styles/fiche/fiche.css` (`.xp__jauge` seulement), `client/test/menu-du-site-css.test.mjs` si une règle épinglée bouge.
- Aucun HTML : les sélecteurs existent (`data-group`, `aria-current`, `.onglet.is-active`).

**Lot D, accueil et page de magie** (après A et B ; parallèle à C).
- Créer : `client/src/components/accueil/CercleDesEcus.astro`.
- Modifier : `client/src/pages/index.astro`, `client/src/styles/accueil/accueil.css`, `client/src/styles/accueil/liens-et-rencontre.css`, `client/src/components/magie/MagiePage.astro`, `client/src/styles/magie/page.css`, `client/src/styles/magie/sorts.css` (pennon), `client/src/styles/magie/responsive.css`, `client/test/site-html.test.mjs` (partie accueil), `client/test/magies-html.test.mjs`.

Fin : un seul passage `npm run test:cible`, build, version portable (`node tools/build-artifact.mjs`), captures bureau et téléphone comparées à la maquette ; puis demandes de mise à jour des skills (§ 5) à `tech-skills`.
