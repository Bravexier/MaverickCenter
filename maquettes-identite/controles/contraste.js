async (page) => {
  // Contraste du texte. E (aplats) : chaque texte contre le premier fond opaque sous lui.
  // F : les pièces propres à F dont le fond est un dégradé (bannières, chef des cartes), contre l'arrêt le plus clair du dégradé.
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto('http://localhost:4599/portable/maquette-maverick-center-tour-2.html?contraste=4');
  await page.evaluate(() => document.fonts.ready);
  const sortie = {};
  for (const id of ['nuit', 'blason']) {
    sortie[id] = [];
    for (const p of ['accueil', 'magie', 'gabarits']) {
      const res = await page.evaluate(([id, p]) => {
        document.getElementById('i-' + id).checked = true;
        document.getElementById('e-' + p).checked = true;
        const site = document.querySelector('.vue--' + id + '-' + p + ' .site');
        const lire = (c) => { const m = c.match(/[\d.]+/g).map(Number); return c.startsWith('color(') ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; };
        const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const sur = (haut, bas) => [0, 1, 2].map((i) => haut[i] * haut[3] + bas[i] * (1 - haut[3])).concat(1);
        const fondDe = (el) => {
          const couches = [];
          for (let a = el; a; a = a.parentElement) { const c = lire(getComputedStyle(a).backgroundColor); if (c[3] > 0) couches.push(c); if (c[3] === 1) break; }
          let f = [255, 255, 255, 1];
          for (const c of couches.reverse()) f = sur(c, f);
          return f;
        };
        const vus = new Set(), out = [];
        const w = document.createTreeWalker(site, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const el = n.parentElement;
          if (!n.textContent.trim() || vus.has(el) || el.closest('svg')) continue;
          vus.add(el);
          const r = el.getBoundingClientRect(); if (!r.width) continue;
          const s = getComputedStyle(el);
          let op = 1; for (let a = el; a && a !== site; a = a.parentElement) op *= Number(getComputedStyle(a).opacity);
          const fond = fondDe(el);
          const c = lire(s.color); c[3] *= op;
          const texte = sur(c, fond);
          const L1 = lum(texte), L2 = lum(fond);
          const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
          const taille = parseFloat(s.fontSize), gras = Number(s.fontWeight) >= 700;
          const seuil = taille >= 24 || (taille >= 18.66 && gras) ? 3 : 4.5;
          if (ratio < seuil) out.push(ratio.toFixed(2) + ' < ' + seuil + ' · ' + (el.getAttribute('class') || el.tagName) + ' · « ' + n.textContent.trim().slice(0, 26) + ' »');
        }
        return [...new Set(out)];
      }, [id, p]);
      sortie[id].push(...res.map((x) => p + ' · ' + x));
    }
  }
  // F : pièces à dégradé
  sortie.ecus = await page.evaluate(() => {
    document.getElementById('i-ecus').checked = true;
    document.getElementById('e-accueil').checked = true;
    const site = document.querySelector('.vue--ecus-accueil .site');
    const lire = (c) => { const m = c.match(/[\d.]+/g).map(Number); return c.startsWith('color(') ? [m[0] * 255, m[1] * 255, m[2] * 255] : [m[0], m[1], m[2]]; };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const resoudre = (el, expr) => { const t = document.createElement('i'); t.style.backgroundColor = expr; el.appendChild(t); const c = lire(getComputedStyle(t).backgroundColor); t.remove(); return c; };
    const clair = (c) => c.map((v) => v + (255 - v) * 0.09); // sous un trait de hachure
    const out = [];
    site.querySelectorAll('.rubrique').forEach((el, i) => {
      const texte = lire(getComputedStyle(el).color);
      const haut = el.hasAttribute('aria-current') ? resoudre(el, 'color-mix(in srgb,var(--c1) 80%,#FF7A1A)') : resoudre(el, 'var(--c1)');
      out.push('bannière ' + (i + 1) + (el.hasAttribute('aria-current') ? ' (courante)' : '') + ' : ' + ratio(texte, haut).toFixed(2) + ' ; sous hachure ' + ratio(texte, clair(haut)).toFixed(2));
      // la même, si elle était la bannière courante
      const courante = resoudre(el, 'color-mix(in srgb,var(--c1) 80%,#FF7A1A)');
      const texteCourant = i === 4 ? [26, 14, 5] : [255, 243, 228];
      out.push('  si courante : ' + ratio(texteCourant, courante).toFixed(2));
    });
    site.querySelectorAll('.carte__titre').forEach((el) => {
      const texte = lire(getComputedStyle(el).color);
      const haut = resoudre(el, 'color-mix(in srgb,var(--c) 52%,#1D1613)');
      out.push('chef de carte « ' + el.textContent.trim().slice(0, 22) + ' » : ' + ratio(texte, haut).toFixed(2) + ' ; sous hachure ' + ratio(texte, clair(haut)).toFixed(2));
    });
    const t2 = site.querySelector('.t2');
    out.push('flamme de titre : ' + ratio(lire(getComputedStyle(t2).color), [54, 38, 27]).toFixed(2));
    return out;
  });
  return sortie;
}
