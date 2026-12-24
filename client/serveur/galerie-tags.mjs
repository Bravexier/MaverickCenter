// Les lignes de galerie_image et le tag d'une image (R445 et suivantes), dans la transaction de l'appelant : rien ici n'ouvre ni ne ferme une transaction.
// Module de base, sans cycle : le service des fiches, l'édition et la copie entre les sites s'en servent ; il n'importe aucun d'eux.
// `appelant` : { utilisateur, niveau } de la session ; `auteur` : id de compte ou null ; `maintenant` : une Date.
//
// Une image a une « place » : { source: 'portrait' | 'illustration', empreinte }, { source: 'fiche', personnage_id, empreinte } ou { source: 'site', cle }.
// Sans les tables (base d'avant la migration 0194, rendue quand une reconstruction échoue), les lectures rendent null et les écritures n'écrivent rien :
// c'est à l'appelant de refuser ce qui serait perdu (aLaGalerie).
import { sansImage } from '../src/lib/biographie.mjs';
import { LOGO, memeTag, tagParDefaut } from '../src/lib/galerie.mjs';
import { empreinte as empreinteDuPortrait, estUnPortrait, octetsDuPortrait } from '../src/lib/portrait.mjs';
import { ErreurHttp, empreinteCourte } from './partage.mjs';
import { instant } from './instant.mjs';

export class ErreurGalerie extends ErreurHttp {}

/** Vrai si la base porte la galerie. */
export const aLaGalerie = (db) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'galerie_image'").get());

/** L'identifiant d'une place (C2) : il dit l'image, le même sur les deux sites. */
export function idDeLaPlace(place) {
  if (place.source === 'site') return `site:${place.cle}`;
  if (place.source === 'fiche') return `fiche:${place.personnage_id}:${place.empreinte}`;
  return `${place.source}:${place.empreinte}`;
}

/** La place d'un identifiant, ou null. Un id de fiche se lit par la fin : l'empreinte, et avant elle la fiche. */
export function placeDeLId(id) {
  const texte = String(id ?? '');
  let m = /^(portrait|illustration):([0-9a-f]{16})$/.exec(texte);
  if (m) return { source: m[1], empreinte: m[2] };
  m = /^fiche:(.+):([0-9a-f]{16})$/.exec(texte);
  if (m) return { source: 'fiche', personnage_id: m[1], empreinte: m[2] };
  m = /^site:(.+)$/.exec(texte);
  return m ? { source: 'site', cle: m[1] } : null;
}

// octet_length d'abord : deux images de tailles différentes ne se lisent pas jusqu'au bout
const PORTE_PAR_LE_SITE = [
  "SELECT 1 FROM personnage_portrait pp JOIN personnage p ON p.id = pp.personnage_id WHERE p.nature = 'pretire' AND octet_length(pp.image) = octet_length(?1) AND pp.image = ?1 LIMIT 1",
  'SELECT 1 FROM monstre WHERE portrait IS NOT NULL AND octet_length(portrait) = octet_length(?1) AND portrait = ?1 LIMIT 1',
  'SELECT 1 FROM monstre_espece WHERE portrait IS NOT NULL AND octet_length(portrait) = octet_length(?1) AND portrait = ?1 LIMIT 1',
];

/** Vrai si la base porte les images de biographie (migration 0196). */
export const aLesImagesDeBiographie = (db) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'personnage_biographie_image'").get());

// par l'empreinte, qui dit le contenu : la clé (personnage_id, empreinte) évite de lire les images
const PORTE_PAR_UNE_BIOGRAPHIE_DE_PRETIRE = "SELECT 1 FROM personnage p JOIN personnage_biographie_image b ON b.personnage_id = p.id WHERE p.nature = 'pretire' AND b.empreinte = ? LIMIT 1";

/** Une image (data URL) est « du site » dès qu'un prétiré (portrait ou biographie) ou le bestiaire la porte, ou qu'une ligne portrait:<empreinte> existe (C2, 1). */
export function estDuSite(db, image) {
  if (typeof image !== 'string' || !image) return false;
  if (PORTE_PAR_LE_SITE.some((sql) => db.prepare(sql).get(image))) return true;
  if (aLesImagesDeBiographie(db) && db.prepare(PORTE_PAR_UNE_BIOGRAPHIE_DE_PRETIRE).get(empreinteDuPortrait(image))) return true;
  return aLaGalerie(db) && Boolean(db.prepare('SELECT 1 FROM galerie_image WHERE id = ?').get(`portrait:${empreinteDuPortrait(image)}`));
}

/** Le portrait d'une fiche : { nature, proprietaire_id, image }, ou null sans image lisible. */
function portraitDe(db, personnageId) {
  const f = db.prepare('SELECT p.nature, p.proprietaire_id, pp.image FROM personnage p JOIN personnage_portrait pp ON pp.personnage_id = p.id WHERE p.id = ?').get(personnageId);
  return f && estUnPortrait(f.image) ? f : null;
}

/** La place du portrait d'une fiche : `portrait` pour un prétiré ou une image du site, sinon `fiche` ; null sans portrait. */
export function placeDuPortrait(db, personnageId) {
  if (!aLaGalerie(db)) return null;
  const f = portraitDe(db, personnageId);
  return f ? placeDeLImage(db, personnageId, f.image, f.nature) : null;
}

/** La place d'une image (data URL) posée sur une fiche, portrait ou biographie (R447) : une seule carte et un seul tag pour les deux. */
export function placeDeLImage(db, personnageId, image, nature) {
  const empreinte = empreinteDuPortrait(image);
  return nature === 'pretire' || estDuSite(db, image) ? { source: 'portrait', empreinte } : { source: 'fiche', personnage_id: personnageId, empreinte };
}

/** Le tag écrit d'une ligne (ou null), avec ses liens. */
const tagDeLaLigne = (ligne, liens) => (ligne.genre === null ? null : { genre: ligne.genre, nom: ligne.nom, proprietaire: ligne.proprietaire, liens });

/** La ligne d'une place, colonnes et `tag` (null : aucun écrit), ou null. */
export function lireLaLigne(db, place) {
  if (!aLaGalerie(db)) return null;
  const id = idDeLaPlace(place);
  const ligne = db.prepare('SELECT * FROM galerie_image WHERE id = ?').get(id);
  if (!ligne) return null;
  const liens = db.prepare('SELECT url FROM galerie_lien WHERE image_id = ? ORDER BY rang').all(id).map((l) => l.url);
  return { ...ligne, tag: tagDeLaLigne(ligne, liens) };
}

/** Toutes les lignes avec leur tag, par id, en deux requêtes : la liste de la galerie n'en fait pas une par image. */
export function lireToutesLesLignes(db) {
  const liens = new Map();
  for (const l of db.prepare('SELECT image_id, url FROM galerie_lien ORDER BY image_id, rang').all()) {
    if (!liens.has(l.image_id)) liens.set(l.image_id, []);
    liens.get(l.image_id).push(l.url);
  }
  return new Map(db.prepare('SELECT * FROM galerie_image').all().map((l) => [l.id, { ...l, tag: tagDeLaLigne(l, liens.get(l.id) ?? []) }]));
}

/** Les noms sous lesquels le site affiche l'auteur des écus : son pseudo Discord (R317 : « ne retenir que "Lodjay" ») et celui de son tag (R453). */
const NOMS_DU_COMPTE_DES_ECUS = ['lodjay', 'bravexier'];

/**
 * Le lien des écus (R453) : le compte Discord du seul Créateur dont le nom affiché contient l'un de ces noms ; aucune adresse ni identifiant dans le dépôt.
 * null s'il y en a zéro ou plusieurs : le tag garde alors son texte, sans lien.
 */
export function lienDuCompteDesEcus(db) {
  const reconnu = (nom) => {
    const net = nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    return NOMS_DU_COMPTE_DES_ECUS.some((n) => net.includes(n));
  };
  const comptes = db.prepare("SELECT discord_id, nom_affichage FROM utilisateur WHERE niveau = 'createur'").all().filter((c) => reconnu(c.nom_affichage));
  if (comptes.length !== 1 || !/^\d{15,25}$/.test(comptes[0].discord_id)) return null;
  return `https://discord.com/users/${comptes[0].discord_id}`;
}

/** Le tag affiché d'une image (C2, 5) : celui de sa ligne, sinon celui par défaut (celui d'un écu reçoit le lien du compte). */
export function tagDe(db, place, ligne) {
  if (ligne?.tag) return ligne.tag;
  const tag = tagParDefaut(idDeLaPlace(place));
  if (place.source === 'site' && place.cle !== LOGO.id.slice('site:'.length)) {
    const lien = lienDuCompteDesEcus(db);
    if (lien) tag.liens = [lien];
  }
  return tag;
}

/** Droits de C8 : un Créateur, qui a mis l'image en ligne, ou, pour une image `fiche:`, le joueur de la fiche (`joueurId`). Jamais une clé (elle n'a pas de compte). */
export function peutChangerLeTag({ ligne, joueurId = null }, appelant) {
  const moi = appelant?.utilisateur;
  if (!moi) return false;
  return appelant.niveau === 'createur' || ligne?.mise_en_ligne_par === moi || joueurId === moi;
}

/** Écrit `colonnes` sur la ligne de la place, créée au besoin. Les noms de colonnes viennent de ce module, jamais d'une requête. */
function ecrire(db, place, colonnes) {
  const id = idDeLaPlace(place);
  const noms = Object.keys(colonnes);
  if (db.prepare('SELECT 1 FROM galerie_image WHERE id = ?').get(id)) {
    if (noms.length) db.prepare(`UPDATE galerie_image SET ${noms.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(...noms.map((c) => colonnes[c]), id);
    return;
  }
  const neuve = { id, source: place.source, personnage_id: place.personnage_id ?? null, empreinte: place.empreinte ?? null, ...colonnes };
  const toutes = Object.keys(neuve);
  db.prepare(`INSERT INTO galerie_image (${toutes.join(', ')}) VALUES (${toutes.map(() => '?').join(', ')})`).run(...toutes.map((c) => neuve[c]));
}

/** Les liens d'une ligne, remplacés d'un bloc. */
function poserLesLiens(db, id, liens) {
  db.prepare('DELETE FROM galerie_lien WHERE image_id = ?').run(id);
  const poser = db.prepare('INSERT INTO galerie_lien (image_id, rang, url) VALUES (?, ?, ?)');
  liens.forEach((url, i) => poser.run(id, i + 1, url));
}

/** Les colonnes et les liens qui changent entre la ligne et le tag et le titre demandés (undefined : inchangé) ; null si rien ne change. */
function changementDuTag(ligne, { tag, titre }, maintenant) {
  const tagChange = Boolean(tag) && !memeTag(ligne?.tag ?? null, tag);
  const titreChange = titre !== undefined && (titre ?? null) !== (ligne?.titre ?? null);
  if (!tagChange && !titreChange) return null;
  const colonnes = {};
  if (titreChange) colonnes.titre = titre ?? null;
  if (tagChange) Object.assign(colonnes, { genre: tag.genre, nom: tag.nom ?? null, proprietaire: tag.proprietaire ?? null });
  // le titre date le tag, mais une ligne sans tag ne porte pas de date (CHECK) ; un titre n'existe que sur une illustration, qui a toujours un tag
  if (tagChange || ligne?.genre) colonnes.modifiee_le = instant(maintenant);
  return { colonnes, liens: tagChange ? tag.liens ?? [] : null };
}

/** Change le tag ou le titre ; crée la ligne au besoin, `mise_en_ligne_*` vides (corriger n'est pas mettre en ligne). Vrai si elle a changé. */
export function ecrireLeTag(db, place, { tag, titre }, { maintenant = new Date() } = {}) {
  if (!aLaGalerie(db)) return false;
  const change = changementDuTag(lireLaLigne(db, place), { tag, titre }, maintenant);
  if (!change) return false;
  ecrire(db, place, change.colonnes);
  if (change.liens) poserLesLiens(db, idDeLaPlace(place), change.liens);
  return true;
}

/**
 * Une image neuve est posée à cette place : la ligne dit qui et quand (le premier dépôt ne change plus : C2, 7) et porte le tag et le titre donnés ;
 * une image supprimée auparavant revient (C2, 8), sans toucher au flou ni au retrait. Une image du site posée sur la fiche d'un joueur ne passe pas par
 * ici : elle n'est pas à lui (serveur/fiches.mjs#ecrireLeTagDuPortrait). Vrai si la ligne a changé.
 */
export function noterLeDepot(db, place, { tag = null, titre } = {}, { auteur = null, maintenant = new Date() } = {}) {
  if (!aLaGalerie(db)) return false;
  const ligne = lireLaLigne(db, place);
  const change = changementDuTag(ligne, { tag, titre }, maintenant);
  const colonnes = change?.colonnes ?? {};
  if (!ligne?.mise_en_ligne_le) {
    colonnes.mise_en_ligne_le = instant(maintenant);
    colonnes.mise_en_ligne_par = auteur && db.prepare('SELECT 1 FROM utilisateur WHERE id = ?').get(auteur) ? auteur : null;
  }
  if (ligne?.supprimee_le) Object.assign(colonnes, { supprimee_le: null, moderee_le: instant(maintenant) });
  if (!Object.keys(colonnes).length) return false;
  ecrire(db, place, colonnes);
  if (change?.liens) poserLesLiens(db, idDeLaPlace(place), change.liens);
  return true;
}

/** Ce qu'un Créateur décide : flou, retrait, suppression (undefined : inchangé), daté par `moderee_le` seulement. Vrai si la ligne a changé. */
export function moderer(db, place, { floutee, retiree, supprimee }, { maintenant = new Date() } = {}) {
  if (!aLaGalerie(db)) return false;
  const ligne = db.prepare('SELECT floutee, retiree_le, supprimee_le FROM galerie_image WHERE id = ?').get(idDeLaPlace(place));
  const t = instant(maintenant);
  const colonnes = {};
  if (floutee !== undefined && Boolean(floutee) !== Boolean(ligne?.floutee)) colonnes.floutee = floutee ? 1 : 0;
  if (retiree !== undefined && Boolean(retiree) !== Boolean(ligne?.retiree_le)) colonnes.retiree_le = retiree ? t : null;
  if (supprimee !== undefined && Boolean(supprimee) !== Boolean(ligne?.supprimee_le)) colonnes.supprimee_le = supprimee ? t : null;
  if (!Object.keys(colonnes).length) return false;
  ecrire(db, place, { ...colonnes, moderee_le: t });
  return true;
}

/** La ligne portrait:<empreinte> d'une image du site, créée vide si elle manque. Vrai si elle a été créée. */
function retenirLEmpreinte(db, empreinte) {
  const place = { source: 'portrait', empreinte };
  if (db.prepare('SELECT 1 FROM galerie_image WHERE id = ?').get(idDeLaPlace(place))) return false;
  ecrire(db, place, {});
  return true;
}

/**
 * À appeler AVANT qu'un prétiré change ou perde son portrait : il reste « du site » sur les fiches qui le gardent (C2, 1). Vrai si la ligne a été créée.
 */
export function retenirLImageDuSite(db, personnageId) {
  if (!aLaGalerie(db)) return false;
  const f = portraitDe(db, personnageId);
  return f?.nature === 'pretire' && retenirLEmpreinte(db, empreinteDuPortrait(f.image));
}

/** De même AVANT qu'un prétiré perde des images de biographie : toutes, sauf celles dont l'empreinte est dans `sauf` (celles qu'il garde). */
export function retenirLesImagesDeBiographie(db, personnageId, { sauf = [] } = {}) {
  if (!aLaGalerie(db) || !aLesImagesDeBiographie(db)) return;
  const sql = "SELECT b.empreinte FROM personnage_biographie_image b JOIN personnage p ON p.id = b.personnage_id WHERE p.id = ? AND p.nature = 'pretire'";
  for (const { empreinte } of db.prepare(sql).all(personnageId)) if (!sauf.includes(empreinte)) retenirLEmpreinte(db, empreinte);
}

/**
 * Suppression totale (C2, 9), pour une place `portrait` ou `fiche` : l'image quitte chaque fiche qui la porte, en portrait ou dans sa biographie (la ligne
 * de l'image et sa citation dans le texte), sauf une fiche détachée (R313 (2)) ; rien d'autre de la fiche ne change que `modifie_le`. Seule exception à
 * R351. En SQL ici : l'enregistrement d'une fiche refuserait celle d'un joueur. Rend le nombre de fiches changées ; ne touche ni au bestiaire, ni à la ligne.
 */
export function retirerDesFiches(db, place, { maintenant = new Date() } = {}) {
  if (!aLaGalerie(db) || (place.source !== 'portrait' && place.source !== 'fiche')) return 0;
  const seule = place.source === 'fiche' ? ' AND p.id = ?' : '';
  const parametres = place.source === 'fiche' ? [place.personnage_id] : [];
  const fiches = new Set();
  const portraits = `SELECT pp.personnage_id, pp.image FROM personnage_portrait pp JOIN personnage p ON p.id = pp.personnage_id WHERE p.nature <> 'detachee'${seule}`;
  const aOter = [];
  for (const l of db.prepare(portraits).iterate(...parametres)) if (empreinteDuPortrait(l.image) === place.empreinte) aOter.push(l.personnage_id);
  const oter = db.prepare('DELETE FROM personnage_portrait WHERE personnage_id = ?');
  for (const id of aOter) {
    oter.run(id);
    fiches.add(id);
  }
  if (aLesImagesDeBiographie(db)) {
    const porteuses = db.prepare(`SELECT p.id, p.biographie FROM personnage_biographie_image b JOIN personnage p ON p.id = b.personnage_id
      WHERE p.nature <> 'detachee' AND b.empreinte = ?${seule}`).all(place.empreinte, ...parametres);
    const effacer = db.prepare('DELETE FROM personnage_biographie_image WHERE personnage_id = ? AND empreinte = ?');
    const reecrire = db.prepare('UPDATE personnage SET biographie = ? WHERE id = ?');
    for (const { id, biographie } of porteuses) {
      effacer.run(id, place.empreinte);
      reecrire.run(sansImage(biographie, place.empreinte), id);
      fiches.add(id);
    }
  }
  const dater = db.prepare('UPDATE personnage SET modifie_le = ? WHERE id = ?');
  for (const id of fiches) dater.run(instant(maintenant), id);
  return fiches.size;
}

/** Le tag du portrait d'une fiche dont la visibilité est déjà vérifiée : { …Tag, modifiable } (C6), ou null sans portrait. */
export function tagDuPortrait(db, personnageId, appelant) {
  const place = placeDuPortrait(db, personnageId);
  if (!place) return null;
  const ligne = lireLaLigne(db, place);
  const joueurId = place.source === 'fiche' ? portraitDe(db, personnageId).proprietaire_id : null;
  return { ...tagDe(db, place, ligne), modifiable: peutChangerLeTag({ ligne, joueurId }, appelant) };
}

/** La place qu'a, ou qu'aurait, l'illustration de mêmes octets qu'une image du bestiaire (data URL). */
const placeDeLIllustration = (image) => ({ source: 'illustration', empreinte: empreinteCourte(octetsDuPortrait(image) ?? '') });

/** La place d'une image du bestiaire (data URL) : l'illustration de mêmes octets si la galerie l'a (R457 : une seule carte, un seul tag), sinon `portrait`. */
export function placeDuBestiaire(db, image) {
  const illustration = placeDeLIllustration(image);
  if (db.prepare('SELECT 1 FROM galerie_fichier WHERE image_id = ?').get(idDeLaPlace(illustration))) return illustration;
  return { source: 'portrait', empreinte: empreinteDuPortrait(image) };
}

/** Le tag d'une image du bestiaire (data URL), null sans image ; à défaut du sien, celui de son illustration, qui le garde même supprimée. */
export function tagDuBestiaire(db, image) {
  if (!image || !aLaGalerie(db)) return null;
  const place = placeDuBestiaire(db, image);
  const ligne = lireLaLigne(db, place);
  return tagDe(db, place, ligne?.tag ? ligne : lireLaLigne(db, placeDeLIllustration(image)));
}
