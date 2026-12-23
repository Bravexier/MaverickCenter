(function () {
  var menu = document.querySelector('[data-menu-site]');
  if (!menu) return;
  var CLE = 'menu-du-site:etat';
  // une page qui a déjà son menu de gauche (la chronologie : sa frise, R321 (4))
  var MENU_PROPRE = 'main > .chrono';
  var ETROIT = '(max-width: 56rem)';
  var bouton = menu.querySelector('[data-menu-reduire]');
  var burger = document.querySelector('[data-menu-burger]');
  var voile = document.querySelector('[data-menu-voile]');
  var rubriques = document.querySelectorAll('.nav-group__toggle');
  var groupes = menu.querySelectorAll('[data-menu-replier]');
  var racine = document.documentElement;
  var etat = { reduit: false };
  // le visiteur a-t-il choisi une rubrique lui-même ? (alors le niveau connu ne la change plus que si elle est devenue cachée)
  var choisie = false;

  // le stockage du navigateur, quand il existe et répond
  function lire() {
    try {
      var brut = JSON.parse(window.localStorage.getItem(CLE) || 'null');
      if (brut && typeof brut === 'object') {
        etat.reduit = brut.reduit === true;
      }
    } catch (e) {}
  }
  function ecrire() {
    try { window.localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) {}
  }

  lire();
  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia(ETROIT) : null; } catch (e) {}
  function etroit() { return !!(mq && mq.matches); }
  var propre = !!document.querySelector(MENU_PROPRE);
  // réduit au départ, sans garder ce choix : la page a son menu, ou l'écran est étroit (le menu est alors le tiroir, fermé)
  function sansMemoire() { return etroit() || propre; }
  var reduit = sansMemoire() ? true : etat.reduit;
  function groupe(c) { return menu.querySelector('[data-cle="' + c + '"]'); }
  // R394 (remplace la mémoire des entrées de R321 (6)) : au chargement, seules les entrées qui contiennent la page courante sont ouvertes (l'entrée et, s'il y en a, sa
  // sous-entrée) ; toutes les autres sont fermées. Rien de ce que le visiteur ouvre ou referme ne se garde d'une page à l'autre.
  function contient(c) { var g = groupe(c); return !!g && g.hasAttribute('data-contient-la-page'); }
  var ouvert = [];
  Array.prototype.forEach.call(groupes, function (b) {
    var c = b.getAttribute('data-menu-replier');
    if (contient(c) && ouvert.indexOf(c) < 0) ouvert.push(c);
  });
  function ferme(c) { return ouvert.indexOf(c) < 0; }
  // les sœurs de `c` : les entrées de la même liste (même parent). Un seul sous-menu ouvert à la fois parmi elles (R394) : ouvrir l'un referme les autres,
  // et leurs sous-entrées avec elles ; une entrée et sa propre sous-entrée, qui ne sont pas sœurs, peuvent être ouvertes ensemble.
  function soeurs(c) {
    var g = groupe(c);
    var liste = [];
    if (!g) return liste;
    Array.prototype.forEach.call(groupes, function (b) {
      var o = b.getAttribute('data-menu-replier');
      var h = groupe(o);
      if (o !== c && h && h.parentNode === g.parentNode) liste.push(o);
    });
    return liste;
  }
  function dans(h, g) { for (var x = h; x; x = x.parentNode) if (x === g) return true; return false; }
  function fermer(c) {
    var i = ouvert.indexOf(c);
    if (i >= 0) ouvert.splice(i, 1);
    var g = groupe(c);
    if (!g) return;
    // ses sous-entrées se referment avec elle
    Array.prototype.forEach.call(groupes, function (b) {
      var o = b.getAttribute('data-menu-replier');
      var h = groupe(o);
      if (o !== c && h && dans(h, g)) { var j = ouvert.indexOf(o); if (j >= 0) ouvert.splice(j, 1); }
    });
  }
  function basculerLEntree(c) {
    if (!ferme(c)) { fermer(c); return; }
    soeurs(c).forEach(fermer);
    ouvert.push(c);
  }
  // le tiroir (écran étroit) : ouvert quand le menu n'est pas réduit
  var tiroir = false;
  var retour = null;
  var inertes = [];

  function autour() { return document.querySelectorAll('.site-corps > main, .site-footer, .bandeau-test'); }
  function focalisables() {
    var liste = [];
    ['.site-header', '[data-menu-site]'].forEach(function (sel) {
      var racineDeLaListe = document.querySelector(sel);
      if (!racineDeLaListe) return;
      Array.prototype.forEach.call(racineDeLaListe.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'), function (e) {
        var visible = e.getClientRects().length > 0 && window.getComputedStyle(e).visibility !== 'hidden';
        if (visible) liste.push(e);
      });
    });
    return liste;
  }
  function ouvrirLeTiroir() {
    tiroir = true;
    retour = document.activeElement && document.activeElement !== document.body ? document.activeElement : burger;
    // sous l'en-tête, tant qu'il est visible
    var entete = document.querySelector('.site-header');
    var bas = entete ? Math.max(entete.getBoundingClientRect().bottom, 0) : 0;
    racine.style.setProperty('--entete-bas', bas + 'px');
    racine.classList.add('menu-ouvert');
    if (voile) voile.hidden = false;
    inertes = Array.prototype.slice.call(autour());
    inertes.forEach(function (e) { e.inert = true; });
    document.dispatchEvent(new Event('menu-du-site:tiroir-ouvert'));
    var courante = menu.querySelector('[aria-current="page"]');
    var cible = courante || bouton;
    if (cible && cible.focus) {
      if (courante && courante.scrollIntoView) courante.scrollIntoView({ block: 'center' });
      cible.focus({ preventScroll: true });
    }
  }
  function fermerLeTiroir(rendreLeFocus) {
    tiroir = false;
    racine.classList.remove('menu-ouvert');
    if (voile) voile.hidden = true;
    inertes.forEach(function (e) { e.inert = false; });
    inertes = [];
    if (rendreLeFocus) {
      var cible = retour && retour.isConnected !== false ? retour : burger;
      if (cible && cible.focus) cible.focus({ preventScroll: true });
    }
    retour = null;
  }

  function appliquer(rendreLeFocus) {
    menu.setAttribute('data-reduit', reduit ? 'oui' : 'non');
    bouton.setAttribute('aria-expanded', reduit ? 'false' : 'true');
    bouton.setAttribute('aria-label', etroit() ? 'Fermer le menu latéral' : reduit ? 'Afficher le menu latéral' : 'Réduire le menu latéral');
    if (burger) {
      burger.setAttribute('aria-expanded', reduit ? 'false' : 'true');
      burger.setAttribute('aria-label', reduit ? 'Ouvrir le menu latéral' : 'Fermer le menu latéral');
    }
    Array.prototype.forEach.call(groupes, function (b) {
      var c = b.getAttribute('data-menu-replier');
      var replieeIci = ferme(c);
      b.setAttribute('aria-expanded', replieeIci ? 'false' : 'true');
      var g = groupe(c);
      if (g) g.setAttribute('data-replie', replieeIci ? 'oui' : 'non');
    });
    var doitEtreOuvert = etroit() && !reduit;
    if (doitEtreOuvert && !tiroir) ouvrirLeTiroir();
    else if (!doitEtreOuvert && tiroir) fermerLeTiroir(rendreLeFocus);
  }
  // le mode modification du site de dev (scripts/edition/menus.mjs) ouvre le menu le temps de son passage, sans écraser le choix du visiteur : `avantEdition` (réduit ou non
  // avant), null hors du mode ; tant qu'il est posé, c'est ce choix qu'on garde
  var avantEdition = null;
  function garder() {
    etat.reduit = avantEdition === null ? reduit : avantEdition;
    // R394 : seul le choix réduit / ouvert du menu se garde, plus l'état de ses entrées
    delete etat.replie;
    delete etat.ouvert;
    ecrire();
  }
  function basculer(oui) {
    reduit = !oui;
    appliquer(true);
    if (!sansMemoire()) garder();
  }

  menu.setAttribute('data-js', '');
  if (burger) {
    burger.hidden = false;
    burger.addEventListener('click', function () { basculer(reduit); });
  }
  bouton.addEventListener('click', function () { basculer(reduit); });
  if (voile) voile.addEventListener('click', function () { basculer(false); });
  Array.prototype.forEach.call(groupes, function (b) {
    b.addEventListener('click', function () {
      var c = b.getAttribute('data-menu-replier');
      basculerLEntree(c);
      appliquer(false);
    });
  });
  // choisir une entrée referme le tiroir
  menu.addEventListener('click', function (e) {
    var lien = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (tiroir && lien) basculer(false);
  });
  // la rubrique `cle` montrée : son bouton enfoncé, sa liste et son titre, ceux des autres cachés
  function montrer(cle) {
    Array.prototype.forEach.call(rubriques, function (o) { o.setAttribute('aria-pressed', o.getAttribute('data-group') === cle ? 'true' : 'false'); });
    Array.prototype.forEach.call(menu.querySelectorAll('[data-group]'), function (x) { x.hidden = x.getAttribute('data-group') !== cle; });
  }
  // le niveau du compte est connu (scripts/compte.mjs a montré ou caché les boutons des rubriques et les entrées) : la rubrique de la page si elle est visible et que le visiteur n'a rien
  // choisi, la rubrique montrée si elle l'est encore, sinon la page ou la première visible ; les listes et titres, que ce script seul règle, suivent la rubrique montrée
  function surLeNiveau() {
    var montree = null, courante = null, premiere = null;
    Array.prototype.forEach.call(rubriques, function (r) {
      if (r.hidden) return;
      if (!premiere) premiere = r;
      if (r.getAttribute('aria-pressed') === 'true') montree = r;
      if (r.getAttribute('aria-current') === 'true') courante = r;
    });
    var cible = montree;
    if (!cible || (!choisie && courante && courante !== montree)) cible = courante || premiere;
    if (cible) montrer(cible.getAttribute('data-group'));
  }
  document.addEventListener('maverick:niveau', surLeNiveau);
  if (window.maverickNiveau !== undefined) surLeNiveau();
  // cliquer une rubrique change le menu sans changer de page, et le rouvre s'il était réduit
  Array.prototype.forEach.call(rubriques, function (r) {
    r.addEventListener('click', function () {
      var cle = r.getAttribute('data-group');
      choisie = true;
      montrer(cle);
      var etaitReduit = reduit;
      reduit = false;
      if (etaitReduit && !sansMemoire()) garder();
      appliquer(false);
    });
  });
  document.addEventListener('keydown', function (e) {
    if (!tiroir) return;
    if (e.key === 'Escape') { basculer(false); return; }
    if (e.key !== 'Tab') return;
    // le focus reste dans l'en-tête et le tiroir : le reste de la page est inerte
    var l = focalisables();
    if (!l.length) return;
    var premier = l[0];
    var dernier = l[l.length - 1];
    var actif = document.activeElement;
    if (e.shiftKey && (actif === premier || l.indexOf(actif) < 0)) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && (actif === dernier || l.indexOf(actif) < 0)) { e.preventDefault(); premier.focus(); }
  });
  // R321 (3) : le mode modification s'active (`detail.actif`) : le menu s'ouvre (sur écran étroit, le tiroir, une fois) ; il finit : le menu revient comme il était. Un contrat
  // d'événement sur `document` (skill site-version-portable), jamais un module commun.
  document.addEventListener('menu-du-site:edition', function (e) {
    var actif = !!(e && e.detail && e.detail.actif);
    if (actif && avantEdition === null) {
      avantEdition = reduit;
      reduit = false;
      appliquer(false);
    } else if (!actif && avantEdition !== null) {
      reduit = avantEdition;
      avantEdition = null;
      appliquer(false);
    }
  });
  // le profil du compte s'ouvre : le tiroir se referme
  document.addEventListener('menu-du-profil:ouvert', function () { if (tiroir) basculer(false); });
  // changement de taille : réduit comme au départ (tiroir fermé, ou l'état gardé sur grand écran)
  if (mq && mq.addEventListener) {
    mq.addEventListener('change', function () {
      reduit = sansMemoire() ? true : etat.reduit;
      appliquer(false);
    });
  }
  // retour arrière vers une page gardée en mémoire (bfcache) : le tiroir fermé
  window.addEventListener('pageshow', function (e) {
    if (e && e.persisted && tiroir) basculer(false);
  });

  appliquer(false);
  // le logo de l'en-tête au-dessus du milieu du menu latéral (R392) : le centre du menu, mesuré (ouvert, réduit, page large), dans `--logo-x` de l'en-tête ;
  // sous 56 rem (tiroir), rien : le logo reste à sa place
  var entete = document.querySelector('.site-header');
  function placerLeLogo() {
    if (!entete || !entete.style || typeof menu.getBoundingClientRect !== 'function') return;
    if (etroit()) { entete.style.removeProperty('--logo-x'); return; }
    var r = menu.getBoundingClientRect();
    entete.style.setProperty('--logo-x', Math.round(r.left + r.width / 2) + 'px');
  }
  placerLeLogo();
  if (window.ResizeObserver) new ResizeObserver(placerLeLogo).observe(menu);
  window.addEventListener('resize', placerLeLogo);
  // les animations ne commencent qu'après le premier affichage : le menu ne se referme pas sous les yeux au chargement
  var apres = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
  apres(function () { apres(function () { menu.setAttribute('data-anime', ''); }); });
})();
