// Les tableaux qui passent sur plusieurs rangs quand leur cadre est trop étroit (`.table-donnees--rangs`, styles/global/tableaux.css, décision R494 ; le butin
// d'un monstre, R495 ; les sorts, R496) : leur page écrit la largeur qu'ils demandent (`--place`) pour son contenu du jour. Un nom ou un prix plus long, écrit depuis
// sur le site, peut en demander plus : le tableau qui déborde encore prend alors la sienne, et passe sur plusieurs rangs ; des sorts qui y sont déjà prennent leur
// forme la plus étroite, où un mot se coupe. Sans ce script, ou en mode modification, il défile, comme avant. Script classique sans import, posé par layouts/Base.astro.
(function () {
  if (!window.ResizeObserver || !document.fonts) return;
  var tables = document.querySelectorAll('.table-donnees--rangs, .bbutin, .sorts');
  var prevu = false;
  function demander(conteneur, variable, largeur) {
    conteneur.style.setProperty(variable, largeur + 'rem');
    // Chrome ne rejuge une requête de conteneur que si la largeur ou le type du conteneur change
    conteneur.style.containerType = 'normal';
    void conteneur.offsetWidth;
    conteneur.style.containerType = '';
  }
  function regler() {
    prevu = false;
    if (document.body.classList.contains('ed-mode')) return;
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    tables.forEach(function (table) {
      var cadre = table.parentElement;
      if (cadre.scrollWidth <= cadre.clientWidth) return;
      var forme = getComputedStyle(table).display;
      var enveloppe = table.closest('.tableau-enveloppe') || cadre; // un cadre à la largeur de son tableau n'est pas le conteneur
      if (forme === 'table') demander(enveloppe, '--place', (enveloppe.clientWidth + cadre.scrollWidth - cadre.clientWidth + 1) / rem);
      else if (forme === 'grid' && table.matches('.sorts')) demander(table.closest('.npm'), '--place-rangs', 999);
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
