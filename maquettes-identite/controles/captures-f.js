async (page) => {
  // Captures de la piste retenue (F) : les trois pages à 1360 et 390 px, dans out/captures/ (servir out/ sur le port 4599).
  const dossier = 'C:/Git/MaverickCenter/.claude/worktrees/identite-visuelle/maquettes-identite/out/captures/';
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto('http://localhost:4599/portable/maquette-maverick-center-F.html?captures=' + Date.now());
  await page.evaluate(() => document.fonts.ready);
  const faites = [];
  for (const [nom, largeur] of [['bureau', 1360], ['tel', 390]]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    for (const p of ['accueil', 'magie', 'gabarits']) {
      await page.evaluate((p) => { document.getElementById('e-' + p).checked = true; window.scrollTo(0, 0); }, p);
      const fichier = `f-icones-${nom}-${p}.jpeg`;
      await page.screenshot({ path: dossier + fichier, fullPage: true, type: 'jpeg', quality: 88 });
      faites.push(fichier);
    }
  }
  return faites;
}
