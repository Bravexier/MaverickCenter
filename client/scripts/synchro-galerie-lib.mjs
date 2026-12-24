// La copie de la galerie des images entre la production et le site de dev (décision R450 : après chaque mise à jour les deux galeries sont égales, la dernière
// modification l'emporte). Un sens à la fois : une base `source`, seulement lue, vers une base `arrivee`, la vivante ; deploy/installateur/activer.sh joue les deux
// sens autour de la copie des fiches (R405, scripts/synchro-fiches-lib.mjs, qui ne touche pas à la galerie). docs/serveur.md.
//
// Ligne à ligne : le tag (titre, genre, nom, propriétaire, liens) et la modération (suppression, retrait, flou) ont chacun leur date, le plus récent l'emporte en entier.
// Une suppression totale perd devant un premier dépôt plus récent, fait sur l'autre site sans la connaître.
// Une suppression totale passe ensuite aux portraits et aux biographies des fiches de l'arrivée (C2, 9). Le bestiaire n'est jamais écrit : c'est du contenu, il passe par le paquet.
import { empreinte as empreinteDuPortrait } from '../src/lib/portrait.mjs';
import { aLesImagesDeBiographie, estDuSite, retirerDesFiches } from '../serveur/galerie-tags.mjs';

const TABLES = ['galerie_image', 'galerie_lien', 'galerie_fichier'];
/** Les deux groupes de colonnes, chacun daté. L'ordre des champs compte : il départage deux dates égales, le même dans les deux sens. */
const TAG = { date: 'modifiee_le', champs: ['titre', 'genre', 'nom', 'proprietaire'] }; // et les liens
const MODERATION = { date: 'moderee_le', champs: ['supprimee_le', 'retiree_le', 'floutee'] };

const q = (nom) => `"${String(nom).replaceAll('"', '""')}"`;
const colonnesDe = (db, table) => db.prepare(`PRAGMA table_info(${q(table)})`).all().map((c) => c.name);

/** Une ligne avec l'identifiant Discord de qui l'a mise en ligne (les ids de compte diffèrent d'un site à l'autre), ses liens et la présence d'un fichier. */
const LIRE = `SELECT g.*, u.discord_id AS discord, (SELECT json_group_array(url) FROM (SELECT url FROM galerie_lien l WHERE l.image_id = g.id ORDER BY l.rang)) AS liens,
  EXISTS (SELECT 1 FROM galerie_fichier f WHERE f.image_id = g.id) AS fichier FROM galerie_image g LEFT JOIN utilisateur u ON u.id = g.mise_en_ligne_par`;

const cleDuGroupe = (l, groupe) => `${l[groupe.date] ?? ''} ${JSON.stringify([...groupe.champs.map((c) => l[c] ?? ''), ...(groupe === TAG ? [l.liens] : [])])}`;
/** Le rang d'un dépôt : la date, puis l'identifiant Discord comparé comme un nombre ; « ~ » (inconnu) passe après les chiffres. */
const cleDuDepot = (l) => `${l.mise_en_ligne_le ?? '~'} ${l.discord ? l.discord.padStart(25, '0') : '~'}`;

/** La suppression totale, pour toute trace de l'arrivée, même déjà connue : si un premier passage a échoué, la copie des fiches a pu remettre une image supprimée. */
function appliquerLesTraces(db, maintenant) {
  const traces = db.prepare("SELECT source, personnage_id, empreinte FROM galerie_image WHERE supprimee_le IS NOT NULL AND source IN ('portrait', 'fiche') ORDER BY id").all();
  if (!traces.length) return 0;
  // les empreintes des images en place, portraits et biographies, lues une fois : chaque trace ne relit pas toutes les images
  const enPlace = new Set();
  for (const l of db.prepare("SELECT pp.image FROM personnage_portrait pp JOIN personnage p ON p.id = pp.personnage_id WHERE p.nature <> 'detachee'").iterate()) enPlace.add(empreinteDuPortrait(l.image));
  const biographies = aLesImagesDeBiographie(db); // une production d'avant la migration 0196 n'en a pas
  if (biographies) {
    for (const l of db.prepare("SELECT b.empreinte FROM personnage_biographie_image b JOIN personnage p ON p.id = b.personnage_id WHERE p.nature <> 'detachee'").iterate()) enPlace.add(l.empreinte);
  }
  const portraitDe = db.prepare('SELECT image FROM personnage_portrait WHERE personnage_id = ?');
  const imageDe = biographies ? db.prepare('SELECT image FROM personnage_biographie_image WHERE personnage_id = ? AND empreinte = ?') : null;
  let retires = 0;
  for (const { source, personnage_id, empreinte } of traces) {
    if (!enPlace.has(empreinte)) continue;
    if (source === 'fiche') {
      const portrait = portraitDe.get(personnage_id)?.image;
      const image = portrait && empreinteDuPortrait(portrait) === empreinte ? portrait : imageDe?.get(personnage_id, empreinte)?.image;
      // une image « du site » a sa ligne portrait:<empreinte> : celle de la fiche dort
      if (!image || estDuSite(db, image)) continue;
    }
    retires += retirerDesFiches(db, { source, personnage_id, empreinte }, { maintenant });
  }
  return retires;
}

/**
 * Fusionne la galerie de `source` dans `arrivee` (deux DatabaseSync) ; `maintenant` : l'instant ISO porté par les fiches qui perdent leur portrait.
 * Avec `aBlanc`, tout est joué dans une transaction annulée : mêmes comptes, rien d'écrit. Rend { sans_objet: true } si une des trois tables manque d'un côté,
 * sinon les comptes. Lève si rien n'a pu être fait : rien n'est alors écrit.
 */
export function fusionnerLaGalerie({ source, arrivee, maintenant, aBlanc = false }) {
  // l'attente d'abord : la première lecture de l'arrivée peut tomber sur une écriture du service
  arrivee.exec('PRAGMA busy_timeout = 10000');
  if ([source, arrivee].some((db) => TABLES.some((t) => colonnesDe(db, t).length === 0))) return { sans_objet: true };
  const rapport = { lues: 0, ajoutees: 0, tags: 0, moderations: 0, comptes: 0, fichiers: 0, fichiers_effaces: 0, portraits_retires: 0, fiches_absentes: 0, inchangees: 0, refusees: [] };
  // cache_spill : sans lui, une grosse écriture prendrait le verrou exclusif avant la fin, et le service qui lit recevrait « database is locked »
  arrivee.exec('PRAGMA foreign_keys = ON; PRAGMA cache_spill = OFF');
  // colonnes communes aux deux bases, copiées par leur nom (lues dans PRAGMA table_info : jamais un nom venu d'ailleurs)
  const communes = (table) => { const ici = colonnesDe(arrivee, table); return colonnesDe(source, table).filter((c) => ici.includes(c)); };
  const colonnes = communes('galerie_image');
  const colonnesFichier = communes('galerie_fichier');
  const noms = (liste) => liste.map(q).join(', ');
  const places = (liste) => liste.map(() => '?').join(', ');

  arrivee.exec('BEGIN IMMEDIATE'); // toutes les décisions se prennent dans la transaction : le service ne change rien entre la lecture et l'écriture
  try {
    const lire = arrivee.prepare(`${LIRE} WHERE g.id = ?`);
    const ficheIci = arrivee.prepare('SELECT 1 FROM personnage WHERE id = ?');
    const compteIci = arrivee.prepare('SELECT id FROM utilisateur WHERE discord_id = ?');
    const compteDe = (l) => (l.discord ? compteIci.get(l.discord)?.id ?? null : null); // retrouvé, jamais créé
    // jamais INSERT OR REPLACE : la cascade effacerait les liens et le fichier
    const poser = arrivee.prepare(`INSERT INTO galerie_image (${noms(colonnes)}) VALUES (${places(colonnes)})
      ON CONFLICT (id) DO UPDATE SET ${colonnes.filter((c) => c !== 'id').map((c) => `${q(c)} = excluded.${q(c)}`).join(', ')}`);
    const oterLesLiens = arrivee.prepare('DELETE FROM galerie_lien WHERE image_id = ?');
    const poserUnLien = arrivee.prepare('INSERT INTO galerie_lien (image_id, rang, url) VALUES (?, ?, ?)');
    const lireLeFichier = source.prepare(`SELECT ${noms(colonnesFichier)} FROM galerie_fichier WHERE image_id = ?`);
    const poserLeFichier = arrivee.prepare(`INSERT INTO galerie_fichier (${noms(colonnesFichier)}) VALUES (${places(colonnesFichier)})`);
    const oterLeFichier = arrivee.prepare('DELETE FROM galerie_fichier WHERE image_id = ?');

    for (const s of source.prepare(`${LIRE} ORDER BY g.id`).iterate()) {
      rapport.lues += 1;
      if (s.source === 'fiche' && !ficheIci.get(s.personnage_id)) { rapport.fiches_absentes += 1; continue; }
      const a = lire.get(s.id) ?? null;
      const tagDeLaSource = !a || cleDuGroupe(s, TAG) > cleDuGroupe(a, TAG);
      const [moderation, autre] = !a || cleDuGroupe(s, MODERATION) > cleDuGroupe(a, MODERATION) ? [s, a] : [a, s];
      const n = { ...s };
      for (const [groupe, gagnante] of [[TAG, tagDeLaSource ? s : a], [MODERATION, moderation]]) for (const c of [groupe.date, ...groupe.champs]) n[c] = gagnante[c];
      // un premier dépôt plus récent que la suppression totale, fait sur l'autre site sans la connaître, la lève comme au service (C2, 8) : flou et retrait restent
      if (moderation.supprimee_le && autre && !autre.supprimee_le && autre.mise_en_ligne_le > moderation.moderee_le) {
        n.supprimee_le = null;
        n.moderee_le = autre.mise_en_ligne_le;
      }
      const moderationChange = !a || [MODERATION.date, ...MODERATION.champs].some((c) => n[c] !== a[c]);
      // la date et le compte viennent du même dépôt : un déposant sans compte ici ne prête pas sa date au compte de l'arrivée
      const sansCompteIci = Boolean(a?.mise_en_ligne_par && s.discord && !compteDe(s));
      const premier = a && (sansCompteIci || cleDuDepot(a) <= cleDuDepot(s)) ? a : s;
      n.mise_en_ligne_le = premier.mise_en_ligne_le;
      n.mise_en_ligne_par = (premier === s ? compteDe(s) : null) ?? a?.mise_en_ligne_par ?? compteDe(s);
      const supprimee = n.supprimee_le !== null;
      const copierLeFichier = n.source === 'illustration' && !supprimee && !a?.fichier;
      const effacerLeFichier = supprimee && Boolean(a?.fichier);
      const change = !a || tagDeLaSource || moderationChange || copierLeFichier || effacerLeFichier
        || n.mise_en_ligne_le !== a.mise_en_ligne_le || n.mise_en_ligne_par !== a.mise_en_ligne_par;
      if (!change) { rapport.inchangees += 1; continue; }
      const fichier = copierLeFichier ? lireLeFichier.get(n.id) : null;
      if (copierLeFichier && !fichier) { rapport.refusees.push({ id: n.id, raison: 'illustration sans fichier' }); continue; }
      arrivee.exec('SAVEPOINT ligne');
      try {
        poser.run(...colonnes.map((c) => n[c] ?? null));
        if (tagDeLaSource) {
          oterLesLiens.run(n.id);
          JSON.parse(s.liens).forEach((url, i) => poserUnLien.run(n.id, i + 1, url));
        }
        if (fichier) poserLeFichier.run(...colonnesFichier.map((c) => fichier[c]));
        if (effacerLeFichier) oterLeFichier.run(n.id);
        arrivee.exec('RELEASE ligne');
      } catch (e) {
        // seule une contrainte écarte une ligne (code SQLite 19) ; un disque plein ou une base occupée arrête tout
        if ((e.errcode & 0xff) !== 19) throw e;
        arrivee.exec('ROLLBACK TO ligne; RELEASE ligne');
        rapport.refusees.push({ id: n.id, raison: e.message });
        continue;
      }
      if (!a) rapport.ajoutees += 1;
      else {
        if (tagDeLaSource) rapport.tags += 1;
        if (moderationChange) rapport.moderations += 1;
        if (n.mise_en_ligne_par !== a.mise_en_ligne_par || n.mise_en_ligne_le !== a.mise_en_ligne_le) rapport.comptes += 1;
      }
      if (fichier) rapport.fichiers += 1;
      if (effacerLeFichier) rapport.fichiers_effaces += 1;
    }
    rapport.portraits_retires = appliquerLesTraces(arrivee, new Date(maintenant));
    arrivee.exec(aBlanc ? 'ROLLBACK' : 'COMMIT');
  } catch (e) {
    try { arrivee.exec('ROLLBACK'); } catch { /* la transaction est déjà annulée */ }
    throw e;
  }
  return rapport;
}
