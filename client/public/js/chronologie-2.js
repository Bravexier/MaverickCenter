// Les chevrons (et ← →, « Commencer ») vont à l'événement précédent ou suivant VISIBLE dans la frise : celle-ci peut être
// filtrée par catégorie (script de Frise.astro, évènement « chronologie:frise-filtree ») ou complétée par le site de dev. Chaque chevron prend
// l'adresse de la ligne visée (qui porte déjà le filtre), son étiquette en infobulle (`title` : l'infobulle du site, components/Infobulles.astro) ;
// sans ligne visée, il est grisé (sans adresse ni `data-chrono-precedent` / `data-chrono-suivant`, que lit le clavier).
(function () {
  var frise = document.querySelector('[data-frise]');
  if (!frise) return;
  var chevrons = { precedent: document.querySelector('[data-chrono-chevron="precedent"]'), suivant: document.querySelector('[data-chrono-chevron="suivant"]') };
  var commencer = document.querySelector('[data-chrono-commencer]');
  function regler(sens, li, aucun) {
    var a = chevrons[sens];
    if (!a) return;
    var bord = a.querySelector('[data-chrono-bord]');
    if (li) {
      a.href = li.querySelector('.frise__lien').href;
      a.rel = sens === 'precedent' ? 'prev' : 'next';
      a.title = li.getAttribute('data-etiquette') || '';
      a.removeAttribute('role');
      a.removeAttribute('aria-disabled');
      a.setAttribute(sens === 'precedent' ? 'data-chrono-precedent' : 'data-chrono-suivant', '');
      if (bord) bord.textContent = sens === 'precedent' ? 'Précédent' : 'Suivant';
    } else {
      a.removeAttribute('href');
      a.removeAttribute('rel');
      a.title = '';
      a.setAttribute('role', 'link');
      a.setAttribute('aria-disabled', 'true');
      a.removeAttribute(sens === 'precedent' ? 'data-chrono-precedent' : 'data-chrono-suivant');
      if (bord) bord.textContent = aucun ? 'Précédent (aucun événement)' : sens === 'precedent' ? 'Précédent (premier événement)' : 'Suivant (dernier événement)';
    }
  }
  function suivre() {
    var visibles = Array.prototype.slice.call(frise.querySelectorAll('.frise__evenement')).filter(function (li) { return !li.hidden; });
    var actuel = frise.querySelector('[aria-current="page"]');
    var courant = actuel ? actuel.closest('.frise__evenement') : null;
    var i = courant ? visibles.indexOf(courant) : -1;
    if (courant) {
      regler('precedent', visibles[i - 1]);
      regler('suivant', visibles[i + 1]);
    } else {
      // /chronologie/ : rien avant ; « Suivant » et « Commencer » mènent au premier événement visible
      regler('precedent', null, true);
      regler('suivant', visibles[0]);
      if (commencer && visibles[0]) {
        commencer.href = visibles[0].querySelector('.frise__lien').href;
        var titre = commencer.querySelector('[data-chrono-commencer-titre]');
        var texte = visibles[0].querySelector('.frise__titre [data-ed-lecture]');
        if (titre && texte) titre.textContent = texte.textContent;
      }
    }
  }
  suivre();
  document.addEventListener('chronologie:frise-filtree', suivre);
})();
