// La frise défile seule (grand écran), à hauteur d'écran sous l'en-tête : sa hauteur est celle de l'écran moins la place de l'en-tête au-dessus
// d'elle (--frise-haut, mesurée ici et à chaque changement de taille), pour qu'elle tienne tout entière à l'écran en haut de la page.
// Le filtre par catégorie est appliqué d'abord, avant le premier affichage : l'adresse le donne (?filtre=<id>, ou sans-categorie sur le site de dev) ;
// les lignes hors filtre sont cachées (l'événement affiché reste, marqué « hors filtre »), le dégradé se refait entre les lignes visibles (la barre
// de chaque ligne reprend la classe de couleur de la ligne visible précédente, son morceau celle de la suivante : classList, jamais un style), et les liens
// de la frise gardent le filtre. Un changement du choix réécrit l'adresse (sans recharger) ; le script des chevrons (Chronologie.astro) suit
// (évènement « chronologie:frise-filtree ») ; une frise modifiée par le site de dev (évènement « chronologie:frise-changee ») est refiltrée.
// Au départ d'une page de la chronologie, on note son défilement et la place de son bord haut à l'écran (sessionStorage, une clé par filtre) ; à
// l'arrivée sur la suivante, ses lignes reprennent la même place à l'écran, même si la page précédente était défilée (la frise, collante, y touchait
// le haut de l'écran) : la ligne cliquée ne bouge pas. Puis, si l'événement affiché est hors de la partie visible (sous l'en-tête de la frise, ou en
// bas), on l'y centre. Sur petit écran, la frise ne défile pas seule (elle est la page /chronologie/) : rien d'autre à faire.
(function () {
  var frise = document.querySelector('[data-frise]');
  if (!frise) return;
  // posée sur .chrono : la frise d'ordinateur et, sur téléphone, la mini-frise et son bouton la lisent
  function mesurer() {
    frise.parentElement.style.setProperty('--frise-haut', Math.max(0, frise.parentElement.getBoundingClientRect().top + window.scrollY) + 'px');
  }
  mesurer();
  addEventListener('resize', mesurer);

  var SANS = 'sans-categorie';
  var choix = frise.querySelector('[data-frise-choix]');
  var compte = frise.querySelector('[data-frise-compte]');
  var compteTiroir = frise.querySelector('[data-frise-compte-tiroir]');
  function lignes() {
    return Array.prototype.slice.call(frise.querySelectorAll('.frise__evenement'));
  }
  function categoriesDe(li) {
    return (li.getAttribute('data-categories') || '').split(' ').filter(Boolean);
  }
  function garde(li, f) {
    if (!f) return true;
    var categories = categoriesDe(li);
    return f === SANS ? categories.length === 0 : categories.indexOf(f) >= 0;
  }
  // la classe de couleur d'une ligne (couleur-evenement-<id> : la palette du site, émise par Chronologie.astro), posée à la place de l'ancienne
  var COULEUR = 'couleur-evenement-';
  function couleurDe(li) {
    return (li.getAttribute('class') || '').split(/\s+/).filter(function (c) { return c.indexOf(COULEUR) === 0; })[0] || '';
  }
  function poserCouleur(el, voulue) {
    if (!el) return;
    (el.getAttribute('class') || '').split(/\s+/).forEach(function (c) { if (c.indexOf(COULEUR) === 0 && c !== voulue) el.classList.remove(c); });
    if (voulue) el.classList.add(voulue);
  }
  function avecFiltre(href, f) {
    var u = new URL(href, location.href);
    if (f) u.searchParams.set('filtre', f);
    else u.searchParams.delete('filtre');
    return u.href;
  }
  function filtrer(f) {
    var visibles = [];
    lignes().forEach(function (li) {
      var courant = Boolean(li.querySelector('[aria-current="page"]'));
      var ok = garde(li, f);
      li.hidden = !ok && !courant;
      li.classList.toggle('est-hors-filtre', !ok && courant);
      li.classList.remove('est-premier', 'est-dernier');
      var lien = li.querySelector('.frise__lien');
      if (lien) lien.href = avecFiltre(lien.getAttribute('href'), f);
      if (!li.hidden) visibles.push(li);
    });
    // le dégradé entre lignes visibles : chacune prend la couleur de ses voisines à l'écran (aucune au bord : la sienne)
    visibles.forEach(function (li, i) {
      poserCouleur(li.querySelector('.frise__barre'), i > 0 ? couleurDe(visibles[i - 1]) : '');
      poserCouleur(li.querySelector('.frise__morceau'), i < visibles.length - 1 ? couleurDe(visibles[i + 1]) : '');
    });
    if (visibles.length) {
      visibles[0].classList.add('est-premier');
      visibles[visibles.length - 1].classList.add('est-dernier');
    }
    var n = lignes().filter(function (li) { return garde(li, f); }).length;
    var texte = n + ' événement' + (n > 1 ? 's' : '') + (f ? (f === SANS ? ' sans catégorie' : ' dans cette catégorie') : '');
    if (compte) compte.textContent = f ? texte : '';
    if (compteTiroir) compteTiroir.textContent = texte;
    frise.setAttribute('data-filtre', f);
    document.dispatchEvent(new CustomEvent('chronologie:frise-filtree', { detail: { filtre: f } }));
  }
  // le filtre de l'adresse, s'il est une option du choix (une catégorie supprimée depuis, « sans catégorie » en production : toutes)
  var demande = new URLSearchParams(location.search).get('filtre') || '';
  var connu = choix && Array.prototype.some.call(choix.options, function (o) { return o.value === demande; });
  var filtre = connu ? demande : '';
  if (choix) choix.value = filtre;
  filtrer(filtre);
  // l'événement affiché ramené au milieu de la partie visible de la frise, quand elle défile (ordinateur, tiroir du téléphone)
  function centrer() {
    var actuel = frise.querySelector('[aria-current="page"]');
    if (!actuel || getComputedStyle(frise).overflowY !== 'auto') return;
    var tete = frise.querySelector('.frise__tete');
    var f = frise.getBoundingClientRect();
    var haut = Math.max(f.top, 0) + (tete ? tete.offsetHeight : 0) + 8;
    var bas = Math.min(f.bottom, window.innerHeight) - 16;
    var r = actuel.getBoundingClientRect();
    if (r.top < haut || r.bottom > bas) frise.scrollTop += r.top - (haut + bas - r.height) / 2;
  }
  if (choix) {
    choix.addEventListener('change', function () {
      filtre = choix.value;
      demande = ''; // un choix fait remplace le filtre que demandait l'adresse (il ne revient pas avec une frise refaite)
      history.replaceState(history.state, '', avecFiltre(location.href, filtre));
      filtrer(filtre);
      centrer();
    });
  }
  // la frise refaite par le site de dev : son choix a pu perdre la catégorie choisie (supprimée, ou plus portée par aucun événement) ; il est alors
  // revenu à « Toutes », que la frise et l'adresse suivent
  document.addEventListener('chronologie:frise-changee', function () {
    // une catégorie créée depuis la construction, que l'adresse demandait : la frise refaite la propose, elle s'applique
    if (choix && !filtre && demande && Array.prototype.some.call(choix.options, function (o) { return o.value === demande; })) choix.value = demande;
    if (choix && choix.value !== filtre) {
      filtre = choix.value;
      history.replaceState(history.state, '', avecFiltre(location.href, filtre));
    }
    filtrer(filtre);
  });

  // petit écran : la frise est la page (/chronologie/) ou la mini-frise (overflow: hidden ; Chronologie.astro s'en occupe)
  if (getComputedStyle(frise).overflowY !== 'auto' || frise.scrollHeight <= frise.clientHeight + 1) return;
  var cle = 'chronologie:frise' + (filtre ? ':' + filtre : '');
  try {
    var garde_ = JSON.parse(sessionStorage.getItem(cle) || 'null');
    if (garde_ && typeof garde_.haut === 'number') {
      var voulu = garde_.haut + (typeof garde_.bord === 'number' ? frise.getBoundingClientRect().top - garde_.bord : 0);
      frise.scrollTop = voulu;
      // Vers la fin de la frise, elle ne peut pas défiler autant : la page descend du reste (la frise monte d'autant, jusqu'au haut de l'écran).
      // Ce qui n'est pas encore lu (la fin de la page, le pied de page) peut manquer pour descendre assez : le reste, une fois la page lue.
      var reste = voulu - frise.scrollTop;
      var descendre = function () {
        if (reste <= 1) return;
        var avant = window.scrollY;
        window.scrollBy(0, reste);
        reste -= window.scrollY - avant;
      };
      descendre();
      if (reste > 1) document.addEventListener('DOMContentLoaded', descendre);
    }
  } catch (e) {}
  centrer();
  addEventListener('pagehide', function () {
    try {
      sessionStorage.setItem('chronologie:frise' + (filtre ? ':' + filtre : ''), JSON.stringify({ haut: frise.scrollTop, bord: frise.getBoundingClientRect().top }));
    } catch (e) {}
  });
})();
