// Les deux vocabulaires du bestiaire (migration 0170, R366, R377) : `monstre_type` et `alignement`. Le type et l'alignement d'une espèce sont des clés
// étrangères (`monstre_espece.type_id`, `alignement_id`) ; l'écriture d'origine (« Non-Mort », « Neutre mauvais ») n'est gardée dans `type_ecriture` /
// `alignement_ecriture` que si elle diffère du `nom` du vocabulaire, et se retrouve par `coalesce(*_ecriture, nom)`. L'API, la page et l'édition parlent encore de
// `type_brut` / `alignement_brut` : ce module traduit dans les deux sens. Pur : aucune dépendance (skill site-version-portable).

/**
 * Les lettres que la migration 0170 normalise (char(NNN) de SQLite), dans son ordre : SQLite ne met en minuscules que l'ASCII, donc les capitales accentuées sont
 * listées une à une. Une autre lettre accentuée reste telle quelle (la clé est alors refusée par le CHECK de `id`).
 */
const LETTRES = Object.freeze({
  233: 'e', 232: 'e', 234: 'e', 235: 'e', 201: 'e', 200: 'e', 202: 'e', 224: 'a', 226: 'a', 228: 'a', 192: 'a', 194: 'a', 238: 'i', 239: 'i', 206: 'i', 244: 'o', 246: 'o', 212: 'o',
  251: 'u', 249: 'u', 252: 'u', 217: 'u', 231: 'c', 199: 'c', 339: 'oe',
});

/** La clé d'une écriture : minuscules ASCII, sans accent (lettres de LETTRES), espace remplacée par un tiret (la même normalisation que la migration 0170). */
export function cleDeVocabulaire(ecriture) {
  let s = String(ecriture).replace(/[A-Z]/g, (c) => c.toLowerCase());
  for (const [code, lettre] of Object.entries(LETTRES)) s = s.split(String.fromCharCode(Number(code))).join(lettre);
  return s.split(' ').join('-');
}

/** La forme d'un `id` de vocabulaire (le CHECK des tables `monstre_type` et `alignement`). */
export const estUneCleDeVocabulaire = (cle) => /^[a-z0-9-]+$/.test(cle) && !cle.includes('--') && !cle.startsWith('-') && !cle.endsWith('-');

/** Les deux vocabulaires : ce que la table, les colonnes de l'espèce et la colonne servie (`brut`) nomment. */
export const VOCABULAIRES_DU_BESTIAIRE = Object.freeze({
  type: Object.freeze({ table: 'monstre_type', id: 'type_id', ecriture: 'type_ecriture', brut: 'type_brut', libelle: 'Type' }),
  alignement: Object.freeze({ table: 'alignement', id: 'alignement_id', ecriture: 'alignement_ecriture', brut: 'alignement_brut', libelle: 'Alignement' }),
});

/** Les colonnes que `monstre_espece` ne stocke plus : l'écriture d'origine du type et de l'alignement (`type_brut`, `alignement_brut`), servies calculées. */
export const COLONNES_BRUTES_DE_L_ESPECE = Object.freeze(Object.values(VOCABULAIRES_DU_BESTIAIRE).map((v) => v.brut));

/** L'expression SQL de l'écriture d'origine d'une espèce `alias` : `coalesce(alias.*_ecriture, nom du vocabulaire)` ; NULL sans type (ou sans alignement). */
export const ecritureSql = (genre, alias = 't') => {
  const v = VOCABULAIRES_DU_BESTIAIRE[genre];
  return `coalesce(${alias}.${v.ecriture}, (SELECT v.nom FROM ${v.table} v WHERE v.id = ${alias}.${v.id}))`;
};

/**
 * Les colonnes stockées d'une écriture : { <genre>_id, <genre>_ecriture }. `nomDe(cle)` rend le `nom` du vocabulaire pour cette clé (null si la clé n'y est pas
 * encore). Une écriture vide ou absente ne cite rien ; une écriture égale au `nom` ne laisse pas d'écriture à part.
 */
export function colonnesDeLEcriture(genre, ecriture, nomDe) {
  const v = VOCABULAIRES_DU_BESTIAIRE[genre];
  if (ecriture === null || ecriture === undefined || String(ecriture).trim() === '') return { [v.id]: null, [v.ecriture]: null };
  const cle = cleDeVocabulaire(String(ecriture).trim());
  const nom = nomDe(cle);
  return { [v.id]: cle, [v.ecriture]: nom === null || nom === String(ecriture).trim() ? null : String(ecriture).trim() };
}
