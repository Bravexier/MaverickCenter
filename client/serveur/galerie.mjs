// Le service de la galerie des images (R445 et suivantes) : la liste, le tirage de l'accueil, les octets d'une image et les écritures (routes /api/galerie/ :
// serveur/api.mjs). Les droits se vérifient ici : en production il n'y a ni porte ni clé. La liste part des images présentes (fiches que l'appelant voit,
// bestiaire, écus, logo, illustrations) puis cherche leur ligne : une ligne dont l'image n'est plus en place dort.
import { empreinteCourte } from './partage.mjs';
import { enregistrer } from './edition.mjs';
import { SANS_SESSION, estCreateur, imageDuPortrait } from './fiches.mjs';
import { cleDesReglesDeLaFiche } from './regles-de-la-fiche.mjs';
import {
  ErreurGalerie, ecrireLeTag, idDeLaPlace, lireLaLigne, lireToutesLesLignes, moderer, noterLeDepot, peutChangerLeTag, placeDeLId, retirerDesFiches, tagDe,
} from './galerie-tags.mjs';
import { IDS_DES_ECUS } from '../src/lib/ecus.mjs';
import {
  CONTENU_MAX, COTE_MAX, COTE_VIGNETTE, LOGO, TEXTE_DU_LIEN_DES_ECUS, TEXTE_MAX, VIGNETTE_MAX, memeTag, verifierLeTag,
} from '../src/lib/galerie.mjs';
import { dimensionsDesOctets, empreinte as empreinteDuPortrait, estUnPortrait, dimensionsDuPortrait, octetsDuPortrait } from '../src/lib/portrait.mjs';

const RESERVE_AU_CREATEUR = 'Seul un Créateur ajoute, floute, retire ou supprime une image de la galerie.';
const TAG_RESERVE = 'Seuls un Créateur et la personne qui a mis cette image en ligne changent son tag.';
const INTROUVABLE = 'Image introuvable.';
const RAISONS_DE_REFUS = {
  production: 'Cette image vient du bestiaire : elle se supprime sur le site de dev.',
  code: 'Le logo et les écus sont des fichiers du site : ils ne se suppriment pas.',
  sans_joueur: 'Cette image n’est portée que par des fiches détachées, que personne ne modifie.',
};
// jamais au tirage de l'accueil (R455) : un monstre, un écu, le logo
const HORS_DU_TIRAGE = new Set(['bestiaire', 'ecu', 'site']);
const TAILLE_DES_ECUS = { largeur: 100, hauteur: 112 };
const ILLISIBLE = /[\p{Cc}\p{Cs}]/u;

// ---------------------------------------------------------------- les images en place

/**
 * Les portraits du bestiaire, gardés par base tant que le journal ne bouge pas : `monstre` n'a pas de `modifie_le`, les relire à chaque demande coûterait cher.
 * La clé du journal se relit elle-même en entier (portraits journalisés compris) : on ne la recalcule que si quelque chose s'est écrit depuis, par cette
 * connexion (total_changes) ou par une autre (data_version).
 */
const BESTIAIRE = new WeakMap();
const SQL_ECRITURES = "SELECT (SELECT data_version FROM pragma_data_version) || ':' || total_changes() AS ecritures";
function imagesDuBestiaire(db) {
  const { ecritures } = db.prepare(SQL_ECRITURES).get();
  const connues = BESTIAIRE.get(db);
  if (connues?.ecritures === ecritures) return connues.images;
  const cle = cleDesReglesDeLaFiche(db);
  if (connues?.cle === cle) {
    connues.ecritures = ecritures;
    return connues.images;
  }
  // le type et les dimensions d'une image déjà connue ne se relisent pas : l'empreinte la dit
  const deja = new Map(connues?.images.map((i) => [i.empreinte, i]));
  const images = [];
  for (const table of ['monstre', 'monstre_espece']) {
    for (const l of db.prepare(`SELECT id, nom, portrait FROM ${table} WHERE portrait IS NOT NULL ORDER BY id`).iterate()) {
      const empreinte = empreinteDuPortrait(l.portrait);
      let vue = deja.get(empreinte);
      if (!vue) {
        if (!estUnPortrait(l.portrait)) continue;
        vue = { type: l.portrait.slice('data:'.length, l.portrait.indexOf(';')), dimensions: dimensionsDuPortrait(l.portrait) };
      }
      images.push({ table, id: l.id, nom: l.nom, empreinte, type: vue.type, dimensions: vue.dimensions });
    }
  }
  BESTIAIRE.set(db, { ecritures, cle, images });
  return images;
}

/** Les portraits des prétirés et des fiches que l'appelant voit, du plus ancien au plus récent ; l'image se lit par la clé que garde le service des fiches. */
function portraitsVus(db, appelant) {
  const fiches = db.prepare(`
    SELECT p.id, p.nom, p.nature, p.proprietaire_id, p.modifie_le || ':' || octet_length(pp.image) AS cle
    FROM personnage p JOIN personnage_portrait pp ON pp.personnage_id = p.id
    WHERE p.nature = 'pretire' OR p.id IN (SELECT personnage_id FROM v_personnage_visible WHERE utilisateur_id = ?)
    ORDER BY p.cree_le, p.id`).all(appelant.utilisateur);
  return fiches.flatMap((f) => {
    const image = imageDuPortrait(db, f.id, f.cle);
    return image ? [{ ...f, ...image }] : [];
  });
}

const grouper = (liste, cle) => {
  const groupes = new Map();
  for (const element of liste) {
    if (!groupes.has(cle(element))) groupes.set(cle(element), []);
    groupes.get(cle(element)).push(element);
  }
  return groupes;
};

/** Toutes les cartes que `appelant` peut voir, retirées comprises (versImage les tait à qui n'est pas Créateur), par id. */
function inventaire(db, appelant) {
  const lignes = lireToutesLesLignes(db);
  const cartes = new Map();
  const poser = (place, carte) => {
    const id = idDeLaPlace(place);
    cartes.set(id, { id, place, ligne: lignes.get(id) ?? null, ...carte });
  };
  const deFiche = (f) => ({
    titre: f.nom, de: { id: f.id, nom: f.nom }, a_moi: f.proprietaire_id !== null && f.proprietaire_id === appelant.utilisateur,
    empreinte: f.empreinte, type: f.type, dimensions: f.dimensions, octets: { fiche: f.id },
  });

  // les portraits : un prétiré ou le bestiaire, sinon une ligne portrait:<E>, fait l'image « du site » (C2, 1) : une carte, où qu'elle serve
  const fiches = portraitsVus(db, appelant);
  const parImage = grouper(fiches, (f) => f.empreinte);
  const bestiaire = grouper(imagesDuBestiaire(db), (m) => m.empreinte);
  const duSite = new Set(fiches.filter((f) => f.nature === 'pretire').map((f) => f.empreinte));
  for (const e of bestiaire.keys()) duSite.add(e);
  for (const l of lignes.values()) if (l.source === 'portrait') duSite.add(l.empreinte);
  for (const e of duSite) {
    const porteurs = parImage.get(e) ?? [];
    const monstres = bestiaire.get(e) ?? [];
    const pretire = porteurs.find((f) => f.nature === 'pretire');
    const autre = porteurs.find((f) => f.proprietaire_id !== null && f.proprietaire_id === appelant.utilisateur) ?? porteurs[0];
    let carte;
    if (pretire) carte = { provenance: 'pretire', ...deFiche(pretire) };
    else if (monstres.length) {
      const m = monstres[0];
      carte = {
        provenance: 'bestiaire', titre: m.nom, de: { id: m.id, nom: m.nom }, a_moi: false,
        empreinte: e, type: m.type, dimensions: m.dimensions, octets: { table: m.table, id: m.id },
      };
    } else if (autre) carte = { provenance: 'personnage', ...deFiche(autre) };
    else continue; // la ligne dort
    poser({ source: 'portrait', empreinte: e }, { ...carte, porteurs: { fiches: porteurs, bestiaire: monstres } });
  }
  for (const f of fiches) {
    if (duSite.has(f.empreinte)) continue;
    poser({ source: 'fiche', personnage_id: f.id, empreinte: f.empreinte }, {
      provenance: 'personnage', ...deFiche(f), joueur: f.proprietaire_id, nature: f.nature, porteurs: { fiches: parImage.get(f.empreinte), bestiaire: [] },
    });
  }

  // les images du code : des fichiers du site, sans octets à servir
  const duCode = { de: null, a_moi: false, empreinte: null, type: null };
  poser(placeDeLId(LOGO.id), { ...duCode, provenance: 'site', titre: LOGO.titre, fichier: LOGO.fichier, dimensions: { largeur: LOGO.largeur, hauteur: LOGO.hauteur } });
  for (const m of db.prepare('SELECT nom, nom_cle FROM magie ORDER BY ordre').all()) {
    if (!IDS_DES_ECUS.includes(m.nom_cle)) continue;
    poser({ source: 'site', cle: `ecu-${m.nom_cle}` }, { ...duCode, provenance: 'ecu', titre: `Écu ${m.nom}`, fichier: `ecus/${m.nom_cle}-relief.svg`, dimensions: TAILLE_DES_ECUS });
  }

  // les illustrations : celles qui ont encore leur fichier (jamais lu ici : seulement son type et ses dimensions)
  for (const f of db.prepare('SELECT image_id, type, largeur, hauteur FROM galerie_fichier').all()) {
    const ligne = lignes.get(f.image_id);
    poser({ source: 'illustration', empreinte: ligne.empreinte }, {
      provenance: 'illustration', titre: ligne.titre, de: null, a_moi: false, empreinte: ligne.empreinte, type: f.type,
      dimensions: { largeur: f.largeur, hauteur: f.hauteur }, vignette: true, octets: { illustration: f.image_id },
    });
  }
  return cartes;
}

// ---------------------------------------------------------------- ce que l'appelant voit et peut faire

const retiree = (carte) => Boolean(carte.ligne?.retiree_le || carte.ligne?.supprimee_le);
const visible = (carte, appelant) => Boolean(carte) && (!retiree(carte) || estCreateur(appelant));

/** La suppression totale d'une image (C2, 9), pour un Créateur, qui voit toutes les fiches : possible ou non, ce qui la perdrait, ce qui la garderait. */
function suppressionTotale(carte, edition) {
  const impossible = (raison) => ({ possible: false, raison, efface: null, reste: null });
  if (carte.place.source === 'illustration') return { possible: true, raison: null, efface: null, reste: null };
  if (carte.place.source === 'site') return impossible('code');
  const efface = { fiches: 0, bestiaire: false };
  const reste = { fiches: 0, bestiaire: false };
  if (carte.place.source === 'fiche') {
    if (carte.nature === 'detachee') return impossible('sans_joueur');
    efface.fiches = 1;
    reste.fiches = carte.porteurs.fiches.length - 1;
  } else {
    for (const f of carte.porteurs.fiches) (f.nature === 'detachee' ? reste : efface).fiches += 1;
    if (carte.porteurs.bestiaire.length) (edition ? efface : reste).bestiaire = true;
    if (!efface.fiches && !efface.bestiaire) return impossible(reste.bestiaire ? 'production' : 'sans_joueur');
  }
  return { possible: true, raison: null, efface, reste: reste.fiches || reste.bestiaire ? reste : null };
}

/** La carte telle que la rend le service (C5). `noms` : les noms affichés des comptes, vide pour un appelant sans compte. */
function versImage(db, carte, appelant, { edition, noms }) {
  const createur = estCreateur(appelant);
  const { ligne, id, place } = carte;
  const tag = tagDe(db, place, ligne);
  const titre = carte.titre ?? null;
  const floutee = Boolean(ligne?.floutee);
  const enRetrait = retiree(carte);
  const joueurId = carte.joueur ?? null;
  const depositaire = ligne?.mise_en_ligne_par ?? (place.source === 'fiche' ? joueurId : null);
  return {
    id,
    provenance: carte.provenance,
    titre,
    de: carte.de,
    a_moi: carte.a_moi,
    tag,
    lien_texte: carte.provenance === 'ecu' && !ligne?.tag ? TEXTE_DU_LIEN_DES_ECUS : null,
    floutee,
    retiree: enRetrait,
    largeur: carte.dimensions?.largeur ?? null,
    hauteur: carte.dimensions?.hauteur ?? null,
    empreinte: carte.empreinte,
    fichier: carte.fichier ?? null,
    vignette: Boolean(carte.vignette),
    mise_en_ligne: { le: ligne?.mise_en_ligne_le ?? null, par: noms.get(depositaire) ?? null, par_moi: Boolean(appelant.utilisateur) && depositaire === appelant.utilisateur },
    version: empreinteCourte(JSON.stringify([id, tag, titre, floutee, enRetrait])),
    modifiable: peutChangerLeTag({ ligne, joueurId }, appelant),
    floutable: createur,
    supprimable: createur,
    totale: createur ? suppressionTotale(carte, edition) : { possible: false, raison: null, efface: null, reste: null },
  };
}

const nomsDesComptes = (db, appelant) => new Map(appelant.utilisateur ? db.prepare('SELECT id, nom_affichage FROM utilisateur').all().map((c) => [c.id, c.nom_affichage]) : []);

/** L'image `id` telle que `appelant` la voit, ou null. */
function imageVue(db, id, appelant, edition) {
  const carte = inventaire(db, appelant).get(id);
  return visible(carte, appelant) ? versImage(db, carte, appelant, { edition, noms: nomsDesComptes(db, appelant) }) : null;
}

/** La carte `id` visible de l'appelant, sinon 404 (une image qu'il ne voit nulle part n'existe pas pour lui). */
function carteVue(db, id, appelant) {
  const carte = inventaire(db, appelant).get(id);
  if (!visible(carte, appelant)) throw new ErreurGalerie(404, INTROUVABLE);
  return carte;
}

/** GET /api/galerie/ : { ajouter, images }, dans un ordre mêlé et stable. */
export function listerLaGalerie(db, appelant, { edition }) {
  const noms = nomsDesComptes(db, appelant);
  const images = [...inventaire(db, appelant).values()].filter((c) => visible(c, appelant))
    .map((c) => [empreinteCourte(c.id), versImage(db, c, appelant, { edition, noms })])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, image]) => image);
  return { ajouter: estCreateur(appelant), images };
}

/** GET /api/galerie/?hasard=n (R455) : au plus `n` images au hasard, vues comme par un visiteur sans compte quel que soit l'appelant. */
export function tirerAuHasard(db, n, { hasard = Math.random } = {}) {
  const images = listerLaGalerie(db, SANS_SESSION, { edition: false }).images.filter((i) => !i.floutee && !i.retiree && !HORS_DU_TIRAGE.has(i.provenance));
  const tirees = Math.min(n, images.length);
  for (let i = 0; i < tirees; i += 1) {
    const j = i + Math.floor(hasard() * (images.length - i));
    [images[i], images[j]] = [images[j], images[i]];
  }
  return { images: images.slice(0, tirees) };
}

/** Les octets d'une image, ou de la vignette d'une illustration : { empreinte, type, provenance, octets() }, ou null (le droit de la voir est revérifié ici). */
export function imageDeLaGalerie(db, id, appelant, { vignette = false } = {}) {
  const carte = inventaire(db, appelant).get(id);
  if (!visible(carte, appelant) || !carte.octets || (vignette && !carte.vignette)) return null;
  const { fiche, table, illustration } = carte.octets;
  const octets = () => {
    if (illustration) return db.prepare(`SELECT ${vignette ? 'vignette' : 'contenu'} AS o FROM galerie_fichier WHERE image_id = ?`).get(illustration)?.o ?? null;
    if (fiche) return octetsDuPortrait(db.prepare('SELECT image FROM personnage_portrait WHERE personnage_id = ?').get(fiche)?.image);
    // `table` : 'monstre' ou 'monstre_espece', posé par imagesDuBestiaire
    return octetsDuPortrait(db.prepare(`SELECT portrait FROM ${table} WHERE id = ?`).get(carte.octets.id)?.portrait);
  };
  return { empreinte: carte.empreinte, type: carte.type, provenance: carte.provenance, octets };
}

// ---------------------------------------------------------------- les écritures

function enTransaction(db, agir) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const rendu = agir();
    db.exec('COMMIT');
    return rendu;
  } catch (e) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // déjà annulée par SQLite (erreur grave) : l'erreur d'origine passe
    }
    throw e;
  }
}

const refusDuCorps = (problemes) => new ErreurGalerie(400, 'L’image n’a pas été enregistrée.', { problemes });

/** Le tag vérifié d'un corps, ses problèmes ajoutés à la liste. */
function tagDuCorps(recu, problemes) {
  const { tag, problemes: defauts } = verifierLeTag(recu);
  problemes.push(...defauts);
  return tag;
}

/** Un titre rogné, null s'il est vide. */
function titreDuCorps(recu, problemes) {
  if (recu === null || recu === undefined) return null;
  const titre = typeof recu === 'string' ? recu.trim() : null;
  if (titre === null || titre.length > TEXTE_MAX || ILLISIBLE.test(titre)) problemes.push(`Titre : un texte de ${TEXTE_MAX} caractères au plus.`);
  return titre || null;
}

/** Les octets, le type et les dimensions d'une data URL reçue, ou null (avec sa raison) : WebP ou JPEG, dans les bornes de la base (lib/galerie.mjs). */
function fichierRecu(donnees, nom, { poids, cote }, problemes) {
  const type = /^data:(image\/(?:webp|jpeg));base64,/.exec(typeof donnees === 'string' ? donnees : '')?.[1];
  // au-delà du double de la borne, on ne décode pas
  const octets = type && donnees.length <= poids * 2 ? octetsDuPortrait(donnees) : null;
  const dimensions = dimensionsDesOctets(octets);
  const duType = octets && (type === 'image/webp' ? octets[0] === 0x52 : octets[0] === 0xff);
  if (type && (donnees.length > poids * 2 || octets?.length > poids)) {
    problemes.push(`${nom} : ${poids} octets au plus.`);
    return null;
  }
  if (!duType || !dimensions?.largeur || !dimensions.hauteur) {
    problemes.push(`${nom} : une image WebP ou JPEG est attendue.`);
    return null;
  }
  if (dimensions.largeur > cote || dimensions.hauteur > cote) {
    problemes.push(`${nom} : ${cote} pixels de côté au plus.`);
    return null;
  }
  return { type, octets, ...dimensions };
}

/** POST /api/galerie/ { image, vignette, titre, tag, floutee } : une illustration, par un Créateur ou la clé de dépôt (R447, R456) → { image, deja }. */
export function ajouterUneImage(db, corps, { appelant, parCle = false, maintenant = new Date() }) {
  const createur = estCreateur(appelant);
  if (!createur && !parCle) throw new ErreurGalerie(403, RESERVE_AU_CREATEUR);
  const problemes = [];
  const image = fichierRecu(corps?.image, 'Image', { poids: CONTENU_MAX, cote: COTE_MAX }, problemes);
  const vignette = fichierRecu(corps?.vignette, 'Vignette', { poids: VIGNETTE_MAX, cote: COTE_VIGNETTE }, problemes);
  if (image && vignette && image.type !== vignette.type) problemes.push('L’image et sa vignette sont du même type.');
  const titre = titreDuCorps(corps?.titre, problemes);
  const tag = tagDuCorps(corps?.tag, problemes);
  if (corps?.floutee !== undefined && typeof corps.floutee !== 'boolean') problemes.push('Nudité : vrai ou faux est attendu.');
  if (problemes.length) throw refusDuCorps(problemes);
  const place = { source: 'illustration', empreinte: empreinteCourte(image.octets) };
  const id = idDeLaPlace(place);
  const deja = enTransaction(db, () => {
    if (db.prepare('SELECT 1 FROM galerie_fichier WHERE image_id = ?').get(id)) return true;
    if (lireLaLigne(db, place)?.supprimee_le && !createur) throw new ErreurGalerie(409, 'Cette image a été supprimée : seul un Créateur la remet.');
    // une clé n'a pas de compte : ses images ne disent pas qui les a mises en ligne
    noterLeDepot(db, place, { tag, titre }, { auteur: createur ? appelant.utilisateur : null, maintenant });
    if (corps.floutee) moderer(db, place, { floutee: true }, { maintenant });
    db.prepare('INSERT INTO galerie_fichier (image_id, type, largeur, hauteur, vignette, contenu) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, image.type, image.largeur, image.hauteur, vignette.octets, image.octets);
    return false;
  });
  return { image: imageVue(db, id, appelant, false), deja };
}

/** POST /api/galerie/ { id, tag } : dire qui a fait une image du site en place qui n'a pas de tag écrit (R456) → { image, deja }. */
export function direLAuteur(db, { id, tag: recu } = {}, { appelant, parCle = false, edition = false, maintenant = new Date() }) {
  if (!estCreateur(appelant) && !parCle) throw new ErreurGalerie(403, RESERVE_AU_CREATEUR);
  const place = placeDeLId(id);
  if (place?.source !== 'portrait') throw new ErreurGalerie(400, 'Seule une image d’un prétiré ou du bestiaire reçoit son auteur ainsi.');
  const problemes = [];
  const tag = tagDuCorps(recu, problemes);
  if (problemes.length) throw refusDuCorps(problemes);
  const deja = enTransaction(db, () => {
    const carte = carteVue(db, id, appelant);
    if (carte.provenance !== 'pretire' && carte.provenance !== 'bestiaire') throw new ErreurGalerie(404, INTROUVABLE);
    if (!carte.ligne?.tag) {
      ecrireLeTag(db, place, { tag }, { maintenant });
      return false;
    }
    if (!memeTag(carte.ligne.tag, tag)) throw new ErreurGalerie(409, 'Le tag de cette image est déjà écrit.', { image: imageVue(db, id, appelant, edition) });
    return true;
  });
  return { image: imageVue(db, id, appelant, edition), deja };
}

/** La version lue par l'appelant doit être celle de l'image : sinon 409 avec l'image à jour. */
function exigerLaVersion(db, carte, version, appelant, edition) {
  const image = versImage(db, carte, appelant, { edition, noms: nomsDesComptes(db, appelant) });
  if (version !== image.version) throw new ErreurGalerie(409, 'Cette image a changé entre-temps : rechargez la galerie.', { image });
  return image;
}

/** PUT /api/galerie/<id>/ { version, tag?, titre?, floutee?, retiree?: false } : un champ absent ne change pas (R448)
 * → { image, tagEcrit, moderee } (les deux derniers : ce qui a vraiment changé, pour le journal, hors de la réponse). */
export function modifierUneImage(db, id, corps, { appelant, edition, maintenant = new Date() }) {
  return enTransaction(db, () => {
    const carte = carteVue(db, id, appelant);
    // le droit d'abord, même sans rien changer (C8) : ni ligne au journal, ni carte rendue à qui n'a pas le droit
    if (!peutChangerLeTag({ ligne: carte.ligne, joueurId: carte.joueur ?? null }, appelant)) throw new ErreurGalerie(403, TAG_RESERVE);
    const problemes = [];
    const tag = corps?.tag === undefined ? undefined : tagDuCorps(corps.tag, problemes);
    const titre = corps?.titre === undefined ? undefined : titreDuCorps(corps.titre, problemes);
    if (titre !== undefined && carte.place.source !== 'illustration') problemes.push('Seule une illustration a un titre.');
    if (corps?.floutee !== undefined && typeof corps.floutee !== 'boolean') problemes.push('Nudité : vrai ou faux est attendu.');
    if (corps?.retiree !== undefined && corps.retiree !== false) problemes.push('Une image se retire en la supprimant ; ici, elle se remet seulement.');
    if (problemes.length) throw refusDuCorps(problemes);
    const vue = versImage(db, carte, appelant, { edition, noms: new Map() });
    const modere = corps?.retiree !== undefined || (corps?.floutee !== undefined && corps.floutee !== vue.floutee);
    if (modere && !estCreateur(appelant)) throw new ErreurGalerie(403, RESERVE_AU_CREATEUR);
    exigerLaVersion(db, carte, corps?.version, appelant, edition);
    // le formulaire renvoie le tag affiché : celui par défaut, renvoyé tel quel, ne s'écrit pas (il gagnerait la copie entre les sites)
    const inchange = tag && !carte.ligne?.tag && memeTag(tag, vue.tag);
    const tagEcrit = ecrireLeTag(db, carte.place, { tag: inchange ? undefined : tag, titre }, { maintenant });
    const moderee = moderer(db, carte.place, { floutee: corps?.floutee, ...(corps?.retiree === false ? { retiree: false, supprimee: false } : {}) }, { maintenant });
    return { image: imageVue(db, id, appelant, edition), tagEcrit, moderee };
  });
}

/**
 * DELETE /api/galerie/<id>/ { version } (R449) : retire l'image de la galerie → { image } ; `totale`, et toujours pour une illustration, l'efface →
 * { supprimee: id }. `change` (hors de la réponse) : faux si l'image était déjà retirée.
 */
export function retirerUneImage(db, id, corps, { appelant, edition, totale = false, maintenant = new Date() }) {
  const carte = carteVue(db, id, appelant);
  if (!estCreateur(appelant)) throw new ErreurGalerie(403, RESERVE_AU_CREATEUR);
  exigerLaVersion(db, carte, corps?.version, appelant, edition);
  const { place } = carte;
  const tracer = () => moderer(db, place, { supprimee: true }, { maintenant });
  if (place.source === 'illustration') {
    enTransaction(db, () => {
      db.prepare('DELETE FROM galerie_fichier WHERE image_id = ?').run(id);
      tracer();
    });
    return { supprimee: id, change: true };
  }
  if (!totale) {
    const change = enTransaction(db, () => moderer(db, place, { retiree: true }, { maintenant }));
    return { image: imageVue(db, id, appelant, edition), change };
  }
  const { possible, raison } = suppressionTotale(carte, edition);
  if (!possible) throw new ErreurGalerie(403, RAISONS_DE_REFUS[raison], { raison });
  // le bestiaire d'abord, par le journal d'édition (sa propre transaction) : un refus ne laisse aucune fiche touchée
  const monstres = edition ? carte.porteurs.bestiaire : [];
  if (monstres.length) {
    enregistrer(db, {
      page: 'bestiaire/',
      operations: monstres.map((m) => ({ op: 'modifier', table: m.table, cle: { id: m.id }, valeurs: { portrait: null }, avant: { portrait: { empreinte: m.empreinte } } })),
    }, { voie: 'route', auteurId: appelant.utilisateur });
  }
  // portée par le seul bestiaire : pas de trace, le contenu passe par la mise à jour, et une annulation du lot la remet
  if (carte.porteurs.fiches.length) {
    enTransaction(db, () => {
      retirerDesFiches(db, place, { maintenant });
      tracer();
    });
  }
  return { supprimee: id, change: true };
}
