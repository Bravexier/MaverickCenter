// Tailles et poids de l'encart « Informations générales » d'une race : texte de lecture (page de race et après un enregistrement), éditeur du mode
// modification et opérations de lot `mensurations_de_race` (serveur/edition.mjs#mensurationsDeRace). Pur : sans DOM ni Astro ; la base est lue par
// lib/races-db.mjs (`mensurations`), les limites d'une ligne sont jugées par le service (lib/race-mensurations.mjs).
import { echapperHtml } from './edition-rendu.mjs';
import { COLONNES_DE_MENSURATION, LIBELLES_DE_SEXE, MESURES, SEXES_DE_MENSURATION } from './race-mensurations.mjs';

/** Une taille en cm : « 1m30 » à partir d'un mètre, « 80 cm » en dessous. */
export const tailleEcrite = (cm) => (cm < 100 ? `${cm} cm` : `${Math.floor(cm / 100)}m${String(cm % 100).padStart(2, '0')}`);
const poidsEcrit = (kg) => `${kg} kg`;

/** Une mesure d'une ligne en clair (minimum, moyenne et maximum facultatifs) ; '' si rien n'est donné. */
export function texteDeMesure(ligne, mesure) {
  const [min, moy, max] = mesure.colonnes.map((c) => ligne[c] ?? null);
  const ecrit = mesure.unite === 'cm' ? tailleEcrite : poidsEcrit;
  // « 40 à 60 kg » : l'unité du poids une seule fois ; une taille garde la sienne sur les deux bornes (« 1m30 à 1m60 »)
  const debut = (v) => (mesure.unite === 'kg' ? String(v) : ecrit(v));
  let plage = '';
  if (min !== null && max !== null) plage = min === max ? ecrit(min) : `${debut(min)} à ${ecrit(max)}`;
  else if (min !== null) plage = `à partir de ${ecrit(min)}`;
  else if (max !== null) plage = `jusqu’à ${ecrit(max)}`;
  return [plage, moy === null ? '' : `${ecrit(moy)} en moyenne`].filter(Boolean).join(', ');
}

/**
 * Le HTML d'une mesure (dans son `<dd>`), une ligne par public renseigné ; '' si aucun. Le public n'est pas écrit quand la mesure ne vaut que pour
 * tous (« commun » seul).
 */
export function htmlDeMesure(mensurations, mesure) {
  const lignes = mensurations.map((l) => ({ sexe: l.sexe, texte: texteDeMesure(l, mesure) })).filter((l) => l.texte);
  const toutes = lignes.length === 1 && lignes[0].sexe === 'commun';
  return lignes
    .map((l) => `<span class="race-infos__mesure">${toutes ? '' : `<span class="race-infos__public">${echapperHtml(LIBELLES_DE_SEXE[l.sexe])} :</span> `}${echapperHtml(l.texte)}</span>`)
    .join('');
}

const PUBLICS = { commun: 'Commun (les deux sexes)', F: 'Femelle', M: 'Mâle' };
const RANGS = ['Minimum', 'Moyenne', 'Maximum'];

/** L'éditeur des tailles et des poids : un groupe par public, six saisies entières, préremplies. */
export function htmlEditeurDesMensurations(mensurations) {
  const parSexe = new Map(mensurations.map((l) => [l.sexe, l]));
  const groupes = SEXES_DE_MENSURATION.map((sexe) => {
    const ligne = parSexe.get(sexe);
    const mesures = MESURES.map((m) => `<div class="race-infos__saisies" role="group" aria-label="${echapperHtml(`${m.nom}, ${PUBLICS[sexe]}`)}">
      <span class="race-infos__saisies-nom">${echapperHtml(`${m.nom} (${m.unite})`)}</span>${m.colonnes
        .map((c, i) => `<label><span>${RANGS[i]}</span><input class="ed-saisie race-infos__saisie" type="number" inputmode="numeric" step="1" min="1" data-colonne="${c}" value="${echapperHtml(ligne?.[c] ?? '')}"></label>`)
        .join('')}</div>`).join('');
    return `<fieldset data-sexe="${sexe}"><legend>${echapperHtml(PUBLICS[sexe])}</legend>${mesures}</fieldset>`;
  }).join('');
  return `<h3>Tailles et poids</h3>
    <p class="muted">Taille en centimètres (150 pour 1m50), poids en kilos, sans virgule. Laissez vide ce qui ne vaut pas.</p>${groupes}`;
}

/**
 * Les opérations `mensurations_de_race` des seuls publics changés, avec les seules colonnes changées (une case vidée part à null).
 * @param {string} race
 * @param {object[]} avant mensurations de la race dans la base
 * @param {Map<string, Record<string, string>>} saisies par public, la valeur écrite de chaque colonne
 */
export function operationsDeMensurations(race, avant, saisies) {
  const parSexe = new Map(avant.map((l) => [l.sexe, l]));
  const ops = [];
  for (const [sexe, valeurs] of saisies) {
    const changes = {};
    for (const c of COLONNES_DE_MENSURATION) {
      if (valeurs[c] === undefined) continue;
      const texte = String(valeurs[c]).trim();
      // un texte qui n'est pas un nombre part tel quel : le service le refuse en clair
      const valeur = texte === '' ? null : Number.isFinite(Number(texte)) ? Number(texte) : texte;
      if (valeur !== (parSexe.get(sexe)?.[c] ?? null)) changes[c] = valeur;
    }
    if (Object.keys(changes).length) ops.push({ op: 'mensurations_de_race', race, sexe, ...changes });
  }
  return ops;
}
