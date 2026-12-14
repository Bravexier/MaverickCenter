// Fabrique les maquettes : trois écrans (accueil, page de magie, planche des gabarits) × les identités de signatures.mjs.
// Un seul jeu de gabarits (ce fichier + base.css) ; une identité = une feuille de jetons (kits/<id>.css) et sa signature (signatures.mjs).
// Une identité posée sur une autre (`base`) ne porte que ce qui change : elle reprend le kit et les polices de sa base.
// Le contenu vient du site : contenu.json (base du dépôt au 2026-12-05), et les modules des règles pour les couleurs.
// Usage : node build.mjs <dépôt> <contenu.json> <dossier de sortie> [logo pour la canvas]
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { IDENTITES } from './signatures.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const [depot, fichierContenu, sortie, logoCanvas = '__LOGO__'] = process.argv.slice(2);
const lib = (nom) => import(pathToFileURL(join(depot, 'client/src/lib', nom)).href);
const { COULEURS_DES_MAGIES, couleurDeMagie, texteSurCouleur } = await lib('sort-format.mjs');
const { COULEURS_DES_GENRES } = await lib('genres-couleurs.mjs');
const { COULEURS_DES_ATTRIBUTS } = await lib('attributs-couleurs.mjs');
const { COULEURS_DES_PARTIES } = await lib('parties-couleurs.mjs');
const CLASSES = { melee: ['Physiques Mêlée', '#c62828'], distance: ['Physiques Distance', '#2e7d32'], magiques: ['Magiques', '#1e5bb8'], raciales: ['Raciales', '#7b3fa6'], speciales: ['Spéciales', '#e3b104'] }; // lib/class-groups.mjs
const contenu = JSON.parse(readFileSync(fichierContenu, 'utf8'));

// ---------- Outils ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Espaces insécables de la typographie française, et apostrophes courbes. */
const typo = (s) => esc(s).replace(/'/g, '’').replace(/ ([:;?!»])/g, ' $1').replace(/« /g, '« ').replace(/\s*\n\s*/g, ' ');
/** Les kits d'une identité, dans l'ordre : celui de sa base s'il y en a une, puis le sien. Autant de classes, autant de feuilles. */
const kitsDe = (I) => (I.base ? [I.base, I.id] : [I.id]);
const classesDe = (I) => kitsDe(I).map((k) => `k-${k}`).join(' ');
const cssDuKit = (k) => readFileSync(join(ICI, 'kits', `${k}.css`), 'utf8');
const uniques = (liste) => [...new Set(liste)];
const cle = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---------- Données ----------
const MAGIES = contenu.magies.map(({ nom }) => {
  const c = couleurDeMagie(nom);
  return { nom: nom.replace('/', '-'), c, ct: texteSurCouleur(c), cls: `c-m-${cle(nom)}` };
});
const FEU = MAGIES.find((m) => m.nom === 'Feu');
const GENRES = Object.entries(COULEURS_DES_GENRES).map(([id, c]) => ({ id, c, ct: texteSurCouleur(c), cls: `c-g-${id}` }));
const ATTRIBUTS = [['sante', 'Santé'], ['barriere', 'Barrière'], ['chakra', 'Chakra']].map(([id, nom]) => ({ nom, c: COULEURS_DES_ATTRIBUTS[id], cls: `c-a-${id}` }));
const PARTIES = Object.entries(COULEURS_DES_PARTIES).map(([id, c]) => ({ id, c, ct: texteSurCouleur(c), cls: `c-p-${id}` }));
const CATEGORIES = Object.entries(CLASSES).map(([id, [nom, c]]) => ({ nom, c, ct: texteSurCouleur(c), cls: `c-c-${id}` }));
const cssDesCouleurs = [...MAGIES, ...GENRES, ...ATTRIBUTS, ...PARTIES, ...CATEGORIES]
  .map((x) => `.${x.cls}{--c:${x.c};--ct:${x.ct ?? '#fff'}}`).join('\n');

const RUBRIQUES = ['Le Jeu', 'Règles', 'Ressources', 'Le monde', 'Taverne']; // lib/nav.mjs
const MENU = ['Découvrir', 'L’univers', 'Les races', 'Les magies', 'Les classes', 'Les métiers', 'Les familiers', 'La fiche de personnage', 'Personnages prétirés'];
const pageDe = (id) => contenu.pages.find((p) => p.id === id);
const CARTES = [['guide/bienvenue', 'decouvrir'], ['guide/l-univers', 'decouvrir'], ['guide/creer-son-personnage', 'creer']].map(([id, partie]) => ({ ...pageDe(id), cls: `c-p-${partie}` }));
const SORTS = contenu.sorts.map((s) => {
  const genres = contenu.types.filter((t) => t.sort_id === s.id).sort((a, b) => a.rang - b.rang);
  // La valeur de base dans la case, le bonus de maîtrise en pastille (comme le site : sort.bonus_maitrise, « Champ : bonus »)
  const bonus = Object.fromEntries((s.bonus_maitrise ?? '').split('\n').map((l) => l.split(' : ')).filter((p) => p.length === 2 && /^[+-]/.test(p[1])));
  const base = (v) => (v ?? '').replace(/\s*\([+-][^)]*\/NM\)/, '');
  return { ...s, genres, cout: base(s.cout_brut), bCout: bonus['Coût'], dsb: base(s.dsb_brut), bDsb: bonus['D/S/B'] };
});

// ---------- Gabarits de la coquille ----------
const entete = () => `
<header class="entete">
<a class="marque" href="#"><img src="__LOGO__" alt="Maverick Center" width="319" height="320"></a>
<nav class="rubriques" aria-label="Rubriques du site">${RUBRIQUES.map((r, i) => `<a class="rubrique" href="#"${i === 0 ? ' aria-current="true"' : ''}>${r}</a>`).join('')}</nav>
<div class="compte"><a class="bouton bouton--discord" href="#">Connexion via Discord</a></div>
</header>`;

const menu = (courante) => `
<nav class="menu" aria-label="Le Jeu">
<p class="menu__titre">Le Jeu</p>
<ul>${MENU.map((e) => `<li><a href="#"${e === courante ? ' aria-current="true"' : ''}>${e}</a>${e === courante && e === 'Les magies'
    ? `<ul class="menu__sous">${MAGIES.map((m) => `<li><a href="#" class="${m.cls}"${m === FEU ? ' aria-current="page"' : ''}><i class="point"></i>${m.nom}</a></li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>
</nav>`;

const pied = () => `
<footer class="pied">
<span>Projet de fan pour Maverick JDR — contenu issu du Discord et des Google Docs du MJ.</span>
<a href="#">Confidentialité</a>
<span>v0.8.36</span>
</footer>`;

const coquille = (I, courante, main) => `<div class="site ${classesDe(I)}">${entete()}<div class="corps">${menu(courante)}<main class="page">${main}</main></div>${pied()}</div>`;

// ---------- Gabarits des éléments ----------
const pastille = (x, nom = x.nom) => `<a class="pastille ${x.cls}" href="#"><i class="point"></i>${nom}</a>`;
const etiquette = (g) => `<span class="etiquette c-g-${g.type}">${g.libelle}</span>`;
const ligneDeSort = (s, ouverte = false) => `<tr${ouverte ? ` class="ouverte ${FEU.cls}"` : ''}>
<td class="nom"><a href="#">${typo(s.nom)}</a></td>
<td><div class="types">${s.genres.map(etiquette).join('')}${s.mode_brut ? `<span class="mode">${typo(s.mode_brut)}</span>` : ''}</div></td>
<td class="cout"><div class="valeur">${typo(s.cout)}${s.bCout ? `<span class="nm">${typo(s.bCout)}</span>` : ''}</div></td>
<td class="portee">${typo(s.portee_brut)}</td>
<td>${typo(s.zone_brut)}</td>
<td class="dsb"><div class="valeur">${typo(s.dsb)}${s.bDsb ? `<span class="nm">${typo(s.bDsb)}</span>` : ''}</div></td>
</tr>`;
const bulleBrulure = () => `<div class="bulle ${FEU.cls}" role="tooltip">
<p class="bulle__titre">${contenu.brulure[0].nom}<span>${contenu.brulure[0].type_brut}</span></p>
<ul>${contenu.brulureStades.map((s) => `<li><b>Stade ${s.stade}</b> ${typo(s.effet)}</li>`).join('')}</ul>
</div>`;
const detailDuSort = (s, avecBulle) => `<tr class="detail"><td colspan="6"><div class="sort ${FEU.cls}">
<div class="sort__texte"><h5>Effets</h5><p>${typo(s.effets).replace(/brûlure 1/, '<a class="etat" href="#">brûlure 1</a>')}</p></div>
${avecBulle ? bulleBrulure() : ''}
</div></td></tr>`;
const tableauNpm = (n, sorts, ouvert) => `<section class="tableau ${FEU.cls}">
<h3 class="tableau__titre"><span class="npm">NPM ${n}</span>Niveau de Puissance Magique ${n}</h3>
<div class="tableau__defile"><table class="donnees">
<thead><tr>${['Nom', 'Type', 'Coût', 'Portée', 'Zone', 'D/S/B'].map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
<tbody>${sorts.map((s) => ligneDeSort(s, s.nom === ouvert) + (s.nom === ouvert ? detailDuSort(s, true) : '')).join('')}</tbody>
</table></div>
</section>`;
const carte = (c) => `<li class="carte ${c.cls}"><a class="carte__titre" href="#">${typo(c.titre)}</a><p class="carte__texte">${typo(c.resume)}</p></li>`;

// ---------- Écran : accueil (texte de pages/index.astro, cartes et liens de lib/livres.mjs) ----------
const accueil = (I) => coquille(I, null, `
<section class="hero">
<div class="hero__texte">
<h1 class="t1">Bienvenue sur Maverick Center</h1>
<p class="accroche lettrine">MaverickJDR est un jeu de rôle dans un univers médiéval-fantasy où la magie est omniprésente : un jeu complet, mais pensé pour rester simple et accessible.</p>
<p>Maverick Center en rassemble les règles et le lore, en pages reliées entre elles par mots-clés, et les outils de vos personnages : la fiche pour les créer, la liste pour les retrouver.</p>
<p class="rang"><a class="bouton bouton--principal" href="#">Découvrir Maverick</a><a class="bouton" href="#">Créer un personnage</a></p>
</div>
<div class="hero__visuel">${I.hero(MAGIES)}</div>
</section>
${I.apresHero ? I.apresHero(MAGIES) : ''}
<section class="bloc">
<h2 class="t2">Par où commencer ?</h2>
<ul class="cartes">${CARTES.map(carte).join('')}</ul>
</section>
<section class="bloc trio">
<article class="encart"><h2 class="t3"><a href="#">Serveur Discord « L’univers de Maverick »</a></h2><p>« L’univers de Maverick » est le serveur Discord officiel du jeu : c’est là que se fait l’essentiel de l’activité de jeu de rôle.</p></article>
<article class="encart"><h2 class="t3"><a href="#">Maverick JDR sur Tipeee</a></h2><p>Bienvenue sur le Tipeee de MaverickJDR ! Ce Tipeee fonctionne comme un chapeau virtuel.</p></article>
<article class="encart encart--annonce"><h2 class="t3">Notre prochaine rencontre IRL</h2><p>Aucune rencontre annoncée pour le moment.</p></article>
</section>`);

// ---------- Écran : page de magie (components/magie/MagiePage.astro ; magie et sorts de la base) ----------
const magie = (I) => {
  const f = contenu.feu;
  const [p1, ...autres] = f.description.split('\n\n');
  return coquille(I, 'Les magies', `
<header class="banniere ${FEU.cls}">
<div class="banniere__sceau">${I.sceau(FEU)}</div>
<div class="banniere__texte">
<p class="surtitre">Magie</p>
<h1 class="t1">${typo(contenu.pageFeu.titre)}</h1>
<dl class="faits"><div><dt>Chakra offert</dt><dd>+${f.chakra_offert}</dd></div><div><dt>Caractéristique</dt><dd>Social</dd></div></dl>
</div>
</header>
<div class="deux">
<div class="prose"><p class="lettrine">${typo(p1)}</p>${autres.map((p) => `<p>${typo(p)}</p>`).join('')}</div>
<aside class="encart"><h2 class="t3">Description physique</h2><p>${typo(f.description_physique)}</p></aside>
</div>
<section class="bloc">
<h2 class="t2">Altération d’état</h2>
<p class="rang">${pastille(FEU, contenu.brulure[0].nom)}</p>
</section>
<section class="bloc">
<h2 class="t2">Sorts<span class="compte-rond">${contenu.nbSortsFeu.reduce((n, x) => n + x.n, 0)}</span></h2>
${tableauNpm(1, SORTS.filter((s) => s.niveau === 1), 'Boule de feu')}
${tableauNpm(2, SORTS.filter((s) => s.niveau === 2))}
</section>`);
};

// ---------- Écran : planche des gabarits ----------
const specimen = (nom, corps, large = false) => `<section class="specimen${large ? ' specimen--large' : ''}"><h2 class="specimen__nom">${nom}</h2>${corps}</section>`;
const nuance = (nom, c, detail = c) => `<div class="nuance"><i style="--c:${c}"></i>${nom}<span>${detail}</span></div>`;
const planche = (I) => coquille(I, null, `
<header><h1 class="t1">Gabarits</h1><p class="accroche">Chaque élément du site est dessiné une fois, ici, et réemployé partout.</p></header>
<div class="planche">
${specimen('Couleurs de l’identité', `<div class="nuancier">${I.couleurs.map(([n, c]) => nuance(n, c)).join('')}</div>`, true)}
${specimen('Couleurs des règles, inchangées : les quinze magies', `<div class="nuancier">${MAGIES.map((m) => nuance(m.nom, m.c)).join('')}</div>`, true)}
${specimen('Titres et texte', `<div class="echelle"><p class="t1">Magie du Feu</p><p class="t2">Par où commencer ?</p><p class="t3">Niveau de Puissance Magique 1</p><p>${typo(contenu.pageFeu.resume)}</p><p class="carte__texte">${I.polices}</p></div>`)}
<div class="colonne">${specimen('Boutons', `<p class="rang"><a class="bouton bouton--principal" href="#">Découvrir Maverick</a><a class="bouton" href="#">Créer un personnage</a></p><p class="rang"><a class="bouton bouton--discord" href="#">Connexion via Discord</a><a class="bouton" href="#" aria-disabled="true">Enregistrer</a></p>`)
}${specimen('Jauges', `<div class="pile">${ATTRIBUTS.map((a, i) => `<div class="jauge ${a.cls}">${a.nom}<div class="jauge__piste"><div class="jauge__barre" style="width:${[72, 38, 86][i]}%"></div></div></div>`).join('')}</div>`)}</div>
${specimen('Pastilles', `<p class="rang">${['Feu', 'Eau', 'Glace', 'Vent', 'Foudre', 'Ombre'].map((n) => pastille(MAGIES.find((m) => m.nom === n))).join('')}</p><p class="rang">${CATEGORIES.map((c) => pastille(c)).join('')}</p>`)}
${specimen('Étiquettes et bonus de maîtrise', `<p class="rang">${['attaque', 'entrave', 'soin', 'amplification', 'protection', 'invocation'].map((t) => etiquette({ type: t, libelle: t[0].toUpperCase() + t.slice(1) })).join('')}</p><p class="rang"><span class="nm">+1d6/NM</span><span class="nm">-1/NM</span><span class="mode">IC pour 3 NM</span><span class="mode">Imparable</span></p>`)}
${specimen('Onglets', `<div class="onglets" role="tablist"><a class="onglet" role="tab" aria-selected="true" href="#">Mécaniques générales</a><a class="onglet" role="tab" aria-selected="false" href="#">Les combats</a><a class="onglet" role="tab" aria-selected="false" href="#">Exploration</a></div>`, true)}
${specimen('Tableau', tableauNpm(1, SORTS.slice(0, 3)), true)}
${specimen('Carte', `<ul class="cartes">${carte(CARTES[1])}</ul>`)}
${specimen('Encart et avertissement', `<div class="pile"><article class="encart"><h3 class="t3">Notre prochaine rencontre IRL</h3><p>Aucune rencontre annoncée pour le moment.</p></article><div class="encart encart--alerte" role="note"><p><strong>Serveur de dev.</strong> Consultez l’onglet Mise à jour pour lister les modifications en cours.</p></div></div>`)}
${specimen('Infobulle', bulleBrulure())}
${specimen('Champs', `<div class="pile"><label class="champ">Recherche<input type="search" value="Boule de feu"></label><label class="champ">Magie<select><option>Feu</option>${MAGIES.filter((m) => m !== FEU).map((m) => `<option>${m.nom}</option>`).join('')}</select></label></div>`)}
${specimen('Bannière de page', `<header class="banniere ${FEU.cls}"><div class="banniere__sceau">${I.sceau(FEU)}</div><div class="banniere__texte"><p class="surtitre">Magie</p><p class="t1">Magie du Feu</p></div></header>`, true)}
</div>`);

// ---------- Fichiers ----------
const ECRANS = [['Accueil', accueil, 'Accueil'], ['Magie', magie, 'Page de magie'], ['Gabarits', planche, 'Gabarits']];
const base = readFileSync(join(ICI, 'base.css'), 'utf8');
const hauteursLues = existsSync(join(ICI, 'hauteurs.json')) ? JSON.parse(readFileSync(join(ICI, 'hauteurs.json'), 'utf8')) : {};
const L = 1360;
const boards = {}; const order = []; const notes = {};
mkdirSync(join(sortie, 'project'), { recursive: true });
mkdirSync(join(sortie, 'apercu'), { recursive: true });
const logoLocal = 'logo.webp';
copyFileSync(join(depot, 'client/public/logo.webp'), join(sortie, 'apercu', 'logo.webp'));
// Les hauteurs de chaque rangée (un écran) : la plus haute des quatre identités
const hauteurDe = (fichier) => hauteursLues[fichier] ?? 1600;
let y = 0;
ECRANS.forEach(([ecran, gabarit, titreEcran], rang) => {
  let plusHaute = 0;
  IDENTITES.forEach((I, col) => {
    const fichier = rang === 0 && col === 0 ? 'Main.dc.html' : `${I.fichier}-${ecran}.dc.html`;
    const titre = `${I.lettre}. ${I.nom} — ${titreEcran}`;
    const style = `body{margin:0}\n${base}\n${cssDesCouleurs}\n${kitsDe(I).map(cssDuKit).join('\n')}`;
    const corps = gabarit(I);
    const h = hauteurDe(fichier);
    const dc = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${titre}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="${I.fontes}">
<style>
${style}
</style>
</helmet>
${corps.replaceAll('__LOGO__', logoCanvas)}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${L},"height":${h}}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;
    writeFileSync(join(sortie, 'project', fichier), dc);
    writeFileSync(join(sortie, 'apercu', fichier.replace('.dc.html', '.html')), `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title><link rel="stylesheet" href="${I.fontes}"><style>${style}</style></head><body>${corps.replaceAll('__LOGO__', logoLocal)}</body></html>`);
    boards[fichier] = { x: col * (L + 80), y, w: L, h, title: titre, expand: 'fill' };
    order.push(fichier);
    plusHaute = Math.max(plusHaute, h);
    if (rang === 0) notes[`titre-${I.id}`] = { x: col * (L + 80), y: -300, text: `${I.lettre}. ${I.nom}`, kind: 'title1', maxW: L };
  });
  y += plusHaute + 160;
});
const canvas = { v: 3, createdOnFiles: { v: 1, at: process.env.MAINTENANT ?? '2026-12-14T03:00:00Z' }, title: 'Maverick Center — identités visuelles', launch: { view: 'canvas' }, pages: [], boards, order, notes, designSystems: [] };
writeFileSync(join(sortie, 'project', 'canvas.json'), JSON.stringify(canvas, null, 1));
console.log(order.join('\n'));

// ---------- Maquette transportable : un seul fichier, sans réseau, à envoyer tel quel ----------
// PORTABLE=braise,heures,vitrail,blason node build.mjs <dépôt> <contenu.json> <sortie>   → <sortie>/portable/maquette-maverick-center.html
// Polices (polices.mjs) et logo embarqués ; la première identité nommée s'affiche d'abord.
// PORTABLE_OPTIONS=<fichier.json> : { fichier, titre, notice } pour un autre nom de fichier, un autre sous-titre, une autre notice.
if (process.env.PORTABLE) {
  const choisies = process.env.PORTABLE.split(',').map((id) => {
    const I = IDENTITES.find((x) => x.id === id);
    if (!I) throw new Error(`identité inconnue : ${id}`);
    return I;
  });
  const options = process.env.PORTABLE_OPTIONS ? JSON.parse(readFileSync(process.env.PORTABLE_OPTIONS, 'utf8')) : {};
  const sousTitre = options.titre ?? 'maquette du nouveau visuel';
  const notice = options.notice ?? `${{ 2: 'Deux', 3: 'Trois', 4: 'Quatre' }[choisies.length] ?? choisies.length} pistes pour le nouveau visuel du site, sur les mêmes pages et le même contenu.`;
  const PAGES = [['accueil', 'Accueil', accueil], ['magie', 'Page de magie', magie], ['gabarits', 'Tous les éléments', planche]];
  const logo = `data:image/webp;base64,${readFileSync(join(depot, 'client/public/logo.webp')).toString('base64')}`;
  const police = (id) => readFileSync(join(ICI, 'polices', `${id}.css`), 'utf8');
  const radio = (groupe, id, coche) => `<input class="choix" type="radio" name="${groupe}" id="${id}"${coche ? ' checked' : ''}>`;
  const groupe = (nom, boutons, cle) => `<div class="barre__groupe barre__groupe--${cle}"><span class="barre__nom">${nom}</span><div class="barre__boutons">${boutons.map(([id, libelle]) => `<label for="${id}">${libelle}</label>`).join('')}</div></div>`;
  const ids = [...choisies.map((I) => `i-${I.id}`), ...PAGES.map(([p]) => `e-${p}`)];
  const reglesDesChoix = [
    ...ids.map((id) => `#${id}:checked ~ .barre label[for="${id}"]{color:#17181B;background:#EDEEF0}\n#${id}:focus-visible ~ .barre label[for="${id}"]{outline:2px solid #fff;outline-offset:2px}`),
    ...choisies.flatMap((I) => PAGES.map(([p]) => `#i-${I.id}:checked ~ #e-${p}:checked ~ .scene .vue--${I.id}-${p}{display:block}`)),
  ].join('\n');
  const vues = choisies.flatMap((I) => PAGES.map(([p, , gabarit]) => `<div class="vue vue--${I.id}-${p}">${gabarit(I).replaceAll('__LOGO__', logo)}</div>`)).join('\n');
  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Maverick Center — ${sousTitre}</title>
<link rel="icon" href="${logo}">
<style>
${uniques(choisies.map((I) => I.base ?? I.id)).map(police).join('')}
${base}
${cssDesCouleurs}
${uniques(choisies.flatMap(kitsDe)).map(cssDuKit).join('\n')}
${readFileSync(join(ICI, 'portable.css'), 'utf8')}
${reglesDesChoix}
</style>
</head>
<body>
${[...choisies.map((I, i) => radio('identite', `i-${I.id}`, i === 0)), ...PAGES.map(([p], i) => radio('page', `e-${p}`, i === 0))].join('\n')}
<header class="barre">
<p class="barre__titre">Maverick Center <span>— ${sousTitre}</span></p>
${groupe('Piste', choisies.map((I) => [`i-${I.id}`, `${I.lettre}. ${I.nom}`]), 'pistes')}
${groupe('Page', PAGES.map(([p, libelle]) => [`e-${p}`, libelle]), 'pages')}
</header>
<p class="notice">${notice} C’est une maquette : les liens sont inactifs.</p>
<div class="scene">
${vues}
</div>
<script>
// Une maquette : un lien sans destination ne doit pas renvoyer en haut de page.
document.addEventListener('click', (e) => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });
</script>
</body>
</html>
`;
  mkdirSync(join(sortie, 'portable'), { recursive: true });
  const fichier = join(sortie, 'portable', options.fichier ?? 'maquette-maverick-center.html');
  writeFileSync(fichier, html);
  console.log(`${fichier} : ${Math.round(html.length / 1024)} Ko`);
}
