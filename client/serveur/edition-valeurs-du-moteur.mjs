// Les valeurs chiffrées du moteur de la fiche, modifiables depuis le site de dev (R367, chantier 14, troisième lot) : niveaux, seuils par niveau, constantes de
// règle, paliers d'entraînement, bonus d'initiative et paliers de résistance (lib/edition-modele.mjs#TABLES ; bornes et cohérences : lib/valeurs-du-moteur.mjs).
//   - les écritures « brutes » tirées d'un nombre sont refaites par le service, jamais saisies : `resultat_brut` d'un palier d'entraînement (« 5% d'acquis »),
//     `bonus_brut` d'un bonus d'initiative (« +2 initiative »), `effet_brut` d'un palier de résistance quand son multiplicateur change et a une écriture sûre
//     (« dégâts subis ÷3 », lib/valeurs-du-moteur.mjs#effetDeResistance) ; un multiplicateur sans écriture sûre demande l'effet dans le même lot ;
//   - la ligne « raté » de l'entraînement ne se modifie pas ;
//   - une valeur DOUBLÉE ailleurs suit : `armure.unites_par_materiau` entre dans le calcul de l'AP, de l'AM et du prix des armures et boucliers enregistrés
//     (lib/armures-db.mjs#entreesDesCalculs, R207 (1)) : les lignes qui changent sont refaites dans le même lot (edition-armures.mjs#suivreLesValeursCalculees) ;
//   - à la fin d'un lot qui a écrit l'une de ces tables, `verifierLesValeursDuMoteur` juge l'état APRÈS le lot (comme edition.mjs#verifierLesOngletsTouches) :
//     une borne dépassée est un refus 400, un désaccord entre lignes un refus 409, et rien n'est écrit (l'appelant annule la transaction).
// Les vues et le service relisent la base vivante ; le navigateur relit GET /api/fiche/regles/ (serveur/regles-de-la-fiche.mjs).
import { suivreLesValeursCalculees } from './edition-armures.mjs';
import {
  bonusBrutDInitiative, effetDeResistance, fautesDeLEntrainement, fautesDeLInitiative, fautesDesConstantes, fautesDesNiveaux, fautesDesPaliersDeResistance,
  fautesDesSeuils, resultatDeLEntrainement,
} from '../src/lib/valeurs-du-moteur.mjs';

/** Les tables dont une écriture déclenche le contrôle de fin de lot. */
export const TABLES_DES_VALEURS_DU_MOTEUR = Object.freeze([
  'niveau_global', 'seuil_niveau', 'regle_constante', 'entrainement_palier', 'initiative_agilite', 'resistance_palier',
]);

/** La constante dont les armures et boucliers enregistrés tirent des valeurs calculées (lib/armures-db.mjs#entreesDesCalculs). */
const CONSTANTE_DES_ARMURES = 'armure.unites_par_materiau';

/** Les domaines d'écriture (serveur/edition.mjs#DOMAINES) : les colonnes « brutes » que le service refait quand le nombre dont elles sont tirées change. */
export function domainesDesValeursDuMoteur({ refus, ErreurEdition }) {
  return {
    regle_constante: {
      deriver(ctx, avant, apres) {
        if (apres.id === CONSTANTE_DES_ARMURES && apres.valeur !== avant.valeur) suivreLesValeursCalculees(ctx, ErreurEdition);
      },
    },
    entrainement_palier: {
      colonnes(_ctx, ligne, valeurs, avant) {
        if (avant.rate === 1) throw refus('Palier d’entraînement : la ligne « raté » ne se modifie pas (aucun bonus).');
        return 'bonus_acquis_pct' in valeurs ? { resultat_brut: resultatDeLEntrainement(ligne.bonus_acquis_pct) } : {};
      },
    },
    initiative_agilite: {
      colonnes(_ctx, ligne, valeurs) {
        return 'bonus' in valeurs ? { bonus_brut: bonusBrutDInitiative(ligne.bonus) } : {};
      },
    },
    resistance_palier: {
      colonnes(_ctx, ligne, valeurs, avant) {
        // le multiplicateur est ce que le calcul des dégâts applique (R98) ; l'effet, son écriture : refaite quand elle est sûre (et jamais saisie autrement),
        // écrite par celui qui modifie sinon (un multiplicateur sans écriture sûre : 0,4 ; 2,5)
        const sur = effetDeResistance(ligne.multiplicateur);
        const change = 'multiplicateur' in valeurs && valeurs.multiplicateur !== avant.multiplicateur;
        if (sur !== null) {
          if ('effet_brut' in valeurs && valeurs.effet_brut !== sur) {
            throw refus(`Palier de résistance ${avant.libelle} : l’effet se refait du multiplicateur ${ligne.multiplicateur} (« ${sur} ») ; il ne s’écrit seul que pour un multiplicateur sans écriture sûre.`);
          }
          return ligne.effet_brut !== sur ? { effet_brut: sur } : {};
        }
        if (change && !('effet_brut' in valeurs)) {
          throw refus(`Palier de résistance ${avant.libelle} : le multiplicateur ${ligne.multiplicateur} n’a pas d’écriture sûre (=0, ÷n, xn) ; écrivez aussi l’effet (« effet_brut ») dans le même lot.`);
        }
        return {};
      },
    },
  };
}

const lignes = (db, sql) => db.prepare(sql).all().map((l) => ({ ...l }));

/** Les fautes de chaque table écrite par le lot, lues dans la base (état après le lot). */
function fautesDeLEtat(db, touchees) {
  const fautes = [];
  if (touchees.has('niveau_global')) fautes.push(...fautesDesNiveaux(lignes(db, 'SELECT niveau, xp_min, puissance_magique, de_attributs_min, de_attributs_max FROM niveau_global')));
  if (touchees.has('seuil_niveau')) fautes.push(...fautesDesSeuils(lignes(db, 'SELECT regle, niveau_min, valeur FROM seuil_niveau')));
  const constantes = touchees.has('regle_constante') || touchees.has('entrainement_palier') ? lignes(db, 'SELECT id, valeur, unite FROM regle_constante') : null;
  if (touchees.has('regle_constante')) fautes.push(...fautesDesConstantes(constantes));
  if (touchees.has('regle_constante') || touchees.has('entrainement_palier')) {
    const plafond = constantes.find((c) => c.id === 'entrainement.bonus_max_pct')?.valeur ?? null;
    fautes.push(...fautesDeLEntrainement(lignes(db, 'SELECT de_min, bonus_acquis_pct, rate FROM entrainement_palier'), plafond));
  }
  if (touchees.has('initiative_agilite')) fautes.push(...fautesDeLInitiative(lignes(db, 'SELECT agilite, bonus FROM initiative_agilite')));
  if (touchees.has('resistance_palier')) fautes.push(...fautesDesPaliersDeResistance(lignes(db, 'SELECT id, libelle, valeur_min, valeur_max, multiplicateur, ordre FROM resistance_palier')));
  return fautes;
}

/**
 * Refuse (avant le COMMIT ; l'appelant annule) un lot qui laisse ces valeurs hors de leurs bornes (400) ou en désaccord entre elles (409). Un lot qui
 * n'écrit aucune de ces tables n'est pas contrôlé.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ lignes: { table: string }[] }} w le lot en cours (serveur/edition-journal.mjs#ouvrirLot)
 * @param {typeof Error} Erreur ErreurEdition : (statut, message, details)
 */
export function verifierLesValeursDuMoteur(db, w, Erreur) {
  const touchees = new Set(w.lignes.map((l) => l.table).filter((t) => TABLES_DES_VALEURS_DU_MOTEUR.includes(t)));
  if (!touchees.size) return;
  const fautes = fautesDeLEtat(db, touchees);
  if (!fautes.length) return;
  const messages = [...new Set(fautes.map((f) => f.message))];
  const statut = fautes.some((f) => f.genre === 'borne') ? 400 : 409;
  throw new Erreur(statut, `Valeurs du moteur de la fiche : ${messages.join(' ; ')}.`, { defauts: messages });
}
