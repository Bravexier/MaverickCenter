(function () {
  var s = document.currentScript, api = s.getAttribute('data-maintenance-api'), page = s.getAttribute('data-maintenance-page'), parti = false;
  function verifier() {
    if (parti || document.hidden) return;
    fetch(api, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (m) {
        if (!m || m.active !== true || parti) return;
        parti = true;
        document.documentElement.setAttribute('data-maintenance', '');
        var entete = document.querySelector('.site-header__inner');
        if (entete) entete.inert = true;
        var lateral = document.querySelector('.menu-site');
        if (lateral) lateral.inert = true;
        location.replace(page + '?retour=' + encodeURIComponent(location.pathname + location.search + location.hash));
      })
      .catch(function () {});
  }
  verifier();
  setInterval(verifier, 30000);
  document.addEventListener('visibilitychange', verifier);
  addEventListener('pageshow', function (e) { if (e.persisted) { parti = false; verifier(); } });
})();
