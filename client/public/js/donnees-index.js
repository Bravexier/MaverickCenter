(() => {
  const champ = document.getElementById('filtre-tables');
  if (!champ) return;
  const plier = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const lignes = [...document.querySelectorAll('.donnees-tables li')];
  const textes = lignes.map((li) => plier(li.textContent));
  champ.addEventListener('input', () => {
    const q = plier(champ.value.trim());
    lignes.forEach((li, i) => { li.hidden = !!q && !textes[i].includes(q); });
    document.querySelectorAll('.donnees-section').forEach((s) => { s.hidden = ![...s.querySelectorAll('li')].some((li) => !li.hidden); });
  });
})();
