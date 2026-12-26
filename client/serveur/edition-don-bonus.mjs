// Les bonus chiffrés d'un don (table don_bonus, migration 0198 ; décision R502), écrits depuis le site de dev : le domaine de la table pour serveur/edition.mjs
// (DOMAINES), leur lecture par la page d'une classe ou d'une race, et le nom d'un bonus là où un lot, le journal ou un refus le cite. Un bonus :
//   - appartient à un seul don (don de classe, entrée du tableau annexe d'une classe, don de race), donné à sa création ; il ne change pas de don ;
//   - se juge sur sa ligne entière, à la création comme à la modification : les contraintes de la base (data/schema.sql) sont dites ici en clair, et un don
//     qui n'est pas un passif n'en porte aucun ;
//   - reçoit son numéro du service, jamais redonné (edition-journal.mjs#donnerUnNumero) ; un lot de changements donne le sien, réservé de la même façon ;
//   - part avec son don, noté au journal avant lui : un don de classe par serveur/edition.mjs#retirerLesReglesDuDon, les deux autres par retirerLesBonusDe.
// Les outils communs du service (refus, ErreurEdition, reference) sont donnés par serveur/edition.mjs, sans import en retour.
import { cibleDuBonus, conditionDuBonus, sujetDuBonus, texteDuBonus } from '../src/lib/don-bonus.mjs';
import { donnerUnNumero, lireLigne } from './edition-journal.mjs';

/** Les trois sortes de dons qui donnent un bonus : la colonne de don_bonus qui cite chacune, sa table, et la colonne de cette table qui dit sa classe ou sa race. */
const DONS = Object.freeze([
  { colonne: 'capacite_id', table: 'capacite', de: 'classe_id', introuvable: 'Don introuvable' },
  { colonne: 'entree_id', table: 'classe_annexe_entree', de: 'classe_id', introuvable: 'Entrée du tableau annexe introuvable' },
  { colonne: 'race_don_id', table: 'race_don', de: 'race_id', introuvable: 'Don de race introuvable' },
]);
const LESQUELS = 'un don de classe, une entrée du tableau annexe ou un don de race';

/** Une base d'avant la migration 0198 n'a pas la table : elle se lit sans bonus. */
const aLesBonus = (db) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'don_bonus'").get());

/** Le nom du don d'un bonus ; un don de race sans nom se dit par son ethnie, un don parti par son identifiant. */
function nomDuDon(db, bonus) {
  const { colonne, table } = DONS.find((d) => bonus[d.colonne]) ?? {};
  if (!table) return null;
  const don = lireLigne(db, table, { id: bonus[colonne] });
  return don?.nom || don?.etiquette || bonus[colonne];
}
const familleDe = (db, bonus) => ({ famille: bonus.arme_famille_id ? lireLigne(db, 'arme_famille', { id: bonus.arme_famille_id })?.nom ?? null : null });
/** Un bonus en une ligne, sa famille d'armes par son nom (« Portée des armes (Bombes) +2 »). */
const enClair = (db, bonus) => texteDuBonus(bonus, familleDe(db, bonus));

/**
 * Un bonus nommé par son don et ce qu'il change, sans combien : un nom qui reste le même quand sa valeur change (« « Fidélité » : Armure magique (AM) de base ») ;
 * null si la ligne ne dit pas les deux (une partie de ligne d'un lot, dont le bonus est parti).
 */
export function nomDUnBonus(db, bonus) {
  const don = bonus?.cible ? nomDuDon(db, bonus) : null;
  return don && `« ${don} » : ${sujetDuBonus(bonus, familleDe(db, bonus))}${conditionDuBonus(bonus)}`;
}

/**
 * Les bonus des dons d'une classe ou d'une race : { [id du don]: ses lignes de don_bonus, dans l'ordre de leur numéro }. `colonne` : la sorte de don
 * (« capacite_id », « entree_id », « race_don_id ») ; `id` : la classe ou la race.
 */
export function bonusParDon(db, colonne, id) {
  const { table, de } = DONS.find((d) => d.colonne === colonne);
  const sortie = {};
  if (!aLesBonus(db)) return sortie;
  for (const b of db.prepare(`SELECT b.* FROM don_bonus b JOIN "${table}" d ON d.id = b."${colonne}" WHERE d."${de}" = ? ORDER BY b.id`).all(id)) (sortie[b[colonne]] ??= []).push(b);
  return sortie;
}

/**
 * Retire, notés au journal par `w`, les bonus d'un don de race ou d'une entrée du tableau annexe (`table`, `id`) avant qu'un lot retire cette ligne : la cascade
 * du schéma les emporterait hors du journal, et l'annulation du lot ne les remettrait pas. Une autre table n'a rien ici.
 */
export function retirerLesBonusDe(db, w, table, id) {
  const colonne = DONS.find((d) => d.table === table)?.colonne;
  if (!colonne || !aLesBonus(db)) return;
  for (const b of db.prepare(`SELECT id FROM don_bonus WHERE "${colonne}" = ? ORDER BY id`).all(id)) w.supprimer('don_bonus', { id: b.id });
}

/**
 * Le domaine des bonus d'un don ({ don_bonus: { colonnes, resume, creer, supprimer } }) : voir serveur/edition.mjs#DOMAINES.
 * @param {{ refus: Function, ErreurEdition: Function, reference: Function }} outils
 */
export function domainesDesBonusDesDons({ refus, ErreurEdition, reference }) {
  /**
   * La forme d'un bonus sur sa ligne entière, puis son unicité (un don ne donne qu'une fois le même bonus : même cible, même famille, même condition). `saisies` :
   * les valeurs de l'opération ; `avant` : la ligne en place, null à la création. Rend les colonnes qui suivent : la famille part quand la cible n'est plus
   * celle des armes, sauf si l'opération la donne (refus).
   */
  function verifier({ db, annulation = false }, ligne, saisies, avant = null) {
    const cible = cibleDuBonus(ligne.cible);
    const don = nomDuDon(db, ligne);
    const quoi = `Bonus de ${don} (${cible.libelle})`;
    const { colonne, table } = DONS.find((d) => ligne[d.colonne]);
    // la fiche ne compte que les passifs (R128, lib/fiche-moteur.mjs#bonusDesDons) ; un don de race n'a pas de type. L'annulation d'un lot remet la ligne
    // d'avant, même si le don a changé de type depuis : elle ne choisit pas ce bonus
    const { type = 'passif' } = lireLigne(db, table, { id: ligne[colonne] }) ?? {};
    if (type !== 'passif' && !annulation) throw refus(`${quoi} : ce don n’est pas un passif ; la fiche ne compte que ce qu’un don donne tout le temps.`);
    const progresse = ligne.pas !== null;
    if (progresse !== (ligne.niveaux !== null)) throw refus(`${quoi} : l’augmentation et son nombre de niveaux vont ensemble ; donnez les deux, ou videz les deux.`);
    if (cible.multiplie) {
      const refuser = (raison) => { throw refus(`${quoi} : la valeur multiplie au lieu de s’ajouter ; ${raison}.`); };
      if (progresse) refuser('elle n’augmente pas avec le niveau');
      if (ligne.condition !== null) refuser('elle ne prend pas de condition');
      if (ligne.valeur < 2) refuser('donnez 2 au moins');
    }
    if (ligne.pas === 0) throw refus(`${quoi} : l’augmentation vaut 0 et ne change rien ; donnez-en une autre, ou videz-la avec son nombre de niveaux.`);
    if (ligne.valeur === 0 && !progresse) throw refus(`${quoi} : la valeur vaut 0 et n’augmente pas avec le niveau ; donnez une valeur ou une augmentation.`);
    const suite = {};
    if (!cible.armes) {
      if (saisies.arme_famille_id) throw refus(`${quoi} : ce bonus ne porte pas sur les armes ; retirez la famille d’armes.`);
      if (ligne.arme_famille_id !== null) suite.arme_famille_id = null;
    } else if (ligne.arme_famille_id !== null && ligne.arme_famille_id !== avant?.arme_famille_id
      && lireLigne(db, 'arme_famille', { id: ligne.arme_famille_id })?.maitrisable !== 1) {
      // la liste du formulaire (serveur/edition.mjs#listes) : les familles qui se maîtrisent (R45)
      throw refus(`${quoi} : famille d’armes inconnue (${ligne.arme_famille_id}).`);
    }
    const autre = db.prepare(`SELECT * FROM don_bonus WHERE "${colonne}" = ? AND cible = ? AND arme_famille_id IS ? AND condition IS ? AND id IS NOT ?`)
      .get(ligne[colonne], ligne.cible, { ...ligne, ...suite }.arme_famille_id, ligne.condition, avant?.id ?? null);
    if (autre) throw new ErreurEdition(409, `${don} donne déjà ce bonus : ${enClair(db, autre)}. Modifiez celui-là.`);
    return suite;
  }

  /** Le numéro d'un bonus neuf : le suivant, ou celui qu'un lot de changements donne (réservé avant l'écriture ; aucune route n'en donne). */
  function numeroDe(ctx, op) {
    if (ctx.voie !== 'lot' || op?.numero === undefined) return donnerUnNumero(ctx.db, 'don_bonus', 'id');
    if (!Number.isInteger(op.numero) || op.numero < 1) throw refus(`Nouveau bonus : numéro ${op.numero} : un entier à partir de 1.`);
    if (lireLigne(ctx.db, 'don_bonus', { id: op.numero })) throw new ErreurEdition(409, `Nouveau bonus : le numéro ${op.numero} est pris.`);
    return op.numero;
  }

  const BONUS = {
    colonnes: (ctx, ligne, valeurs, avant) => verifier(ctx, ligne, valeurs, avant),
    /** Le résumé d'une modification : le don et le bonus, pas le nom des champs. */
    resume(ctx, avant, apres) {
      const [ancien, nouveau] = [enClair(ctx.db, avant), enClair(ctx.db, apres)];
      return `Bonus de ${nomDuDon(ctx.db, apres)} modifié : ${nouveau}${nouveau === ancien ? '' : `, au lieu de ${ancien}`}`;
    },
    creer(ctx, valeurs, op) {
      const { db, w } = ctx;
      const donnes = DONS.filter((d) => valeurs[d.colonne]);
      if (!donnes.length) throw refus(`Nouveau bonus : dites à quel don il appartient (${LESQUELS}).`);
      if (donnes.length > 1) throw refus(`Nouveau bonus : il appartient à un seul don (${LESQUELS}).`);
      const [{ colonne, table, introuvable }] = donnes;
      const id = colonne === 'capacite_id' ? reference(ctx, valeurs.capacite_id, 'capacite') : valeurs[colonne];
      if (!lireLigne(db, table, { id })) throw new ErreurEdition(404, `${introuvable} : ${id}`);
      const ligne = { capacite_id: null, entree_id: null, race_don_id: null, arme_famille_id: null, pas: null, niveaux: null, condition: null, ...valeurs, [colonne]: id };
      verifier(ctx, ligne, valeurs);
      const numero = numeroDe(ctx, op);
      w.inserer('don_bonus', { id: numero, ...ligne });
      return { id: numero, resume: `Bonus ajouté à ${nomDuDon(db, ligne)} : ${enClair(db, ligne)}` };
    },
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const bonus = lireLigne(db, 'don_bonus', cle);
      if (!bonus) throw new ErreurEdition(404, `Bonus introuvable : ${JSON.stringify(cle)}`);
      w.supprimer('don_bonus', { id: bonus.id });
      return { resume: `Bonus retiré de ${nomDuDon(db, bonus)} : ${enClair(db, bonus)}` };
    },
  };

  return { don_bonus: BONUS };
}
