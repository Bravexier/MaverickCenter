// ← et → : événement précédent ou suivant (les chevrons), sauf pendant une saisie ou avec une touche de modification. ↑ et ↓ gardent leur rôle :
// faire défiler la page ou la frise. Plus de glissement du doigt (réponse du propriétaire du 2026-10-22 : « Supprime juste le swipe. ») : sur un
// écran tactile, les chevrons ; le retour arrière du navigateur au glissement horizontal est empêché pour tout le site (styles/global/base.css).
document.addEventListener('keydown', function (e) {
  var sens = { ArrowLeft: '[data-chrono-precedent]', ArrowRight: '[data-chrono-suivant]' }[e.key];
  if (!sens || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (document.documentElement.classList.contains('frise-ouverte')) return; // tiroir ouvert (téléphone) : la page derrière est inerte
  var cible = e.target;
  if (cible && cible.closest && cible.closest('input, textarea, select, [contenteditable]')) return;
  var lien = document.querySelector(sens);
  if (lien) location.href = lien.href;
});
