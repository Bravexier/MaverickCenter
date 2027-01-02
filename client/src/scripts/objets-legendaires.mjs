// La page des objets légendaires (R523) : recherche et filtres de la liste (gardés dans l'adresse, ?q= et ?filtre=, rien en mémoire du navigateur), arme
// d'origine, lore replié, boutons réservés au Créateur et parties à ajouter au lore en mode modification. N'importe que le filtre de la liste, sans
// import : deux scripts de page n'importent jamais le même module.
import { FILTRES_DES_OBJETS, objetGarde } from '../lib/objets-legendaires-filtre.mjs';

const liste = document.querySelector('[data-obj-liste]');
const champ = liste?.querySelector('[data-obj-q]');
// relues à chaque passage : le mode modification ajoute ou retire des objets dans la liste (scripts/edition/objets.mjs)
const lignes = () => (liste ? [...liste.querySelectorAll('[data-obj]')].map((li) => ({
  li, objet: { cherche: li.dataset.cherche, sans_lore: 'sansLore' in li.dataset, sans_mode_super: 'sansSuper' in li.dataset },
})) : []);
const parametres = new URLSearchParams(location.search);
const etat = { q: parametres.get('q') ?? '', filtre: FILTRES_DES_OBJETS.includes(parametres.get('filtre')) ? parametres.get('filtre') : '' };
let createur = false;

/** L'adresse d'un lien de la rubrique, avec la recherche et le filtre en cours. */
function adresseAvec(href) {
  const u = new URL(href, location.href);
  for (const cle of ['q', 'filtre']) {
    if (etat[cle]) u.searchParams.set(cle, etat[cle]);
    else u.searchParams.delete(cle);
  }
  return `${u.pathname}${u.search}${u.hash}`;
}

function appliquer() {
  if (!liste) return;
  const filtre = createur ? etat.filtre : '';
  const presentes = lignes();
  for (const { li, objet } of presentes) li.hidden = !objetGarde(objet, { q: etat.q, filtre });
  for (const groupe of liste.querySelectorAll('[data-obj-groupe]')) {
    const montres = groupe.querySelectorAll('[data-obj]:not([hidden])').length;
    groupe.hidden = !montres;
    groupe.querySelector('[data-obj-compte]').textContent = montres;
  }
  liste.querySelector('[data-obj-rien]').hidden = presentes.some(({ li }) => !li.hidden);
  for (const b of liste.querySelectorAll('[data-obj-filtre]')) b.setAttribute('aria-pressed', String(b.dataset.objFiltre === filtre));
  for (const a of document.querySelectorAll('a[data-obj-lien]')) a.setAttribute('href', adresseAvec(a.getAttribute('href')));
}

function choisir(valeurs) {
  Object.assign(etat, valeurs);
  history.replaceState(history.state, '', adresseAvec(location.href));
  appliquer();
}

if (champ) {
  champ.value = etat.q;
  champ.addEventListener('input', () => choisir({ q: champ.value }));
}
for (const b of liste?.querySelectorAll('[data-obj-filtre]') ?? []) {
  b.addEventListener('click', () => choisir({ filtre: etat.filtre === b.dataset.objFiltre ? '' : b.dataset.objFiltre }));
}

// --- arme d'origine : le choix ne s'enregistre pas ---------------------------------------------------------------------------------------------------
const arme = document.querySelector('[data-obj-arme]');
arme?.addEventListener('change', () => {
  const o = arme.selectedOptions[0];
  for (const [attribut, valeur] of [['obj-de', o.dataset.de], ['obj-types', o.dataset.types], ['obj-portee', o.dataset.portee]]) {
    document.querySelector(`[data-${attribut}]`).textContent = valeur || '—';
  }
  // un tag par famille, rendu au build : seul celui de l'arme choisie se voit
  for (const tag of document.querySelectorAll('[data-obj-famille] [data-famille]')) tag.hidden = tag.dataset.famille !== o.dataset.famille;
});

// --- lore replié s'il est long -----------------------------------------------------------------------------------------------------------------------
const lore = document.querySelector('[data-obj-texte]');
const deplier = document.querySelector('[data-obj-deplier]');
if (lore && deplier && lore.scrollHeight > 420) {
  const bouton = deplier.querySelector('button');
  lore.classList.add('obj-lore__texte--replie');
  deplier.hidden = false;
  bouton.addEventListener('click', () => {
    const replie = lore.classList.toggle('obj-lore__texte--replie');
    bouton.textContent = replie ? 'Lire tout le lore' : 'Réduire le lore';
    bouton.setAttribute('aria-expanded', String(!replie));
    if (replie) document.querySelector('.obj-lore__titre')?.scrollIntoView({ block: 'nearest' });
  });
}

// --- boutons du Créateur -----------------------------------------------------------------------------------------------------------------------------
// « Écrire le lore » passe la page en mode modification par le crayon de l'éditeur (site de dev seulement) puis pose le curseur dans le texte.
const texteDuLore = () => document.querySelector('.obj-lore [data-ed-morceau]');

function montrerLesBoutons() {
  for (const e of document.querySelectorAll('[data-obj-createur]')) e.hidden = !createur;
  const crayon = document.querySelector('.ed-crayon');
  for (const e of document.querySelectorAll('[data-obj-editeur]')) e.hidden = !(createur && crayon);
  appliquer();
}

function suivreLeNiveau(niveau) {
  createur = niveau === 'createur';
  montrerLesBoutons();
}
document.addEventListener('maverick:niveau', (e) => suivreLeNiveau(e.detail));
suivreLeNiveau(window.maverickNiveau);
// le crayon de l'éditeur arrive après la réponse du service
const attente = new MutationObserver(() => {
  if (!document.querySelector('.ed-crayon')) return;
  attente.disconnect();
  montrerLesBoutons();
});
if (document.querySelector('[data-edition]')) attente.observe(document.body, { childList: true });

function curseurALaFin(el) {
  el.focus();
  const portee = document.createRange();
  portee.selectNodeContents(el);
  portee.collapse(false);
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(portee);
}

/** Les parties que le texte a déjà ne sont pas proposées. */
function proposerLesParties() {
  const texte = texteDuLore();
  const titres = new Set([...(texte?.querySelectorAll('h2') ?? [])].map((h) => h.textContent.trim().toLowerCase()));
  for (const b of document.querySelectorAll('[data-obj-partie]')) b.hidden = titres.has(b.dataset.objPartie.toLowerCase());
}

const modifiable = (el) => el?.getAttribute('contenteditable') === 'true';

for (const bouton of document.querySelectorAll('[data-obj-ecrire]')) {
  bouton.addEventListener('click', () => {
    const texte = texteDuLore();
    if (!texte) return;
    const poser = () => { curseurALaFin(texte); texte.scrollIntoView({ block: 'center' }); };
    if (modifiable(texte)) return poser();
    const guet = new MutationObserver(() => {
      if (!modifiable(texte)) return;
      guet.disconnect();
      poser();
    });
    guet.observe(texte, { attributes: true, attributeFilter: ['contenteditable'] });
    document.querySelector('.ed-crayon')?.click();
  });
}

const zone = texteDuLore();
if (zone) {
  new MutationObserver(proposerLesParties).observe(zone, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['contenteditable'] });
}
for (const bouton of document.querySelectorAll('[data-obj-partie]')) {
  bouton.addEventListener('click', () => {
    const texte = texteDuLore();
    if (!modifiable(texte)) return;
    if (texte.textContent.trim() === '') texte.textContent = '';
    const titre = document.createElement('h2');
    titre.textContent = bouton.dataset.objPartie;
    const paragraphe = document.createElement('p');
    paragraphe.append(document.createElement('br'));
    texte.append(titre, paragraphe);
    curseurALaFin(paragraphe);
    texte.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
proposerLesParties();
