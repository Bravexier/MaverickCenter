// Les tableaux qui passent sur plusieurs rangs quand leur cadre est trop étroit (`.table-donnees--rangs`, styles/global/tableaux.css, décision R494 ; le butin
// d'un monstre, R495) : leur page écrit la largeur qu'ils demandent (`--place`) pour son contenu du jour. Un nom ou un prix plus long, écrit depuis sur le site,
// peut en demander plus : le tableau qui déborde encore prend alors la sienne, et passe sur plusieurs rangs. Sans ce script, ou en mode modification, il défile,
// comme avant. Script classique sans import, posé par layouts/Base.astro.
(function () {
  if (!window.ResizeObserver || !document.fonts) return;
  var tables = document.querySelectorAll('.table-donnees--rangs, .bbutin');
  var prevu = false;
  function regler() {
    prevu = false;
    if (document.body.classList.contains('ed-mode')) return;
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    tables.forEach(function (table) {
      var cadre = table.parentElement;
      if (cadre.scrollWidth <= cadre.clientWidth || getComputedStyle(table).display !== 'table') return;
      cadre.style.setProperty('--place', (cadre.scrollWidth + 1) / rem + 'rem');
      // Chrome ne rejuge une requête de conteneur que si la largeur ou le type du conteneur change
      cadre.style.containerType = 'normal';
      void cadre.offsetWidth;
      cadre.style.containerType = '';
    });
  }
  var observateur = new ResizeObserver(function () {
    if (prevu) return;
    prevu = true;
    // une police encore en chargement fausserait la mesure
    document.fonts.ready.then(function () { requestAnimationFrame(regler); });
  });
  tables.forEach(function (table) { observateur.observe(table); observateur.observe(table.parentElement); });
})();
