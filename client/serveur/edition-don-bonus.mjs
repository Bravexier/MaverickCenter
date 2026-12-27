// Les bonus chiffrés d'un don (table don_bonus, migrations 0198 et 0199 ; décisions R502, R506 à R510), écrits depuis le site de dev : le domaine de la table pour serveur/edition.mjs
// (DOMAINES), leur lecture par la page d'une classe ou d'une race, et le nom d'un bonus là où un lot, le journal ou un refus le cite. Un bonus :
//   - appartient à un seul don (don de classe, entrée du tableau annexe d'une classe, don de race), donné à sa création ; il ne change pas de don ;
//   - se juge sur sa ligne entière, à la création comme à la modification : les contraintes de la base (data/schema.sql) sont dites ici en clair, et un don
//     qui n'est pas un passif n'en porte aucun ;
//   - reçoit son numéro du service, jamais redonné (edition-journal.mjs#donnerUnNumero) ; un lot de changements donne le sien, réservé de la même façon ;
//   - part avec son don, noté au journal avant lui : un don de classe par serveur/edition.mjs#retirerLesReglesDuDon, les deux autres par retirerLesBonusDe.
// Les outils communs du service (refus, ErreurEdition, reference) sont donnés par serveur/edition.mjs, sans import en retour.
import {
  admetLeMoment, cibleDuBonus, conditionDuBonus, conditionsDeLaCible, mesuresDeLaCible, nomDuTypeDeDegats, sujetDuBonus, texteDuBonus,
} from '../src/lib/don-bonus.mjs';
import { donnerUnNumero, lireLigne } from './edition-journal.mjs';

/** Les trois sortes de dons qui donnent un bonus : la colonne de don_bonus qui cite chacune, sa table, et la colonne de cette table qui dit sa classe ou sa race. */
const DONS = Object.freeze([
  { colonne: 'capacite_id', table: 'capacite', de: 'classe_id', introuvable: 'Don introuvable' },
  { colonne: 'entree_id', table: 'classe_annexe_entree', de: 'classe_id', introuvable: 'Entrée du tableau annexe introuvable' },
  { colonne: 'race_don_id', table: 'race_don', de: 'race_id', introuvable: 'Don de race introuvable' },
]);
const LESQUELS = 'un don de classe, une entrée du tableau annexe ou un don de race';
/** Les colonnes de don_bonus qui disent à quel don un bonus appartient : aucune ne se modifie. */
export const COLONNES_DU_DON = Object.freeze(DONS.map((d) => d.colonne));

/** Une base d'avant la migration 0198 n'a pas la table : elle se lit sans bonus. */
const aLesBonus = (db) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'don_bonus'").get());

/** Le nom du don d'un bonus ; un don de race sans nom se dit par son ethnie, un don parti par son identifiant. */
function nomDuDon(db, bonus) {
  const { colonne, table } = DONS.find((d) => bonus[d.colonne]) ?? {};
  if (!table) return null;
  const don = lireLigne(db, table, { id: bonus[colonne] });
  return don?.nom || don?.etiquette || bonus[colonne];
}
/**
 * Vrai si un coup de la fiche peut être de ce type de dégâts : un type physique (« physique » les vise tous les trois, lib/fiche-moteur.mjs#degatsRecus) ou
 * celui d'une magie. Ni « sonore » ni « acide ».
 */
const peutEtreUnCoup = (t) => t.magie_id !== null || ['estoc', 'taille', 'frappe', 'physique'].includes(t.id);
/** Tous les types de dégâts de la base avec leur nom : [{ id, magie_id, magie }], les physiques et le reste d'abord, puis les magies dans leur ordre. */
const typesDeDegats = (db) => db.prepare('SELECT t.id, t.magie_id, m.nom AS magie FROM type_degats t LEFT JOIN magie m ON m.id = t.magie_id ORDER BY m.ordre, t.id').all();
/** Les types de dégâts que le formulaire propose, par leur nom : [{ valeur, libelle }], ceux qu'un coup de la fiche peut être. */
export const typesDeDegatsNommes = (db) => typesDeDegats(db).filter(peutEtreUnCoup).map((t) => ({ valeur: t.id, libelle: nomDuTypeDeDegats(t.id, t.magie) }));
/** Le nom d'un type de dégâts d'un bonus en place, proposé ou non ; null pour un type inconnu. */
const nomDuTypeEnPlace = (db, id) => {
  const t = typesDeDegats(db).find((x) => x.id === id);
  return t ? nomDuTypeDeDegats(t.id, t.magie) : null;
};
/** Les noms qu'une phrase de bonus écrit : la famille d'armes, la posture et le type de dégâts (lib/don-bonus.mjs#texteDuBonus). */
const nomsDe = (db, bonus) => ({
  famille: bonus.arme_famille_id ? lireLigne(db, 'arme_famille', { id: bonus.arme_famille_id })?.nom ?? null : null,
  posture: bonus.posture_id ? lireLigne(db, 'posture', { id: bonus.posture_id })?.nom ?? null : null,
  type: bonus.type_degats_id ? nomDuTypeEnPlace(db, bonus.type_degats_id) : null,
});
/** Un bonus en une ligne, chaque limite par son nom (« Portée des armes (Bombes) +2 »). */
const enClair = (db, bonus) => texteDuBonus(bonus, nomsDe(db, bonus));

/**
 * Un bonus nommé par son don et ce qu'il change, sans combien : un nom qui reste le même quand sa valeur change (« « Fidélité » : Armure magique (AM) de base ») ;
 * null si la ligne ne dit pas les deux (une partie de ligne d'un lot, dont le bonus est parti).
 */
export function nomDUnBonus(db, bonus) {
  const don = bonus?.cible ? nomDuDon(db, bonus) : null;
  if (!don) return null;
  const noms = nomsDe(db, bonus);
  return `« ${don} » : ${sujetDuBonus(bonus, noms)}${conditionDuBonus(bonus, noms)}`;
}

/** Les colonnes qui distinguent deux bonus d'un même don (les index uniques de la table). */
const DIMENSIONS = ['cible', 'arme_famille_id', 'arme_genre', 'condition', 'posture_id', 'mesure', 'zone', 'type_degats_id'];
/** La ligne par laquelle le don de `bonus` donne déjà ce bonus (mêmes DIMENSIONS), hors la ligne `sauf`. */
function memeBonus(db, bonus, sauf) {
  const { colonne } = DONS.find((d) => bonus[d.colonne]);
  return db.prepare(`SELECT * FROM don_bonus WHERE "${colonne}" = ? ${DIMENSIONS.map((c) => `AND ${c} IS ?`).join(' ')} AND id IS NOT ?`)
    .get(bonus[colonne], ...DIMENSIONS.map((c) => bonus[c] ?? null), sauf);
}
/**
 * La ligne du même don dont le choix sur la fiche contredit celui de `bonus`, hors la ligne `sauf`, ou null : une fiche ne porte qu'un choix par don, une
 * famille d'armes ou un endroit du corps (R510).
 */
function autreChoix(db, bonus, sauf) {
  const contraire = bonus.arme_genre === 'choisie' ? 'zone' : bonus.zone === 'choisie' ? 'arme_genre' : null;
  if (!contraire) return null;
  const { colonne } = DONS.find((d) => bonus[d.colonne]);
  return db.prepare(`SELECT * FROM don_bonus WHERE "${colonne}" = ? AND ${contraire} = 'choisie' AND id IS NOT ?`).get(bonus[colonne], sauf) ?? null;
}

/** Vrai si une écriture d'après le lot `lotId` a changé une colonne de ce bonus : la première qui touche une colonne dit ce que le lot y avait laissé. */
function changeDepuis(db, cle, actuelle, lotId) {
  const lire = (table, filtre = '') => (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)
    ? db.prepare(`SELECT lot_id, rang, avant FROM ${table} WHERE table_nom = 'don_bonus' AND cle = ? AND lot_id > ? AND operation = 'modifier'${filtre}`).all(JSON.stringify(cle), lotId)
    : []);
  const laissees = {};
  const suites = [...lire('modification', " AND etat <> 'conflit'"), ...lire('historique_modification')];
  for (const { avant } of suites.sort((a, b) => a.lot_id.localeCompare(b.lot_id) || a.rang - b.rang)) {
    for (const [colonne, valeur] of Object.entries(JSON.parse(avant))) if (!(colonne in laissees)) laissees[colonne] = valeur;
  }
  return Object.entries(laissees).some(([colonne, valeur]) => (actuelle[colonne] ?? null) !== (valeur ?? null));
}

/** Vrai si un bonus que le lot a modifié a été changé depuis, dans n'importe quelle colonne. */
const bonusChangeDepuis = (db, net, jugement, lotId) => net.genre === 'modifier'
  && (jugement.gardees.length > 0 || jugement.deja.length > 0 || changeDepuis(db, net.cle, lireLigne(db, 'don_bonus', net.cle), lotId));

/** La ligne d'un bonus une fois l'annulation faite : null pour celui que le lot a inséré (il part). */
const bonusRemis = (db, net, colonnes) => {
  if (net.genre === 'inserer') return null;
  if (net.genre === 'supprimer') return net.origine;
  return { ...lireLigne(db, 'don_bonus', net.cle), ...Object.fromEntries((colonnes ?? Object.keys(net.origine)).map((c) => [c, net.origine[c]])) };
};

/**
 * Pourquoi l'annulation d'un lot garde un bonus tel quel (R291 : le site prime), ou null. Un bonus se juge en entier, sa valeur ne voulant rien dire sans sa
 * cible : changé depuis le lot, dans n'importe quelle colonne, il n'est pas remis colonne par colonne ; et le don ne reçoit pas deux fois le même.
 * @param {{ genre: string, cle: object, origine: object | null }} net la ligne de l'effet net du lot
 * @param {{ remises: string[], deja: string[], gardees: object[] }} jugement lib/lot-de-changements.mjs#jugerLAnnulation
 */
export function motifDeGarderUnBonus(db, net, jugement, lotId) {
  if (net.genre === 'inserer') return null; // retiré seulement s'il vaut encore en entier ce que le lot a inséré
  if (bonusChangeDepuis(db, net, jugement, lotId)) return 'Rien à remettre : ce bonus a été changé depuis (le site prime), il est gardé en entier.';
  const remis = bonusRemis(db, net, jugement.remises);
  const autre = memeBonus(db, remis, net.cle.id);
  if (autre) return `Rien à remettre : « ${nomDuDon(db, autre)} » donne déjà ce bonus : ${enClair(db, autre)}.`;
  const choix = autreChoix(db, remis, net.cle.id);
  return choix ? `Rien à remettre : « ${nomDuDon(db, choix)} » demande déjà un autre choix sur la fiche : ${enClair(db, choix)}.` : null;
}

/**
 * La ligne du lot qui occupe la place que `net` doit reprendre, et dont l'annulation la libère (elle s'annule donc d'abord) ; null si la place est libre, ou
 * si ce qui l'occupe ne s'annulera pas. `actives` : les bonus du lot encore à remettre, chacun avec son jugement ({ net, jugement }).
 */
export function ligneQuiTientLaPlace(db, net, jugement, actives, lotId) {
  if (net.genre === 'inserer' || bonusChangeDepuis(db, net, jugement, lotId)) return null;
  const autre = memeBonus(db, bonusRemis(db, net), net.cle.id);
  const tient = autre && actives.find((a) => a.net.cle.id === autre.id && a.net.genre !== 'supprimer');
  if (!tient) return null;
  if (tient.net.genre === 'inserer') return tient.jugement.gardees.length ? null : tient.net;
  if (bonusChangeDepuis(db, tient.net, tient.jugement, lotId)) return null;
  return cleDeLaPlace(bonusRemis(db, tient.net)) === cleDeLaPlace(autre) ? null : tient.net;
}

/** Ce qu'un don ne donne qu'une fois : le don, et ce qui distingue deux de ses bonus (DIMENSIONS). */
const cleDeLaPlace = (b) => JSON.stringify([...COLONNES_DU_DON, ...DIMENSIONS].map((c) => b[c] ?? null));

/**
 * L'ordre dans lequel une annulation défait les bonus `nets` : à chaque pas, le premier dont la place est libre ; à défaut, le premier (il sera gardé).
 */
export function ordreDesBonus(db, nets) {
  if (!nets.length) return [];
  const places = new Map(db.prepare('SELECT * FROM don_bonus').all().map((b) => [b.id, cleDeLaPlace(b)]));
  const restent = [...nets];
  const ordre = [];
  const libre = (net) => {
    if (net.genre === 'inserer' || (net.genre === 'modifier' && !places.has(net.cle.id))) return true;
    const place = cleDeLaPlace(bonusRemis(db, net));
    return ![...places].some(([id, autre]) => id !== net.cle.id && autre === place);
  };
  while (restent.length) {
    const [net] = restent.splice(Math.max(restent.findIndex(libre), 0), 1);
    ordre.push(net);
    if (net.genre === 'inserer') places.delete(net.cle.id);
    else if (net.genre === 'supprimer' || places.has(net.cle.id)) places.set(net.cle.id, cleDeLaPlace(bonusRemis(db, net)));
  }
  return ordre;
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
    const quoi = `Bonus de « ${don} » (${cible.libelle})`;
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
    const suite = limites({ db, ligne: { ...ligne }, saisies, avant, cible, quoi, annulation });
    const entiere = { ...ligne, ...suite };
    const autre = memeBonus(db, entiere, avant?.id ?? null);
    if (autre) throw new ErreurEdition(409, `« ${don} » donne déjà ce bonus : ${enClair(db, autre)}. Modifiez celui-là.`);
    const choix = annulation ? null : autreChoix(db, entiere, avant?.id ?? null);
    if (choix) throw refus(`${quoi} : la fiche ne demande qu’un seul choix par don ; « ${don} » a déjà « ${enClair(db, choix)} ».`);
    return suite;
  }

  /**
   * Les limites d'un bonus (armes, endroit, type de dégâts, posture, mesure, condition), jugées contre sa cible : refusées quand l'opération les donne, sinon
   * vidées (la cible ou la progression a changé). `ligne` est la ligne entière. Rend les colonnes à vider.
   */
  function limites({ db, ligne, saisies, avant, cible, quoi, annulation }) {
    const suite = {};
    const donnee = (colonne) => (saisies[colonne] ?? null) !== null && saisies[colonne] !== '';
    const ecarter = (colonne, raison) => {
      if ((ligne[colonne] ?? null) === null) return;
      if (donnee(colonne)) throw refus(`${quoi} : ${raison}.`);
      suite[colonne] = null;
      ligne[colonne] = null;
    };
    if (!cible.armes) {
      ecarter('arme_famille_id', 'ce bonus ne porte pas sur les armes ; retirez la famille d’armes');
      ecarter('arme_genre', 'ce bonus ne porte pas sur les armes ; retirez le genre d’armes');
    } else if ((ligne.arme_famille_id ?? null) !== null && (ligne.arme_genre ?? null) !== null) {
      // l'une remplace l'autre quand l'opération n'en donne qu'une
      const precis = 'une famille d’armes précise ou un genre d’armes, pas les deux';
      if (donnee('arme_famille_id') && donnee('arme_genre')) throw refus(`${quoi} : ${precis}.`);
      ecarter(donnee('arme_genre') ? 'arme_famille_id' : 'arme_genre', precis);
    }
    if (!cible.endroit) ecarter('zone', 'ce bonus ne protège pas un endroit du corps ; retirez l’endroit');
    if (!cible.typeDeDegats) ecarter('type_degats_id', 'ce bonus ne porte pas sur un type de dégâts ; retirez-le');
    if (!admetLeMoment(cible.valeur)) ecarter('posture_id', 'ce bonus ne prend pas la posture : il vaut tout le temps');
    if ((ligne.pas ?? null) === null) ecarter('mesure', 'ce qui se compte à la place des niveaux demande une augmentation et son nombre');
    if (!mesuresDeLaCible(cible.valeur).length) ecarter('mesure', 'ce bonus ne se compte pas sur la santé ou le chakra du moment');
    const condition = ligne.condition ?? null;
    if (condition !== null && !conditionsDeLaCible(cible.valeur).some((c) => c.valeur === condition)) {
      throw refus(`${quoi} : cette condition ne va pas avec ce bonus${condition === 'premier_coup_du_tour' ? ' ; « premier coup du tour » ne vaut que pour les dégâts reçus' : ''}.`);
    }
    const famille = ligne.arme_famille_id ?? null;
    // la liste du formulaire (serveur/edition.mjs#listes) : les familles qui se maîtrisent (R45)
    if (famille !== null && famille !== avant?.arme_famille_id && lireLigne(db, 'arme_famille', { id: famille })?.maitrisable !== 1) {
      throw refus(`${quoi} : famille d’armes inconnue (${famille}).`);
    }
    if ((ligne.posture_id ?? null) !== null && !lireLigne(db, 'posture', { id: ligne.posture_id })) throw refus(`${quoi} : posture inconnue (${ligne.posture_id}).`);
    const type = ligne.type_degats_id ?? null;
    if (type !== null) {
      const connu = lireLigne(db, 'type_degats', { id: type });
      if (!connu) throw refus(`${quoi} : type de dégâts inconnu (${type}).`);
      // un bonus déjà posé avec un tel type reste lisible et se corrige ; une annulation le remet (R291)
      if (!peutEtreUnCoup(connu) && type !== avant?.type_degats_id && !annulation) {
        throw refus(`${quoi} : aucun coup de la fiche ne peut être de dégâts « ${nomDuTypeEnPlace(db, type)} » (ni un type physique, ni une magie) ; choisissez un autre type.`);
      }
    }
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
      return `Bonus de « ${nomDuDon(ctx.db, apres)} » modifié : ${nouveau}${nouveau === ancien ? '' : `, au lieu de ${ancien}`}`;
    },
    creer(ctx, valeurs, op) {
      const { db, w } = ctx;
      const donnes = DONS.filter((d) => valeurs[d.colonne]);
      if (!donnes.length) throw refus(`Nouveau bonus : dites à quel don il appartient (${LESQUELS}).`);
      if (donnes.length > 1) throw refus(`Nouveau bonus : il appartient à un seul don (${LESQUELS}).`);
      const [{ colonne, table, introuvable }] = donnes;
      const id = colonne === 'capacite_id' ? reference(ctx, valeurs.capacite_id, 'capacite') : valeurs[colonne];
      if (!lireLigne(db, table, { id })) throw new ErreurEdition(404, `${introuvable} : ${id}`);
      const ligne = {
        capacite_id: null, entree_id: null, race_don_id: null, arme_famille_id: null, arme_genre: null, pas: null, niveaux: null, mesure: null,
        condition: null, posture_id: null, zone: null, type_degats_id: null, ...valeurs, [colonne]: id,
      };
      Object.assign(ligne, verifier(ctx, ligne, valeurs));
      const numero = numeroDe(ctx, op);
      w.inserer('don_bonus', { id: numero, ...ligne });
      return { id: numero, resume: `Bonus ajouté à « ${nomDuDon(db, ligne)} » : ${enClair(db, ligne)}` };
    },
    supprimer(ctx, cle, op) {
      const { db, w } = ctx;
      const bonus = lireLigne(db, 'don_bonus', cle);
      if (!bonus) {
        // un retrait qu'un ajout du même envoi suit (`present`) se refuse comme une modification
        if (op?.present) throw BONUS.disparu(cle);
        // déjà retiré (autre onglet, autre personne, ou avec son don dans le même lot) : rien à faire ; l'API, elle, ne trouve pas la ligne
        if (ctx.voie === 'route') throw new ErreurEdition(404, `Bonus introuvable : ${cle?.id}`);
        return { resume: null };
      }
      w.supprimer('don_bonus', { id: bonus.id });
      return { resume: `Bonus retiré de « ${nomDuDon(db, bonus)} » : ${enClair(db, bonus)}` };
    },
    /** Le refus d'une modification dont la ligne n'est plus là ; la page s'y retrouve par la table et la clé. */
    disparu: (cle) => new ErreurEdition(404, 'Ce bonus a déjà été retiré (autre onglet ou autre personne) : il ne se modifie plus.', { table: 'don_bonus', cle }),
  };

  return { don_bonus: BONUS };
}
