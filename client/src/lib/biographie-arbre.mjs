// D'un arbre de nœuds (la zone de saisie de la biographie, ou le HTML d'un collage lu par DOMParser) aux blocs de lib/biographie.mjs (R476). Sans dépendance :
// seuls `nodeType`, `nodeName`, `childNodes`, `data` et `getAttribute` sont lus. Importé par scripts/fiche-biographie.mjs seul.
// Un collage depuis Word ou Google Docs garde titres, gras, italique, souligné et listes ; polices, couleurs, liens et images extérieures sont perdus : seule
// une image dont la figure porte l'empreinte d'une image de la fiche (`images`) est reprise.

const TITRES = Object.freeze({ H1: 1, H2: 1, H3: 2, H4: 2, H5: 2, H6: 2 });
const IGNORES = new Set(['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'HEAD', 'IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'SVG', 'NOSCRIPT', 'TEMPLATE', 'IMG', 'PICTURE', 'VIDEO', 'AUDIO', 'CANVAS', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA']);
const DE_BLOC = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'PRE', 'ADDRESS', 'DL', 'DT', 'DD', 'FIGCAPTION', 'BODY', 'FORM', 'CENTER']);
const ORDRE_DES_MARQUES = Object.freeze(['gras', 'italique', 'souligne']);

const attribut = (n, nom) => n.getAttribute?.(nom) ?? '';
const styleDe = (n) => attribut(n, 'style').toLowerCase();
const valeurDeStyle = (style, propriete) => new RegExp(`(?:^|;)\\s*${propriete}\\s*:\\s*([^;!]+)`).exec(style)?.[1].trim() ?? '';

/** Les marques d'un élément, à partir de celles de ses ancêtres : sa balise, puis son style (Google Docs met un `<b style="font-weight:normal">` autour de tout). */
function marquesDe(n, marques, dansUnLien) {
  const nom = n.nodeName.toUpperCase();
  const m = new Set(marques);
  if (nom === 'B' || nom === 'STRONG') m.add('gras');
  if (nom === 'I' || nom === 'EM') m.add('italique');
  if (nom === 'U' || nom === 'INS') m.add('souligne');
  const style = styleDe(n);
  if (!style) return m;
  const graisse = valeurDeStyle(style, 'font-weight');
  if (graisse) {
    if (graisse === 'bold' || graisse === 'bolder' || Number(graisse) >= 600) m.add('gras');
    else m.delete('gras');
  }
  const pente = valeurDeStyle(style, 'font-style');
  if (pente) {
    if (pente === 'italic' || pente === 'oblique') m.add('italique');
    else m.delete('italique');
  }
  const trait = `${valeurDeStyle(style, 'text-decoration')} ${valeurDeStyle(style, 'text-decoration-line')}`;
  if (trait.includes('underline') && !dansUnLien) m.add('souligne');
  if (/\bnone\b/.test(trait)) m.delete('souligne');
  return m;
}

const texteNettoye = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\uFEFF]/g, '').replace(/[ \t\r\n]+/g, ' ').replace(/\u00a0/g, ' ');

/** Des segments à plat ({ texte, marques } ou { saut }) au contenu imbriqué des blocs. */
function contenuDe(segments, restantes = ORDRE_DES_MARQUES) {
  const [marque, ...suite] = restantes;
  if (!marque) return segments.map((s) => (s.saut ? { type: 'saut' } : { type: 'texte', valeur: s.texte }));
  const sortie = [];
  for (let i = 0; i < segments.length;) {
    const oui = Boolean(segments[i].marques?.has(marque));
    let j = i + 1;
    while (j < segments.length && Boolean(segments[j].marques?.has(marque)) === oui) j += 1;
    const dedans = contenuDe(segments.slice(i, j), suite);
    if (oui) sortie.push({ type: marque, contenu: dedans });
    else sortie.push(...dedans);
    i = j;
  }
  return sortie;
}

const aDuTexte = (segments) => segments.some((s) => s.texte?.trim());

/** Le texte des nœuds que Word dit ignorer (la puce ou le numéro écrit en clair). */
const marqueurDeWord = (n) => {
  if (n.nodeType === 3) return '';
  if (/mso-list:\s*ignore/.test(styleDe(n))) return toutLeTexte(n);
  return [...n.childNodes].map(marqueurDeWord).join('');
};
const toutLeTexte = (n) => (n.nodeType === 3 ? n.data : [...(n.childNodes ?? [])].map(toutLeTexte).join(''));
const estUnElementDeListeDeWord = (n) => /mso-list:\s*l\d/.test(styleDe(n)) || /\bMsoList/.test(attribut(n, 'class'));

/**
 * Les blocs de `racine` (son contenu). `images` : les empreintes des images de la fiche, les seules reprises ; `titres` : le niveau de chaque balise de titre
 * (un `data-niveau` écrit l'emporte).
 */
export function blocsDeLArbre(racine, { images = new Set(), titres = TITRES } = {}) {
  const blocs = [];
  let ligne = [];   // le paragraphe en cours, fait de texte et de balises sans bloc
  const clore = () => {
    if (aDuTexte(ligne)) blocs.push({ type: 'paragraphe', contenu: contenuDe(ligne) });
    ligne = [];
  };
  const image = (n) => {
    const ref = attribut(n, 'data-bio-ref');
    if (!ref || !images.has(ref)) return false;
    clore();
    blocs.push({ type: 'image', ref, position: attribut(n, 'data-position') || 'centre', taille: attribut(n, 'data-taille') || 'moyenne' });
    return true;
  };
  const ajouterALaListe = (ordonnee, segments) => {
    if (!aDuTexte(segments)) return;
    const element = contenuDe(segments);
    const dernier = blocs.at(-1);
    if (dernier?.type === 'liste' && dernier.ordonnee === ordonnee) dernier.elements.push(element);
    else blocs.push({ type: 'liste', ordonnee, elements: [element] });
  };

  /** Le contenu d'un élément à plat (titre, élément de liste, citation) : ses blocs intérieurs deviennent des sauts de ligne. */
  function segmentsDe(n, marques, dansUnLien, sortie = [], sansListes = false) {
    for (const x of n.childNodes) {
      if (x.nodeType === 3) {
        const texte = texteNettoye(x.data);
        if (texte) sortie.push({ texte, marques });
        continue;
      }
      if (x.nodeType !== 1) continue;
      const nom = x.nodeName.toUpperCase();
      if (IGNORES.has(nom) || /mso-list:\s*ignore/.test(styleDe(x)) || attribut(x, 'data-bio-ref')) continue;
      if (sansListes && (nom === 'UL' || nom === 'OL')) continue;
      if (nom === 'BR') {
        sortie.push({ saut: true });
        continue;
      }
      const bloc = DE_BLOC.has(nom) || nom === 'LI' || nom === 'UL' || nom === 'OL' || nom === 'BLOCKQUOTE' || Object.hasOwn(TITRES, nom);
      if (bloc && aDuTexte(sortie) && !sortie.at(-1).saut) sortie.push({ saut: true });
      segmentsDe(x, marquesDe(x, marques, dansUnLien), dansUnLien || nom === 'A', sortie, sansListes);
      if (bloc && aDuTexte(sortie) && !sortie.at(-1).saut) sortie.push({ saut: true });
    }
    return sortie;
  }
  const rogner = (segments) => {
    while (segments.length && (segments.at(-1).saut || !segments.at(-1).texte.trim())) segments.pop();
    while (segments.length && (segments[0].saut || !segments[0].texte.trim())) segments.shift();
    return segments;
  };

  function liste(n, ordonnee) {
    for (const x of n.childNodes) {
      if (x.nodeType !== 1) continue;
      const nom = x.nodeName.toUpperCase();
      if (nom === 'UL' || nom === 'OL') liste(x, nom === 'OL');
      else {
        ajouterALaListe(ordonnee, rogner(segmentsDe(x, marquesDe(x, new Set(), false), false, [], true)));
        for (const y of x.childNodes) if (y.nodeType === 1 && /^(UL|OL)$/i.test(y.nodeName)) liste(y, y.nodeName.toUpperCase() === 'OL');
      }
    }
  }

  function visiter(n, marques, dansUnLien) {
    if (n.nodeType === 3) {
      const texte = texteNettoye(n.data);
      if (texte) ligne.push({ texte, marques });
      return;
    }
    if (n.nodeType !== 1) return;
    const nom = n.nodeName.toUpperCase();
    if (attribut(n, 'data-bio-ref')) {
      image(n);
      return;
    }
    if (IGNORES.has(nom) || /mso-list:\s*ignore/.test(styleDe(n))) return;
    if (nom === 'BR') {
      if (aDuTexte(ligne)) ligne.push({ saut: true });
      return;
    }
    if (nom === 'HR') {
      clore();
      blocs.push({ type: 'separation' });
      return;
    }
    const classe = attribut(n, 'class');
    const niveau = Number(attribut(n, 'data-niveau')) || titres[nom] || (/\bMsoTitle\b/.test(classe) ? 1 : /\bMsoSubtitle\b/.test(classe) ? 2 : 0);
    if (niveau) {
      clore();
      // un titre est déjà gras : la marque n'y est pas reprise
      const segments = rogner(segmentsDe(n, new Set(), dansUnLien)).map((s) => (s.saut ? { texte: ' ', marques: new Set() } : { ...s, marques: new Set([...s.marques].filter((m) => m !== 'gras')) }));
      if (aDuTexte(segments)) blocs.push({ type: 'titre', niveau: niveau === 1 ? 1 : 2, contenu: contenuDe(segments) });
      return;
    }
    if (nom === 'UL' || nom === 'OL') {
      clore();
      liste(n, nom === 'OL');
      return;
    }
    if (nom === 'LI' || (DE_BLOC.has(nom) && estUnElementDeListeDeWord(n))) {
      clore();
      ajouterALaListe(/^\s*\(?(\d+|[a-z])[.)]/i.test(marqueurDeWord(n)), rogner(segmentsDe(n, marquesDe(n, marques, dansUnLien), dansUnLien)));
      return;
    }
    if (nom === 'BLOCKQUOTE') {
      clore();
      const segments = rogner(segmentsDe(n, marquesDe(n, marques, dansUnLien), dansUnLien));
      if (aDuTexte(segments)) blocs.push({ type: 'citation', contenu: contenuDe(segments) });
      return;
    }
    const bloc = DE_BLOC.has(nom) || nom === 'FIGURE';
    if (bloc) clore();
    const dessous = marquesDe(n, marques, dansUnLien);
    for (const x of n.childNodes) visiter(x, dessous, dansUnLien || nom === 'A');
    if (bloc) clore();
  }

  for (const n of racine.childNodes) visiter(n, new Set(), false);
  clore();
  return blocs;
}

/** Les blocs d'un texte brut collé : chaque ligne un paragraphe, sans rien interpréter. */
export function blocsDuTexteBrut(texte) {
  return String(texte ?? '').split(/\r\n?|\n/)
    .map((l) => texteNettoye(l).trim())
    .filter(Boolean)
    .map((l) => ({ type: 'paragraphe', contenu: [{ type: 'texte', valeur: l }] }));
}
