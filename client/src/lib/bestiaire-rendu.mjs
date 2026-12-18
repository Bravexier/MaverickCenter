// Une ligne du tableau des monstres et sa carte (page /bestiaire/, demandes du propriétaire : « Le reste est dans le détail. Une carte qui s'ouvrira à
// côté du tableau avec en plus un encart pour un portrait (placeholder du logo en attendant) » ; « J'aimerais les colonnes suivantes dans cet ordre :
// Espèce | Nom | Type | Catégorie | EP | Lieux »), en HTML, d'après une ligne de lib/bestiaire-db.mjs#chargerMonstres. Le même HTML sert à la page construite
// (components/bestiaire/TableauMonstres.astro) et au mode modification du site de dev (serveur/edition-bestiaire.mjs : la ligne et la carte d'un monstre
// créé depuis la construction du site). Chaque champ modifiable porte son attribut `data-ed-lecture` (lib/edition-modele.mjs#attributEd) et le rendu qui
// le réaffiche (`data-ed-rendu`, lib/monstre-rendu.mjs#RENDUS_DU_BESTIAIRE) ; ceux de la carte ont aussi `data-ed-sur-demande` : ils ne deviennent des
// saisies qu'une fois la carte ouverte (src/scripts/edition/bestiaire.mjs : 315 cartes dans la page). Fonctions pures, tout texte échappé.
import { attributEd } from './edition-modele.mjs';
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

/**
 * Les rubriques d'une carte, dans leur ordre ; santé, chakra et barrière écrites chacune à part (les cartes à plusieurs échelles) se suivent dans un bloc
 * « Santé, chakra, barrière », une colonne chacune, comme la ligne de tuiles d'une carte à une seule échelle (demande du propriétaire : « ils doivent
 * être en ligne », « l'apparence doit être la même que pour les monstres mono EP ») ; chaque rubrique y garde son champ (mode modification).
 */
const TRIO = ['sante', 'chakra', 'barriere'];
function rubriquesEnHtml(rubriques, html) {
  const sortie = [];
  for (let k = 0; k < rubriques.length; k += 1) {
    const trio = rubriques.slice(k, k + 3);
    if (trio.length === 3 && trio.every((r, n) => r.rubrique === TRIO[n])) {
      sortie.push(`<div class="brubrique brubrique--attributs btrio"><dt>${e(RUBRIQUES.attributs)}</dt><dd><dl class="btrio__cases">${trio.map(html).join('')}</dl></dd></div>`);
      k += 2;
    } else sortie.push(html(rubriques[k]));
  }
  return sortie.join('');
}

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

/** Le nom de l'espèce tel que le tableau l'affiche : celui de son groupe (« Ottar », décision R64), sinon le sien ; le champ qui le modifie. */
const nomDEspece = (l, k, options) => (k.groupe
  ? `<span${champ('monstre_groupe', k.groupe, 'nom', options)}>${e(l.espece.groupe.nom)}</span>`
  : `<span${champ('monstre_espece', k.espece, 'nom', options)}>${e(l.espece.nom)}</span>`);

/**
 * La ligne du tableau (`i` : sa place dans l'ordre du doc), colonnes « Espèce | Nom | Type | Catégorie | EP | Lieux » (demande du propriétaire). Le nom reste
 * l'en-tête de ligne (`th scope="row"`, le lien vers la carte) : plusieurs cartes partagent une espèce. `page` : l'adresse de la page du monstre (le lien y
 * mène, le script de la page n'ouvre la carte à côté que sur un grand écran) ; sans page (un monstre créé depuis la construction, rendu par le service),
 * le lien mène à la carte dans la page.
 */
export function htmlDeLigneMonstre(l, i, { page = null } = {}) {
  const c = l.carte;
  const k = cles(l);
  const carte = `carte-${l.ancre}`;
  const nom = c ? champ('monstre', k.monstre, 'nom') : champ('monstre_espece', k.espece, 'nom');
  const cellules = c
    ? [
        // le type, l'alignement et l'échelle sont ceux de l'espèce (R377, migration 0169) : leurs champs visent l'espèce
        `<td${champ('monstre_espece', k.espece, 'type_brut', { rendu: 'monstre-cellule' })}>${RENDUS_DU_BESTIAIRE['monstre-cellule'](c.type)}</td>`,
        `<td${champ('monstre', k.monstre, 'categorie', { rendu: 'monstre-categorie' })}>${htmlDeCategorie(c.categorie, c.categorieBrut)}</td>`,
        `<td class="nombre"${champ('monstre_espece', k.espece, 'ep_brut', { rendu: 'monstre-ep' })}>${e(c.echelle)}</td>`,
      ]
    : [
        `<td>${VIDE}</td>`,
        '<td><span class="vide" title="Pas de carte dans le doc">—</span></td>',
        `<td class="nombre"${champ('monstre_espece', k.espece, 'ep_brut', { rendu: 'monstre-ep' })}>${RENDUS_DU_BESTIAIRE['monstre-ep'](l.espece.ep)}</td>`,
      ];
  return (
    `<tr class="bligne" id="${e(l.ancre)}" data-ligne data-ordre="${i}" data-carte="${e(carte)}" data-facettes="${e(JSON.stringify(l.facettes))}" data-tri="${e(JSON.stringify(l.tri))}"`
    + ` data-ed-monstre="${e(l.id)}" data-ed-espece="${e(l.espece.id)}" data-ed-nature="${c ? 'carte' : 'espece'}">`
    + (k.groupe
      ? `<td class="bligne__espece"${champ('monstre_groupe', k.groupe, 'nom')}>${e(l.espece.groupe.nom)}</td>`
      : `<td class="bligne__espece"${champ('monstre_espece', k.espece, 'nom')}>${e(l.espece.nom)}</td>`)
    + `<th scope="row" class="bligne__nom"><a class="bligne__ouvrir" href="${e(page ?? `#${carte}`)}" aria-controls="${e(carte)}"${nom}>${e(l.nom)}</a></th>`
    + cellules.join('')
    + `<td class="bligne__lieux"${champ('monstre_espece', k.espece, 'lieu_brut', { rendu: 'monstre-lieux' })}>${RENDUS_DU_BESTIAIRE['monstre-lieux'](l.espece.lieu)}</td>`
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
export function htmlDuPortrait({ table, cle, nom, portrait }, { logo, adresse = null }) {
  const src = portrait && adresse ? adresse(portrait.donnees) : null;
  const ligne = ` data-ed-portrait="${e(JSON.stringify([table, cle]))}" data-logo="${e(logo)}"`;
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

/** La carte d'une ligne : en-tête (nom, espèce, catégorie, type, alignement, échelle), portrait (htmlDuPortrait ; `logo` : l'adresse du logo, en attendant,
 * `adresseDuPortrait` : celle d'une image), le curseur d'échelle d'une carte qui en écrit plusieurs (lib/monstre-rendu.mjs#htmlDeLEchelle ; `echelles` :
 * les lignes de `monstre_echelle`), la description repliée sous les tags (l'espèce, puis la créature : descriptionsDe), toute la carte rubrique par
 * rubrique, l'espèce (lieu de rencontre, complément, blocs) et le butin (l'objet du
 * glossaire qu'une case cite en infobulle : `glossaire`, les lignes de `monstre_butin_objet` ; `elements`, les noms des magies, décision R57). Une espèce sans carte n'a que sa partie « espèce ».
 * `liens` : ceux de chargerMonstres, pour lier le type de dégâts de chaque attaque (nu sans eux). `seule` : la carte de la page du monstre (components/bestiaire/PageMonstre.astro), toujours affichée, sans « Fermer ». */
export function htmlDeCarteMonstre(l, { logo, adresseDuPortrait = null, echelles = [], glossaire = [], elements = [], magiesDesCibles = {}, liens = null, seule = false }) {
  const c = l.carte;
  const k = cles(l);
  const id = `carte-${l.ancre}`;
  const s = { surDemande: true };
  const badges = c
    ? `<span${champ('monstre', k.monstre, 'categorie', { rendu: 'monstre-categorie', ...s })}>${htmlDeCategorie(c.categorie, c.categorieBrut)}</span>`
      + `<span class="bbadge"${cadre(!plein(c.type))}><span${champ('monstre_espece', k.espece, 'type_brut', s)}>${e(c.type)}</span></span>`
      + `<span class="bbadge"${cadre(!plein(c.alignement))}><span${champ('monstre_espece', k.espece, 'alignement_brut', s)}>${e(c.alignement)}</span></span>`
      + `<span class="bbadge bbadge--ep">Créature échelle <span${champ('monstre_espece', k.espece, 'ep_brut', { rendu: 'monstre-ep' })}>${e(c.echelle)}</span></span>`
    : '<span class="bbadge">Pas encore de carte de combat dans le doc</span>';
  const descriptions = descriptionsDe(l, k);
  const tete = `<header class="bcarte__tete"><div class="bcarte__titres">`
    // la page du monstre : son nom est le titre de la page
    + `<${seule ? 'h1' : 'h3'} id="${e(id)}-titre"${c ? champ('monstre', k.monstre, 'nom', s) : champ('monstre_espece', k.espece, 'nom')}>${e(l.nom)}</${seule ? 'h1' : 'h3'}>`
    + `<p class="bcarte__espece">${nomDEspece(l, k)} <span class="muted">(<span${champ('monstre_espece', k.espece, 'ep_brut', s)}>${e(l.espece.ep)}</span>)</span></p>`
    + `<p class="bcarte__badges">${badges}</p></div>`
    // la description, sous les tags et au-dessus du filet de l'en-tête, repliée (demande du propriétaire : « directement dans le bandeau du haut juste en
    // dessous de ses tags avant le premier séparateur […] déroulable, enroulée par défaut ») : celle de l'espèce, puis celle de la créature si elle en a une,
    // à la ligne (décision R65 : descriptionsDe) ; ni `data-repli` (le script de la page en ferait un tableau repliable) ni titre (la page d'un monstre n'a
    // pas de h3 à h6)
    + `<details class="bcarte__description"${cadre(descriptions.every((d) => !plein(d.texte)))}><summary>Description</summary>`
    + descriptions.map((d) => `<p class="texte ${d.classe}"${cadre(!plein(d.texte))}><span${champ(d.table, d.cle, 'description', s)}>${e(d.texte)}</span></p>`).join('')
    + '</details>'
    + htmlDuPortrait({ table: c ? 'monstre' : 'monstre_espece', cle: c ? k.monstre : k.espece, nom: l.nom, portrait: l.portrait }, { logo, adresse: adresseDuPortrait })
    + (seule ? '' : `<a class="bcarte__fermer" href="#${e(l.ancre)}" aria-label="${e(`Fermer la carte de ${l.nom}`)}">Fermer</a>`)
    + '</header>';
  // le curseur d'échelle : refait quand l'échelle de l'espèce (`data-ep-brut`) ou la catégorie de la carte change (mode modification : src/scripts/edition/bestiaire.mjs
  // le recalcule de ces deux attributs) ; vide pour une carte d'une seule échelle
  const echelle = c ? `<div class="bcarte__echelle" data-echelle-de="${e(l.id)}" data-ep-brut="${e(l.espece.ep)}" data-categorie="${e(c.categorie)}">${htmlDeLEchelle(c.echelle, c.categorie, echelles, renvoieAuxDegatsMoyens(c.rubriques))}</div>` : '';
  // les échelles qu'écrit la carte : une formule « N (+k/mEP) » ou « N (+k/EP) » se calcule à chacune (décisions R55, R59)
  const echellesDeLaCarte = c ? echellesEcrites(c.echelle) : [];
  // les types de dégâts des attaques (R288, R299) : ceux de la rubrique « Dégâts » qui fait foi pour les attaques (la première, lib/monstre-champs.mjs#valeursDeLaCarte)
  const rubriqueDesAttaques = c?.rubriques.find((r) => r.rubrique === 'degats');
  const laCarte = c
    ? `<section class="bcarte__section" aria-label="La carte">`
      + `<p class="varie-note"${cadre(!c.variable)}><span${champ('monstre_espece', k.espece, 'variable', { rendu: 'monstre-variable', ...s })}>${c.variable ? e(PHRASE_VARIABLE) : ''}</span></p>`
      + `<dl class="brubriques">${rubriquesEnHtml(rubriquesAvecCapacites(c.rubriques), (r) => `<div class="brubrique brubrique--${e(r.rubrique)}"><dt>${e(r.titre)}</dt>`
        + (r.rubrique === 'capacites'
          ? `<dd data-capacites-de="${e(l.id)}">${htmlDesCapacitesDeLaCarte(l)}</dd></div>`
          : `<dd${champ('monstre_rubrique', { monstre_id: l.id, rang: r.rang }, 'texte', { rendu: 'monstre-rubrique', ...s })}>${htmlDeRubrique(r.rubrique, r.texte, { echelles: echellesDeLaCarte, magiesDesCibles, ...(r === rubriqueDesAttaques ? { attaques: c.attaques, liens } : {}) })}</dd></div>`))}</dl></section>`
    : '';
  const es = l.espece;
  // les intitulés des sections : sous le nom de la carte (h3 dans le tableau, h1 sur la page du monstre)
  const hs = seule ? 'h2' : 'h4';
  // l'espèce : sa description est dans l'en-tête ; la section se cache quand il ne reste ni lieu, ni complément, ni bloc (son titre seul ne compte pas pour
  // le mode modification, qui la rouvre : `data-ed-cadre` ne regarde que les champs de ses paragraphes et de ses blocs)
  const espece = `<section class="bcarte__section" aria-label="${k.groupe ? e(es.nom) : 'L’espèce'}" data-ed-cadre="p [data-ed-sur-demande], details [data-ed-sur-demande]"`
    + `${plein(es.lieu) || plein(es.complement) || es.blocs.length ? '' : ' hidden'}>`
    + `<${hs}${champ('monstre_espece', k.espece, 'nom', s)}>${e(es.nom)}</${hs}>`
    + `<p${cadre(!plein(es.lieu))}><strong>Lieu de rencontre :</strong> <span${champ('monstre_espece', k.espece, 'lieu_brut', s)}>${e(es.lieu)}</span></p>`
    + `<p class="texte"${cadre(!plein(es.complement))}><span${champ('monstre_espece', k.espece, 'complement', s)}>${e(es.complement)}</span></p>`
    + es.blocs
      .map((b) => `<details class="bbloc"><summary>${e(b.titre)}</summary><p class="texte"${champ('monstre_espece_bloc', { espece_id: es.id, rang: b.rang }, 'texte', s)}>${e(b.texte)}</p></details>`)
      .join('')
    + '</section>';
  const sienne = (cat) => (c?.categorie === cat ? ' class="est-sienne"' : '');
  const butin = es.butin.length
    ? `<section class="bcarte__section" aria-label="Butin"><${hs}>Butin <span class="muted">(score au 3d100)</span></${hs}><div class="bbutin__defile"><table class="bbutin">`
      + `<thead><tr><th scope="col">Score</th>${Object.entries(CATEGORIES).map(([cat, libelle]) => `<th scope="col"${sienne(cat)}>${e(libelle)}</th>`).join('')}</tr></thead>`
      + `<tbody>${es.butin
        .map((t) => `<tr><th scope="row" class="nombre">${e(t.score)}</th>${Object.keys(CATEGORIES)
          .map((cat) => `<td${sienne(cat)}>${t[cat] ? `<span class="texte"${champ('monstre_butin', { espece_id: es.id, rang: t.rang, categorie: cat }, 'texte', { rendu: 'monstre-butin', ...s })}>${htmlDuButin(t[cat], glossaire, elements)}</span>` : VIDE}</td>`)
          .join('')}</tr>`)
        .join('')}</tbody></table></div></section>`
    : '';
  return `<article class="bcarte${seule ? ' bcarte--seule' : ''}" id="${e(id)}" aria-labelledby="${e(id)}-titre" data-carte="${e(l.ancre)}">${tete}${echelle}${laCarte}${espece}${butin}</article>`;
}
