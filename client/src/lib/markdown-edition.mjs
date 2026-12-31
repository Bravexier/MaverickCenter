// Éditeur visuel du guide (site de dev, src/scripts/edition/guide.mjs) : le texte d'une page se modifie en place (texte, liens, mise en page, tableaux
// et couleur de leurs cases : demande du propriétaire), puis cet HTML est réécrit en Markdown, le format des pages (page.corps_md).
// Ici, sans dépendance navigateur ni Astro (dépendances : lib/mots-cles-balises.mjs, lib/ancres-figees.mjs, lib/icones.mjs) : un arbre simple { type: 'texte', valeur }
// | { type: 'element', nom, attributs, enfants } (le script le tire du DOM, les tests d'un HTML analysé) → Markdown, dans les écritures du site : liens [[cible|texte]] (attribut
// data-cible posé par lib/wikilinks.mjs), tableaux GFM, couleur de case « {couleur:vert} » en tête de case (lib/markdown-couleurs.mjs), mots-clés du
// glossaire (lib/mots-cles-balises.mjs : un `strong.mot-cle` (ou `a.mot-cle`, un mot-clé à adresse) redevient sa balise avec le texte qu'il montre, « {{id|texte}} » — le service la ramène à
// « {{id}} » quand ce texte est le libellé du mot-clé, la forme canonique d'un texte mis en forme —, le mode complet `span.mot-cle-definition` « {{id:}} »,
// « | » échappé dans une case de tableau), ancre figée d'un intertitre « {#ancre} » (`data-ancre-figee`, lib/ancres-figees.mjs).
// test/markdown-edition.test.mjs rejoue l'aller-retour Markdown → HTML → Markdown → HTML sur toutes les pages du guide : le rendu ne change pas.
import { ANCRE_FIGEE } from './ancres-figees.mjs';
import { classeDeLaCouleurEcrite, classesDeCase, COULEURS_DE_CASE, lireLaCouleurEcrite, marqueDeLaCouleur } from './couleurs-ecrites.mjs';
import { ICONES } from './icones.mjs';
import { echapperDebutDeLigne, lireUneBalise } from './mots-cles-balises.mjs';
import { htmlDuGroupe, MARQUE_D_OUVERTURE, MARQUE_DE_FERMETURE, NIVEAU_DES_ONGLETS } from './onglets-groupe.mjs';

/**
 * Les sept noms de couleur de case d'avant (lib/couleurs-ecrites.mjs, qui les garde : le navigateur reçoit ce module, aucune couleur ici) ; une case ou un
 * onglet peut maintenant porter toute couleur d'un mot-clé du glossaire (« famille:id », « #rrggbb »).
 */
export { COULEURS_DE_CASE };

/**
 * La classe de la palette d'une couleur écrite (« vert » → « couleur-case-vert », « alignement:loyal-bon » → « couleur-alignement-loyal-bon », « #rrggbb » →
 * « couleur-ecrite-rrggbb » : lib/couleurs-ecrites.mjs), ou null si elle n'est pas lisible. Posée avec `data-couleur` par le plugin remark
 * (lib/markdown-couleurs.mjs), l'aperçu assaini (htmlSur) et l'éditeur du guide (scripts/edition/guide.mjs, par classList) ; le Markdown ne l'écrit
 * jamais : versMarkdown ne relit que `data-couleur`.
 */
export const classeDeCouleurDeCase = classeDeLaCouleurEcrite;

const BLOCS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'pre', 'hr', 'table', 'section', 'article', 'figure']);
const IGNORES = new Set(['script', 'style', 'button', 'select', 'textarea', 'input', 'colgroup']);

const attribut = (n, nom) => n.attributs?.[nom] ?? null;
const classes = (n) => String(attribut(n, 'class') ?? '').split(/\s+/).filter(Boolean);
const estElement = (n) => n?.type === 'element';
const estBloc = (n) => estElement(n) && BLOCS.has(n.nom);
const ignore = (n) => estElement(n) && (IGNORES.has(n.nom) || attribut(n, 'data-ed-ignorer') !== null);
const ID_DE_MOT_CLE = /^[a-z0-9-]+$/;
// un mot-clé rendu : `strong.mot-cle`, ou `a.mot-cle` quand il a une adresse (migration 0098 : lib/mots-cles-balises.mjs#htmlDeLaBalise)
const estUnMotCle = (n) => (n.nom === 'strong' || n.nom === 'b' || n.nom === 'a') && classes(n).includes('mot-cle') && ID_DE_MOT_CLE.test(attribut(n, 'data-mot-cle') ?? '');
/** La classe de la couleur d'un mot-clé rendu (lib/mots-cles-liens.mjs#classeDuMotCle), gardée par l'aperçu ; null sans elle. */
const classeDeCouleur = (n) => classes(n).find((c) => /^couleur-[a-z0-9]+(?:-[a-z0-9]+)+$/.test(c)) ?? null;
const estUneDefinition = (n) => n.nom === 'span' && classes(n).includes('mot-cle-definition') && ID_DE_MOT_CLE.test(attribut(n, 'data-mot-cle') ?? '');

/**
 * La balise d'un mot-clé rendu (`strong.mot-cle`, lib/mots-cles-balises.mjs#htmlDeLaBalise) : celle de `data-balise` tant que son texte n'a pas changé,
 * sinon « {{id|texte}} » ; rien si son texte a été effacé. Le texte est échappé comme le reste du Markdown, son séparateur « \| » dans une case.
 */
function baliseDuMotCle(n, o) {
  const id = attribut(n, 'data-mot-cle');
  const texte = texteBrut(n).replace(/\s+/g, ' ').trim().replace(/[{}]/g, '');
  if (!texte) return '';
  const b = lireUneBalise(attribut(n, 'data-balise') ?? '');
  const separateur = o.tableau ? '\\|' : '|';
  const ref = b && b.texte !== null && b.texte === texte && !b.complet ? b.ref : id;
  // sans texte écrit, la balise montrait le libellé : il est écrit tel qu'affiché, et le service en refait « {{id}} » (le texte est le libellé)
  return `{{${ref}${separateur}${echapperTexte(texte, o)}}}`;
}

/**
 * La balise écrite d'un mot-clé rendu (`strong.mot-cle`, `span.mot-cle-definition`), telle que le Markdown la garde : « {{id}} » ou « {{id|texte}} »
 * d'après `data-balise` (son texte lu sans le vocabulaire : celui qui est écrit, jamais le libellé affiché), « {{id:}} » pour le mode complet ; sans
 * `data-balise`, « {{id|texte affiché}} » ; null pour un autre nœud. L'éditeur en place la montre en texte (src/scripts/edition/texte-en-place.mjs) :
 * echapperTexte n'échappe pas les accolades, versMarkdown la relit donc telle qu'elle est écrite (« | » échappé dans une case de tableau).
 */
export function baliseEcrite(n) {
  if (!estElement(n) || !(estUnMotCle(n) || estUneDefinition(n))) return null;
  const id = attribut(n, 'data-mot-cle');
  if (estUneDefinition(n)) return `{{${id}:}}`;
  const b = lireUneBalise(attribut(n, 'data-balise') ?? '');
  const texte = b && !b.complet ? b.texte : texteBrut(n).replace(/\s+/g, ' ').trim().replace(/[{}]/g, '') || null;
  return texte === null ? `{{${id}}}` : `{{${id}|${texte}}}`;
}

/**
 * Échappe un texte pour du Markdown en ligne : rien de ce qu'on a écrit ne devient une mise en forme, un lien Markdown ou une balise HTML. Exceptions
 * voulues : « [[Page]] » tapé dans le texte reste un lien du wiki (lib/wikilinks.mjs lit le texte, échappé ou non : il n'y a pas d'autre écriture), et
 * une balise du glossaire « {{…}} » reste une balise (les accolades ne sont pas échappées : l'éditeur en place les montre telles qu'écrites).
 */
export function echapperTexte(texte, { tableau = false } = {}) {
  let t = String(texte).replace(/([\\`*_[\]])/g, '\\$1').replace(/<(?=[a-zA-Z/!?])/g, '\\<');
  t = t.replace(/\\\[\\\[((?:(?!\\\]\\\]).)+?)\\\]\\\]/g, (_, cible) => `[[${cible.replace(/\\([[\]])/g, '$1')}]]`);
  if (tableau) t = t.replace(/\|/g, '\\|');
  return t;
}


/** Le texte en ligne d'une suite de nœuds (gras, italique, code, liens, sauts de ligne) ; `tableau` : dans une case. */
function enLigne(noeuds, o = {}) {
  let sortie = '';
  for (const n of noeuds) {
    if (n.type === 'texte') {
      sortie += echapperTexte(n.valeur.replace(/\s+/g, ' '), o);
      continue;
    }
    if (!estElement(n) || ignore(n)) continue;
    const dedans = () => enLigne(n.enfants ?? [], o);
    if (estUnMotCle(n)) {
      sortie += baliseDuMotCle(n, o);
      continue;
    }
    if (estUneDefinition(n)) {
      // le mode complet : la définition vient du glossaire, rien de son texte n'est écrit dans la page
      sortie += `{{${attribut(n, 'data-mot-cle')}:}}`;
      continue;
    }
    switch (n.nom) {
      case 'strong':
      case 'b': {
        const t = dedans();
        sortie += t.trim() ? `**${t}**` : t;
        break;
      }
      case 'em':
      case 'i': {
        const t = dedans();
        sortie += t.trim() ? `*${t}*` : t;
        break;
      }
      case 'del':
      case 's':
      case 'strike':
        sortie += `~~${dedans()}~~`;
        break;
      case 'code':
        sortie += `\`${texteBrut(n)}\``;
        break;
      case 'br':
        sortie += '<br>';
        break;
      case 'img':
        sortie += `![${echapperTexte(attribut(n, 'alt') ?? '')}](${attribut(n, 'src') ?? ''})`;
        break;
      case 'a':
      case 'span': {
        const cible = attribut(n, 'data-cible');
        if (n.nom === 'span' && classes(n).includes('montant') && attribut(n, 'data-montant') !== null) {
          // un montant décomposé en icônes (lib/monnaies.mjs#htmlDeMontant) : tel qu'écrit dans le Markdown
          sortie += attribut(n, 'data-montant');
        } else if (n.nom === 'span' && classes(n).includes('piece') && attribut(n, 'data-monnaie')) {
          // une monnaie en icône (lib/markdown-monnaies.mjs) : son abréviation telle qu'écrite dans le Markdown
          sortie += attribut(n, 'data-monnaie');
        } else if (cible !== null && classes(n).includes('wikilink')) {
          const libelle = texteBrut(n).replace(/\s+/g, ' ').trim();
          sortie += libelle === cible ? `[[${cible}]]` : `[[${cible}|${libelle}]]`;
        } else if (n.nom === 'a' && attribut(n, 'href')) {
          // l'adresse telle qu'écrite dans le Markdown quand le rendu l'a menée ailleurs (une ancienne adresse du guide : lib/guide.mjs#remarkAnciensLiensDuGuide)
          const ecrit = attribut(n, 'data-lien-ecrit');
          const href = ecrit !== null && LIEN_ECRIT.test(ecrit) ? ecrit : o.lienRelatif ? o.lienRelatif(attribut(n, 'href')) : attribut(n, 'href');
          const libelle = texteBrut(n);
          sortie += /^https?:\/\//.test(href) && libelle === href ? `<${href}>` : `[${dedans()}](${href})`;
        } else {
          // élément en ligne sans sens propre : son texte, en gras ou en italique si son style le dit (mise en forme du navigateur)
          const style = attribut(n, 'style') ?? '';
          let t = dedans();
          if (t.trim() && /font-style:\s*italic/.test(style)) t = `*${t}*`;
          if (t.trim() && /font-weight:\s*(bold|[6-9]00)/.test(style)) t = `**${t}**`;
          sortie += t;
        }
        break;
      }
      default:
        sortie += estBloc(n) ? ` ${dedans()} ` : dedans();
    }
  }
  return sortie;
}

/** Sans les sauts de ligne de bord : le navigateur en laisse dans un paragraphe ou une case vide (« <p><br></p> »), le rendu n'en montre aucun. */
const sansSautsDeBord = (t) => t.replace(/^(?:\s*<br>)+\s*/, '').replace(/(?:\s*<br>)+\s*$/, '');

/** Le texte d'un nœud, sans aucune mise en forme. */
export function texteBrut(n) {
  if (n.type === 'texte') return n.valeur;
  if (!estElement(n) || ignore(n)) return '';
  return (n.enfants ?? []).map(texteBrut).join('');
}

/** Coupe les enfants d'un élément en morceaux de blocs : une suite de nœuds en ligne forme un paragraphe implicite. */
function morceaux(enfants) {
  const sortie = [];
  let enCours = [];
  const fermer = () => {
    if (enCours.some((n) => (n.type === 'texte' ? n.valeur.trim() : !ignore(n)))) sortie.push({ type: 'element', nom: 'p', attributs: {}, enfants: enCours });
    enCours = [];
  };
  for (const n of enfants) {
    if (ignore(n)) continue;
    if (estBloc(n)) {
      fermer();
      sortie.push(n);
    } else enCours.push(n);
  }
  fermer();
  return sortie;
}

const alignement = (n) => {
  const a = attribut(n, 'align') ?? /text-align:\s*(left|center|right)/.exec(attribut(n, 'style') ?? '')?.[1] ?? null;
  return ['left', 'center', 'right'].includes(a) ? a : null;
};

function tableau(n, o) {
  const lignes = [];
  const parcourir = (e, dansEntete) => {
    for (const c of e.enfants ?? []) {
      if (!estElement(c)) continue;
      if (c.nom === 'thead') parcourir(c, true);
      else if (c.nom === 'tbody' || c.nom === 'tfoot') parcourir(c, false);
      else if (c.nom === 'tr') lignes.push({ entete: dansEntete || (c.enfants ?? []).filter(estElement).every((x) => x.nom === 'th') && lignes.length === 0, cases: (c.enfants ?? []).filter((x) => estElement(x) && (x.nom === 'td' || x.nom === 'th')) });
    }
  };
  parcourir(n, false);
  if (!lignes.length) return '';
  const largeur = Math.max(...lignes.map((l) => l.cases.length));
  const ecrireCase = (c) => {
    const couleur = attribut(c, 'data-couleur');
    const contenu = sansSautsDeBord(enLigne(c.enfants ?? [], { ...o, tableau: true }).trim());
    const marque = marqueDeLaCouleur(couleur);
    return `${marque ? `${marque} ` : ''}${contenu}`.trim();
  };
  const ligne = (cases) => `| ${Array.from({ length: largeur }, (_, i) => (cases[i] ? ecrireCase(cases[i]) : '')).join(' | ')} |`;
  const [tete, ...corps] = lignes[0].entete ? lignes : [{ cases: [] }, ...lignes];
  const aligns = Array.from({ length: largeur }, (_, i) => alignement(tete.cases[i] ?? corps[0]?.cases[i] ?? {}));
  const separateur = `| ${aligns.map((a) => (a === 'center' ? ':---:' : a === 'right' ? '---:' : a === 'left' ? ':---' : '---')).join(' | ')} |`;
  return [ligne(tete.cases), separateur, ...corps.map((l) => ligne(l.cases))].join('\n');
}

/** `alterne` : la liste suit une liste de même sorte ; elle change de marque (« * » au lieu de « - », « 1) » au lieu de « 1. »), sinon le Markdown n'en ferait qu'une. */
function liste(n, o, profondeur, alterne = false) {
  const ordonnee = n.nom === 'ol';
  let numero = Number(attribut(n, 'start') ?? 1) || 1;
  const items = (n.enfants ?? []).filter((c) => estElement(c) && c.nom === 'li');
  const lache = items.some((li) => (li.enfants ?? []).some((c) => estElement(c) && c.nom === 'p'));
  const sorties = items.map((li) => {
    const marque = ordonnee ? `${numero++}${alterne ? ')' : '.'} ` : alterne ? '* ' : '- ';
    const retrait = ' '.repeat(marque.length);
    const corps = blocs(li.enfants ?? [], o, profondeur + 1, { serre: !lache, marqueParente: ordonnee ? null : marque.trim() }).replace(/^\n+/, '');
    const [premiere = '', ...suite] = corps.split('\n');
    return `${marque}${premiere}${suite.map((l) => (l ? `\n${retrait}${l}` : '\n')).join('')}`;
  });
  return sorties.join(lache ? '\n\n' : '\n');
}

/** Le texte d'un onglet d'après sa barre (`nav`, ignorée de l'éditeur mais relue ici) : le libellé du lien qui mène au panneau `id`, ou ''. */
function libelleDeLaBarre(groupe, id) {
  const cherche = (n) => {
    if (!estElement(n)) return null;
    if (n.nom === 'a' && attribut(n, 'href') === `#${id}`) return texteBrut({ ...n, attributs: {} }).replace(/\s+/g, ' ').trim();
    for (const c of n.enfants ?? []) {
      const t = cherche(c);
      if (t !== null) return t;
    }
    return null;
  };
  for (const c of groupe.enfants ?? []) if (estElement(c) && c.nom === 'nav') return cherche(c) ?? '';
  return '';
}

/**
 * Un groupe d'onglets (`div[data-onglets-md]`, lib/markdown-onglets.mjs) réécrit « ::: onglets » … « ::: » : le texte au-dessus de la barre, puis, par
 * panneau (`section`), son intertitre en `###` avec sa marque de couleur `{couleur:…}` (attribut `data-couleur` du panneau) et son ancre figée, puis son
 * contenu. La barre est refaite par le rendu, jamais écrite ; un panneau dont l'intertitre a disparu (ou n'est plus le premier bloc) reprend le texte de son
 * lien de la barre, pour ne rien perdre. Un `###` du contenu s'écrit `####` (bloc).
 */
function groupeEnMarkdown(n, o, profondeur) {
  const enfants = (n.enfants ?? []).filter((c) => !ignore(c));
  const panneaux = enfants.filter((c) => estElement(c) && c.nom === 'section');
  const intro = enfants.filter((c) => !(estElement(c) && c.nom === 'section'));
  const parties = [];
  const avant = blocs(intro, o, profondeur);
  if (avant.trim()) parties.push(avant);
  for (const p of panneaux) {
    const marque = marqueDeLaCouleur(attribut(p, 'data-couleur'));
    const contenu = (p.enfants ?? []).filter((c) => !ignore(c));
    const premier = morceaux(contenu)[0];
    const titre = premier && estElement(premier) && /^h[1-6]$/.test(premier.nom) ? premier : null;
    const reste = titre ? contenu.slice(contenu.indexOf(titre) + 1) : contenu;
    let texte = titre ? sansSautsDeBord(enLigne(titre.enfants ?? [], o).trim()) : '';
    if (!texte) texte = echapperTexte(libelleDeLaBarre(n, attribut(p, 'id') ?? ''));
    const ancre = titre ? attribut(titre, 'data-ancre-figee') : null;
    const neuve = ancre && ANCRE_FIGEE.test(ancre) && !o.ancresEcrites.has(ancre);
    if (neuve) o.ancresEcrites.add(ancre);
    const ligne = `${'#'.repeat(NIVEAU_DES_ONGLETS)} ${marque ? `${marque} ` : ''}${texte}${neuve ? ` {#${ancre}}` : ''}`.trimEnd();
    const corps = blocs(reste, { ...o, dansUnOnglet: true }, profondeur);
    parties.push(corps.trim() ? `${ligne}\n\n${corps}` : ligne);
  }
  return [MARQUE_D_OUVERTURE, ...parties, MARQUE_DE_FERMETURE].join('\n\n');
}

function bloc(n, o, profondeur, alterne = false) {
  switch (n.nom) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6': {
      // une ancre figée (lib/ancres-figees.mjs, posée par remarkAncresFigees) se réécrit au bout de la ligne : renommer l'intertitre la garde. Une
      // seule fois par texte : un intertitre coupé en deux dans l'éditeur (le navigateur recopie les attributs sur la seconde moitié) la laisse à la première
      const ancre = attribut(n, 'data-ancre-figee');
      const neuve = ancre && ANCRE_FIGEE.test(ancre) && !o.ancresEcrites.has(ancre);
      if (neuve) o.ancresEcrites.add(ancre);
      const marque = neuve ? ` {#${ancre}}` : '';
      // dans un onglet, un `###` ouvrirait un autre onglet à la relecture : un sous-titre de même niveau s'écrit un cran plus bas
      const niveau = o.dansUnOnglet && n.nom === 'h3' ? NIVEAU_DES_ONGLETS + 1 : Number(n.nom[1]);
      return `${'#'.repeat(niveau)} ${sansSautsDeBord(enLigne(n.enfants ?? [], o).trim())}${marque}`;
    }
    case 'ul':
    case 'ol':
      return liste(n, o, profondeur, alterne);
    case 'blockquote':
      return blocs(n.enfants ?? [], o, profondeur).split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');
    case 'pre': {
      const code = (n.enfants ?? []).find((c) => estElement(c) && c.nom === 'code') ?? n;
      const langue = classes(code).find((c) => c.startsWith('language-'))?.slice(9) ?? '';
      return `\`\`\`${langue}\n${texteBrut(code).replace(/\n$/, '')}\n\`\`\``;
    }
    case 'hr':
      return '---';
    case 'table':
      return tableau(n, o);
    case 'p':
    case 'div':
    case 'section':
    case 'article':
    case 'figure': {
      if (n.nom === 'div' && attribut(n, 'data-onglets-md') !== null) return groupeEnMarkdown(n, o, profondeur);
      if (n.nom !== 'p' && (n.enfants ?? []).some(estBloc)) return blocs(n.enfants ?? [], o, profondeur);
      return sansSautsDeBord(enLigne(n.enfants ?? [], o).trim()).split('\n').map(echapperDebutDeLigne).join('\n');
    }
    default:
      return enLigne([n], o).trim();
  }
}

/**
 * `marqueParente` : la marque (« - » ou « * ») de l'item de liste à puces dont ces blocs sont le contenu. Un premier bloc qui est une liste à puces ou
 * un filet s'écrit sur la ligne de cette marque : il prend l'autre caractère, sinon une ligne faite de la même marque répétée (« - - - », « * * * »,
 * « - --- », par ex. une liste imbriquée à item vide) serait relue comme un filet <hr>, pas comme des listes.
 */
function blocs(enfants, o, profondeur = 0, { serre = false, marqueParente = null } = {}) {
  const sorties = [];
  let precedent = null;
  let alterne = false;
  for (const n of morceaux(enfants)) {
    const premier = sorties.length === 0 && marqueParente !== null && estElement(n);
    if (premier && n.nom === 'hr') {
      sorties.push(marqueParente === '-' ? '***' : '---');
      alterne = false;
      precedent = n;
      continue;
    }
    // deux listes de même sorte qui se suivent (« - » puis « * » dans une page du Codex) : la seconde prend l'autre marque ; la première liste à
    // puces d'un item à puces prend la marque que l'item n'a pas
    const suit = estElement(n) && (n.nom === 'ul' || n.nom === 'ol') && precedent?.nom === n.nom;
    const alt = premier && n.nom === 'ul' ? marqueParente === '-' : suit && !alterne;
    const t = bloc(n, o, profondeur, alt);
    if (t.trim() === '') continue;
    sorties.push(t);
    alterne = alt;
    precedent = n;
  }
  return sorties.join(serre ? '\n' : '\n\n');
}

/**
 * Le Markdown d'un contenu modifié (les enfants de l'élément qui le contient). `lienRelatif(href)` : réécrit une adresse du site (préfixe de
 * déploiement retiré, comme les liens Markdown du guide s'écrivent : « /races/ »).
 */
export function versMarkdown(enfants, { lienRelatif } = {}) {
  return `${blocs(enfants, { lienRelatif, ancresEcrites: new Set() }).replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

/** Un arbre simple d'après un nœud du DOM (navigateur) : texte, ou élément avec ses attributs et ses enfants. */
export function arbreDuDom(noeud) {
  if (noeud.nodeType === 3) return { type: 'texte', valeur: noeud.nodeValue };
  if (noeud.nodeType !== 1) return null;
  const attributs = {};
  for (const a of noeud.attributes) attributs[a.name] = a.value;
  return { type: 'element', nom: noeud.tagName.toLowerCase(), attributs, enfants: [...noeud.childNodes].map(arbreDuDom).filter(Boolean) };
}

const MARQUEUR = /^<!--\s*guide:([a-z-]+)\s*-->[ \t]*$/gm;

/**
 * Ce que l'éditeur du guide fait d'une ligne `page` en attente (GET /api/edition/en-attente/ : { creee, apercu? }) pour la page affichée, qui a
 * `morceaux` morceaux de texte : 'apercu' (l'aperçu envoyé avec la dernière modification, un HTML par morceau, se pose à leur place), 'perime' (le texte
 * a changé sans aperçu utilisable : il ne se modifie pas ici avant la reconstruction du site) ou null (rien à faire : aucun texte changé, ou une page
 * CRÉÉE sur le site de dev sans aperçu, que edition/nouvelles.mjs a dessinée depuis son texte actuel : son « À compléter. » se modifie en place).
 */
export function etatDeLApercu(enAttente, morceaux) {
  if (!enAttente || !('apercu' in enAttente)) return null;
  if (Array.isArray(enAttente.apercu)) return enAttente.apercu.length === morceaux ? 'apercu' : 'perime';
  return enAttente.creee ? null : 'perime';
}

/**
 * Ce que la page du guide montre du texte d'une ligne `page` en attente (`ligne.corps_md` : le texte actuel de la base) : 'apercu' (celui que le navigateur a
 * envoyé, etatDeLApercu), 'vivant' (le texte actuel, rendu dans le navigateur comme au build — lib/markdown-rendu.mjs — quand l'aperçu manque : texte fusionné
 * au rejeu, conflit résolu, lot ancien ; ou qu'il ne correspond plus aux morceaux de la page ; ou page créée sur le site de dev), 'perime' (aucun rendu
 * possible : le texte actuel ne se découpe pas comme la page, il s'affichera à la prochaine mise à jour) ou null (rien à faire : aucun texte changé).
 * `attente` : le texte d'attente d'un morceau que la page montre vide (`data-obj-attente`, le lore à écrire d'un objet légendaire) ; tant que le texte
 * actuel est ce texte, ou rien, il n'y a rien à poser, aperçu ou non.
 */
export function etatDuTexte(enAttente, morceaux, attente) {
  const actuel = enAttente?.ligne?.corps_md;
  if (attente !== undefined && typeof actuel === 'string' && ['', attente].includes(actuel.trim())) return null;
  const quoi = etatDeLApercu(enAttente, morceaux);
  if (quoi === 'apercu' || !enAttente || !('apercu' in enAttente)) return quoi;
  const corps = enAttente.ligne?.corps_md;
  const aligne = typeof corps === 'string' && decouperCorps(corps).filter((m) => m.visible).length === morceaux;
  return aligne ? 'vivant' : quoi;
}

/**
 * Le corps d'une page coupé en morceaux de texte et marqueurs de bloc, SANS rien perdre (contrairement à lib/guide.mjs#morceauxDuChapitre) :
 * [{ texte } | { marqueur, bloc }] ; leur concaténation redonne le corps. `visible` : un morceau de texte que la page affiche (non vide).
 */
export function decouperCorps(corps) {
  const sortie = [];
  let fin = 0;
  for (const m of corps.matchAll(MARQUEUR)) {
    sortie.push({ texte: corps.slice(fin, m.index) });
    sortie.push({ marqueur: m[0], bloc: m[1] });
    fin = m.index + m[0].length;
  }
  sortie.push({ texte: corps.slice(fin) });
  return sortie.map((m) => ('texte' in m ? { ...m, visible: m.texte.trim() !== '' } : m));
}

/**
 * Le corps réécrit : les morceaux de texte visibles reçoivent, dans l'ordre, le Markdown modifié donné pour eux (`null` : inchangé) ; les espaces qui
 * les entourent et les marqueurs de bloc restent.
 */
export function recomposerCorps(corps, nouveaux) {
  let i = 0;
  return decouperCorps(corps)
    .map((m) => {
      if ('marqueur' in m) return m.marqueur;
      if (!m.visible) return m.texte;
      const nouveau = nouveaux[i++];
      if (nouveau === null || nouveau === undefined) return m.texte;
      const avant = /^\s*/.exec(m.texte)[0];
      const apres = /\s*$/.exec(m.texte)[0];
      return `${avant}${nouveau.trim()}${apres}`;
    })
    .join('');
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// HTML assaini (aperçu d'une page modifiée, montré tant que la page construite ne l'a pas)
// ---------------------------------------------------------------------------------------------------------------------------------------------

const ECHAPPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const echapper = (t) => String(t).replace(/[&<>"]/g, (c) => ECHAPPE[c]);
/** Éléments gardés (nom en sortie) ; tout autre élément est remplacé par son contenu, ceux de IGNORES disparaissent. */
const GARDES = {
  p: 'p', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', h5: 'h5', h6: 'h6', ul: 'ul', ol: 'ol', li: 'li', blockquote: 'blockquote', pre: 'pre', code: 'code',
  hr: 'hr', table: 'table', thead: 'thead', tbody: 'tbody', tr: 'tr', th: 'th', td: 'td', strong: 'strong', b: 'strong', em: 'em', i: 'em', del: 'del',
  s: 'del', strike: 'del', br: 'br', a: 'a', span: 'span',
};
const VIDES = new Set(['hr', 'br']);
const ADRESSE_SURE = /^(https?:\/\/|\/(?!\/)|#|\.\.?\/)/i;
/** L'adresse écrite d'un lien du guide gardée au rendu (`data-lien-ecrit`) : une adresse du site depuis sa racine, rien d'autre. */
const LIEN_ECRIT = /^\/(?!\/)[^\s"<>()]*$/;

function attributsSurs(n, nom) {
  const a = [];
  const garder = (cle, valeur) => a.push(` ${cle}="${echapper(valeur)}"`);
  // un mot-clé du glossaire (lib/mots-cles-balises.mjs#htmlDeLaBalise) : sa classe, son id, sa balise et sa bulle (celle de la page), rien d'autre
  if (estUnMotCle(n) || estUneDefinition(n)) {
    const id = attribut(n, 'data-mot-cle');
    const couleur = classeDeCouleur(n);
    const classe = estUnMotCle(n) ? 'mot-cle' : 'mot-cle-definition';
    garder('class', couleur ? `${classe} ${couleur}` : classe);
    if (nom === 'a' && ADRESSE_SURE.test(attribut(n, 'href') ?? '')) garder('href', attribut(n, 'href'));
    garder('data-mot-cle', id);
    if (estUnMotCle(n) && attribut(n, 'data-bulle') === `mot-cle-${id}`) {
      garder('data-bulle', `mot-cle-${id}`);
      garder('aria-describedby', `mot-cle-${id}`);
      if (attribut(n, 'tabindex') === '0') garder('tabindex', '0');
    }
    if (lireUneBalise(attribut(n, 'data-balise') ?? '')) garder('data-balise', attribut(n, 'data-balise'));
    return a.join('');
  }
  if ((nom === 'strong' || nom === 'span' || nom === 'a') && ['mot-cle-definition__nom', 'mot-cle-definition__texte'].some((c) => classes(n).includes(c))) {
    garder('class', classes(n).includes('mot-cle-definition__nom') ? 'mot-cle-definition__nom' : 'mot-cle-definition__texte');
    if (nom === 'a' && ADRESSE_SURE.test(attribut(n, 'href') ?? '')) garder('href', attribut(n, 'href'));
    return a.join('');
  }
  if (/^h[1-6]$/.test(nom) && /^[a-z0-9-]+$/.test(attribut(n, 'id') ?? '')) garder('id', attribut(n, 'id'));
  // l'ancre figée d'un intertitre (lib/ancres-figees.mjs) : versMarkdown la réécrit en « {#ancre} »
  if (/^h[1-6]$/.test(nom) && ANCRE_FIGEE.test(attribut(n, 'data-ancre-figee') ?? '')) garder('data-ancre-figee', attribut(n, 'data-ancre-figee'));
  if (nom === 'ol' && /^\d+$/.test(attribut(n, 'start') ?? '')) garder('start', attribut(n, 'start'));
  if (nom === 'code') {
    const langue = classes(n).find((c) => /^language-[a-z0-9-]+$/.test(c));
    if (langue) garder('class', langue);
  }
  if (nom === 'td' || nom === 'th') {
    // la couleur d'une case : son nom, et la classe de la palette recalculée depuis lui (jamais celle reçue)
    const couleur = attribut(n, 'data-couleur');
    const lue = lireLaCouleurEcrite(couleur);
    if (lue) {
      garder('data-couleur', lue.valeur);
      garder('class', classesDeCase(lue.valeur).join(' '));
    }
    const align = alignement(n);
    if (align) garder('align', align);
  }
  if (nom === 'a' || nom === 'span') {
    const lien = classes(n).filter((c) => c === 'wikilink' || c === 'wikilink--missing');
    if (lien.length) garder('class', lien.join(' '));
    if (attribut(n, 'data-cible') !== null && lien.length) garder('data-cible', attribut(n, 'data-cible'));
    // le `title` d'un lien est dans `data-infobulle` sur la page (components/Infobulles.astro) : il redevient `title`
    const titre = attribut(n, 'title') ?? attribut(n, 'data-infobulle');
    if (titre !== null) garder('title', titre);
    // une monnaie en icône (lib/monnaies.mjs) : sa classe, son nom et son abréviation, rien d'autre
    // un montant décomposé (lib/monnaies.mjs#htmlDeMontant) : sa classe et son écriture d'origine
    if (nom === 'span' && classes(n).includes('montant') && attribut(n, 'data-montant') !== null) {
      garder('class', 'montant');
      garder('data-montant', attribut(n, 'data-montant'));
    }
    const piece = classes(n).find((c) => /^piece--(rf|ro|pp)$/.test(c));
    if (nom === 'span' && piece && /^(R[OoFf]|PP)$/.test(attribut(n, 'data-monnaie') ?? '')) {
      garder('class', `piece ${piece}`);
      garder('role', 'img');
      if (attribut(n, 'aria-label')) garder('aria-label', attribut(n, 'aria-label'));
      garder('data-monnaie', attribut(n, 'data-monnaie'));
    }
    // une autre icône du site (lib/icones.mjs : dégâts, magies ; un mot-clé la porte) : ses classes et son nom, recalculés d'après la liste, jamais reçus
    const autre = nom === 'span' ? ICONES.find((i) => i.famille !== 'monnaie' && i.classe.split(' ').every((c) => classes(n).includes(c))) : null;
    if (autre) {
      garder('class', autre.classe);
      garder('role', 'img');
      garder('aria-label', autre.libelle);
    }
  }
  if (nom === 'a' && ADRESSE_SURE.test(attribut(n, 'href') ?? '')) garder('href', attribut(n, 'href'));
  // l'adresse écrite d'un lien du guide (versMarkdown la relit) : l'aperçu la garde, une seconde modification ne la perd pas
  if (nom === 'a' && LIEN_ECRIT.test(attribut(n, 'data-lien-ecrit') ?? '')) garder('data-lien-ecrit', attribut(n, 'data-lien-ecrit'));
  return a.join('');
}

/**
 * Le HTML assaini d'un groupe d'onglets : la barre est refaite d'après les panneaux (elle est ignorée de l'éditeur, qui ne la tient pas à jour), les
 * identifiants, les couleurs et les classes recalculés (jamais repris du texte reçu), l'onglet ouvert gardé. Le même HTML que le rendu du site
 * (lib/onglets-groupe.mjs#htmlDuGroupe) : l'aperçu garde donc ses onglets, qui fonctionnent.
 */
function groupeSur(n) {
  const enfants = (n.enfants ?? []).filter((c) => !ignore(c));
  const panneaux = enfants.filter((c) => estElement(c) && c.nom === 'section');
  const intro = enfants.filter((c) => !(estElement(c) && c.nom === 'section'));
  const pris = new Set();
  const onglets = panneaux.map((p, i) => {
    const demande = attribut(p, 'id') ?? '';
    let id = /^[\p{L}\p{N}][\p{L}\p{N}-]*$/u.test(demande) ? demande : `onglet-${i + 1}`;
    for (let k = 2; pris.has(id); k++) id = `${demande || `onglet-${i + 1}`}-${k}`;
    pris.add(id);
    const lue = lireLaCouleurEcrite(attribut(p, 'data-couleur'));
    const titre = (p.enfants ?? []).find((c) => estElement(c) && /^h[1-6]$/.test(c.nom));
    const nom = (titre ? texteBrut(titre) : libelleDeLaBarre(n, demande)).replace(/\s+/g, ' ').trim();
    return { id, couleur: lue?.valeur ?? null, classe: lue?.classe ?? null, titre: nom || id, html: htmlSur(p.enfants ?? []), ouvert: classes(p).includes('is-active') };
  });
  if (!onglets.length) return htmlSur(intro);
  const ouverts = onglets.flatMap((o, i) => (o.ouvert ? [i] : []));
  return htmlDuGroupe({ intro: htmlSur(intro), onglets, actif: ouverts.length === 1 ? ouverts[0] : 0 });
}

/**
 * Le HTML d'un arbre (arbreDuDom) réduit à ce que le Markdown d'une page peut produire : titres, paragraphes, listes, citations, code, tableaux (couleur
 * et alignement des cases), gras, italique, barré, liens (adresses du site ou web seulement), liens du wiki. Aucun script, style, attribut
 * d'événement ni adresse « javascript: » ne passe : ce HTML vient d'un navigateur et sera montré à d'autres.
 */
export function htmlSur(enfants) {
  return enfants
    .map((n) => {
      if (n.type === 'texte') return echapper(n.valeur);
      if (!estElement(n) || ignore(n) || n.nom === 'img') return '';
      if (n.nom === 'div' && attribut(n, 'data-onglets-md') !== null) return groupeSur(n);
      const nom = GARDES[n.nom];
      if (!nom) return htmlSur(n.enfants ?? []);
      if (VIDES.has(nom)) return `<${nom}>`;
      return `<${nom}${attributsSurs(n, n.nom)}>${htmlSur(n.enfants ?? [])}</${nom}>`;
    })
    .join('');
}
