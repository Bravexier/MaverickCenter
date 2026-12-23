// La feuille du menu latéral du site (styles/global/menu-site.css, avec les variables du logo de styles/global/site-shell.css ; R319 (2)) : le bouton de la bande réduite est
// sous la pointe de l'épée du logo, calculée depuis la taille du logo affiché ; largeur animée, dépliage par grid-template-rows 0fr/1fr, pas d'animation sans
// `[data-anime]` ni sous prefers-reduced-motion ; aucune retenue de la molette (skill ui-defilement).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const lire = (rel) => readFileSync(new URL(rel, import.meta.url));
const css = (rel) => lire(rel).toString('utf8');
const menu = css('../src/styles/global/menu-site.css');
const coque = css('../src/styles/global/site-shell.css');

/** La largeur et la hauteur d'un WebP (VP8, VP8L ou VP8X). */
function tailleWebp(octets) {
  assert.equal(octets.toString('latin1', 0, 4), 'RIFF');
  assert.equal(octets.toString('latin1', 8, 12), 'WEBP');
  const type = octets.toString('latin1', 12, 16);
  if (type === 'VP8X') return [1 + octets.readUIntLE(24, 3), 1 + octets.readUIntLE(27, 3)];
  if (type === 'VP8L') { const b = octets.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)]; }
  return [octets.readUInt16LE(26) & 0x3fff, octets.readUInt16LE(28) & 0x3fff];
}

// Accord du propriétaire (2026-12-14), maquette F « Braise et blason » : « Tout ce qui est en contradiction avec le site, et la maquette soit se faire comme la maquette. »
// Cèdent à la maquette, pour l'APPARENCE : la bande de l'en-tête à la hauteur du menu et le logo reculé à gauche de la colonne (R323, R329), les rubriques alignées sur le texte
// (R317 (3)), la place `--menu-haut` de la pointe de l'épée, le menu collé au bord de l'écran. Le fonctionnement reste épinglé ici : bande réduite, animations, tiroir étroit.
test('maquette F (2026-12-14, cède R323, R329, R317 (3)) : l’en-tête pleine largeur au logo de 100 px débordant et aux bannières pendantes ; le menu de 232 px à gauche de la page, dans un cadre aux coins coupés ; la bande réduite est à la mesure du bouton et ne bouge pas', () => {
  const [largeur, hauteur] = tailleWebp(lire('../public/logo.webp'));
  assert.deepEqual([largeur, hauteur], [319, 320]);
  const entete = css('../src/layouts/Base.astro');
  assert.ok(entete.includes(`width="${largeur}" height="${hauteur}"`), 'les dimensions écrites dans l’en-tête sont celles du fichier');
  // plus de variables de bande, de recul ni de largeur courante : l'en-tête ne suit plus le menu
  for (const [nom, source] of [['site-shell.css', coque], ['menu-site.css', menu]]) {
    assert.doesNotMatch(source.replace(/\/\*[\s\S]*?\*\//g, ''), /--logo-recul|--bande-entete|--menu-courante|--menu-haut|--pointe-epee|--entete-marge/, `${nom} : plus de recul du logo ni de bande calculée`);
  }
  // l'en-tête : toute la largeur (sans le plafond de la colonne), en ligne, le logo de 100 px en flux qui déborde sous la barre avec une lueur de braise
  for (const d of ['display: flex;', 'max-width: none;', 'min-height: 4.125rem;']) assert.ok(coque.match(/\.site-header__inner \{([^}]*)\}/)[1].includes(d), d);
  assert.match(coque, /\.brand img \{[^}]*height: 6\.25rem; width: auto; filter: drop-shadow\([^)]*var\(--braise\)/, 'le logo : 100 px (6,25 rem), lueur de braise');
  assert.match(coque, /\.brand \{[^}]*margin: 0\.375rem 0\.5rem -2\.875rem 0;/, 'le logo déborde sous la barre');
  assert.match(coque, /body:has\(\.ed-barre-guide\) > \.site-header \{ --entete-edition: calc\(var\(--ed-barre-largeur\) \+ 1\.5rem\); padding-right: var\(--entete-edition\); \}/, 'la barre du mode modification décale l’en-tête');
  // le compte est dans le flux, contre le bord droit
  assert.match(css('../src/styles/global/compte.css'), /\.site-compte \{[^}]*position: relative;[^}]*margin-left: auto;/s, 'le compte à droite de la ligne du logo');
  // R392 : le milieu du logo sur le milieu du menu latéral, mesuré par le script du menu (hors tiroir)
  assert.match(coque, /@media \(min-width: 56\.0625rem\) \{\s*\.brand \{ --logo-l: 6\.25rem; margin-left: max\(0px, calc\(var\(--logo-x, 0px\) - 2\.5rem - var\(--logo-l\) \/ 2\)\); \}/, 'R392 : le logo centré sur --logo-x');
  const scriptDuMenu = css('../public/js/menu-du-site.js');
  assert.match(scriptDuMenu, /setProperty\('--logo-x', Math\.round\(r\.left \+ r\.width \/ 2\) \+ 'px'\)/, 'R392 : le script donne le milieu du menu');
  assert.match(scriptDuMenu, /if \(etroit\(\)\) \{ entete\.style\.removeProperty\('--logo-x'\)/, 'R392 : rien sous 56 rem (tiroir)');
  // R391 : sur grand écran, les rubriques et le compte, collés, au centre de la page (grille à deux colonnes égales autour, R392 : le logo n'y change rien)
  const large = coque.match(/@media \(min-width: 73\.8125rem\) \{([\s\S]*?)\n\}/)[1];
  assert.match(large, /\.site-header__inner \{ display: grid; grid-template-columns: 1fr auto 1fr;/, 'R391 : deux colonnes égales autour des rubriques seules');
  assert.match(large, /\.site-header__inner > \.site-compte \{ margin-left: 0; justify-self: start; \}/, 'R391 : le compte collé aux rubriques');
  // la largeur du menu : 232 px, en rem
  assert.equal(Number(menu.match(/--menu-largeur:\s*([\d.]+)rem;/)[1]) * 16, 232);
  // le cadre aux coins coupés par pseudo-éléments : jamais de clip-path sur le menu lui-même (il porte des infobulles et défile)
  assert.match(menu, /\.menu-site::before, \.menu-site::after \{[^}]*clip-path: var\(--coupe\);/);
  assert.doesNotMatch(menu.replace(/\/\*[\s\S]*?\*\//g, ''), /\.menu-site \{[^}]*clip-path/);
  assert.match(menu, /\.site-corps \{ (?:--max: [^;]+; )?display: flex; align-items: stretch; justify-content: center;/, 'le menu et la page côte à côte, centrés');
  // la bande réduite : le bouton et son air, la même ouverte ou réduite (le bouton ne bouge pas)
  const rem = (x) => Number(x.replace('rem', ''));
  const bande = rem(menu.match(/--menu-bande:\s*([^;]+);/)[1]);
  const bouton = rem(menu.match(/--menu-bouton:\s*([^;]+);/)[1]);
  assert.equal(menu.match(/--menu-largeur-reduite:\s*([^;]+);/)[1].trim(), 'var(--menu-bande)');
  assert.match(menu, /\.menu-site__tete \{[^}]*padding-left: calc\(\(var\(--menu-bande\) - var\(--menu-bouton\)\) \/ 2\);/, 'le bouton est centré dans la bande, ouvert comme réduit');
  assert.ok(bande > bouton && bande < rem(menu.match(/--menu-largeur:\s*([^;]+);/)[1]), 'la bande est plus large que le bouton, plus étroite que le menu ouvert');
});

test('R319 (2) : largeur animée en 0,3 s, dépliage des sous-pages par grid-template-rows 0fr/1fr, animations seulement après le premier affichage, aucune sous prefers-reduced-motion', () => {
  assert.match(menu, /--menu-duree:\s*0\.3s;/);
  assert.match(menu, /\.menu-site\[data-anime\] \{ transition: width var\(--menu-duree\)/);
  assert.match(menu, /\.menu-site\[data-reduit='oui'\] \{ width: var\(--menu-largeur-reduite\); \}/);
  assert.match(menu, /\.menu-site__sous \{ display: grid; grid-template-rows: 1fr; \}/);
  assert.match(menu, /\.menu-site__groupe\[data-replie='oui'\] > \.menu-site__sous \{ grid-template-rows: 0fr; visibility: hidden; \}/);
  assert.match(menu, /\.menu-site\[data-anime\] \.menu-site__sous \{ transition: grid-template-rows [^;]*visibility/);
  // aucune transition hors d'un sélecteur `[data-anime]`
  const sansCommentaires = menu.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selecteur] of sansCommentaires.matchAll(/([^{}]+)\{[^}]*\btransition:/g)) {
    if (!selecteur.trim().startsWith('@media (prefers-reduced-motion')) assert.match(selecteur, /\[data-anime\]/, `${selecteur.trim()} : une transition sans [data-anime]`);
  }
  assert.match(menu, /@media \(prefers-reduced-motion: reduce\) \{\s*\.menu-site\[data-anime\], \.menu-site\[data-anime\] \* \{ transition: none !important; \}/);
  // réduit : ni vu ni atteint au clavier (visibility), le cadre garde sa largeur d'ouvert
  assert.match(menu, /\.menu-site\[data-reduit='oui'\] :is\(\.menu-site__titres, \.menu-site__contenu\) \{ visibility: hidden; opacity: 0; \}/);
  assert.match(menu, /\.menu-site__cadre \{[^}]*width: var\(--menu-largeur\);/);
});

test('la feuille n’écrit aucune couleur (jetons du thème), est chargée par la feuille globale ; une liste `hidden` reste cachée quoi que dise un display plus bas', () => {
  assert.doesNotMatch(menu.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, 'aucune couleur en dur');
  assert.match(css('../src/styles/global.css'), /@import '\.\/global\/menu-site\.css';/);
  // le défaut vu sur la première capture : les listes des rubriques cachées (`hidden`) s'affichaient à la suite, un `display` de la feuille l'emportant sur l'attribut
  assert.match(menu, /\.menu-site \[hidden\] \{ display: none !important; \}/);
  assert.match(css('../src/styles/global/compte.css'), /\.site-compte \[hidden\] \{ display: none !important; \}/, 'le panneau du profil : ses entrées cachées de même');
  assert.match(menu, /@media print \{ \.menu-site \{ display: none; \} \.site-corps \{ display: block; padding-block-start: 0; \} [^}]*\}/); // à l'impression, plus de marge haute d'écran (la place du menu et des bannières)
  // la page remplit la place restante, centrée dans sa largeur maximale (celle de chaque page : main:has(…))
  assert.match(menu, /\.site-corps > main \{ flex: 1 1 0; min-width: 0; margin: 0;/);
});

test('R319 (2) : le tiroir de l’écran étroit (<= 56 rem) : glisse depuis la gauche sous l’en-tête, 18,75 rem, voile, cibles de 44 px, retient la molette (surcouche), animations coupées sous prefers-reduced-motion', () => {
  const etroit = menu.slice(menu.indexOf('@media (max-width: 56rem) {'));
  assert.ok(etroit.includes('.site-corps { display: block;'), 'sans JavaScript : un bloc ouvert au-dessus de la page');
  assert.match(etroit, /\.menu-site\[data-js\] \{[^}]*position: fixed;[^}]*top: var\(--entete-bas, 0px\);[^}]*width: max\(var\(--menu-largeur\), min\(18\.75rem/);  // jamais sous la largeur du menu ouvert : pas de transition de largeur depuis 0 au retour sur grand écran (passe de finitions du 2026-12-14)
  assert.match(etroit, /\.menu-site\[data-js\]\[data-reduit='oui'\] \{[^}]*translateX\(-100%\);[^}]*visibility: hidden;/, 'fermé : hors de l’écran, ni vu ni atteint');
  assert.match(etroit, /\.menu-site\[data-js\]\[data-anime\] \{ transition: transform 0\.32s/);
  assert.match(etroit, /\.menu-site__voile:not\(\[hidden\]\) \{[^}]*position: fixed;[^}]*top: var\(--entete-bas, 0px\);[^}]*var\(--voile-tiroir\)/);
  assert.match(etroit, /\.menu-site\[data-js\] \.menu-site__cadre \{[^}]*overscroll-behavior: contain;/, 'surcouche : inscrite dans test/defilement.test.mjs');
  assert.match(etroit, /\.menu-site__burger:not\(\[hidden\]\) \{[^}]*width: 2\.75rem;[^}]*height: 2\.75rem;/, 'le bouton à trois barres : 44 px');
  assert.match(etroit, /min-height: 2\.75rem/, 'des entrées de 44 px');
  assert.match(etroit, /@media \(max-width: 56rem\) and \(prefers-reduced-motion: reduce\) \{\s*\.menu-site__voile:not\(\[hidden\]\) \{ animation: none; \}/);
  // les transitions du tiroir ne commencent qu'avec [data-anime]
  for (const [, selecteur] of etroit.matchAll(/([^{}]+)\{[^}]*\btransition:/g)) assert.match(selecteur, /\[data-anime\]/, selecteur.trim());
  // le bouton est caché sur grand écran ; l'en-tête le met à gauche du logo ; à 860 px et moins (maquette) les bannières reviennent à la ligne au lieu de défiler
  assert.match(menu, /\.menu-site__burger, \.menu-site__voile \{ display: none; \}/);
  assert.match(coque, /@media \(max-width: 53\.75rem\) \{[\s\S]*?\.site-nav \{ overflow-x: auto;[\s\S]*?\.site-nav ul \{ flex-wrap: nowrap;/, 'R393 : sur téléphone, une rangée collée au logo qui défile de côté');
  // R393 : les rubriques toujours collées au logo, sur sa ligne : elles ne passent jamais dessous (ni ordre ni pleine largeur), elles reviennent à la ligne à côté
  assert.doesNotMatch(coque.replace(/\/\*[\s\S]*?\*\//g, ''), /\.site-header__menu \{[^}]*(order:|width: 100%)/, 'R393 : les rubriques jamais sous le logo');
  assert.doesNotMatch(coque.replace(/\/\*[\s\S]*?\*\//g, ''), /\.site-header__inner \{[^}]*flex-wrap: wrap/, 'R393 : l’en-tête ne passe pas à la ligne');
  assert.match(coque, /@media \(max-width: 73\.75rem\) \{[\s\S]*?\.site-nav ul \{ flex-wrap: wrap;/, 'R393 : les bannières reviennent à la ligne à côté du logo');
  assert.match(css('../src/layouts/Base.astro'), /<button type="button" class="menu-site__burger" aria-expanded="false" aria-controls="menu-du-site" aria-label="[^"]+" data-menu-burger hidden>/);
});

test('R396 : la page de connexion sans menus (ni rubriques, ni compte visible, ni menu latéral), le logo à sa place R392 calculée sans script', () => {
  const base = css('../src/layouts/Base.astro');
  assert.match(css('../src/pages/connexion.astro'), /<Base [^>]*\bsansMenu>/, 'la connexion demande la page sans menu');
  assert.match(base, /\{!sansMenu && \(\s*<button type="button" class="menu-site__burger"/, 'pas de bouton du tiroir');
  assert.match(base, /\{!sansMenu && \(\s*<div class="site-header__menu">/, 'pas de rubriques');
  assert.match(base, /sansMenu \? \(\s*<div class="site-corps">\s*<main/, 'pas de menu latéral (ni son script)');
  assert.match(base, /'site-header--sans-menu': sansMenu/);
  assert.match(base, /<Compte /, 'le compte reste dans la page : son script mène la connexion');
  const regles = coque.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(regles, /\.site-header--sans-menu \{ container-type: inline-size; \}/);
  assert.match(regles, /\.site-header--sans-menu \.site-compte \{ display: none; \}/);
  // la colonne de .site-corps (2,5 rem de marge, le menu, 2,75 rem d'écart, 57,75 rem de contenu) centrée : le milieu du menu
  assert.match(menu, /\.site-corps \{ --max: 57\.75rem; [^}]*gap: 2\.75rem; padding: 5\.75rem 2\.5rem 4\.5rem; \}/);
  assert.match(regles, /\.site-header--sans-menu \.brand \{ --logo-x: calc\(\(100cqw - min\(100cqw - 5rem, var\(--menu-largeur\) \+ 60\.5rem\)\) \/ 2 \+ var\(--menu-largeur\) \/ 2\); \}/);
});
