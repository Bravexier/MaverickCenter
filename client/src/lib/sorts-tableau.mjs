// Le tableau des sorts d'un niveau (components/magie/TableauNpm.astro) : ses colonnes, ce que chaque sort écrit dans ses cases (LigneDeSort.astro), et la largeur
// qu'il demande (décision R496), en dessous de laquelle styles/magie/sorts.css passe le Type sous le Nom.
import { coutDeSort, marquesDeMode, valeurDeSort } from './sort-format.mjs';
import { marquerBonus } from './sort-maitrise.mjs';
import { texteSansBalises } from './mots-cles-balises.mjs';
import { CASE, GRAS, plusLongMotDuTexte, TITRE } from './tableaux-ecrits.mjs';

export const COLONNES = ['Nom', 'Type', 'Coût', 'Portée', 'Zone', 'D/S'];
/** Le repère d'un sort qui a sa propre créature, sous son nom. */
export const REPERE_D_INVOCATION = 'Invocation';

/**
 * Les cases d'un sort après son nom et ses types : `marques` du mode, `nmDuType` (les bonus de niveau de maîtrise du type), puis le coût (`parts` : le principal et ses
 * suppléments), le coût secondaire, la portée, la zone et les D/S (`lignes`). Un bonus écrit entre parenthèses y est un morceau marqué `nm`, une pastille.
 */
export function casesDeSort(sort) {
  const cellule = (brut, champ, options) => {
    const { vide, lignes } = valeurDeSort(brut, options);
    return { vide, lignes: marquerBonus(lignes, sort.bonus, champ) };
  };
  const cout = coutDeSort(sort.coutBrut);
  return {
    marques: marquesDeMode(sort.modes),
    nmDuType: sort.bonus.filter((b) => b.champ === 'type'),
    cout: { vide: cout.vide, parts: marquerBonus(cout.parts, sort.bonus, 'cout') },
    secondaire: valeurDeSort(sort.coutSecondaire),
    portee: cellule(sort.porteeBrut, 'portee'),
    zone: cellule(sort.zoneBrut, 'zone'),
    dsb: cellule(sort.dsbBrut, 'dsb', { liste: true }),
  };
}

// Les mesures de styles/magie/sorts.css, en rem : les marges d'une case (sur six colonnes, celle de gauche : un mot qui va jusqu'au bord de sa case y tient encore),
// celles d'une pastille, le retrait du nom, où loge son triangle
const LARGES = { marges: 0.75, pastille: 1.1, retrait: 1.1 };
const SERREES = { marges: 0.35, pastille: 0.7, retrait: 0.9 }; // les spécialisations côte à côte
const SUR_DEUX_RANGS = { marges: 0.5, pastille: 0.7, retrait: 0.8, zoneCoupee: true }; // le Type sous le Nom ; la pastille d'une zone y passe à la ligne
const PETIT = 0.75; // le texte d'une pastille et le coût secondaire (--fs-xs)
const PRECISION = 0.8; // un texte entre parenthèses (--fs-sm)
const BORDS = 0.125; // les deux filets d'une pastille
const ETAT = 1.2; // ce qu'ajoute la pastille d'une altération d'état, dans les D/S
const CAPITALES = 0.08; // em, --ls-caps

const mot = (texte) => plusLongMotDuTexte(texteSansBalises(texte));
const dUnTenant = (texte) => mot(texte.replace(/ /g, '\u00a0'));

/** Le plus long contenu de chaque case d'un sort (rem). */
function largeursDesCases(sort, { pastille, retrait, zoneCoupee = false }) {
  const { marques, nmDuType, cout, secondaire, portee, zone, dsb } = casesDeSort(sort);
  const enPastille = (largeur) => PETIT * largeur + pastille + BORDS;
  const valeurs = (lignes, { taille = CASE * GRAS, bonus = dUnTenant } = {}) => lignes.flat()
    .map((s) => (s.nm ? enPastille(bonus(s.texte)) : s.modif ? PRECISION * mot(`(${s.texte})`) : taille * mot(s.texte)));
  const repere = GRAS * mot(REPERE_D_INVOCATION.toUpperCase()) + CAPITALES * REPERE_D_INVOCATION.length;
  return [
    [retrait + CASE * GRAS * mot(sort.nom), ...(sort.invoque.length > 0 ? [retrait + enPastille(repere)] : [])],
    [...[...sort.types.map((t) => t.libelle), ...marques.map((m) => m.texte)].map(mot), ...nmDuType.map((b) => dUnTenant(b.texteBrut))].map(enPastille),
    [...valeurs(cout.parts), ...valeurs(secondaire.lignes, { taille: PETIT })],
    valeurs(portee.lignes),
    valeurs(zone.lignes, zoneCoupee ? { bonus: mot } : {}),
    valeurs(dsb.lignes).map((l) => l + (sort.etats.some((e) => e.champ === 'dsb') ? ETAT : 0)),
  ].map((largeurs) => Math.max(0, ...largeurs));
}

/** Le plus long contenu de chaque colonne d'un tableau, son titre compris. */
const largeursDesColonnes = (sorts, mesures) => sorts.map((s) => largeursDesCases(s, mesures))
  .reduce((colonnes, cases) => colonnes.map((l, j) => Math.max(l, cases[j])), COLONNES.map((titre) => TITRE * GRAS * mot(titre)));

/**
 * Le style d'un groupe de tableaux de sorts, les largeurs (rem) que demande le plus large d'entre eux, pour que tous changent de forme ensemble : `--place`, celle de ses
 * six colonnes ; `--place-cote`, la même pour les spécialisations côte à côte, aux marges plus serrées ; `--place-rangs`, celle du Type sous le Nom.
 */
export function placeDesSorts(groupes) {
  const place = (mesures, ranger = (colonnes) => colonnes) => `${Math.ceil(10 * Math.max(0, ...groupes
    .map(({ sorts }) => ranger(largeursDesColonnes(sorts, mesures)).reduce((total, l) => total + l + mesures.marges, 0)))) / 10}rem`;
  const typeSousLeNom = ([nom, type, ...autres]) => [Math.max(nom, SUR_DEUX_RANGS.retrait + type), ...autres];
  return `--place: ${place(LARGES)}; --place-cote: ${place(SERREES)}; --place-rangs: ${place(SUR_DEUX_RANGS, typeSousLeNom)}`;
}
