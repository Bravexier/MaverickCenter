// La biographie de la fiche (R476), en bas de l'onglet « Identité » : saisie mise en forme (contenteditable et barre d'outils), images, collage nettoyé et
// jauge « Page remplie ». Importé par scripts/fiche.mjs seul. Le texte enregistré est celui de lib/biographie.mjs ; la zone est dessinée nœud par nœud, et
// jamais un texte de fiche ne passe par innerHTML. Aucune couleur ici : styles/fiche/fiche.css.
import {
  BIOGRAPHIE_MAX, IMAGES_DE_BIOGRAPHIE_MAX, IMAGE_DE_BIOGRAPHIE_MAX, controlerBiographie, ecrireBiographie, lireBiographie, longueurDeBiographie,
  normaliserBiographie, referencesDesImages, sansImage,
} from '../lib/biographie.mjs';
import { blocsDeLArbre, blocsDuTexteBrut } from '../lib/biographie-arbre.mjs';
import { empreinte } from '../lib/portrait.mjs';
import { reduireImage } from './portrait.mjs';
import { formulaireDuTag } from './tag-image.mjs';

/** Les titres de la zone de saisie (h4, h5 : sous le titre h3 du cadre). */
const TITRES_DE_LA_ZONE = Object.freeze({ H1: 1, H2: 1, H3: 2, H4: 1, H5: 2, H6: 2 });
const BALISES = Object.freeze({ paragraphe: 'p', citation: 'blockquote', titre1: 'h4', titre2: 'h5', puces: 'ul', numeros: 'ol' });
const COMMANDES = Object.freeze({ gras: 'bold', italique: 'italic', souligne: 'underline' });

const el = (tag, attributs = {}, ...enfants) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attributs)) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...enfants.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
};

const IMAGE_PARTIE = 'Une image n’est plus sur cette fiche (retirée ou supprimée de la galerie) : elle a été retirée de la biographie. Pour la remettre, choisissez-la de nouveau avec « Image ».';

/**
 * @param {{ cadre: Element, source: (ref: string) => string, surChange: (texte: string|null) => void, signaler: (texte: string) => void }} options
 *   `source` : l'adresse d'une image déjà enregistrée ; `surChange` : la saisie a changé ; `signaler` : une image refusée.
 */
export function creerBiographie({ cadre, source, surChange, signaler }) {
  const $ = (s) => cadre.querySelector(s);
  const zone = $('#bio-zone');
  const outils = $('#bio-outils');
  const outilsDImage = $('#bio-image-outils');
  const jauge = $('#bio-jauge');
  const alerte = $('#bio-alerte');
  const fichier = $('#bio-fichier');

  /** Le texte de la zone, normalisé (null : vide). */
  let courant = null;
  let lectureSeule = false;
  /**
   * Les images à déposer : empreinte → { image (data URL), tag, remise }. Une image en base n'y est plus. `remise` : elle a déjà été sur la fiche, son
   * dépôt ne doit pas la faire revenir d'une suppression de la galerie (R449).
   */
  const enAttente = new Map();
  /** Les images choisies depuis l'ouverture, gardées pour les remettre (Ctrl+Z après un enregistrement, fiche rechargée). */
  const memoire = new Map();
  /** Les empreintes citées par le texte enregistré. */
  let enBase = new Set();
  /** R452 : les images que la galerie floute, et si le service a répondu (avant : toutes les images en base voilées). */
  const floues = new Set();
  let reponduDuFlou = false;
  const devoilees = new Set();
  let choisie = null;   // l'image dont les boutons de position et de taille sont montrés
  let selection = null;   // la dernière sélection faite dans la zone (un bouton de la barre la retrouve)

  const connues = () => new Set([...enBase, ...enAttente.keys()]);
  const adresse = (ref) => enAttente.get(ref)?.image ?? source(ref);

  // ---------------------------------------------------------------- dessin
  function inline(contenu) {
    return (contenu ?? []).map((n) => {
      if (n.type === 'texte') return document.createTextNode(n.valeur);
      if (n.type === 'saut') return el('br');
      return el({ gras: 'b', italique: 'i', souligne: 'u' }[n.type], {}, ...inline(n.contenu));
    });
  }

  function figure({ ref, position, taille }, { active }) {
    const img = el('img', { src: adresse(ref), alt: 'Image de la biographie', draggable: 'false' });
    return el('figure', { class: 'biographie-image', 'data-bio-ref': ref, 'data-position': position, 'data-taille': taille, contenteditable: active ? 'false' : null, tabindex: active ? '0' : null }, img);
  }

  function dessiner(blocs, { active = true } = {}) {
    return blocs.map((b) => {
      if (b.type === 'separation') return el('hr');
      if (b.type === 'image') return figure(b, { active });
      if (b.type === 'liste') return el(b.ordonnee ? 'ol' : 'ul', {}, ...b.elements.map((e) => el('li', {}, ...inline(e))));
      if (b.type === 'titre') return el(b.niveau === 1 ? 'h4' : 'h5', { 'data-niveau': String(b.niveau) }, ...inline(b.contenu));
      return el(b.type === 'citation' ? 'blockquote' : 'p', {}, ...inline(b.contenu));
    });
  }

  const paragrapheVide = () => el('p', {}, el('br'));
  /** Une zone finit toujours par une ligne où écrire. */
  function fermerLaZone() {
    const dernier = zone.lastElementChild;
    if (!dernier || dernier.matches('figure, hr')) zone.append(paragrapheVide());
  }

  function voiler() {
    for (const f of zone.querySelectorAll('figure[data-bio-ref]')) {
      const ref = f.dataset.bioRef;
      const voile = !devoilees.has(ref) && (floues.has(ref) || (enBase.has(ref) && !reponduDuFlou));
      f.classList.toggle('biographie-image--voilee', voile);
      f.querySelector('span')?.remove();
      if (voile && reponduDuFlou) f.append(el('span', {}, 'Nudité : cliquer pour voir'));
    }
  }

  function redessiner(texte) {
    zone.replaceChildren(...dessiner(lireBiographie(texte).blocs));
    fermerLaZone();
    choisir(null);
    voiler();
    etat();
  }

  // ---------------------------------------------------------------- jauge : une page A4, marges de 2 cm (17 × 25,7 cm), corps de 11 pt
  const gabarit = el('div', { class: 'biographie-rendu biographie-gabarit', 'aria-hidden': 'true' });
  const etalon = el('div', { class: 'biographie-etalon', 'aria-hidden': 'true' });
  document.body.append(gabarit, etalon);
  let pourcent = 0;
  let prevu = false;

  async function mesurer() {
    const texte = courant;
    if (document.fonts?.load) await Promise.all(['400', 'italic 400', '700'].map((s) => document.fonts.load(`${s} 11pt "Proza Libre"`).catch(() => {})));
    gabarit.replaceChildren(...dessiner(lireBiographie(texte).blocs, { active: false }));
    await Promise.all([...gabarit.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((fini) => { i.onload = fini; i.onerror = fini; }))));
    const page = etalon.getBoundingClientRect().height;
    const haut = gabarit.getBoundingClientRect().height;
    pourcent = texte === null || !page ? 0 : Math.ceil((haut / page) * 100 - 0.001);
    return pourcent;
  }

  /** Une mesure à la fois : deux à la fois se marcheraient sur le gabarit. */
  let file = Promise.resolve();
  const mesure = () => (file = file.then(mesurer, mesurer));

  /** Les refus d'un enregistrement de la saisie, vus par la page (le service reste juge). */
  async function problemes() {
    const texte = courant;
    const liste = controlerBiographie(texte, { images: connues() }).problemes;
    const n = await mesure();
    return n > 100 ? [`la biographie dépasse une page (${n} %)`, ...liste] : liste;
  }

  async function montrerLaJauge() {
    prevu = false;
    const n = await mesure();
    jauge.textContent = `Page remplie : ${n} %`;
    const liste = controlerBiographie(courant, { images: connues() }).problemes;
    if (n > 100) liste.unshift(`la biographie dépasse une page (${n} %)`);
    jauge.toggleAttribute('data-trop', n > 100);
    alerte.textContent = liste.length && !lectureSeule ? `La biographie ne sera pas enregistrée : ${liste.join(' ; ')}.` : '';
  }

  function etat() {
    zone.toggleAttribute('data-vide', courant === null);
    const bouton = outils.querySelector('[data-bio="image"]');
    bouton.disabled = referencesDesImages(courant).length >= IMAGES_DE_BIOGRAPHIE_MAX;
    bouton.title = bouton.disabled ? `Au plus ${IMAGES_DE_BIOGRAPHIE_MAX} images.` : `Ajouter une image (au plus ${IMAGES_DE_BIOGRAPHIE_MAX})`;
    $('#bio-compte').textContent = longueurDeBiographie(courant) > BIOGRAPHIE_MAX ? `${longueurDeBiographie(courant)} caractères sur ${BIOGRAPHIE_MAX}` : '';
    if (!prevu) {
      prevu = true;
      requestAnimationFrame(montrerLaJauge);
    }
  }

  const avis = (texte) => { $('#bio-avis').textContent = texte; };

  /** La zone ne montre que des images en base ou à déposer : une autre est remise à déposer si la page l'a encore, sinon retirée en le disant. */
  function accorder() {
    let retiree = false;
    for (const f of zone.querySelectorAll('figure[data-bio-ref]')) {
      const ref = f.dataset.bioRef;
      if (enBase.has(ref) || enAttente.has(ref)) continue;
      const gardee = memoire.get(ref);
      if (gardee) {
        enAttente.set(ref, { ...gardee, remise: true });
        f.querySelector('img').src = gardee.image;
      } else {
        if (f === choisie) choisir(null);
        f.remove();
        retiree = true;
      }
    }
    if (!retiree) return false;
    fermerLaZone();
    avis(IMAGE_PARTIE);
    return true;
  }

  const texteDeLaZone = () => normaliserBiographie(ecrireBiographie(blocsDeLArbre(zone, { images: connues(), titres: TITRES_DE_LA_ZONE })));

  /** La zone a changé : son texte, et la fiche si le texte n'est plus le même. */
  function lire() {
    accorder();
    voiler();
    const texte = texteDeLaZone();
    if (texte === courant) return;
    courant = texte;
    etat();
    surChange(courant);
  }

  // ---------------------------------------------------------------- sélection
  const dansLaZone = (n) => n && zone.contains(n);
  document.addEventListener('selectionchange', () => {
    const s = document.getSelection();
    if (s.rangeCount && dansLaZone(s.anchorNode) && dansLaZone(s.focusNode)) selection = s.getRangeAt(0).cloneRange();
  });

  /** La sélection de la zone, remise en place (à la fin de la zone s'il n'y en a jamais eu). */
  function reprendre() {
    const s = document.getSelection();
    // le curseur est encore dans la zone (un appui sur un bouton le garde) : on n'y touche pas, il porte la mise en forme en attente
    if (document.activeElement === zone && s.rangeCount && dansLaZone(s.anchorNode) && dansLaZone(s.focusNode)) return s.getRangeAt(0);
    zone.focus({ preventScroll: true });
    if (!selection || !dansLaZone(selection.startContainer)) {
      selection = document.createRange();
      selection.selectNodeContents(zone.lastElementChild ?? zone);
      selection.collapse(false);
    }
    s.removeAllRanges();
    s.addRange(selection);
    return selection;
  }

  const placerLeCurseur = (noeud, fin = true) => {
    const r = document.createRange();
    r.selectNodeContents(noeud);
    r.collapse(!fin);
    selection = r;
    const s = document.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  };

  /** L'enfant de la zone qui contient `n`. */
  const blocDe = (n) => {
    let b = n;
    while (b && b.parentNode !== zone) b = b.parentNode;
    return b;
  };

  /** Le texte posé directement dans la zone (sans paragraphe) en reçoit un. */
  function rangerLaZone() {
    let p = null;
    for (const n of [...zone.childNodes]) {
      if (n.nodeType === 1 && n.matches('p, div, h4, h5, blockquote, ul, ol, hr, figure')) {
        p = null;
        continue;
      }
      if (!p) {
        p = el('p');
        zone.insertBefore(p, n);
      }
      p.append(n);
    }
  }

  // ---------------------------------------------------------------- blocs : titres, citation, listes
  function changerDeBloc(genre) {
    reprendre();
    const s = document.getSelection();
    const garde = [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset];
    rangerLaZone();
    const range = reprendre();
    const touche = (n) => range.intersectsNode(n);
    const blocs = [...zone.children].filter((b) => !b.matches('figure, hr') && touche(b));
    if (!blocs.length) return;
    const balise = BALISES[genre];
    const enListe = balise === 'ul' || balise === 'ol';
    const elements = (b) => (b.matches('ul, ol') ? [...b.children].filter(touche) : [b]);
    // le même bouton une seconde fois revient au texte ordinaire
    const retour = blocs.every((b) => (enListe ? b.matches(balise) : b.matches(balise)));
    const cible = retour ? 'p' : balise;
    const cibleEnListe = !retour && enListe;
    let nouvelleListe = null;
    for (const b of blocs) {
      const pris = elements(b);
      if (!pris.length) continue;
      let repere = b.nextSibling;
      if (b.matches('ul, ol')) {
        const reste = [...b.children].slice([...b.children].indexOf(pris.at(-1)) + 1);
        if (reste.length) {
          const suite = el(b.localName, {}, ...reste);
          zone.insertBefore(suite, b.nextSibling);
          repere = suite;
        }
      }
      for (const element of pris) {
        let neuf;
        if (cibleEnListe) {
          neuf = el('li');
          neuf.append(...element.childNodes);
          if (!nouvelleListe || nouvelleListe.nextSibling !== repere) {
            nouvelleListe = el(cible);
            zone.insertBefore(nouvelleListe, repere);
          }
          nouvelleListe.append(neuf);
        } else {
          neuf = el(cible, { 'data-niveau': genre === 'titre1' && !retour ? '1' : genre === 'titre2' && !retour ? '2' : null });
          neuf.append(...element.childNodes);
          zone.insertBefore(neuf, repere);
        }
        // une ligne vide repart sans les balises qu'Entrée y a laissées (un italique qu'on venait de couper)
        if (!neuf.textContent) neuf.replaceChildren(el('br'));
        for (const i of [0, 2]) if (garde[i] === element || !garde[i].isConnected) garde[i] = neuf;
        element.remove();
      }
      if (b.isConnected && !b.childNodes.length) b.remove();
    }
    if (garde[0]?.isConnected && garde[2]?.isConnected) {
      s.setBaseAndExtent(garde[0], Math.min(garde[1], garde[0].length ?? garde[0].childNodes.length), garde[2], Math.min(garde[3], garde[2].length ?? garde[2].childNodes.length));
      selection = s.getRangeAt(0).cloneRange();
    }
  }

  /** Une séparation ou une image après le bloc du curseur, suivie d'une ligne où écrire. */
  function insererApres(noeud) {
    reprendre();
    rangerLaZone();
    const bloc = blocDe(reprendre().startContainer) ?? zone.lastElementChild;
    if (bloc && bloc.matches('p') && !bloc.textContent.trim()) zone.insertBefore(noeud, bloc);
    else zone.insertBefore(noeud, bloc ? bloc.nextSibling : null);
    if (!noeud.nextElementSibling || noeud.nextElementSibling.matches('figure, hr')) zone.insertBefore(paragrapheVide(), noeud.nextSibling);
    placerLeCurseur(noeud.nextElementSibling, false);
  }

  // ---------------------------------------------------------------- collage
  function coller(blocs) {
    if (!blocs.length) return;
    const range = reprendre();
    range.deleteContents();
    rangerLaZone();
    const bloc = blocDe(range.startContainer);
    const noeuds = dessiner(blocs);
    const unSeul = blocs.length === 1 && blocs[0].type === 'paragraphe';
    if (unSeul || (bloc && !bloc.matches('p, div'))) {
      const li = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement)?.closest('li');
      if (li && dansLaZone(li) && blocs.every((b) => b.type === 'liste')) {
        const elements = noeuds.flatMap((l) => [...l.children]);
        li.after(...elements);
        placerLeCurseur(elements.at(-1));
        return;
      }
      // dans un titre, une liste ou une citation : le texte seul, à la suite (les images gardent leur place après le bloc)
      const fragment = document.createDocumentFragment();
      noeuds.filter((n) => !n.matches('figure, hr')).forEach((n, i) => {
        if (i) fragment.append(el('br'));
        const lignes = n.matches('ul, ol') ? [...n.children] : [n];
        lignes.forEach((l, j) => fragment.append(...(j ? [el('br')] : []), ...l.childNodes));
      });
      const dernier = fragment.lastChild;
      range.insertNode(fragment);
      if (dernier) {
        range.setStartAfter(dernier);
        range.collapse(true);
        const s = document.getSelection();
        s.removeAllRanges();
        s.addRange(range);
        selection = range.cloneRange();
      }
      for (const n of noeuds.filter((x) => x.matches('figure, hr'))) insererApres(n);
      return;
    }
    let apres = null;
    if (bloc) {
      const reste = document.createRange();
      reste.setStart(range.startContainer, range.startOffset);
      reste.setEnd(bloc, bloc.childNodes.length);
      apres = el('p');
      apres.append(reste.extractContents());
      bloc.after(...noeuds, apres);
      if (!bloc.textContent.trim()) bloc.remove();
      if (!apres.textContent.trim()) apres.remove();
    } else zone.append(...noeuds);
    const dernier = noeuds.at(-1);
    if (dernier.matches('figure, hr')) {
      if (!dernier.nextElementSibling) zone.append(paragrapheVide());
      placerLeCurseur(dernier.nextElementSibling, false);
    } else placerLeCurseur(dernier.matches('ul, ol') ? dernier.lastElementChild : dernier);
  }

  zone.addEventListener('paste', (ev) => {
    ev.preventDefault();
    if (lectureSeule) return;
    const presse = ev.clipboardData;
    const html = presse?.getData('text/html');
    // un document inerte : rien n'est chargé ni exécuté
    const blocs = html ? blocsDeLArbre(new DOMParser().parseFromString(html, 'text/html').body, { images: new Set([...connues(), ...memoire.keys()]) }) : blocsDuTexteBrut(presse?.getData('text/plain'));
    coller(blocs);
    lire();
  });
  // glisser-déposer : rien n'entre autrement que par le collage nettoyé et le bouton « Image »
  zone.addEventListener('drop', (ev) => ev.preventDefault());

  // ---------------------------------------------------------------- images
  function choisir(f) {
    choisie?.classList.remove('biographie-image--choisie');
    choisie = f && !lectureSeule ? f : null;
    choisie?.classList.add('biographie-image--choisie');
    outilsDImage.hidden = !choisie;
    if (!choisie) return;
    for (const b of outilsDImage.querySelectorAll('[data-position], [data-taille]')) {
      b.setAttribute('aria-pressed', String(b.dataset.position ? b.dataset.position === choisie.dataset.position : b.dataset.taille === choisie.dataset.taille));
    }
  }

  function retirerLImage() {
    const f = choisie;
    if (!f) return;
    choisir(null);
    f.remove();
    fermerLaZone();
    zone.focus({ preventScroll: true });
    lire();
  }

  function toucher(f) {
    if (f.classList.contains('biographie-image--voilee')) {
      devoilees.add(f.dataset.bioRef);
      voiler();
    }
    choisir(f);
  }
  zone.addEventListener('click', (ev) => {
    const f = ev.target.closest('figure[data-bio-ref]');
    if (f) toucher(f);
    else choisir(null);
  });
  zone.addEventListener('keydown', (ev) => {
    const f = ev.target.closest?.('figure[data-bio-ref]');
    if (!f) return;
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      toucher(f);
    } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && !lectureSeule) {
      ev.preventDefault();
      choisir(f);
      retirerLImage();
    }
  });
  outilsDImage.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b || !choisie) return;
    if (b.dataset.position) choisie.dataset.position = b.dataset.position;
    else if (b.dataset.taille) choisie.dataset.taille = b.dataset.taille;
    else {
      retirerLImage();
      return;
    }
    choisir(choisie);
    lire();
  });

  /** La boîte « Qui a fait cette image ? » (R446, sans valeur par défaut) ; rend le tag, ou null si elle est fermée sans valider. */
  function demanderLeTag(image) {
    const d = document.getElementById('bio-image-dialogue');   // hors du cadre : un dialogue de la page
    const valider = d.querySelector('[value="ok"]');
    const formulaire = formulaireDuTag({ tag: null, surChange: (genre) => { valider.disabled = !genre; } });
    d.querySelector('img').src = image;
    d.querySelector('.biographie-dialogue__tag').replaceChildren(formulaire.racine);
    return new Promise((rendre) => {
      let tag = null;
      d.querySelector('form').onsubmit = (ev) => {
        if (ev.submitter?.value !== 'ok') return;
        ev.preventDefault();
        if (!formulaire.valide()) return;
        tag = formulaire.lire().tag;
        d.close();
      };
      d.addEventListener('close', () => rendre(tag), { once: true });
      d.showModal();
    });
  }

  fichier.addEventListener('change', async () => {
    const f = fichier.files?.[0];
    fichier.value = '';
    if (!f || lectureSeule) return;
    let image;
    try {
      image = await reduireImage(f, { coteMax: 1400, longueurMax: IMAGE_DE_BIOGRAPHIE_MAX - 10_000 });
    } catch {
      signaler('Cette image n’a pas pu être lue (ou reste trop lourde une fois réduite).');
      return;
    }
    const ref = empreinte(image);
    // une image déjà en base ou déjà choisie ne redemande rien, et n'est pas redéposée
    if (!enBase.has(ref) && !enAttente.has(ref)) {
      const tag = await demanderLeTag(image);
      if (!tag) return;
      enAttente.set(ref, { image, tag, remise: false });
      memoire.set(ref, { image, tag });
    }
    insererApres(figure({ ref, position: 'centre', taille: 'moyenne' }, { active: true }));
    lire();
  });

  // ---------------------------------------------------------------- barre d'outils
  // l'appui sur un bouton ne doit pas perdre la sélection
  for (const barre of [outils, outilsDImage]) barre.addEventListener('mousedown', (ev) => { if (ev.target.closest('button')) ev.preventDefault(); });
  outils.addEventListener('click', (ev) => {
    const genre = ev.target.closest('button')?.dataset.bio;
    if (!genre || lectureSeule) return;
    if (genre === 'image') {
      fichier.click();
      return;
    }
    if (COMMANDES[genre]) {
      reprendre();
      document.execCommand('styleWithCSS', false, false);
      document.execCommand(COMMANDES[genre]);
    } else if (genre === 'separation') insererApres(el('hr'));
    else changerDeBloc(genre);
    lire();
  });
  zone.addEventListener('focus', () => document.execCommand('defaultParagraphSeparator', false, 'p'));
  zone.addEventListener('input', () => {
    if (!zone.firstChild) {
      zone.append(paragrapheVide());
      placerLeCurseur(zone.firstChild, false);
    }
    lire();
  });

  return {
    /** Le texte de la saisie (null : vide). */
    texte: () => courant,
    /**
     * Aligne la zone sur `texte` sans rien redessiner quand elle le porte déjà (le curseur reste). Rend le texte sans les images qui n'existent plus quand il
     * en a fallu retirer, sinon undefined.
     */
    poser(texte) {
      const t = normaliserBiographie(texte);
      if (t !== courant || !zone.firstChild) {
        courant = t;
        redessiner(courant);
      }
      if (!accorder()) return undefined;
      courant = texteDeLaZone();
      etat();
      return courant;
    },
    /** Le texte enregistré que le service vient de rendre : ses images sont en base, et ne seront plus jamais déposées. */
    chargee(texte) {
      enBase = new Set(referencesDesImages(texte));
      for (const ref of enBase) enAttente.delete(ref);
    },
    /** Les images à déposer avant d'enregistrer `texte`. */
    aDeposer: (texte) => referencesDesImages(texte).filter((ref) => enAttente.has(ref)).map((ref) => ({ ref, ...enAttente.get(ref) })),
    /** L'image est déposée : un nouveau dépôt ne la ferait plus revenir d'une suppression. */
    deposee(ref) {
      const attente = enAttente.get(ref);
      if (attente) attente.remise = true;
    },
    /** Le service dit l'image supprimée de la galerie : elle quitte la saisie, en le disant. */
    disparue(ref) {
      enAttente.delete(ref);
      memoire.delete(ref);
      enBase.delete(ref);
      lire();
      courant = sansImage(courant, ref);
      avis(IMAGE_PARTIE);
    },
    effacerLAvis: () => avis(''),
    problemes,
    /** Une autre fiche : ses images ne sont pas celles d'avant. */
    oublier() {
      enAttente.clear();
      enBase = new Set();
      memoire.clear();
      floues.clear();
      reponduDuFlou = false;
      devoilees.clear();
      avis('');
      courant = null;
      redessiner(null);
    },
    /** R452 : parmi les images en base, celles à flouter jusqu'au clic ; une image floutée le reste si elle quitte la base puis revient. */
    flouter(refs) {
      reponduDuFlou = true;
      for (const ref of enBase) {
        if (refs.has(ref)) floues.add(ref);
        else floues.delete(ref);
      }
      voiler();
    },
    lecture(oui) {
      if (oui === lectureSeule && zone.hasAttribute('contenteditable')) return;
      lectureSeule = oui;
      zone.setAttribute('contenteditable', String(!oui));
      zone.setAttribute('aria-readonly', String(oui));
      outils.hidden = oui;
      if (oui) choisir(null);
    },
  };
}
