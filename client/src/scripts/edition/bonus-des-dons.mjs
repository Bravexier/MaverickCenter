// Les bonus chiffrés des dons en mode modification (décision R502), côté DOM, commun à la page d'une classe (classes.mjs) et à celle d'une race (races.mjs) : sous
// chaque don, un bloc « Bonus comptés par la fiche » où l'on change, ajoute et retire ses bonus. Rien ne part avant « Enregistrer » : l'extension de la page
// contrôle les blocs (`refus`) et joint leurs opérations à celles des champs du don, dans le même lot (`operations`).
// Le HTML, la lecture d'une saisie, les refus et les opérations sont dans src/lib/don-bonus-edition.mjs (pur).
import {
  CHAMPS_SELON_LA_CIBLE, champsMontres, choixAdmis, clairDeLaLigne, enClair, htmlDUnBonus, htmlDuBloc, operationsDesBonus, refusDesBonus, saisieDuBonus,
} from '../../lib/don-bonus-edition.mjs';

let dons = []; // les dons de la page en modification : { nom, colonne, id, bloc, lignes }
let listes = {}; // les familles d'armes, les postures et les types de dégâts que le formulaire propose (serveur/edition.mjs#listes)

const elementDe = (html) => {
  const gabarit = document.createElement('template');
  gabarit.innerHTML = html;
  return gabarit.content.firstElementChild;
};
const champsDe = (ligne) => [...ligne.el.querySelectorAll('[data-colonne]')];

/** Une ligne du formulaire : son bonus de la base (null s'il est ajouté) et ce que disent ses champs au moment où on la lit. */
const ligneDe = (avant, el) => ({
  avant,
  el,
  retire: false,
  get saisie() {
    return Object.fromEntries(champsDe(this).map((c) => [c.dataset.colonne, c.value]));
  },
});

/** Montre les champs que la cible choisie demande, marque ceux qui ont changé et refait la phrase en clair. */
function rafraichir(ligne) {
  const { avant, el, retire } = ligne;
  const { cible } = ligne.saisie;
  // un choix que la nouvelle cible n'admet pas ne se propose plus, et ne reste pas choisi
  for (const colonne of ['condition', 'mesure']) {
    const liste = el.querySelector(`[data-colonne="${colonne}"]`);
    const admis = choixAdmis(colonne, cible);
    for (const option of liste.options) option.hidden = option.disabled = Boolean(option.value) && !admis.includes(option.value);
    if (liste.value && !admis.includes(liste.value)) liste.value = '';
  }
  const { saisie } = ligne;
  const montres = champsMontres(cible);
  for (const champ of CHAMPS_SELON_LA_CIBLE) el.querySelector(`[data-champ="${champ}"]`).hidden = !montres[champ];
  el.querySelector('[data-champ="valeur"] .ed-libelle').textContent = montres.valeur;
  const enBase = saisieDuBonus(avant);
  for (const c of champsDe(ligne)) c.classList.toggle('ed-modifiee', c.value !== enBase[c.dataset.colonne]);
  const { texte, complet } = clairDeLaLigne(ligne, listes);
  const clair = el.querySelector('.ed-bonus__clair');
  clair.textContent = texte;
  clair.classList.toggle('ed-bonus__clair--incomplet', !complet);
  clair.classList.toggle('ed-supprime', retire);
  el.querySelector('.ed-bonus__champs').hidden = retire;
  const bouton = el.querySelector('.ed-bonus__retirer');
  bouton.textContent = retire ? 'Sera retiré — annuler' : 'Retirer';
  bouton.setAttribute('aria-pressed', String(retire));
}

/** Les gestes d'un bloc. Le titre et la règle ne se montrent qu'avec un bonus : un don sans bonus n'a que son bouton d'ajout. */
function brancher(ed, don) {
  const { bloc, lignes } = don;
  const tete = bloc.querySelector('.ed-bonus__tete');
  const ligneSous = (el) => lignes.find((l) => l.el.contains(el));

  const oublierLeRefus = () => {
    for (const c of bloc.querySelectorAll('.ed-invalide')) {
      c.classList.remove('ed-invalide');
      c.removeAttribute('aria-invalid');
    }
  };

  bloc.addEventListener('input', (e) => {
    oublierLeRefus();
    rafraichir(ligneSous(e.target));
    ed.marquerModifie();
  });

  bloc.addEventListener('click', (e) => {
    if (e.target.closest('.ed-bonus__ajouter')) {
      const ligne = ligneDe(null, elementDe(htmlDUnBonus(null, { colonne: don.colonne, listes })));
      lignes.push(ligne);
      bloc.querySelector('.ed-bonus__liste').append(ligne.el);
      tete.hidden = false;
      champsDe(ligne)[0].focus({ preventScroll: true });
      ligne.el.scrollIntoView({ block: 'nearest' }); // entier s'il tient dans l'écran, au-dessus des boutons flottants (sa marge de défilement)
    } else if (e.target.closest('.ed-bonus__retirer')) {
      const ligne = ligneSous(e.target);
      oublierLeRefus();
      if (ligne.avant) {
        ligne.retire = !ligne.retire;
        rafraichir(ligne);
        ligne.el.scrollIntoView({ block: 'nearest' }); // les champs se replient au-dessus du bouton, qui sortirait de l'écran
        ed.marquerModifie();
        return;
      }
      lignes.splice(lignes.indexOf(ligne), 1);
      ligne.el.remove();
      tete.hidden = !lignes.length;
      bloc.querySelector('.ed-bonus__ajouter').focus();
    }
  });

  // les frappes et les clics restent dans le bloc (raccourcis du site, ouverture d'un don), sauf Ctrl+S, qui enregistre
  for (const type of ['click', 'keydown', 'keyup', 'pointerdown']) {
    bloc.addEventListener(type, (e) => {
      if (!((e.ctrlKey || e.metaKey) && e.key === 's')) e.stopPropagation();
    });
  }
}

/** Les dons de la page, ceux que le lot supprime (`partis`, leurs ids) marqués : leurs bonus partent avec eux. */
const donsDuLot = (partis) => dons.map((d) => ({ ...d, supprime: partis.has(d.id) }));

export const bonusDesDons = {
  /**
   * Pose un bloc sous chaque don de la page qui porte des bonus ou peut en recevoir (un passif : R128).
   * @param {{ el: Element, nom: string, colonne: string, id: string, bonus: object[], passif?: boolean }[]} donsDeLaPage  `el` : le don dans la page ; `colonne` :
   *   celle de don_bonus qui le cite (capacite_id, entree_id, race_don_id) ; `bonus` : ses lignes de la base ; `passif` : vrai par défaut
   */
  poser(ed, donsDeLaPage) {
    this.retirer();
    listes = ed.listes;
    dons = donsDeLaPage.filter(({ bonus, passif = true }) => passif || bonus.length).map(({ el, nom, colonne, id, bonus, passif }) => {
      const bloc = elementDe(htmlDuBloc({ nom, colonne, bonus, passif }, listes));
      const elements = [...bloc.querySelectorAll('.ed-bonus__ligne')];
      const don = { nom, colonne, id, bloc, lignes: bonus.map((b, i) => ligneDe(b, elements[i])) };
      brancher(ed, don);
      el.append(bloc);
      return don;
    });
  },

  /** Ce qui empêche d'enregistrer, le don nommé, ou null ; le champ à reprendre est marqué et prend le focus. */
  refus(partis = new Set()) {
    const refus = refusDesBonus(donsDuLot(partis));
    if (!refus) return null;
    const champ = champsDe(refus.ligne).find((c) => c.dataset.colonne === refus.champ);
    // un don d'une autre spécialité est dans un onglet fermé : components/Onglets.astro l'ouvre
    champ.closest('[id]')?.dispatchEvent(new CustomEvent('onglets:ouvrir', { bubbles: true }));
    champ.classList.add('ed-invalide');
    champ.setAttribute('aria-invalid', 'true');
    champ.focus({ preventScroll: true });
    champ.scrollIntoView({ block: 'start' }); // au tiers de l'écran (sa marge de défilement) : l'annonce et les boutons flottants sont en bas
    return refus.message;
  },

  operations: (partis = new Set()) => operationsDesBonus(donsDuLot(partis)),

  /** Un 409 sur un bonus (changé entre-temps) : sa ligne actuelle devient la référence (`avant`) ; ce qui a été saisi reste, à vérifier, le reste la suit. */
  conflit(e) {
    if (e.corps?.table !== 'don_bonus') return null;
    const don = dons.find((d) => d.lignes.some((l) => l.avant?.id === e.corps.cle?.id));
    if (!don) return null;
    const ligne = don.lignes.find((l) => l.avant?.id === e.corps.cle.id);
    const [ancien, actuel] = [ligne.avant, e.corps.ligne].map(saisieDuBonus);
    for (const c of champsDe(ligne)) if (c.value === ancien[c.dataset.colonne]) c.value = actuel[c.dataset.colonne];
    ligne.avant = e.corps.ligne;
    rafraichir(ligne);
    return `Un bonus de « ${don.nom} » a changé entre-temps (autre onglet ou autre personne) : il est maintenant « ${enClair(ligne.avant, listes)} ». Ce que vous avez saisi est resté ; vérifiez-le, puis enregistrez de nouveau pour le garder.`;
  },

  /**
   * Un bonus changé ici, retiré ailleurs : sa ligne devient un ajout, la saisie restant ; le don est nommé et la page dit quoi faire. Sinon null.
   * (Retirer un bonus déjà retiré n'est pas un refus : le service n'a rien à faire.)
   */
  refusDuService(e) {
    if (e.statut !== 404 || e.corps?.table !== 'don_bonus') return null;
    const don = dons.find((d) => d.lignes.some((l) => l.avant?.id === e.corps.cle?.id));
    if (!don) return null;
    const ligne = don.lignes.find((l) => l.avant?.id === e.corps.cle.id);
    ligne.avant = null;
    rafraichir(ligne);
    const champ = champsDe(ligne)[0];
    champ.closest('[id]')?.dispatchEvent(new CustomEvent('onglets:ouvrir', { bubbles: true }));
    champ.focus({ preventScroll: true });
    ligne.el.scrollIntoView({ block: 'nearest' });
    return `Non enregistré : un bonus de « ${don.nom} » a été retiré entre-temps (autre onglet ou autre personne). Ce que vous avez saisi est resté : enregistrez de nouveau pour le remettre, ou cliquez « Retirer » sur sa ligne pour le laisser retiré.`;
  },

  /** Retire les blocs : la page de lecture n'en garde rien. */
  retirer() {
    for (const { bloc } of dons) bloc.remove();
    dons = [];
  },
};
