// Les cartes du bestiaire chargées à la demande (demande du propriétaire : « ne charger que la liste et changer la carte du monstre qu'à l'affichage de
// sa carte et à la sélection ») : la page /bestiaire/ n'écrit de chaque carte qu'une coquille (même identifiant, même classe `bcarte`), dont le contenu
// est un fichier à part, publié au build (pages/bestiaire/cartes/) et demandé par src/scripts/bestiaire.mjs à la première ouverture. Le texte des cartes,
// sur lequel porte la recherche, est un autre fichier, demandé à la première recherche. Module pur, côté build seulement (aucun script de page ne
// l'importe). La version portable (tools/build-artifact.mjs : des fichiers, sans requête garantie) garde les cartes entières dans la page.
import { htmlAvecMotsCles, pageAvecMotsCles } from './mots-cles-balises.mjs';

const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const e = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ENTITES[c]);

export const DOSSIER_DES_CARTES = 'bestiaire/cartes/';
/** L'adresse (sans la base du site) du contenu de la carte d'ancre `ancre` (`carte-<ancre>`). */
export const cheminDuFragment = (ancre) => `${DOSSIER_DES_CARTES}${ancre}.json`;
/** L'adresse (sans la base du site) du texte des cartes, pour la recherche. */
export const CHEMIN_DE_LA_RECHERCHE = `${DOSSIER_DES_CARTES}recherche.json`;

/**
 * La coquille d'une carte : `classe` de son `article`, `ancre`, `nom`, `fragment` (l'adresse de son contenu), `page` (sans JavaScript, le lien mène à une
 * page : celle du monstre, celle de la créature) et, pour une fiche, `categories` ({ id de carte: catégorie }, que le mode modification compare).
 */
export function htmlDeCoquille({ classe = 'bcarte', ancre, nom, fragment, page = null, categories = null }) {
  return (
    `<article class="${e(classe)}" id="carte-${e(ancre)}" aria-label="${e(nom)}" data-carte="${e(ancre)}" data-fragment="${e(fragment)}"`
    + `${categories ? ` data-ed-categories="${e(JSON.stringify(categories))}"` : ''}>`
    + `${page ? `<p class="bcarte__sans-js"><a href="${e(page)}">${e(nom)}</a></p>` : ''}</article>`
  );
}

/** { id de carte: catégorie } des cartes d'une fiche (lib/bestiaire-fiches.mjs). */
export const categoriesDeLaFiche = (fiche) =>
  Object.fromEntries(fiche.sousFiches.flatMap((s) => s.variantes.map((v) => [v.id, v.carte.categorie])));

/** Le fichier d'une carte : son HTML, ses mots-clés rendus et leurs bulles à la suite, comme le middleware le fait d'une page. */
export const fragmentDeCarte = (html, vocabulaire, { base = '/' } = {}) => ({ html: pageAvecMotsCles(html, vocabulaire, { base }) });

const NOMMEES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decoder = (t) =>
  t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, c) => {
    if (c[0] !== '#') return NOMMEES[c.toLowerCase()] ?? tout;
    return String.fromCodePoint(c[1] === 'x' || c[1] === 'X' ? parseInt(c.slice(2), 16) : Number(c.slice(1)));
  });
const VIDES = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** Une balise (nom et attributs, guillemets compris), un commentaire, ou du texte. */
const JETON = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s"'=<>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>|[^<]+|</g;

/**
 * Le texte d'une carte que cherche la recherche : celui de son HTML (textContent) sans ce qui nomme d'autres créatures ou d'autres cartes
 * (`data-hors-recherche`), comme src/scripts/bestiaire.mjs#texteDeCarte le lit d'une carte chargée.
 */
export function texteDeRecherche(html) {
  let sortie = '';
  const pile = []; // { nom, hors }
  let hors = 0;
  for (const m of String(html).matchAll(JETON)) {
    const [jeton, fin, nomBrut, attributs, seule] = m;
    if (jeton.startsWith('<!--')) continue;
    if (!nomBrut) {
      if (!hors) sortie += decoder(jeton);
      continue;
    }
    const nom = nomBrut.toLowerCase();
    if (fin) {
      const k = pile.map((x) => x.nom).lastIndexOf(nom);
      if (k >= 0) for (const x of pile.splice(k)) if (x.hors) hors -= 1;
      continue;
    }
    if (seule || VIDES.has(nom)) continue;
    // l'attribut lui-même, pas son nom cité dans la valeur d'un autre
    const h = attributs.replace(/"[^"]*"|'[^']*'/g, '""').split(/[\s=]+/).includes('data-hors-recherche');
    if (h) hors += 1;
    pile.push({ nom, hors: h });
  }
  return sortie;
}

/** Le fichier de la recherche : { identifiant de carte: son texte }, ses mots-clés rendus. `cartes` : [{ ancre, html }]. */
export const indexDeRecherche = (cartes, vocabulaire) =>
  Object.fromEntries(cartes.map((c) => [`carte-${c.ancre}`, texteDeRecherche(htmlAvecMotsCles(c.html, vocabulaire).html)]));
