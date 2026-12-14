async (page) => {
  // C et D doivent être identiques, élément par élément, au fichier du premier tour (déjà envoyé au chef).
  const base = 'http://localhost:4599/portable/';
  const props = ['color', 'backgroundColor', 'backgroundImage', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopColor', 'borderLeftColor', 'borderRadius',
    'boxShadow', 'clipPath', 'display', 'position', 'opacity', 'textAlign', 'textDecorationLine', 'filter', 'transform', 'zIndex', 'stroke', 'fill', 'strokeWidth'];
  const releve = async (fichier, largeur) => {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.goto(base + fichier + '?inchange=' + largeur);
    await page.evaluate(() => document.fonts.ready);
    const vues = {};
    for (const id of ['blason', 'braise']) for (const p of ['accueil', 'magie', 'gabarits']) {
      vues[id + '-' + p] = await page.evaluate(([id, p, props]) => {
        document.getElementById('i-' + id).checked = true;
        document.getElementById('e-' + p).checked = true;
        const site = document.querySelector('.vue--' + id + '-' + p + ' .site');
        const o = site.getBoundingClientRect();
        const lignes = [];
        for (const el of [site, ...site.querySelectorAll('*')]) {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el), a = getComputedStyle(el, '::before'), b = getComputedStyle(el, '::after');
          lignes.push([el.tagName, el.getAttribute('class') || '', Math.round(r.left - o.left), Math.round(r.top - o.top), Math.round(r.width), Math.round(r.height),
            ...props.map((k) => s[k]),
            a.content, a.backgroundColor, a.backgroundImage, a.width, a.height, a.clipPath, a.boxShadow,
            b.content, b.backgroundColor, b.backgroundImage, b.width, b.height, b.clipPath, b.boxShadow].join(' | '));
        }
        return lignes;
      }, [id, p, props]);
    }
    return vues;
  };
  let compares = 0;
  const ecarts = [];
  for (const largeur of [1360, 390]) {
    const apres = await releve('maquette-maverick-center-tour-2.html', largeur);
    const avant = await releve('maquette-maverick-center.html', largeur);
    for (const cle of Object.keys(apres)) {
      const x = apres[cle], y = avant[cle];
      if (x.length !== y.length) { ecarts.push(largeur + ' · ' + cle + ' · nombre d’éléments ' + y.length + ' → ' + x.length); continue; }
      x.forEach((ligne, i) => { compares += 1; if (ligne !== y[i]) ecarts.push(largeur + ' · ' + cle + ' · ' + y[i].slice(0, 90) + '  ≠  ' + ligne.slice(0, 90)); });
    }
  }
  return { compares, ecarts: ecarts.length, liste: ecarts.slice(0, 20) };
}
