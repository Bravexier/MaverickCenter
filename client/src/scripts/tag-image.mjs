// Le tag d'une image à l'écran (décisions R445 et suivantes) : le badge (qui l'a faite, artiste ou IA) et le formulaire qui le demande, communs à la galerie,
// à la boîte « Recadrer le portrait » (scripts/portrait.mjs) et au bestiaire. Règles pures : lib/galerie.mjs. Tout texte passe par textContent.
import css from '../styles/galerie/tag.css?raw';
import { TEXTE_MAX, lireLesLiens, tagCourt, tagLong } from '../lib/galerie.mjs';

/** La feuille des tags, insérée une fois dans la page. */
function insererStyle() {
  if (document.querySelector('style[data-tag-image]')) return;
  const style = document.createElement('style');
  style.dataset.tagImage = '';
  style.textContent = css;
  document.head.append(style);
}

function el(nom, classe, ...enfants) {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  e.append(...enfants.filter(Boolean));
  return e;
}

/** Le badge d'un tag : le texte court, ou le texte entier en grand ; l'icône (pinceau ou robot) est un masque CSS. */
export function badgeDuTag(tag, { grand = false } = {}) {
  insererStyle();
  const texte = el('span', '', (grand ? tagLong : tagCourt)(tag));
  return el('span', `tag-image${tag.genre === 'ia' ? ' tag-image--ia' : ''}${grand ? ' tag-image--grand' : ''}`, texte);
}

let numero = 0;

// Un bouton du pointeur est-il enfoncé ? L'erreur d'une adresse, montrée à la perte du focus, attend alors le relâchement : parue entre l'appui et le
// relâchement, elle déplacerait le bouton visé et le clic tomberait à côté.
let appuye = false;
const suivis = new WeakSet();

function suivreLePointeur() {
  if (suivis.has(document)) return;
  suivis.add(document);
  document.addEventListener('pointerdown', () => { appuye = true; }, true);
  for (const fin of ['pointerup', 'pointercancel', 'contextmenu']) document.addEventListener(fin, () => { appuye = false; }, true);
}

/** `action` tout de suite, ou, bouton enfoncé, après le relâchement et le clic qui le suit. */
function apresLeRelachement(action) {
  if (!appuye) return action();
  const suite = () => {
    for (const fin of ['pointerup', 'pointercancel', 'contextmenu']) document.removeEventListener(fin, suite, true);
    setTimeout(action);
  };
  for (const fin of ['pointerup', 'pointercancel', 'contextmenu']) document.addEventListener(fin, suite, true);
}

/**
 * Le formulaire du tag. `tag` null : aucun genre coché ; `titre` et `flou` : le champ n'existe que s'ils sont donnés ; `surChange(genreChoisi)` à chaque
 * saisie et une fois au départ. `lire()` rend { tag, titre?, floutee? } ; `valide()` montre ce qui manque ou cloche et rend false.
 */
export function formulaireDuTag({ tag = null, titre, flou, surChange } = {}) {
  insererStyle();
  suivreLePointeur();
  const n = ++numero;
  let genre = tag?.genre ?? null;

  const champ = (nom, libelle, valeur, { aide, lignes, longueur } = {}) => {
    const saisie = el(lignes ? 'textarea' : 'input');
    saisie.setAttribute('name', `tag-${nom}`);
    saisie.setAttribute('autocomplete', 'off');
    saisie.setAttribute('spellcheck', 'false');
    if (longueur) saisie.setAttribute('maxlength', String(longueur));
    if (lignes) {
      saisie.setAttribute('rows', String(lignes));
      saisie.setAttribute('placeholder', 'https://…');
    }
    saisie.value = valeur ?? '';
    saisie.addEventListener('input', () => maj());
    const intitule = el('span', '', libelle, aide && ' ', aide && el('small', '', aide));
    return { saisie, bloc: el('label', 'tag-champ', intitule, saisie) };
  };
  const artiste = champ('artiste', 'Nom de l’artiste', tag?.genre === 'artiste' ? tag.nom : '', { longueur: TEXTE_MAX });
  const ia = champ('ia', 'Nom de l’IA', tag?.genre === 'ia' ? tag.nom : '', { longueur: TEXTE_MAX });
  const proprietaire = champ('proprietaire', 'Propriétaire de l’IA', tag?.proprietaire, { longueur: TEXTE_MAX });
  const liens = champ('liens', 'Liens', (tag?.liens ?? []).join('\n'), { aide: 'une adresse par ligne', lignes: 3 });
  const champTitre = titre === undefined ? null : champ('titre', 'Titre', titre, { aide: 'facultatif', longueur: TEXTE_MAX });

  const erreur = el('p', 'tag-erreur');
  erreur.id = `tag-erreur-${n}`;
  erreur.setAttribute('role', 'alert');
  erreur.hidden = true;
  liens.saisie.setAttribute('aria-describedby', erreur.id);
  liens.saisie.addEventListener('blur', () => apresLeRelachement(maj));
  const corps = el('div', 'tag-champs', artiste.bloc, ia.bloc, proprietaire.bloc, liens.bloc, erreur, el('small', '', 'Laissez vide ce que vous ne savez pas.'));

  const choix = (valeur, texte) => {
    const radio = el('input');
    radio.setAttribute('type', 'radio');
    radio.setAttribute('name', `tag-genre-${n}`);
    radio.setAttribute('value', valeur);
    radio.value = valeur;
    radio.checked = genre === valeur;
    radio.addEventListener('change', () => {
      genre = valeur;
      maj();
    });
    const dessin = el('span');
    dessin.setAttribute('aria-hidden', 'true');
    return el('label', valeur === 'ia' ? 'tag-genre--ia' : '', radio, dessin, texte);
  };
  const question = el('fieldset', 'tag-champs', el('legend', '', 'Qui a fait cette image ?'), el('div', 'tag-genre', choix('artiste', 'Un artiste'), choix('ia', 'Une IA')));

  let caseFlou = null;
  if (flou !== undefined) {
    caseFlou = el('input');
    caseFlou.setAttribute('type', 'checkbox');
    caseFlou.setAttribute('name', 'tag-flou');
    caseFlou.checked = Boolean(flou);
    caseFlou.addEventListener('change', () => maj());
  }

  const apercu = el('div', 'tag-apercu');
  apercu.setAttribute('aria-live', 'polite');
  const racine = el('div', 'tag-champs', champTitre?.bloc, question, corps, caseFlou && el('label', 'tag-flou', caseFlou, 'Nudité : flouter l’image'), apercu);

  const lire = () => {
    const rogne = (c) => c.saisie.value.trim() || null;
    const lu = genre && {
      genre,
      nom: rogne(genre === 'ia' ? ia : artiste),
      proprietaire: genre === 'ia' ? rogne(proprietaire) : null,
      liens: lireLesLiens(liens.saisie.value).liens,
    };
    return {
      tag: lu,
      ...(champTitre ? { titre: rogne(champTitre) } : {}),
      ...(caseFlou ? { floutee: caseFlou.checked } : {}),
    };
  };

  // L'erreur d'une adresse attend qu'on quitte le champ (on ne la montre pas au milieu de la frappe), sauf quand on valide.
  function maj(tout = false) {
    corps.hidden = !genre;
    artiste.bloc.hidden = genre !== 'artiste';
    ia.bloc.hidden = genre !== 'ia';
    proprietaire.bloc.hidden = genre !== 'ia';
    const defaut = lireLesLiens(liens.saisie.value).erreur;
    erreur.textContent = defaut ?? '';
    erreur.hidden = !defaut || (!tout && document.activeElement === liens.saisie);
    liens.saisie.setAttribute('aria-invalid', String(!erreur.hidden));
    apercu.classList.remove('tag-erreur');
    apercu.replaceChildren(...(genre ? ['Tag affiché :', badgeDuTag(lire().tag, { grand: true })] : ['Cochez « Un artiste » ou « Une IA » pour continuer.']));
    surChange?.(Boolean(genre));
  }
  maj();

  const valide = () => {
    maj(true);
    if (!genre) {
      apercu.classList.add('tag-erreur');
      return false;
    }
    return erreur.hidden;
  };

  return { racine, lire, valide };
}
