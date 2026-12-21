// Les rubriques d'une carte de monstre rendues depuis les valeurs typées (R366, R421 : « prudemment », rubrique par rubrique, seulement là où le texte et
// les valeurs concordent). Premier lot : `attributs` (santé, chakra, barrière), `vitesse` et `caracteristiques` (F P V S I A). Pour ces rubriques, les valeurs
// (`monstre.sante`…, `monstre_caracteristique.valeur`) font foi et le texte s'en déduit ; une carte sans valeurs (écrite par échelle) garde son texte.
// Module pur (aucun DOM, aucune base) : le découpage du texte reste celui de lib/monstre-champs.mjs, qu'il réutilise sans le dupliquer.
import { attributs, caracteristiques, FPVSIA, vitesse } from './monstre-champs.mjs';
import { lireBalises, texteSansBalises } from './mots-cles-balises.mjs';

const entier = (v) => Number.isInteger(v) && v >= 0;
/** Les initiales de F P V S I A sont celles de l'identifiant (force, perception, volonte, social, intelligence, agilite). */
const INITIALES = Object.freeze(Object.fromEntries(FPVSIA.map((id) => [id, id[0].toUpperCase()])));

/**
 * Les rubriques dont le texte est celui des valeurs quand la carte en a. Chacune dit les colonnes de `monstre` qu'elle lit (`caracteristiques` : les six lignes
 * de `monstre_caracteristique`), `lire` (le découpage du texte : monstre-champs.mjs) et `ecrire` (le texte que donnent les valeurs, ou null).
 */
export const RUBRIQUES_DEPUIS_LES_VALEURS = Object.freeze({
  attributs: Object.freeze({
    colonnes: Object.freeze(['sante', 'chakra', 'barriere']),
    lire: attributs,
    ecrire: (c) => `Santé : ${c.sante} Chakra : ${c.chakra} Barrière : ${c.barriere}`,
  }),
  vitesse: Object.freeze({
    colonnes: Object.freeze(['vitesse_sol', 'vitesse_nage']),
    lire: vitesse,
    // « case » seulement pour 1 : « 0 cases nage » est l'écriture de la carte
    ecrire: (c) => `${c.vitesse_sol} ${c.vitesse_sol === 1 ? 'case' : 'cases'} sol / ${c.vitesse_nage} ${c.vitesse_nage === 1 ? 'case' : 'cases'} nage`,
  }),
  caracteristiques: Object.freeze({
    colonnes: Object.freeze([]),
    lire: caracteristiques,
    ecrire: (c) => FPVSIA.map((id) => `${INITIALES[id]} : ${c.valeurs.get(id)}`).join(' / '),
  }),
});


/**
 * Le texte d'une rubrique d'après les valeurs de la carte, ou null quand elles manquent (la rubrique est alors du texte, par échelle) ou que la rubrique n'est
 * pas de celles-ci.
 * @param {string} rubrique `attributs`, `vitesse` ou `caracteristiques`
 * @param {{ sante?: number|null, chakra?: number|null, barriere?: number|null, vitesse_sol?: number|null, vitesse_nage?: number|null,
 *   caracteristiques?: { caracteristique_id: string, valeur: number }[] }} carte
 * @returns {string|null}
 */
export function texteDepuisLesValeurs(rubrique, carte) {
  const r = Object.hasOwn(RUBRIQUES_DEPUIS_LES_VALEURS, rubrique) ? RUBRIQUES_DEPUIS_LES_VALEURS[rubrique] : null;
  if (!r || !carte) return null;
  if (rubrique === 'caracteristiques') {
    const valeurs = new Map((carte.caracteristiques ?? []).map((x) => [x.caracteristique_id, x.valeur]));
    if (!FPVSIA.every((id) => entier(valeurs.get(id)))) return null;
    return r.ecrire({ valeurs });
  }
  if (!r.colonnes.every((c) => entier(carte[c]))) return null;
  return r.ecrire(carte);
}

/**
 * Le texte stocké porte-t-il plus que l'écriture de ses valeurs ? Oui s'il ne se lit pas en valeurs (une note écrite à la main, des échelles, un « ? ») ou s'il
 * porte des balises du glossaire. Aucune colonne `remarque` n'existe sur monstre_rubrique, monstre ni monstre_caracteristique : la rubrique reste alors le texte
 * source de ce monstre, jamais réécrit ni rendu depuis les valeurs (R421, choix du 2026-12-21 : « aucune note ne se perd »).
 */
export function porteUneNote(rubrique, texte) {
  const r = Object.hasOwn(RUBRIQUES_DEPUIS_LES_VALEURS, rubrique) ? RUBRIQUES_DEPUIS_LES_VALEURS[rubrique] : null;
  if (!r) return false;
  const brut = String(texte ?? '');
  if (!brut.trim()) return false; // un texte vide ne porte aucune note : les valeurs le remplissent
  if (lireBalises(brut).length) return true;
  const lu = r.lire(texteSansBalises(brut));
  return rubrique === 'caracteristiques' ? lu.length !== FPVSIA.length : !r.colonnes.every((c) => entier(lu[c]));
}

/** Le texte stocké est-il exactement celui que donnent les valeurs ? Faux quand les valeurs manquent (rien à comparer). */
export function concorde(rubrique, texte, carte) {
  const rendu = texteDepuisLesValeurs(rubrique, carte);
  return rendu !== null && rendu === String(texte ?? '');
}

/**
 * Les rubriques d'une carte ([{ rubrique, texte, … }], dans l'ordre) dont le texte des trois rubriques ci-dessus est celui des valeurs quand la carte en a
 * et que le texte stocké ne porte pas de note (`porteUneNote` : alors il est gardé).
 * Seule la première rubrique de chaque clé compte, comme monstre-champs.mjs#valeursDeLaCarte ; les autres, et les cartes sans valeurs, gardent leur texte.
 * Renvoie une copie : l'entrée n'est pas modifiée.
 */
export function rubriquesDepuisLesValeurs(rubriques, carte) {
  const vues = new Set();
  return rubriques.map((x) => {
    if (!Object.hasOwn(RUBRIQUES_DEPUIS_LES_VALEURS, x.rubrique) || vues.has(x.rubrique)) return x;
    vues.add(x.rubrique);
    const texte = texteDepuisLesValeurs(x.rubrique, carte);
    return texte === null || porteUneNote(x.rubrique, x.texte) ? x : { ...x, texte };
  });
}
