// Extension de l'éditeur : les objets légendaires (R523 ; demande du propriétaire, 2027-01-01). Site de dev, mode modification.
//   - /objets-legendaires/ : « + Ajouter un objet légendaire » (formulaire, création immédiate) ; un objet créé ou supprimé depuis la construction est ajouté à
//     la liste ou retiré d'elle (les autres pages de la rubrique aussi) ;
//   - la page d'un objet (construite, ou dessinée sur la 404 par `pageDObjet`) : « Catégorie et magies », « + Ajouter une forme », « Supprimer cette forme »
//     (rang 2 et plus) et « Supprimer cet objet légendaire » (à l'enregistrement, comme une arme) ; une forme créée depuis la construction y est dessinée.
import objetsCss from '../../styles/objets/objets.css?raw';
import { cssDesFigures } from '../../lib/ecus.mjs';
import { cssDesFamilles, cssDesSecondsRangs } from '../../lib/palette-css.mjs';
import { cleDeLigne } from '../../lib/edition-modele.mjs';
import { echapperHtml } from '../../lib/edition-rendu.mjs';
import { cheminDePage } from '../../lib/metiers.mjs';
import {
  adresseDeLEcu, caseDeFamille, champsDeCategorieEtMagies, champsDeCreationDObjet, champsDeForme, classesDeCouleur, htmlDeLaPageDObjet, htmlDUneForme, magiesApres,
} from '../../lib/objets-legendaires-edition.mjs';

const formesSupprimees = new Set(); // rangs cochés « Supprimer cette forme »
let objetSupprime = false;

const fiche = () => document.querySelector('[data-obj-fiche]');
const liste = () => document.querySelector('[data-obj-liste]');
const idDeLaFiche = () => fiche()?.querySelector('[data-ed-corps]')?.dataset.edCorps ?? null;
const categorieDeLaFiche = () => fiche()?.dataset.objCategorie ?? 'arme';
const lireMagies = () => JSON.parse(fiche()?.dataset.objMagies ?? '[]');

/** La page d'un objet créé, à dessiner sur la 404 (scripts/edition/nouvelles.mjs) ; null si la page n'est pas celle d'un objet. */
export function pageDObjet(lignes, id, ed) {
  const objet = lignes.find((l) => l.table === 'objet_legendaire' && l.cle.page_id === id && l.ligne)?.ligne;
  const page = lignes.find((l) => l.table === 'page' && l.cle.id === id && l.ligne)?.ligne;
  if (!objet || !page) return null;
  const magies = lignes.filter((l) => l.table === 'objet_legendaire_magie' && l.cle.page_id === id)
    .reduce((m, l) => magiesApres(m, l.cle.rang, l.ligne), []);
  const formes = lignes.filter((l) => l.table === 'objet_legendaire_bloc' && l.cle.page_id === id && l.ligne && l.cle.rang > 1).map((l) => l.cle.rang).sort((a, b) => a - b);
  return {
    css: [objetsCss, cssDesFigures(), cssDesFamilles(['magie']), cssDesSecondsRangs('magie'), cssDesSecondsRangs('caracteristique')].join('\n'),
    titre: page.titre,
    html: htmlDeLaPageDObjet({ id, titre: page.titre, base: ed.base, categorie: objet.categorie, magies, formes, corps: page.corps_md }),
  };
}

// --- La liste -----------------------------------------------------------------------------------------------------------------------------------
const entreeDe = (id) => liste()?.querySelector(`[data-obj-id="${CSS.escape(id)}"]`) ?? null;
const sansAccents = (t) => String(t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[’‘]/g, "'");

function groupeDe(categorie) {
  const ancre = categorie === 'arme' ? 'armes' : 'autres';
  let groupe = liste().querySelector(`[data-obj-groupe]#${ancre}`);
  if (groupe) return groupe;
  groupe = document.createElement('section');
  groupe.className = 'obj-groupe';
  groupe.id = ancre;
  groupe.dataset.objGroupe = '';
  groupe.innerHTML = `<h2 class="obj-groupe__titre">${ancre === 'armes' ? 'Armes' : 'Autres'} <span data-obj-compte>0</span></h2><ul></ul>`;
  if (ancre === 'armes') liste().querySelector('[data-obj-groupe]')?.before(groupe);
  if (!groupe.isConnected) liste().append(groupe);
  return groupe;
}

function recompter() {
  for (const groupe of liste().querySelectorAll('[data-obj-groupe]')) {
    const total = groupe.querySelectorAll('[data-obj]').length;
    groupe.querySelector('[data-obj-compte]').textContent = String(total);
    groupe.hidden = !total;
  }
}

function ranger(li, categorie) {
  const groupe = groupeDe(categorie);
  const nom = (e) => e.querySelector('[data-obj-nom]')?.textContent ?? e.textContent.trim();
  const suivant = [...groupe.querySelectorAll('[data-obj]')].find((e) => e !== li && nom(e).localeCompare(nom(li), 'fr') > 0);
  if (suivant) suivant.before(li);
  else groupe.querySelector('ul').append(li);
  groupe.hidden = false;
  recompter();
}

/** Ajoute à la liste un objet créé depuis la construction (sans effet s'il y est). `lignes` : les siennes et sa page ; `nom` : à défaut de la page. */
function ajouterALaListe(ed, id, lignes, nom = id) {
  if (!liste() || entreeDe(id)) return entreeDe(id);
  const objet = lignes.find((l) => l.table === 'objet_legendaire' && l.cle.page_id === id && l.ligne)?.ligne;
  if (!objet) return null;
  const page = lignes.find((l) => l.table === 'page' && l.cle.id === id && l.ligne)?.ligne;
  const titre = page?.titre ?? nom;
  const magies = lignes.filter((l) => l.table === 'objet_legendaire_magie' && l.cle.page_id === id)
    .reduce((m, l) => magiesApres(m, l.cle.rang, l.ligne), []).map(([, magie]) => magie);
  const blocs = lignes.filter((l) => l.table === 'objet_legendaire_bloc' && l.cle.page_id === id && l.ligne).map((l) => l.ligne);
  const nomsDesMagies = magies.map((m) => ed.listes.magiesDesEcus?.find((x) => x.id === m)?.libelle ?? m);
  const li = document.createElement('li');
  li.dataset.obj = '';
  li.dataset.objId = id;
  li.dataset.cherche = sansAccents([titre, ...nomsDesMagies, ...blocs.flatMap((b) => [b.titre, b.type_objet, b.texte])].filter(Boolean).join(' '));
  li.dataset.sansLore = '1';
  li.dataset.sansSuper = '1';
  li.innerHTML = `<a class="ed-nouveau" href="${echapperHtml(`${ed.base}${cheminDePage(id)}`)}" data-obj-lien title="Créé sur le site de dev"><img alt="" width="26" height="29" /><span data-obj-nom>${echapperHtml(titre)}</span></a>`;
  li.querySelector('img').src = adresseDeLEcu(ed.listes, magies);
  ranger(li, objet.categorie);
  document.querySelector('.obj-aucun')?.remove();
  return li;
}

function retirerDeLaListe(id) {
  const li = entreeDe(id);
  if (!li) return;
  li.remove();
  recompter();
}

// --- La fiche -----------------------------------------------------------------------------------------------------------------------------------
const conteneurDeForme = (rang) => [...fiche().querySelectorAll('.obj-forme, .obj-phase')].find((c) => rangDuConteneur(c) === rang) ?? null;

function rangDuConteneur(conteneur) {
  const texte = conteneur.querySelector('[data-ed]')?.dataset.ed;
  return texte ? JSON.parse(texte)[1].rang : null;
}

/** Les formes créées depuis la construction vont avant l'encart du Mode Super. */
function listeDesFormesAjoutees() {
  let formes = fiche().querySelector('[data-obj-formes-ajoutees]');
  if (formes) return formes;
  formes = document.createElement('div');
  formes.className = 'obj-formes';
  formes.dataset.objFormesAjoutees = '';
  fiche().querySelector('.obj-super').before(formes);
  return formes;
}

function ajouterLaForme(ed, ligne) {
  const id = idDeLaFiche();
  const presente = conteneurDeForme(ligne.rang);
  if (presente) return presente;
  const formes = listeDesFormesAjoutees();
  formes.insertAdjacentHTML('beforeend', htmlDUneForme(id, ligne.rang, categorieDeLaFiche()));
  const forme = formes.lastElementChild;
  for (const el of forme.querySelectorAll('[data-ed]')) ed.rendre(el, ligne);
  ed.cadres(forme);
  return forme;
}

/** Le tag de la famille n'est écrit que pour une arme : posé ou retiré quand la catégorie change. */
function accorderLaCategorie(ed, categorie) {
  const id = idDeLaFiche();
  if (categorie === categorieDeLaFiche()) return;
  fiche().dataset.objCategorie = categorie;
  const tetes = [[fiche().querySelector('.obj-fiche__tete > div'), 1],
    ...[...fiche().querySelectorAll('.obj-forme')].map((c) => [c.querySelector('.obj-forme__tete > div'), rangDuConteneur(c)])];
  for (const [tete, rang] of tetes) {
    if (!tete || !rang) continue;
    const tag = tete.querySelector('.obj-famille');
    if (categorie !== 'arme') tag?.remove();
    else if (!tag) {
      tete.insertAdjacentHTML('beforeend', caseDeFamille(id, rang));
      const cle = { page_id: id, rang };
      const ligne = ed.lignes?.get(cleDeLigne('objet_legendaire_bloc', cle));
      if (!ligne) continue;
      if (ed.enEdition) ed.monterChamps(tete);
      else ed.rendre(tete.querySelector('.obj-famille [data-ed]'), ligne);
    }
  }
}

/** Les écus et les teintes de la fiche d'après ses magies (un objet à figure garde ses teintes). */
function accorderLesMagies(ed) {
  const magies = lireMagies().map(([, id]) => id);
  const figure = /obj-fiche--figure-(?!neutre)([\w-]+)/.exec(fiche().className)?.[1] ?? null;
  const ecu = adresseDeLEcu(ed.listes, magies, figure);
  for (const img of fiche().querySelectorAll('.obj-fiche__ecu, .obj-super__ecu')) img.src = ecu;
  const entree = entreeDe(idDeLaFiche())?.querySelector('img');
  if (entree) entree.src = ecu;
  if (figure) return;
  const retirees = [...fiche().classList].filter((c) => /^(couleur-|obj-fiche--figure-neutre$)/.test(c));
  fiche().classList.remove(...retirees);
  fiche().classList.add(...classesDeCouleur(ed.listes, magies));
}

function montrerLObjetSupprime(ed) {
  const article = fiche();
  if (!article || article.dataset.objSupprime !== undefined) return;
  article.dataset.objSupprime = '';
  article.classList.remove('ed-supprime');
  // la page dessinée d'un objet créé : son bandeau « Complétez-la » n'a plus lieu d'être
  document.querySelector('main > .banner')?.remove();
  article.innerHTML = `<p class="banner" role="status">Cet objet légendaire est supprimé. <a href="${echapperHtml(`${ed.base}objets-legendaires/`)}">Tous les objets</a></p>`;
}

// --- Boutons du mode modification --------------------------------------------------------------------------------------------------------------
function bouton(texte, classe = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `ed-outil ${classe}`.trim();
  b.textContent = texte;
  return b;
}

function outils(...boutons) {
  const div = document.createElement('div');
  div.className = 'ed-outils ed-outils-objet';
  div.append(...boutons);
  return div;
}

/** Un « Supprimer » qui se coche et s'applique à l'enregistrement, comme pour une arme (edition/armes.mjs#boutonSupprimer). */
function boutonSupprimer(ed, { libelle, coche, titre, cible, basculer }) {
  const b = bouton(libelle, 'ed-outil--danger ed-supprimer');
  b.setAttribute('aria-pressed', 'false');
  b.title = titre;
  b.addEventListener('click', () => {
    const oui = b.getAttribute('aria-pressed') !== 'true';
    basculer(oui);
    b.setAttribute('aria-pressed', String(oui));
    b.textContent = oui ? coche : libelle;
    cible.classList.toggle('ed-supprime', oui);
    ed.marquerModifie();
  });
  return b;
}

function boutonDeForme(ed, forme) {
  const rang = rangDuConteneur(forme);
  if (!rang || rang < 2 || forme.querySelector('.ed-supprimer')) return;
  forme.append(outils(boutonSupprimer(ed, {
    libelle: 'Supprimer cette forme', coche: 'Sera supprimée — annuler', cible: forme,
    titre: 'Supprimer cette forme (à l’enregistrement)',
    basculer: (oui) => (oui ? formesSupprimees.add(rang) : formesSupprimees.delete(rang)),
  })));
}

async function ecrire(ed, operations) {
  const r = await ed.appel('POST', 'edition/', { page: ed.page, operations });
  for (const l of r.lignes) ed.lignes?.set(cleDeLigne(l.table, l.cle), l.ligne);
  return r;
}

function boutonCategorieEtMagies(ed) {
  const b = bouton('Catégorie et magies');
  b.addEventListener('click', () =>
    ed.formulaire({
      titre: 'Catégorie et magies',
      bouton: 'Enregistrer',
      champs: champsDeCategorieEtMagies(ed.listes, { categorie: categorieDeLaFiche(), magies: lireMagies().map(([, id]) => id) }),
      valider: async (valeurs) => {
        const r = await ecrire(ed, [{ op: 'modifier', table: 'objet_legendaire', cle: { page_id: idDeLaFiche() }, valeurs }]);
        for (const l of r.lignes) ed.appliquerLigne(l.table, l.cle, l.ligne);
        ed.annoncer('Enregistré.');
      },
    }));
  return b;
}

function boutonNouvelleForme(ed) {
  const b = bouton('+ Ajouter une forme');
  b.addEventListener('click', () =>
    ed.formulaire({
      titre: 'Nouvelle forme',
      aide: 'La forme est créée tout de suite dans la base du site de dev, après les autres ; complétez-la ensuite sur la page.',
      champs: champsDeForme(),
      valider: async (valeurs) => {
        const id = idDeLaFiche();
        const r = await ecrire(ed, [{ op: 'creer', entite: 'objet_legendaire_bloc', valeurs: { page_id: id, ...valeurs } }]);
        const ligne = r.lignes.find((l) => l.table === 'objet_legendaire_bloc' && l.cle.page_id === id && l.ligne)?.ligne;
        if (!ligne) return;
        const forme = ajouterLaForme(ed, ligne);
        if (ed.enEdition) {
          for (const cadre of forme.querySelectorAll('[data-ed-cadre]')) cadre.hidden = false;
          ed.monterChamps(forme);
          boutonDeForme(ed, forme);
        }
        forme.scrollIntoView({ block: 'center' });
        ed.annoncer(`Forme ajoutée : ${ligne.titre}.`);
      },
    }));
  return b;
}

function boutonNouvelObjet(ed) {
  const avant = document.querySelector('.obj--onglet, .obj-aucun');
  if (!avant || document.querySelector('.ed-creer-objet_legendaire')) return;
  const b = bouton('+ Ajouter un objet légendaire');
  b.addEventListener('click', () =>
    ed.formulaire({
      titre: 'Nouvel objet légendaire',
      aide: 'L’objet est créé tout de suite dans la base du site de dev, avec sa page du Codex (lore à écrire) ; sa page s’ouvre depuis la liste pour le compléter.',
      champs: champsDeCreationDObjet(ed.listes),
      valider: async (valeurs) => {
        const r = await ed.appel('POST', 'edition/', { page: ed.page, operations: [{ op: 'creer', entite: 'objet_legendaire', valeurs }] });
        const id = r.crees.find((c) => c.entite === 'objet_legendaire')?.id;
        if (!id) return;
        const li = ajouterALaListe(ed, id, r.lignes, valeurs.nom);
        li?.scrollIntoView({ block: 'center' });
        const message = document.createElement('span');
        message.innerHTML = `Objet créé : <a href="${echapperHtml(`${ed.base}${cheminDePage(id)}`)}">${echapperHtml(valeurs.nom)}</a>. Ouvrez sa page pour le compléter.`;
        ed.annoncer(message, 'avis');
      },
    }));
  const div = outils(b);
  div.classList.add('ed-creer-objet_legendaire');
  avant.before(div);
}

export const objets = {
  nom: 'objets',
  actif: (doc) => Boolean(doc.querySelector('[data-obj-liste], [data-obj-fiche]')),

  surcouche(ed, lignes) {
    const ids = new Set(lignes.filter((l) => l.table.startsWith('objet_legendaire')).map((l) => l.cle.page_id));
    for (const id of ids) {
      const ligne = lignes.find((l) => l.table === 'objet_legendaire' && l.cle.page_id === id);
      if (ligne && !ligne.ligne) retirerDeLaListe(id);
      else if (ligne && liste()) {
        const li = ajouterALaListe(ed, id, lignes);
        if (li) ranger(li, ligne.ligne.categorie);
      }
    }
    const id = fiche() && idDeLaFiche();
    if (!id) return;
    // la catégorie et les formes d'abord : le rejeu qui suit remplit leurs champs
    const objet = lignes.find((l) => l.table === 'objet_legendaire' && l.cle.page_id === id)?.ligne;
    if (objet) accorderLaCategorie(ed, objet.categorie);
    for (const l of lignes) {
      if (l.table === 'objet_legendaire_bloc' && l.cle.page_id === id && l.ligne && l.cle.rang > 1) ajouterLaForme(ed, l.ligne);
    }
    if (lignes.some((l) => l.table === 'objet_legendaire_magie' && l.cle.page_id === id) || fiche().querySelector('.obj-fiche__ecu:not([src])')) {
      for (const l of lignes) {
        if (l.table === 'objet_legendaire_magie' && l.cle.page_id === id) fiche().dataset.objMagies = JSON.stringify(magiesApres(lireMagies(), l.cle.rang, l.ligne));
      }
      accorderLesMagies(ed);
    }
  },

  ligne(ed, table, cle, ligne) {
    if (table === 'page') {
      const nom = entreeDe(cle.id)?.querySelector('[data-obj-nom]');
      if (nom && ligne) nom.textContent = ligne.titre;
      if (!ligne) retirerDeLaListe(cle.id);
      return;
    }
    if (!table.startsWith('objet_legendaire')) return;
    if (table === 'objet_legendaire') {
      const li = entreeDe(cle.page_id);
      if (!ligne) retirerDeLaListe(cle.page_id);
      else if (li) ranger(li, ligne.categorie);
    }
    if (!fiche() || fiche().dataset.objSupprime !== undefined || cle.page_id !== idDeLaFiche()) return;
    if (table === 'objet_legendaire') {
      if (!ligne) montrerLObjetSupprime(ed);
      else accorderLaCategorie(ed, ligne.categorie);
    } else if (table === 'objet_legendaire_magie') {
      fiche().dataset.objMagies = JSON.stringify(magiesApres(lireMagies(), cle.rang, ligne));
      accorderLesMagies(ed);
    } else if (cle.rang > 1) {
      if (ligne) ajouterLaForme(ed, ligne);
      else conteneurDeForme(cle.rang)?.remove();
    }
  },

  debut(ed) {
    boutonNouvelObjet(ed);
    const article = fiche();
    if (!article || article.dataset.objSupprime !== undefined) return;
    article.querySelector('.obj-fiche__tete').after(outils(
      boutonCategorieEtMagies(ed),
      boutonSupprimer(ed, {
        libelle: 'Supprimer cet objet légendaire', coche: 'Sera supprimé — annuler', cible: article,
        titre: 'Supprimer cet objet légendaire (à l’enregistrement) ; une fiche de personnage qui l’a le perdra, avec une note datée',
        basculer: (oui) => { objetSupprime = oui; },
      }),
    ));
    const ajout = outils(boutonNouvelleForme(ed));
    article.querySelector('.obj-super').before(ajout);
    for (const forme of article.querySelectorAll('.obj-forme, .obj-phase')) boutonDeForme(ed, forme);
  },

  operations(_ed, operations) {
    const id = fiche() && idDeLaFiche();
    if (objetSupprime) return [{ op: 'supprimer', entite: 'objet_legendaire', cle: { page_id: id } }];
    if (!formesSupprimees.size) return operations;
    const garde = operations.filter((op) => !(op.table === 'objet_legendaire_bloc' && formesSupprimees.has(op.cle?.rang)));
    return [...garde, ...[...formesSupprimees].map((rang) => ({ op: 'supprimer', entite: 'objet_legendaire_bloc', cle: { page_id: id, rang } }))];
  },

  fin() {
    formesSupprimees.clear();
    objetSupprime = false;
    for (const el of document.querySelectorAll('.ed-outils-objet')) el.remove();
    for (const el of document.querySelectorAll('[data-obj-fiche], [data-obj-fiche] .ed-supprime')) el.classList.remove('ed-supprime');
  },
};
