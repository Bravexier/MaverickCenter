// Ce que la page de la fiche dit d'une arme légendaire (décision R524) : son libellé et son infobulle dans la liste des armes, les champs qu'elle demande
// (arme d'origine, prise, nombre), l'arme qui n'est plus proposée, sa composition et le détail de ses dés. Pur, sans DOM (src/scripts/fiche.mjs les dessine) ; les
// règles et les dégâts sont ceux de lib/fiche-moteur.mjs.
import { armeDeLaLigne, cleDeChoix, idDArmeDeLaLigne, materiauDeLaLigne } from './fiche-moteur.mjs';

/** Le dernier groupe de la liste des armes : les armes légendaires qui se posent sur une arme d'origine. */
export const GROUPE_SELON_LORIGINE = 'Selon l’arme d’origine';

/** « Absolvence (arme légendaire) », « Saturio (arme légendaire, Concordia) », « Concordia (arme légendaire, Mode Super) ». */
export const libelleDArmeLegendaire = (l) => `${l.nom} (arme légendaire${l.mode_super ? ', Mode Super' : l.forme_de ? `, ${l.forme_de}` : ''})`;

/** « Tape dans l'élément : feu ou neutre », tel qu'écrit sur la page de l'objet (les mots de son champ), ou null. */
export const elementDArmeLegendaire = (l) => (l?.element ? `Tape dans l’élément : ${l.element}` : null);

/** L'infobulle d'une option : type, magie requise, alignement, élément, effets, Mode Super ; une information par ligne. */
export function infobulleDArmeLegendaire(l) {
  return [
    l.type,
    l.magie_requise ? `Magie requise : ${l.magie_requise}` : null,
    l.alignement ? `Alignement : ${l.alignement}` : null,
    elementDArmeLegendaire(l),
    ...(l.effets ?? []),
    ...(l.mode_super_effet?.length ? ['Mode Super :', ...l.mode_super_effet] : []),
  ].filter(Boolean).join('\n');
}

/** Les armes légendaires de la liste des armes : par famille, et celles à arme d'origine à part. */
export function legendairesParGroupe(regles) {
  const parFamille = new Map();
  const selonLOrigine = [];
  for (const l of regles.armes_legendaires ?? []) {
    if (l.origine) selonLOrigine.push(l);
    else parFamille.set(l.famille_id, [...(parFamille.get(l.famille_id) ?? []), l]);
  }
  return { parFamille, selonLOrigine };
}

/** Les armes qu'on peut choisir comme arme d'origine, dans les groupes de la liste des armes (`groupes` : groupesDArmesParMaitrise) : sans arme de monstre. */
export function groupesDArmesDOrigine(regles, groupes) {
  const maitrisables = new Set((regles.familles_armes ?? []).filter((f) => f.maitrisable !== false && f.maitrisable !== 0).map((f) => f.id));
  return groupes.filter((g) => maitrisables.has(g.famille))
    .map((g) => ({ ...g, armes: g.armes.filter((a) => !a.de_monstre) }))
    .filter((g) => g.armes.length);
}

/** Le nom de l'objet d'une arme légendaire d'après les formes que les règles connaissent, ou null. */
export function nomDeLObjetLegendaire(regles, objetId) {
  const l = (regles.armes_legendaires ?? []).find((x) => x.objet_id === objetId);
  return l ? l.forme_de ?? l.nom : null;
}

/**
 * Une ligne dont l'arme légendaire n'est plus proposée : { valeur (celle de la liste), libelle, phrase }, sinon null. Sa forme a été retirée
 * (arme_legendaire_sans_forme), ou son objet existe toujours sans être proposé comme arme (tag de famille ou « Dégâts » vidés : la base ne le signale pas) :
 * la phrase vaut pour les deux. L'objet n'est nommé que si les règles le connaissent par une autre forme. L'emplacement la garde telle quelle tant qu'aucune
 * autre arme n'est choisie.
 */
export function armeLegendaireDisparue(regles, ligne) {
  if (!ligne?.objet_legendaire_id || armeDeLaLigne(regles, ligne)) return null;
  const nom = nomDeLObjetLegendaire(regles, ligne.objet_legendaire_id);
  return {
    valeur: idDArmeDeLaLigne(ligne),
    libelle: `${nom ?? 'Arme'} (arme légendaire non proposée)`,
    phrase: `${nom ? `La forme choisie de ${nom}` : 'L’arme légendaire choisie'} n’est plus proposée comme arme. Choisissez une autre arme.`,
  };
}

/** La composition de l'arme d'une ligne : { valeur (id du matériau ou null), grisee } (grisée sans arme d'origine, ou sur un matériau imposé). */
export function compositionDeLArme(regles, ligne) {
  if (!ligne) return { valeur: null, grisee: true };
  const arme = armeDeLaLigne(regles, ligne);
  if (ligne.objet_legendaire_id) {
    return { valeur: materiauDeLaLigne(regles, ligne)?.id ?? null, grisee: !arme?.origine || Boolean(arme.legendaire.origine.materiau_id) };
  }
  return { valeur: ligne.materiau_id ?? null, grisee: Boolean(arme?.elementaire) };
}

const PHRASES = Object.freeze({
  origine: 'Choisissez l’arme d’origine : le dé et les dégâts viennent d’elle.',
  prise: 'Choisissez la prise : ses dégâts en dépendent.',
  nombre: 'Indiquez le nombre : ses dégâts en dépendent.',
});

/**
 * Les champs qu'une arme légendaire demande sous la liste des armes, dans l'ordre : [{ nature: 'origine'|'prise'|'nombre', champ (la colonne), cle (celle du
 * choix à faire), etiquette, nom (le nom accessible), options ([[valeur, libellé]] ; null : un champ de nombre ; 'armes' : les armes d'origine), valeur,
 * phrase (null une fois choisi) }]. Rien n'est choisi d'office.
 */
export function champsDeLArmeLegendaire(regles, ligne, rang) {
  const arme = armeDeLaLigne(regles, ligne);
  const l = arme?.legendaire;
  if (!l) return [];
  const champs = [];
  const ajouter = (nature, champ, cle, etiquette, options, valeur, fait) => champs.push({
    nature, champ, cle, etiquette, nom: `Arme ${rang} : ${etiquette.toLowerCase()}`, options, valeur: valeur ?? '', phrase: fait ? null : PHRASES[nature],
  });
  if (l.origine) ajouter('origine', 'arme_origine_id', cleDeChoix.armeOrigine(rang), 'Arme d’origine', 'armes', arme.origine?.id, Boolean(arme.origine));
  const d = l.degats;
  const n = ligne.nombre === null || ligne.nombre === undefined || ligne.nombre === '' ? null : Number(ligne.nombre);
  if (d?.selon_la_prise) {
    const [une, deux] = d.selon_la_prise;
    ajouter('prise', 'nombre', cleDeChoix.armePrise(rang), 'Prise', [['1', `À une main (+${une})`], ['2', `À deux mains (+${deux})`]], n, n === 1 || n === 2);
  } else if (d?.par_unite !== undefined) {
    const options = d.maximum === undefined ? null
      : Array.from({ length: d.maximum + 1 }, (_, i) => [String(i), i ? `${i} (+${i * d.par_unite})` : '0']);
    const fait = Number.isInteger(n) && n >= 0 && (d.maximum === undefined || n <= d.maximum);
    ajouter('nombre', 'nombre', cleDeChoix.armeNombre(rang), d.texte, options, n, fait);
  }
  return champs;
}

const des = (n) => `${n} dé${n > 1 ? 's' : ''}`;

/** Les lignes de l'infobulle des dégâts qui disent les dés : ceux de la maîtrise, puis chaque dé en plus ou garanti de l'arme, nommé. */
export function lignesDesDes(d) {
  const detail = d.desDetail ?? [];
  if (!detail.length) return [`${d.notation} : ${des(d.nombre)} (maîtrise) de ${d.de ?? '—'}`];
  return [
    `${d.notation} : ${des(d.nombre)} de ${d.de ?? '—'}`,
    `Maîtrise : ${des(d.nombre - detail.reduce((s, x) => s + x.valeur, 0))}`,
    ...detail.map((x) => (x.nom.includes('au moins') ? x.nom : `${x.nom} : +${des(x.valeur)}`)),
  ];
}
