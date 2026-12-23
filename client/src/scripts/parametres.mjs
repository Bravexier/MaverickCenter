// Page Paramètres (pages/parametres.astro ; site de dev seulement, Créateurs) : lit GET <base>api/parametres/, construit un champ par réglage (nom, bornes, défaut et
// aide viennent du service) et envoie POST { valeurs } avec les seuls réglages changés. Aucun module de lib : script de page autonome.
const racine = document.querySelector('[data-parametres]');
if (racine) demarrer();

async function demarrer() {
  const api = racine.dataset.api;
  const etat = racine.querySelector('[data-parametres-etat]');
  const note = racine.querySelector('[data-parametres-note]');
  const formulaire = racine.querySelector('[data-parametres-formulaire]');
  const champs = racine.querySelector('[data-parametres-champs]');
  const trace = racine.querySelector('[data-parametres-trace]');
  const dire = (texte, erreur = false) => {
    etat.textContent = texte;
    etat.classList.toggle('parametres__erreur', erreur);
  };
  let reglages = [];

  const afficher = (d) => {
    reglages = d.reglages;
    champs.replaceChildren(...reglages.map((r) => {
      const bloc = document.createElement('div');
      bloc.className = 'parametres__champ';
      const label = document.createElement('label');
      label.htmlFor = `parametre-${r.nom}`;
      label.textContent = r.libelle;
      const saisie = document.createElement('input');
      saisie.type = 'number';
      saisie.id = `parametre-${r.nom}`;
      saisie.name = r.nom;
      saisie.min = String(r.min);
      saisie.max = String(r.max);
      saisie.step = '1';
      saisie.value = String(r.valeur);
      const aide = document.createElement('p');
      aide.className = 'parametres__aide';
      aide.textContent = `${r.aide} (de ${r.min} à ${r.max} ${r.unite ?? ''}, défaut : ${r.defaut})`;
      bloc.append(label, document.createElement('br'), saisie, aide);
      return bloc;
    }));
    trace.textContent = d.modifie_le ? `Dernier changement : ${d.modifie_le}.` : 'Valeurs par défaut : aucun changement enregistré.';
    formulaire.hidden = !d.ecriture;
    note.hidden = false;
  };

  try {
    const r = await fetch(`${api}parametres/`, { headers: { Accept: 'application/json' }, cache: 'no-store', credentials: 'same-origin' });
    if (!r.ok) {
      dire(r.status === 403 || r.status === 401 ? 'Cette page est réservée aux Créateurs du site de dev.' : `Le service a refusé la lecture (${r.status}).`, true);
      return;
    }
    afficher(await r.json());
    dire('');
  } catch {
    dire('Le service ne répond pas.', true);
    return;
  }

  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    const valeurs = {};
    for (const r of reglages) {
      const saisie = formulaire.elements[r.nom];
      const n = saisie.value.trim() === '' ? NaN : Number(saisie.value);
      if (n !== r.valeur) valeurs[r.nom] = n;
    }
    if (!Object.keys(valeurs).length) return dire('Rien n’a changé.');
    try {
      const r = await fetch(`${api}parametres/`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ valeurs }),
      });
      const corps = await r.json().catch(() => ({}));
      if (!r.ok) return dire(corps.erreur ?? `Le service a refusé le changement (${r.status}).`, true);
      afficher(corps);
      dire('Enregistré : la production applique ces réglages aussitôt.');
    } catch {
      dire('Le service ne répond pas.', true);
    }
  });
}
