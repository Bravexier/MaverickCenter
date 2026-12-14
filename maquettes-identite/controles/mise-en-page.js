async (page) => {
  // Contrôle de mise en page du fichier du deuxième tour : 10 largeurs × 4 pistes × 3 pages (servir out/ sur le port 4599).
  // Témoin : le même contrôle sur maquette-maverick-center.html (premier tour), pistes blason et braise, doit trouver 5 défauts à 1024 px.
  // Un autre fichier ou d'autres pistes : écrire out/_controle.json, { "fichier": "…html", "pistes": ["ecus"] } (absent : le deuxième tour).
  const reglage = await page.request.get('http://localhost:4599/_controle.json').then((r) => (r.ok() ? r.json() : {}), () => ({}));
  const url = `http://localhost:4599/portable/${reglage.fichier ?? 'maquette-maverick-center-tour-2.html'}?controle=${Date.now()}`;
  const largeurs = [360, 390, 600, 862, 960, 1024, 1180, 1181, 1360, 1920];
  const ids = reglage.pistes ?? ['nuit', 'ecus', 'blason', 'braise'];
  const pages = ['accueil', 'magie', 'gabarits'];
  const defauts = [];
  let vues = 0;
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  for (const l of largeurs) {
    await page.setViewportSize({ width: l, height: 900 });
    for (const id of ids) for (const p of pages) {
      const trouve = await page.evaluate(([id, p]) => {
        document.getElementById('i-' + id).checked = true;
        document.getElementById('e-' + p).checked = true;
        const out = [];
        const visibles = [...document.querySelectorAll('.vue')].filter((v) => getComputedStyle(v).display !== 'none');
        if (visibles.length !== 1) { out.push('vues visibles : ' + visibles.length); return out; }
        const vue = visibles[0];
        if (!vue.classList.contains('vue--' + id + '-' + p)) out.push('mauvaise vue affichée');
        const W = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth > W) out.push('débordement horizontal : ' + document.documentElement.scrollWidth + ' > ' + W);
        const dansBoite = (el) => {
          for (let a = el.parentElement; a && a !== vue; a = a.parentElement) {
            const s = getComputedStyle(a);
            if (/(auto|scroll)/.test(s.overflowX) && a.scrollWidth > a.clientWidth) return true;
          }
          return false;
        };
        const nom = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
        for (const el of vue.querySelectorAll('*')) {
          if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if ((r.right > W + 1 || r.left < -1) && !dansBoite(el)) out.push('hors écran : ' + nom(el) + ' ' + Math.round(r.left) + '→' + Math.round(r.right));
          if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' && !el.closest('.armorial') && !dansBoite(el))
            out.push('texte plus large que sa boîte : ' + nom(el) + ' « ' + el.textContent.trim().slice(0, 28) + ' »');
        }
        const boite = (s) => { const e = vue.querySelector(s); return e ? e.getBoundingClientRect() : null; };
        const chev = (a, b) => a && b && a.width && b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const rub = [...vue.querySelectorAll('.rubrique')].map((e) => e.getBoundingClientRect());
        const bouton = boite('.compte .bouton');
        const logo = boite('.marque img');
        const menu = boite('.menu');
        const premier = boite('.page > *');
        rub.forEach((r, i) => {
          if (chev(r, bouton)) out.push('bannière ' + (i + 1) + ' sous le bouton de connexion');
          if (chev(r, logo)) out.push('bannière ' + (i + 1) + ' sur le logo');
          if (chev(r, menu)) out.push('bannière ' + (i + 1) + ' sur le menu');
          if (chev(r, premier)) out.push('bannière ' + (i + 1) + ' sur la page');
          rub.forEach((q, j) => { if (j > i && chev(r, q)) out.push('bannières ' + (i + 1) + ' et ' + (j + 1) + ' se chevauchent'); });
        });
        if (chev(logo, bouton)) out.push('logo sous le bouton');
        if (chev(logo, menu)) out.push('logo sur le menu');
        if (chev(logo, premier)) out.push('logo sur la page');
        const rectsTexte = (el) => {
          const res = [];
          const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode()) {
            if (!n.textContent.trim()) continue;
            const g = document.createRange(); g.selectNodeContents(n);
            res.push(...g.getClientRects());
          }
          return res;
        };
        const etiquettes = [...vue.querySelectorAll('.armorial a')].map(rectsTexte);
        etiquettes.forEach((a, i) => etiquettes.forEach((b, j) => {
          if (j > i && a.some((x) => b.some((y) => chev(x, y)))) out.push('étiquettes d’armorial ' + (i + 1) + ' et ' + (j + 1) + ' se touchent');
        }));
        const texte = vue.querySelector('.hero__texte'), visuel = vue.querySelector('.hero__visuel');
        if (texte && visuel) {
          const vis = [visuel, ...visuel.querySelectorAll('*')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
          if (rectsTexte(texte).some((t) => vis.some((v) => chev(t, v)))) out.push('le visuel de l’accueil recouvre le texte');
        }
        return out;
      }, [id, p]);
      vues += 1;
      for (const d of trouve) defauts.push(l + ' px · ' + id + ' · ' + p + ' · ' + d);
    }
  }
  return { vues, defauts: defauts.length, liste: defauts.slice(0, 60) };
}
