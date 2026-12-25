// Page /personnages/ (pages/personnages.astro) : charge les résumés des prétirés auprès du service (GET /api/personnages/), puis filtre et trie la
// liste dans le navigateur (lib/personnages-liste.mjs) ; filtres et tri sont gardés dans l'adresse de la page. Chaque ligne est un lien vers la fiche
// (toute la ligne, pas le nom seul : demande du propriétaire), bordée de la couleur de sa magie (classesDeBordure : les classes de la palette, jamais une couleur) ; le portrait vient de
// GET /api/personnages/<id>/portrait/ (la liste n'en a que l'empreinte et le cadrage), le logo en attendant une image.
// R318 (étape E8) : la liste est rangée en deux sections, « Mes personnages » (fiches `a_moi`), puis les autres fiches de joueur visibles. Les prétirés ont leur page, /pretires/
// (scripts/pretires.mjs ; demande du propriétaire, 2026-12-17) : ce script ne garde que les fiches de joueur de la réponse.
// R330 : la case « Mes personnages seulement » (cochée par défaut, gardée dans l'adresse : `mes=0` décochée) ne garde que les fiches `a_moi`, avec la colonne
// « Visibilité » (un œil ouvert, mi-clos ou fermé) ; décochée, la colonne « Joueur » (nom Discord du propriétaire) la remplace, toute à droite. « Visible par »
// et « Ranger au compte » ne sont plus ici : ils se règlent sur la fiche (scripts/fiche.mjs). Le niveau de la session vient de la réponse de GET /api/moi/ que
// scripts/compte.mjs a déjà reçue (une seule demande par page, zone-menu) ; sans niveau lisible, ni « + ». Contrat avec scripts/compte.mjs, sans module commun : ce script publie la
// réponse dans `window.maverickMoi` (undefined tant qu'elle n'est pas arrivée, null si la demande a échoué) puis émet `maverick:moi` sur `document`
// (`detail` : la réponse, ou null) ; ici, on lit la propriété si l'événement a déjà eu lieu, sinon on l'attend, et on ne fait jamais la requête soi-même.
// R322 : en bas de « Mes personnages », un « + » (lien vers /fiche/?nouvelle=joueur : le générateur vierge, la fiche n'existe qu'au premier « Enregistrer ») pour une session
// Joueur, MJ ou Créateur (`peutCreerUneFiche`) ; caché tant que le niveau n'est pas connu, et jamais montré dans la version portable.
// La liste s'affiche sans l'attendre, « Mes personnages » vient avec elle. Le service reste juge de chaque droit.
// Script de page (navigateur) : il n'importe qu'un module pur que seule cette page utilise (la version portable refuse un module partagé ; il n'importe pas
// lib/compte.mjs, que seul scripts/compte.mjs importe).
import {
  COLONNES, FILTRES_PAR_DEFAUT, adresseDesFiltres, adresseDuPortrait, choixDeFiltres, classesDeBordure, colonneMontree, filtrer, filtresDepuisAdresse,
  adresseDeLaNouvelleFiche, comptesPourRanger, ficheRangee, mesSeulement, messageDEchec, messageDeRangement, niveauDeLaSession, peutCreerUneFiche,
  peutRangerUneFiche, personnagesDeLaPage, sectionsDeLaListe, tracesDeLOeil, trier, visibiliteDe,
} from '../lib/personnages-liste.mjs';

const racine = document.getElementById('personnages');
const formulaire = document.getElementById('filtres');
const sections = {
  mes: { bloc: document.getElementById('mes-personnages'), liste: document.getElementById('lignes-mes') },
  autres: { bloc: document.getElementById('fiches-des-joueurs'), liste: document.getElementById('lignes-autres') },
  sans: { bloc: document.getElementById('fiches-sans-joueur'), liste: document.getElementById('lignes-sans') }, // R433
};
const compte = document.getElementById('compte');
const couleurs = JSON.parse(racine.dataset.couleurs || '{}');
let personnages = [];
let niveau = null; // le niveau de la session (réponse de GET /api/moi/ publiée par scripts/compte.mjs) : null sans session lisible
let charge = false; // la liste reçue du service : avant (ou s'il ne répond pas), ni tri ni filtre n'affichent quoi que ce soit
let filtres = filtresDepuisAdresse(location.search, location.hash);

const element = (balise, classe, contenu) => {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (contenu !== undefined) e.append(contenu);
  return e;
};

/** Le portrait d'une ligne : le carré cadré de l'image (style calculé par le service, lib/portrait.mjs#styleDuCadrage), ou le logo. */
function portrait(p) {
  const cadre = element('span', 'perso__portrait');
  const img = document.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  const adresse = adresseDuPortrait(racine.dataset.api, p);
  if (adresse) {
    if (p.portrait.floute) cadre.toggleAttribute('data-voile', true); // R484 : voilé avant que l'image ne se charge
    img.src = adresse;
    img.setAttribute('style', p.portrait.style);
    img.addEventListener('error', () => {
      img.removeAttribute('style');
      cadre.toggleAttribute('data-voile', false);
      img.src = racine.dataset.logo;
      cadre.toggleAttribute('data-vide', true);
    }, { once: true });
  } else {
    img.src = racine.dataset.logo;
    cadre.toggleAttribute('data-vide', true);
  }
  cadre.append(img);
  return cadre;
}

/** L'œil de la colonne « Visibilité » (R330) : ouvert (Tous), mi-clos (MJ), fermé (Privé), avec son libellé pour qui lit la ligne sans la voir. */
function oeil(p) {
  const libelle = visibiliteDe(p);
  const cellule = element('span', 'col col--visibilite');
  if (!libelle) return cellule;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('perso__oeil');
  for (const d of tracesDeLOeil(p.visibilite)) {
    const trace = document.createElementNS(ns, 'path');
    trace.setAttribute('d', d);
    svg.append(trace);
  }
  cellule.dataset.visibilite = p.visibilite;
  cellule.title = `Visible par : ${libelle}`;
  cellule.append(svg, element('span', 'hors-ecran', `Visible par : ${libelle}`));
  return cellule;
}

let utilisateurs = null; // les comptes où ranger (GET /api/utilisateurs/, Créateur), lus au premier « Ranger au compte… »

/** Les comptes du menu (R431) : lus une fois ; [] si le service ne répond pas (le menu le dit). */
async function lireLesComptes() {
  if (utilisateurs !== null) return utilisateurs;
  try {
    const reponse = await fetch(`${racine.dataset.api}utilisateurs/`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
    utilisateurs = comptesPourRanger((await reponse.json()).utilisateurs ?? []);
  } catch {
    return [];
  }
  return utilisateurs;
}

/**
 * « Ranger au compte… » (R431, R433), sous une fiche sans joueur : le bouton ouvre un menu des comptes (Joueur, MJ, Créateur), puis `PUT /api/personnages/<id>/proprietaire/` ;
 * la réponse met la liste à jour (la fiche quitte la section). Un refus le dit, rien n'est rangé.
 */
function reglageDeRangement(p) {
  const zone = element('div', 'perso-reglages');
  const bouton = element('button', 'perso-reglages__copier', 'Ranger au compte…');
  bouton.type = 'button';
  bouton.dataset.ranger = p.id;
  bouton.setAttribute('aria-label', `Ranger au compte : ${p.nom}`);
  const etat = element('span', 'perso-reglages__etat');
  etat.setAttribute('role', 'status');
  zone.append(bouton, etat);
  bouton.addEventListener('click', async () => {
    bouton.disabled = true;
    etat.textContent = 'Lecture des comptes…';
    const comptes = await lireLesComptes();
    bouton.disabled = false;
    if (!comptes.length) {
      etat.textContent = 'Aucun compte où ranger cette fiche (ou la liste des comptes n’est pas lisible).';
      return;
    }
    etat.textContent = '';
    const menu = element('select');
    menu.setAttribute('aria-label', `Compte de ${p.nom}`);
    menu.append(new Option('Choisir un utilisateur…', ''), ...comptes.map((c) => new Option(c.libelle, c.id)));
    const valider = element('button', 'perso-reglages__copier', 'Ranger');
    valider.type = 'button';
    valider.disabled = true;
    const annuler = element('button', 'perso-reglages__copier', 'Annuler');
    annuler.type = 'button';
    bouton.hidden = true;
    zone.append(menu, valider, annuler);
    const fermer = () => { menu.remove(); valider.remove(); annuler.remove(); bouton.hidden = false; };
    menu.addEventListener('change', () => { valider.disabled = !menu.value; });
    annuler.addEventListener('click', fermer);
    valider.addEventListener('click', async () => {
      const compte = comptes.find((c) => c.id === menu.value);
      if (!compte) return;
      if (!confirm(`Ranger « ${p.nom || 'cette fiche'} » au compte de « ${compte.nom} » ? Ce compte en devient le propriétaire.`)) return;
      menu.disabled = valider.disabled = annuler.disabled = true;
      let statut = null;
      let corps = null;
      try {
        const reponse = await fetch(`${racine.dataset.api}personnages/${encodeURIComponent(p.id)}/proprietaire/`, {
          method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ utilisateur_id: compte.id }),
        });
        statut = reponse.status;
        corps = await reponse.json().catch(() => null);
      } catch {
        statut = null;
      }
      if (statut !== null && statut >= 200 && statut < 300) {
        const i = personnages.findIndex((x) => x.id === p.id);
        if (i >= 0) personnages[i] = ficheRangee(personnages[i], corps, moiId());
        afficher();
        const dit = document.getElementById('rangement-dit');
        dit.textContent = messageDeRangement(p.nom, compte.nom);
        dit.hidden = false;
        return;
      }
      menu.disabled = annuler.disabled = false;
      valider.disabled = !menu.value;
      etat.textContent = messageDEchec('proprietaire', statut, corps);
      if (statut === 404) { personnages = personnages.filter((x) => x.id !== p.id); afficher(); }
    });
  });
  return zone;
}

/** Le compte de la session, si `GET /api/moi/` l'a donné (sinon la fiche rangée n'est jamais « à moi » avant le rechargement). */
const moiId = () => window.maverickMoi?.utilisateur?.id ?? null;

function ligne(p) {
  const a = element('a', 'perso');
  a.href = `${racine.dataset.fiche}?id=${encodeURIComponent(p.id)}`;
  const bordure = classesDeBordure(p, couleurs);
  if (bordure) a.classList.add('perso--magie', ...bordure);
  for (const c of COLONNES.filter((x) => colonneMontree(x, mesApplique()))) {
    if (c.cle === 'portrait') {
      a.append(portrait(p));
    } else if (c.cle === 'visibilite') {
      a.append(oeil(p));
    } else if (c.cle === 'niveau') {
      const n = element('span', 'col col--niveau', element('span', 'hors-ecran', `${c.titre} `));
      n.append(String(p.niveau_global));
      n.title = `${p.xp} XP`;
      a.append(n);
    } else {
      a.append(element('span', `col col--${c.cle}`, String(c.texte(p) ?? '')));
    }
  }
  const li = element('li', null, a);
  // R433 : « Ranger au compte… » sous une fiche sans joueur, hors du lien (un bouton ne se met pas dans un lien), pour le Créateur seul
  if (peutRangerUneFiche(niveau, p)) li.append(reglageDeRangement(p));
  return li;
}

function pasDeFiche(texte) {
  sections.mes.liste.replaceChildren(element('li', 'personnages-vide', texte));
}

/** « Mes personnages seulement » s'applique-t-il (R330 : case cochée et session qui a des fiches) ? */
const mesApplique = () => mesSeulement(filtres, niveau, personnages);

function afficher() {
  if (!charge) return;
  const mes = mesApplique();
  racine.toggleAttribute('data-mes', mes);
  // la case n'a de sens que pour une session qui a des fiches (ou un niveau connu) ; sans compte, la liste montre tout
  document.getElementById('filtre-mes').hidden = niveau === null && !personnages.some((p) => p.a_moi === true);
  // un tri par une colonne cachée (Visibilité sans la case, Joueur avec) se fait par nom
  const tri = colonneMontree(COLONNES.find((c) => c.cle === filtres.tri), mes) ? filtres.tri : 'nom';
  const liste = trier(filtrer(personnages, { ...filtres, mes: mes ? '1' : '0' }), tri, filtres.sens);
  compte.textContent = personnages.length === 0
    ? 'Aucun personnage pour l’instant.'
    : `${liste.length} personnage${liste.length > 1 ? 's' : ''}${liste.length !== personnages.length ? ` sur ${personnages.length}` : ''}`;
  const rangees = sectionsDeLaListe(liste);
  for (const cle of Object.keys(sections)) {
    const { bloc, liste: ol } = sections[cle];
    ol.replaceChildren(...rangees[cle].map(ligne));
    // « Mes personnages » reste visible, même vide, pour une session connectée : le lien du menu y mène (R318)
    bloc.hidden = cle === 'mes' ? niveau === null && !rangees.mes.length : !rangees[cle].length;
  }
  if (!rangees.mes.length && niveau !== null) {
    pasDeFiche(personnages.some((p) => p.a_moi) ? 'Aucune de vos fiches ne correspond à ces filtres.' : 'Aucune fiche n’est rangée à votre compte.');
  }
  const nouvelle = document.getElementById('nouvelle-fiche');
  nouvelle.href = adresseDeLaNouvelleFiche(racine.dataset.fiche);
  nouvelle.hidden = !peutCreerUneFiche(niveau);
  document.getElementById('vide').hidden = !(personnages.length && !liste.length) || !sections.mes.bloc.hidden;
  for (const bouton of racine.querySelectorAll('#tete button[data-cle]')) {
    bouton.hidden = !colonneMontree(COLONNES.find((c) => c.cle === bouton.dataset.cle), mes);
    const actif = bouton.dataset.cle === tri;
    const titre = COLONNES.find((c) => c.cle === bouton.dataset.cle).titre;
    bouton.toggleAttribute('data-actif', actif);
    bouton.setAttribute('aria-label', actif
      ? `${titre} : trié par ordre ${filtres.sens === 'desc' ? 'décroissant' : 'croissant'} (cliquer pour inverser)`
      : `Trier par ${titre.toLowerCase()}`);
    bouton.querySelector('.fleche').textContent = actif ? (filtres.sens === 'desc' ? '▼' : '▲') : '↕';
  }
  history.replaceState(null, '', `${location.pathname}${adresseDesFiltres(filtres)}${location.hash}`); // l'ancre du menu (#mes-personnages) reste
}

function remplirFormulaire() {
  const choix = choixDeFiltres(personnages);
  for (const [nom, liste] of [['race', choix.races], ['magie', choix.magies], ['classe', choix.classes]]) {
    const select = formulaire.elements.namedItem(nom);
    select.replaceChildren(select.options[0], ...liste.map((x) => new Option(x.nom, x.id)));
  }
  for (const [cle, valeur] of Object.entries(filtres)) {
    const champ = formulaire.elements.namedItem(cle);
    if (champ?.type === 'checkbox') champ.checked = valeur === '1';
    else if (champ) champ.value = valeur;
  }
}

formulaire.addEventListener('input', () => {
  for (const cle of Object.keys(FILTRES_PAR_DEFAUT)) {
    const champ = formulaire.elements.namedItem(cle);
    if (champ?.type === 'checkbox') filtres[cle] = champ.checked ? '1' : '0';
    else if (champ) filtres[cle] = champ.value;
  }
  afficher();
});
formulaire.addEventListener('submit', (ev) => ev.preventDefault());
formulaire.addEventListener('reset', () => {
  setTimeout(() => {
    filtres = { ...FILTRES_PAR_DEFAUT, tri: filtres.tri, sens: filtres.sens };
    remplirFormulaire();
    afficher();
  });
});
for (const bouton of racine.querySelectorAll('#tete button[data-cle]')) {
  bouton.addEventListener('click', () => {
    filtres = { ...filtres, sens: filtres.tri === bouton.dataset.cle && filtres.sens === 'asc' ? 'desc' : 'asc', tri: bouton.dataset.cle };
    afficher();
  });
}

/** La liste des personnages que la session voit (GET /api/personnages/) ; lève si le service ne répond pas. */
async function lireLesPersonnages() {
  const reponse = await fetch(`${racine.dataset.api}personnages/`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  return personnagesDeLaPage((await reponse.json()).personnages); // les fiches de joueur et les sans joueur (R433) ; les prétirés ont leur page, /pretires/
}

/**
 * Le niveau de la session, d'après la réponse de `GET /api/moi/` que scripts/compte.mjs publie (`window.maverickMoi`, événement `maverick:moi` sur
 * `document`, `detail` identique) : lue si elle est déjà là, attendue sinon. Aucune requête ici. null si la demande de compte a échoué : aucun réglage.
 */
async function lireLeNiveau() {
  const dejaLa = window.maverickMoi;
  if (dejaLa !== undefined) return niveauDeLaSession(dejaLa);
  return new Promise((resolve) => {
    document.addEventListener('maverick:moi', (e) => resolve(niveauDeLaSession(e.detail ?? null)), { once: true });
  });
}

/** Va à l'ancre de l'adresse si sa section est visible ; vrai si c'est fait. Les sections n'existent qu'une fois la liste lue (l'ancre « Mes personnages » du menu). */
function allerALAncre() {
  const cible = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
  if (!cible || cible.hidden) return false;
  cible.scrollIntoView();
  return true;
}

async function charger() {
  try {
    personnages = await lireLesPersonnages();
    charge = true;
  } catch {
    const b = document.getElementById('indisponible');
    b.textContent = 'Le service des personnages n’est pas joignable : la liste ne peut pas être chargée pour le moment.';
    b.hidden = false;
    compte.textContent = '';
    return;
  }
  // la liste d'abord : le niveau (réponse de compte.mjs) peut arriver après, ou jamais si le compte n'est pas posé
  remplirFormulaire();
  afficher();
  const fait = allerALAncre();
  niveau = await lireLeNiveau();
  remplirFormulaire();
  afficher();
  if (!fait) allerALAncre();
}

charger();
