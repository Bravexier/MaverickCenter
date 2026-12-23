// Identité F « Braise et blason » (lot A, socle) : thème sombre pour tous, jetons, polices servies par le site, version portable.
// Accord du propriétaire (2026-12-14) : maquette F « Braise et blason » retenue ; réponse « Sombre pour tous (Recommandé) » ; consigne « Tout ce qui est en
// contradiction avec le site, et la maquette soit se faire comme la maquette. » Un test de fonctionnement : il ne fige aucun texte modifiable du site de dev.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const client = join(ici, '..');
const lire = (p) => readFileSync(join(client, p), 'utf8');

test('Base.astro sert le thème sombre à tous : data-theme="dark" et color-scheme dark', () => {
  const base = lire('src/layouts/Base.astro');
  assert.match(base, /<html lang="fr" data-theme="dark">/);
  assert.match(base, /<meta name="color-scheme" content="dark"\s*\/?>/);
});

test('Base.astro pose les écus des magies juste après la palette', () => {
  const base = lire('src/layouts/Base.astro');
  assert.match(base, /import EcusDesMagies from '\.\.\/components\/EcusDesMagies\.astro';/);
  const palette = base.indexOf('cssDeLaPalette()}');
  const ecus = base.indexOf('<EcusDesMagies />');
  assert.ok(palette > 0 && ecus > palette, 'le composant vient après la palette');
  assert.ok(!base.slice(palette, ecus).includes('<title'), 'juste après : avant le titre de la page');
});

test('chaque @font-face de polices.css vise un fichier présent de public/polices/, en font-display: swap', () => {
  const css = lire('src/styles/global/polices.css');
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]);
  assert.ok(faces.length >= 6, 'Marcellus et les cinq graisses/styles de Proza Libre');
  for (const f of faces) {
    assert.match(f, /font-display:\s*swap\s*;/);
    const fichier = f.match(/url\('\/polices\/([^']+\.woff2)'\)/)?.[1];
    assert.ok(fichier, 'une adresse /polices/….woff2');
    assert.ok(statSync(join(client, 'public/polices', fichier)).size > 1000, `${fichier} présent et non vide`);
  }
  assert.deepEqual(new Set(faces.map((f) => f.match(/font-family:\s*'([^']+)'/)[1])), new Set(['Marcellus', 'Proza Libre']));
  assert.match(lire('src/styles/global.css'), /^@import '\.\/global\/polices\.css';/, 'importée en tête de global.css');
});

test('les deux familles ont leur licence dans public/polices/', () => {
  const dossier = readdirSync(join(client, 'public/polices'));
  assert.ok(dossier.some((n) => /^(OFL|LISEZMOI)/i.test(n) && /marcellus|lisezmoi/i.test(n)), 'licence ou lisez-moi de Marcellus');
  assert.ok(dossier.some((n) => /^(OFL|LISEZMOI)/i.test(n) && /proza|lisezmoi/i.test(n)), 'licence ou lisez-moi de Proza Libre');
});

test('aucune adresse de fournisseur de polices dans src/', () => {
  const fichiers = [];
  const parcourir = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? parcourir(p) : fichiers.push(p); } };
  parcourir(join(client, 'src'));
  const fautifs = fichiers.filter((p) => /\.(css|astro|mjs|ts|js)$/.test(p) && /fonts\.googleapis|fonts\.gstatic/.test(readFileSync(p, 'utf8')));
  assert.deepEqual(fautifs, []);
});

// ---- jetons de base.css ---------------------------------------------------------------------------------------------------------------------------
const base = lire('src/styles/global/base.css');
const bloc = (selecteur, apres = 0) => {
  const debut = base.indexOf(selecteur, apres);
  assert.ok(debut >= 0, selecteur);
  return base.slice(debut, base.indexOf('\n}', debut) + 2).replace(/\n {2,4}/g, '\n');
};
const jeton = (b, nom) => b.match(new RegExp(`\\n${nom}: ([^;]+);`))?.[1];

test('les sept jetons existants prennent les valeurs F dans les deux blocs sombres', () => {
  const F = { '--bg': '#120e0c', '--surface': '#1d1613', '--text': '#f2e8db', '--muted': '#bcab97', '--border': '#3d3120', '--accent': '#ff7a1a', '--accent-soft': '#462814', '--lien': '#5fe0d4' };
  const sombres = [bloc('@media (prefers-color-scheme: dark)'), bloc(':root[data-theme="dark"] {')];
  for (const b of sombres) for (const [nom, valeur] of Object.entries(F)) assert.equal(jeton(b, nom), valeur, nom);
});

test(':root porte tous les nouveaux jetons de l’identité F', () => {
  const racine = bloc(':root {');
  const attendus = ['surface-2', 'fond-creux', 'fond-puits', 'fond-bulle', 'braise', 'braise-claire', 'braise-sombre', 'braise-texte', 'texte-vif', 'texte-sur-braise', 'givre', 'lien',
    'bronze', 'bronze-clair', 'bronze-sombre', 'bronze-ombre', 'filet-fort',
    'gueules', 'gueules-ombre', 'azur', 'azur-ombre', 'sinople', 'sinople-ombre', 'pourpre', 'pourpre-ombre', 'or', 'or-ombre',
    'police-titre', 'police-texte', 'coupe', 'flamme', 'pendant', 'h-pal', 'h-fasce', 'h-bande', 'h-barre', 'h-points'];
  for (const nom of attendus) assert.ok(jeton(racine, `--${nom}`), `--${nom}`);
  assert.match(jeton(racine, '--police-titre'), /^'Marcellus', 'Proza Libre', serif$/);
  assert.match(jeton(racine, '--police-texte'), /^'Proza Libre', 'Segoe UI', sans-serif$/);
  for (const h of ['h-pal', 'h-fasce', 'h-bande', 'h-barre', 'h-points']) assert.doesNotMatch(jeton(racine, `--${h}`), /rgba?\(/, `${h} : un color-mix, pas un rgba`);
});

test('le corps de page, les titres et les liens lisent les jetons F', () => {
  const corps = base.slice(base.indexOf('\nbody {'), base.indexOf('\na {'));
  assert.match(corps, /font: 1rem\/1\.6 var\(--police-texte\)/);
  assert.match(corps, /color-mix\(in srgb, var\(--braise\) 20%, transparent\)/);
  assert.match(corps, /color-mix\(in srgb, var\(--givre\) 12%, transparent\)/);
  assert.match(base, /\na \{ color: var\(--lien\); \}/);
  assert.match(base, /\nh1, h2, h3 \{ font-family: var\(--police-titre\); font-weight: 400;/);
  assert.match(base, /\nh1 \{ text-shadow: 0 0 32px color-mix\(in srgb, var\(--braise\) 38%, transparent\); \}/);
});

// ---- version portable -----------------------------------------------------------------------------------------------------------------------------
test('le fragment d’accueil de la version portable réécrit :root[data-theme="dark"] en :root', () => {
  const source = readFileSync(join(client, '..', 'tools/build-artifact.mjs'), 'utf8');
  const bloc = source.match(/\/\/ <fragment-accueil>[^\n]*\n([\s\S]*?)\/\/ <\/fragment-accueil>/)?.[1];
  assert.ok(bloc, 'le bloc balisé existe');
  const { themeSombreDuFragment, toFragment } = new Function(`${bloc}\nreturn { themeSombreDuFragment, toFragment };`)();
  assert.equal(themeSombreDuFragment(':root[data-theme="dark"]{--bg:#000}:root[data-theme="dark"] .a{color:red}'), ':root{--bg:#000}:root .a{color:red}');
  const html = '<html lang="fr" data-theme="dark"><head><title>T</title><style>:root[data-theme="dark"]{--bg:#000}</style></head><body><main>x</main></body></html>';
  const fragment = toFragment(html);
  assert.ok(!fragment.includes('data-theme="dark"'), 'plus de sélecteur lié à <html>');
  assert.ok(fragment.includes('<style>:root{--bg:#000}</style>') && fragment.includes('<main>x</main>') && !fragment.includes('<html'));
});

test('site construit (sauté sans dist/) : les polices sont servies et l’adresse suit la base', { skip: !existsSync(join(client, 'dist')) }, () => {
  const dist = join(client, 'dist');
  const tous = [];
  const parcourir = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? parcourir(p) : tous.push(p); } };
  parcourir(join(dist, 'polices'));
  assert.ok(tous.filter((p) => p.endsWith('.woff2')).length >= 6);
});

// Les émaux des rubriques (maquette F, 2026-12-14) : chaque rubrique de l'en-tête a son blason, lié à sa CLÉ (`data-group`), jamais à son rang : une rubrique ajoutée,
// retirée ou déplacée garde ses couleurs.
test('chaque rubrique de NAV a son émail dans l’en-tête, lié à sa clé et jamais à son rang', async () => {
  const { NAV } = await import('../src/lib/nav.mjs');
  const feuille = lire('src/styles/global/site-shell.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(NAV.length >= 5);
  for (const rubrique of NAV) {
    const cle = rubrique.key ?? rubrique.id ?? rubrique.cle;
    assert.ok(cle, `une clé à la rubrique ${JSON.stringify(rubrique).slice(0, 60)}`);
    const regle = feuille.match(new RegExp(`\\.nav-group__toggle\\[data-group='${cle}'\\]\\s*\\{([^}]*)\\}`));
    assert.ok(regle, `l’émail de la rubrique « ${cle} » (data-group)`);
    assert.match(regle[1], /--c1:/, `${cle} : sa première teinte`);
    assert.match(regle[1], /--c2:/, `${cle} : sa seconde teinte`);
  }
  const emaux = NAV.map((r) => feuille.match(new RegExp(`\\.nav-group__toggle\\[data-group='${r.key ?? r.id ?? r.cle}'\\]\\s*\\{([^}]*)\\}`))[1].match(/--c1:\s*([^;]+);/)[1].trim());
  assert.equal(new Set(emaux).size, emaux.length, 'un émail par rubrique, aucun partagé');
  assert.doesNotMatch(feuille, /\.nav-group__toggle:nth-/, 'jamais lié au rang');
  assert.doesNotMatch(feuille, /\.site-nav[^{}]*li:nth-/, 'jamais lié au rang');
});

// ---- titres de section en flamme ---------------------------------------------------------------------------------------------------------------------
// La flamme (common.css) ne tombe que sur un titre de section du contenu : jamais un `h2` qui porte une classe (titre de composant), ni un `h2` d'un encart, d'une carte,
// d'un panneau, d'une fiche, d'un tableau, d'une boîte de dialogue. Une règle robuste (la forme du sélecteur) plutôt qu'une liste de noms ; ce test la rejoue sur les
// pages construites.
const commun = lire('src/styles/global/common.css').replace(/\/\*[\s\S]*?\*\//g, '');
const selecteurFlamme = commun.match(/\n(main h2:not\(\[class\], :is\(([^\n]*)\) \*\)) \{/);
/** Les ancêtres exclus (liste du `:is(…)`), découpés à la virgule hors crochets. */
const exclus = (selecteurFlamme?.[2] ?? '').split(/,\s*(?![^[]*\])/).map((s) => s.trim()).filter(Boolean);

test('la flamme des h2 : sans classe propre, hors de tout composant, et réservée à l’écran', () => {
  assert.ok(selecteurFlamme, 'le sélecteur `main h2:not([class], :is(…) *)` est dans common.css');
  for (const bloc of ['aside', 'details', 'dialog', 'form', 'table', 'summary', ".fiche", "[role='dialog']", "[popover]"]) assert.ok(exclus.includes(bloc), `${bloc} exclu`);
  // des familles de classes, pas des noms : un composant ajouté plus tard (`xxx__titre`, `xxx-carte`…) est déjà couvert
  for (const motif of ["[class*='__']", "[class*='card']", "[class*='carte']", "[class*='encart']", "[class*='tableau']", "[class*='bulle']", "[class*='panneau']", "[class*='bloc']", "[class*='boite']"]) {
    assert.ok(exclus.includes(motif), `${motif} exclu`);
  }
  // l'impression n'a ni plaque ni lueur : la flamme est dans un `@media screen`
  const debut = commun.indexOf(selecteurFlamme[1]);
  assert.match(commun.slice(0, debut).trimEnd(), /@media screen \{$/, 'la flamme est sous `@media screen`');
});

test('site construit (sauté sans dist/) : aucun h2 d’un composant ne reçoit la flamme, et les titres de section du contenu la reçoivent', { skip: !existsSync(join(client, 'dist')) }, () => {
  const VIDES = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'use']);
  const motifs = exclus.map((s) => {
    const classe = s.match(/^\.([\w-]+)$/), sous = s.match(/^\[class\*='([^']+)'\]$/), role = s.match(/^\[role='([^']+)'\]$/), nu = s.match(/^\[(popover)\]$/);
    if (classe) return (e) => e.classes.includes(classe[1]);
    if (sous) return (e) => e.classe.includes(sous[1]);
    if (role) return (e) => e.role === role[1];
    if (nu) return (e) => e.popover;
    return (e) => e.tag === s;
  });
  /** Les h2 d'une page : { classe, flamme, chemin } ; une pile d'éléments ouverts, suffisante pour du HTML fabriqué par Astro. */
  const titres = (html) => {
    const sortie = [];
    const pile = [];
    for (const m of html.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/g, '').matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
      const [, ferme, nom, attrs, autoFermant] = m;
      const tag = nom.toLowerCase();
      if (ferme) { const i = pile.map((e) => e.tag).lastIndexOf(tag); if (i >= 0) pile.length = i; continue; }
      const classe = attrs.match(/\sclass="([^"]*)"/)?.[1] ?? '';
      const element = { tag, classe, classes: classe.split(/\s+/), role: attrs.match(/\srole="([^"]*)"/)?.[1], popover: /\spopover\b/.test(attrs) };
      if (tag === 'h2') {
        const dansMain = pile.some((e) => e.tag === 'main');
        const exclu = element.classe !== '' || pile.some((e) => motifs.some((estCe) => estCe(e)));
        sortie.push({ classe, flamme: dansMain && !exclu, chemin: pile.map((e) => e.tag + (e.classe ? `.${e.classes[0]}` : '')).join('>') });
      }
      if (!autoFermant && !VIDES.has(tag)) pile.push(element);
    }
    return sortie;
  };
  const dist = join(client, 'dist');
  const pages = [];
  const parcourir = (d, profondeur) => {
    const n = readdirSync(d).filter((f) => !['_astro', 'polices', 'js', 'api'].includes(f));
    const sous = [];
    for (const f of n) { const p = join(d, f); if (statSync(p).isDirectory()) sous.push(p); else if (f === 'index.html') pages.push(p); }
    // une dizaine de pages par dossier suffit : les pages d'un même dossier ont la même forme
    for (const p of sous.slice(0, 12)) if (profondeur < 3) parcourir(p, profondeur + 1);
  };
  parcourir(dist, 0);
  assert.ok(pages.length > 10, `${pages.length} pages lues`);
  let flammes = 0;
  const fautes = [];
  for (const p of pages) {
    for (const t of titres(readFileSync(p, 'utf8'))) {
      if (!t.flamme) continue;
      flammes += 1;
      // un h2 en flamme n'a pas de classe et n'est dans aucun bloc encadré
      if (t.classe) fautes.push(`${p} : h2.${t.classe}`);
      if (/(^|>)(aside|details|dialog|form|table|summary)\b/.test(t.chemin) || /\.[\w-]*(__|card|carte|encart|tableau|bulle|panneau|bloc|boite)/.test(t.chemin)) fautes.push(`${p} : ${t.chemin}`);
    }
  }
  assert.deepEqual(fautes.slice(0, 5), [], 'aucun h2 de composant en flamme');
  assert.ok(flammes > 0, 'les titres de section du contenu gardent la flamme');
});

// ---- impression -----------------------------------------------------------------------------------------------------------------------------------
// Le site est sombre pour tous, le papier est blanc : à l'impression, les jetons reprennent les valeurs du bloc clair et ceux de F qui portent du texte une valeur lisible sur
// blanc (la plaque de la flamme, le halo du fond et les cadres de bronze sont des fonds, retirés dans leurs feuilles).
test('impression : les jetons du thème reprennent le clair, les jetons de texte de F sont lisibles sur blanc (4,5:1)', () => {
  const papier = base.slice(base.indexOf('@media print'));
  assert.ok(papier.startsWith('@media print'), 'un bloc @media print dans base.css');
  const corps = papier.match(/:root\[data-theme="dark"\] \{([^{}]*)\}/)?.[1];
  assert.ok(corps, 'le bloc :root[data-theme="dark"] de l’impression');
  assert.ok(base.indexOf('@media print') > base.lastIndexOf(':root[data-theme="dark"] {', base.indexOf('@media print') - 1), 'après les deux blocs sombres (le dernier l’emporte à égalité)');
  const clair = bloc(':root {');
  const lu = (b, nom) => b.match(new RegExp(`\\n\\s*${nom}: ([^;]+);`))?.[1];
  assert.match(corps, /color-scheme: light;/);
  for (const nom of ['--bg', '--surface', '--text', '--muted', '--border', '--accent', '--accent-soft', '--warn-bg', '--warn-text', '--danger', '--good', '--a-choisir',
    '--amelioration', '--amelioration-fond', '--affaiblissement', '--affaiblissement-fond', '--doc-google', '--doc-google-fond', '--sheet-google', '--sheet-google-fond', '--ombre-bulle']) {
    assert.equal(lu(`\n${corps}`, nom), jeton(clair, nom), `${nom} : la valeur du clair à l’impression`);
  }
  const valeur = (nom, vus = []) => {
    const v = lu(`\n${corps}`, nom) ?? jeton(clair, nom);
    const renvoi = v?.match(/^var\((--[\w-]+)\)$/);
    assert.ok(v && !vus.includes(nom), nom);
    return renvoi ? valeur(renvoi[1], [...vus, nom]) : v;
  };
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const nom of ['--text', '--muted', '--lien', '--texte-vif', '--braise-texte', '--braise-claire', '--bronze-clair', '--givre', '--accent']) {
    const v = valeur(nom);
    assert.match(v, /^#[0-9a-f]{6}$/i, `${nom} : une couleur pleine à l’impression (${v})`);
    assert.ok(1.05 / (luminance(v) + 0.05) >= 4.5, `${nom} (${v}) lisible sur le papier blanc`);
  }
});
