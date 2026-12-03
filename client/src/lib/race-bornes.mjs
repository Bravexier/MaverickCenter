// Limites de caractéristiques d'une race (bornes raciales, R324) : rendu de la page de race, éditeur du mode modification et opérations de lot
// `bornes_de_race` (serveur/edition.mjs#bornesDeRace). Pur : sans DOM ni Astro ; la base est lue par lib/races-db.mjs (`bornes`, `caracteristiques`).
// Borne = { caracteristiqueId, caracteristique, operateur ('<' | '>' | '='), valeur, minimum, maximum } ; Carac = { id, nom, baseMin, baseMax }.
import { echapperHtml } from './edition-rendu.mjs';

export const OPERATEURS = ['<', '>', '='];

/** La borne en clair : le minimum et le maximum que la race peut avoir. */
export const intervalleDeBorne = (b) => `de ${b.minimum} à ${b.maximum}`;

/** Le HTML de la section de lecture (page de race et après un enregistrement) : un titre et une ligne par borne, sans tableau ni défilement. */
export function htmlDesBornes(bornes) {
  return `<h2 id="bornes-titre">Limites de caractéristiques</h2>
    <ul class="race-bornes">${bornes
      .map((b) => `<li class="race-borne" data-borne="${echapperHtml(b.caracteristiqueId)}"><span class="race-borne__nom">${echapperHtml(b.caracteristique)}</span> <span class="race-borne__valeurs">${echapperHtml(intervalleDeBorne(b))}</span> </li>`)
      .join('')}</ul>`;
}

/** L'éditeur : une ligne par caractéristique (sens `(aucune)`, `<`, `>`, `=` et valeur), préremplie par les bornes de la race. */
export function htmlEditeurDesBornes(caracteristiques, bornes) {
  const parId = new Map(bornes.map((b) => [b.caracteristiqueId, b]));
  return `<h2 id="bornes-titre">Limites de caractéristiques</h2>
    <ul class="race-bornes race-bornes--edition">${caracteristiques
      .map((c) => {
        const b = parId.get(c.id);
        const options = ['', ...OPERATEURS]
          .map((o) => `<option value="${echapperHtml(o)}"${(b?.operateur ?? '') === o ? ' selected' : ''}>${o === '' ? '(aucune)' : echapperHtml(o)}</option>`)
          .join('');
        return `<li class="race-borne" data-borne="${echapperHtml(c.id)}"><span class="race-borne__nom">${echapperHtml(c.nom)}</span>
          <select class="ed-saisie ed-borne-sens" aria-label="${echapperHtml(`Sens de la limite de ${c.nom}`)}">${options}</select>
          <input class="ed-saisie ed-borne-valeur" type="number" step="1" min="${echapperHtml(c.baseMin)}" max="${echapperHtml(c.baseMax)}" value="${echapperHtml(b?.valeur ?? '')}" aria-label="${echapperHtml(`Valeur de la limite de ${c.nom}`)}">
          <span class="race-borne__regle muted">(base : de ${echapperHtml(c.baseMin)} à ${echapperHtml(c.baseMax)})</span></li>`;
      })
      .join('')}</ul>`;
}

/**
 * Les opérations `bornes_de_race` des seules lignes changées.
 * @param {string} race
 * @param {{ caracteristiqueId: string, operateur: string, valeur: number }[]} avant bornes de la race dans la base
 * @param {Map<string, { operateur: string, valeur: string | number }>} saisies lignes de l'éditeur, par id de caractéristique ('' = aucune borne)
 */
export function operationsDeBornes(race, avant, saisies) {
  const parId = new Map(avant.map((b) => [b.caracteristiqueId, b]));
  const ops = [];
  for (const [caracteristique, s] of saisies) {
    const ancienne = parId.get(caracteristique);
    if (!s.operateur) {
      if (ancienne) ops.push({ op: 'bornes_de_race', race, caracteristique, operateur: null, valeur: null });
      continue;
    }
    if (s.valeur === '' || s.valeur === null || !Number.isFinite(Number(s.valeur))) { // valeur vidée : « aucune », comme un sens retiré
      if (ancienne) ops.push({ op: 'bornes_de_race', race, caracteristique, operateur: null, valeur: null });
      continue;
    }
    const valeur = Number(s.valeur);
    if (ancienne && ancienne.operateur === s.operateur && ancienne.valeur === valeur) continue;
    ops.push({ op: 'bornes_de_race', race, caracteristique, operateur: s.operateur, valeur });
  }
  return ops;
}
