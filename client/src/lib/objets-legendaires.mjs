// Les textes d'un objet légendaire (tables de la migration 0203), tels que la fiche et le mode modification les montrent : un seul module les découpe
// (docs/superpowers/specs/2026-12-31-objets-legendaires-design.md §6). Pur : ni Node, ni DOM, ni Astro ; le build (lib/objets-legendaires-db.mjs) et le
// rendu de l'édition l'importent. La recherche de la liste est à part, sans import : lib/objets-legendaires-filtre.mjs. Ce module ne l'importe pas : le
// script de la liste et l'éditeur, deux scripts de page, ne partagent aucun module.
import { COMPETENCES_D_OBJET_LEGENDAIRE, TABLES } from './edition-modele.mjs';

/** Les dessins propres d'un écu (codes du CHECK de `objet_legendaire.figure`). */
export const FIGURES_D_OBJET_LEGENDAIRE = Object.freeze(['epee', 'champignon', 'baton', 'batons', 'gemme']);

/** Les compétences d'arme (ids de lib/arme-champs.mjs#COMPETENCES_D_ARME) de chaque code d'un bloc. */
export const COMPETENCES_PAR_CHOIX = Object.freeze({ 'arme-lourde': ['arme-lourde'], 'arme-legere': ['arme-legere'], 'les-deux': ['arme-lourde', 'arme-legere'] });

/** Les caractéristiques d'un bloc, dans l'ordre de la fiche (colonnes d'`objet_legendaire_bloc`). */
export const COLONNES_DES_CARACTERISTIQUES = Object.freeze([
  'degats', 'bonus', 'solidite', 'competence', 'bouclier', 'poids', 'magie_requise', 'element', 'prise', 'alignement',
]);

/** Le nombre de puces à titre d'affilée à partir duquel elles passent sur deux colonnes. */
export const PUCES_POUR_DEUX_COLONNES = 8;

/** Le texte d'attente d'une page sans lore (celui d'`A_COMPLETER`, serveur/edition.mjs : le test les compare). */
export const LORE_A_ECRIRE = 'À compléter.';

/** Vrai si la page d'un objet n'a pas encore de lore : texte vide, ou le texte d'attente. */
export const pasDeLore = (corps) => ['', LORE_A_ECRIRE].includes(String(corps ?? '').trim());

/** Le texte comparé aux noms des magies : sans accent ni casse, ponctuation réduite à une espace. */
const enMots = (t) => String(t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Un texte sans ses marques : un mot-clé donne son texte écrit (sinon sa clé), le gras et l'italique disparaissent. */
export const nu = (texte) => String(texte ?? '').replace(/\{\{[^{}|]*\|([^{}]*)\}\}/g, '$1').replace(/\{\{([^{}]*)\}\}/g, '$1').replace(/\*/g, '');

/** La valeur avec sa première lettre affichée en capitale (le texte enregistré ne change pas) ; la clé d'un mot-clé n'est jamais touchée. */
export const avecCapitale = (texte) =>
  String(texte ?? '').replace(/^((?:\{\{(?:[^{}|]*\|)?|[^\p{L}\p{N}{])*)(\p{Ll})/u, (tout, avant, lettre) => (avant.endsWith('{{') ? tout : avant + lettre.toUpperCase()));

/** Les magies `[{ id, nom }]` que cite un texte (« Ombre et Glace »), dans l'ordre où il les nomme. */
export function magiesCitees(texte, magies) {
  const cle = (s) => ` ${enMots(nu(s))} `;
  const dans = cle(texte);
  return magies.map((magie) => [dans.indexOf(cle(magie.nom)), magie]).filter(([place]) => place >= 0).sort((a, b) => a[0] - b[0]).map(([, magie]) => magie);
}

/** La magie que nomme le titre d'un effet : le titre lui-même, ou ce qui précède une barre (« Sang/Grenat », « Espace/Temps/… ») ; sinon null. */
export function magieDuTitre(titre, magies) {
  const cle = enMots;
  const parts = nu(titre).split('/');
  for (let n = parts.length; n > 0; n -= 1) {
    const debut = cle(parts.slice(0, n).join(' '));
    const magie = magies.find((m) => cle(m.nom) === debut);
    if (magie) return magie;
  }
  return null;
}

/** Un effet « Titre : suite » coupé en { titre, suite } ; sans titre (titre long, ou déjà une phrase), { titre: null, suite: tout le texte }. */
export function decouperUnEffet(texte) {
  const t = String(texte ?? '').trim();
  const m = /^([^.!?:]+?)[ \u00a0\u202f]*:[ \u00a0\u202f]+(\S[\s\S]*)$/.exec(t);
  return m && nu(m[1]).length <= 60 ? { titre: m[1], suite: m[2] } : { titre: null, suite: t };
}

/**
 * Le texte d'un bloc (puces « - », paragraphes) en morceaux, dans l'ordre :
 *   { type: 'paragraphe', texte, titre, suite } ;
 *   { type: 'puces', puces: [{ texte, titre, suite, magie }] } — sur toute la largeur ;
 *   { type: 'colonnes', puces: [...] } — au moins huit puces à titre d'affilée : titre à gauche, valeur à droite, `magie` : celle que nomme le titre, ou null
 *   (un losange). `magies` : [{ id, nom, … }] du site, rendues telles quelles. Un texte vide ou null donne [].
 */
export function structurerLesEffets(texte, magies = []) {
  const bruts = [];
  let courant = null;
  for (const ligne of String(texte ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const puce = /^\s*[-*]\s+(.*)$/.exec(ligne);
    if (puce) {
      courant = { puce: true, texte: puce[1].trim() };
      bruts.push(courant);
    } else if (!ligne.trim()) courant = null;
    else if (courant && (!courant.puce || /^\s/.test(ligne))) courant.texte += `\n${ligne.trim()}`;
    else {
      courant = { puce: false, texte: ligne.trim() };
      bruts.push(courant);
    }
  }
  const morceaux = [];
  let puces = [];
  const fermer = () => {
    let debut = 0;
    let pleine = [];
    const pousser = (type, liste) => liste.length && morceaux.push({ type, puces: liste });
    for (let i = 0; i <= puces.length; i += 1) {
      if (puces[i]?.titre) continue;
      if (i - debut >= PUCES_POUR_DEUX_COLONNES) {
        // la suite à titre commence à `debut` : ce qui la précède reste en pleine largeur
        pousser('puces', pleine);
        pousser('colonnes', puces.slice(debut, i));
        pleine = [];
      } else pleine.push(...puces.slice(debut, i));
      if (i < puces.length) pleine.push(puces[i]);
      debut = i + 1;
    }
    pousser('puces', pleine);
    puces = [];
  };
  for (const b of bruts) {
    const effet = decouperUnEffet(b.texte);
    if (b.puce) puces.push({ texte: b.texte, ...effet, magie: effet.titre ? magieDuTitre(effet.titre, magies) : null });
    else {
      fermer();
      morceaux.push({ type: 'paragraphe', texte: b.texte, ...effet });
    }
  }
  fermer();
  return morceaux;
}

/** Les caractéristiques remplies d'un bloc, dans l'ordre de la fiche : [{ colonne, libelle, valeur (enregistrée), affichee }]. */
export function caracteristiquesRemplies(bloc) {
  return COLONNES_DES_CARACTERISTIQUES.filter((c) => bloc?.[c]).map((colonne) => {
    const valeur = bloc[colonne];
    const choix = colonne === 'competence' ? COMPETENCES_D_OBJET_LEGENDAIRE.find((o) => o.valeur === valeur)?.libelle : null;
    return { colonne, libelle: TABLES.objet_legendaire_bloc.colonnes[colonne].libelle, valeur, affichee: choix ?? avecCapitale(valeur) };
  });
}

/** Un bloc qui suit l'objet : une « carte » quand il a une caractéristique, sinon une « etape » de la frise. */
export const formeDuBloc = (bloc) => (COLONNES_DES_CARACTERISTIQUES.some((c) => bloc?.[c]) ? 'carte' : 'etape');
