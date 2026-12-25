// Page /pretires/ (pages/pretires.astro) : charge les résumés auprès du service (GET /api/personnages/), garde les prétirés (nature 'pretire') et les trie dans le
// navigateur par la colonne choisie (nom, race, magies, classes ; lib/pretires-liste.mjs) ; le tri est gardé dans l'adresse de la page. Ni filtre ni colonne de niveau (demande
// du propriétaire, 2026-12-17). Chaque ligne est tout entière un lien vers la fiche, bordée de la couleur de sa magie (classes de la palette, jamais une couleur) ; le portrait vient
// de GET /api/personnages/<id>/portrait/, le logo en attendant une image.
// R320 : à droite de chaque prétiré, pour une session Joueur, MJ ou Créateur, « Copier le prétiré » (POST /api/personnages/<id>/copie/ : une fiche de joueur privée au compte, puis
// /fiche/?id=<copie>) ; à droite de la ligne, pas dedans (un bouton ne se met pas dans un lien). Le niveau de la session vient de la réponse de GET /api/moi/ que scripts/compte.mjs publie
// (`window.maverickMoi`, événement `maverick:moi`) : ce script ne fait jamais la requête, et sans niveau lisible il n'y a pas de bouton. Le service reste juge de chaque droit.
// Script de page (navigateur) : il n'importe qu'un module pur que seule cette page utilise (skill site-version-portable).
import {
  COLONNES, adresseDeLaCopie, adresseDuPortrait, adresseDuTri, classesDeBordure, messageDeCopie, niveauDeLaSession, peutCopier, pretiresDe, trier, triDepuisAdresse,
} from '../lib/pretires-liste.mjs';

const racine = document.getElementById('pretires-page');
const liste = document.getElementById('lignes-pretires');
const compte = document.getElementById('compte');
const couleurs = JSON.parse(racine.dataset.couleurs || '{}');
let pretires = [];
let niveau = null; // le niveau de la session : null sans session lisible
let charge = false;
let tri = triDepuisAdresse(location.search);
const copiesEnCours = new Set(); // les prétirés dont la copie est demandée : leur bouton reste grisé, même si la liste est redessinée

const element = (balise, classe, contenu) => {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (contenu !== undefined) e.append(contenu);
  return e;
};

/** Le portrait d'une ligne : le carré cadré de l'image (style calculé par le service), ou le logo. */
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

const message = (texte) => {
  const e = document.getElementById('reglage-erreur');
  e.textContent = texte ?? '';
  e.hidden = !texte;
};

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
    message('');
    let reponse = { ok: false, statut: null, corps: null };
    try {
      const r = await fetch(`${racine.dataset.api}personnages/${encodeURIComponent(p.id)}/copie/`, {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: '{}',
      });
      reponse = { ok: r.ok, statut: r.status, corps: await r.json().catch(() => null) };
    } catch {
      // le service ne répond pas : statut null
    }
    const adresse = reponse.ok ? adresseDeLaCopie(racine.dataset.fiche, reponse.corps) : null;
    if (adresse) {
      location.assign(adresse);
      return;
    }
    copiesEnCours.delete(p.id);
    for (const b of racine.querySelectorAll('button[data-copier]')) if (b.dataset.copier === p.id) b.disabled = false; // la liste a pu être redessinée entre-temps
    message(reponse.ok ? messageDeCopie(500, { erreur: 'réponse inattendue' }) : messageDeCopie(reponse.statut, reponse.corps));
    if (reponse.statut === 404) await charger();
  });
  return bouton;
}

function ligne(p) {
  const a = element('a', 'perso');
  a.href = `${racine.dataset.fiche}?id=${encodeURIComponent(p.id)}`;
  const bordure = classesDeBordure(p, couleurs);
  if (bordure) a.classList.add('perso--magie', ...bordure);
  for (const c of COLONNES) {
    a.append(c.cle === 'portrait' ? portrait(p) : element('span', `col col--${c.cle}`, String(c.texte(p) ?? '')));
  }
  const li = element('li', null, a);
  // « Copier le prétiré » à droite de la ligne (demande du propriétaire, 2026-12-17), hors du lien (un bouton ne se met pas dans un lien)
  if (peutCopier(niveau, p)) {
    li.append(element('div', 'perso-reglages', boutonCopier(p)));
    li.classList.add('perso-avec-copie');
  }
  return li;
}

function afficher() {
  if (!charge) return;
  const lignes = trier(pretires, tri.tri, tri.sens);
  compte.textContent = lignes.length === 0 ? 'Aucun prétiré pour l’instant.' : `${lignes.length} prétiré${lignes.length > 1 ? 's' : ''}`;
  liste.replaceChildren(...lignes.map(ligne));
  for (const bouton of racine.querySelectorAll('#tete button[data-cle]')) {
    const actif = bouton.dataset.cle === tri.tri;
    const titre = COLONNES.find((c) => c.cle === bouton.dataset.cle).titre;
    bouton.toggleAttribute('data-actif', actif);
    bouton.setAttribute('aria-label', actif
      ? `${titre} : trié par ordre ${tri.sens === 'desc' ? 'décroissant' : 'croissant'} (cliquer pour inverser)`
      : `Trier par ${titre.toLowerCase()}`);
    bouton.querySelector('.fleche').textContent = actif ? (tri.sens === 'desc' ? '▼' : '▲') : '↕';
  }
  history.replaceState(null, '', `${location.pathname}${adresseDuTri(tri)}${location.hash}`);
}

for (const bouton of racine.querySelectorAll('#tete button[data-cle]')) {
  bouton.addEventListener('click', () => {
    tri = { tri: bouton.dataset.cle, sens: tri.tri === bouton.dataset.cle && tri.sens === 'asc' ? 'desc' : 'asc' };
    afficher();
  });
}

/** Le niveau de la session d'après `window.maverickMoi` (lue si elle est déjà là, attendue sinon) ; aucune requête ici. */
async function lireLeNiveau() {
  const dejaLa = window.maverickMoi;
  if (dejaLa !== undefined) return niveauDeLaSession(dejaLa);
  return new Promise((resolve) => {
    document.addEventListener('maverick:moi', (e) => resolve(niveauDeLaSession(e.detail ?? null)), { once: true });
  });
}

async function charger() {
  try {
    const reponse = await fetch(`${racine.dataset.api}personnages/`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
    pretires = pretiresDe((await reponse.json()).personnages);
    charge = true;
  } catch {
    const b = document.getElementById('indisponible');
    b.textContent = 'Le service des personnages n’est pas joignable : la liste ne peut pas être chargée pour le moment.';
    b.hidden = false;
    compte.textContent = '';
    return;
  }
  afficher(); // la liste d'abord : le niveau (réponse de compte.mjs) peut arriver après, ou jamais si le compte n'est pas posé
  niveau = await lireLeNiveau();
  afficher();
}

charger();
