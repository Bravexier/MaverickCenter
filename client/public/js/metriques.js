(function () {
  var s = document.currentScript, adresse = s && s.getAttribute('data-metriques-page'), page = s && s.getAttribute('data-metriques-chemin');
  var perf = typeof performance === 'object' ? performance : null, nav = navigator;
  if (!adresse || !page || !perf || !perf.getEntriesByType || !nav.sendBeacon) return;
  var lcp, parti = false, charge = false, minuterie = 0;
  try {
    new PerformanceObserver(function (liste) {
      var e = liste.getEntries(), d = e[e.length - 1];
      if (d) lcp = d.renderTime || d.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch (e) {}
  function ms(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? Math.min(Math.round(v * 100) / 100, 120000) : undefined; }
  function envoyer() {
    if (parti) return;
    var n = perf.getEntriesByType('navigation')[0];
    if (!n) return;
    parti = true;
    clearTimeout(minuterie);
    try {
      nav.sendBeacon(adresse, JSON.stringify({ page: page.slice(0, 200), ttfb_ms: ms(n.responseStart), dom_ms: ms(n.domContentLoadedEventEnd), charge_ms: ms(n.loadEventEnd), lcp_ms: ms(lcp) }));
    } catch (e) {}
  }
  // chargée en arrière-plan : la balise part aussitôt la fin du chargement notée (loadEventEnd n'est posé qu'après les écouteurs de « load »)
  function apresLeChargement() { charge = true; minuterie = setTimeout(envoyer, document.visibilityState === 'hidden' ? 0 : 5000); }
  if (document.readyState === 'complete') apresLeChargement(); else addEventListener('load', apresLeChargement);
  addEventListener('pagehide', envoyer);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && charge) envoyer(); });
})();
