// Les bonus chiffrés d'un don en mode modification (décision R502), côté calcul : le HTML du bloc « Bonus comptés par la fiche », la lecture d'une saisie, les refus
// dits avant l'envoi en nommant le don, et les opérations des seules lignes changées. Pur : ni DOM ni Astro. Le DOM, commun à la page d'une classe et à celle d'une
// race, est dans src/scripts/edition/bonus-des-dons.mjs ; le service reste juge (serveur/edition-don-bonus.mjs).
//   don   = { nom, colonne, id, lignes, supprime? } ; `colonne` : capacite_id (don de classe), entree_id (entrée du tableau annexe) ou race_don_id (don de race) ;
//           `supprime` : le lot retire ce don, ses bonus partent avec lui.
//   ligne = { avant, saisie, retire } ; `avant` : le bonus de la base, null s'il est ajouté ; `saisie` : le texte de chaque champ, '' s'il est vide.
import {
  admetLeMoment, cibleDuBonus, conditionsDeLaCible, GENRES_D_ARMES, mesuresDeLaCible, texteDuBonus,
} from './don-bonus.mjs';
import { optionsDuChoix, TABLES } from './edition-modele.mjs';
import { echapperHtml } from './edition-rendu.mjs';

const CHAMPS = TABLES.don_bonus.colonnes;
const COLONNES = Object.keys(CHAMPS);

/** La liste des armes mêle les genres (R507) et les familles : un genre y porte ce préfixe, qu'aucun identifiant de famille n'a. */
const GENRE = 'genre:';
/** Les champs du formulaire : « armes » tient pour les deux colonnes arme_famille_id et arme_genre. */
const SAISIS = COLONNES.filter((c) => c !== 'arme_genre').map((c) => (c === 'arme_famille_id' ? 'armes' : c));

/** Le texte de chaque champ pour un bonus de la base ; tous vides pour un bonus qu'on ajoute (null). */
export function saisieDuBonus(bonus) {
  const armes = bonus?.arme_genre ? `${GENRE}${bonus.arme_genre}` : bonus?.arme_famille_id;
  return Object.fromEntries(SAISIS.map((c) => [c, String((c === 'armes' ? armes : bonus?.[c]) ?? '')]));
}

/**
 * Ce qu'une cible montre : les armes, l'endroit du corps et le type de dégâts pour les seules cibles qui les visent ; la posture hors des maximums que le moment
 * mesure ; ni progression ni condition pour la Symbiose, qui multiplie. `valeur` : le nom de ce champ.
 */
export function champsMontres(cible) {
  const { armes = false, endroit = false, typeDeDegats = false, multiplie = false } = cibleDuBonus(cible) ?? {};
  return {
    armes, zone: endroit, type_degats_id: typeDeDegats, posture_id: !cibleDuBonus(cible) || admetLeMoment(cible), progression: !multiplie, condition: !multiplie,
    valeur: multiplie ? 'Multiplie par' : `${CHAMPS.valeur.libelle} (+ ou −)`,
  };
}
/** Les champs qu'une cible cache ou montre. */
export const CHAMPS_SELON_LA_CIBLE = Object.freeze(['armes', 'zone', 'type_degats_id', 'posture_id', 'progression', 'condition']);
/** Les choix d'une liste qu'une cible admet : la condition et la mesure dépendent d'elle (conditionsDeLaCible). Rien de choisi : tout est proposé. */
export function choixAdmis(colonne, cible) {
  if (!cibleDuBonus(cible)) return CHAMPS[colonne].choix.map((c) => c.valeur);
  return (colonne === 'condition' ? conditionsDeLaCible(cible) : mesuresDeLaCible(cible)).map((c) => c.valeur);
}

// --- Rendu -------------------------------------------------------------------------------------------------------------------------------------------
/** Les listes du formulaire, telles que le service les donne (serveur/edition.mjs#listes) ; le champ « armes » propose les genres puis les familles. */
function choixDe(colonne, listes) {
  if (colonne === 'armes') return [...GENRES_D_ARMES.map((g) => ({ valeur: `${GENRE}${g.valeur}`, libelle: g.libelle })), ...(listes.famillesDArmes ?? [])];
  return CHAMPS[colonne].choix ?? listes[CHAMPS[colonne].liste] ?? [];
}
/** La liste d'un champ (edition-modele.mjs#optionsDuChoix) ; un bonus ajouté commence par « à choisir », pour qu'aucune cible ne parte sans avoir été voulue. */
function liste(colonne, listes, saisie, { admis = null, vide = null, attributs = '' } = {}) {
  const champ = colonne === 'armes' ? CHAMPS.arme_genre : CHAMPS[colonne];
  const valeur = saisie[colonne];
  const options = optionsDuChoix(vide ? { ...champ, libelleVide: vide } : champ, choixDe(colonne, listes), valeur);
  if (champ.requis && valeur === '') options.unshift({ valeur: '', libelle: '— choisir —' });
  const exclu = (v) => (admis && v && !admis.includes(v) ? ' hidden disabled' : '');
  return `<select class="ed-saisie" data-colonne="${colonne}"${attributs}>${options
    .map((o) => `<option value="${echapperHtml(o.valeur)}"${o.valeur === valeur ? ' selected' : ''}${exclu(o.valeur)}>${echapperHtml(o.libelle)}</option>`).join('')}</select>`;
}
/** Un nombre est un texte : « +5 » et « −2 » se lisent, et le clavier d'un téléphone garde son signe moins (le clavier `numeric` n'en a pas toujours un). */
const nombre = (colonne, valeur, attributs = '') => `<input class="ed-saisie ed-nombre" type="text" autocomplete="off" data-colonne="${colonne}" value="${echapperHtml(valeur)}"${attributs}>`;

/** Une ligne du formulaire : un bonus de la base, ou un bonus qu'on ajoute (null). */
export function htmlDUnBonus(bonus, { colonne, listes = {} }) {
  const saisie = saisieDuBonus(bonus);
  const montres = champsMontres(saisie.cible);
  const cache = (champ) => (montres[champ] ? '' : ' hidden');
  const champListe = (champ, libelle) => `<label class="ed-bonus__champ" data-champ="${champ}"${cache(champ)}><span class="ed-libelle">${libelle}</span>${
    liste(champ, listes, saisie, champ === 'condition' ? { admis: choixAdmis('condition', saisie.cible) } : {})}</label>`;
  const niveaux = colonne === 'race_don_id' ? 'niveaux globaux' : 'niveaux de la classe';
  const { texte, complet } = clairDeLaLigne({ avant: bonus, saisie, retire: false }, listes);
  return `<fieldset class="ed-bonus__ligne"><legend class="ed-bonus__clair${complet ? '' : ' ed-bonus__clair--incomplet'}">${echapperHtml(texte)}</legend>
    <div class="ed-bonus__champs">
      <label class="ed-bonus__champ"><span class="ed-libelle">${CHAMPS.cible.libelle}</span>${liste('cible', listes, saisie)}</label>
      ${champListe('armes', CHAMPS.arme_genre.libelle)}
      ${champListe('zone', CHAMPS.zone.libelle)}
      ${champListe('type_degats_id', CHAMPS.type_degats_id.libelle)}
      <label class="ed-bonus__champ ed-bonus__champ--nombre" data-champ="valeur"><span class="ed-libelle">${montres.valeur}</span>${nombre('valeur', saisie.valeur)}</label>
      <div class="ed-bonus__champ ed-bonus__champ--progression" data-champ="progression"${cache('progression')}><span class="ed-libelle">Progression</span>
        <span class="ed-bonus__phrase">puis ${nombre('pas', saisie.pas, ` aria-label="${CHAMPS.pas.libelle}"`)} tous les ${nombre('niveaux', saisie.niveaux, ` aria-label="${CHAMPS.niveaux.libelle}" inputmode="numeric"`)} ${
    liste('mesure', listes, saisie, { admis: choixAdmis('mesure', saisie.cible), vide: niveaux, attributs: ` aria-label="${CHAMPS.mesure.libelle}"` })}</span></div>
      ${champListe('condition', CHAMPS.condition.libelle)}
      ${champListe('posture_id', CHAMPS.posture_id.libelle)}
    </div>
    <button type="button" class="ed-outil ed-outil--danger ed-bonus__retirer" aria-pressed="false">Retirer</button></fieldset>`;
}

/**
 * Le bloc d'un don : ses bonus, sous leur titre et la règle ; sans bonus, le seul bouton d'ajout. `passif` : faux pour une action, un actif, une réaction ou un don
 * « Variable », dont la fiche ne compte rien (R128) : ses bonus, gardés d'un temps où il était passif, ne peuvent que se retirer.
 */
export const htmlDuBloc = ({ nom, colonne, bonus, passif = true }, listes) => `<div class="ed-bonus" role="group" aria-label="${echapperHtml(`Bonus de « ${nom} » comptés par la fiche`)}">
    <div class="ed-bonus__tete"${bonus.length ? '' : ' hidden'}><p class="ed-bonus__titre">Bonus comptés par la fiche</p>
      <p class="ed-bonus__aide">${passif ? 'Seul ce que le don donne tout le temps se compte, avec les conditions que les champs proposent : un autre bonus de situation reste dans son texte (décision R128). Un bonus posé ici remplace celui que la fiche lisait dans ce texte.'
    : 'Ce don n’est pas un passif : la fiche ne compte pas ces bonus (décision R128).'}</p></div>
    <div class="ed-bonus__liste">${bonus.map((b) => htmlDUnBonus(b, { colonne, listes })).join('')}</div>
    ${passif ? `<button type="button" class="ed-outil ed-bonus__ajouter" aria-label="${echapperHtml(`+ Ajouter un bonus à « ${nom} »`)}">+ Ajouter un bonus</button>` : ''}</div>`;

// --- Lecture d'une saisie ---------------------------------------------------------------------------------------------------------------------------
/** Un nombre écrit à la main (« 5 », « +5 », « −2 ») ; null s'il est vide, NaN si ce n'est pas un entier. */
function nombreSaisi(texte) {
  const ecrit = texte.replace(/\s/g, '').replace(/[−–]/g, '-');
  if (!ecrit) return null;
  const n = /^[+-]?\d+$/.test(ecrit) ? Number(ecrit) : NaN;
  return Number.isSafeInteger(n) ? n : NaN;
}

/**
 * Une ligne telle que la base la garderait : `{ bonus }` ; `{}` pour un bonus ajouté sans aucun nombre (commencé puis laissé : il ne part pas et ne bloque pas) ;
 * sinon `{ raison, champ }`, ce qui ne va pas et la colonne à reprendre. Un champ caché ne compte pas (champsMontres) ; un bonus de la base que personne n'a touché
 * n'est pas jugé. Les règles sont celles du service (serveur/edition-don-bonus.mjs).
 */
function lireLaLigne({ avant, saisie }) {
  const { valeur: valeurDAvant, ...autres } = saisieDuBonus(avant);
  if (avant && saisie.valeur === valeurDAvant && Object.keys(autres).every((c) => saisie[c] === autres[c])) return { bonus: avant };
  const refuser = (champ, raison) => ({ champ, raison });
  const cible = cibleDuBonus(saisie.cible);
  const montres = champsMontres(saisie.cible);
  const [pas, niveaux] = montres.progression ? [nombreSaisi(saisie.pas), nombreSaisi(saisie.niveaux)] : [null, null];
  const valeur = nombreSaisi(saisie.valeur);
  if (valeur === null && pas === null && niveaux === null) return avant ? refuser('valeur', 'il n’a plus de valeur ; donnez-en une, ou retirez-le') : {};
  if (!cible) return refuser('cible', 'choisissez ce que le bonus change');
  if (Number.isNaN(valeur)) return refuser('valeur', 'la valeur est un nombre entier (5, −2)');
  if (cible.multiplie && valeur < 2) return refuser('valeur', 'la valeur multiplie au lieu de s’ajouter ; donnez 2 au moins');
  if (Number.isNaN(pas)) return refuser('pas', 'l’augmentation est un nombre entier (1, −1)');
  if (Number.isNaN(niveaux) || (niveaux !== null && niveaux < 1)) return refuser('niveaux', 'le nombre de niveaux est un nombre entier, 1 au moins');
  if ((pas === null) !== (niveaux === null)) {
    return refuser(pas === null ? 'pas' : 'niveaux', 'l’augmentation et son nombre de niveaux vont ensemble ; donnez les deux, ou videz les deux');
  }
  if (pas === 0) return refuser('pas', 'l’augmentation vaut 0 et ne change rien ; donnez-en une autre, ou videz-la avec son nombre de niveaux');
  if (valeur === 0 && pas === null) return refuser('valeur', 'la valeur vaut 0 et n’augmente pas avec le niveau ; donnez une valeur ou une augmentation');
  const admis = (colonne) => (choixAdmis(colonne, cible.valeur).includes(saisie[colonne]) ? saisie[colonne] : null);
  const mesure = admis('mesure');
  if (mesure && pas === null) return refuser('pas', 'ce qui se compte à la place des niveaux demande une augmentation ; donnez-la avec son nombre, ou revenez aux niveaux');
  const armes = (montres.armes && saisie.armes) || null;
  const genre = armes?.startsWith(GENRE) ? armes.slice(GENRE.length) : null;
  const montre = (colonne) => (montres[colonne] && saisie[colonne]) || null;
  return {
    bonus: {
      cible: cible.valeur, arme_famille_id: genre ? null : armes, arme_genre: genre, valeur: valeur ?? 0, pas, niveaux, mesure, condition: admis('condition'),
      posture_id: montre('posture_id'), zone: montre('zone'), type_degats_id: montre('type_degats_id'),
    },
  };
}

/** Un bonus en clair (« Santé +2 tous les 5 niveaux »), sa famille d'armes, sa posture et son type de dégâts par leur nom. */
export function enClair(bonus, listes = {}) {
  const nom = (liste, id) => listes[liste]?.find((x) => x.valeur === id)?.libelle;
  return texteDuBonus(bonus, {
    famille: nom('famillesDArmes', bonus.arme_famille_id), posture: nom('postures', bonus.posture_id), type: nom('typesDeDegats', bonus.type_degats_id),
  });
}

/**
 * Le bonus d'une ligne en clair, ou ce qui lui manque : { texte, complet }. La cible choisie y est toujours en entier (la liste coupe les noms longs sur un petit
 * écran). Un bonus à retirer se dit comme la base le garde.
 */
export function clairDeLaLigne(ligne, listes) {
  const { bonus, raison } = ligne.retire ? { bonus: ligne.avant } : lireLaLigne(ligne);
  if (bonus) return { complet: true, texte: enClair(bonus, listes) };
  const manque = raison ?? 'sans valeur, ce bonus ne sera pas enregistré';
  const cible = cibleDuBonus(ligne.saisie.cible);
  return { complet: false, texte: cible ? `${cible.libelle} : ${manque}.` : `${manque.charAt(0).toLocaleUpperCase('fr')}${manque.slice(1)}.` };
}

// --- Avant l'envoi ----------------------------------------------------------------------------------------------------------------------------------
/** Un don ne donne qu'une fois le même bonus : mêmes dimensions, quelle qu'en soit la valeur (les index uniques de la table). */
const DIMENSIONS = ['cible', 'arme_famille_id', 'arme_genre', 'condition', 'posture_id', 'mesure', 'zone', 'type_degats_id'];
const cleDuBonus = (b) => JSON.stringify(DIMENSIONS.map((c) => b[c] ?? null));
/** Une fiche ne porte qu'un choix par don : une famille choisie et un endroit choisi ne vont pas ensemble (R510). */
const seContredisent = (a, b) => (a.arme_genre === 'choisie' && b.zone === 'choisie') || (a.zone === 'choisie' && b.arme_genre === 'choisie');

/** Le premier refus des dons d'une page : { message, ligne, champ } (la ligne et la colonne à reprendre), ou null. */
export function refusDesBonus(dons) {
  for (const { nom, lignes } of dons.filter((d) => !d.supprime)) {
    const donnes = new Map();
    for (const ligne of lignes.filter((l) => !l.retire)) {
      const { bonus, raison, champ } = lireLaLigne(ligne);
      const refuser = (colonne, pourquoi) => {
        const cible = cibleDuBonus(ligne.saisie.cible);
        return { ligne, champ: colonne, message: `Bonus de « ${nom} »${cible ? ` (${cible.libelle})` : ''} : ${pourquoi}.` };
      };
      if (raison) return refuser(champ, raison);
      if (!bonus) continue;
      if (donnes.has(cleDuBonus(bonus))) return refuser('cible', 'le don le donne deux fois ; gardez-en un seul');
      if ([...donnes.values()].some((autre) => seContredisent(autre, bonus))) {
        return refuser(bonus.zone ? 'zone' : 'armes', 'la fiche ne demande qu’un seul choix par don : pas une famille d’armes et un endroit choisis à la fois');
      }
      donnes.set(cleDuBonus(bonus), bonus);
    }
  }
  return null;
}

/**
 * Les opérations d'un don. Le service juge un doublon à chaque opération : les retraits passent d'abord, chaque modification après celle qui libère sa place, les
 * ajouts à la fin ; de deux bonus qui échangent leur place, l'un est retiré puis ajouté. Le choix d'une fiche (seContredisent) suit le même ordre.
 */
function operationsDUnDon({ colonne, id, lignes }) {
  const supprimer = (bonus) => ({ op: 'supprimer', entite: 'don_bonus', cle: { id: bonus.id } });
  const operations = lignes.filter((l) => l.avant && l.retire).map((l) => supprimer(l.avant));
  const gardees = lignes.filter((l) => !l.retire).map((l) => ({ avant: l.avant, bonus: lireLaLigne(l).bonus })).filter((l) => l.bonus);
  const enPlace = new Map(gardees.filter((l) => l.avant).map((l) => [l.avant.id, l.avant]));
  const ajouts = gardees.filter((l) => !l.avant).map((l) => l.bonus);
  const aModifier = gardees.filter((l) => l.avant).map((l) => ({ ...l, changees: COLONNES.filter((c) => (l.bonus[c] ?? null) !== (l.avant[c] ?? null)) })).filter((l) => l.changees.length);
  while (aModifier.length) {
    const libre = aModifier.findIndex(({ avant, bonus }) => ![...enPlace]
      .some(([id, autre]) => id !== avant.id && (cleDuBonus(autre) === cleDuBonus(bonus) || seContredisent(autre, bonus))));
    const [{ avant, bonus }] = aModifier.splice(Math.max(libre, 0), 1);
    if (libre < 0) {
      // ce retrait sera suivi d'un ajout : retiré entre-temps ailleurs, le service le refuse au lieu de recréer le bonus sans rien dire
      operations.push({ ...supprimer(avant), present: true });
      enPlace.delete(avant.id);
      ajouts.push(bonus);
      continue;
    }
    // toutes les colonnes, dès qu'une change : la valeur ne veut rien dire sans sa cible, et le service signale alors le conflit sur celle que l'envoi ne change pas
    const valeursDe = (b) => Object.fromEntries(COLONNES.map((c) => [c, b[c] ?? null]));
    operations.push({ op: 'modifier', table: 'don_bonus', cle: { id: avant.id }, valeurs: valeursDe(bonus), avant: valeursDe(avant) });
    enPlace.set(avant.id, bonus);
  }
  for (const bonus of ajouts) {
    operations.push({ op: 'creer', entite: 'don_bonus', valeurs: { [colonne]: id, ...Object.fromEntries(COLONNES.filter((c) => bonus[c] !== null).map((c) => [c, bonus[c]])) } });
  }
  return operations;
}

/** Les opérations des bonus d'une page, une fois refusDesBonus passé ; rien pour un don que le lot supprime. */
export const operationsDesBonus = (dons) => dons.filter((d) => !d.supprime).flatMap(operationsDUnDon);
