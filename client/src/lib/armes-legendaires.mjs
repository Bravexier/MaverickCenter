// La lecture d'une arme légendaire pour la fiche de personnage (décision R524 ; docs/superpowers/specs/2027-01-01-armes-legendaires-sur-la-fiche-design.md §4) :
// ce que son bloc écrit en texte (dégâts, solidité, prise, élément, effets), et ce qu'il n'écrit pas, pris sur son arme de base. Pur : ni Node, ni DOM, ni
// Astro. Appelé une fois, à la fabrication des règles de la fiche (lib/fiche-regles.mjs) ; rien n'est recopié en base : une modification de la page de
// l'objet change la fiche. Une écriture qui n'est pas reconnue n'est jamais devinée : elle est rendue telle quelle (`non_lu`), et la fiche la dit.
import { COMPETENCES_PAR_CHOIX, magiesCitees, nu, structurerLesEffets } from './objets-legendaires.mjs';

/** Un texte comparable : sans balise de mot-clé ni gras, apostrophes droites, espaces simples, sans majuscule ni blanc aux bouts. */
const plat = (t) => nu(t).normalize('NFC').replace(/[’‘ʼ]/g, "'").replace(/[\s\u00a0\u202f]+/gu, ' ').trim().toLowerCase();
/** Un mot du nom d'une ressource ou d'une unité : sans accent, pour les rapprocher. */
const sansAccent = (t) => plat(t).normalize('NFD').replace(/\p{Diacritic}/gu, '');

/**
 * Les dégâts écrits d'une arme légendaire, lus sur la valeur entière :
 *   « +15 », « +4 physiques »                → { fixe: 15 }
 *   « +2 dés et +40 fixes »                   → { des: 2, fixe: 40 }
 *   « +10 à une main, +15 à deux mains »      → { selon_la_prise: [10, 15] } (le nombre de la fiche : 1 ou 2 mains)
 *   « +2 par gemme-étoile présente »          → { par_unite: 2, unite: 'gemme-étoile présente' } (le nombre de la fiche : combien il en porte)
 *   autre écriture                            → { non_lu: le texte }
 * null sans texte.
 */
export function lireLesDegats(texte) {
  const t = plat(texte);
  if (!t) return null;
  let m = /^\+ ?(\d+)(?: (?:physiques?|fixes?))?$/.exec(t);
  if (m) return { fixe: Number(m[1]) };
  m = /^\+ ?(\d+) dés? et \+ ?(\d+)(?: fixes?)?$/.exec(t);
  if (m) return { des: Number(m[1]), fixe: Number(m[2]) };
  m = /^\+ ?(\d+) à une main,? (?:et )?\+ ?(\d+) à deux mains$/.exec(t);
  if (m) return { selon_la_prise: [Number(m[1]), Number(m[2])] };
  m = /^\+ ?(\d+) par (\p{L}[\p{L}'-]*(?: \p{L}+)?)$/u.exec(t);
  if (m) return { par_unite: Number(m[1]), unite: m[2] };
  return { non_lu: String(texte).trim() };
}

/** Combien d'unités l'arme peut porter : ses effets dont le titre finit par le même mot que l'unité (« Grenat-étoile » pour « gemme-étoile ») ; null sans tel effet. */
export function maximumDUnites(unite, texte) {
  const mot = /-(\p{L}+)(?: |$)/u.exec(plat(unite))?.[1];
  if (!mot) return null;
  const fin = new RegExp(`-${sansAccent(mot)}$`);
  const n = structurerLesEffets(texte).flatMap((m) => m.puces ?? []).filter((p) => p.titre && fin.test(sansAccent(p.titre))).length;
  return n || null;
}

/** Les crans de solidité écrits : un entier, sinon null. */
export const lireLaSolidite = (texte) => (/^\d+$/.test(plat(texte)) ? Number(plat(texte)) : null);

/** Les mains qu'écrit la prise (codes d'arme.mains) : « Deux mains », « 2 mains uniquement » → 'deux' ; « Une main » → 'une' ; sinon null. */
export function lireLaPrise(texte) {
  const m = /^(une|deux|1|2) mains?(?: uniquement| seulement)?$/.exec(plat(texte));
  return m ? { une: 'une', 1: 'une', deux: 'deux', 2: 'deux' }[m[1]] : null;
}

/** Les magies de « Tape dans l'élément » : { toujours: [ids], au_choix: [ids] } ; au choix du porteur dès que le texte dit « ou ». */
export function lireLElement(texte, magies) {
  const ids = magiesCitees(texte ?? '', magies).map((m) => m.id);
  return /(?:^|[^\p{L}])ou(?:[^\p{L}]|$)/u.test(plat(texte)) ? { toujours: [], au_choix: ids } : { toujours: ids, au_choix: [] };
}

/** Les dés que l'arme garantit : « Monte la maîtrise des Épées à 2d si jamais le porteur n'a pas de maîtrise… » → 2 ; null sans cette phrase. */
export function lireLesDesAuMoins(texte) {
  const m = /maîtrise (?:des|du|de la|de l'|d')[^.\n]*? à (\d+) ?d(?:és?)?(?![\p{L}\d])/u.exec(plat(texte));
  return m ? Number(m[1]) : null;
}

/** Le matériau imposé à l'arme d'origine : celui que nomme la légende de son choix après « en » (« Choisir l'arme en argent d'origine »), son id ; sinon null. */
export function materiauImpose(legende, materiaux) {
  const t = sansAccent(legende);
  return materiaux.find((m) => new RegExp(`(?:^|[^a-z])en ${sansAccent(m.nom).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`).test(t))?.id ?? null;
}

/** Vrai si un effet de l'arme joue sur l'ambidextrie (« réduit le malus de cette dernière de moitié ») : la fiche la nomme à côté du malus, sans le calculer. */
export const parleDAmbidextrie = (texte) => sansAccent(texte).includes('ambidextr');

/** Les lignes d'un texte d'effets, puces et paragraphes, sans balise ni gras : ce que la fiche montre sous l'arme et en infobulle. */
const enLignes = (texte) => structurerLesEffets(texte).flatMap((m) => m.puces ?? [m]).map((x) => nu(x.texte).trim()).filter(Boolean);

/**
 * L'arme légendaire d'un bloc, pour regles.armes_legendaires ; null si le bloc ne se choisit pas comme arme (ni famille et dégâts, ni arme d'origine).
 * `objet` : { id, nom, arme_origine, mode_super_effet, adresse } ; `bloc` : la ligne d'objet_legendaire_bloc ; `base` : l'entrée de regles.armes de son
 * arme de base, lue seulement si elle est de la famille du bloc ; `magies` : [{ id, nom }] ; `materiaux` : [{ id, nom }].
 */
export function armeLegendaireDuBloc({ objet, bloc, base = null, magies = [], materiaux = [] }) {
  const aUneOrigine = bloc.rang === 1 && Boolean(objet.arme_origine);
  const degats = lireLesDegats(bloc.degats);
  if (!aUneOrigine && !(bloc.famille_id && degats)) return null;
  const socle = !aUneOrigine && base?.famille_id === bloc.famille_id ? base : null;
  const element = lireLElement(bloc.element, magies);
  const maximum = degats?.unite ? maximumDUnites(degats.unite, bloc.texte) : null;
  return {
    id: `${objet.id}#${bloc.rang}`, objet_id: objet.id, rang: bloc.rang, nom: bloc.titre ?? objet.nom,
    ...(bloc.rang > 1 ? { forme_de: objet.nom } : {}), ...(bloc.mode_super ? { mode_super: true } : {}),
    adresse: objet.adresse ?? null, type: nu(bloc.type_objet).trim() || null,
    famille_id: aUneOrigine ? null : bloc.famille_id, type_id: socle?.type_id ?? null, arme_id: socle?.id ?? null,
    mains: lireLaPrise(bloc.prise) ?? socle?.mains ?? null, portee: socle?.portee ?? null,
    types_degats: [...(socle?.types_degats ?? []), ...element.toujours], ...(element.au_choix.length ? { elements_au_choix: element.au_choix } : {}),
    competences: COMPETENCES_PAR_CHOIX[bloc.competence] ?? socle?.competences ?? [],
    solidite: lireLaSolidite(bloc.solidite),
    // les dégâts lus, et leur texte tel qu'écrit (« +2 par gemme-étoile présente » : le libellé du nombre à choisir)
    degats: degats ? { ...degats, texte: nu(bloc.degats).trim(), ...(maximum ? { maximum } : {}) } : null,
    ...(lireLesDesAuMoins(bloc.texte) ? { des_au_moins: lireLesDesAuMoins(bloc.texte) } : {}),
    ...(parleDAmbidextrie(bloc.texte) ? { ambidextrie: true } : {}),
    ...(aUneOrigine ? { origine: { legende: objet.arme_origine, materiau_id: materiauImpose(objet.arme_origine, materiaux) } } : {}),
    // les textes tels que la fiche les montre : la magie et l'alignement demandés ne se contrôlent pas (R524, LE6)
    magie_requise: nu(bloc.magie_requise).trim() || null, alignement: nu(bloc.alignement).trim() || null, element: nu(bloc.element).trim() || null,
    effets: enLignes(bloc.texte), mode_super_effet: enLignes(objet.mode_super_effet),
  };
}
