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
  var etat = { reduit: false, replie: [], ouvert: [] };
  // le visiteur a-t-il choisi une rubrique lui-même ? (alors le niveau connu ne la change plus que si elle est devenue cachée)
  var choisie = false;

  // le stockage du navigateur, quand il existe et répond
  function lire() {
    try {
      var brut = JSON.parse(window.localStorage.getItem(CLE) || 'null');
      if (brut && typeof brut === 'object') {
        etat.reduit = brut.reduit === true;
        if (Array.isArray(brut.replie)) etat.replie = brut.replie.filter(function (c) { return typeof c === 'string'; });
        if (Array.isArray(brut.ouvert)) etat.ouvert = brut.ouvert.filter(function (c) { return typeof c === 'string'; });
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
  function contient(c) { var g = groupe(c); return !!g && g.hasAttribute('data-contient-la-page'); }
  function repliAuDepart(c) { var g = groupe(c); return !!g && g.hasAttribute('data-ferme-au-depart'); }
  // une entrée qui contient la page est ouverte d'office
  var replie = etat.replie.filter(function (c) { return !contient(c); });
  var ouvert = etat.ouvert.slice();
  // l'entrée `c` est-elle repliée ? ce que le visiteur a choisi, sinon son état au départ (repliée, sauf si la page courante est dedans)
  function ferme(c) {
    if (replie.indexOf(c) >= 0) return true;
    if (ouvert.indexOf(c) >= 0) return false;
    return repliAuDepart(c) && !contient(c);
  }
  function basculerLEntree(c) {
    var etaitFermee = ferme(c);
    var r = replie.indexOf(c);
    if (r >= 0) replie.splice(r, 1);
    var o = ouvert.indexOf(c);
    if (o >= 0) ouvert.splice(o, 1);
    // ce qui s'écarte de l'état au départ se garde ; le reste est l'état par défaut
    var depart = repliAuDepart(c) && !contient(c);
    if (etaitFermee && depart) ouvert.push(c);
    if (!etaitFermee && !depart) replie.push(c);
  }
  // un groupe d'accordéon (`data-accordeon="<nom>"`, posé au build par lib/menu-rendu.mjs : les catégories de classes, R321 (6)) : un seul est ouvert à la fois, ouvrir
  // l'un referme ses sœurs (et le choix s'enregistre comme tout autre : une sœur refermée est repliée). Au chargement, jamais deux ouverts : celui qui contient la page
  // l'emporte, sinon le premier ouvert.
  function accordeon(c) { var g = groupe(c); return g ? g.getAttribute('data-accordeon') : null; }
  function soeurs(c) {
    var nom = accordeon(c);
    var liste = [];
    if (!nom) return liste;
    Array.prototype.forEach.call(groupes, function (b) {
      var o = b.getAttribute('data-menu-replier');
      if (o !== c && accordeon(o) === nom) liste.push(o);
    });
    return liste;
  }
  function unSeulOuvert() {
    var vus = {};
    Array.prototype.forEach.call(groupes, function (b) {
      var c = b.getAttribute('data-menu-replier');
      var nom = accordeon(c);
      if (!nom || vus[nom] === true) return;
      var ouverts = [c].concat(soeurs(c)).filter(function (o) { return !ferme(o); });
      vus[nom] = true;
      var gagnante = ouverts.filter(contient)[0] || ouverts[0];
      ouverts.forEach(function (o) { if (o !== gagnante) basculerLEntree(o); });
    });
  }
  unSeulOuvert();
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
    etat.replie = replie.slice();
    etat.ouvert = ouvert.slice();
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
      var ouvre = ferme(c);
      basculerLEntree(c);
      if (ouvre) soeurs(c).forEach(function (o) { if (!ferme(o)) basculerLEntree(o); });
      appliquer(false);
      garder();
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
