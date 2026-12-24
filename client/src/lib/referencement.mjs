// Référencement par les moteurs de recherche (R476) : seul le build de production (SITE_MODE=prod) est indexable ; en test, en local et dans la version portable,
// toutes les pages sont en noindex et aucun sitemap n'est écrit. layouts/Base.astro écrit le titre, la canonique, l'Open Graph et le noindex ;
// astro.config.mjs appelle ecrireLeReferencement quand le site est construit : description des pages sans description propre, puis sitemap.xml.
// Ne sert qu'au build (node:fs) : aucun script de page ne l'importe.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const NOM_DU_SITE = 'Maverick JDR';
export const TITRE_DE_L_ACCUEIL = 'Maverick JDR : jeu de rôle high fantasy, règles et univers';
/** L'adresse publique du site, sans réglage à poser sur le serveur qui fabrique les pages ; SITE_URL la remplace. */
export const ADRESSE_PUBLIQUE = 'https://maverick-jdr.com';
const LONGUEUR_DE_LA_DESCRIPTION = 155;

export const adressePublique = (env) => env.SITE_URL || ADRESSE_PUBLIQUE;

// Les pages jamais indexées, par le début de leur adresse (sans le préfixe du site) : comptes, réglages, listes des personnages, outils, données, et les capacités.
const EXCLUES = ['profil', 'parametres', 'connexion', 'personnages', 'pretires', 'recherche', 'donnees', 'mise-a-jour', 'pages', 'debug', 'maintenance', '404', 'capacites'];

/** `chemin` : l'adresse de la page sans le préfixe du site (« races/orios/ », « » pour l'accueil). */
export const estExclue = (chemin) => EXCLUES.includes(chemin.split(/[/.]/)[0]);
export const estIndexable = (env, chemin) => env.SITE_MODE === 'prod' && env.INLINE_CSS !== '1' && !estExclue(chemin);

// Deux pages de types différents peuvent porter le même nom (une race et une classe, la fiche et sa règle, les deux glossaires) : le type le dit dans <title>,
// après une virgule (« (classe) » ne s'écrit nulle part, R232 (4)).
const PRECISIONS = [[/^races\/[^/]+\//, 'race'], [/^classes\/[^/]+\//, 'classe'], [/^regles\/[^/]+\//, 'règles']];

/** Le contenu de <title> (sans la marque [TEST] du site de dev). */
export function titreDOnglet(titre, chemin) {
  if (titre === 'Accueil') return TITRE_DE_L_ACCUEIL;
  const precision = PRECISIONS.find(([motif]) => motif.test(chemin))?.[1];
  const dit = precision && !titre.toLowerCase().includes(precision.replace(/s$/, ''));
  return `${titre}${dit ? `, ${precision}` : ''} — ${NOM_DU_SITE}`;
}

const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decoder = (texte) => texte.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (tout, nom) => {
  if (nom[0] !== '#') return ENTITES[nom] ?? tout;
  return String.fromCodePoint(parseInt(nom.slice(nom[1] === 'x' || nom[1] === 'X' ? 2 : 1), nom[1] === 'x' || nom[1] === 'X' ? 16 : 10));
});
const enAttribut = (texte) => texte.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SANS_FERMETURE = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// Ce qui n'est pas le texte de la page : scripts, dessins, menus et fils d'Ariane, titre principal, contrôles.
const SAUTEES = new Set(['svg', 'template', 'nav', 'h1', 'button', 'select', 'form', 'dialog', 'noscript', 'label', 'textarea']);
const EN_LIGNE = new Set(['a', 'abbr', 'b', 'strong', 'em', 'i', 'span', 'small', 'sup', 'sub', 'code', 'mark', 'u', 's', 'time', 'data', 'q', 'cite']);

const propre = (morceaux) => decoder(morceaux.join('')).replace(/\s+/g, ' ').trim();

/** Le texte du <main> d'une page construite : ses paragraphes et listes, à défaut (moins d'une phrase) tout son texte. */
function texteDuMain(html, sansFiche) {
  const debut = html.search(/<main[\s>]/);
  if (debut < 0) return '';
  // d'abord sans commentaires, styles ni scripts (leur texte contient des « < »), ni fil d'Ariane (un paragraphe discret à « › »)
  const main = html.slice(debut, html.lastIndexOf('</main>'))
    .replace(/<!--[\s\S]*?-->|<(style|script)[\s>][\s\S]*?<\/\1>/g, ' ')
    .replace(/<p class="muted[^"]*">(?:(?!<\/p>)[\s\S])*?›[\s\S]*?<\/p>/g, ' ')
    // ni le renvoi d'une page de mot-clé vers la recherche
    .replace(/<p class="guide-notion__recherche"[^>]*>[\s\S]*?<\/p>/g, ' ')
    .replace(sansFiche ? /<dl class="guide-notion__infos"[^>]*>[\s\S]*?<\/dl>/g : /(?!)/g, ' ');
  const pile = [];
  const tout = [];
  const paragraphes = [];
  const ajouter = (morceau) => {
    if (pile.some((e) => e.sautee)) return;
    tout.push(morceau);
    if (pile.some((e) => e.nom === 'p' || e.nom === 'li')) paragraphes.push(morceau);
  };
  for (const [jeton, fermante, nom, attributs] of main.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|[^<]+|</g)) {
    if (nom === undefined) {
      ajouter(jeton);
      continue;
    }
    const balise = nom.toLowerCase();
    if (!EN_LIGNE.has(balise)) ajouter(' ');
    if (fermante) {
      const i = pile.findLastIndex((e) => e.nom === balise);
      if (i >= 0) pile.length = i;
      if (!EN_LIGNE.has(balise)) ajouter(' ');
    } else if (!SANS_FERMETURE.has(balise) && !attributs.endsWith('/')) {
      const sansValeurs = attributs.replace(/"[^"]*"|'[^']*'/g, '""');
      const cachee = /\shidden(?=[\s=/]|$)/.test(sansValeurs) || /\saria-hidden="true"/.test(attributs);
      pile.push({ nom: balise, sautee: cachee || SAUTEES.has(balise) });
    }
  }
  const phrases = propre(paragraphes);
  return phrases.length >= 40 ? phrases : propre(tout);
}

/** La fiche « Type / Autres noms » d'un mot-clé n'est reprise que si la page n'a pas d'autre texte. */
export const texteDeLaPage = (html) => texteDuMain(html, true) || texteDuMain(html, false);

/** Le début d'un texte, coupé entre deux mots. */
export function couper(texte, longueur = LONGUEUR_DE_LA_DESCRIPTION) {
  if (texte.length <= longueur) return texte;
  const debut = texte.slice(0, longueur);
  const espace = debut.lastIndexOf(' ');
  return `${debut.slice(0, espace > 0 ? espace : longueur - 1).replace(/[\s,;:.(«\-–—]+$/, '')}…`;
}

// Astro écrit un attribut vide sans valeur (`content>`).
const VIDE = /(<meta (?:name="description"|property="og:description") content)(?:="")?(?=\s*\/?>)/g;

/** La page dont la description est vide (aucune description propre) reçoit le début de son texte ; sans texte, rien n'est inventé. */
export function avecDescription(html) {
  if (!html.match(VIDE)) return html;
  const description = couper(texteDeLaPage(html));
  return description ? html.replace(VIDE, (_, debut) => `${debut}="${enAttribut(description)}"`) : html;
}

/** L'adresse à mettre au sitemap pour une page construite à `adresse`, ou null : noindex, redirection, ou canonique d'une autre page. */
export function adresseAuSitemap(html, adresse) {
  const tete = html.slice(0, html.indexOf('</head>'));
  if (/<meta name="robots" content="noindex|<meta http-equiv="refresh"/i.test(tete)) return null;
  return tete.match(/<link rel="canonical" href="([^"]*)"/)?.[1] === adresse ? adresse : null;
}

export const sitemapXml = (adresses) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${adresses.map((a) => `<url><loc>${enAttribut(a)}</loc></url>`).join('\n')}
</urlset>
`;

/** Après le build : complète les descriptions de `dossier`, puis écrit son sitemap.xml (production seulement). */
export function ecrireLeReferencement(dossier, { env = process.env, base = '/' } = {}) {
  const adresses = [];
  const parcourir = (relatif) => {
    for (const entree of readdirSync(join(dossier, relatif), { withFileTypes: true })) {
      const chemin = relatif ? `${relatif}/${entree.name}` : entree.name;
      if (entree.isDirectory()) {
        if (chemin !== '_serveur' && chemin !== '_astro') parcourir(chemin);
      } else if (entree.name.endsWith('.html')) {
        const fichier = join(dossier, chemin);
        const html = readFileSync(fichier, 'utf8');
        const complet = avecDescription(html);
        if (complet !== html) writeFileSync(fichier, complet);
        if (entree.name !== 'index.html') continue;
        const page = base + chemin.slice(0, -'index.html'.length);
        const adresse = adresseAuSitemap(complet, new URL(page, adressePublique(env)).href);
        if (adresse) adresses.push(adresse);
      }
    }
  };
  parcourir('');
  if (env.SITE_MODE === 'prod' && env.INLINE_CSS !== '1') writeFileSync(join(dossier, 'sitemap.xml'), sitemapXml(adresses.sort()));
}
