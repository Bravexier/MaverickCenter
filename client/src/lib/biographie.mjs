// La biographie d'une fiche (personnage.biographie, R476) : un Markdown restreint, lu, écrit et contrôlé ici, par la page /fiche/ comme par le service.
// Sans dépendance (navigateur, build et service) : rien du DOM ; la page rend les blocs de `lireBiographie` avec createElement et textContent, et écrit son
// texte avec `ecrireBiographie` depuis les mêmes blocs.
//
// Le format, et rien d'autre (ni lien, ni HTML, ni image d'une adresse extérieure) :
//   # Titre            ## Sous-titre                    (deux niveaux)
//   **gras**           _italique_        ++souligné++
//   - puce             1. numérotée                     (une ligne par élément)
//   > citation                                          (les lignes « > » qui se suivent : une citation)
//   ---                                                 (trait de séparation, seul sur sa ligne)
//   ![gauche moyenne](image:0123456789abcdef)           (seule sur sa ligne ; position, taille : voir POSITIONS et TAILLES)
// Une ligne vide sépare les blocs ; un retour à la ligne dans un paragraphe est gardé. `\` devant un signe de ponctuation le rend littéral.

/** Longueur maximale du texte enregistré, balisage et références d'images compris, en points de code comme `length()` de SQLite (CHECK de la base). */
export const BIOGRAPHIE_MAX = 6000;
/** Au plus tant d'images différentes citées par le texte (tenu par le service : SQL n'en dit rien). */
export const IMAGES_DE_BIOGRAPHIE_MAX = 4;
/** La data URL d'une image réduite, au plus (CHECK de personnage_biographie_image.image). */
export const IMAGE_DE_BIOGRAPHIE_MAX = 300_000;
/** Au plus tant d'images déposées pour une fiche, citées ou en attente de l'enregistrement du texte. */
export const IMAGES_EN_ATTENTE_MAX = 8;

export const POSITIONS = Object.freeze(['gauche', 'centre', 'droite']);
export const TAILLES = Object.freeze(['petite', 'moyenne', 'grande']);

const EMPREINTE = /^[0-9a-f]{16}$/;
const LIGNE_IMAGE = /^!\[([^\]\\]*)\]\(([^()\s]*)\)$/;
const PUCE = /^[-*] (.*)$/;
const NUMERO = /^\d{1,9}[.)] (.*)$/;
const TITRE = /^(#{1,2}) (.*)$/;
const SEPARATION = /^-{3,}$/;
const PONCTUATION = /[!-/:-@[-`{-~]/;
const MARQUES = Object.freeze({ gras: '**', italique: '_', souligne: '++' });

/** La forme enregistrée d'un texte reçu : fins de ligne `\n`, sans blancs autour ; null s'il est vide (la base refuse la chaîne vide). */
export function normaliserBiographie(texte) {
  const s = String(texte ?? '').replace(/\r\n?/g, '\n').replace(/^\s*\n/, '').trimEnd();
  return s === '' ? null : s;
}

/** La longueur comptée (points de code, comme SQLite). */
export const longueurDeBiographie = (texte) => [...String(texte ?? '')].length;

/** Les fragments refusés d'une ligne : HTML, lien, définition de référence, image ailleurs que seule sur sa ligne. `\x` ne compte pas. */
function refusDeLaLigne(ligne, problemes) {
  const nue = ligne.replace(/\\[!-/:-@[-`{-~]/g, '  ');
  if (/<[A-Za-z!/?]/.test(nue)) problemes.add('le HTML n’est pas permis (écrire « \\< » pour un chevron)');
  if (/!\[[^\]]*\]\(/.test(nue)) problemes.add('une image occupe seule sa ligne');
  else if (/\[[^\]]*\]\(|\[[^\]]*\]\[|^\s*\[[^\]]+\]:/.test(nue)) problemes.add('les liens ne sont pas permis');
}

/** Le texte d'une ligne en morceaux ; une marque sans sa fermeture reste du texte. */
function lireLigne(texte) {
  const pile = [{ type: null, contenu: [] }];
  const haut = () => pile[pile.length - 1];
  const pousser = (valeur) => {
    const c = haut().contenu;
    if (c.at(-1)?.type === 'texte') c.at(-1).valeur += valeur;
    else c.push({ type: 'texte', valeur });
  };
  const ouvert = (type) => pile.some((n) => n.type === type);
  const fermer = () => {
    const n = pile.pop();
    if (n.contenu.length) haut().contenu.push({ type: n.type, contenu: n.contenu });
    else pousser(MARQUES[n.type] + MARQUES[n.type]);
  };
  for (let i = 0; i < texte.length;) {
    const c = texte[i];
    if (c === '\\' && PONCTUATION.test(texte[i + 1] ?? '')) {
      pousser(texte[i + 1]);
      i += 2;
      continue;
    }
    if (c === '\n') {
      haut().contenu.push({ type: 'saut' });
      i += 1;
      continue;
    }
    let type = null;
    if (c === '_') type = 'italique';
    else if (texte.startsWith('**', i)) type = 'gras';
    else if (texte.startsWith('++', i)) type = 'souligne';
    if (!type) {
      pousser(c);
      i += 1;
      continue;
    }
    if (haut().type === type) fermer();
    else if (ouvert(type)) pousser(MARQUES[type]); // marques croisées : du texte
    else pile.push({ type, contenu: [] });
    i += MARQUES[type].length;
  }
  while (pile.length > 1) {
    const n = pile.pop();
    pousser(MARQUES[n.type]);
    for (const m of n.contenu) {
      if (m.type === 'texte') pousser(m.valeur);
      else haut().contenu.push(m);
    }
  }
  return pile[0].contenu;
}

/** La ligne d'une image : `{ ref, position, taille }`, ou le problème. */
function lireImage(options, cible) {
  const ref = cible.startsWith('image:') ? cible.slice('image:'.length) : null;
  if (ref === null || !EMPREINTE.test(ref)) return { probleme: 'seule une image déposée sur cette fiche est permise (jamais une adresse extérieure)' };
  const mots = options.trim().split(/\s+/).filter(Boolean);
  const [position = 'centre', taille = 'moyenne'] = mots;
  if (mots.length > 2 || !POSITIONS.includes(position) || !TAILLES.includes(taille)) {
    return { probleme: `position (${POSITIONS.join(', ')}) ou taille (${TAILLES.join(', ')}) d’image inconnue` };
  }
  return { bloc: { type: 'image', ref, position, taille } };
}

/**
 * Lit un texte : `{ blocs, problemes }`. Les blocs : { type: 'titre', niveau: 1|2, contenu }, { type: 'paragraphe', contenu },
 * { type: 'liste', ordonnee, elements: [contenu] }, { type: 'citation', contenu }, { type: 'separation' },
 * { type: 'image', ref, position, taille } ; un contenu est une liste de { type: 'texte', valeur } | { type: 'saut' } |
 * { type: 'gras'|'italique'|'souligne', contenu }. Ce qui sort du format est dit dans `problemes` (et reste du texte dans les blocs, rien n'est perdu à
 * l'écran). Une image refusée n'est pas un bloc.
 */
export function lireBiographie(texte) {
  const blocs = [];
  const problemes = new Set();
  const source = normaliserBiographie(texte);
  if (source === null) return { blocs, problemes: [] };
  if (/[\u0000-\u0008\u000B-\u001F\u007F]/.test(source)) problemes.add('un caractère de contrôle est refusé');
  let paragraphe = [];
  let citation = [];
  const clore = () => {
    if (paragraphe.length) blocs.push({ type: 'paragraphe', contenu: lireLigne(paragraphe.join('\n')) });
    if (citation.length) blocs.push({ type: 'citation', contenu: lireLigne(citation.join('\n')) });
    paragraphe = [];
    citation = [];
  };
  for (const brute of source.split('\n')) {
    const ligne = brute.trim();
    if (ligne === '') {
      clore();
      continue;
    }
    const image = LIGNE_IMAGE.exec(ligne);
    if (image) {
      clore();
      const { bloc, probleme } = lireImage(image[1], image[2]);
      if (bloc) blocs.push(bloc);
      else problemes.add(probleme);
      continue;
    }
    refusDeLaLigne(ligne, problemes);
    let m;
    if (ligne.startsWith('>')) {
      if (paragraphe.length) clore();
      citation.push(ligne.slice(ligne.startsWith('> ') ? 2 : 1));
    } else if (SEPARATION.test(ligne)) {
      clore();
      blocs.push({ type: 'separation' });
    } else if ((m = TITRE.exec(ligne))) {
      clore();
      blocs.push({ type: 'titre', niveau: m[1].length, contenu: lireLigne(m[2]) });
    } else if ((m = PUCE.exec(ligne) ?? NUMERO.exec(ligne))) {
      clore();
      const ordonnee = !PUCE.test(ligne);
      const dernier = blocs.at(-1);
      if (dernier?.type === 'liste' && dernier.ordonnee === ordonnee) dernier.elements.push(lireLigne(m[1]));
      else blocs.push({ type: 'liste', ordonnee, elements: [lireLigne(m[1])] });
    } else {
      if (citation.length) clore();
      paragraphe.push(ligne);
    }
  }
  clore();
  return { blocs, problemes: [...problemes] };
}

/** Un texte littéral, échappé pour être relu tel quel. */
function echapper(valeur) {
  // `+` seulement quand il pourrait former `++` (« +2 en force » s'écrit tel quel) ; les blancs d'un bord passent hors d'une marque (ecrireLigne) : un `+`
  // qu'eux seuls séparent du bord la toucherait
  return String(valeur).replace(/[\\*_[<]/g, '\\$&').replace(/\+(?=\+)|(?<=\+)\+|(?<=^\s*)\+|\+(?=\s*$)/g, '\\+');
}

/** Protège le début d'une ligne d'un paragraphe de ce qui en ferait un autre bloc. */
const protegerLeDebut = (ligne) => ligne
  .replace(/^(\s*)([#>-])/, '$1\\$2')
  .replace(/^(\s*\d{1,9})([.)])(?=\s)/, '$1\\$2');

/** `marques` : celles déjà ouvertes (une marque dans la même ne se répète pas) ; les blancs d'un bord passent hors de la marque. */
function ecrireLigne(contenu, marques = []) {
  return (contenu ?? []).map((n) => {
    if (n.type === 'texte') return echapper(String(n.valeur).replace(/\s*\n\s*/g, ' '));
    if (n.type === 'saut') return '\n';
    const marque = marques.includes(n.type) ? null : MARQUES[n.type];
    const dedans = ecrireLigne(n.contenu, [...marques, n.type]);
    if (!marque || !dedans.trim()) return dedans;
    const [, avant, corps, apres] = /^(\s*)([\s\S]*?)(\s*)$/.exec(dedans);
    return `${avant}${marque}${corps}${marque}${apres}`;
  }).join('');
}

/**
 * Le texte canonique des blocs de `lireBiographie` (la page les bâtit depuis sa zone de saisie) ; '' sans contenu. Le texte littéral est échappé : ce que
 * la page écrit passe toujours `controlerBiographie` (hors longueur et images).
 */
export function ecrireBiographie(blocs) {
  const sorties = [];
  for (const b of blocs ?? []) {
    if (b.type === 'separation') sorties.push('---');
    else if (b.type === 'image') sorties.push(`![${b.position} ${b.taille}](image:${b.ref})`);
    else if (b.type === 'liste') {
      const lignes = b.elements.map((e) => ecrireLigne(e).replace(/\n/g, ' ').trim()).filter(Boolean);
      if (lignes.length) sorties.push(lignes.map((l, i) => `${b.ordonnee ? `${i + 1}.` : '-'} ${l}`).join('\n'));
    } else {
      const lignes = ecrireLigne(b.contenu).split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lignes.length) continue;
      if (b.type === 'titre') sorties.push(`${b.niveau === 2 ? '##' : '#'} ${lignes.join(' ')}`);
      else if (b.type === 'citation') sorties.push(lignes.map((l) => `> ${l}`).join('\n'));
      else sorties.push(lignes.map(protegerLeDebut).join('\n'));
    }
  }
  return sorties.join('\n\n');
}

/** Les empreintes des images citées, sans doublon, dans l'ordre du texte. */
export function referencesDesImages(texte) {
  return [...new Set(lireBiographie(texte).blocs.filter((b) => b.type === 'image').map((b) => b.ref))];
}

/**
 * Contrôle un texte à enregistrer : `{ problemes, references }` (problèmes en français, vides si tout va). `images` : les empreintes des images déposées
 * pour la fiche (un itérable), ou null pour ne pas vérifier qu'elles existent.
 */
export function controlerBiographie(texte, { images = null } = {}) {
  const source = normaliserBiographie(texte);
  if (source === null) return { problemes: [], references: [] };
  const problemes = [];
  const longueur = longueurDeBiographie(source);
  // Trop long : rien d'autre n'est lu (l'analyse des lignes coûte le carré de leur longueur, le service serait bloqué).
  if (longueur > BIOGRAPHIE_MAX) return { problemes: [`${longueur} caractères, au plus ${BIOGRAPHIE_MAX}`], references: [] };
  const { problemes: deForme } = lireBiographie(source);
  problemes.push(...deForme);
  const references = referencesDesImages(source);
  if (references.length > IMAGES_DE_BIOGRAPHIE_MAX) problemes.push(`${references.length} images, au plus ${IMAGES_DE_BIOGRAPHIE_MAX}`);
  if (images !== null) {
    const connues = new Set(images);
    if (references.some((r) => !connues.has(r))) problemes.push('une image citée n’est pas déposée sur cette fiche');
  }
  return { problemes, references };
}

/**
 * Le texte sans les lignes qui citent l'image `ref` (suppression totale de la galerie, R449), le reste inchangé ; null s'il n'en reste rien. Sans citation :
 * le texte normalisé.
 */
export function sansImage(texte, ref) {
  const source = normaliserBiographie(texte);
  if (source === null) return null;
  const lignes = source.split('\n');
  const gardees = lignes.filter((l) => {
    const m = LIGNE_IMAGE.exec(l.trim());
    return !(m && m[2] === `image:${ref}`);
  });
  if (gardees.length === lignes.length) return source;
  return normaliserBiographie(gardees.join('\n').replace(/\n{3,}/g, '\n\n'));
}
