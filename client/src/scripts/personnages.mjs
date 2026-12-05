// Page /personnages/ (pages/personnages.astro) : charge les résumés des prétirés auprès du service (GET /api/personnages/), puis filtre et trie la
// liste dans le navigateur (lib/personnages-liste.mjs) ; filtres et tri sont gardés dans l'adresse de la page. Chaque ligne est un lien vers la fiche
// (toute la ligne, pas le nom seul : demande du propriétaire), bordée de la couleur de sa magie (classesDeBordure : les classes de la palette, jamais une couleur) ; le portrait vient de
// GET /api/personnages/<id>/portrait/ (la liste n'en a que l'empreinte et le cadrage), le logo en attendant une image.
// R318 (étape E8) : la liste est rangée en trois sections, « Mes personnages » (fiches `a_moi`), les prétirés, puis les autres fiches de joueur visibles.
// R330 : la case « Mes personnages seulement » (cochée par défaut, gardée dans l'adresse : `mes=0` décochée) ne garde que les fiches `a_moi`, avec la colonne
// « Visibilité » (un œil ouvert, mi-clos ou fermé) ; décochée, la colonne « Joueur » (nom Discord du propriétaire) la remplace, toute à droite. « Visible par »
// et « Ranger au compte » ne sont plus ici : ils se règlent sur la fiche (scripts/fiche.mjs). Le niveau de la session vient de la réponse de GET /api/moi/ que
// scripts/compte.mjs a déjà reçue (une seule demande par page, zone-menu) ; sans niveau lisible, ni case ni bouton de copie. Contrat avec scripts/compte.mjs, sans module commun : ce script publie la
// réponse dans `window.maverickMoi` (undefined tant qu'elle n'est pas arrivée, null si la demande a échoué) puis émet `maverick:moi` sur `document`
// (`detail` : la réponse, ou null) ; ici, on lit la propriété si l'événement a déjà eu lieu, sinon on l'attend, et on ne fait jamais la requête soi-même.
// R320 : sous chaque prétiré, pour une session Joueur, MJ ou Créateur, « Copier le prétiré » (POST /api/personnages/<id>/copie/ : une fiche de joueur privée au compte,
// puis /fiche/?id=<copie>) ; c'est un réglage de la ligne, sous elle comme les menus, pas un bouton de création de la page.
// R322 : en bas de « Mes personnages », un « + » (lien vers /fiche/?nouvelle=joueur : le générateur vierge, la fiche n'existe qu'au premier « Enregistrer ») pour une session
// Joueur, MJ ou Créateur, par la règle de « Copier le prétiré » (`peutCreerUneFiche`) ; caché tant que le niveau n'est pas connu, et jamais montré dans la version portable.
// La liste s'affiche sans l'attendre, la copie et « Mes personnages » viennent avec elle. La copie est
// sous la ligne, pas dedans : toute la ligne est un lien, et un bouton ne se met pas dans un lien. Le service reste juge de chaque droit.
// Script de page (navigateur) : il n'importe qu'un module pur que seule cette page utilise (la version portable refuse un module partagé ; il n'importe pas
// lib/compte.mjs, que seul scripts/compte.mjs importe).
import {
  COLONNES, FILTRES_PAR_DEFAUT, adresseDeLaCopie, adresseDesFiltres, adresseDuPortrait, choixDeFiltres, classesDeBordure, colonneMontree, filtrer, filtresDepuisAdresse,
  adresseDeLaNouvelleFiche, mesSeulement, messageDEchec, niveauDeLaSession, peutCopier, peutCreerUneFiche, sectionsDeLaListe, tracesDeLOeil, trier, visibiliteDe,
} from '../lib/personnages-liste.mjs';

const racine = document.getElementById('personnages');
const formulaire = document.getElementById('filtres');
const sections = {
  mes: { bloc: document.getElementById('mes-personnages'), liste: document.getElementById('lignes-mes') },
  pretires: { bloc: document.getElementById('pretires'), liste: document.getElementById('lignes-pretires') },
  autres: { bloc: document.getElementById('fiches-des-joueurs'), liste: document.getElementById('lignes-autres') },
};
const compte = document.getElementById('compte');
const couleurs = JSON.parse(racine.dataset.couleurs || '{}');
let personnages = [];
let niveau = null; // le niveau de la session (réponse de GET /api/moi/ publiée par scripts/compte.mjs) : null sans session lisible
const copiesEnCours = new Set(); // les prétirés dont la copie est demandée : leur bouton reste grisé, même si la liste est redessinée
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
    img.src = adresse;
    img.setAttribute('style', p.portrait.style);
    img.addEventListener('error', () => {
      img.removeAttribute('style');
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
  const gestion = reglages(p);
  if (gestion) li.append(gestion);
  return li;
}

const message = (id, texte) => {
  const e = document.getElementById(id);
  e.textContent = texte ?? '';
  e.hidden = !texte;
};
const dire = (erreur, ok) => { message('reglage-erreur', erreur); message('reglage-ok', ok); };

/** Une écriture du service (PUT par défaut, JSON) : `{ ok, statut, corps }`, jamais d'exception (`statut` null si le service ne répond pas). */
async function ecrire(chemin, corps, methode = 'PUT') {
  try {
    const reponse = await fetch(`${racine.dataset.api}${chemin}`, {
      method: methode, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(corps),
    });
    return { ok: reponse.ok, statut: reponse.status, corps: await reponse.json().catch(() => null) };
  } catch {
    return { ok: false, statut: null, corps: null };
  }
}

/** « Copier le prétiré » (R320) : la copie se crée au compte de la session, puis s'ouvre dans le générateur ; un refus le dit, le bouton se dégrise. */
function boutonCopier(p) {
  const bouton = element('button', 'perso-reglages__copier', 'Copier le prétiré');
  bouton.type = 'button';
  bouton.dataset.copier = p.id;
  bouton.setAttribute('aria-label', `Copier le prétiré : ${p.nom}`);
  bouton.disabled = copiesEnCours.has(p.id);
  bouton.addEventListener('click', async () => {
    if (copiesEnCours.has(p.id)) return;
    copiesEnCours.add(p.id);
    bouton.disabled = true;
    dire('', '');
    const r = await ecrire(`personnages/${encodeURIComponent(p.id)}/copie/`, {}, 'POST');
    const adresse = r.ok ? adresseDeLaCopie(racine.dataset.fiche, r.corps) : null;
    if (adresse) {
      location.assign(adresse);
      return;
    }
    copiesEnCours.delete(p.id);
    for (const b of racine.querySelectorAll('button[data-copier]')) if (b.dataset.copier === p.id) b.disabled = false; // la liste a pu être redessinée entre-temps
    dire(r.ok ? messageDEchec('copie', 500, { erreur: 'réponse inattendue' }) : messageDEchec('copie', r.statut, r.corps));
    if (r.statut === 404) await recharger();
  });
  return bouton;
}

/** Sous la ligne d'un prétiré : « Copier le prétiré » si la session le peut (R320) ; null sinon. Le propriétaire est dans la colonne « Joueur » (R330). */
function reglages(p) {
  const bloc = element('div', 'perso-reglages');
  if (peutCopier(niveau, p)) bloc.append(boutonCopier(p));
  return bloc.childElementCount ? bloc : null;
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
  return (await reponse.json()).personnages;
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

/** Relit la liste après un échec de copie (404 : la fiche n'existe plus ou n'est plus visible). */
async function recharger() {
  try {
    personnages = await lireLesPersonnages();
  } catch {
    dire('La liste n’a pas pu être relue : le service ne répond pas. Rechargez la page.');
    return;
  }
  remplirFormulaire();
  afficher();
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
