// La page Galeries (/galeries/, pages/galeries.astro ; décisions R445 à R449 et R454) : le mur des images que rend le service, leurs filtres, l'image en grand,
// la correction du tag, l'ajout au bestiaire (R457), la suppression et l'ajout. Ce que l'appelant peut faire vient du service (`ajouter`, `modifiable`,
// `floutable`, `supprimable`, `totale`, `bestiaire`), jamais du niveau de la session. Règles pures : lib/galerie-mur.mjs, lib/galerie-envoi.mjs. Tout texte passe par textContent.
import {
  FILTRES_VIDES, PROVENANCES, RAISONS, comptesParGenre, especeDuTitre, filtrer, filtrerLesEspeces, neSertNullePart, nomsDuFiltre, phrasesDeLaSuppression, rangees,
  texteDeLaProvenance, texteDuCompte, titreDuFichier,
} from '../lib/galerie-mur.mjs';
import { envoyerUneAUne, raisonDuRefus } from '../lib/galerie-envoi.mjs';
import {
  COTE_MAX, COTE_VIGNETTE, LONGUEUR_MAX_IMAGE, LONGUEUR_MAX_VIGNETTE, adresseCourte, adresseValide, memeTag, tagCourt, tagLong,
} from '../lib/galerie.mjs';
import { badgeDuTag, formulaireDuTag } from './tag-image.mjs';
import { ouvrirRecadrage, reduireImage } from './portrait.mjs';

function el(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [cle, valeur] of Object.entries(attributs)) if (valeur !== null && valeur !== undefined && valeur !== false) e.setAttribute(cle, valeur === true ? '' : String(valeur));
  e.append(...enfants.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}

function bouton(classe, texte, faire, attributs = {}) {
  const b = el('button', { type: 'button', class: classe, ...attributs }, texte);
  b.addEventListener('click', faire);
  return b;
}

function demarrer(racine) {
  const { api, base } = racine.dataset;
  const $ = (id) => document.getElementById(id);
  const mur = $('mur');
  const vis = $('visionneuse');
  const ajout = $('ajout');
  const choixLieu = $('lieu');
  const cherche = $('cherche');
  const tuiles = new Map();
  const filtres = { ...FILTRES_VIDES };
  let images = null; // null : la liste n'est pas arrivée, rien n'est peint
  let visibles = [];
  let ouverte = null; // l'id de l'image montrée en grand
  let mode = 'voir';
  let enClair = false; // une image floutée, montrée en clair
  let origine = null; // l'id de l'image qui a ouvert la boîte : sa vignette reprend le focus à la fermeture
  const enCours = new Set(); // les images dont une écriture attend sa réponse
  let avis = null;
  let minuterie;

  const trouver = (id) => images.find((i) => i.id === id);
  const adresse = (image, partie) => (image.fichier ? base + image.fichier : `${api}galerie/${encodeURIComponent(image.id)}/${partie}/?v=${image.empreinte}`);
  const sombre = (image) => image.provenance === 'ecu' || image.provenance === 'site';

  /** Une image, et le logo si elle ne se charge pas. */
  function dessin(source, attributs) {
    // `loading` avant `src` : posé après, Firefox et Safari chargent l'image tout de suite
    const img = el('img', { ...attributs, src: source });
    img.addEventListener('error', () => img.setAttribute('src', `${base}logo.webp`), { once: true });
    return img;
  }

  /** Un message, dans la boîte ouverte s'il y en a une (sinon il serait sous elle). */
  function dire(texte, annuler) {
    avis?.remove();
    clearTimeout(minuterie);
    const message = el('div', { class: 'toast', role: 'status' }, texte, annuler && bouton('', 'Annuler', () => { message.remove(); annuler(); }));
    avis = message;
    (ajout.open ? ajout : vis.open ? vis : racine).append(message);
    minuterie = setTimeout(() => message.remove(), annuler ? 7000 : 3000);
  }

  async function appeler(methode, chemin, corps) {
    try {
      const reponse = await fetch(`${api}galerie/${chemin}`, { method: methode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
      const donnees = await reponse.json().catch(() => ({}));
      return { statut: reponse.status, corps: donnees, retry_apres: Number(reponse.headers.get('Retry-After')) || 60 };
    } catch {
      return { statut: 0, corps: {} };
    }
  }

  /* ---- le mur ---- */
  function tuile(image) {
    const b = bouton([sombre(image) && 'sombre', image.floutee && 'voile'].filter(Boolean).join(' '), '', () => ouvrir(image.id, { clair: true }),
      { 'aria-label': `${image.titre || 'Sans titre'}, ${tagLong(image.tag)}` });
    b.append(...[
      dessin(adresse(image, image.vignette ? 'vignette' : 'image'), { alt: '', loading: 'lazy', decoding: 'async', width: image.largeur, height: image.hauteur }),
      image.floutee && el('span', { class: 'mur__voile' }, 'Nudité'),
      image.titre && el('span', { class: 'mur__titre' }, image.titre),
      badgeDuTag(image.tag),
    ].filter(Boolean));
    const rapport = image.largeur && image.hauteur ? image.largeur / image.hauteur : 1;
    const li = el('li', { 'data-id': image.id, 'data-r': rapport }, b);
    tuiles.set(image.id, li);
    return li;
  }

  /** Le mur se construit une fois : les filtres ne font que cacher. */
  const monter = () => mur.replaceChildren(...images.map((i) => tuiles.get(i.id) ?? tuile(i)));

  function remplacer(image) {
    images = images.map((i) => (i.id === image.id ? image : i));
    const ancienne = tuiles.get(image.id);
    ancienne?.replaceWith(tuile(image));
    peindre();
  }

  function oublier(id) {
    images = images.filter((i) => i.id !== id);
    tuiles.get(id)?.remove();
    tuiles.delete(id);
    peindre();
  }

  function ranger() {
    const largeur = mur.clientWidth - 1;
    if (!(largeur >= 50)) return;
    const ecart = parseFloat(globalThis.getComputedStyle?.(mur).columnGap) || 8;
    const lignes = visibles.map((i) => tuiles.get(i.id));
    rangees(lignes.map((li) => Number(li.dataset.r)), largeur, ecart)
      .forEach((t, i) => lignes[i].setAttribute('style', `width: ${t.largeur}px; height: ${t.hauteur}px`));
  }

  function peindre() {
    if (!images) return;
    let noms = nomsDuFiltre(images, filtres);
    if (filtres.nom && !noms.some((n) => n.cle === filtres.nom)) {
      filtres.nom = null;
      noms = nomsDuFiltre(images, filtres);
    }
    visibles = filtrer(images, filtres);
    const montrees = new Set(visibles.map((i) => i.id));
    for (const [id, li] of tuiles) li.hidden = !montrees.has(id);
    mur.hidden = !visibles.length;
    $('vide').hidden = visibles.length > 0;
    $('compte').textContent = texteDuCompte(visibles.length, images.filter((i) => i.retiree === (filtres.provenance === 'retirees')).length);
    const comptes = comptesParGenre(images, filtres);
    for (const b of $('genres').children) {
      b.setAttribute('aria-pressed', String(filtres.genre === b.dataset.genre));
      b.querySelector('small').textContent = String(comptes[b.dataset.genre]);
    }
    $('noms').replaceChildren(...noms.map(({ cle, tag, n }) => bouton('puce', [el('span', {}, tagCourt(tag)), el('small', {}, String(n))], () => {
      filtres.nom = filtres.nom === cle ? null : cle;
      peindre();
      // les puces sont refaites : le focus suit celle de même nom
      [...$('noms').children].find((b) => b.dataset.cle === cle)?.focus();
    }, { 'data-cle': cle, 'aria-pressed': String(filtres.nom === cle) })));
    // « Retirées » n'existe que pour qui en reçoit
    const retirees = choixLieu.querySelector('option[value="retirees"]');
    const utile = filtres.provenance === 'retirees' || images.some((i) => i.retiree);
    if (utile && !retirees) choixLieu.append(el('option', { value: 'retirees' }, 'Retirées'));
    else if (!utile) retirees?.remove();
    ranger();
  }

  /* ---- l'image en grand ---- */
  // le bouton qui reçoit le focus dit aussi l'image montrée : son rang et son titre
  const rond = (classe, libelle, signe, faire) => bouton(`rond ${classe}`.trim(), signe, faire, { 'aria-label': libelle, 'aria-describedby': 'visionneuse-rang visionneuse-titre' });

  function aller(pas) {
    const i = visibles.findIndex((x) => x.id === ouverte);
    const autre = i >= 0 && visibles[(i + pas + visibles.length) % visibles.length];
    if (!autre) return;
    // la boîte est refaite : le focus reste sur la flèche, sinon un second appui au clavier fermerait l'image
    const sens = ['avant', 'apres'].find((s) => document.activeElement?.classList.contains(`visionneuse__sens--${s}`));
    ouvrir(autre.id);
    if (sens) vis.querySelector(`.visionneuse__sens--${sens}`).focus({ preventScroll: true });
  }

  function liensDuTag(image) {
    const liens = image.tag.liens.filter((u) => adresseValide(u));
    const lignes = liens.map((u, i) => el('li', {}, el('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, i === 0 && image.lien_texte ? image.lien_texte : adresseCourte(u))));
    if (!liens.length && image.lien_texte) lignes.push(el('li', {}, el('span', {}, image.lien_texte)));
    return lignes.length ? el('ul', { class: 'liens' }, lignes) : null;
  }

  function panneauDeLecture(image) {
    const { par, par_moi: parMoi } = image.mise_en_ligne ?? {};
    const qui = parMoi ? 'par vous' : par ? `par ${par}` : null;
    const actions = [
      image.modifiable && bouton('bouton-calme', 'Modifier le tag', () => ouvrir(image.id, { mode: 'modifier', clair: enClair })),
      image.bestiaire && bouton('bouton-calme', 'Ajouter au bestiaire', () => ouvrir(image.id, { mode: 'bestiaire', clair: enClair }), { disabled: !image.bestiaire.possible }),
      image.supprimable && image.retiree && bouton('bouton-fort', 'Remettre dans la galerie', () => remettre(image.id), { 'data-ecrit': true }),
      image.supprimable && (!image.retiree || image.totale?.possible) && bouton('bouton-danger', 'Supprimer', () => ouvrir(image.id, { mode: 'supprimer', clair: enClair })),
    ].filter(Boolean);
    return [
      el('div', {}, badgeDuTag(image.tag, { grand: true })),
      liensDuTag(image),
      el('dl', { class: 'faits' }, el('dt', {}, 'Provenance'), el('dd', {}, texteDeLaProvenance(image)),
        image.monstres.length > 0 && [el('dt', {}, image.monstres.length > 1 ? 'Monstres' : 'Monstre'), el('dd', {}, image.monstres.join(', '))],
        qui && [el('dt', {}, 'Mise en ligne'), el('dd', {}, qui)]),
      actions.length ? el('div', { class: 'actions' }, actions, image.bestiaire?.raison && el('small', {}, RAISONS[image.bestiaire.raison])) : null,
    ];
  }

  function formulaireDeModification(image) {
    const valider = el('button', { type: 'submit', class: 'bouton-fort', 'data-ecrit': true }, 'Enregistrer');
    const formulaire = formulaireDuTag({
      tag: image.tag,
      titre: image.provenance === 'illustration' ? image.titre ?? '' : undefined,
      flou: image.floutable ? image.floutee : undefined,
    });
    const form = el('form', { class: 'tag-champs' }, formulaire.racine,
      el('div', { class: 'actions' }, bouton('bouton-calme', 'Annuler', () => ouvrir(image.id, { clair: enClair })), valider));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (formulaire.valide()) enregistrer(image, formulaire.lire());
    });
    return form;
  }

  /** Les monstres qui reçoivent l'image (R457) : une espèce, puis ses cartes. La liste se relit à chaque fois : elle dit les portraits du moment. */
  function choixDesMonstres(image) {
    const champ = el('input', { type: 'search', name: 'monstre', autocomplete: 'off' });
    const liste = el('div', { class: 'monstres__liste', role: 'radiogroup', 'aria-label': 'Monstres' }, 'Chargement…');
    const cartes = el('fieldset', { hidden: true });
    let choix = { nom: '', cases: [] };
    const choisir = ({ nom, cartes: siennes }) => {
      choix = { nom, cases: siennes.map((carte) => ({ carte, coche: el('input', { type: 'checkbox' }) })) };
      // un portrait déjà là ne se remplace que si on le coche
      for (const { carte, coche } of choix.cases) coche.checked = !carte.portrait;
      cartes.replaceChildren(el('legend', {}, nom), ...choix.cases.map(({ carte, coche }) => el('label', { class: 'tag-flou' }, coche,
        el('span', {}, carte.nom, carte.portrait && el('small', {}, 'A déjà un portrait : il sera remplacé.')))));
      cartes.hidden = false;
    };
    const remplir = (especes) => {
      const lignes = new Map(especes.map((espece) => {
        const radio = el('input', { type: 'radio', name: 'espece' });
        radio.addEventListener('change', () => choisir(espece));
        return [espece, { radio, ligne: el('label', { class: 'tag-flou' }, radio, el('span', {}, espece.nom)) }];
      }));
      const chercher = () => {
        const trouvees = new Set(filtrerLesEspeces(especes, champ.value));
        for (const [espece, { ligne }] of lignes) ligne.hidden = !trouvees.has(espece);
      };
      champ.addEventListener('input', chercher);
      const proposee = !champ.value && especeDuTitre(especes, image.titre);
      if (proposee) {
        champ.value = proposee.nom;
        lignes.get(proposee).radio.checked = true;
        choisir(proposee);
      }
      chercher();
      liste.replaceChildren(...[...lignes.values()].map(({ ligne }) => ligne));
    };
    appeler('GET', 'monstres/').then(({ statut, corps }) => (statut === 200 ? remplir(corps.especes) : liste.replaceChildren(raisonDuRefus(corps))));
    const form = el('form', { class: 'tag-champs monstres' }, el('h3', {}, 'Ajouter au bestiaire'), el('label', { class: 'tag-champ' }, el('span', {}, 'Chercher un monstre'), champ), liste, cartes,
      el('div', { class: 'actions' }, bouton('bouton-calme', 'Annuler', () => ouvrir(image.id, { clair: enClair })),
        el('button', { type: 'submit', class: 'bouton-fort', 'data-ecrit': true }, 'Cadrer le portrait')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const choisies = choix.cases.filter(({ coche }) => coche.checked).map(({ carte: { table, id, portrait } }) => ({ table, id, portrait }));
      if (!choisies.length) return dire('Choisissez au moins une carte du bestiaire.');
      const cadrage = await ouvrirRecadrage(adresse(image, 'image'), undefined, { titre: `Portrait : ${choix.nom}` });
      if (cadrage) poserAuBestiaire(image, { cartes: choisies, ...cadrage });
    });
    return form;
  }

  function boiteDeSuppression(image) {
    const phrases = phrasesDeLaSuppression(image);
    const seule = neSertNullePart(image);
    const coche = el('input', { type: 'checkbox' });
    // une image déjà retirée : il ne reste que la suppression totale
    coche.checked = seule || image.retiree;
    coche.disabled = seule || image.retiree || !image.totale?.possible;
    const suite = el('p', {});
    const redire = () => { suite.textContent = coche.checked ? phrases.totale : phrases.simple; };
    coche.addEventListener('change', redire);
    redire();
    return [
      el('div', {}, badgeDuTag(image.tag, { grand: true })),
      el('div', { class: 'supprimer' }, el('h3', {}, 'Supprimer de la galerie ?'), suite,
        el('label', {}, coche, el('span', {}, 'Supprimer totalement l’image du site', phrases.raison && el('small', {}, phrases.raison))),
        el('div', { class: 'actions' }, bouton('bouton-calme', 'Annuler', () => ouvrir(image.id, { clair: enClair })),
          bouton('bouton-danger', 'Supprimer', () => supprimer(image, coche.checked), { 'data-ecrit': true }))),
    ];
  }

  function ouvrir(id, { mode: voulu = 'voir', clair = false } = {}) {
    const image = trouver(id);
    if (!image) return;
    if (ouverte === null) origine = id;
    ouverte = id;
    mode = voulu;
    enClair = clair;
    const voilee = image.floutee && !clair;
    const i = visibles.findIndex((x) => x.id === id);
    const grande = dessin(adresse(image, 'image'), { alt: image.titre ?? '', class: [sombre(image) && 'sombre', voilee && 'voile'].filter(Boolean).join(' ') || null });
    // le flou se lève sur place : reconstruire le panneau effacerait une saisie en cours
    const devoiler = voilee && bouton('visionneuse__voile', 'Nudité : cliquer pour voir', () => {
      grande.classList.remove('voile');
      devoiler.remove();
      enClair = true;
      fermer.focus({ preventScroll: true });
    });
    const scene = el('div', { class: 'visionneuse__scene' },
      grande,
      devoiler,
      mode === 'voir' && i >= 0 && visibles.length > 1 && [
        rond('visionneuse__sens visionneuse__sens--avant', 'Image précédente', '‹', () => aller(-1)),
        rond('visionneuse__sens visionneuse__sens--apres', 'Image suivante', '›', () => aller(1)),
      ]);
    scene.addEventListener('click', (e) => { if (e.target === scene && mode === 'voir') vis.close(); });
    const contenu = mode === 'modifier' ? [formulaireDeModification(image)] : mode === 'bestiaire' ? [choixDesMonstres(image)]
      : mode === 'supprimer' ? boiteDeSuppression(image) : panneauDeLecture(image);
    const fermer = rond('', 'Fermer', '✕', () => vis.close());
    const panneau = el('div', { class: 'visionneuse__panneau' },
      el('div', { class: 'visionneuse__haut' }, el('span', { id: 'visionneuse-rang' }, i < 0 ? '' : `${i + 1} sur ${visibles.length}`), fermer),
      // à la correction d'une illustration, le titre est un champ du formulaire
      !(mode === 'modifier' && image.provenance === 'illustration') && el('h2', { id: 'visionneuse-titre', class: image.titre ? null : 'sans-titre' }, image.titre || 'Sans titre'),
      contenu.filter(Boolean));
    vis.replaceChildren(scene, panneau);
    verrouiller();
    if (!vis.open) vis.showModal();
    // à la saisie, le premier champ libre ; sans lui (case de suppression grisée), « Annuler »
    const saisie = mode !== 'voir' && globalThis.matchMedia?.('(hover: hover)').matches
      ? [...panneau.querySelectorAll('input')].find((c) => !c.disabled) ?? panneau.querySelector('.actions .bouton-calme')
      : null;
    (saisie ?? fermer).focus({ preventScroll: true });
  }

  /** La boîte fermée : le focus perdu revient à la vignette d'où l'on vient (elle a pu être refaite), à la recherche si elle n'est plus montrée. */
  function rendreLeFocus() {
    const actif = document.activeElement;
    if (actif && actif !== document.body && !vis.contains(actif)) return;
    const li = tuiles.get(origine);
    (li && !li.hidden ? li.querySelector('button') : cherche).focus({ preventScroll: true });
  }

  /* ---- les écritures ---- */
  /** Grise ce qui écrit sur l'image montrée tant qu'une écriture sur elle est en route. */
  function verrouiller() {
    for (const b of vis.querySelectorAll('[data-ecrit]')) b.disabled = enCours.has(ouverte);
  }

  /** Une écriture à la fois par image ; un refus se dit, et une image changée ou partie entre-temps est mise à jour. */
  async function ecrire(methode, id, suffixe, corps, reussite) {
    if (enCours.has(id)) return;
    enCours.add(id);
    verrouiller();
    const reponse = await appeler(methode, `${encodeURIComponent(id)}/${suffixe}`, corps);
    enCours.delete(id);
    verrouiller();
    if (reponse.statut === 200) return reussite(reponse.corps);
    if (reponse.statut === 409 && reponse.corps.image) {
      remplacer(reponse.corps.image);
      if (ouverte === id) ouvrir(id, { clair: enClair });
    } else if (reponse.statut === 404) {
      oublier(id);
      if (ouverte === id) vis.close();
    } else if (ouverte === id && mode === 'bestiaire') ouvrir(id, { mode, clair: enClair }); // un monstre a pu changer : la liste se relit
    dire(raisonDuRefus(reponse.corps));
  }

  function enregistrer(image, lu) {
    const corps = {};
    if (lu.tag && !memeTag(lu.tag, image.tag)) corps.tag = lu.tag;
    if ('titre' in lu && lu.titre !== image.titre) corps.titre = lu.titre;
    if ('floutee' in lu && lu.floutee !== image.floutee) corps.floutee = lu.floutee;
    if (!Object.keys(corps).length) return ouvrir(image.id, { clair: enClair });
    ecrire('PUT', image.id, '', { version: image.version, ...corps }, ({ image: neuve }) => {
      remplacer(neuve);
      if (ouverte === image.id) ouvrir(image.id, { clair: enClair });
      // dans la boîte d'une autre image, il la dirait enregistrée
      if (ouverte === null || ouverte === image.id) dire('Tag enregistré.');
    });
  }

  function poserAuBestiaire(image, corps) {
    ecrire('POST', image.id, 'bestiaire/', corps, ({ image: neuve, autres, parties }) => {
      for (const partie of parties) oublier(partie); // elles ne tenaient qu'aux portraits remplacés
      for (const changee of [neuve, ...autres]) remplacer(changee);
      if (ouverte === image.id) ouvrir(image.id, { clair: enClair });
      else if (parties.includes(ouverte)) vis.close();
      dire('Image ajoutée. Le bestiaire la montrera d’ici une demi-heure.');
    });
  }

  function remettre(id) {
    const image = trouver(id);
    if (!image) return;
    ecrire('PUT', id, '', { version: image.version, retiree: false }, ({ image: neuve }) => {
      remplacer(neuve);
      if (ouverte === id) ouvrir(id, { clair: enClair });
    });
  }

  function supprimer(image, totale) {
    ecrire('DELETE', image.id, totale ? '?totale=1' : '', { version: image.version }, (corps) => {
      if (corps.image) {
        remplacer(corps.image);
        if (ouverte === image.id) vis.close();
        dire('Image retirée de la galerie.', () => remettre(image.id));
        return;
      }
      oublier(image.id);
      if (ouverte === image.id) vis.close();
      dire(image.totale?.reste ? 'Image supprimée, sauf là où elle reste.' : 'Image supprimée du site.');
    });
  }

  /* ---- l'ajout ---- */
  let envoi = null; // l'ajout en cours dans la boîte

  function preparerLAjout(fichiers) {
    const session = { elements: fichiers.map((f) => ({ fichier: f, url: URL.createObjectURL(f), titre: titreDuFichier(f.name) })), annule: false, reveiller: null, enCours: false };
    envoi = session;
    const titre = el('h2', { id: 'ajout-titre' });
    const lot = el('div', { class: 'lot' });
    const note = el('p', {});
    const etat = el('div', { class: 'ajout__etat', role: 'status' });
    const valider = el('button', { type: 'submit', class: 'bouton-fort' });
    let choisi = false;
    const formulaire = formulaireDuTag({ flou: false, surChange: (ok) => { choisi = ok; valider.disabled = !ok || session.enCours; } });
    const dessiner = () => {
      const n = session.elements.length;
      titre.textContent = n > 1 ? `Ajouter ${n} images` : 'Ajouter une image';
      valider.textContent = n > 1 ? `Ajouter les ${n} images` : 'Ajouter l’image';
      note.textContent = n > 1 ? 'Le même tag est posé sur toutes ; chacune se corrige ensuite à part.' : 'Le titre vient du nom du fichier ; il se corrige ensuite.';
      lot.replaceChildren(...session.elements.map((e) => el('img', { src: e.url, alt: e.titre })));
    };
    const form = el('form', { class: 'ajout__formulaire' }, titre, el('div', { class: 'ajout__gauche' }, lot), formulaire.racine,
      el('div', { class: 'ajout__pied' }, note, etat, bouton('bouton-calme', 'Annuler', () => ajout.close()), valider));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (session.enCours || !formulaire.valide()) return;
      session.enCours = true;
      valider.disabled = true;
      const { tag, floutee } = formulaire.lire();
      const { reussies, echecs, arret } = await envoyerUneAUne(session.elements, {
        envoyer: (element) => envoyer(session, element, tag, floutee),
        attendre: (secondes) => new Promise((reprendre) => {
          etat.textContent = `Le site limite le nombre d’ajouts par minute : reprise dans ${secondes} s.`;
          session.reveiller = reprendre;
          setTimeout(reprendre, secondes * 1000);
        }),
        surAvancement: (n, total) => { etat.textContent = `Ajout : ${n} sur ${total}`; },
      });
      session.enCours = false;
      const faites = new Set(reussies.map((r) => r.element));
      for (const element of faites) URL.revokeObjectURL(element.url);
      session.elements = session.elements.filter((element) => !faites.has(element));
      const neuves = reussies.map((r) => r.image);
      if (neuves.length) enTete(neuves);
      // une image déjà là (`deja`) n'est pas un ajout, et ni son tag ni son flou ne changent
      const deja = reussies.filter((r) => r.deja).length;
      const n = neuves.length - deja;
      const bilan = [
        n && (n > 1 ? `${n} images ajoutées à la galerie.` : `${n} image ajoutée à la galerie.`),
        deja && (deja > 1 ? `${deja} images étaient déjà dans la galerie : elles n’ont pas changé.` : '1 image était déjà dans la galerie : elle n’a pas changé.'),
      ].filter(Boolean).join(' ');
      const manquees = session.elements.length;
      if (!manquees && !session.annule) ajout.close();
      else if (!session.annule) {
        dessiner();
        valider.disabled = !choisi;
        etat.replaceChildren(el('p', {}, manquees > 1 ? `${manquees} images n’ont pas été ajoutées.` : '1 image n’a pas été ajoutée.'),
          el('ul', {}, echecs.map(({ element, raison }) => el('li', {}, `${element.fichier.name} : ${raison}`))),
          ...(arret ? [el('p', {}, arret)] : []));
      }
      if (bilan) dire(bilan);
    });
    dessiner();
    ajout.replaceChildren(form);
    ajout.showModal();
    form.querySelector('input[type="radio"]')?.focus();
  }

  /** Une image, réduite deux fois (l'image et sa vignette) puis envoyée ; les réductions sont gardées pour un nouvel essai. */
  async function envoyer(session, element, tag, floutee) {
    if (session.annule) return { statut: 401, corps: {} };
    if (!element.donnees) {
      try {
        element.donnees = {
          image: await reduireImage(element.fichier, { coteMax: COTE_MAX, pixelsMax: Infinity, longueurMax: LONGUEUR_MAX_IMAGE }),
          vignette: await reduireImage(element.fichier, { coteMax: COTE_VIGNETTE, pixelsMax: Infinity, longueurMax: LONGUEUR_MAX_VIGNETTE }),
        };
      } catch {
        throw Object.assign(new Error('image illisible'), { raison: 'Cette image n’a pas pu être lue.' });
      }
    }
    return appeler('POST', '', { ...element.donnees, titre: element.titre || null, tag, floutee });
  }

  /** Les images ajoutées passent en tête ; une image déjà là y remonte. */
  function enTete(neuves) {
    const ids = new Set(neuves.map((i) => i.id));
    for (const id of ids) tuiles.delete(id);
    images = [...new Map(neuves.map((i) => [i.id, i])).values(), ...images.filter((i) => !ids.has(i.id))];
    monter();
    peindre();
  }

  /* ---- les gestes ---- */
  for (const b of $('genres').children) {
    b.addEventListener('click', () => {
      filtres.genre = b.dataset.genre;
      filtres.nom = null;
      peindre();
    });
  }
  cherche.addEventListener('input', () => { filtres.texte = cherche.value.trim(); peindre(); });
  choixLieu.addEventListener('change', () => { filtres.provenance = choixLieu.value; peindre(); });
  $('vide').querySelector('button').addEventListener('click', () => {
    Object.assign(filtres, FILTRES_VIDES);
    cherche.value = '';
    choixLieu.value = '';
    peindre();
  });
  // le fond ferme : appui ET relâchement sur lui (une sélection qui finit dehors ne ferme pas)
  for (const boite of [vis, ajout]) {
    let appuiSurLeFond = false;
    boite.addEventListener('pointerdown', (e) => { appuiSurLeFond = e.target === boite; });
    boite.addEventListener('click', (e) => {
      if (appuiSurLeFond && e.target === boite) boite.close();
      appuiSurLeFond = false;
    });
  }
  vis.addEventListener('close', () => {
    ouverte = null;
    rendreLeFocus();
  });
  vis.addEventListener('keydown', (e) => {
    if (mode !== 'voir') return;
    if (e.key === 'ArrowLeft') aller(-1);
    if (e.key === 'ArrowRight') aller(1);
  });
  // la boîte fermée arrête l'ajout (l'image partie arrive quand même) et libère les aperçus
  ajout.addEventListener('close', () => {
    if (!envoi) return;
    envoi.annule = true;
    envoi.reveiller?.();
    for (const element of envoi.elements) URL.revokeObjectURL(element.url);
    envoi = null;
  });
  const fichiers = $('fichiers');
  $('ajouter').addEventListener('click', () => fichiers.click());
  fichiers.addEventListener('change', () => {
    const choisis = [...(fichiers.files ?? [])];
    fichiers.value = '';
    if (choisis.length) preparerLAjout(choisis);
  });

  async function charger() {
    // pose les dessins (pinceau, robot) dont les boutons de genre se servent, avant la réponse et même sur une galerie vide
    badgeDuTag({ genre: 'artiste', nom: null, proprietaire: null, liens: [] });
    try {
      const reponse = await fetch(`${api}galerie/`);
      if (!reponse.ok) throw new Error(String(reponse.status));
      const donnees = await reponse.json();
      images = donnees.images;
      $('ajouter').hidden = !donnees.ajouter;
    } catch {
      $('indisponible').hidden = false;
      $('filtres').hidden = true;
      $('compte').hidden = true;
      return;
    }
    choixLieu.append(...PROVENANCES.map(([valeur, texte]) => el('option', { value: valeur }, texte)));
    monter();
    peindre();
    if (globalThis.ResizeObserver) {
      let largeur = mur.clientWidth;
      new ResizeObserver(() => {
        if (mur.clientWidth === largeur) return;
        largeur = mur.clientWidth;
        ranger();
      }).observe(mur);
    }
    const voulue = new URLSearchParams(globalThis.location?.search ?? '').get('image');
    if (voulue) ouvrir(voulue);
  }
  charger();
}

const racine = document.querySelector('.galeries');
if (racine?.dataset.api) demarrer(racine);
