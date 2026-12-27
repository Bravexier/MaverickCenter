// Rendu HTML des cellules de la page Armes (/ressources/armes/) (components/armes/) : le même HTML sert à la page construite et au mode
// modification du site de dev (lib/edition-rendu.mjs : une cellule modifiée, ou tirée d'une cellule modifiée, se réaffiche depuis sa ligne de la
// base). Les colonnes Dégâts, Type de dégâts, Portée, Solidité, Effets supplémentaires et Origine sont tirées de l'effet (lib/arme-champs.mjs). Les
// valeurs dont la fiche de l'arme forgée a besoin (dé, bonus, portée, solidité, coût, prix) sont posées en attributs `data-…` sur l'élément rendu :
// le script de la page les lit au moment de la sélection (src/scripts/armes.mjs), si bien qu'une cellule réécrite après un enregistrement donne
// aussitôt les bonnes valeurs.
// Contexte (`ctx`, les mêmes listes que celles du service : serveur/edition.mjs#listes, lib/armes-db.mjs#contexteDesArmes) : competences (id,
// caracteristique_id), caracteristiques (id, nom), typesDArmes ({ valeur, libelle, de, de_regle, portee_min, portee_max }), soliditeDesArmes (2).
// Fonctions pures, chaîne HTML en sortie, tout texte échappé.
import {
  analyserCoutDAmelioration, analyserEffetDAmelioration, analyserEffetDArme, analyserEffetDeMateriau, COMPETENCES_D_ARME, competencesDArme, coutEnRo,
  durabiliteDeLArme, LIBELLES_DES_DEGATS, MAINS, porteeDeLArme, prixEnRo,
} from './arme-champs.mjs';
import { infobulleDuDeDeFamille } from './armes-de-famille.mjs';
import { attributEd } from './edition-modele.mjs';
import { htmlAvecMonnaies, htmlDeMontant } from './monnaies.mjs';
import { icone } from './icones.mjs';
import { classeDeDegats, classeDeMagie, classesDeDeuxCaracteristiques } from './palette-css.mjs';
import { cleDeMagieConnue } from './sort-format.mjs';
import { htmlDeLaMagie, htmlDeLaValeur, htmlDuTypeDeDegats } from './valeurs-fermees-rendu.mjs';

const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const e = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ENTITES[c]);
const VIDE = '<span class="vide" aria-label="aucun">—</span>';
const attribut = (nom, valeur) => (valeur === null || valeur === undefined ? '' : ` data-${nom}="${e(valeur)}"`);
/** La première lettre en capitale (« naine » → « Naine ») : la forme, jamais le fond. */
const capitale = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

/**
 * La phrase « Les armes en bleu sont les armes possibles en arme de départ » du panneau de règles de l'onglet (en gras et en bleu dans la cellule du
 * classeur ; en gras dans le Markdown du bloc : migration 0056) prend le bleu des lignes des armes de départ : son paragraphe, rendu en HTML (par remark au
 * build, par lib/chronologie-rendu.mjs#htmlDuTexte dans le navigateur du site de dev), reçoit la classe `armes__phrase-depart` (styles/armes/armes.css).
 * Rien d'autre ne change.
 */
export const avecPhraseDesArmesDeDepart = (html) =>
  String(html ?? '').replace(/<p>(<strong>Les armes en bleu [^<]*<\/strong>)<\/p>/, '<p class="armes__phrase-depart">$1</p>');

/** Le type d'arme d'après son id (« Épée »), dans la liste du contexte. */
const typeDe = (id, ctx) => (ctx.typesDArmes ?? []).find((t) => t.valeur === id) ?? null;

/** Les dés d'une règle de dé selon la Force (« D6 1-2 Force, D8 3-4 Force, D10 5 Force » → « D6/D8/D10 »). */
const desDeLaRegle = (regle) => (String(regle ?? '').match(/D\d+/g) ?? []).join('/');

/**
 * Dé de l'arme pour la page : le dé effectif, celui de la ligne (surcharge de l'effet : `arme.de`), sinon celui de son type (0174) ; sans dé (Pugilat), les dés de
 * la règle du type, selon la Force.
 * → { de, regle (texte de la règle, sinon null) }
 */
function deAffiche(ligne, ctx = {}) {
  const type = typeDe(ligne.type_id, ctx);
  const effectif = ligne.de ?? type?.de;
  if (effectif) return { de: effectif, regle: null };
  return { de: desDeLaRegle(type?.de_regle) || '—', regle: type?.de_regle ?? null };
}

/**
 * Pastille de la compétence (décision R48) : la couleur de la caractéristique de chaque compétence (Arme Lourde et Arc : Force, Arme Légère : Agilité,
 * Arbalète : Perception), en dégradé pour deux ; la compétence et sa caractéristique en infobulle. La couleur : la classe de la première
 * caractéristique et la classe de second rang de la seconde, ou de la même (lib/palette-css.mjs#classesDeDeuxCaracteristiques ; les seconds rangs sont
 * émis par components/armes/ArmesPage.astro), jamais un style.
 */
export function htmlDeCompetence(competenceBrut, ctx = {}) {
  const comps = competencesDArme(competenceBrut);
  if (!comps.length) return competenceBrut ? `<span class="arme-comp arme-comp--texte">${e(competenceBrut)}</span>` : VIDE;
  return pastilleDesCompetences(comps, ctx);
}

/**
 * La pastille des compétences d'une arme élémentaire (décision R167 : « l'arme s'adapte au porteur », la compétence au choix parmi celles de son type,
 * arme_elementaire_type_competence : Lourde / Légère, Arc / Légère, Arbalète) : la même que celle d'une arme du catalogue, d'après les ids.
 */
export function htmlDeCompetencesElementaires(ids, ctx = {}) {
  const comps = (ids ?? []).filter((id) => id in COMPETENCES_D_ARME).map((id) => ({ id, ...COMPETENCES_D_ARME[id] }));
  return comps.length ? pastilleDesCompetences(comps, ctx) : VIDE;
}

function pastilleDesCompetences(comps, ctx) {
  const carac = new Map((ctx.caracteristiques ?? []).map((c) => [c.id, c.nom]));
  const couleurs = classesDeDeuxCaracteristiques(comps[0].caracteristique_id, comps[1]?.caracteristique_id).join(' ');
  const titre = comps.map((c) => `${c.nom} (${carac.get(c.caracteristique_id) ?? c.caracteristique_id})`).join(' et ');
  return `<span class="arme-comp${comps.length > 1 ? ' arme-comp--deux' : ''} ${couleurs}" data-competences="${comps.map((c) => c.id).join(' ')}" title="${e(titre)}">${e(comps.map((c) => c.libelle).join(' / '))}</span>`;
}

/**
 * Bouton du filtre par compétence (demande du propriétaire : « filtrer les armes par compétence arc / arbalète / légère et lourde » ; lib/armes-filtres.mjs) :
 * la pastille de la compétence, dans la couleur de sa caractéristique, à bascule (aria-pressed) ; la compétence et sa caractéristique en infobulle.
 */
export function htmlDuFiltreDeCompetence(id, ctx = {}) {
  const c = COMPETENCES_D_ARME[id];
  if (!c) return '';
  const carac = new Map((ctx.caracteristiques ?? []).map((x) => [x.id, x.nom])).get(c.caracteristique_id) ?? c.caracteristique_id;
  const couleurs = classesDeDeuxCaracteristiques(c.caracteristique_id).join(' ');
  return `<button type="button" class="arme-comp armes-filtre__choix ${couleurs}" data-competence="${e(id)}" aria-pressed="false" title="${e(`${c.nom} (${carac})`)}">${e(c.libelle)}</button>`;
}

/**
 * La pastille d'un type de dégâts physique (Taille, Estoc, Frappe) : son libellé, lié à son mot-clé du glossaire quand `liens` (lib/mots-cles-des-valeurs.mjs)
 * en donne un (migration 0125 : en gras, sa définition en infobulle), sinon nu.
 */
const pastilleDeDegats = (t, liens) =>
  `<span class="arme-dgt arme-dgt--${t} ${classeDeDegats(t)}">${htmlDuTypeDeDegats(liens, t, LIBELLES_DES_DEGATS[t])}</span>`;

/** Les types de dégâts en pastilles (Taille, Estoc, Frappe), d'après l'effet ; `liens` : ceux du contexte de la page (`ctx.liens`). */
function htmlDesTypesDeDegats(effet, liens) {
  const types = analyserEffetDArme(effet).degats;
  return types.length ? types.map((t) => pastilleDeDegats(t, liens)).join(' ') : VIDE;
}

/** Les effets supplémentaires, une ligne par ligne de l'effet (les modes « Une main = … » gardés). */
export function htmlDesEffets(effet) {
  const autres = analyserEffetDArme(effet).autres;
  return autres ? autres.split('\n').map((l) => `<span class="arme-effet">${e(l)}</span>`).join('') : VIDE;
}

/** Une valeur en plusieurs morceaux (« D6/D8/D10+13 », « Minotaure/Nain ») passe à la ligne après un « / » quand sa colonne est étroite (R487), jamais dans une
 * balise du glossaire (« {{…|Espace/Temps}} », que le site ne reconnaîtrait plus). `html` : déjà échappé. */
export const enMorceaux = (html) => html.replace(/\{\{.*?\}\}|\//g, (m) => (m === '/' ? '/<wbr>' : m));

/** La mention d'une arme de monstre (`arme.de_monstre`, décision R517) : un simple tag, sans mot-clé ni définition. */
export const MENTION_DE_MONSTRE = 'Arme de monstre';

/** Rendus nommés (attribut `data-ed-rendu`), fusionnés dans lib/edition-rendu.mjs#RENDUS : (valeur de la colonne, ligne, contexte) → HTML. */
export const RENDUS_DES_ARMES = {
  // le tag des mains, relié à son mot-clé comme un type de dégâts (décision R504) ; rien sans valeur
  'arme-mains': (valeur, _ligne, ctx = {}) => {
    const m = MAINS.find((x) => x.valeur === valeur);
    return m ? `<span class="arme-main">${htmlDeLaValeur(ctx.liens?.mains?.[valeur] ?? null, m.affiche)}</span>` : '';
  },
  // la mention sous le nom, à côté des mains (R517) ; rien pour une autre arme
  'arme-monstre': (valeur) => (Number(valeur) === 1 ? `<span class="arme-monstre">${MENTION_DE_MONSTRE}</span>` : ''),
  'arme-monstre-choix': (valeur) => (Number(valeur) === 1 ? 'Oui' : 'Non'),
  'arme-competence': (valeur, _ligne, ctx = {}) => htmlDeCompetence(valeur, ctx),
  'arme-type': (valeur, _ligne, ctx = {}) => enMorceaux(e(typeDe(valeur, ctx)?.libelle ?? valeur ?? '')),
  // dégâts de l'arme nue : son dé et son bonus (« D10+5 »)
  'arme-degats': (_valeur, ligne, ctx = {}) => {
    const { de, regle } = deAffiche(ligne, ctx);
    const bonus = ligne.bonus_degats ?? 0;
    const texte = bonus ? `${de}${bonus > 0 ? '+' : '−'}${Math.abs(bonus)}` : de;
    const titre = regle ? ` title="${e(`Dé selon la Force : ${regle}`)}"` : '';
    return `<span class="arme-degats"${attribut('de', de)}${attribut('bonus', bonus)}${titre}>${enMorceaux(e(texte))}</span>`;
  },
  'arme-types-degats': (valeur, _ligne, ctx = {}) => htmlDesTypesDeDegats(valeur, ctx.liens),
  // portée : celle de l'effet, 1 par défaut (décision R50)
  'arme-portee': (_valeur, ligne) => `<span class="arme-portee" data-portee="${e(porteeDeLArme(ligne))}">${e(porteeDeLArme(ligne))}</span>`,
  'arme-durabilite': (_valeur, ligne, ctx = {}) => {
    const d = durabiliteDeLArme(ligne, ctx.soliditeDesArmes ?? 0);
    return `<span class="arme-durabilite" data-durabilite="${d}" title="${d} cran${d > 1 ? 's' : ''} de solidité">${d}</span>`;
  },
  'arme-effets': (valeur) => htmlDesEffets(valeur),
  'arme-origine': (_valeur, ligne) =>
    ligne.provenance ? `<span class="arme-origine" title="${e(`${ligne.provenance_mot} ${ligne.provenance}`)}">${enMorceaux(e(capitale(ligne.provenance)))}</span>` : VIDE,
  'arme-cout': (valeur) => `<span class="arme-cout"${attribut('ro', coutEnRo(valeur))}>${valeur ? htmlAvecMonnaies(valeur) : '—'}</span>`,
  'arme-depart': (valeur) => (Number(valeur) === 1 ? 'Oui' : 'Non'),
  // la remarque : une étoile à côté du nom, son texte en infobulle (lu par le script de la page pour la fiche de l'arme) ; rien sans remarque
  'arme-remarque': (valeur) =>
    (valeur ? `<span class="arme__remarque" title="${e(valeur)}" aria-label="${e(`Remarque : ${valeur}`)}">★</span>` : ''),
  // matériaux : le prix en RO seulement (« Ignore le prix en RF, il n'est plus d'actualité »), l'effet en morceaux typés (le bonus aux dégâts, les crans,
  // puis chaque autre effet) : un par ligne sur la page Composants, sur une seule ligne dans l'onglet Armes, le bonus sans le mot « Dégâts » (demande
  // du propriétaire, 2026-10-16 : « +2 / +7 | dégats doubles sur la barrière / +10 | Casse barrière » ; le mot reste pour les lecteurs d'écran)
  'materiau-prix': (valeur) => {
    const ro = prixEnRo(valeur);
    return `<span class="materiau-prix"${attribut('ro', ro)} title="${e(`Prix écrit : ${valeur ?? ''}`)}">${ro === null ? htmlAvecMonnaies(valeur ?? '—') : htmlDeMontant(String(ro), 'RO', valeur ?? '')}</span>`;
  },
  'materiau-effet': (valeur) => {
    const m = analyserEffetDeMateriau(valeur);
    const lignes = [];
    if (m.bonus_degats) lignes.push(`<span class="materiau-effet__bonus"><span class="materiau-effet__mot">Dégâts </span>${m.bonus_degats > 0 ? '+' : '−'}${Math.abs(m.bonus_degats)}</span>`);
    if (m.cran_solidite) lignes.push(`<span class="materiau-effet__cran">${m.cran_solidite > 0 ? '+' : '−'}${Math.abs(m.cran_solidite)} cran${Math.abs(m.cran_solidite) > 1 ? 's' : ''} de solidité</span>`);
    for (const l of String(m.effet_secondaire ?? '').split('\n').filter(Boolean)) lignes.push(`<span class="materiau-effet__secondaire">${e(l)}</span>`);
    return `<span class="materiau-effet"${attribut('bonus', m.bonus_degats ?? 0)}${attribut('cran', m.cran_solidite ?? 0)}>${lignes.length ? lignes.join('') : '<span class="materiau-effet__rien">Rien de particulier</span>'}</span>`;
  },
  // la ligne à part d'un matériau, sous la sienne, sur la page Armes (demande du propriétaire, 2026-11-05 : « Pour gagner de la largeur, tu peux mettre
  // l'effet secondaire des matériaux et amélioration sur une ligne à part comme c'est le cas pour les armes elles même ») : ses crans de solidité et
  // ses autres effets, tels qu'écrits (la ligne du matériau n'en montre plus que le bonus aux dégâts : styles/armes/armes.css) ; rien s'il n'en a pas
  'materiau-effet-suite': (valeur) => {
    const m = analyserEffetDeMateriau(valeur);
    const morceaux = [];
    if (m.cran_solidite) morceaux.push(`<span class="materiau-suite__morceau">${m.cran_solidite > 0 ? '+' : '−'}${Math.abs(m.cran_solidite)} cran${Math.abs(m.cran_solidite) > 1 ? 's' : ''} de solidité</span>`);
    for (const l of String(m.effet_secondaire ?? '').split('\n').filter(Boolean)) morceaux.push(`<span class="materiau-suite__morceau">${e(l)}</span>`);
    return morceaux.join('');
  },
  // améliorations : coût et effet tels qu'écrits, leurs valeurs en attributs (coût cumulé et effet du niveau : lib/arme-forge.mjs)
  'amelioration-cout': (valeur) => {
    const c = analyserCoutDAmelioration(valeur);
    return `<span class="amelioration-cout"${attribut('ro', c.cout_ro ?? 0)}${attribut('materiaux', c.cout_materiaux ?? 0)}>${htmlAvecMonnaies(valeur ?? '')}</span>`;
  },
  // l'effet tel qu'écrit, en deux morceaux (decouperEffetDAmelioration) : le bonus aux dégâts, puis le reste (`amelioration-effet__reste`, avec sa
  // virgule), que la page Armes montre sur la ligne à part de l'amélioration et laisse dans ce champ en mode modification ; le texte reste entier
  'amelioration-effet': (valeur) => {
    const a = analyserEffetDAmelioration(valeur);
    const d = decouperEffetDAmelioration(valeur);
    const reste = d.reste ? `<span class="amelioration-effet__reste">${e(`${d.separateur}${d.reste}`)}</span>` : '';
    return `<span class="amelioration-effet"${attribut('bonus', a.bonus_degats ?? 0)}${attribut('cran', a.bonus_cran ?? 0)}>${e(d.principal)}${reste}</span>`;
  },
  // la ligne à part d'une amélioration (même demande du 2026-11-05) : le reste de son effet, sans la virgule qui le séparait ; rien s'il n'y en a pas
  'amelioration-effet-suite': (valeur) => {
    const d = decouperEffetDAmelioration(valeur);
    return d.reste ? `<span class="amelioration-suite__morceau">${e(d.reste)}</span>` : '';
  },
};

/**
 * L'effet d'une amélioration d'arme découpé pour l'affichage de la page Armes (demande du propriétaire, 2026-11-05 : « mettre l'effet secondaire des
 * matériaux et amélioration sur une ligne à part ») : `principal`, sa première clause quand c'est le bonus aux dégâts (« +10 dégâts »), `separateur`
 * (« , ») et `reste`, le texte qui suit, tel qu'écrit (« +1 cran de solidité ») ; `principal + separateur + reste` redonne le texte. Sans virgule, ou
 * quand la première clause n'est pas le bonus aux dégâts, tout reste principal. L'affichage seulement : le calcul de la fiche lit
 * analyserEffetDAmelioration (lib/arme-champs.mjs), inchangé.
 */
export function decouperEffetDAmelioration(valeur) {
  const texte = String(valeur ?? '');
  const m = /^([^,]*[+\-−]\d+\s*dégâts?\b[^,]*)(,\s*)(\S[\s\S]*)$/iu.exec(texte);
  return m ? { principal: m[1], separateur: m[2], reste: m[3] } : { principal: texte, separateur: '', reste: '' };
}

/** Ancre HTML d'une arme : « arme-epees-flamberge » pour « ressources/armes#arme:epees:flamberge ». */
export const ancreDArme = (id) => `arme-${String(id).slice(String(id).indexOf('#arme:') + 6).replace(/:/g, '-')}`;

/** Colonnes de la ligne d'une arme hors mode modification (Nom, Compétence, Type, Dégâts, Type de dégâts, Portée, Solidité, Origine). */
export const COLONNES_D_UNE_ARME = 8;

/**
 * Les lignes d'une arme dans le tableau de sa famille (components/armes/TableauArmes.astro, et le mode modification pour une arme créée depuis la
 * construction du site : src/scripts/edition/armes.mjs) : un seul HTML, deux `<tr>`. La première porte les colonnes ; la seconde (`arme-suite`), sous
 * elle, ses effets supplémentaires, comme l'effet d'un sort choisi sous sa ligne dans la fiche de personnage (demande du propriétaire) ; vide, elle se
 * cache (styles/armes/armes.css). Chaque champ porte son `data-ed` ; les colonnes tirées de l'effet sont en lecture (`data-ed-lecture`) ; Description,
 * Coût, Effet, Arme de départ, Arme de monstre et Remarque ne s'affichent qu'en mode modification (`ed-seul`) ; l'étoile de la remarque, à côté du nom, est en lecture
 * (refaite depuis la ligne après un enregistrement : elle part avec une remarque vidée, apparaît avec une remarque saisie). `a` : la ligne de la table arme.
 * Portée, Solidité et Origine portent le nom de leur colonne (`data-label`, celui de l'en-tête) : dans un cadre étroit, une arme est une carte, où rien d'autre
 * ne les nomme (R487, styles/armes/armes.css).
 */
export function htmlDeLigneDArme(a, ctx = {}) {
  const ed = (colonne) => e(attributEd('arme', { id: a.id }, colonne));
  const rendu = (nom, colonne) => RENDUS_DES_ARMES[nom](a[colonne], a, ctx);
  const tiree = (classe, nom, label = null) => `<td class="${classe}"${attribut('label', label)} data-ed-lecture="${ed('effet')}" data-ed-rendu="${nom}">${rendu(nom, 'effet')}</td>`;
  const depart = Number(a.depart_possible) === 1;
  return `<tr class="arme${depart ? ' arme--depart' : ''}" id="${ancreDArme(a.id)}" data-arme="${e(a.id)}"${depart ? ' title="Arme de départ"' : ''}>`
    + '<th scope="row" class="arme__nom">'
    + `<span class="arme__libelle" data-ed="${ed('nom')}" data-ed-cible=".arme__choisir"><button type="button" class="arme__choisir" aria-pressed="false"${a.description ? ` title="${e(a.description)}"` : ''}>${e(a.nom)}</button></span>`
    + `<span class="arme__mains" data-ed="${ed('mains')}" data-ed-rendu="arme-mains">${rendu('arme-mains', 'mains')}</span>`
    + `<span class="arme__monstre" data-ed-lecture="${ed('de_monstre')}" data-ed-rendu="arme-monstre">${rendu('arme-monstre', 'de_monstre')}</span>`
    + `<span class="arme__note" data-ed-lecture="${ed('remarque')}" data-ed-rendu="arme-remarque">${rendu('arme-remarque', 'remarque')}</span>`
    + htmlDesBoutonsElementaires(ctx.elementaires)
    + '</th>'
    + `<td class="arme__competence" data-ed="${ed('competence_brut')}" data-ed-rendu="arme-competence">${rendu('arme-competence', 'competence_brut')}</td>`
    + `<td class="arme__type" data-ed="${ed('type_id')}" data-ed-rendu="arme-type">${rendu('arme-type', 'type_id')}</td>`
    + tiree('arme__degats', 'arme-degats')
    + tiree('arme__types', 'arme-types-degats')
    + tiree('arme__portee', 'arme-portee', 'Portée')
    + tiree('arme__durabilite', 'arme-durabilite', '{{solidite}}')
    + tiree('arme__origine', 'arme-origine', 'Origine')
    + `<td class="arme__description ed-seul" data-ed="${ed('description')}">${e(a.description ?? '')}</td>`
    + `<td class="arme__cout ed-seul" data-ed="${ed('cout_brut')}" data-ed-rendu="arme-cout">${rendu('arme-cout', 'cout_brut')}</td>`
    + `<td class="arme__effet ed-seul" data-ed="${ed('effet')}">${e(a.effet ?? '')}</td>`
    + `<td class="arme__depart ed-seul" data-ed="${ed('depart_possible')}" data-ed-rendu="arme-depart">${rendu('arme-depart', 'depart_possible')}</td>`
    + `<td class="arme__monstre-choix ed-seul" data-ed="${ed('de_monstre')}" data-ed-rendu="arme-monstre-choix">${rendu('arme-monstre-choix', 'de_monstre')}</td>`
    + `<td class="arme__remarque-texte ed-seul" data-ed="${ed('remarque')}">${e(a.remarque ?? '')}</td>`
    + '</tr>'
    + `<tr class="arme-suite" data-arme-suite="${e(a.id)}"><td class="arme-suite__marge"></td>`
    + `<td class="arme__effets" colspan="${COLONNES_D_UNE_ARME - 1}" data-ed-lecture="${ed('effet')}" data-ed-rendu="arme-effets">${rendu('arme-effets', 'effet')}</td></tr>`;
}

// ------------------------------------------------------------------------------------------------------------------------------- armes élémentaires

/**
 * Les boutons d'une arme de base qui en porte des élémentaires (R401 ; demande du propriétaire, 2026-12-17 : « un bouton sur les armes qu'on peut
 * améliorer avec une pièce élémentaire (tu y mettra l'icone de la magie concernée) […] En cliquant dessus ça affiche dessous l'arme élémentaire sur une
 * nouvelle ligne ») : un vrai bouton par arme élémentaire (une magie chacune), dans la case du nom, avec l'écu de sa magie (lib/icones.mjs, le
 * même que les mots-clés ; à défaut, le nom de la magie). `aria-expanded` et `aria-controls` (la ligne de l'arme élémentaire) sont tenus par
 * src/scripts/armes.mjs, qui montre ou cache la ligne ; libellé « Arme élémentaire de <magie> ». Rien sans arme élémentaire.
 * `aes` : les lignes de familles[].armes_elementaires dont l'arme de base est cette arme.
 */
export function htmlDesBoutonsElementaires(aes) {
  if (!aes?.length) return '';
  const boutons = aes.map((ae) => {
    const libelle = `Arme élémentaire de ${ae.magie}`;
    const cle = cleDeMagieConnue(ae.magie);
    const classe = cle ? icone(`magie:${cle}`)?.classe : null;
    const contenu = classe ? `<span class="${e(classe)}" aria-hidden="true"></span>` : e(ae.magie);
    return `<button type="button" class="arme__elementaire" data-arme-elementaire="${e(ae.id)}" aria-expanded="false" aria-controls="${ancreDArmeElementaire(ae.id)}"`
      + ` aria-label="${e(libelle)}" title="${e(`${libelle} : ${ae.nom}`)}">${contenu}</button>`;
  });
  return `<span class="arme__elementaires">${boutons.join('')}</span>`;
}

/**
 * Les types de dégâts d'une arme élémentaire (décision R401, qui garde de R167 « Les deux » : le type physique et celui de la magie) : les types physiques
 * que le tableau écrit pour elle (`ae.types_degats`, « Dégâts frappe », « taille/estoc » : tous s'appliquent, aucun choix du porteur), puis « + » et le type
 * de sa magie (son élément : `ae.magie_id`, libellé du nom de la magie, `arme-dgt--magie` : la pastille dans la couleur pleine de la magie, celle de la
 * classe que porte la ligne, styles/armes/armes.css). Aucun type physique écrit : celui de la magie seul, rien n'est deviné. Les pastilles physiques portent
 * la classe de leur type (`couleur-degats-<type>` : famille `degats` de la palette) ; la pastille de la magie, sans classe de dégâts, lit celle de la ligne.
 */
export function htmlDesTypesDeDegatsElementaires(ae, liens = null) {
  const physique = (ae.types_degats ?? []).filter((t) => LIBELLES_DES_DEGATS[t]).map((t) => pastilleDeDegats(t, liens)).join(' ');
  // la magie : son nom court lié au mot-clé de sa magie (« Feu » : la bulle de « Magie du Feu »), nu sans lien
  const magie = `<span class="arme-dgt arme-dgt--magie" data-magie="${e(ae.magie_id)}">${htmlDeLaMagie(liens, ae.magie_id, ae.magie)}</span>`;
  return physique ? `${physique} + ${magie}` : magie;
}

/** Les mains d'une arme élémentaire (R401) : « deux mains » quand le tableau l'écrit (`deux_mains`), sinon « l'arme s'adapte au porteur » (R167) : une ou deux mains. */
export const MAINS_D_UNE_ARME_ELEMENTAIRE = 'une_ou_deux';
export const mainsDUneArmeElementaire = (ae) => (ae?.deux_mains ? 'deux' : MAINS_D_UNE_ARME_ELEMENTAIRE);

/** Ancre HTML d'une arme élémentaire : « arme-elementaire-arc-sang » pour « ressources/pieces-elementaires#arme-elementaire:arc:sang ». */
export const ancreDArmeElementaire = (id) => {
  const i = String(id).indexOf('#arme-elementaire:');
  return `arme-elementaire-${String(id).slice(i < 0 ? 0 : i + 18).replace(/[:/#]/g, '-')}`;
};

/**
 * Les effets d'une arme élémentaire, sur la ligne de ses effets (R401) : sa capacité (« Pointe bordeaux (actif) : … », comme la page « Pièces élémentaires »
 * l'écrit), puis l'effet du tableau tel qu'écrit (`ae.effet` : « Dégâts frappe, +13 dégâts, Ignore 8 AP… », rien n'en est tiré ni réécrit).
 * `ae` : la ligne de lib/armes-db.mjs (familles[].armes_elementaires).
 */
export function htmlDesEffetsElementaires(ae) {
  const lignes = [];
  if (ae.capacite_nom || ae.capacite_texte) {
    const nom = ae.capacite_nom ? `<strong class="arme-capacite__nom">${e(ae.capacite_nom)}</strong>${ae.capacite_mode ? ` <span class="arme-capacite__mode">(${e(ae.capacite_mode)})</span>` : ''}` : '';
    lignes.push(`<span class="arme-effet arme-capacite">${nom}${nom && ae.capacite_texte ? ' : ' : ''}${e(ae.capacite_texte ?? '')}</span>`);
  }
  if (ae.effet) lignes.push(`<span class="arme-effet arme-effet--tableau">${e(ae.effet)}</span>`);
  return lignes.length ? lignes.join('') : VIDE;
}

/**
 * Les lignes d'une arme élémentaire dans le tableau de sa famille (décision R167 : « les armes élémentaires sont listées directement dans le tableau de
 * leur famille ») : deux `<tr>`, comme une arme du catalogue (htmlDeLigneDArme : `tr.arme`, puis `tr.arme-suite`), qui portent la classe de leur magie
 * (lib/palette-css.mjs#classeDeMagie : le fond, et le texte de texteSurCouleur ; jamais un style). Ses valeurs sont celles de R401 : son nom, le dé de son
 * arme de base (R401 ; Pugilat selon la Force) et sa portée (celle du tableau si écrite, sinon celle de l'arme de base), son bonus (`bonus_degats`), la solidité de base d'une arme élémentaire
 * (4), sa compétence au choix du porteur (celles du type de l'arme de base), ses types de dégâts (physiques du tableau, puis sa magie : htmlDesTypesDeDegatsElementaires), sa capacité ;
 * ni origine, ni prix ; le métier qui l'améliore (le Forgeron, décision R207 (4), Q58 ; « [Métier à définir] » dans la page copiée « Pièces
 * élémentaires ») est nommé par la note du tableau des améliorations (components/armes/ArmesPage.astro).
 * En lecture sur le site de dev (sa source est la page « Pièces élémentaires ») : aucun `data-ed`, les colonnes du mode modification vides.
 * Le script de la page lit `data-elementaire` (sa magie), `data-gemme` (la gemme de sa magie, celle du coût élémentaire) et les `data-…` des cellules.
 * `ae` : la ligne (familles[].armes_elementaires) ; `solidite` : chargerArmes().solidite_elementaire.
 * `liste` : la même arme dans le tableau « Armes élémentaires » (R485) : identifiant à son préfixe (ancreDeLaListeElementaire), Nom, Arme de base, Compétence,
 * Dégâts, Type de dégâts, Portée, Solidité, sans Origine ni colonnes du mode modification ; ses lignes naissent dépliées (`est-depliee` : elles se voient
 * toujours) et portent la clé de leur magie (`data-cle-magie`), que son filtre lit.
 * Dans un cadre étroit, l'une et l'autre sont une carte (R485, R487 : styles/armes/armes.css), où une valeur que rien d'autre ne nomme porte le nom de sa
 * colonne (`data-label`, celui de l'en-tête).
 */
export function htmlDeLigneDArmeElementaire(ae, { solidite, liste = false }, ctx = {}) {
  const couleur = classeDeMagie(ae.magie);
  // le dé de l'arme de base (R401), ou, pour un pugilat, la règle « selon la Force » de son type
  const de = ae.de ?? (desDeLaRegle(ae.de_regle) || '—');
  const regle = ae.de ? null : ae.de_regle ?? null;
  const bonus = ae.bonus_degats ?? 0;
  const degats = e(bonus ? `${de}+${bonus}` : de);
  const portee = porteeDeLArme(ae);
  const crans = Number(solidite ?? 0);
  const titreDe = regle ? ` title="${e(`Dé selon la Force : ${regle}`)}"` : '';
  const remarque = RENDUS_DES_ARMES['arme-remarque'](ae.remarque);
  const ancre = liste ? ancreDeLaListeElementaire(ae.id) : ancreDArmeElementaire(ae.id);
  const competence = `<td class="arme__competence">${htmlDeCompetencesElementaires(ae.competences, ctx)}</td>`;
  const armeDeBase = `<td class="arme__type"${liste ? attribut('label', 'Arme de base') : ' title="Arme de base"'}>${e(ae.arme_nom ?? '')}</td>`;
  return `<tr class="arme arme--elementaire ${couleur}${liste ? ' est-depliee' : ''}" id="${ancre}" data-arme="${e(ae.id)}" data-base="${e(ae.arme_id)}" data-elementaire="${e(ae.magie)}"${attribut('cle-magie', liste ? cleDeLaMagie(ae) : null)}${attribut('gemme', ae.gemme?.nom)}>`
    + '<th scope="row" class="arme__nom">'
    + `<span class="arme__libelle"><button type="button" class="arme__choisir" aria-pressed="false" title="${e(`Arme élémentaire : ${ae.magie}`)}">${e(ae.nom)}</button></span>`
    // « l'arme s'adapte au porteur » (R167) : une ou deux mains, écrites comme une arme du catalogue `mains = 'une_ou_deux'`, à la même place (choix du
    // leader-technique), sans `data-ed`
    + `<span class="arme__mains">${RENDUS_DES_ARMES['arme-mains'](mainsDUneArmeElementaire(ae), ae, ctx)}</span>`
    + `<span class="arme__note">${remarque}</span>`
    + '</th>'
    + (liste ? armeDeBase + competence : competence + armeDeBase)
    + `<td class="arme__degats"><span class="arme-degats"${attribut('de', de)}${attribut('bonus', bonus)}${titreDe}>${enMorceaux(degats)}</span></td>`
    + `<td class="arme__types">${htmlDesTypesDeDegatsElementaires(ae, ctx.liens)}</td>`
    + `<td class="arme__portee"${attribut('label', 'Portée')}><span class="arme-portee" data-portee="${e(portee)}">${e(portee)}</span></td>`
    + `<td class="arme__durabilite"${attribut('label', '{{solidite}}')}><span class="arme-durabilite" data-durabilite="${crans}" title="${crans} cran${crans > 1 ? 's' : ''} de solidité">${crans}</span></td>`
    + (liste ? '' : `<td class="arme__origine"${attribut('label', 'Origine')}>${VIDE}</td>`
      + '<td class="arme__description ed-seul"></td><td class="arme__cout ed-seul"></td><td class="arme__effet ed-seul"></td>'
      + '<td class="arme__depart ed-seul"></td><td class="arme__monstre-choix ed-seul"></td><td class="arme__remarque-texte ed-seul"></td>')
    + '</tr>'
    + `<tr class="arme-suite arme-suite--elementaire ${couleur}" data-arme-suite="${e(ae.id)}"><td class="arme-suite__marge"></td>`
    + `<td class="arme__effets" colspan="${(liste ? COLONNES_DE_LA_LISTE_ELEMENTAIRE : COLONNES_D_UNE_ARME) - 1}">${htmlDesEffetsElementaires(ae)}</td></tr>`;
}

// ------------------------------------------------------------------------------------------------- le tableau « Armes élémentaires » (R485)

/** L'id du tableau « Armes élémentaires » et son adresse (`#armes-elementaires`) : aucune famille ne peut le prendre, les siennes commencent par `famille-`. */
export const ID_DE_LA_LISTE_ELEMENTAIRE = 'armes-elementaires';
export const TITRE_DE_LA_LISTE_ELEMENTAIRE = 'ARMES ÉLÉMENTAIRES';
/** Colonnes d'une ligne de ce tableau (Nom, Arme de base, Compétence, Dégâts, Type de dégâts, Portée, Solidité). */
export const COLONNES_DE_LA_LISTE_ELEMENTAIRE = 7;
/** Ancre d'une ligne de ce tableau : un préfixe à elle, `arme-elementaire-…` restant à la ligne sous l'arme de base (boutons, adresses, recherche). */
export const ancreDeLaListeElementaire = (id) => `liste-${ancreDArmeElementaire(id)}`;
/** La clé courte d'une magie (`?magie=feu,eau`). */
const cleDeLaMagie = (ae) => cleDeMagieConnue(ae.magie) ?? ae.magie_id;

/**
 * Les armes élémentaires de la page, triées par magie, dans l'ordre du menu des magies (R485) : celles des familles prises dans l'ordre du menu des armes,
 * puis un tri stable sur le rang de leur magie.
 */
export const armesElementairesParMagie = (familles) =>
  menusDesArmes(familles).flatMap((m) => m.familles).flatMap((f) => f.armes_elementaires ?? []).sort((a, b) => a.magie_ordre - b.magie_ordre);

/** Les boutons du filtre par magie (R485) : un par magie qui a des armes, dans l'ordre des lignes (`aes` : armesElementairesParMagie). */
export function htmlDesBoutonsDeMagie(aes) {
  const magies = new Map(aes.map((ae) => [cleDeLaMagie(ae), ae]));
  return [...magies].map(([cle, ae]) => {
    const classe = icone(`magie:${cle}`)?.classe;
    return `<button type="button" class="arme-comp armes-filtre__choix armes-magies__choix ${classeDeMagie(ae.magie)}" data-armes-magie="${e(cle)}" aria-pressed="false">`
      + `${classe ? `<span class="${e(classe)}" aria-hidden="true"></span>` : ''}${e(ae.magie)}</button>`;
  }).join('');
}

/**
 * La case du coût élémentaire d'une ligne d'amélioration (décision R167 : la colonne « Coût élémentaire » du tableau fondu, affichée à la place du coût
 * matériel quand une arme élémentaire est choisie) : le coût tel que la ligne l'écrit (« 2 gemmes communes », « 1 pièce élémentaire »), puis le nom de la
 * gemme de la magie de l'arme choisie (`[data-armes-gemme]`, écrit par le script de la page) ; ses valeurs en attributs (lib/arme-forge.mjs cumule) ;
 * `cumul` (facultatif) : le texte du coût cumulé du +1 au niveau, en infobulle. `a` : la ligne amelioration_equipement.
 */
export function htmlDuCoutElementaire(a, cumul = '') {
  const titre = cumul ? ` title="${e(`Du +1 au +${a.niveau} : ${cumul}`)}"` : '';
  const gemme = a.cout_gemmes ? '<span class="amelioration-cout__gemme" data-armes-gemme></span>' : '';
  return `<span class="amelioration-cout-elementaire"${attribut('gemmes', a.cout_gemmes)}${attribut('qualite', a.cout_gemmes_qualite)}${attribut('pieces', a.cout_pieces_elementaires)}${titre}>${e(a.cout_elementaire_brut ?? '')}${gemme}</span>`;
}

/**
 * Les catégories de familles d'armes (arme_famille.categorie, décision R127), dans l'ordre du menu latéral de la page Armes : les familles de mêlée,
 * puis celles à distance, en une seule liste (réponses du propriétaire, 2026-11-05 : « un menu lattéral sur la gauche comme pour la page chronologie
 * et les bases », « Liste unique » : le `titre` n'est plus affiché sur la page ; c'était celui des deux menus à onglets du 2026-10-23, « Un pour les
 * armes de mêlée l'autre pour les armes à distances »). L'extension du mode modification s'en sert pour placer une famille créée à la fin des siennes.
 */
export const MENUS_DES_ARMES = [
  { categorie: 'contact', titre: 'Armes de mêlée' },
  { categorie: 'distance', titre: 'Armes à distance' },
];

/**
 * Les familles de la page (lib/armes-db.mjs#chargerArmes, dans l'ordre de la base) rangées dans les groupes du menu : [{ categorie, titre, familles }],
 * dans l'ordre de MENUS_DES_ARMES, chaque groupe dans l'ordre des familles, un groupe sans famille omis ; leurs tableaux se suivent dans cet ordre.
 * Une famille d'une autre catégorie (ou sans catégorie) arrête le build : elle n'aurait pas de groupe, et la page la perdrait sans rien dire.
 */
export function menusDesArmes(familles) {
  const sansMenu = familles.filter((f) => !MENUS_DES_ARMES.some((m) => m.categorie === f.categorie));
  if (sansMenu.length) {
    throw new Error(`familles d'armes sans menu (catégorie ni « contact » ni « distance », décision R127) : ${sansMenu.map((f) => `${f.id} (${f.categorie})`).join(', ')}`);
  }
  return MENUS_DES_ARMES.map((m) => ({ ...m, familles: familles.filter((f) => f.categorie === m.categorie) })).filter((m) => m.familles.length > 0);
}

const compteDArmes = (n) => `${n} arme${n > 1 ? 's' : ''}`;
/** Le nombre d'armes d'une famille, comme le dit son entrée du menu et son tableau : « 1 arme », « 3 armes » (celles du catalogue seules : une arme élémentaire se lit sous son arme de base, R401). */
const compteDeFamille = (f) => compteDArmes(f.armes.length);

/**
 * L'ancre du menu latéral du site pour une famille (lib/menu-ancre-rendu.mjs#htmlDeLEntreeDeFamille, R321 (2)) : `#famille-<id>`, son nom, la pastille de son dé et son
 * compte, les `data-ed-lecture` du nom et du dé (R159), `actif` pour la famille affichée au départ. Le même HTML sert à la page construite et au modèle d'une famille créée.
 */
export const ancreDeFamille = (f, { actif = false } = {}) => ({
  ancre: `#famille-${f.id}`, libelle: f.nom, enfants: [],
  famille: {
    id: `armes-menu-famille-${f.id}`, edNom: attributEd('arme_famille', { id: f.id }, 'nom'), edDe: attributEd('arme_famille', { id: f.id }, 'de_brut'),
    de: f.de_brut ?? '', infobulle: infobulleDuDeDeFamille(f.note_brut), compte: compteDeFamille(f), actif,
  },
});

/** L'ancre du menu latéral vers le tableau « Armes élémentaires » (R485) : sans dé ni champ du mode modification ; `n` : son nombre d'armes. */
const ancreDeLaListeDesElementaires = (n) => ({
  ancre: `#${ID_DE_LA_LISTE_ELEMENTAIRE}`, libelle: TITRE_DE_LA_LISTE_ELEMENTAIRE, enfants: [],
  famille: { id: `armes-menu-${ID_DE_LA_LISTE_ELEMENTAIRE}`, de: '', infobulle: '', compte: compteDArmes(n), actif: false },
});

/**
 * Les ancres des familles d'une page Armes : mêlée puis distance (menusDesArmes, R127), la première affichée au départ ; puis, après la dernière famille,
 * « Armes élémentaires » (R485), s'il y en a ; posées sous l'entrée « Armes » (layouts/Base.astro, `ancres`).
 */
export function ancresDesFamilles(familles) {
  const ancres = menusDesArmes(familles).flatMap((m) => m.familles).map((f, i) => ancreDeFamille(f, { actif: i === 0 }));
  const n = armesElementairesParMagie(familles).length;
  return n ? [...ancres, ancreDeLaListeDesElementaires(n)] : ancres;
}

/**
 * La famille fictive des modèles d'une famille créée en mode modification (décision R159 : « créer un nouvel onglet donc un nouveau tableau si
 * besoin ») : components/armes/ArmesPage.astro rend son entrée du menu (EntreeDeFamille.astro) et son tableau (TableauArmes.astro) dans deux `<template
 * data-armes-modele>` ; src/scripts/edition/armes.mjs les remplit (htmlDeFamilleDepuisModele) pour une famille créée, sans autre HTML que celui de la
 * page construite. Des jetons qu'aucun nom ne donne : un identifiant de famille est `normalize(nom)` (lib/text.mjs : lettres, chiffres et tirets, jamais
 * de « _ »), d'où des ids uniques dans la page (`famille-__id__`). Ni note ni arme.
 */
export const MODELE_DE_FAMILLE = Object.freeze({
  id: '__id__', nom: '__nom__', de_brut: '__de__', cout_libelle: '__cout__', note_brut: null, categorie: null, armes: Object.freeze([]),
  // vide comme `armes` : une arme élémentaire est issue d'une arme de base (décision R401), et une famille tout juste créée n'en a pas
  armes_elementaires: Object.freeze([]),
});

/**
 * Le HTML d'un modèle (`modele` : le contenu d'un `<template data-armes-modele>`) pour une famille (`famille` : une ligne arme_famille, celle que
 * renvoie le service à sa création) : chaque jeton de MODELE_DE_FAMILLE remplacé par sa valeur échappée comme Astro l'échappe (test/armes-html.test.mjs
 * compare le résultat au HTML construit d'une famille de la base), et, pour un coût « à l'unité » (`cout_libelle` « (unité) »), l'attribut
 * `data-unite="1"` du tableau (TableauArmes.astro, que src/scripts/armes.mjs lit pour le coût de la fiche). Une famille créée n'a pas de note (son bandeau
 * est « NOM - dé ») : la note du modèle reste vide. Les balises du glossaire du modèle (l'en-tête « {{solidite}} ») restent telles qu'écrites : le
 * middleware ne rend rien dans un `<template>`, et le site de dev les rend dès que le HTML est posé (src/scripts/edition/mots-cles-vivants.mjs).
 */
export function htmlDeFamilleDepuisModele(modele, famille) {
  const html = String(modele ?? '')
    .replaceAll(MODELE_DE_FAMILLE.id, e(famille.id))
    .replaceAll(MODELE_DE_FAMILLE.nom, e(famille.nom))
    .replaceAll(MODELE_DE_FAMILLE.de_brut, e(famille.de_brut ?? ''))
    .replaceAll(MODELE_DE_FAMILLE.cout_libelle, e(famille.cout_libelle ?? ''));
  // la note vide : `data-note` tel qu'Astro l'écrit, `data-note=""` tel qu'un navigateur relit le modèle (innerHTML)
  return String(famille.cout_libelle ?? '').includes('(unité)') ? html.replace(/ data-note(?:="")?(?=[\s>])/, '$& data-unite="1"') : html;
}
