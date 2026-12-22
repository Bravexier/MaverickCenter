// Script de /bestiaire/ (components/bestiaire/Bestiaire.astro) et de la page d'un monstre (PageMonstre.astro ; les deux par ScriptDuBestiaire.astro) :
// pour chaque section `[data-bestiaire-tableau]`, la recherche, les filtres à cases (plusieurs valeurs : l'une OU l'autre ; plusieurs filtres : tous), le
// tri par en-tête et la carte de la case choisie, à côté du tableau. Sur un écran où le tableau et la carte ne tiennent pas côte à côte (demande du
// propriétaire : « Choisir une ligne fait apparaître le bloc sur toute la page. Impossible de revenir en arrière. Prévoir une page spécifique pour chaque
// monstre ») : un monstre ouvre sa page (pages/bestiaire/monstres/…), et la ligne reste dans l'adresse du tableau pour le retour arrière ; une créature
// invoquée (ou un monstre sans page : créé depuis la construction, ou ouvert en mode modification) passe par-dessus la page, avec son entrée dans
// l'historique : le retour arrière la referme. Une section a un tableau (les monstres) ou plusieurs, dépliables (`details[data-repli]` : les créatures invoquées, un
// tableau par invocation) ; une ligne (`tr[data-ligne]`) est ce que filtrent la recherche et les filtres, une case est ce qui ouvre une carte : la ligne
// elle-même (un monstre : `data-carte` sur le `tr`) ou chacune de ses cases `[data-case]` (une combinaison de magies : ses deux créatures). L'état de
// chaque section tient dans l'adresse, sous son préfixe (lib/bestiaire-filtres.mjs) ; le lien d'une case (#monstre-…, #invoquee-…) ou de sa carte
// (#carte-…) ouvre la carte, et le tableau replié qui la contient. La recherche porte aussi sur le texte des cartes de la ligne.
// Les cartes ne sont pas dans la page (lib/bestiaire-fragments.mjs ; demande du propriétaire : « ne charger que la liste et changer la carte du monstre
// qu'à l'affichage de sa carte et à la sélection ») : chacune n'est qu'une coquille (`data-fragment`, l'adresse de son contenu), remplie à sa première
// ouverture puis gardée ; leur texte, pour la recherche, est un autre fichier (`data-recherche` de la section), demandé à la première recherche. La version
// portable garde les cartes entières dans la page (aucun `data-fragment`).
// Mode modification du site de dev (src/scripts/edition/bestiaire.mjs) : l'évènement « bestiaire:rafraichir » relit les lignes (monstre créé, supprimé,
// modifié) ; « bestiaire:echelle-reecrite » dit qu'une carte a été réécrite (son curseur d'échelle aussi) ; « bestiaire:fiche-reecrite », qu'une fiche
// ouverte a été refaite (la carte à remontrer) ; « bestiaire:carte-ouverte » dit quelle carte
// vient de s'ouvrir (ses champs deviennent des saisies) ; « bestiaire:carte-chargee », qu'un contenu vient d'arriver dans sa coquille, avant qu'il soit
// montré : le mode modification y remet les lignes changées depuis la construction, et la page attend ce qu'il lui donne (`detail.attendre(promesse)`).
// Rien d'autre n'est partagé.
// Il n'importe qu'un module pur que seule cette page utilise (la version portable refuse un module partagé entre deux scripts).
import {
  adresseAvecEtat,
  basculer,
  casesTrouvees,
  defilementDAbord,
  effectifs,
  echelleParDefaut,
  etatDepuisAdresse,
  filtrerEtTrier,
  hauteurVisible,
  normaliser,
  triSuivant,
  varianteParDefaut,
  variantesDeCategorie,
} from '../lib/bestiaire-filtres.mjs';

document.documentElement.classList.add('js');
const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const large = () => !matchMedia('(max-width: 70rem)').matches;
const tableaux = [];

// La page d'un monstre (pages/bestiaire/monstres/…) : le lien de sa ligne, quand il ne mène pas à sa carte dans la page (un monstre créé depuis la
// construction, rendu par le service, n'a pas de page). Sur un petit écran, hors mode modification (les saisies sont dans la carte de la page), une
// ligne y mène.
// Une fiche d'espèce : la page de la carte de la catégorie cochée seule dans le filtre (`data-pages` de la ligne, lib/bestiaire-filtres.mjs#varianteParDefaut).
const pageDe = (c, cochees = []) => {
  const a = c.el.querySelector('.bligne__ouvrir');
  if (!a || (a.getAttribute('href') ?? '#').startsWith('#')) return null;
  const pages = JSON.parse(c.el.dataset.pages ?? '{}');
  const cats = Object.keys(pages);
  const k = varianteParDefaut(cats, cochees);
  return k === null ? a.href : new URL(pages[cats[k]], location.href).href;
};
const versLaPage = (c, cochees = []) => (!large() && !document.body.classList.contains('ed-mode') ? pageDe(c, cochees) : null);
// la marque que le tableau laisse en ouvrant la page d'un monstre (sessionStorage) : { page, tableau (son adresse : filtres, ligne), direct }
const RETOUR = 'bestiaire:retour';

// L'échelle de puissance d'une carte qui en écrit plusieurs (lib/monstre-rendu.mjs#htmlDeLEchelle : un curseur sur les échelles écrites) : la carte ne
// montre que les valeurs de l'échelle choisie (`data-ep` sur la carte ; styles/bestiaire/bestiaire.css : un élément `data-eps` qui ne la contient pas est
// caché).
// Une fiche d'espèce (lib/bestiaire-rendu.mjs#htmlDeFiche) a un curseur par carte : celui de la carte montrée (sous-fiche visible, `data-variante`).
const sousFicheVisible = (carte) => carte.querySelector(':scope > .bfiche__sous:not([hidden])');
const curseurDe = (carte) => {
  const sous = sousFicheVisible(carte);
  const k = sous?.dataset.variante;
  const zone = sous ? (k ? sous.querySelector(`:scope > .bcarte__echelle[data-variantes~="${k}"]`) : null) : carte;
  return zone?.querySelector('input[type=range][data-echelles]') ?? null;
};
function poserLEchelle(carte, ep) {
  const curseur = curseurDe(carte);
  if (!curseur) return;
  const echelles = JSON.parse(curseur.dataset.echelles);
  const rang = Math.max(0, echelles.indexOf(ep));
  curseur.value = String(rang);
  carte.dataset.ep = String(echelles[rang]);
  const bloc = curseur.closest('.bechelle') ?? carte;
  const repere = bloc.querySelector(`.bechelle__repere[data-eps~="${echelles[rang]}"]`);
  curseur.setAttribute('aria-valuetext', repere?.dataset.libelle ?? `EP ${echelles[rang]}`);
  const sortie = bloc.querySelector('.bechelle__choix');
  if (sortie) sortie.textContent = `EP ${echelles[rang]}`;
}
// La carte montrée par une fiche d'espèce (demande du propriétaire, 2026-12-19 : « 3 boutons pour changer la fiche d'une catégorie à l'autre », une liste quand
// une catégorie a plusieurs cartes, une liste des Ottar) : `data-variante` sur la sous-fiche (n, de 1 au nombre de cartes) et la catégorie de cette carte
// (`data-categorie-choisie`, le butin) ; styles/bestiaire/bestiaire.css cache ce qui n'est pas de cette carte. L'échelle choisie reste si la carte l'écrit.
function choisirVariante(sous, n) {
  const cats = JSON.parse(sous.dataset.categories ?? '[]');
  if (!cats.length) return;
  const k = Math.min(Math.max(1, Number(n) || 1), cats.length);
  const cat = cats[k - 1];
  sous.dataset.variante = String(k);
  sous.dataset.categorieChoisie = cat;
  for (const b of sous.querySelectorAll('button.bfiche__cat')) b.setAttribute('aria-pressed', String(b.dataset.categorie === cat));
  for (const liste of sous.querySelectorAll('select[data-choix-variante]')) {
    liste.hidden = liste.dataset.categorie !== cat;
    if (!liste.hidden) liste.value = String(k);
  }
  recalerLEchelle(sous.closest('.bcarte'));
  document.dispatchEvent(new CustomEvent('bestiaire:variante-choisie', { detail: { carte: sous.closest('.bcarte'), sousFiche: sous } }));
}
// l'espèce montrée d'un groupe (les Ottar : la liste en tête de la fiche)
function choisirSousFiche(carte, id) {
  let montree = null;
  for (const sous of carte.querySelectorAll(':scope > .bfiche__sous')) {
    sous.hidden = sous.dataset.sousFiche !== id;
    if (!sous.hidden) montree = sous;
  }
  const liste = carte.querySelector('select[data-choix-sous-fiche]');
  if (liste) liste.value = id;
  if (montree) choisirVariante(montree, montree.dataset.variante);
  else recalerLEchelle(carte);
}
function recalerLEchelle(carte) {
  if (!carte) return;
  const curseur = curseurDe(carte);
  if (!curseur) return delete carte.dataset.ep;
  const echelles = JSON.parse(curseur.dataset.echelles);
  const actuelle = Number(carte.dataset.ep);
  poserLEchelle(carte, echelles.includes(actuelle) ? actuelle : echelles[0]);
}
/**
 * À l'ouverture d'une fiche : la carte d'une ancre (#monstre-…, l'adresse d'une carte d'avant les fiches), sinon la première espèce et la carte de la
 * catégorie cochée seule dans le filtre (lib/bestiaire-filtres.mjs#varianteParDefaut).
 */
function preparerLaFiche(carte, cochees = [], ancre = null) {
  if (!carte?.classList.contains('bfiche')) return;
  const sous = [...carte.querySelectorAll(':scope > .bfiche__sous')];
  const avecAncre = ancre ? sous.find((x) => JSON.parse(x.dataset.ancres ?? '[]').includes(ancre)) : null;
  const choisie = avecAncre ?? sous[0];
  if (!choisie) return;
  const cats = JSON.parse(choisie.dataset.categories ?? '[]');
  const rang = avecAncre ? JSON.parse(avecAncre.dataset.ancres).indexOf(ancre) : -1;
  const k = rang >= 0 && rang < cats.length ? rang : varianteParDefaut(cats, cochees);
  if (k !== null) choisie.dataset.variante = String(k + 1);
  choisirSousFiche(carte, choisie.dataset.sousFiche);
}
document.addEventListener('click', (e) => {
  const bouton = e.target.closest?.('button.bfiche__cat');
  if (!bouton || bouton.disabled) return;
  const sous = bouton.closest('.bfiche__sous');
  const [k] = variantesDeCategorie(JSON.parse(sous.dataset.categories ?? '[]'), bouton.dataset.categorie);
  if (k !== undefined) choisirVariante(sous, k + 1);
});
document.addEventListener('change', (e) => {
  const liste = e.target.closest?.('select');
  if (!liste) return;
  if (liste.matches('[data-choix-variante]')) choisirVariante(liste.closest('.bfiche__sous'), liste.value);
  else if (liste.matches('[data-choix-sous-fiche]')) choisirSousFiche(liste.closest('.bcarte'), liste.value);
  // la page d'un monstre : la liste mène à la page d'une autre carte (ou d'un autre Ottar)
  else if (liste.matches('[data-choix-page]') && liste.value) location.assign(liste.value);
});

// Le niveau de puissance magique d'une créature invoquée qui change avec lui (décision R130, components/bestiaire/CarteInvoquee.astro : un curseur du NPM 1
// au NPM 5) : la carte ne montre que les valeurs du NPM choisi (`data-npm` sur la carte ; styles/bestiaire/carte.css). Gardé d'une ouverture à l'autre.
function poserLeNpm(carte, npm) {
  const curseur = carte?.querySelector('input[type=range][data-npm-curseur]');
  if (!curseur) return;
  curseur.value = String(npm);
  carte.dataset.npm = curseur.value;
  curseur.setAttribute('aria-valuetext', `NPM ${curseur.value}`);
  const sortie = carte.querySelector('.bcarte__npm .bechelle__choix');
  if (sortie) sortie.textContent = `NPM ${curseur.value}`;
}
const suivreLeCurseur = (zone) => {
  for (const curseur of zone?.querySelectorAll('input[type=range][data-npm-curseur]') ?? []) poserLeNpm(curseur.closest('.bcarte'), curseur.value);
  zone?.addEventListener('input', (e) => {
    const npm = e.target.closest?.('input[type=range][data-npm-curseur]');
    if (npm) return poserLeNpm(npm.closest('.bcarte'), npm.value);
    const curseur = e.target.closest?.('input[type=range][data-echelles]');
    if (!curseur) return;
    poserLEchelle(curseur.closest('.bcarte'), JSON.parse(curseur.dataset.echelles)[Number(curseur.value)]);
  });
};

// --- Cartes chargées à la demande -------------------------------------------------------------------------------------------------------------
const aCharger = (carte) => Boolean(carte?.dataset.fragment);
const chargements = new Map(); // coquille -> promesse du contenu en cours d'arrivée
/** Une coquille en attente, ou en échec (`echec`) : un message, « Réessayer » et « Fermer ». Ce qui est déjà posé reste caché (`data-attente`). */
function montrerLAttente(carte, echec = false) {
  carte.dataset.attente = '';
  carte.querySelector(':scope > .bcarte__attente')?.remove();
  const p = document.createElement('p');
  p.className = 'bcarte__attente';
  p.setAttribute('role', 'status');
  p.append(echec ? 'Cette carte n’a pas pu être chargée.' : 'Chargement de la carte…');
  if (echec) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'breessayer';
    b.dataset.reessayer = '';
    b.textContent = 'Réessayer';
    p.append(b);
  }
  const fermeture = document.createElement('a');
  fermeture.className = 'bcarte__fermer';
  fermeture.href = `#${carte.dataset.carte}`;
  fermeture.textContent = 'Fermer';
  p.append(fermeture);
  carte.append(p);
}
/** Le contenu d'un fichier de carte posé dans sa coquille (même élément, mêmes attributs que la carte entière), ses bulles de mots-clés dans la page. */
function installer(carte, html) {
  const modele = document.createElement('template');
  modele.innerHTML = html;
  const [article, ...bulles] = modele.content.children;
  if (!article?.classList.contains('bcarte')) throw new Error('Fichier de carte illisible.');
  for (const bulle of bulles) if (bulle.id && !document.getElementById(bulle.id)) document.body.append(bulle);
  carte.removeAttribute('aria-label');
  for (const { name, value } of article.attributes) if (name !== 'class') carte.setAttribute(name, value);
  const ouverte = carte.classList.contains('est-ouverte');
  carte.className = article.className;
  carte.classList.toggle('est-ouverte', ouverte);
  const attente = carte.querySelector(':scope > .bcarte__attente');
  carte.replaceChildren(...article.childNodes, ...(attente ? [attente] : []));
}
/** Remplit une coquille (une seule demande à la fois) ; rejette si le fichier ou la préparation du mode modification échoue : la coquille le reste. */
function charger(carte) {
  if (!aCharger(carte)) return Promise.resolve();
  let p = chargements.get(carte);
  if (p) return p;
  p = (async () => {
    const reponse = await fetch(carte.dataset.fragment, { cache: 'no-cache' });
    if (!reponse.ok) throw new Error(`La carte a répondu ${reponse.status}.`);
    installer(carte, (await reponse.json()).html);
    const attentes = [];
    document.dispatchEvent(new CustomEvent('bestiaire:carte-chargee', { detail: { carte, attendre: (promesse) => attentes.push(promesse) } }));
    await Promise.all(attentes);
    carte.querySelector(':scope > .bcarte__attente')?.remove();
    for (const cle of ['fragment', 'attente', 'edCategories']) delete carte.dataset[cle];
    for (const curseur of carte.querySelectorAll('input[type=range][data-npm-curseur]')) poserLeNpm(carte, curseur.value);
  })().finally(() => chargements.delete(carte));
  chargements.set(carte, p);
  return p;
}
// le texte des cartes pas encore chargées, pour la recherche : { identifiant de carte: texte }, demandé une fois pour les deux sections
let index = null;
let indexEnCours = null;
function chargerIndex(adresse) {
  indexEnCours ??= fetch(adresse, { cache: 'no-cache' })
    .then((reponse) => {
      if (!reponse.ok) throw new Error(`La recherche a répondu ${reponse.status}.`);
      return reponse.json();
    })
    .then((textes) => {
      index = textes;
    })
    .finally(() => {
      indexEnCours = null;
    });
  return indexEnCours;
}

// La carte tient dans la partie visible de sa vue (le tableau et la carte côte à côte) : ni son haut ni son bas coupés, quelle que soit la position de la
// page (demande du propriétaire : la tuile « reste toujours affichée à l'écran » et n'a plus « soit le bas, soit le haut » ; styles/bestiaire/bestiaire.css,
// --bcartes-max). Recalculé au défilement, au redimensionnement et quand un tableau se déplie.
function ajusterLesCartes() {
  for (const z of document.querySelectorAll('.bvue > [data-cartes]')) {
    const v = z.parentElement.getBoundingClientRect();
    if (v.height) z.style.setProperty('--bcartes-max', `${hauteurVisible(v.top, v.bottom, innerHeight)}px`);
  }
}
let image = 0;
const ajusterBientot = () => {
  image ||= requestAnimationFrame(() => {
    image = 0;
    ajusterLesCartes();
  });
};
addEventListener('scroll', ajusterBientot, { passive: true });
addEventListener('resize', ajusterBientot);
document.addEventListener('toggle', ajusterBientot, true);
// un onglet rouvert (components/Onglets.astro), des lignes filtrées ou dépliées : la vue change de taille sans défilement ni redimensionnement
if (typeof ResizeObserver === 'function') {
  const observateur = new ResizeObserver(ajusterBientot);
  for (const v of document.querySelectorAll('.bvue')) observateur.observe(v);
}

function brancher(section) {
  const config = {
    prefixe: section.dataset.prefixe ?? '',
    facettes: JSON.parse(section.dataset.facettes ?? '[]'),
    tris: JSON.parse(section.dataset.tris ?? '[]'),
  };
  const formulaire = section.querySelector('[data-filtres]');
  const compte = section.querySelector('[data-compte]');
  const puces = section.querySelector('[data-puces]');
  const effacer = section.querySelector('[data-effacer]');
  const aucune = section.querySelector('[data-aucune]');
  const recherche = formulaire.elements.namedItem('q');
  const vue = section.querySelector('.bvue');
  const entetes = [...section.querySelectorAll('table.btable thead th[data-tri]')];
  const replis = [...section.querySelectorAll('details[data-repli]')];
  const zone = section.querySelector('[data-cartes]');
  // le titre d'un tableau dépliable dit son effectif (« 15 combinaisons · 30 créatures ») ; filtré, combien en restent
  for (const n of section.querySelectorAll('[data-repli-compte]')) n.dataset.texte = n.textContent.replace(/\s+/g, ' ').trim();
  // le texte d'une carte que cherche la recherche (d'une case et de sa ligne) : sans ce qui nomme d'autres créatures (« Même combinaison », `data-hors-recherche`),
  // sinon chercher une créature trouverait aussi sa voisine, ni les panneaux du mode modification (libellés des curseurs des capacités) ; un champ que le
  // mode modification a ouvert dans la carte compte pour ce qui y est écrit (sa valeur, que textContent ne donne pas)
  const SAISIES = 'textarea, select, input:not([type]), input[type="text"], input[type="search"]';
  const texteDeCarte = (carte) => {
    if (!carte) return '';
    const saisies = [...carte.querySelectorAll(SAISIES)];
    if (!saisies.length && !carte.querySelector('[data-hors-recherche]')) return carte.textContent;
    const copie = carte.cloneNode(true);
    [...copie.querySelectorAll(SAISIES)].forEach((c, i) => {
      const o = saisies[i];
      c.replaceWith(` ${o.tagName === 'SELECT' ? o.selectedOptions?.[0]?.textContent ?? o.value : o.value} `);
    });
    for (const n of copie.querySelectorAll('[data-hors-recherche]')) n.remove();
    return copie.textContent;
  };
  // une carte chargée donne son texte courant ; une coquille, celui du fichier de la recherche (s'il est arrivé)
  const texteDe = (carte) => (aCharger(carte) ? (index?.[carte.id] ?? '') : texteDeCarte(carte));
  const adresseDeLaRecherche = section.dataset.recherche ?? null;
  let sansTexte = false; // le fichier de la recherche n'est pas arrivé : elle ne porte que sur le tableau
  let attenteDuTexte = null;
  // dans l'ordre du doc (`data-ordre`) : celui du tableau sans tri, même relu après un tri ou l'ajout d'une ligne ; chaque case avec sa carte
  const lireLignes = () =>
    [...section.querySelectorAll('table.btable tbody tr[data-ligne]')]
      .map((tr) => {
        const ligne = { tr, ordre: Number(tr.dataset.ordre), facettes: JSON.parse(tr.dataset.facettes), tri: JSON.parse(tr.dataset.tri) };
        ligne.cases = (tr.dataset.carte ? [tr] : [...tr.querySelectorAll('[data-case][data-carte]')]).map((el) => {
          const carte = document.getElementById(el.dataset.carte);
          return { el, id: el.id, carte, ligne, texteNormalise: normaliser(`${el.textContent} ${texteDe(carte)}`) };
        });
        ligne.texteNormalise = normaliser(`${tr.textContent} ${ligne.cases.map((c) => texteDe(c.carte)).join(' ')}`);
        return ligne;
      })
      .sort((a, b) => a.ordre - b.ordre);
  let lignes = lireLignes();
  const libelles = new Map(); // `${cle}\u0000${valeur}` -> libellé
  const facettes = [...formulaire.querySelectorAll('[data-facette]')].map((details) => {
    const cle = details.dataset.facette;
    const options = [...details.querySelectorAll('input[type=checkbox]')].map((input) => {
      const li = input.closest('li');
      const libelle = li.querySelector('.bfacette__libelle').textContent;
      libelles.set(`${cle}\u0000${input.value}`, libelle);
      return { input, li, nombre: li.querySelector('[data-nombre]'), libelle: normaliser(libelle) };
    });
    return { cle, details, nom: details.querySelector('.bfacette__nom').textContent, compte: details.querySelector('[data-facette-compte]'), options, chercher: details.querySelector('[data-facette-chercher]') };
  });
  const valeurs = Object.fromEntries(facettes.map((f) => [f.cle, f.options.map((o) => o.input.value)]));
  let etat = etatDepuisAdresse(location.search, { ...config, valeurs });

  // en-têtes cliquables : croissant, décroissant, puis l'ordre du doc
  for (const th of entetes) {
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'btri';
    bouton.textContent = th.textContent.trim();
    // le `title` de l'en-tête est déjà dans `data-infobulle` (components/Infobulles.astro)
    const aide = th.getAttribute('data-infobulle') ?? th.getAttribute('title');
    bouton.title = aide ? `Trier — ${aide}` : `Trier par ${th.textContent.trim()}`;
    th.replaceChildren(bouton);
    bouton.addEventListener('click', () => {
      etat = triSuivant(etat, th.dataset.tri);
      appliquer(true);
    });
  }
  formulaire.hidden = false;

  const singulier = section.dataset.singulier ?? 'ligne';
  const pluriel = section.dataset.pluriel ?? 'lignes';
  const nombreDe = (n) => `${n} ${n > 1 ? pluriel : singulier}`;
  // le compte porte sur les cases (une créature, un monstre), pas sur les lignes (une combinaison de magies en a deux) : celles que la recherche désigne
  let trouvees = new Map(); // ligne -> ses cases trouvées
  const casesDe = (ls) => ls.reduce((n, l) => n + (trouvees.get(l) ?? l.cases).length, 0);

  /** Demande le texte des cartes (à la première recherche) puis refait la recherche ; null s'il n'y a rien à attendre. */
  function chercherLeTexte() {
    if (!etat.q || index || !adresseDeLaRecherche || sansTexte) return null;
    attenteDuTexte ??= chargerIndex(adresseDeLaRecherche)
      .then(
        () => {
          lignes = lireLignes();
        },
        () => {
          sansTexte = true;
        },
      )
      .then(() => {
        attenteDuTexte = null;
        appliquer(false);
      });
    return attenteDuTexte;
  }

  function appliquer(ecrireAdresse) {
    // tant que le texte des cartes arrive, le tableau ne montre pas un résultat partiel : la recherche s'applique à son arrivée
    const attend = chercherLeTexte() !== null;
    const vu = attend ? { ...etat, q: '' } : etat;
    const visibles = filtrerEtTrier(lignes, vu);
    const gardees = new Set(visibles);
    trouvees = new Map(visibles.map((l) => [l, casesTrouvees(l, vu)]));
    for (const l of lignes) {
      l.tr.hidden = !gardees.has(l);
      // dans une ligne gardée, la case que la recherche ne trouve pas est estompée
      for (const c of l.cases) if (c.el !== l.tr) c.el.classList.toggle('est-hors', gardees.has(l) && !trouvees.get(l).includes(c));
    }
    // chaque ligne reste dans son tableau
    for (const l of [...visibles, ...lignes.filter((x) => !gardees.has(x))]) l.tr.parentElement.append(l.tr);
    for (const th of entetes) th.setAttribute('aria-sort', etat.tri === th.dataset.tri ? (etat.sens === 'desc' ? 'descending' : 'ascending') : 'none');
    ajusterBientot();
    // filtres : cases, effectifs (parmi les lignes qui passent les AUTRES filtres), nombre de valeurs cochées
    for (const f of facettes) {
      const choisies = new Set(etat.facettes[f.cle] ?? []);
      const n = effectifs(lignes, vu, f.cle);
      for (const o of f.options) {
        o.input.checked = choisies.has(o.input.value);
        const k = n.get(o.input.value) ?? 0;
        o.nombre.textContent = String(k);
        o.li.classList.toggle('est-vide', k === 0 && !o.input.checked);
      }
      f.compte.hidden = choisies.size === 0;
      f.compte.textContent = String(choisies.size);
      f.details.classList.toggle('est-active', choisies.size > 0);
    }
    if (recherche.value !== etat.q && document.activeElement !== recherche) recherche.value = etat.q;
    // puces des filtres actifs (un clic retire la valeur)
    puces.replaceChildren(
      ...facettes.flatMap((f) =>
        (etat.facettes[f.cle] ?? []).map((v) => {
          const li = document.createElement('li');
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'bpuce';
          b.textContent = `${f.nom} : ${libelles.get(`${f.cle}\u0000${v}`) ?? v}`;
          b.setAttribute('aria-label', `Retirer le filtre ${b.textContent}`);
          b.addEventListener('click', () => {
            etat = basculer(etat, f.cle, v, false);
            appliquer(true);
          });
          li.append(b);
          return li;
        }),
      ),
    );
    const filtre = Boolean(etat.q) || Object.keys(etat.facettes).length > 0;
    effacer.hidden = !filtre;
    const total = lignes.reduce((n, l) => n + l.cases.length, 0);
    compte.textContent = attend ? 'Recherche en cours…' : filtre ? `${nombreDe(casesDe(visibles))} sur ${total}.` : `${nombreDe(total)}.`;
    if (etat.q && sansTexte) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'breessayer';
      b.textContent = 'Réessayer';
      b.addEventListener('click', () => {
        sansTexte = false;
        appliquer(false);
      });
      compte.append(' Le texte des cartes n’a pas pu être chargé : la recherche ne porte que sur le tableau. ', b);
    }
    aucune.hidden = visibles.length > 0;
    // tableaux dépliables : une recherche ou un filtre déplie ceux qui ont des réponses et cache les autres ; leur titre dit combien
    for (const d of replis) {
      const dedans = visibles.filter((l) => d.contains(l.tr));
      const n = d.querySelector('[data-repli-compte]');
      if (n) n.textContent = filtre ? `${nombreDe(casesDe(dedans))} sur ${n.dataset.total}` : n.dataset.texte;
      d.hidden = filtre && dedans.length === 0;
      if (filtre && dedans.length) d.open = true;
    }
    if (ecrireAdresse) history.replaceState(null, '', location.pathname + adresseAvecEtat(location.search, etat, config) + location.hash);
  }

  let attente = 0;
  recherche.addEventListener('input', () => {
    clearTimeout(attente);
    attente = setTimeout(() => {
      etat = { ...etat, q: recherche.value };
      sansTexte = false;
      appliquer(true);
    }, 150);
  });
  formulaire.addEventListener('change', (e) => {
    const input = e.target;
    if (input.type !== 'checkbox') return;
    etat = basculer(etat, input.name, input.value, input.checked);
    appliquer(true);
  });
  formulaire.addEventListener('reset', (e) => {
    e.preventDefault();
    etat = { q: '', facettes: {}, tri: etat.tri, sens: etat.sens };
    recherche.value = '';
    appliquer(true);
  });
  formulaire.addEventListener('submit', (e) => e.preventDefault());
  // recherche dans les valeurs d'un filtre (liste longue : capacités, lieux)
  for (const f of facettes) {
    f.chercher?.addEventListener('input', () => {
      const mots = normaliser(f.chercher.value).split(' ').filter(Boolean);
      for (const o of f.options) o.li.hidden = !mots.every((m) => o.libelle.includes(m));
    });
    f.details.addEventListener('toggle', () => {
      if (f.details.open) for (const autre of facettes) if (autre !== f) autre.details.open = false;
    });
  }

  // Défilement (monstres, grand écran : le tableau dans son cadre, à la hauteur de l'écran) : à l'ouverture d'une carte, la vue se cale en haut de l'écran
  // (tableau et carte entiers, chacun sa barre) ; la ligne choisie défile dans son cadre seulement. Créatures invoquées (les tableaux défilent avec la
  // page) ou petit écran : la ligne vient à l'écran.
  const cadre = vue?.querySelector(':scope > .btableau__defile') ?? null;
  const cadree = () => cadre !== null && large() && getComputedStyle(cadre).overflowY !== 'visible';
  function montrer(c, defiler, doux = reduit() ? 'auto' : 'smooth') {
    if (cadree()) {
      const r = vue.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) vue.scrollIntoView({ block: 'start', behavior: doux });
      if (defiler) {
        const l = c.el.getBoundingClientRect();
        const f = cadre.getBoundingClientRect();
        const t = cadre.querySelector('thead')?.offsetHeight ?? 0;
        if (l.top < f.top + t || l.bottom > f.bottom) cadre.scrollTop += l.top - f.top - t;
      }
    } else if (defiler) c.el.scrollIntoView({ block: 'nearest', behavior: doux });
    ajusterLesCartes();
  }
  // la molette sur une vue décalée fait d'abord défiler la page, jusqu'à la caler en haut de l'écran ; ensuite le tableau ou la carte défilent
  vue?.addEventListener(
    'wheel',
    (e) => {
      if (!cadree() || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      // ce que la page peut encore défiler dans ce sens : au bout, la molette revient au tableau ou à la carte
      const reste = dy > 0 ? document.documentElement.scrollHeight - innerHeight - scrollY : scrollY;
      const d = defilementDAbord(vue.getBoundingClientRect().top, dy, reste);
      if (!d) return;
      e.preventDefault();
      scrollBy({ top: d, behavior: 'instant' });
    },
    { passive: false },
  );

  // À l'ouverture d'une carte : l'échelle cochée dans le filtre EP si la carte l'écrit, sinon la première qu'elle écrit (echelleParDefaut).
  function preparerLEchelle(carte) {
    const curseur = curseurDe(carte);
    if (!curseur) return delete carte.dataset.ep;
    const echelles = JSON.parse(curseur.dataset.echelles);
    const actuelle = Number(carte.dataset.ep);
    poserLEchelle(carte, echelles.includes(actuelle) ? actuelle : echelleParDefaut(echelles, etat.facettes.ep));
  }
  suivreLeCurseur(zone);

  // cartes : un clic sur une case (ou son nom) ouvre sa carte à côté du tableau, une seule à la fois par section
  const lien = (c) => c.el.querySelector('.bligne__ouvrir');
  const toutesLesCases = () => lignes.flatMap((l) => l.cases);
  const ouverte = () => toutesLesCases().find((c) => c.el.classList.contains('est-ouverte'));
  let demande = 0; // la dernière carte demandée : un contenu qui arrive après une autre ouverture ou une fermeture n'est pas montré
  let ancreDemandee = null;
  function fermer() {
    demande += 1;
    const c = ouverte();
    if (!c) return;
    const focus = c.carte.contains(document.activeElement);
    c.el.classList.remove('est-ouverte');
    c.el.removeAttribute('aria-current');
    c.carte.classList.remove('est-ouverte');
    zone.classList.remove('est-ouverte');
    if (focus) lien(c).focus();
  }
  // `suite` : 'pousser', ouverte d'un clic, la carte qui passe par-dessus la page (petit écran) a son entrée dans l'historique, à la même adresse (le
  // retour arrière la referme sans toucher à l'ancre, que suivent les onglets) ; 'reprendre', le retour avant revient sur cette entrée
  let poussee = null;
  function ouvrir(c, defiler, suite = null, ancre = null) {
    fermer();
    for (const x of toutesLesCases()) x.el.classList.remove('est-montree');
    // la case est dans un tableau replié : on le déplie
    const repli = c.el.closest('details[data-repli]');
    if (repli) {
      repli.hidden = false;
      repli.open = true;
    }
    c.el.classList.add('est-ouverte');
    c.el.setAttribute('aria-current', 'true');
    c.carte.classList.add('est-ouverte');
    zone.classList.add('est-ouverte');
    zone.scrollTop = 0;
    ancreDemandee = ancre;
    const prete = !aCharger(c.carte);
    if (prete) preparerLOuverture(c.carte, ancre);
    else montrerLAttente(c.carte);
    montrer(c, defiler);
    // sur un petit écran, la carte passe par-dessus la page : le focus y va (Échap ou « Fermer » la referme)
    if (!large()) c.carte.querySelector('.bcarte__fermer')?.focus({ preventScroll: true });
    if (suite === 'pousser' && poussee && history.state?.bestiaire === poussee) {
      // une carte qui a déjà son entrée (« Même combinaison », écran tourné) : la nouvelle la reprend, sans en ajouter
      history.replaceState({ bestiaire: c.id }, '', location.href);
      poussee = c.id;
    } else if (suite === 'pousser' && !large()) {
      history.pushState({ bestiaire: c.id }, '', location.href);
      poussee = c.id;
    } else if (suite === 'reprendre') poussee = c.id;
    else history.replaceState(history.state, '', `${location.pathname}${location.search}#${c.id}`);
    if (prete) annoncerLOuverture(c.carte);
    else remplir(c, defiler);
  }
  // à l'ouverture : l'échelle du filtre EP (echelleParDefaut), pas celle laissée à la fermeture précédente ; la description repliée (demande du
  // propriétaire : « enroulée par défaut »), sauf en mode modification, où elle reste ouverte pour être modifiée
  function preparerLOuverture(carte, ancre) {
    delete carte.dataset.ep;
    if (!document.body.classList.contains('ed-mode')) for (const d of carte.querySelectorAll('details.bcarte__description')) d.open = false;
    // une fiche d'espèce : sa carte de départ (l'ancre d'une carte, sinon la catégorie cochée seule dans le filtre)
    preparerLaFiche(carte, etat.facettes.categorie ?? [], ancre);
    preparerLEchelle(carte);
  }
  const annoncerLOuverture = (carte) => document.dispatchEvent(new CustomEvent('bestiaire:carte-ouverte', { detail: { carte } }));
  // le contenu d'une coquille ouverte : demandé, puis montré si sa carte est toujours la dernière demandée ; sinon gardé pour la prochaine ouverture
  function remplir(c, defiler) {
    const jeton = ++demande;
    const retrouver = () => toutesLesCases().find((x) => x.id === c.id && x.el.classList.contains('est-ouverte'));
    // réussie ou non : le mode modification a pu remplacer la coquille par la carte entière entre-temps, qui se montre alors
    const afficher = () => {
      const x = jeton === demande ? retrouver() : null;
      if (!x) return;
      if (aCharger(x.carte)) return montrerLAttente(x.carte, true);
      x.carte.classList.add('est-ouverte');
      preparerLOuverture(x.carte, ancreDemandee);
      montrer(x, defiler, 'instant');
      if (!large()) x.carte.querySelector('.bcarte__fermer')?.focus({ preventScroll: true });
      annoncerLOuverture(x.carte);
    };
    charger(c.carte).then(() => {
      lignes = lireLignes(); // la recherche porte désormais sur le texte de cette carte
      afficher();
    }, afficher);
  }
  function toutFermer() {
    const c = ouverte();
    fermer();
    poussee = null;
    if (c && (location.hash === `#${c.id}` || location.hash === `#${c.carte.id}`)) history.replaceState(null, '', location.pathname + location.search);
  }
  // « Fermer », Échap, la case ouverte cliquée : une carte qui a son entrée dans l'historique se referme par le retour arrière (l'adresse redevient celle
  // d'avant : filtres, onglet), les autres tout de suite
  function fermerLaCarte() {
    const c = ouverte();
    if (c && poussee === c.id && history.state?.bestiaire === c.id) history.back();
    else toutFermer();
  }
  // le retour arrière a quitté l'entrée de la carte ouverte : elle se referme, l'adresse reste celle d'avant
  function quitter() {
    if (!poussee) return;
    poussee = null;
    fermer();
  }
  // sur un petit écran, un monstre qui a sa page : sa ligne montrée dans le tableau (retour de sa page, adresse #monstre-…), sans ouvrir la carte
  function montrerLaLigne(c) {
    for (const x of toutesLesCases()) x.el.classList.toggle('est-montree', x === c);
    c.el.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  section.addEventListener('click', (e) => {
    const cible = e.target;
    if (!cible.closest('table.btable tbody')) return;
    // la case cliquée : la ligne d'un monstre, ou la case d'une créature dans la ligne de sa combinaison
    const el = cible.closest('[data-case]') ?? cible.closest('tr[data-ligne][data-carte]');
    const c = el && toutesLesCases().find((x) => x.el === el);
    if (!c) return;
    if (cible.closest('a') && !cible.closest('.bligne__ouvrir')) return;
    // un clic modifié sur le nom (Ctrl/Cmd, Maj, Alt) : le navigateur ouvre la page du monstre dans un autre onglet ou une autre fenêtre
    if (cible.closest('a') && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
    if (!cible.closest('a') && (getSelection()?.toString() ?? '') !== '') return;
    e.preventDefault();
    const page = versLaPage(c, etat.facettes.categorie ?? []);
    if (page) {
      // la ligne reste dans l'adresse du tableau, marquée (une page gardée par le cache du navigateur revient telle quelle) : le retour arrière y
      // ramène (montrerLaLigne) ; l'échelle cochée dans le filtre EP suit (?ep=) ; la page sait qu'on vient du tableau (« ‹ Bestiaire » : le
      // retour arrière ; la politique « no-referrer » des serveurs vide document.referrer)
      for (const x of toutesLesCases()) x.el.classList.toggle('est-montree', x === c);
      history.replaceState(history.state, '', `${location.pathname}${location.search}#${c.id}`);
      const vers = new URL(page);
      const ep = etat.facettes.ep ?? [];
      if (ep.length) vers.searchParams.set('ep', ep.join(','));
      try {
        sessionStorage.setItem(RETOUR, JSON.stringify({ page: vers.pathname, tableau: `${location.pathname}${location.search}#${c.id}`, direct: true }));
      } catch {
        // stockage indisponible : « ‹ Bestiaire » suivra son lien
      }
      location.assign(vers.href);
      return;
    }
    if (c.el.classList.contains('est-ouverte')) fermerLaCarte();
    else ouvrir(c, false, 'pousser');
  });
  zone.addEventListener('click', (e) => {
    // un lien vers une autre case (« Même combinaison ») d'une carte qui a son entrée dans l'historique : la nouvelle carte reprend l'entrée
    const a = e.target.closest('a[href^="#"]:not(.bcarte__fermer)');
    if (a && poussee) {
      let id = '';
      try {
        id = decodeURIComponent(a.hash.slice(1));
      } catch {
        // ancre illisible : le lien fait son travail
      }
      const autre = toutesLesCases().find((x) => x.id === id || x.carte?.id === id);
      if (autre) {
        e.preventDefault();
        ouvrir(autre, true, 'pousser');
        return;
      }
    }
    if (e.target.closest('[data-reessayer]')) {
      const c = ouverte();
      if (c) {
        montrerLAttente(c.carte);
        remplir(c, true);
      }
      return;
    }
    if (!e.target.closest('.bcarte__fermer')) return;
    e.preventDefault();
    const c = ouverte();
    fermerLaCarte();
    if (c) lien(c).focus();
  });
  // l'écran tourne ou la fenêtre rétrécit, une carte ouverte à côté du tableau passe par-dessus la page : elle prend son entrée dans l'historique
  matchMedia('(max-width: 70rem)').addEventListener?.('change', (e) => {
    const c = ouverte();
    if (!e.matches || !c || poussee) return;
    history.pushState({ bestiaire: c.id }, '', location.href);
    poussee = c.id;
  });
  // lignes ajoutées, retirées ou réécrites par le mode modification : relues (texte de la recherche, filtres, tri), la carte ouverte le reste
  document.addEventListener('bestiaire:rafraichir', () => {
    lignes = lireLignes();
    appliquer(false);
    // la carte ouverte a pu être réécrite (son échelle, son curseur) : on recale son échelle
    const c = ouverte();
    if (c) preparerLEchelle(c.carte);
    ajusterLesCartes();
  });
  // le mode modification a réécrit le curseur d'une carte (src/scripts/edition/bestiaire.mjs : enregistrement, surcouche au chargement) : on recale l'échelle
  // de la carte ouverte sur son data-ep, sans relire les lignes
  document.addEventListener('bestiaire:echelle-reecrite', () => {
    const c = ouverte();
    if (c) preparerLEchelle(c.carte);
  });
  // le mode modification a refait une fiche ouverte (une carte créée, supprimée ou changée de catégorie) : elle remontre la carte qu'elle montrait
  document.addEventListener('bestiaire:fiche-reecrite', (e) => {
    const carte = e.detail?.carte;
    if (!carte || !section.contains(carte)) return;
    preparerLaFiche(carte, etat.facettes.categorie ?? [], e.detail.ancre ?? null);
    preparerLEchelle(carte);
  });
  tableaux.push({
    get lignes() {
      return lignes;
    },
    ouvrir,
    montrer,
    montrerLaLigne,
    attendreLeTexte: chercherLeTexte,
    fermerLaCarte,
    quitter,
    appliquer,
    formulaire,
    facettes,
  });
  appliquer(false);
}

for (const section of document.querySelectorAll('[data-bestiaire-tableau]')) brancher(section);
ajusterLesCartes();

// Règles des échelles de puissance (components/bestiaire/Bestiaire.astro) : le curseur choisit l'échelle dont les règles s'affichent (`data-ep` ; sans
// JavaScript, les dix se suivent) ; l'adresse #regles-ep-6 ou #ep-6 déplie les règles et choisit cette échelle.
for (const regles of document.querySelectorAll('[data-regles-ep]')) {
  const curseur = regles.querySelector('[data-regles-curseur]');
  const choix = regles.querySelector('[data-regles-choix]');
  if (!curseur) continue;
  const poser = () => {
    regles.dataset.ep = curseur.value;
    const libelle = regles.querySelector(`.bregle[data-eps~="${curseur.value}"]`)?.dataset.libelle ?? `EP ${curseur.value}`;
    if (choix) choix.textContent = libelle;
    curseur.setAttribute('aria-valuetext', libelle);
  };
  curseur.addEventListener('input', poser);
  const depuisLAdresse = () => {
    const n = location.hash.match(/^#(?:regles-)?ep-(\d+)$/)?.[1];
    if (!n || Number(n) < Number(curseur.min) || Number(n) > Number(curseur.max)) return;
    curseur.value = n;
    regles.closest('details')?.setAttribute('open', '');
  };
  addEventListener('hashchange', () => {
    depuisLAdresse();
    poser();
  });
  depuisLAdresse();
  poser();
}
// à l'impression, les tableaux repliés et la description d'une carte se déplient (un <details> fermé n'imprime que son titre) ; après, la description
// se replie de nouveau (« enroulée par défaut »)
const depliees = new Set();
window.addEventListener('beforeprint', () => {
  for (const d of document.querySelectorAll('details[data-repli]')) d.open = true;
  for (const d of document.querySelectorAll('details.bcarte__description:not([open])')) {
    d.open = true;
    depliees.add(d);
  }
});
window.addEventListener('afterprint', () => {
  for (const d of depliees) d.open = false;
  depliees.clear();
});

// adresse #monstre-… / #invoquee-… (ou #carte-…) : ouvre cette carte (l'onglet qui la contient est ouvert par components/Onglets.astro) ; sur un petit
// écran, un monstre qui a sa page : sa ligne seulement (on revient de sa page).
// une ligne de fiche d'espèce reconnaît aussi les ancres de ses cartes (`data-ancres` : #monstre-…, les adresses d'avant les fiches)
const ancresDe = (x) => JSON.parse(x.el.dataset.ancres ?? '[]');
const caseDe = (t, id) => t.lignes.flatMap((l) => l.cases).find((x) => x.id === id || x.carte?.id === id || ancresDe(x).includes(id));
function depuisAdresse() {
  let id = '';
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    return;
  }
  for (const t of tableaux) {
    if (!caseDe(t, id)) continue;
    const montrer = () => {
      const c = caseDe(t, id);
      if (!c) return;
      if (c.ligne.tr.hidden) {
        // ligne cachée par les filtres : on les retire pour la montrer
        t.formulaire.dispatchEvent(new Event('reset', { cancelable: true }));
      }
      if (versLaPage(c)) t.montrerLaLigne(c);
      else t.ouvrir(c, true, null, ancresDe(c).includes(id) ? id : null);
    };
    // une recherche dans l'adresse : on sait quelles lignes elle cache quand le texte des cartes est arrivé
    const attente = t.attendreLeTexte();
    if (attente) attente.then(montrer);
    else montrer();
  }
}
window.addEventListener('hashchange', depuisAdresse);
depuisAdresse();
// rechargement (ou page évincée de la mémoire) sur l'entrée d'une carte ouverte par-dessus la page : on la rouvre, le retour arrière la refermera ;
// sur grand écran, ou si la case n'existe plus, l'état orphelin est effacé
{
  const id = history.state?.bestiaire;
  const c = id && !large() ? tableaux.map((t) => [t, caseDe(t, id)]).find(([, x]) => x) : null;
  if (c) c[0].ouvrir(c[1], false, 'reprendre');
  else if (id) history.replaceState(null, '', location.href);
}
// le retour arrière (ou avant) sur l'entrée d'une carte ouverte par-dessus la page : elle se referme (ou se rouvre) ; une ancre qui désigne une autre
// case est l'affaire de depuisAdresse (hashchange, qui suit)
addEventListener('popstate', (e) => {
  const id = e.state?.bestiaire ?? null;
  for (const t of tableaux) {
    const c = id ? caseDe(t, id) : null;
    if (c) t.ouvrir(c, false, 'reprendre');
    else t.quitter();
  }
});
// au chargement, le navigateur cale lui-même l'élément de l'ancre (#carte-…) jusqu'à la fin du chargement : la vue de la carte ouverte est recalée ensuite
addEventListener(
  'load',
  () =>
    requestAnimationFrame(() => {
      for (const t of tableaux) {
        const c = t.lignes.flatMap((l) => l.cases).find((x) => x.el.classList.contains('est-ouverte'));
        if (c) t.montrer(c, true, 'instant');
      }
    }),
  { once: true },
);

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const ouvert = document.querySelector('.bfacette[open]');
  if (ouvert) {
    ouvert.open = false;
    ouvert.querySelector('summary').focus();
    return;
  }
  // Échap dans une saisie ou un dialogue (recadrage d'un portrait, formulaire du mode modification) ne ferme que lui ; sur le curseur d'échelle, il ferme la
  // carte, pas sur un curseur du mode modification (la valeur d'une capacité, `.ed-curseur`)
  if (!e.target.closest?.('input:not([type=range]), input.ed-curseur, textarea, select, dialog')) for (const t of tableaux) t.fermerLaCarte();
});
// un clic hors d'un menu de filtre le ferme
document.addEventListener('click', (e) => {
  for (const d of document.querySelectorAll('.bfacette[open]')) if (!d.contains(e.target)) d.open = false;
});

// La page d'un monstre (components/bestiaire/PageMonstre.astro) : sa carte seule, à l'échelle cochée dans le filtre EP du tableau d'où l'on vient (?ep=,
// qui suit aussi vers les autres cartes de l'espèce), sinon la première qu'elle écrit. Le lien « ‹ Bestiaire » : venu directement du tableau (marque
// RETOUR, gardée dans l'état de l'entrée de la page : elle survit au rechargement), le retour arrière, qui retrouve ses filtres et sa position ; venu
// d'une autre carte de l'espèce, le tableau avec ses filtres, à la ligne de ce monstre ; sinon le tableau.
for (const page of document.querySelectorAll('[data-monstre-seul]')) {
  const ep = new URLSearchParams(location.search).get('ep');
  const cochees = (ep ?? '').split(',').filter(Boolean);
  for (const carte of page.querySelectorAll('.bcarte')) {
    const curseur = curseurDe(carte);
    if (curseur) poserLEchelle(carte, echelleParDefaut(JSON.parse(curseur.dataset.echelles), cochees));
  }
  suivreLeCurseur(page);
  const retour = page.querySelector('[data-retour]');
  let marque = null;
  try {
    marque = JSON.parse(sessionStorage.getItem(RETOUR) ?? 'null');
    sessionStorage.removeItem(RETOUR);
  } catch {
    // stockage indisponible ou marque illisible : pas de retour arrière
  }
  if (marque?.page === location.pathname && marque.tableau) {
    history.replaceState({ ...(history.state ?? {}), bestiaireTableau: marque.tableau, bestiaireDirect: Boolean(marque.direct) }, '', location.href);
  }
  const tableau = history.state?.bestiaireTableau;
  if (retour && tableau) {
    // le tableau d'où l'on vient (ses filtres), à la ligne de ce monstre
    const u = new URL(tableau, location.href);
    u.hash = new URL(retour.href).hash;
    retour.href = u.href;
  }
  // les autres cartes de l'espèce (boutons de catégorie, listes de la fiche) : la même échelle, et le même tableau au retour
  const versUneAutreCarte = (adresse) => {
    const u = new URL(adresse, location.href);
    if (ep) u.searchParams.set('ep', ep);
    return u;
  };
  const retenirLeTableau = (u) => {
    if (!tableau) return;
    try {
      sessionStorage.setItem(RETOUR, JSON.stringify({ page: u.pathname, tableau, direct: false }));
    } catch {
      // stockage indisponible : « ‹ Bestiaire » mènera au tableau sans ses filtres
    }
  };
  for (const a of page.querySelectorAll('a.bfiche__cat')) {
    const u = versUneAutreCarte(a.href);
    a.href = u.href;
    a.addEventListener('click', (e) => {
      if (!(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) retenirLeTableau(u);
    });
  }
  for (const liste of page.querySelectorAll('select[data-choix-page]')) {
    for (const o of liste.options) o.value = versUneAutreCarte(o.value).href;
    liste.addEventListener('change', () => retenirLeTableau(new URL(liste.value)));
  }
  retour?.addEventListener('click', (e) => {
    if (!history.state?.bestiaireDirect || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    history.back();
  });
}
