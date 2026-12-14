async (page) => {
  // Capture la planche des quinze écus (out/_ecus.html, fabriquée par controles/planche-ecus.mjs) dans out/captures/ :
  // les quinze en grand (300 px par écu), puis les deux rangées aux tailles de la maquette.
  const dossier = 'C:/Git/MaverickCenter/.claude/worktrees/identite-visuelle/maquettes-identite/out/captures/';
  await page.setViewportSize({ width: 1800, height: 1300 });
  await page.goto('http://localhost:4599/_ecus.html?planche=' + Date.now());
  await page.locator('.petit').first().screenshot({ path: dossier + 'f-symboles-petits.png', type: 'png' });
  await page.evaluate(() => { document.querySelector('.grand').style.zoom = '1.5'; });
  await page.locator('.grand').screenshot({ path: dossier + 'f-symboles-quinze-ecus.png', type: 'png' });
  return 'ok';
}
