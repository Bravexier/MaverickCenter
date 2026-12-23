(function () {
  var zone = document.querySelector('[data-compte]');
  var panneau = zone && zone.querySelector('.site-compte__panneau');
  if (!panneau) return;
  function ouvert() { return !panneau.hidden; }
  function declencheur() {
    var l = zone.querySelectorAll('[data-profil-ouvrir]');
    for (var i = 0; i < l.length; i++) if (!l[i].hidden) return l[i];
    return null;
  }
  function basculer(oui, rendreLeFocus) {
    panneau.hidden = !oui;
    Array.prototype.forEach.call(zone.querySelectorAll('[data-profil-ouvrir]'), function (d) { d.setAttribute('aria-expanded', oui ? 'true' : 'false'); });
    if (oui) document.dispatchEvent(new Event('menu-du-profil:ouvert'));
    else if (rendreLeFocus) { var d = declencheur(); if (d && d.focus) d.focus(); }
  }
  zone.addEventListener('click', function (e) {
    var cible = e.target && e.target.closest ? e.target : null;
    if (!cible) return;
    var d = cible.closest('[data-profil-ouvrir]');
    if (d && zone.contains(d)) basculer(!ouvert(), true);
    else if (ouvert() && cible.closest('a[href]')) basculer(false, false);
  });
  document.addEventListener('click', function (e) {
    if (ouvert() && e.target && !zone.contains(e.target)) basculer(false, false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ouvert()) basculer(false, true);
  });
  zone.addEventListener('focusout', function (e) {
    if (ouvert() && e.relatedTarget && !zone.contains(e.relatedTarget)) basculer(false, false);
  });
  // le tiroir du menu latéral s'ouvre : le menu du profil se referme
  document.addEventListener('menu-du-site:tiroir-ouvert', function () { if (ouvert()) basculer(false, false); });
})();
