(() => {
  const table = document.getElementById('donnees');
  const champ = document.getElementById('filtre');
  const compte = document.getElementById('compte');
  if (!table || !champ) return;
  const corps = table.tBodies[0];
  const lignes = [...corps.rows];
  const decalage = table.tHead.rows[0].cells[0].textContent === 'Page' ? 1 : 0;
  const plier = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const textes = lignes.map((tr) => plier([...tr.cells].slice(decalage).map((c) => c.textContent).join(' ')));
  const maj = () => {
    const q = plier(champ.value.trim());
    let n = 0;
    lignes.forEach((tr, i) => { const ok = !q || textes[i].includes(q); tr.hidden = !ok; if (ok) n += 1; });
    compte.textContent = `${n.toLocaleString('fr-FR')} / ${lignes.length.toLocaleString('fr-FR')} lignes`;
  };
  champ.addEventListener('input', maj);
  table.tHead.addEventListener('click', (e) => {
    const th = e.target.closest('th');
    if (!th || th.cellIndex < decalage) return;
    const i = th.cellIndex;
    const sens = th.dataset.sens === 'asc' ? 'desc' : 'asc';
    table.tHead.querySelectorAll('th').forEach((x) => { delete x.dataset.sens; });
    th.dataset.sens = sens;
    const val = (tr) => tr.cells[i].textContent.trim();
    const nombres = lignes.every((tr) => val(tr) === '' || !Number.isNaN(Number(val(tr))));
    lignes.sort((a, b) => {
      const x = val(a);
      const y = val(b);
      let c;
      if (nombres) c = x === y ? 0 : x === '' ? -1 : y === '' ? 1 : Number(x) - Number(y);
      else c = x.localeCompare(y, 'fr', { numeric: true });
      return sens === 'asc' ? c : -c;
    });
    lignes.forEach((tr) => corps.appendChild(tr));
  });
})();
