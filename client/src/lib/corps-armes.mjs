// Corps de la page « Armes » (page.corps_md de ressources/armes) suivi depuis les tables : l'édition du site de dev (client/serveur/edition.mjs) et le rejeu
// du journal (recalculerLesPages) y réécrivent la ligne Markdown d'une arme, d'un matériau ou d'une amélioration modifiés, la ligne « TOTAL » et la liste
// des armes de départ, et la section d'une famille renommée ou créée (décision R159). Ce corps ne s'affiche pas (la page est rendue depuis les tables : components/armes/ArmesPage.astro, demande du propriétaire :
// « Pas de tableau markdown ») ; il sert à la recherche (search-index.json) et aux [[liens]].
//
// Stratégie : REMPLACEMENT DE LIGNES, comme lib/corps-magies.mjs. Chaque ligne de tableau se rend depuis sa ligne de la base exactement comme
// l'importeur l'a écrite (test/corps-armes.test.mjs : chaque arme, matériau et amélioration de la base retrouve sa ligne, la liste des armes de départ se
// refait à l'identique) ; la ligne d'avant est cherchée dans la section de sa famille (une arme peut être écrite sous deux bandeaux : Crochet grappin) et
// remplacée ; une arme créée depuis le site s'ajoute à la fin du tableau de sa famille, une arme supprimée en part. Une ligne introuvable (corps qui n'a plus la forme de l'importeur) lève ErreurCorpsArmes : le service refuse le lot plutôt que de laisser le
// corps en retard. La remarque d'une arme (arme.remarque) suit aussi, sous le tableau de sa famille (corpsAvecRemarqueDArme). Fonctions pures, sans
// dépendance.

import { totalDesAmeliorations } from './arme-champs.mjs';
import { remplacerLesLignesDeDonnees, tableauxDe } from './corps-tableaux.mjs';

export const PAGE_DES_ARMES = 'ressources/armes';

export class ErreurCorpsArmes extends Error {
  constructor(message) {
    super(message);
    this.name = 'ErreurCorpsArmes';
  }
}

/** Une case de tableau : lignes sans espaces de bord, jointes par <br>, « | » échappé (cell_md de l'importeur). */
const celluleDArmes = (valeur) =>
  String(valeur ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).join('<br>').replace(/\|/g, '\\|');

/** La ligne d'une arme : Nom | Coût | Catégorie | Effet | Description. */
export const ligneDArme = (a) =>
  `| ${celluleDArmes(a.nom_brut)} | ${celluleDArmes(a.cout_brut)} | ${celluleDArmes(a.categorie_brut)} | ${celluleDArmes(a.effet)} | ${celluleDArmes(a.description)} |`;

/** La ligne d'un matériau : Matière | Prix matériaux | Effets. */
export const ligneDeMateriau = (nom, m) => `| ${celluleDArmes(nom)} | ${celluleDArmes(m.prix_brut)} | ${celluleDArmes(m.effet_brut)} |`;

/** La ligne d'une amélioration d'arme : Niveau | Coût | Effet. */
export const ligneDAmelioration = (a) => `| +${a.niveau} | ${celluleDArmes(a.cout_brut)} | ${celluleDArmes(a.effet_brut)} |`;

/** La ligne « TOTAL » du tableau des améliorations d'arme (le total se calcule depuis les niveaux : décision R380, lib/arme-champs.mjs#totalDesAmeliorations). */
export const ligneDuTotal = (total) => `**TOTAL** : ${total ?? ''}`;

/** Le nom d'une arme dans la liste des armes de départ : sa cellule Nom sur une ligne (« Dague (une main) »). */
const nomDeDepart = (a) => String(a.nom_brut ?? '').replace(/\s+/g, ' ').trim();

const TITRE_DE_DEPART = '## Armes sur fond bleu dans la source';
const TITRE_DES_MATERIAUX = '## MATÉRIAUX';
const TITRE_DES_AMELIORATIONS = '## AMÉLIORATION';

/** Bornes [début, fin[ (indices de lignes) de la section qui commence par la ligne `estTitre`, jusqu'au titre « ## » suivant. */
function section(lignes, estTitre, quoi) {
  const debut = lignes.findIndex(estTitre);
  if (debut < 0) throw new ErreurCorpsArmes(`section introuvable : ${quoi}`);
  let fin = lignes.findIndex((l, i) => i > debut && /^## /.test(l));
  if (fin < 0) fin = lignes.length;
  return [debut, fin];
}

/**
 * Le titre « ## » de la section d'une famille d'armes : son bandeau tel qu'écrit, échappé comme l'importeur (« ## ÉPÉES - D10 », « ## ARME DE JET - D6
 * \[Un matériau…\] »). Une comparaison exacte : un nom qui en commence un autre (« ARC », « ARC LONG ») ne désigne jamais l'autre section.
 * @param {{ libelle_brut: string }} famille
 */
export const titreDeSectionDeFamille = (famille) => `## ${echapper(famille.libelle_brut)}`;
const titreDeFamille = (famille) => (l) => l === titreDeSectionDeFamille(famille);

/** L'en-tête du tableau d'une famille (sa colonne de coût : arme_famille.cout_libelle) et sa ligne de séparation, comme l'importeur les écrit. */
export const enteteDeFamille = (famille) => `| Nom | ${celluleDArmes(famille.cout_libelle)} | Catégorie | Effet | Description |`;
const SEPARATEUR_DE_TABLEAU = '| --- | --- | --- | --- | --- |';

/**
 * Le bandeau écrit d'une famille (arme_famille.libelle_brut) après un changement de nom ou de dé (décision R159) : « NOM - dé », suivi de ce que le
 * bandeau d'avant écrivait après son dé (la note entre parenthèses ou crochets : « (D6 1-2 Force, …) », « [Un matériau permet d'en faire 10] »), gardé
 * tel quel ; une famille créée (`avant` null) : « NOM - dé ». null quand le bandeau d'avant ne commence pas par « <nom> - <dé> » (rien n'est deviné).
 */
export function libelleDeFamille(avant, { nom, de_brut: de }) {
  if (!avant) return `${nom} - ${de}`;
  const debut = `${avant.nom} - ${avant.de_brut}`;
  const libelle = String(avant.libelle_brut ?? '');
  if (avant.de_brut === null || avant.de_brut === undefined || !libelle.startsWith(debut)) return null;
  const suite = libelle.slice(debut.length);
  return suite === '' || /^\s/.test(suite) ? `${nom} - ${de}${suite}` : null;
}

/** Remplace, dans la section, la ligne `avant` par `apres` (une seule fois ; `apres` null : la ligne part) ; ErreurCorpsArmes si elle n'y est pas. */
function remplacerDansSection(corps, bornes, avant, apres, quoi) {
  const lignes = corps.split('\n');
  const [debut, fin] = bornes(lignes);
  const i = lignes.findIndex((l, k) => k > debut && k < fin && l === avant);
  if (i < 0) throw new ErreurCorpsArmes(`ligne introuvable : ${quoi}`);
  if (apres === null) lignes.splice(i, 1);
  else lignes[i] = apres;
  return lignes.join('\n');
}

/** Ajoute `ligne` après la dernière ligne du tableau de la section ; ErreurCorpsArmes si la section n'a pas de tableau. */
function ajouterDansSection(corps, bornes, ligne, quoi) {
  const lignes = corps.split('\n');
  const [debut, fin] = bornes(lignes);
  let derniere = -1;
  for (let k = debut + 1; k < fin; k++) if (lignes[k].startsWith('|')) derniere = k;
  if (derniere < 0) throw new ErreurCorpsArmes(`tableau introuvable : ${quoi}`);
  lignes.splice(derniere + 1, 0, ligne);
  return lignes.join('\n');
}

// --- Remarque d'une arme ---------------------------------------------------------------------------------------------------------------------------
// L'importeur citait la note ou le fil de commentaires d'une cellule sous le tableau qui la porte, dans la même section (tools/sheets/equipement.py#comment_block) :
// « **Commentaire résolu de la cellule « Effet (Bombe perçante) »** : texte » si le texte tient sur une ligne, sinon le libellé seul, une ligne vide, puis
// le texte en paragraphes ; l'intitulé est celui de la colonne suivi, entre parenthèses, de la première ligne de la cellule Nom. arme.remarque en est la
// copie. Une remarque modifiée (ou l'arme renommée, si elle en a une) remplace les entrées de l'arme par une seule, sur une ligne, juste sous le tableau :
// « **Remarque de l’arme « Nom »** : texte » ; vidée, elles partent ; inchangée (nom compris), le corps ne bouge pas.

/** Un texte en ligne échappé comme l'importeur (_esc_chunk : « \ », « ` * _ [ ] < ~ », « & » d'une entité ; les adresses web restent intactes). */
const echapper = (texte) =>
  String(texte ?? '').split(/(https?:\/\/[^\s<>]+)/).map((morceau, i) => (i % 2 ? morceau
    : morceau.replace(/\\/g, '\\\\').replace(/([`*_[\]<~])/g, '\\$1').replace(/&(?=#?\w+;)/g, '\\&'))).join('');
/** Le texte d'un intitulé sans ses échappements Markdown (« Effet (Bombe perçante) »). */
const sansEchappements = (texte) => texte.replace(/\\(.)/g, '$1');
/** La première ligne non vide de la cellule Nom, espaces ramenés à un seul : le nom de l'arme dans l'intitulé d'un commentaire de l'importeur. */
const nomDIntitule = (a) => String(a.nom_brut ?? a.nom ?? '').split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).find(Boolean) ?? '';
/** Le texte d'une remarque sur une ligne (ses lignes non vides, jointes par une espace) ; null sans remarque. */
const remarqueEnLigne = (remarque) => String(remarque ?? '').split(/\r?\n|\r/).map((l) => l.trim()).filter(Boolean).join(' ') || null;
const etiquetteDeRemarque = (nom) => `**Remarque de l’arme « ${echapper(nom)} »**`;
/** L'entrée de la remarque d'une arme dans le corps (une ligne) ; null sans remarque. */
export const ligneDeRemarque = (a) => {
  const texte = remarqueEnLigne(a?.remarque);
  return texte === null ? null : `${etiquetteDeRemarque(a.nom)} : ${echapper(texte)}`;
};
const ETIQUETTE_DE_L_IMPORTEUR = /^\*\*(?:Note|Commentaire résolu|Commentaire) de la cellule « (.+?) »\*\*( : .*)?$/;
/** Début d'un bloc qui n'appartient plus à une entrée de plusieurs lignes : autre libellé, titre, tableau. */
const AUTRE_BLOC = /^(\*\*|#|\|)/;

/**
 * L'entrée [début, fin[ qui commence à la ligne i (une ligne, ou le libellé et ses paragraphes), avec la ligne vide qui la suit. Une entrée sur
 * plusieurs lignes (libellé, ligne vide, puis les paragraphes de la remarque) a au plus `blocs` paragraphes, ceux de la remarque d'avant, et
 * s'arrête plus tôt à la ligne vide que suit un autre bloc (libellé, titre, tableau) : un paragraphe libre qui la suit dans la section reste.
 */
function etendueDeLEntree(lignes, i, fin, surUneLigne, blocs) {
  let j = i + 1;
  if (!surUneLigne) {
    let n = 0;
    for (j = i + 2; j < fin; j++) {
      if (lignes[j] !== '') continue;
      n += 1;
      if (n >= blocs || j + 1 >= fin || AUTRE_BLOC.test(lignes[j + 1])) break;
    }
  }
  return [i, j < fin && lignes[j] === '' ? j + 1 : j];
}

/**
 * Le corps après la remarque d'une arme modifiée (`avant` null : créée ; `apres` null : supprimée), dans la section de sa famille (`bornes`). Les entrées
 * de `avant` (libellé de l'importeur qui nomme sa cellule Nom, ou « Remarque de l’arme ») partent ; celle de `apres` s'ajoute juste sous le tableau.
 */
export function corpsAvecRemarqueDArme(corps, bornes, avant, apres, quoi = '') {
  const memeNom = avant && apres && avant.nom === apres.nom && avant.nom_brut === apres.nom_brut;
  const r1 = remarqueEnLigne(avant?.remarque);
  const r2 = remarqueEnLigne(apres?.remarque);
  if ((memeNom && (avant.remarque ?? null) === (apres.remarque ?? null)) || (r1 === null && r2 === null)) return corps;
  const lignes = corps.split('\n');
  const [debut, fin] = bornes(lignes);
  let finDeSection = fin;
  if (avant) {
    const nom = nomDIntitule(avant);
    const sienne = etiquetteDeRemarque(avant.nom);
    // les paragraphes de la remarque d'avant : ceux d'une entrée de l'importeur sur plusieurs lignes
    const blocs = String(avant.remarque ?? '').split(/\n\s*\n/).filter((b) => b.trim()).length || Infinity;
    for (let i = finDeSection - 1; i > debut; i--) {
      const m = ETIQUETTE_DE_L_IMPORTEUR.exec(lignes[i]);
      const importee = m && sansEchappements(m[1]).endsWith(` (${nom})`);
      const ajoutee = lignes[i] === sienne || lignes[i].startsWith(`${sienne} : `);
      if (!importee && !ajoutee) continue;
      const [a, b] = etendueDeLEntree(lignes, i, finDeSection, importee ? Boolean(m[2]) : lignes[i] !== sienne, blocs);
      lignes.splice(a, b - a);
      finDeSection -= b - a;
    }
  }
  const entree = ligneDeRemarque(apres);
  if (entree) {
    let derniere = -1;
    for (let k = debut + 1; k < finDeSection; k++) if (lignes[k].startsWith('|')) derniere = k;
    if (derniere < 0) throw new ErreurCorpsArmes(`tableau introuvable : ${quoi}`);
    lignes.splice(derniere + 1, 0, '', entree);
  }
  return lignes.join('\n');
}

/**
 * La liste des armes de départ (« ## Armes sur fond bleu dans la source ») refaite depuis les armes : une puce par bandeau qui en a, dans l'ordre des
 * bandeaux, ses armes dans l'ordre du bandeau. `familles` : [{ id, nom, libelle_brut }] dans l'ordre ; `armes` : [{ famille_id, nom_brut, depart_possible, ordre }].
 * Le libellé du bandeau est repris du titre de sa section (tel qu'écrit dans le corps).
 */
export function corpsAvecArmesDeDepart(corps, familles, armes) {
  const lignes = corps.split('\n');
  const [debut, fin] = section(lignes, (l) => l === TITRE_DE_DEPART, 'armes de départ');
  const puces = [];
  for (const f of familles) {
    const noms = armes.filter((a) => a.famille_id === f.id && a.depart_possible === 1).sort((a, b) => a.ordre - b.ordre).map(nomDeDepart);
    if (!noms.length) continue;
    const titre = lignes.find(titreDeFamille(f));
    if (!titre) throw new ErreurCorpsArmes(`section introuvable : ${f.nom}`);
    puces.push(`- Sous « ${titre.slice(3)} » : ${noms.join(', ')}`);
  }
  const premiere = lignes.findIndex((l, i) => i > debut && i < fin && l.startsWith('- Sous « '));
  if (premiere < 0) throw new ErreurCorpsArmes('liste des armes de départ introuvable');
  let derniere = premiere;
  while (derniere + 1 < fin && lignes[derniere + 1].startsWith('- Sous « ')) derniere++;
  lignes.splice(premiere, derniere - premiere + 1, ...puces);
  return lignes.join('\n');
}

/**
 * Le corps après la modification d'une ligne d'une des tables de la page (ressource d'un matériau d'arme renommé, arme, materiau_arme,
 * amelioration_equipement de cible « arme », arme_famille : décision R159). `contexte` : { familles: [{ id, nom, libelle_brut }]
 * (ordre des bandeaux, tels qu'ils sont après la modification), armes: () => lignes arme (pour la liste des armes de départ),
 * nomDuMateriau: (ressource_id) => nom, prixDuMateriau: (ressource_id) => prix_brut de la ressource, ameliorations: () => lignes amelioration_equipement de cible « arme » telles qu'elles sont après la modification
 * (la ligne TOTAL se refait de leur somme, R380) }.
 */
export function corpsDesArmesApres(corps, table, avant, apres, contexte) {
  if (table === 'ressource') {
    // un matériau d'arme renommé : sa ligne du tableau des matériaux
    if (avant.nom === apres.nom) return corps;
    return corpsAvecMateriauRenomme(corps, avant.nom, apres.nom, (lignes) => section(lignes, (l) => l === TITRE_DES_MATERIAUX, 'matériaux'));
  }
  if (table === 'arme_famille') return corpsAvecFamille(corps, avant, apres);
  if (table === 'arme') {
    const ligne = apres ?? avant;
    const famille = contexte.familles.find((f) => f.id === ligne.famille_id);
    if (!famille) throw new ErreurCorpsArmes(`famille inconnue : ${ligne.famille_id}`);
    const bornes = (lignes) => section(lignes, titreDeFamille(famille), famille.nom);
    if (avant && apres && avant.famille_id !== apres.famille_id) return corpsAvecArmeDeplacee(corps, avant, apres, famille, contexte);
    let sortie;
    if (!avant) sortie = ajouterDansSection(corps, bornes, ligneDArme(apres), `${famille.nom} › ${apres.nom}`); // une arme créée : à la fin de son tableau
    else if (!apres) sortie = remplacerDansSection(corps, bornes, ligneDArme(avant), null, `${famille.nom} › ${avant.nom}`); // supprimée : sa ligne part
    else sortie = remplacerDansSection(corps, bornes, ligneDArme(avant), ligneDArme(apres), `${famille.nom} › ${avant.nom}`);
    sortie = corpsAvecRemarqueDArme(sortie, bornes, avant, apres, `${famille.nom} › ${ligne.nom}`);
    // une arme déplacée (arme.ordre changé) : le tableau de sa famille se refait dans l'ordre des tables, l'arme modifiée prise telle qu'elle est après
    if (avant && apres && avant.ordre !== apres.ordre) {
      sortie = corpsAvecLesArmesDeLaFamille(sortie, famille, contexte.armes().map((x) => (x.id === apres.id ? apres : x)));
    }
    const depart = (x) => x?.depart_possible === 1;
    if (depart(avant) !== depart(apres) || (depart(apres) && avant.nom_brut !== apres.nom_brut)) {
      sortie = corpsAvecArmesDeDepart(sortie, contexte.familles, contexte.armes());
    }
    return sortie;
  }
  if (table === 'materiau_arme') {
    const nom = contexte.nomDuMateriau(apres.ressource_id);
    const bornes = (lignes) => section(lignes, (l) => l === TITRE_DES_MATERIAUX, 'matériaux');
    // le prix n'est plus une colonne de materiau_arme (migration 0172) : celui de la ressource, sauf si l'appelant donne l'ancien et le nouveau (prix modifié)
    const prix = contexte.prixDuMateriau?.(apres.ressource_id) ?? null;
    // la ligne en place se retrouve par le nom du matériau : un corps d'avant la 0172 porte encore l'ancien prix de materiau_arme (ceux de R379), qui n'est plus lu
    const lignes = corps.split('\n');
    const [debut, fin] = bornes(lignes);
    const prefixe = `| ${celluleDArmes(nom)} |`;
    const enPlace = lignes.find((l, k) => k > debut && k < fin && l.startsWith(prefixe)) ?? ligneDeMateriau(nom, { prix_brut: prix, ...avant });
    return remplacerDansSection(corps, bornes, enPlace, ligneDeMateriau(nom, { prix_brut: prix, ...apres }), `matériau ${nom}`);
  }
  if (table === 'amelioration_equipement') {
    if (apres.cible !== 'arme') return corps;
    const bornes = (lignes) => section(lignes, (l) => l === TITRE_DES_AMELIORATIONS, 'améliorations');
    const sortie = remplacerDansSection(corps, bornes, ligneDAmelioration(avant), ligneDAmelioration(apres), `amélioration +${avant.niveau}`);
    // la ligne TOTAL se calcule des niveaux (R380) : refaite quand un coût change, quelle que soit sa valeur écrite
    if (avant.cout_ro === apres.cout_ro && avant.cout_materiaux === apres.cout_materiaux) return sortie;
    const lignes = sortie.split('\n');
    const [debut, fin] = bornes(lignes);
    const k = lignes.findIndex((l, i) => i > debut && i < fin && l.startsWith('**TOTAL** : '));
    if (k < 0) throw new ErreurCorpsArmes('ligne introuvable : total des améliorations');
    lignes[k] = ligneDuTotal(totalDesAmeliorations(contexte.ameliorations()));
    return lignes.join('\n');
  }
  return corps;
}

/**
 * Une arme changée de famille (décision R517) : sa ligne et sa remarque quittent la section de l'ancienne famille et entrent dans celle de la nouvelle
 * (`famille`), à la fin, ou à son rang si des armes de la famille viennent après elle (l'annulation d'un lot la remet à sa place). La liste des armes de
 * départ, groupée par famille, suit.
 */
function corpsAvecArmeDeplacee(corps, avant, apres, famille, contexte) {
  const ancienne = contexte.familles.find((f) => f.id === avant.famille_id);
  if (!ancienne) throw new ErreurCorpsArmes(`famille inconnue : ${avant.famille_id}`);
  const de = (lignes) => section(lignes, titreDeFamille(ancienne), ancienne.nom);
  const vers = (lignes) => section(lignes, titreDeFamille(famille), famille.nom);
  let sortie = remplacerDansSection(corps, de, ligneDArme(avant), null, `${ancienne.nom} › ${avant.nom}`);
  sortie = corpsAvecRemarqueDArme(sortie, de, avant, null, `${ancienne.nom} › ${avant.nom}`);
  const lignes = sortie.split('\n');
  const [debut, fin] = vers(lignes);
  // déjà là : le tableau a été refait depuis les tables par le déplacement d'une autre arme (rejeu du journal)
  if (!lignes.slice(debut + 1, fin).includes(ligneDArme(apres))) sortie = ajouterDansSection(sortie, vers, ligneDArme(apres), `${famille.nom} › ${apres.nom}`);
  sortie = corpsAvecRemarqueDArme(sortie, vers, null, apres, `${famille.nom} › ${apres.nom}`);
  const armes = contexte.armes().map((x) => (x.id === apres.id ? apres : x));
  if (armes.some((x) => x.famille_id === famille.id && x.id !== apres.id && x.ordre > apres.ordre)) sortie = corpsAvecLesArmesDeLaFamille(sortie, famille, armes);
  if (avant.depart_possible === 1 || apres.depart_possible === 1) sortie = corpsAvecArmesDeDepart(sortie, contexte.familles, contexte.armes());
  return sortie;
}

/**
 * Le corps après la modification ou la création d'une famille d'armes (décision R159) :
 *   - créée (`avant` null) : sa section à la fin du corps — elle prend le dernier rang des familles (arme_famille.ordre), et les sections des familles
 *     sont les dernières du corps (test/corps-armes.test.mjs) —, titre de son bandeau, puis l'en-tête de son tableau, encore sans arme ;
 *   - renommée ou son dé changé (son bandeau, `libelle_brut`) : le titre de sa section, et sa puce de la liste des armes de départ, qui le recopie ;
 *   - son en-tête de coût changé : la première ligne du tableau de sa section.
 * Une famille ne se supprime pas ; un titre ou un en-tête introuvable (corps qui n'a plus la forme de l'importeur) : ErreurCorpsArmes.
 */
function corpsAvecFamille(corps, avant, apres) {
  if (!apres) throw new ErreurCorpsArmes(`une famille d’armes ne se supprime pas : ${avant?.nom}`);
  const titre = titreDeSectionDeFamille(apres);
  if (!avant) {
    if (corps.split('\n').includes(titre)) throw new ErreurCorpsArmes(`section déjà présente : ${apres.nom}`);
    return `${corps.replace(/\n*$/, '')}\n\n${titre}\n\n${enteteDeFamille(apres)}\n${SEPARATEUR_DE_TABLEAU}\n`;
  }
  let sortie = corps;
  if (avant.libelle_brut !== apres.libelle_brut) {
    const lignes = sortie.split('\n');
    const ancien = titreDeSectionDeFamille(avant);
    const i = lignes.indexOf(ancien);
    if (i < 0) throw new ErreurCorpsArmes(`section introuvable : ${avant.nom}`);
    if (lignes.includes(titre)) throw new ErreurCorpsArmes(`section déjà présente : ${apres.nom}`);
    lignes[i] = titre;
    // sa puce de la liste des armes de départ (elle seule : les autres familles peuvent être renommées par le même rejeu, dans un autre ordre)
    const [debut, fin] = section(lignes, (l) => l === TITRE_DE_DEPART, 'armes de départ');
    const puce = `- Sous « ${ancien.slice(3)} » : `;
    for (let k = debut + 1; k < fin; k++) if (lignes[k].startsWith(puce)) lignes[k] = `- Sous « ${titre.slice(3)} » : ${lignes[k].slice(puce.length)}`;
    sortie = lignes.join('\n');
  }
  if (avant.cout_libelle !== apres.cout_libelle) {
    const bornes = (lignes) => section(lignes, titreDeFamille(apres), apres.nom);
    const lignes = sortie.split('\n');
    const [debut, fin] = bornes(lignes);
    const k = lignes.findIndex((l, j) => j > debut && j < fin && l.startsWith('|'));
    if (k < 0 || lignes[k] !== enteteDeFamille(avant)) throw new ErreurCorpsArmes(`en-tête introuvable : ${apres.nom}`);
    lignes[k] = enteteDeFamille(apres);
    sortie = lignes.join('\n');
  }
  return sortie;
}

/**
 * Tables dont une ligne touche le corps de la page des armes (recalculerLesPages, dans cet ordre) : une famille avant ses armes (la section d'une famille
 * créée ou renommée doit exister sous son titre avant qu'une arme s'y écrive).
 */
export const TABLES_DE_LA_PAGE_DES_ARMES = ['ressource', 'arme_famille', 'arme', 'materiau_arme', 'amelioration_equipement'];

/**
 * Pages qui écrivent les matériaux d'arme dans leurs tableaux, en plus de celle des armes : un matériau est une ressource partagée avec les armures et
 * les boucliers (« comme c'est le même pour armure et bouclier, ça le changera aussi (ça utilisera la même table) »).
 */
export const PAGES_DES_MATERIAUX = ['ressources/armures', 'ressources/bouclier'];

const cleDeCase = (t) => String(t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Un matériau renommé dans le Markdown d'une page : chaque case de tableau qui écrit exactement son ancien nom (à la casse, aux accents et aux espaces
 * près : « Fer Noir » de la grille des armures) et chaque titre « ### Ligne : X » / « ### Colonne : X » qui le nomme prennent le nouveau nom. Un nom qui
 * le contient sans être lui (« Armure Fer/Titane », une armure ; « minerais de titane ») ne change pas. `bornes(lignes)` limite le remplacement à une
 * section (par défaut : tout le corps).
 */
export function corpsAvecMateriauRenomme(corps, ancien, nouveau, bornes = (lignes) => [-1, lignes.length]) {
  const cle = cleDeCase(ancien);
  if (!cle || ancien === nouveau) return corps;
  const lignes = corps.split('\n');
  const [debut, fin] = bornes(lignes);
  const cellule = celluleDArmes(nouveau);
  for (let i = debut + 1; i < fin; i++) {
    const l = lignes[i];
    const titre = /^(#{2,6} (?:Ligne|Colonne) : )(.+)$/.exec(l);
    if (titre && cleDeCase(titre[2]) === cle) lignes[i] = `${titre[1]}${nouveau}`;
    else if (l.startsWith('|') && !/^\|[\s:|-]+\|$/.test(l)) {
      // cases d'une ligne de tableau (séparées par « | » non échappé)
      const cases = l.split(/(?<!\\)\|/);
      lignes[i] = cases.map((c, k) => (k > 0 && k < cases.length - 1 && cleDeCase(c.replace(/\\\|/g, '|')) === cle ? ` ${cellule} ` : c)).join('|');
    }
  }
  return lignes.join('\n');
}

// --- Le corps entier ---------------------------------------------------------------------------------------------------------------------------------
// « Tout recalculer » (serveur/edition-lots.mjs#ecartsDuRecalcul) : quand le corps n'écrit plus une ligne comme le code d'aujourd'hui la rend, la ligne
// d'avant ne se retrouve plus par son texte. Le corps entier se refait alors depuis l'état des tables : chaque tableau est repéré par sa SECTION (le bandeau
// de sa famille, « MATÉRIAUX », « AMÉLIORATION »), ses lignes de données remplacées en bloc par celles de la table, dans leur ordre (arme.ordre,
// materiau_arme.ordre, niveau) ; la liste des armes de départ, la ligne TOTAL et les remarques d'arme se refont de même. La prose du corps ne bouge pas.

/**
 * Le tableau et les remarques de la famille `famille` refaits dans l'ordre de arme.ordre (le changement d'`ordre` d'une arme ne change pas sa ligne : il
 * déplace la ligne ; et « Tout recalculer » remet ainsi dans l'ordre un tableau qui ne l'est plus). `armes` : les armes de toutes les familles.
 */
export function corpsAvecLesArmesDeLaFamille(corps, famille, armes) {
  const lignes = String(corps ?? '').split('\n');
  const bornes = (l) => section(l, titreDeFamille(famille), famille.nom);
  const t = premierTableau(lignes, bornes, famille.nom);
  const siennes = armes.filter((a) => a.famille_id === famille.id).sort((a, b) => a.ordre - b.ordre);
  remplacerLesLignesDeDonnees(lignes, t, siennes.map(ligneDArme));
  refaireLesRemarques(lignes, bornes, siennes, famille.nom);
  return lignes.join('\n');
}

/** Le tableau (en-tête, séparateur, lignes) de la section `bornes` : le premier ; ErreurCorpsArmes s'il n'y en a pas. */
function premierTableau(lignes, bornes, quoi) {
  const [debut, fin] = bornes(lignes);
  const t = tableauxDe(lignes, debut + 1, fin).find((x) => x.fin - x.debut >= 2);
  if (!t) throw new ErreurCorpsArmes(`tableau introuvable : ${quoi}`);
  return t;
}

/** Une entrée de remarque de l'arme `a` dans la section [debut, fin[ : celle de l'importeur (qui nomme sa cellule Nom) ou la sienne (« Remarque de l’arme »). */
function entreesDeLArme(lignes, debut, fin, a) {
  const nom = nomDIntitule(a);
  const sienne = etiquetteDeRemarque(a.nom);
  const entrees = [];
  for (let i = debut + 1; i < fin; i++) {
    const m = ETIQUETTE_DE_L_IMPORTEUR.exec(lignes[i]);
    if (m && sansEchappements(m[1]).endsWith(` (${nom})`)) entrees.push({ i, propre: false, surUneLigne: Boolean(m[2]) });
    else if (lignes[i] === sienne || lignes[i].startsWith(`${sienne} : `)) entrees.push({ i, propre: true, surUneLigne: lignes[i] !== sienne });
  }
  return entrees;
}

/** Un texte sans échappements ni retours, espaces ramenés à un seul : de quoi comparer ce qu'une entrée écrit à la remarque de l'arme. */
const textePlat = (t) => sansEchappements(String(t ?? '')).replace(/\s+/g, ' ').trim();

/** Le texte écrit par une entrée de remarque (libellé exclu). */
function texteDeLEntree(lignes, e, fin, blocs) {
  if (e.surUneLigne) return lignes[e.i].slice(lignes[e.i].indexOf('** : ') + 5);
  const [, fini] = etendueDeLEntree(lignes, e.i, fin, false, blocs);
  return lignes.slice(e.i + 1, fini).filter((l) => l.trim()).join(' ');
}

/**
 * Les remarques des armes d'une famille refaites depuis la table : une arme sans remarque n'a aucune entrée ; une arme avec remarque a l'entrée de
 * l'importeur (gardée telle quelle si elle écrit ce que dit la table) ou la sienne, une ligne juste sous le tableau. Une entrée « Remarque de l’arme »
 * qui ne nomme aucune arme de la famille part (la table ne la dit plus). `armes` : les armes de la famille ; `bornes` : sa section.
 */
function refaireLesRemarques(lignes, bornes, armes, quoi) {
  const bornesAJour = () => bornes(lignes);
  const retirer = (entrees, blocs) => {
    const [, fin] = bornesAJour();
    const etendues = entrees.map((e) => etendueDeLEntree(lignes, e.i, fin, e.surUneLigne, blocs));
    for (const [a, b] of etendues.sort((x, y) => y[0] - x[0])) lignes.splice(a, b - a);
  };
  const inserer = (a) => {
    const [debut, fin] = bornesAJour();
    let derniere = -1;
    for (let k = debut + 1; k < fin; k++) if (lignes[k].startsWith('|')) derniere = k;
    if (derniere < 0) throw new ErreurCorpsArmes(`tableau introuvable : ${quoi}`);
    lignes.splice(derniere + 1, 0, '', ligneDeRemarque(a));
  };
  // une entrée « Remarque de l’arme » d'une arme que la famille n'a plus (ou sous un autre nom) : la table ne la dit plus
  const connues = armes.map((a) => etiquetteDeRemarque(a.nom));
  const orphelines = [];
  const [debut0, fin0] = bornesAJour();
  for (let i = debut0 + 1; i < fin0; i++) {
    if (!lignes[i].startsWith('**Remarque de l’arme « ')) continue;
    if (!connues.some((e) => lignes[i] === e || lignes[i].startsWith(`${e} : `))) orphelines.push({ i, surUneLigne: true });
  }
  retirer(orphelines, 1);
  for (const a of armes) {
    const texte = remarqueEnLigne(a.remarque);
    const blocs = String(a.remarque ?? '').split(/\n\s*\n/).filter((b) => b.trim()).length || Infinity;
    const [debut, fin] = bornesAJour();
    const entrees = entreesDeLArme(lignes, debut, fin, a);
    if (texte === null) {
      retirer(entrees, blocs);
      continue;
    }
    const propres = entrees.filter((e) => e.propre);
    const importees = entrees.filter((e) => !e.propre);
    if (!propres.length && importees.length) {
      // les entrées de l'importeur disent déjà la remarque : elles restent telles que l'importeur les a écrites
      const dit = textePlat(texte);
      if (importees.every((e) => dit.includes(textePlat(texteDeLEntree(lignes, e, fin, blocs))))) continue;
    }
    if (propres.length) {
      lignes[propres[0].i] = ligneDeRemarque(a);
      retirer([...propres.slice(1), ...importees], blocs);
    } else {
      retirer(importees, blocs);
      inserer(a);
    }
  }
}

/**
 * Le corps entier de la page des armes refait depuis les tables. `etat` : { familles: [{ id, nom, libelle_brut, cout_libelle }] (ordre des bandeaux),
 * armes: lignes arme, materiaux: [{ nom, prix_brut, effet_brut }] (materiau_arme.ordre), ameliorations: lignes amelioration_equipement de cible « arme »,
 * }. Le tableau de chaque famille (en-tête de coût et lignes), celui des matériaux et celui des
 * améliorations, la ligne TOTAL, les remarques et la liste des armes de départ sont réécrits ; une section introuvable ou sans tableau lève ErreurCorpsArmes
 * (la page reste telle quelle : « illisible »).
 */
export function corpsDesArmesEntier(corps, etat) {
  const lignes = String(corps ?? '').split('\n');
  for (const f of etat.familles) {
    const bornes = (l) => section(l, titreDeFamille(f), f.nom);
    const t = premierTableau(lignes, bornes, f.nom);
    if (!lignes[t.debut].startsWith('| Nom |')) throw new ErreurCorpsArmes(`en-tête introuvable : ${f.nom}`);
    lignes[t.debut] = enteteDeFamille(f);
    const armes = etat.armes.filter((a) => a.famille_id === f.id).sort((a, b) => a.ordre - b.ordre);
    remplacerLesLignesDeDonnees(lignes, t, armes.map(ligneDArme));
    refaireLesRemarques(lignes, bornes, armes, f.nom);
  }
  const materiaux = (l) => section(l, (x) => x === TITRE_DES_MATERIAUX, 'matériaux');
  remplacerLesLignesDeDonnees(lignes, premierTableau(lignes, materiaux, 'matériaux'), etat.materiaux.map((m) => ligneDeMateriau(m.nom, m)));
  const ameliorations = (l) => section(l, (x) => x === TITRE_DES_AMELIORATIONS, 'améliorations');
  remplacerLesLignesDeDonnees(lignes, premierTableau(lignes, ameliorations, 'améliorations'), etat.ameliorations.map(ligneDAmelioration));
  {
    // la ligne TOTAL se calcule des niveaux (R380)
    const [debut, fin] = ameliorations(lignes);
    const k = lignes.findIndex((l, i) => i > debut && i < fin && l.startsWith('**TOTAL** : '));
    if (k < 0) throw new ErreurCorpsArmes('ligne introuvable : total des améliorations');
    lignes[k] = ligneDuTotal(totalDesAmeliorations(etat.ameliorations));
  }
  return corpsAvecArmesDeDepart(lignes.join('\n'), etat.familles, etat.armes);
}
