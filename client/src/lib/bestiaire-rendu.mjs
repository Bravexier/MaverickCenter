// Une ligne du tableau des monstres et sa carte (page /bestiaire/, demandes du propriétaire : « Le reste est dans le détail. Une carte qui s'ouvrira à
// côté du tableau avec en plus un encart pour un portrait (placeholder du logo en attendant) » ; « J'aimerais les colonnes suivantes dans cet ordre :
// Espèce | Nom | Type | Catégorie | EP | Lieux »), en HTML, d'après une ligne de lib/bestiaire-db.mjs#chargerMonstres. Le même HTML sert à la page construite
// (components/bestiaire/TableauMonstres.astro) et au mode modification du site de dev (serveur/edition-bestiaire.mjs : la ligne et la carte d'un monstre
// créé depuis la construction du site). Chaque champ modifiable porte son attribut `data-ed-lecture` (lib/edition-modele.mjs#attributEd) et le rendu qui
// le réaffiche (`data-ed-rendu`, lib/monstre-rendu.mjs#RENDUS_DU_BESTIAIRE) ; ceux de la carte ont aussi `data-ed-sur-demande` : ils ne deviennent des
// saisies qu'une fois la carte ouverte (src/scripts/edition/bestiaire.mjs : 315 cartes dans la page). Fonctions pures, tout texte échappé.
import { attributEd } from './edition-modele.mjs';
import { empreinteDeFiche, fichesDeMonstres } from './bestiaire-fiches.mjs';
import { CATEGORIES_ORDRE, varianteParDefaut, variantesDeCategorie } from './bestiaire-filtres.mjs';
import { CATEGORIES, echellesEcrites, objetDuButin, renvoieAuxDegatsMoyens, RUBRIQUES } from './monstre-champs.mjs';
import { htmlDeCategorie, htmlDeLEchelle, htmlDeRubrique, htmlDesCapacitesDuMonstre, htmlDuButin, PHRASE_VARIABLE, RENDUS_DU_BESTIAIRE } from './monstre-rendu.mjs';
import { cadrageDe, dimensionsDuPortrait, empreinte, styleDuCadrage } from './portrait.mjs';

const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const e = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ENTITES[c]);
const VIDE = '<span class="vide">—</span>';

/** Les attributs d'un champ : `data-ed-lecture` (et son rendu) ; `surDemande` : un champ de la carte, monté à l'ouverture de la carte. */
const champ = (table, cle, colonne, { rendu = null, surDemande = false } = {}) =>
  ` data-ed-lecture="${e(attributEd(table, cle, colonne))}"${rendu ? ` data-ed-rendu="${rendu}"` : ''}${surDemande ? ' data-ed-sur-demande' : ''}`;
/** Un cadre caché quand ses champs sont vides (lib/../scripts/edition/editeur.mjs#cadres), montré en mode modification pour les remplir. */
const cadre = (vide) => ` data-ed-cadre="[data-ed-sur-demande]"${vide ? ' hidden' : ''}`;
const plein = (texte) => String(texte ?? '').trim() !== '';

/** Santé, chakra et barrière écrites à part : un bloc « Santé, chakra, barrière » d'une ligne (unitesDeLaCarte). */
const TRIO = ['sante', 'chakra', 'barriere'];
/**
 * Les rubriques d'une carte, le bloc des capacités à la place de la rubrique « Capacité(s) » (décision R66 : elle n'en garde que la place et le titre ;
 * ses capacités sont dans monstre_capacite) : la première seulement ; une carte sans cette rubrique le reçoit à la fin.
 */
function rubriquesAvecCapacites(rubriques) {
  const k = rubriques.findIndex((r) => r.rubrique === 'capacites');
  if (k < 0) return [...rubriques, { rang: null, rubrique: 'capacites', titre: RUBRIQUES.capacites, texte: '' }];
  return rubriques.filter((r, i) => r.rubrique !== 'capacites' || i === k);
}

/**
 * Le bloc des capacités d'une carte (lib/monstre-rendu.mjs#htmlDesCapacitesDuMonstre), sans champ `data-ed` : le mode modification monte ses saisies sur
 * chaque tuile (src/scripts/edition/bestiaire.mjs) et le service le refait après une modification (serveur/edition-bestiaire.mjs#lignesDuBestiaire).
 */
export const htmlDesCapacitesDeLaCarte = (l) => htmlDesCapacitesDuMonstre(l.carte?.capacites ?? []);

/**
 * L'adresse (sans la base du site) de la page d'un monstre (demande du propriétaire : « Prévoir une page spécifique pour chaque monstre dans le cas où on
 * ne peut pas faire apparaître le tableau et la tuile en même temps » ; pages/bestiaire/monstres/[...chemin].astro) : tirée de l'identifiant figé, jamais
 * du nom (« monstres/loup-garou#carte:loup-garou-superieur » -> « bestiaire/monstres/loup-garou/loup-garou-superieur/ » ; une espèce sans carte,
 * « monstres/ottar-amoureux » -> « bestiaire/monstres/ottar-amoureux/ »). Trois segments au moins : pas de conflit avec une page du wiki
 * « bestiaire/<slug>/ » (les créatures invoquées, dont 12 portent le nom d'un monstre). null pour un identifiant d'une autre forme.
 */
export const cheminDeMonstre = (id) => {
  const m = String(id ?? '').match(/^monstres\/([a-z0-9-]+)(?:#carte:([a-z0-9-]+))?$/);
  return m ? `bestiaire/monstres/${m[1]}/${m[2] ? `${m[2]}/` : ''}` : null;
};

/** Les objets du glossaire du butin que cite une ligne (espèce), une fois chacun, dans l'ordre du glossaire : les bulles qu'écrit la page de ce monstre. */
export function objetsDuButinDe(l, glossaire = [], elements = []) {
  const cites = new Set();
  // comme lib/monstre-rendu.mjs#htmlDuButin : une case cite au plus un objet
  for (const t of l.espece.butin) {
    for (const cat of Object.keys(CATEGORIES)) {
      const o = t[cat] ? objetDuButin(t[cat], glossaire, elements) : null;
      if (o) cites.add(o.objet.id);
    }
  }
  return glossaire.filter((g) => cites.has(g.id));
}

/** Identifiants d'une ligne : la carte (monstre) ou, pour une espèce sans carte, l'espèce. */
const cles = (l) => ({ monstre: { id: l.id }, espece: { id: l.espece.id }, groupe: l.espece.groupe ? { id: l.espece.groupe.id } : null });
/**
 * Les descriptions d'une ligne, dans l'ordre de l'en-tête de sa carte (décision R65 : « l'espèce en premier, l'individu dans un second temps (si présent,
 * séparés par un retour à la ligne) ») : { classe, table, cle, texte } de l'espèce — son groupe s'il en a un (les Ottar, R64), sinon l'espèce du doc —,
 * puis de la créature — l'espèce du doc quand elle est d'un groupe (chaque Ottar), sinon sa carte (`monstre.description`, vide à l'import) ; une espèce
 * sans groupe ni carte n'a que la sienne.
 */
export function descriptionsDe(l, k = cles(l)) {
  const g = l.espece.groupe;
  const espece = g
    ? { classe: 'bcarte__desc-espece', table: 'monstre_groupe', cle: k.groupe, texte: g.description }
    : { classe: 'bcarte__desc-espece', table: 'monstre_espece', cle: k.espece, texte: l.espece.description };
  const creature = g
    ? { classe: 'bcarte__desc-creature', table: 'monstre_espece', cle: k.espece, texte: l.espece.description }
    : l.carte ? { classe: 'bcarte__desc-creature', table: 'monstre', cle: k.monstre, texte: l.carte.description } : null;
  return creature ? [espece, creature] : [espece];
}

/** Le nom de l'espèce tel que la fiche l'affiche : celui de son groupe (« Ottar », décision R64), sinon le sien ; le champ qui le modifie. */
const nomDEspece = (es, options) => (es.groupe
  ? `<span${champ('monstre_groupe', { id: es.groupe.id }, 'nom', options)}>${e(es.groupe.nom)}</span>`
  : `<span${champ('monstre_espece', { id: es.id }, 'nom', options)}>${e(es.nom)}</span>`);

/** Les lignes d'une fiche (lib/bestiaire-fiches.mjs) : ses cartes et ses espèces sans carte, dans l'ordre. */
const lignesDeLaFiche = (fiche) => fiche.sousFiches.flatMap((s) => (s.seule ? [...s.variantes, s.seule] : s.variantes));

/**
 * La ligne d'une fiche dans le tableau (`i` : sa place dans l'ordre du doc), colonnes « Nom | Type | Catégorie | EP | Lieux » (demande du propriétaire,
 * 2026-12-19 : « on retire la colonne nom et la colonne espèce devient nom »). Le nom est l'en-tête de ligne (`th scope="row"`, le lien vers la fiche).
 * `page` : l'adresse de la page d'une de ses cartes (le lien y mène, le script de la page n'ouvre la fiche à côté que sur un grand écran) ; sans page (rendue
 * par le service), le lien mène à la fiche dans la page. `data-ancres` : les ancres de ses cartes (#monstre-…, l'adresse d'avant) ; la catégorie : une
 * pastille par catégorie qui a une carte. Une fiche de groupe (les Ottar) n'a de champ que son nom : type, échelle et lieux sont ceux de sa première espèce.
 */
export function htmlDeLigneFiche(fiche, i, { page = null } = {}) {
  const lignes = lignesDeLaFiche(fiche);
  const es = fiche.sousFiches[0].espece;
  const ke = { id: es.id };
  const g = fiche.groupe;
  const avecCarte = lignes.find((l) => l.carte);
  const cats = new Set(lignes.filter((l) => l.carte).map((l) => l.carte.categorie));
  const carte = `carte-${fiche.ancre}`;
  const sans = (attributs) => (g ? '' : attributs);
  const type = avecCarte ? RENDUS_DU_BESTIAIRE['monstre-cellule'](avecCarte.carte.type) : VIDE;
  return (
    `<tr class="bligne" id="${e(fiche.ancre)}" data-ligne data-ordre="${i}" data-carte="${e(carte)}" data-facettes="${e(JSON.stringify(fiche.facettes))}"`
    + ` data-tri="${e(JSON.stringify(fiche.tri))}" data-ancres="${e(JSON.stringify(lignes.map((l) => l.ancre)))}" data-ed-fiche="${e(fiche.id)}"`
    + ` data-ed-empreinte="${e(empreinteDeFiche(fiche))}">`
    + `<th scope="row" class="bligne__nom"><a class="bligne__ouvrir" href="${e(page ?? `#${carte}`)}" aria-controls="${e(carte)}"`
    + `${g ? champ('monstre_groupe', { id: g.id }, 'nom') : champ('monstre_espece', ke, 'nom')}>${e(fiche.nom)}</a></th>`
    + `<td${sans(champ('monstre_espece', ke, 'type_brut', { rendu: 'monstre-cellule' }))}>${type}</td>`
    + `<td class="bligne__categories">${cats.size ? CATEGORIES_ORDRE.filter((c) => cats.has(c)).map((c) => htmlDeCategorie(c, null)).join(' ') : '<span class="vide" title="Pas de carte dans le doc">—</span>'}</td>`
    + `<td class="nombre"${sans(champ('monstre_espece', ke, 'ep_brut', { rendu: 'monstre-ep' }))}>${RENDUS_DU_BESTIAIRE['monstre-ep'](es.ep)}</td>`
    + `<td class="bligne__lieux"${sans(champ('monstre_espece', ke, 'lieu_brut', { rendu: 'monstre-lieux' }))}>${RENDUS_DU_BESTIAIRE['monstre-lieux'](es.lieu)}</td>`
    + '</tr>'
  );
}

/**
 * Le portrait d'une carte, ou d'une espèce sans carte (demande du propriétaire : « enregistrer le portrait de la même manière que dans la feuille de
 * personnage », migration 0033) : le carré cadré de l'image, sans script (lib/portrait.mjs#styleDuCadrage : cadre carré, image placée en pourcentages),
 * ou le logo en attendant (`logo` : son adresse). `portrait` : { donnees, x, y, zoom } (lib/bestiaire-db.mjs) ; `adresse(donnees)` : l'adresse de
 * l'image — le fichier publié au build (lib/portraits-publies.mjs), la data URL dans le mode modification ; sans adresse (le service rend
 * la carte d'un monstre créé depuis la construction), le logo, et le mode modification charge l'image (src/scripts/edition/bestiaire.mjs).
 * `data-portrait` : l'empreinte de l'image affichée et son cadrage (vide : le logo), `data-ed-portrait` : la ligne qui le porte.
 */
export function htmlDuPortrait({ table, cle, nom, portrait }, { logo, adresse = null, variantes = null }) {
  const src = portrait && adresse ? adresse(portrait.donnees) : null;
  const ligne = ` data-ed-portrait="${e(JSON.stringify([table, cle]))}" data-logo="${e(logo)}"${variantes ? ` data-variantes="${variantes}"` : ''}`;
  if (!src) {
    return `<figure class="bcarte__portrait" data-portrait="" data-vide${ligne}><div class="bcarte__cadre">`
      + `<img src="${e(logo)}" alt="" width="319" height="320" loading="lazy" decoding="async"></div><figcaption>Portrait à venir</figcaption></figure>`;
  }
  const cadrage = cadrageDe(portrait);
  const style = styleDuCadrage(cadrage, dimensionsDuPortrait(portrait.donnees));
  return `<figure class="bcarte__portrait" data-portrait="${e(empreinteDuPortrait(portrait))}"${ligne}><div class="bcarte__cadre">`
    + `<img src="${e(src)}" alt="${e(`Portrait : ${nom}`)}" style="${e(style)}" loading="lazy" decoding="async"></div></figure>`;
}

/** Ce que montre un portrait : l'empreinte de l'image et son cadrage (« 3f2a…9c:0.5:0.5:1 ») ; '' sans image. */
export const empreinteDuPortrait = (portrait) => {
  if (!portrait?.donnees && !portrait?.empreinte) return '';
  const c = cadrageDe(portrait);
  return `${portrait.empreinte ?? empreinte(portrait.donnees)}:${c.x}:${c.y}:${c.zoom}`;
};

/**
 * Les rubriques d'une carte en unités (`k` : son numéro de variante, 1 à n) : { cle, classe, titre, contenu } ; santé, chakra et barrière écrites à part
 * forment une unité « Santé, chakra, barrière » (le bloc `btrio`, demande du propriétaire : « ils doivent être en ligne ») ; le bloc des capacités prend la
 * place de la rubrique « Capacité(s) » (R66). `cle` : la rubrique, son titre et son rang parmi celles de même rubrique et titre de la carte.
 */
function unitesDeLaCarte(l, k, { magiesDesCibles, liens }) {
  const c = l.carte;
  const s = { surDemande: true };
  const echellesDeLaCarte = echellesEcrites(c.echelle);
  // les types de dégâts des attaques (R288, R299) : ceux de la rubrique « Dégâts » qui fait foi pour les attaques (la première, lib/monstre-champs.mjs#valeursDeLaCarte)
  const rubriqueDesAttaques = c.rubriques.find((r) => r.rubrique === 'degats');
  const valeur = (r) => htmlDeRubrique(r.rubrique, r.texte, { echelles: echellesDeLaCarte, magiesDesCibles, ...(r === rubriqueDesAttaques ? { attaques: c.attaques, liens } : {}) });
  const interieure = (r) => `<div class="brubrique brubrique--${e(r.rubrique)}"><dt>${e(r.titre)}</dt><dd${champ('monstre_rubrique', { monstre_id: l.id, rang: r.rang }, 'texte', { rendu: 'monstre-rubrique', ...s })}>${valeur(r)}</dd></div>`;
  const rubriques = rubriquesAvecCapacites(c.rubriques);
  const unites = [];
  const vus = new Map();
  const ajouter = (base, u) => {
    const n = (vus.get(base) ?? 0) + 1;
    vus.set(base, n);
    unites.push({ cle: `${base}#${n}`, ...u });
  };
  for (let i = 0; i < rubriques.length; i += 1) {
    const trio = rubriques.slice(i, i + 3);
    const r = rubriques[i];
    if (trio.length === 3 && trio.every((x, n) => x.rubrique === TRIO[n])) {
      ajouter('attributs', { classe: 'brubrique--attributs btrio', titre: RUBRIQUES.attributs, contenu: `<div data-variantes="${k}"><dl class="btrio__cases">${trio.map(interieure).join('')}</dl></div>` });
      i += 2;
    } else if (r.rubrique === 'capacites') {
      ajouter(`capacites|${r.titre}`, { classe: 'brubrique--capacites', titre: r.titre, contenu: `<div data-variantes="${k}" data-capacites-de="${e(l.id)}">${htmlDesCapacitesDeLaCarte(l)}</div>` });
    } else {
      ajouter(`${r.rubrique}|${r.titre}`, {
        classe: `brubrique--${r.rubrique}`,
        titre: r.titre,
        contenu: `<div data-variantes="${k}"${champ('monstre_rubrique', { monstre_id: l.id, rang: r.rang }, 'texte', { rendu: 'monstre-rubrique', ...s })}>${valeur(r)}</div>`,
      });
    }
  }
  return unites;
}

/**
 * Les rubriques de toutes les cartes d'une sous-fiche, fusionnées (approche retenue par le propriétaire : « une seule fiche fusionnée ») : chaque rubrique une
 * fois, dans l'ordre de la première carte qui l'a (une rubrique d'une carte suivante se range après celle qui la précède dans cette carte) ; dans son `dd`, la
 * valeur de chaque carte qui l'a (`data-variantes`) ; la rubrique elle-même porte les numéros des cartes qui l'ont.
 */
function rubriquesFusionnees(variantes, options) {
  const ordre = [];
  const parCle = new Map();
  variantes.forEach((v, i) => {
    let pos = 0;
    for (const u of unitesDeLaCarte(v, i + 1, options)) {
      const deja = parCle.get(u.cle);
      if (deja) {
        deja.variantes.push(i + 1);
        deja.contenus.push(u.contenu);
        pos = ordre.indexOf(deja) + 1;
      } else {
        const nouvelle = { ...u, variantes: [i + 1], contenus: [u.contenu] };
        parCle.set(u.cle, nouvelle);
        ordre.splice(pos, 0, nouvelle);
        pos += 1;
      }
    }
  });
  return ordre.map((u) => `<div class="brubrique ${u.classe}" data-variantes="${u.variantes.join(' ')}"><dt>${e(u.titre)}</dt><dd>${u.contenus.join('')}</dd></div>`).join('');
}

/**
 * Le choix de la carte d'une sous-fiche (demande du propriétaire : « 3 boutons pour changer la fiche d'une catégorie à l'autre », et une liste quand une
 * catégorie a plusieurs cartes) : trois boutons, toujours, celui d'une catégorie sans carte désactivé ; une liste par catégorie à plusieurs cartes, montrée
 * avec sa catégorie (src/scripts/bestiaire.mjs). Sur la page d'un monstre (`liensDesVariantes`) : des liens vers les pages des autres cartes.
 */
function htmlDuChoix(s, k, { liensDesVariantes = null }) {
  const cats = s.variantes.map((v) => v.carte.categorie);
  const choisie = k === null ? null : cats[k];
  const page = Boolean(liensDesVariantes);
  const boutons = CATEGORIES_ORDRE.map((c) => {
    const ks = variantesDeCategorie(cats, c);
    const libelle = e(CATEGORIES[c]);
    if (page) {
      if (!ks.length) return `<span class="bfiche__cat" data-categorie="${c}" aria-disabled="true">${libelle}</span>`;
      return `<a class="bfiche__cat" data-categorie="${c}" href="${e(liensDesVariantes(s.variantes[ks[0]]))}"${c === choisie ? ' aria-current="page"' : ''}>${libelle}</a>`;
    }
    return `<button type="button" class="bfiche__cat" data-categorie="${c}" aria-pressed="${c === choisie}"${ks.length ? '' : ' disabled'}>${libelle}</button>`;
  });
  const listes = CATEGORIES_ORDRE.filter((c) => variantesDeCategorie(cats, c).length > 1).map((c) => {
    const options = variantesDeCategorie(cats, c)
      .map((n) => `<option value="${e(page ? liensDesVariantes(s.variantes[n]) : String(n + 1))}"${n === k ? ' selected' : ''}>${e(s.variantes[n].nom)}</option>`)
      .join('');
    return `<select class="bfiche__liste" ${page ? 'data-choix-page' : 'data-choix-variante'} data-categorie="${c}" aria-label="${e(`Carte (${CATEGORIES[c]})`)}"${c === choisie ? '' : ' hidden'}>${options}</select>`;
  });
  return `<nav class="bfiche__choix${page ? '' : ' js-seul'}" aria-label="Catégorie">${boutons.join('')}${listes.join('')}</nav>`;
}

/** Une sous-fiche : une espèce et ses cartes (`k` : l'indice de la carte de départ, null sans carte ; `visible` : la sous-fiche de départ). */
function htmlDeSousFiche(fiche, s, k, visible, o) {
  const { logo, adresseDuPortrait = null, echelles = [], glossaire = [], elements = [], magiesDesCibles = {}, liens = null, seule = false } = o;
  const vs = s.variantes;
  const es = s.espece;
  const ke = { id: es.id };
  const premiere = vs[0] ?? s.seule;
  const sd = { surDemande: true };
  const hn = seule ? 'h1' : 'h3';
  const hs = seule ? 'h2' : 'h4';
  const de = (i) => ` data-variantes="${i + 1}"`;
  const c0 = vs[0]?.carte;
  const titres = vs.length
    ? vs.map((v, i) => `<span${de(i)}${champ('monstre', { id: v.id }, 'nom', sd)}>${e(v.nom)}</span>`).join('')
    : `<span${champ('monstre_espece', ke, 'nom')}>${e(es.nom)}</span>`;
  const badges = c0
    ? vs.map((v, i) => `<span${de(i)}${champ('monstre', { id: v.id }, 'categorie', { rendu: 'monstre-categorie', ...sd })}>${htmlDeCategorie(v.carte.categorie, v.carte.categorieBrut)}</span>`).join('')
      + `<span class="bbadge"${cadre(!plein(c0.type))}><span${champ('monstre_espece', ke, 'type_brut', sd)}>${e(c0.type)}</span></span>`
      + `<span class="bbadge"${cadre(!plein(c0.alignement))}><span${champ('monstre_espece', ke, 'alignement_brut', sd)}>${e(c0.alignement)}</span></span>`
      + `<span class="bbadge bbadge--ep">Créature échelle <span${champ('monstre_espece', ke, 'ep_brut', { rendu: 'monstre-ep' })}>${e(c0.echelle)}</span></span>`
    : '<span class="bbadge">Pas encore de carte de combat dans le doc</span>';
  // la description (R65) : celle de l'espèce (son groupe, sinon l'espèce du doc), puis celle de la créature — l'espèce du doc dans un groupe, sinon chaque carte
  const [espece, creature] = descriptionsDe(premiere);
  const creatures = es.groupe || !vs.length ? (creature ? [{ d: creature, attr: '' }] : []) : vs.map((v, i) => ({ d: descriptionsDe(v)[1], attr: de(i) }));
  const descriptions = [{ d: espece, attr: '' }, ...creatures];
  const paragraphe = ({ d, attr }) => `<p class="texte ${d.classe}"${attr}${cadre(!plein(d.texte))}><span${champ(d.table, d.cle, 'description', sd)}>${e(d.texte)}</span></p>`;
  const portraits = vs.length
    ? vs.map((v, i) => htmlDuPortrait({ table: 'monstre', cle: { id: v.id }, nom: v.nom, portrait: v.portrait }, { logo, adresse: adresseDuPortrait, variantes: i + 1 })).join('')
    : htmlDuPortrait({ table: 'monstre_espece', cle: ke, nom: es.nom, portrait: s.seule?.portrait }, { logo, adresse: adresseDuPortrait });
  const tete = `<header class="bcarte__tete"><div class="bcarte__titres">`
    + `<${hn} class="bfiche__titre">${titres}</${hn}>`
    + `<p class="bcarte__espece">${nomDEspece(es)} <span class="muted">(<span${champ('monstre_espece', ke, 'ep_brut', sd)}>${e(es.ep)}</span>)</span></p>`
    + `<p class="bcarte__badges">${badges}</p></div>`
    // la description, sous les tags, repliée (« déroulable, enroulée par défaut ») ; ni `data-repli` ni titre (voir l'en-tête de ce module)
    + `<details class="bcarte__description"${cadre(descriptions.every(({ d }) => !plein(d.texte)))}><summary>Description</summary>${descriptions.map(paragraphe).join('')}</details>`
    + portraits
    + (seule ? '' : `<a class="bcarte__fermer" href="#${e(fiche.ancre)}" aria-label="${e(`Fermer la fiche de ${fiche.nom}`)}">Fermer</a>`)
    + '</header>';
  // le curseur d'échelle de chaque carte (il dépend de sa catégorie) : refait par le mode modification d'après `data-ep-brut` et `data-categorie`
  const echelle = vs.map((v, i) => `<div class="bcarte__echelle" data-echelle-de="${e(v.id)}" data-ep-brut="${e(es.ep)}" data-categorie="${e(v.carte.categorie)}"${de(i)}>`
    + `${htmlDeLEchelle(v.carte.echelle, v.carte.categorie, echelles, renvoieAuxDegatsMoyens(v.carte.rubriques))}</div>`).join('');
  const laCarte = c0
    ? `<section class="bcarte__section" aria-label="La carte">`
      + `<p class="varie-note"${cadre(!c0.variable)}><span${champ('monstre_espece', ke, 'variable', { rendu: 'monstre-variable', ...sd })}>${c0.variable ? e(PHRASE_VARIABLE) : ''}</span></p>`
      + `<dl class="brubriques">${rubriquesFusionnees(vs, { magiesDesCibles, liens })}</dl></section>`
    : '';
  // l'espèce : sa description est dans l'en-tête ; la section se cache quand il ne reste ni lieu, ni complément, ni bloc
  const laEspece = `<section class="bcarte__section" aria-label="${es.groupe ? e(es.nom) : 'L’espèce'}" data-ed-cadre="p [data-ed-sur-demande], details [data-ed-sur-demande]"`
    + `${plein(es.lieu) || plein(es.complement) || es.blocs.length ? '' : ' hidden'}>`
    + `<${hs}${champ('monstre_espece', ke, 'nom', sd)}>${e(es.nom)}</${hs}>`
    + `<p${cadre(!plein(es.lieu))}><strong>Lieu de rencontre :</strong> <span${champ('monstre_espece', ke, 'lieu_brut', sd)}>${e(es.lieu)}</span></p>`
    + `<p class="texte"${cadre(!plein(es.complement))}><span${champ('monstre_espece', ke, 'complement', sd)}>${e(es.complement)}</span></p>`
    + es.blocs.map((b) => `<details class="bbloc"><summary>${e(b.titre)}</summary><p class="texte"${champ('monstre_espece_bloc', { espece_id: es.id, rang: b.rang }, 'texte', sd)}>${e(b.texte)}</p></details>`).join('')
    + '</section>';
  // le butin : la colonne de la catégorie de la carte choisie ressort (CSS d'après `data-categorie-choisie` de la sous-fiche)
  const butin = es.butin.length
    ? `<section class="bcarte__section" aria-label="Butin"><${hs}>Butin <span class="muted">(score au 3d100)</span></${hs}><div class="bbutin__defile"><table class="bbutin">`
      + `<thead><tr><th scope="col">Score</th>${Object.entries(CATEGORIES).map(([cat, libelle]) => `<th scope="col" data-categorie="${cat}">${e(libelle)}</th>`).join('')}</tr></thead>`
      + `<tbody>${es.butin
        .map((t) => `<tr><th scope="row" class="nombre">${e(t.score)}</th>${Object.keys(CATEGORIES)
          .map((cat) => `<td data-categorie="${cat}">${t[cat] ? `<span class="texte"${champ('monstre_butin', { espece_id: es.id, rang: t.rang, categorie: cat }, 'texte', { rendu: 'monstre-butin', ...sd })}>${htmlDuButin(t[cat], glossaire, elements)}</span>` : VIDE}</td>`)
          .join('')}</tr>`)
        .join('')}</tbody></table></div></section>`
    : '';
  const choix = k === null ? '' : ` data-variante="${k + 1}" data-categorie-choisie="${e(vs[k].carte.categorie)}"`;
  // pour le script de la page : la catégorie de chaque carte, et les ancres de ses cartes (#monstre-…, les adresses d'avant), dans l'ordre des variantes
  const pourLeScript = ` data-categories="${e(JSON.stringify(vs.map((v) => v.carte.categorie)))}" data-ancres="${e(JSON.stringify([...vs, ...(s.seule ? [s.seule] : [])].map((l) => l.ancre)))}"`;
  return `<div class="bfiche__sous" data-sous-fiche="${e(es.id)}" data-ed-espece="${e(es.id)}"${choix}${pourLeScript}${visible ? '' : ' hidden'}>`
    + `${tete}${htmlDuChoix(s, k, o)}${echelle}${laCarte}${laEspece}${butin}</div>`;
}

/**
 * La fiche d'une espèce, ou d'un groupe (demande du propriétaire, 2026-12-19, approche « une seule fiche fusionnée ») : un `article.bcarte` ; un groupe (les
 * Ottar) commence par la liste de ses espèces ; puis une sous-fiche par espèce (htmlDeSousFiche), seule la sous-fiche de départ visible avec JavaScript. Dans
 * une sous-fiche, ce qui est propre à une carte porte `data-variantes` ; la sous-fiche porte `data-variante`, la carte montrée (styles/bestiaire/bestiaire.css).
 * `choisie` : l'id d'une carte ou d'une espèce à montrer d'abord (page d'un monstre, ancre #monstre-…) ; sinon la première espèce et sa carte par défaut
 * (lib/bestiaire-filtres.mjs#varianteParDefaut). `liensDesVariantes(ligne)` : la page d'une carte ou d'une espèce (page d'un monstre : le choix fait de liens).
 * Sur la page d'un monstre (`seule`), seule la sous-fiche de `choisie` est écrite.
 * Les options du rendu : celles de htmlDeCarteMonstre d'avant (`logo`, `adresseDuPortrait`, `echelles`, `glossaire`, `elements`, `magiesDesCibles`, `liens`, `seule`).
 */
export function htmlDeFiche(fiche, options) {
  const { seule = false, choisie = null, liensDesVariantes = null } = options;
  const contient = (s) => s.espece.id === choisie || s.seule?.id === choisie || s.variantes.some((v) => v.id === choisie);
  const depart = Math.max(0, fiche.sousFiches.findIndex(contient));
  const sous = fiche.sousFiches.map((s, j) => {
    const cats = s.variantes.map((v) => v.carte.categorie);
    const voulue = s.variantes.findIndex((v) => v.id === choisie);
    const k = voulue >= 0 ? voulue : varianteParDefaut(cats);
    // sur la page d'un monstre (`seule`), la seule sous-fiche de cette page : la liste des Ottar mène aux pages des autres (un seul h1, ses seules bulles)
    return seule && j !== depart ? '' : htmlDeSousFiche(fiche, s, k, j === depart, options);
  });
  const g = fiche.groupe;
  const premiereDe = (s) => s.variantes[varianteParDefaut(s.variantes.map((v) => v.carte.categorie)) ?? 0] ?? s.seule;
  const liste = g
    ? `<p class="bfiche__ottar"><label><span>${e(fiche.nom)}</span> <select ${liensDesVariantes ? 'data-choix-page' : 'data-choix-sous-fiche'}>`
      + fiche.sousFiches.map((s, j) => `<option value="${e(liensDesVariantes ? liensDesVariantes(premiereDe(s)) : s.espece.id)}"${j === depart ? ' selected' : ''}>${e(s.espece.nom)}</option>`).join('')
      + '</select></label></p>'
    : '';
  return `<article class="bcarte bfiche${seule ? ' bcarte--seule' : ''}" id="carte-${e(fiche.ancre)}" aria-label="${e(fiche.nom)}" data-carte="${e(fiche.ancre)}">${liste}${sous.join('')}</article>`;
}

/** La carte d'un seul monstre (ou d'une espèce sans carte) : la fiche de cette seule ligne, à l'ancre de la ligne (tests, bulles). */
export const htmlDeCarteMonstre = (l, options) => htmlDeFiche({ ...fichesDeMonstres([l])[0], ancre: l.ancre }, { ...options, choisie: l.id });
