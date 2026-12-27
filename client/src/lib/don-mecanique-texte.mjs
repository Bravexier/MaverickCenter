// Les textes des dons de classe qui ouvrent une mécanique à part : une 4ᵉ barre (décision R512), le coup de patte de l'Anansi et le bouclier qui frappe comme
// une arme de pugilat (décision R511). Lus au build (lib/fiche-regles.mjs), calculés par lib/fiche-moteur.mjs. Chaque écriture se lit sur le texte normalisé,
// jamais par le nom ni l'identifiant du don ; une autre écriture ne se lit pas. Sans dépendance.

const normaliser = (texte) => String(texte ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

const BARRE = /^debloque la barre (?:d'(ame)|de (sang))\.?$/;
const PATTE = /^chaque attaque de corps a corps sera suivie d'un coup de patte qui infligera (\d+) ?d ?(\d+) de degats\. \((estoc|taille|frappe) pour les f, (estoc|taille|frappe) pour les m\)\.?$/;
const PATTE_ELEMENTAIRE = /^la patte peut taper dans l'element de la magie innee\.?$/;
const PATTE_EN_PLUS = /^le coup de patte inflige (\d+) ?d ?(\d+) degats supplementaires\.?$/;
// la phrase est une des clauses d'une liste (« +10% à la parade, …, Les boucliers …, 2 points de maîtrise à répartir ») : bornée des deux côtés
const BOUCLIER_ARME = /(?:^|[,.;] ?)les boucliers sont consideres comme des pugilats et infligent un bonus de (\d+) degats(?= ?[,.;]| ?$)/;

/** « Débloque la barre d'âme. » → 'ame' ; « … de sang. » → 'sang' ; null sinon. La ressource est celle de `magie.barre4`. */
export const barreDebloqueeEcrite = (texte) => {
  const m = BARRE.exec(normaliser(texte));
  return m ? m[1] ?? m[2] : null;
};

/** Le coup de patte : { nombre, de: 'D8', types: { F, M } (ids des types physiques) } ; null sinon. */
export function coupDePatteEcrit(texte) {
  const m = PATTE.exec(normaliser(texte));
  return m ? { nombre: Number(m[1]), de: `D${m[2]}`, types: { F: m[3], M: m[4] } } : null;
}

/** Les dés que le coup de patte gagne : { nombre, de } ; null sinon. */
export function desDePatteEcrits(texte) {
  const m = PATTE_EN_PLUS.exec(normaliser(texte));
  return m ? { nombre: Number(m[1]), de: `D${m[2]}` } : null;
}

/** « La patte peut taper dans l'élément de la magie innée. » */
export const patteElementaireEcrite = (texte) => PATTE_ELEMENTAIRE.test(normaliser(texte));

/** Le bonus de dégâts du bouclier compté comme une arme de pugilat (4) ; null sinon. */
export function bouclierArmeEcrit(texte) {
  const m = BOUCLIER_ARME.exec(normaliser(texte));
  return m ? Number(m[1]) : null;
}
