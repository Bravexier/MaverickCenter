// Tailles et poids d'une race (table race_mensuration, migration 0202 ; encart « Informations générales ») : publics, colonnes, ordre et contrôle d'une ligne.
// Pur, sans dépendance : lu par lib/races-db.mjs, lib/corps-races.mjs et le service d'édition.

/** Les publics, dans l'ordre où la page les montre. */
export const SEXES_DE_MENSURATION = Object.freeze(['commun', 'F', 'M']);
export const LIBELLES_DE_SEXE = Object.freeze({ commun: 'Commun', F: 'Femelle', M: 'Mâle' });

export const MESURES = Object.freeze([
  { nom: 'Taille', unite: 'cm', colonnes: Object.freeze(['taille_min_cm', 'taille_moy_cm', 'taille_max_cm']) },
  { nom: 'Poids', unite: 'kg', colonnes: Object.freeze(['poids_min_kg', 'poids_moy_kg', 'poids_max_kg']) },
]);
export const COLONNES_DE_MENSURATION = Object.freeze(MESURES.flatMap((m) => m.colonnes));
const RANGS = ['minimale', 'moyenne', 'maximale'];

export const comparerSexes = (a, b) => SEXES_DE_MENSURATION.indexOf(a.sexe) - SEXES_DE_MENSURATION.indexOf(b.sexe);

/** Une saisie (nombre ou chiffres) en entier, null si vide ; NaN si ce n'est pas un entier. */
export function entierSaisi(valeur) {
  if (valeur === null || valeur === undefined || (typeof valeur === 'string' && valeur.trim() === '')) return null;
  const n = typeof valeur === 'string' && /^\d+$/.test(valeur.trim()) ? Number(valeur) : valeur;
  return Number.isSafeInteger(n) ? n : NaN;
}

/** Le refus en clair d'une ligne (valeurs déjà lues par entierSaisi), ou null. Les mêmes limites que les CHECK de la table. */
export function refusDeMensuration(ligne) {
  for (const m of MESURES) {
    const dites = m.colonnes.map((c, i) => [ligne[c] ?? null, `${m.nom.toLowerCase()} ${m.nom === 'Poids' ? ['minimal', 'moyen', 'maximal'][i] : RANGS[i]}`]);
    for (const [v, nom] of dites) {
      if (v !== null && !Number.isSafeInteger(v)) return `${nom} : un nombre entier de ${m.unite} est attendu`;
      if (v !== null && v <= 0) return `${nom} : un nombre positif est attendu`;
    }
    const posees = dites.filter(([v]) => v !== null);
    for (let i = 1; i < posees.length; i += 1) {
      const [avant, apres] = [posees[i - 1], posees[i]];
      if (avant[0] > apres[0]) return `${avant[1]} (${avant[0]} ${m.unite}) dépasse ${apres[1]} (${apres[0]} ${m.unite})`;
    }
  }
  return null;
}
