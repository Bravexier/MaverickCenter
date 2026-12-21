// Les lignes que le journal, l'historique et les lots déjà déposés citent avec la clé d'AVANT les migrations 0153 et 0154 (chantier 5, tranche 1), traduites vers la
// clé d'aujourd'hui : un lot passé reste rejouable et annulable, comme ceux d'avant la 0137 (table logique du lot). Pur : aucune dépendance (skill site-version-portable).
//   monstre_attaque_type  { monstre_id, attaque_rang, rang, … }  ->  { attaque_id: '<monstre_id>#attaque:<attaque_rang>', rang, … }
//   monstre_capacite_valeur { monstre_id, rang, numero, … }      ->  { capacite_id: '<monstre_id>#capacite:<rang>', numero, … }
//   monstre_attaque, monstre_capacite { monstre_id, rang, … }    ->  { id: '<monstre_id>#attaque:<rang>' | '#capacite:<rang>', monstre_id, rang, … }
// La clé est celle de la CITATION d'une ligne (clé, avant, apres) ; une ligne déjà à la forme d'aujourd'hui passe telle quelle. `classe_annexe` (retirée) et la colonne
// `annexe_rang` de classe_annexe_entree n'ont pas de traduction sans la base (la magie de la ligne se lit dans classe_annexe, que la 0153 a retirée) : ces lots restent
// ce qu'ils sont, et le contrôle d'un lot les refuse (colonne ou table inconnue).

import { operationDAvant0163 } from './lignes-d-avant-0163.mjs';
import { operationDAvant0178 } from './lignes-d-avant-0178.mjs';

const estUnObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** L'identifiant d'une capacité (`capacite`) ou d'une attaque (`attaque`) de carte de monstre : `<monstre_id>#<genre>:<rang>` (CHECK de la 0154). */
export const idDeSousLigneDeMonstre = (monstreId, genre, rang) => `${monstreId}#${genre}:${rang}`;

/** Les mêmes propriétés, `premieres` d'abord (dans l'ordre donné), le reste après dans son ordre, sans `retirees`. */
function remanier(ligne, premieres, retirees) {
  const sortie = { ...premieres };
  for (const [c, v] of Object.entries(ligne)) if (!(c in sortie) && !retirees.includes(c)) sortie[c] = v;
  return sortie;
}

/** Une ligne de `monstre_attaque_type` qui écrit `libelle` (avant la 0192) : `libelle_ecriture` à sa place, NULL quand le libellé redit `type` (même objet sans `libelle`). */
function ecritureDAvant0192(ligne) {
  if (!Object.hasOwn(ligne, 'libelle')) return ligne;
  return Object.fromEntries(Object.entries(ligne).map(([c, v]) => (c === 'libelle'
    ? ['libelle_ecriture', typeof ligne.type === 'string' && v === ligne.type ? null : v] : [c, v])));
}

const aMonstreEtRang = (l, colonneRang) => typeof l.monstre_id === 'string' && Number.isInteger(l[colonneRang]);

/**
 * La ligne (ou la clé, avec `cle: true`) d'une table, à la forme d'aujourd'hui ; telle quelle si elle y est déjà ou si la table n'a pas changé. La clé d'une
 * attaque ou d'une capacité de carte n'est plus que son `id`.
 */
export function ligneDAujourdhui(table, ligne, { cle = false } = {}) {
  if (!estUnObjet(ligne)) return ligne;
  switch (table) {
    case 'monstre_attaque_type': {
      // la 0192 : `libelle` (copie du type) n'existe plus ; l'écriture d'origine, `libelle_ecriture`, n'est gardée que si elle diffère de `type` (NULL sinon)
      const lue = cle ? ligne : ecritureDAvant0192(ligne);
      if (lue.attaque_id !== undefined || !aMonstreEtRang(lue, 'attaque_rang')) return lue;
      return remanier(lue, { attaque_id: idDeSousLigneDeMonstre(lue.monstre_id, 'attaque', lue.attaque_rang) }, ['monstre_id', 'attaque_rang']);
    }
    case 'monstre_capacite_valeur':
      if (ligne.capacite_id !== undefined || !aMonstreEtRang(ligne, 'rang')) return ligne;
      return remanier(ligne, { capacite_id: idDeSousLigneDeMonstre(ligne.monstre_id, 'capacite', ligne.rang) }, ['monstre_id', 'rang']);
    case 'monstre_attaque':
    case 'monstre_capacite':
      if (ligne.id !== undefined || !aMonstreEtRang(ligne, 'rang')) return ligne;
      {
        const id = idDeSousLigneDeMonstre(ligne.monstre_id, table === 'monstre_attaque' ? 'attaque' : 'capacite', ligne.rang);
        return cle ? { id } : remanier(ligne, { id }, []);
      }
    default:
      return ligne;
  }
}

/** Une opération de lot, de journal ou d'historique ({ table, cle, avant, apres, … }) dont la clé et les valeurs sont à la forme d'aujourd'hui. */
export function operationDAujourdhui(o0) {
  if (!estUnObjet(o0)) return o0;
  const o = operationDAvant0178(operationDAvant0163(o0)); // les tables fondues par la 0163 (race_onglet, race_magie_onglet) vers leur forme d'aujourd'hui ; les lectures archivées du Mode Hyper (0178) sur leur table
  const table = o.table ?? o.table_nom;
  const cle = ligneDAujourdhui(table, o.cle, { cle: true });
  const avant = ligneDAujourdhui(table, o.avant);
  const apres = ligneDAujourdhui(table, o.apres);
  if (cle === o.cle && avant === o.avant && apres === o.apres) return o;
  return { ...o, cle, avant, apres };
}
