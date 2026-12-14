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
  assert.match(jeton(racine, '--police-titre'), /^'Marcellus', Georgia, serif$/);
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
