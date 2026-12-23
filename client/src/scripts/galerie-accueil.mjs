// La galerie de l'accueil (R455 ; demande du propriétaire : « une des image alétoire avec son tag et qui défile doucement automatiquement ») : des images
// tirées par le service (GET /api/galerie/?hasard=12), l'une après l'autre. Markup : components/accueil/GalerieAccueil.astro. Aucun geste du doigt.
import { tagLong } from '../lib/galerie.mjs';
import { voisine } from '../lib/galerie-defilement.mjs';
import { badgeDuTag } from './tag-image.mjs';

const DUREE = 7000; // le temps qu'une image reste
const GLISSE = 1600; // le glissement de la feuille (1,5 s), puis l'ancienne image est retirée
const DELAI = 8000; // un service muet : la partie est cachée, comme s'il était en panne

const racine = document.querySelector('.accueil-galerie');
if (racine) monter(racine);

function monter(partie) {
  const { api, base } = partie.dataset;
  const cadre = partie.querySelector('.accueil-galerie__cadre');
  const scene = partie.querySelector('.accueil-galerie__scene');
  const legende = partie.querySelector('.accueil-galerie__legende');
  const commandes = partie.querySelector('.accueil-galerie__commandes');
  const pause = partie.querySelector('[data-geste="pause"]');

  let images = [];
  const enEchec = new Set();
  let courante = null; // { i, lien, mot } : l'image montrée
  let vise = 0; // la dernière image demandée : deux clics rapides avancent de deux
  let demande = 0; // seule la dernière demande s'affiche
  let enCours = false; // une image demandée n'est pas encore arrivée
  let minuteur;
  let retrait;
  let enPause = false;
  let survol = false;
  let focus = false;
  let vue = typeof IntersectionObserver === 'undefined';

  const reduit = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const peutDefiler = () => images.length - enEchec.size > 1 && !enPause && !survol && !focus && vue && !document.hidden && !reduit();

  function reprogrammer() {
    clearTimeout(minuteur);
    // pendant l'attente d'une image, aucun minuteur : le défilement remplacerait la demande
    if (courante && !enCours && peutDefiler()) minuteur = setTimeout(() => aller(1, false), DUREE);
  }

  function ajusterLesCommandes() {
    commandes.hidden = images.length - enEchec.size < 2;
    pause.hidden = reduit(); // rien ne défile alors
  }

  const creer = (nom, classe) => {
    const e = document.createElement(nom);
    e.className = classe;
    return e;
  };

  /** L'image et sa légende, hors de la page. */
  function preparer(image) {
    const adresse = (part) => `${api}galerie/${encodeURIComponent(image.id)}/${part}/?v=${image.empreinte}`;
    const texte = image.titre || tagLong(image.tag);
    const lien = creer('a', 'accueil-galerie__image');
    lien.setAttribute('href', `${base}galeries/?image=${encodeURIComponent(image.id)}`);
    const img = document.createElement('img');
    img.setAttribute('alt', texte);
    const { largeur, hauteur } = image;
    if (largeur && hauteur) {
      img.setAttribute('width', String(largeur));
      img.setAttribute('height', String(hauteur));
      if (image.vignette) {
        // la vignette tient dans 480 px ; `sizes` suit les hauteurs de la feuille (304 px, 272 px sur un téléphone)
        const petite = Math.round(largeur * Math.min(1, 480 / Math.max(largeur, hauteur)));
        const affichee = (haut) => Math.min(largeur, Math.round((haut * largeur) / hauteur));
        img.setAttribute('sizes', `(max-width: 720px) ${affichee(272)}px, ${affichee(304)}px`);
        if (petite < largeur) img.setAttribute('srcset', `${adresse('vignette')} ${petite}w, ${adresse('image')} ${largeur}w`);
      }
    }
    img.setAttribute('src', adresse('image'));
    lien.append(img);

    const mot = creer('div', 'accueil-galerie__mot');
    if (image.titre) {
      const titre = creer('p', 'accueil-galerie__titre');
      titre.textContent = image.titre;
      mot.append(titre);
    }
    mot.append(badgeDuTag(image.tag, { grand: true }));
    return { lien, img, mot };
  }

  const decoder = async (img) => {
    try {
      await img.decode?.();
      return true;
    } catch {
      return false;
    }
  };

  /** La nouvelle image prend la place de l'autre : en glissant, ou d'un coup avec « réduire les animations ». */
  function montrer(suivante, sens) {
    clearTimeout(retrait);
    // deux images au plus dans la page
    for (const e of [...scene.children, ...legende.children]) if (e !== courante?.lien && e !== courante?.mot) e.remove();
    const ancienne = courante;
    courante = suivante;
    const { lien, mot } = suivante;
    const glisse = ancienne && !reduit();
    if (glisse) for (const e of [lien, mot]) e.setAttribute('data-place', sens > 0 ? 'apres' : 'avant');
    else if (ancienne) for (const e of [ancienne.lien, ancienne.mot]) e.remove();
    scene.append(lien);
    legende.append(mot);
    if (!glisse) return reprogrammer();
    void lien.offsetWidth; // la position de départ est prise en compte avant le glissement
    for (const e of [lien, mot]) e.removeAttribute('data-place');
    for (const e of [ancienne.lien, ancienne.mot]) {
      e.setAttribute('data-place', sens > 0 ? 'avant' : 'apres');
      e.setAttribute('aria-hidden', 'true');
    }
    ancienne.lien.setAttribute('tabindex', '-1');
    clearTimeout(minuteur);
    retrait = setTimeout(() => {
      for (const e of [ancienne.lien, ancienne.mot]) e.remove();
      reprogrammer();
    }, GLISSE);
  }

  async function aller(sens, aLaMain) {
    clearTimeout(minuteur);
    const moi = ++demande;
    enCours = true;
    // la légende n'est annoncée que si l'on se sert des flèches
    legende.setAttribute('aria-live', aLaMain ? 'polite' : 'off');
    for (let i = voisine(vise, sens, images.length, enEchec); i !== null; i = voisine(i, sens, images.length, enEchec)) {
      vise = i;
      const suivante = preparer(images[i]);
      const lue = await decoder(suivante.img);
      if (moi !== demande) return;
      if (!lue) {
        enEchec.add(i);
        ajusterLesCommandes();
        continue;
      }
      if (i === courante.i || (!aLaMain && !peutDefiler())) break;
      enCours = false;
      return montrer({ ...suivante, i }, sens);
    }
    enCours = false;
    vise = courante.i;
    reprogrammer(); // la demande n'a rien changé : le défilement reprend
  }

  async function charger() {
    try {
      const reponse = await fetch(`${api}galerie/?hasard=12`, { signal: AbortSignal.timeout(DELAI) });
      if (reponse.ok) images = (await reponse.json()).images ?? [];
    } catch {
      images = [];
    }
    for (let i = 0; i < images.length; i += 1) {
      const premiere = preparer(images[i]);
      if (await decoder(premiere.img)) {
        vise = i;
        ajusterLesCommandes();
        return montrer({ ...premiere, i }, 1);
      }
      enEchec.add(i);
    }
    partie.hidden = true;
  }

  partie.querySelector('[data-geste="precedente"]').addEventListener('click', () => courante && aller(-1, true));
  partie.querySelector('[data-geste="suivante"]').addEventListener('click', () => courante && aller(1, true));
  pause.addEventListener('click', () => {
    enPause = !enPause;
    pause.setAttribute('aria-label', enPause ? 'Reprendre' : 'Pause');
    pause.dataset.enPause = String(enPause);
    reprogrammer();
  });

  const arreter = (oui) => {
    survol = oui;
    reprogrammer();
  };
  // au doigt, le survol ne finirait jamais
  cadre.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && arreter(true));
  cadre.addEventListener('pointerleave', () => arreter(false));
  // le focus du clavier seul : un bouton cliqué à la souris le garde, et le défilement ne reprendrait pas
  const auClavier = (cible) => {
    try {
      return cible.matches(':focus-visible');
    } catch {
      return true;
    }
  };
  cadre.addEventListener('focusin', (e) => {
    focus = auClavier(e.target);
    reprogrammer();
  });
  cadre.addEventListener('focusout', (e) => {
    if (e.relatedTarget && cadre.contains(e.relatedTarget)) return;
    focus = false;
    reprogrammer();
  });
  document.addEventListener('visibilitychange', reprogrammer);
  // une image manquée pendant une coupure du réseau est redemandée
  globalThis.addEventListener?.('online', () => {
    if (!courante) return;
    enEchec.clear();
    ajusterLesCommandes();
    reprogrammer();
  });

  if (typeof IntersectionObserver === 'undefined') {
    charger();
    return;
  }
  // rien n'est demandé avant que la partie approche de l'écran
  const approche = new IntersectionObserver((entrees) => {
    if (!entrees.some((e) => e.isIntersecting)) return;
    approche.disconnect();
    charger();
  }, { rootMargin: '300px' });
  approche.observe(partie);
  new IntersectionObserver((entrees) => {
    vue = entrees.at(-1).isIntersecting;
    reprogrammer();
  }).observe(partie);
}
